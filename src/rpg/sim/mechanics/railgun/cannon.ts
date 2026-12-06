// railgun+cannon, Detonator Slug: "The slug carries a charge that goes off in every enemy it pierces: the line
// becomes a row of explosions." 3 mechanics. The explosions are the Cannon mastery's (cannonExplosion() in
// mechanics/cannon/shared.ts, its owner's): cannon.payload (20% via the gateway) of the shot's damage within
// cannon.radius (2 via the gateway), sparing the enemy that set it off unless the mastery's Shaped Charge says
// otherwise. What follows from such an explosion is the mastery's own: Concussion (cannon.concussion, the stun of
// Concussion Line) stuns in every explosion it counts as added (its names, and every '<weapon>+cannon.' name), Chain
// Reaction (cannon.chainReaction, Sympathetic Charge) takes their kills.
//
// Terminal Charge: the slug comes to rest INSIDE the last enemy and the charge goes off there, so that enemy is hit.
import { defineMechanic, units } from '../../registry';
import { cannonExplosion } from '../cannon/shared';
import { count, pct } from './shared';

/** Detonator Slug (the gateway): "Every enemy the shot pierces explodes: {cannon.payload} of the shot's damage to
 *  every enemy within {cannon.radius}." Every enemy a rail hits (side lines too; the shot's damage is that rail's
 *  Shot.damage). Rolling Charge makes each explosion along a rail (by Hit.pierced) (1 + growth) times bigger and
 *  stronger than the one before. makes 'explosion': an explosion never detonates again. */
export const detonate = defineMechanic({
  id: 'railgun+cannon.detonate',
  makes: 'explosion',
  hooks: {
    hit(ctx, hit) {
      const s = hit.shot;
      if (!s || s.delivery !== 'line') return;
      const g = ctx.has('railgun+cannon.rolling') ? Math.pow(1 + pct(ctx.stat('railgun+cannon.growth')), hit.pierced) : 1;
      // reads 'cannon.payload' and 'cannon.radius'
      cannonExplosion(ctx, hit.x, hit.y, s.damage, hit.enemy, { mult: g, radiusMul: g, name: 'railgun+cannon.detonate' });
    },
  },
});

/** Rolling Charge: "Each explosion along the line is {railgun+cannon.growth} bigger and stronger than the one before."
 *  Switched on here; Detonator Slug applies it (radius and damage, compounding along the rail). */
export const rolling = defineMechanic({ id: 'railgun+cannon.rolling', hooks: {} });

/** Terminal Charge: "No explosions along the line: the slug comes to rest in the last enemy it pierces and explodes
 *  for {railgun+cannon.terminal} of its damage within {cannon.radius}." (The node revokes Detonator Slug.) "Its
 *  damage": what the slug carried into that enemy, the shot's damage after the loss (or gain) at every enemy before
 *  it. No enemy hit, no explosion. */
export const terminal = defineMechanic({
  id: 'railgun+cannon.terminal',
  makes: 'explosion',
  hooks: {
    land(ctx, L) {
      const n = L.hits.length;
      if (n === 0 || L.shot.delivery !== 'line') return;
      const last = L.hits[n - 1];
      const s = L.shot;
      const carried = s.damage * Math.pow(Math.max(0, 1 - s.pierceLoss) * (1 + s.pierceGain), count(L.pierced));
      const amount = carried * pct(ctx.stat('railgun+cannon.terminal'));
      const radius = units(ctx.stat('cannon.radius'));
      if (!(amount > 0) || !(radius > 0)) return;
      ctx.explode(last.x, last.y, radius, amount, { name: 'railgun+cannon.terminal' });
    },
  },
});

export const CANNON = [detonate, terminal, rolling];
