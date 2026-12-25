/** 기록을 파일에 한 줄씩 쌓는다. 하루 한도는 켤 때 읽은 기록과 그 뒤에 부른 것을 더해 센다. */
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { Call, Ledger } from './ledger.ts';

export function fileLedger(file: string, dailyUsd: number, now = () => new Date()): Ledger {
  let loading: Promise<Call[]> | null = null;

  return {
    async reserve(call) {
      const calls = await (loading ??= load(file));
      // 여기서 calls 에 넣을 때까지 기다리는 일이 없어, 한꺼번에 온 부탁도 하나씩 센다
      const today = calls.filter((one) => sameDay(new Date(one.at), now())).reduce((sum, one) => sum + one.usd, 0);
      if (!(today < dailyUsd)) return null; // 한도를 잘못 적어 숫자가 아니어도 막는다
      const reserved = { ...call };
      calls.push(reserved);
      return async (done) => {
        Object.assign(reserved, done);
        await mkdir(dirname(file), { recursive: true });
        await appendFile(file, JSON.stringify(done) + '\n');
      };
    },
  };
}

async function load(file: string): Promise<Call[]> {
  const text = await readFile(file, 'utf8').catch((error) => {
    if (error.code === 'ENOENT') return ''; // 아직 부른 적이 없다
    throw error;
  });
  return text.split('\n').filter(Boolean).map((line) => JSON.parse(line));
}

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
