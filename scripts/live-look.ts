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
const PORTRAIT_SIZE = 512;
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
const PORTRAIT_PLAN: [string, string[]][] = [['phone', COMBOS], ['bake', SAMPLE], ['fast', SAMPLE]];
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
  const needBrowser = ['boards', 'portraits', 'causes', 'pictures'].some(want);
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
          if (want('portraits')) for (const [q, cs] of PORTRAIT_PLAN) for (const c of cs) await portraitOne(p, c, q, q);
        } finally { await b.close(); }
      };
      await Promise.all([A(), Bq()]);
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
  for (const q of QUALITIES) for (const c of COMBOS) { const r = readCached<PortraitResult>(`portrait/${c}@${PORTRAIT_SIZE}.${q}`); if (r) portraits.push(r); }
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
      topPx: Math.max(0, ...mine.map((x) => x.c.top)), framePx: Math.max(0, ...mine.map((x) => x.c.frame)), barrelsAgree: mine.every((x) => x.c.barrels) };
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
  const portraitBy = QUALITIES.map((q) => { const rs = portraitRows.filter((r) => r.quality === q); return rs.length ? { quality: q, combinations: rs.length,
    mean: r2(avg(rs.map((r) => r.mean))), visible: r1(avg(rs.map((r) => r.visible))), inside: r2(avg(rs.map((r) => r.inside))),
    insideSigned: r2(avg(rs.map((r) => r.insideSigned))), outline: r2(avg(rs.map((r) => r.outline))) } : null; }).filter((x) => !!x);

  const pics = existsSync(OUT_PICS) ? readdirSync(OUT_PICS).filter((f) => f.endsWith('.webp')) : [];
  const picBytes = pics.reduce((s, f) => s + statSync(join(OUT_PICS, f)).size, 0);
  const head = readFileSync(join(ROOT, '.git/HEAD'), 'utf8').trim();
  let commit = head;
  if (head.startsWith('ref: ')) {
    const ref = head.slice(5), loose = join(ROOT, '.git', ref);
    commit = existsSync(loose) ? readFileSync(loose, 'utf8').trim() : (readFileSync(join(ROOT, '.git/packed-refs'), 'utf8').split('\n').find((l) => l.endsWith(' ' + ref))?.split(' ')[0] ?? 'unknown');
  }
  const out = {
    title: 'Where the look differs, and what would be given up',
    made: new Date().toISOString(),
    commit,
    summary: LOOK_TEXT.summary,
    differences: LOOK_TEXT.differences,
    onThePhone: LOOK_TEXT.onThePhone,
    givenUp: LOOK_TEXT.givenUp,
    muzzleCheck: {
      verdict: worstMuzzle <= 0.5
        ? `Muzzle and ground points agree with the baked ones scaled to the same pixels a tile: at most ${r2(worstMuzzle)} device px apart over ${boards.length} sets (limit 0.5 px). Shots start where they did.`
        : `FAULT: muzzle or ground points are up to ${r2(worstMuzzle)} device px from the baked ones (limit 0.5 px).`,
      perHead: muzzles,
      how: 'Each device set\'s muzzle and ground points (px at its own pixels a tile) against the baked points times ppt / 312, every facing and barrel; tops the same; frame extents around the anchor (the trimmed frame box, which also grows with the 1 px trim margin and the glow) in px.',
    },
    howCompared: {
      drawing: 'Baked and device-made tower drawn exactly as the game\'s board draws them (drawTowerShadow, then drawTower of src/rpg/art.ts: base, head, hardware, the one shadow, same anchor) on the board\'s dark ground #16202C, into equal canvases, at the tile size a phone draws; baked pictures reduced from 312 px a tile, device pictures from the size they were made at.',
      sizes: SIZES.map((s) => ({ size: s.name, tile: `${s.css} CSS px at device scale ${s.dpr}`, tilePx: s.tilePx, ppt: s.ppt })),
      qualities: Object.fromEntries(QUALITIES.map((q) => [q, LIVE_QUALITY[q]])),
      portraits: `Portrait layers drawn on the same ground at ${PORTRAIT_SIZE} px: the device's own ${PORTRAIT_SIZE} px portrait against the baked 1536 px portrait drawn down with the high quality filter.`,
      numbers: `Differences in levels of 255 per colour channel over the pixels either picture draws (shadow included); "visible": share of those pixels where a channel differs by more than ${VISIBLE}; "inside": only pixels both pictures cover fully (alpha 0.95 and more), signed: positive = the device picture is brighter; "outline": mean alpha difference where either picture is partly transparent, and the share of those where it differs by more than ${OUTLINE}; "area": how much more (positive) or less the device tower covers, %; "shadow": mean alpha difference of the ground shadow, "shadowMass": how much darker (positive) the device shadow is in total, %; "shift": the largest offset (px) of the device picture that matches the baked outline better than none, searched to 1/8 px, and the facings with one.`,
      machine: 'Rendered in headless Chromium with software WebGL (SwiftShader), the same kind the bake runs on. No times are given: times here say nothing about a phone.',
      renderer: `RENDER's renderer version ${LIVE_RENDER_VERSION}, src/rpg/live/render.`,
    },
    numbers: {
      bySetting,
      causes: causeRows,
      causeCombinations: CAUSE_COMBOS.map((c) => c.replace('gunner/', '')),
      webp,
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
  summary: 'TODO',
  differences: [],
  onThePhone: [],
  givenUp: [],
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
    { file: 'portrait.webp', kind: 'portrait', combo: 'gunner/heavy+arc', a: '', b: 'pp:gunner/heavy+arc.phone', amp: 4, z: 1, title: 'Portrait, Heavy + Arc, quality phone, 512 px', crop: { x: 40, y: 60, w: 420, h: 330 } },
  ],
};

await main();
