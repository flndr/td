// A board saved inside a game, written back as a defence of build keys, so that one campaign wave can be run against
// exactly the investment a policy had at that wave (owner: PROGRESS). The key is a `ranks` key (RUNNER's syntax:
// src/rpg/balance/scenario/build.ts) whose items are the tower's own ranks, in an order the game's model accepts
// (found by buying with the model's own buy / pickSecondary / pickElement, never by rules of ours). Placing the key
// at the tower's level on its tile gives the same ranks, second weapon, element and targeting.
//
// Variants for the sensitivities of the owner's brief 15.3: the same towers on each other's tiles (placement), every
// tower on one targeting mode (targeting), no element or another element (element choice).
//
// Browser-safe.
import { ELEMENT_IDS, type ElementId, type NodeId, type WeaponId } from '../../contract';
import { buy, newBuild, pickElement, pickSecondary, setLevel } from '../../model';
import type { TowerBuild } from '../../contract';
import type { TargetMode } from '../../sim/contract';
import { parseBuildKey } from '../scenario/build';
import type { TowerSpec } from '../scenario/types';
import type { BoardTower } from './types';

const isElementNode = (id: string) => id.startsWith('e:');
const shortName = (id: string) => id.slice(id.indexOf('/') + 1);

/** The build items of a tower in an order the game's model accepts: '2nd:<weapon>' and '<name>@<rank>' items.
 *  Throws when the model cannot reach the tower's ranks (that would be a board the game did not make). */
export function orderedItems(t: Pick<BoardTower, 'weapon' | 'level' | 'ranks' | 'secondary' | 'element'>): { items: string[]; elementNodes: number } {
  let b: TowerBuild = setLevel(newBuild(t.weapon), t.level);
  if (b.level !== t.level) throw new Error(`board: ${t.weapon} cannot be set to level ${t.level}`);
  const seq: string[] = [];
  const want = Object.entries(t.ranks).filter(([, r]) => r > 0).sort((a, b2) => (a[0] < b2[0] ? -1 : a[0] > b2[0] ? 1 : 0));
  const done = () => want.every(([id, r]) => (b.ranks[id as NodeId] ?? 0) >= r) && (b.secondary ?? null) === t.secondary && (b.element ?? null) === t.element;
  for (let guard = 0; guard < 1000 && !done(); guard++) {
    let moved = false;
    if (t.secondary && !b.secondary) {
      const nb = pickSecondary(b, t.secondary);
      if (nb) { b = nb; seq.push(`2nd:${t.secondary}`); moved = true; }
    }
    if (t.element && b.element !== t.element) {
      const nb = pickElement(b, t.element);
      if (nb) { b = nb; moved = true; }
    }
    for (const [id, r] of want) {
      while ((b.ranks[id as NodeId] ?? 0) < r) {
        const nb = buy(b, id as NodeId);
        if (!nb) break;
        b = nb; seq.push(id); moved = true;
      }
    }
    if (!moved) break;
  }
  if (!done()) {
    const missing = want.filter(([id, r]) => (b.ranks[id as NodeId] ?? 0) < r).map(([id, r]) => `${id}@${r}`);
    throw new Error(`board: the model cannot rebuild ${t.weapon} level ${t.level} (${missing.join(', ') || 'second weapon or element'})`);
  }
  // compress runs of the same node into one item to its rank
  const items: string[] = [];
  const rank: Record<string, number> = {};
  let elementNodes = 0;
  for (let i = 0; i < seq.length; i++) {
    const id = seq[i];
    if (id.startsWith('2nd:')) { items.push(id); continue; }
    rank[id] = (rank[id] ?? 0) + 1;
    if (seq[i + 1] === id) continue;
    if (isElementNode(id)) elementNodes++;
    items.push(`${shortName(id)}@${rank[id]}`);
  }
  return { items, elementNodes };
}

/** The tower's build key: its ranks in a model-accepted order, its element and its targeting. A tower with no point
 *  spent is `<weapon>/base`. */
export function towerKey(t: BoardTower, o: { element?: ElementId | null; targeting?: TargetMode | null } = {}): string {
  const element = o.element === undefined ? t.element : o.element;
  // without its own element (or with another), its element nodes are left out: another element spends its points
  // by the bots' order (spendKey), none spends nothing
  const src = element === t.element ? t : { ...t, element: null, ranks: Object.fromEntries(Object.entries(t.ranks).filter(([id]) => !isElementNode(id))) };
  const { items, elementNodes } = orderedItems(src);
  const parts: string[] = [t.weapon];
  if (items.length) parts.push('ranks', items.join('+'));
  else parts.push('base');
  if (element) parts.push(element === t.element && elementNodes === 0 ? `el:${element}:root` : `el:${element}`);
  const mode = o.targeting === undefined ? t.targeting : o.targeting;
  if (mode) parts.push(`t:${mode}`);
  const key = parts.join('/');
  checkKey(key, src, element);
  return key;
}

/** A key must read back to the same nodes (short names are looked up weapon tree first, then pairing, then element). */
function checkKey(key: string, t: Pick<BoardTower, 'ranks' | 'weapon'>, element: ElementId | null): void {
  const k = parseBuildKey(key);
  if (!k.ranks) return;
  for (const it of k.ranks) {
    if ('secondary' in it) continue;
    const want = t.ranks[it.node];
    if (want === undefined && !(element && isElementNode(it.node))) throw new Error(`board: the key ${key} reads ${it.node}, which the tower does not own (a short name shared by two trees)`);
  }
}

/** A tower of the saved board as a scenario tower on its own tile, at its own level and targeting. */
export function towerSpec(t: BoardTower, o: { element?: ElementId | null; targeting?: TargetMode | null; at?: [number, number] } = {}): TowerSpec {
  return { build: towerKey(t, { element: o.element, targeting: null }), level: t.level, at: o.at ?? [t.c, t.r], targeting: o.targeting ?? t.targeting };
}

/** The sensitivity variants of a board (the owner's brief 15.3). */
export const VARIANTS = ['base', 'placement', 'target-first', 'target-strong', 'no-element', 'other-element'] as const;
export type Variant = (typeof VARIANTS)[number];
export const VARIANT_TEXT: Readonly<Record<Variant, string>> = {
  base: 'the board as the policy had it',
  placement: 'the same towers, each on the tile of another (the tiles shifted round by one place in the order they were built)',
  'target-first': 'every tower on First',
  'target-strong': 'every tower on Strongest',
  'no-element': 'no tower carries an element (its element points unspent)',
  'other-element': "each element replaced by the next one in the game's list (fire, frost, poison, corrosion, electricity, gravity, radiation, void), its points spent by the bots' order",
};

/** The next element in the game's list (void wraps to fire). */
export const nextElement = (e: ElementId): ElementId => ELEMENT_IDS[(ELEMENT_IDS.indexOf(e) + 1) % ELEMENT_IDS.length];

/** The towers of a board for one variant, or null when the variant changes nothing on this board (no elements to
 *  remove or replace, fewer than two towers to move). */
export function boardTowers(board: readonly BoardTower[], variant: Variant): TowerSpec[] | null {
  switch (variant) {
    case 'base': return board.map((t) => towerSpec(t));
    case 'placement': {
      if (board.length < 2) return null;
      return board.map((t, i) => { const o = board[(i + 1) % board.length]; return towerSpec(t, { at: [o.c, o.r] }); });
    }
    case 'target-first': return board.map((t) => towerSpec(t, { targeting: 'first' }));
    case 'target-strong': return board.map((t) => towerSpec(t, { targeting: 'strong' }));
    case 'no-element':
      if (!board.some((t) => t.element)) return null;
      return board.map((t) => towerSpec(t, { element: null }));
    case 'other-element':
      if (!board.some((t) => t.element)) return null;
      return board.map((t) => towerSpec(t, { element: t.element ? nextElement(t.element) : null }));
  }
}

export type { WeaponId };
