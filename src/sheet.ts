/** 대화방 안에서 설정을 고치는 창 둘: 인물마다 따로인 설명과, 모든 인물이 함께 쓰는 글 쓰는 법. 쓰는 대로 저장한다. */
import { DEFAULTS, type Prompts } from './prompts.ts';
import { loadAbout, loadPrompts, saveAbout, savePrompts } from './store.ts';
import { chip, el } from './view.ts';
import { OURS } from './zeta.ts';

const PROMPT_FIELDS: Record<keyof Prompts, [name: string, when: string]> = {
  rules: ['늘 함께', '아래 네 가지에 모두 붙습니다.'],
  peek: ['속마음', '속마음을 볼 때.'],
  open: ['눈을 뜬 순간', '그 캐릭터로 계속하기를 누를 때.'],
  act: ['이어 쓰기', '캐릭터의 말이나 행동을 썼을 때.'],
  handBack: ['돌아가기', '나로 돌아올 때. @로 시작하는 두 줄은 남겨 두어야 입력창이 채워집니다.'],
};

export async function openAbout(who: string): Promise<void> {
  const { root, input } = field('말투, 성격, 배경, 겉모습', await loadAbout(who), (text) => void saveAbout(who, text));
  input.placeholder = '작품 소개의 글을 붙여 넣어도 됩니다.';
  input.maxLength = 3000;
  show(`${who}의 설명`, '이름이 같은 캐릭터에 늘 함께 붙습니다.', root);
}

export async function openPrompts(): Promise<void> {
  const prompts = await loadPrompts();
  const fields = (Object.keys(PROMPT_FIELDS) as (keyof Prompts)[]).map((name) => {
    const [label, when] = PROMPT_FIELDS[name];
    const save = (text: string) => {
      prompts[name] = text;
      reset.hidden = text === DEFAULTS[name];
      void savePrompts(prompts);
    };
    const { root, input } = field(label, prompts[name], save, when);
    const reset = chip('기본으로 되돌리기', () => {
      input.value = DEFAULTS[name];
      save(input.value);
      input.focus(); // 누른 단추가 사라지므로 자리를 옮겨 준다
    });
    reset.hidden = prompts[name] === DEFAULTS[name];
    root.append(reset);
    return root;
  });
  const about = '모든 캐릭터가 함께 씁니다. {캐릭터}와 {나} 자리에는 대화방의 이름이 들어갑니다. 비워 두면 기본 글을 씁니다.';
  show('글 쓰는 법', about, ...fields);
}

function field(name: string, text: string, onEdit: (text: string) => void, when = '') {
  const input = el('textarea', '');
  input.value = text;
  input.spellcheck = false;
  input.addEventListener('input', () => onEdit(input.value));
  const label = el('label', '', el('span', 'zp-field-name', name), when ? el('span', 'zp-note', when) : null, input);
  return { root: el('section', '', label), input };
}

/** 제타는 대화 칸을 수시로 다시 그린다. 쓰던 글이 사라지지 않게 대화 칸이 아니라 화면 위에 띄운다. */
function show(title: string, about: string, ...fields: HTMLElement[]) {
  if (document.querySelector('.zp-sheet')) return; // 저장된 글을 읽는 사이에 또 눌렀다
  const header = el('header', '', el('h2', '', title), chip('닫기', () => sheet.close()));
  const sheet = el('dialog', `${OURS} zp-sheet`, el('div', '', header, el('p', 'zp-note', about), ...fields));
  sheet.setAttribute('aria-label', title);
  sheet.addEventListener('keydown', (event) => event.stopPropagation()); // 제타의 단축키가 반응하지 않게 한다
  sheet.addEventListener('pointerdown', (event) => event.target === sheet && sheet.close()); // 창 밖을 눌렀다
  sheet.addEventListener('close', () => sheet.remove());
  document.body.append(sheet);
  sheet.showModal();
  sheet.querySelector('textarea')?.focus({ preventScroll: true });
}
