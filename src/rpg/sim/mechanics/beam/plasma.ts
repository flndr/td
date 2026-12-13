// beam+plasma, Plasma Beam: "The enemy the beam burns drips plasma: a field travels with it and hurts the enemies
// walking beside it." 3 mechanics (the gateway, Plasma Trail, Disruptor Beam). The fields are Plasma's LENT fields,
// laid with lendField() of mechanics/plasma/shared.ts (its owner's): radius {plasma.lendRadius}, {plasma.lendShare}
// of the beam's damage a second, x{plasma.lendShield} against shields whatever the tower's own (the Beam's x2), the
// stacking rule (a tower's strongest field counts on an enemy, from at most two towers), paid by plasma.lend (the
// second weapon's damage). This pairing's own rule says where the fields lie (on the target, behind it), so they
// pass `free` (the lead's ruling: no "one every 0.5 s" guard for a field that rides on the Beam's target).
//
// "The beam's damage": its damage a second WITHOUT focus (the sheet's Damage, as Charged Beam and Piercing Beam
// read it): a field's damage is fixed when it is laid, and the riding field is laid again only when that changes.
import type { Ctx, Foe, Zone } from '../../contract';
import { defineMechanic } from '../../registry';
import { lendField } from '../plasma/shared';
import { focusFull } from './primary';
import { live, ref, type Ref } from './shared';

const DRIP = 'beam+plasma.drip';
const TRAIL = 'beam+plasma.trail';
/** How long a riding field is laid for: it lasts while the beam holds its target and is ended when the beam leaves
 *  it (or ends by itself when the target dies). An implementation number, not a design one. */
const RIDE_SECONDS = 3600;

interface DripSt { ride: Zone | null; on: Ref | null; dmg: number; trailAt: number }

/** Plasma Beam (the gateway): "A plasma field of radius {plasma.lendRadius} rides on the beam's target: every enemy
 *  in it takes {plasma.lendShare} of the beam's damage a second (without focus) ... Where the target dies the field
 *  lies {plasma.lendTime}." While the tower has a target, a lent field follows it; a new target (or a new Damage on
 *  the sheet) gets a new field, and the old one ends where it is. When the target dies under it, a field of the same
 *  strength lies where it fell for {plasma.lendTime}. With Plasma Trail (a switch read here) the target also drops a
 *  field like it every {beam+plasma.trailEvery}, each lying {beam+plasma.trailTime} where it fell. One mechanic lays
 *  them all; fields beyond the core's zones per tower are dropped (and counted) by the core. */
export const drip = defineMechanic<DripSt>({
  id: DRIP,
  state: () => ({ ride: null, on: null, dmg: 0, trailAt: -1 }),
  hooks: {
    tick(ctx) {
      const st = ctx.state, t = ctx.target, dmg = ctx.s.damage;
      const was = live(st.on);
      if (st.ride && st.on && !was) died(ctx, st);   // the target died (or hid) under its field: seen before the core ends it
      const held = t && was === t && st.ride && st.ride.until > ctx.time && st.dmg === dmg;
      if (!held) {
        if (st.ride && st.ride.until > ctx.time) st.ride.end();
        st.ride = null; st.on = null;
        if (t && dmg > 0) {
          st.ride = lendField(ctx, t.x, t.y, dmg, { follow: t, seconds: RIDE_SECONDS, free: true, name: DRIP });
          st.on = ref(t); st.dmg = dmg;
        }
      }
      if (!t) { st.trailAt = -1; return; }
      if (!ctx.has(TRAIL)) return;
      if (st.trailAt < 0) st.trailAt = ctx.time + ctx.stat('beam+plasma.trailEvery');
      if (ctx.time + 1e-9 < st.trailAt) return;
      st.trailAt = ctx.time + ctx.stat('beam+plasma.trailEvery');
      lendField(ctx, t.x, t.y, dmg, { seconds: ctx.stat('beam+plasma.trailTime'), free: true, name: TRAIL });
    },
    expire(ctx, thing, why) { if (why === 'died' && thing === ctx.state.ride) died(ctx, ctx.state); },
    off(ctx) { const st = ctx.state; if (st.ride && st.ride.until > ctx.time) st.ride.end(); st.ride = null; st.on = null; },
  },
});

/** The riding field's target is gone: if it died, a field of the same strength lies where it fell for
 *  {plasma.lendTime} (a target that only hid takes its field with it: nothing is left). Whichever of the tick and
 *  the core's end of the zone sees it first. */
function died(ctx: Ctx<DripSt>, st: DripSt): void {
  const z = st.ride, on = st.on;
  st.ride = null; st.on = null;
  if (!z || !on) return;
  const dead = !on.e.alive || on.e.id !== on.id;
  if (z.until > ctx.time) z.end();
  if (dead) lendField(ctx, z.x, z.y, st.dmg, { free: true, name: DRIP });
}

/** Plasma Trail: "The beam's target drops a field like the one it carries every {beam+plasma.trailEvery}, each lying
 *  {beam+plasma.trailTime} where it fell." A switch: the gateway lays them (above), from the first
 *  {beam+plasma.trailEvery} on a target. Its trade-off (focus cap x0.75) is the synergy's mod. */
export const trail = defineMechanic({ id: TRAIL, hooks: {} });

/** Disruptor Beam: "At full focus the beam's target is Disrupted while the beam holds it: its shield cannot regrow,
 *  and it stays down {beam+plasma.disrupt} after the beam leaves it." Every tick at full focus the target is
 *  Disrupted for {beam+plasma.disrupt}, at least two ticks (so that it holds from one tick to the next); the
 *  longer wins (ctx.disrupt). */
export const disruptor = defineMechanic({
  id: 'beam+plasma.disruptor',
  hooks: {
    tick(ctx) {
      const t: Foe | null = ctx.target;
      if (!t || !focusFull(ctx)) return;
      ctx.disrupt?.(t, Math.max(2 * ctx.dt, ctx.stat('beam+plasma.disrupt')));
    },
  },
});

export const PLASMA = [drip, trail, disruptor];
