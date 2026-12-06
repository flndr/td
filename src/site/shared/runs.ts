// Finished runs on this device: the record the game appends at the end of every run, and the website reads
// for its local leaderboard. No imports from the game, so the game can import this file without pulling in
// anything of the site (and the site without anything of the game).
//
// Storage: localStorage key RUNS_KEY ('age-of-defense.runs.v1'), value a JSON array of FinishedRun, oldest
// first, at most MAX_RUNS entries (the oldest are dropped). Every access is wrapped: storage may be missing,
// blocked or full, and nothing here ever throws.
//
// What the game calls (src/ui/shell.ts), once per run, where it already records the best wave:
//   in endRun():       appendRun({ wave: game.wave, world: maxWorld, tech: game.techLevel, kills: game.stats.kills,
//                                  playTime, shards, end: game.over ? 'lost' : 'quit' });
//   in abandonSaved(): appendRun({ wave: r.wave, world: r.maxWorld, playTime: r.playTime, shards: shardsFor(r.wave),
//                                  end: 'abandoned' });
// `endedAt` defaults to Date.now().

export const RUNS_KEY = 'age-of-defense.runs.v1';
export const MAX_RUNS = 100;

/** How a run ended: the gate fell; the player quit to the title; a saved run was given up with "New run". */
export type RunEnd = 'lost' | 'quit' | 'abandoned';

export interface FinishedRun {
  /** Wave reached (the wave the run ended on). */
  wave: number;
  /** Furthest world age of the run: 0 Stone, 1 Bronze, 2 Medieval, 3 Industrial, 4 Modern, 5 Future. */
  world: number;
  /** Tech level at the end (highest age any tower reached, 0..5), if known. */
  tech?: number;
  /** Enemies defeated, if known. */
  kills?: number;
  /** Seconds played. */
  playTime: number;
  /** Shards the run paid. */
  shards?: number;
  /** Date.now() when the run ended. */
  endedAt: number;
  end: RunEnd;
}

function storage(): Storage | null {
  try { return typeof window !== 'undefined' ? window.localStorage ?? null : null; } catch { return null; }
}

const int = (v: unknown, max = Number.MAX_SAFE_INTEGER): number | undefined =>
  typeof v === 'number' && isFinite(v) && v >= 0 ? Math.min(max, Math.floor(v)) : undefined;

/** One record from untrusted storage, or null when it is not a run. */
function clean(v: unknown): FinishedRun | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const wave = int(o.wave);
  if (wave === undefined || wave <= 0) return null;
  const end: RunEnd = o.end === 'quit' || o.end === 'abandoned' ? o.end : 'lost';
  const r: FinishedRun = { wave, world: int(o.world, 5) ?? 0, playTime: int(o.playTime) ?? 0, endedAt: int(o.endedAt) ?? 0, end };
  const tech = int(o.tech, 5); if (tech !== undefined) r.tech = tech;
  const kills = int(o.kills); if (kills !== undefined) r.kills = kills;
  const shards = int(o.shards); if (shards !== undefined) r.shards = shards;
  return r;
}

/** All finished runs on this device, oldest first. Never throws; [] when there are none or storage is unreadable. */
export function readRuns(): FinishedRun[] {
  try {
    const raw = storage()?.getItem(RUNS_KEY);
    if (!raw) return [];
    const a = JSON.parse(raw) as unknown;
    if (!Array.isArray(a)) return [];
    return a.map(clean).filter((r): r is FinishedRun => r !== null);
  } catch {
    return [];
  }
}

/** Appends a finished run (endedAt defaults to now). False when storage refused or the run is not valid. */
export function appendRun(run: Omit<FinishedRun, 'endedAt'> & { endedAt?: number }): boolean {
  const r = clean({ ...run, endedAt: run.endedAt ?? Date.now() });
  if (!r) return false;
  try {
    const s = storage();
    if (!s) return false;
    const all = readRuns();
    all.push(r);
    s.setItem(RUNS_KEY, JSON.stringify(all.slice(-MAX_RUNS)));
    return true;
  } catch {
    return false;
  }
}
