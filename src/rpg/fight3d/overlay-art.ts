// The overlay's small pictures, baked at device pixels once per size: the enemies' tier and modifier chips (as
// src/rpg/view/enemies.ts bakes them), the element chips over a special enemy's bar (as src/rpg/view/elements.ts
// bakes them), the screen's edge band for warnings (as view.ts drawWarn bakes it). The painting is the 2D view's,
// copied because those painters are private there; the marks' SVGs come from the same art files.
import { ELEMENT_IDS, MODIFIER_IDS } from '../contract';
import { ELEMENT_MARKS, elementMarkSvg } from '../art/element-marks';
import { MODIFIER_MARKS, TIER_MARKS, markSvg } from '../art/enemy-marks';
import { makeCanvas, type PF } from '../view/atlas';
import { ELEMENT_TINT } from '../view/palette';

const TAU = Math.PI * 2;

/* ------------------------------------------------------------------ the marks' SVGs, loaded once */

const modImg: (HTMLImageElement | null)[] = MODIFIER_IDS.map(() => null);
const tierImg: (HTMLImageElement | null)[] = [null, null, null];
const elImg: (HTMLImageElement | null)[] = ELEMENT_IDS.map(() => null);
let loaded = 0;
let asked = false;
function svgImage(svg: string, done: (img: HTMLImageElement) => void): void {
  const img = new Image();
  img.onload = () => { done(img); loaded++; };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
function loadMarks(): void {
  if (asked || typeof Image === 'undefined') return;
  asked = true;
  MODIFIER_IDS.forEach((m, i) => svgImage(markSvg(MODIFIER_MARKS[m] ?? '', '#F4ECE0', 96), (img) => { modImg[i] = img; }));
  ['enhanced', 'elite', 'champion'].forEach((t, i) => svgImage(markSvg(TIER_MARKS[t] ?? '', t === 'champion' ? '#FFD45A' : '#EAF2FF', 96), (img) => { tierImg[i] = img; }));
  ELEMENT_IDS.forEach((id, i) => svgImage(elementMarkSvg(ELEMENT_MARKS[id], ELEMENT_TINT[i].main, 96), (img) => { elImg[i] = img; }));
}

/** The chips at one tile size S (device px): baked again when S changes or a mark's picture arrives. */
export class OverlayArt {
  /** Modifier chips (MODIFIER_IDS order) and tier chips (enhanced, elite, champion). */
  mods: (PF | null)[] = [];
  tiers: (PF | null)[] = [];
  /** Element chips (ELEMENT_IDS order). */
  els: PF[] = [];
  private S = 0;
  private seen = -1;
  private band: HTMLCanvasElement | null = null;

  constructor() { loadMarks(); }

  /** Before a frame: bake for tile size S (device px) when needed. Without a document it bakes nothing. */
  begin(S: number): void {
    if (S === this.S && loaded === this.seen) return;
    this.S = S; this.seen = loaded;
    if (typeof document === 'undefined') return;
    const d = Math.max(11, Math.round(S * 0.24));
    this.mods = MODIFIER_IDS.map((_, i) => chip(modImg[i], d, '#2A1A14'));
    this.tiers = [0, 1, 2].map((i) => chip(tierImg[i], d, i === 2 ? '#3A2A08' : '#142034'));
    const cs = Math.max(12, Math.round(S * 0.3));
    this.els = ELEMENT_IDS.map((_, k) => elementChip(k, cs));
  }

  /** The edge band of the warnings: one small baked gradient stretched along the four edges (view.ts drawWarn). */
  warnBand(): HTMLCanvasElement {
    if (this.band) return this.band;
    const c = makeCanvas(256, 256, true), q = c.getContext('2d')!;
    const band = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number): void => {
      const gr = q.createLinearGradient(x0, y0, x1, y1);
      gr.addColorStop(0, 'rgba(255,30,20,0.9)'); gr.addColorStop(0.35, 'rgba(255,30,20,0.35)'); gr.addColorStop(1, 'rgba(255,30,20,0)');
      q.fillStyle = gr; q.fillRect(rx, ry, rw, rh);
    };
    band(0, 0, 0, 64, 0, 0, 256, 64);
    band(0, 128, 0, 64, 0, 64, 256, 64);
    band(0, 0, 64, 0, 0, 128, 64, 128);
    band(128, 0, 64, 0, 64, 128, 64, 128);
    this.band = c;
    return c;
  }
}

/** enemies.ts chip: a dark disc, its colour inside, the mark. */
function chip(img: HTMLImageElement | null, d: number, bg: string): PF {
  const c = makeCanvas(d + 2, d + 2, true), g = c.getContext('2d')!;
  const r = d / 2;
  g.fillStyle = '#04070D'; g.beginPath(); g.arc(r + 1, r + 1, r, 0, TAU); g.fill();
  g.fillStyle = bg; g.beginPath(); g.arc(r + 1, r + 1, r - 1.2, 0, TAU); g.fill();
  if (img) { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; const m = d * 0.66; g.drawImage(img, r + 1 - m / 2, r + 1 - m / 2, m, m); }
  return { c, x: 0, y: 0, w: d + 2, h: d + 2, ax: r + 1, ay: r + 1 };
}

/** elements.ts chip (not the badge): a dark disc with the element's rim and mark. */
function elementChip(k: number, d: number): PF {
  const c = makeCanvas(d + 2, d + 2, true), g = c.getContext('2d')!;
  const t = ELEMENT_TINT[k], r = d / 2, cx = r + 1, cy = r + 1;
  g.fillStyle = '#04070D'; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
  g.fillStyle = '#0A111C'; g.beginPath(); g.arc(cx, cy, r - 1.5, 0, TAU); g.fill();
  g.strokeStyle = t.main; g.lineWidth = Math.max(1.5, d * 0.08); g.beginPath(); g.arc(cx, cy, r - 1.5 - g.lineWidth / 2 + 0.5, 0, TAU); g.stroke();
  const img = elImg[k], m = d * 0.6;
  if (img) { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(img, cx - m / 2, cy - m / 2, m, m); }
  else { g.fillStyle = t.main; g.beginPath(); g.arc(cx, cy, d * 0.18, 0, TAU); g.fill(); }
  return { c, x: 0, y: 0, w: d + 2, h: d + 2, ax: cx, ay: cy };
}
