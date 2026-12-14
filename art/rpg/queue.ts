// Bake queue for the tower RPG art: bakes everything the manifest lacks or has out of date, in a priority order,
// ONE piece at a time (each bake takes the repository's bake lock itself, so other bakes interleave), checking every frame
// (art/rpg/bake.ts exits 1 on a missing or empty frame; the queue retries once, then logs the failure and goes on).
//
//   bun art/rpg/queue.ts --dry-run                        list what would be baked, with estimated times
//   bun art/rpg/queue.ts                                  bake it (hours when the secondary kits exist)
//   options:
//     --weapons gunner,cannon,...    weapon priority (default: tower.js order); weapons not listed are skipped
//     --secondaries arc,beam,...     secondary priority (default: every module in tower.js); others skipped
//                                    (a name that is no module, e.g. none, skips all hardware)
//     --specs plain,rapid,...        only these heads of each weapon (default all; a proof set)
//     --only board|hardware|portrait (comma list) piece kinds to consider (default all)
//     --by weapon|kind               order: per weapon (heads, hardware, portraits) or all heads first, then all
//                                    hardware, then all portraits (default weapon)
//     --max N                        stop after N jobs        --log <file>    progress log (default below)
//   bun art/rpg/queue.ts stamp --keys a,b|--all-board [--except a,b]
//                                  mark existing board pieces as up to date WITHOUT baking (writes their current
//                                  fingerprint into the cache): only when you know the images match the models.
//
// Up to date = the cached piece has the model's current fingerprint (art/rpg/fingerprint.js) and the current
// pipeline version (BOARD_VERSION / PORTRAIT_VERSION), and its images exist. Stop it at any time (Ctrl-C or kill):
// a job that was cut off left the old piece in place and is simply done again on the next start. Only one queue
// runs at a time (a pid file guards it). Run from the repository's root folder.
// The bake runner art/rpg/pool.ts (`bun run bake`) does the same with several pieces at once, more facings, the
// graphics chip and a cost plan; this queue stays for baking one piece after another at default settings.
import { existsSync, readFileSync, writeFileSync, readdirSync, appendFileSync, mkdirSync, unlinkSync } from 'fs';
import { join, dirname } from 'path';
import { STATE } from './bakelib';

const ROOT = join(import.meta.dir, '../..');
const PIDFILE = join(ROOT, 'art/rpg/.cache/queue.pid');
const args = process.argv.slice(2);
const val = (n: string, d: string | null = null) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const list = (n: string) => (val(n) ? val(n)!.split(',').filter(Boolean) : null);
const LOG = val('--log', join(STATE, 'queue.log'))!;
const CACHE = join(ROOT, 'art/rpg/.cache');
/** Measured bake times (s), for estimates. */
const EST = { base: 45, head: 135, hardware: 140, portraitHead: 55, portraitHw: 50 };

function log(msg: string) {
  const line = `${new Date().toISOString().slice(0, 19).replace('T', ' ')}  ${msg}`;
  console.log(line);
  mkdirSync(dirname(LOG), { recursive: true });
  appendFileSync(LOG, line + '\n');
}
const readJson = (f: string) => { try { return JSON.parse(readFileSync(join(CACHE, f), 'utf8')); } catch { return null; } };
const imgOk = (img?: string) => !!img && existsSync(join(ROOT, 'public', img));

interface Info { weapons: Record<string, string[]>; secondaries: string[]; boardVersion: number; portraitVersion: number; fps: Record<string, string> }
function info(): Info {
  const r = Bun.spawnSync(['bun', 'art/rpg/bake.ts', 'run', '/art/rpg/fingerprint.js', 'info', '{}'], { cwd: ROOT });
  const line = r.stdout.toString().split('\n').find((l) => l.startsWith('json: '));
  if (!line) throw new Error('could not read the art registry:\n' + r.stdout.toString() + r.stderr.toString());
  return JSON.parse(line.slice(6));
}

type Job = { kind: 'base' | 'head' | 'hardware' | 'portrait'; weapon?: string; spec?: string; secondary?: string; portraitHead?: boolean; portraitSecs?: string[]; boardBase?: boolean; portraitBase?: boolean; why: string };

function plan(I: Info): Job[] {
  const kinds = list('--only') ?? ['board', 'hardware', 'portrait'];
  const weapons = (list('--weapons') ?? Object.keys(I.weapons)).filter((w) => I.weapons[w]);
  const secs = (list('--secondaries') ?? I.secondaries).filter((s) => I.secondaries.includes(s));
  const specsOnly = list('--specs');
  const specsOf = (w: string) => I.weapons[w].filter((s) => !specsOnly || specsOnly.includes(s));
  const fresh = (e: any, key: string, pv: number) => e && e.fp === I.fps[key] && e.pv === pv;
  const why = (e: any, key: string, pv: number, img?: string) => !e ? 'missing' : !imgOk(img) ? 'image missing' : !e.fp ? 'baked before fingerprints, not known current' : e.pv !== pv ? `pipeline v${e.pv} -> v${pv}` : e.fp !== I.fps[key] ? 'model changed' : '';
  const jobs: Record<string, Job[]> = { board: [], hardware: [], portrait: [] };
  // the shared base first
  const bb = readJson('board-base.json'), pb = readJson('portrait-base.json');
  const bOk = fresh(bb, 'base', I.boardVersion) && imgOk(bb.image), pOk = fresh(pb, 'base', I.portraitVersion) && imgOk(pb?.image);
  const baseJob: Job | null = (kinds.includes('board') && !bOk) || (kinds.includes('portrait') && !pOk)
    ? { kind: 'base', boardBase: kinds.includes('board') && !bOk, portraitBase: kinds.includes('portrait') && !pOk, why: [!bOk ? 'board ' + why(bb, 'base', I.boardVersion, bb?.image) : '', !pOk ? 'portrait ' + why(pb, 'base', I.portraitVersion, pb?.image) : ''].filter(Boolean).join(', ') } : null;
  const perWeapon: Job[][] = [];
  for (const w of weapons) {
    const wj: Job[] = [];
    for (const spec of specsOf(w)) {
      const key = `${w}/${spec}`;
      const h = readJson(`board-head-${w}-${spec}.json`)?.entry;
      if (kinds.includes('board') && !(fresh(h, key, I.boardVersion) && imgOk(h.image) && imgOk(h.shadowImage))) { const j: Job = { kind: 'head', weapon: w, spec, why: why(h, key, I.boardVersion, h?.image) || 'shadow image missing' }; jobs.board.push(j); wj.push(j); }
    }
    for (const s of secs) for (const spec of specsOf(w)) {
      if (s === w) continue;
      const key = `${w}/${spec}+${s}`;
      const e = readJson(`board-hw-${w}-${spec}+${s}.json`)?.entry;
      if (kinds.includes('hardware') && !(fresh(e, key, I.boardVersion) && imgOk(e.image) && imgOk(e.shadowImage))) { const j: Job = { kind: 'hardware', weapon: w, spec, secondary: s, why: why(e, key, I.boardVersion, e?.image) || 'shadow image missing' }; jobs.hardware.push(j); wj.push(j); }
    }
    if (kinds.includes('portrait')) for (const spec of specsOf(w)) {
      const arr: any[] = readJson(`portrait-${w}-${spec}.json`) ?? [];
      const get = (k: string) => arr.find((e) => e.key === k);
      const hk = `${w}/${spec}`, he = get(hk);
      const headOld = !(fresh(he, hk, I.portraitVersion) && imgOk(he.image));
      const secOld = secs.filter((s) => s !== w).filter((s) => { const e = get(`${hk}+${s}`); return !(fresh(e, `${hk}+${s}`, I.portraitVersion) && imgOk(e.image)); });
      if (headOld || secOld.length) {
        const j: Job = { kind: 'portrait', weapon: w, spec, portraitHead: headOld, portraitSecs: secOld, why: [headOld ? 'head ' + why(he, hk, I.portraitVersion, he?.image) : '', secOld.length ? `hardware ${secOld.join(',')}` : ''].filter(Boolean).join(', ') };
        jobs.portrait.push(j); wj.push(j);
      }
    }
    perWeapon.push(wj);
  }
  const ordered = (val('--by', 'weapon') === 'kind') ? [...jobs.board, ...jobs.hardware, ...jobs.portrait] : perWeapon.flat();
  return [...(baseJob ? [baseJob] : []), ...ordered];
}

const est = (j: Job) => j.kind === 'base' ? EST.base : j.kind === 'head' ? EST.head : j.kind === 'hardware' ? EST.hardware : (j.portraitHead ? EST.portraitHead : 0) + (j.portraitSecs?.length ?? 0) * EST.portraitHw;
const label = (j: Job) => j.kind === 'base' ? `base (${[j.boardBase ? 'board' : '', j.portraitBase ? 'portrait' : ''].filter(Boolean).join(' + ')})`
  : j.kind === 'head' ? `board head ${j.weapon}/${j.spec}` : j.kind === 'hardware' ? `board hardware ${j.weapon}/${j.spec}+${j.secondary}`
  : `portrait ${j.weapon}/${j.spec} (${[j.portraitHead ? 'head' : '', ...(j.portraitSecs ?? []).map((s) => '+' + s)].filter(Boolean).join(' ')})`;

function command(j: Job): string[] {
  const b = ['bun', 'art/rpg/bake.ts'];
  if (j.kind === 'base') return [...b, 'base', ...(j.boardBase && !j.portraitBase ? ['--board-only'] : !j.boardBase ? ['--portrait-only'] : [])];
  if (j.kind === 'head') return [...b, 'weapon', j.weapon!, '--only', j.spec!, '--secondary', 'none', '--no-portraits'];
  if (j.kind === 'hardware') return [...b, 'weapon', j.weapon!, '--only', j.spec!, '--secondary', j.secondary!, '--no-portraits'];
  const secs = [...(j.portraitHead ? ['none'] : []), ...(j.portraitSecs ?? [])];
  return [...b, 'weapon', j.weapon!, '--only', j.spec!, '--secondary', secs.join(','), '--portraits-only'];
}

function stamp(I: Info) {
  const keys = list('--keys'), except = new Set(list('--except') ?? []);
  let n = 0;
  for (const f of readdirSync(CACHE).filter((x) => x.startsWith('board-') && x.endsWith('.json'))) {
    const d = JSON.parse(readFileSync(join(CACHE, f), 'utf8'));
    const key = f === 'board-base.json' ? 'base' : d.key, e = f === 'board-base.json' ? d : d.entry;
    if (!(keys ? keys.includes(key) : args.includes('--all-board')) || except.has(key) || !I.fps[key]) continue;
    e.fp = I.fps[key]; e.pv = I.boardVersion;
    writeFileSync(join(CACHE, f), JSON.stringify(d));
    log(`stamped ${key} as up to date (board v${I.boardVersion}, ${I.fps[key]})`); n++;
  }
  log(`stamp: ${n} pieces`);
}

function alive(pid: number) { try { process.kill(pid, 0); return true; } catch { return false; } }

async function main() {
  const I = info();
  if (args[0] === 'stamp') return stamp(I);
  const jobs = plan(I);
  const total = jobs.reduce((s, j) => s + est(j), 0);
  if (args.includes('--dry-run')) {
    console.log(`${jobs.length} jobs, about ${(total / 3600).toFixed(1)} h of baking (one at a time):`);
    for (const j of jobs) console.log(`  ${label(j).padEnd(52)} ~${Math.round(est(j) / 60 * 10) / 10} min   (${j.why})`);
    return;
  }
  if (existsSync(PIDFILE) && alive(Number(readFileSync(PIDFILE, 'utf8')))) { console.log('another queue is running (pid ' + readFileSync(PIDFILE, 'utf8') + ')'); process.exit(2); }
  writeFileSync(PIDFILE, String(process.pid));
  const cleanup = () => { try { unlinkSync(PIDFILE); } catch { /* gone */ } };
  process.on('SIGINT', () => { log('stopped (SIGINT)'); cleanup(); process.exit(130); });
  process.on('SIGTERM', () => { log('stopped (SIGTERM)'); cleanup(); process.exit(143); });
  const max = Number(val('--max', '0')) || Infinity;
  log(`queue: ${jobs.length} jobs, about ${(total / 60).toFixed(0)} min`);
  let done = 0, failed = 0, left = total;
  for (const j of jobs) {
    if (done >= max) { log(`stopping after ${max} jobs (--max)`); break; }
    for (let attempt = 1; attempt <= 2; attempt++) {
      const t0 = Date.now();
      log(`[${done + failed + 1}/${jobs.length}] ${label(j)}${attempt > 1 ? ' (retry)' : ''} ... (${j.why})`);
      const p = Bun.spawn(command(j), { cwd: ROOT, stdout: 'pipe', stderr: 'pipe' });
      const out = await new Response(p.stdout).text() + await new Response(p.stderr).text();
      const code = await p.exited;
      const bad = out.split('\n').filter((l) => /FRAME ERROR|FAILED|GL ERROR|pageerror|Error/.test(l));
      if (code === 0 && !bad.length) { left -= est(j); log(`    ok in ${((Date.now() - t0) / 1000).toFixed(0)} s; about ${(left / 60).toFixed(0)} min left`); done++; break; }
      log(`    FAILED (exit ${code}): ${bad.slice(0, 4).join(' | ') || out.split('\n').slice(-4).join(' | ')}`);
      if (attempt === 2) { failed++; log('    giving up on this piece for now (it stays out of date; run the queue again later)'); }
    }
  }
  log(`queue finished: ${done} baked, ${failed} failed`);
  cleanup();
}
main().catch((e) => { console.error(e); try { unlinkSync(PIDFILE); } catch { /* none */ } process.exit(1); });
