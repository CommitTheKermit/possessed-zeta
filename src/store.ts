/** 끝난 빙의를 이 브라우저에 남긴다. 제타의 메시지 하나에 글 하나가 붙는다. */
import type { Passage } from './session.ts';

const KEY = 'passages';
type Saved = Record<string, Passage>;

export async function loadPassages(): Promise<Map<string, Passage>> {
  const saved = (await chrome.storage.local.get(KEY))[KEY] as Saved | undefined;
  return new Map(Object.entries(saved ?? {}));
}

export async function savePassage(passage: Passage): Promise<void> {
  const saved = await loadPassages();
  saved.set(passage.anchor, passage);
  await chrome.storage.local.set({ [KEY]: Object.fromEntries(saved) });
}
