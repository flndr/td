// The game's state around the fight: which screen, the run, the selection, placing, messages, settings, saves.
// Signals for what the screens draw; the fight itself is a plain object read every frame. Storage only inside
// try/catch (the viewer may forbid it).
import { signal } from '@preact/signals';
import * as SIM from '../sim';
import * as FIGHT from '../sim/fight';
import type { FightApi, FightEvent, Result, TargetMode, TowerView } from '../sim';
import { createFight } from '../sim';
import type { NodeId, WeaponId } from '../contract';
import { WEAPONS } from '../data';

/* ---------------------------------------------------------------- settings */

export interface Settings { graphics: 'high' | 'low'; liveScreens: boolean }
const SETTINGS_KEY = 'td-rpggame-settings-v1';
const RUN_KEY = 'td-rpggame-run-v1';

function loadSettings(): Settings {
  const d: Settings = { graphics: 'high', liveScreens: false };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const s = JSON.parse(raw) as Partial<Settings>;
      if (s.graphics === 'low' || s.graphics === 'high') d.graphics = s.graphics;
      if (typeof s.liveScreens === 'boolean') d.liveScreens = s.liveScreens;
    }
  } catch { /* defaults */ }
  return d;
}
export const settings = signal<Settings>(loadSettings());
export function setSettings(p: Partial<Settings>): void {
  settings.value = { ...settings.value, ...p };
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings.value)); } catch { /* this visit only */ }
}

/* ---------------------------------------------------------------- screens and selection */

export type Screen = 'title' | 'board';
export const screen = signal<Screen>('title');
/** Bumped ~10 times a second while a run is on screen, and after every command: everything that reads the
 *  fight re-renders from it. */
export const rev = signal(0);
export function bump(): void { rev.value++; }

export const selected = signal<number | null>(null);
export type Mode = { kind: 'none' } | { kind: 'place'; weapon: WeaponId } | { kind: 'move'; tower: number };
export const mode = signal<Mode>({ kind: 'none' });
/** The tile the ghost stands on (placing or moving). */
export const ghostTile = signal<{ c: number; r: number } | null>(null);
/** The tower screens, full screen, for one tower. */
export const screensOpen = signal<{ tower: number; start: 'tower' | 'trees' } | null>(null);
export const userPaused = signal(false);
export const settingsOpen = signal(false);
/** A quick-buy sheet open for a node of the selected tower. */
export const quick = signal<{ tower: number; node: NodeId } | null>(null);

/* ---------------------------------------------------------------- messages */

export interface Toast { id: number; text: string; kind: 'info' | 'level' | 'bad' | 'gold' | 'wave'; tower?: number; until: number }
export const toasts = signal<Toast[]>([]);
let toastId = 0;
export function say(text: string, kind: Toast['kind'] = 'info', tower?: number, seconds = 2.6): void {
  const now = performance.now();
  const list = toasts.value.filter((t) => t.until > now && !(tower !== undefined && t.tower === tower && t.kind === kind));
  list.push({ id: ++toastId, text, kind, tower, until: now + seconds * 1000 });
  toasts.value = list.slice(-2);
}
export function pruneToasts(): void {
  const now = performance.now();
  if (toasts.value.some((t) => t.until <= now)) toasts.value = toasts.value.filter((t) => t.until > now);
}
/** A big announcement over the board (champion, boss, wave clear of a big wave). */
export const banner = signal<{ text: string; sub: string; kind: 'champion' | 'boss' | 'info'; until: number } | null>(null);
/** Gate hit: performance.now() of the last leak, for a flash. */
export const gateHit = signal(0);

/* ---------------------------------------------------------------- the run */

export interface TowerResult { id: number; weapon: WeaponId; level: number; build: string; dealt: number; kills: number }
export interface RunResult { wave: number; time: number; kills: number; leaked: number; gold: number; towers: TowerResult[] }

export interface Run {
  fight: FightApi;
  seed: number;
  /** Real seconds played while not paused. */
  played: number;
  /** Last node each tower bought (for "repeat last"). */
  lastBought: Map<number, NodeId>;
  /** The fight's events of this frame, handed on to the renderer by the tapped drainEvents. */
  batch: readonly FightEvent[];
  drain: () => readonly FightEvent[];
  /** Waves reached when the result was made. */
  result: RunResult | null;
}
export let run: Run | null = null;
export const result = signal<RunResult | null>(null);

const EMPTY: readonly FightEvent[] = [];

function adopt(fight: FightApi, seed: number, played: number): Run {
  // One reader of events: the game drains them after each frame, then hands the same batch to the renderer
  // (which calls fight.drainEvents() itself inside draw()).
  const drain = fight.drainEvents.bind(fight);
  const r: Run = { fight, seed, played, lastBought: new Map(), batch: EMPTY, drain, result: null };
  (fight as { drainEvents: () => readonly FightEvent[] }).drainEvents = () => { const b = r.batch; r.batch = EMPTY; return b; };
  return r;
}

const qa = (() => { try { return new URLSearchParams(location.search).has('qa'); } catch { return false; } })();

export function newRun(): void {
  const seed = (Math.random() * 0x7fffffff) | 0;
  const fight = qa ? SIM.createTestFight({ seed }) : createFight({ seed });
  startWith(adopt(fight, seed, 0));
}

function startWith(r: Run): void {
  run = r;
  selected.value = null; mode.value = { kind: 'none' }; ghostTile.value = null; screensOpen.value = null;
  quick.value = null; userPaused.value = false; result.value = null; banner.value = null; toasts.value = [];
  screen.value = 'board';
  bump();
}

export function toTitle(): void {
  if (run && !run.fight.over) saveRun();
  run = null;
  result.value = null; screensOpen.value = null; userPaused.value = false;
  screen.value = 'title';
  hasSave.value = savedRunExists();
}

/* ---------------------------------------------------------------- what the fight may offer later */

type AnyFight = Record<string, unknown>;
/** The move command, when the fight has one. */
export function moveCommand(f: FightApi): ((tower: number, c: number, r: number) => Result) | null {
  const m = (f as unknown as AnyFight).move;
  return typeof m === 'function' ? (m as (t: number, c: number, r: number) => Result).bind(f) : null;
}
/** The fight's quote for a move to (c, r), when it has one. */
export interface MoveQuote { ok: boolean; cost: number; afford: boolean; reason: string }
export function moveQuote(f: FightApi, tower: number, c: number, r: number): MoveQuote | null {
  const q = (f as unknown as AnyFight).moveQuote;
  if (typeof q !== 'function') return null;
  try { return (q as (t: number, c: number, r: number) => MoveQuote).call(f, tower, c, r); } catch { return null; }
}
/** The targeting modes a tower may use (the fight's list when it has one). */
export function targetModes(f: FightApi, tower: number): readonly TargetMode[] {
  const m = (f as unknown as AnyFight).modes;
  if (typeof m === 'function') { try { return (m as (t: number) => readonly TargetMode[]).call(f, tower); } catch { /* default */ } }
  return ['first', 'last', 'strong', 'near'];
}

/** The fight's save, when it has one: a JSON string (or a JSON-able object). */
function fightSave(f: FightApi): string | null {
  const o = f as unknown as AnyFight;
  for (const k of ['save', 'toJSON', 'snapshot']) {
    const fn = o[k];
    if (typeof fn === 'function') {
      try {
        const v = (fn as () => unknown).call(f);
        if (typeof v === 'string') return v;
        if (v && typeof v === 'object') return JSON.stringify(v);
      } catch (e) { console.warn('save failed', e); return null; }
    }
  }
  return null;
}
/** A fight from a save, when the fight's module can load one. */
const LOADERS = ['loadFight', 'restoreFight', 'fightFromJSON', 'fromSave'];
function loader(): ((s: unknown) => unknown) | null {
  for (const S of [SIM, FIGHT] as unknown as AnyFight[]) for (const k of LOADERS) if (typeof S[k] === 'function') return S[k] as (s: unknown) => unknown;
  return null;
}
function fightLoad(json: string): FightApi | null {
  const fn = loader();
  if (!fn) return null;
  for (const arg of [safeParse(json), json]) {
    try { const f = fn(arg); if (f && typeof f === 'object' && 'frame' in (f as object)) return f as FightApi; } catch { /* try the other form */ }
  }
  return null;
}
function safeParse(s: string): unknown { try { return JSON.parse(s); } catch { return null; } }

/** Whether this build of the fight can save and load at all. */
let saveSupport: boolean | null = null;
export function canSave(): boolean {
  if (saveSupport === null) {
    const probe = createFight({ seed: 1 }) as unknown as AnyFight;
    saveSupport = loader() !== null && ['save', 'toJSON', 'snapshot'].some((k) => typeof probe[k] === 'function');
  }
  return saveSupport;
}

interface Saved { v: 1; fight: string; seed: number; played: number; wave: number; gold: number; towers: number; at: number }

export function saveRun(): void {
  const r = run;
  if (!r || r.fight.over || !r.fight.started) return;
  const json = fightSave(r.fight);
  if (!json) return;
  const s: Saved = { v: 1, fight: json, seed: r.seed, played: r.played, wave: r.fight.wave, gold: Math.floor(r.fight.gold), towers: r.fight.towers.length, at: Date.now() };
  try { localStorage.setItem(RUN_KEY, JSON.stringify(s)); hasSave.value = true; } catch { /* no storage */ }
}
export function clearSave(): void {
  try { localStorage.removeItem(RUN_KEY); } catch { /* nothing */ }
  hasSave.value = false;
}
function readSave(): Saved | null {
  try {
    const raw = localStorage.getItem(RUN_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Saved;
    return s && s.v === 1 && typeof s.fight === 'string' ? s : null;
  } catch { return null; }
}
function savedRunExists(): boolean { return readSave() !== null && canSave(); }
export const hasSave = signal(savedRunExists());
export function savedSummary(): string {
  const s = readSave();
  if (!s) return '';
  // the fight's save holds the board as it was when the oldest wave on it was sent: that is where Continue starts
  const inner = safeParse(s.fight) as { wave?: number; towers?: unknown[] } | null;
  const wave = (typeof inner?.wave === 'number' ? inner.wave : s.wave) + 1;
  const towers = Array.isArray(inner?.towers) ? inner.towers.length : s.towers;
  return `Wave ${wave} · ${towers} ${towers === 1 ? 'tower' : 'towers'}`;
}

export function continueRun(): boolean {
  const s = readSave();
  if (!s) return false;
  const f = fightLoad(s.fight);
  if (!f) { say('This save no longer fits the game.', 'bad'); clearSave(); return false; }
  f.setPaused(false);
  startWith(adopt(f, s.seed, s.played));
  say(`Welcome back. Wave ${f.wave + 1} comes next.`, 'info');
  return true;
}

/* ---------------------------------------------------------------- the result */

export function towerBuildText(t: TowerView): string {
  const s = t.sheet;
  const parts = [s.spec ? s.spec.keystoneName : 'Not specialized'];
  if (t.build.secondary) parts.push(`+ ${WEAPONS[t.build.secondary].name}${s.pair ? ` (${s.pair.name})` : ''}`);
  if (s.synergy) parts.push(s.synergy.name);
  return parts.join(' · ');
}

export function makeResult(f: FightApi, played: number): RunResult {
  return {
    wave: f.wave, time: played, kills: f.stats.kills, leaked: f.stats.leaked, gold: f.stats.goldEarned,
    towers: f.towers.map((t) => ({ id: t.id, weapon: t.weapon, level: t.level, build: towerBuildText(t), dealt: t.dealt, kills: t.kills }))
      .sort((a, b) => b.dealt - a.dealt),
  };
}

/** Shows a command's refusal in plain words. Returns whether it succeeded. */
export function done(r: Result): boolean {
  bump();
  if (!r.ok) { say(r.reason, 'bad'); return false; }
  return true;
}
