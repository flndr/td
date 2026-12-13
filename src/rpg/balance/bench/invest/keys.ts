// Build keys for INVEST's comparisons (owner: INVEST). Everything is written as RUNNER's build keys
// (src/rpg/balance/scenario/build.ts), so every arm of a comparison can be run again by hand. Where a comparison needs
// an exact allocation (seven element points to one keystone, one lane step more or less), the key is an explicit
// `ranks` key; the ranks of a form build are read from the game itself (a tower of the spec key placed on a scratch
// test fight, its points spent by the game's own buy), never from a rule of ours.
//
// Browser-safe: the scratch fight is the game's own test fight; nothing is simulated.
import { LANES, PATHS, type ElementId, type LaneId, type NodeDef, type WeaponId } from '../../../contract';
import { ELEMENTS, PAIRS, WEAPONS } from '../../../data';
import { RULES } from '../../../data/rules';
import { createTestFight } from '../../../sim/fight';
import { parseBuildKey, placeBuild } from '../../scenario/build';
import { defaultLanes, NODE_BY_ID } from '../../scenario/wish';

/** A tower's spent ranks as the game left them. */
export interface Allocation {
  weapon: WeaponId;
  ranks: Record<string, number>;
  secondary: WeaponId | null;
  element: ElementId | null;
}

const MEMO = new Map<string, Allocation>();

/** The ranks the game's own spending gives a build key at a level (a scratch test fight, nothing simulated). */
export function allocationOf(key: string, level: number): Allocation {
  const memo = `${key}@${level}`;
  const hit = MEMO.get(memo);
  if (hit) return { ...hit, ranks: { ...hit.ranks } };
  const f = createTestFight({ seed: 1, defaultTargeting: true });
  const p = placeBuild(f, { build: key, level });
  const a: Allocation = { weapon: p.tower.weapon, ranks: { ...p.tower.build.ranks }, secondary: p.tower.build.secondary, element: p.tower.build.element ?? null };
  MEMO.set(memo, a);
  return { ...a, ranks: { ...a.ranks } };
}

const short = (id: string) => id.slice(id.indexOf('/') + 1);

/** The order a ranks key must buy nodes in: the weapon tree (lanes, then the form, then its upgrades), the second
 *  weapon and the pairing (lane, synergy, bar), then the element's nodes branch by branch in tree order. */
function orderOf(id: string, a: Allocation): number {
  const n = NODE_BY_ID.get(id);
  if (!n) throw new Error(`no node ${id}`);
  if (id.startsWith('p:')) return n.role === 'lane' ? 0 : n.kind === 'keystone' ? 1 : 2;
  if (id.startsWith('x:')) return n.role === 'lane' ? 11 : n.kind === 'hybridKeystone' ? 12 : 13;
  if (id.startsWith('e:')) {
    const el = ELEMENTS[a.element!];
    return 20 + el.nodes.findIndex((x) => x.id === id);
  }
  return 5;
}

/** An allocation written as an explicit ranks key (`<weapon>/ranks/...[/el:<element>]`). The key is read back
 *  with RUNNER's parser and refused if any name would resolve to another node. */
export function ranksKey(a: Allocation, targeting?: string): string {
  // roots are owned with the tower or the element; the second weapon's gateway comes with `2nd:<weapon>`
  const ids = Object.keys(a.ranks).filter((id) => a.ranks[id] > 0 && !id.endsWith('/root') && !/^s:[a-z]+\/gateway$/.test(id));
  const other = ids.find((id) => id.startsWith('s:'));
  if (other) throw new Error(`a ranks key cannot name ${other} (a second weapon's own tree beyond its gateway)`);
  ids.sort((x, y) => orderOf(x, a) - orderOf(y, a) || (NODE_BY_ID.get(x)!.lane ? LANES.indexOf(NODE_BY_ID.get(x)!.lane!) - LANES.indexOf(NODE_BY_ID.get(y)!.lane ?? 'speed') : 0));
  const items: string[] = [];
  let second = false;
  for (const id of ids) {
    if (id.startsWith('x:') && !second) { items.push(`2nd:${a.secondary}`); second = true; }
    const n = NODE_BY_ID.get(id)!;
    const r = a.ranks[id];
    items.push(r === n.ranks.length ? short(id) : `${short(id)}@${r}`);
  }
  if (a.secondary && !second) items.push(`2nd:${a.secondary}`);
  if (!items.length) {
    // nothing spent: the plain tower
    if (a.element) throw new Error('an element needs a form');
    return `${a.weapon}/base${targeting ? `/t:${targeting}` : ''}`;
  }
  // an element with none of its nodes bought is its root alone (`el:<element>:root`: no element point spent)
  const elPart = a.element ? `/el:${a.element}${ids.some((id) => id.startsWith('e:')) ? '' : ':root'}` : '';
  const key = `${a.weapon}/ranks/${items.join('+')}${elPart}${targeting ? `/t:${targeting}` : ''}`;
  // read it back: every item must name exactly the node we meant
  const back = parseBuildKey(key);
  const got: Record<string, number> = {};
  for (const it of back.ranks ?? []) if ('node' in it) got[it.node] = it.rank;
  for (const id of ids) if (got[id] !== a.ranks[id]) throw new Error(`ranks key ${key} does not name ${id} at rank ${a.ranks[id]} (a name collides)`);
  return key;
}

/** The spec key of a form (`<weapon>/spec/<form>`), optionally with an element and its branches. */
export function formKey(weapon: WeaponId, form: string, extra = ''): string {
  return `${weapon}/spec/${form}${extra}`;
}

/** Every form of the game: 21 (seven guns, three forms each). */
export function allForms(guns: readonly WeaponId[] = Object.keys(PATHS) as WeaponId[]): { weapon: WeaponId; form: string; name: string; best: string }[] {
  return guns.flatMap((w) => PATHS[w].map((p) => ({
    weapon: w, form: p.id, name: `${WEAPONS[w].name} ${p.keystoneName}`,
    best: WEAPONS[w].primary.find((n) => n.id === `p:${w}/${p.keystone}`)?.best ?? '',
  })));
}

/** Weapon points a tower of this level has (RULES.pointsPerLevel per level). */
export const weaponPointsAt = (level: number): number => RULES.pointsPerLevel * level;

/** The lanes only, `points` steps filled lane by lane in `order` (the plain gun with its points spent, no form). */
export function lanesAllocation(weapon: WeaponId, points: number, order: readonly LaneId[] = ['power', 'speed', 'spread', 'reach']): Allocation {
  const ranks: Record<string, number> = {};
  let left = points;
  for (const l of order) {
    if (left <= 0) break;
    const n = Math.min(10, left);
    ranks[`p:${weapon}/${l}`] = n;
    left -= n;
  }
  return { weapon, ranks, secondary: null, element: null };
}

/** The plain gun at a level: every point in the lanes (power, speed, spread, reach), no form. */
export function plainKey(weapon: WeaponId, level: number): string {
  return ranksKey(lanesAllocation(weapon, weaponPointsAt(level)));
}

/** A form's "late" twin: the same points kept in the lanes, in the form's own lane order, no form yet. */
export function lateFormKey(weapon: WeaponId, form: string, level: number): string {
  return ranksKey(lanesAllocation(weapon, weaponPointsAt(level), defaultLanes(weapon, form)));
}

/* ---------------------------------------------------------------- elements */

/** The nodes of one element branch in tree order (attribute, mechanics and enhancements, keystone last). */
export function branchNodes(el: ElementId, branch: string): NodeDef[] {
  const nodes = ELEMENTS[el].nodes.filter((n) => n.branch === branch);
  if (!nodes.length) throw new Error(`no branch '${branch}' in ${el} (${ELEMENTS[el].branches.map((b) => b.id).join(', ')})`);
  return nodes;
}

/** The 24 keystones: element, branch, keystone node. */
export function allKeystones(elements: readonly ElementId[] = Object.keys(ELEMENTS) as ElementId[]): { element: ElementId; branch: string; node: NodeDef; name: string }[] {
  return elements.flatMap((e) => ELEMENTS[e].branches.map((b) => {
    const node = branchNodes(e, b.id).find((n) => n.kind === 'keystone')!;
    return { element: e, branch: b.id, node, name: `${ELEMENTS[e].name} ${node.name}` };
  }));
}

/** Element ranks of a plan: 'path' (the shortest way to the keystone, each node at its first rank: 7 points) or
 *  'full' (the whole branch: 13 points), for each branch named. */
export function elementRanks(el: ElementId, plan: readonly { branch: string; how: 'path' | 'full' }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of plan) for (const n of branchNodes(el, p.branch)) out[n.id] = p.how === 'full' ? n.ranks.length : 1;
  return out;
}

/** Element points an element allocation costs (the nodes' own costs). */
export function elementCost(ranks: Readonly<Record<string, number>>): number {
  let c = 0;
  for (const [id, r] of Object.entries(ranks)) if (id.startsWith('e:') && !id.endsWith('/root') && r > 0) c += NODE_BY_ID.get(id)!.cost.slice(0, r).reduce((a, b) => a + b, 0);
  return c;
}

/** A carrier key (a spec or hyb key) at a level with an exact element allocation, as a ranks key. The carrier's
 *  weapon points are spent by the game exactly as its own key spends them. */
export function carrierWithElement(carrier: string, level: number, el: ElementId | null, eranks: Readonly<Record<string, number>> = {}): string {
  const a = allocationOf(carrier, level);
  for (const id of Object.keys(a.ranks)) if (id.startsWith('e:')) delete a.ranks[id];
  a.element = el;
  if (el) Object.assign(a.ranks, eranks);
  return ranksKey(a);
}

/** Every synergy of the game (84: 42 pairings, two each): weapon, second weapon, slug, its `best` chip. */
export function allSynergies(): { weapon: WeaponId; second: WeaponId; slug: string; best: string }[] {
  const out: { weapon: WeaponId; second: WeaponId; slug: string; best: string }[] = [];
  for (const p of Object.values(PAIRS)) {
    if (!p) continue;
    for (const n of p.nodes) if (n.kind === 'hybridKeystone') out.push({ weapon: p.primary, second: p.secondary, slug: short(n.id), best: n.best ?? '' });
  }
  return out;
}
