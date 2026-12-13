// Regression and stress (owner: REGRESS; concept/docs/balance/REGRESS.md). The shapes of the suite, the stored
// baselines (balance/baselines/*.json), the tolerances and the comparison's rows.
//
// Two classes of check (the owner's brief section 23):
//  - EXACT (functional invariants): the end state's hash against the baseline's, the threat that must add up, the
//    damage and gold that must add up, nothing dropped where nothing should be. A violation FAILS at once.
//  - TOLERANCE (balance drift): measured figures (damage, time to clear, escapes, gate lost ...) against the
//    baseline's, each with a warn limit and a fail limit (STATS checkTolerance). A change beyond the warn limit WARNS,
//    beyond the fail limit FAILS.
//
// Browser-safe: types and constants only.
import type { Tolerance } from '../stats/types';
import type { TelemetryDetail } from '../run/types';

/** The baseline file format's name and version (readers check both). */
export const BASELINE_FORMAT = 'bfg-regress-baseline';
export const BASELINE_VERSION = 1;
/** History entries kept in a baseline file (the oldest go first). */
export const HISTORY_MAX = 50;

/** The parts of the owner's brief section 23 a scenario stands for. */
export type SuiteSection = 'base' | 'forms' | 'elements' | 'enemies' | 'balance' | 'stress';

/** A figure: one number read from a run's result by a dotted path ('outcome.time', 'towers.0.dealt',
 *  'telemetry.elements.fire.explosions.count'). A path that does not exist in a result reads as 0 when it goes
 *  through telemetry.elements / telemetry.enemies (kinds that did nothing are left out of the telemetry), else as
 *  missing (null). */
export interface FigureDef {
  key: string;
  label: string;
  path: string;
  /** 's', 'damage', 'enemies', 'threat', 'gate', 'gold', 'count', 'tiles', '' ... */
  unit?: string;
  /** Which way is better for the defence (for the change column only; the verdict looks at the size). */
  higherIsBetter?: boolean;
  /** A tolerance of its own (else the defaults of the figure's key, else of its unit). */
  tolerance?: ToleranceSpec;
}

/** A warn limit and a fail limit, each the larger of an absolute amount and a share of the baseline
 *  (checkTolerance); `direction` says which way of change counts. */
export interface ToleranceSpec {
  warn: Tolerance;
  fail?: Tolerance | null;
  direction?: 'both' | 'increase' | 'decrease';
}

/** The tolerances file (balance/baselines/tolerances.json, optional): overrides by figure key, by unit, and by
 *  scenario and figure key. Everything left out keeps the built-in defaults (DEFAULT_TOLERANCES). */
export interface TolerancesFile {
  format: 'bfg-regress-tolerances';
  version: 1;
  description?: string;
  byFigure?: Record<string, ToleranceSpec>;
  byUnit?: Record<string, ToleranceSpec>;
  byScenario?: Record<string, Record<string, ToleranceSpec>>;
  /** Ratios of the relations (counters, equal investment). */
  relations?: ToleranceSpec;
  /** The stress figures: performance ratios and the deterministic peaks. */
  stress?: { ratio?: ToleranceSpec; peaks?: ToleranceSpec; memory?: ToleranceSpec };
}

/** One scenario of the suite. */
export interface SuiteEntry {
  /** A stored scenario's id (balance/scenarios/regress/** or stress/**). */
  scenario: string;
  section: SuiteSection;
  /** What it guards, in a few words ('armour', 'Gravity pull'). */
  covers: string;
  /** Seeds run and stored (default [1, 2]). */
  seeds?: number[];
  /** Figures read on top of the standard ones (STANDARD_FIGURES). */
  extra?: FigureDef[];
  /** Nothing may be dropped by a loop guard or budget in this scenario (an exact check; default true outside stress). */
  noDrops?: boolean;
  /** In the small slice (`--quick`, the test). */
  quick?: boolean;
}

/** A relation between two scenarios of the suite on one figure (the natural counters, equal-investment pairs):
 *  the ratio a / b, its baseline from the two baselines, and which side was better there. */
export interface RelationDef {
  id: string;
  label: string;
  a: string;
  b: string;
  figure: string;
  /** Lower is better (time to clear) or higher (threat eliminated). */
  better: 'lower' | 'higher';
}

/** What one seed's run gave, as stored. */
export interface SeedRecord {
  seed: number;
  stateHash: string;
  resultHash: string;
  figures: Record<string, number | null>;
}

/** One entry of a baseline's history: an explicit update, with its reason. */
export interface HistoryEntry {
  /** When (ISO date and time, UTC) and why. */
  at: string;
  reason: string;
  engine: { from: string | null; to: string };
  config: { from: string | null; to: string };
  scenarioHash: { from: string | null; to: string };
  stateHashes: { from: string[] | null; to: string[] };
  /** Figures (means over the seeds) that changed, with the old and new value. */
  changes: { figure: string; from: number | null; to: number | null }[];
}

/** A stored baseline: balance/baselines/<scenario id>.json (stress: balance/baselines/stress/<id>.json). */
export interface Baseline {
  format: typeof BASELINE_FORMAT;
  version: typeof BASELINE_VERSION;
  kind: 'regress' | 'stress';
  scenario: string;
  scenarioHash: string;
  section: SuiteSection;
  config: { id: string; hash: string };
  engine: string;
  detail: TelemetryDetail;
  /** Figure definitions as they were when it was made (label, unit, path). */
  figureDefs: { key: string; label: string; unit?: string; path: string }[];
  seeds: SeedRecord[];
  /** Means over the seeds (null when a figure was missing in every seed). */
  figures: Record<string, number | null>;
  /** Stress only: what the timings were compared with and the machine they were taken on. */
  perf?: StressPerf;
  /** The last update's reason and date. */
  made: { at: string; reason: string };
  history: HistoryEntry[];
}

/** The verdict of one row. 'changed': a hash differs because the run was asked to differ (another configuration);
 *  'info': shown, not judged (memory, raw milliseconds). */
export type Verdict = 'pass' | 'warn' | 'fail' | 'changed' | 'info';

/** One row of the comparison table. */
export interface CompareRow {
  scenario: string;
  figure: string;
  label: string;
  unit?: string;
  class: 'exact' | 'tolerance' | 'relation' | 'stress';
  baseline: number | string | null;
  now: number | string | null;
  /** now - baseline and its share of the baseline, when both are numbers. */
  change: number | null;
  relChange: number | null;
  verdict: Verdict;
  /** One sentence: why (checkTolerance's reason, the invariant, the hash's context). */
  note: string;
}

/** How a run's context differs from its baseline's: decides what a changed hash means. */
export interface HashContext {
  engineChanged: boolean;
  /** The configuration's id differs from the baseline's (a deliberate comparison: hashes are expected to differ). */
  configIdChanged: boolean;
  /** Same id, different hash (the game's numbers or the tunables registry changed). */
  configHashChanged: boolean;
  scenarioChanged: boolean;
}

/** One scenario's comparison. */
export interface ScenarioCompare {
  scenario: string;
  section: SuiteSection | null;
  status: 'pass' | 'warn' | 'fail';
  context: HashContext | null;
  rows: CompareRow[];
  /** Plain sentences for the person (a missing baseline, a determinism failure, an engine change). */
  notes: string[];
}

/** The whole run's summary (the --ci file is this, plus where the files went). */
export interface RegressSummary {
  format: 'bfg-regress-summary';
  version: 1;
  kind: 'regress.balance' | 'regress.stress';
  status: 'pass' | 'warn' | 'fail';
  counts: { scenarios: number; pass: number; warn: number; fail: number; rows: number; rowsWarn: number; rowsFail: number };
  engine: { now: string; baselines: string[]; changed: boolean };
  config: { id: string; hash: string };
  failures: { scenario: string; figure: string; note: string }[];
  warnings: { scenario: string; figure: string; note: string }[];
  scenarios: { scenario: string; status: 'pass' | 'warn' | 'fail' }[];
  runs: number;
}

/** Stress: what the timings of one scenario were, against the calibration run of the same process. */
export interface StressPerf {
  /** The calibration scenario and its own milliseconds a tick (median of its repeats) in that process. */
  calibration: { scenario: string; msPerTick: number; repeats: number };
  repeats: number;
  /** Median over the repeats. */
  msPerTick: number;
  maxTickMs: number;
  /** msPerTick / calibration, maxTickMs / calibration (dimensionless: comparable between machines). */
  ratio: number;
  worstRatio: number;
  /** Largest heap in use during the run (MB; null where not measurable), and its growth over the run. */
  heapPeakMb: number | null;
  heapGrowthMb: number | null;
  /** The machine and how busy it was (load average over a minute, per core). */
  machine: MachineNote;
}

export interface MachineNote {
  cpus: number;
  model: string;
  platform: string;
  runtime: string;
  /** One-minute load average divided by the number of cores, at the start of the run (null where unknown). */
  loadPerCore: number | null;
  note: string;
}
