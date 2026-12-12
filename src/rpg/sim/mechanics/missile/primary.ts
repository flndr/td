// The Missile Launcher's own tree (p:missile): 15 mechanics. Every number comes from the sheet.
import type { Foe } from '../../contract';
import { defineMechanic, units } from '../../registry';
import {
  MARK, MARK_ONLY, POD, RIPPLE, capTurns, impactDamage, flightFactor, isMissileHit, isMissileShot, launchMissile, rangeTiles, ranked, seen,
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

/** The missiles of one salvo leave this far apart at most, so a salvo reads as two (or more) trails, not one
 *  (looks: the text says "one after another", not how tight). A long salvo on a fast launcher is packed tighter, so
 *  that it has always left before the next salvo (SALVO_SHARE of the shortest pause the band allows). */
const SALVO_GAP = 0.15;
const SALVO_SHARE = 0.8;
/** At most this many missiles wait to leave (a guard; the gap above keeps the queue to one salvo). */
const SALVO_QUEUE = 64;

interface Waiting { e: Foe | null; id: number; at: number }

/**
 * Salvos: "Every attack is a salvo of {missile.salvo} missiles that leave one after another, then the launcher
 * pauses. A missile whose target died or hid before it left goes to the tower's new target."
 * The attack (cause 'attack') is the salvo's first missile and leaves at the launcher's rate, inside its band; the
 * other missiles are repeats of it (cause 'repeat', the core's attack again: pods, ripples, fly-ons, looks and every
 * pairing take them as missiles) a short gap apart. They wait here, not in the core's queue, so that each is aimed
 * when it leaves: at the salvo's target if it lives and can be seen, else at the tower's current target (the core's
 * pick, never a hidden enemy); with Spread Fire (missile.spread) each goes to the tower's current target, which
 * Spread Fire moves on after every missile. With no target at all the missile is not fired.
 * Barrage (missile.barrage) is read here: while at least missile.spreadTargets enemies are in range when the salvo
 * leaves, it carries missile.barrageMissiles % more missiles; the part of a missile left over carries over to the
 * next crowded salvo, so the average is exact.
 * Runs before the other fire hooks (order), so Reload Surge's missiles leave with the first one.
 */
export const salvo = defineMechanic<{ q: Waiting[]; acc: number }>({
  id: 'missile.salvo',
  order: -20,
  makes: 'repeat',
  state: () => ({ q: [], acc: 0 }),
  hooks: {
    fire(ctx, shot) {
      if (shot.cause !== 'attack' || !isMissileShot(shot)) return;
      const st = ctx.state;
      const n = Math.max(1, Math.floor(ctx.stat('missile.salvo')));
      let more = n - 1;
      if (ctx.has('missile.barrage') && ctx.inRange().length >= Math.max(1, Math.floor(ctx.stat('missile.spreadTargets')))) {
        st.acc += n * Math.max(0, ctx.stat('missile.barrageMissiles')) / 100;
        const k = Math.floor(st.acc + 1e-9);
        st.acc -= k;
        more += k;
      }
      if (more <= 0) return;
      const fastest = Math.max(ctx.stat('rate'), ctx.stat('rate.max'), 1e-3);
      const gap = Math.min(SALVO_GAP, SALVO_SHARE / (fastest * (more + 1)));
      const spread = ctx.has('missile.spread');
      const tg = shot.target;
      for (let j = 1; j <= more && st.q.length < SALVO_QUEUE; j++) {
        st.q.push({ e: spread ? null : tg, id: tg && !spread ? tg.id : -1, at: ctx.time + j * gap });
      }
    },
    tick(ctx) {
      const q = ctx.state.q;
      if (q.length === 0) return;
      let keep = 0;
      for (const w of q) {
        if (w.at > ctx.time + 1e-9) { q[keep++] = w; continue; }
        const own = w.e && w.e.id === w.id && seen(w.e) ? w.e : null;
        const to = own ?? (seen(ctx.target) ? ctx.target : null);
        if (to) ctx.repeat({ target: to });
      }
      q.length = keep;
    },
    off(ctx) { ctx.state.q.length = 0; ctx.state.acc = 0; },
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
 * - Overhead Detonation (missile+cannon) makes it "the same damage as the target" (100%). The share never goes
 *   above 100% (the data's note on missile.splash).
 */
export const warhead = defineMechanic({
  id: 'missile.warhead',
  listens: MISSILE_HITS,
  makes: 'explosion',
  hooks: {
    land(ctx, L) {
      if (!isMissileShot(L.shot)) return;
      let splash = ctx.stat('missile.splash') / 100;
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
 *  only the shot), as the data's note on missile+beam expects: Spread Fire empties a Lock. */
export const spread = defineMechanic<{ i: number; shots: number; cur: Foe | null; curId: number }>({
  id: 'missile.spread',
  state: () => ({ i: 0, shots: -1, cur: null, curId: -1 }),
  hooks: {
    aim(ctx) {
      const st = ctx.state;
      // between launches the choice stands while its enemy lives and stays in range (no sort every tick)
      const c = st.cur;
      if (st.shots === ctx.tower.shots && seen(c) && c.id === st.curId
        && Math.hypot(c.x - ctx.tower.x, c.y - ctx.tower.y) <= rangeTiles(ctx) + c.r) return c;
      const n = Math.max(1, Math.floor(ctx.stat('missile.spreadTargets')));
      const cand = ranked(ctx, false);
      if (st.shots !== ctx.tower.shots) { if (st.shots >= 0) st.i++; st.shots = ctx.tower.shots; }
      st.cur = null; st.curId = -1;
      if (cand.length === 0) return undefined;
      const pick = cand[st.i % Math.min(n, cand.length)];
      st.cur = pick; st.curId = pick.id;
      return pick;
    },
  },
});

/** Barrage (Spread Fire's second effect): "While at least {missile.spreadTargets} enemies are in range (enough to
 *  spread over), every salvo carries {missile.barrageMissiles} more missiles; a part of a missile carries over to the
 *  next salvo." Until the guns of 12 December it was fire rate; the salvo (missile.salvo, above) adds the missiles
 *  when it leaves, so they share its gap and its aim. The Swarm Launcher grants Spread Fire's aim but not this. */
export const barrage = defineMechanic({
  id: 'missile.barrage',
  hooks: {},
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

/** Swarm Launcher: "Fires quick salvos of {missile.salvo} small missiles with little damage each, spread over up to
 *  {missile.spreadTargets} enemies." The numbers are the keystone's (rate, damage, salvo, blast,
 *  'missile.spreadTargets'), the salvo is missile.salvo and the spreading is Spread Fire, which the keystone grants;
 *  here only the look of the small missiles. */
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
 *  Reading: "one at a time" describes the keystone's salvo of one missile and its slow fire, not a limit of one in the air
 *  (the form's direct DPS counts every launch). The aim runs before every other aim of the tower (order), so no
 *  other aim splits it. */
export const cruise = defineMechanic({
  id: 'missile.cruise',
  order: -10,
  hooks: {
    aim(ctx) {
      let best: Foe | null = null, hp = -1;
      for (const e of ctx.inRange()) if (e.hp + e.shield > hp) { hp = e.hp + e.shield; best = e; }
      return best ?? undefined;
    },
    fire(_ctx, shot) { if (isMissileShot(shot)) { shot.size *= CRUISE_SIZE; shot.look = 'missile.cruise'; } },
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
 *  live range). The form's other numbers are stats, its marking is missile.mark (granted). */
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

export const PRIMARY = [homing, salvo, warhead, pods, spread, barrage, ripple, swarm, longFlight, penetrator, shockBlast, cruise, mark, terminal, hunt];
