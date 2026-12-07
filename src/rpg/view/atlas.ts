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
  onReady: (() => void) | null = null;
  constructor(readonly base: string) {}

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
        const done = () => { entry.ok = true; this.waiting--; this.onReady?.(); };
        if (img.decode) img.decode().then(done, done); else done();
      };
      img.onerror = () => { entry.failed = true; this.waiting--; this.onReady?.(); };
      img.src = this.base + url;
    }
    return e.ok ? e.img : null;
  }
  failed(url: string): boolean { return this.map.get(url)?.failed ?? false; }
  get pending(): number { return this.waiting; }
}

/** One reduced frame: canvas, rectangle, and the anchor inside it (whole pixels). */
export interface PF { c: HTMLCanvasElement; x: number; y: number; w: number; h: number; ax: number; ay: number }

/** A canvas of at least w x h. `gpu`: at least 256 x 256, so the browser keeps it as a GPU texture (Chrome keeps
 *  small canvases in memory and uploads them again on every draw, which is slow for sprite sources). */
export function makeCanvas(w: number, h: number, gpu = false): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const m = gpu ? 256 : 1;
  c.width = Math.max(m, Math.ceil(w)); c.height = Math.max(m, Math.ceil(h));
  return c;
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
    src = c; f *= 0.5; w = nw; h = nh;
  }
  return { src, f };
}

const PACK_W = 2048;

export interface SheetOpts {
  /** Also bake a white silhouette of every frame (hit flashes). */
  white?: boolean;
  /** A thin dark outline round every frame, `w` device px wide (separates a unit from the deck and from effects). */
  outline?: { w: number; color: string };
}

/** A frame list of one atlas reduced to scale k (device px per source px), packed into canvases. */
export class Sheet {
  frames: PF[] = [];
  white: PF[] | null = null;
  constructor(img: Src, list: readonly Frame[], k: number, opts: SheetOpts | boolean = {}) {
    const o: SheetOpts = typeof opts === 'boolean' ? { white: opts } : opts;
    const pad = o.outline ? Math.ceil(o.outline.w) + 1 : 0;
    const { src, f } = reduce(img, k);
    const e = k / f; // remaining scale on the reduced source
    // layout first
    const cells: { cw: number; ch: number; A: number; B: number; dx: number; dy: number; x: number; y: number; page: number }[] = [];
    let px = 0, py = 0, rowH = 0, page = 0;
    const pages: { w: number; h: number }[] = [{ w: 0, h: 0 }];
    for (const fr of list) {
      const [, , w, h, ax, ay] = fr;
      const A = Math.ceil(ax * k) + 1 + pad, B = Math.ceil(ay * k) + 1 + pad;
      const dx = A - ax * k, dy = B - ay * k;
      const cw = Math.max(1, Math.ceil(dx + w * k) + 1 + pad), ch = Math.max(1, Math.ceil(dy + h * k) + 1 + pad);
      if (px + cw > PACK_W) { px = 0; py += rowH + 1; rowH = 0; }
      if (py + ch > PACK_W) { page++; pages.push({ w: 0, h: 0 }); px = 0; py = 0; rowH = 0; }
      cells.push({ cw, ch, A, B, dx, dy, x: px, y: py, page });
      pages[page].w = Math.max(pages[page].w, px + cw); pages[page].h = Math.max(pages[page].h, py + ch);
      px += cw + 1; rowH = Math.max(rowH, ch);
    }
    let canv = pages.map((p) => makeCanvas(p.w, p.h, true));
    const gs = canv.map(ctx2d);
    list.forEach((fr, i) => {
      const c = cells[i];
      const [sx, sy, w, h] = fr;
      if (w > 1 || h > 1) gs[c.page].drawImage(src, sx * f, sy * f, w * f, h * f, c.x + c.dx, c.y + c.dy, w * f * e, h * f * e);
    });
    if (o.white) {
      const wc = canv.map((c) => { const n = makeCanvas(c.width, c.height, true); const g = n.getContext('2d')!; g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, n.width, n.height); return n; });
      this.white = cells.map((c) => ({ c: wc[c.page], x: c.x, y: c.y, w: c.cw, h: c.ch, ax: c.A, ay: c.B }));
    }
    if (o.outline) {
      const ow = o.outline.w, col = o.outline.color;
      canv = canv.map((c) => {
        const sil = makeCanvas(c.width, c.height, true), sg = sil.getContext('2d')!;
        sg.drawImage(c, 0, 0); sg.globalCompositeOperation = 'source-in'; sg.fillStyle = col; sg.fillRect(0, 0, sil.width, sil.height);
        const n = makeCanvas(c.width, c.height, true), g = n.getContext('2d')!;
        for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.drawImage(sil, Math.cos(a) * ow, Math.sin(a) * ow); }
        g.drawImage(c, 0, 0);
        return n;
      });
    }
    for (const c of cells) this.frames.push({ c: canv[c.page], x: c.x, y: c.y, w: c.cw, h: c.ch, ax: c.A, ay: c.B });
  }
}

/** Blit a reduced frame with its anchor at (gx, gy), whole device pixels. */
export function blit(g: CanvasRenderingContext2D, p: PF, gx: number, gy: number): void {
  g.drawImage(p.c, p.x, p.y, p.w, p.h, Math.round(gx) - p.ax, Math.round(gy) - p.ay, p.w, p.h);
}
