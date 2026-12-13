// Shared parts of the support commands (owner: SUPPORT): support-counterfactual, support-opportunity,
// support-limits and synergy. The leading '_' keeps this file out of the list of commands (scripts/balance.ts).
// Files and processes only through RUNNER's io helpers.
import { join } from 'node:path';
import { ArgError, seedsOf } from '../io/args';
import { runBatch } from '../io/batch';
import { loadConfig } from '../io/configs';
import { DIRS, fromRoot, ROOT, userPath } from '../io/paths';
import { fmt, table, type Cell } from '../io/table';
import { writeJson } from '../io/json';
import type { BatchJob } from '../run/batch';
import type { RunResult } from '../run/types';
import type { BalanceScenario, LaneShape } from '../scenario/types';
import type { BenchCell, BenchmarkResult, BenchValue } from '../bench/types';
import { BENCH_DIR } from '../bench/types';
import { LANES_WITH_PADS, scenariosFile, type SupportSettings } from '../bench/support';

/** The flags every support command takes. */
export const COMMON = {
  seeds: 'numbers', seed: 'integer', jobs: 'integer', config: 'string', out: 'string', json: 'boolean', quick: 'boolean',
  lane: 'string', time: 'number', fresh: 'boolean',
} as const;

export const COMMON_USAGE = `  --quick           few seeds and each case's home enemies only (under a minute on this machine)
  --seeds=N | a,b | a..b   seeds (default: 4 with --quick, 10 without)
  --seed=N          one seed
  --jobs=N          worker processes (default 2)
  --config=id       a configuration of balance/configs (default production)
  --lane=${LANES_WITH_PADS.join('|')}   the lane (default straight)
  --time=S          fight seconds at most per run (default 120; the gate is held, the run ends when no enemy is left)
  --out=file.json   where to write the result (default balance/out/bench/<kind>/<id>.json)
  --json            print the result as JSON instead of the tables
  --fresh           do not use the result cache`;

export interface CommonFlags {
  seeds?: number[]; seed?: number; jobs?: number; config?: string; out?: string; json?: boolean; quick?: boolean; lane?: string; time?: number; fresh?: boolean;
}

/** The settings of a run of a support command. */
export function settingsOf(flags: CommonFlags, name: string, args: readonly string[]): SupportSettings {
  const seeds = seedsOf(flags.seed, flags.seeds, 1);
  const chosen = flags.seeds || flags.seed !== undefined ? seeds : Array.from({ length: flags.quick ? 4 : 10 }, (_, i) => i + 1);
  const lane = (flags.lane ?? 'straight') as LaneShape;
  if (!LANES_WITH_PADS.includes(lane)) throw new ArgError(`--lane: ${LANES_WITH_PADS.join(' or ')} (got ${flags.lane})`);
  const time = flags.time ?? 120;
  if (!(time > 0)) throw new ArgError('--time must be above 0');
  // The stored command keeps only what changes the answer (not --jobs, --fresh, --out, --json), so the result's hash
  // is the same however it was run.
  const kept = args.filter((a) => !/^--(jobs|fresh|out|json)(=|$)/.test(a));
  return { seeds: chosen, config: flags.config && flags.config !== 'production' ? loadConfig(flags.config) : null, lane, time, command: `bun scripts/balance.ts ${name}${kept.length ? ` ${kept.join(' ')}` : ''}` };
}

/** Runs jobs with RUNNER's runBatch (detail full, under nice), in order; fails with the first error. */
export async function runJobs(jobs: readonly BatchJob[], flags: CommonFlags): Promise<{ results: RunResult[]; cached: number; ms: number }> {
  const sum = await runBatch(jobs, { jobs: flags.jobs ?? 2, detail: 'full', cache: !flags.fresh, nice: true, collect: true, progress: true });
  if (sum.failed.length) {
    const f = sum.failed[0];
    throw new Error(`${sum.failed.length} run(s) failed; the first: ${f.scenario} seed ${f.seed}: ${f.error}`);
  }
  return { results: sum.results!, cached: sum.cached, ms: sum.ms };
}

/** Writes the result (and its scenarios beside it, for `simulate <file>#<id>`), prints it, returns 0. */
export function deliver(b: BenchmarkResult, flags: CommonFlags, meta: { ms: number; cached: number }): number {
  const out = flags.out ? userPath(flags.out) : join(DIRS.out, BENCH_DIR, b.kind, `${b.id}.json`);
  const withMeta: BenchmarkResult = { ...b, meta: { ms: Math.round(meta.ms), jobs: flags.jobs ?? 2, cached: meta.cached } };
  writeJson(out, withMeta);
  const scen: BalanceScenario[] = Object.values(b.scenarios ?? {});
  writeJson(join(ROOT, scenariosFile(b.kind, b.id)), scen);
  if (flags.json) { console.log(JSON.stringify(withMeta)); return 0; }
  console.log(printBench(b));
  console.error(`${b.runs} runs (${meta.cached} from the cache) in ${(meta.ms / 1000).toFixed(1)} s; result ${fromRoot(out)} (hash ${b.hash}); scenarios ${scenariosFile(b.kind, b.id)}`);
  return 0;
}

const SHORT: Record<string, string> = {
  'clearly-higher': 'higher', 'clearly-lower': 'lower', 'no-clear-difference': 'unclear', 'too-few-samples': 'too few',
  synergy: 'SYNERGY', interference: 'INTERFERENCE', 'no-clear-interaction': 'unclear',
};

/** A cell as text: the value, its interval and the verdict's short word. */
export function cellText(v: BenchValue): Cell {
  if (v === null || typeof v !== 'object') return v as Cell;
  const c = v as BenchCell;
  if (c.value === null) return '';
  if (typeof c.value === 'string') return c.value;
  let s = fmt(c.value);
  if (c.low !== undefined && c.low !== null && c.high !== undefined && c.high !== null) s += ` (${fmt(c.low)}..${fmt(c.high)})`;
  if (c.verdict) s += ` ${SHORT[c.verdict] ?? c.verdict}`;
  return s;
}

/** Every table of a result as plain Markdown, each column with its provenance. */
export function printBench(b: BenchmarkResult): string {
  const out = [`${b.title} [${b.kind} ${b.id}]`, b.summary, ''];
  for (const t of b.tables) {
    out.push(`## ${t.title}`);
    const head = [t.rowLabel, ...t.columns.map((c) => `${c.label}${c.unit ? ` ${c.unit}` : ''} [${c.provenance[0]}]`)];
    out.push(table(head, t.rows.map((r) => [r.label, ...t.columns.map((c) => cellText(r.cells[c.key] ?? null))])));
    out.push('');
  }
  out.push('[m] measured, [d] derived (paired over seeds with STATS; "higher", "lower", "unclear" are its verdicts at 95%).');
  return out.join('\n');
}

/** A comma list of names or 'all'. */
export function pick<T extends { id: string }>(list: readonly T[], want: string[] | undefined, what: string, byId: (id: string) => T): T[] {
  if (!want || want.includes('all')) return [...list];
  if (!want.length) throw new ArgError(`--${what}: name at least one`);
  return want.map((id) => byId(id));
}
