// Tower RPG prototype build: rpg.html with script and style inlined into ONE self-contained dist-rpg/index.html,
// with relative paths, so it works from any sub-path and as files uploaded to a page host. Next to it only what
// the page uses: the fonts, and the tower art under public/art/rpg/ once the artist adds it. Nothing else of
// public/ is shipped. The game's builds are not touched.
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { cpSync, existsSync, mkdirSync, readdirSync, renameSync } from 'node:fs';
import { join, resolve } from 'node:path';

let outDir = 'dist-rpg';
const shipOnlyWhatIsUsed = {
  name: 'rpg-ship',
  configResolved(c: { root: string; build: { outDir: string } }): void { outDir = resolve(c.root, c.build.outDir); },
  closeBundle(): void {
    if (existsSync(join(outDir, 'rpg.html'))) renameSync(join(outDir, 'rpg.html'), join(outDir, 'index.html'));
    const fonts = join(outDir, 'fonts');
    mkdirSync(fonts, { recursive: true });
    for (const f of readdirSync('public/fonts')) if (f.endsWith('.woff2') || f === 'OFL.txt') cpSync(join('public/fonts', f), join(fonts, f));
    if (existsSync('public/art/rpg')) cpSync('public/art/rpg', join(outDir, 'art/rpg'), { recursive: true });
  },
};

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [preact(), viteSingleFile(), shipOnlyWhatIsUsed],
  build: {
    target: ['es2020', 'safari14'],
    outDir: 'dist-rpg',
    emptyOutDir: true,
    rollupOptions: { input: 'rpg.html' },
  },
  server: { host: true },
});
