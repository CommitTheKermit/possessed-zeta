/**
 * 제타 채팅 화면에 빙의를 끼워 넣는다.
 *
 * 흐름: 속마음 보기(openPeek) -> 그 캐릭터로 계속하기(becomeCharacter) -> 이어 쓰기(write) -> 돌아가기(leave)
 *
 * 제타는 화면을 수시로 지웠다가 다시 그린다. 그래서 "무엇을 붙일지"는 늘 session 과 passages 에 두고,
 * 화면이 바뀔 때마다 attach 가 빠진 것만 다시 붙인다.
 */
import { relayWriter as writer } from './relay-writer.ts';
import { act, inZeta, passageOf, peek, possess, type Passage, type Session } from './session.ts';
import { openAbout, openPrompts } from './sheet.ts';
import { toZetaInput } from './speech.ts';
import { keyOf, loadPassages, savePassage, type Passages } from './store.ts';
import {
  actions,
  blink,
  characterComposer,
  chip,
  door,
  eyeText,
  faceChip,
  folded,
  iconChip,
  nameWith,
  note,
  past,
  thread,
  type CharacterComposer,
} from './view.ts';
import { WriterError, type Scene } from './writer.ts';
import * as zeta from './zeta.ts';

const SEND_TIP = '보내야 이야기에 남아요. 고쳐도 됩니다.';
const LOST_TIP = '있었던 일을 옮겨 적지 못했어요. 읽던 글은 여기 남아 있어요.';

let session: Session = inZeta;
let passages: Passages = new Map();
/** 여럿이 나온 답에서 고른 캐릭터. 고르지 않았으면 마지막에 나온 캐릭터를 상대한다. */
let chosen: string | null = null;
/** 속마음을 연 순간의 장면. 빙의가 끝날 때까지 바꾸지 않는다. */
let scene: Scene | null = null;
let face: string | null = null;
let home: HTMLElement | null = null;
let composer: CharacterComposer | null = null;
/** 글을 기다리는 동안 또 누르는 것을 막는다. */
let waiting = false;
let message = '';

// ---- 흐름 ----

/** 글쓴이에게 부탁하고 기다린다. 글을 받지 못하면 하던 자리에 그대로 둔다. */
async function ask<T>(waitingText: string, job: () => Promise<T>, then: (answer: T) => void | Promise<void>) {
  if (waiting) return false;
  waiting = true;
  message = waitingText;
  attach();
  try {
    const answer = await job();
    message = '';
    await then(answer);
    return true;
  } catch (error) {
    console.error('[포제스드 제타]', error);
    message = error instanceof WriterError ? error.message : '눈앞이 흐려졌어요. 다시 해 보세요.';
    return false;
  } finally {
    waiting = false;
    attach();
  }
}

function openPeek(anchor: string, speaker: Speaker) {
  const now = readScene(speaker.who);
  const room = zeta.log();
  void ask(
    `${now.who}의 마음을 들여다보는 중`,
    () => writer.peek(now),
    (thought) => {
      session = peek(anchor, now.who, thought);
      scene = now;
      face = speaker.face;
      home = room;
      zeta.scrollToLatest();
    },
  );
}

function closePeek() {
  session = inZeta;
  attach();
}

function becomeCharacter() {
  const now = scene;
  if (!now || session.kind !== 'peeking') return;
  const soFar = session.paragraphs;
  void ask(
    '눈을 감는 중',
    () => writer.open(now, soFar),
    (opening) =>
      blink(() => {
        session = possess(session, opening);
        attach();
        zeta.scrollToLatest();
        composer?.focus();
      }),
  );
}

async function write(wish: string) {
  const now = scene;
  if (!now || session.kind !== 'possessing') return false;
  const soFar = session.paragraphs;
  return ask(
    '이어 쓰는 중',
    () => writer.act(now, soFar, wish),
    (written) => {
      session = act(session, wish, written);
      zeta.scrollToLatest();
    },
  );
}

/** 먼저 돌아오고, 있었던 일은 그 뒤에 받아 적는다. 글을 받지 못해도 빙의에 갇히지 않는다. */
function leave() {
  const now = scene;
  if (!now || session.kind !== 'possessing') return;
  const { paragraphs, wishes } = session;
  const leftRoom = () => zeta.log() !== home;
  void ask(
    wishes.length === 0 ? '제자리로 돌아오는 중' : '있었던 일을 옮겨 적는 중',
    async () => {
      await blink(backToZeta);
      if (wishes.length === 0 || leftRoom()) return [];
      return writer.handBack(now, paragraphs, wishes).catch((cause) => {
        if (leftRoom()) return [];
        throw new WriterError(LOST_TIP, { cause });
      });
    },
    (speeches) => {
      if (speeches.length === 0 || leftRoom()) return;
      zeta.fillComposer(toZetaInput(speeches));
      message = SEND_TIP;
    },
  );
}

/** 쓰던 글을 남기고 원래 화면으로 돌린다. */
function backToZeta() {
  const passage = session.kind === 'zeta' ? null : passageOf(session, passages.get(keyOf(session)));
  session = inZeta;
  if (passage) void keep(passage);
  attach();
}

/** 저장을 기다리는 사이에 화면을 다시 그려도 보이게, 먼저 넣고 저장한다. */
async function keep(passage: Passage) {
  passages.set(keyOf(passage), passage);
  await savePassage(passage);
}

// ---- 장면 읽기 ----

type Speaker = { who: string; face: string | null };

/** 가장 최근에 캐릭터가 말한 칸에서, 말한 캐릭터를 나온 차례대로 한 번씩 */
function speakers(): Speaker[] {
  const speakersIn = (item: HTMLElement) => {
    const found = new Map<string, Speaker>();
    for (const { mine, who, face } of zeta.turnsIn(item)) {
      if (!mine && who !== null && !found.has(who)) found.set(who, { who, face });
    }
    return [...found.values()];
  };
  return zeta.items().map(speakersIn).findLast((found) => found.length > 0) ?? [];
}

function choose(who: string) {
  chosen = who;
  attach();
}

/** 제타는 화면 가까이에 있는 대화만 그려 둔다. 여기서 읽는 것도 그만큼이다. */
function readScene(who: string): Scene {
  const turns = zeta.items().flatMap(zeta.turnsIn);
  const me = turns.findLast((turn) => turn.mine && turn.who !== null)?.who ?? '나';
  return { who, me, talk: turns.map((turn) => ({ who: turn.mine ? me : turn.who, text: turn.text })) };
}

// ---- 붙이기 ----

/** 붙일 조각. mark 가 같으면 이미 붙은 것을 그대로 두고, before 가 없으면 칸 끝에 붙인다. */
type Piece = { mark: string; before?: Element | null; draw: () => HTMLElement };

function place(item: HTMLElement, name: string, piece: Piece | null) {
  const old = item.querySelector<HTMLElement>(`[data-zp="${name}"]`);
  if (!piece) return old?.remove();
  const before = piece.before ?? null;
  const parent = before?.parentElement ?? item;
  const same = old?.dataset.mark === piece.mark;
  if (same && old.parentElement === parent && old.nextElementSibling === before) return;
  const next = same ? old : piece.draw();
  next.dataset.zp = name;
  next.dataset.mark = piece.mark;
  if (!same) old?.remove();
  parent.insertBefore(next, before);
}

/** 인물마다 따로인 설정과 모두 함께 쓰는 설정은 단추가 다르다. */
const settings = (who: string) => [
  iconChip('ghost', `${who}의 설명`, () => void openAbout(who)),
  iconChip('sliders', '글 쓰는 법', () => void openPrompts()),
];

function doorPiece(item: HTMLElement, anchor: string | null): Piece | null {
  if (session.kind === 'possessing' || !anchor || !zeta.isLatest(item) || zeta.isStreaming()) return null;
  if (session.kind === 'peeking' && session.anchor === anchor) return null; // 속마음이 이 답에 펼쳐져 있다
  const all = speakers();
  const speaker = all.find(({ who }) => who === chosen) ?? all.at(-1);
  if (!speaker) return null;
  return {
    mark: `${speaker.who}:${anchor}:${waiting}:${message}`,
    before: zeta.toolsIn(item),
    draw: () =>
      door(
        ...all.map((one) =>
          one === speaker
            ? chip(`${one.who}의 속마음`, () => openPeek(anchor, one), one.face, waiting)
            : faceChip(one.who, () => choose(one.who), one.face, waiting),
        ),
        ...settings(speaker.who),
        note(message),
      ),
  };
}

function threadPiece(anchor: string | null): Piece | null {
  if (session.kind === 'zeta' || session.anchor !== anchor) return null;
  const { kind, who, paragraphs } = session;
  if (kind === 'possessing') return { mark: `${kind}:${paragraphs.length}`, draw: () => thread(eyeText(paragraphs)) };
  return {
    mark: `${kind}:${waiting}:${message}`,
    draw: () =>
      thread(
        eyeText(paragraphs),
        actions(
          chip(`${nameWith(who, '으로', '로')} 계속하기`, becomeCharacter, face, waiting),
          chip('접기', closePeek, null, waiting),
          note(message),
        ),
      ),
  };
}

function passagePiece(anchor: string | null): Piece | null {
  const here = [...passages.values()].filter((passage) => passage.anchor === anchor);
  if (here.length === 0) return null;
  return { mark: here.map(({ paragraphs }) => paragraphs.length).join(), draw: () => past(...here.map(folded)) };
}

function attach() {
  leaveIfRoomChanged();
  if (message === SEND_TIP && zeta.isComposerEmpty()) message = ''; // 보냈거나 지웠다
  for (const item of zeta.items()) {
    const anchor = zeta.anchorOf(item);
    place(item, 'door', doorPiece(item, anchor));
    place(item, 'thread', threadPiece(anchor));
    const below = item.querySelector(':scope > [data-zp="thread"]');
    const passage = passagePiece(anchor);
    place(item, 'passage', passage && { ...passage, before: below });
  }
  attachComposer();
}

function attachComposer() {
  const possessing = session.kind === 'possessing';
  document.documentElement.classList.toggle('zp-possessing', possessing);
  if (!possessing || !scene) {
    composer?.root.remove();
    composer = null;
    return;
  }
  const { who, me } = scene;
  composer ??= characterComposer(who, me, face, write, leave, settings(who));
  composer.status(message, waiting);
  composer.root.style.setProperty('--zp-accent', zeta.accent());
  const zetaBox = zeta.composer();
  if (zetaBox && zetaBox.nextElementSibling !== composer.root) zetaBox.after(composer.root);
}

/** 다른 방으로 가면 대화 목록이 새로 생긴다. */
function leaveIfRoomChanged() {
  if (session.kind !== 'zeta' && zeta.log() !== home) backToZeta();
}

// ---- 시작 ----

let scheduled = false;
/** 여러 번 불러도 다음 그리기 전에 한 번만 붙인다. */
function attachSoon() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    attach();
  });
}

function isOurs(node: Node): boolean {
  const element = node instanceof Element ? node : node.parentElement;
  return element?.closest(`.${zeta.OURS}`) != null;
}

void loadPassages().then((loaded) => {
  passages = loaded;
  new MutationObserver((changes) => {
    if (changes.some(({ target }) => !isOurs(target))) attachSoon();
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  // 다시 뽑은 답을 옆으로 넘기면 글은 그대로고 자리만 바뀐다
  document.addEventListener('transitionend', attachSoon);
  attach();
});
