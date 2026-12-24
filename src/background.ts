/** 페이지 대신 중계 서버를 부른다. 키와 프롬프트는 서버에만 있다. */
import type { Job, Reply } from './writer.ts';

/** build.mjs 가 채운다. */
declare const RELAY_URL: string;

chrome.runtime.onMessage.addListener((request: { job: Job; args: unknown[] }, _sender, reply) => {
  void askRelay(request.job, request.args).then(reply);
  return true; // 답을 나중에 준다
});

async function askRelay(job: Job, args: unknown[]): Promise<Reply> {
  try {
    const response = await fetch(`${RELAY_URL}/${job}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(args),
    });
    return await response.json();
  } catch (error) {
    console.error('[빙의] 중계 서버에 닿지 못했다. npm run relay 가 켜져 있는지 본다', error);
    return { error: null };
  }
}
