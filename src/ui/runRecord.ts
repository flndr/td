// What the game appends to the leaderboard's local run list (src/site/shared/runs.ts) when a run ends: built
// here as pure functions so the record is tested apart from the shell, which calls appendRun once per run on
// the same paths that pay the shards once.
import type { FinishedRun, RunLane } from '../site/shared/runs';

type Entry = Omit<FinishedRun, 'endedAt'>;

/** The machine game's figures of a run: machines built, the highest machine level, the main lanes used (most
 *  used first). Absent in the tower game. */
export interface MachineFigures { machines?: number; topLevel?: number; lanes?: readonly RunLane[] }

function withMachines(e: Entry, m: MachineFigures): Entry {
  if (m.machines !== undefined) e.machines = m.machines;
  if (m.topLevel !== undefined) e.topLevel = m.topLevel;
  if (m.lanes && m.lanes.length) e.lanes = [...m.lanes];
  return e;
}

/** A run that ended in the game: lost (gate fallen) or quit (restart, quit to title). */
export function endedRunEntry(o: { wave: number; world: number; tech: number; kills: number; playTime: number; shards: number; lost: boolean } & MachineFigures): Entry {
  return withMachines({ wave: o.wave, world: o.world, tech: o.tech, kills: o.kills, playTime: o.playTime, shards: o.shards, end: o.lost ? 'lost' : 'quit' }, o);
}

/** A saved run given up from the title (NEW RUN over CONTINUE). */
export function abandonedRunEntry(r: { wave: number; maxWorld: number; playTime: number } & MachineFigures, shards: number): Entry {
  return withMachines({ wave: r.wave, world: r.maxWorld, playTime: r.playTime, shards, end: 'abandoned' }, r);
}
