// Corrosion's mechanics, built from the core's primitives and triggers only. Data: src/rpg/data/elements/corrosion.ts;
// tests: tests/rpg_element_corrosion.test.ts. Every number is a stat of the tower's sheet (ctx.stat); distances are
// range units converted with units(); shares are percent on the sheet, fractions in ctx calls (pct()).
//
//  corrosion.base        (root)      'tick': MODIFY_ARMOR. The strongest contribution's tower shreds a share of the
//                                    enemy's armour in proportion to the meter ({corrosion.strip} per 10, at most
//                                    {corrosion.most}), through the game's one shred cap. ONE shred per enemy for
//                                    the element (enemy triggers run once per mechanic), so two Corrosion towers
//                                    fill the meter faster but never stack two shreds. With Armour Dissolution (a
//                                    keystone read with ctx.has) a full meter adds {corrosion.dissolveShred}.
//                                    The shred is SET every status tick for {corrosion.linger} (the core's `set`): it
//                                    follows the meter. Acid Wasteland's pool shred is the tower's most, held.
//  corrosion.exposed     (mechanic)  'tick': MODIFY_VULNERABILITY at {corrosion.exposedAt} Corrosion (+ the
//                                    keystone's {corrosion.dissolveDamage} at a full meter), under the damage-taken cap.
//  corrosion.residue     (mechanic)  'death': an acid pool (CREATE_GROUND_ZONE) that applies Corrosion and deals a
//                                    little damage; 'zoneTick': with Acid Wasteland (read with ctx.has) the pool also
//                                    shreds at once at the tower's most.
//  corrosion.fatigue     (mechanic)  'tick': fatigue stacks (ACCUMULATE, bounded by the rupture threshold) and
//                                    structural damage in proportion to the meter.
//  corrosion.rupture     (mechanic)  'tick': at {corrosion.ruptureAt} fatigue, CONSUME_STACKS and AREA_DAMAGE
//                                    (guarded per enemy). Structural Collapse (ctx.has) multiplies it and shares
//                                    {corrosion.collapseCorrosion} Corrosion among those hit (split: a chain dies out;
//                                    the core's depth bounds it too).
import { defineElement, units, type ElementCtx } from './core';
import type { Foe } from '../contract';

const pct = (v: number): number => v / 100;

/** Share of armour this tower's Corrosion takes from e now (0..1, before the shared cap). */
function shredShare(ctx: ElementCtx, e: Foe): number {
  const meter = ctx.meter(e);
  let share = Math.min(pct(ctx.stat('corrosion.most')), (meter / 10) * pct(ctx.stat('corrosion.strip')));
  if (ctx.has('corrosion.dissolution') && meter >= ctx.cap(e)) share += pct(ctx.stat('corrosion.dissolveShred'));
  return share;
}

/** Whether e stands in one of the acting tower's acid pools. */
function inPool(ctx: ElementCtx, e: Foe): boolean {
  for (const z of ctx.zonesAt(e.x, e.y)) if (z.tower === ctx.tower.id && z.mechanic === 'corrosion.residue') return true;
  return false;
}

export const ELEMENT = defineElement({
  id: 'corrosion',
  // a tower's application strength: the share of armour its Corrosion takes at a full meter (a branch A tower wins)
  potency: (s) => Math.min(s['corrosion.most'] ?? 0, 10 * (s['corrosion.strip'] ?? 0)),
  passive: ['corrosion.dissolution', 'corrosion.wasteland', 'corrosion.collapse'],
  abilities: [
    {
      mechanic: 'corrosion.base', on: 'tick',
      run(ctx, e) {
        const share = shredShare(ctx, e);
        // SET (core `set`): the shred follows the meter, down too (a collapse that used Corrosion); inside one of this
        // tower's Acid Wasteland pools it is the pool's (the tower's most)
        const most = ctx.has('corrosion.wasteland') && inPool(ctx, e) ? pct(ctx.stat('corrosion.most')) : 0;
        ctx.shred(e, Math.max(share, most), ctx.stat('corrosion.linger'), { set: true });
      },
    },
    {
      mechanic: 'corrosion.exposed', on: 'tick',
      run(ctx, e) {
        const meter = ctx.meter(e);
        if (meter < ctx.stat('corrosion.exposedAt')) return;
        let share = pct(ctx.stat('corrosion.exposed'));
        if (ctx.has('corrosion.dissolution') && meter >= ctx.cap(e)) share += pct(ctx.stat('corrosion.dissolveDamage'));
        ctx.expose(e, share, ctx.stat('corrosion.linger'));
      },
    },
    {
      mechanic: 'corrosion.fatigue', on: 'tick',
      run(ctx, e, dt) {
        const fill = ctx.cap(e) > 0 ? ctx.meter(e) / ctx.cap(e) : 0;
        if (!(fill > 0)) return;
        ctx.addStacks(e, ctx.stat('corrosion.fatigueRate') * fill * dt, ctx.stat('corrosion.ruptureAt'));
        ctx.damage(e, ctx.stat('dps') * pct(ctx.stat('corrosion.fatigue')) * fill * dt);
      },
    },
    {
      mechanic: 'corrosion.rupture', on: 'tick',
      run(ctx, e) {
        if (!e.alive || ctx.stacks(e) < ctx.stat('corrosion.ruptureAt')) return;
        if (!ctx.readyOn(e, 0, ctx.stat('corrosion.ruptureGuard'))) return;
        ctx.consumeStacks(e, ctx.stacks(e));
        const collapse = ctx.has('corrosion.collapse');
        const r = units(ctx.stat('corrosion.ruptureRadius'));
        const targets = ctx.stat('corrosion.ruptureTargets');
        const total = ctx.stat('dps') * pct(ctx.stat('corrosion.ruptureDamage')) * (collapse ? ctx.stat('corrosion.collapseBonus') : 1);
        // the damage and the collapse's Corrosion are split among those it hits: a rupture in a crowd deals no more
        // in all than on one enemy, and a chain of collapses dies out
        const n = Math.max(1, Math.min(targets, ctx.near(e.x, e.y, r).length));
        const x = e.x, y = e.y;
        ctx.explode(x, y, r, total / n, { targets, apply: collapse ? ctx.stat('corrosion.collapseCorrosion') / n : 0 });
        ctx.show(e, x, y, r);
      },
    },
    {
      mechanic: 'corrosion.residue', on: 'death',
      run(ctx, e) {
        const waste = ctx.has('corrosion.wasteland');
        ctx.zone({
          x: e.x, y: e.y, r: units(ctx.stat('corrosion.poolRadius')), seconds: ctx.stat('corrosion.poolTime'),
          dps: ctx.stat('dps') * pct(ctx.stat('corrosion.poolDamage')),
          apply: ctx.stat('corrosion.poolCorrosion'),
          power: waste ? 1 : 0.6,
        });
      },
    },
    {
      mechanic: 'corrosion.residue', on: 'zoneTick',
      run(ctx, _zone, e) {
        if (ctx.has('corrosion.wasteland')) ctx.shred(e, pct(ctx.stat('corrosion.most')), ctx.stat('corrosion.linger'));
      },
    },
  ],
});
