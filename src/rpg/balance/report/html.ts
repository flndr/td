// The human-readable report (owner: REPORTS): ONE self-contained HTML page made by a pure function from a report
// bundle (or a comparison). Inline style and script, no outside hosts, readable at 390 px and on a desktop, light
// and dark. Every number says whether it is measured, derived, a target or a hypothesis (a mark and a word, never a
// colour alone). Facts only: the page never says which number to change. Browser-safe: no `node:`, no `Bun`, no
// files; the Balance Lab page can call renderReport itself.
import type { BenchCell, BenchColumn, BenchmarkResult, BenchTable, Provenance } from '../bench/types';
import { findingCounts, severityRank } from './bundle';
import { cellOf, fmtNumber, gradeStanding, intervalText, isMeasuredColumn, numberOf, PROVENANCE_TEXT, PROVENANCES, valueText } from './cells';
import { CSS, JS } from './style';
import type { BundleComparison, CellChange, ReportBundle, ReportFinding } from './types';

/* ---------------- small helpers ---------------- */

/** Text made safe for HTML content and attributes. */
export function esc(v: unknown): string {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

/** The mark of each provenance: a shape and a word, the same everywhere in the page. */
export const GLYPH: Readonly<Record<Provenance, string>> = { measured: '●', derived: '△', target: '◎', hypothesis: '◇', game: '□' };
export const pvChip = (p: Provenance) => `<span class="pv pv-${p}" title="${esc(PROVENANCE_TEXT[p])}"><span aria-hidden="true">${GLYPH[p]}</span>${p}</span>`;

const SEV_GLYPH: Record<string, string> = { serious: '\u25B2', look: '\u25C6', critical: '▲', high: '▲', major: '▲', medium: '◆', moderate: '◆', low: '●', minor: '●', info: '○', note: '○' };
export const sevBadge = (s: string, n?: number) => `<span class="sev sev-${esc(s.replace(/[^a-z-]/g, ''))}"><i aria-hidden="true">${SEV_GLYPH[s] ?? '○'}</i>${esc(s)}${n === undefined ? '' : ` ${n}`}</span>`;

let uid = 0;
/** Restarts the page's element ids (each page starts from 1, so the same input gives the same text). */
export const resetIds = (): void => { uid = 0; };
export const nextId = (p: string) => `${p}${++uid}`;

/** JSON inside a script element: `<` written as < so no text can close the element. */
export const scriptJson = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, (c) => (c === '\u2028' ? '\\u2028' : '\\u2029'));

/** A command line a person can select and copy (the button copies it where the browser allows). */
export const cmdBlock = (c: string) => `<div class="cmd"><pre>${esc(c)}</pre><button type="button" class="copy" aria-label="Copy the command">Copy</button></div>`;

/* ---------------- the sections ---------------- */

export interface SectionSpec { id: string; title: string; kinds: string[]; intro: string }

/** The report's sections in order, and the benchmark kinds each shows (the build brief's table). */
export const SECTIONS: readonly SectionSpec[] = [
  { id: 'guns', title: 'Guns against enemies', kinds: ['matrix.tower-enemy'], intro: 'Each gun (plain, each form, at several levels) against each enemy archetype, with the grade the owner\'s tables hope for beside the measured one.' },
  { id: 'elements', title: 'Elements against enemies', kinds: ['matrix.element-enemy'], intro: 'Each element (the root and each branch to its keystone) against each enemy archetype.' },
  { id: 'formations', title: 'Towers against formations', kinds: ['matrix.formation'], intro: 'Towers against groups of enemies: targeting, density, overkill and triggered effects.' },
  { id: 'forms', title: 'Forms and keystones', kinds: ['invest.forms', 'invest.keystones'], intro: 'The 21 forms and the 24 element keystones, in the scenarios they are meant for and in unrelated ones, and per point spent.' },
  { id: 'invest', title: 'Equal investment', kinds: ['invest.equal', 'invest.marginal', 'invest.search'], intro: 'Defences that cost the same compared: many cheap towers against few trained ones, the value of each upgrade step, and builds that beat others everywhere.' },
  { id: 'support', title: 'Support contribution', kinds: ['support.counterfactual', 'support.opportunity'], intro: 'What a tower adds beyond its own damage: the same fight with and without its effect, and the same pads given to another damage tower.' },
  { id: 'synergy', title: 'Synergy', kinds: ['support.synergy'], intro: 'Whether two towers or elements together add more than each alone (the interaction value of the owner\'s brief 11.5).' },
  { id: 'waves', title: 'Wave difficulty', kinds: ['progress.waves'], intro: 'Each campaign wave against several plausible defences.' },
  { id: 'games', title: 'Full games by policy', kinds: ['progress.game'], intro: 'Whole games played by each player policy over several seeds, under the game\'s rules.' },
  { id: 'threat', title: 'Threat', kinds: ['progress.threat'], intro: 'The threat cost the game uses, the owner\'s hypothesis, and what the measurements suggest, side by side.' },
  { id: 'economy', title: 'Economy and unlock waves', kinds: ['progress.economy'], intro: 'Gold and experience over the waves, when each unlock is reachable, surplus and shortage, buying against training.' },
  { id: 'findings', title: 'Findings', kinds: [], intro: 'Things the framework flags for a person to look at, each with what is needed to reproduce it. A finding is not a decision: nothing here says which number to change.' },
  { id: 'performance', title: 'Performance', kinds: ['regress.stress'], intro: 'How fast the simulation runs under heavy load, and how long each benchmark of this report took on its machine.' },
  { id: 'regress', title: 'Regression checks', kinds: ['regress.balance'], intro: 'Stable scenarios against their stored baselines.' },
];

const KNOWN_KINDS = new Set(SECTIONS.flatMap((s) => s.kinds));

/* ---------------- heat maps ---------------- */

export const GRADE_CLASS: Record<string, string> = { '++': 'dp3', '+': 'dp2', '~': 'd0', '-': 'dm2', '--': 'dm3', '−': 'dm2', '−−': 'dm3' };

export interface Scale {
  kind: 'seq' | 'div' | 'grade' | 'none';
  cols: Set<string>;
  unit: string;
  classOf(c: BenchCell): string | null;
  legend: string;
}

/** Ratio bins of the diverging scale (display bins, not judgements: their edges are printed in the legend). */
const RATIO_EDGES = [0.5, 0.8, 0.95, 1.05, 1.25, 2];
const DIV_CLASSES = ['dm3', 'dm2', 'dm1', 'd0', 'dp1', 'dp2', 'dp3'];

export function scaleOf(t: BenchTable): Scale {
  const cand = t.columns.filter(isMeasuredColumn);
  const none: Scale = { kind: 'none', cols: new Set(), unit: '', classOf: () => null, legend: '' };
  if (!cand.length) return none;
  let grades = 0, nums = 0;
  for (const r of t.rows) for (const c of cand) {
    const v = cellOf(r.cells[c.key]).value;
    if (typeof v === 'string' && GRADE_CLASS[v.trim()] !== undefined) grades++;
    else if (typeof v === 'number') nums++;
  }
  if (grades > nums) {
    return {
      kind: 'grade', cols: new Set(cand.map((c) => c.key)), unit: '',
      classOf: (c) => (typeof c.value === 'string' ? GRADE_CLASS[c.value.trim()] ?? null : null),
      legend: swatches([['dm3', '-- weak'], ['dm2', '- poor'], ['d0', '~ situational'], ['dp2', '+ effective'], ['dp3', '++ strong']], 'Colour follows the measured grade:'),
    };
  }
  if (!nums) return none;
  const units = new Map<string, number>();
  for (const c of cand) units.set(c.unit ?? '', (units.get(c.unit ?? '') ?? 0) + 1);
  const unit = [...units].sort((a, b) => b[1] - a[1])[0][0];
  const cols = new Set(cand.filter((c) => (c.unit ?? '') === unit).map((c) => c.key));
  const vals: number[] = [];
  for (const r of t.rows) for (const k of cols) { const n = numberOf(r.cells[k]); if (n !== null) vals.push(n); }
  if (unit === 'x') {
    const cls = (v: number) => DIV_CLASSES[RATIO_EDGES.filter((e) => v >= e).length];
    const labels = ['below 0.5x', '0.5 to 0.8x', '0.8 to 0.95x', '0.95 to 1.05x', '1.05 to 1.25x', '1.25 to 2x', '2x and above'];
    return {
      kind: 'div', cols, unit,
      classOf: (c) => (typeof c.value === 'number' ? cls(c.value) : null),
      legend: swatches(DIV_CLASSES.map((k, i) => [k, labels[i]] as [string, string]), 'Colour shows the ratio against its reference (1x, grey, is equal); it is a display scale, not a band of the owner\'s brief:'),
    };
  }
  const lo = Math.min(...vals), hi = Math.max(...vals);
  if (lo < 0 && hi > 0) {
    // Values on both sides of zero (an interaction, a difference): blue above zero, red below, grey near it.
    const top = Math.max(-lo, hi);
    const edges = [0.1, 0.4, 0.7].map((f) => f * top);
    const cls = (v: number) => { const a = Math.abs(v); const k = a < edges[0] ? 0 : a < edges[1] ? 1 : a < edges[2] ? 2 : 3; return k === 0 ? 'd0' : `${v > 0 ? 'dp' : 'dm'}${k}`; };
    const e = (x: number) => fmtNumber(Number(x.toPrecision(2)), unit);
    const labels: [string, string][] = [['dm3', `below -${e(edges[2])}`], ['dm2', `-${e(edges[2])} to -${e(edges[1])}`], ['dm1', `-${e(edges[1])} to -${e(edges[0])}`], ['d0', `-${e(edges[0])} to ${e(edges[0])}`], ['dp1', `${e(edges[0])} to ${e(edges[1])}`], ['dp2', `${e(edges[1])} to ${e(edges[2])}`], ['dp3', `above ${e(edges[2])}`]];
    return { kind: 'div', cols, unit, classOf: (c) => (typeof c.value === 'number' ? cls(c.value) : null), legend: swatches(labels, `Colour shows the value above zero (blue) or below it (red), grey near zero${unit ? ` (${unit})` : ''}:`) };
  }
  const step = (hi - lo) / 7;
  const cls = (v: number) => `q${hi === lo ? 3 : Math.min(6, Math.floor((v - lo) / step))}`;
  const labels = Array.from({ length: 7 }, (_, i) => `${fmtNumber(lo + i * step, unit)}${i === 6 ? ' and above' : ` to ${fmtNumber(lo + (i + 1) * step, unit)}`}`);
  return {
    kind: 'seq', cols, unit,
    classOf: (c) => (typeof c.value === 'number' ? cls(c.value) : null),
    legend: hi === lo ? '' : swatches(labels.map((l, i) => [`q${i}`, l] as [string, string]), `Colour shows the size of the value${unit ? ` (${unit})` : ''}, lighter is less in light mode:`),
  };
}

function swatches(items: [string, string][], lead: string): string {
  return `<div class="scale" aria-hidden="false"><span>${esc(lead)}</span>${items.map(([k, l]) => `<span class="sw ${k}"><i></i>${esc(l)}</span>`).join('')}</div>`;
}

/* ---------------- cells ---------------- */

/** Everything about a cell in one line (its accessible name, and the tooltip the page's script builds from it,
 *  one part per line). Only cells with more than their value get one: a plain number is read from the table. */
function ariaFor(rowLabel: string, col: BenchColumn, c: BenchCell): string {
  const u = col.unit ?? '';
  const bits = [`${rowLabel}, ${col.label}`, `${c.value === null ? 'no value' : valueText(c, u)} (${col.provenance})`];
  const iv = intervalText(c, u);
  if (iv) bits.push(`interval ${iv}`);
  const more: string[] = [];
  if (typeof c.n === 'number') more.push(`${c.n} runs`);
  if (typeof c.sd === 'number') more.push(`sd ${fmtNumber(c.sd, u)}`);
  if (more.length) bits.push(more.join(', '));
  if (c.band) bits.push(`band ${c.band}`);
  if (c.target !== undefined && c.target !== null) bits.push(`target ${String(c.target)}${c.meets === true ? (gradeStanding(c) === 'via' ? ', met through the other gun' : ', met') : c.meets === false ? ', not met' : ''}`);
  else if (c.meets === false) bits.push('does not meet its target');
  if (c.verdict) bits.push(`STATS: ${c.verdict.replace(/-/g, ' ')}`);
  if (c.note) bits.push(c.note.replace(/;/g, ','));
  return bits.join('; ');
}

const hasMore = (c: BenchCell) => typeof c.n === 'number' || typeof c.low === 'number' || !!c.band || (c.target !== undefined && c.target !== null) || typeof c.meets === 'boolean' || !!c.verdict || !!c.note;

/** The lines inside a cell: the value (with its provenance mark when it is not measured), the interval, the band,
 *  the target with a tick or a cross. */
function cellInner(col: BenchColumn, c: BenchCell, compact: boolean): string {
  const u = col.unit ?? '';
  const g = col.provenance === 'measured' ? '' : `<span class="gl" aria-hidden="true">${GLYPH[col.provenance]}</span>`;
  let s = c.value === null ? '<span class="v" title="no value">—</span>' : `<span class="v">${g}${esc(valueText(c, u))}</span>`;
  const iv = intervalText(c, u);
  if (iv) s += `<span class="iv">${esc(iv)}</span>`;
  if (c.band && c.band !== c.value) s += `<span class="bd">${esc(c.band)}</span>`;
  if (c.target !== undefined && c.target !== null) {
    const mk = c.meets === true ? (gradeStanding(c) === 'via' ? '<span class="mk" title="meets through the other gun of the shared column"> ✓*</span>' : '<span class="mk" title="meets the target"> ✓</span>') : c.meets === false ? '<span class="mk" title="does not meet the target"> ✕</span>' : '';
    s += `<span class="tg">${GLYPH.target} ${esc(c.target)}${mk}</span>`;
  } else if (c.meets === false) s += '<span class="tg"><span class="mk">✕</span> misses</span>';
  if (c.verdict) s += `<span class="bd">${esc(c.verdict.replace(/-/g, ' '))}</span>`;
  if (!compact && c.note && c.value === null) s += `<span class="bd">${esc(c.note)}</span>`;
  return s;
}

const sortKey = (c: BenchCell) => (typeof c.value === 'number' ? String(c.value) : '');

function headCell(col: BenchColumn, cls = '', bare = false): string {
  const extra = bare ? '' : `${col.unit ? ` <span class="unit">${esc(col.unit)}</span>` : ''}${pvChip(col.provenance)}`;
  return `<th scope="col" class="${cls}" title="${esc(`${col.description ?? ''}${bare ? ` (${col.provenance}${col.unit ? `, ${col.unit}` : ''})` : ''}`)}"><button type="button" class="sort">${esc(col.label)}${extra}<span class="arrow" aria-hidden="true"></span></button></th>`;
}

function rowHead(label: string, group?: string): string {
  return `<td class="t"><span>${esc(label)}</span>${group ? `<span class="grp">${esc(group)}</span>` : ''}</td>`;
}

/** A sortable table of a bench table (also the "table view" twin of every chart). */
export function gridTable(r: BenchmarkResult, t: BenchTable, id: string, heat: Scale | null): string {
  const heatCols = heat?.cols ?? new Set<string>();
  const textCol = (c: BenchColumn) => t.rows.every((row) => { const v = cellOf(row.cells[c.key]).value; return v === null || typeof v === 'string'; });
  // A heat map whose columns all share one unit and provenance says so once, in the corner.
  const uniform = !!heat && t.columns.length > 3 && t.columns.every((c) => (c.unit ?? '') === (t.columns[0].unit ?? '') && c.provenance === t.columns[0].provenance);
  const corner = uniform ? `<span class="unit">every cell${t.columns[0].unit ? `: ${esc(t.columns[0].unit)}` : ''}</span>${pvChip(t.columns[0].provenance)}` : '';
  const head = `<thead><tr><th scope="col" class="t"><button type="button" class="sort">${corner}${esc(t.rowLabel || 'row')}<span class="arrow" aria-hidden="true"></span></button></th>${t.columns.map((c) => headCell(c, textCol(c) && !heatCols.has(c.key) ? 't' : '', uniform)).join('')}</tr></thead>`;
  if (t.rows.length > LAZY) {
    // Many rows: the cells go in as compact JSON and the page's script builds the rows when the table is opened or
    // scrolled near (the page opens fast on a phone). The rows built are the same as those made here.
    const cols = t.columns.map((col) => ({ l: col.label, p: col.provenance, g: col.provenance === 'measured' ? '' : GLYPH[col.provenance], t: textCol(col) && !heatCols.has(col.key) ? 1 : 0, h: heatCols.has(col.key) ? 1 : 0 }));
    const rows = t.rows.map((row) => [row.label, row.group ?? '', row.key, ...t.columns.map((col) => lazyCell(col, cellOf(row.cells[col.key]), heat && heatCols.has(col.key) ? heat.classOf(cellOf(row.cells[col.key])) ?? 'none' : null))]);
    return `<div class="scroll"><table class="g${heat ? ' heat' : ''}" id="${id}"><caption class="hidden">${esc(t.title)}</caption>${head}<tbody data-lazy="${id}-d"><tr class="lz"><td colspan="${t.columns.length + 1}">${t.rows.length} rows: they appear when this table is shown.</td></tr></tbody></table></div><script type="application/json" id="${id}-d">${scriptJson({ cols, rows })}</script>`;
  }
  const body = t.rows.map((row) => {
    const cells = t.columns.map((col) => {
      const c = cellOf(row.cells[col.key]);
      const isHeat = heat && heatCols.has(col.key);
      const k = isHeat ? heat!.classOf(c) : null;
      const classes = [isHeat ? `hc ${k ?? 'none'}` : '', col.provenance === 'target' ? 'pt' : col.provenance === 'hypothesis' ? 'ph' : '', c.meets === false ? 'miss' : '', textCol(col) && !isHeat ? 't' : ''].filter(Boolean).join(' ');
      const more = hasMore(c) ? ` tabindex="0" aria-label="${esc(ariaFor(row.label, col, c))}"` : '';
      return `<td${classes ? ` class="${classes}"` : ''}${sortKey(c) ? ` data-v="${sortKey(c)}"` : ''}${more}>${cellInner(col, c, !!isHeat)}</td>`;
    }).join('');
    return `<tr data-row="${esc(`${row.label} ${row.group ?? ''} ${row.key}`)}">${rowHead(row.label, row.group)}${cells}</tr>`;
  }).join('');
  return `<div class="scroll"><table class="g${heat ? ' heat' : ''}" id="${id}"><caption class="hidden">${esc(t.title)}</caption>${head}<tbody>${body}</tbody></table></div>`;
}

/** A part of the page kept as a JSON string and put in place by the page's script when it is shown (opened or
 *  scrolled near): a long page opens fast on a phone. */
function lazyHtml(html: string, placeholder: string): string {
  const id = nextId('h');
  return `<div data-lazyhtml="${id}"><p class="notes lzp">${esc(placeholder)}</p></div><script type="application/json" id="${id}">${scriptJson(html)}</script>`;
}

/** Tables with more rows than this are built by the page's script when shown. */
const LAZY = 20;

/** One cell for the page's script: the texts already formatted, empty parts left out. */
function lazyCell(col: BenchColumn, c: BenchCell, heatClass: string | null): Record<string, unknown> {
  const u = col.unit ?? '';
  const o: Record<string, unknown> = { v: c.value === null ? null : valueText(c, u) };
  if (typeof c.value === 'number') o.s = c.value;
  const iv = intervalText(c, u);
  if (iv) o.i = iv;
  if (typeof c.n === 'number') o.n = c.n;
  if (typeof c.sd === 'number') o.d = fmtNumber(c.sd, u);
  if (c.band) o.b = c.band;
  if (c.target !== undefined && c.target !== null) o.t = String(c.target);
  if (typeof c.meets === 'boolean') o.m = c.meets ? (gradeStanding(c) === 'via' ? 2 : 1) : 0;
  if (c.verdict) o.r = c.verdict.replace(/-/g, ' ');
  if (c.note) o.o = c.note;
  if (heatClass) o.h = heatClass;
  return o;
}

export function filterBox(id: string, rows: number, what: string): string {
  if (rows < 6) return '';
  return `<div class="ctl"><label>Filter ${esc(what)} <input type="search" data-filter-for="${id}" placeholder="type to filter" aria-label="Filter ${esc(what)}"></label><span id="${id}-n" aria-live="polite">${rows} ${esc(what)}</span><span>Click a column heading to sort.</span></div>`;
}

/* ---------------- bars ---------------- */

function mainColumn(t: BenchTable): BenchColumn | null {
  let best: BenchColumn | null = null, bestN = 0;
  for (const c of t.columns.filter(isMeasuredColumn)) {
    const n = t.rows.filter((r) => numberOf(r.cells[c.key]) !== null).length;
    if (n > bestN) { best = c; bestN = n; }
  }
  return best;
}

function barsView(r: BenchmarkResult, t: BenchTable, id: string): string {
  const col = mainColumn(t);
  if (!col) return '';
  const u = col.unit ?? '';
  const pts = t.rows.map((row) => ({ row, c: cellOf(row.cells[col.key]) }));
  const nums: number[] = [0];
  for (const { c } of pts) {
    if (typeof c.value === 'number') nums.push(c.value);
    if (typeof c.low === 'number') nums.push(c.low);
    if (typeof c.high === 'number') nums.push(c.high);
    if (typeof c.target === 'number') nums.push(c.target);
  }
  const lo = Math.min(...nums), hi = Math.max(...nums);
  const span = hi - lo || 1;
  const pos = (v: number) => `${(((v - lo) / span) * 100).toFixed(2)}%`;
  const items = pts.map(({ row, c }) => {
    let track = `<span class="zero" style="left:${pos(0)}"></span>`;
    if (typeof c.value === 'number') {
      const a = Math.min(0, c.value), b = Math.max(0, c.value);
      track += `<span class="bar${c.value < 0 ? ' neg' : ''}" style="left:${pos(a)};width:${(((b - a) / span) * 100).toFixed(2)}%"></span>`;
      if (typeof c.low === 'number' && typeof c.high === 'number') track += `<span class="whisk" style="left:${pos(c.low)};width:${(((c.high - c.low) / span) * 100).toFixed(2)}%"></span>`;
    }
    if (typeof c.target === 'number') track += `<span class="tgt" style="left:${pos(c.target)}" title="target ${esc(fmtNumber(c.target, u))}"></span>`;
    const mk = c.meets === true ? '<span class="mk" title="meets the target">✓</span>' : c.meets === false ? '<span class="mk" title="does not meet the target">✕</span>' : '';
    return `<div class="bl" data-row="${esc(`${row.label} ${row.group ?? ''}`)}">${esc(row.label)}${row.group ? `<span class="grp">${esc(row.group)}</span>` : ''}</div><div class="tr" data-row="${esc(`${row.label} ${row.group ?? ''}`)}" tabindex="0" aria-label="${esc(ariaFor(row.label, col, c))}"><span class="track">${track}</span><span class="bv">${esc(c.value === null ? 'no value' : valueText(c, u))}${mk}</span></div>`;
  }).join('');
  const hasT = pts.some(({ c }) => typeof c.target === 'number');
  const hasI = pts.some(({ c }) => typeof c.low === 'number');
  const key = `<div class="scale"><span>Bars: ${esc(col.label)}${u ? ` (${esc(u)})` : ''}, ${pvChip(col.provenance)}</span>${hasI ? '<span>the thin dark line is the interval</span>' : ''}${hasT ? `<span>the dashed tick is the ${GLYPH.target} target</span>` : ''}</div>`;
  const bars = `<div class="bars" id="${id}-bars">${items}</div>`;
  return `${key}${pts.length > LAZY ? lazyHtml(bars, `${pts.length} bars: they appear when shown.`) : bars}`;
}

/* ---------------- curves ---------------- */

export interface CurveOptions {
  /** The columns to draw (keys, the main one first); default the table's `chart`, else a guess. */
  columns?: string[];
  /** Rows to mark with a vertical line (indices), and what the mark means ('boss wave'). */
  marks?: number[];
  markLabel?: string;
  /** Where the columns not drawn can be read ('in the table below' by default). */
  rest?: string;
}

export function curveView(t: BenchTable, id: string, o: CurveOptions = {}): string {
  const numCols = t.columns.filter((c) => t.rows.some((r) => numberOf(r.cells[c.key]) !== null));
  const wanted = (o.columns ?? t.chart?.columns ?? []).map((k) => numCols.find((c) => c.key === k)).filter((c): c is BenchColumn => !!c);
  const measured = (wanted.length ? wanted : numCols).filter(isMeasuredColumn);
  if (!measured.length) return '';
  // Without `chart` the bench names no main figure: draw the unit most measured columns share, a unit with a name
  // before plain counts, the earlier unit on a tie. With it, the unit of its first column.
  const byUnit = new Map<string, number>();
  for (const c of measured) byUnit.set(c.unit ?? '', (byUnit.get(c.unit ?? '') ?? 0) + 1);
  const unit = wanted.length ? wanted[0].unit ?? '' : [...byUnit].sort((a, b) => (a[0] === '' ? 1 : 0) - (b[0] === '' ? 1 : 0) || b[1] - a[1])[0][0];
  const same = (wanted.length ? wanted : numCols).filter((c) => (c.unit ?? '') === unit);
  let slot = 0;
  const series = same.filter((c) => !isMeasuredColumn(c) || slot < 4).map((c) => {
    const measured = isMeasuredColumn(c);
    const s = measured ? ++slot : 0;
    const cells = t.rows.map((r) => cellOf(r.cells[c.key]));
    const hasI = cells.some((x) => typeof x.low === 'number' && typeof x.high === 'number');
    return {
      name: c.label, prov: c.provenance, glyph: GLYPH[c.provenance], slot: s,
      values: cells.map((x) => (typeof x.value === 'number' ? x.value : null)),
      low: hasI ? cells.map((x) => (typeof x.low === 'number' ? x.low : null)) : undefined,
      high: hasI ? cells.map((x) => (typeof x.high === 'number' ? x.high : null)) : undefined,
    };
  }).filter((s) => s.slot <= 4);
  const otherUnits = numCols.length - numCols.filter((c) => (c.unit ?? '') === unit).length;
  const notDrawn = numCols.filter((c) => (c.unit ?? '') === unit).length - series.length;
  const data = { title: t.title, unit, xLabel: t.rowLabel, x: t.rows.map((r) => r.label), series, marks: o.marks ?? [], markLabel: o.markLabel ?? '' };
  const legend = series.map((s) => {
    const stroke = s.slot ? `var(--s${s.slot})` : 'var(--ink2)';
    const dash = s.prov === 'target' ? ' stroke-dasharray="6 4"' : s.prov === 'hypothesis' ? ' stroke-dasharray="2 3"' : s.prov === 'game' ? ' stroke-dasharray="1 3"' : '';
    return `<span><svg viewBox="0 0 22 8" aria-hidden="true"><line x1="1" x2="21" y1="4" y2="4" stroke="${stroke}" stroke-width="2"${dash}/></svg>${esc(s.name)} ${pvChip(s.prov as Provenance)}</span>`;
  }).join('');
  return `<div class="chart" data-curve id="${id}-curve"><div class="lg">${legend}${o.marks && o.marks.length ? `<span><span aria-hidden="true">\u25BC</span> ${esc(o.markLabel ?? 'marked')} (thin line)</span>` : ''}${unit ? `<span>unit: ${esc(unit)}</span>` : ''}</div><div class="plot" aria-hidden="true"></div><script type="application/json">${scriptJson(data)}</script>${otherUnits + notDrawn > 0 ? `<p class="notes">Not drawn, ${esc(o.rest ?? 'in the table below')}: ${[notDrawn ? `${notDrawn} more measured column(s) (at most four lines)` : '', otherUnits ? `${otherUnits} column(s) in other units` : ''].filter(Boolean).join(' and ')}.</p>` : ''}</div>`;
}

/* ---------------- one table, one result ---------------- */

/** Tables with more rows than this start folded (a phone would scroll through them for minutes). */
const BIG = 60;

function tableBlock(r: BenchmarkResult, t: BenchTable): string {
  const id = nextId('t');
  const view = t.view ?? 'table';
  const parts: string[] = [`<figure class="tb"><figcaption><h4>${esc(t.title)}</h4><p class="desc">${esc(t.description)}</p></figcaption>`];
  if (!t.rows.length) {
    parts.push('<p class="missingline">This table has no rows.</p></figure>');
    return parts.join('');
  }
  if (view === 'heatmap') {
    const sc = scaleOf(t);
    parts.push(filterBox(id, t.rows.length, 'rows'), gridTable(r, t, id, sc), sc.legend);
  } else if (view === 'bars' || view === 'curve') {
    const chart = view === 'bars' ? barsView(r, t, id) : curveView(t, id);
    if (chart) parts.push(chart, `<details class="tw"${view === 'bars' ? '' : ''}><summary>The table behind the chart (sort and filter)</summary>${filterBox(id, t.rows.length, 'rows')}${gridTable(r, t, id, null)}</details>`);
    else parts.push(filterBox(id, t.rows.length, 'rows'), gridTable(r, t, id, null));
  } else if (t.rows.length > BIG) {
    parts.push(`<details class="tw"><summary>Show the table (${t.rows.length} rows by ${t.columns.length} columns; sort and filter inside)</summary>${filterBox(id, t.rows.length, 'rows')}${gridTable(r, t, id, null)}</details>`);
  } else parts.push(filterBox(id, t.rows.length, 'rows'), gridTable(r, t, id, null));
  parts.push('</figure>');
  return parts.join('');
}

function resultBlock(r: BenchmarkResult): string {
  const seeds = r.seeds.length > 6 ? `${r.seeds.length} seeds (${r.seeds[0]} to ${r.seeds[r.seeds.length - 1]})` : `seed${r.seeds.length === 1 ? '' : 's'} ${r.seeds.join(', ')}`;
  const meta = `<p class="meta"><code>${esc(r.kind)}</code> · <code>${esc(r.id)}</code> · configuration <code>${esc(r.config.id)}</code>${typeof r.config.version === 'number' ? ` version ${r.config.version}` : ''} (${esc(r.config.hash)}) · engine <code>${esc(r.engine || 'not given')}</code> · ${esc(seeds)} · ${r.runs} runs · result ${esc(r.hash)}</p>`;
  const notes = r.notes.length ? `<p class="notes"><b>Limits of this benchmark:</b></p><ul class="tight notes">${r.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : '';
  const shown = r.repro.slice(0, 12);
  const repro = `<details class="repro"><summary>How to make this again (${r.repro.length} reproduction command${r.repro.length === 1 ? '' : 's'})</summary><p class="notes">The whole benchmark:</p>${cmdBlock(r.command)}${shown.map((x) => cmdBlock(x.command)).join('')}${r.repro.length > shown.length ? `<p class="notes">${r.repro.length - shown.length} more are in the JSON bundle.</p>` : ''}</details>`;
  return `<article class="res" id="r-${esc(r.kind)}-${esc(r.id)}"><h3>${esc(r.title)}</h3>${meta}<p class="sum">${esc(r.summary)}</p>${r.kind.startsWith('regress.') ? regressCounts(r) : ''}${r.tables.map((t) => tableBlock(r, t)).join('')}${notes}${repro}</article>`;
}

/* ---------------- findings ---------------- */

export function findingBlock(f: ReportFinding, maxFigures = Infinity, maxCmds = MAX_CMDS): string {
  const fields: [string, string][] = [];
  if (f.subject) fields.push(['subject', f.subject]);
  if (f.config) fields.push(['configuration', f.config]);
  if (f.scenario) fields.push(['scenario', f.scenario]);
  if (f.baseline) fields.push(['compared with', f.baseline]);
  if (f.seeds.length) fields.push(['seeds', f.seeds.join(', ')]);
  if (f.rule) fields.push(['check', `${f.rule}${f.section ? `, section ${f.section}` : ''}`]);
  if (f.side) fields.push(['list', SIDE_TEXT[f.side] ?? f.side]);
  if (f.direction) fields.push(['direction', f.direction]);
  if (f.severityReason) fields.push(['why this severity', f.severityReason]);
  if (f.confidence) fields.push(['how sure', f.confidence]);
  if (f.source) fields.push(['read from', f.source]);
  const more = f.figures.length > maxFigures ? `<li class="notes">${f.figures.length - maxFigures} more figure(s) in the full report</li>` : '';
  const figs = f.figures.length ? `<ul class="tight">${f.figures.slice(0, maxFigures).map((x) => `<li>${esc(x.label)}: <b>${esc(x.value)}</b>${x.provenance ? ` ${pvChip(x.provenance)}` : ''}${x.detail ? ` <span class="notes">${esc(x.detail)}</span>` : ''}</li>`).join('')}${more}</ul>` : '';
  const cmds = f.commands.length ? `<p class="notes">To reproduce${f.commands.length > maxCmds ? ` (the first ${maxCmds === 1 ? 'command' : `${maxCmds} commands`} of ${f.commands.length}; all are in report.json)` : ''}:</p>${f.commands.slice(0, maxCmds).map(cmdBlock).join('')}` : '<p class="notes">No reproduction command was given with this finding.</p>';
  return `<div class="finding" data-severity="${esc(f.severity)}" data-row="${esc(`${f.title} ${f.text} ${f.rule ?? ''} ${f.subject ?? ''} ${f.scenario ?? ''} ${f.source ?? ''} ${f.side ?? ''} ${f.id}`)}">${sevBadge(f.severity)} <code class="meta">${esc(f.id)}</code><h4>${esc(f.title)}</h4>${f.text && f.text !== f.title ? `<p>${esc(f.text)}</p>` : ''}${figs}${fields.length ? `<dl>${fields.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}${cmds}</div>`;
}

/** Commands shown per finding (the rest are in the bundle). */
const MAX_CMDS = 4;

const SIDE_TEXT: Record<string, string> = {
  strong: 'potentially overpowered (18.1)', weak: 'potentially underpowered (18.2)', target: 'a target the measurement misses', fact: 'a fact for the owner, not a defect',
};

export const SEV_TEXT: Record<string, string> = {
  serious: 'clear and large, and not one cell\'s luck', look: 'a clear measured difference against a target or a band', note: 'a fact for the owner, or a weak signal (often one seed: run more seeds)',
};

function findingsSection(b: ReportBundle): string {
  if (!b.findings) return '<p class="missingline">Not in this report: no findings file was given (FINDINGS writes balance/out/findings.json with <code>bun scripts/balance.ts findings</code>).</p>';
  const F = b.findings;
  const list = [...F.list].sort((x, y) => severityRank(x.severity) - severityRank(y.severity) || (x.id < y.id ? -1 : 1));
  const ruleTitle = new Map(F.rules.map((r) => [r.rule, r.title]));
  const parts: string[] = [];
  parts.push(`<p class="meta">From ${esc(F.source ?? 'the findings report')}${F.hash ? ` (hash ${esc(F.hash)})` : ''}. Severity words are FINDINGS': ${['serious', 'look', 'note'].map((x) => `${sevBadge(x)} ${esc(SEV_TEXT[x])}`).join('; ')}.</p>`);
  if (!list.length) parts.push('<p class="missingline">The findings file lists no finding.</p>');
  else {
    const id = nextId('f');
    const counts = findingCounts(list);
    parts.push(`<div class="ctl"><span>Show:</span>${counts.map(([s, n]) => `<label><input type="checkbox" checked data-sev="${esc(s)}"> ${sevBadge(s, n)}</label>`).join('')}<label>Filter <input type="search" data-filter-for="${id}" placeholder="type to filter" aria-label="Filter findings"></label><span id="${id}-n" aria-live="polite">${list.length} findings</span></div>`);
    const groups: string[] = [];
    for (const [sev, n] of counts) {
      const fs = list.filter((f) => f.severity === sev);
      // Grouped by check, each group with its count; serious and look groups start open, notes folded. The findings
      // of a group are put in place when shown.
      const byRule = new Map<string, ReportFinding[]>();
      for (const f of fs) { const k = f.rule ?? 'other'; byRule.set(k, [...(byRule.get(k) ?? []), f]); }
      const rules = [...byRule].sort((x, y) => y[1].length - x[1].length || (x[0] < y[0] ? -1 : 1));
      const open = sev !== 'note' ? ' open' : '';
      groups.push(`<h3>${sevBadge(sev)} ${n} finding${n === 1 ? '' : 's'}, by check</h3>${rules.map(([rule, xs]) => `<details class="fgroup"${open} data-row="${esc(`${rule} ${ruleTitle.get(rule) ?? ''} ${xs.map((f) => `${f.title} ${f.subject ?? ''}`).join(' ')}`)}"><summary><b>${xs.length}</b> ${esc(ruleTitle.get(rule) ?? rule)} <code class="meta">${esc(rule)}</code></summary>${xs.length > 3 ? lazyHtml(xs.map((x) => findingBlock(x)).join(''), `${xs.length} findings: they appear when shown.`) : xs.map((x) => findingBlock(x)).join('')}</details>`).join('')}`);
    }
    parts.push(`<div id="${id}">${groups.join('')}</div>`);
  }
  if (F.rules.length) {
    const rows = F.rules.map((r) => `<tr data-row="${esc(`${r.rule} ${r.title}`)}"><td class="t">${esc(r.title)}<span class="grp">${esc(r.rule)}, section ${esc(r.section)}</span></td><td data-v="${r.checked}">${r.checked}</td><td data-v="${r.fired}">${r.fired}</td><td class="t">${esc(r.luck ?? 'no statistical comparison')}</td><td class="t">${esc(r.note ?? '')}</td></tr>`).join('');
    const th = (l: string, cls = '') => `<th scope="col" class="${cls}"><button type="button" class="sort">${esc(l)}<span class="arrow" aria-hidden="true"></span></button></th>`;
    parts.push(`<details class="repro"><summary>The ${F.rules.length} checks that ran: how many comparisons each made, how many fired, and how many flags luck alone would give</summary><div class="scroll"><table class="g" id="${nextId('r')}"><thead><tr>${th('check', 't')}${th('compared')}${th('fired')}${th('luck alone', 't')}${th('note', 't')}</tr></thead><tbody>${rows}</tbody></table></div></details>`);
  }
  if (F.skipped.length) parts.push(`<details class="repro"><summary>${F.skipped.length} check${F.skipped.length === 1 ? '' : 's'} could not run (their input is missing)</summary><ul class="tight notes">${F.skipped.map((x) => `<li>${esc(x.title)} <code>${esc(x.rule)}</code>: ${esc(x.reason)}</li>`).join('')}</ul></details>`);
  if (F.gone.length) parts.push(`<details class="repro"><summary>${F.gone.length} finding${F.gone.length === 1 ? '' : 's'} gone since FINDINGS' earlier report</summary>${lazyHtml(F.gone.map((x) => findingBlock(x)).join(''), 'They appear when opened.')}</details>`);
  return parts.join('');
}

/** Pass, warn, fail (and other status words) of a regression result: scenarios (its `status` columns) and figures
 *  (its `verdict` columns), counted. */
export function regressCounts(r: BenchmarkResult): string {
  const order = ['fail', 'warn', 'changed', 'pass'];
  const glyph: Record<string, string> = { fail: '✕', warn: '▲', changed: '≠', pass: '✓' };
  const line = (label: string, key: string) => {
    const m = new Map<string, number>();
    for (const t of r.tables) for (const row of t.rows) {
      if (!t.columns.some((c) => c.key === key)) continue;
      const v = cellOf(row.cells[key]).value;
      if (typeof v === 'string' && v) m.set(v, (m.get(v) ?? 0) + 1);
    }
    if (!m.size) return '';
    const items = [...m].sort((a, b) => (order.indexOf(a[0]) + 1 || 9) - (order.indexOf(b[0]) + 1 || 9));
    return `<p class="regress"><b>${label}:</b> ${items.map(([k, n]) => `<span class="sev"><i aria-hidden="true">${glyph[k] ?? '○'}</i>${n} ${esc(k)}</span>`).join(' ')}</p>`;
  };
  return line('Scenarios', 'status') + line('Figures checked', 'verdict');
}

/* ---------------- summary, legend, limits ---------------- */

export function tile(label: string, value: string, extra = '', small = false): string {
  return `<div class="tile"><div class="l">${esc(label)}</div><div class="n${small ? ' sm' : ''}">${value}</div>${extra ? `<div class="x">${extra}</div>` : ''}</div>`;
}

function summarySection(b: ReportBundle): string {
  const f = b.findings ? findingCounts(b.findings.list) : [];
  const tiles = [
    tile('Benchmarks', String(b.results.length), `${b.results.reduce((a, r) => a + r.tables.length, 0)} tables`),
    tile('Runs of the game\'s fight', b.runs.toLocaleString('en-GB'), 'measured'),
    tile('Findings', b.findings ? String(b.findings.list.length) : 'none given', f.map(([s, n]) => sevBadge(s, n)).join(' ')),
    tile('Configuration', esc(b.config?.id ?? 'none'), b.config ? `${typeof b.config.version === 'number' ? `version ${b.config.version}, ` : ''}hash ${esc(b.config.hash)}` : '', (b.config?.id.length ?? 0) > 14),
    tile('Engine', esc(b.engines.length === 1 ? b.engines[0] || 'not given' : b.engines.length ? `${b.engines.length} different` : 'none'), 'hash of src/rpg/{sim,data,model}', true),
  ].join('');
  const warn: string[] = [];
  if (b.engines.length > 1) warn.push(`The results come from ${b.engines.length} different engines (${b.engines.map(esc).join(', ')}): numbers from different engines are not comparable.`);
  if (b.configs.length > 1) warn.push(`The results use ${b.configs.length} configurations: ${b.configs.map((c) => `${esc(c.id)} (${esc(c.hash)})`).join(', ')}. Each benchmark names its own.`);
  if (b.meta.skipped.length) warn.push(`Inputs not used: ${b.meta.skipped.map(esc).join('; ')}.`);
  const order = (k: string) => { const i = SECTIONS.findIndex((x) => x.kinds.includes(k)); return i < 0 ? SECTIONS.length : i; };
  const sorted = [...b.results].sort((x, y) => order(x.kind) - order(y.kind));
  const list = b.results.length
    ? `<ul class="tight">${sorted.map((r) => `<li><a href="#r-${esc(r.kind)}-${esc(r.id)}">${esc(r.title)}</a> <span class="meta">(${esc(r.kind)} <code>${esc(r.id)}</code>, ${r.runs} runs, ${r.seeds.length} seed${r.seeds.length === 1 ? '' : 's'})</span></li>`).join('')}</ul>`
    : '<p class="missingline">No benchmark result was given.</p>';
  const made = `<p class="meta">Made ${b.meta.date ? `on ${esc(b.meta.date)} ` : ''}by <code>${esc(b.meta.command || 'renderReport')}</code> · bundle ${esc(b.hash)} · report format ${b.schema}, benchmark format ${b.benchSchema}</p>`;
  return `<div class="tiles">${tiles}</div>${warn.map((w) => `<div class="warnbox">${w}</div>`).join('')}<p><b>What was run</b></p>${list}${made}`;
}

function legendSection(): string {
  const prov = PROVENANCES.map((p) => `<dt>${pvChip(p)}</dt><dd>${esc(PROVENANCE_TEXT[p])}. ${p === 'measured' ? 'A number with no mark in a cell is measured.' : `In a cell it carries the mark ${GLYPH[p]}${p === 'target' ? '; a target of a measured cell sits on its own line under the measurement' : ''}${p === 'hypothesis' || p === 'target' ? ', set in italics' : ''}.`}</dd>`).join('');
  return `<dl class="legend">${prov}
<dt>✓ and ✕</dt><dd>The measurement meets (✓) or does not meet (✕) the target beside it; ✓* meets through the other gun of a shared column (the owner's Arc / Beam). A cell that does not meet its target also has a dashed frame.</dd>
<dt>12.1 to 14.0</dt><dd>The small line under a value is its confidence interval (STATS): the range the true value probably lies in, given the seeds run.</dd>
<dt>Colours</dt><dd>Heat maps colour only measured or derived values; the scale is printed under each map. Colour never carries meaning alone: the value, the band and the marks are written in every cell.</dd>
<dt>Sorting and filtering</dt><dd>Click a column heading to sort; type in a filter box to keep matching rows. Hover or tab to a cell for all its details.</dd></dl>`;
}

export function limitsSection(b: ReportBundle, missingKinds: string[]): string {
  const clear = b.results.reduce((a, r) => a + r.tables.reduce((x, t) => x + t.rows.reduce((y, row) => y + Object.values(row.cells).filter((v) => /^clearly/.test(cellOf(v).verdict ?? '')).length, 0), 0), 0);
  const items = [
    'It does not say which number to change. Findings are things to look at; the decision is the owner\'s.',
    'Targets and hypotheses are not measurements. Where a cell meets or misses a target, that says how the game behaves against a hope written down, not whether the hope is right. The owner\'s two tables of guns against enemies are both stored as targets; where they differ, neither is chosen.',
    `It only knows the scenarios that were run: ${b.results.length ? 'each benchmark lists its own limits (lanes, enemies, levels left out).' : 'none were run.'} A build that was not run is not "fine".`,
    `Verdicts come from the seeds that were run. With few seeds small differences show as "no clear difference"; that does not prove two things equal. No correction is made for many comparisons at once${clear ? `: of the ${clear} clear verdicts in this report, about 5 in 100 can be luck at the 95% level` : ''}.`,
    'Hand-made enemies in micro and formation scenarios pay 1 gold and 1 experience each; only campaign waves show the real economy.',
    'Wall-clock timings depend on the machine and on what else ran on it; they are never part of a result\'s hash.',
  ];
  if (missingKinds.length) items.push(`Kinds of result the framework can make but this report was not given: ${missingKinds.join(', ')}.`);
  return `<ul class="tight">${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
}

function performanceExtras(b: ReportBundle): string {
  const rows = b.results.filter((r) => r.meta && typeof r.meta.ms === 'number');
  if (!rows.length) return '<p class="missingline">The results carry no timing of their own.</p>';
  const id = nextId('p');
  const body = rows.map((r) => `<tr data-row="${esc(`${r.title} ${r.kind}`)}"><td class="t">${esc(r.title)}<span class="grp">${esc(r.kind)}</span></td><td data-v="${r.runs}">${r.runs}</td><td data-v="${r.meta!.ms}">${esc(fmtNumber(r.meta!.ms! / 1000))}</td><td data-v="${r.meta!.cached ?? ''}">${r.meta!.cached ?? ''}</td><td data-v="${r.meta!.jobs ?? ''}">${r.meta!.jobs ?? ''}</td><td data-v="${r.runs ? r.meta!.ms! / r.runs : ''}">${r.runs ? esc(fmtNumber(r.meta!.ms! / r.runs)) : ''}</td></tr>`).join('');
  const th = (l: string, u = '') => `<th scope="col"><button type="button" class="sort">${esc(l)}${u ? ` <span class="unit">${esc(u)}</span>` : ''}${pvChip('measured')}<span class="arrow" aria-hidden="true"></span></button></th>`;
  return `<h3>Time each benchmark of this report took</h3><p class="desc notes">Wall clock on the machine that ran it (measured, never hashed); cached runs cost almost nothing.</p><div class="scroll"><table class="g" id="${id}"><thead><tr><th scope="col" class="t"><button type="button" class="sort">benchmark<span class="arrow" aria-hidden="true"></span></button></th>${th('runs')}${th('time', 's')}${th('from cache')}${th('jobs')}${th('per run', 'ms')}</tr></thead><tbody>${body}</tbody></table></div>`;
}

/* ---------------- the page ---------------- */

export function page(title: string, sub: string, nav: [string, string, boolean][], body: string, search?: string): string {
  return `<!DOCTYPE html>
<html lang="en-GB"><head><meta charset="utf-8">
<title>${esc(title)}</title>${search ? `<meta name="claude:search" content="${esc(search)}">` : ''}<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><style>${CSS}</style></head>
<body><header class="top"><div class="theme" role="group" aria-label="Colour scheme"><button type="button" data-t="auto">Auto</button><button type="button" data-t="light">Light</button><button type="button" data-t="dark">Dark</button></div><h1>${esc(title)}</h1><p class="sub">${sub}</p></header>
<nav class="toc" aria-label="Sections">${nav.map(([id, t, ok]) => `<a href="#${id}"${ok ? '' : ' class="missing"'}>${esc(t)}</a>`).join('')}</nav>
<main>${body}</main>
<script>${JS}</script></body></html>
`;
}

export const section = (id: string, title: string, inner: string) => `<section class="s" id="${id}"><h2>${esc(title)}</h2>${inner}</section>`;

export interface RenderOptions { title?: string }

/** The whole report page from a bundle. Pure: the same bundle gives the same text. */
export function renderReport(b: ReportBundle, o: RenderOptions = {}): string {
  uid = 0;
  const title = o.title ?? b.title;
  const nav: [string, string, boolean][] = [['summary', 'Summary', true], ['legend', 'How to read', true]];
  const parts: string[] = [section('summary', 'Summary', summarySection(b)), section('legend', 'How to read this report', legendSection())];
  const missingKinds: string[] = [];
  for (const s of SECTIONS) {
    if (s.id === 'findings') {
      nav.push([s.id, s.title, !!b.findings]);
      parts.push(section(s.id, s.title, `<p class="desc notes">${esc(s.intro)}</p>${findingsSection(b)}`));
      continue;
    }
    const rs = b.results.filter((r) => s.kinds.includes(r.kind));
    const absent = s.kinds.filter((k) => !rs.some((r) => r.kind === k));
    missingKinds.push(...absent);
    let inner = `<p class="desc notes">${esc(s.intro)}</p>`;
    if (!rs.length) inner += `<p class="missingline">Not in this report: no result of kind ${s.kinds.map((k) => `<code>${esc(k)}</code>`).join(' or ')} was given.</p>`;
    else {
      if (absent.length) inner += `<p class="missingline">Also not in this report: ${absent.map((k) => `<code>${esc(k)}</code>`).join(', ')}.</p>`;
      inner += rs.map(resultBlock).join('');
    }
    if (s.id === 'performance') inner += performanceExtras(b);
    nav.push([s.id, s.title, rs.length > 0 || s.id === 'performance']);
    parts.push(section(s.id, s.title, inner));
  }
  const other = b.results.filter((r) => !KNOWN_KINDS.has(r.kind));
  if (other.length) {
    nav.push(['other', 'Other results', true]);
    parts.push(section('other', 'Other results', `<p class="desc notes">Benchmarks of kinds this report has no section for.</p>${other.map(resultBlock).join('')}`));
  }
  nav.push(['limits', 'What this cannot tell', true]);
  parts.push(section('limits', 'What this report cannot tell', limitsSection(b, missingKinds)));
  const sub = `${b.meta.date ? `${esc(b.meta.date)} · ` : ''}configuration ${esc(b.config?.id ?? 'none')} · engine ${esc(b.engines.join(', ') || 'not given')} · ${b.runs.toLocaleString('en-GB')} runs · ${b.results.length} benchmarks`;
  return page(title, sub, nav, parts.join('\n'));
}

/* ---------------- comparisons ---------------- */

const VERDICT_MARK: Record<string, [string, string]> = {
  'clearly-higher': ['▲', 'clearly higher'], 'clearly-lower': ['▼', 'clearly lower'], 'no-clear-difference': ['=', 'no clear difference'],
  'too-few-samples': ['?', 'too few runs to judge'], 'no-spread': ['?', 'changed, no spread to judge'], changed: ['≠', 'changed'],
  new: ['+', 'new'], gone: ['−', 'gone'], same: ['=', 'same'],
};

function changeRow(c: CellChange): string {
  const [g, w] = VERDICT_MARK[c.verdict] ?? ['≠', c.verdict];
  const clear = c.verdict === 'clearly-higher' || c.verdict === 'clearly-lower' || (typeof c.meetsA === 'boolean' && typeof c.meetsB === 'boolean' && c.meetsA !== c.meetsB);
  const show = (v: unknown) => (v === null || v === undefined ? '—' : typeof v === 'number' ? fmtNumber(v, c.unit) : String(v));
  const meets = (m: boolean | null | undefined) => (m === true ? ' ✓' : m === false ? ' ✕' : '');
  const tip = `<div class="r">${esc(c.rowLabel)} · ${esc(c.columnLabel)}</div><div>${esc(w)}</div><div class="r">${esc(c.reason)}</div>`;
  return `<tr class="${clear ? 'chg-clear' : ''}" data-verdict="${esc(c.verdict)}" data-row="${esc(`${c.table} ${c.rowLabel} ${c.columnLabel} ${w}`)}"><td class="t">${esc(c.rowLabel)}${c.column ? ` · ${esc(c.columnLabel)}` : ''}<span class="grp">${c.column ? `${pvChip(c.provenance)} ` : ''}${esc(c.table)}</span></td><td data-v="${typeof c.a === 'number' ? c.a : ''}">${esc(show(c.a))}${meets(c.meetsA)}</td><td data-v="${typeof c.b === 'number' ? c.b : ''}">${esc(show(c.b))}${meets(c.meetsB)}</td><td data-v="${c.difference ?? ''}">${c.difference === null ? '' : esc(`${c.difference > 0 ? '+' : ''}${fmtNumber(c.difference, c.unit)}`)}</td><td class="t" tabindex="0" data-tip="${esc(tip)}"><span class="mk" aria-hidden="true">${g}</span> ${esc(w)}</td><td class="t">${c.target === undefined || c.target === null ? '' : `${GLYPH.target} ${esc(c.target)}`}</td></tr>`;
}

/** A comparison page: two configurations, or today against an earlier report. */
export function renderComparison(cmp: BundleComparison): string {
  uid = 0;
  const A = cmp.a.label, B = cmp.b.label;
  const side = (s: BundleComparison['a']) => `${esc(s.title)}${s.date ? `, ${esc(s.date)}` : ''}; configuration ${esc(s.config?.id ?? 'none')} ${s.config ? `(${esc(s.config.hash)})` : ''}; engine ${esc(s.engines.join(', ') || 'not given')}; bundle ${esc(s.hash)}`;
  const parts: string[] = [];
  const totalChanges = cmp.results.reduce((a, r) => a + r.changes.length, 0);
  const totalClear = cmp.results.reduce((a, r) => a + r.clear, 0);
  const totalCompared = cmp.results.reduce((a, r) => a + r.compared, 0);
  parts.push(section('summary', 'Summary', `<div class="tiles">${tile('Benchmarks on both sides', String(cmp.results.length))}${tile('Cells compared', totalCompared.toLocaleString('en-GB'))}${tile('Cells that changed', totalChanges.toLocaleString('en-GB'), `${totalClear} clearly (STATS) or a target turned`)}${cmp.configDiff ? tile('Numbers of the game that differ', String(cmp.configDiff.length), 'CONFIG\'s difference') : ''}${cmp.findings ? tile('Findings', `+${cmp.findings.added.length} / −${cmp.findings.gone.length}`, `${cmp.findings.kept} on both sides`) : ''}</div>
<ul class="tight"><li><b>A, ${esc(A)}:</b> ${side(cmp.a)}</li><li><b>B, ${esc(B)}:</b> ${side(cmp.b)}</li></ul>${cmp.notes.map((n) => `<div class="warnbox">${esc(n)}</div>`).join('')}
<p class="notes">Differences are ${esc(B)} minus ${esc(A)}. ▲ clearly higher, ▼ clearly lower and = no clear difference are STATS' verdicts on whether a change is more than the noise between seeds; a shaded row is a clear change or a target that turned (✓ met, ✕ not met). Nothing here says which side is better for the game.</p>`));
  if (cmp.kind === 'configs') {
    if (!cmp.configDiff) parts.push(section('numbers', 'The numbers that differ', '<p class="missingline">Not in this comparison: CONFIG\'s difference was not given.</p>'));
    else {
      const id = nextId('c');
      const rows = cmp.configDiff.map((d) => `<tr data-row="${esc(d.path)}"><td class="t"><code>${esc(d.path)}</code></td><td data-v="${d.a ?? ''}">${d.a === null ? 'not set' : esc(fmtNumber(d.a))}</td><td data-v="${d.b ?? ''}">${d.b === null ? 'not set' : esc(fmtNumber(d.b))}</td><td data-v="${d.a !== null && d.b !== null ? d.b - d.a : ''}">${d.a !== null && d.b !== null ? esc(`${d.b - d.a > 0 ? '+' : ''}${fmtNumber(d.b - d.a)}`) : ''}</td></tr>`).join('');
      parts.push(section('numbers', 'The numbers that differ', `<p class="desc notes">The game's numbers as each configuration sets them (inputs, not measurements).</p>${cmp.configDiff.length ? `${filterBox(id, cmp.configDiff.length, 'numbers')}<div class="scroll"><table class="g" id="${id}"><thead><tr><th class="t" scope="col"><button type="button" class="sort">path<span class="arrow"></span></button></th><th scope="col"><button type="button" class="sort">${esc(A)}<span class="arrow"></span></button></th><th scope="col"><button type="button" class="sort">${esc(B)}<span class="arrow"></span></button></th><th scope="col"><button type="button" class="sort">difference<span class="arrow"></span></button></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="missingline">The two configurations give the same numbers.</p>'}`));
    }
  }
  const same = cmp.results.filter((r) => !r.changes.length);
  const blocks = cmp.results.filter((r) => r.changes.length).sort((x, y) => y.clear - x.clear || y.changes.length - x.changes.length).map((r) => {
    const id = nextId('x');
    const th = (l: string, cls = '') => `<th scope="col" class="${cls}"><button type="button" class="sort">${esc(l)}<span class="arrow" aria-hidden="true"></span></button></th>`;
    return `<article class="res"><h3>${esc(r.title)}</h3><p class="meta"><code>${esc(r.kind)}</code> · ${esc(r.a ?? '')}${r.a !== r.b ? ` and ${esc(r.b ?? '')}` : ''} · ${r.compared} cells compared, ${r.changes.length} changed, ${r.clear} clearly</p>${filterBox(id, r.changes.length, 'changes')}<div class="scroll"><table class="g" id="${id}"><thead><tr>${th('row · column', 't')}${th(A)}${th(B)}${th('difference')}${th('verdict', 't')}${th('target', 't')}</tr></thead><tbody>${r.changes.map(changeRow).join('')}</tbody></table></div></article>`;
  }).join('');
  const sameLine = same.length ? `<p class="notes"><b>No cell changed</b> in ${same.length} benchmark${same.length === 1 ? '' : 's'}: ${same.map((r) => `${esc(r.title)} (<code>${esc(r.kind)}</code>, ${r.compared} cells)`).join('; ')}.</p>` : '';
  parts.push(section('changes', 'What changed in the benchmarks', cmp.results.length ? blocks + sameLine : '<p class="missingline">Not in this comparison: no benchmark is on both sides.</p>'));
  const only = (l: string, xs: BundleComparison['onlyA']) => (xs.length ? `<p><b>Only in ${esc(l)}:</b></p><ul class="tight">${xs.map((x) => `<li><code>${esc(x.kind)}</code> ${esc(x.title)} <span class="meta">(${esc(x.id)})</span></li>`).join('')}</ul>` : '');
  parts.push(section('only', 'Benchmarks on one side only', only(A, cmp.onlyA) + only(B, cmp.onlyB) || '<p class="missingline">None: every benchmark is on both sides.</p>'));
  if (!cmp.findings) parts.push(section('findings', 'Findings, new and gone', '<p class="missingline">Not in this comparison: neither side has findings.</p>'));
  else {
    const fl = (l: string, xs: ReportFinding[]) => `<p><b>${esc(l)} (${xs.length})</b></p>${xs.length ? xs.map((x) => findingBlock(x)).join('') : '<p class="missingline">None.</p>'}`;
    parts.push(section('findings', 'Findings, new and gone', fl(`New in ${B}`, cmp.findings.added) + fl(`Gone since ${A}`, cmp.findings.gone)));
  }
  const nav: [string, string, boolean][] = [['summary', 'Summary', true], ...(cmp.kind === 'configs' ? [['numbers', 'Numbers', !!cmp.configDiff] as [string, string, boolean]] : []), ['changes', 'Changes', cmp.results.length > 0], ['only', 'One side only', true], ['findings', 'Findings', !!cmp.findings]];
  return page(cmp.title, `${esc(A)}: ${esc(cmp.a.config?.id ?? cmp.a.title)} · ${esc(B)}: ${esc(cmp.b.config?.id ?? cmp.b.title)}`, nav, parts.join('\n'));
}
