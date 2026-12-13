// The design book's view of the data: trees, nodes, stats and mechanics looked up across all the weapon files and
// their pairings, and plain-word renderings of requirements and modifiers. Everything here is read from
// src/rpg/data (WEAPONS, PAIRS, RULES) and the contract; nothing about a weapon is written in this file.
import { CORE_STATS, PIPELINE_STATS, PATHS, WEAPON_IDS, type MechanicDef, type Mod, type NodeDef, type NodeId, type NodeKind, type PairDef, type PairId, type Req, type StatDef, type StatId, type TreeId, type WeaponDef, type WeaponId } from '../contract';
import { PAIRS, RULES, WEAPONS } from '../data';

export { PAIRS, RULES, WEAPONS, WEAPON_IDS, PATHS };

export const W = (id: WeaponId): WeaponDef => WEAPONS[id];
export const wname = (id: WeaponId): string => WEAPONS[id]?.name ?? id;
export const isStub = (id: WeaponId): boolean => !WEAPONS[id] || !!WEAPONS[id].stub;
export const pairOf = (p: WeaponId, s: WeaponId): PairDef | undefined => PAIRS[`${p}+${s}` as PairId];
export const pairsOf = (p: WeaponId): PairDef[] => WEAPON_IDS.filter((s) => s !== p).map((s) => pairOf(p, s)).filter((x): x is PairDef => !!x);

/** How many guns the game has, and how many directional pairings that makes (each gun with each other as its
 *  second weapon). Every count of guns or pairings in the book's texts is one of these. */
export const GUN_COUNT = WEAPON_IDS.length;
export const PAIR_COUNT = GUN_COUNT * (GUN_COUNT - 1);
const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
/** A count in words up to twelve ("seven"), in digits above; `cap` starts it with a capital. */
export function countWord(n: number, cap = false): string {
  const t = NUMBER_WORDS[n] ?? String(n);
  return cap ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}
/** A pairing that is only a stand-in so far (a gun's skeleton writes one with "Placeholder" texts until its owner
 *  writes the real pairing): the book shows it as being built, not as designed. */
export const isPlaceholder = (p: PairDef | undefined): boolean =>
  !!p && arr(p.nodes).some((n) => /placeholder/i.test(n.tradeoff ?? '') || arr(n.ranks).some((r) => /placeholder/i.test(r?.text ?? '')));
/** A pairing that is designed: in the data and not a stand-in. */
export const pairDone = (p: WeaponId, s: WeaponId): boolean => { const d = pairOf(p, s); return !!d && !isPlaceholder(d); };

/* ---------- trees ---------- */

export interface TreeView {
  id: TreeId;
  kind: 'p' | 's' | 'x';
  title: string;
  nodes: NodeDef[];
  /** Paths in display order (primary: PATHS; secondary: its declared paths; pairing: none). */
  paths: { id: string; name: string }[];
}

const arr = <T,>(x: T[] | undefined | null): T[] => (Array.isArray(x) ? x : []);

export function primaryTree(w: WeaponId): TreeView {
  return { id: `p:${w}`, kind: 'p', title: `${wname(w)} tree`, nodes: arr(W(w)?.primary), paths: PATHS[w].map((p) => ({ id: p.id, name: p.name })) };
}
export function secondaryTree(w: WeaponId): TreeView {
  const s = W(w)?.secondary;
  return { id: `s:${w}`, kind: 's', title: `${wname(w)} as a secondary mastery`, nodes: arr(s?.nodes), paths: arr(s?.paths) };
}
export function pairTree(p: PairDef): TreeView {
  return { id: `x:${p.id}`, kind: 'x', title: `${wname(p.primary)} + ${wname(p.secondary)}`, nodes: arr(p.nodes), paths: [] };
}
export function treeTitle(id: TreeId): string {
  const [k, rest] = id.split(':') as ['p' | 's' | 'x', string];
  if (k === 'p') return `${wname(rest as WeaponId)} tree`;
  if (k === 's') return `${wname(rest as WeaponId)} mastery (secondary)`;
  const [a, b] = rest.split('+') as [WeaponId, WeaponId];
  return `${wname(a)} + ${wname(b)} pairing`;
}
export const treeOfId = (id: NodeId): TreeId => id.split('/')[0] as TreeId;

/** Nodes in reading order: by row, then column. */
export const ordered = (nodes: NodeDef[]): NodeDef[] => [...nodes].sort((a, b) => (a.row - b.row) || (a.col - b.col));

/** A short number for every node of a tree, shared by the drawn tree and the list ("7"). */
export function codes(nodes: NodeDef[]): Map<NodeId, string> {
  const m = new Map<NodeId, string>();
  ordered(nodes).forEach((n, i) => m.set(n.id, String(i + 1)));
  return m;
}

/* ---------- lookups across all files ---------- */

export interface NodeInfo { def: NodeDef; tree: TreeId }
export interface StatInfo extends StatDef { from: string }

export const NODES = new Map<NodeId, NodeInfo>();
export const STATS = new Map<StatId, StatInfo>();
export const MECHS = new Map<string, MechanicDef & { from: string }>();
/** Ids seen more than once (a data error the consistency page reports). */
export const DUPLICATE_IDS: string[] = [];

function addNodes(nodes: NodeDef[], tree: TreeId): void {
  for (const n of nodes) {
    if (!n || typeof n.id !== 'string') continue;
    if (NODES.has(n.id)) DUPLICATE_IDS.push(n.id);
    NODES.set(n.id, { def: n, tree });
  }
}
function addStats(stats: StatDef[] | undefined, from: string, base?: Record<StatId, number>): void {
  for (const s of arr(stats)) STATS.set(s.id, { ...s, base: s.base ?? base?.[s.id], from });
}
function addMechs(m: MechanicDef[] | undefined, from: string): void {
  for (const x of arr(m)) MECHS.set(x.id, { ...x, from });
}
for (const s of [...CORE_STATS, ...PIPELINE_STATS]) STATS.set(s.id, { ...s, from: 'core' });
for (const w of WEAPON_IDS) {
  const d = W(w);
  if (!d) continue;
  addNodes(arr(d.primary), `p:${w}`);
  addNodes(arr(d.secondary?.nodes), `s:${w}`);
  addStats(d.stats, `${d.name}`, d.base);
  addStats(d.secondary?.stats, `${d.name} mastery`);
  addMechs(d.mechanics, d.name);
  addMechs(d.secondary?.mechanics, `${d.name} mastery`);
}
for (const p of Object.values(PAIRS)) {
  if (!p) continue;
  addNodes(arr(p.nodes), `x:${p.id}`);
  addStats(p.stats, p.name);
  addMechs(p.mechanics, p.name);
}

export const statLabel = (id: StatId): string => STATS.get(id)?.label ?? id;
export const nodeName = (id: NodeId): string => NODES.get(id)?.def.name ?? id;

/* ---------- words ---------- */

export const KIND_LABEL: Record<NodeKind, string> = {
  attribute: 'Attribute', mechanic: 'Mechanic', gateway: 'Gateway', keystone: 'Keystone', hybrid: 'Hybrid', hybridKeystone: 'Hybrid keystone',
  root: 'Element', enhancement: 'Enhancement', // element trees (CORE, 2026-12-12: the two node kinds the element layer added)
};

export const DELIVERY_WORDS: Record<WeaponDef['delivery'], string> = {
  projectile: 'Projectiles fly to the target',
  shell: 'Shells burst on impact',
  homing: 'Guided rounds pursue the target',
  pierce: 'Shots pass through enemies',
  chain: 'Discharges jump between enemies',
  beam: 'A continuous beam',
};

export function pathName(tree: TreeId, path: string | undefined): string {
  if (!path) return '';
  const [k, rest] = tree.split(':');
  if (k === 'p') return PATHS[rest as WeaponId]?.find((p) => p.id === path)?.name ?? path;
  if (k === 's') return arr(W(rest as WeaponId)?.secondary?.paths).find((p) => p.id === path)?.name ?? path;
  return path;
}

const pts = (n: number): string => `${n} ${n === 1 ? 'point' : 'points'}`;

export function reqText(r: Req): string {
  if ('node' in r) {
    const n = NODES.get(r.node);
    const rank = r.rank ?? 1;
    const name = n ? n.def.name : `${r.node} (missing)`;
    const where = n ? ` (${treeTitle(n.tree)})` : '';
    const max = n?.def.ranks?.length ?? 1;
    return max > 1 || rank > 1 ? `${name} at rank ${rank}${where}` : `${name}${where}`;
  }
  if ('tree' in r) {
    const p = r.path ? pathName(r.tree, r.path) : '';
    return p ? `${pts(r.points)} in ${p} (${treeTitle(r.tree)})` : `${pts(r.points)} in the ${treeTitle(r.tree)}`;
  }
  return `tower level ${r.level}`;
}

const num = (v: number): string => (Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100));

export function modText(m: Mod): string {
  const def = STATS.get(m.stat);
  const label = def?.label ?? m.stat;
  const unit = def?.unit ?? '';
  if (m.op === 'pct') return `${label} ${m.value >= 0 ? '+' : '−'}${num(Math.abs(m.value))}%`;
  if (m.op === 'mul') return `${label} ×${num(m.value)}`;
  return `${label} ${m.value >= 0 ? '+' : '−'}${num(Math.abs(m.value))}${unit === '%' ? ' points' : unit && unit !== 'x' ? unit : ''}`;
}

export function costText(cost: number[]): string {
  if (!cost.length) return '—';
  if (cost.every((c) => c === cost[0])) return cost.length === 1 ? pts(cost[0]) : `${pts(cost[0])} per rank`;
  return `${cost.join(', ')} points by rank`;
}

export const sum = (xs: number[]): number => xs.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);
export const nodeCost = (n: NodeDef): number => sum(arr(n.cost));

/** Print a value with a stat's unit and digits (the model's formatStat when it works; this when it does not). */
export function fmt(def: StatDef | undefined, v: number): string {
  if (!Number.isFinite(v)) return '—';
  const d = def?.digits ?? 0;
  const u = def?.unit ?? '';
  const s = v.toFixed(d);
  return u === 'x' ? `×${s}` : `${s}${u}`;
}

/** A mechanic's text with {stat.id} replaced by the stat's value: its base, with `mods` applied by the contract's
 *  rule (base + adds) x (1 + pcts / 100) x muls, so a node's card shows the numbers that node alone gives. `base`
 *  is the weapon's own base numbers where it has them (a gun's shields multiplier, for one, is its own, not the
 *  core's 1). A value that is still 0 prints as the stat's name in brackets. */
export function mechText(m: MechanicDef, mods: Mod[] = [], base?: Record<StatId, number>): string {
  return String(m.text ?? '').replace(/\{([^}]+)\}/g, (_, id: string) => {
    const s = STATS.get(id);
    if (!s) return `[${id}?]`;
    const own = mods.filter((x) => x.stat === id);
    let v = (base?.[id] ?? s.base ?? 0) + sum(own.filter((x) => x.op === 'add').map((x) => x.value));
    v *= 1 + sum(own.filter((x) => x.op === 'pct').map((x) => x.value)) / 100;
    for (const x of own) if (x.op === 'mul') v *= x.value;
    return v === 0 && !own.length ? `[${s.label.toLowerCase()}]` : fmt(s, v);
  });
}

/* ---------- totals ---------- */

export interface TreeTotals {
  /** All nodes, every rank, the free root excluded. */
  all: number;
  byPath: { id: string; name: string; points: number; nodes: number; keystone: number }[];
  shared: number;
  keystones: number[];
  /** What one tower can put into this tree at most (only one keystone of an exclusive group). */
  reachable: number;
}

export function totals(t: TreeView): TreeTotals {
  const nodes = t.nodes.filter((n) => !(t.kind === 'p' && n.row === 0 && n.id.endsWith('/root')));
  const isKey = (n: NodeDef): boolean => n.kind === 'keystone' || n.kind === 'hybridKeystone';
  const byPath = t.paths.map((p) => {
    const inPath = nodes.filter((n) => n.path === p.id);
    return {
      id: p.id, name: p.name,
      points: sum(inPath.filter((n) => !isKey(n)).map(nodeCost)),
      nodes: inPath.filter((n) => !isKey(n)).length,
      keystone: sum(inPath.filter(isKey).map(nodeCost)),
    };
  });
  const shared = sum(nodes.filter((n) => !n.path && !isKey(n) && n.kind !== 'gateway').map(nodeCost));
  const keystones = nodes.filter(isKey).map(nodeCost);
  // exclusive groups: keep the most expensive member of each group
  const groups = new Map<string, number>();
  let free = 0;
  for (const n of nodes) {
    if (n.exclusive) groups.set(n.exclusive, Math.max(groups.get(n.exclusive) ?? 0, nodeCost(n)));
    else free += nodeCost(n);
  }
  return { all: sum(nodes.map(nodeCost)), byPath, shared, keystones, reachable: free + sum([...groups.values()]) };
}

export const anchor = (id: string): string => 'n-' + id.replace(/[^a-zA-Z0-9]+/g, '-');

/** Direct damage per second from the base numbers alone (no crits): damage x rate, or damage for a continuous weapon. */
export function baseDps(w: WeaponId): number | null {
  const d = W(w);
  const b = d?.base;
  if (b?.damage == null) return null;
  if (d.directDps?.formula === 'continuous') return b.damage;
  return b.rate != null ? b.damage * b.rate : null;
}
