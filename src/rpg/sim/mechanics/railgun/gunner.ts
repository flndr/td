// railgun+gunner, Rapid Slugs: the Gunner on a slow gun adds salvos, not a faster stream (ENEMIES_BUILD.md "The six
// guns"; the Cannon's Rapid Shells is the pattern). 2 mechanics: the salvo with its wind-up (the gateway) and the
// stitch (the synergy Stitch Line). Rail Gatling is the gateway's wind-up made bigger (data only).
//
// The salvo: the tower's attack leaves at the gun's own rate, inside its band, and brings railgun+gunner.burst - 1
// more slugs as repeats SALVO_GAP s apart down the same line (cause 'repeat': they are the attack's slugs, not
// attacks of their own; Piercing Slug makes each a slug). Every slug carries railgun+gunner.slugDamage of the damage.
// The wind-up is the Gunner's meter (ctx.tower.spin), grown here: it multiplies the damage of every slug
// (live.damage), never the fire rate.
import type { Ctx, Shot } from '../../contract';
import { defineMechanic, shotFlag, units } from '../../registry';
import { count, pct } from './shared';

/** A slug of a salvo after the first, and its place in it (1..3, two bits); the first slug carries none. */
const SLUG = shotFlag('railgun+gunner.slug');
const SLUG_B0 = shotFlag('railgun+gunner.slug.b0');
const SLUG_B1 = shotFlag('railgun+gunner.slug.b1');
/** Seconds between two slugs of a salvo. Not a design number: it only draws the salvo as a quick group (the
 *  Cannon's salvos use the same gap). */
const SALVO_GAP = 0.12;
const size = (ctx: { stat(id: string): number }): number => Math.max(1, count(ctx.stat('railgun+gunner.burst')));

/** The slug's place in its salvo (0 for the first). */
function slugIndex(ctx: Ctx<any>, shot: Shot): number {
  if (!ctx.flagged(shot, SLUG)) return 0;
  return (ctx.flagged(shot, SLUG_B0) ? 1 : 0) + (ctx.flagged(shot, SLUG_B1) ? 2 : 0);
}

/** Rapid Slugs (the gateway): "Every attack is a salvo of {railgun+gunner.burst} slugs down the same line, each with
 *  {railgun+gunner.slugDamage} of the damage, then the rails' normal pause. While the rails keep firing, their slugs
 *  grow over {gunner.windTime} by up to +{gunner.windUp}; a pause longer than {gunner.windHold} resets it."
 *  A pause is time without a target. Runs before every other fire hook (order -20), so the slugs of the salvo are
 *  slugs like the first; the repeats never make salvos (makes 'repeat'). */
export const burst = defineMechanic<{ pause: number }>({
  id: 'railgun+gunner.burst',
  order: -20,
  makes: 'repeat',
  state: () => ({ pause: 0 }),
  hooks: {
    tick(ctx) {
      const st = ctx.state;
      let v = ctx.tower.spin;
      if (ctx.tower.activity !== 'idle') {
        st.pause = 0;
        v = Math.min(1, v + ctx.dt / Math.max(ctx.dt, ctx.stat('gunner.windTime')));
      } else {
        st.pause += ctx.dt;
        if (st.pause > ctx.stat('gunner.windHold')) v = 0;
      }
      ctx.meter('spin', v);
    },
    modify(ctx, lv) { lv.damage *= 1 + pct(ctx.stat('gunner.windUp')) * ctx.tower.spin; },
    fire(ctx, shot) {
      if (shot.cause !== 'attack') return;
      const share = pct(ctx.stat('railgun+gunner.slugDamage'));
      shot.damage *= share;
      const n = size(ctx);
      if (n <= 1) return;
      shot.look = shot.look || 'railgun+gunner.burst';
      for (let k = 1; k < n; k++) {
        const flags = [SLUG];
        if (k & 1) flags.push(SLUG_B0);
        if (k & 2) flags.push(SLUG_B1);
        ctx.repeat({ delay: k * SALVO_GAP, target: shot.target, flags, look: 'railgun+gunner.burst', damage: share });
      }
    },
    off(ctx) { ctx.meter('spin', 0); },
  },
});

/** Stitch Line: "The slugs of a salvo step sideways, so one salvo covers a band {railgun+gunner.stitchBand} wide, and
 *  each slug hits up to {railgun.pierce} enemies." (the 3 more enemies are the sheet's railgun.pierce, read by
 *  Piercing Slug.) The slugs of a salvo are spread evenly across a band of stitchBand range units at the target's
 *  distance: the first on one side, the last on the other. A rail starts at the tower, so a step is a small turn of
 *  the line through a point beside the target (the slug aims at that point, not at the target: a lone target is hit
 *  by one slug of each salvo, as the trade-off says). */
export const stitch = defineMechanic({
  id: 'railgun+gunner.stitch',
  order: -3,
  hooks: {
    fire(ctx, shot) {
      if (shot.cause !== 'attack' && !ctx.flagged(shot, SLUG)) return;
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
