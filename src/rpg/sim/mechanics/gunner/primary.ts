// The Gunner's own tree p:gunner: Bounce (the Spread lane), Spin-Up, Ricochet, Glancing Fire (Gatling), Armour-Piercing Rounds
// and its Hard Core, Stun Rounds, Shredder, Weak Point, Kill Order, Steady Shot. Owner: the Gunner mechanic implementer.
import { ST_STUNNED, type Foe } from '../../contract';
import { defineMechanic, units } from '../../registry';
import { campaignWave } from '../../waves/index';
import { SHRED, SHRED_EXPOSED, WEAK_HITS, counts, pct } from './shared';

/**
 * Spin-Up (granted by the Gatling form and its Spin-Up upgrade).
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
 * Overflow (Coolant, a Gatling upgrade): "Bullets deal up to +{gunner.overflow} damage, growing with the spin to its
 * full amount at full spin."
 * Until 12 December 2026 it turned fire rate over the old cap (40 a second) into damage; the rhythm band now does
 * that for every Gunner (src/rpg/model/band.ts, the fight's liveRhythm), so Coolant's share became damage per bullet
 * at full spin: live damage x (1 + overflow x spin), the spin meter Spin-Up keeps (ctx.tower.spin).
 */
export const overflow = defineMechanic({
  id: 'gunner.overflow',
  hooks: {
    modify(ctx, live) { live.damage *= 1 + pct(ctx.stat('gunner.overflow')) * ctx.tower.spin; },
  },
});

/**
 * Bounce (the Spread lane): "After a hit, a bullet has a {gunner.bounce} chance to bounce on to the nearest enemy
 * within {gunner.ricochetReach}, keeping {gunner.glanceShare} of its damage. On a Gatling, whose bullets glance on
 * anyway, it is a chance of one more ricochet."
 * Rolled once per bullet when it is fired (not a proc: exact). Runs after Glancing Fire (order 2): where glancing
 * fire is on (Shot.carryOnHit), a success adds one carry to its count, under its share and its armour rule; else
 * the bullet gets one carry after its hit, at glanceShare of the damage.
 */
export const bounce = defineMechanic({
  id: 'gunner.bounce',
  order: 2,
  hooks: {
    fire(ctx, shot) {
      if (shot.delivery !== 'projectile') return;
      if (!ctx.chance(pct(ctx.stat('gunner.bounce')), true)) return;
      if (shot.carryOnHit) { shot.carry += 1; return; }
      shot.carry = Math.max(shot.carry, 1);
      shot.carryOnHit = true;
      shot.carryShare = pct(ctx.stat('gunner.glanceShare'));
      shot.carryReach = units(ctx.stat('gunner.ricochetReach'));
    },
  },
});

/**
 * Ricochet: "A bullet that kills its target, or finds it already dead, flies on to the nearest enemy within
 * {gunner.ricochetReach}, up to {gunner.ricochets} times."
 * The core's carry does the flying on after a kill (Shot.carry with its own reach, carryReach), at full damage (the
 * text names no loss). The core carries after every kill in flight, pierced enemies included, which is what
 * Piercing Rounds (gunner+railgun) asks ("every enemy pierced counts as hit ... for Ricochet").
 * "Finds it already dead": the core's re-target (Shot.retargets, reach) turns a bullet whose target died in flight
 * (killed by another tower: the mixed boards' target theft) to the nearest enemy around where it stood. Round 2:
 * in mixed boards more than half of a Gatling's bullets flew at enemies another tower had already killed.
 * Idempotent with Homing Rounds (gunner+missile): the larger count and reach win.
 */
export const ricochet = defineMechanic({
  id: 'gunner.ricochet',
  hooks: {
    fire(ctx, shot) {
      if (shot.delivery !== 'projectile') return;
      const n = ctx.stat('gunner.ricochets');
      const reach = units(ctx.stat('gunner.ricochetReach'));
      shot.carry = Math.max(shot.carry, n);
      shot.carryReach = reach;
      shot.retargets = Math.max(shot.retargets, n);
      shot.reach = Math.max(shot.reach, reach);
    },
  },
});

/**
 * Glancing Fire (Gatling): "After every hit, not only a kill, a bullet ricochets on to the nearest enemy within
 * {gunner.ricochetReach}, up to {gunner.ricochets} times, keeping {gunner.glanceShare} of its damage each time."
 * The core's pursuit (Shot.carryOnHit): the same carries as Ricochet (gunner.ricochet sets the count and the reach;
 * this sets them too, so the order of the two does not matter), after every hit, at carryShare of the damage.
 * A ricochet after a hit counts as a pierce (Hit.pierced > 0), so the per-enemy counters see only the first enemy.
 * Armour stops a ricochet: no bullet flies on from an armoured enemy (EnemyView.armor above 0), killed or not.
 */
export const glance = defineMechanic({
  id: 'gunner.glance',
  order: 1,
  hooks: {
    fire(ctx, shot) {
      if (shot.delivery !== 'projectile') return;
      shot.carry = Math.max(shot.carry, ctx.stat('gunner.ricochets'));
      shot.carryReach = units(ctx.stat('gunner.ricochetReach'));
      shot.carryOnHit = true;
      shot.carryShare = pct(ctx.stat('gunner.glanceShare'));
    },
    // "Armour stops a ricochet": a bullet that hits an armoured enemy flies no further (the core reads the carry
    // after the hit hooks).
    hit(_ctx, hit) {
      if (hit.shot && hit.enemy.armor > 0) hit.shot.carry = 0;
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

/** Hard Core (Armour-Piercing Rounds; the Gatling's light bullets below zero): "Hits on an armoured enemy deal
 *  {gunner.apDamage} more damage (less, below zero)." Armoured: its own armour (EnemyView.armor, before shred) above
 *  0. Every hit of the tower's attacks and repeats (ricochets too); the bonus is the hit's amp, under the core's one
 *  cap on extra damage taken; below zero the hit itself is lowered by that share. */
export const apCore = defineMechanic({
  id: 'gunner.apCore',
  hooks: {
    preHit(ctx, hit) {
      if (!(hit.enemy.armor > 0)) return;
      const v = pct(ctx.stat('gunner.apDamage'));
      if (v >= 0) hit.amp += v;
      else hit.amount *= 1 + v;                    // the core only counts extra damage taken above zero
    },
  },
});

/** Stun Rounds: "Every {gunner.staggerEvery}th hit is a stun round: it stuns the enemy it hits for
 *  {gunner.staggerTime}, unless that enemy still resists from its last stun. A stunned enemy takes
 *  +{gunner.staggerAmp} damage from this tower."
 *  Counted over the tower's hits of its attacks and repeats (round 2: per tower, no longer per enemy); a stun round
 *  that kills, or meets an enemy inside its stun immunity, stuns nothing (the core refuses it). The bonus
 *  is the hit's amp on any stunned enemy (whoever stunned it), under the core's one cap on extra damage taken;
 *  the hit that stuns is not yet a hit on a stunned enemy. */
export const stagger = defineMechanic<{ n: number }>({
  id: 'gunner.stagger',
  state: () => ({ n: 0 }),
  hooks: {
    preHit(ctx, hit) {
      if (hit.enemy.status & ST_STUNNED) hit.amp += pct(ctx.stat('gunner.staggerAmp'));
    },
    hit(ctx, hit) {
      if (!counts(ctx, hit)) return;
      if (++ctx.state.n < ctx.stat('gunner.staggerEvery')) return;
      ctx.state.n = 0;
      if (!hit.killed) ctx.stun(hit.enemy, ctx.stat('gunner.staggerTime'));
    },
  },
});

/** Shredder: "Each hit on an armoured enemy strips {gunner.shred} of its armour for {gunner.shredTime}, up to
 *  {gunner.shredMax}, and it takes as much more damage from every tower."
 *  Reading: one shred value per enemy shared by every Gunner (it is the enemy's armour), each hit adds and
 *  renews it for shredTime; a tower never pushes it above its own shredMax. The core caps all shred at 75%.
 *  The torn plating is a second shared value with the same number and time (role 'exposed': extra damage taken
 *  from every tower, under the core's one cap). Armoured: EnemyView.armor above 0. */
export const shred = defineMechanic({
  id: 'gunner.shred',
  hooks: {
    hit(ctx, hit) {
      if (hit.killed || !counts(ctx, hit) || !(hit.enemy.armor > 0)) return;
      const max = pct(ctx.stat('gunner.shredMax'));
      const now = ctx.tag(hit.enemy, SHRED);
      const v = Math.max(now, Math.min(max, now + pct(ctx.stat('gunner.shred'))));
      const time = ctx.stat('gunner.shredTime');
      ctx.setTag(hit.enemy, SHRED, v, time);
      ctx.setTag(hit.enemy, SHRED_EXPOSED, v, time);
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

/** Kill Order's scratch list (reused, never kept). */
const FRONT: Foe[] = [];

/**
 * Kill Order: "Of the {gunner.priorityPick} enemies in range nearest the gate, the tower aims at the one with the most
 * health and deals it +{gunner.priority} damage." Nearest the gate = furthest along the lane (EnemyView.d).
 * Round 2: it chose among all of the range, and a board of Snipers turned every gun on a boss while its horde walked
 * through. Most health = health + shield. The bonus is the hit's amp (extra damage taken from this tower, under the core's
 * one cap) on hits of the tower's attacks on the enemy it aims at. With Fixation (gunner+beam) the tower keeps
 * a target it holds while it stays in range, as that keystone says.
 */
export const killOrder = defineMechanic({
  id: 'gunner.killOrder',
  hooks: {
    aim(ctx, current) {
      const list = ctx.inRange();
      const k = Math.max(1, ctx.stat('gunner.priorityPick'));
      const front = FRONT;
      front.length = 0;
      let keep = false;
      for (const e of list) {
        if (e === current) keep = true;
        // the k enemies furthest along the lane (nearest the gate), kept sorted, furthest first
        if (front.length < k || e.d > front[front.length - 1].d) {
          let i = Math.min(front.length, k - 1);
          if (front.length < k) front.push(e); else front[i] = e;
          while (i > 0 && front[i - 1].d < front[i].d) { const t = front[i - 1]; front[i - 1] = front[i]; front[i] = t; i--; }
        }
      }
      if (keep && current && ctx.has('gunner+beam.fixation')) return current;
      let best: Foe | null = null, most = -1;
      for (const e of front) { const v = e.hp + e.shield; if (v > most) { most = v; best = e; } }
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

/** A Grunt's health in wave w, as the fight makes its Grunts (the campaign's wave, cached; difficulty 1). */
export function gruntHpOf(w: number): number { return campaignWave(Math.max(1, Math.floor(w))).gruntHp; }

/** Big Game (Sniper): "Hits on an enemy with a lot of health, at least {gunner.bigHp} Grunts of its wave, deal
 *  +{gunner.bossDamage} damage." The owner's rule of 12 December 2026 (champion is now a tier any enemy can have):
 *  by health, not by rank. An enemy qualifies when its MAXIMUM health (not its shield) is at least bigHp times a
 *  Grunt's of the wave it walks in: bosses, Juggernauts, and heavies made big by their tier or Reinforced. Every hit
 *  of the tower's attacks and repeats; the hit's amp, under the core's one cap on extra damage taken.
 *  The fight's difficulty setting (bots only; the game plays at 1) is not seen here: the mechanic API has no Grunt
 *  health, so the Grunt is the campaign wave's. */
export const bigGame = defineMechanic({
  id: 'gunner.bigGame',
  hooks: {
    preHit(ctx, hit) {
      const e = hit.enemy;
      if (e.maxHp >= ctx.stat('gunner.bigHp') * gruntHpOf(e.wave)) hit.amp += pct(ctx.stat('gunner.bossDamage'));
    },
  },
});

export const PRIMARY = [bounce, spinUp, overflow, ricochet, glance, armorPen, apCore, stagger, shred, weakPoint, killOrder, steadyShot, bigGame];
