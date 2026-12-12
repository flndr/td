// Printing tables for people (owner: RUNNER; every command uses it): a plain Markdown table, numbers right-aligned.

export type Cell = string | number | null | undefined;

/** Rounds for show: integers as they are, others to `digits` significant decimals (default 3). */
export function fmt(v: Cell, digits = 3): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (!Number.isFinite(v)) return String(v);
  if (Number.isInteger(v)) return String(v);
  const a = Math.abs(v);
  return a >= 1000 ? v.toFixed(0) : a >= 1 ? v.toFixed(Math.max(0, digits - 1)) : v.toPrecision(digits);
}

/** A Markdown table of `rows` under `head`. */
export function table(head: readonly string[], rows: readonly (readonly Cell[])[]): string {
  const text = rows.map((r) => head.map((_, i) => fmt(r[i])));
  const right = head.map((_, i) => rows.every((r) => r[i] === undefined || r[i] === null || typeof r[i] === 'number'));
  const w = head.map((h, i) => Math.max(h.length, ...text.map((r) => r[i].length)));
  const line = (cells: readonly string[]) => `| ${cells.map((c, i) => (right[i] ? c.padStart(w[i]) : c.padEnd(w[i]))).join(' | ')} |`;
  return [line(head), `|${w.map((n, i) => (right[i] ? `${'-'.repeat(n + 1)}:` : '-'.repeat(n + 2))).join('|')}|`, ...text.map(line)].join('\n');
}
