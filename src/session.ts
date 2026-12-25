/**
 * 지금 누구의 눈으로 보고 있는가.
 * 화면도 저장소도 모르는 규칙만 둔다. 붙이고 그리는 일은 content.ts 와 view.ts 가 한다.
 *
 * anchor 는 글이 붙은 제타 메시지를 가리킨다(zeta.ts 의 anchorOf).
 */
export type Session =
  | { kind: 'zeta' }
  | { kind: 'peeking'; anchor: string; who: string; paragraphs: string[] }
  | { kind: 'possessing'; anchor: string; who: string; paragraphs: string[]; wishes: string[] };

/** 끝난 빙의. 제타가 아니라 이 브라우저에 남는다. */
export type Passage = { anchor: string; who: string; paragraphs: string[] };

export const inZeta: Session = { kind: 'zeta' };

export function peek(anchor: string, who: string, thought: string): Session {
  return { kind: 'peeking', anchor, who, paragraphs: [thought] };
}

export function possess(session: Session, opening: string[]): Session {
  if (session.kind !== 'peeking') return session;
  const { anchor, who, paragraphs } = session;
  return { kind: 'possessing', anchor, who, paragraphs: [...paragraphs, ...opening], wishes: [] };
}

/** wish 는 내가 정한 말이나 행동, written 은 그것을 받아 이어진 글이다. */
export function act(session: Session, wish: string, written: string[]): Session {
  if (session.kind !== 'possessing') return session;
  return {
    ...session,
    paragraphs: [...session.paragraphs, ...written],
    wishes: [...session.wishes, wish],
  };
}

/**
 * 돌아올 때 남길 글. 아무것도 하지 않고 돌아오면 남길 것이 없다.
 * 같은 메시지에서 같은 캐릭터가 또 되었으면 앞서 남긴 글(earlier) 뒤에 잇는다.
 */
export function passageOf(session: Session, earlier?: Passage): Passage | null {
  if (session.kind !== 'possessing' || session.wishes.length === 0) return null;
  const { anchor, who, paragraphs } = session;
  return { anchor, who, paragraphs: [...(earlier?.paragraphs ?? []), ...paragraphs] };
}
