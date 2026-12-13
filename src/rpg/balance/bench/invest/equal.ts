// invest.equal (owner: INVEST): alternative defences under the same budget. The budget is given per dimension:
// gold (what the campaign's kills pay by a wave, plus the starting gold: the game's waveGold and START_GOLD), and the
// levels and points that gold or experience buy by the game's own rules (the price of the next tower from the game's
// quote, training at the game's rate for the wave, experience by the game's curve). No conversion rate of ours: where
// two alternatives differ in a dimension, the table shows both amounts. Owner's brief 3.2, 6.2 (equal investment),
// 10.5, 16.1.
//
// Families of alternatives:
//  - gold:        the same gold on many plain towers, on one trained tower (with and without an element), on two or
//                 four trained towers, and half on one trained tower and half on plain ones;
//  - experience:  two towers with the same total experience, spread evenly or concentrated on one;
//  - lanes:       one tower's points in one lane or spread over four (the same level);
//  - form timing: at the same level, the form taken at 12 (early) or every point still in the lanes (late).
//
// Browser-safe: the price quotes come from the game's own test fight (nothing simulated).
import { PATHS, type ElementId, type WeaponId } from '../../../contract';
import { ELEMENTS, WEAPONS } from '../../../data';
import { RULES } from '../../../data/rules';
import { createTestFight } from '../../../sim/fight';
import { START_GOLD, trainRate, waveGold, xpBetween } from '../../../sim/rules';
import { bestTile } from '../../scenario/build';
import type { TowerSpec } from '../../scenario/types';
import { perInvestment, ratio } from '../../stats';
import type { BenchCell, BenchColumn, BenchRow, BenchTable, BenchmarkResult } from '../types';
import { benchId, finish, measureArms, ReproBook, round, slug, type Arm, type CommonOptions, type Runner } from './common';
import { comparisonCell, Grid, relativeCell } from './grid';
import { formKey, lateFormKey, plainKey, ranksKey } from './keys';
import { investmentOf, type DefenceInvestment } from './measure';
import { densityAt, paceWave, situation, situationScenario } from './palette';

export interface EqualOptions extends CommonOptions {
  gun?: WeaponId;
  form?: string;
  element?: ElementId;
  /** The waves whose gold budget is spent (default 15; full: 10, 25, 40). */
  waves?: number[];
  /** An explicit gold budget instead of the campaign's (applies to every wave given). */
  budget?: number;
  /** Families to run (default all: gold, experience, lanes, timing). */
  families?: string[];
  situations?: string[];
}

export const EQUAL_KIND = 'invest.equal';
export const FAMILIES = ['gold', 'experience', 'lanes', 'timing'] as const;
const QUICK_SITUATIONS = ['column', 'armour', 'waves'];
const FULL_SITUATIONS = ['crowd', 'column', 'armour', 'shield', 'fast', 'mixed', 'waves'];

/** The gold the campaign's kills pay in waves 1 to `wave` if every enemy dies (the game's waveGold), plus the
 *  starting gold (START_GOLD). Derived from the game's own functions. */
export function campaignGold(wave: number): number {
  let g = START_GOLD;
  for (let w = 1; w <= wave; w++) g += waveGold(w);
  return Math.floor(g);
}

/** The price of the first `n` towers, from the game's own quote (a scratch test fight; nothing simulated). */
export function towerPrices(n: number): number[] {
  const f = createTestFight({ seed: 1, defaultTargeting: true });
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const q = f.placeQuote();
    if (!q.ok) break;
    out.push(q.cost);
    f.addGold(q.cost);
    const t = bestTile(f, 'gunner');
    if (!t) break;
    const p = f.place('gunner', t[0], t[1]);
    if (!p.ok) break;
  }
  return out;
}

/** Gold to train a new tower from level 1 to `level` at `wave` (the game's xpBetween and trainRate: the quote the
 *  runner reports for a level set free). */
export const trainingGold = (level: number, wave: number): number => (level <= 1 ? 0 : Math.ceil(xpBetween(1, 0, level) * trainRate(Math.max(1, wave))));

/** The highest level `gold` trains a new tower to at `wave`. */
export function levelFor(gold: number, wave: number): number {
  let L = 1;
  while (L < RULES.levelCap && trainingGold(L + 1, wave) <= gold) L++;
  return L;
}

/** The highest level `xp` experience reaches from level 1. */
export function levelForXp(xp: number): number {
  let L = 1;
  while (L < RULES.levelCap && xpBetween(1, 0, L + 1) <= xp) L++;
  return L;
}

/** One alternative: its towers and how it was made. */
export interface Alternative {
  id: string;
  label: string;
  towers: TowerSpec[];
  /** Gold of the budget it leaves unspent (gold family), else 0. */
  leftover: number;
  elementPointsSpent?: number;
}

/** The build a trained tower of the benchmark takes at a level: the form from 12 (with the element from 14 when
 *  asked), else every point in the lanes. */
function trainedKey(gun: WeaponId, form: string, level: number, element?: ElementId): string {
  if (level >= 12) return formKey(gun, form, element && level >= 14 ? `/el:${element}` : '');
  return plainKey(gun, level);
}

/** The alternatives of a gold budget at a wave. */
export function goldAlternatives(budget: number, wave: number, gun: WeaponId, form: string, element: ElementId): Alternative[] {
  const prices = towerPrices(30);
  const sum = (n: number) => prices.slice(0, n).reduce((a, b) => a + b, 0);
  const out: Alternative[] = [];
  let wide = 0;
  while (wide < prices.length && sum(wide + 1) <= budget) wide++;
  if (wide >= 1) out.push({ id: `wide-${wide}`, label: `${wide} plain towers at level 1`, towers: Array.from({ length: wide }, () => ({ build: `${gun}/base`, level: 1 })), leftover: budget - sum(wide) });
  for (const n of [1, 2, 4]) {
    if (sum(n) > budget) continue;
    const each = Math.floor((budget - sum(n)) / n);
    const L = levelFor(each, wave);
    const spent = sum(n) + n * trainingGold(L, wave);
    out.push({ id: `trained-${n}`, label: `${n} tower${n > 1 ? 's' : ''} trained to level ${L}`, towers: Array.from({ length: n }, () => ({ build: trainedKey(gun, form, L), level: L })), leftover: budget - spent });
    if (n === 1 && L >= 14) out.push({ id: 'trained-1-element', label: `1 tower trained to level ${L} with ${ELEMENTS[element].name}`, towers: [{ build: trainedKey(gun, form, L, element), level: L }], leftover: budget - spent });
  }
  // half the gold on one trained tower, the rest on plain towers
  const half = Math.floor(budget / 2);
  if (sum(1) <= half) {
    const L = levelFor(half - sum(1), wave);
    const spentTall = sum(1) + trainingGold(L, wave);
    let k = 0;
    while (k + 1 < prices.length && spentTall + prices.slice(1, k + 2).reduce((a, b) => a + b, 0) <= budget) k++;
    const spent = spentTall + prices.slice(1, k + 1).reduce((a, b) => a + b, 0);
    out.push({ id: 'mixed', label: `1 tower trained to level ${L} and ${k} plain towers`, towers: [{ build: trainedKey(gun, form, L), level: L }, ...Array.from({ length: k }, () => ({ build: `${gun}/base`, level: 1 }))], leftover: budget - spent });
  }
  return out;
}

/** Two towers with the same total experience (two towers at the paced level's experience), spread or concentrated. */
export function experienceAlternatives(wave: number, gun: WeaponId, form: string): Alternative[] {
  const Lp = Math.max(2, Math.round(paceLevelOf(wave)));
  const X = 2 * xpBetween(1, 0, Lp);
  const out: Alternative[] = [{ id: 'spread', label: `2 towers at level ${Lp}`, towers: [{ build: trainedKey(gun, form, Lp), level: Lp }, { build: trainedKey(gun, form, Lp), level: Lp }], leftover: 0 }];
  for (const share of [0.75, 1]) {
    const La = levelForXp(share * X);
    const Lb = levelForXp(X - xpBetween(1, 0, La));
    out.push({ id: `concentrated-${Math.round(share * 100)}`, label: `levels ${La} and ${Lb}`, towers: [{ build: trainedKey(gun, form, La), level: La }, { build: trainedKey(gun, form, Lb), level: Lb }], leftover: 0 });
  }
  return out;
}

/** One tower at level 10: its ten points in one lane or spread over the four. */
export function laneAlternatives(gun: WeaponId): Alternative[] {
  const mk = (id: string, label: string, ranks: Record<string, number>): Alternative => ({ id, label, towers: [{ build: ranksKey({ weapon: gun, ranks, secondary: null, element: null }), level: 10 }], leftover: 0 });
  return [
    mk('power-10', 'ten points in Power', { [`p:${gun}/power`]: 10 }),
    mk('speed-10', 'ten points in Speed', { [`p:${gun}/speed`]: 10 }),
    mk('spread-4', 'points spread over the four lanes (3, 3, 2, 2)', { [`p:${gun}/speed`]: 3, [`p:${gun}/power`]: 3, [`p:${gun}/reach`]: 2, [`p:${gun}/spread`]: 2 }),
  ];
}

/** At each level, the form taken at 12 against every point still in the lanes. */
export function timingAlternatives(gun: WeaponId, form: string, levels: number[]): Alternative[] {
  return levels.flatMap((L) => [
    { id: `early-${L}`, label: `form at level ${L}`, towers: [{ build: formKey(gun, form), level: L }], leftover: 0 },
    { id: `late-${L}`, label: `no form yet at level ${L} (lanes only)`, towers: [{ build: lateFormKey(gun, form, L), level: L }], leftover: 0 },
  ]);
}

/** The paced level at a wave (the game's PACE, the inverse of paceWave). */
function paceLevelOf(wave: number): number {
  let L = 1;
  while (L < RULES.levelCap && paceWave(L + 1) <= wave) L++;
  return L;
}

export async function investEqual(o: EqualOptions, runner: Runner): Promise<BenchmarkResult> {
  const gun = o.gun ?? 'gunner';
  const form = o.form ?? PATHS[gun][0].id;
  if (!PATHS[gun].some((p) => p.id === form || p.keystone === form)) throw new Error(`no form '${form}' for ${gun}`);
  const element = o.element ?? 'poison';
  const waves = o.waves?.length ? o.waves : o.quick ? [15] : [10, 25, 40];
  const families = o.families?.length ? o.families : [...FAMILIES];
  for (const f of families) if (!(FAMILIES as readonly string[]).includes(f)) throw new Error(`no family '${f}' (${FAMILIES.join(', ')})`);
  const sits = o.situations?.length ? o.situations : o.quick ? QUICK_SITUATIONS : FULL_SITUATIONS;
  const seeds = o.seeds ?? [1, 2, 3];
  const configId = o.config?.id ?? 'production';
  const id = benchId([o.quick && 'quick', gun, form, element, `w${waves.join('-')}`, o.budget && `b${o.budget}`, o.families?.length && families.join('-'), o.situations?.length && sits.join('-'), configId !== 'production' && configId]);
  const book = new ReproBook(EQUAL_KIND, id, configId);

  // the families, each at a wave
  const sets: { family: string; wave: number; title: string; budget: number | null; alts: Alternative[]; towers: number }[] = [];
  for (const W of waves) {
    const B = o.budget ?? campaignGold(W);
    // hand-made densities for a defence worth this gold: the budget over the gold of one tower at the paced level
    // (the game's price and training quote), so the mix stays a comparable load (palette.ts densityAt)
    const worth = B / (towerPrices(1)[0] + trainingGold(paceLevelOf(W), W));
    if (families.includes('gold')) sets.push({ family: 'gold', wave: W, budget: B, towers: worth, title: `${B} gold at wave ${W}${o.budget ? '' : ' (the campaign\'s kill gold of waves 1 to ' + W + ' and the starting gold)'}`, alts: goldAlternatives(B, W, gun, form, element) });
    if (families.includes('experience')) sets.push({ family: 'experience', wave: W, budget: null, towers: 2, title: `two towers, the experience of two towers at the paced level for wave ${W}`, alts: experienceAlternatives(W, gun, form) });
  }
  if (families.includes('lanes')) sets.push({ family: 'lanes', wave: paceWave(10), budget: null, towers: 1, title: `one tower at level 10 (wave ${paceWave(10)})`, alts: laneAlternatives(gun) });
  if (families.includes('timing')) {
    const levels = o.quick ? [16] : [12, 16, 20];
    for (const L of levels) sets.push({ family: 'timing', wave: paceWave(L), budget: null, towers: 1, title: `form or lanes at level ${L} (wave ${paceWave(L)})`, alts: timingAlternatives(gun, form, [L]) });
  }

  const arms: Arm[] = [];
  const rowId = (set: (typeof sets)[number], alt: Alternative) => slug(`${set.family}-w${set.wave}-${alt.id}`);
  for (const set of sets) for (const alt of set.alts) for (const sid of sits) {
    const sit = situation(sid);
    arms.push({
      row: rowId(set, alt), situation: sid, elementPointsSpent: alt.elementPointsSpent,
      scenario: situationScenario(slug(`ie-${gun}-${rowId(set, alt)}-${sid}`), sit, set.wave, alt.towers.map((t) => ({ ...t })), `INVEST equal investment (${set.family}): ${alt.label} (${alt.towers.map((t) => `${t.build} @${t.level}`).join(', ')}) against ${sit.label} of wave ${set.wave}.`, densityAt(set.wave, set.towers)),
    });
  }
  const measured = await measureArms(arms, { ...o, seeds }, runner, 'full', book);
  const grid = new Grid(measured);
  const inv = (row: string): DefenceInvestment => {
    const m = measured.find((x) => x.arm.row === row)!;
    return investmentOf(m.results[0], m.arm.scenario, m.arm.elementPointsSpent ?? 0);
  };

  const cols: BenchColumn[] = [
    { key: 'towers', label: 'towers', provenance: 'measured', description: 'The defence: build keys and levels (RUNNER\'s keys).' },
    { key: 'gold', label: 'gold', unit: 'gold', provenance: 'measured', description: 'Prices and training quotes as the runner reports them (the game\'s price for each tower in placing order, training at the game\'s rate for the wave).' },
    { key: 'leftover', label: 'gold left', unit: 'gold', provenance: 'derived', description: 'Budget minus what the alternative spends by the game\'s prices (gold family).' },
    { key: 'experience', label: 'experience', unit: 'xp', provenance: 'derived', description: 'Experience the levels stand for (the game\'s xpBetween), summed over the towers.' },
    { key: 'weaponPoints', label: 'weapon points', unit: 'points', provenance: 'derived', description: 'Points the levels give (one a level), summed.' },
    { key: 'elementPoints', label: 'element points', unit: 'points', provenance: 'derived', description: 'Element points the levels give (elementPointsAt), summed; an element is only used where the key names one.' },
    { key: 'pads', label: 'pads', unit: 'pads', provenance: 'measured', description: 'Tiles the defence stands on.' },
    ...sits.map((s): BenchColumn => ({ key: `threatShare:${s}`, label: s, unit: 'share', provenance: 'derived', higherIsBetter: true, description: `Threat eliminated over threat introduced against ${situation(s).label}.` })),
    { key: 'threat', label: 'threat eliminated', unit: 'threat', provenance: 'measured', higherIsBetter: true, description: 'Threat eliminated, mean over the situations.' },
    { key: 'effective', label: 'effective damage', unit: 'damage', provenance: 'measured', higherIsBetter: true, description: 'Shield and health removed (no overkill), mean over the situations.' },
    { key: 'escaped', label: 'escaped', unit: 'enemies', provenance: 'measured', higherIsBetter: false, description: 'Enemies that reached the gate, mean over the situations.' },
    { key: 'coverage', label: 'coverage', unit: 'share', provenance: 'derived', higherIsBetter: true, description: 'Share of the enemies\' time alive spent inside some tower\'s range (telemetry, sampled), mean over the situations.' },
    ...sits.map((s): BenchColumn => ({ key: `rel:${s}`, label: `rel ${s}`, unit: 'x', provenance: 'derived', higherIsBetter: true, description: `NEUTRAL: threat share against ${situation(s).label} over the median share of the family's alternatives (equal investment) in the same situation (STATS relativeEffectiveness, seed by seed; 1 is the median). No alternative has an intended situation.` })),
    { key: 'relNeutral', label: 'rel all', unit: 'x', provenance: 'derived', higherIsBetter: true, description: 'NEUTRAL: the same over the mean share of every situation.' },
    { key: 'vsFirst', label: 'vs first row', unit: 'share', provenance: 'derived', higherIsBetter: true, description: 'Threat share (mean over situations) minus that of the family\'s first alternative, paired by seed (STATS comparePaired; verdict word).' },
    { key: 'threatPerKGold', label: 'threat / 1000 gold', unit: 'threat', provenance: 'derived', higherIsBetter: true, description: 'Threat eliminated per 1000 gold (STATS perInvestment, one dimension).' },
    { key: 'threatPerKXp', label: 'threat / 1000 xp', unit: 'threat', provenance: 'derived', higherIsBetter: true, description: 'Threat eliminated per 1000 experience (no value when no level was bought).' },
    { key: 'threatPerPoint', label: 'threat / point', unit: 'threat', provenance: 'derived', higherIsBetter: true, description: 'Threat eliminated per weapon point.' },
    { key: 'threatPerPad', label: 'threat / pad', unit: 'threat', provenance: 'derived', higherIsBetter: true, description: 'Threat eliminated per pad.' },
    { key: 'damagePerGold', label: 'damage / gold', unit: 'damage', provenance: 'derived', higherIsBetter: true, description: 'Effective damage per gold.' },
  ];
  const val = (r: ReturnType<typeof ratio>): BenchCell | number => (r.ok ? round(r.value) : { value: null, note: r.message });
  const tables: BenchTable[] = sets.map((set) => {
    const first = rowId(set, set.alts[0]);
    const rows: BenchRow[] = set.alts.map((alt) => {
      const row = rowId(set, alt);
      const v = inv(row);
      const threat = mean(grid.perSeed(row, sits, 'threatKilled'));
      const dmg = mean(grid.perSeed(row, sits, 'effective'));
      const per = perInvestment(threat, { gold: v.gold / 1000, experience: v.experience / 1000, weaponPoints: v.weaponPoints, pads: v.pads });
      const cells: BenchRow['cells'] = {
        towers: alt.towers.map((t) => `${t.build} @${t.level}`).join(', '),
        gold: v.gold, leftover: set.family === 'gold' ? alt.leftover : null, experience: v.experience, weaponPoints: v.weaponPoints, elementPoints: v.elementPoints, pads: v.pads,
      };
      for (const s of sits) cells[`threatShare:${s}`] = grid.cell(row, [s], 'threatShare');
      cells.threat = grid.cell(row, sits, 'threatKilled');
      cells.effective = grid.cell(row, sits, 'effective', 5);
      cells.escaped = grid.cell(row, sits, 'escaped');
      cells.coverage = grid.cell(row, sits, 'coverage');
      const comps = set.alts.map((x) => rowId(set, x));
      for (const s of sits) cells[`rel:${s}`] = relativeCell(grid, row, comps, [s]);
      cells.relNeutral = relativeCell(grid, row, comps, sits);
      cells.vsFirst = row === first ? { value: null, note: 'the reference of this family' } : comparisonCell(grid.compare(row, first, sits, 'threatShare'), grid.repro(row, sits));
      cells.threatPerKGold = val(per.perDimension.gold);
      cells.threatPerKXp = val(per.perDimension.experience);
      cells.threatPerPoint = val(per.perDimension.weaponPoints);
      cells.threatPerPad = val(per.perDimension.pads);
      cells.damagePerGold = val(perInvestment(dmg, { gold: v.gold }).perDimension.gold);
      return { key: row, label: `${set.family} w${set.wave}: ${alt.label}`, group: set.family, cells };
    });
    return {
      id: slug(`${set.family}-w${set.wave}`), title: `${set.family}: ${set.title}`, rowLabel: 'alternative', columns: cols, rows,
      description: set.family === 'gold'
        ? `The same gold budget (${set.budget}) spent in different ways at wave ${set.wave}, levels bought by training at the game's rate for that wave and towers at the game's rising price. Gold, experience, points and pads are each shown: the alternatives are equal in gold only, and each figure per dimension is given separately.`
        : set.family === 'experience'
          ? `Two towers (the same pads and prices) with the same total experience, spread evenly or concentrated on one; the gold column is the game's training quote for that experience.`
          : set.family === 'lanes'
            ? 'One tower at level 10 (the same gold, experience and points): its ten points in one lane or spread over the four.'
            : 'One tower at the same level (the same gold, experience and points): the form taken at 12 with its upgrades, or every point still in the lanes (a form taken later).',
    };
  });

  // summary: facts only
  const lines: string[] = [];
  for (const t of tables) {
    const best = [...t.rows].sort((a, b) => num(b.cells.threat) - num(a.cells.threat))[0];
    lines.push(`${t.title}: most threat eliminated by "${best.label}" (${round(num(best.cells.threat), 3)} on average).`);
  }
  const summary = [
    `Alternative defences of ${WEAPONS[gun].name} towers (form ${form}${families.includes('gold') ? `, element ${element} where a trained tower reaches level 14` : ''}) under equal budgets, in ${sits.length} situations (${sits.join(', ')}), ${seeds.length} seeds.`,
    ...lines.slice(0, 6),
    'Each investment dimension is shown apart; nothing is merged.',
  ].join(' ');

  return finish({
    kind: EQUAL_KIND, id, title: `Equal investment: ${WEAPONS[gun].name}, waves ${waves.join(', ')}`, summary,
    command: o.command ?? `bun scripts/balance.ts invest equal --gun=${gun}${o.quick ? ' --quick' : ''}`,
    measured, seeds, tables, book, configId,
    notes: [
      'Gold budgets are the campaign\'s kill gold of waves 1 to W plus the starting gold (the game\'s waveGold and START_GOLD), unless --budget is given: a budget, never a conversion rate.',
      'Levels are set with the test control and reported at the game\'s training price for the wave (the runner\'s quote); placing follows the game\'s rising price in the order the towers are listed.',
      'Experience a tower would earn by fighting is not given: the gold family buys every level with gold; the experience family holds total experience equal instead.',
      'Hand-made situations send enemies of the wave at the density of one paced tower (palette.ts densityAt) times the defence\'s worth: for the gold family the budget over the gold of one tower at the paced level (the game\'s price and training quote), two for the experience family, one otherwise. The campaign situation sends the game\'s own waves, called early.',
      `The equal-investment comparisons use one gun (${gun}) and one form (${form}); --gun, --form and --element choose others.`,
      `Coverage is sampled by the telemetry (detail full).`,
    ],
  });
}

const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
const num = (c: unknown): number => (typeof c === 'number' ? c : c && typeof c === 'object' && typeof (c as BenchCell).value === 'number' ? ((c as BenchCell).value as number) : -Infinity);

