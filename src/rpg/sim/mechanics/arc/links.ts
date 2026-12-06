// The Arc's standing links between enemies (Static Link, Death Spark, Tesla Network, Focused Links) and the
// per-tower record of the last bolt (for pairings that need its first target or its damage). Internal to arc/.
import type { Ctx, Foe, Link, TowerView } from '../../contract';
import { defineTag } from '../../registry';
import { live, perTower, ref, type Ref } from './shared';

/** Marks both ends of a link (per tower), so that the tower's `death` hooks run when a linked enemy dies. */
export const LINKED = defineTag({ id: 'arc.link.end', perTower: true, keep: 0.5 });

export interface LinkRec {
  link: Link;
  a: Ref;
  b: Ref;
  /** Damage per second before Focused Links' Lock bonus. */
  base: number;
}

const book = perTower(() => [] as LinkRec[]);

/** The tower's live Arc links (pruned). */
export function arcLinks(ctx: Ctx<any>): LinkRec[] {
  const list = book(ctx.tower);
  for (let k = list.length - 1; k >= 0; k--) {
    const r = list[k];
    if (!(r.link.until > ctx.time) || !live(r.a) || !live(r.b)) list.splice(k, 1);
  }
  return list;
}

/** Links a and b (a Static Link) for `seconds` with `dps` to each end; refreshes a link the pair already has; at
 *  'arc.linkMax' links the oldest gives way. Returns the record, or null if no link could be made. */
export function makeLink(ctx: Ctx<any>, a: Foe, b: Foe, seconds: number, dps: number): LinkRec | null {
  const max = ctx.stat('arc.linkMax');
  if (!(max >= 1) || !(seconds > 0) || a === b || !a.alive || !b.alive) return null;
  const list = arcLinks(ctx);
  for (const r of list) {
    if ((r.a.id === a.id && r.b.id === b.id) || (r.a.id === b.id && r.b.id === a.id)) {
      r.link.until = Math.max(r.link.until, ctx.time + seconds);
      return r;
    }
  }
  while (list.length >= max) { const old = list.shift()!; old.link.end(); }
  const link = ctx.link({ kind: 'link', look: 'arc.link', a, b, seconds, dps });
  if (!ctx.links().includes(link)) return null;        // the core's link budget refused it
  const rec: LinkRec = { link, a: ref(a), b: ref(b), base: dps };
  list.push(rec);
  ctx.setTag(a, LINKED, 1);
  ctx.setTag(b, LINKED, 1);
  return rec;
}

/** Keeps the LINKED marks on the ends of every live link (call a few times a second). */
export function markEnds(ctx: Ctx<any>): void {
  for (const r of arcLinks(ctx)) { ctx.setTag(r.a.e, LINKED, 1); ctx.setTag(r.b.e, LINKED, 1); }
}

/** Removes and returns the links that had `deadId` as an end (the core has already ended them). */
export function takeLinksOf(t: TowerView, deadId: number): LinkRec[] {
  const list = book(t);
  const out: LinkRec[] = [];
  for (let k = list.length - 1; k >= 0; k--) if (list[k].a.id === deadId || list[k].b.id === deadId) out.push(...list.splice(k, 1));
  return out;
}

/** The last bolt of a tower: its first target and its damage (Focal Tether, Detonation Loop). */
export interface BoltRec { first: Ref | null; amount: number; loopsLeft: number }
export const lastBolt = perTower<BoltRec>(() => ({ first: null, amount: 0, loopsLeft: 0 }));
