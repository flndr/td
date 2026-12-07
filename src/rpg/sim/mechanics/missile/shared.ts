// Shared pieces of the Missile mechanics: tags, shot flags, and small helpers the primary tree, the secondary tree
// and the pairings all use. Nothing here is a mechanic. Other folders may import the tags (MARK, TAG) to read
// whether an enemy carries a Missile mark.
import type { Ctx, Foe, Hit, LaunchSpec, ProjectileView, Shot, ShotFlag } from '../../contract';
import { defineTag, shotFlag, units } from '../../registry';
import { LIMITS } from '../../rules';

/* ---------------------------------------------------------------- tags */

/** Target Marking (primary): +missile.markDamage damage taken from this tower (a fraction), for missile.markTime. */
export const MARK = defineTag({ id: 'missile.mark', perTower: true, role: 'mark' });
/** Tracking Mark (secondary, on any primary): +missile.tagDamage from this tower, for missile.tagTime. */
export const TAG = defineTag({ id: 'missile.tag', perTower: true, role: 'mark' });
/** Thermal Execution's armour burn: a shred (fraction of the armour) per tower, while missiles burn on it. */
export const ARMOR_BURN = defineTag({ id: 'missile+beam.armorBurn', perTower: true, role: 'shred' });

/** A mark's value when the mark gives no extra damage (Lethal Tracking without Tracking Mark ranks): the enemy
 *  still counts as marked. Far below anything the damage pipeline would show. */
export const MARK_ONLY = 1e-6;

/* ---------------------------------------------------------------- shot flags */

/** Pod missiles (missile.pods) and ripple missiles (missile.ripple): the "secondary" missiles that Needle Pods and
 *  Bursting Pods extend the pairings to. */
export const POD = shotFlag('missile.pod');
export const RIPPLE = shotFlag('missile.ripple');
/** An attack that has turned to a new target in a way the core's re-target count does not show (a seeking slug
 *  of railgun+missile turns by carrying on after each hit): the pairing that turns it flags it, and Second Wind
 *  (missile.secondWind) reads it. The same name gives the same handle in every folder. */
export const TURNED = shotFlag('missile.turned');
/** Rail Launch: the look of its missiles. */
export const RAIL_NAME = 'missile+railgun.railLaunch';

export const isPod = (ctx: Ctx<any>, shot: Shot | null): boolean => ctx.flagged(shot, POD) || ctx.flagged(shot, RIPPLE);

/** A shot of the launcher: the main missile, a pod or a ripple (all fly as kind 'missile'). */
export function isMissileShot(shot: Shot | null): boolean { return !!shot && shot.kind === 'missile'; }
/** A hit by one of the launcher's missiles (its impact or a pierce on the way), not a blast, spark or burn. */
export function isMissileHit(hit: Hit): boolean { return isMissileShot(hit.shot); }

/* ---------------------------------------------------------------- numbers */

/** The tower's live range in tiles (the range the texts mean: "the edge of range", "within range"). */
export function rangeTiles(ctx: Ctx<any>): number { return ctx.range ?? units(ctx.stat('range')); }

/** Long Flight: damage x (1 + flightBonus x share of range flown). The flight is measured as the distance from the
 *  tower to the impact point ("+X on a target at the edge of range"), at most the whole range. A steering missile
 *  flies a little further than the straight line; the text measures the target's distance, so this is the reading
 *  (the core keeps the flown distance internally; a Landing/Hit field for it would allow the other reading). */
export function flightFactor(ctx: Ctx<any>, x: number, y: number): number {
  if (!ctx.has('missile.longFlight')) return 1;
  const r = rangeTiles(ctx);
  const d = Math.hypot(x - ctx.tower.x, y - ctx.tower.y);
  return 1 + (ctx.stat('missile.flightBonus') / 100) * (r > 0 ? Math.min(1, d / r) : 0);
}

/** "The hit" a blast or a second explosion takes its share of: the missile's damage at the impact point (Long
 *  Flight included, before crit and armour). */
export function impactDamage(ctx: Ctx<any>, shot: Shot, x: number, y: number): number {
  return shot.damage * flightFactor(ctx, x, y);
}

/** The live damage of one of this tower's missiles in flight (ProjectileView.damage, kept up to date by the core). */
export function flyingDamage(p: ProjectileView): number { return p.damage ?? 0; }

/** Enough already on its way to kill it: the damage of this tower's shots in flight at e, against its health and
 *  shield (armour and marks are not counted: the guard errs on the side of firing). */
export function doomed(ctx: Ctx<any>, e: Foe): boolean { return ctx.incoming(e) >= e.hp + e.shield; }

/** The tower's targeting mode as a score (higher first). */
export function priority(ctx: Ctx<any>, e: Foe): number {
  switch (ctx.tower.targeting) {
    case 'last': return -e.d;
    case 'strong': return e.hp + e.shield;
    case 'near': return -Math.hypot(e.x - ctx.tower.x, e.y - ctx.tower.y);
    default: return e.d;           // 'first' (and 'thickest', which the core resolves itself when no aim speaks)
  }
}

/** Enemies in range, best first by the tower's targeting mode, optionally without the doomed ones. A new array
 *  (aim and fire hooks run a few times a second per tower, not per hit). */
export function ranked(ctx: Ctx<any>, skipDoomed: boolean, exclude: Foe | null = null): Foe[] {
  const out: Foe[] = [];
  for (const e of ctx.inRange()) if (e !== exclude && (!skipDoomed || !doomed(ctx, e))) out.push(e);
  out.sort((a, b) => priority(ctx, b) - priority(ctx, a));
  return out;
}

export const capTurns = (n: number): number => Math.max(0, Math.min(LIMITS.retargets, Math.floor(n)));

/* ---------------------------------------------------------------- the launcher's extra missiles */

/** Line half-width for "on the straight line to the target" (an implementation tolerance, not a design number:
 *  about a small enemy's radius). */
const LINE_WIDTH = 0.1;

/**
 * Rail Launch's pierces: "pierce every enemy on the straight line to their target ... then explode on it". The shot
 * sweeps (Shot.sweep: it hits whatever its straight path crosses) and is given exactly as many pierces as enemies
 * stand on the line to its target at launch, so it goes through them and stops (lands, explodes) on the target.
 */
export function railPierces(ctx: Ctx<any>, x0: number, y0: number, target: Foe): number {
  let n = 0;
  for (const e of ctx.line(x0, y0, target.x, target.y, LINE_WIDTH)) if (e !== target) n++;
  return Math.min(LIMITS.pierce, n);
}

/** Draw scale of pods and ripples against the main missile (looks only). */
const POD_SIZE = 0.55;

/**
 * Launches a pod or ripple missile from the tower at `target`: a homing missile with `share` of the main missile's
 * damage that carries what makes a missile a missile on this tower: Pursuit Logic's turns, the Seeker's fly-ons,
 * and with Needle Pods the Piercing Pursuit of missile+railgun (or Rail Launch's sweep). Its hits have cause
 * 'projectile'; the warhead, marks, Long Flight, Penetrator and the Lock lens treat them as missiles.
 */
export function launchMissile(ctx: Ctx<any>, main: Shot, target: Foe, share: number, flag: ShotFlag, look: string): void {
  const spec: LaunchSpec = {
    kind: 'missile', delivery: 'homing', homing: true, look, target, damage: main.damage * share,
    speed: main.speed, crit: 'roll', size: POD_SIZE * main.size, flags: [flag], cause: 'projectile',
  };
  if (ctx.has('missile.retarget')) { spec.retargets = capTurns(ctx.stat('missile.retargets')); spec.reach = rangeTiles(ctx); }
  let carry = 0;
  if (ctx.has('missile.hunt')) { carry += ctx.stat('missile.hunts'); spec.carryReach = rangeTiles(ctx); spec.carryShare = 1; }
  if (ctx.has('missile+railgun.needlePods')) {
    const keep = Math.max(0, 1 - ctx.stat('railgun.passLoss') / 100);
    if (ctx.has('missile+railgun.railLaunch')) {
      spec.sweep = true;
      spec.pierce = railPierces(ctx, ctx.tower.x, ctx.tower.y, target);
      spec.pierceLoss = 1 - keep;
    } else if (ctx.has('missile+railgun.pursuit')) {
      carry += ctx.stat('railgun.passes');
      spec.carryOnHit = true;
      spec.carryShare = keep;
      spec.carryReach = Math.max(spec.carryReach ?? 0, units(ctx.stat('missile+railgun.reach')));
    }
  }
  if (carry > 0) spec.carry = capTurns(carry);
  ctx.launch(spec);
}
