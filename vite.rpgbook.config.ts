// The tower RPG's design book: rpgbook.html built into dist-rpgbook/index.html, one self-contained file (script,
// style and the Chakra Petch fonts inlined), with relative paths, so it can be published as it is. Beside it only
// the book's own pictures (src/rpg/book/public/: img/, the concept art of the planned enemies and bosses); nothing
// from the game's public/ is copied. The other builds are not touched.
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { existsSync, renameSync } from 'node:fs';
import { join, resolve } from 'node:path';

let outDir = 'dist-rpgbook';
const asIndex = {
  name: 'rpgbook-as-index',
  configResolved(c: { root: string; build: { outDir: string } }): void { outDir = resolve(c.root, c.build.outDir); },
  closeBundle(): void {
    const from = join(outDir, 'rpgbook.html');
    if (existsSync(from)) renameSync(from, join(outDir, 'index.html'));
  },
};

export default defineConfig({
  base: './',
  publicDir: 'src/rpg/book/public',
  plugins: [preact(), viteSingleFile(), asIndex],
  build: {
    target: ['es2020', 'safari14'],
    outDir: 'dist-rpgbook',
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000,
    rollupOptions: { input: 'rpgbook.html' },
  },
  server: { host: true },
});
