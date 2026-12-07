// The Missile mastery (tree s:missile): homing and pursuit lent to ANY of the six attacks. 6 mechanics.
//
// How each delivery takes it (the core's deliveries, contract.ts Delivery):
// - 'projectile' (Gunner bullet), 'homing' (a missile) and 'shell' (Cannon, lobbed or guided): they travel, so the
//   core turns them when the target dies (Shot.retargets, reach measured from where the target stood) and carries
//   them on after a kill (Shot.carry, carryShare, carryReach); these mechanics set those fields in a fire hook.
// - 'line' (Railgun), 'bolt' (Arc), 'beam' (Beam): instant, so a target can never die "before the attack lands".
//   They re-target at the moment of the kill instead: Pursuit passes missile.overkillPass of the damage beyond a
//   kill (Hit.overkill) on to a new enemy within missile.seekReach, up to missile.redirects times (each pass that
//   kills passes on again); Second Wind adds to those passes; Overkill Guard raises the share to all of it.
//   Relentless Pursuit's fly-on after a kill is launched from the kill point as the same kind of attack (a line, a
//   bolt; a beam tick flies on as a bolt): the core carries only what travels.
import type { Ctx, Foe, Hit, Shot } from '../../contract';
import { defineMechanic, units } from '../../registry';
import { MARK_ONLY, TAG, TURNED, capTurns, doomed, ranked } from './shared';

const travels = (s: Shot) => s.delivery === 'projectile' || s.delivery === 'homing' || s.delivery === 'shell';
/** The name of a pass of damage beyond a kill (Pursuit on an instant attack): its hits carry it. */
const PASS = 'missile.redirect';
const isPass = (hit: Hit) => hit.cause === 'effect' && hit.name === PASS;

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
 *  {missile.seekReach}, up to {missile.redirects} times. Nothing is wasted on empty ground. An attack that lands at
 *  once (a Railgun's line, an Arc's bolt, a Beam's tick) re-targets at the moment it kills: {missile.overkillPass}
 *  of the damage beyond the kill goes on to a new enemy within {missile.seekReach}, up to {missile.redirects}
 *  times."
 *  Travelling attacks: the core's turn (Shot.retargets, reach). Instant attacks: a kill of the attack's first enemy
 *  (not a pierced one: a line goes on through those by itself) passes overkillPass of Hit.overkill to the nearest
 *  other enemy within seekReach, from the kill point, as one hit (cause 'effect', no crit roll: the overkill already
 *  carries the crit; armour counts again). A pass that kills passes on again, at most `redirects` passes per attack
 *  (the depth of the pass counts them; `again` lets the pass's own kill go on). */
export const redirect = defineMechanic({
  id: 'missile.redirect',
  listens: ['attack', 'repeat', 'effect'],
  makes: 'effect',
  again: 'missile.redirects',
  hooks: {
    fire(ctx, shot) {
      if (!travels(shot)) return;
      shot.retargets = Math.max(shot.retargets, capTurns(ctx.stat('missile.redirects')));
      shot.reach = Math.max(shot.reach, units(ctx.stat('missile.seekReach')));
    },
    kill(ctx, hit) {
      if (!(hit.overkill > 0)) return;
      if (isPass(hit)) { /* a pass that killed: on again */ } else {
        const s = hit.shot;
        if (!s || travels(s) || hit.pierced > 0 || (hit.cause !== 'attack' && hit.cause !== 'repeat')) return;
      }
      if (hit.depth >= capTurns(ctx.stat('missile.redirects'))) return;
      const amount = hit.overkill * ctx.stat('missile.overkillPass') / 100;
      if (!(amount > 0)) return;
      const to = ctx.nearest(hit.x, hit.y, units(ctx.stat('missile.seekReach')), hit.enemy);
      if (!to) return;
      ctx.show(hit.x, hit.y, 0, to.x, to.y, to);
      ctx.damage(to, amount, { cause: 'effect', crit: 'never', name: PASS });
    },
  },
});

/** Second Wind: "An attack that has turned to a new target, or damage passed on beyond a kill, deals
 *  +{missile.redirectBonus} damage." Once, however often it turned.
 *  - A travelling attack (bullet, missile, shell) turned by the core (Shot.retargets): the core's retargetBonus,
 *    set at launch, raises the shot's damage at the turn, so what the shot sets off where it lands (a shell's blast)
 *    gains too. The core would compound it per turn: at the first hit after the turn(s) the extra turns are taken
 *    back out of the shot's damage and the bonus is switched off for later turns. The turns are counted against the
 *    re-targets Pursuit gives (capTurns(missile.redirects)); pairings that turn shots give the same number.
 *  - An attack a pairing flagged TURNED (railgun+missile's seeking slug, which turns by carrying on, not by
 *    re-targeting): +bonus on each of its hits after the turn.
 *  - A pass of an instant attack (Pursuit): +bonus on its hit. */
export const secondWind = defineMechanic({
  id: 'missile.secondWind',
  listens: ['attack', 'repeat', 'effect'],
  hooks: {
    fire(ctx, shot) { if (travels(shot)) shot.retargetBonus = Math.max(shot.retargetBonus, ctx.stat('missile.redirectBonus') / 100); },
    preHit(ctx, hit) {
      const b = ctx.stat('missile.redirectBonus') / 100;
      if (isPass(hit)) { hit.amount *= 1 + b; return; }
      const s = hit.shot;
      if (!s || !travels(s)) return;
      const k = capTurns(ctx.stat('missile.redirects')) - s.retargets;
      if (k >= 1 && s.retargetBonus > 0) {
        if (k > 1) { const fix = Math.pow(1 + s.retargetBonus, k - 1); s.damage /= fix; hit.amount /= fix; }
        s.retargetBonus = 0;
      } else if (k < 1 && ctx.flagged(s, TURNED)) hit.amount *= 1 + b;
    },
  },
});

/** Overkill Guard: "An attack aimed at an enemy that the attacks already on their way will kill turns to another
 *  enemy. Attacks that land at once pass on {missile.overkillPass} of the damage beyond a kill." The second sentence
 *  is the node's mod on missile.overkillPass (Pursuit passes it). At launch: if this tower's shots in flight at the target already carry its health and shield, the shot
 *  goes to the best other enemy in range (the tower's targeting) that is not covered; if every one is covered it
 *  keeps its target. Instant attacks have nothing on their way: for them the guard is the larger pass. */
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
