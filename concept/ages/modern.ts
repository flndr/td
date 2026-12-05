// Modern Age concept art: a present-day city block at night after rain.
// Everything is drawn with plain 2D canvas calls in tile units (1 = one board tile), so the same
// painters work for the 780 x 1092 board (S = 78) and the 320 x 320 portraits (S ~ 150).
// shadowBlur and gradients are used freely: this is bake-time art, never per-frame code.
import { buildPath } from '../../src/path';
import { COLS, ROWS } from '../../src/config';
import { mulberry32, mix, rgba } from '../../src/sprites';
import type { Path } from '../../src/types';

type G = CanvasRenderingContext2D;
export const TAU = Math.PI * 2;

export type Role = 'shooter' | 'bombard' | 'snare' | 'treasury' | 'marksman' | 'rally' | 'plague' | 'storm';
export const ROLES: Role[] = ['shooter', 'bombard', 'snare', 'treasury', 'marksman', 'rally', 'plague', 'storm'];
export const ROLE_COLOR: Record<Role, string> = {
  shooter: '#29E0FF', bombard: '#5B8CFF', snare: '#A8E6FF', storm: '#B38CFF',
  marksman: '#3DFFC8', plague: '#9BFF3D', rally: '#E8F0FF', treasury: '#FFD23F',
};
export const ROLE_NAME: Record<Role, string> = {
  shooter: 'Machine-Gun Nest', bombard: 'Howitzer', snare: 'Cryo Sprayer', treasury: 'Bank Tower',
  marksman: 'Sniper Nest', rally: 'Radar Tower', plague: 'Toxin Sprayer', storm: 'Arc Projector',
};

// Standard concept layout (AGES.md): column, row of every tower.
export const PLACEMENT: [Role, number, number][] = [
  ['shooter', 2, 3], ['shooter', 6, 7], ['bombard', 4, 3], ['bombard', 3, 9], ['snare', 6, 3], ['snare', 5, 10],
  ['treasury', 9, 7], ['marksman', 3, 6], ['rally', 5, 6], ['plague', 6, 9], ['storm', 2, 10],
];

// Light of the age: cool white lamps, never sodium orange.
export const LAMP = '#dfe9ff';
export const LAMP_HOT = '#f4f8ff';
const SEARCH = '#cfe0ff';
export const WINDOW = '#bcd3ff';

// ------------------------------------------------------------------ helpers

export function rr(g: G, x: number, y: number, w: number, h: number, r: number) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
export function circ(g: G, x: number, y: number, r: number) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
export function poly(g: G, n: number, r: number, rot = 0, x = 0, y = 0) {
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = rot + (i * TAU) / n;
    if (i) g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); else g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
}
export function blob(g: G, x: number, y: number, r: number, rnd: () => number, wob = 0.25, n = 14) {
  const k: number[] = [];
  for (let i = 0; i < n; i++) k.push(1 - wob / 2 + rnd() * wob);
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i * TAU) / n;
    const rr0 = r * k[i % n];
    const px = x + Math.cos(a) * rr0, py = y + Math.sin(a) * rr0;
    if (i === 0) g.moveTo(px, py);
    else {
      const am = ((i - 0.5) * TAU) / n;
      const rm = r * (k[i % n] + k[i - 1]) / 2 * 1.04;
      g.quadraticCurveTo(x + Math.cos(am) * rm, y + Math.sin(am) * rm, px, py);
    }
  }
  g.closePath();
}

// px per tile of the current transform (for shadowBlur, which ignores transforms)
export function pxs(g: G): number { const m = g.getTransform(); return Math.hypot(m.a, m.b); }

export function lin(g: G, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  return gr;
}
export function rad(g: G, x: number, y: number, r0: number, r1: number, stops: [number, string][], x1 = x, y1 = y) {
  const gr = g.createRadialGradient(x, y, r0, x1, y1, r1);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  return gr;
}

// Solid object with volume: drop shadow, top-left lit gradient, bevel, optional coloured edge.
export interface SolidOpts { at?: [number, number]; top?: string; mid?: string; bot?: string; edge?: string; edgeW?: number; glow?: number; shadow?: number; ext?: number; bevel?: number }
export function solid(g: G, shape: () => void, o: SolidOpts = {}) {
  const px = pxs(g);
  const ext = o.ext ?? 0.4;
  const sh = o.shadow ?? 0.06;
  if (sh > 0) {
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.85)';
    g.shadowBlur = sh * 1.6 * px;
    g.shadowOffsetX = sh * 0.6 * px;
    g.shadowOffsetY = sh * px;
    shape(); g.fillStyle = '#04050a'; g.fill();
    g.restore();
  }
  shape();
  const [ax, ay] = o.at ?? [0, 0];
  g.fillStyle = lin(g, ax - ext, ay - ext, ax + ext, ay + ext, [[0, o.top ?? '#3a4458'], [0.5, o.mid ?? '#1b2130'], [1, o.bot ?? '#090b12']]);
  g.fill();
  const bv = o.bevel ?? 0.025;
  if (bv > 0) {
    g.save();
    shape(); g.clip();
    g.lineWidth = bv * 2;
    g.translate(bv * 0.6, bv * 0.6); shape(); g.strokeStyle = 'rgba(210,225,255,0.20)'; g.stroke();
    g.translate(-bv * 1.2, -bv * 1.2); shape(); g.strokeStyle = 'rgba(0,0,0,0.55)'; g.stroke();
    g.restore();
  }
  if (o.edge) {
    g.save();
    g.shadowColor = o.edge; g.shadowBlur = (o.glow ?? 0.08) * px;
    shape(); g.strokeStyle = o.edge; g.lineWidth = o.edgeW ?? 0.018; g.stroke();
    g.restore();
  }
}

// glowing dot (lamp, LED, lens)
export function led(g: G, x: number, y: number, r: number, col: string, halo = 4) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = rad(g, x, y, 0, r * halo, [[0, rgba(col, 0.55)], [0.35, rgba(col, 0.18)], [1, rgba(col, 0)]]);
  circ(g, x, y, r * halo); g.fill();
  g.restore();
  g.fillStyle = rad(g, x, y, 0, r, [[0, '#ffffff'], [0.5, mix(col, '#ffffff', 0.5)], [1, col]]);
  circ(g, x, y, r); g.fill();
}

// additive light pool
export function pool(g: G, x: number, y: number, r: number, col: string, a: number, sx = 1, sy = 1) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.translate(x, y); g.scale(sx, sy);
  g.fillStyle = rad(g, 0, 0, 0, r, [[0, rgba(col, a)], [0.3, rgba(col, a * 0.55)], [0.65, rgba(col, a * 0.18)], [1, rgba(col, 0)]]);
  circ(g, 0, 0, r); g.fill();
  g.restore();
}

export function glowLine(g: G, col: string, w: number, blur: number, core = true) {
  const px = pxs(g);
  g.save();
  g.shadowColor = col; g.shadowBlur = blur * px;
  g.strokeStyle = col; g.lineWidth = w; g.stroke();
  g.restore();
  if (core) { g.save(); g.strokeStyle = rgba(mix(col, '#ffffff', 0.7), 0.9); g.lineWidth = w * 0.35; g.stroke(); g.restore(); }
}

// pixel-level speckle used for asphalt aggregate, concrete and grit
const noiseCache = new Map<string, HTMLCanvasElement>();
function noise(seed: number, n: number, density: number, light: number, dark: number): HTMLCanvasElement {
  const key = [seed, n, density, light, dark].join(',');
  let c = noiseCache.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = n;
  const q = c.getContext('2d')!;
  const img = q.createImageData(n, n);
  const rnd = mulberry32(seed);
  for (let i = 0; i < n * n; i++) {
    const r = rnd();
    if (r > density) continue;
    const isL = rnd() < 0.5;
    const v = isL ? 220 : 0;
    img.data[i * 4] = v; img.data[i * 4 + 1] = v + (isL ? 10 : 0); img.data[i * 4 + 2] = v + (isL ? 30 : 4);
    img.data[i * 4 + 3] = Math.floor((isL ? light : dark) * (0.4 + rnd() * 0.6) * 255);
  }
  q.putImageData(img, 0, 0);
  noiseCache.set(key, c);
  return c;
}
// fill the current path with speckle at device-pixel scale (k = device px per noise px)
export function fillNoise(g: G, seed: number, density: number, light: number, dark: number, k = 1) {
  const pat = g.createPattern(noise(seed, 128, density, light, dark), 'repeat')!;
  const px = pxs(g);
  pat.setTransform(new DOMMatrix([k / px, 0, 0, k / px, 0, 0]));
  g.fillStyle = pat;
  g.fill();
}

// ------------------------------------------------------------------ the lane

export function lanePath(g: G, P: Path, off = 0, from = 0, to = P.n - 1) {
  g.beginPath();
  for (let i = from; i <= to; i += 2) {
    const x = P.px[i] - P.ty[i] * off, y = P.py[i] + P.tx[i] * off;
    if (i === from) g.moveTo(x, y); else g.lineTo(x, y);
  }
}
export function at(P: Path, d: number, off = 0) {
  const o = { x: 0, y: 0, hx: 1, hy: 0 };
  P.at(d, off, o);
  return o;
}

// ------------------------------------------------------------------ rooftop props

function acUnit(g: G, x: number, y: number, w: number, h: number) {
  g.save(); g.translate(x, y);
  solid(g, () => rr(g, -w / 2, -h / 2, w, h, 0.015), { top: '#4a5468', mid: '#262d3c', bot: '#11141c', shadow: 0.04, ext: w });
  const fr = Math.min(w, h) * 0.36;
  const fx = w > h ? -w / 2 + fr + 0.025 : 0, fy = w > h ? 0 : -h / 2 + fr + 0.025;
  for (const s of w > h ? [0, 1] : [0]) {
    const cx = fx + s * (fr * 2 + 0.02);
    if (cx + fr > w / 2) break;
    circ(g, cx, fy, fr); g.fillStyle = '#07090e'; g.fill();
    g.strokeStyle = 'rgba(150,170,210,0.35)'; g.lineWidth = 0.006;
    for (let i = 0; i < 3; i++) { circ(g, cx, fy, fr * (0.35 + i * 0.3)); g.stroke(); }
    g.beginPath(); g.moveTo(cx - fr, fy); g.lineTo(cx + fr, fy); g.moveTo(cx, fy - fr); g.lineTo(cx, fy + fr); g.stroke();
  }
  // grille slats on the other half
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.006;
  if (w > h) for (let k = 0; k < 4; k++) { const yy = -h / 2 + 0.02 + k * (h - 0.04) / 3; g.beginPath(); g.moveTo(w / 2 - 0.12, yy); g.lineTo(w / 2 - 0.03, yy); g.stroke(); }
  g.restore();
}
export function vent(g: G, x: number, y: number, r: number) {
  solid(g, () => circ(g, x, y, r), { at: [x, y], top: '#59647c', mid: '#2b3242', bot: '#10131a', shadow: 0.03, ext: r, bevel: r * 0.25 });
  circ(g, x, y, r * 0.45); g.fillStyle = 'rgba(0,0,0,0.5)'; g.fill();
}
function skylight(g: G, x: number, y: number, w: number, h: number, lit: number) {
  solid(g, () => rr(g, x, y, w, h, 0.01), { at: [x + w / 2, y + h / 2], top: '#4a5468', mid: '#222838', bot: '#0b0d14', shadow: 0.025, ext: Math.max(w, h) / 2 });
  const m = 0.022;
  g.fillStyle = lin(g, x, y, x + w, y + h, [[0, rgba(WINDOW, 0.35 * lit + 0.05)], [0.5, rgba('#6f8fd0', 0.25 * lit + 0.04)], [1, rgba('#2a3c6a', 0.4)]]);
  g.fillRect(x + m, y + m, w - m * 2, h - m * 2);
  g.strokeStyle = 'rgba(20,26,40,0.95)'; g.lineWidth = 0.01;
  const n = Math.max(1, Math.round(w / 0.1));
  for (let i = 1; i < n; i++) { g.beginPath(); g.moveTo(x + (w * i) / n, y + m); g.lineTo(x + (w * i) / n, y + h - m); g.stroke(); }
  g.beginPath(); g.moveTo(x + m, y + h / 2); g.lineTo(x + w - m, y + h / 2); g.stroke();
  // reflection glint
  g.strokeStyle = 'rgba(230,240,255,0.25)'; g.lineWidth = 0.008;
  g.beginPath(); g.moveTo(x + m + 0.01, y + h - m - 0.01); g.lineTo(x + Math.min(w, h) * 0.6, y + m + 0.01); g.stroke();
  if (lit > 0.3) pool(g, x + w / 2, y + h / 2, Math.max(w, h) * 0.9, WINDOW, 0.12 * lit);
}
function waterTank(g: G, x: number, y: number, r: number) {
  // legs
  g.strokeStyle = '#0a0c12'; g.lineWidth = 0.02;
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * TAU) / 4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r * 1.15, y + Math.sin(a) * r * 1.15); g.stroke(); }
  solid(g, () => circ(g, x, y, r), { at: [x, y], top: '#4f5566', mid: '#2a2f3c', bot: '#12141b', shadow: 0.12, ext: r });
  g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 0.007;
  for (let i = 0; i < 12; i++) { const a = (i * TAU) / 12; g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.15, y + Math.sin(a) * r * 0.15); g.lineTo(x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95); g.stroke(); }
  circ(g, x, y, r * 0.97); g.strokeStyle = 'rgba(190,205,240,0.25)'; g.lineWidth = 0.012; g.stroke();
  circ(g, x, y, r * 0.15); g.fillStyle = '#3a4050'; g.fill();
}
function antenna(g: G, x: number, y: number, len: number, ang: number) {
  g.save();
  g.translate(x, y);
  g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 0.014;
  g.beginPath(); g.moveTo(0.02, 0.03); g.lineTo(Math.cos(ang) * len + 0.12, Math.sin(ang) * len + 0.18); g.stroke(); // shadow
  g.strokeStyle = '#69738c'; g.lineWidth = 0.012;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(ang) * len, Math.sin(ang) * len); g.stroke();
  for (let k = 1; k < 4; k++) {
    const t = k / 4, cx = Math.cos(ang) * len * t, cy = Math.sin(ang) * len * t, w = 0.05 * (1 - t * 0.5);
    g.beginPath(); g.moveTo(cx - Math.sin(ang) * w, cy + Math.cos(ang) * w); g.lineTo(cx + Math.sin(ang) * w, cy - Math.cos(ang) * w); g.stroke();
  }
  circ(g, 0, 0, 0.025); g.fillStyle = '#2b3140'; g.fill();
  led(g, Math.cos(ang) * len, Math.sin(ang) * len, 0.012, '#dfe9ff', 5);
  g.restore();
}

// flat roof with parapet, membrane seams aligned to tiles, gravel or tar finish
interface RoofOpts { h?: number; tone?: string; finish?: 'membrane' | 'gravel' | 'tar'; seed?: number; windows?: string }
function building(g: G, x: number, y: number, w: number, h: number, o: RoofOpts = {}) {
  const height = o.h ?? 1;
  const rnd = mulberry32(o.seed ?? 7);
  // cast shadow to the lower right (moon/searchlight key from the upper left)
  g.save();
  g.fillStyle = 'rgba(0,0,6,0.55)';
  const dx = 0.1 * height, dy = 0.14 * height;
  g.beginPath(); g.moveTo(x + w, y); g.lineTo(x + w + dx, y + dy); g.lineTo(x + w + dx, y + h + dy); g.lineTo(x + dx, y + h + dy); g.lineTo(x, y + h); g.lineTo(x + w, y + h); g.closePath(); g.fill();
  g.restore();
  // window light spilling onto the pavement below the facades
  if (o.windows !== '') {
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let xx = x + 0.08; xx < x + w - 0.1; xx += 0.17 + rnd() * 0.05) {
      if (rnd() < 0.45) continue;
      const a = 0.05 + rnd() * 0.08;
      g.fillStyle = lin(g, 0, y + h, 0, y + h + 0.16, [[0, rgba(WINDOW, a)], [1, rgba(WINDOW, 0)]]);
      g.fillRect(xx, y + h, 0.09, 0.16);
    }
    for (let yy = y + 0.08; yy < y + h - 0.1; yy += 0.17 + rnd() * 0.05) {
      if (rnd() < 0.5) continue;
      const a = 0.04 + rnd() * 0.06;
      g.fillStyle = lin(g, x, 0, x - 0.14, 0, [[0, rgba(WINDOW, a)], [1, rgba(WINDOW, 0)]]);
      g.fillRect(x - 0.14, yy, 0.14, 0.09);
    }
    g.restore();
  }
  const tone = o.tone ?? '#1b2131';
  if (height > 0.3) {
    // a sliver of south facade with lit windows (slight oblique)
    const fh = Math.min(0.1, 0.05 + height * 0.025);
    g.fillStyle = mix(tone, '#000000', 0.45); g.fillRect(x, y + h, w, fh);
    for (let xx = x + 0.05; xx < x + w - 0.06; xx += 0.085) {
      const lit = rnd();
      g.fillStyle = lit < 0.3 ? rgba(WINDOW, 0.55 + rnd() * 0.35) : lit < 0.38 ? 'rgba(160,230,255,0.6)' : 'rgba(40,52,80,0.6)';
      g.fillRect(xx, y + h + fh * 0.25, 0.045, fh * 0.5);
    }
  }
  // parapet
  rr(g, x, y, w, h, 0.02);
  g.fillStyle = lin(g, x, y, x + w * 0.3, y + h, [[0, mix(tone, '#7080a0', 0.25)], [1, mix(tone, '#000000', 0.3)]]);
  g.fill();
  // roof deck
  const m = 0.045;
  rr(g, x + m, y + m, w - m * 2, h - m * 2, 0.012);
  g.fillStyle = lin(g, x, y, x + w * 0.4, y + h, [[0, mix(tone, '#3a4868', 0.18)], [1, mix(tone, '#000000', 0.15)]]);
  g.fill();
  g.save();
  rr(g, x + m, y + m, w - m * 2, h - m * 2, 0.012);
  g.clip();
  const fin = o.finish ?? 'membrane';
  rr(g, x + m, y + m, w - m * 2, h - m * 2, 0.012);
  if (fin === 'gravel') fillNoise(g, (o.seed ?? 7) + 11, 0.5, 0.18, 0.5, 1);
  else fillNoise(g, (o.seed ?? 7) + 11, 0.25, 0.07, 0.3, 1);
  if (fin === 'membrane') {
    // seams on tile lines and half lines
    g.lineWidth = 0.008;
    for (let sx = Math.ceil((x + m) * 2) / 2; sx < x + w - m; sx += 0.5) {
      g.strokeStyle = Number.isInteger(sx) ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0.22)';
      g.beginPath(); g.moveTo(sx, y); g.lineTo(sx, y + h); g.stroke();
      g.strokeStyle = 'rgba(170,190,235,0.06)';
      g.beginPath(); g.moveTo(sx + 0.01, y); g.lineTo(sx + 0.01, y + h); g.stroke();
    }
  }
  if (fin !== 'gravel') {
    // rain puddles on the roof
    for (let k = 0; k < Math.round(w * h * 0.8); k++) {
      const px0 = x + rnd() * w, py0 = y + rnd() * h;
      blob(g, px0, py0, 0.05 + rnd() * 0.08, rnd, 0.6, 9);
      g.fillStyle = rgba('#5d78b0', 0.07 + rnd() * 0.06); g.fill();
    }
  }
  g.restore();
  // parapet inner shadow and outer lit rim
  rr(g, x + m, y + m, w - m * 2, h - m * 2, 0.012);
  g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 0.012; g.stroke();
  g.beginPath(); g.moveTo(x + 0.004, y + h - 0.02); g.lineTo(x + 0.004, y + 0.004); g.lineTo(x + w - 0.02, y + 0.004);
  g.strokeStyle = 'rgba(200,215,250,0.28)'; g.lineWidth = 0.008; g.stroke();
}

// ------------------------------------------------------------------ vehicles, trees, street furniture

const CAR_COLS = ['#2a3550', '#3a4152', '#1d3a44', '#4a5262', '#262a36', '#53607a', '#203048', '#5a6b80'];
export function car(g: G, x: number, y: number, ang: number, col: string, lights = 0, L = 0.46, W = 0.22) {
  g.save();
  g.translate(x, y); g.rotate(ang);
  if (lights > 0) {
    // headlight cones (cool white) on the wet ground
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const s of [-1, 1]) {
      g.fillStyle = rad(g, L / 2, s * W * 0.3, 0, 0.75, [[0, rgba(LAMP, 0.32 * lights)], [0.5, rgba(LAMP, 0.08 * lights)], [1, rgba(LAMP, 0)]]);
      g.beginPath(); g.moveTo(L / 2, s * W * 0.3); g.lineTo(L / 2 + 0.8, s * W * 0.3 - 0.22); g.lineTo(L / 2 + 0.8, s * W * 0.3 + 0.22); g.closePath(); g.fill();
    }
    g.restore();
  }
  solid(g, () => rr(g, -L / 2, -W / 2, L, W, W * 0.32), { top: mix(col, '#c0ccea', 0.35), mid: col, bot: mix(col, '#000000', 0.6), shadow: 0.035, ext: L / 2, bevel: 0.01 });
  // cabin
  rr(g, -L * 0.22, -W * 0.4, L * 0.5, W * 0.8, W * 0.2);
  g.fillStyle = '#0a0d15'; g.fill();
  rr(g, -L * 0.12, -W * 0.36, L * 0.3, W * 0.72, W * 0.12);
  g.fillStyle = lin(g, -L * 0.12, -W, L * 0.2, W, [[0, mix(col, '#d0dcff', 0.45)], [1, mix(col, '#000', 0.35)]]); g.fill();
  // windscreen reflection
  g.strokeStyle = 'rgba(200,220,255,0.35)'; g.lineWidth = 0.006;
  g.beginPath(); g.moveTo(L * 0.24, -W * 0.3); g.lineTo(L * 0.22, W * 0.1); g.stroke();
  // lights
  g.fillStyle = lights > 0 ? '#f2f6ff' : '#8a96b0';
  g.fillRect(L / 2 - 0.02, -W * 0.42, 0.018, W * 0.22); g.fillRect(L / 2 - 0.02, W * 0.2, 0.018, W * 0.22);
  g.fillStyle = '#3a1c26';
  g.fillRect(-L / 2 + 0.004, -W * 0.42, 0.014, W * 0.2); g.fillRect(-L / 2 + 0.004, W * 0.22, 0.014, W * 0.2);
  // rain beads on the roof
  g.fillStyle = 'rgba(200,215,255,0.18)';
  const rnd = mulberry32(Math.floor(x * 97 + y * 13));
  for (let k = 0; k < 6; k++) { circ(g, -L * 0.1 + rnd() * L * 0.25, -W * 0.3 + rnd() * W * 0.6, 0.004); g.fill(); }
  g.restore();
}
function bus(g: G, x: number, y: number, ang: number) {
  const L = 2.15, W = 0.5;
  g.save(); g.translate(x, y); g.rotate(ang);
  solid(g, () => rr(g, -L / 2, -W / 2, L, W, 0.07), { top: '#5f6d88', mid: '#2e3850', bot: '#10141e', shadow: 0.07, ext: L / 2, bevel: 0.014 });
  // livery stripe along the roof edges (cool teal) and roof panels
  g.fillStyle = 'rgba(60,170,200,0.35)'; g.fillRect(-L / 2 + 0.06, -W / 2 + 0.035, L - 0.12, 0.025); g.fillRect(-L / 2 + 0.06, W / 2 - 0.06, L - 0.12, 0.025);
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.008;
  for (let k = 1; k < 8; k++) { const xx = -L / 2 + (L * k) / 8; g.beginPath(); g.moveTo(xx, -W / 2 + 0.07); g.lineTo(xx, W / 2 - 0.07); g.stroke(); }
  acUnit(g, -0.35, 0, 0.42, 0.26);
  acUnit(g, 0.35, 0, 0.3, 0.26);
  for (const hx of [-0.8, 0.75]) { rr(g, hx - 0.08, -0.08, 0.16, 0.16, 0.02); g.fillStyle = lin(g, hx - 0.08, -0.08, hx + 0.08, 0.08, [[0, rgba(WINDOW, 0.4)], [1, '#152038']]); g.fill(); }
  // windscreen and destination sign
  rr(g, L / 2 - 0.07, -W / 2 + 0.05, 0.05, W - 0.1, 0.02); g.fillStyle = '#121a2c'; g.fill();
  g.fillStyle = '#9fe8ff'; g.fillRect(L / 2 - 0.055, -0.1, 0.02, 0.2);
  // side windows lit from inside, seen as a glow strip on both sides
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const s of [-1, 1]) { g.fillStyle = lin(g, 0, s * W / 2, 0, s * (W / 2 + 0.12), [[0, rgba(WINDOW, 0.25)], [1, rgba(WINDOW, 0)]]); g.fillRect(-L / 2 + 0.15, s > 0 ? W / 2 : -W / 2 - 0.12, L - 0.35, 0.12); }
  g.restore();
  g.restore();
}
export function tree(g: G, x: number, y: number, r: number, seed: number) {
  const rnd = mulberry32(seed);
  // shadow
  g.save(); g.fillStyle = 'rgba(0,0,6,0.5)';
  blob(g, x + r * 0.35, y + r * 0.45, r * 1.02, rnd, 0.3, 12); g.fill(); g.restore();
  const lobes: [number, number, number][] = [];
  const n = 5 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) { const a = (i * TAU) / n + rnd(); lobes.push([x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45, r * (0.5 + rnd() * 0.2)]); }
  lobes.push([x, y, r * 0.62]);
  for (const [lx, ly, lr] of lobes) {
    blob(g, lx, ly, lr, rnd, 0.35, 10);
    g.fillStyle = rad(g, lx - lr * 0.4, ly - lr * 0.45, 0, lr * 1.3, [[0, '#3f7470'], [0.45, '#1c3f3c'], [1, '#081614']]);
    g.fill();
    // leaf speckle and a cool rim highlight from the street light
    blob(g, lx, ly, lr, rnd, 0.35, 10);
    fillNoise(g, seed + 3, 0.35, 0.12, 0.4, 1);
  }
  blob(g, x - r * 0.15, y - r * 0.2, r * 0.45, rnd, 0.4, 9);
  g.fillStyle = 'rgba(170,225,235,0.1)'; g.fill();
}
function lampPost(g: G, x: number, y: number, ang: number, glowing = true) {
  // pole on the pavement and an arm reaching over the road; light pool drawn separately
  const ax = x + Math.cos(ang) * 0.26, ay = y + Math.sin(ang) * 0.26;
  g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 0.03;
  g.beginPath(); g.moveTo(x + 0.04, y + 0.06); g.lineTo(ax + 0.08, ay + 0.11); g.stroke();
  g.strokeStyle = '#4a5468'; g.lineWidth = 0.022;
  g.beginPath(); g.moveTo(x, y); g.lineTo(ax, ay); g.stroke();
  circ(g, x, y, 0.035); g.fillStyle = '#2a3040'; g.fill(); g.strokeStyle = 'rgba(200,215,255,0.3)'; g.lineWidth = 0.008; g.stroke();
  g.save(); g.translate(ax, ay); g.rotate(ang);
  rr(g, -0.06, -0.035, 0.12, 0.07, 0.02); g.fillStyle = '#3a4252'; g.fill();
  g.restore();
  if (glowing) led(g, ax, ay, 0.026, LAMP_HOT, 3.5);
}
export function bench(g: G, x: number, y: number, ang: number) {
  g.save(); g.translate(x, y); g.rotate(ang);
  solid(g, () => rr(g, -0.12, -0.035, 0.24, 0.07, 0.01), { top: '#4a4f5c', mid: '#2a2e38', bot: '#111318', shadow: 0.02, ext: 0.12, bevel: 0.006 });
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.005;
  for (const yy of [-0.012, 0.012]) { g.beginPath(); g.moveTo(-0.11, yy); g.lineTo(0.11, yy); g.stroke(); }
  g.restore();
}

// ------------------------------------------------------------------ ground patches

function pavement(g: G, x: number, y: number, w: number, h: number, seed: number, slab = 0.25) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = '#1e2432'; g.fillRect(x, y, w, h);
  const rnd = mulberry32(seed);
  for (let yy = Math.floor(y / slab) * slab; yy < y + h; yy += slab) {
    for (let xx = Math.floor(x / slab) * slab; xx < x + w; xx += slab) {
      const v = rnd();
      g.fillStyle = `rgba(${v < 0.5 ? '120,140,190' : '0,0,10'},${0.02 + rnd() * 0.05})`;
      g.fillRect(xx, yy, slab, slab);
    }
  }
  g.beginPath(); g.rect(x, y, w, h); fillNoise(g, seed, 0.35, 0.09, 0.35, 1);
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.008;
  g.beginPath();
  for (let xx = Math.floor(x / slab) * slab; xx <= x + w; xx += slab) { g.moveTo(xx, y); g.lineTo(xx, y + h); }
  for (let yy = Math.floor(y / slab) * slab; yy <= y + h; yy += slab) { g.moveTo(x, yy); g.lineTo(x + w, yy); }
  g.stroke();
  // wet sheen patches
  for (let k = 0; k < w * h * 2; k++) { blob(g, x + rnd() * w, y + rnd() * h, 0.05 + rnd() * 0.12, rnd, 0.6, 9); g.fillStyle = rgba('#6a88c8', 0.05 + rnd() * 0.05); g.fill(); }
  g.restore();
}
function plaza(g: G, x: number, y: number, w: number, h: number, seed: number) {
  g.save();
  rr(g, x, y, w, h, 0.03); g.clip();
  g.fillStyle = '#20273a'; g.fillRect(x, y, w, h);
  const rnd = mulberry32(seed);
  // large granite slabs: tile-aligned squares with a darker border band, so build spots read softly
  for (let ty = Math.floor(y); ty < y + h; ty++) {
    for (let tx = Math.floor(x); tx < x + w; tx++) {
      g.fillStyle = `rgba(${rnd() < 0.5 ? '130,150,200' : '0,0,10'},${0.03 + rnd() * 0.05})`;
      g.fillRect(tx + 0.06, ty + 0.06, 0.88, 0.88);
      g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 0.007;
      g.beginPath();
      for (let k = 1; k < 4; k++) { g.moveTo(tx + 0.06 + k * 0.22, ty + 0.06); g.lineTo(tx + 0.06 + k * 0.22, ty + 0.94); g.moveTo(tx + 0.06, ty + 0.06 + k * 0.22); g.lineTo(tx + 0.94, ty + 0.06 + k * 0.22); }
      g.stroke();
      g.strokeStyle = 'rgba(160,180,230,0.10)'; g.lineWidth = 0.016;
      g.strokeRect(tx + 0.06, ty + 0.06, 0.88, 0.88);
      g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 0.012;
      g.strokeRect(tx + 0.035, ty + 0.035, 0.93, 0.93);
    }
  }
  rr(g, x, y, w, h, 0.03); fillNoise(g, seed + 1, 0.3, 0.08, 0.3, 1);
  for (let k = 0; k < w * h * 1.5; k++) { blob(g, x + rnd() * w, y + rnd() * h, 0.06 + rnd() * 0.14, rnd, 0.6, 9); g.fillStyle = rgba('#6a88c8', 0.05 + rnd() * 0.06); g.fill(); }
  g.restore();
  rr(g, x, y, w, h, 0.03); g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 0.02; g.stroke();
}
function grass(g: G, x: number, y: number, w: number, h: number, seed: number) {
  g.save();
  rr(g, x, y, w, h, 0.06);
  g.fillStyle = lin(g, x, y, x + w, y + h, [[0, '#13272a'], [1, '#0a1618']]); g.fill();
  rr(g, x, y, w, h, 0.06); fillNoise(g, seed, 0.6, 0.12, 0.5, 1);
  rr(g, x, y, w, h, 0.06); fillNoise(g, seed + 5, 0.3, 0.05, 0.4, 2);
  g.restore();
  // low hedge kerb
  rr(g, x, y, w, h, 0.06); g.strokeStyle = '#3a4252'; g.lineWidth = 0.03; g.stroke();
  rr(g, x + 0.015, y + 0.015, w - 0.03, h - 0.03, 0.05); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.012; g.stroke();
}
function parkingLot(g: G, x: number, y: number, w: number, h: number, seed: number) {
  g.save();
  rr(g, x, y, w, h, 0.03); g.clip();
  g.fillStyle = '#171c27'; g.fillRect(x, y, w, h);
  rr(g, x, y, w, h, 0.03); fillNoise(g, seed, 0.55, 0.13, 0.45, 1);
  const rnd = mulberry32(seed);
  for (let k = 0; k < w * h * 1.4; k++) { blob(g, x + rnd() * w, y + rnd() * h, 0.08 + rnd() * 0.18, rnd, 0.7, 10); g.fillStyle = rgba('#5c7ab8', 0.06 + rnd() * 0.07); g.fill(); }
  // oil stains
  for (let k = 0; k < w * h; k++) { blob(g, x + rnd() * w, y + rnd() * h, 0.05 + rnd() * 0.06, rnd, 0.6, 8); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fill(); }
  g.restore();
}
function bays(g: G, x0: number, y0: number, n: number, bw: number, bl: number, dir: 1 | -1) {
  // painted bays opening in direction dir (+1 down, -1 up)
  g.strokeStyle = 'rgba(215,225,245,0.55)'; g.lineWidth = 0.018;
  g.beginPath();
  for (let i = 0; i <= n; i++) { g.moveTo(x0 + i * bw, y0); g.lineTo(x0 + i * bw, y0 + dir * bl); }
  g.moveTo(x0, y0); g.lineTo(x0 + n * bw, y0);
  g.stroke();
}

// ------------------------------------------------------------------ the swarm

export type EType = 'mite' | 'spark' | 'drone' | 'brute' | 'splitter' | 'healer';
// tinted towards red-orange compared with the neon age
export const ECOL: Record<EType, string> = { mite: '#FF5A1C', spark: '#FF7A3C', drone: '#FFA030', brute: '#FF3030', splitter: '#FF4A70', healer: '#FFCF70' };
export const ER: Record<EType, number> = { mite: 0.13, spark: 0.085, drone: 0.12, brute: 0.24, splitter: 0.2, healer: 0.16 };
export interface Enemy { t: EType; x: number; y: number; hx: number; hy: number; hp: number }

export function enemyHalo(g: G, e: Enemy, k = 1) {
  const col = ECOL[e.t];
  const r = ER[e.t];
  const hc = mix(col, '#c0102a', 0.35);
  const HR = r * 3 * k;
  g.fillStyle = rad(g, e.x, e.y, 0, HR, [[0, rgba(hc, 0.85)], [0.3, rgba(hc, 0.42)], [0.65, rgba(hc, 0.11)], [1, rgba(hc, 0)]]);
  circ(g, e.x, e.y, HR); g.fill();
}
export function enemyBody(g: G, e: Enemy) {
  const col = ECOL[e.t];
  const r = ER[e.t];
  const hot = mix(col, '#ffffff', 0.55);
  const px = pxs(g);
  g.save();
  g.translate(e.x, e.y);
  g.rotate(Math.atan2(e.hy, e.hx));
  const bright = (rr0: number) => rad(g, -rr0 * 0.25, -rr0 * 0.3, 0, rr0 * 1.1, [[0, '#fff4e6'], [0.35, hot], [0.8, col], [1, mix(col, '#000', 0.3)]]);
  switch (e.t) {
    case 'mite': circ(g, 0, 0, r); g.fillStyle = bright(r); g.fill(); break;
    case 'spark': {
      g.beginPath();
      for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8; const q = i % 2 ? r * 0.55 : r * 1.15; if (i) g.lineTo(Math.cos(a) * q, Math.sin(a) * q); else g.moveTo(q, 0); }
      g.closePath(); g.fillStyle = bright(r); g.fill(); break;
    }
    case 'drone': {
      // tiny quadcopter: X frame, four glowing rotor discs, hot core
      g.strokeStyle = mix(col, '#2a0a06', 0.5); g.lineWidth = r * 0.28;
      g.beginPath(); g.moveTo(-r * 0.75, -r * 0.75); g.lineTo(r * 0.75, r * 0.75); g.moveTo(-r * 0.75, r * 0.75); g.lineTo(r * 0.75, -r * 0.75); g.stroke();
      for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        circ(g, sx * r * 0.78, sy * r * 0.78, r * 0.48);
        g.fillStyle = rgba(col, 0.35); g.fill();
        g.strokeStyle = rgba(hot, 0.9); g.lineWidth = r * 0.12; g.stroke();
      }
      circ(g, 0, 0, r * 0.45); g.fillStyle = bright(r * 0.45); g.fill();
      break;
    }
    case 'brute': {
      poly(g, 6, r, Math.PI / 6);
      g.fillStyle = rad(g, -r * 0.25, -r * 0.3, 0, r * 1.1, [[0, mix(col, '#000', 0.2)], [0.7, mix(col, '#1a0508', 0.7)], [1, '#14060a']]); g.fill();
      g.save(); g.shadowColor = col; g.shadowBlur = 0.06 * px; poly(g, 6, r, Math.PI / 6); g.strokeStyle = col; g.lineWidth = r * 0.28; g.stroke(); g.restore();
      poly(g, 6, r, Math.PI / 6); g.strokeStyle = hot; g.lineWidth = r * 0.06; g.stroke();
      circ(g, 0, 0, r * 0.32); g.fillStyle = bright(r * 0.32); g.fill();
      break;
    }
    case 'splitter': {
      g.beginPath();
      for (let i = 0; i <= 60; i++) { const a = (i * TAU) / 60; const q = r * (0.82 + 0.2 * Math.cos(3 * a)); if (i) g.lineTo(Math.cos(a) * q, Math.sin(a) * q); else g.moveTo(q, 0); }
      g.closePath();
      g.fillStyle = rad(g, 0, 0, 0, r, [[0, mix(col, '#000', 0.2)], [1, '#14060a']]); g.fill();
      g.strokeStyle = col; g.lineWidth = r * 0.12; g.stroke();
      for (let i = 0; i < 3; i++) { const a = (i * TAU) / 3; circ(g, Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, r * 0.28); g.fillStyle = bright(r * 0.28); g.fill(); }
      break;
    }
    case 'healer': {
      circ(g, 0, 0, r * 0.95);
      g.fillStyle = rad(g, -r * 0.3, -r * 0.3, 0, r, [[0, '#FFFBEA'], [0.55, '#FFE0A0'], [1, '#D07A3A']]); g.fill();
      g.strokeStyle = '#FF8A3A'; g.lineWidth = r * 0.14; g.stroke();
      g.fillStyle = '#FF4A1A'; const k = r * 0.2, L = r * 0.62;
      g.fillRect(-L, -k, L * 2, k * 2); g.fillRect(-k, -L, k * 2, L * 2);
      break;
    }
  }
  g.restore();
}

// ------------------------------------------------------------------ towers

export interface TowerOpts { angle?: number; ring?: boolean; pool?: boolean; fire?: boolean; seed?: number }

// faint role ring + light pool on the ground (call before the body)
export function paintTowerGround(role: Role, g: G, x: number, y: number, S: number, o: TowerOpts = {}) {
  const col = ROLE_COLOR[role];
  g.save();
  g.translate(x, y); g.scale(S, S);
  if (o.pool !== false) pool(g, 0, 0, 1.25, col, role === 'rally' ? 0.18 : 0.26);
  if (o.ring !== false) {
    circ(g, 0, 0, 0.47);
    g.save(); g.globalCompositeOperation = 'lighter';
    g.setLineDash([0.06, 0.035]);
    glowLine(g, rgba(col, 0.5), 0.016, 0.1, false);
    g.setLineDash([]);
    circ(g, 0, 0, 0.47); g.strokeStyle = rgba(col, 0.18); g.lineWidth = 0.05; g.stroke();
    g.restore();
  }
  g.restore();
}

// Draws one tower centred on (x, y) in px with S px per tile. Body only (call paintTowerGround first).
export function paintTower(role: Role, g: G, x: number, y: number, S: number, o: TowerOpts = {}) {
  g.save();
  g.translate(x, y); g.scale(S, S);
  g.lineJoin = 'round'; g.lineCap = 'round';
  const a = o.angle ?? -Math.PI / 4;
  const col = ROLE_COLOR[role];
  switch (role) {
    case 'shooter': mgNest(g, a, col, !!o.fire); break;
    case 'bombard': howitzer(g, a, col, !!o.fire); break;
    case 'snare': cryo(g, col); break;
    case 'treasury': bank(g, col); break;
    case 'marksman': sniper(g, a, col, !!o.fire); break;
    case 'rally': radar(g, a, col); break;
    case 'plague': toxin(g, a, col); break;
    case 'storm': arc(g, col, !!o.fire); break;
  }
  g.restore();
}

export const STEEL = { top: '#5a6680', mid: '#283044', bot: '#0b0e16' };
export const DARKSTEEL = { top: '#3c465c', mid: '#1a2030', bot: '#07090e' };
const CONCRETE = { top: '#4a505e', mid: '#2a2e38', bot: '#12141a' };

function mgNest(g: G, a: number, col: string, fire: boolean) {
  // sandbag ring, two staggered courses, open at the back
  const rnd = mulberry32(31);
  circ(g, 0, 0, 0.3); g.fillStyle = '#0c0f15'; g.fill();
  circ(g, 0, 0, 0.3); fillNoise(g, 4, 0.4, 0.1, 0.4, 1);
  // the pit is lit by a cyan work lamp
  pool(g, 0, 0, 0.32, col, 0.45);
  const back = a + Math.PI;
  for (const [R, off, n, bw] of [[0.37, 0, 13, 0.135], [0.3, 0.5, 11, 0.115]] as [number, number, number, number][]) {
    for (let i = 0; i < n; i++) {
      const t = (i + off) / n;
      const ang = back + 0.55 + t * (TAU - 1.1);
      const bx = Math.cos(ang) * R, by = Math.sin(ang) * R;
      g.save(); g.translate(bx, by); g.rotate(ang + Math.PI / 2);
      const L = bw * (1.12 + rnd() * 0.1), W = 0.095;
      g.rotate((rnd() - 0.5) * 0.12);
      solid(g, () => rr(g, -L / 2, -W / 2, L, W, 0.034), { top: '#a4a698', mid: '#62655a', bot: '#24261f', shadow: 0.025, ext: 0.07, bevel: 0.01 });
      // tied ends and a seam crease
      g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 0.006;
      g.beginPath(); g.moveTo(-L / 2 + 0.018, -W * 0.3); g.lineTo(-L / 2 + 0.018, W * 0.3); g.moveTo(L / 2 - 0.018, -W * 0.3); g.lineTo(L / 2 - 0.018, W * 0.3); g.stroke();
      g.strokeStyle = 'rgba(255,255,240,0.12)'; g.beginPath(); g.moveTo(-L * 0.3, -W * 0.18); g.lineTo(L * 0.3, -W * 0.18); g.stroke();
      g.restore();
    }
  }
  // cyan painted marker bag pair at the front
  for (const s of [-0.2, 0.2]) {
    const ang = a + s;
    g.fillStyle = rgba(col, 0.55);
    g.save(); g.translate(Math.cos(ang) * 0.37, Math.sin(ang) * 0.37); g.rotate(ang + Math.PI / 2);
    g.fillRect(-0.04, -0.012, 0.08, 0.024); g.restore();
  }
  // cyan rim light along the inner course
  circ(g, 0, 0, 0.245); g.save(); g.globalCompositeOperation = 'lighter'; glowLine(g, rgba(col, 0.55), 0.012, 0.08, false); g.restore();
  g.save(); g.rotate(a); g.scale(1.22, 1.22);
  // tripod
  g.strokeStyle = '#0a0c10'; g.lineWidth = 0.026;
  for (const la of [0, 2.25, -2.25]) { g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(la) * 0.2, Math.sin(la) * 0.2); g.stroke(); }
  g.strokeStyle = '#5a6476'; g.lineWidth = 0.014;
  for (const la of [0, 2.25, -2.25]) { g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(la) * 0.2, Math.sin(la) * 0.2); g.stroke(); }
  // ammo can with belt
  solid(g, () => rr(g, -0.06, 0.07, 0.13, 0.1, 0.012), { at: [0, 0.12], top: '#5c6656', mid: '#2e342c', bot: '#101210', shadow: 0.025, ext: 0.08, bevel: 0.008 });
  g.fillStyle = col; g.fillRect(-0.05, 0.145, 0.11, 0.014);
  for (let i = 0; i < 6; i++) { const t = i / 5; const bx = 0.0 + t * 0.03, by = 0.07 - t * 0.06; g.fillStyle = i % 2 ? '#8a8f86' : '#b0b4ac'; g.fillRect(bx - 0.012, by - 0.008, 0.024, 0.016); }
  // receiver, grips, barrel with cooling jacket
  solid(g, () => rr(g, -0.17, -0.045, 0.24, 0.09, 0.015), { at: [-0.05, 0], ...STEEL, shadow: 0.035, ext: 0.12, bevel: 0.01 });
  g.strokeStyle = '#3a4252'; g.lineWidth = 0.02;
  g.beginPath(); g.moveTo(-0.17, -0.035); g.lineTo(-0.23, -0.05); g.moveTo(-0.17, 0.035); g.lineTo(-0.23, 0.05); g.stroke();
  solid(g, () => rr(g, 0.06, -0.03, 0.3, 0.06, 0.02), { at: [0.21, 0], ...DARKSTEEL, shadow: 0.03, ext: 0.1, bevel: 0.008 });
  g.fillStyle = 'rgba(0,0,0,0.75)';
  for (let i = 0; i < 7; i++) { circ(g, 0.09 + i * 0.037, 0, 0.009); g.fill(); }
  solid(g, () => rr(g, 0.35, -0.018, 0.12, 0.036, 0.01), { at: [0.41, 0], ...STEEL, shadow: 0.02, ext: 0.05, bevel: 0.006 });
  solid(g, () => rr(g, 0.46, -0.026, 0.04, 0.052, 0.01), { at: [0.48, 0], ...STEEL, shadow: 0.02, ext: 0.03, bevel: 0.006 });
  // sight and status LED
  g.fillStyle = '#0a0c10'; g.fillRect(-0.05, -0.012, 0.06, 0.024);
  led(g, -0.11, 0, 0.016, col, 5);
  g.restore();
  if (fire) {
    const mx = Math.cos(a) * 0.53, my = Math.sin(a) * 0.53;
    g.save(); g.globalCompositeOperation = 'lighter';
    pool(g, mx, my, 0.3, col, 0.6);
    g.translate(mx, my); g.rotate(a);
    g.fillStyle = rad(g, 0, 0, 0, 0.16, [[0, 'rgba(255,255,255,0.95)'], [0.4, rgba(col, 0.6)], [1, rgba(col, 0)]]);
    g.beginPath(); g.moveTo(-0.02, 0); g.lineTo(0.08, -0.07); g.lineTo(0.18, 0); g.lineTo(0.08, 0.07); g.closePath(); g.fill();
    g.restore();
  }
}

function howitzer(g: G, a: number, col: string, fire: boolean) {
  // concrete emplacement pad
  solid(g, () => poly(g, 8, 0.43, Math.PI / 8), { top: '#5a606e', mid: '#33373f', bot: '#14161b', shadow: 0.04, ext: 0.4, bevel: 0.02, edge: rgba(col, 0.6), edgeW: 0.014, glow: 0.08 });
  poly(g, 8, 0.43, Math.PI / 8); fillNoise(g, 9, 0.4, 0.12, 0.4, 1);
  // painted blue hazard ticks on the pad rim
  g.save(); g.globalAlpha = 0.5;
  for (let i = 0; i < 8; i++) { const ang = (i * TAU) / 8 + Math.PI / 8; g.beginPath(); g.arc(0, 0, 0.39, ang - 0.1, ang + 0.1); g.strokeStyle = col; g.lineWidth = 0.025; g.stroke(); }
  g.restore();
  // turntable
  solid(g, () => circ(g, 0, 0, 0.3), { ...DARKSTEEL, shadow: 0.02, ext: 0.3, bevel: 0.015 });
  circ(g, 0, 0, 0.27); g.strokeStyle = rgba(col, 0.45); g.lineWidth = 0.01; g.stroke();
  for (let i = 0; i < 16; i++) { const ang = (i * TAU) / 16; circ(g, Math.cos(ang) * 0.285, Math.sin(ang) * 0.285, 0.008); g.fillStyle = '#7a86a0'; g.fill(); }
  g.save(); g.rotate(a);
  // split trails with recoil spades
  for (const s of [-1, 1]) {
    g.save(); g.rotate(Math.PI + s * 0.38);
    solid(g, () => rr(g, 0.05, -0.035, 0.42, 0.07, 0.015), { at: [0.26, 0], ...STEEL, shadow: 0.04, ext: 0.25, bevel: 0.01 });
    solid(g, () => rr(g, 0.42, -0.08, 0.06, 0.16, 0.01), { at: [0.45, 0], ...DARKSTEEL, shadow: 0.03, ext: 0.08, bevel: 0.008 });
    g.fillStyle = rgba(col, 0.7); g.fillRect(0.2, -0.012, 0.08, 0.024);
    g.restore();
  }
  // carriage + gun shield
  solid(g, () => rr(g, -0.16, -0.13, 0.28, 0.26, 0.03), { ...STEEL, shadow: 0.04, ext: 0.2, bevel: 0.012 });
  solid(g, () => { g.beginPath(); g.moveTo(0.12, -0.22); g.quadraticCurveTo(0.2, 0, 0.12, 0.22); g.lineTo(0.08, 0.22); g.quadraticCurveTo(0.16, 0, 0.08, -0.22); g.closePath(); }, { ...DARKSTEEL, shadow: 0.04, ext: 0.2, bevel: 0.008 });
  // barrel, recuperators, muzzle brake
  solid(g, () => rr(g, -0.24, 0.035, 0.5, 0.04, 0.015), { at: [0.01, 0.055], ...DARKSTEEL, shadow: 0.03, ext: 0.2, bevel: 0.006 });
  solid(g, () => { g.beginPath(); g.moveTo(-0.28, -0.075); g.lineTo(0.18, -0.065); g.lineTo(0.68, -0.045); g.lineTo(0.68, 0.045); g.lineTo(0.18, 0.065); g.lineTo(-0.28, 0.075); g.closePath(); }, { at: [0.2, 0], top: '#6a7896', mid: '#2c3550', bot: '#0b0e18', shadow: 0.06, ext: 0.3, bevel: 0.012, edge: rgba(col, 0.75), edgeW: 0.012, glow: 0.1 });
  // painted blue band along the top of the tube
  g.beginPath(); g.moveTo(0.2, 0); g.lineTo(0.64, 0); g.save(); g.globalCompositeOperation = 'lighter'; glowLine(g, rgba(col, 0.8), 0.018, 0.08); g.restore();
  g.fillStyle = col; g.fillRect(0.46, -0.05, 0.04, 0.1);
  solid(g, () => rr(g, 0.66, -0.06, 0.1, 0.12, 0.015), { at: [0.71, 0], ...STEEL, shadow: 0.04, ext: 0.06, bevel: 0.008 });
  g.fillStyle = '#05070a'; for (const yy of [-0.04, 0.025]) g.fillRect(0.68, yy, 0.06, 0.015);
  // breech glow
  led(g, -0.2, 0, 0.022, col, 4);
  g.restore();
  if (fire) {
    const mx = Math.cos(a) * 0.82, my = Math.sin(a) * 0.82;
    pool(g, mx, my, 0.45, col, 0.55);
    pool(g, mx, my, 0.2, '#ffffff', 0.5);
  }
}

function cryo(g: G, col: string) {
  // steel deck grating
  solid(g, () => rr(g, -0.42, -0.42, 0.84, 0.84, 0.08), { ...DARKSTEEL, shadow: 0.05, ext: 0.42, bevel: 0.02, edge: rgba(col, 0.55), edgeW: 0.012, glow: 0.08 });
  g.save(); rr(g, -0.39, -0.39, 0.78, 0.78, 0.06); g.clip();
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.01;
  for (let k = -0.4; k < 0.42; k += 0.045) { g.beginPath(); g.moveTo(k, -0.42); g.lineTo(k, 0.42); g.stroke(); }
  g.restore();
  // frost creeping over the deck
  const rnd = mulberry32(77);
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) {
    const ang = rnd() * TAU, R = 0.12 + rnd() * 0.3;
    const x = Math.cos(ang) * R, y = Math.sin(ang) * R;
    g.strokeStyle = rgba(col, 0.25 + rnd() * 0.25); g.lineWidth = 0.006;
    for (let k = 0; k < 3; k++) { const b = ang + (k * TAU) / 6; g.beginPath(); g.moveTo(x - Math.cos(b) * 0.03, y - Math.sin(b) * 0.03); g.lineTo(x + Math.cos(b) * 0.03, y + Math.sin(b) * 0.03); g.stroke(); }
  }
  g.restore();
  // three frosted nitrogen tanks
  const tanks: [number, number][] = [];
  for (let i = 0; i < 3; i++) { const ang = -Math.PI / 2 + (i * TAU) / 3 + Math.PI / 3; tanks.push([Math.cos(ang) * 0.24, Math.sin(ang) * 0.24]); }
  // pipes to the nozzle ring
  for (const [tx, ty] of tanks) {
    g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx * 0.3, ty * 0.3);
    g.strokeStyle = '#0a0c12'; g.lineWidth = 0.05; g.stroke();
    g.strokeStyle = '#8fa2c0'; g.lineWidth = 0.028; g.stroke();
    g.strokeStyle = rgba('#ffffff', 0.4); g.lineWidth = 0.008; g.stroke();
  }
  for (const [tx, ty] of tanks) {
    solid(g, () => circ(g, tx, ty, 0.15), { at: [tx, ty], top: '#f2f8ff', mid: '#9fb8d8', bot: '#3a4c6a', shadow: 0.07, ext: 0.16, bevel: 0.02 });
    circ(g, tx, ty, 0.15); fillNoise(g, 21, 0.35, 0.5, 0.15, 1);
    circ(g, tx, ty, 0.13); g.strokeStyle = 'rgba(40,60,90,0.5)'; g.lineWidth = 0.008; g.stroke();
    // dome highlight + valve cap
    circ(g, tx - 0.045, ty - 0.05, 0.05); g.fillStyle = 'rgba(255,255,255,0.45)'; g.fill();
    solid(g, () => circ(g, tx, ty, 0.04), { at: [tx, ty], ...STEEL, shadow: 0.015, ext: 0.04, bevel: 0.008 });
    circ(g, tx, ty, 0.016); g.fillStyle = col; g.fill();
  }
  // nozzle ring
  solid(g, () => circ(g, 0, 0, 0.1), { ...STEEL, shadow: 0.03, ext: 0.1, bevel: 0.012 });
  for (let i = 0; i < 8; i++) {
    const ang = (i * TAU) / 8 + Math.PI / 8;
    g.save(); g.rotate(ang);
    solid(g, () => rr(g, 0.08, -0.017, 0.06, 0.034, 0.008), { at: [0.11, 0], ...STEEL, shadow: 0.015, ext: 0.04, bevel: 0.005 });
    led(g, 0.14, 0, 0.01, col, 3);
    g.restore();
  }
  circ(g, 0, 0, 0.06); g.fillStyle = '#05080e'; g.fill();
  led(g, 0, 0, 0.045, col, 3);
}

function bank(g: G, col: string) {
  // a tall glass office block: long cast shadow, three setback tiers, gold ticker crown
  g.save(); g.fillStyle = 'rgba(0,0,8,0.6)';
  g.beginPath(); g.moveTo(0.42, -0.42); g.lineTo(0.42 + 0.3, -0.42 + 0.42); g.lineTo(0.42 + 0.3, 0.42 + 0.42); g.lineTo(-0.42 + 0.3, 0.42 + 0.42); g.lineTo(-0.42, 0.42); g.closePath(); g.fill();
  g.restore();
  const tier = (h: number, glass: boolean) => {
    solid(g, () => rr(g, -h, -h, h * 2, h * 2, 0.012), glass ? { top: '#4a6290', mid: '#18233e', bot: '#060a16', shadow: 0.04, ext: h, bevel: 0.012 } : { ...DARKSTEEL, shadow: 0.04, ext: h, bevel: 0.012 });
    if (glass) {
      g.save(); rr(g, -h, -h, h * 2, h * 2, 0.012); g.clip();
      // curtain wall mullions and lit office windows
      const rnd = mulberry32(Math.floor(h * 1000));
      for (let k = -h + 0.035; k < h; k += 0.05) {
        g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.006;
        g.beginPath(); g.moveTo(k, -h); g.lineTo(k, h); g.stroke();
        if (rnd() < 0.35) { g.fillStyle = rgba(WINDOW, 0.15 + rnd() * 0.25); g.fillRect(k + 0.006, -h + rnd() * h * 1.6, 0.036, 0.04 + rnd() * 0.08); }
      }
      // sky reflection sweep
      g.fillStyle = lin(g, -h, -h, h, h, [[0, 'rgba(180,200,255,0)'], [0.42, 'rgba(180,200,255,0)'], [0.5, 'rgba(200,215,255,0.18)'], [0.58, 'rgba(180,200,255,0)'], [1, 'rgba(180,200,255,0)']]);
      g.fillRect(-h, -h, h * 2, h * 2);
      g.restore();
    }
  };
  tier(0.43, true);
  // gold ticker band around the first setback
  rr(g, -0.36, -0.36, 0.72, 0.72, 0.01);
  g.save(); g.globalCompositeOperation = 'lighter'; glowLine(g, rgba(col, 0.7), 0.012, 0.08, false); g.restore();
  tier(0.33, true);
  // ticker: LED glyph dashes on the crown edge
  g.save();
  rr(g, -0.33, -0.33, 0.66, 0.66, 0.01); g.clip();
  g.fillStyle = '#0a0a06'; g.fillRect(-0.33, 0.25, 0.66, 0.08); g.fillRect(-0.33, -0.33, 0.66, 0.06);
  const rnd = mulberry32(5);
  for (let xx = -0.31; xx < 0.31; xx += 0.022) {
    for (let r0 = 0; r0 < 3; r0++) if (rnd() < 0.55) { g.fillStyle = rgba(col, 0.6 + rnd() * 0.4); g.fillRect(xx, 0.262 + r0 * 0.02, 0.014, 0.014); }
    if (rnd() < 0.5) { g.fillStyle = rgba(col, 0.5); g.fillRect(xx, -0.315, 0.014, 0.02); }
  }
  g.restore();
  pool(g, 0, 0.29, 0.25, col, 0.3, 1.6, 0.6);
  // crown
  tier(0.2, false);
  rr(g, -0.2, -0.2, 0.4, 0.4, 0.012);
  g.save(); g.globalCompositeOperation = 'lighter'; glowLine(g, col, 0.014, 0.12); g.restore();
  // rooftop vault emblem / gold beacon
  circ(g, 0, 0, 0.1); g.fillStyle = '#0c0b06'; g.fill();
  circ(g, 0, 0, 0.1); g.strokeStyle = rgba(col, 0.8); g.lineWidth = 0.012; g.stroke();
  g.save();
  g.fillStyle = col; g.font = 'bold 0.15px "Chakra Petch", system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = col; g.shadowBlur = 0.08 * pxs(g);
  g.fillText('$', 0, 0.008);
  g.restore();
  for (const [cx, cy] of [[-0.15, -0.15], [0.15, -0.15], [0.15, 0.15], [-0.15, 0.15]]) led(g, cx, cy, 0.012, '#ffffff', 3);
}

function sniper(g: G, a: number, col: string, fire: boolean) {
  // low concrete parapet corner the hide is tucked into
  const rnd = mulberry32(12);
  // camouflage netting draped over the hide
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 0.06 * pxs(g); g.shadowOffsetX = 0.03 * pxs(g); g.shadowOffsetY = 0.05 * pxs(g);
  blob(g, -0.02, 0.02, 0.37, rnd, 0.3, 16); g.fillStyle = '#1a2422'; g.fill();
  g.restore();
  const net = mulberry32(12);
  g.save();
  blob(g, -0.02, 0.02, 0.37, net, 0.3, 16); g.clip();
  g.fillStyle = lin(g, -0.4, -0.4, 0.4, 0.4, [[0, '#4e6458'], [1, '#18221e']]); g.fillRect(-0.5, -0.5, 1, 1);
  const pal = ['#34463a', '#1c2822', '#5a6e5e', '#26322e', '#44564a'];
  for (let i = 0; i < 26; i++) { blob(g, -0.4 + rnd() * 0.8, -0.4 + rnd() * 0.8, 0.05 + rnd() * 0.08, rnd, 0.7, 7); g.fillStyle = pal[i % pal.length]; g.fill(); }
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.005;
  g.beginPath();
  for (let k = -0.6; k < 0.6; k += 0.04) { g.moveTo(k, -0.5); g.lineTo(k + 0.5, 0.5); g.moveTo(k + 0.5, -0.5); g.lineTo(k, 0.5); }
  g.stroke();
  // ridge highlight where the net sags over the shooter
  g.fillStyle = rad(g, -0.1, -0.1, 0, 0.3, [[0, 'rgba(170,210,200,0.12)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(-0.5, -0.5, 1, 1);
  g.restore();
  // frayed leaf strips on the rim
  for (let i = 0; i < 22; i++) {
    const ang = rnd() * TAU, R = 0.33 + rnd() * 0.05;
    g.strokeStyle = pal[i % pal.length]; g.lineWidth = 0.018;
    g.beginPath(); g.moveTo(Math.cos(ang) * R, Math.sin(ang) * R); g.lineTo(Math.cos(ang + 0.1) * (R + 0.06), Math.sin(ang + 0.1) * (R + 0.06)); g.stroke();
  }
  g.save(); g.rotate(a);
  // rifle: stock, receiver, scope, very long barrel, muzzle brake, bipod
  solid(g, () => { g.beginPath(); g.moveTo(-0.3, -0.04); g.lineTo(-0.12, -0.03); g.lineTo(-0.12, 0.03); g.lineTo(-0.3, 0.05); g.closePath(); }, { at: [-0.21, 0], ...DARKSTEEL, shadow: 0.025, ext: 0.1, bevel: 0.006 });
  g.fillStyle = col; g.fillRect(-0.26, -0.035, 0.03, 0.075);
  solid(g, () => rr(g, -0.13, -0.03, 0.2, 0.06, 0.012), { at: [-0.03, 0], ...STEEL, shadow: 0.025, ext: 0.1, bevel: 0.006 });
  // bipod legs splayed forward
  g.strokeStyle = '#0a0c10'; g.lineWidth = 0.022;
  g.beginPath(); g.moveTo(0.3, 0); g.lineTo(0.4, -0.11); g.moveTo(0.3, 0); g.lineTo(0.4, 0.11); g.stroke();
  g.strokeStyle = '#6a7488'; g.lineWidth = 0.011;
  g.beginPath(); g.moveTo(0.3, 0); g.lineTo(0.4, -0.11); g.moveTo(0.3, 0); g.lineTo(0.4, 0.11); g.stroke();
  solid(g, () => rr(g, 0.06, -0.016, 0.66, 0.032, 0.012), { at: [0.39, 0], ...DARKSTEEL, shadow: 0.03, ext: 0.3, bevel: 0.005 });
  g.strokeStyle = 'rgba(200,220,255,0.3)'; g.lineWidth = 0.005; g.beginPath(); g.moveTo(0.08, -0.008); g.lineTo(0.7, -0.008); g.stroke();
  solid(g, () => rr(g, 0.7, -0.03, 0.07, 0.06, 0.01), { at: [0.735, 0], ...STEEL, shadow: 0.02, ext: 0.04, bevel: 0.006 });
  g.fillStyle = '#04060a'; g.fillRect(0.715, -0.03, 0.012, 0.06); g.fillRect(0.745, -0.03, 0.012, 0.06);
  // scope with mint lens
  solid(g, () => rr(g, -0.08, -0.028, 0.24, 0.056, 0.026), { at: [0.04, 0], ...STEEL, shadow: 0.03, ext: 0.12, bevel: 0.008 });
  solid(g, () => rr(g, 0.13, -0.036, 0.05, 0.072, 0.02), { at: [0.155, 0], ...STEEL, shadow: 0.02, ext: 0.04, bevel: 0.006 });
  led(g, 0.175, 0, 0.026, col, 5);
  // laser sight
  g.save(); g.globalCompositeOperation = 'lighter';
  g.beginPath(); g.moveTo(0.78, 0); g.lineTo(1.5, 0);
  g.strokeStyle = lin(g, 0.78, 0, 1.5, 0, [[0, rgba(col, 0.7)], [1, rgba(col, 0)]]); g.lineWidth = 0.012; g.stroke();
  g.restore();
  g.restore();
  if (fire) {
    const mx = Math.cos(a) * 0.8, my = Math.sin(a) * 0.8;
    pool(g, mx, my, 0.3, col, 0.6);
  }
}

function radar(g: G, a: number, col: string) {
  // square lattice mast seen from above: four legs, cross bracing, a grated platform
  solid(g, () => rr(g, -0.36, -0.36, 0.72, 0.72, 0.03), { ...CONCRETE, shadow: 0.03, ext: 0.33, bevel: 0.015, edge: rgba(col, 0.45), edgeW: 0.012, glow: 0.08 });
  rr(g, -0.33, -0.33, 0.66, 0.66, 0.03); fillNoise(g, 41, 0.4, 0.1, 0.4, 1);
  g.strokeStyle = '#06080c'; g.lineWidth = 0.03;
  const L = 0.27;
  g.beginPath(); g.moveTo(-L, -L); g.lineTo(L, L); g.moveTo(L, -L); g.lineTo(-L, L); g.rect(-L, -L, L * 2, L * 2); g.stroke();
  g.strokeStyle = '#8a96ae'; g.lineWidth = 0.014;
  g.beginPath(); g.moveTo(-L, -L); g.lineTo(L, L); g.moveTo(L, -L); g.lineTo(-L, L); g.rect(-L, -L, L * 2, L * 2); g.stroke();
  // second bracing level, smaller (perspective of height)
  g.strokeStyle = 'rgba(160,175,205,0.7)'; g.lineWidth = 0.01;
  g.beginPath(); g.rect(-0.18, -0.18, 0.36, 0.36); g.moveTo(-0.18, 0); g.lineTo(0, -0.18); g.lineTo(0.18, 0); g.lineTo(0, 0.18); g.closePath(); g.stroke();
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) solid(g, () => circ(g, sx * L, sy * L, 0.035), { at: [sx * L, sy * L], ...STEEL, shadow: 0.02, ext: 0.04, bevel: 0.008 });
  // white status lights on the legs
  for (const [sx, sy] of [[-1, -1], [1, 1]]) led(g, sx * L, sy * L, 0.014, col, 4);
  // rotating dish (top view of a parabolic bar antenna) on a central bearing
  solid(g, () => circ(g, 0, 0, 0.1), { ...STEEL, shadow: 0.04, ext: 0.1, bevel: 0.01 });
  g.save(); g.rotate(a);
  // feed arm
  g.strokeStyle = '#0a0c10'; g.lineWidth = 0.03; g.beginPath(); g.moveTo(0, 0); g.lineTo(0.3, 0); g.stroke();
  g.strokeStyle = '#9aa6c0'; g.lineWidth = 0.014; g.beginPath(); g.moveTo(0, 0); g.lineTo(0.3, 0); g.stroke();
  solid(g, () => rr(g, 0.28, -0.03, 0.05, 0.06, 0.01), { at: [0.305, 0], ...STEEL, shadow: 0.02, ext: 0.04, bevel: 0.006 });
  // reflector: curved bar spanning wider than the mast
  const dish = () => { g.beginPath(); g.moveTo(0.03, -0.5); g.quadraticCurveTo(0.22, 0, 0.03, 0.5); g.lineTo(-0.1, 0.5); g.quadraticCurveTo(0.09, 0, -0.1, -0.5); g.closePath(); };
  solid(g, dish, { at: [0.03, 0], top: '#e8eef8', mid: '#8892a8', bot: '#2a3040', shadow: 0.08, ext: 0.4, bevel: 0.012, edge: rgba(col, 0.8), edgeW: 0.01, glow: 0.1 });
  g.save(); dish(); g.clip();
  g.strokeStyle = 'rgba(20,28,44,0.6)'; g.lineWidth = 0.006;
  for (let k = -0.44; k < 0.46; k += 0.055) { g.beginPath(); g.moveTo(-0.15, k); g.lineTo(0.2, k); g.stroke(); }
  g.restore();
  led(g, -0.035, -0.49, 0.016, col, 4);
  led(g, -0.035, 0.49, 0.016, col, 4);
  g.restore();
  led(g, 0, 0, 0.03, col, 4);
}

function toxin(g: G, a: number, col: string) {
  // skid with two hazard-striped tanks, a hose reel and a swivel nozzle
  solid(g, () => rr(g, -0.42, -0.4, 0.84, 0.8, 0.04), { ...DARKSTEEL, shadow: 0.05, ext: 0.42, bevel: 0.018, edge: rgba(col, 0.5), edgeW: 0.012, glow: 0.08 });
  for (const [bx, by] of [[-0.37, -0.35], [0.37, -0.35], [0.37, 0.35], [-0.37, 0.35]]) { circ(g, bx, by, 0.012); g.fillStyle = '#7a86a0'; g.fill(); }
  // green puddle drip on the deck
  pool(g, 0.24, 0.22, 0.14, col, 0.35);
  for (const tx of [-0.25, -0.03]) {
    const tank = () => rr(g, tx - 0.095, -0.34, 0.19, 0.68, 0.095);
    solid(g, tank, { at: [tx, 0], top: '#6a7a60', mid: '#2a3426', bot: '#0c100a', shadow: 0.06, ext: 0.35, bevel: 0.015 });
    g.save(); tank(); g.clip();
    // hazard stripes (green on black) at both ends
    for (const y0 of [-0.34, 0.2]) {
      g.fillStyle = '#0a0d08'; g.fillRect(tx - 0.1, y0, 0.2, 0.14);
      g.fillStyle = rgba(col, 0.85);
      for (let k = -3; k < 6; k++) { g.beginPath(); g.moveTo(tx - 0.1 + k * 0.05, y0 + 0.14); g.lineTo(tx - 0.1 + k * 0.05 + 0.025, y0 + 0.14); g.lineTo(tx - 0.1 + k * 0.05 + 0.025 + 0.14, y0); g.lineTo(tx - 0.1 + k * 0.05 + 0.14, y0); g.closePath(); g.fill(); }
    }
    // cylinder shading
    g.fillStyle = lin(g, tx - 0.1, 0, tx + 0.1, 0, [[0, 'rgba(0,0,0,0.5)'], [0.35, 'rgba(255,255,255,0.12)'], [0.55, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.6)']]);
    g.fillRect(tx - 0.1, -0.35, 0.2, 0.7);
    g.restore();
    // trefoil hazard mark
    g.save(); g.translate(tx, 0.0);
    circ(g, 0, 0, 0.055); g.fillStyle = '#0a0d08'; g.fill();
    g.fillStyle = col;
    for (let i = 0; i < 3; i++) { const b = -Math.PI / 2 + (i * TAU) / 3; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 0.045, b - 0.45, b + 0.45); g.closePath(); g.fill(); }
    circ(g, 0, 0, 0.012); g.fillStyle = '#0a0d08'; g.fill();
    g.restore();
    solid(g, () => circ(g, tx, -0.27, 0.028), { at: [tx, -0.27], ...STEEL, shadow: 0.015, ext: 0.03, bevel: 0.006 });
  }
  // vial rack
  for (let i = 0; i < 4; i++) { led(g, 0.18 + i * 0.05, -0.3, 0.016, col, 3); }
  // hose from the tanks to the nozzle turret
  const nx = 0.24, ny = 0.08;
  g.beginPath(); g.moveTo(-0.03, -0.27); g.bezierCurveTo(0.12, -0.3, 0.3, -0.18, 0.18, -0.06); g.bezierCurveTo(0.08, 0.04, 0.12, 0.12, nx, ny);
  g.strokeStyle = '#05070a'; g.lineWidth = 0.045; g.stroke();
  g.strokeStyle = '#2e3a2a'; g.lineWidth = 0.028; g.stroke();
  g.strokeStyle = rgba(col, 0.35); g.lineWidth = 0.008; g.stroke();
  solid(g, () => circ(g, nx, ny, 0.09), { at: [nx, ny], ...STEEL, shadow: 0.04, ext: 0.09, bevel: 0.01 });
  g.save(); g.translate(nx, ny); g.rotate(a);
  solid(g, () => rr(g, -0.02, -0.025, 0.3, 0.05, 0.02), { at: [0.13, 0], ...STEEL, shadow: 0.03, ext: 0.12, bevel: 0.006 });
  solid(g, () => { g.beginPath(); g.moveTo(0.27, -0.035); g.lineTo(0.35, -0.05); g.lineTo(0.35, 0.05); g.lineTo(0.27, 0.035); g.closePath(); }, { at: [0.31, 0], ...STEEL, shadow: 0.02, ext: 0.05, bevel: 0.005 });
  led(g, 0.35, 0, 0.018, col, 4);
  g.restore();
  led(g, nx, ny, 0.025, col, 3);
}

function arc(g: G, col: string, fire: boolean) {
  // concrete pad, two capacitor banks, twin electrodes on insulator stacks
  solid(g, () => rr(g, -0.42, -0.42, 0.84, 0.84, 0.05), { ...CONCRETE, shadow: 0.05, ext: 0.42, bevel: 0.02, edge: rgba(col, 0.5), edgeW: 0.012, glow: 0.08 });
  rr(g, -0.42, -0.42, 0.84, 0.84, 0.05); fillNoise(g, 51, 0.4, 0.1, 0.4, 1);
  // violet hazard edge
  g.save(); rr(g, -0.42, -0.42, 0.84, 0.84, 0.05); g.clip();
  g.strokeStyle = rgba(col, 0.4); g.lineWidth = 0.025; g.setLineDash([0.05, 0.04]);
  rr(g, -0.39, -0.39, 0.78, 0.78, 0.04); g.stroke(); g.setLineDash([]);
  g.restore();
  for (const by of [-0.27, 0.27]) {
    solid(g, () => rr(g, -0.33, by - 0.1, 0.66, 0.2, 0.02), { at: [0, by], ...DARKSTEEL, shadow: 0.04, ext: 0.33, bevel: 0.01 });
    for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) {
      const cx = -0.26 + i * 0.13, cy = by - 0.045 + j * 0.09;
      solid(g, () => circ(g, cx, cy, 0.038), { at: [cx, cy], top: '#6a7088', mid: '#2a2e40', bot: '#0c0d14', shadow: 0.012, ext: 0.04, bevel: 0.006 });
      circ(g, cx, cy, 0.03); g.save(); g.globalCompositeOperation = 'lighter'; glowLine(g, rgba(col, 0.7), 0.008, 0.05, false); g.restore();
      circ(g, cx - 0.008, cy - 0.008, 0.008); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fill();
    }
  }
  // bus bars from the banks to the electrodes
  g.strokeStyle = '#05060a'; g.lineWidth = 0.035;
  g.beginPath(); g.moveTo(-0.2, -0.17); g.lineTo(-0.2, 0.17); g.moveTo(0.2, -0.17); g.lineTo(0.2, 0.17); g.stroke();
  g.strokeStyle = '#8a7fb0'; g.lineWidth = 0.016; g.stroke();
  for (const ex of [-0.2, 0.2]) {
    // ribbed insulator stack
    for (let k = 0; k < 4; k++) {
      const r0 = 0.125 - k * 0.014;
      solid(g, () => circ(g, ex, 0, r0), { at: [ex, 0], top: '#c8c0e0', mid: '#5a5478', bot: '#1a1828', shadow: k === 0 ? 0.06 : 0.012, ext: r0, bevel: 0.006 });
    }
    // electrode sphere
    solid(g, () => circ(g, ex, 0, 0.075), { at: [ex, 0], top: '#ffffff', mid: '#b0a8d0', bot: '#3a3458', shadow: 0.02, ext: 0.08, bevel: 0.01, edge: col, edgeW: 0.014, glow: 0.2 });
    led(g, ex, 0, 0.03, col, 6);
  }
  // the arc between the electrodes
  const rnd = mulberry32(fire ? 3 : 8);
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let s = 0; s < 2; s++) {
    g.beginPath(); g.moveTo(-0.13, 0);
    for (let k = 1; k < 8; k++) g.lineTo(-0.13 + (0.26 * k) / 8, (rnd() - 0.5) * 0.14);
    g.lineTo(0.13, 0);
    glowLine(g, rgba(col, s ? 0.6 : 1), s ? 0.012 : 0.024, 0.18);
  }
  g.restore();
  pool(g, 0, 0, 0.4, col, 0.5);
}

// ------------------------------------------------------------------ the boss: a Tank in ember style

export function paintBoss(g: G, x: number, y: number, S: number, ang = 0, hp = 0.72) {
  g.save();
  g.translate(x, y); g.scale(S, S);
  g.lineJoin = 'round'; g.lineCap = 'round';
  const px = pxs(g);
  const EDGE = '#FF4A2A', HOT = '#FFB070', DEEP = '#2a0a08';
  // heat halo
  g.save(); g.globalCompositeOperation = 'lighter';
  g.fillStyle = rad(g, 0, 0, 0, 1.25, [[0, 'rgba(255,60,30,0.35)'], [0.4, 'rgba(220,30,30,0.16)'], [1, 'rgba(160,10,30,0)']]);
  circ(g, 0, 0, 1.25); g.fill();
  g.restore();
  g.save();
  g.rotate(ang);
  // hot exhaust plume behind (in -x)
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const s of [-0.18, 0.18]) {
    g.save(); g.translate(-0.66, s); g.scale(1.8, 0.8);
    g.fillStyle = rad(g, 0, 0, 0, 0.22, [[0, 'rgba(255,230,190,0.9)'], [0.25, 'rgba(255,140,60,0.6)'], [0.6, 'rgba(255,60,30,0.2)'], [1, 'rgba(200,20,20,0)']]);
    circ(g, -0.05, 0, 0.22); g.fill(); g.restore();
  }
  g.restore();
  const hull = () => { g.beginPath(); g.moveTo(-0.6, -0.3); g.lineTo(0.5, -0.3); g.lineTo(0.62, -0.18); g.lineTo(0.62, 0.18); g.lineTo(0.5, 0.3); g.lineTo(-0.6, 0.3); g.closePath(); };
  // tracks
  for (const s of [-1, 1]) {
    const tr = () => rr(g, -0.64, s * 0.4 - 0.11, 1.28, 0.22, 0.08);
    g.save(); g.shadowColor = 'rgba(0,0,0,0.9)'; g.shadowBlur = 0.08 * px; g.shadowOffsetY = 0.05 * px; tr(); g.fillStyle = '#050102'; g.fill(); g.restore();
    tr(); g.fillStyle = lin(g, 0, s * 0.4 - 0.11, 0, s * 0.4 + 0.11, [[0, '#1c0a0a'], [0.5, '#2c0e0c'], [1, '#100405']]); g.fill();
    g.save(); tr(); g.clip();
    for (let k = -0.64; k < 0.66; k += 0.055) {
      g.fillStyle = '#0a0304'; g.fillRect(k, s * 0.4 - 0.11, 0.022, 0.22);
      g.fillStyle = 'rgba(255,90,40,0.28)'; g.fillRect(k + 0.024, s * 0.4 - 0.11, 0.008, 0.22);
    }
    g.restore();
    g.save(); g.shadowColor = EDGE; g.shadowBlur = 0.08 * px; tr(); g.strokeStyle = rgba(EDGE, 0.85); g.lineWidth = 0.02; g.stroke(); g.restore();
  }
  // hull
  g.save(); g.shadowColor = 'rgba(0,0,0,0.9)'; g.shadowBlur = 0.1 * px; g.shadowOffsetY = 0.06 * px; hull(); g.fillStyle = '#050102'; g.fill(); g.restore();
  hull(); g.fillStyle = lin(g, -0.5, -0.4, 0.5, 0.4, [[0, '#4a1612'], [0.5, '#22090a'], [1, '#0c0304']]); g.fill();
  g.save(); hull(); g.clip();
  g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 0.012;
  g.beginPath(); g.moveTo(0.38, -0.3); g.lineTo(0.38, 0.3); g.moveTo(-0.42, -0.3); g.lineTo(-0.42, 0.3); g.stroke();
  // engine deck grilles glowing hot at the back
  for (let k = 0; k < 5; k++) { g.fillStyle = rgba('#FF6A2A', 0.55 - k * 0.07); g.fillRect(-0.58, -0.2 + k * 0.085, 0.13, 0.03); }
  // ember heat bleeding through the armour from the engine, molten seams
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = rad(g, -0.5, 0, 0, 0.6, [[0, 'rgba(255,90,40,0.35)'], [1, 'rgba(255,40,20,0)']]); g.fillRect(-0.7, -0.4, 1.4, 0.8);
  const sr = mulberry32(44);
  g.lineWidth = 0.008;
  for (let k = 0; k < 7; k++) {
    let x = -0.5 + sr() * 0.9, y = (sr() - 0.5) * 0.5;
    g.beginPath(); g.moveTo(x, y);
    for (let q = 0; q < 4; q++) { x += (sr() - 0.3) * 0.08; y += (sr() - 0.5) * 0.08; g.lineTo(x, y); }
    g.strokeStyle = rgba('#FF7A3A', 0.25 + sr() * 0.3); g.stroke();
  }
  g.globalCompositeOperation = 'source-over';
  // side skirts' bolts
  for (let k = -0.5; k <= 0.45; k += 0.19) for (const yy of [-0.27, 0.27]) { circ(g, k, yy, 0.013); g.fillStyle = '#5a2016'; g.fill(); }
  g.restore();
  g.save(); g.shadowColor = EDGE; g.shadowBlur = 0.14 * px; hull(); g.strokeStyle = EDGE; g.lineWidth = 0.03; g.stroke(); g.restore();
  hull(); g.strokeStyle = rgba(HOT, 0.8); g.lineWidth = 0.01; g.stroke();
  // turret
  g.save(); g.translate(0.02, 0);
  const tur = () => { g.beginPath(); g.moveTo(-0.28, -0.2); g.lineTo(0.08, -0.25); g.quadraticCurveTo(0.28, -0.22, 0.3, -0.06); g.lineTo(0.3, 0.06); g.quadraticCurveTo(0.28, 0.22, 0.08, 0.25); g.lineTo(-0.28, 0.2); g.quadraticCurveTo(-0.4, 0, -0.28, -0.2); g.closePath(); };
  // barrel
  const brl = () => rr(g, 0.2, -0.055, 0.9, 0.11, 0.03);
  g.save(); g.shadowColor = 'rgba(0,0,0,0.9)'; g.shadowBlur = 0.08 * px; g.shadowOffsetY = 0.08 * px; brl(); g.fillStyle = '#050102'; g.fill(); g.restore();
  brl(); g.fillStyle = lin(g, 0, -0.04, 0, 0.04, [[0, '#4a1a14'], [0.5, '#1e0808'], [1, '#0a0203']]); g.fill();
  g.save(); g.shadowColor = EDGE; g.shadowBlur = 0.08 * px; brl(); g.strokeStyle = rgba(EDGE, 0.9); g.lineWidth = 0.016; g.stroke(); g.restore();
  rr(g, 0.6, -0.055, 0.08, 0.11, 0.02); g.fillStyle = DEEP; g.fill(); g.strokeStyle = EDGE; g.lineWidth = 0.012; g.stroke();
  rr(g, 1.02, -0.07, 0.12, 0.14, 0.02); g.fillStyle = DEEP; g.fill(); g.strokeStyle = EDGE; g.lineWidth = 0.014; g.stroke();
  // muzzle glow
  g.save(); g.globalCompositeOperation = 'lighter';
  g.fillStyle = rad(g, 1.13, 0, 0, 0.12, [[0, 'rgba(255,200,150,0.8)'], [1, 'rgba(255,60,30,0)']]); circ(g, 1.13, 0, 0.12); g.fill(); g.restore();
  g.save(); g.shadowColor = 'rgba(0,0,0,0.9)'; g.shadowBlur = 0.1 * px; g.shadowOffsetY = 0.06 * px; tur(); g.fillStyle = '#050102'; g.fill(); g.restore();
  tur(); g.fillStyle = lin(g, -0.3, -0.25, 0.25, 0.25, [[0, '#5a1c14'], [0.5, '#260a0a'], [1, '#0e0304']]); g.fill();
  g.save(); g.shadowColor = EDGE; g.shadowBlur = 0.12 * px; tur(); g.strokeStyle = EDGE; g.lineWidth = 0.026; g.stroke(); g.restore();
  tur(); g.strokeStyle = rgba(HOT, 0.85); g.lineWidth = 0.009; g.stroke();
  // hatches and a hot vision block
  circ(g, -0.12, -0.07, 0.07); g.fillStyle = '#160505'; g.fill(); g.strokeStyle = rgba(EDGE, 0.7); g.lineWidth = 0.01; g.stroke();
  circ(g, -0.12, 0.09, 0.05); g.fillStyle = '#160505'; g.fill(); g.strokeStyle = rgba(EDGE, 0.5); g.lineWidth = 0.008; g.stroke();
  g.fillStyle = rad(g, 0.08, 0, 0, 0.09, [[0, '#fff0e0'], [0.4, '#FF9A50'], [1, 'rgba(255,60,30,0)']]);
  circ(g, 0.08, 0, 0.09); g.fill();
  // commander's machine gun and whip antenna
  g.strokeStyle = '#0a0203'; g.lineWidth = 0.025; g.beginPath(); g.moveTo(-0.12, -0.07); g.lineTo(0.08, -0.17); g.stroke();
  g.strokeStyle = rgba(EDGE, 0.8); g.lineWidth = 0.008; g.stroke();
  g.strokeStyle = rgba(HOT, 0.5); g.lineWidth = 0.006; g.beginPath(); g.moveTo(-0.24, 0.15); g.lineTo(-0.62, 0.32); g.stroke();
  g.restore();
  g.restore();
  // health arc
  const R = 0.98;
  g.lineCap = 'round';
  g.lineWidth = 0.09; g.strokeStyle = 'rgba(20,4,10,0.85)';
  circ(g, 0, 0, R); g.stroke();
  g.lineWidth = 0.055;
  g.save(); g.shadowColor = '#FF3D6A'; g.shadowBlur = 0.1 * px;
  g.strokeStyle = '#FF3D5A'; g.beginPath(); g.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + TAU * hp); g.stroke();
  g.restore();
  g.restore();
}

// ------------------------------------------------------------------ the board

export interface BoardTower { role: Role; c: number; r: number; x: number; y: number; ang: number; tgt: { x: number; y: number } | null }
export interface BoardOpts {
  towers?: boolean; swarm?: boolean; fx?: boolean;
  // optional hooks (used by mixed.ts): replace a tower's body painter, skip a tower's attack, run extra art after the towers
  towerPainter?: (t: BoardTower, g: G, xPx: number, yPx: number, S: number) => boolean;
  skipAttack?: (t: BoardTower) => boolean;
  afterTowers?: (g: G, towers: BoardTower[], enemies: Enemy[], boss: { x: number; y: number }) => void;
}

export function paintBoard(g: G, S = 78, o: BoardOpts = {}) {
  const P = buildPath();
  const W = COLS * S, H = ROWS * S;
  const rnd = mulberry32(0x4d0d);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#05070d'; g.fillRect(0, 0, W, H);
  g.setTransform(S, 0, 0, S, 0, 0);
  g.lineCap = 'round'; g.lineJoin = 'round';

  const puddles: [number, number, number, number, number][] = [];
  // ---- 1. pavement everywhere, the street on top
  pavement(g, 0, 0, COLS, ROWS, 101);
  // kerb stones and gutter
  lanePath(g, P); g.strokeStyle = '#3a4254'; g.lineWidth = 1.07; g.stroke();
  lanePath(g, P); g.strokeStyle = '#0a0c12'; g.lineWidth = 1.02; g.stroke();
  // asphalt layer drawn on its own canvas and masked to the street
  {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const q = c.getContext('2d')!;
    q.setTransform(S, 0, 0, S, 0, 0);
    q.lineCap = 'round'; q.lineJoin = 'round';
    q.fillStyle = '#0e121b'; q.fillRect(0, 0, COLS, ROWS);
    q.beginPath(); q.rect(0, 0, COLS, ROWS); fillNoise(q, 202, 0.7, 0.16, 0.5, 1);
    q.beginPath(); q.rect(0, 0, COLS, ROWS); fillNoise(q, 203, 0.25, 0.05, 0.35, 2);
    // tyre-worn darker tracks
    for (const off of [-0.28, 0.28]) { lanePath(q, P, off); q.strokeStyle = 'rgba(0,0,6,0.22)'; q.lineWidth = 0.14; q.stroke(); }
    // patched tarmac
    for (const [d, off, len, wid] of [[4.2, 0.12, 0.7, 0.35], [11.5, -0.18, 0.5, 0.4], [17.8, 0.05, 1.1, 0.5], [26.5, -0.2, 0.6, 0.32], [31.8, 0.15, 0.8, 0.4], [36.5, 0, 0.5, 0.6], [8.6, 0.25, 0.4, 0.3]] as [number, number, number, number][]) {
      const p = at(P, d, off);
      q.save(); q.translate(p.x, p.y); q.rotate(Math.atan2(p.hy, p.hx));
      q.beginPath(); q.rect(-len / 2, -wid / 2, len, wid);
      q.fillStyle = '#0d1119'; q.fill();
      fillNoise(q, 207, 0.6, 0.1, 0.5, 1);
      q.strokeStyle = 'rgba(0,0,0,0.75)'; q.lineWidth = 0.022; q.strokeRect(-len / 2, -wid / 2, len, wid);
      q.strokeStyle = 'rgba(120,140,180,0.12)'; q.lineWidth = 0.008; q.strokeRect(-len / 2 + 0.015, -wid / 2 + 0.015, len, wid);
      q.restore();
    }
    // cracks
    q.strokeStyle = 'rgba(0,0,0,0.6)'; q.lineWidth = 0.008;
    for (let k = 0; k < 22; k++) {
      const p = at(P, rnd() * P.len, (rnd() - 0.5) * 0.8);
      let x = p.x, y = p.y; q.beginPath(); q.moveTo(x, y);
      for (let s = 0; s < 5; s++) { x += (rnd() - 0.5) * 0.16; y += (rnd() - 0.5) * 0.16; q.lineTo(x, y); }
      q.stroke();
    }
    // puddles: dark glossy pools that will catch the lamp light
    for (let k = 0; k < 34; k++) {
      const p = at(P, 0.8 + rnd() * (P.len - 2), (rnd() - 0.5) * 0.75);
      const r0 = 0.06 + rnd() * 0.16;
      const sd = Math.floor(rnd() * 1e6);
      puddles.push([p.x, p.y, Math.atan2(p.hy, p.hx), r0, sd]);
      q.save(); q.translate(p.x, p.y); q.rotate(Math.atan2(p.hy, p.hx)); q.scale(1.7, 1);
      blob(q, 0, 0, r0, mulberry32(sd), 0.5, 10);
      q.fillStyle = rad(q, -r0 * 0.3, -r0 * 0.3, 0, r0 * 1.2, [[0, 'rgba(90,120,180,0.32)'], [0.7, 'rgba(40,60,110,0.22)'], [1, 'rgba(20,30,60,0.1)']]);
      q.fill();
      q.restore();
    }
    // lane markings: dashed centre line, solid edge lines
    const paint = 'rgba(225,232,245,0.62)';
    lanePath(q, P, 0, 30); q.setLineDash([0.32, 0.26]); q.strokeStyle = paint; q.lineWidth = 0.04; q.stroke(); q.setLineDash([]);
    for (const off of [-0.41, 0.41]) { lanePath(q, P, off, 20); q.strokeStyle = 'rgba(225,232,245,0.42)'; q.lineWidth = 0.025; q.stroke(); }
    // arrows painted in the travel direction
    for (const d of [5.8, 15.0, 25.2, 33.2, 38.0]) {
      for (const off of [-0.2, 0.2]) {
        const p = at(P, d, off);
        q.save(); q.translate(p.x, p.y); q.rotate(Math.atan2(p.hy, p.hx));
        q.beginPath(); q.moveTo(0.16, 0); q.lineTo(0.03, -0.07); q.lineTo(0.03, -0.025); q.lineTo(-0.17, -0.025); q.lineTo(-0.17, 0.025); q.lineTo(0.03, 0.025); q.lineTo(0.03, 0.07); q.closePath();
        q.fillStyle = 'rgba(225,232,245,0.5)'; q.fill();
        q.restore();
      }
    }
    // zebra crossings (+ stop lines) where people cross between park/plaza and lot, and at the top
    for (const d of [23.95 + 3.2, 8.2]) {
      const p = at(P, d, 0);
      q.save(); q.translate(p.x, p.y); q.rotate(Math.atan2(p.hy, p.hx));
      q.fillStyle = '#0e121b'; q.fillRect(-0.24, -0.5, 0.48, 1);
      q.beginPath(); q.rect(-0.24, -0.5, 0.48, 1); fillNoise(q, 202, 0.7, 0.16, 0.5, 1);
      for (let k = -4; k <= 4; k++) { q.fillStyle = 'rgba(228,235,248,0.7)'; q.fillRect(-0.2, k * 0.105 - 0.035, 0.4, 0.07); }
      q.fillStyle = 'rgba(228,235,248,0.55)'; q.fillRect(-0.36, -0.45, 0.04, 0.9);
      q.restore();
    }
    // manholes and drain grates
    for (const [d, off] of [[3.0, -0.15], [10.0, 0.18], [19.2, -0.2], [24.6, 0.15], [29.4, -0.15], [34.8, 0.2]] as [number, number][]) {
      const p = at(P, d, off);
      q.save(); q.translate(p.x, p.y);
      circ(q, 0, 0, 0.1); q.fillStyle = '#0a0d14'; q.fill();
      circ(q, 0, 0, 0.1); q.strokeStyle = '#3a4356'; q.lineWidth = 0.014; q.stroke();
      q.strokeStyle = 'rgba(130,150,190,0.3)'; q.lineWidth = 0.006;
      for (let k = -2; k <= 2; k++) { q.beginPath(); q.moveTo(-0.08, k * 0.03); q.lineTo(0.08, k * 0.03); q.stroke(); q.beginPath(); q.moveTo(k * 0.03, -0.08); q.lineTo(k * 0.03, 0.08); q.stroke(); }
      q.restore();
    }
    for (let d = 1.4; d < P.len - 1; d += 2.3) {
      const p = at(P, d, 0.46);
      q.save(); q.translate(p.x, p.y); q.rotate(Math.atan2(p.hy, p.hx));
      q.fillStyle = '#05070b'; q.fillRect(-0.07, -0.03, 0.14, 0.05);
      q.strokeStyle = 'rgba(120,140,180,0.3)'; q.lineWidth = 0.005;
      for (let k = -2; k <= 2; k++) { q.beginPath(); q.moveTo(k * 0.025, -0.03); q.lineTo(k * 0.025, 0.02); q.stroke(); }
      q.restore();
    }
    // mask to the street
    q.globalCompositeOperation = 'destination-in';
    lanePath(q, P); q.strokeStyle = '#fff'; q.lineWidth = 1.0; q.stroke();
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); g.restore();
  }
  // kerb highlight (lit upper edge)
  for (const off of [-0.515, 0.515]) { lanePath(g, P, off); g.strokeStyle = 'rgba(170,185,220,0.22)'; g.lineWidth = 0.012; g.stroke(); }

  // ---- 2. city blocks
  // top: two buildings on rows 0-1 (cols 2-9), plus the right strip
  building(g, 2.18, -0.1, 3.0, 1.75, { h: 1.6, tone: '#1a1f2e', finish: 'membrane', seed: 1 });
  building(g, 5.35, -0.1, 3.4, 1.75, { h: 1.2, tone: '#1c2232', finish: 'gravel', seed: 2 });
  building(g, 8.92, -0.1, 1.2, 2.95, { h: 2.2, tone: '#1b2030', finish: 'membrane', seed: 3 });
  // left strip
  building(g, -0.2, 1.55, 1.0, 1.3, { h: 1.4, tone: '#1a1f2c', finish: 'membrane', seed: 4 });
  // block A: rows 3-4, cols 0-7: one long office roof in two sections (towers stand on it)
  building(g, 0.15, 3.15, 3.78, 1.7, { h: 0.9, tone: '#1c2334', finish: 'membrane', seed: 5 });
  building(g, 4.07, 3.15, 3.78, 1.7, { h: 1.1, tone: '#1a2030', finish: 'membrane', seed: 6 });
  // right strip rows 3-5
  building(g, 9.15, 3.15, 0.95, 2.7, { h: 1.8, tone: '#1b2030', finish: 'gravel', seed: 7 });
  // block B: park (cols 2-4), plaza (cols 5-6), small building + bank plot (cols 7-9)
  grass(g, 2.15, 6.15, 2.75, 1.7, 301);
  plaza(g, 5.0, 6.15, 2.0, 1.7, 302);
  building(g, 7.12, 6.15, 1.6, 0.8, { h: 0.8, tone: '#1c2232', finish: 'gravel', seed: 8 });
  plaza(g, 7.12, 7.05, 1.65, 0.8, 303);
  plaza(g, 8.9, 6.15, 1.2, 1.7, 304);
  // block C: parking lot rows 9-10 cols 0-7 + bottom left
  parkingLot(g, 0.15, 9.15, 7.7, 1.7, 401);
  parkingLot(g, 0.15, 10.85, 3.7, 0.98, 402);
  // right strip rows 8-13: kerbside parking bays + building
  parkingLot(g, 9.12, 8.15, 0.9, 3.7, 403);
  // bottom-left building
  building(g, -0.1, 12.12, 2.15, 2.0, { h: 1.4, tone: '#1a1f2c', finish: 'gravel', seed: 9 });
  // city hall compound: plaza + helipad wing
  plaza(g, 2.2, 11.95, 1.75, 0.9, 501);
  plaza(g, 5.05, 11.95, 1.9, 0.9, 502);
  building(g, 7.1, 11.95, 3.0, 2.2, { h: 0.9, tone: '#1c2232', finish: 'membrane', seed: 10, windows: '' });

  // ---- 3. roof furniture, avoiding tower tiles
  const taken = new Set(PLACEMENT.map(([, c, r]) => `${c},${r}`));
  const free = (x: number, y: number) => !taken.has(`${Math.floor(x)},${Math.floor(y)}`);
  // top buildings
  acUnit(g, 2.75, 0.5, 0.36, 0.22); acUnit(g, 3.3, 0.5, 0.36, 0.22); acUnit(g, 2.75, 0.95, 0.36, 0.22);
  skylight(g, 3.8, 0.2, 0.5, 0.3, 1); skylight(g, 3.8, 0.75, 0.5, 0.3, 0.6); skylight(g, 4.45, 0.2, 0.5, 0.3, 0.2);
  vent(g, 4.7, 1.2, 0.05); vent(g, 4.9, 1.25, 0.04);
  waterTank(g, 6.2, 0.75, 0.28); antenna(g, 7.3, 0.5, 0.5, -0.4); acUnit(g, 7.5, 1.2, 0.4, 0.24); acUnit(g, 8.05, 1.2, 0.4, 0.24);
  vent(g, 6.9, 1.3, 0.05); vent(g, 8.2, 0.4, 0.06);
  antenna(g, 9.5, 0.5, 0.45, 2.3); skylight(g, 9.2, 1.4, 0.55, 0.32, 0.9); vent(g, 9.6, 2.2, 0.05);
  waterTank(g, 0.32, 2.2, 0.2);
  // block A roof props (towers at (2,3), (4,3), (6,3))
  if (free(0.5, 3.5)) { acUnit(g, 0.55, 3.55, 0.4, 0.24); acUnit(g, 0.55, 4.25, 0.4, 0.24); }
  skylight(g, 1.25, 4.15, 0.55, 0.32, 0.8); skylight(g, 2.25, 4.2, 0.6, 0.3, 0.5);
  vent(g, 3.3, 3.4, 0.05); vent(g, 3.5, 4.5, 0.045); acUnit(g, 3.45, 4.0, 0.3, 0.2);
  acUnit(g, 4.6, 4.4, 0.42, 0.24); skylight(g, 5.15, 4.15, 0.6, 0.3, 1);
  vent(g, 5.4, 3.45, 0.06); antenna(g, 5.2, 3.5, 0.35, -2.6);
  acUnit(g, 7.25, 3.6, 0.36, 0.22); acUnit(g, 7.25, 4.2, 0.36, 0.22); vent(g, 6.5, 4.5, 0.05);
  // right strip
  acUnit(g, 9.6, 3.6, 0.3, 0.4); vent(g, 9.5, 4.6, 0.06); waterTank(g, 9.62, 5.15, 0.22);
  // block B: small roof, park trees and paths
  acUnit(g, 7.55, 6.55, 0.36, 0.22); vent(g, 8.25, 6.5, 0.05); skylight(g, 7.95, 6.35, 0.4, 0.22, 0.6);
  // park paths
  g.save();
  g.beginPath(); g.moveTo(2.15, 7.4); g.bezierCurveTo(2.8, 7.3, 3.2, 6.8, 3.5, 6.5); g.moveTo(3.5, 6.5); g.bezierCurveTo(3.9, 6.9, 4.3, 7.3, 4.9, 7.2);
  g.strokeStyle = '#2a3142'; g.lineWidth = 0.16; g.stroke();
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.17; g.setLineDash([0.005, 0.06]); g.stroke(); g.setLineDash([]);
  g.restore();
  // a paved circle in the park for the sniper hide
  circ(g, 3.5, 6.5, 0.42); g.fillStyle = '#232a3a'; g.fill();
  circ(g, 3.5, 6.5, 0.42); fillNoise(g, 333, 0.3, 0.08, 0.3, 1);
  circ(g, 3.5, 6.5, 0.42); g.strokeStyle = '#3a4252'; g.lineWidth = 0.03; g.stroke();
  bench(g, 2.6, 7.62, 0); bench(g, 4.3, 7.62, 0);
  for (const [x, y] of [[2.35, 6.9], [4.75, 6.75], [3.0, 7.75]] as [number, number][]) { circ(g, x, y, 0.03); g.fillStyle = '#4a5468'; g.fill(); led(g, x, y, 0.016, LAMP_HOT, 4); }
  // bus bay along col 0, rows 5-8
  bus(g, 0.45, 6.75, Math.PI / 2);
  // bus shelter
  g.save(); g.translate(0.42, 5.35);
  solid(g, () => rr(g, -0.28, -0.08, 0.56, 0.16, 0.02), { top: '#5a6680', mid: '#2a3248', bot: '#0e121c', shadow: 0.04, ext: 0.3, bevel: 0.008 });
  g.fillStyle = rgba(WINDOW, 0.5); g.fillRect(-0.24, -0.05, 0.48, 0.03);
  g.restore();
  pool(g, 0.42, 5.4, 0.35, WINDOW, 0.18);
  // parking lot bays + cars (bays are tile-aligned, half a tile wide)
  bays(g, 0.25, 9.18, 15, 0.5, 0.78, 1);
  bays(g, 0.25, 10.82, 15, 0.5, 0.78, -1);
  bays(g, 0.25, 11.82, 7, 0.5, 0.75, -1);
  // cars in the bays not used by towers
  {
    const cr = mulberry32(55);
    for (let i = 0; i < 15; i++) {
      const cx = 0.5 + i * 0.5;
      for (const [cy, ang] of [[9.58, Math.PI / 2], [10.42, -Math.PI / 2]] as [number, number][]) {
        if (!free(cx, cy) || cr() < 0.35) continue;
        car(g, cx, cy, ang + (cr() - 0.5) * 0.06, CAR_COLS[Math.floor(cr() * CAR_COLS.length)]);
      }
      if (i < 7 && cr() < 0.6) car(g, cx, 11.42, -Math.PI / 2, CAR_COLS[Math.floor(cr() * CAR_COLS.length)]);
    }
  }
  // right kerbside bays
  for (let k = 0; k < 7; k++) { g.strokeStyle = 'rgba(215,225,245,0.5)'; g.lineWidth = 0.018; g.beginPath(); g.moveTo(9.2, 8.3 + k * 0.5); g.lineTo(9.95, 8.3 + k * 0.5); g.stroke(); }
  car(g, 9.56, 8.55, Math.PI, '#3a4152'); car(g, 9.56, 9.55, 0, '#1d3a44', 1); car(g, 9.56, 10.05, Math.PI, '#53607a'); car(g, 9.56, 11.05, 0, '#2a3550');
  // bottom-left roof
  acUnit(g, 0.55, 12.6, 0.4, 0.24); waterTank(g, 1.4, 12.9, 0.26); vent(g, 0.5, 13.3, 0.05); skylight(g, 0.3, 13.55, 0.6, 0.3, 0.7);
  // trees: park, plaza planters, kerbs
  tree(g, 2.55, 6.55, 0.3, 11); tree(g, 4.45, 6.55, 0.28, 12); tree(g, 2.5, 7.25, 0.22, 13); tree(g, 4.5, 7.3, 0.24, 14); tree(g, 3.55, 7.45, 0.2, 15);
  tree(g, 7.4, 7.55, 0.2, 16); tree(g, 0.45, 8.6, 0.25, 17); tree(g, 2.6, 12.4, 0.2, 18); tree(g, 6.6, 12.35, 0.2, 19);

  // ---- 4. the underpass: a highway overpass crossing the entrance at the top-left
  const deck = () => { g.beginPath(); g.moveTo(-0.3, 1.15); g.lineTo(2.6, -0.35); };
  // deep shadow under the deck on the road
  g.save(); g.translate(0.08, 0.2); deck(); g.strokeStyle = 'rgba(0,0,4,0.75)'; g.lineWidth = 1.3; g.stroke(); deck(); g.strokeStyle = 'rgba(0,0,4,0.4)'; g.lineWidth = 2.1; g.stroke(); g.restore();

  // ramp down into the underpass: retaining walls either side, the street sinking into darkness
  {
    const lx = P.px[0];
    g.save();
    g.fillStyle = lin(g, 0, -0.2, 0, 1.7, [[0, 'rgba(0,0,4,0.95)'], [0.45, 'rgba(0,0,4,0.6)'], [1, 'rgba(0,0,4,0)']]);
    g.fillRect(lx - 0.52, -0.2, 1.04, 1.9);
    for (const sx of [-0.6, 0.6]) {
      solid(g, () => rr(g, lx + sx - 0.07, -0.3, 0.14, 2.15, 0.03), { at: [lx + sx, 0.6], top: '#8a94aa', mid: '#4a5266', bot: '#1a1e28', shadow: 0.06, ext: 0.9, bevel: 0.015 });
      g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.008;
      for (let y = 0; y < 1.8; y += 0.28) { g.beginPath(); g.moveTo(lx + sx - 0.05, y); g.lineTo(lx + sx + 0.05, y); g.stroke(); }
    }
    // cool tunnel lamps on the walls
    for (const y of [0.15, 0.75]) for (const sx of [-0.5, 0.5]) { led(g, lx + sx, y, 0.014, '#cfe0ff', 4); }
    g.restore();
  }
  // ---- 5. city hall at the exit
  cityHall(g, P);

  // cool wet-asphalt grade over the unlit ground
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'color'; g.fillStyle = 'rgba(30,60,140,0.35)'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = '#c4c8d8'; g.fillRect(0, 0, W, H);
  g.restore();
  // ---- 6. light pass: street lamps, window spill, helipad lights
  const lamps: [number, number, number][] = []; // pole x, y, arm angle
  for (let d = 1.6; d < P.len - 3; d += 2.6) {
    const side = Math.round(d / 2.6) % 2 ? 1 : -1;
    const p = at(P, d, side * 0.62);
    const tx = Math.floor(p.x), ty = Math.floor(p.y);
    if (taken.has(`${tx},${ty}`)) continue;
    lamps.push([p.x, p.y, Math.atan2(-side * p.hx, side * p.hy)]);
  }
  // lamp light on the wet ground
  for (const [x, y, ang] of lamps) {
    const lx = x + Math.cos(ang) * 0.4, ly = y + Math.sin(ang) * 0.4;
    pool(g, lx, ly, 1.3, LAMP, 0.28);
    pool(g, lx, ly, 0.55, LAMP, 0.34);
  }
  // reflections in puddles / wet asphalt: vertical streaks below each lamp (toward the viewer)
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const [x, y, ang] of lamps) {
    const lx = x + Math.cos(ang) * 0.4, ly = y + Math.sin(ang) * 0.4;
    g.fillStyle = lin(g, 0, ly, 0, ly + 0.9, [[0, rgba(LAMP, 0.3)], [1, rgba(LAMP, 0)]]);
    g.beginPath(); g.ellipse(lx, ly + 0.42, 0.045, 0.45, 0, 0, TAU); g.fill();
    g.fillStyle = lin(g, 0, ly, 0, ly + 0.7, [[0, rgba(LAMP, 0.12)], [1, rgba(LAMP, 0)]]);
    g.beginPath(); g.ellipse(lx, ly + 0.3, 0.14, 0.35, 0, 0, TAU); g.fill();
  }
  g.restore();
  // speculars on the asphalt (wet glints)
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 220; k++) {
    const p = at(P, rnd() * P.len, (rnd() - 0.5) * 0.9);
    const nearest = lamps.reduce((m, [x, y, a0]) => Math.min(m, Math.hypot(p.x - x - Math.cos(a0) * 0.4, p.y - y - Math.sin(a0) * 0.4)), 9);
    const a0 = Math.max(0, 1 - nearest / 1.2) * 0.5;
    if (a0 <= 0.02) continue;
    g.fillStyle = rgba(LAMP, a0);
    g.fillRect(p.x, p.y, 0.012 + rnd() * 0.02, 0.006);
  }
  g.restore();

  // puddles mirror the lamps: bright where a lamp is near, a sheen elsewhere
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const [x, y, ang, r0, sd] of puddles) {
    const near = lamps.reduce((m, [lx0, ly0, a0]) => Math.min(m, Math.hypot(x - lx0 - Math.cos(a0) * 0.4, y - ly0 - Math.sin(a0) * 0.4)), 9);
    const k = Math.max(0.12, 1 - near / 1.4);
    g.save(); g.translate(x, y); g.rotate(ang); g.scale(1.7, 1);
    blob(g, 0, 0, r0, mulberry32(sd), 0.5, 10);
    g.fillStyle = rad(g, -r0 * 0.2, -r0 * 0.2, 0, r0 * 1.1, [[0, rgba(LAMP, 0.32 * k)], [0.7, rgba('#9ab8ff', 0.14 * k)], [1, rgba('#9ab8ff', 0.04 * k)]]);
    g.fill();
    g.restore();
  }
  g.restore();
  // park path lamps
  for (const [x, y] of [[2.35, 6.9], [4.75, 6.75], [3.0, 7.75]] as [number, number][]) { pool(g, x, y, 0.8, LAMP, 0.2); }
  // ---- 7. towers: ground rings + pools
  const P2 = (c: number, r: number) => [(c + 0.5) * S, (r + 0.5) * S];
  // swarm positions
  const enemies: Enemy[] = o.swarm === false ? [] : makeSwarm(P);
  const bossD = 15.8;
  const bp = at(P, bossD, 0);
  const aim = (x: number, y: number, range = 3) => {
    let best: Enemy | null = null, bd = range;
    for (const e of enemies) { const d0 = Math.hypot(e.x - x, e.y - y); if (d0 < bd) { bd = d0; best = e; } }
    return best;
  };
  const towers = PLACEMENT.map(([role, c, r]) => {
    const x = c + 0.5, y = r + 0.5;
    let ang = -Math.PI / 4;
    let tgt: { x: number; y: number } | null = aim(x, y, role === 'marksman' ? 5 : 2.6);
    if (role === 'bombard' || role === 'marksman') {
      if (Math.hypot(bp.x - x, bp.y - y) < 4) tgt = { x: bp.x, y: bp.y };
    }
    if (tgt) ang = Math.atan2(tgt.y - y, tgt.x - x);
    if (role === 'rally') ang = -0.6;
    return { role, c, r, x, y, ang, tgt };
  });
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  if (o.towers !== false) for (const t of towers) { const [x, y] = P2(t.c, t.r); paintTowerGround(t.role, g, x, y, S); }
  g.restore();

  // ---- 8. ground effects on the street: toxin pool, frost, scorch
  if (o.fx !== false) {
    // frost slick from the cryo sprayers
    for (const d of [9.8, 33.8]) {
      const p = at(P, d, 0);
      g.save(); g.globalCompositeOperation = 'lighter';
      pool(g, p.x, p.y, 0.75, ROLE_COLOR.snare, 0.28, 1.2, 0.8);
      g.restore();
      const fr = mulberry32(d * 10);
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 40; k++) {
        const x = p.x + (fr() - 0.5) * 1.1, y = p.y + (fr() - 0.5) * 0.8;
        g.strokeStyle = rgba('#e8f8ff', 0.25 + fr() * 0.3); g.lineWidth = 0.008;
        for (let s = 0; s < 3; s++) { const b = (s * TAU) / 6 + fr(); g.beginPath(); g.moveTo(x - Math.cos(b) * 0.035, y - Math.sin(b) * 0.035); g.lineTo(x + Math.cos(b) * 0.035, y + Math.sin(b) * 0.035); g.stroke(); }
      }
      g.restore();
    }
    // toxin pool
    {
      const p = at(P, 30.0, 0.05);
      const tr = mulberry32(9);
      g.save();
      blob(g, p.x, p.y, 0.42, tr, 0.4, 12); g.fillStyle = 'rgba(40,80,10,0.5)'; g.fill();
      g.globalCompositeOperation = 'lighter';
      pool(g, p.x, p.y, 0.6, ROLE_COLOR.plague, 0.4);
      for (let k = 0; k < 9; k++) { circ(g, p.x + (tr() - 0.5) * 0.6, p.y + (tr() - 0.5) * 0.5, 0.02 + tr() * 0.03); g.strokeStyle = rgba(ROLE_COLOR.plague, 0.6); g.lineWidth = 0.01; g.stroke(); }
      g.restore();
    }
    // radar scope rings
    {
      const t = towers.find((q) => q.role === 'rally')!;
      g.save(); g.globalCompositeOperation = 'lighter';
      for (const rr0 of [0.9, 1.35, 1.8]) { circ(g, t.x, t.y, rr0); g.strokeStyle = rgba(ROLE_COLOR.rally, 0.12 * (2.2 - rr0)); g.lineWidth = 0.02; g.stroke(); }
      // sweep wedge
      g.fillStyle = rad(g, t.x, t.y, 0, 1.8, [[0, rgba(ROLE_COLOR.rally, 0.22)], [1, rgba(ROLE_COLOR.rally, 0)]]);
      g.beginPath(); g.moveTo(t.x, t.y); g.arc(t.x, t.y, 1.8, t.ang - 0.5, t.ang); g.closePath(); g.fill();
      g.restore();
    }
  }

  // ---- 9. the swarm
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const e of enemies) enemyHalo(g, e, 1);
  g.restore();
  for (const e of enemies) enemyBody(g, e);
  // boss tank
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  if (o.swarm !== false) paintBoss(g, bp.x * S, bp.y * S, S, Math.atan2(bp.hy, bp.hx), 0.64);
  g.restore();

  // the overpass deck over the entrance (enemies emerge from under it)
  overpass(g, deck);

  // ---- 10. towers
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  if (o.towers !== false) for (const t of towers) { const [x, y] = P2(t.c, t.r); if (o.towerPainter && o.towerPainter(t, g, x, y, S)) continue; paintTower(t.role, g, x, y, S, { angle: t.ang, fire: o.fx !== false }); }
  g.restore();

  // ---- 11. attacks frozen mid-action
  if (o.fx !== false && o.towers !== false) attacks(g, o.skipAttack ? towers.filter((t) => !o.skipAttack!(t)) : towers, enemies, bp);
  if (o.afterTowers) { g.save(); o.afterTowers(g, towers, enemies, bp); g.restore(); }

  // lamp heads on top of everything at ground level
  for (const [x, y, ang] of lamps) lampPost(g, x, y, ang);

  // ---- 12. searchlights sweeping the sky
  searchlight(g, 6.4, 13.4, -2.38, 7.5, 0.12);
  searchlight(g, 9.4, 1.0, 2.35, 6.0, 0.1);

  // ---- 13. vignette + grain
  g.setTransform(1, 0, 0, 1, 0, 0);
  const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.55);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,8,0.55)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  g.beginPath(); g.rect(0, 0, W, H); fillNoise(g, 909, 0.5, 0.05, 0.08, 1);
  g.restore();
}

export function makeSwarm(P: Path): Enemy[] {
  const rnd = mulberry32(0x5a17);
  const out: Enemy[] = [];
  const add = (t: EType, d: number, off: number) => { const p = at(P, d, off); out.push({ t, x: p.x, y: p.y, hx: p.hx, hy: p.hy, hp: 1 }); };
  // clumps of embers streaming down the lane; some gaps; density thins near the city hall
  const clumps: [number, number, number][] = [[1.2, 3.2, 18], [5.0, 3.0, 16], [9.0, 2.2, 12], [12.0, 2.5, 13], [18.5, 2.5, 14], [21.5, 2.2, 12], [25.0, 3.5, 16], [30.0, 2.5, 12], [34.0, 2.0, 7]];
  for (const [d0, len, n] of clumps) {
    for (let i = 0; i < n; i++) {
      const r = rnd();
      const t: EType = r < 0.5 ? 'mite' : r < 0.72 ? 'spark' : r < 0.9 ? 'drone' : r < 0.935 ? 'brute' : r < 0.965 ? 'splitter' : 'healer';
      const d = d0 + rnd() * len;
      if (Math.abs(d - 15.8) < 1.0) continue; // room for the tank
      add(t, d, (rnd() - 0.5) * 0.66);
    }
  }
  return out;
}

function overpass(g: G, deck: () => void) {
  // concrete highway deck crossing over the entrance; the street dives into darkness beneath it
  const px = pxs(g);
  g.save();
  g.save(); g.shadowColor = 'rgba(0,0,0,0.95)'; g.shadowBlur = 0.25 * px; g.shadowOffsetX = 0.1 * px; g.shadowOffsetY = 0.22 * px; deck(); g.strokeStyle = '#06080d'; g.lineWidth = 0.86; g.lineCap = 'butt'; g.stroke(); g.restore();
  g.lineCap = 'butt';
  deck(); g.strokeStyle = '#69728a'; g.lineWidth = 0.9; g.stroke();
  deck(); g.strokeStyle = '#262c3a'; g.lineWidth = 0.76; g.stroke();
  // asphalt speckle on the deck
  g.save(); deck(); g.lineWidth = 0.72; g.strokeStyle = '#000'; g.stroke();
  g.restore();
  deck(); g.strokeStyle = '#222836'; g.lineWidth = 0.72; g.stroke();
  for (const off of [-0.17, 0.17]) {
    g.save(); g.translate(off * 0.46, off * 0.89); deck(); g.strokeStyle = 'rgba(225,232,245,0.45)'; g.lineWidth = 0.02; g.setLineDash([0.18, 0.16]); g.stroke(); g.setLineDash([]); g.restore();
  }
  // lit barrier tops
  g.save(); g.translate(-0.2, -0.38); deck(); g.strokeStyle = 'rgba(200,215,250,0.35)'; g.lineWidth = 0.025; g.stroke(); g.restore();
  g.save(); g.translate(0.2, 0.38); deck(); g.strokeStyle = 'rgba(200,215,250,0.18)'; g.lineWidth = 0.02; g.stroke(); g.restore();
  // deck lamps
  for (const t of [0.15, 0.5, 0.85]) {
    const x = -0.3 + 2.9 * t, y = 1.15 - 1.5 * t;
    pool(g, x + 0.05, y + 0.1, 0.45, LAMP, 0.2);
    led(g, x - 0.18, y - 0.33, 0.018, LAMP_HOT, 4);
  }
  car(g, 0.35, 0.83, -0.477, '#5a6b80', 1, 0.42, 0.2);
  car(g, 1.85, 0.21, Math.PI - 0.477, '#3a4152', 1, 0.42, 0.2);
  g.restore();
}

function cityHall(g: G, P: Path) {
  const ex = P.px[P.n - 1];
  const px = pxs(g);
  // forecourt the street opens into
  plaza(g, ex - 1.45, 12.35, 2.9, 0.75, 503);
  // main block: pale stone, wings either side of a central hall
  const body = () => rr(g, ex - 2.35, 13.0, 4.7, 1.3, 0.03);
  g.save(); g.fillStyle = 'rgba(0,0,6,0.55)'; g.translate(0.12, 0.16); body(); g.fill(); g.restore();
  solid(g, body, { at: [ex, 13.65], top: '#5a6478', mid: '#323a4e', bot: '#161a26', shadow: 0.08, ext: 2, bevel: 0.02 });
  g.save(); body(); g.clip();
  rr(g, ex - 2.3, 13.05, 4.6, 1.3, 0.02); fillNoise(g, 515, 0.3, 0.08, 0.3, 1);
  // roof skylight rows, lit from the offices below
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const x0 = ex + side * (0.95 + k * 0.42) - 0.15;
      skylight(g, x0, 13.25, 0.3, 0.5, k === 1 ? 0.9 : 0.5);
    }
  }
  g.restore();
  // dome over the central hall
  const dy = 13.72;
  solid(g, () => circ(g, ex, dy, 0.5), { at: [ex, dy], top: '#7a86a2', mid: '#3a4460', bot: '#121626', shadow: 0.08, ext: 0.5, bevel: 0.02 });
  circ(g, ex, dy, 0.5); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.02; g.stroke();
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.01;
  for (let k = 0; k < 16; k++) { const a = (k * TAU) / 16; g.beginPath(); g.moveTo(ex + Math.cos(a) * 0.14, dy + Math.sin(a) * 0.14); g.lineTo(ex + Math.cos(a) * 0.48, dy + Math.sin(a) * 0.48); g.stroke(); }
  circ(g, ex, dy, 0.32); g.strokeStyle = 'rgba(200,215,250,0.18)'; g.lineWidth = 0.012; g.stroke();
  circ(g, ex - 0.15, dy - 0.17, 0.2); g.fillStyle = 'rgba(220,230,255,0.08)'; g.fill();
  solid(g, () => circ(g, ex, dy, 0.13), { at: [ex, dy], top: '#c8d0e0', mid: '#6a7490', bot: '#1a2030', shadow: 0.03, ext: 0.13, bevel: 0.01 });
  led(g, ex, dy, 0.03, '#ffffff', 5);
  // portico jutting out towards the street, columns lit from below
  solid(g, () => rr(g, ex - 0.95, 12.68, 1.9, 0.4, 0.02), { at: [ex, 12.88], top: '#7a8498', mid: '#454e64', bot: '#1a1e2a', shadow: 0.06, ext: 1, bevel: 0.014 });
  g.beginPath(); g.moveTo(ex - 0.95, 12.88); g.lineTo(ex + 0.95, 12.88); g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 0.012; g.stroke();
  // steps the road runs into
  for (let k = 0; k < 4; k++) {
    rr(g, ex - 0.9 + k * 0.03, 12.42 + k * 0.065, 1.8 - k * 0.06, 0.07, 0.01);
    g.fillStyle = mix('#3a4256', '#6a7488', k / 4); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.008; g.stroke();
  }
  for (let k = 0; k < 6; k++) {
    const cx = ex - 0.8 + k * 0.32;
    solid(g, () => circ(g, cx, 12.7, 0.06), { at: [cx, 12.7], top: '#eef2fa', mid: '#9aa2b6', bot: '#3a4050', shadow: 0.04, ext: 0.06, bevel: 0.012 });
  }
  // lit entrance: warm-white, the one warm light on the player's side (the swarm is drawn to it)
  g.save(); g.globalCompositeOperation = 'lighter';
  pool(g, ex, 12.6, 1.6, '#fff0d8', 0.26, 1.4, 0.8);
  pool(g, ex, 12.75, 0.6, '#fff3e2', 0.55, 1.8, 0.55);
  g.restore();
  g.save(); g.shadowColor = '#ffe8c8'; g.shadowBlur = 0.2 * px;
  rr(g, ex - 0.36, 12.95, 0.72, 0.07, 0.01); g.fillStyle = '#fff4e4'; g.fill();
  g.restore();
  // flagpoles with cool spotlights, sandbag lines in front (it is a command post now)
  for (const s of [-1.25, 1.25]) {
    pool(g, ex + s, 12.45, 0.4, LAMP, 0.25);
    circ(g, ex + s, 12.45, 0.035); g.fillStyle = '#9aa4ba'; g.fill(); led(g, ex + s, 12.45, 0.014, '#ffffff', 4);
    g.save(); g.translate(ex + s, 12.45); g.rotate(0.5);
    g.fillStyle = 'rgba(160,190,240,0.5)'; g.beginPath(); g.moveTo(0.03, 0); g.lineTo(0.3, -0.05); g.lineTo(0.28, 0.08); g.closePath(); g.fill();
    g.restore();
  }
  for (const [x0, n] of [[ex - 2.15, 6], [ex + 1.2, 6]] as [number, number][]) {
    for (let k = 0; k < n; k++) {
      const x = x0 + k * 0.165;
      solid(g, () => { g.beginPath(); g.ellipse(x, 12.85, 0.08, 0.045, 0, 0, TAU); }, { at: [x, 12.85], top: '#a4a698', mid: '#62655a', bot: '#24261f', shadow: 0.02, ext: 0.05, bevel: 0.006 });
    }
  }
  // helipad on the east wing roof
  const hx = 8.6, hy = 13.05;
  circ(g, hx, hy, 0.78); g.fillStyle = '#141a26'; g.fill();
  circ(g, hx, hy, 0.78); g.strokeStyle = 'rgba(225,232,245,0.55)'; g.lineWidth = 0.035; g.stroke();
  circ(g, hx, hy, 0.66); g.strokeStyle = 'rgba(225,232,245,0.25)'; g.lineWidth = 0.012; g.stroke();
  g.fillStyle = 'rgba(232,240,250,0.75)';
  g.fillRect(hx - 0.26, hy - 0.32, 0.1, 0.64); g.fillRect(hx + 0.16, hy - 0.32, 0.1, 0.64); g.fillRect(hx - 0.16, hy - 0.05, 0.32, 0.1);
  for (let k = 0; k < 12; k++) { const a = (k * TAU) / 12; led(g, hx + Math.cos(a) * 0.86, hy + Math.sin(a) * 0.86, 0.014, '#9fffe0', 4); }
}

function searchlight(g: G, x: number, y: number, ang: number, len: number, a: number) {
  g.save();
  g.translate(x, y); g.rotate(ang);
  g.globalCompositeOperation = 'lighter';
  const w = len * 0.13;
  g.fillStyle = lin(g, 0, 0, len, 0, [[0, rgba(SEARCH, a * 1.2)], [0.7, rgba(SEARCH, a * 0.5)], [1, rgba(SEARCH, 0)]]);
  g.beginPath(); g.moveTo(0, -0.04); g.lineTo(len, -w); g.lineTo(len, w); g.lineTo(0, 0.04); g.closePath(); g.fill();
  // softer outer beam
  g.fillStyle = lin(g, 0, 0, len, 0, [[0, rgba(SEARCH, a * 0.5)], [1, rgba(SEARCH, 0)]]);
  g.beginPath(); g.moveTo(0, -0.08); g.lineTo(len, -w * 1.9); g.lineTo(len, w * 1.9); g.lineTo(0, 0.08); g.closePath(); g.fill();
  // spot where it touches the ground
  g.translate(len * 0.62, 0); g.scale(1.4, 1);
  g.fillStyle = rad(g, 0, 0, 0, w * 1.1, [[0, rgba(SEARCH, a * 0.9)], [1, rgba(SEARCH, 0)]]);
  circ(g, 0, 0, w * 1.1); g.fill();
  g.restore();
  // the lamp housing
  solid(g, () => circ(g, x, y, 0.09), { at: [x, y], ...STEEL, shadow: 0.04, ext: 0.1, bevel: 0.012 });
  led(g, x + Math.cos(ang) * 0.05, y + Math.sin(ang) * 0.05, 0.04, '#ffffff', 4);
}

interface TW { role: Role; x: number; y: number; ang: number; tgt: { x: number; y: number } | null }
function attacks(g: G, towers: TW[], enemies: Enemy[], bp: { x: number; y: number }) {
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const t of towers) {
    const col = ROLE_COLOR[t.role];
    const tg = t.tgt;
    switch (t.role) {
      case 'shooter': {
        if (!tg) break;
        // tracer bursts
        for (let k = 0; k < 3; k++) {
          const f0 = 0.25 + k * 0.25;
          const x0 = t.x + Math.cos(t.ang) * 0.55 + (tg.x - t.x) * f0 * 0.9, y0 = t.y + Math.sin(t.ang) * 0.55 + (tg.y - t.y) * f0 * 0.9;
          g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + Math.cos(t.ang) * 0.22, y0 + Math.sin(t.ang) * 0.22);
          glowLine(g, col, 0.025, 0.1);
        }
        pool(g, tg.x, tg.y, 0.25, '#ffffff', 0.4);
        break;
      }
      case 'bombard': {
        if (!tg) break;
        // shell in flight on an arc + its target marker, and an older blast
        const mx = (t.x + tg.x) / 2, my = (t.y + tg.y) / 2 - 0.9;
        const sx = 0.36 * t.x + 0.48 * mx + 0.16 * tg.x, sy = 0.36 * t.y + 0.48 * my + 0.16 * tg.y;
        g.beginPath(); g.moveTo(t.x, t.y); g.quadraticCurveTo(mx, my, sx, sy);
        g.setLineDash([0.04, 0.08]); g.strokeStyle = rgba(col, 0.45); g.lineWidth = 0.02; g.stroke(); g.setLineDash([]);
        pool(g, sx, sy, 0.22, col, 0.8); led(g, sx, sy, 0.035, col, 3);
        circ(g, tg.x, tg.y, 0.5); g.setLineDash([0.06, 0.06]); g.strokeStyle = rgba(col, 0.35); g.lineWidth = 0.015; g.stroke(); g.setLineDash([]);
        break;
      }
      case 'snare': {
        // nitrogen spray toward the street
        const tx2 = tg ? tg.x : t.x, ty2 = tg ? tg.y : t.y - 1;
        const ang = Math.atan2(ty2 - t.y, tx2 - t.x);
        g.save(); g.translate(t.x, t.y); g.rotate(ang);
        g.fillStyle = lin(g, 0.1, 0, 1.4, 0, [[0, rgba(col, 0.45)], [1, rgba(col, 0)]]);
        g.beginPath(); g.moveTo(0.12, -0.04); g.lineTo(1.4, -0.4); g.quadraticCurveTo(1.55, 0, 1.4, 0.4); g.lineTo(0.12, 0.04); g.closePath(); g.fill();
        g.restore();
        break;
      }
      case 'marksman': {
        if (!tg) break;
        // tracer through the line, piercing
        const x0 = t.x + Math.cos(t.ang) * 0.8, y0 = t.y + Math.sin(t.ang) * 0.8;
        const L = 5;
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(t.x + Math.cos(t.ang) * L, t.y + Math.sin(t.ang) * L);
        glowLine(g, rgba(col, 0.8), 0.022, 0.15);
        break;
      }
      case 'rally': {
        // data links to nearby towers
        for (const u of towers) {
          if (u === t) continue;
          const d = Math.hypot(u.x - t.x, u.y - t.y);
          if (d > 1.9) continue;
          g.beginPath(); g.moveTo(t.x, t.y); g.lineTo(u.x, u.y);
          g.setLineDash([0.05, 0.05]); g.strokeStyle = rgba(col, 0.45); g.lineWidth = 0.015; g.stroke(); g.setLineDash([]);
          circ(g, u.x, u.y, 0.36); g.strokeStyle = rgba(col, 0.25); g.lineWidth = 0.012; g.stroke();
        }
        break;
      }
      case 'plague': {
        // toxin stream arcing to the pool
        const tx2 = tg ? tg.x : t.x, ty2 = tg ? tg.y : t.y;
        const nx = t.x + 0.24 + Math.cos(t.ang) * 0.35, ny = t.y + 0.08 + Math.sin(t.ang) * 0.35;
        g.beginPath(); g.moveTo(nx, ny); g.quadraticCurveTo((nx + tx2) / 2, (ny + ty2) / 2 - 0.3, tx2, ty2);
        glowLine(g, rgba(col, 0.6), 0.04, 0.15);
        break;
      }
      case 'storm': {
        // chain lightning through three enemies
        const chain: { x: number; y: number }[] = [{ x: t.x, y: t.y }];
        const used = new Set<Enemy>();
        let cx = t.x, cy = t.y;
        for (let k = 0; k < 4; k++) {
          let best: Enemy | null = null, bd = k === 0 ? 2.4 : 1.2;
          for (const e of enemies) { if (used.has(e)) continue; const d = Math.hypot(e.x - cx, e.y - cy); if (d < bd) { bd = d; best = e; } }
          if (!best) break;
          used.add(best); chain.push(best); cx = best.x; cy = best.y;
        }
        const zr = mulberry32(17);
        for (let pass = 0; pass < 2; pass++) {
          g.beginPath(); g.moveTo(chain[0].x, chain[0].y);
          for (let k = 1; k < chain.length; k++) {
            const a0 = chain[k - 1], b0 = chain[k];
            for (let s = 1; s <= 6; s++) { const f = s / 6; g.lineTo(a0.x + (b0.x - a0.x) * f + (s < 6 ? (zr() - 0.5) * 0.12 : 0), a0.y + (b0.y - a0.y) * f + (s < 6 ? (zr() - 0.5) * 0.12 : 0)); }
          }
          glowLine(g, rgba(col, pass ? 0.5 : 0.95), pass ? 0.01 : 0.022, 0.15);
        }
        for (let k = 1; k < chain.length; k++) pool(g, chain[k].x, chain[k].y, 0.25, col, 0.5);
        break;
      }
      case 'treasury': {
        g.restore(); g.save();
        g.font = '700 0.26px "Chakra Petch", system-ui'; g.textAlign = 'center';
        g.lineWidth = 0.05; g.strokeStyle = 'rgba(10,8,2,0.85)';
        g.strokeText('+$48', t.x, t.y - 0.62);
        g.fillStyle = col; g.fillText('+$48', t.x, t.y - 0.62);
        g.restore(); g.save(); g.globalCompositeOperation = 'lighter';
        break;
      }
    }
  }
  // howitzer blast on the swarm near the tank
  pool(g, bp.x + 1.2, bp.y + 0.1, 0.7, '#5B8CFF', 0.5);
  pool(g, bp.x + 1.2, bp.y + 0.1, 0.3, '#ffffff', 0.5);
  circ(g, bp.x + 1.2, bp.y + 0.1, 0.55); g.strokeStyle = rgba('#9fbaff', 0.6); g.lineWidth = 0.03; g.stroke();
  g.restore();
}

// ------------------------------------------------------------------ portraits

// A 320 x 320 tower portrait on a patch of this age's ground.
export function paintTowerPortrait(role: Role, g: G, size = 320) {
  const S = size * 0.56;
  const cx = size / 2, cy = size / 2;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#05070d'; g.fillRect(0, 0, size, size);
  // ground in tile units around the centre
  g.setTransform(S, 0, 0, S, cx - S * 0.5, cy - S * 0.5); // tile (0,0) .. (1,1) is the tower tile
  const ext = size / S / 2 + 0.1;
  const x0 = 0.5 - ext, y0 = 0.5 - ext, w = ext * 2;
  if (role === 'marksman' || role === 'shooter' || role === 'bombard' || role === 'snare') {
    building(g, x0 - 0.2, y0 - 0.2, w + 0.4, w + 0.4, { h: 0, tone: '#1c2334', finish: role === 'bombard' ? 'gravel' : 'membrane', seed: 70 + ROLES.indexOf(role), windows: '' });
  } else if (role === 'treasury' || role === 'rally') {
    plaza(g, x0, y0, w, w, 80);
  } else {
    parkingLot(g, x0, y0, w, w, 90);
    bays(g, x0, 0.02, 8, 0.5, 0.98, 1);
  }
  // a little street-light from the upper left
  pool(g, -0.5, -0.4, 1.6, LAMP, 0.12);
  g.setTransform(1, 0, 0, 1, 0, 0);
  const ang = role === 'rally' ? -0.6 : role === 'plague' ? -0.5 : -Math.PI / 4;
  paintTowerGround(role, g, cx, cy, S);
  paintTower(role, g, cx, cy, S, { angle: ang, fire: role === 'storm' });
  // vignette
  const vg = g.createRadialGradient(cx, cy, size * 0.3, cx, cy, size * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,8,0.6)');
  g.fillStyle = vg; g.fillRect(0, 0, size, size);
  g.restore();
}

export function paintBossPortrait(g: G, size = 320) {
  const S = size * 0.34;
  g.save();
  g.setTransform(S, 0, 0, S, size / 2, size / 2);
  // a stretch of wet street under it
  const ext = size / S / 2 + 0.1;
  g.fillStyle = '#1e2432'; g.fillRect(-ext, -ext, ext * 2, ext * 2);
  pavement(g, -ext, -ext, ext * 2, ext * 2, 600);
  g.fillStyle = '#121722'; g.fillRect(-ext, -0.62, ext * 2, 1.24);
  g.beginPath(); g.rect(-ext, -0.62, ext * 2, 1.24); fillNoise(g, 202, 0.7, 0.16, 0.5, 1);
  g.fillStyle = '#3a4254'; g.fillRect(-ext, -0.66, ext * 2, 0.04); g.fillRect(-ext, 0.62, ext * 2, 0.04);
  g.setLineDash([0.32, 0.26]); g.strokeStyle = 'rgba(225,232,245,0.5)'; g.lineWidth = 0.04;
  g.beginPath(); g.moveTo(-ext, 0); g.lineTo(ext, 0); g.stroke(); g.setLineDash([]);
  const rnd = mulberry32(3);
  for (let k = 0; k < 8; k++) { g.save(); g.translate(-ext + rnd() * ext * 2, (rnd() - 0.5) * 1.1); g.scale(1.7, 1); blob(g, 0, 0, 0.06 + rnd() * 0.1, rnd, 0.5, 10); g.fillStyle = 'rgba(80,110,170,0.25)'; g.fill(); g.restore(); }
  pool(g, -0.9, -0.9, 1.4, LAMP, 0.14);
  // embers trailing behind it
  const es: Enemy[] = [];
  for (const [x, y, t] of [[-1.12, -0.3, 'mite'], [-1.3, 0.05, 'drone'], [-1.1, 0.33, 'mite'], [-1.36, -0.42, 'spark'], [-1.38, 0.42, 'spark']] as [number, number, EType][]) es.push({ t, x, y, hx: 1, hy: 0, hp: 1 });
  g.save(); g.globalCompositeOperation = 'lighter'; for (const e of es) enemyHalo(g, e); g.restore();
  for (const e of es) enemyBody(g, e);
  g.setTransform(1, 0, 0, 1, 0, 0);
  paintBoss(g, size / 2 - S * 0.25, size / 2, S, 0, 0.64);
  const vg = g.createRadialGradient(size / 2, size / 2, size * 0.3, size / 2, size / 2, size * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,8,0.6)');
  g.fillStyle = vg; g.fillRect(0, 0, size, size);
  g.restore();
}
