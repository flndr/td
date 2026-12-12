// Builds as wish lists: what the bots (scripts/rpg-bots.ts) and the build keys (./build.ts) spend a tower's points
// on. Moved here unchanged from scripts/rpg-bots.ts (which re-exports it), so the framework and the old scripts
// share one implementation and the framework stays free of files and processes. The lanes shape:
// concept/docs/TOWER_RPG_LANES.md.
import { ELEMENT_IDS, PATHS, type ElementId, type LaneId, type NodeDef, type NodeId, type WeaponId } from '../../contract';
import { ELEMENTS, PAIRS, WEAPONS } from '../../data';
import { RULES } from '../../data/rules';
import type { TowerView } from '../../sim/contract';
import { offer as modelOffer } from '../../model';

/** A build as a wish list; `element`: the element and its nodes in the order to buy them (each to its last rank). */
export type Wish = { secondary: WeaponId | null; strict: string[]; greedy: string[]; element?: { id: ElementId; nodes: string[] } | null };

/** Elements a bot may take: those that are not stubs. */
export const READY_ELEMENTS: readonly ElementId[] = ELEMENT_IDS.filter((e) => !ELEMENTS[e].stub);
/** An element's nodes in the order of `branches` (ids or names; default the element's own order), the root left out. */
export function elementOrder(el: ElementId, branches?: readonly string[]): string[] {
  const def = ELEMENTS[el];
  if (branches?.includes('root')) return [];   // the root only: the base effect, no element point spent
  const ids = def.branches.map((b) => b.id);
  const want = (branches ?? []).map((x) => ids.find((id) => id === x || id.includes(x) || def.branches.find((b) => b.id === id)!.name.toLowerCase().includes(x.toLowerCase())))
    .filter((x): x is string => !!x);
  const order = [...want, ...ids].filter((x, i, a) => a.indexOf(x) === i);
  return order.flatMap((b) => def.nodes.filter((n) => n.branch === b).map((n) => n.id));
}

/** One build: a form (a PATHS id or its keystone's slug), lanes in the order to push them, and optionally a second
 *  weapon and its synergy (a hybrid keystone's slug or index). */
export interface BuildSpec {
  weapon: WeaponId; form: string; lanes?: readonly LaneId[]; secondary?: WeaponId | null; synergy?: string | number;
  /** An element from level 14 and the order of its branches (ids or a word of their names). */
  element?: ElementId | null; branches?: readonly string[];
}

const formOf = (w: WeaponId, form: string) => {
  const p = PATHS[w].find((x) => x.id === form || x.keystone === form);
  if (!p) throw new Error(`no form '${form}' in ${w} (${PATHS[w].map((x) => `${x.id}/${x.keystone}`).join(', ')})`);
  return p;
};

/** The lanes a form pushes first, by what the form is best against (its node's `best`). */
export function defaultLanes(w: WeaponId, form: string): LaneId[] {
  const best = (WEAPONS[w].primary.find((n) => n.id === `p:${w}/${formOf(w, form).keystone}`)?.best ?? '').toLowerCase();
  if (/crowd|swarm|group/.test(best)) return ['speed', 'spread', 'power', 'reach'];
  if (/armou?r/.test(best)) return ['power', 'speed', 'reach', 'spread'];
  // a form for one big enemy still has to clear the crowd on a board of its own kind: Spread second. A beam has no
  // area damage of its own at all, so its boss form takes Spread first (a board that took Power first fell at
  // wave 62, with Spread first it held to 112)
  if (w === 'beam') return ['spread', 'power', 'speed', 'reach'];
  return ['power', 'spread', 'speed', 'reach'];
}

/** The pairing's synergy node (by slug or index) and its bar. */
function synergyOf(w: WeaponId, s: WeaponId, which: string | number | undefined): { syn: NodeDef; bar: NodeDef | undefined } {
  const pair = PAIRS[`${w}+${s}`];
  if (!pair) throw new Error(`no pairing ${w}+${s}`);
  const syns = pair.nodes.filter((n) => n.kind === 'hybridKeystone');
  const syn = typeof which === 'string' ? syns.find((n) => n.id.endsWith(`/${which}`)) : syns[Math.min(syns.length - 1, which ?? 0)];
  if (!syn) throw new Error(`no synergy ${which} in ${pair.id}: ${syns.map((n) => n.id).join(', ')}`);
  const bar = pair.nodes.find((n) => n.role === 'bar' && n.requires?.some((r) => 'node' in r && r.node === syn.id));
  return { syn, bar };
}

/** A build as a wish list. Specialist: 9 points of the first lane, the form at 12, the first upgrade, the first
 *  lane full, the other upgrades, then the lanes in order. With a second weapon: 6 points of the first lane, the
 *  gateway at 8, a 7th point, the form at 12, the pairing's lane, the synergy at 20, its bar, then the upgrades and
 *  the lanes. `split` (the human): the first two lanes share the points before the form. */
export function buildWish(b: BuildSpec, split = false): Wish {
  const w = b.weapon;
  const W = WEAPONS[w];
  const f = formOf(w, b.form);
  const lanes = [...(b.lanes ?? []), ...defaultLanes(w, b.form)].filter((l, i, a) => a.indexOf(l) === i);
  const lane = (k: number) => `p:${w}/${lanes[k]}`;
  const form = `p:${w}/${f.keystone}`;
  const ups = W.primary.filter((n) => n.role === 'upgrade' && n.path === f.id).map((n) => n.id);
  const greedy = [lane(1), lane(2), lane(3)];
  const pre = (pts: number) => (split ? [`${lane(0)}@${Math.ceil(pts / 2)}`, `${lane(1)}@${Math.floor(pts / 2)}`] : [`${lane(0)}@${pts}`]);
  const element = b.element ? { id: b.element, nodes: elementOrder(b.element, b.branches) } : null;
  if (!b.secondary) return { secondary: null, strict: [...pre(9), form, ups[0], lane(0), ...ups.slice(1), lane(1)].filter(Boolean), greedy, element };
  const s = b.secondary;
  const { syn, bar } = synergyOf(w, s, b.synergy);
  return {
    secondary: s,
    strict: [...pre(6), `secondary:${s}`, `${lane(0)}@${split ? 4 : 7}`, form, `x:${w}+${s}/lane`, syn.id, ...(bar ? [bar.id] : []), ups[0], lane(0), ...ups.slice(1)].filter(Boolean),
    greedy,
    element,
  };
}

/** Every node of the game by id (weapons, masteries, pairings, elements). */
export const NODE_BY_ID = new Map<string, NodeDef>();
for (const w of Object.values(WEAPONS)) for (const n of [...w.primary, ...w.secondary.nodes]) NODE_BY_ID.set(n.id, n);
for (const p of Object.values(PAIRS)) if (p) for (const n of p.nodes) NODE_BY_ID.set(n.id, n);
for (const e of Object.values(ELEMENTS)) for (const n of e.nodes) NODE_BY_ID.set(n.id, n);

/** A fixed wish list (BotPolicy.wish): the strict part in order, then the greedy part. A form or synergy of the
 *  strict part that the tower's level does not allow yet is skipped (the points go on down the list); when the level
 *  comes the tower resets its points (free) and buys the strict part in order, form included: what a player who
 *  knows the build does. */
const KEY_LEVEL = (n: NodeDef | undefined): number => {
  const r = n?.requires?.find((q) => 'level' in q) as { level: number } | undefined;
  return n && (n.kind === 'keystone' || n.kind === 'hybridKeystone') && r ? r.level : 0;
};
const RESPECCED = new WeakMap<object, Set<string>>();
export type WishTower = { build: { ranks: Record<string, number>; secondary: WeaponId | null; element?: ElementId | null }; pointsFree: number; level: number; sheet?: { element: { pointsFree: number } | null } };
/** Spends the build points (spendMain) and the element points (spendElement) along a wish. */
export function spendWish(t: WishTower, wish: Wish, buy: (id: NodeId) => boolean, pick: (w: WeaponId) => boolean, respec?: () => boolean, pickEl?: (e: ElementId) => boolean): void {
  spendMain(t, wish, buy, pick, respec);
  if (wish.element && pickEl) spendElement(t, wish.element, buy, pickEl);
}
/** The element of a wish: chosen as soon as the tower may (a form and level 14), then its nodes in order. */
export function spendElement(t: WishTower, el: { id: ElementId; nodes: string[] }, buy: (id: NodeId) => boolean, pickEl: (e: ElementId) => boolean): void {
  if (t.level < 14) return;
  if (t.build.element !== el.id && !pickEl(el.id)) return;
  for (let guard = 0; guard < 60 && (t.sheet?.element?.pointsFree ?? 0) > 0; guard++) {
    const next = el.nodes.find((id) => (t.build.ranks[id] ?? 0) < (NODE_BY_ID.get(id)?.ranks.length ?? 1));
    if (!next || !buy(next)) return;
  }
}
function spendMain(t: WishTower, wish: Wish, buy: (id: NodeId) => boolean, pick: (w: WeaponId) => boolean, respec?: () => boolean): void {
  // a keystone is due once the level allows it AND the tower has the points for the strict list up to it; until
  // then it is skipped. When it is due and not owned, reset once and rebuild in order.
  const due = new Set<string>();
  const counted = new Map<string, number>();       // ranks already counted per node (an item may come back later)
  let cost = 0;
  for (const item of wish.strict) {
    if (item.startsWith('secondary:')) { cost += RULES.gateway.cost; continue; }
    const [id, rk] = item.split('@');
    const n = NODE_BY_ID.get(id);
    if (n) {
      const from = counted.get(id) ?? 0, to = Math.max(from, rk ? Number(rk) : n.cost.length);
      cost += n.cost.slice(from, to).reduce((a, b) => a + b, 0);
      counted.set(id, to);
    }
    const lv = KEY_LEVEL(n);
    if (lv && t.level >= lv && t.level >= cost) due.add(id);
  }
  if (respec) for (const id of due) {
    if (t.build.ranks[id]) continue;
    const done = RESPECCED.get(t) ?? new Set<string>();
    if (done.has(id)) continue;
    done.add(id); RESPECCED.set(t, done);
    respec();
    break;
  }
  for (let guard = 0; guard < 80 && t.pointsFree > 0; guard++) {
    let bought = false, blocked = false;
    for (const item of wish.strict) {
      if (item.startsWith('secondary:')) {
        if (t.build.secondary) continue;
        if (pick(item.slice(10) as WeaponId)) bought = true; else blocked = true;
        break;
      }
      const [id, rk] = item.split('@');
      const n = NODE_BY_ID.get(id);
      if (!n) continue;                                          // a weapon not converted to the lanes shape yet
      const want = rk ? Number(rk) : n.ranks.length;
      if ((t.build.ranks[id] ?? 0) >= want) continue;
      if (respec && KEY_LEVEL(n) && !due.has(id)) continue;      // not yet: spend on down the list meanwhile
      if (buy(id)) bought = true; else blocked = true;
      break;
    }
    if (blocked) return;
    // the greedy part: the first item it can buy; an item that is open but needs more points is saved for
    if (!bought) for (const item of wish.greedy) {
      const [id, rk] = item.split('@');
      if (!NODE_BY_ID.has(id) || (rk && (t.build.ranks[id] ?? 0) >= Number(rk))) continue;
      if (buy(id)) { bought = true; break; }
      if (modelOffer({ ...(t.build as TowerView['build']), level: t.level }, id).state === 'unaffordable') return;
    }
    if (!bought) return;
  }
}
