/** 고칠 수 있는 부탁(src/prompts.ts)에 이름과 지금까지의 글을 채워, Claude 에게 보낼 글로 만든다. */
import type { Prompts } from '../src/prompts.ts';
import type { Scene } from '../src/writer.ts';

/** 쓸 수 없는 장면일 때 Claude 가 글 대신 쓰는 말. 사과문이 속마음으로 나오지 않게 한다. */
export const DECLINED = '[거절]';

const fill = (prompt: string, { who, me }: Scene) =>
  prompt.replace(/\{(캐릭터|나)\}/g, (_, name) => (name === '나' ? me : who));

const sofarText = (soFar: string[]) => `<지금까지의 1인칭 글>\n${soFar.join('\n\n')}\n</지금까지의 1인칭 글>`;

const aboutText = (about = '') => (about.trim() === '' ? '' : `<캐릭터 설명>\n${about.trim()}\n</캐릭터 설명>\n\n`);

export const sceneText = ({ talk, about }: Scene) =>
  `${aboutText(about)}<대화>\n${talk.map(({ who, text }) => `${who ?? '내레이터'}: ${text}`).join('\n\n')}\n</대화>`;

/** 거절하는 법은 claude.ts 와의 약속이라 고칠 수 없게 여기서 붙인다. */
export const rules = (prompts: Prompts, scene: Scene) =>
  `${fill(prompts.rules, scene)}\n- 쓸 수 없는 장면이면 다른 말 없이 ${DECLINED} 만 쓴다.`;

export const peekTask = (prompts: Prompts, scene: Scene) => fill(prompts.peek, scene);

export const openTask = (prompts: Prompts, scene: Scene, soFar: string[]) =>
  `${sofarText(soFar)}\n\n${fill(prompts.open, scene)}`;

export const actTask = (prompts: Prompts, scene: Scene, soFar: string[], wish: string) =>
  `${sofarText(soFar)}

<독자가 정한 ${scene.who}의 말이나 행동>
${wish}
</독자가 정한 ${scene.who}의 말이나 행동>

${fill(prompts.act, scene)}`;

export const handBackTask = (prompts: Prompts, scene: Scene, soFar: string[], wishes: string[]) =>
  `${sofarText(soFar)}

<독자가 정한 것>
${wishes.map((wish, i) => `${i + 1}. ${wish}`).join('\n')}
</독자가 정한 것>

${fill(prompts.handBack, scene)}`;
