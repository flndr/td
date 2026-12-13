// The download count of towers rendered on the player's device (concept/docs/LIVE_TOWERS.md): how much three.js
// and the model code add, against how much picture download device rendering saves. Measured by building, not
// estimated.
//
//   bun scripts/live-sizes.ts            builds, measures, prints the table, writes src/rpg/live/page/sizes.json
//   bun scripts/live-sizes.ts --no-write prints only
//
// Code: bundled with the game's own bundler (Vite's build API: Rolldown, minified with Oxc, tree-shaken, ES
// modules, the game's target es2020 and safari14), each part measured as raw minified bytes, gzip (level 9) and
// brotli (quality 11). Builds go to the scratch folder (nothing under dist*). Three builds of the device code:
//   - "gunner": the prototype. A small entry of our own (written into the scratch folder from DEVICE_ENTRY below)
//     that assembles a tower and renders its board set and its portrait layers the way art/rpg/board.js and
//     art/rpg/portrait.js do, with the Gunner's model and each of its six second weapons' hardware loaded on
//     demand. three.js and the code every gun shares are put in chunks of their own so that each part is measured.
//   - "all": the same entry with all seven guns and all seven hardware modules (the outlook).
//   - "render": RENDER's own entry in src/rpg/live/render/ when it stands, measured as Vite splits it by itself.
// Pictures: from src/rpg/art/manifest.ts (every baked WebP with its bytes; checked against the files in public/).
import { build } from 'vite';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { brotliCompressSync, constants as Z, gzipSync } from 'node:zlib';
import { execSync } from 'node:child_process';
import { RPG_ART } from '../src/rpg/art/manifest';

const ROOT = resolve(import.meta.dir, '..');
const SCRATCH = '/tmp/claude-0/s/158573741181/scratchpad/live/sizes';
const OUT_JSON = join(ROOT, 'src/rpg/live/page/sizes.json');
const RENDER_DIR = join(ROOT, 'src/rpg/live/render');
const WRITE = !process.argv.includes('--no-write');

const GUNS = ['gunner', 'cannon', 'missile', 'railgun', 'arc', 'beam', 'plasma'] as const;
type Gun = (typeof GUNS)[number];
const SPECS: Record<Gun, string[]> = Object.fromEntries(GUNS.map((g) => [g, [] as string[]])) as unknown as Record<Gun, string[]>;
for (const k of Object.keys(RPG_ART.board.heads)) { const [w, s] = k.split('/'); if ((GUNS as readonly string[]).includes(w)) SPECS[w as Gun].push(s); }
const VISITS = [5, 15, 40];

// ---------------------------------------------------------------------------------------------------------------
// Measuring bytes

interface Size { raw: number; gzip: number; brotli: number }
const gz = (b: Uint8Array) => gzipSync(b, { level: 9 }).length;
const br = (b: Uint8Array) => brotliCompressSync(b, { params: { [Z.BROTLI_PARAM_QUALITY]: 11, [Z.BROTLI_PARAM_SIZE_HINT]: b.length } }).length;
const sizeOf = (code: string): Size => { const b = new TextEncoder().encode(code); return { raw: b.length, gzip: gz(b), brotli: br(b) }; };
const add = (...s: Size[]): Size => s.reduce((a, b) => ({ raw: a.raw + b.raw, gzip: a.gzip + b.gzip, brotli: a.brotli + b.brotli }), { raw: 0, gzip: 0, brotli: 0 });

// ---------------------------------------------------------------------------------------------------------------
// Building

interface Chunk { file: string; code: string; isEntry: boolean; isDynamicEntry: boolean; facade: string | null; modules: string[]; imports: string[]; dynamicImports: string[]; size: Size }

/** One Vite build into memory (write: false) with the game's minifier and target; returns its JS chunks. */
async function bundle(entry: string, groups: { name: string; test: RegExp }[] | null, external: (string | RegExp)[] = []): Promise<Chunk[]> {
  const out = await build({
    configFile: false, root: ROOT, logLevel: 'silent', publicDir: false,
    build: {
      write: false, minify: true, target: ['es2020', 'safari14'], modulePreload: false, reportCompressedSize: false,
      rollupOptions: {
        input: entry, preserveEntrySignatures: 'exports-only', external,
        output: { format: 'es', entryFileNames: '[name].js', chunkFileNames: '[name].js', ...(groups ? { codeSplitting: { groups } } : {}) },
      },
    },
  });
  const outs = (Array.isArray(out) ? out : [out]) as { output?: unknown[] }[];
  const chunks: Chunk[] = [];
  for (const o of outs) for (const c of (o.output ?? []) as Record<string, unknown>[]) {
    if (c.type !== 'chunk') continue;
    const code = String(c.code);
    chunks.push({
      file: String(c.fileName), code, isEntry: !!c.isEntry, isDynamicEntry: !!c.isDynamicEntry,
      facade: (c.facadeModuleId as string | null) ?? null, modules: (c.moduleIds as string[] | undefined) ?? Object.keys((c.modules as object) ?? {}),
      imports: (c.imports as string[]) ?? [], dynamicImports: (c.dynamicImports as string[]) ?? [], size: sizeOf(code),
    });
  }
  return chunks;
}
/** The chunks a chunk needs before it runs (its static imports, transitively), itself included. */
function closure(chunks: Chunk[], file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const i of chunks.find((c) => c.file === file)?.imports ?? []) closure(chunks, i, seen);
  return seen;
}
const sumFiles = (chunks: Chunk[], files: Iterable<string>) => add(...[...files].map((f) => chunks.find((c) => c.file === f)!.size));
const rel = (p: string) => relative(ROOT, p.replace(/\?.*$/, '').replace(/^\0/, ''));

/**
 * The device entry: everything a device needs to make a tower's pictures from the models in art/ (the board set
 * at N facings with its shadows, muzzle and ground points, and the portrait layers), on the art modules as they are.
 * art/rpg/tower.js, board.js and portrait.js load tower.js and the model modules through a cache-busting
 * import(path + '?' + Date.now()) that no bundler can follow, so this entry repeats their few lines of glue with
 * plain import()s. Every model module is loaded only when a tower needs it, as a real build would.
 */
const DEVICE_ENTRY = (guns: readonly string[], secondaries: readonly string[]) => `
import * as K from '${ROOT}/art/kit/index.js';
import { yawFor, yawForFacing, markOccluders } from '${ROOT}/art/kit/engine.js';
import { trimShadow, pack } from '${ROOT}/art/kit/pack.js';
import { base, PIVOT } from '${ROOT}/art/rpg/base.js';
import { render, renderTower } from '${ROOT}/art/rpg/render.js';
import { overLayer, trimColor, withGround, toCanvas, blurShadow, alphaBox } from '${ROOT}/art/rpg/layers.js';
import { windowFor } from '${ROOT}/art/rpg/board.js';
import { PORTRAIT } from '${ROOT}/art/rpg/portrait.js';
const WEAPONS = { ${guns.map((g) => `${g}: () => import('${ROOT}/art/rpg/weapons/${g}.js')`).join(', ')} };
const SECONDARIES = { ${secondaries.map((s) => `${s}: () => import('${ROOT}/art/rpg/secondary/${s}.js')`).join(', ')} };
const loaded = new Map();
const mod = (t, k) => { const key = t === WEAPONS ? 'w:' + k : 's:' + k; if (!loaded.has(key)) loaded.set(key, t[k]()); return loaded.get(key); };
export async function assemble(weapon, spec = 'plain', secondary = null) {
  const W = await mod(WEAPONS, weapon), h = W.HEADS[spec].build(), turn = K.group(h.head);
  let hw = null;
  if (secondary) { hw = (await mod(SECONDARIES, secondary)).build(h.hp); turn.add(hw); }
  turn.position.set(...PIVOT);
  for (const c of [...turn.children]) c.scale.setScalar(W.SCALE ?? 1);
  const b = base(), root = K.group(b, turn);
  return { root, base: b, turn, head: h.head, hw, muzzles: h.muzzles };
}
const OPT = { quality: 1, ss: 2 }, CMP = { quality: 0, ss: 1, ground: false, glow: false, detail: 1 };
const v = new K.THREE.Vector3();
/** The board set of one layer (the head, or the hardware when secondary is given) at ppt px a tile and n facings. */
export async function boardSet(weapon, spec, secondary, ppt, n, onProgress) {
  const probe = await assemble(weapon, spec, secondary), win = windowFor(probe.root, probe.turn);
  const pieces = [], shadows = [], muzzles = [];
  for (let i = 0; i < n; i++) {
    const yaw = yawForFacing(i, n);
    const s = await assemble(weapon, spec, secondary); if (secondary) s.hw.visible = false; else s.turn.visible = false; s.turn.rotation.y = yaw;
    const S = render(s.root, win, ppt, CMP);
    const a = await assemble(weapon, spec, secondary); markOccluders(a.base, true); if (secondary) markOccluders(a.head, true); a.turn.rotation.y = yaw;
    const A = renderTower(a.root, win, ppt, OPT, S);
    const b = await assemble(weapon, spec, secondary); markOccluders(secondary ? b.hw : b.turn, true); b.turn.rotation.y = yaw;
    const B = render(b.root, win, ppt, CMP);
    pieces.push(trimColor(overLayer(A, S, B))); shadows.push(trimShadow(A, 0.8));
    a.root.updateMatrixWorld(true);
    muzzles.push(a.muzzles.map((o) => { o.getWorldPosition(v); return [v.x, v.y, v.z]; }));
    onProgress?.(i + 1, n);
  }
  const c = pack(pieces, 4096), sh = pack(shadows, 2048);
  return { image: c.canvas, frames: c.frames, shadowImage: sh.canvas, shadows: sh.frames, muzzles };
}
/** The portrait layer of the head (secondary null) or of the hardware, as a canvas with its drawn box. */
export async function portraitLayer(weapon, spec, secondary, size) {
  const ppt = size / PORTRAIT.win.w, yaw = yawFor(...PORTRAIT.aim), soft = (s) => blurShadow(s, 18 * size / PORTRAIT.size);
  const make = async (f) => { const t = await assemble(weapon, spec, secondary); t.turn.rotation.y = yaw; f(t); return t.root; };
  const C = { quality: 1, ss: 1, glow: false };
  const S = soft(render(await make((t) => { if (secondary) t.hw.visible = false; else t.turn.visible = false; }), PORTRAIT.win, ppt, C));
  const A = soft(renderTower(await make((t) => { markOccluders(t.base, true); if (secondary) markOccluders(t.head, true); }), PORTRAIT.win, ppt, OPT, S));
  const B = render(await make((t) => markOccluders(secondary ? t.hw : t.turn, true)), PORTRAIT.win, ppt, C);
  return { canvas: toCanvas(overLayer(A, S, B, { k: 0.62 })), box: alphaBox(A) };
}
/** The base's portrait layer (with its ground shadow). */
export async function portraitBase(size) {
  const t = await assemble('${guns[0]}', 'plain', null); t.turn.visible = false;
  const S = blurShadow(renderTower(t.root, PORTRAIT.win, size / PORTRAIT.win.w, OPT), 18 * size / PORTRAIT.size);
  return { canvas: toCanvas(withGround(S, 0.62)), box: alphaBox(S) };
}
`;

const RX = {
  three: /[\\/]node_modules[\\/]three[\\/]/,
  // what every gun shares: the shared kit, the RPG kit and parts, the base, the renderer and layer code, the board
  // and portrait code (and the entry's own glue, which is its chunk)
  shared: /[\\/]art[\\/](kit[\\/][^/\\]+|rpg[\\/](kit|parts|base|render|layers|board|portrait|fingerprint)\.js)$/,
  // the bundler's own small helpers (namespace objects), loaded with the entry
  runtime: /rolldown[\\/]runtime/,
};
const isWeapon = (id: string | null, g: string) => !!id && id.endsWith(`/art/rpg/weapons/${g}.js`);
const isSecondary = (id: string | null, s: string) => !!id && id.endsWith(`/art/rpg/secondary/${s}.js`);

interface Part { label: string; size: Size; files: string[]; modules: string[] }
interface DeviceBuild { three: Part; shared: Part; guns: Record<string, Part & { needs: Size; needsFiles: string[] }>; hardware: Record<string, Part & { needs: Size; needsFiles: string[] }>; whole: Size; chunks: number; plain: { size: Size; chunks: number }; fileSizes: Record<string, Size>; baseFiles: string[] }

async function deviceBuild(name: string, guns: readonly string[], secondaries: readonly string[]): Promise<DeviceBuild> {
  const dir = join(SCRATCH, 'entry-' + name);
  mkdirSync(dir, { recursive: true });
  const entry = join(dir, 'device.js');
  writeFileSync(entry, DEVICE_ENTRY(guns, secondaries));
  const chunks = await bundle(entry, [{ name: 'three', test: RX.three }, { name: 'shared', test: RX.shared }]);
  const entryChunk = chunks.find((c) => c.isEntry)!;
  const threeC = chunks.filter((c) => c.modules.length && c.modules.every((m) => RX.three.test(m)));
  const sharedC = [entryChunk, ...chunks.filter((c) => c !== entryChunk && !threeC.includes(c) && c.modules.length && c.modules.every((m) => RX.shared.test(m) || RX.runtime.test(m)))];
  const part = (label: string, cs: Chunk[]): Part => ({ label, size: add(...cs.map((c) => c.size)), files: cs.map((c) => c.file), modules: [...new Set(cs.flatMap((c) => c.modules.map(rel)))].sort() });
  const base = new Set([...closure(chunks, entryChunk.file)]);
  const own = (pred: (id: string | null) => boolean, label: string) => {
    const c = chunks.find((x) => x.isDynamicEntry && pred(x.facade));
    if (!c) throw new Error(`${name}: no chunk for ${label}`);
    const needs = [...closure(chunks, c.file)].filter((f) => !base.has(f) && f !== c.file);
    return { ...part(label, [c]), needs: sumFiles(chunks, needs), needsFiles: needs };
  };
  const out: DeviceBuild = {
    three: part('three.js', threeC), shared: part('shared', sharedC), guns: {}, hardware: {},
    whole: add(...chunks.map((c) => c.size)), chunks: chunks.length, plain: { size: { raw: 0, gzip: 0, brotli: 0 }, chunks: 0 },
    fileSizes: Object.fromEntries(chunks.map((c) => [c.file, c.size])), baseFiles: [...base],
  };
  // every chunk must be accounted for: three, shared, a gun or a hardware module
  const known = new Set([...out.three.files, ...out.shared.files]);
  for (const g of guns) { out.guns[g] = own((id) => isWeapon(id, g), g); known.add(out.guns[g].files[0]); }
  for (const s of secondaries) { out.hardware[s] = own((id) => isSecondary(id, s), s); known.add(out.hardware[s].files[0]); }
  const stray = chunks.filter((c) => !known.has(c.file));
  if (stray.length) throw new Error(`${name}: chunks not accounted for: ${stray.map((c) => c.file + ' [' + c.modules.map(rel).join(', ') + ']').join('; ')}`);
  // the same entry as Vite splits it by itself (no groups): the files a real build would ship
  const plain = await bundle(entry, null);
  out.plain = { size: add(...plain.map((c) => c.size)), chunks: plain.length };
  return out;
}

/** three.js whole: every export of the package's main module kept. */
async function threeWhole(): Promise<Size> {
  const dir = join(SCRATCH, 'entry-three-whole');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'all.js'), `export * from '${Bun.resolveSync('three', ROOT)}';\n`);
  const c = await bundle(join(dir, 'all.js'), null);
  return add(...c.map((x) => x.size));
}

/** The two addons the kit imports (RoomEnvironment, RoundedBoxGeometry), on their own: three.js left outside. */
async function threeAddons(): Promise<Size> {
  const dir = join(SCRATCH, 'entry-three-addons');
  mkdirSync(dir, { recursive: true });
  const at = (f: string) => join(dirname(Bun.resolveSync('three', ROOT)), '..', 'examples/jsm', f);
  writeFileSync(join(dir, 'addons.js'), `export { RoomEnvironment } from '${at('environments/RoomEnvironment.js')}';\nexport { RoundedBoxGeometry } from '${at('geometries/RoundedBoxGeometry.js')}';\n`);
  const c = await bundle(join(dir, 'addons.js'), null, [/^three$/, /three\.(module|core)\.js$/]);
  return add(...c.map((x) => x.size));
}

/** The least any three.js renderer costs: a WebGLRenderer drawing one lit, standard-material box. */
async function threeFloor(): Promise<Size> {
  const dir = join(SCRATCH, 'entry-three-floor');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'floor.js'), `import { WebGLRenderer, Scene, Mesh, MeshStandardMaterial, BoxGeometry, OrthographicCamera, DirectionalLight } from '${Bun.resolveSync('three', ROOT)}';
export function go() { const r = new WebGLRenderer(), s = new Scene(); s.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial()), new DirectionalLight()); r.render(s, new OrthographicCamera()); }\n`);
  const c = await bundle(join(dir, 'floor.js'), null);
  return add(...c.map((x) => x.size));
}

/** RENDER's entry, if it stands: src/rpg/live/render/index.ts (or the one file there that the brief names). */
function renderEntry(): string | null {
  for (const f of ['index.ts', 'chunk.ts', 'render.ts', 'main.ts']) if (existsSync(join(RENDER_DIR, f))) return join(RENDER_DIR, f);
  return null;
}
/**
 * RENDER's entry as Vite splits it by itself: the small typed entry (in the main bundle), the chunk behind its
 * import('./engine') with everything that chunk imports statically (loaded once), and the model chunks the engine
 * loads on demand.
 */
async function renderBuild(entry: string) {
  const chunks = await bundle(entry, null);
  const entryChunk = chunks.find((c) => c.isEntry)!;
  const inEntry = closure(chunks, entryChunk.file);
  const engine = chunks.find((c) => c.isDynamicEntry && entryChunk.dynamicImports.includes(c.file) && /[\\/]render[\\/]engine\.ts$/.test(c.facade ?? ''))
    ?? chunks.find((c) => c.isDynamicEntry && entryChunk.dynamicImports.includes(c.file));
  const once = engine ? [...closure(chunks, engine.file)].filter((f) => !inEntry.has(f)) : [];
  const byChunk = (c: Chunk) => {
    const m = c.facade ? rel(c.facade) : '';
    const w = /art\/rpg\/weapons\/(\w+)\.js$/.exec(m), s = /art\/rpg\/secondary\/(\w+)\.js$/.exec(m);
    return w ? 'gun ' + w[1] : s ? 'hardware ' + s[1] : m || c.modules.map(rel).slice(0, 3).join(', ');
  };
  const onDemand = chunks.filter((c) => !inEntry.has(c.file) && !once.includes(c.file));
  // the same as a DeviceBuild, so that a visit can be counted with RENDER's real files
  const baseFiles = [...inEntry, ...once];
  const asPart = (c: Chunk, label: string) => {
    const needsFiles = [...closure(chunks, c.file)].filter((f) => f !== c.file && !baseFiles.includes(f));
    return { label, size: c.size, files: [c.file], modules: c.modules.map(rel), needs: sumFiles(chunks, needsFiles), needsFiles };
  };
  const device: DeviceBuild = {
    three: { label: 'three.js', size: add(...chunks.filter((c) => c.modules.some((m) => RX.three.test(m))).map((c) => c.size)), files: [], modules: [] },
    shared: { label: 'entry and engine', size: sumFiles(chunks, baseFiles), files: baseFiles, modules: [] },
    guns: {}, hardware: {}, whole: add(...chunks.map((c) => c.size)), chunks: chunks.length, plain: { size: add(...chunks.map((c) => c.size)), chunks: chunks.length },
    fileSizes: Object.fromEntries(chunks.map((c) => [c.file, c.size])), baseFiles,
  };
  for (const c of onDemand) {
    const m = c.facade ? rel(c.facade) : '';
    const w = /art\/rpg\/weapons\/(\w+)\.js$/.exec(m), sc = /art\/rpg\/secondary\/(\w+)\.js$/.exec(m);
    if (w) device.guns[w[1]] = asPart(c, w[1]); else if (sc) device.hardware[sc[1]] = asPart(c, sc[1]);
  }
  const g = device.guns.gunner;
  const addedOnce = g ? add(sumFiles(chunks, baseFiles), g.size, g.needs) : null;
  return {
    device, addedOnce, mainBundle: sumFiles(chunks, inEntry),
    entry: rel(entry), files: chunks.length, whole: add(...chunks.map((c) => c.size)),
    entryChunk: { size: sumFiles(chunks, inEntry), files: [...inEntry], three: [...inEntry].some((f) => chunks.find((c) => c.file === f)!.modules.some((m) => RX.three.test(m))) },
    engineOnce: { size: sumFiles(chunks, once), files: once.map((f) => { const c = chunks.find((x) => x.file === f)!; return { file: f, size: c.size, three: c.modules.some((m) => RX.three.test(m)), modules: c.modules.length }; }) },
    onDemand: onDemand.map((c) => ({ what: byChunk(c), file: c.file, size: c.size, alsoLoads: [...closure(chunks, c.file)].filter((f) => f !== c.file && !inEntry.has(f) && !once.includes(f)) })),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Pictures (from the manifest; every byte count is checked against the file in public/)

const B = RPG_ART.board, P = RPG_ART.portrait;
const fileBytes = (url: string, bytes: number) => {
  const f = join(ROOT, 'public', url);
  const n = existsSync(f) ? statSync(f).size : -1;
  if (n !== bytes) mismatches.push(`${url}: manifest ${bytes}, file ${n}`);
  return bytes;
};
const mismatches: string[] = [];

/** Measured means of the baked pieces of each kind (for the outlook only: pieces not baked yet). */
const meanOf = (xs: number[]) => xs.reduce((x, y) => x + y, 0) / xs.length;
const FILL = {
  hw: Math.round(meanOf(Object.values(B.hardware).map((h) => h.bytes))),
  hwShadow: Math.round(meanOf(Object.values(B.hardware).map((h) => h.shadowBytes ?? 0))),
  portraitHw: Math.round(meanOf(Object.entries(P.layers).filter(([k]) => k.includes('+')).map(([, l]) => l.bytes))),
};

/**
 * The images one combination needs, by URL with bytes: on the board what towerBoardArt loads (the base apart: it is
 * shared by every tower), and its portrait layers (the portrait base apart). null when a piece is not baked, unless
 * fill: then the missing pieces stand in at the measured mean of their kind and the combination is marked.
 */
function combo(gun: string, spec: string, sec: string | null, fill = false) {
  const key = `${gun}/${spec}${sec ? '+' + sec : ''}`;
  const head = B.heads[`${gun}/${spec}`], hw = sec ? B.hardware[key] : undefined;
  if (!head || (sec && !hw && !fill)) return null;
  let extrapolated = false;
  const board: Record<string, number> = {};
  board[head.image] = fileBytes(head.image, head.bytes);
  if (hw) { board[hw.image] = fileBytes(hw.image, hw.bytes); board[hw.shadowImage] = fileBytes(hw.shadowImage, hw.shadowBytes ?? 0); }
  else if (sec) { board[`(not baked) ${key}`] = FILL.hw; board[`(not baked) ${key}.shadow`] = FILL.hwShadow; extrapolated = true; }
  else board[head.shadowImage] = fileBytes(head.shadowImage, head.shadowBytes ?? 0);
  const ph = P.layers[`${gun}/${spec}`], phw = sec ? P.layers[key] : undefined;
  let portrait: Record<string, number> | null = null;
  if (ph && (!sec || phw || fill)) {
    portrait = { [ph.image]: fileBytes(ph.image, ph.bytes) };
    if (phw) portrait[phw.image] = fileBytes(phw.image, phw.bytes);
    else if (sec) { portrait[`(not baked) portrait ${key}`] = FILL.portraitHw; extrapolated = true; }
  }
  return { key, gun, spec, sec, board, portrait, extrapolated };
}
type Combo = NonNullable<ReturnType<typeof combo>>;
const sumOf = (m: Record<string, number>) => Object.values(m).reduce((x, y) => x + y, 0);
const secondariesOf = (g: string) => GUNS.filter((s) => s !== g);
function combosOf(g: string, fill = false): { all: (Combo | null)[]; baked: Combo[] } {
  const all: (Combo | null)[] = [];
  for (const s of SPECS[g as Gun]) { all.push(combo(g, s, null, fill)); for (const x of secondariesOf(g)) all.push(combo(g, s, x, fill)); }
  return { all, baked: all.filter((c): c is Combo => !!c) };
}
const stats = (xs: number[]) => ({ min: Math.min(...xs), mean: Math.round(xs.reduce((x, y) => x + y, 0) / xs.length), max: Math.max(...xs), n: xs.length });

/**
 * Exact expected value, over every way of choosing n different combinations out of the list (all equally likely),
 * of what they need in files: a file needed by m of the N combinations is fetched unless all n chosen avoid it,
 * probability C(N - m, n) / C(N, n). A file shared between combinations (the base under all, a head and its shadow
 * under several, the code under all) counts once. Returns each file's probability of being fetched.
 */
function fetched(cs: Combo[], n: number, filesOf: (c: Combo) => string[]): Map<string, number> {
  const N = cs.length; n = Math.min(n, N);
  const users = new Map<string, number>();
  for (const c of cs) for (const f of new Set(filesOf(c))) users.set(f, (users.get(f) ?? 0) + 1);
  const out = new Map<string, number>();
  for (const [f, m] of users) { let none = 1; for (let i = 0; i < n; i++) none *= Math.max(0, N - m - i) / (N - i); out.set(f, 1 - none); }
  return out;
}
/** Expected picture bytes and files of n combinations: the base(s) and each picture once. */
function expectedPictures(cs: Combo[], n: number, portraits: boolean) {
  const bytes: Record<string, number> = { [B.base!.image]: B.base!.bytes, [P.base!.image]: P.base!.bytes };
  for (const c of cs) { Object.assign(bytes, c.board); if (c.portrait) Object.assign(bytes, c.portrait); }
  const p = fetched(cs, n, (c) => [B.base!.image, ...Object.keys(c.board), ...(portraits ? [P.base!.image, ...Object.keys(c.portrait ?? {})] : [])]);
  let b = 0, f = 0;
  for (const [file, q] of p) { b += q * bytes[file]; f += q; }
  return { bytes: Math.round(b), files: Math.round(f * 10) / 10, n: Math.min(n, cs.length) };
}

// ---------------------------------------------------------------------------------------------------------------
// The run

const kB = (n: number) => (n / 1000).toFixed(1);
const MB = (n: number) => (n / 1e6).toFixed(2);
function table(rows: (string | number)[][], head: string[]) {
  const all = [head, ...rows.map((r) => r.map(String))];
  const w = head.map((_, i) => Math.max(...all.map((r) => r[i].length)));
  return all.map((r, j) => r.map((c, i) => (i === 0 ? c.padEnd(w[i]) : c.padStart(w[i]))).join('  ') + (j === 0 ? '\n' + w.map((x) => '-'.repeat(x)).join('  ') : '')).join('\n');
}

async function main() {
  mkdirSync(SCRATCH, { recursive: true });
  const t0 = performance.now();
  const threeAll = await threeWhole();
  const floor = await threeFloor();
  const addons = await threeAddons();
  const gunner = await deviceBuild('gunner', ['gunner'], secondariesOf('gunner'));
  const all = await deviceBuild('all', GUNS, GUNS);
  const rEntry = renderEntry();
  let renderB: Awaited<ReturnType<typeof renderBuild>> | null = null, renderErr: string | null = null;
  if (rEntry) { try { renderB = await renderBuild(rEntry); } catch (e) { renderErr = String((e as Error).message ?? e).split('\n')[0]; } }
  const buildMs = Math.round(performance.now() - t0);

  // --- pictures
  const baseBoard = fileBytes(B.base!.image, B.base!.bytes), basePortrait = fileBytes(P.base!.image, P.base!.bytes);
  const gunPictures = (g: string) => {
    const { all: cs, baked } = combosOf(g);
    const heads = SPECS[g as Gun].map((s) => B.heads[`${g}/${s}`]);
    const hw = Object.entries(B.hardware).filter(([k]) => k.startsWith(g + '/'));
    const pl = Object.entries(P.layers).filter(([k]) => k.startsWith(g + '/'));
    const headBytes = heads.reduce((x, h) => x + h.bytes + (h.shadowBytes ?? 0), 0);
    const hwBytes = hw.reduce((x, [, h]) => x + h.bytes + (h.shadowBytes ?? 0), 0);
    const plHead = pl.filter(([k]) => !k.includes('+')), plHw = pl.filter(([k]) => k.includes('+'));
    const plBytes = pl.reduce((x, [, l]) => x + l.bytes, 0);
    const expectHw = SPECS[g as Gun].length * 6, expectPl = SPECS[g as Gun].length * 7;
    const noHw = baked.filter((c) => !c.sec), withHw = baked.filter((c) => c.sec);
    const st = (xs: Combo[], f: (c: Combo) => Record<string, number> | null) => { const v = xs.map(f).filter((m): m is Record<string, number> => !!m).map(sumOf); return v.length ? stats(v) : null; };
    return {
      complete: hw.length === expectHw && pl.length === expectPl,
      heads: heads.length, hardwareSets: hw.length, hardwareSetsOf: expectHw, portraitLayers: pl.length, portraitLayersOf: expectPl,
      bytes: { heads: headBytes, hardware: hwBytes, portraits: plBytes, board: headBytes + hwBytes, total: headBytes + hwBytes + plBytes },
      perHead: stats(heads.map((h) => h.bytes + (h.shadowBytes ?? 0))),
      perHardwareSet: hw.length ? stats(hw.map(([, h]) => h.bytes + (h.shadowBytes ?? 0))) : null,
      perPortraitHead: plHead.length ? stats(plHead.map(([, l]) => l.bytes)) : null,
      perPortraitHardware: plHw.length ? stats(plHw.map(([, l]) => l.bytes)) : null,
      // one combination's own pictures (the bases apart: they are shared by every tower)
      comboBoardNoHardware: st(noHw, (c) => c.board), comboBoardWithHardware: st(withHw, (c) => c.board),
      comboPortraitNoHardware: st(noHw, (c) => c.portrait), comboPortraitWithHardware: st(withHw, (c) => c.portrait),
      combinations: cs.length, combinationsBaked: baked.length, combinationsWithPortraits: baked.filter((c) => c.portrait).length,
    };
  };
  const per = Object.fromEntries(GUNS.map((g) => [g, gunPictures(g)])) as Record<Gun, ReturnType<typeof gunPictures>>;
  const G = per.gunner;
  if (!G.complete) throw new Error('the Gunner is not baked whole: the comparison needs all its pictures');
  const gunnerCombos = combosOf('gunner').baked;
  const one = (spec: string, sec: string | null) => { const c = combo('gunner', spec, sec)!; return { key: c.key, board: c.board, portrait: c.portrait, boardBytes: sumOf(c.board), portraitBytes: c.portrait ? sumOf(c.portrait) : null }; };

  // all seven guns when everything is baked: measured where baked, the rest at the measured mean of its kind
  const missingHw = GUNS.reduce((x, g) => x + per[g].hardwareSetsOf - per[g].hardwareSets, 0);
  const missingPl = GUNS.reduce((x, g) => x + per[g].portraitLayersOf - per[g].portraitLayers, 0);
  const measuredAll = baseBoard + basePortrait + GUNS.reduce((x, g) => x + per[g].bytes.total, 0);
  const extrapolated = missingHw * (FILL.hw + FILL.hwShadow) + missingPl * FILL.portraitHw;
  // by the art guide's own averages (art/rpg/README.md section 4: 368 KB a hardware set, 127 KB a hardware portrait)
  const guideAll = Math.round(missingHw * 368e3 + missingPl * 127e3);

  // --- the comparison a player meets
  const addedOnce = add(gunner.three.size, gunner.shared.size, gunner.guns.gunner.size);
  const hwAll = add(...Object.values(gunner.hardware).map((h) => h.size));
  const prototype = add(addedOnce, hwAll);
  const codeFiles = (d: DeviceBuild) => (c: Combo) => [...d.baseFiles, d.guns[c.gun].files[0], ...d.guns[c.gun].needsFiles, ...(c.sec ? [d.hardware[c.sec].files[0], ...d.hardware[c.sec].needsFiles] : [])];
  const visit = (cs: Combo[], d: DeviceBuild, n: number, outlook: boolean) => {
    const board = expectedPictures(cs, n, false), both = expectedPictures(cs, n, true);
    let code: Size = { raw: 0, gzip: 0, brotli: 0 }, files = 0;
    for (const [f, q] of fetched(cs, n, codeFiles(d))) { const z = d.fileSizes[f]; code = add(code, { raw: z.raw * q, gzip: z.gzip * q, brotli: z.brotli * q }); files += q; }
    const r = (z: Size): Size => ({ raw: Math.round(z.raw), gzip: Math.round(z.gzip), brotli: Math.round(z.brotli) });
    return {
      combinations: n, combinationsCounted: board.n, outlook,
      baked: { board: board.bytes, boardAndPortraits: both.bytes, files: board.files, filesWithPortraits: both.files },
      device: { code: r(code), files: Math.round(files * 10) / 10 },
    };
  };
  const allCombos = GUNS.flatMap((g) => combosOf(g, true).baked);
  const visitsGunner = VISITS.map((n) => visit(gunnerCombos, gunner, n, false));
  const visitsAll = VISITS.map((n) => visit(allCombos, all, n, true));
  const breakEven = (cs: Combo[], d: DeviceBuild, enc: 'brotli' | 'gzip', portraits: boolean) => {
    for (let n = 1; n <= cs.length; n++) { const v = visit(cs, d, n, false); if ((portraits ? v.baked.boardAndPortraits : v.baked.board) > v.device.code[enc]) return n; }
    return null;
  };
  const be = {
    gunner: { gzipBoard: breakEven(gunnerCombos, gunner, 'gzip', false), gzipWithPortraits: breakEven(gunnerCombos, gunner, 'gzip', true), brotliBoard: breakEven(gunnerCombos, gunner, 'brotli', false), brotliWithPortraits: breakEven(gunnerCombos, gunner, 'brotli', true) },
    allGunsOutlook: { gzipBoard: breakEven(allCombos, all, 'gzip', false), gzipWithPortraits: breakEven(allCombos, all, 'gzip', true), brotliBoard: breakEven(allCombos, all, 'brotli', false), brotliWithPortraits: breakEven(allCombos, all, 'brotli', true) },
  };
  // the same with RENDER's real files, when its entry stands: the page shows these (what would ship)
  const real = renderB?.device ?? null;
  const realVisits = real ? { gunner: VISITS.map((n) => visit(gunnerCombos, real, n, false)), allGunsOutlook: VISITS.map((n) => visit(allCombos, real, n, true)) } : null;
  const realBe = real ? { gzipBoard: breakEven(gunnerCombos, real, 'gzip', false), gzipWithPortraits: breakEven(gunnerCombos, real, 'gzip', true), brotliBoard: breakEven(gunnerCombos, real, 'brotli', false), brotliWithPortraits: breakEven(gunnerCombos, real, 'brotli', true) } : null;
  const basis = real ? 'RENDER\'s chunk (src/rpg/live/render)' : 'the scratch entry of scripts/live-sizes.ts (RENDER\'s entry did not stand)';
  const pageOnce = renderB?.addedOnce ?? addedOnce;
  const pageVisits = realVisits?.gunner ?? visitsGunner, pageOutlook = realVisits?.allGunsOutlook ?? visitsAll, pageBe = realBe ?? be.gunner;
  // a second weapon's module beyond what the Gunner already brought (its own chunk, and anything it loads that the
  // Gunner did not: with RENDER's split the shared parts chunk comes with the Gunner)
  const withGunner = new Set(real?.guns.gunner ? [...real.guns.gunner.files, ...real.guns.gunner.needsFiles] : []);
  const pageHw: Record<string, Size> = Object.fromEntries(Object.entries(gunner.hardware).map(([k, x]) => [k, real?.hardware[k] ? add(real.hardware[k].size, ...real.hardware[k].needsFiles.filter((f) => !withGunner.has(f)).map((f) => real.fileSizes[f])) : x.size]));
  // the smallest single combination against the code: how far the code is from what one tower's pictures weigh
  const smallestBoard = Math.min(...gunnerCombos.map((c) => sumOf(c.board))) + baseBoard;

  // --- what a kept set holds decoded (KEEP counts w x h x 4 a picture): the frames' pixels as baked at 312 px a
  // tile, each set once (4 heads with their shadows, 24 hardware sets with theirs), and scaled to the pixels a tile
  // RENDER uses on a phone (120: 39 CSS px x device scale 3, rounded up to a step of 12)
  const px = (frames: readonly (readonly number[])[]) => frames.reduce((x, f) => x + f[2] * f[3], 0);
  const heads312 = SPECS.gunner.reduce((x, s) => { const h = B.heads[`gunner/${s}`]; return x + 4 * (px(h.frames) + px(h.shadows)); }, 0);
  const hw312 = Object.entries(B.hardware).filter(([k]) => k.startsWith('gunner/')).reduce((x, [, h]) => x + 4 * (px(h.frames) + px(h.shadows)), 0);
  const PHONE_PPT = 120, k2 = (PHONE_PPT / 312) ** 2, PORTRAIT_PX = 512;

  let commit = 'unknown';
  try { commit = execSync('git rev-parse --short HEAD', { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* no git here */ }

  const M = 'measured', C = 'counted from the manifest', X = 'extrapolated';
  const avgBoard = Math.round(G.bytes.board / G.combinations), avgBoth = Math.round(G.bytes.total / G.combinations);
  const json = {
    about: 'Download count of towers rendered on the player\'s device against baked pictures. Made by scripts/live-sizes.ts; the guide is concept/docs/LIVE_TOWERS.md.',
    made: new Date().toISOString(), commit, three: readJson(join(ROOT, 'node_modules/three/package.json')).version, vite: readJson(join(ROOT, 'node_modules/vite/package.json')).version,
    units: 'bytes (1 kB = 1000 bytes). Code: raw = minified, gzip = level 9, brotli = quality 11. Pictures: the WebP file\'s own bytes (sent as they are).',
    wire: 'GitHub Pages sends code gzip-compressed and does not offer brotli (checked on the live site on 13 December 2026: content-encoding gzip when brotli was accepted; cache-control max-age=600; WebP sent as it is). Brotli is what a host that offers it would send.',
    code: {
      kind: M,
      how: `Vite ${readJson(join(ROOT, 'node_modules/vite/package.json')).version} build API (Rolldown, Oxc minifier), ES modules, target es2020 and safari14, tree-shaken; three.js and the shared code grouped in chunks of their own, each model module its own chunk loaded on demand. Entry: DEVICE_ENTRY in scripts/live-sizes.ts (assemble a tower, render its board set and portrait layers).`,
      threeUsed: gunner.three.size, threeAddons: addons, threeWhole: threeAll, threeFloor: { size: floor, note: 'a WebGLRenderer drawing one lit box: the least any three.js renderer costs' },
      threeNote: 'Tree-shaking leaves almost all of three.js: art/kit/core.js hands the whole namespace on (export { THREE }) and the renderer needs most of the library anyway. Named imports could at best come near the floor.',
      shared: gunner.shared.size, sharedModules: gunner.shared.modules,
      gunner: gunner.guns.gunner.size,
      hardware: Object.fromEntries(Object.entries(gunner.hardware).map(([k, v]) => [k, v.size])),
      hardwareAll: hwAll,
      addedOnce: { size: addedOnce, note: 'three.js + shared + the Gunner: fetched once, the first time a Gunner is rendered; a second weapon\'s module is added the first time a tower with it is rendered' },
      gunnerPrototype: { size: prototype, files: gunner.chunks, note: 'three.js + shared + the Gunner + all six hardware modules: everything the prototype can load' },
      gunnerPrototypeAsViteSplitsIt: { size: gunner.plain.size, files: gunner.plain.chunks, note: 'the same entry without our grouping, as Vite splits it by itself' },
      outlook: {
        kind: M + ' (outlook: the other guns are not part of the prototype)',
        threeUsed: all.three.size, shared: all.shared.size,
        guns: Object.fromEntries(Object.entries(all.guns).map(([k, v]) => [k, v.size])),
        hardware: Object.fromEntries(Object.entries(all.hardware).map(([k, v]) => [k, { own: v.size, alsoLoads: v.needsFiles, alsoLoadsSize: v.needs }])),
        everything: all.whole, files: all.chunks,
      },
      renderChunk: renderB ? { kind: M, entry: renderB.entry, files: renderB.files, whole: renderB.whole, inTheMainBundle: renderB.mainBundle, entryChunk: renderB.entryChunk, engineOnce: renderB.engineOnce, onDemand: renderB.onDemand, addedOnceForAGunner: renderB.addedOnce, note: 'as Vite splits it by itself; the entry is the small typed part the game imports (in the main bundle), the engine chunk with three.js is fetched once, the model chunks on demand' } : { kind: 'not measured', why: renderErr ?? 'RENDER\'s entry (src/rpg/live/render/index.ts) did not stand when this was made' },
      buildMs,
    },
    pictures: {
      kind: C, checkedAgainstFiles: mismatches.length === 0 ? 'every byte count equals its file in public/' : mismatches,
      baseBoard, basePortrait,
      oneGunnerCombination: {
        example: { withoutHardware: one('plain', null), withHardware: one('plain', 'arc') },
        note: 'board: the head atlas and the one shadow atlas it draws (with a second weapon also the hardware atlas; its shadow atlas replaces the head\'s); portrait: the head layer (and the hardware layer). The shared bases apart.',
        boardWithoutHardware: G.comboBoardNoHardware, boardWithHardware: G.comboBoardWithHardware,
        portraitWithoutHardware: G.comboPortraitNoHardware, portraitWithHardware: G.comboPortraitWithHardware,
        averageOverAll28: { board: avgBoard, boardAndPortrait: avgBoth, note: 'the Gunner whole divided by its 28 combinations (heads shared between combinations counted once)' },
      },
      guns: per,
      gunnerWhole: { board: G.bytes.board, portraits: G.bytes.portraits, total: G.bytes.total, withBases: G.bytes.total + baseBoard + basePortrait },
      allSevenGuns: {
        bakedToday: { bytes: measuredAll, kind: C, completeGuns: GUNS.filter((g) => per[g].complete) },
        notBakedYet: { hardwareSets: missingHw, portraitLayers: missingPl, bytes: extrapolated, kind: X, how: `at the measured mean of the baked pieces of their kind: ${FILL.hw + FILL.hwShadow} bytes a hardware set with its shadow, ${FILL.portraitHw} bytes a hardware portrait layer` },
        whenAllBaked: { bytes: measuredAll + extrapolated, kind: missingHw + missingPl ? X + ' (counted where baked)' : C },
        byTheArtGuidesAverages: { bytes: measuredAll + guideAll, kind: X, how: 'the missing pieces at art/rpg/README.md section 4\'s averages (368 KB a hardware set, 127 KB a hardware portrait layer)' },
      },
    },
    visits: {
      how: 'A visit in which the player meets n different tower combinations, every choice of n among the combinations equally likely: the exact expected bytes and files. Baked: the board base (and portrait base) and each picture once (a head and its shadow are shared between combinations). Device: three.js and the shared code once, a gun\'s and a second weapon\'s module once if any tower met uses it, no pictures. The Gunner has 28 combinations: 40 different Gunners cannot be met (counted as all 28).',
      basis: 'scratch entry; withRendersChunk: the same with RENDER\'s real files',
      gunner: visitsGunner,
      withRendersChunk: realVisits, breakEvenWithRendersChunk: realBe,
      allGunsOutlook: { kind: `outlook; ${allCombos.filter((c) => c.extrapolated).length} of the ${allCombos.length} combinations have pieces not baked yet, counted at the measured mean of their kind (${X})`, visits: visitsAll },
    },
    breakEven: { ...be, smallestGunnerOnTheBoard: smallestBoard, meaning: 'the smallest number of different combinations met in a visit from which device rendering downloads fewer bytes than the baked pictures; null: not within the combinations there are' },
    requests: {
      kind: C,
      baked: { perCombination: { board: 'the head atlas and its shadow atlas (2 files), with a second weapon the head atlas, the hardware atlas and its shadow atlas (3; the head atlas shared between the combinations of one head)', portrait: '1 layer, with a second weapon 2' }, once: 'the board base (1), the portrait base (1)', gunnerWhole: 1 + G.heads * 2 + G.hardwareSets * 2 + 1 + G.portraitLayers },
      device: { files: gunner.chunks, asViteSplitsIt: gunner.plain.chunks, note: 'once: three.js (with its two addons), the shared code, the entry and the bundler\'s helpers; then one file for the Gunner and one per second weapon met; no picture files for Gunners' },
      visits: [...visitsGunner, ...visitsAll].map((v) => ({ combinations: v.combinations, outlook: v.outlook, baked: v.baked.files, bakedWithPortraits: v.baked.filesWithPortraits, device: v.device.files })),
    },
    cache: {
      kind: C,
      baked: `every WebP stays in the browser's HTTP cache; GitHub Pages marks it fresh for 10 minutes (max-age=600), after that each file costs one revalidation request (304 Not Modified while unchanged). All Gunner pictures: ${G.bytes.total} bytes in ${1 + G.heads * 2 + G.hardwareSets * 2 + 1 + G.portraitLayers} files.`,
      device: `the code files stay in the HTTP cache the same way (${prototype.raw} bytes minified, ${gunner.chunks} files; the same revalidation after 10 minutes). The pictures made on the device are kept by KEEP: decoded in memory (w x h x 4 bytes a picture) and as PNG blobs in IndexedDB where the browser gives one; the next visit takes them from IndexedDB without rendering. Their exact bytes are counted by KEEP on the device (the page shows them).`,
      keptDecoded: {
        kind: C + ', scaled (' + X + ' at sizes other than 312)',
        at312: { heads: heads312, hardware: hw312, all28: heads312 + hw312, note: 'the frames\' pixels x 4 as baked (shadows at half size as stored); each head set once' },
        atPhonePpt: { ppt: PHONE_PPT, all28: Math.round((heads312 + hw312) * k2), note: `x (${PHONE_PPT} / 312)^2; the frames would be packed into atlases, which add their gaps` },
        portraits: { size: PORTRAIT_PX, perLayer: PORTRAIT_PX * PORTRAIT_PX * 4, all28: (1 + G.heads + G.hardwareSets) * PORTRAIT_PX * PORTRAIT_PX * 4, note: 'RENDER\'s default portrait size; the base, 4 head and 24 hardware layers' },
      },
    },
    page: null as unknown,
  };
  const v = pageVisits;
  const perHw = add(...Object.values(pageHw)).gzip / Object.keys(pageHw).length;
  const sentence = `Rendering the Gunner on the device adds ${kB(pageOnce.gzip)} kB of code once as GitHub Pages sends it (${kB(pageOnce.brotli)} kB with brotli), and about ${kB(perHw)} kB for each second weapon met. ` +
    `It then downloads no Gunner pictures: ${kB(G.comboBoardNoHardware!.mean)} kB for one combination on the board without a second weapon, ${kB(G.comboBoardWithHardware!.mean)} kB with one, ${kB(avgBoard)} kB a combination averaged over all 28 (${kB(avgBoth)} kB with the portraits). ` +
    (pageBe.gzipBoard === 1 ? 'So it downloads less from the first Gunner a player meets.' : pageBe.gzipBoard ? `It downloads less from ${pageBe.gzipBoard} different Gunner combinations in a visit.` : 'It does not download less within the Gunner\'s 28 combinations.');
  json.page = {
    sentence,
    table: {
      columns: ['Different Gunners met', 'Baked: board', 'Baked: board and portraits', 'Device: code as sent (gzip)', 'Device: code (brotli)'],
      unit: 'kB',
      kinds: ['', C, C, M, M],
      rows: v.map((x) => [x.combinations === x.combinationsCounted ? String(x.combinations) : `${x.combinations} (all 28)`, kB(x.baked.board), kB(x.baked.boardAndPortraits), kB(x.device.code.gzip), kB(x.device.code.brotli)]),
      files: v.map((x) => [String(x.combinationsCounted), String(x.baked.files), String(x.baked.filesWithPortraits), String(x.device.files)]),
      note: 'Gunner only, as in the prototype. Expected bytes when the combinations met are any n of the 28, each choice equally likely. Pictures counted from the manifest, code measured by building.',
    },
    outlook: {
      rows: pageOutlook.map((x) => [String(x.combinations), kB(x.baked.board), kB(x.baked.boardAndPortraits), kB(x.device.code.gzip), kB(x.device.code.brotli)]),
      note: `All seven guns, an outlook (not built): 196 combinations, ${allCombos.filter((c) => c.extrapolated).length} of them with pieces not baked yet counted at the measured mean of their kind.`,
    },
    basis,
    // the code as a small table, ready to show: [what, gzip kB, brotli kB, measured]
    codeRows: {
      columns: ['Code', 'As sent (gzip)', 'Brotli'], unit: 'kB', kind: M,
      rows: [
        ...(renderB?.addedOnce ? [['Fetched once, with the first Gunner (the renderer\'s chunk, the parts, the Gunner)', kB(renderB.addedOnce.gzip), kB(renderB.addedOnce.brotli)]] : []),
        ['three.js, as the art code uses it', kB(gunner.three.size.gzip), kB(gunner.three.size.brotli)],
        ['three.js, the least any renderer needs', kB(floor.gzip), kB(floor.brotli)],
        ['The shared kit, parts, base and picture code', kB(gunner.shared.size.gzip), kB(gunner.shared.size.brotli)],
        ['The Gunner\'s model', kB(gunner.guns.gunner.size.gzip), kB(gunner.guns.gunner.size.brotli)],
        ...Object.entries(pageHw).map(([k, x]) => [`Second weapon: ${k}${real && real.hardware[k]?.needsFiles.some((f) => !withGunner.has(f)) ? ' (with the model it borrows from)' : ''}`, kB(x.gzip), kB(x.brotli)]),
        ...(renderB ? [['In the game\'s main bundle (the renderer\'s small entry)', kB(renderB.mainBundle.gzip), kB(renderB.mainBundle.brotli)]] : []),
      ],
    },
    addedOnce: { gzip: pageOnce.gzip, brotli: pageOnce.brotli },
    savedPerCombination: { oneWithout: G.comboBoardNoHardware!.mean, oneWith: G.comboBoardWithHardware!.mean, average: avgBoard, averageWithPortrait: avgBoth },
    breakEven: { gzip: pageBe.gzipBoard, brotli: pageBe.brotliBoard },
  };

  // --- print
  const sz = (z: Size) => [kB(z.raw), kB(z.gzip), kB(z.brotli)];
  console.log(`\nCode (kB; Vite ${json.vite}, minified, tree-shaken, ES modules)\n`);
  console.log(table([
    ['three.js as the art code uses it', ...sz(gunner.three.size)],
    ['  of it the two addons (RoomEnvironment, RoundedBoxGeometry)', ...sz(addons)],
    ['three.js whole (every export of the main module)', ...sz(threeAll)],
    ['three.js floor (WebGLRenderer, one lit box)', ...sz(floor)],
    ['shared: kits, parts, base, render, layers, board and portrait code', ...sz(gunner.shared.size)],
    ['the Gunner\'s model', ...sz(gunner.guns.gunner.size)],
    ...Object.entries(gunner.hardware).map(([k, x]) => [`hardware: ${k}`, ...sz(x.size)]),
    ['added once (three.js + shared + Gunner)', ...sz(addedOnce)],
    [`the whole prototype (all six hardware modules; ${gunner.chunks} files)`, ...sz(prototype)],
    [`  the same as Vite splits it by itself (${gunner.plain.chunks} files)`, ...sz(gunner.plain.size)],
    ...Object.entries(all.guns).filter(([k]) => k !== 'gunner').map(([k, x]) => [`outlook: ${k}'s model`, ...sz(x.size)]),
    ['outlook: hardware gunner', ...sz(all.hardware.gunner.size)],
    ...Object.entries(all.hardware).filter(([, x]) => x.needsFiles.length).map(([k, x]) => [`outlook: hardware ${k} also loads ${x.needsFiles.join(', ')}`, ...sz(x.needs)]),
  ], ['part', 'minified', 'gzip', 'brotli']));
  if (renderB) {
    console.log(`\nRENDER's entry ${renderB.entry} as Vite splits it (${renderB.files} files, ${sz(renderB.whole).join(' / ')} kB minified / gzip / brotli)`);
    console.log(`  the entry (main bundle): ${sz(renderB.entryChunk.size).join(' / ')}${renderB.entryChunk.three ? '  CONTAINS three.js' : ''}`);
    console.log(`  the engine chunk with what it imports, once: ${sz(renderB.engineOnce.size).join(' / ')}`);
    for (const f of renderB.engineOnce.files) console.log(`    ${f.file}: ${sz(f.size).join(' / ')}${f.three ? ' (three.js)' : ''}`);
    if (renderB.addedOnce) console.log(`  added once for a Gunner (entry, engine, the Gunner and what it loads): ${sz(renderB.addedOnce).join(' / ')}`);
    for (const f of renderB.onDemand) console.log(`  on demand, ${f.what}: ${sz(f.size).join(' / ')}${f.alsoLoads.length ? ' (also loads ' + f.alsoLoads.join(', ') + ')' : ''}`);
  } else console.log(`\nRENDER's entry: not measured (${renderErr ?? 'src/rpg/live/render/index.ts does not stand yet'})`);

  console.log('\nPictures (kB, the WebP files)\n');
  console.log(table([
    ['shared base', kB(baseBoard), kB(basePortrait), ''],
    ['one Gunner combination, no second weapon (mean of 4)', kB(G.comboBoardNoHardware!.mean), kB(G.comboPortraitNoHardware!.mean), `board ${kB(G.comboBoardNoHardware!.min)} to ${kB(G.comboBoardNoHardware!.max)}`],
    ['one Gunner combination with a second weapon (mean of 24)', kB(G.comboBoardWithHardware!.mean), kB(G.comboPortraitWithHardware!.mean), `board ${kB(G.comboBoardWithHardware!.min)} to ${kB(G.comboBoardWithHardware!.max)}`],
    ['a Gunner combination averaged over all 28', kB(avgBoard), kB(avgBoth - avgBoard), ''],
    ...GUNS.map((g) => [`${g} whole: 4 heads, ${per[g].hardwareSets}/24 hardware, ${per[g].portraitLayers}/28 portraits${per[g].complete ? '' : ' (not all baked)'}`, kB(per[g].bytes.board), kB(per[g].bytes.portraits), kB(per[g].bytes.total)]),
    ['all seven as baked today, with the bases', '', '', kB(measuredAll)],
    [`all seven when all baked (${missingHw} sets and ${missingPl} portraits extrapolated)`, '', '', kB(measuredAll + extrapolated)],
    ['  the same by the art guide\'s averages', '', '', kB(measuredAll + guideAll)],
  ], ['', 'board', 'portrait', 'range / total']));
  if (mismatches.length) console.log('\nManifest and files differ:\n  ' + mismatches.join('\n  '));

  console.log('\nA visit (kB, files; expected over every choice of n different combinations)\n');
  console.log(table([...visitsGunner, ...visitsAll].map((x) => [
    `${x.outlook ? 'all guns (outlook)' : 'Gunner'}: ${x.combinations}${x.combinations !== x.combinationsCounted ? ' (all ' + x.combinationsCounted + ')' : ''}`,
    kB(x.baked.board), kB(x.baked.boardAndPortraits), `${x.baked.files} / ${x.baked.filesWithPortraits}`, kB(x.device.code.gzip), kB(x.device.code.brotli), String(x.device.files),
  ]), ['combinations met', 'baked board', 'baked +portraits', 'files', 'device gzip', 'device brotli', 'files']));
  if (realVisits) console.log('\nThe same with RENDER\'s files:\n' + table([...realVisits.gunner, ...realVisits.allGunsOutlook].map((x) => [`${x.outlook ? 'all guns (outlook)' : 'Gunner'}: ${x.combinationsCounted}`, kB(x.device.code.gzip), kB(x.device.code.brotli), String(x.device.files)]), ['combinations met', 'device gzip', 'device brotli', 'files']));
  console.log(`\nDevice rendering downloads less from: Gunner ${be.gunner.gzipBoard} combination(s) (gzip; brotli ${be.gunner.brotliBoard}); all guns ${be.allGunsOutlook.gzipBoard} (brotli ${be.allGunsOutlook.brotliBoard}). The smallest single Gunner on the board, base included: ${kB(smallestBoard)} kB.`);
  console.log(`Kept decoded, all 28 Gunner board sets: ${MB(heads312 + hw312)} MB at 312 px a tile, about ${MB((heads312 + hw312) * k2)} MB at ${PHONE_PPT}; portraits at ${PORTRAIT_PX} px: ${MB(json.cache.keptDecoded.portraits.all28)} MB.`);
  console.log('\n' + sentence);
  console.log(`\nbuilt in ${(buildMs / 1000).toFixed(1)} s; commit ${commit}`);
  if (WRITE) { mkdirSync(dirname(OUT_JSON), { recursive: true }); writeFileSync(OUT_JSON, JSON.stringify(json, null, 1) + '\n'); console.log('wrote ' + relative(ROOT, OUT_JSON)); }
}
function readJson(f: string): { version: string } { return JSON.parse(readFileSync(f, 'utf8')) as { version: string }; }

await main();
