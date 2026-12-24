/** 기록을 수파베이스의 calls 표에 쌓는다. 표는 supabase/migrations 에서 만든다. */
import type { Sql } from 'postgres';
import type { Ledger } from './ledger.ts';

export const dbLedger = (sql: Sql, dailyUsd: number): Ledger => ({
  async isSpent() {
    // 서버의 시계는 세계 표준시라서, 하루의 시작을 한국 시간으로 잡는다
    const [today] = await sql`
      select coalesce(sum(usd), 0)::float8 as usd from calls
      where at >= date_trunc('day', now(), 'Asia/Seoul')`;
    return today!.usd >= dailyUsd;
  },
  async record(call) {
    await sql`insert into calls ${sql(call)}`;
  },
});
