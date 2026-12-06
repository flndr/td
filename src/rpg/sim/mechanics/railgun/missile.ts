// railgun+missile, Seeking Slug: "After piercing an enemy, the slug bends toward the next enemy instead of flying
// on straight." 5 mechanics. The turns are the Missile mastery's re-targeting: how many (missile.redirects), how far
// (missile.seekReach), and the damage after a turn (missile.redirectBonus through the mastery's own Second Wind,
// missile.secondWind, which this pairing's Target Picking switches on).
//
// How a slug seeks: an instant line cannot turn, so a seeking slug is a FLYING slug (the core's flat flight) that
// hits whatever its path crosses (Shot.sweep, as the line does) and, after each enemy, flies on to the nearest enemy
// it has not hit within missile.seekReach (Shot.carryOnHit with Shot.carry = turns, Shot.pick 'strong' with Target
// Picking), losing the slug's loss per enemy at each turn (Shot.carryShare). When the turns are spent it flies on
// straight through what is left of its pierces. In all it hits railgun.pierce enemies (shared.ts reading 1).
import type { Ctx, LaunchSpec, Shot } from '../../contract';
import { defineMechanic, shotFlag, units } from '../../registry';
import { LIMITS } from '../../rules';
import { RETURN, count, perTower } from './shared';

/** The Missile mastery's flag for an attack that has turned (owner: the Missile implementer, mechanics/missile/
 *  shared.ts TURNED; the same name gives the same handle). Its Second Wind adds missile.redirectBonus to such hits. */
const TURNED = shotFlag('missile.turned');

/** Flight speed of a seeking slug, tiles per second. Not a design number: a seeking slug cannot be an instant line
 *  (a line does not turn), so it flies; this makes the flight look instant (the whole range in under 0.1 s) without
 *  tunnelling through enemies. Damage, pierces and turns are all from the sheet. */
const SLUG_SPEED = 60;

/** Whether a shot of this tower seeks: the pairing is on, the shot is a slug that may hit more than one enemy, and
 *  the slug has a turn to make. */
export function seekOn(ctx: Ctx<any>, shot: Shot): boolean {
  return ctx.has('railgun+missile.seek') && shot.delivery === 'line' && shot.pierce > 0 && count(ctx.stat('missile.redirects')) > 0;
}

/** The fields that make a slug seek (on the shot in a fire hook, or on a launched side line). */
export function seekFields(ctx: Ctx<any>, pierce: number, loss: number, gain: number): Pick<LaunchSpec, 'carry' | 'carryOnHit' | 'carryShare' | 'carryReach' | 'pick' | 'sweep' | 'speed'> {
  return {
    carry: Math.min(LIMITS.retargets, count(ctx.stat('missile.redirects')), pierce),
    carryOnHit: true,
    carryShare: Math.max(0, 1 - loss) * (1 + gain),
    carryReach: units(ctx.stat('missile.seekReach')),
    pick: ctx.has('railgun+missile.picking') ? 'strong' : 'near',
    sweep: true,
    speed: SLUG_SPEED,
  };
}

/** Seeking Slug (the gateway): "After piercing an enemy, the slug turns toward the nearest enemy it has not hit within
 *  {missile.seekReach}, up to {missile.redirects} times." Runs after the side lines are made (order 20); its hit hook
 *  flags the slug TURNED when it is about to turn (the Missile mastery's Second Wind reads it), and keeps a kill that
 *  the core lets turn for free from adding an enemy to the slug (only Kill Chain adds one). */
export const seek = defineMechanic({
  id: 'railgun+missile.seek',
  order: 20,
  hooks: {
    fire(ctx, shot) {
      if (!seekOn(ctx, shot)) return;
      const f = seekFields(ctx, shot.pierce, shot.pierceLoss, shot.pierceGain);
      shot.delivery = 'projectile';
      shot.speed = f.speed!;
      shot.sweep = true;
      shot.carry = f.carry!; shot.carryOnHit = true; shot.carryShare = f.carryShare!; shot.carryReach = f.carryReach!; shot.pick = f.pick!;
      // the Missile mastery's Second Wind counts an unspent re-target as "turned" on a flying shot: give it its
      // re-targets, so only a real turn (the TURNED flag below, or a re-target) counts
      shot.retargets = Math.max(shot.retargets, count(ctx.stat('missile.redirects')));
      shot.reach = Math.max(shot.reach, units(ctx.stat('missile.seekReach')));
      shot.look = shot.look || 'railgun+missile.seek';
      bases(ctx.tower).set(shot.index, { base: shot.damage, spare: Math.min(LIMITS.retargets, count(ctx.stat('missile.redirects'))) - shot.carry });
    },
    hit(ctx, hit) {
      const s = hit.shot;
      if (!s || s.delivery !== 'projectile' || !(s.carry > 0) || ctx.flagged(s, RETURN)) return;
      // the core turns after this hit while carry lasts; a turn after a KILL costs the slug no pierce: take one
      // pierce back so that the slug still hits railgun.pierce enemies in all (Kill Chain gives its own back)
      if (hit.killed && ctx.nearest(hit.x, hit.y, s.carryReach || s.reach, hit.enemy)) s.pierce = Math.max(0, s.pierce - 1);
      ctx.flag(s, TURNED);
    },
    land(ctx, L) { bases(ctx.tower).delete(L.shot.index); },
  },
});

/** Each seeking slug's start damage and the turns it has beyond its pierces, by Shot.index (Kill Chain). */
const bases = perTower(() => new Map<number, { base: number; spare: number }>());

/** Target Picking: "Turns go to the enemy with the most health in reach, and the slug deals +{missile.redirectBonus}
 *  damage after it has turned." The pick is Seeking Slug's (Shot.pick 'strong'); the bonus is the Missile mastery's
 *  Second Wind (missile.secondWind, granted by the same node) on hits of a slug flagged TURNED, once. */
export const picking = defineMechanic({ id: 'railgun+missile.picking', hooks: {} });

/** Hunting Slug: "Seeking Slug with many more turns: the slug turns after each enemy it pierces, up to
 *  {missile.redirects} times in all." No rule of its own: the keystone's +10 re-targets (the sheet) on Seeking Slug,
 *  bounded as every slug by 'railgun.pierce'. */
export const hunt = defineMechanic({ id: 'railgun+missile.hunt', hooks: {} });

/** Kill Chain: "When the slug kills, it hits {railgun+missile.killPierce} more enemy and gets back the damage it lost
 *  on the way." On a kill by a seeking slug: pierce + killPierce (turns too, while it has turns beyond its pierces:
 *  it turns after each pierce), and its damage at the next enemy back to what it started with (the core still
 *  applies the loss of the turn or pierce after this hit, so it is divided out). */
export const killChain = defineMechanic({
  id: 'railgun+missile.killChain',
  order: 21,
  hooks: {
    hit(ctx, hit) {
      const s = hit.shot;
      if (!hit.killed || !s || s.delivery !== 'projectile' || ctx.flagged(s, RETURN)) return;
      const rec = bases(ctx.tower).get(s.index);
      if (!rec) return;
      const more = count(ctx.stat('railgun+missile.killPierce'));
      s.pierce += more;
      // the added enemies are reached the seeking way while the slug has turns to spare (it turns after each pierce)
      const turns = Math.min(more, rec.spare);
      if (turns > 0) { s.carry += turns; rec.spare -= turns; }
      const next = s.carry > 0 ? s.carryShare : Math.max(0, 1 - s.pierceLoss) * (1 + s.pierceGain);
      if (next > 0) s.damage = Math.max(s.damage, rec.base / next);
    },
  },
});

/** Return Run: "At the end of its flight the slug turns around once and flies its whole path back, hitting
 *  everything on it again." When a slug lands, its path (the tower, then every enemy it hit, in order) is flown
 *  backwards as instant lines, each piercing everything on it (up to the core's pierce limit) with the damage the
 *  slug had at the end and its loss per enemy within each leg; cause 'repeat' (an extra pass of the attack; it never
 *  returns again: makes 'repeat'). A leg stops a little short of its end, so the enemy there is hit by the next leg
 *  only. */
export const returnRun = defineMechanic({
  id: 'railgun+missile.returnRun',
  order: 30,
  makes: 'repeat',
  hooks: {
    land(ctx, L) {
      const s = L.shot;
      if (ctx.flagged(s, RETURN) || L.hits.length === 0) return;
      const t = ctx.tower;
      let leg = 0;
      for (let i = L.hits.length - 1; i >= 0; i--, leg++) {
        const a = L.hits[i], b = i > 0 ? L.hits[i - 1] : null;
        const tx = b ? b.x : t.x, ty = b ? b.y : t.y;
        const len = Math.hypot(tx - a.x, ty - a.y);
        ctx.launch({
          kind: 'slug', delivery: 'line', cause: 'repeat', look: 'railgun+missile.returnRun', x: a.x, y: a.y, tx, ty,
          reach: b ? Math.max(0.05, len - SHORT_OF_NEXT) : Math.max(0.05, len), damage: s.damage, pierce: LIMITS.pierce,
          pierceLoss: s.pierceLoss, armorIgnore: s.armorIgnore, crit: s.crit > 0 ? 'roll' : 'never', size: s.size,
          flags: [RETURN], delay: leg * LEG_DELAY,
        });
      }
    },
  },
});
/** Tiles a leg of the way back stops short of its end point (the enemy there belongs to the next leg). Geometry, not
 *  a design number. */
const SHORT_OF_NEXT = 0.3;
/** Seconds between two legs of the way back (drawing only). */
const LEG_DELAY = 1 / 60;

export const MISSILE = [seek, picking, hunt, killChain, returnRun];
