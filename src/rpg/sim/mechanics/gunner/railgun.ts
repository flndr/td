// gunner+railgun, Penetrator Rounds. Builds on the Railgun mastery's piercing (railgun.passThrough: railgun.passes,
// railgun.passLoss; railgun.breach: railgun.armorIgnore, which Hardened Jackets raise). The Railgun implementer owns
// those mechanics; the pierce set here is idempotent (the larger count wins, the loss is the same stat), so a
// bullet gets it once whoever sets it first. Owner: the Gunner mechanic implementer.
import { defineMechanic } from '../../registry';
import { PIERCE_ALL, pct } from './shared';

/**
 * Penetrator Rounds (gateway): "Bullets pierce up to {railgun.passes} enemies, losing {railgun.passLoss} damage per
 * enemy pierced, and every enemy pierced counts as hit for Stun Rounds, Weak Point, Shredder and Ricochet."
 * The pierce is the core's (Shot.pierce, pierceLoss). The counting is in those four mechanics (shared.ts counts()):
 * they look for this mechanic.
 */
export const throughCount = defineMechanic({
  id: 'gunner+railgun.throughCount',
  hooks: {
    fire(ctx, shot) {
      shot.pierce = Math.max(shot.pierce, ctx.stat('railgun.passes'));
      shot.pierceLoss = pct(ctx.stat('railgun.passLoss'));
    },
  },
});

/** Riddle: "Every {gunner+railgun.riddleEvery}th bullet pierces every enemy in its line with no loss of damage."
 *  Counts the tower's own shots (repeats are not counted). */
export const riddle = defineMechanic<{ n: number }>({
  id: 'gunner+railgun.riddle',
  state: () => ({ n: 0 }),
  hooks: {
    fire(ctx, shot) {
      if (shot.cause !== 'attack') return;
      if (++ctx.state.n < ctx.stat('gunner+railgun.riddleEvery')) return;
      ctx.state.n = 0;
      shot.pierce = PIERCE_ALL; shot.pierceLoss = 0; shot.look = 'gunner+railgun.riddle';
    },
  },
});

/**
 * Piercing Crits: "A critical hit pierces every enemy in its line, up to its range, at full damage."
 * The crit is known only when the bullet hits, so the crit hook opens the bullet in flight (Hit.shot is that
 * bullet's Shot): from there it pierces every enemy on its line and loses nothing more. A crit on an enemy the
 * bullet already pierced keeps the damage it had there. How far the line reaches behind the target is the core's
 * in-flight pierce (today a fixed 3 tiles; see the report).
 */
export const overPen = defineMechanic({
  id: 'gunner+railgun.overPen',
  hooks: {
    crit(_ctx, hit) {
      const shot = hit.shot;
      if (!shot || (hit.cause !== 'attack' && hit.cause !== 'repeat')) return;
      shot.pierce = PIERCE_ALL; shot.pierceLoss = 0;
    },
  },
});

/** Kinetic Spike: "Bullets lose no damage as they pierce enemies and gain {gunner+railgun.spike} for each enemy
 *  pierced." The gain is the core's pierceGain: x (1 + spike) at each enemy, so it compounds. */
export const spike = defineMechanic({
  id: 'gunner+railgun.spike',
  hooks: {
    fire(ctx, shot) {
      shot.pierceLoss = 0;
      shot.pierceGain = pct(ctx.stat('gunner+railgun.spike'));
    },
  },
});

/**
 * Rail Round: "Every {gunner+railgun.railEvery}th shot is a rail round: {gunner+railgun.railDamage} damage, piercing
 * every enemy in its line with no loss."
 * Counts the tower's own shots; the counted shot becomes an instant rail (delivery 'line': through the target to
 * the end of the tower's range).
 */
export const railRound = defineMechanic<{ n: number }>({
  id: 'gunner+railgun.railRound',
  state: () => ({ n: 0 }),
  hooks: {
    fire(ctx, shot) {
      if (shot.cause !== 'attack') return;
      if (++ctx.state.n < ctx.stat('gunner+railgun.railEvery')) return;
      ctx.state.n = 0;
      shot.delivery = 'line'; shot.kind = 'slug'; shot.look = 'gunner+railgun.railRound';
      shot.damage *= pct(ctx.stat('gunner+railgun.railDamage'));
      shot.pierce = PIERCE_ALL; shot.pierceLoss = 0;
    },
  },
});

export const RAILGUN = [throughCount, riddle, overPen, spike, railRound];
