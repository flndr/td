// The bake runner: plans what is missing or out of date, prints what it will cost, and bakes it with several
// pieces at once (a pool of workers, each its own Chromium), resumable at any moment. The owner's guide:
// concept/docs/BAKE_ON_YOUR_MACHINE.md. Typical use (from the repository's root folder):
//
//   bun run bake:check                 is this machine ready? (art/rpg/check.ts)
//   bun run bake:plan                  what would be baked, how long, how many MB, which renderer (bakes nothing)
//   bun run bake                       bake it; Ctrl-C stops (finished pieces stay; start again to go on)
//
// Options (after `bun run bake` or `bun run bake:plan`):
//   --workers N            pieces at once (default from cores and memory; the plan prints it)
//   --gpu                  render with the machine's graphics chip instead of software (SwiftShader)
//     --angle <backend>    metal (macOS), d3d11 (Windows), vulkan or gl (Linux): default for the system
//     --headed             a visible Chromium window per worker (if headless falls back to software)
//   --rebake-all           bake again every piece that was not made with this run's renderer (uniform art)
//   --facings 16|32|64     facings of tower heads and their hardware (default 16, today's)
//   --facings-for railgun=64,gunner/precision=32   per weapon or per head (hardware follows its head)
//   --weapons a,b --specs a,b --secondaries a,b --only board,hardware,portrait   a part of the roster
//   --max N                stop after N pieces       --out <dir>   a trial: write under <dir>, not the repository
//   --unit-facings N|x2 --unit-frames N [--kinds grunt,swarm]   enemy options (art/rpg/world): see the plan
//   --options              print only the cost table of the options
// Each piece is one call of art/rpg/bake.ts (or art/rpg/world/bake.ts); a piece is written only when every frame
// is good, files are renamed into place (records last), and the manifest is rewritten once at the end.
import { existsSync, readFileSync, writeFileSync, readdirSync, appendFileSync, mkdirSync, statSync } from 'fs';
import { join, resolve } from 'path';
import { ROOT, STATE, REF_BENCH, lockOrExit, rendererChoice, describeChoice, defaultWorkers, machine, hms, mb, recover, rendererClass, ASSUMED_OLD, alive, type RendererInfo } from './bakelib';

const args = process.argv.slice(2);
const val = (n: string, d: string | null = null) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const list = (n: string) => (val(n) ? val(n)!.split(',').map((s) => s.trim()).filter(Boolean) : null);
const PLAN_ONLY = args.includes('--plan') || args.includes('--dry-run');
const OUT = val('--out') ? resolve(val('--out')!) : ROOT;
const CACHE = join(OUT, 'art/rpg/.cache');
const choice = rendererChoice(args);
const WORKERS = Number(val('--workers', '0')) || defaultWorkers(choice.gpu);
const REBAKE_ALL = args.includes('--rebake-all');
const BASE_FACINGS = Number(val('--facings', '16'));
if (![16, 32, 64].includes(BASE_FACINGS)) { console.log('--facings must be 16, 32 or 64'); process.exit(2); }
const FACINGS_FOR: Record<string, number> = Object.fromEntries((list('--facings-for') ?? []).map((kv) => { const [k, v] = kv.split('='); return [k, Number(v)]; }));
for (const [k, v] of Object.entries(FACINGS_FOR)) if (![16, 32, 64].includes(v)) { console.log(`--facings-for ${k}=${v}: facings must be 16, 32 or 64`); process.exit(2); }
const facingsOf = (weapon: string, spec: string) => FACINGS_FOR[`${weapon}/${spec}`] ?? FACINGS_FOR[weapon] ?? BASE_FACINGS;

/** Reference times (s) of one piece, one at a time, in software (SwiftShader) on the cloud container the art was
 *  baked in so far (4 cores): heads and hardware at 16 facings, portraits per layer. Scaled by facings and by the
 *  machine's speed measure (bake:check --bench, REF_BENCH in bakelib.ts). */
const EST = { base: 45, head: 135, hardware: 140, portraitHead: 55, portraitHw: 50 };
/** Speed-up of several workers measured on that container (4 cores, software): see the README, section 5. */
const REF_PARALLEL: Record<number, number> = { 1: 1, 2: 1.9, 4: 3.0 };

const LOGDIR = join(STATE, 'logs');
const RUNLOG = join(STATE, 'bake.log');
const readJson = (f: string) => { try { return JSON.parse(readFileSync(join(CACHE, f), 'utf8')); } catch { return null; } };
const imgOk = (img?: string) => !!img && existsSync(join(OUT, 'public', img));
const tty = !!process.stdout.isTTY;
function log(msg: string) {
  const line = `${new Date().toISOString().slice(0, 19).replace('T', ' ')}  ${msg}`;
  if (tty && progressShown) { process.stdout.write('\r\x1b[K'); progressShown = false; }
  console.log(msg);
  if (!PLAN_ONLY) { mkdirSync(STATE, { recursive: true }); appendFileSync(RUNLOG, line + '\n'); }
}
let progressShown = false;

// ---------------------------------------------------------------------------------------------- the registry
interface Info { weapons: Record<string, string[]>; secondaries: string[]; boardVersion: number; portraitVersion: number; fps: Record<string, string> }
function bakeTs(rest: string[], env: Record<string, string> = {}) {
  return Bun.spawnSync(['bun', join(ROOT, 'art/rpg/bake.ts'), ...rest], { cwd: ROOT, env: { ...process.env, ...env } });
}
function jsonLine(out: string): string | null { const l = out.split("\n").find((x) => x.startsWith("json: ")); return l ? l.slice(6) : null; }
function info(): Info {
  const r = bakeTs(['run', '/art/rpg/fingerprint.js', 'info', '{}'], { BFG_BAKE_GPU: '' });
  const j = jsonLine(r.stdout.toString());
  if (!j) throw new Error('could not read the art registry:\n' + r.stdout.toString() + r.stderr.toString());
  return JSON.parse(j);
}
/** Start Chromium with this run's renderer once and ask what WebGL runs on. */
function probeRenderer(): RendererInfo | { error: string } {
  const r = bakeTs(['run', '/art/rpg/boardn.js', 'rendererInfo', '{}', ...rendererArgs()], { BFG_BAKE_GPU: '' });
  const j = jsonLine(r.stdout.toString());
  if (!j) return { error: (r.stdout.toString() + r.stderr.toString()).split('\n').filter(Boolean).slice(-6).join('\n') };
  return JSON.parse(j);
}
function rendererArgs() { return choice.gpu ? ['--gpu', ...(choice.angle ? ['--angle', choice.angle] : []), ...(choice.headed ? ['--headed'] : [])] : []; }

// ---------------------------------------------------------------------------------------------- the plan
type Kind = 'base' | 'head' | 'hardware' | 'portrait' | 'unit';
interface Job { id: string; kind: Kind; weapon?: string; spec?: string; secondary?: string; facings?: number; portraitHead?: boolean; portraitSecs?: string[]; boardBase?: boolean; portraitBase?: boolean; unit?: string; unitFacings?: number; unitFrames?: number; why: string; est: number }
interface Kept { key: string; renderer: string }

function plan(I: Info, thisClass: string) {
  const kinds = list('--only') ?? ['board', 'hardware', 'portrait'];
  const weapons = (list('--weapons') ?? Object.keys(I.weapons)).filter((w) => I.weapons[w]);
  const secs = (list('--secondaries') ?? I.secondaries).filter((s) => I.secondaries.includes(s));
  const specsOnly = list('--specs');
  const specsOf = (w: string) => I.weapons[w].filter((s) => !specsOnly || specsOnly.includes(s));
  const kept: Kept[] = [];
  const sameRenderer = (e: any) => !REBAKE_ALL || rendererClass(e?.renderer) === thisClass;
  const reason = (e: any, key: string, pv: number, img?: string, nf?: number) => !e ? 'missing' : !imgOk(img) ? 'image missing'
    : !e.fp ? 'baked before fingerprints, not known current' : e.pv !== pv ? `pipeline v${e.pv} -> v${pv}` : e.fp !== I.fps[key] ? 'model changed'
    : nf !== undefined && (e.facings ?? 16) !== nf ? `${e.facings ?? 16} -> ${nf} facings` : !sameRenderer(e) ? `renderer ${rendererClass(e.renderer)} -> ${thisClass}` : '';
  const jobs: Job[] = [];
  const keep = (key: string, e: any) => kept.push({ key, renderer: rendererClass(e?.renderer) });
  // the shared base
  const bb = readJson('board-base.json'), pb = readJson('portrait-base.json');
  const rb = reason(bb, 'base', I.boardVersion, bb?.image), rp = reason(pb, 'base', I.portraitVersion, pb?.image);
  const doB = kinds.includes('board') && !!rb, doP = kinds.includes('portrait') && !!rp;
  if (doB || doP) jobs.push({ id: 'base', kind: 'base', boardBase: doB, portraitBase: doP, why: [doB ? 'board ' + rb : '', doP ? 'portrait ' + rp : ''].filter(Boolean).join(', '), est: (doB ? 8 : 0) + (doP ? 37 : 0) });
  if (!doB && bb) keep('board base', bb); if (!doP && pb) keep('portrait base', pb);
  for (const w of weapons) {
    for (const spec of specsOf(w)) {
      const key = `${w}/${spec}`, nf = facingsOf(w, spec);
      const h = readJson(`board-head-${w}-${spec}.json`)?.entry;
      const r = reason(h, key, I.boardVersion, h?.image, nf) || (h && !imgOk(h.shadowImage) ? 'shadow image missing' : '');
      if (kinds.includes('board') && r) jobs.push({ id: `head ${key}`, kind: 'head', weapon: w, spec, facings: nf, why: r, est: EST.head * nf / 16 });
      else if (h) keep(key, h);
    }
    for (const s of secs) for (const spec of specsOf(w)) {
      if (s === w) continue;
      const key = `${w}/${spec}+${s}`, nf = facingsOf(w, spec);
      const e = readJson(`board-hw-${w}-${spec}+${s}.json`)?.entry;
      const r = reason(e, key, I.boardVersion, e?.image, nf) || (e && !imgOk(e.shadowImage) ? 'shadow image missing' : '');
      if (kinds.includes('hardware') && r) jobs.push({ id: `hardware ${key}`, kind: 'hardware', weapon: w, spec, secondary: s, facings: nf, why: r, est: EST.hardware * nf / 16 });
      else if (e) keep(key, e);
    }
    if (kinds.includes('portrait')) for (const spec of specsOf(w)) {
      const arr: any[] = readJson(`portrait-${w}-${spec}.json`) ?? [];
      const get = (k: string) => arr.find((e) => e.key === k);
      const hk = `${w}/${spec}`, he = get(hk);
      const rh = reason(he, hk, I.portraitVersion, he?.image);
      if (!rh) keep('portrait ' + hk, he);
      const secOld: string[] = [];
      for (const s of secs.filter((x) => x !== w)) { const e = get(`${hk}+${s}`); if (reason(e, `${hk}+${s}`, I.portraitVersion, e?.image)) secOld.push(s); else keep(`portrait ${hk}+${s}`, e); }
      if (rh || secOld.length) jobs.push({ id: `portrait ${hk}`, kind: 'portrait', weapon: w, spec, portraitHead: !!rh, portraitSecs: secOld, why: [rh ? 'head ' + rh : '', secOld.length ? `hardware ${secOld.join(',')}` : ''].filter(Boolean).join(', '), est: (rh ? EST.portraitHead : 0) + secOld.length * EST.portraitHw });
    }
  }
  return { jobs, kept };
}

function command(j: Job): string[] {
  const b = ['bun', join(ROOT, 'art/rpg/bake.ts')];
  const tail = ['--no-manifest', ...(OUT !== ROOT ? ['--out', OUT] : []), ...rendererArgs()];
  if (j.kind === 'base') return [...b, 'base', ...(j.boardBase && !j.portraitBase ? ['--board-only'] : !j.boardBase ? ['--portrait-only'] : []), ...tail];
  if (j.kind === 'head') return [...b, 'weapon', j.weapon!, '--only', j.spec!, '--secondary', 'none', '--no-portraits', '--facings', String(j.facings), ...tail];
  if (j.kind === 'hardware') return [...b, 'weapon', j.weapon!, '--only', j.spec!, '--secondary', j.secondary!, '--no-portraits', '--facings', String(j.facings), ...tail];
  if (j.kind === 'unit') return ['bun', join(ROOT, 'art/rpg/world/bake.ts'), WORLD_BOSS.includes(j.unit!) ? 'boss' : 'unit', j.unit!, '--facings', String(j.unitFacings), '--frames', String(j.unitFrames), ...rendererArgs()];
  const secs = [...(j.portraitHead ? ['none'] : []), ...(j.portraitSecs ?? [])];
  return [...b, 'weapon', j.weapon!, '--only', j.spec!, '--secondary', secs.join(','), '--portraits-only', ...tail];
}

// ---------------------------------------------------------------------------------------------- costs
/** pack.js's shelf packing, on frame sizes only: the atlas size a set of frames will need. */
function packSize(sizes: number[][], maxW: number, gap = 1) {
  const list = sizes.map((p, i) => ({ w: p[0], h: p[1], i })).sort((a, b) => (b.h - a.h) || (a.i - b.i));
  let W = Math.min(maxW, Math.max(...list.map((e) => e.w)) + gap * 2);
  const area = list.reduce((s, e) => s + (e.w + gap) * (e.h + gap), 0);
  W = Math.min(maxW, Math.max(W, Math.ceil(Math.sqrt(area * 1.15) / 4) * 4));
  let x = gap, y = gap, rowH = 0;
  for (const e of list) { if (x + e.w + gap > W) { x = gap; y += rowH + gap; rowH = 0; } x += e.w + gap; rowH = Math.max(rowH, e.h); }
  return [W, y + rowH + gap];
}
/** Frame sizes at n facings from the 16 we have: each frame stands for the n / 16 facings around it. */
const framesAt = (frames: number[][], n: number) => frames.flatMap((f) => Array(n / 16).fill([f[2], f[3]]));
interface Measures { head: Record<string, { bytes: number; frames: number[][]; shadows: number[][] }>; hw: Record<string, { bytes: number; frames: number[][]; shadows: number[][] }>; portraitHead: number; portraitHw: number; nPortraitHead: number; nPortraitHw: number }
function measures(): Measures {
  const m: Measures = { head: {}, hw: {}, portraitHead: 0, portraitHw: 0, nPortraitHead: 0, nPortraitHw: 0 };
  const dir = join(ROOT, 'art/rpg/.cache');   // always the repository's pieces: they are the measure
  const size = (img: string) => { try { return statSync(join(ROOT, 'public', img)).size; } catch { return 0; } };
  for (const f of existsSync(dir) ? readdirSync(dir) : []) {
    if (!f.endsWith('.json')) continue;
    const d = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    if (f.startsWith('board-head-') || f.startsWith('board-hw-')) {
      const e = d.entry, nf = e.facings ?? 16;
      const per16 = (size(e.image) + size(e.shadowImage)) * 16 / nf;
      // frames of a bake at more facings are thinned back to 16 for the measure
      const thin = (a: number[][]) => a.filter((_, i) => i % (nf / 16) === 0);
      (f.startsWith('board-head-') ? m.head : m.hw)[d.key] = { bytes: per16, frames: thin(e.frames), shadows: thin(e.shadows) };
    } else if (f.startsWith('portrait-') && Array.isArray(d)) for (const e of d) {
      const b = size(e.image); if (!b) continue;
      if (e.key.includes('+')) { m.portraitHw += b; m.nPortraitHw++; } else { m.portraitHead += b; m.nPortraitHead++; }
    }
  }
  return m;
}
const avg = (a: number[]) => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
/** Bytes, files and atlas sizes of one board piece at n facings (from its own 16-facing bake, or its head's, or the average). */
function boardCost(M: Measures, kind: 'head' | 'hardware', key: string, n: number) {
  const headKey = key.split('+')[0];
  const src = kind === 'head' ? M.head[key] : M.hw[key] ?? Object.entries(M.hw).filter(([k]) => k.startsWith(headKey + '+')).map(([, v]) => v)[0] ?? M.head[headKey];
  const fallbackBytes = avg(Object.values(kind === 'head' ? M.head : M.hw).map((v) => v.bytes));
  const bytes = (src?.bytes ?? fallbackBytes) * n / 16;
  const [w, h] = src ? packSize(framesAt(src.frames, n), 4096) : [0, 0];
  const [sw, sh] = src ? packSize(framesAt(src.shadows, n), 2048) : [0, 0];
  return { bytes, files: 2, atlas: [w, h], shadowAtlas: [sw, sh] };
}
function speedFactor(): { f: number; how: string } {
  const b = join(STATE, 'bench.json');
  if (existsSync(b)) {
    const d = JSON.parse(readFileSync(b, 'utf8'));
    const mine = d[rendererClassOfChoice()] ?? null;
    if (mine) return { f: mine.secondsPerFacing / REF_BENCH, how: `measured here (bake:check --bench: ${mine.secondsPerFacing.toFixed(2)} s a facing, the reference ${REF_BENCH} s)` };
  }
  return { f: 1, how: `the reference machine's times (cloud container, 4 cores, software); run \`bun run bake:check --bench${choice.gpu ? ' --gpu' : ''}\` once and the plan uses this machine's own measure` };
}
function rendererClassOfChoice() { return choice.gpu ? 'gpu' : 'software'; }
function parallel(w: number) {
  if (REF_PARALLEL[w]) return REF_PARALLEL[w];
  // beyond what was measured: each worker beyond 4 adds 70 % of one (a strong machine has the cores for it)
  return w <= 4 ? 1 + (w - 1) * 0.67 : 3 + (w - 4) * 0.7;
}

// ---------------------------------------------------------------------------------------------- the world (enemies)
const WORLD_CACHE = join(ROOT, 'art/rpg/world/.cache');
const WORLD_BOSS = ['harvester', 'leviathan', 'aegis', 'hive', 'overlord', 'colossus'];
/** Bosses baked by next/bosses.js bakeBoss: their facing count is fixed in that file (8); frames can change. */
const BOSS_FIXED_FACINGS = ['leviathan', 'aegis', 'hive', 'overlord', 'colossus'];
function worldUnits() {
  const out: { id: string; boss: boolean; facings: number; frames: number; seconds: number; bytes: number; atlas: number[]; ss: number; renderer: RendererInfo | null }[] = [];
  if (!existsSync(WORLD_CACHE)) return out;
  for (const f of readdirSync(WORLD_CACHE).sort()) {
    const m = f.match(/^(unit|boss)-(.+)\.json$/); if (!m) continue;
    const d = JSON.parse(readFileSync(join(WORLD_CACHE, f), 'utf8'));
    const size = (img: string | null) => { try { return img ? statSync(join(ROOT, 'public', img)).size : 0; } catch { return 0; } };
    out.push({ id: m[2], boss: m[1] === 'boss', facings: d.facings, frames: d.frames, seconds: d.seconds ?? 60, bytes: size(d.image) + size(d.shadowImage), atlas: d.atlas ?? [0, 0], ss: d.ss, renderer: d.renderer ?? null });
  }
  return out;
}
function unitWant(u: { id: string; facings: number; frames: number }) {
  const f = val('--unit-facings'), fr = val('--unit-frames');
  let facings = u.facings, frames = u.frames;
  if (f) facings = f.startsWith('x') ? u.facings * Number(f.slice(1)) : Math.max(u.facings, Number(f));
  if (BOSS_FIXED_FACINGS.includes(u.id)) facings = u.facings;
  if (fr && u.frames > 1) frames = Number(fr);
  return { facings, frames };
}
function unitCost(u: ReturnType<typeof worldUnits>[number], facings: number, frames: number) {
  const r = (facings * frames) / (u.facings * u.frames);
  // the atlas grows with the frame count; its side with the square root (the packer keeps it about square)
  const side = Math.round(Math.max(u.atlas[0], u.atlas[1]) * Math.sqrt(r));
  return { seconds: u.seconds * r, bytes: u.bytes * r, side, decodedMB: u.atlas[0] * u.atlas[1] * 4 * r / 1048576 };
}

// ---------------------------------------------------------------------------------------------- printing
function costTable(I: Info, jobs: Job[], M: Measures, sf: number) {
  const rows: string[] = [];
  const pad = (s: string, n: number) => s.padEnd(n);
  rows.push('Tower facings: what each option costs (board heads and hardware; portraits do not change)');
  rows.push(`  ${pad('facings', 9)}${pad('the pieces of this plan', 46)}${pad('every board piece again (28 heads, 168 sets)', 46)}largest atlas`);
  const allHw: [string, string][] = [];
  for (const w of Object.keys(I.weapons)) for (const s of I.weapons[w]) for (const x of I.secondaries) if (x !== w) allHw.push([`${w}/${s}+${x}`, `${w}/${s}`]);
  for (const n of [16, 32, 64]) {
    let tRun = 0, bRun = 0, fRun = 0, tAll = 0, bAll = 0, big: [number, string] = [0, ''], over: string[] = [];
    const see = (key: string, c: ReturnType<typeof boardCost>) => { const s = Math.max(...c.atlas); if (s > big[0]) big = [s, key]; if (s > 4096 && !over.includes(key.split('+')[0])) over.push(key.split('+')[0]); };
    for (const j of jobs) {
      if (j.kind === 'head' || j.kind === 'hardware') { const key = j.kind === 'head' ? `${j.weapon}/${j.spec}` : `${j.weapon}/${j.spec}+${j.secondary}`; const c = boardCost(M, j.kind, key, n); tRun += (j.kind === 'head' ? EST.head : EST.hardware) * n / 16; bRun += c.bytes; fRun += 2; }
      else { tRun += j.est; if (j.kind === 'portrait') { bRun += (j.portraitHead ? M.portraitHead / Math.max(1, M.nPortraitHead) : 0) + (j.portraitSecs?.length ?? 0) * M.portraitHw / Math.max(1, M.nPortraitHw); fRun += (j.portraitHead ? 1 : 0) + (j.portraitSecs?.length ?? 0); } }
    }
    for (const w of Object.keys(I.weapons)) for (const s of I.weapons[w]) { const c = boardCost(M, 'head', `${w}/${s}`, n); tAll += EST.head * n / 16; bAll += c.bytes; see(`${w}/${s}`, c); }
    for (const [k] of allHw) { const c = boardCost(M, 'hardware', k, n); tAll += EST.hardware * n / 16; bAll += c.bytes; see(k, c); }
    const nHeads = Object.values(I.weapons).flat().length;
    const w = WORKERS, par = parallel(w);
    const t = (s: number) => `${hms(s * sf / par)} with ${w}`;
    rows.push(`  ${pad(String(n), 9)}${pad(`${t(tRun)}, ${fRun} files, ${mb(bRun)}`, 46)}${pad(`${t(tAll)}, ${(nHeads + allHw.length) * 2} files, ${mb(bAll)}`, 46)}${big[0]} px (${big[1]})${over.length ? `; OVER 4096: ${over.join(', ')} (bake those with fewer facings: --facings-for)` : ''}`);
  }
  rows.push('  (times: estimates with the workers named; MB on disk; portraits never change with facings and are not in the second');
  rows.push('   column; a different facing count means every board piece again, for uniform towers. "largest atlas": the longer side of the largest');
  rows.push('   colour atlas, from the frame sizes of the pieces baked so far; every atlas must stay at or under 4096 px.)');
  // per head at 64 facings: which guns fit
  const heads = Object.keys(M.head).sort();
  const fit = heads.map((k) => { const s32 = Math.max(...boardCost(M, 'head', k, 32).atlas), s64 = Math.max(...boardCost(M, 'head', k, 64).atlas); return { k, s32, s64 }; });
  const tight = fit.filter((x) => x.s64 > 3600).map((x) => `${x.k} ${x.s64}`);
  if (tight.length) rows.push(`  Heads whose 64-facing atlas is near or over 4096 px: ${tight.join(', ')} (hardware sets on them alike).`);
  return rows;
}
function worldTable(sf: number) {
  const U = worldUnits(); if (!U.length) return [];
  const rows = ['Enemies (art/rpg/world): what more walk frames and facings cost (bakes once; the game draws them only after its renderer reads them)'];
  const combos: [string, (u: typeof U[number]) => [number, number]][] = [
    ['today', (u) => [u.facings, u.frames]],
    ['facings x2', (u) => [BOSS_FIXED_FACINGS.includes(u.id) ? u.facings : u.facings * 2, u.frames]],
    ['frames 8', (u) => [u.facings, u.frames > 1 ? 8 : 1]],
    ['both', (u) => [BOSS_FIXED_FACINGS.includes(u.id) ? u.facings : u.facings * 2, u.frames > 1 ? 8 : 1]],
  ];
  for (const [name, f] of combos) {
    let t = 0, b = 0, big: [number, string] = [0, ''], over: string[] = [], dec = 0;
    for (const u of U) { const [fa, fr] = f(u); const c = unitCost(u, fa, fr); t += c.seconds; b += c.bytes; dec = Math.max(dec, c.decodedMB); if (c.side > big[0]) big = [c.side, u.id]; if (c.side > 4096) over.push(u.id); }
    rows.push(`  ${name.padEnd(12)} ${hms(t * sf / parallel(WORKERS)).padEnd(14)} ${mb(b).padEnd(9)} ${U.length * 2} files, largest atlas about ${big[0]} px (${big[1]})${over.length ? `, OVER 4096: ${over.join(' ')}` : ''}; largest decoded ${dec.toFixed(0)} MB`);
  }
  rows.push('  (one atlas per kind; a kind over 4096 px must keep today\'s numbers or be split. Bosses of next/bosses.js keep 8 facings: fixed in that file.)');
  return rows;
}

// ---------------------------------------------------------------------------------------------- running
interface Done { job: Job; ok: boolean; seconds: number; bytes: number; files: string[]; errors: string[]; attempts: number }
async function runPool(jobs: Job[], sf: number) {
  const runId = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const logdir = join(LOGDIR, runId); mkdirSync(logdir, { recursive: true });
  const queue = [...jobs].sort((a, b) => b.est - a.est);   // longest first: the last minutes are not one long piece alone
  const total = jobs.length;
  const done: Done[] = [];
  const running = new Map<number, { job: Job; t0: number; proc: ReturnType<typeof Bun.spawn> }>();
  let stopping = false, slot = 0;
  const t0 = Date.now();
  const env = { ...process.env, BFG_BAKE_LOCK: String(process.pid), BFG_BAKE_GPU: JSON.stringify(choice) };
  const progress = () => {
    const ok = done.filter((d) => d.ok).length, bad = done.length - ok;
    const el = (Date.now() - t0) / 1000;
    // wall seconds of one piece per estimated second, from the pieces finished so far (before that: the estimate)
    const fin = done.filter((d) => d.ok);
    const ratio = fin.length ? fin.reduce((s, d) => s + d.seconds, 0) / fin.reduce((s, d) => s + d.job.est, 0) : sf * WORKERS / parallel(WORKERS);
    const work = queue.reduce((s, j) => s + j.est * ratio, 0) + [...running.values()].reduce((s, r) => s + Math.max(0, r.job.est * ratio - (Date.now() - r.t0) / 1000), 0);
    const left = work / Math.max(1, Math.min(WORKERS, queue.length + running.size));
    return `[${done.length}/${total}] ${ok} baked${bad ? `, ${bad} FAILED` : ''}, ${running.size} running; ${hms(el)} so far, about ${hms(left)} left`;
  };
  const showProgress = () => { if (tty) { process.stdout.write('\r\x1b[K' + progress()); progressShown = true; } };
  const ticker = setInterval(() => { if (tty) showProgress(); }, 1000);
  const ticker2 = setInterval(() => { if (!tty) log(progress()); }, 60000);

  const runOne = async (job: Job) => {
    const id = ++slot;
    for (let attempt = 1; attempt <= 2; attempt++) {
      const start = Date.now();
      const p = Bun.spawn(command(job), { cwd: ROOT, env, stdout: 'pipe', stderr: 'pipe' });
      running.set(id, { job, t0: start, proc: p });
      const [o, e] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
      const code = await p.exited;
      running.delete(id);
      const out = o + e;
      writeFileSync(join(logdir, job.id.replace(/[^a-z0-9+_-]+/gi, '_') + (attempt > 1 ? '.retry' : '') + '.log'), command(job).join(' ') + '\n\n' + out);
      const files = out.split('\n').filter((l) => l.startsWith('wrote ')).map((l) => l.slice(6).split(' (')[0]);
      const errors = out.split('\n').filter((l) => /FRAME ERROR|FAILED|GL ERROR|pageerror|CRASHED|^Error|^error:/.test(l) && !/^FAILED: see the errors/.test(l));
      const seconds = (Date.now() - start) / 1000;
      if (code === 0 && !errors.length) {
        const bytes = files.filter((f) => !f.endsWith('.json')).reduce((s, f) => { try { return s + statSync(join(OUT, f)).size; } catch { return s; } }, 0);
        done.push({ job, ok: true, seconds, bytes, files, errors: [], attempts: attempt });
        log(`baked ${job.id} in ${hms(seconds)}${attempt > 1 ? ' (second try)' : ''}`);
        recordTime(job, seconds);
        showProgress();
        return;
      }
      if (stopping) { log(`stopped: ${job.id} (not finished; it is baked again next time)`); return; }
      log(`FAILED ${job.id} (exit ${code}): ${(errors.length ? errors : out.split('\n').filter(Boolean).slice(-3)).slice(0, 3).join(' | ')}`);
      if (attempt === 2) { done.push({ job, ok: false, seconds, bytes: 0, files: [], errors: errors.length ? errors : out.split('\n').filter(Boolean).slice(-3), attempts: 2 }); showProgress(); }
    }
  };
  const stop = (sig: string) => {
    if (stopping) return;
    stopping = true;
    log(`\nstopping (${sig}): the pieces being baked are dropped, finished pieces stay. Start again to go on.`);
    for (const r of running.values()) { try { r.proc.kill('SIGTERM'); } catch { /* gone */ } }
  };
  process.on('SIGINT', () => stop('Ctrl-C'));
  process.on('SIGTERM', () => stop('SIGTERM'));
  const max = Number(val('--max', '0')) || Infinity;
  let started = 0;
  const worker = async () => {
    while (!stopping && queue.length && started < max) { const j = queue.shift()!; started++; await runOne(j); }
  };
  await Promise.all(Array.from({ length: Math.min(WORKERS, jobs.length) }, worker));
  clearInterval(ticker); clearInterval(ticker2);
  if (tty && progressShown) { process.stdout.write('\r\x1b[K'); progressShown = false; }
  return { done, seconds: (Date.now() - t0) / 1000, stopped: stopping, logdir, notStarted: queue.length };
}
function recordTime(job: Job, seconds: number) {
  const f = join(STATE, 'times.json');
  let d: any[] = []; try { d = JSON.parse(readFileSync(f, 'utf8')); } catch { /* first */ }
  d.push({ at: new Date().toISOString(), id: job.id, kind: job.kind, facings: job.facings ?? null, est: job.est, seconds: Math.round(seconds), workers: WORKERS, renderer: rendererClassOfChoice() });
  writeFileSync(f, JSON.stringify(d.slice(-2000)));
}

// ---------------------------------------------------------------------------------------------- main
async function main() {
  const M0 = machine();
  console.log(`Machine: ${M0.os}, ${M0.cores} cores (${M0.cpu}), ${M0.memGB.toFixed(0)} GB memory. Workers: ${WORKERS}${val('--workers') ? ' (--workers)' : ' (from cores and memory; set with --workers N)'}.`);
  console.log(`Renderer asked for: ${describeChoice(choice)}.${OUT !== ROOT ? ` Trial: writing under ${OUT}.` : ''}`);
  if (!PLAN_ONLY) {
    const release = lockOrExit('bake runner (' + args.join(' ') + ')');
    process.on('exit', release);
    const removed = recover(OUT);
    if (removed.length) console.log(`A bake died while writing; these records were removed so the pieces are baked again: ${removed.join(', ')}`);
  }
  const probe = probeRenderer();
  if ('error' in probe) { console.log('Chromium did not start with this renderer:\n' + probe.error + '\nRun `bun run bake:check` (and see the guide).'); process.exit(4); }
  const thisClass = rendererClass(probe);
  console.log(`Chromium renders with: ${probe.kind === 'software' ? 'SOFTWARE' : 'GRAPHICS CHIP'}: ${probe.gl}${probe.half ? ' (16-bit float path)' : ''}.`);
  if (choice.gpu && probe.kind === 'software') console.log('  NOTE: you asked for the graphics chip but Chromium fell back to software. Try --headed, or another --angle (see the guide).');
  const I = info();
  const { jobs: boardJobs, kept } = plan(I, thisClass);
  const jobs: Job[] = [...boardJobs];
  // enemies: when an enemy option is given, or with --rebake-all (enemies made with another renderer); only those
  // named by --kinds if given. Not with --out (an enemy bake publishes into the game at once). The boards are not
  // included: bake them with art/rpg/world/bake.ts board-dark (and board) if wanted.
  if ((val('--unit-facings') || val('--unit-frames') || REBAKE_ALL) && OUT === ROOT && !list('--weapons') && !list('--only')) {
    const only = list('--kinds');
    for (const u of worldUnits()) {
      if (only && !only.includes(u.id)) continue;
      if (u.id === 'brood-egg') continue;
      const w = unitWant(u);
      const other = REBAKE_ALL && rendererClass(u.renderer) !== thisClass;
      if (w.facings !== u.facings || w.frames !== u.frames || other) jobs.push({ id: `${u.boss ? 'boss' : 'unit'} ${u.id}`, kind: 'unit', unit: u.id, unitFacings: w.facings, unitFrames: w.frames, why: w.facings !== u.facings || w.frames !== u.frames ? `${u.facings} x ${u.frames} -> ${w.facings} x ${w.frames} (facings x frames)` : `renderer ${rendererClass(u.renderer)} -> ${thisClass}`, est: unitCost(u, w.facings, w.frames).seconds });
      else kept.push({ key: 'enemy ' + u.id, renderer: rendererClass(u.renderer) });
    }
  }
  const M = measures();
  const sf = speedFactor();
  const est = jobs.reduce((s, j) => s + j.est, 0) * sf.f;
  const par = parallel(Math.max(1, Math.min(WORKERS, jobs.length)));
  if (!args.includes('--options')) {
    console.log(`\n${jobs.length} pieces to bake${jobs.length ? `, about ${hms(est / par)} with ${WORKERS} worker${WORKERS > 1 ? 's' : ''} (${hms(est)} one at a time):` : ': everything is up to date.'}`);
    const byKind = (k: Kind) => jobs.filter((j) => j.kind === k);
    for (const j of [...byKind('base'), ...byKind('head'), ...byKind('hardware'), ...byKind('portrait'), ...byKind('unit')]) {
      const label = j.kind === 'portrait' ? `portrait ${j.weapon}/${j.spec} (${[j.portraitHead ? 'head' : '', ...(j.portraitSecs ?? []).map((s) => '+' + s)].filter(Boolean).join(' ')})` : j.id + (j.facings && j.facings !== 16 ? ` at ${j.facings} facings` : '');
      console.log(`  ${label.padEnd(62)} ~${hms(j.est * sf.f).padEnd(12)} (${j.why})`);
    }
    // uniform art: which renderers made the pieces that stay, and which makes the new ones
    const classes = new Map<string, number>();
    for (const k of kept) classes.set(k.renderer, (classes.get(k.renderer) ?? 0) + 1);
    const mixed = jobs.length > 0 && [...classes.keys()].some((c) => c !== thisClass);
    console.log(`\nRenderers: pieces kept: ${[...classes.entries()].map(([c, n]) => `${n} ${c}`).join(', ') || 'none'}; new pieces: ${jobs.length} ${thisClass}.`);
    if (mixed) console.log(`  MIXED: this run would mix renderers in the art. To make it uniform, add --rebake-all (bakes every piece not made with ${thisClass} again).`);
    else console.log('  Uniform: every piece will come from the same kind of renderer.');
    if (REBAKE_ALL) console.log('  --rebake-all: pieces made with another renderer are in the list above.');
    console.log(`\nTimes are ${sf.how}; ${WORKERS} workers count as ${par.toFixed(1)} times one (measured on 4 cores; a guess beyond).`);
  }
  console.log('');
  for (const r of costTable(I, jobs, M, sf.f)) console.log(r);
  console.log('');
  for (const r of worldTable(sf.f)) console.log(r);
  if (PLAN_ONLY || !jobs.length) return;

  console.log('');
  log(`bake: ${jobs.length} pieces, ${WORKERS} workers, ${describeChoice(choice)}; logs in ${join(LOGDIR)}`);
  const r = await runPool(jobs, sf.f);
  const ok = r.done.filter((d) => d.ok), bad = r.done.filter((d) => !d.ok);
  // the manifest from every finished piece (also after a stop: every written piece is whole)
  if (ok.length && OUT === ROOT) { const m = bakeTs(['manifest']); log(m.stdout.toString().trim()); if (ok.some((d) => d.job.kind === 'unit')) log('enemies: src/rpg/art/world.ts was rewritten by each enemy bake'); }
  if (ok.length && OUT !== ROOT && args.includes('--manifest')) { const m = bakeTs(['manifest', '--out', OUT]); log(m.stdout.toString().trim()); }
  log('');
  log(`Summary: ${ok.length} baked, ${bad.length} failed${r.stopped ? `, stopped by you (${r.notStarted + (jobs.length - r.done.length - r.notStarted)} not done)` : r.notStarted ? `, ${r.notStarted} not started (--max)` : ''}, in ${hms(r.seconds)} with ${WORKERS} workers; renderer ${probe.kind}: ${probe.gl}.`);
  const kinds = new Map<string, number>(); for (const d of ok) kinds.set(d.job.kind, (kinds.get(d.job.kind) ?? 0) + 1);
  if (ok.length) log(`  baked: ${[...kinds.entries()].map(([k, n]) => `${n} ${k}`).join(', ')}; ${ok.reduce((s, d) => s + d.files.filter((f) => !f.endsWith('.json')).length, 0)} images, ${mb(ok.reduce((s, d) => s + d.bytes, 0))} on disk.`);
  for (const d of bad) log(`  FAILED ${d.job.id}: ${d.errors.slice(0, 3).join(' | ')}  (log: ${r.logdir})`);
  if (bad.length) log('  A failed piece keeps its old images (or stays missing). Run the bake again to retry it; if it fails again, send the log above.');
  if (r.stopped || r.notStarted) log('  Start the same command again to go on: finished pieces are not baked again.');
  log(`  Disk: ${mb(dirSize(join(OUT, 'public/art/rpg')))} in public/art/rpg altogether.`);
  if (bad.length) process.exitCode = 1;
  if (r.stopped) process.exitCode = 130;
}
function dirSize(d: string): number { if (!existsSync(d)) return 0; let s = 0; for (const f of readdirSync(d, { withFileTypes: true })) s += f.isDirectory() ? dirSize(join(d, f.name)) : statSync(join(d, f.name)).size; return s; }
void alive; void ASSUMED_OLD;
main().catch((e) => { console.error(e); process.exit(1); });
