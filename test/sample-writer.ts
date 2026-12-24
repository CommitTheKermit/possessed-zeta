import { WriterError, type Writer } from '../src/writer.ts';

/** AI 없이 화면과 흐름만 시험하는 글쓴이. '거절해 줘' 라고 쓰면 거절한다. */
export const sampleWriter: Writer = {
  async peek({ who }) {
    return `*(시험용 글) ${who}의 속마음이 여기에 나온다.*`;
  },
  async open({ who, me }) {
    return [`*(시험용 글) ${who}의 눈에 비친 ${me}의 모습이 여기에 나온다.*`];
  },
  async act({ me }, _soFar, wish) {
    if (wish === '거절해 줘') throw new WriterError('여기서는 더 보이지 않아요. 다르게 이어 보세요.');
    return [wish, `*(시험용 글) ${me}의 반응이 여기에 이어진다.*`];
  },
  async handBack({ who }, _soFar, wishes) {
    return wishes.map((wish) => {
      const action = wish.match(/^\*([^*]+)\*$/)?.[1];
      return action ? { who: null, text: action } : { who, text: wish };
    });
  },
};
