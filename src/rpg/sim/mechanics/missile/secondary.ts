// The Missile mastery (tree s:missile): homing and pursuit lent to ANY of the six attacks. 6 mechanics.
//
// How each delivery takes it (the core's deliveries, contract.ts Delivery):
// - 'projectile' (Gunner bullet), 'homing' (a missile) and 'shell' (Cannon, lobbed or guided): they travel, so the
//   core turns them when the target dies (Shot.retargets, reach measured from where the target stood) and carries
//   them on after a kill (Shot.carry, carryShare, carryReach); these mechanics set those fields in a fire hook.
// - 'line' (Railgun), 'bolt' (Arc), 'beam' (Beam): instant, so a target can never die "before the attack lands":
//   Pursuit, Second Wind and Overkill Guard do nothing there (the texts say so). Relentless Pursuit's fly-on after
//   a kill is launched from the kill point as the same kind of attack (a line, a bolt; a beam tick flies on as a
//   bolt): the core carries only what travels.
import type { Ctx, Foe, Hit, Shot } from '../../contract';
import { defineMechanic, units } from '../../registry';
import { MARK_ONLY, TAG, capTurns, doomed, ranked } from './shared';

const travels = (s: Shot) => s.delivery === 'projectile' || s.delivery === 'homing' || s.delivery === 'shell';

/** Launches an instant attack again from (x, y) at `to` (Relentless Pursuit on lines, bolts and beam ticks). */
function relaunch(ctx: Ctx<any>, shot: Shot, x: number, y: number, to: Foe, damage: number): void {
  ctx.launch({
    kind: shot.kind === 'none' ? 'spark' : shot.kind,
    delivery: shot.delivery === 'beam' ? 'bolt' : shot.delivery,
    x, y, target: to, damage, cause: 'repeat', look: shot.look, flagsFrom: shot,
    pierce: shot.pierce, pierceLoss: shot.pierceLoss, armorIgnore: shot.armorIgnore, crit: 'roll', size: shot.size,
  });
}

/** Pursuit (the gateway): "When its target dies before the attack lands, the attack turns to a new enemy within
 *  {missile.seekReach}, up to {missile.redirects} times. Nothing is wasted on empty ground." */
export const redirect = defineMechanic({
  id: 'missile.redirect',
  hooks: {
    fire(ctx, shot) {
      if (!travels(shot)) return;
      shot.retargets = Math.max(shot.retargets, capTurns(ctx.stat('missile.redirects')));
      shot.reach = Math.max(shot.reach, units(ctx.stat('missile.seekReach')));
    },
  },
});

/** Turned: a travelling attack whose turn count (set by Pursuit at launch, spent by the core) went down. */
function turned(ctx: Ctx<any>, hit: Hit): boolean {
  const s = hit.shot;
  return !!s && travels(s) && ctx.has('missile.redirect') && s.retargets < capTurns(ctx.stat('missile.redirects'));
}

/** Second Wind: "An attack that has turned to a new target deals +{missile.redirectBonus} damage." Once, however
 *  often it turned (the core's own retargetBonus would compound per turn, so it stays 0 and the bonus is applied
 *  here, on the hits after the turn; Shot.retargetBonus stays 0). */
export const secondWind = defineMechanic({
  id: 'missile.secondWind',
  hooks: {
    preHit(ctx, hit) { if (turned(ctx, hit)) hit.amount *= 1 + ctx.stat('missile.redirectBonus') / 100; },
  },
});

/** Overkill Guard: "An attack aimed at an enemy that the attacks already on their way will kill turns to another
 *  enemy." At launch: if this tower's shots in flight at the target already carry its health and shield, the shot
 *  goes to the best other enemy in range (the tower's targeting) that is not covered; if every one is covered it
 *  keeps its target. Instant attacks have nothing on their way, so it only acts for bullets, shells, missiles. */
export const overkillGuard = defineMechanic({
  id: 'missile.overkillGuard',
  hooks: {
    fire(ctx, shot) {
      const t = shot.target;
      if (!t || !doomed(ctx, t)) return;
      const alt = ranked(ctx, true, t)[0];
      if (!alt) return;
      shot.target = alt; shot.tx = alt.x; shot.ty = alt.y;
    },
  },
});

/** Tracking Mark: "Hits mark the enemy for {missile.tagTime}. Marked enemies take +{missile.tagDamage} damage from
 *  this tower." The attack's hits (attack and repeats), the core's 'mark' role. Lethal Tracking grants it with no
 *  damage of its own ("Every hit marks"): the enemy is then marked at a negligible value. */
export const tag = defineMechanic({
  id: 'missile.tag',
  hooks: {
    hit(ctx, hit) {
      if (!hit.enemy.alive) return;
      ctx.setTag(hit.enemy, TAG, Math.max(MARK_ONLY, ctx.stat('missile.tagDamage') / 100), ctx.stat('missile.tagTime'));
    },
  },
});

/** Relentless Pursuit: "An attack that kills its target flies on to the next enemy within {missile.seekReach} with
 *  {missile.carryDamage} of its damage, up to {missile.carryOn} times." Bullets, missiles and shells: the core's
 *  carry (each fly-on takes carryDamage of the damage it had, so the second fly-on has 60% of 60%). Lines, bolts
 *  and beam ticks: a kill launches the attack again from the kill point (see the header), as a repeat; the depth of
 *  the kill counts the fly-ons made (`again` lets a fly-on's kill go on, the check stops it at carryOn). */
export const relentless = defineMechanic({
  id: 'missile.relentless',
  makes: 'repeat',
  again: 'missile.carryOn',
  hooks: {
    fire(ctx, shot) {
      if (!travels(shot)) return;
      shot.carry = Math.max(shot.carry, capTurns(ctx.stat('missile.carryOn')));
      shot.carryShare = ctx.stat('missile.carryDamage') / 100;
      shot.carryReach = Math.max(shot.carryReach, units(ctx.stat('missile.seekReach')));
    },
    kill(ctx, hit) {
      const s = hit.shot;
      if (!s || travels(s) || hit.pierced > 0) return;
      const n = capTurns(ctx.stat('missile.carryOn'));
      if (hit.depth >= n) return;
      const to = ctx.nearest(hit.x, hit.y, units(ctx.stat('missile.seekReach')), hit.enemy);
      if (to) relaunch(ctx, s, hit.x, hit.y, to, s.damage * ctx.stat('missile.carryDamage') / 100);
    },
  },
});

/** Lethal Tracking: "Attacks on a marked enemy find its weak spots: +{missile.tagCrit} crit chance and
 *  +{missile.tagCritMult} crit damage." Marked = this tower's Tracking Mark (the keystone grants it). */
export const lethalTracking = defineMechanic({
  id: 'missile.lethalTracking',
  hooks: {
    preHit(ctx, hit) {
      if (ctx.tag(hit.enemy, TAG) <= 0) return;
      hit.critChance += ctx.stat('missile.tagCrit') / 100;
      hit.critMult += ctx.stat('missile.tagCritMult');
    },
  },
});

export const SECONDARY = [redirect, secondWind, overkillGuard, tag, relentless, lethalTracking];
