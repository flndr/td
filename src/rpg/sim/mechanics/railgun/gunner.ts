// railgun+gunner, Rail Burst: "The rails cycle like a rapid-fire gun: every shot becomes a quick burst of lighter
// slugs down the same line." 5 mechanics. The burst feeds the Gunner mastery: every slug is one of the tower's own
// attacks, so the mastery's Hit Counter (gunner.count) counts it like any attack (one count per slug, on its first
// enemy); Quick Coils and Rail Gatling are the mastery's Wind-Up (gunner.windUp, the Gunner's mechanic, granted by
// those nodes), not this file's.
//
// The burst: the gateway's fire rate x3 and damage x0.35 are the sheet's, so the tower attacks three times as often
// with light slugs. Rail Burst groups them: the first attack of a burst fires and brings the rest of the burst with
// it as repeats that count as attacks (ctx.repeat asAttack, a short delay apart), and the tower's next attacks, whose
// slugs those are, are cancelled. Same slugs per second, same damage; they come in a quick group with a pause.
import type { Ctx, Shot } from '../../contract';
import { defineMechanic, defineTag, shotFlag, units } from '../../registry';
import { LIMITS } from '../../rules';
import { count, pct, perTower } from './shared';

interface Burst { serial: number; skip: number; drumN: number; drumPending: boolean }
/** The tower's bursts: the serial number of the current one, the tower's own attacks still to cancel (their slugs
 *  came with the burst), and Drumfire's count. */
const bursts = perTower<Burst>(() => ({ serial: 0, skip: 0, drumN: 0, drumPending: false }));
const size = (ctx: { stat(id: string): number }): number => Math.max(1, count(ctx.stat('railgun+gunner.burst')));
/** A slug that came with a burst, and its place in it (1..3, two bits); the first slug carries none. */
const SLUG = shotFlag('railgun+gunner.slug');
const SLUG_B0 = shotFlag('railgun+gunner.slug.b0');
const SLUG_B1 = shotFlag('railgun+gunner.slug.b1');
/** The heavy slug of Drumfire (the burst brings no slugs with it). */
const HEAVY = shotFlag('railgun+gunner.drumfire');
/** Time between two slugs of a burst, as a share of the time between two of the tower's own attacks. Not a design
 *  number: it only sets the rhythm (slugs per second and damage are the sheet's); half the interval makes a quick
 *  group with a pause before the next burst. */
const BURST_GAP = 0.5;

/** The slug's place in its burst (0 for the first). */
function slugIndex(ctx: Ctx<any>, shot: Shot): number {
  if (!ctx.flagged(shot, SLUG)) return 0;
  return (ctx.flagged(shot, SLUG_B0) ? 1 : 0) + (ctx.flagged(shot, SLUG_B1) ? 2 : 0);
}
/** One of the tower's own attacks that a burst already fired (it will be cancelled). */
const swallowed = (ctx: Ctx<any>, shot: Shot): boolean => shot.cause === 'attack' && !ctx.flagged(shot, SLUG) && bursts(ctx.tower).skip > 0;

/** Rail Burst (the gateway): "Each shot is a burst of {railgun+gunner.burst} lighter slugs down the same line; every
 *  slug counts as a hit for the Gunner mastery (every {gunner.nth} hits)." The slugs are attacks (the mastery's Hit
 *  Counter counts each one, 'gunner.nth'), aimed at the burst's target (the tower's next target if it died). */
export const burst = defineMechanic({
  id: 'railgun+gunner.burst',
  order: -4,
  hooks: {
    fire(ctx, shot) {
      if (shot.cause !== 'attack' || ctx.flagged(shot, SLUG)) return;
      const b = bursts(ctx.tower), n = size(ctx);
      if (b.skip > 0) { b.skip--; shot.cancel = true; return; }
      b.serial++;
      b.skip = n - 1;
      shot.look = shot.look || 'railgun+gunner.burst';
      if (ctx.flagged(shot, HEAVY)) return;
      const gap = BURST_GAP / Math.max(0.1, ctx.stat('rate'));
      for (let k = 1; k < n; k++) {
        const flags = [SLUG];
        if (k & 1) flags.push(SLUG_B0);
        if (k & 2) flags.push(SLUG_B1);
        ctx.repeat({ asAttack: true, delay: k * gap, target: shot.target, flags, look: 'railgun+gunner.burst' });
      }
    },
  },
});

/** Same Track: per enemy and tower, the burst it was last hit by and how many of its slugs went through it. */
/** Kept 1 s: a burst's slugs land well within it (implementation, not a design number). The value packs the burst's
 *  serial and the slugs counted: serial x PER + count (PER: an encoding base, larger than any burst). */
const TRACK = defineTag({ id: 'railgun+gunner.track', perTower: true, keep: 1 });
const PER = 64;

/** Same Track: "Each slug of a burst that follows another through the same enemy deals {railgun+gunner.trackBonus}
 *  more than the one before." The k-th slug of one burst to go through an enemy deals x (1 + trackBonus)^(k-1):
 *  each one more than the one before it. Every rail counts (with Multi-Rail each line's slugs follow one another
 *  down their own rail). */
export const sameTrack = defineMechanic({
  id: 'railgun+gunner.sameTrack',
  hooks: {
    preHit(ctx, hit) {
      if (!hit.shot) return;
      const b = bursts(ctx.tower);   // a burst's slugs land before the next burst starts
      const v = ctx.tag(hit.enemy, TRACK);
      const before = v > 0 && Math.floor(v / PER) === b.serial ? v % PER : 0;
      if (before > 0) hit.amount *= Math.pow(1 + pct(ctx.stat('railgun+gunner.trackBonus')), before);
      ctx.setTag(hit.enemy, TRACK, b.serial * PER + Math.min(PER - 1, before + 1), 1);
    },
  },
});

/** Tracer Slug: "Every {gunner.nth}th slug (its own count, at the hit counter's number) pierces every enemy on its
 *  line and loses no damage." Every gunner.nth-th slug the tower fires (its own count). "Every enemy": up to the
 *  core's pierce limit. */
export const tracer = defineMechanic<{ n: number }>({
  id: 'railgun+gunner.tracer',
  order: -3,
  state: () => ({ n: 0 }),
  hooks: {
    fire(ctx, shot) {
      if (shot.cause !== 'attack') return;
      const nth = Math.max(1, count(ctx.stat('gunner.nth')));
      if (++ctx.state.n % nth !== 0) return;
      shot.pierce = LIMITS.pierce;
      shot.pierceLoss = 0;
      shot.look = 'railgun+gunner.tracer';
    },
  },
});

/** Stitch Line: "The slugs of a burst step sideways, so one burst covers a band {railgun+gunner.stitchBand} wide, and each
 *  slug hits up to {railgun.pierce} enemies." (the 3 more enemies are the sheet's railgun.pierce, read by Piercing Slug)
 *  The slugs of a burst are spread evenly across a band of stitchBand range units at the target's distance: the
 *  first on one side, the last on the other. A rail starts at the tower, so a step is a small turn of the line
 *  through a point beside the target (the slug aims at that point, not at the target: a lone target is hit by one
 *  slug of each burst, as the trade-off says). */
export const stitch = defineMechanic({
  id: 'railgun+gunner.stitch',
  order: -3,
  hooks: {
    fire(ctx, shot) {
      const n = size(ctx), tg = shot.target;
      if (n < 2 || !tg || ctx.flagged(shot, HEAVY)) return;
      const off = (slugIndex(ctx, shot) / (n - 1) - 0.5) * units(ctx.stat('railgun+gunner.stitchBand'));
      if (Math.abs(off) < 1e-9) return;
      const t = ctx.tower, ang = Math.atan2(tg.y - t.y, tg.x - t.x);
      shot.tx = tg.x - Math.sin(ang) * off; shot.ty = tg.y + Math.cos(ang) * off;
      shot.target = null;
    },
  },
});

/** Drumfire: "Every {gunner.nth} slugs (its own count, at the hit counter's number), the next burst fires as one
 *  slug with the whole burst's damage, hitting twice as many enemies with no damage loss." After every gunner.nth
 *  slugs fired, the first slug of the next burst carries burst x its damage and hits twice as many enemies
 *  (2 x railgun.pierce in all, shared.ts reading 1) with no loss, and the burst brings no other slugs. The heavy slug
 *  counts as one slug. Runs before Rail Burst (order -6), which then fires the heavy slug alone. */
export const drumfire = defineMechanic({
  id: 'railgun+gunner.drumfire',
  order: -6,
  hooks: {
    fire(ctx, shot) {
      if (shot.cause !== 'attack' || swallowed(ctx, shot)) return;
      const b = bursts(ctx.tower), n = size(ctx);
      if (!ctx.flagged(shot, SLUG) && b.drumPending) {
        b.drumPending = false;
        shot.damage *= n;
        shot.pierce = 2 * (shot.pierce + 1) - 1;
        shot.pierceLoss = 0;
        shot.size = Math.max(shot.size, 1.6);
        shot.look = 'railgun+gunner.drumfire';
        ctx.flag(shot, HEAVY);
      }
      const nth = Math.max(1, count(ctx.stat('gunner.nth')));
      if (++b.drumN >= nth) { b.drumN -= nth; b.drumPending = true; }
    },
  },
});

export const GUNNER = [burst, sameTrack, tracer, stitch, drumfire];
