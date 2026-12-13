// `balance regress`: the regression suite against its stored baselines (owner: REGRESS; concept/docs/balance/REGRESS.md).
// Runs the suite's stored scenarios (balance/scenarios/regress) through runBatch, compares every result with its
// baseline (balance/baselines/<id>.json): exact checks fail at once, figures warn or fail by their tolerances.
// `--update --reason="..."` remakes baselines on purpose and records why in their history; a normal run never writes
// a baseline. Also exports the file helpers the stress command and the test use.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { configHash, productionConfig } from '../config/apply';
import { ArgError, parseArgs, seedsOf } from '../io/args';
import { runBatch } from '../io/batch';
import { loadConfig } from '../io/configs';
import { engineHash } from '../io/engine';
import { readJson, writeJson } from '../io/json';
import { DIRS, fromRoot, userPath } from '../io/paths';
import { loadScenarios } from '../io/scenarios';
import { table, type Cell } from '../io/table';
import { planBatch } from '../run/batch';
import type { BalanceCommand, RunConfig, RunResult } from '../run/types';
import type { BalanceScenario } from '../scenario/types';
import { regressBenchmark, changeText } from '../regress/bench';
import { compareRelations, compareScenario, currentMeans, makeBaseline, parseBaseline, summarise, updateCommand } from '../regress/compare';
import { RELATIONS, SUITE, seedsOfEntry } from '../regress/suite';
import type { Baseline, CompareRow, RegressSummary, ScenarioCompare, SuiteEntry, TolerancesFile } from '../regress/types';

/* ------------------------------------------------------------------ files (shared with stress and the test) */

/** Where a baseline lives: <dir>/<id>.json (regress) or <dir>/stress/<id>.json. */
export function baselinePath(dir: string, kind: 'regress' | 'stress', id: string): string {
  return kind === 'stress' ? join(dir, 'stress', `${id}.json`) : join(dir, `${id}.json`);
}

/** A stored baseline, or null when there is none. A broken file is an error naming it. */
export function loadBaseline(dir: string, kind: 'regress' | 'stress', id: string): Baseline | null {
  const p = baselinePath(dir, kind, id);
  if (!existsSync(p)) return null;
  return parseBaseline(readJson(p), fromRoot(p));
}

export function saveBaseline(dir: string, b: Baseline): string {
  const p = baselinePath(dir, b.kind, b.scenario);
  writeJson(p, b);
  return p;
}

/** balance/baselines/tolerances.json (optional): overrides of the built-in tolerances. */
export function loadTolerances(dir: string): TolerancesFile | null {
  const p = join(dir, 'tolerances.json');
  if (!existsSync(p)) return null;
  const t = readJson<TolerancesFile>(p);
  if (t.format !== 'bfg-regress-tolerances' || t.version !== 1) throw new Error(`${fromRoot(p)}: not a tolerances file (format 'bfg-regress-tolerances', version 1)`);
  return t;
}

/** Every stored scenario by id (read once). */
export function scenarioIndex(): Map<string, BalanceScenario> {
  return new Map(loadScenarios().map((s) => [s.scenario.id, s.scenario]));
}

/** Baseline files of a folder whose scenario is not in `ids` (left over after a scenario was removed). */
export function orphanBaselines(dir: string, kind: 'regress' | 'stress', ids: ReadonlySet<string>): string[] {
  const d = kind === 'stress' ? join(dir, 'stress') : dir;
  if (!existsSync(d)) return [];
  return readdirSync(d).filter((f) => f.endsWith('.json') && f !== 'tolerances.json').map((f) => f.slice(0, -5)).filter((id) => !ids.has(id));
}

/* ------------------------------------------------------------------ printing */

const VERDICT_ORDER = { fail: 0, warn: 1, changed: 2, info: 3, pass: 4 } as const;
const short = (v: CompareRow['baseline']): Cell => (typeof v === 'number' ? Number(v.toPrecision(6)) : v ?? '');

/** The table a person reads: scenario, figure, baseline, now, change, verdict (and why, below). */
export function rowsTable(rows: readonly CompareRow[]): string {
  const sorted = [...rows].sort((a, b) => VERDICT_ORDER[a.verdict] - VERDICT_ORDER[b.verdict]);
  return table(['scenario', 'figure', 'baseline', 'now', 'change', 'verdict'], sorted.map((r) => [r.scenario, r.label, short(r.baseline), short(r.now), changeText(r), r.verdict.toUpperCase()]));
}

/** The reasons of the rows that did not pass, one line each. */
export function rowsWhy(rows: readonly CompareRow[]): string[] {
  return rows.filter((r) => r.verdict === 'fail' || r.verdict === 'warn').sort((a, b) => VERDICT_ORDER[a.verdict] - VERDICT_ORDER[b.verdict])
    .map((r) => `  ${r.verdict.toUpperCase()} ${r.scenario} / ${r.label}: ${r.note}`);
}

/** A section-by-section line: how many scenarios pass, warn, fail. */
export function sectionLines(compares: readonly ScenarioCompare[]): string[] {
  const by = new Map<string, ScenarioCompare[]>();
  for (const c of compares) by.set(c.section ?? 'other', [...(by.get(c.section ?? 'other') ?? []), c]);
  return [...by].map(([s, cs]) => `  ${s.padEnd(9)} ${cs.length} scenarios: ${cs.filter((c) => c.status === 'pass').length} pass, ${cs.filter((c) => c.status === 'warn').length} warn, ${cs.filter((c) => c.status === 'fail').length} fail`);
}

/** The line that says what a changed engine means, for the top of the output. */
export function engineLine(engine: string, baselines: readonly Baseline[]): string {
  const old = [...new Set(baselines.map((b) => b.engine))];
  if (!old.length) return `engine ${engine}; no baselines to compare with`;
  if (old.length === 1 && old[0] === engine) return `engine ${engine}, the same as every baseline's: ANY difference of an end state is a determinism failure`;
  return `engine ${engine}; the baselines were made with ${old.join(', ')}: the engine CHANGED, so differences are expected to need a look (if intended, update with --reason)`;
}

/* ------------------------------------------------------------------ the command */

const SPEC = {
  update: 'boolean', reason: 'string', only: 'list', section: 'list', quick: 'boolean', seeds: 'numbers', config: 'string', jobs: 'integer',
  ci: 'boolean', summary: 'string', out: 'string', json: 'boolean', all: 'boolean', twice: 'boolean', cache: 'boolean', nice: 'boolean', dir: 'string',
} as const;

export interface RegressRun { compares: ScenarioCompare[]; relations: CompareRow[]; summary: RegressSummary; results: RunResult[]; baselines: Baseline[] }

/** Picks the suite's entries: --only ids, --section names, --quick the small slice. */
export function pickEntries(o: { only?: string[]; section?: string[]; quick?: boolean }, suite: readonly SuiteEntry[] = SUITE): SuiteEntry[] {
  if (o.only) {
    const unknown = o.only.filter((id) => !suite.some((e) => e.scenario === id));
    if (unknown.length) throw new ArgError(`not in the suite: ${unknown.join(', ')} (the suite's scenarios: bun scripts/balance.ts run regress --list)`);
  }
  return suite.filter((e) => (!o.only || o.only.includes(e.scenario)) && (!o.section || o.section.includes(e.section)) && (!o.quick || e.quick));
}

export const command: BalanceCommand = {
  name: 'regress',
  summary: 'Run the regression suite against its stored baselines (exact checks fail, figures warn or fail by tolerance).',
  usage: `bun scripts/balance.ts regress [options]

Runs the regression suite (the stored scenarios of balance/scenarios/regress: base combat, forms and synergies,
elemental mechanics, enemy mechanics, counters, equal investment, wave difficulty, gold over a short game) on the
game's fight, on each baseline's seeds, and compares every result with its baseline (balance/baselines/<id>.json):

  exact checks    the end state's hash, threat / damage / gold that must add up, nothing dropped where nothing
                  should be: a violation FAILS at once. A changed end state with the SAME engine hash is a
                  determinism failure; with a changed engine hash it is an outcome change that needs a look.
  figures         time, enemies eliminated and escaped, threat, gate lost, damage, gold and each scenario's own
                  (means over the seeds) against the baseline, with warn and fail limits (STATS checkTolerance);
                  balance/baselines/tolerances.json overrides the built-in limits.
  relations       counters and equal-investment pairs: the ratio a / b against the baselines' (a flip warns).

Prints a table (scenario, figure, baseline, now, change, verdict) of everything that did not pass; exit code 1 only
on a failure. Writes the BenchmarkResult (kind regress.balance) to balance/out/bench/regress.balance/<id>.json.

  --quick              the small slice (four scenarios; the test runs the same)
  --only=id[,id]       only these scenarios;  --section=base,forms,elements,enemies,balance
  --config=id          run under a configuration of balance/configs (hashes are then expected to differ; the
                       figures show the drift). Default production.
  --jobs=N             worker processes (default 2)
  --all                print every compared figure, not only those that did not pass
  --twice              run everything twice and require identical results (determinism in this run)
  --cache              use the result cache (default: run fresh)
  --nice               run the workers under nice -n 10
  --json               print the summary as JSON
  --out=file.json      write the BenchmarkResult there instead
  --ci                 for machines: quiet, --twice, writes the summary as JSON (--summary=file, default
                       balance/out/regress/summary.json), one line of output, the exit code
  --dir=folder         baselines folder (default balance/baselines)

Updating baselines (never silent, never a side effect of a normal run):
  --update --reason="why"  [--only=id[,id]] [--seeds=1..3]
                       runs the scenarios and rewrites their baselines, recording the reason, the engine,
                       configuration and scenario hashes, the end states and every figure that changed in the
                       file's history. Refused without a reason, under another configuration than production, or
                       when a run breaks an invariant.

Examples:
  bun scripts/balance.ts regress
  bun scripts/balance.ts regress --quick
  bun scripts/balance.ts regress --config=example-cheaper-towers --section=balance
  bun scripts/balance.ts regress --update --only=rg-base-armour --reason="Bulwark armour 8 to 9 on purpose"
  nice -n 15 bun scripts/balance.ts regress --update --reason="regenerated after the engine round"
`,
  async run(args) {
    const { flags, positional } = parseArgs(args, SPEC);
    if (positional.length) throw new ArgError(`no positional arguments (got ${positional.join(' ')}); name scenarios with --only=`);
    const dir = flags.dir ? userPath(flags.dir) : DIRS.baselines;
    const quiet = !!flags.ci;
    const say = (s: string) => { if (!quiet) console.log(s); };
    if (flags.update && !flags.reason?.trim()) throw new ArgError('--update needs --reason="why the baselines change" (it is recorded in their history)');
    if (!flags.update && flags.reason) throw new ArgError('--reason goes with --update');
    if (!flags.update && flags.seeds) throw new ArgError('--seeds goes with --update (a normal run uses each baseline\'s seeds)');
    const config: RunConfig | null = flags.config && flags.config !== 'production' ? loadConfig(flags.config) : null;
    if (flags.update && config) throw new ArgError('baselines are made with the game\'s own numbers: --update takes no --config');
    const entries = pickEntries({ only: flags.only, section: flags.section, quick: flags.quick });
    if (!entries.length) throw new ArgError('no scenario of the suite is selected');
    const t0 = performance.now();
    const res = await runSuite(entries, { dir, config, jobs: flags.jobs ?? 2, cache: !!flags.cache, nice: flags.nice, twice: !!(flags.twice || flags.ci), update: !!flags.update, seeds: flags.seeds, quiet });
    const ms = performance.now() - t0;
    const engine = engineHash();

    if (flags.update) {
      const at = new Date().toISOString();
      const failed: string[] = [];
      for (const e of entries) {
        const rs = res.results.filter((r) => r.scenario.id === e.scenario);
        const prev = loadBaseline(dir, 'regress', e.scenario);
        try {
          const b = makeBaseline(e, rs, { at, reason: flags.reason!, previous: prev, kind: 'regress' });
          const p = saveBaseline(dir, b);
          const h = b.history[b.history.length - 1];
          const states = prev ? (prev.seeds.map((s) => s.stateHash).join(',') === b.seeds.map((s) => s.stateHash).join(',') ? 'same end states' : 'end states CHANGED') : 'new';
          say(`updated ${fromRoot(p)}: ${states}; ${h.changes.length} figure(s) changed${prev && prev.engine !== engine ? ` (engine ${prev.engine} then, ${engine} now)` : ''}`);
          if (!quiet && prev && h.changes.length) console.log(table(['figure', 'old', 'new'], h.changes.slice(0, 40).map((c) => [c.figure, c.from, c.to])));
        } catch (err) { failed.push(`${e.scenario}: ${(err as Error).message}`); }
      }
      say(`${entries.length - failed.length} baseline(s) written in ${(ms / 1000).toFixed(1)} s, reason: ${flags.reason}`);
      for (const f of failed) console.error(`NOT updated: ${f}`);
      return failed.length ? 1 : 0;
    }

    const id = `${flags.only ? 'only' : flags.quick ? 'quick' : flags.section ? flags.section.join('-') : 'full'}-${config?.id ?? 'production'}`;
    const bench = regressBenchmark(res.compares, res.relations, res.summary, res.results, {
      id, command: `bun scripts/balance.ts regress ${args.join(' ')}`.trim(), engine,
      config: res.summary.config, seeds: [...new Set(res.results.map((r) => r.seed))].sort((a, b) => a - b), ms, jobs: flags.jobs ?? 2,
    });
    const benchFile = flags.out ? userPath(flags.out) : join(DIRS.out, 'bench', 'regress.balance', `${id}.json`);
    writeJson(benchFile, bench);
    if (flags.ci) {
      const file = flags.summary ? userPath(flags.summary) : join(DIRS.out, 'regress', 'summary.json');
      writeJson(file, { ...res.summary, seconds: Math.round(ms / 100) / 10, benchmark: fromRoot(benchFile) });
      console.log(`regress ${res.summary.status.toUpperCase()}: ${res.summary.counts.scenarios} scenarios, ${res.summary.counts.pass} pass, ${res.summary.counts.warn} warn, ${res.summary.counts.fail} fail; ${res.summary.counts.rowsFail} failed and ${res.summary.counts.rowsWarn} warned checks; engine ${res.summary.engine.changed ? 'changed since the baselines' : 'unchanged'}; summary in ${fromRoot(file)}`);
      return res.summary.status === 'fail' ? 1 : 0;
    }
    if (flags.json) { console.log(JSON.stringify(res.summary, null, 2)); return res.summary.status === 'fail' ? 1 : 0; }
    console.log(printRun(res, { all: !!flags.all, ms, engine, jobs: flags.jobs ?? 2, dir, full: !flags.only && !flags.quick && !flags.section }));
    console.log(`\nbenchmark: ${fromRoot(benchFile)}`);
    return res.summary.status === 'fail' ? 1 : 0;
  },
};

/** The text of a run for a person. */
export function printRun(res: RegressRun, o: { all: boolean; ms: number; engine: string; jobs: number; dir: string; full: boolean }): string {
  const s = res.summary;
  const lines: string[] = [];
  lines.push(`regress: ${s.counts.scenarios} scenarios, ${s.runs} runs in ${(o.ms / 1000).toFixed(1)} s (${o.jobs} jobs); configuration ${s.config.id} ${s.config.hash}`);
  lines.push(engineLine(o.engine, res.baselines));
  lines.push(...sectionLines(res.compares));
  const rows = [...res.compares.flatMap((c) => c.rows), ...res.relations];
  const shown = o.all ? rows.filter((r) => r.class !== 'exact' || r.verdict !== 'pass') : rows.filter((r) => r.verdict === 'fail' || r.verdict === 'warn');
  const exactPass = rows.filter((r) => r.class === 'exact' && r.verdict === 'pass').length;
  const changed = rows.filter((r) => r.verdict === 'changed').length;
  if (changed && !o.all) lines.push(`  ${changed} end states differ from their baselines, as expected under the configuration '${s.config.id}' (--all lists them)`);
  lines.push('');
  if (shown.length) lines.push(rowsTable(shown)); else lines.push(`every one of ${rows.length} checks passed (${exactPass} exact checks, ${rows.length - exactPass} figures and relations within their warn limits)`);
  const why = rowsWhy(rows);
  if (why.length) { lines.push('', 'why:'); lines.push(...why.slice(0, 60)); if (why.length > 60) lines.push(`  ... and ${why.length - 60} more (--json for all)`); }
  const notes = [...new Set(res.compares.flatMap((c) => c.notes))];
  if (notes.length) { lines.push('', 'notes:'); lines.push(...notes.slice(0, 10).map((n) => `  ${n}`)); }
  if (o.full) {
    const orphans = orphanBaselines(o.dir, 'regress', new Set(SUITE.map((e) => e.scenario)));
    if (orphans.length) lines.push('', `baselines without a scenario in the suite (remove them or add the scenario): ${orphans.join(', ')}`);
  }
  lines.push('', `result: ${s.status.toUpperCase()} (${s.counts.pass} pass, ${s.counts.warn} warn, ${s.counts.fail} fail; ${s.counts.rowsFail} failed and ${s.counts.rowsWarn} warned checks of ${s.counts.rows})`);
  return lines.join('\n');
}

/** Runs the selected entries on their seeds through runBatch and compares them (or, with `update`, only runs). */
export async function runSuite(entries: readonly SuiteEntry[], o: { dir: string; config: RunConfig | null; jobs: number; cache: boolean; nice?: boolean; twice: boolean; update: boolean; seeds?: number[]; quiet?: boolean; tolerances?: TolerancesFile | null }): Promise<RegressRun> {
  const scen = scenarioIndex();
  const tolerances = o.tolerances !== undefined ? o.tolerances : loadTolerances(o.dir);
  const baselines = new Map<string, Baseline>();
  for (const e of entries) {
    if (!scen.has(e.scenario)) throw new Error(`the suite names '${e.scenario}', which is not a stored scenario (balance/scenarios/regress)`);
    const b = o.update ? null : loadBaseline(o.dir, 'regress', e.scenario);
    if (b) baselines.set(e.scenario, b);
  }
  const seedsFor = (e: SuiteEntry) => {
    if (o.update) return o.seeds ? seedsOf(undefined, o.seeds, 1) : (loadBaseline(o.dir, 'regress', e.scenario)?.seeds.map((s) => s.seed) ?? seedsOfEntry(e, scen.get(e.scenario)!.mode));
    return baselines.get(e.scenario)?.seeds.map((s) => s.seed) ?? seedsOfEntry(e, scen.get(e.scenario)!.mode);
  };
  const plan = entries.flatMap((e) => planBatch([scen.get(e.scenario)!], seedsFor(e), [o.config]));
  const go = () => runBatch(plan, { jobs: o.jobs, detail: 'totals', cache: o.cache, nice: o.nice, collect: true, progress: !o.quiet });
  const sum = await go();
  for (const f of sum.failed) console.error(`run failed: ${f.scenario} seed ${f.seed} config ${f.config}: ${f.error}`);
  const results = (sum.results ?? []).filter(Boolean);
  const twiceRows = new Map<string, CompareRow[]>();
  if (o.twice) {
    const again = await runBatch(plan, { jobs: o.jobs, detail: 'totals', cache: false, nice: o.nice, collect: true });
    for (const r of results) {
      const x = again.results?.find((y) => y && y.scenario.id === r.scenario.id && y.seed === r.seed);
      const ok = !!x && x.hash === r.hash && x.stateHash === r.stateHash;
      const list = twiceRows.get(r.scenario.id) ?? [];
      list.push({ scenario: r.scenario.id, figure: `twice@${r.seed}`, label: `run twice, the same result (seed ${r.seed})`, class: 'exact', baseline: r.hash, now: x?.hash ?? null, change: null, relChange: null, verdict: ok ? 'pass' : 'fail', note: ok ? 'two runs in this session gave the same result' : 'DETERMINISM FAILURE: two runs of the same scenario, configuration and seed in this session differ' });
      twiceRows.set(r.scenario.id, list);
    }
  }
  const cfg = { id: o.config?.id ?? 'production', hash: o.config ? configHash(o.config) : configHash(productionConfig()) };
  if (o.update) return { compares: [], relations: [], summary: summarise('regress.balance', [], [], { engine: engineHash(), baselineEngines: [], config: cfg, runs: results.length }), results, baselines: [] };
  const compares: ScenarioCompare[] = [];
  const means = new Map<string, Record<string, number | null>>();
  for (const e of entries) {
    const rs = results.filter((r) => r.scenario.id === e.scenario);
    const c = compareScenario(e, baselines.get(e.scenario) ?? null, rs, { tolerances });
    const tw = twiceRows.get(e.scenario) ?? [];
    if (tw.length) { c.rows.push(...tw); if (tw.some((r) => r.verdict === 'fail')) c.status = 'fail'; }
    compares.push(c);
    means.set(e.scenario, currentMeans(e, rs));
  }
  const relations = compareRelations(RELATIONS, baselines, means, tolerances);
  const summary = summarise('regress.balance', compares, relations, { engine: engineHash(), baselineEngines: [...baselines.values()].map((b) => b.engine), config: cfg, runs: results.length * (o.twice ? 2 : 1) });
  return { compares, relations, summary, results, baselines: [...baselines.values()] };
}

export { updateCommand };
