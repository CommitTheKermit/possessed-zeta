import type { Speech } from './speech.ts';

/** 글쓴이가 알아야 하는 장면. me 는 내가 제타에서 쓰는 이름이다. */
export type Scene = { who: string; me: string; talk: Speech[] };

/** 캐릭터의 눈으로 글을 쓰는 쪽. 다음 단계에서 Claude 가 이 자리에 들어온다. */
export interface Writer {
  /** 방금 장면에서 캐릭터가 속으로만 한 생각 */
  peek(scene: Scene): Promise<string>;
  /** 빙의한 순간 캐릭터의 눈에 보이는 것 */
  open(scene: Scene): Promise<string[]>;
  /** 내가 정한 말이나 행동을 캐릭터의 1인칭으로 쓰고, 이어서 벌어진 일을 쓴다 */
  act(scene: Scene, soFar: string[], wish: string): Promise<string[]>;
  /** 있었던 일을 제타에 돌려줄 말과 지문으로 줄인다 */
  handBack(scene: Scene, soFar: string[], wishes: string[]): Promise<Speech[]>;
}

/** AI 없이 화면과 흐름만 시험하는 글쓴이. 진짜 글로 오해하지 않게 시험용이라고 적는다. */
export const sampleWriter: Writer = {
  async peek({ who }) {
    return `*(시험용 글) ${who}의 속마음이 여기에 나온다. 지금은 AI를 부르지 않는다.*`;
  },
  async open({ who, me }) {
    return [`*(시험용 글) ${who}의 눈에 비친 ${me}의 모습이 여기에 나온다.*`];
  },
  async act({ me }, _soFar, wish) {
    return [wish, `*(시험용 글) ${me}의 반응이 여기에 이어진다.*`];
  },
  async handBack({ who }, _soFar, wishes) {
    return wishes.map((wish) => {
      const action = wish.match(/^\*([^*]+)\*$/)?.[1];
      return action ? { who: null, text: action } : { who, text: wish };
    });
  },
};
