// The tower RPG's rules engine over any catalogue of weapons and pairings. Pure: no DOM, no storage, no
// randomness; builds are immutable values (every function returns a new build or the same one unchanged).
// src/rpg/model.ts binds it to the real data; tests bind it to their own fixtures.
import {
  CORE_STATS, ELEMENT_IDS, ELEMENT_RULES, PATHS, PIPELINE_STATS, WEAPON_IDS, elementPointsAt,
  type ElementDef, type ElementId, type ElementSheet, type MechanicDef, type Mod, type NodeDef, type NodeId, type NodeState, type Offer, type OfferLine, type PairDef,
  type PairId, type Req, type RpgRules, type Sheet, type StatDef, type StatId, type StatLine, type TowerBuild,
  type TreeId, type WeaponDef, type WeaponId, type RhythmBand,
} from '../contract';
import { BAND_KEYS, bandNote, inBand } from './band';
import { deltaText, formatStat } from './format';

export interface Catalog {
  weapons: Partial<Record<WeaponId, WeaponDef>>;
  pairs: Partial<Record<PairId, PairDef>>;
  rules: RpgRules;
  /** The element trees (optional: a catalogue without them has no element layer). */
  elements?: Partial<Record<ElementId, ElementDef>>;
}

export interface SecondaryOption { weapon: WeaponId; pair: PairDef | null; can: boolean; blockers: string[] }
/** One of the eight elements as the element choice offers it: can it be chosen now, and if not why. */
export interface ElementOption { element: ElementId; def: ElementDef | null; can: boolean; chosen: boolean; blockers: string[] }

/** Direct DPS is not a stat any node modifies; the model derives it. */
export const DPS_STAT: StatDef = { id: 'dps', label: 'Direct DPS' };
const CORE_IDS = new Set(CORE_STATS.map((s) => s.id));
const isCore = (id: StatId) => id === 'dps' || CORE_IDS.has(id);
/** The weapon-side stats of the damage pipeline (armourPen, shieldMult, windUp): every weapon has them at their
 *  default; the sheet shows one only where it differs from its default. */
const PIPE_IDS = new Set(PIPELINE_STATS.map((s) => s.id));

export function createModel(catalog: Catalog) {
  const { weapons, pairs, rules: R } = catalog;
  const elements = catalog.elements ?? {};

  /* ---------- index ---------- */

  const nodeIndex = new Map<NodeId, NodeDef>();
  const treeIndex = new Map<TreeId, NodeDef[]>();
  const statIndex = new Map<StatId, StatDef>();
  const mechIndex = new Map<string, MechanicDef>();
  for (const s of [DPS_STAT, ...CORE_STATS, ...PIPELINE_STATS]) statIndex.set(s.id, s);
  const addTree = (tree: TreeId, nodes: NodeDef[]) => {
    treeIndex.set(tree, nodes);
    for (const n of nodes) if (!nodeIndex.has(n.id)) nodeIndex.set(n.id, n);
  };
  const addDefs = (stats: StatDef[], mechs: MechanicDef[]) => {
    for (const s of stats) if (!statIndex.has(s.id)) statIndex.set(s.id, s);
    for (const m of mechs) if (!mechIndex.has(m.id)) mechIndex.set(m.id, m);
  };
  for (const w of WEAPON_IDS) {
    const def = weapons[w];
    if (!def) continue;
    addTree(`p:${w}`, def.primary);
    addTree(`s:${w}`, def.secondary.nodes);
    addDefs(def.stats, def.mechanics);
    addDefs(def.secondary.stats, def.secondary.mechanics);
  }
  for (const p of Object.values(pairs)) {
    if (!p) continue;
    addTree(`x:${p.id}`, p.nodes);
    addDefs(p.stats, p.mechanics);
  }
  /** Element mechanic ids (they stay out of Sheet.mechanics and go to Sheet.element). */
  const elementMechs = new Set<string>();
  for (const el of ELEMENT_IDS) {
    const def = elements[el];
    if (!def) continue;
    addTree(`e:${el}`, def.nodes);
    addDefs(def.stats, def.mechanics);
    for (const m of def.mechanics) elementMechs.add(m.id);
  }
  const isElementNode = (id: NodeId) => id.startsWith('e:');
  const elementOfNode = (id: NodeId): ElementId => id.slice(2, id.indexOf('/') < 0 ? id.length : id.indexOf('/')) as ElementId;
  const elementRoot = (el: ElementId): NodeId => `e:${el}/root`;

  const weaponDef = (w: WeaponId): WeaponDef => {
    const def = weapons[w];
    if (!def) throw new Error(`rpg model: no weapon '${w}'`);
    return def;
  };
  const pairOf = (b: TowerBuild): PairDef | null => (b.secondary ? pairs[`${b.weapon}+${b.secondary}`] ?? null : null);

  /** The primary tree's root: its node in row 0 (the first node if none is). Owned for free. */
  const rootOf = (w: WeaponId): NodeId | null => {
    const p = weapons[w]?.primary ?? [];
    return (p.find((n) => n.row === 0 && !n.requires?.length) ?? p[0])?.id ?? null;
  };
  const rootRanks = (w: WeaponId): Record<NodeId, number> => {
    const r = rootOf(w);
    return r ? { [r]: 1 } : {};
  };

  /* ---------- trees and nodes ---------- */

  const treeOf = (id: NodeId): TreeId => id.slice(0, id.indexOf('/') < 0 ? id.length : id.indexOf('/')) as TreeId;
  const treeNodes = (tree: TreeId): NodeDef[] => treeIndex.get(tree) ?? [];
  const node = (id: NodeId): NodeDef | undefined => nodeIndex.get(id);
  const links = (tree: TreeId) => treeNodes(tree).flatMap((n) =>
    (n.requires ?? []).flatMap((r) => ('node' in r ? [{ from: r.node, to: n.id }] : [])));
  const treesOf = (b: TowerBuild): TreeId[] => {
    const out: TreeId[] = b.secondary ? [`p:${b.weapon}`, `s:${b.secondary}`, `x:${b.weapon}+${b.secondary}`] : [`p:${b.weapon}`];
    if (b.element) out.push(`e:${b.element}`);
    return out;
  };

  const isGateway = (n: NodeDef) => n.kind === 'gateway';
  /** Points for rank `rank` (1-based). The gateway's price is the rule's, whatever the data says. */
  const rankCost = (n: NodeDef, rank: number): number =>
    isGateway(n) ? R.gateway.cost : n.cost[rank - 1] ?? n.cost[n.cost.length - 1] ?? 0;
  const ownedCost = (b: TowerBuild, id: NodeId, rank: number): number => {
    const n = node(id);
    if (!n || id === rootOf(b.weapon) || n.kind === 'root') return 0;
    let sum = 0;
    for (let r = 1; r <= rank; r++) sum += rankCost(n, r);
    return sum;
  };

  /* ---------- points and levels ---------- */

  const clampLevel = (level: number) => Math.max(1, Math.min(R.levelCap, Math.floor(level)));
  const pointsTotal = (b: TowerBuild) => b.level * R.pointsPerLevel;
  /** Build points spent: every owned node but the element's (those are paid from the element points). */
  const pointsSpent = (b: TowerBuild) => Object.entries(b.ranks).reduce((s, [id, r]) => s + (isElementNode(id) ? 0 : ownedCost(b, id, r)), 0);
  /** Element points: one at every even level from 14 to 40 (ELEMENT_RULES), a pool of their own. */
  const elementPoints = (b: TowerBuild): { total: number; spent: number; free: number } => {
    const total = elementPointsAt(b.level);
    const spent = Object.entries(b.ranks).reduce((s, [id, r]) => s + (isElementNode(id) ? ownedCost(b, id, r) : 0), 0);
    return { total, spent, free: total - spent };
  };
  const pointsFree = (b: TowerBuild) => pointsTotal(b) - pointsSpent(b);
  /** Points spent in a tree, or in one path of it. The free root counts 0; the gateway counts its 2. */
  const pointsIn = (b: TowerBuild, tree: TreeId, path?: string) => Object.entries(b.ranks).reduce((s, [id, r]) => {
    if (treeOf(id) !== tree) return s;
    if (path !== undefined && node(id)?.path !== path) return s;
    return s + ownedCost(b, id, r);
  }, 0);

  const newBuild = (weapon: WeaponId, level = 1): TowerBuild =>
    ({ weapon, level: clampLevel(level), xp: 0, ranks: rootRanks(weapon), secondary: null });

  /** The lowest level the node may be owned at: its own `level` requirements, and the rules' gates by kind. */
  const minLevel = (n: NodeDef): number => {
    let lv = isElementNode(n.id) ? ELEMENT_RULES.level : 1;
    for (const r of n.requires ?? []) if ('level' in r && !isGateway(n)) lv = Math.max(lv, r.level);
    if (n.kind === 'keystone') lv = Math.max(lv, R.keystoneLevel);
    if (n.kind === 'hybridKeystone') lv = Math.max(lv, R.hybridKeystoneLevel);
    if (isGateway(n)) lv = Math.max(lv, R.gateway.level);
    return lv;
  };

  /** Clamped to 1..levelCap. Refused (the same build back) when the owned nodes cost more points than the new
   *  level gives, or when an owned node needs a higher level. Experience toward the next level restarts at 0. */
  const setLevel = (b: TowerBuild, level: number): TowerBuild => {
    const lv = clampLevel(level);
    if (lv === b.level) return b;
    if (pointsSpent(b) > lv * R.pointsPerLevel) return b;
    if (b.element && (lv < ELEMENT_RULES.level || elementPoints(b).spent > elementPointsAt(lv))) return b;
    for (const [id, r] of Object.entries(b.ranks)) {
      const n = node(id);
      if (r > 0 && n && minLevel(n) > lv) return b;
    }
    return { ...b, level: lv, xp: 0 };
  };

  /** `xp` in a build is the experience gathered toward the next level. At the cap it stays 0. */
  const addXp = (b: TowerBuild, xp: number): TowerBuild => {
    if (!(xp > 0)) return b;
    let level = b.level;
    let rest = b.xp + xp;
    while (level < R.levelCap && rest >= R.xpToNext(level)) rest -= R.xpToNext(level++);
    if (level >= R.levelCap) rest = 0;
    return { ...b, level, xp: rest };
  };

  /* ---------- names for sentences ---------- */

  const weaponName = (w: string) => weapons[w as WeaponId]?.name ?? w;
  const treeName = (tree: TreeId, path?: string): string => {
    const [kind, rest] = tree.split(':') as [string, string];
    if (path !== undefined) {
      if (kind === 'p') return PATHS[rest as WeaponId]?.find((p) => p.id === path)?.name ?? path;
      if (kind === 's') return weapons[rest as WeaponId]?.secondary.paths.find((p) => p.id === path)?.name ?? path;
      return path;
    }
    if (kind === 'e') return `the ${elements[rest as ElementId]?.name ?? rest} tree`;
    if (kind === 'p') return `the ${weaponName(rest)} tree`;
    if (kind === 's') return `${weaponName(rest)} mastery`;
    return pairs[rest as PairId]?.name ?? `${rest.split('+').map(weaponName).join(' + ')}`;
  };
  const nodeName = (id: NodeId) => node(id)?.name ?? id;
  const pts = (n: number) => `${n} point${n === 1 ? '' : 's'}`;

  /* ---------- buying ---------- */

  interface Check { state: NodeState; blockers: string[]; cost: number; rank: number; max: number }

  /** The node's state and everything in the way of its next rank (blockers as plain sentences). */
  const check = (b: TowerBuild, id: NodeId): Check => {
    const n = node(id);
    if (!n) return { state: 'locked', blockers: ['This node does not exist.'], cost: 0, rank: 0, max: 0 };
    const rank = b.ranks[id] ?? 0;
    const max = n.ranks.length;
    if (rank >= max) return { state: 'maxed', blockers: [], cost: 0, rank, max };
    const cost = rankCost(n, rank + 1);
    const tree = treeOf(id);
    const [kind, rest] = tree.split(':') as [string, string];
    const blockers: string[] = [];
    let excluded = false;

    // The tree must be open to this tower.
    if (kind === 'p' && rest !== b.weapon) blockers.push(`Belongs to ${treeName(tree)}, not this tower's.`);
    if (kind === 's' && isGateway(n)) {
      if (rest === b.weapon) blockers.push(`A tower cannot take its own weapon as its secondary mastery.`);
      else if (b.secondary && b.secondary !== rest) {
        excluded = true;
        blockers.push(`You already chose ${weaponName(b.secondary)} as the secondary mastery.`);
      }
    } else if (kind === 's' && b.secondary !== rest) {
      blockers.push(b.secondary
        ? `Needs ${weaponName(rest)} as the secondary mastery (this tower has ${weaponName(b.secondary)}).`
        : `Needs ${weaponName(rest)} as the secondary mastery.`);
    } else if (kind === 'e') {
      const elName = elements[rest as ElementId]?.name ?? rest;
      if (b.element !== rest) blockers.push(b.element
        ? `Needs ${elName} as the element (this tower has ${elements[b.element]?.name ?? b.element}).`
        : `Needs ${elName} as the element.`);
    } else if (kind === 'x') {
      const [pw, sw] = rest.split('+');
      if (pw !== b.weapon) blockers.push(`Belongs to the ${weaponName(pw)} pairings, not this tower's.`);
      else if (b.secondary !== sw) blockers.push(b.secondary
        ? `Needs ${weaponName(sw)} as the secondary mastery (this tower has ${weaponName(b.secondary)}).`
        : `Needs ${weaponName(sw)} as the secondary mastery.`);
    }

    // Exclusive group.
    if (n.exclusive) {
      const other = Object.keys(b.ranks).find((o) => o !== id && (b.ranks[o] ?? 0) > 0 && node(o)?.exclusive === n.exclusive);
      if (other) { excluded = true; blockers.push(`You already chose ${nodeName(other)}.`); }
    }

    // Requirements (only for the first rank: a node once owned keeps its place).
    let locked = blockers.length > 0;
    if (rank === 0) {
      for (const r of n.requires ?? []) {
        const miss = missing(b, r, n);
        if (miss) { locked = true; blockers.push(miss); }
      }
      const lv = minLevel(n);
      if (b.level < lv && !blockers.some((x) => x.startsWith('Needs tower level'))) {
        locked = true;
        blockers.push(`Needs tower level ${lv} (it is ${b.level}).`);
      }
    }

    const free = kind === 'e' ? elementPoints(b).free : pointsFree(b);
    const short = cost > free;
    if (short) blockers.push(kind === 'e' ? `Costs ${cost} element point${cost === 1 ? '' : 's'} (you have ${free}).` : `Costs ${pts(cost)} (you have ${free}).`);
    const state: NodeState = rank > 0 ? 'owned' : excluded ? 'excluded' : locked ? 'locked' : short ? 'unaffordable' : 'available';
    return { state, blockers, cost, rank, max };
  };

  /** One unmet requirement as a sentence, or null when it holds. */
  const missing = (b: TowerBuild, r: Req, n: NodeDef): string | null => {
    if ('node' in r) {
      const want = r.rank ?? 1;
      const have = b.ranks[r.node] ?? 0;
      if (have >= want) return null;
      if (want === 1) return `Needs ${nodeName(r.node)}.`;
      return `Needs ${nodeName(r.node)} at rank ${want} (it is ${have}).`;
    }
    if ('tree' in r) {
      const have = pointsIn(b, r.tree, r.path);
      if (have >= r.points) return null;
      return `Needs ${pts(r.points)} in ${treeName(r.tree, r.path)} (you have ${have}).`;
    }
    const lv = isGateway(n) ? minLevel(n) : Math.max(r.level, minLevel(n));
    return b.level >= lv ? null : `Needs tower level ${lv} (it is ${b.level}).`;
  };

  /** Whether the next rank can be bought now (gateways: whether pickSecondary would succeed). */
  const canBuyNext = (c: Check) => (c.state === 'available' || c.state === 'owned') && c.blockers.length === 0;

  const nodeState = (b: TowerBuild, id: NodeId): NodeState => {
    const c = check(b, id);
    if (c.state === 'owned' && c.rank >= c.max) return 'maxed';
    return c.state;
  };

  /** Buys the next rank, or null when that is not allowed. Never buys a gateway: use pickSecondary. */
  const buy = (b: TowerBuild, id: NodeId): TowerBuild | null => {
    const n = node(id);
    if (!n || isGateway(n) || n.kind === 'root') return null;
    const c = check(b, id);
    if (!canBuyNext(c)) return null;
    return { ...b, ranks: { ...b.ranks, [id]: c.rank + 1 } };
  };

  /* ---------- secondary mastery ---------- */

  const gatewayId = (s: WeaponId): NodeId => weapons[s]?.secondary.nodes.find(isGateway)?.id ?? `s:${s}/gateway`;

  const pickBlockers = (b: TowerBuild, s: WeaponId): string[] => {
    if (!weapons[s]) return [`${weaponName(s)} is not available.`];
    if (s === b.weapon) return [`A tower cannot take its own weapon as its secondary mastery.`];
    if (b.secondary === s) return [`${weaponName(s)} is already this tower's secondary mastery.`];
    const gid = gatewayId(s);
    if (node(gid)) return check(b, gid).blockers;
    // No gateway node in the data: apply the rules alone.
    const out: string[] = [];
    if (b.secondary) out.push(`You already chose ${weaponName(b.secondary)} as the secondary mastery.`);
    if (b.level < R.gateway.level) out.push(`Needs tower level ${R.gateway.level} (it is ${b.level}).`);
    const free = pointsFree(b);
    if (free < R.gateway.cost) out.push(`Costs ${pts(R.gateway.cost)} (you have ${free}).`);
    return out;
  };

  const secondaryOptions = (b: TowerBuild): SecondaryOption[] => WEAPON_IDS.filter((w) => w !== b.weapon).map((w) => {
    const blockers = pickBlockers(b, w);
    return { weapon: w, pair: pairs[`${b.weapon}+${w}`] ?? null, can: blockers.length === 0, blockers };
  });

  const withSecondary = (b: TowerBuild, s: WeaponId): TowerBuild =>
    ({ ...b, secondary: s, ranks: { ...b.ranks, [gatewayId(s)]: 1 } });

  /** Buys the gateway of s:<s> and makes <s> the secondary mastery; null when not allowed. */
  const pickSecondary = (b: TowerBuild, s: WeaponId): TowerBuild | null =>
    pickBlockers(b, s).length === 0 ? withSecondary(b, s) : null;

  /** Keeps weapon, level and experience; every point comes back; the root stays. The element goes too (a tower
   *  started over has no form, and an element needs one). */
  const reset = (b: TowerBuild): TowerBuild => {
    const { element: _gone, ...rest } = b;
    return { ...rest, ranks: rootRanks(b.weapon), secondary: null };
  };

  /* ---------- the element (ELEMENTS_BUILD.md, decisions 1 to 3) ---------- */

  /** The form a build owns (one of PATHS' keystones), or null. */
  const formOf = (b: TowerBuild): NodeId | null => {
    for (const p of PATHS[b.weapon] ?? []) { const id = `p:${b.weapon}/${p.keystone}`; if ((b.ranks[id] ?? 0) > 0) return id; }
    return null;
  };
  /** Everything in the way of choosing `el` now, as sentences (empty = it can be chosen). */
  /** The owner's rule (2026-12-12): an element is CHANGED or REMOVED (or its tree emptied) between waves only; the
   *  first element and element points may be taken at any time. The model does not know waves: the game passes
   *  `waveRunning`. Returns the reason to show, or null. */
  const elementChangeBlocked = (b: TowerBuild, waveRunning = false): string | null => (waveRunning && b.element ? 'Change between waves.' : null);
  const elementBlockers = (b: TowerBuild, el: ElementId, waveRunning = false): string[] => {
    const def = elements[el];
    if (!def) return [`There is no element '${el}'.`];
    if (def.stub) return [`${def.name} is not available yet.`];
    if (b.element === el) return [`${def.name} is already this tower's element.`];
    const out: string[] = [];
    const busy = elementChangeBlocked(b, waveRunning);
    if (busy) out.push(busy);
    if (!formOf(b)) out.push('Needs a form first.');
    if (b.level < ELEMENT_RULES.level) out.push(`Needs tower level ${ELEMENT_RULES.level} (it is ${b.level}).`);
    return out;
  };
  const elementOptions = (b: TowerBuild, o?: { waveRunning?: boolean }): ElementOption[] => ELEMENT_IDS.map((el) => {
    const blockers = elementBlockers(b, el, o?.waveRunning);
    return { element: el, def: elements[el] ?? null, can: blockers.length === 0, chosen: b.element === el, blockers };
  });
  const withoutElementRanks = (ranks: Record<NodeId, number>): Record<NodeId, number> => {
    const out: Record<NodeId, number> = {};
    for (const [id, r] of Object.entries(ranks)) if (!isElementNode(id)) out[id] = r;
    return out;
  };
  const elementAfterPick = (b: TowerBuild, el: ElementId): TowerBuild =>
    ({ ...b, element: el, ranks: { ...withoutElementRanks(b.ranks), [elementRoot(el)]: 1 } });
  /** Chooses (or changes) the tower's element: free; the old element's points come back; its root (the base effect)
   *  is owned at once. null when not allowed (elementOptions says why). */
  const pickElement = (b: TowerBuild, el: ElementId, o?: { waveRunning?: boolean }): TowerBuild | null => (elementBlockers(b, el, o?.waveRunning).length ? null : elementAfterPick(b, el));
  /** Removes the element (free): its points come back. A build without one is returned as it is. */
  const clearElement = (b: TowerBuild): TowerBuild => {
    if (!b.element && !Object.keys(b.ranks).some(isElementNode)) return b;
    const { element: _gone, ...rest } = b;
    return { ...rest, ranks: withoutElementRanks(b.ranks) };
  };
  /** Keeps the element and empties its tree: every element point comes back, the root stays. */
  const resetElement = (b: TowerBuild): TowerBuild => (b.element ? elementAfterPick(b, b.element) : b);

  /* ---------- stats ---------- */

  const statDef = (id: StatId, b?: TowerBuild): StatDef | undefined => {
    if (b) {
      for (const s of statOrder(b)) if (s.id === id) return s;
    }
    return statIndex.get(id);
  };

  /** Stats this build shows, in order: dps, core, the weapon's, the secondary's, the pairing's. */
  const statOrder = (b: TowerBuild): StatDef[] => {
    const w = weaponDef(b.weapon);
    const out: StatDef[] = [DPS_STAT, ...CORE_STATS, ...PIPELINE_STATS, ...w.stats];
    if (b.secondary) out.push(...(weapons[b.secondary]?.secondary.stats ?? []), ...(pairOf(b)?.stats ?? []));
    return out;
  };

  const ownedMods = (b: TowerBuild): Mod[] => {
    const mods: Mod[] = [];
    const steps = b.level - 1;
    if (steps > 0) for (const m of R.perLevel) mods.push({ ...m, value: m.op === 'mul' ? Math.pow(m.value, steps) : m.value * steps });
    for (const [id, r] of Object.entries(b.ranks)) {
      const n = node(id);
      if (!n || r <= 0) continue;
      mods.push(...(n.ranks[Math.min(r, n.ranks.length) - 1]?.mods ?? []));
    }
    const pair = pairOf(b);
    if (pair) mods.push(...(pair.gateway.mods ?? []));
    return mods;
  };

  /** Mechanics an owned node revokes (NodeDef.revokes). They win over grants, whatever the order of purchase. */
  const revokedMechanics = (b: TowerBuild): Set<string> => {
    const off = new Set<string>();
    for (const [id, r] of Object.entries(b.ranks)) if (r > 0) for (const g of node(id)?.revokes ?? []) off.add(g);
    return off;
  };

  /** Mechanics switched on: granted by owned nodes or the pairing's gateway, and not revoked. */
  const ownedMechanics = (b: TowerBuild): Set<string> => {
    const on = new Set<string>();
    for (const [id, r] of Object.entries(b.ranks)) if (r > 0) for (const g of node(id)?.grants ?? []) on.add(g);
    for (const g of pairOf(b)?.gateway.grants ?? []) on.add(g);
    for (const g of revokedMechanics(b)) on.delete(g);
    return on;
  };

  /** Non-core stats that belong only to revoked mechanics: they leave the sheet's lines and the offers. */
  const revokedStats = (b: TowerBuild): Set<StatId> => {
    const on = ownedMechanics(b);
    const keep = new Set<StatId>();
    for (const id of on) for (const s of mechIndex.get(id)?.stats ?? []) keep.add(s);
    const out = new Set<StatId>();
    for (const id of revokedMechanics(b)) for (const s of mechIndex.get(id)?.stats ?? []) if (!keep.has(s) && !isCore(s)) out.add(s);
    return out;
  };

  /** StatDef.integer rounds down (a hair of float error forgiven), then StatDef.min / max clamp. */
  const limit = (def: StatDef | undefined, v: number): number => {
    if (!def) return v;
    if (def.integer) v = Math.floor(v + 1e-9);
    if (def.min !== undefined) v = Math.max(def.min, v);
    if (def.max !== undefined) v = Math.min(def.max, v);
    return v;
  };

  /** Raw values: (base + sum add) x (1 + sum pct / 100) x product mul, then limit(). */
  const computeStats = (b: TowerBuild): Record<StatId, number> => {
    const w = weaponDef(b.weapon);
    const acc = new Map<StatId, { add: number; pct: number; mul: number }>();
    const slot = (id: StatId) => {
      let s = acc.get(id);
      if (!s) acc.set(id, (s = { add: 0, pct: 0, mul: 1 }));
      return s;
    };
    for (const s of statOrder(b)) if (s.id !== 'dps') slot(s.id);
    for (const id of Object.keys(w.base)) slot(id);
    const eDef = b.element ? elements[b.element] : undefined;
    if (eDef) for (const s of eDef.stats) slot(s.id);
    for (const m of ownedMods(b)) {
      const s = slot(m.stat);
      if (m.op === 'add') s.add += m.value;
      else if (m.op === 'pct') s.pct += m.value;
      else s.mul *= m.value;
    }
    const out: Record<StatId, number> = {};
    for (const [id, s] of acc) {
      const def = statDef(id, b);
      const base = w.base[id] ?? def?.base ?? 0;
      out[id] = limit(def, (base + s.add) * (1 + s.pct / 100) * s.mul);
    }
    // The rhythm band (./band.ts): the bought fire rate is clamped to the gun's (or its form's) band and the damage
    // per shot carries the rest. The band and the bought rate stay on the sheet for the fight and the screens.
    const band = bandOf(b);
    if (band) {
      const bought = out.rate ?? 0;
      const c = inBand(bought, band);
      out.rate = c.rate;
      out.damage = (out.damage ?? 0) * c.damage;
      out[BAND_KEYS.min] = band.min;
      out[BAND_KEYS.max] = band.max;
      out[BAND_KEYS.bought] = bought;
    }
    out.dps = directDps(w, out, b);
    return out;
  };

  /** The rhythm band of a build: its owned form's own band, else its gun's, else none (src/rpg/model/band.ts). */
  const bandOf = (b: TowerBuild): RhythmBand | null => {
    const w = weaponDef(b.weapon);
    for (const p of PATHS[b.weapon] ?? []) {
      const id = `p:${b.weapon}/${p.keystone}`;
      if ((b.ranks[id] ?? 0) > 0) { const f = node(id)?.band; if (f) return f; }
    }
    return w.band ?? null;
  };

  /** Direct DPS from core stats only (conditional stats never enter it), with crit as its expected value:
   *  x (1 + crit/100 x (critMult - 1)), crit chance clamped to 0..100%.
   *  'shots' (default): damage per shot x fire rate.
   *  'continuous' (a beam): `damage` is read as damage PER SECOND of contact; `rate` is only how often that damage
   *  is applied (ticks per second), so it does not change DPS: dps = damage x expected crit per tick.
   *  Either way multiplied by the stats in `directDps.times` (what one attack lands on its target beyond `damage`). */
  const directDps = (w: WeaponDef, s: Record<StatId, number>, b: TowerBuild): number => {
    const crit = Math.max(0, Math.min(100, s.crit ?? 0)) / 100;
    const critFactor = 1 + crit * ((s.critMult ?? 1) - 1);
    let perHit = (s.damage ?? 0) * critFactor;
    // the weapon's own multipliers on its target (WeaponDef.directDps.times): a share in % or a plain factor
    for (const id of w.directDps?.times ?? []) {
      const v = s[id] ?? 0;
      if (v > 0) perHit *= statDef(id, b)?.unit === '%' ? v / 100 : v;
    }
    return (w.directDps?.formula ?? 'shots') === 'continuous' ? perHit : perHit * (s.rate ?? 0);
  };

  const line = (def: StatDef, value: number): StatLine =>
    ({ id: def.id, label: def.label, value, text: formatStat(def, value), conditional: !!def.conditional });

  const mechanicText = (def: MechanicDef, b: TowerBuild, stats: Record<StatId, number>) =>
    def.text.replace(/\{([^{}]+)\}/g, (all, id: string, at: number, text: string) => {
      const sd = statDef(id, b);
      if (!sd) return all;
      const value = stats[id] ?? limit(sd, sd.base ?? 0);
      // "{arc.share}%" with a stat whose unit is '%': the text already writes the unit, so print the number only.
      const rest = text.slice(at + all.length).trimStart();
      const unit = (sd.unit ?? '').trim();
      const dup = !!unit && rest.startsWith(unit) && !(/^[a-z]/i.test(unit) && /^[a-z]/i.test(rest.charAt(unit.length)));
      return formatStat(dup ? { ...sd, unit: '' } : sd, value);
    });

  const sheet = (b: TowerBuild): Sheet => {
    const w = weaponDef(b.weapon);
    const pair = pairOf(b);
    const stats = computeStats(b);
    const on = ownedMechanics(b);
    const sec = b.secondary ? weapons[b.secondary]?.secondary : undefined;
    const mechDefs = [...w.mechanics, ...(sec?.mechanics ?? []), ...(pair?.mechanics ?? [])];
    for (const id of on) if (!elementMechs.has(id) && !mechDefs.some((m) => m.id === id) && mechIndex.has(id)) mechDefs.push(mechIndex.get(id)!);
    const active = mechDefs.filter((m) => on.has(m.id));
    // A non-core stat that is a parameter of a mechanic that is off means nothing yet: leave it out.
    const params = new Set(mechDefs.flatMap((m) => m.stats));
    const activeParams = new Set(active.flatMap((m) => m.stats));
    const gone = revokedStats(b);
    const lines = statOrder(b)
      .filter((s) => PIPE_IDS.has(s.id) ? (stats[s.id] ?? s.base ?? 0) !== (s.base ?? 0)
        : isCore(s.id) || (!s.conditional && !gone.has(s.id) && (!params.has(s.id) || activeParams.has(s.id))))
      .map((s) => {
        const l = line(s, stats[s.id] ?? 0);
        const note = s.id === 'rate' ? bandNote(stats) : '';
        return note ? { ...l, text: `${l.text} (${note})` } : l;
      });
    const specPath = PATHS[b.weapon].find((p) => (b.ranks[`p:${b.weapon}/${p.keystone}`] ?? 0) > 0);
    const synergyId = Object.keys(b.ranks).find((id) => (b.ranks[id] ?? 0) > 0 && node(id)?.kind === 'hybridKeystone');
    const has: Record<string, boolean> = {};
    for (const id of on) has[id] = true;
    const total = pointsTotal(b);
    const spent = pointsSpent(b);
    return {
      build: b,
      weapon: w,
      spec: specPath ? { id: specPath.id, name: specPath.name, keystoneName: specPath.keystoneName } : null,
      pair,
      synergy: synergyId ? node(synergyId) ?? null : null,
      pointsTotal: total,
      pointsSpent: spent,
      pointsFree: total - spent,
      lines,
      mechanics: active.map((def) => ({
        def,
        text: mechanicText(def, b, stats),
        lines: def.stats.map((id) => {
          const sd = statDef(id, b) ?? { id, label: id };
          return line(sd, stats[id] ?? limit(sd, sd.base ?? 0));
        }),
      })),
      stats,
      has,
      element: elementSheet(b, stats, on),
    };
  };

  /** The element part of the sheet: points, the meter's numbers, the unlocked mechanics, the branches. */
  const elementSheet = (b: TowerBuild, stats: Record<StatId, number>, on: Set<string>): ElementSheet | null => {
    const def = b.element ? elements[b.element] : undefined;
    if (!def) return null;
    const pts = elementPoints(b);
    const active = def.mechanics.filter((m) => on.has(m.id));
    const activeParams = new Set(active.flatMap((m) => m.stats));
    const params = new Set(def.mechanics.flatMap((m) => m.stats));
    const status = new Set([def.status.buildup, def.status.max, def.status.seconds]);
    const value = (sd: StatDef) => stats[sd.id] ?? limit(sd, sd.base ?? 0);
    return {
      def,
      pointsTotal: pts.total, pointsSpent: pts.spent, pointsFree: pts.free,
      meter: def.meter,
      lines: def.stats.filter((sd) => status.has(sd.id) || !params.has(sd.id) || activeParams.has(sd.id)).map((sd) => line(sd, value(sd))),
      mechanics: active.map((m) => ({
        def: m,
        text: mechanicText(m, b, stats),
        lines: m.stats.map((id) => { const sd = statDef(id, b) ?? { id, label: id }; return line(sd, stats[id] ?? limit(sd, sd.base ?? 0)); }),
      })),
      branches: def.branches.map((br) => {
        let points = 0, keystone = false;
        for (const n of def.nodes) if (n.branch === br.id && (b.ranks[n.id] ?? 0) > 0) { points += ownedCost(b, n.id, b.ranks[n.id]); if (n.kind === 'keystone') keystone = true; }
        return { id: br.id, name: br.name, points, keystone };
      }),
    };
  };

  /* ---------- the offer: one node's details with before and after ---------- */

  /** `o.waveRunning` (element roots only): a change of element is refused while a wave runs. */
  const offer = (b: TowerBuild, id: NodeId, o?: { waveRunning?: boolean }): Offer => {
    const n = node(id);
    if (!n) throw new Error(`rpg model: no node '${id}'`);
    if (isElementNode(id)) return elementOffer(b, n, o?.waveRunning ?? false);
    const c = check(b, id);
    const gateway = isGateway(n);
    const sWeapon = treeOf(id).slice(2) as WeaponId;
    const state = c.state === 'owned' && c.rank >= c.max ? 'maxed' : c.state;
    const maxed = state === 'maxed';
    // Gateways go through pickSecondary: its blockers, and its result as "after".
    const blockers = gateway && !maxed ? pickBlockers(b, sWeapon) : c.blockers;
    const can = gateway ? !maxed && blockers.length === 0 : canBuyNext(c);
    const after: TowerBuild = maxed ? b
      : gateway ? (b.secondary === null && sWeapon !== b.weapon ? withSecondary(b, sWeapon) : b)
      : { ...b, ranks: { ...b.ranks, [id]: c.rank + 1 } };
    const before = sheet(b);
    const post = after === b ? before : sheet(after);
    const pair = gateway ? pairs[`${b.weapon}+${sWeapon}`] ?? null : null;

    const order: StatDef[] = [...statOrder(after)];
    for (const sid of Object.keys(post.stats)) if (!order.some((s) => s.id === sid)) order.push(statDef(sid, after) ?? { id: sid, label: sid });
    const lines: OfferLine[] = [];
    const gone = revokedStats(after);
    for (const def of order) {
      const core = isCore(def.id);
      if (!core && gone.has(def.id)) continue;
      const v0 = before.stats[def.id] ?? limit(def, def.base ?? 0);
      const v1 = post.stats[def.id] ?? limit(def, def.base ?? 0);
      const delta = deltaText(def, v0, v1, core);
      if (!core && delta === '') continue;
      const better = def.lowerIsBetter ? v1 < v0 : v1 > v0;
      lines.push({
        id: def.id, label: def.label,
        before: formatStat(def, v0), after: formatStat(def, v1), delta,
        dir: delta === '' ? 'same' : better ? 'up' : 'down',
        conditional: !!def.conditional,
      });
    }

    const nextRank = maxed ? c.rank : c.rank + 1;
    const rankText = n.ranks[Math.max(0, nextRank - 1)]?.text ?? '';
    const gainIds = c.rank === 0 ? [...(n.grants ?? []), ...(gateway ? pair?.gateway.grants ?? [] : [])] : [];
    const free = before.pointsFree;
    const cost = maxed ? 0 : c.cost;
    return {
      node: n,
      state,
      rankNow: c.rank,
      rankMax: c.max,
      cost,
      can,
      blockers,
      text: gateway && pair ? pair.gateway.text : rankText,
      ranks: n.ranks.map((r, i) => ({ rank: i + 1, text: r.text, cost: rankCost(n, i + 1), owned: i < c.rank })),
      lines,
      gains: [...new Set(gainIds)].filter((g) => post.has[g]).flatMap((g) => (mechIndex.has(g) ? [mechIndex.get(g)!] : [])),
      loses: before.mechanics.filter((m) => !post.has[m.def.id]).map((m) => m.def),
      tradeoff: n.tradeoff ?? '',
      pointsFree: free,
      pointsAfter: free - cost,
    };
  };

  /** The offer of an element node: the root is the element's choice (its blockers and its result are
   *  pickElement's); every other node is bought with element points. Lines: the element's numbers that change;
   *  changes: what each mechanic it switches on does, before and after. */
  const elementOffer = (b: TowerBuild, n: NodeDef, waveRunning: boolean): Offer => {
    const el = elementOfNode(n.id);
    const def = elements[el];
    const isRoot = n.kind === 'root';
    const c = check(b, n.id);
    const maxed = c.state === 'owned' && c.rank >= c.max;
    const state: NodeState = isRoot ? (b.element === el ? 'maxed' : elementBlockers(b, el, waveRunning).length ? 'locked' : 'available') : maxed ? 'maxed' : c.state;
    const blockers = isRoot ? (b.element === el ? [] : elementBlockers(b, el, waveRunning)) : c.blockers;
    const can = isRoot ? b.element !== el && blockers.length === 0 : canBuyNext(c);
    const after: TowerBuild = isRoot ? (b.element === el ? b : elementAfterPick(b, el))
      : maxed ? b : { ...b, ranks: { ...b.ranks, [n.id]: c.rank + 1 } };
    const before = sheet(b);
    const post = after === b ? before : sheet(after);
    const lines: OfferLine[] = [];
    const shown = isRoot ? new Set(post.element?.lines.map((l) => l.id) ?? []) : null;
    for (const sd of def?.stats ?? []) {
      if (shown && !shown.has(sd.id)) continue;
      const v0 = before.element?.def.id === el ? before.stats[sd.id] ?? limit(sd, sd.base ?? 0) : limit(sd, sd.base ?? 0);
      const v1 = post.stats[sd.id] ?? limit(sd, sd.base ?? 0);
      const delta = deltaText(sd, v0, v1, false);
      if (delta === '' && !(isRoot && b.element !== el)) continue;
      const better = sd.lowerIsBetter ? v1 < v0 : v1 > v0;
      lines.push({ id: sd.id, label: sd.label, before: formatStat(sd, v0), after: formatStat(sd, v1), delta, dir: delta === '' ? 'same' : better ? 'up' : 'down', conditional: true });
    }
    const rank = isRoot ? 1 : maxed ? c.rank : c.rank + 1;
    const gainIds = (isRoot ? b.element !== el : c.rank === 0) ? n.grants ?? [] : [];
    const gains = gainIds.filter((g) => post.has[g]).flatMap((g) => (mechIndex.has(g) ? [mechIndex.get(g)!] : []));
    const changes = gains.map((m) => {
      const prev = m.upgrades ? mechIndex.get(m.upgrades) : undefined;
      return { id: m.id, name: m.name, before: prev && before.has[prev.id] ? mechanicText(prev, b, before.stats) : '', after: mechanicText(m, after, post.stats) };
    });
    const pool = elementPoints(b);
    const cost = isRoot || maxed ? 0 : c.cost;
    return {
      node: n, state, rankNow: isRoot ? (b.element === el ? 1 : 0) : c.rank, rankMax: n.ranks.length, cost, can, blockers,
      text: n.ranks[Math.max(0, rank - 1)]?.text ?? '',
      ranks: n.ranks.map((r, i) => ({ rank: i + 1, text: r.text, cost: isRoot ? 0 : rankCost(n, i + 1), owned: isRoot ? b.element === el : i < c.rank })),
      lines, gains,
      loses: isRoot && b.element && b.element !== el ? before.element?.mechanics.map((m) => m.def) ?? [] : [],
      tradeoff: n.tradeoff ?? '',
      pointsFree: pool.free, pointsAfter: isRoot ? elementPointsAt(b.level) : pool.free - cost,
      pool: 'element', changes,
    };
  };

  return {
    newBuild, setLevel, addXp, treesOf, treeNodes, node, treeOf, links, pointsIn, nodeState, offer, buy,
    secondaryOptions, pickSecondary, reset, sheet, formatStat, statDef,
    // the element layer
    elementOptions, pickElement, clearElement, resetElement, elementPoints, elementChangeBlocked, formOf,
    // extras for screens and tests
    pointsFree, pointsSpent, rootOf, minLevel, rankCost,
  };
}

export type Model = ReturnType<typeof createModel>;
