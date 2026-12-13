// The marks on a tower (TOWER_UI.md 2.1): the level pill, the element mark, the gold tab for weapon points (a star
// when a form, second weapon or synergy can be paid now), the tab in the element's colour for element points, the
// dashed "element ready" gem. All sizes in CSS px, the same at every zoom: the view draws them in one pass after
// every tower, in screen space, from small pictures baked once per device scale into one atlas canvas.
// The top half of this file is pure (no canvas): it is what tests/rpg_view_marks.test.ts checks.
import { ELEMENT_MARKS, NODE_MARKS, elementMarkSvg } from '../art/element-marks';
import { ELEMENT_IDS } from '../contract';
import type { TowerView } from '../sim';
import { ELEMENT_TINT } from './palette';

/** What a tower has to spend, as its marks show it. CARD's TowerNeeds (src/rpg/game/needs.ts) has this shape. */
export interface MarkNeeds {
  /** Free weapon points: the gold tab "+N" above the level pill. */
  points: number;
  /** Not null: a form, second weapon or synergy can be paid now (the tab shows a star before the number). */
  choice: string | null;
  /** Free element points: the tab "+N" in the element's colour above the element mark. */
  elementPoints: number;
  /** An element can be taken now and the tower has none: the dashed gem where the element mark will be. */
  elementReady: boolean;
}

/** The marks' source: the board code passes CARD's towerNeeds. */
export type MarksSource = (t: TowerView) => MarkNeeds;

/* ------------------------------------------------------------------ sizes (CSS px) */

export const MARK = {
  /** Level pill: height, number, padding each side, rim, the dark line round it. */
  pillH: 14, pillFont: 11, pillPad: 3.5, pillRim: 1.5, pillLine: 1,
  /** Element mark: diameter and the mark inside. */
  elD: 14, elMark: 10,
  /** Tabs: height, least width, corner radius, padding, the pointer down to the pill, number, star. */
  tabH: 13, tabMinW: 19, tabR: 4, tabPad: 3, tabPointer: 3, tabFont: 11, star: 9,
  /** Element ready: the dashed box and the gem in it. */
  gemW: 19, gemH: 14, gem: 10,
  /** The tab's bottom edge sits this far above the pill's centre (pill half height + pointer). */
  tabGap: 10,
  /** The pop of a new tab or of the pill on a level-up (s), the slow blink of the gem (s), its lowest opacity. */
  pop: 0.6, blink: 1.4, blinkLow: 0.45,
} as const;

/** The pop: 0.4 -> 1.5 -> 1 over MARK.pop seconds (55% of the way at the top), 1 before and after. */
export function popScale(age: number): number {
  if (!(age >= 0) || age >= MARK.pop) return 1;
  const q = age / MARK.pop;
  if (q < 0.55) { const e = q / 0.55; return 0.4 + 1.1 * (1 - (1 - e) * (1 - e)); }
  const e = (q - 0.55) / 0.45;
  return 1.5 - 0.5 * (e * e * (3 - 2 * e));
}

/** The gem's slow blink: opacity 1 -> 0.45 -> 1 every MARK.blink seconds (ease in and out). */
export function blinkAlpha(t: number): number {
  const q = ((t % MARK.blink) + MARK.blink) % MARK.blink / MARK.blink;
  return 1 - (1 - MARK.blinkLow) * (0.5 - 0.5 * Math.cos(q * Math.PI * 2));
}

/** Which marks a tower shows. A tower with nothing to spend shows only its pill and (with an element) its mark. */
export interface MarkPlan {
  /** The gold tab: its number (0: none) and whether it carries the star. */
  gold: number; star: boolean;
  /** The element tab's number (0: none); only with an element. */
  el: number;
  /** The dashed gem (only without an element). */
  gem: boolean;
}
export function markPlan(n: MarkNeeds | null, pointsFree: number, hasElement: boolean): MarkPlan {
  const gold = Math.max(0, Math.floor(n ? n.points : pointsFree));
  return {
    gold, star: gold > 0 && !!n && n.choice != null,
    el: hasElement && n ? Math.max(0, Math.floor(n.elementPoints)) : 0,
    gem: !hasElement && !!n && n.elementReady,
  };
}

/** Tile size (device px) for a board of cols x rows in a W x H canvas: half a tile free on every side. */
export function fitTile(W: number, H: number, cols: number, rows: number): number {
  return Math.max(8, Math.floor(Math.min(W / (cols + 1), H / (rows + 1))));
}

/** Lane length (tiles) inside a circle of radius r round (cx, cy), from the lane's samples (every 0.05 tiles);
 *  a step counts when its middle lies inside. Rounded to whole tiles: "reaches N lane tiles". */
export function laneTilesIn(lane: { readonly px: ArrayLike<number>; readonly py: ArrayLike<number> }, cx: number, cy: number, r: number): number {
  const n = Math.min(lane.px.length, lane.py.length);
  if (n < 2 || !(r > 0)) return 0;
  const r2 = r * r;
  let len = 0;
  for (let i = 1; i < n; i++) {
    const x0 = lane.px[i - 1], y0 = lane.py[i - 1], x1 = lane.px[i], y1 = lane.py[i];
    const mx = (x0 + x1) / 2 - cx, my = (y0 + y1) / 2 - cy;
    if (mx * mx + my * my <= r2) len += Math.hypot(x1 - x0, y1 - y0);
  }
  return Math.round(len);
}

/** How far (CSS px) to lift the board so that a point at client y `groundY` (+ 22 px for its marks) shows above
 *  a sheet whose top edge is at `coverTop`: between 0 and maxPx. */
export function liftNeed(groundY: number, coverTop: number, maxPx: number): number {
  const need = groundY + 22 - coverTop;
  return Math.max(0, Math.min(Math.max(0, maxPx), Math.ceil(need)));
}

/** The tab's text: "+N", or "N" after a star. */
export const tabText = (n: number, star: boolean): string => (star ? String(n) : '+' + n);

/** The sizes of one tower's stack (CSS px): its pill, the tab over it, the pointer between them, the tab's dark
 *  line, the tab's glow. Full on big tiles; on small ones the stack shrinks to fit one row pitch (text stays 11 px). */
export interface Stack { pillH: number; tabH: number; pointer: number; tabLine: number; glow: number }
export const FULL_STACK: Stack = { pillH: MARK.pillH, tabH: MARK.tabH, pointer: MARK.tabPointer, tabLine: 1.5, glow: 8 };

/** Height of the stack from the top of the tab's dark line to the bottom of the pill's dark line. */
export function stackHeight(s: Stack): number { return s.pillH + MARK.pillLine + s.pointer + s.tabH + s.tabLine; }

/** The stack for a row pitch of rowPx CSS px: the full stack when it fits with 1 px to spare; else, in this order,
 *  the pointer goes (the tab then sits on its own pill), the tab's dark line thins to 1, the tab shrinks to 11 px
 *  and the pill to 12 px (both still holding an 11 px number). Smallest: 25 px (fits a 26 px tile). */
export function stackFor(rowPx: number): Stack {
  const st: Stack = { ...FULL_STACK };
  let over = stackHeight(st) - (rowPx - 1);
  const cut = (k: 'pointer' | 'tabLine' | 'tabH' | 'pillH', min: number): void => {
    if (over <= 0) return;
    const d = Math.min(over, st[k] - min);
    st[k] -= d; over -= d;
  };
  cut('pointer', 0);
  if (st.pointer < 2) { over -= st.pointer; st.pointer = 0; }
  cut('tabLine', 1); cut('tabH', 11); cut('pillH', 12);
  // half pixels only: a pinch zoom bakes a handful of sizes, not one a frame
  st.tabH = Math.floor(st.tabH * 2) / 2; st.pillH = Math.floor(st.pillH * 2) / 2; st.tabLine = Math.floor(st.tabLine * 2) / 2;
  if (st.pointer < MARK.tabPointer) st.glow = 3;
  return st;
}

/** Push two tabs of one tower apart when they would overlap (centres a < b, widths wa, wb): new centres. */
export function spread2(a: number, wa: number, b: number, wb: number, gap = 1): [number, number] {
  const over = a + wa / 2 + gap - (b - wb / 2);
  if (over <= 0) return [a, b];
  return [a - over / 2, b + over / 2];
}

/* ------------------------------------------------------------------ the baked pictures (browser only) */

/** One picture in the atlas: its rectangle, its anchor, and the width of the visible body (no glow). */
export interface Cell { x: number; y: number; w: number; h: number; ax: number; ay: number; bw: number }

const STAR = 'M12 2.5L14.9 8.6L21.5 9.3L16.6 13.8L17.9 20.4L12 17.1L6.1 20.4L7.4 13.8L2.5 9.3L9.1 8.6Z';
const FONT = "'Chakra Petch', ui-rounded, system-ui, sans-serif";
const RIMS = ['#5CE8FF', '#C27CFF', '#FFD45A'] as const;

/** Rim of the level pill: 0 cyan, 1 purple (a second weapon), 2 gold (a synergy). */
export type Rim = 0 | 1 | 2;

const markImgs: (HTMLImageElement | null)[] = ELEMENT_IDS.map(() => null);
let gemImg: HTMLImageElement | null = null;
let loaded = 0;
let asked = false;
function loadImages(): void {
  if (asked || typeof Image === 'undefined') return;
  asked = true;
  ELEMENT_IDS.forEach((id, i) => {
    const img = new Image();
    img.onload = () => { markImgs[i] = img; loaded++; };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(elementMarkSvg(ELEMENT_MARKS[id], ELEMENT_TINT[i].main, 96));
  });
  const g = new Image();
  g.onload = () => { gemImg = g; loaded++; };
  g.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(elementMarkSvg(NODE_MARKS.elementPoint, '#E8FBFF', 96));
}

type Plan = { w: number; h: number; ax?: number; ay?: number; bw?: number; draw: (x: number, y: number) => void };

/** The marks' pictures at one device scale, packed on shelves into one canvas (one GPU texture for all of them).
 *  Each picture is drawn clipped to its own cell with room round it, so no glow reaches a neighbour. Baked on first
 *  use; thrown away when the device scale changes, an image or the font arrives, or the canvas is full. */
export class MarkArt {
  private c: HTMLCanvasElement | null = null;
  private g: CanvasRenderingContext2D | null = null;
  private cells = new Map<string, Cell>();
  private sx = 0; private sy = 0; private sh = 0;
  private k = 0;
  private seenLoaded = -1;
  private static readonly SIZE = 1024;

  constructor() {
    loadImages();
    const fonts = typeof document !== 'undefined' ? (document as Document & { fonts?: FontFaceSet }).fonts : undefined;
    if (fonts) {
      fonts.addEventListener?.('loadingdone', () => this.clear());
      fonts.ready?.then(() => this.clear()).catch(() => undefined);
    }
  }

  /** The atlas canvas (null before anything was baked). */
  get canvas(): HTMLCanvasElement | null { return this.c; }

  /** Start a frame at device scale k (device px per CSS px). */
  begin(k: number): void {
    if (k !== this.k || loaded !== this.seenLoaded) { this.k = k; this.seenLoaded = loaded; this.clear(); }
  }

  clear(): void { this.cells.clear(); this.sx = 0; this.sy = 0; this.sh = 0; if (this.g && this.c) this.g.clearRect(0, 0, this.c.width, this.c.height); }

  /** The level pill with this text and rim (`deep`: the darker fill of a tower with a form or synergy), ph tall. */
  pill(text: string, rim: Rim, deep: boolean, ph: number): Cell {
    const key = 'p' + rim + (deep ? 'd' : '') + ph + '|' + text;
    return this.cells.get(key) ?? this.bake(key, (g, k, measure) => {
      g.font = `700 ${MARK.pillFont * k}px ${FONT}`;
      const tw = measure(text);
      const h = ph * k, w = Math.max(h, tw + 2 * MARK.pillPad * k), o = MARK.pillLine * k;
      return {
        w: w + 2 * o, h: h + 2 * o,
        draw: (x, y) => {
          g.fillStyle = '#04070D'; roundRect(g, x, y, w + 2 * o, h + 2 * o, (h + 2 * o) / 2); g.fill();
          g.fillStyle = deep ? '#1C2E48' : '#132136'; roundRect(g, x + o, y + o, w, h, h / 2); g.fill();
          const lw = MARK.pillRim * k;
          g.strokeStyle = RIMS[rim]; g.lineWidth = lw; roundRect(g, x + o + lw / 2, y + o + lw / 2, w - lw, h - lw, (h - lw) / 2); g.stroke();
          g.fillStyle = '#F2FAFF'; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.font = `700 ${MARK.pillFont * k}px ${FONT}`;
          g.fillText(text, x + o + w / 2, y + o + h / 2 + 0.5 * k);
        },
      };
    });
  }

  /** The element mark of element el (ELEMENT_IDS index), d across. */
  element(el: number, dd: number): Cell {
    const key = 'e' + el + '|' + dd;
    return this.cells.get(key) ?? this.bake(key, (g, k) => {
      const d = dd * k, o = MARK.pillLine * k, col = ELEMENT_TINT[el].main;
      return {
        w: d + 2 * o, h: d + 2 * o,
        draw: (x, y) => {
          const cx = x + o + d / 2, cy = y + o + d / 2, lw = 1.5 * k;
          g.fillStyle = '#04070D'; g.beginPath(); g.arc(cx, cy, d / 2 + o, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#0B1220'; g.beginPath(); g.arc(cx, cy, d / 2, 0, Math.PI * 2); g.fill();
          g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.arc(cx, cy, d / 2 - lw / 2, 0, Math.PI * 2); g.stroke();
          const img = markImgs[el], m = Math.min(MARK.elMark, dd - 4) * k;
          if (img) { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(img, cx - m / 2, cy - m / 2, m, m); }
          else { g.fillStyle = col; g.beginPath(); g.arc(cx, cy, m * 0.3, 0, Math.PI * 2); g.fill(); }
        },
      };
    });
  }

  /** A tab's body: gold (el < 0; `star` before the number) or in the colour of element el. The anchor is the middle
   *  of its bottom edge; `bw` the body's width with its dark line. */
  tab(n: number, star: boolean, el: number, st: Stack): Cell {
    const key = 't' + el + (star ? '*' : '') + n + '|' + st.tabH + '|' + st.tabLine + '|' + st.glow;
    return this.cells.get(key) ?? this.bake(key, (g, k, measure) => {
      const text = tabText(n, star);
      g.font = `700 ${MARK.tabFont * k}px ${FONT}`;
      const compact = st.tabH < MARK.tabH;
      const pad = (compact ? 2 : MARK.tabPad) * k, sg = (compact ? 0.5 : 1) * k;
      const sw = star ? MARK.star * k + sg : 0;
      const h = st.tabH * k, w = Math.max(MARK.tabMinW * k, measure(text) + sw + 2 * pad);
      const o = st.tabLine * k, glow = Math.ceil(st.glow * 1.5 * k + 2);
      const col = el < 0 ? '#F5B425' : ELEMENT_TINT[el].main;
      const r = Math.min(MARK.tabR * k, h / 2);
      return {
        w: w + 2 * o + 2 * glow, h: h + 2 * o + 2 * glow, ax: glow + o + w / 2, ay: glow + o + h, bw: w + 2 * o,
        draw: (x, y) => {
          const x0 = x + glow + o, y0 = y + glow + o;
          g.save();
          g.shadowColor = el < 0 ? 'rgba(255,201,64,0.65)' : col; g.shadowBlur = st.glow * k;
          g.fillStyle = el < 0 ? '#1B1100' : '#04070D'; roundRect(g, x0 - o, y0 - o, w + 2 * o, h + 2 * o, r + o); g.fill();
          g.restore();
          if (el < 0) { const gr = g.createLinearGradient(0, y0, 0, y0 + h); gr.addColorStop(0, '#FFE58C'); gr.addColorStop(1, '#F5B425'); g.fillStyle = gr; }
          else g.fillStyle = col;
          roundRect(g, x0, y0, w, h, r); g.fill();
          g.fillStyle = el < 0 ? '#241700' : '#06110A'; g.textAlign = 'left'; g.textBaseline = 'middle';
          g.font = `700 ${MARK.tabFont * k}px ${FONT}`;
          const tw = measure(text), left = x0 + (w - tw - sw) / 2;
          if (star) {
            const s = MARK.star * k;
            g.save(); g.translate(left, y0 + h / 2 - s / 2); g.scale(s / 24, s / 24); g.fill(new Path2D(STAR)); g.restore();
          }
          g.fillText(text, left + sw, y0 + h / 2 + 0.5 * k);
        },
      };
    });
  }

  /** The pointer under a tab (p px long), gold or in element el's colour; the anchor is its tip. */
  pointer(el: number, p: number): Cell {
    const key = 'v' + el + '|' + p;
    return this.cells.get(key) ?? this.bake(key, (g, k) => {
      const q = p * k, w = 2 * q + 2 * k, h = q + 2 * k;
      return {
        w, h, ax: w / 2, ay: h - k,
        draw: (x, y) => {
          const cx = x + w / 2;
          g.fillStyle = el < 0 ? '#1B1100' : '#04070D';
          g.beginPath(); g.moveTo(cx - q - k, y); g.lineTo(cx, y + q + k); g.lineTo(cx + q + k, y); g.closePath(); g.fill();
          g.fillStyle = el < 0 ? '#F5B425' : ELEMENT_TINT[el].main;
          g.beginPath(); g.moveTo(cx - q, y); g.lineTo(cx, y + q); g.lineTo(cx + q, y); g.closePath(); g.fill();
        },
      };
    });
  }

  /** The "element ready" box, h tall: a dashed light outline with the gem in it. */
  gem(hh: number): Cell {
    const key = 'g' + hh;
    return this.cells.get(key) ?? this.bake(key, (g, k) => {
      const w = MARK.gemW * k, h = hh * k, o = 1.5 * k;
      return {
        w: w + 2 * o, h: h + 2 * o,
        draw: (x, y) => {
          const x0 = x + o, y0 = y + o;
          g.fillStyle = '#04070D'; roundRect(g, x0 - o, y0 - o, w + 2 * o, h + 2 * o, 5 * k); g.fill();
          g.fillStyle = '#0B1220'; roundRect(g, x0, y0, w, h, 4 * k); g.fill();
          g.strokeStyle = '#E8FBFF'; g.lineWidth = 1.5 * k; g.setLineDash([2.5 * k, 2 * k]);
          roundRect(g, x0 + 0.75 * k, y0 + 0.75 * k, w - 1.5 * k, h - 1.5 * k, 3.5 * k); g.stroke(); g.setLineDash([]);
          const m = Math.min(MARK.gem, hh - 4) * k;
          if (gemImg) { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(gemImg, x0 + w / 2 - m / 2, y0 + h / 2 - m / 2, m, m); }
          else { g.fillStyle = '#E8FBFF'; g.beginPath(); g.arc(x0 + w / 2, y0 + h / 2, m * 0.35, 0, Math.PI * 2); g.fill(); }
        },
      };
    });
  }

  private bake(key: string, plan: (g: CanvasRenderingContext2D, k: number, measure: (s: string) => number) => Plan): Cell {
    if (!this.c) {
      this.c = document.createElement('canvas');
      this.c.width = MarkArt.SIZE; this.c.height = MarkArt.SIZE;
      this.g = this.c.getContext('2d')!;
    }
    const g = this.g!, k = this.k || 1;
    const p = plan(g, k, (s) => g.measureText(s).width);
    // 2 px of air round every cell: nothing of one picture is ever copied with another
    const w = Math.ceil(p.w) + 4, h = Math.ceil(p.h) + 4;
    if (this.sx + w > MarkArt.SIZE) { this.sx = 0; this.sy += this.sh; this.sh = 0; }
    if (this.sy + h > MarkArt.SIZE) this.clear();
    const x = this.sx, y = this.sy;
    this.sx += w; this.sh = Math.max(this.sh, h);
    g.save();
    g.beginPath(); g.rect(x + 1, y + 1, w - 2, h - 2); g.clip();
    p.draw(x + 2, y + 2);
    g.restore();
    const cell: Cell = { x: x + 1, y: y + 1, w: w - 2, h: h - 2, ax: 1 + (p.ax ?? p.w / 2), ay: 1 + (p.ay ?? p.h / 2), bw: p.bw ?? p.w };
    this.cells.set(key, cell);
    return cell;
  }

  /** Draw a cell with its anchor at device px (X, Y), scaled by s about the anchor, at whole pixels when s = 1. */
  put(g: CanvasRenderingContext2D, cell: Cell, X: number, Y: number, s = 1): void {
    const c = this.c;
    if (!c) return;
    if (s === 1) g.drawImage(c, cell.x, cell.y, cell.w, cell.h, Math.round(X - cell.ax), Math.round(Y - cell.ay), cell.w, cell.h);
    else g.drawImage(c, cell.x, cell.y, cell.w, cell.h, X - cell.ax * s, Y - cell.ay * s, cell.w * s, cell.h * s);
  }
}

function roundRectPath(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const q = Math.max(0, Math.min(r, w / 2, h / 2));
  g.moveTo(x + q, y); g.lineTo(x + w - q, y); g.arcTo(x + w, y, x + w, y + q, q); g.lineTo(x + w, y + h - q);
  g.arcTo(x + w, y + h, x + w - q, y + h, q); g.lineTo(x + q, y + h); g.arcTo(x, y + h, x, y + h - q, q);
  g.lineTo(x, y + q); g.arcTo(x, y, x + q, y, q); g.closePath();
}
function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath(); roundRectPath(g, x, y, w, h, r);
}
