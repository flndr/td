// The Gunner's own tree p:gunner: Spin-Up, Twin Feed, Ricochet, Armour-Piercing Rounds, Stun Rounds, Shredder,
// Weak Point, Kill Order, Steady Shot. Owner: the Gunner mechanic implementer.
import type { Foe } from '../../contract';
import { defineMechanic, units } from '../../registry';
import { SHRED, STAGGER_HITS, WEAK_HITS, counts, pct } from './shared';

/**
 * Spin-Up (Rapid Fire node, granted again by the Gatling keystone).
 * "While the tower fires without a pause, its fire rate climbs over {gunner.spinTime} to +{gunner.spinMax}. It
 * spins down after {gunner.spinGrace} without a target."
 * Reading: the climb is linear while the tower has a target (a change of target is no pause). After spinGrace
 * without a target it spins down at the same pace it climbed (a Gatling's barrels run down, they do not stop dead).
 * The meter is ctx.tower.spin (shared, see contract.ts): read, grown and written back each tick, so a pairing's push
 * carries on from there; the core keeps it over a new sheet while this mechanic stays on.
 */
export const spinUp = defineMechanic<{ idle: number }>({
  id: 'gunner.spinUp',
  state: () => ({ idle: 0 }),
  hooks: {
    tick(ctx) {
      const st = ctx.state;
      let v = ctx.tower.spin;
      const step = ctx.dt / Math.max(ctx.dt, ctx.stat('gunner.spinTime'));
      if (ctx.tower.activity !== 'idle') { st.idle = 0; v = Math.min(1, v + step); }
      else { st.idle += ctx.dt; if (st.idle > ctx.stat('gunner.spinGrace')) v = Math.max(0, v - step); }
      ctx.meter('spin', v);
    },
    modify(ctx, live) { live.rate *= 1 + pct(ctx.stat('gunner.spinMax')) * ctx.tower.spin; },
    off(ctx) { ctx.meter('spin', 0); },
  },
});

/**
 * Twin Feed: "Every {gunner.twinEvery}th shot fires a second bullet at the same target."
 * Counts the tower's own shots (cause 'attack'); the second bullet is a repeat of the attack at the same enemy,
 * and as a repeat it never counts itself (makes 'repeat').
 */
export const twinFeed = defineMechanic<{ n: number }>({
  id: 'gunner.twinFeed',
  state: () => ({ n: 0 }),
  makes: 'repeat',
  hooks: {
    fire(ctx, shot) {
      if (shot.cause !== 'attack') return;
      const every = ctx.stat('gunner.twinEvery');
      if (++ctx.state.n < every) return;
      ctx.state.n = 0;
      ctx.repeat({ target: shot.target });
    },
  },
});

/**
 * Ricochet: "A bullet that kills its target flies on to the nearest enemy within {gunner.ricochetReach}, up to
 * {gunner.ricochets} times."
 * The core's carry does the flying on (Shot.carry with its own reach, carryReach), at full damage (the text names no
 * loss). The core carries after every kill in flight, pierced enemies included, which is what Penetrator Rounds
 * (gunner+railgun) asks ("every enemy pierced counts as hit ... for Ricochet").
 */
export const ricochet = defineMechanic({
  id: 'gunner.ricochet',
  hooks: {
    fire(ctx, shot) {
      if (shot.delivery !== 'projectile') return;
      shot.carry = Math.max(shot.carry, ctx.stat('gunner.ricochets'));
      shot.carryReach = units(ctx.stat('gunner.ricochetReach'));
    },
  },
});

/** Armour-Piercing Rounds: "Shots ignore {gunner.armorPen} of the target's armour." Every shot of the tower
 *  (repeats too), not its explosions or lightning. */
export const armorPen = defineMechanic({
  id: 'gunner.armorPen',
  hooks: {
    modify(ctx, live) { live.armorIgnore += pct(ctx.stat('gunner.armorPen')); },
  },
});

/** Stun Rounds: "Every {gunner.staggerEvery}th hit on the same enemy stuns it for {gunner.staggerTime}."
 *  Hits of the tower's attacks and repeats; the count on an enemy is forgotten 4 s after its last hit (the tag's
 *  default), and goes on through the enemy's stun immunity (the stun is then simply refused by the core). */
export const stagger = defineMechanic({
  id: 'gunner.stagger',
  hooks: {
    hit(ctx, hit) {
      if (hit.killed || !counts(ctx, hit)) return;
      const n = ctx.addTag(hit.enemy, STAGGER_HITS, 1);
      if (n < ctx.stat('gunner.staggerEvery')) return;
      ctx.setTag(hit.enemy, STAGGER_HITS, 0);
      ctx.stun(hit.enemy, ctx.stat('gunner.staggerTime'));
    },
  },
});

/** Shredder: "Each hit strips {gunner.shred} of the target's armour for {gunner.shredTime}, up to {gunner.shredMax}."
 *  Reading: one shred value per enemy shared by every Gunner (it is the enemy's armour), each hit adds and
 *  renews it for shredTime; a tower never pushes it above its own shredMax. The core caps all shred at 75%. */
export const shred = defineMechanic({
  id: 'gunner.shred',
  hooks: {
    hit(ctx, hit) {
      if (hit.killed || !counts(ctx, hit)) return;
      const max = pct(ctx.stat('gunner.shredMax'));
      const now = ctx.tag(hit.enemy, SHRED);
      ctx.setTag(hit.enemy, SHRED, Math.max(now, Math.min(max, now + pct(ctx.stat('gunner.shred')))), ctx.stat('gunner.shredTime'));
    },
  },
});

/** Weak Point: "Every {gunner.weakEvery}th hit on the same enemy is a critical hit." Counted before the crit roll,
 *  so the Nth hit is forced; other crits do not reset the count. */
export const weakPoint = defineMechanic({
  id: 'gunner.weakPoint',
  hooks: {
    preHit(ctx, hit) {
      if (!counts(ctx, hit)) return;
      const n = ctx.addTag(hit.enemy, WEAK_HITS, 1);
      if (n < ctx.stat('gunner.weakEvery')) return;
      ctx.setTag(hit.enemy, WEAK_HITS, 0);
      hit.forceCrit = true;
    },
  },
});

/**
 * Kill Order: "The tower aims at the enemy with the most health in range and deals it +{gunner.priority} damage."
 * Most health = health + shield. The bonus is the hit's amp (extra damage taken from this tower, under the core's
 * one cap) on hits of the tower's attacks on the enemy it aims at. With Fixation (gunner+beam) the tower keeps
 * a target it holds while it stays in range, as that keystone says.
 */
export const killOrder = defineMechanic({
  id: 'gunner.killOrder',
  hooks: {
    aim(ctx, current) {
      const list = ctx.inRange();
      let best: Foe | null = null, most = -1, keep = false;
      for (const e of list) {
        if (e === current) keep = true;
        const v = e.hp + e.shield;
        if (v > most) { most = v; best = e; }
      }
      if (keep && current && ctx.has('gunner+beam.fixation')) return current;
      return best ?? undefined;
    },
    preHit(ctx, hit) {
      if (hit.enemy === ctx.target) hit.amp += pct(ctx.stat('gunner.priority'));
    },
  },
});

/** Steady Shot (Sniper): "The first shot at each new target is always a critical hit." Reading: the first shot of
 *  the tower's own fire after its target changed (repeats are not "the first shot"). */
export const steadyShot = defineMechanic<{ last: number }>({
  id: 'gunner.steadyShot',
  state: () => ({ last: -1 }),
  hooks: {
    fire(ctx, shot) {
      if (shot.cause !== 'attack' || !shot.target) return;
      if (shot.target.id !== ctx.state.last) shot.forceCrit = true;
      ctx.state.last = shot.target.id;
    },
  },
});

export const PRIMARY = [spinUp, twinFeed, ricochet, armorPen, stagger, shred, weakPoint, killOrder, steadyShot];
