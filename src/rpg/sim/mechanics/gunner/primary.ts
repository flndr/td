// The Gunner's own tree p:gunner: Spin-Up, Twin Feed, Ricochet, Armour-Piercing Rounds, Stun Rounds, Shredder,
// Weak Point, Kill Order, Steady Shot. Owner: the Gunner mechanic implementer.
import type { Sheet } from '../../../contract';
import type { Foe } from '../../contract';
import { defineMechanic, units } from '../../registry';
import { SHRED, SHRED_SECONDS, STAGGER_HITS, WEAK_HITS, counts, pct } from './shared';

/** Spin-Up's text: "It spins down after 1 s without a target." (no stat in the data). */
const SPIN_GRACE = 1;

/**
 * Spin-Up (Rapid Fire node, granted again by the Gatling keystone).
 * "While the tower fires without a pause, its fire rate climbs over {gunner.spinTime} to +{gunner.spinMax}. It
 * spins down after 1 s without a target."
 * Reading: the climb is linear over spinTime while the tower has a target (a change of target is no pause). After
 * 1 s without a target it spins down at the same pace it climbed (a Gatling's barrels run down, they do not stop
 * dead). The meter is ctx.tower.spin (shared, see contract.ts): a value a pairing wrote since this mechanic's last
 * tick is taken over; the core zeroing it on a new sheet (a level-up, a node) is not (the private value carries on).
 */
export const spinUp = defineMechanic<{ v: number; idle: number; wrote: number; sheet: Sheet | null }>({
  id: 'gunner.spinUp',
  state: () => ({ v: 0, idle: 0, wrote: 0, sheet: null }),
  hooks: {
    tick(ctx) {
      const st = ctx.state;
      if (ctx.tower.sheet === st.sheet && Math.abs(ctx.tower.spin - st.wrote) > 1e-9) st.v = ctx.tower.spin;
      st.sheet = ctx.tower.sheet;
      const step = ctx.dt / Math.max(ctx.dt, ctx.stat('gunner.spinTime'));
      if (ctx.tower.activity !== 'idle') { st.idle = 0; st.v = Math.min(1, st.v + step); }
      else { st.idle += ctx.dt; if (st.idle > SPIN_GRACE) st.v = Math.max(0, st.v - step); }
      ctx.meter('spin', st.v);
      st.wrote = st.v;
    },
    modify(ctx, live) { live.rate *= 1 + pct(ctx.stat('gunner.spinMax')) * ctx.state.v; },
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
 * The core's carry (Shot.carry, reach) does the flying on, at full damage (the text names no loss). Shot.reach
 * is one number for carries and re-targets (Seeker Rounds), so the larger reach wins.
 * With Penetrator Rounds (gunner+railgun) an enemy the bullet pierces and kills also counts: a new bullet with
 * the hit's damage ricochets from it (cause 'projectile', so it never ricochets twice by itself: makes).
 */
export const ricochet = defineMechanic({
  id: 'gunner.ricochet',
  makes: 'projectile',
  hooks: {
    fire(ctx, shot) {
      if (shot.delivery !== 'projectile') return;
      shot.carry = Math.max(shot.carry, ctx.stat('gunner.ricochets'));
      shot.reach = Math.max(shot.reach, units(ctx.stat('gunner.ricochetReach')));
    },
    kill(ctx, hit) {
      if (hit.pierced === 0 || !counts(ctx, hit)) return;
      const n = ctx.stat('gunner.ricochets');
      const reach = units(ctx.stat('gunner.ricochetReach'));
      const next = ctx.nearest(hit.x, hit.y, reach, hit.enemy);
      if (n < 1 || !next) return;
      ctx.launch({
        kind: 'bullet', look: 'gunner.ricochet', x: hit.x, y: hit.y, target: next, damage: hit.amount,
        carry: n - 1, reach, crit: 'roll',
      });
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

/** Shredder: "Each hit strips {gunner.shred} of the target's armour for 3 s, up to {gunner.shredMax}."
 *  Reading: one shred value per enemy shared by every Gunner (it is the enemy's armour), each hit adds and
 *  renews it for 3 s; a tower never pushes it above its own shredMax. The core caps all shred at 75%. */
export const shred = defineMechanic({
  id: 'gunner.shred',
  hooks: {
    hit(ctx, hit) {
      if (hit.killed || !counts(ctx, hit)) return;
      const max = pct(ctx.stat('gunner.shredMax'));
      const now = ctx.tag(hit.enemy, SHRED);
      ctx.setTag(hit.enemy, SHRED, Math.max(now, Math.min(max, now + pct(ctx.stat('gunner.shred')))), SHRED_SECONDS);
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
