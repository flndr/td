// Making, checking and reading report bundles (owner: REPORTS). Pure functions: the command reads the files and
// passes the parsed JSON in. Browser-safe.
import { BENCH_SCHEMA, type BenchmarkResult } from '../bench/types';
import type { BalanceScenario } from '../scenario/types';
import { hashOf } from '../run/hash';
import { REPORT_FORMAT, REPORT_SCHEMA, type ConfigRef, type ReportBundle, type ReportFinding, type ReportMeta } from './types';

export interface BundleInput {
  title?: string;
  /** Parsed JSON of benchmark result files, with the file name each came from (for messages). */
  results: { source: string; value: unknown }[];
  /** Parsed JSON of FINDINGS' report, or null. */
  findings?: { source: string; value: unknown } | null;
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
    if (e) e.n++; else configCount.set(k, { ref: { id: r.config.id, hash: r.config.hash }, n: 1 });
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
      if (!s.hash) s.hash = hashOf(def);
    }
  }

  let findings: ReportBundle['findings'] = null;
  if (input.findings) {
    const list = normaliseFindings(input.findings.value);
    if (list === null) skipped.push(`${input.findings.source}: not a findings report this report can read`);
    else findings = { raw: input.findings.value, list, source: input.findings.source };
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
  return { ...body, hash: hashOf(body), meta } as ReportBundle;
}

/** Reads a bundle back from parsed JSON: checks the format and schema, and that the hash still matches. Throws with
 *  the reason when it cannot be used. */
export function readBundle(v: unknown): ReportBundle {
  if (!v || typeof v !== 'object') throw new Error('a report bundle is a JSON object');
  const b = v as ReportBundle;
  if (b.format !== REPORT_FORMAT) throw new Error(`not a report bundle (format ${JSON.stringify(b.format)})`);
  if (b.schema !== REPORT_SCHEMA) throw new Error(`report schema ${String(b.schema)}; this version reads ${REPORT_SCHEMA}`);
  if (!Array.isArray(b.results)) throw new Error('a report bundle has no results');
  const { hash, meta: _m, ...body } = b;
  void _m;
  if (hashOf(body) !== hash) throw new Error(`the bundle's hash ${hash} does not match its contents (${hashOf(body)}): it was edited by hand`);
  return b;
}

/* ---------------- findings ---------------- */

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v : typeof v === 'number' ? String(v) : undefined);

function refText(v: unknown): string | undefined {
  if (typeof v === 'string') return v;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    const id = str(o.id) ?? str(o.kind) ?? str(o.scenario);
    const extra = [str(o.version) && `version ${str(o.version)}`, str(o.hash)].filter(Boolean).join(', ');
    if (id) return extra ? `${id} (${extra})` : id;
    const parts = Object.entries(o).filter(([, x]) => typeof x === 'string' || typeof x === 'number').map(([k, x]) => `${k} ${String(x)}`);
    return parts.length ? parts.join(', ') : undefined;
  }
  return undefined;
}

function figureList(v: unknown): ReportFinding['figures'] {
  const out: ReportFinding['figures'] = [];
  const one = (label: string, x: unknown, prov?: unknown) => {
    if (x === null || x === undefined) return;
    if (typeof x === 'number') out.push({ label, value: String(Number(x.toPrecision(4))), provenance: provOf(prov) });
    else if (typeof x === 'string' || typeof x === 'boolean') out.push({ label, value: String(x), provenance: provOf(prov) });
    else if (typeof x === 'object' && !Array.isArray(x)) {
      const o = x as Record<string, unknown>;
      if ('value' in o) {
        const lab = str(o.label) ?? str(o.name) ?? label;
        const unit = str(o.unit) ?? '';
        const val = o.value;
        const text = typeof val === 'number' ? String(Number(val.toPrecision(4))) : val === null ? 'none' : String(val);
        out.push({ label: lab, value: unit && typeof val === 'number' ? `${text} ${unit}` : text, provenance: provOf(o.provenance ?? prov) });
      } else for (const [k, y] of Object.entries(o)) one(label ? `${label} ${k}` : k, y, prov);
    }
  };
  if (Array.isArray(v)) v.forEach((x, i) => one(String(i + 1), x));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v as Record<string, unknown>)) one(k, x);
  return out;
}

const provOf = (v: unknown) => (v === 'measured' || v === 'derived' || v === 'target' || v === 'hypothesis' ? v : undefined);

function commandsOf(o: Record<string, unknown>): string[] {
  const out: string[] = [];
  const add = (x: unknown) => {
    if (typeof x === 'string' && x.trim()) out.push(x);
    else if (Array.isArray(x)) x.forEach(add);
    else if (x && typeof x === 'object') {
      const r = x as Record<string, unknown>;
      add(r.command ?? r.commands);
    }
  };
  add(o.repro ?? o.reproduce ?? o.reproduction);
  add(o.command);
  add(o.commands);
  return [...new Set(out)];
}

/** FINDINGS' report (an object with a list of findings, or the list itself) read into the fields a report shows.
 *  Fields FINDINGS names differently are looked for under a few names; everything unknown is kept in `raw`.
 *  null when the value holds no list of findings at all. */
export function normaliseFindings(v: unknown): ReportFinding[] | null {
  let list: unknown = v;
  if (v && typeof v === 'object' && !Array.isArray(v)) list = (v as Record<string, unknown>).findings ?? (v as Record<string, unknown>).list;
  if (!Array.isArray(list)) return null;
  return list.filter((x) => x && typeof x === 'object').map((x, i) => {
    const o = x as Record<string, unknown>;
    const seeds = Array.isArray(o.seeds) ? o.seeds.filter((s): s is number => typeof s === 'number') : typeof o.seed === 'number' ? [o.seed] : [];
    const src = o.source ?? o.benchmark ?? o.from;
    return {
      id: str(o.id) ?? `finding-${i + 1}`,
      title: str(o.title) ?? str(o.summary) ?? str(o.rule) ?? `Finding ${i + 1}`,
      severity: (str(o.severity) ?? 'unknown').toLowerCase(),
      rule: str(o.rule) ?? str(o.check) ?? str(o.kind),
      direction: str(o.direction) ?? str(o.side),
      text: str(o.text) ?? str(o.description) ?? str(o.observed) ?? str(o.summary) ?? '',
      config: refText(o.config ?? o.configuration),
      scenario: refText(o.scenario),
      baseline: refText(o.baseline),
      seeds,
      figures: figureList(o.figures ?? o.metrics ?? o.observed),
      commands: commandsOf(o),
      source: refText(src),
    };
  });
}

/** Severity words in the order a report lists them (unknown words after these, alphabetically). */
export const SEVERITY_ORDER = ['critical', 'high', 'major', 'medium', 'moderate', 'low', 'minor', 'info', 'note'];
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
