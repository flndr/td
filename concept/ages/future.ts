// Future Age concept art: the Modern city block centuries later, rebuilt with alien technology.
// Same camera, tile size, lighting model and finish as modern.ts: physical objects with materials,
// bevels and cast shadows on a textured ground, a light map on top, additive glow only where
// something emits light (lamps, crystals, emitters, conduits). No neon outline art.
import { buildPath } from '../../src/path';
import { COLS, ROWS } from '../../src/config';
import { mulberry32, mix, rgba } from '../../src/sprites';
import type { Path } from '../../src/types';
import {
  rr, circ, poly, blob, pxs, lin, rad, solid, led, pool, glowLine, fillNoise, lanePath, at, vent, bench,
  enemyHalo, enemyBody, makeSwarm, ECOL, ER, TAU, ROLES, ROLE_COLOR, PLACEMENT,
} from './modern';
import type { Role, Enemy, EType, TowerOpts, BoardOpts } from './modern';

export { ROLES, ROLE_COLOR, PLACEMENT };
export type { Role };
type G = CanvasRenderingContext2D;

export const ROLE_NAME: Record<Role, string> = {
  shooter: 'Pulse Laser', bombard: 'Nova Cannon', snare: 'Stasis Emitter', treasury: 'Matter Forge',
  marksman: 'Rail Lance', rally: 'Uplink Spire', plague: 'Nanite Hive', storm: 'Storm Lattice',
};

// Light of the age: soft white, bioluminescent teal, alien crystal glow. Never warm.
const LAMP = '#e8f0ff';
const BIO = '#46e8d2';
const CRYSTAL = '#a6ecff';
const CRYSTAL2 = '#c9b9ff';
const WINDOW = '#d6e4ff';
const EMBER = '#FF6A2A';

// materials
const CERAMIC = { top: '#e9eef6', mid: '#a6afc0', bot: '#3c4456' };
const CERAMIC_DIM = { top: '#b8c0d0', mid: '#6e788c', bot: '#262c3a' };
const GRAPHITE = { top: '#4a5264', mid: '#232835', bot: '#0a0c12' };
const GLASS = { top: '#3a5070', mid: '#121c2c', bot: '#05080e' };

// ------------------------------------------------------------------ ground

// Ceramic plating: tile-aligned panels with soft rounded seams; some panels are translucent glass
// with energy conduits glowing underneath.
function plating(g: G, x: number, y: number, w: number, h: number, seed: number, glassChance = 0.12) {
  const rnd = mulberry32(seed);
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = '#20262f'; g.fillRect(x, y, w, h);
  const P = 0.5;
  for (let yy = Math.floor(y / P) * P; yy < y + h; yy += P) {
    for (let xx = Math.floor(x / P) * P; xx < x + w; xx += P) {
      const m = 0.018;
      const isGlass = rnd() < glassChance;
      rr(g, xx + m, yy + m, P - m * 2, P - m * 2, 0.04);
      if (isGlass) {
        g.fillStyle = '#0a121c'; g.fill();
        // conduits under the glass
        g.save(); rr(g, xx + m, yy + m, P - m * 2, P - m * 2, 0.04); g.clip();
        g.globalCompositeOperation = 'lighter';
        const horiz = rnd() < 0.5;
        const o = 0.12 + rnd() * 0.26;
        g.beginPath();
        if (horiz) { g.moveTo(xx, yy + o); g.lineTo(xx + P * 0.55, yy + o); g.lineTo(xx + P * 0.55, yy + P); }
        else { g.moveTo(xx + o, yy); g.lineTo(xx + o, yy + P * 0.6); g.lineTo(xx + P, yy + P * 0.6); }
        g.strokeStyle = rgba(BIO, 0.12); g.lineWidth = 0.07; g.stroke();
        g.strokeStyle = rgba(BIO, 0.5); g.lineWidth = 0.014; g.stroke();
        // pulse bead
        const bx = horiz ? xx + rnd() * P * 0.5 : xx + o, by = horiz ? yy + o : yy + rnd() * P * 0.5;
        g.fillStyle = rad(g, bx, by, 0, 0.08, [[0, rgba('#d8fff8', 0.9)], [0.4, rgba(BIO, 0.4)], [1, rgba(BIO, 0)]]);
        circ(g, bx, by, 0.08); g.fill();
        g.restore();
        // glass sheen
        g.fillStyle = lin(g, xx, yy, xx + P, yy + P, [[0, 'rgba(180,210,255,0.10)'], [0.5, 'rgba(180,210,255,0)'], [1, 'rgba(0,0,0,0.2)']]);
        rr(g, xx + m, yy + m, P - m * 2, P - m * 2, 0.04); g.fill();
      } else {
        const b = 0.85 + rnd() * 0.3;
        g.fillStyle = lin(g, xx, yy, xx + P * 0.6, yy + P, [[0, mix('#3a4252', '#000000', 1 - b * 0.9)], [1, mix('#262c38', '#000000', 1 - b)]]);
        g.fill();
        // lit top-left lip
        g.strokeStyle = 'rgba(220,232,255,0.10)'; g.lineWidth = 0.01;
        g.beginPath(); g.moveTo(xx + m + 0.01, yy + P - m - 0.04); g.lineTo(xx + m + 0.01, yy + m + 0.01); g.lineTo(xx + P - m - 0.04, yy + m + 0.01); g.stroke();
      }
    }
  }
  g.beginPath(); g.rect(x, y, w, h); fillNoise(g, seed, 0.25, 0.05, 0.25, 1);
  // a few wet / polished reflections
  for (let k = 0; k < w * h * 1.2; k++) { blob(g, x + rnd() * w, y + rnd() * h, 0.05 + rnd() * 0.1, rnd, 0.6, 9); g.fillStyle = rgba('#8aa8e0', 0.05 + rnd() * 0.05); g.fill(); }
  g.restore();
}

// hanging gardens: foliage spilling over a roof edge, with bioluminescent buds
function garden(g: G, x0: number, y0: number, x1: number, y1: number, seed: number) {
  const rnd = mulberry32(seed);
  const n = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / 0.07));
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const x = x0 + (x1 - x0) * t + (rnd() - 0.5) * 0.03, y = y0 + (y1 - y0) * t + (rnd() - 0.5) * 0.03;
    const r = 0.065 + rnd() * 0.05;
    blob(g, x, y, r, rnd, 0.5, 8);
    g.fillStyle = rad(g, x - r * 0.3, y - r * 0.4, 0, r * 1.3, [[0, '#3f7a6e'], [0.5, '#1b3d38'], [1, '#08140f']]);
    g.fill();
  }
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n * 1.1; i++) {
    const t = rnd();
    const x = x0 + (x1 - x0) * t + (rnd() - 0.5) * 0.06, y = y0 + (y1 - y0) * t + (rnd() - 0.5) * 0.06;
    g.fillStyle = rad(g, x, y, 0, 0.045, [[0, rgba('#d8fff8', 0.95)], [0.35, rgba(BIO, 0.55)], [1, rgba(BIO, 0)]]);
    circ(g, x, y, 0.045); g.fill();
  }
  g.restore();
}

function solarPetals(g: G, x: number, y: number, r: number, rot: number) {
  g.save(); g.translate(x, y); g.rotate(rot);
  const n = 7;
  for (let i = 0; i < n; i++) {
    g.save(); g.rotate((i * TAU) / n);
    const petal = () => { g.beginPath(); g.moveTo(0.02, 0); g.quadraticCurveTo(r * 0.5, -r * 0.28, r, 0); g.quadraticCurveTo(r * 0.5, r * 0.28, 0.02, 0); g.closePath(); };
    solid(g, petal, { at: [r / 2, 0], top: '#4a6a9a', mid: '#18284a', bot: '#060a18', shadow: 0.03, ext: r / 2, bevel: 0.006 });
    g.save(); petal(); g.clip();
    g.strokeStyle = 'rgba(150,190,255,0.25)'; g.lineWidth = 0.004;
    for (let k = 0.1; k < 1; k += 0.15) { g.beginPath(); g.moveTo(r * k, -r * 0.3); g.lineTo(r * k, r * 0.3); g.stroke(); }
    g.beginPath(); g.moveTo(0, 0); g.lineTo(r, 0); g.stroke();
    g.restore();
    g.restore();
  }
  solid(g, () => circ(g, 0, 0, r * 0.18), { ...CERAMIC, shadow: 0.02, ext: r * 0.2, bevel: 0.008 });
  g.restore();
}

function oculus(g: G, x: number, y: number, r: number, lit: number) {
  solid(g, () => circ(g, x, y, r), { at: [x, y], ...CERAMIC_DIM, shadow: 0.02, ext: r, bevel: r * 0.15 });
  circ(g, x, y, r * 0.78);
  g.fillStyle = rad(g, x - r * 0.2, y - r * 0.2, 0, r, [[0, rgba(WINDOW, 0.35 + lit * 0.5)], [0.7, rgba('#7f9fe0', 0.25 + lit * 0.2)], [1, '#152038']]);
  g.fill();
  circ(g, x - r * 0.25, y - r * 0.25, r * 0.22); g.fillStyle = 'rgba(255,255,255,0.25)'; g.fill();
  if (lit > 0.3) pool(g, x, y, r * 2.6, WINDOW, 0.14 * lit);
}

interface RoofOpts { h?: number; seed?: number; windows?: boolean; gardens?: string; dark?: boolean }
// a white ceramic / graphite roof with rounded corners, a ribbon window on its south face,
// cast shadow and optional hanging gardens on the given edges ('n','s','e','w')
function roof(g: G, x: number, y: number, w: number, h: number, o: RoofOpts = {}) {
  const height = o.h ?? 1;
  const rnd = mulberry32(o.seed ?? 3);
  g.save();
  g.fillStyle = 'rgba(0,0,8,0.55)';
  const dx = 0.1 * height, dy = 0.14 * height;
  rr(g, x + dx, y + dy, w, h, 0.12); g.fill();
  g.restore();
  if (o.windows !== false && height > 0.3) {
    // continuous ribbon window glowing on the south face, light spilling onto the plating
    const fh = Math.min(0.1, 0.05 + height * 0.025);
    rr(g, x + 0.04, y + h - 0.04, w - 0.08, fh + 0.04, 0.04); g.fillStyle = '#10141c'; g.fill();
    g.fillStyle = lin(g, x, 0, x + w, 0, [[0, rgba(WINDOW, 0.5)], [0.4, rgba(WINDOW, 0.85)], [0.6, rgba(WINDOW, 0.35)], [1, rgba(WINDOW, 0.7)]]);
    g.fillRect(x + 0.08, y + h + fh * 0.25, w - 0.16, fh * 0.45);
    g.save(); g.globalCompositeOperation = 'lighter';
    g.fillStyle = lin(g, 0, y + h, 0, y + h + 0.3, [[0, rgba(WINDOW, 0.16)], [1, rgba(WINDOW, 0)]]);
    g.fillRect(x + 0.05, y + h + fh, w - 0.1, 0.3);
    g.restore();
  }
  const mat = o.dark ? GRAPHITE : { top: '#c4ccda', mid: '#7c8698', bot: '#30364a' };
  solid(g, () => rr(g, x, y, w, h, 0.12), { at: [x + w / 2, y + h / 2], ...mat, shadow: 0.05, ext: Math.max(w, h) / 2, bevel: 0.03 });
  // inner deck
  const m = 0.07;
  rr(g, x + m, y + m, w - m * 2, h - m * 2, 0.08);
  g.fillStyle = lin(g, x, y, x + w * 0.4, y + h, o.dark ? [[0, '#2a303e'], [1, '#14171f']] : [[0, '#78829a'], [1, '#4a5266']]);
  g.fill();
  g.save(); rr(g, x + m, y + m, w - m * 2, h - m * 2, 0.08); g.clip();
  rr(g, x + m, y + m, w - m * 2, h - m * 2, 0.08); fillNoise(g, (o.seed ?? 3) + 5, 0.2, 0.05, 0.2, 1);
  // panel seams on tile and half-tile lines, soft
  g.lineWidth = 0.008;
  for (let sx = Math.ceil(x * 2) / 2; sx < x + w; sx += 0.5) { g.strokeStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.moveTo(sx, y); g.lineTo(sx, y + h); g.stroke(); g.strokeStyle = 'rgba(230,240,255,0.06)'; g.beginPath(); g.moveTo(sx + 0.01, y); g.lineTo(sx + 0.01, y + h); g.stroke(); }
  for (let sy = Math.ceil(y * 2) / 2; sy < y + h; sy += 0.5) { g.strokeStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.moveTo(x, sy); g.lineTo(x + w, sy); g.stroke(); }
  // polished reflections
  for (let k = 0; k < w * h * 0.8; k++) { blob(g, x + rnd() * w, y + rnd() * h, 0.05 + rnd() * 0.08, rnd, 0.6, 9); g.fillStyle = rgba('#a8c0f0', 0.04 + rnd() * 0.04); g.fill(); }
  g.restore();
  // gardens along edges
  const gd = o.gardens ?? '';
  const sd = (o.seed ?? 3) * 13;
  if (gd.includes('s')) garden(g, x + 0.1, y + h - 0.02, x + w - 0.1, y + h - 0.02, sd + 1);
  if (gd.includes('n')) garden(g, x + 0.1, y + 0.03, x + w - 0.1, y + 0.03, sd + 2);
  if (gd.includes('w')) garden(g, x + 0.03, y + 0.1, x + 0.03, y + h - 0.1, sd + 3);
  if (gd.includes('e')) garden(g, x + w - 0.03, y + 0.1, x + w - 0.03, y + h - 0.1, sd + 4);
}

// faceted alien crystal shard seen from above with a slight lean: two facets, inner glow, bright ridge
function shard(g: G, x: number, y: number, len: number, wid: number, ang: number, col: string, inner = 1) {
  g.save(); g.translate(x, y); g.rotate(ang);
  const base = -len * 0.18;
  const L = () => { g.beginPath(); g.moveTo(base, 0); g.lineTo(len * 0.35, -wid); g.lineTo(len, 0); g.closePath(); };
  const R = () => { g.beginPath(); g.moveTo(base, 0); g.lineTo(len * 0.35, wid); g.lineTo(len, 0); g.closePath(); };
  // shadow
  g.save(); g.shadowColor = 'rgba(0,0,10,0.8)'; g.shadowBlur = 0.08 * pxs(g); g.shadowOffsetX = 0.05 * pxs(g); g.shadowOffsetY = 0.08 * pxs(g);
  g.beginPath(); g.moveTo(base, 0); g.lineTo(len * 0.35, -wid); g.lineTo(len, 0); g.lineTo(len * 0.35, wid); g.closePath(); g.fillStyle = mix(col, '#101830', 0.75); g.fill();
  g.restore();
  L(); g.fillStyle = lin(g, base, 0, len, 0, [[0, mix(col, '#0a1020', 0.55)], [0.5, mix(col, '#ffffff', 0.25 * inner)], [1, mix(col, '#ffffff', 0.6)]]); g.fill();
  R(); g.fillStyle = lin(g, base, 0, len, 0, [[0, mix(col, '#05070f', 0.8)], [0.5, mix(col, '#202848', 0.45)], [1, mix(col, '#ffffff', 0.2)]]); g.fill();
  // inner glow
  g.save(); g.globalCompositeOperation = 'lighter';
  g.fillStyle = rad(g, len * 0.35, 0, 0, len * 0.6, [[0, rgba(col, 0.5 * inner)], [1, rgba(col, 0)]]);
  g.beginPath(); g.moveTo(base, 0); g.lineTo(len * 0.35, -wid); g.lineTo(len, 0); g.lineTo(len * 0.35, wid); g.closePath(); g.fill();
  g.restore();
  // ridge and rim
  g.beginPath(); g.moveTo(base, 0); g.lineTo(len, 0); g.strokeStyle = rgba('#ffffff', 0.7); g.lineWidth = Math.max(0.004, wid * 0.06); g.stroke();
  g.beginPath(); g.moveTo(base, 0); g.lineTo(len * 0.35, -wid); g.lineTo(len, 0); g.strokeStyle = rgba(mix(col, '#ffffff', 0.5), 0.55); g.lineWidth = Math.max(0.003, wid * 0.04); g.stroke();
  g.restore();
}

// a large crystal spire grown up through the ground: a cluster of shards, coloured light around it
function spire(g: G, x: number, y: number, s: number, seed: number, col = CRYSTAL) {
  const rnd = mulberry32(seed);
  // broken plating ring where it pushed through
  g.save();
  blob(g, x, y, s * 0.42, rnd, 0.5, 10); g.fillStyle = '#0a0d14'; g.fill();
  for (let k = 0; k < 7; k++) {
    const a = rnd() * TAU, r = s * (0.35 + rnd() * 0.2);
    g.save(); g.translate(x + Math.cos(a) * r, y + Math.sin(a) * r); g.rotate(a + rnd());
    solid(g, () => { g.beginPath(); g.moveTo(-0.05, -0.03); g.lineTo(0.06, -0.04); g.lineTo(0.04, 0.04); g.closePath(); }, { ...CERAMIC_DIM, shadow: 0.02, ext: 0.05, bevel: 0.005 });
    g.restore();
  }
  g.restore();
  // coloured light the crystal throws on everything near it
  pool(g, x + s * 0.2, y + s * 0.25, s * 2.8, col, 0.3);
  pool(g, x, y, s * 1.0, col, 0.35);
  const n = 5 + Math.floor(rnd() * 3);
  const lean = -2.3; // all shards lean up-left (consistent oblique)
  const items: [number, number, number, number][] = [];
  for (let i = 0; i < n; i++) items.push([lean + (rnd() - 0.5) * 1.6, s * (0.45 + rnd() * 0.75), s * (0.09 + rnd() * 0.06), rnd()]);
  items.sort((a, b) => a[1] - b[1]);
  for (const [a, l, w, c] of items) shard(g, x + Math.cos(a) * s * 0.05, y + Math.sin(a) * s * 0.05, l, w, a, c < 0.3 ? CRYSTAL2 : col, 1);
  // the main spire
  shard(g, x, y, s * 1.5, s * 0.24, lean, col, 1.3);
  pool(g, x + Math.cos(lean) * s * 0.9, y + Math.sin(lean) * s * 0.9, s * 0.5, '#ffffff', 0.3);
}

function alienTree(g: G, x: number, y: number, r: number, seed: number) {
  const rnd = mulberry32(seed);
  g.save(); g.fillStyle = 'rgba(0,0,8,0.5)'; blob(g, x + r * 0.35, y + r * 0.45, r, rnd, 0.3, 12); g.fill(); g.restore();
  // fronds radiating from the crown centre
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n + rnd() * 0.3;
    const l = r * (0.8 + rnd() * 0.3);
    g.save(); g.translate(x, y); g.rotate(a);
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.5, -l * 0.25, l, 0); g.quadraticCurveTo(l * 0.5, l * 0.18, 0, 0);
    g.fillStyle = lin(g, 0, 0, l, 0, [[0, '#14302c'], [0.6, '#2a5a52'], [1, '#3f8070']]); g.fill();
    g.restore();
  }
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n + 0.15;
    const px0 = x + Math.cos(a) * r * 0.85, py0 = y + Math.sin(a) * r * 0.85;
    g.fillStyle = rad(g, px0, py0, 0, r * 0.18, [[0, rgba('#d8fff6', 0.9)], [0.4, rgba(BIO, 0.45)], [1, rgba(BIO, 0)]]);
    circ(g, px0, py0, r * 0.18); g.fill();
  }
  g.restore();
  circ(g, x, y, r * 0.15); g.fillStyle = '#0c1c1a'; g.fill();
  pool(g, x, y, r * 2.2, BIO, 0.12);
}

function lightPylon(g: G, x: number, y: number) {
  // slender pylon with a floating light orb; the pool is drawn in the light pass
  g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 0.02;
  g.beginPath(); g.moveTo(x + 0.02, y + 0.03); g.lineTo(x + 0.1, y + 0.15); g.stroke();
  solid(g, () => circ(g, x, y, 0.035), { at: [x, y], ...CERAMIC, shadow: 0.02, ext: 0.04, bevel: 0.008 });
  led(g, x - 0.02, y - 0.03, 0.024, '#ffffff', 4);
}

function hoverCraft(g: G, x: number, y: number, ang: number, col = '#c8d0de', L = 0.5, W = 0.26, glow = BIO) {
  g.save(); g.translate(x, y); g.rotate(ang);
  // underglow on the pad (craft hovers, so its shadow is offset and soft)
  pool(g, 0, 0, L * 0.9, glow, 0.22, 1, 0.6);
  g.save(); g.fillStyle = 'rgba(0,0,8,0.45)'; g.beginPath(); g.ellipse(0.06, 0.09, L * 0.5, W * 0.45, 0, 0, TAU); g.fill(); g.restore();
  const body = () => { g.beginPath(); g.moveTo(L / 2, 0); g.bezierCurveTo(L * 0.3, -W * 0.42, -L * 0.45, -W * 0.38, -L / 2, -W * 0.18); g.lineTo(-L / 2, W * 0.18); g.bezierCurveTo(-L * 0.45, W * 0.38, L * 0.3, W * 0.42, L / 2, 0); g.closePath(); };
  const wing = () => { g.beginPath(); g.moveTo(L * 0.05, 0); g.lineTo(-L * 0.38, -W * 0.95); g.lineTo(-L * 0.5, -W * 0.85); g.lineTo(-L * 0.3, 0); g.lineTo(-L * 0.5, W * 0.85); g.lineTo(-L * 0.38, W * 0.95); g.closePath(); };
  solid(g, wing, { top: mix(col, '#ffffff', 0.2), mid: mix(col, '#000000', 0.3), bot: mix(col, '#000000', 0.8), shadow: 0, ext: L / 2, bevel: 0.008 });
  solid(g, body, { top: mix(col, '#ffffff', 0.5), mid: col, bot: mix(col, '#000000', 0.7), shadow: 0, ext: L / 2, bevel: 0.012 });
  // canopy
  g.beginPath(); g.ellipse(L * 0.14, 0, L * 0.14, W * 0.16, 0, 0, TAU);
  g.fillStyle = lin(g, 0, -W, L * 0.3, W, [[0, '#4a6a9a'], [1, '#060a14']]); g.fill();
  g.strokeStyle = 'rgba(220,235,255,0.4)'; g.lineWidth = 0.006; g.beginPath(); g.ellipse(L * 0.08, -W * 0.06, L * 0.14, W * 0.12, 0, Math.PI, Math.PI * 1.6); g.stroke();
  // side nacelles with light strips
  for (const s of [-1, 1]) { g.fillStyle = rgba(glow, 0.9); g.fillRect(-L * 0.48, s * W * 0.8 - 0.006, L * 0.08, 0.012); }
  g.fillStyle = rgba(glow, 0.9); g.fillRect(-L / 2 - 0.004, -W * 0.12, 0.012, W * 0.24);
  g.fillStyle = '#ffffff'; g.fillRect(L / 2 - 0.03, -0.012, 0.02, 0.024);
  g.restore();
}

function landingPad(g: G, x: number, y: number, r: number, mark = true) {
  solid(g, () => poly(g, 6, r, Math.PI / 6, x, y), { at: [x, y], top: '#4a5466', mid: '#262c38', bot: '#0e1118', shadow: 0.03, ext: r, bevel: 0.015 });
  poly(g, 6, r * 0.82, Math.PI / 6, x, y); g.strokeStyle = 'rgba(220,232,250,0.35)'; g.lineWidth = 0.012; g.stroke();
  if (mark) { circ(g, x, y, r * 0.45); g.strokeStyle = 'rgba(220,232,250,0.2)'; g.lineWidth = 0.02; g.stroke(); }
  for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + (k * TAU) / 6; led(g, x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9, 0.01, BIO, 4); }
}

// ------------------------------------------------------------------ the swarm (large ones chitinous)

function futureEnemyBody(g: G, e: Enemy) {
  if (e.t !== 'brute' && e.t !== 'splitter') { enemyBody(g, e); return; }
  const col = ECOL[e.t];
  const r = ER[e.t];
  const hot = mix(col, '#ffffff', 0.55);
  const px = pxs(g);
  g.save(); g.translate(e.x, e.y); g.rotate(Math.atan2(e.hy, e.hx));
  if (e.t === 'brute') {
    // armoured beetle: legs, split carapace, glowing seam
    g.strokeStyle = mix(col, '#1a0406', 0.55); g.lineWidth = r * 0.12;
    for (const s of [-1, 1]) for (const k of [-0.5, 0, 0.5]) { g.beginPath(); g.moveTo(k * r, s * r * 0.5); g.lineTo(k * r + r * 0.25, s * r * 1.15); g.stroke(); }
    const shell = () => { g.beginPath(); g.ellipse(0, 0, r * 1.05, r * 0.78, 0, 0, TAU); };
    shell(); g.fillStyle = rad(g, -r * 0.2, -r * 0.3, 0, r * 1.1, [[0, mix(col, '#000', 0.15)], [0.6, mix(col, '#1a0508', 0.7)], [1, '#14060a']]); g.fill();
    g.save(); g.shadowColor = col; g.shadowBlur = 0.06 * px; shell(); g.strokeStyle = col; g.lineWidth = r * 0.16; g.stroke(); g.restore();
    shell(); g.strokeStyle = hot; g.lineWidth = r * 0.05; g.stroke();
    g.beginPath(); g.moveTo(-r * 1.0, 0); g.lineTo(r * 0.55, 0); g.strokeStyle = hot; g.lineWidth = r * 0.08; g.stroke();
    g.beginPath(); g.ellipse(r * 0.72, 0, r * 0.3, r * 0.4, 0, 0, TAU); g.fillStyle = '#1a0608'; g.fill(); g.strokeStyle = col; g.lineWidth = r * 0.08; g.stroke();
    for (const s of [-1, 1]) { circ(g, r * 0.85, s * r * 0.16, r * 0.09); g.fillStyle = '#fff0dc'; g.fill(); }
  } else {
    // three chitin segments
    for (let i = 0; i < 3; i++) {
      const xx = r * (0.55 - i * 0.55), rr0 = r * (0.55 - Math.abs(i - 1) * 0.08);
      g.beginPath(); g.ellipse(xx, 0, rr0 * 0.8, rr0 * 1.05, 0, 0, TAU);
      g.fillStyle = rad(g, xx - rr0 * 0.2, -rr0 * 0.3, 0, rr0, [[0, hot], [0.5, col], [1, mix(col, '#1a0508', 0.6)]]); g.fill();
      g.strokeStyle = mix(col, '#1a0508', 0.5); g.lineWidth = r * 0.08; g.stroke();
    }
  }
  g.restore();
}

// ------------------------------------------------------------------ towers

export function paintTowerGround(role: Role, g: G, x: number, y: number, S: number, o: TowerOpts = {}) {
  const col = ROLE_COLOR[role];
  g.save();
  g.translate(x, y); g.scale(S, S);
  if (o.pool !== false) pool(g, 0, 0, 1.3, col, role === 'rally' ? 0.2 : 0.3);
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

export function paintTower(role: Role, g: G, x: number, y: number, S: number, o: TowerOpts = {}) {
  g.save();
  g.translate(x, y); g.scale(S, S);
  g.lineJoin = 'round'; g.lineCap = 'round';
  const a = o.angle ?? -Math.PI / 4;
  const col = ROLE_COLOR[role];
  const fire = !!o.fire;
  switch (role) {
    case 'shooter': pulseLaser(g, a, col, fire); break;
    case 'bombard': novaCannon(g, a, col, fire); break;
    case 'snare': stasis(g, col); break;
    case 'treasury': forge(g, col); break;
    case 'marksman': railLance(g, a, col, fire); break;
    case 'rally': uplink(g, col, o.seed ?? 0); break;
    case 'plague': hive(g, col); break;
    case 'storm': lattice(g, col, fire); break;
  }
  g.restore();
}

// emitting strip: a lit groove that throws light
function strip(g: G, x0: number, y0: number, x1: number, y1: number, col: string, w = 0.014) {
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1);
  g.save(); g.globalCompositeOperation = 'lighter'; glowLine(g, rgba(col, 0.85), w, 0.08); g.restore();
}

function pulseLaser(g: G, a: number, col: string, fire: boolean) {
  // round graphite plinth with a ceramic collar and a lit groove
  solid(g, () => circ(g, 0, 0, 0.36), { ...GRAPHITE, shadow: 0.05, ext: 0.36, bevel: 0.02 });
  circ(g, 0, 0, 0.3); g.save(); g.globalCompositeOperation = 'lighter'; glowLine(g, rgba(col, 0.85), 0.018, 0.12, false); g.restore();
  for (let i = 0; i < 6; i++) { const t = (i * TAU) / 6; solid(g, () => rr(g, Math.cos(t) * 0.33 - 0.03, Math.sin(t) * 0.33 - 0.03, 0.06, 0.06, 0.015), { at: [Math.cos(t) * 0.33, Math.sin(t) * 0.33], ...CERAMIC_DIM, shadow: 0.015, ext: 0.04, bevel: 0.006 }); }
  g.save(); g.rotate(a);
  // gimbal yoke
  solid(g, () => { g.beginPath(); g.arc(0, 0, 0.25, 0, TAU); g.arc(0, 0, 0.2, 0, TAU, true); }, { ...GRAPHITE, shadow: 0.03, ext: 0.25, bevel: 0.01 });
  for (const s of [-1, 1]) solid(g, () => rr(g, -0.05, s * 0.225 - 0.04, 0.1, 0.08, 0.02), { at: [0, s * 0.225], ...CERAMIC, shadow: 0.02, ext: 0.06, bevel: 0.008 });
  // twin emitters
  for (const s of [-1, 1]) {
    solid(g, () => rr(g, 0.02, s * 0.1 - 0.045, 0.4, 0.09, 0.035), { at: [0.2, s * 0.1], ...CERAMIC, shadow: 0.05, ext: 0.2, bevel: 0.012 });
    g.fillStyle = '#0c1018'; g.fillRect(0.12, s * 0.1 - 0.012, 0.24, 0.024);
    strip(g, 0.14, s * 0.1, 0.34, s * 0.1, col, 0.016);
    solid(g, () => circ(g, 0.42, s * 0.1, 0.05), { at: [0.42, s * 0.1], ...GRAPHITE, shadow: 0.01, ext: 0.05, bevel: 0.008 });
    led(g, 0.425, s * 0.1, 0.032, col, 4);
  }
  // white ceramic shell (gimballed head)
  solid(g, () => { g.beginPath(); g.ellipse(-0.02, 0, 0.2, 0.18, 0, 0, TAU); }, { ...CERAMIC, shadow: 0.05, ext: 0.2, bevel: 0.016 });
  g.beginPath(); g.ellipse(-0.02, 0, 0.2, 0.18, 0, -0.9, 0.9); g.save(); g.globalCompositeOperation = 'lighter'; glowLine(g, rgba(col, 0.8), 0.014, 0.1); g.restore();
  g.beginPath(); g.moveTo(-0.17, 0); g.lineTo(0.13, 0); g.strokeStyle = 'rgba(30,40,60,0.35)'; g.lineWidth = 0.006; g.stroke();
  g.beginPath(); g.ellipse(-0.06, -0.05, 0.06, 0.035, -0.4, 0, TAU); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fill();
  led(g, 0.09, 0, 0.018, col, 4);
  g.restore();
  if (fire) for (const s of [-1, 1]) { const ox = Math.cos(a) * 0.45 - Math.sin(a) * s * 0.1, oy = Math.sin(a) * 0.45 + Math.cos(a) * s * 0.1; pool(g, ox, oy, 0.22, col, 0.7); }
}

function novaCannon(g: G, a: number, col: string, fire: boolean) {
  // heavy hexagonal foundation, bigger than the tile
  solid(g, () => poly(g, 8, 0.5, Math.PI / 8), { ...GRAPHITE, shadow: 0.08, ext: 0.5, bevel: 0.025 });
  poly(g, 8, 0.5, Math.PI / 8); fillNoise(g, 61, 0.3, 0.08, 0.3, 1);
  for (let i = 0; i < 8; i++) { const t = (i * TAU) / 8 + Math.PI / 8; solid(g, () => circ(g, Math.cos(t) * 0.43, Math.sin(t) * 0.43, 0.035), { at: [Math.cos(t) * 0.43, Math.sin(t) * 0.43], ...CERAMIC_DIM, shadow: 0.015, ext: 0.04, bevel: 0.006 }); }
  g.save(); g.rotate(a);
  // cooling fin combs on both flanks
  for (const s of [-1, 1]) {
    for (let k = 0; k < 8; k++) {
      const fx = -0.3 + k * 0.075;
      solid(g, () => rr(g, fx - 0.014, s > 0 ? 0.2 : -0.47, 0.028, 0.27, 0.01), { at: [fx, s * 0.33], ...CERAMIC_DIM, shadow: 0.03, ext: 0.14, bevel: 0.006 });
      // heat glow between fins
      g.save(); g.globalCompositeOperation = 'lighter';
      g.fillStyle = rgba(col, 0.35); g.fillRect(fx + 0.016, s > 0 ? 0.22 : -0.45, 0.04, 0.23);
      g.restore();
    }
  }
  // main housing: massive white ceramic block with graphite panels
  solid(g, () => rr(g, -0.36, -0.22, 0.62, 0.44, 0.06), { ...CERAMIC, shadow: 0.08, ext: 0.4, bevel: 0.018 });
  solid(g, () => rr(g, -0.3, -0.12, 0.34, 0.24, 0.04), { at: [-0.13, 0], ...GRAPHITE, shadow: 0.01, ext: 0.18, bevel: 0.01 });
  // power cells glowing at the back
  for (let k = 0; k < 3; k++) { solid(g, () => rr(g, -0.27 + k * 0.1, -0.08, 0.07, 0.16, 0.02), { at: [-0.235 + k * 0.1, 0], ...GLASS, shadow: 0, ext: 0.08, bevel: 0.005 }); g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = rgba(col, 0.55); g.fillRect(-0.26 + k * 0.1, -0.065, 0.05, 0.13); g.restore(); }
  // wide lens shroud at the front
  solid(g, () => { g.beginPath(); g.moveTo(0.22, -0.3); g.lineTo(0.42, -0.34); g.quadraticCurveTo(0.5, 0, 0.42, 0.34); g.lineTo(0.22, 0.3); g.closePath(); }, { at: [0.34, 0], ...GRAPHITE, shadow: 0.06, ext: 0.34, bevel: 0.014 });
  // the lens: a broad blue disc seen edge-on
  g.beginPath(); g.ellipse(0.4, 0, 0.07, 0.29, 0, 0, TAU);
  g.fillStyle = lin(g, 0.33, -0.3, 0.47, 0.3, [[0, '#dff0ff'], [0.3, mix(col, '#ffffff', 0.4)], [1, mix(col, '#000020', 0.5)]]); g.fill();
  g.save(); g.globalCompositeOperation = 'lighter'; g.beginPath(); g.ellipse(0.4, 0, 0.07, 0.29, 0, 0, TAU); glowLine(g, rgba(col, 0.8), 0.016, 0.15); g.restore();
  pool(g, 0.48, 0, 0.45, col, 0.4, 0.8, 1.3);
  g.restore();
  if (fire) pool(g, Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.35, '#ffffff', 0.5);
}

function stasis(g: G, col: string) {
  // circular ceramic pad with an inlaid grid, three emitter posts, a ring floating above
  solid(g, () => circ(g, 0, 0, 0.42), { ...CERAMIC_DIM, shadow: 0.05, ext: 0.42, bevel: 0.02 });
  const grid = (k: number, c: string) => {
    g.strokeStyle = c; g.lineWidth = 0.008 * k;
    g.beginPath();
    for (let q = -0.5; q <= 0.5; q += 0.07) { g.moveTo(q * k, -0.5 * k); g.lineTo(q * k, 0.5 * k); g.moveTo(-0.5 * k, q * k); g.lineTo(0.5 * k, q * k); }
    g.stroke();
  };
  g.save(); circ(g, 0, 0, 0.36); g.clip(); g.fillStyle = '#1a2030'; g.fillRect(-0.5, -0.5, 1, 1); grid(1, 'rgba(160,190,230,0.25)'); g.restore();
  for (let i = 0; i < 3; i++) {
    const t = -Math.PI / 2 + (i * TAU) / 3;
    const ex = Math.cos(t) * 0.37, ey = Math.sin(t) * 0.37;
    solid(g, () => circ(g, ex, ey, 0.055), { at: [ex, ey], ...CERAMIC, shadow: 0.04, ext: 0.06, bevel: 0.01 });
    led(g, ex, ey, 0.02, col, 4);
  }
  // ring shadow on the pad
  g.save(); g.fillStyle = 'rgba(0,0,10,0.5)'; g.beginPath(); g.arc(0.07, 0.1, 0.3, 0, TAU); g.arc(0.07, 0.1, 0.21, 0, TAU, true); g.fill(); g.restore();
  // inside the ring: space is bent (magnified, tinted grid)
  const rx = -0.03, ry = -0.05;
  g.save(); circ(g, rx, ry, 0.21); g.clip();
  g.fillStyle = '#0e1a2a'; g.fillRect(-0.5, -0.5, 1, 1);
  g.save(); g.translate(rx, ry); g.rotate(0.3); grid(1.5, rgba(col, 0.5)); g.restore();
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = rad(g, rx, ry, 0.02, 0.22, [[0, rgba('#ffffff', 0.5)], [0.4, rgba(col, 0.2)], [0.8, rgba(col, 0.05)], [1, rgba(col, 0.4)]]); g.fillRect(-0.5, -0.5, 1, 1);
  g.restore();
  // the ring itself: white ceramic torus with an ice seam
  solid(g, () => { g.beginPath(); g.arc(rx, ry, 0.3, 0, TAU); g.arc(rx, ry, 0.21, 0, TAU, true); }, { at: [rx, ry], ...CERAMIC, shadow: 0, ext: 0.3, bevel: 0.012 });
  circ(g, rx, ry, 0.255); g.save(); g.globalCompositeOperation = 'lighter'; glowLine(g, rgba(col, 0.9), 0.012, 0.12); g.restore();
  pool(g, rx, ry, 0.5, col, 0.25);
}

function forge(g: G, col: string) {
  // square graphite chassis, ceramic corner housings, open top with a gold assembly core
  solid(g, () => rr(g, -0.42, -0.42, 0.84, 0.84, 0.08), { ...GRAPHITE, shadow: 0.06, ext: 0.42, bevel: 0.02 });
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) solid(g, () => rr(g, sx * 0.3 - 0.1, sy * 0.3 - 0.1, 0.2, 0.2, 0.05), { at: [sx * 0.3, sy * 0.3], ...CERAMIC, shadow: 0.03, ext: 0.1, bevel: 0.01 });
  // recess
  rr(g, -0.25, -0.25, 0.5, 0.5, 0.05); g.fillStyle = '#07080c'; g.fill();
  // printed ingots stacked in one housing corner
  for (let k = 0; k < 3; k++) for (let j = 0; j < 2 - (k > 1 ? 1 : 0); j++) {
    const ix = 0.22 + j * 0.075 - k * 0.012, iy = 0.24 + k * 0.035;
    rr(g, ix - 0.035, iy - 0.018, 0.07, 0.036, 0.006);
    g.fillStyle = lin(g, ix - 0.03, iy - 0.02, ix + 0.03, iy + 0.02, [[0, '#fff2b0'], [0.5, col], [1, '#7a5a10']]); g.fill();
  }
  // assembly core: gold lattice sphere with light
  pool(g, 0, 0, 0.55, col, 0.5);
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(0, 0, 0.14, 0.05 + i * 0.03, (i * Math.PI) / 4, 0, TAU); g.strokeStyle = rgba(col, 0.6); g.lineWidth = 0.008; g.stroke(); }
  g.restore();
  led(g, 0, 0, 0.06, col, 3);
  // two articulated arms reaching in
  for (const [bx, by, mx, my] of [[-0.3, -0.3, -0.2, -0.05], [0.3, -0.3, 0.1, -0.2]]) {
    g.beginPath(); g.moveTo(bx, by); g.lineTo(mx, my); g.lineTo(mx * 0.3 + 0.02, my * 0.3 + 0.02);
    g.strokeStyle = '#05060a'; g.lineWidth = 0.05; g.stroke();
    g.strokeStyle = '#c8d0de'; g.lineWidth = 0.03; g.stroke();
    solid(g, () => circ(g, mx, my, 0.03), { at: [mx, my], ...GRAPHITE, shadow: 0.01, ext: 0.03, bevel: 0.006 });
    led(g, mx * 0.3 + 0.02, my * 0.3 + 0.02, 0.012, '#ffffff', 3);
  }
  // gold status strip on the front lip
  strip(g, -0.22, 0.36, 0.08, 0.36, col, 0.016);
}

function railLance(g: G, a: number, col: string, fire: boolean) {
  // slim round mount
  solid(g, () => circ(g, 0, 0, 0.22), { ...GRAPHITE, shadow: 0.05, ext: 0.22, bevel: 0.015 });
  circ(g, 0, 0, 0.18); g.save(); g.globalCompositeOperation = 'lighter'; glowLine(g, rgba(col, 0.5), 0.01, 0.06, false); g.restore();
  g.save(); g.rotate(a);
  // capacitor block at the rear
  solid(g, () => rr(g, -0.42, -0.1, 0.24, 0.2, 0.04), { at: [-0.3, 0], ...CERAMIC, shadow: 0.05, ext: 0.15, bevel: 0.012 });
  for (let k = 0; k < 3; k++) { g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = rgba(col, 0.75); g.fillRect(-0.39 + k * 0.065, -0.06, 0.04, 0.12); g.restore(); }
  // the field between the rails
  g.save(); g.globalCompositeOperation = 'lighter';
  g.fillStyle = lin(g, -0.2, 0, 0.95, 0, [[0, rgba(col, 0.55)], [1, rgba(col, 0.15)]]); g.fillRect(-0.18, -0.03, 1.12, 0.06);
  g.restore();
  // twin long rails
  for (const s of [-1, 1]) {
    solid(g, () => rr(g, -0.22, s * 0.058 - 0.022, 1.18, 0.044, 0.015), { at: [0.37, s * 0.058], ...GRAPHITE, shadow: 0.05, ext: 0.5, bevel: 0.007 });
    g.beginPath(); g.moveTo(-0.2, s * 0.058 - 0.01); g.lineTo(0.94, s * 0.058 - 0.01); g.strokeStyle = 'rgba(230,240,255,0.3)'; g.lineWidth = 0.006; g.stroke();
  }
  // ceramic clamps along the rails
  for (let k = 0; k < 6; k++) { const cx = -0.12 + k * 0.2; solid(g, () => rr(g, cx - 0.02, -0.1, 0.04, 0.2, 0.012), { at: [cx, 0], ...CERAMIC, shadow: 0.03, ext: 0.1, bevel: 0.006 }); }
  led(g, 0.95, 0, 0.02, col, 5);
  g.restore();
  if (fire) pool(g, Math.cos(a) * 0.95, Math.sin(a) * 0.95, 0.3, col, 0.6);
}

function uplink(g: G, col: string, seed: number) {
  // hex ceramic pedestal, tall crystal antenna (seen from above, tip leaning to the upper left),
  // its long shadow, and three drones in orbit
  g.save(); g.fillStyle = lin(g, 0, 0, 0.5, 0.65, [[0, 'rgba(0,0,10,0.5)'], [1, 'rgba(0,0,10,0)']]); g.beginPath(); g.moveTo(-0.06, 0.04); g.lineTo(0.5, 0.65); g.lineTo(0.58, 0.6); g.lineTo(0.06, -0.04); g.closePath(); g.fill(); g.restore();
  solid(g, () => poly(g, 6, 0.34, 0), { ...CERAMIC, shadow: 0.05, ext: 0.34, bevel: 0.018 });
  poly(g, 6, 0.27, 0); g.fillStyle = '#1a2030'; g.fill();
  poly(g, 6, 0.27, 0); g.save(); g.globalCompositeOperation = 'lighter'; glowLine(g, rgba(col, 0.45), 0.01, 0.08, false); g.restore();
  // crystal: hexagonal spire, facets converging on a tip that leans up-left
  const tip: [number, number] = [-0.1, -0.13];
  for (let i = 0; i < 6; i++) {
    const a0 = (i * TAU) / 6, a1 = ((i + 1) * TAU) / 6;
    const v0: [number, number] = [Math.cos(a0) * 0.15, Math.sin(a0) * 0.15], v1: [number, number] = [Math.cos(a1) * 0.15, Math.sin(a1) * 0.15];
    const lit = 0.5 + 0.5 * Math.cos((a0 + a1) / 2 + 2.3);
    g.beginPath(); g.moveTo(v0[0], v0[1]); g.lineTo(v1[0], v1[1]); g.lineTo(tip[0], tip[1]); g.closePath();
    g.fillStyle = mix('#1e2a44', '#f4f8ff', 0.2 + lit * 0.7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 0.005; g.stroke();
  }
  led(g, tip[0], tip[1], 0.03, col, 6);
  pool(g, 0, 0, 0.6, col, 0.25);
  // drones in orbit with short light trails
  for (let i = 0; i < 3; i++) {
    const t = seed + (i * TAU) / 3;
    const dx = Math.cos(t) * 0.42, dy = Math.sin(t) * 0.3 - 0.05;
    g.save(); g.globalCompositeOperation = 'lighter';
    g.beginPath(); g.ellipse(0, -0.05, 0.42, 0.3, 0, t - 0.9, t); g.strokeStyle = rgba(col, 0.45); g.lineWidth = 0.014; g.stroke();
    g.restore();
    g.save(); g.fillStyle = 'rgba(0,0,10,0.4)'; circ(g, dx + 0.05, dy + 0.07, 0.04); g.fill(); g.restore();
    solid(g, () => { g.beginPath(); g.ellipse(dx, dy, 0.06, 0.04, t + Math.PI / 2, 0, TAU); }, { at: [dx, dy], ...CERAMIC, shadow: 0, ext: 0.06, bevel: 0.008 });
    led(g, dx, dy, 0.018, col, 5);
  }
}

function hive(g: G, col: string) {
  // honeycomb of hexagonal nanite canisters on a graphite skid, venting green haze
  solid(g, () => poly(g, 6, 0.44, Math.PI / 6), { ...GRAPHITE, shadow: 0.05, ext: 0.44, bevel: 0.02 });
  const cells: [number, number][] = [[0, 0]];
  for (let i = 0; i < 6; i++) { const t = (i * TAU) / 6; cells.push([Math.cos(t) * 0.22, Math.sin(t) * 0.22]); }
  pool(g, 0, 0, 0.6, col, 0.35);
  for (const [cx, cy] of cells) {
    solid(g, () => poly(g, 6, 0.115, Math.PI / 6, cx, cy), { at: [cx, cy], ...CERAMIC, shadow: 0.04, ext: 0.12, bevel: 0.01 });
    poly(g, 6, 0.065, Math.PI / 6, cx, cy); g.fillStyle = '#08100a'; g.fill();
    // vent slots glowing
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let k = -1; k <= 1; k++) { g.fillStyle = rgba(col, 0.8); g.fillRect(cx - 0.035, cy + k * 0.022 - 0.006, 0.07, 0.011); }
    g.restore();
  }
  // haze puffs drifting out
  const rnd = mulberry32(5);
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 9; k++) { const t = rnd() * TAU, r = 0.25 + rnd() * 0.25; pool(g, Math.cos(t) * r, Math.sin(t) * r, 0.1 + rnd() * 0.08, col, 0.25); }
  g.restore();
}

function lattice(g: G, col: string, fire: boolean) {
  // graphite ring base with spokes, five crystal shards standing in a circle, arcs between them
  solid(g, () => circ(g, 0, 0, 0.4), { ...GRAPHITE, shadow: 0.05, ext: 0.4, bevel: 0.02 });
  circ(g, 0, 0, 0.33); g.strokeStyle = 'rgba(200,190,255,0.25)'; g.lineWidth = 0.012; g.stroke();
  for (let i = 0; i < 10; i++) { const t = (i * TAU) / 10; g.beginPath(); g.moveTo(Math.cos(t) * 0.08, Math.sin(t) * 0.08); g.lineTo(Math.cos(t) * 0.38, Math.sin(t) * 0.38); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.012; g.stroke(); }
  pool(g, 0, 0, 0.6, col, 0.35);
  const pts: [number, number][] = [];
  for (let i = 0; i < 5; i++) {
    const t = -Math.PI / 2 + (i * TAU) / 5;
    const x = Math.cos(t) * 0.24, y = Math.sin(t) * 0.24;
    pts.push([x + Math.cos(t) * 0.12, y + Math.sin(t) * 0.12]);
    shard(g, x, y, 0.22, 0.06, t, col, 1.1);
  }
  shard(g, 0, 0, 0.16, 0.06, -2.3, mix(col, '#ffffff', 0.3), 1.2);
  const rnd = mulberry32(fire ? 4 : 9);
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    if (!fire && i % 2) continue;
    const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % 5];
    g.beginPath(); g.moveTo(x0, y0);
    for (let k = 1; k < 6; k++) { const f = k / 6; g.lineTo(x0 + (x1 - x0) * f + (rnd() - 0.5) * 0.06, y0 + (y1 - y0) * f + (rnd() - 0.5) * 0.06); }
    g.lineTo(x1, y1);
    glowLine(g, rgba(col, 0.9), 0.014, 0.12);
  }
  g.restore();
}

// ------------------------------------------------------------------ the boss: the Harvester

export function paintBoss(g: G, x: number, y: number, S: number, ang = 0, hp = 0.72) {
  g.save();
  g.translate(x, y); g.scale(S, S);
  g.lineJoin = 'round'; g.lineCap = 'round';
  const px = pxs(g);
  const EDGE = '#FF4A2A', HOT = '#FFB070';
  g.save(); g.globalCompositeOperation = 'lighter';
  g.fillStyle = rad(g, 0, 0, 0, 1.3, [[0, 'rgba(255,60,30,0.32)'], [0.45, 'rgba(220,30,30,0.14)'], [1, 'rgba(160,10,30,0)']]);
  circ(g, 0, 0, 1.3); g.fill();
  g.restore();
  g.save(); g.rotate(ang);
  const darkFill = (shape: () => void, ext: number, cx = 0) => {
    g.save(); g.shadowColor = 'rgba(0,0,0,0.9)'; g.shadowBlur = 0.1 * px; g.shadowOffsetY = 0.08 * px; g.shadowOffsetX = 0.04 * px; shape(); g.fillStyle = '#050102'; g.fill(); g.restore();
    shape(); g.fillStyle = lin(g, cx - ext, -ext, cx + ext, ext, [[0, '#5a1c14'], [0.5, '#260a0a'], [1, '#0c0304']]); g.fill();
    // ember heat glowing through the chitin
    g.save(); shape(); g.clip(); g.globalCompositeOperation = 'lighter';
    g.fillStyle = rad(g, cx, 0, 0, ext * 0.9, [[0, 'rgba(255,90,40,0.4)'], [0.6, 'rgba(200,30,20,0.12)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(cx - ext, -ext, ext * 2, ext * 2);
    g.restore();
    // chitin ridges
    g.save(); shape(); g.clip(); g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 0.012;
    for (let k = -3; k <= 3; k++) { g.beginPath(); g.moveTo(cx - ext, k * 0.08); g.quadraticCurveTo(cx, k * 0.08 + 0.05, cx + ext, k * 0.08); g.stroke(); }
    g.restore();
  };
  const rim = (shape: () => void, w0 = 0.022) => {
    const w = w0 * 0.7;
    g.save(); g.shadowColor = EDGE; g.shadowBlur = 0.12 * px; shape(); g.strokeStyle = rgba(EDGE, 0.9); g.lineWidth = w; g.stroke(); g.restore();
    shape(); g.strokeStyle = rgba(HOT, 0.7); g.lineWidth = w * 0.35; g.stroke();
  };
  // six jointed legs (walker)
  for (const s of [-1, 1]) {
    for (const [hx, kx, fx] of [[0.25, 0.45, 0.62], [-0.05, 0.02, -0.02], [-0.35, -0.48, -0.66]]) {
      const hy = s * 0.26, ky = s * 0.62, fy = s * 0.82;
      g.beginPath(); g.moveTo(hx, hy); g.lineTo(kx, ky); g.lineTo(fx, fy);
      g.strokeStyle = '#050102'; g.lineWidth = 0.09; g.stroke();
      g.strokeStyle = '#2a0b08'; g.lineWidth = 0.065; g.stroke();
      g.save(); g.shadowColor = EDGE; g.shadowBlur = 0.06 * px; g.strokeStyle = rgba(EDGE, 0.7); g.lineWidth = 0.012; g.stroke(); g.restore();
      circ(g, kx, ky, 0.04); g.fillStyle = rgba(HOT, 0.9); g.fill();
      circ(g, fx, fy, 0.03); g.fillStyle = '#1a0606'; g.fill();
    }
  }
  // harvester mandibles at the front
  for (const s of [-1, 1]) {
    const mand = () => { g.beginPath(); g.moveTo(0.42, s * 0.12); g.quadraticCurveTo(0.8, s * 0.42, 0.98, s * 0.08); g.quadraticCurveTo(0.78, s * 0.24, 0.52, s * 0.04); g.closePath(); };
    darkFill(mand, 0.4, 0.7); rim(mand, 0.018);
  }
  // abdomen: segmented carapace plates
  for (let k = 3; k >= 0; k--) {
    const cx = -0.62 + k * 0.18, rx = 0.2, ry = 0.34 - Math.abs(k - 2) * 0.04;
    const seg = () => { g.beginPath(); g.ellipse(cx, 0, rx, ry, 0, 0, TAU); };
    darkFill(seg, 0.35, cx); rim(seg, 0.018);
  }
  // thorax shell
  const thor = () => { g.beginPath(); g.moveTo(0.55, 0); g.bezierCurveTo(0.5, -0.32, 0.0, -0.4, -0.15, -0.3); g.lineTo(-0.15, 0.3); g.bezierCurveTo(0.0, 0.4, 0.5, 0.32, 0.55, 0); g.closePath(); };
  darkFill(thor, 0.4, 0.2); rim(thor, 0.026);
  // spine vents glowing ember, bio sacs
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 6; k++) { const vx = -0.7 + k * 0.17; g.fillStyle = rad(g, vx, 0, 0, 0.07, [[0, 'rgba(255,220,180,0.9)'], [0.4, 'rgba(255,110,50,0.6)'], [1, 'rgba(255,50,30,0)']]); g.beginPath(); g.ellipse(vx, 0, 0.07, 0.03, 0, 0, TAU); g.fill(); }
  for (const s of [-1, 1]) { g.fillStyle = rad(g, -0.55, s * 0.2, 0, 0.1, [[0, 'rgba(255,180,120,0.7)'], [1, 'rgba(255,50,30,0)']]); circ(g, -0.55, s * 0.2, 0.1); g.fill(); }
  g.restore();
  // sensor eyes and a hot maw between the mandibles
  for (const s of [-1, 1]) { circ(g, 0.42, s * 0.12, 0.035); g.fillStyle = '#fff0dc'; g.fill(); }
  g.fillStyle = rad(g, 0.55, 0, 0, 0.14, [[0, '#fff0e0'], [0.4, '#FF8A40'], [1, 'rgba(255,60,30,0)']]); circ(g, 0.55, 0, 0.14); g.fill();
  // health: an ellipse along the heading
  g.lineCap = 'round';
  g.beginPath(); g.ellipse(0, 0, 1.08, 0.95, 0, 0, TAU); g.lineWidth = 0.09; g.strokeStyle = 'rgba(20,4,10,0.85)'; g.stroke();
  g.save(); g.shadowColor = '#FF3D6A'; g.shadowBlur = 0.1 * px;
  g.beginPath(); g.ellipse(0, 0, 1.08, 0.95, 0, -Math.PI / 2, -Math.PI / 2 + TAU * hp); g.lineWidth = 0.055; g.strokeStyle = '#FF3D5A'; g.stroke();
  g.restore();
  g.restore();
  g.restore();
}

// ------------------------------------------------------------------ the board

export function paintBoard(g: G, S = 78, o: BoardOpts = {}) {
  const P = buildPath();
  const W = COLS * S, H = ROWS * S;
  const rnd = mulberry32(0xf00d);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#05070d'; g.fillRect(0, 0, W, H);
  g.setTransform(S, 0, 0, S, 0, 0);
  g.lineCap = 'round'; g.lineJoin = 'round';

  // ---- 1. ceramic plating everywhere, the guideway on top
  plating(g, 0, 0, COLS, ROWS, 101, 0.1);
  lanePath(g, P); g.strokeStyle = '#8a94a8'; g.lineWidth = 1.08; g.stroke();
  lanePath(g, P); g.strokeStyle = '#3a4252'; g.lineWidth = 1.04; g.stroke();
  {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const q = c.getContext('2d')!;
    q.setTransform(S, 0, 0, S, 0, 0);
    q.lineCap = 'round'; q.lineJoin = 'round';
    // dark glass roadbed with depth: a faint lit layer under the glass
    q.fillStyle = '#060a12'; q.fillRect(0, 0, COLS, ROWS);
    q.beginPath(); q.rect(0, 0, COLS, ROWS); fillNoise(q, 222, 0.08, 0.06, 0.1, 1);
    // glass panel joints across the bed every half tile
    for (let d = 0; d < P.len; d += 0.5) {
      const p = at(P, d, 0);
      q.save(); q.translate(p.x, p.y); q.rotate(Math.atan2(p.hy, p.hx));
      q.fillStyle = 'rgba(0,0,0,0.6)'; q.fillRect(-0.006, -0.5, 0.012, 1);
      q.fillStyle = 'rgba(160,190,240,0.08)'; q.fillRect(0.008, -0.5, 0.006, 1);
      q.restore();
    }
    // under-glass conduits (soft teal), seen through the dark glass
    for (const off of [-0.16, 0.16]) { lanePath(q, P, off); q.strokeStyle = rgba(BIO, 0.07); q.lineWidth = 0.08; q.stroke(); lanePath(q, P, off); q.strokeStyle = rgba(BIO, 0.22); q.lineWidth = 0.008; q.stroke(); }
    // glossy reflection streaks along the bed
    for (let k = 0; k < 40; k++) {
      const d = rnd() * P.len, p = at(P, d, (rnd() - 0.5) * 0.7);
      q.save(); q.translate(p.x, p.y); q.rotate(Math.atan2(p.hy, p.hx));
      q.fillStyle = lin(q, -0.3, 0, 0.3, 0, [[0, 'rgba(170,200,255,0)'], [0.5, 'rgba(170,200,255,0.07)'], [1, 'rgba(170,200,255,0)']]);
      q.fillRect(-0.3, -0.03, 0.6, 0.06);
      q.restore();
    }
    // guide rails with coil segments
    for (const off of [-0.3, 0.3]) {
      lanePath(q, P, off); q.strokeStyle = '#020306'; q.lineWidth = 0.11; q.stroke();
      lanePath(q, P, off); q.strokeStyle = '#3a4254'; q.lineWidth = 0.075; q.stroke();
      lanePath(q, P, off - 0.012); q.strokeStyle = 'rgba(210,225,250,0.35)'; q.lineWidth = 0.012; q.stroke();
      for (let d = 0.05; d < P.len; d += 0.14) {
        const p = at(P, d, off);
        q.save(); q.translate(p.x, p.y); q.rotate(Math.atan2(p.hy, p.hx));
        q.fillStyle = '#12161e'; q.fillRect(-0.035, -0.032, 0.07, 0.064);
        q.fillStyle = 'rgba(150,170,210,0.35)'; q.fillRect(-0.03, -0.028, 0.06, 0.01);
        q.restore();
      }
    }
    // thin light strips at the edges and a faint centre strip
    for (const off of [-0.45, 0.45]) { lanePath(q, P, off); q.strokeStyle = 'rgba(230,240,255,0.18)'; q.lineWidth = 0.04; q.stroke(); lanePath(q, P, off); q.strokeStyle = 'rgba(240,246,255,0.85)'; q.lineWidth = 0.01; q.stroke(); }
    lanePath(q, P, 0, 30); q.setLineDash([0.06, 0.24]); q.strokeStyle = rgba(BIO, 0.55); q.lineWidth = 0.014; q.stroke(); q.setLineDash([]);
    q.globalCompositeOperation = 'destination-in';
    lanePath(q, P); q.strokeStyle = '#fff'; q.lineWidth = 1.0; q.stroke();
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); g.restore();
  }
  for (const off of [-0.52, 0.52]) { lanePath(g, P, off); g.strokeStyle = 'rgba(230,240,255,0.25)'; g.lineWidth = 0.01; g.stroke(); }

  // ---- 2. city blocks (same footprints as the Modern block, rebuilt)
  roof(g, 2.18, 0.5, 3.0, 1.15, { h: 1.8, seed: 1, gardens: 'sw' });
  roof(g, 5.35, 0.5, 3.4, 1.15, { h: 1.3, seed: 2, dark: true, gardens: 's' });
  roof(g, 8.92, 0.5, 1.2, 2.35, { h: 2.4, seed: 3, gardens: 'w' });
  roof(g, -0.2, 1.3, 1.0, 1.55, { h: 1.4, seed: 4, dark: true });
  roof(g, 0.15, 3.15, 3.78, 1.7, { h: 0.9, seed: 5, gardens: 's' });
  roof(g, 4.07, 3.15, 3.78, 1.7, { h: 1.1, seed: 6, gardens: 'n' });
  roof(g, 9.15, 3.15, 0.95, 2.7, { h: 2.0, seed: 7, dark: true, gardens: 'w' });
  // block B: bioluminescent garden (park), translucent plaza, small roof
  {
    rr(g, 2.15, 6.15, 2.75, 1.7, 0.1);
    g.fillStyle = lin(g, 2.15, 6.15, 4.9, 7.85, [[0, '#10282a'], [1, '#081416']]); g.fill();
    rr(g, 2.15, 6.15, 2.75, 1.7, 0.1); fillNoise(g, 301, 0.6, 0.1, 0.5, 1);
    rr(g, 2.15, 6.15, 2.75, 1.7, 0.1); g.strokeStyle = '#8a94a8'; g.lineWidth = 0.03; g.stroke();
    // glowing moss patches
    const mr = mulberry32(302);
    for (let k = 0; k < 18; k++) { const x = 2.3 + mr() * 2.45, y = 6.3 + mr() * 1.4; pool(g, x, y, 0.12 + mr() * 0.12, BIO, 0.12); }
  }
  plating(g, 5.0, 6.15, 2.0, 1.7, 303, 0.55);
  roof(g, 7.12, 6.15, 1.6, 0.8, { h: 0.8, seed: 8, dark: true });
  plating(g, 7.12, 7.05, 1.65, 0.8, 304, 0.5);
  plating(g, 8.9, 6.15, 1.2, 1.7, 305, 0.3);
  // block C: landing field (was the parking lot)
  {
    rr(g, 0.15, 9.15, 7.7, 1.7, 0.06); g.fillStyle = '#141924'; g.fill();
    rr(g, 0.15, 9.15, 7.7, 1.7, 0.06); fillNoise(g, 401, 0.3, 0.06, 0.3, 1);
    rr(g, 0.15, 10.85, 3.7, 0.98, 0.06); g.fillStyle = '#141924'; g.fill();
    // guidance lines in the old bay pattern, as light strips
    g.strokeStyle = 'rgba(200,220,255,0.18)'; g.lineWidth = 0.012;
    for (let i = 0; i <= 15; i++) { g.beginPath(); g.moveTo(0.25 + i * 0.5, 9.2); g.lineTo(0.25 + i * 0.5, 9.4); g.moveTo(0.25 + i * 0.5, 10.6); g.lineTo(0.25 + i * 0.5, 10.8); g.stroke(); }
  }
  plating(g, 9.12, 8.15, 0.9, 3.7, 403, 0.2);
  roof(g, -0.1, 12.12, 2.15, 2.0, { h: 1.4, seed: 9, gardens: 'ne' });
  plating(g, 2.2, 11.95, 1.75, 0.9, 501, 0.4);
  plating(g, 5.05, 11.95, 1.9, 0.9, 502, 0.4);
  roof(g, 7.1, 11.95, 3.0, 2.2, { h: 0.9, seed: 10, windows: false, dark: true });

  // cool grade over the unlit ground (same as Modern)
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'color'; g.fillStyle = 'rgba(30,60,140,0.3)'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = '#b8bccc'; g.fillRect(0, 0, W, H);
  g.restore();
  // ---- 3. props, avoiding tower tiles
  const taken = new Set(PLACEMENT.map(([, c, r]) => `${c},${r}`));
  const free = (x: number, y: number) => !taken.has(`${Math.floor(x)},${Math.floor(y)}`);
  solarPetals(g, 2.9, 1.08, 0.3, 0.2); oculus(g, 3.95, 0.95, 0.17, 1); oculus(g, 4.6, 1.2, 0.13, 0.6);
  landingPad(g, 7.6, 1.08, 0.42); hoverCraft(g, 7.6, 1.08, -0.4, '#d8dee8', 0.5, 0.26);
  oculus(g, 9.5, 1.55, 0.16, 0.9); solarPetals(g, 9.5, 2.45, 0.22, 0.5);
  oculus(g, 0.35, 2.3, 0.12, 0.7);
  // block A roof props (towers at (2,3), (4,3), (6,3))
  solarPetals(g, 0.6, 3.75, 0.3, 0.6); oculus(g, 1.5, 4.4, 0.16, 0.8); oculus(g, 2.6, 4.45, 0.13, 0.5);
  vent(g, 3.4, 3.4, 0.05); oculus(g, 3.5, 4.25, 0.12, 0.4);
  solarPetals(g, 5.3, 4.3, 0.28, 0.1); vent(g, 5.4, 3.45, 0.05);
  oculus(g, 7.3, 3.6, 0.15, 1); solarPetals(g, 7.25, 4.35, 0.22, 0.8);
  if (free(9.6, 3.8)) oculus(g, 9.6, 3.7, 0.15, 0.8);
  // block B
  oculus(g, 7.6, 6.55, 0.15, 0.8); vent(g, 8.3, 6.5, 0.05);
  g.save();
  g.beginPath(); g.moveTo(2.15, 7.4); g.bezierCurveTo(2.8, 7.3, 3.2, 6.8, 3.5, 6.5); g.moveTo(3.5, 6.5); g.bezierCurveTo(3.9, 6.9, 4.3, 7.3, 4.9, 7.2);
  g.strokeStyle = '#2e3646'; g.lineWidth = 0.14; g.stroke();
  g.strokeStyle = rgba(BIO, 0.35); g.lineWidth = 0.008; g.stroke();
  g.restore();
  circ(g, 3.5, 6.5, 0.42); g.fillStyle = '#2a3242'; g.fill();
  circ(g, 3.5, 6.5, 0.42); g.strokeStyle = '#8a94a8'; g.lineWidth = 0.025; g.stroke();
  bench(g, 2.6, 7.62, 0);
  // shuttle pad along col 0 (was the bus bay)
  rr(g, 0.08, 5.3, 0.76, 2.9, 0.1); g.fillStyle = '#161b26'; g.fill(); g.strokeStyle = 'rgba(220,232,250,0.3)'; g.lineWidth = 0.012; g.stroke();
  hoverCraft(g, 0.46, 6.75, Math.PI / 2, '#cfd6e2', 1.9, 0.5);
  // landing field pads and craft
  {
    const cr = mulberry32(55);
    for (let i = 0; i < 7; i++) {
      const cx = 0.75 + i * 1.0;
      for (const cy of [9.6, 10.4]) {
        if (!free(cx, cy)) continue;
        landingPad(g, cx, cy, 0.33, false);
        if (cr() < 0.55) hoverCraft(g, cx, cy, (cy < 10 ? Math.PI / 2 : -Math.PI / 2) + (cr() - 0.5) * 0.4, ['#8a94a8', '#6a7488', '#9aa2b4', '#5a6478'][Math.floor(cr() * 4)], 0.44, 0.24);
      }
    }
    for (const cx of [0.75, 1.75, 2.75]) { landingPad(g, cx, 11.35, 0.33, false); if (cx !== 1.75) hoverCraft(g, cx, 11.35, -Math.PI / 2, '#b4bccb', 0.44, 0.24); }
  }
  for (const cy of [8.7, 9.7, 10.7]) { landingPad(g, 9.56, cy, 0.34, false); if (cy !== 9.7) hoverCraft(g, 9.56, cy, Math.PI, '#9aa6ba', 0.44, 0.24); }
  oculus(g, 0.55, 12.6, 0.16, 0.8); solarPetals(g, 1.45, 13.3, 0.3, 0.3);
  // alien trees in the garden and planters
  alienTree(g, 2.55, 6.55, 0.3, 11); alienTree(g, 2.5, 7.3, 0.22, 13); alienTree(g, 3.55, 7.45, 0.2, 15);
  alienTree(g, 0.45, 8.6, 0.25, 17); alienTree(g, 6.6, 12.35, 0.2, 19);
  // crystal spires grown through the plazas and the park
  spire(g, 4.45, 7.3, 0.8, 71, CRYSTAL);
  spire(g, 7.75, 7.6, 0.5, 72, CRYSTAL2);
  spire(g, 2.95, 12.45, 0.55, 73, CRYSTAL);
  spire(g, 6.3, 1.25, 0.6, 74, CRYSTAL);
  spire(g, 9.6, 5.3, 0.4, 75, CRYSTAL2);
  // slender glass bridge from the block A roof to the plaza, over the guideway
  {
    const bx = 6.6;
    g.save();
    g.fillStyle = 'rgba(0,0,8,0.45)'; g.fillRect(bx - 0.07 + 0.12, 4.85 + 0.16, 0.18, 1.3);
    rr(g, bx - 0.09, 4.8, 0.18, 1.4, 0.04); g.fillStyle = 'rgba(150,180,230,0.16)'; g.fill();
    g.strokeStyle = '#cfd6e2'; g.lineWidth = 0.02; g.beginPath(); g.moveTo(bx - 0.09, 4.8); g.lineTo(bx - 0.09, 6.2); g.moveTo(bx + 0.09, 4.8); g.lineTo(bx + 0.09, 6.2); g.stroke();
    for (let y = 4.9; y < 6.2; y += 0.2) { g.strokeStyle = 'rgba(200,215,240,0.35)'; g.lineWidth = 0.006; g.beginPath(); g.moveTo(bx - 0.09, y); g.lineTo(bx + 0.09, y); g.stroke(); }
    g.restore();
  }

  // ---- 4. the shield wall where the Modern overpass stood, with the rift torn through it
  const wallA: [number, number] = [-0.4, 0.1], wallB: [number, number] = [10.4, 0.1];
  shieldWall(g, wallA, wallB, P);

  // ---- 5. the shield generator at the exit
  generator(g, P);


  // ---- 6. light pass: pylons along the guideway, window spill, bioluminescence
  const lamps: [number, number][] = [];
  for (let d = 1.6; d < P.len - 3; d += 2.6) {
    const side = Math.round(d / 2.6) % 2 ? 1 : -1;
    const p = at(P, d, side * 0.62);
    if (taken.has(`${Math.floor(p.x)},${Math.floor(p.y)}`)) continue;
    lamps.push([p.x, p.y]);
  }
  for (const [x, y] of lamps) { pool(g, x, y, 1.15, LAMP, 0.2); pool(g, x, y, 0.45, LAMP, 0.22); }
  // warm light pouring through the rift down the guideway
  for (const [d, r0, a0] of [[1.6, 1.0, 0.35], [2.6, 0.8, 0.2], [3.4, 0.6, 0.1]] as [number, number, number][]) { const p = at(P, d, 0); pool(g, p.x, p.y, r0, EMBER, a0, 0.9, 1.3); }
  // reflections of the pylons in the glass bed
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const [x, y] of lamps) { g.fillStyle = lin(g, 0, y, 0, y + 0.8, [[0, rgba(LAMP, 0.2)], [1, rgba(LAMP, 0)]]); g.beginPath(); g.ellipse(x, y + 0.38, 0.04, 0.4, 0, 0, TAU); g.fill(); }
  g.restore();
  // crystal light reflected in the glass guideway near the spires
  for (const [x, y, c] of [[4.45, 7.25, CRYSTAL], [6.2, 0.9, CRYSTAL], [7.7, 7.55, CRYSTAL2], [2.85, 12.35, CRYSTAL]] as [number, number, string][]) pool(g, x, y, 1.6, c, 0.1);
  for (const [x, y] of [[2.35, 6.9], [4.0, 6.45]] as [number, number][]) pool(g, x, y, 0.8, BIO, 0.15);

  // ---- 7. towers ground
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
    if (role === 'bombard' || role === 'marksman') { if (Math.hypot(bp.x - x, bp.y - y) < 4) tgt = { x: bp.x, y: bp.y }; }
    if (tgt) ang = Math.atan2(tgt.y - y, tgt.x - x);
    return { role, c, r, x, y, ang, tgt };
  });
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  if (o.towers !== false) for (const t of towers) paintTowerGround(t.role, g, t.x * S, t.y * S, S);
  g.restore();

  // ---- 8. ground effects
  if (o.fx !== false) {
    // stasis fields on the guideway: a bent-light disc
    for (const d of [9.8, 33.8]) {
      const p = at(P, d, 0);
      g.save(); g.globalCompositeOperation = 'lighter';
      pool(g, p.x, p.y, 0.75, ROLE_COLOR.snare, 0.25);
      for (const r0 of [0.35, 0.55, 0.7]) { circ(g, p.x, p.y, r0); g.strokeStyle = rgba(ROLE_COLOR.snare, 0.35 - r0 * 0.3); g.lineWidth = 0.02; g.stroke(); }
      g.restore();
    }
    // nanite haze over the guideway
    {
      const p = at(P, 30.0, 0.05);
      const tr = mulberry32(9);
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 14; k++) pool(g, p.x + (tr() - 0.5) * 0.9, p.y + (tr() - 0.5) * 0.7, 0.2 + tr() * 0.2, ROLE_COLOR.plague, 0.18);
      for (let k = 0; k < 40; k++) { g.fillStyle = rgba('#e0ffc0', 0.6); g.fillRect(p.x + (tr() - 0.5) * 1.0, p.y + (tr() - 0.5) * 0.8, 0.015, 0.015); }
      g.restore();
    }
  }

  // ---- 9. the swarm
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const e of enemies) enemyHalo(g, e, 1);
  g.restore();
  for (const e of enemies) futureEnemyBody(g, e);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  if (o.swarm !== false) paintBoss(g, bp.x * S, bp.y * S, S, Math.atan2(bp.hy, bp.hx), 0.64);
  g.restore();

  // ---- 10. towers
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  if (o.towers !== false) for (const t of towers) paintTower(t.role, g, t.x * S, t.y * S, S, { angle: t.ang, fire: o.fx !== false, seed: t.c + t.r });
  g.restore();
  if (o.fx !== false && o.towers !== false) attacks(g, towers, enemies, bp);
  for (const [x, y] of lamps) lightPylon(g, x, y);

  // ---- 11. vignette + grain
  g.setTransform(1, 0, 0, 1, 0, 0);
  const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.55);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,8,0.55)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  g.beginPath(); g.rect(0, 0, W, H); fillNoise(g, 909, 0.5, 0.05, 0.08, 1);
  g.restore();
}

function shieldWall(g: G, A: [number, number], B: [number, number], P: Path) {
  const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy);
  const ang = Math.atan2(dy, dx);
  // where the lane crosses the wall
  let tHole = 0;
  for (let i = 0; i < P.n; i++) { const vx = P.px[i] - A[0], vy = P.py[i] - A[1]; if (Math.abs(vx * dy - vy * dx) / L < 0.02) { tHole = (vx * dx + vy * dy) / L; break; } }
  g.save(); g.translate(A[0], A[1]); g.rotate(ang);
  const T = 0.55; // wall thickness
  // shadow
  g.fillStyle = 'rgba(0,0,8,0.6)'; g.fillRect(-0.2, -T / 2 + 0.18, L + 0.4, T + 0.12);
  const rnd = mulberry32(81);
  const hole0 = tHole - 0.58, hole1 = tHole + 0.58;
  // wall body: graphite base with hex panels on top, broken at the rift
  const jag = (x0: number, dir: number) => { const pts: [number, number][] = []; for (let k = 0; k <= 6; k++) pts.push([x0 + dir * (k % 2 ? rnd() * 0.1 : 0.12 + rnd() * 0.22), -T / 2 + (k * T) / 6]); return pts; };
  const jL = jag(hole0, -1), jR = jag(hole1, 1);
  const seg = (x0: number, x1: number, jagR: [number, number][] | null, jagL: [number, number][] | null) => {
    g.beginPath(); g.moveTo(x0, -T / 2);
    if (jagR) { g.lineTo(jagR[0][0], -T / 2); for (const [x, y] of jagR) g.lineTo(x, y); g.lineTo(jagR[6][0], T / 2); } else { g.lineTo(x1, -T / 2); g.lineTo(x1, T / 2); }
    if (jagL) { g.lineTo(jagL[6][0], T / 2); for (let k = 6; k >= 0; k--) g.lineTo(jagL[k][0], jagL[k][1]); } else { g.lineTo(x0, T / 2); }
    g.closePath();
  };
  const segs: [() => void, number][] = [[() => seg(-0.3, hole0, jL, null), (hole0 - 0.3) / 2], [() => seg(hole1, L + 0.3, null, jR), (hole1 + L) / 2]];
  for (const [sh, cx] of segs) {
    solid(g, sh, { at: [cx, 0], ...GRAPHITE, shadow: 0.08, ext: 1.5, bevel: 0.02 });
    // hex energy panels set into the top
    g.save(); sh(); g.clip();
    const hr = 0.085;
    for (let row = -1; row <= 2; row++) for (let col = -2; col < L / (hr * 1.5) + 2; col++) {
      const hx = -0.3 + col * hr * 1.5, hy = -T / 2 + 0.07 + row * hr * 1.73 + (col % 2 ? hr * 0.87 : 0);
      poly(g, 6, hr * 0.9, 0, hx, hy);
      const dist = Math.min(Math.abs(hx - hole0), Math.abs(hx - hole1));
      g.fillStyle = rgba('#8fc8ff', 0.18 + 0.14 * rnd()); g.fill();
      g.strokeStyle = dist < 0.5 ? rgba(EMBER, 0.7 * (1 - dist / 0.5)) : 'rgba(190,225,255,0.6)'; g.lineWidth = 0.008; g.stroke();
    }
    g.restore();
    // ceramic coping on the inner (city) face
    sh(); g.save(); g.clip(); g.fillStyle = 'rgba(230,238,250,0.35)'; g.fillRect(-1, T / 2 - 0.05, L + 2, 0.05); g.restore();
  }
  // anchor towers at both ends of the visible wall
  for (const x of [] as number[]) { solid(g, () => poly(g, 6, 0.3, 0, x, 0), { at: [x, 0], ...CERAMIC, shadow: 0.1, ext: 0.3, bevel: 0.02 }); poly(g, 6, 0.18, 0, x, 0); g.fillStyle = '#1a2030'; g.fill(); led(g, x, 0, 0.05, '#bfe4ff', 4); }
  // the barrier field shimmering over the wall
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const [x0, x1] of [[-0.3, hole0 - 0.1], [hole1 + 0.1, L + 0.3]]) { g.fillStyle = lin(g, 0, -T, 0, T, [[0, 'rgba(150,210,255,0)'], [0.5, 'rgba(150,210,255,0.18)'], [1, 'rgba(150,210,255,0)']]); g.fillRect(x0, -T, x1 - x0, T * 2); }
  g.restore();
  // emitter pylons along the wall
  for (let x = 0.2; x < L; x += 0.9) {
    if (Math.abs(x - tHole) < 0.8) continue;
    solid(g, () => circ(g, x, 0, 0.08), { at: [x, 0], ...CERAMIC, shadow: 0.05, ext: 0.08, bevel: 0.012 });
    led(g, x, 0, 0.03, '#bfe4ff', 4);
  }
  // shattered hex fragments scattered inward, glowing at the broken edges
  for (let k = 0; k < 10; k++) {
    const fx = tHole + (rnd() - 0.5) * 1.5, fy = T / 2 + 0.05 + rnd() * 0.4;
    if (Math.abs(fx - tHole) < 0.35 && fy < 0.5) continue;
    g.save(); g.translate(fx, fy); g.rotate(rnd() * TAU);
    solid(g, () => { g.beginPath(); g.moveTo(-0.05, -0.03); g.lineTo(0.05, -0.04); g.lineTo(0.03, 0.04); g.lineTo(-0.04, 0.03); g.closePath(); }, { ...GRAPHITE, shadow: 0.02, ext: 0.05, bevel: 0.005, edge: rgba(EMBER, 0.8), edgeW: 0.006, glow: 0.05 });
    g.restore();
  }
  // the rift: torn edges burning ember, warm light pouring through
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const jg of [jL, jR]) {
    g.beginPath(); jg.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    glowLine(g, rgba(EMBER, 0.95), 0.03, 0.2);
  }
  g.fillStyle = rad(g, tHole, 0, 0, 1.6, [[0, 'rgba(255,190,110,0.75)'], [0.3, 'rgba(255,100,40,0.35)'], [1, 'rgba(255,50,30,0)']]);
  g.beginPath(); g.ellipse(tHole, 0.4, 1.6, 1.25, 0, 0, TAU); g.fill();
  // the hole itself: a ragged burning gap
  g.fillStyle = rad(g, tHole, 0, 0, 0.6, [[0, 'rgba(255,230,190,0.9)'], [0.5, 'rgba(255,120,50,0.6)'], [1, 'rgba(255,60,30,0)']]);
  g.beginPath(); g.ellipse(tHole, 0, 0.6, 0.3, 0, 0, TAU); g.fill();
  g.restore();
  g.restore();
}

function generator(g: G, P: Path) {
  const ex = P.px[P.n - 1];
  const cy = 13.55;
  // stepped forecourt where the guideway ends
  for (let k = 0; k < 3; k++) {
    rr(g, ex - 0.95 + k * 0.04, 12.42 + k * 0.07, 1.9 - k * 0.08, 0.075, 0.02);
    g.fillStyle = mix('#4a5468', '#9aa4b8', k / 3); g.fill();
  }
  // wings of the arcology base either side (old city hall footprint)
  for (const s of [-1, 1]) roof(g, s < 0 ? ex - 2.35 : ex + 1.0, 13.0, 1.35, 1.3, { h: 1.1, seed: 20 + s, windows: false, gardens: 'n' });
  // the generator: ringed ceramic housing, radial cooling fins, emitter pylons, a bright core
  const R = 1.05;
  g.save(); g.fillStyle = 'rgba(0,0,8,0.6)'; circ(g, ex + 0.14, cy + 0.2, R); g.fill(); g.restore();
  for (let i = 0; i < 24; i++) {
    const t = (i * TAU) / 24;
    g.save(); g.translate(ex, cy); g.rotate(t);
    solid(g, () => rr(g, R * 0.78, -0.03, R * 0.26, 0.06, 0.015), { at: [R * 0.91, 0], ...CERAMIC_DIM, shadow: 0.03, ext: 0.12, bevel: 0.006 });
    g.restore();
  }
  solid(g, () => circ(g, ex, cy, R * 0.8), { at: [ex, cy], ...CERAMIC_DIM, shadow: 0.08, ext: R * 0.8, bevel: 0.025 });
  solid(g, () => circ(g, ex, cy, R * 0.6), { at: [ex, cy], top: '#262c3a', mid: '#10131a', bot: '#05060a', shadow: 0.03, ext: R * 0.6, bevel: 0.02 });
  // conduit ring
  circ(g, ex, cy, R * 0.7); g.save(); g.globalCompositeOperation = 'lighter'; glowLine(g, rgba(BIO, 0.7), 0.02, 0.15); g.restore();
  for (let i = 0; i < 6; i++) {
    const t = (i * TAU) / 6 + 0.26;
    const x = ex + Math.cos(t) * R * 0.5, y = cy + Math.sin(t) * R * 0.5;
    solid(g, () => circ(g, x, y, 0.07), { at: [x, y], ...CERAMIC, shadow: 0.04, ext: 0.07, bevel: 0.01 });
    led(g, x, y, 0.025, '#dff8ff', 4);
  }
  // core sphere
  solid(g, () => circ(g, ex, cy, 0.3), { at: [ex, cy], top: '#e8fbff', mid: '#58c8e8', bot: '#103a5a', shadow: 0.04, ext: 0.3, bevel: 0.02 });
  pool(g, ex, cy, 2.2, '#bff4ff', 0.14);
  g.save(); g.globalCompositeOperation = 'lighter';
  g.fillStyle = rad(g, ex - 0.04, cy - 0.05, 0, 0.5, [[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(210,248,255,0.9)'], [0.6, 'rgba(90,210,240,0.4)'], [1, 'rgba(60,180,230,0)']]); circ(g, ex, cy, 0.5); g.fill();
  g.restore();
  pool(g, ex, cy, 1.0, '#7fe0ff', 0.35);
  // the shield it projects: a faint hex dome edge over the city
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const [rr0, a0] of [[1.3, 0.3], [1.5, 0.15]] as [number, number][]) { g.beginPath(); g.arc(ex, cy, R * rr0, Math.PI * 1.08, Math.PI * 1.92); g.strokeStyle = rgba('#aae4ff', a0); g.lineWidth = 0.03; g.stroke(); }
  g.restore();
  // landing pad on the east wing (was the helipad)
  const hx = 8.6, hy = 13.05;
  landingPad(g, hx, hy, 0.85, true);
  hoverCraft(g, hx, hy, -0.5, '#e0e6ee', 1.0, 0.42, '#bfe4ff');
}

interface TW { role: Role; x: number; y: number; ang: number; tgt: { x: number; y: number } | null }
function attacks(g: G, towers: TW[], enemies: Enemy[], bp: { x: number; y: number }) {
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const t of towers) {
    const col = ROLE_COLOR[t.role];
    const tg = t.tgt;
    const c = Math.cos(t.ang), s = Math.sin(t.ang);
    switch (t.role) {
      case 'shooter': {
        if (!tg) break;
        // twin pulse bolts
        for (const o of [-1, 1]) for (let k = 0; k < 2; k++) {
          const f0 = 0.3 + k * 0.35;
          const x0 = t.x + c * 0.45 - s * o * 0.085 + (tg.x - t.x) * f0, y0 = t.y + s * 0.45 + c * o * 0.085 + (tg.y - t.y) * f0;
          g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + c * 0.2, y0 + s * 0.2); glowLine(g, col, 0.03, 0.12);
        }
        pool(g, tg.x, tg.y, 0.25, '#ffffff', 0.45);
        break;
      }
      case 'bombard': {
        if (!tg) break;
        // a thick beam that detonates over an area
        const x0 = t.x + c * 0.5, y0 = t.y + s * 0.5;
        const d = Math.hypot(tg.x - x0, tg.y - y0);
        g.save(); g.translate(x0, y0); g.rotate(Math.atan2(tg.y - y0, tg.x - x0));
        g.fillStyle = lin(g, 0, -0.12, 0, 0.12, [[0, rgba(col, 0)], [0.3, rgba(col, 0.45)], [0.5, 'rgba(230,240,255,0.8)'], [0.7, rgba(col, 0.45)], [1, rgba(col, 0)]]);
        g.fillRect(0, -0.12, d, 0.24);
        g.restore();
        pool(g, tg.x, tg.y, 0.9, col, 0.45); pool(g, tg.x, tg.y, 0.35, '#ffffff', 0.4);
        circ(g, tg.x, tg.y, 0.75); g.strokeStyle = rgba('#b8ccff', 0.6); g.lineWidth = 0.03; g.stroke();
        break;
      }
      case 'snare': break; // field drawn on the ground
      case 'marksman': {
        if (!tg) break;
        const x0 = t.x + c * 0.95, y0 = t.y + s * 0.95;
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(t.x + c * 6, t.y + s * 6);
        glowLine(g, rgba(col, 0.9), 0.03, 0.18);
        break;
      }
      case 'rally': {
        for (const u of towers) {
          if (u === t) continue;
          if (Math.hypot(u.x - t.x, u.y - t.y) > 1.9) continue;
          g.beginPath(); g.moveTo(t.x - 0.1, t.y - 0.13); g.lineTo(u.x, u.y);
          g.strokeStyle = rgba(col, 0.4); g.lineWidth = 0.012; g.stroke();
          circ(g, u.x, u.y, 0.36); g.strokeStyle = rgba(col, 0.22); g.lineWidth = 0.012; g.stroke();
        }
        break;
      }
      case 'plague': {
        const tx2 = tg ? tg.x : t.x, ty2 = tg ? tg.y : t.y;
        // a drifting stream of nanite motes
        const r = mulberry32(31);
        for (let k = 0; k < 30; k++) { const f = r(); const x = t.x + (tx2 - t.x) * f + (r() - 0.5) * 0.3, y = t.y + (ty2 - t.y) * f + (r() - 0.5) * 0.3 - Math.sin(f * Math.PI) * 0.25; pool(g, x, y, 0.07, col, 0.5); }
        break;
      }
      case 'storm': {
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
            for (let q = 1; q <= 6; q++) { const f = q / 6; g.lineTo(a0.x + (b0.x - a0.x) * f + (q < 6 ? (zr() - 0.5) * 0.12 : 0), a0.y + (b0.y - a0.y) * f + (q < 6 ? (zr() - 0.5) * 0.12 : 0)); }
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
  void bp;
  g.restore();
}

// ------------------------------------------------------------------ portraits

export function paintTowerPortrait(role: Role, g: G, size = 320) {
  const S = size * 0.56;
  const cx = size / 2, cy = size / 2;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#05070d'; g.fillRect(0, 0, size, size);
  g.setTransform(S, 0, 0, S, cx - S * 0.5, cy - S * 0.5);
  const ext = size / S / 2 + 0.1;
  const x0 = 0.5 - ext, y0 = 0.5 - ext, w = ext * 2;
  if (role === 'shooter' || role === 'bombard' || role === 'snare') roof(g, x0 - 0.3, y0 - 0.3, w + 0.6, w + 0.6, { h: 0, seed: 70 + ROLES.indexOf(role), windows: false });
  else plating(g, x0, y0, w, w, 80 + ROLES.indexOf(role), 0.3);
  g.setTransform(S, 0, 0, S, cx - S * 0.5, cy - S * 0.5);
  pool(g, -0.5, -0.4, 1.6, LAMP, 0.12);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'color'; g.fillStyle = 'rgba(30,60,140,0.3)'; g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = '#b8bccc'; g.fillRect(0, 0, size, size);
  g.restore();
  g.setTransform(1, 0, 0, 1, 0, 0);
  const ang = role === 'marksman' ? -0.62 : -Math.PI / 4;
  paintTowerGround(role, g, cx, cy, S);
  const ox = role === 'marksman' ? -Math.cos(ang) * 0.27 * S : 0, oy = role === 'marksman' ? -Math.sin(ang) * 0.27 * S : 0;
  paintTower(role, g, cx + ox, cy + oy, S, { angle: ang, fire: role === 'storm', seed: 0.6 });
  const vg = g.createRadialGradient(cx, cy, size * 0.3, cx, cy, size * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,8,0.6)');
  g.fillStyle = vg; g.fillRect(0, 0, size, size);
  g.restore();
}

export function paintBossPortrait(g: G, size = 320) {
  const S = size * 0.34;
  g.save();
  g.setTransform(S, 0, 0, S, size / 2, size / 2);
  const ext = size / S / 2 + 0.1;
  plating(g, -ext, -ext, ext * 2, ext * 2, 600, 0.15);
  // a stretch of guideway
  g.fillStyle = '#8a94a8'; g.fillRect(-ext, -0.66, ext * 2, 1.32);
  g.fillStyle = '#060a12'; g.fillRect(-ext, -0.62, ext * 2, 1.24);
  for (const off of [-0.3, 0.3]) {
    g.fillStyle = '#3a4254'; g.fillRect(-ext, off - 0.04, ext * 2, 0.08);
    for (let x = -ext; x < ext; x += 0.14) { g.fillStyle = '#12161e'; g.fillRect(x, off - 0.032, 0.07, 0.064); }
  }
  for (const off of [-0.55, 0.55]) { g.fillStyle = 'rgba(240,246,255,0.8)'; g.fillRect(-ext, off - 0.005, ext * 2, 0.01); }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'color'; g.fillStyle = 'rgba(30,60,140,0.3)'; g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = '#b8bccc'; g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = 'source-over';
  g.setTransform(S, 0, 0, S, size / 2, size / 2);
  pool(g, -0.9, -0.9, 1.4, LAMP, 0.14);
  const es: Enemy[] = [];
  for (const [x, y, t] of [[-1.25, -0.3, 'mite'], [-1.38, 0.05, 'drone'], [-1.2, 0.33, 'mite']] as [number, number, EType][]) es.push({ t, x, y, hx: 1, hy: 0, hp: 1 });
  g.save(); g.globalCompositeOperation = 'lighter'; for (const e of es) enemyHalo(g, e); g.restore();
  for (const e of es) futureEnemyBody(g, e);
  g.setTransform(1, 0, 0, 1, 0, 0);
  paintBoss(g, size / 2 + S * 0.05, size / 2, S, 0, 0.64);
  const vg = g.createRadialGradient(size / 2, size / 2, size * 0.3, size / 2, size / 2, size * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,8,0.6)');
  g.fillStyle = vg; g.fillRect(0, 0, size, size);
  g.restore();
}
