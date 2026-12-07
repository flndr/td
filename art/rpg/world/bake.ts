// Tower RPG WORLD baker (Bun CLI): the science-fiction board, the enemy units, the champion and the boss at
// high resolution for the new game. Drives headless Chromium with the shared bake page (art/bake/page.html)
// and runs functions of art/rpg/world/*.js in it. The old game's files are only read, never written.
//
// ALWAYS run behind the shared lock (one bake at a time across all agents), one part per call:
//   flock /tmp/claude-0/s/158573741181/scratchpad/bake.lock bun art/rpg/world/bake.ts board
//   flock /tmp/claude-0/s/158573741181/scratchpad/bake.lock bun art/rpg/world/bake.ts unit mite
//   flock /tmp/claude-0/s/158573741181/scratchpad/bake.lock bun art/rpg/world/bake.ts boss
// Commands (from /home/user/td):
//   board [--ppt 156]              the garden board (the live one) and its front-scenery overlay
//   board-dark [--ppt 156]         the dark industrial board (art/rpg/world/foundry.js), NOT used by WORLD_ART
//                                  until `data --board dark`
//   unit <kind> [--ppt 234]        one unit kind (mite runner swarmling brute shield splitter healer champion)
//   boss [--ppt 234]               the boss
//   data [--board dark|garden]     write src/rpg/art/world.ts from art/rpg/world/.cache/*.json (also after each bake)
//   review [--v2]                  the owner's phone pictures (no lock needed: 2D canvas only); --v2: the dark
//                                  board next to the garden board, and the v2 army
//   run <module> <fn> [json]       any exported function under /art/ (labs); data: URLs written under --out
// Every bake checks its frames (no missing facing or frame, no empty 1 x 1 frame) and exits 1 on a failure.
import { chromium, type Page } from 'playwright';
import { mkdirSync, writeFileSync, existsSync, readFileSync, readdirSync, unlinkSync, statSync } from 'fs';
import { join, dirname, extname } from 'path';

const ROOT = join(import.meta.dir, '../../..');
const SCRATCH = '/tmp/claude-0/s/158573741181/scratchpad/rpg-world';
const CACHE = join(ROOT, 'art/rpg/world/.cache');
const args = process.argv.slice(2);
const flagVal = (name: string, def: string | null = null) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const valued = new Set(['--out', '--ppt', '--ss', '--board']);
const pos = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && valued.has(args[i - 1])));
export const KINDS = ['mite', 'runner', 'swarmling', 'brute', 'shield', 'splitter', 'healer', 'champion'];

const tsx = new Bun.Transpiler({ loader: 'ts' });
const server = Bun.serve({
  port: 0,
  async fetch(req) {
    const u = new URL(req.url);
    let p = decodeURIComponent(u.pathname);
    if (p.includes('..')) return new Response('no', { status: 403 });
    let f = Bun.file(join(ROOT, p));
    if (!(await f.exists()) && p.startsWith('/src/') && (await Bun.file(join(ROOT, p + '.ts')).exists())) { p += '.ts'; f = Bun.file(join(ROOT, p)); }
    if (!(await f.exists())) return new Response('not found: ' + p, { status: 404 });
    if (extname(p) === '.ts') return new Response(tsx.transformSync(await f.text()), { headers: { 'content-type': 'text/javascript', 'cache-control': 'no-store' } });
    const type = extname(p) === '.js' ? 'text/javascript' : f.type;
    return new Response(f, { headers: { 'content-type': type, 'cache-control': 'no-store' } });
  },
});

let failed = false;
/** WebP of every shipped image, as the tower pipeline (art/rpg/bake.ts): colour at quality 95, lossless alpha;
 *  shadow atlases (soft masks without edges) with alpha quality 60. The page returns PNG, ImageMagick encodes. */
export const WEBP = { quality: 95, alphaQuality: 100, method: 6 };
function writeDataUrl(file: string, url: string) {
  mkdirSync(dirname(file), { recursive: true });
  const buf = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
  if (file.endsWith('.webp') && url.startsWith('data:image/png')) {
    const tmp = file + '.tmp.png';
    writeFileSync(tmp, buf);
    const aq = file.endsWith('.shadow.webp') ? 60 : WEBP.alphaQuality;
    const r = Bun.spawnSync(['convert', tmp, '-quality', String(WEBP.quality), '-define', `webp:alpha-quality=${aq}`, '-define', `webp:method=${WEBP.method}`, '-define', 'webp:exact=false', file]);
    unlinkSync(tmp);
    if (r.exitCode !== 0) { failed = true; console.log('WEBP ENCODE FAILED for', file, r.stderr.toString()); }
    return;
  }
  writeFileSync(file, buf);
}

async function withPage<T>(fn: (page: Page) => Promise<T>): Promise<T> {
  // a fresh browser per step: a lost WebGL context cannot leak into the next step
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=8192'] });
  const page = await browser.newPage();
  page.on('console', (m) => {
    const t = m.text();
    if (t.includes('GL Driver Message')) return;
    if (t.includes('Shader Error') || t.includes('INVALID_OPERATION') || t.includes('CONTEXT_LOST') || t.includes('context lost')) { failed = true; console.log('GL ERROR: ' + t.split('\n')[0]); return; }
    console.log('  ' + t);
  });
  page.on('pageerror', (e) => { failed = true; console.log('[pageerror]', e.message); });
  page.on('crash', () => { failed = true; console.log('PAGE CRASHED (out of memory?)'); });
  await page.goto(`http://localhost:${server.port}/art/bake/page.html`);
  await page.waitForFunction(() => (window as any).artReady, null, { timeout: 60000 });
  try { return await fn(page); } finally { await browser.close(); }
}

/** Run a page function; write its data: URLs (keys are paths relative to `out`); return its other values. */
async function run(mod: string, fn: string, arg: unknown, out: string, defer = false): Promise<Record<string, any>> {
  const t0 = Date.now();
  const res = await withPage((page) => page.evaluate(async ([m, f, a]) => (window as any).artRun(m, f, a), [mod, fn, arg] as const)) as Record<string, any>;
  const rest: Record<string, any> = { files: {} };
  for (const [name, val] of Object.entries(res || {})) {
    if (typeof val === 'string' && val.startsWith('data:')) {
      if (defer) { rest.files[name] = val; continue; }
      writeDataUrl(join(out, name), val);
      console.log('wrote', join(out, name).replace(ROOT + '/', ''), `(${(statSync(join(out, name)).size / 1024).toFixed(1)} KB)`);
    } else if (name === 'errors' && Array.isArray(val)) { if (val.length) { failed = true; for (const e of val) console.log('FRAME ERROR', e); } }
    else rest[name] = val;
  }
  rest.seconds = Math.round((Date.now() - t0) / 100) / 10;
  console.log(`${fn} ${JSON.stringify(arg)} done in ${rest.seconds} s`);
  return rest;
}

const size = (img: string) => statSync(join(ROOT, 'public', img)).size;
function saveCache(name: string, d: any) {
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(join(CACHE, name + '.json'), JSON.stringify(d));
}

/**
 * Publish a checked bake without ever leaving the game with frames that do not match their image: every image
 * is written under a NEW name carrying a hash of its pixels ('unit-mite.webp' -> 'unit-mite-3k9x2a1b.webp'), the
 * data is pointed at the new names, src/rpg/art/world.ts is rewritten, and only then are images that no data
 * refers to any more removed. A bake with a frame error writes nothing at all.
 */
function publish(cacheName: string, files: Record<string, string>, d: any) {
  if (failed) { console.log(`NOT PUBLISHED: ${cacheName} had errors; the live files and data are unchanged`); return; }
  let json = JSON.stringify(d);
  for (const [path, url] of Object.entries(files)) {
    const png = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
    const h = (BigInt.asUintN(64, BigInt(Bun.hash(png))) % 2821109907456n).toString(36).padStart(8, '0');
    const m = path.match(/^public\/(art\/rpg\/world\/)(.+?)((\.shadow)?\.webp)$/);
    if (!m) throw new Error('unexpected output path ' + path);
    const img = `${m[1]}${m[2]}-${h}${m[3]}`;
    writeDataUrl(join(ROOT, 'public', img), url);
    console.log('wrote public/' + img, `(${(statSync(join(ROOT, 'public', img)).size / 1024).toFixed(1)} KB)`);
    json = json.split(JSON.stringify(m[1] + m[2] + m[3])).join(JSON.stringify(img));
  }
  saveCache(cacheName, JSON.parse(json));
  data();
  // remove images no cache refers to (only this folder's own images)
  const used = new Set<string>();
  for (const f of readdirSync(CACHE).filter((x) => x.endsWith('.json'))) {
    const c = JSON.parse(readFileSync(join(CACHE, f), 'utf8'));
    for (const k of ['image', 'shadowImage']) if (c[k]) used.add(c[k].split('/').pop());
    if (c.front?.image) used.add(c.front.image.split('/').pop());
  }
  const dir = join(ROOT, 'public/art/rpg/world');
  for (const f of readdirSync(dir)) if (f.endsWith('.webp') && !used.has(f)) { unlinkSync(join(dir, f)); console.log('removed stale', f); }
}

// ---------------------------------------------------------------- src/rpg/art/world.ts
function data() {
  const read = (n: string) => existsSync(join(CACHE, n + '.json')) ? JSON.parse(readFileSync(join(CACHE, n + '.json'), 'utf8')) : null;
  const choice = read('choice')?.board ?? 'garden';
  const garden = read('board'), dark = read('board-dark');
  const board = choice === 'dark' && dark ? dark : garden;
  const units: Record<string, any> = {};
  for (const k of KINDS) { const u = read('unit-' + k); if (u) units[k] = u; }
  const boss = read('boss');
  // bake times stay in the cache only (the README reports them)
  for (const e of [board, boss, ...Object.values(units)]) if (e) delete e.seconds;
  // bytes from the files on disk
  for (const b of [garden, dark]) if (b) { delete b.seconds; b.bytes = size(b.image); if (b.front) b.front.bytes = size(b.front.image); }
  for (const u of [...Object.values(units), ...(boss ? [boss] : [])]) { u.bytes = size(u.image); u.shadowBytes = size(u.shadowImage); }
  const complete = board && boss && KINDS.every((k) => units[k]);
  let total = 0;
  if (board) total += board.bytes + (board.front?.bytes ?? 0);
  for (const u of [...Object.values(units), ...(boss ? [boss] : [])]) total += u.bytes + u.shadowBytes;
  const j = (v: unknown) => JSON.stringify(v);
  const unitLines = KINDS.filter((k) => units[k]).map((k) => `    ${k}: ${j(units[k])},`).join('\n');
  const ts = `// Generated by art/rpg/world/bake.ts from art/rpg/world/ (the tower RPG world: board, enemies, champion, boss)
// — do not edit by hand. How to bake and what the numbers are: art/rpg/world/README.md.
//
// Same frame format and drawing rules as src/art/manifest.ts (Frame = [x, y, w, h, ax, ay], anchors at the ground
// point, facings from east clockwise, shadow frames at half size drawn with shadow.scale), EXCEPT the scale: every
// atlas states its own pixels per tile (\`ppt\`). Draw at k = tilePx / ppt, which is always below 1 on a phone
// (a 39 CSS px tile at DPR 3 is 117 px: the board at k = 0.75, units and boss at k = 0.5); set
// ctx.imageSmoothingQuality = 'high'. Offsets (tops, radius, front.at) are in pixels of their own atlas's ppt.
import type { Frame, Offset, UnitKind, UnitKindId } from '../../art/manifest';

export interface WorldBoardFrontSprite {
  frame: Frame;
  /** Board pixel (at the board's ppt) where the frame's anchor goes. */
  at: Offset;
  /** Ground y in tiles for sorting with towers and units. */
  y: number;
}

export interface WorldBoard {
  /** 'art/rpg/world/board.webp': x 0..cols tiles, y -0.5..rows + 0.5 tiles; board pixel = (x * ppt, (y + 0.5) * ppt). */
  image: string;
  w: number;
  h: number;
  ppt: number;
  /** Board pixel of board point (0, 0): [0, ppt / 2]. */
  origin: Offset;
  bytes: number;
  /** Tall scenery on the scenery plots again as sprites, drawn in the y-sorted pass (see src/art/manifest.ts). */
  front?: { image: string; bytes: number; sprites: WorldBoardFrontSprite[] };
  cols: number;
  rows: number;
  /** The lane as the old game has it (src/config.ts WAYPOINTS): tile coordinates, centres at +0.5; src/path.ts
   *  buildPath() turns them into the rounded lane the units follow. */
  waypoints: Offset[];
  /** Tiles the lane covers [column, row] (path.blocked of src/path.ts): never buildable. */
  lane: Offset[];
  /** The three scenery plots (src/config.ts SCENERY_TILES): never buildable. */
  scenery: Offset[];
  /** Every tile a tower may stand on: inside the grid, not lane, not scenery. */
  buildable: Offset[];
}

export interface WorldUnit extends UnitKind {
  /** Colour atlas of this kind: 'art/rpg/world/unit-mite.webp'. */
  image: string;
  bytes: number;
  /** Shadow atlas ('...shadow.webp'); shadow.frames are in it, at half size (draw with shadow.scale). */
  shadowImage: string;
  shadowBytes: number;
  /** Pixels per tile of image and shadowImage (shadow frames: ppt / shadow.scale). */
  ppt: number;
  /** Atlas sizes in px [w, h] (for memory budgets) and the supersampling the kind was rendered with. */
  atlas: Offset;
  shadowAtlas: Offset;
  ss: number;
}

export interface WorldArt {
  board: WorldBoard;
  units: Record<UnitKindId, WorldUnit>;
  boss: WorldUnit;
  /** Total bytes of every image above. */
  bytes: number;
}

${complete ? '' : '// INCOMPLETE BAKE: board, every unit kind and the boss are required; WORLD_ART stays null until then.\n'}/** The first board: the old Future age's garden city at 156 px/tile (art/rpg/world/greenwood.js). */
export const WORLD_BOARD_GARDEN: WorldBoard | null = ${j(garden)};
/** The dark industrial board in the towers' look (art/rpg/world/foundry.js), same map; null until baked. */
export const WORLD_BOARD_DARK: WorldBoard | null = ${j(dark)};

export const WORLD_ART: WorldArt | null = ${complete ? `{
  board: ${board === dark ? 'WORLD_BOARD_DARK!' : 'WORLD_BOARD_GARDEN!'},
  units: {
${unitLines}
  },
  boss: ${j(boss)},
  bytes: ${total},
}` : 'null'};
`;
  mkdirSync(join(ROOT, 'src/rpg/art'), { recursive: true });
  writeFileSync(join(ROOT, 'src/rpg/art/world.ts'), ts);
  console.log(`wrote src/rpg/art/world.ts (${complete ? 'complete' : 'incomplete: ' + [board ? '' : 'board', boss ? '' : 'boss', ...KINDS.filter((k) => !units[k])].filter(Boolean).join(' ') + ' missing'}), ${(total / 1024).toFixed(0)} KB of images`);
}

async function main() {
  const t0 = Date.now();
  const cmd = pos[0];
  try {
    if (cmd === 'run') {
      const [, mod, fn, a] = pos;
      await run(mod, fn, a ? JSON.parse(a) : {}, flagVal('--out', SCRATCH)!);
    } else if (cmd === 'board' || cmd === 'board-dark') {
      const r = await run('/art/rpg/world/board.js', 'bakeBoard', { ppt: Number(flagVal('--ppt', '156')), style: cmd === 'board' ? 'garden' : 'dark' }, ROOT, true);
      for (const w of JSON.parse(r.warnings || '[]')) console.log('WARNING', w);
      if (!failed) {
        // the lane and tiles as the old game has them
        const cfg = await import(join(ROOT, 'src/config.ts'));
        const { buildPath } = await import(join(ROOT, 'src/path.ts'));
        const path = buildPath();
        const d = JSON.parse(r.data);
        const lane: number[][] = [], scenery = cfg.SCENERY_TILES.map((t: number[]) => [t[0], t[1]]), buildable: number[][] = [];
        for (let row = 0; row < cfg.ROWS; row++) for (let c = 0; c < cfg.COLS; c++) {
          const isLane = path.blocked[row * cfg.COLS + c] === 1, isSc = scenery.some((t: number[]) => t[0] === c && t[1] === row);
          if (isLane) lane.push([c, row]); else if (!isSc) buildable.push([c, row]);
        }
        Object.assign(d, { cols: cfg.COLS, rows: cfg.ROWS, waypoints: cfg.WAYPOINTS, lane, scenery, buildable });
        publish(cmd, r.files, { ...d, seconds: r.seconds });
      }
    } else if (cmd === 'unit' || cmd === 'boss') {
      const kind = cmd === 'boss' ? 'boss' : pos[1];
      if (cmd === 'unit' && !KINDS.includes(kind)) throw new Error('unit kinds: ' + KINDS.join(' '));
      const arg: any = { kind, ppt: Number(flagVal('--ppt', '234')) };
      if (flagVal('--ss')) arg.ss = Number(flagVal('--ss'));
      const r = await run('/art/rpg/world/bakeunits.js', 'bakeKind', arg, ROOT, true);
      publish(cmd === 'boss' ? 'boss' : 'unit-' + kind, r.files, { ...JSON.parse(r.data || '{}'), seconds: r.seconds });
    } else if (cmd === 'data') {
      // --board dark | garden: which board WORLD_ART uses (kept in .cache/choice.json for later bakes)
      const b = flagVal('--board');
      if (b) { if (!['dark', 'garden'].includes(b)) throw new Error('--board dark | garden'); saveCache('choice', { board: b }); }
      data();
    } else if (cmd === 'review') {
      await run('/art/rpg/world/review.js', args.includes('--r3') ? 'reviewR3' : args.includes('--v2') ? 'reviewV2' : 'review', {}, flagVal('--out', SCRATCH)!);
    } else {
      console.log('usage: bun art/rpg/world/bake.ts board | unit <kind> | boss | data | review | run <module> <fn> [json]');
      process.exitCode = 2;
    }
  } finally {
    if (failed) { console.log('FAILED: see the errors above; do not ship this bake'); process.exitCode = 1; }
    console.log(`total ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    server.stop(true);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
