// Running the rules over benchmark results (FINDINGS): which rules can run, de-duplication, stable order, the luck
// estimate, the report and its hash, and the comparison with an earlier report. Pure; browser-safe.
import { BENCH_SCHEMA, type BenchmarkResult } from '../bench/types';
import { stableHash } from '../config/hash';
import { resultKey, severityRank, type Facts, type Rule, type RuleContext } from './rule';
import { RULES } from './rules';
import { thresholdsWith, type Thresholds } from './thresholds';
import { FINDINGS_SCHEMA, SEVERITIES, type Finding, type FindingSource, type FindingStatus, type FindingsReport, type RuleRun, type RuleSkipped, type Severity } from './types';

export interface FindingsOptions {
  facts?: Facts;
  thresholds?: Partial<Thresholds>;
  /** Only these rules (ids, or a prefix ending in '.': 'strong.'). */
  rules?: readonly string[];
  configVersions?: Readonly<Record<string, number | null>>;
  /** The file each result came from, by `kind/id`. */
  files?: Readonly<Record<string, string>>;
}

/** Is this JSON a BenchmarkResult this reader understands? The reason when it is not. */
export function asBenchmark(json: unknown): { ok: true; result: BenchmarkResult } | { ok: false; reason: string } {
  if (!json || typeof json !== 'object') return { ok: false, reason: 'not an object' };
  const r = json as Partial<BenchmarkResult>;
  if (r.schema !== BENCH_SCHEMA) return { ok: false, reason: `schema ${String(r.schema)}, this reader knows ${BENCH_SCHEMA}` };
  if (typeof r.kind !== 'string' || typeof r.id !== 'string') return { ok: false, reason: 'no kind or id' };
  if (!Array.isArray(r.tables) || !Array.isArray(r.repro) || !r.config || !Array.isArray(r.seeds)) return { ok: false, reason: 'no tables, repro, config or seeds' };
  return { ok: true, result: r as BenchmarkResult };
}

const ruleMatches = (rule: Rule, filter: readonly string[] | undefined): boolean =>
  !filter || !filter.length || filter.some((f) => (f.endsWith('.') ? rule.id.startsWith(f) : rule.id === f));

function canRun(rule: Rule, results: readonly BenchmarkResult[], facts: Facts): boolean {
  return rule.needs.some((n) => {
    if (n === 'fact:sourceDifferences') return !!facts.sourceDifferences;
    if (n === 'fact:limits') return !!facts.limits;
    return results.some((r) => (n.endsWith('.') ? r.kind.startsWith(n) : r.kind === n));
  });
}

/** One finding per id: the most severe, then the one with the most runs behind it; sources and reproductions of
 *  all of them kept. */
export function dedupe(list: readonly Finding[]): Finding[] {
  const by = new Map<string, Finding>();
  for (const f of list) {
    const e = by.get(f.id);
    if (!e) { by.set(f.id, { ...f, sources: [...f.sources], repro: [...f.repro] }); continue; }
    const better = severityRank(f.severity) > severityRank(e.severity) || (f.severity === e.severity && (f.confidence.n ?? 0) > (e.confidence.n ?? 0));
    const base = better ? { ...f } : e;
    const sources = [...e.sources, ...f.sources].filter((s, i, a) => a.findIndex((x) => x.kind === s.kind && x.id === s.id && x.hash === s.hash) === i);
    const repro = [...(better ? f.repro : e.repro), ...(better ? e.repro : f.repro)].filter((c, i, a) => a.indexOf(c) === i);
    by.set(f.id, { ...base, sources, repro });
  }
  return sortFindings([...by.values()]);
}

/** Most severe first, then by id. */
export const sortFindings = (list: Finding[]): Finding[] =>
  list.sort((a, b) => severityRank(b.severity) - severityRank(a.severity) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

function countOf(list: readonly Finding[]): Record<Severity, number> {
  const c = { note: 0, look: 0, serious: 0 } as Record<Severity, number>;
  for (const f of list) c[f.severity]++;
  return c;
}

/** The report's hash: inputs, thresholds, rules and findings; not the comparison, not files. */
function reportHash(r: Omit<FindingsReport, 'hash'>): string {
  const strip = (s: FindingSource) => ({ ...s, file: undefined });
  return stableHash(JSON.stringify({
    schema: r.schema, inputs: r.inputs.map(strip), thresholds: r.thresholds.hash, rulesRan: r.rulesRan, rulesSkipped: r.rulesSkipped,
    findings: r.findings.map((f) => ({ ...f, sources: f.sources.map(strip) })),
  }));
}

/** Runs the rules over the results and returns the report. Never changes a result. */
export function runFindings(results: readonly BenchmarkResult[], options: FindingsOptions = {}): FindingsReport {
  const t = thresholdsWith(options.thresholds);
  const facts = options.facts ?? {};
  const sorted = [...results].sort((a, b) => (resultKey(a) < resultKey(b) ? -1 : resultKey(a) > resultKey(b) ? 1 : 0));
  const ctx: RuleContext = { results: sorted, facts, t, configVersions: options.configVersions ?? {}, files: options.files ?? {} };
  const rulesRan: RuleRun[] = [];
  const rulesSkipped: RuleSkipped[] = [];
  const all: Finding[] = [];
  for (const rule of RULES) {
    if (!ruleMatches(rule, options.rules)) continue;
    if (!canRun(rule, sorted, facts)) {
      rulesSkipped.push({ rule: rule.id, title: rule.title, section: rule.section, needs: rule.needs, reason: `no input of ${rule.needs.join(', ')}` });
      continue;
    }
    const o = rule.run(ctx);
    const run: RuleRun = {
      rule: rule.id, title: rule.title, section: rule.section, side: rule.side, inputs: o.inputs, checked: o.checked, fired: o.findings.length,
      luck: o.level === null || o.checked === 0 ? null : luck(o.checked, o.level),
    };
    const loose = o.findings.filter((f) => f.confidence.basis === 'no-spread').length;
    if (o.note) run.note = o.note;
    else if (loose) run.note = `${loose} of its findings rest on figures without interval or spread (one run, or none given): kept at note, run more seeds`;
    rulesRan.push(run);
    all.push(...o.findings);
  }
  const findings = dedupe(all);
  const inputs: FindingSource[] = sorted.map((r) => ({ kind: r.kind, id: r.id, hash: r.hash, file: ctx.files[resultKey(r)] }));
  if (facts.sourceDifferences || facts.limits) inputs.push({ kind: 'targets', id: 'targets', hash: stableHash(JSON.stringify(facts)) });
  const thresholds = { hash: stableHash(JSON.stringify(t)), values: t };
  const body: Omit<FindingsReport, 'hash'> = { schema: FINDINGS_SCHEMA, inputs, thresholds, rulesRan, rulesSkipped, findings, counts: countOf(findings) };
  return { ...body, hash: reportHash(body) };
}

/** How many of `checked` one-sided comparisons would fire by luck alone at `level` if nothing were there. */
export function luck(checked: number, level: number): { level: number; expected: number; text: string } {
  const expected = Math.round(checked * (1 - level) / 2 * 100) / 100;
  return { level, expected, text: `${checked} comparisons at ${Math.round(level * 1000) / 10}%: about ${expected} flags would come from luck alone if nothing were there.` };
}

/** Marks each finding new or still there against an earlier report, and lists the ones that are gone. */
export function compareFindings(now: FindingsReport, earlier: FindingsReport, file?: string): FindingsReport {
  const before = new Map(earlier.findings.map((f) => [f.id, f]));
  const ids = new Set(now.findings.map((f) => f.id));
  const status: Record<string, FindingStatus> = {};
  for (const f of now.findings) status[f.id] = before.has(f.id) ? 'still-there' : 'new';
  // a finding of a rule that did not run now (its input missing) is not "gone": we cannot tell
  const ranNow = new Set(now.rulesRan.map((r) => r.rule));
  const gone = earlier.findings.filter((f) => !ids.has(f.id) && ranNow.has(f.rule));
  for (const f of gone) status[f.id] = 'gone';
  const counts = { new: 0, 'still-there': 0, gone: 0 } as Record<FindingStatus, number>;
  for (const s of Object.values(status)) counts[s]++;
  return { ...now, comparison: { against: file ? { hash: earlier.hash, file } : { hash: earlier.hash }, status, gone, counts } };
}

/** The findings of some severities only (counts follow; the hash stays the full report's). */
export function filterSeverity(report: FindingsReport, severities: readonly Severity[]): FindingsReport {
  const findings = report.findings.filter((f) => severities.includes(f.severity));
  return { ...report, findings, counts: countOf(findings) };
}

export { SEVERITIES };
