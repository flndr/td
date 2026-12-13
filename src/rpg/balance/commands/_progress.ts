// Shared parts of PROGRESS's commands (progress-waves, progress-game, progress-threat, progress-economy; owner:
// PROGRESS). The leading underscore keeps it out of the command list. Files and processes live here and in
// _progress-play.ts only; the benchmarks themselves (src/rpg/balance/progress) are browser-safe.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BenchCell, BenchmarkResult, BenchTable, BenchValue } from '../bench/types';
import { configHash, productionConfig } from '../config/apply';
import type { BalanceConfig } from '../config/types';
import { ArgError, parseArgs, seedsOf } from '../io/args';
import { runBatch } from '../io/batch';
import { loadConfig } from '../io/configs';
import { engineHash } from '../io/engine';
import { writeJson } from '../io/json';
import { DIRS, fromRoot, userPath } from '../io/paths';
import { fmt, table } from '../io/table';
import { hashOf } from '../run/hash';
import type { BatchJob } from '../run/batch';
import type { RunResult } from '../run/types';
import { POLICY_IDS } from '../policy/types';
import { PROGRESS_REVISION, type GamePlayer, type GameRecord, type JobRunner, type ProgressCommon } from '../progress/types';

export const COMMON_FLAGS = {
  seeds: 'numbers', seed: 'integer', jobs: 'integer', config: 'string', out: 'string', json: 'boolean', quick: 'boolean',
  fresh: 'boolean', nice: 'boolean', policies: 'list', rows: 'integer',
} as const;

export const COMMON_USAGE = `  --quick           the quick setting (under a minute: a few waves, two policies, one seed)
  --seeds=N | a,b | a..b   seeds (--seeds=3 is seeds 1 to 3); --seed=N one seed
  --policies=a,b    policies (${POLICY_IDS.join(', ')}, or script:<id>)
  --config=id       a configuration of balance/configs (default production)
  --jobs=N          worker processes (default 2; at most 2 on the shared machine)
  --out=file.json   where to write the result (default balance/out/bench/<kind>/<id>.json)
  --json            print the result as JSON instead of the tables
  --rows=N          print at most N rows of each table (the file always holds them all)
  --fresh           do not use the caches (results and recorded games)
  --nice            run workers under nice -n 10`;

export interface Common extends ProgressCommon {
  jobs: number;
  fresh: boolean;
  nice: boolean;
  out: string | undefined;
  json: boolean;
  rows: number | undefined;
}

export function commonOf(flags: Record<string, unknown>, name: string, args: readonly string[], quickSeeds: number[], fullSeeds: number[]): Common {
  const quick = !!flags.quick;
  const seeds = seedsOf(flags.seed as number | undefined, flags.seeds as number[] | undefined, 1);
  const explicit = flags.seed !== undefined || flags.seeds !== undefined;
  const ref = (flags.config as string | undefined) ?? 'production';
  const config: BalanceConfig | null = ref === 'production' ? null : loadConfig(ref);
  const jobs = (flags.jobs as number | undefined) ?? 2;
  if (jobs < 1) throw new ArgError('--jobs: at least 1');
  return {
    seeds: explicit ? seeds : quick ? quickSeeds : fullSeeds,
    config, configRef: { id: config?.id ?? 'production', hash: configHash(config ?? productionConfig()), ...(config && typeof config.version === 'number' ? { version: config.version } : {}) },
    engine: engineHash(), command: commandLine(name, args), quick,
    jobs, fresh: !!flags.fresh, nice: !!flags.nice, out: flags.out as string | undefined, json: !!flags.json, rows: flags.rows as number | undefined,
  };
}

/** The command line kept in a result: without the options that change no number (--jobs, --nice, --fresh, --out,
 *  --json, --rows), so that the same measurement has the same hash however it was run. */
export function commandLine(name: string, args: readonly string[]): string {
  const keep: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    const m = /^--(jobs|nice|fresh|out|json|rows)(=|$)/.exec(a);
    if (!m) { keep.push(a); continue; }
    if (m[2] === '' && ['jobs', 'out', 'rows'].includes(m[1]) && i + 1 < args.length && !args[i + 1].startsWith('--')) i++;
  }
  return `bun scripts/balance.ts ${name}${keep.length ? ` ${keep.join(' ')}` : ''}`;
}

export function policiesOf(flags: Record<string, unknown>, quick: boolean): string[] {
  const list = (flags.policies as string[] | undefined) ?? (quick ? ['generalist', 'heavy'] : [...POLICY_IDS]);
  for (const p of list) if (!(POLICY_IDS as readonly string[]).includes(p) && !p.startsWith('script:')) throw new ArgError(`--policies: no policy '${p}' (${POLICY_IDS.join(', ')}, or script:<id>)`);
  return list;
}

/** Waves from '--waves=a..b,c'. */
export function wavesOf(list: number[] | undefined, fallback: number[]): number[] {
  const w = list?.length ? list : fallback;
  for (const x of w) if (!Number.isInteger(x) || x < 1 || x > 100) throw new ArgError(`--waves: campaign waves are 1 to 100 (got ${x})`);
  return [...new Set(w)].sort((a, b) => a - b);
}

/** The runner over RUNNER's runBatch (workers, cache, plan order). Fails with every failed run named. */
export function batchRunner(c: Common, progress = true): JobRunner {
  return async (jobs: readonly BatchJob[]) => {
    if (!jobs.length) return [];
    const sum = await runBatch(jobs, { jobs: c.jobs, detail: 'totals', cache: !c.fresh, nice: c.nice, collect: true, progress });
    if (sum.failed.length) throw new Error(`${sum.failed.length} run(s) failed, the first: ${sum.failed[0].scenario} seed ${sum.failed[0].seed}: ${sum.failed[0].error}`);
    return sum.results!;
  };
}

/* ---------------------------------------------------------------- recorded games (cached, played in workers) */

const GAMES = join(DIRS.out, 'progress', 'games');
export const gameFile = (c: Pick<Common, 'engine' | 'configRef'>, policy: string, seed: number, toWave: number) =>
  join(GAMES, `${hashOf({ rev: PROGRESS_REVISION, engine: c.engine, config: c.configRef.hash, policy, seed, toWave })}.json`);

/** What _progress-play.ts reads, one per line. */
export interface PlayJob { policy: string; seed: number; toWave: number; config: BalanceConfig | null; configRef: { id: string; hash: string }; engine: string; file: string }

/** Plays every game not in the cache, `jobs` at a time in worker processes, then hands out records from the cache. */
export async function gamePlayer(c: Common, wanted: { policy: string; seed: number; toWave: number }[]): Promise<GamePlayer> {
  const todo = wanted.filter((g) => c.fresh || !existsSync(gameFile(c, g.policy, g.seed, g.toWave)));
  const uniq = [...new Map(todo.map((g) => [`${g.policy}|${g.seed}|${g.toWave}`, g])).values()];
  if (uniq.length) {
    const t0 = performance.now();
    process.stderr.write(`  playing ${uniq.length} game(s) in ${Math.min(c.jobs, uniq.length)} worker(s)\n`);
    let next = 0, done = 0;
    const worker = async () => {
      while (next < uniq.length) {
        const g = uniq[next++];
        const job: PlayJob = { ...g, config: c.config, configRef: c.configRef, engine: c.engine, file: gameFile(c, g.policy, g.seed, g.toWave) };
        const proc = Bun.spawn([...(c.nice ? ['nice', '-n', '10'] : []), process.execPath, join(import.meta.dir, '_progress-play.ts'), JSON.stringify(job)], { stdout: 'pipe', stderr: 'pipe' });
        const [out, err, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
        if (code !== 0) throw new Error(`game ${g.policy} seed ${g.seed} to wave ${g.toWave}: ${(err || out).trim().split('\n').slice(-3).join(' ')}`);
        done++;
        process.stderr.write(`  game ${done} of ${uniq.length}: ${out.trim()} (${Math.round((performance.now() - t0) / 1000)} s)\n`);
      }
    };
    await Promise.all(Array.from({ length: Math.max(1, Math.min(c.jobs, uniq.length)) }, worker));
  }
  return async (policy, seed, toWave) => {
    const file = gameFile(c, policy, seed, toWave);
    if (!existsSync(file)) throw new Error(`no recorded game ${policy} seed ${seed} to wave ${toWave} (${fromRoot(file)})`);
    return JSON.parse(readFileSync(file, 'utf8')) as GameRecord;
  };
}

/* ---------------------------------------------------------------- printing and writing */

const mark = (v: string | undefined) => (v === 'clearly-higher' ? ' (+)' : v === 'clearly-lower' ? ' (-)' : v === 'no-clear-difference' ? ' (=)' : v === 'too-few-samples' ? ' (?)' : '');
export function cellText(v: BenchValue): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number' || typeof v === 'string') return fmt(v);
  const c = v as BenchCell;
  if (c.value === null) return c.note ? '-' : '';
  return `${fmt(c.value)}${mark(c.verdict)}${c.note ? '*' : ''}`;
}

export function printTable(t: BenchTable, rows?: number): string {
  const head = [t.rowLabel, ...t.columns.map((c) => `${c.label} [${c.provenance[0].toUpperCase()}]`)];
  const list = rows !== undefined ? t.rows.slice(0, rows) : t.rows;
  const body = list.map((r) => [r.label, ...t.columns.map((c) => cellText(r.cells[c.key] ?? null))]);
  const more = rows !== undefined && t.rows.length > rows ? `\n(${t.rows.length - rows} more rows in the file)` : '';
  return `${t.title}\n${table(head, body)}${more}`;
}

/** Writes the result (and prints it), returns 0. */
export function emit(r: BenchmarkResult, c: Common, extra?: { file: string; value: unknown }[]): number {
  const file = c.out ? userPath(c.out) : join(DIRS.out, 'bench', r.kind, `${r.id}.json`);
  writeJson(file, r);
  for (const x of extra ?? []) writeJson(x.file, x.value);
  if (c.json) { console.log(JSON.stringify(r, null, 2)); return 0; }
  const lines = [r.title, '', r.summary, ''];
  for (const t of r.tables) lines.push(printTable(t, c.rows), '');
  lines.push('[M] measured, [D] derived, [G] the game\'s own data as it stands, [T] a design target, [H] hypothesis (the owner\'s brief).');
  lines.push('A paired difference is marked (+) clearly higher, (-) clearly lower, (=) no clear difference, (?) too few samples (STATS); * the cell carries a note in the file (a bound, a missing run).');
  lines.push(...r.notes.map((n) => `note: ${n}`));
  lines.push('', `${r.runs} runs, seeds ${r.seeds.join(',')}, config ${r.config.id} (${r.config.hash}), engine ${r.engine}, result ${r.hash}${r.meta?.ms ? `, ${Math.round(r.meta.ms / 1000)} s` : ''}`);
  lines.push(`written: ${fromRoot(file)}`);
  console.log(lines.join('\n'));
  return 0;
}

export { parseArgs, ArgError, readFileSync };
export type { RunResult };
