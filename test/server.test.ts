/** 중계 서버를 가짜 Claude 응답으로 시험한다. 돈이 드는 호출은 하지 않는다. */
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import Anthropic from '@anthropic-ai/sdk';
import { claudeWriter } from '../server/claude.ts';
import { fileLedger } from '../server/file-ledger.ts';
import { costOf, type Call } from '../server/ledger.ts';
import { relay } from '../server/relay.ts';
import { DEFAULTS } from '../src/prompts.ts';
import type { Ask, Scene } from '../src/writer.ts';
import { sampleWriter } from './sample-writer.ts';

const scene: Scene = { who: '이브', me: 'Guest', talk: [{ who: null, text: '비가 온다.' }, { who: 'Guest', text: '비밀 이야기' }] };
const usage = { input_tokens: 1000, cache_creation_input_tokens: 0, cache_read_input_tokens: 2000, output_tokens: 500 };

/** 정해진 답을 돌려주는 Claude 와, 그가 받은 요청과 남긴 기록 */
function setup(text: string, { stop = 'end_turn', status = 200, dailyUsd = 1, model = 'claude-opus-5-6', prompts = DEFAULTS } = {}) {
  const file = join(mkdtempSync(join(tmpdir(), 'ledger-')), 'logs/calls.jsonl');
  const requests: any[] = [];
  const client = new Anthropic({
    apiKey: 'test',
    fetch: async (_url, init) => {
      requests.push(JSON.parse(String(init?.body)));
      const body = { type: 'message', role: 'assistant', model, stop_reason: stop, usage, content: [{ type: 'text', text }] };
      return Response.json(status === 200 ? body : { type: 'error', error: { type: 'overloaded_error', message: '' } }, { status });
    },
  });
  const calls = (): Call[] => readFileSync(file, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  return { writer: claudeWriter(client, model, fileLedger(file, dailyUsd), prompts), requests, calls, file };
}

test('이어 쓴 글을 문단으로 나누고, 부른 기록을 대화 본문 없이 남긴다', async () => {
  const { writer, requests, calls, file } = setup('가자.\n\n*그가 웃었다.*\n');
  assert.deepEqual(await writer.act(scene, ['*앞선 글*'], '가자'), ['가자.', '*그가 웃었다.*']);
  const sent = JSON.stringify(requests[0].messages);
  for (const part of ['비밀 이야기', '앞선 글', '가자']) assert.ok(sent.includes(part), `${part} 를 보내야 한다`);
  const [call] = calls();
  assert.deepEqual([call!.job, call!.model, call!.input, call!.output, call!.result], ['act', 'claude-opus-5-6', 3000, 500, 'ok']);
  assert.equal(call!.usd.toFixed(4), '0.0144');
  assert.ok(!readFileSync(file, 'utf8').includes('비밀'));
});

test('고친 프롬프트에 이름을 채워 보내고, 거절하는 법은 늘 붙인다', async () => {
  const { writer, requests } = setup('*생각*', { prompts: { ...DEFAULTS, rules: '짧게.', peek: '{캐릭터}가 {나}를 본다.' } });
  await writer.peek(scene);
  assert.match(requests[0].system, /^짧게\.\n.*\[거절\]/);
  assert.equal(requests[0].messages[0].content.at(-1).text, '이브가 Guest를 본다.');
});

test('적어 둔 캐릭터 설명은 대화 앞에 붙고, 비어 있으면 아무것도 붙지 않는다', async () => {
  const { writer, requests } = setup('*생각*');
  await writer.peek({ ...scene, about: ' 북쪽에서 온 용병. ' });
  await writer.peek({ ...scene, about: ' ' });
  await writer.peek(scene); // 설명을 모르는 옛 확장 프로그램
  const [described, blank, old] = requests.map((request) => request.messages[0].content[0].text);
  assert.ok(described.startsWith('<캐릭터 설명>\n북쪽에서 온 용병.\n</캐릭터 설명>\n\n<대화>'));
  assert.ok(blank.startsWith('<대화>'));
  assert.equal(blank, old);
});

test('돌아올 때의 답을 말과 지문으로 읽는다', async () => {
  const { writer } = setup('@이브: 비켜.\n@내레이터: 이브가 문을 연다.');
  assert.deepEqual(await writer.handBack(scene, [], ['비켜.']), [{ who: '이브', text: '비켜.' }, { who: null, text: '이브가 문을 연다.' }]);
});

for (const [how, options] of [['거절 신호로', { stop: 'refusal' }], ['글로', {}]] as const) {
  test(`Claude 가 ${how} 거절하면 까닭을 알리고 기록한다`, async () => {
    const { writer, calls } = setup('[거절]', options);
    await assert.rejects(writer.peek(scene), { message: '여기서는 더 보이지 않아요. 다르게 이어 보세요.' });
    assert.equal(calls()[0]!.result, 'refusal');
  });
}

test('중간에 끊긴 답은 쓰지 않는다', async () => {
  const { writer, calls } = setup('쓰다 만', { stop: 'max_tokens' });
  await assert.rejects(writer.peek(scene));
  assert.equal(calls()[0]!.result, 'unusable: max_tokens');
});

test('Claude 가 오류를 내도 기록하고, 다시 부르지 않는다', async () => {
  const { writer, requests, calls } = setup('', { status: 529 });
  await assert.rejects(writer.peek(scene));
  assert.equal(requests.length, 1);
  assert.equal(calls()[0]!.result, 'OverloadedError');
  assert.ok(calls()[0]!.usd > 0, '돈이 나갔는지 모르면 어림한 값으로 센다');
});

test('하루 한도를 넘으면 부르지 않고, 다음 날 다시 열린다', async () => {
  const { writer, requests, calls, file } = setup('*생각*', { dailyUsd: 0.01 });
  await writer.peek(scene);
  await assert.rejects(writer.peek(scene), /오늘은 여기까지/);
  assert.equal(requests.length, 1);
  const tomorrow = () => new Date(Date.now() + 86_400_000);
  assert.ok(await fileLedger(file, 0.01, tomorrow).reserve(calls()[0]!));
});

test('한꺼번에 온 부탁도 하루 한도에서 멈춘다', async () => {
  const { writer, requests } = setup('*생각*', { dailyUsd: 0.5 });
  const results = await Promise.allSettled(Array.from({ length: 100 }, () => writer.peek(scene)));
  const passed = results.filter(({ status }) => status === 'fulfilled').length;
  assert.equal(requests.length, passed);
  assert.ok(0 < passed && passed < 10, `${passed}건이 통과했다`);
});

test('하루 한도를 숫자가 아닌 것으로 적으면 부르지 않는다', async () => {
  const { writer, requests } = setup('*생각*', { dailyUsd: Number('$1') });
  await assert.rejects(writer.peek(scene), /오늘은 여기까지/);
  assert.equal(requests.length, 0);
});

test('이름을 채운 뒤에도 너무 길면 부르지 않는다', async () => {
  const { writer, requests } = setup('*생각*', { prompts: { ...DEFAULTS, rules: '{캐릭터}'.repeat(5000) } });
  await assert.rejects(writer.peek({ ...scene, who: '이'.repeat(100) }), /너무 길어/);
  assert.equal(requests.length, 0);
});

test('Haiku 에는 거절을 이어받을 모델을 붙이지 않는다', async () => {
  const opus = setup('*생각*');
  const haiku = setup('*생각*', { model: 'claude-haiku-5-5' });
  await opus.writer.peek(scene);
  await haiku.writer.peek(scene);
  assert.equal(opus.requests[0].fallbacks, 'default');
  assert.equal('fallbacks' in haiku.requests[0], false);
});

test('모르는 모델은 비싼 쪽으로 어림한다', () => {
  assert.ok(costOf('claude-unknown', usage) > costOf('claude-opus-5-6', usage));
});

test('Haiku 는 입력이 10만 토큰을 넘으면 다섯 배로 센다', () => {
  const cost = (input_tokens: number) => costOf('claude-haiku-5-5', { ...usage, cache_read_input_tokens: 0, input_tokens, output_tokens: 0 });
  assert.equal(cost(100_000).toFixed(4), '0.0100');
  assert.equal(cost(200_000).toFixed(4), '0.1000');
});

test('중계 서버는 확장 프로그램에서 온 부탁만 받는다', async () => {
  const handle = relay(() => sampleWriter);
  const ask = (path: string, origin: string, args: unknown[] = [scene]) => {
    const body: Ask = { args, prompts: DEFAULTS };
    return handle(new Request(`https://relay.test/${path}`, { method: 'POST', headers: { origin }, body: JSON.stringify(body) }));
  };
  assert.equal((await ask('peek', 'https://example.com')).status, 403);
  assert.equal((await ask('constructor', 'chrome-extension://abc')).status, 404);
  assert.equal((await ask('peek', 'chrome-extension://abc', ['가'.repeat(60_000)])).status, 413);
  for (const wrong of [null, {}, { ...scene, who: '이'.repeat(101) }, { ...scene, talk: undefined }]) {
    assert.equal((await ask('peek', 'chrome-extension://abc', [wrong])).status, 400);
  }
  for (const path of ['peek', 'functions/v1/relay/peek']) {
    assert.match(await (await ask(path, 'chrome-extension://abc')).text(), /이브의 속마음/);
  }
});
