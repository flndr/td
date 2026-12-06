// The Arc mastery (tree s:arc) on any primary: charge and discharge, jumping hits, shock, conduction, Runaway
// Current, Capacitor Burst. Shared with every '<weapon>+arc' pairing: see ./SHARED.md.
import { defineMechanic, units } from '../../registry';
import { addCharge, conduct, conductedFull, discharge, hitDamage, startChain } from './shared';
import { CHAIN_HIT, CHARGE } from './tags';

/** arc.charge: "Each hit adds {arc.chargePerHit} charge to the enemy. At {arc.chargeMax} it discharges:
 *  {arc.discharge}% of the tower's damage to it, then {arc.jumps} jumps to enemies within {arc.jumpRange}, each
 *  with {arc.jumpShare}% of the discharge."
 *  Hits: the tower's own attacks and repeats, its secondary projectiles and its explosions (a Cannon blast charges
 *  every enemy in it: cannon+arc's gateway). Hits that already come from a discharge (its jumps, an explosion it set
 *  off) never charge, by rule 2, unless Runaway Current's depth allows it. The full hook discharges whoever filled
 *  the charge (a hit, Thunderstrike, a field, a pairing's add), at most once a second per enemy (SPENT). */
export const charge = defineMechanic({
  id: 'arc.charge',
  makes: 'discharge',
  again: 'arc.cascadeDepth',
  listens: ['attack', 'repeat', 'projectile', 'explosion'],
  hooks: {
    hit(ctx, hit) { addCharge(ctx, hit.enemy, ctx.stat('arc.chargePerHit')); },
    full(ctx, e, tag) {
      if (tag.key !== CHARGE.key) return;      // other mechanics' tags with a threshold (fuses, counters)
      discharge(ctx, e);
    },
  },
});

/** arc.jump: "Every hit jumps on to {arc.jumps} enemies within {arc.jumpRange}, one after another, each jump with
 *  {arc.jumpShare}% of the hit's damage." Every hit of the tower's own attack (each enemy a shot pierces too) and
 *  of its repeats; the jumps (cause 'chain') never jump again (makes 'chain'). */
export const jump = defineMechanic({
  id: 'arc.jump',
  makes: 'chain',
  hooks: {
    hit(ctx, hit) {
      startChain(ctx, hit.enemy, {
        name: CHAIN_HIT, cause: 'chain', amount: hitDamage(hit),
        jumps: ctx.stat('arc.jumps'), range: units(ctx.stat('arc.jumpRange')), share: ctx.stat('arc.jumpShare') / 100,
      }, hit.killed);
    },
  },
});

/** arc.shock: "A discharge stuns the charged enemy for {arc.shockTime}s." Every discharge hit of this tower (cause
 *  'discharge': arc.charge's and any pairing's that deals its discharge with that cause). */
export const shock = defineMechanic({
  id: 'arc.shock',
  listens: ['discharge'],
  hooks: {
    hit(ctx, hit) { if (hit.pierced === 0) ctx.stun(hit.enemy, ctx.stat('arc.shockTime')); },
  },
});

/** arc.conduction: "Each jump also leaves {arc.conductShare}% of a hit's charge ({arc.chargePerHit}) on the enemy it
 *  reaches." Every jump of this tower (any chain: discharges, jumping hits, a pairing's arcs). Reading: conduction
 *  spreads charge but never completes one by itself; the enemy then discharges at its next hit, or at once with
 *  Runaway Current (arc.chainReaction). */
export const conduction = defineMechanic({
  id: 'arc.conduction',
  hooks: {
    jump(ctx, j) { conduct(ctx, j.to); },
  },
});

/** arc.chainReaction (Runaway Current): "An enemy whose charge a jump fills discharges at once. Up to
 *  {arc.cascadeDepth} discharges can set one another off." Runs after Conduction on the same jump (order 1); a
 *  discharge set off from a discharge's jump is allowed while the depth is within arc.cascadeDepth (rule 2 with
 *  `again`): the first discharge comes from a hit, then at most arc.cascadeDepth more in a row. 'arc.conductShare'
 *  is Conduction's amount (Runaway Current adds 50 points to it). */
export const chainReaction = defineMechanic({
  id: 'arc.chainReaction',
  makes: 'discharge',
  again: 'arc.cascadeDepth',
  order: 1,
  hooks: {
    jump(ctx, j) {
      if (ctx.stat('arc.conductShare') > 0 && conductedFull(ctx, j.to)) discharge(ctx, j.to);
    },
  },
});

/** arc.capacitor (Capacitor Burst): "Discharges are rare and violent: {arc.chargeMax} charge, {arc.discharge}%
 *  damage, {arc.jumps} jumps, and a stun of {arc.shockTime}s." The numbers are the keystone's mods (read by
 *  arc.charge and arc.shock, which the keystone also grants). What this mechanic adds: the stored charge on the
 *  current target is shown on the tower's charge meter, so the player sees the burst coming. */
export const capacitor = defineMechanic({
  id: 'arc.capacitor',
  hooks: {
    tick(ctx) {
      const max = ctx.stat('arc.chargeMax');
      const e = ctx.target;
      ctx.meter('charge', e && max > 0 ? ctx.tag(e, CHARGE) / max : 0);
    },
  },
});

export const SECONDARY = [charge, jump, shock, conduction, chainReaction, capacitor];
