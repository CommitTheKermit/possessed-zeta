/** 기록을 파일에 한 줄씩 쌓는다. */
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { Call, Ledger } from './ledger.ts';

export function fileLedger(file: string, dailyUsd: number, now = () => new Date()): Ledger {
  async function calls(): Promise<Call[]> {
    const text = await readFile(file, 'utf8').catch((error) => {
      if (error.code === 'ENOENT') return ''; // 아직 부른 적이 없다
      throw error;
    });
    return text.split('\n').filter(Boolean).map((line) => JSON.parse(line));
  }

  return {
    async isSpent() {
      const today = (await calls()).filter((call) => sameDay(new Date(call.at), now()));
      return today.reduce((sum, call) => sum + call.usd, 0) >= dailyUsd;
    },
    async record(call) {
      await mkdir(dirname(file), { recursive: true });
      await appendFile(file, JSON.stringify(call) + '\n');
    },
  };
}

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
