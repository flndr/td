// railgun+gunner, Rail Burst: "The rails cycle like a rapid-fire gun: every shot becomes a quick burst of lighter
// slugs down the same line." 5 mechanics. The burst feeds the Gunner mastery: every slug is one of the tower's own
// attacks, so the mastery's Hit Counter (gunner.count) counts it like any attack (one count per slug, on its first
// enemy); Quick Coils and Rail Gatling are the mastery's Wind-Up (gunner.windUp, the Gunner's mechanic, granted by
// those nodes), not this file's.
//
// The burst: the gateway's fire rate x3 and damage x0.35 are the sheet's, so the tower fires three light slugs in
// the time of one heavy one; this file groups them into bursts of railgun+gunner.burst (slug 1, 2, 3 of a burst).
// API GAP: a fire hook cannot delay a shot, so the slugs of a burst come at the even (tripled) fire rate rather than
// in a quick group with a pause; a true rhythm needs a delay on Shot (or ctx.repeat with cause 'attack', which the
// Hit Counter would count). The renderer can group them by the look 'railgun+gunner.burst'.
import { defineMechanic, defineTag, units } from '../../registry';
import { LIMITS } from '../../rules';
import { count, pct, perTower } from './shared';

interface Burst { n: number; serial: number; idx: number }
/** The burst the tower's latest slug belongs to: its serial number and the slug's place in it (0 first). */
const bursts = perTower<Burst>(() => ({ n: 0, serial: 0, idx: 0 }));
const size = (ctx: { stat(id: string): number }): number => Math.max(1, count(ctx.stat('railgun+gunner.burst')));

/** Rail Burst (the gateway): "Each shot is a quick burst of {railgun+gunner.burst} lighter slugs down the same line;
 *  every slug counts as a hit for the Gunner mastery (every {gunner.nth} hits)." Numbers every attack of the tower
 *  into bursts (repeats, the Hit Counter's own, are extra slugs and keep the current burst). */
export const burst = defineMechanic({
  id: 'railgun+gunner.burst',
  order: -4,
  hooks: {
    fire(ctx, shot) {
      if (shot.cause !== 'attack') return;
      const b = bursts(ctx.tower);
      b.idx = b.n % size(ctx);
      if (b.idx === 0) b.serial++;
      b.n++;
      shot.look = shot.look || 'railgun+gunner.burst';
      void ctx.stat('gunner.nth');           // counted by the Gunner mastery's Hit Counter (gunner.count)
    },
  },
});

/** Same Track: per enemy and tower, the burst it was last hit by and how many of its slugs went through it. */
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
      const b = bursts(ctx.tower);
      const v = ctx.tag(hit.enemy, TRACK);
      const before = v > 0 && Math.floor(v / PER) === b.serial ? v % PER : 0;
      if (before > 0) hit.amount *= Math.pow(1 + pct(ctx.stat('railgun+gunner.trackBonus')), before);
      ctx.setTag(hit.enemy, TRACK, b.serial * PER + Math.min(PER - 1, before + 1), 1);
    },
  },
});

/** Tracer Slug: "Every {gunner.nth}th slug pierces every enemy on its line and loses no damage." Every gunner.nth-th
 *  slug the tower fires (the Hit Counter's number; this mechanic keeps its own count of slugs, the same count as the
 *  Hit Counter's when every slug hits). "Every enemy": up to the core's pierce limit. */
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

/** Stitch Line: "The slugs of a burst step sideways, so one burst covers a band 4 wide." The slugs of a burst are
 *  spread evenly across a band of 4 range units (1 tile; the text's number, no stat) at the target's distance: the
 *  first on one side, the last on the other. A rail starts at the tower, so a step is a small turn of the line
 *  through a point beside the target (the slug aims at that point, not at the target: a lone target is hit by one
 *  slug of each burst, as the trade-off says). */
const STITCH_BAND = 4;
export const stitch = defineMechanic({
  id: 'railgun+gunner.stitch',
  order: -3,
  hooks: {
    fire(ctx, shot) {
      const n = size(ctx), tg = shot.target;
      if (n < 2 || !tg) return;
      const off = (bursts(ctx.tower).idx / (n - 1) - 0.5) * units(STITCH_BAND);
      if (Math.abs(off) < 1e-9) return;
      const t = ctx.tower, ang = Math.atan2(tg.y - t.y, tg.x - t.x);
      shot.tx = tg.x - Math.sin(ang) * off; shot.ty = tg.y + Math.cos(ang) * off;
      shot.target = null;
    },
  },
});

/** Drumfire: "Every {gunner.nth} slugs, the next burst fires as one slug with the whole burst's damage, twice the
 *  pierces and no damage loss." After every gunner.nth slugs fired, the first slug of the next burst carries
 *  burst x its damage, hits twice as many enemies (2 x railgun.pierce in all, shared.ts reading 1) with no loss,
 *  and the rest of that burst is not fired (cancelled). The heavy slug counts as one slug. */
export const drumfire = defineMechanic<{ n: number; pending: boolean; skip: number }>({
  id: 'railgun+gunner.drumfire',
  order: -3,
  state: () => ({ n: 0, pending: false, skip: 0 }),
  hooks: {
    fire(ctx, shot) {
      if (shot.cause !== 'attack') return;
      const st = ctx.state, b = bursts(ctx.tower), n = size(ctx);
      if (st.skip > 0 && b.idx !== 0) { st.skip--; shot.cancel = true; return; }
      st.skip = 0;
      if (b.idx === 0 && st.pending) {
        st.pending = false;
        shot.damage *= n;
        shot.pierce = 2 * (shot.pierce + 1) - 1;
        shot.pierceLoss = 0;
        shot.size = Math.max(shot.size, 1.6);
        shot.look = 'railgun+gunner.drumfire';
        st.skip = n - 1;
      }
      const nth = Math.max(1, count(ctx.stat('gunner.nth')));
      if (++st.n >= nth) { st.n -= nth; st.pending = true; }
    },
  },
});

export const GUNNER = [burst, sameTrack, tracer, stitch, drumfire];
