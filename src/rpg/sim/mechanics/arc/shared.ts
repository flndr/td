// The Arc mastery's shared API: what every pairing that lends the Arc (gunner+arc, cannon+arc, missile+arc,
// railgun+arc, beam+arc) may call from its own hooks. Documented in ./SHARED.md; keep these names stable.
// Every function acts through the ctx it is given: the effects it makes belong to the CALLER's mechanic (its
// `makes`, `again`, lineage and depth), so the caller's loop guards apply.
import { CAUSES, type ChainSpec, type Ctx, type Foe, type Hit, type TowerView } from '../../contract';
import { units } from '../../registry';
import { CHAIN_DISCHARGE, CHARGE, SPENT } from './tags';

/** Lineage bit of a jump (Cause 'chain'). */
export const CHAIN_BIT = 1 << CAUSES.indexOf('chain');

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
  /** Jump range x this (Thunderstrike: 'gunner+arc.strikeReach'). */
  rangeMul?: number;
  /** Damage x this against shields (Shockbreaker: 'gunner+arc.shield'). */
  shieldMult?: number;
  /** Ignore the guard (the guard is still set). */
  force?: boolean;
}

/**
 * Discharges `e` now: its charge goes to 0, it takes 'arc.discharge' % of the tower's Damage (cause 'discharge',
 * name 'arc.charge'; the 'discharge' event with that amount), and lightning jumps from it 'arc.jumps' times within
 * 'arc.jumpRange', each jump with 'arc.jumpShare' % of the discharge (a ctx.chain named 'arc.charge', cause
 * 'chain'). The stun of Shock ('arc.shock', 'arc.shockTime') comes from the discharge hit. At most once per
 * 'arc.dischargeGuard' seconds per enemy and tower: returns false (and changes nothing) inside the guard.
 */
export function discharge(ctx: Ctx<any>, e: Foe, o?: DischargeOpts): boolean {
  if (!e.alive) return false;
  if (!ctx.readyOn(e, SPENT, ctx.stat('arc.dischargeGuard')) && !o?.force) return false;
  ctx.setTag(e, CHARGE, 0);
  const amount = ctx.s.damage * ctx.stat('arc.discharge') / 100 * (o?.mult ?? 1);
  ctx.damage(e, amount, { cause: 'discharge', name: CHAIN_DISCHARGE, shieldMult: o?.shieldMult ?? 1 });
  ctx.chain(e, {
    name: CHAIN_DISCHARGE, cause: 'chain', amount,
    jumps: ctx.stat('arc.jumps') + (o?.jumps ?? 0),
    range: units(ctx.stat('arc.jumpRange')) * (o?.rangeMul ?? 1),
    share: ctx.stat('arc.jumpShare') / 100,
  });
  ctx.discharge?.(e, amount);
  return true;
}

/**
 * Conduction on one enemy a jump reached: adds 'arc.conductShare' % of a hit's charge ('arc.chargePerHit'), up to
 * full. A charge completed this way is "filled by a jump" (the full hooks see 'chain' in ctx.lineage): arc.charge
 * leaves such an enemy for its next hit, Runaway Current (arc.chainReaction) discharges it at once. `fill` is kept
 * for callers of the first version and changes nothing.
 */
export function conduct(ctx: Ctx<any>, e: Foe, _fill = false, share = ctx.stat('arc.conductShare')): number {
  return addCharge(ctx, e, ctx.stat('arc.chargePerHit') * share / 100);
}

/** True when `e` holds a full charge from this tower (after conduct(): a jump has filled it). */
export function conductedFull(ctx: Ctx<any>, e: Foe): boolean {
  const max = ctx.stat('arc.chargeMax');
  return max > 0 && ctx.tag(e, CHARGE) >= max;
}

/** True when the hook handles something that came through a jump (ctx.lineage holds 'chain'). */
export function viaJump(ctx: Ctx<any>): boolean { return ((ctx.lineage ?? 0) & CHAIN_BIT) !== 0; }

/** The damage of a hit before armour and shields: its amount, times the crit multiplier on a crit. Jumps take
 *  their share of this. */
export function hitDamage(hit: Hit): number { return hit.amount * (hit.crit ? hit.critMult : 1); }

type ChainArg = Partial<ChainSpec> & Pick<ChainSpec, 'amount' | 'jumps' | 'range' | 'share'>;

/** ctx.chain from `origin` (the core starts a chain from where a dead origin stood). Kept as a thin wrapper
 *  because other folders import it; `_dying` is ignored. Returns the origin. */
export function startChain(ctx: Ctx<any>, origin: Foe, spec: ChainArg, _dying = false): Foe | null {
  ctx.chain(origin, spec);
  return origin;
}

/* ---------- per-tower bookkeeping shared by the Arc's own mechanics ---------- */

/** One registry per tower (keyed by the live tower object). */
export function perTower<S>(make: () => S): (t: TowerView) => S {
  const map = new WeakMap<TowerView, S>();
  return (t) => { let s = map.get(t); if (!s) { s = make(); map.set(t, s); } return s; };
}

/** An enemy reference that survives pooling (the core reuses enemy objects: compare the id). */
export interface Ref { e: Foe; id: number }
export function ref(e: Foe): Ref { return { e, id: e.id }; }
export function live(r: Ref | null | undefined): Foe | null { return r && r.e.alive && r.e.id === r.id ? r.e : null; }
