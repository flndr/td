// Plain-text views of the matrices for the command line (owner: MATRIX). Browser-safe (strings only). Every printed
// figure is labelled: grades are DERIVED from measured runs, targets are TARGETS, the brief's grades HYPOTHESES.
import type { BenchCell, BenchmarkResult, BenchTable } from '../types';
import type { Grade } from '../../targets';
import { gradeMeets, type MeasuredGrade } from './grade';

type Cell = string | number | null | undefined;

/** A Markdown table (the same look as RUNNER's io/table.ts, kept here so this file stays browser-safe). */
export function grid(head: readonly string[], rows: readonly (readonly Cell[])[]): string {
  const text = rows.map((r) => head.map((_, i) => (r[i] === null || r[i] === undefined ? '' : String(r[i]))));
  const w = head.map((h, i) => Math.max(h.length, ...text.map((r) => r[i].length)));
  const line = (cells: readonly string[]) => `| ${cells.map((c, i) => c.padEnd(w[i])).join(' | ')} |`;
  return [line(head), `|${w.map((n) => '-'.repeat(n + 2)).join('|')}|`, ...text.map(line)].join('\n');
}

const SHORT: Record<string, string> = {
  grunt: 'grunt', swarm: 'swarm', runner: 'runner', juggernaut: 'jugger', bulwark: 'bulwk', sentinel: 'sentnl', revenant: 'revnt',
  phantom: 'phantm', splitter: 'splitr', carrier: 'carrier', broodmother: 'brood', medic: 'medic', guardian: 'guard',
  splitling: 'splitl', drone: 'drone', hatchling: 'hatchl', spark: 'spark',
};
const mark = (m: boolean | null | undefined) => (m === true ? 'ok' : m === false ? 'no' : '?');
const asCell = (v: unknown): BenchCell | null => (v && typeof v === 'object' ? (v as BenchCell) : null);

/** The tables of matrix.tower-enemy: the owner-table (the seven guns, plain and at their best form; per cell
 *  "grade/target verdict": ok meets, ok* met through the other gun of the shared Arc / Beam column, no misses,
 *  ? no verdict, n/r no ratio), its counts, the saturation of the share, and (`all`) every build's grade. */
export function towerEnemyText(b: BenchmarkResult, all = true): string {
  const out: string[] = [`${b.title}`];
  const block = (t: BenchTable, judged: boolean) => {
    for (const g of [...new Set(t.rows.map((r) => r.group ?? ''))]) {
      const rows = t.rows.filter((r) => (r.group ?? '') === g);
      out.push('', `${g}:`);
      out.push(grid([t.id === 'owner-table' ? 'gun' : 'build', ...t.columns.map((c) => SHORT[c.key] ?? c.key)], rows.map((r) => [r.label, ...t.columns.map((c) => {
        const x = asCell(r.cells[c.key]);
        if (!x) return '';
        if (!judged) return `${x.band ?? 'n/r'}/${x.target ?? '-'}`;
        const through = x.meets === true && x.band && x.target && !gradeMeets(x.band as MeasuredGrade, x.target as Grade) ? '*' : '';
        return `${x.band ?? 'n/r'}/${x.target ?? '-'} ${x.target ? mark(x.meets) + through : ''}`.trim();
      })])));
    }
  };
  const o = b.tables.find((x) => x.id === 'owner-table');
  if (o) {
    out.push('', 'OWNER-TABLE: measured grade (derived from runs: removal rate against the median of the seven guns) / owner\'s grade (TARGET);',
      'ok meets, ok* met through the other gun of the shared "Arc / Beam" column, no misses, ? no verdict, n/r no ratio');
    block(o, true);
  }
  const v = b.tables.find((x) => x.id === 'verdicts');
  if (v) {
    out.push('', 'verdicts of the owner-table (derived):');
    out.push(grid(['block', 'cells', 'meet', 'miss by one', 'miss by two or more', 'no verdict'], v.rows.map((r) => [r.label, r.cells.cells as number, r.cells.meets as number, r.cells.missByOne as number, r.cells.missByTwo as number, r.cells.noVerdict as number])));
    const sum = (k: string) => v.rows.reduce((a, r) => a + Number(r.cells[k] ?? 0), 0);
    out.push(`all: ${sum('cells')} cells, ${sum('meets')} meet, ${sum('missByOne')} miss by one grade, ${sum('missByTwo')} miss by two or more, ${sum('noVerdict')} no verdict`);
  }
  const s = b.tables.find((x) => x.id === 'saturation');
  if (s) {
    out.push('', 'share of threat eliminated at its ceiling or floor for the build and its column median (derived; why it is not graded):');
    out.push(grid(['rows', 'cells', 'ceiling', 'floor'], s.rows.map((r) => [r.label, r.cells.cells as number, r.cells.ceiling as number, r.cells.floor as number])));
  }
  const t = b.tables.find((x) => x.id === 'grades');
  if (all && t) {
    out.push('', 'every build: grade (removal rate against the comparable builds of its level and kind) / its gun\'s owner grade (reference, not judged here)');
    block(t, false);
  }
  return out.join('\n');
}

/** A heat-map table as "grade ratio" per cell (element-enemy, formation). */
export function gradeText(b: BenchmarkResult, tableId = 'grades', short = SHORT): string {
  const t: BenchTable = b.tables.find((x) => x.id === tableId)!;
  const out: string[] = [`${b.title}`, 'grade and relative effectiveness (derived from runs); * the archetype is one the element\'s picker text names (hypothesis); n/r no ratio'];
  const groups = [...new Set(t.rows.map((r) => r.group ?? ''))];
  for (const g of groups) {
    const rows = t.rows.filter((r) => (r.group ?? '') === g);
    out.push('', `${g}:`);
    out.push(grid(['row', ...t.columns.map((c) => short[c.key] ?? c.label.slice(0, 8))], rows.map((r) => [r.label, ...t.columns.map((c) => {
      const x = asCell(r.cells[c.key]);
      if (!x) return '';
      const v = typeof x.value === 'number' ? x.value.toFixed(2) : 'n/r';
      return `${x.band ?? ''} ${v}${x.target === 'expected' ? '*' : ''}`.trim();
    })])));
  }
  return out.join('\n');
}

/** What each element adds to the share of threat eliminated, in points, against the carrier alone (the effects
 *  table's shareAdded), per archetype; and, with 3 seeds or more, STATS' paired verdicts. */
export function addedText(b: BenchmarkResult): string {
  const e = b.tables.find((x) => x.id === 'effects');
  const out: string[] = [];
  if (e) {
    const enemies = [...new Set(e.rows.map((r) => String(r.cells.enemy)))];
    const rows = [...new Set(e.rows.filter((r) => r.cells.variant !== 'none').map((r) => r.label.split(' against ')[0]))];
    out.push('', 'share of threat eliminated added by the element, in points, against the carrier alone (derived from runs; * expected by its picker text, hypothesis):');
    out.push(grid(['row', ...enemies.map((x) => SHORT[x] ?? x)], rows.map((row) => [row, ...enemies.map((en) => {
      const r = e.rows.find((x) => x.label === `${row} against ${en}`);
      const c = r ? asCell(r.cells.shareAdded) : null;
      if (!c || typeof c.value !== 'number') return '';
      const v = c.value * 100;
      return `${v >= 0 ? '+' : ''}${v.toFixed(1)}${r!.cells.expected === 'yes' ? '*' : ''}`;
    })])));
  }
  const t = b.tables.find((x) => x.id === 'added');
  if (!t || b.seeds.length < 3) return out.join('\n');
  return [...out, '', 'where the element clearly changes the share eliminated against the carrier alone (STATS paired verdicts, derived):',
    grid(['row', 'higher', 'lower', 'no clear', 'too few seeds', 'expected (hypothesis)'], t.rows.map((r) => [r.label, r.cells.higher as number, r.cells.lower as number, r.cells.noClear as number, r.cells.tooFew as number, r.cells.expected as string]))].join('\n');
}
