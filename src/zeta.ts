/**
 * 제타 채팅 화면을 읽고 만지는 유일한 곳.
 * 제타가 화면을 바꾸면 이 파일과, 제타 구조에 기대는 style.css 를 고친다. 제타 서버는 부르지 않고, 전송 단추도 누르지 않는다.
 */
import type { Speech } from './speech.ts';

/** 우리가 붙인 것에 모두 붙이는 표시. 제타의 글을 읽을 때 이것은 건너뛴다. */
export const OURS = 'zp';

const LOG = '[role="log"]';
/** 대화 목록의 칸. 화면 밖으로 멀어지면 제타가 지웠다가 다시 만든다. */
const ITEM = '[data-index][data-key]';
const COMPOSER = '[data-testid="composer-input-box"]';
const STREAMING = '[data-streaming-reply]';

/** 말풍선이나 지문 한 줄. 얼굴과 이름까지 함께 감싼다. */
const ROW = '.flex-row.items-start';
const MINE = 'ml-auto';
const NAME = 'span.caption1';
/** 마지막 답 아래에서 고치기, 다시 쓰기 단추를 묶은 상자 */
const TOOLS = 'div.ml-auto.items-center';

export const log = () => document.querySelector<HTMLElement>(LOG);
export const composer = () => document.querySelector<HTMLElement>(COMPOSER);
export const isStreaming = () => document.querySelector(STREAMING) !== null;

/** 화면에 있는 칸을 오래된 것부터 돌려준다. */
export function items(): HTMLElement[] {
  const found = [...(log()?.querySelectorAll<HTMLElement>(ITEM) ?? [])];
  return found.sort((a, b) => Number(a.dataset.index) - Number(b.dataset.index));
}

export type Turn = Speech & { mine: boolean; face: string | null };

/** 칸 하나에 든 말풍선과 지문을 읽는다. 지문과, 이름을 숨긴 내 말풍선은 who 가 null 이다. */
export function turnsIn(item: HTMLElement): Turn[] {
  return [...item.querySelectorAll<HTMLElement>('.chat')].flatMap((text) => {
    const row = text.closest<HTMLElement>(ROW);
    if (!row || text.closest(`.${OURS}`) || text.parentElement?.closest('.chat') || !isOnScreen(row)) return [];
    return {
      who: row.querySelector(NAME)?.textContent?.trim() || null,
      text: withStars(text).trim(),
      mine: row.classList.contains(MINE),
      face: row.querySelector('img')?.src ?? null,
    };
  });
}

/** 다시 뽑은 답들은 한 칸 안에 옆으로 나란히 있다. 지금 보이는 답만 고른다. */
function isOnScreen(row: HTMLElement): boolean {
  const view = log()!.getBoundingClientRect();
  const { left, width } = row.getBoundingClientRect();
  const middle = left + width / 2;
  return view.left <= middle && middle <= view.right;
}

/** 가장 최근 칸인가. 위로 올려 보는 중이면 최근 칸은 화면에 없을 수 있다. */
export function isLatest(item: HTMLElement): boolean {
  const list = item.parentElement;
  return !!list && item.getBoundingClientRect().bottom >= list.getBoundingClientRect().bottom - 1;
}

export const toolsIn = (item: HTMLElement) => item.querySelector<HTMLElement>(TOOLS);

/** 제타는 *별표* 안을 기울임으로 바꿔 그린다. 읽을 때 되돌린다. */
function withStars(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
  const inner = [...node.childNodes].map(withStars).join('');
  return node.nodeName === 'EM' ? `*${inner.trim()}*` : inner;
}

/**
 * 칸을 가리키는 이름. 제타의 data-key 는 새로고침하면 바뀔 수 있어서 글 내용으로 만든다.
 * 답을 다시 뽑으면 글이 달라지므로, 빙의한 글은 그때 본 답에만 붙는다.
 */
export function anchorOf(item: HTMLElement): string | null {
  const text = turnsIn(item)
    .map(({ who, text }) => `${who ?? ''}:${text}`)
    .join('\n');
  if (text === '') return null;
  let hash = 5381;
  for (const char of text) hash = (Math.imul(hash, 33) ^ char.codePointAt(0)!) >>> 0;
  return `${hash.toString(36)}-${text.length}`;
}

export const isComposerEmpty = () => !composer()?.querySelector('textarea')?.value.trim();

/**
 * 제타 입력창에 글을 채운다. 보내는 것은 사람이 한다.
 * 쓰던 글은 앞에 남긴다. "@화자:" 뒤에 붙으면 그 화자의 말이 되어 버린다.
 */
export function fillComposer(text: string): void {
  const input = composer()?.querySelector('textarea');
  if (!input) return;
  const value = [input.value, text].filter((part) => part.trim() !== '').join('\n');
  // React 는 value 를 바로 바꾸면 모른다. 원래의 setter 로 넣고 input 이벤트로 알린다.
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.focus();
  input.setSelectionRange(value.length, value.length);
}

/** 작품이 정한 색. 내 말풍선에서 가져오고, 없으면 제타의 기본 보라를 쓴다. */
export function accent(): string {
  const mine = log()?.querySelector(`.${MINE} .chat`)?.parentElement;
  const color = mine ? getComputedStyle(mine).backgroundColor : '';
  return color && !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(color) ? color : '#6728ff';
}

/** 대화 목록은 아래가 0 이다. */
export function scrollToLatest(): void {
  log()?.scrollTo({ top: 0 });
}
