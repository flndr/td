// railgun+beam, Lock-on Slugs: "Every enemy a slug pierces gains Lock; a fully Locked enemy takes more from this tower."
// 3 mechanics (the gateway, Held Line, Focal Point). The Lock is the Beam mastery's: it fills over
// beam.lockTime and what it gives is scaled by beam.lockPower (both read from the sheet). The mastery's own Lock
// (beam.lock, the tag 'beam.lock') belongs to the tower's current target and fills with time on target; the Beam
// implementer's SHARED.md asks for a Lock of one's own for per-pierce Lock, kept in a tag of its own and filled at
// 1 / beam.lockTime per second of Lock: that is the tag below (drawn as the enemy's Lock, view 'lock').
import type { Ctx, Foe } from '../../contract';
import { defineMechanic, defineTag } from '../../registry';
import { LINE_W, mainSlug, pct, railOf, rangeTiles, roomForZone } from './shared';

/** This tower's per-pierce Lock on an enemy, 0..1 (1 = full). Kept railgun+beam.lockFade after the last add. */
export const RAIL_LOCK = defineTag({ id: 'railgun+beam.lock', perTower: true, view: 'lock' });
/** Full Lock's extra damage taken from this tower (a mark, under the one cap), kept as long as the Lock. */
const LOCK_MARK = defineTag({ id: 'railgun+beam.mark', perTower: true, role: 'mark' });
const FULL = 1 - 1e-9;

export function railLock(ctx: Ctx<any>, e: Foe): number { return ctx.tag(e, RAIL_LOCK); }
export function railLockFull(ctx: Ctx<any>, e: Foe): boolean { return ctx.tag(e, RAIL_LOCK) >= FULL; }

/** Adds `seconds` of Lock to e (full at beam.lockTime), keeps it railgun+beam.lockFade, and while it is full keeps
 *  the mark of +railgun+beam.lockDamage x beam.lockPower damage taken from this tower. */
export function addLock(ctx: Ctx<any>, e: Foe, seconds: number): void {
  if (!e.alive) return;
  const fade = ctx.stat('railgun+beam.lockFade');
  const v = Math.min(1, ctx.tag(e, RAIL_LOCK) + seconds / Math.max(0.05, ctx.stat('beam.lockTime')));
  ctx.setTag(e, RAIL_LOCK, v >= FULL ? 1 : v, fade);
  if (v >= FULL) ctx.setTag(e, LOCK_MARK, pct(ctx.stat('railgun+beam.lockDamage')) * pct(ctx.stat('beam.lockPower')), fade);
}

/** Lock-on Slugs (the gateway): "Each enemy a shot pierces gains {railgun+beam.lockPerPierce} of Lock; at {beam.lockTime} it is fully Locked and
 *  takes +{railgun+beam.lockDamage} damage from this tower, scaled by Lock strength ({beam.lockPower}). Lock fades
 *  {railgun+beam.lockFade} after the last pierce." Every enemy a slug hits gains lockPerPierce of Lock after the hit (so the
 *  hit that fills it is not yet boosted: "takes more from the NEXT shot"); the bonus is a mark of this tower, on
 *  every hit of this tower while the Lock is full, gone with the Lock. */
export const focus = defineMechanic({
  id: 'railgun+beam.focus',
  hooks: {
    hit(ctx, hit) { if (hit.shot) addLock(ctx, hit.enemy, ctx.stat('railgun+beam.lockPerPierce')); },
  },
});

/** Held Line: "After each shot the rails hold a beam on the same line for {railgun+beam.holdTime}, dealing {railgun+beam.holdDamage} of
 *  the shot's damage per second to everything on it and adding Lock (full at {beam.lockTime})." Each rail of each
 *  shot leaves a line zone (the rail's width, from its start to the end of range) for holdTime: holdDamage % of the
 *  rail's Shot.damage per second to every enemy on it (cause 'zone'), and Lock as a beam gives it, by the time held
 *  (an enemy on the line for all of holdTime gains that much Lock). */
/** Seconds between two ticks of a held line (its damage per second and its Lock are by the time held, so the tick
 *  only sets how finely they are dealt). Not a design number. */
const HOLD_TICK = 0.1;
export const held = defineMechanic({
  id: 'railgun+beam.held',
  makes: 'zone',
  hooks: {
    land(ctx, L) {
      if (L.shot.delivery !== 'line') return;
      const dps = L.shot.damage * pct(ctx.stat('railgun+beam.holdDamage'));
      const r = railOf(ctx, L.shot);
      roomForZone(ctx);
      ctx.zone({ kind: 'live', look: 'railgun+beam.held', x: r.x0, y: r.y0, x1: r.x1, y1: r.y1, r: LINE_W, seconds: ctx.stat('railgun+beam.holdTime'), dps, every: HOLD_TICK });
    },
    inZone(ctx, _z, e, dt) { addLock(ctx, e, dt); },
  },
});

/** Focal Point: "Every shot is aimed through the same lead enemy until it dies." The first target the tower takes
 *  becomes the lead; every shot is aimed through it while it lives and is in range (it wins over Lead Solution:
 *  order -30, the trade-off says the tower no longer picks the line through the most enemies). When it dies or
 *  leaves range, the next target the tower takes is the new lead. */
export const focalPoint = defineMechanic<{ lead: Foe | null; id: number }>({
  id: 'railgun+beam.focalPoint',
  order: -30,
  state: () => ({ lead: null, id: -1 }),
  hooks: {
    aim(ctx) {
      const st = ctx.state, e = st.lead, t = ctx.tower;
      if (e && e.alive && e.id === st.id && Math.hypot(e.x - t.x, e.y - t.y) <= rangeTiles(ctx) + e.r) return e;
      st.lead = null; st.id = -1;
      return undefined;
    },
    fire(ctx, shot) {
      const st = ctx.state;
      if (!st.lead && shot.target && mainSlug(ctx, shot)) { st.lead = shot.target; st.id = shot.target.id; }
    },
  },
});

export const BEAM = [focus, held, focalPoint];
