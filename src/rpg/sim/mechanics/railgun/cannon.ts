// railgun+cannon, Detonator Slug: "The slug carries a charge that goes off in every enemy it pierces: the line
// becomes a row of explosions." 3 mechanics. The explosions are the Cannon mastery's: their damage is cannon.payload
// (20% via the gateway) of the shot's damage, their radius cannon.radius (2 via the gateway); its Concussion
// (cannon.concussion, the stun of Concussion Line) is passed to every explosion; its Chain Reaction
// (cannon.chainReaction, switched on by Sympathetic Charge) is the Cannon's own kill hook on explosion kills, which
// these explosions feed (cause 'explosion').
//
// Reading (the Cannon mastery's convention): an explosion does not hit the enemy that set it off, unless the mastery's
// Shaped Charge (cannon.shapedCharge) says it does. The pierced enemy took the slug; the explosion throws out around
// it ("hits the enemies beside the line"). Terminal Charge is the exception: the slug comes to rest INSIDE the last
// enemy and the charge goes off there, so that enemy is hit.
import type { ExplodeOpts, Foe } from '../../contract';
import { defineMechanic, units } from '../../registry';
import { count, pct } from './shared';

function opts(ctx: { has(id: string): boolean; stat(id: string): number }, source: Foe, hitSource: boolean): ExplodeOpts {
  const o: ExplodeOpts = {};
  if (!hitSource && !ctx.has('cannon.shapedCharge')) o.exclude = source;
  if (ctx.has('cannon.concussion')) o.stun = ctx.stat('cannon.concussion');
  return o;
}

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
      let amount = s.damage * pct(ctx.stat('cannon.payload'));
      let radius = units(ctx.stat('cannon.radius'));
      if (ctx.has('railgun+cannon.rolling')) {
        const g = Math.pow(1 + pct(ctx.stat('railgun+cannon.growth')), hit.pierced);
        amount *= g; radius *= g;
      }
      if (!(amount > 0) || !(radius > 0)) return;
      ctx.explode(hit.x, hit.y, radius, amount, opts(ctx, hit.enemy, false));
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
      ctx.explode(last.x, last.y, radius, amount, opts(ctx, last, true));
    },
  },
});

export const CANNON = [detonate, terminal, rolling];
