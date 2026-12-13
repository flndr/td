// invest.marginal (owner: INVEST): what each step adds for what it costs (owner's brief 16.2, 10.5), measured by
// simulation with and without the step at the same level: each step of a lane (a tower at level 10, the other points
// unspent), the form and each rank of its three upgrades (level 20, the lanes as the form's own key spends them), and
// each step of an element branch on a carrier at level 40 (the branch's earlier nodes at their first rank). A step
// costs points; the points come with levels, so the gold and experience of the level that brings a point are shown
// beside it, apart (never merged).
//
// Browser-safe: a pure function of its options and the runner's results.
import { ELEMENT_IDS, PATHS, WEAPON_IDS, type ElementId, type LaneId, type WeaponId } from '../../../contract';
import { ELEMENTS, WEAPONS } from '../../../data';
import { xpBetween } from '../../../sim/rules';
import { hashOf } from '../../run/hash';
import { marginalUpgradeEfficiency, perInvestment } from '../../stats';
import type { BenchCell, BenchColumn, BenchRow, BenchTable, BenchmarkResult } from '../types';
import { benchId, finish, measureArms, ReproBook, round, sampleCell, type Arm, type CommonOptions, type Runner } from './common';
import { comparisonCell, Grid } from './grid';
import { trainingGold } from './equal';
import { allocationOf, branchNodes, carrierWithElement, formKey, ranksKey, type Allocation } from './keys';
import { NODE_BY_ID } from '../../scenario/wish';
import { paceWave, situation, situationScenario } from './palette';

export interface MarginalOptions extends CommonOptions {
  guns?: WeaponId[];
  /** Forms (PATHS ids) of the upgrade steps (default every form of the guns; quick: the first form). */
  forms?: string[];
  elements?: ElementId[];
  /** The carrier of the element steps (default the Gatling). */
  carrier?: string;
  /** Kinds of step (default lanes, upgrades, element). */
  kinds?: ('lanes' | 'upgrades' | 'element')[];
  situations?: string[];
}

export const MARGINAL_KIND = 'invest.marginal';
const QUICK_SITUATIONS = ['column', 'armour'];
const FULL_SITUATIONS = ['crowd', 'column', 'armour', 'shield', 'fast'];
const LANE_LEVEL = 10, FORM_LEVEL = 20, ELEMENT_LEVEL = 40;

/** One step: the same tower with and without it. */
export interface Step {
  id: string;
  label: string;
  group: string;
  kind: 'lane' | 'form' | 'upgrade' | 'element';
  node: string;
  rank: number;
  level: number;
  without: string;
  with: string;
  /** Points the step costs, by pool. */
  weaponPoints: number;
  elementPoints: number;
}

const clone = (a: Allocation, ranks: Record<string, number>, element: ElementId | null = a.element): Allocation => ({ ...a, ranks: { ...ranks }, element });

/** The lane steps of a gun: rank k of each lane against rank k - 1 (level 10, the other points unspent). */
export function laneSteps(gun: WeaponId, ranks: readonly number[]): Step[] {
  const out: Step[] = [];
  for (const lane of ['speed', 'power', 'reach', 'spread'] as LaneId[]) for (const k of ranks) {
    const node = `p:${gun}/${lane}`;
    const a = (r: number) => ranksKey({ weapon: gun, ranks: r > 0 ? { [node]: r } : {}, secondary: null, element: null });
    out.push({ id: `${gun}-${lane}-${k}`, label: `${WEAPONS[gun].name} ${lane} step ${k}`, group: `${gun} lanes`, kind: 'lane', node, rank: k, level: LANE_LEVEL, without: a(k - 1), with: a(k), weaponPoints: 1, elementPoints: 0 });
  }
  return out;
}

/** The form and each rank of its upgrades (level 20, the lanes as the form's key spends them). */
export function formSteps(gun: WeaponId, form: string, upgradeRanks: readonly number[]): Step[] {
  const p = PATHS[gun].find((x) => x.id === form || x.keystone === form)!;
  const full = allocationOf(formKey(gun, p.id), FORM_LEVEL);
  const keystone = `p:${gun}/${p.keystone}`;
  const ups = WEAPONS[gun].primary.filter((n) => n.role === 'upgrade' && n.path === p.id).map((n) => n.id);
  const lanes: Record<string, number> = {};
  for (const [id, r] of Object.entries(full.ranks)) if (NODE_BY_ID.get(id)?.role === 'lane') lanes[id] = r;
  const key = (extra: Record<string, number>) => ranksKey(clone(full, { ...lanes, ...extra }));
  const out: Step[] = [{
    id: `${gun}-${p.id}-form`, label: `${WEAPONS[gun].name} ${p.keystoneName}: the form`, group: `${gun} ${p.id}`, kind: 'form', node: keystone, rank: 1, level: FORM_LEVEL,
    without: key({}), with: key({ [keystone]: 1 }), weaponPoints: NODE_BY_ID.get(keystone)!.cost[0], elementPoints: 0,
  }];
  for (const u of ups) for (const r of upgradeRanks) {
    const n = NODE_BY_ID.get(u)!;
    if (r > n.ranks.length) continue;
    out.push({
      id: `${gun}-${p.id}-${u.split('/')[1]}-${r}`, label: `${WEAPONS[gun].name} ${p.keystoneName}: ${n.name} rank ${r}`, group: `${gun} ${p.id}`, kind: 'upgrade', node: u, rank: r, level: FORM_LEVEL,
      without: key({ [keystone]: 1, ...(r > 1 ? { [u]: r - 1 } : {}) }), with: key({ [keystone]: 1, [u]: r }), weaponPoints: n.cost[r - 1], elementPoints: 0,
    });
  }
  return out;
}

/** Each step of each branch of an element on a carrier at level 40: node i at rank r with the branch's earlier nodes
 *  at their first rank, against the same with node i one rank lower (the first node's first rank against the root). */
export function elementSteps(carrier: string, el: ElementId, allRanks: boolean): Step[] {
  const out: Step[] = [];
  for (const b of ELEMENTS[el].branches) {
    const nodes = branchNodes(el, b.id);
    nodes.forEach((n, i) => {
      const prefix: Record<string, number> = {};
      for (const q of nodes.slice(0, i)) prefix[q.id] = 1;
      const ranks = allRanks ? n.ranks.map((_, k) => k + 1) : [1];
      for (const r of ranks) {
        const without = { ...prefix, ...(r > 1 ? { [n.id]: r - 1 } : {}) };
        out.push({
          id: `${el}-${b.id}-${n.id.split('/')[1]}-${r}`, label: `${ELEMENTS[el].name} ${b.name}: ${n.name}${n.ranks.length > 1 ? ` rank ${r}` : ''}`, group: `${carrier} ${el}`, kind: 'element', node: n.id, rank: r, level: ELEMENT_LEVEL,
          without: carrierWithElement(carrier, ELEMENT_LEVEL, el, without), with: carrierWithElement(carrier, ELEMENT_LEVEL, el, { ...prefix, [n.id]: r }), weaponPoints: 0, elementPoints: n.cost[r - 1],
        });
      }
    });
  }
  return out;
}

export async function investMarginal(o: MarginalOptions, runner: Runner): Promise<BenchmarkResult> {
  const guns = o.guns?.length ? o.guns : o.quick ? (['gunner'] as WeaponId[]) : [...WEAPON_IDS];
  const elements = o.elements?.length ? o.elements : o.quick ? (['poison'] as ElementId[]) : [...ELEMENT_IDS];
  const carrier = o.carrier ?? 'gunner/spec/rapid';
  const kinds = o.kinds?.length ? o.kinds : ['lanes', 'upgrades', 'element'];
  const sits = o.situations?.length ? o.situations : o.quick ? QUICK_SITUATIONS : FULL_SITUATIONS;
  const seeds = o.seeds ?? [1, 2, 3];
  const configId = o.config?.id ?? 'production';
  const id = benchId([o.quick && 'quick', o.guns?.length && guns.join('-'), o.forms?.length && o.forms.join('-'), o.elements?.length && elements.join('-'), o.kinds?.length && kinds.join('-'), o.situations?.length && sits.join('-'), configId !== 'production' && configId]);
  const book = new ReproBook(MARGINAL_KIND, id, configId);

  const steps: Step[] = [];
  if (kinds.includes('lanes')) for (const g of guns) steps.push(...laneSteps(g, o.quick ? [1, 5, 10] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]));
  if (kinds.includes('upgrades')) for (const g of guns) {
    const forms = PATHS[g].filter((p) => (o.forms?.length ? o.forms.includes(p.id) || o.forms.includes(p.keystone) : o.quick ? p === PATHS[g][0] : true));
    for (const f of forms) steps.push(...formSteps(g, f.id, o.quick ? [1] : [1, 2, 3]));
  }
  if (kinds.includes('element')) for (const el of elements) steps.push(...elementSteps(carrier, el, !o.quick));

  // one arm per distinct key and level (the "without" of a step is often the "with" of the step before)
  const arms: Arm[] = [];
  const seen = new Set<string>();
  const rowOf = (key: string, level: number) => `k${hashOf([key, level]).slice(0, 12)}`;
  for (const st of steps) for (const key of [st.without, st.with]) {
    const row = rowOf(key, st.level);
    if (seen.has(row)) continue;
    seen.add(row);
    for (const sid of sits) {
      const sit = situation(sid);
      arms.push({ row, situation: sid, scenario: situationScenario(`im-${row}-${sid}`, sit, paceWave(st.level), [{ build: key, level: st.level }], `INVEST marginal: ${key} at level ${st.level} against ${sit.label} of wave ${paceWave(st.level)}.`) });
    }
  }
  const measured = await measureArms(arms, { ...o, seeds }, runner, 'totals', book);
  const grid = new Grid(measured);

  const cols: BenchColumn[] = [
    { key: 'kind', label: 'kind', provenance: 'measured', description: 'lane, form, upgrade or element step.' },
    { key: 'with', label: 'build key with the step', provenance: 'measured', description: 'The tower with the step (the one without differs by this step only, its point left unspent).' },
    { key: 'level', label: 'level', provenance: 'measured', description: 'The level of both towers (the same gold and experience).' },
    { key: 'cost', label: 'points', unit: 'points', provenance: 'game', description: 'Points the step costs (weapon points, or element points for an element step), the node\'s own cost.' },
    { key: 'shareWithout', label: 'share without', unit: 'share', provenance: 'derived', higherIsBetter: true, description: 'Threat share without the step, mean over the situations.' },
    { key: 'gain', label: 'gain', unit: 'share', provenance: 'derived', higherIsBetter: true, description: 'Threat share with minus without, paired by seed (STATS comparePaired; verdict word).' },
    { key: 'efficiency', label: 'efficiency', unit: 'threat/point', provenance: 'derived', higherIsBetter: true, description: 'Gain per cost: threat eliminated added per point the step costs (weapon points, or element points for an element step), seed by seed, mean over the situations; verdict from STATS comparePaired of with against without.' },
    { key: 'gainShare', label: 'gain share', unit: 'share', provenance: 'derived', higherIsBetter: true, description: 'Threat eliminated added as a share of the threat eliminated without the step, seed by seed (no value on a seed where nothing was eliminated without it).' },
    { key: 'threatPerPoint', label: 'threat per point', unit: 'threat', provenance: 'derived', higherIsBetter: true, description: 'Threat eliminated added per point the step costs (STATS marginalUpgradeEfficiency, paired by seed; its verdict says whether the gain is clear).' },
    { key: 'damagePerPoint', label: 'damage per point', unit: 'damage', provenance: 'derived', higherIsBetter: true, description: 'Effective damage added per point.' },
    { key: 'levelGold', label: 'gold of its level', unit: 'gold', provenance: 'game', description: 'The game\'s training price, at the wave of the level, of the level that brings the point (two levels for an element point): what the point costs in gold when it is bought.' },
    { key: 'levelXp', label: 'experience of its level', unit: 'xp', provenance: 'derived', description: 'The experience of that level (or two), the game\'s curve.' },
    { key: 'threatPerKGold', label: 'threat per 1000 gold of its level', unit: 'threat', provenance: 'derived', higherIsBetter: true, description: 'The threat added over the gold of the level that brings the point (STATS perInvestment, one dimension).' },
  ];
  const rows: BenchRow[] = steps.map((st) => {
    const a = rowOf(st.with, st.level), b = rowOf(st.without, st.level);
    const cost = st.weaponPoints + st.elementPoints;
    const dim = st.elementPoints ? 'elementPoints' : 'weaponPoints';
    const me = (metric: 'threatKilled' | 'effective'): BenchCell => {
      const x = grid.perSeed(a, sits, metric), y = grid.perSeed(b, sits, metric);
      const r = marginalUpgradeEfficiency({ performance: y, investment: { [dim]: 0 } }, { performance: x, investment: { [dim]: cost } }, { paired: true });
      const v = r.perDimension[dim];
      return v.ok ? { value: round(v.value), verdict: r.gainComparison?.verdict, note: r.gainComparison?.reason, repro: grid.repro(a, sits) } : { value: null, note: v.message };
    };
    const ta = grid.perSeed(a, sits, 'threatKilled'), tb = grid.perSeed(b, sits, 'threatKilled');
    const efficiencyCell = (): BenchCell => {
      if (!ta.length || !tb.length || !cost) return { value: null, note: 'not run or no cost' };
      const c = sampleCell(ta.map((x, i) => (x - tb[i]) / cost), grid.repro(a, sits));
      const cmp = grid.compare(a, b, sits, 'threatKilled');
      return { ...c, verdict: cmp?.verdict, note: cmp?.reason };
    };
    const gainShareCell = (): BenchCell => {
      const v = ta.map((x, i) => (tb[i] > 0 ? (x - tb[i]) / tb[i] : null)).filter((x): x is number => x !== null);
      return v.length ? sampleCell(v, grid.repro(a, sits)) : { value: null, note: 'nothing eliminated without the step' };
    };
    const span = st.elementPoints ? 2 : 1;
    const W = paceWave(st.level);
    const levelGold = trainingGold(st.level, W) - trainingGold(st.level - span, W);
    const levelXp = Math.round(xpBetween(st.level - span, 0, st.level));
    const added = mean(grid.perSeed(a, sits, 'threatKilled')) - mean(grid.perSeed(b, sits, 'threatKilled'));
    const pk = perInvestment(Math.max(0, added), { gold: levelGold / 1000 }).perDimension.gold;
    return {
      key: st.id, label: st.label, group: st.group,
      cells: {
        kind: st.kind, with: st.with, level: st.level, cost,
        shareWithout: grid.cell(b, sits, 'threatShare'),
        gain: comparisonCell(grid.compare(a, b, sits, 'threatShare'), grid.repro(a, sits)),
        efficiency: efficiencyCell(), gainShare: gainShareCell(),
        threatPerPoint: me('threatKilled'), damagePerPoint: me('effective'),
        levelGold, levelXp,
        threatPerKGold: added <= 0 ? { value: null, note: 'no threat added' } : pk.ok ? round(pk.value) : { value: null, note: pk.message },
      },
    };
  });

  const byKind = (k: Step['kind']) => rows.filter((r) => r.cells.kind === k);
  const tables: BenchTable[] = [];
  const desc: Record<string, string> = {
    lane: `Each lane step of each gun: one tower at level ${LANE_LEVEL} with the lane at that rank against the same tower one rank lower (its other points unspent), enemies of wave ${paceWave(LANE_LEVEL)}.`,
    form: `The form itself: at level ${FORM_LEVEL}, the lanes as the form's own key spends them, with the form against without (its points unspent), enemies of wave ${paceWave(FORM_LEVEL)}.`,
    upgrade: `Each rank of each upgrade of a form: at level ${FORM_LEVEL} with the form and its lanes, the upgrade at that rank against one rank lower (the other upgrades unbought).`,
    element: `Each step of each element branch on ${carrier} at level ${ELEMENT_LEVEL}: the node at that rank with the branch's earlier nodes at their first rank, against one rank lower (the first node against the element's root alone), enemies of wave ${paceWave(ELEMENT_LEVEL)}.`,
  };
  for (const k of ['lane', 'form', 'upgrade', 'element'] as const) {
    const rs = byKind(k);
    if (rs.length) tables.push({ id: k, title: `Marginal value of ${k} steps`, rowLabel: 'step', columns: cols, rows: rs, view: 'bars', description: `${desc[k]} Measured over ${sits.join(', ')}, ${seeds.length} seeds; gains are paired by seed.` });
  }
  const clear = rows.filter((r) => (r.cells.gain as BenchCell).verdict === 'clearly-higher').length;
  const none = rows.filter((r) => (r.cells.gain as BenchCell).verdict === 'no-clear-difference').length;
  const lower = rows.filter((r) => (r.cells.gain as BenchCell).verdict === 'clearly-lower').length;
  const summary = [
    `${steps.length} single steps measured with and without, each at a fixed level (lanes at ${LANE_LEVEL}, forms and upgrades at ${FORM_LEVEL}, element steps at ${ELEMENT_LEVEL} on ${carrier}), in ${sits.length} situations (${sits.join(', ')}), ${seeds.length} seeds.`,
    `${clear} steps added threat eliminated clearly, ${none} showed no clear difference and ${lower} clearly lowered it (measured, paired by seed).`,
    'A step costs points; the gold and experience of the level that brings the point are shown beside it, apart.',
  ].join(' ');

  return finish({
    kind: MARGINAL_KIND, id, title: 'Marginal value of each step', summary,
    command: o.command ?? `bun scripts/balance.ts invest marginal${o.quick ? ' --quick' : ''}`,
    measured, seeds, tables, book, configId,
    notes: [
      'A step is measured at one build point; its value elsewhere (another level, other lanes bought) may differ.',
      'The tower without the step keeps the point unspent; the level, gold and experience are equal, so only points differ.',
      'Element steps follow the shortest way through the branch (each earlier node at its first rank).',
      `The quick setting samples lane ranks 1, 5 and 10, the first form of each gun with the first rank of its upgrades, and the first rank of each element node of one element.`,
    ],
  });
}

const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
