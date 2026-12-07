// Shared pieces of the Gunner's mechanics: per-enemy tags, shot flags, small helpers, and the per-tower state
// that two mechanics of one pairing share. Owner: the Gunner mechanic implementer.
import type { Ctx, Hit } from '../../contract';
import { defineTag, shotFlag } from '../../registry';

/** "Every enemy it goes through" for pierce counts: the core caps pierce at its own limit (rules.ts LIMITS.pierce). */
export const PIERCE_ALL = 1e9;

/** A percentage of the sheet (25) as the fraction ctx takes (0.25). */
export const pct = (v: number): number => v / 100;

/** "The hit" when a mechanic deals a share of it (explosions, jumps): its damage before armour, with the crit. */
export function hitPower(hit: Hit): number {
  return hit.amount * (hit.crit ? hit.critMult : 1);
}

/** Primary mechanics that count hits on one enemy (Stun Rounds, Weak Point, Shredder, Ricochet) see only the first
 *  enemy an attack hits, unless Penetrator Rounds (gunner+railgun) make every enemy pierced count as hit. */
export function counts(ctx: Ctx<unknown>, hit: Hit): boolean {
  return hit.pierced === 0 || ctx.has('gunner+railgun.throughCount');
}

/* ---------- per-enemy tags of the primary tree ---------- */

export const STAGGER_HITS = defineTag({ id: 'gunner.stagger.hits', perTower: true });
export const WEAK_HITS = defineTag({ id: 'gunner.weakPoint.hits', perTower: true });
/** Shredder: one value for every Gunner (the enemy's own armour state); each hit sets it for 'gunner.shredTime'
 *  seconds (setTag's seconds), so the tag's own keep never applies. */
export const SHRED = defineTag({ id: 'gunner.shred', perTower: false, role: 'shred' });
/** Shredder's torn plating: the same value and time as SHRED, as extra damage taken from every tower. */
export const SHRED_EXPOSED = defineTag({ id: 'gunner.shred.exposed', perTower: false, role: 'exposed' });

/* ---------- shot flags ---------- */

export const F_OVERLOAD = shotFlag('gunner+arc.overload');
export const F_BARRAGE = shotFlag('gunner+cannon.barrage');
export const F_ROCKET = shotFlag('gunner+missile.rocket');

/* ---------- state shared by two mechanics of one tower ---------- */

/** One value per tower object (the TowerView is the fight's own tower, alive as long as the tower). */
export function perTower<T>(make: () => T): (ctx: Ctx<unknown>) => T {
  const map = new WeakMap<object, T>();
  return (ctx) => {
    let v = map.get(ctx.tower);
    if (!v) { v = make(); map.set(ctx.tower, v); }
    return v;
  };
}
