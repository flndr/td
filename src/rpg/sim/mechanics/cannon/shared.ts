// What every Cannon mechanic shares: the numbers the mechanic TEXTS fix (no stat carries them), the shot flags and
// per-enemy tags, the per-tower stores, the shell's BLAST (where it is, how big, how hard) and the targeting rule
// of Dead Zone and Spotter.
//
// THE PUBLIC PART (other implementers may import it; keep the names stable):
// - cannonExplosion(ctx, x, y, hitDamage, setter, opts?): one Cannon mastery explosion (s:cannon) set off by a hit
//   of `hitDamage`: {cannon.payload} % of it to every enemy within {cannon.radius}, not to `setter` unless the tower
//   has Shaped Charge. The X+cannon pairings (Detonator Rounds, Double Detonation, Detonator Slug, Cascade, Rupture
//   ...) call it from their own hooks; the effect belongs to THEIR mechanic (its makes, again, lineage, depth).
//   Concussion, Volatile and Chain Reaction then work on it by themselves (they listen to explosions and kills).
// - EXPLOSIVE: a shot flag. A shot flagged with it is an explosive round: every hit it makes sets off a Cannon
//   mastery explosion of that hit (done by cannon.explosion, so a pairing only has to flag the shot).
// - fused(ctx, normal): a build-up that ends in a detonation, shortened by {cannon.fuse} (Short Fuse and the
//   pairings' own fuse nodes change that stat).
import type { Cause, Ctx, DamageOpts, Foe, Hit, Landing, Shot, TargetMode, TowerView } from '../../contract';
import { CAUSES } from '../../contract';
import { defineTag, shotFlag, units } from '../../registry';

/* ---------- numbers fixed by the mechanic texts (the data has no stat for them; see the report) ---------- */

/** Plunging Fire: "for every range unit they fly beyond 8". */
export const PLUNGE_FREE_UNITS = 8;
/** Aftershock: "0.6 s after impact". */
export const AFTERSHOCK_DELAY = 0.6;
/** Armour Crack: "Stacks fade 4 s after the last hit". */
export const CRACK_KEEP = 4;
/** Relay Explosion and Blast Channel: "within 2" (range units, like every distance on the sheet). */
export const SMALL_BLAST_UNITS = 2;
/** Storm Front: "losing 20% of its damage per jump". */
export const STORM_LOSS = 0.2;
/** Tunnel Shell: "explodes 0.4 s later". */
export const TUNNEL_DELAY = 0.4;

/* ---------- flight and pacing for drawing (not balance numbers: they only decide when a thing lands) ---------- */

/** Homing bomblets (Hunter Bomblets), seeking fragments and guided shells, tiles per second. The guided shell
 *  flies at the speed of the core's lobbed shell (SHELL_SPEED in fight.ts). */
export const BOMBLET_SPEED = 12;
export const FRAGMENT_SPEED = 14;
export const GUIDED_SPEED = 9;
/** The shells of one Rolling Barrage salvo leave this far apart. */
export const SALVO_GAP = 0.12;
/** Lance Emitters re-judge their second enemy this often. */
export const LANCE_TICK = 0.25;
/** Rattle forgets the blasts on an enemy this long after the last one (the text gives no time; long enough for
 *  the slowest Cannon, Heavy Artillery at 0.75 shells a second, to land four). */
export const RATTLE_KEEP = 10;

/* ---------- flags and tags ---------- */

/** Explosive round (public, see the header). */
export const EXPLOSIVE = shotFlag('cannon.explosive');
/** A guided shell (cannon+missile): its blast is set off by each hit in flight, not by its landing. */
export const GUIDED = shotFlag('cannon+missile.guided');
/** Every Nth shell at the same target (cannon.breach). */
export const BREACH = shotFlag('cannon.breach');
/** A hammer shell (cannon+gunner.hammer): twice the blast radius. */
export const HAMMER = shotFlag('cannon+gunner.hammer');
/** The shell of a Capacitor Shell cycle that throws the arcs (cannon+arc.capacitor). */
export const CAPACITOR = shotFlag('cannon+arc.capacitor');
/** A bomblet in flight (cannon.bomblets explodes it where it lands) and one that splits before landing. */
export const BOMBLET = shotFlag('cannon.bomblets');
export const SPLIT = shotFlag('cannon.resplit');

/** Armour Crack: +damage taken from every tower (role 'exposed', under the core's one cap). The value is the
 *  fraction (stacks x crack / 100); each Cannon keeps its own stacks on an enemy. */
export const CRACK = defineTag({ id: 'cannon.crack', perTower: true, role: 'exposed', keep: CRACK_KEEP });
/** Breaching Round: shells this tower fired at an enemy. */
export const BREACH_COUNT = defineTag({ id: 'cannon.breach.count', perTower: true, keep: 30 });
/** Rattle: blasts this tower caught an enemy in. */
export const RATTLE_COUNT = defineTag({ id: 'cannon+gunner.rattle.count', perTower: true, keep: RATTLE_KEEP });
/** Thermal Lance: the Lock an emitter holds (the fullest of the enemy's emitters), drawn as EnemyView.lock. It is a
 *  per-tower tag, so the tower's `death` hooks (Meltdown) run when an enemy with emitters dies. */
export const EMITTER_LOCK = defineTag({ id: 'cannon+beam.lock', perTower: true, view: 'lock' });

/* ---------- small helpers ---------- */

const bit = (c: Cause): number => 1 << CAUSES.indexOf(c);
const SHELL_CAUSES = bit('attack') | bit('repeat');
/** A shot of the Cannon's own attack (its shells and their repeats), not a secondary projectile. */
export function isShell(shot: Shot | null): shot is Shot { return !!shot && (bit(shot.cause) & SHELL_CAUSES) !== 0; }
export const pct = (v: number): number => v / 100;
export const dist = (ax: number, ay: number, bx: number, by: number): number => Math.hypot(ax - bx, ay - by);
/** The damage a hit carried before armour (its crit included): what "of the hit" means for explosions. */
export function hitDamage(hit: Hit): number { return hit.amount * (hit.crit ? hit.critMult : 1); }

/** An enemy reference that survives the core's pooling (objects are reused: compare the id too). */
export interface Ref { e: Foe; id: number }
export const ref = (e: Foe): Ref => ({ e, id: e.id });
export const live = (r: Ref): Foe | null => (r.e.alive && r.e.id === r.id ? r.e : null);

/** A per-tower store several mechanics of one tower share (the state of one mechanic is private to it). */
export function perTower<S>(make: () => S): { get(t: TowerView): S; drop(t: TowerView): void } {
  const map = new WeakMap<TowerView, S>();
  return {
    get(t) { let s = map.get(t); if (!s) { s = make(); map.set(t, s); } return s; },
    drop(t) { map.delete(t); },
  };
}

/** Copies a query's buffer (valid only until 8 more queries) into a reused array. */
export function copyInto(out: Foe[], list: readonly Foe[]): Foe[] {
  out.length = 0;
  for (const e of list) out.push(e);
  return out;
}

/** Enemies within r of (x, y) (their radius counts, as in an explosion), nearest first, into `out`. An enemy the
 *  current hit has just killed (still `alive` inside a hit hook, health at 0) is left out. */
export function nearList(ctx: Ctx<any>, x: number, y: number, r: number, out: Foe[], exclude: Foe | null = null): Foe[] {
  out.length = 0;
  for (const e of ctx.near(x, y, r, exclude)) if (e.hp > 0) out.push(e);
  out.sort((a, b) => dist(a.x, a.y, x, y) - dist(b.x, b.y, x, y));
  return out;
}

/** Enemies outside a blast (beyond r plus their radius: the blast does not reach them) but within reach of its
 *  centre, nearest first, into `out`. */
export function outsideList(ctx: Ctx<any>, x: number, y: number, r: number, reach: number, out: Foe[]): Foe[] {
  nearList(ctx, x, y, reach, out);
  let k = 0;
  for (const e of out) if (dist(e.x, e.y, x, y) > r + e.r) out[k++] = e;
  out.length = k;
  return out;
}

/* ---------- the shell's blast ---------- */

/**
 * One blast of a Cannon shell, as every blast-driven mechanic sees it (Blast, Aftershock, Shockwave and Knockback on
 * the target, Bomblets, Seeded Blast, Conductive Shrapnel, Seeking Fragments, Rattle, Breaching Charge ...).
 * A blast happens where the shell LANDS (core `land` hook); a guided shell (cannon+missile) instead blasts at every
 * enemy it hits in flight (core `hit` hook), so a Stalker Shell that flies on explodes again at each kill.
 * Reused: never keep it.
 */
export interface Blast {
  x: number;
  y: number;
  /** Radius in tiles ({cannon.blastRadius}, x2 for a hammer shell). */
  r: number;
  /** The shell's damage ("of the shell's damage"). */
  shell: number;
  /** Damage of the blast to each enemy in it: {cannon.blast} % of the shell (Kinetic Core added). */
  amount: number;
  /** The enemy the shell hit directly (the blast spares it: "every OTHER enemy"), or null. */
  enemy: Foe | null;
  shot: Shot;
  /** Tunnel Shell: the pierced enemies explode one by one; the blast mechanic makes no blast of its own here. */
  tunnel: boolean;
}
const B: Blast = { x: 0, y: 0, r: 0, shell: 0, amount: 0, enemy: null, shot: null as unknown as Shot, tunnel: false };

/** Radius of this shell's blast, in tiles. */
export function blastRadius(ctx: Ctx<any>, shot: Shot | null): number {
  return units(ctx.stat('cannon.blastRadius')) * (ctx.flagged(shot, HAMMER) ? 2 : 1);
}

/** Damage of the blast to each enemy in it, for a shell of `shell` damage that pierced `pierced` enemies. */
export function blastAmount(ctx: Ctx<any>, shell: number, pierced: number): number {
  // Kinetic Core: "The final blast gains {cannon+railgun.kinetic} damage for every enemy the shell pierced."
  const kinetic = ctx.has('cannon+railgun.kinetic') ? pct(ctx.stat('cannon+railgun.kinetic')) * pierced : 0;
  return shell * pct(ctx.stat('cannon.blast')) * (1 + kinetic);
}

function fill(ctx: Ctx<any>, shot: Shot, x: number, y: number, enemy: Foe | null, pierced: number): Blast {
  B.shot = shot; B.enemy = enemy; B.shell = shot.damage;
  B.r = blastRadius(ctx, shot);
  B.amount = blastAmount(ctx, shot.damage, pierced);
  B.tunnel = ctx.has('cannon+railgun.tunnel');
  B.x = x; B.y = y;
  if (ctx.has('cannon+railgun.breach')) {
    // Breaching Charge: "the blast is thrown forward behind it". Reading: the blast's centre moves one blast
    // radius further along the shell's flight (tower -> impact), so the target sits at its back edge and the
    // blast covers the enemies behind it. The target takes its own share (cannon+railgun.breach).
    const t = ctx.tower, d = dist(x, y, t.x, t.y);
    if (d > 1e-6) { B.x = x + (x - t.x) / d * B.r; B.y = y + (y - t.y) / d * B.r; }
  }
  return B;
}

/** The blast of a shell that ended its flight, or null (not a shell of the attack; a guided shell that already
 *  blasted at its hits). */
export function landBlast(ctx: Ctx<any>, l: Landing): Blast | null {
  if (!isShell(l.shot)) return null;
  if (ctx.flagged(l.shot, GUIDED) && l.hits.length > 0) return null;
  return fill(ctx, l.shot, l.x, l.y, l.enemy, l.pierced);
}

/** The blast of a guided shell hitting an enemy in flight, or null for any other hit. */
export function hitBlast(ctx: Ctx<any>, hit: Hit): Blast | null {
  const shot = hit.shot;
  if (!isShell(shot) || hit.cause === 'projectile' || !ctx.flagged(shot, GUIDED)) return null;
  return fill(ctx, shot, hit.x, hit.y, hit.enemy, 0);
}

/** Enemies the blast catches besides its direct target (the same set its explosion hits), nearest first. */
export function caught(ctx: Ctx<any>, b: Blast, out: Foe[]): Foe[] {
  nearList(ctx, b.x, b.y, b.r, out);
  let k = 0;
  for (const e of out) if (e !== b.enemy) out[k++] = e;
  out.length = k;
  return out;
}

/** Names of the explosions that are "a blast" of the shell (Shockwave stuns in every one of them). */
export const BLAST_NAMES: readonly string[] = ['cannon.blast', 'cannon.aftershock', 'cannon+railgun.tunnel'];

/* ---------- targeting: Dead Zone and Spotter ---------- */

/**
 * The target when Dead Zone or Spotter is on: among the enemies in range, those no closer than {cannon.minRange}
 * (Dead Zone), the one with the most health (Spotter: health plus shield, the core's 'strong'), else the one the
 * tower's targeting mode prefers. Both mechanics' aim hooks call this, so whichever runs first answers for both.
 */
export function cannonAim(ctx: Ctx<any>): Foe | null {
  const t = ctx.tower;
  const dead = ctx.has('cannon.deadZone') ? units(ctx.stat('cannon.minRange')) : 0;
  const mode: TargetMode = ctx.has('cannon.spotter') ? 'strong' : t.targeting;
  const list = copyInto(AIM_BUF, ctx.inRange());
  let best: Foe | null = null, score = -Infinity;
  for (const e of list) {
    const d = dist(e.x, e.y, t.x, t.y);
    if (d < dead) continue;
    let v: number;
    if (mode === 'first') v = e.d;
    else if (mode === 'last') v = -e.d;
    else if (mode === 'strong') v = e.hp + e.shield;
    else if (mode === 'near') v = -d;
    else {
      // thickest: as the core counts it (enemies within 1 tile), ties to the one furthest along
      let n = 0;
      for (const o of list) if (dist(o.x, o.y, e.x, e.y) <= 1 && dist(o.x, o.y, t.x, t.y) >= dead) n++;
      v = n + e.d * 1e-3;
    }
    if (v > score) { score = v; best = e; }
  }
  return best;
}
const AIM_BUF: Foe[] = [];

/* ---------- the Cannon mastery's explosion (public) ---------- */

export interface CannonExplosionOpts extends DamageOpts {
  /** Explosion damage x this (a pairing's own scaling of the payload, e.g. an explosive round's multiplier). */
  mult?: number;
  /** Radius x this. */
  radiusMul?: number;
}

/**
 * One Cannon mastery explosion: {cannon.payload} % of `hitDamage` to every enemy within {cannon.radius} of (x, y).
 * `setter` (the enemy whose hit set it off) is spared, unless the tower has Shaped Charge ("also hit the enemy that
 * set them off"). Name 'cannon.explosion' unless opts.name. Its stun is Concussion's (cannon.concussion listens to
 * every Cannon mastery explosion of the tower, see isMasteryExplosion). Acts through the caller's ctx: the caller's makes, lineage and depth apply.
 */
export function cannonExplosion(ctx: Ctx<any>, x: number, y: number, hitDamage: number, setter: Foe | null, o?: CannonExplosionOpts): void {
  const amount = hitDamage * pct(ctx.stat('cannon.payload')) * (o?.mult ?? 1);
  const r = units(ctx.stat('cannon.radius')) * (o?.radiusMul ?? 1);
  if (!(amount > 0) || !(r > 0)) return;
  const shaped = ctx.has('cannon.shapedCharge');
  const name = o?.name ?? 'cannon.explosion';
  MASTERY_NAMES.add(name);
  ctx.explode(x, y, r, amount, { ...o, cause: 'explosion', name, exclude: shaped ? null : setter });
}

/** Names of explosions made through cannonExplosion() (a pairing may give its own name). */
const MASTERY_NAMES = new Set<string>(['cannon.explosion', 'cannon.volatile', 'cannon.chainReaction']);

/**
 * True for an explosion ADDED by the Cannon mastery (the design's vocabulary: a "blast" is a shell's or missile's
 * own explosion, an "explosion" one the Cannon mastery adds): anything made through cannonExplosion(), the death
 * explosions (Volatile, Chain Reaction), and every explosion of an X+cannon pairing mechanic (its name starts with
 * '<weapon>+cannon.'). A primary's own blast ('missile.warhead', 'cannon.blast' ...) is not one.
 */
export function isMasteryExplosion(name: string): boolean {
  return MASTERY_NAMES.has(name) || /^[a-z]+\+cannon\./.test(name);
}

/** A build-up that ends in a detonation needs {cannon.fuse} % of its normal amount (at least the stat's floor). */
export function fused(ctx: Ctx<any>, normal: number): number {
  return normal * pct(ctx.stat('cannon.fuse') || 100);
}
