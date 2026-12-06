// gunner+missile, Seeker Rounds. Builds on the Missile mastery's pursuit (missile.redirect: an attack whose target
// dies turns to a new enemy within missile.seekReach, up to missile.redirects times; its Overkill Guard
// missile.overkillGuard comes with Fan Tracking). The Missile implementer owns those mechanics; the settings
// below are idempotent (the larger value wins), so a bullet gets them once whoever sets them first.
// Owner: the Gunner mechanic implementer.
import type { Foe } from '../../contract';
import { defineMechanic, units } from '../../registry';
import { F_ROCKET, pct } from './shared';

/** Micro-Rockets' text: "explodes ... on every enemy within 4" (range units; the data has no stat for it). */
const ROCKET_RADIUS = 4;

/**
 * Seeker Rounds (gateway): "Bullets curve onto their target and never miss a moving enemy. A bullet whose target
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
 * Fan Tracking: "Bullets in a row steer to different enemies near the target, up to {gunner+missile.fanTargets},
 * and never to one that the bullets already in flight will kill."
 * Reading: "near the target" is the pursuit reach (missile.seekReach) around the tower's target. Successive bullets
 * take the target, then the nearest other enemies, in turn (fanTargets in all); an enemy that the bullets in
 * flight already carry enough damage to kill (health + shield, before armour) is skipped. If every candidate is
 * as good as dead the bullet keeps the tower's target.
 */
export const fan = defineMechanic<{ k: number; pool: Foe[]; dist: number[] }>({
  id: 'gunner+missile.fan',
  state: () => ({ k: 0, pool: [], dist: [] }),
  hooks: {
    fire(ctx, shot) {
      const t = shot.target;
      if (!t || shot.delivery !== 'projectile') return;
      const st = ctx.state;
      const n = Math.max(1, ctx.stat('gunner+missile.fanTargets'));
      const pool = st.pool, dist = st.dist;
      pool.length = 0; dist.length = 0;
      pool.push(t); dist.push(0);
      for (const e of ctx.near(t.x, t.y, units(ctx.stat('missile.seekReach')), t)) {
        const d = Math.hypot(e.x - t.x, e.y - t.y);
        let i = pool.length;
        while (i > 1 && dist[i - 1] > d) i--;
        pool.splice(i, 0, e); dist.splice(i, 0, d);
      }
      if (pool.length > n) { pool.length = n; dist.length = n; }
      for (let tries = 0; tries < pool.length; tries++) {
        const e = pool[st.k++ % pool.length];
        if (ctx.incoming(e) >= e.hp + e.shield) continue;
        shot.target = e; shot.tx = e.x; shot.ty = e.y;
        break;
      }
      if (st.k >= n * 1000) st.k = 0;
    },
  },
});

/**
 * Micro-Rockets: "Every {gunner+missile.rocketEvery}th shot is a micro-rocket: it homes in (turning to another enemy
 * within {missile.seekReach} if its target dies) and explodes for {gunner+missile.rocketDamage} of the tower's damage
 * on every enemy within 4."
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
      ctx.explode(l.x, l.y, units(ROCKET_RADIUS), pct(ctx.stat('gunner+missile.rocketDamage')) * ctx.stat('damage'), {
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
      for (const e of ctx.near(hit.x, hit.y, units(ctx.stat('missile.seekReach')), hit.enemy)) {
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

export const MISSILE = [guided, fan, rocket, swarm];
