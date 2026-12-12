// Helpers for element tests (tests/rpg_elements_core.test.ts, tests/rpg_element_<element>.test.ts). Owner: CORE.
// A bench is a fight on a straight test lane with one tower that owns a form, an element and the element nodes
// asked for, and enemies placed where the test wants them.
import { ELEMENT_IDS, PATHS, type ElementId, type NodeId, type WeaponId } from '../../../contract';
import { ELEMENTS } from '../../../data';
import { createTestFight } from '../../fight';
import type { EnemyKind, EnemyView, FightEvent, FightTest, MechanicImpl, TowerView } from '../../contract';
import { ALL_MECHANICS } from '../../mechanics';
import { ALL_ELEMENTS } from '..';
import type { ElementCore } from './engine';
import type { ElemState } from './state';
import type { CoreTower, ElementCtx, ElementImpl } from './types';
import { NC } from './state';

/** A straight lane down column 4: x = 4.5, from y = -0.5 to y = 10.5; an enemy at lane distance d stands at
 *  y = d - 0.5 (the weapons' tests use the same lane). */
export const LANE: [number, number][] = [[4, -1], [4, 10]];
/** Beside the lane at (5.5, 6.5): one tile from an enemy at d = 7. */
export const SIDE: [number, number] = [5, 6];
/** The form each weapon takes by default on a bench (the first of PATHS). */
export const FORM: Record<WeaponId, string> = Object.fromEntries(Object.entries(PATHS).map(([w, p]) => [w, p[0].keystone])) as Record<WeaponId, string>;

export type Buy = NodeId | [NodeId, number];
export interface ElementBench { f: FightTest; t: TowerView; id: number; core: ElementCore }

/**
 * A fight with one tower of `weapon` (default gunner) at `level` (default 40) on `tile` (default SIDE), its form
 * (default FORM[weapon]), its element (default none) and the element nodes `nodes` (a node, or [node, ranks]).
 * `elements`: the element implementations to run (default all; a test of the core passes a probe). `mechanics`: the
 * weapon mechanics to run (default none: the weapon's plain attack; pass ALL_MECHANICS for the real thing).
 */
export function elementBench(o: {
  weapon?: WeaponId; form?: string | null; element?: ElementId | null; nodes?: Buy[]; level?: number; tile?: [number, number];
  seed?: number; elements?: readonly ElementImpl[]; mechanics?: readonly MechanicImpl<any>[]; waypoints?: [number, number][];
} = {}): ElementBench {
  const f = createTestFight({ seed: o.seed ?? 7, mechanics: o.mechanics ?? [], elements: o.elements ?? ALL_ELEMENTS, waypoints: o.waypoints ?? LANE });
  f.addGold(1e12);
  const w = o.weapon ?? 'gunner';
  const [c, r] = o.tile ?? SIDE;
  const p = f.place(w, c, r);
  if (!p.ok) throw new Error(p.reason);
  const id = p.tower.id;
  f.setLevel(id, o.level ?? 40);
  const form = o.form === undefined ? FORM[w] : o.form;
  if (form) { const b = f.buy(id, `p:${w}/${form}`); if (!b.ok) throw new Error(`form ${form}: ${b.reason}`); }
  if (o.element) { const e = f.pickElement!(id, o.element); if (!e.ok) throw new Error(`element ${o.element}: ${e.reason}`); }
  for (const n of o.nodes ?? []) {
    const [node, ranks] = Array.isArray(n) ? n : [n, ELEMENTS[node0(n)]?.nodes.find((x) => x.id === n)?.ranks.length ?? 1];
    for (let k = 0; k < ranks; k++) { const b = f.buy(id, node); if (!b.ok) throw new Error(`${node}: ${b.reason}`); }
  }
  return { f, t: p.tower, id, core: coreOf(f) };
}
const node0 = (id: string) => id.slice(2, id.indexOf('/')) as ElementId;

/** Places a second tower (same options as the bench, without making a new fight). */
export function addTower(f: FightTest, o: { weapon?: WeaponId; tile: [number, number]; form?: string | null; element?: ElementId | null; nodes?: Buy[]; level?: number }): TowerView {
  const w = o.weapon ?? 'gunner';
  const p = f.place(w, o.tile[0], o.tile[1]);
  if (!p.ok) throw new Error(p.reason);
  const id = p.tower.id;
  f.setLevel(id, o.level ?? 40);
  const form = o.form === undefined ? FORM[w] : o.form;
  if (form) f.buy(id, `p:${w}/${form}`);
  if (o.element) { const e = f.pickElement!(id, o.element); if (!e.ok) throw new Error(e.reason); }
  for (const n of o.nodes ?? []) {
    const [node, ranks] = Array.isArray(n) ? n : [n, ELEMENTS[node0(n)]?.nodes.find((x) => x.id === n)?.ranks.length ?? 1];
    for (let k = 0; k < ranks; k++) { const b = f.buy(id, node); if (!b.ok) throw new Error(`${node}: ${b.reason}`); }
  }
  return p.tower;
}

/** A still enemy of `kind` (default mite) at lane distance d with a lot of health and no armour unless given. */
export function foe(f: FightTest, d: number, o: { kind?: EnemyKind; hp?: number; armor?: number; shield?: number; speed?: number; off?: number; wave?: number } = {}): EnemyView {
  return f.spawn(o.kind ?? 'mite', { d, hp: o.hp ?? 1e12, speed: o.speed ?? 0, armor: o.armor ?? 0, shield: o.shield ?? 0, off: o.off ?? 0, wave: o.wave });
}

export const coreOf = (f: FightTest): ElementCore => (f as unknown as { elementCore: ElementCore }).elementCore;
export const stateOf = (e: EnemyView): ElemState | null => (e as unknown as { el: ElemState | null }).el;
export const kOf = (el: ElementId): number => ELEMENT_IDS.indexOf(el);
/** The meter of element `el` on e (0 when the status is off). */
export function meterOf(e: EnemyView, el: ElementId): number { const st = stateOf(e), k = kOf(el); return st && st.mask & (1 << k) ? st.meter[k] : 0; }
/** The contributions of element `el` on e (tower ids, potency, depth, part of the meter, mechanics bits). */
export function contributionsOf(e: EnemyView, el: ElementId): { tower: number; potency: number; depth: number; amount: number; mask: number; land: number }[] {
  const st = stateOf(e), k = kOf(el), out: { tower: number; potency: number; depth: number; amount: number; mask: number; land: number }[] = [];
  if (!st) return out;
  for (let i = k * NC; i < (k + 1) * NC; i++) if (st.cTower[i] >= 0) out.push({ tower: st.cTower[i], potency: st.cPot[i], depth: st.cDepth[i], amount: st.cAmt[i], mask: st.cMask[i], land: st.cLand[i] });
  return out;
}
/** Runs fn with the element ctx of tower t (ElementCore.probe). */
export function probe(f: FightTest, t: TowerView, fn: (ctx: ElementCtx) => void, depth = 0, mechanic = ''): void {
  coreOf(f).probe(t as unknown as CoreTower, fn, depth, mechanic);
}

export function collect(f: FightTest, ticks: number): FightEvent[] {
  const out: FightEvent[] = [];
  for (let i = 0; i < ticks; i++) { f.step(); for (const e of f.drainEvents()) out.push({ ...e }); }
  return out;
}
export function skip(f: FightTest, ticks: number): void { for (let i = 0; i < ticks; i++) { f.step(); f.drainEvents(); } }
/** Elemental damage taken by enemy `id` in these events (hits of cause 'element'). */
export const elementDamage = (evs: readonly FightEvent[], id?: number) => evs.filter((e) => (e.type === 'hit' || e.type === 'crit') && e.cause === 'element' && (id === undefined || e.enemy === id)).reduce((a, e) => a + e.amount, 0);
export { ALL_MECHANICS, ALL_ELEMENTS };
