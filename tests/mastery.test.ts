// Tower Mastery tree model (src/mastery/model.ts): the node graph, the six rules of contract.ts (install prices
// by the number of lanes, tier prices by column, overdrive levels that become points), refunds, routes,
// following a plan, the share code, and the design data itself (rules, synergies, preset builds).
// The rule tests run on a fixed tree built here, so they hold whatever the design data says; the data tests run
// on the shipped data and name the preset and the node when something is wrong.
import { describe, expect, test } from 'bun:test';
import { FAMILY_ABILITIES, TIERS, type TierId } from '../src/data/abilities';
import { DEFAULT_MAX_LANES, spineId, synergyId, tierNodeId, type CoreText, type Grade, type MasteryId, type MasteryRules, type NodeId, type PairDef, type SynergyDef } from '../src/mastery/contract';
import { MASTERY_RULES, PRESET_BUILDS } from '../src/mastery/data/rules';
import { PAIRS, SYNERGIES } from '../src/mastery/data/synergies';
import type { MachineSheet, StatLine } from '../src/mastery/contract';
import { layoutTree, railPath } from '../src/mastery/layout';
import { changedKeys, changedOnly, diffSheets, lineTone, sheetKey } from '../src/mastery/sheet';
import {
  TREE, buildTree, buy, buyable, canBuy, canRefund, canonicalOrder, coreCount, cost, dataProblems, decode, encode, fit,
  installCost, itemSlots, lanesOf, lanesRun, levelCap, levelGold, levelGoldSum, machineName, machinePair, maxLanes, nextNode, pairOf, nodeLabel, overdriveAt, pointsAt, pointsLeft, pointsSpent, presetProblems,
  reasonText, refund, routeTo, spent, unlocked, validate, type MachineBuild, type Tree,
} from '../src/mastery/model';

// ---------- a fixed tree for the rule tests ----------
const core = (w: string): [CoreText, CoreText, CoreText, CoreText, CoreText, CoreText] =>
  [0, 1, 2, 3, 4, 5].map((g) => ({ name: `${w} core ${g + 1}`, line: `Grade ${g + 1}.` })) as [CoreText, CoreText, CoreText, CoreText, CoreText, CoreText];
const lane = (title: string) => ({ title, installs: `Installs ${title}.`, core: core(title) });
const RULES: MasteryRules = {
  machine: { name: 'Test Machine', line: 'For the tests.' },
  worldAges: [
    { id: 'industrial', name: 'Industrial Age', frame: 'Steam frame' },
    { id: 'modern', name: 'Modern Age', frame: 'Servo frame' },
    { id: 'future', name: 'Future', frame: 'Neural frame' },
  ],
  gradeAge: [0, 0, 1, 1, 2, 2],
  levelCapByWorldAge: [20, 40, 60],
  laneOrder: ['treasury', 'rally', 'shooter', 'marksman', 'bombard', 'plague', 'snare', 'storm'],
  // the general rules are tested on a tree that lets a machine run every lane; rule 4a has its own tree (T2) below
  maxLanes: 8,
  pointCap: 60,
  // install: the n-th lane costs n points; core[0] is unused; tiers by column II..VI
  cost: { install: [1, 2, 3, 4, 5, 6, 7, 8], core: [9, 2, 2, 2, 3, 3], tier: [1, 1, 2, 2, 3], synergy: [2, 3, 4] },
  levelGold: { base: 40, growth: 1.22 },
  perLevel: { damagePct: 4 },
  lanes: {
    shooter: lane('Gunner'), bombard: lane('Mortar'), snare: lane('Cryo'), treasury: lane('Mint'),
    marksman: lane('Rail'), rally: lane('Uplink'), plague: lane('Toxin'), storm: lane('Arc'),
  },
  text: { 'shooter.volley': { name: 'Twin Feed', line: 'More barrels.' }, 'shooter.volley.1': { name: 'Second Barrel' } },
};
const syn = (a: MasteryId, b: MasteryId, rank: 1 | 2 | 3, column: Grade): SynergyDef => ({
  id: synergyId(a, b, rank), a, b, rank, column, name: `${a}+${b} ${rank}`, line: 'A line.', rule: 'A rule.', numbers: {},
});
const SYN: SynergyDef[] = [
  syn('shooter', 'marksman', 1, 1), syn('shooter', 'marksman', 2, 3), syn('shooter', 'marksman', 3, 5),
  syn('snare', 'storm', 1, 3),
  syn('rally', 'storm', 1, 1),       // two lanes that are not next to each other
];
const PAIR_DEFS: PairDef[] = [{ a: 'shooter', b: 'marksman', name: 'Railgunner', line: 'Bullets mark, the rail kills.', fantasy: 'A. B.' }];
const T: Tree = buildTree(RULES, SYN, PAIR_DEFS);
/** The same tree under the shipped ruling: a machine runs two masteries at most. */
const T2: Tree = buildTree({ ...RULES, maxLanes: undefined }, SYN, PAIR_DEFS);
const S = (m: MasteryId, g: number): NodeId => spineId(m, g as Grade);
const tn = (t: TierId): NodeId => tierNodeId(t);
const mk = (level: number, worldAge: number, nodes: NodeId[] = []): MachineBuild => ({ level, worldAge, nodes });
/** Buys in order and fails loudly when a step is not allowed. */
function buyAll(b: MachineBuild, ids: NodeId[], tree: Tree = T): MachineBuild {
  let cur = b;
  for (const id of ids) {
    const next = buy(cur, id, tree);
    if (!next) throw new Error(`cannot buy ${id}: ${canBuy(cur, id, tree).reasons.map((r) => reasonText(r, tree)).join('; ')}`);
    cur = next;
  }
  return cur;
}
const texts = (b: MachineBuild, id: NodeId, tree: Tree = T): string[] => canBuy(b, id, tree).reasons.map((r) => reasonText(r, tree));

describe('the node graph', () => {
  test('48 core nodes, 111 tiers, and the synergies in the data', () => {
    const count = (tree: Tree, kind: string): number => tree.list.filter((n) => n.kind === kind).length;
    for (const [tree, syns] of [[T, SYN], [TREE, SYNERGIES]] as const) {
      expect(count(tree, 'core')).toBe(48);
      expect(count(tree, 'tier')).toBe(111);
      expect(count(tree, 'synergy')).toBe(syns.length);
      expect(tree.list.length).toBe(159 + syns.length);
      expect(Object.keys(tree.nodes).length).toBe(tree.list.length);
      expect(tree.lanes.map((l) => l.id)).toEqual([...tree.rules.laneOrder]);
    }
    expect(Object.keys(TIERS).length).toBe(111);
  });

  test('every tier of the game is a node, in the column the contract gives it; every path ends in the last column', () => {
    for (const tree of [T, TREE]) {
      for (const l of tree.lanes) {
        expect(l.paths.length).toBe(3);
        for (const p of l.paths) {
          const n = FAMILY_ABILITIES[l.id].paths[p.ix].tiers.length;
          expect(p.tiers.length).toBe(n);
          p.tiers.forEach((t, i) => {
            expect(t.column as number).toBe(6 - n + (i + 1) - 1);
            expect(t.tier).toBe(i + 1);
            expect(t.id).toBe(tierNodeId(FAMILY_ABILITIES[l.id].paths[p.ix].tiers[i]));
          });
          expect(p.tiers[n - 1].column).toBe(5);
          expect(p.tiers[n - 1].last).toBe(true);
        }
      }
    }
  });

  test('costs come from the rules: core by grade, tier by its column, synergy by rank', () => {
    const b = mk(60, 2);
    expect(cost(b, S('shooter', 4), T)).toBe(3);
    expect(cost(b, S('shooter', 1), T)).toBe(2);
    expect(cost(b, tn('shooter.volley.1'), T)).toBe(1);   // column II
    expect(cost(b, tn('shooter.volley.3'), T)).toBe(2);   // column IV
    expect(cost(b, tn('shooter.volley.5'), T)).toBe(3);   // column VI
    // short paths pay by column too: the first Storm tier sits in column IV, the first Plague tier in column III
    expect(cost(b, tn('storm.fork.1'), T)).toBe(2);
    expect(cost(b, tn('storm.fork.3'), T)).toBe(3);
    expect(cost(b, tn('plague.carrier.1'), T)).toBe(1);
    expect(cost(b, synergyId('shooter', 'marksman', 3), T)).toBe(4);
    expect(cost(b, 'spine:nobody:0' as NodeId, T)).toBe(0);
    for (const tree of [T, TREE]) {
      const r = tree.rules;
      for (const n of tree.list) {
        const want = n.kind === 'core' ? (n.install ? installCost(0, r) : r.cost.core[n.grade]) : n.kind === 'tier' ? r.cost.tier[n.column - 1] : r.cost.synergy[n.rank - 1];
        expect(n.baseCost).toBe(want);
        if (n.kind === 'core') expect(n.install).toBe(n.grade === 0);
        if (n.kind === 'tier') expect(n.column).toBeGreaterThanOrEqual(1);
      }
      // the whole tree: every fixed price, and all eight lanes installed
      const fixed = tree.list.reduce((sum, n) => sum + (n.kind === 'core' && n.install ? 0 : n.baseCost), 0);
      const allInstalls = tree.lanes.reduce((sum, _l, i) => sum + installCost(i, r), 0);
      expect(tree.totalCost).toBe(fixed + allInstalls);
      expect(tree.lanes.reduce((sum, l) => sum + l.cost, 0) + tree.synergies.reduce((sum, n) => sum + n.baseCost, 0) + allInstalls).toBe(tree.totalCost);
      // buying every node of the tree's fixed order spends exactly the tree's total
      expect(spent({ level: 0, worldAge: 0, nodes: tree.list.map((n) => n.id) }, tree)).toBe(tree.totalCost);
    }
  });

  test('texts: lane titles and core names from the rules, tier texts from the game data unless the rules override them', () => {
    expect(T.lane.shooter.title).toBe('Gunner');
    expect(T.nodes[S('shooter', 2)].name).toBe('Gunner core 3');
    expect(T.lane.shooter.paths[0].name).toBe('Twin Feed');
    expect(T.lane.shooter.paths[0].identity).toBe('More barrels.');
    expect(T.lane.shooter.paths[1].name).toBe(FAMILY_ABILITIES.shooter.paths[1].name);
    expect(T.nodes[tn('shooter.volley.1')].name).toBe('Second Barrel');
    expect(T.nodes[tn('shooter.volley.1')].line).toBe(TIERS['shooter.volley.1'].line);
    expect(T.nodes[tn('shooter.volley.2')].name).toBe(TIERS['shooter.volley.2'].name);
    expect(T.nodes[tn('shooter.volley.2')].rule).toBe(TIERS['shooter.volley.2'].rule);
  });

  test('the fixed order of the tree is a legal buying order', () => {
    for (const tree of [T, TREE]) {
      const seen = new Set<string>();
      for (const n of tree.list) {
        for (const r of n.requires) expect(seen.has(r)).toBe(true);
        seen.add(n.id);
      }
    }
  });
});

describe('rule 1 and rule 6: levels, points, overdrive', () => {
  test('a level gives one point, up to the cap of the world age', () => {
    expect(levelCap(0, RULES)).toBe(20);
    expect(levelCap(1, RULES)).toBe(40);
    expect(levelCap(2, RULES)).toBe(60);
    expect(levelCap(9, RULES)).toBe(60);
    expect(pointsAt(0, 0, RULES)).toBe(0);
    expect(pointsAt(7, 0, RULES)).toBe(7);
    expect(pointsAt(20, 0, RULES)).toBe(20);
    expect(pointsLeft(mk(7, 0), T)).toBe(7);
  });

  test('levels above the cap are overdrive: no point, and the price keeps rising', () => {
    expect(pointsAt(25, 0, RULES)).toBe(20);
    expect(overdriveAt(25, 0, RULES)).toBe(5);
    expect(overdriveAt(25, 1, RULES)).toBe(0);
    expect(pointsAt(25, 1, RULES)).toBe(25);
    expect(pointsAt(80, 2, RULES)).toBe(60);
    expect(overdriveAt(80, 2, RULES)).toBe(20);
    expect(levelGold(1, RULES)).toBe(40);
    expect(levelGold(2, RULES)).toBe(Math.round(40 * 1.22));
    expect(levelGold(21, RULES)).toBeGreaterThan(levelGold(20, RULES));
    expect(levelGold(61, RULES)).toBeGreaterThan(levelGold(60, RULES));
    expect(levelGoldSum(0, 3, RULES)).toBe(levelGold(1, RULES) + levelGold(2, RULES) + levelGold(3, RULES));
    expect(levelGoldSum(20, 22, RULES)).toBe(levelGold(21, RULES) + levelGold(22, RULES));
    // an overdrive level buys nothing in the tree
    const full = buyAll(mk(20, 0), [S('shooter', 0), S('shooter', 1), S('marksman', 0), S('marksman', 1), S('bombard', 0), S('bombard', 1), S('snare', 0), S('snare', 1),
      tn('shooter.volley.1'), tn('shooter.hailstorm.1')]);
    expect(pointsLeft(full, T)).toBe(0);
    expect(buyable({ ...full, level: 30 }, S('treasury', 0), T)).toBe(false);
    // the next age raises the cap: the ten levels bought as overdrive hand over their points
    expect(pointsLeft({ ...full, level: 30 }, T)).toBe(0);
    expect(pointsLeft({ ...full, level: 30, worldAge: 1 }, T)).toBe(10);
    expect(buyable({ ...full, level: 30, worldAge: 1 }, S('treasury', 0), T)).toBe(true);
  });

  test('points are min(level, the level cap of the world age, pointCap)', () => {
    const high: MasteryRules = { ...RULES, levelCapByWorldAge: [20, 40, 80] };
    expect(levelCap(2, high)).toBe(60);
    expect(pointsAt(70, 2, high)).toBe(60);
    expect(overdriveAt(70, 2, high)).toBe(10);
    expect(pointsAt(70, 1, high)).toBe(40);
    expect(pointsAt(3.9, 0, RULES)).toBe(3);
    expect(pointsAt(-2, 0, RULES)).toBe(0);
  });

  test('points spent: in total, per lane, and on synergies', () => {
    const b = buyAll(mk(20, 0), [S('shooter', 0), S('shooter', 1), S('marksman', 0), S('marksman', 1), tn('shooter.volley.1'), synergyId('shooter', 'marksman', 1)]);
    const p = pointsSpent(b, T);
    expect(p.total).toBe(1 + 2 + 2 + 2 + 1 + 2);
    expect(p.lanes.shooter).toBe(4);
    expect(p.lanes.marksman).toBe(4);   // its install was the machine's second: 2 points
    expect(p.installed).toBe(2);
    expect(p.lanes.storm).toBe(0);
    expect(p.synergies).toBe(2);
    expect(spent(b, T)).toBe(p.total);
    expect(pointsLeft(b, T)).toBe(20 - p.total);
    expect(coreCount(b, 'shooter')).toBe(2);
    expect(coreCount(b, 'storm')).toBe(0);
  });
});

describe('rule 2: core nodes chain and are gated by the world age', () => {
  test('a core node needs the one before it', () => {
    const b = mk(20, 2);
    expect(canBuy(b, S('shooter', 0), T).ok).toBe(true);
    expect(texts(b, S('shooter', 1))).toEqual(['Needs Core I of Gunner']);
    expect(texts(b, S('shooter', 3))).toEqual(['Needs Core III of Gunner']);
    const b1 = buyAll(b, [S('shooter', 0)]);
    expect(canBuy(b1, S('shooter', 1), T).ok).toBe(true);
    expect(texts(b1, S('shooter', 0))).toEqual(['Already installed']);
  });

  test('a grade column opens with its world age', () => {
    const b = buyAll(mk(20, 0), [S('shooter', 0), S('shooter', 1)]);
    expect(texts(b, S('shooter', 2))).toEqual(['The world must reach the Modern Age']);
    expect(unlocked(b, S('shooter', 2), T)).toBe(false);
    expect(canBuy({ ...b, worldAge: 1 }, S('shooter', 2), T).ok).toBe(true);
    const b3 = buyAll({ ...b, worldAge: 1 }, [S('shooter', 2), S('shooter', 3)]);
    expect(texts(b3, S('shooter', 4))).toEqual(['The world must reach the Future']);
    expect(canBuy({ ...b3, worldAge: 2 }, S('shooter', 4), T).ok).toBe(true);
  });

  test('points: a node needs its cost', () => {
    const b = buyAll(mk(2, 0), [S('shooter', 0)]);
    expect(texts(b, S('shooter', 1))).toEqual(['Needs 2 points, you have 1']);
    expect(texts(mk(0, 0), S('shooter', 0))).toEqual(['Needs 1 point, you have 0']);
    expect(buy(b, S('shooter', 1), T)).toBeNull();
    expect(canBuy({ ...b, level: 3 }, S('shooter', 1), T).ok).toBe(true);
    // every reason at once, world age first
    expect(texts(mk(0, 0), S('shooter', 2))).toEqual(['The world must reach the Modern Age', 'Needs Core II of Gunner', 'Needs 2 points, you have 0']);
  });

  test('a machine can run several masteries at once', () => {
    const b = buyAll(mk(36, 1), T.lanes.map((l) => l.core[0].id));
    expect(b.nodes.length).toBe(8);
    expect(lanesRun(b, T)).toBe(8);
    expect(pointsLeft(b, T)).toBe(0);   // 1 + 2 + ... + 8
  });
});

describe('rule 2: install prices', () => {
  test("a lane's first core node costs install[lanes the machine already runs]", () => {
    let b = mk(40, 1);
    expect(cost(b, S('shooter', 0), T)).toBe(1);
    expect(cost(b, S('storm', 0), T)).toBe(1);
    b = buyAll(b, [S('storm', 0)]);
    expect(spent(b, T)).toBe(1);
    expect(cost(b, S('shooter', 0), T)).toBe(2);   // the 2nd lane
    expect(cost(b, S('rally', 0), T)).toBe(2);
    b = buyAll(b, [S('shooter', 0)]);
    expect(spent(b, T)).toBe(3);
    expect(cost(b, S('rally', 0), T)).toBe(3);     // the 3rd lane
    // the price is part of the reason when points are short
    const tight = { ...b, level: 5 };
    expect(texts(tight, S('rally', 0))).toEqual(['Needs 3 points, you have 2']);
    expect(buyable(tight, S('rally', 0), T)).toBe(false);
    expect(buyable({ ...tight, level: 6 }, S('rally', 0), T)).toBe(true);
    // other nodes keep their price whatever the machine runs
    expect(cost(b, S('rally', 1), T)).toBe(2);
    expect(cost(b, tn('shooter.volley.1'), T)).toBe(1);
  });

  test('installs are counted, not remembered: any order costs the same, and a refund gives back the last price', () => {
    const one = buyAll(mk(40, 1), [S('shooter', 0), S('marksman', 0), S('bombard', 0)]);
    const two = buyAll(mk(40, 1), [S('bombard', 0), S('shooter', 0), S('marksman', 0)]);
    expect(spent(one, T)).toBe(1 + 2 + 3);
    expect(spent(two, T)).toBe(spent(one, T));
    // owned: the price shown is what a refund gives back, install[lanes - 1], whichever lane it is
    for (const m of ['shooter', 'marksman', 'bombard'] as const) {
      expect(cost(one, S(m, 0), T)).toBe(3);
      const r = refund(one, S(m, 0), T)!;
      expect(spent(r, T)).toBe(1 + 2);
      expect(pointsLeft(r, T)).toBe(pointsLeft(one, T) + 3);
    }
    // per lane, the install prices follow the order the machine took its lanes in
    expect(pointsSpent(one, T).lanes).toMatchObject({ shooter: 1, marksman: 2, bombard: 3 });
    expect(pointsSpent(two, T).lanes).toMatchObject({ bombard: 1, shooter: 2, marksman: 3 });
    expect(pointsSpent(refund(one, S('shooter', 0), T)!, T).lanes).toMatchObject({ shooter: 0, marksman: 1, bombard: 2 });
  });

  test('a route that installs two lanes pays both prices in turn', () => {
    const s1 = synergyId('shooter', 'marksman', 1);
    const fresh = routeTo(mk(40, 1), s1, T);
    expect(fresh.nodes).toEqual([S('shooter', 0), S('shooter', 1), S('marksman', 0), S('marksman', 1), s1]);
    expect(fresh.cost).toBe(1 + 2 + 2 + 2 + 2);
    const busy = buyAll(mk(40, 1), [S('storm', 0), S('snare', 0)]);
    const r = routeTo(busy, s1, T);
    expect(r.cost).toBe(3 + 2 + 4 + 2 + 2);
    expect(spent(buyAll(busy, [...r.nodes]), T)).toBe(spent(busy, T) + r.cost);
    // validate counts the same way
    expect(validate(mk(9, 0, [...fresh.nodes]), T).ok).toBe(true);
    expect(validate(mk(8, 0, [...fresh.nodes]), T).errors[0].text).toContain('spent 9 points, but level 8');
  });
});

describe('rule 3: a tier needs the tier before it and the core node of its column', () => {
  test('first tier of a five-tier path sits in column II and needs Core II', () => {
    const b = buyAll(mk(20, 2), [S('shooter', 0)]);
    expect(T.nodes[tn('shooter.volley.1')].column).toBe(1);
    expect(texts(b, tn('shooter.volley.1'))).toEqual(['Needs Core II of Gunner']);
    const b2 = buyAll(b, [S('shooter', 1)]);
    expect(canBuy(b2, tn('shooter.volley.1'), T).ok).toBe(true);
  });

  test('a later tier needs both', () => {
    const b = buyAll(mk(20, 2), [S('shooter', 0), S('shooter', 1), tn('shooter.volley.1')]);
    expect(texts(b, tn('shooter.volley.2'))).toEqual(['Needs Core III of Gunner']);
    expect(texts(b, tn('shooter.volley.3'))).toEqual(['Needs Triple Shot', 'Needs Core IV of Gunner']);
    const b2 = buyAll(b, [S('shooter', 2)]);
    expect(canBuy(b2, tn('shooter.volley.2'), T).ok).toBe(true);
    // the core node alone is not enough: the tier before is missing
    const c = buyAll(mk(20, 2), [S('shooter', 0), S('shooter', 1), S('shooter', 2)]);
    expect(texts(c, tn('shooter.volley.2'))).toEqual(['Needs Second Barrel']);
  });

  test('short paths start later: Storm tiers sit in columns IV to VI, Plague tiers in III to VI', () => {
    expect(T.lane.storm.paths[0].tiers.map((t) => t.column)).toEqual([3, 4, 5]);
    expect(T.lane.plague.paths[0].tiers.map((t) => t.column)).toEqual([2, 3, 4, 5]);
    const b = buyAll(mk(20, 2), [S('storm', 0), S('storm', 1), S('storm', 2)]);
    expect(texts(b, tn('storm.fork.1'))).toEqual(['Needs Core IV of Arc']);
    expect(canBuy(buyAll(b, [S('storm', 3)]), tn('storm.fork.1'), T).ok).toBe(true);
  });

  test('a tier in a column of a later age says so', () => {
    const b = buyAll(mk(20, 0), [S('shooter', 0), S('shooter', 1), tn('shooter.volley.1')]);
    expect(texts(b, tn('shooter.volley.2'))).toEqual(['The world must reach the Modern Age', 'Needs Core III of Gunner']);
  });
});

describe('rule 4: a synergy needs both core nodes of its column and the rank below it', () => {
  const s1 = synergyId('shooter', 'marksman', 1), s2 = synergyId('shooter', 'marksman', 2), s3 = synergyId('shooter', 'marksman', 3);
  test('both lanes', () => {
    const b = buyAll(mk(20, 2), [S('shooter', 0), S('shooter', 1)]);
    expect(texts(b, s1)).toEqual(['Needs Core II of Rail']);
    const b2 = buyAll(b, [S('marksman', 0)]);
    expect(texts(b2, s1)).toEqual(['Needs Core II of Rail']);
    const b3 = buyAll(b2, [S('marksman', 1)]);
    expect(canBuy(b3, s1, T).ok).toBe(true);
    expect(texts(buyAll(mk(20, 2), [S('marksman', 0), S('marksman', 1)]), s1)).toEqual(['Needs Core II of Gunner']);
  });
  test('the rank below', () => {
    const cores = [0, 1, 2, 3].flatMap((g) => [S('shooter', g), S('marksman', g)]);
    const b = buyAll(mk(40, 2), cores);
    expect(texts(b, s2)).toEqual([`Needs ${T.nodes[s1].name}`]);
    const b2 = buyAll(b, [s1]);
    expect(canBuy(b2, s2, T).ok).toBe(true);
    expect(texts(b2, s3)).toEqual(['Needs Core VI of Gunner', 'Needs Core VI of Rail', `Needs ${T.nodes[s2].name}`]);
  });
  test('a synergy belongs to two different lanes, any two, the earlier lane first', () => {
    expect(T.synergies.some((s) => T.lane[s.laneB].index > T.lane[s.lane].index + 1)).toBe(true);
    const far = synergyId('rally', 'storm', 1);
    expect(texts(buyAll(mk(20, 2), [S('rally', 0), S('rally', 1)]), far)).toEqual(['Needs Core II of Arc']);
    expect(canBuy(buyAll(mk(20, 2), [S('rally', 0), S('rally', 1), S('storm', 0), S('storm', 1)]), far, T).ok).toBe(true);
    for (const tree of [T, TREE]) for (const s of tree.synergies) {
      expect(tree.lane[s.laneB].index).toBeGreaterThan(tree.lane[s.lane].index);
      expect(s.requires).toContain(spineId(s.lane, s.column));
      expect(s.requires).toContain(spineId(s.laneB, s.column));
      if (s.rank > 1) expect(s.requires).toContain(synergyId(s.lane, s.laneB, (s.rank - 1) as 1 | 2));
    }
  });
});

describe('rule 4a: a machine runs two masteries at most', () => {
  test('a third lane cannot be installed, and the reason names the two it runs', () => {
    expect(maxLanes(T2.rules)).toBe(DEFAULT_MAX_LANES);
    expect(maxLanes(RULES)).toBe(8);
    const one = buyAll(mk(20, 0), [S('snare', 0)], T2);
    expect(canBuy(one, S('bombard', 0), T2).ok).toBe(true);
    const two = buyAll(one, [S('bombard', 0)], T2);
    expect(lanesOf(two, T2)).toEqual(['snare', 'bombard']);
    expect(texts(two, S('shooter', 0), T2)).toEqual(['This machine already runs two masteries: Cryo and Mortar']);
    expect(unlocked(two, S('shooter', 0), T2)).toBe(false);
    expect(buyable(two, S('shooter', 0), T2)).toBe(false);
    expect(buy(two, S('shooter', 0), T2)).toBeNull();
    // the two it runs go on as before
    expect(canBuy(two, S('snare', 1), T2).ok).toBe(true);
    expect(canBuy(two, S('bombard', 1), T2).ok).toBe(true);
    // every reason at once: world age, the lanes, the points
    expect(texts({ ...two, level: 2 }, S('shooter', 0), T2)).toEqual(['This machine already runs two masteries: Cryo and Mortar', 'Needs 3 points, you have 0']);
    // refunding a lane makes room again (the model's refund rules)
    const freed = refund(two, S('bombard', 0), T2)!;
    expect(canBuy(freed, S('shooter', 0), T2).ok).toBe(true);
    // a plan skips what the machine cannot have
    expect(nextNode([S('shooter', 0), S('snare', 1)], two, false, T2)).toBe(S('snare', 1));
  });

  test('validate and fit: a build with a third lane from an older code loses that lane', () => {
    const old = [S('snare', 0), S('snare', 1), S('bombard', 0), S('shooter', 0), S('shooter', 1), tn('shooter.volley.1'), S('bombard', 1)];
    expect(validate(mk(30, 1, old), T).ok).toBe(true);
    const v = validate(mk(30, 1, old), T2);
    expect(v.ok).toBe(false);
    expect(v.errors[0]).toEqual({ index: 3, node: S('shooter', 0), text: 'This machine already runs two masteries: Cryo and Mortar.' });
    const f = fit(mk(30, 1, old), T2);
    expect(f.build.nodes).toEqual([S('snare', 0), S('snare', 1), S('bombard', 0), S('bombard', 1)]);
    expect(f.dropped).toEqual([S('shooter', 0), S('shooter', 1), tn('shooter.volley.1')]);
    expect(validate(f.build, T2).ok).toBe(true);
    // and through the share code, with a note for the player
    const d = decode(encode(mk(30, 1, old), T), T2);
    if (!d.ok) throw new Error(d.error);
    expect(lanesOf(d.build, T2).length).toBe(2);
    expect(d.notes.length).toBe(1);
    expect(d.notes[0]).toContain('A machine runs two masteries at most');
    expect(validate(d.build, T2).ok).toBe(true);
  });

  test('pairs: every two lanes are a pair, named by the catalogue or by their two lanes', () => {
    for (const tree of [T, TREE]) {
      const n = tree.lanes.length;
      expect(tree.pairs.length).toBe((n * (n - 1)) / 2);
      for (const p of tree.pairs) {
        expect(tree.lane[p.a].index).toBeLessThan(tree.lane[p.b].index);
        expect(tree.pair[p.key]).toBe(p);
        expect(pairOf(p.b, p.a, tree)).toBe(p);
        expect(p.name.length).toBeGreaterThan(0);
        for (const s of p.nodes) expect([s.lane, s.laneB].sort()).toEqual([p.a, p.b].sort());
        expect(p.nodes.map((s) => s.rank as number)).toEqual(p.nodes.map((_, i) => i + 1));
      }
      expect(tree.pairs.reduce((sum, p) => sum + p.nodes.length, 0)).toBe(tree.synergies.length);
    }
    expect(pairOf('marksman', 'shooter', T)!.name).toBe('Railgunner');
    expect(pairOf('marksman', 'shooter', T)!.named).toBe(true);
    expect(pairOf('snare', 'storm', T)!.name).toBe('Cryo + Arc');
    expect(pairOf('snare', 'storm', T)!.named).toBe(false);
    expect(pairOf('snare', 'snare', T)).toBeNull();
    // a machine is called by its pair, by its one lane, or by the machine's own name
    expect(machineName(mk(20, 0), T2)).toBe('Test Machine');
    expect(machineName(buyAll(mk(20, 0), [S('marksman', 0)], T2), T2)).toBe('Rail');
    const both = buyAll(mk(20, 0), [S('marksman', 0), S('shooter', 0)], T2);
    expect(machineName(both, T2)).toBe('Railgunner');
    expect(machinePair(both, T2)!.key).toBe('shooter+marksman');
    expect(machinePair(mk(20, 0), T2)).toBeNull();
  });

  test('items ride along: slots by level, kept by buy, refund and fit, and written into the code', () => {
    const rules = { slotsAtLevel: [1, 10, 20], unfitPause: 2, stackOnOneMachine: false };
    expect(itemSlots(0, rules)).toBe(0);
    expect(itemSlots(1, rules)).toBe(1);
    expect(itemSlots(19, rules)).toBe(2);
    expect(itemSlots(60, rules)).toBe(3);
    const cat = [
      { id: 'amp', name: 'Amp', rarity: 'common' as const, kind: 'fit' as const, line: 'x', rule: 'y', numbers: {} },
      { id: 'big-one', name: 'Big', rarity: 'epic' as const, kind: 'fit' as const, line: 'x', rule: 'y', numbers: {} },
      { id: 'quick', name: 'Quick', rarity: 'rare' as const, kind: 'use' as const, line: 'x', rule: 'y', numbers: {} },
    ];
    const b: MachineBuild = { level: 24, worldAge: 1, nodes: [S('shooter', 0), S('shooter', 1)], items: ['amp', null, 'big-one'] };
    expect(buy(b, tn('shooter.volley.1'), T)!.items).toEqual(['amp', null, 'big-one']);
    expect(refund(b, S('shooter', 1), T)!.items).toEqual(['amp', null, 'big-one']);
    expect(fit({ ...b, level: 1 }, T).build.items).toEqual(['amp', null, 'big-one']);
    const code = encode(b, T);
    expect(code).toBe('AOM1.24.m.sh2~amp~-~big-one');
    const d = decode(`see https://x.y/#${code} thanks`, T, cat, rules);
    if (!d.ok) throw new Error(d.error);
    expect(d.build.items).toEqual(['amp', null, 'big-one']);
    expect(encode(d.build, T)).toBe(code);
    // an older code has no items; an unknown item, a 'use' item and a slot the level does not have are left out
    const plain = decode('AOM1.24.m.sh2', T, cat, rules);
    expect(plain.ok ? plain.build.items : 'not ok').toBeUndefined();
    const odd = decode('AOM1.12.m.sh2~nope~quick~amp', T, cat, rules);
    expect(odd.ok && odd.build.items).toEqual([null, null]);
    expect(encode({ level: 3, worldAge: 0, nodes: [], items: [null, null] }, T)).toBe('AOM1.3.i');
  });
});

describe('rule 5: refunds', () => {
  test('a node can be refunded when nothing owned depends on it, and its points come back', () => {
    const b = buyAll(mk(20, 2), [S('shooter', 0), S('shooter', 1), tn('shooter.volley.1')]);
    expect(canRefund(b, tn('shooter.volley.1'), T)).toEqual({ ok: true, owned: true, blockedBy: [] });
    const r = refund(b, tn('shooter.volley.1'), T)!;
    expect(r.nodes).toEqual([S('shooter', 0), S('shooter', 1)]);
    expect(pointsLeft(r, T)).toBe(pointsLeft(b, T) + 1);
  });
  test('not while something owned needs it', () => {
    const s1 = synergyId('shooter', 'marksman', 1);
    const b = buyAll(mk(20, 2), [S('shooter', 0), S('shooter', 1), S('marksman', 0), S('marksman', 1), tn('shooter.volley.1'), s1]);
    expect(canRefund(b, S('shooter', 0), T)).toEqual({ ok: false, owned: true, blockedBy: [S('shooter', 1)] });
    expect(canRefund(b, S('shooter', 1), T).blockedBy).toEqual([tn('shooter.volley.1'), s1]);
    expect(canRefund(b, S('marksman', 1), T).blockedBy).toEqual([s1]);
    expect(refund(b, S('shooter', 1), T)).toBeNull();
    // peel it off from the leaves
    let cur = b;
    for (const id of [s1, tn('shooter.volley.1'), S('shooter', 1), S('shooter', 0), S('marksman', 1), S('marksman', 0)]) cur = refund(cur, id, T)!;
    expect(cur.nodes).toEqual([]);
    expect(pointsLeft(cur, T)).toBe(20);
  });
  test('a node that is not owned cannot be refunded', () => {
    expect(canRefund(mk(20, 2), S('shooter', 0), T)).toEqual({ ok: false, owned: false, blockedBy: [] });
    expect(refund(mk(20, 2), S('shooter', 0), T)).toBeNull();
  });
});

describe('routes, plans and whole builds', () => {
  test('the route to a node: what must be bought first, in order, and what it costs in all', () => {
    const r = routeTo(mk(20, 2), tn('shooter.volley.2'), T);
    expect(r.nodes).toEqual([S('shooter', 0), S('shooter', 1), tn('shooter.volley.1'), S('shooter', 2), tn('shooter.volley.2')]);
    expect(r.cost).toBe(1 + 2 + 1 + 2 + 1);
    expect(r.age).toBe(1);
    const part = routeTo(buyAll(mk(20, 2), [S('shooter', 0), S('shooter', 1)]), tn('shooter.volley.2'), T);
    expect(part.nodes).toEqual([tn('shooter.volley.1'), S('shooter', 2), tn('shooter.volley.2')]);
    expect(part.cost).toBe(4);
    expect(routeTo(buyAll(mk(20, 2), [S('shooter', 0)]), S('shooter', 0), T)).toEqual({ nodes: [], cost: 0, age: 0 });
    // a route is itself a legal buying order
    const s3 = routeTo(mk(60, 2), synergyId('shooter', 'marksman', 3), T);
    expect(buyAll(mk(60, 2), [...s3.nodes]).nodes.length).toBe(s3.nodes.length);
    expect(s3.age).toBe(2);
  });

  test('nextNode follows a saved plan: the first node not owned that can be bought now', () => {
    const plan = [S('shooter', 0), S('shooter', 1), tn('shooter.volley.1'), S('shooter', 2), tn('shooter.volley.2'), S('marksman', 0)];
    expect(nextNode(plan, mk(20, 0), false, T)).toBe(S('shooter', 0));
    const b = buyAll(mk(20, 0), plan.slice(0, 3));
    // Core III needs the Modern Age: the plan moves on to what can be bought
    expect(nextNode(plan, b, false, T)).toBe(S('marksman', 0));
    expect(nextNode(plan, { ...b, worldAge: 1 }, false, T)).toBe(S('shooter', 2));
    // no points left: nothing to buy, but the panel can still ask what comes next
    const broke = { ...b, level: 4 };
    expect(pointsLeft(broke, T)).toBe(0);
    expect(nextNode(plan, broke, false, T)).toBeNull();
    expect(nextNode(plan, broke, true, T)).toBe(S('marksman', 0));
    expect(nextNode(plan, buyAll(mk(20, 1), plan), false, T)).toBeNull();
    expect(nextNode([], mk(20, 0), false, T)).toBeNull();
    // following a plan to its end gives the plan
    let cur = mk(60, 2);
    for (let id = nextNode(plan, cur, false, T); id; id = nextNode(plan, cur, false, T)) cur = buy(cur, id, T)!;
    expect(cur.nodes).toEqual(plan);
  });

  test('validate replays a build and names what is wrong', () => {
    expect(validate(mk(20, 0, [S('shooter', 0), S('shooter', 1), tn('shooter.volley.1')]), T)).toEqual({ ok: true, errors: [] });
    const order = validate(mk(20, 0, [S('shooter', 1), S('shooter', 0)]), T);
    expect(order.ok).toBe(false);
    expect(order.errors).toEqual([{ index: 0, node: S('shooter', 1), text: 'Needs Core I of Gunner first.' }]);
    const age = validate(mk(20, 0, [S('shooter', 0), S('shooter', 1), S('shooter', 2)]), T);
    expect(age.errors.map((e) => e.text)).toEqual(['The world must reach the Modern Age.']);
    const broke = validate(mk(2, 0, [S('shooter', 0), S('shooter', 1)]), T);
    expect(broke.errors.length).toBe(1);
    expect(broke.errors[0].node).toBe(S('shooter', 1));
    expect(broke.errors[0].text).toContain('spent 3 points, but level 2 in the Industrial Age gives 2');
    expect(validate(mk(20, 0, [S('shooter', 0), S('shooter', 0)]), T).errors[0].text).toBe('It is in the build twice.');
    expect(validate(mk(20, 0, ['spine:nobody:0' as NodeId]), T).errors[0].text).toBe('There is no such node.');
    expect(validate(mk(20, 7), T).ok).toBe(false);
    expect(validate(mk(-1, 0), T).ok).toBe(false);
    // overdrive levels are legal, they only give no points
    expect(validate(mk(30, 0, [S('shooter', 0)]), T).ok).toBe(true);
  });

  test('fit drops what a lower world age or level no longer allows, and keeps the rest in order', () => {
    const b = buyAll(mk(40, 1), [S('shooter', 0), S('shooter', 1), S('shooter', 2), tn('shooter.volley.1'), tn('shooter.volley.2'), S('marksman', 0)]);
    const back = fit({ ...b, worldAge: 0 }, T);
    expect(back.build.nodes).toEqual([S('shooter', 0), S('shooter', 1), tn('shooter.volley.1'), S('marksman', 0)]);
    expect(back.dropped).toEqual([S('shooter', 2), tn('shooter.volley.2')]);
    expect(validate(back.build, T).ok).toBe(true);
    const poor = fit({ ...b, level: 3 }, T);
    expect(poor.build.nodes).toEqual([S('shooter', 0), S('shooter', 1)]);
    expect(validate(poor.build, T).ok).toBe(true);
  });

  test('a yes from canBuy allocates nothing', () => {
    const a = canBuy(mk(20, 0), S('shooter', 0), T);
    const b = canBuy(mk(20, 0), S('marksman', 0), T);
    expect(a.ok).toBe(true);
    expect(a).toBe(b);
    expect(Object.isFrozen(a)).toBe(true);
  });
});

describe('share code', () => {
  /** A legal build made by always buying the first buyable node from a rotating start. Deterministic. */
  function grow(tree: Tree, level: number, worldAge: number, step: number): MachineBuild {
    let b: MachineBuild = { level, worldAge, nodes: [] };
    let at = 0;
    for (;;) {
      let found: NodeId | null = null;
      for (let k = 0; k < tree.list.length && !found; k++) {
        const n = tree.list[(at + k * step) % tree.list.length];
        if (buyable(b, n.id, tree)) found = n.id;
      }
      if (!found) return b;
      b = buy(b, found, tree)!;
      at = (at + 37) % tree.list.length;
    }
  }

  test('round trip: decode(encode(build)) is the same machine', () => {
    for (const tree of [T, TREE]) {
      const ages = tree.rules.worldAges.length;
      for (const [level, age, step] of [[0, 0, 1], [12, 0, 7], [20, 0, 11], [33, Math.min(1, ages - 1), 13], [tree.rules.pointCap, ages - 1, 5], [tree.rules.pointCap + 9, ages - 1, 17]] as const) {
        const b = grow(tree, level, age, step);
        expect(validate(b, tree).ok).toBe(true);
        const code = encode(b, tree);
        expect(code).toMatch(/^AOM1\.\d+\.[a-z]+(\.[a-z_0-9]+)*$/);
        const d = decode(code, tree);
        if (!d.ok) throw new Error(`${code}: ${d.error}`);
        expect(d.dropped).toEqual([]);
        expect(d.build.level).toBe(b.level);
        expect(d.build.worldAge).toBe(b.worldAge);
        expect([...d.build.nodes].sort()).toEqual([...b.nodes].sort());
        expect(d.build.nodes).toEqual(canonicalOrder(b.nodes, tree));
        expect(validate(d.build, tree).ok).toBe(true);
        expect(encode(d.build, tree)).toBe(code);
      }
    }
  });

  test('the code is found inside a link or a pasted message', () => {
    const b = buyAll(mk(24, 1), [S('shooter', 0), S('shooter', 1), tn('shooter.volley.1'), S('marksman', 0), S('marksman', 1), synergyId('shooter', 'marksman', 1)]);
    const code = encode(b, T);
    expect(code).toBe('AOM1.24.m.m2.sh2v1.m_sh1');
    for (const text of [code, `https://example.org/td/mastery.html#${code}`, `Look at this machine:\nLink: https://x.y/#${encodeURIComponent(code)}\nThanks.`, code.toLowerCase()]) {
      const d = decode(text, T);
      expect(d.ok).toBe(true);
      if (d.ok) expect([...d.build.nodes].sort()).toEqual([...b.nodes].sort());
    }
    expect(decode('hello', T).ok).toBe(false);
    expect(decode('AOM1.24.x.sh2', T).ok).toBe(false);
    expect(decode('AOM1.24.m.zz2', T).ok).toBe(false);
  });

  test('the code names ids, not positions: reordering lanes and ages does not change it', () => {
    const b = buyAll(mk(24, 1), [S('shooter', 0), S('shooter', 1), tn('shooter.volley.1'), tn('shooter.longshot.1'), S('marksman', 0), S('marksman', 1), synergyId('shooter', 'marksman', 1), S('storm', 0)]);
    const code = encode(b, T);
    // the same lanes in another order (the pair still next to each other, the other way round)
    const other = buildTree({ ...RULES, laneOrder: ['storm', 'snare', 'marksman', 'shooter', 'plague', 'bombard', 'rally', 'treasury'] },
      [syn('marksman', 'shooter', 1, 1), syn('snare', 'storm', 1, 3)].map((s) => (s.a === 'snare' ? { ...s, a: 'storm' as MasteryId, b: 'snare' as MasteryId, id: synergyId('storm', 'snare', 1) } : s)), []);
    const d = decode(code, other);
    if (!d.ok) throw new Error(d.error);
    expect(d.dropped).toEqual([]);
    expect(d.build.nodes.filter((n) => !n.startsWith('syn:')).sort()).toEqual(b.nodes.filter((n) => !n.startsWith('syn:')).sort());
    expect(d.build.nodes).toContain(synergyId('marksman', 'shooter', 1));
    expect(encode(d.build, other)).toBe(code);
  });

  test('a code from other rules still loads: what no longer fits is left out and reported', () => {
    const rich = buyAll(mk(40, 1), [S('shooter', 0), S('shooter', 1), S('shooter', 2), S('shooter', 3), tn('shooter.volley.1'), tn('shooter.volley.2')]);
    const strict = buildTree({ ...RULES, gradeAge: [0, 0, 2, 2, 2, 2] }, SYN);
    const d = decode(encode(rich, T), strict);
    if (!d.ok) throw new Error(d.error);
    expect(d.build.nodes).toEqual([S('shooter', 0), S('shooter', 1), tn('shooter.volley.1')]);
    expect([...d.dropped].sort()).toEqual([S('shooter', 2), S('shooter', 3), tn('shooter.volley.2')].sort());
  });
});

describe('the tree drawing (layout.ts)', () => {
  /** No two sockets on top of each other, none outside the drawing; on the phone no two tap squares overlap. */
  function sound(L: ReturnType<typeof layoutTree>, what: string): void {
    const placed = Object.values(L.nodes);
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i], b = placed[j];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < a.r + b.r) throw new Error(`${what}: ${a.id} and ${b.id} overlap (${d.toFixed(1)} apart)`);
        if (L.mode === 'bands' && Math.abs(a.x - b.x) < L.hit - 0.01 && Math.abs(a.y - b.y) < L.hit - 0.01) throw new Error(`${what}: the tap squares of ${a.id} and ${b.id} overlap`);
      }
      expect(placed[i].x - placed[i].r).toBeGreaterThanOrEqual(0);
      expect(placed[i].x + placed[i].r).toBeLessThanOrEqual(L.w);
      expect(placed[i].y - placed[i].r).toBeGreaterThanOrEqual(0);
      expect(placed[i].y + placed[i].r).toBeLessThanOrEqual(L.h);
    }
  }
  /** Every dependency between two placed nodes is a drawn link, and nothing else is. */
  function linked(L: ReturnType<typeof layoutTree>, tree: Tree): void {
    const drawn = new Set(L.links.map((k) => `${k.from}>${k.to}`));
    let want = 0;
    for (const n of tree.list) {
      if (!L.nodes[n.id]) continue;
      for (const r of n.requires) { if (L.nodes[r]) { want++; expect(drawn.has(`${r}>${n.id}`)).toBe(true); } }
    }
    expect(L.links.length).toBe(want);
  }

  test("a machine's tree: its two lanes with the pair's combination lane between their spines", () => {
    for (const tree of [T, TREE]) {
      for (const p of tree.pairs) {
        for (const [a, b] of [[p.a, p.b], [p.b, p.a]] as const) {
          const L = layoutTree(tree, 'bands', { lanes: [a, b], machine: true, names: true });
          const what = `${a}+${b}`;
          sound(L, what);
          linked(L, tree);
          // everything of the two lanes and of their pair is there, and nothing of any other lane
          const want = tree.list.filter((n) => (n.kind === 'synergy' ? p.nodes.some((s) => s.id === n.id) : n.lane === a || n.lane === b)).map((n) => n.id).sort();
          expect(Object.keys(L.nodes).sort()).toEqual(want);
          // the first lane is mirrored: branches above its spine; the second has them below; the pair sits between
          const sa = L.nodes[S(a, 0)].y, sb = L.nodes[S(b, 0)].y;
          expect(L.lanes.map((l) => [l.id, l.flipped])).toEqual([[a, true], [b, false]]);
          for (const path of tree.lane[a].paths) for (const t of path.tiers) expect(L.nodes[t.id].y).toBeLessThan(sa);
          for (const path of tree.lane[b].paths) for (const t of path.tiers) expect(L.nodes[t.id].y).toBeGreaterThan(sb);
          for (const s of p.nodes) {
            expect(L.nodes[s.id].y).toBeGreaterThan(sa);
            expect(L.nodes[s.id].y).toBeLessThan(sb);
            expect(L.nodes[s.id].x).toBe(L.nodes[S(a, s.column)].x);    // in its grade column, between the two sockets it needs
          }
          expect(L.fusion?.pair).toBe(p);
          expect([L.fusion?.first, L.fusion?.second]).toEqual([a, b]);
        }
      }
      // one mastery: its lane alone, drawn the same way, so nothing moves when the second comes
      const one = layoutTree(tree, 'bands', { lanes: [tree.lanes[0].id], machine: true, names: true });
      const two = layoutTree(tree, 'bands', { lanes: [tree.lanes[0].id, tree.lanes[1].id], machine: true, names: true });
      sound(one, 'one lane');
      expect(one.fusion).toBeNull();
      expect(one.lanes[0].flipped).toBe(true);
      for (const c of tree.lanes[0].core) expect(one.nodes[c.id]).toEqual(two.nodes[c.id]);
      // phone: the tree is drawn across a 375 px screen less 8 px on each side; a tap square is at least 44 px there
      expect((two.hit * (375 - 16)) / two.w).toBeGreaterThanOrEqual(44);
      // names: beside every socket of a lane (above in the mirrored lane, below in the other)
      expect(two.nodes[S(tree.lanes[0].id, 0)].name?.up).toBe(true);
      expect(two.nodes[S(tree.lanes[1].id, 0)].name?.up).toBe(false);
    }
  });

  test('all eight lanes: stacked on the phone, side by side on the wall chart, without combination nodes', () => {
    for (const tree of [T, TREE]) {
      const B = layoutTree(tree, 'bands');
      const C = layoutTree(tree, 'columns');
      for (const L of [B, C]) {
        sound(L, L.mode);
        linked(L, tree);
        expect(Object.keys(L.nodes).length).toBe(159);
        expect(L.fusion).toBeNull();
        expect(L.lanes.map((l) => l.id)).toEqual([...tree.rules.laneOrder]);
      }
      // grades run along x on the phone and along y on the wall chart: the transpose
      const core = (g: number) => S(tree.rules.laneOrder[0], g);
      expect(B.nodes[core(1)].x).toBeGreaterThan(B.nodes[core(0)].x);
      expect(B.nodes[core(1)].y).toBe(B.nodes[core(0)].y);
      expect(C.nodes[core(1)].y).toBeGreaterThan(C.nodes[core(0)].y);
      expect(C.nodes[core(1)].x).toBe(C.nodes[core(0)].x);
    }
  });

  test('a lit rail goes round the sockets the machine does not own', () => {
    const L = layoutTree(T, 'bands', { lanes: ['shooter'], machine: true, names: true });
    const rail = L.links.find((k) => k.kind === 'rail' && k.to === tn('shooter.longshot.1'))!;
    expect(rail.via).toEqual([tn('shooter.volley.1'), tn('shooter.hailstorm.1')]);
    expect(railPath(L, rail, () => true)).toBe(rail.d);
    const round = railPath(L, rail, (id) => id !== tn('shooter.hailstorm.1'));
    expect(round).not.toBe(rail.d);
    expect((round.match(/C/g) ?? []).length).toBe(1);
    expect((railPath(L, rail, () => false).match(/C/g) ?? []).length).toBe(2);
  });
});

describe('the character sheet (sheet.ts)', () => {
  const ln = (key: string, value: number, text: string, better: StatLine['better'] = 'higher'): StatLine => ({ key, label: key, value, text, better });
  const before: MachineSheet = {
    headline: [ln('dps', 100, '100'), ln('reach', 3, '3 tiles')],
    sections: [
      { id: 'machine', title: 'Machine', lines: [ln('level', 10, '10')], effects: [] },
      { id: 'shooter', mastery: 'shooter', title: 'Gun II', lines: [ln('damage', 10, '10'), ln('rate', 4, '4/s'), ln('range', 3, '3 tiles'), ln('reload', 2, '2 s', 'lower'), ln('mode', 0, 'first', 'none')],
        effects: [{ id: 'tier:shooter.volley.1', name: 'Double Shot', text: 'Two.', source: 'tier' }, { id: 'old', name: 'Old', text: 'Goes.', source: 'core' }] },
      { id: 'items', title: 'Items', lines: [], effects: [] },
    ],
    items: [null, 'amp'],
  };
  const after: MachineSheet = {
    headline: [ln('dps', 200, '200'), ln('reach', 1.8, '1.8 tiles'), ln('gold', 5, '5')],
    sections: [
      { id: 'machine', title: 'Machine', lines: [ln('level', 10, '10')], effects: [] },
      { id: 'shooter', mastery: 'shooter', title: 'Gun III', lines: [ln('damage', 10, '10'), ln('rate', 8, '8/s'), ln('range', 1.8, '1.8 tiles'), ln('reload', 1, '1 s', 'lower'), ln('mode', 1, 'strong', 'none'), ln('crit', 10, '10%')],
        effects: [{ id: 'tier:shooter.volley.1', name: 'Double Shot', text: 'Two.', source: 'tier' }, { id: 'tier:shooter.hailstorm.1', name: 'Spray', text: 'Close.', source: 'tier' }] },
      { id: 'storm', mastery: 'storm', title: 'Arc I', lines: [ln('damage', 16, '16')], effects: [] },
      { id: 'items', title: 'Items', lines: [], effects: [] },
    ],
    items: ['amp', null],
  };

  test('better, worse, changed, new and gone, by each line\'s own direction', () => {
    expect(lineTone(ln('a', 1, '1'), ln('a', 2, '2'))).toBe('better');
    expect(lineTone(ln('a', 2, '2'), ln('a', 1, '1'))).toBe('worse');
    expect(lineTone(ln('a', 2, '2 s', 'lower'), ln('a', 1, '1 s', 'lower'))).toBe('better');
    expect(lineTone(ln('a', 1, '1 s', 'lower'), ln('a', 2, '2 s', 'lower'))).toBe('worse');
    expect(lineTone(ln('a', 1, 'x', 'none'), ln('a', 2, 'y', 'none'))).toBe('changed');
    expect(lineTone(ln('a', 1, 'one'), ln('a', 1, 'uno'))).toBe('changed');
    expect(lineTone(ln('a', 1, '1'), ln('a', 1, '1'))).toBe('same');
    expect(lineTone(null, ln('a', 1, '1'))).toBe('new');
    expect(lineTone(ln('a', 1, '1'), null)).toBe('gone');
  });

  test('two sheets are compared by section id and line key', () => {
    const d = diffSheets(before, after);
    expect(d.headline.map((l) => [l.key, l.tone])).toEqual([['dps', 'better'], ['reach', 'worse'], ['gold', 'new']]);
    expect(d.sections.map((s) => [s.id, s.tone])).toEqual([['machine', 'same'], ['shooter', 'changed'], ['storm', 'new'], ['items', 'same']]);
    const gun = d.sections[1];
    expect(gun.title).toBe('Gun III');
    expect(gun.was).toBe('Gun II');
    expect(gun.lines.map((l) => [l.key, l.tone])).toEqual([['damage', 'same'], ['rate', 'better'], ['range', 'worse'], ['reload', 'better'], ['mode', 'changed'], ['crit', 'new']]);
    expect(gun.effects.map((e) => [e.effect.id, e.tone])).toEqual([['tier:shooter.volley.1', 'same'], ['tier:shooter.hailstorm.1', 'new'], ['old', 'gone']]);
    expect(d.slots).toEqual([{ slot: 0, before: null, after: 'amp' }, { slot: 1, before: 'amp', after: null }]);
    // 3 headline + 5 lines and 2 effects of the gun + 1 line of the new section + 2 slots
    expect(d.changes).toBe(13);
    // only what differs: the unchanged sections and lines are left out, a new section keeps everything
    const c = changedOnly(d);
    expect(c.sections.map((s) => s.id)).toEqual(['shooter', 'storm']);
    expect(c.sections[0].lines.map((l) => l.key)).toEqual(['rate', 'range', 'reload', 'mode', 'crit']);
    expect(c.sections[0].effects.map((e) => e.effect.id)).toEqual(['tier:shooter.hailstorm.1', 'old']);
    expect(c.sections[1].lines.map((l) => l.key)).toEqual(['damage']);
    expect(diffSheets(before, before).changes).toBe(0);
    expect(changedOnly(diffSheets(after, after)).sections).toEqual([]);
  });

  test('what a sheet highlights after a purchase, and when two sheets read the same', () => {
    const k = changedKeys(before, after);
    expect(k.get('headline/dps')).toBe('better');
    expect(k.get('shooter/range')).toBe('worse');
    expect(k.get('shooter#tier:shooter.hailstorm.1')).toBe('new');
    expect(k.get('storm')).toBe('new');
    expect(k.get('slot/0')).toBe('new');
    expect(k.has('shooter/damage')).toBe(false);
    expect(changedKeys(after, after).size).toBe(0);
    expect(sheetKey(before)).toBe(sheetKey({ ...before, headline: [...before.headline] }));
    expect(sheetKey(before)).not.toBe(sheetKey(after));
    expect(sheetKey(null)).toBe('');
  });
});

describe('the design data', () => {
  test('the fixed test tree is sound, and the checker catches broken data', () => {
    expect(dataProblems(T, SYN, PAIR_DEFS)).toEqual([]);
    const badSyn = [syn('shooter', 'bombard', 1, 1), syn('marksman', 'shooter', 1, 1), syn('snare', 'storm', 2, 3), syn('plague', 'plague', 1, 1)];
    const badPairs: PairDef[] = [{ a: 'marksman', b: 'shooter', name: 'X', line: 'y', fantasy: '' }, { a: 'snare', b: 'storm', name: '', line: '', fantasy: '' }];
    const bad = buildTree({ ...RULES, maxLanes: 0, levelCapByWorldAge: [20, 40, 50], gradeAge: [0, 0, 1, 1, 0, 3], text: { 'no.such': { name: 'x' } } }, badSyn, badPairs);
    const p = dataProblems(bad, badSyn, badPairs).join('\n');
    expect(p).toContain('rules.maxLanes: 0 is not a number of masteries');
    expect(p).toContain('pair marksman+shooter: a (marksman) must come before b (shooter)');
    expect(p).toContain('pair snare+storm: name and line must be filled in');
    expect(p).toContain('synergy syn:plague+plague:1: a combination needs two different masteries');
    expect(p).toContain('levelCapByWorldAge: the last entry (50) must equal pointCap (60)');
    expect(p).toContain('rules.gradeAge[4]');
    expect(p).toContain('rules.gradeAge[5]: 3 is not a world age');
    expect(p).toContain('"no.such" is neither a path id nor a tier id');
    expect(p).not.toContain('synergy syn:shooter+bombard:1');   // any two lanes may combine
    expect(p).toContain('synergy syn:marksman+shooter:1: a (marksman) must come before b (shooter) in rules.laneOrder; the id is then "syn:shooter+marksman:1"');
    expect(p).toContain('synergy syn:snare+storm:2: rank 1 of the same pair is missing');
    const short = buildTree({ ...RULES, cost: { ...RULES.cost, install: [1, 2, 3] as unknown as MasteryRules['cost']['install'] } }, SYN);
    expect(dataProblems(short, SYN, PAIR_DEFS).join('\n')).toContain('rules.cost.install: needs one price per lane a machine can run (8), has 3');
  });

  test('rules.ts and synergies.ts are sound', () => {
    const problems = dataProblems(TREE, SYNERGIES, PAIRS);
    if (problems.length) throw new Error('The mastery data breaks the contract:\n- ' + problems.join('\n- '));
    expect(TREE.rules).toBe(MASTERY_RULES);
    expect(levelCap(TREE.rules.worldAges.length - 1)).toBe(MASTERY_RULES.pointCap);
    expect(MASTERY_RULES.pointCap).toBeLessThan(TREE.totalCost);
  });

  test('every preset build is legal at its level and world age and within the cap', () => {
    const problems: string[] = [];
    const ids = new Set<string>();
    for (const p of PRESET_BUILDS) {
      if (ids.has(p.id)) problems.push(`Preset "${p.name}" (${p.id}): the id is used twice.`);
      ids.add(p.id);
      problems.push(...presetProblems(p, TREE));
      const b: MachineBuild = { level: p.level, worldAge: p.worldAge, nodes: p.nodes };
      if (spent(b, TREE) > MASTERY_RULES.pointCap) problems.push(`Preset "${p.name}" (${p.id}): it spends ${spent(b, TREE)} points, more than the point cap of ${MASTERY_RULES.pointCap}.`);
    }
    if (problems.length) throw new Error(`${problems.length} problem(s) in PRESET_BUILDS:\n- ` + problems.join('\n- '));
    // and each one survives the share code and can be followed node by node
    for (const p of PRESET_BUILDS) {
      const b: MachineBuild = { level: p.level, worldAge: p.worldAge, nodes: p.nodes };
      const d = decode(encode(b, TREE), TREE);
      if (!d.ok) throw new Error(`Preset "${p.name}" (${p.id}): its code does not load: ${d.error}`);
      expect([...d.build.nodes].sort()).toEqual([...p.nodes].sort());
      let cur: MachineBuild = { level: p.level, worldAge: p.worldAge, nodes: [] };
      for (const want of p.nodes) {
        expect(nextNode(p.nodes, cur)).toBe(want);
        cur = buy(cur, want)!;
      }
      expect(nextNode(p.nodes, cur)).toBeNull();
    }
  });

  test('presetProblems names the preset and the node', () => {
    const p = { id: 'bad', name: 'Bad One', story: 'A. B.', level: 3, worldAge: 0, nodes: [S('shooter', 0), tn('shooter.volley.1'), S('shooter', 1), S('shooter', 2)] };
    expect(presetProblems(p, T)).toEqual([
      'Preset "Bad One" (bad): step 2, tier:shooter.volley.1 (Second Barrel): Needs Core II of Gunner first.',
      'Preset "Bad One" (bad): step 3, spine:shooter:1 (Core II of Gunner): With it the build has spent 4 points, but level 3 in the Industrial Age gives 3.',
      'Preset "Bad One" (bad): step 4, spine:shooter:2 (Core III of Gunner): The world must reach the Modern Age.',
    ]);
    expect(nodeLabel(S('shooter', 2), T)).toBe('Core III of Gunner');
  });
});

describe('site build helpers', () => {
  test('pairTrial: every pair gives a legal machine that runs exactly its two masteries, and its code round-trips', async () => {
    const m = await import('../src/mastery/model');
    for (const p of m.TREE.pairs) {
      const b = m.pairTrial(p);
      expect(m.lanesOf(b).slice().sort()).toEqual([p.a, p.b].sort());
      expect(m.pointsLeft(b)).toBeGreaterThanOrEqual(0);
      const d = m.decode(m.encode(b));
      expect(d.ok).toBe(true);
      if (d.ok) expect(d.build.nodes).toEqual(b.nodes);
    }
  });
  test('a combination number counted in shots reads "every 20th", one in seconds "20 s"', async () => {
    const { comboFigure, comboWords } = await import('../src/mastery/windows');
    expect(comboFigure('every', 20, 'Every 20th shot of its gun calls a volley.')).toBe('every 20th');
    expect(comboFigure('every_payouts', 4, 'Every 4th payout freezes the field.')).toBe('every 4th');
    expect(comboFigure('every', 20, 'Every 20 s, a 5 s Windfall.')).toBe('20 s');
    expect(comboFigure('slow_share', 1, 'Slowed as if')).toBe('100%');
    expect(comboFigure('enemies', 12, 'on 12 or more; 12 s between')).toBe('12');
    expect(comboWords('every_payouts')).toBe('Payouts');
  });
});
