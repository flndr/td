// The tower RPG game build: rpggame.html with script and style inlined into ONE dist-rpggame/index.html, with
// relative paths (works from any sub-path and as uploaded files). Beside it only what the page loads: the fonts
// and the images the bundle names. Nothing else of public/ is shipped. VITE_QA=1 keeps the ?qa test switch (for
// the screenshot scripts; build that into another folder with --outDir); a published build has no such switch.
// RPG_FIXTURE=1 (development only): the Gunner in the new tree shape from src/rpg/ui/dev/fixture-data.ts.
// The one exception to the single file: the renderer of the tower pictures made on the device (the trial of
// src/rpg/live/, three.js and the art models) is built apart into live-engine.js (and its model chunks) beside
// index.html and fetched by relative path only when the player turns the trial on. The page names it only as a
// relative import that stays in the code as written; nothing of it is inlined. Shared code it needs (the small
// typed entry src/rpg/live/render/index.ts) is copied into its own build.
import { build as viteBuild, defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { rpgFixture } from './src/rpg/ui/dev/fixture-plugin';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

let outDir = 'dist-rpggame';

/** The renderer's heavy part and the name it is shipped under beside index.html. */
const LIVE_ENGINE_SRC = 'src/rpg/live/render/engine.ts';
const LIVE_ENGINE_FILE = 'live-engine.js';
/** The import of the engine from the renderer's entry stays a relative import of the shipped file. */
const liveEngineApart: Plugin = {
  name: 'rpggame-live-engine',
  apply: 'build',
  enforce: 'pre',
  resolveId(source, importer) {
    if (!importer || !/[\\/]src[\\/]rpg[\\/]live[\\/]render[\\/]/.test(importer)) return null;
    if (source !== './engine' && source !== './engine.ts' && source !== './engine.js') return null;
    return { id: './' + LIVE_ENGINE_FILE, external: true };
  },
};
/** Builds the engine into the page's folder: ES modules, relative chunk names, minified, the same targets. */
async function buildLiveEngine(dir: string): Promise<void> {
  if (!existsSync(LIVE_ENGINE_SRC)) { console.log('rpggame: no live engine yet (src/rpg/live/render/engine.ts)'); return; }
  await viteBuild({
    configFile: false,
    logLevel: 'warn',
    base: './',
    publicDir: false,
    build: {
      target: ['es2020', 'safari14'],
      outDir: dir,
      emptyOutDir: false,
      copyPublicDir: false,
      modulePreload: false,
      lib: { entry: resolve(LIVE_ENGINE_SRC), formats: ['es'], fileName: () => LIVE_ENGINE_FILE },
      rollupOptions: { output: { chunkFileNames: 'live-[name]-[hash].js' } },
      minify: true,
    },
  });
}
const shipOnlyWhatIsUsed = {
  name: 'rpggame-ship',
  configResolved(c: { root: string; build: { outDir: string } }): void { outDir = resolve(c.root, c.build.outDir); },
  async closeBundle(): Promise<void> {
    const page = join(outDir, 'index.html');
    if (existsSync(join(outDir, 'rpggame.html'))) renameSync(join(outDir, 'rpggame.html'), page);
    const fonts = join(outDir, 'fonts');
    mkdirSync(fonts, { recursive: true });
    for (const f of readdirSync('public/fonts')) if (f.endsWith('.woff2') || f === 'OFL.txt') cpSync(join('public/fonts', f), join(fonts, f));
    // The art: every image path the bundled page names (the art manifests list them in full), and nothing else.
    // The renderer draws the RPG world art when it is baked (src/rpg/view/world.ts, WORLD_ART) and only then; the
    // old Future board it fell back to is named in the bundle too, so it ships only while the new board is absent.
    const html = readFileSync(page, 'utf8');
    const used = new Set(html.match(/art\/[A-Za-z0-9_\-+/.]+\.(?:webp|png|jpg|svg)/g) ?? []);
    const world = [...used].some((u) => u.startsWith('art/rpg/world/board') && existsSync(join('public', u)));
    const weight: Record<string, number> = {};
    for (const u of used) {
      if (world && u.startsWith('art/future/')) continue;
      const src = join('public', u);
      if (!existsSync(src)) continue;
      mkdirSync(dirname(join(outDir, u)), { recursive: true });
      cpSync(src, join(outDir, u));
      const folder = u.split('/').slice(0, 3).join('/');
      weight[folder] = (weight[folder] ?? 0) + statSync(src).size;
    }
    const kb = (n: number) => `${Math.round(n / 1024)} kB`;
    await buildLiveEngine(outDir);
    const live = readdirSync(outDir).filter((f) => f.startsWith('live-') && f.endsWith('.js'));
    console.log(`\nrpggame: index.html ${kb(statSync(page).size)} (${statSync(page).size} bytes)`);
    if (live.length) console.log(`rpggame: live engine ${live.length} files ${kb(live.reduce((n, f) => n + statSync(join(outDir, f)).size, 0))}`);
    for (const [k, v] of Object.entries(weight).sort()) console.log(`rpggame: ${k} ${kb(v)}`);
  },
};

export default defineConfig(({ command }) => ({
  base: './',
  // the dev server serves public/ (fonts, art); the build copies only what the page uses
  publicDir: command === 'serve' ? 'public' : false,
  plugins: [liveEngineApart, rpgFixture(process.cwd(), !!process.env.RPG_FIXTURE), preact(), viteSingleFile(), shipOnlyWhatIsUsed],
  build: {
    target: ['es2020', 'safari14'],
    outDir: 'dist-rpggame',
    emptyOutDir: true,
    rollupOptions: { input: 'rpggame.html' },
  },
  server: { host: true, port: 8971, strictPort: true },
}));
