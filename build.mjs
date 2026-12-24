import { cp, rm } from 'node:fs/promises';
import { context } from 'esbuild';

// 시험은 다른 폴더와 다른 중계 서버로 만든다
const { OUT = 'dist', RELAY_URL = 'http://127.0.0.1:8787' } = process.env;

await rm(OUT, { recursive: true, force: true });
await cp('static', OUT, { recursive: true });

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
