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

/* ---------- implementation constants (no stat: none of them is a design number) ---------- */
// Every number the texts give is read from the sheet. These only pace things the texts leave to the fight:

/** Flight speed (tiles per second) of homing bomblets (Hunter Bomblets) and seeking fragments: how soon they arrive,
 *  not how hard they hit (the texts give neither a speed nor a time; lobbed bomblets use the core's shell flight). */
export const BOMBLET_SPEED = 12;
export const FRAGMENT_SPEED = 14;
/** Rolling Barrage: the shells of one salvo leave this far apart (the text says "salvos", not how tight; any small
 *  gap keeps the shells from landing as one). */
export const SALVO_GAP = 0.12;
/** Lance Emitters re-judge which enemy is nearest this often (a sampling period of the continuous lance). */
export const LANCE_TICK = 0.25;

/* ---------- flags and tags ---------- */

/** Explosive round (public, see the header). */
export const EXPLOSIVE = shotFlag('cannon.explosive');
/** Every Nth shell at the same target (cannon.breach). */
export const BREACH = shotFlag('cannon.breach');
/** A hammer shell (cannon+gunner.hammer): its blast radius x {cannon+gunner.hammerRadius}. */
export const HAMMER = shotFlag('cannon+gunner.hammer');
/** The shell of a Capacitor Shell cycle that throws the arcs (cannon+arc.capacitor). */
export const CAPACITOR = shotFlag('cannon+arc.capacitor');
/** A bomblet in flight (cannon.bomblets explodes it where it lands) and one that splits before landing. */
export const BOMBLET = shotFlag('cannon.bomblets');
export const SPLIT = shotFlag('cannon.resplit');

/** Armour Crack: +damage taken from every tower (role 'exposed', under the core's one cap). The value is the
 *  fraction (stacks x crack / 100); each Cannon keeps its own stacks on an enemy. Every set gives it
 *  {cannon.crackTime} seconds (the tag's own keep is only the fallback). */
export const CRACK = defineTag({ id: 'cannon.crack', perTower: true, role: 'exposed' });
/** Breaching Round: shells this tower fired at an enemy (never forgotten: "every Nth shell at the same target"). */
export const BREACH_COUNT = defineTag({ id: 'cannon.breach.count', perTower: true, keep: Infinity });
/** Rattle: blasts this tower caught an enemy in (never forgotten: "every Nth blast on the same enemy"). */
export const RATTLE_COUNT = defineTag({ id: 'cannon+gunner.rattle.count', perTower: true, keep: Infinity });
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

/** Enemies within r of (x, y) (their radius counts, as in an explosion), nearest first, into `out`. */
export function nearList(ctx: Ctx<any>, x: number, y: number, r: number, out: Foe[], exclude: Foe | null = null): Foe[] {
  copyInto(out, ctx.near(x, y, r, exclude));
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
 * A blast happens where the shell LANDS (core `land` hook): a guided shell lands on its target, and a shell that
 * flies on after a kill (Stalker Shell) lands, and blasts, again at each enemy. Reused: never keep it.
 */
export interface Blast {
  x: number;
  y: number;
  /** Radius in tiles ({cannon.blastRadius}, x {cannon+gunner.hammerRadius} for a hammer shell). */
  r: number;
  /** The shell's damage ("of the shell's damage"). */
  shell: number;
  /** Damage of the blast to each enemy in it: {cannon.blast} % of the shell (Kinetic Core adds to the explosion
   *  itself, in its explode hook). */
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
  return units(ctx.stat('cannon.blastRadius')) * (ctx.flagged(shot, HAMMER) ? ctx.stat('cannon+gunner.hammerRadius') : 1);
}

/** Damage of the blast to each enemy in it, for a shell of `shell` damage. */
export function blastAmount(ctx: Ctx<any>, shell: number): number {
  return shell * pct(ctx.stat('cannon.blast'));
}

/** The impact of a shell on the enemy it lands on, as a share of its damage ({cannon.shellHit}: x9 for Heavy
 *  Artillery, x0.65 for Cluster Cannon, else 1). Only the impact: the blast, bomblets and every pairing's share
 *  of "the shell's damage" read the shell's damage itself. */
export function shellHit(ctx: Ctx<any>): number {
  return pct(ctx.s['cannon.shellHit'] ?? 100);
}

function fill(ctx: Ctx<any>, shot: Shot, x: number, y: number, enemy: Foe | null): Blast {
  B.shot = shot; B.enemy = enemy; B.shell = shot.damage;
  B.r = blastRadius(ctx, shot);
  B.amount = blastAmount(ctx, shot.damage);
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

/** The blast of a shell that ended its flight, or null (not a shell of the attack). */
export function landBlast(ctx: Ctx<any>, l: Landing): Blast | null {
  if (!isShell(l.shot)) return null;
  return fill(ctx, l.shot, l.x, l.y, l.enemy);
}

/** Enemies the blast catches besides its direct target (the same set its explosion hits), nearest first. */
export function caught(ctx: Ctx<any>, b: Blast, out: Foe[]): Foe[] {
  nearList(ctx, b.x, b.y, b.r, out);
  let k = 0;
  for (const e of out) if (e !== b.enemy) out[k++] = e;
  out.length = k;
  return out;
}

/**
 * The cause of the Cannon's own explosions (the blast, its aftershock, bomblets, Relay Explosions): 'explosion',
 * except on a Cannon with the Arc mastery. The Arc's charge (arc.charge) charges every enemy an explosion of the
 * tower hits, which multiplies with the crowd in the blast (ruling 5); there Conductive Shrapnel gives the charge
 * itself, to the shell's target (its hit) and the {cannon+arc.chargeTargets} nearest enemies in the blast, and the
 * explosions carry cause 'effect' (same damage, same proc coefficient) so that arc.charge does not see them.
 */
export function ownCause(ctx: Ctx<any>): Cause {
  return ctx.has('cannon+arc.shrapnel') ? 'effect' : 'explosion';
}

/** Names of the explosions that are "a blast" of the shell (Shockwave stuns in every one of them; Kinetic Core
 *  strengthens the shell's blast and its aftershock). */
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
 * One Cannon mastery explosion: {cannon.payload} % of `hitDamage` to the {cannon.targets} nearest enemies within
 * {cannon.radius} of (x, y) (the cap is cannon.explosion's explode hook, applied when it goes off).
 * `setter` (the enemy whose hit set it off) is spared; Shaped Charge's explode hook un-spares it ("also hit the
 * enemy that set them off"). Name 'cannon.explosion' unless opts.name. Its stun is Concussion's (cannon.concussion
 * stuns in every Cannon mastery explosion of the tower, see isMasteryExplosion). Acts through the caller's ctx: the
 * caller's makes, lineage and depth apply. Returns the explosion's group id (0 if none was made).
 */
export function cannonExplosion(ctx: Ctx<any>, x: number, y: number, hitDamage: number, setter: Foe | null, o?: CannonExplosionOpts): number {
  const amount = hitDamage * pct(ctx.stat('cannon.payload')) * (o?.mult ?? 1);
  const r = units(ctx.stat('cannon.radius')) * (o?.radiusMul ?? 1);
  if (!(amount > 0) || !(r > 0)) return 0;
  const name = o?.name ?? 'cannon.explosion';
  MASTERY_NAMES.add(name);
  return ctx.explode(x, y, r, amount, { ...o, cause: 'explosion', name, exclude: setter });
}

/**
 * The radius at which an explosion at (x, y) of radius r hits at most n enemies (the nearest by distance minus their
 * radius, as the core counts an explosion's reach), `exclude` not counted: r itself if n or fewer are in it, else
 * halfway between the n-th nearest and the next. The target cap of ruling 5, read where an explosion goes off.
 */
export function cappedRadius(ctx: Ctx<any>, x: number, y: number, r: number, n: number, exclude: Foe | null): number {
  if (!(n > 0) || !(r > 0)) return r;
  const list = ctx.near(x, y, r, exclude);
  if (list.length <= n) return r;
  KEYS.length = 0;
  for (const e of list) KEYS.push(dist(e.x, e.y, x, y) - e.r);
  KEYS.sort((a, b) => a - b);
  return Math.max(0, Math.min(r, (KEYS[n - 1] + KEYS[n]) / 2));
}
const KEYS: number[] = [];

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
