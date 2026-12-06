// Data of the Masteries page, built from the game's own data only: the rules (src/mastery/data/rules.ts), the
// ability data (src/data/abilities.ts, through the tree model), the combination pairs (src/mastery/data/synergies.ts).
// Pure: no DOM, no simulation. Nothing about a lane is written here: lanes, their order, their count, grades, paths,
// tiers, names and prices all come from the rules object, so a renamed, re-ordered, removed or added lane follows.
// The real numbers (the sandbox) are in numbers.ts, loaded after the first paint.
import { TIERS } from '../../data/abilities';
import { spineId, type MasteryId, type MasteryRules, type NodeId, type PairDef, type SynergyDef } from '../../mastery/contract';
import { MASTERY_RULES } from '../../mastery/data/rules';
import { PAIRS, SYNERGIES } from '../../mastery/data/synergies';
import { buildTree, encode, installCost, levelCap, maxLanes, numeral, type MachineBuild, type Tree } from '../../mastery/model';

/** What a mastery is for, read from what its grades give (rules.grades): gold, a boost or a slow, or damage. */
export type Kind = 'weapon' | 'support' | 'earner';
export const KIND_LABEL: Record<Kind, string> = { weapon: 'Weapon', support: 'Support', earner: 'Earner' };

export interface GradeRow {
  /** 0-based grade (= the tree's column). */
  grade: number;
  numeral: string;
  name: string;
  line: string;
  /** World age it opens in (index into rules.worldAges) and that age's name. */
  age: number;
  ageName: string;
  /** Points it costs; for the first grade: the price as a machine's first mastery. */
  cost: number;
  /** For the first grade only: what installing it costs as the machine's second mastery (null otherwise). */
  costSecond: number | null;
  /** Points the spine costs up to and including this grade (as a first mastery). */
  total: number;
  /** The node it is in the tree. */
  node: NodeId;
}
export interface TierRow {
  node: NodeId;
  tierId: string;
  /** 1-based number in its path. */
  tier: number;
  name: string;
  line: string;
  rule: string;
  tradeoff: string | null;
  showpiece: boolean;
  /** Grade column (0-based) it sits in: it needs that grade first. */
  column: number;
  cost: number;
  age: number;
}
export interface PathRow { id: string; ix: number; name: string; identity: string; tint: string; tiers: TierRow[] }
export interface PartnerRow {
  /** The other lane. */
  lane: MasteryId;
  title: string;
  colour: string;
  /** Key of the pair (`a+b` in lane order). */
  key: string;
  name: string;
  line: string;
  /** True when the catalogue names the pair (else the name is just the two lanes'). */
  named: boolean;
  /** Its combination nodes, by rank. */
  nodes: { name: string; line: string; column: number }[];
}
export interface LaneData {
  id: MasteryId;
  index: number;
  title: string;
  installs: string;
  colour: string;
  kind: Kind;
  grades: GradeRow[];
  paths: PathRow[];
  partners: PartnerRow[];
  /** Points of the whole lane (all grades and tiers, its install as a first mastery). */
  cost: number;
  /** Number of tier nodes in its paths. */
  tierCount: number;
  /** A build with this lane complete as far as the last age allows, as a share code for the tree page. */
  code: string;
}
export interface PageData {
  lanes: LaneData[];
  lane: Record<string, LaneData>;
  ages: { id: string; name: string; frame: string }[];
  maxLanes: number;
  pointCap: number;
  /** Number of grades a lane has (from the data). */
  gradeCount: number;
  tree: Tree;
}

/** The kind of a mastery by what its grades give. */
export function kindOf(m: MasteryId, rules: MasteryRules): Kind {
  const g = rules.grades?.[m];
  if (g?.income !== undefined || g?.bounty !== undefined) return 'earner';
  if (g?.buffDmg !== undefined || g?.buffRate !== undefined || g?.slow !== undefined) return 'support';
  return 'weapon';
}

/** The page's data for these rules (default: the shipped ones). */
export function pageData(rules: MasteryRules = MASTERY_RULES, synergies: readonly SynergyDef[] = SYNERGIES, pairs: readonly PairDef[] = PAIRS): PageData {
  const tree = buildTree(rules, synergies, pairs);
  const ages = rules.worldAges.map((a) => ({ id: a.id, name: a.name, frame: a.frame }));
  const ageName = (i: number): string => ages[i]?.name ?? `Age ${i + 1}`;
  const lanes: LaneData[] = tree.lanes.map((l) => {
    let total = 0;
    const grades: GradeRow[] = l.core.map((c) => {
      const first = c.install;
      const cost = first ? installCost(0, rules) : c.baseCost;
      total += cost;
      return {
        grade: c.grade, numeral: numeral(c.grade), name: c.name, line: c.line, age: c.age, ageName: ageName(c.age),
        cost, costSecond: first && maxLanes(rules) > 1 ? installCost(1, rules) : null, total, node: c.id,
      };
    });
    const paths: PathRow[] = l.paths.map((p) => ({
      id: p.id, ix: p.ix, name: p.name, identity: p.identity, tint: p.tint,
      tiers: p.tiers.map((t) => ({
        node: t.id, tierId: t.tierId, tier: t.tier, name: t.name, line: t.line, rule: t.rule, tradeoff: t.tradeoff,
        showpiece: !!TIERS[t.tierId]?.showpiece, column: t.column, cost: t.baseCost, age: t.age,
      })),
    }));
    const partners: PartnerRow[] = tree.pairs
      .filter((p) => p.a === l.id || p.b === l.id)
      .map((p) => {
        const other = p.a === l.id ? p.b : p.a;
        const o = tree.lane[other];
        return {
          lane: other, title: o.title, colour: o.colour, key: p.key, name: p.name, line: p.line, named: p.named,
          nodes: p.nodes.map((n) => ({ name: n.name, line: n.line, column: n.column })),
        };
      })
      .sort((x, y) => tree.lane[x.lane].index - tree.lane[y.lane].index);
    const last = Math.max(0, rules.worldAges.length - 1);
    const full: MachineBuild = { level: levelCap(last, rules), worldAge: last, nodes: l.core.map((c) => c.id) };
    return {
      id: l.id, index: l.index, title: l.title, installs: l.installs, colour: l.colour, kind: kindOf(l.id, rules),
      grades, paths, partners, cost: l.cost + installCost(0, rules),
      tierCount: paths.reduce((s, p) => s + p.tiers.length, 0), code: encode(full, tree),
    };
  });
  const lane: Record<string, LaneData> = {};
  for (const l of lanes) lane[l.id] = l;
  return {
    lanes, lane, ages, maxLanes: maxLanes(rules), pointCap: rules.pointCap,
    gradeCount: lanes.reduce((n, l) => Math.max(n, l.grades.length), 0), tree,
  };
}

// ---------- the machines the numbers are shown for ----------

/** The cheapest one-mastery machine that has grade `grade` of a lane: its level is exactly the points its
 *  spine costs up to that grade, in the world age that opens the grade. Null for a grade the lane does not have. */
export function ladderBuild(d: PageData, lane: MasteryId, grade: number): MachineBuild | null {
  const l = d.lane[lane];
  const g = l?.grades[grade];
  if (!g) return null;
  return { level: Math.max(1, g.total), worldAge: g.age, nodes: l.grades.slice(0, grade + 1).map((r) => r.node) };
}
/** The machine a tier's offer is asked for: the ladder machine at the tier's grade, with the points for the
 *  earlier tiers of its path (the offer buys those first, as the game's offer does) and none to spare, so the
 *  specialist's Focus bonus does not move and the offer shows what the tier itself changes. */
export function tierBuild(d: PageData, lane: MasteryId, path: number, tier: number): MachineBuild | null {
  const p = d.lane[lane]?.paths[path];
  const t = p?.tiers[tier];
  if (!t) return null;
  const base = ladderBuild(d, lane, t.column);
  if (!base) return null;
  const extra = p.tiers.slice(0, tier).reduce((s, x) => s + x.cost, 0);
  // the world age must open every grade up to the tier's column
  return { level: base.level + extra, worldAge: Math.max(base.worldAge, t.age), nodes: base.nodes };
}

// ---------- links ----------

export type Route =
  | { kind: 'overview' }
  | { kind: 'lane'; lane: MasteryId }
  | { kind: 'compare'; a: MasteryId; b: MasteryId; grade: number };

/** Reads the page's hash: "#<lane>", "#compare=a,b&grade=3" (grade 1-based, as shown), anything else: the overview. */
export function parseHash(hash: string, d: PageData): Route {
  let h = hash.replace(/^#/, '');
  try { h = decodeURIComponent(h); } catch { /* keep as is */ }
  if (d.lane[h]) return { kind: 'lane', lane: h as MasteryId };
  const m = /^compare=([^&]*)(?:&grade=(\d+))?/.exec(h);
  if (m) {
    const ids = m[1].split(',').filter((x) => d.lane[x]);
    const a = ids[0] ?? d.lanes[0]?.id;
    const b = ids[1] ?? d.lanes.find((l) => l.id !== a)?.id ?? a;
    const g = Math.max(1, Math.min(d.gradeCount, Number(m[2]) || 1)) - 1;
    if (a && b) return { kind: 'compare', a, b, grade: g };
  }
  return { kind: 'overview' };
}
export function hashOf(r: Route): string {
  if (r.kind === 'lane') return '#' + r.lane;
  if (r.kind === 'compare') return `#compare=${r.a},${r.b}&grade=${r.grade + 1}`;
  return '#';
}

// ---------- search ----------

export interface Hit {
  lane: MasteryId;
  /** What matched: the lane itself, a grade, a path, a tier or a pair. */
  what: 'lane' | 'grade' | 'path' | 'tier' | 'pair';
  title: string;
  text: string;
  /** Element id on the lane's view to scroll to. */
  anchor: string;
}
interface Entry extends Hit { hay: string }
const INDEX = new WeakMap<PageData, Entry[]>();

/** Element ids of the lane view's parts (stable, built from data ids). */
export const anchorOf = {
  grade: (lane: string, g: number): string => `m-${lane}-g${g}`,
  tier: (tierId: string): string => `m-t-${tierId.replace(/\./g, '-')}`,
  path: (pathId: string): string => `m-p-${pathId.replace(/\./g, '-')}`,
  pair: (key: string): string => `m-x-${key.replace(/\+/g, '-')}`,
};

function entries(d: PageData): Entry[] {
  const hit = INDEX.get(d);
  if (hit) return hit;
  const out: Entry[] = [];
  const add = (e: Hit, ...more: (string | null)[]): void => { out.push({ ...e, hay: [e.title, e.text, ...more].join(' \n ').toLowerCase() }); };
  for (const l of d.lanes) {
    add({ lane: l.id, what: 'lane', title: l.title, text: l.installs, anchor: 'top' }, KIND_LABEL[l.kind]);
    for (const g of l.grades) add({ lane: l.id, what: 'grade', title: `${l.title} ${g.numeral}: ${g.name}`, text: g.line, anchor: anchorOf.grade(l.id, g.grade) });
    for (const p of l.paths) {
      add({ lane: l.id, what: 'path', title: `${l.title}: ${p.name}`, text: p.identity, anchor: anchorOf.path(p.id) });
      for (const t of p.tiers) add({ lane: l.id, what: 'tier', title: `${t.name} (${l.title}, ${p.name} ${t.tier})`, text: t.line, anchor: anchorOf.tier(t.tierId) }, t.rule, t.tradeoff);
    }
  }
  for (const p of d.tree.pairs) {
    for (const lane of [p.a, p.b]) {
      add({ lane, what: 'pair', title: `${p.name} (${d.lane[p.a].title} + ${d.lane[p.b].title})`, text: p.line, anchor: anchorOf.pair(p.key) },
        ...p.nodes.map((n) => `${n.name} ${n.line}`));
    }
  }
  INDEX.set(d, out);
  return out;
}

/** Every entry whose name, line or rule holds all the words of the query; at most `max`, one per pair and lane. */
export function search(d: PageData, query: string, max = 24): Hit[] {
  const words = query.toLowerCase().split(/\s+/).filter((w) => w.length > 0);
  if (!words.length || words.join('').length < 2) return [];
  const rank = { lane: 0, grade: 1, path: 2, tier: 3, pair: 4 } as const;
  const out: Hit[] = [];
  const seenPair = new Set<string>();
  const list = entries(d)
    .filter((e) => words.every((w) => e.hay.includes(w)))
    .sort((x, y) => {
      const tx = words.every((w) => x.title.toLowerCase().includes(w)) ? 0 : 1;
      const ty = words.every((w) => y.title.toLowerCase().includes(w)) ? 0 : 1;
      return tx - ty || rank[x.what] - rank[y.what];
    });
  for (const e of list) {
    if (e.what === 'pair') { if (seenPair.has(e.anchor)) continue; seenPair.add(e.anchor); }
    out.push({ lane: e.lane, what: e.what, title: e.title, text: e.text, anchor: e.anchor });
    if (out.length >= max) break;
  }
  return out;
}

/** The node id of a lane's first grade (the one that installs it). */
export const installNode = (m: MasteryId): NodeId => spineId(m, 0);
