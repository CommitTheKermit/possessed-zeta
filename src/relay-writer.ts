import { WriterError, type Job, type Reply, type Writer } from './writer.ts';

/** 중계 서버에 부탁하는 글쓴이. 페이지에서는 다른 주소를 부를 수 없어 background.ts 를 거친다. */
export const relayWriter: Writer = {
  peek: (...args) => ask('peek', args),
  open: (...args) => ask('open', args),
  act: (...args) => ask('act', args),
  handBack: (...args) => ask('handBack', args),
};

async function ask<J extends Job>(job: J, args: Parameters<Writer[J]>): Promise<Awaited<ReturnType<Writer[J]>>> {
  const reply: Reply = await chrome.runtime.sendMessage({ job, args });
  if ('answer' in reply) return reply.answer as Awaited<ReturnType<Writer[J]>>;
  throw reply.error === null ? new Error('중계 서버 오류') : new WriterError(reply.error);
}
