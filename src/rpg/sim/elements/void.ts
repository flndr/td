// Void's mechanics, built from the core's primitives and triggers only. Data: src/rpg/data/elements/void.ts; tests:
// tests/rpg_element_void.test.ts. Every number is a stat of the tower's sheet (ctx.stat); distances are range units
// converted with units(); shares are percentages on the sheet, fractions here (pct()).
//
// Every share of maximum health goes through ctx.healthDamage (CAPPED_HEALTH_DAMAGE: at most ELEMENT_LIMITS.health.share
// of maximum health a call, times the class resistance, never above capHits x the wave's reference hit), and Void
// caps it once more by the tower's direct DPS (healthShare below), BEFORE the class resistance: a boss takes 15% of a
// capped amount, so a boss never melts and bigger enemies never mean more damage.
//
//  void.decay           (root)      'tick': the plain part (ctx.dot, split by the contributions, each at its own
//                                   potency) and the health part (one capped call per enemy and tick, for the
//                                   strongest contribution: two Void towers on one boss do not double it), both x the
//                                   Instability bonus.
//  void.accelerated     (mechanic)  'tick': lasting Decay builds exposure (the status's second counter, ctx.tally) up
//                                   to its most; it adds to the Instability bonus but never sets off an implosion.
//  void.oblivion        (keystone)  'threshold': a capped health strike at full Decay, guarded per enemy (slot 0); it
//                                   uses part of the Decay, so the enemy must be exposed again to be struck again.
//  void.destabilization (mechanic)  'tick': Decay builds Instability (by how full Decay is) up to instabilityMax.
//  void.implosion       (mechanic)  'tick': at instabilityMax the enemy implodes (guarded per enemy, slot 1): it loses
//                                   its Instability, takes a capped health hit, and its neighbours a blast. Void
//                                   Collapse (keystone, read with ctx.has) also releases part of its Decay: more
//                                   damage, and the Decay is SHARED among those hit (never more in all than the share
//                                   released, one depth deeper): a chain of collapses dies out.
//  void.rift            (mechanic)  'death': a rift on the ground (a zone that damages, by the dead enemy's maximum
//                                   health under a cap of the tower's DPS, and applies Decay). Endless Rift
//                                   (keystone, read with ctx.has) makes it stronger and longer and adds the zone ability
//                                   below.
//  void.endless         (keystone)  read by the rift's 'zoneTick' ability (the core runs a zone's abilities by the
//                                   zone's own mechanic): a rift takes a capped share of the maximum health of each
//                                   enemy in it (within the zones' overlap cap).
import { defineElement, units, type ElementCtx } from './core';
import type { Foe } from '../contract';
import { ELEMENT_LIMITS } from '../rules';

const pct = (v: number): number => v / 100;
const SLOT_OBLIVION = 0;
const SLOT_IMPLODE = 1;

/** The Decay damage bonus of e's Instability (each point {void.unstable} more): the instability that builds to an
 *  implosion (the stacks) and the exposure of Accelerated Consumption (the core's second counter, ctx.tally), kept
 *  apart so that an implosion resets only its own part. */
function unstableBonus(ctx: ElementCtx, e: Foe): number {
  return 1 + (ctx.stacks(e) + ctx.tally(e)) * pct(ctx.stat('void.unstable'));
}

/** CAPPED_HEALTH_DAMAGE with Void's own cap: `share` of e's maximum health, at most `capOfDps` x the tower's direct
 *  DPS (both before the class resistance and the core's caps, which healthDamage applies). */
function healthShare(ctx: ElementCtx, e: Foe, share: number, capOfDps: number, name?: string): void {
  if (!(share > 0) || !(e.maxHp > 0)) return;
  // the tower's direct DPS on e: a Beam holding e counts its Focus (ctx.focus; 1 for every other tower)
  const cap = Math.max(0, ctx.stat('dps') * ctx.focus(e) * capOfDps);
  const s = Math.min(share, cap / e.maxHp);
  if (s > 0) ctx.healthDamage(e, s, name ? { name } : undefined);
}

/** Adds Instability to e (never lowering what another source built above `most`). */
function addInstability(ctx: ElementCtx, e: Foe, n: number, most: number): void {
  const now = ctx.stacks(e);
  if (n > 0 && now < most) ctx.addStacks(e, Math.min(n, most - now), most);
}

export const ELEMENT = defineElement({
  id: 'void',
  // damage a second of one point of Decay: {void.damage} % of the tower's direct DPS
  potency: (s) => (s.dps ?? 0) * pct(s['void.damage'] ?? 0),
  passive: ['void.collapse', 'void.endless'],
  abilities: [
    {
      mechanic: 'void.decay', on: 'tick',
      run(ctx, e, dt) {
        const bonus = unstableBonus(ctx, e);
        ctx.dot(e, dt, bonus);
        const cap = ctx.cap(e);
        const fill = cap > 0 ? Math.min(1, ctx.meter(e) / cap) : 0;
        if (e.alive && fill > 0) healthShare(ctx, e, fill * pct(ctx.stat('void.health')) * dt * bonus, fill * pct(ctx.stat('void.healthCap')) * dt * bonus);
      },
    },
    {
      mechanic: 'void.accelerated', on: 'tick',
      run(ctx, e, dt) {
        const most = ctx.stat('void.exposureMax'), now = ctx.tally(e);
        if (now < most) ctx.addTally(e, Math.min(ctx.stat('void.exposure') * dt, most - now), most);
      },
    },
    {
      mechanic: 'void.destabilization', on: 'tick',
      run(ctx, e, dt) {
        const cap = ctx.cap(e);
        const fill = cap > 0 ? Math.min(1, ctx.meter(e) / cap) : 0;
        addInstability(ctx, e, ctx.stat('void.instability') * fill * dt, ctx.stat('void.instabilityMax'));
      },
    },
    {
      mechanic: 'void.implosion', on: 'tick',
      run(ctx, e) {
        const at = ctx.stat('void.instabilityMax');
        if (ctx.stacks(e) < at || !ctx.readyOn(e, SLOT_IMPLODE, ctx.stat('void.implodeGuard'))) return;
        ctx.consumeStacks(e, ctx.stacks(e));
        const collapse = ctx.has('void.collapse');
        const used = collapse ? ctx.consume(e, ctx.meter(e) * pct(ctx.stat('void.collapseShare'))) : 0;
        const full = Math.max(1, ctx.stat('void.max'));
        const grow = 1 + ctx.stat('void.collapseBonus') * (used / full);
        healthShare(ctx, e, pct(ctx.stat('void.implodeHealth')) * grow, pct(ctx.stat('void.implodeCap')) * grow);
        const r = units(ctx.stat('void.implodeRadius'));
        const targets = ctx.stat('void.implodeTargets');
        // the Decay released is shared among the enemies hit (itself included): never more in all than the share
        // released
        const n = Math.max(1, Math.min(targets, ctx.near(e.x, e.y, r).length));
        const apply = collapse ? (used * pct(ctx.stat('void.collapseSpread'))) / n : 0;
        // the blast is SHARED among those hit: a crowd of unstable enemies does not multiply it
        ctx.explode(e.x, e.y, r, (ctx.stat('dps') * pct(ctx.stat('void.implodeDamage')) * grow) / n, { targets, apply });
      },
    },
    {
      mechanic: 'void.oblivion', on: 'threshold',
      run(ctx, e) {
        if (!ctx.readyOn(e, SLOT_OBLIVION, ctx.stat('void.oblivionGuard'))) return;
        const bonus = unstableBonus(ctx, e);
        ctx.consume(e, ctx.meter(e) * pct(ctx.stat('void.oblivionCost')));
        healthShare(ctx, e, pct(ctx.stat('void.oblivionShare')) * bonus, pct(ctx.stat('void.oblivionCap')) * bonus);
        ctx.show(e, e.x, e.y);
      },
    },
    {
      mechanic: 'void.rift', on: 'death',
      run(ctx, e) {
        const endless = ctx.has('void.endless');
        ctx.zone({
          x: e.x, y: e.y, r: units(ctx.stat('void.riftRadius')), seconds: ctx.stat('void.riftTime'),
          // sized by the enemy that died (a heavy enemy leaves a deep rift, a small one a faint one), at most a share
          // of the tower's direct DPS
          dps: Math.min(e.maxHp * pct(ctx.stat('void.riftDamage')), ctx.stat('dps') * pct(ctx.stat('void.riftCap'))),
          apply: ctx.stat('void.riftDecay'),
          power: endless ? 1 : 0.6,
        });
      },
    },
    {
      // Endless Rift: the core runs a zone's abilities by the zone's own mechanic, so this belongs to void.rift and
      // asks for the keystone (the mechanics of the tower when the rift was made)
      mechanic: 'void.rift', on: 'zoneTick',
      run(ctx, _zone, e) {
        if (!ctx.has('void.endless')) return;
        const every = ELEMENT_LIMITS.zones.every;
        healthShare(ctx, e, pct(ctx.stat('void.riftHealth')) * every, pct(ctx.stat('void.riftHealthCap')) * every);
      },
    },
  ],
});
