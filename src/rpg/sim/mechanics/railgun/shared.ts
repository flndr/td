// Shared pieces of the Railgun's mechanics: shot flags, per-enemy tags, the geometry of a shot's lines, and the
// per-tower records that two mechanics of one tower share. Nothing here is a mechanic. Owner: the Railgun
// mechanic implementer.
//
// READINGS THAT EVERY RAILGUN MECHANIC SHARES (the lead may overrule them; each is written once, here):
//
// 1. railgun.pierce (primary) is the number of enemies one slug HITS in all ("Shots pierce up to 3 enemies in a
//    line"; Hypervelocity: "up to {railgun.pierce} enemies take the full hit"; the stat's minimum is 1). The core's
//    Shot.pierce counts the enemies AFTER the first, so a slug's Shot.pierce is railgun.pierce - 1.
//    railgun.passes (secondary, lent to other weapons) counts the enemies an attack goes through AFTER its first
//    target ("Attacks pierce 1 enemy and keep going"; "pierce up to {railgun.passes} MORE enemies"): it adds to
//    Shot.pierce as it is.
// 2. "An enemy a shot pierces": for the Railgun's own slug, every enemy its line hits (an instant line passes
//    through every enemy it touches and runs on to the end of range; it never stops inside one). For the lent
//    mechanic on other weapons (Exit Wound, Spall, Armour Breaker), an enemy the attack went THROUGH: a hit that
//    still had pierce left (Hit.pierced < Shot.pierce) or cost none (Hit.free), or any hit of a line. A lone target
//    of an attack with pierce left counts: the attack passed through it and exits behind it (the exit wound).
// 3. Distances in the texts ("pushed back 1", "within 2 of the line", "a band 4 wide") are range units (4 to a
//    tile), like every distance of the sheet (contract.ts, units()).
import type { Ctx, Foe, Hit, Shot, ShotFlag, TowerView } from '../../contract';
import { defineTag, shotFlag, units } from '../../registry';
import { CAPS, LIMITS } from '../../rules';

/* ---------------------------------------------------------------- numbers the data does not hold */
// Each is a number a text names or implies but no stat carries; the report to the lead lists them.

/** Half-width of a rail for predictions (Lattice Lines, Live Line, Held Line): the core's own line width
 *  (fight.ts lineHits queries the line at 0.15 tiles plus the enemy's radius). */
export const LINE_W = 0.15;
/** Tiles between two parallel rails (Twin Rail, Multi-Rail). With the core's half-width 0.15 a small enemy (radius
 *  0.13) stands on one rail only; a brute (0.24) between two rails, a champion (0.36) or a boss (0.42) on two: "an
 *  enemy wide enough to stand on two lines takes both" (the data's comment on the Rails path). */
export const RAIL_GAP = 0.5;
/** Shatter: "strips 10% of the enemy's armour for 4 s, up to 3 times". */
export const SHATTER_TIME = 4;
export const SHATTER_STACKS = 3;
/** Exit Wound: "for 2 s". Armour Breaker: "for 4 s". */
export const EXIT_TIME = 2;
export const SUNDER_TIME = 4;
/** Spall: "throws fragments at 1 enemy beside it": the nearest other enemy within this many range units (1 tile). */
export const SPALL_REACH = 4;

/* ---------------------------------------------------------------- shot flags */

/** A side line of a shot (Twin Rail, Multi-Rail); its rail number k (1..3) is in the two bits below. */
export const SIDE = shotFlag('railgun.side');
const SIDE_B0 = shotFlag('railgun.side.b0');
const SIDE_B1 = shotFlag('railgun.side.b1');
/** A segment of a slug after its first one (Seeking Slug's turns and flights on). */
export const CONT = shotFlag('railgun.cont');
/** The slug flying its path back (Return Run). */
export const RETURN = shotFlag('railgun.return');

export function sideFlags(k: number): ShotFlag[] {
  const out: ShotFlag[] = [SIDE];
  if (k & 1) out.push(SIDE_B0);
  if (k & 2) out.push(SIDE_B1);
  return out;
}
export function sideIndex(ctx: Ctx<any>, shot: Shot | null): number {
  if (!ctx.flagged(shot, SIDE)) return 0;
  return (ctx.flagged(shot, SIDE_B0) ? 1 : 0) + (ctx.flagged(shot, SIDE_B1) ? 2 : 0);
}
/** The first slug of a shot on its main rail (not a side line, not a later segment, not the way back). */
export function mainSlug(ctx: Ctx<any>, shot: Shot | null): boolean {
  return !!shot && !ctx.flagged(shot, SIDE) && !ctx.flagged(shot, CONT) && !ctx.flagged(shot, RETURN);
}

/* ---------------------------------------------------------------- per-enemy tags */

/** Shatter: this tower's armour strip on an enemy (a fraction of its armour; the core sums every shred). */
export const SHATTER = defineTag({ id: 'railgun.shred', perTower: true, role: 'shred', keep: SHATTER_TIME });
/** Exit Wound: +railgun.exposed damage taken from THIS tower (the text: "from this tower"): a mark. */
export const EXIT = defineTag({ id: 'railgun.exitWound', perTower: true, role: 'mark', keep: EXIT_TIME });
/** Armour Breaker: armour lost "against every tower": one value for every tower (the strongest is kept). */
export const SUNDER = defineTag({ id: 'railgun.sunder', perTower: false, role: 'shred', keep: SUNDER_TIME });

/* ---------------------------------------------------------------- small helpers */

export const pct = (v: number): number => v / 100;
/** Integer count of a stat (counts on the sheet may carry float noise). */
export const count = (v: number): number => Math.max(0, Math.round(v));

/** The tower's range in tiles from the sheet, capped as the core caps it. API GAP: a mechanic cannot read the
 *  live range (the core's live modifiers); no Railgun mechanic changes it, so the sheet's range is the range. */
export function rangeTiles(ctx: Ctx<any>): number { return units(Math.min(CAPS.range, ctx.stat('range'))); }

/** Primary reading 2: an enemy a slug of this tower pierced (every hit of a shot). */
export function slugHit(hit: Hit): boolean { return !!hit.shot; }

/** Secondary reading 2: the attack went through this enemy. */
export function wentThrough(hit: Hit): boolean {
  const s = hit.shot;
  if (!s) return false;
  return s.delivery === 'line' || hit.free || hit.pierced < s.pierce;
}

/** One value per tower object (the TowerView is the fight's own tower, alive as long as the tower). */
export function perTower<T>(make: () => T): (t: TowerView) => T {
  const map = new WeakMap<TowerView, T>();
  return (t) => { let v = map.get(t); if (!v) { v = make(); map.set(t, v); } return v; };
}

/* ---------------------------------------------------------------- the lines of a shot */

export interface Seg { x0: number; y0: number; x1: number; y1: number }

/** Where a shot aims: its target, or its aim point when it has none (a stitched slug, a side line). */
export function aimOf(shot: Shot): { x: number; y: number } {
  const t = shot.target;
  return t && t.alive ? { x: t.x, y: t.y } : { x: shot.tx, y: shot.ty };
}

/** The main rail of a shot fired by the tower: from the tower through the aim point to the end of range (the
 *  core's line delivery). */
export function mainSeg(ctx: Ctx<any>, shot: Shot, out: Seg = { x0: 0, y0: 0, x1: 0, y1: 0 }): Seg {
  const a = aimOf(shot), t = ctx.tower;
  const ang = Math.atan2(a.y - t.y, a.x - t.x), R = rangeTiles(ctx);
  out.x0 = t.x; out.y0 = t.y; out.x1 = t.x + Math.cos(ang) * R; out.y1 = t.y + Math.sin(ang) * R;
  return out;
}

/** The rails of the tower's latest shot: 0 the main one, k a side line (written by rails() in primary.ts). */
export interface Volley {
  /** Fight time and Shot.index of the shot the record belongs to (-1 none). */
  time: number;
  index: number;
  lines: Seg[];
  /** Twin Rail: shots counted, and the side the next twin line goes to (+1 / -1). */
  twinCount: number;
  twinSide: number;
  /** Lattice Lines: enemies that the rails of this shot cross two or more times, by id. */
  crossed: Set<number>;
}
export const volley = perTower<Volley>(() => ({ time: -1, index: -1, lines: [], twinCount: 0, twinSide: 1, crossed: new Set() }));

/** The rail a landed or hitting shot flew along: a side line's from the volley record, else the main rail. */
export function railOf(ctx: Ctx<any>, shot: Shot): Seg {
  const k = sideIndex(ctx, shot);
  const v = volley(ctx.tower);
  if (k > 0 && v.time === ctx.time && v.lines[k]) return v.lines[k];
  return mainSeg(ctx, shot);
}

/** Enemies a rail would hit, in order: the first `most` on the segment (a prediction at fire time). */
export function onRail(ctx: Ctx<any>, s: Seg, most: number): Foe[] {
  const list = ctx.line(s.x0, s.y0, s.x1, s.y1, LINE_W);
  const out: Foe[] = [];
  for (const e of list) { if (out.length >= most) break; out.push(e); }
  return out;
}

/** Ends the oldest of this mechanic's zones while it holds as many as a tower may (the core would drop the new
 *  one: a new line is worth more than the oldest). */
export function roomForZone(ctx: Ctx<any>): void {
  const mine = ctx.zones();
  if (mine.length < LIMITS.zonesPerTower) return;
  let old = mine[0];
  for (const z of mine) if (z.until < old.until) old = z;
  old.end();
}

/** The enemies of `list` (a query buffer) copied into `into` (query buffers live only until 8 more queries). */
export function copyInto(list: readonly Foe[], into: Foe[]): Foe[] {
  into.length = 0;
  for (const e of list) into.push(e);
  return into;
}
