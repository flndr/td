// The shapes of the reports (owner: REPORTS; concept/docs/balance/REPORTS.md). A report bundle is everything one
// report shows, as plain JSON with its own schema version: the benchmark results (src/rpg/balance/bench/types.ts,
// unchanged), the findings (FINDINGS' report, read as it is), the configuration and engine behind them, the
// scenarios, and the run's metadata. CSV, HTML, comparisons and history summaries are all made from a bundle by pure
// functions, so the Balance Lab page can make the same reports in a browser.
//
// Browser-safe: types and constants only.
import type { BenchmarkResult, Provenance } from '../bench/types';
import type { BalanceScenario } from '../scenario/types';

/** The report bundle's format version. Bumped when a field changes meaning; readers check it. */
export const REPORT_SCHEMA = 1;
/** The format's name, so that a bundle is recognised as one whatever its file is called. */
export const REPORT_FORMAT = 'bfg-balance-report';

/** A configuration as reports name it. */
/** A configuration as reports name it; `version` is the configuration file's own version, when the result gave it. */
export interface ConfigRef { id: string; hash: string; version?: number }

/** One finding as a report shows it: FINDINGS' finding read into the fields of the owner's brief 18.3 (configuration,
 *  scenario, baseline, observed figures, version, seed, severity, reproduction). The bundle keeps FINDINGS' own
 *  objects unchanged in `findings.raw`; this is the normalised view (`normaliseFindings`). */
export interface ReportFinding {
  id: string;
  title: string;
  /** FINDINGS' word ('serious', 'look', 'note'), lower case. */
  severity: string;
  /** What kind of check flagged it (FINDINGS' rule), when given. */
  rule?: string;
  /** Over- or under-powered, or another direction, when given. */
  direction?: string;
  /** Plain sentences: what was observed. */
  text: string;
  config?: string;
  scenario?: string;
  baseline?: string;
  seeds: number[];
  /** Observed figures, as label and text (already formatted by FINDINGS or by us). */
  figures: { label: string; value: string; provenance?: Provenance; detail?: string }[];
  /** The commands that reproduce it. */
  commands: string[];
  /** Which benchmark (kind / id, table, row, column) it was read from, when given. */
  source?: string;
  /** FINDINGS' side (strong, weak, target, fact), the brief's section, the subject, why this severity, and how sure
   *  it is, when given. */
  side?: string;
  section?: string;
  subject?: string;
  severityReason?: string;
  confidence?: string;
}

/** Where a bundle's inputs came from and how it was made (never hashed). */
export interface ReportMeta {
  /** The command line that made the bundle. */
  command: string;
  /** The date given by the command (YYYY-MM-DD), or null. Pure functions never read the clock. */
  date: string | null;
  /** The files read, relative to the repository root. */
  sources: string[];
  /** Inputs that could not be used, one sentence each (a file that is not JSON, an unknown schema ...). */
  skipped: string[];
}

export interface ReportBundle {
  format: typeof REPORT_FORMAT;
  schema: typeof REPORT_SCHEMA;
  /** The bench result schema the results were written in (bench/types.ts BENCH_SCHEMA). */
  benchSchema: number;
  title: string;
  /** The engine hashes the results were made on (one, normally; more is shown as a warning). */
  engines: string[];
  /** Every configuration behind the results. */
  configs: ConfigRef[];
  /** The configuration snapshot the report is about: the configuration of most results (the first when tied). */
  config: ConfigRef | null;
  /** The benchmark results, unchanged, ordered by kind then id. */
  results: BenchmarkResult[];
  /** FINDINGS' report, unchanged (`raw`), and the normalised list. null when no findings were given. */
  findings: {
    raw: unknown; list: ReportFinding[]; source: string | null;
    /** FINDINGS' report hash, the rules that ran (what they compared, how many fired, how many flags luck alone
     *  would give, their note), the rules that could not run (and why), and findings gone since FINDINGS' own earlier
     *  report, when its report has them. Older wording: the luck notes of rules that made many
     *  comparisons, and findings gone since FINDINGS' own earlier report, when its report has them. */
    hash?: string;
    skipped: { rule: string; title: string; reason: string }[];
    rules: { rule: string; title: string; section: string; side: string; checked: number; fired: number; luck: string | null; note: string | null }[];
    gone: ReportFinding[];
  } | null;
  /** Every scenario named by the results: its hash, the results that used it, its definition when a result
   *  carried it, and the file that holds its definition when it came from a scenario list written beside a result. */
  scenarios: Record<string, { hash: string; usedBy: string[]; definition?: BalanceScenario; file?: string }>;
  /** Runs behind all results together. */
  runs: number;
  /** A hash of everything but `meta` and `hash` (equal bundles have equal hashes). */
  hash: string;
  meta: ReportMeta;
}

/* ---------------- comparisons ---------------- */

/** A cell compared between two bundles (A = earlier or baseline, B = later or candidate). */
export interface CellChange {
  table: string;
  row: string;
  rowLabel: string;
  column: string;
  columnLabel: string;
  provenance: Provenance;
  unit: string;
  a: number | string | null;
  b: number | string | null;
  /** b - a for numbers, null otherwise. */
  difference: number | null;
  /** STATS' verdict word ('clearly-higher', 'clearly-lower', 'no-clear-difference', 'too-few-samples') for numbers
   *  with their spread; 'changed' / 'same' for text; 'new' / 'gone' when on one side only. */
  verdict: string;
  /** STATS' basis ('statistical', 'constant', 'deterministic', 'insufficient') or ''. */
  basis: string;
  /** STATS' sentence, or ours for text. */
  reason: string;
  /** The target the cell is compared with, and whether it met it on each side. */
  target?: string | number | null;
  meetsA?: boolean | null;
  meetsB?: boolean | null;
}

export interface ResultComparison {
  kind: string;
  /** The benchmark's id on each side (null when only on one side). */
  a: string | null;
  b: string | null;
  title: string;
  /** Cells whose value or verdict differs (same cells left out), and how many cells were compared. */
  changes: CellChange[];
  compared: number;
  /** Changes whose verdict is clearly higher or lower, or whose target met turned. */
  clear: number;
}

/** Today against an earlier bundle, or a candidate configuration against a baseline. */
export interface BundleComparison {
  format: typeof REPORT_FORMAT;
  schema: typeof REPORT_SCHEMA;
  kind: 'bundles' | 'configs';
  title: string;
  a: { title: string; hash: string; config: ConfigRef | null; engines: string[]; date: string | null; label: string };
  b: { title: string; hash: string; config: ConfigRef | null; engines: string[]; date: string | null; label: string };
  /** CONFIG's difference of the numbers (configs only; null when not given): path, value on A, value on B. */
  configDiff: { path: string; a: number | null; b: number | null }[] | null;
  results: ResultComparison[];
  /** Benchmarks on one side only. */
  onlyA: { kind: string; id: string; title: string }[];
  onlyB: { kind: string; id: string; title: string }[];
  /** Findings by id: new on B, gone from A, on both. */
  findings: { added: ReportFinding[]; gone: ReportFinding[]; kept: number } | null;
  /** Notes a reader must see (different engines, comparison without seeds ...). */
  notes: string[];
}

/* ---------------- history ---------------- */

/** One table's headline figures: per numeric measured or derived column, the mean of the cells and how many have a
 *  value; per target column, how many cells meet it. */
export interface TableHeadline {
  table: string;
  title: string;
  rows: number;
  /** Measured and derived numeric columns: key, the mean over the rows (null when none has a number), and how many
   *  rows have one. */
  columns: { key: string; mean: number | null; cells: number }[];
  /** Cells with a target: how many meet it, how many do not. */
  meets: number;
  misses: number;
}

/** The small summary of one report run kept in balance/history/ (committed). */
export interface HistoryEntry {
  format: 'bfg-balance-history';
  schema: typeof REPORT_SCHEMA;
  /** The date the command passed in (YYYY-MM-DD). */
  date: string;
  title: string;
  bundle: string;
  engines: string[];
  config: ConfigRef | null;
  configs: ConfigRef[];
  runs: number;
  results: { kind: string; id: string; hash: string; runs: number; seeds: number; tables: TableHeadline[] }[];
  findings: { total: number; bySeverity: Record<string, number>; ids: string[] } | null;
}
