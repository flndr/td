// The shape of a rule and the one way a finding is made (FINDINGS). A rule is a small pure function over benchmark
// results (and, for two rules, CONFIG's facts), with its thresholds passed in. Browser-safe.
import type { BenchCell, BenchColumn, BenchRow, BenchTable, BenchmarkResult } from '../bench/types';
import { stableHash } from '../config/hash';
import type { LimitRow } from '../targets';
import type { SourceDifference } from '../targets/types';
import type { Thresholds } from './thresholds';
import type { Finding, FindingConfidence, FindingFigure, FindingSide, Severity } from './types';

/** Facts read from CONFIG's targets (the command fills them from src/rpg/balance/targets). */
export interface Facts {
  sourceDifferences?: SourceDifference[];
  limits?: LimitRow[];
}

export interface RuleContext {
  results: readonly BenchmarkResult[];
  facts: Facts;
  t: Thresholds;
  /** Configuration versions by id, when the caller knows them (the command reads balance/configs). */
  configVersions: Readonly<Record<string, number | null>>;
  /** The file each result was read from, by `kind/id`. */
  files: Readonly<Record<string, string>>;
}

export interface RuleOutput {
  /** Results read (kind/id). */
  inputs: string[];
  /** Comparisons made. */
  checked: number;
  /** The confidence level used for them (null when the rule makes no statistical comparison). */
  level: number | null;
  findings: Finding[];
  note?: string;
}

export interface Rule {
  id: string;
  section: string;
  side: FindingSide;
  title: string;
  /** For the guide and `--help`: what it looks at, when it fires, what it cannot see. */
  looks: string;
  fires: string;
  blind: string;
  /** Kinds of result it reads ('matrix.' means every MATRIX kind), or 'fact:sourceDifferences' / 'fact:limits'.
   *  It runs when at least one is present. */
  needs: string[];
  run(ctx: RuleContext): RuleOutput;
}

/** The level a rule judges at: the stricter one when it makes many comparisons at once. */
export function levelFor(ctx: RuleContext, checks: number): number {
  return checks >= ctx.t.manyChecks ? ctx.t.strictLevel : ctx.t.level;
}

/** Options for `judge` at a level. */
export function judging(ctx: RuleContext, level: number, col?: BenchColumn): { level: number; base: number; minSamples: number; scale: number } {
  return { level, base: ctx.t.level, minSamples: ctx.t.minSamples, scale: col?.unit === '%' ? 0.01 : 1 };
}

export const resultKey = (r: BenchmarkResult): string => `${r.kind}/${r.id}`;

/** A finding's id from its key: `F-` and 12 hexadecimal digits. */
export const findingId = (key: string): string => `F-${stableHash(key).slice(0, 12)}`;

const ORDER: Severity[] = ['note', 'look', 'serious'];
export const severityRank = (s: Severity): number => ORDER.indexOf(s);

export interface FindingInput {
  rule: Rule;
  ctx: RuleContext;
  result?: BenchmarkResult;
  table?: BenchTable;
  row?: BenchRow;
  column?: BenchColumn;
  /** More of the key, when one table place can give several findings of one rule (a pair of waves). */
  keyExtra?: string;
  title: string;
  seen: string;
  subject: string;
  scenario: string;
  baseline: string;
  figures: FindingFigure[];
  severity: Severity;
  severityReason: string;
  confidence: FindingConfidence;
  /** The cells behind it, for their reproduction commands. */
  cells?: BenchCell[];
  /** For facts: a hash of what was read. */
  factHash?: string;
  /** How far past its threshold (orders the worst cases of a group). */
  magnitude?: number;
}

/** Makes a finding: the stable id, the configuration, seeds and reproduction commands from the result. A figure
 *  without an interval or spread caps the severity at note (section 19: variability must be considered). */
export function makeFinding(p: FindingInput): Finding {
  const r = p.result;
  const key = [p.rule.id, r?.kind ?? 'targets', p.table?.id ?? '', p.row?.key ?? '', p.column?.key ?? '', p.keyExtra ?? '', r?.config.id ?? ''].join('|');
  let severity = p.severity, reason = p.severityReason;
  if (p.confidence.basis === 'no-spread' && severity !== 'note') {
    severity = 'note';
    // without spread nothing is "clear": say what was seen, then why it stays a note
    reason = `${reason.replace(/\bclearly /gi, '').replace(/^./, (c) => c.toUpperCase())} Kept at note: the benchmark gave no interval or spread, so the noise is unknown.`;
  }
  const repro: string[] = [];
  const seeds = new Set<number>();
  const scen = new Set<string>();
  for (const c of p.cells ?? []) for (const i of c.repro ?? []) {
    const x = r?.repro[i];
    if (!x) continue;
    if (!repro.includes(x.command)) repro.push(x.command);
    seeds.add(x.seed);
    scen.add(x.scenario);
  }
  if (r && !repro.includes(r.command)) repro.push(r.command);
  if (!r) repro.push('bun scripts/balance.ts config targets');
  const seedList = seeds.size ? [...seeds].sort((a, b) => a - b) : [...(r?.seeds ?? [])];
  const scenario = scen.size ? `${p.scenario} (${[...scen].sort().join(', ')})` : p.scenario;
  return {
    id: findingId(key),
    key,
    rule: p.rule.id,
    section: p.rule.section,
    side: p.rule.side,
    title: p.title,
    seen: p.seen,
    subject: p.subject,
    scenario,
    baseline: p.baseline,
    figures: p.figures,
    config: r ? { id: r.config.id, hash: r.config.hash, version: p.ctx.configVersions[r.config.id] ?? null } : { id: 'production', hash: '', version: null },
    engine: r?.engine ?? '',
    seeds: seedList,
    severity,
    severityReason: reason,
    confidence: p.confidence,
    repro,
    ...(p.magnitude !== undefined && Number.isFinite(p.magnitude) ? { magnitude: Math.round(p.magnitude * 1e4) / 1e4 } : {}),
    sources: [r
      ? { kind: r.kind, id: r.id, hash: r.hash, table: p.table?.id, row: p.row?.key, column: p.column?.key, file: p.ctx.files[resultKey(r)] }
      : { kind: 'targets', id: 'targets', hash: p.factHash ?? '' }],
  };
}
