/** Claude 를 부른 기록과 비용 어림. 대화 본문은 남기지 않는다. */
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
  /** ok, refusal, 오류 이름. pending 이면 아직 답을 기다리거나, 답을 받지 못하고 서버가 꺼진 것이다 */
  result: string;
};

/** 어디에 적는지는 file-ledger.ts(이 컴퓨터)와 db-ledger.ts(수파베이스)가 정한다. */
export interface Ledger {
  /**
   * 부르기 전에 어림한 값(call.usd)을 먼저 적어 둔다. 그래야 한꺼번에 온 부탁도 서로의 값을 보고 멈춘다.
   * 오늘 쓴 돈이 이미 하루 한도에 닿았으면 null 이다. 아니면 답을 받은 뒤 실제 값으로 고쳐 적는 함수를 준다.
   */
  reserve(call: Call): Promise<Settle | null>;
}
export type Settle = (call: Call) => Promise<void>;

type Tokens = {
  input_tokens: number;
  cache_creation_input_tokens: number | null;
  cache_read_input_tokens: number | null;
  output_tokens: number;
};

/** 100만 토큰당 달러: 입력, 캐시에 쓰기, 캐시에서 읽기, 출력 (2026-12-25 가격표) */
const PRICES: Record<string, [number, number, number, number]> = {
  'claude-opus-5-6': [4, 5, 0.2, 20],
  'claude-sonnet-5-6': [2, 2.5, 0.1, 10],
  'claude-haiku-5-5': [0.1, 0.125, 0.01, 0.5],
};
/** 거절된 장면을 이어받는 다른 모델은 비싼 쪽으로 어림한다. */
const OTHER: [number, number, number, number] = [5, 6.25, 0.5, 25];

export function costOf(model: string, tokens: Tokens): number {
  const [input, write, read, output] = PRICES[model] ?? OTHER;
  // Haiku 5.5 는 입력이 10만 토큰을 넘으면 모든 값이 다섯 배다
  const times = model === 'claude-haiku-5-5' && inputOf(tokens) > 100_000 ? 5 : 1;
  return (
    (times *
      (tokens.input_tokens * input +
        (tokens.cache_creation_input_tokens ?? 0) * write +
        (tokens.cache_read_input_tokens ?? 0) * read +
        tokens.output_tokens * output)) /
    1_000_000
  );
}

/** 답을 받기 전에 넉넉하게 어림한 값. 글의 바이트마다 토큰 하나를 쓰고, 답을 끝까지 채운다고 본다. */
export const guessCost = (model: string, text: string, maxOutput: number) =>
  costOf(model, {
    input_tokens: 0,
    cache_creation_input_tokens: new TextEncoder().encode(text).length,
    cache_read_input_tokens: 0,
    output_tokens: maxOutput,
  });

export const inputOf = (tokens: Tokens) =>
  tokens.input_tokens + (tokens.cache_creation_input_tokens ?? 0) + (tokens.cache_read_input_tokens ?? 0);
