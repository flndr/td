// The trial of tower pictures made on the device, as the game decides it: which towers take part, which picture
// a tower shows (baked or made here), the sizes asked for, the limits, the fallback and its words. Pure: no DOM,
// no three.js, no store; src/rpg/live/index.ts runs it in the game, tests/rpg_live_game.test.ts checks it.
// The brief: concept/docs/next/LIVE_TOWERS_BUILD.md (GAME).
import type { TowerBoardArt, PortraitLayers } from '../art';

/** The one gun in the trial and its heads and second weapons (28 combinations). */
export const LIVE_WEAPON = 'gunner';
export const LIVE_SPECS = ['plain', 'rapid', 'heavy', 'precision'] as const;
export const LIVE_SECONDARIES = ['cannon', 'missile', 'railgun', 'arc', 'beam', 'plasma'] as const;

/** A combination: the weapon, its head ('plain' or a PATHS id, as src/rpg/art.ts `headSpec` gives it) and the
 *  second weapon (null: none). */
export interface Combo { weapon: string; spec: string; secondary: string | null }

/** True for the combinations the trial makes on the device: the Gunner's four heads, alone or with one of the six
 *  second weapons. Every other gun stays baked (and so do the enemies and the bosses, which never come here). */
export function inTrial(c: Combo): boolean {
  if (c.weapon !== LIVE_WEAPON) return false;
  if (!(LIVE_SPECS as readonly string[]).includes(c.spec)) return false;
  if (c.secondary === null || c.secondary === c.weapon) return true;
  return (LIVE_SECONDARIES as readonly string[]).includes(c.secondary);
}

/** The combination as the trial files it: a second weapon equal to the gun itself counts as none (as in art.ts). */
export function comboKey(c: Combo): string {
  const sec = c.secondary && c.secondary !== c.weapon ? c.secondary : '';
  return `${c.weapon}/${c.spec}+${sec}`;
}

/* ---------------------------------------------------------------- limits and sizes */

/** A set (a board set or a portrait) that is not ready this long after its rendering began counts as "the device
 *  is too slow": the render is cancelled and the trial ends for the visit. On a phone one combination takes well
 *  under this (the comparison page measures it); a test build may lengthen it (?livelimit=ms). */
export const SET_LIMIT_MS = 20_000;
/** Loading the renderer's file (three.js and the models) may take this long before it counts as failed. */
export const CHUNK_LIMIT_MS = 30_000;

/** A tower grows with its level up to 1.3 times its tile (src/rpg/view/view.ts); a set made at 1.3 times the tile it
 *  was first asked for serves every level by reduction (the board draws only downward). */
export const GROWTH = 1.3;

/** Pixels a tile for a board set asked for at tile size `tilePx` (device px, growth included): 1.3 times it,
 *  rounded up to RENDER's step of 12 (liveBoardPpt), never more than the bake's 312. A tower drawn at level 1 on a
 *  phone (39 CSS px at 3 device px: 117) asks for 156, which serves it up to its full growth (152). */
export function boardPpt(tilePx: number): number {
  return Math.min(312, Math.max(24, Math.ceil((tilePx * GROWTH) / 12) * 12));
}

/** True when a set made at `ppt` serves a tile of `tilePx` device px: it must be reduced, never enlarged, and by
 *  no more than 1 / 2.5 (beyond that a smaller set looks as good and costs less). */
export function pptServes(ppt: number, tilePx: number): boolean {
  return ppt >= Math.min(312, tilePx) && ppt <= Math.max(tilePx * 2.5, 16);
}

/** Size in px of a device-made portrait: the largest portrait on the screen (the tower page's, at most 270 CSS px
 *  wide, src/rpg/ui/screens.css; 280 here) at the device's pixel ratio. The base ring fills 0.56 of the frame and
 *  0.546 of the baked canvas, so the canvas is drawn about 1.03 frames wide. Rounded up to 64, at most the bake's
 *  1536. A phone at 3 device px: 896. */
export function portraitPx(screenCssW: number, dpr: number): number {
  const w = Math.min(280, Math.max(120, screenCssW)) * Math.max(1, Math.min(3, dpr)) * 1.03;
  return Math.min(1536, Math.ceil(w / 64) * 64);
}

/* ---------------------------------------------------------------- the fallback */

/** Why the trial ended for this visit. */
export type LiveFailure = 'unsupported' | 'lost' | 'error' | 'chunk' | 'slow';

/** The one message, in plain words, when the device cannot make the pictures. */
export function failureText(f: LiveFailure): string {
  const why: Record<LiveFailure, string> = {
    unsupported: 'This device cannot draw the towers itself',
    lost: 'The device stopped drawing the towers',
    error: 'Drawing the towers on this device went wrong',
    chunk: 'The tower drawing code could not be loaded',
    slow: 'Drawing the towers took too long on this device',
  };
  return `${why[f]}, so the towers keep their usual pictures for the rest of this visit.`;
}

/** The line under the setting in the settings card. */
export function settingNote(choice: 'baked' | 'device', off: LiveFailure | null): string {
  if (choice === 'baked') return 'Towers show the pictures made ahead of time. Nothing extra is loaded.';
  if (off) return failureText(off);
  return 'The Gunner\'s pictures are drawn on this device the first time they are needed and kept; until then, and for every other tower, the usual pictures show.';
}

/* ---------------------------------------------------------------- the trial's state */

export type SetState = 'asked' | 'making' | 'ready' | 'failed';

/** What a tower shows: the device-made set while the trial is on and its set is ready, else the baked one (which
 *  may itself be null while no baked art exists; the screens then draw their stand-in, as today). */
export function choose<T>(baked: T | null, device: T | null, useDevice: boolean): T | null {
  return useDevice && device ? device : baked;
}

/** The trial in one visit: on or off by the setting, ended for good by the first failure, and the sets asked for. */
export class LiveTrial {
  /** The setting: 'device' turns the trial on. */
  setting: 'baked' | 'device' = 'baked';
  /** The first failure of this visit (the trial stays off until the page is loaded again). */
  failed: LiveFailure | null = null;
  /** True once the failure has been told to the player (it is told once). */
  told = false;
  private states = new Map<string, SetState>();

  get on(): boolean { return this.setting === 'device' && this.failed === null; }

  /** True when this combination should be made on the device now. */
  wants(c: Combo): boolean { return this.on && inTrial(c); }

  state(id: string): SetState | undefined { return this.states.get(id); }

  /** Asks for a set (id: the combination, its kind and size). True when a render should start for it: the trial is
   *  on, the combination takes part, and it was not asked for already (a set is never made twice). */
  ask(c: Combo, id: string): boolean {
    if (!this.wants(c)) return false;
    if (this.states.has(id)) return false;
    this.states.set(id, 'asked');
    return true;
  }
  making(id: string): void { if (this.states.get(id) === 'asked') this.states.set(id, 'making'); }
  ready(id: string): void { if (this.states.has(id)) this.states.set(id, 'ready'); }
  /** A set that could not be made: forgotten, so it may be asked for again in a later visit's trial. */
  drop(id: string): void { this.states.delete(id); }

  /** Ends the trial for the visit (only the first failure counts). Returns the words to say once, or null when
   *  they were said already. */
  fail(f: LiveFailure): string | null {
    if (this.failed === null) this.failed = f;
    this.states.clear();
    if (this.told) return null;
    this.told = true;
    return failureText(this.failed);
  }

  /** True when a set took longer than the limit since its render began. */
  static late(startedMs: number, nowMs: number, limitMs = SET_LIMIT_MS): boolean { return nowMs - startedMs > limitMs; }
}

/* ---------------------------------------------------------------- what the game shows */

/** The device-made sets that are ready, by combination: art.ts reads them (towerBoardArt, towerPortrait). */
const boards = new Map<string, TowerBoardArt>();
const portraits = new Map<string, PortraitLayers>();
let use = false;

/** Called by src/rpg/live/index.ts: whether device-made sets are shown at all (the trial on and not failed). */
export function setShowDevice(on: boolean): void { use = on; }
export function showDevice(): boolean { return use; }
export function putBoard(key: string, art: TowerBoardArt | null): void { if (art) boards.set(key, art); else boards.delete(key); }
export function putPortrait(key: string, p: PortraitLayers | null): void { if (p) portraits.set(key, p); else portraits.delete(key); }
export function clearDevice(): void { boards.clear(); portraits.clear(); }

/** The device-made board set for a combination when it is to be shown, else null (the baked one is used). */
export function deviceBoard(c: Combo): TowerBoardArt | null {
  return use && inTrial(c) ? boards.get(comboKey(c)) ?? null : null;
}
export function devicePortrait(c: Combo): PortraitLayers | null {
  return use && inTrial(c) ? portraits.get(comboKey(c)) ?? null : null;
}
