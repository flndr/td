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
//
// The board is for the machine game. The player's entry follows the device's best MACHINE run and carries its
// figures (machines built, highest machine level, main lanes); entries without `game: 'machine'` (stored before,
// or made on a device that has only classic runs) are classic entries, and the pages mark them so.
// Storage read here (never written): the game's progress ('age-of-defense.save.v1': best/bestAge for the classic
// game, bestM/bestAgeM for the machine game, runs) and the finished runs (runs.ts, 'age-of-defense.runs.v1').
import { MASTERY_IDS, MAX_LANES, isMachineRun, readRuns, type FinishedRun, type RunLane } from './runs';
import { readProgress } from './game-save';
import { CLOCK_MASTERY } from '../../data/ages';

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
  /** Which game the entry's run is from; absent = classic (entries made before the machine game). */
  game?: 'machine' | 'classic';
  /** Machine game: machines built in that run, its highest machine level, its main lanes (most used first). */
  machines?: number;
  topLevel?: number;
  lanes?: RunLane[];
}

/** True for an entry of the machine game. */
export const isMachineEntry = (e: LeaderEntry): boolean => e.game === 'machine';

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

/** Best first: machine-game entries before classic ones, then highest wave, furthest age, earliest. */
export function rank(a: LeaderEntry, b: LeaderEntry): number {
  return Number(isMachineEntry(b)) - Number(isMachineEntry(a)) || b.wave - a.wave || b.age - a.age || a.date - b.date;
}

function lanesOf(v: unknown): RunLane[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: RunLane[] = [];
  for (const x of v) {
    if ((MASTERY_IDS as readonly unknown[]).includes(x) && !out.includes(x as RunLane)) out.push(x as RunLane);
    if (out.length >= MAX_LANES) break;
  }
  return out;
}

/** The entry's game and machine figures from untrusted input, added to `e`. */
function withGame(e: LeaderEntry, o: Record<string, unknown>): LeaderEntry {
  if (o.game !== 'machine') { if (o.game === 'classic') e.game = 'classic'; return e; }
  e.game = 'machine';
  if (typeof o.machines === 'number' && o.machines >= 0) e.machines = int(o.machines);
  if (typeof o.topLevel === 'number' && o.topLevel >= 0) e.topLevel = int(o.topLevel);
  const l = lanesOf(o.lanes);
  if (l) e.lanes = l;
  return e;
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
      out.push(withGame({ id, name, wave, age: Math.min(5, int(o.age)), date: int(o.date) }, o));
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
    const e: LeaderEntry = withGame(
      { id: entry.id, name, wave: Math.floor(entry.wave), age: Math.min(5, Math.max(0, Math.floor(entry.age))), date: entry.date || Date.now() },
      entry as unknown as Record<string, unknown>,
    );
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

const SAVE_KEY = 'age-of-defense.save.v1';

/** The machine game's best wave and furthest age as the game keeps them (save fields bestM, bestAgeM; src/save.ts). */
export function readMachineProgress(): { best: number; bestAge: number } {
  try {
    const raw = storage()?.getItem(SAVE_KEY);
    const o = raw ? (JSON.parse(raw) as unknown) : null;
    if (!o || typeof o !== 'object') return { best: 0, bestAge: 0 };
    const r = o as Record<string, unknown>;
    return { best: int(r.bestM), bestAge: Math.min(5, int(r.bestAgeM)) };
  } catch {
    return { best: 0, bestAge: 0 };
  }
}

/** One game's record on this device. */
export interface GameRecord {
  /** Best wave (the game's own best and the best listed run, whichever is higher; 0: never played). */
  best: number;
  /** Furthest world age, 0..5. */
  bestAge: number;
  /** Finished runs of this game, newest first. */
  runs: FinishedRun[];
  /** The listed run that reached the best wave (furthest age, then earliest), or null. */
  bestRun: FinishedRun | null;
}

/** This device's own record, as the game keeps it: the machine game and the classic game apart. */
export interface DeviceRecord {
  machine: GameRecord;
  classic: GameRecord;
  /** Finished runs counted by the game (both games). */
  runsPlayed: number;
  /** All finished runs, newest first. */
  runs: FinishedRun[];
}

function gameRecord(best: number, bestAge: number, runs: FinishedRun[]): GameRecord {
  const top = bestRuns(runs)[0] ?? null;
  return {
    best: Math.max(best, top?.wave ?? 0),
    bestAge: Math.max(bestAge, runs.reduce((m, r) => Math.max(m, r.world), 0)),
    runs,
    bestRun: top,
  };
}

/** The machine game's world starts in its clock's first age: a played record never shows an age before it. */
function machineFloor(r: GameRecord): GameRecord {
  if (r.best > 0) r.bestAge = Math.max(r.bestAge, CLOCK_MASTERY.firstAge);
  return r;
}

export function deviceRecord(): DeviceRecord {
  const p = readProgress();
  const m = readMachineProgress();
  const runs = readRuns().slice().reverse();
  const mr = runs.filter(isMachineRun), cr = runs.filter((r) => !isMachineRun(r));
  return {
    machine: machineFloor(gameRecord(m.best, m.bestAge, mr)),
    classic: gameRecord(p.best, p.bestAge, cr),
    runsPlayed: Math.max(p.runs, runs.length),
    runs,
  };
}

/** The entry this device's player has on the board: the best machine run with its figures (figures only when a
 *  listed run reached that wave), or, on a device that has only played the classic game, the classic best. Null
 *  before any run. */
export function entryFor(rec: DeviceRecord, id: string, name: string, date = Date.now()): LeaderEntry | null {
  const m = rec.machine;
  if (m.best > 0) {
    const e: LeaderEntry = { id, name, wave: m.best, age: m.bestAge, date, game: 'machine' };
    const r = m.bestRun && m.bestRun.wave === m.best ? m.bestRun : null;
    if (r) {
      if (r.machines !== undefined) e.machines = r.machines;
      if (r.topLevel !== undefined) e.topLevel = r.topLevel;
      if (r.lanes?.length) e.lanes = r.lanes.slice();
    }
    return e;
  }
  const c = rec.classic;
  return c.best > 0 ? { id, name, wave: c.best, age: c.bestAge, date, game: 'classic' } : null;
}

/** Finished runs, best first (wave, then age, then earlier). */
export function bestRuns(runs: FinishedRun[]): FinishedRun[] {
  return runs.slice().sort((a, b) => b.wave - a.wave || b.world - a.world || a.endedAt - b.endedAt);
}
