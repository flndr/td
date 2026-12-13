// Stills of towers made from their 3D models, for the interface's tower pictures (FACES of
// concept/docs/next/LIVE3D_BUILD.md). With the setting "Towers: Live 3D" and the 3D stage loaded, a Portrait asks
// here for a still of its tower at the size it shows; the first ask queues one draw by the stage, the still is kept
// for the visit (by combination and size bucket) and every Portrait showing that tower uses it. Until it is there
// the Portrait shows the baked picture: never an empty frame, never a different size.
//
// Nothing here knows three.js or the game: the game connects a maker (the stage's portrait call) and a switch (the
// setting and the stage's state) once, with `connectStills`. Without it (the book, the screens page) nothing is made.
import { signal, effect, type ReadonlySignal } from '@preact/signals';
import type { WeaponId } from '../contract';

/** What `drawImage` takes and has a size. */
export type StillSource = CanvasImageSource & { width: number; height: number };

/** One tower: its weapon, its form (a PATHS id or 'plain', as headSpec gives it) and its second weapon. */
export interface StillKind { weapon: WeaponId; spec: string; secondary: WeaponId | null }

/** One still of one tower, `px` square, in the baked portrait's camera and window (art/rpg/portrait.js PORTRAIT),
 *  transparent around the tower and its ground shadow. The stage's portrait call, adapted by the game. */
export type StillMaker = (kind: StillKind, px: number) => StillSource | null | Promise<StillSource | null>;

export type Box = { x: number; y: number; w: number; h: number };

/** A still ready to show: a picture URL already decoded, its size, and the drawn box of the tower (shadow excluded)
 *  in its pixels, measured from its alpha (null when nothing was drawn). */
export interface Still { url: string; px: number; box: Box | null }

/** Turns a made still into a Still (default: copied into a canvas, measured, encoded, decoded). */
export type StillPublish = (src: StillSource, px: number) => Promise<Still>;

/** The square sizes stills are made in. A Portrait takes the smallest that is at least its size in device px. */
export const BUCKETS = [256, 512, 1024] as const;

/** The bucket for a picture needed `devicePx` wide (the canvas of the picture, not its frame). */
export function bucketFor(devicePx: number): number {
  for (const b of BUCKETS) if (devicePx <= b) return b;
  return BUCKETS[BUCKETS.length - 1]!;
}

export function stillKey(k: StillKind): string { return `${k.weapon}/${k.spec}+${k.secondary ?? '-'}`; }

/** Alpha above this counts as the tower; the soft ground shadow (at most 0.62, art/rpg/portrait.js SHADOW_K) is
 *  below it, so the box is the tower's alone, as the baked boxes are. */
export const BOX_ALPHA = 200;

/** The drawn box of RGBA pixels (alpha > BOX_ALPHA), or null when nothing is drawn. */
export function alphaBox(rgba: ArrayLike<number>, w: number, h: number, thr = BOX_ALPHA): Box | null {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (rgba[row + x * 4 + 3]! > thr) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

type Entry = { state: 'queued' | 'making' | 'ready' | 'failed'; still?: Still; ms?: number };

export interface StillsCounts { asked: number; made: number; failed: number; ms: number[] }

/** The stills of a visit. Pure apart from what it is given: the maker, the publisher and the scheduler. */
export class StillCache {
  private readonly entries = new Map<string, Entry>();
  private readonly queue: { key: string; kind: StillKind; px: number }[] = [];
  private running = false;
  /** Failures in a row: after MAX_FAILS the cache stops asking for the visit (the baked pictures stay). */
  private fails = 0;
  static readonly MAX_FAILS = 3;
  readonly counts: StillsCounts = { asked: 0, made: 0, failed: 0, ms: [] };

  constructor(
    private readonly maker: () => StillMaker | null,
    private readonly publish: StillPublish,
    /** Runs the next queued draw later (one draw a turn, so that many pictures never make one long task). */
    private readonly schedule: (fn: () => void) => void,
    /** Something became ready (a Portrait draws again). */
    private readonly changed: () => void,
    /** Frees a still that is not kept (its URL). */
    private readonly drop?: (s: Still) => void,
  ) {}

  get stopped(): boolean { return this.fails >= StillCache.MAX_FAILS; }

  /** The best ready still for this tower at this size: the bucket's own, or a larger one already made (drawn
   *  smaller, still sharp). Asks for the bucket's own when it has none and is not stopped. Null: show the baked. */
  get(kind: StillKind, devicePx: number): Still | null {
    const b = bucketFor(devicePx), key = stillKey(kind);
    let best: Still | null = null;
    for (const px of BUCKETS) {
      if (px < b) continue;
      const e = this.entries.get(`${key}@${px}`);
      if (e?.state === 'ready' && e.still) { best = e.still; break; }
    }
    if (best) return best;
    this.ask(kind, b);
    return null;
  }

  /** The state of one bucket (for tests and the checks). */
  state(kind: StillKind, px: number): Entry['state'] | 'none' { return this.entries.get(`${stillKey(kind)}@${px}`)?.state ?? 'none'; }

  private ask(kind: StillKind, px: number): void {
    const k = `${stillKey(kind)}@${px}`;
    if (this.entries.has(k) || this.stopped) return;
    this.entries.set(k, { state: 'queued' });
    this.counts.asked++;
    this.queue.push({ key: k, kind, px });
    this.kick();
  }

  private kick(): void {
    if (this.running || !this.queue.length) return;
    this.running = true;
    this.schedule(() => { void this.next(); });
  }

  private async next(): Promise<void> {
    const job = this.queue.shift();
    if (!job) { this.running = false; return; }
    const e = this.entries.get(job.key)!;
    const make = this.maker();
    if (!make || this.stopped) {
      // the stage went away meanwhile: forget the ask, a later one tries again
      this.entries.delete(job.key);
      this.running = false; this.kick();
      return;
    }
    e.state = 'making';
    const t0 = now();
    try {
      const src = await make(job.kind, job.px);
      if (!src || !src.width || !src.height) throw new Error('no still');
      const ms = now() - t0;
      const still = await this.publish(src, job.px);
      // an empty picture (nothing drawn) is no still: the baked picture stays rather than an empty frame
      if (!still.box) { this.drop?.(still); throw new Error('empty still'); }
      e.state = 'ready'; e.still = still; e.ms = ms;
      this.counts.made++; this.counts.ms.push(Math.round(ms));
      this.fails = 0;
      this.changed();
    } catch {
      e.state = 'failed';
      this.counts.failed++;
      this.fails++;
      if (this.stopped) { this.queue.length = 0; this.changed(); }
    }
    this.running = false;
    this.kick();
  }

  /** Forgets every still (the URLs are given to `drop`). */
  clear(drop?: (s: Still) => void): void {
    for (const e of this.entries.values()) if (e.still && drop) drop(e.still);
    this.entries.clear(); this.queue.length = 0; this.fails = 0;
  }
}

function now(): number { return typeof performance !== 'undefined' ? performance.now() : Date.now(); }

/* ---------------------------------------------------------------- the browser's publisher */

/** Copies the still into a canvas of its own (the stage may draw its next frame into the same one), measures the
 *  tower's box, encodes it once as a PNG and decodes it, so that an <img> shows it in the frame it is put in. */
export async function publishToUrl(src: StillSource, px: number): Promise<Still> {
  const c = document.createElement('canvas');
  c.width = px; c.height = px;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) throw new Error('no 2d');
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, px, px);
  const box = alphaBox(g.getImageData(0, 0, px, px).data, px, px);
  const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png'));
  if (!blob) throw new Error('no blob');
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.src = url;
  try { await img.decode(); } catch { /* shown as it loads */ }
  c.width = c.height = 0;
  return { url, px, box };
}

/* ---------------------------------------------------------------- the visit's stills */

/** Bumped when a still is ready or the stills turn on or off: a Portrait reads it itself, so that it is drawn
 *  again whatever its parent does. */
export const stillRev = signal(0);

interface Hooks { on: ReadonlySignal<boolean>; maker: () => StillMaker | null }
let hooks: Hooks | null = null;
let cache: StillCache | null = null;

/** Connects the stills to the game (once). `on`: true while the interface shows stills (the setting on "Live 3D"
 *  and the stage loaded and working); `maker`: the stage's portrait call, or null while there is none. */
export function connectStills(h: Hooks, publish: StillPublish = publishToUrl,
  schedule: (fn: () => void) => void = (fn) => { setTimeout(fn, 0); }): StillCache {
  if (hooks && cache) return cache;
  hooks = h;
  cache = new StillCache(h.maker, publish, schedule, () => { stillRev.value = stillRev.peek() + 1; },
    (s) => { try { URL.revokeObjectURL(s.url); } catch { /* not a URL of ours */ } });
  // a Portrait shows the still or the baked picture by `stillsOn`: redraw them all when that changes
  effect(() => { void h.on.value; stillRev.value = stillRev.peek() + 1; });
  return cache;
}

/** True while Portraits show stills (read inside a component it also redraws it when that changes). */
export function stillsOn(): boolean { return !!hooks && hooks.on.value && !!cache && !cache.stopped; }

/** The still to show for this tower at this size, or null (show the baked picture). Asks for it when missing. */
export function stillFor(kind: StillKind, devicePx: number): Still | null {
  if (!stillsOn() || devicePx <= 0) return null;
  return cache!.get(kind, devicePx);
}

/** For the checks (QA builds): the counts of the visit's stills. */
export function stillCounts(): StillsCounts | null { return cache ? cache.counts : null; }
