// What the game appends to the leaderboard's local run list (src/site/shared/runs.ts) when a run ends: built
// here as pure functions so the record is tested apart from the shell, which calls appendRun once per run on
// the same paths that pay the shards once.
import type { FinishedRun } from '../site/shared/runs';

type Entry = Omit<FinishedRun, 'endedAt'>;

/** A run that ended in the game: lost (gate fallen) or quit (restart, quit to title). */
export function endedRunEntry(o: { wave: number; world: number; tech: number; kills: number; playTime: number; shards: number; lost: boolean }): Entry {
  return { wave: o.wave, world: o.world, tech: o.tech, kills: o.kills, playTime: o.playTime, shards: o.shards, end: o.lost ? 'lost' : 'quit' };
}

/** A saved run given up from the title (NEW RUN over CONTINUE). */
export function abandonedRunEntry(r: { wave: number; maxWorld: number; playTime: number }, shards: number): Entry {
  return { wave: r.wave, world: r.maxWorld, playTime: r.playTime, shards, end: 'abandoned' };
}
