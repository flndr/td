// What a tower has to spend, as one pure function everybody uses (TOWER_UI.md 2.1, 2.2, 2.3): the card's Skills
// button, the drawer's first tab, the marks on the board and Next all read towerNeeds, so they never disagree.
import type { ElementId, LaneId, NodeDef, NodeId } from '../contract';
import type { FightView, TowerView } from '../sim';
import { ELEMENTS } from '../data';
import { elementPoints } from '../model';
import { formOf, readyChoice, shapeOf } from '../ui/shape';
import { elementReady } from '../ui/common';

/** The drawer's four tabs (2.3). */
export type SkillTab = 'lanes' | 'form' | 'second' | 'element';

export interface TowerNeeds {
  /** Free weapon points (the build's points). */
  points: number;
  /** What can be paid now and is not taken: a form, a second weapon, a synergy (ui/shape.ts readyChoice). */
  choice: 'form' | 'second' | 'synergy' | null;
  /** Free element points (0 without an element). */
  elementPoints: number;
  /** The tower may take an element now and has none (ui/common.tsx elementReady). */
  elementReady: boolean;
  /** The tower's element, or null. */
  element: ElementId | null;
  /** The element's colour (#rrggbb), or null without an element. */
  elementColour: string | null;
  /** A lane with a step left to buy. */
  laneOpen: boolean;
  /** The taken form has an upgrade with a step left to buy. */
  upgradeOpen: boolean;
  /** 2.2: free weapon points, free element points or an element ready. */
  any: boolean;
  /** The reason line of the card's Skills button: "Form ready", "4 points to spend", "3 element points",
   *  "Element ready", "Synergy ready", "2nd weapon ready"; '' when the tower needs nothing. */
  reason: string;
  /** The tab the drawer opens on (2.3). */
  tab: SkillTab;
}

const open = (b: TowerView['build'], n: NodeDef): boolean => (b.ranks[n.id] ?? 0) < n.ranks.length;
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** What one tower has to spend and where the drawer opens on it. Pure: reads the tower's view only. */
export function towerNeeds(t: TowerView): TowerNeeds {
  const b = t.build;
  const points = Math.max(0, t.pointsFree);
  const choice = points > 0 ? readyChoice(b, points) : null;
  const element = b.element ?? null;
  const ePts = element ? Math.max(0, elementPoints(b).free) : 0;
  const eReady = !element && elementReady(b);
  const shape = shapeOf(t.weapon);
  const laneOpen = !!shape && shape.lanes.some((n) => open(b, n));
  const form = formOf(b);
  const upgradeOpen = !!shape && !!form && shape.upgrades(form).some((n) => open(b, n));
  const any = points > 0 || ePts > 0 || eReady;
  let tab: SkillTab;
  if (choice === 'form') tab = 'form';
  else if (points > 0 && laneOpen) tab = 'lanes';
  else if (choice === 'synergy' || choice === 'second') tab = 'second';
  else if (ePts > 0 || eReady) tab = 'element';
  else if (points > 0 && upgradeOpen) tab = 'form';
  else tab = 'lanes';
  let reason = '';
  if (choice === 'form') reason = 'Form ready';
  else if (choice === 'synergy') reason = 'Synergy ready';
  else if (choice === 'second') reason = '2nd weapon ready';
  else if (points > 0) reason = `${plural(points, 'point', 'points')} to spend`;
  else if (eReady) reason = 'Element ready';
  else if (ePts > 0) reason = plural(ePts, 'element point', 'element points');
  return {
    points, choice, elementPoints: ePts, elementReady: eReady, element,
    elementColour: element ? ELEMENTS[element].colour : null,
    laneOpen, upgradeOpen, any, reason, tab,
  };
}

/** The nearest other tower that needs something (2.2: straight-line distance in tiles; ties: the older tower),
 *  or null. `from` null: the first such tower in build order. */
export function nextTower(f: FightView, from: number | null): number | null {
  const here = from !== null ? f.tower(from) : null;
  let best: TowerView | null = null;
  let bestD = Infinity;
  for (const t of f.towers) {
    if (t.id === from || !towerNeeds(t).any) continue;
    const d = here ? Math.hypot(t.x - here.x, t.y - here.y) : 0;
    if (d < bestD - 1e-9) { best = t; bestD = d; }
  }
  return best ? best.id : null;
}

/** Ties for the gold frame without a purchase: Power, Speed, Reach, Spread (2.3). */
const LANE_TIES: readonly LaneId[] = ['power', 'speed', 'reach', 'spread'];

/** The lane row with the gold frame (2.3): the lane bought last on this tower while it is still open, else the
 *  tower's highest open lane (ties: Power, Speed, Reach, Spread); null when every lane is full or the weapon has
 *  no lanes. `last` is run.lastLane.get(t.id). */
export function goldLane(t: TowerView, last: NodeId | undefined): NodeId | null {
  const lanes = shapeOf(t.weapon)?.lanes ?? [];
  const b = t.build;
  const prev = last !== undefined ? lanes.find((n) => n.id === last) : undefined;
  if (prev && open(b, prev)) return prev.id;
  let best: NodeDef | null = null;
  for (const lane of LANE_TIES) {
    const n = lanes.find((x) => x.lane === lane);
    if (!n || !open(b, n)) continue;
    if (!best || (b.ranks[n.id] ?? 0) > (b.ranks[best.id] ?? 0)) best = n;
  }
  return best ? best.id : null;
}
