// The tower RPG's rules engine over any catalogue of weapons and pairings. Pure: no DOM, no storage, no
// randomness; builds are immutable values (every function returns a new build or the same one unchanged).
// src/rpg/model.ts binds it to the real data; tests bind it to their own fixtures.
import {
  CORE_STATS, PATHS, WEAPON_IDS,
  type MechanicDef, type Mod, type NodeDef, type NodeId, type NodeState, type Offer, type OfferLine, type PairDef,
  type PairId, type Req, type RpgRules, type Sheet, type StatDef, type StatId, type StatLine, type TowerBuild,
  type TreeId, type WeaponDef, type WeaponId,
} from '../contract';
import { deltaText, formatStat } from './format';

export interface Catalog {
  weapons: Partial<Record<WeaponId, WeaponDef>>;
  pairs: Partial<Record<PairId, PairDef>>;
  rules: RpgRules;
}

export interface SecondaryOption { weapon: WeaponId; pair: PairDef | null; can: boolean; blockers: string[] }

/** Direct DPS is not a stat any node modifies; the model derives it. */
export const DPS_STAT: StatDef = { id: 'dps', label: 'Direct DPS' };
const CORE_IDS = new Set(CORE_STATS.map((s) => s.id));
const isCore = (id: StatId) => id === 'dps' || CORE_IDS.has(id);

export function createModel(catalog: Catalog) {
  const { weapons, pairs, rules: R } = catalog;

  /* ---------- index ---------- */

  const nodeIndex = new Map<NodeId, NodeDef>();
  const treeIndex = new Map<TreeId, NodeDef[]>();
  const statIndex = new Map<StatId, StatDef>();
  const mechIndex = new Map<string, MechanicDef>();
  for (const s of [DPS_STAT, ...CORE_STATS]) statIndex.set(s.id, s);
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
  const treesOf = (b: TowerBuild): TreeId[] =>
    b.secondary ? [`p:${b.weapon}`, `s:${b.secondary}`, `x:${b.weapon}+${b.secondary}`] : [`p:${b.weapon}`];

  const isGateway = (n: NodeDef) => n.kind === 'gateway';
  /** Points for rank `rank` (1-based). The gateway's price is the rule's, whatever the data says. */
  const rankCost = (n: NodeDef, rank: number): number =>
    isGateway(n) ? R.gateway.cost : n.cost[rank - 1] ?? n.cost[n.cost.length - 1] ?? 0;
  const ownedCost = (b: TowerBuild, id: NodeId, rank: number): number => {
    const n = node(id);
    if (!n || id === rootOf(b.weapon)) return 0;
    let sum = 0;
    for (let r = 1; r <= rank; r++) sum += rankCost(n, r);
    return sum;
  };

  /* ---------- points and levels ---------- */

  const clampLevel = (level: number) => Math.max(1, Math.min(R.levelCap, Math.floor(level)));
  const pointsTotal = (b: TowerBuild) => b.level * R.pointsPerLevel;
  const pointsSpent = (b: TowerBuild) => Object.entries(b.ranks).reduce((s, [id, r]) => s + ownedCost(b, id, r), 0);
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
    let lv = 1;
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

    const free = pointsFree(b);
    const short = cost > free;
    if (short) blockers.push(`Costs ${pts(cost)} (you have ${free}).`);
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
    if (!n || isGateway(n)) return null;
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

  /** Keeps weapon, level and experience; every point comes back; the root stays. */
  const reset = (b: TowerBuild): TowerBuild => ({ ...b, ranks: rootRanks(b.weapon), secondary: null });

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
    const out: StatDef[] = [DPS_STAT, ...CORE_STATS, ...w.stats];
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
    out.dps = directDps(w, out, b);
    return out;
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
    for (const id of on) if (!mechDefs.some((m) => m.id === id) && mechIndex.has(id)) mechDefs.push(mechIndex.get(id)!);
    const active = mechDefs.filter((m) => on.has(m.id));
    // A non-core stat that is a parameter of a mechanic that is off means nothing yet: leave it out.
    const params = new Set(mechDefs.flatMap((m) => m.stats));
    const activeParams = new Set(active.flatMap((m) => m.stats));
    const gone = revokedStats(b);
    const lines = statOrder(b)
      .filter((s) => isCore(s.id) || (!s.conditional && !gone.has(s.id) && (!params.has(s.id) || activeParams.has(s.id))))
      .map((s) => line(s, stats[s.id] ?? 0));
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
    };
  };

  /* ---------- the offer: one node's details with before and after ---------- */

  const offer = (b: TowerBuild, id: NodeId): Offer => {
    const n = node(id);
    if (!n) throw new Error(`rpg model: no node '${id}'`);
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

  return {
    newBuild, setLevel, addXp, treesOf, treeNodes, node, treeOf, links, pointsIn, nodeState, offer, buy,
    secondaryOptions, pickSecondary, reset, sheet, formatStat, statDef,
    // extras for screens and tests
    pointsFree, pointsSpent, rootOf, minLevel, rankCost,
  };
}

export type Model = ReturnType<typeof createModel>;
