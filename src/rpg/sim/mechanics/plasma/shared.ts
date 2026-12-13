// What every Plasma mechanic shares: the shot flags and tags, the per-tower store of the tower's plasma FIELDS with
// the one place that pays them (the stacking rule), and Disrupted (the seconds a broken shield stays down).
//
// THE PUBLIC PART (other implementers may import it; keep the names stable):
// - layField(ctx, spec): lays one plasma field of this tower (a zone of kind 'field' for drawing; its damage is paid
//   by payFields under the stacking rule, never by the core's zone damage). PAIRS-A and PAIRS-B use it for the fields
//   their X+plasma pairings make, so that every plasma field follows one rule.
// - payFields(ctx): pays the tower's fields; run by plasma.shot (every Plasma tower) and plasma.lend (every tower
//   with Plasma as its second weapon) in their tick. A pairing's mechanic never needs to call it.
// - disruptSeconds(ctx, shot): how long a shield this shot breaks stays down on this tower.
// - lendField(ctx, x, y, hitAmount, opts?): THE lent field (Plasma as a second weapon): see its comment.
// - FIELD_TICK: how often fields pay (the core's zone tick).
//
// THE STACKING RULE (PLASMA_BUILD.md "What is decided", choice 3): a tower's fields do not add up on one enemy, only
// the strongest of its fields counts there; and the fields of at most two towers count on one enemy at once (the
// limit the elements' ground zones use: ELEMENT_LIMITS.zones.overlap). The two places are two shared tags on the
// enemy holding the tower that pays (first come; a place frees half a second after its tower last paid).
import type { Ctx, Foe, Shot, ShotFlag, Tag, Zone } from '../../contract';
import { ELEMENT_LIMITS } from '../../rules';
import { defineTag, shotFlag, units } from '../../registry';

/* ---------- implementation constants (no stat: none of them is a design number) ---------- */

/** Fields pay every 0.25 s, the core's zone and damage-over-time tick. */
export const FIELD_TICK = 0.25;
/** A tower keeps its place on an enemy this long after it last paid there (two ticks: no gap between payments). */
const HOLD = 2 * FIELD_TICK;
/** Shots of one salvo leave this far apart (as the Cannon's Rapid Shells). */
export const SALVO_GAP = 0.12;
/** Half-width of a line field (Piercing Plasma), tiles: the Railgun's line. */
export const LINE_FIELD_W = 0.15;
/** Lock counts as full from here (the Beam's own threshold). */
export const LOCK_FULL = 0.999;
/** A Lock passed by Passed Lock is given to the next target if it comes within this many seconds of the kill. */
export const PASS_WINDOW = 0.6;

/* ---------- flags and tags ---------- */
// Declared LAZILY, on first use: the other guns' X+plasma files import this module (lendField) while their folders
// load, before the Cannon's, Missile's, Railgun's ... own tags and flags exist. A tag's key and a flag's bit are given
// in the order of declaration and are part of the fight's state hash, so declaring ours at module level would renumber
// theirs and change the end state of fights that have no Plasma in them. Declared at first use, ours come after all
// of them. For the same reason this module imports nothing from another weapon's folder (the Arc's charge tag is
// looked up by its definition: defineTag returns the existing handle for the same id and definition).

interface Marks {
  /** A shot of a Plasma Storm fan launched beside the main shot (the main shot is the attack itself). */
  FAN: ShotFlag;
  /** A hammer shot (plasma+gunner.hammer): its broken shield stays down {plasma+gunner.hammerDisrupt} longer. */
  HAMMER: ShotFlag;
  /** A capacitor shot (plasma+arc.capacitor): it fills its target's Arc charge at once. */
  CAPACITOR: ShotFlag;
  /** The two places on an enemy for towers whose fields count there (value: the tower's id + 1). */
  PLACE_A: Tag;
  PLACE_B: Tag;
  /** Clinging Plasma: the field damage a second an enemy keeps taking after it left this tower's fields. */
  CLING: Tag;
  /** An enemy whose next discharge stuns (a capacitor shot filled it). */
  CAP_MARK: Tag;
  /** The Arc mastery's charge (mechanics/arc/tags.ts CHARGE: the same definition gives the same handle). */
  CHARGE: Tag;
}
let MARKS: Marks | null = null;
/** Plasma's flags and tags (declared on the first call). */
export function marks(): Marks {
  return MARKS ??= {
    FAN: shotFlag('plasma.fanShot'),
    HAMMER: shotFlag('plasma+gunner.hammer'),
    CAPACITOR: shotFlag('plasma+arc.capacitor'),
    PLACE_A: defineTag({ id: 'plasma.field.placeA', perTower: false, keep: HOLD }),
    PLACE_B: defineTag({ id: 'plasma.field.placeB', perTower: false, keep: HOLD }),
    CLING: defineTag({ id: 'plasma.cling', perTower: true }),
    CAP_MARK: defineTag({ id: 'plasma+arc.capacitor', perTower: true, keep: 1 }),
    CHARGE: defineTag({ id: 'arc.charge', perTower: true, max: 'arc.chargeMax', view: 'charge' }),
  };
}

/* ---------- small helpers ---------- */

export const pct = (v: number): number => v / 100;
export const dist = (ax: number, ay: number, bx: number, by: number): number => Math.hypot(ax - bx, ay - by);
/** An enemy reference that survives the core's pooling (objects are reused: compare the id too). */
export interface Ref { e: Foe; id: number }
export const ref = (e: Foe): Ref => ({ e, id: e.id });
export const live = (r: Ref | null): Foe | null => (r && r.e.alive && r.e.id === r.id ? r.e : null);
/** A shot of the tower's own attack (cause attack or repeat), not a secondary projectile. */
export const isAttack = (shot: Shot | null): shot is Shot => !!shot && (shot.cause === 'attack' || shot.cause === 'repeat');
/** The tower's range in tiles (live). */
export const rangeTiles = (ctx: Ctx<any>): number => ctx.range ?? units(ctx.stat('range'));

/** A per-tower store several mechanics of one tower share (the state of one mechanic is private to it). */
export function perTower<S>(make: () => S): { get(t: object): S; drop(t: object): void } {
  const map = new WeakMap<object, S>();
  return {
    get(t) { let s = map.get(t); if (!s) { s = make(); map.set(t, s); } return s; },
    drop(t) { map.delete(t); },
  };
}

/* ---------- Disrupted ---------- */

/** Seconds a shield broken by this shot stays down on this tower: {plasma.disrupt} (the Lance's +2 and Long
 *  Disruption included), a hammer shot's {plasma+gunner.hammerDisrupt} more, and at full Lock
 *  {plasma+beam.lockDisrupt} more. Other guns with Plasma as their second weapon pass their own seconds. */
export function disruptSeconds(ctx: Ctx<any>, shot: Shot | null): number {
  let s = ctx.stat('plasma.disrupt');
  if (ctx.flagged(shot, marks().HAMMER)) s += ctx.stat('plasma+gunner.hammerDisrupt');
  if (ctx.has('plasma+beam.lock') && ctx.tower.lock >= LOCK_FULL) s += ctx.stat('plasma+beam.lockDisrupt');
  return s;
}

/* ---------- fields ---------- */

export interface FieldSpec {
  /** Centre (tiles), or a line from (x, y) to (x1, y1). */
  x: number;
  y: number;
  x1?: number;
  y1?: number;
  /** Radius (a line: half-width), tiles. */
  r: number;
  seconds: number;
  /** Damage a second to an enemy in it (before the stacking rule). */
  dps: number;
  /** The hit's shield multiplier relative to the tower's (the core multiplies it by the tower's shieldMult): 1 for
   *  the gun's own fields; a lent field passes {plasma.lendShield} / the tower's shieldMult. */
  shieldMult?: number;
  /** Rides on an enemy (Breach Shot): the field ends when it dies. */
  follow?: Foe | null;
  /** The look and the damage's name ('plasma.field', 'plasma.lend', 'plasma+railgun.pierce' ...). */
  name: string;
}

interface FieldRec { z: Zone; dps: number; sm: number; name: string; ride: Ref | null; line: boolean; until: number }
interface Pay { e: Foe; dps: number; sm: number; name: string }
interface Store { recs: FieldRec[]; acc: number; best: Map<number, Pay>; pool: Pay[]; charged: Set<number>; lendNext: number }
const STORE = perTower<Store>(() => ({ recs: [], acc: 0, best: new Map(), pool: [], charged: new Set(), lendNext: -1 }));

/** The tower's live fields (for pairings that ask whether an enemy stands in one: Live Field). */
export function fieldsOf(ctx: Ctx<any>): readonly { x: number; y: number; x1: number; y1: number; r: number; line: boolean }[] {
  return STORE.get(ctx.tower).recs.map((f) => ({ x: f.z.x, y: f.z.y, x1: f.z.x1, y1: f.z.y1, r: f.z.r, line: f.line }));
}
/** Whether (x, y) lies in zone z (circle, or line within its half-width). */
export function inside(z: { x: number; y: number; x1: number; y1: number; r: number }, line: boolean, x: number, y: number, pad = 0): boolean {
  if (!line) return dist(x, y, z.x, z.y) <= z.r + pad;
  const dx = z.x1 - z.x, dy = z.y1 - z.y, L = dx * dx + dy * dy;
  const t = L > 0 ? Math.max(0, Math.min(1, ((x - z.x) * dx + (y - z.y) * dy) / L)) : 0;
  return dist(x, y, z.x + dx * t, z.y + dy * t) <= z.r + pad;
}

/** Lays one plasma field of this tower (see the header). Returns the zone, or null when none was made (no damage,
 *  no room: the core's zones per tower). */
export function layField(ctx: Ctx<any>, f: FieldSpec): Zone | null {
  if (!(f.dps > 0) || !(f.r > 0) || !(f.seconds > 0)) return null;
  const z = ctx.zone({
    kind: 'field', look: f.name, x: f.x, y: f.y, ...(f.x1 !== undefined ? { x1: f.x1, y1: f.y1 } : {}), r: f.r,
    seconds: f.seconds, dps: 0, every: 1e9, ...(f.follow ? { follow: f.follow } : {}),
  });
  if (!(z.until > ctx.time)) return null;   // dropped by the core (no room)
  STORE.get(ctx.tower).recs.push({ z, dps: f.dps, sm: f.shieldMult ?? 1, name: f.name, ride: f.follow ? ref(f.follow) : null, line: f.x1 !== undefined, until: z.until });
  return z;
}

/** Options of lendField (all optional; see lendField). */
export interface LendOpts {
  /** Radius in tiles (a line: its half-width) instead of {plasma.lendRadius}. */
  r?: number;
  /** Seconds instead of {plasma.lendTime}. */
  seconds?: number;
  /** Multiplier on the share of the hit ({plasma.lendShare} x this): 2 for double strength. */
  share?: number;
  /** The field rides on this enemy and ends when it dies. */
  follow?: Foe | null;
  /** A line field from (x, y) to (x1, y1), half-width `r` (default {plasma.lendRadius}). */
  x1?: number;
  y1?: number;
  /** true: not counted against the "one every {plasma.lendGuard} per tower" guard (and not blocked by it): for a
   *  pairing whose gateway already decides which hits leave a field. Default false: the guard applies. */
  free?: boolean;
  /** Its look and the damage's name (default 'plasma.lend'): '<gun>+plasma.<what>' for a pairing's own field. */
  name?: string;
}

/**
 * THE lent field (Plasma as another gun's second weapon; the lead's ruling of 13 December 2026). A pairing's
 * gateway mechanic decides WHICH hits leave a field and calls this; nothing lays a lent field by itself.
 * The field: at (x, y) (or the line to (x1, y1)), radius {plasma.lendRadius} (opts.r), {plasma.lendTime} seconds
 * (opts.seconds), {plasma.lendShare} % of `hitAmount` a second (x opts.share), x{plasma.lendShield} against shields
 * whatever the tower's own multiplier. At most one every {plasma.lendGuard} seconds per tower unless opts.free.
 * Paid under the stacking rule (payFields, run by plasma.lend on the tower). Its damage carries the build source of
 * plasma.lend (the second weapon) for the damage meter and the telemetry. Returns the zone (move it, end it), or
 * null when none was made (the guard, no damage, no room).
 */
export function lendField(ctx: Ctx<any>, x: number, y: number, hitAmount: number, opts: LendOpts = {}): Zone | null {
  const S = STORE.get(ctx.tower);
  if (!opts.free && ctx.time < S.lendNext) return null;
  const own = ctx.s.shieldMult ?? 1;
  const z = layField(ctx, {
    x, y, ...(opts.x1 !== undefined ? { x1: opts.x1, y1: opts.y1 ?? y } : {}),
    r: opts.r ?? units(ctx.stat('plasma.lendRadius')),
    seconds: opts.seconds ?? ctx.stat('plasma.lendTime'),
    dps: hitAmount * pct(ctx.stat('plasma.lendShare')) * (opts.share ?? 1),
    shieldMult: ctx.stat('plasma.lendShield') / Math.max(0.01, own),
    follow: opts.follow ?? null,
    name: opts.name ?? 'plasma.lend',
  });
  if (z && !opts.free) S.lendNext = ctx.time + ctx.stat('plasma.lendGuard');
  return z;
}

/** Claims (or keeps) one of the two places on e for this tower; false when two other towers hold them. */
function claim(ctx: Ctx<any>, e: Foe): boolean {
  const { PLACE_A, PLACE_B } = marks();
  const me = ctx.tower.id + 1;
  const a = ctx.tag(e, PLACE_A), b = ctx.tag(e, PLACE_B);
  if (a === me || (a === 0 && b !== me)) { ctx.setTag(e, PLACE_A, me, HOLD); return true; }
  if (b === me || b === 0) { ctx.setTag(e, PLACE_B, me, HOLD); return true; }
  return false;
}

const NEAR: Foe[] = [];
const OVERLAP = ELEMENT_LIMITS.zones.overlap;   // 2: "from at most two towers at once"
void OVERLAP;

/**
 * Pays this tower's fields, every FIELD_TICK: ends the ones whose time is up (a fading field explodes with
 * Explosive Plasma), lets them drift (Creeping Field), finds for every enemy the strongest of the tower's fields it
 * stands in, and deals that field's damage (cause 'zone': it ignores armour and does not hold a shield's clock) if
 * the tower holds one of the enemy's two places. Charged Plasma charges every enemy in a field; Clinging Plasma
 * keeps paying an enemy that left.
 */
export function payFields(ctx: Ctx<any>): void {
  const S = STORE.get(ctx.tower);
  if (S.recs.length === 0 && !ctx.has('plasma.cling')) return;
  S.acc += ctx.dt;
  if (S.acc < FIELD_TICK - 1e-9) return;
  S.acc -= FIELD_TICK;
  const now = ctx.time;
  // 1. the fields that ended
  let k = 0;
  for (const f of S.recs) {
    const rideGone = f.ride !== null && !live(f.ride);
    const over = now >= f.z.until || f.z.until !== f.until && f.z.until < now || rideGone;
    if (!over) { S.recs[k++] = f; continue; }
    if (!rideGone && ctx.has('plasma+cannon.explode') && f.z.until >= 0) fadeBlast(ctx, f);
  }
  S.recs.length = k;
  // 2. drift
  const creep = ctx.has('plasma+missile.creep') ? units(ctx.stat('plasma+missile.creep')) * FIELD_TICK : 0;
  if (creep > 0) for (const f of S.recs) {
    if (f.ride || f.line) continue;
    const to = ctx.nearest(f.z.x, f.z.y, units(ctx.stat('missile.seekReach')) + f.z.r);
    if (!to) continue;
    const d = dist(to.x, to.y, f.z.x, f.z.y);
    if (d < 1e-6) continue;
    const s = Math.min(d, creep);
    f.z.x += (to.x - f.z.x) / d * s; f.z.y += (to.y - f.z.y) / d * s;
  }
  // 3. the strongest field of this tower on each enemy in one
  const best = S.best;
  for (const p of best.values()) S.pool.push(p);
  best.clear();
  const charge = ctx.has('plasma+arc.field') ? ctx.stat('plasma+arc.fieldCharge') * FIELD_TICK : 0;
  S.charged.clear();
  for (const f of S.recs) {
    const z = f.z;
    const list = f.line ? ctx.line(z.x, z.y, z.x1, z.y1, z.r) : ctx.near(z.x, z.y, z.r);
    NEAR.length = 0;
    for (const e of list) NEAR.push(e);
    for (const e of NEAR) {
      if (!e.alive) continue;
      const had = best.get(e.id);
      if (!had) { const p = S.pool.pop() ?? { e, dps: 0, sm: 1, name: '' }; p.e = e; p.dps = f.dps; p.sm = f.sm; p.name = f.name; best.set(e.id, p); }
      else if (f.dps > had.dps) { had.dps = f.dps; had.sm = f.sm; had.name = f.name; }
      if (charge > 0 && !S.charged.has(e.id)) { S.charged.add(e.id); ctx.addTag(e, marks().CHARGE, charge); }
    }
  }
  // 4. pay
  const cling = ctx.has('plasma.cling') ? ctx.stat('plasma.cling') : 0;
  for (const p of best.values()) {
    if (!p.e.alive || !claim(ctx, p.e)) continue;
    ctx.damage(p.e, p.dps * FIELD_TICK, { cause: 'zone', name: p.name, shieldMult: p.sm });
    if (cling > 0) ctx.setTag(p.e, marks().CLING, p.dps, cling + FIELD_TICK);
  }
  // 5. Clinging Plasma: enemies that left every field of this tower keep taking its damage while the tag lasts
  if (cling > 0) for (const e of ctx.tagged(marks().CLING)) {
    if (best.has(e.id) || !e.alive) continue;
    const dps = ctx.tag(e, marks().CLING);
    if (dps > 0 && claim(ctx, e)) ctx.damage(e, dps * FIELD_TICK, { cause: 'dot', name: 'plasma.cling' });
  }
}

/** Explosive Plasma: a field that fades explodes for {plasma+cannon.fade} of its damage a second on the
 *  {plasma+cannon.fadeTargets} nearest enemies in it. */
function fadeBlast(ctx: Ctx<any>, f: FieldRec): void {
  const amount = f.dps * pct(ctx.stat('plasma+cannon.fade'));
  if (!(amount > 0)) return;
  const z = f.z;
  const cx = f.line ? (z.x + z.x1) / 2 : z.x, cy = f.line ? (z.y + z.y1) / 2 : z.y;
  const r = f.line ? dist(z.x, z.y, z.x1, z.y1) / 2 + z.r : z.r;
  ctx.explode(cx, cy, r, amount, { cause: 'explosion', name: 'plasma+cannon.fade', shieldMult: f.sm });
}
