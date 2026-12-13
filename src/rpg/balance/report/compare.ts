// Comparing two bundles (owner: REPORTS): today against an earlier report, or a candidate configuration against a
// baseline. Every number of every benchmark both have is lined up (table, row, column); a change of a number is
// judged by STATS (compareUnpaired, Welch's interval) from the mean, spread and run count the cells carry, so the
// verdict says whether the change is more than the noise between seeds. Browser-safe.
import type { BenchColumn, BenchmarkResult, BenchValue } from '../bench/types';
import { comparePaired, compareUnpaired, pairBySeed } from '../stats';
import { cellOf, fmtNumber } from './cells';
import { REPORT_FORMAT, REPORT_SCHEMA, type BundleComparison, type CellChange, type ReportBundle, type ResultComparison } from './types';

/** A sample with exactly the mean `m`, sample standard deviation `sd` and size `n`. Welch's interval and Hedges' g
 *  depend on nothing else, so STATS' unpaired comparison of two such samples is its verdict on the two cells. The
 *  cells keep no per-seed values, so a paired comparison is not possible from a report (see REPORTS.md). */
export function sampleOf(m: number, sd: number, n: number): number[] {
  if (n <= 1 || sd === 0) return Array.from({ length: Math.max(1, n) }, () => m);
  const out: number[] = [];
  const half = Math.floor(n / 2);
  const a = n % 2 === 0 ? Math.sqrt((n - 1) / n) : 1;
  for (let i = 0; i < half; i++) out.push(m + sd * a, m - sd * a);
  if (n % 2 === 1) out.push(m);
  return out;
}

interface Judged { verdict: string; basis: string; reason: string }

const unit = (c: BenchColumn | undefined) => c?.unit ?? '';

/** STATS' verdict on B against A for two numeric cells (B minus A). */
export function judgeCells(av: BenchValue | undefined, bv: BenchValue | undefined, col?: BenchColumn): Judged {
  const a = cellOf(av), b = cellOf(bv);
  if (typeof a.value !== 'number' || typeof b.value !== 'number') return { verdict: 'changed', basis: '', reason: 'not two numbers' };
  // Per-seed values on both sides (BenchCell.values): STATS' paired comparison over the seeds both have.
  if (a.values && b.values && a.values.length >= 2 && b.values.length >= 2) {
    const p = pairBySeed(b.values, a.values);
    if (p.seeds.length >= 2) {
      const cmp = comparePaired(p.a, p.b);
      return { verdict: cmp.verdict, basis: cmp.basis, reason: `${cmp.reason} (paired over ${p.seeds.length} seeds)` };
    }
  }
  const exact = (c: typeof a) => (c.n === undefined || c.n <= 1) && (c.sd === undefined || c.sd === null) && (c.low === undefined || c.low === null);
  const u = unit(col);
  if (exact(a) && exact(b)) {
    const cmp = compareUnpaired([b.value], [a.value], { deterministic: true });
    return { verdict: cmp.verdict, basis: cmp.basis, reason: `${cmp.reason} (one exact value each)` };
  }
  const na = a.n ?? 1, nb = b.n ?? 1;
  if (typeof a.sd !== 'number' || typeof b.sd !== 'number') {
    return { verdict: 'no-spread', basis: '', reason: `from ${fmtNumber(a.value, u)} to ${fmtNumber(b.value, u)}; the cells carry no spread, so whether this is more than noise cannot be judged` };
  }
  const cmp = compareUnpaired(sampleOf(b.value, b.sd, nb), sampleOf(a.value, a.sd, na));
  return { verdict: cmp.verdict, basis: cmp.basis, reason: cmp.reason };
}

/** A key that lines up the same benchmark across configurations: kind and id with the configuration's id taken out
 *  (benchmarks may put the configuration in their id). */
export function matchKey(r: BenchmarkResult): string {
  const id = r.config.id && r.config.id.length > 2 ? r.id.split(r.config.id).join('{config}') : r.id;
  return `${r.kind}/${id}`;
}

const sameValue = (x: unknown, y: unknown) => x === y || (x === undefined && y === null) || (x === null && y === undefined);

/** Every cell of two results of the same benchmark, compared. Cells equal on both sides are counted, not listed. */
export function compareResults(a: BenchmarkResult | null, b: BenchmarkResult | null): ResultComparison {
  const ref = (b ?? a)!;
  const out: ResultComparison = { kind: ref.kind, a: a?.id ?? null, b: b?.id ?? null, title: ref.title, changes: [], compared: 0, clear: 0 };
  if (!a || !b) return out;
  for (const tb of b.tables) {
    const ta = a.tables.find((t) => t.id === tb.id);
    if (!ta) continue;
    for (const rb of tb.rows) {
      const ra = ta.rows.find((r) => r.key === rb.key);
      for (const cb of tb.columns) {
        const ca = ta.columns.find((c) => c.key === cb.key);
        if (!ca) continue;
        const va = ra ? cellOf(ra.cells[cb.key]) : null;
        const vb = cellOf(rb.cells[cb.key]);
        out.compared++;
        const base = {
          table: tb.id, row: rb.key, rowLabel: rb.label, column: cb.key, columnLabel: cb.label, provenance: cb.provenance, unit: cb.unit ?? '',
          a: va ? va.value : null, b: vb.value, target: vb.target ?? va?.target, meetsA: va?.meets, meetsB: vb.meets,
        };
        if (!va) { out.changes.push({ ...base, difference: null, verdict: 'new', basis: '', reason: 'this row is new' }); continue; }
        const meetsTurned = typeof va.meets === 'boolean' && typeof vb.meets === 'boolean' && va.meets !== vb.meets;
        if (sameValue(va.value, vb.value) && !meetsTurned && sameValue(va.band, vb.band)) continue;
        let change: CellChange;
        if (typeof va.value === 'number' && typeof vb.value === 'number') {
          const j = judgeCells(va, vb, cb);
          change = { ...base, difference: vb.value - va.value, ...j };
        } else if (va.value === null || vb.value === null) {
          change = { ...base, difference: null, verdict: va.value === null ? 'new' : 'gone', basis: '', reason: va.value === null ? 'no value before' : 'no value now' };
        } else {
          change = { ...base, difference: null, verdict: sameValue(va.value, vb.value) ? 'same' : 'changed', basis: '', reason: sameValue(va.value, vb.value) ? 'the same value' : `from ${String(va.value)} to ${String(vb.value)}` };
        }
        if (va.band !== vb.band && (va.band || vb.band)) change.reason += `; band ${va.band ?? 'none'} to ${vb.band ?? 'none'}`;
        if (meetsTurned) change.reason += vb.meets ? '; now meets its target' : '; no longer meets its target';
        if (change.verdict === 'clearly-higher' || change.verdict === 'clearly-lower' || meetsTurned) out.clear++;
        out.changes.push(change);
      }
    }
    for (const ra of ta.rows) if (!tb.rows.some((r) => r.key === ra.key)) {
      out.changes.push({ table: tb.id, row: ra.key, rowLabel: ra.label, column: '', columnLabel: '', provenance: 'measured', unit: '', a: null, b: null, difference: null, verdict: 'gone', basis: '', reason: 'this row is gone' });
    }
  }
  return out;
}

export interface CompareOptions {
  kind?: 'bundles' | 'configs';
  title?: string;
  labelA?: string;
  labelB?: string;
  /** CONFIG's diffConfigs(baseline, candidate).changed, for a comparison of configurations. */
  configDiff?: { path: string; a: number | undefined; b: number | undefined }[] | null;
  /** Keep only the results of these configurations (by id) on each side: for configs taken from one folder. */
  configA?: string;
  configB?: string;
}

/** Two bundles compared: the benchmarks both have, cell by cell; the benchmarks on one side only; the findings new
 *  and gone; CONFIG's difference of the numbers when given. Facts only: which way is better is not said. */
export function compareBundles(a: ReportBundle, b: ReportBundle, o: CompareOptions = {}): BundleComparison {
  const ra = o.configA ? a.results.filter((r) => r.config.id === o.configA) : a.results;
  const rb = o.configB ? b.results.filter((r) => r.config.id === o.configB) : b.results;
  const mapA = new Map(ra.map((r) => [matchKey(r), r]));
  const mapB = new Map(rb.map((r) => [matchKey(r), r]));
  const results: ResultComparison[] = [];
  for (const [k, x] of mapB) { const y = mapA.get(k); if (y) results.push(compareResults(y, x)); }
  const onlyA = [...mapA].filter(([k]) => !mapB.has(k)).map(([, r]) => ({ kind: r.kind, id: r.id, title: r.title }));
  const onlyB = [...mapB].filter(([k]) => !mapA.has(k)).map(([, r]) => ({ kind: r.kind, id: r.id, title: r.title }));
  const notes: string[] = [];
  const engA = [...new Set(ra.map((r) => r.engine))], engB = [...new Set(rb.map((r) => r.engine))];
  if (engA.length && engB.length && engA.join() !== engB.join()) notes.push(`The engine differs (${engA.join(', ') || 'none'} against ${engB.join(', ') || 'none'}): a change may come from the game's code, not from the numbers.`);
  notes.push('Changes are judged by STATS: paired over the seeds both sides ran where the cells keep their per-seed values, otherwise from each cell\'s mean, spread and run count (Welch\'s interval, unpaired), which is on the cautious side.');
  const cfgOf = (rs: BenchmarkResult[], fb: ReportBundle) => (rs[0] ? { id: rs[0].config.id, hash: rs[0].config.hash } : fb.config);
  let findings: BundleComparison['findings'] = null;
  if (a.findings || b.findings) {
    const la = a.findings?.list ?? [], lb = b.findings?.list ?? [];
    const ida = new Set(la.map((f) => f.id)), idb = new Set(lb.map((f) => f.id));
    findings = { added: lb.filter((f) => !ida.has(f.id)), gone: la.filter((f) => !idb.has(f.id)), kept: lb.filter((f) => ida.has(f.id)).length };
  }
  return {
    format: REPORT_FORMAT, schema: REPORT_SCHEMA, kind: o.kind ?? 'bundles',
    title: o.title ?? (o.kind === 'configs' ? 'Two configurations compared' : 'This report against an earlier one'),
    a: { title: a.title, hash: a.hash, config: cfgOf(ra, a), engines: engA, date: a.meta.date, label: o.labelA ?? 'earlier' },
    b: { title: b.title, hash: b.hash, config: cfgOf(rb, b), engines: engB, date: b.meta.date, label: o.labelB ?? 'now' },
    configDiff: o.configDiff ? o.configDiff.map((d) => ({ path: d.path, a: d.a ?? null, b: d.b ?? null })) : null,
    results, onlyA, onlyB, findings, notes,
  };
}
