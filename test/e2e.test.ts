/** 확장 프로그램을 진짜 크롬에 띄우고, 제타 주소에는 흉내 화면을 돌려준다. 제타 서버에는 아무것도 가지 않는다. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, beforeEach, test } from 'node:test';
import { build } from 'esbuild';
import { chromium, type BrowserContext, type Frame, type Page } from 'playwright';
import { nodeServer } from '../server/node.ts';
import { relay } from '../server/relay.ts';
import { DEFAULTS, type Prompts } from '../src/prompts.ts';
import type { Scene } from '../src/writer.ts';
import { sampleWriter } from './sample-writer.ts';

/** 중계 서버가 마지막으로 받은 장면과 프롬프트 */
let received: { scene: Scene; prompts: Prompts };
/** 돌아올 때의 답을 이것이 풀릴 때까지 붙잡아 둔다. */
let held: Promise<void> | null = null;
const server = nodeServer(
  relay((prompts) => {
    const see = (scene: Scene) => void (received = { scene, prompts });
    return {
      ...sampleWriter,
      peek: (scene) => (see(scene), sampleWriter.peek(scene)),
      act: (scene, ...rest) => (see(scene), sampleWriter.act(scene, ...rest)),
      handBack: async (...args) => (await held, sampleWriter.handBack(...args)),
    };
  }),
);
const errors: string[] = [];
let browser: BrowserContext;
let page: Page;
let zeta: Frame;

declare global {
  interface Window {
    fake: { sent: string[]; draft(): string; go(room: string): void; stream(text: string | null): void; add(text: string): void };
  }
}

before(async () => {
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  const dist = mkdtempSync(join(tmpdir(), 'possessed-zeta-'));
  const RELAY_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  execFileSync('node', ['build.mjs'], { env: { ...process.env, OUT: dist, RELAY_URL } });

  const script = await build({
    entryPoints: [fileURLToPath(new URL('./fake-zeta/room.tsx', import.meta.url))],
    bundle: true, write: false, jsx: 'automatic', define: { 'process.env.NODE_ENV': '"development"' },
  });
  const css = await readFile(new URL('./fake-zeta/room.css', import.meta.url), 'utf8');
  const frame = `<!doctype html><meta charset="utf-8"><style>${css}</style><div id="root"></div><script>${script.outputFiles[0]!.text.replaceAll('</script', '<\\/script')}</script>`;
  const top = `<!doctype html><style>body{margin:0}iframe{border:0;width:100%;height:100vh;display:block}</style>
    <iframe src="https://frame.pingpong.ai/v2/index.html" sandbox="allow-scripts allow-same-origin"></iframe>`;
  browser = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    executablePath: process.env.CHROMIUM_PATH || undefined,
    viewport: { width: 900, height: 760 },
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
  });
  browser.setDefaultTimeout(10_000);
  await browser.route(/^https?:/, (route) => {
    const { hostname } = new URL(route.request().url());
    if (hostname === '127.0.0.1') return route.continue();
    const body = { 'zeta-ai.io': top, 'frame.pingpong.ai': frame }[hostname];
    return body ? route.fulfill({ contentType: 'text/html', body }) : route.abort();
  });
});
after(async () => {
  await browser?.close();
  server.close();
});

beforeEach(async () => {
  await page?.close();
  errors.length = 0;
  held = null;
  page = await browser.newPage();
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (line) => line.type() === 'error' && errors.push(line.text()));
  await page.goto('https://zeta-ai.io/ko/rooms/test');
  zeta = page.frames().find((frame) => frame.url().includes('pingpong'))!;
  await button('이브의 속마음').waitFor();
});

const button = (name: string) => zeta.getByRole('button', { name, exact: true });
const characterInput = () => zeta.getByLabel('이브의 말이나 행동');
/** 바로 찍으면 틀 안의 마지막 변화가 아직 그려지지 않았을 수 있다. */
async function shot(name: string) {
  await page.waitForTimeout(100);
  await page.screenshot({ path: fileURLToPath(new URL(`./shots/${name}.png`, import.meta.url)) });
}

async function becomeEve() {
  await button('이브의 속마음').click();
  await button('이브로 계속하기').click();
  await characterInput().waitFor();
  await zeta.locator('.zp-lids').waitFor({ state: 'detached' });
}

async function writeAsEve(text: string) {
  await characterInput().fill(text);
  await characterInput().press('Enter');
  await zeta.locator('.zp-text p', { hasText: 'Guest의 반응' }).last().waitFor();
}

/** 글이 화면 안에 실제로 보이는가. 목록이 늘어난 높이를 다시 재지 못하면 입력창 뒤로 숨는다. */
async function assertInView(text: string) {
  const target = zeta.getByText(text).last();
  const bottom = await zeta.getByRole('log').evaluate((log) => log.getBoundingClientRect().bottom);
  const started = Date.now();
  let lowest = Infinity;
  while (Date.now() - started < 2000) {
    lowest = await target.evaluate((node) => node.getBoundingClientRect().bottom);
    if (lowest <= bottom) return;
    await page.waitForTimeout(20);
  }
  assert.fail(`"${text}" 의 아래 끝 ${lowest} 이 목록의 아래 끝 ${bottom} 보다 아래에 있다`);
}

/** 스냅샷 단추의 오른쪽 끝과 속마음 단추의 왼쪽 끝 사이 */
async function gapAfterSnapshot(): Promise<number> {
  const snapshot = (await zeta.locator('.snapshot').boundingBox())!;
  const chip = (await button('이브의 속마음').boundingBox())!;
  return Math.round(chip.x - snapshot.x - snapshot.width);
}

test('속마음에서 빙의로, 이어 쓰고 돌아오면 제타 입력창이 채워진다', async () => {
  await shot('1-door');
  assert.equal(await zeta.locator('.zp-door').count(), 1);
  assert.equal(await gapAfterSnapshot(), 6, '스냅샷 단추 바로 옆에 붙는다');

  await button('이브의 속마음').click();
  await button('이브로 계속하기').waitFor();
  await shot('2-peek');

  await button('이브로 계속하기').click();
  await characterInput().waitFor();
  await zeta.locator('.zp-lids').waitFor({ state: 'detached' });
  assert.equal(await zeta.getByTestId('composer-input-box').isVisible(), false);
  assert.equal(await characterInput().evaluate((input) => document.activeElement === input), true);
  await shot('3-possessed');

  await writeAsEve('늦은 만큼, 천천히 와.');
  assert.equal(await characterInput().inputValue(), '');
  await writeAsEve('*우산을 건넨다*');
  await assertInView('Guest의 반응');
  await shot('4-wrote');

  await button('Guest로 돌아가기').click();
  await zeta.getByText('보내야 이야기에 남아요').waitFor();
  await zeta.locator('.zp-lids').waitFor({ state: 'detached' });
  const filled = '@이브: 늦은 만큼, 천천히 와.\n@내레이터: *우산을 건넨다*';
  assert.equal(await zeta.locator('textarea[name="message"]').inputValue(), filled);
  assert.equal(await zeta.evaluate(() => window.fake.draft()), filled, 'React 쪽 초안도 같아야 보내기가 된다');
  assert.equal(await zeta.getByTestId('chat-send-button').isEnabled(), true);
  assert.deepEqual(await zeta.evaluate(() => window.fake.sent), [], '확장 프로그램은 보내지 않는다');

  await button('이브로 있었던 동안').click();
  await zeta.locator('.zp-passage', { hasText: 'Guest의 반응' }).waitFor();
  await assertInView('Guest의 반응');
  await shot('5-returned');

  await zeta.getByTestId('chat-send-button').click(); // 사람이 누른다
  assert.deepEqual(await zeta.evaluate(() => window.fake.sent), [filled]);
  await zeta.evaluate(() => window.fake.add('고마워.'));
  await button('이브의 속마음').waitFor();
  assert.equal(await zeta.getByText('보내야 이야기에').count(), 0);
  assert.deepEqual(errors, []);
});

test('새로고침해도 빙의한 글이 같은 메시지에 남아 있다', async () => {
  await becomeEve();
  await writeAsEve('기억해 둬.');
  await button('Guest로 돌아가기').click();
  // '이브로 있었던 동안' 단추는 앞 시험이 남긴 것일 수 있어, 돌아온 뒤에만 나오는 말을 기다린다
  await zeta.getByText('보내야 이야기에 남아요').waitFor();
  await page.reload();
  zeta = page.frames().find((frame) => frame.url().includes('pingpong'))!;
  await button('이브로 있었던 동안').click();
  await zeta.locator('.zp-passage', { hasText: '기억해 둬.' }).waitFor();
});

test('아무것도 쓰지 않고 돌아오면 입력창을 건드리지 않는다', async () => {
  await zeta.locator('textarea[name="message"]').fill('쓰던 글');
  await becomeEve();
  await button('Guest로 돌아가기').click();
  await button('이브의 속마음').waitFor();
  assert.equal(await zeta.locator('textarea[name="message"]').inputValue(), '쓰던 글');
});

test('쓰던 글은 앞에 남아 캐릭터의 말로 바뀌지 않는다', async () => {
  await zeta.locator('textarea[name="message"]').fill('쓰던 글');
  await becomeEve();
  await writeAsEve('가자.');
  await button('Guest로 돌아가기').click();
  await zeta.getByText('보내야 이야기에 남아요').waitFor(); // 채운 뒤에 나온다
  assert.equal(await zeta.locator('textarea[name="message"]').inputValue(), '쓰던 글\n@이브: 가자.');
});

test('Claude 가 거절하면 까닭을 보여 주고 쓴 말을 지우지 않는다', async () => {
  await becomeEve();
  await characterInput().fill('거절해 줘');
  await characterInput().press('Enter');
  await zeta.getByText('여기서는 더 보이지 않아요. 다르게 이어 보세요.').waitFor();
  assert.equal(await characterInput().inputValue(), '거절해 줘');
  await writeAsEve('그럼 다른 이야기.');
});

test('다시 뽑은 답으로 넘기면 보이는 답의 캐릭터를 따른다', async () => {
  await button('Next answer').click();
  await button('카이의 속마음').waitFor();
  assert.equal(await zeta.locator('.zp-door').count(), 1);
});

test('속마음을 연 채 다른 답으로 넘겨도 단추가 남고, 되돌아오면 속마음이 그대로 있다', async () => {
  await button('이브의 속마음').click();
  await button('이브로 계속하기').waitFor();
  await button('Next answer').click();
  await button('카이의 속마음').waitFor();
  await button('Next answer').click();
  await button('이브로 계속하기').waitFor();
  await zeta.locator('.zp-door').waitFor({ state: 'detached' });
  await button('Next answer').click();
  await button('카이의 속마음').click();
  await button('카이로 계속하기').waitFor();
});

test('위로 멀리 갔다 와도 빙의한 글이 다시 붙는다', async () => {
  await becomeEve();
  await writeAsEve('여기 있어.');
  await zeta.getByRole('log').evaluate((log) => log.scrollTo(0, -2000));
  await zeta.locator('.zp-thread').waitFor({ state: 'detached' });
  await zeta.getByRole('log').evaluate((log) => log.scrollTo(0, 0));
  await zeta.locator('.zp-thread', { hasText: '여기 있어.' }).waitFor();
  assert.equal(await zeta.locator('.zp-thread').count(), 1);
});

test('위로 올려 보는 동안에는 지난 메시지에 속마음 단추가 붙지 않는다', async () => {
  await zeta.getByRole('log').evaluate((log) => log.scrollTo(0, -2000));
  await zeta.locator('.zp-door').waitFor({ state: 'detached' });
  await page.waitForTimeout(200);
  assert.equal(await zeta.locator('.zp-door').count(), 0);
});

test('답이 나오는 동안에는 단추가 없고, 끝나면 새 답에 붙는다', async () => {
  await zeta.evaluate(() => window.fake.stream('비가'));
  await zeta.locator('.zp-door').waitFor({ state: 'detached' });
  await zeta.evaluate(() => window.fake.add('비가 그쳤어.'));
  await button('이브의 속마음').waitFor();
  assert.equal(await zeta.locator('.zp-door').count(), 1);
});

test('빙의한 채 다른 방으로 가면 제타 입력창이 돌아온다', async () => {
  await becomeEve();
  await writeAsEve('가지 마.');
  await zeta.evaluate(() => window.fake.go('b'));
  await button('로웰의 속마음').waitFor();
  assert.equal(await zeta.getByTestId('composer-input-box').isVisible(), true);
  await zeta.evaluate(() => window.fake.go('a'));
  await button('이브로 있었던 동안').waitFor();
});

test('여럿이 나온 답에서는 상대할 캐릭터를 고르고, 남는 글도 따로 붙는다', async () => {
  const [martina, lina] = ['마르티나 페르나', '리나 페르나'];
  const asCharacter = async (who: string, text: string) => {
    await button(`${who}의 속마음`).click();
    await button(`${who}로 계속하기`).click();
    const input = zeta.getByLabel(`${who}의 말이나 행동`);
    await input.fill(text);
    await zeta.locator('.zp-lids').waitFor({ state: 'detached' });
    await input.press('Enter');
    await zeta.locator('.zp-text p', { hasText: text }).waitFor();
    assert.equal(received.scene.who, who);
    await button('Guest로 돌아가기').click();
    await button(`${who}로 있었던 동안`).waitFor();
    await zeta.locator('.zp-lids').waitFor({ state: 'detached' });
  };
  await zeta.evaluate(() => window.fake.go('c'));
  await button(`${lina}의 속마음`).waitFor(); // 마지막에 나온 캐릭터
  assert.equal(await button(`${martina}의 속마음`).count(), 0);

  await button(`${martina} 고르기`).click();
  await button(`${lina} 고르기`).waitFor();
  await shot('11-two-speakers');
  await button(`${martina}의 설명`).click();
  await zeta.locator('.zp-sheet textarea').fill('리나의 엄마.');
  await button('닫기').click();
  await asCharacter(martina, '길을 잃었나요?');
  assert.equal(received.scene.about, `[${martina}]\n리나의 엄마.`);

  await button(`${lina} 고르기`).click();
  await button(`${lina}의 설명`).click();
  await zeta.locator('.zp-sheet textarea').fill('낯을 가린다.');
  await button('닫기').click();
  await asCharacter(lina, '가까이 오지 마.');
  assert.equal(received.scene.about, `[${lina}]\n낯을 가린다.\n\n[${martina}]\n리나의 엄마.`, '함께 나온 캐릭터의 설명도 간다');
  await button(`${martina}로 있었던 동안`).click();
  const passage = (text: string) => zeta.locator('.zp-passage', { hasText: text });
  assert.match((await passage('길을 잃었나요?').textContent())!, /^마르티나 페르나로 있었던 동안/);
  assert.match((await passage('가까이 오지 마.').textContent())!, /^리나 페르나로 있었던 동안/);
  await shot('12-two-passages');
  await page.setViewportSize({ width: 375, height: 700 });
  await shot('13-two-narrow');
  await zeta.evaluate(() => window.fake.go('b'));
  await button('로웰의 속마음').click();
  await button('로웰로 계속하기').waitFor();
  assert.equal(received.scene.about, '', '장면에 없는 캐릭터의 설명은 가지 않는다');
  assert.deepEqual(errors, []);
});

test('한글을 조합하는 중의 Enter 로는 보내지 않는다', async () => {
  await becomeEve();
  await characterInput().fill('안녀');
  await characterInput().evaluate((input) =>
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true })),
  );
  await page.waitForTimeout(100);
  assert.equal(await characterInput().inputValue(), '안녀');
});

test('좁은 화면에서도 옆으로 넘치지 않는다', async () => {
  await page.setViewportSize({ width: 375, height: 700 });
  await becomeEve();
  await writeAsEve('좁아도 괜찮아. 천천히, 끝까지 다 말해 줘.');
  await assertInView('Guest의 반응');
  await shot('6-narrow');
  await button('Guest로 돌아가기').click();
  await zeta.getByText('보내야 이야기에 남아요').waitFor();
  await zeta.locator('.zp-lids').waitFor({ state: 'detached' });
  await shot('7-narrow-returned');
  assert.equal(await gapAfterSnapshot(), 6, '좁아도 스냅샷 단추와 겹치지 않는다');
  const overflow = await zeta.evaluate(() => {
    const ours = [...document.querySelectorAll('.zp, .zp *')].map((node) => node.getBoundingClientRect().right);
    const tools = [...document.querySelectorAll('.tool')].map((node) => node.getBoundingClientRect().right);
    return Math.max(...ours, ...tools) - innerWidth;
  });
  assert.ok(overflow <= 0, `${overflow}px 넘친다`);
});

test('중계 서버가 꺼져 있어도 화면에는 이야기 안의 말만 나온다', async () => {
  const { port } = server.address() as AddressInfo;
  server.closeAllConnections();
  await new Promise((closed) => server.close(closed));
  await button('이브의 속마음').click();
  await zeta.getByText('눈앞이 흐려졌어요. 다시 해 보세요.').waitFor();
  await shot('6-relay-off');

  await new Promise<void>((ready) => server.listen(port, '127.0.0.1', ready));
  await button('이브의 속마음').click();
  await button('이브로 계속하기').waitFor();
});

test('중계 서버가 꺼져도 제자리로 돌아오고, 쓴 글은 새로고침한 뒤에도 남는다', async () => {
  await becomeEve();
  await writeAsEve('사라지지 마.');
  const { port } = server.address() as AddressInfo;
  server.closeAllConnections();
  await new Promise((closed) => server.close(closed));
  await button('Guest로 돌아가기').click();
  await zeta.getByText('있었던 일을 옮겨 적지 못했어요').waitFor();
  assert.equal(await zeta.getByTestId('composer-input-box').isVisible(), true);
  assert.equal(await zeta.locator('textarea[name="message"]').inputValue(), '');
  await new Promise<void>((ready) => server.listen(port, '127.0.0.1', ready));

  await page.reload();
  zeta = page.frames().find((frame) => frame.url().includes('pingpong'))!;
  await button('이브로 있었던 동안').click();
  await zeta.locator('.zp-passage', { hasText: '사라지지 마.' }).waitFor();
});

test('옮겨 적는 사이에 다른 방으로 가면 그 방의 입력창은 건드리지 않는다', async () => {
  await becomeEve();
  await writeAsEve('여기까지.');
  let release = () => {};
  held = new Promise((done) => (release = done));
  await button('Guest로 돌아가기').click();
  await zeta.getByText('있었던 일을 옮겨 적는 중').waitFor();
  await zeta.evaluate(() => window.fake.go('b'));
  release();
  await zeta.getByText('있었던 일을 옮겨 적는 중').waitFor({ state: 'detached' });
  assert.equal(await zeta.locator('textarea[name="message"]').inputValue(), '');
  assert.equal(await zeta.getByText('보내야 이야기에').count(), 0);
});

test('대화방에서 적은 캐릭터 설명이 함께 가고, 빙의한 동안 고쳐도 다음 글부터 쓰인다', async () => {
  await button('이브의 설명').click();
  const about = zeta.locator('.zp-sheet textarea'); // 칸이 하나뿐이다
  await about.waitFor();
  assert.equal(await about.evaluate((input) => document.activeElement === input), true);
  await shot('8-sheet');
  await about.fill('북쪽에서 온 용병.');
  await zeta.locator('.zp-sheet h2').click(); // 창 안을 눌러도 닫히지 않는다
  await zeta.locator('.zp-sheet > div').click({ position: { x: 4, y: 100 } });
  assert.equal(await about.inputValue(), '북쪽에서 온 용병.');
  await button('닫기').click();
  await zeta.locator('.zp-sheet').waitFor({ state: 'detached' });

  await becomeEve();
  assert.equal(received.scene.about, '[이브]\n북쪽에서 온 용병.');
  await button('이브의 설명').click();
  assert.equal(await about.inputValue(), '북쪽에서 온 용병.');
  await about.fill('남쪽에서 온 용병.');
  await page.keyboard.press('Escape');
  await zeta.locator('.zp-sheet').waitFor({ state: 'detached' });
  await writeAsEve('가자.');
  assert.equal(received.scene.about, '[이브]\n남쪽에서 온 용병.');
  await button('Guest로 돌아가기').click();
  await button('이브의 속마음').waitFor();

  assert.deepEqual(errors, []);
});

test('대화방에서 프롬프트를 고치면 다음 글부터 쓰이고, 기본으로 되돌릴 수 있다', async () => {
  const open = () => button('글 쓰는 법').click();
  const field = (name: string) => zeta.locator('.zp-sheet section', { hasText: name }).locator('textarea');
  const reset = button('기본으로 되돌리기');
  await open();
  await zeta.locator('.zp-sheet').waitFor();
  const shown = await zeta.locator('.zp-sheet textarea').evaluateAll((all) => all.map((input) => (input as HTMLTextAreaElement).value));
  assert.deepEqual(shown, Object.values(DEFAULTS), '지금 쓰는 글이 그대로 보인다');
  assert.equal(await reset.count(), 0);

  await field('속마음을 볼 때').fill('{캐릭터}의 속마음을 한 문장으로.');
  await shot('9-sheet-prompts');
  await zeta.locator('.zp-sheet').dispatchEvent('pointerdown'); // 창 밖
  await zeta.locator('.zp-sheet').waitFor({ state: 'detached' });
  await button('이브의 속마음').click();
  await button('이브로 계속하기').waitFor();
  assert.deepEqual(received.prompts, { ...DEFAULTS, peek: '{캐릭터}의 속마음을 한 문장으로.' });
  await button('접기').click();

  await page.setViewportSize({ width: 375, height: 700 });
  await open();
  await zeta.locator('.zp-sheet').waitFor();
  await shot('10-sheet-narrow');
  assert.equal(await zeta.evaluate(() => document.querySelector('.zp-sheet > div')!.scrollWidth <= document.querySelector('.zp-sheet > div')!.clientWidth), true);
  await reset.click();
  assert.equal(await field('속마음을 볼 때').inputValue(), DEFAULTS.peek);
  const worker = browser.serviceWorkers()[0]!;
  assert.deepEqual(await worker.evaluate(() => chrome.storage.local.get('prompts')), { prompts: {} }, '고친 것만 남긴다');
});
