// railgun+missile, Seeking Slug: "After piercing an enemy, the slug bends toward the next enemy instead of flying
// on straight." 5 mechanics. The turns are the Missile mastery's re-targeting: how many (missile.redirects), how far
// (missile.seekReach), and the damage after a turn (missile.redirectBonus through the mastery's own Second Wind,
// missile.secondWind, which this pairing's Target Picking switches on).
//
// How a slug seeks (the core's line is instant and straight; a slug that turns is a chain of short lines):
// - The shot hits the first enemy on its line alone (Shot.pierce 0) and a JOURNEY remembers what the slug has left:
//   enemies it may still hit (railgun.pierce in all, shared.ts reading 1), turns, its damage, loss and gain per
//   enemy, the enemies it hit and the points it passed.
// - When a segment lands, the journey is ready; at the tower's next tick it flies on: a turn to the nearest enemy
//   it has not hit within missile.seekReach (the strongest with Target Picking) while turns are left, else straight
//   on along its last heading to the first enemy it has not hit within range. Each later segment is one launched
//   instant strike at that one enemy (delivery 'bolt' with no pierce: the core's instant attack that strikes its
//   target first; a 'line' would hit whatever stands first on it, the enemy it starts from included), cause of the
//   shot, flag CONT; TURNED once it has turned, so the Missile mastery's Second Wind adds its bonus.
// - One segment a tick: the segments are launched from a `tick` hook (depth 1), because a segment launched from the
//   landing of the one before would be one effect deeper each time and the core's depth limit (6) would cut a
//   Hunting Slug of 13 enemies. The slug so takes 1/60 s per enemy: it visibly flies its path.
// PHASE2: with pierce resolved in flight the slug could be one flying projectile that turns (Shot.carryOnHit has
// no "strongest" pick and no turn budget apart from the carry; until then the journey is the honest version).
import type { Cause, Ctx, Foe, Shot } from '../../contract';
import { defineMechanic, shotFlag, units } from '../../registry';
import { LIMITS } from '../../rules';
import { CONT, LINE_W, RETURN, SIDE, count, perTower, rangeTiles } from './shared';

/** The Missile mastery's flag for an attack that has turned (owner: the Missile implementer, mechanics/missile/
 *  shared.ts TURNED; the same name gives the same handle). Its Second Wind adds missile.redirectBonus to such hits. */
const TURNED = shotFlag('missile.turned');

interface Journey {
  /** Enemy the current segment flies at (-1 for the main slug's first segment, matched by `idx`), Shot.index of the
   *  main slug, and the fight time the segment was launched. */
  next: number;
  idx: number;
  t: number;
  /** The current segment has landed on `next` (the next tick flies on). */
  ready: boolean;
  /** `next` died to the segment (Kill Chain). */
  killed: boolean;
  /** Enemies it may still hit, turns left, damage of the next hit, the damage it started with. */
  left: number;
  turns: number;
  dmg: number;
  base: number;
  loss: number;
  gain: number;
  ai: number;
  crit: boolean;
  cause: Cause;
  size: number;
  turned: boolean;
  /** Heading (unit) and the last point (where `next` stood when hit). */
  dx: number;
  dy: number;
  lx: number;
  ly: number;
  /** Enemies hit (ids) and the points of the path, from the start: x0, y0, x1, y1 ... */
  hit: number[];
  pts: number[];
}
interface Journeys { live: Journey[]; ended: Journey[] }
const journeys = perTower<Journeys>(() => ({ live: [], ended: [] }));
/** Seconds after which a segment that never landed (its launch dropped by a budget) is forgotten. */
const STALE = 0.5;

/** Whether a shot of this tower seeks: the pairing is on, the shot is a line that may hit more than one enemy, and
 *  the slug has a turn to make. */
export function seekOn(ctx: Ctx<any>, shot: Shot): boolean {
  return ctx.has('railgun+missile.seek') && shot.delivery === 'line' && shot.pierce > 0 && count(ctx.stat('missile.redirects')) > 0;
}

/** Starts the journey of a slug whose first segment flies at `first` (the main slug, or a side line from (ox, oy)). */
export function startJourney(ctx: Ctx<any>, first: Foe | null, shot: Shot, damage: number, ox = ctx.tower.x, oy = ctx.tower.y): void {
  const R = journeys(ctx.tower);
  const aim = first ?? shot.target;
  const dx = (aim ? aim.x : shot.tx) - ox, dy = (aim ? aim.y : shot.ty) - oy, L = Math.hypot(dx, dy) || 1e-9;
  R.live.push({
    next: first ? first.id : -1, idx: first ? -1 : shot.index, t: ctx.time, ready: false, killed: false,
    left: shot.pierce + 1, turns: Math.min(LIMITS.retargets, count(ctx.stat('missile.redirects'))),
    dmg: damage, base: damage, loss: shot.pierceLoss, gain: shot.pierceGain, ai: shot.armorIgnore, crit: shot.crit > 0,
    cause: shot.cause, size: shot.size, turned: false, dx: dx / L, dy: dy / L, lx: ox, ly: oy, hit: [], pts: [ox, oy],
  });
}

/** The journey a hit or a landing belongs to: the main slug's by its Shot.index, a later segment or a side line by
 *  the enemy it flew at. */
function find(ctx: Ctx<any>, R: Journeys, shot: Shot | null, enemy: Foe | null): Journey | null {
  if (!shot) return null;
  const main = !ctx.flagged(shot, CONT) && !ctx.flagged(shot, SIDE);
  for (const J of R.live) {
    if (J.ready || J.t !== ctx.time) continue;
    if (main ? J.idx === shot.index : enemy !== null && J.next === enemy.id) return J;
  }
  return null;
}

/** The next enemy of a journey: a turn while turns are left, else straight on. */
function nextOf(ctx: Ctx<any>, J: Journey): Foe | null {
  if (J.turns > 0) {
    const strong = ctx.has('railgun+missile.picking');
    let best: Foe | null = null, score = -Infinity;
    for (const o of ctx.near(J.lx, J.ly, units(ctx.stat('missile.seekReach')))) {
      if (J.hit.includes(o.id)) continue;
      const v = strong ? o.hp + o.shield : -Math.hypot(o.x - J.lx, o.y - J.ly);
      if (v > score) { score = v; best = o; }
    }
    if (best) {
      const dx = best.x - J.lx, dy = best.y - J.ly, L = Math.hypot(dx, dy) || 1e-9;
      J.turns--; J.turned = true; J.dx = dx / L; J.dy = dy / L;
      return best;
    }
  }
  const R = rangeTiles(ctx);
  for (const o of ctx.line(J.lx, J.ly, J.lx + J.dx * R, J.ly + J.dy * R, LINE_W)) if (!J.hit.includes(o.id)) return o;
  return null;
}

/** Seeking Slug (the gateway): "After piercing an enemy, the slug turns toward the nearest enemy it has not hit within
 *  {missile.seekReach}, up to {missile.redirects} times." Runs after the side lines are made (order 20). */
export const seek = defineMechanic({
  id: 'railgun+missile.seek',
  order: 20,
  hooks: {
    fire(ctx, shot) {
      if (!seekOn(ctx, shot)) return;
      startJourney(ctx, null, shot, shot.damage);
      shot.pierce = 0;                          // the first segment: the first enemy on the line alone
      shot.look = shot.look || 'railgun+missile.seek';
    },
    land(ctx, L) {
      const s = L.shot;
      if (ctx.flagged(s, RETURN)) return;
      const e = L.hits.length ? L.hits[0] : null;
      const J = find(ctx, journeys(ctx.tower), s, ctx.flagged(s, CONT) ? L.enemy : e);
      if (!J) return;
      if (!e) { J.left = 0; J.next = -1; }
      else { J.next = e.id; J.lx = e.x; J.ly = e.y; }
      if (J.idx >= 0 && e) { const dx = e.x - ctx.tower.x, dy = e.y - ctx.tower.y, d = Math.hypot(dx, dy) || 1e-9; J.dx = dx / d; J.dy = dy / d; }
      J.ready = true;
    },
    tick(ctx) {
      const R = journeys(ctx.tower);
      R.ended.length = 0;
      for (let i = R.live.length - 1; i >= 0; i--) {
        const J = R.live[i];
        if (!J.ready) { if (ctx.time - J.t > STALE) R.live.splice(i, 1); continue; }
        J.ready = false;
        if (J.next < 0) { R.live.splice(i, 1); continue; }
        J.hit.push(J.next); J.pts.push(J.lx, J.ly); J.left--; J.idx = -1;
        J.dmg *= Math.max(0, 1 - J.loss) * (1 + J.gain);
        if (J.killed) {
          J.killed = false;
          // Kill Chain: "it pierces 1 more enemy and gets back the damage it lost on the way"
          if (ctx.has('railgun+missile.killChain')) { J.left++; J.dmg = Math.max(J.dmg, J.base); }
        }
        const next = J.left > 0 ? nextOf(ctx, J) : null;
        if (!next) { R.live.splice(i, 1); R.ended.push(J); continue; }
        J.next = next.id; J.t = ctx.time;
        ctx.launch({
          kind: 'slug', delivery: 'bolt', cause: J.cause, look: 'railgun+missile.seek', x: J.lx, y: J.ly, target: next,
          damage: J.dmg, pierce: 0, armorIgnore: J.ai, crit: J.crit ? 'roll' : 'never', size: J.size,
          flags: J.turned ? [CONT, TURNED] : [CONT],
        });
        ctx.show(J.lx, J.ly, 0, next.x, next.y, next);
      }
    },
  },
});

/** Target Picking: "Turns go to the enemy with the most health in reach, and the slug deals +{missile.redirectBonus}
 *  damage after each turn." The pick is Seeking Slug's (it reads this mechanic); the bonus is the Missile mastery's
 *  Second Wind (missile.secondWind, granted by the same node) on every hit flagged TURNED: +redirectBonus on each
 *  hit after the slug has turned, not compounding per turn (the mastery's reading of "an attack that has turned"). */
export const picking = defineMechanic({ id: 'railgun+missile.picking', hooks: {} });

/** Hunting Slug: "The slug turns after every enemy it pierces, up to {missile.redirects} times." Seeking Slug's rule
 *  with the keystone's +10 re-targets (the sheet), bounded as every slug by railgun.pierce. */
export const hunt = defineMechanic({ id: 'railgun+missile.hunt', hooks: {} });

/** Kill Chain: "When the slug kills, it pierces 1 more enemy and gets back the damage it lost on the way." A kill by
 *  a segment of a seeking slug (the main slug's first enemy included) marks its journey; when the journey flies on
 *  it has one more enemy to hit and its damage back at what it started with (a turn bonus is not lost). */
export const killChain = defineMechanic({
  id: 'railgun+missile.killChain',
  hooks: {
    kill(ctx, hit) {
      const J = find(ctx, journeys(ctx.tower), hit.shot, hit.enemy);
      if (J) J.killed = true;
    },
  },
});

/** Return Run: "At the end of its flight the slug turns around once and flies its whole path back, hitting
 *  everything on it again." When a journey ends, its path (tower, every enemy hit, in order) is flown backwards as
 *  instant lines, each piercing everything on it (up to the core's pierce limit) with the damage the slug had at the
 *  end and its loss per enemy within each leg; cause 'repeat' (an extra pass of the attack; it never returns again:
 *  makes 'repeat'). A leg stops a little short of the next point, so the enemy there is hit by the next leg only.
 *  A slug that does not seek (one enemy in all) has no path to fly back. */
export const returnRun = defineMechanic({
  id: 'railgun+missile.returnRun',
  order: 30,
  makes: 'repeat',
  hooks: {
    tick(ctx) {
      const R = journeys(ctx.tower);
      for (const J of R.ended) {
        const p = J.pts;
        for (let i = p.length - 2, leg = 0; i >= 2; i -= 2, leg++) {
          const x = p[i], y = p[i + 1], tx = p[i - 2], ty = p[i - 1];
          const L = Math.hypot(tx - x, ty - y);
          const reach = i - 2 === 0 ? L : Math.max(0.05, L - SHORT_OF_NEXT);
          ctx.launch({
            kind: 'slug', delivery: 'line', cause: 'repeat', look: 'railgun+missile.returnRun', x, y, tx, ty, reach,
            damage: J.dmg, pierce: LIMITS.pierce, pierceLoss: J.loss, armorIgnore: J.ai, crit: J.crit ? 'roll' : 'never',
            size: J.size, flags: [RETURN], delay: leg * LEG_DELAY,
          });
        }
      }
      R.ended.length = 0;
    },
  },
});
/** Tiles a leg of the way back stops short of its end point (the enemy there belongs to the next leg). */
const SHORT_OF_NEXT = 0.3;
/** Seconds between two legs of the way back (drawing only). */
const LEG_DELAY = 1 / 60;

export const MISSILE = [seek, picking, hunt, killChain, returnRun];
