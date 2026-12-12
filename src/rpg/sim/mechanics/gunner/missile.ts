// gunner+missile, Homing Rounds; synergies Swarm Fire and Rocket Battery. Builds on the Missile mastery's pursuit (missile.redirect: an attack whose target
// dies turns to a new enemy within missile.seekReach, up to missile.redirects times). The Missile implementer owns those mechanics; the settings
// below are idempotent (the larger value wins), so a bullet gets them once whoever sets them first.
// Owner: the Gunner mechanic implementer.
import type { Foe } from '../../contract';
import { defineMechanic, units } from '../../registry';
import { F_ROCKET, pct } from './shared';

/**
 * Homing Rounds (gateway): "Bullets curve onto their target and never miss a moving enemy. A bullet whose target
 * dies first turns to another enemy within {missile.seekReach}, up to {missile.redirects} times."
 * Every bullet of the tower (attacks and repeats) homes, and re-targets through the core (Shot.retargets, reach).
 * The core's bullets already never miss a live target today (phase 1); `homing` keeps them so when bullets can
 * miss (phase 2).
 */
export const guided = defineMechanic({
  id: 'gunner+missile.guided',
  hooks: {
    fire(ctx, shot) {
      if (shot.delivery !== 'projectile') return;
      shot.homing = true;
      shot.retargets = Math.max(shot.retargets, ctx.stat('missile.redirects'));
      shot.reach = Math.max(shot.reach, units(ctx.stat('missile.seekReach')));
    },
  },
});

/**
 * Micro-Rockets: "Every {gunner+missile.rocketEvery}th shot is a micro-rocket: it homes in (turning to another enemy
 * within {missile.seekReach} if its target dies) and explodes for {gunner+missile.rocketDamage} of the tower's damage
 * on every enemy within {gunner+missile.rocketRadius}."
 * Counts the tower's own shots; the counted shot itself becomes the rocket (it deals no bullet hit, its target is
 * caught by the explosion). It turns up to missile.redirects times (at least once, as the text says); wherever it
 * ends, on its target or on the ground, it explodes there.
 */
export const rocket = defineMechanic<{ n: number }>({
  id: 'gunner+missile.rocket',
  state: () => ({ n: 0 }),
  makes: 'explosion',
  hooks: {
    fire(ctx, shot) {
      if (shot.cause !== 'attack') return;
      if (++ctx.state.n < ctx.stat('gunner+missile.rocketEvery')) return;
      ctx.state.n = 0;
      ctx.flag(shot, F_ROCKET);
      shot.kind = 'rocket'; shot.look = 'gunner+missile.rocket';
      shot.delivery = 'projectile'; shot.homing = true; shot.damage = 0;
      shot.pierce = 0; shot.carry = 0;
      shot.retargets = Math.max(shot.retargets, 1, ctx.stat('missile.redirects'));
      shot.reach = Math.max(shot.reach, units(ctx.stat('missile.seekReach')));
    },
    land(ctx, l) {
      if (!ctx.flagged(l.shot, F_ROCKET)) return;
      ctx.explode(l.x, l.y, units(ctx.stat('gunner+missile.rocketRadius')), pct(ctx.stat('gunner+missile.rocketDamage')) * ctx.stat('damage'), {
        name: 'gunner+missile.rocket',
      });
    },
  },
});

/**
 * Swarm Fire: "Each bullet that hits splits into {gunner+missile.fragments} homing fragments that seek other enemies
 * within {missile.seekReach}, each with {gunner+missile.fragmentDamage} of its damage."
 * Once per bullet (on the first enemy it hits), the fragments fly from there to the nearest other enemies within
 * the reach, one each in order of distance (more fragments than enemies: they share them in turn). Its damage is
 * the bullet's before crit and armour. Fragments are cause 'projectile': they never split again (makes) and the
 * counters do not count them (they listen to attacks and repeats), as the data file asks.
 */
export const swarm = defineMechanic<{ pool: Foe[]; dist: number[] }>({
  id: 'gunner+missile.swarm',
  state: () => ({ pool: [], dist: [] }),
  makes: 'projectile',
  hooks: {
    hit(ctx, hit) {
      if (hit.pierced > 0 || !hit.shot || hit.shot.delivery !== 'projectile') return;
      const n = ctx.stat('gunner+missile.fragments');
      if (n < 1) return;
      const pool = ctx.state.pool, dist = ctx.state.dist;
      pool.length = 0; dist.length = 0;
      for (const e of ctx.near(hit.x, hit.y, units(ctx.stat('missile.seekReach')), hit.enemy, true)) {   // seen only: nothing aims at a hidden enemy
        const d = Math.hypot(e.x - hit.x, e.y - hit.y);
        let i = pool.length;
        while (i > 0 && dist[i - 1] > d) i--;
        pool.splice(i, 0, e); dist.splice(i, 0, d);
      }
      if (pool.length === 0) return;
      const damage = pct(ctx.stat('gunner+missile.fragmentDamage')) * hit.amount;
      for (let k = 0; k < n; k++) {
        ctx.launch({ kind: 'fragment', look: 'gunner+missile.swarm', x: hit.x, y: hit.y, target: pool[k % pool.length], damage, homing: true });
      }
    },
  },
});

export const MISSILE = [guided, rocket, swarm];
