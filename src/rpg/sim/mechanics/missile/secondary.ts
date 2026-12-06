// The Missile mastery (tree s:missile): homing and pursuit lent to ANY of the six attacks. 6 mechanics.
//
// How each delivery takes it (the core's deliveries, contract.ts Delivery):
// - 'projectile' (Gunner bullet) and 'homing' (a missile): they fly, so the core turns them (Shot.retargets) and
//   carries them on after a kill (Shot.carry); these mechanics set those fields in a fire hook.
// - 'shell' (Cannon): the core lands a lobbed shell where its target was going and cannot turn or carry it in the
//   air. When the target died first, or a shell kills it, the same attack is launched again from the landing point
//   as a short lob at the new enemy (cause and damage of the original; its landing gets the Cannon's own blast as
//   any shell does). In the game every Cannon with this mastery also has cannon+missile's Guided Shells (its
//   gateway), which turns the shell into a homing flight that the core turns and carries itself; the lob path
//   here is the fallback for a lobbed shell. PHASE2: drop it if the core lets lobbed shells re-target.
// - 'line' (Railgun), 'bolt' (Arc), 'beam' (Beam): instant, so a target can never die "before the attack lands":
//   Pursuit and Second Wind do nothing there (the X+missile pairings say what homing does on those weapons).
//   Relentless Pursuit's fly-on after a kill is launched from the kill point as the same kind of attack (a line, a
//   bolt; a beam tick flies on as a bolt).
import type { Ctx, Foe, Hit, Shot } from '../../contract';
import { defineMechanic, units } from '../../registry';
import { MARK_ONLY, TAG, TURNED, capTurns, doomed, ranked } from './shared';

const flies = (s: Shot) => s.delivery === 'projectile' || s.delivery === 'homing';

/** Re-launches an attack from (x, y) at `to`: the shell's way of turning or flying on (see the header). */
function relaunch(ctx: Ctx<any>, shot: Shot, x: number, y: number, to: Foe, damage: number, retargets: number, turned: boolean): void {
  const lob = shot.delivery === 'shell';
  ctx.launch({
    kind: shot.kind === 'none' ? 'spark' : shot.kind,
    delivery: lob ? 'shell' : shot.delivery === 'beam' ? 'bolt' : shot.delivery,
    flight: lob ? 0.35 : undefined, x, y, target: to, damage, cause: shot.cause, look: shot.look,
    pierce: shot.pierce, pierceLoss: shot.pierceLoss, armorIgnore: shot.armorIgnore, crit: 'roll', size: shot.size,
    retargets, reach: shot.reach, flags: turned ? [TURNED] : undefined,
  });
}

/** Pursuit (the gateway): "When its target dies before the attack lands, the attack turns to a new enemy within
 *  {missile.seekReach}, up to {missile.redirects} times. Nothing is wasted on empty ground." */
export const redirect = defineMechanic({
  id: 'missile.redirect',
  hooks: {
    fire(ctx, shot) {
      if (!flies(shot)) return;
      shot.retargets = Math.max(shot.retargets, capTurns(ctx.stat('missile.redirects')));
      shot.reach = Math.max(shot.reach, units(ctx.stat('missile.seekReach')));
    },
    land(ctx, L) {
      // A shell whose target died before it came down: turn it (the header). A shell that simply missed a living
      // target (it slipped out) is not turned: the text is about a target that dies.
      const s = L.shot;
      if (s.delivery !== 'shell' || L.enemy || !s.target || s.target.alive) return;
      const left = ctx.flagged(s, TURNED) ? s.retargets : capTurns(ctx.stat('missile.redirects'));
      if (left <= 0) return;
      const to = ctx.nearest(L.x, L.y, units(ctx.stat('missile.seekReach')));
      if (to) relaunch(ctx, s, L.x, L.y, to, s.damage, left - 1, true);
    },
  },
});

/** Turned: a flying attack whose core turn count went down, or a re-launched shell. */
function turned(ctx: Ctx<any>, hit: Hit): boolean {
  const s = hit.shot;
  if (!s) return false;
  if (ctx.flagged(s, TURNED)) return true;
  return flies(s) && ctx.has('missile.redirect') && s.retargets < capTurns(ctx.stat('missile.redirects'));
}

/** Second Wind: "An attack that has turned to a new target deals +{missile.redirectBonus} damage." Once, however
 *  often it turned (the core's own retargetBonus would compound per turn, so it stays 0 and the bonus is applied
 *  here, on the hits after the turn). */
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
 *  {missile.carryDamage} of its damage, up to {missile.carryOn} times." Flying attacks: the core's carry (each
 *  fly-on takes carryDamage of the damage it had, so the second fly-on has 60% of 60%). Shells, lines, bolts and
 *  beam ticks: a kill launches the attack again from the kill point (see the header), as a repeat; the depth of
 *  the kill counts the fly-ons made (`again` lets a fly-on's kill go on, the check stops it at carryOn). */
export const relentless = defineMechanic({
  id: 'missile.relentless',
  makes: 'repeat',
  again: 'missile.carryOn',
  hooks: {
    fire(ctx, shot) {
      if (!flies(shot)) return;
      shot.carry = Math.max(shot.carry, capTurns(ctx.stat('missile.carryOn')));
      shot.carryShare = ctx.stat('missile.carryDamage') / 100;
      shot.reach = Math.max(shot.reach, units(ctx.stat('missile.seekReach')));
    },
    kill(ctx, hit) {
      const s = hit.shot;
      if (!s || flies(s) || hit.pierced > 0) return;
      const n = capTurns(ctx.stat('missile.carryOn'));
      if (hit.depth >= n) return;
      const to = ctx.nearest(hit.x, hit.y, units(ctx.stat('missile.seekReach')), hit.enemy);
      if (to) relaunch(ctx, { ...s, cause: 'repeat' }, hit.x, hit.y, to, s.damage * ctx.stat('missile.carryDamage') / 100, 0, false);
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
