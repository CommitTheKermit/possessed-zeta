import type { Prompts } from './prompts.ts';
import type { Speech } from './speech.ts';

/** 글쓴이가 알아야 하는 장면. me 는 내가 제타에서 쓰는 이름, about 은 장면에 나온 캐릭터들에 대해 내가 적어 둔 설명이다. */
export type Scene = { who: string; me: string; talk: Speech[]; about?: string };

/**
 * 캐릭터의 눈으로 글을 쓰는 쪽.
 * 확장 프로그램에서는 relayWriter 가 중계 서버에 부탁하고, 서버에서는 claudeWriter 가 쓴다.
 */
export interface Writer {
  /** 방금 장면에서 캐릭터가 속으로만 한 생각 */
  peek(scene: Scene): Promise<string>;
  /** 빙의한 순간 캐릭터의 눈에 보이는 것 */
  open(scene: Scene, soFar: string[]): Promise<string[]>;
  /** 내가 정한 말이나 행동을 캐릭터의 1인칭으로 쓰고, 이어서 벌어진 일을 쓴다 */
  act(scene: Scene, soFar: string[], wish: string): Promise<string[]>;
  /** 있었던 일을 제타에 돌려줄 말과 지문으로 줄인다 */
  handBack(scene: Scene, soFar: string[], wishes: string[]): Promise<Speech[]>;
}

export type Job = keyof Writer;

/** 화면에 그대로 보여 줄 수 있는 까닭. 이야기에서 깨지 않게 AI, 서버, 돈 이야기는 쓰지 않는다. */
export class WriterError extends Error {}

/** 한 번에 다룰 수 있는 글자 수. 중계 서버가 받을 때와, 이름을 채워 Claude 에게 보낼 때 모두 본다. */
export const MAX_LENGTH = 60_000;
export const TOO_LONG = '이야기가 너무 길어 들여다볼 수 없어요.';

/** 확장 프로그램이 중계 서버에 보내는 부탁. args 는 Writer 의 인자 그대로다. */
export type Ask = { args: unknown[]; prompts: Prompts };

/** 확장 프로그램과 중계 서버가 주고받는 답. error 가 null 이면 까닭을 모르는 오류다. */
export type Reply = { answer: unknown } | { error: string | null };
