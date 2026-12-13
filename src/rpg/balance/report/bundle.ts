// Making, checking and reading report bundles (owner: REPORTS). Pure functions: the command reads the files and
// passes the parsed JSON in. Browser-safe.
import { BENCH_SCHEMA, type BenchmarkResult, type Provenance } from '../bench/types';
import { FINDINGS_SCHEMA, SEVERITIES, type FindingConfidence, type FindingFigure, type FindingSource, type FindingsReport } from '../findings/types';
import type { BalanceScenario } from '../scenario/types';
import { hashOf } from '../run/hash';
import { REPORT_FORMAT, REPORT_SCHEMA, type ConfigRef, type ReportBundle, type ReportFinding, type ReportMeta } from './types';

export interface BundleInput {
  title?: string;
  /** Parsed JSON of benchmark result files, with the file name each came from (for messages). */
  results: { source: string; value: unknown }[];
  /** Parsed JSON of FINDINGS' report, or null. */
  findings?: { source: string; value: unknown } | null;
  /** Parsed JSON of scenario lists written beside results (`<id>.scenarios.json`): only their ids and hashes enter
   *  the bundle (the definitions stay in those files, named in `file`). */
  scenarioSets?: { source: string; value: unknown }[];
  /** RUNNER's scenarioHash (passed in by the command, so this file needs none of the game's data); the canonical
   *  JSON hash of the whole definition when not given. */
  hashScenario?: (s: BalanceScenario) => string;
  command?: string;
  /** YYYY-MM-DD, passed in by the command. */
  date?: string | null;
}

/** Is this parsed JSON a benchmark result we can read? Returns the reason when not. */
export function checkBenchmark(v: unknown): string | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return 'not an object';
  const r = v as Partial<BenchmarkResult>;
  if (r.schema !== BENCH_SCHEMA) return `bench schema ${String(r.schema)} (this report reads ${BENCH_SCHEMA})`;
  if (typeof r.kind !== 'string' || typeof r.id !== 'string') return 'no kind or id';
  if (!Array.isArray(r.tables)) return 'no tables';
  for (const t of r.tables) {
    if (!t || !Array.isArray(t.columns) || !Array.isArray(t.rows)) return `table ${String(t?.id)} has no columns or rows`;
  }
  if (!r.config || typeof r.config.id !== 'string') return 'no configuration';
  return null;
}

/** The bundle from benchmark results and findings. Unreadable inputs are listed in `meta.skipped`, never fatal.
 *  When two results have the same kind and id, the later one in the input wins and the other is listed as skipped. */
export function makeBundle(input: BundleInput): ReportBundle {
  const skipped: string[] = [];
  const byKey = new Map<string, { r: BenchmarkResult; source: string }>();
  for (const { source, value } of input.results) {
    const why = checkBenchmark(value);
    if (why) { skipped.push(`${source}: ${why}`); continue; }
    const r = value as BenchmarkResult;
    const key = `${r.kind}\u0000${r.id}`;
    const before = byKey.get(key);
    if (before) skipped.push(`${before.source}: the same kind and id as ${source}; the later file is used`);
    byKey.set(key, { r, source });
  }
  const results = [...byKey.values()].map((x) => x.r).sort((a, b) => (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const engines = [...new Set(results.map((r) => r.engine).filter((e) => e !== undefined && e !== null))].sort();
  const configCount = new Map<string, { ref: ConfigRef; n: number }>();
  for (const r of results) {
    const k = `${r.config.id}\u0000${r.config.hash}`;
    const e = configCount.get(k);
    if (e) e.n++; else configCount.set(k, { ref: { id: r.config.id, hash: r.config.hash, ...(typeof r.config.version === 'number' ? { version: r.config.version } : {}) }, n: 1 });
  }
  const configs = [...configCount.values()].map((x) => x.ref);
  let config: ConfigRef | null = null;
  let best = 0;
  for (const { ref, n } of configCount.values()) if (n > best) { best = n; config = ref; }

  const scenarios: ReportBundle['scenarios'] = {};
  for (const r of results) {
    const tag = `${r.kind}/${r.id}`;
    for (const rp of r.repro ?? []) {
      const s = (scenarios[rp.scenario] ??= { hash: rp.scenarioHash, usedBy: [] });
      if (!s.usedBy.includes(tag)) s.usedBy.push(tag);
    }
    for (const [key, def] of Object.entries(r.scenarios ?? {})) {
      const s = (scenarios[key] ??= { hash: '', usedBy: [] });
      if (!s.usedBy.includes(tag)) s.usedBy.push(tag);
      s.definition = def as BalanceScenario;
      if (!s.hash) s.hash = (input.hashScenario ?? hashOf)(def as BalanceScenario);
    }
  }
  for (const { source, value } of input.scenarioSets ?? []) {
    const list = Array.isArray(value) ? value : value && typeof value === 'object' ? Object.values(value as Record<string, unknown>) : [];
    for (const def of list) {
      if (!def || typeof def !== 'object' || typeof (def as BalanceScenario).id !== 'string') continue;
      const id = (def as BalanceScenario).id;
      const s = (scenarios[id] ??= { hash: '', usedBy: [] });
      if (!s.hash) { try { s.hash = (input.hashScenario ?? hashOf)(def as BalanceScenario); } catch { s.hash = hashOf(def); } }
      if (!s.file) s.file = source;
    }
  }

  let findings: ReportBundle['findings'] = null;
  if (input.findings) {
    const f = readFindings(input.findings.value);
    if (typeof f === 'string') skipped.push(`${input.findings.source}: ${f}`);
    else findings = { ...f, raw: input.findings.value, source: input.findings.source };
  }

  const meta: ReportMeta = {
    command: input.command ?? '',
    date: input.date ?? null,
    sources: [...input.results.map((x) => x.source), ...(input.findings ? [input.findings.source] : [])],
    skipped,
  };
  const body = {
    format: REPORT_FORMAT, schema: REPORT_SCHEMA, benchSchema: BENCH_SCHEMA,
    title: input.title ?? 'Balance report',
    engines, configs, config, results, findings, scenarios,
    runs: results.reduce((a, r) => a + (r.runs || 0), 0),
  } as const;
  const out = { ...body, hash: '', meta } as ReportBundle;
  out.hash = bundleHash(out);
  return out;
}

/** The bundle's hash: everything but `meta`, `hash` and the findings file's name (where the inputs were read is
 *  metadata, not content). */
export function bundleHash(b: ReportBundle): string {
  const { hash: _h, meta: _m, findings, ...body } = b;
  void _h; void _m;
  let f: unknown = findings;
  if (findings) { const { source: _s, ...rest } = findings; void _s; f = rest; }
  return hashOf({ ...body, findings: f });
}

/** Reads a bundle back from parsed JSON: checks the format and schema, and that the hash still matches. Throws with
 *  the reason when it cannot be used. */
export function readBundle(v: unknown): ReportBundle {
  if (!v || typeof v !== 'object') throw new Error('a report bundle is a JSON object');
  const b = v as ReportBundle;
  if (b.format !== REPORT_FORMAT) throw new Error(`not a report bundle (format ${JSON.stringify(b.format)})`);
  if (b.schema !== REPORT_SCHEMA) throw new Error(`report schema ${String(b.schema)}; this version reads ${REPORT_SCHEMA}`);
  if (!Array.isArray(b.results)) throw new Error('a report bundle has no results');
  const h = bundleHash(b);
  if (h !== b.hash) throw new Error(`the bundle's hash ${b.hash} does not match its contents (${h}): it was edited by hand`);
  return b;
}

/* ---------------- findings ---------------- */

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v : typeof v === 'number' ? String(v) : undefined);
const provOf = (v: unknown): Provenance | undefined => (v === 'measured' || v === 'derived' || v === 'target' || v === 'hypothesis' || v === 'game' ? v : undefined);
/** A figure named 'target' without a provenance of its own is a target. */
const guessProv = (label: string, p: Provenance | undefined): Provenance | undefined => p ?? (/\btarget\b/i.test(label) ? 'target' : /\bhypothes/i.test(label) ? 'hypothesis' : undefined);
const num = (v: number) => String(Number(v.toPrecision(4)));

function refText(v: unknown): string | undefined {
  if (typeof v === 'string') return v || undefined;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    const id = str(o.id) ?? str(o.kind) ?? str(o.scenario);
    const extra = [o.version !== null && o.version !== undefined && str(o.version) ? `version ${str(o.version)}` : '', str(o.hash) ?? ''].filter(Boolean).join(', ');
    if (id) return extra ? `${id} (${extra})` : id;
  }
  return undefined;
}

/** FINDINGS' figure (or a loose one) as label, value text and provenance, with its interval, verdict, band and
 *  target as a detail line. */
function figureOf(label: string, x: unknown): ReportFinding['figures'][number] | null {
  if (x === undefined) return null;
  if (x === null) return { label, value: 'none' };
  if (typeof x === 'number') return { label, value: num(x), provenance: guessProv(label, undefined) };
  if (typeof x === 'string' || typeof x === 'boolean') return { label, value: String(x), provenance: guessProv(label, undefined) };
  if (typeof x !== 'object' || Array.isArray(x)) return { label, value: JSON.stringify(x) };
  const o = x as Partial<FindingFigure> & Record<string, unknown>;
  if (!('value' in o)) return null;
  const lab = str(o.label) ?? label;
  const unit = str(o.unit) ?? '';
  const v = o.value;
  const text = typeof v === 'number' ? num(v) : v === null || v === undefined ? 'none' : String(v);
  const d: string[] = [];
  if (typeof o.low === 'number' && typeof o.high === 'number') d.push(`interval ${num(o.low)} to ${num(o.high)}`);
  if (typeof o.n === 'number') d.push(`${o.n} runs`);
  if (o.verdict) d.push(String(o.verdict).replace(/-/g, ' '));
  if (o.band) d.push(`band ${o.band}`);
  if (o.target !== undefined && o.target !== null) d.push(`target ${o.target}`);
  return { label: lab, value: unit && typeof v === 'number' ? `${text} ${unit}` : text, provenance: guessProv(lab, provOf(o.provenance)), ...(d.length ? { detail: d.join(', ') } : {}) };
}

function figureList(v: unknown): ReportFinding['figures'] {
  const out: ReportFinding['figures'] = [];
  if (Array.isArray(v)) v.forEach((x, i) => { const f = figureOf(String(i + 1), x); if (f) out.push(f); });
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v as Record<string, unknown>)) { const f = figureOf(k, x); if (f) out.push(f); }
  return out;
}

function commandsOf(o: Record<string, unknown>): string[] {
  const out: string[] = [];
  const add = (x: unknown) => {
    if (typeof x === 'string' && x.trim()) out.push(x);
    else if (Array.isArray(x)) x.forEach(add);
    else if (x && typeof x === 'object') add((x as Record<string, unknown>).command);
  };
  add(o.repro);
  add(o.command);
  add(o.commands);
  return [...new Set(out)];
}

function sourceText(v: unknown): string | undefined {
  const one = (x: unknown) => {
    if (typeof x === 'string') return x;
    if (!x || typeof x !== 'object') return undefined;
    const s = x as Partial<FindingSource>;
    if (!s.kind) return undefined;
    const where = [s.table && `table ${s.table}`, s.row && `row ${s.row}`, s.column && `column ${s.column}`].filter(Boolean).join(', ');
    return `${s.kind}/${s.id ?? ''}${where ? ` (${where})` : ''}`;
  };
  const list = (Array.isArray(v) ? v : [v]).map(one).filter((x): x is string => !!x);
  return list.length ? list.join('; ') : undefined;
}

/** One finding (FINDINGS' Finding, or a looser object with similar fields) read into the fields a report shows. */
export function normaliseFinding(x: unknown, i = 0): ReportFinding {
  const o = (x ?? {}) as Record<string, unknown>;
  const seeds = Array.isArray(o.seeds) ? o.seeds.filter((s): s is number => typeof s === 'number') : typeof o.seed === 'number' ? [o.seed] : [];
  const conf = o.confidence as Partial<FindingConfidence> | undefined;
  return {
    id: str(o.id) ?? `finding-${i + 1}`,
    title: str(o.title) ?? str(o.seen) ?? str(o.rule) ?? `Finding ${i + 1}`,
    severity: (str(o.severity) ?? 'unknown').toLowerCase(),
    rule: str(o.rule),
    direction: str(o.direction),
    text: str(o.seen) ?? str(o.text) ?? str(o.description) ?? '',
    config: refText(o.config),
    scenario: str(o.scenario),
    baseline: str(o.baseline),
    seeds,
    figures: figureList(o.figures ?? o.metrics),
    commands: commandsOf(o),
    source: sourceText(o.sources ?? o.source),
    side: str(o.side),
    section: str(o.section),
    subject: str(o.subject),
    severityReason: str(o.severityReason),
    confidence: conf && typeof conf === 'object' ? str(conf.text) : str(o.confidence),
  };
}

/** The findings list of FINDINGS' report (or of a bare list) normalised; null when the value holds no list. */
export function normaliseFindings(v: unknown): ReportFinding[] | null {
  const list = Array.isArray(v) ? v : v && typeof v === 'object' ? (v as Record<string, unknown>).findings : undefined;
  if (!Array.isArray(list)) return null;
  return list.filter((x) => x && typeof x === 'object').map(normaliseFinding);
}

/** FINDINGS' report read for a bundle: the normalised findings, the rules that could not run, the luck notes, the
 *  findings gone since its own earlier report. A string says why it cannot be read. */
export function readFindings(v: unknown): Omit<NonNullable<ReportBundle['findings']>, 'raw' | 'source'> | string {
  const list = normaliseFindings(v);
  if (list === null) return 'not a findings report this report can read (no list of findings)';
  const r = (Array.isArray(v) ? {} : v) as Partial<FindingsReport>;
  if (r.schema !== undefined && r.schema !== FINDINGS_SCHEMA) return `findings schema ${String(r.schema)}; this report reads ${FINDINGS_SCHEMA}`;
  return {
    list,
    ...(typeof r.hash === 'string' ? { hash: r.hash } : {}),
    skipped: Array.isArray(r.rulesSkipped) ? r.rulesSkipped.map((x) => ({ rule: x.rule, title: x.title, reason: x.reason })) : [],
    rules: Array.isArray(r.rulesRan) ? r.rulesRan.map((x) => ({ rule: x.rule, title: x.title, section: x.section, side: x.side, checked: x.checked, fired: x.fired, luck: x.luck ? x.luck.text : null, note: x.note ?? null })) : [],
    gone: r.comparison && Array.isArray(r.comparison.gone) ? r.comparison.gone.map(normaliseFinding) : [],
  };
}

/** Severity words in the order a report lists them: FINDINGS' own (serious, look, note), then other words. */
export const SEVERITY_ORDER = [...SEVERITIES, 'critical', 'high', 'medium', 'low', 'info'];
export function severityRank(s: string): number {
  const i = SEVERITY_ORDER.indexOf(s);
  return i < 0 ? SEVERITY_ORDER.length : i;
}

/** How many findings of each severity, in report order. */
export function findingCounts(list: readonly ReportFinding[]): [string, number][] {
  const m = new Map<string, number>();
  for (const f of list) m.set(f.severity, (m.get(f.severity) ?? 0) + 1);
  return [...m].sort((a, b) => severityRank(a[0]) - severityRank(b[0]) || (a[0] < b[0] ? -1 : 1));
}
