// Pictures for the richer effects (the effects setting "Richer"), made once and drawn with plain blits, most of them
// additively: the towers' light strips taken from their own art and blurred, soft tower shadows, enemies' shadows
// with a soft contact shadow baked in, a tracer picture per colour (its soft halo, its three bands and a small hot
// head in one picture, so a shot is one draw instead of three strokes), and a soft line per colour (the halo of
// instant lines). Everything is packed into a few large canvases (Chrome uploads a small canvas again on every draw).
// The tint pictures do not depend on the tile size (they are stretched); the others are made per tile size and
// dropped with it (Pages.clear).
import type { Frame } from '../../art/manifest';
import { makeCanvas, type PF } from './atlas';
import { TINT_LIST, type Tint } from './palette';
import type { Spr } from './sprites';

const TAU = Math.PI * 2;

/* ------------------------------------------------------------------ packing */

interface Page { c: HTMLCanvasElement; g: CanvasRenderingContext2D; shelves: { y: number; h: number; x: number }[]; bottom: number }

/** A shelf packer onto square canvases kept on the graphics chip. A slot keeps 2 px of empty border so that a
 *  filtered draw never takes in a neighbour's pixels. */
export class Pages {
  pages: Page[] = [];
  /** Pixels handed out (for the read-out). */
  pixels = 0;
  /** `shared`: pages of a cache that outlives a view (no view empties them when it goes). */
  constructor(readonly size = 1024, private readonly shared = false) {}

  /** A free rectangle of w x h (whole px): its page and top left corner. */
  alloc(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D; x: number; y: number } {
    w = Math.max(1, Math.ceil(w)); h = Math.max(1, Math.ceil(h));
    const W = w + 4, H = h + 4, P = this.size;
    if (W > P || H > P) {
      // larger than a page: a canvas of its own
      const c = makeCanvas(W, H, true, this.shared), g = c.getContext('2d')!;
      this.pixels += w * h;
      return { c, g, x: 2, y: 2 };
    }
    for (const p of this.pages) {
      for (const s of p.shelves) {
        if (H <= s.h && H >= s.h * 0.6 && s.x + W <= P) { const x = s.x; s.x += W; this.pixels += w * h; return { c: p.c, g: p.g, x: x + 2, y: s.y + 2 }; }
      }
      if (p.bottom + H <= P) {
        p.shelves.push({ y: p.bottom, h: H, x: W });
        const y = p.bottom;
        p.bottom += H;
        this.pixels += w * h;
        return { c: p.c, g: p.g, x: 2, y: y + 2 };
      }
    }
    const c = makeCanvas(P, P, true, this.shared), g = c.getContext('2d')!;
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    this.pages.push({ c, g, shelves: [{ y: 0, h: H, x: W }], bottom: H });
    this.pixels += w * h;
    return { c, g, x: 2, y: 2 };
  }

  /** Copies a canvas region in; its anchor kept. */
  add(src: CanvasImageSource, sx: number, sy: number, w: number, h: number, ax: number, ay: number): PF {
    const s = this.alloc(w, h);
    s.g.drawImage(src, sx, sy, w, h, s.x, s.y, w, h);
    return { c: s.c, x: s.x, y: s.y, w, h, ax, ay };
  }

  clear(): void { for (const p of this.pages) { p.c.width = 1; p.c.height = 1; } this.pages = []; this.pixels = 0; }
}

function scratch(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  return { c, g };
}

/* ------------------------------------------------------------------ the towers' light strips */

/** Keeps a pixel's alpha only where the art is bright and strongly coloured (the orange, cyan and purple lights of the
 *  towers), as the test page's richer drawing does: RGBA bytes, changed in place. */
export function lightMask(d: Uint8ClampedArray | number[]): void {
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const sat = mx > 0 ? (mx - mn) / mx : 0;
    const keep = a > 80 && mx > 170 && sat > 0.45 ? Math.min(1, ((mx - 170) / 60) * ((sat - 0.45) / 0.3)) : 0;
    d[i + 3] = Math.round(a * Math.min(1, keep));
  }
}

/** Light strips are kept at this fraction of their size (1: full size; half size loses the sharp core of the thin strips, which is what makes them read as lit). */
export const LIGHT_K = 1;
/** A shadow reduced to a fifth (as the test page keeps its soft shadows), cut to its content with room for the
 *  blur: drawn SOFT_K times larger, it is the soft shadow. Its anchor is in its own (small) pixels (not whole). */
export const SOFT_K = 5;

/** Copies a picture (w x h at sx, sy of src) 1:1 to (x, y) of g, and repeats its outer pixels into one pixel of the
 *  empty border round it (sides and corners), so that a turned draw of the packed picture filters at its edges as
 *  it would from a canvas of its own (which repeats its edge pixels), not against the border's emptiness. */
function packEdged(g: CanvasRenderingContext2D, src: HTMLCanvasElement, sx: number, sy: number, w: number, h: number, x: number, y: number): void {
  g.drawImage(src, sx, sy, w, h, x, y, w, h);
  const r = sx + w - 1, b = sy + h - 1;
  g.drawImage(src, sx, sy, w, 1, x, y - 1, w, 1); g.drawImage(src, sx, b, w, 1, x, y + h, w, 1);
  g.drawImage(src, sx, sy, 1, h, x - 1, y, 1, h); g.drawImage(src, r, sy, 1, h, x + w, y, 1, h);
  g.drawImage(src, sx, sy, 1, 1, x - 1, y - 1, 1, 1); g.drawImage(src, r, sy, 1, 1, x + w, y - 1, 1, 1);
  g.drawImage(src, sx, b, 1, 1, x - 1, y + h, 1, 1); g.drawImage(src, r, b, 1, 1, x + w, y + h, 1, 1);
}

/* ------------------------------------------------------------------ making the towers' pictures, art by art
 * The light strips of a head (with its hardware over it) or of a base, and the small soft shadows, are made from
 * the art's own pixels, which needs them on the processor. A phone that is asked to read a picture back from its
 * graphics chip stalls for tens of milliseconds (it finishes everything it was sent first), whatever the size of
 * what is read; and a read in the middle of a frame, with the frame's drawing half sent, waits the longest.
 * So nothing is read back from the graphics chip. A light art's facings (all 16 of a head with its hardware, or a
 * base) are drawn from the loaded images themselves onto a processor side canvas, at the scale and place its sheet
 * draws them (each image reduced once first, as a sheet reduces it). From there everything is processor side: the
 * art is read once, every facing is masked and blurred on reused scratch canvases, the results are read from one
 * canvas, and each picture goes to the graphics chip as one small upload into Pages. A shadow's small picture
 * needs no pixels at all: its sheet's frame is reduced to a fifth on the graphics chip itself.
 * And nothing is made in the middle of a frame. All making happens at the start of a frame, before the board's
 * drawing is sent, in small pieces (one facing drawn, one masked, one cut) under a small time budget. A picture
 * the board asks for and does not find goes first: a new tower has its glow and its soft shadow a few frames
 * late. */

/** What the making has cost since the layer began (the read-out). */
export interface MakeCounts {
  /** Pictures made (light strips, small shadows). */
  made: number;
  /** Pixel reads (getImageData), all on processor side canvases. */
  reads: number;
  /** Pictures copied from the graphics chip to the processor (the slow crossing on a phone): none. */
  copies: number;
  /** Scratch canvases created (reused after). */
  canvases: number;
  /** Made because the board asked (the frame after) / made ahead; asked for and not there yet (once a frame each). */
  now: number; ahead: number; late: number;
  /** Milliseconds spent: on drawing arts from their images and reading them, on facings, on cutting and packing. */
  msReady: number; msMake: number; msCut: number;
  /** The most milliseconds of making in one frame, the frames with any, and the frame the last waiting art was done. */
  worstMs: number; busyFrames: number; doneAt: number;
}

/** Where a facing's pixels come from: the loaded image, its frame there (x, y, w, h, anchor x, anchor y) and the
 *  scale its sheet draws it at (device px per source px). */
export interface FrameSrc { img: CanvasImageSource; fr: Frame; k: number }
/** The images a tower look's sheets were reduced from. */
export interface LookSrc { head: FrameSrc[]; hw: FrameSrc[] | null; base: FrameSrc | null; shadow: FrameSrc[] }
/** A tower look as the maker needs it. `src` none: a stand-in drawn with vectors, which gets no richer pictures. */
export interface LookArt { heads: readonly PF[]; hw: readonly PF[] | null; base: PF | null; shadows: readonly PF[]; src?: LookSrc | null }

/** A processor side scratch canvas, reused (resized as needed: a resize clears it as a new canvas would be). */
interface Scr { c: HTMLCanvasElement; g: CanvasRenderingContext2D }

/** One facing of an art: its reduced picture f (the size and anchor of what is made), the images drawn into it
 *  (a head, then its hardware over it), its place in the art's canvases. */
interface Cell { f: PF; srcs: FrameSrc[]; x: number; y: number; w: number; h: number; pad: number; drawn: boolean; made: boolean; asked: boolean; out: PF | null | undefined }

const LIGHT = 0, SHADOW = 1;
/** An art's making. */
interface Job {
  kind: typeof LIGHT | typeof SHADOW;
  cells: Cell[];
  W: number; H: number;
  /** Its facings drawn from their images, one by one (lights: with the hardware over the head; shadows: at a fifth,
   *  which is the shadow's small picture already). */
  comp: Scr | null;
  /** Lights: every facing as pixels (the one read of the art), masked facing by facing. */
  px: ImageData | null;
  /** Every facing's result before it is cut, for the one read (a shadow art: `comp` itself). */
  out: Scr | null;
  /** While its facings are drawn: each of its images reduced once onto a processor side canvas (by `f`). */
  atl: Map<CanvasImageSource, { s: Scr; f: number }> | null;
  drawnN: number; queued: boolean; hot: boolean;
}

const PACK = 2048;

export class Maker {
  readonly n: MakeCounts = { made: 0, reads: 0, copies: 0, canvases: 0, now: 0, ahead: 0, late: 0, msReady: 0, msMake: 0, msCut: 0, worstMs: 0, busyFrames: 0, doneAt: 0 };
  private light = new WeakMap<PF, { j: Job; i: number }>();
  private shadow = new WeakMap<PF, { j: Job; i: number }>();
  private queue: Job[] = [];
  /** Arts with a facing the board asked for and did not find: made first. */
  private hot: Job[] = [];
  private pool: Scr[] = [];
  private sa: Scr | null = null; private sq: Scr | null = null; private so: Scr | null = null; private sp: Scr | null = null;
  private frame = -1;
  /** Making in one frame: at most this many ms (at least one piece of work a frame is always done). */
  static STEP_MS = 3;

  constructor(private pages: Pages, private S: number, private note: (kind: string, px: number) => void = () => {}) {}

  /** Makes known a tower look's arts (its head with hardware, its base, its shadows), once: they are made into
   *  pictures over the next frames. A stand-in (no images) gets none. */
  look(L: LookArt): void {
    const s = L.src;
    if (!s) return;
    if (L.heads.length && !this.light.has(L.heads[0])) this.add(LIGHT, L.heads.map((f, i) => ({ f, srcs: s.hw && s.hw[i] ? [s.head[i], s.hw[i]] : [s.head[i]] })));
    if (L.base && s.base && !this.light.has(L.base)) this.add(LIGHT, [{ f: L.base, srcs: [s.base] }]);
    if (L.shadows.length && !this.shadow.has(L.shadows[0])) this.add(SHADOW, L.shadows.map((f, i) => ({ f, srcs: [s.shadow[i]] })));
  }

  /** A look no longer drawn (its tower grew, changed or went): its head's and shadows' arts not finished are given
   *  up (made again if the look is made known again). */
  drop(heads: readonly PF[], shadows: readonly PF[]): void {
    for (const [m, list] of [[this.light, heads], [this.shadow, shadows]] as const) {
      const j = list.length ? m.get(list[0])?.j : undefined;
      if (!j || !j.queued) continue;
      for (const c of j.cells) m.delete(c.f);
      this.free(j);
    }
  }

  /** The light strips of a head (with its hardware) or a base: null none (or a picture the maker does not know: a
   *  stand-in's), undefined not made yet. */
  lightOf(f: PF): PF | null | undefined {
    const e = this.light.get(f);
    return e ? this.want(e.j, e.i) : null;
  }
  /** A shadow's small picture: undefined while not made (or not known: the board draws the plain shadow). */
  shadowOf(p: PF): PF | null | undefined {
    const e = this.shadow.get(p);
    return e ? this.want(e.j, e.i) : undefined;
  }

  /** At the start of a frame, before the board's drawing: the facings the board asked for, then the arts waiting,
   *  piece by piece under STEP_MS. */
  step(frame: number): void {
    this.frame = frame;
    if (!this.queue.length) return;
    const t0 = performance.now();
    let did = 0;
    const more = (): boolean => did === 0 || performance.now() - t0 < Maker.STEP_MS;
    while (this.hot.length && more()) {
      const j = this.hot[0];
      if (!j.queued || !this.advance(j, true)) { j.hot = false; this.hot.shift(); continue; }
      did++;
    }
    while (this.queue.length && more()) { this.advance(this.queue[0], false); did++; }
    if (!this.queue.length) this.n.doneAt = this.frame;
    const ms = performance.now() - t0;
    if (did) { this.n.busyFrames++; if (ms > this.n.worstMs) this.n.worstMs = ms; }
  }

  /** Arts still to make. */
  get waiting(): number { return this.queue.length; }
  /** The arts in the making and the pixels their processor side canvases hold now. */
  get started(): { arts: number; px: number } {
    let arts = 0, px = 0;
    for (const j of this.queue) {
      const n = (j.comp ? 1 : 0) + (j.px ? 1 : 0) + (j.out && j.out !== j.comp ? 1 : 0);
      if (n || j.atl) arts++;
      px += j.W * j.H * n;
      if (j.atl) for (const a of j.atl.values()) px += a.s.c.width * a.s.c.height;
    }
    return { arts, px };
  }

  /** Drops everything (a new tile size). */
  clear(S: number): void {
    this.S = S;
    for (const j of this.queue.slice()) this.free(j);
    this.queue = []; this.hot = [];
    this.light = new WeakMap(); this.shadow = new WeakMap();
  }

  private add(kind: Job['kind'], list: { f: PF; srcs: FrameSrc[] }[]): void {
    const S = this.S;
    const cells: Cell[] = [];
    let x = 0, y = 0, row = 0, W = 1, H = 1;
    for (const { f, srcs } of list) {
      let w: number, h: number, pad: number;
      if (kind === LIGHT) { pad = Math.max(2, Math.round(S * 0.05)); w = f.w + pad * 2; h = f.h + pad * 2; }
      else { pad = 2; w = Math.max(1, Math.ceil(f.w / SOFT_K)) + pad * 2; h = Math.max(1, Math.ceil(f.h / SOFT_K)) + pad * 2; }
      if (x > 0 && x + w > PACK) { x = 0; y += row; row = 0; }
      cells.push({ f, srcs, x, y, w, h, pad, drawn: false, made: false, asked: false, out: undefined });
      x += w; row = Math.max(row, h); W = Math.max(W, x); H = Math.max(H, y + row);
    }
    const j: Job = { kind, cells, W, H, comp: null, px: null, out: null, atl: null, drawnN: 0, queued: true, hot: false };
    const m = kind === LIGHT ? this.light : this.shadow;
    cells.forEach((c, i) => { if (!m.has(c.f)) m.set(c.f, { j, i }); });
    this.queue.push(j);
  }

  /** Asked for by the board: there, or noted to be made first from the next frame's start. */
  private want(j: Job, i: number): PF | null | undefined {
    const c = j.cells[i];
    if (c.out !== undefined) return c.out;
    c.asked = true;
    if (!j.hot && j.queued) { j.hot = true; this.hot.push(j); }
    this.n.late++;
    return undefined;
  }

  private scr(): Scr {
    const s = this.pool.pop();
    if (s) return s;
    const c = document.createElement('canvas');
    c.width = 1; c.height = 1;
    this.n.canvases++;
    return { c, g: c.getContext('2d', { willReadFrequently: true })! };
  }
  /** The scratch canvas at exactly w x h, clear, its state as new. */
  private fit(s: Scr, w: number, h: number): CanvasRenderingContext2D {
    w = Math.max(1, Math.ceil(w)); h = Math.max(1, Math.ceil(h));
    const g = s.g;
    if (s.c.width !== w || s.c.height !== h) { s.c.width = w; s.c.height = h; }
    else { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    return g;
  }
  /** A scratch canvas given back: emptied (its memory goes) and kept for reuse. */
  private give(s: Scr | null): void {
    if (!s) return;
    s.c.width = 1; s.c.height = 1;
    if (this.pool.length < 8) this.pool.push(s);
  }

  /** One piece of an art's making; false when there is none (`asked`: only what the board asked for, which means
   *  the asked facings made and cut and all its facings drawn; the rest waits its turn in the queue). */
  private advance(j: Job, asked: boolean): boolean {
    if (j.kind === SHADOW) {
      // a shadow's small picture needs no pixels read: a piece each, the asked ones first
      const c = j.cells.find((q) => q.asked && q.out === undefined) ?? (asked ? undefined : j.cells.find((q) => q.out === undefined));
      if (!c) { if (asked) return false; this.free(j); return true; }
      this.shade(j, c);
      if (c.asked) this.n.now++; else this.n.ahead++;
      if (j.cells.every((q) => q.out !== undefined)) this.free(j);
      return true;
    }
    // what the board asked for: drawn, made and cut, first
    const a = j.cells.find((q) => q.asked && q.out === undefined);
    if (a) {
      if (!a.drawn) this.drawNext(j, a);
      else if (!a.made) this.make(j, a);
      else { this.cutOne(j, a); this.n.now++; if (j.cells.every((q) => q.out !== undefined)) this.free(j); }
      return true;
    }
    // then the rest of its facings drawn from its images (whose reduced copies can go after)
    if (j.drawnN < j.cells.length) { this.drawNext(j, j.cells.find((q) => !q.drawn)!); return true; }
    if (asked) return false;
    // the rest: the art read once, then facing by facing, then all cut at once
    const c = j.cells.find((q) => !q.made);
    if (!c) this.finish(j);
    else if (!j.px) this.read(j);
    else { this.make(j, c); this.n.ahead++; }
    return true;
  }
  /** One piece towards a facing drawn: an image of the art reduced, or the facing itself. */
  private drawNext(j: Job, c: Cell): void {
    const miss = c.srcs.find((s) => !j.atl?.has(s.img));
    if (miss) { this.atlas(j, miss); return; }
    this.draw(j, c);
    if (++j.drawnN === j.cells.length) this.dropAtlases(j);
  }

  /** An image of the art reduced once onto a processor side canvas, as a sheet reduces it: halved while the
   *  remaining scale is below a half (at least copied: every facing is then drawn from a canvas, not from a part of
   *  the image, which some browsers decode again for every part). */
  private atlas(j: Job, src: FrameSrc): void {
    const t0 = performance.now();
    const img = src.img as { width: number; height: number } & CanvasImageSource;
    const k = src.k;
    let cur: CanvasImageSource = img, w = img.width, h = img.height, f = 1, held: Scr | null = null;
    do {
      const down = k / f < 0.5 && w > 64 && h > 64;
      const nw = down ? Math.ceil(w / 2) : w, nh = down ? Math.ceil(h / 2) : h;
      const s = this.scr(), g = this.fit(s, nw, nh);
      g.imageSmoothingQuality = 'low';
      if (down) g.drawImage(cur, 0, 0, w, h, 0, 0, w / 2, h / 2); else g.drawImage(cur, 0, 0);
      this.give(held);
      held = s; cur = s.c; w = nw; h = nh;
      if (down) f *= 0.5;
    } while (k / f < 0.5 && w > 64 && h > 64);
    (j.atl ??= new Map()).set(src.img, { s: held, f });
    this.n.msReady += performance.now() - t0;
  }
  private dropAtlases(j: Job): void {
    if (j.atl) for (const a of j.atl.values()) this.give(a.s);
    j.atl = null;
  }

  /** One facing drawn from its images' reduced copies onto the art's processor side canvas, at the sheet's own scale
   *  and place (the head, its hardware over it, each anchor on the cell's). */
  private draw(j: Job, c: Cell): void {
    const t0 = performance.now();
    if (!j.comp) { j.comp = this.scr(); this.fit(j.comp, j.W, j.H); }
    const g = j.comp.g;
    // in its own rectangle, cut to it as a canvas of its own would cut it
    g.save(); g.beginPath(); g.rect(c.x, c.y, c.w, c.h); g.clip();
    const f = c.f, p = c.pad;
    for (const s of c.srcs) {
      const fr = s.fr, a = j.atl!.get(s.img)!;
      if (fr[2] <= 1 && fr[3] <= 1) continue;
      g.drawImage(a.s.c, fr[0] * a.f, fr[1] * a.f, fr[2] * a.f, fr[3] * a.f, c.x + p + f.ax - fr[4] * s.k, c.y + p + f.ay - fr[5] * s.k, fr[2] * s.k, fr[3] * s.k);
    }
    g.restore();
    c.drawn = true;
    this.n.msReady += performance.now() - t0;
  }

  /** A shadow's small picture: its sheet's frame at a fifth, on the graphics chip from first to last (no pixel is
   *  read, so it is not cut to its content: the frame is nearly that already). The frame goes onto a canvas of its
   *  own first: reduced straight from the sheet it would take in its neighbours there. */
  private shade(j: Job, c: Cell): void {
    const t0 = performance.now();
    const p = c.f, k = SOFT_K, pad = c.pad;
    let one = this.one;
    if (!one || one.width < p.w || one.height < p.h) {
      if (one) { one.width = 1; one.height = 1; }
      one = this.one = makeCanvas(Math.max(p.w, one ? one.width : 0), Math.max(p.h, one ? one.height : 0), true);
      this.n.canvases++;
    }
    const og = one.getContext('2d')!;
    og.clearRect(0, 0, one.width, one.height);
    og.drawImage(p.c, p.x, p.y, p.w, p.h, 0, 0, p.w, p.h);
    const s = this.pages.alloc(c.w, c.h);
    s.g.drawImage(one, 0, 0, p.w, p.h, s.x + pad, s.y + pad, p.w / k, p.h / k);
    c.out = { c: s.c, x: s.x, y: s.y, w: c.w, h: c.h, ax: p.ax / k + pad, ay: p.ay / k + pad };
    c.drawn = c.made = true;
    this.note('soft shadows', c.w * c.h);
    this.n.made++;
    this.n.msCut += performance.now() - t0;
  }
  /** A canvas on the graphics chip for one shadow frame at a time. */
  private one: HTMLCanvasElement | null = null;

  /** The art read, once (every facing drawn): its pixels, to mask facing by facing. */
  private read(j: Job): void {
    const t0 = performance.now();
    j.px = j.comp!.g.getImageData(0, 0, j.W, j.H);
    this.n.reads++;
    this.give(j.comp); j.comp = null;
    this.n.msReady += performance.now() - t0;
  }

  /** One facing's light strips made into the art's result canvas (not yet cut): from the art's pixels, or, asked
   *  for before the art was read, from a read of its own rectangle. */
  private make(j: Job, c: Cell): void {
    const t0 = performance.now();
    const w = c.w, h = c.h;
    if (!j.out) { j.out = this.scr(); this.fit(j.out, j.W, j.H); }
    const O = j.out.g;
    const sa = (this.sa ??= this.scr());
    const a = this.fit(sa, w, h);
    // the bright coloured pixels (masked in this facing's rectangle only)
    if (j.px) {
      const px = j.px, d = px.data, W = j.W;
      for (let y = 0; y < h; y++) { const r = ((c.y + y) * W + c.x) * 4; lightMask(d.subarray(r, r + w * 4)); }
      a.putImageData(px, -c.x, -c.y, c.x, c.y, w, h);
    } else {
      const id = j.comp!.g.getImageData(c.x, c.y, w, h);
      this.n.reads++;
      lightMask(id.data);
      a.putImageData(id, 0, 0);
    }
    // the blur: the mask shrunk to a quarter and stretched back (twice) under the sharp mask
    const sq = (this.sq ??= this.scr()), so = (this.so ??= this.scr());
    const qw = Math.max(1, Math.round(w / 4)), qh = Math.max(1, Math.round(h / 4));
    this.fit(sq, qw, qh).drawImage(sa.c, 0, 0, qw, qh);
    const o = this.fit(so, w, h);
    o.drawImage(sq.c, 0, 0, w, h); o.drawImage(sq.c, 0, 0, w, h);
    o.globalAlpha = 0.9; o.drawImage(sa.c, 0, 0);
    O.drawImage(so.c, 0, 0, w, h, c.x, c.y, w, h);
    c.made = true;
    this.n.msMake += performance.now() - t0;
  }

  /** One made facing read, cut and packed now (the board asked for it). */
  private cutOne(j: Job, c: Cell): void {
    const d = j.out!.g.getImageData(c.x, c.y, c.w, c.h).data;
    this.n.reads++;
    this.cut(j, c, d, c.w, c.x, c.y);
  }

  /** A made facing cut to its content and packed into the pages (d: pixels of a dw wide area at ox, oy of the art). */
  private cut(j: Job, c: Cell, d: Uint8ClampedArray, dw: number, ox: number, oy: number): void {
    const t0 = performance.now();
    const w = c.w, h = c.h, src = j.out!.c;
    const lim = j.kind === LIGHT ? 3 : 2;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) {
      const r = ((c.y - oy + y) * dw + (c.x - ox)) * 4;
      for (let x = 0; x < w; x++) if (d[r + x * 4 + 3] > lim) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    const f = c.f, pad = c.pad;
    let out: PF | null;
    if (j.kind === LIGHT) {
      if (x1 < 0) out = null;
      else {
        const K = LIGHT_K, cw = x1 - x0 + 1, ch = y1 - y0 + 1, rw = Math.ceil(cw / K), rh = Math.ceil(ch / K);
        const s = this.pages.alloc(rw, rh);
        if (K === 1) {
          // with its edge pixels repeated round it, put together on the processor side: one small upload
          const sp = (this.sp ??= this.scr());
          packEdged(this.fit(sp, cw + 2, ch + 2), src, c.x + x0, c.y + y0, cw, ch, 1, 1);
          s.g.drawImage(sp.c, 0, 0, cw + 2, ch + 2, s.x - 1, s.y - 1, cw + 2, ch + 2);
        } else s.g.drawImage(src, c.x + x0, c.y + y0, cw, ch, s.x, s.y, cw / K, ch / K);
        out = { c: s.c, x: s.x, y: s.y, w: rw, h: rh, ax: (f.ax + pad - x0) / K, ay: (f.ay + pad - y0) / K };
        this.note('lights', rw * rh);
      }
    } else {
      const k = SOFT_K;
      if (x1 < 0) { x0 = 0; y0 = 0; x1 = 0; y1 = 0; }
      x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
      out = this.pages.add(src, c.x + x0, c.y + y0, x1 - x0 + 1, y1 - y0 + 1, f.ax / k + pad - x0, f.ay / k + pad - y0);
      this.note('soft shadows', (x1 - x0 + 1) * (y1 - y0 + 1));
    }
    c.out = out;
    this.n.made++;
    this.n.msCut += performance.now() - t0;
  }

  /** Every facing made: the ones not yet cut are read in one go and cut; the art's canvases go. */
  private finish(j: Job): void {
    const rest = j.cells.filter((c) => c.out === undefined);
    if (rest.length && j.out) {
      let x0 = Infinity, y0 = Infinity, x1 = 0, y1 = 0;
      for (const c of rest) { x0 = Math.min(x0, c.x); y0 = Math.min(y0, c.y); x1 = Math.max(x1, c.x + c.w); y1 = Math.max(y1, c.y + c.h); }
      const d = j.out.g.getImageData(x0, y0, x1 - x0, y1 - y0).data;
      this.n.reads++;
      for (const c of rest) this.cut(j, c, d, x1 - x0, x0, y0);
    }
    this.free(j);
  }

  private free(j: Job): void {
    this.dropAtlases(j);
    if (j.out && j.out !== j.comp) this.give(j.out);
    this.give(j.comp); j.comp = null; j.out = null; j.px = null;
    if (j.queued) { const k = this.queue.indexOf(j); if (k >= 0) this.queue.splice(k, 1); j.queued = false; }
  }
}

/** An enemy's shadow with a soft contact shadow under its feet baked in (one picture, one draw): the blob of radius
 *  R at (dx, dy) from the anchor, at alpha 0.55, under the shadow. */
export function contactShadowOf(pages: Pages, p: PF, blob: Spr, R: number, dx: number, dy: number): PF {
  const bx0 = Math.floor(dx - R) - 1, by0 = Math.floor(dy - R) - 1, bx1 = Math.ceil(dx + R) + 1, by1 = Math.ceil(dy + R) + 1;
  const x0 = Math.min(-p.ax, bx0), y0 = Math.min(-p.ay, by0), x1 = Math.max(p.w - p.ax, bx1), y1 = Math.max(p.h - p.ay, by1);
  const w = x1 - x0, h = y1 - y0;
  const o = pages.alloc(w, h);
  const g = o.g;
  g.clearRect(o.x, o.y, w, h);
  const ax = -x0, ay = -y0;
  g.globalAlpha = 0.55;
  const d = (R / blob.r) * blob.d;
  g.drawImage(blob.c, 0, 0, blob.d, blob.d, o.x + ax + dx - d / 2, o.y + ay + dy - d / 2, d, d);
  g.globalAlpha = 1;
  g.drawImage(p.c, p.x, p.y, p.w, p.h, o.x + ax - p.ax, o.y + ay - p.ay, p.w, p.h);
  return { c: o.c, x: o.x, y: o.y, w, h, ax, ay };
}

/* ------------------------------------------------------------------ tint pictures (any tile size) */

/** The tracer picture's geometry: px per shot width (w), the length it is made for (in w), and the stretch of the
 *  picture along the shot from the head (u = 0) to the tail (u = 1, the shot's length): it starts TR_U0 ahead of
 *  the head and ends at TR_U1 (the halo trails 1.6 lengths, as the test page's). Across: TR_HALF widths each side. */
export const TR_PX = 6, TR_RATIO = 15, TR_U0 = -0.12, TR_U1 = 1.62, TR_HALF = 8;
const TR_PPL = TR_PX * TR_RATIO;
export const TR_W = Math.ceil((TR_U1 - TR_U0) * TR_PPL), TR_H = TR_HALF * 2 * TR_PX;
/** The head's place in the tracer picture (px). */
export const TR_X0 = -TR_U0 * TR_PPL, TR_Y0 = TR_H / 2;

/** The soft line picture: SL_W x SL_H, a soft falloff across whose drawn core (the width asked for) is SL_CORE px. */
export const SL_W = 64, SL_H = 32, SL_CORE = 12;

function rgba(h: string, a: number): string {
  const n = parseInt(h.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** The halo's strength across a soft line, d from -1 to 1 over the picture's height (the test page's soft line). */
export function softAcross(d: number): number { return Math.exp(-d * d * 4.5); }

/** Made once per colour, packed in one page (pictures that do not depend on the tile size). */
class TintPics {
  // (shared by every view: see tintPics)
  private pages = new Pages(1024, true);
  private tracers: (PF | null)[] = TINT_LIST.map(() => null);
  private softs: (PF | null)[] = TINT_LIST.map(() => null);

  /** A shot's whole look in one picture: halo, the deep, main and core bands, a small hot head. */
  tracer(t: Tint): PF {
    const k = t.g;
    let p = this.tracers[k];
    if (p) return p;
    const W = TR_W, H = TR_H, X0 = TR_X0, Y0 = TR_Y0, w = TR_PX, L = TR_PPL;
    const s = scratch(W, H);
    // the halo: 0.35 of the deep colour, a soft falloff across 9.3 widths each side (the test page's soft line, w x 7
    // over its 12 px core), from just ahead of the head to 1.6 lengths behind, its ends eased
    const id = s.g.createImageData(W, H), d = id.data;
    const n = parseInt(t.deep.slice(1), 16), cr = (n >> 16) & 255, cg = (n >> 8) & 255, cb = n & 255;
    const head = X0 - w, tail = X0 + L * 1.6;
    for (let x = 0; x < W; x++) {
      const px = x + 0.5;
      const along = px < head ? 0 : px > tail ? 0 : Math.min(1, (px - head) / (w * 1.5)) * Math.min(1, (tail - px) / (L * 0.35));
      if (along <= 0) continue;
      for (let y = 0; y < H; y++) {
        const dd = (y + 0.5 - Y0) / (w * 9.33);
        const a = 0.35 * softAcross(dd) * along;
        const i = (y * W + x) * 4;
        d[i] = cr; d[i + 1] = cg; d[i + 2] = cb; d[i + 3] = Math.round(a * 255);
      }
    }
    s.g.putImageData(id, 0, 0);
    // the bands, added (as the strokes add on the board): deep 3.2 widths over the whole length, main 1.4 over 0.7,
    // core 0.7 over 0.35, round ends
    s.g.globalCompositeOperation = 'lighter';
    s.g.lineCap = 'round';
    const band = (col: string, a: number, lw: number, u: number): void => {
      s.g.globalAlpha = a; s.g.strokeStyle = col; s.g.lineWidth = lw * w;
      s.g.beginPath(); s.g.moveTo(X0, Y0); s.g.lineTo(X0 + L * u, Y0); s.g.stroke();
    };
    band(t.deep, 0.4, 3.2, 1);
    band(t.main, 0.95, 1.4, 0.7);
    band(t.core, 1, 0.7, 0.35);
    // a small hot head (the test page's glow on every round, 0.09 tile: 3.2 widths)
    const gr = s.g.createRadialGradient(X0, Y0, 0, X0, Y0, w * 3.2);
    gr.addColorStop(0, rgba(t.core, 0.7)); gr.addColorStop(0.12, rgba(t.core, 0.63)); gr.addColorStop(0.3, rgba(t.main, 0.38));
    gr.addColorStop(0.6, rgba(t.deep, 0.12)); gr.addColorStop(1, rgba(t.deep, 0));
    s.g.globalAlpha = 1; s.g.fillStyle = gr;
    s.g.beginPath(); s.g.arc(X0, Y0, w * 3.2, 0, TAU); s.g.fill();
    p = this.pages.add(s.c, 0, 0, W, H, X0, Y0);
    this.tracers[k] = p;
    return p;
  }

  /** A soft line of the colour's deep tone: uniform along (its ends eased over 4 px), a soft falloff across. */
  soft(t: Tint): PF {
    const k = t.g;
    let p = this.softs[k];
    if (p) return p;
    const s = scratch(SL_W, SL_H);
    const id = s.g.createImageData(SL_W, SL_H), d = id.data;
    const n = parseInt(t.deep.slice(1), 16), cr = (n >> 16) & 255, cg = (n >> 8) & 255, cb = n & 255;
    for (let y = 0; y < SL_H; y++) {
      const a = softAcross((y + 0.5 - SL_H / 2) / (SL_H / 2));
      for (let x = 0; x < SL_W; x++) {
        const e = Math.min(1, (x + 0.5) / 4, (SL_W - x - 0.5) / 4);
        const i = (y * SL_W + x) * 4;
        d[i] = cr; d[i + 1] = cg; d[i + 2] = cb; d[i + 3] = Math.round(a * e * 255);
      }
    }
    s.g.putImageData(id, 0, 0);
    p = this.pages.add(s.c, 0, 0, SL_W, SL_H, 0, SL_H / 2);
    this.softs[k] = p;
    return p;
  }
}

let tints: TintPics | null = null;
export function tintPics(): TintPics { return (tints ??= new TintPics()); }

/* ------------------------------------------------------------------ drawing stretched pictures */

/** Draws picture p with its own pixel (px, py) mapped by the affine map (a, b, c, d, e, f) after the context's
 *  current transform `base` (read once per pass with getTransform), then puts `base` back. */
export function drawMapped(g: CanvasRenderingContext2D, base: DOMMatrix, p: PF, a: number, b: number, c: number, d: number, e: number, f: number): void {
  const A = base.a, B = base.b, C = base.c, D = base.d, E = base.e, F = base.f;
  g.setTransform(A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F);
  g.drawImage(p.c, p.x, p.y, p.w, p.h, 0, 0, p.w, p.h);
  g.setTransform(A, B, C, D, E, F);
}

/** A tracer: head at (X, Y) heading (ca, sa) on the screen, `len` long and `w` wide (device px). */
export function drawTracer(g: CanvasRenderingContext2D, base: DOMMatrix, t: Tint, X: number, Y: number, ca: number, sa: number, len: number, w: number): void {
  const p = tintPics().tracer(t);
  const sL = Math.max(len, w) / TR_PPL, sW = w / TR_PX;
  // picture x runs back along the shot (head to tail), picture y across it
  const a = -ca * sL, b = -sa * sL, c = -sa * sW, d = ca * sW;
  drawMapped(g, base, p, a, b, c, d, X - a * TR_X0 - c * TR_Y0, Y - b * TR_X0 - d * TR_Y0);
}

/** A soft line from (X0, Y0) to (X1, Y1), `w` px wide at its core (the deep colour's halo of an instant line). */
export function drawSoftLine(g: CanvasRenderingContext2D, base: DOMMatrix, t: Tint, X0: number, Y0: number, X1: number, Y1: number, w: number): void {
  const dx = X1 - X0, dy = Y1 - Y0, L = Math.hypot(dx, dy);
  if (L < 0.5) return;
  const p = tintPics().soft(t);
  const ux = dx / L, uy = dy / L, sL = L / SL_W, sW = w / SL_CORE;
  const a = ux * sL, b = uy * sL, c = -uy * sW, d = ux * sW;
  drawMapped(g, base, p, a, b, c, d, X0 - c * (SL_H / 2), Y0 - d * (SL_H / 2));
}
