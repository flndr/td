// The Railgun's primary tree p:railgun: the piercing slug and its three paths (Velocity -> Hypervelocity, Mass ->
// Mass Driver, Rails -> Multi-Rail). 12 mechanics. Read ./shared.ts first: the readings of "pierce" and "pierced"
// every mechanic here shares are written there once.
import type { Ctx, Foe, LaunchSpec, Shot } from '../../contract';
import { defineMechanic, units } from '../../registry';
import { seekFields, seekOn } from './missile';
import {
  LINE_W, SHATTER, SHATTER_MARK, SIDE, aimOf, copyInto, count, mainSeg, mainSlug, onRail, pct,
  rangeTiles, sideFlags, slugHit, volley, type Seg,
} from './shared';

/* ---------------------------------------------------------------- the slug */

/** Piercing Slug (the root, Rail Coil): "Each shot pierces up to {railgun.pierce} enemies in a line, losing
 *  {railgun.falloff}% damage per enemy pierced, and ignores {railgun.armorPen}% of armour."
 *  Every attack of the tower (its own and repeats) becomes a slug: Shot.pierce = railgun.pierce - 1 (shared.ts,
 *  reading 1), the loss per enemy, and the armour ignored. Runs first (order -10) so that every later fire hook
 *  (Hypervelocity, Tracer Slug, Seeking Slug, the side lines) starts from the slug's own numbers. */
export const pierce = defineMechanic({
  id: 'railgun.pierce',
  order: -10,
  hooks: {
    fire(ctx, shot) {
      shot.kind = 'slug';
      shot.pierce = Math.max(0, count(ctx.stat('railgun.pierce')) - 1);
      shot.pierceLoss = pct(ctx.stat('railgun.falloff'));
      shot.armorIgnore += pct(ctx.stat('railgun.armorPen'));
    },
  },
});

/** Hypervelocity: "Shots arrive instantly and lose no damage along the line: up to {railgun.pierce} enemies take the
 *  full hit." The keystone's numbers (pierce +10, falloff x0, rate, range, damage) are in the sheet; the line is
 *  already instant. The mechanic makes the promise hold whatever else touched the shot: no loss per enemy, an
 *  instant line (a pairing may not turn it into a flying slug). */
export const hypervelocity = defineMechanic({
  id: 'railgun.hypervelocity',
  order: -5,
  hooks: {
    fire(ctx, shot) {
      shot.pierceLoss = 0;
      shot.delivery = 'line';
      shot.speed = 0;
      shot.look = shot.look || 'railgun.hypervelocity';
      // its count is the slug's: 'railgun.pierce', applied by Piercing Slug
    },
  },
});

/** Mass Driver: "One enormous slug that ignores all armour and gains {railgun.momentum}% damage for each enemy it
 *  passes." The sheet holds the damage multiplier, armour ignored +100 (capped at 100) and no loss; the gain per enemy is the
 *  core's Shot.pierceGain (side lines get it from the shot: rails() passes pierceGain on). */
export const massDriver = defineMechanic({
  id: 'railgun.massDriver',
  order: -5,
  hooks: {
    fire(ctx, shot) {
      shot.pierceGain += pct(ctx.stat('railgun.momentum'));
      shot.size = Math.max(shot.size, 1.8);
      shot.look = shot.look || 'railgun.massDriver';
      // its pierce is the slug's: 'railgun.pierce', applied by Piercing Slug
    },
  },
});

/* ---------------------------------------------------------------- aiming */

export interface AimSt { at: number; pick: Foe | null; pickId: number; buf: Foe[] }
export const aimState = (): AimSt => ({ at: -1, pick: null, pickId: -1, buf: [] });
/** Seconds between two searches for the best line (the search is O(enemies in range x enemies); between two
 *  searches the chosen enemy is kept while it lives and stays in range). Not a design number. */
const AIM_EVERY = 0.1;

/**
 * The enemy in range whose line from the tower (to the end of range) crosses the most enemies: all of them
 * (`behind` false, Lead Solution) or those beyond it (`behind` true, Line Up). Ties go to the enemy furthest along
 * the lane. undefined (no opinion: the tower's targeting decides) when no line beats a lone enemy.
 */
export function bestLine(ctx: Ctx<any>, st: AimSt, behind: boolean): Foe | undefined {
  const t = ctx.tower, R = rangeTiles(ctx);
  const valid = (e: Foe | null): e is Foe => !!e && e.alive && e.id === st.pickId && Math.hypot(e.x - t.x, e.y - t.y) <= R + e.r;
  if (ctx.time < st.at) return valid(st.pick) ? st.pick : undefined;
  // the first search is at once; the wait after it is longer by a share of AIM_EVERY that depends on the tower, so
  // that a board of railguns does not search on the same tick (the search is the fight's dearest moment)
  st.at = ctx.time + AIM_EVERY + (st.at < 0 ? ((t.id % 6) / 6) * AIM_EVERY : 0);
  const cands = copyInto(ctx.inRange(), st.buf);
  let best: Foe | null = null, bestN = behind ? 0 : 1;
  for (const e of cands) {
    const dx = e.x - t.x, dy = e.y - t.y, L = Math.hypot(dx, dy) || 1e-9, ux = dx / L, uy = dy / L;
    const list = ctx.line(t.x, t.y, t.x + ux * R, t.y + uy * R, LINE_W);
    let n = 0;
    if (!behind) n = list.length;
    else for (const o of list) if (o !== e && (o.x - t.x) * ux + (o.y - t.y) * uy > L) n++;
    if (n > bestN || (n === bestN && best && n > (behind ? 0 : 1) && e.d > best.d)) { best = e; bestN = n; }
  }
  st.pick = best; st.pickId = best ? best.id : -1;
  return best ?? undefined;
}

/** Lead Solution: "Each shot is aimed along the line that crosses the most enemies in range." The aim hook picks the
 *  enemy the line runs through; the line then hits from the tower outward as always. */
export const lineAim = defineMechanic<AimSt>({
  id: 'railgun.lineAim',
  state: aimState,
  hooks: { aim(ctx) { return bestLine(ctx, ctx.state, false); } },
});

/* ---------------------------------------------------------------- what the slug does to what it pierces */

/** Sonic Wake: "Enemies a shot pierces are slowed by {railgun.wakeSlow}% for {railgun.wakeTime} s." Every enemy a
 *  slug hits (shared.ts, reading 2). */
export const wake = defineMechanic({
  id: 'railgun.wake',
  hooks: {
    hit(ctx, hit) {
      if (!slugHit(hit) || !hit.enemy.alive) return;
      ctx.slow(hit.enemy, pct(ctx.stat('railgun.wakeSlow')), ctx.stat('railgun.wakeTime'));
    },
  },
});

/** Momentum Transfer: "Enemies a shot pierces are pushed back {railgun.knockback}." Range units (shared.ts,
 *  reading 3): rank 2 pushes half a tile; the core's lifetime push budget per enemy (2 tiles for an ordinary one)
 *  is the loop guard. */
export const knockback = defineMechanic({
  id: 'railgun.knockback',
  hooks: {
    hit(ctx, hit) {
      if (!slugHit(hit) || !hit.enemy.alive) return;
      ctx.push(hit.enemy, units(ctx.stat('railgun.knockback')));
    },
  },
});

/** Shatter: "Each hit strips {railgun.shred}% of the enemy's armour (for every tower) and makes it take
 *  {railgun.shatterAmp}% more damage from this tower, for {railgun.shredTime}, up to {railgun.shredStacks} stacks."
 *  A stack per hit (each enemy a slug hits), refreshed to shredTime by every hit, at most shredStacks stacks from this
 *  tower: the armour strip is a shred (every tower's hits; the core caps all shred together at 75%), the damage taken
 *  a mark of this tower (under the one cap on extra damage taken). The mark is the part that still works where armour
 *  is ignored already (Mass Driver). The stacks are counted on the mark (its value / shatterAmp), or on the shred when
 *  shatterAmp is 0. */
export const shred = defineMechanic({
  id: 'railgun.shred',
  hooks: {
    hit(ctx, hit) {
      if (!slugHit(hit) || !hit.enemy.alive) return;
      const step = pct(ctx.stat('railgun.shred')), amp = pct(ctx.stat('railgun.shatterAmp'));
      const most = count(ctx.stat('railgun.shredStacks')), time = ctx.stat('railgun.shredTime');
      const now = amp > 0 ? Math.round(ctx.tag(hit.enemy, SHATTER_MARK) / amp) : step > 0 ? Math.round(ctx.tag(hit.enemy, SHATTER) / step) : 0;
      const stacks = Math.min(most, now + 1);
      if (step > 0) ctx.setTag(hit.enemy, SHATTER, stacks * step, time);
      if (amp > 0) ctx.setTag(hit.enemy, SHATTER_MARK, stacks * amp, time);
    },
  },
});

/** Impact Stun: "The first enemy each shot hits is stunned for {railgun.stagger} s." The first enemy of the main
 *  rail (not a side line, not a later segment of a seeking slug); once per shot even if the first enemy cost no
 *  pierce (Burn-Through leaves the next one at Hit.pierced 0 as well). The core's stun rule makes it a rhythm. */
export const stagger = defineMechanic<{ time: number; index: number }>({
  id: 'railgun.stagger',
  state: () => ({ time: -1, index: -1 }),
  hooks: {
    hit(ctx, hit) {
      const s = hit.shot;
      if (!s || hit.pierced !== 0 || !mainSlug(ctx, s)) return;
      const st = ctx.state;
      if (st.time === ctx.time && st.index === s.index) return;
      st.time = ctx.time; st.index = s.index;
      ctx.stun(hit.enemy, ctx.stat('railgun.stagger'));
    },
  },
});

/* ---------------------------------------------------------------- the rails: more lines per shot */

/**
 * The side lines of a shot (Twin Rail and Multi-Rail both call it; it runs once per shot). Multi-Rail fires
 * railgun.lines rails, Twin Rail adds one on every railgun.twinEvery-th shot. The side rails start railgun.railGap
 * apart beside the tower, alternating right and left of the main one (rings 1, 1, 2 ...), and every one is AIMED AT
 * THE SHOT'S AIM POINT (its target): the rails converge on the target, cross there, and fan out behind it. So the
 * target is hit by every rail, the enemies before it by a band that narrows towards it, and the enemies behind it by
 * a band that widens (Wide Gauge widens the gap, so the rails cross at a wider angle). A target closer than
 * MIN_CROSS tiles is crossed as if it stood MIN_CROSS away (a crossing right at the muzzle would splay the lines
 * across the board). A side line is a launched instant line from its own start beside the tower, as the same cause
 * as the shot (it is the attack: on-hit mechanics see it), with railgun.sideDamage % of the shot's damage, the
 * shot's pierce, loss, gain, armour ignored and flags (flagsFrom: the core copies them at the call), flagged SIDE +
 * its rail number; its 'fire' event (the core's) carries its real start and end. With Seeking Slug every line
 * seeks on its own (the data: "Multi-Rail: every line seeks on its own"): the side line is a seeking slug flying
 * along its rail (seekFields in ./missile.ts).
 */
export function rails(ctx: Ctx<any>, shot: Shot): void {
  const v = volley(ctx.tower);
  if (v.time === ctx.time && v.index === shot.index) return;
  v.time = ctx.time; v.index = shot.index;
  v.crossed.clear();
  const multi = Math.max(0, count(ctx.stat('railgun.lines')) - 1);
  let sides = multi;
  let flip = 1;
  if (ctx.has('railgun.twin')) {
    const every = count(ctx.stat('railgun.twinEvery'));
    v.twinCount++;
    if (every > 0 && v.twinCount % every === 0) { sides++; flip = v.twinSide; v.twinSide = -v.twinSide; }
  }
  const main = mainSeg(ctx, shot, v.lines[0] ?? (v.lines[0] = seg()));
  v.lines.length = 1;
  if (sides <= 0) return;
  const t = ctx.tower, R = rangeTiles(ctx);
  const ang = Math.atan2(main.y1 - main.y0, main.x1 - main.x0);
  const ux = Math.cos(ang), uy = Math.sin(ang), nx = -uy, ny = ux;
  // the crossing point: the aim point, at least MIN_CROSS tiles out along the main rail
  const a = aimOf(shot);
  const D = Math.max(MIN_CROSS, Math.min(R, (a.x - t.x) * ux + (a.y - t.y) * uy));
  const cx = t.x + ux * D, cy = t.y + uy * D;
  // Multi-Rail's side rails deal what the sheet's "All rails on the target" (railgun.volley) says beyond the main
  // rail, shared among them (the same number as railgun.sideDamage: the data keeps the two in step); a Twin Rail
  // rail deals railgun.sideDamage
  const twinShare = pct(ctx.stat('railgun.sideDamage'));
  const multiShare = multi > 0 && ctx.has('railgun.multiRail') ? Math.max(0, ctx.stat('railgun.volley') - 1) / multi : twinShare;
  const seeking = seekOn(ctx, shot);
  const gap = units(ctx.stat('railgun.railGap'));
  for (let k = 1; k <= sides; k++) {
    const ring = Math.ceil(k / 2), sign = (k % 2 === 1 ? 1 : -1) * flip;
    const ox = t.x + nx * sign * ring * gap, oy = t.y + ny * sign * ring * gap;
    const ka = Math.atan2(cy - oy, cx - ox);
    const s = seg();
    s.x0 = ox; s.y0 = oy; s.x1 = ox + Math.cos(ka) * R; s.y1 = oy + Math.sin(ka) * R;
    v.lines[k] = s;
    const spec: LaunchSpec = {
      kind: 'slug', delivery: 'line', cause: shot.cause, look: 'railgun.side', x: ox, y: oy,
      tx: cx, ty: cy, reach: R,
      damage: shot.damage * (k <= multi ? multiShare : twinShare), pierce: shot.pierce + count(ctx.stat('railgun.sidePierce')), pierceLoss: shot.pierceLoss, pierceGain: shot.pierceGain, armorIgnore: shot.armorIgnore,
      crit: shot.crit > 0 ? 'roll' : 'never', size: shot.size, flags: sideFlags(k), flagsFrom: shot,
    };
    if (seeking) {
      // a seeking side line flies along its rail to its end, hitting what it crosses and turning after each enemy
      Object.assign(spec, seekFields(ctx, shot.pierce, shot.pierceLoss, shot.pierceGain), { delivery: 'projectile', tx: s.x1, ty: s.y1 });
    }
    ctx.launch(spec);                                          // the core announces it ('fire', look 'railgun.side')
  }
}
/** Nearest crossing point of the rails, in tiles from the tower (geometry, not a design number: a target at the
 *  muzzle would otherwise splay the side rails across the board). */
const MIN_CROSS = 1;
const seg = (): Seg => ({ x0: 0, y0: 0, x1: 0, y1: 0 });

/** Twin Rail: "Every {railgun.twinEvery}th shot, one more rail fires from {railgun.railGap} beside the tower and crosses
 *  the main rail at the target, dealing {railgun.sideDamage}% damage." Counts every shot of the tower (its own and
 *  repeats); the twin rail alternates sides. Runs after every other fire hook that shapes the shot (order 10) so the
 *  side rails copy the final shot. */
export const twin = defineMechanic({
  id: 'railgun.twin',
  order: 10,
  hooks: { fire(ctx, shot) { rails(ctx, shot); } },          // rails() reads 'railgun.twinEvery'
});

/** Multi-Rail: "Every shot fires {railgun.lines} rails, starting {railgun.railGap} apart beside the tower and all
 *  crossing at the target: the target takes {railgun.volley} one rail's damage (side rails deal {railgun.sideDamage}%
 *  each), the enemies before and behind it one rail each." The rails are rails(); its side rails deal railgun.volley
 *  less the main rail, shared among them (the data keeps it equal to 1 + the side rails at railgun.sideDamage).
 *  The keystone's "each rail hits 1 enemy fewer" is the sheet's railgun.pierce. */
export const multiRail = defineMechanic({
  id: 'railgun.multiRail',
  order: 10,
  hooks: { fire(ctx, shot) { rails(ctx, shot); } },          // rails() reads 'railgun.lines', 'railgun.sideDamage'
});

/** Wide Gauge: "Side rails are heavier: each hits {railgun.sidePierce} more enemies than the main rail." Switched on
 *  here; rails() adds railgun.sidePierce to every side rail's pierce. */
export const splay = defineMechanic({ id: 'railgun.splay', hooks: {} });

/** Lattice Lines: "An enemy hit by two or more rails of the same shot (the target, where the rails cross) takes
 *  {railgun.latticeBonus}% more damage from each." The rails of one shot land one after another (the main rail at
 *  once, the side rails from the action queue in the same tick), so the enemies two rails will hit are predicted when
 *  the shot is fired (each rail's first enemies along it, as many as it may hit), and every hit of those rails on
 *  such an enemy takes +latticeBonus as extra damage taken (Hit.amp: "takes more damage", under the one cap). The
 *  rails all cross at the target (rails()), so the target is the enemy this is about. Runs after rails() (order 12). */
const SEEN = new Map<number, number>();
export const lattice = defineMechanic({
  id: 'railgun.lattice',
  order: 12,
  hooks: {
    fire(ctx, shot) {
      const v = volley(ctx.tower);
      if (v.time !== ctx.time || v.index !== shot.index || v.lines.length < 2) return;
      const seen = SEEN;
      seen.clear();
      const side = count(ctx.stat('railgun.sidePierce'));
      for (let k = 0; k < v.lines.length; k++) {
        for (const e of onRail(ctx, v.lines[k], 1 + Math.max(0, shot.pierce) + (k > 0 ? side : 0))) seen.set(e.id, (seen.get(e.id) ?? 0) + 1);
      }
      for (const [id, n] of seen) if (n >= 2) v.crossed.add(id);
    },
    preHit(ctx, hit) {
      const s = hit.shot;
      if (!s || s.delivery !== 'line') return;
      const v = volley(ctx.tower);
      if (v.time !== ctx.time || !v.crossed.has(hit.enemy.id)) return;
      if (!mainSlug(ctx, s) && !ctx.flagged(s, SIDE)) return;
      hit.amp += pct(ctx.stat('railgun.latticeBonus'));
    },
  },
});

export const PRIMARY = [pierce, lineAim, wake, knockback, shred, stagger, twin, splay, lattice, hypervelocity, massDriver, multiRail];
