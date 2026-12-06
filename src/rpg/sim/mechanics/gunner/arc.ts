// gunner+arc, Conductive Ammunition (the owner's showcase). Builds on the Arc mastery's charge and discharge
// (mechanic 'arc.charge', owned by the Arc implementer: mechanics/arc/, its API in arc/SHARED.md): the per-enemy
// tag CHARGE ('arc.charge', threshold 'arc.chargeMax'), the discharge (cause 'discharge' and a chain, both named
// 'arc.charge'; at most once a second per enemy), and its numbers arc.chargePerHit, arc.discharge, arc.jumps,
// arc.jumpRange, arc.jumpShare, arc.conductShare. Nothing of the discharge is copied here: these mechanics fill
// charge, call the Arc's discharge(), shape it, or react to its jumps. Owner: the Gunner mechanic implementer.
import type { Foe, Zone } from '../../contract';
import { LIMITS } from '../../rules';
import { defineMechanic, units } from '../../registry';
import { addCharge, conduct, conductedFull, discharge, fillCharge, hitDamage, startChain } from '../arc/shared';
import { CHAIN_DISCHARGE } from '../arc/tags';
import { F_OVERLOAD, pct } from './shared';

/** Thunderstrike's text: "the jumps of that discharge reach twice as far". */
const STRIKE_REACH = 2;
/** Conductive Field's text: "grows around it over 3 s". */
const FIELD_GROW = 3;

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
 * Thunderstrike: "A critical hit fills its target's charge at once, and the jumps of that discharge reach twice as
 * far." A crit of the tower's attack or repeat discharges the enemy at once through the Arc's discharge(), with the
 * jump range x2. Inside the Arc's once-a-second guard it cannot discharge: the charge is then filled, and the
 * enemy discharges (at the normal range) on the first hit after the guard.
 */
export const thunderstrike = defineMechanic({
  id: 'gunner+arc.thunderstrike',
  makes: 'discharge',
  hooks: {
    crit(ctx, hit) {
      if (hit.killed) return;
      if (!discharge(ctx, hit.enemy, { rangeMul: STRIKE_REACH })) fillCharge(ctx, hit.enemy);
    },
  },
});

/**
 * Thunderstorm: "Jumps carry {arc.conductShare} of a hit's charge on to the enemies they reach, so discharges set
 * off more discharges through a crowd. An enemy discharges at most once per second."
 * Every jump of this tower (discharge lightning, overload lightning) leaves arc.conductShare % of arc.chargePerHit
 * on the enemy it reaches (the Arc's conduct(); if the tower also owns the Arc's Conduction, that one already
 * leaves it: the stat is the sum of both). An enemy a jump brings to full discharges at once (the Arc's
 * discharge(), which keeps every enemy to one discharge a second).
 * Loop guard: makes 'discharge', so a discharge's jump reaches this hook only by `again`. The data gives
 * Thunderstorm no depth of its own (its guard is the once-a-second rule), so `again` is the core's depth limit:
 * a cascade runs at most LIMITS.maxDepth discharges deep within one tick, each enemy at most once a second.
 */
export const thunderstorm = defineMechanic({
  id: 'gunner+arc.thunderstorm',
  makes: 'discharge',
  again: LIMITS.maxDepth,
  order: 1,                                // after the Arc's Conduction on the same jump
  hooks: {
    jump(ctx, j) {
      if (!ctx.has('arc.conduction')) conduct(ctx, j.to);
      if (conductedFull(ctx, j.to)) discharge(ctx, j.to);
    },
  },
});

/**
 * Overload Rounds: "Every {gunner+arc.overloadEvery}th shot is an overload round: {gunner+arc.overloadDamage}
 * damage, it fills its target's charge, and lightning jumps from it to {gunner+arc.overloadJumps} more enemies."
 * Counts the tower's own shots (not repeats). The lightning is a chain named 'gunner+arc.overload' with the Arc
 * mastery's jump range and jump share of the round's hit (crit included); it starts where the target died if the
 * round killed it (the Arc's startChain()).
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
      startChain(ctx, hit.enemy, {
        name: 'gunner+arc.overload', cause: 'chain', amount: hitDamage(hit), jumps: ctx.stat('gunner+arc.overloadJumps'),
        range: units(ctx.stat('arc.jumpRange')), share: pct(ctx.stat('arc.jumpShare')),
      });
    },
  },
});

/**
 * Conductive Field: "While the tower fires without a pause, an electric field grows around it over 3 s to radius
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
      const grow = Math.min(1, st.t / FIELD_GROW);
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
