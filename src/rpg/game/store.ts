// The game's state around the fight: which screen, the run, the selection, placing, messages, settings, saves.
// Signals for what the screens draw; the fight itself is a plain object read every frame. Storage only inside
// try/catch (the viewer may forbid it).
import { signal } from '@preact/signals';
import * as SIM from '../sim';
import type { EventReader, FightApi, FightSave, Result, TowerView } from '../sim';
import { createFight, loadFight } from '../sim';
import type { NodeId, WeaponId } from '../contract';
import type { TargetMode } from '../sim';
import { WEAPONS, RULES } from '../data';
import { attachSound, ui } from './sound';
import { connectLive } from '../live';

/* ---------------------------------------------------------------- settings */

/** effects: the element effects' quality on the board ('reduced' is cheaper to draw), apart from the fight.
 *  towers: where the tower pictures come from: 'baked' (the default: the pictures made ahead of time) or 'device'
 *  (the trial: the Gunner's pictures made on this device, src/rpg/live/; every other tower stays baked).
 *  The setting "Towers" (Live 3D or Pictures) is kept apart from these: `towers3d` below. */
export interface Settings { graphics: 'high' | 'low'; liveScreens: boolean; effects: 'full' | 'reduced'; towers: 'baked' | 'device' }
const SETTINGS_KEY = 'td-rpggame-settings-v1';
// v2 since the lanes rebuild (concept/docs/TOWER_RPG_LANES.md): a run saved with the old trees is discarded
// (its key is removed on start, never read)
const RUN_KEY = 'td-rpggame-run-v2';
const OLD_RUN_KEYS = ['td-rpggame-run-v1'];
try { for (const k of OLD_RUN_KEYS) localStorage.removeItem(k); } catch { /* no storage */ }

// The fight goes on while the skills are open, by default (the owner, 13 December 2026), also for players who
// never touched the switch: the stored value counts only once the player chose it (`liveChosen`), because every
// earlier save of the settings wrote the old default (false) with them.
const LIVE_CHOSEN = 'liveChosen';
/** The settings from their stored text (null: none stored). Anything missing or unknown keeps its default, so
 *  settings stored before a setting existed load with its default ("Baked" for the tower pictures). */
export function parseSettings(raw: string | null): Settings {
  // VITE_LIVE_DEFAULT=device (a trial build for the owner to try): towers made on the device unless the player chose
  // otherwise. Every other build: baked.
  const d: Settings = { graphics: 'high', liveScreens: true, effects: 'full', towers: import.meta.env.VITE_LIVE_DEFAULT === 'device' ? 'device' : 'baked' };
  try {
    if (raw) {
      const s = JSON.parse(raw) as Partial<Settings>;
      if (s.graphics === 'low' || s.graphics === 'high') d.graphics = s.graphics;
      if (typeof s.liveScreens === 'boolean' && (s as Record<string, unknown>)[LIVE_CHOSEN] === true) d.liveScreens = s.liveScreens;
      if (s.effects === 'full' || s.effects === 'reduced') d.effects = s.effects;
      if (s.towers === 'baked' || s.towers === 'device') d.towers = s.towers;
    }
  } catch { /* defaults */ }
  return d;
}
function loadSettings(): Settings {
  let raw: string | null = null;
  try { raw = localStorage.getItem(SETTINGS_KEY); } catch { /* no storage */ }
  return parseSettings(raw);
}
export const settings = signal<Settings>(loadSettings());
let liveChosen = (() => { try { return (JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Record<string, unknown>)[LIVE_CHOSEN] === true; } catch { return false; } })();
export function setSettings(p: Partial<Settings>): void {
  settings.value = { ...settings.value, ...p };
  if (p.liveScreens !== undefined) liveChosen = true;
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...settings.value, [LIVE_CHOSEN]: liveChosen })); } catch { /* this visit only */ }
}

/* ---------------------------------------------------------------- the setting "Towers" */

// How the board draws its towers: 'pictures' (the baked pictures, as always) or 'live' (every tower drawn from its
// 3D model each frame: src/rpg/live3d/, loaded by ./stage3.ts when a run starts). Stored under a key of its own so
// that the earlier trial "Tower pictures" (Settings.towers) stays as it was beside it. The default is 'pictures';
// a trial build (VITE_LIVE_DEFAULT=3d) starts on 'live' until the player chooses.
export type Towers3d = 'live' | 'pictures';
const TOWERS3D_KEY = 'td-rpggame-towers3d-v1';
/** The setting from its stored text (null: none stored: the build's default). */
export function parseTowers3d(raw: string | null): Towers3d {
  if (raw === 'live' || raw === 'pictures') return raw;
  return import.meta.env.VITE_LIVE_DEFAULT === '3d' ? 'live' : 'pictures';
}
export const towers3d = signal<Towers3d>(parseTowers3d((() => { try { return localStorage.getItem(TOWERS3D_KEY); } catch { return null; } })()));
export function setTowers3d(v: Towers3d): void {
  towers3d.value = v;
  try { localStorage.setItem(TOWERS3D_KEY, v); } catch { /* this visit only */ }
}

/* ---------------------------------------------------------------- screens and selection */

export type Screen = 'title' | 'board';
export const screen = signal<Screen>('title');
/** Bumped ~10 times a second while a run is on screen, and after every command: everything that reads the
 *  fight re-renders from it. */
export const rev = signal(0);
export function bump(): void { rev.value++; }

export const selected = signal<number | null>(null);
/** The tapped enemy (its card in the dock) and whether its details sheet is open. */
export const selectedEnemy = signal<number | null>(null);
export const enemyDetails = signal(false);
/** The campaign's last wave (the owner: 100 designed waves, then endless); the fight's CampaignView says it when
 *  there is a fight. */
export const CAMPAIGN_LAST = 100;
/** "Wave 37 of 100" while the campaign lasts, "Wave 112 · endless" after it. */
export function waveOf(f: FightApi): string {
  const last = f.campaign?.last ?? CAMPAIGN_LAST;
  const w = Math.max(1, f.wave);
  return w <= last && !f.campaign?.endless ? `Wave ${w} of ${last}` : `Wave ${w} · endless`;
}
/** The win card was answered for this run (it shows again only for a new win). */
export const winSeen = signal(false);
/** The wave panel in the dock: the wave it was opened for (it closes once that wave starts), or null. */
export const wavePanel = signal<number | null>(null);
/** The card's Aim row (row 2 turned into the three usual modes), for this tower, or null. */
export const targetPicker = signal<number | null>(null);
export type Mode = { kind: 'none' } | { kind: 'place'; weapon: WeaponId } | { kind: 'move'; tower: number };
export const mode = signal<Mode>({ kind: 'none' });
/** The tile the ghost stands on (placing or moving). */
export const ghostTile = signal<{ c: number; r: number } | null>(null);
/** A tower being dragged from the tray: the weapon, where the finger is, how far above the finger the tower is
 *  shown (a finger hides what is under it; a mouse does not), and the tray's top edge on the screen (`home`: a
 *  finger at or below it is still over the tray, and letting go there puts the tower back). Null when nothing is
 *  dragged. */
export const drag = signal<{ weapon: WeaponId; x: number; y: number; lift: number; home: number } | null>(null);
/** The tower screens, full screen, for one tower. */
export const screensOpen = signal<{ tower: number; start: 'tower' | 'build' | 'element' } | null>(null);
export const userPaused = signal(false);
export const settingsOpen = signal(false);

/* ---------------------------------------------------------------- messages */

export interface Toast { id: number; text: string; kind: 'info' | 'level' | 'bad' | 'gold' | 'wave' | 'weapon'; tower?: number; until: number; hint?: boolean }
export const toasts = signal<Toast[]>([]);
let toastId = 0;
/** One message line: the newest wins, except that a hint is not pushed away by routine news (wave cleared,
 *  gold, info) while it lasts; leaks, refusals and level-ups still take the line. */
export function say(text: string, kind: Toast['kind'] = 'info', tower?: number, seconds = 2.6, hint = false): void {
  const now = performance.now();
  const cur = toasts.value.find((t) => t.until > now);
  if (cur?.hint && !hint && (kind === 'wave' || kind === 'gold' || kind === 'info')) return;
  toasts.value = [{ id: ++toastId, text, kind, tower, until: now + seconds * 1000, hint }];
}
export function pruneToasts(): void {
  const now = performance.now();
  if (toasts.value.some((t) => t.until <= now)) toasts.value = toasts.value.filter((t) => t.until > now);
}
/** A big announcement over the board (champion, boss, wave clear of a big wave). */
export const banner = signal<{ text: string; sub: string; kind: 'champion' | 'boss' | 'info'; until: number } | null>(null);
/** Gate hit: performance.now() of the last leak, for a flash. */
export const gateHit = signal(0);

/* ---------------------------------------------------------------- undo */

/** How long an Undo is offered, in real milliseconds (TOWER_UI_BUILD.md: 5 seconds). */
export const UNDO_MS = 5000;
/** The one Undo on offer: what it takes back (the last placing or the last move), the tower, the words of the
 *  message that carries it ("Placed for 120 gold"), and until when (performance.now()). Null: nothing to undo. The
 *  interface offers it; the fight decides (SIM's take back command). */
export interface UndoSlot { kind: 'place' | 'move'; tower: number; text: string; until: number }
export const undo = signal<UndoSlot | null>(null);
/** Offers Undo for UNDO_MS from now (replaces any earlier offer). */
export function offerUndo(kind: UndoSlot['kind'], tower: number, text: string): void {
  undo.value = { kind, tower, text, until: performance.now() + UNDO_MS };
}
/** The offer while it lasts, else null (an expired offer is cleared). */
export function undoNow(): UndoSlot | null {
  const u = undo.value;
  if (u && u.until <= performance.now()) { undo.value = null; return null; }
  return u;
}
export function clearUndo(): void { if (undo.value) undo.value = null; }

/* ---------------------------------------------------------------- the run */

export interface TowerResult { id: number; weapon: WeaponId; level: number; build: string; dealt: number; kills: number }
export interface RunResult {
  wave: number; time: number; kills: number; leaked: number; gold: number; towers: TowerResult[]; newBest?: boolean; prevBest?: number | null;
  /** What was left unused when the gate fell (the end screen turns these into advice): skill points not spent,
   *  towers old enough for a specialization that never took one, and gold in hand. */
  left?: { points: number; unspecialized: number; gold: number };
}

export interface Run {
  fight: FightApi;
  seed: number;
  /** Real seconds played while not paused. */
  played: number;
  /** Last node each tower bought (for "repeat last"). */
  lastBought: Map<number, NodeId>;
  /** One-line hints already shown in this run. */
  hints: Set<string>;
  /** Last lane (a node with role 'lane') each tower bought: the drawer's gold frame (needs.ts goldLane). Set by
   *  noteBought. */
  lastLane: Map<number, NodeId>;
  /** Per weapon, the aim mode the player chose last in this run: a new tower of that weapon starts on it (else
   *  on DEFAULT_TARGETING). Set by noteAim. */
  lastAim: Map<WeaponId, TargetMode>;
  /** Per weapon, the tower whose build the player copied last: the tower panel offers it again in one tap. */
  copyLead: Map<WeaponId, number>;
  /** The game's reader of the fight's events: the fight's default reader (drainEvents). The renderer takes its own
   *  reader with subscribe(). The default reader cannot be closed, and one that nobody drains holds every event
   *  back until the fight's buffer is full (then the newest, gameOver included, are dropped), so the game drains it. */
  events: EventReader;
  result: RunResult | null;
}
export let run: Run | null = null;
/** Changes with every new or continued run: the board (and its renderer) is made anew for each. */
export const runId = signal(0);
export const result = signal<RunResult | null>(null);

function adopt(fight: FightApi, seed: number, played: number): Run {
  return { fight, seed, played, lastBought: new Map(), lastLane: new Map(), lastAim: new Map(), hints: new Set(), copyLead: new Map(), events: { drain: () => fight.drainEvents(), close: () => {} }, result: null };
}

/** The test fight with its cheats (?qa) exists only in a build made with VITE_QA=1. */
const qa = (() => {
  if (!import.meta.env.VITE_QA) return false;
  try { return new URLSearchParams(location.search).has('qa'); } catch { return false; }
})();

/** The speed a run starts at (decided by playing: 1x makes the first minute dull). */
export const START_SPEED: 1 | 2 | 3 = 2;

export function newRun(): void {
  winSeen.value = false;
  const seed = (Math.random() * 0x7fffffff) | 0;
  const fight = import.meta.env.VITE_QA && qa ? SIM.createTestFight({ seed }) : createFight({ seed });
  fight.setSpeed(START_SPEED);
  startWith(adopt(fight, seed, 0));
}

function startWith(r: Run): void {
  run?.events.close();
  run = r;
  runId.value++;
  attachSound(r.fight);
  selected.value = null; mode.value = { kind: 'none' }; ghostTile.value = null; screensOpen.value = null; undo.value = null; targetPicker.value = null;
  userPaused.value = false; result.value = null; banner.value = null; toasts.value = [];
  screen.value = 'board';
  bump();
}

/* ---------------------------------------------------------------- one rule for pausing */

/** The fight stands still while the player paused it, and while a sheet or the tower screens are open (unless the
 *  setting keeps it running). Every opening and closing calls this, so no state is left behind. */
export function syncPause(): void {
  const r = run;
  if (!r || r.fight.over) return;
  r.fight.setPaused(userPaused.value || choosingHolds());
}
/** True while the screens hold the fight. */
export function choosingHolds(): boolean {
  return screensOpen.value !== null && !settings.value.liveScreens;
}
/** Leaves placing and moving: no ghost survives anything else being opened. */
export function cancelPlacing(): void {
  if (mode.value.kind !== 'none') mode.value = { kind: 'none' };
  ghostTile.value = null;
  if (drag.value) drag.value = null;
  // the chosen weapon's line goes with it
  if (toasts.value.some((t) => t.kind === 'weapon')) toasts.value = toasts.value.filter((t) => t.kind !== 'weapon');
}
/** Selects a tower (or none); placing ends. */
export function selectTower(id: number | null): void {
  cancelPlacing();
  selected.value = id;
  if (id !== null) { selectedEnemy.value = null; enemyDetails.value = false; }
  bump();
}
/** Records a purchase on a tower: run.lastBought always, run.lastLane when the node is a lane. */
export function noteBought(tower: number, node: NodeId): void {
  const r = run;
  if (!r) return;
  r.lastBought.set(tower, node);
  const t = r.fight.tower(tower);
  if (t && WEAPONS[t.weapon].primary.some((n) => n.id === node && n.role === 'lane')) r.lastLane.set(tower, node);
}
/** Records the aim the player chose for a weapon (a new tower of it starts there). */
export function noteAim(weapon: WeaponId, m: TargetMode): void { run?.lastAim.set(weapon, m); }
/** The player spent a point this run (the first-point prompt above the tray goes away for good). */
export function markSpent(): void { run?.hints.add('spent'); }

/* ---------------------------------------------------------------- the best wave and the last runs */

export interface RunRecord { wave: number; at: number; time: number; towers: number; best: { weapon: WeaponId; level: number } | null }
interface Records { v: 1; best: RunRecord | null; last: RunRecord[] }
const RECORDS_KEY = 'td-rpggame-records-v1';
function readRecords(): Records {
  const d: Records = { v: 1, best: null, last: [] };
  try {
    const raw = localStorage.getItem(RECORDS_KEY);
    if (!raw) return d;
    const x = JSON.parse(raw) as Partial<Records>;
    const ok = (r: unknown): r is RunRecord => !!r && typeof (r as RunRecord).wave === 'number' && typeof (r as RunRecord).at === 'number';
    if (ok(x.best)) d.best = x.best;
    if (Array.isArray(x.last)) d.last = x.last.filter(ok).slice(0, 3);
  } catch { /* none */ }
  return d;
}
export const records = signal<Records>(readRecords());
/** Keeps a finished run: the best wave (with its date and best tower) and the last three runs. Returns whether it
 *  is a new best. Nothing else carries over. */
function keepRecord(res: RunResult): boolean {
  const top = res.towers[0];
  const rec: RunRecord = { wave: res.wave, at: Date.now(), time: res.time, towers: res.towers.length, best: top ? { weapon: top.weapon, level: top.level } : null };
  const cur = records.value;
  const isBest = !cur.best || rec.wave > cur.best.wave;
  const next: Records = { v: 1, best: isBest ? rec : cur.best, last: [rec, ...cur.last].slice(0, 3) };
  records.value = next;
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify(next)); } catch { /* this visit only */ }
  return isBest;
}
/** Ends the run: the result card and the records. */
export function finishRun(): void {
  const r = run;
  if (!r || r.result) return;
  const res = makeResult(r.fight, r.played);
  const prev = records.value.best?.wave ?? null;
  res.newBest = keepRecord(res);
  res.prevBest = prev;
  r.result = res;
  result.value = res;
  selected.value = null; cancelPlacing(); screensOpen.value = null; userPaused.value = false;
  clearSave();
}

export function toTitle(): void {
  if (run && !run.fight.over) saveRun();
  run?.events.close();
  run = null;
  attachSound(null);
  result.value = null; screensOpen.value = null; userPaused.value = false; cancelPlacing(); selected.value = null;
  screen.value = 'title';
  hasSave.value = readSave() !== null;
}

/* ---------------------------------------------------------------- moving and saving */

export interface MoveQuote { ok: boolean; cost: number; afford: boolean; reason: string }
/** The fight's quote for moving a tower to (c, r). */
export function moveQuote(f: FightApi, tower: number, c: number, r: number): MoveQuote | null {
  return f.moveQuote ? f.moveQuote(tower, c, r) : null;
}
export function moveCommand(f: FightApi): ((tower: number, c: number, r: number) => Result) | null {
  return f.move ? f.move.bind(f) : null;
}

/** lastAim and lastLane are optional: older saves have none. */
interface Saved { v: 2; fight: FightSave; seed: number; played: number; wave: number; at: number; lastAim?: Partial<Record<WeaponId, TargetMode>>; lastLane?: [number, NodeId][] }

export function saveRun(): void {
  const r = run;
  if (!r || r.fight.over || !r.fight.started || !r.fight.save) return;
  try {
    const s: Saved = { v: 2, fight: r.fight.save(), seed: r.seed, played: r.played, wave: r.fight.wave, at: Date.now(), lastAim: Object.fromEntries(r.lastAim), lastLane: [...r.lastLane] };
    localStorage.setItem(RUN_KEY, JSON.stringify(s));
    hasSave.value = true;
  } catch { /* no storage, or the save failed: this visit only */ }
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
    return s && s.v === 2 && s.fight && typeof s.fight === 'object' ? s : null;
  } catch { return null; }
}
export const hasSave = signal(readSave() !== null);
/** For the Continue button. The fight's save is the board as it was when the oldest wave still on it was sent,
 *  so that wave starts again. */
export function savedSummary(): string {
  const s = readSave();
  if (!s) return '';
  const next = s.fight.wave + 1;
  const replay = s.wave > s.fight.wave;
  const n = s.fight.towers.length;
  const of = next <= CAMPAIGN_LAST ? ` of ${CAMPAIGN_LAST}` : ' · endless';
  return `${replay ? `wave ${next}${of} starts again` : `wave ${next}${of} next`} · ${n} ${n === 1 ? 'tower' : 'towers'}`;
}

export function continueRun(): boolean {
  const s = readSave();
  if (!s) return false;
  let f: FightApi;
  try { f = loadFight(s.fight); } catch { say('This save no longer fits the game.', 'bad'); clearSave(); return false; }
  f.setPaused(false);
  f.setSpeed(START_SPEED);
  const r = adopt(f, s.seed, s.played);
  try {
    for (const [w, m] of Object.entries(s.lastAim ?? {})) if (w in WEAPONS && typeof m === 'string') r.lastAim.set(w as WeaponId, m as TargetMode);
    for (const [id, n] of s.lastLane ?? []) if (typeof id === 'number' && typeof n === 'string' && f.tower(id)) r.lastLane.set(id, n);
  } catch { /* an odd save: start without them */ }
  startWith(r);
  // a save from an older version: what no longer fits was dropped by the fight (the rest of each build is kept)
  const dropped = f.restored;
  const lostElement = dropped?.elementDropped.length ?? 0, lostSteps = dropped?.stepsDropped.length ?? 0;
  if (lostElement > 0) say(lostElement === 1 ? "Welcome back. One tower's element no longer fits: its points are back to spend." : `Welcome back. ${lostElement} towers' elements no longer fit: their points are back to spend.`, 'info', undefined, 6);
  else if (lostSteps > 0) say(lostSteps === 1 ? "Welcome back. One tower lost a step that no longer exists: its point is back." : `Welcome back. ${lostSteps} towers lost steps that no longer exist: their points are back.`, 'info', undefined, 6);
  else say(`Welcome back. Wave ${f.wave + 1} comes next.`, 'info');
  return true;
}

/* ---------------------------------------------------------------- the result */

export function towerBuildText(t: TowerView): string {
  const s = t.sheet;
  const parts = [s.spec ? s.spec.keystoneName : 'No form'];
  if (t.build.secondary) parts.push(`+ ${WEAPONS[t.build.secondary].name}${s.pair ? ` (${s.pair.name})` : ''}`);
  if (s.synergy) parts.push(s.synergy.name);
  return parts.join(' · ');
}

export function makeResult(f: FightApi, played: number): RunResult {
  return {
    wave: f.wave, time: played, kills: f.stats.kills, leaked: f.stats.leaked, gold: f.stats.goldEarned,
    towers: f.towers.map((t) => ({ id: t.id, weapon: t.weapon, level: t.level, build: towerBuildText(t), dealt: t.dealt, kills: t.kills }))
      .sort((a, b) => b.dealt - a.dealt),
    left: {
      points: f.towers.reduce((a, t) => a + Math.max(0, t.pointsFree), 0),
      unspecialized: f.towers.filter((t) => t.level >= RULES.keystoneLevel && !t.sheet.spec).length,
      gold: Math.floor(f.gold),
    },
  };
}

/** A one-line hint, once per run, at the moment it helps (no tutorial screens). */
export function hintOnce(key: string, text: string, kind: Toast['kind'] = 'info', tower?: number, seconds = 5): void {
  const r = run;
  if (!r || r.hints.has(key)) return;
  r.hints.add(key);
  say(text, kind, tower, seconds, true);
}
/** True when the board holds all the towers it can (the run still on). */
export function boardFull(f: FightApi): boolean { const q = f.placeQuote(); return !f.over && !q.ok; }

/** Shows a command's refusal in plain words. Returns whether it succeeded. */
export function done(r: Result): boolean {
  bump();
  if (!r.ok) { ui('deny'); say(r.reason, 'bad'); return false; }
  return true;
}

/* ---------------------------------------------------------------- the setting "Tower pictures" */

// The trial of tower pictures made on the device (src/rpg/live/): the setting turns it on and off, its one message
// goes to the message line, and it watches the board's towers for a new form or second weapon. With "Baked"
// (the default) it does nothing and loads nothing.
connectLive({
  setting: settings,
  // said as a hint (routine news does not push it away), after any hint on the line now, so it is seen
  say: function sayLive(text: string): void {
    const now = performance.now();
    const cur = toasts.value.find((t) => t.until > now);
    if (cur?.hint) { setTimeout(() => sayLive(text), cur.until - now + 50); return; }
    say(text, 'bad', undefined, 7, true);
  },
  note: (text: string): void => { say(text, 'info', undefined, 3.4); },
  tick: rev,
  towers: () => run?.fight.towers ?? [],
});
