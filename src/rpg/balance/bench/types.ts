// The one shape every benchmark hands on (owner: the lead; concept/docs/next/BALANCE_BUILD.md, "The second wave").
// A benchmark (a tower-against-enemy matrix, an equal-investment comparison, a synergy measurement, a wave
// difficulty curve ...) runs many scenarios and gives back ONE BenchmarkResult: tables of cells, each column marked
// measured, target, hypothesis or derived, with enough to run every number again. FINDINGS reads these to flag
// things; REPORTS turns them into JSON, CSV and HTML; REGRESS stores them as baselines. Nobody invents a second
// shape: if a field is missing, ask the lead.
//
// Browser-safe: types and constants only. Plain JSON, no dates and no wall-clock times inside (a result must hash
// the same on every machine); timings go to `meta`, which is never hashed.
import type { BalanceScenario } from '../scenario/types';

/** The benchmark result format's version. Bumped when a field changes meaning; readers check it. */
export const BENCH_SCHEMA = 1;

/** Where a number comes from. A report always shows this: a person must never mistake a target for a measurement.
 *  - measured:   came out of runs of the game's fight;
 *  - derived:    computed from measured numbers (a ratio, a share, a difference, a band);
 *  - target:     what the design hopes for (the owner's tables; src/rpg/balance/targets);
 *  - hypothesis: a starting guess from the owner's brief that nothing has confirmed;
 *  - game:       a number of the game's own data as it stands (a threat cost, a price, a limit): neither measured
 *                nor hoped for, simply what the game uses today. */
export type Provenance = 'measured' | 'derived' | 'target' | 'hypothesis' | 'game';

/** One cell. A plain number, text or null (no value, with the reason in a full cell's `note`) is allowed where
 *  nothing more is known; use the full form when there is a sample behind the number. */
export interface BenchCell {
  /** The figure shown (a mean, a ratio, a grade such as '++'); null = no value (say why in `note`). */
  value: number | string | null;
  /** How many runs are behind it. */
  n?: number;
  /** Interval around `value` (STATS' confidence interval) and its spread; null when there is none (one exact run). */
  low?: number | null;
  high?: number | null;
  sd?: number | null;
  /** A band or grade the value falls in ('strong counter', 'situational', '++' ...), and the target it is compared
   *  with, when the table has one. */
  band?: string;
  target?: string | number | null;
  /** STATS' verdict word when this cell is a comparison ('clearly-higher' ...). */
  verdict?: string;
  /** Does the measured value meet the target? null when there is no target or no value. */
  meets?: boolean | null;
  /** One short sentence a person can read: why null, what is odd. */
  note?: string;
  /** How to run exactly this number again (indices into BenchmarkResult.repro). */
  repro?: number[];
  /** The value per seed behind `value`, when the benchmark keeps them: lets a later comparison of two results pair
   *  the seeds (STATS comparePaired) instead of comparing two means. Optional; leave out for big tables. */
  values?: { seed: number; value: number }[];
}

export type BenchValue = BenchCell | number | string | null;

export interface BenchColumn {
  key: string;
  label: string;
  /** 'hp', 'damage', 'dps', 'gold', 's', '%', 'x' (a ratio), 'threat', 'waves', '' ... */
  unit?: string;
  provenance: Provenance;
  higherIsBetter?: boolean;
  /** One sentence: what exactly the column is and how it was computed. */
  description?: string;
}

export interface BenchRow {
  key: string;
  label: string;
  /** For grouping rows in a report (a weapon, an element, a policy). */
  group?: string;
  cells: Record<string, BenchValue>;
}

/** How a report should draw the table when it can do more than a grid. */
export type BenchView = 'table' | 'heatmap' | 'bars' | 'curve';

export interface BenchTable {
  id: string;
  title: string;
  /** Two or three plain sentences: what was run, against what, what a cell means, what it does not mean. */
  description: string;
  /** What a row is ('gun', 'element', 'wave', 'policy' ...). */
  rowLabel: string;
  columns: BenchColumn[];
  rows: BenchRow[];
  view?: BenchView;
  /** Which columns a chart of this table should draw (keys, the main one first). Without it a report guesses. */
  chart?: { columns: string[] };
}

/** Everything needed to run one number again by hand. */
export interface Repro {
  /** A stored scenario's id, or the key of an inline scenario in BenchmarkResult.scenarios. */
  scenario: string;
  scenarioHash: string;
  seed: number;
  /** Configuration id ('production' for the game's own numbers). */
  config: string;
  /** The command line that repeats it (`bun scripts/balance.ts simulate ...`). */
  command: string;
  /** The run's result hash, to check that the repeat gave the same thing. */
  resultHash?: string;
}

export interface BenchmarkResult {
  schema: typeof BENCH_SCHEMA;
  /** The benchmark's kind, dotted by owner: 'matrix.tower-enemy', 'matrix.element-enemy', 'invest.forms',
   *  'invest.keystones', 'invest.equal', 'support.counterfactual', 'support.synergy', 'progress.waves',
   *  'progress.game', 'progress.threat', 'progress.economy', 'regress.stress' ... */
  kind: string;
  /** Unique within its kind (kind + the options that change the answer), safe as a file name. */
  id: string;
  title: string;
  /** Three to six plain sentences a person reads first: what this measured and the main thing it shows. Facts only;
   *  no advice about changing numbers. */
  summary: string;
  /** The command line that made it. */
  command: string;
  /** Engine hash, configuration and seeds behind it. */
  engine: string;
  /** `version` is the configuration file's own version number, when the benchmark knows it. */
  config: { id: string; hash: string; version?: number };
  seeds: number[];
  /** How many runs it took. */
  runs: number;
  tables: BenchTable[];
  /** Caveats and limits, one sentence each ("one lane shape only", "bosses not included"). */
  notes: string[];
  /** Scenarios generated in code for this benchmark, by key, so that a finding can be reproduced without the
   *  generator (stored scenarios are named by id in `repro` instead). May be left out when `repro` commands
   *  regenerate them. */
  scenarios?: Record<string, BalanceScenario>;
  repro: Repro[];
  /** A hash of everything above (stable key order), so that equal benchmarks have equal hashes. */
  hash: string;
  /** Wall clock and machine facts. Never hashed. */
  meta?: { ms?: number; jobs?: number; cached?: number };
}

/** Where benchmark results live on disk (io writes them): balance/out/bench/<kind>/<id>.json. */
export const BENCH_DIR = 'bench';
