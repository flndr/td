// Medieval Age concept art: a walled town at night under cold slate moonlight.
// Everything is drawn with plain 2D canvas calls in tile units (1 unit = 1 board tile).
// Pipeline (same idea as the game's pre-rendered board, plus a light map):
//   1. albedo   - ground, lane, buildings in mid values
//   2. lightmap - cool ambient + moon gradient + warm lantern pools + role-colour tower pools
//                 + red ember light from the swarm; multiplied over the albedo
//   3. overlay  - towers (dark bodies, moonlit edges, role-colour accents), attacks,
//                 the ember swarm and the boss, drawn additive where they glow.
// Exports: paintBoard, paintTower, paintBoss (+ paintTowerPortrait / paintBossPortrait).
import { buildPath } from '../../src/path';
import { COLS, ROWS } from '../../src/config';
import { mulberry32, mix, rgba, rgb, TAU } from '../../src/sprites';
import type { Path } from '../../src/types';

type G = CanvasRenderingContext2D;
export type Role = 'shooter' | 'bombard' | 'snare' | 'treasury' | 'marksman' | 'rally' | 'plague' | 'storm';

export const ROLE_COLOR: Record<Role, string> = {
  shooter: '#29E0FF', bombard: '#5B8CFF', snare: '#A8E6FF', storm: '#B38CFF',
  marksman: '#3DFFC8', plague: '#9BFF3D', rally: '#E8F0FF', treasury: '#FFD23F',
};

// Board layout from AGES.md (column, row). Storm is not unlocked: a second Arbalest stands there.
export const PLACEMENTS: [Role, number, number][] = [
  ['shooter', 2, 3], ['shooter', 6, 7], ['bombard', 4, 3], ['bombard', 3, 9],
  ['snare', 6, 3], ['snare', 5, 10], ['treasury', 9, 7], ['marksman', 3, 6],
  ['rally', 5, 6], ['plague', 6, 9], ['marksman', 2, 10],
];

// ---------------------------------------------------------------- palette
const MOON = '#b8c8ee';          // moonlit edge colour
const LANTERN = '#ffb15a';       // the only warm light on the player's side
const STONE_L = '#646d84', STONE_D = '#1b1f2b';
const OAK_L = '#5a4f47', OAK_D = '#1d1916';
const IRON_D = '#14161d';
const EMBER_TINT = '#ff2a1a';

// ---------------------------------------------------------------- helpers
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
function pxPerUnit(g: G): number { const m = g.getTransform(); return Math.hypot(m.a, m.b); }
function rr(g: G, x: number, y: number, w: number, h: number, r: number) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function circ(g: G, x: number, y: number, r: number) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
function poly(g: G, pts: number[]) {
  g.beginPath(); g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath();
}
// irregular rounded blob through n jittered points (smooth closed curve)
function blob(g: G, rnd: () => number, cx: number, cy: number, rx: number, ry: number, n = 8, j = 0.25, rot = 0) {
  const p: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * TAU;
    const k = 1 - j / 2 + rnd() * j;
    p.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  g.beginPath();
  const m = (i: number) => [(p[i % n][0] + p[(i + 1) % n][0]) / 2, (p[i % n][1] + p[(i + 1) % n][1]) / 2];
  const s = m(n - 1);
  g.moveTo(s[0], s[1]);
  for (let i = 0; i < n; i++) { const e = m(i); g.quadraticCurveTo(p[i][0], p[i][1], e[0], e[1]); }
  g.closePath();
}
function shade(hex: string, k: number): string {
  const [r, gg, b] = rgb(hex);
  const f = (v: number) => clamp(Math.round(v * k), 0, 255).toString(16).padStart(2, '0');
  return '#' + f(r) + f(gg) + f(b);
}
// smooth value noise in [0,1]
function makeNoise(seed: number) {
  const rnd = mulberry32(seed);
  const N = 64;
  const t = new Float32Array(N * N);
  for (let i = 0; i < t.length; i++) t[i] = rnd();
  const at = (x: number, y: number) => t[((y & (N - 1)) * N) + (x & (N - 1))];
  const sm = (v: number) => v * v * (3 - 2 * v);
  const n1 = (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const fx = sm(x - xi), fy = sm(y - yi);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  return (x: number, y: number) => n1(x, y) * 0.6 + n1(x * 2.1 + 17, y * 2.1 + 5) * 0.3 + n1(x * 4.3 + 3, y * 4.3 + 11) * 0.1;
}
function glowFill(g: G, col: string, blur: number) {
  g.save(); g.shadowColor = col; g.shadowBlur = blur * pxPerUnit(g); g.fill(); g.restore();
}
function glowStroke(g: G, col: string, w: number, blur: number) {
  g.save(); g.shadowColor = col; g.shadowBlur = blur * pxPerUnit(g); g.strokeStyle = col; g.lineWidth = w; g.stroke(); g.restore();
}
function radial(g: G, x: number, y: number, r: number, col: string, a: number, stops = [1, 0.55, 0.22, 0]) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, rgba(col, a * stops[0]));
  gr.addColorStop(0.3, rgba(col, a * stops[1]));
  gr.addColorStop(0.62, rgba(col, a * stops[2]));
  gr.addColorStop(1, rgba(col, a * stops[3]));
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}
// drop shadow cast away from the moon (moon is top-left, shadows fall bottom-right)
function castShadow(g: G, shape: () => void, h: number, a = 0.55) {
  const px = pxPerUnit(g);
  g.save();
  g.shadowColor = `rgba(0,0,0,${a})`;
  g.shadowBlur = (0.05 + h * 0.15) * px;
  g.shadowOffsetX = h * 0.5 * px;
  g.shadowOffsetY = h * 0.75 * px;
  shape();
  g.fillStyle = '#000';
  g.fill();
  g.restore();
}
// fill with a moonlit diagonal gradient (top-left light, bottom-right dark)
function litFill(g: G, x0: number, y0: number, x1: number, y1: number, light: string, dark: string, mid?: string) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  gr.addColorStop(0, light);
  if (mid) gr.addColorStop(0.5, mid);
  gr.addColorStop(1, dark);
  g.fillStyle = gr;
  g.fill();
}
// bevel the current path: moonlit top-left edge, dark bottom-right edge
function bevel(g: G, shape: () => void, w: number, light = 0.35, dark = 0.6) {
  g.save();
  shape(); g.clip();
  g.lineWidth = w * 2;
  g.translate(w * 0.6, w * 0.6); shape(); g.strokeStyle = rgba(MOON, light); g.stroke();
  g.translate(-w * 1.2, -w * 1.2); shape(); g.strokeStyle = `rgba(0,0,0,${dark})`; g.stroke();
  g.restore();
}

// ================================================================= GROUND (albedo)

interface Scene {
  g: G;          // albedo / final canvas context (tile units)
  L: G;          // light map context (tile units)
  path: Path | null;
  blocked: (c: number, r: number) => boolean;
  x0: number; y0: number; x1: number; y1: number; // visible bounds in tiles
}

function laneDist(path: Path, x: number, y: number): number {
  let best = 1e9;
  for (let i = 0; i < path.n; i += 4) {
    const d = (path.px[i] - x) ** 2 + (path.py[i] - y) ** 2;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

// packed earth + gravel base with soft blotches
function paintEarth(s: Scene, seed: number) {
  const { g } = s;
  const rnd = mulberry32(seed);
  const noise = makeNoise(seed + 1);
  g.fillStyle = '#857b6e';
  g.fillRect(s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0);
  // big soft variation
  for (let y = s.y0; y < s.y1; y += 0.5) {
    for (let x = s.x0; x < s.x1; x += 0.5) {
      const n = noise(x * 0.6, y * 0.6);
      g.fillStyle = n > 0.5 ? `rgba(30,32,40,${(n - 0.5) * 0.5})` : `rgba(190,185,170,${(0.5 - n) * 0.35})`;
      g.fillRect(x, y, 0.5, 0.5);
    }
  }
  // gravel specks
  const area = (s.x1 - s.x0) * (s.y1 - s.y0);
  for (let i = 0; i < area * 160; i++) {
    const x = s.x0 + rnd() * (s.x1 - s.x0), y = s.y0 + rnd() * (s.y1 - s.y0);
    const r = 0.008 + rnd() * 0.02;
    const l = rnd();
    g.fillStyle = l < 0.5 ? `rgba(20,22,30,${0.25 + rnd() * 0.3})` : `rgba(215,212,200,${0.15 + rnd() * 0.25})`;
    circ(g, x, y, r); g.fill();
  }
  // cart ruts / scuffs
  g.lineCap = 'round';
  for (let i = 0; i < area * 0.6; i++) {
    const x = s.x0 + rnd() * (s.x1 - s.x0), y = s.y0 + rnd() * (s.y1 - s.y0);
    const a = rnd() * TAU, l = 0.15 + rnd() * 0.4;
    g.strokeStyle = `rgba(20,20,26,${0.08 + rnd() * 0.1})`;
    g.lineWidth = 0.03 + rnd() * 0.04;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.4) * l * 0.5, y + Math.sin(a + 0.4) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
}

// Cobbled yards: irregular rounded fieldstones bedded in packed earth, in organic patches
// (value noise decides where), so buildable ground reads as yards and plots, not a grid.
function paintYards(s: Scene, seed: number, keep: (x: number, y: number) => number) {
  const { g } = s;
  const rnd = mulberry32(seed);
  const noise = makeNoise(seed + 7);
  const sp = 0.115;
  for (let gy = s.y0 - sp; gy < s.y1 + sp; gy += sp) {
    for (let gx = s.x0 - sp; gx < s.x1 + sp; gx += sp) {
      const cx = gx + (rnd() - 0.5) * 0.05, cy = gy + (rnd() - 0.5) * 0.05;
      const k = keep(cx, cy);
      if (k <= 0) continue;
      const n = noise(cx * 0.8, cy * 0.8);
      const thr = 0.62 - k * 0.3;
      const fringe = n < thr;
      if (fringe && !(n > thr - 0.07 && rnd() < 0.35)) continue;
      const r = (fringe ? 0.03 : 0.045) + rnd() * 0.022;
      const rx = r * (0.9 + rnd() * 0.35), ry = r * (0.8 + rnd() * 0.3);
      const v = 0.78 + rnd() * 0.36;
      const base = shade(rnd() < 0.3 ? '#9b8f80' : rnd() < 0.5 ? '#9a9ca2' : '#aaa8a2', v);
      const seedB = rnd() * 1e6;
      // bedding shadow
      blob(g, mulberry32(seedB), cx + 0.006, cy + 0.009, rx + 0.012, ry + 0.012, 7, 0.25);
      g.fillStyle = 'rgba(14,13,16,0.6)'; g.fill();
      blob(g, mulberry32(seedB), cx, cy, rx, ry, 7, 0.25);
      const gr = g.createRadialGradient(cx - rx * 0.35, cy - ry * 0.4, 0, cx, cy, Math.max(rx, ry) * 1.1);
      gr.addColorStop(0, shade(base, 1.25)); gr.addColorStop(0.6, base); gr.addColorStop(1, shade(base, 0.55));
      g.fillStyle = gr; g.fill();
      if (rnd() < 0.15) { g.fillStyle = rnd() < 0.5 ? 'rgba(70,86,74,0.35)' : 'rgba(30,30,36,0.3)'; circ(g, cx + (rnd() - 0.5) * rx, cy + (rnd() - 0.5) * ry, r * 0.5); g.fill(); }
    }
  }
}

// flagstone foundation ring where a tower stands
function towerPad(g: G, x: number, y: number, seed: number) {
  const rnd = mulberry32(seed);
  circ(g, x, y, 0.49); g.fillStyle = 'rgba(14,14,18,0.75)'; g.fill();
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * TAU + 0.03, a1 = ((i + 1) / n) * TAU - 0.03;
    g.beginPath(); g.arc(x, y, 0.47, a0, a1); g.arc(x, y, 0.3, a1, a0, true); g.closePath();
    const am = (a0 + a1) / 2, lit = 0.5 + 0.5 * Math.cos(am + Math.PI * 0.75);
    g.fillStyle = shade('#a2a3a8', 0.75 + lit * 0.35 + (rnd() - 0.5) * 0.12); g.fill();
  }
  circ(g, x, y, 0.29); g.fillStyle = '#6e6c6a'; g.fill();
}

// lane: kerbs, worn cobbles laid along the road, central drain, puddles
interface Puddle { x: number; y: number; rx: number; ry: number; rot: number; seed: number }
function lanePath(g: G, path: Path, step = 2) {
  g.beginPath();
  g.moveTo(path.px[0], path.py[0]);
  for (let i = step; i < path.n; i += step) g.lineTo(path.px[i], path.py[i]);
  g.lineTo(path.px[path.n - 1], path.py[path.n - 1]);
}
function paintLane(s: Scene, seed: number): Puddle[] {
  const { g } = s;
  const path = s.path!;
  const rnd = mulberry32(seed);
  g.lineCap = 'round'; g.lineJoin = 'round';
  // bed (mortar / mud between stones), slightly sunken: dark rim offset to top-left
  lanePath(g, path); g.strokeStyle = '#1c1c22'; g.lineWidth = 1.1; g.stroke();
  lanePath(g, path); g.strokeStyle = '#2c2b2e'; g.lineWidth = 0.92; g.stroke();
  // cobbles
  const W = 0.4;
  const stepS = 0.175;
  const steps = Math.floor(path.len / stepS);
  const pt = { x: 0, y: 0, hx: 1, hy: 0 };
  for (let k = 0; k < steps; k++) {
    const d = k * stepS + (k % 2) * 0.0;
    const rowOff = (k % 2) * 0.075;
    for (let o = -W + 0.05 + rowOff * 1.1; o < W - 0.03; o += 0.165) {
      const off = o + (rnd() - 0.5) * 0.025;
      path.at(d + (rnd() - 0.5) * 0.03, off, pt);
      const a = Math.atan2(pt.hy, pt.hx);
      const L = 0.15 + rnd() * 0.04, Wd = 0.135 + rnd() * 0.035;
      // distance-from-centre wear: the middle of the road is polished
      const wear = 1 - Math.abs(off) / W;
      const v = 0.85 + rnd() * 0.32 + wear * 0.12;
      const col = shade(rnd() < 0.2 ? '#9a9286' : rnd() < 0.5 ? '#8f939c' : '#a2a4a8', v);
      g.save();
      g.translate(pt.x, pt.y); g.rotate(a);
      // drop shadow into the joint
      g.fillStyle = 'rgba(10,10,14,0.7)';
      blob(g, rnd, 0.008, 0.012, L / 2 + 0.01, Wd / 2 + 0.01, 7, 0.2); g.fill();
      blob(g, rnd, 0, 0, L / 2, Wd / 2, 7, 0.22);
      g.rotate(-a);
      const gr = g.createRadialGradient(-0.025, -0.03, 0, 0, 0, Math.max(L, Wd) * 0.62);
      gr.addColorStop(0, shade(col, 1.28)); gr.addColorStop(0.55, col); gr.addColorStop(1, shade(col, 0.55));
      g.fillStyle = gr; g.fill();
      g.rotate(a);
      // specular moon glint on the polished crown
      if (rnd() < 0.5) {
        g.rotate(-a);
        g.fillStyle = `rgba(230,238,255,${0.12 + wear * 0.18})`;
        g.beginPath(); g.ellipse(-0.02, -0.022, 0.028, 0.014, -0.6, 0, TAU); g.fill();
      }
      g.restore();
    }
  }
  // central drain: a shallow dished gutter of narrow setts with a wet trickle and the odd iron grate
  {
    const line = (o: number) => {
      g.beginPath();
      for (let i = 0; i < path.n; i += 2) {
        const x = path.px[i] - path.ty[i] * o, y = path.py[i] + path.tx[i] * o;
        if (i) g.lineTo(x, y); else g.moveTo(x, y);
      }
    };
    line(0); g.strokeStyle = 'rgba(16,16,22,0.8)'; g.lineWidth = 0.13; g.stroke();
    for (let d = 0.1; d < path.len; d += 0.075) {
      path.at(d, 0, pt);
      const a = Math.atan2(pt.hy, pt.hx);
      g.save(); g.translate(pt.x, pt.y); g.rotate(a);
      for (const o of [-0.035, 0.035]) { g.fillStyle = shade('#7c7f86', 0.6 + rnd() * 0.3); rr(g, -0.03, o - 0.025, 0.062, 0.05, 0.012); g.fill(); }
      g.restore();
    }
    line(0); g.strokeStyle = 'rgba(8,10,16,0.75)'; g.lineWidth = 0.022; g.stroke();
    for (let d = 3; d < path.len - 2; d += 4.3) {
      path.at(d, 0, pt);
      const a = Math.atan2(pt.hy, pt.hx);
      g.save(); g.translate(pt.x, pt.y); g.rotate(a);
      rr(g, -0.09, -0.07, 0.18, 0.14, 0.015); g.fillStyle = '#26282e'; g.fill();
      for (let k = -3; k <= 3; k++) { g.fillStyle = '#050608'; g.fillRect(k * 0.022 - 0.006, -0.055, 0.012, 0.11); }
      rr(g, -0.09, -0.07, 0.18, 0.14, 0.015); g.strokeStyle = 'rgba(160,170,190,0.4)'; g.lineWidth = 0.01; g.stroke();
      g.restore();
    }
  }
  // kerb stones along both edges
  for (const side of [-1, 1]) {
    for (let d = 0; d < path.len; d += 0.26) {
      path.at(d, side * 0.47, pt);
      const a = Math.atan2(pt.hy, pt.hx);
      g.save(); g.translate(pt.x, pt.y); g.rotate(a);
      g.fillStyle = 'rgba(8,8,12,0.75)';
      rr(g, -0.125, -0.05, 0.26, 0.11, 0.02); g.fill();
      const v = 0.85 + rnd() * 0.25;
      g.fillStyle = shade('#b4b6bc', v);
      rr(g, -0.12, -0.045, 0.235, 0.085, 0.018); g.fill();
      g.fillStyle = 'rgba(240,244,255,0.3)'; g.fillRect(-0.11, -0.04, 0.215, 0.014);
      g.rotate(-a);
      g.lineWidth = 0.01; g.strokeStyle = 'rgba(235,240,255,0.3)';
      g.restore();
    }
  }
  // puddles (albedo: very dark; sheen added in the overlay pass)
  const puds: Puddle[] = [];
  const spots = [2.2, 5.6, 9.4, 12.1, 15.5, 19.0, 22.6, 25.9, 29.4, 33.0, 35.6];
  for (const d0 of spots) {
    const d = d0 + rnd() * 0.6;
    path.at(d, (rnd() - 0.5) * 0.5, pt);
    const p: Puddle = { x: pt.x, y: pt.y, rx: 0.14 + rnd() * 0.16, ry: 0.07 + rnd() * 0.07, rot: Math.atan2(pt.hy, pt.hx) + (rnd() - 0.5) * 0.6, seed: Math.floor(rnd() * 1e6) };
    puds.push(p);
    const pr = mulberry32(p.seed);
    g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
    blob(g, pr, 0, 0, p.rx, p.ry, 9, 0.35);
    g.fillStyle = 'rgba(20,24,34,0.92)'; g.fill();
    g.restore();
  }
  return puds;
}

// ================================================================= BUILDINGS (albedo)

type RoofKind = 'thatch' | 'tile' | 'slate';
interface House { x: number; y: number; w: number; h: number; kind: RoofKind; hip?: boolean; chimney?: number; win?: number[]; seed: number }

function paintHouse(g: G, hs: House) {
  const rnd = mulberry32(hs.seed);
  const { x, y, w, h } = hs;
  const horiz = w >= h; // ridge runs along the long side
  const shape = () => rr(g, x, y, w, h, hs.kind === 'thatch' ? 0.17 : 0.02);
  castShadow(g, shape, 0.32, 0.7);
  // timber-framed wall band peeking out under the south eave (a hint of the half-timbering)
  const band = 0.11;
  g.fillStyle = '#b9b2a2';
  g.fillRect(x + 0.04, y + h - 0.02, w - 0.08, band);
  g.fillStyle = '#2a211b';
  g.fillRect(x + 0.04, y + h - 0.02, w - 0.08, 0.014);
  g.fillRect(x + 0.04, y + h + band - 0.03, w - 0.08, 0.012);
  for (let bx = x + 0.06; bx < x + w - 0.06; bx += 0.16) {
    g.fillRect(bx, y + h - 0.02, 0.016, band);
    g.save(); g.beginPath(); g.moveTo(bx + 0.016, y + h - 0.01); g.lineTo(bx + 0.14, y + h + band - 0.03); g.lineWidth = 0.012; g.strokeStyle = '#2a211b'; g.stroke(); g.restore();
  }
  // roof planes
  const base = hs.kind === 'thatch' ? '#bba373' : hs.kind === 'tile' ? '#a46e5e' : '#7a879c';
  const lite = shade(base, 1.3), dark = shade(base, 0.52);
  const ins = Math.min(w, h) / 2;
  // plane polygons: [points, isLit]
  const planes: [number[], boolean][] = [];
  if (horiz) {
    const r0 = hs.hip ? x + ins : x, r1 = hs.hip ? x + w - ins : x + w;
    planes.push([[x, y, x + w, y, r1, y + h / 2, r0, y + h / 2], true]);
    planes.push([[r0, y + h / 2, r1, y + h / 2, x + w, y + h, x, y + h], false]);
    if (hs.hip) { planes.push([[x, y, r0, y + h / 2, x, y + h], true]); planes.push([[x + w, y, x + w, y + h, r1, y + h / 2], false]); }
  } else {
    const r0 = hs.hip ? y + ins : y, r1 = hs.hip ? y + h - ins : y + h;
    planes.push([[x, y, x + w / 2, r0, x + w / 2, r1, x, y + h], true]);
    planes.push([[x + w / 2, r0, x + w, y, x + w, y + h, x + w / 2, r1], false]);
    if (hs.hip) { planes.push([[x, y, x + w, y, x + w / 2, r0], true]); planes.push([[x, y + h, x + w / 2, r1, x + w, y + h], false]); }
  }
  g.save();
  shape(); g.clip();
  for (const [pts, lit] of planes) {
    poly(g, pts);
    g.fillStyle = lit ? lite : dark;
    g.fill();
  }
  // texture
  if (hs.kind === 'thatch') {
    // straw strands running down-slope, ragged
    for (let i = 0; i < w * h * 900; i++) {
      const px = x + rnd() * w, py = y + rnd() * h;
      const down = horiz ? (py < y + h / 2 ? 1 : -1) : 0;
      const dx = horiz ? 0 : (px < x + w / 2 ? 1 : -1);
      const l = 0.03 + rnd() * 0.05;
      g.strokeStyle = rnd() < 0.5 ? `rgba(30,26,20,${0.18 + rnd() * 0.2})` : `rgba(230,220,190,${0.08 + rnd() * 0.12})`;
      g.lineWidth = 0.006 + rnd() * 0.006;
      g.beginPath(); g.moveTo(px, py); g.lineTo(px - dx * l + (rnd() - 0.5) * 0.01, py - down * l + (rnd() - 0.5) * 0.01); g.stroke();
    }
    // rounded, thick eaves: darken towards the edge
    g.save();
    for (let k = 0; k < 4; k++) { shape(); g.strokeStyle = `rgba(20,16,10,${0.12})`; g.lineWidth = 0.05 + k * 0.05; g.stroke(); }
    g.restore();
    // layered courses
    g.strokeStyle = 'rgba(20,18,14,0.35)'; g.lineWidth = 0.014;
    for (let k = 0.12; k < 0.5; k += 0.11) {
      g.beginPath();
      if (horiz) { g.moveTo(x, y + h * k * 0.95); g.lineTo(x + w, y + h * k * 0.95); g.moveTo(x, y + h * (1 - k * 0.95)); g.lineTo(x + w, y + h * (1 - k * 0.95)); }
      else { g.moveTo(x + w * k * 0.95, y); g.lineTo(x + w * k * 0.95, y + h); g.moveTo(x + w * (1 - k * 0.95), y); g.lineTo(x + w * (1 - k * 0.95), y + h); }
      g.stroke();
    }
  } else {
    // rows of tiles/slates parallel to the ridge, staggered
    const rowH = hs.kind === 'tile' ? 0.06 : 0.05;
    const tw = hs.kind === 'tile' ? 0.07 : 0.085;
    const span = horiz ? h : w;
    for (let k = 0; k < span / rowH; k++) {
      const t = k * rowH;
      for (let u = (k % 2) * tw * 0.5; u < (horiz ? w : h); u += tw) {
        const v = 0.85 + rnd() * 0.3;
        g.fillStyle = `rgba(${v > 1 ? '230,235,255' : '0,0,6'},${Math.abs(v - 1) * 0.9})`;
        if (horiz) g.fillRect(x + u, y + t, tw - 0.008, rowH - 0.01);
        else g.fillRect(x + t, y + u, rowH - 0.01, tw - 0.008);
        g.fillStyle = 'rgba(8,8,14,0.45)';
        if (horiz) g.fillRect(x + u, y + t + rowH - 0.012, tw, 0.01);
        else g.fillRect(x + t + rowH - 0.012, y + u, 0.01, tw);
      }
    }
    // the odd missing / mossy tile
    for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(40,60,50,0.4)'; g.fillRect(x + rnd() * w, y + rnd() * h, tw, rowH); }
  }
  // ridge / hip lines
  g.lineCap = 'round';
  const ridge = () => {
    g.beginPath();
    if (horiz) {
      const r0 = hs.hip ? x + ins : x, r1 = hs.hip ? x + w - ins : x + w;
      g.moveTo(r0, y + h / 2); g.lineTo(r1, y + h / 2);
      if (hs.hip) { g.moveTo(x, y); g.lineTo(r0, y + h / 2); g.lineTo(x, y + h); g.moveTo(x + w, y); g.lineTo(r1, y + h / 2); g.lineTo(x + w, y + h); }
    } else {
      const r0 = hs.hip ? y + ins : y, r1 = hs.hip ? y + h - ins : y + h;
      g.moveTo(x + w / 2, r0); g.lineTo(x + w / 2, r1);
      if (hs.hip) { g.moveTo(x, y); g.lineTo(x + w / 2, r0); g.lineTo(x + w, y); g.moveTo(x, y + h); g.lineTo(x + w / 2, r1); g.lineTo(x + w, y + h); }
    }
  };
  ridge(); g.strokeStyle = 'rgba(10,10,14,0.6)'; g.lineWidth = hs.kind === 'thatch' ? 0.07 : 0.045; g.stroke();
  ridge(); g.strokeStyle = hs.kind === 'thatch' ? 'rgba(200,195,175,0.5)' : 'rgba(210,215,230,0.55)'; g.lineWidth = hs.kind === 'thatch' ? 0.035 : 0.018; g.stroke();
  g.restore();
  // eaves: lit top-left rim, dark bottom-right
  bevel(g, shape, 0.03, 0.4, 0.7);
  if (hs.kind === 'thatch') {
    // ragged straw ends sticking out past the eaves
    const per = (w + h) * 2;
    for (let i = 0; i < per * 60; i++) {
      const t = rnd() * per;
      let px: number, py: number, nx: number, ny: number;
      if (t < w) { px = x + t; py = y; nx = 0; ny = -1; }
      else if (t < w + h) { px = x + w; py = y + t - w; nx = 1; ny = 0; }
      else if (t < 2 * w + h) { px = x + w - (t - w - h); py = y + h; nx = 0; ny = 1; }
      else { px = x; py = y + h - (t - 2 * w - h); nx = -1; ny = 0; }
      // skip the rounded corners
      if ((px - x < 0.12 || x + w - px < 0.12) && (py - y < 0.12 || y + h - py < 0.12)) continue;
      const l = 0.015 + rnd() * 0.03;
      g.strokeStyle = rnd() < 0.6 ? 'rgba(40,32,22,0.7)' : 'rgba(200,185,150,0.5)'; g.lineWidth = 0.007;
      g.beginPath(); g.moveTo(px - nx * 0.02, py - ny * 0.02); g.lineTo(px + nx * l + (rnd() - 0.5) * 0.02, py + ny * l + (rnd() - 0.5) * 0.02); g.stroke();
    }
  }
  // chimney
  if (hs.chimney !== undefined) {
    const cx = horiz ? x + w * hs.chimney : x + w * 0.5 + 0.12, cy = horiz ? y + h * 0.5 - 0.12 : y + h * hs.chimney;
    const cs = () => rr(g, cx - 0.07, cy - 0.07, 0.14, 0.14, 0.015);
    castShadow(g, cs, 0.25, 0.6);
    cs(); litFill(g, cx - 0.07, cy - 0.07, cx + 0.07, cy + 0.07, '#b0b0b4', '#3a3a42');
    g.fillStyle = '#0c0c10'; g.fillRect(cx - 0.035, cy - 0.035, 0.07, 0.07);
  }
}

function paintWall(g: G, x0: number, y0: number, x1: number, y1: number, seed: number, crenSide: 'top' | 'left' | 'right') {
  const rnd = mulberry32(seed);
  const shape = () => g.rect(x0, y0, x1 - x0, y1 - y0);
  g.beginPath(); castShadow(g, () => { g.beginPath(); shape(); }, 0.35, 0.75);
  g.beginPath(); shape(); g.fillStyle = '#8e9098'; g.fill();
  // wall-walk flags
  const horiz = x1 - x0 > y1 - y0;
  g.save(); g.beginPath(); shape(); g.clip();
  const bs = 0.17;
  for (let a = horiz ? x0 : y0, k = 0; a < (horiz ? x1 : y1); a += bs, k++) {
    for (let b = horiz ? y0 : x0, j = 0; b < (horiz ? y1 : x1); b += 0.11, j++) {
      const o = (j % 2) * bs * 0.5;
      const v = 0.8 + rnd() * 0.35;
      g.fillStyle = shade('#a2a4ac', v);
      if (horiz) g.fillRect(a + o + 0.006, b + 0.006, bs - 0.012, 0.11 - 0.012);
      else g.fillRect(b + 0.006, a + o + 0.006, 0.11 - 0.012, bs - 0.012);
    }
  }
  g.restore();
  // crenellations on the outer side: merlons with gaps
  const ml = 0.16, gap = 0.11, mt = 0.09;
  for (let a = (horiz ? x0 : y0) + 0.02; a < (horiz ? x1 : y1) - 0.05; a += ml + gap) {
    let mx: number, my: number, mw: number, mh: number;
    if (crenSide === 'top') { mx = a; my = y0; mw = ml; mh = mt; }
    else if (crenSide === 'left') { mx = x0; my = a; mw = mt; mh = ml; }
    else { mx = x1 - mt; my = a; mw = mt; mh = ml; }
    const ms = () => rr(g, mx, my, mw, mh, 0.012);
    castShadow(g, ms, 0.12, 0.7);
    ms(); litFill(g, mx, my, mx + mw, my + mh, '#c4c6ce', '#50535e');
  }
  // inner parapet edge
  g.strokeStyle = 'rgba(10,10,14,0.55)'; g.lineWidth = 0.02;
  g.beginPath();
  if (crenSide === 'top') { g.moveTo(x0, y1); g.lineTo(x1, y1); }
  else if (crenSide === 'left') { g.moveTo(x1, y0); g.lineTo(x1, y1); }
  else { g.moveTo(x0, y0); g.lineTo(x0, y1); }
  g.stroke();
}

function roundTower(g: G, cx: number, cy: number, r: number, seed: number, cone: boolean) {
  const rnd = mulberry32(seed);
  castShadow(g, () => circ(g, cx, cy, r), 0.7, 0.75);
  circ(g, cx, cy, r);
  litFill(g, cx - r, cy - r, cx + r, cy + r, '#a8aab2', '#3c3e48');
  if (cone) {
    // conical slate roof: radial slates, lit on the moon side
    const rc = r * 0.86;
    for (let i = 0; i < 28; i++) {
      const a0 = (i / 28) * TAU, a1 = ((i + 1) / 28) * TAU;
      const lit = 0.55 + 0.45 * Math.cos((a0 + a1) / 2 + Math.PI * 0.75);
      g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, rc, a0, a1); g.closePath();
      g.fillStyle = shade('#76808f', 0.55 + lit * 0.75 + (rnd() - 0.5) * 0.08); g.fill();
    }
    for (let k = 1; k < 5; k++) { circ(g, cx, cy, (rc * k) / 5); g.strokeStyle = 'rgba(10,10,16,0.35)'; g.lineWidth = 0.012; g.stroke(); }
    circ(g, cx, cy, 0.04); g.fillStyle = '#c8cbd4'; g.fill();
  } else {
    // crenellated platform
    const fl = () => circ(g, cx, cy, r * 0.72);
    planks(g, fl, cx - r, cy - r, cx + r, cy + r, 0.07, 0.2, seed, '#8a7a6a');
    fl(); g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 0.025; g.stroke();
    // trapdoor
    rr(g, cx - 0.08, cy - 0.06, 0.13, 0.13, 0.01); g.fillStyle = '#1a1410'; g.fill();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      g.save(); g.translate(cx + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86); g.rotate(a);
      rr(g, -0.05, -0.07, 0.1, 0.14, 0.01);
      g.fillStyle = shade('#a0a2aa', 0.7 + 0.5 * (0.5 + 0.5 * Math.cos(a + Math.PI * 0.75))); g.fill();
      g.restore();
    }
  }
  circ(g, cx, cy, r); g.strokeStyle = 'rgba(8,8,12,0.6)'; g.lineWidth = 0.02; g.stroke();
}

function paintStall(g: G, x: number, y: number, w: number, h: number, col: string, seed: number) {
  const rnd = mulberry32(seed);
  const shape = () => rr(g, x, y, w, h, 0.02);
  castShadow(g, shape, 0.18, 0.6);
  // striped awning, two planes
  g.save(); shape(); g.clip();
  const n = Math.max(3, Math.round(w / 0.09));
  for (let i = 0; i < n; i++) {
    g.fillStyle = i % 2 ? shade(col, 1.15) : '#d8d4ca';
    g.fillRect(x + (i * w) / n, y, w / n + 0.002, h);
  }
  g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x, y, w, h / 2);
  g.fillStyle = 'rgba(0,0,8,0.3)'; g.fillRect(x, y + h / 2, w, h / 2);
  g.restore();
  // scalloped front edge
  g.fillStyle = shade(col, 0.6);
  for (let i = 0; i < n; i++) { g.beginPath(); g.arc(x + ((i + 0.5) * w) / n, y + h, w / n / 2, 0, Math.PI); g.fill(); }
  // goods on the table peeking out front
  for (let i = 0; i < 5; i++) { circ(g, x + 0.06 + rnd() * (w - 0.12), y + h + 0.06 + rnd() * 0.03, 0.022 + rnd() * 0.012); g.fillStyle = shade('#9a9a8a', 0.7 + rnd() * 0.5); g.fill(); }
}
function barrel(g: G, x: number, y: number, r: number) {
  castShadow(g, () => circ(g, x, y, r), 0.18, 0.7);
  circ(g, x, y, r); litFill(g, x - r, y - r, x + r, y + r, '#8e7c6c', '#2a221c');
  circ(g, x, y, r * 0.78); g.strokeStyle = 'rgba(20,20,26,0.8)'; g.lineWidth = r * 0.12; g.stroke();
  circ(g, x, y, r * 0.94); g.strokeStyle = 'rgba(150,160,180,0.55)'; g.lineWidth = r * 0.08; g.stroke();
  g.strokeStyle = 'rgba(20,16,12,0.5)'; g.lineWidth = r * 0.05;
  g.beginPath(); g.moveTo(x - r * 0.6, y); g.lineTo(x + r * 0.6, y); g.moveTo(x - r * 0.5, y - r * 0.32); g.lineTo(x + r * 0.5, y - r * 0.32); g.moveTo(x - r * 0.5, y + r * 0.32); g.lineTo(x + r * 0.5, y + r * 0.32); g.stroke();
}
function crate(g: G, x: number, y: number, s: number, a: number) {
  g.save(); g.translate(x, y); g.rotate(a);
  const sh = () => g.rect(-s / 2, -s / 2, s, s);
  castShadow(g, () => { g.beginPath(); sh(); }, 0.15, 0.7);
  g.beginPath(); sh(); litFill(g, -s / 2, -s / 2, s / 2, s / 2, '#8a7a68', '#3a3028');
  g.strokeStyle = 'rgba(20,16,12,0.7)'; g.lineWidth = s * 0.08;
  g.strokeRect(-s / 2 + s * 0.05, -s / 2 + s * 0.05, s * 0.9, s * 0.9);
  g.beginPath(); g.moveTo(-s / 2, -s / 2); g.lineTo(s / 2, s / 2); g.stroke();
  g.restore();
}
function hayCart(g: G, x: number, y: number, a: number, seed: number) {
  const rnd = mulberry32(seed);
  g.save(); g.translate(x, y); g.rotate(a);
  // wheels
  for (const s of [-1, 1]) { g.fillStyle = '#1a1612'; rr(g, -0.12, s * 0.2 - 0.03, 0.24, 0.06, 0.02); g.fill(); g.fillStyle = 'rgba(160,170,190,0.4)'; g.fillRect(-0.12, s * 0.2 - 0.004, 0.24, 0.008); }
  // shafts
  g.strokeStyle = '#3a2e24'; g.lineWidth = 0.025;
  g.beginPath(); g.moveTo(0.25, -0.1); g.lineTo(0.55, -0.08); g.moveTo(0.25, 0.1); g.lineTo(0.55, 0.08); g.stroke();
  const bed = () => rr(g, -0.27, -0.18, 0.54, 0.36, 0.02);
  castShadow(g, bed, 0.25, 0.7);
  bed(); g.fillStyle = '#4a3c30'; g.fill();
  // hay heap
  blob(g, rnd, 0, 0, 0.25, 0.16, 10, 0.2);
  g.fillStyle = '#b4a882'; g.fill();
  for (let i = 0; i < 160; i++) {
    const px = (rnd() - 0.5) * 0.46, py = (rnd() - 0.5) * 0.28, l = 0.04;
    const an = rnd() * TAU;
    g.strokeStyle = rnd() < 0.5 ? 'rgba(40,34,20,0.35)' : 'rgba(240,230,200,0.3)'; g.lineWidth = 0.006;
    g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(an) * l, py + Math.sin(an) * l); g.stroke();
  }
  g.fillStyle = 'rgba(0,0,8,0.3)'; g.beginPath(); g.ellipse(0.04, 0.05, 0.2, 0.1, 0, 0, TAU); g.fill();
  g.restore();
}
function garden(g: G, x: number, y: number, w: number, h: number, seed: number) {
  const rnd = mulberry32(seed);
  // wattle fence
  rr(g, x, y, w, h, 0.04); g.fillStyle = '#4a4036'; g.fill();
  // furrows
  const vert = h > w;
  for (let k = 0; vert ? k * 0.12 < w - 0.08 : k * 0.12 < h - 0.08; k++) {
    if (vert) { g.fillStyle = k % 2 ? '#3a3229' : '#5a4e40'; g.fillRect(x + 0.06 + k * 0.12, y + 0.06, 0.1, h - 0.12); }
    else { g.fillStyle = k % 2 ? '#3a3229' : '#5a4e40'; g.fillRect(x + 0.06, y + 0.06 + k * 0.12, w - 0.12, 0.1); }
  }
  // cabbages / leeks in cool desaturated green
  for (let i = 0; i < w * h * 70; i++) {
    const px = x + 0.08 + rnd() * (w - 0.16), py = y + 0.08 + rnd() * (h - 0.16);
    circ(g, px, py, 0.02 + rnd() * 0.022);
    g.fillStyle = shade('#6e8a72', 0.7 + rnd() * 0.5); g.fill();
    circ(g, px - 0.006, py - 0.006, 0.008); g.fillStyle = 'rgba(220,240,230,0.3)'; g.fill();
  }
  rr(g, x, y, w, h, 0.04);
  g.setLineDash([0.02, 0.015]); g.strokeStyle = '#2a221a'; g.lineWidth = 0.035; g.stroke(); g.setLineDash([]);
  rr(g, x - 0.01, y - 0.01, w, h, 0.04); g.strokeStyle = 'rgba(200,190,170,0.25)'; g.lineWidth = 0.01; g.stroke();
}
function well(g: G, x: number, y: number) {
  castShadow(g, () => circ(g, x, y, 0.22), 0.3, 0.7);
  circ(g, x, y, 0.22); litFill(g, x - 0.22, y - 0.22, x + 0.22, y + 0.22, '#b4b6be', '#40424c');
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.beginPath(); g.moveTo(x + Math.cos(a) * 0.15, y + Math.sin(a) * 0.15); g.lineTo(x + Math.cos(a) * 0.22, y + Math.sin(a) * 0.22); g.strokeStyle = 'rgba(20,20,26,0.6)'; g.lineWidth = 0.012; g.stroke(); }
  circ(g, x, y, 0.15); g.fillStyle = '#05070c'; g.fill();
  circ(g, x + 0.02, y + 0.02, 0.1); g.fillStyle = 'rgba(60,80,120,0.35)'; g.fill(); // water far below
  // little roof: two planks on posts across, with windlass
  g.save(); g.translate(x, y); g.rotate(-0.15);
  castShadow(g, () => rr(g, -0.27, -0.04, 0.54, 0.08, 0.01), 0.45, 0.6);
  rr(g, -0.27, -0.04, 0.54, 0.08, 0.01); litFill(g, -0.27, -0.04, 0.27, 0.04, '#8a7868', '#2e261e');
  g.fillStyle = '#1a1612'; g.fillRect(-0.26, -0.05, 0.05, 0.1); g.fillRect(0.21, -0.05, 0.05, 0.1);
  g.strokeStyle = '#3a2e24'; g.lineWidth = 0.02; g.beginPath(); g.moveTo(0.26, 0); g.lineTo(0.33, 0.06); g.stroke();
  g.restore();
}

// ================================================================= TOWERS

export interface TowerOpts { aim?: number; t?: number; ring?: boolean; shadow?: boolean }

// faint role-colour ring on the ground under a tower
export function paintRoleRing(g: G, x: number, y: number, role: Role, r = 0.47) {
  const col = ROLE_COLOR[role];
  g.save();
  circ(g, x, y, r);
  g.fillStyle = rgba(col, 0.09); g.fill();
  circ(g, x, y, r);
  glowStroke(g, rgba(col, 0.75), 0.026, 0.16);
  circ(g, x, y, r); g.strokeStyle = rgba(mix(col, '#ffffff', 0.5), 0.35); g.lineWidth = 0.008; g.stroke();
  g.restore();
}

// stone block ring (round turret walls) with optional merlons
function stoneRing(g: G, cx: number, cy: number, r0: number, r1: number, n: number, seed: number, merlons = 0) {
  const rnd = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * TAU + 0.02, a1 = ((i + 1) / n) * TAU - 0.02;
    const am = (a0 + a1) / 2;
    const lit = 0.5 + 0.5 * Math.cos(am + Math.PI * 0.75);
    g.beginPath(); g.arc(cx, cy, r1, a0, a1); g.arc(cx, cy, r0, a1, a0, true); g.closePath();
    g.fillStyle = shade(mix(STONE_D, STONE_L, 0.35 + lit * 0.65), 0.9 + rnd() * 0.2); g.fill();
  }
  if (merlons) {
    for (let i = 0; i < merlons; i++) {
      const a0 = (i / merlons) * TAU + 0.06, a1 = ((i + 0.55) / merlons) * TAU;
      const am = (a0 + a1) / 2;
      const lit = 0.5 + 0.5 * Math.cos(am + Math.PI * 0.75);
      const m = () => { g.beginPath(); g.arc(cx, cy, r1 + 0.005, a0, a1); g.arc(cx, cy, r1 - (r1 - r0) * 0.75, a1, a0, true); g.closePath(); };
      castShadow(g, m, 0.08, 0.6);
      m(); g.fillStyle = mix(STONE_D, '#8a93aa', 0.3 + lit * 0.7); g.fill();
      if (lit > 0.5) { g.beginPath(); g.arc(cx, cy, r1, a0, a1); g.strokeStyle = rgba(MOON, 0.45 * lit); g.lineWidth = 0.012; g.stroke(); }
    }
  }
}
function planks(g: G, shape: () => void, x0: number, y0: number, x1: number, y1: number, w: number, ang: number, seed: number, base = OAK_L) {
  const rnd = mulberry32(seed);
  g.save(); shape(); g.clip();
  g.translate((x0 + x1) / 2, (y0 + y1) / 2); g.rotate(ang);
  const R = Math.hypot(x1 - x0, y1 - y0);
  for (let u = -R; u < R; u += w) {
    g.fillStyle = shade(mix(OAK_D, base, 0.55), 0.8 + rnd() * 0.35);
    g.fillRect(u, -R, w - 0.008, R * 2);
    // butt joints
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.fillRect(u, -R + rnd() * R * 2, w, 0.01);
  }
  g.restore();
  g.save(); shape(); g.clip();
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  gr.addColorStop(0, 'rgba(180,200,240,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0.4)');
  g.fillStyle = gr; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  g.restore();
}
function ironBand(g: G, draw: () => void, w: number) {
  draw(); g.strokeStyle = IRON_D; g.lineWidth = w * 1.4; g.stroke();
  draw(); g.strokeStyle = '#4a5162'; g.lineWidth = w; g.stroke();
  g.save(); g.translate(-w * 0.25, -w * 0.25); draw(); g.strokeStyle = rgba(MOON, 0.35); g.lineWidth = w * 0.3; g.stroke(); g.restore();
}
function rivet(g: G, x: number, y: number, r = 0.012) { circ(g, x, y, r); g.fillStyle = '#9aa4bc'; g.fill(); circ(g, x + r * 0.3, y + r * 0.3, r * 0.6); g.fillStyle = '#20232c'; g.fill(); }
function pennant(g: G, x: number, y: number, ang: number, len: number, col: string, w = 0.07) {
  // pole cap
  circ(g, x, y, 0.025); g.fillStyle = '#c8ccd8'; g.fill();
  g.save(); g.translate(x, y); g.rotate(ang);
  g.beginPath();
  g.moveTo(0, -w / 2);
  g.bezierCurveTo(len * 0.35, -w * 0.9, len * 0.6, w * 0.1, len, -w * 0.05);
  g.bezierCurveTo(len * 0.62, w * 0.55, len * 0.35, w * 0.2, 0, w / 2);
  g.closePath();
  g.fillStyle = shade(col, 0.55);
  g.save(); g.shadowColor = col; g.shadowBlur = 0.12 * pxPerUnit(g); g.fill(); g.restore();
  const gr = g.createLinearGradient(0, 0, len, 0);
  gr.addColorStop(0, mix(col, '#ffffff', 0.3)); gr.addColorStop(1, shade(col, 0.6));
  g.fillStyle = gr; g.globalAlpha = 0.85; g.fill(); g.globalAlpha = 1;
  g.restore();
}
function moonEdge(g: G, shape: () => void, w = 0.014, a = 0.5) {
  g.save(); shape(); g.clip();
  g.translate(w * 0.8, w * 0.8); shape(); g.strokeStyle = rgba(MOON, a); g.lineWidth = w * 2; g.stroke();
  g.restore();
}

function towerShooter(g: G, aim: number, col: string) {
  const R = 0.4;
  // round stone turret
  castShadow(g, () => circ(g, 0, 0, R), 0.35, 0.8);
  circ(g, 0, 0, R); g.fillStyle = STONE_D; g.fill();
  stoneRing(g, 0, 0, R * 0.7, R, 18, 11, 9);
  // timber floor
  const fl = () => circ(g, 0, 0, R * 0.7);
  planks(g, fl, -R, -R, R, R, 0.07, 0.3, 12);
  fl(); g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 0.02; g.stroke();
  // painted shields hung on the parapet (role colour)
  for (const a of [Math.PI * 0.75, -Math.PI * 0.25, Math.PI * 1.75 - 0.9]) {
    const sx = Math.cos(a) * R * 0.86, sy = Math.sin(a) * R * 0.86;
    g.save(); g.translate(sx, sy); g.rotate(a + Math.PI / 2);
    g.beginPath(); g.moveTo(-0.045, -0.04); g.lineTo(0.045, -0.04); g.lineTo(0.045, 0.01); g.quadraticCurveTo(0, 0.07, -0.045, 0.01); g.closePath();
    g.fillStyle = shade(col, 0.5); glowFill(g, col, 0.06);
    g.fillStyle = shade(col, 0.75); g.fill();
    g.strokeStyle = 'rgba(230,250,255,0.6)'; g.lineWidth = 0.008; g.stroke();
    g.restore();
  }
  // crossbow on a pivot: T shape. Stock along aim, steel prod across the front, box magazine.
  g.save(); g.rotate(aim); g.scale(1.18, 1.18);
  circ(g, 0, 0, 0.09); g.fillStyle = IRON_D; g.fill(); circ(g, 0, 0, 0.09); g.strokeStyle = '#5a6274'; g.lineWidth = 0.014; g.stroke();
  castShadow(g, () => rr(g, -0.24, -0.04, 0.54, 0.08, 0.02), 0.18, 0.7);
  rr(g, -0.24, -0.04, 0.54, 0.08, 0.02); litFill(g, -0.24, -0.04, 0.3, 0.04, OAK_L, OAK_D);
  moonEdge(g, () => rr(g, -0.24, -0.04, 0.54, 0.08, 0.02));
  // prod (bow) across the front
  const prod = () => { g.beginPath(); g.moveTo(0.16, -0.33); g.quadraticCurveTo(0.3, 0, 0.16, 0.33); };
  prod(); g.strokeStyle = IRON_D; g.lineWidth = 0.05; g.stroke();
  prod(); g.strokeStyle = '#8a93a8'; g.lineWidth = 0.03; g.stroke();
  g.save(); g.translate(-0.006, -0.006); prod(); g.strokeStyle = rgba(MOON, 0.7); g.lineWidth = 0.01; g.stroke(); g.restore();
  // string drawn back to the nut
  g.beginPath(); g.moveTo(0.16, -0.33); g.lineTo(0.0, 0); g.lineTo(0.16, 0.33); g.strokeStyle = 'rgba(210,225,240,0.75)'; g.lineWidth = 0.008; g.stroke();
  // box magazine of bolts with role-colour tips
  rr(g, -0.06, -0.06, 0.2, 0.12, 0.015); litFill(g, -0.06, -0.06, 0.14, 0.06, '#6a5c50', '#1c1612');
  ironBand(g, () => { g.beginPath(); g.moveTo(-0.02, -0.06); g.lineTo(-0.02, 0.06); g.moveTo(0.1, -0.06); g.lineTo(0.1, 0.06); }, 0.014);
  for (let k = -1; k <= 1; k++) {
    g.beginPath(); g.moveTo(-0.04, k * 0.03); g.lineTo(0.2, k * 0.03); g.strokeStyle = '#2a2420'; g.lineWidth = 0.012; g.stroke();
  }
  // loaded bolt with glowing head
  g.beginPath(); g.moveTo(0.02, 0); g.lineTo(0.36, 0); g.strokeStyle = '#3a3430'; g.lineWidth = 0.016; g.stroke();
  poly(g, [0.42, 0, 0.35, -0.025, 0.35, 0.025]); g.fillStyle = col; glowFill(g, col, 0.12);
  g.fillStyle = '#e8fbff'; g.fill();
  g.restore();
  // cyan pennant on the rim
  pennant(g, -R * 0.62, -R * 0.62, -0.5, 0.32, col);
}

function towerBombard(g: G, aim: number, col: string) {
  // Trebuchet: square timber base frame on the ground, two A-frame uprights carrying an axle,
  // a long throwing arm cocked back past the tile and a stone-filled counterweight box.
  g.save(); g.rotate(aim);
  const beam = (x0: number, y0: number, x1: number, y1: number, w: number, h = 0.08) => {
    const a = Math.atan2(y1 - y0, x1 - x0), l = Math.hypot(x1 - x0, y1 - y0);
    g.save(); g.translate(x0, y0); g.rotate(a);
    const sh = () => rr(g, -w / 2, -w / 2, l + w, w, 0.012);
    castShadow(g, sh, h, 0.65);
    sh(); litFill(g, 0, -w / 2, 0, w / 2, OAK_L, OAK_D);
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.005; g.beginPath(); g.moveTo(0.02, 0); g.lineTo(l - 0.02, 0.004); g.stroke();
    g.restore();
  };
  // ground frame
  beam(-0.4, -0.3, 0.4, -0.3, 0.075);
  beam(-0.4, 0.3, 0.4, 0.3, 0.075);
  beam(-0.4, -0.3, -0.4, 0.3, 0.065);
  beam(0.4, -0.3, 0.4, 0.3, 0.065);
  beam(-0.4, -0.3, 0.4, 0.3, 0.04, 0.05);
  // counterweight box hangs between the uprights, just forward of the axle
  const cw = () => rr(g, 0.08, -0.17, 0.26, 0.34, 0.02);
  castShadow(g, cw, 0.25, 0.75);
  cw(); litFill(g, 0.08, -0.17, 0.34, 0.17, '#5e5248', '#17130f');
  g.save(); cw(); g.clip();
  const rnd = mulberry32(5);
  for (let i = 0; i < 16; i++) { blob(g, rnd, 0.1 + rnd() * 0.22, -0.15 + rnd() * 0.3, 0.035, 0.03, 6, 0.3); g.fillStyle = shade('#7d8494', 0.6 + rnd() * 0.6); g.fill(); }
  g.restore();
  // role-blue painted iron bands on the box
  for (const yy of [-0.175, 0.155]) { g.beginPath(); g.rect(0.08, yy, 0.26, 0.022); g.fillStyle = shade(col, 0.6); glowFill(g, col, 0.1); g.fillStyle = mix(col, '#ffffff', 0.2); g.fill(); }
  cw(); g.strokeStyle = IRON_D; g.lineWidth = 0.016; g.stroke();
  // A-frame braces: from the frame corners up to the axle bearings (tall, so long shadows)
  for (const s of [-1, 1]) {
    beam(-0.4, s * 0.3, 0, s * 0.27, 0.05, 0.3);
    beam(0.4, s * 0.3, 0, s * 0.27, 0.05, 0.3);
  }
  // axle with iron bearings
  castShadow(g, () => rr(g, -0.035, -0.31, 0.07, 0.62, 0.02), 0.45, 0.6);
  rr(g, -0.035, -0.31, 0.07, 0.62, 0.02); litFill(g, -0.035, 0, 0.035, 0, '#7a8296', IRON_D);
  for (const s of [-1, 1]) { circ(g, 0, s * 0.27, 0.045); g.fillStyle = IRON_D; g.fill(); rivet(g, 0, s * 0.27, 0.02); }
  // throwing arm: long end back (-x) beyond the tile, short end over the counterweight
  const arm = () => { g.beginPath(); g.moveTo(0.3, -0.045); g.lineTo(-0.86, -0.02); g.lineTo(-0.86, 0.02); g.lineTo(0.3, 0.045); g.closePath(); };
  castShadow(g, arm, 0.55, 0.6);
  arm(); litFill(g, 0, -0.045, 0, 0.045, '#7a6a5e', '#1a1512');
  moonEdge(g, arm, 0.01, 0.6);
  ironBand(g, () => { g.beginPath(); g.moveTo(-0.3, -0.035); g.lineTo(-0.3, 0.035); g.moveTo(-0.6, -0.028); g.lineTo(-0.6, 0.028); g.moveTo(0.22, -0.045); g.lineTo(0.22, 0.045); }, 0.016);
  // sling: rope from arm tip back to the pouch resting in the trough with a boulder
  g.beginPath(); g.moveTo(-0.86, 0); g.quadraticCurveTo(-0.62, 0.12, -0.42, 0.13); g.strokeStyle = 'rgba(210,200,180,0.75)'; g.lineWidth = 0.01; g.stroke();
  const rb = mulberry32(9);
  castShadow(g, () => blob(g, mulberry32(9), -0.36, 0.13, 0.075, 0.07, 7, 0.25), 0.08, 0.6);
  blob(g, rb, -0.36, 0.13, 0.075, 0.07, 7, 0.25);
  litFill(g, -0.43, 0.06, -0.29, 0.2, '#b4bccc', '#2a2e3a');
  g.restore();
  // blue pennant atop one A-frame
  const qx = -Math.sin(aim) * -0.27, qy = Math.cos(aim) * -0.27;
  pennant(g, qx, qy, aim + Math.PI * 0.8, 0.3, col);
}

function caltrop(g: G, x: number, y: number, s: number, a: number, col: string) {
  g.save(); g.translate(x, y); g.rotate(a);
  g.strokeStyle = '#141820'; g.lineWidth = s * 0.5; g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i < 4; i++) { const b = (i / 4) * TAU + (i === 3 ? 0.4 : 0); g.moveTo(0, 0); g.lineTo(Math.cos(b) * s, Math.sin(b) * s); }
  g.stroke();
  g.strokeStyle = mix(col, '#7a8aa0', 0.4); g.lineWidth = s * 0.22;
  g.stroke();
  // icy glint at the points
  for (let i = 0; i < 4; i++) { const b = (i / 4) * TAU + (i === 3 ? 0.4 : 0); circ(g, Math.cos(b) * s, Math.sin(b) * s, s * 0.18); g.fillStyle = rgba(mix(col, '#ffffff', 0.6), 0.9); g.fill(); }
  g.restore();
}
function towerSnare(g: G, t: number, col: string) {
  const R = 0.37;
  // spikes strewn on the ground around it
  const rnd = mulberry32(31);
  for (let i = 0; i < 20; i++) {
    const a = rnd() * TAU, d = R + 0.02 + rnd() * 0.1;
    caltrop(g, Math.cos(a) * d, Math.sin(a) * d, 0.04, rnd() * TAU, col);
  }
  // squat octagonal tower
  const oct = (r: number) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + Math.PI / 8; const x = Math.cos(a) * r, y = Math.sin(a) * r; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath(); };
  castShadow(g, () => oct(R), 0.25, 0.8);
  oct(R); litFill(g, -R, -R, R, R, '#5a6276', '#151821');
  // stone courses
  g.save(); oct(R); g.clip();
  for (let k = 1; k < 4; k++) { oct(R - k * 0.045); g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.008; g.stroke(); }
  g.restore();
  moonEdge(g, () => oct(R), 0.014, 0.5);
  oct(R * 0.72); g.fillStyle = '#121419'; g.fill();
  // spinning flinger: four curved iron arms with ice-blue cloth vanes around a hopper
  g.save(); g.rotate(t);
  for (let i = 0; i < 4; i++) {
    g.save(); g.rotate((i / 4) * TAU);
    const vane = () => { g.beginPath(); g.moveTo(0.06, -0.02); g.quadraticCurveTo(0.22, -0.05, 0.36, 0.06); g.lineTo(0.3, 0.12); g.quadraticCurveTo(0.2, 0.03, 0.06, 0.04); g.closePath(); };
    castShadow(g, vane, 0.12, 0.6);
    vane(); g.fillStyle = shade(col, 0.45); glowFill(g, col, 0.08);
    const gr = g.createLinearGradient(0.06, 0, 0.36, 0.06); gr.addColorStop(0, shade(col, 0.5)); gr.addColorStop(1, mix(col, '#ffffff', 0.25));
    vane(); g.fillStyle = gr; g.fill();
    g.beginPath(); g.moveTo(0.06, -0.01); g.quadraticCurveTo(0.22, -0.05, 0.36, 0.06); ironBand(g, () => { g.beginPath(); g.moveTo(0.06, -0.01); g.quadraticCurveTo(0.22, -0.05, 0.36, 0.06); }, 0.016);
    // a caltrop flung off the tip
    caltrop(g, 0.38, 0.1, 0.022, 0.7, col);
    g.restore();
  }
  g.restore();
  // motion arcs of the spinning flinger
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 4; i++) {
    const a0 = t + (i / 4) * TAU + 0.35;
    g.beginPath(); g.arc(0, 0, 0.34, a0, a0 + 0.9);
    g.strokeStyle = rgba(col, 0.35); g.lineWidth = 0.03; g.stroke();
  }
  g.restore();
  // hopper: iron cone full of spikes
  circ(g, 0, 0, 0.1); litFill(g, -0.1, -0.1, 0.1, 0.1, '#7a8296', '#14161d');
  circ(g, 0, 0, 0.065); g.fillStyle = '#0a0c10'; g.fill();
  for (let i = 0; i < 5; i++) caltrop(g, Math.cos(i * 1.3) * 0.03, Math.sin(i * 1.3) * 0.03, 0.018, i, col);
}

function towerTreasury(g: G, col: string) {
  // Mint: a square stone counting-house; slate roofs around an open courtyard where the coin press
  // stands among stacks of new coin; the forge chimney glows gold.
  const S = 0.42;
  const outer = () => rr(g, -S, -S, S * 2, S * 2, 0.03);
  castShadow(g, outer, 0.32, 0.8);
  outer(); g.fillStyle = STONE_D; g.fill();
  const I = 0.2;
  const faces: [number[], number, boolean][] = [
    [[-S, -S, S, -S, I, -I, -I, -I], 1.35, true],
    [[-S, -S, -I, -I, -I, I, -S, S], 1.15, false],
    [[S, -S, S, S, I, I, I, -I], 0.6, false],
    [[-S, S, -I, I, I, I, S, S], 0.5, true],
  ];
  const rnd = mulberry32(17);
  for (const [p, k, hz] of faces) {
    poly(g, p); g.fillStyle = shade('#5e6a80', k); g.fill();
    g.save(); poly(g, p); g.clip();
    // slate courses parallel to the eaves, staggered slates
    for (let d = 0.0; d < S - I; d += 0.035) {
      const e = S - d;
      for (let u = -S + ((d * 100) % 2 ? 0.02 : 0); u < S; u += 0.045) {
        g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,10' : '220,230,255'},${0.06 + rnd() * 0.1})`;
        if (hz) { g.fillRect(u, -e, 0.04, 0.032); g.fillRect(u, e - 0.032, 0.04, 0.032); }
        else { g.fillRect(-e, u, 0.032, 0.04); g.fillRect(e - 0.032, u, 0.032, 0.04); }
      }
      rr(g, -e, -e, e * 2, e * 2, 0.005); g.strokeStyle = 'rgba(0,0,10,0.4)'; g.lineWidth = 0.006; g.stroke();
    }
    g.restore();
  }
  g.strokeStyle = 'rgba(200,210,235,0.45)'; g.lineWidth = 0.014;
  g.beginPath(); g.moveTo(-S, -S); g.lineTo(-I, -I); g.moveTo(S, -S); g.lineTo(I, -I); g.moveTo(S, S); g.lineTo(I, I); g.moveTo(-S, S); g.lineTo(-I, I); g.stroke();
  moonEdge(g, outer, 0.014, 0.55);
  // courtyard: gold light pours up from the coin forge
  const yard = () => rr(g, -I, -I, I * 2, I * 2, 0.01);
  yard(); g.fillStyle = '#1c150a'; g.fill();
  g.save(); yard(); g.clip();
  g.globalCompositeOperation = 'lighter';
  radial(g, 0, 0, 0.34, col, 0.9);
  g.globalCompositeOperation = 'source-over';
  const stacks: [number, number, number][] = [[-0.13, 0.12, 4], [0.13, 0.13, 3], [0.13, -0.12, 4], [-0.12, -0.13, 2], [0.02, 0.15, 2], [-0.15, 0.0, 3]];
  for (const [sx, sy, h] of stacks) {
    for (let k = 0; k < h; k++) {
      circ(g, sx - k * 0.004, sy - k * 0.008, 0.036);
      g.fillStyle = k === h - 1 ? mix(col, '#ffffff', 0.5) : shade(col, 0.75 - k * 0.04); g.fill();
      g.strokeStyle = shade(col, 0.35); g.lineWidth = 0.006; g.stroke();
    }
  }
  g.restore();
  // inner eave shadow onto the yard
  g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(-I, -I, I * 2, 0.025); g.fillRect(-I, -I, 0.025, I * 2);
  // screw press: iron frame with a long fly bar and two weighted balls
  g.save(); g.rotate(-0.5);
  castShadow(g, () => rr(g, -0.34, -0.02, 0.68, 0.04, 0.02), 0.35, 0.7);
  rr(g, -0.34, -0.02, 0.68, 0.04, 0.02); litFill(g, 0, -0.02, 0, 0.02, '#aab2c6', '#1a1d26');
  for (const sgn of [-1, 1]) {
    castShadow(g, () => circ(g, sgn * 0.34, 0, 0.065), 0.35, 0.7);
    circ(g, sgn * 0.34, 0, 0.065);
    const gr = g.createRadialGradient(sgn * 0.34 - 0.022, -0.022, 0, sgn * 0.34, 0, 0.065); gr.addColorStop(0, '#d4dbee'); gr.addColorStop(0.5, '#4a5164'); gr.addColorStop(1, '#0e1016');
    g.fillStyle = gr; g.fill();
  }
  circ(g, 0, 0, 0.055); g.fillStyle = '#2a2e3a'; g.fill(); circ(g, 0, 0, 0.055); g.strokeStyle = mix(col, '#ffffff', 0.3); g.lineWidth = 0.014; g.stroke();
  g.restore();
  // forge chimney on the back corner, gold-hot flue
  const cs = () => rr(g, S - 0.2, S - 0.2, 0.15, 0.15, 0.015);
  castShadow(g, cs, 0.4, 0.7);
  cs(); litFill(g, S - 0.2, S - 0.2, S - 0.05, S - 0.05, '#8a92a6', '#2a2e3a');
  rr(g, S - 0.17, S - 0.17, 0.09, 0.09, 0.01); g.fillStyle = '#1a1206'; g.fill();
  g.save(); g.globalCompositeOperation = 'lighter'; radial(g, S - 0.125, S - 0.125, 0.12, col, 0.9); g.restore();
  // gold pennant
  pennant(g, -S + 0.02, -S + 0.02, -0.6, 0.32, col);
}

function towerMarksman(g: G, aim: number, col: string) {
  const S = 0.24; // tall narrow tower: small top, long shadow
  const top = () => rr(g, -S, -S, S * 2, S * 2, 0.03);
  // long cast shadow (height)
  g.save();
  g.fillStyle = 'rgba(0,0,0,0.55)';
  g.beginPath(); g.moveTo(-S, S); g.lineTo(-S + 0.42, S + 0.62); g.lineTo(S + 0.42, S + 0.62); g.lineTo(S + 0.42, -S + 0.62); g.lineTo(S, -S); g.lineTo(S, S); g.closePath();
  const px = pxPerUnit(g); g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 0.1 * px; g.fill();
  g.restore();
  // base of the tower visible as a wider plinth
  rr(g, -0.32, -0.32, 0.64, 0.64, 0.05); g.fillStyle = 'rgba(30,34,46,0.9)'; g.fill();
  top(); litFill(g, -S, -S, S, S, '#6a7388', '#171a24');
  stoneRingSquare(g, S, 7);
  moonEdge(g, top, 0.014, 0.55);
  // great steel bow mounted across the top, bolt along the aim
  g.save(); g.rotate(aim);
  // windlass at the back
  rr(g, -0.24, -0.09, 0.07, 0.18, 0.015); g.fillStyle = OAK_D; g.fill();
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-0.205, s * 0.09); g.lineTo(-0.205, s * 0.15); g.strokeStyle = '#7a8296'; g.lineWidth = 0.016; g.stroke(); }
  // tiller
  const til = () => rr(g, -0.2, -0.035, 0.42, 0.07, 0.02);
  castShadow(g, til, 0.15, 0.6);
  til(); litFill(g, 0, -0.035, 0, 0.035, OAK_L, OAK_D);
  // bow: wide, recurved steel, spans well past the tower
  const bow = () => { g.beginPath(); g.moveTo(0.02, -0.5); g.quadraticCurveTo(0.08, -0.48, 0.12, -0.36); g.quadraticCurveTo(0.26, -0.1, 0.24, 0); g.quadraticCurveTo(0.26, 0.1, 0.12, 0.36); g.quadraticCurveTo(0.08, 0.48, 0.02, 0.5); };
  g.save(); g.rotate(-aim); g.translate(0.12, 0.2); g.rotate(aim); bow(); g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 0.05; g.stroke(); g.restore();
  bow(); g.strokeStyle = IRON_D; g.lineWidth = 0.06; g.stroke();
  bow(); g.strokeStyle = '#a4aec4'; g.lineWidth = 0.038; g.stroke();
  g.save(); g.translate(-0.008, -0.008); bow(); g.strokeStyle = rgba(MOON, 0.85); g.lineWidth = 0.014; g.stroke(); g.restore();
  // role-colour painted bow tips (nocks)
  for (const sg of [-1, 1]) { circ(g, 0.025, sg * 0.49, 0.03); g.fillStyle = col; glowFill(g, col, 0.1); circ(g, 0.025, sg * 0.49, 0.014); g.fillStyle = '#e8fff8'; g.fill(); }
  // string, drawn
  g.beginPath(); g.moveTo(0.02, -0.5); g.lineTo(-0.16, 0); g.lineTo(0.02, 0.5); g.strokeStyle = 'rgba(220,235,245,0.8)'; g.lineWidth = 0.008; g.stroke();
  // long bolt with glowing mint head
  g.beginPath(); g.moveTo(-0.16, 0); g.lineTo(0.5, 0); g.strokeStyle = '#2a2622'; g.lineWidth = 0.022; g.stroke();
  g.beginPath(); g.moveTo(-0.16, 0); g.lineTo(-0.08, -0.03); g.moveTo(-0.16, 0); g.lineTo(-0.08, 0.03); g.strokeStyle = shade(col, 0.8); g.lineWidth = 0.012; g.stroke();
  poly(g, [0.6, 0, 0.49, -0.035, 0.51, 0, 0.49, 0.035]); g.fillStyle = col; glowFill(g, col, 0.16);
  g.fillStyle = mix(col, '#ffffff', 0.6); g.fill();
  g.restore();
  pennant(g, -S, -S, -0.4, 0.3, col, 0.06);
}
function stoneRingSquare(g: G, S: number, seed: number) {
  const rnd = mulberry32(seed);
  // crenellated rim: merlons on the four sides
  const n = 3;
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < n; i++) {
      const u = -S + 0.02 + (i * (S * 2 - 0.04)) / n;
      const w = (S * 2 - 0.04) / n * 0.6;
      let x = 0, y = 0, mw = 0, mh = 0;
      if (side === 0) { x = u; y = -S; mw = w; mh = 0.06; }
      if (side === 1) { x = S - 0.06; y = u; mw = 0.06; mh = w; }
      if (side === 2) { x = u; y = S - 0.06; mw = w; mh = 0.06; }
      if (side === 3) { x = -S; y = u; mw = 0.06; mh = w; }
      const lit = side === 0 || side === 3 ? 1.25 : 0.7;
      g.fillStyle = shade('#6e778c', lit * (0.9 + rnd() * 0.2));
      rr(g, x, y, mw, mh, 0.008); g.fill();
    }
  }
  const fl = () => rr(g, -S + 0.07, -S + 0.07, S * 2 - 0.14, S * 2 - 0.14, 0.01);
  planks(g, fl, -S, -S, S, S, 0.055, 0, seed, '#7a6a5c');
  fl(); g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 0.02; g.stroke();
}

function towerRally(g: G, t: number, col: string) {
  const S = 0.36;
  const base = () => rr(g, -S, -S, S * 2, S * 2, 0.03);
  // tall: longer shadow
  g.save();
  g.fillStyle = 'rgba(0,0,0,0.5)';
  g.beginPath(); g.moveTo(-S, S); g.lineTo(-S + 0.3, S + 0.45); g.lineTo(S + 0.3, S + 0.45); g.lineTo(S + 0.3, -S + 0.45); g.lineTo(S, -S); g.closePath();
  g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 0.1 * pxPerUnit(g); g.fill();
  g.restore();
  base(); litFill(g, -S, -S, S, S, '#636c80', '#151821');
  moonEdge(g, base, 0.014, 0.5);
  // open belfry: dark well with the bell hanging inside
  const I = S - 0.1;
  rr(g, -I, -I, I * 2, I * 2, 0.01); g.fillStyle = '#0b0c12'; g.fill();
  // white banners hanging from two sides, streaming in the wind
  for (const [bx, by, ang] of [[-S, 0.05, Math.PI * 0.92], [0.05, S, Math.PI * 0.5 + 0.2]] as [number, number, number][]) {
    g.save(); g.translate(bx, by); g.rotate(ang);
    const ban = () => { g.beginPath(); g.moveTo(0, -0.09); g.bezierCurveTo(0.12, -0.12, 0.22, -0.04, 0.36, -0.08); g.lineTo(0.28, 0); g.lineTo(0.37, 0.07); g.bezierCurveTo(0.22, 0.04, 0.12, 0.12, 0, 0.09); g.closePath(); };
    castShadow(g, ban, 0.15, 0.5);
    ban(); g.fillStyle = shade(col, 0.6); glowFill(g, col, 0.1);
    const gr = g.createLinearGradient(0, 0, 0.36, 0); gr.addColorStop(0, '#f4f7ff'); gr.addColorStop(1, '#7c86a0');
    ban(); g.fillStyle = gr; g.fill();
    // emblem stripe
    g.fillStyle = 'rgba(50,70,140,0.75)'; g.beginPath(); g.moveTo(0.1, -0.045); g.lineTo(0.15, 0); g.lineTo(0.1, 0.045); g.lineTo(0.05, 0); g.closePath(); g.fill();
    g.restore();
  }
  // headstock beam across with the bell wheel
  g.save(); g.rotate(Math.sin(t) * 0.0);
  rr(g, -I - 0.02, -0.03, I * 2 + 0.04, 0.06, 0.01); litFill(g, 0, -0.03, 0, 0.03, OAK_L, OAK_D);
  g.beginPath(); g.ellipse(0, 0, 0.05, 0.2, 0, 0, TAU); g.strokeStyle = '#3a3028'; g.lineWidth = 0.02; g.stroke();
  // bell from above: crown, shoulder, flared lip - pale bronze lit white
  const bx = Math.sin(t) * 0.04;
  for (let k = 0; k < 3; k++) {
    const r = 0.17 - k * 0.045;
    circ(g, bx, 0, r);
    const gr = g.createRadialGradient(bx - r * 0.4, -r * 0.4, 0, bx, 0, r);
    gr.addColorStop(0, '#f4f6ff'); gr.addColorStop(0.4, k === 0 ? '#9ea6b6' : '#c2c8d4'); gr.addColorStop(1, '#2a2e38');
    g.fillStyle = gr; g.fill();
    circ(g, bx, 0, r); g.strokeStyle = 'rgba(10,10,16,0.5)'; g.lineWidth = 0.008; g.stroke();
  }
  circ(g, bx, 0, 0.035); g.fillStyle = '#ffffff'; glowFill(g, col, 0.2);
  g.restore();
  // corner pinnacles: little stone spires seen from above
  for (const [cx, cy] of [[-S, -S], [S, -S], [S, S], [-S, S]]) {
    const px = cx * 0.92, py = cy * 0.92;
    castShadow(g, () => rr(g, px - 0.06, py - 0.06, 0.12, 0.12, 0.01), 0.35, 0.7);
    poly(g, [px - 0.06, py - 0.06, px + 0.06, py - 0.06, px, py]); g.fillStyle = '#8890a2'; g.fill();
    poly(g, [px - 0.06, py - 0.06, px, py, px - 0.06, py + 0.06]); g.fillStyle = '#727a8e'; g.fill();
    poly(g, [px + 0.06, py - 0.06, px + 0.06, py + 0.06, px, py]); g.fillStyle = '#353a48'; g.fill();
    poly(g, [px - 0.06, py + 0.06, px, py, px + 0.06, py + 0.06]); g.fillStyle = '#252934'; g.fill();
    circ(g, px, py, 0.014); g.fillStyle = '#ffffff'; g.fill();
  }
}

function towerPlague(g: G, t: number, col: string) {
  const R = 0.4;
  const rnd = mulberry32(77);
  // hearth ring of rough stones
  castShadow(g, () => circ(g, 0, 0, R), 0.12, 0.6);
  circ(g, 0, 0, R); g.fillStyle = '#16181c'; g.fill();
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * TAU + rnd() * 0.1;
    const lit = 0.5 + 0.5 * Math.cos(a + Math.PI * 0.75);
    blob(g, rnd, Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86, 0.075, 0.06, 7, 0.3, a);
    g.fillStyle = mix('#22252e', '#7a8296', lit * 0.8 + rnd() * 0.15); g.fill();
  }
  // green alchemical fire licking out under the pot
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.3;
    g.save(); g.translate(Math.cos(a) * 0.26, Math.sin(a) * 0.26); g.rotate(a);
    g.beginPath(); g.moveTo(-0.03, -0.035); g.quadraticCurveTo(0.06, -0.01, 0.09, 0); g.quadraticCurveTo(0.06, 0.01, -0.03, 0.035); g.closePath();
    const gr = g.createLinearGradient(-0.03, 0, 0.09, 0); gr.addColorStop(0, rgba('#e8ffb0', 0.9)); gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr; g.fill();
    g.restore();
  }
  g.restore();
  // flask rack on one side
  const fl: [number, number, string][] = [[0.3, 0.3, col], [0.39, 0.18, '#3DFFC8'], [0.2, 0.4, col]];
  for (const [fx, fy, c] of fl) {
    castShadow(g, () => circ(g, fx, fy, 0.05), 0.12, 0.7);
    circ(g, fx, fy, 0.05); g.fillStyle = shade(c, 0.35); glowFill(g, c, 0.08);
    circ(g, fx, fy, 0.04); g.fillStyle = rgba(c, 0.85); g.fill();
    circ(g, fx - 0.015, fy - 0.015, 0.012); g.fillStyle = '#ffffff'; g.fill();
    circ(g, fx, fy, 0.016); g.fillStyle = '#5a4a3a'; g.fill(); // cork
  }
  // the cauldron: black iron, thick rolled rim, three handle lugs
  const C = 0.25;
  castShadow(g, () => circ(g, 0, 0, C), 0.2, 0.75);
  circ(g, 0, 0, C); litFill(g, -C, -C, C, C, '#5e6474', '#08090c');
  for (let i = 0; i < 2; i++) { const a = i * Math.PI + 0.3; circ(g, Math.cos(a) * (C + 0.015), Math.sin(a) * (C + 0.015), 0.03); g.fillStyle = '#2a2d36'; g.fill(); }
  circ(g, 0, 0, C - 0.015); g.strokeStyle = 'rgba(190,205,240,0.4)'; g.lineWidth = 0.008; g.stroke();
  // glowing brew
  circ(g, 0, 0, C - 0.04);
  const bg = g.createRadialGradient(-0.03, -0.03, 0, 0, 0, C - 0.04);
  bg.addColorStop(0, '#f2ffc8'); bg.addColorStop(0.35, mix(col, '#ffffff', 0.3)); bg.addColorStop(0.8, col); bg.addColorStop(1, shade(col, 0.4));
  g.fillStyle = bg; glowFill(g, col, 0.2); g.fill();
  // bubbles
  for (let i = 0; i < 9; i++) {
    const a = rnd() * TAU, d = rnd() * 0.15, r = 0.012 + rnd() * 0.028;
    circ(g, Math.cos(a) * d, Math.sin(a) * d, r); g.strokeStyle = rgba('#1c3a08', 0.6); g.lineWidth = 0.007; g.stroke();
    circ(g, Math.cos(a) * d - r * 0.3, Math.sin(a) * d - r * 0.3, r * 0.3); g.fillStyle = 'rgba(255,255,255,0.8)'; g.fill();
  }
  // stirring paddle leaning on the rim
  g.save(); g.rotate(-0.7 + Math.sin(t) * 0.1);
  castShadow(g, () => rr(g, -0.05, -0.016, 0.44, 0.032, 0.014), 0.3, 0.6);
  rr(g, -0.05, -0.016, 0.44, 0.032, 0.014); litFill(g, 0, -0.016, 0, 0.016, OAK_L, OAK_D);
  g.restore();
}

// Draws a tower centred at (x, y) in the current tile-unit transform (1 unit = 1 tile).
export function paintTower(role: Role, g: G, x: number, y: number, opts: TowerOpts = {}) {
  const col = ROLE_COLOR[role];
  const aim = opts.aim ?? 0;
  const t = opts.t ?? 0;
  g.save();
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (opts.ring !== false) paintRoleRing(g, x, y, role);
  g.translate(x, y);
  switch (role) {
    case 'shooter': towerShooter(g, aim, col); break;
    case 'bombard': towerBombard(g, aim, col); break;
    case 'snare': towerSnare(g, t, col); break;
    case 'treasury': towerTreasury(g, col); break;
    case 'marksman': towerMarksman(g, aim, col); break;
    case 'rally': towerRally(g, t, col); break;
    case 'plague': towerPlague(g, t, col); break;
    case 'storm': towerMarksman(g, aim, col); break;
  }
  g.restore();
}

// ================================================================= SWARM + BOSS

type EType = 'mite' | 'runner' | 'swarmling' | 'brute' | 'shield' | 'splitter';
const E_COL: Record<EType, string> = {
  mite: '#FF7A1A', runner: '#FFC233', swarmling: '#FF9A5C', brute: '#FF4D4D', shield: '#FF8A3D', splitter: '#FF5E9E',
};
const E_R: Record<EType, number> = { mite: 0.13, runner: 0.12, swarmling: 0.085, brute: 0.24, shield: 0.18, splitter: 0.22 };
const ecol = (t: EType) => mix(E_COL[t], EMBER_TINT, 0.22);

interface Enemy { x: number; y: number; hx: number; hy: number; type: EType; r: number }

function emberHalo(g: G, e: Enemy) {
  const col = mix(ecol(e.type), '#c0102a', 0.35);
  const R = e.r * 3;
  radial(g, e.x, e.y, R, col, e.r > 0.16 ? 0.5 : 0.42, [0.9, 0.45, 0.12, 0]);
}
function emberBody(g: G, e: Enemy) {
  const col = ecol(e.type);
  const r = e.r;
  const hot = mix(col, '#ffffff', 0.55);
  g.save(); g.translate(e.x, e.y); g.rotate(Math.atan2(e.hy, e.hx));
  const shape = () => {
    switch (e.type) {
      case 'mite': circ(g, 0, 0, r); break;
      case 'swarmling': { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8, q = i % 2 ? r * 0.55 : r * 1.15; if (i) g.lineTo(Math.cos(a) * q, Math.sin(a) * q); else g.moveTo(q, 0); } g.closePath(); break; }
      case 'runner': poly(g, [r * 1.5, 0, -r * 0.9, r * 0.85, -r * 0.4, 0, -r * 0.9, -r * 0.85]); break;
      case 'brute': { g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6 + Math.PI / 6; if (i) g.lineTo(Math.cos(a) * r, Math.sin(a) * r); else g.moveTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); break; }
      case 'shield': { g.beginPath(); for (let i = 0; i < 5; i++) { const a = (i * TAU) / 5; if (i) g.lineTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95); else g.moveTo(r * 0.95, 0); } g.closePath(); break; }
      case 'splitter': { g.beginPath(); for (let i = 0; i <= 60; i++) { const a = (i / 60) * TAU; const q = r * (0.82 + 0.2 * Math.cos(3 * a)); if (i) g.lineTo(Math.cos(a) * q, Math.sin(a) * q); else g.moveTo(q, 0); } g.closePath(); break; }
    }
  };
  // shadow
  g.save(); g.translate(0.02, 0.03); shape(); g.fillStyle = 'rgba(0,0,0,0.55)'; g.fill(); g.restore();
  const small = e.type === 'mite' || e.type === 'swarmling' || e.type === 'runner';
  shape();
  g.rotate(-Math.atan2(e.hy, e.hx));
  const gr = g.createRadialGradient(-r * 0.25, -r * 0.3, 0, 0, 0, r * 1.1);
  if (small) { gr.addColorStop(0, '#fff2e0'); gr.addColorStop(0.35, hot); gr.addColorStop(0.8, col); gr.addColorStop(1, shade(col, 0.6)); }
  else { gr.addColorStop(0, shade(col, 0.5)); gr.addColorStop(0.7, mix(col, '#1a0508', 0.75)); gr.addColorStop(1, '#14060a'); }
  g.fillStyle = gr; g.fill();
  g.rotate(Math.atan2(e.hy, e.hx));
  if (!small) {
    // plated: iron plates riveted over a molten core, glowing seams
    shape(); glowStroke(g, col, r * 0.22, 0.06);
    shape(); g.strokeStyle = hot; g.lineWidth = r * 0.05; g.stroke();
    g.save(); shape(); g.clip();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5;
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r * 0.82, a, a + TAU / 3 - 0.35); g.closePath();
      g.fillStyle = '#2a2026'; g.fill();
      g.strokeStyle = 'rgba(200,170,170,0.35)'; g.lineWidth = r * 0.04; g.stroke();
      circ(g, Math.cos(a + 0.6) * r * 0.55, Math.sin(a + 0.6) * r * 0.55, r * 0.06); g.fillStyle = '#8a7a80'; g.fill();
    }
    g.restore();
    circ(g, 0, 0, r * 0.28);
    const cg = g.createRadialGradient(0, 0, 0, 0, 0, r * 0.28); cg.addColorStop(0, '#fff4e4'); cg.addColorStop(0.5, hot); cg.addColorStop(1, col);
    g.fillStyle = cg; g.fill();
  } else if (e.type === 'runner') { shape(); g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = r * 0.08; g.stroke(); }
  g.restore();
}

// Siege tower seen from above, heading along `ang`. Drawn in tile units at (x, y).
// Read as a tall tapering tower: hide-covered sloping sides (a frustum seen from above) rise from a
// wide wheeled base to a small fighting platform; glowing ember outline and arrow slits.
export function paintBoss(g: G, x: number, y: number, ang = 0, hp = 0.64, scale = 1) {
  const col = '#ff5a2a';           // ember orange-red outline
  const hot = '#ffd2a0';
  const rnd = mulberry32(404);
  g.save();
  g.translate(x, y); g.scale(scale, scale);
  // ember light on the ground
  g.save(); g.globalCompositeOperation = 'lighter'; radial(g, 0, 0, 1.3, '#ff3a1a', 0.35); g.restore();
  const L = 0.56, W = 0.42;  // base half length (along travel) / half width
  const PL = 0.27, PW = 0.22; // platform half sizes
  // long shadow from its height (in world space: bottom-right)
  g.save();
  const px = pxPerUnit(g);
  g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 0.12 * px;
  g.fillStyle = 'rgba(0,0,0,0.55)';
  g.translate(0.35, 0.5); g.rotate(ang); rr(g, -L, -W, L * 2, W * 2, 0.05); g.fill();
  g.restore();
  g.rotate(ang);
  // big spoked wheels, three a side, poking out past the base
  for (const s of [-1, 1]) {
    for (const wx of [-0.36, 0.02, 0.4]) {
      const wy = s * (W + 0.06);
      const wh = () => rr(g, wx - 0.15, wy - 0.06, 0.3, 0.12, 0.04);
      wh(); litFill(g, wx - 0.15, wy - 0.06, wx + 0.15, wy + 0.06, '#4a3430', '#0a0606');
      g.save(); wh(); g.clip();
      for (let k = -3; k <= 3; k++) { g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(wx + k * 0.045 - 0.007, wy - 0.06, 0.014, 0.12); }
      g.restore();
      wh(); glowStroke(g, rgba(col, 0.9), 0.012, 0.07);
      rivet(g, wx, wy, 0.022);
    }
    // axle beams
    g.fillStyle = '#140a08'; g.fillRect(-0.5, s * (W - 0.02) - 0.015, 1.0, 0.03);
  }
  // base deck
  const base = () => rr(g, -L, -W, L * 2, W * 2, 0.05);
  base(); g.fillStyle = '#0e0606'; g.fill();
  // four sloping hide-covered faces (lit by facing; moon is world top-left)
  const faces: [number[], number][] = [
    [[-L, -W, L, -W, PL, -PW, -PL, -PW], -Math.PI / 2],
    [[L, -W, L, W, PL, PW, PL, -PW], 0],
    [[L, W, -L, W, -PL, PW, PL, PW], Math.PI / 2],
    [[-L, W, -L, -W, -PL, -PW, -PL, PW], Math.PI],
  ];
  for (const [p, nrm] of faces) {
    const wa = nrm + ang; // world facing
    const lit = 0.5 + 0.5 * Math.cos(wa + Math.PI * 0.75);
    poly(g, p);
    g.fillStyle = mix('#0b0504', '#4a2a20', lit); g.fill();
    // stitched hide panels
    g.save(); poly(g, p); g.clip();
    for (let i = 0; i < 6; i++) {
      const t = rnd();
      const cx = p[0] + (p[2] - p[0]) * t * 0.9 + (p[6] - p[0]) * 0.4, cy = p[1] + (p[3] - p[1]) * t * 0.9 + (p[7] - p[1]) * 0.4;
      blob(g, rnd, cx, cy, 0.12, 0.09, 6, 0.4);
      g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0,0.25' : '120,70,50,0.18'})`; g.fill();
      g.setLineDash([0.018, 0.014]); g.strokeStyle = rgba(col, 0.3); g.lineWidth = 0.006; g.stroke(); g.setLineDash([]);
    }
    // horizontal courses between base edge and platform edge: reads as a sloped, tall face
    for (const f of [0.28, 0.55, 0.8]) {
      g.beginPath();
      g.moveTo(p[0] + (p[6] - p[0]) * f, p[1] + (p[7] - p[1]) * f);
      g.lineTo(p[2] + (p[4] - p[2]) * f, p[3] + (p[5] - p[3]) * f);
      g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 0.014; g.stroke();
      g.strokeStyle = rgba('#ffb080', 0.12 + lit * 0.2); g.lineWidth = 0.005; g.stroke();
    }
    g.restore();
    // glowing arrow slits on each face
    const mx = (p[0] + p[2] + p[4] + p[6]) / 4, my = (p[1] + p[3] + p[5] + p[7]) / 4;
    const ex = (p[2] - p[0]), ey = (p[3] - p[1]); const el = Math.hypot(ex, ey);
    for (const k of [-0.25, 0.25]) {
      g.save(); g.translate(mx + (ex / el) * k * el * 0.6, my + (ey / el) * k * el * 0.6); g.rotate(Math.atan2(ey, ex) + Math.PI / 2);
      g.beginPath(); g.rect(-0.028, -0.009, 0.056, 0.018);
      g.fillStyle = hot; glowFill(g, col, 0.12); g.fill();
      g.restore();
    }
  }
  // corner posts (edges of the frustum)
  g.strokeStyle = '#26120e'; g.lineWidth = 0.03;
  g.beginPath(); g.moveTo(-L, -W); g.lineTo(-PL, -PW); g.moveTo(L, -W); g.lineTo(PL, -PW); g.moveTo(L, W); g.lineTo(PL, PW); g.moveTo(-L, W); g.lineTo(-PL, PW); g.stroke();
  g.strokeStyle = rgba(col, 0.7); g.lineWidth = 0.008; g.stroke();
  // top fighting platform: plank floor, embers glowing up through the gaps
  const plat = () => rr(g, -PL, -PW, PL * 2, PW * 2, 0.02);
  plat(); g.fillStyle = '#0a0505'; g.fill();
  planks(g, () => rr(g, -PL + 0.03, -PW + 0.03, PL * 2 - 0.06, PW * 2 - 0.06, 0.01), -PL, -PW, PL, PW, 0.055, Math.PI / 2, 3, '#4a2a22');
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) { const ex = -PL + 0.06 + i * 0.09; g.fillStyle = rgba(col, 0.45); g.fillRect(ex, -PW + 0.04, 0.007, PW * 2 - 0.08); }
  radial(g, 0, 0, 0.25, col, 0.4);
  g.restore();
  // parapet merlons around the platform
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
    const mx = -PL + 0.02 + i * (PL * 2 - 0.08) / 4;
    g.fillStyle = '#2a1410'; g.fillRect(mx, s * PW - 0.025, 0.05, 0.05);
  }
  plat(); glowStroke(g, col, 0.018, 0.1);
  // the swarm mans it: a few embers crowding the fighting platform
  for (const [ex, ey, er] of [[-0.12, -0.08, 0.05], [0.05, 0.1, 0.045], [0.14, -0.06, 0.05], [-0.04, 0.02, 0.04], [-0.17, 0.11, 0.04]] as [number, number, number][]) {
    g.save(); g.globalCompositeOperation = 'lighter'; radial(g, ex, ey, er * 3, '#ff5a1a', 0.5); g.restore();
    circ(g, ex + 0.008, ey + 0.012, er); g.fillStyle = 'rgba(0,0,0,0.5)'; g.fill();
    circ(g, ex, ey, er);
    const eg = g.createRadialGradient(ex - er * 0.3, ey - er * 0.3, 0, ex, ey, er);
    eg.addColorStop(0, '#fff0dc'); eg.addColorStop(0.4, '#ffb070'); eg.addColorStop(1, '#e0401a');
    g.fillStyle = eg; g.fill();
  }
  // folded drawbridge ramp at the front (direction of travel)
  const ramp = () => rr(g, L - 0.01, -0.24, 0.14, 0.48, 0.02);
  ramp(); g.fillStyle = '#1e0e0a'; g.fill();
  g.strokeStyle = rgba(col, 0.5); g.lineWidth = 0.006;
  for (let k = -3; k <= 3; k++) { g.beginPath(); g.moveTo(L - 0.01, k * 0.065); g.lineTo(L + 0.13, k * 0.065); g.stroke(); }
  for (const s of [-1, 1]) { g.setLineDash([0.014, 0.01]); g.beginPath(); g.moveTo(L + 0.1, s * 0.2); g.lineTo(PL, s * (PW - 0.03)); g.strokeStyle = '#9a8a86'; g.lineWidth = 0.012; g.stroke(); g.setLineDash([]); }
  ramp(); glowStroke(g, rgba(col, 0.85), 0.012, 0.07);
  // warm glowing outline of the base (the swarm's style)
  base(); glowStroke(g, col, 0.026, 0.18);
  base(); g.strokeStyle = hot; g.lineWidth = 0.008; g.stroke();
  // ember war pennant on the platform
  pennant(g, -PL + 0.03, -PW + 0.03, Math.PI + 0.6, 0.32, '#ff4a2a', 0.07);
  g.rotate(-ang);
  // health arc
  const R = 0.84;
  g.lineCap = 'round';
  g.beginPath(); g.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + TAU); g.strokeStyle = 'rgba(20,4,10,0.85)'; g.lineWidth = 0.08; g.stroke();
  g.beginPath(); g.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + TAU * hp); g.strokeStyle = '#FF3D6A'; g.lineWidth = 0.05;
  g.save(); g.shadowColor = '#FF3D6A'; g.shadowBlur = 0.1 * pxPerUnit(g); g.stroke(); g.restore();
  g.restore();
}

// ================================================================= LIGHT

interface Light { x: number; y: number; r: number; col: string; a: number }

function applyLight(g: G, Lc: HTMLCanvasElement) {
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'multiply';
  g.drawImage(Lc, 0, 0);
  g.restore();
}
function newLightMap(w: number, h: number, S: number, ox: number, oy: number, ambient: string) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const L = c.getContext('2d')!;
  L.fillStyle = ambient;
  L.fillRect(0, 0, w, h);
  L.setTransform(S, 0, 0, S, ox, oy);
  L.globalCompositeOperation = 'lighter';
  return { c, L };
}
function addLight(L: G, l: Light) { radial(L, l.x, l.y, l.r, l.col, l.a, [1, 0.6, 0.22, 0]); }

// small warm lantern point (overlay pass)
function lanternPoint(g: G, x: number, y: number, k = 1) {
  g.save(); g.globalCompositeOperation = 'lighter';
  radial(g, x, y, 0.22 * k, LANTERN, 0.6);
  circ(g, x, y, 0.025 * k); g.fillStyle = '#fff1d0'; g.fill();
  g.restore();
}

// ================================================================= BOARD

const BOARD_TOWERS = PLACEMENTS;

function enemiesOnLane(path: Path, rnd: () => number, bossD: number): Enemy[] {
  const out: Enemy[] = [];
  const pt = { x: 0, y: 0, hx: 1, hy: 0 };
  const types: EType[] = ['mite', 'mite', 'mite', 'mite', 'mite', 'mite', 'swarmling', 'swarmling', 'swarmling', 'swarmling', 'runner', 'runner', 'runner', 'shield', 'brute', 'splitter'];
  // clumps with gaps (towers thin the stream)
  const clumps: [number, number, number][] = [ // [start, end, count]
    [1.45, 3.5, 16], [4.0, 8.6, 26], [9.3, 12.4, 16], [12.9, bossD - 0.95, 10], [bossD + 0.95, 23.5, 18], [24.2, 28.5, 20], [29.4, 33.0, 16], [33.6, 36.3, 14],
  ];
  for (const [a, b, n] of clumps) {
    for (let i = 0; i < n; i++) {
      const d = a + rnd() * (b - a);
      const type = types[Math.floor(rnd() * types.length)];
      path.at(d, (rnd() - 0.5) * 0.5, pt);
      out.push({ x: pt.x, y: pt.y, hx: pt.hx, hy: pt.hy, type, r: E_R[type] * (0.9 + rnd() * 0.2) });
    }
  }
  // bigger ones first so sparks draw on top
  out.sort((p, q) => q.r - p.r);
  return out;
}

export function paintBoard(canvas: HTMLCanvasElement) {
  const W = canvas.width, H = canvas.height;
  const S = W / COLS;
  const g = canvas.getContext('2d')!;
  const path = buildPath();
  const blocked = (c: number, r: number) => c >= 0 && c < COLS && r >= 0 && r < ROWS && path.blocked[r * COLS + c] === 1;
  g.setTransform(S, 0, 0, S, 0, 0);
  const scene: Scene = { g, L: g, path, blocked, x0: 0, y0: 0, x1: COLS, y1: ROWS };
  const rnd = mulberry32(0xa9e5);

  // ---------- albedo ----------
  paintEarth(scene, 101);
  const towerAt = new Set(BOARD_TOWERS.map(([, c, r]) => c + ',' + r));
  paintYards(scene, 202, (x, y) => {
    const c = Math.floor(x), r = Math.floor(y);
    if (blocked(c, r)) return 0;
    // cobbled yards favoured next to the lane and under towers
    let k = 0.04;
    if (towerAt.has(c + ',' + r)) k = 1;
    const ld = laneDist(path, x, y);
    if (ld < 0.95) k = Math.max(k, 0.7);
    return k;
  });
  // tower foundations: round flag pads (where you build)
  for (const [, c, r] of BOARD_TOWERS) towerPad(g, c + 0.5, r + 0.5, c * 31 + r);
  // gardens
  garden(g, 7.12, 3.12, 0.76, 1.76, 1);
  garden(g, 7.12, 9.12, 0.76, 1.76, 2);
  garden(g, 1.7, 11.15, 1.2, 0.75, 3);
  garden(g, 9.12, 10.6, 0.7, 1.25, 4);
  const puds = paintLane(scene, 303);

  // props
  well(g, 4.5, 7.45);
  barrel(g, 5.35, 3.35, 0.09); barrel(g, 5.55, 3.42, 0.08); barrel(g, 5.42, 3.6, 0.085);
  barrel(g, 0.55, 9.3, 0.09); barrel(g, 0.72, 9.45, 0.08);
  barrel(g, 3.62, 10.55, 0.085); barrel(g, 3.45, 10.7, 0.08);
  crate(g, 2.4, 7.6, 0.16, 0.2); crate(g, 2.58, 7.72, 0.13, -0.3); crate(g, 7.6, 7.35, 0.15, 0.4);
  crate(g, 4.4, 4.4, 0.15, 0.1); barrel(g, 4.62, 4.5, 0.08);
  hayCart(g, 7.45, 6.45, 0.3, 7);
  hayCart(g, 1.35, 9.85, -1.4, 8);
  hayCart(g, 2.6, 12.2, 1.5, 9);

  // market stalls by the gate
  paintStall(g, 3.1, 0.6, 0.62, 0.42, '#3f6fb0', 21);
  paintStall(g, 3.95, 0.55, 0.6, 0.45, '#7a4a8a', 22);
  paintStall(g, 4.8, 0.62, 0.56, 0.4, '#2f8a80', 23);
  paintStall(g, 3.3, 1.3, 0.58, 0.38, '#4a5a9a', 24);
  crate(g, 4.4, 1.5, 0.13, 0.5); barrel(g, 4.7, 1.45, 0.08); barrel(g, 5.1, 1.4, 0.075);

  // walls (left, right, top) - drawn before houses so roofs overhang
  paintWall(g, -0.12, 0.3, 0.17, ROWS, 41, 'left');
  paintWall(g, COLS - 0.17, 0.3, COLS + 0.12, ROWS, 42, 'right');
  paintWall(g, -0.2, -0.2, 1.0, 0.36, 43, 'top');
  paintWall(g, 2.0, -0.2, COLS + 0.2, 0.36, 44, 'top');

  // houses
  const houses: House[] = [
    { x: 5.75, y: 0.3, w: 1.35, h: 0.9, kind: 'thatch', chimney: 0.7, seed: 1 },
    { x: 7.2, y: 0.28, w: 1.15, h: 1.1, kind: 'tile', hip: true, chimney: 0.3, seed: 2 },
    { x: 8.45, y: 0.3, w: 1.4, h: 1.25, kind: 'slate', hip: true, seed: 3 },
    { x: 9.12, y: 2.2, w: 0.74, h: 1.2, kind: 'thatch', seed: 4 },
    { x: 9.12, y: 3.5, w: 0.74, h: 1.3, kind: 'tile', chimney: 0.6, seed: 5 },
    { x: 0.16, y: 2.95, w: 0.78, h: 1.5, kind: 'tile', chimney: 0.4, seed: 6 },
    { x: 0.16, y: 6.1, w: 0.78, h: 1.7, kind: 'thatch', seed: 7 },
    { x: 9.12, y: 8.7, w: 0.74, h: 1.7, kind: 'slate', hip: true, seed: 8 },
    { x: 0.16, y: 10.3, w: 1.35, h: 0.8, kind: 'thatch', chimney: 0.3, seed: 9 },
    { x: 0.16, y: 11.25, w: 1.4, h: 1.15, kind: 'tile', hip: true, seed: 10 },
    { x: 0.16, y: 12.6, w: 1.9, h: 1.3, kind: 'thatch', chimney: 0.75, seed: 11 },
    { x: 6.3, y: 12.35, w: 1.35, h: 1.5, kind: 'slate', chimney: 0.5, seed: 12 },
    { x: 7.75, y: 12.15, w: 2.1, h: 1.0, kind: 'tile', hip: true, chimney: 0.25, seed: 13 },
    { x: 7.75, y: 13.25, w: 2.1, h: 0.75, kind: 'thatch', seed: 14 },
    { x: 9.12, y: 6.0, w: 0.74, h: 0.62, kind: 'tile', seed: 15 },
  ];
  for (const hs of houses) paintHouse(g, hs);
  const highs: [number, number, number, number][] = houses.map((h) => [h.x, h.y, h.w, h.h]);

  // ---------- town gate (entrance, top-left) ----------
  const gx = path.px[0];
  // gatehouse block over the lane
  const gh = () => rr(g, gx - 0.62, -0.25, 1.24, 0.69, 0.03);
  castShadow(g, gh, 0.5, 0.8);
  gh(); litFill(g, gx - 0.6, -0.25, gx + 0.6, 0.35, '#a6a8b0', '#3a3c46');
  g.save(); gh(); g.clip();
  for (let yy = -0.25; yy < 0.35; yy += 0.1) for (let xx = gx - 0.62 + ((yy * 10) % 2 ? 0.08 : 0); xx < gx + 0.62; xx += 0.17) { g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 0.008; g.strokeRect(xx, yy, 0.17, 0.1); }
  g.restore();
  g.fillStyle = '#060608'; g.fillRect(gx - 0.46, 0.36, 0.92, 0.08);
  roundTower(g, gx - 0.92, 0.32, 0.46, 51, true);
  roundTower(g, gx + 0.92, 0.32, 0.46, 52, true);

  // ---------- castle keep gatehouse (exit, bottom) ----------
  const kx = path.px[path.n - 1];
  const ky = ROWS - 1.36; // front face of the gatehouse
  const kb = () => rr(g, kx - 1.25, ky, 2.5, 1.7, 0.04);
  castShadow(g, kb, 0.6, 0.85);
  kb(); litFill(g, kx - 1.25, ky, kx + 1.25, ky + 1.4, '#a4a6ae', '#353742');
  g.save(); kb(); g.clip();
  for (let yy = ky, k = 0; yy < ky + 1.4; yy += 0.11, k++) for (let xx = kx - 1.25 + (k % 2) * 0.09; xx < kx + 1.25; xx += 0.18) { g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 0.008; g.strokeRect(xx, yy, 0.18, 0.11); }
  // wall-walk inner roof: lead/slate strip
  g.fillStyle = 'rgba(30,34,46,0.55)'; g.fillRect(kx - 1.25, ky + 0.2, 2.5, 0.5);
  g.restore();
  // crenellated front edge
  for (let xx = kx - 1.2; xx < kx + 1.2; xx += 0.24) {
    if (Math.abs(xx + 0.075 - kx) < 0.5) continue;
    const ms = () => rr(g, xx, ky, 0.15, 0.09, 0.01);
    castShadow(g, ms, 0.12, 0.6);
    ms(); litFill(g, xx, ky, xx + 0.15, ky + 0.09, '#d0d2da', '#5a5c66');
  }
  // gateway arch facing the swarm: the passage, warm-lit from the keep inside
  g.fillStyle = '#0a0806'; rr(g, kx - 0.4, ky - 0.02, 0.8, 0.5, 0.02); g.fill();
  // arch voussoirs around the doorway
  for (let k = 0; k < 9; k++) { const tx = kx - 0.44 + k * 0.11; g.fillStyle = k % 2 ? '#8e9098' : '#b0b2ba'; g.fillRect(tx, ky - 0.06, 0.1, 0.05); }
  // raised portcullis teeth
  for (let k = 0; k < 7; k++) { const tx = kx - 0.33 + k * 0.11; g.fillStyle = '#20232c'; g.fillRect(tx - 0.01, ky - 0.01, 0.02, 0.06); poly(g, [tx - 0.016, ky + 0.05, tx + 0.016, ky + 0.05, tx, ky + 0.1]); g.fillStyle = '#7a8296'; g.fill(); }
  highs.push([kx - 1.62, ky - 0.15, 3.24, 1.6], [gx - 1.32, -0.2, 2.64, 0.75]);
  roundTower(g, kx - 1.12, ky + 0.35, 0.5, 61, false);
  roundTower(g, kx + 1.12, ky + 0.35, 0.5, 62, false);

  // ---------- light map ----------
  const { c: Lc, L } = newLightMap(W, H, S, 0, 0, '#3a4358');
  // moon: cold wash, brighter top-left
  {
    const gr = L.createLinearGradient(0, 0, COLS, ROWS);
    gr.addColorStop(0, 'rgba(85,100,130,0.6)'); gr.addColorStop(0.5, 'rgba(50,60,85,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    L.fillStyle = gr; L.fillRect(0, 0, COLS, ROWS);
  }
  // roofs, wall tops and towers stand higher and catch more moonlight
  L.fillStyle = 'rgba(70,78,96,0.75)';
  for (const [x, y, w, h] of highs) L.fillRect(x, y, w, h);
  L.fillStyle = 'rgba(60,66,84,0.6)';
  L.fillRect(-0.2, -0.2, COLS + 0.4, 0.56); L.fillRect(-0.2, 0, 0.37, ROWS); L.fillRect(COLS - 0.17, 0, 0.4, ROWS);
  const lanterns: [number, number, number][] = [
    [gx - 0.4, 0.5, 1], [gx + 0.4, 0.5, 1],           // gate
    [4.2, 1.15, 1],                                      // market
    [4.5, 7.05, 0.9],                                    // well
    [kx - 0.55, ky - 0.12, 1.1], [kx + 0.55, ky - 0.12, 1.1], // keep
    [0.98, 6.95, 0.8], [9.0, 4.2, 0.8], [6.9, 12.25, 0.8], // house doors
  ];
  for (const [x, y, k] of lanterns) addLight(L, { x, y, r: 1.2 * k, col: LANTERN, a: 0.9 });
  // keep doorway: big warm pool up the lane - the fire the swarm wants
  addLight(L, { x: kx, y: ky - 0.2, r: 2.4, col: '#ff9a40', a: 0.7 });
  addLight(L, { x: kx, y: ky - 0.1, r: 1.0, col: '#ffcf8a', a: 0.8 });
  // tower role pools
  for (const [role, c, r] of BOARD_TOWERS) addLight(L, { x: c + 0.5, y: r + 0.5, r: 1.35, col: ROLE_COLOR[role], a: 0.62 });
  // swarm ember light on the cobbles
  const bossD = 17.2;
  const ens = enemiesOnLane(path, rnd, bossD);
  for (const e of ens) addLight(L, { x: e.x, y: e.y, r: e.r * 6, col: '#ff5a2a', a: 0.28 });
  const bp = { x: 0, y: 0, hx: 1, hy: 0 };
  path.at(bossD, 0, bp);
  addLight(L, { x: bp.x, y: bp.y, r: 1.8, col: '#ff4a1a', a: 0.5 });
  // the gate glows from the swarm outside
  addLight(L, { x: gx, y: -0.2, r: 1.6, col: '#ff6a2a', a: 0.6 });
  applyLight(g, Lc);

  // ---------- overlay ----------
  g.setTransform(S, 0, 0, S, 0, 0);
  // puddle sheen: moon reflection + a warm reflection near embers
  for (const p of puds) {
    const pr = mulberry32(p.seed);
    g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
    blob(g, pr, 0, 0, p.rx, p.ry, 9, 0.35);
    g.clip();
    g.globalCompositeOperation = 'lighter';
    const gr = g.createLinearGradient(-p.rx, -p.ry, p.rx, p.ry);
    gr.addColorStop(0, 'rgba(120,150,210,0.35)'); gr.addColorStop(0.5, 'rgba(40,55,90,0.1)'); gr.addColorStop(1, 'rgba(120,150,210,0.2)');
    g.fillStyle = gr; g.fillRect(-p.rx, -p.ry, p.rx * 2, p.ry * 2);
    g.strokeStyle = 'rgba(200,220,255,0.35)'; g.lineWidth = 0.01;
    g.beginPath(); g.moveTo(-p.rx * 0.6, -p.ry * 0.2); g.lineTo(p.rx * 0.2, -p.ry * 0.5); g.stroke();
    g.restore();
  }
  // town gate portcullis, half raised, back-lit by the swarm pouring in from outside
  {
    g.save(); g.globalCompositeOperation = 'lighter';
    radial(g, gx, 0.42, 0.8, '#ff5a20', 0.55);
    g.fillStyle = 'rgba(255,110,40,0.45)'; g.fillRect(gx - 0.44, 0.38, 0.88, 0.2);
    g.restore();
    g.strokeStyle = '#12141a'; g.lineWidth = 0.03;
    g.beginPath();
    for (let k = 0; k < 8; k++) { const tx = gx - 0.39 + k * 0.111; g.moveTo(tx, 0.36); g.lineTo(tx, 0.58); }
    for (const yy of [0.42, 0.52]) { g.moveTo(gx - 0.44, yy); g.lineTo(gx + 0.44, yy); }
    g.stroke();
    g.strokeStyle = 'rgba(170,180,200,0.55)'; g.lineWidth = 0.008;
    g.beginPath(); for (let k = 0; k < 8; k++) { const tx = gx - 0.39 + k * 0.111 - 0.008; g.moveTo(tx, 0.36); g.lineTo(tx, 0.57); } g.stroke();
    for (let k = 0; k < 8; k++) { const tx = gx - 0.39 + k * 0.111; poly(g, [tx - 0.02, 0.58, tx + 0.02, 0.58, tx, 0.64]); g.fillStyle = '#8a92a6'; g.fill(); }
  }
  // lit windows (sparse) and lanterns
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const [x, y] of [[6.3, 1.27], [7.6, 1.45], [0.5, 4.52], [8.9, 13.45], [6.7, 13.92], [1.0, 12.47]] as [number, number][]) {
    g.fillStyle = 'rgba(255,190,110,0.9)'; g.fillRect(x - 0.03, y - 0.02, 0.06, 0.035);
    radial(g, x, y + 0.08, 0.25, LANTERN, 0.35);
  }
  g.restore();
  for (const [x, y, k] of lanterns) lanternPoint(g, x, y, k);
  // keep doorway glow
  g.save(); g.globalCompositeOperation = 'lighter';
  const dg = g.createLinearGradient(0, ky + 0.45, 0, ky); dg.addColorStop(0, 'rgba(255,200,120,0.95)'); dg.addColorStop(1, 'rgba(255,140,60,0.25)');
  g.fillStyle = dg; rr(g, kx - 0.36, ky + 0.02, 0.72, 0.44, 0.02); g.fill();
  radial(g, kx, ky + 0.15, 0.9, '#ffb060', 0.55);
  g.restore();
  // banners on the keep towers (defender's colour: deep blue with silver)
  // the defenders' banners: long blue-and-silver banners hung down the gatehouse front, lit by the doorway
  for (const bxo of [-0.7, 0.7]) {
    const bx = kx + bxo, by = ky + 0.02;
    g.save(); g.translate(bx, by); g.scale(1.35, 1.35); g.translate(-bx, -by);
    g.beginPath(); g.moveTo(bx - 0.11, by); g.lineTo(bx + 0.11, by); g.lineTo(bx + 0.11, by - 0.36); g.lineTo(bx, by - 0.29); g.lineTo(bx - 0.11, by - 0.36); g.closePath();
    const gr = g.createLinearGradient(bx - 0.11, 0, bx + 0.11, 0); gr.addColorStop(0, '#2a3e9a'); gr.addColorStop(0.5, '#4a66d8'); gr.addColorStop(1, '#1a2660');
    g.fillStyle = gr; g.fill();
    g.strokeStyle = 'rgba(220,230,255,0.6)'; g.lineWidth = 0.01; g.stroke();
    // silver tower emblem
    g.fillStyle = '#d8e0f4';
    g.fillRect(bx - 0.035, by - 0.2, 0.07, 0.1);
    for (const q of [-0.035, -0.005, 0.025]) g.fillRect(bx + q, by - 0.225, 0.016, 0.03);
    g.fillStyle = 'rgba(30,40,90,1)'; g.fillRect(bx - 0.01, by - 0.13, 0.02, 0.03);
    // warm doorway light raking across the cloth
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgba(255,150,70,0.12)'; g.fillRect(bx - 0.11, by - 0.36, 0.22, 0.36);
    g.restore();
    // pole
    g.fillStyle = '#c8ccd8'; g.fillRect(bx - 0.17, by - 0.012, 0.34, 0.022);
  }
  for (const s of [-1, 1]) pennant(g, kx + s * 1.12, ky + 0.35, s < 0 ? Math.PI * 1.1 : -0.1, 0.5, '#4a6cff', 0.1);

  // ---------- towers ----------
  const aimAt = (x: number, y: number, tx: number, ty: number) => Math.atan2(ty - y, tx - x);
  const pt = { x: 0, y: 0, hx: 1, hy: 0 };
  const targets: Record<string, number> = { '2,3': 4.0, '6,7': 26.5, '4,3': 13.5, '3,9': 26.4, '3,6': 19.6, '2,10': 33.8 };
  for (const [role, c, r] of BOARD_TOWERS) {
    const x = c + 0.5, y = r + 0.5;
    const td = targets[c + ',' + r];
    let aim = -Math.PI / 2;
    if (td !== undefined) { path.at(td, 0, pt); aim = aimAt(x, y, pt.x, pt.y); }
    // trebuchet: frame aimed, arm cocked back (towards the far side)
    paintTower(role, g, x, y, { aim, t: c * 1.7 + r });
  }

  // ---------- attacks frozen mid-action ----------
  g.save(); g.globalCompositeOperation = 'lighter';
  const bolt = (x0: number, y0: number, x1: number, y1: number, col: string, w = 0.03, len = 0.35) => {
    const a = Math.atan2(y1 - y0, x1 - x0);
    g.save(); g.translate(x1, y1); g.rotate(a);
    const gr = g.createLinearGradient(-len, 0, 0, 0); gr.addColorStop(0, rgba(col, 0)); gr.addColorStop(0.8, rgba(col, 0.8)); gr.addColorStop(1, '#ffffff');
    g.fillStyle = gr; g.beginPath(); g.ellipse(-len / 2, 0, len / 2, w, 0, 0, TAU); g.fill();
    radial(g, 0, 0, 0.12, col, 0.6);
    g.restore();
  };
  // crossbow volleys
  path.at(3.6, 0.1, pt); bolt(2.5, 3.5, pt.x + 0.25, pt.y + 0.5, ROLE_COLOR.shooter);
  path.at(4.2, -0.1, pt); bolt(2.5, 3.5, 2.2, 2.7, ROLE_COLOR.shooter);
  bolt(6.5, 7.5, 7.3, 8.25, ROLE_COLOR.shooter); bolt(6.5, 7.5, 6.9, 8.1, ROLE_COLOR.shooter, 0.025, 0.28);
  // arbalest: long piercing line along row 5
  {
    const x0 = 3.5, y0 = 6.5; path.at(19.6, 0, pt);
    const a = Math.atan2(pt.y - y0, pt.x - x0);
    g.save(); g.translate(x0, y0); g.rotate(a);
    const gr = g.createLinearGradient(0.5, 0, 3.0, 0); gr.addColorStop(0, rgba(ROLE_COLOR.marksman, 0)); gr.addColorStop(0.8, rgba(ROLE_COLOR.marksman, 0.6)); gr.addColorStop(1, '#ffffff');
    g.fillStyle = gr; g.fillRect(0.5, -0.02, 2.5, 0.04);
    radial(g, 3.0, 0, 0.18, ROLE_COLOR.marksman, 0.7);
    g.restore();
  }
  // trebuchet boulder in flight with a blue trail and its ground shadow, plus an impact
  {
    g.globalCompositeOperation = 'source-over';
    path.at(12.2, 0, pt);
    const bx = 6.2, by = 2.6;
    circ(g, bx + 0.25, by + 0.5, 0.09); g.fillStyle = 'rgba(0,0,0,0.45)'; g.fill();
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = rgba(ROLE_COLOR.bombard, 0.35); g.lineWidth = 0.05;
    g.beginPath(); g.moveTo(4.6, 3.2); g.quadraticCurveTo(5.4, 2.2, bx, by); g.stroke();
    radial(g, bx, by, 0.35, ROLE_COLOR.bombard, 0.5);
    g.globalCompositeOperation = 'source-over';
    const rb = mulberry32(12);
    blob(g, rb, bx, by, 0.1, 0.09, 7, 0.25); litFill(g, bx - 0.1, by - 0.1, bx + 0.1, by + 0.1, '#b0b8cc', '#2a2e3a');
    g.globalCompositeOperation = 'lighter';
    // impact at the bend on the second run
    path.at(27.1, 0, pt);
    circ(g, pt.x, pt.y, 0.6); g.strokeStyle = rgba(ROLE_COLOR.bombard, 0.7); g.lineWidth = 0.04; g.stroke();
    circ(g, pt.x, pt.y, 0.42); g.strokeStyle = rgba('#cfe0ff', 0.4); g.lineWidth = 0.02; g.stroke();
    radial(g, pt.x, pt.y, 0.8, ROLE_COLOR.bombard, 0.45);
    // flung stone chips
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; circ(g, pt.x + Math.cos(a) * 0.5, pt.y + Math.sin(a) * 0.5, 0.025); g.fillStyle = '#cfe0ff'; g.fill(); }
  }
  // caltrops scattered on the lane by the snares
  g.globalCompositeOperation = 'source-over';
  {
    const cr = mulberry32(55);
    for (const [d0, d1] of [[10.0, 12.0], [32.0, 34.4]]) {
      for (let i = 0; i < 22; i++) { path.at(d0 + cr() * (d1 - d0), (cr() - 0.5) * 0.8, pt); caltrop(g, pt.x, pt.y, 0.035, cr() * TAU, ROLE_COLOR.snare); }
    }
    g.globalCompositeOperation = 'lighter';
    for (const [d0] of [[11.0], [33.2]]) { path.at(d0, 0, pt); radial(g, pt.x, pt.y, 0.9, ROLE_COLOR.snare, 0.18); }
  }
  // plague pool on the lane next to the cauldron
  {
    path.at(30.1, 0, pt);
    g.globalCompositeOperation = 'source-over';
    const pr = mulberry32(66);
    blob(g, pr, pt.x, pt.y, 0.48, 0.36, 10, 0.3); g.fillStyle = rgba('#1c3a06', 0.75); g.fill();
    g.globalCompositeOperation = 'lighter';
    blob(g, mulberry32(66), pt.x, pt.y, 0.48, 0.36, 10, 0.3); g.fillStyle = rgba(ROLE_COLOR.plague, 0.18); g.fill();
    radial(g, pt.x, pt.y, 0.7, ROLE_COLOR.plague, 0.35);
    for (let i = 0; i < 8; i++) { circ(g, pt.x + (pr() - 0.5) * 0.6, pt.y + (pr() - 0.5) * 0.4, 0.02 + pr() * 0.03); g.strokeStyle = rgba('#e0ffb0', 0.6); g.lineWidth = 0.01; g.stroke(); }
    // lobbed flask
    radial(g, 6.9, 9.3, 0.15, ROLE_COLOR.plague, 0.8);
  }
  // bell rally rings and links
  {
    const bx = 5.5, by = 6.5;
    for (const rr2 of [0.62, 0.95, 1.3]) { circ(g, bx, by, rr2); g.strokeStyle = rgba(ROLE_COLOR.rally, 0.32 - rr2 * 0.15); g.lineWidth = 0.025; g.stroke(); }
    g.setLineDash([0.08, 0.08]);
    for (const [tx, ty] of [[3.5, 6.5], [6.5, 7.5], [4.5, 3.5]] as [number, number][]) { g.beginPath(); g.moveTo(bx, by); g.lineTo(tx, ty); g.strokeStyle = rgba(ROLE_COLOR.rally, 0.22); g.lineWidth = 0.02; g.stroke(); }
    g.setLineDash([]);
  }
  // mint coin pop
  g.globalCompositeOperation = 'lighter';
  for (const [cx, cy, a] of [[9.3, 6.9, 0.9], [9.75, 6.75, 0.6], [9.55, 6.6, 0.4]] as [number, number, number][]) {
    radial(g, cx, cy, 0.12, ROLE_COLOR.treasury, a);
    circ(g, cx, cy, 0.03); g.fillStyle = rgba('#fff3c0', a); g.fill();
  }
  g.restore();

  // ---------- swarm ----------
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const e of ens) emberHalo(g, e);
  g.restore();
  for (const e of ens) emberBody(g, e);
  // boss in the middle third
  paintBoss(g, bp.x, bp.y, Math.atan2(bp.hy, bp.hx), 0.64);

  // ---------- vignette + grain ----------
  g.setTransform(1, 0, 0, 1, 0, 0);
  const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.55);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,8,0.55)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  grain(g, W, H, 0x77);
}

function grain(g: G, W: number, H: number, seed: number) {
  const rnd = mulberry32(seed);
  const N = 128;
  const nc = document.createElement('canvas'); nc.width = N; nc.height = N;
  const nq = nc.getContext('2d')!;
  const img = nq.createImageData(N, N);
  for (let i = 0; i < N * N; i++) {
    const v = rnd() < 0.5 ? 0 : 255;
    img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = Math.floor(rnd() * 14);
  }
  nq.putImageData(img, 0, 0);
  const pat = g.createPattern(nc, 'repeat');
  if (pat) { g.fillStyle = pat; g.fillRect(0, 0, W, H); }
}

// ================================================================= PORTRAITS

// 320x320 portrait: the tower at ~4x in-game size on a patch of medieval ground with its role ring.
export function paintTowerPortrait(canvas: HTMLCanvasElement, role: Role) {
  const W = canvas.width, H = canvas.height;
  const S = W / 2.05; // ~156 px per tile: 4x the 39 px in-game tile
  const g = canvas.getContext('2d')!;
  const ox = W / 2 - S * 0.5, oy = H / 2 - S * 0.5; // tile (0,0) centred
  g.setTransform(S, 0, 0, S, ox, oy);
  const x0 = -ox / S, y0 = -oy / S, x1 = x0 + W / S, y1 = y0 + H / S;
  const scene: Scene = { g, L: g, path: null, blocked: () => false, x0, y0, x1, y1 };
  paintEarth(scene, 500 + role.length);
  paintYards(scene, 600 + role.length, (x, y) => { const d = Math.hypot(x - 0.5, y - 0.5); return d < 0.75 ? 0.8 : 0.1; });
  towerPad(g, 0.5, 0.5, 5);
  // a sliver of lane cobbles at a corner for context
  const { c: Lc, L } = newLightMap(W, H, S, ox, oy, '#3a4354');
  {
    const gr = L.createLinearGradient(x0, y0, x1, y1);
    gr.addColorStop(0, 'rgba(85,100,130,0.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    L.fillStyle = gr; L.fillRect(x0, y0, x1 - x0, y1 - y0);
  }
  addLight(L, { x: 0.5, y: 0.5, r: 1.3, col: ROLE_COLOR[role], a: 0.38 });
  addLight(L, { x: x1 - 0.1, y: y0 + 0.15, r: 0.7, col: LANTERN, a: 0.35 });
  applyLight(g, Lc);
  g.setTransform(S, 0, 0, S, ox, oy);
  const aim = role === 'bombard' ? -Math.PI * 0.25 : -Math.PI * 0.2;
  paintTower(role, g, 0.5, 0.5, { aim, t: 0.6 });
  g.setTransform(1, 0, 0, 1, 0, 0);
  const vg = g.createRadialGradient(W / 2, H / 2, W * 0.3, W / 2, H / 2, W * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,8,0.7)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  grain(g, W, H, 9);
}

export function paintBossPortrait(canvas: HTMLCanvasElement) {
  const W = canvas.width, H = canvas.height;
  const S = W / 2.4;
  const g = canvas.getContext('2d')!;
  const ox = W / 2, oy = H / 2;
  g.setTransform(S, 0, 0, S, ox, oy);
  const x0 = -ox / S, y0 = -oy / S, x1 = -x0, y1 = -y0;
  const scene: Scene = { g, L: g, path: null, blocked: () => false, x0, y0, x1, y1 };
  paintEarth(scene, 900);
  // a straight stretch of cobbled road under it
  const fake: Path = buildStraight(x0 - 0.5, 0, x1 + 0.5, 0);
  scene.path = fake;
  paintLane(scene, 901);
  const { c: Lc, L } = newLightMap(W, H, S, ox, oy, '#3a4354');
  addLight(L, { x: 0, y: 0, r: 1.8, col: '#ff4a1a', a: 0.6 });
  for (let i = 0; i < 6; i++) addLight(L, { x: -1.0 + i * 0.15, y: (i % 2 ? 0.2 : -0.2), r: 0.6, col: '#ff5a2a', a: 0.25 });
  applyLight(g, Lc);
  g.setTransform(S, 0, 0, S, ox, oy);
  // a few embers trailing behind it
  const rnd = mulberry32(3);
  const ens: Enemy[] = [];
  for (let i = 0; i < 6; i++) { const t: EType = i % 3 ? 'mite' : 'swarmling'; ens.push({ x: -0.95 - i * 0.12 - rnd() * 0.05, y: (i % 2 ? 0.22 : -0.2) + (rnd() - 0.5) * 0.1, hx: 1, hy: 0, type: t, r: E_R[t] }); }
  g.save(); g.globalCompositeOperation = 'lighter'; for (const e of ens) emberHalo(g, e); g.restore();
  for (const e of ens) emberBody(g, e);
  paintBoss(g, 0.05, 0, 0, 0.64);
  g.setTransform(1, 0, 0, 1, 0, 0);
  const vg = g.createRadialGradient(W / 2, H / 2, W * 0.3, W / 2, H / 2, W * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,8,0.7)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  grain(g, W, H, 10);
}

// minimal Path for a straight road (portrait backgrounds)
function buildStraight(x0: number, y0: number, x1: number, y1: number): Path {
  const STEP = 0.05;
  const len = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.ceil(len / STEP) + 1;
  const px = new Float32Array(n), py = new Float32Array(n), tx = new Float32Array(n), ty = new Float32Array(n);
  const dx = (x1 - x0) / len, dy = (y1 - y0) / len;
  for (let i = 0; i < n; i++) { px[i] = x0 + dx * i * STEP; py[i] = y0 + dy * i * STEP; tx[i] = dx; ty[i] = dy; }
  return {
    len: (n - 1) * STEP, n, px, py, tx, ty, blocked: new Uint8Array(0), pts: [[x0, y0], [x1, y1]],
    at(d, off, out) {
      const f = clamp(d / STEP, 0, n - 1.001);
      const i = f | 0, t = f - i;
      out.x = px[i] + (px[i + 1] - px[i]) * t - dy * off;
      out.y = py[i] + (py[i + 1] - py[i]) * t + dx * off;
      out.hx = dx; out.hy = dy;
      return out;
    },
  } as Path;
}
