// The named lanes of a scenario's board (owner: RUNNER): the game's own, and custom lanes on the same 10 x 14 board
// for scenario variation (the owner's brief 8.4: path length and geometry). Tile-centre waypoints, as
// FightOptions.waypoints takes them; a custom lane has no scenery.
import type { BoardSpec, LaneShape } from './types';

export const LANES: Readonly<Record<Exclude<LaneShape, 'game'>, readonly (readonly [number, number])[]>> = {
  /** One leg down the middle. */
  straight: [[4, -1.3], [4, 14.3]],
  /** Half of that: the enemies leave the board in its middle. */
  short: [[4, -1.3], [4, 6.5]],
  /** A zigzag with four corners. */
  bends: [[1, -1.3], [1, 4], [8, 4], [8, 9], [1, 9], [1, 14.3]],
  /** A tight serpentine: six legs across the board. */
  long: [[1, -1.3], [1, 1], [8, 1], [8, 3], [1, 3], [1, 5], [8, 5], [8, 7], [1, 7], [1, 9], [8, 9], [8, 11], [1, 11], [1, 14.3]],
};

/** The waypoints for a board (undefined: the game's own lane and scenery). */
export function boardWaypoints(board: BoardSpec | undefined): readonly (readonly [number, number])[] | undefined {
  if (!board) return undefined;
  if (board.waypoints) return board.waypoints;
  if (!board.lane || board.lane === 'game') return undefined;
  return LANES[board.lane];
}
