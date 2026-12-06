// The leaderboard behind a small interface, so a shared online board can replace the local one later
// without touching the pages: implement LeaderboardStore and return it from leaderboardStore().
//
// One entry per PLAYER, keyed by a player id. Locally the player is this device (browser): it has one id
// (DEVICE_KEY), one name (NAME_KEY) and one entry, which follows the device's best run. Changing the name
// renames that entry; it never adds a second one. Other rows the pages show are this device's finished runs
// (runs.ts), each with its own wave and date; they never take the best run.
//
// Storage: BOARD_KEY ('age-of-defense.board.v1') holds a JSON array of LeaderEntry, as before (the first
// version stored the same fields without `id`, one entry per typed name). Those old entries are migrated once
// on read: the one whose name is the device's current name becomes the device's entry, the others (which had
// all taken the device's best) are dropped. The array stays readable by the first version's code.
import { readRuns, type FinishedRun } from './runs';
import { readProgress } from './game-save';

export interface LeaderEntry {
  /** The player: locally this device's id. */
  id: string;
  name: string;
  /** Best wave reached. */
  wave: number;
  /** Furthest world age, 0 Stone .. 5 Future. */
  age: number;
  /** Date.now() when the entry was last updated. */
  date: number;
}

export interface LeaderboardStore {
  /** 'local': kept in this browser only. 'online': shared with everyone. */
  readonly kind: 'local' | 'online';
  /** All entries, best first (highest wave, then furthest age, then earliest). */
  list(): Promise<LeaderEntry[]>;
  /** Creates or replaces the entry of `entry.id` (a new name renames it). Returns the entry as stored. */
  submit(entry: LeaderEntry): Promise<LeaderEntry>;
  /** Removes the entry of this player id (nothing if there is none). */
  remove(id: string): Promise<void>;
  /** Removes every entry this store may remove (locally: the whole board of this browser). */
  clear(): Promise<void>;
}

export const BOARD_KEY = 'age-of-defense.board.v1';
export const NAME_KEY = 'age-of-defense.player.v1';
export const DEVICE_KEY = 'age-of-defense.device.v1';
/** Longest name, in characters as a person counts them (an emoji family is one). */
export const MAX_NAME = 20;

function storage(): Storage | null {
  try { return typeof window !== 'undefined' ? window.localStorage ?? null : null; } catch { return null; }
}

/** Characters as a person counts them (grapheme clusters where the browser can tell, else code points). */
function graphemes(s: string): string[] {
  try {
    const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => { segment(s: string): Iterable<{ segment: string }> } }).Segmenter;
    if (Seg) return Array.from(new Seg(undefined, { granularity: 'grapheme' }).segment(s), (x) => x.segment);
  } catch { /* fall through */ }
  return Array.from(s);
}

/** Trimmed, single-spaced, no control characters, at most MAX_NAME characters. */
export function cleanName(s: string): string {
  return graphemes(s.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim()).slice(0, MAX_NAME).join('').trim();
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

/** This browser's player id, made once. '' when storage is unavailable. */
export function deviceId(): string {
  try {
    const s = storage();
    if (!s) return '';
    let id = s.getItem(DEVICE_KEY) ?? '';
    if (!/^[a-z0-9]{8,40}$/.test(id)) {
      const b = new Uint8Array(12);
      try { crypto.getRandomValues(b); } catch { for (let i = 0; i < b.length; i++) b[i] = Math.floor(Math.random() * 256); }
      id = 'd' + Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
      s.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return '';
  }
}

export function rank(a: LeaderEntry, b: LeaderEntry): number {
  return b.wave - a.wave || b.age - a.age || a.date - b.date;
}

const int = (v: unknown): number => (typeof v === 'number' && isFinite(v) && v >= 0 ? Math.floor(v) : 0);

function write(all: LeaderEntry[]): void {
  const s = storage();
  if (!s) throw new Error('This browser does not let the page store anything.');
  try {
    if (all.length) s.setItem(BOARD_KEY, JSON.stringify(all.sort(rank).slice(0, 200)));
    else s.removeItem(BOARD_KEY);
  } catch {
    throw new Error('This browser refused to store the board.');
  }
}

/** The stored board, with the first version's entries (no id) migrated once. */
function readBoard(): LeaderEntry[] {
  try {
    const raw = storage()?.getItem(BOARD_KEY);
    const a = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(a)) return [];
    const out: LeaderEntry[] = [];
    let migrated = false;
    const me = readName().toLocaleLowerCase();
    for (const v of a) {
      if (!v || typeof v !== 'object') continue;
      const o = v as Record<string, unknown>;
      const name = cleanName(typeof o.name === 'string' ? o.name : '');
      const wave = int(o.wave);
      if (!name || wave <= 0) continue;
      let id = typeof o.id === 'string' ? o.id : '';
      if (!id) {
        migrated = true;
        // first version: one entry per typed name, all with the device's best; keep only the current name's
        if (!me || name.toLocaleLowerCase() !== me || out.some((x) => x.id === deviceId())) continue;
        id = deviceId();
        if (!id) continue;
      }
      if (out.some((x) => x.id === id)) { migrated = true; continue; }
      out.push({ id, name, wave, age: Math.min(5, int(o.age)), date: int(o.date) });
    }
    if (migrated) { try { write(out); } catch { /* read-only browser: show what we have */ } }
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
    if (!entry.id) throw new Error('This browser does not let the page store anything.');
    if (!(entry.wave > 0)) throw new Error('Play a run first.');
    const e: LeaderEntry = { id: entry.id, name, wave: Math.floor(entry.wave), age: Math.min(5, Math.max(0, Math.floor(entry.age))), date: entry.date || Date.now() };
    const all = readBoard().filter((x) => x.id !== e.id);
    all.push(e);
    write(all);
    return e;
  }

  async remove(id: string): Promise<void> {
    write(readBoard().filter((x) => x.id !== id));
  }

  async clear(): Promise<void> {
    write([]);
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
  /** Finished runs, newest first. */
  runs: FinishedRun[];
}

export function deviceRecord(): DeviceRecord {
  const p = readProgress();
  const runs = readRuns().slice().reverse();
  const bestRun = runs.reduce((m, r) => Math.max(m, r.wave), 0);
  const bestAgeRun = runs.reduce((m, r) => Math.max(m, r.world), 0);
  return { best: Math.max(p.best, bestRun), bestAge: Math.max(p.bestAge, bestAgeRun), runsPlayed: Math.max(p.runs, runs.length), runs };
}

/** Finished runs, best first (wave, then age, then earlier). */
export function bestRuns(runs: FinishedRun[]): FinishedRun[] {
  return runs.slice().sort((a, b) => b.wave - a.wave || b.world - a.world || a.endedAt - b.endedAt);
}
