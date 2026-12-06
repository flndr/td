// Tower Lab build: lab.html with script and style inlined into dist-lab/lab.html (as the game's own build does),
// the baked art copied next to it under dist-lab/art/. The game build (vite.config.ts) is not touched.
// Shows which build of the game it reflects: commit (git, or LAB_COMMIT / GITHUB_SHA), a hash of the simulation
// sources (changes whenever the rules or numbers change) and the build time.
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, rmSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

function commit(): string {
  const env = process.env.LAB_COMMIT || process.env.GITHUB_SHA;
  if (env) return env.slice(0, 9);
  try { return execSync('git rev-parse --short=9 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || 'unknown'; } catch { return 'no-git'; }
}

function files(dir: string): string[] {
  const out: string[] = [];
  for (const n of readdirSync(dir).sort()) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) out.push(...files(p)); else if (/\.(ts|json)$/.test(n)) out.push(p);
  }
  return out;
}

function simHash(): string {
  const h = createHash('sha1');
  for (const p of ['src/game.ts', 'src/config.ts', 'src/path.ts', 'src/types.ts', ...files('src/data'), ...files('src/abilities')]) {
    try { h.update(p); h.update(readFileSync(p)); } catch { /* missing file */ }
  }
  return h.digest('hex').slice(0, 8);
}

const BUILD = { commit: commit(), sim: simHash(), time: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC' };

/** The lab draws its own ground: the board images (the largest files) are not shipped with it. */
const dropBoards = {
  name: 'lab-drop-boards',
  closeBundle(): void {
    const art = 'dist-lab/art';
    if (!existsSync(art)) return;
    for (const age of readdirSync(art)) for (const f of readdirSync(join(art, age))) if (f.startsWith('board')) rmSync(join(art, age, f));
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
