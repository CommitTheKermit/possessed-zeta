/** 옵션 화면: 프롬프트를 보고 고친다. 화면의 글은 static/prompts.html 에 있다. */
import { DEFAULTS, type Prompts } from './prompts.ts';
import { loadPrompts, savePrompts } from './store.ts';

const form = document.querySelector('form')!;
const status = form.querySelector('output')!;
const save = form.querySelector<HTMLButtonElement>('footer button')!;
const fields = [...form.querySelectorAll('textarea')].map((input) => {
  const name = input.name as keyof Prompts;
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.textContent = '기본으로 되돌리기';
  reset.addEventListener('click', () => {
    input.value = DEFAULTS[name];
    refresh();
    input.focus(); // 누른 단추가 사라지므로 자리를 옮겨 준다
  });
  input.after(reset);
  return { name, input, reset };
});

let saved = DEFAULTS;
const isEdited = () => fields.some(({ name, input }) => input.value !== saved[name]);

function refresh() {
  for (const { name, input, reset } of fields) reset.hidden = input.value === DEFAULTS[name];
  save.disabled = !isEdited();
  status.textContent = isEdited() ? '아직 저장하지 않았습니다.' : '';
}

async function show() {
  saved = await loadPrompts();
  for (const { name, input } of fields) input.value = saved[name];
  refresh();
}

form.addEventListener('input', refresh);
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  await savePrompts(Object.fromEntries(fields.map(({ name, input }) => [name, input.value])) as Prompts);
  await show();
  status.textContent = '저장했습니다. 다음 글부터 이대로 씁니다.';
});
addEventListener('beforeunload', (event) => {
  if (isEdited()) event.preventDefault();
});

void show();
