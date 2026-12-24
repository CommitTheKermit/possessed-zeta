/** 페이지 대신 중계 서버를 부른다. 키는 서버에만 있다. */
import { loadPrompts } from './store.ts';
import type { Ask, Job, Reply } from './writer.ts';

/** build.mjs 가 채운다. */
declare const RELAY_URL: string;

/** 오른쪽 클릭의 '옵션' 과 같은 화면을 연다. */
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

chrome.runtime.onMessage.addListener((request: { job: Job; args: unknown[] }, _sender, reply) => {
  void askRelay(request.job, request.args).then(reply);
  return true; // 답을 나중에 준다
});

async function askRelay(job: Job, args: unknown[]): Promise<Reply> {
  try {
    const ask: Ask = { args, prompts: await loadPrompts() };
    const response = await fetch(`${RELAY_URL}/${job}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(ask),
    });
    return await response.json();
  } catch (error) {
    console.error('[포제스드 제타] 중계 서버에 닿지 못했다', RELAY_URL, error);
    return { error: null };
  }
}
