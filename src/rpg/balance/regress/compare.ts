// Comparing runs with their baselines, making and updating baselines (owner: REGRESS). Pure: results and baselines
// in, rows and new baselines out. The commands (src/rpg/balance/commands/regress.ts, stress.ts) run the scenarios
// through runBatch / runScenario and read and write the files.
//
// Browser-safe.
import { checkTolerance, ratio } from '../stats';
import type { RunResult } from '../run/types';
import { figureDefs, invariants, meanFigures, readFigures, round, toleranceFor, DEFAULT_RELATION_TOLERANCE } from './figures';
import {
  BASELINE_FORMAT, BASELINE_VERSION, HISTORY_MAX,
  type Baseline, type CompareRow, type FigureDef, type HashContext, type HistoryEntry, type RelationDef, type RegressSummary,
  type ScenarioCompare, type StressPerf, type SuiteEntry, type ToleranceSpec, type TolerancesFile, type Verdict,
} from './types';

/** The command that makes or remakes one baseline (printed in every message that needs it). */
export const updateCommand = (kind: 'regress' | 'stress', id: string) =>
  `bun scripts/balance.ts ${kind} --update --only=${id} --reason="..."`;

/** What a changed hash means for a run against its baseline. */
export function hashContext(b: Baseline, r: Pick<RunResult, 'engine' | 'config' | 'scenario'>): HashContext {
  return {
    engineChanged: b.engine !== r.engine,
    configIdChanged: b.config.id !== r.config.id,
    configHashChanged: b.config.id === r.config.id && b.config.hash !== r.config.hash,
    scenarioChanged: b.scenarioHash !== r.scenario.hash,
  };
}

/** One sentence on what a run's context means, for the top of a scenario's notes. */
export function contextNote(c: HashContext, b: Baseline, r: Pick<RunResult, 'engine' | 'config'>): string | null {
  const parts: string[] = [];
  if (c.engineChanged) parts.push(`the engine changed since the baseline (${b.engine} then, ${r.engine} now): a difference below comes with an engine change and needs a look`);
  if (c.configHashChanged) parts.push(`the configuration '${r.config.id}' has another hash than at the baseline (${b.config.hash} then, ${r.config.hash} now): the game's numbers or the tunables registry changed`);
  if (c.configIdChanged) parts.push(`run with the configuration '${r.config.id}' against a baseline of '${b.config.id}': hashes are expected to differ, the figures show by how much`);
  return parts.length ? `${parts.join('; ')}.` : null;
}

function worst(vs: readonly Verdict[]): 'pass' | 'warn' | 'fail' {
  return vs.includes('fail') ? 'fail' : vs.includes('warn') ? 'warn' : 'pass';
}

/** A tolerance row: `now` against `base` with checkTolerance; a figure only on one side is a warning (new) or a
 *  failure (it vanished). */
export function toleranceRow(scenario: string, def: Pick<FigureDef, 'key' | 'label' | 'unit'>, base: number | null | undefined, now: number | null | undefined, spec: ToleranceSpec, cls: CompareRow['class'] = 'tolerance'): CompareRow | null {
  const b = base ?? null, n = now ?? null;
  const row = { scenario, figure: def.key, label: def.label, unit: def.unit, class: cls, baseline: b, now: n } as const;
  if (b === null && n === null) return null;
  if (b === null) return { ...row, change: null, relChange: null, verdict: 'warn', note: 'not in the baseline: update the baseline to start guarding it' };
  if (n === null) return { ...row, change: null, relChange: null, verdict: 'fail', note: 'in the baseline but missing now' };
  const t = checkTolerance(n, b, { warn: spec.warn, fail: spec.fail ?? undefined, direction: spec.direction });
  return { ...row, change: round(t.difference), relChange: t.relativeDifference === null ? null : round(t.relativeDifference), verdict: t.status, note: t.reason };
}

export interface CompareOptions {
  tolerances?: TolerancesFile | null;
  kind?: 'regress' | 'stress';
}

/** One scenario's results (one per seed) against its baseline (or null: none yet). */
export function compareScenario(entry: SuiteEntry, baseline: Baseline | null, results: readonly RunResult[], o: CompareOptions = {}): ScenarioCompare {
  const kind = o.kind ?? 'regress';
  const id = entry.scenario;
  const rs = [...results].sort((a, b) => a.seed - b.seed);
  const rows: CompareRow[] = [];
  const notes: string[] = [];
  const noDrops = entry.noDrops ?? entry.section !== 'stress';
  for (const r of rs) rows.push(...invariants(r, { noDrops }));
  const exact = (figure: string, label: string, ok: boolean | 'changed', base: string | null, now: string | null, note: string) =>
    rows.push({ scenario: id, figure, label, class: 'exact', baseline: base, now, change: null, relChange: null, verdict: ok === 'changed' ? 'changed' : ok ? 'pass' : 'fail', note });
  if (!rs.length) {
    exact('ran', 'the scenario ran', false, null, null, 'no result: the run failed (its error is printed above)');
    return { scenario: id, section: entry.section, status: 'fail', context: null, rows, notes };
  }
  if (!baseline) {
    exact('baseline', 'a baseline exists', false, null, null, `no baseline: make one with ${updateCommand(kind, id)}`);
    return { scenario: id, section: entry.section, status: 'fail', context: null, rows, notes };
  }
  const first = rs[0];
  const ctx = hashContext(baseline, first);
  const cn = contextNote(ctx, baseline, first);
  if (cn) notes.push(cn);
  if (ctx.scenarioChanged) {
    exact('scenarioHash', 'the scenario is the one of the baseline', false, baseline.scenarioHash, first.scenario.hash, `the scenario changed since its baseline was made: if intended, ${updateCommand(kind, id)}`);
  }
  const bSeeds = baseline.seeds.map((s) => s.seed).join(',');
  const nSeeds = rs.map((r) => r.seed).join(',');
  if (bSeeds !== nSeeds) exact('seeds', 'the seeds of the baseline', false, bSeeds, nSeeds, 'the run used other seeds than the baseline');
  const sameAll = !ctx.engineChanged && !ctx.configIdChanged && !ctx.configHashChanged && !ctx.scenarioChanged;
  for (const r of rs) {
    const b = baseline.seeds.find((s) => s.seed === r.seed);
    if (!b) continue;
    if (b.stateHash === r.stateHash) {
      exact(`stateHash@${r.seed}`, `end state (seed ${r.seed})`, true, b.stateHash, r.stateHash, 'the same end state as the baseline');
    } else if (ctx.configIdChanged) {
      exact(`stateHash@${r.seed}`, `end state (seed ${r.seed})`, 'changed', b.stateHash, r.stateHash, `another end state, as expected under the configuration '${r.config.id}'`);
    } else if (ctx.engineChanged || ctx.configHashChanged || ctx.scenarioChanged) {
      exact(`stateHash@${r.seed}`, `end state (seed ${r.seed})`, false, b.stateHash, r.stateHash,
        `the outcome changed, and the ${[ctx.engineChanged && 'engine', ctx.configHashChanged && 'configuration', ctx.scenarioChanged && 'scenario'].filter(Boolean).join(' and ')} changed with it: this needs a look; if the change is intended, ${updateCommand(kind, id)}`);
    } else {
      exact(`stateHash@${r.seed}`, `end state (seed ${r.seed})`, false, b.stateHash, r.stateHash,
        'DETERMINISM FAILURE: the same engine, configuration, scenario and seed gave another end state; this should never happen');
    }
    if (sameAll && b.resultHash !== r.hash) {
      exact(`resultHash@${r.seed}`, `result (seed ${r.seed})`, false, b.resultHash, r.hash, 'DETERMINISM FAILURE: the same engine, configuration, scenario and seed gave another result (the telemetry differs)');
    }
  }
  // tolerance class, on the means over the seeds
  const defs = figureDefs(entry, first);
  const now = meanFigures(rs.map((r) => readFigures(r, defs)), defs.map((d) => d.key));
  for (const d of defs) {
    const row = toleranceRow(id, d, baseline.figures[d.key], now[d.key], toleranceFor(id, d, o.tolerances));
    if (row) rows.push(row);
  }
  for (const key of Object.keys(baseline.figures)) {
    if (defs.some((d) => d.key === key) || key.startsWith('perf.')) continue;
    const old = baseline.figureDefs.find((d) => d.key === key);
    rows.push({ scenario: id, figure: key, label: old?.label ?? key, unit: old?.unit, class: 'tolerance', baseline: baseline.figures[key], now: null, change: null, relChange: null, verdict: 'warn', note: 'in the baseline but no longer read by the suite: update the baseline' });
  }
  if (rows.some((x) => x.note.startsWith('DETERMINISM'))) notes.push('A determinism failure: the same inputs gave another result. This is a bug of the engine or the runner, never a balance change.');
  return { scenario: id, section: entry.section, status: worst(rows.map((x) => x.verdict)), context: ctx, rows, notes };
}

/** The means of the current results, by scenario and figure (for the relations). */
export function currentMeans(entry: SuiteEntry, results: readonly RunResult[]): Record<string, number | null> {
  if (!results.length) return {};
  const defs = figureDefs(entry, results[0]);
  return meanFigures(results.map((r) => readFigures(r, defs)), defs.map((d) => d.key));
}

/** The relations (counters, equal investment): the ratio a / b now against the same ratio of the baselines; a flip
 *  of which side is better warns at least. Relations whose scenarios were not run are left out. */
export function compareRelations(relations: readonly RelationDef[], baselines: ReadonlyMap<string, Baseline>, now: ReadonlyMap<string, Record<string, number | null>>, tolerances?: TolerancesFile | null): CompareRow[] {
  const spec = tolerances?.relations ?? DEFAULT_RELATION_TOLERANCE;
  const rows: CompareRow[] = [];
  for (const rel of relations) {
    const na = now.get(rel.a)?.[rel.figure], nb = now.get(rel.b)?.[rel.figure];
    if (na === undefined || nb === undefined) continue;
    const ba = baselines.get(rel.a)?.figures[rel.figure], bb = baselines.get(rel.b)?.figures[rel.figure];
    const base = typeof ba === 'number' && typeof bb === 'number' ? ratio(ba, bb) : null;
    const cur = typeof na === 'number' && typeof nb === 'number' ? ratio(na, nb) : null;
    const label = `${rel.label} (a / b)`;
    const r0 = { scenario: `${rel.a} / ${rel.b}`, figure: `relation:${rel.id}`, label, unit: 'x', class: 'relation' as const };
    if (!base || !base.ok || !cur || !cur.ok) {
      const why = !base ? 'no baseline for one side' : !base.ok ? base.message : !cur ? 'a figure is missing now' : cur.ok ? '' : cur.message;
      rows.push({ ...r0, baseline: base?.ok ? round(base.value) : null, now: cur?.ok ? round(cur.value) : null, change: null, relChange: null, verdict: !base ? 'warn' : 'info', note: `not judged: ${why}` });
      continue;
    }
    const row = toleranceRow(r0.scenario, { key: r0.figure, label, unit: 'x' }, round(base.value), round(cur.value), spec, 'relation')!;
    const aBetter = (x: number) => (rel.better === 'lower' ? x < 1 : x > 1);
    if (base.value !== 1 && cur.value !== 1 && aBetter(base.value) !== aBetter(cur.value)) {
      row.verdict = row.verdict === 'fail' ? 'fail' : 'warn';
      row.note = `the order flipped: ${aBetter(base.value) ? rel.a : rel.b} was the better side at the baseline, now ${aBetter(cur.value) ? rel.a : rel.b} is (${row.note})`;
    }
    rows.push(row);
  }
  return rows;
}

/** A new baseline from the results of one scenario (one per seed). With `previous`, its history goes on and a new
 *  entry records the reason, the engine, configuration and scenario hashes, the end states and every figure that
 *  changed. Refuses results that break an invariant: a broken run never becomes a baseline. */
export function makeBaseline(entry: SuiteEntry, results: readonly RunResult[], o: { at: string; reason: string; previous?: Baseline | null; kind?: 'regress' | 'stress'; perf?: StressPerf; perfFigures?: Record<string, number | null>[] }): Baseline {
  if (!o.reason || !o.reason.trim()) throw new Error('a baseline update needs a reason (--reason="...")');
  const rs = [...results].sort((a, b) => a.seed - b.seed);
  if (!rs.length) throw new Error(`${entry.scenario}: no results to make a baseline of`);
  const broken = rs.flatMap((r) => invariants(r, { noDrops: entry.noDrops ?? entry.section !== 'stress' })).filter((x) => x.verdict === 'fail');
  if (broken.length) throw new Error(`${entry.scenario}: refused, the run breaks an invariant: ${broken.map((x) => `${x.label}: ${x.now} against ${x.baseline}`).join('; ')}`);
  const first = rs[0];
  const defs = figureDefs(entry, first);
  const perSeed = rs.map((r, i) => ({ ...readFigures(r, defs), ...(o.perfFigures?.[i] ?? {}) }));
  const keys = [...defs.map((d) => d.key), ...Object.keys(o.perfFigures?.[0] ?? {})];
  const figures = meanFigures(perSeed, keys);
  const seeds = rs.map((r, i) => ({ seed: r.seed, stateHash: r.stateHash, resultHash: r.hash, figures: Object.fromEntries(keys.map((k) => [k, perSeed[i][k] === null ? null : round(perSeed[i][k] as number)])) }));
  const prev = o.previous ?? null;
  const changes = keys.concat(prev ? Object.keys(prev.figures).filter((k) => !keys.includes(k)) : [])
    .map((k) => ({ figure: k, from: prev ? prev.figures[k] ?? null : null, to: figures[k] ?? null }))
    .filter((c) => c.from !== c.to);
  const entryH: HistoryEntry = {
    at: o.at, reason: o.reason.trim(),
    engine: { from: prev?.engine ?? null, to: first.engine },
    config: { from: prev?.config.hash ?? null, to: first.config.hash },
    scenarioHash: { from: prev?.scenarioHash ?? null, to: first.scenario.hash },
    stateHashes: { from: prev ? prev.seeds.map((s) => s.stateHash) : null, to: rs.map((r) => r.stateHash) },
    changes,
  };
  const history = [...(prev?.history ?? []), entryH].slice(-HISTORY_MAX);
  return {
    format: BASELINE_FORMAT, version: BASELINE_VERSION, kind: o.kind ?? 'regress',
    scenario: entry.scenario, scenarioHash: first.scenario.hash, section: entry.section,
    config: { ...first.config }, engine: first.engine, detail: first.detail,
    figureDefs: [...defs.map((d) => ({ key: d.key, label: d.label, unit: d.unit, path: d.path })), ...Object.keys(o.perfFigures?.[0] ?? {}).map((k) => ({ key: k, label: k, unit: 'perf', path: '(timing)' }))],
    seeds, figures, ...(o.perf ? { perf: o.perf } : {}),
    made: { at: o.at, reason: o.reason.trim() },
    history,
  };
}

/** Reads and checks a baseline's shape (a file of another format or version is refused with the reason). */
export function parseBaseline(v: unknown, where = 'baseline'): Baseline {
  const b = v as Baseline;
  if (!b || typeof b !== 'object') throw new Error(`${where}: not an object`);
  if (b.format !== BASELINE_FORMAT) throw new Error(`${where}: format '${String(b.format)}', expected '${BASELINE_FORMAT}'`);
  if (b.version !== BASELINE_VERSION) throw new Error(`${where}: version ${String(b.version)}, this reader knows ${BASELINE_VERSION}`);
  for (const k of ['scenario', 'scenarioHash', 'engine'] as const) if (typeof b[k] !== 'string') throw new Error(`${where}: '${k}' is not text`);
  if (!Array.isArray(b.seeds) || !b.figures || typeof b.figures !== 'object' || !Array.isArray(b.history)) throw new Error(`${where}: seeds, figures or history missing`);
  return b;
}

/** The summary of a whole run (also the --ci file). */
export function summarise(kind: RegressSummary['kind'], compares: readonly ScenarioCompare[], extra: readonly CompareRow[], o: { engine: string; baselineEngines: string[]; config: { id: string; hash: string }; runs: number }): RegressSummary {
  const rows = [...compares.flatMap((c) => c.rows), ...extra];
  const relStatus = worst(extra.map((r) => r.verdict));
  const statuses = compares.map((c) => c.status);
  const status = worst([...statuses, relStatus]);
  const pick = (v: Verdict) => rows.filter((r) => r.verdict === v).map((r) => ({ scenario: r.scenario, figure: r.figure, note: r.note }));
  return {
    format: 'bfg-regress-summary', version: 1, kind, status,
    counts: {
      scenarios: compares.length, pass: statuses.filter((s) => s === 'pass').length, warn: statuses.filter((s) => s === 'warn').length, fail: statuses.filter((s) => s === 'fail').length,
      rows: rows.length, rowsWarn: rows.filter((r) => r.verdict === 'warn').length, rowsFail: rows.filter((r) => r.verdict === 'fail').length,
    },
    engine: { now: o.engine, baselines: [...new Set(o.baselineEngines)].sort(), changed: o.baselineEngines.some((e) => e !== o.engine) },
    config: o.config,
    failures: pick('fail'), warnings: pick('warn'),
    scenarios: compares.map((c) => ({ scenario: c.scenario, status: c.status })),
    runs: o.runs,
  };
}
