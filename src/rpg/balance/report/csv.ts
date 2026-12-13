// CSV export (owner: REPORTS): one file per benchmark table, the findings, and one run's telemetry. Every file says
// where each number comes from twice, so that a spreadsheet user cannot mistake a target for a measurement: in the
// column's name (`grunt [measured]`, `grunt target [target]`) and in a second row that starts with `#provenance`.
// Pure functions that return file names and texts; the command writes them. Browser-safe.
import type { BenchColumn, BenchTable } from '../bench/types';
import type { RunResult } from '../run/types';
import { cellOf } from './cells';
import type { ReportBundle, ReportFinding } from './types';

export interface TextFile { name: string; text: string }

/** One CSV field: quoted when it holds a comma, a quote, a line break or leading spaces; formulas defused. */
export function csvField(v: unknown): string {
  if (v === null || v === undefined) return '';
  let s = typeof v === 'number' ? (Number.isFinite(v) ? String(v) : '') : typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v);
  // A text starting with = + - @ would run as a formula in a spreadsheet; a leading quote mark keeps it text.
  if (typeof v === 'string' && /^[=+\-@]/.test(s) && !/^-?\d/.test(s)) s = `'${s}`;
  return /[",\n\r]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const csvLine = (fields: readonly unknown[]): string => fields.map(csvField).join(',');

/** A safe file name part. */
export const fileSafe = (s: string): string => s.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'x';

type Sub = { key: 'value' | 'low' | 'high' | 'sd' | 'n' | 'band' | 'target' | 'meets' | 'verdict' | 'note'; label: string; prov: string };

/** The sub-columns a bench column needs: its value always; interval, spread, count, band, target, verdict, note
 *  only when a cell of the column has one. The target's provenance is always `target`. */
function subColumns(t: BenchTable, c: BenchColumn): Sub[] {
  const has = (k: string) => t.rows.some((r) => {
    const cell = cellOf(r.cells[c.key]) as unknown as Record<string, unknown>;
    return cell[k] !== undefined && cell[k] !== null;
  });
  const out: Sub[] = [{ key: 'value', label: '', prov: c.provenance }];
  if (has('low')) out.push({ key: 'low', label: 'low', prov: c.provenance });
  if (has('high')) out.push({ key: 'high', label: 'high', prov: c.provenance });
  if (has('sd')) out.push({ key: 'sd', label: 'sd', prov: c.provenance });
  if (has('n')) out.push({ key: 'n', label: 'runs', prov: 'count' });
  if (has('band')) out.push({ key: 'band', label: 'band', prov: c.provenance === 'measured' ? 'derived' : c.provenance });
  if (has('target')) out.push({ key: 'target', label: 'target', prov: 'target' });
  if (has('meets')) out.push({ key: 'meets', label: 'meets target', prov: 'derived' });
  if (has('verdict')) out.push({ key: 'verdict', label: 'verdict', prov: 'derived' });
  if (has('note')) out.push({ key: 'note', label: 'note', prov: 'note' });
  return out;
}

/** One table as CSV: a header row, the `#provenance` row, a `#unit` row, then one line per row. */
export function tableCsv(t: BenchTable): string {
  const subs = t.columns.map((c) => ({ c, subs: subColumns(t, c) }));
  const head = ['row', t.rowLabel || 'row label', 'group'];
  const prov = ['#provenance', '', ''];
  const unit = ['#unit', '', ''];
  for (const { c, subs: ss } of subs) for (const s of ss) {
    head.push(`${c.label}${s.label ? ` ${s.label}` : ''} [${s.prov}]`);
    prov.push(s.prov);
    unit.push(s.key === 'value' || s.key === 'low' || s.key === 'high' || s.key === 'sd' ? c.unit ?? '' : '');
  }
  const lines = [csvLine(head), csvLine(prov), csvLine(unit)];
  for (const row of t.rows) {
    const f: unknown[] = [row.key, row.label, row.group ?? ''];
    for (const { c, subs: ss } of subs) {
      const cell = cellOf(row.cells[c.key]) as unknown as Record<string, unknown>;
      for (const s of ss) f.push(cell[s.key]);
    }
    lines.push(csvLine(f));
  }
  return `${lines.join('\n')}\n`;
}

/** Every table of every result, one file each (`<kind>__<id>__<table>.csv`), an index of the files and their
 *  provenance (`index.csv`), and the findings (`findings.csv`) when there are any. */
export function bundleCsv(b: ReportBundle): TextFile[] {
  const files: TextFile[] = [];
  const index = [csvLine(['file', 'kind', 'benchmark', 'table', 'title', 'rows', 'measured columns', 'derived columns', 'target columns', 'hypothesis columns', 'configuration', 'config hash', 'engine', 'command'])];
  for (const r of b.results) for (const t of r.tables) {
    const name = `${fileSafe(r.kind)}__${fileSafe(r.id)}__${fileSafe(t.id)}.csv`;
    files.push({ name, text: tableCsv(t) });
    const count = (p: string) => t.columns.filter((c) => c.provenance === p).map((c) => c.label).join('; ');
    index.push(csvLine([name, r.kind, r.id, t.id, t.title, t.rows.length, count('measured'), count('derived'), count('target'), count('hypothesis'), r.config.id, r.config.hash, r.engine, r.command]));
  }
  files.unshift({ name: 'index.csv', text: `${index.join('\n')}\n` });
  if (b.findings) files.push({ name: 'findings.csv', text: findingsCsv(b.findings.list) });
  return files;
}

/** The findings, one per line, with their figures joined and the reproduction commands. */
export function findingsCsv(list: readonly ReportFinding[]): string {
  const lines = [csvLine(['id', 'severity', 'title', 'rule', 'direction', 'text', 'configuration', 'scenario', 'baseline', 'seeds', 'figures', 'commands', 'source'])];
  lines.push(csvLine(['#provenance', '', '', '', '', '', '', '', '', '', 'as each figure says', 'command', '']));
  for (const f of list) {
    lines.push(csvLine([f.id, f.severity, f.title, f.rule, f.direction, f.text, f.config, f.scenario, f.baseline, f.seeds.join(' '),
      f.figures.map((x) => `${x.label}: ${x.value}${x.provenance ? ` (${x.provenance})` : ''}`).join('; '), f.commands.join(' ; '), f.source]));
  }
  return `${lines.join('\n')}\n`;
}

/* ---------------- one run's telemetry ---------------- */

type Flat = Record<string, string | number | boolean | null>;

/** Nested values as dotted paths. Lists of numbers are joined with spaces; lists of objects become compact JSON. */
export function flatten(v: unknown, prefix = '', out: Flat = {}): Flat {
  if (v === null || v === undefined) { if (prefix) out[prefix] = null; return out; }
  if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') { out[prefix] = v; return out; }
  if (Array.isArray(v)) {
    out[prefix] = v.every((x) => typeof x === 'number' || typeof x === 'string') ? v.join(' ') : JSON.stringify(v);
    return out;
  }
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) flatten(x, prefix ? `${prefix}.${k}` : k, out);
  return out;
}

/** Where a telemetry figure comes from: everything is measured, except the sheet's figures (read from the tower's
 *  sheet: the game's own theoretical numbers) and the run's identity. */
export function telemetryProvenance(path: string): string {
  if (/(^|\.)sheet[A-Z]/.test(path) || /(^|\.)sheet\./.test(path)) return 'sheet';
  if (/^(id|key|weapon|tile|c|r|targeting|index|level)$/.test(path.split('.').pop() ?? '')) return 'identity';
  return 'measured';
}

function recordsCsv(rows: { key: string; flat: Flat }[], keyLabel: string): string {
  const cols: string[] = [];
  const seen = new Set<string>();
  for (const r of rows) for (const k of Object.keys(r.flat)) if (!seen.has(k)) { seen.add(k); cols.push(k); }
  const lines = [csvLine([keyLabel, ...cols.map((c) => `${c} [${telemetryProvenance(c)}]`)]), csvLine(['#provenance', ...cols.map(telemetryProvenance)])];
  for (const r of rows) lines.push(csvLine([r.key, ...cols.map((c) => r.flat[c])]));
  return `${lines.join('\n')}\n`;
}

/** One run's telemetry as JSON (the run's identity and its telemetry, outcome and towers) and as CSV files: towers,
 *  enemy kinds, elements, waves, and everything else as path and value. `base` names the files. */
export function telemetryFiles(run: RunResult, base = `${fileSafe(run.scenario.id)}-seed${run.seed}`): TextFile[] {
  const t = run.telemetry;
  const ident = { scenario: run.scenario, config: run.config, engine: run.engine, seed: run.seed, detail: run.detail, stateHash: run.stateHash, hash: run.hash };
  const json = { format: 'bfg-balance-telemetry', schema: 1, provenance: 'measured (sheet figures are read from the tower sheet)', ...ident, outcome: run.outcome, towers: run.towers, byEnemy: run.byEnemy, telemetry: t };
  const files: TextFile[] = [{ name: `${base}.telemetry.json`, text: `${JSON.stringify(json, null, 2)}\n` }];
  // The towers of the result (always there) joined with the telemetry's towers (when it was on).
  const towers = run.towers.map((tw) => {
    const tt = t?.towers.find((x) => x.id === tw.id);
    return { key: String(tw.id), flat: flatten({ ...tw, telemetry: tt ?? null }) };
  });
  files.push({ name: `${base}.towers.csv`, text: recordsCsv(towers, 'tower') });
  const enemies = t ? Object.entries(t.enemies).map(([k, v]) => ({ key: k, flat: flatten(v) })) : Object.entries(run.byEnemy).map(([k, v]) => ({ key: k, flat: flatten(v) }));
  files.push({ name: `${base}.enemies.csv`, text: recordsCsv(enemies, 'enemy') });
  if (t) {
    files.push({ name: `${base}.elements.csv`, text: recordsCsv(Object.entries(t.elements).map(([k, v]) => ({ key: k, flat: flatten(v) })), 'element') });
    files.push({ name: `${base}.waves.csv`, text: recordsCsv(t.waves.map((w) => ({ key: String(w.wave), flat: flatten(w) })), 'wave') });
  }
  const rest = flatten({ run: ident, outcome: run.outcome, ...(t ? { damage: t.damage, threat: t.threat, economy: t.economy, performance: t.performance, grouping: t.grouping, fight: t.fight, span: t.span } : {}), perf: run.perf });
  const lines = [csvLine(['path', 'value', 'provenance']), csvLine(['#provenance', '', 'per line'])];
  for (const [k, v] of Object.entries(rest)) lines.push(csvLine([k, v, k.startsWith('perf.') ? 'wall clock (this machine)' : k.startsWith('run.') ? 'identity' : telemetryProvenance(k)]));
  files.push({ name: `${base}.totals.csv`, text: `${lines.join('\n')}\n` });
  return files;
}
