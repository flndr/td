// The Pixi spike page (concept/docs/next/PIXI_BUILD.md, "SPIKE"): pixi-spike.html built into dist-pixispike/ as one
// index.html with every script inside it, and beside it, by relative paths, exactly the pictures the late board and
// its waves need: the 24 towers' atlases (base, heads, second weapon hardware, shadows), the dark board with its
// front scenery, every enemy and boss atlas. Nothing from another host.
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { LATE_TOWERS } from './src/rpg/dev/late-towers';
import { RPG_ART } from './src/rpg/art/manifest';

/** The pictures the page ships, as paths under public/, by group. */
function shippedArt(): { towers: string[]; world: string[] } {
  const B = RPG_ART.board, towers = new Set<string>();
  if (B.base) towers.add(B.base.image);
  for (const t of LATE_TOWERS) {
    const head = B.heads[`${t.weapon}/${t.spec}`] ?? B.heads[`${t.weapon}/plain`];
    if (!head) continue;
    const s = B.heads[`${t.weapon}/${t.spec}`] ? t.spec : 'plain';
    towers.add(head.image);
    const hw = t.secondary ? B.hardware[`${t.weapon}/${s}+${t.secondary}`] : undefined;
    if (hw) { towers.add(hw.image); towers.add(hw.shadowImage); } else towers.add(head.shadowImage);
  }
  // the world: the dark board in use, its front scenery, every enemy and boss (not the first board or the 3D ground)
  const all = readFileSync('src/rpg/art/world.ts', 'utf8').match(/art\/rpg\/world\/[A-Za-z0-9_.+-]+\.webp/g) ?? [];
  const world = [...new Set(all)].filter((u) => !/\/board\.webp$|\/board-front\.webp$|ground-dark/.test(u));
  const ok = (u: string) => existsSync(join('public', u));
  return { towers: [...towers].filter(ok), world: world.filter(ok) };
}

const ART = shippedArt();
const bytes = (l: string[]) => l.reduce((n, u) => n + statSync(join('public', u)).size, 0);
const kB = (n: number) => `${Math.round(n / 1024).toLocaleString('en-GB')} kB`;
const SHIPPED = `${ART.towers.length + ART.world.length} files, ${kB(bytes(ART.towers) + bytes(ART.world))} (towers ${kB(bytes(ART.towers))}, board and enemies ${kB(bytes(ART.world))})`;

let outDir = 'dist-pixispike';
const ship = {
  name: 'pixispike-ship',
  configResolved(c: { root: string; build: { outDir: string } }): void { outDir = resolve(c.root, c.build.outDir); },
  closeBundle(): void {
    const from = join(outDir, 'pixi-spike.html'), page = join(outDir, 'index.html');
    if (existsSync(from)) renameSync(from, page);
    for (const u of [...ART.towers, ...ART.world]) {
      mkdirSync(dirname(join(outDir, u)), { recursive: true });
      cpSync(join('public', u), join(outDir, u));
    }
    console.log(`\npixispike: ${page} (${kB(statSync(page).size)})`);
    console.log(`pixispike: pictures ${SHIPPED}`);
  },
};

export default defineConfig(({ command }) => ({
  base: './',
  publicDir: command === 'serve' ? 'public' : false,
  plugins: [preact(), viteSingleFile(), ship],
  define: {
    __SPIKE_BUILT__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')),
    __SPIKE_SHIPPED__: JSON.stringify(SHIPPED),
  },
  build: {
    target: ['es2020', 'safari15'],
    outDir: 'dist-pixispike',
    emptyOutDir: true,
    modulePreload: { polyfill: false },
    rollupOptions: { input: 'pixi-spike.html' },
  },
  server: { host: true, port: 9065, strictPort: true },
}));
