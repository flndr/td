// The small toolkit drawing B is built from: pages of packed pictures (one GPU texture per page), and layers of
// pooled sprites drawn in order. Everything on the board is a sprite: the baked frames of towers and enemies, and
// for effects a few generated pictures (glows, a line, rings, a disc, a white square) stretched, turned and tinted.
// No Graphics, no filters, no render targets: one blend mode per layer, so the batcher draws a layer in as few
// calls as its textures allow (at most the device's texture units per call, 16 on an iPhone).
import { Container, Rectangle, Sprite, Texture, TextureSource } from 'pixi.js';
import type { PF } from '../../../view/atlas';

/** A picture on a page: its texture, its anchor (whole pixels inside the frame) and the scale it is drawn at. */
export interface PFrame { tex: Texture; ax: number; ay: number; w: number; h: number; s: number }

const PAGE = 2048;

interface Shelf { y: number; h: number; x: number }
interface Page { c: HTMLCanvasElement; g: CanvasRenderingContext2D; src: TextureSource; shelves: Shelf[]; bottom: number; dirty: boolean }

/** Shelf packer: copies reduced frames (1:1, already at their drawing size) into 2048 x 2048 pages. A frame goes on
 *  the first shelf of about its height with room left, else on a new shelf, else on a new page. */
export class Packer {
  pages: Page[] = [];
  /** Pixels copied in (for the read-out). */
  pixels = 0;
  constructor(readonly name: string) {}

  private place(w: number, h: number): { p: Page; x: number; y: number } {
    for (const p of this.pages) {
      for (const sh of p.shelves) {
        if (h <= sh.h && h >= sh.h * 0.7 && sh.x + w <= PAGE) { const x = sh.x; sh.x += w + 1; p.dirty = true; return { p, x, y: sh.y }; }
      }
      if (p.bottom + h <= PAGE) {
        const sh = { y: p.bottom, h, x: w + 1 };
        p.shelves.push(sh); p.bottom += h + 1; p.dirty = true;
        return { p, x: 0, y: sh.y };
      }
    }
    const c = document.createElement('canvas');
    c.width = PAGE; c.height = PAGE;
    const g = c.getContext('2d')!;
    const src = TextureSource.from(c);
    src.scaleMode = 'linear';
    const p: Page = { c, g, src, shelves: [{ y: 0, h, x: w + 1 }], bottom: h + 1, dirty: true };
    this.pages.push(p);
    return { p, x: 0, y: 0 };
  }

  /** Copies a canvas region in; returns its texture frame. */
  addRegion(c: CanvasImageSource, sx: number, sy: number, w: number, h: number): { tex: Texture; x: number; y: number } {
    w = Math.max(1, Math.ceil(w)); h = Math.max(1, Math.ceil(h));
    const { p, x, y } = this.place(w, h);
    p.g.drawImage(c, sx, sy, w, h, x, y, w, h);
    this.pixels += w * h;
    return { tex: new Texture({ source: p.src, frame: new Rectangle(x, y, w, h) }), x, y };
  }

  /** A reduced frame of the game's own Sheet (src/rpg/view/atlas.ts), copied pixel for pixel. */
  add(f: PF, s = 1): PFrame {
    const r = this.addRegion(f.c, f.x, f.y, f.w, f.h);
    return { tex: r.tex, ax: f.ax, ay: f.ay, w: f.w, h: f.h, s };
  }

  /** Uploads the pages that changed (call once a frame, before drawing). */
  flush(): void { for (const p of this.pages) if (p.dirty) { p.dirty = false; p.src.update(); } }

  get bytes(): number { return this.pages.length * PAGE * PAGE * 4; }

  destroy(): void {
    for (const p of this.pages) { p.src.destroy(); p.c.width = 1; p.c.height = 1; }
    this.pages = [];
  }
}

/** '#RRGGBB' to a number, cached. */
const colours = new Map<string, number>();
export function hexNum(h: string): number {
  let n = colours.get(h);
  if (n === undefined) { n = parseInt(h.slice(1), 16); colours.set(h, n); }
  return n;
}

export type Blend = 'normal' | 'add';

/** A layer of pooled sprites: begin(), then one call per picture in drawing order, then end(). */
export class Layer {
  readonly c = new Container();
  private pool: Sprite[] = [];
  n = 0;
  private shown = 0;
  constructor(readonly blend: Blend) { this.c.blendMode = blend; }
  begin(): void { this.n = 0; }
  end(): void {
    for (let i = this.n; i < this.shown; i++) this.pool[i].visible = false;
    this.shown = this.n;
  }
  /** The next sprite of the layer, with its texture, reset to no turn and no tint. */
  next(tex: Texture): Sprite {
    let s = this.pool[this.n];
    if (!s) { s = new Sprite(tex); s.blendMode = this.blend; this.c.addChild(s); this.pool.push(s); }
    else if (s.texture !== tex) s.texture = tex;
    if (!s.visible) s.visible = true;
    const q = s as unknown as { _turned?: boolean };
    if (q._turned) { s.skew.set(0, 0); q._turned = false; }
    this.n++;
    return s;
  }
  /** A packed frame with its anchor at (X, Y), whole pixels (as the 2D view blits). */
  img(f: PFrame, X: number, Y: number, alpha = 1, tint = 0xffffff): Sprite {
    const s = this.next(f.tex);
    s.anchor.set(0, 0); s.rotation = 0; s.scale.set(f.s, f.s);
    s.x = Math.round(X) - f.ax * f.s; s.y = Math.round(Y) - f.ay * f.s;
    s.alpha = alpha; s.tint = tint;
    return s;
  }
  /** A round picture (glow, halo, disc) centred at (X, Y) with radius rad; r0 = the picture's own radius. */
  round(f: PFrame, r0: number, X: number, Y: number, rad: number, alpha = 1, tint = 0xffffff, rot = 0): Sprite {
    const s = this.next(f.tex);
    const k = rad / r0;
    s.anchor.set(0.5, 0.5); s.rotation = rot; s.scale.set(k, k);
    s.x = X; s.y = Y; s.alpha = alpha; s.tint = tint;
    return s;
  }
  /** A stretched picture: (x, y) top left, w x h. */
  rect(f: PFrame, x: number, y: number, w: number, h: number, tint: number, alpha = 1): Sprite {
    const s = this.next(f.tex);
    s.anchor.set(0, 0); s.rotation = 0; s.scale.set(w / f.w, h / f.h);
    s.x = x; s.y = y; s.alpha = alpha; s.tint = tint;
    return s;
  }
  /** A line from (X0, Y0) to (X1, Y1), `w` px wide, from a line picture whose drawn core is `core` px tall. */
  line(f: PFrame, core: number, X0: number, Y0: number, X1: number, Y1: number, w: number, tint: number, alpha: number): Sprite | null {
    const dx = X1 - X0, dy = Y1 - Y0, L = Math.hypot(dx, dy);
    if (L < 0.5 || alpha <= 0.004) return null;
    const s = this.next(f.tex);
    s.anchor.set(0, 0.5); s.rotation = Math.atan2(dy, dx); s.scale.set(L / f.w, w / core);
    s.x = X0; s.y = Y0; s.alpha = alpha; s.tint = tint;
    return s;
  }
  /** An ellipse outline at (X, Y), radii rx, ry, from a ring picture of radius r0 and stroke `stroke`. */
  ring(f: PFrame, r0: number, X: number, Y: number, rx: number, ry: number, tint: number, alpha: number): Sprite {
    const s = this.next(f.tex);
    s.anchor.set(0.5, 0.5); s.rotation = 0; s.scale.set(rx / r0, ry / r0);
    s.x = X; s.y = Y; s.alpha = alpha; s.tint = tint;
    return s;
  }
}

/** Generated pictures for effects, drawn once into the effects page. */
export interface Gen { white: PFrame; line: PFrame; soft: PFrame; disc: PFrame; rings: PFrame[]; spark: PFrame }
/** Ring pictures: radius 60 px, strokes 3, 8 and 20 px (thin, middle, thick). */
export const RING_R = 60, RING_STROKE = [3, 8, 20] as const;
/** The line picture's drawn core (px of its 8 px height) and the soft line's (of 32). */
export const LINE_CORE = 5, SOFT_CORE = 12, DISC_R = 30;

export function makeGen(pk: Packer): Gen {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 160;
  const g = c.getContext('2d')!;
  // white square (sampled from its middle only)
  g.fillStyle = '#fff'; g.fillRect(0, 0, 8, 8);
  // line: 32 x 8, rows 0 and 7 empty, 1 and 6 half
  g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(10, 1, 32, 1); g.fillRect(10, 6, 32, 1);
  g.fillStyle = '#fff'; g.fillRect(10, 2, 32, 4);
  // soft line: 32 x 32, a soft falloff across
  for (let y = 0; y < 32; y++) {
    const d = (y + 0.5 - 16) / 16, a = Math.exp(-d * d * 4.5);
    g.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`; g.fillRect(50, y, 32, 1);
  }
  // disc radius 30 in a 64 cell
  g.fillStyle = '#fff'; g.beginPath(); g.arc(120, 32, DISC_R, 0, Math.PI * 2); g.fill();
  // rings radius 60 in 128 cells
  RING_STROKE.forEach((w, i) => {
    g.strokeStyle = '#fff'; g.lineWidth = w; g.beginPath(); g.arc(216 + i * 130, 64 + 2, RING_R, 0, Math.PI * 2); g.stroke();
  });
  // spark: a short soft streak 32 x 8
  const sg = g.createLinearGradient(10, 0, 42, 0);
  sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.7, 'rgba(255,255,255,0.9)'); sg.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = sg; g.fillRect(10, 12, 32, 4);
  const fr = (x: number, y: number, w: number, h: number, ax = 0, ay = 0): PFrame => {
    const r = pk.addRegion(c, x, y, w, h);
    return { tex: r.tex, ax, ay, w, h, s: 1 };
  };
  return {
    white: fr(2, 2, 4, 4),
    line: fr(10, 0, 32, 8),
    soft: fr(50, 0, 32, 32),
    disc: fr(88, 0, 64, 64),
    rings: RING_STROKE.map((_, i) => fr(216 + i * 130 - 64, 2, 128, 128)),
    spark: fr(10, 10, 32, 8),
  };
}
