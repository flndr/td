// The tree shape since the lanes rebuild (concept/docs/TOWER_RPG_LANES.md), read from the data by the contract's
// fields only (role, lane, kind, requires, exclusive), never by node names or ids of one weapon. The screens and
// the game's panel use this; the book has its own reading (src/rpg/book/derive.ts).
// Two shapes live side by side until every weapon is converted: a weapon is in the new shape when its primary tree
// has `role: 'lane'` nodes; for any other weapon these helpers return null and the screens show a placeholder.
import { LANES, PATHS, type LaneId, type NodeDef, type NodeId, type PairDef, type PairId, type TowerBuild, type WeaponId } from '../contract';
import { PAIRS, RULES, WEAPONS } from '../data';

export interface WeaponShape {
  /** The four lanes in LANES order (a lane the data lacks is left out). */
  lanes: NodeDef[];
  /** The forms (specialization keystones), in PATHS order. */
  forms: NodeDef[];
  /** The upgrades of one form, in data order. */
  upgrades: (form: NodeDef) => NodeDef[];
}
export interface PairShape {
  pair: PairDef;
  /** The bar that strengthens what the second weapon adds. */
  lane: NodeDef | null;
  synergies: NodeDef[];
  /** A synergy's own bar. */
  bar: (synergy: NodeDef) => NodeDef | null;
}

const needs = (n: NodeDef, id: NodeId): boolean => (n.requires ?? []).some((r) => 'node' in r && r.node === id);

const cache = new Map<WeaponId, WeaponShape | null>();
export function isNewShape(w: WeaponId): boolean { return WEAPONS[w]?.primary.some((n) => n.role === 'lane') ?? false; }

export function shapeOf(w: WeaponId): WeaponShape | null {
  if (cache.has(w)) return cache.get(w)!;
  let s: WeaponShape | null = null;
  if (isNewShape(w)) {
    const p = WEAPONS[w].primary;
    const lanes = LANES.map((l) => p.find((n) => n.role === 'lane' && n.lane === l)).filter((n): n is NodeDef => !!n);
    const order = (n: NodeDef) => { const i = PATHS[w].findIndex((x) => x.id === n.path); return i < 0 ? 9 : i; };
    const forms = p.filter((n) => n.kind === 'keystone').sort((a, b) => order(a) - order(b) || a.col - b.col);
    const ups = new Map(forms.map((f) => [f.id, p.filter((n) => n.role === 'upgrade' && (needs(n, f.id) || (!n.requires?.length && n.path === f.path)))]));
    s = { lanes, forms, upgrades: (f) => ups.get(f.id) ?? [] };
  }
  cache.set(w, s);
  return s;
}

const pcache = new Map<PairId, PairShape | null>();
/** The pairing of a primary and a second weapon in the new shape, or null (not designed, or still old). */
export function pairShape(p: WeaponId, s: WeaponId): PairShape | null {
  const id = `${p}+${s}` as PairId;
  if (pcache.has(id)) return pcache.get(id)!;
  const pair = PAIRS[id];
  let r: PairShape | null = null;
  if (pair && pair.nodes.some((n) => n.role === 'lane' || n.role === 'bar')) {
    const synergies = pair.nodes.filter((n) => n.kind === 'hybridKeystone');
    const bars = new Map(synergies.map((k) => [k.id, pair.nodes.find((n) => n.role === 'bar' && needs(n, k.id)) ?? null]));
    r = { pair, lane: pair.nodes.find((n) => n.role === 'lane') ?? null, synergies, bar: (k) => bars.get(k.id) ?? null };
  }
  pcache.set(id, r);
  return r;
}

/** The gateway node of a weapon as a second weapon. */
export function gatewayOf(s: WeaponId): NodeDef | null {
  const n = WEAPONS[s]?.secondary.nodes;
  return n?.find((x) => x.kind === 'gateway') ?? n?.[0] ?? null;
}
/** What a weapon adds as a second weapon, as one word. */
export const addsOf = (s: WeaponId): string => WEAPONS[s]?.secondary.adds || WEAPONS[s]?.name || s;
/** A pairing's name: the data's, else the rule's "<adds> <noun>". */
export function pairTitle(p: WeaponId, s: WeaponId): string {
  return PAIRS[`${p}+${s}` as PairId]?.name ?? `${addsOf(s)} ${WEAPONS[p]?.noun ?? ''}`.trim();
}

/** The owned form of a build (null if none). */
export function formOf(b: TowerBuild): NodeDef | null {
  return shapeOf(b.weapon)?.forms.find((f) => (b.ranks[f.id] ?? 0) > 0) ?? null;
}
/** The owned synergy of a build (null if none). */
export function synergyOf(b: TowerBuild): NodeDef | null {
  if (!b.secondary) return null;
  return pairShape(b.weapon, b.secondary)?.synergies.find((k) => (b.ranks[k.id] ?? 0) > 0) ?? null;
}

/** What is ready and not taken, for the panel's hint: a form at its level, a second weapon, a synergy. */
export function readyChoice(b: TowerBuild, free: number): 'form' | 'second' | 'synergy' | null {
  const s = shapeOf(b.weapon);
  if (!s) return null;
  if (!formOf(b) && b.level >= RULES.keystoneLevel && free >= formCost(s)) return 'form';
  if (b.secondary && !synergyOf(b) && b.level >= RULES.hybridKeystoneLevel && pairShape(b.weapon, b.secondary)?.synergies.length && free >= synCost(b)) return 'synergy';
  if (!b.secondary && b.level >= RULES.gateway.level && free >= RULES.gateway.cost) return 'second';
  return null;
}
const formCost = (s: WeaponShape): number => s.forms[0]?.cost[0] ?? 3;
const synCost = (b: TowerBuild): number => pairShape(b.weapon, b.secondary!)?.synergies[0]?.cost[0] ?? 3;

/** The lane's colour token in the screens' CSS. */
export const laneVar = (l: LaneId | undefined): string => `var(--ln-${l ?? 'spread'})`;
