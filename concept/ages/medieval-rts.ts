// Medieval Age, style test: "classic 1990s strategy game" look, remastered (smooth, high resolution).
// Ground stays the game's flat 10 x 14 tile plane seen from above; everything standing on it is drawn
// in a three-quarter view from the south: you see its top and its south (front) face, verticals run
// straight up the screen and height is drawn at K = 0.72 of real height. Sun from the north-west:
// tops and west sides lit, south/east faces in shade, soft cast shadows fall to the south-east.
// Draw order is painter's order by ground y (further south drawn later).
// Exports: paintBoard(canvas, mode), paintTower(role, g, x, y, opts), paintBoss(g, x, y, opts),
// paintTowerPortrait, paintBossPortrait, paintCompare.
import { buildPath } from '../../src/path';
import { COLS, ROWS } from '../../src/config';
import { mulberry32, mix, rgba, rgb, TAU } from '../../src/sprites';
import type { Path } from '../../src/types';

type G = CanvasRenderingContext2D;
export type Role = 'shooter' | 'bombard' | 'snare' | 'treasury' | 'marksman' | 'rally' | 'plague' | 'storm';
export type Mode = 'day' | 'dusk';

export const ROLE_COLOR: Record<Role, string> = {
  shooter: '#29E0FF', bombard: '#5B8CFF', snare: '#A8E6FF', storm: '#B38CFF',
  marksman: '#3DFFC8', plague: '#9BFF3D', rally: '#E8F0FF', treasury: '#FFD23F',
};
// Painted-trim versions of the role colours: the same hues, a little deeper so they read on daylight stone.
const TRIM: Record<Role, string> = {
  shooter: '#19b4d8', bombard: '#3f6fe0', snare: '#86c8e8', storm: '#9070e0',
  marksman: '#20c898', plague: '#78d020', rally: '#f2f5ff', treasury: '#f0b820',
};
export const PLACEMENTS: [Role, number, number][] = [
  ['shooter', 2, 3], ['shooter', 6, 7], ['bombard', 4, 3], ['bombard', 3, 9],
  ['snare', 6, 3], ['snare', 5, 10], ['treasury', 9, 7], ['marksman', 3, 6],
  ['rally', 5, 6], ['plague', 6, 9], ['marksman', 2, 10],
];

export const K = 0.72;              // screen height per unit of real height
const SUN_X = 0.5, SUN_Y = 0.36;    // cast-shadow offset per unit of height (to the south-east)
const RED = '#c4262a', RED_D = '#821417', RED_L = '#ee5040';
const OUTLINE = 'rgba(28,22,18,0.85)';

// ---------------------------------------------------------------- helpers
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
function shade(hex: string, k: number): string {
  const [r, gg, b] = rgb(hex);
  const f = (v: number) => clamp(Math.round(v * k), 0, 255).toString(16).padStart(2, '0');
  return '#' + f(r) + f(gg) + f(b);
}
function rr(g: G, x: number, y: number, w: number, h: number, r: number) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function circ(g: G, x: number, y: number, r: number) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
function ell(g: G, x: number, y: number, rx: number, ry: number) { g.beginPath(); g.ellipse(x, y, Math.max(rx, 1e-4), Math.max(ry, 1e-4), 0, 0, TAU); }
function poly(g: G, p: number[]) { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); }
function blob(g: G, rnd: () => number, cx: number, cy: number, rx: number, ry: number, n = 8, j = 0.25) {
  const p: [number, number][] = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, k = 1 - j / 2 + rnd() * j; p.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); }
  const m = (i: number) => [(p[i % n][0] + p[(i + 1) % n][0]) / 2, (p[i % n][1] + p[(i + 1) % n][1]) / 2];
  g.beginPath(); const s = m(n - 1); g.moveTo(s[0], s[1]);
  for (let i = 0; i < n; i++) { const e = m(i); g.quadraticCurveTo(p[i][0], p[i][1], e[0], e[1]); }
  g.closePath();
}
function makeNoise(seed: number) {
  const rnd = mulberry32(seed);
  const N = 64; const t = new Float32Array(N * N);
  for (let i = 0; i < t.length; i++) t[i] = rnd();
  const at = (x: number, y: number) => t[((y & (N - 1)) * N) + (x & (N - 1))];
  const sm = (v: number) => v * v * (3 - 2 * v);
  const n1 = (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = sm(x - xi), fy = sm(y - yi);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  return (x: number, y: number) => n1(x, y) * 0.6 + n1(x * 2.1 + 17, y * 2.1 + 5) * 0.3 + n1(x * 4.3 + 3, y * 4.3 + 11) * 0.1;
}
function fillOutline(g: G, fill: string | CanvasGradient, w = 0.012) {
  g.fillStyle = fill; g.fill();
  g.strokeStyle = OUTLINE; g.lineWidth = w; g.stroke();
}
function hgrad(g: G, x0: number, x1: number, light: string, dark: string) {
  const gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, light); gr.addColorStop(1, dark); return gr;
}
function vgrad(g: G, y0: number, y1: number, a: string, b: string) {
  const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, a); gr.addColorStop(1, b); return gr;
}
function radial(g: G, x: number, y: number, r: number, col: string, a: number) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, rgba(col, a)); gr.addColorStop(0.35, rgba(col, a * 0.5)); gr.addColorStop(0.7, rgba(col, a * 0.15)); gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
}
// projected point: ground (x, y) at height z
const P = (x: number, y: number, z: number) => [x, y - z * K];

// ---------------------------------------------------------------- 3/4 primitives
// Box with ground footprint [x0,x1] x [y0,y1], from height z0 to z0+h. Shows top and front (south) faces.
function box(g: G, x0: number, y0: number, x1: number, y1: number, h: number, top: string, front: string, z0 = 0, ow = 0.012) {
  const zt = z0 + h;
  // front face
  g.beginPath(); g.rect(x0, y1 - zt * K, x1 - x0, h * K);
  fillOutline(g, hgrad(g, x0, x1, front, shade(front, 0.78)), ow);
  // top face
  g.beginPath(); g.rect(x0, y0 - zt * K, x1 - x0, y1 - y0);
  fillOutline(g, hgrad(g, x0, x1, shade(top, 1.06), shade(top, 0.9)), ow);
  // sunlit top-front edge
  g.beginPath(); g.moveTo(x0 + 0.01, y1 - zt * K); g.lineTo(x1 - 0.01, y1 - zt * K);
  g.strokeStyle = 'rgba(255,250,230,0.35)'; g.lineWidth = 0.01; g.stroke();
}
// Vertical cylinder of radius r standing at (cx, cy); ellipse ratio E for its ends.
const E = 0.55;
function cyl(g: G, cx: number, cy: number, r: number, h: number, side: string, top: string | null, z0 = 0) {
  const yb = cy - z0 * K, yt = cy - (z0 + h) * K;
  g.beginPath();
  g.ellipse(cx, yb, r, r * E, 0, 0, Math.PI);
  g.lineTo(cx - r, yt);
  g.ellipse(cx, yt, r, r * E, 0, Math.PI, 0, true);
  g.closePath();
  const gr = g.createLinearGradient(cx - r, 0, cx + r, 0);
  gr.addColorStop(0, shade(side, 1.12)); gr.addColorStop(0.35, side); gr.addColorStop(1, shade(side, 0.6));
  fillOutline(g, gr);
  if (top) { ell(g, cx, yt, r, r * E); fillOutline(g, hgrad(g, cx - r, cx + r, shade(top, 1.08), shade(top, 0.88))); }
}
// stone courses on a cylinder's side
function cylCourses(g: G, cx: number, cy: number, r: number, h: number, z0 = 0, step = 0.09, seed = 1) {
  const rnd = mulberry32(seed);
  g.save();
  g.beginPath(); g.ellipse(cx, cy - z0 * K, r, r * E, 0, 0, Math.PI); g.lineTo(cx - r, cy - (z0 + h) * K); g.lineTo(cx + r, cy - (z0 + h) * K); g.closePath(); g.clip();
  g.strokeStyle = 'rgba(40,34,30,0.35)'; g.lineWidth = 0.008;
  let row = 0;
  for (let z = z0 + step; z < z0 + h; z += step, row++) {
    g.beginPath(); g.ellipse(cx, cy - z * K, r, r * E, 0, 0, Math.PI); g.stroke();
    for (let a = (row % 2) * 0.25; a < Math.PI; a += 0.5) {
      const x = cx + Math.cos(a) * r, y = cy - z * K + Math.sin(a) * r * E;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + step * K); g.stroke();
      if (rnd() < 0.3) { g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(x, y, 0.06, step * K * 0.8); }
    }
  }
  g.restore();
}
// crenellations along a horizontal front edge at height z (top of a wall), between x0 and x1
function crenels(g: G, x0: number, x1: number, yFront: number, yBack: number, z: number, top: string, front: string, mw = 0.11, gap = 0.08, mh = 0.1) {
  for (let x = x0; x < x1 - 0.02; x += mw + gap) {
    const w = Math.min(mw, x1 - x);
    box(g, x, yFront - 0.06, x + w, yFront, mh, top, front, z, 0.008);
    if (yBack < yFront - 0.1) box(g, x, yBack, x + w, yBack + 0.06, mh, top, front, z, 0.008);
  }
}
function crenelRing(g: G, cx: number, cy: number, r: number, z: number, top: string, front: string, n = 10) {
  // merlons on a round tower top, back ones first
  const items: [number, number][] = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; items.push([a, Math.sin(a)]); }
  items.sort((p, q) => p[1] - q[1]);
  for (const [a] of items) {
    const x = cx + Math.cos(a) * r * 0.9, y = cy + Math.sin(a) * r * 0.9 * E;
    box(g, x - 0.04, y - 0.03, x + 0.04, y + 0.03, 0.09, top, front, z, 0.007);
  }
}
// pennant on a pole standing at ground (x,y) on height z0, pole length L
function flag(g: G, x: number, y: number, z0: number, L: number, col: string, len = 0.24, wid = 0.1, dir = 1, wave = 0) {
  const [px, py] = P(x, y, z0 + L);
  g.beginPath(); g.moveTo(x, y - z0 * K); g.lineTo(px, py);
  g.strokeStyle = '#3a2c20'; g.lineWidth = 0.016; g.stroke();
  g.beginPath();
  g.moveTo(px, py);
  g.bezierCurveTo(px + dir * len * 0.35, py - 0.02 + wave, px + dir * len * 0.65, py + 0.03 - wave, px + dir * len, py + wid * 0.3);
  g.bezierCurveTo(px + dir * len * 0.6, py + wid * 0.7 + wave, px + dir * len * 0.3, py + wid * 0.9, px, py + wid);
  g.closePath();
  fillOutline(g, hgrad(g, px, px + dir * len, shade(col, 1.1), shade(col, 0.75)), 0.008);
  circ(g, px, py - 0.008, 0.014); g.fillStyle = '#d8c070'; g.fill();
}

// soft shadow layer helpers: every object paints its shadow footprint opaque into a shared layer,
// which is then laid down once at a fixed alpha (no double-darkening where shadows overlap).
function boxShadow(g: G, x0: number, y0: number, x1: number, y1: number, h: number) {
  const dx = h * SUN_X, dy = h * SUN_Y;
  poly(g, [x0, y0, x1, y0, x1 + dx, y0 + dy, x1 + dx, y1 + dy, x0 + dx, y1 + dy, x0, y1]);
  g.fill();
}
function cylShadow(g: G, cx: number, cy: number, r: number, h: number) {
  g.save(); g.lineCap = 'round'; g.lineWidth = r * 2; g.strokeStyle = g.fillStyle as string;
  g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + h * SUN_X, cy + h * SUN_Y); g.stroke(); g.restore();
}
function poleShadow(g: G, x: number, y: number, h: number, w = 0.03) {
  g.save(); g.lineCap = 'round'; g.lineWidth = w; g.strokeStyle = g.fillStyle as string;
  g.beginPath(); g.moveTo(x, y); g.lineTo(x + h * SUN_X, y + h * SUN_Y); g.stroke(); g.restore();
}

// ================================================================= scene objects
interface Obj { y: number; shadow?: (g: G) => void; draw: (g: G) => void }
interface Emit { kind: 'win' | 'lamp' | 'fire' | 'pool'; x: number; y: number; w?: number; h?: number; r?: number; col?: string }
let EMIT: Emit[] = [];

// ---------------------------------------------------------------- terrain
interface Scene { g: G; path: Path | null; x0: number; y0: number; x1: number; y1: number }

function paintGrass(s: Scene, seed: number) {
  const { g } = s;
  const rnd = mulberry32(seed);
  const n = makeNoise(seed), n2 = makeNoise(seed + 9);
  const st = 0.25;
  for (let y = s.y0 - st; y < s.y1; y += st) for (let x = s.x0 - st; x < s.x1; x += st) {
    const v = n(x * 0.45, y * 0.45), w = n2(x * 1.3, y * 1.3);
    const base = v < 0.42 ? '#6f8a44' : v < 0.56 ? '#7b9449' : '#879c50';
    g.fillStyle = shade(mix(base, '#5e7a3a', w * 0.6), 0.95 + (w - 0.5) * 0.25);
    g.fillRect(x, y, st + 0.01, st + 0.01);
  }
  // smooth it: soft blotches
  for (let i = 0; i < (s.x1 - s.x0) * (s.y1 - s.y0) * 6; i++) {
    const x = s.x0 + rnd() * (s.x1 - s.x0), y = s.y0 + rnd() * (s.y1 - s.y0);
    radial(g, x, y, 0.25 + rnd() * 0.35, rnd() < 0.5 ? '#5a7434' : '#9aac5c', 0.35);
  }
  // blades / tufts
  const area = (s.x1 - s.x0) * (s.y1 - s.y0);
  g.lineCap = 'round';
  for (let i = 0; i < area * 260; i++) {
    const x = s.x0 + rnd() * (s.x1 - s.x0), y = s.y0 + rnd() * (s.y1 - s.y0);
    const l = 0.025 + rnd() * 0.03;
    g.strokeStyle = rnd() < 0.55 ? `rgba(60,82,34,${0.4 + rnd() * 0.3})` : `rgba(170,190,110,${0.3 + rnd() * 0.3})`;
    g.lineWidth = 0.008;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 0.02, y - l); g.stroke();
  }
  // flowers
  for (let i = 0; i < area * 6; i++) {
    const x = s.x0 + rnd() * (s.x1 - s.x0), y = s.y0 + rnd() * (s.y1 - s.y0);
    circ(g, x, y, 0.012); g.fillStyle = rnd() < 0.5 ? '#f0ead0' : '#e8d060'; g.fill();
  }
}
// packed earth / dirt patches: organic shapes
function dirtPatch(g: G, rnd: () => number, cx: number, cy: number, rx: number, ry: number, col = '#9a8462') {
  blob(g, rnd, cx, cy, rx * 1.08, ry * 1.08, 10, 0.3); g.fillStyle = rgba('#5a4a30', 0.35); g.fill();
  blob(g, rnd, cx, cy, rx, ry, 10, 0.3);
  const gr = g.createRadialGradient(cx - rx * 0.3, cy - ry * 0.3, 0, cx, cy, Math.max(rx, ry));
  gr.addColorStop(0, shade(col, 1.1)); gr.addColorStop(1, shade(col, 0.88));
  g.fillStyle = gr; g.fill();
  const n = Math.floor(rx * ry * 600);
  for (let i = 0; i < n; i++) {
    const x = cx + (rnd() - 0.5) * rx * 1.8, y = cy + (rnd() - 0.5) * ry * 1.8;
    if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 > 0.8) continue;
    circ(g, x, y, 0.006 + rnd() * 0.012); g.fillStyle = rnd() < 0.5 ? 'rgba(80,64,44,0.5)' : 'rgba(220,205,170,0.5)'; g.fill();
  }
}
// cobbled yard patch (setts in rows, buildable)
function yardPatch(g: G, rnd: () => number, cx: number, cy: number, rx: number, ry: number) {
  g.save();
  blob(g, rnd, cx, cy, rx, ry, 10, 0.22);
  g.fillStyle = '#7c7266'; g.fill();
  g.clip();
  const rowH = 0.085;
  for (let y = cy - ry; y < cy + ry; y += rowH) {
    let x = cx - rx - rnd() * 0.1;
    while (x < cx + rx) {
      const w = 0.06 + rnd() * 0.06;
      g.fillStyle = shade(rnd() < 0.3 ? '#b8ab96' : '#aaa59c', 0.9 + rnd() * 0.22);
      rr(g, x + 0.005, y + 0.005, w - 0.01, rowH - 0.012, 0.015); g.fill();
      g.fillStyle = 'rgba(255,255,245,0.25)'; g.fillRect(x + 0.008, y + 0.007, w - 0.02, 0.012);
      x += w;
    }
  }
  g.restore();
}

function paintRoad(s: Scene, seed: number) {
  const { g } = s; const path = s.path!;
  const rnd = mulberry32(seed);
  const lane = (w: number, col: string) => {
    g.beginPath(); g.moveTo(path.px[0], path.py[0]);
    for (let i = 2; i < path.n; i += 2) g.lineTo(path.px[i], path.py[i]);
    g.lineTo(path.px[path.n - 1], path.py[path.n - 1]);
    g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke();
  };
  lane(1.12, 'rgba(70,58,40,0.45)');  // worn verge
  lane(1.0, '#6e665c');               // mortar bed
  const pt = { x: 0, y: 0, hx: 1, hy: 0 };
  const W = 0.42;
  for (let k = 0, d = 0; d < path.len; k++, d += 0.16) {
    const off0 = (k % 2) * 0.07;
    for (let o = -W + 0.04 + off0; o < W - 0.02; o += 0.15) {
      path.at(d + (rnd() - 0.5) * 0.03, o + (rnd() - 0.5) * 0.02, pt);
      const a = Math.atan2(pt.hy, pt.hx);
      const L = 0.14 + rnd() * 0.035, Wd = 0.125 + rnd() * 0.03;
      const wear = 1 - Math.abs(o) / W;
      const col = shade(rnd() < 0.3 ? '#b4a690' : rnd() < 0.6 ? '#a8a49c' : '#bcb6aa', 0.88 + rnd() * 0.2 + wear * 0.06);
      g.save(); g.translate(pt.x, pt.y); g.rotate(a);
      blob(g, rnd, 0.006, 0.01, L / 2 + 0.006, Wd / 2 + 0.006, 7, 0.2); g.fillStyle = 'rgba(50,42,34,0.55)'; g.fill();
      blob(g, rnd, 0, 0, L / 2, Wd / 2, 7, 0.22);
      g.rotate(-a);
      const gr = g.createRadialGradient(-0.02, -0.025, 0, 0, 0, Math.max(L, Wd) * 0.6);
      gr.addColorStop(0, shade(col, 1.15)); gr.addColorStop(0.6, col); gr.addColorStop(1, shade(col, 0.72));
      g.fillStyle = gr; g.fill();
      g.restore();
    }
  }
  // kerbs
  for (const side of [-1, 1]) for (let d = 0; d < path.len; d += 0.25) {
    path.at(d, side * 0.47, pt);
    const a = Math.atan2(pt.hy, pt.hx);
    g.save(); g.translate(pt.x, pt.y); g.rotate(a);
    rr(g, -0.12, -0.045, 0.235, 0.09, 0.02); g.fillStyle = 'rgba(40,34,28,0.6)'; g.fill();
    rr(g, -0.115, -0.04, 0.225, 0.075, 0.018); g.fillStyle = shade('#c8c0b0', 0.9 + rnd() * 0.15); g.fill();
    g.restore();
  }
  // puddles mirroring the sky, and a few ruts of mud
  for (const d0 of [2.4, 6.1, 9.8, 15.3, 22.4, 26.2, 31.0, 35.2]) {
    path.at(d0 + rnd(), (rnd() - 0.5) * 0.4, pt);
    const a = Math.atan2(pt.hy, pt.hx);
    g.save(); g.translate(pt.x, pt.y); g.rotate(a);
    blob(g, rnd, 0, 0, 0.16 + rnd() * 0.1, 0.07 + rnd() * 0.04, 9, 0.35);
    g.rotate(-a);
    const gr = g.createLinearGradient(-0.2, -0.1, 0.2, 0.1); gr.addColorStop(0, '#c8dcea'); gr.addColorStop(1, '#7c98b0');
    g.fillStyle = gr; g.fill(); g.strokeStyle = 'rgba(60,50,40,0.5)'; g.lineWidth = 0.01; g.stroke();
    g.restore();
  }
}

// ---------------------------------------------------------------- props (each returns an Obj)
function tree(x: number, y: number, s: number, seed: number): Obj {
  const rnd = mulberry32(seed);
  const crowns: [number, number, number, number][] = [];
  for (let i = 0; i < 6; i++) crowns.push([(rnd() - 0.5) * 0.32 * s, 0.5 * s + rnd() * 0.35 * s, (0.17 + rnd() * 0.08) * s, rnd()]);
  crowns.sort((a, b) => b[1] - a[1]);
  const H = 0.9 * s;
  return {
    y,
    shadow: (g) => { ell(g, x + H * SUN_X * 0.9, y + H * SUN_Y * 0.9, 0.3 * s, 0.2 * s); g.fill(); },
    draw: (g) => {
      ell(g, x, y, 0.07 * s, 0.035 * s); g.fillStyle = 'rgba(30,30,10,0.5)'; g.fill();
      g.beginPath(); g.moveTo(x - 0.035 * s, y); g.lineTo(x - 0.022 * s, y - 0.45 * s * K); g.lineTo(x + 0.022 * s, y - 0.45 * s * K); g.lineTo(x + 0.035 * s, y); g.closePath();
      fillOutline(g, hgrad(g, x - 0.04 * s, x + 0.04 * s, '#7a5a3c', '#3e2c1e'));
      for (const [cx, cz, r, t] of crowns) {
        const px = x + cx, py = y - cz * K - 0.15 * s;
        circ(g, px, py, r);
        const gr = g.createRadialGradient(px - r * 0.4, py - r * 0.45, r * 0.1, px, py, r * 1.05);
        gr.addColorStop(0, t < 0.5 ? '#8fb050' : '#9cba58'); gr.addColorStop(0.55, '#5c7f30'); gr.addColorStop(1, '#2f4a1c');
        fillOutline(g, gr, 0.01);
        // leaf dabs
        for (let k = 0; k < 7; k++) { const a = rnd() * TAU, d = rnd() * r * 0.8; circ(g, px + Math.cos(a) * d, py + Math.sin(a) * d, r * 0.18); g.fillStyle = rnd() < 0.5 ? 'rgba(180,210,110,0.35)' : 'rgba(30,50,20,0.3)'; g.fill(); }
      }
    },
  };
}
function rock(x: number, y: number, s: number, seed: number): Obj {
  const rnd = mulberry32(seed);
  return {
    y, shadow: (g) => { ell(g, x + 0.05 * s, y + 0.03 * s, 0.13 * s, 0.07 * s); g.fill(); },
    draw: (g) => {
      blob(g, rnd, x, y - 0.06 * s, 0.13 * s, 0.09 * s, 7, 0.35);
      const gr = g.createLinearGradient(x - 0.1 * s, y - 0.15 * s, x + 0.1 * s, y);
      gr.addColorStop(0, '#c8c2b4'); gr.addColorStop(0.5, '#948c80'); gr.addColorStop(1, '#5a544c');
      fillOutline(g, gr, 0.01);
    },
  };
}
function barrel(x: number, y: number, s = 1): Obj {
  return {
    y, shadow: (g) => cylShadow(g, x, y, 0.07 * s, 0.18 * s),
    draw: (g) => {
      cyl(g, x, y, 0.07 * s, 0.18 * s, '#8a6440', '#7a5a3a');
      for (const z of [0.04, 0.14]) { g.beginPath(); g.ellipse(x, y - z * s * K, 0.07 * s, 0.07 * s * E, 0, 0, Math.PI); g.strokeStyle = '#3a3a40'; g.lineWidth = 0.012; g.stroke(); }
    },
  };
}
function crate(x: number, y: number, s = 1): Obj {
  const h = 0.13 * s, w = 0.08 * s;
  return {
    y: y + w, shadow: (g) => boxShadow(g, x - w, y - w, x + w, y + w, h),
    draw: (g) => {
      box(g, x - w, y - w, x + w, y + w, h, '#b08c5c', '#8a6a44');
      g.strokeStyle = 'rgba(60,40,20,0.6)'; g.lineWidth = 0.01;
      g.beginPath(); g.moveTo(x - w, y + w); g.lineTo(x + w, y + w - h * K); g.stroke();
    },
  };
}
function well(x: number, y: number): Obj {
  return {
    y: y + 0.12,
    shadow: (g) => { cylShadow(g, x, y, 0.2, 0.2); poleShadow(g, x - 0.16, y, 0.55, 0.04); poleShadow(g, x + 0.16, y, 0.55, 0.04); },
    draw: (g) => {
      // posts behind
      for (const sx of [-0.16, 0.16]) { g.beginPath(); g.rect(x + sx - 0.018, y - 0.03 - 0.55 * K, 0.036, 0.55 * K); fillOutline(g, '#5a4430', 0.008); }
      cyl(g, x, y, 0.2, 0.2, '#a09888', null);
      cylCourses(g, x, y, 0.2, 0.2, 0, 0.065, 3);
      ell(g, x, y - 0.2 * K, 0.2, 0.2 * E); fillOutline(g, '#b8b0a0');
      ell(g, x, y - 0.2 * K, 0.15, 0.15 * E); g.fillStyle = '#20303a'; g.fill();
      ell(g, x + 0.02, y - 0.2 * K + 0.01, 0.08, 0.04); g.fillStyle = 'rgba(140,180,210,0.5)'; g.fill();
      // windlass and little roof
      g.beginPath(); g.rect(x - 0.18, y - 0.42 * K, 0.36, 0.03); fillOutline(g, '#6a5038', 0.008);
      poly(g, [x - 0.25, y - 0.55 * K, x, y - 0.72 * K, x + 0.25, y - 0.55 * K, x + 0.25, y - 0.5 * K, x - 0.25, y - 0.5 * K]);
      fillOutline(g, vgrad(g, y - 0.72 * K, y - 0.5 * K, '#9a7048', '#5a3c24'), 0.01);
      g.beginPath(); g.moveTo(x, y - 0.41 * K); g.lineTo(x, y - 0.25 * K); g.strokeStyle = '#806850'; g.lineWidth = 0.006; g.stroke();
      g.beginPath(); g.rect(x - 0.025, y - 0.25 * K, 0.05, 0.04); fillOutline(g, '#7a5a3a', 0.006);
    },
  };
}
function stall(x: number, y: number, w: number, col: string, seed: number): Obj {
  const rnd = mulberry32(seed);
  const d = 0.28;
  return {
    y: y + d / 2,
    shadow: (g) => boxShadow(g, x, y - d / 2, x + w, y + d / 2, 0.4),
    draw: (g) => {
      // table with goods
      box(g, x + 0.02, y - d / 2 + 0.04, x + w - 0.02, y + d / 2, 0.16, '#9a7a52', '#6a5238');
      for (let i = 0; i < 6; i++) { const gx = x + 0.06 + rnd() * (w - 0.12), gy = y - 0.16 * K + rnd() * 0.06; circ(g, gx, gy, 0.025); fillOutline(g, ['#d8a040', '#a0b050', '#c86040', '#e8e0c0'][i % 4], 0.006); }
      // posts
      for (const px of [x + 0.03, x + w - 0.03]) { g.beginPath(); g.rect(px - 0.012, y + d / 2 - 0.42 * K, 0.024, 0.42 * K); fillOutline(g, '#5a4030', 0.006); }
      // striped awning sloping toward the viewer
      const yb = y - d / 2 - 0.5 * K, yf = y + d / 2 - 0.38 * K;
      const n = Math.max(3, Math.round(w / 0.08));
      for (let i = 0; i < n; i++) {
        const ax = x - 0.03 + (i * (w + 0.06)) / n, bx = ax + (w + 0.06) / n;
        poly(g, [ax, yb, bx, yb, bx, yf, ax, yf]);
        g.fillStyle = i % 2 ? col : '#ece4d0'; g.fill();
      }
      poly(g, [x - 0.03, yb, x + w + 0.03, yb, x + w + 0.03, yf, x - 0.03, yf]);
      g.fillStyle = vgrad(g, yb, yf, 'rgba(255,255,240,0.25)', 'rgba(0,0,0,0.15)'); g.fill();
      g.strokeStyle = OUTLINE; g.lineWidth = 0.01; g.stroke();
      // scalloped valance
      for (let i = 0; i < n; i++) { const cx = x - 0.03 + ((i + 0.5) * (w + 0.06)) / n; g.beginPath(); g.arc(cx, yf, (w + 0.06) / n / 2, 0, Math.PI); fillOutline(g, i % 2 ? shade(col, 0.8) : '#c8c0aa', 0.006); }
    },
  };
}
function hayCart(x: number, y: number, dir: number, seed: number): Obj {
  const rnd = mulberry32(seed);
  return {
    y: y + 0.12,
    shadow: (g) => boxShadow(g, x - 0.28, y - 0.12, x + 0.28, y + 0.12, 0.35),
    draw: (g) => {
      // shafts
      g.beginPath(); g.moveTo(x + dir * 0.25, y - 0.12 * K); g.lineTo(x + dir * 0.55, y - 0.04); g.strokeStyle = '#5a4030'; g.lineWidth = 0.025; g.stroke();
      box(g, x - 0.27, y - 0.12, x + 0.27, y + 0.1, 0.12, '#8a6a46', '#6a4e34', 0.08);
      // hay mound
      blob(g, rnd, x, y - 0.3 * K, 0.27, 0.16, 10, 0.2);
      fillOutline(g, vgrad(g, y - 0.45 * K, y - 0.1, '#e8d890', '#b09450'), 0.01);
      for (let i = 0; i < 80; i++) { const hx = x + (rnd() - 0.5) * 0.46, hy = y - 0.3 * K + (rnd() - 0.5) * 0.22; g.strokeStyle = rnd() < 0.5 ? 'rgba(120,90,40,0.5)' : 'rgba(255,245,200,0.6)'; g.lineWidth = 0.006; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + (rnd() - 0.5) * 0.05, hy + (rnd() - 0.5) * 0.03); g.stroke(); }
      // wheel on the front side, seen as a disc
      const wx = x - dir * 0.05, wy = y + 0.1 - 0.1 * K;
      circ(g, wx, wy, 0.1); fillOutline(g, '#5a4030', 0.012);
      circ(g, wx, wy, 0.075); g.strokeStyle = '#7a5a3c'; g.lineWidth = 0.012; g.stroke();
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI; g.beginPath(); g.moveTo(wx + Math.cos(a) * 0.075, wy + Math.sin(a) * 0.075); g.lineTo(wx - Math.cos(a) * 0.075, wy - Math.sin(a) * 0.075); g.strokeStyle = '#3a2a1c'; g.lineWidth = 0.008; g.stroke(); }
    },
  };
}
function garden(g: G, x: number, y: number, w: number, h: number, seed: number) {
  const rnd = mulberry32(seed);
  rr(g, x, y, w, h, 0.03); g.fillStyle = '#6a5034'; g.fill();
  const vert = h > w;
  for (let k = 0; (vert ? k * 0.12 : k * 0.12) < (vert ? w : h) - 0.06; k++) {
    g.fillStyle = k % 2 ? '#5a4228' : '#7a5c3c';
    if (vert) g.fillRect(x + 0.04 + k * 0.12, y + 0.04, 0.1, h - 0.08); else g.fillRect(x + 0.04, y + 0.04 + k * 0.12, w - 0.08, 0.1);
  }
  for (let i = 0; i < w * h * 70; i++) {
    const px = x + 0.06 + rnd() * (w - 0.12), py = y + 0.06 + rnd() * (h - 0.12);
    circ(g, px, py - 0.01, 0.025 + rnd() * 0.015);
    fillOutline(g, shade(rnd() < 0.7 ? '#78a040' : '#a0b860', 0.85 + rnd() * 0.3), 0.005);
  }
}
function fence(x0: number, y0: number, x1: number, y1: number): Obj {
  return {
    y: Math.max(y0, y1),
    shadow: (g) => { g.save(); g.lineWidth = 0.025; g.strokeStyle = g.fillStyle as string; g.beginPath(); g.moveTo(x0 + 0.06, y0 + 0.05); g.lineTo(x1 + 0.06, y1 + 0.05); g.stroke(); g.restore(); },
    draw: (g) => {
      const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 0.15));
      for (const z of [0.07, 0.13]) { g.beginPath(); g.moveTo(x0, y0 - z * K); g.lineTo(x1, y1 - z * K); g.strokeStyle = '#6a5038'; g.lineWidth = 0.016; g.stroke(); }
      for (let i = 0; i <= n; i++) { const t = i / n, px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t; g.beginPath(); g.rect(px - 0.01, py - 0.17 * K, 0.02, 0.17 * K); fillOutline(g, '#8a6a48', 0.005); }
    },
  };
}

// ---------------------------------------------------------------- houses
type RoofKind = 'thatch' | 'tile' | 'slate';
interface House { x: number; y: number; w: number; d: number; h: number; kind: RoofKind; ridgeNS?: boolean; chimney?: boolean; seed: number; door?: number }
function houseObj(hs: House): Obj {
  const { x, y, w, d, h } = hs;
  const ridge = hs.ridgeNS ? w * 0.55 : d * 0.75;
  return {
    y: y + d,
    shadow: (g) => boxShadow(g, x, y, x + w, y + d, h + ridge * 0.8),
    draw: (g) => paintHouse(g, hs),
  };
}
function timberFront(g: G, x0: number, x1: number, yb: number, yt: number, rnd: () => number, withDoor: number | undefined, plaster = '#e4d8bc') {
  g.beginPath(); g.rect(x0, yt, x1 - x0, yb - yt);
  fillOutline(g, hgrad(g, x0, x1, shade(plaster, 0.96), shade(plaster, 0.8)));
  const beam = '#4a3424';
  g.strokeStyle = beam; g.lineWidth = 0.022;
  g.strokeRect(x0 + 0.011, yt + 0.011, x1 - x0 - 0.022, yb - yt - 0.022);
  const mid = (yb + yt) / 2;
  g.beginPath(); g.moveTo(x0, mid); g.lineTo(x1, mid); g.stroke();
  const n = Math.max(2, Math.round((x1 - x0) / 0.2));
  g.lineWidth = 0.016;
  for (let i = 1; i < n; i++) {
    const bx = x0 + ((x1 - x0) * i) / n;
    g.beginPath(); g.moveTo(bx, yt); g.lineTo(bx, yb); g.stroke();
  }
  for (let i = 0; i < n; i++) {
    const ax = x0 + ((x1 - x0) * i) / n, bx = x0 + ((x1 - x0) * (i + 1)) / n;
    if (rnd() < 0.5) { g.beginPath(); g.moveTo(ax, mid); g.lineTo(bx, yt); g.stroke(); }
  }
  // windows in the upper band, door below
  for (let i = 0; i < n; i++) {
    const cx = x0 + ((x1 - x0) * (i + 0.5)) / n;
    if (rnd() < 0.7) {
      const wy = yt + (mid - yt) * 0.25, wh = (mid - yt) * 0.5;
      g.beginPath(); g.rect(cx - 0.035, wy, 0.07, wh); fillOutline(g, '#2a2420', 0.006);
      g.fillStyle = 'rgba(160,190,210,0.35)'; g.fillRect(cx - 0.03, wy + 0.005, 0.025, wh * 0.4);
      g.fillStyle = '#5a6e4a'; g.fillRect(cx - 0.06, wy, 0.022, wh); g.fillRect(cx + 0.038, wy, 0.022, wh); // shutters
      EMIT.push({ kind: 'win', x: cx - 0.035, y: wy, w: 0.07, h: wh });
    }
  }
  if (withDoor !== undefined) {
    const dx = x0 + (x1 - x0) * withDoor;
    g.beginPath(); g.moveTo(dx - 0.06, yb); g.lineTo(dx - 0.06, mid + 0.04); g.arc(dx, mid + 0.04, 0.06, Math.PI, 0); g.lineTo(dx + 0.06, yb); g.closePath();
    fillOutline(g, vgrad(g, mid, yb, '#6a4a2c', '#4a321e'), 0.008);
    circ(g, dx + 0.03, (mid + yb) / 2 + 0.03, 0.008); g.fillStyle = '#c8b070'; g.fill();
    EMIT.push({ kind: 'lamp', x: dx + 0.09, y: mid + 0.02 });
  }
}
function roofTexture(g: G, kind: RoofKind, x0: number, y0: number, x1: number, y1: number, along: 'h' | 'v', rnd: () => number) {
  if (kind === 'thatch') {
    for (let i = 0; i < (x1 - x0) * (y1 - y0) * 1400; i++) {
      const px = x0 + rnd() * (x1 - x0), py = y0 + rnd() * (y1 - y0);
      g.strokeStyle = rnd() < 0.5 ? 'rgba(110,84,40,0.45)' : 'rgba(255,240,190,0.35)'; g.lineWidth = 0.006;
      g.beginPath(); g.moveTo(px, py);
      if (along === 'h') g.lineTo(px + (rnd() - 0.5) * 0.01, py + 0.04); else g.lineTo(px + 0.04 * (rnd() < 0.5 ? 1 : -1), py + (rnd() - 0.5) * 0.01);
      g.stroke();
    }
  } else {
    const rowH = kind === 'tile' ? 0.055 : 0.045, tw = kind === 'tile' ? 0.06 : 0.075;
    if (along === 'h') {
      for (let y = y0, k = 0; y < y1; y += rowH, k++) {
        g.fillStyle = 'rgba(40,24,20,0.35)'; g.fillRect(x0, y + rowH - 0.008, x1 - x0, 0.008);
        for (let x = x0 + (k % 2) * tw / 2; x < x1; x += tw) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,240,220' : '30,20,20'},${rnd() * 0.12})`; g.fillRect(x, y, tw - 0.006, rowH - 0.008); g.fillStyle = 'rgba(40,24,20,0.25)'; g.fillRect(x, y, 0.005, rowH); }
      }
    } else {
      for (let x = x0, k = 0; x < x1; x += rowH, k++) {
        g.fillStyle = 'rgba(40,24,20,0.3)'; g.fillRect(x + rowH - 0.008, y0, 0.008, y1 - y0);
        for (let y = y0 + (k % 2) * tw / 2; y < y1; y += tw) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,240,220' : '30,20,20'},${rnd() * 0.12})`; g.fillRect(x, y, rowH - 0.008, tw - 0.006); }
      }
    }
  }
}
function roofCols(kind: RoofKind): [string, string] {
  return kind === 'thatch' ? ['#d8be7c', '#a88a50'] : kind === 'tile' ? ['#c47a58', '#8e4e38'] : ['#8a96a8', '#5a6474'];
}
export function paintHouse(g: G, hs: House) {
  const rnd = mulberry32(hs.seed);
  const { x, y, w, d, h, kind } = hs;
  const [lit, dark] = roofCols(kind);
  const ov = kind === 'thatch' ? 0.07 : 0.05;
  // front wall (timber framed)
  timberFront(g, x, x + w, y + d, y + d - h * K, rnd, hs.door);
  if (!hs.ridgeNS) {
    // ridge runs east-west: north slope (sunlit) above, big south slope facing the viewer
    const rz = h + d * 0.75; // ridge height
    const yr = y + d / 2 - rz * K, ye = y + d + ov - h * K, yn = y - ov - h * K;
    poly(g, [x - ov, yn, x + w + ov, yn, x + w + ov, yr, x - ov, yr]);
    fillOutline(g, shade(lit, 1.08));
    g.save(); poly(g, [x - ov, yr, x + w + ov, yr, x + w + ov, ye, x - ov, ye]); g.clip();
    g.fillStyle = vgrad(g, yr, ye, shade(lit, 0.92), dark); g.fillRect(x - ov, yr, w + ov * 2, ye - yr);
    roofTexture(g, kind, x - ov, yr, x + w + ov, ye, 'h', rnd);
    g.restore();
    poly(g, [x - ov, yr, x + w + ov, yr, x + w + ov, ye, x - ov, ye]); g.strokeStyle = OUTLINE; g.lineWidth = 0.012; g.stroke();
    // eave shadow on the wall
    g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x, ye, w, 0.035);
    // ridge cap
    g.beginPath(); g.moveTo(x - ov, yr); g.lineTo(x + w + ov, yr); g.strokeStyle = kind === 'thatch' ? '#8a6e3c' : shade(dark, 0.8); g.lineWidth = kind === 'thatch' ? 0.05 : 0.03; g.stroke();
    if (hs.chimney) {
      const cx = x + w * 0.72, cyb = yr + (ye - yr) * 0.25;
      g.beginPath(); g.rect(cx - 0.05, cyb - 0.22, 0.1, 0.22); fillOutline(g, hgrad(g, cx - 0.05, cx + 0.05, '#b0a494', '#6a6058'), 0.008);
      g.beginPath(); g.rect(cx - 0.06, cyb - 0.25, 0.12, 0.04); fillOutline(g, '#8a8074', 0.008);
      for (let i = 0; i < 3; i++) { circ(g, cx + 0.03 + i * 0.05, cyb - 0.32 - i * 0.07, 0.035 + i * 0.015); g.fillStyle = `rgba(220,220,220,${0.4 - i * 0.1})`; g.fill(); }
    }
  } else {
    // ridge runs north-south: west slope lit, east slope shaded, front gable visible
    const rz = h + w * 0.55, xm = x + w / 2;
    const ye = y + d - h * K, ygt = y + d - rz * K, yb = y - ov - h * K;
    // gable triangle (plaster + timber)
    poly(g, [x, ye, xm, ygt, x + w, ye]);
    fillOutline(g, hgrad(g, x, x + w, '#e0d4b8', '#bfb294'));
    g.beginPath(); g.moveTo(xm, ygt); g.lineTo(xm, ye); g.moveTo(x + w * 0.25, ye); g.lineTo(xm, ye - (ye - ygt) * 0.5); g.lineTo(x + w * 0.75, ye); g.strokeStyle = '#4a3424'; g.lineWidth = 0.016; g.stroke();
    // slopes
    const west = [x - ov, yb + 0.0, xm, yb - (rz - h) * K, xm, ygt, x - ov, ye + ov];
    const east = [xm, yb - (rz - h) * K, x + w + ov, yb, x + w + ov, ye + ov, xm, ygt];
    g.save(); poly(g, west); g.clip(); g.fillStyle = hgrad(g, x, xm, shade(lit, 1.05), lit); g.fillRect(x - ov, yb - 1, w, 2 + d); roofTexture(g, kind, x - ov, yb - 0.5, xm, ye + ov, 'v', rnd); g.restore();
    poly(g, west); g.strokeStyle = OUTLINE; g.lineWidth = 0.012; g.stroke();
    g.save(); poly(g, east); g.clip(); g.fillStyle = hgrad(g, xm, x + w, shade(dark, 1.1), dark); g.fillRect(xm, yb - 1, w, 2 + d); roofTexture(g, kind, xm, yb - 0.5, x + w + ov, ye + ov, 'v', rnd); g.restore();
    poly(g, east); g.strokeStyle = OUTLINE; g.lineWidth = 0.012; g.stroke();
    g.beginPath(); g.moveTo(xm, yb - (rz - h) * K); g.lineTo(xm, ygt); g.strokeStyle = kind === 'thatch' ? '#8a6e3c' : shade(dark, 0.75); g.lineWidth = 0.03; g.stroke();
  }
}

// ---------------------------------------------------------------- town wall, gate, keep
function wallObj(x0: number, x1: number, y0: number, y1: number, h: number): Obj {
  return {
    y: y1,
    shadow: (g) => boxShadow(g, x0, y0, x1, y1, h),
    draw: (g) => {
      box(g, x0, y0, x1, y1, h, '#b4aa98', '#9c9282');
      // block courses on the front
      g.save(); g.beginPath(); g.rect(x0, y1 - h * K, x1 - x0, h * K); g.clip();
      g.strokeStyle = 'rgba(50,40,30,0.3)'; g.lineWidth = 0.007;
      for (let z = 0.08, k = 0; z < h; z += 0.08, k++) {
        g.beginPath(); g.moveTo(x0, y1 - z * K); g.lineTo(x1, y1 - z * K); g.stroke();
        for (let x = x0 + (k % 2) * 0.09; x < x1; x += 0.18) { g.beginPath(); g.moveTo(x, y1 - z * K); g.lineTo(x, y1 - (z - 0.08) * K); g.stroke(); }
      }
      g.restore();
      crenels(g, x0, x1, y1, y0, h, '#c4baa8', '#a49a8a');
    },
  };
}
function sideWallObj(x0: number, x1: number, y0: number, y1: number, h: number): Obj {
  // a wall running north-south at the board edge: its top walk and merlons, front face at the south end
  return {
    y: y1,
    shadow: (g) => boxShadow(g, x0, y0, x1, y1, h),
    draw: (g) => {
      box(g, x0, y0, x1, y1, h, '#b4aa98', '#9c9282');
      g.save(); g.beginPath(); g.rect(x0, y0 - h * K, x1 - x0, y1 - y0); g.clip();
      g.strokeStyle = 'rgba(60,50,40,0.25)'; g.lineWidth = 0.006;
      for (let y = y0; y < y1; y += 0.12) { g.beginPath(); g.moveTo(x0, y - h * K); g.lineTo(x1, y - h * K); g.stroke(); }
      g.restore();
      const xm = x0 < 5 ? x0 : x1 - 0.06;
      for (let y = y0 + 0.05; y < y1 - 0.1; y += 0.2) box(g, xm, y, xm + 0.06, y + 0.11, 0.1, '#c4baa8', '#a49a8a', h, 0.006);
    },
  };
}
function roundTowerObj(cx: number, cy: number, r: number, h: number, cone: string | null, seed: number, banner?: string): Obj {
  return {
    y: cy + r * E,
    shadow: (g) => { cylShadow(g, cx, cy, r, h + (cone ? r * 1.6 : 0)); },
    draw: (g) => {
      cyl(g, cx, cy, r, h, '#aaa090', '#b8ae9c');
      cylCourses(g, cx, cy, r, h, 0, 0.1, seed);
      // arrow slits
      for (const z of [h * 0.35, h * 0.7]) { g.beginPath(); g.rect(cx - 0.012 + r * 0.15, cy - z * K - 0.05, 0.024, 0.1); g.fillStyle = '#1e1a18'; g.fill(); }
      if (banner) {
        const by = cy + r * E - h * K * 0.92;
        poly(g, [cx - 0.13, by, cx + 0.13, by, cx + 0.13, by + h * K * 0.5, cx, by + h * K * 0.42, cx - 0.13, by + h * K * 0.5]);
        fillOutline(g, hgrad(g, cx - 0.13, cx + 0.13, shade(banner, 1.1), shade(banner, 0.7)), 0.008);
        g.fillStyle = '#e8e4d8'; g.beginPath(); g.moveTo(cx, by + 0.06); g.lineTo(cx + 0.06, by + 0.14); g.lineTo(cx, by + 0.22); g.lineTo(cx - 0.06, by + 0.14); g.closePath(); g.fill();
        g.beginPath(); g.rect(cx - 0.15, by - 0.01, 0.3, 0.02); fillOutline(g, '#c8b070', 0.005);
      }
      if (cone) {
        // conical roof
        const yt = cy - h * K, ap = yt - r * 1.6 * K;
        g.beginPath(); g.moveTo(cx - r * 1.1, yt); g.ellipse(cx, yt, r * 1.1, r * 1.1 * E, 0, Math.PI, 0, true); g.lineTo(cx, ap); g.closePath();
        const gr = g.createLinearGradient(cx - r, 0, cx + r, 0); gr.addColorStop(0, shade(cone, 1.15)); gr.addColorStop(0.45, cone); gr.addColorStop(1, shade(cone, 0.55));
        fillOutline(g, gr);
        g.save(); g.clip(); g.strokeStyle = 'rgba(30,30,40,0.25)'; g.lineWidth = 0.006;
        for (let t = 0.2; t < 1; t += 0.16) { g.beginPath(); g.ellipse(cx, yt + (ap - yt) * t, r * 1.1 * (1 - t), r * 1.1 * (1 - t) * E, 0, 0, Math.PI); g.stroke(); }
        g.restore();
        const [fx, fy] = [cx, ap];
        g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx, fy - 0.2); g.strokeStyle = '#3a2c20'; g.lineWidth = 0.014; g.stroke();
        g.beginPath(); g.moveTo(fx, fy - 0.2); g.quadraticCurveTo(fx + 0.12, fy - 0.2, fx + 0.22, fy - 0.15); g.lineTo(fx, fy - 0.12); g.closePath(); fillOutline(g, '#4a6ad0', 0.006);
      } else {
        ell(g, cx, cy - h * K, r * 0.82, r * 0.82 * E); g.fillStyle = '#8a7a64'; g.fill();
        crenelRing(g, cx, cy, r, h, '#c4baa8', '#a49a8a', 12);
      }
    },
  };
}

// ================================================================= TOWERS (3/4 view)
export interface TowerOpts { aim?: number; t?: number; ring?: boolean }

export function paintRoleRing(g: G, x: number, y: number, role: Role, r = 0.46) {
  const col = ROLE_COLOR[role];
  circ(g, x, y, r); g.fillStyle = rgba(col, 0.12); g.fill();
  circ(g, x, y, r); g.strokeStyle = rgba(TRIM[role], 0.85); g.lineWidth = 0.025; g.stroke();
  circ(g, x, y, r - 0.02); g.strokeStyle = rgba('#ffffff', 0.35); g.lineWidth = 0.008; g.stroke();
}
// the ground pad every tower stands on: a ring of flagstones
function towerPad(g: G, x: number, y: number) {
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * TAU + 0.03, a1 = ((i + 1) / n) * TAU - 0.03;
    g.beginPath(); g.arc(x, y, 0.42, a0, a1); g.arc(x, y, 0.26, a1, a0, true); g.closePath();
    g.fillStyle = shade('#b4aa98', 0.9 + 0.15 * Math.cos((a0 + a1) / 2 + 2.3)); g.fill();
    g.strokeStyle = 'rgba(60,50,40,0.5)'; g.lineWidth = 0.008; g.stroke();
  }
  circ(g, x, y, 0.26); g.fillStyle = '#9a8e7c'; g.fill();
}

// Each tower draws relative to its ground centre (0,0); its base sits inside the tile (|x|,|y| < 0.45).
function towerShooter(g: G, aim: number, col: string) {
  const R = 0.34, H = 0.5;
  cyl(g, 0, 0, R, H, '#aca290', null);
  cylCourses(g, 0, 0, R, H, 0, 0.1, 4);
  // painted shields hung on the front, role colour
  for (const sx of [-0.18, 0.18]) {
    const sy = 0.08 - H * K * 0.55;
    g.beginPath(); g.moveTo(sx - 0.06, sy - 0.05); g.lineTo(sx + 0.06, sy - 0.05); g.lineTo(sx + 0.06, sy + 0.02); g.quadraticCurveTo(sx, sy + 0.1, sx - 0.06, sy + 0.02); g.closePath();
    fillOutline(g, hgrad(g, sx - 0.06, sx + 0.06, shade(col, 1.15), shade(col, 0.75)), 0.008);
    g.beginPath(); g.moveTo(sx, sy - 0.05); g.lineTo(sx, sy + 0.07); g.strokeStyle = '#f4f0e0'; g.lineWidth = 0.012; g.stroke();
  }
  // door
  g.beginPath(); g.moveTo(-0.06, R * E); g.lineTo(-0.06, R * E - 0.13); g.arc(0, R * E - 0.13, 0.06, Math.PI, 0); g.lineTo(0.06, R * E); g.closePath(); fillOutline(g, '#5a3e26', 0.008);
  // top: plank floor + merlons
  const yt = -H * K;
  ell(g, 0, yt, R, R * E); fillOutline(g, '#b8ae9c');
  ell(g, 0, yt, R * 0.8, R * 0.8 * E); fillOutline(g, hgrad(g, -R, R, '#a8865c', '#7a5c3c'), 0.008);
  // the repeating crossbow on a pivot post, drawn as a chunky T, aimed
  const ca = Math.cos(aim), sa = Math.sin(aim);
  const z = H + 0.12, cy = -z * K;
  g.beginPath(); g.rect(-0.025, cy, 0.05, 0.12 * K); fillOutline(g, '#5a4430', 0.006);
  const to = (u: number, v: number): [number, number] => [ca * u - sa * v, cy + (sa * u + ca * v) * 0.75];
  // stock
  const s0 = to(-0.18, 0), s1 = to(0.24, 0);
  g.beginPath(); g.moveTo(s0[0], s0[1]); g.lineTo(s1[0], s1[1]); g.strokeStyle = OUTLINE; g.lineWidth = 0.075; g.lineCap = 'round'; g.stroke();
  g.strokeStyle = '#8a643e'; g.lineWidth = 0.05; g.stroke();
  // steel prod
  const p0 = to(0.16, -0.26), pm = to(0.25, 0), p1 = to(0.16, 0.26);
  g.beginPath(); g.moveTo(p0[0], p0[1]); g.quadraticCurveTo(pm[0], pm[1], p1[0], p1[1]); g.strokeStyle = OUTLINE; g.lineWidth = 0.05; g.stroke();
  g.strokeStyle = '#c8ccd4'; g.lineWidth = 0.028; g.stroke();
  const nk = to(0.0, 0);
  g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(nk[0], nk[1]); g.lineTo(p1[0], p1[1]); g.strokeStyle = '#f0ece0'; g.lineWidth = 0.008; g.stroke();
  // box magazine with role-colour bolt heads
  const m = to(0.03, 0);
  g.beginPath(); g.rect(m[0] - 0.07, m[1] - 0.1, 0.14, 0.1); fillOutline(g, hgrad(g, m[0] - 0.07, m[0] + 0.07, '#9a7448', '#6a4c30'), 0.008);
  for (let k = 0; k < 3; k++) { circ(g, m[0] - 0.04 + k * 0.04, m[1] - 0.1, 0.016); fillOutline(g, col, 0.005); }
  // crenels in front of the crossbow
  crenelRing(g, 0, 0, R, H, '#c4baa8', '#a49a8a', 9);
  flag(g, -R * 0.7, -R * 0.5 * E, H, 0.42, col, 0.24, 0.1, 1);
}

function towerBombard(g: G, aim: number, col: string) {
  // Trebuchet: now standing up. Ground frame, two tall A-frames carrying the axle, the long arm
  // cocked back high, a stone-filled counterweight box hanging low. Aim decides which way the arm points.
  const dir = Math.cos(aim) >= 0 ? 1 : -1; // throw to the east or west
  const beam = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, w: number, c = '#8a6440') => {
    const [ax, ay] = P(x0, y0, z0), [bx, by] = P(x1, y1, z1);
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.lineCap = 'round';
    g.strokeStyle = OUTLINE; g.lineWidth = w + 0.018; g.stroke();
    g.strokeStyle = c; g.lineWidth = w; g.stroke();
    g.strokeStyle = 'rgba(255,240,200,0.25)'; g.lineWidth = w * 0.3; g.save(); g.translate(-w * 0.15, -w * 0.15); g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); g.restore();
  };
  const AZ = 0.62; // axle height
  // ground frame (back rail first)
  beam(-0.38, -0.25, 0.04, 0.38, -0.25, 0.04, 0.06, '#7a5a3a');
  beam(-0.38, -0.25, 0.04, -0.38, 0.25, 0.04, 0.06, '#7a5a3a');
  beam(0.38, -0.25, 0.04, 0.38, 0.25, 0.04, 0.06, '#7a5a3a');
  // back A-frame
  beam(-0.3, -0.25, 0.04, 0, -0.22, AZ, 0.05);
  beam(0.3, -0.25, 0.04, 0, -0.22, AZ, 0.05);
  // counterweight box hanging under the short end of the arm (towards the throw side)
  const cx = dir * 0.16, cz = 0.15;
  const [hx, hy] = P(dir * 0.2, 0, AZ + 0.05);
  g.beginPath(); g.moveTo(hx, hy); g.lineTo(cx, -0.0 - (cz + 0.26) * K); g.strokeStyle = '#3a3030'; g.lineWidth = 0.014; g.stroke();
  box(g, cx - 0.13, -0.12, cx + 0.13, 0.12, 0.26, '#8a6a46', '#6a4e34', cz);
  g.save(); g.beginPath(); g.rect(cx - 0.13, -0.12 - (cz + 0.26) * K, 0.26, 0.24); g.clip();
  const rnd = mulberry32(5);
  for (let i = 0; i < 9; i++) { circ(g, cx - 0.1 + rnd() * 0.2, -0.1 - (cz + 0.26) * K + rnd() * 0.2, 0.035); fillOutline(g, shade('#a8a090', 0.8 + rnd() * 0.4), 0.005); }
  g.restore();
  // role-colour iron bands on the counterweight front
  for (const z of [cz + 0.04, cz + 0.2]) { g.beginPath(); g.rect(cx - 0.13, 0.12 - z * K - 0.025, 0.26, 0.03); fillOutline(g, col, 0.006); }
  // the throwing arm: pivot at the axle, short end over the box, long end raised high behind
  const [pvx, pvy] = P(0, 0, AZ);
  const [ex, ey] = P(-dir * 0.62, 0, AZ + 0.55);
  const [sx, sy] = P(dir * 0.22, 0, AZ - 0.08);
  g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.lineCap = 'round';
  g.strokeStyle = OUTLINE; g.lineWidth = 0.075; g.stroke();
  g.strokeStyle = hgrad(g, sx, ex, '#9a7448', '#6a4a2c'); g.lineWidth = 0.055; g.stroke();
  for (const t of [0.35, 0.6]) { const bx = sx + (ex - sx) * t, by = sy + (ey - sy) * t; circ(g, bx, by, 0.03); fillOutline(g, '#5a5e68', 0.006); }
  // sling hanging from the tip with a stone
  const lx = ex + dir * 0.04, ly = ey + 0.3;
  g.beginPath(); g.moveTo(ex, ey); g.quadraticCurveTo(ex + dir * 0.06, ey + 0.15, lx, ly); g.strokeStyle = '#d8c8a0'; g.lineWidth = 0.008; g.stroke();
  circ(g, lx, ly + 0.03, 0.05); fillOutline(g, hgrad(g, lx - 0.05, lx + 0.05, '#c8c0b0', '#7a7266'), 0.008);
  // axle hub
  circ(g, pvx, pvy, 0.04); fillOutline(g, '#5a5e68', 0.008);
  // front A-frame (drawn over arm base)
  beam(-0.3, 0.25, 0.04, 0, 0.22, AZ, 0.05);
  beam(0.3, 0.25, 0.04, 0, 0.22, AZ, 0.05);
  beam(-0.38, 0.25, 0.04, 0.38, 0.25, 0.04, 0.065, '#8a6440');
  beam(-0.2, 0.25, 0.25, 0.2, 0.25, 0.25, 0.04, '#7a5a3a');
  // pile of stones at its foot
  const rs = mulberry32(8);
  for (let i = 0; i < 5; i++) { circ(g, -dir * 0.3 + (rs() - 0.5) * 0.12, 0.33 - rs() * 0.05, 0.035); fillOutline(g, shade('#b0a898', 0.8 + rs() * 0.3), 0.005); }
  flag(g, 0, 0.22, AZ, 0.3, col, 0.22, 0.09, -dir);
}

function caltropShape(g: G, x: number, y: number, s: number, a: number, col: string) {
  g.save(); g.translate(x, y); g.rotate(a);
  g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i < 3; i++) { const b = (i / 3) * TAU; g.moveTo(0, 0); g.lineTo(Math.cos(b) * s, Math.sin(b) * s * 0.7); }
  g.moveTo(0, 0); g.lineTo(0, -s);
  g.strokeStyle = '#2a2a30'; g.lineWidth = s * 0.45; g.stroke();
  g.strokeStyle = col; g.lineWidth = s * 0.22; g.stroke();
  g.restore();
}
function towerSnare(g: G, t: number, col: string) {
  const rnd = mulberry32(31);
  for (let i = 0; i < 12; i++) { const a = rnd() * TAU, d = 0.36 + rnd() * 0.08; caltropShape(g, Math.cos(a) * d, Math.sin(a) * d * 0.9, 0.035, rnd() * TAU, '#a8b4c4'); }
  // squat octagonal stone tower
  const R = 0.33, H = 0.32;
  cyl(g, 0, 0, R, H, '#a49a8a', null);
  cylCourses(g, 0, 0, R, H, 0, 0.08, 6);
  // ice-blue painted band
  g.beginPath(); g.ellipse(0, -H * K * 0.75, R, R * E, 0, 0, Math.PI); g.strokeStyle = col; g.lineWidth = 0.03; g.stroke();
  const yt = -H * K;
  ell(g, 0, yt, R, R * E); fillOutline(g, '#b4aa98');
  // the flinger: a spinning wheel of four curved iron arms with ice-blue cloth vanes, on a post
  const z = H + 0.14, cy = -z * K;
  g.beginPath(); g.rect(-0.03, cy, 0.06, 0.14 * K); fillOutline(g, '#5a5e68', 0.006);
  // motion blur disc
  ell(g, 0, cy, 0.36, 0.36 * E); g.fillStyle = rgba(col, 0.18); g.fill();
  for (let i = 0; i < 4; i++) {
    const a = t + (i / 4) * TAU;
    const ax = Math.cos(a), ay = Math.sin(a);
    const bx = Math.cos(a + 0.6), by = Math.sin(a + 0.6);
    g.beginPath(); g.moveTo(ax * 0.05, cy + ay * 0.05 * E);
    g.quadraticCurveTo(ax * 0.25, cy + ay * 0.25 * E, bx * 0.34, cy + by * 0.34 * E);
    g.lineTo(Math.cos(a + 0.95) * 0.3, cy + Math.sin(a + 0.95) * 0.3 * E);
    g.quadraticCurveTo(Math.cos(a + 0.5) * 0.18, cy + Math.sin(a + 0.5) * 0.18 * E, Math.cos(a + 0.4) * 0.05, cy + Math.sin(a + 0.4) * 0.05 * E);
    g.closePath();
    fillOutline(g, hgrad(g, -0.3, 0.3, shade(col, 1.08), shade(col, 0.7)), 0.008);
  }
  // hopper full of spikes
  g.beginPath(); g.moveTo(-0.09, cy - 0.12); g.lineTo(0.09, cy - 0.12); g.lineTo(0.04, cy); g.lineTo(-0.04, cy); g.closePath();
  fillOutline(g, hgrad(g, -0.09, 0.09, '#a0a4ac', '#5a5e68'), 0.008);
  ell(g, 0, cy - 0.12, 0.09, 0.04); fillOutline(g, '#3a3a40', 0.006);
  for (let i = 0; i < 4; i++) caltropShape(g, -0.05 + i * 0.033, cy - 0.125, 0.018, i, '#c8d4e0');
  // caltrops flying off
  for (const [fx, fy] of [[0.4, -0.35], [-0.42, -0.25], [0.3, -0.12]]) caltropShape(g, fx, fy, 0.028, fx * 9, '#c8d4e0');
}

function towerTreasury(g: G, col: string) {
  // Mint: a stout stone counting-house with a slate hip roof, gold-painted door and sign,
  // coin chests out front and a forge chimney breathing golden smoke.
  const x0 = -0.38, x1 = 0.38, y0 = -0.3, y1 = 0.22, H = 0.34;
  box(g, x0, y0, x1, y1, H, '#b4aa98', '#aaa090');
  // stone courses
  g.save(); g.beginPath(); g.rect(x0, y1 - H * K, x1 - x0, H * K); g.clip();
  g.strokeStyle = 'rgba(60,50,40,0.3)'; g.lineWidth = 0.006;
  for (let z = 0.07, k = 0; z < H; z += 0.07, k++) { g.beginPath(); g.moveTo(x0, y1 - z * K); g.lineTo(x1, y1 - z * K); g.stroke(); for (let x = x0 + (k % 2) * 0.06; x < x1; x += 0.12) { g.beginPath(); g.moveTo(x, y1 - z * K); g.lineTo(x, y1 - (z - 0.07) * K); g.stroke(); } }
  g.restore();
  // gold door and barred windows
  g.beginPath(); g.moveTo(-0.07, y1); g.lineTo(-0.07, y1 - 0.15); g.arc(0, y1 - 0.15, 0.07, Math.PI, 0); g.lineTo(0.07, y1); g.closePath();
  fillOutline(g, vgrad(g, y1 - 0.22, y1, shade(col, 1.1), shade(col, 0.7)), 0.008);
  g.strokeStyle = 'rgba(90,60,10,0.6)'; g.lineWidth = 0.008; g.beginPath(); g.moveTo(0, y1 - 0.21); g.lineTo(0, y1); g.stroke();
  for (const wx of [-0.25, 0.25]) { g.beginPath(); g.rect(wx - 0.04, y1 - 0.18, 0.08, 0.08); fillOutline(g, '#2a2420', 0.006); g.strokeStyle = '#8a8e96'; g.lineWidth = 0.008; g.beginPath(); for (const q of [-0.015, 0.015]) { g.moveTo(wx + q, y1 - 0.18); g.lineTo(wx + q, y1 - 0.1); } g.stroke(); EMIT.push({ kind: 'win', x: wx - 0.04, y: y1 - 0.18, w: 0.08, h: 0.08 }); }
  // hip roof in slate
  const yt = -H * K, ov = 0.04, rz = 0.24;
  const A = [x0 - ov, y0 - ov + yt], B = [x1 + ov, y0 - ov + yt], C = [x1 + ov, y1 + ov + yt], D = [x0 - ov, y1 + ov + yt];
  const r0 = [-0.14, (y0 + y1) / 2 + yt - rz * K], r1 = [0.14, (y0 + y1) / 2 + yt - rz * K];
  poly(g, [A[0], A[1], B[0], B[1], r1[0], r1[1], r0[0], r0[1]]); fillOutline(g, '#9aa6b8');
  poly(g, [A[0], A[1], r0[0], r0[1], D[0], D[1]]); fillOutline(g, '#8894a8');
  poly(g, [B[0], B[1], C[0], C[1], r1[0], r1[1]]); fillOutline(g, '#5a6474');
  poly(g, [D[0], D[1], r0[0], r0[1], r1[0], r1[1], C[0], C[1]]);
  g.save(); g.clip(); g.fillStyle = vgrad(g, r0[1], C[1], '#7a8698', '#5e6878'); g.fillRect(-1, -2, 2, 3); roofTexture(g, 'slate', x0 - ov, r0[1], x1 + ov, C[1], 'h', mulberry32(3)); g.restore();
  poly(g, [D[0], D[1], r0[0], r0[1], r1[0], r1[1], C[0], C[1]]); g.strokeStyle = OUTLINE; g.lineWidth = 0.012; g.stroke();
  // gold coin sign hanging on a bracket
  g.beginPath(); g.moveTo(x1 - 0.02, y1 - H * K * 0.7); g.lineTo(x1 + 0.12, y1 - H * K * 0.7); g.strokeStyle = '#3a3030'; g.lineWidth = 0.012; g.stroke();
  circ(g, x1 + 0.1, y1 - H * K * 0.7 + 0.08, 0.06); fillOutline(g, hgrad(g, x1 + 0.04, x1 + 0.16, '#ffe680', shade(col, 0.75)), 0.008);
  circ(g, x1 + 0.1, y1 - H * K * 0.7 + 0.08, 0.035); g.strokeStyle = 'rgba(120,80,10,0.7)'; g.lineWidth = 0.008; g.stroke();
  // forge chimney with golden glow and smoke
  const cxm = -0.22, cyb = r0[1] + 0.05;
  g.beginPath(); g.rect(cxm - 0.05, cyb - 0.2, 0.1, 0.2); fillOutline(g, hgrad(g, cxm - 0.05, cxm + 0.05, '#c0b4a2', '#7a6e60'), 0.008);
  ell(g, cxm, cyb - 0.2, 0.045, 0.02); g.fillStyle = '#ffd040'; g.fill();
  for (let i = 0; i < 3; i++) { circ(g, cxm + 0.03 + i * 0.05, cyb - 0.28 - i * 0.07, 0.035 + i * 0.015); g.fillStyle = `rgba(250,236,190,${0.55 - i * 0.14})`; g.fill(); }
  // coin chest and stacks out front
  box(g, -0.36, y1 + 0.02, -0.16, y1 + 0.16, 0.1, '#9a7448', '#7a5634');
  ell(g, -0.26, y1 + 0.09 - 0.1 * K, 0.08, 0.035); g.fillStyle = col; g.fill();
  for (const [sx, n] of [[0.2, 4], [0.3, 3], [0.25, 2]] as [number, number][]) {
    const sy = y1 + (sx === 0.25 ? 0.15 : 0.08);
    for (let k = 0; k < n; k++) { ell(g, sx, sy - k * 0.025, 0.04, 0.02); fillOutline(g, k === n - 1 ? '#ffe680' : shade(col, 0.85), 0.005); }
  }
  flag(g, x0 + 0.02, y0 + 0.02, H + 0.15, 0.3, col, 0.22, 0.09, -1);
}

function towerMarksman(g: G, aim: number, col: string) {
  // Arbalest Tower: tall and narrow, a great steel bow mounted on its crenellated top.
  const s = 0.2, H = 0.72;
  box(g, -s, -s, s, s, H, '#b8ae9c', '#a69c8a');
  g.save(); g.beginPath(); g.rect(-s, s - H * K, 2 * s, H * K); g.clip();
  g.strokeStyle = 'rgba(60,50,40,0.3)'; g.lineWidth = 0.006;
  for (let z = 0.08, k = 0; z < H; z += 0.08, k++) { g.beginPath(); g.moveTo(-s, s - z * K); g.lineTo(s, s - z * K); g.stroke(); for (let x = -s + (k % 2) * 0.07; x < s; x += 0.14) { g.beginPath(); g.moveTo(x, s - z * K); g.lineTo(x, s - (z - 0.08) * K); g.stroke(); } }
  g.restore();
  // a plinth at the foot and slits
  box(g, -s - 0.05, -s - 0.02, s + 0.05, s + 0.05, 0.08, '#a49a88', '#8e8474');
  for (const z of [0.3, 0.52]) { g.beginPath(); g.rect(-0.012, s - z * K - 0.05, 0.024, 0.08); g.fillStyle = '#1e1a18'; g.fill(); }
  // mint-painted hoarding band near the top
  g.beginPath(); g.rect(-s, s - (H - 0.05) * K, 2 * s, 0.035); fillOutline(g, col, 0.006);
  crenels(g, -s, s, s, -s, H, '#c8bea8', '#a89e8c', 0.07, 0.06, 0.08);
  // great bow: limbs spread wide across, bolt pointing to the target
  const z = H + 0.12, cy = -z * K;
  const ca = Math.cos(aim), sa = Math.sin(aim);
  const to = (u: number, v: number): [number, number] => [ca * u - sa * v, cy + (sa * u + ca * v) * 0.7];
  const tl = to(0.02, -0.46), tm = to(0.2, 0), tr = to(0.02, 0.46);
  const ml = to(0.14, -0.3), mr = to(0.14, 0.3);
  g.beginPath(); g.moveTo(tl[0], tl[1]); g.quadraticCurveTo(ml[0], ml[1], tm[0], tm[1]); g.quadraticCurveTo(mr[0], mr[1], tr[0], tr[1]);
  g.lineCap = 'round'; g.strokeStyle = OUTLINE; g.lineWidth = 0.06; g.stroke(); g.strokeStyle = '#d0d4dc'; g.lineWidth = 0.035; g.stroke();
  for (const p of [tl, tr]) { circ(g, p[0], p[1], 0.03); fillOutline(g, col, 0.006); }
  const nk = to(-0.16, 0);
  g.beginPath(); g.moveTo(tl[0], tl[1]); g.lineTo(nk[0], nk[1]); g.lineTo(tr[0], tr[1]); g.strokeStyle = '#f4f0e4'; g.lineWidth = 0.008; g.stroke();
  // tiller and long bolt
  const t0 = to(-0.2, 0), t1 = to(0.22, 0), b1 = to(0.5, 0);
  g.beginPath(); g.moveTo(t0[0], t0[1]); g.lineTo(t1[0], t1[1]); g.strokeStyle = OUTLINE; g.lineWidth = 0.06; g.stroke(); g.strokeStyle = '#8a643e'; g.lineWidth = 0.04; g.stroke();
  g.beginPath(); g.moveTo(nk[0], nk[1]); g.lineTo(b1[0], b1[1]); g.strokeStyle = '#3a2c20'; g.lineWidth = 0.018; g.stroke();
  circ(g, b1[0], b1[1], 0.022); fillOutline(g, col, 0.006);
  // windlass post
  g.beginPath(); g.rect(-0.03, cy, 0.06, 0.12 * K); fillOutline(g, '#5a4430', 0.006);
  flag(g, -s + 0.02, -s + 0.02, H + 0.08, 0.3, col, 0.2, 0.08, -1);
}

function towerRally(g: G, t: number, col: string) {
  // Bell Tower: a square belfry with open arches on the front showing the bell, white banners
  // hanging down its face and a steep slate spire.
  const s = 0.27, H = 0.58;
  box(g, -s, -s, s, s, H, '#c0b6a4', '#aca290');
  g.save(); g.beginPath(); g.rect(-s, s - H * K, 2 * s, H * K); g.clip();
  g.strokeStyle = 'rgba(60,50,40,0.28)'; g.lineWidth = 0.006;
  for (let z = 0.08, k = 0; z < H; z += 0.08, k++) { g.beginPath(); g.moveTo(-s, s - z * K); g.lineTo(s, s - z * K); g.stroke(); for (let x = -s + (k % 2) * 0.07; x < s; x += 0.14) { g.beginPath(); g.moveTo(x, s - z * K); g.lineTo(x, s - (z - 0.08) * K); g.stroke(); } }
  g.restore();
  // belfry opening (upper front) with the bell swinging inside
  const ab = s - (H - 0.08) * K + 0.17, at = s - (H - 0.08) * K;
  g.beginPath(); g.moveTo(-0.15, ab); g.lineTo(-0.15, at + 0.08); g.arc(0, at + 0.08, 0.15, Math.PI, 0); g.lineTo(0.15, ab); g.closePath(); g.fillStyle = '#2a2420'; g.fill(); g.strokeStyle = OUTLINE; g.lineWidth = 0.01; g.stroke();
  g.beginPath(); g.moveTo(-0.15, at + 0.04); g.lineTo(0.15, at + 0.04); g.strokeStyle = '#6a4c30'; g.lineWidth = 0.02; g.stroke();
  g.save(); g.translate(0, at + 0.04); g.rotate(Math.sin(t) * 0.35);
  g.beginPath(); g.moveTo(-0.04, 0.02); g.quadraticCurveTo(-0.05, 0.08, -0.09, 0.13); g.lineTo(0.09, 0.13); g.quadraticCurveTo(0.05, 0.08, 0.04, 0.02); g.closePath();
  fillOutline(g, hgrad(g, -0.09, 0.09, '#f0e4b0', '#a08040'), 0.008);
  ell(g, 0, 0.13, 0.09, 0.02); fillOutline(g, '#7a6030', 0.006);
  g.restore();
  // white banners hung down the face, either side of a door
  for (const bx of [-0.17, 0.17]) {
    const by = s - (H * 0.62) * K;
    poly(g, [bx - 0.065, by, bx + 0.065, by, bx + 0.065, by + 0.26, bx, by + 0.21, bx - 0.065, by + 0.26]);
    fillOutline(g, hgrad(g, bx - 0.065, bx + 0.065, '#ffffff', '#c8ccd8'), 0.008);
    g.beginPath(); g.moveTo(bx, by + 0.05); g.lineTo(bx + 0.03, by + 0.1); g.lineTo(bx, by + 0.15); g.lineTo(bx - 0.03, by + 0.1); g.closePath(); g.fillStyle = '#3a5ab8'; g.fill();
    g.beginPath(); g.rect(bx - 0.08, by - 0.012, 0.16, 0.018); fillOutline(g, '#c8b070', 0.005);
  }
  g.beginPath(); g.moveTo(-0.05, s); g.lineTo(-0.05, s - 0.11); g.arc(0, s - 0.11, 0.05, Math.PI, 0); g.lineTo(0.05, s); g.closePath(); fillOutline(g, '#5a3e26', 0.008);
  // steep pyramid spire: west face lit, front face mid, east face dark
  const yt = -H * K, ov = 0.03, ap = yt - 0.38 * K - 0.02;
  const A = [-s - ov, -s - ov + yt], B = [s + ov, -s - ov + yt], C = [s + ov, s + ov + yt], D = [-s - ov, s + ov + yt];
  const T = [0, yt - 0.62 * K];
  poly(g, [A[0], A[1], B[0], B[1], T[0], T[1]]); fillOutline(g, '#9aa6b8');
  poly(g, [A[0], A[1], T[0], T[1], D[0], D[1]]); fillOutline(g, '#8e9aae');
  poly(g, [B[0], B[1], C[0], C[1], T[0], T[1]]); fillOutline(g, '#566070');
  poly(g, [D[0], D[1], T[0], T[1], C[0], C[1]]); fillOutline(g, vgrad(g, T[1], D[1], '#7e8a9c', '#646e80'));
  void ap;
  // gilt cross-less finial: a small white orb with a vane
  circ(g, T[0], T[1] - 0.02, 0.022); fillOutline(g, '#f4f0e0', 0.006);
  g.beginPath(); g.moveTo(T[0], T[1] - 0.04); g.lineTo(T[0], T[1] - 0.16); g.strokeStyle = '#3a2c20'; g.lineWidth = 0.012; g.stroke();
  g.beginPath(); g.moveTo(T[0], T[1] - 0.16); g.quadraticCurveTo(T[0] + 0.12, T[1] - 0.16, T[0] + 0.2, T[1] - 0.11); g.lineTo(T[0], T[1] - 0.09); g.closePath(); fillOutline(g, col, 0.006);
}

function towerPlague(g: G, t: number, col: string) {
  // Alchemist's Cauldron: a big iron pot on a stone hearth, green alchemical fire under it,
  // bubbling bright green brew, a rack of flasks and a stirring paddle.
  const rnd = mulberry32(77);
  // hearth ring of stones (back half)
  const ring = (front: boolean) => {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU; const sy = Math.sin(a);
      if ((sy > 0) !== front) continue;
      const x = Math.cos(a) * 0.34, y = sy * 0.34 * 0.8;
      blob(g, rnd, x, y - 0.04, 0.07, 0.055, 7, 0.3);
      fillOutline(g, hgrad(g, x - 0.07, x + 0.07, '#b8b0a0', '#6a6258'), 0.008);
    }
  };
  ring(false);
  // flask rack behind, right side
  box(g, 0.14, -0.38, 0.42, -0.26, 0.24, '#8a6440', '#6a4c30');
  const fl: [number, string][] = [[0.19, col], [0.27, '#3DFFC8'], [0.35, '#B38CFF']];
  for (const [fx, c] of fl) {
    const fy = -0.26 - 0.24 * K;
    circ(g, fx, fy - 0.035, 0.032); fillOutline(g, hgrad(g, fx - 0.03, fx + 0.03, mix(c, '#ffffff', 0.4), shade(c, 0.6)), 0.006);
    g.beginPath(); g.rect(fx - 0.01, fy - 0.1, 0.02, 0.04); fillOutline(g, '#d0e0d8', 0.004);
  }
  // green fire tongues
  for (let i = 0; i < 7; i++) {
    const x = -0.22 + i * 0.07, h = 0.12 + rnd() * 0.08;
    g.beginPath(); g.moveTo(x - 0.04, 0.1); g.quadraticCurveTo(x - 0.02, 0.1 - h * 0.6, x + (rnd() - 0.5) * 0.03, 0.1 - h); g.quadraticCurveTo(x + 0.02, 0.1 - h * 0.6, x + 0.04, 0.1); g.closePath();
    g.fillStyle = vgrad(g, 0.1 - h, 0.1, '#f0ffc0', col); g.fill();
  }
  // the cauldron: a squat iron bowl on three legs
  const R = 0.27, z0 = 0.08, H = 0.24;
  const yb = -z0 * K, yt = -(z0 + H) * K;
  for (const lx of [-0.17, 0.17]) { g.beginPath(); g.rect(lx - 0.02, yb - 0.02, 0.04, z0 * K + 0.05); fillOutline(g, '#2a2c30', 0.006); }
  g.beginPath(); g.moveTo(-R, yt); g.bezierCurveTo(-R, yb + 0.06, R, yb + 0.06, R, yt); g.ellipse(0, yt, R, R * E, 0, 0, Math.PI, true); g.closePath();
  const gr = g.createLinearGradient(-R, 0, R, 0); gr.addColorStop(0, '#7a8088'); gr.addColorStop(0.3, '#3a3e46'); gr.addColorStop(1, '#16181c');
  fillOutline(g, gr);
  // rim + brew
  ell(g, 0, yt, R, R * E); fillOutline(g, '#4a4e56');
  ell(g, 0, yt + 0.01, R * 0.86, R * 0.86 * E);
  const bg = g.createRadialGradient(-0.05, yt, 0, 0, yt, R);
  bg.addColorStop(0, '#f4ffd0'); bg.addColorStop(0.4, mix(col, '#ffffff', 0.3)); bg.addColorStop(1, shade(col, 0.6));
  g.fillStyle = bg; g.fill();
  for (let i = 0; i < 7; i++) { const a = rnd() * TAU, d = rnd() * 0.17; circ(g, Math.cos(a) * d, yt + 0.01 + Math.sin(a) * d * E, 0.015 + rnd() * 0.02); g.strokeStyle = 'rgba(40,90,10,0.6)'; g.lineWidth = 0.006; g.stroke(); }
  // handles
  for (const sx of [-1, 1]) { g.beginPath(); g.arc(sx * (R + 0.02), yt + 0.03, 0.035, 0, TAU); g.strokeStyle = '#2a2c30'; g.lineWidth = 0.014; g.stroke(); }
  // paddle
  g.beginPath(); g.moveTo(0.05, yt + 0.01); g.lineTo(-0.2 + Math.sin(t) * 0.03, yt - 0.3); g.strokeStyle = OUTLINE; g.lineWidth = 0.035; g.lineCap = 'round'; g.stroke(); g.strokeStyle = '#a07a50'; g.lineWidth = 0.02; g.stroke();
  // green fumes
  for (let i = 0; i < 4; i++) { circ(g, -0.05 + i * 0.05 + Math.sin(i * 2 + t) * 0.03, yt - 0.12 - i * 0.09, 0.05 + i * 0.02); g.fillStyle = rgba(mix(col, '#e0f0c0', 0.5), 0.45 - i * 0.09); g.fill(); }
  ring(true);
  EMIT.push({ kind: 'pool', x: 0, y: 0, r: 0.9, col });
}

// Draws a tower whose ground centre is (x, y) in tile units.
export function paintTower(role: Role, g: G, x: number, y: number, opts: TowerOpts = {}) {
  const col = TRIM[role];
  g.save();
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.translate(x, y);
  switch (role) {
    case 'shooter': towerShooter(g, opts.aim ?? 0, col); break;
    case 'bombard': towerBombard(g, opts.aim ?? 0, col); break;
    case 'snare': towerSnare(g, opts.t ?? 0, col); break;
    case 'treasury': towerTreasury(g, col); break;
    case 'marksman': case 'storm': towerMarksman(g, opts.aim ?? 0, col); break;
    case 'rally': towerRally(g, opts.t ?? 0, col); break;
    case 'plague': towerPlague(g, opts.t ?? 0, col); break;
  }
  g.restore();
}
// height of each tower for its cast shadow
const T_H: Record<Role, number> = { shooter: 0.75, bombard: 1.0, snare: 0.55, treasury: 0.6, marksman: 0.95, rally: 1.0, plague: 0.4, storm: 0.95 };
const T_R: Record<Role, number> = { shooter: 0.34, bombard: 0.36, snare: 0.33, treasury: 0.36, marksman: 0.22, rally: 0.27, plague: 0.32, storm: 0.22 };
function towerObj(role: Role, x: number, y: number, opts: TowerOpts): Obj {
  return {
    y: y + 0.3,
    shadow: (g) => {
      if (role === 'treasury' || role === 'marksman' || role === 'rally') boxShadow(g, x - T_R[role], y - T_R[role], x + T_R[role], y + T_R[role], T_H[role]);
      else cylShadow(g, x, y, T_R[role], T_H[role]);
    },
    draw: (g) => paintTower(role, g, x, y, opts),
  };
}

// ================================================================= UNITS (the red team)
export type UType = 'foot' | 'rider' | 'dog' | 'brute' | 'shield' | 'cart' | 'banner';
export const UNIT_SCALE = 0.85;
const SKIN = ['#e8b890', '#c89068', '#a87050', '#f0c8a0'];
interface Unit { x: number; y: number; f: number; type: UType; ph: number; seed: number; hp?: number }

function legs(g: G, x: number, y: number, hip: number, ph: number, spread = 0.035, w = 0.026, col = '#4a3a2c') {
  g.lineCap = 'round';
  for (const s of [-1, 1]) {
    const sw = Math.sin(ph) * spread * s;
    g.beginPath(); g.moveTo(x + s * 0.015, y - hip); g.lineTo(x + sw + s * 0.012, y - 0.005);
    g.strokeStyle = OUTLINE; g.lineWidth = w + 0.012; g.stroke();
    g.strokeStyle = col; g.lineWidth = w; g.stroke();
  }
}
function head(g: G, x: number, y: number, r: number, skin: string, helm: string, f: number) {
  circ(g, x, y, r); fillOutline(g, hgrad(g, x - r, x + r, shade(skin, 1.05), shade(skin, 0.8)), 0.008);
  // helmet: a rounded cap with a red crest or a plain kettle hat
  g.beginPath(); g.arc(x, y - r * 0.1, r * 1.08, Math.PI * 1.05, Math.PI * 1.95); g.closePath();
  fillOutline(g, hgrad(g, x - r, x + r, shade(helm, 1.15), shade(helm, 0.7)), 0.008);
  circ(g, x + f * r * 0.45, y + r * 0.15, r * 0.14); g.fillStyle = '#2a1e18'; g.fill();
}
function tunic(g: G, x: number, y0: number, y1: number, w: number, col: string) {
  g.beginPath(); g.moveTo(x - w * 0.42, y0); g.lineTo(x + w * 0.42, y0); g.lineTo(x + w * 0.55, y1); g.lineTo(x - w * 0.55, y1); g.closePath();
  fillOutline(g, hgrad(g, x - w / 2, x + w / 2, shade(col, 1.12), shade(col, 0.72)), 0.009);
}
export function paintUnit(g: G, u: Unit) {
  const { x, y, f, ph } = u;
  const rnd = mulberry32(u.seed);
  const skin = SKIN[Math.floor(rnd() * SKIN.length)];
  const bob = Math.abs(Math.sin(ph)) * 0.012;
  g.save();
  g.translate(x, y); g.scale(UNIT_SCALE, UNIT_SCALE); g.translate(-x, -y);
  g.lineJoin = 'round';
  switch (u.type) {
    case 'foot': case 'banner': case 'shield': {
      legs(g, x, y, 0.1, ph);
      const yb = y - bob;
      tunic(g, x, yb - 0.24, yb - 0.09, 0.11, RED);
      g.beginPath(); g.moveTo(x - 0.05, yb - 0.12); g.lineTo(x + 0.05, yb - 0.12); g.strokeStyle = '#4a3020'; g.lineWidth = 0.014; g.stroke();
      head(g, x, yb - 0.285, 0.042, skin, '#9a9ea8', f);
      if (u.type === 'foot') {
        // spear held up, slanting forward
        g.beginPath(); g.moveTo(x - f * 0.03, yb - 0.08); g.lineTo(x + f * 0.07, yb - 0.44); g.strokeStyle = OUTLINE; g.lineWidth = 0.022; g.stroke(); g.strokeStyle = '#8a6440'; g.lineWidth = 0.012; g.stroke();
        poly(g, [x + f * 0.07, yb - 0.44, x + f * 0.085, yb - 0.5, x + f * 0.055, yb - 0.44]); fillOutline(g, '#d0d4dc', 0.006);
        circ(g, x + f * 0.045, yb - 0.17, 0.018); fillOutline(g, skin, 0.006);
      } else if (u.type === 'banner') {
        g.beginPath(); g.moveTo(x - f * 0.02, yb - 0.06); g.lineTo(x - f * 0.02, yb - 0.6); g.strokeStyle = OUTLINE; g.lineWidth = 0.022; g.stroke(); g.strokeStyle = '#8a6440'; g.lineWidth = 0.012; g.stroke();
        const bx = x - f * 0.02, by = yb - 0.58;
        poly(g, [bx, by, bx - f * 0.2, by + 0.02, bx - f * 0.17, by + 0.08, bx - f * 0.2, by + 0.14, bx, by + 0.15]);
        fillOutline(g, hgrad(g, bx - 0.2, bx + 0.2, RED_L, RED_D), 0.008);
        circ(g, bx - f * 0.09, by + 0.075, 0.03); g.fillStyle = '#f0d890'; g.fill();
        EMIT.push({ kind: 'fire', x: bx, y: by - 0.02 });
      } else {
        // shield bearer: a tall red kite shield held in front
        const sx = x + f * 0.05, sy = yb - 0.2;
        g.beginPath(); g.moveTo(sx - 0.07, sy - 0.1); g.quadraticCurveTo(sx, sy - 0.14, sx + 0.07, sy - 0.1); g.lineTo(sx + 0.06, sy + 0.05); g.quadraticCurveTo(sx, sy + 0.17, sx - 0.06, sy + 0.05); g.closePath();
        fillOutline(g, hgrad(g, sx - 0.07, sx + 0.07, RED_L, RED_D), 0.01);
        g.beginPath(); g.moveTo(sx - 0.05, sy - 0.04); g.lineTo(sx, sy + 0.02); g.lineTo(sx + 0.05, sy - 0.04); g.strokeStyle = '#f0e8d0'; g.lineWidth = 0.016; g.stroke();
        circ(g, sx, sy - 0.08, 0.012); g.fillStyle = '#d8c070'; g.fill();
      }
      break;
    }
    case 'rider': {
      // horse in profile with a red caparison, rider with a lance
      const hy = y - 0.12 - bob;
      g.lineCap = 'round';
      for (const [lx, s] of [[-0.09, 1], [-0.06, -1], [0.07, -1], [0.1, 1]] as [number, number][]) {
        const sw = Math.sin(ph + s) * 0.04;
        g.beginPath(); g.moveTo(x + f * lx, hy + 0.02); g.lineTo(x + f * (lx + sw), y); g.strokeStyle = OUTLINE; g.lineWidth = 0.03; g.stroke(); g.strokeStyle = '#5a4030'; g.lineWidth = 0.018; g.stroke();
      }
      ell(g, x, hy, 0.14, 0.06); fillOutline(g, hgrad(g, x - 0.14, x + 0.14, '#8a6446', '#4a3020'), 0.01);
      // neck + head
      poly(g, [x + f * 0.09, hy - 0.03, x + f * 0.15, hy - 0.13, x + f * 0.21, hy - 0.11, x + f * 0.18, hy - 0.06, x + f * 0.13, hy + 0.02]);
      fillOutline(g, '#7a5638', 0.008);
      // tail
      g.beginPath(); g.moveTo(x - f * 0.13, hy - 0.01); g.quadraticCurveTo(x - f * 0.2, hy + 0.02, x - f * 0.18, hy + 0.08); g.strokeStyle = '#2a1e16'; g.lineWidth = 0.022; g.stroke();
      // caparison
      g.beginPath(); g.moveTo(x - 0.09, hy - 0.05); g.lineTo(x + 0.09, hy - 0.05); g.lineTo(x + 0.1, hy + 0.05); g.lineTo(x - 0.1, hy + 0.05); g.closePath(); fillOutline(g, hgrad(g, x - 0.1, x + 0.1, RED_L, RED_D), 0.008);
      // rider
      tunic(g, x - f * 0.01, hy - 0.2, hy - 0.05, 0.09, RED);
      head(g, x - f * 0.01, hy - 0.24, 0.038, skin, '#a0a4ac', f);
      g.beginPath(); g.moveTo(x - f * 0.08, hy - 0.08); g.lineTo(x + f * 0.3, hy - 0.22); g.strokeStyle = OUTLINE; g.lineWidth = 0.022; g.stroke(); g.strokeStyle = '#c8a070'; g.lineWidth = 0.012; g.stroke();
      poly(g, [x + f * 0.3, hy - 0.22, x + f * 0.34, hy - 0.245, x + f * 0.29, hy - 0.205]); g.fillStyle = '#e0e4ec'; g.fill();
      break;
    }
    case 'dog': {
      const hy = y - 0.06 - bob;
      g.lineCap = 'round';
      for (const [lx, s] of [[-0.05, 1], [0.05, -1]] as [number, number][]) {
        const sw = Math.sin(ph + s) * 0.025;
        g.beginPath(); g.moveTo(x + f * lx, hy); g.lineTo(x + f * (lx + sw), y); g.strokeStyle = '#3a2a1e'; g.lineWidth = 0.016; g.stroke();
      }
      ell(g, x, hy, 0.075, 0.032); fillOutline(g, hgrad(g, x - 0.07, x + 0.07, '#8a7a6a', '#4a3e34'), 0.008);
      circ(g, x + f * 0.075, hy - 0.035, 0.03); fillOutline(g, '#7a6a5a', 0.007);
      poly(g, [x + f * 0.09, hy - 0.04, x + f * 0.13, hy - 0.03, x + f * 0.09, hy - 0.015]); g.fillStyle = '#6a5a4a'; g.fill();
      g.beginPath(); g.moveTo(x + f * 0.055, hy - 0.04); g.lineTo(x + f * 0.06, hy - 0.005); g.strokeStyle = RED; g.lineWidth = 0.014; g.stroke();
      g.beginPath(); g.moveTo(x - f * 0.07, hy - 0.01); g.lineTo(x - f * 0.11, hy - 0.06); g.strokeStyle = '#5a4a3a'; g.lineWidth = 0.01; g.stroke();
      break;
    }
    case 'brute': {
      // big armoured man-at-arms: mail and plates, red tabard, a great axe
      const S = 1.45;
      legs(g, x, y, 0.1 * S, ph * 0.7, 0.03, 0.036, '#3a3a40');
      const yb = y - bob;
      tunic(g, x, yb - 0.24 * S, yb - 0.09 * S, 0.15 * S, '#8a8e98');
      g.beginPath(); g.rect(x - 0.035 * S, yb - 0.24 * S, 0.07 * S, 0.17 * S); fillOutline(g, hgrad(g, x - 0.05, x + 0.05, RED_L, RED_D), 0.008);
      // pauldrons
      for (const s of [-1, 1]) { circ(g, x + s * 0.075 * S, yb - 0.225 * S, 0.035 * S); fillOutline(g, hgrad(g, x + s * 0.07 * S - 0.05, x + s * 0.07 * S + 0.05, '#c8ccd4', '#5a5e68'), 0.008); }
      // great helm (flat-topped bucket with eye slit)
      const hx = x, hy = yb - 0.29 * S;
      g.beginPath(); g.rect(hx - 0.045 * S, hy - 0.05 * S, 0.09 * S, 0.09 * S); fillOutline(g, hgrad(g, hx - 0.06, hx + 0.06, '#d0d4dc', '#5a5e68'), 0.009);
      g.fillStyle = '#1a1a1e'; g.fillRect(hx - 0.035 * S + f * 0.01, hy - 0.015 * S, 0.06 * S, 0.012 * S);
      g.fillStyle = RED; g.fillRect(hx - 0.005, hy - 0.08 * S, 0.01 * S, 0.035 * S);
      // axe
      const ax = x + f * 0.1 * S, ay = yb - 0.48 * S;
      g.beginPath(); g.moveTo(x + f * 0.05 * S, yb - 0.05 * S); g.lineTo(ax, ay); g.strokeStyle = OUTLINE; g.lineWidth = 0.028; g.stroke(); g.strokeStyle = '#7a5434'; g.lineWidth = 0.016; g.stroke();
      g.beginPath(); g.moveTo(ax, ay + 0.02); g.quadraticCurveTo(ax + f * 0.1, ay - 0.01, ax + f * 0.09, ay + 0.1); g.lineTo(ax - f * 0.005, ay + 0.08); g.closePath();
      fillOutline(g, hgrad(g, ax - 0.05, ax + 0.1, '#e8ecf4', '#7a7e88'), 0.008);
      break;
    }
    case 'cart': {
      // a raiders' handcart under a red canvas: when it breaks, the men inside spill out
      const cy = y - 0.1;
      ell(g, x, y - 0.005, 0.18, 0.04); g.fillStyle = 'rgba(0,0,0,0.0)'; g.fill();
      g.beginPath(); g.moveTo(x - 0.17, cy); g.lineTo(x + 0.17, cy); g.lineTo(x + 0.16, cy + 0.06); g.lineTo(x - 0.16, cy + 0.06); g.closePath(); fillOutline(g, '#7a5634', 0.009);
      g.beginPath(); g.moveTo(x - 0.17, cy); g.bezierCurveTo(x - 0.17, cy - 0.2, x + 0.17, cy - 0.2, x + 0.17, cy); g.closePath();
      fillOutline(g, hgrad(g, x - 0.17, x + 0.17, RED_L, RED_D), 0.01);
      for (const k of [-0.08, 0, 0.08]) { g.beginPath(); g.moveTo(x + k, cy - 0.145 + Math.abs(k) * 0.4); g.lineTo(x + k * 1.6, cy); g.strokeStyle = 'rgba(60,10,10,0.45)'; g.lineWidth = 0.008; g.stroke(); }
      // helmets peeking out of the back
      for (const k of [-0.05, 0.03]) { g.beginPath(); g.arc(x - f * 0.14 + k * 0.6, cy - 0.04, 0.03, Math.PI, 0); fillOutline(g, '#9a9ea8', 0.006); }
      circ(g, x + f * 0.02, cy + 0.06, 0.055); fillOutline(g, '#5a4030', 0.009);
      circ(g, x + f * 0.02, cy + 0.06, 0.02); g.fillStyle = '#3a2a1c'; g.fill();
      // the man pulling it
      const px = x + f * 0.24;
      legs(g, px, y, 0.1, ph);
      tunic(g, px, y - bob - 0.24, y - bob - 0.09, 0.1, RED);
      head(g, px, y - bob - 0.285, 0.04, skin, '#9a9ea8', f);
      g.beginPath(); g.moveTo(px - f * 0.03, y - 0.15); g.lineTo(x + f * 0.15, cy + 0.02); g.strokeStyle = '#5a4030'; g.lineWidth = 0.014; g.stroke();
      break;
    }
  }
  g.restore();
  if (u.hp !== undefined) {
    const top = u.type === 'brute' ? 0.78 : u.type === 'rider' ? 0.5 : 0.42;
    g.fillStyle = 'rgba(20,10,10,0.85)'; g.fillRect(x - 0.12, y - top - 0.02, 0.24, 0.04);
    g.fillStyle = u.hp > 0.5 ? '#e0c040' : '#e04030'; g.fillRect(x - 0.11, y - top - 0.01, 0.22 * u.hp, 0.02);
  }
}
function unitShadow(g: G, u: Unit) {
  const w = u.type === 'rider' ? 0.16 : u.type === 'brute' ? 0.11 : u.type === 'cart' ? 0.22 : u.type === 'dog' ? 0.08 : 0.07;
  const h = u.type === 'brute' ? 0.55 : u.type === 'rider' ? 0.4 : u.type === 'dog' ? 0.1 : 0.32;
  ell(g, u.x + h * SUN_X * 0.5 + (u.type === 'cart' ? u.f * 0.05 : 0), u.y + h * SUN_Y * 0.3, w + h * 0.15, w * 0.45);
  g.fill();
}

// ================================================================= BOSS: Siege Tower
export const BOSS_SCALE = 0.82;
export interface BossOpts { hp?: number; f?: number; scale?: number }
export function paintBoss(g: G, x: number, y: number, o: BossOpts = {}) {
  const f = o.f ?? -1; // travel direction (-1 = west)
  const sc = o.scale ?? 1;
  g.save(); g.translate(x, y); g.scale(sc, sc);
  g.lineJoin = 'round'; g.lineCap = 'round';
  const L = 0.56, Dp = 0.38, H = 1.55; // half length, half depth, height
  const Lt = 0.4, Dt = 0.26;          // top half sizes (tapered)
  const yFront = Dp, yTopF = Dt - H * K, yTopB = -Dt - H * K;
  // back wheels peeking out
  for (const wx of [-0.36, 0.04, 0.4]) { circ(g, wx, -Dp - 0.12 * K + 0.03, 0.15); fillOutline(g, '#3a2a1e'); }
  // west and east sloped side faces (west lit by the sun)
  poly(g, [-L, yFront, -L, -Dp - 0.05, -Lt, yTopB, -Lt, yTopF]); fillOutline(g, vgrad(g, yTopB, yFront, '#8a6a4c', '#6a4a32'));
  poly(g, [L, yFront, L, -Dp - 0.05, Lt, yTopB, Lt, yTopF]); fillOutline(g, vgrad(g, yTopB, yFront, '#4a3020', '#2e1e14'));
  // front (south) face: hide-covered, stitched, tapering
  poly(g, [-L, yFront, L, yFront, Lt, yTopF, -Lt, yTopF]);
  g.save(); g.clip();
  g.fillStyle = hgrad(g, -L, L, '#a07a56', '#5e4028'); g.fillRect(-L, yTopF, L * 2, yFront - yTopF);
  const rnd = mulberry32(404);
  // hide panels
  for (let row = 0; row < 5; row++) for (let col = 0; col < 4; col++) {
    const px = -L + (col + 0.5 + (row % 2) * 0.3) * (L * 2 / 4), py = yTopF + (row + 0.5) * ((yFront - yTopF) / 5);
    blob(g, rnd, px, py, 0.17, 0.13, 7, 0.35);
    g.fillStyle = `rgba(${rnd() < 0.5 ? '60,36,20,0.35' : '200,160,110,0.18'})`; g.fill();
    g.setLineDash([0.02, 0.016]); g.strokeStyle = 'rgba(40,24,14,0.7)'; g.lineWidth = 0.008; g.stroke(); g.setLineDash([]);
  }
  // timber frame beams across
  for (const t of [0.25, 0.5, 0.75]) {
    const yy = yTopF + (yFront - yTopF) * t, hw = Lt + (L - Lt) * t;
    g.beginPath(); g.rect(-hw, yy - 0.02, hw * 2, 0.04); fillOutline(g, '#5a3c24', 0.008);
  }
  // red raider paint: a jagged stripe and a sun-wheel daub (an original mark)
  g.beginPath(); g.moveTo(-0.3, yTopF + 0.15); for (let i = 0; i <= 6; i++) g.lineTo(-0.3 + i * 0.1, yTopF + 0.15 + (i % 2) * 0.06); g.strokeStyle = RED; g.lineWidth = 0.03; g.stroke();
  circ(g, 0, yTopF + 0.55, 0.11); g.strokeStyle = RED; g.lineWidth = 0.03; g.stroke();
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.beginPath(); g.moveTo(Math.cos(a) * 0.03, yTopF + 0.55 + Math.sin(a) * 0.03); g.lineTo(Math.cos(a) * 0.11, yTopF + 0.55 + Math.sin(a) * 0.11); g.stroke(); }
  // arrow slits
  for (const [sx, t] of [[-0.25, 0.37], [0.25, 0.37], [-0.3, 0.62], [0.3, 0.62]] as [number, number][]) {
    const yy = yTopF + (yFront - yTopF) * t;
    g.beginPath(); g.rect(sx - 0.014, yy - 0.05, 0.028, 0.1); g.fillStyle = '#140c08'; g.fill();
    EMIT.push({ kind: 'win', x: x + (sx - 0.014) * sc, y: y + (yy - 0.05) * sc, w: 0.028 * sc, h: 0.1 * sc });
  }
  g.restore();
  poly(g, [-L, yFront, L, yFront, Lt, yTopF, -Lt, yTopF]); g.strokeStyle = OUTLINE; g.lineWidth = 0.014; g.stroke();
  // top platform with parapet and the raiders crowding it
  poly(g, [-Lt, yTopB, Lt, yTopB, Lt, yTopF, -Lt, yTopF]); fillOutline(g, '#8a6a48');
  for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(60,40,24,0.5)'; g.fillRect(-Lt + i * (Lt * 2 / 6), yTopB, 0.006, Dt * 2); }
  for (const [cx, cz] of [[-0.25, -0.12], [-0.05, -0.15], [0.15, -0.1], [-0.15, 0.05], [0.08, 0.06], [0.26, 0.02]] as [number, number][]) {
    paintUnit(g, { x: cx, y: cz - H * K + 0.04, f, type: 'foot', ph: cx * 9, seed: Math.floor(cx * 100 + 50) });
  }
  // parapet front with merlons
  box(g, -Lt, yTopF - 0.05, Lt, yTopF, 0.09, '#9a7a56', '#6a4e34', H, 0.008);
  for (let i = 0; i < 6; i++) box(g, -Lt + i * (Lt * 2 / 5.6), yTopF - 0.05, -Lt + i * (Lt * 2 / 5.6) + 0.07, yTopF, 0.08, '#9a7a56', '#6a4e34', H + 0.09, 0.006);
  // big war banner of the red team
  const bx = -f * (Lt - 0.05), by = yTopB;
  g.beginPath(); g.moveTo(bx, by); g.lineTo(bx, by - 0.55); g.strokeStyle = '#3a2a1c'; g.lineWidth = 0.02; g.stroke();
  poly(g, [bx, by - 0.55, bx - f * 0.34, by - 0.52, bx - f * 0.28, by - 0.43, bx - f * 0.34, by - 0.34, bx, by - 0.33]);
  fillOutline(g, hgrad(g, bx - 0.3, bx + 0.3, RED_L, RED_D), 0.01);
  circ(g, bx - f * 0.14, by - 0.44, 0.05); g.strokeStyle = '#f0d890'; g.lineWidth = 0.014; g.stroke();
  // drawbridge ramp raised against the leading face, with chains
  const rx = f * (L + 0.02);
  poly(g, [rx, yFront - 0.12, rx + f * 0.07, yFront - 0.08, rx + f * 0.12, yFront - 0.95, rx + f * 0.05, yFront - 0.98]);
  fillOutline(g, hgrad(g, rx - 0.1, rx + 0.1, '#9a7650', '#6a4c30'), 0.01);
  for (let k = 1; k < 6; k++) { const t = k / 6; g.beginPath(); g.moveTo(rx + f * 0.07 * (1 - t) + f * 0.05 * t, yFront - 0.1 - t * 0.85); g.lineTo(rx + f * 0.12 * t + f * 0.0 * (1 - t), yFront - 0.1 - t * 0.85); g.strokeStyle = 'rgba(40,24,14,0.6)'; g.lineWidth = 0.008; g.stroke(); }
  g.setLineDash([0.02, 0.012]); g.beginPath(); g.moveTo(rx + f * 0.1, yFront - 0.9); g.lineTo(f * Lt, yTopF + 0.02); g.strokeStyle = '#6a6a70'; g.lineWidth = 0.012; g.stroke(); g.setLineDash([]);
  // front wheels: big solid wooden discs with iron rims
  for (const wx of [-0.38, 0.02, 0.42]) {
    const wy = yFront - 0.06;
    circ(g, wx, wy, 0.17); fillOutline(g, hgrad(g, wx - 0.17, wx + 0.17, '#8a6444', '#4a3020'), 0.012);
    circ(g, wx, wy, 0.17); g.strokeStyle = '#5a5e68'; g.lineWidth = 0.022; g.stroke();
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI + 0.3; g.beginPath(); g.moveTo(wx + Math.cos(a) * 0.15, wy + Math.sin(a) * 0.15); g.lineTo(wx - Math.cos(a) * 0.15, wy - Math.sin(a) * 0.15); g.strokeStyle = 'rgba(40,24,14,0.55)'; g.lineWidth = 0.01; g.stroke(); }
    circ(g, wx, wy, 0.035); fillOutline(g, '#6a6e78', 0.006);
  }
  // health bar above
  const hp = o.hp ?? 0.64;
  const hy = yTopB - 0.75;
  g.fillStyle = 'rgba(20,10,10,0.85)'; rr(g, -0.5, hy, 1.0, 0.08, 0.02); g.fill();
  g.fillStyle = vgrad(g, hy, hy + 0.08, '#ff6a4a', '#c0201a'); rr(g, -0.48, hy + 0.015, 0.96 * hp, 0.05, 0.015); g.fill();
  g.strokeStyle = 'rgba(255,240,220,0.8)'; g.lineWidth = 0.008; rr(g, -0.5, hy, 1.0, 0.08, 0.02); g.stroke();
  g.restore();
}
function bossShadow(g: G, x: number, y: number, sc = 1) {
  boxShadow(g, x - 0.56 * sc, y - 0.38 * sc, x + 0.56 * sc, y + 0.38 * sc, 1.55 * sc);
}

// ================================================================= EFFECTS (in the air, drawn last)
function floatText(g: G, x: number, y: number, txt: string, col: string, size = 0.2) {
  g.save();
  g.font = `bold ${size}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = size * 0.22; g.strokeStyle = 'rgba(20,14,10,0.9)'; g.lineJoin = 'round';
  g.strokeText(txt, x, y); g.fillStyle = col; g.fillText(txt, x, y);
  g.restore();
}
function boltInAir(g: G, x0: number, y0: number, x1: number, y1: number, z: number, col: string, len = 0.22) {
  const a = Math.atan2(y1 - y0, x1 - x0);
  const sx = x1 + z * SUN_X, sy = y1 + z * SUN_Y; // shadow on the ground
  g.save(); g.translate(sx, sy); g.rotate(a); g.fillStyle = 'rgba(30,30,10,0.3)'; g.fillRect(-len, -0.01, len, 0.02); g.restore();
  const px = x1, py = y1 - z * K;
  g.save(); g.translate(px, py); g.rotate(a);
  // motion streak
  const gr = g.createLinearGradient(-len * 2.2, 0, 0, 0); gr.addColorStop(0, rgba('#ffffff', 0)); gr.addColorStop(1, rgba('#ffffff', 0.6));
  g.fillStyle = gr; g.fillRect(-len * 2.2, -0.012, len * 2.2, 0.024);
  g.beginPath(); g.moveTo(-len, 0); g.lineTo(0, 0); g.strokeStyle = OUTLINE; g.lineWidth = 0.024; g.stroke(); g.strokeStyle = '#8a643e'; g.lineWidth = 0.012; g.stroke();
  poly(g, [0.04, 0, -0.005, -0.018, -0.005, 0.018]); fillOutline(g, '#d8dce4', 0.005);
  poly(g, [-len, 0, -len + 0.06, -0.03, -len + 0.06, 0.03]); g.fillStyle = col; g.fill();
  g.restore();
}
function dustBurst(g: G, x: number, y: number, s: number, seed: number, flash = true) {
  const rnd = mulberry32(seed);
  ell(g, x, y + 0.02, 0.45 * s, 0.2 * s); g.fillStyle = 'rgba(70,50,30,0.35)'; g.fill();
  if (flash) { g.save(); g.globalCompositeOperation = 'lighter'; radial(g, x, y - 0.12 * s, 0.45 * s, '#ffb040', 0.7); g.restore(); }
  const puffs: [number, number, number][] = [];
  for (let i = 0; i < 14; i++) { const a = rnd() * TAU, d = rnd() * 0.3 * s; puffs.push([x + Math.cos(a) * d, y - 0.12 * s + Math.sin(a) * d * 0.6 - rnd() * 0.15 * s, (0.08 + rnd() * 0.1) * s]); }
  puffs.sort((p, q) => p[1] - q[1]);
  for (const [px, py, r] of puffs) {
    circ(g, px, py, r);
    const gr = g.createRadialGradient(px - r * 0.4, py - r * 0.4, 0, px, py, r);
    gr.addColorStop(0, '#f0e4cc'); gr.addColorStop(0.6, '#c0aa88'); gr.addColorStop(1, '#8a7660');
    g.fillStyle = gr; g.fill();
  }
  if (flash) { for (let i = 0; i < 4; i++) { const a = rnd() * TAU; circ(g, x + Math.cos(a) * 0.08 * s, y - 0.15 * s + Math.sin(a) * 0.05 * s, 0.06 * s); g.fillStyle = i % 2 ? '#ffe080' : '#ff9a30'; g.fill(); } }
  // debris chunks flying
  for (let i = 0; i < 9; i++) { const a = -Math.PI * rnd(); const d = (0.3 + rnd() * 0.35) * s; g.fillStyle = shade('#a09888', 0.6 + rnd() * 0.5); g.fillRect(x + Math.cos(a) * d, y - 0.1 * s + Math.sin(a) * d * 0.9, 0.035 * s, 0.03 * s); }
}

// ================================================================= BOARD
function unitsOnLane(path: Path, rnd: () => number, bossD: number, endD: number): Unit[] {
  const out: Unit[] = [];
  const pt = { x: 0, y: 0, hx: 1, hy: 0 };
  const pick = (): UType => {
    const r = rnd();
    return r < 0.55 ? 'foot' : r < 0.67 ? 'rider' : r < 0.77 ? 'dog' : r < 0.86 ? 'shield' : r < 0.93 ? 'brute' : r < 0.97 ? 'banner' : 'cart';
  };
  const clumps: [number, number, number][] = [
    [1.4, 3.6, 18], [4.0, 8.8, 34], [9.4, 12.6, 24], [12.9, bossD - 1.0, 12], [bossD + 0.9, 23.6, 26], [24.3, 28.6, 30], [29.5, 33.0, 20], [33.6, endD, 16],
  ];
  let seed = 1;
  for (const [a, b, n] of clumps) {
    for (let i = 0; i < n; i++) {
      const d = a + rnd() * (b - a);
      const type = pick();
      path.at(d, (rnd() - 0.5) * 0.62, pt);
      const f = Math.abs(pt.hx) > 0.3 ? Math.sign(pt.hx) : (rnd() < 0.5 ? -1 : 1);
      const u: Unit = { x: pt.x, y: pt.y, f, type, ph: rnd() * TAU, seed: seed++ };
      if ((type === 'brute' || type === 'shield' || type === 'rider') && rnd() < 0.45) u.hp = 0.3 + rnd() * 0.6;
      out.push(u);
    }
  }
  return out;
}

interface BoardBuild { objs: Obj[]; air: (g: G) => void; ground: (g: G) => void; towers: [Role, number, number][]; kx: number; ky: number; gx: number; bossX: number; bossY: number }

function buildBoard(path: Path): BoardBuild {
  const rnd = mulberry32(0x7e5);
  const objs: Obj[] = [];
  const gx = path.px[0];
  const kx = path.px[path.n - 1];
  const ky = ROWS - 0.95; // keep gatehouse ground centre

  const ground = (g: G) => {
    const s: Scene = { g, path, x0: 0, y0: 0, x1: COLS, y1: ROWS };
    paintGrass(s, 11);
    const r2 = mulberry32(21);
    // packed earth plots and cobbled yards around where things stand and along the road
    for (const [x, y, rx, ry] of [[3.6, 3.9, 1.6, 0.7], [4.5, 6.9, 1.4, 0.6], [4.5, 9.9, 1.6, 0.7], [4.2, 1.0, 1.4, 0.55], [8.0, 0.95, 1.6, 0.5], [1.0, 9.9, 0.7, 0.6], [6.8, 12.6, 1.0, 0.6]] as number[][]) dirtPatch(g, r2, x, y, rx, ry);
    for (const [x, y, rx, ry] of [[4.1, 1.1, 1.0, 0.45], [4.5, 7.3, 0.6, 0.4], [9.4, 7.4, 0.5, 0.5], [2.4, 12.4, 0.6, 0.4]] as number[][]) yardPatch(g, r2, x, y, rx, ry);
    // pond with reeds between the road and the cauldron
    {
      const pr = mulberry32(5);
      blob(g, pr, 7.5, 10.1, 0.42, 0.78, 10, 0.18); g.fillStyle = '#6a5a3a'; g.fill();
      blob(g, mulberry32(5), 7.5, 10.1, 0.36, 0.7, 10, 0.18);
      const wg = g.createLinearGradient(7.1, 9.4, 7.9, 10.8); wg.addColorStop(0, '#8ab8d0'); wg.addColorStop(0.5, '#4a7a9a'); wg.addColorStop(1, '#3a6280');
      g.fillStyle = wg; g.fill();
      g.strokeStyle = 'rgba(240,250,255,0.5)'; g.lineWidth = 0.012;
      for (const [a, b] of [[7.3, 9.7], [7.55, 10.2], [7.35, 10.55]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(a + 0.18, b); g.stroke(); }
    }
    // vegetable gardens
    garden(g, 7.1, 3.1, 0.8, 0.85, 1);
    garden(g, 1.6, 11.15, 1.0, 0.7, 3);
    garden(g, 0.25, 3.2, 0.6, 0.9, 4);
    paintRoad(s, 31);
    // tower pads and role rings
    for (const [role, c, r] of PLACEMENTS) { towerPad(g, c + 0.5, r + 0.5); paintRoleRing(g, c + 0.5, r + 0.5, role); }
    // caltrops strewn on the road by the snares, the plague pool
    const pt = { x: 0, y: 0, hx: 1, hy: 0 };
    const cr = mulberry32(55);
    for (const [d0, d1] of [[10.2, 12.2], [32.2, 34.4]]) for (let i = 0; i < 18; i++) { path.at(d0 + cr() * (d1 - d0), (cr() - 0.5) * 0.8, pt); caltropShape(g, pt.x, pt.y, 0.035, cr() * TAU, '#b4c4d4'); }
    path.at(30.0, 0, pt);
    blob(g, mulberry32(66), pt.x, pt.y, 0.5, 0.34, 10, 0.3); g.fillStyle = rgba('#6aa020', 0.75); g.fill();
    blob(g, mulberry32(66), pt.x, pt.y, 0.38, 0.24, 10, 0.3); g.fillStyle = rgba('#b8f060', 0.6); g.fill();
    EMIT.push({ kind: 'pool', x: pt.x, y: pt.y, r: 0.8, col: ROLE_COLOR.plague });
    // warm light pouring from the keep onto the road
    g.save(); g.globalCompositeOperation = 'soft-light'; radial(g, kx, ky - 0.6, 1.4, '#ffc060', 0.6); g.restore();
  };

  // ---------- town wall with gate (top) ----------
  objs.push(wallObj(-0.2, gx - 0.6, 0.0, 0.34, 0.62));
  objs.push(wallObj(gx + 0.6, COLS + 0.2, 0.0, 0.34, 0.62));
  objs.push({
    y: 0.42,
    shadow: (g) => boxShadow(g, gx - 0.6, -0.1, gx + 0.6, 0.42, 0.85),
    draw: (g) => {
      // gatehouse: front with an arch and a half-raised portcullis; the road runs out through it
      const x0 = gx - 0.6, x1 = gx + 0.6, y1 = 0.42, H = 0.85;
      box(g, x0, -0.1, x1, y1, H, '#b8ae9c', '#a29886');
      g.save(); g.beginPath(); g.rect(x0, y1 - H * K, x1 - x0, H * K); g.clip();
      g.strokeStyle = 'rgba(50,40,30,0.3)'; g.lineWidth = 0.007;
      for (let z = 0.08, k = 0; z < H; z += 0.08, k++) { g.beginPath(); g.moveTo(x0, y1 - z * K); g.lineTo(x1, y1 - z * K); g.stroke(); for (let x = x0 + (k % 2) * 0.09; x < x1; x += 0.18) { g.beginPath(); g.moveTo(x, y1 - z * K); g.lineTo(x, y1 - (z - 0.08) * K); g.stroke(); } }
      g.restore();
      const aw = 0.36, ah = 0.42;
      g.beginPath(); g.moveTo(gx - aw, y1); g.lineTo(gx - aw, y1 - ah + aw * 0.4); g.quadraticCurveTo(gx, y1 - ah - aw * 0.5, gx + aw, y1 - ah + aw * 0.4); g.lineTo(gx + aw, y1); g.closePath();
      g.fillStyle = vgrad(g, y1 - ah, y1, '#1a1410', '#4a3a2c'); g.fill(); g.strokeStyle = OUTLINE; g.lineWidth = 0.012; g.stroke();
      // portcullis, half raised
      g.save(); g.clip();
      g.strokeStyle = '#2a2a30'; g.lineWidth = 0.022;
      g.beginPath();
      for (let k = -3; k <= 3; k++) { g.moveTo(gx + k * 0.1, y1 - ah - 0.2); g.lineTo(gx + k * 0.1, y1 - 0.2); }
      for (const z of [0.25, 0.32, 0.39]) { g.moveTo(gx - aw, y1 - z - 0.05); g.lineTo(gx + aw, y1 - z - 0.05); }
      g.stroke();
      for (let k = -3; k <= 3; k++) { poly(g, [gx + k * 0.1 - 0.015, y1 - 0.2, gx + k * 0.1 + 0.015, y1 - 0.2, gx + k * 0.1, y1 - 0.15]); g.fillStyle = '#6a6e78'; g.fill(); }
      g.restore();
      // voussoirs
      g.beginPath(); g.moveTo(gx - aw, y1 - ah + aw * 0.4); g.quadraticCurveTo(gx, y1 - ah - aw * 0.5, gx + aw, y1 - ah + aw * 0.4); g.strokeStyle = '#d0c6b2'; g.lineWidth = 0.04; g.stroke();
      crenels(g, x0, x1, y1, -0.1, H, '#c8bea8', '#a89e8c');
      EMIT.push({ kind: 'lamp', x: gx - aw - 0.06, y: y1 - 0.35 }, { kind: 'lamp', x: gx + aw + 0.06, y: y1 - 0.35 });
    },
  });
  objs.push(roundTowerObj(gx - 0.95, 0.3, 0.38, 1.0, '#7a8698', 51));
  objs.push(roundTowerObj(gx + 0.95, 0.3, 0.38, 1.0, '#7a8698', 52));
  // side walls
  objs.push(sideWallObj(-0.2, 0.14, 0.34, ROWS + 0.2, 0.55));
  objs.push(sideWallObj(COLS - 0.14, COLS + 0.2, 0.34, ROWS + 0.2, 0.55));

  // ---------- houses ----------
  const houses: House[] = [
    { x: 5.7, y: 0.5, w: 1.3, d: 0.65, h: 0.42, kind: 'thatch', chimney: true, seed: 1, door: 0.3 },
    { x: 7.15, y: 0.45, w: 1.1, d: 0.75, h: 0.48, kind: 'tile', ridgeNS: true, seed: 2, door: 0.5 },
    { x: 8.4, y: 0.5, w: 1.35, d: 0.95, h: 0.5, kind: 'slate', chimney: true, seed: 3, door: 0.6 },
    { x: 9.18, y: 2.3, w: 0.66, d: 0.85, h: 0.42, kind: 'thatch', ridgeNS: true, seed: 4 },
    { x: 9.18, y: 3.55, w: 0.66, d: 1.0, h: 0.45, kind: 'tile', ridgeNS: true, seed: 5, door: 0.5 },
    { x: 0.2, y: 5.9, w: 0.72, d: 0.85, h: 0.42, kind: 'tile', ridgeNS: true, seed: 6, door: 0.5 },
    { x: 9.18, y: 8.6, w: 0.66, d: 1.1, h: 0.46, kind: 'slate', ridgeNS: true, seed: 8, door: 0.5 },
    { x: 0.2, y: 9.15, w: 1.25, d: 0.7, h: 0.42, kind: 'thatch', chimney: true, seed: 9, door: 0.6 },
    { x: 0.2, y: 12.5, w: 1.75, d: 0.9, h: 0.46, kind: 'thatch', chimney: true, seed: 11, door: 0.45 },
    { x: 6.25, y: 12.45, w: 1.3, d: 0.9, h: 0.5, kind: 'slate', ridgeNS: true, seed: 12, door: 0.5 },
    { x: 7.7, y: 12.25, w: 2.1, d: 0.8, h: 0.46, kind: 'tile', chimney: true, seed: 13, door: 0.3 },
    { x: 7.7, y: 13.25, w: 2.1, d: 0.7, h: 0.4, kind: 'thatch', seed: 14 },
  ];
  for (const hs of houses) objs.push(houseObj(hs));

  // ---------- trees, rocks, props ----------
  for (const [x, y, s, sd] of [[0.5, 1.55, 0.9, 1], [0.45, 4.9, 0.75, 2], [9.5, 5.85, 0.8, 3], [0.5, 8.0, 0.85, 4], [9.45, 11.5, 0.9, 5], [1.25, 12.25, 0.7, 6], [2.55, 1.45, 0.6, 7], [9.55, 2.0, 0.55, 8]] as number[][]) objs.push(tree(x, y, s, sd));
  for (const [x, y, s, sd] of [[0.45, 10.75, 1, 1], [2.3, 4.6, 0.7, 2], [7.7, 6.4, 0.8, 3], [5.5, 13.6, 0.9, 4], [3.0, 13.6, 0.8, 5]] as number[][]) objs.push(rock(x, y, s, sd));
  objs.push(well(4.5, 7.45));
  objs.push(stall(3.05, 0.75, 0.62, '#3e6cb0', 21), stall(3.9, 0.7, 0.62, '#6a4a90', 22), stall(4.75, 0.78, 0.58, '#2a8a7a', 23), stall(3.35, 1.45, 0.6, '#c09030', 24));
  objs.push(barrel(5.35, 3.4), barrel(5.52, 3.5, 0.9), barrel(5.42, 3.68), barrel(0.6, 10.25), barrel(3.55, 10.55), barrel(3.72, 10.68, 0.9), barrel(4.75, 4.55), crate(4.45, 4.45), crate(2.45, 7.55), crate(2.65, 7.7, 0.8), crate(7.55, 7.4), crate(5.3, 1.55), crate(9.3, 6.75, 0.8));
  objs.push(hayCart(7.45, 6.5, 1, 7), hayCart(1.35, 10.6, -1, 8));
  objs.push(fence(7.05, 3.98, 7.95, 3.98), fence(1.55, 11.9, 2.65, 11.9), fence(0.2, 4.15, 0.9, 4.15));

  // ---------- castle keep gatehouse (bottom) ----------
  objs.push(roundTowerObj(kx - 1.12, ky + 0.15, 0.46, 1.15, null, 61, '#3a5ab8'));
  objs.push(roundTowerObj(kx + 1.12, ky + 0.15, 0.46, 1.15, null, 62, '#3a5ab8'));
  objs.push({
    y: ky + 0.6,
    shadow: (g) => boxShadow(g, kx - 0.8, ky - 0.3, kx + 0.8, ky + 0.6, 0.95),
    draw: (g) => {
      const x0 = kx - 0.8, x1 = kx + 0.8, y0 = ky - 0.3, y1 = ky + 0.6, H = 0.95;
      box(g, x0, y0, x1, y1, H, '#b4aa98', '#a49a88');
      g.save(); g.beginPath(); g.rect(x0, y1 - H * K, x1 - x0, H * K); g.clip();
      g.strokeStyle = 'rgba(50,40,30,0.3)'; g.lineWidth = 0.007;
      for (let z = 0.08, k = 0; z < H; z += 0.08, k++) { g.beginPath(); g.moveTo(x0, y1 - z * K); g.lineTo(x1, y1 - z * K); g.stroke(); for (let x = x0 + (k % 2) * 0.09; x < x1; x += 0.18) { g.beginPath(); g.moveTo(x, y1 - z * K); g.lineTo(x, y1 - (z - 0.08) * K); g.stroke(); } }
      g.restore();
      // inner courtyard on the top: the keep's hearth fire the swarm wants
      const ty0 = y0 - H * K, ty1 = y1 - H * K;
      g.beginPath(); g.rect(x0 + 0.12, ty0 + 0.1, x1 - x0 - 0.24, ty1 - ty0 - 0.2); fillOutline(g, '#8a7a64', 0.008);
      // the road disappears under the gate: dark passage mouth on the north edge, warm-lit
      g.beginPath(); g.rect(kx - 0.36, ty0 - 0.0, 0.72, 0.16); g.fillStyle = vgrad(g, ty0, ty0 + 0.16, '#ffcf80', '#a0502a'); g.fill(); g.strokeStyle = OUTLINE; g.lineWidth = 0.01; g.stroke();
      // braziers either side
      for (const bx of [kx - 0.5, kx + 0.5]) {
        const by = ty0 + 0.3;
        g.beginPath(); g.moveTo(bx - 0.06, by); g.lineTo(bx + 0.06, by); g.lineTo(bx + 0.035, by + 0.08); g.lineTo(bx - 0.035, by + 0.08); g.closePath(); fillOutline(g, '#4a4a50', 0.008);
        g.beginPath(); g.moveTo(bx - 0.05, by); g.quadraticCurveTo(bx - 0.04, by - 0.08, bx, by - 0.16); g.quadraticCurveTo(bx + 0.04, by - 0.08, bx + 0.05, by); g.closePath();
        g.fillStyle = vgrad(g, by - 0.16, by, '#fff0a0', '#ff7a20'); g.fill();
        EMIT.push({ kind: 'fire', x: bx, y: by - 0.06 });
      }
      crenels(g, x0, x1, y1, y0, H, '#c8bea8', '#a89e8c');
      // blue and silver banners hung on the front, flanking a lit window
      for (const bx of [kx - 0.45, kx + 0.45]) {
        const by = y1 - H * K + 0.08;
        poly(g, [bx - 0.12, by, bx + 0.12, by, bx + 0.12, by + 0.42, bx, by + 0.34, bx - 0.12, by + 0.42]);
        fillOutline(g, hgrad(g, bx - 0.12, bx + 0.12, '#5a7ae0', '#2a3e98'), 0.01);
        g.fillStyle = '#e8ecf6'; g.fillRect(bx - 0.04, by + 0.1, 0.08, 0.1); for (const q of [-0.04, -0.008, 0.024]) g.fillRect(bx + q, by + 0.07, 0.018, 0.03);
        g.beginPath(); g.rect(bx - 0.14, by - 0.015, 0.28, 0.025); fillOutline(g, '#c8b070', 0.006);
      }
      g.beginPath(); g.moveTo(kx - 0.07, y1 - 0.38); g.lineTo(kx - 0.07, y1 - 0.5); g.arc(kx, y1 - 0.5, 0.07, Math.PI, 0); g.lineTo(kx + 0.07, y1 - 0.38); g.closePath(); fillOutline(g, '#2a2420', 0.008);
      EMIT.push({ kind: 'win', x: kx - 0.07, y: y1 - 0.57, w: 0.14, h: 0.19 });
    },
  });

  // ---------- towers ----------
  const pt = { x: 0, y: 0, hx: 1, hy: 0 };
  const targets: Record<string, number> = { '2,3': 4.2, '6,7': 26.0, '4,3': 13.2, '3,9': 26.6, '3,6': 19.8, '2,10': 33.5 };
  for (const [role, c, r] of PLACEMENTS) {
    const x = c + 0.5, y = r + 0.5;
    let aim = -Math.PI / 2;
    const td = targets[c + ',' + r];
    if (td !== undefined) { path.at(td, 0, pt); aim = Math.atan2(pt.y - y, pt.x - x); }
    objs.push(towerObj(role, x, y, { aim, t: c * 1.3 + r }));
  }

  // ---------- the red team ----------
  const bossD = 17.2;
  const endD = 36.4;
  const units = unitsOnLane(path, rnd, bossD, endD);
  for (const u of units) objs.push({ y: u.y, shadow: (g) => unitShadow(g, u), draw: (g) => paintUnit(g, u) });
  path.at(bossD, 0, pt);
  const bossX = pt.x, bossY = pt.y;
  objs.push({ y: bossY + 0.38, shadow: (g) => bossShadow(g, bossX, bossY, BOSS_SCALE), draw: (g) => paintBoss(g, bossX, bossY, { hp: 0.64, f: -1, scale: BOSS_SCALE }) });

  // ---------- attacks frozen mid-action ----------
  const air = (g: G) => {
    // crossbow bolts
    path.at(3.8, 0.1, pt); boltInAir(g, 2.5, 3.5, pt.x + 0.15, pt.y + 0.35, 0.45, TRIM.shooter);
    path.at(5.0, -0.1, pt); boltInAir(g, 2.5, 3.5, pt.x - 0.4, pt.y + 0.4, 0.5, TRIM.shooter);
    path.at(26.2, 0, pt); boltInAir(g, 6.5, 7.5, pt.x + 0.25, pt.y - 0.45, 0.5, TRIM.shooter);
    // arbalest bolt streaking at a rider
    path.at(19.9, 0, pt); boltInAir(g, 3.5, 6.5, pt.x + 0.45, pt.y + 0.25, 0.75, TRIM.marksman, 0.36);
    path.at(33.3, 0, pt); boltInAir(g, 2.5, 10.5, pt.x - 0.9, pt.y - 0.3, 0.7, TRIM.marksman, 0.36);
    // trebuchet stone high in its arc, with its shadow far below
    {
      const sx = 6.2, sy = 3.0, z = 1.5;
      ell(g, sx + 0.08, sy + 0.05, 0.1, 0.05); g.fillStyle = 'rgba(30,30,10,0.3)'; g.fill();
      const py = sy - z * K;
      g.beginPath(); g.moveTo(4.5, 3.3 - 1.2 * K); g.quadraticCurveTo(5.4, 1.4, 6.2 - 0.05, py + 0.02); g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 0.03; g.setLineDash([0.06, 0.05]); g.stroke(); g.setLineDash([]);
      blob(g, mulberry32(12), sx, py, 0.1, 0.09, 7, 0.25); fillOutline(g, hgrad(g, sx - 0.1, sx + 0.1, '#d0c8b8', '#7a7266'), 0.01);
    }
    // impact on the second run: classic chunky dust explosion
    path.at(26.9, 0.05, pt); dustBurst(g, pt.x, pt.y, 1.0, 3);
    floatText(g, pt.x + 0.15, pt.y - 0.75, '86', '#ffffff', 0.22);
    // bell tower: rings of sound, white
    for (const r of [0.55, 0.85]) { g.beginPath(); g.ellipse(5.5, 6.5 - 0.62 * K, r, r * 0.5, 0, 0, TAU); g.strokeStyle = `rgba(255,255,255,${0.7 - r * 0.5})`; g.lineWidth = 0.025; g.stroke(); }
    // plague: lobbed flask mid-air
    { const fx = 7.2, fy = 9.2, z = 0.7; ell(g, fx + 0.3, fy + 0.25, 0.05, 0.025); g.fillStyle = 'rgba(30,30,10,0.3)'; g.fill(); circ(g, fx, fy - z * K, 0.045); fillOutline(g, hgrad(g, fx - 0.04, fx + 0.04, '#e0ffb0', TRIM.plague), 0.008); for (let i = 1; i < 4; i++) { circ(g, fx - i * 0.06, fy - z * K + i * 0.04, 0.03 - i * 0.006); g.fillStyle = rgba('#c0f080', 0.5 - i * 0.12); g.fill(); } }
    // caltrop flinger: spikes in the air
    for (const [cx, cy] of [[6.9, 2.95], [7.2, 3.2], [5.6, 10.1], [5.9, 10.9]]) caltropShape(g, cx, cy - 0.35, 0.03, cx * 7, '#d0dcea');
    // mint: coins popping with a gold number
    for (const [cx, cy, s] of [[9.35, 6.65, 1], [9.6, 6.5, 0.8], [9.45, 6.35, 0.7]] as number[][]) { ell(g, cx, cy, 0.045 * s, 0.03 * s); fillOutline(g, '#ffe070', 0.006); }
    floatText(g, 9.4, 6.15, '+12', '#ffd84a', 0.2);
    // damage numbers over the crowd
    for (const [d, txt] of [[4.6, '14'], [8.1, '9'], [22.3, '22'], [31.2, '6'], [35.0, '14']] as [number, string][]) { path.at(d, 0, pt); floatText(g, pt.x, pt.y - 0.5, txt, '#ffffff', 0.17); }
  };
  return { objs, air, ground, towers: PLACEMENTS, kx, ky, gx, bossX, bossY };
}

function renderObjects(g: G, objs: Obj[], W: number, H: number, S: number, ox = 0, oy = 0) {
  // shadows: one layer, one alpha, softened
  const sc = document.createElement('canvas'); sc.width = W; sc.height = H;
  const sg = sc.getContext('2d')!;
  sg.setTransform(S, 0, 0, S, ox, oy);
  sg.fillStyle = '#000'; sg.strokeStyle = '#000';
  for (const o of objs) if (o.shadow) o.shadow(sg);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 0.3; g.filter = `blur(${Math.max(1, S * 0.03)}px)`;
  g.globalCompositeOperation = 'multiply';
  // tint the shadow cool-dark rather than pure black
  const tc = document.createElement('canvas'); tc.width = W; tc.height = H;
  const tg = tc.getContext('2d')!; tg.drawImage(sc, 0, 0); tg.globalCompositeOperation = 'source-in'; tg.fillStyle = '#1a2030'; tg.fillRect(0, 0, W, H);
  g.drawImage(tc, 0, 0);
  g.restore();
  objs.sort((a, b) => a.y - b.y);
  for (const o of objs) o.draw(g);
}

function grade(g: G, W: number, H: number, S: number, mode: Mode, towers: [Role, number, number][], extra: Emit[]) {
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  if (mode === 'day') {
    // gentle warm sunlight from the north-west, a touch of vignette
    const sg = g.createLinearGradient(0, 0, W, H); sg.addColorStop(0, 'rgba(255,240,200,0.10)'); sg.addColorStop(1, 'rgba(40,50,80,0.10)');
    g.globalCompositeOperation = 'soft-light'; g.fillStyle = sg; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.hypot(W, H) * 0.6);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(20,16,10,0.28)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    g.restore();
    return;
  }
  // dusk: low sun gone, sky purple-blue; multiply grade then light sources
  g.globalCompositeOperation = 'multiply';
  const dg = g.createLinearGradient(0, 0, W * 0.3, H); dg.addColorStop(0, '#9a86a8'); dg.addColorStop(0.5, '#6a6a96'); dg.addColorStop(1, '#4a5280');
  g.fillStyle = dg; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.hypot(W, H) * 0.6);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,8,24,0.45)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  g.setTransform(S, 0, 0, S, 0, 0);
  g.globalCompositeOperation = 'lighter';
  for (const [role, c, r] of towers) radial(g, c + 0.5, r + 0.62, 1.05, ROLE_COLOR[role], 0.2);
  for (const e of [...EMIT, ...extra]) {
    if (e.kind === 'win') { g.fillStyle = 'rgba(255,190,90,0.9)'; g.fillRect(e.x, e.y, e.w!, e.h!); radial(g, e.x + e.w! / 2, e.y + e.h! / 2, 0.22, '#ffb050', 0.4); }
    else if (e.kind === 'lamp') { radial(g, e.x, e.y + 0.25, 0.7, '#ffa850', 0.35); circ(g, e.x, e.y, 0.025); g.fillStyle = '#fff2c0'; g.fill(); radial(g, e.x, e.y, 0.12, '#ffc070', 0.8); }
    else if (e.kind === 'fire') { radial(g, e.x, e.y, 0.5, '#ff9040', 0.45); radial(g, e.x, e.y, 0.12, '#ffe0a0', 0.8); }
    else if (e.kind === 'pool') { radial(g, e.x, e.y, e.r!, e.col!, 0.35); }
  }
  g.restore();
}

export function paintBoard(canvas: HTMLCanvasElement, mode: Mode = 'day') {
  const W = canvas.width, H = canvas.height, S = W / COLS;
  const g = canvas.getContext('2d')!;
  EMIT = [];
  const path = buildPath();
  const b = buildBoard(path);
  g.setTransform(S, 0, 0, S, 0, 0);
  g.lineCap = 'round'; g.lineJoin = 'round';
  b.ground(g);
  renderObjects(g, b.objs, W, H, S);
  g.setTransform(S, 0, 0, S, 0, 0);
  b.air(g);
  // the keep's warm doorway glow and the lamps, only really visible at dusk
  const extra: Emit[] = [{ kind: 'fire', x: b.kx, y: b.ky - 0.95 }];
  grade(g, W, H, S, mode, b.towers, extra);
}

// ================================================================= PORTRAITS
function portraitGround(g: G, x0: number, y0: number, x1: number, y1: number, seed: number) {
  const s: Scene = { g, path: null, x0, y0, x1, y1 };
  paintGrass(s, seed);
  dirtPatch(g, mulberry32(seed), 0, 0.05, 0.85, 0.6);
  yardPatch(g, mulberry32(seed + 1), 0, 0.05, 0.6, 0.45);
}
export function paintTowerPortrait(canvas: HTMLCanvasElement, role: Role) {
  const W = canvas.width, H = canvas.height;
  const S = W / 1.9; // ~168 px per tile, about 4x the phone tile
  const g = canvas.getContext('2d')!;
  EMIT = [];
  const ox = W / 2, oy = H * 0.64;
  g.setTransform(S, 0, 0, S, ox, oy);
  const x0 = -ox / S, y0 = -oy / S, x1 = (W - ox) / S, y1 = (H - oy) / S;
  portraitGround(g, x0, y0, x1, y1, 300 + role.length);
  towerPad(g, 0, 0); paintRoleRing(g, 0, 0, role);
  const aim = role === 'bombard' ? 0 : -0.5;
  const objs: Obj[] = [towerObj(role, 0, 0, { aim, t: 0.7 })];
  objs.push(rock(-0.78, 0.62, 0.7, 3));
  renderObjects(g, objs, W, H, S, ox, oy);
  g.setTransform(1, 0, 0, 1, 0, 0);
  const vg = g.createRadialGradient(W / 2, H / 2, W * 0.35, W / 2, H / 2, W * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(20,16,10,0.4)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
}
export function paintBossPortrait(canvas: HTMLCanvasElement) {
  const W = canvas.width, H = canvas.height;
  const S = W / 2.7;
  const g = canvas.getContext('2d')!;
  EMIT = [];
  const ox = W * 0.5, oy = H * 0.72;
  g.setTransform(S, 0, 0, S, ox, oy);
  const x0 = -ox / S, y0 = -oy / S, x1 = (W - ox) / S, y1 = (H - oy) / S;
  const s: Scene = { g, path: straightPath(x0 - 0.5, 0, x1 + 0.5, 0), x0, y0, x1, y1 };
  paintGrass(s, 77);
  paintRoad(s, 78);
  const objs: Obj[] = [{ y: 0.38, shadow: (gg) => bossShadow(gg, 0, 0), draw: (gg) => paintBoss(gg, 0, 0, { hp: 0.64, f: -1 }) }];
  const types: UType[] = ['foot', 'shield', 'foot', 'rider', 'foot', 'dog'];
  types.forEach((t, i) => { const u: Unit = { x: 0.85 + (i % 3) * 0.17, y: -0.25 + Math.floor(i / 3) * 0.4 + (i % 2) * 0.06, f: -1, type: t, ph: i * 1.3, seed: i + 3 }; objs.push({ y: u.y, shadow: (gg) => unitShadow(gg, u), draw: (gg) => paintUnit(gg, u) }); });
  renderObjects(g, objs, W, H, S, ox, oy);
  g.setTransform(1, 0, 0, 1, 0, 0);
  const vg = g.createRadialGradient(W / 2, H / 2, W * 0.35, W / 2, H / 2, W * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(20,16,10,0.4)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
}
// unit line-up sheet (for checking the crowd's readability)
export function paintUnitSheet(canvas: HTMLCanvasElement) {
  const g = canvas.getContext('2d')!;
  const S = canvas.height / 1.0;
  g.fillStyle = '#7b9449'; g.fillRect(0, 0, canvas.width, canvas.height);
  g.setTransform(S, 0, 0, S, 0, 0);
  const types: UType[] = ['foot', 'rider', 'dog', 'brute', 'shield', 'cart', 'banner'];
  types.forEach((t, i) => { const u: Unit = { x: 0.35 + i * 0.55, y: 0.8, f: 1, type: t, ph: 1, seed: i }; g.fillStyle = 'rgba(0,0,0,0.25)'; unitShadow(g, u); paintUnit(g, u); });
}
function straightPath(x0: number, y0: number, x1: number, y1: number): Path {
  const STEP = 0.05;
  const len = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.ceil(len / STEP) + 1;
  const px = new Float32Array(n), py = new Float32Array(n), tx = new Float32Array(n), ty = new Float32Array(n);
  const dx = (x1 - x0) / len, dy = (y1 - y0) / len;
  for (let i = 0; i < n; i++) { px[i] = x0 + dx * i * STEP; py[i] = y0 + dy * i * STEP; tx[i] = dx; ty[i] = dy; }
  return {
    len: (n - 1) * STEP, n, px, py, tx, ty, blocked: new Uint8Array(0), pts: [[x0, y0], [x1, y1]],
    at(d, off, out) {
      const f = clamp(d / STEP, 0, n - 1.001); const i = f | 0, t = f - i;
      out.x = px[i] + (px[i + 1] - px[i]) * t - dy * off; out.y = py[i] + (py[i + 1] - py[i]) * t + dx * off;
      out.hx = dx; out.hy = dy; return out;
    },
  } as Path;
}
// side by side: earlier straight-down night board and the new day board
export function paintCompare(canvas: HTMLCanvasElement, before: CanvasImageSource, after: CanvasImageSource) {
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#101014'; g.fillRect(0, 0, canvas.width, canvas.height);
  const w = (canvas.width - 20) / 2;
  g.drawImage(before, 0, 0, w, canvas.height);
  g.drawImage(after, w + 20, 0, w, canvas.height);
}
