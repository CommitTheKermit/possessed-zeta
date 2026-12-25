/** 끼워 넣는 조각을 만든다. 어디에 붙일지는 content.ts 가 정한다. */
import type { Passage } from './session.ts';
import { toPieces } from './speech.ts';
import { OURS } from './zeta.ts';

type Child = Node | string | null;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, ...children: Child[]) {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children.filter((child) => child !== null));
  return node;
}

const PATHS = {
  eye: 'M1.3 8S3.700 3.500 8 3.500 14.700 8 14.700 8 12.300 12.500 8 12.500 1.300 8 1.300 8zM8 6.500a1.500 1.500 0 100 3 1.500 1.500 0 000-3z',
  down: 'M3.500 6L8 10.500 12.500 6',
  send: 'M4 2.800v10.400l9.500-5.200z',
  ghost: 'M3.500 13.500V6.500a4.500 4.500 0 019 0v7l-1.500-1.300-1.500 1.300L8 12.200l-1.500 1.300L5 12.200zM6.400 6.500v1M9.600 6.500v1',
  sliders: 'M2 5h6.500M12.500 5H14M2 11h1.500M7.500 11H14M10.500 3a2 2 0 100 4 2 2 0 000-4zM5.500 9a2 2 0 100 4 2 2 0 000-4z',
} as const;

function icon(name: keyof typeof PATHS): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add(`zp-icon-${name}`);
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', PATHS[name]);
  svg.append(path);
  return svg;
}

const face = (src: string | null) => {
  if (!src) return null;
  const img = el('img', 'zp-face');
  img.src = src;
  img.alt = '';
  return img;
};

export function chip(label: string, onPress: () => void, faceSrc: string | null = null, disabled = false) {
  const button = el('button', faceSrc ? 'zp-chip zp-chip-face' : 'zp-chip', face(faceSrc), label);
  button.type = 'button';
  button.disabled = disabled;
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    onPress();
  });
  return button;
}

/** 그림만 있는 단추. 이름은 마우스를 올리면 나온다. */
export function iconChip(name: keyof typeof PATHS, label: string, onPress: () => void) {
  const button = chip('', onPress);
  button.classList.add('zp-chip-icon');
  button.append(icon(name));
  button.title = label;
  button.setAttribute('aria-label', label);
  return button;
}

/** 고르지 않은 캐릭터. 얼굴만 보이고, 누르면 그 캐릭터를 상대한다. */
export function faceChip(who: string, onPress: () => void, src: string | null, disabled: boolean) {
  const button = chip(src ? '' : who.slice(0, 1), onPress, src, disabled);
  button.classList.add('zp-chip-icon');
  button.title = who;
  button.setAttribute('aria-label', `${who} 고르기`);
  return button;
}

const paragraph = (text: string) =>
  el('p', '', ...toPieces(text).map(({ kind, text }) => (kind === 'action' ? el('em', '', text) : text)));

/** 눈 표시를 단 글. 제타의 지문 칸과 같은 자리와 크기를 쓴다. */
export function eyeText(paragraphs: string[]): HTMLElement {
  return el('div', 'zp-eye', icon('eye'), el('div', 'zp-text', ...paragraphs.map(paragraph)));
}

export const thread = (...children: Child[]) => el('div', `${OURS} zp-thread`, ...children);
export const past = (...children: Child[]) => el('div', OURS, ...children);
export const door = (...children: Child[]) => el('div', `${OURS} zp-door`, ...children);
export const actions = (...children: Child[]) => el('div', 'zp-actions', ...children);
export const note = (text: string) => el('span', 'zp-note', text);

/** 끝난 빙의. 한 줄로 접혀 있다가 누르면 펼쳐진다. */
export function folded({ who, paragraphs }: Passage): HTMLElement {
  const body = el('div', '', eyeText(paragraphs));
  body.hidden = true;
  const toggle = el('button', 'zp-fold', nameWith(who, '으로', '로') + ' 있었던 동안', icon('down'));
  toggle.type = 'button';
  toggle.setAttribute('aria-expanded', 'false');
  toggle.addEventListener('click', (event) => {
    event.stopPropagation();
    body.hidden = !body.hidden;
    toggle.setAttribute('aria-expanded', String(!body.hidden));
  });
  return el('div', 'zp-passage', toggle, body);
}

/** 이름 끝 받침에 맞는 조사를 붙인다. 'ㄹ' 받침 뒤에는 '로' 가 온다. */
export function nameWith(name: string, afterFinal: string, afterVowel: string): string {
  const code = name.charCodeAt(name.length - 1) - 0xac00;
  const final = code >= 0 && code <= 11171 ? code % 28 : 0;
  return name + (final === 0 || (afterVowel === '로' && final === 8) ? afterVowel : afterFinal);
}

export type CharacterComposer = { root: HTMLElement; status(text: string, busy: boolean): void; focus(): void };

/** 캐릭터로 쓰는 입력창. 제타의 입력창과 따로 두어 여기에 쓴 말이 제타로 가지 않는다. */
export function characterComposer(
  who: string,
  me: string,
  faceSrc: string | null,
  /** 글을 받지 못했으면 false. 쓴 말을 지우지 않는다. */
  onWrite: (wish: string) => Promise<boolean>,
  onLeave: () => void,
  settings: HTMLElement[],
): CharacterComposer {
  const status = note('');
  const input = el('textarea', 'zp-input');
  input.rows = 1;
  input.placeholder = `${who}의 말이나 행동`;
  input.setAttribute('aria-label', input.placeholder);
  const send = el('button', 'zp-send', icon('send'));
  send.type = 'button';
  send.setAttribute('aria-label', `${nameWith(who, '으로', '로')} 이어 쓰기`);
  const back = chip(`${nameWith(me, '으로', '로')} 돌아가기`, onLeave);

  const fit = () => {
    input.style.height = 'auto';
    input.style.height = `${input.scrollHeight}px`;
  };
  const write = async () => {
    const wish = input.value.trim();
    if (wish === '' || send.disabled || !(await onWrite(wish))) return;
    input.value = '';
    fit();
  };
  send.addEventListener('click', () => void write());
  input.addEventListener('input', fit);
  input.addEventListener('keydown', (event) => {
    event.stopPropagation(); // 제타의 단축키가 반응하지 않게 한다
    const composing = event.isComposing || event.keyCode === 229; // 한글을 조합하는 중의 Enter
    if (event.key !== 'Enter' || event.shiftKey || composing) return;
    event.preventDefault();
    void write();
  });

  const box = el('div', 'zp-box', el('span', 'zp-mode', face(faceSrc), who), input, send);
  return {
    root: el('div', `${OURS} zp-composer`, el('div', 'zp-row', back, ...settings, status), box),
    status(text, busy) {
      status.textContent = text;
      send.disabled = back.disabled = input.readOnly = busy;
    },
    focus: () => input.focus(),
  };
}

/** 눈을 감았다 뜨는 사이에 화면을 바꾼다. */
export async function blink(change: () => void): Promise<void> {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return change();
  const lids = el('div', `${OURS} zp-lids`);
  document.body.append(lids);
  const move = (from: string, to: string) =>
    lids.animate([{ '--zp-open': from }, { '--zp-open': to }] as Keyframe[], {
      duration: 300,
      easing: 'cubic-bezier(.4, 0, .2, 1)',
      fill: 'forwards',
    }).finished;
  try {
    await move('125vh', '0px');
    change();
    await move('0px', '125vh');
  } finally {
    lids.remove();
  }
}
