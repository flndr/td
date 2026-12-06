// The board: one science-fiction board, 10 x 14 tiles; the old Future board and its lane stand in until a new
// board exists. Copied and adapted from the old game (src/path.ts, src/config.ts WAYPOINTS and SCENERY_TILES):
// the lane geometry must match the board art (src/art/ages/future.ts), so the numbers are the same.
import type { LaneView } from './contract';

export const BOARD_COLS = 10;
export const BOARD_ROWS = 14;

/** Tile centres the lane runs through; enters top-left, exits at the bottom (the gate). */
export const WAYPOINTS: readonly (readonly [number, number])[] = [
  [1, -1.3], [1, 2], [8, 2], [8, 5], [1, 5], [1, 8], [8, 8], [8, 11], [4, 11], [4, 14.3],
];

/** Scenery plots of the board art: never buildable. */
export const SCENERY_TILES: readonly (readonly [number, number])[] = [
  [5, 0], [6, 0], [7, 0], [8, 0], [9, 0], [9, 1],
  [0, 12], [1, 12], [0, 13], [1, 13],
  [9, 12], [8, 13], [9, 13],
];

const STEP = 0.05;   // sample spacing in tiles
const CORNER = 0.5;  // corner rounding radius in tiles

export interface Lane extends LaneView {
  readonly n: number;
  /** 1 where the lane runs (BOARD_COLS x BOARD_ROWS, row-major). */
  readonly blocked: Uint8Array;
  /** Position and heading at distance d along the lane, `off` tiles to its left. */
  at(d: number, off: number, out: { x: number; y: number; hx: number; hy: number }): void;
}

/** A densely sampled lane with rounded corners, so enemies are placed by distance walked. */
export function buildLane(waypoints: readonly (readonly [number, number])[] = WAYPOINTS): Lane {
  const pts: [number, number][] = waypoints.map(([c, r]): [number, number] => [c + 0.5, r + 0.5]);
  const raw: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    const len = Math.hypot(bx - ax, by - ay);
    const dx = (bx - ax) / len;
    const dy = (by - ay) / len;
    const sx = i > 0 ? ax + dx * CORNER : ax;
    const sy = i > 0 ? ay + dy * CORNER : ay;
    const last = i === pts.length - 2;
    const ex = last ? bx : bx - dx * CORNER;
    const ey = last ? by : by - dy * CORNER;
    const n = Math.max(2, Math.ceil(Math.hypot(ex - sx, ey - sy) / 0.02));
    for (let k = 0; k < n; k++) raw.push([sx + ((ex - sx) * k) / n, sy + ((ey - sy) * k) / n]);
    if (last) { raw.push([ex, ey]); break; }
    const [cx, cy] = pts[i + 2];
    const l2 = Math.hypot(cx - bx, cy - by);
    const qx = bx + ((cx - bx) / l2) * CORNER;
    const qy = by + ((cy - by) / l2) * CORNER;
    for (let k = 0; k < 40; k++) {
      const t = k / 40;
      const u = 1 - t;
      raw.push([u * u * ex + 2 * u * t * bx + t * t * qx, u * u * ey + 2 * u * t * by + t * t * qy]);
    }
  }
  // Resample to uniform arc length.
  const xs = [raw[0][0]];
  const ys = [raw[0][1]];
  let acc = 0;
  for (let i = 1; i < raw.length; i++) {
    let [x0, y0] = raw[i - 1];
    const [x1, y1] = raw[i];
    let seg = Math.hypot(x1 - x0, y1 - y0);
    while (acc + seg >= STEP) {
      const f = (STEP - acc) / seg;
      x0 += (x1 - x0) * f; y0 += (y1 - y0) * f;
      xs.push(x0); ys.push(y0);
      seg = Math.hypot(x1 - x0, y1 - y0);
      acc = 0;
    }
    acc += seg;
  }
  const n = xs.length;
  const px = Float32Array.from(xs);
  const py = Float32Array.from(ys);
  const tx = new Float32Array(n);
  const ty = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    const l = Math.hypot(px[b] - px[a], py[b] - py[a]) || 1;
    tx[i] = (px[b] - px[a]) / l;
    ty[i] = (py[b] - py[a]) / l;
  }
  const blocked = new Uint8Array(BOARD_COLS * BOARD_ROWS);
  for (let i = 0; i < n; i++) {
    const c = Math.floor(px[i]);
    const r = Math.floor(py[i]);
    if (c >= 0 && c < BOARD_COLS && r >= 0 && r < BOARD_ROWS) blocked[r * BOARD_COLS + c] = 1;
  }
  const len = (n - 1) * STEP;
  return {
    len, n, px, py, tx, ty, blocked, pts,
    at(d, off, out) {
      let f = d / STEP;
      if (f < 0) f = 0; else if (f > n - 1.001) f = n - 1.001;
      const i = f | 0;
      const t = f - i;
      const hx = tx[i] + (tx[i + 1] - tx[i]) * t;
      const hy = ty[i] + (ty[i + 1] - ty[i]) * t;
      out.x = px[i] + (px[i + 1] - px[i]) * t - hy * off;
      out.y = py[i] + (py[i + 1] - py[i]) * t + hx * off;
      out.hx = hx; out.hy = hy;
    },
  };
}

/** 1 for tiles a tower may never stand on: the lane and the scenery plots. */
export function unbuildable(lane: Lane, withScenery: boolean): Uint8Array {
  const out = lane.blocked.slice();
  if (withScenery) for (const [c, r] of SCENERY_TILES) out[r * BOARD_COLS + c] = 1;
  return out;
}

/** Seeded random (mulberry32, as the old game). State is one 32-bit number, so a fight can be saved. */
export class Rng {
  constructor(public state: number) {}
  next(): number {
    let a = (this.state = (this.state + 0x6D2B79F5) | 0);
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}
