// Small summaries of report runs (owner: REPORTS), kept in balance/history/ and committed: the date, the engine and
// configuration hashes, the headline figures of every table, the finding counts. Enough to see a trend without the
// large result files. Browser-safe: the command writes the files.
import type { BenchmarkResult } from '../bench/types';
import { cellOf, fmtNumber, isMeasuredColumn, numberOf } from './cells';
import { findingCounts } from './bundle';
import { REPORT_SCHEMA, type HistoryEntry, type ReportBundle, type TableHeadline } from './types';

function headlines(r: BenchmarkResult): TableHeadline[] {
  return r.tables.map((t) => {
    let meets = 0, misses = 0;
    for (const row of t.rows) for (const v of Object.values(row.cells)) {
      const c = cellOf(v);
      if (c.meets === true) meets++; else if (c.meets === false) misses++;
    }
    return {
      table: t.id, title: t.title, rows: t.rows.length, meets, misses,
      columns: t.columns.filter(isMeasuredColumn).map((c) => {
        const vals = t.rows.map((row) => numberOf(row.cells[c.key])).filter((x): x is number => x !== null);
        const mean = vals.length ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toPrecision(5)) : null;
        return { key: c.key, mean, cells: vals.length };
      }).filter((c) => c.cells > 0),
    };
  });
}

/** The history entry of a bundle. `date` is passed in (YYYY-MM-DD); `bundle` names the bundle file. The column
 *  means are plain averages over the table's rows (derived), only to spot a change between two report runs. */
export function historyEntry(b: ReportBundle, date: string, bundle = ''): HistoryEntry {
  return {
    format: 'bfg-balance-history', schema: REPORT_SCHEMA, date, title: b.title, bundle,
    engines: b.engines, config: b.config, configs: b.configs, runs: b.runs,
    results: b.results.map((r) => ({ kind: r.kind, id: r.id, hash: r.hash, runs: r.runs, seeds: r.seeds.length, tables: headlines(r) })),
    findings: b.findings ? { total: b.findings.list.length, bySeverity: Object.fromEntries(findingCounts(b.findings.list)), ids: b.findings.list.map((f) => f.id).sort() } : null,
  };
}

/** An entry as the text of its file: one line per benchmark, so that a change shows as a changed line. */
export function historyText(e: HistoryEntry): string {
  const { results, ...head } = e;
  const top = JSON.stringify(head, null, 1).replace(/\n}$/, '');
  return `${top},\n "results": [\n${results.map((r) => `  ${JSON.stringify(r)}`).join(',\n')}\n ]\n}\n`;
}

/** The file name of an entry: date, then the bundle's hash start, so that two runs on one day do not collide. */
export const historyFileName = (e: HistoryEntry, hash: string): string => `${e.date}-${hash.slice(0, 8)}.json`;

/** One line per history entry, oldest first. */
export function historyLines(entries: readonly HistoryEntry[]): string[] {
  return [...entries].sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0)).map((e) => {
    const f = e.findings ? `${e.findings.total} findings (${Object.entries(e.findings.bySeverity).map(([k, n]) => `${n} ${k}`).join(', ') || 'none'})` : 'no findings given';
    return `${e.date}  ${e.title}  engine ${e.engines.join('+') || '-'}  config ${e.config ? `${e.config.id} ${e.config.hash}` : '-'}  ${e.results.length} benchmarks, ${e.runs} runs, ${f}`;
  });
}

/** Two history entries side by side: what changed in the headline figures, benchmarks and findings. Lines of text,
 *  facts only. */
export function compareHistory(a: HistoryEntry, b: HistoryEntry): string[] {
  const out: string[] = [`${a.date} (${a.title}) against ${b.date} (${b.title})`];
  if (a.engines.join() !== b.engines.join()) out.push(`engine: ${a.engines.join('+') || '-'} then ${b.engines.join('+') || '-'}`);
  if ((a.config?.hash ?? '') !== (b.config?.hash ?? '')) out.push(`configuration: ${a.config?.id ?? '-'} ${a.config?.hash ?? ''} then ${b.config?.id ?? '-'} ${b.config?.hash ?? ''}`);
  const key = (r: HistoryEntry['results'][number]) => `${r.kind}/${r.id}`;
  const ma = new Map(a.results.map((r) => [key(r), r]));
  const mb = new Map(b.results.map((r) => [key(r), r]));
  for (const k of ma.keys()) if (!mb.has(k)) out.push(`gone: ${k}`);
  for (const k of mb.keys()) if (!ma.has(k)) out.push(`new: ${k}`);
  for (const [k, rb] of mb) {
    const ra = ma.get(k);
    if (!ra) continue;
    if (ra.hash === rb.hash) { out.push(`same: ${k} (hash ${rb.hash})`); continue; }
    for (const tb of rb.tables) {
      const ta = ra.tables.find((t) => t.table === tb.table);
      if (!ta) { out.push(`new table: ${k} ${tb.table}`); continue; }
      const parts: string[] = [];
      for (const cb of tb.columns) {
        const ca = ta.columns.find((c) => c.key === cb.key);
        if (ca && ca.mean !== cb.mean) parts.push(`${cb.key} mean ${ca.mean === null ? 'none' : fmtNumber(ca.mean)} to ${cb.mean === null ? 'none' : fmtNumber(cb.mean)}`);
      }
      if (ta.meets !== tb.meets || ta.misses !== tb.misses) parts.push(`meets target ${ta.meets} to ${tb.meets}, misses ${ta.misses} to ${tb.misses}`);
      out.push(`changed: ${k} ${tb.table}${parts.length ? `: ${parts.join('; ')}` : ' (the figures behind the means changed)'}`);
    }
  }
  if (a.findings || b.findings) {
    const ia = new Set(a.findings?.ids ?? []), ib = new Set(b.findings?.ids ?? []);
    const added = [...ib].filter((x) => !ia.has(x)), gone = [...ia].filter((x) => !ib.has(x));
    out.push(`findings: ${a.findings?.total ?? 0} then ${b.findings?.total ?? 0}; new ${added.length ? added.join(', ') : 'none'}; gone ${gone.length ? gone.join(', ') : 'none'}`);
  }
  return out;
}
