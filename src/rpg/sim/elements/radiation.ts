// Radiation's mechanics, built from the core's primitives and triggers only. Data: src/rpg/data/elements/radiation.ts;
// tests: tests/rpg_element_radiation.test.ts. Every number is a stat of the tower's sheet (ctx.stat); distances are
// range units converted with units(); shares in % on the sheet, fractions here.
//
//  radiation.contamination      (root)      'tick': MODIFY_VULNERABILITY (ctx.expose) and MODIFY_HEALING /
//                                           MODIFY_REGENERATION (ctx.healCut, ctx.regenCut) in proportion to the
//                                           meter, held for two status ticks and renewed every tick: the effect ends
//                                           half a second after the status does. Radiation deals no damage over time.
//                                           The expose is the game's 'exposed' (CAPS.damageTaken, shared with marks).
//  radiation.transfer           (mechanic)  'tick': an enemy at transferAt or more passes a share of its meter to
//                                           the nearest CLEAN enemies (no Contamination yet), once per transferEvery
//                                           (per-enemy cooldown, slot 1). First-hand Contamination only (depth 0);
//                                           with Contagion (keystone, ctx.has) down to `generations`. Only clean
//                                           enemies: two contaminated enemies never keep each other's status alive.
//  radiation.deathContamination (mechanic)  'death': spreads deathShare of the meter (depth 0; Contagion: deeper).
//  radiation.critical           (mechanic)  'threshold': a radioactive blast, consuming criticalCost of the meter, at
//                                           most once per blastGuard per enemy (slot 0). Critical Mass (keystone,
//                                           ctx.has) makes it stronger and split massShare of what it used among
//                                           the enemies hit (a chain of blasts fades out).
//  radiation.residue            (mechanic)  'death': fallout on the ground that applies Contamination (zone `apply`);
//                                           'zoneTick': with Nuclear Fallout (keystone, ctx.has) the zone itself
//                                           exposes and cuts healing and regeneration of the enemies inside.
import { defineElement, units, type ElementCtx } from './core';
import { ELEMENT_LIMITS as LIM } from '../rules';
import type { Foe } from '../contract';

const pct = (v: number): number => v / 100;
/** How long the effects of one status tick hold: two status ticks, so that they never lapse while renewed. */
const HOLD = 2 * LIM.tick;

/** The vulnerability, healing and regeneration cut of `meter` points for the acting tower. */
function irradiate(ctx: ElementCtx, e: Foe, meter: number, seconds: number): void {
  const vuln = meter * pct(ctx.stat('radiation.vulnerability'));
  const cut = meter * pct(ctx.stat('radiation.cut'));
  if (vuln > 0) ctx.expose(e, vuln, seconds);
  if (cut > 0) { ctx.healCut(e, cut, seconds); ctx.regenCut(e, cut, seconds); }
}

/** Whether a contribution at this depth may pass Contamination on (first hand; with Contagion, its generations). */
function mayPass(ctx: ElementCtx): boolean {
  return ctx.depth === 0 || (ctx.has('radiation.contagion') && ctx.depth < ctx.stat('radiation.generations'));
}

// a scratch list for the transfer's nearest clean enemies (no state of enemies is kept in it between calls)
const pick: Foe[] = [];
const dist: number[] = [];

export const ELEMENT = defineElement({
  id: 'radiation',
  // application strength: the extra damage taken per point of Contamination (decides "the strongest" contribution)
  potency: (s) => pct(s['radiation.vulnerability'] ?? 0),
  passive: ['radiation.contagion', 'radiation.criticalMass', 'radiation.nuclearFallout'],
  abilities: [
    { mechanic: 'radiation.contamination', on: 'tick', run(ctx, e) { irradiate(ctx, e, ctx.meter(e), HOLD); } },
    {
      mechanic: 'radiation.transfer', on: 'tick',
      run(ctx, e) {
        const meter = ctx.meter(e);
        if (meter < ctx.stat('radiation.transferAt') || !mayPass(ctx)) return;
        const want = ctx.stat('radiation.transferTargets');
        // the per-enemy cooldown first (it also spaces out the query when no clean enemy is near)
        if (!(want > 0) || !ctx.readyOn(e, 1, ctx.stat('radiation.transferEvery'))) return;
        // the nearest clean enemies within the radius (a query buffer: copied before anything else runs)
        pick.length = 0; dist.length = 0;
        for (const o of ctx.near(e.x, e.y, units(ctx.stat('radiation.spreadRadius')), e)) {
          if (ctx.on(o)) continue;
          const d = Math.hypot(o.x - e.x, o.y - e.y);
          let i = pick.length;
          if (i >= want && d >= dist[i - 1]) continue;
          if (i < want) { pick.push(o); dist.push(d); } else i--;
          while (i > 0 && dist[i - 1] > d) { pick[i] = pick[i - 1]; dist[i] = dist[i - 1]; i--; }
          pick[i] = o; dist[i] = d;
        }
        if (!pick.length) return;
        const amount = meter * pct(ctx.stat('radiation.transferShare'));
        for (const o of pick) ctx.apply(o, amount, { depth: ctx.depth + 1 });
        pick.length = 0; dist.length = 0;
        ctx.show(e, e.x, e.y, units(ctx.stat('radiation.spreadRadius')));
      },
    },
    {
      mechanic: 'radiation.deathContamination', on: 'death',
      run(ctx, e) {
        if (!mayPass(ctx)) return;
        const amount = ctx.meter(e) * pct(ctx.stat('radiation.deathShare'));
        const n = ctx.spread(e.x, e.y, units(ctx.stat('radiation.spreadRadius')), amount, { targets: ctx.stat('radiation.deathTargets'), exclude: e });
        if (n > 0) ctx.show(e, e.x, e.y);
      },
    },
    {
      mechanic: 'radiation.critical', on: 'threshold',
      run(ctx, e) {
        if (!ctx.readyOn(e, 0, ctx.stat('radiation.blastGuard'))) return;
        const mass = ctx.has('radiation.criticalMass');
        const used = ctx.consume(e, ctx.meter(e) * pct(ctx.stat('radiation.criticalCost')));
        if (!(used > 0)) return;
        const amount = ctx.stat('dps') * pct(ctx.stat('radiation.blastDamage')) * (mass ? ctx.stat('radiation.massBonus') : 1);
        const r = units(ctx.stat('radiation.blastRadius'));
        const targets = ctx.stat('radiation.blastTargets');
        // Critical Mass passes on a share of what the blast used, split among the enemies it hits: never more in all
        // than that share, so a chain of blasts fades out
        const n = Math.max(1, Math.min(targets, ctx.near(e.x, e.y, r).length));
        ctx.explode(e.x, e.y, r, amount, { targets, apply: mass ? (used * pct(ctx.stat('radiation.massShare'))) / n : 0 });
      },
    },
    {
      mechanic: 'radiation.residue', on: 'death',
      run(ctx, e) {
        const nuclear = ctx.has('radiation.nuclearFallout');
        ctx.zone({
          x: e.x, y: e.y, r: units(ctx.stat('radiation.zoneRadius')), seconds: ctx.stat('radiation.zoneTime'),
          apply: ctx.stat('radiation.zoneApply'), power: nuclear ? 1 : 0.6,
        });
      },
    },
    {
      mechanic: 'radiation.residue', on: 'zoneTick',
      run(ctx, _zone, e) {
        if (!ctx.has('radiation.nuclearFallout')) return;
        const seconds = LIM.zones.every + LIM.tick;
        ctx.expose(e, pct(ctx.stat('radiation.falloutVuln')), seconds);
        const cut = pct(ctx.stat('radiation.falloutCut'));
        ctx.healCut(e, cut, seconds);
        ctx.regenCut(e, cut, seconds);
      },
    },
  ],
});
