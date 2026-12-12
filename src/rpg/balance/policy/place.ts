// Where a policy puts a tower. The worth of a tile is the bots' measure (scripts/rpg-bots.ts, moved to
// ../scenario/build.ts laneCoverage): the number of lane samples within the weapon's base range. The policies add
// two things: a tie among equally good tiles is broken by the policy's seeded generator (reading order without
// one), and a tower can be asked to stand next to another.
import { RANGE_UNITS_PER_TILE, type WeaponId } from '../../contract';
import { WEAPONS } from '../../data';
import type { FightView } from '../../sim/contract';
import { laneCoverage } from '../scenario/build';
import type { Rng } from './rng';

/** What placing reads of a fight. */
export type BoardView = Pick<FightView, 'cols' | 'rows' | 'lane' | 'buildable' | 'towerAt'>;

/** A policy's tile for a weapon: the best coverage among the free tiles (only those within `near.radius` tiles of
 *  `near` when any is free there), ties broken by `rng` (or the first in reading order without one). */
export function chooseTile(f: BoardView, weapon: WeaponId, cache: Map<WeaponId, Float64Array>, rng: Rng | null, near?: { x: number; y: number; radius: number }): [number, number] | null {
  let cov = cache.get(weapon);
  if (!cov) { cov = laneCoverage(f, WEAPONS[weapon].base.range / RANGE_UNITS_PER_TILE); cache.set(weapon, cov); }
  const pick = (within: boolean): [number, number] | null => {
    let ties: [number, number][] = [], score = -1;
    for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) {
      if (!f.buildable(c, r) || f.towerAt(c, r)) continue;
      if (within && near && Math.hypot(c + 0.5 - near.x, r + 0.5 - near.y) > near.radius) continue;
      const s = cov![r * f.cols + c];
      if (s > score) { score = s; ties = [[c, r]]; } else if (s === score) ties.push([c, r]);
    }
    if (!ties.length) return null;
    return rng ? ties[Math.floor(rng() * ties.length)] : ties[0];
  };
  return (near ? pick(true) : null) ?? pick(false);
}
