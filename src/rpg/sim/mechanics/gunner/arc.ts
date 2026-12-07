// gunner+arc, Conductive Ammunition (the owner's showcase). Builds on the Arc mastery's charge and discharge
// (mechanic 'arc.charge', owned by the Arc implementer: mechanics/arc/, its API in arc/SHARED.md): the per-enemy
// tag CHARGE ('arc.charge', threshold 'arc.chargeMax'), the discharge (cause 'discharge' and a chain, both named
// 'arc.charge'; at most once a second per enemy), and its numbers arc.chargePerHit, arc.discharge, arc.jumps,
// arc.jumpRange, arc.jumpShare, arc.conductShare. Nothing of the discharge is copied here: these mechanics fill
// charge, call the Arc's discharge(), shape it, or react to its jumps. Owner: the Gunner mechanic implementer.
import type { Foe, Zone } from '../../contract';
import { defineMechanic, units } from '../../registry';
import { addCharge, conductedFull, discharge, fillCharge, hitDamage } from '../arc/shared';
import { CHAIN_DISCHARGE } from '../arc/tags';
import { F_OVERLOAD, pct } from './shared';

/**
 * Shockbreaker: "Discharges deal {gunner+arc.shield} damage to shields."
 * A discharge is its hit on the charged enemy (cause 'discharge') and the lightning it sends on (its chain): both
 * are named 'arc.charge' by the Arc. Its node's "+40 points of discharge damage" is arc.discharge, which the
 * Arc's discharge reads.
 */
export const shockbreaker = defineMechanic({
  id: 'gunner+arc.shockbreaker',
  listens: ['discharge', 'chain'],
  hooks: {
    preHit(ctx, hit) {
      if (hit.name === CHAIN_DISCHARGE) hit.shieldMult *= ctx.stat('gunner+arc.shield');
    },
  },
});

/**
 * Thunderstrike: "A critical hit fills its target's charge at once, and the jumps of that discharge reach
 * {gunner+arc.strikeReach} as far." A crit of the tower's attack or repeat discharges the enemy at once through the Arc's discharge(), with the
 * jump range x strikeReach. Inside the Arc's once-a-second guard it cannot discharge: the charge is then filled, and the
 * enemy discharges (at the normal range) on the first hit after the guard.
 */
export const thunderstrike = defineMechanic({
  id: 'gunner+arc.thunderstrike',
  makes: 'discharge',
  hooks: {
    crit(ctx, hit) {
      if (hit.killed) return;
      if (!discharge(ctx, hit.enemy, { rangeMul: ctx.stat('gunner+arc.strikeReach') })) fillCharge(ctx, hit.enemy);
    },
  },
});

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

/**
 * Conductive Field: "While the tower fires without a pause, an electric field grows around it over {gunner+arc.fieldGrow} to radius
 * {gunner+arc.fieldRadius}. Enemies inside take {gunner+arc.fieldDps} of the tower's direct DPS each second and
 * gain {gunner+arc.fieldCharge} charge each second."
 * A pause is a tick without a target: the field collapses and grows again from nothing. "Direct DPS" is the
 * sheet's (Sheet.stats.dps, the number the tower page shows), not the live rate of spin-up or Lock. Field damage is
 * cause 'zone' (no armour); the charge it adds fills the Arc's threshold like a hit's, so enemies in the field
 * discharge without being shot.
 */
export const field = defineMechanic<{ t: number; zone: Zone | null }>({
  id: 'gunner+arc.field',
  state: () => ({ t: 0, zone: null }),
  hooks: {
    tick(ctx) {
      const st = ctx.state;
      if (ctx.tower.activity === 'idle') {
        st.t = 0;
        if (st.zone) { st.zone.end(); st.zone = null; }
        return;
      }
      st.t += ctx.dt;
      const grow = Math.min(1, st.t / Math.max(ctx.dt, ctx.stat('gunner+arc.fieldGrow')));
      if (!st.zone) {
        st.zone = ctx.zone({ kind: 'field', look: 'gunner+arc.field', x: ctx.tower.x, y: ctx.tower.y, r: 0, seconds: Infinity, follow: 'tower' });
      }
      st.zone.r = units(ctx.stat('gunner+arc.fieldRadius')) * grow;
      st.zone.dps = pct(ctx.stat('gunner+arc.fieldDps')) * ctx.stat('dps');
      st.zone.power = grow;
    },
    inZone(ctx, _zone, e: Foe, dt) {
      addCharge(ctx, e, ctx.stat('gunner+arc.fieldCharge') * dt);
    },
    expire(ctx, thing) {
      if (ctx.state.zone && thing.id === ctx.state.zone.id) ctx.state.zone = null;
    },
  },
});

export const ARC = [shockbreaker, thunderstrike, thunderstorm, overload, field];
