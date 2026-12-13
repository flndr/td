// invest.search (owner: INVEST): the build space is far too large to run whole (owner's brief 8.5), so it is sampled:
// representative builds (the 21 forms), a pairwise-covering set (every pair of options of two choices at least once),
// seeded random builds (a Latin sample), and a simple seeded hill climb over build keys that looks for builds that do
// well in every situation at once; small spaces chosen by name are run whole. Every build stands at the same level
// (the same gold, experience and points: equal investment). The search reports what it found, with the dominance
// front over the situations (STATS nonDominated); it never calls a build overpowered (FINDINGS' judgement).
//
// Browser-safe: a pure function of its options and the runner's results (it asks the runner several times).
import { ELEMENT_IDS, PATHS, WEAPON_IDS, LANES, type ElementId, type WeaponId } from '../../../contract';
import { ELEMENTS, PAIRS } from '../../../data';
import { allCombinations, combinationCount, createRng, dominates, latinSample, nonDominated, pairwiseCoverage, shuffle } from '../../stats';
import type { BenchColumn, BenchRow, BenchTable, BenchmarkResult } from '../types';
import { benchId, finish, measureArms, ReproBook, round, type Arm, type CommonOptions, type Measured, type Runner } from './common';
import { Grid, relativeCell } from './grid';
import { paceWave, situation, situationScenario } from './palette';

/** The choices of a build, each an index into its options. */
export const FACTOR_NAMES = ['gun', 'form', 'lane', 'second', 'synergy', 'element', 'branch'] as const;

export interface SearchOptions extends CommonOptions {
  guns?: WeaponId[];
  level?: number;
  situations?: string[];
  /** Seeded random builds (default 12; full 40). */
  samples?: number;
  /** Pairwise-covering builds (default: in the full setting). */
  pairwise?: boolean;
  /** Hill climbs, steps each, and neighbours tried per step (default quick 1 x 2 x 8; full 2 x 4 x all). */
  climbs?: number;
  steps?: number;
  neighbours?: number;
  /** Run a small space whole: every form and first lane of this gun (no second weapon, no element). */
  exhaustive?: WeaponId;
  /** Seed of the sampling and the climb (default 1). */
  searchSeed?: number;
  /** Dominance tolerance in threat share (default 0.02). */
  tolerance?: number;
}

export const SEARCH_KIND = 'invest.search';
const QUICK_SITUATIONS = ['crowd', 'armour', 'shield'];
const FULL_SITUATIONS = ['crowd', 'column', 'armour', 'shield', 'fast', 'heal', 'boss'];

/** The option lists of each choice for the given guns. second: index 0 is none, then the other guns in order;
 *  element: 0 none, then the eight. */
export function factorSizes(guns: readonly WeaponId[]): number[] {
  return [guns.length, 3, LANES.length, WEAPON_IDS.length, 2, ELEMENT_IDS.length + 1, 3];
}

/** A row of option indices as a build key (spec or hyb key, element with its first branch). Second weapons that
 *  equal the gun count as none. */
export function keyOfRow(row: readonly number[], guns: readonly WeaponId[], level: number): string {
  const [gi, fi, li, si, yi, ei, bi] = row;
  const w = guns[gi];
  const form = PATHS[w][fi].id;
  const lane = LANES[li];
  const others = WEAPON_IDS.filter((x) => x !== w);
  const second = si === 0 || level < 8 ? null : others[(si - 1) % others.length];
  const el: ElementId | null = ei === 0 || level < 14 ? null : ELEMENT_IDS[ei - 1];
  const elPart = el ? `/el:${el}:${ELEMENTS[el].branches[bi].id}` : '';
  if (second && PAIRS[`${w}+${second}`]) {
    const syns = PAIRS[`${w}+${second}`]!.nodes.filter((n) => n.kind === 'hybridKeystone');
    const syn = syns[Math.min(yi, syns.length - 1)].id.split('/')[1];
    return `${w}/hyb/${second}/${syn}/${form}/${lane}${elPart}`;
  }
  return `${w}/spec/${form}/${lane}${elPart}`;
}

/** Index rows that differ from `row` in exactly one choice. */
export function neighboursOf(row: readonly number[], sizes: readonly number[]): number[][] {
  const out: number[][] = [];
  sizes.forEach((n, f) => {
    for (let v = 0; v < n; v++) if (v !== row[f]) { const r = [...row]; r[f] = v; out.push(r); }
  });
  return out;
}

interface Evaluated { key: string; row: number[] | null; source: string; scores: number[]; mean: number; min: number; measured: Measured[] }

export async function investSearch(o: SearchOptions, runner: Runner): Promise<BenchmarkResult> {
  const guns = o.guns?.length ? o.guns : [...WEAPON_IDS];
  const level = o.level ?? 26;
  const wave = paceWave(level);
  const sits = o.situations?.length ? o.situations : o.quick ? QUICK_SITUATIONS : FULL_SITUATIONS;
  const seeds = o.seeds ?? (o.quick ? [1, 2] : [1, 2, 3]);
  const seed = o.searchSeed ?? 1;
  const tol = o.tolerance ?? 0.02;
  const nSamples = o.samples ?? (o.quick ? 12 : 40);
  const pairwise = o.pairwise ?? !o.quick;
  const climbs = o.climbs ?? (o.quick ? 1 : 2);
  const steps = o.steps ?? (o.quick ? 2 : 4);
  const nbMax = o.neighbours ?? (o.quick ? 8 : Infinity);
  const exhaustive = o.exhaustive ?? (o.quick ? undefined : guns[0]);
  const configId = o.config?.id ?? 'production';
  const id = benchId([o.quick && 'quick', `l${level}`, guns.length < WEAPON_IDS.length && guns.join('-'), o.situations?.length && sits.join('-'), seed !== 1 && `s${seed}`, configId !== 'production' && configId]);
  const book = new ReproBook(SEARCH_KIND, id, configId);
  const sizes = factorSizes(guns);

  const evaluated = new Map<string, Evaluated>();
  const all: Measured[] = [];
  const evaluate = async (cands: { key: string; row: number[] | null; source: string }[]) => {
    const fresh = cands.filter((c, i) => !evaluated.has(c.key) && cands.findIndex((d) => d.key === c.key) === i);
    const arms: Arm[] = [];
    fresh.forEach((c) => {
      for (const sid of sits) {
        const sit = situation(sid);
        const sc = situationScenario(`is-${slugKey(c.key)}-l${level}-${sid}`, sit, wave, [{ build: c.key, level }], `INVEST search: ${c.key} at level ${level} against ${sit.label} of wave ${wave}.`);
        arms.push({ row: c.key, situation: sid, scenario: sc });
      }
    });
    if (!arms.length) return;
    const ms = await measureArms(arms, { ...o, seeds }, runner, 'totals', book);
    all.push(...ms);
    const g = new Grid(ms);
    for (const c of fresh) {
      const scores = sits.map((s) => mean(g.perSeed(c.key, [s], 'threatShare')));
      evaluated.set(c.key, { ...c, scores, mean: mean(scores), min: Math.min(...scores), measured: ms.filter((m) => m.arm.row === c.key) });
    }
  };

  // 1. representative builds: every form of the guns, no second weapon and no element
  const rep = guns.flatMap((w, gi) => PATHS[w].map((_, fi) => [gi, fi, 0, 0, 0, 0, 0]));
  await evaluate(rep.map((row) => ({ key: keyOfRow(row, guns, level), row, source: 'representative' })));
  // 2. pairwise coverage of the seven choices
  if (pairwise) { const rows = pairwiseCoverage(sizes, { seed }); await evaluate(rows.map((row) => ({ key: keyOfRow(row, guns, level), row, source: 'pairwise' }))); }
  // 3. seeded random builds
  if (nSamples > 0) { const rows = latinSample(sizes, nSamples, seed); await evaluate(rows.map((row) => ({ key: keyOfRow(row, guns, level), row, source: 'random' }))); }
  // 4. an exhaustive small space
  if (exhaustive) {
    const gi = guns.indexOf(exhaustive);
    if (gi < 0) throw new Error(`--exhaustive=${exhaustive} is not among the guns searched`);
    const rows = allCombinations([3, LANES.length], 100).map(([fi, li]) => [gi, fi, li, 0, 0, 0, 0]);
    await evaluate(rows.map((row) => ({ key: keyOfRow(row, guns, level), row, source: `exhaustive ${exhaustive}` })));
  }
  // 5. hill climbs from the best builds so far (by the mean share over the situations, then the lowest share), each
  //    step trying neighbours (one choice changed) and moving to the best that raises the mean
  const rng = createRng(seed * 7919 + 1);
  const ranked = () => [...evaluated.values()].filter((e) => e.row).sort((a, b) => b.mean - a.mean || b.min - a.min || (a.key < b.key ? -1 : 1));
  const climbLog: string[] = [];
  const starts = ranked().slice(0, climbs);
  for (const [ci, start] of starts.entries()) {
    let cur = start;
    for (let s = 0; s < steps; s++) {
      let nb = neighboursOf(cur.row!, sizes);
      nb = shuffle(nb, rng.int(1 << 30)).slice(0, Number.isFinite(nbMax) ? nbMax : nb.length);
      const cands = nb.map((row) => ({ key: keyOfRow(row, guns, level), row, source: `climb ${ci + 1}` }));
      await evaluate(cands);
      const best = cands.map((c) => evaluated.get(c.key)!).sort((a, b) => b.mean - a.mean || b.min - a.min || (a.key < b.key ? -1 : 1))[0];
      if (!best || best.mean <= cur.mean) { climbLog.push(`climb ${ci + 1} stopped at step ${s + 1}: no neighbour raised the mean share (${round(cur.mean, 3)})`); break; }
      climbLog.push(`climb ${ci + 1} step ${s + 1}: ${cur.key} (${round(cur.mean, 3)}) to ${best.key} (${round(best.mean, 3)})`);
      cur = best;
    }
  }

  // the front and how many builds each dominates
  const ev = [...evaluated.values()];
  const front = nonDominated(ev.map((e) => ({ id: e.key, scores: e.scores })), { tolerance: tol });
  const domCount = new Map(ev.map((e) => [e.key, ev.filter((x) => x !== e && dominates(e.scores, x.scores, { tolerance: tol })).length]));
  const repKeys = ev.filter((e) => e.source === 'representative').map((e) => e.key);
  const beatsAllForms = ev.filter((e) => repKeys.every((k) => k === e.key || dominates(e.scores, evaluated.get(k)!.scores, { tolerance: tol })));
  const grid = new Grid(all);

  const cols: BenchColumn[] = [
    { key: 'source', label: 'found by', provenance: 'measured', description: 'representative, pairwise, random, exhaustive or climb n.' },
    ...sits.map((s): BenchColumn => ({ key: `share:${s}`, label: s, unit: 'share', provenance: 'derived', higherIsBetter: true, description: `Threat share against ${situation(s).label}, mean over seeds.` })),
    ...sits.map((s): BenchColumn => ({ key: `rel:${s}`, label: `rel ${s}`, unit: 'x', provenance: 'derived', higherIsBetter: true, description: `NEUTRAL: threat share against ${situation(s).label} over the median share of every evaluated build (the same level: equal investment) in that situation (STATS relativeEffectiveness, seed by seed). The search has no intended situation.` })),
    { key: 'relNeutral', label: 'rel all', unit: 'x', provenance: 'derived', higherIsBetter: true, description: 'NEUTRAL: the same over the mean share of every situation.' },
    { key: 'mean', label: 'mean share', unit: 'share', provenance: 'derived', higherIsBetter: true, description: 'Mean of the situation shares.' },
    { key: 'min', label: 'lowest share', unit: 'share', provenance: 'derived', higherIsBetter: true, description: 'The lowest situation share (its weakest situation).' },
    { key: 'dominates', label: 'dominates', unit: 'builds', provenance: 'derived', description: `How many evaluated builds it is at least as good as in every situation and better in one, beyond ${tol} (STATS dominates).` },
    { key: 'front', label: 'on the front', provenance: 'derived', description: 'No evaluated build dominates it (STATS nonDominated).' },
  ];
  const allKeys = ev.map((e) => e.key);
  const rowOf = (e: Evaluated): BenchRow => {
    const cells: BenchRow['cells'] = { source: e.source };
    sits.forEach((s) => { cells[`share:${s}`] = grid.cell(e.key, [s], 'threatShare'); });
    for (const s of sits) cells[`rel:${s}`] = relativeCell(grid, e.key, allKeys, [s]);
    cells.relNeutral = relativeCell(grid, e.key, allKeys, sits);
    cells.mean = round(e.mean); cells.min = round(e.min); cells.dominates = domCount.get(e.key) ?? 0; cells.front = front.front.includes(e.key) ? 'yes' : 'no';
    return { key: e.key, label: e.key, group: e.key.split('/')[0], cells };
  };
  const frontRows = ev.filter((e) => front.front.includes(e.key)).sort((a, b) => b.mean - a.mean);
  const topRows = [...ev].sort((a, b) => b.mean - a.mean || b.min - a.min).slice(0, 15);
  const tables: BenchTable[] = [
    {
      id: 'front', title: `Builds no other evaluated build dominates (level ${level}, ${ev.length} builds evaluated)`, rowLabel: 'build', view: 'heatmap', columns: cols, rows: frontRows.map(rowOf),
      description: `Every build at level ${level} (the same gold, experience and points), one tower against ${sits.length} situations of wave ${wave}. A build is on the front when no other evaluated build is at least as good in every situation and better in one (beyond ${tol} of threat share). The front is a list of trade-offs, not a ranking.`,
    },
    {
      id: 'top', title: 'The evaluated builds with the highest mean share', rowLabel: 'build', view: 'heatmap', columns: cols, rows: topRows.map(rowOf),
      description: 'The fifteen builds with the highest mean threat share over the situations, with how many evaluated builds each dominates.',
    },
    {
      id: 'representative', title: 'The representative builds (the 21 forms, no second weapon, no element)', rowLabel: 'build', columns: cols, rows: ev.filter((e) => e.source === 'representative').map(rowOf),
      description: 'The reference points of the search: each form with its lanes as the bots spend them.',
    },
  ];
  const space = combinationCount(sizes);
  const summary = [
    `${ev.length} builds evaluated of a space of ${space} index combinations (${guns.length} guns x 3 forms x 4 first lanes x 6 second-weapon options x 2 synergies x 9 element options x 3 branches; some combinations give the same key), all at level ${level}, against ${sits.join(', ')} of wave ${wave}, ${seeds.length} seeds.`,
    `${front.front.length} builds are on the dominance front; ${beatsAllForms.length} evaluated builds dominate every representative form at once${beatsAllForms.length ? ` (${beatsAllForms.slice(0, 3).map((e) => e.key).join(', ')}${beatsAllForms.length > 3 ? ' ...' : ''})` : ''}.`,
    `The highest mean share was ${round(topRows[0]?.mean ?? 0, 3)} (${topRows[0]?.key ?? 'none'}).`,
    'The search reports what it found; whether any of it deserves attention is FINDINGS\' judgement.',
  ].join(' ');

  return finish({
    kind: SEARCH_KIND, id, title: `Build search at level ${level}`, summary,
    command: o.command ?? `bun scripts/balance.ts invest search${o.quick ? ' --quick' : ''}`,
    measured: all, seeds, tables, book, configId,
    notes: [
      `Sampling: ${pairwise ? 'STATS pairwiseCoverage over the seven choices (seed ' + seed + '), ' : ''}STATS latinSample of ${nSamples} (seed ${seed})${exhaustive ? `, every form and first lane of ${exhaustive}` : ''}, then ${climbs} hill climb(s) of up to ${steps} steps (${Number.isFinite(nbMax) ? nbMax : 'all'} neighbours a step, seeded).`,
      'Builds are build keys: points spent by the bots\' wish order (the form at 12, a second weapon from 8, its synergy at 20, the element from 14 along its first branch).',
      ...climbLog,
    ],
  });
}

const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
const slugKey = (key: string) => key.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
