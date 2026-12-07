// gunner+arc, Charged Rounds (the Arc's charge and discharge on a gun); synergies Thunderstorm and Overload Rounds. Builds on the Arc mastery's charge and discharge
// (mechanic 'arc.charge', owned by the Arc implementer: mechanics/arc/, its API in arc/SHARED.md): the per-enemy
// tag CHARGE ('arc.charge', threshold 'arc.chargeMax'), the discharge (cause 'discharge' and a chain, both named
// 'arc.charge'; at most once a second per enemy), and its numbers arc.chargePerHit, arc.discharge, arc.jumps,
// arc.jumpRange, arc.jumpShare, arc.conductShare. Nothing of the discharge is copied here: these mechanics fill
// charge, call the Arc's discharge(), shape it, or react to its jumps. Owner: the Gunner mechanic implementer.
import { defineMechanic, units } from '../../registry';
import { addCharge, conductedFull, discharge, fillCharge, hitDamage } from '../arc/shared';
import { F_OVERLOAD, pct } from './shared';

/**
 * Thunderstorm: "Each jump leaves {gunner+arc.stormCharge} charge on the enemy it reaches (of {arc.chargeMax} to
 * discharge), so discharges set off more discharges through a crowd, up to {arc.cascadeDepth} in a row after the
 * first. An enemy discharges at most once every {arc.dischargeGuard}."
 * Every jump of this tower (discharge lightning, overload lightning) adds stormCharge to the Arc's charge on the
 * enemy it reaches (the Arc's addCharge(); the Arc's own Conduction, if owned, adds its share on top). An enemy a
 * jump brings to full discharges at once (the Arc's discharge(), which keeps every enemy to one discharge per
 * arc.dischargeGuard).
 * Loop guard: makes 'discharge', so a discharge's jump reaches this hook only by `again`: arc.cascadeDepth
 * discharges in a row after the first (the keystone adds 3), the same count as the Arc's Runaway Current.
 * Round 2: the old storm passed 40% of ONE hit's charge (4 of 100), so a crowd almost never cascaded and the
 * keystone was a loss (-15% damage for nothing); a jump now leaves a real share of a full charge.
 */
export const thunderstorm = defineMechanic({
  id: 'gunner+arc.thunderstorm',
  makes: 'discharge',
  again: 'arc.cascadeDepth',
  order: 1,                                // after the Arc's Conduction on the same jump
  hooks: {
    jump(ctx, j) {
      addCharge(ctx, j.to, ctx.stat('gunner+arc.stormCharge'));
      if (conductedFull(ctx, j.to)) discharge(ctx, j.to);
    },
  },
});

/**
 * Overload Rounds: "Every {gunner+arc.overloadEvery}th shot is an overload round: {gunner+arc.overloadDamage}
 * damage, it fills its target's charge, and lightning jumps from it to {gunner+arc.overloadJumps} more enemies."
 * Counts the tower's own shots (not repeats). The lightning is a chain named 'gunner+arc.overload' with the Arc
 * mastery's jump range and jump share of the round's hit (crit included); if the round killed its target the
 * core starts the chain from where it stood.
 */
export const overload = defineMechanic<{ n: number }>({
  id: 'gunner+arc.overload',
  state: () => ({ n: 0 }),
  makes: 'chain',
  hooks: {
    fire(ctx, shot) {
      if (shot.cause !== 'attack') return;
      if (++ctx.state.n < ctx.stat('gunner+arc.overloadEvery')) return;
      ctx.state.n = 0;
      ctx.flag(shot, F_OVERLOAD);
      shot.damage *= pct(ctx.stat('gunner+arc.overloadDamage'));
      shot.look = 'gunner+arc.overload';
    },
    hit(ctx, hit) {
      if (hit.pierced > 0 || !ctx.flagged(hit.shot, F_OVERLOAD)) return;
      if (!hit.killed) fillCharge(ctx, hit.enemy);
      ctx.chain(hit.enemy, {
        name: 'gunner+arc.overload', cause: 'chain', amount: hitDamage(hit), jumps: ctx.stat('gunner+arc.overloadJumps'),
        range: units(ctx.stat('arc.jumpRange')), share: pct(ctx.stat('arc.jumpShare')),
      });
    },
  },
});

export const ARC = [thunderstorm, overload];
