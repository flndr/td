// Fire's mechanics, built from the core's primitives and triggers only. Data: src/rpg/data/elements/fire.ts; tests:
// tests/rpg_element_fire.test.ts. Every number is a stat of the tower's sheet (ctx.stat); distances are range units
// converted with units(). Heat's fall-off is the meter's decay (ElementDef.status.decay), run by the core.
//
//  fire.burning      (root)      'tick': from {fire.igniteAt} Heat the enemy burns: the status's damage over time,
//                                split by the contributions (ctx.dot). Below it, nothing.
//  fire.critical     (mechanic)  'threshold': at {fire.blastAt} Heat the enemy explodes (ctx.consume, ctx.explode),
//                                once per {fire.blastGuard} per enemy (readyOn slot 0).
//  fire.chain        (keystone)  read with ctx.has by the explosion: it uses all the Heat and gives each other enemy
//                                hit {fire.chainHeat} of it at the next depth, while the depth is below
//                                {fire.chainDepth}: hot neighbours reach the threshold and explode in turn. Bounded by
//                                depth, targets, the per-enemy guard, and the Heat used (an explosion empties its enemy).
//  fire.residue      (mechanic)  'death': a burning enemy leaves ground fire (ctx.zone; merges with a near one).
//  fire.scorched     (keystone)  read with ctx.has by the residue: the ground fire also builds Heat.
//  fire.firestorm    (keystone)  'tick' and 'death' read it: spreads below {fire.generations} depth spread again.
//  fire.transmission (mechanic)  'tick': a very hot enemy passes Heat to its nearest neighbours, once per
//                                {fire.spreadEvery} per enemy (readyOn slot 1); first-hand Heat only (depth 0) unless
//                                Firestorm.
//  fire.ignition     (mechanic)  'death': a burning enemy passes Heat on; first-hand only unless Firestorm. Runs after
//                                the residue (an enemy takes one spread of an element per spreadGuard anyway).
import { defineElement, units, type ElementCtx } from './core';
import type { Foe } from '../contract';
import { ELEMENT_LIMITS as LIM } from '../rules';

const pct = (v: number): number => v / 100;

const burning = (ctx: ElementCtx, e: Foe): boolean => ctx.meter(e) >= ctx.stat('fire.igniteAt');
/** Whether a spread of this contribution may spread on: first-hand Heat, or Firestorm below its generations. */
const mayPass = (ctx: ElementCtx): boolean => ctx.depth === 0 || (ctx.has('fire.firestorm') && ctx.depth < ctx.stat('fire.generations'));

/** Scratch for pass(): the enemies picked (reused, emptied every call; no state is kept between calls). */
const picked: Foe[] = [];

/** Burning spreads to enemies that are NOT burning yet (Heat below {fire.igniteAt}): the {targets} nearest such
 *  enemies within {fire.spreadRadius} each get {share} of e's Heat, one depth deeper (never past the core's depth).
 *  The condition bounds it: an enemy that burns takes no more Heat by spreading, so spreads cannot feed each other
 *  in a loop; only the towers' own fire keeps a group hot.
 *  (ctx.spread gives to the nearest enemies whatever their meter, so the pick is made here and the Heat given with
 *  ctx.apply; the core's spread has no filter. See the report.) */
function pass(ctx: ElementCtx, e: Foe, share: number, targets: number): number {
  const amount = ctx.meter(e) * pct(share);
  const depth = ctx.depth + 1;
  if (!(amount > 0) || targets < 1 || depth > LIM.depth) return 0;
  const ignite = ctx.stat('fire.igniteAt');
  const list = ctx.near(e.x, e.y, units(ctx.stat('fire.spreadRadius')), e);
  picked.length = 0;
  for (let k = 0; k < targets; k++) {
    let best: Foe | null = null, bd = Infinity;
    for (const o of list) {
      if (!o.alive || picked.includes(o) || ctx.meter(o) >= ignite) continue;
      const d = (o.x - e.x) * (o.x - e.x) + (o.y - e.y) * (o.y - e.y);
      if (d < bd || (d === bd && best && o.id < best.id)) { bd = d; best = o; }
    }
    if (!best) break;
    picked.push(best);
  }
  let n = 0;
  for (const o of picked) if (ctx.apply(o, amount, { depth }) > 0) { n++; ctx.show(o, o.x, o.y); }
  picked.length = 0;
  if (n > 0) ctx.show(e, e.x, e.y);
  return n;
}

export const ELEMENT = defineElement({
  id: 'fire',
  // damage a second of one point of Heat while burning: {fire.burn} % of the tower's direct DPS
  potency: (s) => (s.dps ?? 0) * pct(s['fire.burn'] ?? 0),
  passive: ['fire.chain', 'fire.scorched', 'fire.firestorm'],
  abilities: [
    { mechanic: 'fire.burning', on: 'tick', run(ctx, e, dt) { if (burning(ctx, e)) ctx.dot(e, dt); } },
    {
      mechanic: 'fire.transmission', on: 'tick',
      run(ctx, e) {
        if (ctx.meter(e) < ctx.stat('fire.spreadAt') || !mayPass(ctx)) return;
        if (!ctx.readyOn(e, 1, ctx.stat('fire.spreadEvery'))) return;
        pass(ctx, e, ctx.stat('fire.spreadShare'), ctx.stat('fire.spreadTargets'));
      },
    },
    {
      mechanic: 'fire.critical', on: 'threshold',
      run(ctx, e) {
        if (!ctx.readyOn(e, 0, ctx.stat('fire.blastGuard'))) return;
        const chain = ctx.has('fire.chain');
        const meter = ctx.meter(e);
        const used = ctx.consume(e, chain ? meter : meter * pct(ctx.stat('fire.blastCost')));
        if (!(used > 0)) return;
        const amount = ctx.stat('dps') * pct(ctx.stat('fire.blastDamage'));
        const r = units(ctx.stat('fire.blastRadius'));
        const targets = ctx.stat('fire.blastTargets');
        // Chain Combustion: the other enemies hit share {fire.chainHeat} of the Heat used (never more in all than
        // that share: a chain loses Heat at every step and dies out), one depth deeper, while below the chain's depth
        const others = Math.max(0, targets - 1);
        const n = Math.min(others, ctx.near(e.x, e.y, r, e).length);
        const give = chain && n > 0 && ctx.depth + 1 < ctx.stat('fire.chainDepth') ? (used * pct(ctx.stat('fire.chainHeat'))) / n : 0;
        ctx.damage(e, amount);
        if (others > 0) ctx.explode(e.x, e.y, r, amount, { targets: others, exclude: e, apply: give });
      },
    },
    {
      mechanic: 'fire.residue', on: 'death',
      run(ctx, e) {
        if (!burning(ctx, e)) return;
        const scorched = ctx.has('fire.scorched');
        ctx.zone({
          x: e.x, y: e.y, r: units(ctx.stat('fire.groundRadius')), seconds: ctx.stat('fire.groundTime'),
          dps: ctx.stat('dps') * pct(ctx.stat('fire.groundDamage')),
          every: LIM.zones.every,
          power: scorched ? 1 : 0.6,
        });
      },
    },
    {
      // Scorched Earth: the ground fire heats the enemies in it, but only up to {fire.groundHeatMax} Heat (a fire on
      // the ground keeps passing enemies burning low; the towers' own fire takes them higher)
      mechanic: 'fire.residue', on: 'zoneTick',
      run(ctx, _zone, e) {
        if (!ctx.has('fire.scorched')) return;
        const room = ctx.stat('fire.groundHeatMax') - ctx.meter(e);
        if (room > 0) ctx.apply(e, Math.min(room, ctx.stat('fire.groundHeat') * LIM.zones.every));
      },
    },
    {
      mechanic: 'fire.ignition', on: 'death',
      run(ctx, e) {
        if (!burning(ctx, e) || !mayPass(ctx)) return;
        pass(ctx, e, ctx.stat('fire.deathShare'), ctx.stat('fire.deathTargets'));
      },
    },
  ],
});
