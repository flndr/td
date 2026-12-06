import { COLS, ROWS, WAYPOINTS } from './config';
import type { Path, PathPoint } from './types';

const STEP = 0.05; // sample spacing in tiles
const CORNER = 0.5; // corner rounding radius in tiles

// Builds a densely sampled, rounded-corner lane so enemies can be placed by distance travelled.
export function buildPath(waypoints: readonly (readonly [number, number])[] = WAYPOINTS): Path {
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
  const blocked = new Uint8Array(COLS * ROWS);
  for (let i = 0; i < n; i++) {
    const c = Math.floor(px[i]);
    const r = Math.floor(py[i]);
    if (c >= 0 && c < COLS && r >= 0 && r < ROWS) blocked[r * COLS + c] = 1;
  }
  const len = (n - 1) * STEP;
  return {
    len, n, px, py, tx, ty, blocked, pts,
    // Writes x, y and heading (hx, hy) for distance d and lateral lane offset `off` into out.
    at(d: number, off: number, out: PathPoint): PathPoint {
      let f = d / STEP;
      if (f < 0) f = 0; else if (f > n - 1.001) f = n - 1.001;
      const i = f | 0;
      const t = f - i;
      const hx = tx[i] + (tx[i + 1] - tx[i]) * t;
      const hy = ty[i] + (ty[i + 1] - ty[i]) * t;
      out.x = px[i] + (px[i + 1] - px[i]) * t - hy * off;
      out.y = py[i] + (py[i + 1] - py[i]) * t + hx * off;
      out.hx = hx; out.hy = hy;
      return out;
    },
  };
}
