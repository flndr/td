// Every rule of FINDINGS (concept/docs/balance/FINDINGS.md has each in two lines). A rule reads benchmark results
// by the columns' meanings (thresholds.ts `columns`), judges the cells with their own intervals (widened to the
// stricter level when it makes many comparisons), and words what it saw as "X measured Y against Z in S". It never
// proposes a number. Browser-safe.
import type { BenchCell, BenchColumn, BenchRow, BenchTable, BenchmarkResult } from '../bench/types';
import { median, ratio, strictlyDominatedBranches, tInterval } from '../stats';
import type { Grade } from '../targets/types';
import {
  confidenceOf, findCol, full, gradeOf, gradeOfRatio, gradeRank, isBoss, isCol, isNoise, isSpecialised, judge, num, ofKind, pct, show, waveOf,
  type Judged,
} from './read';
import { judging, levelFor, makeFinding, resultKey, type Rule, type RuleContext, type RuleOutput } from './rule';
import type { Finding, FindingFigure, Severity } from './types';
import { ECONOMY } from '../../sim/rules';

/* ---------------- helpers shared by the rules ---------------- */

interface Place { r: BenchmarkResult; t: BenchTable }
function tables(ctx: RuleContext, kinds: readonly string[]): Place[] {
  return ofKind(ctx.results, kinds).flatMap((r) => r.tables.map((t) => ({ r, t })));
}
const inputsOf = (ps: readonly Place[]): string[] => [...new Set(ps.map((p) => resultKey(p.r)))];
const where = (p: Place): string => `${p.t.title} (${p.r.kind})`;

/** A figure in the column's own units ('%' columns back in percent), with the interval it was judged by. */
function fig(label: string, c: BenchCell, col: BenchColumn | null, j: Judged | null, provenance?: FindingFigure['provenance']): FindingFigure {
  const k = col?.unit === '%' ? 100 : 1;
  const r = (x: number) => Math.round(x * k * 1e6) / 1e6;
  const f: FindingFigure = { label, value: j ? r(j.value) : c.value, provenance: provenance ?? col?.provenance ?? 'measured' };
  if (col?.unit) f.unit = col.unit;
  if (j && j.basis === 'interval') { f.low = r(j.low); f.high = r(j.high); }
  if (typeof c.n === 'number') f.n = c.n;
  if (c.verdict) f.verdict = c.verdict;
  if (c.band) f.band = c.band;
  if (c.target !== undefined) f.target = c.target;
  return f;
}
const targetFig = (label: string, value: string | number): FindingFigure => ({ label, value, provenance: 'target' });
const hypoFig = (label: string, value: number | string): FindingFigure => ({ label, value, provenance: 'hypothesis' });

function out(ps: readonly Place[], checked: number, level: number | null, findings: Finding[], what: string): RuleOutput {
  const o: RuleOutput = { inputs: inputsOf(ps), checked, level, findings };
  if (ps.length && checked === 0) o.note = `its inputs were there, but no table had ${what}`;
  return o;
}

/** The measured grade at both ends of a judged relative effectiveness. */
function gradesOf(ctx: RuleContext, j: Judged): { low: Grade; value: Grade; high: Grade } {
  const b = ctx.t.bands;
  return { low: gradeOfRatio(j.low, b), value: gradeOfRatio(j.value, b), high: gradeOfRatio(j.high, b) };
}

/** The matrix cells that carry a grade target: row, column, cell, the target grade, and the measured figure. */
interface GradedCell { p: Place; row: BenchRow; col: BenchColumn; c: BenchCell; target: Grade }
function gradedCells(ctx: RuleContext, kinds: readonly string[]): { ps: Place[]; cells: GradedCell[] } {
  const ps = tables(ctx, kinds);
  const cells: GradedCell[] = [];
  for (const p of ps) for (const row of p.t.rows) for (const col of p.t.columns) {
    const c = full(row.cells[col.key]);
    const target = gradeOf(c.target);
    if (target) cells.push({ p, row, col, c, target });
  }
  return { ps, cells };
}

/** A relative figure of a cell (a number with '%' or 'x' or a relative column), or null when the cell is a grade. */
function relJudge(ctx: RuleContext, level: number, col: BenchColumn, c: BenchCell): Judged | null {
  if (num(c) === null) return null;
  return judge(c, judging(ctx, level, col));
}

const MATRIX = ['matrix.tower-enemy', 'matrix.element-enemy', 'matrix.formation'];
const INVEST = ['invest.equal', 'invest.forms', 'invest.keystones', 'invest.search'];

/* ---------------- the owner's table: intended counters ---------------- */

const counter: Rule = {
  id: 'target.counter', section: '13 (the owner\'s table of guns against enemies)', side: 'target',
  title: 'An intended counter the measurement misses',
  looks: 'Matrix cells whose target grade is ++ or + (the owner\'s table, or the brief\'s) and which the benchmark marks as not meeting it.',
  fires: 'When the measured grade, even at the top of its interval, stays below the target; one grade below is look, two or more serious. An uncertain band, a specialised build (a form may change its gun\'s profile on purpose, section 13) or a figure without spread is a note.',
  blind: 'Cells without a target or without `meets`; whether the scenario was a fair test of the counter (one lane, one spacing).',
  needs: MATRIX,
  run(ctx) {
    const { ps, cells } = gradedCells(ctx, MATRIX);
    const items = cells.filter((x) => (x.target === '++' || x.target === '+') && x.c.meets === false);
    const level = levelFor(ctx, items.length);
    const found: Finding[] = [];
    for (const { p, row, col, c, target } of items) {
      const j = relJudge(ctx, level, col, c);
      const measured = j ? gradesOf(ctx, j) : null;
      const g = measured?.value ?? gradeOf(c.band);
      if (!g) continue;
      const top = measured?.high ?? g;
      const gap = gradeRank(target) - gradeRank(g);
      const clear = gradeRank(top) < gradeRank(target);
      const spec = isSpecialised(row);
      const severity: Severity = !clear || spec ? 'note' : gap >= 2 ? 'serious' : 'look';
      const why = spec ? 'A specialised build: section 13 lets specialisations alter a gun\'s relationships on purpose, so the plain gun\'s target is only a reference here.'
        : !clear ? 'The interval reaches the target grade, so the miss may be luck.'
        : gap >= 2 ? `Two grades or more below the target (${g} against ${target}), beyond the noise.` : `One grade below the target (${g} against ${target}), beyond the noise.`;
      found.push(makeFinding({
        rule: counter, ctx, result: p.r, table: p.t, row, column: col,
        magnitude: gap + (clear ? 1 : 0),
        title: `${row.label} against ${col.label} below its target grade`,
        seen: `${row.label} measured ${j ? `${pct(j.value)} of the median of comparable builds (grade ${g})` : `grade ${g}`} against ${col.label} in ${where(p)}, where the target is ${target}.`,
        subject: row.key, scenario: `${p.t.title}, ${col.label}`, baseline: `the target grade ${target} the benchmark gives for this cell`,
        figures: [fig('measured', c, col, j), targetFig('target grade', target)],
        severity, severityReason: why, confidence: j ? confidenceOf([j]) : { basis: 'verdict', level: null, n: c.n ?? null, text: 'The benchmark\'s own band, without a number.' }, cells: [c],
      }));
    }
    return out(ps, items.length, items.length ? level : null, found, 'cells with a target grade ++ or + and `meets`');
  },
};

/* ---------------- 18.1 ---------------- */

const weaknessGone: Rule = {
  id: 'strong.weakness-gone', section: '18.1 (removes meaningful weaknesses)', side: 'strong',
  title: 'A natural weakness that has vanished',
  looks: 'Matrix cells whose target grade is - (a natural weakness).',
  fires: 'When the measurement is clearly effective (+, the bottom of the interval at 90% of the median or more) or clearly a strong counter (++). A plain gun is look (serious at ++); a specialised build only a note, since specialisations may change a gun\'s profile on purpose (section 13).',
  blind: 'Whether the weakness matters in real waves; cells without a target.',
  needs: MATRIX,
  run(ctx) {
    const { ps, cells } = gradedCells(ctx, MATRIX);
    const items = cells.filter((x) => x.target === '-');
    const level = levelFor(ctx, items.length);
    const found: Finding[] = [];
    for (const { p, row, col, c } of items) {
      const j = relJudge(ctx, level, col, c);
      const low = j ? gradesOf(ctx, j).low : gradeOf(c.band);
      if (!low || gradeRank(low) < gradeRank('+')) continue;
      const spec = isSpecialised(row);
      const severity: Severity = spec ? 'note' : low === '++' ? 'serious' : 'look';
      const why = spec ? 'A specialised build: section 13 lets specialisations alter a gun\'s relationships on purpose.'
        : low === '++' ? 'The plain gun is clearly a strong counter where the target is a natural weakness.' : 'The plain gun is clearly effective where the target is a natural weakness.';
      found.push(makeFinding({
        rule: weaknessGone, ctx, result: p.r, table: p.t, row, column: col,
        magnitude: j ? j.low : gradeRank(low),
        title: `${row.label} against ${col.label}: the weakness is not there`,
        seen: `${row.label} measured ${j ? `${pct(j.value)} of the median of comparable builds (grade ${gradesOf(ctx, j).value})` : `grade ${low}`} against ${col.label} in ${where(p)}, where the target is a natural weakness (-).`,
        subject: row.key, scenario: `${p.t.title}, ${col.label}`, baseline: 'the target grade of a natural weakness (-)',
        figures: [fig('measured', c, col, j), targetFig('target grade', '-')],
        severity, severityReason: why, confidence: j ? confidenceOf([j]) : { basis: 'verdict', level: null, n: c.n ?? null, text: 'The benchmark\'s own band, without a number.' }, cells: [c],
      }));
    }
    return out(ps, items.length, items.length ? level : null, found, 'cells with the target grade -');
  },
};

const unrelated: Rule = {
  id: 'strong.unrelated', section: '18.1 (dominates unrelated enemy archetypes)', side: 'strong',
  title: 'Dominates unrelated enemy archetypes',
  looks: 'Each matrix row across the enemies its target calls situational (~) or a weakness (-).',
  fires: 'When the row is clearly a strong counter (bottom of the interval at 130% or more) against at least `unrelatedMin` of them; serious with two more, or against all of at least that many.',
  blind: 'Enemies without a target grade; whether the comparables in the median were fair.',
  needs: MATRIX,
  run(ctx) {
    const { ps, cells } = gradedCells(ctx, MATRIX);
    const items = cells.filter((x) => (x.target === '~' || x.target === '-') && num(x.c) !== null);
    const level = levelFor(ctx, items.length);
    const byRow = new Map<string, GradedCell[]>();
    for (const x of items) {
      const k = `${resultKey(x.p.r)}|${x.p.t.id}|${x.row.key}`;
      byRow.set(k, [...(byRow.get(k) ?? []), x]);
    }
    const found: Finding[] = [];
    for (const list of byRow.values()) {
      const strong = list.map((x) => ({ x, j: relJudge(ctx, level, x.col, x.c) })).filter((y) => y.j && y.j.low >= ctx.t.bands.strong);
      if (strong.length < ctx.t.unrelatedMin) continue;
      const { p, row } = list[0];
      const all = strong.length === list.length;
      const severity: Severity = strong.length >= ctx.t.unrelatedMin + 2 || all ? 'serious' : 'look';
      found.push(makeFinding({
        rule: unrelated, ctx, result: p.r, table: p.t, row,
        title: `${row.label} strong against ${strong.length} unrelated enemies`,
        seen: `${row.label} measured a strong counter (at least ${pct(ctx.t.bands.strong)} of the median) against ${strong.map((y) => `${y.x.col.label} ${pct(y.j!.value)}`).join(', ')} in ${where(p)}, enemies its target calls situational or a weakness.`,
        subject: row.key, scenario: p.t.title, baseline: 'the median of comparable builds; the target grades ~ and -',
        figures: strong.map((y) => fig(`${y.x.col.label} (target ${y.x.target})`, y.x.c, y.x.col, y.j)),
        severity, severityReason: all ? `Strong against all ${list.length} unrelated enemies of the table.` : `Strong against ${strong.length} of ${list.length} unrelated enemies.`,
        confidence: confidenceOf(strong.map((y) => y.j)), cells: strong.map((y) => y.x.c),
      }));
    }
    return out(ps, items.length, items.length ? level : null, found, 'numeric cells with the target grades ~ or -');
  },
};

const neutral: Rule = {
  id: 'strong.neutral', section: '13 and 18.1 (above 200% in neutral scenarios)', side: 'strong',
  title: 'Above the concern line in a neutral scenario',
  looks: 'Relative effectiveness in columns that are neutral or unrelated scenarios (`columns.neutral`), and cells whose band names the concern.',
  fires: 'When the bottom of the interval is at or above the concern line (200%, a hypothesis); serious in two neutral scenarios or more of the same row. The intended scenario never counts (section 13).',
  blind: 'Columns not marked neutral; a strong result in the build\'s own scenario (on purpose).',
  needs: ['matrix.', 'invest.', 'support.'],
  run(ctx) {
    const ps = tables(ctx, ['matrix.', 'invest.', 'support.']);
    const items: { p: Place; row: BenchRow; col: BenchColumn; c: BenchCell }[] = [];
    for (const p of ps) for (const col of p.t.columns) {
      const intended = isCol(col, ctx.t.columns.intended);
      for (const row of p.t.rows) {
        const c = full(row.cells[col.key]);
        if (num(c) === null || intended) continue;
        if (isCol(col, ctx.t.columns.neutral) || /concern/i.test(c.band ?? '')) items.push({ p, row, col, c });
      }
    }
    const level = levelFor(ctx, items.length);
    const byRow = new Map<string, { p: Place; row: BenchRow; hits: { col: BenchColumn; c: BenchCell; j: Judged }[] }>();
    for (const x of items) {
      const j = relJudge(ctx, level, x.col, x.c);
      if (!j || j.low < ctx.t.bands.concern) continue;
      const k = `${resultKey(x.p.r)}|${x.p.t.id}|${x.row.key}`;
      const e = byRow.get(k) ?? { p: x.p, row: x.row, hits: [] };
      e.hits.push({ col: x.col, c: x.c, j });
      byRow.set(k, e);
    }
    const found: Finding[] = [];
    for (const { p, row, hits } of byRow.values()) {
      found.push(makeFinding({
        rule: neutral, ctx, result: p.r, table: p.t, row,
        title: `${row.label} above ${pct(ctx.t.bands.concern)} in a neutral scenario`,
        seen: `${row.label} measured ${hits.map((h) => `${pct(h.j.value)} of the median in ${h.col.label} (a neutral column)`).join(', ')} in ${where(p)}, against the brief's concern line of ${pct(ctx.t.bands.concern)} in neutral scenarios.`,
        subject: row.key, scenario: `${p.t.title}, ${hits.map((h) => h.col.label).join(', ')}`, baseline: 'the median of comparable builds in the same neutral scenario',
        figures: [...hits.map((h) => fig(h.col.label, h.c, h.col, h.j)), hypoFig('concern line', ctx.t.bands.concern)],
        severity: hits.length >= 2 ? 'serious' : 'look',
        severityReason: hits.length >= 2 ? `Clearly above the line in ${hits.length} neutral scenarios.` : 'Clearly above the line in one neutral scenario.',
        confidence: confidenceOf(hits.map((h) => h.j)), cells: hits.map((h) => h.c),
      }));
    }
    return out(ps, items.length, items.length ? level : null, found, 'a neutral column or a concern band');
  },
};

/** strong.across and weak.equal: a row clearly above (below) its comparables in most of its comparisons. */
function acrossRule(side: 'strong' | 'weak'): Rule {
  const up = side === 'strong';
  const rule: Rule = {
    id: up ? 'strong.across' : 'weak.equal',
    section: up ? '18.1 (outperforms comparable investment across most scenarios)' : '18.2 (consistently inferior to alternatives at equal investment)',
    side,
    title: up ? 'Above comparable investment in most scenarios' : 'Below alternatives at equal investment in most scenarios',
    looks: 'Equal-investment tables: each row\'s relative columns (`columns.relative`, or unit x), one per scenario, against the median of comparable builds (1, or 100%).',
    fires: `When at least ${'`acrossShare`'} of at least ${'`acrossMin`'} comparisons are clearly ${up ? 'above' : 'below'} (the benchmark's verdict, or the interval clear of 1); serious from ${'`acrossSerious`'} with none clearly the other way.`,
    blind: 'Scenarios the benchmark did not run; whether the comparables really cost the same (the benchmark decides).',
    needs: INVEST,
    run(ctx) {
      const ps = tables(ctx, INVEST);
      const rows: { p: Place; row: BenchRow; cells: { col: BenchColumn; c: BenchCell }[] }[] = [];
      let checks = 0;
      for (const p of ps) {
        const cols = p.t.columns.filter((col) => isCol(col, ctx.t.columns.relative) || (col.unit === 'x' && !isCol(col, ctx.t.columns.efficiency)));
        if (!cols.length) continue;
        for (const row of p.t.rows) {
          const cells = cols.map((col) => ({ col, c: full(row.cells[col.key]) })).filter((x) => num(x.c) !== null);
          if (cells.length >= ctx.t.acrossMin) { rows.push({ p, row, cells }); checks += cells.length; }
        }
      }
      const level = levelFor(ctx, checks);
      const found: Finding[] = [];
      for (const { p, row, cells } of rows) {
        let pro = 0, contra = 0;
        const js: Judged[] = [];
        const hits: { col: BenchColumn; c: BenchCell; j: Judged | null }[] = [];
        for (const { col, c } of cells) {
          if (isNoise(c)) continue;
          const j = relJudge(ctx, level, col, c);
          if (!j) continue;
          const above = c.verdict === 'clearly-higher' || (!c.verdict && j.basis !== 'no-spread' && j.low > 1);
          const below = c.verdict === 'clearly-lower' || (!c.verdict && j.basis !== 'no-spread' && j.high < 1);
          // the strict level: a benchmark verdict made at 0.95 must also clear 1 at the stricter level when given
          const strictOk = level === ctx.t.level || j.basis !== 'interval' || (up ? j.low > 1 : j.high < 1);
          if ((up ? above : below) && strictOk) { pro++; js.push(j); hits.push({ col, c, j }); }
          if (up ? below : above) contra++;
        }
        const share = pro / cells.length;
        if (share < ctx.t.acrossShare) continue;
        const severity: Severity = share >= ctx.t.acrossSerious && contra === 0 ? 'serious' : 'look';
        const word = up ? 'above' : 'below';
        found.push(makeFinding({
          rule, ctx, result: p.r, table: p.t, row,
          magnitude: share + (contra ? 0 : 1),
          title: `${row.label} ${word} comparable builds in ${pro} of ${cells.length} scenarios`,
          seen: `${row.label} measured clearly ${word} the median of comparable builds in ${pro} of ${cells.length} scenarios of ${where(p)} (${hits.map((h) => `${h.col.label} ${pct(h.j!.value)}`).join(', ')}).`,
          subject: row.key, scenario: p.t.title, baseline: 'the median of comparable-investment builds in each scenario',
          figures: hits.map((h) => fig(h.col.label, h.c, h.col, h.j)),
          severity, severityReason: severity === 'serious' ? `Clearly ${word} in ${pct(share)} of the scenarios and clearly the other way in none.` : `Clearly ${word} in ${pct(share)} of the scenarios${contra ? `, the other way in ${contra}` : ''}.`,
          confidence: js.length ? confidenceOf(js) : { basis: 'verdict', level: null, n: null, text: 'The benchmark\'s own verdicts.' }, cells: hits.map((h) => h.c),
        }));
      }
      return out(ps, checks, checks ? level : null, found, `rows with ${'at least acrossMin'} relative columns`);
    },
  };
  return rule;
}
const across = acrossRule('strong');
const equal = acrossRule('weak');

const synergy: Rule = {
  id: 'strong.synergy', section: '18.1 (uncontrolled multiplicative synergy)', side: 'strong',
  title: 'Synergy beyond the parts, or growing with scale',
  looks: 'Synergy tables (support.synergy: `interaction` with its verdict, `relative` = the interaction over the larger single part, the direction from `base`); a share column (`columns.interactionShare`) elsewhere; copies curves (support.limits: `accel` columns, a later copy gaining more than the one before); interaction curves (view curve).',
  fires: 'When the interaction is clearly on the good side (STATS synergy where higher is better, interference where lower is better) and at least `synergyShare` times the larger part; serious at twice that. Copies: a later copy clearly gaining more than the one before (look; serious when every later copy does). Curves: rising clearly at every step to `synergyGrowth` times the first value (serious).',
  blind: 'Pairs the benchmark did not run; a wanted synergy below the threshold (synergy is wanted, section 3.3); more copies also bring more plain firepower.',
  needs: ['support.synergy', 'support.limits'],
  run(ctx) {
    const ps = tables(ctx, ['support.synergy', 'support.limits']);
    let checked = 0;
    // 1. pairs: interaction against the larger part
    const pairs: { p: Place; row: BenchRow; ic: BenchColumn; rc: BenchColumn; hib: boolean }[] = [];
    const shares: { p: Place; row: BenchRow; col: BenchColumn; c: BenchCell }[] = [];
    for (const p of ps) {
      const ic = p.t.columns.find((c) => c.key === 'interaction');
      const rc = p.t.columns.find((c) => c.key === 'relative');
      const base = p.t.columns.find((c) => c.key === 'base');
      if (ic && rc && base) { for (const row of p.t.rows) if (num(row.cells[rc.key]) !== null) pairs.push({ p, row, ic, rc, hib: base.higherIsBetter !== false }); continue; }
      for (const col of p.t.columns) if (isCol(col, ctx.t.columns.interactionShare)) {
        for (const row of p.t.rows) { const c = full(row.cells[col.key]); if (num(c) !== null) shares.push({ p, row, col, c }); }
      }
    }
    // 2. copies: accel columns
    const copies: { p: Place; row: BenchRow; cols: BenchColumn[]; hib: boolean }[] = [];
    for (const p of ps) {
      const cols = p.t.columns.filter((c) => /^accel\d+$/.test(c.key));
      if (!cols.length) continue;
      for (const row of p.t.rows) {
        const metric = row.key.slice(row.key.lastIndexOf('/') + 1);
        const hib = !LOWER_IS_BETTER.has(metric);
        copies.push({ p, row, cols, hib });
      }
    }
    checked = pairs.length + shares.length + copies.reduce((s, x) => s + x.cols.length, 0);
    const level = levelFor(ctx, checked);
    const found: Finding[] = [];
    for (const { p, row, ic, rc, hib } of pairs) {
      const c = full(row.cells[ic.key]);
      const good = hib ? c.verdict === 'synergy' : c.verdict === 'interference';
      if (!good) continue;
      const j = judge(c, judging(ctx, level, ic));
      if (!j || (hib ? j.low <= 0 : j.high >= 0)) continue;
      const rel = num(row.cells[rc.key])! * (hib ? 1 : -1);
      if (rel < ctx.t.synergyShare) continue;
      const serious = rel >= 2 * ctx.t.synergyShare;
      found.push(makeFinding({
        rule: synergy, ctx, result: p.r, table: p.t, row, column: rc,
        title: `${row.label}: together ${show(rel)} times the larger part on top`,
        seen: `${row.label} measured an interaction of ${ic.unit === '%' ? `${show(j.value * 100)} points` : show(j.value, ic.unit)} of ${ic.label === 'interaction' ? p.t.title.replace(/^Interaction value on /i, '') : ic.label} in ${where(p)}, ${show(rel)} times the larger of the two single gains, against ${show(ctx.t.synergyShare)} times (a framework threshold).`,
        subject: row.key, scenario: `${p.t.title}`, baseline: 'each addition alone on the same baseline and seeds (section 11.5)',
        figures: [fig(ic.label, c, ic, j), fig(rc.label, full(row.cells[rc.key]), rc, null), hypoFig('threshold', ctx.t.synergyShare)],
        severity: serious ? 'serious' : 'look', severityReason: serious ? 'Twice the threshold or more, the interaction clearly on the good side.' : 'Above the threshold, the interaction clearly on the good side.',
        confidence: confidenceOf([j]), cells: [c],
      }));
    }
    for (const { p, row, col, c } of shares) {
      if (c.verdict && c.verdict !== 'synergy' && c.verdict !== 'clearly-higher') continue;
      const j = judge(c, judging(ctx, level, col));
      if (!j || j.low < ctx.t.synergyShare) continue;
      const serious = j.low >= 2 * ctx.t.synergyShare;
      found.push(makeFinding({
        rule: synergy, ctx, result: p.r, table: p.t, row, column: col,
        title: `${row.label}: the pair adds ${pct(j.value)} of its separate gains on top`,
        seen: `${row.label} measured an interaction of ${pct(j.value)} of the separate gains in ${where(p)}, against ${pct(ctx.t.synergyShare)} (a framework threshold).`,
        subject: row.key, scenario: `${p.t.title}, ${col.label}`, baseline: 'each addition alone (section 11.5)',
        figures: [fig(col.label, c, col, j), hypoFig('threshold', ctx.t.synergyShare)],
        severity: serious ? 'serious' : 'look', severityReason: serious ? 'Clearly twice the threshold or more.' : 'Clearly above the threshold.',
        confidence: confidenceOf([j]), cells: [c],
      }));
    }
    for (const { p, row, cols, hib } of copies) {
      const hits = cols.map((col) => ({ col, c: full(row.cells[col.key]) })).filter((x) => {
        if (x.c.verdict !== (hib ? 'clearly-higher' : 'clearly-lower')) return false;
        const j = judge(x.c, judging(ctx, level, x.col));
        return !!j && (j.basis !== 'interval' || (hib ? j.low > 0 : j.high < 0));
      });
      if (!hits.length) continue;
      const all = hits.length === cols.length;
      const fig0 = full(row.cells.figure).value;
      found.push(makeFinding({
        rule: synergy, ctx, result: p.r, table: p.t, row, keyExtra: 'copies',
        title: `${row.label}: a later copy gains more than the one before (${typeof fig0 === 'string' ? fig0 : 'its figure'})`,
        seen: `${row.label} measured ${hits.map((h) => { const m = /copy (\d+) minus copy (\d+)/.exec(h.col.label); return m ? `copy ${m[1]} gaining ${show(Math.abs(num(h.c)!))} more than copy ${m[2]}` : `${h.col.label} ${show(num(h.c))}`; }).join(', ')} on ${typeof fig0 === 'string' ? fig0 : 'its figure'}${hib ? '' : ' (lower is better)'} in ${where(p)}.`,
        subject: row.key, scenario: p.t.title, baseline: 'the gain of the copy before (same seeds)',
        figures: hits.map((h) => fig(h.col.label, h.c, h.col, judge(h.c, judging(ctx, level, h.col)))),
        severity: all ? 'serious' : 'look', severityReason: all ? 'Every later copy gained clearly more than the one before: no sign of a limit within the copies run.' : 'A later copy gained clearly more than the one before.',
        confidence: confidenceOf(hits.map((h) => judge(h.c, judging(ctx, level, h.col)))), cells: hits.map((h) => h.c),
      }));
    }
    // 3. growth along a scale: curve tables, rows in order, interaction columns
    for (const p of ps.filter((x) => x.t.view === 'curve')) {
      const rows = [...p.t.rows].sort((a, b) => (waveOf(a) ?? 0) - (waveOf(b) ?? 0));
      if (rows.length < 3) continue;
      for (const col of p.t.columns.filter((x) => isCol(x, ctx.t.columns.interaction) || isCol(x, ctx.t.columns.interactionShare))) {
        const vs = rows.map((row) => ({ row, c: full(row.cells[col.key]) })).filter((x) => num(x.c) !== null);
        if (vs.length < 3) continue;
        checked++;
        const js = vs.map((x) => judge(x.c, judging(ctx, level, col)));
        if (js.some((j) => !j)) continue;
        const rising = js.every((j, i) => i === 0 || j!.low > js[i - 1]!.high);
        const q = ratio(js[js.length - 1]!.value, js[0]!.value);
        if (!rising || !q.ok || q.value < ctx.t.synergyGrowth) continue;
        found.push(makeFinding({
          rule: synergy, ctx, result: p.r, table: p.t, column: col, keyExtra: 'growth',
          title: `${col.label} grows at every step of ${p.t.title}`,
          seen: `${col.label} measured ${js.map((j) => show(j!.value)).join(', ')} over ${vs.map((x) => x.row.label).join(', ')} in ${where(p)}: ${show(q.value)} times its first value, rising clearly at every step.`,
          subject: col.label, scenario: p.t.title, baseline: `its own first value (${vs[0].row.label})`,
          figures: vs.map((x, i) => fig(x.row.label, x.c, col, js[i])),
          severity: 'serious', severityReason: `Rising clearly at every step and ${show(q.value)} times its first value: no sign of a limit.`,
          confidence: confidenceOf(js), cells: vs.map((x) => x.c),
        }));
      }
    }
    return out(ps, checked, checked ? level : null, found, 'an interaction, a share or a copies column');
  },
};

/** Figures where lower is better (SUPPORT's metric ids: escaped, gate lost, time, walked); a row key ending in one
 *  of these reads its curve the other way round. */
const LOWER_IS_BETTER = new Set(['escaped', 'gate', 'time', 'walked']);

/** A rule over one share column, anywhere: fires above (or below) a threshold. */
function shareRule(o: {
  id: string; section: string; side: 'strong' | 'weak'; title: string; looks: string; fires: string; blind: string; needs: string[];
  cols: (ctx: RuleContext) => string[]; above: boolean; limit: (ctx: RuleContext) => number; serious: (ctx: RuleContext, j: Judged) => boolean;
  words: (row: BenchRow, col: BenchColumn, j: Judged, p: Place, limit: number) => { title: string; seen: string; baseline: string };
}): Rule {
  const rule: Rule = {
    id: o.id, section: o.section, side: o.side, title: o.title, looks: o.looks, fires: o.fires, blind: o.blind, needs: o.needs,
    run(ctx) {
      const ps = tables(ctx, o.needs);
      const items: { p: Place; row: BenchRow; col: BenchColumn; c: BenchCell }[] = [];
      for (const p of ps) for (const col of p.t.columns) if (isCol(col, o.cols(ctx))) {
        for (const row of p.t.rows) { const c = full(row.cells[col.key]); if (num(c) !== null) items.push({ p, row, col, c }); }
      }
      const level = levelFor(ctx, items.length);
      const lim = o.limit(ctx);
      const found: Finding[] = [];
      for (const { p, row, col, c } of items) {
        const j = judge(c, judging(ctx, level, col));
        if (!j || (o.above ? j.low < lim : j.high >= lim)) continue;
        const w = o.words(row, col, j, p, lim);
        const serious = o.serious(ctx, j);
        found.push(makeFinding({
          rule, ctx, result: p.r, table: p.t, row, column: col, title: w.title, seen: w.seen,
          subject: row.key, scenario: `${p.t.title}, ${col.label}`, baseline: w.baseline,
          figures: [fig(col.label, c, col, j), { label: 'threshold', value: lim, provenance: 'hypothesis' }],
          severity: serious ? 'serious' : 'look', severityReason: serious ? `Clearly ${o.above ? 'above' : 'below'} the threshold, by far.` : `Clearly ${o.above ? 'above' : 'below'} the threshold.`,
          confidence: confidenceOf([j]), cells: [c],
        }));
      }
      return out(ps, items.length, items.length ? level : null, found, `a column ${o.cols(ctx).slice(0, 3).join(', ')} ...`);
    },
  };
  return rule;
}

const immobileShare = shareRule({
  id: 'strong.immobile', section: '18.1 (permanent enemy immobilisation) and 14.3', side: 'strong',
  title: 'Enemies that hardly progress',
  looks: 'Any table with the share of an enemy\'s time held in place (`columns.controlShare`).',
  fires: 'When the bottom of the interval is at `immobileShare` or more; serious at 99%.',
  blind: 'Slowing that is not holding; enemies held by several towers at once unless the benchmark measured the formation.',
  needs: ['matrix.', 'support.', 'progress.', 'invest.'],
  cols: (ctx) => ctx.t.columns.controlShare, above: true, limit: (ctx) => ctx.t.immobileShare, serious: (_c, j) => j.low >= 0.99,
  words: (row, col, j, p, lim) => ({ title: `${row.label}: enemies held ${pct(j.value)} of their time`, seen: `${row.label} measured enemies held in place ${pct(j.value)} of their time (${col.label}) in ${where(p)}, against ${pct(lim)}.`, baseline: 'section 14.3: enemies must always keep the ability to progress' }),
});

/** strong.immobile: the share held (above), and enemies stuck at the end of a run (`columns.stuck`, a count). */
const immobile: Rule = {
  ...immobileShare,
  looks: `${immobileShare.looks} Also enemies stuck at the end of a run (\`columns.stuck\`, a count over the runs).`,
  fires: `${immobileShare.fires} A count of stuck enemies above zero is look.`,
  run(ctx) {
    const o = immobileShare.run(ctx);
    const ps = tables(ctx, immobileShare.needs);
    for (const p of ps) for (const col of p.t.columns) if (isCol(col, ctx.t.columns.stuck)) {
      for (const row of p.t.rows) {
        const c = full(row.cells[col.key]);
        const v = num(c);
        if (v === null) continue;
        o.checked++;
        if (v <= 0) continue;
        o.findings.push(makeFinding({
          rule: immobile, ctx, result: p.r, table: p.t, row, column: col,
          title: `${row.label}: ${show(v)} enemies stuck at the end`,
          seen: `${row.label} measured ${show(v)} enemies stuck at the end of the runs (${col.label}, over ${c.n ?? 'its'} runs) in ${where(p)}, against none.`,
          subject: row.key, scenario: `${p.t.title}, ${col.label}`, baseline: 'section 14.3: enemies must always keep the ability to progress',
          figures: [fig(col.label, c, col, null)],
          severity: 'look', severityReason: 'Enemies made no progress for a long time and were still on the lane when the run ended.',
          confidence: { basis: 'exact', level: null, n: c.n ?? null, text: `A count over ${c.n ?? 'the'} runs: it happened, whatever the noise.` }, cells: [c],
        }));
      }
    }
    if (o.checked && o.note) delete o.note;
    if (!o.inputs.length) o.inputs = inputsOf(ps);
    return o;
  },
};

const persistent: Rule = {
  id: 'strong.persistent', section: '18.1 (excessive persistent damage)', side: 'strong',
  title: 'Lasting damage carrying a strong build',
  looks: 'Tables with the share of a build\'s damage from damage over time and zones (`columns.lastingShare`) and, in the same row, its relative effectiveness.',
  fires: 'When the share is clearly at least `lastingShare` and the build is clearly a strong counter (130%); serious at `lastingAlone` and above the concern line. Without a relative column, a share clearly above `lastingAlone` is a note.',
  blind: 'Whether the lasting damage would have been dealt anyway by direct hits; zones stacked by several towers.',
  needs: ['matrix.', 'invest.', 'support.'],
  run(ctx) {
    const ps = tables(ctx, ['matrix.', 'invest.', 'support.']);
    const items: { p: Place; row: BenchRow; col: BenchColumn; c: BenchCell; rel: BenchColumn | undefined }[] = [];
    for (const p of ps) {
      const col = findCol(p.t, ctx.t.columns.lastingShare);
      if (!col) continue;
      const rel = findCol(p.t, ctx.t.columns.relative);
      for (const row of p.t.rows) { const c = full(row.cells[col.key]); if (num(c) !== null) items.push({ p, row, col, c, rel }); }
    }
    const level = levelFor(ctx, items.length);
    const found: Finding[] = [];
    for (const { p, row, col, c, rel } of items) {
      const j = judge(c, judging(ctx, level, col));
      if (!j) continue;
      const rc = rel ? full(row.cells[rel.key]) : null;
      const rj = rel && rc ? relJudge(ctx, level, rel, rc) : null;
      let severity: Severity;
      if (rj) {
        if (j.low < ctx.t.lastingShare || rj.low < ctx.t.bands.strong) continue;
        severity = j.low >= ctx.t.lastingAlone && rj.low >= ctx.t.bands.concern ? 'serious' : 'look';
      } else {
        if (j.low < ctx.t.lastingAlone) continue;
        severity = 'note';
      }
      found.push(makeFinding({
        rule: persistent, ctx, result: p.r, table: p.t, row, column: col,
        title: `${row.label}: ${pct(j.value)} of its damage is lasting damage`,
        seen: `${row.label} measured ${pct(j.value)} of its damage from damage over time and zones${rj ? ` at ${pct(rj.value)} of the median of comparable builds` : ''} in ${where(p)}, against ${pct(rj ? ctx.t.lastingShare : ctx.t.lastingAlone)}.`,
        subject: row.key, scenario: p.t.title, baseline: rj ? 'the median of comparable builds; a framework share' : 'a framework share',
        figures: [fig(col.label, c, col, j), ...(rj && rel && rc ? [fig(rel.label, rc, rel, rj)] : [])],
        severity, severityReason: severity === 'note' ? 'A large share, but no strength figure beside it: lasting damage alone is not excess.' : severity === 'serious' ? 'Almost all lasting damage, and above the concern line.' : 'Mostly lasting damage, on a clearly strong build.',
        confidence: confidenceOf([j, rj]), cells: rc ? [c, rc] : [c],
      }));
    }
    return out(ps, items.length, items.length ? level : null, found, 'a lasting-damage share column');
  },
};

const cheap: Rule = {
  id: 'strong.cheap', section: '18.1 (disproportionate power from inexpensive skill nodes)', side: 'strong',
  title: 'A cheap step with outsized gain',
  looks: 'Marginal tables: each step\'s gain per cost (`columns.efficiency`) and cost (`columns.cost`), within its group (one tower).',
  fires: 'When a step costs no more than the group\'s median step and its gain per cost is clearly `cheapRatio` times the group\'s median (serious at `cheapSerious`). No ratio when the median is zero or negative, or when half the group\'s steps or more are not clearly above zero (an insignificant reference).',
  blind: 'Groups of fewer than three steps; gains the benchmark did not measure (a step that only matters with another).',
  needs: ['invest.marginal'],
  run(ctx) {
    const ps = tables(ctx, ['invest.marginal']);
    let checks = 0;
    const groups: { p: Place; eff: BenchColumn; cost: BenchColumn | undefined; rows: BenchRow[] }[] = [];
    for (const p of ps) {
      const eff = findCol(p.t, ctx.t.columns.efficiency);
      if (!eff) continue;
      const cost = findCol(p.t, ctx.t.columns.cost);
      const by = new Map<string, BenchRow[]>();
      for (const row of p.t.rows) if (num(row.cells[eff.key]) !== null) by.set(row.group ?? '', [...(by.get(row.group ?? '') ?? []), row]);
      for (const rows of by.values()) if (rows.length >= 3) { groups.push({ p, eff, cost, rows }); checks += rows.length; }
    }
    const level = levelFor(ctx, checks);
    const found: Finding[] = [];
    for (const { p, eff, cost, rows } of groups) {
      const m = median(rows.map((r) => num(r.cells[eff.key])!));
      const mc = cost ? median(rows.map((r) => num(r.cells[cost.key])).filter((x): x is number => x !== null)) : null;
      if (m === null) continue;
      // the median step must itself be clearly above zero: when most steps of a group add nothing, its median is an
      // insignificant reference and every working step looks hundreds of times better (no ratio, section 13)
      const clearlyPositive = rows.filter((r) => { const j = judge(r.cells[eff.key], judging(ctx, level, eff)); return !!j && j.basis !== 'no-spread' && j.low > 0; }).length;
      if (clearlyPositive * 2 <= rows.length) continue;
      for (const row of rows) {
        const c = full(row.cells[eff.key]);
        const j = judge(c, judging(ctx, level, eff));
        if (!j) continue;
        const q = ratio(j.low, m);
        if (!q.ok || q.value < ctx.t.cheapRatio) continue;
        const rc = cost ? num(row.cells[cost.key]) : null;
        if (mc !== null && rc !== null && rc > mc) continue;
        const v = ratio(j.value, m);
        const serious = q.value >= ctx.t.cheapSerious;
        found.push(makeFinding({
          rule: cheap, ctx, result: p.r, table: p.t, row, column: eff,
          magnitude: q.value,
          title: `${row.label}: ${show(v.ok ? v.value : null)} times the median gain per cost`,
          seen: `${row.label} measured a gain per cost of ${show(j.value)} against a median of ${show(m)} for the steps of ${row.group ?? 'its table'} in ${where(p)}${rc !== null ? `, at a cost of ${show(rc)} (median ${show(mc)})` : ''}.`,
          subject: row.key, scenario: p.t.title, baseline: `the median step of ${row.group ?? 'the table'}`,
          figures: [fig(eff.label, c, eff, j), { label: 'median of the group', value: m, provenance: 'derived' }, ...(rc !== null && cost ? [fig(cost.label, full(row.cells[cost.key]), cost, null)] : [])],
          severity: serious ? 'serious' : 'look', severityReason: `The bottom of its interval is ${show(q.value)} times the median step${serious ? `, beyond ${ctx.t.cheapSerious} times` : ''}.`,
          confidence: confidenceOf([j]), cells: [c],
        }));
      }
    }
    return out(ps, checks, checks ? level : null, found, 'an efficiency column with groups of three steps');
  },
};

/** Rows of a table in wave order, per group. */
function waveGroups(t: BenchTable): BenchRow[][] {
  const rows = t.rows.filter((r) => waveOf(r) !== null);
  // a group is a defence only when the same wave comes back in several rows; otherwise (PROGRESS's chapters) the
  // rows are one curve
  const repeated = new Set(rows.map((r) => waveOf(r))).size < rows.length;
  const by = new Map<string, BenchRow[]>();
  for (const row of rows) { const g = repeated ? row.group ?? '' : ''; by.set(g, [...(by.get(g) ?? []), row]); }
  return [...by.values()].map((rs) => rs.sort((a, b) => waveOf(a)! - waveOf(b)!));
}

/** A difficulty column (higher is harder), or an easier one read as 1 minus it. */
function hardness(ctx: RuleContext, t: BenchTable): { col: BenchColumn; flip: boolean } | null {
  const explicit = t.columns.find((c) => c.key === 'difficulty');
  if (explicit) return { col: explicit, flip: false };
  const e = findCol(t, ctx.t.columns.easier);
  if (e) return { col: e, flip: true };
  const h = findCol(t, ctx.t.columns.harder);
  return h ? { col: h, flip: false } : null;
}
/** A difficulty figure as a share from 0 to 1: '%' columns over 100, 'gate' columns over the game's full gate. */
const hardScale = (col: BenchColumn): number => (col.unit === '%' ? 0.01 : col.unit === 'gate' ? 1 / ECONOMY.gate : 1);
function hardJudge(ctx: RuleContext, level: number, d: { col: BenchColumn; flip: boolean }, row: BenchRow): Judged | null {
  const j = judge(row.cells[d.col.key], { ...judging(ctx, level, d.col), scale: hardScale(d.col) });
  if (!j || !d.flip) return j;
  return { ...j, value: 1 - j.value, low: 1 - j.high, high: 1 - j.low };
}

/** A difficulty figure: the cell as the benchmark gave it, and the difficulty from 0 to 1 it was judged by. */
function hardFig(label: string, row: BenchRow, d: { col: BenchColumn; flip: boolean }, j: Judged): FindingFigure {
  const c = full(row.cells[d.col.key]);
  const r = (x: number) => Math.round(x * 1e4) / 1e4;
  return { label: `${label}: difficulty from 0 to 1 (${d.flip ? `1 minus ${d.col.label}` : d.col.label})`, value: r(j.value), ...(j.basis === 'interval' ? { low: r(j.low), high: r(j.high) } : {}),
    provenance: 'derived', ...(typeof c.n === 'number' ? { n: c.n } : {}) };
}

const gold: Rule = {
  id: 'strong.gold', section: '18.1 (excessive resource rewards) and 16.3', side: 'strong',
  title: 'Gold piling up',
  looks: 'Economy tables in wave order: the unspent share (`columns.bankShare`), gold banked over gold earned (`columns.bank`, `columns.earned`, both counted to that wave), or gold in hand over the next tower\'s price per policy (`<policy>.hand`, `<policy>.price`); rows per policy: the share unspent at the end.',
  fires: 'When the share is at least `goldBankShare`, or the gold in hand at least `goldHandPrices` times the next price, for `goldRun` waves in a row (serious for twice as long); at the end of the games, a share of at least `goldBankShare` is look.',
  blind: 'Rewards that are high but spent at once. The economy-focused policy saves on purpose: its findings are notes.',
  needs: ['progress.economy', 'progress.game'],
  run(ctx) {
    const ps = tables(ctx, ['progress.economy', 'progress.game']);
    let checks = 0;
    const found: Finding[] = [];
    for (const p of ps) {
      const share = findCol(p.t, ctx.t.columns.bankShare);
      const bank = findCol(p.t, ctx.t.columns.bank), earned = findCol(p.t, ctx.t.columns.earned);
      if (!share && !(bank && earned)) continue;
      for (const rows of waveGroups(p.t)) {
        const vals = rows.map((row) => {
          if (share) { const j = judge(row.cells[share.key], judging(ctx, ctx.t.level, share)); return j ? { row, v: j.low, j, c: full(row.cells[share.key]) } : null; }
          const b = num(row.cells[bank!.key]), e = num(row.cells[earned!.key]);
          if (b === null || e === null) return null;
          const q = ratio(b, e);
          const j = judge(row.cells[bank!.key], judging(ctx, ctx.t.level, bank));
          return q.ok && j ? { row, v: q.value, j, c: full(row.cells[bank!.key]) } : null;
        });
        checks += vals.filter(Boolean).length;
        let best: typeof vals = [], cur: typeof vals = [];
        for (const x of vals) {
          if (x && x.v >= ctx.t.goldBankShare) { cur = [...cur, x]; if (cur.length > best.length) best = cur; } else cur = [];
        }
        if (best.length < ctx.t.goldRun) continue;
        const run = best as NonNullable<(typeof vals)[number]>[];
        const first = run[0].row, last = run[run.length - 1].row;
        const subject = first.group ?? p.t.title;
        found.push(makeFinding({
          rule: gold, ctx, result: p.r, table: p.t, keyExtra: subject,
          title: `Gold unspent for ${run.length} waves (${subject})`,
          seen: `${subject} measured ${run.map((x) => pct(x.v)).join(', ')} of the gold earned unspent from ${first.label} to ${last.label} in ${where(p)}, against ${pct(ctx.t.goldBankShare)}.`,
          subject, scenario: p.t.title, baseline: 'the gold earned to the same wave',
          figures: run.map((x) => ({ label: x.row.label, value: x.v, provenance: 'derived' as const, n: x.c.n })),
          severity: run.length >= 2 * ctx.t.goldRun ? 'serious' : 'look', severityReason: `${run.length} waves in a row at or above the share.`,
          confidence: confidenceOf(run.map((x) => x.j)), cells: run.map((x) => x.c),
        }));
      }
    }
    // gold in hand against the price of the next tower, per series (`<policy>.hand`, `<policy>.price`), waves in rows
    for (const p of ps) {
      const series = new Map<string, { hand?: BenchColumn; price?: BenchColumn }>();
      for (const col of p.t.columns) {
        const dot = col.key.lastIndexOf('.');
        const name = dot < 0 ? '' : col.key.slice(0, dot), what = dot < 0 ? col.key : col.key.slice(dot + 1);
        const e = series.get(name) ?? {};
        if (ctx.t.columns.hand.some((a) => a.toLowerCase() === what.toLowerCase())) e.hand = col;
        if (ctx.t.columns.price.some((a) => a.toLowerCase() === what.toLowerCase())) e.price = col;
        series.set(name, e);
      }
      for (const [name, { hand, price }] of series) {
        if (!hand || !price) continue;
        const rows = p.t.rows.filter((r) => waveOf(r) !== null).sort((a, b) => waveOf(a)! - waveOf(b)!);
        let best: { row: BenchRow; k: number; c: BenchCell }[] = [], cur: typeof best = [];
        for (const row of rows) {
          const h = num(row.cells[hand.key]), pr = num(row.cells[price.key]);
          if (h === null || pr === null) { cur = []; continue; }
          checks++;
          const q = ratio(h, pr);
          if (q.ok && q.value >= ctx.t.goldHandPrices) { cur = [...cur, { row, k: q.value, c: full(row.cells[hand.key]) }]; if (cur.length > best.length) best = cur; } else cur = [];
        }
        if (best.length < ctx.t.goldRun) continue;
        const who = name || p.t.title;
        const saver = /econom/i.test(name);
        found.push(makeFinding({
          rule: gold, ctx, result: p.r, table: p.t, column: hand, keyExtra: `hand:${name}`, magnitude: best.length,
          title: `${who}: gold for ${show(Math.min(...best.map((x) => x.k)))} towers or more in hand for ${best.length} waves`,
          seen: `${who} measured gold in hand worth ${best.map((x) => show(x.k)).join(', ')} times the next tower's price from ${best[0].row.label} to ${best[best.length - 1].row.label} in ${where(p)}, against ${show(ctx.t.goldHandPrices)} times.`,
          subject: who, scenario: p.t.title, baseline: 'the price of the next tower at the same wave',
          figures: best.map((x) => ({ label: `${x.row.label}, in hand over the next price`, value: Math.round(x.k * 1e4) / 1e4, provenance: 'derived' as const, ...(typeof x.c.n === 'number' ? { n: x.c.n } : {}) })),
          severity: saver ? 'note' : best.length >= 2 * ctx.t.goldRun ? 'serious' : 'look',
          severityReason: saver ? `${best.length} waves in a row, by a policy that saves on purpose (section 17, economy-focused): a note.` : `${best.length} waves in a row at or above the threshold.`,
          confidence: confidenceOf(best.map((x) => judge(x.c, judging(ctx, ctx.t.level, hand)))), cells: best.map((x) => x.c),
        }));
      }
    }
    // rows that are not waves (a policy's whole game): the share unspent at the end
    for (const p of ps) {
      const shareCol = findCol(p.t, ctx.t.columns.bankShare);
      const bank = findCol(p.t, ctx.t.columns.bank), earned = findCol(p.t, ctx.t.columns.earned);
      if (!shareCol && !(bank && earned)) continue;
      for (const row of p.t.rows) {
        if (waveOf(row) !== null) continue;
        let q: ReturnType<typeof ratio>, b: number | null = null, e: number | null = null;
        if (shareCol) {
          const v = num(row.cells[shareCol.key]);
          if (v === null) continue;
          q = { ok: true, value: v * (shareCol.unit === '%' ? 0.01 : 1), numerator: v, reference: 1 };
        } else {
          b = num(row.cells[bank!.key]); e = num(row.cells[earned!.key]);
          if (b === null || e === null) continue;
          q = ratio(b, e);
        }
        checks++;
        if (!q.ok || q.value < ctx.t.goldBankShare) continue;
        const sc = shareCol ?? bank!;
        const saverRow = /econom/i.test(row.key);
        const c = full(row.cells[sc.key]);
        const j = judge(c, judging(ctx, ctx.t.level, sc));
        found.push(makeFinding({
          rule: gold, ctx, result: p.r, table: p.t, row,
          title: `${row.label}: ${pct(q.value)} of the gold earned unspent at the end`,
          seen: `${row.label} measured ${b !== null ? `${show(b)} gold unspent of ${show(e)} earned (${pct(q.value)})` : `${pct(q.value)} of the gold earned unspent`} at the end of its games in ${where(p)}, against ${pct(ctx.t.goldBankShare)}.`,
          subject: row.key, scenario: p.t.title, baseline: 'the gold earned in the same games',
          figures: [fig(sc.label, c, sc, j), { label: 'share unspent', value: Math.round(q.value * 1e4) / 1e4, provenance: 'derived' }],
          severity: saverRow ? 'note' : 'look', severityReason: saverRow ? 'At or above the share, by a policy that saves on purpose (section 17, economy-focused): a note.' : 'At or above the share at the end of the games.',
          confidence: confidenceOf([j]), cells: [c],
        }));
      }
    }
    return out(ps, checks, checks ? ctx.t.level : null, found, 'gold columns');
  },
};

const boss: Rule = {
  id: 'strong.boss', section: '18.1 (trivialises boss encounters)', side: 'strong',
  title: 'A boss wave no harder than ordinary waves',
  looks: 'Wave tables: a difficulty column (`columns.harder`, or `columns.easier` read as 1 minus it), boss rows (boss in key, label or group) against the `bossWindow` ordinary waves before them, per defence (group).',
  fires: 'When the top of the boss wave\'s interval is at or below the median of those ordinary waves, and that median is above zero (a defence that clears everything says nothing).',
  blind: 'The boss alone (only its wave is measured); defences the benchmark did not try.',
  needs: ['progress.waves'],
  run(ctx) {
    const ps = tables(ctx, ['progress.waves']);
    let checks = 0;
    const found: Finding[] = [];
    for (const p of ps) {
      const d = hardness(ctx, p.t);
      if (!d) continue;
      for (const rows of waveGroups(p.t)) {
        rows.forEach((row, i) => {
          if (!isBoss(row)) return;
          const before = rows.slice(0, i).filter((r) => !isBoss(r)).slice(-ctx.t.bossWindow).map((r) => hardJudge(ctx, ctx.t.level, d, r)).filter((j): j is Judged => !!j);
          const j = hardJudge(ctx, ctx.t.level, d, row);
          if (!j || before.length < 3) return;
          checks++;
          const m = median(before.map((x) => x.value));
          if (m === null || m <= 0 || j.high > m) return;
          found.push(makeFinding({
            rule: boss, ctx, result: p.r, table: p.t, row,
            title: `${row.label} no harder than the waves before it`,
            seen: `${row.label} measured a difficulty of ${show(j.value)} (from 0 to 1: ${d.flip ? `1 minus ${d.col.label}` : d.col.label}) against a median of ${show(m)} for the ${before.length} ordinary waves before it in ${where(p)}${row.group ? ` with ${row.group}` : ''}.`,
            subject: row.key, scenario: `${p.t.title}${row.group ? `, ${row.group}` : ''}`, baseline: `the median of the ${before.length} ordinary waves before it`,
            figures: [hardFig(row.label, row, d, j), { label: 'median of ordinary waves (difficulty from 0 to 1)', value: Math.round(m * 1e4) / 1e4, provenance: 'derived' }],
            severity: 'look', severityReason: 'The top of the boss wave\'s interval is at or below the ordinary waves\' median.',
            confidence: confidenceOf([j, ...before]), cells: [full(row.cells[d.col.key])],
          }));
        });
      }
    }
    return out(ps, checks, checks ? ctx.t.level : null, found, 'a difficulty column with boss rows');
  },
};

/* ---------------- 18.2 ---------------- */

const role: Rule = {
  id: 'weak.role', section: '18.2 (underperforms in its intended tactical role)', side: 'weak',
  title: 'Below its intended role',
  looks: 'Relative effectiveness in the build\'s intended scenario (`columns.intended`): forms, keystones, support; and element matrix cells against the enemies the element\'s own text names (target \'expected\', a hypothesis).',
  fires: 'When the top of the interval is below "generally effective" (90%, a hypothesis band); serious below "situational" (65%). A cell the benchmark marks as not meeting its target without a number is a note.',
  blind: 'Builds without an intended scenario; whether the intended scenario was chosen well (the benchmark decides).',
  needs: ['invest.', 'support.', 'matrix.element-enemy'],
  run(ctx) {
    const ps = tables(ctx, ['invest.', 'support.', 'matrix.element-enemy']);
    const items: { p: Place; row: BenchRow; col: BenchColumn; c: BenchCell }[] = [];
    for (const p of ps) for (const col of p.t.columns) {
      const intended = isCol(col, ctx.t.columns.intended);
      for (const row of p.t.rows) {
        const c = full(row.cells[col.key]);
        // MATRIX's element grades mark the enemies an element's own text names with the target 'expected'
        if (!intended && !(c.target === 'expected' && num(c) !== null)) continue;
        if (num(c) !== null || c.meets === false) items.push({ p, row, col, c });
      }
    }
    const level = levelFor(ctx, items.length);
    const found: Finding[] = [];
    for (const { p, row, col, c } of items) {
      const j = relJudge(ctx, level, col, c);
      if (j ? j.high >= ctx.t.bands.effective : c.meets !== false) continue;
      const severity: Severity = !j ? 'note' : j.high < ctx.t.bands.situational ? 'serious' : 'look';
      found.push(makeFinding({
        rule: role, ctx, result: p.r, table: p.t, row, column: col,
        title: `${row.label} below its role in its intended scenario`,
        seen: j ? `${row.label} measured ${pct(j.value)} of the median of comparable builds in its intended scenario (${col.label}) in ${where(p)}, against ${pct(ctx.t.bands.effective)} for "generally effective".`
          : `${row.label} did not meet its target in its intended scenario (${col.label}) in ${where(p)}.`,
        subject: row.key, scenario: `${p.t.title}, ${col.label}`, baseline: 'the median of comparable builds in the intended scenario',
        figures: [fig(col.label, c, col, j), hypoFig('generally effective from', ctx.t.bands.effective)],
        severity, severityReason: !j ? 'The benchmark says the target is not met, without a number.' : severity === 'serious' ? 'Clearly below "situational" in its own scenario.' : 'Clearly below "generally effective" in its own scenario.',
        confidence: j ? confidenceOf([j]) : { basis: 'verdict', level: null, n: c.n ?? null, text: 'The benchmark\'s own `meets`.' }, cells: [c],
      }));
    }
    return out(ps, items.length, items.length ? level : null, found, 'an intended-scenario column');
  },
};

const negligible: Rule = {
  id: 'weak.negligible', section: '18.2 (negligible benefits relative to their cost)', side: 'weak',
  title: 'A benefit too small for its cost',
  looks: 'What a step, a tower or an effect adds as a share of the result without it (`columns.gainShare`), or in points of threat eliminated (`columns.gainPoints`, support.counterfactual d_threat; skipped when the arm without it already eliminated nearly everything), with its cost when given; a support tower against the same pad given to another tower (support.opportunity "support minus this" columns, or `columns.opportunity`).',
  fires: 'Gain: when the whole interval lies below `negligibleShare` (we are sure it is small; "no clear gain" alone is not enough) and the cost is above zero. Opportunity: when the support clearly measured worse than the other tower on a figure and clearly better on none.',
  blind: 'Benefits outside the measured scenarios (a step that prepares a later keystone); costs not in the table.',
  needs: ['invest.marginal', 'support.counterfactual', 'support.opportunity', 'invest.keystones', 'invest.forms'],
  run(ctx) {
    const ps = tables(ctx, negligible.needs);
    const items: { p: Place; row: BenchRow; col: BenchColumn; c: BenchCell; kind: 'gain' | 'opp'; cost: BenchColumn | undefined }[] = [];
    const opps: { p: Place; row: BenchRow; cols: BenchColumn[] }[] = [];
    for (const p of ps) {
      const cost = findCol(p.t, ctx.t.columns.cost);
      const without = findCol(p.t, ctx.t.columns.without);
      for (const col of p.t.columns) {
        // points of a share count only beside the arm without it (support.counterfactual): elsewhere d_threat means another difference
        const kind = isCol(col, ctx.t.columns.gainShare) || (without && isCol(col, ctx.t.columns.gainPoints)) ? 'gain' : isCol(col, ctx.t.columns.opportunity) ? 'opp' : null;
        if (!kind) continue;
        for (const row of p.t.rows) {
          const c = full(row.cells[col.key]);
          if (num(c) === null) continue;
          // a ceiling: the arm without it already eliminated (nearly) everything, so there was nothing left to add
          if (kind === 'gain' && isCol(col, ctx.t.columns.gainPoints) && without) {
            const w = num(row.cells[without.key]);
            if (w !== null && w * (without.unit === '%' ? 0.01 : 1) >= 1 - ctx.t.negligibleShare) continue;
          }
          items.push({ p, row, col, c, kind, cost });
        }
      }
      // support.opportunity: "support minus this" columns (d_<figure>) on the rows of the other towers
      if (p.r.kind === 'support.opportunity') {
        const cols = p.t.columns.filter((c) => c.key.startsWith('d_') && c.higherIsBetter !== undefined);
        if (cols.length) for (const row of p.t.rows) if (!row.key.endsWith('/support')) opps.push({ p, row, cols });
      }
    }
    const level = levelFor(ctx, items.length + opps.length);
    const found: Finding[] = [];
    for (const { p, row, col, c, kind, cost } of items) {
      const j = judge(c, judging(ctx, level, col));
      if (!j || j.basis === 'no-spread' && kind === 'gain') continue;
      const rc = cost ? num(row.cells[cost.key]) : null;
      if (kind === 'gain') {
        if (j.high >= ctx.t.negligibleShare || (rc !== null && rc <= 0)) continue;
        // a marginal step (a table with gain per cost): small is normal for one point; negligible for its cost means
        // clearly far below the other steps of its tower (the mirror of strong.cheap)
        const eff = findCol(p.t, ctx.t.columns.efficiency);
        if (eff) {
          const m = median(p.t.rows.filter((r) => (r.group ?? '') === (row.group ?? '')).map((r) => num(r.cells[eff.key])).filter((x): x is number => x !== null));
          const je = judge(row.cells[eff.key], judging(ctx, level, eff));
          if (m === null || !je) continue;
          const q = ratio(je.high, m);
          if (!q.ok || q.value > 1 / ctx.t.cheapRatio) continue;
        }
      } else if (!(c.verdict === 'clearly-lower' || (!isNoise(c) && j.high < 1))) continue;
      const gain = kind === 'gain';
      const points = isCol(col, ctx.t.columns.gainPoints);
      found.push(makeFinding({
        rule: negligible, ctx, result: p.r, table: p.t, row, column: col,
        title: gain ? (points ? `${row.label} adds ${show(j.value * 100)} points of threat eliminated` : `${row.label} adds ${pct(j.value)}`) : `${row.label} below a damage tower on the same pads`,
        seen: gain ? (points
          ? `${row.label} measured a contribution of ${show(j.value * 100)} points of threat eliminated (interval ${show(j.low * 100)} to ${show(j.high * 100)}) over the same defence with its effects switched off in ${where(p)}, against ${show(ctx.t.negligibleShare * 100)} points.`
          : `${row.label} measured a gain of ${pct(j.value)} (at most ${pct(j.high)}) over the same defence without it in ${where(p)}${rc !== null ? `, at a cost of ${show(rc)}` : ''}, against ${pct(ctx.t.negligibleShare)}.`)
          : `${row.label} measured ${pct(j.value)} of what the same pads gave to a damage tower in ${where(p)}.`,
        subject: row.key, scenario: `${p.t.title}, ${col.label}`, baseline: gain ? 'the same scenario without it (same seeds)' : 'the same pads given to another damage tower',
        figures: [fig(col.label, c, col, j), ...(rc !== null && cost ? [fig(cost.label, full(row.cells[cost.key]), cost, null)] : [])],
        severity: 'look', severityReason: gain ? 'The whole interval of the gain lies below the threshold.' : 'Clearly below the alternative use of the pads.',
        confidence: confidenceOf([j]), cells: [c],
      }));
    }
    for (const { p, row, cols } of opps) {
      // clear at the rule's level: the benchmark's verdict (95%) and, when stricter, the widened interval
      const side = (col: BenchColumn, worse: boolean) => {
        const c = full(row.cells[col.key]);
        const down = col.higherIsBetter ? worse : !worse; // the support side is lower
        if (c.verdict !== (down ? 'clearly-lower' : 'clearly-higher')) return false;
        const j = judge(c, judging(ctx, level, col));
        return !!j && (j.basis !== 'interval' || (down ? j.high < 0 : j.low > 0));
      };
      const worse = cols.filter((col) => side(col, true));
      const better = cols.filter((col) => side(col, false));
      if (!worse.length || better.length) continue;
      const js = worse.map((col) => judge(row.cells[col.key], judging(ctx, level, col)));
      const alt = row.label.replace(/^.*: /, '').replace(/ instead$/, '');
      const figs = worse.map((col, i) => fig(col.label.replace(/^support minus this: /, ''), full(row.cells[col.key]), col, js[i]));
      found.push(makeFinding({
        rule: negligible, ctx, result: p.r, table: p.t, row, keyExtra: 'opportunity',
        title: `${row.group ?? row.key}: the support measured worse than ${alt} on its pad`,
        seen: `The defence with the support on its pad measured, against the same defence with ${alt} there instead, ${figs.map((f) => `${f.label} ${typeof f.value === 'number' && f.value > 0 ? '+' : ''}${show(typeof f.value === 'number' ? f.value : null)}${f.unit === '%' ? ' points' : f.unit ? ` ${f.unit}` : ''}`).join(', ')} in ${where(p)}, and clearly better on no figure.`,
        subject: row.group ?? row.key, scenario: p.t.title, baseline: `the same pad given to ${row.label.replace(/^.*: /, '')} (same seeds)`,
        figures: worse.map((col, i) => fig(col.label, full(row.cells[col.key]), col, js[i])),
        severity: 'look', severityReason: 'Clearly worse than the other tower on at least one figure and clearly better on none.',
        confidence: confidenceOf(js), cells: worse.map((col) => full(row.cells[col.key])),
      }));
    }
    const checked = items.length + opps.length;
    return out(ps, checked, checked ? level : null, found, 'a gain or opportunity column');
  },
};

const rare: Rule = {
  id: 'weak.rare', section: '18.2 (mechanics that rarely trigger)', side: 'weak',
  title: 'A mechanic that rarely triggers',
  looks: 'Any table with the share of attacks or time a mechanic works (`columns.triggerShare`) or its count of triggers (`columns.triggers`).',
  fires: 'When the top of the share\'s interval is below `rareShare`, or the count is zero over at least `minSamples` runs (or one exact run).',
  blind: 'Whether the scenario gave the mechanic its chance (a shield breaker against enemies without shields): read the scenario.',
  needs: ['matrix.', 'invest.', 'support.', 'progress.'],
  run(ctx) {
    const ps = tables(ctx, rare.needs);
    const items: { p: Place; row: BenchRow; col: BenchColumn; c: BenchCell; count: boolean }[] = [];
    for (const p of ps) for (const col of p.t.columns) {
      const count = isCol(col, ctx.t.columns.triggers);
      if (!count && !isCol(col, ctx.t.columns.triggerShare)) continue;
      for (const row of p.t.rows) { const c = full(row.cells[col.key]); if (num(c) !== null) items.push({ p, row, col, c, count }); }
    }
    const level = levelFor(ctx, items.length);
    const found: Finding[] = [];
    for (const { p, row, col, c, count } of items) {
      const j = judge(c, judging(ctx, level, col));
      if (!j) continue;
      if (count ? !(j.value === 0 && (j.basis === 'exact' || (j.n ?? 0) >= ctx.t.minSamples)) : j.high >= ctx.t.rareShare) continue;
      found.push(makeFinding({
        rule: rare, ctx, result: p.r, table: p.t, row, column: col,
        title: count ? `${row.label}: ${col.label} never triggered` : `${row.label}: ${col.label} at ${pct(j.value)}`,
        seen: count ? `${row.label} measured no ${col.label} over ${c.n ?? 1} runs in ${where(p)}.` : `${row.label} measured ${col.label} at ${pct(j.value)} (at most ${pct(j.high)}) in ${where(p)}, against ${pct(ctx.t.rareShare)}.`,
        subject: row.key, scenario: `${p.t.title}, ${col.label}`, baseline: count ? 'any trigger at all' : 'a framework share',
        figures: [fig(col.label, c, col, j)],
        severity: 'look', severityReason: count ? 'Not once in the runs.' : 'The whole interval lies below the threshold.',
        confidence: confidenceOf([j]), cells: [c],
      }));
    }
    return out(ps, items.length, items.length ? level : null, found, 'a trigger column');
  },
};

const formation: Rule = {
  id: 'weak.formation', section: '18.2 (depends on unrealistic enemy formations)', side: 'weak',
  title: 'Strong only in unrealistic formations',
  looks: 'Formation tables: relative columns of dense formations (`columns.dense`) and of realistic spacing (`columns.realistic`).',
  fires: 'When the best dense column is clearly a strong counter (130%) and every realistic column clearly below "situational" (65%).',
  blind: 'What is realistic: the benchmark names the columns; campaign waves are the reference.',
  needs: ['matrix.formation'],
  run(ctx) {
    const ps = tables(ctx, ['matrix.formation']);
    let checks = 0;
    const found: Finding[] = [];
    const rowsOf: { p: Place; dense: BenchColumn[]; real: BenchColumn[] }[] = [];
    for (const p of ps) {
      const dense = p.t.columns.filter((c) => isCol(c, ctx.t.columns.dense));
      const real = p.t.columns.filter((c) => isCol(c, ctx.t.columns.realistic));
      if (dense.length && real.length) { rowsOf.push({ p, dense, real }); checks += p.t.rows.length; }
    }
    const level = levelFor(ctx, checks);
    for (const { p, dense, real } of rowsOf) for (const row of p.t.rows) {
      const dj = dense.map((col) => ({ col, c: full(row.cells[col.key]), j: relJudge(ctx, level, col, full(row.cells[col.key])) })).filter((x) => x.j);
      const rj = real.map((col) => ({ col, c: full(row.cells[col.key]), j: relJudge(ctx, level, col, full(row.cells[col.key])) })).filter((x) => x.j);
      if (!dj.length || rj.length !== real.length) continue;
      const best = dj.sort((a, b) => b.j!.low - a.j!.low)[0];
      if (best.j!.low < ctx.t.bands.strong || rj.some((x) => x.j!.high >= ctx.t.bands.situational)) continue;
      found.push(makeFinding({
        rule: formation, ctx, result: p.r, table: p.t, row,
        title: `${row.label} strong only in dense formations`,
        seen: `${row.label} measured ${pct(best.j!.value)} of the median in ${best.col.label} but ${rj.map((x) => `${pct(x.j!.value)} in ${x.col.label}`).join(', ')} in ${where(p)}.`,
        subject: row.key, scenario: p.t.title, baseline: 'the median of comparable builds in each formation',
        figures: [fig(best.col.label, best.c, best.col, best.j), ...rj.map((x) => fig(x.col.label, x.c, x.col, x.j))],
        severity: 'look', severityReason: 'A strong counter in a dense formation, clearly below situational with realistic spacing.',
        confidence: confidenceOf([best.j, ...rj.map((x) => x.j)]), cells: [best.c, ...rj.map((x) => x.c)],
      }));
    }
    return out(ps, checks, checks ? level : null, found, 'dense and realistic columns');
  },
};

const fading: Rule = {
  id: 'weak.fading', section: '18.2 (becomes ineffective during normal progression)', side: 'weak',
  title: 'Fading during normal progression',
  looks: 'Curve tables (view curve) of builds or policies over waves or levels: rows in order, one column per build (columns with higherIsBetter true and the same unit), at least three builds, each read against the median of all builds at that point.',
  fires: 'When a build starts at `fadeFrom` of the median or more and ends with the top of its interval below `fadeTo` of the median.',
  blind: 'Builds that were never effective (that is weak.role or weak.equal); curves of fewer than three points.',
  needs: ['progress.', 'invest.', 'matrix.'],
  run(ctx) {
    const ps = tables(ctx, fading.needs).filter((p) => p.t.view === 'curve');
    const curves: { p: Place; rows: BenchRow[]; cols: BenchColumn[] }[] = [];
    for (const p of ps) {
      const rows = [...p.t.rows].sort((a, b) => (waveOf(a) ?? 0) - (waveOf(b) ?? 0));
      const perf = p.t.columns.filter((c) => c.higherIsBetter === true && rows.some((r) => num(r.cells[c.key]) !== null));
      for (const unit of new Set(perf.map((c) => c.unit ?? ''))) {
        const cols = perf.filter((c) => (c.unit ?? '') === unit);
        if (rows.length >= 3 && cols.length >= 3) curves.push({ p, rows, cols });
      }
    }
    const checks = curves.reduce((s, x) => s + x.cols.length, 0);
    const level = levelFor(ctx, checks);
    const found: Finding[] = [];
    for (const { p, rows, cols } of curves) {
      const at = (row: BenchRow) => median(cols.map((c) => num(row.cells[c.key])).filter((x): x is number => x !== null));
      const first = rows[0], last = rows[rows.length - 1];
      const m0 = at(first), m1 = at(last);
      if (m0 === null || m1 === null) continue;
      for (const col of cols) {
        const v0 = num(first.cells[col.key]);
        const j1 = judge(last.cells[col.key], judging(ctx, level, col));
        if (v0 === null || !j1) continue;
        const r0 = ratio(v0, m0), r1 = ratio(j1.high, m1);
        if (!r0.ok || !r1.ok || r0.value < ctx.t.fadeFrom || r1.value >= ctx.t.fadeTo) continue;
        const r1v = ratio(j1.value, m1);
        found.push(makeFinding({
          rule: fading, ctx, result: p.r, table: p.t, column: col,
          title: `${col.label} fades from ${first.label} to ${last.label}`,
          seen: `${col.label} measured ${pct(r0.value)} of the median of the ${cols.length} builds at ${first.label} and ${r1v.ok ? pct(r1v.value) : 'no ratio'} at ${last.label} in ${where(p)}.`,
          subject: col.key, scenario: p.t.title, baseline: 'the median of the builds of the table at the same point',
          figures: [fig(first.label, full(first.cells[col.key]), col, null), fig(last.label, full(last.cells[col.key]), col, j1), { label: `median at ${first.label}`, value: m0, provenance: 'derived' }, { label: `median at ${last.label}`, value: m1, provenance: 'derived' }],
          severity: 'look', severityReason: `From at least ${pct(ctx.t.fadeFrom)} to clearly below ${pct(ctx.t.fadeTo)} of the median.`,
          confidence: confidenceOf([j1]), cells: [full(first.cells[col.key]), full(last.cells[col.key])],
        }));
      }
    }
    return out(ps, checks, checks ? level : null, found, 'a curve of three builds over three points');
  },
};

const dominated: Rule = {
  id: 'weak.dominated', section: '18.2 (skill branches strictly dominated by other branches)', side: 'weak',
  title: 'A branch strictly dominated by another',
  looks: 'Form and keystone tables: rows grouped by `group` (one tower or element), scored on one family of per-situation columns (`threatShare:<situation>`, else `share:`, else `rel:`, else the largest family) that state `higherIsBetter`; the plain gun and the bare element are left out (they are the reference, not a branch); STATS\' strictlyDominatedBranches. Many in one table become one grouped finding.',
  fires: 'When another branch of the group is at least as good on every column and better on one, beyond the cells\' noise (the widest half interval) and `dominatedTolerance`; serious when every margin is more than twice the noise over three columns or more.',
  blind: 'Columns without higherIsBetter; branches that differ in what the table does not measure (a mechanic for another scenario).',
  needs: ['invest.forms', 'invest.keystones', 'invest.search'],
  run(ctx) {
    const ps = tables(ctx, dominated.needs);
    let checks = 0;
    const found: Finding[] = [];
    for (const p of ps) {
      // the scores: one family of per-situation columns (`<family>:<situation>`), so that one measure is not counted
      // several times (a share and its ratio to the median say the same thing); tables without such a family (one
      // row of totals per build) are not a comparison of branches over situations
      const families = new Map<string, BenchColumn[]>();
      for (const c of p.t.columns) {
        const i = c.key.indexOf(':');
        if (i <= 0 || c.higherIsBetter === undefined || !(c.provenance === 'measured' || c.provenance === 'derived')) continue;
        const f = c.key.slice(0, i);
        families.set(f, [...(families.get(f) ?? []), c]);
      }
      const prefer = ['threatShare', 'share', 'rel'];
      const fam = [...families].filter(([, cs]) => cs.length >= 2).sort((a, b) => ((prefer.indexOf(a[0]) + 1 || 99) - (prefer.indexOf(b[0]) + 1 || 99)) || b[1].length - a[1].length)[0];
      if (!fam) continue;
      const cols = fam[1];
      // the plain gun or the bare element is the reference, not a branch
      const rows = p.t.rows.filter((r) => !/(^|[-/])(plain|base|none)($|[-/@])/.test(r.key) && !/\bno (form|element)\b/i.test(r.label) && cols.every((c) => num(r.cells[c.key]) !== null));
      if (rows.length < 2) continue;
      checks += rows.length;
      let noise = 0;
      for (const r of rows) for (const c of cols) {
        const j = judge(r.cells[c.key], judging(ctx, ctx.t.level, c));
        if (j && j.basis === 'interval') noise = Math.max(noise, (j.high - j.low) / 2);
      }
      const dom = strictlyDominatedBranches(rows.map((r) => ({ id: r.key, group: r.group, scores: cols.map((c) => num(r.cells[c.key])! * (c.unit === '%' ? 0.01 : 1)) })),
        { tolerance: noise, relativeTolerance: ctx.t.dominatedTolerance, higherIsBetter: cols.map((c) => c.higherIsBetter !== false) });
      for (const d of dom) {
        const row = rows.find((r) => r.key === d.id)!;
        const minMargin = Math.min(...Object.values(d.margins).map((m) => m.min));
        const serious = cols.length >= 3 && noise > 0 && minMargin > 2 * noise;
        const by = d.dominatedBy.map((k) => rows.find((r) => r.key === k)!.label);
        found.push(makeFinding({
          rule: dominated, ctx, result: p.r, table: p.t, row,
          magnitude: noise > 0 ? minMargin / noise : minMargin,
          title: `${row.label} dominated by ${by.join(', ')}`,
          seen: `${row.label} measured no better than ${by.join(', ')} on all ${cols.length} measures (${cols.map((c) => c.label).join(', ')}) and worse on at least one, in ${where(p)}${d.group ? ` within ${d.group}` : ''}.`,
          subject: row.key, scenario: p.t.title, baseline: `the other branches of ${d.group ?? 'the table'}`,
          figures: cols.map((c) => fig(c.label, full(row.cells[c.key]), c, judge(row.cells[c.key], judging(ctx, ctx.t.level, c)))),
          severity: serious ? 'serious' : 'look', severityReason: serious ? 'Every margin is more than twice the noise, over three measures or more.' : `Dominated beyond the noise (half interval ${show(noise)}) and the tolerance.`,
          confidence: confidenceOf(cols.map((c) => judge(row.cells[c.key], judging(ctx, ctx.t.level, c)))), cells: cols.map((c) => full(row.cells[c.key])),
        }));
      }
    }
    return out(ps, checks, checks ? ctx.t.level : null, found, 'two higherIsBetter columns');
  },
};

/* ---------------- progression, threat, facts ---------------- */

/** The kinds of wave (a `kind` text cell on each wave row) whose difficulty stands apart: the kind's mean difficulty
 *  (0 to 1), its interval over its waves at the lower end, at least `kindGap` above the median of the other kinds'
 *  means. Shared by wave.kind (one finding per such kind) and wave.step (which then does not list every step into
 *  it again). */
interface KindStandout { kind: string; rows: BenchRow[]; mean: number; low: number; others: { kind: string; mean: number }[]; gap: number }
function standoutKinds(ctx: RuleContext, t: BenchTable, d: { col: BenchColumn; flip: boolean }): KindStandout[] {
  const rows = t.rows.filter((r) => waveOf(r) !== null && typeof full(r.cells.kind).value === 'string');
  const by = new Map<string, { row: BenchRow; h: number }[]>();
  for (const row of rows) {
    const j = hardJudge(ctx, ctx.t.level, d, row);
    if (!j) continue;
    const k = String(full(row.cells.kind).value);
    by.set(k, [...(by.get(k) ?? []), { row, h: j.value }]);
  }
  const means = [...by].map(([kind, xs]) => ({ kind, mean: xs.reduce((a, x) => a + x.h, 0) / xs.length, xs }));
  const outs: KindStandout[] = [];
  for (const m of means) {
    const others = means.filter((x) => x !== m);
    if (others.length < 2 || m.xs.length < 2) continue;
    const med = median(others.map((x) => x.mean))!;
    const iv = tInterval(m.xs.map((x) => x.h), ctx.t.level);
    const low = iv.low ?? m.mean;
    if (low - med < ctx.t.kindGap) continue;
    outs.push({ kind: m.kind, rows: m.xs.map((x) => x.row), mean: m.mean, low, others: others.map((x) => ({ kind: x.kind, mean: x.mean })), gap: m.mean - med });
  }
  return outs;
}

const kindRule: Rule = {
  id: 'wave.kind', section: '15.2 and 15.3 (difficulty by kind of wave)', side: 'target',
  title: 'One kind of wave far harder than every other kind',
  looks: 'Wave tables whose wave rows carry a `kind` (PROGRESS\'s brief kinds: normal, newcomer, pressure, recovery, mixed, elite, boss): the mean difficulty per kind (0 to 1, as wave.step reads it), the gate lost per wave, and the large steps between neighbouring waves.',
  fires: 'When a kind\'s mean difficulty, the lower end of its interval over its waves, lies `kindGap` or more above the median of the other kinds. One finding per kind and table: the kind against the others, which share of all gate lost falls in its waves and where most, and how many of the large steps lead into it. Look for boss waves (a step is intended there; its size is for a person to judge), serious for another kind at twice the gap.',
  blind: 'Kinds with one wave; what makes the kind hard (the formation, the boss, the defences the policies built).',
  needs: ['progress.waves', 'progress.game'],
  run(ctx) {
    const ps = tables(ctx, kindRule.needs);
    let checks = 0;
    const found: Finding[] = [];
    for (const p of ps) {
      const d = hardness(ctx, p.t);
      if (!d || !p.t.rows.some((r) => typeof full(r.cells.kind).value === 'string')) continue;
      checks++;
      const gate = findCol(p.t, ['gateLost', 'lostAll', 'lost']);
      const waves = waveGroups(p.t).flat();
      for (const k of standoutKinds(ctx, p.t, d)) {
        const inKind = new Set(k.rows.map((r) => r.key));
        // what the reader sees: the column's own figure (a share eliminated in %, or the difficulty itself)
        const asCol = (h: number) => (d.flip ? (1 - h) / hardScale(d.col) : h / hardScale(d.col));
        const unit = d.col.unit === '%' ? '%' : d.col.unit ? ` ${d.col.unit}` : '';
        const otherVals = k.others.map((o) => asCol(o.mean));
        const lo = Math.min(...otherVals), hi = Math.max(...otherVals);
        // gate lost
        let gateText = '';
        if (gate) {
          const g = waves.map((r) => ({ r, v: num(r.cells[gate.key]) ?? 0 }));
          const total = g.reduce((a, x) => a + Math.max(0, x.v), 0);
          const mine = g.filter((x) => inKind.has(x.r.key));
          const share = total > 0 ? mine.reduce((a, x) => a + Math.max(0, x.v), 0) / total : null;
          const top = [...mine].sort((a, b) => b.v - a.v).filter((x) => x.v > 0).slice(0, 3);
          if (share !== null) gateText = `; ${pct(share)} of all the gate lost (${gate.label}) falls in these waves${top.length ? `, most at ${top.map((x) => `${x.r.label} (${show(x.v)})`).join(', ')}` : ''}`;
        }
        // large steps between neighbouring waves
        const steps: string[] = [];
        let large = 0;
        for (let i = 1; i < waves.length; i++) {
          if (waveOf(waves[i])! - waveOf(waves[i - 1])! > ctx.t.stepGap) continue;
          const ja = hardJudge(ctx, ctx.t.level, d, waves[i - 1]), jb = hardJudge(ctx, ctx.t.level, d, waves[i]);
          if (!ja || !jb || jb.value - ja.value < ctx.t.stepAbs) continue;
          large++;
          if (inKind.has(waves[i].key)) steps.push(`${waveOf(waves[i - 1])} to ${waveOf(waves[i])}`);
        }
        const boss = /boss/i.test(k.kind);
        const severity: Severity = boss ? 'look' : k.gap >= 2 * ctx.t.kindGap ? 'serious' : 'look';
        const cells = k.rows.map((r) => full(r.cells[d.col.key]));
        found.push(makeFinding({
          rule: kindRule, ctx, result: p.r, table: p.t, keyExtra: k.kind, magnitude: k.gap,
          title: `${k.kind} waves: ${d.col.label} ${show(asCol(k.mean))}${unit} against ${show(lo)}${unit} to ${show(hi)}${unit} for every other kind`,
          seen: `The ${k.rows.length} ${k.kind} waves measured ${d.col.label} ${show(asCol(k.mean))}${unit} on average against ${show(lo)}${unit} to ${show(hi)}${unit} for the other kinds (${k.others.map((o) => o.kind).join(', ')}) in ${where(p)}${gateText}${large ? `; ${steps.length} of the ${large} large steps between neighbouring waves lead into them${steps.length ? ` (${steps.join(', ')})` : ''}` : ''}.`,
          subject: `${k.kind} waves`, scenario: p.t.title, baseline: 'the other kinds of wave in the same table (their median)',
          figures: [
            { label: `${k.kind} waves, ${d.col.label} (mean of ${k.rows.length} waves)`, value: Math.round(asCol(k.mean) * 1e4) / 1e4, ...(d.col.unit ? { unit: d.col.unit } : {}), provenance: 'derived' },
            ...k.others.map((o) => ({ label: `${o.kind} waves, ${d.col.label}`, value: Math.round(asCol(o.mean) * 1e4) / 1e4, ...(d.col.unit ? { unit: d.col.unit } : {}), provenance: 'derived' as const })),
          ],
          severity, severityReason: boss
            ? `A step is intended at a boss wave (15.2); the size of this one (${show(k.gap)} of the difficulty from 0 to 1 above the other kinds) is for a person to judge.`
            : `${show(k.gap)} of the difficulty from 0 to 1 above the median of the other kinds${severity === 'serious' ? ', twice the threshold or more' : ''}.`,
          confidence: { basis: 'interval', level: ctx.t.level, n: k.rows.length, text: `The ${Math.round(ctx.t.level * 100)}% interval over the ${k.rows.length} ${k.kind} waves lies ${show(k.low - median(k.others.map((o) => o.mean))!)} or more above the other kinds.` },
          cells,
        }));
      }
    }
    return out(ps, checks, checks ? ctx.t.level : null, found, 'wave rows with a kind and a difficulty column');
  },
};

const step: Rule = {
  id: 'wave.step', section: '15.2 and 15.3 (difficulty between neighbouring waves)', side: 'target',
  title: 'A difficulty step between neighbouring waves',
  looks: 'Wave tables: a difficulty column (`columns.harder`, or `columns.easier` read as 1 minus it: progress.waves `share`, threat eliminated), neighbouring measured waves (at most `stepGap` apart) of the same defence (group).',
  fires: 'When the later wave\'s interval lies wholly above the earlier one\'s and the jump is at least `stepAbs` (on a share) or `stepRatio` times (on other units; no ratio from zero). Serious at twice that; steps into boss waves are one note per table (a step is intended there). A fall is a recovery wave, not a finding (15.2).',
  blind: 'Steps across more than one wave; defences the benchmark did not try; steps into a kind of wave that wave.kind already reports (said there once).',
  needs: ['progress.waves', 'progress.game'],
  run(ctx) {
    const ps = tables(ctx, ['progress.waves', 'progress.game']);
    const pairs: { p: Place; d: { col: BenchColumn; flip: boolean }; a: BenchRow; b: BenchRow }[] = [];
    for (const p of ps) {
      const d = hardness(ctx, p.t);
      if (!d) continue;
      // steps into a kind that stands apart are said once, by wave.kind
      const apart = new Set(standoutKinds(ctx, p.t, d).map((k) => k.kind));
      for (const rows of waveGroups(p.t)) for (let i = 1; i < rows.length; i++) {
        if (waveOf(rows[i])! - waveOf(rows[i - 1])! > ctx.t.stepGap) continue;
        if (apart.has(String(full(rows[i].cells.kind).value))) continue;
        pairs.push({ p, d, a: rows[i - 1], b: rows[i] });
      }
    }
    const level = levelFor(ctx, pairs.length);
    const found: Finding[] = [];
    const bossSteps = new Map<Place, { a: BenchRow; b: BenchRow; ja: Judged; jb: Judged; d: { col: BenchColumn; flip: boolean } }[]>();
    for (const { p, d, a, b } of pairs) {
      const ja = hardJudge(ctx, level, d, a), jb = hardJudge(ctx, level, d, b);
      if (!ja || !jb || jb.low <= ja.high) continue;
      const share = d.flip || d.col.unit === '%' || d.col.unit === 'gate' || (ja.value >= 0 && ja.value <= 1 && jb.value >= 0 && jb.value <= 1);
      const jump = jb.value - ja.value;
      let size: number;
      if (share) { if (jump < ctx.t.stepAbs) continue; size = jump / ctx.t.stepAbs; } else {
        const q = ratio(jb.value, ja.value);
        if (!q.ok || q.value < ctx.t.stepRatio) continue;
        size = q.value / ctx.t.stepRatio;
      }
      const bossy = isBoss(b);
      if (bossy) { const e = bossSteps.get(p) ?? []; e.push({ a, b, ja, jb, d }); bossSteps.set(p, e); continue; }
      const severity: Severity = size >= 2 - 1e-9 ? 'serious' : 'look';
      found.push(makeFinding({
        rule: step, ctx, result: p.r, table: p.t, row: b, keyExtra: a.key,
        title: `${a.label} to ${b.label}: difficulty ${show(ja.value)} to ${show(jb.value)}${b.group ? ` (${b.group})` : ''}`,
        seen: `${b.label} measured a difficulty of ${show(jb.value)} against ${show(ja.value)} for ${a.label} (from 0 to 1: ${d.flip ? `1 minus ${d.col.label}` : d.col.label}) in ${where(p)}${b.group ? ` with ${b.group}` : ''}.`,
        subject: b.key, scenario: `${p.t.title}${b.group ? `, ${b.group}` : ''}`, baseline: a.label,
        figures: [hardFig(a.label, a, d, ja), hardFig(b.label, b, d, jb)],
        severity, severityReason: size >= 2 - 1e-9 ? 'Twice the step threshold or more, beyond the noise.' : 'Beyond the step threshold and the noise.',
        confidence: confidenceOf([ja, jb]), cells: [full(a.cells[d.col.key]), full(b.cells[d.col.key])], magnitude: size,
      }));
    }
    // steps into boss waves: intended (15.2), said once per table as a note
    for (const [p, xs] of bossSteps) {
      const d = xs[0].d;
      found.push(makeFinding({
        rule: step, ctx, result: p.r, table: p.t, keyExtra: 'boss',
        title: `${xs.length} steps into boss waves in ${p.t.title}`,
        seen: `${xs.map((x) => `${x.b.label} measured ${show(x.jb.value)} against ${show(x.ja.value)} for ${x.a.label}`).join(', ')} (difficulty from 0 to 1: ${d.flip ? `1 minus ${d.col.label}` : d.col.label}) in ${where(p)}.`,
        subject: 'boss waves', scenario: p.t.title, baseline: 'the wave before each boss wave',
        figures: xs.map((x) => hardFig(x.b.label, x.b, d, x.jb)),
        severity: 'note', severityReason: 'Boss waves: a step is intended there (15.2); listed once so the size can be read.',
        confidence: confidenceOf(xs.flatMap((x) => [x.ja, x.jb])), cells: xs.map((x) => full(x.b.cells[d.col.key])),
      }));
    }
    return out(ps, pairs.length, pairs.length ? level : null, found, 'a difficulty column with neighbouring waves');
  },
};

const threat: Rule = {
  id: 'threat.cost', section: '12.2 and 12.3 (threat calibration)', side: 'target',
  title: 'A threat cost far from its measured cost',
  looks: 'Threat tables: per archetype, modifier, tier or formation the game\'s cost (`columns.gameThreat`) and the measured one in the same unit (`columns.measuredThreat`; a formation\'s `factor` against its game factor), with its interval, or with the range over the defences of the portfolio (`low`, `high` columns).',
  fires: 'With a portfolio table (one column per defence): when at least `acrossShare` of the defences (at least `minSamples`) measure `threatRatio` times the game\'s cost or more on the same side (a bound counts only on its own side: "at least" where it says more, "at most" where it says less), serious when every one of them is `threatSerious` times apart. Otherwise: when the game\'s cost is `threatRatio` times the measured one or more, either way, and lies outside the measured interval (or outside the range of every defence); serious at `threatSerious` times. No ratio when the measured cost is zero or not clearly above it; nothing when the two columns have different units.',
  blind: 'Defences outside the benchmark\'s portfolio; a portfolio of fewer than `minSamples` defences without a range; the brief\'s table (12.1) is a hypothesis, read by source.differ instead.',
  needs: ['progress.threat'],
  run(ctx) {
    const ps = tables(ctx, ['progress.threat']);
    const items: { p: Place; row: BenchRow; g: BenchColumn; m: BenchColumn; lo?: BenchColumn; hi?: BenchColumn }[] = [];
    for (const p of ps) {
      const m = p.t.columns.find((c) => c.key === 'factor') ?? findCol(p.t, ctx.t.columns.measuredThreat);
      const g = p.t.columns.find((c) => c !== m && isCol(c, ctx.t.columns.gameThreat));
      if (!g || !m || (g.unit ?? '') !== (m.unit ?? '')) continue;
      const lo = p.t.columns.find((c) => c.key === 'low'), hi = p.t.columns.find((c) => c.key === 'high');
      const range = lo && hi && (lo.unit ?? '') === (m.unit ?? '') && (hi.unit ?? '') === (m.unit ?? '') ? { lo, hi } : {};
      for (const row of p.t.rows) if (num(row.cells[g.key]) !== null && num(row.cells[m.key]) !== null) items.push({ p, row, g, m, ...range });
    }
    // per defence (a portfolio table: the game's column and one column per defence, same unit): the rows it covers
    // are read there, defence by defence, and not again from the summary's interval
    const portfolio: { p: Place; g: BenchColumn; defs: BenchColumn[] }[] = [];
    for (const p of ps) {
      const g = p.t.columns.find((c) => c.provenance === 'game' || c.key === 'game');
      if (!g) continue;
      const defs = p.t.columns.filter((c) => c !== g && c.provenance === 'measured' && (c.unit ?? '') === (g.unit ?? '') && !['measured', 'low', 'high', 'spread'].includes(c.key) && !isCol(c, ctx.t.columns.measuredThreat));
      if (defs.length >= ctx.t.minSamples) portfolio.push({ p, g, defs });
    }
    const covered = new Set(portfolio.flatMap((x) => x.p.t.rows.map((r) => `${resultKey(x.p.r)}|${r.key}`)));
    const level = levelFor(ctx, items.length);
    const found: Finding[] = [];
    let defChecks = 0;
    for (const { p, g, defs } of portfolio) for (const row of p.t.rows) {
      const gv = num(row.cells[g.key]);
      if (gv === null || gv <= 0) continue;
      defChecks++;
      // a bound counts only on its own side: "at least this much" (never held) where it says more, "at most this
      // much" (held at the largest size tried) where it says less
      const vals = defs.map((c) => ({ c, cell: full(row.cells[c.key]) })).filter((x) => num(x.cell) !== null)
        .map((x) => ({ ...x, v: num(x.cell)!, atLeast: /at least/i.test(x.cell.note ?? ''), atMost: /at most/i.test(x.cell.note ?? '') }))
        .map((x) => ({ ...x, bound: x.atLeast || x.atMost }));
      const above = vals.filter((x) => !x.atMost && x.v >= gv * ctx.t.threatRatio);
      const below = vals.filter((x) => !x.atLeast && x.v <= gv / ctx.t.threatRatio);
      const usable = (side: 'above' | 'below') => vals.filter((x) => (side === 'above' ? !x.atMost : !x.atLeast)).length;
      for (const [side, hits] of [['above', above], ['below', below]] as const) {
        const n = usable(side);
        if (n < ctx.t.minSamples || hits.length / n < ctx.t.acrossShare) continue;
        const far = hits.every((x) => (side === 'above' ? x.v >= gv * ctx.t.threatSerious : x.v <= gv / ctx.t.threatSerious));
        const med = median(vals.map((x) => x.v))!;
        found.push(makeFinding({
          rule: threat, ctx, result: p.r, table: p.t, row, keyExtra: 'portfolio', magnitude: hits.length / n,
          title: `${row.label}: ${hits.length} of ${n} defences measured ${side === 'above' ? 'more' : 'less'} than ${show(ctx.t.threatRatio)} times the game's ${show(gv)}`,
          seen: `${row.label} measured ${hits.map((x) => `${x.c.label} ${show(x.v)}`).join(', ')} against the game's cost of ${show(gv)}${g.unit ? ` ${g.unit}` : ''} in ${where(p)}: ${hits.length} of the ${n} defences ${side === 'above' ? `at ${show(ctx.t.threatRatio)} times it or more` : `at or below 1/${show(ctx.t.threatRatio)} of it`} (the median of all defences ${show(med)}).`,
          subject: row.key, scenario: p.t.title, baseline: 'the game\'s own threat cost (waves data)',
          figures: [fig(g.label, full(row.cells[g.key]), g, null, 'game'), ...vals.map((x) => fig(`${x.c.label}${x.bound ? ' (a bound)' : ''}`, x.cell, x.c, null))],
          severity: far ? 'serious' : 'look',
          severityReason: `${hits.length} of ${n} defences on the same side${far ? `, every one of them ${show(ctx.t.threatSerious)} times apart or more` : ''}; the brief (12.2) asks for a portfolio, not one defence.`,
          confidence: { basis: 'interval', level: null, n: hits.length, text: `Each defence's figure is its median over the seeds; ${hits.length} of ${n} defences agree on the side.` },
          cells: hits.map((x) => x.cell),
        }));
      }
    }
    for (const { p, row, g, m, lo, hi } of items) {
      if (covered.has(`${resultKey(p.r)}|${row.key}`)) continue;
      const gv = num(row.cells[g.key])!;
      const mc = full(row.cells[m.key]);
      let j = judge(mc, judging(ctx, level, m));
      let byRange = false;
      const rl = lo ? num(row.cells[lo.key]) : null, rh = hi ? num(row.cells[hi.key]) : null;
      if ((!j || j.basis === 'no-spread') && rl !== null && rh !== null && rh > rl) {
        // the range over the portfolio's defences: every defence measured inside it
        j = { value: num(mc)!, low: rl, high: rh, n: typeof mc.n === 'number' ? mc.n : null, basis: 'interval', level: null };
        byRange = true;
      }
      if (!j) continue;
      if (j.low <= 0) continue; // the measured cost is not clearly above zero: no ratio
      const q = ratio(gv, j.value);
      if (!q.ok) continue;
      const far = Math.max(q.value, 1 / q.value);
      if (far < ctx.t.threatRatio || (gv >= j.low && gv <= j.high)) continue;
      const unit = m.unit ? ` ${m.unit}` : '';
      found.push(makeFinding({
        rule: threat, ctx, result: p.r, table: p.t, row,
        title: `${row.label}: game ${show(gv)}${unit} against ${show(j.value)}${unit} measured`,
        seen: `${row.label} measured ${m.key === 'factor' ? 'a factor' : 'a threat'} of ${show(j.value)}${unit} (${byRange ? 'every defence between' : 'interval'} ${show(j.low)} and ${show(j.high)}) against the game's ${show(gv)}${unit} in ${where(p)}: the game's figure is ${show(q.value)} times the measured one.`,
        subject: row.key, scenario: p.t.title, baseline: m.key === 'factor' ? 'the game\'s formation factor' : 'the game\'s own threat cost (waves data)',
        figures: [fig(g.label, full(row.cells[g.key]), g, null, 'game'), { ...fig(m.label, mc, m, j), low: j.low, high: j.high }],
        // a range over fewer defences than minSamples is thin ground: at most look
        severity: far >= ctx.t.threatSerious && !(byRange && (j.n ?? 0) < ctx.t.minSamples) ? 'serious' : 'look',
        severityReason: `${show(far)} times apart, the game's figure outside the ${byRange ? 'range of every defence of the portfolio' : 'measured interval'}.${byRange && (j.n ?? 0) < ctx.t.minSamples && far >= ctx.t.threatSerious ? ` Kept at look: only ${j.n ?? 'a few'} defences.` : ''}`,
        confidence: byRange ? { basis: 'interval', level: null, n: j.n, text: `Every defence of the portfolio (${j.n ?? 'several'}) measured on the same side of the game's figure.` } : confidenceOf([j]), cells: [mc],
      }));
    }
    return out(ps, items.length + defChecks, items.length + defChecks ? level : null, found, 'game and measured columns of one unit');
  },
};

const sources: Rule = {
  id: 'source.differ', section: '13 and 12.1 (two statements of one intent)', side: 'fact',
  title: 'Two sources disagree',
  looks: 'CONFIG\'s sourceDifferences(): the owner\'s table against the brief\'s, the brief\'s threat table against the game, the brief\'s limits against the game\'s, numbers the game keeps twice.',
  fires: 'For each difference, as a note: a fact for the owner, never a defect; neither side is chosen.',
  blind: 'Differences CONFIG does not list.',
  needs: ['fact:sourceDifferences'],
  run(ctx) {
    const list = ctx.facts.sourceDifferences ?? [];
    const findings = list.map((d) => makeFinding({
      rule: sources, ctx, keyExtra: d.topic,
      title: `Two sources differ on ${d.topic}`,
      seen: `${d.a.source} says ${d.a.says} and ${d.b.source} says ${d.b.says} on ${d.topic}.`,
      subject: d.topic, scenario: 'none (documents and data)', baseline: d.a.source,
      figures: [{ label: d.a.source, value: d.a.says, provenance: provOfSource(d.a.source) }, { label: d.b.source, value: d.b.says, provenance: provOfSource(d.b.source) }],
      severity: 'note', severityReason: 'A fact for the owner: the framework does not choose between sources.',
      confidence: { basis: 'source', level: null, n: null, text: d.note ?? 'Read from the documents and the data.' },
      factHash: '',
    }));
    return { inputs: ['targets/sourceDifferences'], checked: list.length, level: null, findings };
  },
};

const limits: Rule = {
  id: 'limit.outside', section: '14 (starting limits)', side: 'fact',
  title: 'A section 14 limit outside the brief\'s starting value',
  looks: 'CONFIG\'s limitComparison(): each of the brief\'s starting limits beside the game\'s own value.',
  fires: 'For each limit whose game value lies outside the brief\'s range, as a note: the brief\'s values are hypotheses, so this is a fact for the owner, not a defect.',
  blind: 'Limits the brief gives no number for; whether the limit is ever reached in play (a benchmark would say).',
  needs: ['fact:limits'],
  run(ctx) {
    const list = (ctx.facts.limits ?? []).filter((l) => l.within === false && l.game);
    const findings = list.map((l) => makeFinding({
      rule: limits, ctx, keyExtra: l.topic,
      title: `${l.topic}: the game ${l.game!.words}, the brief ${l.brief.words}`,
      seen: `The game's limit ${l.game!.path} is ${l.game!.words} against the brief's starting value of ${l.brief.words} (section ${l.topic}).`,
      subject: l.game!.path, scenario: 'none (data)', baseline: 'the brief\'s starting value (a hypothesis)',
      figures: [{ label: 'the game', value: l.game!.words, provenance: 'game' }, hypoFig('the brief', l.brief.words)],
      severity: 'note', severityReason: 'The brief\'s limits are hypotheses: a fact for the owner, not a defect.',
      confidence: { basis: 'source', level: null, n: null, text: 'Read from the game\'s data and the brief.' },
    }));
    return { inputs: ['targets/limits'], checked: (ctx.facts.limits ?? []).length, level: null, findings };
  },
};

/** A source of CONFIG's sourceDifferences: the owner's enemy table is the target, the balancing brief a hypothesis,
 *  anything else the game's own data. */
function provOfSource(source: string): FindingFigure['provenance'] {
  if (/ENEMY_SYSTEM/.test(source)) return 'target';
  if (/concept\/docs/.test(source)) return 'hypothesis';
  return 'game';
}

/* ---------------- zeros: a zero is not a ratio, and must still be said ---------------- */

/** A cell whose value is exactly zero on every run: a share or a damage (never negative, so a mean of 0 means every
 *  run gave 0), or a difference the benchmark says was the same on every seed (no noise) or whose interval is 0 to 0. */
function exactZero(c: BenchCell, nonNegative: boolean): boolean {
  if (num(c) !== 0) return false;
  if (nonNegative) return true;
  if (c.sd === 0 || (c.low === 0 && c.high === 0)) return true;
  return (c.low === null || c.low === undefined) && (c.high === null || c.high === undefined) && /no noise|same difference/i.test(c.note ?? '');
}

const zero: Rule = {
  id: 'weak.zero', section: '18.2 (negligible benefit, rarely triggers) and 19: a zero is not a ratio',
  side: 'weak',
  title: 'Nothing at all',
  looks: 'Three kinds of exact zero. (1) Shares of the threat eliminated per situation (`threatShare:<situation>`, `share:<situation>`) and the build\'s intended situations (its `intended` text cell). (2) Gains that may be exactly zero (`gainIntended`, `gain`, `damagePerPoint`) beside the result before the gain (`rootIntended`, `shareWithout`: room to add). (3) Element damage (`elementDamage`) on rows that carry an element.',
  fires: '(1) Nothing eliminated in an intended situation: serious; in half or more of at least three situations: look. (2) A gain of exactly zero on every seed where there was room (the result before it under 95%): look; every such row of a group (an element, a tower) exactly zero: one serious finding for the group. (3) An element branch dealing no damage in any situation on one carrier while the same branch deals damage on another: look (no damage on any carrier is an effect that is not damage, and is not reported).',
  blind: 'Zeros where the benchmark gave a mean that hides runs (a difference with noise is never exactly zero here); whether the zero is a defect of the game or of the measurement (a scenario the build cannot reach): read the scenario.',
  needs: ['invest.', 'matrix.', 'support.'],
  run(ctx) {
    const ps = tables(ctx, zero.needs);
    let checks = 0;
    const found: Finding[] = [];
    const fam = ctx.t.columns.zeroShareFamilies.map((x) => x.toLowerCase());
    for (const p of ps) {
      // (1) shares per situation
      const sit = p.t.columns.filter((c) => { const i = c.key.indexOf(':'); return i > 0 && fam.includes(c.key.slice(0, i).toLowerCase()); });
      const intendedCol = findCol(p.t, ctx.t.columns.intendedText);
      if (sit.length >= 3) for (const row of p.t.rows) {
        const cells = sit.map((col) => ({ col, c: full(row.cells[col.key]), s: col.key.slice(col.key.indexOf(':') + 1) })).filter((x) => num(x.c) !== null);
        if (cells.length < 3) continue;
        checks++;
        const zeros = cells.filter((x) => exactZero(x.c, true));
        if (!zeros.length) continue;
        const intendedText = intendedCol ? full(row.cells[intendedCol.key]).value : null;
        const intended = typeof intendedText === 'string' ? intendedText.split(/,\s*/).map((x) => x.trim().toLowerCase()).filter(Boolean) : [];
        const zeroIntended = zeros.filter((x) => intended.includes(x.s.toLowerCase()));
        const half = zeros.length * 2 >= cells.length;
        if (!zeroIntended.length && !half) continue;
        const severity: Severity = zeroIntended.length ? 'serious' : 'look';
        found.push(makeFinding({
          rule: zero, ctx, result: p.r, table: p.t, row, keyExtra: 'share', magnitude: zeros.length / cells.length + (zeroIntended.length ? 1 : 0),
          title: `${row.label} eliminated nothing in ${zeros.length} of ${cells.length} situations${zeroIntended.length ? `, its intended one among them` : ''}`,
          seen: `${row.label} measured no threat eliminated at all in ${zeros.map((x) => x.s).join(', ')} (${zeros.length} of ${cells.length} situations${zeroIntended.length ? `; intended: ${intended.join(', ')}` : ''}) in ${where(p)}.`,
          subject: row.key, scenario: `${p.t.title}, ${zeros.map((x) => x.s).join(', ')}`, baseline: 'any threat eliminated at all (a zero gives no ratio)',
          figures: cells.map((x) => fig(x.s, x.c, x.col, null, 'measured')),
          severity, severityReason: zeroIntended.length ? 'Nothing at all in the situation the build is meant for: a defect of the game or of the scenario, either way for a person.' : 'Nothing at all in half or more of its situations.',
          confidence: { basis: 'exact', level: null, n: zeros[0].c.n ?? null, text: 'A share of the threat is never negative: a mean of 0 means every run eliminated nothing.' },
          cells: zeros.map((x) => x.c),
        }));
      }
      // (2) exact zero gains with room
      const gainCol = findCol(p.t, ctx.t.columns.exactGain);
      if (gainCol) {
        const roomCol = findCol(p.t, ctx.t.columns.room);
        const byGroup = new Map<string, { row: BenchRow; zero: boolean; c: BenchCell; room: number | null }[]>();
        for (const row of p.t.rows) {
          const c = full(row.cells[gainCol.key]);
          if (num(c) === null) continue;
          const room = roomCol ? num(row.cells[roomCol.key]) : null;
          if (room !== null && room * (roomCol!.unit === '%' ? 0.01 : 1) >= 1 - ctx.t.negligibleShare) continue; // at the ceiling: nothing to add
          checks++;
          const g = row.group ?? '';
          byGroup.set(g, [...(byGroup.get(g) ?? []), { row, zero: exactZero(c, false), c, room }]);
        }
        for (const [g, xs] of byGroup) {
          const zs = xs.filter((x) => x.zero);
          if (!zs.length) continue;
          if (zs.length === xs.length && xs.length >= 2) {
            found.push(makeFinding({
              rule: zero, ctx, result: p.r, table: p.t, keyExtra: `gain-group:${g}`, magnitude: xs.length + 10,
              title: `${g || 'every row'}: all ${xs.length} with room measured exactly no ${gainCol.label}`,
              seen: `Every one of the ${xs.length} rows of ${g || 'the table'} (${xs.map((x) => x.row.label).join(', ')}) measured a ${gainCol.label} of exactly 0 on every seed in ${where(p)}, with room to gain${roomCol ? ` (${roomCol.label} ${[...new Set(xs.map((x) => show(x.room)))].join(', ')})` : ''}.`,
              subject: g || p.t.id, scenario: p.t.title, baseline: `the same build without the step (${roomCol?.label ?? 'the result before it'})`,
              figures: xs.map((x) => fig(x.row.label, x.c, gainCol, null)),
              severity: 'serious', severityReason: 'A whole group adds exactly nothing on every seed, where the result before left room: more likely a defect than a balance question.',
              confidence: { basis: 'exact', level: null, n: zs[0].c.n ?? null, text: 'Every seed gave exactly the same result with and without it.' }, cells: xs.map((x) => x.c),
            }));
          } else for (const x of zs) {
            found.push(makeFinding({
              rule: zero, ctx, result: p.r, table: p.t, row: x.row, column: gainCol, magnitude: 1,
              title: `${x.row.label}: exactly no gain`,
              seen: `${x.row.label} measured a ${gainCol.label} of exactly 0 on every seed in ${where(p)}${x.room !== null ? `, where the result before it was ${show(x.room)}` : ''}.`,
              subject: x.row.key, scenario: p.t.title, baseline: `the same build without it (${roomCol?.label ?? 'the result before it'})`,
              figures: [fig(gainCol.label, x.c, gainCol, null), ...(roomCol ? [fig(roomCol.label, full(x.row.cells[roomCol.key]), roomCol, null)] : [])],
              severity: 'look', severityReason: 'Exactly nothing on every seed, with room to gain.',
              confidence: { basis: 'exact', level: null, n: x.c.n ?? null, text: 'Every seed gave exactly the same result with and without it.' }, cells: [x.c],
            }));
          }
        }
      }
      // (3) element damage per carrier and element (and variant)
      const ed = findCol(p.t, ctx.t.columns.elementDamage);
      if (ed && p.t.columns.some((c) => c.key === 'element')) {
        const by = new Map<string, { carrier: string; element: string; variant: string; rows: BenchRow[]; zero: number }>();
        for (const row of p.t.rows) {
          const el = full(row.cells.element).value;
          if (typeof el !== 'string' || el === 'none' || !el) continue;
          const v = num(row.cells[ed.key]);
          if (v === null) continue;
          const carrier = String(full(row.cells.carrier).value ?? row.group ?? ''), variant = String(full(row.cells.variant).value ?? '');
          const k = `${carrier}|${el}|${variant}`;
          const e = by.get(k) ?? { carrier, element: el, variant, rows: [], zero: 0 };
          e.rows.push(row);
          if (v === 0) e.zero++;
          by.set(k, e);
        }
        // the same element and branch dealing damage on another carrier: then a zero here says something
        const dealsSomewhere = new Set([...by.values()].filter((e) => e.zero < e.rows.length).map((e) => `${e.element}|${e.variant}`));
        for (const e of by.values()) {
          checks++;
          if (e.zero < e.rows.length || e.rows.length < 2) continue;
          const elsewhere = dealsSomewhere.has(`${e.element}|${e.variant}`);
          if (!elsewhere) continue; // no damage on any carrier: an effect that is not damage (support), not news
          found.push(makeFinding({
            rule: zero, ctx, result: p.r, table: p.t, keyExtra: `element:${e.carrier}|${e.element}|${e.variant}`, magnitude: elsewhere ? 2 : 0,
            title: `${e.element}${e.variant ? ` (${e.variant})` : ''} on ${e.carrier}: no element damage in ${e.rows.length} situations`,
            seen: `${e.element}${e.variant ? ` ${e.variant}` : ''} on ${e.carrier} measured no element damage at all in any of its ${e.rows.length} situations in ${where(p)}${elsewhere ? `, while the same ${e.element} branch deals damage on another carrier` : ''}.`,
            subject: `${e.carrier}/el:${e.element}${e.variant ? `:${e.variant}` : ''}`, scenario: p.t.title, baseline: elsewhere ? `${e.element} on the other carriers or branches` : 'any element damage at all',
            figures: [{ label: `${ed.label}, situations with none`, value: `${e.zero} of ${e.rows.length}`, provenance: 'measured' }],
            severity: elsewhere ? 'look' : 'note', severityReason: elsewhere ? 'The same element deals damage elsewhere: zero here looks like a defect or a scenario it cannot reach.' : 'No damage on any carrier: it may be a support element whose effect is not damage.',
            confidence: { basis: 'exact', level: null, n: null, text: 'Damage is never negative: a mean of 0 means no run dealt any.' }, cells: e.rows.map((r) => full(r.cells[ed.key])),
          }));
        }
      }
    }
    return out(ps, checks, null, found, 'situation shares, exact gains or element damage');
  },
};

/** Every rule, in the order reports list them. */
export const RULES: readonly Rule[] = [
  counter, weaknessGone, unrelated, neutral, across, synergy, immobile, gold, boss, persistent, cheap,
  role, equal, negligible, zero, rare, formation, fading, dominated,
  kindRule, step, threat, sources, limits,
];
