// invest.keystones (owner: INVEST): the 24 element keystones. Each on a carrier at the level that gives exactly the
// seven element points of the shortest way to it (level 26), against the same carrier with its element's root only
// (no point spent) and with no element: the tactical effect in the situation it is meant for, the effect against
// unrelated enemies, the added threat eliminated per element point, the interplay with the gun's forms on a sample
// of carriers, and whether a branch is strictly dominated by another branch of the same element (STATS
// strictlyDominatedBranches). The full setting adds level 40 (14 points): one whole branch (13) or two keystones
// (7 + 7) per tower. Owner's brief 8.3, 10.5, 16.2, 18.1, 18.2.
//
// Browser-safe: a pure function of its options and the runner's results.
import { ELEMENT_IDS, PATHS, elementPointsAt, type ElementId, type WeaponId } from '../../../contract';
import { ELEMENTS, WEAPONS } from '../../../data';
import { marginalUpgradeEfficiency, strictlyDominatedBranches } from '../../stats';
import type { Scored } from '../../stats/types';
import type { BenchCell, BenchColumn, BenchRow, BenchTable, BenchmarkResult } from '../types';
import { benchId, finish, measureArms, ReproBook, round, slug, type Arm, type CommonOptions, type Runner } from './common';
import { comparisonCell, Grid, relativeCell, relativeColumns } from './grid';
import { allKeystones, carrierWithElement, elementCost, elementRanks } from './keys';
import { paceWave, SITUATION_IDS, situation, situationScenario } from './palette';

/** The situation each keystone is meant for: INVEST's reading of the branch's focus and the element's counters
 *  (src/rpg/data/elements). A hypothesis, shown as such; the game states no intended enemy for a keystone. */
export const KEYSTONE_INTENDED: Readonly<Record<string, readonly string[]>> = {
  'e:fire/chain-combustion': ['column'],
  'e:fire/scorched-earth': ['column'],
  'e:fire/firestorm': ['crowd'],
  'e:frost/crystalline-rupture': ['column'],
  'e:frost/permafrost': ['fast'],
  'e:frost/absolute-zero': ['fast'],
  'e:poison/pandemic': ['crowd'],
  'e:poison/toxic-rupture': ['column'],
  'e:poison/toxic-wasteland': ['armour'],
  'e:corrosion/armour-dissolution': ['armour'],
  'e:corrosion/acid-wasteland': ['armour'],
  'e:corrosion/structural-collapse': ['armour'],
  'e:electricity/supercharge': ['crowd'],
  'e:electricity/critical-overload': ['shield'],
  'e:electricity/lightning-field': ['shield'],
  'e:gravity/singularity': ['crowd'],
  'e:gravity/gravitational-collapse': ['column'],
  'e:gravity/temporal-well': ['fast'],
  'e:radiation/contagion': ['column'],
  'e:radiation/critical-mass': ['boss'],
  'e:radiation/nuclear-fallout': ['heal'],
  'e:void/oblivion': ['boss'],
  'e:void/void-collapse': ['armour'],
  'e:void/endless-rift': ['boss'],
};

export interface KeystoneOptions extends CommonOptions {
  elements?: ElementId[];
  /** Carriers: spec keys of forms (default: one form of each gun; quick: the Gatling only). The first is the main
   *  carrier of the keystone table; the others make the interplay table. */
  carriers?: string[];
  /** Situations every keystone is also run in, beside its intended one (default all; quick: column, armour,
   *  shield). */
  probes?: string[];
  /** Also the level-40 comparison: one whole branch or two keystones (default: on in the full setting). */
  level40?: boolean;
  /** Dominance tolerance in threat share (default 0.02: two percentage points). */
  tolerance?: number;
}

export const KEYSTONES_KIND = 'invest.keystones';
/** Level whose element points (7) pay exactly the shortest way to a keystone; 40 gives 14 (13 for a whole branch). */
export const KEYSTONE_LEVEL = 26;
export const FULL_CARRIERS = ['gunner/spec/rapid', 'cannon/spec/cluster', 'missile/spec/swarm', 'railgun/spec/mass', 'arc/spec/chain', 'beam/spec/sweep', 'plasma/spec/field'];
const QUICK_CARRIERS = ['gunner/spec/rapid'];
const QUICK_PROBES = ['column', 'armour', 'shield'];

const carrierName = (key: string) => {
  const [w, , f] = key.split('/') as [WeaponId, string, string];
  const p = PATHS[w]?.find((x) => x.id === f || x.keystone === f);
  return p ? `${WEAPONS[w].name} ${p.keystoneName}` : key;
};

export async function investKeystones(o: KeystoneOptions, runner: Runner): Promise<BenchmarkResult> {
  const elements = o.elements?.length ? o.elements : [...ELEMENT_IDS];
  const carriers = o.carriers?.length ? o.carriers : o.quick ? QUICK_CARRIERS : FULL_CARRIERS;
  const probes = o.probes?.length ? o.probes : o.quick ? QUICK_PROBES : [...SITUATION_IDS];
  const level40 = o.level40 ?? !o.quick;
  const tol = o.tolerance ?? 0.02;
  const seeds = o.seeds ?? [1, 2, 3];
  const configId = o.config?.id ?? 'production';
  const L = KEYSTONE_LEVEL, W = paceWave(L);
  const id = benchId([o.quick && 'quick', elements.length < ELEMENT_IDS.length && elements.join('-'), o.carriers?.length && carriers.map((c) => slug(c.replace('/spec/', '-'))).join('-'), o.probes?.length && probes.join('-'), configId !== 'production' && configId]);
  const book = new ReproBook(KEYSTONES_KIND, id, configId);
  const ks = allKeystones(elements);

  // situations per keystone: its intended ones and the probes; the element's root and the carrier without an element
  // in the union of those of its keystones
  const sitsOf = (node: string) => [...(KEYSTONE_INTENDED[node] ?? []), ...probes].filter((x, i, a) => a.indexOf(x) === i);
  const elementSits = (el: ElementId) => ks.filter((k) => k.element === el).flatMap((k) => sitsOf(k.node.id)).filter((x, i, a) => a.indexOf(x) === i);
  const allSits = elements.flatMap(elementSits).filter((x, i, a) => a.indexOf(x) === i);

  const arms: Arm[] = [];
  const addArm = (row: string, key: string, level: number, sid: string, label: string, ep: number) => {
    const sit = situation(sid);
    const sc = situationScenario(slug(`ik-${row}-${sid}`), sit, paceWave(level), [{ build: key, level }], `INVEST keystones: ${label} (${key}) at level ${level} against ${sit.label} of wave ${paceWave(level)}.`);
    arms.push({ row, situation: sid, scenario: sc, elementPointsSpent: ep });
  };
  const rowKey = (carrier: string, what: string, level: number) => slug(`${carrier.replace('/spec/', '-')}-${what}-l${level}`);
  for (const c of carriers) {
    for (const sid of allSits) addArm(rowKey(c, 'none', L), carrierWithElement(c, L, null), L, sid, `${carrierName(c)}, no element`, 0);
    for (const el of elements) {
      for (const sid of elementSits(el)) addArm(rowKey(c, `${el}-root`, L), carrierWithElement(c, L, el), L, sid, `${carrierName(c)} with ${ELEMENTS[el].name} (root only)`, 0);
      for (const k of ks.filter((x) => x.element === el)) {
        const er = elementRanks(el, [{ branch: k.branch, how: 'path' }]);
        for (const sid of sitsOf(k.node.id)) addArm(rowKey(c, `${el}-${k.branch}`, L), carrierWithElement(c, L, el, er), L, sid, `${carrierName(c)} with ${k.name} (7 points)`, elementCost(er));
      }
    }
  }
  // level 40, main carrier: each whole branch (13 points) and each pair of keystones (7 + 7)
  const L40 = 40;
  const plans40: { row: string; el: ElementId; label: string; plan: { branch: string; how: 'path' | 'full' }[] }[] = [];
  if (level40) {
    const c = carriers[0];
    for (const el of elements) {
      const br = ELEMENTS[el].branches.map((b) => b.id);
      plans40.push({ row: rowKey(c, `${el}-root`, L40), el, label: 'root only', plan: [] });
      for (const b of br) plans40.push({ row: rowKey(c, `${el}-${b}-full`, L40), el, label: `${b} whole branch`, plan: [{ branch: b, how: 'full' }] });
      for (let i = 0; i < br.length; i++) for (let j = i + 1; j < br.length; j++) plans40.push({ row: rowKey(c, `${el}-${br[i]}-${br[j]}`, L40), el, label: `${br[i]} and ${br[j]} keystones`, plan: [{ branch: br[i], how: 'path' }, { branch: br[j], how: 'path' }] });
    }
    for (const p of plans40) {
      const er = elementRanks(p.el, p.plan);
      for (const sid of probes) addArm(p.row, carrierWithElement(c, L40, p.el, er), L40, sid, `${carrierName(c)} with ${ELEMENTS[p.el].name}: ${p.label}`, elementCost(er));
    }
  }

  const measured = await measureArms(arms, { ...o, seeds }, runner, 'totals', book);
  const grid = new Grid(measured);
  const main = carriers[0];

  // the keystone table (main carrier)
  const cols: BenchColumn[] = [
    { key: 'element', label: 'element', provenance: 'measured', description: 'The element (game data).' },
    { key: 'branch', label: 'branch', provenance: 'measured', description: 'The branch whose keystone it is.' },
    { key: 'intended', label: 'intended', provenance: 'hypothesis', description: 'The situation INVEST reads the branch\'s focus and the element\'s counters as (KEYSTONE_INTENDED).' },
    { key: 'scenario', label: 'scenario', provenance: 'measured', description: 'The scenario of the keystone in its intended situation (in the result\'s scenarios).' },
    { key: 'reproduce', label: 'reproduce', provenance: 'measured', description: 'The command that runs the keystone in its intended situation again (first seed).' },
    { key: 'shareIntended', label: 'share intended', unit: 'share', provenance: 'derived', higherIsBetter: true, description: 'Threat share of the carrier with the keystone (7 points) in the intended situation.' },
    { key: 'rootIntended', label: 'root intended', unit: 'share', provenance: 'derived', higherIsBetter: true, description: 'The same carrier with the element\'s root only.' },
    { key: 'noneIntended', label: 'no element intended', unit: 'share', provenance: 'derived', higherIsBetter: true, description: 'The same carrier with no element.' },
    { key: 'gainIntended', label: 'gain intended', unit: 'share', provenance: 'derived', higherIsBetter: true, description: 'Keystone minus root in the intended situation, paired by seed (STATS comparePaired; verdict word).' },
    { key: 'gainUnrelated', label: 'gain unrelated', unit: 'share', provenance: 'derived', higherIsBetter: true, description: 'Keystone minus root, mean over the probe situations that are not intended.' },
    { key: 'threatPerPoint', label: 'threat per point', unit: 'threat', provenance: 'derived', higherIsBetter: true, description: 'Threat eliminated added over the root, per element point, in the intended situation (STATS marginalUpgradeEfficiency, paired).' },
    { key: 'damagePerPoint', label: 'damage per point', unit: 'damage', provenance: 'derived', higherIsBetter: true, description: 'Effective damage added over the root per element point, intended situation.' },
    { key: 'relIntended', label: 'rel intended', unit: 'x', provenance: 'derived', higherIsBetter: true, description: 'INTENDED: threat share of the keystone in its intended situation over the median of the keystones run in that situation on the same carrier (STATS relativeEffectiveness, seed by seed).' },
    { key: 'relUnrelated', label: 'rel unrelated', unit: 'x', provenance: 'derived', higherIsBetter: true, description: 'UNRELATED (neutral): the same over the probe situations that are not its intended one.' },
    ...relativeColumns(probes, 'the keystones on the same carrier'),
    { key: 'elementPoints', label: 'element points', unit: 'points', provenance: 'game', description: 'Element points the keystone path costs (the nodes\' own costs).' },
  ];
  // the keystones on the main carrier that were run in every one of these situations (the comparables)
  const ksRowsAt = (ss: readonly string[]) => ks.filter((k) => ss.every((x) => sitsOf(k.node.id).includes(x))).map((k) => rowKey(main, `${k.element}-${k.branch}`, L));
  const ksRows: BenchRow[] = ks.map((k) => {
    const row = rowKey(main, `${k.element}-${k.branch}`, L), root = rowKey(main, `${k.element}-root`, L), none = rowKey(main, 'none', L);
    const intended = [...(KEYSTONE_INTENDED[k.node.id] ?? [])];
    const unrelated = probes.filter((s) => !intended.includes(s));
    const m = grid.get(row, intended[0]);
    const ep = m?.arm.elementPointsSpent ?? 7;
    const eff = (metric: 'threatKilled' | 'effective'): BenchCell => {
      const a = grid.perSeed(row, intended, metric), b = grid.perSeed(root, intended, metric);
      if (!a.length || !b.length) return { value: null, note: 'not run' };
      const me = marginalUpgradeEfficiency({ performance: b, investment: { elementPoints: 0 } }, { performance: a, investment: { elementPoints: ep } }, { paired: true });
      const r = me.perDimension.elementPoints;
      return r.ok ? { value: round(r.value), verdict: me.gainComparison?.verdict, note: me.gainComparison?.reason, repro: grid.repro(row, intended) } : { value: null, note: r.message };
    };
    return {
      key: `${k.element}-${k.branch}`, label: k.name, group: k.element,
      cells: {
        element: k.element, branch: k.branch, intended: intended.join(', '),
        scenario: m?.arm.scenario.id ?? '', reproduce: m ? book.list[m.repro[0]].command : '',
        shareIntended: grid.cell(row, intended, 'threatShare'), rootIntended: grid.cell(root, intended, 'threatShare'), noneIntended: grid.cell(none, intended, 'threatShare'),
        gainIntended: comparisonCell(grid.compare(row, root, intended, 'threatShare'), grid.repro(row, intended)),
        gainUnrelated: comparisonCell(grid.compare(row, root, unrelated, 'threatShare'), grid.repro(row, unrelated)),
        threatPerPoint: eff('threatKilled'), damagePerPoint: eff('effective'),
        relIntended: relativeCell(grid, row, ksRowsAt(intended), intended),
        relUnrelated: relativeCell(grid, row, ksRowsAt(unrelated), unrelated),
        ...Object.fromEntries(probes.map((s) => [`rel:${s}`, relativeCell(grid, row, ksRowsAt([s]), [s])])),
        elementPoints: ep,
      },
    };
  });

  // dominance between the branches of one element (keystone path, main carrier), per situation of the probes
  const domCols: BenchColumn[] = [
    ...probes.map((s): BenchColumn => ({ key: `share:${s}`, label: s, unit: 'share', provenance: 'derived', higherIsBetter: true, description: `Threat share against ${situation(s).label}.` })),
    { key: 'dominatedBy', label: 'dominated by', provenance: 'derived', description: `Branches of the same element at least as good in every probe situation and better in one, beyond ${tol} of threat share (STATS strictlyDominatedBranches).` },
    { key: 'margin', label: 'smallest margin', unit: 'share', provenance: 'derived', description: 'The smallest advantage of the first dominating branch over the situations.' },
  ];
  const domRows = (level: number, rows: { row: string; el: ElementId; label: string; key: string }[]): BenchRow[] => {
    const scored: Scored[] = rows.map((r) => ({ id: r.row, group: r.el, scores: probes.map((s) => mean(grid.perSeed(r.row, [s], 'threatShare'))) }));
    const dom = strictlyDominatedBranches(scored, { tolerance: tol });
    return rows.map((r) => {
      const d = dom.find((x) => x.id === r.row);
      const cells: BenchRow['cells'] = {};
      for (const s of probes) cells[`share:${s}`] = grid.cell(r.row, [s], 'threatShare');
      cells.dominatedBy = d ? d.dominatedBy.map((x) => rows.find((y) => y.row === x)?.label ?? x).join(', ') : '';
      cells.margin = d ? round(d.margins[d.dominatedBy[0]].min) : null;
      return { key: r.key.endsWith(`-l${level}`) ? r.key : `${r.key}-l${level}`, label: r.label, group: r.el, cells };
    });
  };
  const dom26 = domRows(L, ks.map((k) => ({ row: rowKey(main, `${k.element}-${k.branch}`, L), el: k.element, label: k.name, key: `${k.element}-${k.branch}` })));

  const tables: BenchTable[] = [
    {
      id: 'keystones', title: `The ${ks.length} keystones on ${carrierName(main)} at level ${L} (7 element points)`, rowLabel: 'keystone', columns: cols, rows: ksRows,
      description: `One ${carrierName(main)} at level ${L} (its weapon points spent as its own key spends them) with the shortest way to the keystone (7 element points, every point the level gives), against the same carrier with the element's root only and with no element; enemies of wave ${W}. A share is threat eliminated over threat introduced; a gain is paired by seed. The intended situation is INVEST's reading (a hypothesis).`,
    },
    {
      id: 'branches', title: `Branches of one element against each other (keystone path, level ${L})`, rowLabel: 'keystone', view: 'heatmap', columns: domCols, rows: dom26,
      description: `Each branch's keystone path on the main carrier, by probe situation. "Dominated by" names branches of the same element that are at least as good in every probe situation and better in one by more than ${tol} of threat share. With few situations or seeds, dominance is weak evidence.`,
    },
  ];

  if (carriers.length > 1) {
    const cCols: BenchColumn[] = carriers.map((c) => ({ key: `gain:${c}`, label: carrierName(c), unit: 'share', provenance: 'derived', higherIsBetter: true, description: `Keystone minus root in the intended situation on ${carrierName(c)} (${c}), paired by seed.` }));
    tables.push({
      id: 'carriers', title: 'The keystones on different forms (interplay with the gun\'s forms)', rowLabel: 'keystone', view: 'heatmap', columns: cCols,
      rows: ks.map((k) => ({
        key: `${k.element}-${k.branch}`, label: k.name, group: k.element,
        cells: Object.fromEntries(carriers.map((c) => [`gain:${c}`, comparisonCell(grid.compare(rowKey(c, `${k.element}-${k.branch}`, L), rowKey(c, `${k.element}-root`, L), [...(KEYSTONE_INTENDED[k.node.id] ?? [])], 'threatShare'), grid.repro(rowKey(c, `${k.element}-${k.branch}`, L), [...(KEYSTONE_INTENDED[k.node.id] ?? [])]))])),
      })),
      description: `The gain of each keystone over its element's root, in its intended situation, on each carrier of the sample (one form of each gun, chosen to cover the deliveries: fast bullets, shells, homing missiles, piercing rails, chains, a beam, lobbed orbs that leave plasma fields). Same level ${L}, same seeds.`,
    });
  }

  if (plans40.length) {
    const c = carriers[0];
    const l40Cols: BenchColumn[] = [
      { key: 'plan', label: 'plan', provenance: 'measured', description: 'Where the 14 element points of level 40 go.' },
      { key: 'elementPoints', label: 'element points spent', unit: 'points', provenance: 'derived', description: 'The nodes\' own costs (a whole branch 13, two keystones 14).' },
      { key: 'shareAll', label: 'share, all probes', unit: 'share', provenance: 'derived', higherIsBetter: true, description: 'Threat share, mean over the probe situations.' },
      { key: 'vsRoot', label: 'vs root', unit: 'share', provenance: 'derived', higherIsBetter: true, description: 'Minus the root only at level 40, paired by seed.' },
      { key: 'threatPerPoint', label: 'threat per point', unit: 'threat', provenance: 'derived', higherIsBetter: true, description: 'Threat eliminated added over the root per element point spent, mean over the probes.' },
    ];
    const rows40: BenchRow[] = plans40.filter((p) => p.plan.length).map((p) => {
      const root = rowKey(c, `${p.el}-root`, L40);
      const er = elementRanks(p.el, p.plan);
      const ep = elementCost(er);
      const a = grid.perSeed(p.row, probes, 'threatKilled'), b = grid.perSeed(root, probes, 'threatKilled');
      const me = marginalUpgradeEfficiency({ performance: b, investment: { elementPoints: 0 } }, { performance: a, investment: { elementPoints: ep } }, { paired: true });
      const r = me.perDimension.elementPoints;
      return {
        key: p.row, label: `${ELEMENTS[p.el].name}: ${p.label}`, group: p.el,
        cells: {
          plan: p.label, elementPoints: ep, shareAll: grid.cell(p.row, probes, 'threatShare'),
          vsRoot: comparisonCell(grid.compare(p.row, root, probes, 'threatShare'), grid.repro(p.row, probes)),
          threatPerPoint: r.ok ? { value: round(r.value), verdict: me.gainComparison?.verdict } : { value: null, note: r.message },
        },
      };
    });
    tables.push({
      id: 'level40', title: `One whole branch or two keystones (level 40, ${elementPointsAt(40)} element points, ${carrierName(c)})`, rowLabel: 'plan', columns: l40Cols, rows: rows40,
      description: 'At level 40 a tower has 14 element points: one whole branch (13) or the shortest ways to two keystones (7 and 7). Each plan against the root only on the same carrier and seeds, over the probe situations.',
    });
    const branchRows = plans40.filter((p) => p.plan.length === 1).map((p) => ({ row: p.row, el: p.el, label: `${ELEMENTS[p.el].name} ${p.plan[0].branch} (whole)`, key: p.row }));
    tables.push({
      id: 'branches40', title: 'Whole branches of one element against each other (level 40)', rowLabel: 'branch', view: 'heatmap', columns: domCols, rows: domRows(L40, branchRows),
      description: `Each whole branch (13 points) on the main carrier at level 40, by probe situation; dominance as in the table of level ${L}.`,
    });
  }

  const gains = ksRows.map((r) => (r.cells.gainIntended as BenchCell).verdict);
  const domCount = dom26.filter((r) => r.cells.dominatedBy).length;
  const summary = [
    `${ks.length} element keystones, each the shortest way (7 element points) on ${carrierName(main)} at level ${L} against enemies of wave ${W}, in its intended situation and ${probes.length} probe situations, ${seeds.length} seeds; ${carriers.length} carrier(s).`,
    `In the intended situation ${gains.filter((g) => g === 'clearly-higher').length} keystones eliminated clearly more threat than the element's root alone, ${gains.filter((g) => g === 'clearly-lower').length} clearly less and ${gains.filter((g) => g === 'no-clear-difference').length} showed no clear difference (measured, paired by seed).`,
    `${domCount} of ${dom26.length} branch keystone paths were strictly dominated by another branch of the same element over the probe situations (tolerance ${tol} of threat share).`,
    'Intended situations are INVEST\'s reading of the branches (a hypothesis).',
  ].join(' ');

  return finish({
    kind: KEYSTONES_KIND, id, title: `The element keystones at equal element points (level ${L})`, summary,
    command: o.command ?? `bun scripts/balance.ts invest keystones${o.quick ? ' --quick' : ''}`,
    measured, seeds, tables, book, configId,
    notes: [
      'A keystone row is a ranks key: the carrier\'s weapon points as its own spec key spends them, then each node of the branch at its first rank up to the keystone (7 points).',
      'The root-only arm takes the element (its base effect) and spends no element point: the gain is what the seven points add.',
      'Cross-tower synergy potential (owner\'s brief 8.3) is SUPPORT\'s measurement (support.synergy), not repeated here.',
      'The runner\'s and the telemetry\'s own point counts include the free root node (one point more per tree); this table counts the nodes\' costs.',
      'Situation densities are INVEST\'s design (palette.ts); one tower per run, the gate held.',
    ],
  });
}

const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
