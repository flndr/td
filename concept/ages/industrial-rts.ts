// Industrial Age (c. 1880) style test: the same factory district, towers and boss as industrial.ts,
// redrawn in the look of 1990s real-time strategy games as remastered today: daylight, ground seen
// from above, everything standing on it drawn in a three-quarter view (camera from the south, ~57
// degrees), one sun from the north-west, soft shadows to the south-east, and an army of tiny red-team
// figures on the road. All designs here are original.
//
// Geometry: an object point (X, Y, Z) in tiles, relative to its ground contact, lands on screen at
// x = X, y = Y * F - Z * K (after the object's yaw). The ground itself stays a top-down plane, so the
// lane, tiles and touch input of the real game are unchanged.
import { buildPath } from '../../src/path';
import { COLS, ROWS } from '../../src/config';
import { mulberry32, rgba, mix, makeCanvas, TAU } from '../../src/sprites';
import type { Path, PathPoint } from '../../src/types';
import { ROLES, ROLE_COLOR, ROLE_NAME, PLACEMENTS, type Role } from './industrial';

export { ROLES, ROLE_COLOR, ROLE_NAME, PLACEMENTS };
export type { Role };

type G = CanvasRenderingContext2D;
type V3 = [number, number, number];

export const K = 0.7; // screen height per unit of real height
export const F = 0.8; // screen depth per unit of real depth (object geometry only)
const SUN: V3 = norm([-0.55, -0.6, 0.8]); // direction towards the sun (north-west, high)
const SHX = 0.42, SHY = 0.34; // ground shadow offset per unit of height (to the south-east)
const SHADOW_RGB = '24,34,46';

// ---------- render state ----------
let g: G;
let gs: G | null = null; // shadow layer
let PASS: 'shadow' | 'draw' = 'draw';
let S = 78, OX = 0, OY = 0;
const o = { x: 0, y: 0, c: 1, s: 0, k: 1 };
interface Light { x: number; y: number; r: number; col: string; a: number }
let LIGHTS: Light[] = [];

function norm(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function at(x: number, y: number, yaw = 0, k = 1) { o.x = x; o.y = y; o.c = Math.cos(yaw); o.s = Math.sin(yaw); o.k = k; }
// yaw that points local +X at a world ground direction (dx, dy), accounting for depth foreshortening
function yawTo(dx: number, dy: number) { return Math.atan2(dy / F, dx); }
function P(X: number, Y: number, Z: number): [number, number] {
  const xr = (X * o.c - Y * o.s) * o.k, yr = (X * o.s + Y * o.c) * o.k;
  return [(o.x + xr) * S + OX, (o.y + yr * F) * S - Z * o.k * K * S + OY];
}
function Pg(X: number, Y: number, Z: number): [number, number] {
  const xr = (X * o.c - Y * o.s) * o.k, yr = (X * o.s + Y * o.c) * o.k, z = Z * o.k;
  return [(o.x + xr + z * SHX) * S + OX, (o.y + yr * F + z * SHY) * S + OY];
}
// world point (tiles) at height z -> screen px
function W(x: number, y: number, z = 0): [number, number] { return [x * S + OX, y * S - z * K * S + OY]; }
function worldDepth(X: number, Y: number) { return o.y + (X * o.s + Y * o.c) * o.k * F; }

function shadeL(n: V3): number {
  const wx = n[0] * o.c - n[1] * o.s, wy = n[0] * o.s + n[1] * o.c;
  const d = wx * SUN[0] + wy * SUN[1] + n[2] * SUN[2];
  return 0.58 + 0.5 * Math.max(0, d) + Math.min(0, d) * 0.12;
}
function lit(col: string, l: number) { return l >= 1 ? mix(col, '#fffaf0', Math.min(0.45, (l - 1) * 1.4)) : mix(col, '#101420', Math.min(0.85, (1 - l) * 1.05)); }
function shade(col: string, n: V3) { return lit(col, shadeL(n)); }
function faceVisible(n: V3) { const wy = n[0] * o.s + n[1] * o.c; return wy * 0.57 + n[2] * 0.82 > 0.001; }

// ---------- primitives ----------
function hull(pts: V3[]) {
  if (PASS !== 'shadow' || !gs) return;
  const p = pts.map((q) => Pg(q[0], q[1], q[2]));
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (O: number[], A: number[], B: number[]) => (A[0] - O[0]) * (B[1] - O[1]) - (A[1] - O[1]) * (B[0] - O[0]);
  const lo: [number, number][] = [], up: [number, number][] = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  const h = lo.slice(0, -1).concat(up.slice(0, -1));
  gs.beginPath(); h.forEach(([x, y], i) => (i ? gs!.lineTo(x, y) : gs!.moveTo(x, y))); gs.closePath(); gs.fillStyle = '#000'; gs.fill();
}
function poly(pts: V3[], fill: string | CanvasGradient, edge = 0.35) {
  g.beginPath();
  pts.forEach((q, i) => { const [x, y] = P(q[0], q[1], q[2]); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
  g.closePath(); g.fillStyle = fill; g.fill();
  if (edge > 0) { g.strokeStyle = `rgba(14,16,22,${edge})`; g.lineWidth = Math.max(0.7, S / 110); g.lineJoin = 'round'; g.stroke(); }
}
function face(pts: V3[], col: string, n: V3, edge = 0.35) {
  if (PASS === 'shadow' || !faceVisible(n)) return;
  poly(pts, shade(col, n), edge);
}
interface BoxOpt { top?: string; south?: string; edge?: number; noShadow?: boolean }
function box(x0: number, y0: number, z0: number, w: number, d: number, h: number, col: string, op: BoxOpt = {}) {
  const x1 = x0 + w, y1 = y0 + d, z1 = z0 + h;
  if (PASS === 'shadow') { if (!op.noShadow) hull([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]); return; }
  const e = op.edge ?? 0.35;
  face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], op.south ?? col, [0, 1, 0], e);
  face([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], op.south ?? col, [1, 0, 0], e);
  face([[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], op.south ?? col, [-1, 0, 0], e);
  face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], op.south ?? col, [0, -1, 0], e);
  face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], op.top ?? col, [0, 0, 1], e);
}
function cyl(cx: number, cy: number, z0: number, r: number, h: number, col: string, op: { top?: string | null; edge?: number; noShadow?: boolean } = {}) {
  if (PASS === 'shadow') {
    if (op.noShadow) return;
    const pts: V3[] = [];
    for (let i = 0; i < 16; i++) { const a = (i * TAU) / 16; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, z0], [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z0 + h]); }
    hull(pts); return;
  }
  const [bx, by] = P(cx, cy, z0), [tx, ty] = P(cx, cy, z0 + h);
  const rx = r * o.k * S, ry = r * o.k * F * S;
  g.beginPath();
  g.moveTo(bx - rx, by); g.ellipse(bx, by, rx, ry, 0, Math.PI, 0, true);
  g.lineTo(tx + rx, ty); g.ellipse(tx, ty, rx, ry, 0, 0, -Math.PI, true); g.closePath();
  const gr = g.createLinearGradient(bx - rx, 0, bx + rx, 0);
  gr.addColorStop(0, lit(col, 1.02)); gr.addColorStop(0.3, lit(col, 1.08)); gr.addColorStop(0.65, lit(col, 0.78)); gr.addColorStop(1, lit(col, 0.5));
  g.fillStyle = gr; g.fill();
  const e = op.edge ?? 0.35;
  if (e > 0) { g.strokeStyle = `rgba(14,16,22,${e})`; g.lineWidth = Math.max(0.7, S / 110); g.stroke(); }
  if (op.top !== null) {
    g.beginPath(); g.ellipse(tx, ty, rx, ry, 0, 0, TAU);
    g.fillStyle = lit(op.top ?? col, 1.15); g.fill();
    if (e > 0) g.stroke();
  }
}
// band painted around a vertical cylinder (only the front half shows)
function band(cx: number, cy: number, z: number, r: number, h: number, col: string) {
  if (PASS === 'shadow') return;
  const [bx, by] = P(cx, cy, z), [, ty] = P(cx, cy, z + h);
  const rx = r * o.k * S * 1.01, ry = r * o.k * F * S;
  g.beginPath(); g.moveTo(bx - rx, by); g.ellipse(bx, by, rx, ry, 0, Math.PI, 0, true); g.lineTo(bx + rx, ty); g.ellipse(bx, ty, rx, ry, 0, 0, Math.PI); g.closePath();
  const gr = g.createLinearGradient(bx - rx, 0, bx + rx, 0);
  gr.addColorStop(0, lit(col, 1.0)); gr.addColorStop(0.3, lit(col, 1.08)); gr.addColorStop(1, lit(col, 0.5));
  g.fillStyle = gr; g.fill();
}
function tube(a: V3, b: V3, r: number, col: string, op: { cap?: string; edge?: number; noShadow?: boolean } = {}) {
  if (PASS === 'shadow') { if (!op.noShadow) hull([[a[0], a[1] - r, a[2]], [a[0], a[1] + r, a[2]], [b[0], b[1] - r, b[2]], [b[0], b[1] + r, b[2]], [a[0] - r, a[1], a[2]], [b[0] + r, b[1], b[2]]]); return; }
  const A = P(a[0], a[1], a[2]), B = P(b[0], b[1], b[2]);
  let dx = B[0] - A[0], dy = B[1] - A[1];
  const L = Math.hypot(dx, dy) || 1e-6; dx /= L; dy /= L;
  let px = -dy, py = dx; if (py > 0) { px = -px; py = -py; } // perp pointing up (towards light)
  const w = r * o.k * S;
  g.beginPath();
  g.moveTo(A[0] + px * w, A[1] + py * w); g.lineTo(B[0] + px * w, B[1] + py * w); g.lineTo(B[0] - px * w, B[1] - py * w); g.lineTo(A[0] - px * w, A[1] - py * w); g.closePath();
  const gr = g.createLinearGradient(A[0] + px * w, A[1] + py * w, A[0] - px * w, A[1] - py * w);
  gr.addColorStop(0, lit(col, 0.85)); gr.addColorStop(0.25, lit(col, 1.2)); gr.addColorStop(0.6, lit(col, 0.85)); gr.addColorStop(1, lit(col, 0.5));
  g.fillStyle = gr; g.fill();
  const e = op.edge ?? 0.3;
  if (e > 0) { g.strokeStyle = `rgba(14,16,22,${e})`; g.lineWidth = Math.max(0.6, S / 130); g.stroke(); }
  // end caps: an ellipse whose narrow axis follows the tube, by how much the tube points at the camera
  const L3 = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * o.k * S;
  const f = Math.max(0.22, Math.sqrt(Math.max(0, 1 - (L / L3) ** 2)));
  const ang = Math.atan2(dy, dx);
  g.beginPath(); g.ellipse(B[0], B[1], w * f, w, ang, 0, TAU); g.fillStyle = op.cap ?? lit(col, 0.7); g.fill();
  if (e > 0) g.stroke();
}
function ball(x: number, y: number, z: number, r: number, col: string) {
  if (PASS === 'shadow') { if (!gs) return; const [sx, sy] = Pg(x, y, z); gs.beginPath(); gs.ellipse(sx, sy, r * o.k * S, r * o.k * S * 0.8, 0, 0, TAU); gs.fillStyle = '#000'; gs.fill(); return; }
  const [cx, cy] = P(x, y, z); const R = r * o.k * S;
  const gr = g.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.05, cx, cy, R);
  gr.addColorStop(0, lit(col, 1.35)); gr.addColorStop(0.45, col); gr.addColorStop(1, lit(col, 0.45));
  g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fillStyle = gr; g.fill();
  g.strokeStyle = 'rgba(14,16,22,0.3)'; g.lineWidth = Math.max(0.6, S / 140); g.stroke();
}
// Draw in the plane through `p` spanned by local vectors u and v (fn works in plane units).
function plane(p: V3, u: V3, v: V3, fn: (q: G) => void) {
  if (PASS === 'shadow') return;
  const O = P(p[0], p[1], p[2]), U = P(p[0] + u[0], p[1] + u[1], p[2] + u[2]), Vv = P(p[0] + v[0], p[1] + v[1], p[2] + v[2]);
  g.save(); g.setTransform(U[0] - O[0], U[1] - O[1], Vv[0] - O[0], Vv[1] - O[1], O[0], O[1]); fn(g); g.restore();
}
function wheel(c: V3, axle: V3, r: number, col: string, op: { spokes?: number; tire?: string; hub?: string; thick?: number } = {}) {
  const u: V3 = [-axle[1], axle[0], 0], v: V3 = [0, 0, 1];
  if (PASS === 'shadow') {
    const pts: V3[] = [];
    for (let i = 0; i < 12; i++) { const a = (i * TAU) / 12; pts.push([c[0] + u[0] * Math.cos(a) * r, c[1] + u[1] * Math.cos(a) * r, Math.max(0, c[2] + Math.sin(a) * r)]); }
    hull(pts); return;
  }
  const t = op.thick ?? r * 0.22;
  const n = op.spokes ?? 10;
  const tire = op.tire ?? '#2a2c30';
  const back: V3 = [c[0] - axle[0] * t / 2, c[1] - axle[1] * t / 2, c[2]], front: V3 = [c[0] + axle[0] * t / 2, c[1] + axle[1] * t / 2, c[2]];
  // which face of the wheel the camera sees
  const wy = axle[0] * o.s + axle[1] * o.c;
  const [far, near] = wy >= 0 ? [back, front] : [front, back];
  const nl = shadeL(wy >= 0 ? axle : [-axle[0], -axle[1], -axle[2]]);
  plane(far, u, v, (q) => { q.beginPath(); q.arc(0, 0, r, 0, TAU); q.lineWidth = r * 0.18; q.strokeStyle = lit(tire, 0.6); q.stroke(); });
  // tread between the two rims
  for (let k = 1; k <= 3; k++) {
    const m: V3 = [far[0] + (near[0] - far[0]) * k / 4, far[1] + (near[1] - far[1]) * k / 4, far[2]];
    plane(m, u, v, (q) => { q.beginPath(); q.arc(0, 0, r, 0, TAU); q.lineWidth = r * 0.2; q.strokeStyle = lit(tire, 0.75); q.stroke(); });
  }
  plane(near, u, v, (q) => {
    for (let i = 0; i < n; i++) {
      const a = (i * TAU) / n;
      q.beginPath(); q.moveTo(Math.cos(a) * r * 0.16, Math.sin(a) * r * 0.16); q.lineTo(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86);
      q.lineWidth = r * 0.12; q.strokeStyle = 'rgba(14,16,22,0.55)'; q.stroke();
      q.lineWidth = r * 0.075; q.strokeStyle = lit(col, nl); q.stroke();
    }
    q.beginPath(); q.arc(0, 0, r * 0.88, 0, TAU); q.lineWidth = r * 0.12; q.strokeStyle = lit(col, nl * 0.95); q.stroke();
    q.beginPath(); q.arc(0, 0, r, 0, TAU); q.lineWidth = r * 0.16; q.strokeStyle = lit(tire, nl); q.stroke();
    q.beginPath(); q.arc(0, 0, r * 1.07, 0, TAU); q.lineWidth = r * 0.03; q.strokeStyle = 'rgba(14,16,22,0.6)'; q.stroke();
    q.beginPath(); q.arc(0, 0, r * 0.2, 0, TAU); q.fillStyle = lit(op.hub ?? '#b89a50', nl); q.fill(); q.lineWidth = r * 0.04; q.strokeStyle = 'rgba(14,16,22,0.6)'; q.stroke();
  });
}
function flag(base: V3, h: number, w: number, col: string, wave = 1, emblem?: (q: G) => void) {
  tube(base, [base[0], base[1], base[2] + h], 0.012, '#3a3026', { edge: 0.2 });
  plane([base[0], base[1], base[2] + h], [1, 0, 0], [0, 0, -1], (q) => {
    q.beginPath(); q.moveTo(0, 0);
    q.bezierCurveTo(w * 0.35, -0.04 * wave, w * 0.65, 0.04 * wave, w, 0.01 * wave);
    q.lineTo(w * 0.95, w * 0.55); q.bezierCurveTo(w * 0.65, w * 0.6, w * 0.35, w * 0.48, 0, w * 0.55); q.closePath();
    const gr = q.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, lit(col, 1.05)); gr.addColorStop(0.5, lit(col, 0.85)); gr.addColorStop(1, lit(col, 1.0));
    q.fillStyle = gr; q.fill(); q.lineWidth = 0.008; q.strokeStyle = 'rgba(14,16,22,0.45)'; q.stroke();
    if (emblem) emblem(q);
  });
}
function ground(fn: () => void) { if (PASS === 'draw') fn(); }
function addLight(x: number, y: number, z: number, r: number, col: string, a = 1) {
  if (PASS !== 'draw') return;
  const [sx, sy] = P(x, y, z);
  LIGHTS.push({ x: sx, y: sy, r: r * S, col, a });
}
function glowS(x: number, y: number, r: number, col: string, a = 1) {
  g.save(); g.globalCompositeOperation = 'lighter';
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, rgba(mix(col, '#ffffff', 0.5), a)); gr.addColorStop(0.3, rgba(col, a * 0.5)); gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore();
}
function puff(x: number, y: number, r: number, a: number, col = '#d8dcdc') {
  // soft-shaded smoke ball (lit from the north-west), screen px
  const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
  gr.addColorStop(0, rgba(mix(col, '#ffffff', 0.4), a)); gr.addColorStop(0.6, rgba(col, a * 0.85)); gr.addColorStop(0.85, rgba(mix(col, '#40484c', 0.4), a * 0.5)); gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
}
function roleRing(col: string) {
  ground(() => {
    const [cx, cy] = P(0, 0, 0); const R = 0.46 * o.k * S;
    g.save();
    g.beginPath(); g.arc(cx, cy, R, 0, TAU);
    const gr = g.createRadialGradient(cx, cy, R * 0.6, cx, cy, R);
    gr.addColorStop(0, rgba(col, 0)); gr.addColorStop(1, rgba(col, 0.18)); g.fillStyle = gr; g.fill();
    g.strokeStyle = rgba(col, 0.75); g.lineWidth = Math.max(1, S / 45); g.stroke();
    g.strokeStyle = rgba('#ffffff', 0.35); g.lineWidth = Math.max(0.5, S / 150); g.stroke();
    g.restore();
  });
}
// Parts of one model drawn back to front by ground depth.
function parts(list: [V3, () => void][]) {
  list.map(([p, fn]) => ({ d: worldDepth(p[0], p[1]) + p[2] * 0.0005, fn })).sort((a, b) => a.d - b.d).forEach((q) => q.fn());
}

// ---------- palette ----------
const IRON = '#5a6068', BRASS = '#c09a48', COPPER = '#c0703e', WOOD = '#8a6440', BRICK = '#a2553e', STONE = '#9a968a', SLATE = '#5c6670';
const PAINT: Record<Role, string> = {
  shooter: '#1fb8d8', bombard: '#3f68d8', snare: '#8fd0ee', storm: '#8a5ad8', marksman: '#22c89a', plague: '#78d020', rally: '#e8eef6', treasury: '#e8b820',
};

// ---------- towers ----------

function gatling(aim: number, fire: boolean) {
  const col = PAINT.shooter;
  cyl(0, 0, 0, 0.4, 0.06, STONE, { top: '#a8a498' });
  ground(() => { const [cx, cy] = P(0, 0, 0.06); g.beginPath(); g.ellipse(cx, cy, 0.31 * S, 0.31 * F * S, 0, 0, TAU); g.strokeStyle = 'rgba(30,30,30,0.35)'; g.lineWidth = 1; g.stroke(); });
  const base = { x: o.x, y: o.y };
  at(base.x, base.y, aim);
  const ax: V3 = [0, 1, 0];
  const barrels: [V3, () => void][] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6, yy = Math.cos(a) * 0.04, zz = 0.3 + Math.sin(a) * 0.04;
    barrels.push([[0.3, yy, zz], () => tube([0.04, yy, zz], [0.56, yy, zz], 0.017, '#4a5058', { cap: '#101215' })]);
  }
  parts([
    [[-0.25, 0, 0.05], () => box(-0.47, -0.045, 0.04, 0.42, 0.09, 0.07, WOOD)],
    [[-0.03, -0.27, 0.17], () => wheel([-0.03, -0.27, 0.19], ax, 0.19, WOOD, { spokes: 10 })],
    [[-0.03, 0, 0.17], () => box(-0.06, -0.25, 0.16, 0.06, 0.5, 0.05, IRON)],
    [[-0.07, 0, 0.2], () => box(-0.2, -0.09, 0.2, 0.26, 0.18, 0.14, BRASS)],
    [[-0.12, 0, 0.34], () => { box(-0.17, -0.06, 0.34, 0.11, 0.12, 0.16, col); box(-0.165, -0.055, 0.5, 0.1, 0.11, 0.02, '#202428'); }],
    ...barrels,
    [[0.22, 0, 0.3], () => { tube([0.2, 0, 0.3], [0.24, 0, 0.3], 0.07, BRASS); tube([0.44, 0, 0.3], [0.48, 0, 0.3], 0.07, BRASS); tube([0.54, 0, 0.3], [0.58, 0, 0.3], 0.065, BRASS, { cap: '#16181a' }); }],
    // gun shield: a painted plate with a sight slot
    [[0.1, 0, 0.3], () => {
      for (const sd of [-1, 1]) box(0.08, sd > 0 ? 0.07 : -0.24, 0.14, 0.025, 0.17, 0.32, col, { south: col });
      box(0.08, -0.07, 0.38, 0.025, 0.14, 0.08, col);
    }],
    [[-0.03, 0.27, 0.17], () => wheel([-0.03, 0.27, 0.19], ax, 0.19, WOOD, { spokes: 10 })],
    [[-0.1, 0.12, 0.3], () => { tube([-0.1, 0.1, 0.27], [-0.1, 0.17, 0.27], 0.012, IRON); tube([-0.1, 0.17, 0.27], [-0.16, 0.17, 0.33], 0.01, IRON); ball(-0.16, 0.17, 0.34, 0.022, '#8a2a1a'); }],
  ]);
  if (fire) {
    const [mx, my] = P(0.66, 0, 0.3);
    if (PASS === 'draw') { muzzleFlash(mx, my, 0.22 * S, Math.atan2(P(1, 0, 0.3)[1] - my, P(1, 0, 0.3)[0] - mx)); addLight(0.66, 0, 0.3, 0.9, '#ffd080', 0.8); }
  }
  at(base.x, base.y, 0);
  flag([-0.3, -0.3, 0.06], 0.6, 0.22, col, 1);
}

function cannon(aim: number, fire: boolean) {
  const col = PAINT.bombard;
  // timber gun platform
  box(-0.42, -0.42, 0, 0.84, 0.84, 0.05, '#8a7050', { top: '#9c7e5a' });
  ground(() => { for (let k = 1; k < 6; k++) { const a = P(-0.42 + k * 0.14, -0.42, 0.05), b = P(-0.42 + k * 0.14, 0.42, 0.05); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.strokeStyle = 'rgba(40,24,10,0.35)'; g.lineWidth = 1; g.stroke(); } });
  const base = { x: o.x, y: o.y };
  // cannonball pyramid at the back corner
  at(base.x, base.y, 0);
  const R = 0.042;
  const balls: [V3, () => void][] = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const p: V3 = [-0.28 + (i - 1) * R * 2, -0.26 + (j - 1) * R * 2, 0.05 + R]; balls.push([p, () => ball(p[0], p[1], p[2], R, '#2e3236')]); }
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const p: V3 = [-0.28 + (i - 0.5) * R * 2, -0.26 + (j - 0.5) * R * 2, 0.05 + R * 2.4]; balls.push([p, () => ball(p[0], p[1], p[2], R, '#33373c')]); }
  balls.push([[-0.28, -0.26, 0.05 + R * 3.8], () => ball(-0.28, -0.26, 0.05 + R * 3.8, R, '#383c42')]);
  parts(balls);
  at(base.x, base.y, aim);
  const ax: V3 = [0, 1, 0];
  const barrel = () => {
    tube([-0.24, 0, 0.36], [0.5, 0, 0.42], 0.1, '#3c4248', { cap: '#3c4248' });
    tube([0.48, 0, 0.418], [0.6, 0, 0.428], 0.115, '#40464c', { cap: '#08090a' });
    for (const x of [-0.14, 0.06, 0.3]) tube([x, 0, 0.36 + (x + 0.24) * 0.08], [x + 0.03, 0, 0.36 + (x + 0.27) * 0.08], 0.108, '#2c3036');
    ball(-0.28, 0, 0.36, 0.045, '#3c4248');
    tube([0, -0.12, 0.38], [0, 0.12, 0.38], 0.03, BRASS);
  };
  parts([
    [[-0.3, 0, 0.1], () => box(-0.56, -0.07, 0.05, 0.5, 0.14, 0.1, col)],
    [[0, -0.33, 0.28], () => wheel([0, -0.33, 0.31], ax, 0.3, WOOD, { spokes: 12, thick: 0.06 })],
    [[0, 0, 0.29], () => { box(-0.05, -0.31, 0.28, 0.07, 0.62, 0.06, IRON); for (const sd of [-1, 1]) box(-0.22, sd > 0 ? 0.1 : -0.16, 0.18, 0.36, 0.06, 0.18, col); }],
    [[0.1, 0, 0.4], barrel],
    [[0, 0.33, 0.28], () => wheel([0, 0.33, 0.31], ax, 0.3, WOOD, { spokes: 12, thick: 0.06 })],
  ]);
  if (fire && PASS === 'draw') {
    const [mx, my] = P(0.66, 0, 0.43); const [nx, ny] = P(1.2, 0, 0.45);
    muzzleFlash(mx, my, 0.32 * S, Math.atan2(ny - my, nx - mx));
    for (let k = 0; k < 7; k++) puff(mx + (nx - mx) * 0.12 * k + Math.sin(k * 2) * 4, my + (ny - my) * 0.12 * k - k * 3, (0.08 + k * 0.025) * S, 0.75 - k * 0.07, '#d8d4cc');
    addLight(0.66, 0, 0.43, 1.2, '#ffc070', 0.9);
  }
  at(base.x, base.y, 0);
}

function barbedWire(seed: number) {
  const col = PAINT.snare;
  const rnd = mulberry32(seed);
  ground(() => {
    const [cx, cy] = P(0, 0, 0);
    g.beginPath(); g.ellipse(cx, cy, 0.43 * S, 0.43 * S * F, 0, 0, TAU); g.fillStyle = '#7a6a52'; g.fill();
    for (let i = 0; i < 60; i++) { const a = rnd() * TAU, r = rnd() * 0.42; g.fillStyle = rnd() < 0.5 ? 'rgba(60,46,30,0.5)' : 'rgba(170,160,140,0.4)'; g.fillRect(cx + Math.cos(a) * r * S, cy + Math.sin(a) * r * S * F, 2, 2); }
  });
  const R = 0.31, N = 14;
  const items: [V3, () => void][] = [];
  for (let k = 0; k < N; k++) {
    const a = (k * TAU) / N, cx = Math.cos(a) * R, cy = Math.sin(a) * R;
    const u: V3 = [Math.cos(a), Math.sin(a), 0], v: V3 = [0, 0, 1];
    items.push([[cx, cy, 0.1], () => {
      if (PASS === 'shadow') { hull([[cx - 0.08 * u[0], cy - 0.08 * u[1], 0], [cx + 0.08 * u[0], cy + 0.08 * u[1], 0], [cx, cy, 0.17]]); return; }
      plane([cx, cy, 0.125], u, v, (q) => {
        q.beginPath(); q.ellipse(0, 0, 0.11, 0.12, 0, 0, TAU);
        q.lineWidth = 0.022; q.strokeStyle = 'rgba(30,34,40,0.9)'; q.stroke();
        q.lineWidth = 0.011; q.strokeStyle = mix(col, '#ffffff', 0.25); q.stroke();
        for (let b = 0; b < 4; b++) { const t = b * 1.6 + 0.4; q.beginPath(); q.moveTo(Math.cos(t) * 0.11 - 0.016, Math.sin(t) * 0.12 - 0.016); q.lineTo(Math.cos(t) * 0.11 + 0.016, Math.sin(t) * 0.12 + 0.016); q.lineWidth = 0.009; q.strokeStyle = '#c8d4dc'; q.stroke(); }
      });
    }]);
  }
  for (let k = 0; k < 4; k++) {
    const a = (k * TAU) / 4 + Math.PI / 4, px = Math.cos(a) * R, py = Math.sin(a) * R;
    items.push([[px, py, 0.1], () => { tube([px - 0.08, py, 0], [px + 0.08, py, 0.3], 0.022, col); tube([px + 0.08, py, 0], [px - 0.08, py, 0.3], 0.022, col); }]);
  }
  // hand winch in the middle, painted ice blue, with a frosted lamp
  items.push([[0, 0, 0.2], () => {
    box(-0.15, -0.09, 0, 0.05, 0.18, 0.28, col); box(0.1, -0.09, 0, 0.05, 0.18, 0.28, col);
    box(-0.15, -0.09, 0, 0.3, 0.18, 0.04, IRON);
    tube([-0.11, 0, 0.2], [0.11, 0, 0.2], 0.075, '#7a8086');
    if (PASS === 'draw') {
      for (let k = 0; k < 9; k++) { const x = -0.1 + k * 0.025; const A = P(x, 0, 0.2 + 0.075 * 0.7), B = P(x + 0.01, 0, 0.2 - 0.075 * 0.7); g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.strokeStyle = k % 2 ? 'rgba(20,24,30,0.6)' : rgba(mix(col, '#ffffff', 0.5), 0.8); g.lineWidth = Math.max(1, S / 90); g.stroke(); }
    }
    tube([0.15, 0, 0.2], [0.22, 0, 0.2], 0.012, IRON); tube([0.22, 0, 0.2], [0.22, 0.06, 0.12], 0.01, IRON); ball(0.22, 0.06, 0.12, 0.022, '#6a2a1a');
    tube([-0.13, -0.08, 0.28], [-0.13, -0.08, 0.45], 0.012, IRON);
    ball(-0.13, -0.08, 0.48, 0.035, mix(col, '#ffffff', 0.4));
    if (PASS === 'draw') { const [lx, ly] = P(-0.13, -0.08, 0.48); glowS(lx, ly, 0.12 * S, col, 0.5); addLight(-0.13, -0.08, 0.48, 1.0, col, 0.9); }
  }]);
  parts(items);
  // frost glints
  if (PASS === 'draw') for (let k = 0; k < 7; k++) { const a = rnd() * TAU; const [x, y] = P(Math.cos(a) * R, Math.sin(a) * R, 0.1 + rnd() * 0.1); sparkle(x, y, 0.05 * S, '#ffffff'); }
}

function factory(fire: boolean) {
  const col = PAINT.treasury;
  const x0 = -0.4, y0 = -0.36, w = 0.76, d = 0.72, h = 0.34;
  const yS = y0 + d;
  box(x0, y0, 0, w, d, h, BRICK, { top: '#7a4a3a' });
  // front wall: windows, door, painted gold trim
  if (PASS === 'draw') {
    for (const x of [x0 + 0.08, x0 + 0.24, x0 + 0.52, x0 + 0.64]) {
      poly([[x, yS, 0.12], [x + 0.08, yS, 0.12], [x + 0.08, yS, 0.28], [x, yS, 0.28]], '#2a3440', 0.5);
      poly([[x + 0.01, yS, 0.13], [x + 0.07, yS, 0.13], [x + 0.07, yS, 0.2], [x + 0.01, yS, 0.2]], '#6a8090', 0);
      addLight(x + 0.04, yS, 0.2, 0.35, '#ffc860', 0.8);
    }
    poly([[x0 + 0.36, yS, 0], [x0 + 0.46, yS, 0], [x0 + 0.46, yS, 0.22], [x0 + 0.36, yS, 0.22]], lit(col, 0.7), 0.5);
    poly([[x0, yS, h - 0.04], [x0 + w, yS, h - 0.04], [x0 + w, yS, h], [x0, yS, h]], shade(col, [0, 1, 0]), 0.3);
  }
  // saw-tooth roof: two bays, glazed steep faces turned to the camera
  for (let t = 0; t < 2; t++) {
    const ya = y0 + t * d / 2, yb = ya + d / 2;
    const top = h + 0.3;
    if (PASS === 'shadow') { hull([[x0, ya, h], [x0 + w, ya, h], [x0, ya, top], [x0 + w, ya, top], [x0, yb, h], [x0 + w, yb, h]]); continue; }
    // sloped slate face rising to the south ridge
    poly([[x0, ya, h], [x0 + w, ya, h], [x0 + w, yb - 0.02, top], [x0, yb - 0.02, top]], shade(SLATE, [0, -0.7, 0.7]), 0.4);
    // glazed face (gold-framed north light)
    poly([[x0, yb - 0.02, top], [x0 + w, yb - 0.02, top], [x0 + w, yb, h], [x0, yb, h]], '#7a96a6', 0.45);
    for (let x = x0 + 0.06; x < x0 + w; x += 0.1) { const A = P(x, yb - 0.02, top), B = P(x, yb, h); g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.strokeStyle = lit(col, 0.85); g.lineWidth = Math.max(1, S / 80); g.stroke(); }
    const A = P(x0, yb - 0.01, (h + top) / 2), B = P(x0 + w, yb - 0.01, (h + top) / 2);
    g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.strokeStyle = lit(col, 0.8); g.lineWidth = Math.max(1, S / 90); g.stroke();
    const C = P(x0, yb - 0.02, top), D = P(x0 + w, yb - 0.02, top);
    g.beginPath(); g.moveTo(C[0], C[1]); g.lineTo(D[0], D[1]); g.strokeStyle = lit(col, 1.1); g.lineWidth = Math.max(1.2, S / 60); g.stroke();
    addLight(0, yb, (h + top) / 2, 0.6, col, 0.7);
  }
  // big gold gear on the east gable
  plane([x0 + w - 0.12, yS + 0.005, 0.24], [1, 0, 0], [0, 0, -1], (q) => {
    q.beginPath(); for (let i = 0; i <= 48; i++) { const a = (i * TAU) / 48 + 0.1, rr = i % 4 < 2 ? 0.16 : 0.125; if (i) q.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else q.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); } q.closePath();
    const gr = q.createLinearGradient(-0.16, -0.16, 0.16, 0.16); gr.addColorStop(0, lit(col, 1.25)); gr.addColorStop(1, lit(col, 0.6));
    q.fillStyle = gr; q.fill(); q.lineWidth = 0.01; q.strokeStyle = 'rgba(40,24,0,0.7)'; q.stroke();
    q.beginPath(); q.arc(0, 0, 0.08, 0, TAU); q.lineWidth = 0.02; q.stroke();
    for (let k = 0; k < 5; k++) { const a = (k * TAU) / 5; q.beginPath(); q.moveTo(0, 0); q.lineTo(Math.cos(a) * 0.08, Math.sin(a) * 0.08); q.stroke(); }
    q.beginPath(); q.arc(0, 0, 0.03, 0, TAU); q.fillStyle = lit(col, 1.3); q.fill();
  });
  // chimney
  cyl(0.24, -0.3, h, 0.085, 0.75, BRICK, { top: '#2a1a14' });
  band(0.24, -0.3, h + 0.6, 0.087, 0.05, '#2a2c30');
  band(0.24, -0.3, h + 0.3, 0.087, 0.04, col);
  if (PASS === 'draw') {
    const [cx, cy] = P(0.24, -0.3, h + 0.75);
    for (let k = 0; k < 8; k++) puff(cx + k * 0.06 * S, cy - k * 0.07 * S, (0.05 + k * 0.022) * S, 0.7 - k * 0.07, '#c8ccd0');
    if (fire) { const [qx, qy] = P(0, 0.1, 0.95); coin(qx, qy, 0.09 * S, col); }
  }
}

function sharpshooter(aim: number, fire: boolean) {
  const col = PAINT.marksman;
  const H = 0.98, b = 0.34, t = 0.22;
  const legs: [V3, V3][] = [[[-b, -b, 0], [-t, -t, H]], [[b, -b, 0], [t, -t, H]], [[-b, b, 0], [-t, t, H]], [[b, b, 0], [t, t, H]]];
  const lerp = (a: V3, c: V3, f: number): V3 => [a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f, a[2] + (c[2] - a[2]) * f];
  const braces = (i: number, j: number) => { const [a0, a1] = legs[i], [b0, b1] = legs[j]; for (const [f0, f1] of [[0.05, 0.5], [0.5, 0.95]]) { tube(lerp(a0, a1, f0), lerp(b0, b1, f1), 0.009, WOOD, { edge: 0.15 }); tube(lerp(b0, b1, f0), lerp(a0, a1, f1), 0.009, WOOD, { edge: 0.15 }); } };
  // back legs and braces, front legs, ladder
  tube(legs[0][0], legs[0][1], 0.022, WOOD); tube(legs[1][0], legs[1][1], 0.022, WOOD);
  braces(0, 1); braces(0, 2); braces(1, 3);
  tube(legs[2][0], legs[2][1], 0.022, WOOD); tube(legs[3][0], legs[3][1], 0.022, WOOD);
  braces(2, 3);
  // ladder up the south face
  tube([-0.06, b + 0.02, 0], [-0.06, t + 0.02, H], 0.01, '#6a4c30'); tube([0.06, b + 0.02, 0], [0.06, t + 0.02, H], 0.01, '#6a4c30');
  for (let k = 1; k < 8; k++) { const f = k / 8; tube([-0.06, b + 0.02 + (t - b) * f, H * f], [0.06, b + 0.02 + (t - b) * f, H * f], 0.006, '#6a4c30', { edge: 0 }); }
  // platform with painted rail
  box(-0.27, -0.27, H, 0.54, 0.54, 0.05, '#9a7a54', { top: '#a8885e' });
  const railH = 0.14;
  for (const [x, y] of [[-0.26, -0.26], [0.26, -0.26], [-0.26, 0.26], [0.26, 0.26]] as [number, number][]) tube([x, y, H + 0.05], [x, y, H + 0.05 + railH], 0.012, '#6a4c30');
  box(-0.27, -0.27, H + 0.05 + railH, 0.54, 0.025, 0.025, col);
  box(-0.27, -0.27, H + 0.05 + railH, 0.025, 0.54, 0.025, col);
  // the marksman: prone figure with a very long scoped rifle
  const base = { x: o.x, y: o.y };
  at(base.x, base.y, aim);
  parts([
    [[-0.08, 0, H + 0.1], () => { box(-0.2, -0.06, H + 0.05, 0.18, 0.12, 0.06, '#4a5a48'); ball(-0.0, 0, H + 0.12, 0.045, '#d8a878'); ball(-0.0, 0, H + 0.15, 0.04, '#2a3a2a'); }],
    [[0.2, 0, H + 0.12], () => {
      tube([-0.05, 0.02, H + 0.1], [0.12, 0.02, H + 0.11], 0.026, WOOD);
      tube([0.1, 0.02, H + 0.11], [0.74, 0.02, H + 0.12], 0.012, '#3a3e44', { cap: '#101214' });
      tube([0.0, 0.02, H + 0.16], [0.26, 0.02, H + 0.16], 0.02, BRASS, { cap: mix(col, '#ffffff', 0.5) });
      tube([0.32, -0.04, H + 0.05], [0.36, 0.02, H + 0.12], 0.006, IRON); tube([0.32, 0.08, H + 0.05], [0.36, 0.02, H + 0.12], 0.006, IRON);
      if (PASS === 'draw') { const [lx, ly] = P(0.27, 0.02, H + 0.16); glowS(lx, ly, 0.08 * S, col, 0.8); }
    }],
  ]);
  if (fire && PASS === 'draw') { const [mx, my] = P(0.8, 0.02, H + 0.12); const [nx, ny] = P(1.4, 0.02, H + 0.12); muzzleFlash(mx, my, 0.16 * S, Math.atan2(ny - my, nx - mx)); addLight(0.8, 0.02, H + 0.12, 0.6, '#ffe0a0', 0.6); }
  at(base.x, base.y, 0);
  box(-0.27, 0.245, H + 0.05 + railH, 0.54, 0.025, 0.025, col);
  box(0.245, -0.27, H + 0.05 + railH, 0.025, 0.54, 0.025, col);
  flag([-0.26, -0.26, H + 0.05], 0.36, 0.2, col, 1.2);
}

function signalTower(fire: boolean) {
  const col = PAINT.rally;
  // brick signal hut with a whistle, and an iron mast beside it
  box(-0.38, -0.2, 0, 0.42, 0.42 / F * 0.9, 0.3, BRICK, { top: '#6a4a3e' });
  if (PASS === 'shadow') hull([[-0.4, -0.22, 0.3], [0.06, -0.22, 0.3], [-0.17, 0.1, 0.44]]);
  else {
    const yS = -0.2 + 0.42 / F * 0.9;
    poly([[-0.4, -0.22, 0.3], [0.06, -0.22, 0.3], [0.06, yS + 0.02, 0.3], [-0.4, yS + 0.02, 0.3]], '#5a6068', 0.3);
    poly([[-0.4, (yS - 0.22) / 2, 0.44], [0.06, (yS - 0.22) / 2, 0.44], [0.06, yS + 0.02, 0.3], [-0.4, yS + 0.02, 0.3]], shade(SLATE, [0, 0.6, 0.8]), 0.4);
    poly([[-0.25, yS, 0], [-0.15, yS, 0], [-0.15, yS, 0.2], [-0.25, yS, 0.2]], '#3a2a20', 0.5);
    poly([[-0.07, yS, 0.1], [0.0, yS, 0.1], [0.0, yS, 0.2], [-0.07, yS, 0.2]], '#3a4a58', 0.5);
    addLight(-0.035, yS, 0.15, 0.3, '#ffd890', 0.7);
  }
  cyl(-0.1, -0.06, 0.44, 0.03, 0.12, BRASS);
  if (PASS === 'draw' && fire) { const [wx, wy] = P(-0.1, -0.06, 0.58); for (let k = 0; k < 7; k++) puff(wx + k * 0.05 * S, wy - k * 0.06 * S, (0.04 + k * 0.02) * S, 0.85 - k * 0.09, '#ffffff'); }
  // lattice mast
  const mx = 0.2, my = 0.0, H = 1.45;
  for (const [dx, dy] of [[-0.06, -0.06], [0.06, -0.06], [-0.06, 0.06], [0.06, 0.06]]) tube([mx + dx * 1.6, my + dy * 1.6, 0], [mx + dx * 0.6, my + dy * 0.6, H], 0.018, IRON);
  for (let k = 0; k < 7; k++) { const z0 = (k * H) / 7, z1 = ((k + 1) * H) / 7, s0 = 1.6 - (k / 7), s1 = 1.6 - ((k + 1) / 7); tube([mx - 0.06 * s0, my + 0.06 * s0, z0], [mx + 0.06 * s1, my + 0.06 * s1, z1], 0.006, IRON, { edge: 0 }); tube([mx + 0.06 * s0, my + 0.06 * s0, z0], [mx - 0.06 * s1, my + 0.06 * s1, z1], 0.006, IRON, { edge: 0 }); }
  box(mx - 0.07, my - 0.07, 0, 0.14, 0.14, 0.04, STONE);
  // semaphore arms (white, black bands), spectacle lamps
  const arm = (z: number, ang: number, L: number) => {
    plane([mx, my + 0.05, z], [1, 0, 0], [0, 0, -1], (q) => {
      q.save(); q.rotate(ang);
      q.beginPath(); q.moveTo(0.03, -0.045); q.lineTo(L, -0.075); q.lineTo(L, 0.075); q.lineTo(0.03, 0.045); q.closePath();
      q.fillStyle = '#f4f6f8'; q.fill(); q.lineWidth = 0.01; q.strokeStyle = 'rgba(14,16,22,0.6)'; q.stroke();
      q.fillStyle = '#1a1c20'; for (let k = 1; k < 3; k++) q.fillRect(0.03 + (k * (L - 0.03)) / 3 - 0.025, -0.075, 0.05, 0.15);
      q.beginPath(); q.arc(-0.04, 0, 0.045, 0, TAU); q.fillStyle = '#2a2c30'; q.fill();
      q.beginPath(); q.arc(-0.04, 0, 0.028, 0, TAU); q.fillStyle = '#fffbe8'; q.fill();
      q.restore();
    });
    if (PASS === 'shadow') hull([[mx, my, z], [mx + Math.cos(ang) * L, my, z - Math.sin(ang) * L * 0], [mx + Math.cos(ang) * L, my, z + 0.02]]);
  };
  arm(H - 0.06, -0.75, 0.6);
  arm(H - 0.4, Math.PI * 0.82, 0.52);
  ball(mx, my, H + 0.04, 0.045, '#e8eef6');
  if (PASS === 'draw') { const [lx, ly] = P(mx, my, H + 0.04); glowS(lx, ly, 0.14 * S, col, 0.9); addLight(mx, my, H + 0.04, 1.0, '#f0f6ff', 1); }
  flag([mx, my, H + 0.08], 0.0001, 0.001, col);
}

function chemWorks(aim: number, fire: boolean) {
  const col = PAINT.plague;
  box(-0.42, -0.42, 0, 0.84, 0.84, 0.05, '#8a8a84', { top: '#9a9a92' });
  // pipes
  tube([-0.1, -0.12, 0.3], [0.22, -0.12, 0.3], 0.03, COPPER); tube([0.22, -0.12, 0.3], [0.22, -0.12, 0.05], 0.03, COPPER);
  tube([-0.1, -0.12, 0.15], [-0.1, 0.22, 0.15], 0.028, COPPER);
  // big brass tank with a dome and green bands, sight glass
  cyl(-0.1, -0.12, 0.05, 0.24, 0.42, BRASS, { top: null });
  band(-0.1, -0.12, 0.12, 0.24, 0.04, col);
  band(-0.1, -0.12, 0.38, 0.24, 0.04, col);
  if (PASS === 'draw') {
    const [cx, cy] = P(-0.1, -0.12, 0.47); const rx = 0.24 * S, ry = 0.24 * F * S;
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, TAU); g.ellipse(cx, cy - ry * 0.1, rx, rx * 0.55, 0, Math.PI, 0);
    const gr = g.createRadialGradient(cx - rx * 0.4, cy - ry * 0.9, 1, cx, cy, rx);
    gr.addColorStop(0, lit(BRASS, 1.4)); gr.addColorStop(0.5, BRASS); gr.addColorStop(1, lit(BRASS, 0.6));
    g.fillStyle = gr; g.fill(); g.strokeStyle = 'rgba(14,16,22,0.35)'; g.lineWidth = 1; g.stroke();
    const sg = P(-0.1, 0.12 - 0.24 + 0.24, 0.25);
    g.fillStyle = '#163008'; g.fillRect(sg[0] - 0.03 * S, sg[1] - 0.08 * S, 0.06 * S, 0.12 * S);
    g.fillStyle = mix(col, '#ffffff', 0.25); g.fillRect(sg[0] - 0.02 * S, sg[1] - 0.04 * S, 0.04 * S, 0.075 * S);
    addLight(-0.1, 0.12, 0.25, 0.5, col, 0.9);
    for (let k = 0; k < 9; k++) { const a = Math.PI * (0.1 + k * 0.1); const [rx2, ry2] = P(-0.1 + Math.cos(a) * 0.24, -0.12 + Math.sin(a) * 0.24, 0.08); g.fillStyle = lit(BRASS, 0.5); g.beginPath(); g.arc(rx2, ry2, Math.max(1, S / 80), 0, TAU); g.fill(); }
  }
  ball(-0.1, -0.12, 0.6, 0.05, BRASS);
  // retort
  cyl(0.24, -0.24, 0.05, 0.09, 0.26, COPPER, { top: '#5a2a14' });
  ball(0.24, -0.24, 0.33, 0.06, COPPER);
  // vial rack
  box(-0.4, 0.18, 0.05, 0.3, 0.12, 0.04, WOOD);
  for (let k = 0; k < 4; k++) {
    const x = -0.36 + k * 0.075;
    cyl(x, 0.24, 0.09, 0.025, 0.12, '#a8e870', { edge: 0.3 });
    if (PASS === 'draw') { const [vx, vy] = P(x, 0.24, 0.16); glowS(vx, vy, 0.06 * S, col, 0.6); addLight(x, 0.24, 0.16, 0.25, col, 0.6); }
  }
  box(-0.4, 0.18, 0.2, 0.3, 0.12, 0.02, WOOD);
  // launcher: mortar tube angled at the target
  const base = { x: o.x, y: o.y };
  at(base.x + 0.22, base.y + 0.16 * F, aim);
  cyl(0, 0, 0.05, 0.08, 0.08, IRON);
  tube([-0.03, 0, 0.13], [0.16, 0, 0.42], 0.055, '#4a5048', { cap: '#203010' });
  tube([0.02, 0, 0.2], [0.05, 0, 0.245], 0.06, col);
  if (PASS === 'draw') { const [mx, my] = P(0.16, 0, 0.42); glowS(mx, my, 0.1 * S, col, fire ? 0.9 : 0.5); if (fire) for (let k = 0; k < 5; k++) puff(mx + k * 3, my - k * 5, (0.03 + k * 0.015) * S, 0.6 - k * 0.1, '#b8e890'); }
  at(base.x, base.y, 0);
}

function teslaCoil(seed: number, fire: boolean) {
  const col = PAINT.storm;
  // brick drum with a violet band, primary spiral on top
  cyl(0, 0, 0, 0.36, 0.16, BRICK, { top: '#8a7a70' });
  band(0, 0, 0.11, 0.362, 0.035, col);
  if (PASS === 'draw') { const [cx, cy] = P(0, 0, 0.16); for (let r = 0.14; r < 0.33; r += 0.03) { g.beginPath(); g.ellipse(cx, cy, r * S, r * F * S, 0, 0, TAU); g.strokeStyle = lit(COPPER, 1.1); g.lineWidth = Math.max(1, S / 70); g.stroke(); } }
  // insulator posts carrying the leads
  const ins: [V3, () => void][] = [];
  for (let k = 0; k < 3; k++) {
    const a = -Math.PI / 2 + (k * TAU) / 3 + 0.4, x = Math.cos(a) * 0.29, y = Math.sin(a) * 0.29;
    ins.push([[x, y, 0.2], () => { for (let s = 0; s < 4; s++) cyl(x, y, 0.16 + s * 0.04, 0.035 - s * 0.002, 0.03, '#e4e6e0', { edge: 0.25 }); ball(x, y, 0.33, 0.02, BRASS); }]);
  }
  // secondary coil: slim copper winding on a wooden former
  ins.push([[0, 0, 0.5], () => {
    cyl(0, 0, 0.16, 0.1, 0.66, COPPER, { top: '#3a2a20' });
    if (PASS === 'draw') for (let z = 0.2; z < 0.8; z += 0.025) { const A = P(-0.1, 0, z), B = P(0.1, 0, z); const [cx, cy] = P(0, 0, z); g.beginPath(); g.ellipse(cx, cy, (B[0] - A[0]) / 2, 0.1 * F * S, 0, 0.1, Math.PI - 0.1); g.strokeStyle = 'rgba(70,30,10,0.45)'; g.lineWidth = Math.max(0.6, S / 160); g.stroke(); }
    tube([0, 0, 0.8], [0, 0, 0.9], 0.02, '#8a8e94');
    // aluminium toroid on top
    if (PASS === 'shadow') { cyl(0, 0, 0.88, 0.28, 0.08, '#000'); return; }
    const [cx, cy] = P(0, 0, 0.93); const R = 0.21 * S, rr = 0.075 * S;
    g.beginPath(); g.ellipse(cx, cy, R + rr, (R + rr) * F, 0, 0, TAU); g.ellipse(cx, cy, Math.max(1, R - rr), Math.max(1, (R - rr) * F), 0, 0, TAU, true);
    const gr = g.createLinearGradient(cx, cy - (R + rr) * F - rr * 0.6, cx, cy + (R + rr) * F + rr * 0.6);
    gr.addColorStop(0, '#f4f6f8'); gr.addColorStop(0.3, '#a8b0ba'); gr.addColorStop(0.55, '#e8ecf0'); gr.addColorStop(0.8, '#6a727c'); gr.addColorStop(1, '#3a4048');
    g.fillStyle = gr; g.fill('evenodd');
    // front half thickness (shaded underside)
    g.beginPath(); g.ellipse(cx, cy + rr * 0.55, R + rr, (R + rr) * F, 0, 0, Math.PI); g.ellipse(cx, cy, R + rr, (R + rr) * F, 0, Math.PI, 0, true); g.closePath();
    g.fillStyle = '#5a626c'; g.fill();
    g.beginPath(); g.ellipse(cx, cy, R + rr, (R + rr) * F, 0, 0, TAU); g.strokeStyle = 'rgba(14,16,22,0.4)'; g.lineWidth = 1; g.stroke();
    g.beginPath(); g.ellipse(cx, cy - rr * 0.2, R, R * F, 0, Math.PI * 1.1, Math.PI * 1.6); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = Math.max(1, S / 60); g.stroke();
    addLight(0, 0, 0.93, 1.1, col, 1);
  }]);
  parts(ins);
  // Leyden jar bank at the front: glass jars with violet caps
  for (let k = 0; k < 3; k++) { const x = -0.12 + k * 0.12; cyl(x, 0.3, 0.0, 0.04, 0.13, '#b8c8d0', { top: col, edge: 0.3 }); }
  if (PASS === 'draw') {
    const rnd = mulberry32(seed);
    const n = fire ? 3 : 2;
    for (let k = 0; k < n; k++) { const a = rnd() * TAU; const [x0, y0] = P(Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0.93); const [x1, y1] = P(Math.cos(a + 0.4) * 0.5, Math.sin(a + 0.4) * 0.5, 0.75 + rnd() * 0.2); boltS([[x0, y0], [x1, y1]], col, S / 60, seed + k); }
  }
}

export interface TowerOpts { aim?: number; fire?: boolean; seed?: number }
// Draws a tower in the current pass, its ground contact at world tile (x, y).
function towerAt(role: Role, x: number, y: number, op: TowerOpts) {
  at(x, y, 0);
  if (PASS === 'draw') roleRing(ROLE_COLOR[role]);
  const aim = op.aim ?? yawTo(1, -1);
  const fire = op.fire ?? false;
  switch (role) {
    case 'shooter': gatling(aim, fire); break;
    case 'bombard': cannon(aim, fire); break;
    case 'snare': barbedWire(op.seed ?? 3); break;
    case 'treasury': factory(fire); break;
    case 'marksman': sharpshooter(aim, fire); break;
    case 'rally': signalTower(fire); break;
    case 'plague': chemWorks(aim, fire); break;
    case 'storm': teslaCoil(op.seed ?? 11, fire); break;
  }
}

// ---------- effects (screen space) ----------
function muzzleFlash(x: number, y: number, r: number, ang: number) {
  g.save(); g.translate(x, y); g.rotate(ang);
  g.beginPath(); g.moveTo(-r * 0.1, 0);
  for (let i = 0; i <= 8; i++) { const a = -0.9 + (i * 1.8) / 8, rr = i % 2 ? r * 0.45 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  g.closePath(); g.fillStyle = '#ffb030'; g.fill();
  g.beginPath(); g.ellipse(r * 0.25, 0, r * 0.4, r * 0.22, 0, 0, TAU); g.fillStyle = '#fff4c0'; g.fill();
  g.restore();
  glowS(x, y, r * 1.6, '#ffb040', 0.6);
}
function sparkle(x: number, y: number, r: number, col: string) {
  g.save(); g.strokeStyle = col; g.lineWidth = Math.max(1, r / 6);
  g.beginPath(); g.moveTo(x - r, y); g.lineTo(x + r, y); g.moveTo(x, y - r); g.lineTo(x, y + r); g.stroke(); g.restore();
}
function coin(x: number, y: number, r: number, col: string) {
  g.beginPath(); g.ellipse(x, y, r * 0.75, r, 0, 0, TAU); g.fillStyle = lit(col, 0.7); g.fill();
  g.beginPath(); g.ellipse(x - r * 0.12, y, r * 0.65, r * 0.92, 0, 0, TAU); g.fillStyle = lit(col, 1.15); g.fill();
  g.beginPath(); g.ellipse(x - r * 0.12, y, r * 0.38, r * 0.6, 0, 0, TAU); g.strokeStyle = lit(col, 0.75); g.lineWidth = r * 0.12; g.stroke();
  sparkle(x - r * 0.5, y - r * 0.6, r * 0.5, '#ffffff');
}
function boltS(pts: [number, number][], col: string, w: number, seed: number) {
  const rnd = mulberry32(seed);
  g.beginPath();
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const L = Math.hypot(bx - ax, by - ay), n = Math.max(3, Math.ceil(L / (S * 0.08)));
    for (let k = 0; k <= n; k++) {
      const t = k / n, j = k === 0 || k === n ? 0 : (rnd() - 0.5) * S * 0.12;
      const x = ax + (bx - ax) * t - ((by - ay) / L) * j, y = ay + (by - ay) * t + ((bx - ax) / L) * j;
      if (i === 0 && k === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
  }
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
  g.globalCompositeOperation = 'lighter';
  g.shadowColor = col; g.shadowBlur = w * 6; g.strokeStyle = rgba(col, 0.8); g.lineWidth = w * 2.5; g.stroke();
  g.shadowBlur = 0; g.strokeStyle = '#ffffff'; g.lineWidth = w; g.stroke();
  g.restore();
}
function explosion(x: number, y: number, r: number, seed: number) {
  // chunky fireball with smoke crown and flying debris (screen px)
  const rnd = mulberry32(seed);
  for (let k = 0; k < 9; k++) { const a = rnd() * TAU, d = r * (0.5 + rnd() * 0.5); puff(x + Math.cos(a) * d, y - r * 0.4 + Math.sin(a) * d * 0.6, r * (0.35 + rnd() * 0.25), 0.85, '#5a5654'); }
  for (let k = 0; k < 8; k++) {
    const a = rnd() * TAU, d = r * rnd() * 0.5, rr = r * (0.35 + rnd() * 0.3);
    const cx = x + Math.cos(a) * d, cy = y - r * 0.2 + Math.sin(a) * d * 0.6;
    const gr = g.createRadialGradient(cx - rr * 0.2, cy - rr * 0.3, 0, cx, cy, rr);
    gr.addColorStop(0, '#fff8d0'); gr.addColorStop(0.35, '#ffd040'); gr.addColorStop(0.75, '#f07818'); gr.addColorStop(1, 'rgba(200,60,10,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, rr, 0, TAU); g.fill();
  }
  glowS(x, y - r * 0.2, r * 2.2, '#ff9a30', 0.7);
  for (let k = 0; k < 12; k++) { const a = -Math.PI * rnd(), d = r * (1 + rnd() * 0.9); g.fillStyle = k % 3 ? '#2a2420' : '#ffcf60'; g.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8 - r * 0.3, 2 + rnd() * 3, 2 + rnd() * 3); }
}
function damageText(x: number, y: number, txt: string, col = '#ffffff', size = 0.26) {
  g.save(); g.font = `700 ${size * S}px 'Chakra Petch', system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = size * S * 0.22; g.strokeStyle = 'rgba(20,14,10,0.85)'; g.lineJoin = 'round'; g.strokeText(txt, x, y);
  g.fillStyle = col; g.fillText(txt, x, y); g.restore();
}

// ---------- the red-team swarm ----------
type Unit = 'rifleman' | 'saboteur' | 'dog' | 'rider' | 'brute' | 'shield' | 'cart' | 'bearer';
interface Foe { x: number; y: number; hx: number; hy: number; type: Unit; ph: number; d: number }
const RED = '#c42a26', RED_D = '#8a1a18';

function foeShadow(e: Foe) {
  if (!gs) return;
  const w = e.type === 'cart' ? 0.2 : e.type === 'dog' || e.type === 'rider' ? 0.16 : e.type === 'brute' ? 0.13 : 0.08;
  const h = e.type === 'brute' ? 0.55 : e.type === 'rider' ? 0.5 : e.type === 'cart' ? 0.35 : e.type === 'dog' ? 0.18 : 0.38;
  const [x, y] = W(e.x, e.y);
  gs.beginPath(); gs.ellipse(x + h * SHX * S * 0.5, y + h * SHY * S * 0.5, w * S + h * 0.18 * S, w * S * 0.55, 0.6, 0, TAU); gs.fillStyle = '#000'; gs.fill();
}

function figure(q: G, f: number, ph: number, coat: string, hat: 'shako' | 'cap' | 'helm' | 'none', back: boolean, extra?: (q: G) => void, scale = 1) {
  // a little soldier, feet at (0,0), about 0.36 tile tall, facing +x when f = 1
  q.save(); q.scale(f * scale, scale);
  const s = Math.sin(ph) * 0.035;
  const out = 'rgba(20,14,12,0.85)';
  q.lineCap = 'round'; q.lineJoin = 'round';
  // legs
  for (const [dx, c] of [[s, '#2a2a34'], [-s, '#3a3a46']] as [number, string][]) { q.beginPath(); q.moveTo(0, -0.13); q.lineTo(dx, -0.005); q.lineWidth = 0.05; q.strokeStyle = out; q.stroke(); q.lineWidth = 0.032; q.strokeStyle = c; q.stroke(); }
  // body (coat): lit left, shaded right
  q.beginPath(); q.moveTo(-0.055, -0.27); q.lineTo(0.055, -0.27); q.lineTo(0.065, -0.115); q.lineTo(-0.065, -0.115); q.closePath();
  const gr = q.createLinearGradient(-0.06, 0, 0.06, 0); gr.addColorStop(0, lit(coat, 1.2)); gr.addColorStop(0.55, coat); gr.addColorStop(1, lit(coat, 0.6));
  q.fillStyle = gr; q.fill(); q.lineWidth = 0.014; q.strokeStyle = out; q.stroke();
  if (back) { q.fillStyle = '#5a4a36'; q.fillRect(-0.05, -0.26, 0.1, 0.09); q.strokeRect(-0.05, -0.26, 0.1, 0.09); }
  else { q.beginPath(); q.moveTo(-0.05, -0.27); q.lineTo(0.05, -0.13); q.strokeStyle = '#e8e0d0'; q.lineWidth = 0.014; q.stroke(); }
  q.fillStyle = '#2a2018'; q.fillRect(-0.062, -0.155, 0.124, 0.018);
  // head
  q.beginPath(); q.arc(0.004, -0.305, 0.04, 0, TAU); q.fillStyle = back ? '#b88a60' : '#e2b48a'; q.fill(); q.lineWidth = 0.012; q.strokeStyle = out; q.stroke();
  if (hat === 'shako') { q.fillStyle = '#1e1e24'; q.fillRect(-0.035, -0.385, 0.075, 0.06); q.strokeRect(-0.035, -0.385, 0.075, 0.06); q.fillStyle = RED; q.fillRect(-0.035, -0.39, 0.075, 0.02); q.fillStyle = '#1e1e24'; q.fillRect(-0.04, -0.33, 0.09, 0.012); }
  if (hat === 'cap') { q.beginPath(); q.ellipse(0.005, -0.33, 0.046, 0.022, 0, Math.PI, 0); q.fillStyle = '#2a2a30'; q.fill(); q.fillRect(0, -0.335, 0.06, 0.01); }
  if (hat === 'helm') { q.beginPath(); q.arc(0.004, -0.315, 0.048, Math.PI, 0); q.fillStyle = '#8a9098'; q.fill(); q.stroke(); q.fillStyle = RED; q.fillRect(-0.01, -0.39, 0.02, 0.06); }
  if (extra) extra(q);
  q.restore();
}

function drawFoe(e: Foe) {
  const [x, y] = W(e.x, e.y);
  const f = e.hx >= -0.2 ? 1 : -1;
  const back = e.hy < -0.7;
  g.save(); g.translate(x, y); g.scale(S, S);
  // contact shadow
  g.beginPath(); g.ellipse(0, 0, e.type === 'cart' ? 0.18 : e.type === 'brute' ? 0.11 : e.type === 'dog' || e.type === 'rider' ? 0.13 : 0.07, 0.035, 0, 0, TAU); g.fillStyle = `rgba(${SHADOW_RGB},0.45)`; g.fill();
  const out = 'rgba(20,14,12,0.85)';
  switch (e.type) {
    case 'rifleman':
      figure(g, f, e.ph, RED, 'shako', back, (q) => {
        q.beginPath(); q.moveTo(-0.07, -0.1); q.lineTo(0.06, -0.42); q.lineWidth = 0.03; q.strokeStyle = out; q.stroke(); q.lineWidth = 0.018; q.strokeStyle = '#7a5230'; q.stroke();
        q.beginPath(); q.moveTo(0.06, -0.42); q.lineTo(0.08, -0.48); q.lineWidth = 0.008; q.strokeStyle = '#d8dce0'; q.stroke();
      });
      break;
    case 'saboteur':
      g.translate(0, 0.01);
      figure(g, f, e.ph, '#4a4a52', 'cap', back, (q) => {
        q.fillStyle = RED; q.fillRect(-0.05, -0.27, 0.1, 0.035);
        q.beginPath(); q.arc(0.08, -0.16, 0.045, 0, TAU); q.fillStyle = '#1a1a1e'; q.fill(); q.lineWidth = 0.012; q.strokeStyle = out; q.stroke();
        q.beginPath(); q.moveTo(0.1, -0.2); q.quadraticCurveTo(0.12, -0.24, 0.14, -0.24); q.strokeStyle = '#d8c8a0'; q.lineWidth = 0.008; q.stroke();
        q.beginPath(); q.arc(0.145, -0.245, 0.014, 0, TAU); q.fillStyle = '#ffe060'; q.fill();
      }, 0.85);
      break;
    case 'bearer':
      figure(g, f, e.ph, RED, 'shako', back, (q) => {
        q.beginPath(); q.moveTo(0.05, -0.05); q.lineTo(0.05, -0.62); q.lineWidth = 0.022; q.strokeStyle = out; q.stroke(); q.lineWidth = 0.012; q.strokeStyle = '#8a6a40'; q.stroke();
        q.beginPath(); q.moveTo(0.05, -0.62); q.quadraticCurveTo(-0.08, -0.6, -0.18, -0.63); q.lineTo(-0.17, -0.48); q.quadraticCurveTo(-0.07, -0.47, 0.05, -0.49); q.closePath();
        q.fillStyle = RED; q.fill(); q.lineWidth = 0.01; q.strokeStyle = out; q.stroke();
        // emblem: a black ember with three tongues
        q.beginPath(); q.moveTo(-0.06, -0.52); q.lineTo(-0.085, -0.575); q.lineTo(-0.07, -0.56); q.lineTo(-0.06, -0.6); q.lineTo(-0.05, -0.56); q.lineTo(-0.035, -0.575); q.closePath(); q.fillStyle = '#1a1010'; q.fill();
        q.beginPath(); q.arc(-0.06, -0.55, 0.06, 0, TAU); q.strokeStyle = 'rgba(255,220,120,0.0)'; q.stroke();
      });
      break;
    case 'shield':
      figure(g, f, e.ph, RED, 'helm', back, (q) => {
        q.save(); q.translate(0.07, 0);
        q.beginPath(); q.rect(-0.012, -0.36, 0.06, 0.34);
        const gr = q.createLinearGradient(-0.012, 0, 0.05, 0); gr.addColorStop(0, '#a8b0b8'); gr.addColorStop(1, '#4a5058');
        q.fillStyle = gr; q.fill(); q.lineWidth = 0.012; q.strokeStyle = out; q.stroke();
        q.fillStyle = RED; q.fillRect(-0.01, -0.24, 0.056, 0.05);
        for (const yy of [-0.33, -0.05]) { q.beginPath(); q.arc(0.018, yy, 0.008, 0, TAU); q.fillStyle = '#e0e4e8'; q.fill(); }
        q.restore();
      });
      break;
    case 'brute':
      g.scale(1.45, 1.45);
      figure(g, f, e.ph, '#7a828c', 'helm', back, (q) => {
        q.fillStyle = RED; q.beginPath(); q.moveTo(-0.055, -0.27); q.lineTo(0.065, -0.14); q.lineTo(0.065, -0.115); q.lineTo(-0.065, -0.24); q.closePath(); q.fill();
        for (const [xx, yy] of [[-0.035, -0.24], [0.035, -0.24], [-0.04, -0.17], [0.04, -0.17]]) { q.beginPath(); q.arc(xx, yy, 0.007, 0, TAU); q.fillStyle = '#e0e4e8'; q.fill(); }
        q.beginPath(); q.moveTo(-0.05, -0.12); q.lineTo(0.1, -0.36); q.lineWidth = 0.022; q.strokeStyle = out; q.stroke(); q.lineWidth = 0.013; q.strokeStyle = '#6a4a2a'; q.stroke();
        q.fillStyle = '#3a3e44'; q.save(); q.translate(0.1, -0.36); q.rotate(-1.0); q.fillRect(-0.04, -0.025, 0.08, 0.05); q.strokeStyle = out; q.lineWidth = 0.01; q.strokeRect(-0.04, -0.025, 0.08, 0.05); q.restore();
      });
      break;
    case 'dog': {
      g.scale(f, 1);
      const s = Math.sin(e.ph) * 0.03;
      g.lineCap = 'round';
      for (const [lx, d] of [[-0.08, s], [-0.06, -s], [0.06, -s], [0.08, s]]) { g.beginPath(); g.moveTo(lx, -0.09); g.lineTo(lx + d, -0.005); g.lineWidth = 0.022; g.strokeStyle = '#1a1410'; g.stroke(); }
      g.beginPath(); g.ellipse(0, -0.11, 0.11, 0.045, -0.05, 0, TAU);
      const gr = g.createLinearGradient(0, -0.16, 0, -0.06); gr.addColorStop(0, '#6a4a30'); gr.addColorStop(1, '#2a1c12'); g.fillStyle = gr; g.fill(); g.lineWidth = 0.012; g.strokeStyle = out; g.stroke();
      g.beginPath(); g.ellipse(0.12, -0.15, 0.045, 0.035, -0.3, 0, TAU); g.fillStyle = '#5a3e28'; g.fill(); g.stroke();
      g.beginPath(); g.moveTo(0.11, -0.18); g.lineTo(0.1, -0.215); g.lineTo(0.125, -0.185); g.fillStyle = '#2a1c12'; g.fill();
      g.beginPath(); g.moveTo(-0.1, -0.13); g.quadraticCurveTo(-0.15, -0.17, -0.17, -0.15); g.lineWidth = 0.015; g.strokeStyle = '#3a2818'; g.stroke();
      g.fillStyle = RED; g.fillRect(0.075, -0.16, 0.02, 0.04); g.fillRect(-0.05, -0.155, 0.07, 0.025);
      break;
    }
    case 'rider': {
      g.scale(f, 1);
      const s = Math.sin(e.ph) * 0.05;
      for (const [lx, d] of [[-0.12, s], [-0.09, -s], [0.09, -s], [0.12, s]]) { g.beginPath(); g.moveTo(lx, -0.14); g.lineTo(lx + d, -0.005); g.lineWidth = 0.026; g.strokeStyle = '#1a1410'; g.stroke(); }
      g.beginPath(); g.ellipse(0, -0.18, 0.15, 0.06, 0, 0, TAU); const gr = g.createLinearGradient(0, -0.24, 0, -0.12); gr.addColorStop(0, '#8a5a34'); gr.addColorStop(1, '#3a2414'); g.fillStyle = gr; g.fill(); g.lineWidth = 0.012; g.strokeStyle = out; g.stroke();
      g.beginPath(); g.moveTo(0.12, -0.2); g.lineTo(0.19, -0.29); g.lineTo(0.22, -0.26); g.lineTo(0.15, -0.17); g.closePath(); g.fillStyle = '#6a4428'; g.fill(); g.stroke();
      g.fillStyle = RED; g.fillRect(-0.06, -0.24, 0.1, 0.05);
      g.translate(0, -0.17); figure(g, 1, 0, RED, 'shako', false, undefined, 0.8);
      break;
    }
    case 'cart': break;
  }
  g.restore();
  if (e.type === 'cart') {
    // small steam carrier: boiler, firebox, chimney, four wheels, red paint
    at(e.x, e.y, yawTo(e.hx, e.hy), 1);
    const ax: V3 = [0, 1, 0];
    parts([
      [[0, -0.1, 0.06], () => wheel([0.1, -0.1, 0.06], ax, 0.06, '#3a2a20', { spokes: 6 })],
      [[0, -0.1, 0.06], () => wheel([-0.12, -0.1, 0.06], ax, 0.06, '#3a2a20', { spokes: 6 })],
      [[0, 0, 0.12], () => { box(-0.17, -0.08, 0.06, 0.34, 0.16, 0.06, '#3a3a40'); box(-0.17, -0.08, 0.12, 0.13, 0.16, 0.11, RED); tube([-0.02, 0, 0.18], [0.17, 0, 0.18], 0.06, '#2a2c30', { cap: RED_D }); tube([0.09, 0, 0.22], [0.09, 0, 0.36], 0.02, '#1a1a1e', { cap: '#000' }); }],
      [[0, 0.1, 0.06], () => wheel([0.1, 0.1, 0.06], ax, 0.06, '#3a2a20', { spokes: 6 })],
      [[0, 0.1, 0.06], () => wheel([-0.12, 0.1, 0.06], ax, 0.06, '#3a2a20', { spokes: 6 })],
    ]);
    const [cx, cy] = P(0.09, 0, 0.38);
    for (let k = 0; k < 3; k++) puff(cx - e.hx * k * 0.06 * S, cy - k * 0.05 * S, (0.035 + k * 0.015) * S, 0.7 - k * 0.15, '#d0d0d0');
  }
}

function makeSwarm(path: Path, bossD: number): Foe[] {
  const rnd = mulberry32(2718);
  const out: Foe[] = [];
  const P0: PathPoint = { x: 0, y: 0, hx: 1, hy: 0 };
  let d = 0.1;
  for (let i = 0; i < 400 && out.length < 170; i++) {
    d += 0.06 + rnd() * 0.18 + (rnd() < 0.05 ? 0.8 : 0);
    if (Math.abs(d - bossD) < 1.35) d = bossD + 1.35;
    if (d > path.len - 1.2) break;
    const r = rnd();
    const type: Unit = r < 0.44 ? 'rifleman' : r < 0.6 ? 'saboteur' : r < 0.69 ? 'dog' : r < 0.72 ? 'rider' : r < 0.8 ? 'shield' : r < 0.86 ? 'brute' : r < 0.92 ? 'cart' : 'bearer';
    path.at(d, (rnd() - 0.5) * 0.62, P0);
    out.push({ x: P0.x, y: P0.y, hx: P0.hx, hy: P0.hy, type, ph: rnd() * TAU, d });
  }
  return out;
}

// ---------- boss: the Ironclad Locomotive ----------
function locomotive(hp: number) {
  const ax: V3 = [0, 1, 0];
  const plate = '#4a4e56', red = RED;
  const wheels = (sd: number): [V3, () => void][] => [-0.72, -0.4, 0.05, 0.42].map((x, i) => [[x, sd * 0.33, 0.18], () => wheel([x, sd * 0.33, i < 2 ? 0.2 : 0.17], ax, i < 2 ? 0.2 : 0.17, red, { spokes: 12, tire: '#2a2c30', hub: '#d8b860' })]);
  parts([
    ...wheels(-1),
    [[0, 0, 0.3], () => {
      box(-1.0, -0.3, 0.12, 2.0, 0.6, 0.12, '#2a2c30');
      // armoured lower hull with a red stripe
      box(-0.45, -0.3, 0.24, 1.25, 0.6, 0.3, plate);
      box(-0.45, -0.305, 0.4, 1.25, 0.61, 0.05, red, { noShadow: true });
      // boiler / smokebox (long cylinder) and casemate
      tube([-0.42, 0, 0.62], [0.95, 0, 0.62], 0.22, '#3e4248', { cap: '#2a2e34' });
      for (const x of [-0.2, 0.15, 0.5]) tube([x, 0, 0.62], [x + 0.04, 0, 0.62], 0.232, '#26282c');
      ball(0.97, 0, 0.62, 0.07, '#fff0c0');
      // cowcatcher ram
      if (PASS === 'draw') { face([[1.0, -0.3, 0.12], [1.0, 0.3, 0.12], [1.25, 0.0, 0.03]], '#3a3e44', [0.3, 0, 0.9], 0.4); face([[1.0, 0.3, 0.12], [1.25, 0.0, 0.03], [1.0, 0.3, 0.3], [1.0, 0.3, 0.3]], '#3a3e44', [0.5, 0.7, 0.2], 0.4); }
      else hull([[1.0, -0.3, 0.12], [1.0, 0.3, 0.12], [1.25, 0, 0.03]]);
      // smokestack and dome
      cyl(0.72, 0, 0.8, 0.075, 0.32, '#1e2024', { top: '#080808' });
      cyl(0.72, 0, 1.1, 0.105, 0.06, red, { top: '#100404' });
      cyl(0.25, 0, 0.8, 0.08, 0.08, '#b89a50');
      // armoured cab with gun slits, firebox glow
      box(-0.98, -0.32, 0.24, 0.52, 0.64, 0.6, plate, { top: '#5a5e66' });
      box(-1.0, -0.34, 0.84, 0.56, 0.68, 0.05, '#2e3238');
      box(-0.98, -0.325, 0.5, 0.52, 0.65, 0.05, red, { noShadow: true });
      if (PASS === 'draw') {
        for (const x of [-0.9, -0.74, -0.58]) for (const sd of [-1, 1]) { const yy = sd * 0.321; const A = P(x, yy, 0.66), B = P(x + 0.1, yy, 0.66); g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.strokeStyle = '#ffb050'; g.lineWidth = Math.max(1.5, S / 40); g.stroke(); addLight(x + 0.05, yy, 0.66, 0.3, '#ff9a40', 0.6); }
        const [fx, fy] = P(-0.45, 0.31, 0.38); glowS(fx, fy, 0.25 * S, '#ff8020', 0.9); addLight(-0.45, 0.3, 0.38, 0.9, '#ff8a30', 1);
        for (let x = -0.4; x < 0.8; x += 0.12) for (const sd of [-1, 1]) { const [rx, ry] = P(x, sd * 0.302, 0.3); g.fillStyle = '#9aa0a8'; g.beginPath(); g.arc(rx, ry, Math.max(1, S / 90), 0, TAU); g.fill(); }
      }
      // turret with a stubby gun on the cab roof
      cyl(-0.72, 0, 0.89, 0.17, 0.12, '#40444a', { top: '#50545c' });
      tube([-0.72, 0, 0.95], [-0.32, 0, 0.97], 0.035, '#2a2c30', { cap: '#000' });
      flag([-0.92, -0.28, 0.89], 0.4, 0.22, red, 1.3);
    }],
    ...wheels(1),
  ]);
  void hp;
}

// Draws the boss with its ground contact at world (x, y), heading (hx, hy).
function bossAt(x: number, y: number, hx: number, hy: number, hp: number) {
  at(x, y, yawTo(hx, hy), 1);
  locomotive(hp);
}
function bossBar(x: number, y: number, hp: number) {
  const [sx, sy] = W(x, y, 1.75);
  const w = 1.5 * S, h = Math.max(5, 0.1 * S);
  g.fillStyle = 'rgba(14,10,10,0.85)'; g.fillRect(sx - w / 2 - 2, sy - 2, w + 4, h + 4);
  const gr = g.createLinearGradient(0, sy, 0, sy + h); gr.addColorStop(0, '#ff6a50'); gr.addColorStop(1, '#b81818');
  g.fillStyle = gr; g.fillRect(sx - w / 2, sy, w * hp, h);
  g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(sx - w / 2, sy, w * hp, h * 0.3);
  g.fillStyle = 'rgba(255,255,255,0.15)'; for (let k = 1; k < 10; k++) g.fillRect(sx - w / 2 + (w * k) / 10, sy, 1, h);
  damageText(sx, sy - 0.2 * S, 'IRONCLAD', '#ffd0c0', 0.2);
}
function bossSmoke(x: number, y: number, hx: number, hy: number) {
  at(x, y, yawTo(hx, hy), 1);
  const [cx, cy] = P(0.72, 0, 1.16);
  const rnd = mulberry32(77);
  const bx = -hx, by = -hy; // trails behind the engine, rising
  for (let k = 0; k < 18; k++) {
    const t = k / 17;
    const px = cx + bx * t * 1.6 * S + (rnd() - 0.5) * 6, py = cy + by * t * 1.6 * S - t * 0.6 * S - Math.sin(t * 5) * 0.08 * S;
    puff(px, py, (0.08 + t * 0.28) * S, 0.82 - t * 0.55, mix('#4a4644', '#c0c4c4', t));
  }
}

// ---------- terrain ----------
function grass(rnd: () => number, x0: number, y0: number, x1: number, y1: number) {
  g.fillStyle = '#76844e'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  const area = (x1 - x0) * (y1 - y0);
  for (let i = 0; i < area * 6; i++) { const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0), r = 0.2 + rnd() * 0.6; const c = ['#6a7a44', '#84924e', '#7a8a52', '#8a8c58', '#687246'][Math.floor(rnd() * 5)]; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, rgba(c, 0.55)); gr.addColorStop(1, rgba(c, 0)); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i < area * 1.3; i++) { const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0), r = 0.15 + rnd() * 0.35; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(130,108,76,0.6)'); gr.addColorStop(0.7, 'rgba(130,108,76,0.3)'); gr.addColorStop(1, 'rgba(130,108,76,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i < area * 160; i++) { const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0); const l = rnd(); g.strokeStyle = l < 0.5 ? 'rgba(60,74,36,0.55)' : 'rgba(170,180,110,0.45)'; g.lineWidth = 0.012; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 0.03, y - 0.03 - rnd() * 0.03); g.stroke(); }
}
function bricksDay(rnd: () => number, x0: number, y0: number, x1: number, y1: number, kind: 'basket' | 'bond') {
  g.save(); g.beginPath(); g.roundRect(x0, y0, x1 - x0, y1 - y0, 0.06); g.clip();
  g.fillStyle = '#7a6e62'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  const brick = (x: number, y: number, w: number, h: number) => {
    const m = 0.008;
    g.fillStyle = mix('#a86a50', rnd() < 0.5 ? '#6a3a2a' : '#c08a6a', rnd() * 0.45);
    g.fillRect(x + m, y + m, w - m * 2, h - m * 2);
    g.fillStyle = 'rgba(255,240,220,0.18)'; g.fillRect(x + m, y + m, w - m * 2, 0.008);
    g.fillStyle = 'rgba(40,20,10,0.25)'; g.fillRect(x + m, y + h - m - 0.009, w - m * 2, 0.009);
  };
  if (kind === 'basket') { const u = 0.2; for (let y = Math.floor(y0 / u) * u; y < y1; y += u) for (let x = Math.floor(x0 / u) * u; x < x1; x += u) { if ((Math.round(x / u) + Math.round(y / u)) % 2) { brick(x, y, u, u / 2); brick(x, y + u / 2, u, u / 2); } else { brick(x, y, u / 2, u); brick(x + u / 2, y, u / 2, u); } } }
  else { const bh = 0.1, bw = 0.2; let row = 0; for (let y = Math.floor(y0 / bh) * bh; y < y1; y += bh, row++) for (let x = Math.floor(x0 / bw) * bw - (row % 2 ? bw / 2 : 0); x < x1; x += bw) brick(x, y, bw, bh); }
  for (let i = 0; i < (x1 - x0) * (y1 - y0) * 2.5; i++) { const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0), r = 0.1 + rnd() * 0.3; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(50,46,40,${0.12 + rnd() * 0.18})`); gr.addColorStop(1, 'rgba(50,46,40,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  g.restore();
  kerb(x0, y0, x1, y1);
}
function kerb(x0: number, y0: number, x1: number, y1: number) {
  g.beginPath(); g.roundRect(x0, y0, x1 - x0, y1 - y0, 0.06); g.strokeStyle = '#5a5850'; g.lineWidth = 0.05; g.stroke();
  g.beginPath(); g.roundRect(x0 + 0.012, y0 + 0.012, x1 - x0 - 0.024, y1 - y0 - 0.024, 0.05); g.strokeStyle = 'rgba(230,228,215,0.75)'; g.lineWidth = 0.018; g.stroke();
  // south/east lip in shade
  g.beginPath(); g.moveTo(x0 + 0.06, y1 + 0.02); g.lineTo(x1 - 0.03, y1 + 0.02); g.lineTo(x1 + 0.02, y1 - 0.03); g.lineTo(x1 + 0.02, y0 + 0.06); g.strokeStyle = `rgba(${SHADOW_RGB},0.4)`; g.lineWidth = 0.025; g.stroke();
}
function ironDay(rnd: () => number, x0: number, y0: number, x1: number, y1: number) {
  g.save(); g.beginPath(); g.roundRect(x0, y0, x1 - x0, y1 - y0, 0.04); g.clip();
  g.fillStyle = '#3a3e42'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  const pw = 0.66, ph = 0.5; let row = 0;
  for (let y = y0; y < y1; y += ph, row++) for (let x = x0 - (row % 2 ? 0.33 : 0.1); x < x1; x += pw) {
    const m = 0.014, b = 0.9 + rnd() * 0.2;
    g.fillStyle = mix('#8a9294', '#3a4044', 1 - b * 0.9); g.fillRect(x + m, y + m, pw - m * 2, ph - m * 2);
    g.save(); g.beginPath(); g.rect(x + 0.03, y + 0.03, pw - 0.06, ph - 0.06); g.clip();
    let k = 0;
    for (let ty = y + 0.03; ty < y + ph; ty += 0.045, k++) for (let tx = x + 0.03 + (k % 2) * 0.0225; tx < x + pw; tx += 0.045) { const s = k % 2 ? 1 : -1; g.beginPath(); g.moveTo(tx - 0.011, ty - 0.011 * s); g.lineTo(tx + 0.011, ty + 0.011 * s); g.strokeStyle = 'rgba(40,44,48,0.5)'; g.lineWidth = 0.011; g.stroke(); g.beginPath(); g.moveTo(tx - 0.011, ty - 0.011 * s - 0.005); g.lineTo(tx + 0.011, ty + 0.011 * s - 0.005); g.strokeStyle = 'rgba(240,244,244,0.4)'; g.lineWidth = 0.005; g.stroke(); }
    g.restore();
    g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(x + m, y + m, pw - m * 2, 0.01); g.fillRect(x + m, y + m, 0.01, ph - m * 2);
    g.fillStyle = 'rgba(30,34,38,0.5)'; g.fillRect(x + m, y + ph - m - 0.012, pw - m * 2, 0.012);
    for (let q = 0; q < 4; q++) { const rx = x + 0.04 + (q * (pw - 0.08)) / 3; for (const ry of [y + 0.035, y + ph - 0.035]) { g.beginPath(); g.arc(rx, ry, 0.013, 0, TAU); g.fillStyle = '#c8ccd0'; g.fill(); g.beginPath(); g.arc(rx + 0.004, ry + 0.004, 0.009, 0, TAU); g.fillStyle = '#4a4e52'; g.fill(); } }
    if (rnd() < 0.5) { const sx = x + rnd() * pw, sy = y + rnd() * ph, r = 0.08 + rnd() * 0.18; const rg = g.createRadialGradient(sx, sy, 0, sx, sy, r); rg.addColorStop(0, 'rgba(150,80,40,0.45)'); rg.addColorStop(1, 'rgba(150,80,40,0)'); g.fillStyle = rg; g.fillRect(sx - r, sy - r, r * 2, r * 2); }
  }
  g.restore();
  g.beginPath(); g.roundRect(x0, y0, x1 - x0, y1 - y0, 0.04); g.strokeStyle = '#2a2e32'; g.lineWidth = 0.045; g.stroke();
  g.beginPath(); g.moveTo(x0 + 0.05, y1 + 0.025); g.lineTo(x1 + 0.025, y1 + 0.025); g.lineTo(x1 + 0.025, y0 + 0.05); g.strokeStyle = `rgba(${SHADOW_RGB},0.5)`; g.lineWidth = 0.035; g.stroke();
}
function studs(x0: number, y0: number, x1: number, y1: number) {
  for (let y = Math.ceil(y0 + 0.01); y < y1 - 0.01; y++) for (let x = Math.ceil(x0 + 0.01); x < x1 - 0.01; x++) {
    g.beginPath(); g.arc(x, y, 0.03, 0, TAU); g.fillStyle = '#4a3e2a'; g.fill();
    g.beginPath(); g.arc(x - 0.006, y - 0.006, 0.02, 0, TAU); g.fillStyle = '#d8b868'; g.fill();
  }
}
function lanePath(path: Path, off = 0) {
  g.beginPath();
  for (let i = 0; i < path.n; i += 2) { const x = path.px[i] - path.ty[i] * off, y = path.py[i] + path.tx[i] * off; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
}
function street(rnd: () => number, path: Path) {
  const TW = 0.94;
  lanePath(path); g.strokeStyle = '#3a3a38'; g.lineWidth = TW + 0.12; g.stroke();
  lanePath(path); g.strokeStyle = '#c4c2b8'; g.lineWidth = TW + 0.05; g.stroke();
  lanePath(path); g.strokeStyle = '#56585a'; g.lineWidth = TW - 0.04; g.stroke();
  let row = 0;
  for (let d = 0; d < path.len; d += 0.105, row++) {
    const i = Math.min(path.n - 1, Math.round(d / 0.05));
    const px = path.px[i], py = path.py[i], tx = path.tx[i], ty = path.ty[i], nx = -ty, ny = tx;
    let o2 = -0.43 + (row % 2 ? 0.05 : 0);
    while (o2 < 0.43) {
      const w = 0.085 + rnd() * 0.04, c = Math.min(0.43, o2 + w) - 0.004, mid = (o2 + c) / 2, half = (c - o2) / 2;
      if (half > 0.015) {
        g.save(); g.translate(px + nx * mid, py + ny * mid); g.transform(tx, ty, nx, ny, 0, 0);
        g.fillStyle = mix(rnd() < 0.5 ? '#9a9c96' : '#8a8e8c', rnd() < 0.5 ? '#5a5c5a' : '#b8b4a8', rnd() * 0.4);
        g.beginPath(); g.roundRect(-0.045, -half, 0.09, half * 2, 0.018); g.fill();
        g.fillStyle = 'rgba(255,255,250,0.28)'; g.beginPath(); g.roundRect(-0.04, -half + 0.006, 0.028, half * 2 - 0.02, 0.01); g.fill();
        g.fillStyle = 'rgba(30,32,36,0.22)'; g.beginPath(); g.roundRect(0.012, -half + 0.01, 0.03, half * 2 - 0.016, 0.01); g.fill();
        g.restore();
      }
      o2 = c + 0.008;
    }
  }
  for (const off of [-0.17, 0.17]) {
    lanePath(path, off); g.strokeStyle = '#4a4c4c'; g.lineWidth = 0.06; g.stroke();
    lanePath(path, off + 0.012); g.strokeStyle = '#1e2022'; g.lineWidth = 0.02; g.stroke();
    lanePath(path, off - 0.012); g.strokeStyle = '#a0a6aa'; g.lineWidth = 0.022; g.stroke();
    lanePath(path, off - 0.018); g.strokeStyle = '#eef2f4'; g.lineWidth = 0.007; g.stroke();
  }
}
function manhole(x: number, y: number) {
  g.beginPath(); g.arc(x, y, 0.14, 0, TAU); g.fillStyle = '#3a3c3e'; g.fill();
  g.beginPath(); g.arc(x, y, 0.12, 0, TAU); g.fillStyle = '#6a6e70'; g.fill();
  g.save(); g.beginPath(); g.arc(x, y, 0.105, 0, TAU); g.clip(); g.strokeStyle = 'rgba(40,42,44,0.6)'; g.lineWidth = 0.01;
  for (let k = -5; k <= 5; k++) { g.beginPath(); g.moveTo(x + k * 0.022, y - 0.12); g.lineTo(x + k * 0.022, y + 0.12); g.stroke(); g.beginPath(); g.moveTo(x - 0.12, y + k * 0.022); g.lineTo(x + 0.12, y + k * 0.022); g.stroke(); }
  g.restore();
  g.beginPath(); g.arc(x - 0.01, y - 0.01, 0.115, Math.PI, Math.PI * 1.5); g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 0.012; g.stroke();
}
function puddleShape(x: number, y: number, s: number, seed: number) {
  const r = mulberry32(seed); g.beginPath();
  for (let k = 0; k <= 24; k++) { const a = (k * TAU) / 24, rr = s * (0.75 + r() * 0.4); const px = x + Math.cos(a) * rr * 1.4, py = y + Math.sin(a) * rr * 0.8; if (k) g.lineTo(px, py); else g.moveTo(px, py); }
  g.closePath();
}
function puddle(x: number, y: number, s: number) {
  puddleShape(x, y, s, Math.floor(x * 100 + y));
  const gr = g.createLinearGradient(x - s, y - s, x + s, y + s); gr.addColorStop(0, 'rgba(170,200,220,0.75)'); gr.addColorStop(0.5, 'rgba(110,140,160,0.7)'); gr.addColorStop(1, 'rgba(80,100,110,0.6)');
  g.fillStyle = gr; g.fill(); g.strokeStyle = 'rgba(60,56,50,0.5)'; g.lineWidth = 0.012; g.stroke();
  g.beginPath(); g.ellipse(x - s * 0.3, y - s * 0.15, s * 0.45, s * 0.12, -0.2, 0, TAU); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fill();
}
function canal(rnd: () => number, x0: number, y0: number, x1: number, y1: number) {
  // stone quay wall (a low drop) and water
  g.fillStyle = '#9a968a'; g.fillRect(x0, y0, x1 - x0, 0.1);
  g.fillStyle = '#6a665c'; g.fillRect(x0, y0 + 0.1, x1 - x0, 0.16);
  for (let x = x0; x < x1; x += 0.2) { g.fillStyle = 'rgba(30,30,28,0.35)'; g.fillRect(x, y0 + 0.1, 0.01, 0.16); }
  const wg = g.createLinearGradient(0, y0 + 0.26, 0, y1);
  wg.addColorStop(0, '#2a4a50'); wg.addColorStop(0.2, '#3e6a70'); wg.addColorStop(1, '#4a7a80');
  g.fillStyle = wg; g.fillRect(x0, y0 + 0.26, x1 - x0, y1 - y0 - 0.26);
  for (let i = 0; i < (x1 - x0) * (y1 - y0) * 40; i++) { const x = x0 + rnd() * (x1 - x0), y = y0 + 0.3 + rnd() * (y1 - y0 - 0.3); g.strokeStyle = `rgba(220,240,240,${0.15 + rnd() * 0.3})`; g.lineWidth = 0.01; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 0.06 + rnd() * 0.08, y); g.stroke(); }
}

// scenery drawables (3/4 view)
function lampPost(lit_: boolean) {
  cyl(0, 0, 0, 0.04, 0.05, '#2a2c30');
  tube([0, 0, 0.05], [0, 0, 0.88], 0.014, '#2a2e34');
  cyl(0, 0, 0.88, 0.05, 0.1, '#e8f0d8', { top: '#2a2e34', edge: 0.4 });
  if (PASS === 'draw') {
    const [x, y] = P(0, 0, 1.0); g.beginPath(); g.moveTo(x - 0.065 * S, y + 0.01 * S); g.lineTo(x, y - 0.05 * S); g.lineTo(x + 0.065 * S, y + 0.01 * S); g.closePath(); g.fillStyle = '#2a2e34'; g.fill();
    if (lit_) { const [lx, ly] = P(0, 0, 0.93); glowS(lx, ly, 0.1 * S, '#fff0c0', 0.5); }
    addLight(0, 0, 0.93, 1.8, '#ffe8a8', 1);
  }
}
function tree(seed: number, sc = 1) {
  const rnd = mulberry32(seed);
  tube([0, 0, 0], [0.02, 0, 0.5 * sc], 0.05 * sc, '#5a4430');
  const blobs: V3[] = [];
  for (let k = 0; k < 9; k++) { const a = rnd() * TAU, r = rnd() * 0.22 * sc; blobs.push([Math.cos(a) * r, Math.sin(a) * r * 0.8, (0.6 + rnd() * 0.35) * sc]); }
  blobs.sort((a, b) => a[1] - b[1] || a[2] - b[2]);
  for (const b of blobs) {
    if (PASS === 'shadow') { ball(b[0], b[1], b[2], 0.2 * sc, '#000'); continue; }
    const [x, y] = P(b[0], b[1], b[2]); const R = 0.2 * sc * S * (0.8 + rnd() * 0.4);
    const gr = g.createRadialGradient(x - R * 0.4, y - R * 0.45, R * 0.1, x, y, R);
    gr.addColorStop(0, '#9aae5a'); gr.addColorStop(0.5, '#5e7a36'); gr.addColorStop(1, '#2e4220');
    g.beginPath(); g.arc(x, y, R, 0, TAU); g.fillStyle = gr; g.fill();
    for (let i = 0; i < 6; i++) { const a = rnd() * TAU; g.fillStyle = rnd() < 0.5 ? 'rgba(180,200,110,0.6)' : 'rgba(30,50,20,0.4)'; g.beginPath(); g.arc(x + Math.cos(a) * R * 0.6, y + Math.sin(a) * R * 0.6, R * 0.18, 0, TAU); g.fill(); }
  }
}
function chimney(h: number, r: number) {
  cyl(0, 0, 0, r * 1.25, 0.16, BRICK, { top: '#7a4636' });
  cyl(0, 0, 0.16, r, h, BRICK, { top: '#100c0a' });
  band(0, 0, h * 0.55, r * 1.01, 0.04, '#2a2c30'); band(0, 0, h * 0.8, r * 1.01, 0.04, '#2a2c30');
  cyl(0, 0, h + 0.12, r * 1.15, 0.06, '#7a3e2e', { top: '#120c0a' });
  if (PASS === 'draw') { const [x, y] = P(0, 0, h + 0.18); g.beginPath(); g.ellipse(x, y, r * 0.7 * S, r * 0.7 * F * S, 0, 0, TAU); g.fillStyle = '#0a0606'; g.fill(); }
}
function chimneySmoke(x: number, y: number, h: number, seed: number, len = 2.2) {
  at(x, y); const [cx, cy] = P(0, 0, h + 0.2);
  const rnd = mulberry32(seed);
  for (let k = 0; k < 22; k++) { const t = k / 21; puff(cx + t * len * 0.75 * S + Math.sin(t * 6 + seed) * 0.1 * S, cy - t * len * 0.45 * S + (rnd() - 0.5) * 6, (0.08 + t * 0.32) * S, 0.8 - t * 0.6, mix('#6a6664', '#d8dcdc', Math.min(1, t * 1.6))); }
}
function gasometer() {
  const R = 0.88, H = 1.15;
  cyl(0, 0, 0, R * 0.92, H * 0.85, '#8a9a8a', { top: '#a8b4a6' });
  if (PASS === 'draw') {
    const [cx, cy] = P(0, 0, H * 0.85);
    for (const f of [0.35, 0.65]) { g.beginPath(); g.ellipse(cx, cy, R * 0.92 * f * S, R * 0.92 * f * F * S, 0, 0, TAU); g.strokeStyle = 'rgba(50,60,50,0.4)'; g.lineWidth = 1; g.stroke(); }
    for (let k = 0; k < 4; k++) { const z = 0.15 + k * 0.22; const [bx, by] = P(0, 0, z); g.beginPath(); g.ellipse(bx, by, R * 0.92 * S, R * 0.92 * F * S, 0, 0.05, Math.PI - 0.05); g.strokeStyle = 'rgba(40,50,40,0.45)'; g.lineWidth = 1.2; g.stroke(); }
  }
  // guide frame: columns and girder rings
  const cols: [V3, () => void][] = [];
  for (let k = 0; k < 12; k++) { const a = (k * TAU) / 12, x = Math.cos(a) * R, y = Math.sin(a) * R; cols.push([[x, y, 0.6], () => { cyl(x, y, 0, 0.04, H + 0.15, '#5a3a32', { top: '#3a2a22' }); }]); }
  const back = cols.filter((c) => worldDepth(c[0][0], c[0][1]) <= o.y), front = cols.filter((c) => worldDepth(c[0][0], c[0][1]) > o.y);
  parts(back);
  if (PASS === 'draw') for (const z of [H * 0.5, H + 0.12]) { const [cx, cy] = P(0, 0, z); g.beginPath(); g.ellipse(cx, cy, R * S, R * F * S, 0, 0, TAU); g.strokeStyle = '#4a3028'; g.lineWidth = Math.max(1.5, S / 35); g.stroke(); g.strokeStyle = 'rgba(255,220,200,0.25)'; g.lineWidth = 1; g.stroke(); }
  parts(front);
}
function waterTower() {
  for (const [x, y] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) tube([x * 1.2, y * 1.2, 0], [x * 0.85, y * 0.85, 1.0], 0.025, IRON);
  tube([-0.3, 0.3, 0.1], [0.3, 0.3, 0.9], 0.01, IRON); tube([0.3, 0.3, 0.1], [-0.3, 0.3, 0.9], 0.01, IRON);
  cyl(0, 0, 1.0, 0.36, 0.42, '#7a6050', { top: null });
  for (let k = 0; k < 3; k++) band(0, 0, 1.08 + k * 0.12, 0.362, 0.015, '#3a3030');
  cyl(0, 0, 1.42, 0.37, 0.02, '#4a4a48', { top: null });
  if (PASS === 'draw') { const [cx, cy] = P(0, 0, 1.44); g.beginPath(); g.moveTo(cx - 0.37 * S, cy); g.lineTo(cx, cy - 0.2 * S); g.lineTo(cx + 0.37 * S, cy); g.ellipse(cx, cy, 0.37 * S, 0.37 * F * S, 0, 0, Math.PI); g.closePath(); const gr = g.createLinearGradient(cx - 0.37 * S, 0, cx + 0.37 * S, 0); gr.addColorStop(0, '#8a9294'); gr.addColorStop(0.4, '#9aa2a4'); gr.addColorStop(1, '#3a4044'); g.fillStyle = gr; g.fill(); g.strokeStyle = 'rgba(14,16,22,0.4)'; g.lineWidth = 1; g.stroke(); }
  else hull([[0, 0, 1.64], [-0.37, 0, 1.44], [0.37, 0, 1.44]]);
}
function coalHeap(seed: number, rx: number, ry: number, h: number) {
  const rnd = mulberry32(seed);
  if (PASS === 'shadow') { hull([[-rx, 0, 0], [rx, 0, 0], [0, -ry, 0], [0, ry, 0], [0, 0, h]]); return; }
  const [cx, cy] = P(0, 0, 0);
  g.beginPath(); g.moveTo(cx - rx * S, cy); g.quadraticCurveTo(cx - rx * 0.4 * S, cy - h * K * S * 1.6, cx + rx * 0.1 * S, cy - h * K * S * 1.1); g.quadraticCurveTo(cx + rx * 0.6 * S, cy - h * K * S * 0.6, cx + rx * S, cy); g.ellipse(cx, cy, rx * S, ry * F * S, 0, 0, Math.PI); g.closePath();
  const gr = g.createLinearGradient(cx - rx * S, cy - h * S, cx + rx * S, cy); gr.addColorStop(0, '#5a5c60'); gr.addColorStop(0.5, '#2a2c30'); gr.addColorStop(1, '#141518');
  g.fillStyle = gr; g.fill();
  for (let i = 0; i < 70; i++) { const x = cx + (rnd() - 0.5) * rx * 1.7 * S, y = cy - rnd() * h * K * S * 1.0 + rnd() * ry * F * S * 0.6; g.fillStyle = rnd() < 0.5 ? 'rgba(220,230,235,0.5)' : 'rgba(0,0,0,0.4)'; g.fillRect(x, y, 2, 1.5); }
}
function crate(s: number) { box(-s / 2, -s / 2, 0, s, s, s * 0.85, '#a07a4e', { top: '#b88e5e' }); if (PASS === 'draw') { const a = P(-s / 2, s / 2, 0), b = P(s / 2, s / 2, s * 0.85); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.strokeStyle = 'rgba(60,40,20,0.6)'; g.lineWidth = Math.max(1, S / 70); g.stroke(); } }
function barrel(r: number) { cyl(0, 0, 0, r, r * 2.2, '#7a5634', { top: '#8a6640' }); band(0, 0, r * 0.4, r * 1.01, r * 0.18, '#3a3a3e'); band(0, 0, r * 1.6, r * 1.01, r * 0.18, '#3a3a3e'); }
function fence(len: number, dir: 'x' | 'y') {
  const n = Math.ceil(len / 0.18);
  for (let k = 0; k <= n; k++) { const t = (k * len) / n; const [x, y] = dir === 'x' ? [t, 0] : [0, t]; tube([x, y, 0], [x, y, 0.3], 0.01, '#2a2e34', { edge: 0.2 }); if (PASS === 'draw') ball(x, y, 0.31, 0.014, '#2a2e34'); }
  for (const z of [0.08, 0.24]) tube([0, 0, z], dir === 'x' ? [len, 0, z] : [0, len, z], 0.009, '#2a2e34', { edge: 0.1 });
}
function archFront(x0: number, x1: number, y: number, h: number, ax0: number, ax1: number, inner: string, emblem?: boolean) {
  // a brick front wall facing the camera (south), with a round-arched opening
  if (PASS === 'shadow') { hull([[x0, y - 0.1, 0], [x1, y - 0.1, 0], [x0, y - 0.1, h], [x1, y - 0.1, h]]); return; }
  const ar = (ax1 - ax0) / 2, acx = (ax0 + ax1) / 2, sp = h * 0.55;
  const wall = () => { g.beginPath(); const a = P(x0, y, 0), b = P(x1, y, h); g.rect(a[0], b[1], b[0] - a[0], a[1] - b[1]); };
  const open = () => { const a = P(ax0, y, 0), c = P(acx, y, sp); g.moveTo(a[0], a[1]); g.lineTo(a[0], c[1]); g.ellipse(c[0], c[1], ar * S, ar * K * S * 1.4, 0, Math.PI, 0); const b = P(ax1, y, 0); g.lineTo(b[0], b[1]); g.closePath(); };
  g.save(); wall(); open();
  g.fillStyle = shade(BRICK, [0, 1, 0]); g.fill('evenodd'); g.clip('evenodd');
  const a = P(x0, y, 0), b = P(x1, y, h); const bh = 0.06 * K * S * 1.2;
  let row = 0;
  for (let yy = a[1]; yy > b[1]; yy -= bh, row++) { g.fillStyle = 'rgba(60,30,20,0.35)'; g.fillRect(a[0], yy, b[0] - a[0], 1); for (let xx = a[0] + (row % 2 ? 0.06 * S : 0); xx < b[0]; xx += 0.12 * S) g.fillRect(xx, yy - bh, 1, bh); }
  for (let i = 0; i < 8; i++) { const xx = a[0] + Math.random() * (b[0] - a[0]); const sg = g.createLinearGradient(0, b[1], 0, a[1]); sg.addColorStop(0, 'rgba(30,24,20,0.35)'); sg.addColorStop(1, 'rgba(30,24,20,0)'); g.fillStyle = sg; g.fillRect(xx, b[1], 0.06 * S, a[1] - b[1]); }
  g.restore();
  g.save(); g.beginPath(); open(); g.fillStyle = inner; g.fill(); g.restore();
  // voussoirs + keystone
  const c = P(acx, y, sp);
  for (let k = 0; k <= 12; k++) { const t = Math.PI + (k * Math.PI) / 12; g.beginPath(); g.moveTo(c[0] + Math.cos(t) * ar * S, c[1] + Math.sin(t) * ar * K * S * 1.4); g.lineTo(c[0] + Math.cos(t) * (ar + 0.1) * S, c[1] + Math.sin(t) * (ar + 0.1) * K * S * 1.4); g.strokeStyle = k === 6 ? '#e8e4d8' : k % 2 ? '#b4b0a4' : '#cac6b8'; g.lineWidth = 0.075 * S; g.lineCap = 'butt'; g.stroke(); }
  g.lineCap = 'round';
  // coping
  const t0 = P(x0 - 0.03, y, h), t1 = P(x1 + 0.03, y, h);
  g.fillStyle = '#c8c4b8'; g.fillRect(t0[0], t0[1] - 0.06 * S, t1[0] - t0[0], 0.07 * S);
  g.fillStyle = 'rgba(40,40,36,0.35)'; g.fillRect(t0[0], t0[1] + 0.01 * S, t1[0] - t0[0], 0.015 * S);
  if (emblem) { const p = P(x0 + 0.35, y, h * 0.65); g.fillStyle = '#d8d4c8'; g.fillRect(p[0], p[1], 0.42 * S, 0.13 * S); g.fillStyle = '#3a3a36'; g.font = `bold ${0.09 * S}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('1880', p[0] + 0.21 * S, p[1] + 0.068 * S); }
}
function millFront(x0: number, x1: number, yS: number, depth: number, rnd: () => number) {
  // long brick mill: south wall with tall windows, saw-tooth roof with north lights rising behind
  const h = 0.55;
  if (PASS === 'shadow') { hull([[x0, yS - depth, 0], [x1, yS - depth, 0], [x1, yS, 0], [x0, yS, 0], [x0, yS, h + 0.3], [x1, yS, h + 0.3], [x0, yS - depth, h + 0.3], [x1, yS - depth, h + 0.3]]); return; }
  const a = P(x0, yS, 0), b = P(x1, yS, h);
  g.fillStyle = shade(BRICK, [0, 1, 0]); g.fillRect(a[0], b[1], b[0] - a[0], a[1] - b[1]);
  const bh = 0.05 * S; let row = 0;
  for (let yy = a[1]; yy > b[1]; yy -= bh, row++) { g.fillStyle = 'rgba(60,30,20,0.3)'; g.fillRect(a[0], yy, b[0] - a[0], 1); }
  for (let x = x0 + 0.2; x < x1 - 0.1; x += 0.34) {
    if (Math.abs(x - 7.6) < 0.3) continue;
    const p = P(x - 0.07, yS, 0.42), q = P(x + 0.07, yS, 0.08);
    g.fillStyle = '#c8c4b8'; g.fillRect(p[0] - 2, p[1] - 3, q[0] - p[0] + 4, q[1] - p[1] + 5);
    const wg = g.createLinearGradient(0, p[1], 0, q[1]); wg.addColorStop(0, '#9ab4c4'); wg.addColorStop(1, '#4a6070');
    g.fillStyle = wg; g.fillRect(p[0], p[1], q[0] - p[0], q[1] - p[1]);
    g.fillStyle = '#3a3a3a'; g.fillRect((p[0] + q[0]) / 2 - 0.5, p[1], 1, q[1] - p[1]); for (let k = 1; k < 4; k++) g.fillRect(p[0], p[1] + ((q[1] - p[1]) * k) / 4, q[0] - p[0], 1);
    LIGHTS.push({ x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2, r: 0.4 * S, col: '#ffd890', a: 0.9 });
  }
  // loading door
  const dp = P(7.35, yS, 0.4), dq = P(7.85, yS, 0);
  g.fillStyle = '#4a3020'; g.fillRect(dp[0], dp[1], dq[0] - dp[0], dq[1] - dp[1]);
  g.strokeStyle = '#2a1a10'; g.lineWidth = 1; for (let k = 1; k < 6; k++) { g.beginPath(); g.moveTo(dp[0] + ((dq[0] - dp[0]) * k) / 6, dp[1]); g.lineTo(dp[0] + ((dq[0] - dp[0]) * k) / 6, dq[1]); g.stroke(); }
  // cornice
  g.fillStyle = '#c8c4b8'; g.fillRect(a[0], b[1] - 0.04 * S, b[0] - a[0], 0.05 * S);
  // roof teeth (rising to the north), glazing facing the camera
  const teeth = 3, td = depth / teeth;
  for (let t = teeth - 1; t >= 0; t--) {
    const yb = yS - t * td, ya = yb - td;
    const top = h + 0.32;
    poly([[x0, ya, h], [x1, ya, h], [x1, yb, top], [x0, yb, top]], shade(SLATE, [0, -0.6, 0.8]), 0.35);
    poly([[x0, yb, top], [x1, yb, top], [x1, yb, h], [x0, yb, h]], '#8eaab8', 0.4);
    for (let x = x0 + 0.05; x < x1; x += 0.1) { const A = P(x, yb, top), B = P(x, yb, h); g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.strokeStyle = 'rgba(40,46,50,0.7)'; g.lineWidth = 1; g.stroke(); }
    const A = P(x0, yb, top), B = P(x1, yb, top); g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.strokeStyle = '#3a4048'; g.lineWidth = 2; g.stroke();
  }
  void rnd;
}

// ---------- the scene ----------
const LAMPS: [number, number][] = [
  [3.0, 1.97], [6.0, 1.97], [5.5, 3.03], [9.03, 4.0], [7.0, 4.97], [2.0, 6.03], [0.97, 7.0], [4.0, 7.97], [7.5, 9.03], [9.03, 10.0], [6.5, 12.03], [3.97, 12.4],
];

interface Drawable { y: number; fn: () => void }

export type Mode = 'day' | 'dusk';

export function paintBoardRTS(cv: HTMLCanvasElement, mode: Mode = 'day') {
  S = 78; OX = 0; OY = 0;
  const Wp = COLS * S, Hp = ROWS * S;
  cv.width = Wp; cv.height = Hp;
  g = cv.getContext('2d')!;
  g.lineJoin = 'round'; g.lineCap = 'round';
  LIGHTS = [];
  const path = buildPath();
  const rnd = mulberry32(1880);
  const PP: PathPoint = { x: 0, y: 0, hx: 1, hy: 0 };
  const bossD = 17.6;
  const foes = makeSwarm(path, bossD);

  // ===== ground =====
  g.setTransform(S, 0, 0, S, 0, 0);
  grass(rnd, 0, 0, COLS, ROWS);
  // embankment along the top edge
  { const gr = g.createLinearGradient(0, 0, 0, 0.5); gr.addColorStop(0, '#5a6a3a'); gr.addColorStop(1, 'rgba(90,106,58,0)'); g.fillStyle = gr; g.fillRect(0, 0, 3.2, 0.5); }
  const lot = (x0: number, y0: number, x1: number, y1: number, kind: 'basket' | 'bond' | 'iron') => {
    const m = 0.07;
    if (kind === 'iron') ironDay(rnd, x0 + m, y0 + m, x1 - m, y1 - m); else bricksDay(rnd, x0 + m, y0 + m, x1 - m, y1 - m, kind);
    studs(x0, y0, x1, y1);
  };
  lot(2, 0.95, 5, 2, 'bond');
  lot(0, 3, 3, 5, 'basket'); lot(3, 3, 5, 5, 'iron'); lot(5, 3, 8, 5, 'basket');
  lot(9, 2, 10, 7, 'bond');
  lot(2, 6, 5, 8, 'iron'); lot(5, 6, 8, 8, 'bond'); lot(8, 6, 10, 8, 'basket');
  lot(2, 9, 4, 11, 'iron'); lot(4, 9, 8, 11, 'basket');
  lot(0, 5, 1, 9, 'bond'); lot(5, 12, 7.5, 13.2, 'bond');
  // packed-earth yard paths
  { g.save(); g.globalAlpha = 0.7; g.fillStyle = '#9a8460'; g.beginPath(); g.roundRect(0.1, 9.15, 1.8, 1.7, 0.4); g.fill(); g.restore(); }
  canal(rnd, 7.6, 13.25, 10, 14);
  street(rnd, path);
  for (const d of [4.2, 11.0, 21.8, 27.0, 34.6]) { path.at(d, 0, PP); manhole(PP.x, PP.y); }
  for (const d of [2.0, 14.0, 25.0, 31.5]) { path.at(d, (rnd() - 0.5) * 0.3, PP); puddle(PP.x, PP.y, 0.12 + rnd() * 0.06); }
  puddle(7.2, 4.6, 0.18); puddle(2.6, 7.6, 0.16); puddle(6.3, 10.6, 0.17);

  // ===== objects =====
  const list: Drawable[] = [];
  const add = (y: number, fn: () => void) => list.push({ y, fn });
  add(0.86, () => { at(0, 0.86); archFront(0.12, 2.88, 0, 0.85, 1.04, 1.96, '#0a0808', true); });
  add(1.3, () => { at(0, 1.3); millFront(5.05, 10.2, 0, 1.3, rnd); });
  add(1.42, () => { at(5.05, 1.42); fence(5.0, 'x'); });
  add(0.4, () => { at(9.45, 0.4); chimney(2.2, 0.17); });
  add(9.5, () => { at(0.42, 9.5); chimney(1.7, 0.15); });
  add(13.0, () => { at(1.25, 13.0); gasometer(); });
  add(12.75, () => { at(9.35, 12.75); waterTower(); });
  add(1.95, () => { at(0.35, 1.95); tree(5, 1.0); });
  add(4.6, () => { at(9.55, 4.6); tree(9, 0.9); });
  add(11.7, () => { at(2.7, 11.75); tree(13, 0.85); });
  add(5.3, () => { at(0.45, 5.4); tree(21, 0.8); });
  add(3.7, () => { at(0.5, 3.7); coalHeap(5, 0.36, 0.42, 0.35); });
  add(6.0, () => { at(9.55, 5.95); coalHeap(9, 0.3, 0.4, 0.3); });
  add(10.45, () => { at(0.35, 10.45); crate(0.22); });
  add(10.7, () => { at(0.62, 10.72); crate(0.18); });
  add(1.2, () => { at(2.35, 1.2); crate(0.2); });
  add(9.2, () => { at(2.15, 9.2); barrel(0.06); });
  add(9.15, () => { at(2.32, 9.15); barrel(0.055); });
  add(8.2, () => { at(9.82, 8.2); barrel(0.06); });
  add(3.2, () => { at(7.82, 3.2); barrel(0.055); });
  add(13.4, () => powerStation());
  add(13.55, () => { at(7.05, 13.55); flywheel(); });
  for (const [x, y] of LAMPS) add(y, () => { at(x, y); lampPost(mode === 'dusk'); });

  // towers
  path.at(5.6, 0.05, PP); const s1 = [PP.x, PP.y];
  path.at(27.6, 0, PP); const s2 = [PP.x, PP.y];
  path.at(15.2, 0, PP); const b1 = [PP.x, PP.y];
  path.at(22.2, 0, PP); const b2 = [PP.x, PP.y];
  path.at(25.6, 0, PP); const pl = [PP.x, PP.y];
  const aimAt = (c: number, r: number, x: number, y: number) => yawTo(x - (c + 0.5), y - (r + 0.5));
  for (const [role, c, r] of PLACEMENTS) {
    let aim = yawTo(1, -1), fire = false;
    if (role === 'shooter' && c === 2) { aim = aimAt(c, r, s1[0], s1[1]); fire = true; }
    if (role === 'shooter' && c === 6) { aim = aimAt(c, r, s2[0], s2[1]); fire = true; }
    if (role === 'bombard' && c === 4) { aim = aimAt(c, r, b1[0], b1[1]); fire = true; }
    if (role === 'bombard' && c === 3) { aim = aimAt(c, r, b2[0], b2[1]); }
    if (role === 'marksman') { aim = Math.PI; fire = true; }
    if (role === 'plague') { aim = aimAt(c, r, pl[0], pl[1]); fire = true; }
    if (role === 'treasury' || role === 'rally' || role === 'storm') fire = true;
    add(r + 0.5, () => towerAt(role, c + 0.5, r + 0.5, { aim, fire, seed: c * 13 + r }));
  }
  // swarm and boss
  for (const e of foes) add(e.y, () => { if (PASS === 'shadow') foeShadow(e); else drawFoe(e); });
  path.at(bossD, 0, PP);
  const boss = { x: PP.x, y: PP.y, hx: PP.hx, hy: PP.hy };
  add(boss.y + 0.25, () => bossAt(boss.x, boss.y, boss.hx, boss.hy, 0.66));

  // ===== shadows =====
  g.setTransform(1, 0, 0, 1, 0, 0);
  const sc = makeCanvas(Wp, Hp); gs = sc.getContext('2d')!;
  PASS = 'shadow';
  for (const d of list) d.fn();
  PASS = 'draw';
  g.save(); g.filter = 'blur(1.5px)'; g.globalAlpha = 0.38;
  // tint the shadow layer
  gs.globalCompositeOperation = 'source-in'; gs.fillStyle = `rgb(${SHADOW_RGB})`; gs.fillRect(0, 0, Wp, Hp);
  g.drawImage(sc, 0, 0); g.restore();
  gs = null;

  // ===== ground effects (under objects) =====
  groundEffects(path, foes, pl, mode);

  // ===== objects in painter's order =====
  list.sort((a, b) => a.y - b.y);
  for (const d of list) { g.setTransform(1, 0, 0, 1, 0, 0); d.fn(); }
  g.setTransform(1, 0, 0, 1, 0, 0);

  // ===== smoke, projectiles, explosions, numbers =====
  chimneySmoke(9.45, 0.4, 2.2, 3, 1.6);
  chimneySmoke(0.42, 9.5, 1.7, 4, 1.4);
  chimneySmoke(3.2, 13.75, 1.2, 6, 1.3);
  chimneySmoke(5.8, 13.75, 1.2, 7, 1.3);
  bossSmoke(boss.x, boss.y, boss.hx, boss.hy);
  airEffects(s1, s2, b1, b2, foes);
  bossBar(boss.x, boss.y, 0.66);

  if (mode === 'dusk') duskGrade(Wp, Hp);
}

function powerStation() {
  // boiler house at the exit: brick hall with an arched furnace gate over the lane end, two stacks
  const x0 = 2.6, x1 = 6.4, y = 0;
  at(0, 13.42);
  if (PASS === 'shadow') { hull([[x0, y, 0], [x1, y, 0], [x0, y, 0.75], [x1, y, 0.75]]); return; }
  archFront(x0, x1, y, 0.62, 4.06, 4.94, '#ff9a3c');
  // furnace glow inside the gate
  const a = P(4.06, y, 0), b = P(4.94, y, 0.45);
  glowS((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.8 * S, '#ff9a30', 0.55);
  LIGHTS.push({ x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, r: 2.0 * S, col: '#ff9a40', a: 1 });
  for (const wx of [2.9, 3.3, 3.7, 5.3, 5.7, 6.1]) {
    const p = P(wx - 0.09, y, 0.5), q = P(wx + 0.09, y, 0.12);
    g.fillStyle = '#c8c4b8'; g.fillRect(p[0] - 2, p[1] - 3, q[0] - p[0] + 4, q[1] - p[1] + 5);
    const wg = g.createLinearGradient(0, p[1], 0, q[1]); wg.addColorStop(0, '#9ab4c4'); wg.addColorStop(1, '#4a6070');
    g.fillStyle = wg; g.fillRect(p[0], p[1], q[0] - p[0], q[1] - p[1]);
    g.fillStyle = '#3a3a3a'; g.fillRect((p[0] + q[0]) / 2 - 0.5, p[1], 1, q[1] - p[1]);
    LIGHTS.push({ x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2, r: 0.45 * S, col: '#ffb060', a: 0.9 });
  }
  at(3.2, 13.75); chimney(1.2, 0.16);
  at(5.8, 13.75); chimney(1.2, 0.16);
}
function flywheel() {
  // the great flywheel standing in its pit, seen side-on
  box(-0.62, -0.18, 0, 1.24, 0.36, 0.08, '#6a6660', { top: '#2a2824' });
  box(-0.06, -0.12, 0, 0.12, 0.24, 0.5, IRON);
  wheel([0, 0, 0.56], [0, 1, 0], 0.52, '#5a6068', { spokes: 8, tire: '#4a5058', hub: '#c09a48', thick: 0.09 });
  tube([0, -0.15, 0.56], [0, 0.15, 0.56], 0.04, BRASS);
}

function groundEffects(path: Path, foes: Foe[], pl: number[], mode: Mode) {
  void mode;
  g.setTransform(S, 0, 0, S, OX, OY);
  const PP: PathPoint = { x: 0, y: 0, hx: 1, hy: 0 };
  // barbed-wire entanglements thrown across the road (slowed units inside)
  const tangle = (d0: number, d1: number, seed: number) => {
    const r2 = mulberry32(seed);
    for (let d = d0; d < d1; d += 0.07) {
      path.at(d, (r2() - 0.5) * 0.7, PP);
      g.beginPath(); g.ellipse(PP.x, PP.y, 0.1, 0.06, r2() * TAU, 0, TAU);
      g.strokeStyle = 'rgba(40,44,50,0.7)'; g.lineWidth = 0.014; g.stroke();
      g.strokeStyle = rgba(mix(ROLE_COLOR.snare, '#ffffff', 0.3), 0.9); g.lineWidth = 0.006; g.stroke();
    }
    for (let d = d0; d < d1; d += 0.45) for (const off of [-0.42, 0.42]) { path.at(d, off, PP); g.beginPath(); g.arc(PP.x, PP.y, 0.025, 0, TAU); g.fillStyle = '#3a2a1a'; g.fill(); }
  };
  tangle(7.6, 9.4, 21);
  tangle(35.6, 37.6, 22);
  // signal tower: white rally rings on the ground
  g.save();
  for (const r of [0.8, 1.2]) { g.beginPath(); g.arc(5.5, 6.5, r, 0, TAU); g.strokeStyle = rgba('#ffffff', r < 1 ? 0.55 : 0.3); g.lineWidth = 0.03; g.setLineDash([0.12, 0.08]); g.stroke(); }
  g.restore();
  // chem works: poison puddle on the road
  { const [px, py] = pl; puddleShape(px, py, 0.34, 7); g.fillStyle = 'rgba(120,200,30,0.55)'; g.fill(); g.strokeStyle = 'rgba(60,110,10,0.7)'; g.lineWidth = 0.015; g.stroke(); puddleShape(px - 0.05, py - 0.03, 0.2, 8); g.fillStyle = 'rgba(200,255,120,0.45)'; g.fill(); }
  // scorch mark where the shell from (3,9) landed earlier
  { path.at(22.2, 0, PP); const gr = g.createRadialGradient(PP.x, PP.y, 0, PP.x, PP.y, 0.5); gr.addColorStop(0, 'rgba(30,24,20,0.6)'); gr.addColorStop(1, 'rgba(30,24,20,0)'); g.fillStyle = gr; g.fillRect(PP.x - 0.5, PP.y - 0.5, 1, 1); }
  void foes;
  g.setTransform(1, 0, 0, 1, 0, 0);
}

function airEffects(s1: number[], s2: number[], b1: number[], b2: number[], foes: Foe[]) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  // gatling bullets: short bright tracers at gun height with tiny shadows
  const bullets = (x0: number, y0: number, x1: number, y1: number) => {
    for (let k = 0; k < 5; k++) {
      const t = 0.25 + k * 0.15, t1 = t + 0.06;
      const z = 0.3 * (1 - t) + 0.2 * t;
      const A = W(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z), B = W(x0 + (x1 - x0) * t1, y0 + (y1 - y0) * t1, z);
      const Gs = W(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 0);
      g.fillStyle = `rgba(${SHADOW_RGB},0.35)`; g.fillRect(Gs[0], Gs[1], 3, 1.5);
      g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.strokeStyle = '#ffe890'; g.lineWidth = 2.2; g.stroke();
      g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.strokeStyle = '#ffffff'; g.lineWidth = 0.8; g.stroke();
    }
    const H = W(x1, y1, 0.15); for (let k = 0; k < 4; k++) sparkle(H[0] + (k - 1.5) * 3, H[1] - k * 2, 3 + k, '#fff0a0');
    puff(H[0], H[1], 0.09 * S, 0.6, '#c8b8a0');
  };
  bullets(2.5 + 0.3, 3.5 - 0.3, s1[0], s1[1]);
  bullets(6.5 + 0.2, 7.5 + 0.1, s2[0], s2[1]);
  // cannonball in flight (4,3) -> b1, with its shadow on the ground showing the arc height
  {
    const sx = 4.5, sy = 3.5, ex = b1[0], ey = b1[1];
    for (let k = 0; k <= 20; k++) { const t = k / 20; const z = 0.45 + Math.sin(t * Math.PI) * 1.6 - t * 0.45; const p = W(sx + (ex - sx) * t, sy + (ey - sy) * t, z); g.fillStyle = 'rgba(255,255,255,0.35)'; if (k % 2 === 0 && t < 0.6) g.fillRect(p[0] - 1, p[1] - 1, 2, 2); }
    const t = 0.62, z = 0.45 + Math.sin(t * Math.PI) * 1.6 - t * 0.45;
    const gx = sx + (ex - sx) * t, gy = sy + (ey - sy) * t;
    const sh = W(gx, gy, 0); g.beginPath(); g.ellipse(sh[0], sh[1], 0.06 * S, 0.035 * S, 0, 0, TAU); g.fillStyle = `rgba(${SHADOW_RGB},0.45)`; g.fill();
    const bp = W(gx, gy, z); at(0, 0); const gr = g.createRadialGradient(bp[0] - 2, bp[1] - 2, 0, bp[0], bp[1], 0.06 * S); gr.addColorStop(0, '#a0a8b0'); gr.addColorStop(1, '#1a1c20'); g.fillStyle = gr; g.beginPath(); g.arc(bp[0], bp[1], 0.06 * S, 0, TAU); g.fill();
    // target marker on the road
    const tp = W(ex, ey, 0); g.save(); g.setLineDash([5, 4]); g.beginPath(); g.ellipse(tp[0], tp[1], 0.5 * S, 0.5 * S, 0, 0, TAU); g.strokeStyle = rgba(ROLE_COLOR.bombard, 0.7); g.lineWidth = 2; g.stroke(); g.restore();
  }
  // explosion from the (3,9) cannon on the corner
  { const p = W(b2[0], b2[1], 0); explosion(p[0], p[1], 0.32 * S, 4); damageText(p[0] + 0.1 * S, p[1] - 0.75 * S, '120', '#ffe080', 0.3); }
  // sharpshooter's shot: a thin streak through a rifleman with a hit puff
  {
    const A = W(3.5 - 0.8, 6.5, 1.1), B = W(1.45, 5.55, 0.2);
    g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.strokeStyle = rgba(mix(ROLE_COLOR.marksman, '#ffffff', 0.4), 0.85); g.lineWidth = 1.6; g.stroke();
    puff(B[0], B[1], 0.1 * S, 0.7, '#e0d8c8'); sparkle(B[0], B[1], 5, '#ffffff');
    damageText(B[0], B[1] - 0.4 * S, '340', '#b8ffe8', 0.24);
  }
  // chem works: a vial in flight and a green gas cloud over the puddle
  {
    const v = W(6.2, 8.9, 0.8); const gr = g.createRadialGradient(v[0], v[1], 0, v[0], v[1], 0.05 * S); gr.addColorStop(0, '#f0ffd0'); gr.addColorStop(1, '#58a010'); g.fillStyle = gr; g.beginPath(); g.arc(v[0], v[1], 0.045 * S, 0, TAU); g.fill();
    const vs = W(6.2, 8.9, 0); g.fillStyle = `rgba(${SHADOW_RGB},0.35)`; g.beginPath(); g.ellipse(vs[0], vs[1], 4, 2, 0, 0, TAU); g.fill();
  }
  // tesla arc into the nearest units
  {
    const col = ROLE_COLOR.storm;
    const targets = foes.filter((e) => Math.hypot(e.x - 2.5, e.y - 10.5) < 2.4).sort((a, b) => Math.hypot(a.x - 2.5, a.y - 10.5) - Math.hypot(b.x - 2.5, b.y - 10.5)).slice(0, 4);
    let p = W(2.5, 10.5 - 0.02, 0.93);
    targets.forEach((e, k) => { const q = W(e.x, e.y, 0.25); boltS([p as [number, number], q], col, Math.max(1.2, S / 60), 50 + k); glowS(q[0], q[1], 0.25 * S, col, 0.7); p = q; });
  }
  // damage numbers along the road
  const nums: [number, number, string][] = [[2.3, 2.2, '18'], [7.2, 8.3, '18'], [4.9, 5.2, '45']];
  for (const [x, y, t] of nums) { const p = W(x, y, 0.6); damageText(p[0], p[1], t, '#ffffff', 0.2); }
  // treasury coin label
  { const p = W(9.5, 7.5, 1.25); damageText(p[0], p[1], '+34', ROLE_COLOR.treasury, 0.24); }
}

function duskGrade(Wp: number, Hp: number) {
  const base = makeCanvas(Wp, Hp); const bq = base.getContext('2d')!; bq.drawImage(g.canvas, 0, 0);
  g.setTransform(1, 0, 0, 1, 0, 0);
  // evening grade: cool, darker, a warm band low in the west
  g.globalCompositeOperation = 'multiply';
  const gr = g.createLinearGradient(0, 0, Wp * 0.3, Hp);
  gr.addColorStop(0, '#6a6a9a'); gr.addColorStop(0.6, '#4a5280'); gr.addColorStop(1, '#3a4270');
  g.fillStyle = gr; g.fillRect(0, 0, Wp, Hp);
  g.globalCompositeOperation = 'lighter';
  // lights: lamps, windows, furnace, tower role pools, flashes
  for (const l of LIGHTS) {
    const r = l.r;
    const lg = g.createRadialGradient(l.x, l.y, 0, l.x, l.y, r);
    lg.addColorStop(0, rgba(l.col, 0.5 * l.a)); lg.addColorStop(0.35, rgba(l.col, 0.22 * l.a)); lg.addColorStop(1, rgba(l.col, 0));
    g.fillStyle = lg; g.fillRect(l.x - r, l.y - r, r * 2, r * 2);
  }
  for (const [role, c, r] of PLACEMENTS) {
    const [x, y] = W(c + 0.5, r + 0.5); const R = 1.2 * S;
    const lg = g.createRadialGradient(x, y, 0, x, y, R);
    lg.addColorStop(0, rgba(ROLE_COLOR[role], 0.24)); lg.addColorStop(0.4, rgba(ROLE_COLOR[role], 0.1)); lg.addColorStop(1, rgba(ROLE_COLOR[role], 0));
    g.fillStyle = lg; g.fillRect(x - R, y - R, R * 2, R * 2);
  }
  // hot points stay bright: lamp heads and windows
  for (const l of LIGHTS) if (l.r < 0.6 * S || l.col === '#ffe8a8') { const rr = Math.min(l.r, 0.12 * S); const lg = g.createRadialGradient(l.x, l.y, 0, l.x, l.y, rr); lg.addColorStop(0, rgba('#ffffff', 0.7 * l.a)); lg.addColorStop(1, rgba(l.col, 0)); g.fillStyle = lg; g.fillRect(l.x - rr, l.y - rr, rr * 2, rr * 2); }
  g.globalCompositeOperation = 'source-over';
}

// ---------- portraits ----------
function portraitGround(rnd: () => number, kind: 'grass' | 'brick' | 'iron' | 'street') {
  g.setTransform(S, 0, 0, S, OX, OY);
  const span = 320 / S;
  grass(rnd, -span, -span, span, span);
  if (kind === 'brick') bricksDay(rnd, -0.9, -1.1, 0.9, 0.7, 'basket');
  if (kind === 'iron') ironDay(rnd, -0.9, -1.1, 0.9, 0.7);
  g.setTransform(1, 0, 0, 1, 0, 0);
}
const PORTRAIT_GROUND: Record<Role, 'brick' | 'iron'> = { shooter: 'brick', bombard: 'iron', snare: 'brick', treasury: 'brick', marksman: 'iron', rally: 'brick', plague: 'brick', storm: 'iron' };
function withShadows(size: number, fn: () => void) {
  const sc = makeCanvas(size, size); gs = sc.getContext('2d')!;
  PASS = 'shadow'; fn(); PASS = 'draw';
  gs.globalCompositeOperation = 'source-in'; gs.fillStyle = `rgb(${SHADOW_RGB})`; gs.fillRect(0, 0, size, size);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.filter = 'blur(2px)'; g.globalAlpha = 0.4; g.drawImage(sc, 0, 0); g.restore();
  gs = null;
  fn();
}
export function paintTowerPortraitRTS(cv: HTMLCanvasElement, role: Role, size = 320) {
  cv.width = size; cv.height = size;
  g = cv.getContext('2d')!; g.lineJoin = 'round'; g.lineCap = 'round';
  LIGHTS = [];
  S = 150;
  const tall = role === 'marksman' || role === 'rally' || role === 'storm' || role === 'treasury';
  OX = size / 2 + (role === 'marksman' ? -14 : 0); OY = size * (tall ? 0.7 : 0.6);
  portraitGround(mulberry32(7 + ROLES.indexOf(role)), PORTRAIT_GROUND[role]);
  const aim = role === 'marksman' ? yawTo(1, -0.35) : yawTo(1, -0.55);
  withShadows(size, () => towerAt(role, 0, 0, { aim, fire: true, seed: 5 }));
  vignette(size);
}
export function paintBossPortraitRTS(cv: HTMLCanvasElement, size = 320) {
  cv.width = size; cv.height = size;
  g = cv.getContext('2d')!; g.lineJoin = 'round'; g.lineCap = 'round';
  LIGHTS = [];
  S = 108; OX = size / 2 + 6; OY = size * 0.62;
  const rnd = mulberry32(42);
  g.setTransform(S, 0, 0, S, OX, OY);
  grass(rnd, -2, -3, 2, 2);
  const n = 120, px = new Float32Array(n), py = new Float32Array(n), tx = new Float32Array(n).fill(1), ty = new Float32Array(n);
  for (let i = 0; i < n; i++) px[i] = -3 + i * 0.05;
  const path = { len: (n - 1) * 0.05, n, px, py, tx, ty, blocked: new Uint8Array(0), pts: [], at(d: number, off: number, out: PathPoint) { out.x = -3 + d; out.y = off; out.hx = 1; out.hy = 0; return out; } } as Path;
  street(rnd, path);
  g.setTransform(1, 0, 0, 1, 0, 0);
  const escorts: Foe[] = [
    { x: -1.35, y: -0.2, hx: -1, hy: 0, type: 'rifleman', ph: 0.5, d: 0 }, { x: -1.6, y: 0.18, hx: -1, hy: 0, type: 'shield', ph: 2, d: 0 },
    { x: 1.45, y: 0.25, hx: -1, hy: 0, type: 'dog', ph: 1, d: 0 }, { x: 1.3, y: -0.25, hx: -1, hy: 0, type: 'bearer', ph: 3, d: 0 },
  ];
  withShadows(size, () => {
    for (const e of escorts.filter((q) => q.y < 0)) { if (PASS === 'shadow') foeShadow(e); else drawFoe(e); }
    bossAt(0, 0, -1, 0, 0.66);
    for (const e of escorts.filter((q) => q.y >= 0)) { if (PASS === 'shadow') foeShadow(e); else drawFoe(e); }
  });
  g.setTransform(1, 0, 0, 1, 0, 0);
  bossSmoke(0, 0, -1, 0);
  bossBar(0, -0.1, 0.66);
  vignette(size);
}
function vignette(size: number) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  const vg = g.createRadialGradient(size / 2, size / 2, size * 0.4, size / 2, size / 2, size * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,14,20,0.35)');
  g.fillStyle = vg; g.fillRect(0, 0, size, size);
}

// Tower drawn into an arbitrary context at a given tile size (for strips and reuse).
export function paintTowerRTS(role: Role, ctx: G, cx: number, groundY: number, px: number, op: TowerOpts = {}) {
  g = ctx; S = px; OX = cx - 0.5 * px; OY = groundY - 0.5 * px; LIGHTS = [];
  withShadows(Math.max(ctx.canvas.width, ctx.canvas.height), () => towerAt(role, 0.5, 0.5, op));
}
