// The Arc mastery's shared API: what every pairing that lends the Arc (gunner+arc, cannon+arc, missile+arc,
// railgun+arc, beam+arc) may call from its own hooks. Documented in ./SHARED.md; keep these names stable.
// Every function acts through the ctx it is given: the effects it makes belong to the CALLER's mechanic (its
// `makes`, `again`, lineage and depth), so the caller's loop guards apply.
import type { ChainSpec, Ctx, Foe, Hit, TowerView } from '../../contract';
import { units } from '../../registry';
import { CHAIN_DISCHARGE, CHARGE, DISCHARGE_GUARD, SPENT } from './tags';

/** A little below full: what Conduction leaves at most (see conduct()). */
const SHORT = 1e-6;

/** The charge `e` holds from this tower (0 if none). */
export function chargeOf(ctx: Ctx<any>, e: Foe): number { return ctx.tag(e, CHARGE); }

/** Adds charge to `e`, never above this tower's 'arc.chargeMax'. Reaching it calls the tower's `full` hooks
 *  (arc.charge discharges the enemy there). Returns the new charge. Does nothing on a tower without the Arc
 *  mastery's stats. */
export function addCharge(ctx: Ctx<any>, e: Foe, amount: number): number {
  const max = ctx.stat('arc.chargeMax');
  if (!(max > 0) || !e.alive) return 0;
  const cur = ctx.tag(e, CHARGE);
  const add = Math.max(0, Math.min(amount, max - cur));
  return ctx.addTag(e, CHARGE, add);
}

/** One hit's worth of charge ('arc.chargePerHit', the pairing's gateway scales it to its hit rate). */
export function chargePerHit(ctx: Ctx<any>): number { return ctx.stat('arc.chargePerHit'); }

/** Fills `e` to full at once (Thunderstrike, Overload Rounds). */
export function fillCharge(ctx: Ctx<any>, e: Foe): number { return addCharge(ctx, e, ctx.stat('arc.chargeMax')); }

export interface DischargeOpts {
  /** Damage x this (default 1). */
  mult?: number;
  /** Jumps added to 'arc.jumps'. */
  jumps?: number;
  /** Jump range x this (Thunderstrike: 2). */
  rangeMul?: number;
  /** Damage x this against shields (Shockbreaker: 'gunner+arc.shield'). */
  shieldMult?: number;
  /** Ignore the once-a-second guard (the guard is still set). */
  force?: boolean;
}

/**
 * Discharges `e` now: its charge goes to 0, it takes 'arc.discharge' % of the tower's Damage (cause 'discharge',
 * name 'arc.charge'), and lightning jumps from it 'arc.jumps' times within 'arc.jumpRange', each jump with
 * 'arc.jumpShare' % of the discharge (a ctx.chain named 'arc.charge', cause 'chain'). The stun of Shock
 * ('arc.shock', 'arc.shockTime') comes from the discharge hit. At most once per DISCHARGE_GUARD seconds per enemy
 * and tower: returns false (and changes nothing) inside the guard.
 */
export function discharge(ctx: Ctx<any>, e: Foe, o?: DischargeOpts): boolean {
  if (!e.alive) return false;
  if (!ctx.readyOn(e, SPENT, DISCHARGE_GUARD) && !o?.force) return false;
  ctx.setTag(e, CHARGE, 0);
  const amount = ctx.s.damage * ctx.stat('arc.discharge') / 100 * (o?.mult ?? 1);
  // the chain is queued BEFORE the damage: a discharge that kills its enemy still jumps (a chain needs a live start)
  ctx.chain(e, {
    name: CHAIN_DISCHARGE, cause: 'chain', amount,
    jumps: ctx.stat('arc.jumps') + (o?.jumps ?? 0),
    range: units(ctx.stat('arc.jumpRange')) * (o?.rangeMul ?? 1),
    share: ctx.stat('arc.jumpShare') / 100,
  });
  ctx.damage(e, amount, { cause: 'discharge', name: CHAIN_DISCHARGE, shieldMult: o?.shieldMult ?? 1 });
  // the discharge's own visual (the core has no ctx call for the 'discharge' event): event 'effect' with the
  // caller's mechanic id, at the enemy, r = jump range in tiles, enemy = the discharged one
  ctx.show(e.x, e.y, units(ctx.stat('arc.jumpRange')) * (o?.rangeMul ?? 1), e.x, e.y, e);
  return true;
}

/**
 * Conduction on one enemy a jump reached: adds 'arc.conductShare' % of a hit's charge ('arc.chargePerHit').
 * Default (the Arc tree's reading): conduction alone never completes a charge, it stops a hair short of full, so
 * the enemy discharges at its next hit; Runaway Current (arc.chainReaction) is what makes a jump-filled enemy
 * discharge at once. `fill: true` lets the add complete the charge (the tower's full hooks then run, with the
 * caller's lineage: arc.charge discharges it only if the lineage holds no discharge or the depth is within
 * 'arc.cascadeDepth').
 */
export function conduct(ctx: Ctx<any>, e: Foe, fill = false, share = ctx.stat('arc.conductShare')): number {
  const max = ctx.stat('arc.chargeMax');
  if (!(max > 0) || !e.alive) return 0;
  const amount = ctx.stat('arc.chargePerHit') * share / 100;
  if (fill) return addCharge(ctx, e, amount);
  const cur = ctx.tag(e, CHARGE);
  const add = Math.max(0, Math.min(amount, max * (1 - SHORT) - cur));
  return add > 0 ? ctx.addTag(e, CHARGE, add) : cur;
}

/** True when conduction brought `e` up to full (the state Runaway Current discharges). */
export function conductedFull(ctx: Ctx<any>, e: Foe): boolean {
  const max = ctx.stat('arc.chargeMax');
  return max > 0 && ctx.tag(e, CHARGE) >= max * (1 - 2 * SHORT);
}

/** The damage of a hit before armour and shields: its amount, times the crit multiplier on a crit. Jumps take
 *  their share of this. */
export function hitDamage(hit: Hit): number { return hit.amount * (hit.crit ? hit.critMult : 1); }

type ChainArg = Partial<ChainSpec> & Pick<ChainSpec, 'amount' | 'jumps' | 'range' | 'share'>;

/**
 * ctx.chain from `origin`, also when `origin` has just died (the core runs a chain only from a live enemy: a bolt
 * that kills its target would otherwise not jump at all). From a dead origin the first jump is made here as a
 * ctx.zap to the nearest live enemy within range (the strongest with pick 'strong'), and the chain runs on from
 * there with one jump fewer and the second jump's share. In a hit hook pass `dying = hit.killed`: the core
 * removes a killed enemy only after the hit hooks. Jump hooks do not see that first segment; chainEnd
 * counts it through shiftedJumps(). Returns the enemy the chain starts from, or null if nothing could jump.
 */
export function startChain(ctx: Ctx<any>, origin: Foe, spec: ChainArg, dying = false): Foe | null {
  if (origin.alive && !dying) { ctx.chain(origin, spec); return origin; }
  return startChainAt(ctx, origin.x, origin.y, spec, origin);
}

/** A chain from a point (where an enemy died): the first jump is a ctx.zap from (x, y) to the nearest live enemy
 *  within range (the strongest with pick 'strong'), then the chain runs on from it (see startChain). */
export function startChainAt(ctx: Ctx<any>, x: number, y: number, spec: ChainArg, exclude: Foe | null = null): Foe | null {
  if (spec.jumps < 1) return null;
  const next = spec.pick === 'strong' ? ctx.strongest(x, y, spec.range, exclude) : ctx.nearest(x, y, spec.range, exclude);
  if (!next) return null;
  const growth = spec.growth ?? 0;
  const first = spec.amount * Math.max(0, spec.share);
  const name = spec.name ?? '';
  if (spec.jumps > 1) {
    ctx.chain(next, { ...spec, jumps: spec.jumps - 1, share: spec.share + growth });
    noteShift(ctx.tower, next.id);
  }
  ctx.zap(x, y, next, first, { cause: spec.cause ?? 'chain', crit: spec.crit ?? 'never', ...(name ? { name } : {}) });
  return next;
}

/* ---------- per-tower bookkeeping shared by the Arc's own mechanics ---------- */

/** One registry per tower (keyed by the live tower object). */
export function perTower<S>(make: () => S): (t: TowerView) => S {
  const map = new WeakMap<TowerView, S>();
  return (t) => { let s = map.get(t); if (!s) { s = make(); map.set(t, s); } return s; };
}

const shifts = perTower(() => new Map<number, number>());
function noteShift(t: TowerView, firstId: number): void { const m = shifts(t); if (m.size > 64) m.clear(); m.set(firstId, (m.get(firstId) ?? 0) + 1); }
/** Jumps a chain made before it started at `firstId` (startChain from a dead origin): add them to ChainEnd.jumps.
 *  Reading consumes the note. */
export function shiftedJumps(t: TowerView, firstId: number): number {
  const m = shifts(t);
  const n = m.get(firstId) ?? 0;
  if (n) { if (n > 1) m.set(firstId, n - 1); else m.delete(firstId); }
  return n;
}

/** An enemy reference that survives pooling (the core reuses enemy objects: compare the id). */
export interface Ref { e: Foe; id: number }
export function ref(e: Foe): Ref { return { e, id: e.id }; }
export function live(r: Ref | null | undefined): Foe | null { return r && r.e.alive && r.e.id === r.id ? r.e : null; }
