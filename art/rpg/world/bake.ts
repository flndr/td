// Tower RPG WORLD baker (Bun CLI): the science-fiction board, the enemy units, the champion and the boss at
// high resolution for the new game. Drives headless Chromium with the shared bake page (art/bake/page.html)
// and runs functions of art/rpg/world/*.js in it. The old game's files are only read, never written.
//
// One part per call. A bake takes the repository's bake lock itself (.bake/lock, art/rpg/bakelib.ts): one bake
// or one bake runner (art/rpg/pool.ts) at a time; the runner's own bakes share its lock.
//   bun art/rpg/world/bake.ts board
//   bun art/rpg/world/bake.ts unit grunt
//   bun art/rpg/world/bake.ts boss
// Commands (from the repository's root folder):
//   board [--ppt 156]              the garden board (the live one) and its front-scenery overlay
//   board-dark [--ppt 156]         the dark industrial board (art/rpg/world/foundry.js), NOT used by WORLD_ART
//                                  until `data --board dark`
//   unit <kind> [--ppt 234]        one unit kind (mite runner swarmling brute shield splitter healer champion)
//   boss [--ppt 234]               the boss
//   data [--board dark|garden]     write src/rpg/art/world.ts from art/rpg/world/.cache/*.json (also after each bake)
//   review [--v2]                  the owner's phone pictures (no lock needed: 2D canvas only); --v2: the dark
//                                  board next to the garden board, and the v2 army
//   run <module> <fn> [json]       any exported function under /art/ (labs); data: URLs written under --out
//                                  (default <system temp>/bfg-bake/rpg-world)
// Options of unit and boss: --facings N, --frames N (more than the model's registry says; art/rpg/world/variant.js;
// the bosses of next/bosses.js keep 8 facings); --gpu [--angle <backend>] [--headed]: the machine's graphics chip.
// Each piece's record (.cache) notes the renderer that made it; src/rpg/art/world.ts does not carry it.
// Every bake checks its frames (no missing facing or frame, no empty 1 x 1 frame) and exits 1 on a failure.
import { chromium, type Page } from 'playwright';
import { mkdirSync, writeFileSync, existsSync, readFileSync, readdirSync, unlinkSync, statSync } from 'fs';
import { join, dirname, extname } from 'path';
import { SCRATCH as BAKE_SCRATCH, lockOrExit, rendererChoice, launchOptions, encodeWebp, withMutex, exitSafely, type RendererInfo } from '../bakelib';

const ROOT = join(import.meta.dir, '../../..');
const SCRATCH = join(BAKE_SCRATCH, 'rpg-world');
const CACHE = join(ROOT, 'art/rpg/world/.cache');
const args = process.argv.slice(2);
const flagVal = (name: string, def: string | null = null) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const valued = new Set(['--out', '--ppt', '--ss', '--board', '--facings', '--frames', '--angle']);
const choice = rendererChoice(args);
const pos = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && valued.has(args[i - 1])));
// The ids of the enemy system (concept/docs/next/ENEMIES_BUILD.md; models in art/rpg/world/army.js, kept in step)
export const UNIT_IDS = ['grunt', 'swarm', 'runner', 'juggernaut', 'bulwark', 'sentinel', 'revenant', 'phantom', 'splitter', 'carrier', 'broodmother', 'medic', 'guardian', 'splitling', 'drone', 'hatchling', 'spark'];
export const BOSS_IDS = ['harvester', 'leviathan', 'aegis', 'hive', 'overlord', 'colossus'];
/** Today's kinds of the fight and renderer -> ids; written as aliases into src/rpg/art/world.ts until they moved. */
export const ALIAS: Record<string, string> = { mite: 'grunt', swarmling: 'swarm', brute: 'bulwark', shield: 'sentinel', healer: 'medic' };
/** Old kinds kept as their own atlas for the old renderer (champion is a tier now; the Walker stays until unused). */
export const LEGACY = ['champion'];
/** What WORLD_ART needs before it is not null (what today's renderer draws): the board, these and the Harvester. */
const REQUIRED = ['grunt', 'swarm', 'runner', 'bulwark', 'sentinel', 'splitter', 'medic', 'champion'];
export const KINDS = [...UNIT_IDS, ...LEGACY];
/** Sprites that are not units: pieces the renderer draws over a unit (the Broodmother's egg at its cradle points). */
export const OVERLAY_IDS = ['brood-egg'];
/** Ids baked by their model owner's own bake function (same output shape as bakeunits.js bakeKind, plus extra data
 *  such as overlay frames and points); every other id is baked by bakeunits.js bakeKind from art/rpg/world/army.js. */
const SS_ = '/art/rpg/world/next/spawner-support.js', BO_ = '/art/rpg/world/next/bosses.js';
const BAKER: Record<string, [string, string]> = {
  splitter: [SS_, 'bakeB'], splitling: [SS_, 'bakeB'], carrier: [SS_, 'bakeB'], drone: ['/art/rpg/world/bakeunits.js', 'bakeKind'],
  broodmother: [SS_, 'bakeB'], hatchling: [SS_, 'bakeB'], guardian: [SS_, 'bakeB'], spark: [SS_, 'bakeB'], 'brood-egg': [SS_, 'bakeB'],
  leviathan: [BO_, 'bakeBoss'], aegis: [BO_, 'bakeBoss'], hive: [BO_, 'bakeBoss'], overlord: [BO_, 'bakeBoss'], colossus: [BO_, 'bakeBoss'],
};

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
    // the same settings as WEBP above (art/rpg/bakelib.ts: ImageMagick, `magick` or `convert`)
    const err = encodeWebp(buf, file, file.endsWith('.shadow.webp'));
    if (err) { failed = true; console.log('WEBP ENCODE FAILED for', file, err); }
    return;
  }
  writeFileSync(file, buf);
}

let renderer: RendererInfo | null = null;
async function withPage<T>(fn: (page: Page) => Promise<T>): Promise<T> {
  // a fresh browser per step: a lost WebGL context cannot leak into the next step
  const browser = await chromium.launch(launchOptions(choice, ['--js-flags=--max-old-space-size=8192']));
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
  try {
    const r = await fn(page);
    // what rendered it (asked after the bake: the bake itself runs exactly as before)
    renderer = JSON.parse(((await page.evaluate(async () => (window as any).artRun('/art/rpg/boardn.js', 'rendererInfo', {}))) as { json: string }).json);
    return r;
  } finally { await browser.close(); }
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
  if (renderer) d.renderer = renderer;
  withMutex('world-publish', () => publishNow(cacheName, files, d));
}
function publishNow(cacheName: string, files: Record<string, string>, d: any) {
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
  const units: Record<string, any> = {}, bosses: Record<string, any> = {};
  for (const k of KINDS) { const u = read('unit-' + k); if (u) units[k] = u; }
  for (const k of BOSS_IDS) { const u = read('boss-' + k); if (u) bosses[k] = u; }
  const overlays: Record<string, any> = {};
  for (const k of OVERLAY_IDS) { const u = read('overlay-' + k); if (u) overlays[k] = u; }
  const all = [...Object.values(units), ...Object.values(bosses), ...Object.values(overlays)];
  // bake times and renderers stay in the cache only (the README reports them)
  for (const e of [board, ...all]) if (e) { delete e.seconds; delete e.renderer; }
  for (const b of [garden, dark]) if (b) { delete b.seconds; delete b.renderer; b.bytes = size(b.image); if (b.front) b.front.bytes = size(b.front.image); }
  for (const u of all) { u.bytes = size(u.image); u.shadowBytes = u.shadowImage ? size(u.shadowImage) : 0; }
  const complete = board && bosses.harvester && REQUIRED.every((k) => units[k]);
  let total = 0;
  if (board) total += board.bytes + (board.front?.bytes ?? 0);
  for (const u of all) total += u.bytes + u.shadowBytes;
  const j = (v: unknown) => JSON.stringify(v);
  const q = (k: string) => /^[a-z]+$/.test(k) ? k : j(k);
  const unitConsts = Object.keys(units).map((k) => `const U_${k}: WorldUnit = ${j(units[k])};`).join('\n');
  const bossConsts = Object.keys(bosses).map((k) => `const B_${k}: WorldUnit = ${j(bosses[k])};`).join('\n');
  const unitLines = [
    ...Object.keys(units).map((k) => `    ${q(k)}: U_${k},`),
    ...Object.entries(ALIAS).filter(([, id]) => units[id]).map(([old, id]) => `    ${q(old)}: U_${id}, // old kind name (alias)`),
  ].join('\n');
  const bossLines = Object.keys(bosses).map((k) => `    ${q(k)}: B_${k},`).join('\n');
  const overlayLines = Object.keys(overlays).map((k) => `    ${q(k)}: ${j(overlays[k])},`).join('\n');
  const decoded = (u: any) => (u.atlas[0] * u.atlas[1] + (u.shadowAtlas ? u.shadowAtlas[0] * u.shadowAtlas[1] : 0)) * 4;
  const ts = `// Generated by art/rpg/world/bake.ts from art/rpg/world/ (the tower RPG world: board, enemies, bosses)
// — do not edit by hand. How to bake and what the numbers are: art/rpg/world/README.md.
//
// Same frame format and drawing rules as src/art/manifest.ts (Frame = [x, y, w, h, ax, ay], anchors at the ground
// point, facings from east clockwise, shadow frames at half size drawn with shadow.scale), EXCEPT the scale: every
// atlas states its own pixels per tile (\`ppt\`). Draw at k = tilePx / ppt, which is always below 1 on a phone
// (a 39 CSS px tile at DPR 3 is 117 px: the board at k = 0.75, units and boss at k = 0.5); set
// ctx.imageSmoothingQuality = 'high'. Offsets (tops, radius, front.at) are in pixels of their own atlas's ppt.
//
// Ids (concept/docs/next/ENEMIES_BUILD.md): units[id] for archetypes and offspring, bosses[id] for bosses. Until
// the fight and the renderer use the ids, the old kind names are aliases of the same entries (units.mite ===
// units.grunt, swarmling = swarm, brute = bulwark, shield = sentinel, healer = medic; boss === bosses.harvester),
// and units.champion is the old Walker (champion is a tier now). Ids not baked yet are absent.
// Decoded memory (width x height x 4 of colour + shadow atlas) per entry: ${all.map((u) => u.kind + ' ' + (decoded(u) / 1048576).toFixed(1) + ' MB').join(', ')}.
import type { Frame, Offset, ShadowSet } from '../../art/manifest';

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

/** Archetypes and offspring. */
export type WorldUnitId = ${UNIT_IDS.map((x) => j(x)).join(' | ')};
export type WorldBossId = ${BOSS_IDS.map((x) => j(x)).join(' | ')};
/** Today's kind names, kept as aliases (and the old champion's Walker). */
export type WorldLegacyKind = ${[...Object.keys(ALIAS), ...LEGACY].map((x) => j(x)).join(' | ')};

export interface WorldUnit {
  /** The id ('grunt', 'harvester'). */
  kind: string;
  /** Player-facing name ('Grunt'). */
  name: string;
  /** 8, or 16 for juggernaut, carrier, broodmother (and the old Walker). */
  facings: number;
  /** Walk frames per facing (4 for walkers; 1 for vehicles). */
  frames: number;
  /** Tiles travelled per full walk cycle: frame = floor(distance / stride * frames) % frames. */
  stride: number;
  /** sprites[facing * frames + frame]. Anchor = the unit's ground point. */
  sprites: Frame[];
  shadow: ShadowSet;
  /** Height of the sprite's top above the anchor, px (highest over all facings and frames), and per facing. */
  top: number;
  tops?: number[];
  /** Footprint radius in px (horizontal). */
  radius: number;
  /** Colour atlas: 'art/rpg/world/unit-grunt-<hash>.webp'. */
  image: string;
  bytes: number;
  /** Shadow atlas ('...shadow.webp'); shadow.frames are in it, at half size (draw with shadow.scale). */
  shadowImage: string;
  shadowBytes: number;
  /** Pixels per tile of image and shadowImage (shadow frames: ppt / shadow.scale). */
  ppt: number;
  /** Atlas sizes in px [w, h] (decoded memory = w x h x 4) and the supersampling the kind was rendered with. */
  atlas: Offset;
  shadowAtlas: Offset;
  ss: number;
  /** Bosses with states: pieces drawn over the body at the same anchor (frames[facing]), in order; the renderer's
   *  rule for them in words (art/rpg/world/next/bosses.js NEXT_BOSSES). */
  overlays?: { id: string; order: number; frames: Frame[]; show: string }[];
  rule?: string;
  cellOrder?: number[];
  /** Named points per sprite (sprites[i] -> name -> [dx, dy] px from the anchor at ppt): cradles, halo, hold. */
  points?: Record<string, Offset>[];
  decodedBytes?: number;
  decodedShadowBytes?: number;
}

export interface WorldArt {
  board: WorldBoard;
  /** Every baked archetype and offspring by id, plus the old kind names as aliases. */
  units: Partial<Record<WorldUnitId, WorldUnit>> & Record<'grunt' | 'swarm' | 'runner' | 'bulwark' | 'sentinel' | 'splitter' | 'medic', WorldUnit> & Partial<Record<WorldLegacyKind, WorldUnit>>;
  /** Every baked boss by id (the renderer decodes one at a time). */
  bosses: Partial<Record<WorldBossId, WorldUnit>> & { harvester: WorldUnit };
  /** The Harvester (alias of bosses.harvester, for the old renderer). */
  boss: WorldUnit;
  /** Sprites that are not units, drawn over one ('brood-egg' at the Broodmother's points cradle0..5): 1 facing,
   *  sprites[0], no shadow (shadow null). */
  overlays: Partial<Record<${OVERLAY_IDS.map((x) => j(x)).join(' | ')}, Omit<WorldUnit, 'shadow' | 'shadowImage' | 'shadowAtlas'> & { shadow: null; shadowImage: null; shadowAtlas: null }>>;
  /** Total bytes of every image above (each image once). */
  bytes: number;
}

${complete ? '' : '// INCOMPLETE BAKE: board, ' + REQUIRED.join(', ') + ' and the Harvester are required; WORLD_ART stays null until then.\n'}/** The first board: the old Future age's garden city at 156 px/tile (art/rpg/world/greenwood.js). */
export const WORLD_BOARD_GARDEN: WorldBoard | null = ${j(garden)};
/** The dark industrial board in the towers' look (art/rpg/world/foundry.js), same map; null until baked. */
export const WORLD_BOARD_DARK: WorldBoard | null = ${j(dark)};

${unitConsts}
${bossConsts}

export const WORLD_ART: WorldArt | null = ${complete ? `{
  board: ${board === dark ? 'WORLD_BOARD_DARK!' : 'WORLD_BOARD_GARDEN!'},
  units: {
${unitLines}
  },
  bosses: {
${bossLines}
  },
  boss: B_harvester,
  overlays: {
${overlayLines}
  },
  bytes: ${total},
}` : 'null'};
`;
  mkdirSync(join(ROOT, 'src/rpg/art'), { recursive: true });
  writeFileSync(join(ROOT, 'src/rpg/art/world.ts'), ts);
  console.log(`wrote src/rpg/art/world.ts (${complete ? 'complete' : 'incomplete: ' + [board ? '' : 'board', bosses.harvester ? '' : 'harvester', ...REQUIRED.filter((k) => !units[k])].filter(Boolean).join(' ') + ' missing'}), ${(total / 1024).toFixed(0)} KB of images; units: ${Object.keys(units).join(' ')}; bosses: ${Object.keys(bosses).join(' ')}`);
  for (const u of all) console.log(`  ${u.kind}: ${u.facings} facings x ${u.frames} frames, ${((u.bytes + u.shadowBytes) / 1024).toFixed(0)} KB, ${(decoded(u) / 1048576).toFixed(1)} MB decoded`);
}

async function main() {
  const t0 = Date.now();
  const cmd = pos[0];
  try {
    if (cmd === 'run') {
      const [, mod, fn, a] = pos;
      await run(mod, fn, a ? JSON.parse(a) : {}, flagVal('--out', SCRATCH)!);
    } else if (cmd === 'board' || cmd === 'board-dark') {
      lockOrExit('world/bake.ts ' + args.join(' '));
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
      lockOrExit('world/bake.ts ' + args.join(' '));
      // unit <id> (an id, an old kind name, or a boss id); boss [id] (default harvester)
      let id = cmd === 'boss' ? (pos[1] ?? 'harvester') : pos[1];
      if (id === 'boss') id = 'harvester';
      id = ALIAS[id] ?? id;
      if (![...KINDS, ...BOSS_IDS, ...OVERLAY_IDS].includes(id)) throw new Error('ids: ' + [...UNIT_IDS, ...LEGACY, ...BOSS_IDS].join(' ') + ' (old names: ' + Object.keys(ALIAS).join(' ') + ')');
      const arg: any = { kind: id, ppt: Number(flagVal('--ppt', '234')) };
      if (flagVal('--ss')) arg.ss = Number(flagVal('--ss'));
      const [mod, fn] = args.includes('--plain') ? ['/art/rpg/world/bakeunits.js', 'bakeKind'] : BAKER[id] ?? ['/art/rpg/world/bakeunits.js', 'bakeKind'];
      if (fn === 'bakeB' || fn === 'bakeBoss') { arg.id = id; delete arg.kind; }
      // more facings or walk frames than the model's registry: art/rpg/world/variant.js changes them for this bake
      const facings = flagVal('--facings') ? Number(flagVal('--facings')) : null, frames = flagVal('--frames') ? Number(flagVal('--frames')) : null;
      const r = facings || frames ? await run('/art/rpg/world/variant.js', 'bakeWith', { mod, fn, arg, facings, frames }, ROOT, true) : await run(mod, fn, arg, ROOT, true);
      if (r.result) console.log(r.result);
      // only the game's images are published (a model's bake may return proof pictures or a JSON copy too)
      for (const k of Object.keys(r.files)) if (!k.startsWith('public/art/rpg/world/')) delete r.files[k];
      const d = JSON.parse(r.data || '{}');
      d.kind = id;
      if (d.atlas) console.log(`${id}: atlas ${d.atlas[0]} x ${d.atlas[1]} = ${(d.atlas[0] * d.atlas[1] * 4 / 1048576).toFixed(1)} MB decoded` + (d.shadowAtlas ? `, shadow ${d.shadowAtlas[0]} x ${d.shadowAtlas[1]} = ${(d.shadowAtlas[0] * d.shadowAtlas[1] * 4 / 1048576).toFixed(1)} MB decoded` : ''));
      publish((BOSS_IDS.includes(id) ? 'boss-' : OVERLAY_IDS.includes(id) ? 'overlay-' : 'unit-') + id, r.files, { ...d, seconds: r.seconds });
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
process.on('SIGINT', () => exitSafely(130));
process.on('SIGTERM', () => exitSafely(143));
main().catch((e) => { console.error(e); process.exit(1); });
