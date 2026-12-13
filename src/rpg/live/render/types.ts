// Types of the device renderer (RENDER). Type-only: importing this file adds no byte to a bundle.
// The names and their meaning are published in concept/docs/next/LIVE_TOWERS_BUILD.md ("What the others read: RENDER").
import type { Frame, Offset } from '../../../art/manifest';
import type { RpgBoardBase, RpgBoardHead, RpgBoardHardware } from '../../art/types';

export type { Frame, Offset, RpgBoardBase, RpgBoardHead, RpgBoardHardware };

/** One tower combination. spec: 'plain' or a PATHS id; secondary: null or a second weapon's id. */
export interface LiveCombo { weapon: string; spec: string; secondary: string | null }

/** Quality options. Each says what it costs (GPU = scene draws, CPU = per-pixel work on the main thread). */
export interface LiveQuality {
  /** Samples a pixel per axis (the bake: 2, i.e. 2 x 2). GPU fill and every CPU pass grow with samples^2. */
  samples: 1 | 2 | 3;
  /** The kit's light set: 0 = 20 shadowed light passes, 1 = 36 (the bake's). GPU time grows with the passes. */
  lights: 0 | 1;
  /** Halo of the light strips: one more render of the lit parts and a CPU blur. */
  glow: boolean;
  /** Shadows an upper layer casts on the layers below it: one more render per layer and facing. */
  layerShadows: boolean;
  /** The cool rim light of the towers' look (render.js TOWER_LOOK): CPU only, cheap. */
  rim: boolean;
  /** The kit's screen-space edge and crease pass: CPU only. */
  detail: boolean;
  /** Shadow map size of every light pass (the bake: 1024). */
  shadowMap: 512 | 1024;
  /** 'passes': one render per light, added up (the bake's way; bake, phone, fast). 'single': all lights in one render
   *  with a few shadow maps, the finishing on the graphics chip and one 8-bit read-back (art/kit/engine-quick.js). */
  lighting: 'passes' | 'single';
}
export type LiveQualityName = 'bake' | 'phone' | 'fast' | 'quick';

export interface LiveSupport { ok: boolean; why: string | null; webgl2: boolean; floatTargets: boolean; maxTexture: number }

export type LiveErrorCode = 'unsupported' | 'lost' | 'cancelled' | 'closed' | 'failed';

/** A picture of a set. image is a canvas on the main thread (an ImageBitmap when it comes back from a store). */
export interface LivePicture { name: string; width: number; height: number; image: HTMLCanvasElement | ImageBitmap }

export interface LiveProgress {
  /** Steps of work (one render or one CPU pass each) and how many are done. */
  steps: number;
  done: number;
  /** How many times the job took the main thread. */
  slices: number;
  /** Time on the main thread, and from the job's start to its end (time waiting in the queue excluded). */
  busyMs: number;
  elapsedMs: number;
  /** The longest single hold of the main thread. */
  longestSliceMs: number;
  /** Slices longer than the budget (a step that cannot be split is longer than the budget). */
  overBudget: number;
  /** The first slice (holds shader compilation on the first job of a visit). */
  firstSliceMs: number;
  /** Where the time went: by kind of step (the board job: build, window, base, S, A, B, C, pack; the portrait
   *  job: build, pbase, pS, pA, pB, pC, ppack), how many ran, their summed and their longest time, ms. */
  kinds: Record<string, LiveKindTime>;
}
/** The time of one kind of step. parts: only when the job asked for the finer split (LiveBoardOptions.split): ms
 *  inside these steps spent issuing draws ('draw'), waiting for the graphics chip to finish them ('wait') and
 *  reading pictures back ('read'); the rest of `ms` is JavaScript. */
export interface LiveKindTime { n: number; ms: number; longest: number; parts?: Record<string, number> }

export interface LiveJob<T> {
  readonly done: Promise<T>;
  readonly progress: LiveProgress;
  onProgress(cb: (p: LiveProgress) => void): () => void;
  cancel(): void;
}

export type LivePace = 'frame' | 'now';

export interface LiveBoardOptions {
  /** Pixels a tile (liveBoardPpt). Frames, anchors, muzzles and grounds are in these pixels. */
  ppt: number;
  facings: 16 | 32 | 64;
  quality?: LiveQualityName | Partial<LiveQuality>;
  /** Longest hold of the main thread per slice, ms (default 8). */
  budgetMs?: number;
  pace?: LivePace;
  signal?: AbortSignal;
  /** Measure inside every step the time of draws, of waiting for the graphics chip and of read-backs
   *  (LiveKindTime.parts). Costs one extra 1 x 1 pixel read before every read-back; for measuring only. */
  split?: boolean;
}

export interface LiveBoardData {
  combo: LiveCombo;
  ppt: number;
  facings: number;
  shadowScale: 2;
  quality: LiveQuality;
  version: number;
  base: RpgBoardBase;
  head: RpgBoardHead;
  hardware: RpgBoardHardware | null;
  ms: LiveProgress;
}
/** KEEP's MadeSet shape plus the pictures by name, ready for drawTower / drawTowerShadow. */
export interface LiveBoardSet { data: LiveBoardData; pictures: LivePicture[]; images: Record<string, LivePicture['image']> }

export interface LivePortraitOptions {
  /** Canvas px (square), default 512. */
  size?: number;
  quality?: LiveQualityName | Partial<LiveQuality>;
  budgetMs?: number;
  pace?: LivePace;
  signal?: AbortSignal;
}
export interface LiveBox { x: number; y: number; w: number; h: number }
export interface LivePortraitData {
  combo: LiveCombo;
  size: number;
  quality: LiveQuality;
  version: number;
  /** Picture names, back to front, all size x size and registered. */
  layers: string[];
  /** Per layer, what it draws, shadow excluded. */
  boxes: LiveBox[];
  /** Union of the boxes. */
  box: LiveBox;
  ms: LiveProgress;
}
export interface LivePortraitSet { data: LivePortraitData; pictures: LivePicture[] }

export interface LiveFrameOptions {
  ppt: number;
  /** Radians on screen, 0 = east, clockwise (y down), not rounded to a facing. */
  angle: number;
  quality?: LiveQualityName | Partial<LiveQuality>;
}
export interface LiveFrame {
  ppt: number;
  shadowScale: 2;
  picture: LivePicture;
  frame: Frame;
  shadow: LivePicture;
  shadowFrame: Frame;
  muzzles: Offset[];
  grounds: Offset[];
  /** Main-thread time of this frame (render and copy), ms. */
  ms: number;
}

export interface LiveRenderer {
  readonly state: 'ready' | 'lost' | 'closed';
  /** Where the renders run. 'worker': the page's main thread is never held by a render (only by receiving the
   *  pictures); LiveProgress then counts the worker's time. 'main': LiveProgress counts the page's main thread. */
  readonly thread: 'main' | 'worker';
  onLost(cb: (why: string) => void): () => void;
  board(combo: LiveCombo, o: LiveBoardOptions): LiveJob<LiveBoardSet>;
  portrait(combo: LiveCombo, o?: LivePortraitOptions): LiveJob<LivePortraitSet>;
  frame(combo: LiveCombo, o: LiveFrameOptions): Promise<LiveFrame>;
  free(): void;
  close(): void;
}
