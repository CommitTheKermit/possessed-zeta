/** 글쓴이를 HTTP 로 내놓는다. 누가 쓰는지는 모른다. */
import { createServer } from 'node:http';
import { text } from 'node:stream/consumers';
import type { Prompts } from '../src/prompts.ts';
import { WriterError, type Ask, type Job, type Reply, type Writer } from '../src/writer.ts';

const JOBS: readonly string[] = ['peek', 'open', 'act', 'handBack'] satisfies Job[];
const MAX_BYTES = 200_000;

export function relay(writerWith: (prompts: Prompts) => Writer) {
  return createServer(async (request, response) => {
    const send = (status: number, reply: Reply) => {
      response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify(reply));
    };
    const job = request.url?.slice(1) ?? '';
    // 다른 웹 페이지가 몰래 불러 돈을 쓰지 못하게, 확장 프로그램에서 온 부탁만 받는다
    if (!request.headers.origin?.startsWith('chrome-extension://')) return send(403, { error: null });
    if (request.method !== 'POST' || !JOBS.includes(job)) return send(404, { error: null });
    if (Number(request.headers['content-length'] ?? Infinity) > MAX_BYTES) {
      return send(413, { error: '이야기가 너무 길어 들여다볼 수 없어요.' });
    }
    try {
      const { args, prompts }: Ask = JSON.parse(await text(request));
      send(200, { answer: await run(writerWith(prompts), job as Job, args) });
    } catch (error) {
      console.error(`[${job}]`, error instanceof Error ? error.message : error);
      send(500, { error: error instanceof WriterError ? error.message : null });
    }
  });
}

/** 인자는 우리 확장 프로그램의 relayWriter 가 Writer 의 모양대로 보낸 것이다. */
const run = (writer: Writer, job: Job, args: unknown[]) =>
  (writer[job] as (...args: unknown[]) => Promise<unknown>)(...args);
