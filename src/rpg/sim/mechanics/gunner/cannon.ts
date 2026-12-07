// gunner+cannon, Detonator Rounds. Builds on the Cannon mastery's explosion (owned by the Cannon implementer:
// mechanics/cannon/shared.ts): cannonExplosion() deals cannon.payload % of the hit that set it off to every enemy
// within cannon.radius (not the enemy that set it off, unless Shaped Charge), and fused() shortens a build-up that
// ends in a detonation to cannon.fuse %. The explosions are this tower's (cause 'explosion'), so the Cannon
// mastery's Concussion, Volatile and Chain Reaction work on them by themselves.
// Owner: the Gunner mechanic implementer.
import type { Ctx, Foe, Hit } from '../../contract';
import { defineMechanic, defineTag, units } from '../../registry';
import { cannonExplosion, cappedRadius, fused } from '../cannon/shared';
import { F_BARRAGE, hitPower, pct, perTower } from './shared';

/** The belt: the count toward the next explosive round, shared by Detonator Rounds and Fire Discipline. */
const belt = perTower(() => ({ n: 0, armed: -1 }));

/** Hits per explosive round: blastEvery shortened by the Cannon mastery's fuse (the data's formula: rounded, at
 *  least 3, the stat's own minimum). */
const roundEvery = (ctx: Ctx<unknown>): number => Math.max(3, Math.round(fused(ctx, ctx.stat('gunner+cannon.blastEvery'))));

/** The Cannon mastery's explosion of one hit ({cannon.payload} of it on the {cannon.targets} nearest enemies within
 *  {cannon.radius}, the hit enemy spared). Round 2, ruling 5: the pairing caps its own explosions at the mastery's
 *  target count (an Autocannon's x5 explosive rounds on every enemy around made Shell Rounds 172 waves). */
function blastOf(ctx: Ctx<unknown>, hit: Hit, name: string): void {
  const r = units(ctx.stat('cannon.radius'));
  if (!(r > 0)) return;
  cannonExplosion(ctx, hit.x, hit.y, hitPower(hit), hit.enemy, { name, radiusMul: capped(ctx, hit.x, hit.y, hit.enemy) / r });
}

/**
 * Detonator Rounds (gateway): "Every {gunner+cannon.blastEvery}th hit is an explosive round: it deals
 * {gunner+cannon.blastMult} damage and explodes for {cannon.payload} of that hit on every enemy within
 * {cannon.radius}. The Cannon mastery's fuse ({cannon.fuse}) shortens the count."
 * The count runs over hits of the tower's attacks and repeats on the first enemy they reach. The Nth hit is made
 * the explosive round before its damage (x blastMult), and explodes after it.
 * This mechanic also makes the explosions of Shell Rounds (every hit) and Primed Crits (every crit), so that one
 * hit never explodes twice: the explosive round's blast stands for all three.
 */
export const blast = defineMechanic({
  id: 'gunner+cannon.blast',
  makes: 'explosion',
  hooks: {
    preHit(ctx, hit) {
      const b = belt(ctx);
      b.armed = -1;
      if (hit.pierced > 0) return;
      const need = roundEvery(ctx);
      b.n++;
      if (b.n >= need) {
        b.n = Math.min(b.n - need, need - 1);
        b.armed = hit.enemy.id;
        hit.amount *= ctx.stat('gunner+cannon.blastMult');
      }
      ctx.pips(b.n, need);
    },
    hit(ctx, hit) {
      if (hit.pierced > 0) return;
      const b = belt(ctx);
      const round = b.armed === hit.enemy.id;
      b.armed = -1;
      if (round) blastOf(ctx, hit, 'gunner+cannon.blast');
      else if (ctx.has('gunner+cannon.shellRounds')) blastOf(ctx, hit, 'gunner+cannon.shellRounds');
      else if (hit.crit && ctx.has('gunner+cannon.primedCrits')) blastOf(ctx, hit, 'gunner+cannon.primedCrits');
    },
    off(ctx) { ctx.pips(0, 0); },
  },
});

/** Primed Crits: "Every critical hit also explodes, for {cannon.payload} of the hit within {cannon.radius}." The
 *  explosion is made by gunner+cannon.blast (above), so a crit that is also the counted round explodes once; a crit
 *  takes no x blastMult. */
export const primedCrits = defineMechanic({ id: 'gunner+cannon.primedCrits', hooks: {} });

/** Shell Rounds: "Every hit sets off an explosion of {cannon.payload} of the hit within {cannon.radius}, not only
 *  explosive rounds." The explosion is made by gunner+cannon.blast (above): one per hit, the counted rounds keep
 *  their x blastMult. */
export const shellRounds = defineMechanic({ id: 'gunner+cannon.shellRounds', hooks: {} });

/**
 * Fire Discipline: "An explosion that hits {gunner+cannon.disciplineHits} or more enemies counts as that many hits
 * toward the next explosive round." Any explosion of this tower (explosive rounds, shell rounds, barrage shells,
 * limpets, the Cannon mastery's), once per explosion (its hits share a group; Hit.groupSize counts the enemies it
 * actually hit). It only feeds the count; the round itself comes with the next hit.
 */
export const feedback = defineMechanic<{ group: number }>({
  id: 'gunner+cannon.feedback',
  state: () => ({ group: 0 }),
  listens: ['explosion'],
  hooks: {
    hit(ctx, hit) {
      const n = ctx.stat('gunner+cannon.disciplineHits');
      if (hit.group === 0 || hit.group === ctx.state.group || hit.groupSize < n) return;
      ctx.state.group = hit.group;
      belt(ctx).n += n;
    },
  },
});

/**
 * Saturation Barrage: "Every {gunner+cannon.barrageEvery} hits call a barrage: {gunner+cannon.barrageShells} shells
 * land over {gunner+cannon.barrageSpan} on the most crowded spot in range, each an explosion of
 * {gunner+cannon.barrageDamage} of the tower's damage within {cannon.radius}. At most one barrage every
 * {gunner+cannon.barrageGuard}."
 * Hits as for the explosive round. The spot is chosen when the barrage is called (the point in range with the
 * most enemies within the radius); the shells are lobbed (the core's shell flight) and land one after another,
 * the first at once after its flight, the last barrageSpan later. A count reached during the guard waits for it.
 * Its own hits are explosions, so they never count toward another barrage.
 */
export const barrage = defineMechanic<{ n: number }>({
  id: 'gunner+cannon.barrage',
  state: () => ({ n: 0 }),
  listens: ['attack', 'repeat', 'projectile'],
  hooks: {
    hit(ctx, hit) {
      if (hit.cause === 'projectile' || hit.pierced > 0) return;
      const st = ctx.state;
      if (++st.n < ctx.stat('gunner+cannon.barrageEvery') || !ctx.ready(ctx.stat('gunner+cannon.barrageGuard'))) return;
      st.n = 0;
      const shells = ctx.stat('gunner+cannon.barrageShells');
      const span = ctx.stat('gunner+cannon.barrageSpan');
      const spot = ctx.densest(units(ctx.stat('cannon.radius')));
      if (spot.n === 0) return;
      for (let k = 0; k < shells; k++) {
        ctx.launch({
          kind: 'shell', delivery: 'shell', look: 'gunner+cannon.barrage', tx: spot.x, ty: spot.y, damage: 0,
          delay: shells > 1 ? (k * span) / (shells - 1) : 0, flags: [F_BARRAGE],
        });
      }
    },
    land(ctx, l) {
      if (!ctx.flagged(l.shot, F_BARRAGE)) return;
      ctx.explode(l.x, l.y, capped(ctx, l.x, l.y, null), pct(ctx.stat('gunner+cannon.barrageDamage')) * ctx.stat('damage'), {
        name: 'gunner+cannon.barrage',
      });
    },
  },
});

/** Limpet charges stuck on an enemy by this tower (kept until they go off), and the damage they hold. */
const LIMPETS = defineTag({ id: 'gunner+cannon.limpet', perTower: true, keep: Infinity });
const LIMPET_LOAD = defineTag({ id: 'gunner+cannon.limpet.load', perTower: true, keep: Infinity });

/** The pairing's own explosions (barrage shells, limpets) reach the Cannon mastery's {cannon.targets} nearest
 *  enemies within {cannon.radius}, like every explosion the mastery adds (ruling 5's target cap). */
function capped(ctx: Ctx<unknown>, x: number, y: number, exclude: Foe | null): number {
  return cappedRadius(ctx, x, y, units(ctx.stat('cannon.radius')), ctx.stat('cannon.targets'), exclude);
}

/**
 * Limpet Rounds: "Hits stick charges on the target, each worth {gunner+cannon.limpetDamage} of its hit. At
 * {gunner+cannon.limpetMax} charges, or when it dies, they all go off as one explosion on the {cannon.targets}
 * nearest enemies within {cannon.radius}."
 * One charge per hit of the tower's attacks and repeats on the first enemy they reach, holding limpetDamage % of
 * the damage that hit did (after armour, with its crit and every bonus of this tower: a Sniper's crits on a boss
 * load heavy charges; overkill counted, so a killing hit loads in full). Reading: limpets are a
 * build-up that ends in a detonation, so the Cannon mastery's fuse shortens it like the explosive round
 * (limpetMax x fuse %, rounded, at least 2, the stat's minimum). The explosion is centred on the enemy and hits it
 * too (the charges are on it); on its death, whoever killed it, it goes off where it died.
 */
export const limpet = defineMechanic({
  id: 'gunner+cannon.limpet',
  makes: 'explosion',
  hooks: {
    hit(ctx, hit) {
      if (hit.pierced > 0) return;
      // a killing hit sticks its charge too: it goes off at death
      const load = ctx.addTag(hit.enemy, LIMPET_LOAD, (hit.dealt + hit.overkill) * pct(ctx.stat('gunner+cannon.limpetDamage')));
      const n = ctx.addTag(hit.enemy, LIMPETS, 1);
      const need = Math.max(2, Math.round(fused(ctx, ctx.stat('gunner+cannon.limpetMax'))));
      if (n < need) return;
      ctx.clearTag(hit.enemy, LIMPETS);
      ctx.clearTag(hit.enemy, LIMPET_LOAD);
      ctx.explode(hit.enemy.x, hit.enemy.y, capped(ctx, hit.enemy.x, hit.enemy.y, null), load, { name: 'gunner+cannon.limpet' });
    },
    death(ctx, e) {
      const load = ctx.tag(e, LIMPET_LOAD);
      ctx.clearTag(e, LIMPETS);
      ctx.clearTag(e, LIMPET_LOAD);
      if (load > 0) ctx.explode(e.x, e.y, capped(ctx, e.x, e.y, null), load, { name: 'gunner+cannon.limpet' });
    },
  },
});

export const CANNON = [blast, primedCrits, feedback, barrage, shellRounds, limpet];
