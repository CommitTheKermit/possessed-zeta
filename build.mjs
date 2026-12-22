import { cp, rm } from 'node:fs/promises';
import { context } from 'esbuild';

await rm('dist', { recursive: true, force: true });
await cp('static', 'dist', { recursive: true });

const build = await context({
  format: 'iife',
  entryPoints: ['src/content.ts', 'src/style.css'],
  outdir: 'dist',
  bundle: true,
  target: 'chrome120',
});
if (process.argv.includes('--watch')) {
  await build.watch();
} else {
  await build.rebuild();
  await build.dispose();
}
