// gunner+beam, Target Lock (the owner's). Builds on the Beam mastery's Lock (mechanic 'beam.lock', owned by the
// Beam implementer: mechanics/beam/lock.ts, its API in beam/SHARED.md): the fill ctx.tower.lock (0..1, over
// beam.lockTime on one target, beam.lockKeep kept on a switch), its strength 'beam.lockPower' (lockPower()), the
// `full` signal once per fill (isLock(tag)) and pushLock() for Rolling Lock. What a full Lock GIVES on a gun is
// here. Owner: the Gunner mechanic implementer.
import type { Link } from '../../contract';
import { defineMechanic } from '../../registry';
import { isLock, lockFull, lockPower as power, pushLock } from '../beam/lock';
import { pct } from './shared';

/**
 * Target Lock (gateway): "Fire rate climbs as Lock fills, up to +{gunner+beam.lockRate} at full Lock, scaled by Lock
 * strength ({beam.lockPower})." The data's formula: rate x (1 + lockRate/100 x lockPower/100 x Lock). The core caps
 * the rate at 40/s.
 */
export const targetLock = defineMechanic({
  id: 'gunner+beam.targetLock',
  hooks: {
    modify(ctx, live) { live.rate *= 1 + pct(ctx.stat('gunner+beam.lockRate')) * power(ctx) * ctx.tower.lock; },
  },
});

/**
 * Lock Volley: "Each time Lock fills ({beam.lockTime} on one target), the tower fires an instant volley of
 * {gunner+beam.volley} bullets at the target." Once per fill: the Beam's Lock signals each fill once (the `full`
 * hook with its tag; a switch that keeps a full Lock is no new fill). The bullets are repeats of the attack (full
 * damage, each its own crit roll) and never set off another volley (makes 'repeat').
 */
export const volley = defineMechanic({
  id: 'gunner+beam.volley',
  makes: 'repeat',
  hooks: {
    full(ctx, e, tag) {
      if (!isLock(tag) || !e.alive) return;
      const n = ctx.stat('gunner+beam.volley');
      for (let k = 0; k < n; k++) ctx.repeat({ target: e, look: 'gunner+beam.volley' });
    },
  },
});

/** Searing Lock: "At full Lock, shots ignore {gunner+beam.lockPen} of the target's armour and deal
 *  +{gunner+beam.lockSear} damage to an armoured target, both scaled by Lock strength ({beam.lockPower})." Only at a
 *  full Lock (not in proportion to the fill); the damage is the hit's amp on the tower's target when its own armour
 *  is above 0 (attacks and repeats), under the core's one cap on extra damage taken. */
export const burnThrough = defineMechanic({
  id: 'gunner+beam.burnThrough',
  hooks: {
    modify(ctx, live) {
      if (lockFull(ctx)) live.armorIgnore += pct(ctx.stat('gunner+beam.lockPen')) * power(ctx);
    },
    preHit(ctx, hit) {
      if (lockFull(ctx) && hit.enemy === ctx.target && hit.enemy.armor > 0) hit.amp += pct(ctx.stat('gunner+beam.lockSear')) * power(ctx);
    },
  },
});

/** Tracking Optics: "At full Lock, crit chance +{gunner+beam.lockCrit}, scaled by Lock strength ({beam.lockPower})." */
export const tracking = defineMechanic({
  id: 'gunner+beam.tracking',
  hooks: {
    modify(ctx, live) {
      if (lockFull(ctx)) live.crit += pct(ctx.stat('gunner+beam.lockCrit')) * power(ctx);
    },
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

/** Not a stat: how often the tracer's damage per second is paid out (the core's own link and zone step); the
 *  design number is the damage per second. */
const TRACER_STEP = 0.25;
/** Not a stat: half-width of the tracer's line in tiles, the core's default drawn link width, so what is drawn is
 *  what burns ("every enemy on that line"). */
const TRACER_WIDTH = 0.08;

/**
 * Tracer Beam: "At full Lock a beam joins the gun to its target: every enemy on that line takes
 * {gunner+beam.tracer} of the tower's direct DPS each second."
 * A 'tracer' link from the tower to its target while the Lock is full; every 0.25 s each enemy on the segment
 * from the tower to the target (the target included) takes its share (cause 'link': no armour). Direct DPS is
 * the sheet's (Sheet.stats.dps). A new target gets a new link; an empty Lock ends it.
 */
export const tracer = defineMechanic<{ link: Link | null; next: number }>({
  id: 'gunner+beam.tracer',
  state: () => ({ link: null, next: 0 }),
  makes: 'link',
  hooks: {
    tick(ctx) {
      const st = ctx.state;
      const target = ctx.target;
      if (!lockFull(ctx) || !target) {
        if (st.link) { st.link.end(); st.link = null; }
        return;
      }
      if (st.link && st.link.b === target) return;
      if (st.link) st.link.end();
      st.link = ctx.link({ kind: 'tracer', look: 'gunner+beam.tracer', a: null, b: target, seconds: Infinity });
      st.link.power = 1;
      st.next = ctx.time;
    },
    linkTick(ctx, link) {
      const st = ctx.state;
      if (ctx.time < st.next) return;
      st.next = ctx.time + TRACER_STEP;
      const amount = pct(ctx.stat('gunner+beam.tracer')) * ctx.stat('dps') * TRACER_STEP;
      const b = link.b;
      for (const e of ctx.line(ctx.tower.x, ctx.tower.y, b.x, b.y, TRACER_WIDTH)) ctx.damage(e, amount, { cause: 'link' });
    },
    expire(ctx, thing) {
      if (ctx.state.link && thing.id === ctx.state.link.id) ctx.state.link = null;
    },
  },
});

/**
 * Rolling Lock: "Each kill adds {gunner+beam.killLock} Lock on the next target." (Its keystone's "switching keeps
 * 70% more" is beam.lockKeep, which the Beam's Lock reads.)
 * Each kill by the tower's attacks banks killLock; when the tower next takes a target (the retarget hook, which
 * runs after the Lock's own switch rule), the bank is pushed onto the Lock and the Lock owner carries on from
 * there. Several kills before the next target add up, to a full Lock at most. With the Beam mastery's Singularity
 * Lens ("no other node gives the Lock back") the bank is dropped.
 */
export const rolling = defineMechanic<{ bank: number }>({
  id: 'gunner+beam.rolling',
  state: () => ({ bank: 0 }),
  hooks: {
    kill(ctx) { ctx.state.bank = Math.min(1, ctx.state.bank + pct(ctx.stat('gunner+beam.killLock'))); },
    retarget(ctx, _from, to) {
      if (!to || ctx.state.bank <= 0) return;
      if (!ctx.has('beam.singularity')) pushLock(ctx, ctx.state.bank);
      ctx.state.bank = 0;
    },
  },
});

export const BEAM = [targetLock, volley, burnThrough, tracking, fixation, tracer, rolling];
