// The Beam's primary tree p:beam: Heat (beam.focus, the ramp), Spread (Spill), and the three forms: Sweeping Laser
// (width), Pulsed Laser (stored energy in single hits, with its bonus pulse, the Capacitor), Focused Laser.
// The core fires the beam: `rate` ticks a second, each dealing damage / rate to the target (so a tick's
// shot.damage x rate is the beam's live damage per second, focus included).
//
// Causes used here (they decide which on-hit mechanics see what, rule 2):
// - the beam's own ticks: 'attack' (the core's);
// - Spill and Sweeping Laser: 'effect', named 'beam.spill' / 'beam.sweepingLaser' (beam contact, not an
//   explosion: Cannon-mastery mechanics that listen to explosions must not fire ten times a second);
// - Capacitor pulses: 'discharge' (stored energy released on one enemy), named 'beam.capacitor'. Pulsed Laser's
//   heavy ticks stay 'attack' and carry the shot flag 'beam.pulse'. isPulse() tells both apart from the rest.
import { ST_HIDDEN, type Ctx, type Foe, type Hit, type Link, type Tag } from '../../contract';
import { defineMechanic, defineTag, shotFlag, units } from '../../registry';
import { LIMITS } from '../../rules';
import { LATE, beamDps, beamRate, leaving, noteLive, rangeTiles, registry } from './shared';

/* ---------------------------------------------------------------- focus state, shared by the Beam's mechanics */

interface FocusSt {
  /** Focus bonus in % of damage. The meter (ctx.tower.focus) is v / focusMax. */
  v: number;
  before: number;
}
const FOCUS = registry<FocusSt>();
const FULL = 1 - 1e-9;

/** The focus bonus in % (0 when the tower has no focus: revoked by Bolt Storm or Endless Line). */
export function focusPct(ctx: Ctx<any>): number { return FOCUS.get(ctx.tower)?.v ?? 0; }
/** Focus as a share of its cap, 0..1. */
export function focusFrac(ctx: Ctx<any>): number { return ctx.tower.focus; }
export function focusFull(ctx: Ctx<any>): boolean { return FOCUS.has(ctx.tower) && ctx.tower.focus >= FULL; }
/** Focus just before the last target switch (in %). */
export function focusBefore(ctx: Ctx<any>): number { return FOCUS.get(ctx.tower)?.before ?? 0; }
/** Sets the focus bonus (in %, capped by focusMax). Pairings of this folder use it (Focus Relay, Boosted Discharge). */
export function setFocusPct(ctx: Ctx<any>, pct: number): void {
  const st = FOCUS.get(ctx.tower);
  if (!st) return;
  st.v = Math.max(0, Math.min(ctx.stat('beam.focusMax'), pct));
  writeFocus(ctx, st);
}
function writeFocus(ctx: Ctx<any>, st: FocusSt): void {
  const max = ctx.stat('beam.focusMax');
  ctx.meter('focus', max > 0 ? st.v / max : 0);
}

/** Pulses: a Capacitor pulse, or a heavy tick of Pulsed Laser. */
export const PULSE = shotFlag('beam.pulse');
export function isPulse(ctx: Ctx<any>, hit: Hit): boolean {
  return (hit.cause === 'discharge' && hit.name === 'beam.capacitor') || (hit.cause === 'attack' && ctx.flagged(hit.shot, PULSE));
}
/** A beam tick on the tower's target (not an enemy it pierces). */
export function isMainTick(ctx: Ctx<any>, hit: Hit): boolean {
  return hit.cause === 'attack' && hit.pierced === 0 && !!hit.shot && hit.enemy === ctx.target;
}
/** Beam contact: a tick (target or pierced), a spill or a sweep hit. */
export function isContact(hit: Hit): boolean {
  return hit.cause === 'attack' || (hit.cause === 'effect' && (hit.name === 'beam.spill' || hit.name === 'beam.sweepingLaser'));
}

/* ---------------------------------------------------------------- Focus */

/** "While the beam stays on one target its damage rises by {beam.focusRate} (a second), up to +{beam.focusMax}.
 *  Switching target resets it." It climbs while the tower has a target; any switch (died, left, switched) resets
 *  it here, and Afterglow, Focus Relay ... give some back afterwards. */
export const focus = defineMechanic<FocusSt>({
  id: 'beam.focus',
  order: -10,
  state: () => ({ v: 0, before: 0 }),
  hooks: {
    on(ctx) { FOCUS.set(ctx.tower, ctx.state); },
    off(ctx) { FOCUS.drop(ctx.tower); },
    tick(ctx) {
      const st = ctx.state;
      const max = ctx.stat('beam.focusMax');
      if (ctx.target) st.v += ctx.stat('beam.focusRate') * ctx.dt;
      st.v = Math.max(0, Math.min(max, st.v));
      if (max > 0 && st.v >= max * FULL) st.v = max;
      writeFocus(ctx, st);
    },
    modify(ctx, live) { live.damage *= 1 + ctx.state.v / 100; },
    retarget(ctx, from, _to, why) {
      const st = ctx.state;
      if (!leaving(from, why)) return;
      st.before = st.v;
      st.v = 0;
      writeFocus(ctx, st);
    },
  },
});

/** Afterglow: "When the target dies, hides or leaves range, the next target starts with {beam.focusKeep} of the
 *  focus." The root grants it (half, since 12 December 2026). Not on a plain switch (the targeting mode choosing
 *  another enemy). A target that hides (a Phantom's cloak) is lost like one that leaves: the core reports that switch
 *  as 'switched' from a living target that now carries ST_HIDDEN. */
export function hid(from: Foe | null): boolean {
  if (!from || !from.alive) return false;
  // EnemyView.status is refreshed while enemies move, before their abilities run: on the very tick a cloak starts the
  // bit is not set yet, so the fight's own flag is read too (the core's enemy objects carry `hidden`; asked of ENGINE:
  // set ST_HIDDEN when the cloak changes, then this second read can go).
  return (from.status & ST_HIDDEN) !== 0 || !!(from as { readonly hidden?: number }).hidden;
}
export const afterglow = defineMechanic({
  id: 'beam.afterglow',
  order: -9,
  hooks: {
    retarget(ctx, from, _to, why) {
      if (!leaving(from, why) || (why === 'switched' && !hid(from))) return;
      setFocusPct(ctx, focusBefore(ctx) * ctx.stat('beam.focusKeep') / 100);
    },
  },
});

/** Focused Laser: "focus builds at {beam.focusRate} up to +{beam.focusMax} (the node's stat changes), but a new
 *  target always starts from zero." Runs after everything that gives focus back on a switch (Afterglow is revoked
 *  by the keystone anyway; Focus Relay is not, and loses here: "always"). The narrow white-hot look is the shot's. */
export const focusedLaser = defineMechanic({
  id: 'beam.focusedLaser',
  order: 50,
  hooks: {
    fire(_ctx, shot) { if (shot.cause === 'attack' && !shot.look) shot.look = 'beam.focusedLaser'; },
    retarget(ctx, from, _to, why) { if (leaving(from, why)) setFocusPct(ctx, 0); },
  },
});

/** Exposed: "At full focus the target is Exposed: it takes +{beam.exposeAmp} damage from every tower." A shared
 *  exposed tag (the strongest Beam's value, not summed over Beams), refreshed while focus stays full. */
const EXPOSED: Tag = defineTag({ id: 'beam.exposed', perTower: false, role: 'exposed', keep: 0.25 });
export const exposed = defineMechanic({
  id: 'beam.exposed',
  hooks: {
    tick(ctx) {
      const t = ctx.target;
      if (!t || !focusFull(ctx)) return;
      const amp = ctx.stat('beam.exposeAmp') / 100;
      if (amp > 0) ctx.setTag(t, EXPOSED, Math.max(amp, ctx.tag(t, EXPOSED)));   // keep 0.25 s: lingers after focus drops (implementation)
    },
  },
});

/** Hot Spot: "Crit chance rises with focus, up to +{beam.focusCrit} at full focus" (linear in the focus share). */
export const hotSpot = defineMechanic({
  id: 'beam.hotSpot',
  hooks: {
    modify(ctx, live) { live.crit += (ctx.stat('beam.focusCrit') / 100) * focusFrac(ctx); },
  },
});

/** How far the beam holds a target it already has: its range, plus missile.seekReach with Homing Beam
 *  (beam+missile.pursuit). */
export function holdReach(ctx: Ctx<any>): number {
  return rangeTiles(ctx) + (ctx.has('beam+missile.pursuit') ? units(ctx.stat('missile.seekReach')) : 0);
}
export function within(ctx: Ctx<any>, e: Foe, r: number): boolean {
  return Math.hypot(e.x - ctx.tower.x, e.y - ctx.tower.y) <= r + e.r;
}

/* ---------------------------------------------------------------- Sweep */

/** Spill: "The {beam.spillTargets} enemies nearest the target, within {beam.spillRadius} of it, take
 *  {beam.spillShare} of the beam's damage." Each tick on the target spills that share of the tick (focus included;
 *  no crit) on the nearest others within the radius, at most spillTargets of them (ruling 5: the cap). */
export const spill = defineMechanic({
  id: 'beam.spill',
  makes: 'effect',
  hooks: {
    hit(ctx, hit) {
      if (!isMainTick(ctx, hit)) return;
      const amount = hit.shot!.damage * ctx.stat('beam.spillShare') / 100;
      const cap = Math.floor(ctx.stat('beam.spillTargets'));
      if (amount <= 0 || cap <= 0) return;
      const near = ctx.near(hit.x, hit.y, units(ctx.stat('beam.spillRadius')), hit.enemy);
      for (const o of near.length > cap ? nearestN(near, hit.x, hit.y, cap) : near) ctx.damage(o, amount, { cause: 'effect', name: 'beam.spill' });
    },
  },
});

/** Scorch: "Every enemy the beam or its spill touches burns for {beam.burnShare} of the beam's damage per second
 *  for {beam.burnTime}." Read: burnShare of the beam's live damage per second (focus included), renewed at every
 *  touch (one burn per enemy: the core keeps the stronger and the longer). Sweep hits are beam contact too. */
export const scorch = defineMechanic({
  id: 'beam.scorch',
  orders: { modify: LATE },
  makes: 'dot',
  listens: ['attack', 'effect'],
  hooks: {
    modify(ctx, l) { noteLive(ctx, l); },
    hit(ctx, hit) {
      if (!isContact(hit)) return;
      const dps = beamDps(ctx) * ctx.stat('beam.burnShare') / 100;
      ctx.burn(hit.enemy, dps, ctx.stat('beam.burnTime'), 'beam.scorch');
    },
  },
});

/** Sweeping Laser: "up to {beam.sweepTargets} more enemies within {beam.sweepRadius} of the target take its full
 *  damage, focus included." Each tick on the target also strikes the nearest others in the radius for the same
 *  tick (crits rolled), drawn as beams of their own. Spill spreads around the main target only. */
export const sweepingLaser = defineMechanic<{ links: Map<number, Link> }>({
  id: 'beam.sweepingLaser',
  makes: 'effect',
  state: () => ({ links: new Map() }),
  hooks: {
    hit(ctx, hit) {
      if (!isMainTick(ctx, hit)) return;
      const n = Math.floor(ctx.stat('beam.sweepTargets'));
      if (n <= 0) return;
      // seen: each fan beam aims at its enemy, so never at a hidden one (Spread is an area share and still reaches them)
      const near = ctx.near(hit.x, hit.y, units(ctx.stat('beam.sweepRadius')), hit.enemy, true);
      const pick = nearestN(near, hit.x, hit.y, n);
      const links = ctx.state.links;
      for (const [id, l] of links) if (l.until < ctx.time) links.delete(id);
      for (const o of pick) {
        ctx.damage(o, hit.shot!.damage, { cause: 'effect', crit: 'roll', name: 'beam.sweepingLaser' });
        const l = links.get(o.id);
        if (l && l.until >= ctx.time) { l.until = ctx.time + 0.2; l.power = focusFrac(ctx); }
        else links.set(o.id, ctx.link({ kind: 'beam', look: 'beam.sweepingLaser', a: null, b: o, seconds: 0.2, width: 0.08 }));
      }
    },
  },
});

/** The n enemies of `list` nearest to (x, y), nearest first (a small selection, no sort of the whole list). */
export function nearestN(list: readonly Foe[], x: number, y: number, n: number): Foe[] {
  const out: Foe[] = [];
  const d: number[] = [];
  for (const o of list) {
    const dd = Math.hypot(o.x - x, o.y - y);
    let k = out.length;
    while (k > 0 && d[k - 1] > dd) k--;
    if (k >= n) continue;
    out.splice(k, 0, o); d.splice(k, 0, dd);
    if (out.length > n) { out.pop(); d.pop(); }
  }
  return out;
}

/* ---------------------------------------------------------------- Pulse */

/** Capacitor: "Every {beam.pulseInterval} the beam releases a pulse: one hit worth {beam.pulseShare} of its damage
 *  per second. Pulses can crit." The capacitor charges while the beam is on a target (the meter 'charge' shows it)
 *  and releases on that target: cause 'discharge', crit rolled, the beam's live damage per second x pulseShare. */
export const capacitor = defineMechanic<{ t: number }>({
  id: 'beam.capacitor',
  orders: { modify: LATE },
  makes: 'discharge',
  state: () => ({ t: 0 }),
  hooks: {
    modify(ctx, l) { noteLive(ctx, l); },
    tick(ctx) {
      const st = ctx.state;
      const every = Math.max(0.1, ctx.stat('beam.pulseInterval'));
      const t = ctx.target;
      if (t) st.t += ctx.dt;
      if (t && st.t >= every) {
        st.t -= every;
        ctx.damage(t, beamDps(ctx) * ctx.stat('beam.pulseShare') / 100, { crit: 'roll', name: 'beam.capacitor' });
        ctx.show(ctx.tower.x, ctx.tower.y, 0, t.x, t.y, t);
      }
      st.t = Math.min(st.t, every);
      if (!ctx.has('beam.pulsedLaser')) ctx.meter('charge', st.t / every);
    },
  },
});

/** Shock Pulse: "Pulses stun their target for {beam.staggerTime}" (after the boss rule). */
export const shockPulse = defineMechanic({
  id: 'beam.shockPulse',
  listens: ['attack', 'discharge'],
  hooks: {
    hit(ctx, hit) { if (isPulse(ctx, hit) && hit.pierced === 0) ctx.stun(hit.enemy, ctx.stat('beam.staggerTime')); },
  },
});

/** Overcharge: "When a pulse kills, {beam.overchargeShare} of the damage left over jumps to the nearest enemy
 *  within range; a jump that kills jumps on, up to {beam.overchargeJumps} jumps in all." Nearest within the tower's
 *  range of the kill; cause 'effect' named 'beam.overcharge' (so it never counts as a pulse). A jump that kills
 *  passes its own overkill on (the same share), while jumps are left: `again` lets this mechanic see its own jumps,
 *  and the jump number rides on the enemy it was sent to. */
export const overcharge = defineMechanic<{ sent: Map<number, number> }>({
  id: 'beam.overcharge',
  makes: 'effect',
  again: LIMITS.maxDepth - 1,      // the jump count below is the cap (beam.overchargeJumps)
  listens: ['attack', 'discharge', 'effect'],
  state: () => ({ sent: new Map() }),
  hooks: {
    kill(ctx, hit) {
      const sent = ctx.state.sent;
      let k: number;
      if (isPulse(ctx, hit)) k = 0;
      else if (hit.cause === 'effect' && hit.name === 'beam.overcharge') { k = sent.get(hit.enemy.id) ?? Infinity; sent.delete(hit.enemy.id); }
      else return;
      if (hit.overkill <= 0 || k >= Math.max(1, Math.floor(ctx.stat('beam.overchargeJumps')))) return;
      const n = ctx.nearest(hit.x, hit.y, rangeTiles(ctx), hit.enemy);
      if (!n) return;
      if (sent.size > 256) sent.clear();
      sent.set(n.id, k + 1);
      ctx.damage(n, hit.overkill * ctx.stat('beam.overchargeShare') / 100, { name: 'beam.overcharge' });
      ctx.show(hit.x, hit.y, 0, n.x, n.y, n);
    },
  },
});

/** Pulsed Laser: "The beam stores its energy and fires it in heavy pulses ({rate}), each one hit carrying everything
 *  stored since the last." The keystone's stat changes make the core fire 1 tick a second carrying damage / rate;
 *  here each tick is flagged as a pulse (Shock Pulse, Overcharge and the pairings' pulse effects apply to it) and
 *  the meter 'charge' shows the store filling. */
export const pulsedLaser = defineMechanic<{ last: number }>({
  id: 'beam.pulsedLaser',
  order: 10,
  orders: { modify: LATE },
  state: () => ({ last: 0 }),
  hooks: {
    fire(ctx, shot) {
      if (shot.cause !== 'attack') return;
      ctx.flag(shot, PULSE);
      shot.look = 'beam.pulsedLaser';
      shot.size = 1.6;               // drawing scale of a heavy pulse (visual only)
      ctx.state.last = ctx.time;
    },
    modify(ctx, l) { noteLive(ctx, l); },
    tick(ctx) {
      const rate = beamRate(ctx);
      ctx.meter('charge', ctx.target ? Math.min(1, (ctx.time - ctx.state.last) * rate) : 0);
    },
  },
});

export const PRIMARY_MECHANICS = [
  focus, afterglow, focusedLaser, exposed, hotSpot, spill, scorch, sweepingLaser, capacitor, shockPulse, overcharge, pulsedLaser,
];
