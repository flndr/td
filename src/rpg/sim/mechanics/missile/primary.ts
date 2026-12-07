// The Missile Launcher's own tree (p:missile): 16 mechanics. Every number comes from the sheet.
import type { Foe } from '../../contract';
import { defineMechanic, units } from '../../registry';
import { lockFull, lockPower } from '../beam/lock';
import {
  MARK, MARK_ONLY, POD, RIPPLE, capTurns, doomed, impactDamage, flightFactor, isMissileHit, isMissileShot, launchMissile, rangeTiles, ranked,
} from './shared';

const MISSILE_HITS = ['attack', 'repeat', 'projectile'] as const;
/** Draw scales of the Swarm's small missiles and the Cruise Missile (looks only, no effect on the fight). */
const SWARM_SIZE = 0.7;
const CRUISE_SIZE = 1.5;

/** "Missiles steer toward their target and cannot miss." The core's homing delivery does the flying and the
 *  steering (speed from 'missile.speed', its own turn rate); this keeps every launch of the tower homing, whatever
 *  another hook did to the shot. */
export const homing = defineMechanic({
  id: 'missile.homing',
  hooks: {
    fire(_ctx, shot) { if (shot.delivery === 'homing') shot.homing = true; },
  },
});

/**
 * Warhead: "Missiles explode on impact: every other enemy within {missile.blast} takes {missile.splash} of the hit."
 * Readings:
 * - Every missile of the launcher explodes: the main missile, pods and ripples (they are missiles), each with its
 *   own damage as "the hit".
 * - "The hit" is the missile's damage at impact (Long Flight included) before crit and armour; the target's own
 *   hit already counted, so it is excluded. A missile whose target died (and could not turn) explodes on the
 *   empty ground where it lands: everyone there takes the share.
 * - Superheated Warheads (missile+beam) adds lockBlast x Lock strength to the share when the missile hits the
 *   locked target at full Lock; Overhead Detonation (missile+cannon) makes it "the same damage as the target"
 *   (100%). The share never goes above 100% (the data's note on missile.splash).
 */
export const warhead = defineMechanic({
  id: 'missile.warhead',
  listens: MISSILE_HITS,
  makes: 'explosion',
  hooks: {
    land(ctx, L) {
      if (!isMissileShot(L.shot)) return;
      let splash = ctx.stat('missile.splash') / 100;
      if (ctx.has('missile+beam.superheated') && lockFull(ctx) && L.enemy && L.enemy === ctx.target) {
        splash += (ctx.stat('missile+beam.lockBlast') / 100) * lockPower(ctx);
      }
      if (ctx.has('missile+cannon.airburst')) splash = 1;
      splash = Math.min(1, splash);
      const r = units(ctx.stat('missile.blast'));
      if (!(r > 0) || !(splash > 0)) return;
      ctx.explode(L.x, L.y, r, impactDamage(ctx, L.shot, L.x, L.y) * splash, { exclude: L.enemy, name: 'missile.warhead' });
    },
  },
});

/** Pod Missiles: "Each launch also fires {missile.pods} pod missiles at other enemies in range, each dealing
 *  {missile.podDamage} of the missile damage." A launch is one of the tower's own missiles (its attack or a
 *  repeat such as Reload Surge), never a pod or ripple. Pods go to the other enemies in range by the tower's
 *  targeting, one each and round again if there are fewer; with no other enemy in range they follow the main
 *  missile to its target (never wasted). */
export const pods = defineMechanic({
  id: 'missile.pods',
  makes: 'projectile',
  hooks: {
    fire(ctx, shot) {
      const n = Math.floor(ctx.stat('missile.pods'));
      const main = shot.target;
      if (n <= 0 || !main || !isMissileShot(shot)) return;
      const others = ranked(ctx, false, main);
      const share = ctx.stat('missile.podDamage') / 100;
      for (let i = 0; i < n; i++) launchMissile(ctx, shot, others.length ? others[i % others.length] : main, share, POD, 'missile.pods');
    },
  },
});

/** Spread Fire: "Missiles in a row go to different enemies, up to {missile.spreadTargets}. With one enemy in
 *  range, all go to it." Each launch moves the tower's target to the next of the best spreadTargets enemies in
 *  range (by the tower's targeting), so a row of launches covers them in turn. It changes the tower's TARGET (not
 *  only the shot), as the data's note on missile+beam expects: Spread Fire empties a Lock. With Threat Sorting,
 *  enemies that the missiles in flight will already kill are left out. */
export const spread = defineMechanic<{ i: number; shots: number; cur: Foe | null; curId: number }>({
  id: 'missile.spread',
  state: () => ({ i: 0, shots: -1, cur: null, curId: -1 }),
  hooks: {
    aim(ctx) {
      const st = ctx.state;
      // between launches the choice stands while its enemy lives and stays in range (no sort every tick)
      const c = st.cur;
      if (st.shots === ctx.tower.shots && c && c.alive && c.id === st.curId
        && Math.hypot(c.x - ctx.tower.x, c.y - ctx.tower.y) <= rangeTiles(ctx) + c.r) return c;
      const n = Math.max(1, Math.floor(ctx.stat('missile.spreadTargets')));
      const sort = ctx.has('missile.threatSort');
      const cand = ranked(ctx, sort);
      if (st.shots !== ctx.tower.shots) { if (st.shots >= 0) st.i++; st.shots = ctx.tower.shots; }
      st.cur = null; st.curId = -1;
      if (cand.length === 0) return sort && ctx.inRange().length > 0 ? null : undefined;
      const pick = cand[st.i % Math.min(n, cand.length)];
      st.cur = pick; st.curId = pick.id;
      return pick;
    },
  },
});

/** How often Barrage counts the enemies in range (an implementation step, not a design number). */
const BARRAGE_LOOK = 0.25;

/** Barrage (Spread Fire's second effect): "While at least {missile.spreadTargets} enemies are in range (enough to
 *  spread over), fire rate +{missile.barrageRate}." The count is taken every BARRAGE_LOOK seconds. The Swarm
 *  Launcher grants Spread Fire's aim but not this: the bonus is the node's (missile.barrageRate is 0 without it). */
export const barrage = defineMechanic<{ on: boolean; next: number }>({
  id: 'missile.barrage',
  state: () => ({ on: false, next: 0 }),
  hooks: {
    tick(ctx) {
      const st = ctx.state;
      if (ctx.time < st.next) return;
      st.next = ctx.time + BARRAGE_LOOK;
      st.on = ctx.inRange().length >= Math.max(1, Math.floor(ctx.stat('missile.spreadTargets')));
    },
    modify(ctx, live) { if (ctx.state.on) live.rate *= 1 + ctx.stat('missile.barrageRate') / 100; },
  },
});

/** Ripple Fire: "Every {missile.rippleEvery}th launch fires {missile.rippleCount} extra missiles at once, each
 *  dealing {missile.rippleDamage} damage, spread over enemies in range." Launches are counted as for pods; the
 *  ripple goes round the enemies in range by the tower's targeting, starting with the launch's own target. */
export const ripple = defineMechanic<{ n: number }>({
  id: 'missile.ripple',
  makes: 'projectile',
  state: () => ({ n: 0 }),
  hooks: {
    fire(ctx, shot) {
      if (!isMissileShot(shot) || !shot.target) return;
      const every = Math.max(1, Math.floor(ctx.stat('missile.rippleEvery')));
      const st = ctx.state;
      st.n++;
      if (st.n >= every) {
        st.n -= every;
        const list = ranked(ctx, false, shot.target);
        list.unshift(shot.target);
        const count = Math.floor(ctx.stat('missile.rippleCount'));
        const share = ctx.stat('missile.rippleDamage') / 100;
        for (let i = 0; i < count; i++) launchMissile(ctx, shot, list[i % list.length], share, RIPPLE, 'missile.ripple');
      }
      ctx.pips(st.n, every);
    },
  },
});

/** Swarm Launcher: "Fires swarms of small missiles: many launches with little damage each, spread over up to
 *  {missile.spreadTargets} enemies." The numbers are the keystone's (rate, damage, blast, 'missile.spreadTargets')
 *  and the spreading is Spread Fire, which the keystone grants; here only the look of the small missiles. */
export const swarm = defineMechanic({
  id: 'missile.swarm',
  hooks: {
    fire(_ctx, shot) { if (isMissileShot(shot)) { shot.size *= SWARM_SIZE; shot.look = 'missile.swarm'; } },
  },
});

/** Long Flight: "Missiles gain damage as they fly: up to +{missile.flightBonus} on a target at the edge of range."
 *  Every missile hit (main, pods, ripples, Rail Launch pierces), by the distance from the tower to the hit, at most
 *  the whole range (flightFactor). The blast and the second explosion take their share of the boosted hit. */
export const longFlight = defineMechanic({
  id: 'missile.longFlight',
  listens: MISSILE_HITS,
  hooks: {
    preHit(ctx, hit) { if (isMissileHit(hit)) hit.amount *= flightFactor(ctx, hit.x, hit.y); },
  },
});

/** Penetrator Tip: "Missiles and their blasts ignore {missile.armorPierce} of armour, and missiles deal
 *  +{missile.armorBonus} damage to an enemy that has armour." The missiles' own hits and the warhead's blast hits
 *  ignore the armour; the damage bonus is on the missiles' own hits on an enemy whose flat armour is above 0
 *  (before any shred), not on the blast. */
export const penetrator = defineMechanic({
  id: 'missile.penetrator',
  listens: [...MISSILE_HITS, 'explosion'],
  hooks: {
    preHit(ctx, hit) {
      const own = isMissileHit(hit);
      if (!own && hit.name !== 'missile.warhead') return;
      hit.armorIgnore += ctx.stat('missile.armorPierce') / 100;
      if (own && hit.enemy.armor > 0) hit.amount *= 1 + ctx.stat('missile.armorBonus') / 100;
    },
  },
});

/** Shock Blast: "The enemy a missile hits and every enemy caught in its blast are slowed by {missile.slow} for
 *  {missile.slowTime}." Everyone within the warhead's blast radius at the impact, the target too (it is at the centre
 *  of the blast). Without missile.warhead (Seeker Battery, Thermal Execution) the enemy hit is still slowed. */
export const shockBlast = defineMechanic({
  id: 'missile.shockBlast',
  listens: MISSILE_HITS,
  hooks: {
    land(ctx, L) {
      if (!isMissileShot(L.shot)) return;
      const share = ctx.stat('missile.slow') / 100, time = ctx.stat('missile.slowTime');
      if (!(share > 0) || !(time > 0)) return;
      const r = ctx.has('missile.warhead') ? units(ctx.stat('missile.blast')) : 0;
      if (r > 0) for (const e of ctx.near(L.x, L.y, r)) ctx.slow(e, share, time);
      else if (L.enemy && L.enemy.alive) ctx.slow(L.enemy, share, time);
    },
  },
});

/** Cruise Missile: "Fires one heavy cruise missile at a time, always at the enemy with the most health in range."
 *  Reading: "one at a time" describes the keystone's slow fire (rate x0.3), not a limit of one missile in the air
 *  (the keystone's direct DPS x1.05 counts every launch). The aim runs before every other aim of the tower (order),
 *  so Spread Fire bought on the way does not split it; with Threat Sorting, enemies already doomed by the missiles
 *  in flight are passed over (and the tower holds its fire if all are). */
export const cruise = defineMechanic({
  id: 'missile.cruise',
  order: -10,
  hooks: {
    aim(ctx) {
      const sort = ctx.has('missile.threatSort');
      let best: Foe | null = null, hp = -1, any = false;
      for (const e of ctx.inRange()) {
        any = true;
        if (sort && doomed(ctx, e)) continue;
        if (e.hp + e.shield > hp) { hp = e.hp + e.shield; best = e; }
      }
      if (best) return best;
      return any && sort ? null : undefined;
    },
    fire(_ctx, shot) { if (isMissileShot(shot)) { shot.size *= CRUISE_SIZE; shot.look = 'missile.cruise'; } },
  },
});

/** Pursuit Logic: "If its target dies before impact, a missile turns to the nearest enemy within range instead of
 *  exploding on empty ground, up to {missile.retargets} times." The core turns the shot (Shot.retargets), looking
 *  within the tower's live range around where the dead target stood. Pods and ripples turn too (launchMissile). */
export const retarget = defineMechanic({
  id: 'missile.retarget',
  hooks: {
    fire(ctx, shot) {
      if (!isMissileShot(shot)) return;
      shot.retargets = Math.max(shot.retargets, capTurns(ctx.stat('missile.retargets')));
      shot.reach = Math.max(shot.reach, rangeTiles(ctx));
    },
  },
});

/** Threat Sorting: "Aims at the enemy nearest the exit first and counts missiles already in flight: no enemy gets
 *  more missiles than it needs to die. Missiles deal +{missile.threatDamage} damage to elites, champions and
 *  bosses." The damage: the missiles' own hits on an enemy whose rank is not 'normal'. The target is the enemy furthest along the lane that the tower's missiles
 *  in flight will not already kill (Shot damage in flight against health and shield). If every enemy in range is
 *  covered, the tower holds its fire until a missile lands. With Spread Fire or Cruise Missile those aims decide
 *  (they skip doomed enemies themselves). */
export const threatSort = defineMechanic({
  id: 'missile.threatSort',
  listens: MISSILE_HITS,
  hooks: {
    preHit(ctx, hit) {
      if (isMissileHit(hit) && hit.enemy.rank !== 'normal') hit.amount *= 1 + ctx.stat('missile.threatDamage') / 100;
    },
    aim(ctx) {
      if (ctx.has('missile.spread') || ctx.has('missile.cruise')) return undefined;
      let best: Foe | null = null, d = -Infinity, any = false;
      for (const e of ctx.inRange()) {
        any = true;
        if (doomed(ctx, e)) continue;
        if (e.d > d) { d = e.d; best = e; }
      }
      if (best) return best;
      return any ? null : undefined;
    },
  },
});

/** Target Marking: "Every hit marks the enemy for {missile.markTime}. Marked enemies take +{missile.markDamage}
 *  damage from this tower." Every missile hit (main, pod, ripple, pierce), not the blast's hits on others. The
 *  mark is the core's 'mark' role (under the one cap on extra damage taken). */
export const mark = defineMechanic({
  id: 'missile.mark',
  listens: MISSILE_HITS,
  hooks: {
    hit(ctx, hit) {
      if (!isMissileHit(hit) || !hit.enemy.alive) return;
      ctx.setTag(hit.enemy, MARK, Math.max(MARK_ONLY, ctx.stat('missile.markDamage') / 100), ctx.stat('missile.markTime'));
    },
  },
});

/** Terminal Guidance: "Missiles that hit a marked enemy have +{missile.markCrit} crit chance." Marked = carries this
 *  tower's Target Marking. */
export const terminal = defineMechanic({
  id: 'missile.terminal',
  listens: MISSILE_HITS,
  hooks: {
    preHit(ctx, hit) {
      if (isMissileHit(hit) && ctx.tag(hit.enemy, MARK) > 0) hit.critChance += ctx.stat('missile.markCrit') / 100;
    },
  },
});

/** Seeker Battery: "A missile that kills its target flies on to the nearest enemy within range with full damage, up
 *  to {missile.hunts} times." The core's carry (Shot.carry, carryShare 1 = full damage, carryReach = the tower's
 *  live range). The keystone's other numbers are stats, its marking is missile.mark (granted). */
export const hunt = defineMechanic({
  id: 'missile.hunt',
  hooks: {
    fire(ctx, shot) {
      if (!isMissileShot(shot)) return;
      shot.carry = Math.max(shot.carry, capTurns(ctx.stat('missile.hunts')));
      shot.carryShare = 1;
      shot.carryReach = Math.max(shot.carryReach, rangeTiles(ctx));
    },
  },
});

export const PRIMARY = [homing, warhead, pods, spread, barrage, ripple, swarm, longFlight, penetrator, shockBlast, cruise, retarget, threatSort, mark, terminal, hunt];
