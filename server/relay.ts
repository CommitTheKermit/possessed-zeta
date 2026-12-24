/** 글쓴이를 HTTP 로 내놓는다. 누가 쓰는지, 어디서 도는지는 모른다. */
import type { Prompts } from '../src/prompts.ts';
import { WriterError, type Ask, type Job, type Reply, type Writer } from '../src/writer.ts';

const JOBS: readonly string[] = ['peek', 'open', 'act', 'handBack'] satisfies Job[];
const MAX_LENGTH = 60_000;

export type Handler = (request: Request) => Promise<Response>;

export function relay(writerWith: (prompts: Prompts) => Writer): Handler {
  return async (request) => {
    const job = new URL(request.url).pathname.split('/').at(-1)!;
    // 다른 웹 페이지가 몰래 불러 돈을 쓰지 못하게, 확장 프로그램에서 온 부탁만 받는다
    if (!request.headers.get('origin')?.startsWith('chrome-extension://')) return answer(403, { error: null });
    if (request.method !== 'POST' || !JOBS.includes(job)) return answer(404, { error: null });
    const body = await request.text();
    if (body.length > MAX_LENGTH) return answer(413, { error: '이야기가 너무 길어 들여다볼 수 없어요.' });
    try {
      const { args, prompts }: Ask = JSON.parse(body);
      return answer(200, { answer: await run(writerWith(prompts), job as Job, args) });
    } catch (error) {
      console.error(`[${job}]`, error instanceof Error ? error.message : error);
      return answer(500, { error: error instanceof WriterError ? error.message : null });
    }
  };
}

const answer = (status: number, reply: Reply) => Response.json(reply, { status });

/** 인자는 우리 확장 프로그램의 relayWriter 가 Writer 의 모양대로 보낸 것이다. */
const run = (writer: Writer, job: Job, args: unknown[]) =>
  (writer[job] as (...args: unknown[]) => Promise<unknown>)(...args);
