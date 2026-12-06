// Tower Mastery tree model (src/mastery/model.ts): the node graph, the six rules of contract.ts (install prices
// by the number of lanes, tier prices by column, overdrive levels that become points), refunds, routes,
// following a plan, the share code, and the design data itself (rules, synergies, preset builds).
// The rule tests run on a fixed tree built here, so they hold whatever the design data says; the data tests run
// on the shipped data and name the preset and the node when something is wrong.
import { describe, expect, test } from 'bun:test';
import { FAMILY_ABILITIES, TIERS, type TierId } from '../src/data/abilities';
import { spineId, synergyId, tierNodeId, type CoreText, type Grade, type MasteryId, type MasteryRules, type NodeId, type SynergyDef } from '../src/mastery/contract';
import { MASTERY_RULES, PRESET_BUILDS } from '../src/mastery/data/rules';
import { SYNERGIES } from '../src/mastery/data/synergies';
import { layoutTree } from '../src/mastery/layout';
import {
  TREE, buildTree, buy, buyable, canBuy, canRefund, canonicalOrder, coreCount, cost, dataProblems, decode, encode, fit,
  installCost, lanesRun, levelCap, levelGold, levelGoldSum, nextNode, nodeLabel, overdriveAt, pointsAt, pointsLeft, pointsSpent, presetProblems,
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
];
const T: Tree = buildTree(RULES, SYN);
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
  test('a synergy belongs to the two lanes next to each other', () => {
    for (const tree of [T, TREE]) for (const s of tree.synergies) {
      expect(tree.lane[s.laneB].index).toBe(tree.lane[s.lane].index + 1);
      expect(s.requires).toContain(spineId(s.lane, s.column));
      expect(s.requires).toContain(spineId(s.laneB, s.column));
      if (s.rank > 1) expect(s.requires).toContain(synergyId(s.lane, s.laneB, (s.rank - 1) as 1 | 2));
    }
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
      [syn('marksman', 'shooter', 1, 1), syn('snare', 'storm', 1, 3)].map((s) => (s.a === 'snare' ? { ...s, a: 'storm' as MasteryId, b: 'snare' as MasteryId, id: synergyId('storm', 'snare', 1) } : s)));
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
  test('both arrangements place every node, none on top of another, and a phone can tap each one', () => {
    for (const tree of [T, TREE]) {
      for (const mode of ['bands', 'columns'] as const) {
        const L = layoutTree(tree, mode);
        const placed = tree.list.map((n) => L.nodes[n.id]);
        expect(placed.every(Boolean)).toBe(true);
        for (let i = 0; i < placed.length; i++) {
          for (let j = i + 1; j < placed.length; j++) {
            const a = placed[i], b = placed[j];
            const d = Math.hypot(a.x - b.x, a.y - b.y);
            if (d < a.r + b.r) throw new Error(`${mode}: ${a.id} and ${b.id} overlap (${d.toFixed(1)} apart)`);
            if (mode === 'bands' && (Math.abs(a.x - b.x) < L.hit - 0.01 && Math.abs(a.y - b.y) < L.hit - 0.01)) throw new Error(`${mode}: the tap squares of ${a.id} and ${b.id} overlap`);
          }
          expect(placed[i].x - placed[i].r).toBeGreaterThanOrEqual(0);
          expect(placed[i].x + placed[i].r).toBeLessThanOrEqual(L.w);
          expect(placed[i].y + placed[i].r).toBeLessThanOrEqual(L.h);
        }
        // every dependency is a drawn link
        const drawn = new Set(L.links.map((k) => `${k.from}>${k.to}`));
        for (const n of tree.list) for (const r of n.requires) expect(drawn.has(`${r}>${n.id}`)).toBe(true);
        expect(L.links.length).toBe(tree.list.reduce((sum, n) => sum + n.requires.length, 0));
      }
      // phone: the tree is drawn across a 375 px screen less 8 px on each side; a tap square is at least 44 px there
      const B = layoutTree(tree, 'bands');
      expect((B.hit * (375 - 16)) / B.w).toBeGreaterThanOrEqual(44);
      // grades run along x on the phone and along y on wide screens: the transpose
      const C = layoutTree(tree, 'columns');
      const core = (g: number) => S(tree.rules.laneOrder[0], g);
      expect(B.nodes[core(1)].x).toBeGreaterThan(B.nodes[core(0)].x);
      expect(B.nodes[core(1)].y).toBe(B.nodes[core(0)].y);
      expect(C.nodes[core(1)].y).toBeGreaterThan(C.nodes[core(0)].y);
      expect(C.nodes[core(1)].x).toBe(C.nodes[core(0)].x);
    }
  });
});

describe('the design data', () => {
  test('the fixed test tree is sound, and the checker catches broken data', () => {
    expect(dataProblems(T, SYN)).toEqual([]);
    const bad = buildTree({ ...RULES, levelCapByWorldAge: [20, 40, 50], gradeAge: [0, 0, 1, 1, 0, 3], text: { 'no.such': { name: 'x' } } },
      [syn('shooter', 'bombard', 1, 1), syn('marksman', 'shooter', 1, 1), syn('snare', 'storm', 2, 3)]);
    const p = dataProblems(bad, [syn('shooter', 'bombard', 1, 1), syn('marksman', 'shooter', 1, 1), syn('snare', 'storm', 2, 3)]).join('\n');
    expect(p).toContain('levelCapByWorldAge: the last entry (50) must equal pointCap (60)');
    expect(p).toContain('rules.gradeAge[4]');
    expect(p).toContain('rules.gradeAge[5]: 3 is not a world age');
    expect(p).toContain('"no.such" is neither a path id nor a tier id');
    expect(p).toContain('synergy syn:shooter+bombard:1: shooter and bombard must be neighbours');
    expect(p).toContain('synergy syn:marksman+shooter:1: marksman and shooter must be neighbours');
    expect(p).toContain('synergy syn:snare+storm:2: rank 1 of the same pair is missing');
    const short = buildTree({ ...RULES, cost: { ...RULES.cost, install: [1, 2, 3] as unknown as MasteryRules['cost']['install'] } }, SYN);
    expect(dataProblems(short, SYN).join('\n')).toContain('rules.cost.install: needs one price per lane a machine can run (8), has 3');
  });

  test('rules.ts and synergies.ts are sound', () => {
    const problems = dataProblems(TREE, SYNERGIES);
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
