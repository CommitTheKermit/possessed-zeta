/** 기록을 수파베이스의 calls 표에 쌓는다. 표는 supabase/migrations 에서 만든다. */
import type { Sql } from 'postgres';
import type { Ledger } from './ledger.ts';

export const dbLedger = (sql: Sql, dailyUsd: number): Ledger => ({
  async reserve(call) {
    const id = await sql.begin(async (sql) => {
      // 함수가 여럿 떠 있어도 한 번에 하나씩만 합계를 보고 적는다. 잠금은 트랜잭션이 끝나면 풀린다
      await sql`select pg_advisory_xact_lock(hashtext('calls'))`;
      // 서버의 시계는 세계 표준시라서, 하루의 시작을 한국 시간으로 잡는다
      const [today] = await sql`
        select coalesce(sum(usd), 0)::float8 as usd from calls
        where at >= date_trunc('day', now(), 'Asia/Seoul')`;
      if (!(today!.usd < dailyUsd)) return null; // 한도를 잘못 적어 숫자가 아니어도 막는다
      const [row] = await sql`insert into calls ${sql(call)} returning id`;
      return row!.id as string;
    });
    if (id === null) return null;
    return async (done) => {
      await sql`update calls set ${sql(done)} where id = ${id}`;
    };
  },
});
