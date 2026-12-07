// Small helpers every Beam mechanic uses. Not part of the shared API (that is ./lock.ts and SHARED.md).
import type { Ctx, Foe, Live, RetargetReason, TowerView } from '../../contract';
import { units } from '../../registry';

/** A per-tower registry so that the Beam's own mechanics can reach each other's state (same tower). */
export function registry<S>(): { get(t: TowerView): S | undefined; has(t: TowerView): boolean; set(t: TowerView, s: S): void; drop(t: TowerView): void } {
  const map = new WeakMap<TowerView, S>();
  return { get: (t) => map.get(t), has: (t) => map.has(t), set: (t, s) => { map.set(t, s); }, drop: (t) => { map.delete(t); } };
}

/** An enemy reference that survives pooling: the core reuses enemy objects, so compare the id too. */
export interface Ref { e: Foe; id: number }
export function ref(e: Foe): Ref { return { e, id: e.id }; }
export function live(r: Ref | null | undefined): Foe | null { return r && r.e.alive && r.e.id === r.id ? r.e : null; }

/** A retarget that leaves a target: from a living one, or from one that died (the core passes from = null then).
 *  From no target (idle) to a new one is not a leave: what was kept when it left stays. */
export function leaving(from: Foe | null, why: RetargetReason): boolean { return !!from || why === 'died'; }

/**
 * The beam's live damage per second and live tick rate, as this tick's live modifiers make them (focus, wind-up,
 * Overfocus ... included). Mechanics that need them call noteLive from a `modify` hook that runs after every other
 * (`orders: { modify: LATE }`), so the multipliers are complete.
 */
interface LiveBeam { dps: number; rate: number }
const LIVE = new WeakMap<TowerView, LiveBeam>();
/** Hook order for noteLive: after every other modify hook (an ordering value, not a design number). */
export const LATE = 1000;
export function noteLive(ctx: Ctx<any>, l: Live): void {
  let v = LIVE.get(ctx.tower);
  if (!v) { v = { dps: 0, rate: 0 }; LIVE.set(ctx.tower, v); }
  v.dps = ctx.s.damage * l.damage;
  v.rate = Math.max(0.1, ctx.stat('rate') * l.rate);
}
export function beamDps(ctx: Ctx<any>): number { return LIVE.get(ctx.tower)?.dps ?? ctx.s.damage; }
/** Beam ticks a second right now (the core caps fire rate itself; this is only for "1 / rate seconds of contact"). */
export function beamRate(ctx: Ctx<any>): number { return LIVE.get(ctx.tower)?.rate ?? Math.max(0.1, ctx.stat('rate')); }

/** The tick rate the Beam is built on: WeaponDef.base.rate of the Beam (data/weapons/beam.ts; a test checks they
 *  agree). A Pulsed Laser pulse replaces this many ticks per second of the beam it stores. */
export const BASE_TICKS = 10;

/** The tower's live range in tiles. */
export function rangeTiles(ctx: Ctx<any>): number { return ctx.range ?? units(ctx.stat('range')); }
