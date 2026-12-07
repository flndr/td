// gunner+railgun, Piercing Rounds; synergies Kinetic Spike and Rail Round. Builds on the Railgun mastery's piercing (railgun.passThrough: railgun.passes,
// railgun.passLoss). The Railgun implementer owns
// those mechanics; the pierce set here is idempotent (the larger count wins, the loss is the same stat), so a
// bullet gets it once whoever sets it first. Owner: the Gunner mechanic implementer.
import { defineMechanic } from '../../registry';
import { PIERCE_ALL, pct } from './shared';

/**
 * Piercing Rounds (gateway): "Bullets pierce up to {railgun.passes} enemies, losing {railgun.passLoss} damage per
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

/** Kinetic Spike: "Bullets lose no damage as they pierce enemies and gain {gunner+railgun.spike} more at each enemy
 *  they pierce (the gains compound)." The core's pierceGain: x (1 + spike) at each enemy. */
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

export const RAILGUN = [throughCount, spike, railRound];
