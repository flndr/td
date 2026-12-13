// FINDINGS (second wave; concept/docs/balance/FINDINGS.md): what the framework flags for a person to look at, read
// from benchmark results (src/rpg/balance/bench/types.ts). A finding is a candidate for review, never a decision and
// never a proposed number: its texts say "X measured Y against Z in scenario S", never "raise" or "lower".
// REPORTS codes against these shapes.
//
// Browser-safe: types and constants only. Plain JSON, no dates (a report hashes the same on every machine).
import type { Provenance } from '../bench/types';

/** The findings format's version. Bumped when a field changes meaning; readers check it. */
export const FINDINGS_SCHEMA = 1;

/** How much a person should care, in plain words:
 *  - note:    a fact for the owner (two sources disagree, the game's own limit sits outside the brief's starting
 *             value), or a weak signal (one grade off, an uncertain band, a single run, a specialised build that
 *             may change its gun's profile on purpose);
 *  - look:    a clear measured difference, beyond the noise between seeds, against a target or a hypothesis band;
 *  - serious: clear and large (two grades off, beyond the brief's concern line, several times its neighbours),
 *             and not a single cell's luck.
 *  Every finding says why it has its severity (`severityReason`). */
export type Severity = 'note' | 'look' | 'serious';
/** Most severe first: the order reports print in. */
export const SEVERITIES: readonly Severity[] = ['serious', 'look', 'note'];

/** Which list of the owner's brief a finding belongs to:
 *  - strong: potentially overpowered (section 18.1);
 *  - weak:   potentially underpowered (section 18.2);
 *  - target: a target or a progression shape the measurement misses (an intended counter, a difficulty step, a
 *            threat cost far from its measured cost);
 *  - fact:   a fact for the owner, not a defect (two sources disagree; a section 14 limit outside the brief's value). */
export type FindingSide = 'strong' | 'weak' | 'target' | 'fact';

/** Where a figure of a finding comes from: the benchmarks' provenance (measured, derived, target, hypothesis, and
 *  'game': a number of the game's own data, read, not measured and not a target). Kept as a name for REPORTS. */
export type FigureProvenance = Provenance;

/** One observed figure, with where it comes from (a report must never pass a target off as a measurement). */
export interface FindingFigure {
  label: string;
  value: number | string | null;
  unit?: string;
  provenance: FigureProvenance;
  /** The interval behind it (as the benchmark gave it, or widened to the stricter level; `confidence` says which). */
  low?: number | null;
  high?: number | null;
  n?: number;
  /** STATS' verdict word or the band, when the cell had one. */
  verdict?: string;
  band?: string;
  target?: string | number | null;
}

/** How sure the finding is, from the statistics of the cells behind it. */
export interface FindingConfidence {
  /** What the finding rests on:
   *  - interval:  confidence intervals that clear the threshold (at `level`);
   *  - verdict:   the benchmark's own STATS verdict (clearly higher, clearly lower ...);
   *  - exact:     one run of a scenario without randomness (STATS' "deterministic");
   *  - no-spread: a figure with several runs but no interval given (weaker: severity at most note);
   *  - source:    a fact read from the data or the documents (no measurement). */
  basis: 'interval' | 'verdict' | 'exact' | 'no-spread' | 'source';
  /** The confidence level used, or null where none applies. */
  level: number | null;
  /** Runs behind the figure (the smallest sample involved). */
  n: number | null;
  /** One plain sentence. */
  text: string;
}

/** The benchmark (and the place in it) a finding was read from. */
export interface FindingSource {
  kind: string;
  /** The BenchmarkResult's id, or 'targets' for facts read from CONFIG's targets. */
  id: string;
  /** The BenchmarkResult's hash (or of the facts). */
  hash: string;
  table?: string;
  row?: string;
  column?: string;
  /** The file it was read from, relative to the repository root, when the command read one. */
  file?: string;
}

export interface Finding {
  /** Stable across runs: the same rule on the same subject gives the same id, whatever the seeds, the sample size
   *  or the run (`F-` and 12 hexadecimal digits of `key`). */
  id: string;
  /** The text the id is made from: rule, kind, table, row, column, configuration id. */
  key: string;
  /** The rule that fired (see the rules list in FINDINGS.md) and the brief's section it serves. */
  rule: string;
  section: string;
  side: FindingSide;
  /** A short title ("Cannon against Runner below the owner's grade"). */
  title: string;
  /** One plain sentence of what was seen: "X measured Y against Z in scenario S". Never advice. */
  seen: string;
  /** The affected configuration or build (a build key, an element branch, a wave, a policy, a threat cost). */
  subject: string;
  /** The scenario (or the benchmark's table) it was measured in. */
  scenario: string;
  /** What it was compared with ("the owner's table, target ++", "the median of comparable builds", "wave 14"). */
  baseline: string;
  figures: FindingFigure[];
  /** The configuration: id, hash, and its version when the configuration file gives one (null for production or
   *  when unknown: BenchmarkResult carries no version). */
  config: { id: string; hash: string; version: number | null };
  engine: string;
  seeds: number[];
  severity: Severity;
  severityReason: string;
  confidence: FindingConfidence;
  /** The command lines that run the numbers again (the cells' own reproductions first, then the benchmark's). */
  repro: string[];
  /** Where it was read; more than one when the same finding came out of several results (de-duplicated). */
  sources: FindingSource[];
  /** How far past its threshold, in the rule's own terms (grades, times, margins): orders the worst cases of a
   *  group. Not comparable between rules. */
  magnitude?: number;
  /** A grouped finding (one rule, one table, more than `groupAbove` findings): every member, worst first. The
   *  members keep their own stable ids, so a report can still say which one is new or gone. */
  members?: FindingMember[];
}

/** One finding inside a grouped finding. */
export interface FindingMember {
  id: string;
  subject: string;
  severity: Severity;
  title: string;
  seen: string;
}

/** A finding's place against an earlier report (`--against`). */
export type FindingStatus = 'new' | 'still-there' | 'gone';

/** One rule that ran. */
export interface RuleRun {
  rule: string;
  title: string;
  section: string;
  side: FindingSide;
  /** The results it read (kind/id). */
  inputs: string[];
  /** How many comparisons it made, and how many fired (before de-duplication). */
  checked: number;
  fired: number;
  /** With many comparisons at once, how many flags luck alone would give if nothing were really there, at the
   *  level the rule used. Null when the rule makes no statistical comparison. */
  luck: { level: number; expected: number; text: string } | null;
  /** When it ran but found nothing to read (its inputs were there without the columns it reads). */
  note?: string;
}

/** A rule that could not run because its input was missing. */
export interface RuleSkipped {
  rule: string;
  title: string;
  section: string;
  /** The kinds of result (or facts) it needs. */
  needs: string[];
  reason: string;
}

/** The comparison with an earlier report. */
export interface FindingsComparison {
  /** The earlier report's hash (and file, when the command read one). */
  against: { hash: string; file?: string };
  status: Record<string, FindingStatus>;
  /** Findings of the earlier report that this one no longer has (copied whole, so a report can show them). */
  gone: Finding[];
  counts: Record<FindingStatus, number>;
}

export interface FindingsReport {
  schema: typeof FINDINGS_SCHEMA;
  /** Every result read (and the facts, as kind 'targets'). */
  inputs: FindingSource[];
  /** The thresholds the rules used, with their hash (defaults in findings/thresholds.ts). */
  thresholds: { hash: string; values: unknown };
  rulesRan: RuleRun[];
  rulesSkipped: RuleSkipped[];
  /** Results read but left out: a quick result when a full one of the same kind is there (the command's --all keeps
   *  them). */
  leftOut?: (FindingSource & { reason: string })[];
  /** Most severe first, then by id. De-duplicated: one finding per id. */
  findings: Finding[];
  counts: Record<Severity, number>;
  /** Present when compared with an earlier report. */
  comparison?: FindingsComparison;
  /** A hash of inputs, thresholds, rules and findings (not of the comparison), stable key order. */
  hash: string;
}

/** Where the command writes the report: balance/out/findings.json. */
export const FINDINGS_FILE = 'findings.json';
