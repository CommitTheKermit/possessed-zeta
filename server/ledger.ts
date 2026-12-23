/** Claude 를 부른 기록. 한 번에 한 줄씩 쌓고, 대화 본문은 남기지 않는다. */
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { Job } from '../src/writer.ts';

export type Call = {
  at: string;
  job: Job;
  model: string;
  /** 캐시에서 읽은 것까지 더한 입력 토큰 */
  input: number;
  output: number;
  ms: number;
  usd: number;
  /** ok, refusal, 또는 오류 이름 */
  result: string;
};

export type Ledger = ReturnType<typeof openLedger>;

export function openLedger(file: string, dailyUsd: number) {
  async function calls(): Promise<Call[]> {
    const text = await readFile(file, 'utf8').catch((error) => {
      if (error.code === 'ENOENT') return ''; // 아직 부른 적이 없다
      throw error;
    });
    return text.split('\n').filter(Boolean).map((line) => JSON.parse(line));
  }

  return {
    async isSpent(now = new Date()): Promise<boolean> {
      const today = (await calls()).filter((call) => sameDay(new Date(call.at), now));
      return today.reduce((sum, call) => sum + call.usd, 0) >= dailyUsd;
    },
    async record(call: Call): Promise<void> {
      await mkdir(dirname(file), { recursive: true });
      await appendFile(file, JSON.stringify(call) + '\n');
    },
  };
}

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

type Tokens = {
  input_tokens: number;
  cache_creation_input_tokens: number | null;
  cache_read_input_tokens: number | null;
  output_tokens: number;
};

/** 100만 토큰당 달러: 입력, 캐시에 쓰기, 캐시에서 읽기, 출력 (2026-12-10 가격표) */
const PRICES: Record<string, [number, number, number, number]> = {
  'claude-opus-5-6': [4, 5, 0.2, 20],
  'claude-sonnet-5-6': [2, 2.5, 0.1, 10],
  'claude-haiku-5-5': [0.1, 0.125, 0.01, 0.5],
};
/** 거절된 장면을 이어받는 다른 모델은 비싼 쪽으로 어림한다. */
const OTHER: [number, number, number, number] = [5, 6.25, 0.5, 25];

export function costOf(model: string, tokens: Tokens): number {
  const [input, write, read, output] = PRICES[model] ?? OTHER;
  return (
    (tokens.input_tokens * input +
      (tokens.cache_creation_input_tokens ?? 0) * write +
      (tokens.cache_read_input_tokens ?? 0) * read +
      tokens.output_tokens * output) /
    1_000_000
  );
}

export const inputOf = (tokens: Tokens) =>
  tokens.input_tokens + (tokens.cache_creation_input_tokens ?? 0) + (tokens.cache_read_input_tokens ?? 0);
