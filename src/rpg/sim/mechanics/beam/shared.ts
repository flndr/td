// Small helpers every Beam mechanic uses. Not part of the shared API (that is ./lock.ts and SHARED.md).
import type { Ctx, Foe, Meter, TowerView } from '../../contract';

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
export function registry<S>(): { get(t: TowerView): S | undefined; set(t: TowerView, s: S): void; drop(t: TowerView): void } {
  const map = new WeakMap<TowerView, S>();
  return { get: (t) => map.get(t), set: (t, s) => { map.set(t, s); }, drop: (t) => { map.delete(t); } };
}

/** An enemy reference that survives pooling: the core reuses enemy objects, so compare the id too. */
export interface Ref { e: Foe; id: number }
export function ref(e: Foe): Ref { return { e, id: e.id }; }
export function live(r: Ref | null | undefined): Foe | null { return r && r.e.alive && r.e.id === r.id ? r.e : null; }
