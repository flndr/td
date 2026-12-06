// UI state as signals. The game loop refreshes these ~10 times a second (and right after every
// player action); components bind them straight into JSX so only the changed text updates.
import { signal } from '@preact/signals';
import type { EnemyId, MetaId, PerkDef, TargetMode, TowerId, Track } from '../types';
import { defaults, type SaveData, type Speed } from '../save';

export const GAME_NAME = 'AGE OF DEFENSE';

export type Screen = 'title' | 'run' | 'lab';
export type BuyMul = 1 | 10 | 0; // 0 = Max

export interface Quote { levels: number; cost: number; maxed: boolean; afford: boolean }

export interface SelView {
  id: number;
  type: TowerId;
  tier: number;
  lv: [number, number, number];
  kills: number;
  dps: number;
  mode: TargetMode;
  sell: number;
  quotes: [Quote, Quote, Quote];
  extra: string; // stat line for Rally / Treasury
}

export interface PerkCard { def: PerkDef; owned: number }
export interface PerkView { level: number; cards: PerkCard[] }

export interface PreviewView { wave: number; boss: boolean; groups: { type: EnemyId; count: number }[] }

export interface ShareRow { type: TowerId; dealt: number; share: number; kills: number }

export interface OverView {
  wave: number; best: boolean; kills: number; time: number; shards: number; level: number;
}

// ---------- signals ----------
export const screen = signal<Screen>('title');
export const labFrom = signal<'title' | 'over'>('title');
export const paused = signal(false);
// Phone held sideways: the board would be too small to play, so a full-screen hint shows and the
// simulation holds until the viewport is usable again.
export const rotate = signal(false);
export const menu = signal(false); // pause menu open (paused can be true with the menu closed, to plan)
export const over = signal<OverView | null>(null);
export const perk = signal<PerkView | null>(null);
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

export const armed = signal<TowerId | null>(null);
export const buyMul = signal<BuyMul>(1);
export const selected = signal<SelView | null>(null);
export const costs = signal<Record<TowerId, number>>({
  shooter: 0, bombard: 0, snare: 0, storm: 0, marksman: 0, plague: 0, rally: 0, treasury: 0,
});
export const afford = signal<Record<TowerId, boolean>>({
  shooter: false, bombard: false, snare: false, storm: false, marksman: false, plague: false, rally: false, treasury: false,
});

export const saveData = signal<SaveData>(defaults());

// Bumped when the renderer (icon source) is ready or the quality changes.
export const iconEpoch = signal(0);

// Small counters bumped to trigger one-shot animations.
export const goldBump = signal(0);
export const lifeHit = signal(0);

// ---------- actions (installed by main.ts) ----------
export interface Controller {
  play(): void;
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
  sendWave(): void;
  trayDown(type: TowerId, e: PointerEvent): void;
  trayKey(type: TowerId): void;
  disarm(): void;
  closePanel(): void;
  sell(): void;
  setMode(m: TargetMode): void;
  setMul(m: BuyMul): void;
  upgrade(track: Track): void;
  pickPerk(id: string): void;
  buyMeta(id: MetaId): void;
  towerIcon(type: TowerId, size: number, tier?: number): HTMLCanvasElement | null;
  enemyIcon(type: EnemyId, size: number): HTMLCanvasElement | null;
  ui(): void;
}

let ctl: Controller | null = null;
export function setController(c: Controller): void { ctl = c; }
export function act(): Controller {
  if (!ctl) throw new Error('controller not installed');
  return ctl;
}
