// gunner+beam, Lock-on Rounds; synergies Fixation and Rolling Lock. Builds on the Beam mastery's Lock (mechanic 'beam.lock', owned by the
// Beam implementer: mechanics/beam/lock.ts, its API in beam/SHARED.md): the fill ctx.tower.lock (0..1, over
// beam.lockTime on one target, beam.lockKeep kept on a switch), its strength 'beam.lockPower' (lockPower()), the
// `full` signal once per fill (isLock(tag)) and pushLock() for Rolling Lock. What a full Lock GIVES on a gun is
// here. Owner: the Gunner mechanic implementer.
import { defineMechanic } from '../../registry';
import { lockPower as power, pushLock } from '../beam/lock';
import { pct } from './shared';

/**
 * Lock-on Rounds (gateway): "Fire rate climbs as Lock fills, up to +{gunner+beam.lockRate} at full Lock, scaled by Lock
 * strength ({beam.lockPower}). Beyond the gun's fastest it adds damage per bullet instead." The data's formula: rate
 * x (1 + lockRate/100 x lockPower/100 x Lock). The fight clamps it to the Gunner's band (30 a second; liveRhythm) and
 * turns the rest into this tick's damage.
 */
export const targetLock = defineMechanic({
  id: 'gunner+beam.targetLock',
  hooks: {
    modify(ctx, live) { live.rate *= 1 + pct(ctx.stat('gunner+beam.lockRate')) * power(ctx) * ctx.tower.lock; },
  },
});

/** Fixation: "The tower keeps its target until it dies or leaves range, even when other enemies come closer."
 *  The core's hold (Kill Order honours it too: see gunner.killOrder). */
export const fixation = defineMechanic({
  id: 'gunner+beam.fixation',
  hooks: {
    on(ctx) { ctx.hold(true); },
    tick(ctx) { ctx.hold(true); },
    off(ctx) { ctx.hold(false); },
  },
});

/**
 * Rolling Lock: "Each kill adds {gunner+beam.killLock} Lock on the next target." (Its keystone's "switching keeps
 * 70% more" is beam.lockKeep, which the Beam's Lock reads.)
 * Each kill by the tower's attacks banks killLock; when the tower next takes a target (the retarget hook, which
 * runs after the Lock's own switch rule), the bank is pushed onto the Lock and the Lock owner carries on from
 * there. Several kills before the next target add up, to a full Lock at most.
 */
export const rolling = defineMechanic<{ bank: number }>({
  id: 'gunner+beam.rolling',
  state: () => ({ bank: 0 }),
  hooks: {
    kill(ctx) { ctx.state.bank = Math.min(1, ctx.state.bank + pct(ctx.stat('gunner+beam.killLock'))); },
    retarget(ctx, _from, to) {
      if (!to || ctx.state.bank <= 0) return;
      pushLock(ctx, ctx.state.bank);
      ctx.state.bank = 0;
    },
  },
});

export const BEAM = [targetLock, fixation, rolling];
