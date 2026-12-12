// Poison's mechanics (the pilot element, built by CORE from the core's primitives and triggers only). Data:
// src/rpg/data/elements/poison.ts; tests: tests/rpg_element_poison.test.ts. Every number is a stat of the tower's
// sheet (ctx.stat); distances are range units converted with units().
//
//  poison.toxicity     (root)      'tick': the status's damage over time, split by the contributions (ctx.dot).
//  poison.pandemic     (keystone)  'death': spreads at any depth below {poison.generations}, with its own mechanics
//                                  (the enemies it reaches spread again). Runs before Death Transmission: an enemy
//                                  takes one spread of poison per ELEMENT_LIMITS.spreadGuard, so one death spreads once.
//  poison.transmission (mechanic)  'death': first-hand poison only (depth 0) spreads {poison.spreadShare} of the meter.
//  poison.rupture      (mechanic)  'threshold': the burst (Toxic Rupture, a keystone read with ctx.has, makes it
//                                  use all the Toxicity, scale with it and poison those it hits).
//  poison.residue      (mechanic)  'death': a toxic pool (Toxic Wasteland, read with ctx.has, adds Toxicity to it).
import { defineElement, units, type ElementCtx } from './core';
import type { Foe } from '../contract';

const pct = (v: number): number => v / 100;

function spread(ctx: ElementCtx, e: Foe): void {
  const amount = ctx.meter(e) * pct(ctx.stat('poison.spreadShare'));
  const n = ctx.spread(e.x, e.y, units(ctx.stat('poison.spreadRadius')), amount, { targets: ctx.stat('poison.spreadTargets'), exclude: e });
  if (n > 0) ctx.show(e, e.x, e.y);
}

export const ELEMENT = defineElement({
  id: 'poison',
  // damage a second of one point of Toxicity: {poison.damage} % of the tower's direct DPS
  potency: (s) => (s.dps ?? 0) * pct(s['poison.damage'] ?? 0),
  passive: ['poison.toxicRupture', 'poison.wasteland'],
  abilities: [
    { mechanic: 'poison.toxicity', on: 'tick', run(ctx, e, dt) { ctx.dot(e, dt); } },
    {
      mechanic: 'poison.pandemic', on: 'death',
      run(ctx, e) { if (ctx.depth < ctx.stat('poison.generations')) spread(ctx, e); },
    },
    {
      mechanic: 'poison.transmission', on: 'death',
      run(ctx, e) { if (ctx.depth === 0) spread(ctx, e); },
    },
    {
      mechanic: 'poison.rupture', on: 'threshold',
      run(ctx, e) {
        if (!ctx.readyOn(e, 0, ctx.stat('poison.ruptureGuard'))) return;
        const full = ctx.has('poison.toxicRupture');
        const meter = ctx.meter(e);
        const used = ctx.consume(e, full ? meter : meter * pct(ctx.stat('poison.ruptureCost')));
        if (!(used > 0)) return;
        const per = ctx.stat('dps') * pct(ctx.stat('poison.ruptureDamage'));
        const amount = full ? per * ctx.stat('poison.ruptureBonus') * (used / Math.max(1, ctx.stat('poison.ruptureAt'))) : per;
        const r = units(ctx.stat('poison.ruptureRadius'));
        const targets = ctx.stat('poison.ruptureTargets');
        // Toxic Rupture passes on a share of what it used, split among the enemies it hits (never more in all than
        // that share: a chain of bursts dies out)
        const n = Math.max(1, Math.min(targets, ctx.near(e.x, e.y, r).length));
        ctx.explode(e.x, e.y, r, amount, { targets, apply: full ? (used * pct(ctx.stat('poison.ruptureSpread'))) / n : 0 });
      },
    },
    {
      mechanic: 'poison.residue', on: 'death',
      run(ctx, e) {
        const waste = ctx.has('poison.wasteland');
        ctx.zone({
          x: e.x, y: e.y, r: units(ctx.stat('poison.poolRadius')), seconds: ctx.stat('poison.poolTime'),
          dps: ctx.stat('dps') * pct(ctx.stat('poison.poolDamage')),
          // Toxic Wasteland: pools poison the enemies in them, but only up to {poison.poolToxicityMax} (a pool keeps a
          // stream poisoned low; the towers' own fire takes it higher)
          apply: waste ? ctx.stat('poison.poolToxicity') : 0,
          applyMax: ctx.stat('poison.poolToxicityMax'),
          power: waste ? 1 : 0.6,
        });
      },
    },
  ],
});
