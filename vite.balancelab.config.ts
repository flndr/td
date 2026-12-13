// The Balance Lab build (owner: LAB; concept/docs/balance/LAB.md): balance-lab.html with script, style and fonts
// inlined into ONE file, dist-balancelab/index.html, that opens from anywhere and loads nothing from another host.
// The page's worker is the page's own script (handed to a worker from a blob: URL), so the engine ships once.
// Developer only: not part of the public website (scripts/site-assemble.ts does not know it).
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { existsSync, renameSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

/** RUNNER's engine hash (io/engine.ts), asked of Bun: io/ reads the repository with Bun's own paths. */
function engineHash(): string {
  try {
    return execFileSync('bun', ['-e', "import { engineHash } from './src/rpg/balance/io/engine'; console.log(engineHash())"], { encoding: 'utf8' }).trim();
  } catch { return ''; }
}

let outDir = 'dist-balancelab';
const toIndex = {
  name: 'balancelab-index',
  configResolved(c: { root: string; build: { outDir: string } }): void { outDir = resolve(c.root, c.build.outDir); },
  closeBundle(): void {
    const from = join(outDir, 'balance-lab.html'), page = join(outDir, 'index.html');
    if (existsSync(from)) renameSync(from, page);
    if (existsSync(page)) console.log(`\nbalancelab: ${page} ${Math.round(statSync(page).size / 1024)} kB`);
  },
};

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [preact(), viteSingleFile(), toIndex],
  define: {
    __BALANCE_ENGINE__: JSON.stringify(engineHash()),
    __BALANCE_BUILT__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
  build: {
    target: ['es2022', 'safari15'],
    outDir: 'dist-balancelab',
    emptyOutDir: true,
    modulePreload: { polyfill: false },
    rollupOptions: { input: 'balance-lab.html' },
  },
  worker: { format: 'es' },
  server: { host: true, port: 8975, strictPort: true, open: '/balance-lab.html' },
});
