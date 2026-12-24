/** Claude 가 쓰는 글쓴이. 부르기 전에 하루 한도를 보고, 부른 뒤에는 늘 기록한다. */
import type Anthropic from '@anthropic-ai/sdk';
import type { Prompts } from '../src/prompts.ts';
import { fromZetaInput } from '../src/speech.ts';
import { WriterError, type Job, type Scene, type Writer } from '../src/writer.ts';
import { costOf, inputOf, type Ledger } from './ledger.ts';
import { actTask, DECLINED, handBackTask, openTask, peekTask, rules, sceneText } from './prompts.ts';

export const DEFAULT_MODEL = 'claude-haiku-5-5';

/** 크롬은 30초 넘게 답이 없는 확장 프로그램의 요청을 끊는다. */
const TIMEOUT = 28_000;

export function claudeWriter(client: Anthropic, model: string, ledger: Ledger, prompts: Prompts): Writer {
  async function ask(job: Job, scene: Scene, task: string): Promise<string> {
    if (await ledger.isSpent()) throw new WriterError('오늘은 여기까지 볼 수 있어요. 내일 다시 이어져요.');

    const started = Date.now();
    const record = (result: string, message?: Anthropic.Beta.BetaMessage) =>
      ledger.record({
        at: new Date(started).toISOString(),
        job,
        model: message?.model ?? model,
        input: message ? inputOf(message.usage) : 0,
        output: message?.usage.output_tokens ?? 0,
        ms: Date.now() - started,
        usd: message ? priceOf(message) : 0,
        result,
      });

    const message = await send(client, model, rules(prompts, scene), scene, task).catch(async (error: Error) => {
      await record(error.constructor.name);
      throw error;
    });
    const text = message.content.flatMap((block) => (block.type === 'text' ? block.text : [])).join('').trim();
    if (message.stop_reason === 'refusal' || text.startsWith(DECLINED)) {
      await record('refusal', message);
      throw new WriterError('여기서는 더 보이지 않아요. 다르게 이어 보세요.');
    }
    const complete = message.stop_reason === 'end_turn' && text !== '';
    await record(complete ? 'ok' : `unusable: ${message.stop_reason}`, message);
    if (!complete) throw new Error(`쓸 수 없는 답: ${message.stop_reason}`);
    return text;
  }

  return {
    peek: (scene) => ask('peek', scene, peekTask(prompts, scene)),
    open: async (scene, soFar) => paragraphs(await ask('open', scene, openTask(prompts, scene, soFar))),
    act: async (scene, soFar, wish) => paragraphs(await ask('act', scene, actTask(prompts, scene, soFar, wish))),
    async handBack(scene, soFar, wishes) {
      const speeches = fromZetaInput(await ask('handBack', scene, handBackTask(prompts, scene, soFar, wishes)));
      if (speeches.length === 0) throw new Error('돌려줄 말과 지문을 찾지 못했다');
      return speeches;
    },
  };
}

function send(client: Anthropic, model: string, system: string, scene: Scene, task: string) {
  return client.beta.messages.create(
    {
      model,
      max_tokens: 4000,
      output_config: { effort: 'low' }, // 기다리는 시간을 줄인다
      system,
      messages: [
        {
          role: 'user',
          content: [
            // 한 번 빙의하는 동안 대화는 그대로라서, 두 번째 부탁부터는 싸게 읽는다
            { type: 'text', text: sceneText(scene), cache_control: { type: 'ephemeral' } },
            { type: 'text', text: task },
          ],
        },
      ],
      // 거절하면 다른 모델이 이어받는다. Haiku 에는 이 기능이 없다
      ...(model.includes('haiku') ? {} : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }),
    },
    { timeout: TIMEOUT, maxRetries: 0 },
  );
}

/** 다른 모델이 이어받았으면 시도마다 사용량이 따로 온다. */
function priceOf({ model, usage }: Anthropic.Beta.BetaMessage): number {
  const tries = usage.iterations?.filter((one) => one.type === 'message' || one.type === 'fallback_message') ?? [];
  if (tries.length === 0) return costOf(model, usage);
  return tries.reduce((sum, one) => sum + costOf(one.model ?? model, one), 0);
}

const paragraphs = (text: string) => text.split(/\n\s*\n/).map((one) => one.trim()).filter(Boolean);
