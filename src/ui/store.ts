// UI state as signals. The game loop refreshes these ~10 times a second (and right after every
// player action); components bind them straight into JSX so only the changed text updates.
import { WORLD_CLOCK } from '../data/ages';
import { signal } from '@preact/signals';
import type { AgeIx, EnemyId, MetaId, PerkDef, TargetMode, TowerId, Track } from '../types';
import { defaults, type PlanSlot, type SaveData, type Speed } from '../save';
import type { PickOffer, TowerView } from './ages/types';

export const GAME_NAME = 'AGE OF DEFENSE';

export type Screen = 'title' | 'run' | 'lab';
export type BuyMul = 1 | 10 | 0; // 0 = Max

/** Family-specific panel lines (FamilyView of the simulation, as text). */
export interface FamilyLine { text: string; tone?: 'gold' | 'champ' | 'muted' | 'warn' }
export interface FamilyDetails {
  lines: FamilyLine[];
  /** Rally with Champion: the current champion's name (null = none) and whether "Make champion" is offered. */
  champion: { current: string | null } | null;
}
/** The selected tower as the panel shows it (TowerView of the ages components plus its id). */
export interface SelView { id: number; type: TowerId; view: TowerView; family: FamilyDetails | null }

/** "Make champion" in progress: the Rally, the tower tapped (if any), and a hint when a tap was refused. */
/** Move mode: the tower being moved, what a move or swap costs, the free tiles, and the chosen target. */
export interface MoveView {
  towerId: number; name: string; moveCost: number; swapMin: number; swapMax: number;
  free: [number, number][]; tile: number; top: number;
  target: { kind: 'move' | 'swap'; c: number; r: number; cost: number; afford: boolean; other: string | null; x: number; y: number } | null;
}
export interface ChampView { rallyId: number; rallyName: string; targetId: number; targetName: string; refused: string }

export interface PerkCard { def: PerkDef; owned: number }

export interface PreviewView {
  wave: number; boss: boolean; groups: { type: EnemyId; count: number }[];
  /** Brutes and Wardens carry most of the wave's health (armour, shields). */
  armoured: boolean;
  /** The wave brings Menders (healers). */
  healers: boolean;
}

export interface ShareRow { type: TowerId; dealt: number; share: number; kills: number; built: number }

export interface OverView {
  wave: number; best: boolean; kills: number; time: number; shards: number; level: number;
  age: AgeIx; tech: AgeIx; bestAge: boolean;
}

/**
 * The one choice sheet on screen (FINAL.md 4.1.6: one at a time). The game is paused while it is open.
 *  - pick: an ability pick for a tower (advance, build pick, banked pick, change of the last pick)
 *  - perk: a run perk; `epic` for the tech-level epic pick, otherwise a waiting level-up
 */
export type SheetView =
  | { kind: 'pick'; key: number; towerId: number; offer: PickOffer; preselect: PlanSlot | null }
  | { kind: 'perk'; key: number; epic: boolean; level: number; cards: PerkCard[]; more: number; intro?: boolean };

/** The short result note above the panel after a pick (48 pt toast, FINAL.md 5.1 "Taps"). */
export interface ToastView {
  key: number;
  towerId: number;
  type: TowerId;
  age: AgeIx;
  tierId: string | null;   // null: the pick was banked ("Later")
  canChange: boolean;
  planned: boolean;        // taken from the remembered plan without a sheet
}

/** Modal moments between sheets: the world changing age, or an advance that raised the tech level. */
export type BannerView =
  | { kind: 'world'; key: number; age: AgeIx; defeated: string | null; broke?: boolean; changes: string[] }
  | { kind: 'tech'; key: number; tech: AgeIx; towerId: number; type: TowerId; age: AgeIx; tierId: string | null;
    unlocked: TowerId[]; epic: boolean; advanced: boolean };

/** The reference page ("Abilities"), over everything else. */
export interface RefView { key: number; family: TowerId; tierId: string | null; statuses: boolean; towerId: number }

// ---------- signals ----------
export const screen = signal<Screen>('title');
export const labFrom = signal<'title' | 'over'>('title');
export const paused = signal(false);
// Phone held sideways: the board would be too small to play, so a full-screen hint shows and the
// simulation holds until the viewport is usable again.
export const rotate = signal(false);
export const menu = signal(false); // pause menu open (paused can be true with the menu closed, to plan)
export const over = signal<OverView | null>(null);
export const shares = signal<ShareRow[]>([]);

export const gold = signal(0);
export const lives = signal(0);
export const maxLives = signal(0);
export const wave = signal(0);
export const level = signal(1);
export const xpFrac = signal(0);
export const started = signal(false);
export const countdown = signal(Infinity);
export const bonus = signal(0);
export const canCall = signal(true); // false while the simulation refuses an early call
export const speed = signal<Speed>(1);
export const preview = signal<PreviewView | null>(null);

// ---- ages ----
export const worldAge = signal<AgeIx>(0);
/** The world clock of the running game (first age, waves per age): the HUD counts with it, never with constants. */
export const clock = signal<import('../types').WorldClock>(WORLD_CLOCK);
export const wavesToAdvance = signal(Infinity);
export const techLevel = signal<AgeIx>(0);
export const picksWaiting = signal(0);   // banked ability picks over all towers
export const perksWaiting = signal(0);   // level-up perks + epic perks waiting
export const epicWaiting = signal(0);    // of which epic
export const artLoading = signal(false); // the renderer still waits for images of the current view
/** Title screen: the first age's board is still on its way ('loading'), or drawn with its real art. */
export const titleArt = signal<'loading' | 'ready'>('loading');
/** PLAY was tapped while the first board was still loading: the run starts as soon as it has arrived. */
export const starting = signal(false);
/** A saved run that can be continued (title: "Continue run: wave N"). */
export const resume = signal<{ wave: number } | null>(null);
/** A short line on the board (e.g. "Run restored: wave 12 starts over"); null = none. */
export const notice = signal<string | null>(null);
/** The game runs inside the website (served at play/ beside it): show links back to it. */
export const inSite = signal(false);
/** A build that was refused: why (tray line) and where (a red flash on that tile, board px). */
export const refusal = signal<{ key: number; text: string; x: number; y: number; s: number } | null>(null);

export const armed = signal<TowerId | null>(null);
/** A locked family tapped in the tray: the info line says what unlocks it. */
export const lockedFocus = signal<TowerId | null>(null);
export const buyMul = signal<BuyMul>(1);
export const selected = signal<SelView | null>(null);
export const costs = signal<Record<TowerId, number>>({
  shooter: 0, bombard: 0, snare: 0, storm: 0, marksman: 0, plague: 0, rally: 0, treasury: 0,
});
export const afford = signal<Record<TowerId, boolean>>({
  shooter: false, bombard: false, snare: false, storm: false, marksman: false, plague: false, rally: false, treasury: false,
});
export const unlocked = signal<Record<TowerId, boolean>>({
  shooter: true, bombard: true, snare: true, storm: true, marksman: true, plague: true, rally: true, treasury: true,
});
/** Families unlocked in this run and not yet built or tapped ("NEW" in the tray). */
export const fresh = signal<Partial<Record<TowerId, boolean>>>({});

export const sheet = signal<SheetView | null>(null);
export const toast = signal<ToastView | null>(null);
export const banner = signal<BannerView | null>(null);
export const ref = signal<RefView | null>(null);
/** Board shift (px) and spotlight while a pick sheet is open, so the tower stays visible above it. */
export const champ = signal<ChampView | null>(null);
export const move = signal<MoveView | null>(null);
export const spot = signal<{ shift: number; x: number; y: number; r: number; dim: boolean } | null>(null);

export const saveData = signal<SaveData>(defaults());

// Bumped when the renderer (icon source) is ready, the quality changes or art finished loading.
export const iconEpoch = signal(0);

// Small counters bumped to trigger one-shot animations.
export const goldBump = signal(0);
export const lifeHit = signal(0);
/** Gate strength just lost ("-30" by the gate counter and at the gate), with a key per loss. */
export const lifeLoss = signal<{ n: number; key: number; who: string | null } | null>(null);
/** The boss or champion on the board: health left, for the bar over the board. */
export const bossBar = signal<{ name: string; frac: number; left: number; max: number; age: boolean } | null>(null);

// ---------- actions (installed by shell.ts) ----------
export interface Controller {
  /** New run (abandons a saved run in progress, which pays like a lost run at its wave). */
  play(): void;
  /** Continue the saved run at the start of its wave. */
  continueRun(): void;
  openLab(from: 'title' | 'over'): void;
  closeLab(): void;
  toTitle(): void;
  restart(): void;
  pause(): void;
  resume(): void;
  plan(): void; // close the pause menu but stay paused
  togglePause(): void;
  cycleSpeed(): void;
  setSound(on: boolean): void;
  setQuality(high: boolean): void;
  /** Setting: level-up perks open by themselves between waves (default off: the badge). */
  setAutoPerks(on: boolean): void;
  sendWave(): void;
  trayDown(type: TowerId, e: PointerEvent): void;
  trayKey(type: TowerId): void;
  disarm(): void;
  closePanel(): void;
  sell(): void;
  setMode(m: TargetMode): void;
  setMul(m: BuyMul): void;
  upgrade(track: Track): void;
  // ---- ages and abilities ----
  /** Advance button: with a plan for this pick, pay + advance + take it; otherwise open the pick sheet. */
  advance(): void;
  /** Plan chip on the Advance button: open the sheet anyway. */
  advanceChoose(): void;
  /** Open the sheet for a banked pick of the selected tower (or of `towerId`). */
  openPick(towerId?: number): void;
  /** Re-pick the most recent tier of a tower for free (until the next wave). */
  changePick(towerId?: number): void;
  takePick(slot: PlanSlot, remember: boolean): void;
  laterPick(): void;
  closeSheet(): void;
  pickPerk(id: string): void;
  /** "Later" on a level-up perk sheet: it waits for the next gap or a tap on the badge. */
  laterPerk(): void;
  /** HUD perk badge: open the waiting epic or level-up perk now. */
  openPerks(): void;
  /** HUD picks badge: select the next tower with a banked pick. */
  nextPickTower(): void;
  dismissToast(): void;
  /** Close the banner; `next` opens the change sheet or the banked pick of the banner's tower first. */
  closeBanner(next?: 'change' | 'pick'): void;
  openRef(o?: { family?: TowerId; tierId?: string | null; statuses?: boolean; fromTower?: boolean }): void;
  closeRef(): void;
  setPlan(family: TowerId, plan: PlanSlot[]): void;
  /** Rally panel: start choosing a champion on the board; confirm / cancel the choice. */
  championStart(): void;
  championConfirm(): void;
  championCancel(): void;
  /** Tower panel MOVE: choose a free tile (move) or another tower (swap) on the board, then confirm. */
  moveStart(): void;
  moveConfirm(): void;
  moveCancel(): void;
  buyMeta(id: MetaId): void;
  towerIcon(type: TowerId, size: number, tier?: number): HTMLCanvasElement | null;
  enemyIcon(type: EnemyId, size: number): HTMLCanvasElement | null;
  ui(): void;
}

/** Set by the shell: card numbers at a tower's real values and its split, for the reference page. */
export const refHelpers: {
  numbers: ((towerId: number, tierId: string) => import('./ages/types').CardNumberSeg[]) | null;
  tower: ((towerId: number) => { family: TowerId; split: [number, number, number]; age: AgeIx } | null) | null;
} = { numbers: null, tower: null };

let ctl: Controller | null = null;
export function setController(c: Controller): void { ctl = c; }
export function act(): Controller {
  if (!ctl) throw new Error('controller not installed');
  return ctl;
}
