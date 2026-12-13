// Reading benchmark cells the same way everywhere in the reports (owner: REPORTS). A cell is a plain number, text,
// null, or a full BenchCell; these helpers give one view of all four. Browser-safe.
import type { BenchCell, BenchColumn, BenchTable, BenchValue, Provenance } from '../bench/types';

/** Any cell as a full cell (a plain value becomes `{ value }`). */
export function cellOf(v: BenchValue | undefined): BenchCell {
  if (v === undefined || v === null) return { value: null };
  if (typeof v === 'number' || typeof v === 'string') return { value: v };
  return v;
}

/** The cell's value as a number, or null (text and missing values). */
export function numberOf(v: BenchValue | undefined): number | null {
  const c = cellOf(v);
  return typeof c.value === 'number' && Number.isFinite(c.value) ? c.value : null;
}

/** Numbers for people: integers as they are; others to three significant figures (at most two decimals above 1). */
export function fmtNumber(v: number, unit = ''): string {
  if (!Number.isFinite(v)) return String(v);
  const a = Math.abs(v);
  let t: string;
  if (Number.isInteger(v)) t = a >= 10000 ? groupThousands(v) : String(v);
  else if (a >= 1000) t = groupThousands(Math.round(v));
  else if (a >= 100) t = v.toFixed(0);
  else if (a >= 10) t = v.toFixed(1);
  else if (a >= 1) t = v.toFixed(2);
  else if (a === 0) t = '0';
  else t = String(Number(v.toPrecision(2)));
  if (unit === '%') return `${t}%`;
  if (unit === 'x') return `${t}x`;
  return t;
}

function groupThousands(v: number): string {
  const s = String(Math.abs(v));
  let out = '';
  for (let i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 === 0) out += ',';
    out += s[i];
  }
  return v < 0 ? `-${out}` : out;
}

/** A cell's value as text ('' for null). */
export function valueText(v: BenchValue | undefined, unit = ''): string {
  const c = cellOf(v);
  if (c.value === null) return '';
  return typeof c.value === 'number' ? fmtNumber(c.value, unit) : c.value;
}

/** The interval as text ('12.1 to 14.0'), or ''. */
export function intervalText(v: BenchValue | undefined, unit = ''): string {
  const c = cellOf(v);
  if (typeof c.low === 'number' && typeof c.high === 'number') return `${fmtNumber(c.low, unit)} to ${fmtNumber(c.high, unit)}`;
  return '';
}

export const PROVENANCES: readonly Provenance[] = ['measured', 'derived', 'game', 'target', 'hypothesis'];

/** One sentence per provenance, for legends, CSV notes and guides. */
export const PROVENANCE_TEXT: Readonly<Record<Provenance, string>> = {
  measured: 'came out of runs of the game\'s fight',
  derived: 'computed from measured numbers (a ratio, a share, a difference, a band)',
  target: 'what the design hopes for (the owner\'s tables); not a measurement',
  hypothesis: 'a starting guess from the owner\'s brief that nothing has confirmed; not a measurement',
  game: 'the game\'s own number today (a threat cost, a price, a limit, read from its data): neither measured nor a target',
};

/** Columns that carry measurements (measured or derived). */
export const isMeasuredColumn = (c: BenchColumn): boolean => c.provenance === 'measured' || c.provenance === 'derived';

/** Does any cell of the table carry a target or a meets flag? */
export function tableHasTargets(t: BenchTable): boolean {
  return t.rows.some((r) => Object.values(r.cells).some((v) => {
    const c = cellOf(v);
    return (c.target !== undefined && c.target !== null) || typeof c.meets === 'boolean';
  }));
}

/* ---------------- grades ---------------- */

/** A grade's place on the owner's scale (- 0, ~ 1, + 2, ++ 3; <- and -- count as -, >++ as ++), or null. */
export function gradeRank(g: unknown): number | null {
  if (typeof g !== 'string') return null;
  const x = g.trim().replace(/\u2212/g, '-');
  if (x === '>++' || x === '++') return 3;
  if (x === '+') return 2;
  if (x === '~') return 1;
  if (x === '-' || x === '<-' || x === '--') return 0;
  return null;
}

/** How a graded cell stands against its target: 'meets', 'via' (met through the other gun of a shared column: it
 *  meets while its own band is another grade), 'above' or 'below' (a miss, measured above or below the target), or
 *  'none' (no verdict). null when the cell has no target or no verdict field at all. */
export function gradeStanding(c: BenchCell): 'meets' | 'via' | 'above' | 'below' | 'none' | null {
  if (c.target === undefined || c.target === null) return null;
  const b = gradeRank(c.band ?? c.value), t = gradeRank(c.target);
  if (c.meets === true) return b !== null && t !== null && b !== t ? 'via' : 'meets';
  if (c.meets === false) return b !== null && t !== null ? (b > t ? 'above' : b < t ? 'below' : 'meets') : 'below';
  return c.meets === null ? 'none' : null;
}
