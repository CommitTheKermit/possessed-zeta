/** 이 브라우저에 남기는 것: 끝난 빙의, 고친 프롬프트, 캐릭터 설명 */
import { DEFAULTS, type Prompts } from './prompts.ts';
import type { Passage } from './session.ts';

const PROMPTS = 'prompts';
const PASSAGES = 'passages';
const ABOUT = 'about';

/** 제타의 메시지 하나에, 그때 된 캐릭터마다 글 하나가 붙는다. */
export type Passages = Map<string, Passage>;
export const keyOf = ({ anchor, who }: { anchor: string; who: string }) => `${anchor}:${who}`;

export async function loadPassages(): Promise<Passages> {
  const saved = (await chrome.storage.local.get(PASSAGES))[PASSAGES] as Record<string, Passage> | undefined;
  return new Map(Object.values(saved ?? {}).map((passage) => [keyOf(passage), passage]));
}

export async function savePassage(passage: Passage): Promise<void> {
  const saved = await loadPassages();
  saved.set(keyOf(passage), passage);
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

/** 캐릭터 설명은 이름으로 찾는다. 다른 작품이라도 이름이 같으면 같은 설명이 붙는다. */
export async function loadAbouts(): Promise<Record<string, string>> {
  return ((await chrome.storage.local.get(ABOUT))[ABOUT] as Record<string, string> | undefined) ?? {};
}

export async function loadAbout(who: string): Promise<string> {
  return (await loadAbouts())[who] ?? '';
}

export async function saveAbout(who: string, text: string): Promise<void> {
  await chrome.storage.local.set({ [ABOUT]: { ...(await loadAbouts()), [who]: text } });
}
