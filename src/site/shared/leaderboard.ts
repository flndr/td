// The leaderboard behind a small interface, so a shared online board can replace the local one later
// without touching the pages: implement LeaderboardStore (list, submit) and return it from leaderboardStore().
//
// Local store: entries in localStorage under BOARD_KEY ('age-of-defense.board.v1'), a JSON array of
// LeaderEntry, one entry per name (the best wave that name submitted). The player's name on this device is
// kept under NAME_KEY ('age-of-defense.player.v1').
import { readRuns, type FinishedRun } from './runs';
import { readProgress } from './game-save';

export interface LeaderEntry {
  name: string;
  /** Best wave reached. */
  wave: number;
  /** Furthest world age, 0 Stone .. 5 Future. */
  age: number;
  /** Date.now() when it was put on the board. */
  date: number;
}

export interface LeaderboardStore {
  /** 'local': kept on this device only. 'online': shared with everyone. */
  readonly kind: 'local' | 'online';
  /** All entries, best first (highest wave, then furthest age, then earliest). */
  list(): Promise<LeaderEntry[]>;
  /** Puts an entry on the board; a name keeps only its best entry. Returns the entry as stored. */
  submit(entry: LeaderEntry): Promise<LeaderEntry>;
}

export const BOARD_KEY = 'age-of-defense.board.v1';
export const NAME_KEY = 'age-of-defense.player.v1';
export const MAX_NAME = 20;

function storage(): Storage | null {
  try { return typeof window !== 'undefined' ? window.localStorage ?? null : null; } catch { return null; }
}

/** Trimmed, single-spaced, no control characters, at most MAX_NAME characters. */
export function cleanName(s: string): string {
  return Array.from(s.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim()).slice(0, MAX_NAME).join('');
}

export function readName(): string {
  try { return cleanName(storage()?.getItem(NAME_KEY) ?? ''); } catch { return ''; }
}

export function writeName(name: string): boolean {
  try {
    const s = storage();
    if (!s) return false;
    const n = cleanName(name);
    if (n) s.setItem(NAME_KEY, n); else s.removeItem(NAME_KEY);
    return true;
  } catch {
    return false;
  }
}

export function rank(a: LeaderEntry, b: LeaderEntry): number {
  return b.wave - a.wave || b.age - a.age || a.date - b.date;
}

const int = (v: unknown): number => (typeof v === 'number' && isFinite(v) && v >= 0 ? Math.floor(v) : 0);

function readBoard(): LeaderEntry[] {
  try {
    const raw = storage()?.getItem(BOARD_KEY);
    const a = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(a)) return [];
    const out: LeaderEntry[] = [];
    for (const v of a) {
      if (!v || typeof v !== 'object') continue;
      const o = v as Record<string, unknown>;
      const name = cleanName(typeof o.name === 'string' ? o.name : '');
      const wave = int(o.wave);
      if (!name || wave <= 0) continue;
      out.push({ name, wave, age: Math.min(5, int(o.age)), date: int(o.date) });
    }
    return out.sort(rank);
  } catch {
    return [];
  }
}

export class LocalLeaderboard implements LeaderboardStore {
  readonly kind = 'local' as const;

  async list(): Promise<LeaderEntry[]> {
    return readBoard();
  }

  async submit(entry: LeaderEntry): Promise<LeaderEntry> {
    const name = cleanName(entry.name);
    if (!name) throw new Error('A name is needed.');
    if (!(entry.wave > 0)) throw new Error('Play a run first.');
    const e: LeaderEntry = { name, wave: Math.floor(entry.wave), age: Math.min(5, Math.max(0, Math.floor(entry.age))), date: entry.date || Date.now() };
    const all = readBoard();
    const key = name.toLocaleLowerCase();
    const i = all.findIndex((x) => x.name.toLocaleLowerCase() === key);
    let kept = e;
    if (i >= 0) {
      const old = all[i];
      kept = rank(e, old) <= 0 ? e : { ...old, name };
      all[i] = kept;
    } else {
      all.push(e);
    }
    const s = storage();
    if (!s) throw new Error('This browser does not let the page store anything.');
    try { s.setItem(BOARD_KEY, JSON.stringify(all.sort(rank).slice(0, 200))); } catch { throw new Error('This browser refused to store the board.'); }
    return kept;
  }
}

/** The board the pages use. Swap here for an online store later. */
export function leaderboardStore(): LeaderboardStore {
  return new LocalLeaderboard();
}

/** This device's own record, as the game keeps it: best wave and furthest age, plus finished runs if recorded. */
export interface DeviceRecord {
  best: number;
  bestAge: number;
  runsPlayed: number;
  /** Finished runs, newest first (empty until the game records them). */
  runs: FinishedRun[];
}

export function deviceRecord(): DeviceRecord {
  const p = readProgress();
  const runs = readRuns().slice().reverse();
  const bestRun = runs.reduce((m, r) => Math.max(m, r.wave), 0);
  const bestAgeRun = runs.reduce((m, r) => Math.max(m, r.world), 0);
  return { best: Math.max(p.best, bestRun), bestAge: Math.max(p.bestAge, bestAgeRun), runsPlayed: Math.max(p.runs, runs.length), runs };
}
