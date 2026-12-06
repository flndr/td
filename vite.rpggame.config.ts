// The tower RPG game build: rpggame.html with script and style inlined into ONE dist-rpggame/index.html, with
// relative paths (works from any sub-path and as uploaded files). Beside it only what the page loads: the fonts,
// the art under public/art/rpg/, and the old Future board and units the renderer still falls back to. Nothing else of public/ is shipped.
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { cpSync, existsSync, mkdirSync, readdirSync, renameSync } from 'node:fs';
import { join, resolve } from 'node:path';

let outDir = 'dist-rpggame';
const shipOnlyWhatIsUsed = {
  name: 'rpggame-ship',
  configResolved(c: { root: string; build: { outDir: string } }): void { outDir = resolve(c.root, c.build.outDir); },
  closeBundle(): void {
    if (existsSync(join(outDir, 'rpggame.html'))) renameSync(join(outDir, 'rpggame.html'), join(outDir, 'index.html'));
    const fonts = join(outDir, 'fonts');
    mkdirSync(fonts, { recursive: true });
    for (const f of readdirSync('public/fonts')) if (f.endsWith('.woff2') || f === 'OFL.txt') cpSync(join('public/fonts', f), join(fonts, f));
    if (existsSync('public/art/rpg')) cpSync('public/art/rpg', join(outDir, 'art/rpg'), { recursive: true });
    // the renderer stands in with the old Future board and units while the RPG world art is unfinished
    if (existsSync('public/art/future')) {
      mkdirSync(join(outDir, 'art/future'), { recursive: true });
      for (const f of readdirSync('public/art/future')) if (!f.startsWith('tower-')) cpSync(join('public/art/future', f), join(outDir, 'art/future', f));
    }
  },
};

export default defineConfig(({ command }) => ({
  base: './',
  // the dev server serves public/ (fonts, art); the build copies only what the page uses
  publicDir: command === 'serve' ? 'public' : false,
  plugins: [preact(), viteSingleFile(), shipOnlyWhatIsUsed],
  build: {
    target: ['es2020', 'safari14'],
    outDir: 'dist-rpggame',
    emptyOutDir: true,
    rollupOptions: { input: 'rpggame.html' },
  },
  server: { host: true, port: 8971, strictPort: true },
}));
