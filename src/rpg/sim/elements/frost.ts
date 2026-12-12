// Frost's mechanics, built from the core's primitives and triggers only. Data: src/rpg/data/elements/frost.ts;
// tests: tests/rpg_element_frost.test.ts. Every number is a stat of the tower's sheet (ctx.stat); distances are
// range units converted with units(); shares are percentages on the sheet, divided by 100 once (pct).
//
//  frost.chill     (root)      'tick': the slow, in proportion to the meter (Chill / its most x frost.slow), renewed
//                              every status tick for a little longer than a tick, so it eases off as Chill falls.
//                              The strongest contribution's frost.slow decides; the game's slow cap and boss rule apply.
//  frost.freeze    (root)      'threshold': ctx.freeze (a stun under the boss rule, then the core's immunity: never
//                              frozen back to back), uses frost.freezeCost of the Chill; Absolute Zero (read with
//                              ctx.has) then releases the nova. 'hit': this tower's hits on a frozen enemy deal
//                              frost.brittle extra (Brittle Ice).
//  frost.fracture  (mechanic)  'tick': while the enemy is frozen, ctx.expose for one status tick (the shared extra
//                              damage taken cap).
//  frost.shatter   (mechanic)  'death': an enemy that dies frozen explodes into shards (Crystalline Rupture, read
//                              with ctx.has, makes them chill).
//  frost.residue   (mechanic)  'death': a chilled enemy leaves frozen ground (a zone that slows; Permafrost, read
//                              with ctx.has, makes it chill).
//
// "Frozen": the core's ctx.frozen (any freeze, exact to the tick: the hit that freezes an enemy, whose threshold runs
// just before its 'hit', already counts). The chill's slow is the strongest frost.slow of the contributions on the
// enemy (ctx.best: the strongest applies, never the sum), by the meter's fill.
import { defineElement, units, type ElementCtx } from './core';
import type { Foe } from '../contract';

const pct = (v: number): number => v / 100;

function nova(ctx: ElementCtx, e: Foe): void {
  const r = units(ctx.stat('frost.novaRadius'));
  ctx.spread(e.x, e.y, r, ctx.stat('frost.novaChill'), { targets: ctx.stat('frost.novaTargets'), exclude: e, show: false, burst: true });
  ctx.show(e, e.x, e.y, r);
}

export const ELEMENT = defineElement({
  id: 'frost',
  // the slow a tower's Chill gives at full meter: the strongest contribution is the one that slows the most
  potency: (s) => pct(s['frost.slow'] ?? 0),
  passive: ['frost.rupture', 'frost.permafrost', 'frost.nova'],
  abilities: [
    {
      mechanic: 'frost.chill', on: 'tick',
      run(ctx, e, dt) {
        const cap = ctx.cap(e);
        if (!(cap > 0)) return;
        ctx.slow(e, pct(ctx.best(e, 'frost.slow')) * Math.min(1, ctx.meter(e) / cap), dt + dt);
      },
    },
    {
      mechanic: 'frost.freeze', on: 'threshold',
      run(ctx, e) {
        const secs = ctx.stat('frost.freezeTime');
        if (!(ctx.freeze(e, secs) > 0)) return;
        ctx.consume(e, ctx.meter(e) * pct(ctx.stat('frost.freezeCost')));
        if (ctx.has('frost.nova')) nova(ctx, e);
      },
    },
    {
      mechanic: 'frost.freeze', on: 'hit',
      run(ctx, hit) {
        const e = hit.enemy;
        if (hit.killed || !e.alive || !ctx.frozen(e)) return;
        // the hit's damage before armour: the core scales elemental damage by what the hits landed (rule B)
        ctx.damage(e, hit.amount * pct(ctx.stat('frost.brittle')));
      },
    },
    {
      mechanic: 'frost.fracture', on: 'tick',
      // renewed every status tick for one tick: status ticks run before the towers fire, so no hit falls in a gap;
      // a freeze starts and ends between ticks, so on average it is exposed as long as it is frozen
      run(ctx, e, dt) { if (ctx.frozen(e)) ctx.expose(e, pct(ctx.stat('frost.fracture')), dt); },
    },
    {
      mechanic: 'frost.shatter', on: 'death',
      run(ctx, e) {
        if (!ctx.frozen(e)) return;
        const r = units(ctx.stat('frost.shatterRadius'));
        ctx.explode(e.x, e.y, r, ctx.stat('dps') * pct(ctx.stat('frost.shatterDamage')), {
          targets: ctx.stat('frost.shatterTargets'), exclude: e,
          apply: ctx.has('frost.rupture') ? ctx.stat('frost.shardChill') : 0,
        });
      },
    },
    {
      mechanic: 'frost.residue', on: 'death',
      run(ctx, e) {
        const perma = ctx.has('frost.permafrost');
        ctx.zone({
          x: e.x, y: e.y, r: units(ctx.stat('frost.groundRadius')), seconds: ctx.stat('frost.groundTime'),
          slow: pct(ctx.stat('frost.groundSlow')),
          apply: perma ? ctx.stat('frost.groundChill') : 0,
          power: perma ? 1 : 0.6,
        });
      },
    },
  ],
});
