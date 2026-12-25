import { loadAbouts } from './store.ts';
import { WriterError, type Job, type Reply, type Scene, type Writer } from './writer.ts';

/** 중계 서버에 부탁하는 글쓴이. 페이지에서는 다른 주소를 부를 수 없어 background.ts 를 거친다. */
export const relayWriter: Writer = {
  peek: (...args) => ask('peek', args),
  open: (...args) => ask('open', args),
  act: (...args) => ask('act', args),
  handBack: (...args) => ask('handBack', args),
};

async function ask<J extends Job>(job: J, args: Parameters<Writer[J]>): Promise<Awaited<ReturnType<Writer[J]>>> {
  const [scene, ...rest] = args;
  // 빙의한 동안 고친 설명도 다음 글부터 쓰이게, 부탁할 때마다 읽는다
  const described = { ...scene, about: await describe(scene) };
  const reply: Reply = await chrome.runtime.sendMessage({ job, args: [described, ...rest] });
  if ('answer' in reply) return reply.answer as Awaited<ReturnType<Writer[J]>>;
  throw reply.error === null ? new Error('중계 서버 오류') : new WriterError(reply.error);
}

/** 장면에 나온 캐릭터마다 적어 둔 설명에 이름을 달아 하나로 묶는다. 글을 쓰는 캐릭터가 맨 앞이다. */
async function describe({ who, me, talk }: Scene): Promise<string> {
  const abouts = await loadAbouts();
  const others = talk.flatMap(({ who: name }) => (name === null || name === me ? [] : name));
  const described = [...new Set([who, ...others])].filter((name) => abouts[name]?.trim());
  return described.map((name) => `[${name}]\n${abouts[name]!.trim()}`).join('\n\n');
}
