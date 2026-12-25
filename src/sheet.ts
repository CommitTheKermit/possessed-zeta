/** 대화방 안에서 캐릭터 설명과 프롬프트를 고치는 창. 쓰는 대로 저장하므로 저장 단추가 없다. */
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

/** 제타는 대화 칸을 수시로 다시 그린다. 쓰던 글이 사라지지 않게 대화 칸이 아니라 화면 위에 띄운다. */
export async function openSheet(who: string): Promise<void> {
  const [about, prompts] = await Promise.all([loadAbout(who), loadPrompts()]);
  if (document.querySelector('.zp-sheet')) return; // 읽는 사이에 또 눌렀다

  const aboutField = field(`${who}의 설명`, '이름이 같은 캐릭터에 늘 함께 붙습니다.', about, (text) => void saveAbout(who, text));
  aboutField.input.placeholder = '말투, 성격, 배경, 겉모습을 적어 주세요. 작품 소개의 글을 붙여 넣어도 됩니다.';
  aboutField.input.maxLength = 3000;

  const promptFields = (Object.keys(PROMPT_FIELDS) as (keyof Prompts)[]).map((name) => {
    const [label, when] = PROMPT_FIELDS[name];
    const save = (text: string) => {
      prompts[name] = text;
      reset.hidden = text === DEFAULTS[name];
      void savePrompts(prompts);
    };
    const { root, input } = field(label, when, prompts[name], save);
    const reset = chip('기본으로 되돌리기', () => {
      input.value = DEFAULTS[name];
      save(input.value);
      input.focus(); // 누른 단추가 사라지므로 자리를 옮겨 준다
    });
    reset.hidden = prompts[name] === DEFAULTS[name];
    root.append(reset);
    return root;
  });

  const promptSection = el(
    'details',
    '',
    el('summary', '', '글 쓰는 법'),
    el('p', 'zp-note', '{캐릭터}와 {나} 자리에는 대화방의 이름이 들어갑니다. 비워 두면 기본 글을 씁니다.'),
    ...promptFields,
  );
  const header = el('header', '', el('h2', '', who), chip('닫기', () => sheet.close()));
  const sheet = el('dialog', `${OURS} zp-sheet`, el('div', '', header, aboutField.root, promptSection));
  sheet.setAttribute('aria-label', `${who}의 설명과 글 쓰는 법`);
  sheet.addEventListener('keydown', (event) => event.stopPropagation()); // 제타의 단축키가 반응하지 않게 한다
  sheet.addEventListener('pointerdown', (event) => event.target === sheet && sheet.close()); // 창 밖을 눌렀다
  sheet.addEventListener('close', () => sheet.remove());
  document.body.append(sheet);
  sheet.showModal();
  aboutField.input.focus();
}

function field(name: string, when: string, text: string, onEdit: (text: string) => void) {
  const input = el('textarea', '');
  input.value = text;
  input.spellcheck = false;
  input.addEventListener('input', () => onEdit(input.value));
  const label = el('label', '', el('span', 'zp-field-name', name), el('span', 'zp-note', when), input);
  return { root: el('section', '', label), input };
}
