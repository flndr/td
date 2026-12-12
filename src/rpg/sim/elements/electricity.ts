// Electricity's mechanics, built from the core's primitives and triggers only. Data: src/rpg/data/elements/electricity.ts;
// tests: tests/rpg_element_electricity.test.ts. Every number is a stat of the tower's sheet (ctx.stat); distances are
// range units converted with units(); the only other numbers read are the core's own limits (ELEMENT_LIMITS).
//
// Against shields (the base effect, all mechanics): elemental damage of this tower is dealt with the shield
// multiplier shieldOf(ctx, e) = {electricity.shieldMult} x (1 + {electricity.voltageShield} x the enemy's Voltage
// fill), clamped by the core (ELEMENT_LIMITS.shieldMult). Weapons' own damage is never changed: a weapon hit on a shield
// adds an elemental jolt to that shield instead.
//
//  electricity.voltage        (root)      'hit': a hit of the weapon on an energy shield jolts the shield for
//                                         {electricity.shieldJolt} of the hit, to the shield only (never into health).
//  electricity.transmission   (mechanic)  'hit': a chain from the enemy hit to the nearest others (ctx.chain), damage a
//                                         share of the hits, Voltage a share of what they built up. Sized by each
//                                         hit's application share, so an Arc's jumps (share 0.5) pass on half. The
//                                         hits add up in the enemy's stacks (seconds of fire); one chain per enemy
//                                         per {electricity.transmitEvery} at most (the bench: a chain per hit of a
//                                         beam's spill was too slow).
//  electricity.deathJolt      (mechanic)  'death': first-hand Voltage only (depth 0): a chain from the dead enemy,
//                                         damage by its Voltage, its Voltage shared among those reached.
//  electricity.supercharge    (keystone)  read by Death Jolt and Transmission (ctx.has): death jolts at any depth below
//                                         {electricity.cascades}, more jumps. A generation passes on at most
//                                         {electricity.deathShare} (<= 80%) of what it carried, split: it dies out.
//  electricity.critical       (mechanic)  'threshold' (the meter's most): uses all the Voltage, a blast (ctx.explode).
//  electricity.criticalOverload (keystone) read by Critical Voltage (x bonus); 'shieldBroken': a blast that gives
//                                         Voltage, once per {electricity.collapseGuard} per enemy.
//  electricity.groundJolt     (mechanic)  'death': a field (ctx.zone); 'zoneTick': its extra against shields and, with
//                                         Lightning Field (read with ctx.has), a strike per zone tick.
//  electricity.lightningField (keystone)  read by Ground Jolt: fields tick every {electricity.boltEvery}, strike and
//                                         give Voltage.
import { defineElement, units, type ElementCtx } from './core';
import type { Foe } from '../contract';
import { ELEMENT_LIMITS as LIM } from '../rules';

const pct = (v: number): number => v / 100;

/** The shield multiplier of this tower's elemental damage on e: the stat, more by e's Voltage, within the core's clamp. */
export function shieldOf(ctx: ElementCtx, e: Foe): number {
  const cap = ctx.cap(e);
  const fill = cap > 0 ? Math.min(1, ctx.meter(e) / cap) : 0;
  const m = ctx.stat('electricity.shieldMult') * (1 + pct(ctx.stat('electricity.voltageShield')) * fill);
  return Math.max(LIM.shieldMult.min, Math.min(LIM.shieldMult.max, m));
}

/** Elemental damage `amount` that may only touch e's shield: what the shield takes is amount x the multiplier, never
 *  more than the shield holds (nothing spills into health). */
function joltShield(ctx: ElementCtx, e: Foe, amount: number): void {
  if (!e.alive || !(e.shield > 0) || !(amount > 0)) return;
  const sm = shieldOf(ctx, e);
  ctx.damage(e, Math.min(amount, e.shield / sm), { shieldMult: sm });
}

/** Jumps of a jolt: its own number, plus Supercharge's. */
const jumps = (ctx: ElementCtx, id: string): number => ctx.stat(id) + (ctx.has('electricity.supercharge') ? ctx.stat('electricity.cascadeJumps') : 0);

export const ELEMENT = defineElement({
  id: 'electricity',
  // the strongest contribution is the tower with the most direct DPS (every Electricity damage is sized from it)
  potency: (s) => s.dps ?? 0,
  passive: ['electricity.supercharge', 'electricity.lightningField'],
  abilities: [
    {
      mechanic: 'electricity.voltage', on: 'hit',
      run(ctx, hit) { joltShield(ctx, hit.enemy, hit.amount * pct(ctx.stat('electricity.shieldJolt'))); },
    },
    {
      mechanic: 'electricity.transmission', on: 'hit',
      run(ctx, hit) {
        // the hit's application share (the core's: the main target 1, an enemy pierced 0.6, a jump 0.5 ...)
        const share = hit.share;
        const dps = ctx.stat('dps');
        const e = hit.enemy;
        if (!(share > 0) || !(dps > 0) || !ctx.on(e)) return;
        // what the hit is worth (seconds of the tower's fire x its share) adds up on the enemy for THIS tower (the
        // core's per-contribution value: two towers never spend each other's); an enemy jolts at most every
        // {electricity.transmitEvery} with what the jolting tower added up: rate-independent and cheap
        ctx.addOwn(e, Math.min(LIM.apply.maxSeconds, hit.amount / dps) * share);
        if (!ctx.readyOn(e, 2, ctx.stat('electricity.transmitEvery'))) return;
        const worth = ctx.takeOwn(e);
        if (!(worth > 0)) return;
        ctx.chain(e, {
          jumps: jumps(ctx, 'electricity.transmitJumps'),
          range: units(ctx.stat('electricity.range')),
          amount: dps * worth * pct(ctx.stat('electricity.transmitDamage')),
          falloff: pct(ctx.stat('electricity.falloff')),
          apply: ctx.stat('electricity.buildup') * worth * pct(ctx.stat('electricity.transmitShare')),
          shieldMult: shieldOf(ctx, e),
        });
      },
    },
    {
      mechanic: 'electricity.deathJolt', on: 'death',
      run(ctx, e) {
        const cascade = ctx.has('electricity.supercharge');
        if (!(ctx.depth === 0 || (cascade && ctx.depth < ctx.stat('electricity.cascades')))) return;
        const v = ctx.meter(e);
        if (!(v > 0)) return;
        const n = jumps(ctx, 'electricity.deathJumps');
        // the jolt's Voltage is shared among the enemies it reaches: a generation passes on less than it carried
        const made = ctx.chain(e, {
          jumps: n,
          range: units(ctx.stat('electricity.range')),
          amount: ctx.stat('dps') * pct(ctx.stat('electricity.deathDamage')) * v,
          falloff: pct(ctx.stat('electricity.falloff')),
          apply: (v * pct(ctx.stat('electricity.deathShare'))) / Math.max(1, n),
          shieldMult: shieldOf(ctx, e),
        });
        if (made > 0) ctx.show(e, e.x, e.y);
      },
    },
    {
      mechanic: 'electricity.critical', on: 'threshold',
      run(ctx, e) {
        if (!ctx.readyOn(e, 0, ctx.stat('electricity.blastGuard'))) return;
        const sm = shieldOf(ctx, e);   // at full Voltage, before it is used
        const used = ctx.consume(e, ctx.meter(e));
        if (!(used > 0)) return;
        const bonus = ctx.has('electricity.criticalOverload') ? ctx.stat('electricity.overloadBonus') : 1;
        // the blast's damage is shared by the enemies it hits (more enemies around: less each), so an area weapon that
        // fills a whole crowd does not multiply it by the crowd
        const r = units(ctx.stat('electricity.blastRadius'));
        const targets = ctx.stat('electricity.blastTargets');
        const n = Math.max(1, Math.min(targets, ctx.near(e.x, e.y, r).length));
        const amount = (ctx.stat('dps') * pct(ctx.stat('electricity.blastDamage')) * used * bonus) / n;
        ctx.explode(e.x, e.y, r, amount, { targets, shieldMult: sm });
      },
    },
    {
      mechanic: 'electricity.criticalOverload', on: 'shieldBroken',
      run(ctx, e) {
        if (!ctx.readyOn(e, 1, ctx.stat('electricity.collapseGuard'))) return;
        // sized by the shield that collapsed, at most a share of the tower's direct DPS; the enemy itself is spared
        const amount = Math.min(e.maxShield * pct(ctx.stat('electricity.collapseDamage')), ctx.stat('dps') * pct(ctx.stat('electricity.collapseCap')));
        ctx.explode(e.x, e.y, units(ctx.stat('electricity.blastRadius')), amount, {
          targets: ctx.stat('electricity.blastTargets'), exclude: e,
          apply: ctx.stat('electricity.collapseVoltage'),
          shieldMult: shieldOf(ctx, e),
        });
        ctx.show(e, e.x, e.y);
      },
    },
    {
      mechanic: 'electricity.groundJolt', on: 'death',
      run(ctx, e) {
        const bolts = ctx.has('electricity.lightningField');
        ctx.zone({
          x: e.x, y: e.y, r: units(ctx.stat('electricity.fieldRadius')), seconds: ctx.stat('electricity.fieldTime'),
          dps: ctx.stat('dps') * pct(ctx.stat('electricity.fieldDamage')),
          apply: bolts ? ctx.stat('electricity.fieldVoltage') : 0,
          every: bolts ? ctx.stat('electricity.boltEvery') : undefined,
          // the field's steady damage against shields: the tower's multiplier (the Voltage part is added per enemy)
          shieldMult: Math.max(LIM.shieldMult.min, Math.min(LIM.shieldMult.max, ctx.stat('electricity.shieldMult'))),
          power: bolts ? 1 : 0.6,
        });
      },
    },
    {
      mechanic: 'electricity.groundJolt', on: 'zoneTick',
      run(ctx, zone, e) {
        const bolts = ctx.has('electricity.lightningField');
        // the field's steady damage reached the shield at the tower's multiplier (the zone's shieldMult): the Voltage
        // part of the multiplier is added here, to the shield only
        const base = Math.max(LIM.shieldMult.min, Math.min(LIM.shieldMult.max, ctx.stat('electricity.shieldMult')));
        const sm = shieldOf(ctx, e);
        if (e.shield > 0 && sm > base) joltShield(ctx, e, (zone.dps * zone.every * (sm - base)) / sm);
        if (bolts && e.alive) {
          ctx.damage(e, ctx.stat('dps') * pct(ctx.stat('electricity.boltDamage')), { shieldMult: shieldOf(ctx, e) });
          ctx.show(e, e.x, e.y);
        }
      },
    },
  ],
});
