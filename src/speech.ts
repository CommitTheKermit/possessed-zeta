/** 한 사람의 말. who 가 null 이면 지문(내레이터)이다. */
export type Speech = { who: string | null; text: string };

const NARRATOR = '내레이터';

/**
 * 제타 입력창이 알아듣는 "@화자: 글" 로 바꾼다.
 * 제타는 @ 가 나올 때마다 화자가 바뀐다고 보므로, 글 안의 @ 는 지운다.
 * 제타가 쓰는 지문은 *별표* 로 감싸 기울어져 있어서, 지문은 똑같이 감싼다.
 */
export function toZetaInput(speeches: Speech[]): string {
  return speeches
    .map(({ who, text }) => ({ who: who ?? NARRATOR, text: text.replace(/[@＠]/g, '').trim() }))
    .filter(({ text }) => text !== '')
    .map(({ who, text }) => (who === NARRATOR ? `@${who}: *${text.replaceAll('*', '')}*` : `@${who}: ${text}`))
    .join('\n');
}

/** toZetaInput 의 반대. "@화자: 글" 모양이 아닌 줄은 버린다. */
export function fromZetaInput(input: string): Speech[] {
  return [...input.matchAll(/^@([^:\n]+): *(.+)$/gm)].map(([, who, text]) => ({
    who: who === NARRATOR ? null : who!,
    text: text!,
  }));
}

export type Piece = { kind: 'action' | 'line'; text: string };

/** *별표* 안은 행동과 생각, 밖은 입 밖에 낸 대사다. 제타와 같은 규칙이다. */
export function toPieces(paragraph: string): Piece[] {
  return paragraph
    .split(/(\*[^*]+\*)/)
    .filter((part) => part !== '')
    .map((part) =>
      /^\*[^*]+\*$/.test(part) ? { kind: 'action', text: part.slice(1, -1) } : { kind: 'line', text: part },
    );
}
