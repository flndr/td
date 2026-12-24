// Shared pieces of the art bake (Bun side): where its state lives, the lock that keeps two bakes apart, how
// Chromium is started (software or the machine's graphics chip), the WebP encoder (ImageMagick), and writing files
// so that an interrupted bake never leaves a half-written piece. Used by art/rpg/bake.ts, art/rpg/pool.ts,
// art/rpg/check.ts, art/rpg/queue.ts and art/rpg/world/bake.ts. No path of any one machine: everything is under the
// repository (ignored by git: .bake/) or the system's temporary folder.
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, rmSync, readdirSync, unlinkSync } from 'fs';
import { join, dirname, basename } from 'path';
import { tmpdir, hostname, cpus, totalmem, freemem, platform } from 'os';

export const ROOT = join(import.meta.dir, '../..');
/** State of the bake: lock, logs, measured times. Ignored by git. */
export const STATE = join(ROOT, '.bake');
/** Lab pictures and other scratch output (was a folder of the cloud container). */
export const SCRATCH = join(tmpdir(), 'bfg-bake');

// ------------------------------------------------------------------------------------------------- the lock
/**
 * One bake at a time per repository: a directory created atomically (works on every system, unlike flock), with
 * the owner's process id and host in it. A lock whose process is gone (a crash, a closed terminal) is taken over.
 * A bake started by the pool gets BFG_BAKE_LOCK=<pool pid> in its environment and does not take it again.
 */
const LOCKDIR = join(STATE, 'lock');
export type LockInfo = { pid: number; host: string; started: string; what: string };
export function lockHolder(): LockInfo | null {
  try { return JSON.parse(readFileSync(join(LOCKDIR, 'owner.json'), 'utf8')); } catch { return existsSync(LOCKDIR) ? { pid: 0, host: '?', started: '?', what: '?' } : null; }
}
export function alive(pid: number) { if (!pid) return false; try { process.kill(pid, 0); return true; } catch (e: any) { return e?.code === 'EPERM'; } }
export function acquireLock(what: string): { ok: true; release: () => void } | { ok: false; holder: LockInfo } {
  if (process.env.BFG_BAKE_LOCK && alive(Number(process.env.BFG_BAKE_LOCK))) return { ok: true, release: () => {} };
  mkdirSync(STATE, { recursive: true });
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      mkdirSync(LOCKDIR);
      const me: LockInfo = { pid: process.pid, host: hostname(), started: new Date().toISOString(), what };
      writeFileSync(join(LOCKDIR, 'owner.json'), JSON.stringify(me));
      let released = false;
      const release = () => { if (released) return; released = true; try { rmSync(LOCKDIR, { recursive: true, force: true }); } catch { /* gone */ } };
      process.on('exit', release);
      return { ok: true, release };
    } catch (e: any) {
      if (e?.code !== 'EEXIST') throw e;
      const h = lockHolder();
      // a lock without owner file may be one being created this very moment: wait a little before calling it stale
      if (h && h.pid === 0) { Bun.sleepSync(300); const h2 = lockHolder(); if (h2 && h2.pid === 0) { rmSync(LOCKDIR, { recursive: true, force: true }); continue; } else continue; }
      if (h && (h.host !== hostname() || alive(h.pid))) return { ok: false, holder: h };
      rmSync(LOCKDIR, { recursive: true, force: true });   // stale: its process is gone
    }
  }
  return { ok: false, holder: lockHolder() ?? { pid: 0, host: '?', started: '?', what: '?' } };
}
export function lockOrExit(what: string) {
  const l = acquireLock(what);
  if (!l.ok) {
    console.log(`Another bake is running (process ${l.holder.pid} on ${l.holder.host}, since ${l.holder.started}: ${l.holder.what}).`);
    console.log(`Wait for it to finish, or stop it. If you are sure no bake runs, delete the folder ${LOCKDIR}`);
    process.exit(3);
  }
  return l.release;
}

/** Run fn while holding a short named lock (a directory), waiting for it if another process holds it. For steps
 *  that rewrite shared files (the enemies' world.ts and the removal of unused images) while bakes run side by side. */
export function withMutex<T>(name: string, fn: () => T): T {
  mkdirSync(STATE, { recursive: true });
  const d = join(STATE, name + '.lock');
  for (let i = 0; ; i++) {
    try { mkdirSync(d); writeFileSync(join(d, 'pid'), String(process.pid)); break; } catch (e: any) {
      if (e?.code !== 'EEXIST') throw e;
      let pid = 0; try { pid = Number(readFileSync(join(d, 'pid'), 'utf8')); } catch { /* being created */ }
      if (pid && !alive(pid)) { rmSync(d, { recursive: true, force: true }); continue; }
      if (i > 3000) throw new Error('waited 5 minutes for ' + d + '; delete it if no bake runs');
      Bun.sleepSync(100);
    }
  }
  try { return fn(); } finally { rmSync(d, { recursive: true, force: true }); }
}

// ------------------------------------------------------------------------------------------------- Chromium
export type RendererChoice = { gpu: boolean; angle: string | null; headed: boolean };
/** From the command line: --gpu (the machine's graphics chip), --angle <backend> (metal, d3d11, vulkan, gl, ...),
 *  --headed (a visible browser window, when the headless browser falls back to software). Default: software
 *  (SwiftShader), exactly as every piece so far was baked. The pool hands its choice to its bakes in BFG_BAKE_GPU. */
export function rendererChoice(args: string[]): RendererChoice {
  const v = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
  const env = process.env.BFG_BAKE_GPU ? JSON.parse(process.env.BFG_BAKE_GPU) : null;
  if (env && !args.includes('--gpu') && !args.includes('--software')) return env;
  const gpu = args.includes('--gpu') || !!v('--angle') || args.includes('--headed');
  return { gpu, angle: v('--angle'), headed: args.includes('--headed') };
}
export function defaultAngle() { return platform() === 'darwin' ? 'metal' : platform() === 'win32' ? 'd3d11' : 'vulkan'; }
export function launchOptions(r: RendererChoice, extra: string[] = []) {
  const soft = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  if (!r.gpu) return { args: [...soft, ...extra] };
  const angle = r.angle ?? defaultAngle();
  const args = ['--use-gl=angle', `--use-angle=${angle}`, '--ignore-gpu-blocklist', '--enable-gpu', '--enable-gpu-rasterization'];
  if (angle === 'vulkan') args.push('--enable-features=Vulkan');
  // the full Chromium in its new headless mode (the headless shell has no graphics chip support worth the name)
  return { args: [...args, ...extra], headless: !r.headed, channel: r.headed ? undefined : 'chromium' };
}
export const describeChoice = (r: RendererChoice) => r.gpu ? `graphics chip (ANGLE ${r.angle ?? defaultAngle()}${r.headed ? ', visible window' : ', headless'})` : 'software (SwiftShader)';

/** What a page's WebGL runs on, as recorded in each piece's metadata. */
export type RendererInfo = { kind: 'software' | 'gpu'; gl: string; half: boolean | null };
/** Renderer of pieces baked before renderers were recorded: all of them were baked in software (SwiftShader). */
export const ASSUMED_OLD: RendererInfo = { kind: 'software', gl: 'SwiftShader (assumed: baked before renderers were recorded)', half: false };
/** Two pieces belong together when this is the same: software (any SwiftShader) or the same graphics chip. */
export const rendererClass = (r: RendererInfo | null | undefined) => { const x = r ?? ASSUMED_OLD; return x.kind === 'software' ? 'software' : 'gpu: ' + x.gl; };

// ------------------------------------------------------------------------------------------------- WebP
/** ImageMagick: `magick` (version 7, every system) or `convert` (version 6; never on Windows, where convert.exe is a
 *  disk tool). Returns the command prefix or null. */
let magickCmd: string[] | null | undefined;
export function magick(): string[] | null {
  if (magickCmd !== undefined) return magickCmd;
  const tries: string[][] = [['magick'], ...(platform() === 'win32' ? [] : [['convert']])];
  for (const t of tries) {
    try { const r = Bun.spawnSync([...t, '-version']); if (r.exitCode === 0 && /ImageMagick/.test(r.stdout.toString())) return (magickCmd = t); } catch { /* not there */ }
  }
  return (magickCmd = null);
}
export function magickVersion(): { im: string; webp: string | null } | null {
  const m = magick(); if (!m) return null;
  const v = Bun.spawnSync([...m, '-version']).stdout.toString().split('\n')[0].replace(/^Version:\s*/, '');
  const f = Bun.spawnSync([...m, '-list', 'format']).stdout.toString().split('\n').find((l) => /^\s*WEBP/.test(l));
  return { im: v, webp: f ? (f.match(/libwebp[^)]*/)?.[0] ?? 'yes') : null };
}
/** WebP settings of every shipped image: colour quality 95, lossless alpha (shadows: alpha quality 60). */
export const WEBP = { quality: 95, alphaQuality: 100, method: 6 };
/** PNG bytes -> WebP file (written as `out`, which should be a staging path). Returns an error text or null. */
export function encodeWebp(png: Buffer, out: string, shadow: boolean): string | null {
  const m = magick();
  if (!m) return 'ImageMagick not found (run bun run bake:check)';
  const tmp = out + '.png';
  writeFileSync(tmp, png);
  const aq = shadow ? 60 : WEBP.alphaQuality;
  const r = Bun.spawnSync([...m, tmp, '-quality', String(WEBP.quality), '-define', `webp:alpha-quality=${aq}`, '-define', `webp:method=${WEBP.method}`, '-define', 'webp:exact=false', 'webp:' + out]);
  try { unlinkSync(tmp); } catch { /* gone */ }
  return r.exitCode === 0 ? null : r.stderr.toString() || 'exit ' + r.exitCode;
}

// ------------------------------------------------------------------------------------------------- safe writing
/**
 * A piece is written in two steps: every file into a staging folder beside its target (same disk, so a rename is
 * atomic), then renamed into place, images first and the cache entry (the piece's record) last. While renaming, a
 * journal lists the targets; if the bake dies in that instant, the next run finds the journal and removes the
 * record, so the piece is simply baked again. Ctrl-C and the pool's stop wait for the renames to finish.
 */
export class Stage {
  dir: string; out: string; files: { staged: string; target: string; record: boolean }[] = [];
  constructor(out: string) { this.out = out; this.dir = join(out, '.bake', 'stage', `${process.pid}-${Date.now()}`); mkdirSync(this.dir, { recursive: true }); }
  path(target: string) { const p = join(this.dir, String(this.files.length) + '-' + basename(target)); return p; }
  add(target: string, staged: string, record = false) { this.files.push({ staged, target, record }); }
  commit() {
    const journal = join(this.out, '.bake', `commit-${process.pid}.json`);
    writeFileSync(journal, JSON.stringify(this.files.filter((f) => f.record).map((f) => f.target)));
    committing = true;
    try {
      const order = [...this.files.filter((f) => !f.record), ...this.files.filter((f) => f.record)];
      for (const f of order) { mkdirSync(dirname(f.target), { recursive: true }); renameRetry(f.staged, f.target); }
      unlinkSync(journal);
    } finally { committing = false; this.discard(); if (stopAfterCommit) process.exit(stopAfterCommit); }
  }
  discard() { try { rmSync(this.dir, { recursive: true, force: true }); } catch { /* gone */ } }
}
function renameRetry(a: string, b: string) {
  for (let i = 0; ; i++) {
    try { renameSync(a, b); return; } catch (e) { if (i >= 20) throw e; Bun.sleepSync(100); }   // Windows: a reader may hold the file a moment
  }
}
let committing = false, stopAfterCommit = 0;
/** Exit on SIGINT / SIGTERM, but never in the middle of a commit. */
export function exitSafely(code: number, onExit?: () => void) {
  if (committing) { stopAfterCommit = code; return; }
  onExit?.();
  process.exit(code);
}
/** Clean up after a bake that died: staging folders of dead processes, and the records named by a journal that
 *  was not finished (those pieces become missing and are baked again). Returns the records removed. */
export function recover(out: string): string[] {
  const d = join(out, '.bake'), removed: string[] = [];
  if (!existsSync(d)) return removed;
  for (const f of readdirSync(d)) {
    const m = f.match(/^commit-(\d+)\.json$/);
    if (m && !alive(Number(m[1]))) {
      try { for (const t of JSON.parse(readFileSync(join(d, f), 'utf8'))) { if (existsSync(t)) { unlinkSync(t); removed.push(t); } } } catch { /* unreadable: drop */ }
      unlinkSync(join(d, f));
    }
  }
  const st = join(d, 'stage');
  if (existsSync(st)) for (const f of readdirSync(st)) { const pid = Number(f.split('-')[0]); if (!alive(pid)) rmSync(join(st, f), { recursive: true, force: true }); }
  return removed;
}

// ------------------------------------------------------------------------------------------------- the machine
export function machine() {
  const c = cpus();
  return { os: `${platform()} ${process.arch}`, cores: c.length, cpu: c[0]?.model?.trim() ?? '?', memGB: totalmem() / 2 ** 30, freeGB: freemem() / 2 ** 30 };
}
/** Workers for this machine. In software at most 4: the software renderer spreads one piece over every core, so
 *  more pieces at once only get in each other's way (measured on 24 cores, 24 December 2026: 24 workers finished
 *  nothing in ten minutes at a load of 300; 4 workers baked 41 pieces in 25 minutes). At most 8 with the graphics
 *  chip (shared by all), at most one per 2 GB of memory (a worker's Chromium peaks near 1.5 GB), at least 1. */
export function defaultWorkers(gpu: boolean) {
  const m = machine();
  const byMem = Math.max(1, Math.floor(m.memGB / 2));
  return Math.max(1, Math.min(m.cores, byMem, gpu ? 8 : 4));
}
export const hms = (s: number) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return h ? `${h} h ${String(m).padStart(2, '0')} min` : m ? `${m} min ${String(x).padStart(2, '0')} s` : `${x} s`; };
export const mb = (b: number) => (b / 1048576).toFixed(1) + ' MB';
/** Seconds of one board facing of gunner/plain (bake:check --bench) on the cloud container where the art was baked
 *  so far (4 cores, software, measured idle on 14 December 2026). The plan scales its reference times by a machine's
 *  own measure against this. */
export const REF_BENCH = 6.6;
