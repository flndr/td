// Images and pre-scaled frame sheets. Every atlas is drawn DOWN from its source (pillar 9): once per tile size
// each frame list is reduced with high-quality smoothing (halving step by step for large reductions) into
// packed canvases where every frame's anchor sits on a whole pixel, so a frame is then a 1:1 blit at a
// whole device pixel: sharp, cheap, and identical every frame.
import type { Frame } from '../../art/manifest';

export type Src = HTMLImageElement | HTMLCanvasElement;

/** Loads images once per URL; get() returns null until decoded. */
export class Images {
  private map = new Map<string, { img: HTMLImageElement; ok: boolean; failed: boolean }>();
  private waiting = 0;
  private listeners = new Set<() => void>();
  constructor(readonly base: string) {}

  /** The loader every view of one base address shares: a view that follows another (a new run, the test page's
   *  measured runs) finds the art already loaded, and draws no stand-ins while it would load again. */
  static shared(base: string): Images {
    let i = sharedLoaders.get(base);
    if (!i) { i = new Images(base); sharedLoaders.set(base, i); }
    return i;
  }
  /** Calls `f` whenever an image has arrived or failed; returns how to stop it. */
  listen(f: () => void): () => void { this.listeners.add(f); return () => { this.listeners.delete(f); }; }
  private tell(): void { for (const f of this.listeners) f(); }
  /** Images that failed are asked for again the next time (a new view after a bad connection). */
  retryFailed(): void { for (const [u, e] of this.map) if (e.failed) this.map.delete(u); }

  get(url: string): HTMLImageElement | null {
    let e = this.map.get(url);
    if (!e) {
      const img = new Image();
      img.decoding = 'async';
      const entry = { img, ok: false, failed: false };
      e = entry;
      this.map.set(url, entry);
      this.waiting++;
      img.onload = () => {
        const done = () => { entry.ok = true; this.waiting--; this.tell(); };
        if (img.decode) img.decode().then(done, done); else done();
      };
      img.onerror = () => { entry.failed = true; this.waiting--; this.tell(); };
      img.src = this.base + url;
    }
    return e.ok ? e.img : null;
  }
  /** Forgets an image (its decoded pixels can go): a boss atlas after its boss. */
  release(url: string): void {
    const e = this.map.get(url);
    if (!e) return;
    if (!e.ok && !e.failed) this.waiting--;
    e.img.onload = null; e.img.onerror = null; e.img.src = '';
    this.map.delete(url);
  }
  failed(url: string): boolean { return this.map.get(url)?.failed ?? false; }
  get pending(): number { return this.waiting; }
}
const sharedLoaders = new Map<string, Images>();

/** One reduced frame: canvas, rectangle, and the anchor inside it (whole pixels). */
export interface PF { c: HTMLCanvasElement; x: number; y: number; w: number; h: number; ax: number; ay: number }

/** A canvas of at least w x h. `gpu`: at least 256 x 256, so the browser keeps it as a GPU texture (Chrome keeps
 *  small canvases in memory and uploads them again on every draw, which is slow for sprite sources). */
export function makeCanvas(w: number, h: number, gpu = false, shared = false): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const m = gpu ? 256 : 1;
  c.width = Math.max(m, Math.ceil(w)); c.height = Math.max(m, Math.ceil(h));
  if (owner && !shared && typeof WeakRef !== 'undefined') {
    owner.refs.push(new WeakRef(c));
    // now and then the ones already collected leave the list
    if (++owner.n >= 512) { owner.n = 0; owner.refs = owner.refs.filter((r) => r.deref()); }
  }
  return c;
}

/* The canvases a view makes are its own. A browser gives a canvas's memory back only when it collects the element,
 * and Safari on a phone collects late: views that follow each other (a new run after a lost one, the test page's
 * measured runs) pile their pictures up, hundreds of megabytes each at 3 device pixels, until the phone closes the
 * page. So a view remembers the canvases made while it works (weakly: one it drops while it lives can still be
 * collected) and empties them when it goes. Caches shared between views make theirs `shared`, outside any view. */
interface Weak<T extends object> { deref(): T | undefined }
// (WeakRef: in every browser the game runs in; not in this project's TypeScript library list)
declare const WeakRef: (new <T extends object>(o: T) => Weak<T>) | undefined;
export interface Owned { refs: Weak<HTMLCanvasElement>[]; n: number }
let owner: Owned | null = null;
export function newOwned(): Owned { return { refs: [], n: 0 }; }
/** From now on new canvases belong to `o` (null: to nobody); returns whose they were, to put back after. */
export function canvasOwner(o: Owned | null): Owned | null { const was = owner; owner = o; return was; }
/** The pixels of the canvases of `o` alive now (the read-out). */
export function ownedPixels(o: Owned): number {
  let px = 0;
  for (const r of o.refs) { const c = r.deref(); if (c) px += c.width * c.height; }
  return px;
}
/** Empties every canvas of `o` still alive (1 x 1: its memory goes at once); returns the pixels given back. */
export function releaseOwned(o: Owned): number {
  let px = 0;
  for (const r of o.refs) {
    const c = r.deref();
    if (c && c.width * c.height > 1) { px += c.width * c.height; c.width = 1; c.height = 1; }
  }
  o.refs = []; o.n = 0;
  return px;
}

function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  return g;
}

/** Halves the image while the remaining scale is below 0.5: returns the reduced source and its factor. */
function reduce(img: Src, k: number): { src: Src; f: number } {
  let src: Src = img, f = 1;
  let w = img.width, h = img.height;
  while (k / f < 0.5 && w > 64 && h > 64) {
    const nw = Math.ceil(w / 2), nh = Math.ceil(h / 2);
    const c = makeCanvas(nw, nh);
    ctx2d(c).drawImage(src, 0, 0, w, h, 0, 0, w / 2, h / 2);
    // (the step before, a canvas of ours: its memory goes now, not when the browser collects it)
    if (src !== img) freeCanvas(src as HTMLCanvasElement);
    src = c; f *= 0.5; w = nw; h = nh;
  }
  return { src, f };
}

/** Gives a canvas's memory back at once (1 x 1): for pictures no longer drawn from. A browser frees a canvas only
 *  when it collects the element, and Safari on a phone collects late. */
export function freeCanvas(c: HTMLCanvasElement): void { if (c.width * c.height > 1) { c.width = 1; c.height = 1; } }

/** For checks: `wide` packs as before (rows as wide as a page), to compare the pictures of both packings. */
export const packing = { wide: false };

/** Where the cells of a sheet go: rows filled up to `limit` px wide, pages up to PACK_W high. */
function layOut(dims: readonly { cw: number; ch: number }[], limit: number): { at: { x: number; y: number; page: number }[]; pages: { w: number; h: number }[]; area: number } {
  const at: { x: number; y: number; page: number }[] = [];
  let px = 0, py = 0, rowH = 0, page = 0;
  const pages: { w: number; h: number }[] = [{ w: 0, h: 0 }];
  for (const { cw, ch } of dims) {
    if (px + cw > limit) { px = 0; py += rowH + 1; rowH = 0; }
    if (py + ch > PACK_W) { page++; pages.push({ w: 0, h: 0 }); px = 0; py = 0; rowH = 0; }
    at.push({ x: px, y: py, page });
    pages[page].w = Math.max(pages[page].w, px + cw); pages[page].h = Math.max(pages[page].h, py + ch);
    px += cw + 1; rowH = Math.max(rowH, ch);
  }
  // (a canvas is at least 256 x 256: makeCanvas)
  let area = 0;
  for (const p of pages) area += Math.max(256, p.w) * Math.max(256, p.h);
  return { at, pages, area };
}

/** The row width that packs the cells into the least canvas area. Rows as wide as a page leave a short last row
 *  (16 equal frames, 11 to a row: a third of the sheet empty); the same frames in even rows waste nothing. */
function bestLayout(dims: readonly { cw: number; ch: number }[]): ReturnType<typeof layOut> {
  let best = layOut(dims, PACK_W);
  if (packing.wide) return best;
  let sum = 0, widest = 1;
  for (const d of dims) { sum += d.cw + 1; if (d.cw > widest) widest = d.cw; }
  for (let rows = 2; rows <= 12 && rows <= dims.length; rows++) {
    const limit = Math.min(PACK_W, Math.max(widest, Math.ceil(sum / rows) + widest));
    const l = layOut(dims, limit);
    if (l.area < best.area) best = l;
    // (and as tight as the rows allow: the widest row of that layout)
    const tight = Math.min(PACK_W, Math.max(widest, Math.ceil(sum / rows)));
    const t = layOut(dims, tight);
    if (t.area < best.area) best = t;
  }
  return best;
}

const PACK_W = 2048;

export interface SheetOpts {
  /** Also bake a white silhouette of every frame (hit flashes). */
  white?: boolean;
  /** A thin dark outline round every frame, `w` device px wide (separates a unit from the deck and from effects). */
  outline?: { w: number; color: string };
  /** Outlines from the outermost in, each `w` device px from the body (tiers: a light line, two light lines). */
  rings?: { w: number; color: string }[];
  /** Keep the outline apart (Sheet.outline) instead of under each frame: a stack of sheets drawn over each other
   *  (a boss and its overlays) gets all its outlines first, then all its colour. */
  split?: boolean;
  /** A colour laid over the body at strength `a` (stand-ins borrowing another unit's art). */
  tint?: { color: string; a: number };
}

/** A frame list of one atlas reduced to scale k (device px per source px), packed into canvases. */
export class Sheet {
  frames: PF[] = [];
  white: PF[] | null = null;
  /** The outline alone (with `split`), else null. */
  outline: PF[] | null = null;
  constructor(img: Src, list: readonly Frame[], k: number, opts: SheetOpts | boolean = {}) {
    const o: SheetOpts = typeof opts === 'boolean' ? { white: opts } : opts;
    const pad = Math.max(o.outline ? Math.ceil(o.outline.w) + 1 : 0, o.rings ? Math.ceil(Math.max(...o.rings.map((r) => r.w))) + 1 : 0);
    const { src, f } = reduce(img, k);
    const e = k / f; // remaining scale on the reduced source
    // layout first: every frame's cell (its anchor on a whole pixel), then the rows that waste the least canvas
    const dims = list.map((fr) => {
      const [, , w, h, ax, ay] = fr;
      const A = Math.ceil(ax * k) + 1 + pad, B = Math.ceil(ay * k) + 1 + pad;
      const dx = A - ax * k, dy = B - ay * k;
      const cw = Math.max(1, Math.ceil(dx + w * k) + 1 + pad), ch = Math.max(1, Math.ceil(dy + h * k) + 1 + pad);
      return { cw, ch, A, B, dx, dy };
    });
    const lay = bestLayout(dims);
    const cells = dims.map((d, i) => ({ ...d, x: lay.at[i].x, y: lay.at[i].y, page: lay.at[i].page }));
    const pages = lay.pages;
    let canv = pages.map((p) => makeCanvas(p.w, p.h, true));
    const gs = canv.map(ctx2d);
    list.forEach((fr, i) => {
      const c = cells[i];
      const [sx, sy, w, h] = fr;
      if (w > 1 || h > 1) gs[c.page].drawImage(src, sx * f, sy * f, w * f, h * f, c.x + c.dx, c.y + c.dy, w * f * e, h * f * e);
    });
    if (o.tint && o.tint.a > 0) {
      for (const c of canv) { const g = c.getContext('2d')!; g.globalCompositeOperation = 'source-atop'; g.globalAlpha = o.tint.a; g.fillStyle = o.tint.color; g.fillRect(0, 0, c.width, c.height); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    }
    if (o.white) {
      const wc = canv.map((c) => { const n = makeCanvas(c.width, c.height, true); const g = n.getContext('2d')!; g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, n.width, n.height); return n; });
      this.white = cells.map((c) => ({ c: wc[c.page], x: c.x, y: c.y, w: c.cw, h: c.ch, ax: c.A, ay: c.B }));
    }
    const rings = o.rings ?? (o.outline ? [o.outline] : null);
    if (rings) {
      const outl = canv.map((c) => {
        const n = makeCanvas(c.width, c.height, true), g = n.getContext('2d')!;
        const sil = makeCanvas(c.width, c.height, true), sg = sil.getContext('2d')!;
        for (const r of rings) {
          sg.globalCompositeOperation = 'copy'; sg.drawImage(c, 0, 0);
          sg.globalCompositeOperation = 'source-in'; sg.fillStyle = r.color; sg.fillRect(0, 0, sil.width, sil.height);
          const steps = r.w > 2.5 ? 16 : 12;
          for (let i = 0; i < steps; i++) { const a = (i / steps) * Math.PI * 2; g.drawImage(sil, Math.cos(a) * r.w, Math.sin(a) * r.w); }
        }
        if (!o.split) g.drawImage(c, 0, 0);
        freeCanvas(sil);
        return n;
      });
      if (o.split) this.outline = cells.map((c) => ({ c: outl[c.page], x: c.x, y: c.y, w: c.cw, h: c.ch, ax: c.A, ay: c.B }));
      else { for (const c of canv) freeCanvas(c); canv = outl; }
    }
    // (the reduced source, a canvas of ours: done with)
    if (src !== img) freeCanvas(src as HTMLCanvasElement);
    for (const c of cells) this.frames.push({ c: canv[c.page], x: c.x, y: c.y, w: c.cw, h: c.ch, ax: c.A, ay: c.B });
  }
}

/** Blit a reduced frame with its anchor at (gx, gy), whole device pixels. */
export function blit(g: CanvasRenderingContext2D, p: PF, gx: number, gy: number): void {
  g.drawImage(p.c, p.x, p.y, p.w, p.h, Math.round(gx) - p.ax, Math.round(gy) - p.ay, p.w, p.h);
}
