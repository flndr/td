// Tower Lab build: lab.html with script and style inlined into dist-lab/lab.html (as the game's own build does),
// the baked art copied next to it under dist-lab/art/. The game build (vite.config.ts) is not touched.
// Shows which build of the game it reflects: commit (git, or LAB_COMMIT / GITHUB_SHA), a hash of the simulation
// sources (changes whenever the rules or numbers change) and the build time.
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { readdirSync, rmSync, existsSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { labCommit, labSimHash } from './src/lab/buildinfo';

const BUILD = { commit: labCommit(), sim: labSimHash(), time: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC' };

/** The lab draws its own ground: the board images (the largest files) are not shipped with it. */
let outDir = 'dist-lab';
const dropBoards = {
  name: 'lab-drop-boards',
  configResolved(c: { root: string; build: { outDir: string } }): void { outDir = resolve(c.root, c.build.outDir); },
  closeBundle(): void {
    const art = join(outDir, 'art');
    if (!existsSync(art)) return;
    // the machine lab runs from the Industrial Age on: the art of the three dropped ages is not shipped
    for (const old of ['stone', 'bronze', 'medieval']) if (existsSync(join(art, old))) rmSync(join(art, old), { recursive: true });
    for (const age of readdirSync(art)) {
      if (!statSync(join(art, age)).isDirectory()) continue;
      for (const f of readdirSync(join(art, age))) if (/^board.*\.webp$/.test(f) && statSync(join(art, age, f)).isFile()) rmSync(join(art, age, f));
    }
  },
};

export default defineConfig({
  base: './',
  plugins: [preact(), viteSingleFile(), dropBoards],
  define: { __LAB_BUILD__: JSON.stringify(BUILD) },
  build: {
    target: ['es2020', 'safari14'],
    outDir: 'dist-lab',
    emptyOutDir: true,
    rollupOptions: { input: 'lab.html' },
  },
  server: { host: true },
});
