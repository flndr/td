// The comparison page of towers made on the device (owner: PAGE; concept/docs/next/LIVE_TOWERS_BUILD.md, "The page"):
// live-towers.html built into dist-livetowers/ as an artifact: index.html with every script inside it (the renderer's
// code too, started when the page first makes a picture) and the pictures beside it by relative paths; nothing
// from another host. The pictures shipped: the Gunner's baked board atlases, shadows and portraits (the
// baked side of every comparison), and for the stutter test the pictures the game's board view asks for on the late
// board (the other guns' heads on it and the world: board and enemies).
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { LATE_TOWERS } from './src/rpg/live/page/late-towers';

/** Every picture the page ships, as paths under public/. */
function shippedArt(): { all: string[]; gunner: string[] } {
  const gunner: string[] = ['art/rpg/board/base.webp', 'art/rpg/portrait/base.webp'];
  for (const d of ['art/rpg/board/gunner', 'art/rpg/portrait/gunner']) for (const f of readdirSync(join('public', d))) if (f.endsWith('.webp')) gunner.push(`${d}/${f}`);
  const late = new Set<string>();
  for (const t of LATE_TOWERS) {
    if (t.weapon === 'gunner') continue;
    late.add(`art/rpg/board/${t.weapon}/${t.spec}.webp`);
    late.add(`art/rpg/board/${t.weapon}/${t.spec}.shadow.webp`);
  }
  const world = new Set(readFileSync('src/rpg/art/world.ts', 'utf8').match(/art\/rpg\/world\/[A-Za-z0-9_.+-]+\.webp/g) ?? []);
  const all = [...new Set([...gunner, ...late, ...world])].filter((u) => existsSync(join('public', u)));
  return { all, gunner: gunner.filter((u) => existsSync(join('public', u))) };
}

/** LOOK's pictures (folders named look... under src/rpg/live/page), by their path relative to that folder: copied beside the page. */
function lookPictures(): string[] {
  const root = 'src/rpg/live/page', out: string[] = [];
  const walk = (rel: string): void => {
    for (const e of readdirSync(join(root, rel), { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(r);
      else if (/\.(webp|png|jpe?g)$/i.test(e.name)) out.push(r);
    }
  };
  for (const e of readdirSync(root, { withFileTypes: true })) if (e.isDirectory() && /^look/.test(e.name)) walk(e.name);
  return out.sort();
}

const ART = shippedArt();
const LOOK = lookPictures();
const gunnerBytes = ART.gunner.reduce((n, u) => n + statSync(join('public', u)).size, 0);
const SHIPPED = `${ART.gunner.length} files, ${gunnerBytes.toLocaleString('en-GB')} bytes (board atlases with their shadows, the bases and the portraits of all 28 combinations)`;

let outDir = 'dist-livetowers';
const ship = {
  name: 'livetowers-ship',
  configResolved(c: { root: string; build: { outDir: string } }): void { outDir = resolve(c.root, c.build.outDir); },
  closeBundle(): void {
    const from = join(outDir, 'live-towers.html'), page = join(outDir, 'index.html');
    if (existsSync(from)) renameSync(from, page);
    // the fonts are inside index.html; their licence beside it
    mkdirSync(join(outDir, 'fonts'), { recursive: true });
    cpSync('public/fonts/OFL.txt', join(outDir, 'fonts', 'OFL.txt'));
    for (const r of LOOK) { mkdirSync(dirname(join(outDir, r)), { recursive: true }); cpSync(join('src/rpg/live/page', r), join(outDir, r)); }
    let bytes = 0;
    for (const u of ART.all) {
      mkdirSync(dirname(join(outDir, u)), { recursive: true });
      cpSync(join('public', u), join(outDir, u));
      bytes += statSync(join('public', u)).size;
    }
    console.log(`\nlivetowers: ${page}`);
    console.log(`livetowers: ${LOOK.length} of LOOK's pictures`);
    console.log(`livetowers: ${ART.all.length} pictures, ${Math.round(bytes / 1024)} kB; the Gunner's baked pictures: ${SHIPPED}`);
  },
};

export default defineConfig(({ command }) => ({
  base: './',
  // the dev server serves public/ (fonts, art); the build copies only what the page uses
  publicDir: command === 'serve' ? 'public' : false,
  // ONE index.html with every script, the style and the fonts inside (the renderer's code too): the artifact's frame
  // may give the page no origin of its own, and then any module script, style sheet or font fetched from a file
  // needs CORS headers the host may not send. Plain pictures load without them.
  plugins: [preact(), viteSingleFile(), ship],
  define: {
    __LIVE_BUILT__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')),
    __LIVE_SHIPPED__: JSON.stringify(SHIPPED),
    __LIVE_LOOK_PICS__: JSON.stringify(LOOK),
  },
  build: {
    target: ['es2020', 'safari15'],
    outDir: 'dist-livetowers',
    emptyOutDir: true,
    modulePreload: { polyfill: false },
    rollupOptions: { input: 'live-towers.html' },
  },
  server: { host: true, port: 8984, strictPort: true },
}));
