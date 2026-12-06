// Persistence in localStorage. Every access is wrapped: in sandboxed viewers storage can be
// missing or throw on access, and the game must keep working (in memory) without it.
import type { MetaId, MetaLevels, Quality, TowerId } from './types';
import { META } from './config';

export type Speed = 1 | 2 | 3;
/** Ability path of a pick: A (top card), B, C. */
export type PlanSlot = 'A' | 'B' | 'C';
/** Per family, one entry per pick number (0-based); null = nothing remembered for that pick. */
export type Plans = Partial<Record<TowerId, (PlanSlot | null)[]>>;

export interface SaveData {
  best: number;     // best wave reached
  shards: number;   // currency for permanent upgrades
  meta: MetaLevels; // permanent upgrade levels
  sound: boolean;
  quality: Quality;
  speed: Speed;
  runs: number;
  /** Remembered path per family and pick number (FINAL.md 4.1.2, BUILD.md ruling 11). */
  plans: Plans;
  /** Path taken last time per family and pick number (the "LAST" tag on the pick sheet). */
  lastPicks: Plans;
  /** Furthest world age reached in any run (0 stone .. 5 future). */
  bestAge: number;
  /** Setting "Open perks automatically" (level-up perks open between waves); off: they wait under the badge. */
  autoPerks: boolean;
  /** The first level-up perk opened by itself once, with a line about the badge. */
  perkIntro: boolean;
  /** The hint "you can move or swap towers" was shown once (a new family unlocked on a crowded board). */
  moveHint: boolean;
  /** The age-limit line ("Advance, or keep upgrading at a surcharge") was seen and acted on. */
  overtimeHint: boolean;
  // ---- machine mode (the mastery rework; src/ui/machines) ----
  /** Builds the player saved: a name and the nodes in buying order (mastery node ids). Newest first. */
  builds: SavedBuild[];
  /** The build every new machine follows: a preset id ('preset:signal-gun'), a saved build ('saved:<id>'),
   *  'none' (machines are placed empty), or '' = not chosen yet (the shell then uses its first-run default). */
  defaultBuild: string;
  /** The tree and the character page pause the game while they are open (default true: a phone screen holds
   *  either the fight or the tree). */
  treePause: boolean;
  /** Best wave and furthest age of the machine game (kept apart from the tower game's records). */
  bestM: number;
  bestAgeM: number;
}

/** A build saved by the player. `nodes` are mastery node ids as strings; they are checked against the tree
 *  when used (src/ui/machines/logic.ts), never trusted. */
export interface SavedBuild { id: string; name: string; nodes: string[] }
export const MAX_SAVED_BUILDS = 12;
export const MAX_BUILD_NAME = 18;

const KEY = 'age-of-defense.save.v1';
/** The key progress was stored under before the rename; moved to KEY on the first load (see migrate). */
const OLD_KEY = 'neon-swarm.save.v1';

/** Moves a save from the old key to the new one: the new key wins if both exist; the old one is removed only
 *  after the new one is written, so shards and best wave are never lost. Never throws. */
function migrate(s: Storage): void {
  try {
    if (s.getItem(KEY) !== null) return;
    const old = s.getItem(OLD_KEY);
    if (old === null) return;
    s.setItem(KEY, old);
    if (s.getItem(KEY) === old) s.removeItem(OLD_KEY);
  } catch { /* storage blocked or full: keep reading whatever is there */ }
}
const META_IDS: MetaId[] = ['dmg', 'gold', 'start', 'xp', 'lives', 'crit', 'heirloom'];
const FAMILY_IDS: TowerId[] = ['shooter', 'bombard', 'snare', 'treasury', 'marksman', 'rally', 'plague', 'storm'];
const MAX_PICKS = 5;

export function defaults(): SaveData {
  return {
    best: 0, shards: 0, meta: {}, sound: true, quality: 'high', speed: 1, runs: 0, plans: {}, lastPicks: {}, bestAge: 0, autoPerks: false, perkIntro: false, moveHint: false, overtimeHint: false,
    builds: [], defaultBuild: '', treePause: true, bestM: 0, bestAgeM: 0,
  };
}

// Saved builds from untrusted storage: a short name and a list of node-id-shaped strings, nothing else.
function readBuilds(v: unknown): SavedBuild[] {
  if (!Array.isArray(v)) return [];
  const out: SavedBuild[] = [];
  for (const x of v) {
    if (!x || typeof x !== 'object') continue;
    const o = x as Record<string, unknown>;
    if (typeof o.id !== 'string' || typeof o.name !== 'string' || !Array.isArray(o.nodes)) continue;
    const nodes = o.nodes.filter((n): n is string => typeof n === 'string' && /^(spine|tier|syn):[a-z0-9.+:_]{1,60}$/i.test(n)).slice(0, 200);
    const name = o.name.replace(/[\u0000-\u001f]/g, '').trim().slice(0, MAX_BUILD_NAME);
    if (!name || !nodes.length || out.some((b) => b.id === o.id)) continue;
    out.push({ id: o.id.slice(0, 40), name, nodes });
    if (out.length >= MAX_SAVED_BUILDS) break;
  }
  return out;
}

// Plans from untrusted storage: only known families, at most five picks, only A/B/C or null.
function readPlans(v: unknown): Plans {
  const out: Plans = {};
  if (!v || typeof v !== 'object') return out;
  const o = v as Record<string, unknown>;
  for (const f of FAMILY_IDS) {
    const a = o[f];
    if (!Array.isArray(a)) continue;
    const slots = a.slice(0, MAX_PICKS).map((x): PlanSlot | null => (x === 'A' || x === 'B' || x === 'C' ? x : null));
    while (slots.length && slots[slots.length - 1] === null) slots.pop();
    if (slots.length) out[f] = slots;
  }
  return out;
}

function storage(): Storage | null {
  try {
    const s = typeof window !== 'undefined' ? window.localStorage : null;
    return s ?? null;
  } catch {
    return null;
  }
}

const num = (v: unknown, d: number): number =>
  typeof v === 'number' && isFinite(v) && v >= 0 ? Math.floor(v) : d;

export function load(): SaveData {
  const d = defaults();
  try {
    const st = storage();
    if (st) migrate(st);
    const raw = st?.getItem(KEY) ?? st?.getItem(OLD_KEY) ?? null; // the old key still counts if the move failed
    if (!raw) return d;
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (!o || typeof o !== 'object') return d;
    const meta: MetaLevels = {};
    const m = (o.meta ?? {}) as Record<string, unknown>;
    for (const id of META_IDS) {
      // clamped to the upgrade's maximum: a tampered or older save never shows or applies "999/30"
      const max = META.find((d) => d.id === id)?.max ?? 0;
      const lv = Math.min(max, num(m[id], 0));
      if (lv > 0) meta[id] = lv;
    }
    const sp = o.speed;
    return {
      best: num(o.best, 0),
      shards: num(o.shards, 0),
      meta,
      sound: o.sound !== false,
      quality: o.quality === 'low' ? 'low' : 'high',
      speed: sp === 2 || sp === 3 ? sp : 1,
      runs: num(o.runs, 0),
      plans: readPlans(o.plans),
      lastPicks: readPlans(o.lastPicks),
      bestAge: Math.min(5, num(o.bestAge, 0)),
      autoPerks: o.autoPerks === true,
      // players from before the badge existed have seen perks: no intro for them
      perkIntro: o.perkIntro === true || num(o.runs, 0) > 0,
      moveHint: o.moveHint === true,
      overtimeHint: o.overtimeHint === true,
      builds: readBuilds(o.builds),
      defaultBuild: typeof o.defaultBuild === 'string' && /^(none|preset:[a-z0-9-]{1,40}|saved:[a-z0-9-]{1,40})?$/i.test(o.defaultBuild) ? o.defaultBuild : '',
      treePause: o.treePause !== false,
      bestM: num(o.bestM, 0),
      bestAgeM: Math.min(5, num(o.bestAgeM, 0)),
    };
  } catch {
    return d;
  }
}

export function save(data: SaveData): void {
  try {
    storage()?.setItem(KEY, JSON.stringify(data));
  } catch {
    /* storage full, blocked or missing: keep going in memory */
  }
}

// ---------- run in progress (resume after a reload or a discarded tab) ----------
// Its own key, so a broken or foreign run save can never cost the permanent progress above.
const RUN_KEY = 'age-of-defense.run.v1';
/** The machine game keeps its run under its own key: the two games never restore each other's boards. */
const RUN_KEY_MACHINES = 'age-of-defense.run.m1';
/** Which game a run record belongs to: the tower game (default) or the machine game. */
export type RunSlot = 'towers' | 'machines';
const runKey = (slot?: RunSlot): string => (slot === 'machines' ? RUN_KEY_MACHINES : RUN_KEY);

/** What the shell stores per run: the game's snapshot (GameApi.snapshot, opaque here) plus shell-side figures. */
export interface RunRecord {
  snap: unknown;        // RunSave of the game; validated only by Game.fromSave
  wave: number;         // the wave the snapshot starts (for the title's "Continue run: wave N")
  playTime: number;     // seconds played before that wave
  maxWorld: number;     // furthest world age of the run
  savedAt: number;      // Date.now()
  /** Machine game only: what the shell knows beside the simulation's snapshot (the build each machine follows,
   *  the run's machine figures, the item stash of the stand-in). Opaque here; read by src/ui/machines. */
  m?: unknown;
  /** The snapshot is older than the board was when this record was written: purchases made since that wave
   *  began are not in it (a simulation without a snapshot of the present moment). */
  stale?: boolean;
}

/** The stored run, or null (none, unreadable or not the expected shape). Never throws. */
export function loadRun(slot?: RunSlot): RunRecord | null {
  try {
    const raw = storage()?.getItem(runKey(slot));
    if (!raw) return null;
    const o = JSON.parse(raw) as Partial<RunRecord> | null;
    if (!o || typeof o !== 'object' || !o.snap || typeof o.snap !== 'object') { clearRun(slot); return null; }
    const r: RunRecord = { snap: o.snap, wave: num(o.wave, 0), playTime: num(o.playTime, 0), maxWorld: Math.min(5, num(o.maxWorld, 0)), savedAt: num(o.savedAt, 0) };
    if (o.m && typeof o.m === 'object') r.m = o.m;
    if (o.stale === true) r.stale = true;
    return r;
  } catch {
    clearRun(slot); // unreadable: drop it, never trip over it again
    return null;
  }
}

/** Stores the run; false when storage is full, blocked or missing (the game carries on without). */
export function saveRun(r: RunRecord, slot?: RunSlot): boolean {
  try {
    const s = storage();
    if (!s) return false;
    s.setItem(runKey(slot), JSON.stringify(r));
    return true;
  } catch {
    return false;
  }
}

export function clearRun(slot?: RunSlot): void {
  try { storage()?.removeItem(runKey(slot)); } catch { /* nothing to clear */ }
}
