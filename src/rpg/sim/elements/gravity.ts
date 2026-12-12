// Gravity's mechanics, built from the core's primitives and triggers only (ELEMENTS_BUILD.md, "How to build an
// element"). Data: src/rpg/data/elements/gravity.ts; tests: tests/rpg_element_gravity.test.ts. Every number is a stat
// of the tower's sheet (ctx.stat); distances and pull speeds are range units converted with units().
//
// Movement (decision 8, specification section 10): every move is a core pull order (ctx.pull, ctx.displace, a zone's
// pull): back along the lane only, never forward, never off the lane, at most ELEMENT_LIMITS.pull.perTick a tick from
// all sources together, within a life budget per enemy and less for large enemies, champions and bosses. Gravity
// keeps no state of its own: per-enemy guards are the core's readyOn slots (0 wave, 1 field, 2 reverse pull, 3 well,
// 4 implosion).
//
//  gravity.pressure    (root)      'tick': Pressure slows, by its fill x the strongest {gravity.slow} on it (ctx.best;
//                                  the game's slow cap applies).
//  gravity.compaction  (mechanic)  'tick': Pressure a second per close neighbour (bounded count).
//  gravity.wave        (mechanic)  'apply': a hit leaving {gravity.waveAt} Pressure pulls the enemies around the
//                                  struck one back towards it (once per enemy per {gravity.waveGuard}).
//  gravity.singularity (keystone)  'apply': the same hit leaves a pulling field (a zone with `pull`) on the lane.
//  gravity.implode     (mechanic)  'threshold': the implosion (Gravitational Collapse, read with ctx.has, makes it
//                                  wait for the enemy's maximum Pressure, use all of it, scale with it and pull the
//                                  enemies around in). Every pull is along the lane: only enemies at most the radius
//                                  further along the lane than the anchor (the core's rule, review finding 10).
//  Singularity anchors at the affected enemy for every weapon (section 10 allows an impact, an affected enemy or a
//  weapon's area "depending on the delivery profile"; a shell's impact is where its target stands).
//  gravity.reverse     (mechanic)  'apply': a hit leaving {gravity.pushAt} Pressure displaces the enemy back.
//  gravity.well        (keystone)  'apply': the same hit leaves a well (a zone with a severe `slow` and a weak `pull`).
import { defineElement, units, type ElementCtx } from './core';
import type { Foe } from '../contract';

const pct = (v: number): number => v / 100;

/** Whether a zone of this tower and mechanic already covers e (then no new one is made: zones expire and move on
 *  with the enemies instead of being renewed in one place for ever). */
function covered(ctx: ElementCtx, e: Foe, mechanic: string): boolean {
  for (const z of ctx.zonesAt(e.x, e.y)) if (z.tower === ctx.tower.id && z.mechanic === mechanic) return true;
  return false;
}

export const ELEMENT = defineElement({
  id: 'gravity',
  // the strongest contribution is the tower with the most direct DPS (Gravity deals no damage over time)
  potency: (s) => s.dps ?? 0,
  passive: ['gravity.collapse'],
  abilities: [
    {
      mechanic: 'gravity.pressure', on: 'tick',
      run(ctx, e, dt) {
        const cap = ctx.cap(e);
        if (!(cap > 0)) return;
        const fill = Math.min(1, ctx.meter(e) / cap);
        // the strongest gravity.slow of the contributions on the enemy (ctx.best), not the strongest contribution's
        ctx.slow(e, fill * pct(ctx.best(e, 'gravity.slow')), dt + 0.1);
      },
    },
    {
      mechanic: 'gravity.compaction', on: 'tick',
      run(ctx, e, dt) {
        const n = Math.min(ctx.stat('gravity.compactNeighbours'), ctx.near(e.x, e.y, units(ctx.stat('gravity.compactRadius')), e).length);
        if (n > 0) ctx.apply(e, ctx.stat('gravity.compactPressure') * n * dt);
      },
    },
    {
      mechanic: 'gravity.wave', on: 'apply',
      run(ctx, e) {
        if (ctx.meter(e) < ctx.stat('gravity.waveAt') || !ctx.readyOn(e, 0, ctx.stat('gravity.waveGuard'))) return;
        ctx.pull(e, units(ctx.stat('gravity.pullRadius')), units(ctx.stat('gravity.wavePull')));
      },
    },
    {
      mechanic: 'gravity.singularity', on: 'apply',
      run(ctx, e) {
        if (ctx.meter(e) < ctx.stat('gravity.waveAt') || covered(ctx, e, 'gravity.singularity') || !ctx.readyOn(e, 1, ctx.stat('gravity.waveGuard'))) return;
        ctx.zone({
          x: e.x, y: e.y, r: units(ctx.stat('gravity.pullRadius')), seconds: ctx.stat('gravity.fieldTime'),
          pull: units(ctx.stat('gravity.fieldPull')), every: 0.25, merge: false,
        });
      },
    },
    {
      mechanic: 'gravity.implode', on: 'threshold',
      run(ctx, e) {
        const full = ctx.has('gravity.collapse');
        const meter = ctx.meter(e);
        // Gravitational Collapse (specification section 10): "enemies reaching MAXIMUM gravitational pressure implode"
        // (the enemy's meter cap, not implodeAt); below it the implosion waits for a later threshold
        if (full && meter < ctx.cap(e) - 1e-6) return;
        if (!ctx.readyOn(e, 4, ctx.stat('gravity.implodeGuard'))) return;
        const used = ctx.consume(e, full ? meter : meter * pct(ctx.stat('gravity.implodeCost')));
        if (!(used > 0)) return;
        const per = ctx.stat('dps') * pct(ctx.stat('gravity.implodeDamage'));
        const amount = full ? per * ctx.stat('gravity.collapseBonus') * (used / Math.max(1, ctx.stat('gravity.implodeAt'))) : per;
        const r = units(ctx.stat('gravity.implodeRadius'));
        ctx.explode(e.x, e.y, r, amount, { targets: ctx.stat('gravity.implodeTargets') });
        if (full && e.alive) ctx.pull(e, r, units(ctx.stat('gravity.collapsePull')));
      },
    },
    {
      mechanic: 'gravity.reverse', on: 'apply',
      run(ctx, e) {
        if (ctx.meter(e) < ctx.stat('gravity.pushAt') || !ctx.readyOn(e, 2, ctx.stat('gravity.pushGuard'))) return;
        if (ctx.displace(e, units(ctx.stat('gravity.pushBack'))) > 0) ctx.show(e, e.x, e.y);
      },
    },
    {
      mechanic: 'gravity.well', on: 'apply',
      run(ctx, e) {
        if (ctx.meter(e) < ctx.stat('gravity.pushAt') || covered(ctx, e, 'gravity.well') || !ctx.readyOn(e, 3, ctx.stat('gravity.pushGuard'))) return;
        ctx.zone({
          x: e.x, y: e.y, r: units(ctx.stat('gravity.wellRadius')), seconds: ctx.stat('gravity.wellTime'),
          slow: pct(ctx.stat('gravity.wellSlow')), pull: units(ctx.stat('gravity.wellPull')), every: 0.25, merge: false,
        });
      },
    },
  ],
});
