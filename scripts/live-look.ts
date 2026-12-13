// Where the look of towers rendered on the device differs from the baked pictures (concept/docs/LIVE_TOWERS.md,
// "Where the look differs"). Owner: LOOK.
//
//   bun scripts/live-look.ts            everything: board sets, portraits, causes, pictures, then look.json
//   bun scripts/live-look.ts boards     only the given parts (boards, portraits, causes, pictures, write)
//   bun scripts/live-look.ts --fresh    forget the kept results and render everything again
//
// It writes its own small page into the scratch folder (PAGE_DIR, from PAGE_MAIN below), serves it with Vite on
// port 8986 and drives it in headless Chromium (Playwright) with the same software WebGL the bake uses. The page
// loads RENDER's renderer (src/rpg/live/render) and the baked pictures (public/art/rpg) and draws both exactly as
// the game's board does (drawTower / drawTowerShadow of src/rpg/art.ts, same anchor, on the board's dark ground).
// Every render's result is kept in CACHE, so a run that stops can go on where it stopped.
//
// Output: src/rpg/live/page/look.json (the list of differences, the numbers, the muzzle check) and its pictures
// as WebP in src/rpg/live/page/look/. Pictures made here show what the renderer's code produces; a phone's
// graphics chip may differ in small ways (see the "device" text in look.json). Times measured here mean nothing
// for a phone and are not written.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { liveBoardPpt, LIVE_QUALITY, LIVE_RENDER_VERSION } from '../src/rpg/live/render/common';
import { RPG_ART } from '../src/rpg/art/manifest';

const ROOT = resolve(import.meta.dir, '..');
const SCRATCH = '/tmp/claude-0/s/158573741181/scratchpad/live/look';
const PAGE_DIR = join(SCRATCH, 'page');
const CACHE = join(SCRATCH, 'cache');
const RAW = join(SCRATCH, 'raw');
const OUT_JSON = join(ROOT, 'src/rpg/live/page/look.json');
const OUT_PICS = join(ROOT, 'src/rpg/live/page/look');
const PORT = 8986;
const URL0 = `http://127.0.0.1:${PORT}/`;
const args = process.argv.slice(2);
const FRESH = args.includes('--fresh');
const PARTS = args.filter((a) => !a.startsWith('--'));
const want = (p: string): boolean => PARTS.length === 0 || PARTS.includes(p);

// ---------------------------------------------------------------- what is compared

const SPECS = ['plain', 'rapid', 'heavy', 'precision'] as const;
const SECS = [null, 'cannon', 'missile', 'railgun', 'arc', 'beam', 'plasma'] as const;
const COMBOS: string[] = SPECS.flatMap((s) => SECS.map((x) => `gunner/${s}${x ? '+' + x : ''}`));
/** The phone's tile (31 CSS px at device scale 3) and one smaller (31 at scale 2) and one larger (39 at scale 3). */
const SIZES = [
  { name: 'small', css: 31, dpr: 2 },
  { name: 'phone', css: 31, dpr: 3 },
  { name: 'large', css: 39, dpr: 3 },
].map((s) => ({ ...s, tilePx: s.css * s.dpr, ppt: liveBoardPpt(s.css, s.dpr) }));
const QUALITIES = ['bake', 'phone', 'fast'] as const;
const FACINGS = Array.from({ length: 16 }, (_, i) => i);
/** RENDER's default portrait size, and the size the game asks for on a phone at device scale 3 (portraitPx of
 *  src/rpg/live/game.ts: the tower page's frame, 280 CSS px x 3 x 1.03, rounded up to 64). */
const PORTRAIT_SIZE = 512;
const PORTRAIT_GAME = 896;
/** Visible amount: a pixel differs visibly when one colour channel differs by more than this (of 255). */
const VISIBLE = 10;
/** Outline: alpha differs by more than this (0 to 1). */
const OUTLINE = 0.1;

// ---------------------------------------------------------------- the page and its server

interface PwPage {
  goto(u: string): Promise<unknown>;
  waitForFunction(f: string, a?: unknown, o?: { timeout?: number }): Promise<unknown>;
  evaluate<T, A>(f: (a: A) => T | Promise<T>, a: A): Promise<T>;
  on(e: 'console' | 'pageerror', cb: (m: { text?: () => string; message?: string }) => void): void;
}
interface PwBrowser { newPage(o?: object): Promise<PwPage>; close(): Promise<void> }
const { chromium } = createRequire(import.meta.url)('playwright') as { chromium: { launch(o?: object): Promise<PwBrowser> } };
/** The bake's own browser switches (art/rpg/bake.ts): the same software WebGL as the baked pictures. */
const GL_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

let server: ChildProcess | null = null;
function writePage(): void {
  mkdirSync(PAGE_DIR, { recursive: true });
  writeFileSync(join(PAGE_DIR, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"><title>look</title></head>' +
    '<body style="background:#16202C;color:#ccc"><pre id="log"></pre><script type="module" src="./main.ts"></script></body></html>\n');
  writeFileSync(join(PAGE_DIR, 'vite.config.mjs'), `export default {
  root: ${JSON.stringify(PAGE_DIR)}, publicDir: ${JSON.stringify(join(ROOT, 'public'))}, base: '/',
  server: { port: ${PORT}, strictPort: true, host: '127.0.0.1', hmr: false, fs: { allow: [${JSON.stringify(ROOT)}, ${JSON.stringify(SCRATCH)}] } },
};\n`);
  writeFileSync(join(PAGE_DIR, 'main.ts'), PAGE_MAIN.split('@ROOT@').join(ROOT));
  writeFileSync(join(PAGE_DIR, 'detail.ts'), PAGE_DETAIL.split('@ROOT@').join(ROOT));
  writeFileSync(join(PAGE_DIR, 'detail.html'), '<!doctype html><html><body><script type="module" src="./detail.ts"></script></body></html>\n');
}
async function startServer(): Promise<void> {
  writePage();
  server = spawn('nice', ['-n', '10', join(ROOT, 'node_modules/.bin/vite'), '--config', join(PAGE_DIR, 'vite.config.mjs')], { cwd: PAGE_DIR, stdio: ['ignore', 'pipe', 'pipe'] });
  writeFileSync(join(SCRATCH, 'server.pid'), String(server.pid));
  for (let i = 0; i < 100; i++) {
    await new Promise((r) => setTimeout(r, 200));
    try { if ((await fetch(URL0)).ok) return; } catch { /* not yet */ }
  }
  throw new Error('the page server did not start');
}
function stopServer(): void { if (server?.pid) { try { process.kill(server.pid); } catch { /* gone */ } } server = null; }
process.on('SIGINT', () => { stopServer(); process.exit(1); });

async function openPage(): Promise<{ b: PwBrowser; p: PwPage }> {
  const b = await chromium.launch({ args: GL_ARGS });
  const p = await b.newPage();
  p.on('console', (m) => { const t = m.text?.() ?? ''; if (!t.includes('GL Driver') && !t.includes('[vite]')) console.log('  page:', t.slice(0, 300)); });
  p.on('pageerror', (e) => console.log('  PAGE ERROR:', e.message));
  await p.goto(URL0);
  await p.waitForFunction('window.lookReady === true', null, { timeout: 180000 });
  await call(p, 'init');
  return { b, p };
}
function call<T>(p: PwPage, fn: string, ...a: unknown[]): Promise<T> {
  return p.evaluate(({ fn, a }) => (window as unknown as { LOOK: Record<string, (...x: unknown[]) => T> }).LOOK[fn](...a), { fn, a });
}

// ---------------------------------------------------------------- kept results

function cached<T>(name: string, make: () => Promise<T>): Promise<T> {
  const f = join(CACHE, name.replace(/[^a-z0-9@.+_-]/gi, '_') + '.json');
  if (!FRESH && existsSync(f)) return Promise.resolve(JSON.parse(readFileSync(f, 'utf8')) as T);
  return make().then((v) => { mkdirSync(CACHE, { recursive: true }); writeFileSync(f, JSON.stringify(v)); return v; });
}
function readCached<T>(name: string): T | null {
  const f = join(CACHE, name.replace(/[^a-z0-9@.+_-]/gi, '_') + '.json');
  return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as T) : null;
}

type V3 = [number, number, number];
interface FacingMetrics {
  f: number; px: number; mean: V3; worst: V3; visible: number;
  inside: { px: number; mean: V3; signed: V3; visible: number };
  outline: { px: number; meanA: number; worstA: number; share: number; areaB: number; areaD: number };
  shadow: { meanA: number; worstA: number; sumB: number; sumD: number };
  shift: [number, number]; meanShifted: V3; visibleShifted: number;
}
type Pt = [number, number];
interface Points {
  ppt: number; muzzles: Pt[][]; grounds: Pt[][]; tops: number[]; top: number; baseTop: number; hwTop: number | null;
  baseFrame: number[]; headFrames: number[][]; hwFrames: number[][] | null; shadowFrames: number[][];
}
interface BoardResult { combo: string; ppt: number; tilePx: number; quality: string; facings: FacingMetrics[]; points: Points }

// ---------------------------------------------------------------- 1. board sets: 28 combinations x 3 sizes x 3 qualities

async function boardOne(p: PwPage, combo: string, size: (typeof SIZES)[number], quality: string | object, tag: string): Promise<BoardResult> {
  return cached(`board/${combo}@${size.ppt}.${tag}`, async () => {
    await call(p, 'baked', combo);
    const key = `d:${combo}@${size.ppt}.${tag}`;
    await call(p, 'board', key, combo, size.ppt, quality);
    const facings = await call<FacingMetrics[]>(p, 'compareAll', 'baked:' + combo, key, size.tilePx, FACINGS);
    const points = await call<Points>(p, 'points', key);
    await call(p, 'drop', key);
    console.log(`  board ${combo} ppt ${size.ppt} ${tag}: mean ${avg(facings.map((m) => avg(m.mean))).toFixed(2)}, visible ${(100 * avg(facings.map((m) => m.visible))).toFixed(1)} %`);
    return { combo, ppt: size.ppt, tilePx: size.tilePx, quality: tag, facings, points };
  });
}

// ---------------------------------------------------------------- 2. portraits

interface PortraitResult { combo: string; size: number; quality: string; px: number; mean: V3; worst: V3; visible: number;
  inside: { mean: V3; signed: V3; visible: number }; outline: { meanA: number; share: number } }
async function portraitOne(p: PwPage, combo: string, quality: string | object, tag: string, size = PORTRAIT_SIZE): Promise<PortraitResult> {
  return cached(`portrait/${combo}@${size}.${tag}`, async () => {
    const kb = await call<string>(p, 'bakedPortrait', combo, size);
    const kd = `pd:${combo}@${size}.${tag}`;
    await call(p, 'devicePortrait', kd, combo, size, quality);
    const m = await call<Omit<PortraitResult, 'combo' | 'size' | 'quality'>>(p, 'comparePortrait', kb, kd, size);
    console.log(`  portrait ${combo} ${tag}: mean ${avg(m.mean).toFixed(2)}, visible ${(100 * m.visible).toFixed(1)} %`);
    return { combo, size, quality: tag, ...m };
  });
}

// ---------------------------------------------------------------- 3. causes: one thing switched at a time

/** Variants of the 'bake' quality, each with one thing changed, at the phone's size; and the bake's own size. */
const BAKE = LIVE_QUALITY.bake;
const VARIANTS: { tag: string; what: string; q: object; ppt?: number; firstOnly?: boolean }[] = [
  { tag: 'ref', what: 'everything as the bake (quality "bake"), rendered at the phone\'s size', q: BAKE },
  { tag: 'samples1', what: '1 sample a pixel instead of 2 x 2', q: { ...BAKE, samples: 1 } },
  { tag: 'samples3', what: '3 x 3 samples a pixel instead of 2 x 2', q: { ...BAKE, samples: 3 }, firstOnly: true },
  { tag: 'noglow', what: 'no glow of the light strips', q: { ...BAKE, glow: false } },
  { tag: 'nolayershadows', what: 'no shadows of the upper layers on the lower ones', q: { ...BAKE, layerShadows: false } },
  { tag: 'norim', what: 'no rim light', q: { ...BAKE, rim: false } },
  { tag: 'nodetail', what: 'no detail pass (edges and creases)', q: { ...BAKE, detail: false } },
  { tag: 'shadow512', what: 'shadow maps of 512 instead of 1024', q: { ...BAKE, shadowMap: 512 } },
  { tag: 'lights0', what: 'the smaller light set (20 light passes instead of 36)', q: { ...BAKE, lights: 0 } },
  { tag: 'x2', what: 'everything as the bake, rendered at twice the pixels a tile and drawn down', q: BAKE, ppt: 0 },
  { tag: 'phone-x2', what: 'quality "phone" rendered at twice the pixels a tile and drawn down', q: LIVE_QUALITY.phone, ppt: 0, firstOnly: true },
  { tag: 'at312', what: 'everything as the bake, rendered at the bake\'s own 312 px a tile and drawn down', q: BAKE, ppt: 312 },
];
/** What is rendered, in this order (the software WebGL here is slow: a board set at quality "bake" takes about a
 *  minute). The phone's size in all three qualities for all 28; the smaller and larger size in all three qualities
 *  for a sample of eight (the four heads alone and four with a second weapon): the differences hardly vary between
 *  combinations (see perCombination in look.json). */
const SAMPLE = ['gunner/plain', 'gunner/rapid', 'gunner/heavy', 'gunner/precision', 'gunner/plain+cannon', 'gunner/rapid+plasma', 'gunner/heavy+arc', 'gunner/precision+beam'];
const BOARD_PLAN: [(typeof SIZES)[number], string, string[]][] = [
  ...QUALITIES.map((q) => [SIZES[1], q, COMBOS] as [(typeof SIZES)[number], string, string[]]),
  ...(['phone', 'fast', 'bake'] as const).flatMap((q) => [SIZES[0], SIZES[2]].map((s) => [s, q, SAMPLE] as [(typeof SIZES)[number], string, string[]])),
];
/** Portraits: "phone" (the default) for all 28, "bake" and "fast" for the sample. */
const PORTRAIT_PLAN: [string, string[], number][] = [['phone', COMBOS, PORTRAIT_SIZE], ['bake', SAMPLE, PORTRAIT_SIZE], ['fast', SAMPLE, PORTRAIT_SIZE], ['phone', SAMPLE, PORTRAIT_GAME]];
/** The detail pass experiment: whole tower, one render, kit detail strength 1, 0.6, 0.35, 0 at the phone's size and
 *  strength 1 at twice the size, each against strength 1 at 312 px a tile, all drawn at the phone's tile. */
const DETAIL_VARIANTS = [{ tag: 'ref312', ppt: 312, detail: 1, ss: 2 }, ...[1, 0.6, 0.35, 0].map((d) => ({ tag: 'd' + d, ppt: 96, detail: d, ss: 2 })), { tag: 'x2', ppt: 192, detail: 1, ss: 2 }];
const DETAIL_CASES: [string, number][] = [['gunner/heavy+arc', 1], ['gunner/precision+beam', 12], ['gunner/plain', 4]];
type DetailResult = Record<string, { mean: number; signed: number; visible: number }>;
const CAUSE_COMBOS = ['gunner/heavy+arc', 'gunner/precision+beam', 'gunner/rapid+plasma', 'gunner/plain'];
const PHONE = SIZES[1];

interface CauseResult { combo: string; tag: string; ppt: number; vsBaked: FacingMetrics[]; vsRef: FacingMetrics[] | null; steps: number }
async function causeOne(p: PwPage, combo: string, v: (typeof VARIANTS)[number]): Promise<CauseResult> {
  const ppt = v.ppt === 0 ? PHONE.ppt * 2 : v.ppt ?? PHONE.ppt;
  return cached(`cause/${combo}.${v.tag}@${ppt}`, async () => {
    await call(p, 'baked', combo);
    const ref = `c:${combo}.ref`;
    if (v.tag !== 'ref') await ensureRef(p, combo);
    const key = v.tag === 'ref' ? ref : `c:${combo}.${v.tag}`;
    const made = await call<{ steps: number }>(p, 'board', key, combo, ppt, v.q);
    const vsBaked = await call<FacingMetrics[]>(p, 'compareAll', 'baked:' + combo, key, PHONE.tilePx, FACINGS);
    const vsRef = v.tag === 'ref' ? null : await call<FacingMetrics[]>(p, 'compareAll', ref, key, PHONE.tilePx, FACINGS);
    if (v.tag === 'at312') await webpVariant(p, combo, key);
    if (v.tag !== 'ref') await call(p, 'drop', key);
    console.log(`  cause ${combo} ${v.tag}: vs baked ${avg(vsBaked.map((m) => avg(m.mean))).toFixed(2)}${vsRef ? `, vs ref ${avg(vsRef.map((m) => avg(m.mean))).toFixed(2)}` : ''}`);
    return { combo, tag: v.tag, ppt, vsBaked, vsRef, steps: made.steps };
  });
}
async function ensureRef(p: PwPage, combo: string): Promise<void> {
  if (await call<boolean>(p, 'has', `c:${combo}.ref`)) return;
  await call(p, 'board', `c:${combo}.ref`, combo, PHONE.ppt, BAKE);
}

/** The 312 px set of the device encoded exactly as the bake encodes (WebP quality 95, lossless alpha, shadows with
 *  alpha 60): compared with the PNG it came from, this is what the WebP encoding of the baked files changes; and
 *  both drawn at the bake's own size tell whether the renderer reproduces the bake. */
interface WebpResult { combo: string; pngVsWebp: FacingMetrics[]; webpVsBaked: FacingMetrics[]; at312: FacingMetrics[]; at312Webp: FacingMetrics[] }
async function webpVariant(p: PwPage, combo: string, key: string): Promise<void> {
  await cached(`webp/${combo}`, async () => {
    const pngs = await call<Record<string, string>>(p, 'atlases', key);
    const dir = join(PAGE_DIR, 'tmp', combo.replace(/[/+]/g, '_'));
    mkdirSync(dir, { recursive: true });
    const urls: Record<string, string> = {};
    let i = 0;
    for (const [name, data] of Object.entries(pngs)) {
      const png = join(dir, `${i}.png`), webp = join(dir, `${i}.webp`);
      writeFileSync(png, Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'));
      const aq = name.endsWith('.shadow') ? 60 : 100;
      const r = spawnSync('convert', [png, '-quality', '95', '-define', `webp:alpha-quality=${aq}`, '-define', 'webp:method=6', '-define', 'webp:exact=false', webp]);
      if (r.status !== 0) throw new Error('webp encoding failed: ' + r.stderr.toString());
      urls[name] = `/tmp/${combo.replace(/[/+]/g, '_')}/${i}.webp?${Date.now()}`;
      i++;
    }
    const wk = key + '.webp';
    await call(p, 'swap', key, wk, urls);
    const B = 'baked:' + combo;
    const r: WebpResult = {
      combo,
      pngVsWebp: await call(p, 'compareAll', key, wk, PHONE.tilePx, FACINGS),
      webpVsBaked: await call(p, 'compareAll', B, wk, PHONE.tilePx, FACINGS),
      at312: await call(p, 'compareAll', B, key, 312, [0, 1, 4, 9, 12]),
      at312Webp: await call(p, 'compareAll', B, wk, 312, [0, 1, 4, 9, 12]),
    };
    await call(p, 'drop', wk);
    rmSync(dir, { recursive: true, force: true });
    return r;
  });
}

// ---------------------------------------------------------------- 4. pictures

interface PicSpec { file: string; kind: 'board' | 'portrait'; combo: string; f?: number; a: string; b: string; amp: number; z: number; title: string; labels?: string[]; crop?: object }
/** Device sets the pictures need, by key: [combo, ppt, quality]. */
function picSets(): Record<string, [string, number, object]> {
  return {
    'pic:heavy+arc.phone': ['gunner/heavy+arc', PHONE.ppt, LIVE_QUALITY.phone],
    'pic:heavy+arc.bake': ['gunner/heavy+arc', PHONE.ppt, BAKE],
    'pic:heavy+arc.fast': ['gunner/heavy+arc', PHONE.ppt, LIVE_QUALITY.fast],
    'pic:heavy+arc.x2': ['gunner/heavy+arc', PHONE.ppt * 2, BAKE],
    'pic:heavy+arc.312': ['gunner/heavy+arc', 312, BAKE],
    'pic:heavy+arc.nodetail': ['gunner/heavy+arc', PHONE.ppt, { ...BAKE, detail: false }],
    'pic:heavy+arc.norim': ['gunner/heavy+arc', PHONE.ppt, { ...BAKE, rim: false }],
    'pic:precision+beam.phone': ['gunner/precision+beam', PHONE.ppt, LIVE_QUALITY.phone],
    'pic:precision+beam.fast': ['gunner/precision+beam', PHONE.ppt, LIVE_QUALITY.fast],
    'pic:rapid+plasma.phone': ['gunner/rapid+plasma', PHONE.ppt, LIVE_QUALITY.phone],
    'pic:rapid+plasma.fast': ['gunner/rapid+plasma', PHONE.ppt, LIVE_QUALITY.fast],
  };
}
async function pictures(p: PwPage, specs: PicSpec[]): Promise<void> {
  mkdirSync(RAW, { recursive: true });
  const sets = picSets();
  const need = new Set(specs.flatMap((s) => [s.a, s.b]).filter((k) => k.startsWith('pic:')));
  for (const k of need) {
    const [combo, ppt, q] = sets[k];
    await call(p, 'baked', combo);
    if (!(await call<boolean>(p, 'has', k))) { console.log('  set for pictures', k); await call(p, 'board', k, combo, ppt, q); }
  }
  for (const s of specs) {
    let url: string;
    if (s.kind === 'board') {
      await call(p, 'baked', s.combo);
      url = await call<string>(p, 'boardStrip', s.a, s.b, PHONE.tilePx, s.f ?? 0, s.amp, s.z, s.title, s.labels);
    } else {
      const kb = await call<string>(p, 'bakedPortrait', s.combo, PORTRAIT_SIZE);
      if (!(await call<boolean>(p, 'hasPortrait', s.b))) await call(p, 'devicePortrait', s.b, s.combo, PORTRAIT_SIZE, s.b.endsWith('.fast') ? 'fast' : 'phone');
      url = await call<string>(p, 'portraitStrip', kb, s.b, PORTRAIT_SIZE, s.amp, s.title, s.crop, s.z);
    }
    const png = join(RAW, s.file.replace(/\.webp$/, '.png'));
    writeFileSync(png, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
    mkdirSync(OUT_PICS, { recursive: true });
    // the strips are small pictures with hard pixel edges: near-lossless WebP keeps them exact enough and small
    const r = spawnSync('convert', [png, '-define', 'webp:lossless=false', '-quality', '88', '-define', 'webp:method=6', join(OUT_PICS, s.file)]);
    if (r.status !== 0) throw new Error('webp encoding failed: ' + r.stderr.toString());
    console.log('  picture', s.file, statSync(join(OUT_PICS, s.file)).size, 'bytes');
  }
}

// ---------------------------------------------------------------- numbers

const avg = (a: number[]): number => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
const r1 = (v: number): number => Math.round(v * 10) / 10;
const r2 = (v: number): number => Math.round(v * 100) / 100;
const pc = (v: number): number => Math.round(v * 1000) / 10;

/** One line of numbers over the 16 facings of a comparison. */
function summarise(fs: FacingMetrics[]) {
  const shifts = fs.map((m) => Math.hypot(m.shift[0], m.shift[1]));
  return {
    mean: r2(avg(fs.map((m) => avg(m.mean)))),
    meanRGB: [0, 1, 2].map((c) => r2(avg(fs.map((m) => m.mean[c])))),
    worst: Math.max(...fs.map((m) => Math.max(...m.worst))),
    visible: pc(avg(fs.map((m) => m.visible))),
    inside: r2(avg(fs.map((m) => avg(m.inside.mean)))),
    insideSigned: r2(avg(fs.map((m) => avg(m.inside.signed)))),
    insideVisible: pc(avg(fs.map((m) => m.inside.visible))),
    outline: r2(avg(fs.map((m) => m.outline.meanA))),
    outlineShare: pc(avg(fs.map((m) => m.outline.share))),
    area: pc(avg(fs.map((m) => m.outline.areaD / Math.max(1, m.outline.areaB) - 1))),
    shadow: r2(avg(fs.map((m) => m.shadow.meanA))),
    shadowMass: pc(avg(fs.map((m) => m.shadow.sumD / Math.max(1, m.shadow.sumB) - 1))),
    shift: r2(Math.max(...shifts)),
    shiftedFacings: shifts.filter((s) => s >= 0.125).length,
    meanShifted: r2(avg(fs.map((m) => avg(m.meanShifted)))),
  };
}

/** Muzzle, ground, top and anchor check of one device set against the baked set scaled to its pixels a tile. */
function pointCheck(r: BoardResult) {
  const [spec, sec] = r.combo.split('/')[1].split('+');
  const B = RPG_ART.board, head = B.heads[`gunner/${spec}`];
  const k = r.ppt / B.ppt;
  let muz = 0, gr = 0, top = 0, frame = 0;
  r.points.muzzles.forEach((ms, f) => ms.forEach((m, i) => { const b = head.muzzles[f][i]; muz = Math.max(muz, Math.hypot(m[0] - b[0] * k, m[1] - b[1] * k)); }));
  r.points.grounds.forEach((ms, f) => ms.forEach((m, i) => { const b = head.grounds[f][i]; gr = Math.max(gr, Math.hypot(m[0] - b[0] * k, m[1] - b[1] * k)); }));
  r.points.tops.forEach((t, f) => { top = Math.max(top, Math.abs(t - head.tops[f] * k)); });
  // frame extents around the anchor (left, top, right, bottom), device against baked scaled; trimming pads 1 px
  const ext = (fr: number[], s: number) => [-fr[4] * s, -fr[5] * s, (fr[2] - fr[4]) * s, (fr[3] - fr[5]) * s];
  const cmp = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
  frame = Math.max(frame, cmp(ext(r.points.baseFrame, 1), ext(B.base!.frame as unknown as number[], k)));
  r.points.headFrames.forEach((fr, f) => { frame = Math.max(frame, cmp(ext(fr, 1), ext(head.frames[f] as unknown as number[], k))); });
  const hw = sec ? B.hardware[`gunner/${spec}+${sec}`] : null;
  if (hw && r.points.hwFrames) r.points.hwFrames.forEach((fr, f) => { frame = Math.max(frame, cmp(ext(fr, 1), ext(hw.frames[f] as unknown as number[], k))); });
  const barrels = r.points.muzzles[0].length === head.muzzles[0].length;
  return { muzzle: r2(muz), ground: r2(gr), top: r2(top), frame: r1(frame), barrels };
}

// ---------------------------------------------------------------- the run

async function main(): Promise<void> {
  mkdirSync(SCRATCH, { recursive: true });
  const needBrowser = ['boards', 'portraits', 'causes', 'detail', 'pictures'].some(want);
  if (needBrowser) await startServer();
  try {
    if (want('boards') || want('portraits') || want('causes')) {
      // two browsers at once: board sets in one, portraits and causes in the other
      const A = async () => {
        if (!want('boards')) return;
        const { b, p } = await openPage();
        try {
          for (const [size, q, cs] of BOARD_PLAN) for (const c of cs) await boardOne(p, c, size, q, q);
        } finally { await b.close(); }
      };
      const Bq = async () => {
        if (!want('portraits') && !want('causes')) return;
        const { b, p } = await openPage();
        try {
          if (want('causes')) for (const c of CAUSE_COMBOS) for (const v of VARIANTS) if (c === CAUSE_COMBOS[0] || !v.firstOnly) await causeOne(p, c, v);
          if (want('portraits')) for (const [q, cs, size] of PORTRAIT_PLAN) for (const c of cs) await portraitOne(p, c, q, q, size);
        } finally { await b.close(); }
      };
      await Promise.all([A(), Bq()]);
    }
    if (want('detail')) {
      const b = await chromium.launch({ args: GL_ARGS });
      try {
        const p = await b.newPage();
        await p.goto(URL0 + 'detail.html');
        await p.waitForFunction('window.detailReady === true', null, { timeout: 180000 });
        for (const [combo, f] of DETAIL_CASES) {
          await cached(`detail/${combo}.${f}`, () => p.evaluate(({ combo, f, V, t }) => (window as unknown as { DETAIL: { run(...a: unknown[]): Promise<DetailResult> } }).DETAIL.run(combo, f, t, 0, V), { combo, f, V: DETAIL_VARIANTS, t: PHONE.tilePx }));
          console.log('  detail', combo, f);
        }
      } finally { await b.close(); }
    }
    if (want('pictures')) {
      const { b, p } = await openPage();
      try { await pictures(p, LOOK_TEXT.pictures as PicSpec[]); } finally { await b.close(); }
    }
  } finally { stopServer(); }
  if (want('write')) writeLook();
}

// ---------------------------------------------------------------- look.json

function writeLook(): void {
  const boards: BoardResult[] = [];
  for (const size of SIZES) for (const q of QUALITIES) for (const c of COMBOS) { const r = readCached<BoardResult>(`board/${c}@${size.ppt}.${q}`); if (r) boards.push(r); }
  const portraits: PortraitResult[] = [];
  for (const size of [PORTRAIT_SIZE, PORTRAIT_GAME]) for (const q of QUALITIES) for (const c of COMBOS) { const r = readCached<PortraitResult>(`portrait/${c}@${size}.${q}`); if (r) portraits.push(r); }
  const causes: CauseResult[] = [];
  for (const c of CAUSE_COMBOS) for (const v of VARIANTS) {
    const ppt = v.ppt === 0 ? PHONE.ppt * 2 : v.ppt ?? PHONE.ppt;
    const r = readCached<CauseResult>(`cause/${c}.${v.tag}@${ppt}`); if (r) causes.push(r);
  }
  const webps = CAUSE_COMBOS.map((c) => readCached<WebpResult>(`webp/${c}`)).filter((x): x is WebpResult => !!x);

  // the board numbers per combination, size and quality
  const rows = boards.map((r) => ({ combo: r.combo.replace('gunner/', ''), ppt: r.ppt, tilePx: r.tilePx, quality: r.quality, ...summarise(r.facings) }));
  // per quality and size, averaged over the 28 combinations
  const bySetting = SIZES.flatMap((s) => QUALITIES.map((q) => {
    const rs = rows.filter((r) => r.ppt === s.ppt && r.quality === q);
    if (!rs.length) return null;
    return { size: s.name, tilePx: s.tilePx, ppt: s.ppt, quality: q, combinations: rs.length,
      mean: r2(avg(rs.map((r) => r.mean))), visible: r1(avg(rs.map((r) => r.visible))), inside: r2(avg(rs.map((r) => r.inside))),
      insideSigned: r2(avg(rs.map((r) => r.insideSigned))), outline: r2(avg(rs.map((r) => r.outline))), outlineShare: r1(avg(rs.map((r) => r.outlineShare))),
      area: r1(avg(rs.map((r) => r.area))), shadow: r2(avg(rs.map((r) => r.shadow))), shadowMass: r1(avg(rs.map((r) => r.shadowMass))),
      worst: Math.max(...rs.map((r) => r.worst)), largestShift: Math.max(...rs.map((r) => r.shift)) };
  }).filter((x) => !!x));
  // muzzle check per head (all sizes and qualities)
  const pts = boards.map((r) => ({ r, c: pointCheck(r) }));
  const muzzles = SPECS.map((s) => {
    const mine = pts.filter((x) => x.r.combo.split('/')[1].split('+')[0] === s);
    return { head: s, sets: mine.length, muzzlePx: Math.max(0, ...mine.map((x) => x.c.muzzle)), groundPx: Math.max(0, ...mine.map((x) => x.c.ground)),
      topPx: Math.max(0, ...mine.map((x) => x.c.top)), framePx: Math.max(0, ...mine.filter((x) => x.r.quality !== 'fast').map((x) => x.c.frame)), barrelsAgree: mine.every((x) => x.c.barrels) };
  });
  const worstMuzzle = Math.max(0, ...muzzles.map((m) => m.muzzlePx), ...muzzles.map((m) => m.groundPx));
  const shifts = rows.filter((r) => r.shiftedFacings > 0);

  const causeRows = VARIANTS.map((v) => {
    const rs = causes.filter((c) => c.tag === v.tag);
    if (!rs.length) return null;
    const sb = rs.map((r) => summarise(r.vsBaked)), sr = rs.flatMap((r) => (r.vsRef ? [summarise(r.vsRef)] : []));
    return { tag: v.tag, what: v.what, ppt: rs[0].ppt, combinations: rs.length,
      vsBaked: { mean: r2(avg(sb.map((s) => s.mean))), visible: r1(avg(sb.map((s) => s.visible))), inside: r2(avg(sb.map((s) => s.inside))),
        insideSigned: r2(avg(sb.map((s) => s.insideSigned))), outline: r2(avg(sb.map((s) => s.outline))), area: r1(avg(sb.map((s) => s.area))),
        shadow: r2(avg(sb.map((s) => s.shadow))), shadowMass: r1(avg(sb.map((s) => s.shadowMass))) },
      changesFromBakeQuality: sr.length ? { mean: r2(avg(sr.map((s) => s.mean))), visible: r1(avg(sr.map((s) => s.visible))),
        inside: r2(avg(sr.map((s) => s.inside))), insideSigned: r2(avg(sr.map((s) => s.insideSigned))), outline: r2(avg(sr.map((s) => s.outline))),
        shadow: r2(avg(sr.map((s) => s.shadow))) } : null,
      renderSteps: Math.round(avg(rs.map((r) => r.steps))) };
  }).filter((x) => !!x);
  const sumW = (k: keyof WebpResult) => { const s = webps.map((w) => summarise(w[k] as FacingMetrics[])); return { mean: r2(avg(s.map((x) => x.mean))), visible: r1(avg(s.map((x) => x.visible))), worst: Math.max(0, ...s.map((x) => x.worst)), outline: r2(avg(s.map((x) => x.outline))) }; };
  const webp = webps.length ? {
    combinations: webps.map((w) => w.combo.replace('gunner/', '')),
    pngAgainstWebpAtPhoneSize: sumW('pngVsWebp'),
    webpAgainstBakedAtPhoneSize: sumW('webpVsBaked'),
    deviceAgainstBakedAt312: sumW('at312'),
    deviceWebpAgainstBakedAt312: sumW('at312Webp'),
  } : null;

  const portraitRows = portraits.map((r) => ({ combo: r.combo.replace('gunner/', ''), quality: r.quality, size: r.size,
    mean: r2(avg(r.mean)), worst: Math.max(...r.worst), visible: pc(r.visible), inside: r2(avg(r.inside.mean)), insideSigned: r2(avg(r.inside.signed)),
    outline: r2(r.outline.meanA), outlineShare: pc(r.outline.share) }));
  const portraitBy = [PORTRAIT_SIZE, PORTRAIT_GAME].flatMap((size) => QUALITIES.map((q) => { const rs = portraitRows.filter((r) => r.quality === q && r.size === size); return rs.length ? { size, quality: q, combinations: rs.length,
    mean: r2(avg(rs.map((r) => r.mean))), visible: r1(avg(rs.map((r) => r.visible))), inside: r2(avg(rs.map((r) => r.inside))),
    insideSigned: r2(avg(rs.map((r) => r.insideSigned))), outline: r2(avg(rs.map((r) => r.outline))) } : null; })).filter((x) => !!x);

  const pics = existsSync(OUT_PICS) ? readdirSync(OUT_PICS).filter((f) => f.endsWith('.webp')) : [];
  const picBytes = pics.reduce((s, f) => s + statSync(join(OUT_PICS, f)).size, 0);
  const head = readFileSync(join(ROOT, '.git/HEAD'), 'utf8').trim();
  let commit = head;
  if (head.startsWith('ref: ')) {
    const ref = head.slice(5), loose = join(ROOT, '.git', ref);
    commit = existsSync(loose) ? readFileSync(loose, 'utf8').trim() : (readFileSync(join(ROOT, '.git/packed-refs'), 'utf8').split('\n').find((l) => l.endsWith(' ' + ref))?.split(' ')[0] ?? 'unknown');
  }
  // the numbers line of each difference, made from the data (levels of 255; "visible": share of the tower's pixels
  // differing by more than VISIBLE)
  const S = (size: string, q: string) => bySetting.find((b) => b.size === size && b.quality === q);
  const line = (b: ReturnType<typeof S>, name: string) => b
    ? `${name}: mean ${b.mean}, visible ${b.visible} %, inside ${b.insideSigned >= 0 ? '+' : ''}${b.insideSigned} levels, outline ${b.outline} (${b.combinations} combinations)`
    : `${name}: not measured`;
  const C = (tag: string) => causeRows.find((c) => c.tag === tag);
  const cl = (tag: string, name: string) => { const c = C(tag); return c ? `${name}: ${c.vsBaked.mean} mean, ${c.vsBaked.visible} % visible against baked` : `${name}: not measured`; };
  const P = (size: number, q: string) => portraitBy.find((b) => b.size === size && b.quality === q);
  const pl = (size: number, q: string) => { const b = P(size, q); return b ? `${size} px ${q}: mean ${b.mean}, visible ${b.visible} %, inside +${b.insideSigned} (${b.combinations})` : `${size} px ${q}: not measured`; };
  const numbersFor: Record<string, string> = {
    '@FAST@': [line(S('phone', 'fast'), 'fast'), line(S('phone', 'phone'), 'phone')].join('; ') + '. At the phone\'s tile, against baked.',
    '@EDGES@': [line(S('phone', 'phone'), 'phone'), line(S('phone', 'bake'), 'bake'), cl('nodetail', 'bake without detail pass'), cl('x2', 'bake at 192 px a tile'), cl('at312', 'bake at 312 px a tile')].join('; ') + '.',
    '@WEBP@': webp ? `Device 312 px set as PNG against the same encoded as WebP, at the phone's tile: mean ${webp.pngAgainstWebpAtPhoneSize.mean}, visible ${webp.pngAgainstWebpAtPhoneSize.visible} %; the WebP against the baked file: mean ${webp.webpAgainstBakedAtPhoneSize.mean}, visible ${webp.webpAgainstBakedAtPhoneSize.visible} % (${webp.combinations.length} combinations, 16 facings).` : 'not measured',
    '@PORTRAIT@': [pl(PORTRAIT_SIZE, 'phone'), pl(PORTRAIT_SIZE, 'bake'), pl(PORTRAIT_SIZE, 'fast'), pl(PORTRAIT_GAME, 'phone')].join('; ') + '. The baked 1536 px portrait drawn down to the same size.',
    '@SAME@': `Covered area: ${S('phone', 'phone')?.area ?? '?'} % (phone), ${S('phone', 'fast')?.area ?? '?'} % (fast); ground shadow ${S('phone', 'phone')?.shadowMass ?? '?'} % darker in total; largest shift ${Math.max(0, ...bySetting.map((b) => b.largestShift))} px in ${shifts.length} of ${rows.length} sets; muzzles and grounds within ${r2(worstMuzzle)} px.`,
    '@PHONE@': [cl('ref', 'bake'), cl('lights0', 'bake with 20 light passes'), cl('shadow512', 'bake with 512 shadow maps'), cl('norim', 'bake without rim')].join('; ') + `. Phone against bake on all 28: ${S('phone', 'phone')?.visible ?? '?'} % against ${S('phone', 'bake')?.visible ?? '?'} % visible.`,
    '@SIZES@': SIZES.flatMap((s) => QUALITIES.map((q) => line(S(s.name, q), `${s.tilePx} px tile ${q}`))).join('; ') + '.',
  };
  const differences = LOOK_TEXT.differences.map((d) => ({ ...d, numbers: numbersFor[d.numbers] ?? d.numbers }));

  const out = {
    title: 'Where the look differs, and what would be given up',
    made: new Date().toISOString(),
    commit,
    summary: LOOK_TEXT.summary,
    differences,
    onThePhone: LOOK_TEXT.onThePhone,
    givenUp: LOOK_TEXT.givenUp,
    muzzleCheck: {
      verdict: worstMuzzle <= 0.5
        ? `Muzzle and ground points agree with the baked ones scaled to the same pixels a tile: at most ${r2(worstMuzzle)} device px apart over ${boards.length} sets (limit 0.5 px). Shots start where they did.`
        : `FAULT: muzzle or ground points are up to ${r2(worstMuzzle)} device px from the baked ones (limit 0.5 px).`,
      perHead: muzzles,
      how: 'Each device set\'s muzzle and ground points (px at its own pixels a tile) against the baked points times ppt / 312, every facing and barrel; tops (the height of the picture\'s top above the anchor, rounded to whole px, glow included) the same. framePx: the largest difference of a frame\'s box around the anchor (qualities bake and phone): the box is trimmed where alpha falls below 3 of 255, so faint pixels of a cast shadow decide it; it does not move the picture (see shift) and is not a look difference. With quality fast the boxes are smaller because the cast shadows on the lower layers are missing.',
    },
    howCompared: {
      drawing: 'Baked and device-made tower drawn exactly as the game\'s board draws them (drawTowerShadow, then drawTower of src/rpg/art.ts: base, head, hardware, the one shadow, same anchor) on the board\'s dark ground #16202C, into equal canvases, at the tile size a phone draws; baked pictures reduced from 312 px a tile, device pictures from the size they were made at.',
      sizes: SIZES.map((s) => ({ size: s.name, tile: `${s.css} CSS px at device scale ${s.dpr}`, tilePx: s.tilePx, ppt: s.ppt })),
      qualities: Object.fromEntries(QUALITIES.map((q) => [q, LIVE_QUALITY[q]])),
      portraits: `Portrait layers drawn on the same ground at ${PORTRAIT_SIZE} px (RENDER's default) and at ${PORTRAIT_GAME} px (what the game asks for on a phone at device scale 3): the device's own portrait of that size against the baked 1536 px portrait drawn down with the high quality filter.`,
      numbers: `Differences in levels of 255 per colour channel over the pixels either picture draws (shadow included); "visible": share of those pixels where a channel differs by more than ${VISIBLE}; "inside": only pixels both pictures cover fully (alpha 0.95 and more), signed: positive = the device picture is brighter; "outline": mean alpha difference where either picture is partly transparent, and the share of those where it differs by more than ${OUTLINE}; "area": how much more (positive) or less the device tower covers, %; "shadow": mean alpha difference of the ground shadow, "shadowMass": how much darker (positive) the device shadow is in total, %; "shift": the largest offset (px) of the device picture that matches the baked outline better than none, searched to 1/8 px, and the facings with one.`,
      machine: 'Rendered in headless Chromium with software WebGL (SwiftShader), the same kind the bake runs on. No times are given: times here say nothing about a phone.',
      renderer: `RENDER's renderer version ${LIVE_RENDER_VERSION}, src/rpg/live/render.`,
    },
    numbers: {
      bySetting,
      causes: causeRows,
      causeCombinations: CAUSE_COMBOS.map((c) => c.replace('gunner/', '')),
      webp,
      detailStrength: DETAIL_CASES.map(([c, f]) => { const r = readCached<DetailResult>(`detail/${c}.${f}`); return r ? { combo: c.replace('gunner/', ''), facing: f,
        against312: Object.fromEntries(Object.entries(r).map(([k, v]) => [k, { mean: r2(v.mean), signedInside: r2(v.signed), visible: pc(v.visible) }])) } : null; }).filter((x) => !!x),
      detailStrengthHow: 'Whole tower in one render (no layers), quality as the bake, at 96 px a tile with the kit\'s detail strength d1, d0.6, d0.35, d0, and at 192 px with strength 1 (x2), each against the same render at 312 px a tile, all drawn at the phone\'s tile. Not one of RENDER\'s options: made with the kit\'s own functions to show what a scaled strength would do.',
      portraits: portraitBy,
      shiftedSets: shifts.length,
    },
    perCombination: rows,
    perPortrait: portraitRows,
    pictureBytes: picBytes,
  };
  writeFileSync(OUT_JSON, JSON.stringify(out, null, 1) + '\n');
  console.log(`wrote ${OUT_JSON}: ${rows.length} board comparisons, ${portraitRows.length} portraits, ${causeRows.length} causes, ${pics.length} pictures (${picBytes} bytes)`);
  console.log('muzzles', JSON.stringify(muzzles));
  console.log('by setting', JSON.stringify(bySetting, null, 0));
  console.log('causes', JSON.stringify(causeRows, null, 0));
  console.log('webp', JSON.stringify(webp));
  console.log('portraits', JSON.stringify(portraitBy));
}

// ---------------------------------------------------------------- the page (written to PAGE_DIR/main.ts)

/** The detail pass experiment (written to PAGE_DIR/detail.ts): whole towers in one render, the kit's detail strength
 *  varied, against the same tower at 312 px a tile drawn down. */
const PAGE_DETAIL = String.raw`// Experiment: the kit's detail pass strength at small pixels a tile. Whole tower in one render (no layers), as
// renderer.frame() does, at one facing; compared with the same render at 312 px a tile drawn down.
import { renderTower, trimColor, yawForFacing } from '@ROOT@/src/rpg/live/render/artlib.ts';
import { assembleTower, windowFor, preloadModules } from '@ROOT@/src/rpg/live/render/models.ts';
import { rimLook } from '@ROOT@/src/rpg/live/render/engine.ts';
import { loadLiveRenderer } from '@ROOT@/src/rpg/live/render/index.ts';

const GROUND = '#16202C';
async function run(id: string, facing: number, tilePx: number, ppt: number, variants: { tag: string; ppt: number; detail: number; ss: number }[]) {
  await loadLiveRenderer({ thread: 'main' });   // makes the kit's WebGL renderer (initRenderer) as the renderer does
  const [weapon, rest] = id.split('/'); const [spec, sec] = rest.split('+');
  const c = { weapon, spec, secondary: sec ?? null };
  await preloadModules(c);
  const t = await assembleTower(c);
  t.turn.rotation.y = yawForFacing(facing, 16);
  t.root.updateMatrixWorld(true);
  const pics: Record<string, ImageData> = {};
  for (const v of variants) {
    const win = windowFor(t.root, null, v.ppt, 1, 0.1);
    const s = renderTower(t.root, win, v.ppt, { quality: 1, ss: v.ss, shadowSize: 1024, detail: v.detail }, null, rimLook(v.ppt));
    const p = trimColor(s);
    const src = document.createElement('canvas'); src.width = p.w; src.height = p.h;
    src.getContext('2d')!.putImageData(new ImageData(p.data as Uint8ClampedArray<ArrayBuffer>, p.w, p.h), 0, 0);
    const W = Math.ceil(tilePx * 2.6), H = Math.ceil(tilePx * 2.4), gx = Math.round(W / 2), gy = Math.round(H * 0.66);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d', { willReadFrequently: true })!;
    x.fillStyle = GROUND; x.fillRect(0, 0, W, H);
    const k = tilePx / v.ppt;
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, p.w, p.h, gx - p.ax * k, gy - p.ay * k, p.w * k, p.h * k);
    pics[v.tag] = x.getImageData(0, 0, W, H);
  }
  const ref = pics[variants[0].tag];
  const out: Record<string, { mean: number; signed: number; visible: number }> = {};
  for (const v of variants.slice(1)) {
    const D = pics[v.tag]; let n = 0, sum = 0, sg = 0, vis = 0;
    for (let i = 0; i < ref.data.length; i += 4) {
      const touched = Math.abs(ref.data[i] - 0x16) + Math.abs(ref.data[i + 1] - 0x20) + Math.abs(ref.data[i + 2] - 0x2c) > 2;
      if (!touched) continue;
      n++; let big = false;
      for (let ch = 0; ch < 3; ch++) { const d = D.data[i + ch] - ref.data[i + ch]; sum += Math.abs(d); sg += d; if (Math.abs(d) > 10) big = true; }
      if (big) vis++;
    }
    out[v.tag] = { mean: sum / n / 3, signed: sg / n / 3, visible: vis / n };
  }
  void ppt;
  return out;
}
(window as unknown as { DETAIL: unknown }).DETAIL = { run };
(window as unknown as { detailReady: boolean }).detailReady = true;
`;

const PAGE_MAIN = String.raw`// LOOK's scratch page: renders device-made sets and compares them with the baked pictures, as the board draws them.
// Driven by @ROOT@/scripts/live-look.ts through window.LOOK.
import { loadLiveRenderer, liveQuality, type LiveBoardSet, type LiveCombo, type LivePortraitSet, type LiveQuality, type LiveRenderer } from '@ROOT@/src/rpg/live/render/index.ts';
import { towerBoardArtBaked, drawTower, drawTowerShadow, RPG_ART, type TowerBoardArt } from '@ROOT@/src/rpg/art.ts';
import type { WeaponId } from '@ROOT@/src/rpg/contract.ts';

const GROUND = '#16202C';
const log = document.getElementById('log')!;
const say = (s: string) => { log.textContent += s + '\n'; };

let R: LiveRenderer | null = null;
const boards = new Map<string, { combo: LiveCombo; art: TowerBoardArt; images: Record<string, CanvasImageSource>; set?: LiveBoardSet }>();
const portraits = new Map<string, { size: number; layers: CanvasImageSource[]; srcSize: number }>();
const imgCache = new Map<string, Promise<HTMLImageElement>>();
const loadImg = (u: string): Promise<HTMLImageElement> => {
  if (!imgCache.has(u)) imgCache.set(u, new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('image ' + u)); i.src = (u.startsWith('/') ? '' : '/') + u; }));
  return imgCache.get(u)!;
};
function parseCombo(id: string): LiveCombo {
  const [weapon, rest] = id.split('/'); const [spec, sec] = rest.split('+');
  return { weapon, spec, secondary: sec ?? null };
}

async function init(): Promise<string> {
  R = await loadLiveRenderer({ thread: 'main' });
  R.onLost((w) => say('LOST ' + w));
  return R.thread;
}

async function baked(id: string): Promise<string> {
  const key = 'baked:' + id;
  if (boards.has(key)) return key;
  const c = parseCombo(id);
  const art = towerBoardArtBaked(c.weapon as WeaponId, c.spec, c.secondary as WeaponId | null)!;
  const images: Record<string, CanvasImageSource> = {};
  for (const u of art.images) images[u] = await loadImg(u);
  boards.set(key, { combo: c, art, images });
  return key;
}

/** Renders a device set and keeps it under key. Returns its points (in its own px). */
async function board(key: string, id: string, ppt: number, quality: Partial<LiveQuality> | string) {
  const c = parseCombo(id);
  const q = typeof quality === 'string' ? liveQuality(quality as 'bake') : liveQuality(quality);
  const set = await R!.board(c, { ppt, facings: 16, quality: q, pace: 'now', budgetMs: 1000 }).done;
  const d = set.data;
  const art: TowerBoardArt = { ppt: d.ppt, shadowScale: 2, base: d.base, head: d.head, hardware: d.hardware, images: [], bytes: 0 };
  boards.set(key, { combo: c, art, images: set.images, set });
  R!.free();
  return { key, ppt, quality: q, steps: d.ms.steps };
}

function points(key: string) {
  const b = boards.get(key)!;
  const a = b.art;
  return { ppt: a.ppt, muzzles: a.head.muzzles, grounds: a.head.grounds, tops: a.head.tops, top: a.head.top, baseTop: a.base.top, hwTop: a.hardware?.top ?? null,
    baseFrame: a.base.frame, headFrames: a.head.frames, hwFrames: a.hardware?.frames ?? null, shadowFrames: (a.hardware ?? a.head).shadows };
}

/** The atlases of a device set as PNG data URLs (for encoding elsewhere). */
function atlases(key: string): Record<string, string> {
  const b = boards.get(key)!;
  const out: Record<string, string> = {};
  for (const p of b.set!.pictures) { const c = p.image as HTMLCanvasElement; out[p.name] = c.toDataURL('image/png'); }
  return out;
}
/** Replaces a device set's pictures by images at these URLs (the same pictures encoded otherwise). */
async function swap(key: string, newKey: string, urls: Record<string, string>) {
  const b = boards.get(key)!;
  const images: Record<string, CanvasImageSource> = { ...b.images };
  for (const [n, u] of Object.entries(urls)) { imgCache.delete(u); images[n] = await loadImg(u); }
  boards.set(newKey, { ...b, images });
  return newKey;
}
function has(key: string) { return boards.has(key); }
function hasPortrait(key: string) { return portraits.has(key); }
function drop(prefix: string) { for (const k of [...boards.keys()]) if (k.startsWith(prefix)) boards.delete(k); }

// ---------------------------------------------------------------- drawing as the board does

type Mode = 'full' | 'alpha' | 'shadow';
function canvasFor(tilePx: number) {
  const W = Math.ceil(tilePx * 2.6), H = Math.ceil(tilePx * 2.4);
  return { W, H, gx: Math.round(W / 2), gy: Math.round(H * 0.66) };
}
function draw(key: string, tilePx: number, f: number, mode: Mode, dx = 0, dy = 0): ImageData {
  const b = boards.get(key)!;
  const { W, H, gx, gy } = canvasFor(tilePx);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  if (mode === 'full') { x.fillStyle = GROUND; x.fillRect(0, 0, W, H); }
  if (mode !== 'alpha') drawTowerShadow(x, b.art, b.images, gx + dx, gy + dy, tilePx, f);
  if (mode !== 'shadow') drawTower(x, b.art, b.images, gx + dx, gy + dy, tilePx, f);
  return x.getImageData(0, 0, W, H);
}

// ---------------------------------------------------------------- comparing

const VIS = 10;      // a pixel differs visibly when one channel differs by more than 10 of 255
const OUT = 0.1;     // the outline differs where alpha differs by more than 0.1
interface Metrics {
  px: number;                   // pixels compared (where either picture draws anything, shadow included)
  mean: [number, number, number]; worst: [number, number, number];
  visible: number;              // share of px with a channel difference over VIS
  inside: { px: number; mean: [number, number, number]; signed: [number, number, number]; visible: number };
  outline: { px: number; meanA: number; worstA: number; share: number; areaB: number; areaD: number };
  shadow: { meanA: number; worstA: number; sumB: number; sumD: number };
  shift: [number, number];      // best sub-pixel offset of the device picture (alpha), px
  meanShifted: [number, number, number]; visibleShifted: number;
}
function colourStats(B: ImageData, D: ImageData, region: (i: number) => boolean) {
  const n = B.width * B.height; let px = 0, vis = 0;
  const mean: [number, number, number] = [0, 0, 0], worst: [number, number, number] = [0, 0, 0], signed: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    if (!region(i)) continue;
    px++; let big = false;
    for (let ch = 0; ch < 3; ch++) {
      const s = D.data[i * 4 + ch] - B.data[i * 4 + ch], a = Math.abs(s);
      mean[ch] += a; signed[ch] += s; if (a > worst[ch]) worst[ch] = a; if (a > VIS) big = true;
    }
    if (big) vis++;
  }
  const k = px ? 1 / px : 0;
  return { px, mean: mean.map((v) => v * k) as [number, number, number], worst, signed: signed.map((v) => v * k) as [number, number, number], visible: vis * k };
}
function compareBoard(keyB: string, keyD: string, tilePx: number, f: number): Metrics {
  const Bf = draw(keyB, tilePx, f, 'full'), Df = draw(keyD, tilePx, f, 'full');
  const Ba = draw(keyB, tilePx, f, 'alpha'), Da = draw(keyD, tilePx, f, 'alpha');
  const Bs = draw(keyB, tilePx, f, 'shadow'), Ds = draw(keyD, tilePx, f, 'shadow');
  const n = Bf.width * Bf.height;
  const gr = [0x16, 0x20, 0x2c];
  const touched = (I: ImageData, i: number) => Math.abs(I.data[i * 4] - gr[0]) + Math.abs(I.data[i * 4 + 1] - gr[1]) + Math.abs(I.data[i * 4 + 2] - gr[2]) > 2;
  const all = colourStats(Bf, Df, (i) => touched(Bf, i) || touched(Df, i));
  const inside = colourStats(Bf, Df, (i) => Ba.data[i * 4 + 3] >= 242 && Da.data[i * 4 + 3] >= 242);
  let opx = 0, osum = 0, oworst = 0, oshare = 0, areaB = 0, areaD = 0;
  for (let i = 0; i < n; i++) {
    const a = Ba.data[i * 4 + 3], b = Da.data[i * 4 + 3];
    areaB += a / 255; areaD += b / 255;
    if (a === 0 && b === 0) continue;
    if (a >= 242 && b >= 242) continue;          // inside both: not outline
    opx++; const d = Math.abs(a - b) / 255; osum += d; if (d > oworst) oworst = d; if (d > OUT) oshare++;
  }
  let ssum = 0, sworst = 0, spx = 0, sB = 0, sD = 0;
  for (let i = 0; i < n; i++) {
    const a = Bs.data[i * 4 + 3], b = Ds.data[i * 4 + 3];
    if (a === 0 && b === 0) continue;
    spx++; const d = Math.abs(a - b) / 255; ssum += d; if (d > sworst) sworst = d; sB += a / 255; sD += b / 255;
  }
  // the shift of the whole picture: the offset of the device picture that best matches the baked outline
  const err = (dx: number, dy: number) => {
    const A = draw(keyD, tilePx, f, 'alpha', dx, dy); let s = 0;
    for (let i = 0; i < n; i++) s += Math.abs(A.data[i * 4 + 3] - Ba.data[i * 4 + 3]);
    return s;
  };
  let best: [number, number] = [0, 0], be = err(0, 0);
  for (const step of [0.5, 0.25, 0.125]) {
    const [cx, cy] = best;
    for (const ox of [-1, 0, 1]) for (const oy of [-1, 0, 1]) {
      if (!ox && !oy) continue;
      const dx = cx + ox * step, dy = cy + oy * step;
      if (Math.abs(dx) > 1.5 || Math.abs(dy) > 1.5) continue;
      const e = err(dx, dy); if (e < be) { be = e; best = [dx, dy]; }
    }
  }
  let sh = all;
  if (best[0] || best[1]) { const Dsf = draw(keyD, tilePx, f, 'full', best[0], best[1]); sh = colourStats(Bf, Dsf, (i) => touched(Bf, i) || touched(Dsf, i)); }
  return {
    px: all.px, mean: all.mean, worst: all.worst, visible: all.visible,
    inside: { px: inside.px, mean: inside.mean, signed: inside.signed, visible: inside.visible },
    outline: { px: opx, meanA: opx ? osum / opx : 0, worstA: oworst, share: opx ? oshare / opx : 0, areaB, areaD },
    shadow: { meanA: spx ? ssum / spx : 0, worstA: sworst, sumB: sB, sumD: sD },
    shift: best, meanShifted: sh.mean, visibleShifted: sh.visible,
  };
}
function compareAll(keyB: string, keyD: string, tilePx: number, facings: number[]) {
  return facings.map((f) => ({ f, ...compareBoard(keyB, keyD, tilePx, f) }));
}

// ---------------------------------------------------------------- pictures

function bbox(...I: ImageData[]) {
  const W = I[0].width, H = I[0].height; let x0 = W, y0 = H, x1 = -1, y1 = -1;
  const gr = [0x16, 0x20, 0x2c];
  for (const im of I) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4;
    if (Math.abs(im.data[o] - gr[0]) + Math.abs(im.data[o + 1] - gr[1]) + Math.abs(im.data[o + 2] - gr[2]) > 2) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  const m = 2;
  return { x: Math.max(0, x0 - m), y: Math.max(0, y0 - m), w: Math.min(W, x1 + m + 1) - Math.max(0, x0 - m), h: Math.min(H, y1 + m + 1) - Math.max(0, y0 - m) };
}
function diffImage(B: ImageData, D: ImageData, amp: number): ImageData {
  const o = new ImageData(B.width, B.height);
  for (let i = 0; i < B.data.length; i += 4) {
    for (let ch = 0; ch < 3; ch++) o.data[i + ch] = Math.min(255, Math.abs(D.data[i + ch] - B.data[i + ch]) * amp);
    o.data[i + 3] = 255;
  }
  return o;
}
/** Side-by-side strip: baked, device, difference (amplified), at scale z (nearest neighbour), with labels. */
function strip(images: ImageData[], labels: string[], z: number, title: string): string {
  const bb = bbox(images[0], images[1]);
  const w = bb.w * z, h = bb.h * z, gap = 4, lab = 16, top = title ? 16 : 0;
  const c = document.createElement('canvas'); c.width = images.length * w + (images.length - 1) * gap; c.height = h + lab + top;
  const x = c.getContext('2d')!;
  x.fillStyle = '#0b1018'; x.fillRect(0, 0, c.width, c.height);
  x.font = '11px sans-serif'; x.fillStyle = '#d8e2ec'; x.textBaseline = 'top';
  if (title) x.fillText(title, 3, 2);
  images.forEach((im, k) => {
    const t = document.createElement('canvas'); t.width = im.width; t.height = im.height; t.getContext('2d')!.putImageData(im, 0, 0);
    x.imageSmoothingEnabled = false;
    x.drawImage(t, bb.x, bb.y, bb.w, bb.h, k * (w + gap), top, w, h);
    x.fillStyle = '#d8e2ec'; x.fillText(labels[k], k * (w + gap) + 3, top + h + 2);
  });
  return c.toDataURL('image/png');
}
function boardStrip(keyB: string, keyD: string, tilePx: number, f: number, amp: number, z: number, title: string, labels?: string[]): string {
  const Bf = draw(keyB, tilePx, f, 'full'), Df = draw(keyD, tilePx, f, 'full');
  return strip([Bf, Df, diffImage(Bf, Df, amp)], labels ?? ['baked', 'device', 'difference x' + amp], z, title);
}

// ---------------------------------------------------------------- portraits

async function bakedPortrait(id: string, size: number) {
  const key = 'baked:' + id + '@' + size;
  const c = parseCombo(id);
  const P = RPG_ART.portrait;
  const names = [P.base!.image, P.layers[c.weapon + '/' + c.spec].image];
  if (c.secondary) names.push(P.layers[c.weapon + '/' + c.spec + '+' + c.secondary].image);
  const layers = await Promise.all(names.map(loadImg));
  portraits.set(key, { size, layers, srcSize: P.size });
  return key;
}
async function devicePortrait(key: string, id: string, size: number, quality: Partial<LiveQuality> | string) {
  const q = typeof quality === 'string' ? liveQuality(quality as 'bake') : liveQuality(quality);
  const s: LivePortraitSet = await R!.portrait(parseCombo(id), { size, quality: q, pace: 'now', budgetMs: 1000 }).done;
  portraits.set(key, { size, layers: s.pictures.map((p) => p.image), srcSize: size });
  R!.free();
  return { key, box: s.data.box };
}
function drawPortrait(key: string, size: number, mode: 'full' | 'alpha'): ImageData {
  const p = portraits.get(key)!;
  const c = document.createElement('canvas'); c.width = size; c.height = size;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  if (mode === 'full') { x.fillStyle = GROUND; x.fillRect(0, 0, size, size); }
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  for (const l of p.layers) x.drawImage(l, 0, 0, p.srcSize, p.srcSize, 0, 0, size, size);
  return x.getImageData(0, 0, size, size);
}
function comparePortrait(keyB: string, keyD: string, size: number) {
  const Bf = drawPortrait(keyB, size, 'full'), Df = drawPortrait(keyD, size, 'full');
  const Ba = drawPortrait(keyB, size, 'alpha'), Da = drawPortrait(keyD, size, 'alpha');
  const gr = [0x16, 0x20, 0x2c];
  const touched = (I: ImageData, i: number) => Math.abs(I.data[i * 4] - gr[0]) + Math.abs(I.data[i * 4 + 1] - gr[1]) + Math.abs(I.data[i * 4 + 2] - gr[2]) > 2;
  const all = colourStats(Bf, Df, (i) => touched(Bf, i) || touched(Df, i));
  const inside = colourStats(Bf, Df, (i) => Ba.data[i * 4 + 3] >= 242 && Da.data[i * 4 + 3] >= 242);
  let opx = 0, osum = 0, oshare = 0;
  for (let i = 0; i < size * size; i++) { const a = Ba.data[i * 4 + 3], b = Da.data[i * 4 + 3]; if ((a === 0 && b === 0) || (a >= 242 && b >= 242)) continue; opx++; const d = Math.abs(a - b) / 255; osum += d; if (d > OUT) oshare++; }
  return { px: all.px, mean: all.mean, worst: all.worst, visible: all.visible, inside: { mean: inside.mean, signed: inside.signed, visible: inside.visible }, outline: { meanA: opx ? osum / opx : 0, share: opx ? oshare / opx : 0 } };
}
function portraitStrip(keyB: string, keyD: string, size: number, amp: number, title: string, crop?: { x: number; y: number; w: number; h: number }, z = 1): string {
  let Bf = drawPortrait(keyB, size, 'full'), Df = drawPortrait(keyD, size, 'full');
  if (crop) {
    const cut = (I: ImageData) => { const c = document.createElement('canvas'); c.width = I.width; c.height = I.height; const x = c.getContext('2d')!; x.putImageData(I, 0, 0); return x.getImageData(crop.x, crop.y, crop.w, crop.h); };
    Bf = cut(Bf); Df = cut(Df);
  }
  return strip([Bf, Df, diffImage(Bf, Df, amp)], ['baked', 'device', 'difference x' + amp], z, title);
}

(window as unknown as { LOOK: unknown }).LOOK = { init, has, hasPortrait, baked, board, points, atlases, swap, drop, compareAll, boardStrip, bakedPortrait, devicePortrait, comparePortrait, portraitStrip, canvasFor };
(window as unknown as { lookReady: boolean }).lookReady = true;
say('ready');
`;

// ---------------------------------------------------------------- the findings in words (written after the numbers)

interface Difference { title: string; where: string; why: string; bringBack: string; cost: string; pictures: string[]; numbers: string }
const LOOK_TEXT: { summary: string; differences: Difference[]; onThePhone: string[]; givenUp: string[]; pictures: PicSpec[] } = {
  summary: 'At the phone\'s tile (31 CSS px at device scale 3, 96 px a tile made, drawn at 93) and the default quality "phone", a Gunner made on the device differs from the baked one by about 5 levels of 255 on average, and about one pixel in five of the tower differs by more than 10 levels. The outline, the ground shadow, the position and the muzzle points agree. What differs is fine detail: the light edges along the armour plates and the dark creases come out bolder, and the armour about 4 levels brighter, because the device draws the tower at the board\'s size instead of drawing it at 312 px a tile and reducing it. Quality "phone" and quality "bake" look the same on the board. Quality "fast" is clearly flatter: no glow on the light strips and no shadow of the head on the base. The muzzle points agree to 0.03 px. Nothing in the renderer is wrong.',
  differences: [
    {
      title: '1. Quality "fast": the lights lose their glow and the head no longer shades the base',
      where: 'Every tower at quality fast (meant for the "any angle" way): the orange, cyan and purple strips are thin and dull instead of glowing, the base is lighter where the head and the second weapon should shade it, and edges are slightly jagged. A third of the tower\'s pixels differ visibly from the baked picture.',
      why: 'Fast switches off three things at once. Each switched off alone from the bake\'s settings: no glow changes 20 % of the pixels visibly and makes the inside 8.6 levels darker; no layer shadows changes 7.6 % and makes it 7.5 levels lighter (the shadow the head casts on the base is gone); 1 sample a pixel instead of 2 x 2 changes 23 % (stair steps on every edge and fine part).',
      bringBack: 'Quality "phone" has all three. Of the three, the glow matters most for the look, then the samples, then the layer shadows.',
      cost: 'In RENDER\'s terms: the glow is one more render of the lit parts and a blur on the processor per facing; layer shadows are one more render per layer and facing (a head goes from 2 to 3 renders a facing, hardware from 3 to 4); 2 x 2 samples fill four times the pixels and make every processor pass four times the work.',
      pictures: ['look/fast-1x.webp', 'look/fast-4x.webp', 'look/plasma-fast-1x.webp'],
      numbers: '@FAST@',
    },
    {
      title: '2. Fine detail: edges and creases are bolder, the armour a little brighter',
      where: 'Every tower, every size, at quality phone and bake alike: the light bevel edges along the armour plates, the seams and the dark creases are wider and stronger, so the device-made tower reads a little crisper and harder than the baked one, and about 4 levels brighter inside its outline. About 18 % of the tower\'s pixels differ by more than 10 levels, nearly all of them on such edges. At 1x on a phone this is hard to see; enlarged it is clear.',
      why: 'The device draws the tower at the board\'s size (96 px a tile) instead of at 312 px a tile and then reducing it. The kit\'s detail pass marks edges and creases one render pixel wide, so at 96 px a tile they are more than three times as wide, measured on the tower, as in the bake; and fine parts are sampled more coarsely. Switched off one at a time: without the detail pass the brightening falls from +4.6 to +1.5 levels (but the edges the bake has are gone too, so it is no closer overall); rendering the bake\'s own settings at twice the pixels a tile (192) and drawing it down halves the difference (8.4 % of pixels instead of 18.5 %); at the bake\'s own 312 px a tile only 6 % remain, and most of those are the WebP encoding of the baked file (item 3). So the renderer itself reproduces the bake; the difference is the size it renders at.',
      bringBack: 'Two ways, which can be combined. (a) Scale the detail pass\'s strength with the size, as RENDER already does for the rim light: about 96 / 312 = 0.35 at the phone\'s size. Tried here on whole towers in one render: the visibly different pixels against the same tower rendered at 312 px fell from 29 % to 18 % (Heavy + Arc), from 31 % to 21 % (Precision + Beam) and from 34 % to 22 % (plain). It needs the strength passed through (the kit takes a strength from 0 to 2; LiveQuality only has on or off): a change in RENDER\'s renderer, nothing under art/. (b) Render at twice the pixels a tile and reduce before keeping.',
      cost: '(a) nothing: the same processor pass with a smaller number. (b) four times the pixels: every render and every processor pass of a set is about four times the work, and the render targets need four times the memory while a set is made; the kept pictures stay the same size if they are reduced before keeping. Rendering at the bake\'s 312 px a tile would be about ten times the pixels of 96.',
      pictures: ['look/edges-1x.webp', 'look/edges-4x.webp', 'look/detail-4x.webp', 'look/twice-4x.webp'],
      numbers: '@EDGES@',
    },
    {
      title: '3. The colour of the light strips is cleaner on the device (the baked files lose a little)',
      where: 'The orange, cyan and purple strips and their glow: in the baked pictures their colour bleeds a little into the dark armour beside them; the device keeps it where it belongs.',
      why: 'The baked pictures are WebP at quality 95, which stores colour at half the resolution; the device keeps its pictures without loss. The device\'s own 312 px set, before and after encoding it exactly as the bake does, differs visibly in 6 % of the pixels at the phone\'s size, mostly on the strips. After that encoding it differs from the baked file in only 0.8 % of the pixels: this is the part of item 2 that is not the size.',
      bringBack: 'Nothing to bring back: here the device picture is the truer one. Encoding the device pictures as WebP to match would cost processor time and make them worse.',
      cost: 'None.',
      pictures: ['look/webp-4x.webp'],
      numbers: '@WEBP@',
    },
    {
      title: '4. Portraits: the same fine detail difference, and fewer pixels',
      where: 'The tower page\'s picture. The device portrait shows the same bolder edges as on the board, less strongly: at 896 px, the size the game asks for on a phone at scale 3, 4 % of its pixels differ visibly from the baked portrait drawn down to 896; at RENDER\'s default of 512 px, 8 %. The baked portrait has 1536 px; where the frame is wider than the portrait\'s own pixels the device portrait is enlarged and looks softer.',
      why: 'Item 2 at portrait size (the detail pass is again one render pixel wide), and the portrait\'s size: 896 px is what the tower page\'s frame needs at scale 3, so at that size it is sharp enough; 512 px would be enlarged by about 1.75 on such a phone.',
      bringBack: 'Ask for the size the frame needs (the game already does: 896 px at scale 3). Scaling the detail strength (item 2a) applies here too.',
      cost: 'A portrait of 896 px is about three times the pixels of 512: three times the work and memory for that one picture, made once per combination.',
      pictures: ['look/portrait.webp'],
      numbers: '@PORTRAIT@',
    },
    {
      title: '5. What is the same: outline, shadow, position, muzzles',
      where: 'Everywhere.',
      why: 'The outline covers the same area to within 0.5 % (fast) and 0.1 % (phone, bake); the edge of the outline differs in its softness only (mean alpha difference 0.07 at quality phone). The ground shadow is drawn from the same model with the same light and is about 2 % darker in total on the device, which cannot be seen. The device picture sits where the baked one does: at a few facings (mostly 0, 6, 7, 8 and 12) the best match lies 1/8 px to the right (at most 0.18 px at quality phone and bake, 0.35 px at fast on the small tile), which is the render window being rounded to whole pixels at a different size; it is named here and not counted as a look difference. Muzzle and ground points agree to 0.03 px. The height of the picture\'s top above the anchor (tops, used to place things above a tower) differs by up to 4 px at the small tile and 1.5 px at the phone\'s, because it is rounded to whole pixels at each size and includes the glow.',
      bringBack: 'Nothing needed.',
      cost: 'None.',
      pictures: [],
      numbers: '@SAME@',
    },
    {
      title: '6. What quality "phone" saves without a visible change',
      where: 'Quality phone against quality bake: the light set and the shadow maps.',
      why: 'The smaller light set (20 light passes instead of the bake\'s 36) changes 0.3 % of the pixels by more than 10 levels; shadow maps of 512 instead of 1024 change 0.1 %. The rim light, scaled down by RENDER for small sizes, is as close to the baked rim as the size allows (switching it off changes 4.3 % of the pixels and moves the picture slightly further from the bake).',
      bringBack: 'Nothing to bring back: these are free savings. Smaller shadow maps could be added to quality phone as well.',
      cost: 'The bake\'s 36 light passes are 1.8 times the light passes of phone, for 0.3 % of the pixels.',
      pictures: [],
      numbers: '@PHONE@',
    },
    {
      title: '7. Smaller and larger tiles',
      where: 'A tile of 31 CSS px at scale 2 (62 device px, made at 72 px a tile) and one of 39 CSS px at scale 3 (117 device px, made at 120).',
      why: 'The same causes; the smaller the tile, the larger the fine detail difference of item 2, because the device renders closer to the tile\'s size while the bake always reduces from 312.',
      bringBack: 'As item 2.',
      cost: 'As item 2.',
      pictures: [],
      numbers: '@SIZES@',
    },
  ],
  onThePhone: [
    'Made here with software WebGL (SwiftShader), the same kind the bake runs on, so these pictures show what the renderer\'s code produces. A phone\'s graphics chip may differ in small ways that cannot be seen here. What to look at on the phone, in section 1 enlarged three times:',
    'Float precision: the renderer adds up its light passes in float pictures; some phone chips keep them at half precision. Look at the dark shadow side of the base and the soft glow around the strips for bands or steps.',
    'Edges: the renderer takes its own 2 x 2 samples and does not use the chip\'s anti-aliasing, so edges should look as they do here. If edges look jagged on the phone, that is a fault to report.',
    'The reduction of the baked pictures: Safari reduces the baked 312 px pictures to the tile with its own filter, which may be softer or harsher than the Chromium filter used here; the device pictures are drawn almost at their own size and hardly depend on it. So on the iPhone the baked tower may look a little different from these pictures, the device one should not.',
    'The largest picture the chip allows (shown on the page under "When the device cannot render"): the board atlases here are well under 2048 px wide; a chip that allowed less would not render at all.',
  ],
  givenUp: [
    'With quality "phone" (the default): nothing that can be seen at 1x on the phone except the slightly bolder edges of item 2, which scaling the detail pass (free) mostly removes and rendering at twice the size (four times the work) halves.',
    'With quality "fast": the glow of the lights, the head\'s shadow on the base and smooth edges. On the board this is clearly a cheaper look; for the "any angle" way that may be acceptable, for the kept facings it is not worth it.',
    'Portraits: none at the size the game asks for; a 512 px portrait would be soft on a phone at scale 3.',
    'Nothing is lost in colour: the device pictures are free of the WebP colour bleed of the baked files.',
    'What cannot be brought back on a device at all: nothing seen here. The bake\'s own look is reached at the bake\'s own size; the only obstacle is the work, not the device.',
  ],
  pictures: [
    { file: 'edges-1x.webp', kind: 'board', combo: 'gunner/heavy+arc', f: 1, a: 'baked:gunner/heavy+arc', b: 'pic:heavy+arc.phone', amp: 4, z: 1, title: 'Heavy + Arc, quality phone, 1x' },
    { file: 'edges-4x.webp', kind: 'board', combo: 'gunner/heavy+arc', f: 1, a: 'baked:gunner/heavy+arc', b: 'pic:heavy+arc.phone', amp: 4, z: 4, title: 'Heavy + Arc, quality phone, enlarged 4x' },
    { file: 'detail-4x.webp', kind: 'board', combo: 'gunner/heavy+arc', f: 1, a: 'pic:heavy+arc.bake', b: 'pic:heavy+arc.nodetail', amp: 4, z: 4, title: 'What the detail pass adds at the phone\'s size, enlarged 4x', labels: ['device, detail pass on', 'device, detail pass off', 'difference x4'] },
    { file: 'twice-4x.webp', kind: 'board', combo: 'gunner/heavy+arc', f: 1, a: 'baked:gunner/heavy+arc', b: 'pic:heavy+arc.x2', amp: 4, z: 4, title: 'Rendered at twice the pixels a tile, drawn down, enlarged 4x', labels: ['baked', 'device, 192 px a tile', 'difference x4'] },
    { file: 'webp-4x.webp', kind: 'board', combo: 'gunner/heavy+arc', f: 1, a: 'baked:gunner/heavy+arc', b: 'pic:heavy+arc.312', amp: 8, z: 4, title: 'The bake\'s own size on the device (no WebP), enlarged 4x', labels: ['baked (WebP)', 'device, 312 px a tile (PNG)', 'difference x8'] },
    { file: 'fast-1x.webp', kind: 'board', combo: 'gunner/heavy+arc', f: 4, a: 'baked:gunner/heavy+arc', b: 'pic:heavy+arc.fast', amp: 4, z: 1, title: 'Heavy + Arc, quality fast, 1x' },
    { file: 'fast-4x.webp', kind: 'board', combo: 'gunner/heavy+arc', f: 4, a: 'baked:gunner/heavy+arc', b: 'pic:heavy+arc.fast', amp: 4, z: 4, title: 'Heavy + Arc, quality fast, enlarged 4x' },
    { file: 'beam-1x.webp', kind: 'board', combo: 'gunner/precision+beam', f: 12, a: 'baked:gunner/precision+beam', b: 'pic:precision+beam.phone', amp: 4, z: 1, title: 'Precision + Beam, quality phone, 1x' },
    { file: 'plasma-fast-1x.webp', kind: 'board', combo: 'gunner/rapid+plasma', f: 2, a: 'baked:gunner/rapid+plasma', b: 'pic:rapid+plasma.fast', amp: 4, z: 1, title: 'Rapid + Plasma, quality fast, 1x' },
    { file: 'portrait.webp', kind: 'portrait', combo: 'gunner/heavy+arc', a: '', b: 'pp:gunner/heavy+arc.phone', amp: 4, z: 1, title: 'Portrait, Heavy + Arc, quality phone, 512 px', crop: { x: 30, y: 80, w: 430, h: 380 } },
  ],
};

await main();
