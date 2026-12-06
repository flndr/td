// Read-only view of what the game keeps in localStorage on this device (keys and shapes from src/save.ts).
// The site never writes these keys. Same origin as the game (./play/), so the same storage.

const SAVE_KEY = 'age-of-defense.save.v1';
/** Where the game kept its progress before; it migrates it on its first load. Read only as a fallback. */
const OLD_SAVE_KEY = 'neon-swarm.save.v1';
const RUN_KEY = 'age-of-defense.run.v1';

export const AGE_NAMES = ['Stone', 'Bronze', 'Medieval', 'Industrial', 'Modern', 'Future'] as const;
export const ageName = (ix: number): string => AGE_NAMES[Math.max(0, Math.min(5, Math.floor(ix)))];

export interface GameProgress {
  /** Best wave reached (0: never played). */
  best: number;
  /** Furthest world age ever reached, 0..5. */
  bestAge: number;
  /** Finished runs counted by the game. */
  runs: number;
  shards: number;
}

export interface SavedRun {
  /** The wave the saved run continues from. */
  wave: number;
  maxWorld: number;
  savedAt: number;
}

function get(key: string): unknown {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage?.getItem(key) : null;
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

const n = (v: unknown): number => (typeof v === 'number' && isFinite(v) && v >= 0 ? Math.floor(v) : 0);

export function readProgress(): GameProgress {
  const o = get(SAVE_KEY) ?? get(OLD_SAVE_KEY);
  if (!o || typeof o !== 'object') return { best: 0, bestAge: 0, runs: 0, shards: 0 };
  const r = o as Record<string, unknown>;
  return { best: n(r.best), bestAge: Math.min(5, n(r.bestAge)), runs: n(r.runs), shards: n(r.shards) };
}

/** The run in progress the game would offer to continue, or null. */
export function readSavedRun(): SavedRun | null {
  const o = get(RUN_KEY);
  if (!o || typeof o !== 'object') return null;
  const r = o as Record<string, unknown>;
  if (!r.snap || typeof r.snap !== 'object') return null; // the game discards such a save too
  return { wave: n(r.wave), maxWorld: Math.min(5, n(r.maxWorld)), savedAt: n(r.savedAt) };
}
