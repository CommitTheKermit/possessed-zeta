/** 이 브라우저에 남기는 것: 끝난 빙의와 고친 프롬프트 */
import { DEFAULTS, type Prompts } from './prompts.ts';
import type { Passage } from './session.ts';

const PROMPTS = 'prompts';
const PASSAGES = 'passages';

/** 제타의 메시지 하나에 글 하나가 붙는다. */
type Saved = Record<string, Passage>;

export async function loadPassages(): Promise<Map<string, Passage>> {
  const saved = (await chrome.storage.local.get(PASSAGES))[PASSAGES] as Saved | undefined;
  return new Map(Object.entries(saved ?? {}));
}

export async function savePassage(passage: Passage): Promise<void> {
  const saved = await loadPassages();
  saved.set(passage.anchor, passage);
  await chrome.storage.local.set({ [PASSAGES]: Object.fromEntries(saved) });
}

export async function loadPrompts(): Promise<Prompts> {
  const edited = (await chrome.storage.local.get(PROMPTS))[PROMPTS] as Partial<Prompts> | undefined;
  return { ...DEFAULTS, ...edited };
}

/** 고친 것만 남긴다. 그래야 기본 글을 나중에 바꿔도 손대지 않은 것이 따라온다. 비운 것은 기본으로 돌아간다. */
export async function savePrompts(prompts: Prompts): Promise<void> {
  const edited = Object.entries(prompts).filter(([name, text]) => text.trim() !== '' && text !== DEFAULTS[name as keyof Prompts]);
  await chrome.storage.local.set({ [PROMPTS]: Object.fromEntries(edited) });
}
