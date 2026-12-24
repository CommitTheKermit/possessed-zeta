import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import { context } from 'esbuild';

// 적지 않으면 수파베이스에 올린 중계 서버를 부른다. 시험은 다른 폴더와 다른 중계 서버로 만든다
const { OUT = 'dist', RELAY_URL = 'https://faytuzrapnilthjwvlgl.supabase.co/functions/v1/relay' } = process.env;

await rm(OUT, { recursive: true, force: true });
await cp('static', OUT, { recursive: true });

// 중계 서버에만 말을 걸 수 있게 한다
const manifest = JSON.parse(await readFile('static/manifest.json', 'utf8'));
const { protocol, hostname } = new URL(RELAY_URL);
manifest.host_permissions = [`${protocol}//${hostname}/*`];
await writeFile(`${OUT}/manifest.json`, JSON.stringify(manifest, null, 2));

const build = await context({
  format: 'iife',
  entryPoints: ['src/content.ts', 'src/background.ts', 'src/style.css', 'src/prompts-page.ts', 'src/prompts-page.css'],
  outdir: OUT,
  define: { RELAY_URL: JSON.stringify(RELAY_URL) },
  bundle: true,
  target: 'chrome123',
});
if (process.argv.includes('--watch')) {
  await build.watch();
} else {
  await build.rebuild();
  await build.dispose();
}
