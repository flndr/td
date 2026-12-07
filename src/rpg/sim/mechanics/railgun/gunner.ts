// railgun+gunner, Rapid Slugs: the gateway's wind-up is the Gunner mastery's own mechanic (gunner.windUp, in
// mechanics/gunner), as is Rail Gatling's. 2 mechanics here, both of the synergy Stitch Line: the burst and the stitch.
//
// The burst: Stitch Line's fire rate x3 and damage x0.3 are the sheet's, so the tower attacks three times as often
// with light slugs. Rail Burst groups them: the first attack of a burst fires and brings the rest of the burst with
// it as repeats that count as attacks (ctx.repeat asAttack, a short delay apart), and the tower's next attacks, whose
// slugs those are, are cancelled. Same slugs per second, same damage; they come in a quick group with a pause.
import type { Ctx, Shot } from '../../contract';
import { defineMechanic, shotFlag, units } from '../../registry';
import { count, perTower } from './shared';

interface Burst { serial: number; skip: number }
/** The tower's bursts: the serial number of the current one, and the tower's own attacks still to cancel (their
 *  slugs came with the burst). */
const bursts = perTower<Burst>(() => ({ serial: 0, skip: 0 }));
const size = (ctx: { stat(id: string): number }): number => Math.max(1, count(ctx.stat('railgun+gunner.burst')));
/** A slug that came with a burst, and its place in it (1..3, two bits); the first slug carries none. */
const SLUG = shotFlag('railgun+gunner.slug');
const SLUG_B0 = shotFlag('railgun+gunner.slug.b0');
const SLUG_B1 = shotFlag('railgun+gunner.slug.b1');
/** Time between two slugs of a burst, as a share of the time between two of the tower's own attacks. Not a design
 *  number: it only sets the rhythm (slugs per second and damage are the sheet's); half the interval makes a quick
 *  group with a pause before the next burst. */
const BURST_GAP = 0.5;

/** The slug's place in its burst (0 for the first). */
function slugIndex(ctx: Ctx<any>, shot: Shot): number {
  if (!ctx.flagged(shot, SLUG)) return 0;
  return (ctx.flagged(shot, SLUG_B0) ? 1 : 0) + (ctx.flagged(shot, SLUG_B1) ? 2 : 0);
}
/** Rail Burst (Stitch Line): "Each shot is a burst of {railgun+gunner.burst} lighter slugs down the same line."
 *  The slugs are attacks, aimed at the burst's target (the tower's next target if it died). */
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
      if (n < 2 || !tg) return;
      const off = (slugIndex(ctx, shot) / (n - 1) - 0.5) * units(ctx.stat('railgun+gunner.stitchBand'));
      if (Math.abs(off) < 1e-9) return;
      const t = ctx.tower, ang = Math.atan2(tg.y - t.y, tg.x - t.x);
      shot.tx = tg.x - Math.sin(ang) * off; shot.ty = tg.y + Math.cos(ang) * off;
      shot.target = null;
    },
  },
});

export const GUNNER = [burst, stitch];
