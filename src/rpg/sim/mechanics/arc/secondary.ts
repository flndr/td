// The Arc mastery (tree s:arc) on any primary: charge and discharge, shock, conduction, Runaway
// Current, Capacitor Burst. Shared with every '<weapon>+arc' pairing: see ./SHARED.md.
import { defineMechanic } from '../../registry';
import { addCharge, conduct, discharge, viaJump } from './shared';
import { CHAIN_DISCHARGE, CHARGE } from './tags';

/** arc.charge: "Each hit adds {arc.chargePerHit} charge to the enemy. At {arc.chargeMax} it discharges:
 *  {arc.discharge}% of the tower's damage to it, then {arc.jumps} jumps to enemies within {arc.jumpRange}, each
 *  with {arc.jumpShare}% of the discharge. One blast or one piercing shot charges at most {arc.areaCharge} enemies."
 *  Hits: the tower's own attacks and repeats, its secondary projectiles and its explosions. The cap (round 2, the
 *  lead's ruling 5: charge on every enemy of a blast multiplied with crowd size): of one explosion (Hit.group) the
 *  first {arc.areaCharge} enemies it hits; of one piercing shot the target and the next enemies up to
 *  {arc.areaCharge} in all (Hit.pierced). Hits that already come from a discharge (its jumps, an explosion it set
 *  off) never charge, by rule 2, unless Runaway Current's depth allows it. The full hook discharges whoever filled
 *  the charge (a hit, Thunderstrike, a field, a pairing's add), at most once per {arc.dischargeGuard} per enemy
 *  (SPENT) - except a charge completed through a jump (ctx.lineage holds 'chain': Conduction), which waits for the
 *  enemy's next hit; Runaway Current discharges those. Reading: an explosion set off by a jump counts as part of
 *  that jump. On a Beam each tick is a hit (beam+arc scales arc.chargePerHit x0.1 for that). */
export const charge = defineMechanic<{ group: number; n: number }>({
  id: 'arc.charge',
  makes: 'discharge',
  again: 'arc.cascadeDepth',
  listens: ['attack', 'repeat', 'projectile', 'explosion'],
  state: () => ({ group: 0, n: 0 }),
  hooks: {
    hit(ctx, hit) {
      // the cap on crowd size (ruling 5): one blast or one piercing shot charges at most {arc.areaCharge} enemies
      const cap = ctx.stat('arc.areaCharge');
      if (hit.pierced >= cap) return;                          // the target is pierced 0, the next enemies 1, 2 ...
      if (hit.cause === 'explosion' && hit.group !== 0) {
        const st = ctx.state;
        if (st.group !== hit.group) { st.group = hit.group; st.n = 0; }
        if (++st.n > cap) return;
      }
      addCharge(ctx, hit.enemy, ctx.stat('arc.chargePerHit'));
    },
    full(ctx, e, tag) {
      if (tag.key !== CHARGE.key) return;      // other mechanics' tags with a threshold (fuses, counters)
      if (viaJump(ctx)) return;                // filled by a jump: Runaway Current's, or the next hit's
      discharge(ctx, e);
    },
  },
});

/** arc.shock: "A discharge stuns the charged enemy for {arc.shockTime}s." Every Arc discharge of this tower: the
 *  hit of cause 'discharge' named 'arc.charge' (arc.charge's, Runaway Current's and any pairing's discharge() call).
 *  Other stored-energy hits (the Beam's Capacitor pulses, Snap Line) are not Arc discharges. */
export const shock = defineMechanic({
  id: 'arc.shock',
  listens: ['discharge'],
  hooks: {
    hit(ctx, hit) { if (hit.name === CHAIN_DISCHARGE && hit.pierced === 0) ctx.stun(hit.enemy, ctx.stat('arc.shockTime')); },
  },
});

/** arc.conduction: "Each jump also leaves {arc.conductShare}% of a hit's charge ({arc.chargePerHit}) on the enemy it
 *  reaches." Every jump of this tower (any chain: discharges, a pairing's arcs). A charge it completes is "filled by
 *  a jump": the enemy discharges at its next hit, or at once with Runaway Current. */
export const conduction = defineMechanic({
  id: 'arc.conduction',
  hooks: {
    jump(ctx, j) { conduct(ctx, j.to); },
  },
});

/** arc.chainReaction (Runaway Current): "An enemy whose charge a jump fills discharges at once. Up to
 *  {arc.cascadeDepth} discharges in a row after the first." Its full hook takes exactly the charges completed
 *  through a jump (ctx.lineage holds 'chain'; arc.charge takes the others). A discharge whose lineage already holds
 *  a discharge is allowed while the depth is within arc.cascadeDepth (rule 2 with `again`): a hit-filled discharge's
 *  jumps fill at depth 1, the next at 2, the next at 3: arc.cascadeDepth discharges after the first.
 *  {arc.conductShare} is Conduction's amount (Runaway Current adds to it and grants Conduction). */
export const chainReaction = defineMechanic({
  id: 'arc.chainReaction',
  makes: 'discharge',
  again: 'arc.cascadeDepth',
  hooks: {
    full(ctx, e, tag) {
      if (tag.key !== CHARGE.key || !viaJump(ctx) || !(ctx.stat('arc.conductShare') > 0)) return;
      discharge(ctx, e);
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

export const SECONDARY = [charge, shock, conduction, chainReaction, capacitor];
