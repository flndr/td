// gunner+plasma, Plasma Rounds; synergies Plasma Belt and Disruptor Round. Builds on the Plasma mastery's lent field
// (owned by the Plasma implementer: mechanics/plasma/shared.ts lendField: {plasma.lendShare} of the hit a second for
// {plasma.lendTime} within {plasma.lendRadius}, x{plasma.lendShield} against shields, the stacking rule, paid by
// plasma.lend as the second weapon's damage) and on the core's Disrupted (ctx.disrupt). Nothing of the field is
// written here: this pairing decides which hits leave one (the plasma rounds). Owner: PAIRS-A.
import { defineMechanic } from '../../registry';
import { lendField } from '../plasma/shared';
import { hitPower, perTower } from './shared';

/** The belt: the count toward the next plasma round, the enemy the armed round hits and its shield before the hit. */
const belt = perTower(() => ({ n: 0, armed: -1, shield: 0 }));

/**
 * Plasma Rounds (gateway): "Every {gunner+plasma.roundEvery}th bullet that hits is a plasma round: it deals
 * {gunner+plasma.roundMult} damage and {gunner+plasma.roundShield} to shields, and leaves a plasma field of radius
 * {plasma.lendRadius} under its target for {plasma.lendTime}: every enemy in it takes {plasma.lendShare} of the round
 * a second, {plasma.lendShield} against shields."
 * The count runs over hits of the tower's attacks and repeats on the first enemy they reach (as Explosive Rounds'
 * count does: pierced enemies and ricochets do not count). The Nth hit is made the round before its damage (x
 * roundMult, and x roundShield on the hit's shield multiplier: the Gunner's own is x1, so the round hits shields at
 * x2.5); after it, the round lays its field under the enemy it hit: "the round" is that hit's damage before armour,
 * its crit included. The round itself decides which hits leave a field, so the lent field's "one every
 * {plasma.lendGuard}" guard does not apply (lendField free). Plasma Belt is numbers only (every 4th, a wider field).
 * Disruptor Round (gunner+plasma.disruptor, a switch read here): a shield the round broke (up before the round, gone
 * after it) is Disrupted for {gunner+plasma.disrupt}.
 */
export const round = defineMechanic({
  id: 'gunner+plasma.round',
  hooks: {
    preHit(ctx, hit) {
      const b = belt(ctx);
      b.armed = -1;
      if (hit.pierced > 0) return;
      const need = Math.max(2, Math.round(ctx.stat('gunner+plasma.roundEvery')));
      b.n++;
      if (b.n >= need) {
        b.n = Math.min(b.n - need, need - 1);
        b.armed = hit.enemy.id;
        b.shield = hit.enemy.shield;
        hit.amount *= ctx.stat('gunner+plasma.roundMult');
        hit.shieldMult *= ctx.stat('gunner+plasma.roundShield');
      }
      ctx.pips(b.n, need);
    },
    hit(ctx, hit) {
      if (hit.pierced > 0) return;
      const b = belt(ctx);
      const armed = b.armed === hit.enemy.id;
      b.armed = -1;
      if (!armed) return;
      lendField(ctx, hit.enemy.x, hit.enemy.y, hitPower(hit), { free: true, name: 'gunner+plasma.round' });
      if (ctx.has('gunner+plasma.disruptor') && b.shield > 0 && hit.enemy.shield <= 0) ctx.disrupt?.(hit.enemy, ctx.stat('gunner+plasma.disrupt'));
    },
    off(ctx) { ctx.pips(0, 0); },
  },
});

/** Disruptor Round: "A shield a plasma round breaks cannot regrow for {gunner+plasma.disrupt}: the enemy stays
 *  Disrupted, whoever hits it next." Its x5 rounds are the synergy's numbers; the Disrupted is laid by the round
 *  above (it knows which hit was a round and whether that hit broke the shield). A switch: no hook of its own. */
export const disruptor = defineMechanic({ id: 'gunner+plasma.disruptor', hooks: {} });

export const PLASMA = [round, disruptor];
