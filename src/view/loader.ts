// On-demand image loading with a small cache and explicit release.
// - Decodes off the main path where the browser allows: fetch + createImageBitmap (decoded on a worker
//   thread in Chrome and Safari 15+), else an <img> with decoding="async" and img.decode().
// - Never blocks a frame: get() returns null until the image is decoded.
// - A few loads at a time, highest priority first; failed loads are retried a couple of times.
// - release() frees the decoded pixels (ImageBitmap.close()); the renderer decides what to keep.
// Pixels are never read back from these images (the page may count its own images as cross-origin).

export type Img = ImageBitmap | HTMLImageElement | HTMLCanvasElement;

export const IDLE = 0, LOADING = 1, READY = 2, FAILED = 3;

export interface Entry {
  url: string;
  state: number;
  img: Img | null;
  w: number; h: number;
  /** performance.now() of the last get() that returned the image or asked for it. */
  lastUse: number;
  pri: number;
  tries: number;
  retryAt: number;
  /** Generation: bumps on every release so late decodes of a released load are dropped. */
  gen: number;
  queued: boolean;
  /** ms from the start of the fetch to the decoded image (last load), for reports. */
  loadMs: number;
}

const MAX_TRIES = 3;
const RETRY_MS = 8000;

function now(): number { return typeof performance !== 'undefined' ? performance.now() : Date.now(); }

export class ImageCache {
  maxInFlight = 6; // browsers open at most 6 connections per host; decoding runs off the main thread
  private map = new Map<string, Entry>();
  private inFlight = 0;
  private listeners: ((e: Entry) => void)[] = [];
  /** Total decoded bytes (w * h * 4) of ready images. */
  bytes = 0;

  /** The cache entry for a URL (created idle on first use; never removed, only emptied). */
  entry(url: string): Entry {
    let e = this.map.get(url);
    if (!e) {
      e = { url, state: IDLE, img: null, w: 0, h: 0, lastUse: 0, pri: 0, tries: 0, retryAt: 0, gen: 0, queued: false, loadMs: 0 };
      this.map.set(url, e);
    }
    return e;
  }

  /** Called with every entry that became ready (or failed). */
  onChange(fn: (e: Entry) => void): void { this.listeners.push(fn); }

  /** Ask for an image: queues it if idle (or failed and due for a retry). Marks it used. */
  want(e: Entry, pri: number, t = now()): void {
    e.lastUse = t;
    if (e.state === READY || e.state === LOADING) { if (pri > e.pri) e.pri = pri; return; }
    if (e.state === FAILED && (e.tries >= MAX_TRIES || t < e.retryAt)) return;
    if (e.state === IDLE || e.state === FAILED) {
      e.pri = pri;
      e.state = LOADING;
      e.queued = true;
      this.pump();
    }
  }

  /** Free an image's pixels; a later want() loads it again. */
  release(e: Entry): void {
    if (e.state === READY) this.bytes -= e.w * e.h * 4;
    const img = e.img;
    if (img && typeof (img as ImageBitmap).close === 'function') (img as ImageBitmap).close();
    else if (img && (img as HTMLImageElement).src !== undefined) (img as HTMLImageElement).src = '';
    e.img = null;
    e.gen++;
    e.queued = false;
    if (e.state !== FAILED) e.state = IDLE;
    for (const fn of this.listeners) fn(e);
  }

  entries(): IterableIterator<Entry> { return this.map.values(); }

  private pump(): void {
    while (this.inFlight < this.maxInFlight) {
      let best: Entry | null = null;
      for (const e of this.map.values()) if (e.queued && (!best || e.pri > best.pri)) best = e;
      if (!best) return;
      best.queued = false;
      this.inFlight++;
      const gen = best.gen;
      const e = best;
      const t0 = now();
      decode(e.url).then((img) => {
        e.loadMs = now() - t0;
        this.inFlight--;
        if (e.gen !== gen) { closeImg(img); this.pump(); return; }
        e.img = img; e.w = img.width; e.h = img.height; e.state = READY; e.tries = 0;
        this.bytes += e.w * e.h * 4;
        for (const fn of this.listeners) fn(e);
        this.pump();
      }, () => {
        this.inFlight--;
        if (e.gen === gen) {
          e.state = FAILED; e.tries++; e.retryAt = now() + RETRY_MS * e.tries;
          for (const fn of this.listeners) fn(e);
        }
        this.pump();
      });
    }
  }
}

function closeImg(img: Img): void {
  if (typeof (img as ImageBitmap).close === 'function') (img as ImageBitmap).close();
}

class HttpError extends Error {}

async function decode(url: string): Promise<Img> {
  if (typeof createImageBitmap === 'function' && typeof fetch === 'function') {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new HttpError(String(r.status));
      const blob = await r.blob();
      return await createImageBitmap(blob);
    } catch (err) {
      if (err instanceof HttpError) throw err;
      // fetch refused (sandboxed page, file://) or no bitmap decode for this type: use an <img>
    }
  }
  return new Promise<Img>((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (typeof img.decode === 'function') img.decode().then(() => resolve(img), () => resolve(img));
      else resolve(img);
    };
    img.onerror = () => reject(new Error('load ' + url));
    img.src = url;
  });
}
