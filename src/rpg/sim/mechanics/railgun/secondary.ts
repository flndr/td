// The Railgun mastery s:railgun, lent to the other five primaries: PIERCING. 7 mechanics; every one works on any of
// the six attacks (the Railgun itself cannot take its own mastery). Read ./shared.ts for the readings of "pierce"
// (railgun.passes adds to Shot.pierce) and "an enemy an attack pierces" (it went through it).
//
// What other implementers can rely on (the X+railgun pairings):
// - railgun.passThrough sets the pierce on EVERY attack in a fire hook that runs early (order -8): Shot.pierce +=
//   railgun.passes, Shot.pierceLoss = railgun.passLoss (the lower of it and a loss the shot already had). A pairing
//   that carries the pierce its own way (a missile's pursuit with Shot.carry, a shell's flight) sets Shot.pierce
//   back in its own fire hook (pairing hooks run after the secondary's).
// - railgun.breach adds railgun.armorIgnore to Shot.armorIgnore on every attack, in the same way.
// - The core honours Shot.pierce on every delivery: bullets and missiles in flight, lines along their path, bolts
//   and beam ticks behind their target, lobbed shells on through their landing point.
import { defineMechanic, units } from '../../registry';
import { aimState, bestLine, type AimSt } from './primary';
import { EXIT, SUNDER, count, pct, wentThrough } from './shared';

/** Piercing (the gateway): "Attacks pierce up to {railgun.passes} more enemies, losing {railgun.passLoss}% damage per
 *  enemy pierced." */
export const passThrough = defineMechanic({
  id: 'railgun.passThrough',
  order: -8,
  hooks: {
    fire(ctx, shot) {
      const n = count(ctx.stat('railgun.passes'));
      if (n <= 0) return;
      const loss = pct(ctx.stat('railgun.passLoss'));
      shot.pierceLoss = shot.pierce > 0 ? Math.min(shot.pierceLoss, loss) : loss;
      shot.pierce += n;
    },
  },
});

/** Breach (the gateway): "Attacks ignore {railgun.armorIgnore}% of armour." Every attack (the core caps armour
 *  ignored at 100%). */
export const breach = defineMechanic({
  id: 'railgun.breach',
  order: -8,
  hooks: {
    fire(ctx, shot) { shot.armorIgnore += pct(ctx.stat('railgun.armorIgnore')); },
  },
});

/** Hardened Tips: "Where an attack's piercing costs it nothing (no damage lost per enemy) or it cannot pierce at
 *  all, it deals {railgun.tipBonus}% more damage instead." The case where Hardened Tips' and Deep Penetration's own
 *  numbers do nothing: a keystone that sets railgun.passLoss to 0 (Lancing Line, the pairings' lossless keystones) or
 *  takes the Piercing away (a revoked railgun.passThrough). Read from the sheet, so it holds whatever delivery
 *  carries the pierce; runs after every fire hook of the pairings (order 25), on every attack of the tower. */
export const hardTips = defineMechanic({
  id: 'railgun.hardTips',
  order: 25,
  hooks: {
    fire(ctx, shot) {
      const bonus = pct(ctx.stat('railgun.tipBonus'));
      if (!(bonus > 0)) return;
      if (ctx.has('railgun.passThrough') && ctx.stat('railgun.passLoss') > 0) return;
      shot.damage *= 1 + bonus;
    },
  },
});

/** Line Up: "The tower picks the target with the most enemies lined up behind it." Behind = on the line from the
 *  tower through the enemy, beyond it, within range. With none lined up anywhere the tower's targeting decides. */
export const alignShots = defineMechanic<AimSt>({
  id: 'railgun.alignShots',
  state: aimState,
  hooks: { aim(ctx) { return bestLine(ctx, ctx.state, true); } },
});

/** Exit Wound: "Enemies an attack pierces take {railgun.exposed}% more damage from this tower for {railgun.exposedTime}." A mark
 *  (this tower only, under the one cap on extra damage taken), refreshed by every pierce. */
export const exitWound = defineMechanic({
  id: 'railgun.exitWound',
  hooks: {
    hit(ctx, hit) {
      if (!wentThrough(hit) || !hit.enemy.alive) return;
      ctx.setTag(hit.enemy, EXIT, pct(ctx.stat('railgun.exposed')), ctx.stat('railgun.exposedTime'));
    },
  },
});

/** Spall: "An attack that pierces an enemy throws fragments at the nearest enemy within {railgun.spallReach} of it for
 *  {railgun.spall}% damage." For
 *  every enemy an attack went through: one fragment (cause 'projectile', so it never spalls again and on-hit
 *  mechanics of the attack do not see it) from that enemy at the nearest other enemy within railgun.spallReach, with
 *  railgun.spall % of the damage the attack carried into the pierced enemy (before its armour). */
export const spall = defineMechanic({
  id: 'railgun.spall',
  makes: 'projectile',
  hooks: {
    hit(ctx, hit) {
      if (!wentThrough(hit)) return;
      const e = hit.enemy;
      const to = ctx.nearest(e.x, e.y, units(ctx.stat('railgun.spallReach')), e);
      if (!to) return;
      ctx.launch({
        kind: 'fragment', look: 'railgun.spall', x: e.x, y: e.y, target: to, damage: hit.amount * pct(ctx.stat('railgun.spall')),
        cause: 'projectile', size: 0.5,
      });
    },
  },
});

/** Lancing Line (keystone): "Attacks pierce up to {railgun.passes} more enemies with no loss of damage." The +8 and
 *  the loss x0 are the sheet's; the mechanic keeps the pierces lossless whatever else set a loss (it runs after
 *  Piercing). */
export const lancing = defineMechanic({
  id: 'railgun.lancing',
  order: -7,
  hooks: {
    fire(ctx, shot) { if (count(ctx.stat('railgun.passes')) > 0) shot.pierceLoss = 0; },
  },
});

/** Armour Breaker (keystone): "Attacks ignore all armour; enemies they pierce lose {railgun.sunder}% armour for {railgun.sunderTime},
 *  against every tower." The armour ignored is the sheet's (railgun.armorIgnore +100, read by Breach); the sunder is
 *  one shared shred on the enemy (the strongest kept, refreshed by every pierce). */
export const sunder = defineMechanic({
  id: 'railgun.sunder',
  hooks: {
    hit(ctx, hit) {
      if (!wentThrough(hit) || !hit.enemy.alive) return;
      const v = Math.max(pct(ctx.stat('railgun.sunder')), ctx.tag(hit.enemy, SUNDER));
      ctx.setTag(hit.enemy, SUNDER, v, ctx.stat('railgun.sunderTime'));
    },
  },
});

export const SECONDARY = [passThrough, breach, hardTips, alignShots, exitWound, spall, lancing, sunder];
