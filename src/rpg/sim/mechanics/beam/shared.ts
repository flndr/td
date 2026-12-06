// Small helpers every Beam mechanic uses. Not part of the shared API (that is ./lock.ts and SHARED.md).
import type { Ctx, Foe, Meter, RetargetReason, Shot, TowerView } from '../../contract';
import { units } from '../../registry';

/**
 * A meter (focus, lock) that a mechanic owns on the tower. The core zeroes every tower meter whenever the sheet is
 * replaced (a node bought, and every level-up), so the owner keeps the true value in its state and only takes the
 * tower's value back when SOMEONE ELSE wrote it (a pairing's push) while the sheet stayed the same.
 */
export interface Kept { v: number; wrote: number; sheet: unknown }

export function kept(): Kept { return { v: 0, wrote: 0, sheet: null }; }

/** Reads back a push by another mechanic (value as a 0..1 fraction of `scale`). Call first in the owner's tick. */
export function reconcile(ctx: Ctx<any>, m: Meter, k: Kept, scale = 1): void {
  const now = (ctx.tower as unknown as Record<Meter, number>)[m];
  if (ctx.tower.sheet === k.sheet && Math.abs(now - k.wrote) > 1e-9) k.v = now * scale;
  k.sheet = ctx.tower.sheet;
}

/** Writes the owner's value to the tower meter (as a 0..1 fraction of `scale`). */
export function publish(ctx: Ctx<any>, m: Meter, k: Kept, scale = 1): void {
  const f = scale > 0 ? Math.max(0, Math.min(1, k.v / scale)) : 0;
  ctx.meter(m, f);
  k.wrote = f;
}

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

/** The beam's live damage per second, as the last attack carried it (focus and every live multiplier included).
 *  Mechanics that need it call noteShot in a fire hook. */
const DPS = new WeakMap<TowerView, number>();
export function noteShot(ctx: Ctx<any>, shot: Shot): void {
  if (shot.cause !== 'attack') return;
  const perTick = ctx.tower.weapon === 'beam' ? Math.max(1, ctx.stat('rate')) : 1;
  DPS.set(ctx.tower, shot.damage * perTick);
}
export function beamDps(ctx: Ctx<any>): number {
  return DPS.get(ctx.tower) ?? ctx.s.damage * (1 + (ctx.tower.focus > 0 ? ctx.tower.focus * ctx.stat('beam.focusMax') / 100 : 0));
}
/** Range of the tower in tiles from its sheet (live range modifiers are not visible to mechanics). */
export function rangeTiles(ctx: Ctx<any>): number { return units(Math.min(30, ctx.stat('range'))); }
