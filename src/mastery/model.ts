// Tower Mastery: the one tree model. The preview's screens and the game's simulation both import this file, so
// they can never disagree about what a machine may buy. Pure: no DOM, no Preact, no signals, no timers, no
// randomness; it reads only the contract, the design data (data/rules.ts, data/synergies.ts) and the game's
// ability data. Everything takes the tree as its last argument and uses the tree of the shipped data by default.
//
// The rules it implements are those of contract.ts:
// 1. points = min(level, the level cap of the world age, pointCap).
// 2. core nodes chain and are gated by the world age; a lane's first core node costs install[lanes already run].
// 3. a tier needs the tier before it and the core node of its column.
// 4. a synergy (a combination node of ANY two masteries) needs both lanes' core nodes of its column and the rank
//    below it.   4a. a machine runs at most maxLanes masteries (two): a further lane cannot be installed.
// 5. a node can be refunded when nothing owned depends on it.
// 6. levels above the cap are overdrive: power, no point, the price keeps rising; a higher cap turns them into points.
//
// Prices: every node has a fixed price except a lane's first core node, whose price depends on how many lanes
// the machine runs. So a price is always asked for a machine: cost(build, id).
import { FAMILY_ABILITIES, TIERS, type PathId, type TierId } from '../data/abilities';
import {
  DEFAULT_MAX_LANES, spineId, synergyId, tierNodeId,
  type Grade, type ItemDef, type ItemId, type ItemRules, type MasteryId, type MasteryRules, type NodeId, type PairDef, type PresetBuild, type SynergyDef,
} from './contract';
import { ITEMS, ITEM_RULES } from './data/items';
import { MASTERY_RULES } from './data/rules';
import { PAIRS, SYNERGIES } from './data/synergies';

export const GRADES: readonly Grade[] = [0, 1, 2, 3, 4, 5];
const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI'] as const;
/** Roman numeral of a 0-based grade or of a 0-based tier index: 0 -> "I". */
export const numeral = (ix: number): string => NUMERALS[ix] ?? String(ix + 1);

// ---------- the tree ----------

interface NodeBase {
  id: NodeId;
  /** Its lane; for a synergy the first of its two lanes (`a`). */
  lane: MasteryId;
  /** Grade column 0..5 it sits in. */
  column: Grade;
  /** Points it costs. For a lane's first core node (`install`) this is only the price of a machine's FIRST lane:
   *  what a given machine pays is cost(build, id). */
  baseCost: number;
  /** World age (index into rules.worldAges) from which it can be bought: gradeAge of its column. */
  age: number;
  /** Nodes that must be owned first (rules 2 to 4). */
  requires: readonly NodeId[];
  name: string;
  /** One sentence for the card. */
  line: string;
  /** The full rule in plain words; '' for core nodes. */
  rule: string;
}
export interface CoreNode extends NodeBase {
  kind: 'core'; grade: Grade;
  /** Grade 0: it installs the mastery, and its price is rules.cost.install[lanes the machine already runs]. */
  install: boolean;
}
export interface TierNode extends NodeBase {
  kind: 'tier'; tierId: TierId; pathId: PathId; path: 0 | 1 | 2;
  /** 1-based tier number in its path. */
  tier: number;
  /** The last tier of its path. */
  last: boolean;
  tradeoff: string | null;
}
export interface SynergyNode extends NodeBase { kind: 'synergy'; laneB: MasteryId; rank: 1 | 2 | 3; def: SynergyDef }
export type TreeNode = CoreNode | TierNode | SynergyNode;

export interface PathLane {
  id: PathId; ix: 0 | 1 | 2;
  name: string;
  /** What the path is about, one sentence. */
  identity: string;
  tint: string;
  tiers: readonly TierNode[];
}
export interface LaneDef {
  id: MasteryId;
  /** Position in rules.laneOrder. */
  index: number;
  title: string;
  /** What the first core node puts on the machine. */
  installs: string;
  colour: string;
  core: readonly CoreNode[];
  paths: readonly PathLane[];
  /** Points of its core nodes above the first and of all its tier nodes (the install price is not a lane's own:
   *  it depends on how many lanes a machine runs). */
  cost: number;
}
/** One of the pairs of masteries: its combination nodes, and what a machine running both is called. */
export interface PairInfo {
  /** `${a}+${b}`, a before b in rules.laneOrder. */
  key: string;
  a: MasteryId; b: MasteryId;
  /** The hybrid's name; until the catalogue names the pair, the two lane names ("Cryo + Mortar"). */
  name: string;
  /** One sentence about what the two do together ('' until the catalogue has it). */
  line: string;
  fantasy: string;
  /** True when the catalogue (PAIRS) names this pair. */
  named: boolean;
  /** Its combination nodes by rank. */
  nodes: readonly SynergyNode[];
}
export interface Tree {
  rules: MasteryRules;
  /** Every node by id. */
  nodes: Readonly<Record<string, TreeNode>>;
  /** Every node in a fixed order that is also a legal buying order: lane by lane (core grades, then each path's
   *  tiers), then the synergies by lane pair and rank. */
  list: readonly TreeNode[];
  lanes: readonly LaneDef[];
  lane: Readonly<Record<MasteryId, LaneDef>>;
  synergies: readonly SynergyNode[];
  /** Every pair of two lanes, in lane order (0+1, 0+2, ... 6+7): 28 for eight lanes. */
  pairs: readonly PairInfo[];
  /** The same by key `${a}+${b}` (a before b in the lane order). */
  pair: Readonly<Record<string, PairInfo>>;
  /** For every node id: the nodes that require it. */
  dependents: Readonly<Record<string, readonly NodeId[]>>;
  /** Points of the whole tree: every node, all eight lanes installed. */
  totalCost: number;
}

/** Price of installing a lane on a machine that already runs `lanes` lanes. */
export function installCost(lanes: number, rules: MasteryRules = MASTERY_RULES): number {
  const list: readonly number[] | undefined = rules.cost.install;
  if (!list || !list.length) return rules.cost.core[0]; // data from before the install prices
  return list[Math.max(0, Math.min(list.length - 1, lanes))];
}

/** Most masteries one machine can run (rule 4a). */
export function maxLanes(rules: MasteryRules = MASTERY_RULES): number { return Math.max(1, rules.maxLanes ?? DEFAULT_MAX_LANES); }

/** Builds the node graph from the game's ability data, the rules, the combination nodes and the pairs' names. */
export function buildTree(rules: MasteryRules = MASTERY_RULES, synergies: readonly SynergyDef[] = SYNERGIES, pairDefs: readonly PairDef[] = PAIRS): Tree {
  const nodes: Record<string, TreeNode> = {};
  const list: TreeNode[] = [];
  const lanes: LaneDef[] = [];
  const lane = {} as Record<MasteryId, LaneDef>;
  const add = <N extends TreeNode>(n: N): N => { nodes[n.id] = n; list.push(n); return n; };

  rules.laneOrder.forEach((m, index) => {
    const fam = FAMILY_ABILITIES[m];
    const text = rules.lanes[m];
    const core = GRADES.map((g) => add<CoreNode>({
      kind: 'core', id: spineId(m, g), lane: m, column: g, grade: g, install: g === 0,
      baseCost: g === 0 ? installCost(0, rules) : rules.cost.core[g], age: rules.gradeAge[g],
      requires: g > 0 ? [spineId(m, (g - 1) as Grade)] : [],
      name: text.core[g].name, line: text.core[g].line, rule: '',
    }));
    const paths = fam.paths.map((p): PathLane => {
      const n = p.tiers.length;
      const tiers = p.tiers.map((tid, i) => {
        const t = TIERS[tid];
        const column = Math.max(0, Math.min(5, 6 - n + i)) as Grade; // rule 3: every path ends in the last column
        const over = rules.text[tid];
        return add<TierNode>({
          kind: 'tier', id: tierNodeId(tid), lane: m, column, tierId: tid, pathId: p.id, path: p.ix, tier: i + 1, last: i === n - 1,
          baseCost: rules.cost.tier[Math.max(0, Math.min(rules.cost.tier.length - 1, column - 1))], age: rules.gradeAge[column],
          requires: i > 0 ? [tierNodeId(p.tiers[i - 1]), spineId(m, column)] : [spineId(m, column)],
          name: over?.name ?? t.name, line: over?.line ?? t.line, rule: over?.rule ?? t.rule,
          tradeoff: over?.tradeoff !== undefined ? over.tradeoff : t.tradeoff,
        });
      });
      const over = rules.text[p.id];
      return { id: p.id, ix: p.ix, name: over?.name ?? p.name, identity: over?.line ?? p.identity, tint: p.tint, tiers };
    });
    let cost = 0;
    for (const c of core) if (!c.install) cost += c.baseCost;
    for (const p of paths) for (const t of p.tiers) cost += t.baseCost;
    const def: LaneDef = { id: m, index, title: text.title, installs: text.installs, colour: fam.roleColour, core, paths, cost };
    lanes.push(def);
    lane[m] = def;
  });

  const laneIx = (m: MasteryId): number => rules.laneOrder.indexOf(m);
  const sorted = [...synergies].sort((x, y) => laneIx(x.a) - laneIx(y.a) || laneIx(x.b) - laneIx(y.b) || x.rank - y.rank);
  const syn: SynergyNode[] = [];
  for (const s of sorted) {
    if (nodes[s.id] || !lane[s.a] || !lane[s.b]) continue; // reported by dataProblems
    const column = Math.max(0, Math.min(5, s.column)) as Grade;
    const below = s.rank > 1 ? synergies.find((o) => o.a === s.a && o.b === s.b && o.rank === s.rank - 1) : undefined;
    const requires: NodeId[] = [spineId(s.a, column), spineId(s.b, column)];
    if (below) requires.push(below.id);
    syn.push(add<SynergyNode>({
      kind: 'synergy', id: s.id, lane: s.a, laneB: s.b, column, rank: s.rank, def: s,
      baseCost: rules.cost.synergy[s.rank - 1], age: rules.gradeAge[column], requires,
      name: s.name, line: s.line, rule: s.rule,
    }));
  }

  const dependents: Record<string, NodeId[]> = {};
  let totalCost = 0;
  let installs = 0;
  for (const n of list) {
    dependents[n.id] = [];
    totalCost += n.kind === 'core' && n.install ? installCost(installs++, rules) : n.baseCost;
  }
  for (const n of list) for (const r of n.requires) dependents[r]?.push(n.id);

  const pairs: PairInfo[] = [];
  const pair: Record<string, PairInfo> = {};
  for (let i = 0; i < lanes.length; i++) {
    for (let j = i + 1; j < lanes.length; j++) {
      const a = lanes[i], b = lanes[j];
      const def = pairDefs.find((p) => (p.a === a.id && p.b === b.id) || (p.a === b.id && p.b === a.id));
      const own = syn.filter((n) => (n.lane === a.id && n.laneB === b.id) || (n.lane === b.id && n.laneB === a.id)).sort((x, y) => x.rank - y.rank);
      const info: PairInfo = {
        key: `${a.id}+${b.id}`, a: a.id, b: b.id,
        name: def?.name || `${a.title} + ${b.title}`, line: def?.line ?? '', fantasy: def?.fantasy ?? '', named: !!def?.name, nodes: own,
      };
      pairs.push(info);
      pair[info.key] = info;
    }
  }
  return { rules, nodes, list, lanes, lane, synergies: syn, pairs, pair, dependents, totalCost };
}

/** The tree of the shipped data. */
export const TREE: Tree = buildTree();

// ---------- a machine's build ----------

/** What one machine has. `level` counts every level bought, overdrive levels included (rule 6);
 *  `nodes` are in the order they were bought. `items` (optional: the tree's rules never read it) are its item
 *  slots in order, null for an empty one; buy, refund and fit carry it along untouched. */
export interface MachineBuild { level: number; worldAge: number; nodes: readonly NodeId[]; items?: readonly (ItemId | null)[] }
/** The same machine with other nodes. */
const withNodes = (b: MachineBuild, nodes: readonly NodeId[], worldAge = b.worldAge): MachineBuild =>
  (b.items ? { level: b.level, worldAge, nodes, items: b.items } : { level: b.level, worldAge, nodes });

/** Item slots a machine of this level has (ItemRules.slotsAtLevel: one slot per level threshold reached). */
export function itemSlots(level: number, rules: ItemRules = ITEM_RULES): number {
  let n = 0;
  for (const l of rules.slotsAtLevel) if (level >= l) n++;
  return n;
}

const clampAge = (worldAge: number, rules: MasteryRules): number =>
  Math.max(0, Math.min(rules.worldAges.length - 1, Math.floor(worldAge) || 0));

/** Highest level that still gives a point while the world is in `worldAge` (rule 1): the age's level cap, never above pointCap. */
export function levelCap(worldAge: number, rules: MasteryRules = MASTERY_RULES): number {
  return Math.min(rules.pointCap, rules.levelCapByWorldAge[clampAge(worldAge, rules)] ?? rules.pointCap);
}
/** Mastery points a machine of this level has in this world age: min(level, the age's level cap, pointCap).
 *  `level` counts every level bought, so levels bought as overdrive become points when a later age raises the cap. */
export function pointsAt(level: number, worldAge: number, rules: MasteryRules = MASTERY_RULES): number {
  return Math.max(0, Math.min(Math.floor(level) || 0, levelCap(worldAge, rules)));
}
/** Overdrive levels (rule 6): levels above the cap of the world age. They give power, no point. */
export function overdriveAt(level: number, worldAge: number, rules: MasteryRules = MASTERY_RULES): number {
  return Math.max(0, (Math.floor(level) || 0) - levelCap(worldAge, rules));
}
/** Gold for machine level n (1-based), overdrive levels included: base x growth^(n-1), rounded as the game rounds prices. */
export function levelGold(n: number, rules: MasteryRules = MASTERY_RULES): number {
  return n < 1 ? 0 : Math.round(rules.levelGold.base * Math.pow(rules.levelGold.growth, n - 1));
}
/** Gold for the levels from + 1 .. to together. */
export function levelGoldSum(from: number, to: number, rules: MasteryRules = MASTERY_RULES): number {
  let sum = 0;
  for (let n = Math.max(0, from) + 1; n <= to; n++) sum += levelGold(n, rules);
  return sum;
}

/** Lanes the machine runs: lanes whose first core node it owns. Allocates nothing. */
export function lanesRun(b: MachineBuild, tree: Tree = TREE): number {
  let n = 0;
  for (let i = 0; i < b.nodes.length; i++) {
    const node = tree.nodes[b.nodes[i]];
    if (node && node.kind === 'core' && node.install) n++;
  }
  return n;
}
/** Points a node costs this machine: what buying it takes now, or, once owned, what refunding it gives back.
 *  Fixed for every node but a lane's first core node: that one costs install[lanes the machine already runs],
 *  and gives back install[lanes - 1], whichever lane it is (installs are counted, not remembered). 0 for an unknown id. */
export function cost(b: MachineBuild, id: NodeId, tree: Tree = TREE): number {
  const n = tree.nodes[id];
  if (!n) return 0;
  if (n.kind !== 'core' || !n.install) return n.baseCost;
  const lanes = lanesRun(b, tree);
  return installCost(b.nodes.includes(id) ? lanes - 1 : lanes, tree.rules);
}
export function owns(b: MachineBuild, id: NodeId): boolean { return b.nodes.includes(id); }

/** Points spent on all owned nodes: every fixed price, plus install[0] + ... + install[lanes - 1]. Allocates nothing. */
export function spent(b: MachineBuild, tree: Tree = TREE): number {
  let sum = 0, lanes = 0;
  for (let i = 0; i < b.nodes.length; i++) {
    const n = tree.nodes[b.nodes[i]];
    if (!n) continue;
    sum += n.kind === 'core' && n.install ? installCost(lanes++, tree.rules) : n.baseCost;
  }
  return sum;
}
export function pointsLeft(b: MachineBuild, tree: Tree = TREE): number {
  return pointsAt(b.level, b.worldAge, tree.rules) - spent(b, tree);
}
export interface PointsSpent {
  total: number;
  /** Points in each lane's own core and tier nodes. The install prices go to the lanes in the order the machine
   *  took them (its first lane carries install[0], its second install[1], ...). */
  lanes: Record<MasteryId, number>;
  /** Points in synergy nodes (they belong to two lanes, so they are counted on their own). */
  synergies: number;
  /** Lanes the machine runs. */
  installed: number;
}
/** Points spent: in total, per lane, and on synergies. */
export function pointsSpent(b: MachineBuild, tree: Tree = TREE): PointsSpent {
  const lanes = {} as Record<MasteryId, number>;
  for (const l of tree.lanes) lanes[l.id] = 0;
  let total = 0, synergies = 0, installed = 0;
  for (const id of b.nodes) {
    const n = tree.nodes[id];
    if (!n) continue;
    const c = n.kind === 'core' && n.install ? installCost(installed++, tree.rules) : n.baseCost;
    total += c;
    if (n.kind === 'synergy') synergies += c; else lanes[n.lane] += c;
  }
  return { total, lanes, synergies, installed };
}
/** The masteries the machine runs, in the order it installed them. */
export function lanesOf(b: MachineBuild, tree: Tree = TREE): MasteryId[] {
  const out: MasteryId[] = [];
  for (const id of b.nodes) {
    const n = tree.nodes[id];
    if (n && n.kind === 'core' && n.install) out.push(n.lane);
  }
  return out;
}
/** The pair of two masteries, whichever way round they are given; null for unknown lanes or twice the same. */
export function pairOf(x: MasteryId, y: MasteryId, tree: Tree = TREE): PairInfo | null {
  return tree.pair[`${x}+${y}`] ?? tree.pair[`${y}+${x}`] ?? null;
}
/** The pair a machine runs: its first two masteries; null while it runs fewer than two. */
export function machinePair(b: MachineBuild, tree: Tree = TREE): PairInfo | null {
  const run = lanesOf(b, tree);
  return run.length >= 2 ? pairOf(run[0], run[1], tree) : null;
}
/** What a machine is called by its build: its pair's name with two masteries, its lane's name with one, and the
 *  machine's own name while it runs none. */
export function machineName(b: MachineBuild, tree: Tree = TREE): string {
  const run = lanesOf(b, tree);
  if (run.length >= 2) return pairOf(run[0], run[1], tree)?.name ?? `${tree.lane[run[0]].title} + ${tree.lane[run[1]].title}`;
  return run.length === 1 ? tree.lane[run[0]].title : tree.rules.machine.name;
}
/** Core nodes owned in a lane: 0 = not installed, 6 = grade VI. */
export function coreCount(b: MachineBuild, m: MasteryId): number {
  let n = 0;
  for (const g of GRADES) if (b.nodes.includes(spineId(m, g))) n++;
  return n;
}

// ---------- buying ----------

export type Reason =
  | { kind: 'unknown' }
  | { kind: 'owned' }
  | { kind: 'age'; age: number }
  /** Rule 4a: the machine already runs as many masteries as it can (`lanes`, in install order). */
  | { kind: 'lanes'; max: number; lanes: readonly MasteryId[] }
  | { kind: 'needs'; node: NodeId }
  | { kind: 'points'; need: number; have: number };
export interface BuyCheck { ok: boolean; reasons: readonly Reason[] }

const OK: BuyCheck = Object.freeze({ ok: true, reasons: Object.freeze([]) as readonly Reason[] });
const OWNED: BuyCheck = Object.freeze({ ok: false, reasons: Object.freeze([{ kind: 'owned' }]) as readonly Reason[] });
const UNKNOWN: BuyCheck = Object.freeze({ ok: false, reasons: Object.freeze([{ kind: 'unknown' }]) as readonly Reason[] });

/** Rule 4a: this node would install a further lane on a machine that already runs as many as it can. */
function laneFull(b: MachineBuild, n: TreeNode, tree: Tree): boolean {
  return n.kind === 'core' && n.install && !b.nodes.includes(n.id) && lanesRun(b, tree) >= maxLanes(tree.rules);
}
/** True when everything a node needs besides points is there: its required nodes, the world age, and for a
 *  lane's first core node a free place for one more mastery. Allocates nothing. */
export function unlocked(b: MachineBuild, id: NodeId, tree: Tree = TREE): boolean {
  const n = tree.nodes[id];
  if (!n || n.age > b.worldAge || laneFull(b, n, tree)) return false;
  for (let i = 0; i < n.requires.length; i++) if (!b.nodes.includes(n.requires[i])) return false;
  return true;
}
/** True when the node can be bought right now. Allocates nothing. */
export function buyable(b: MachineBuild, id: NodeId, tree: Tree = TREE): boolean {
  const n = tree.nodes[id];
  return !!n && !b.nodes.includes(id) && unlocked(b, id, tree) && cost(b, id, tree) <= pointsLeft(b, tree);
}
/** Can this machine buy the node now, and if not, every reason why (world age first, then missing nodes, then
 *  points). Allocates only when the answer is no. */
export function canBuy(b: MachineBuild, id: NodeId, tree: Tree = TREE): BuyCheck {
  const n = tree.nodes[id];
  if (!n) return UNKNOWN;
  if (b.nodes.includes(id)) return OWNED;
  let reasons: Reason[] | null = null;
  if (n.age > b.worldAge) reasons = [{ kind: 'age', age: n.age }];
  if (laneFull(b, n, tree)) (reasons || (reasons = [])).push({ kind: 'lanes', max: maxLanes(tree.rules), lanes: lanesOf(b, tree) });
  for (let i = 0; i < n.requires.length; i++) {
    if (!b.nodes.includes(n.requires[i])) (reasons || (reasons = [])).push({ kind: 'needs', node: n.requires[i] });
  }
  const have = pointsLeft(b, tree);
  const need = cost(b, id, tree);
  if (need > have) (reasons || (reasons = [])).push({ kind: 'points', need, have: Math.max(0, have) });
  return reasons ? { ok: false, reasons } : OK;
}
/** The build after buying the node, or null when it cannot be bought. */
export function buy(b: MachineBuild, id: NodeId, tree: Tree = TREE): MachineBuild | null {
  return buyable(b, id, tree) ? withNodes(b, [...b.nodes, id]) : null;
}

// ---------- refunding (rule 5) ----------

export interface RefundCheck { ok: boolean; owned: boolean; /** Owned nodes that need this one. */ blockedBy: readonly NodeId[] }
const NO_BLOCK: readonly NodeId[] = Object.freeze([]) as readonly NodeId[];

export function canRefund(b: MachineBuild, id: NodeId, tree: Tree = TREE): RefundCheck {
  if (!b.nodes.includes(id)) return { ok: false, owned: false, blockedBy: NO_BLOCK };
  const deps = tree.dependents[id] ?? NO_BLOCK;
  let blockedBy: NodeId[] | null = null;
  for (let i = 0; i < deps.length; i++) if (b.nodes.includes(deps[i])) (blockedBy || (blockedBy = [])).push(deps[i]);
  return { ok: !blockedBy, owned: true, blockedBy: blockedBy ?? NO_BLOCK };
}
/** The build after refunding the node (its points come back), or null when something owned depends on it. */
export function refund(b: MachineBuild, id: NodeId, tree: Tree = TREE): MachineBuild | null {
  return canRefund(b, id, tree).ok ? withNodes(b, b.nodes.filter((n) => n !== id)) : null;
}

// ---------- reaching a node ----------

export interface Route {
  /** Nodes still to buy, in a legal order, the node itself last. Empty when it is owned or unknown. */
  nodes: readonly NodeId[];
  /** Their points together. */
  cost: number;
  /** Latest world age any of them needs. */
  age: number;
}
/** What must be bought to own a node, and what that costs in all. */
export function routeTo(b: MachineBuild, id: NodeId, tree: Tree = TREE): Route {
  const out: NodeId[] = [];
  let total = 0, age = 0, lanes = -1;
  const visit = (nid: NodeId): void => {
    const n = tree.nodes[nid];
    if (!n || b.nodes.includes(nid) || out.includes(nid)) return;
    for (const r of n.requires) visit(r);
    out.push(nid);
    if (n.kind === 'core' && n.install) {
      if (lanes < 0) lanes = lanesRun(b, tree);
      total += installCost(lanes++, tree.rules); // a route can install two lanes (a synergy): each at its own price
    } else total += n.baseCost;
    if (n.age > age) age = n.age;
  };
  visit(id);
  return { nodes: out, cost: total, age };
}

/** A machine to try a pair on (the preview's "Try it", the catalogue's link into the tree): the cap of the second
 *  world age (or of the only one), both lanes up to the pair's highest rank that age allows, the rest unspent.
 *  Pure: a helper over the rules above, it changes none of them. */
export function pairTrial(p: PairInfo, tree: Tree = TREE): MachineBuild {
  const worldAge = Math.min(1, tree.rules.worldAges.length - 1);
  let b: MachineBuild = { level: levelCap(worldAge, tree.rules), worldAge, nodes: [] };
  const goal = [...p.nodes].reverse().find((n) => n.age <= worldAge);
  const way = goal ? routeTo(b, goal.id, tree).nodes : [tree.lane[p.a].core[0].id, tree.lane[p.b].core[0].id];
  for (const id of way) b = buy(b, id, tree) ?? b;
  return b;
}

/** Follow a saved build order: the first node of `plan` the machine does not own and can buy now (its required
 *  nodes, the world age and its points all allow it), or null. With `ignorePoints` the points are not checked,
 *  so a panel can show what comes next while the machine still saves up for it. */
export function nextNode(plan: readonly NodeId[], b: MachineBuild, ignorePoints = false, tree: Tree = TREE): NodeId | null {
  const left = ignorePoints ? Infinity : pointsLeft(b, tree);
  for (let i = 0; i < plan.length; i++) {
    const id = plan[i];
    const n = tree.nodes[id];
    if (!n || b.nodes.includes(id)) continue;
    if (unlocked(b, id, tree) && (ignorePoints || cost(b, id, tree) <= left)) return id;
  }
  return null;
}

// ---------- checking a whole build ----------

export interface BuildError { /** Position in `nodes`, or -1 for the level or the world age. */ index: number; node: NodeId | null; text: string }
export interface Validation { ok: boolean; errors: readonly BuildError[] }

/** Replays a build in its order and reports everything that breaks a rule. */
export function validate(b: MachineBuild, tree: Tree = TREE): Validation {
  const { rules } = tree;
  const errors: BuildError[] = [];
  if (!Number.isInteger(b.level) || b.level < 0) errors.push({ index: -1, node: null, text: `Level ${b.level} is not a whole number of levels.` });
  if (!Number.isInteger(b.worldAge) || b.worldAge < 0 || b.worldAge >= rules.worldAges.length) {
    errors.push({ index: -1, node: null, text: `World age ${b.worldAge} does not exist (there are ${rules.worldAges.length}).` });
  }
  const have = pointsAt(b.level, b.worldAge, rules);
  const done: NodeId[] = [];
  let sum = 0, over = false, lanes = 0;
  b.nodes.forEach((id, index) => {
    const n = tree.nodes[id];
    if (!n) { errors.push({ index, node: id, text: 'There is no such node.' }); return; }
    if (done.includes(id)) { errors.push({ index, node: id, text: 'It is in the build twice.' }); return; }
    const why: string[] = [];
    if (n.age > b.worldAge) why.push(reasonText({ kind: 'age', age: n.age }, tree));
    if (n.kind === 'core' && n.install && lanes >= maxLanes(rules)) {
      why.push(reasonText({ kind: 'lanes', max: maxLanes(rules), lanes: lanesOf({ level: b.level, worldAge: b.worldAge, nodes: done }, tree) }, tree));
    }
    for (const r of n.requires) if (!done.includes(r)) why.push(reasonText({ kind: 'needs', node: r }, tree) + ' first');
    sum += n.kind === 'core' && n.install ? installCost(lanes++, rules) : n.baseCost;
    if (sum > have && !over) {
      over = true;
      why.push(`With it the build has spent ${sum} points, but level ${b.level} in the ${ageName(b.worldAge, rules)} gives ${have}`);
    }
    if (why.length) errors.push({ index, node: id, text: why.join('. ') + '.' });
    done.push(id);
  });
  return { ok: errors.length === 0, errors };
}

/** Keeps, in order, every node that is still legal at the build's level and world age and drops the rest
 *  (after the world age or the level went down, or after the rules changed under a saved build). */
export function fit(b: MachineBuild, tree: Tree = TREE): { build: MachineBuild; dropped: readonly NodeId[] } {
  const kept: NodeId[] = [];
  const dropped: NodeId[] = [];
  const cur = withNodes(b, kept, clampAge(b.worldAge, tree.rules));
  for (const id of b.nodes) {
    if (buyable(cur, id, tree)) kept.push(id); else if (!kept.includes(id)) dropped.push(id);
  }
  return { build: cur, dropped };
}

/** The same nodes in the tree's fixed order (a legal buying order for any legal set). */
export function canonicalOrder(ids: readonly NodeId[], tree: Tree = TREE): NodeId[] {
  const set = new Set<string>(ids);
  const out: NodeId[] = [];
  for (const n of tree.list) if (set.has(n.id)) out.push(n.id);
  return out;
}

// ---------- words ----------

export function ageName(worldAge: number, rules: MasteryRules = MASTERY_RULES): string {
  return rules.worldAges[clampAge(worldAge, rules)]?.name ?? `age ${worldAge + 1}`;
}
/** How a node is called when another node needs it: "Core II of Gunner", or its own name. */
export function nodeLabel(id: NodeId, tree: Tree = TREE): string {
  const n = tree.nodes[id];
  if (!n) return id;
  return n.kind === 'core' ? `Core ${numeral(n.grade)} of ${tree.lane[n.lane].title}` : n.name;
}
const pts = (n: number): string => (n === 1 ? '1 point' : `${n} points`);
const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const listed = (names: readonly string[]): string => (names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]);
/** A reason in plain words, without a full stop. */
export function reasonText(r: Reason, tree: Tree = TREE): string {
  switch (r.kind) {
    case 'unknown': return 'There is no such node';
    case 'owned': return 'Already installed';
    case 'age': return `The world must reach the ${ageName(r.age, tree.rules)}`;
    case 'lanes': return `This machine already runs ${COUNT[r.max] ?? r.max} ${r.max === 1 ? 'mastery' : 'masteries'}: ${listed(r.lanes.map((m) => tree.lane[m]?.title ?? m))}`;
    case 'needs': return `Needs ${nodeLabel(r.node, tree)}`;
    case 'points': return `Needs ${pts(r.need)}, you have ${r.have}`;
  }
}

// ---------- share code ----------
// AOM1.<level>.<age>.<lane>...   e.g. AOM1.24.m.m3e2.sh4l2v3.m_sh2  (level 24, Modern Age; marksman core III and two
// tiers of its e-path; shooter core IV with two l-tiers and three v-tiers; marksman+shooter synergies to rank 2)
// A legal build is closed downwards (cores chain, tiers chain, ranks chain), so it is fully described by how far
// each lane, each path and each lane pair goes. Lanes, paths and the world age are written as the shortest
// prefix of their id that no other id shares, never as positions: reordering the data does not change a code.

// Items (optional) follow as ~<item id> per slot in slot order, "-" for an empty slot before a filled one:
// AOM1.24.m.sh4l2v3~dmg~-~crit. A code without them is a machine without items, so older codes keep loading.
const CODE = 'AOM1';
const CODE_RE = /AOM1\.\d{1,4}\.[a-z]+(?:\.[a-z]+(?:_[a-z]+)?\d(?:[a-z]+\d)*)*(?:~[\w%-]*)*/i;

function shortKeys(ids: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const id of ids) {
    let k = id;
    for (let n = 1; n <= id.length; n++) {
      const p = id.slice(0, n);
      if (ids.every((o) => o === id || !o.startsWith(p))) { k = p; break; }
    }
    out[id] = k;
  }
  return out;
}
function resolveKey<T extends string>(key: string, ids: readonly T[]): T | null {
  const exact = ids.find((id) => id === key);
  if (exact) return exact;
  const hits = ids.filter((id) => id.startsWith(key));
  return hits.length === 1 ? hits[0] : null;
}
const localPath = (p: PathId): string => p.slice(p.indexOf('.') + 1);

/** The build as a short code. Buying order is not kept: a decoded build comes back in the tree's fixed order. */
export function encode(b: MachineBuild, tree: Tree = TREE): string {
  const { rules } = tree;
  const laneKey = shortKeys(tree.lanes.map((l) => l.id).sort());
  const ageKey = shortKeys(rules.worldAges.map((a) => a.id));
  const own = new Set<string>(b.nodes);
  const parts: string[] = [];
  for (const l of [...tree.lanes].sort((x, y) => (x.id < y.id ? -1 : 1))) {
    const cores = l.core.filter((c) => own.has(c.id)).length;
    if (!cores) continue;
    const pathKey = shortKeys(l.paths.map((p) => localPath(p.id)));
    let s = laneKey[l.id] + cores;
    for (const p of [...l.paths].sort((x, y) => (x.id < y.id ? -1 : 1))) {
      const k = p.tiers.filter((t) => own.has(t.id)).length;
      if (k) s += pathKey[localPath(p.id)] + k;
    }
    parts.push(s);
  }
  const pairs = new Map<string, number>();
  for (const s of tree.synergies) {
    if (!own.has(s.id)) continue;
    const [x, y] = [s.lane, s.laneB].sort();
    const key = laneKey[x] + '_' + laneKey[y];
    pairs.set(key, Math.max(pairs.get(key) ?? 0, s.rank));
  }
  for (const key of [...pairs.keys()].sort()) parts.push(key + pairs.get(key));
  const age = rules.worldAges[clampAge(b.worldAge, rules)];
  const slots = [...(b.items ?? [])];
  while (slots.length && !slots[slots.length - 1]) slots.pop();
  const items = slots.map((id) => '~' + (id ? encodeURIComponent(id) : '-')).join('');
  return [CODE, String(Math.max(0, Math.floor(b.level) || 0)), ageKey[age.id], ...parts].join('.') + items;
}

export type Decoded =
  | {
    ok: true; build: MachineBuild;
    /** Nodes of the code that the current rules no longer allow. */
    dropped: readonly NodeId[];
    /** A sentence for each thing left out that the player should know of (a third mastery from an older code). */
    notes: readonly string[];
  }
  | { ok: false; error: string };

/** Reads a code out of any text (the code alone, a link with it in the hash, a whole pasted message).
 *  Items the code names come back in `build.items` (only those the catalogue knows, in as many slots as the
 *  machine's level has); a code without items gives a build without `items`. */
export function decode(text: string, tree: Tree = TREE, catalogue: readonly ItemDef[] = ITEMS, itemRules: ItemRules = ITEM_RULES): Decoded {
  const { rules } = tree;
  let src = text;
  try { src = decodeURIComponent(text); } catch { /* not an encoded address */ }
  const m = CODE_RE.exec(src);
  if (!m) return { ok: false, error: 'There is no machine code in this text. A code starts with AOM1.' };
  const [nodePart, ...itemIds] = m[0].split('~');
  const [, levelStr, ageStr, ...parts] = nodePart.split('.');
  const ageId = resolveKey(ageStr.toLowerCase(), rules.worldAges.map((a) => a.id));
  if (ageId === null) return { ok: false, error: `The code names a world age ("${ageStr}") this version does not have.` };
  const worldAge = rules.worldAges.findIndex((a) => a.id === ageId);
  const laneIds = tree.lanes.map((l) => l.id);
  const want: NodeId[] = [];
  for (const raw of parts) {
    const part = raw.toLowerCase();
    const pair = /^([a-z]+)_([a-z]+)(\d)$/.exec(part);
    if (pair) {
      const x = resolveKey(pair[1], laneIds), y = resolveKey(pair[2], laneIds);
      if (!x || !y) return { ok: false, error: `The code names a lane ("${pair[1]}_${pair[2]}") this version does not have.` };
      for (let r = 1; r <= Number(pair[3]); r++) {
        const rank = r as 1 | 2 | 3;
        const id = tree.nodes[synergyId(x, y, rank)] ? synergyId(x, y, rank) : synergyId(y, x, rank);
        want.push(id);
      }
      continue;
    }
    const head = /^([a-z]+)(\d)/.exec(part);
    const lane = head ? resolveKey(head[1], laneIds) : null;
    if (!head || !lane) return { ok: false, error: `The code names a lane ("${part}") this version does not have.` };
    const l = tree.lane[lane];
    for (let g = 0; g < Math.min(6, Number(head[2])); g++) want.push(l.core[g].id);
    const rest = part.slice(head[0].length);
    const re = /([a-z]+)(\d)/g;
    const locals = l.paths.map((p) => localPath(p.id));
    for (let t = re.exec(rest); t; t = re.exec(rest)) {
      const local = resolveKey(t[1], locals);
      const p = l.paths.find((q) => localPath(q.id) === local);
      if (!p) return { ok: false, error: `The code names a path ("${t[1]}" in ${l.title}) this version does not have.` };
      for (let k = 0; k < Math.min(p.tiers.length, Number(t[2])); k++) want.push(p.tiers[k].id);
    }
  }
  const known = want.filter((id) => tree.nodes[id]);
  const level = Number(levelStr);
  const fitted = fit({ level, worldAge, nodes: canonicalOrder(known, tree) }, tree);
  const dropped = [...want.filter((id) => !tree.nodes[id]), ...fitted.dropped];
  const notes: string[] = [];
  const lost = fitted.dropped.map((id) => tree.nodes[id]).filter((n): n is CoreNode => !!n && n.kind === 'core' && n.install && n.age <= worldAge);
  const kept = lanesOf(fitted.build, tree);
  if (lost.length && kept.length >= maxLanes(rules)) {
    notes.push(`A machine runs ${COUNT[maxLanes(rules)] ?? maxLanes(rules)} masteries at most: ${listed(lost.map((n) => tree.lane[n.lane].title))} ${lost.length === 1 ? 'was' : 'were'} left out.`);
  }
  if (!itemIds.length) return { ok: true, build: fitted.build, dropped, notes };
  const items: (ItemId | null)[] = itemIds.slice(0, itemSlots(level, itemRules)).map((id) => (catalogue.some((it) => it.id === id && it.kind === 'fit') ? id : null));
  while (items.length < itemSlots(level, itemRules)) items.push(null);
  return { ok: true, build: { ...fitted.build, items }, dropped, notes };
}

// ---------- checks for the design data ----------

/** Everything in the rules and the synergies that the tree cannot be built from as the contract describes.
 *  Empty when the data is sound. Each entry is a full sentence that names the place. */
export function dataProblems(tree: Tree = TREE, synergies: readonly SynergyDef[] = SYNERGIES, pairDefs: readonly PairDef[] = tree === TREE ? PAIRS : []): string[] {
  const { rules } = tree;
  const out: string[] = [];
  const families = Object.keys(FAMILY_ABILITIES) as MasteryId[];
  const order = rules.laneOrder;
  for (const f of families) if (!order.includes(f)) out.push(`rules.laneOrder: the mastery "${f}" is missing.`);
  if (new Set(order).size !== order.length) out.push('rules.laneOrder: a mastery is listed twice.');
  for (const m of order) {
    if (!FAMILY_ABILITIES[m]) { out.push(`rules.laneOrder: "${m}" is not a mastery.`); continue; }
    const l = rules.lanes[m];
    if (!l) { out.push(`rules.lanes: "${m}" has no entry.`); continue; }
    if (!l.title) out.push(`rules.lanes.${m}: the title is empty.`);
    if (l.core.length !== 6) out.push(`rules.lanes.${m}.core: needs 6 grades, has ${l.core.length}.`);
    for (const p of FAMILY_ABILITIES[m].paths) {
      if (p.tiers.length < 1 || p.tiers.length > 5) out.push(`${p.id}: a path needs 1 to 5 tiers (tier nodes sit in columns II to VI and are priced by column), it has ${p.tiers.length}.`);
      if (!/^[a-z]+\.[a-z]+$/.test(p.id)) out.push(`${p.id}: path ids must be lower-case letters (the share code is built from them).`);
    }
  }
  const ages = rules.worldAges.length;
  if (ages < 1) out.push('rules.worldAges: is empty.');
  if (new Set(rules.worldAges.map((a) => a.id)).size !== ages) out.push('rules.worldAges: two ages share an id.');
  for (const a of rules.worldAges) if (!/^[a-z]+$/.test(a.id)) out.push(`rules.worldAges: the id "${a.id}" must be lower-case letters (the share code is built from it).`);
  rules.gradeAge.forEach((a, g) => {
    if (!Number.isInteger(a) || a < 0 || a >= ages) out.push(`rules.gradeAge[${g}]: ${a} is not a world age (0 to ${ages - 1}).`);
    if (g > 0 && a < rules.gradeAge[g - 1]) out.push(`rules.gradeAge[${g}]: a later grade cannot open in an earlier age than the grade before it.`);
  });
  if (rules.gradeAge[0] !== 0) out.push('rules.gradeAge[0]: the first grade must open in the first age, or a new machine can buy nothing.');
  const caps = rules.levelCapByWorldAge;
  if (caps.length !== ages) out.push(`rules.levelCapByWorldAge: needs one entry per world age (${ages}), has ${caps.length}.`);
  caps.forEach((c, i) => {
    if (!Number.isInteger(c) || c < 1) out.push(`rules.levelCapByWorldAge[${i}]: ${c} is not a level.`);
    if (i > 0 && c < caps[i - 1]) out.push(`rules.levelCapByWorldAge[${i}]: the cap cannot fall from one age to the next.`);
  });
  if (caps.length && caps[caps.length - 1] !== rules.pointCap) out.push(`rules.levelCapByWorldAge: the last entry (${caps[caps.length - 1]}) must equal pointCap (${rules.pointCap}).`);
  const costs: [string, readonly number[]][] = [['core', rules.cost.core], ['tier', rules.cost.tier], ['synergy', rules.cost.synergy]];
  for (const [k, list] of costs) {
    list.forEach((c, i) => {
      if (k === 'core' && i === 0) return; // unused: cost.install prices a lane's first core node
      if (!Number.isInteger(c) || c < 1) out.push(`rules.cost.${k}[${i}]: ${c} is not a whole number of points (1 or more).`);
    });
  }
  const install: readonly number[] | undefined = rules.cost.install;
  if (!install || install.length !== order.length) out.push(`rules.cost.install: needs one price per lane a machine can run (${order.length}), has ${install ? install.length : 'none'}.`);
  else install.forEach((c, i) => { if (!Number.isInteger(c) || c < 0) out.push(`rules.cost.install[${i}]: ${c} is not a whole number of points.`); });
  if (rules.cost.tier.length !== 5) out.push(`rules.cost.tier: needs five prices, for the columns II to VI, has ${rules.cost.tier.length}.`);
  if (!(rules.levelGold.base > 0) || !(rules.levelGold.growth >= 1)) out.push('rules.levelGold: base must be above 0 and growth at least 1.');
  for (const key of Object.keys(rules.text)) {
    const isPath = families.some((f) => FAMILY_ABILITIES[f].paths.some((p) => p.id === key));
    if (!isPath && !(key in TIERS)) out.push(`rules.text: "${key}" is neither a path id nor a tier id.`);
  }
  const seen = new Set<string>();
  for (const s of synergies) {
    const at = `synergy ${s.id}`;
    if (seen.has(s.id)) out.push(`${at}: the id is used twice.`);
    seen.add(s.id);
    const ia = order.indexOf(s.a), ib = order.indexOf(s.b);
    if (ia < 0 || ib < 0) { out.push(`${at}: "${s.a}" or "${s.b}" is not a lane.`); continue; }
    if (ia === ib) out.push(`${at}: a combination needs two different masteries.`);
    else if (ib < ia) out.push(`${at}: a (${s.a}) must come before b (${s.b}) in rules.laneOrder; the id is then "${synergyId(s.b, s.a, s.rank)}".`);
    if (s.id !== synergyId(s.a, s.b, s.rank)) out.push(`${at}: the id must be "${synergyId(s.a, s.b, s.rank)}" for a, b and rank as given.`);
    if (![1, 2, 3].includes(s.rank)) out.push(`${at}: rank ${s.rank} is not 1, 2 or 3.`);
    if (!Number.isInteger(s.column) || s.column < 0 || s.column > 5) out.push(`${at}: column ${s.column} is not a grade column (0 to 5).`);
    if (s.rank > 1) {
      const below = synergies.find((o) => o.a === s.a && o.b === s.b && o.rank === s.rank - 1);
      if (!below) out.push(`${at}: rank ${s.rank - 1} of the same pair is missing, so nothing leads to it.`);
      else if (below.column > s.column) out.push(`${at}: it sits in an earlier column (${s.column}) than the rank below it (${below.column}).`);
    }
    if (!s.name || !s.line || !s.rule) out.push(`${at}: name, line and rule must all be filled in.`);
  }
  const pairSeen = new Set<string>();
  for (const p of pairDefs) {
    const at = `pair ${p.a}+${p.b}`;
    const ia = order.indexOf(p.a), ib = order.indexOf(p.b);
    if (ia < 0 || ib < 0) { out.push(`${at}: "${p.a}" or "${p.b}" is not a lane.`); continue; }
    if (ia >= ib) out.push(`${at}: a (${p.a}) must come before b (${p.b}) in rules.laneOrder.`);
    if (pairSeen.has(`${p.a}+${p.b}`)) out.push(`${at}: the pair is listed twice.`);
    pairSeen.add(`${p.a}+${p.b}`);
    if (!p.name || !p.line) out.push(`${at}: name and line must be filled in.`);
  }
  if (rules.maxLanes !== undefined && (!Number.isInteger(rules.maxLanes) || rules.maxLanes < 1)) out.push(`rules.maxLanes: ${rules.maxLanes} is not a number of masteries (1 or more).`);
  if (rules.pointCap >= tree.totalCost) out.push(`rules.pointCap (${rules.pointCap}) is not below the cost of the whole tree (${tree.totalCost}): a machine could own everything.`);
  return out;
}

/** Everything that keeps a preset from being a legal build at its level and world age. Each entry names the
 *  preset and, where one is at fault, the node. */
export function presetProblems(p: PresetBuild, tree: Tree = TREE): string[] {
  const at = `Preset "${p.name}" (${p.id})`;
  const v = validate({ level: p.level, worldAge: p.worldAge, nodes: p.nodes }, tree);
  const out = v.errors.map((e) => {
    if (e.node === null) return `${at}: ${e.text}`;
    const n = tree.nodes[e.node];
    return `${at}: step ${e.index + 1}, ${e.node}${n ? ` (${n.kind === 'core' ? nodeLabel(e.node, tree) : n.name})` : ''}: ${e.text}`;
  });
  if (!p.name || !p.story) out.push(`${at}: name and story must be filled in.`);
  return out;
}
