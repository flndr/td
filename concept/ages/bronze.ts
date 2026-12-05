// Bronze Age concept art: board (Greenwood fields / Dunes desert), six tower forms and the War
// Elephant boss. Everything is drawn with plain 2D canvas in tile units (1 tile = S device px),
// using the base game's techniques: a pre-rendered textured ground with bevels, dark bodies with
// lit edges, role-colour glows, additive light pools and the warm ember swarm.
//
// Exports: paintBoard(canvas, { biome }), paintTower(g, role, x, y, S, opts), paintBoss(g, x, y, S, opts),
// plus portrait helpers used by bronze.html.
import { buildPath } from '../../src/path';
import { COLS, ROWS } from '../../src/config';
import type { Path } from '../../src/types';
import { rgba, mix, mulberry32, makeCanvas } from '../../src/sprites';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export type Biome = 'greenwood' | 'dunes';
export type Role = 'shooter' | 'bombard' | 'snare' | 'treasury' | 'marksman' | 'rally';
export const ROLES: Role[] = ['shooter', 'bombard', 'snare', 'treasury', 'marksman', 'rally'];
export const ROLE_COLOR: Record<Role, string> = {
  shooter: '#29E0FF', bombard: '#5B8CFF', snare: '#A8E6FF', treasury: '#FFD23F', marksman: '#3DFFC8', rally: '#E8F0FF',
};

// Standard concept layout (AGES.md). Plague (6,9) and Storm (2,10) are not unlocked: a second
// Ballista and a second Archer Tower stand there.
export const LAYOUT: [Role, number, number, number][] = [
  // role, col, row, facing (radians)
  ['shooter', 2, 3, -1.75], ['shooter', 6, 7, 1.2],
  ['bombard', 4, 3, 1.57], ['bombard', 3, 9, 0.2],
  ['snare', 6, 3, -1.4], ['snare', 5, 10, 1.6],
  ['treasury', 9, 7, 0],
  ['marksman', 3, 6, -0.62], ['rally', 5, 6, 0],
  ['marksman', 6, 9, -1.62], ['shooter', 2, 10, 1.3],
];

// ---------------------------------------------------------------- noise

function hash(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed), c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbm(x: number, y: number, seed: number, oct = 4): number {
  let s = 0, amp = 0.5, f = 1, tot = 0;
  for (let i = 0; i < oct; i++) { s += vnoise(x * f, y * f, seed + i * 17) * amp; tot += amp; amp *= 0.5; f *= 2.03; }
  return s / tot;
}

// ---------------------------------------------------------------- small helpers

function circle(g: G, x: number, y: number, r: number) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
function rrect(g: G, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function blob(g: G, x: number, y: number, r: number, seed: number, wob = 0.18, n = 20) {
  const rnd = mulberry32(seed);
  const ph = [rnd() * TAU, rnd() * TAU, rnd() * TAU];
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU;
    const k = 1 + wob * (0.5 * Math.sin(a * 2 + ph[0]) + 0.3 * Math.sin(a * 3 + ph[1]) + 0.2 * Math.sin(a * 5 + ph[2]));
    const px = x + Math.cos(a) * r * k, py = y + Math.sin(a) * r * k;
    if (i) g.lineTo(px, py); else g.moveTo(px, py);
  }
  g.closePath();
}
// Fills the current path's drop shadow (moon from the top-left, shadow to the bottom-right).
function shadowed(g: G, px: number, path: () => void, off = 0.05, blur = 0.07, a = 0.75) {
  g.save();
  g.shadowColor = `rgba(0,0,0,${a})`; g.shadowBlur = blur * px; g.shadowOffsetX = off * 0.7 * px; g.shadowOffsetY = off * px;
  path(); g.fillStyle = '#000'; g.fill();
  g.restore();
}
function glowLine(g: G, px: number, col: string, w: number, blur = 0.08, a = 1) {
  g.save();
  g.globalAlpha *= a;
  g.shadowColor = col; g.shadowBlur = blur * px;
  g.strokeStyle = col; g.lineWidth = w; g.stroke();
  g.shadowBlur = 0; g.lineWidth = w * 0.4; g.strokeStyle = mix(col, '#ffffff', 0.6); g.stroke();
  g.restore();
}
function glowFill(g: G, px: number, col: string, blur = 0.08) {
  g.save(); g.shadowColor = col; g.shadowBlur = blur * px; g.fillStyle = col; g.fill(); g.restore();
}
function radial(g: G, x: number, y: number, r: number, stops: [number, string][]) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}
function light(g: G, x: number, y: number, r: number, col: string, a: number) {
  g.save(); g.globalCompositeOperation = 'lighter';
  radial(g, x, y, r, [[0, rgba(col, 0.55 * a)], [0.25, rgba(col, 0.32 * a)], [0.55, rgba(col, 0.11 * a)], [1, rgba(col, 0)]]);
  g.restore();
}
function hot(g: G, x: number, y: number, r: number, col: string, a = 1) {
  g.save(); g.globalCompositeOperation = 'lighter';
  radial(g, x, y, r, [[0, `rgba(255,255,255,${a})`], [0.18, rgba(mix(col, '#ffffff', 0.5), 0.95 * a)], [0.42, rgba(col, 0.4 * a)], [1, rgba(col, 0)]]);
  g.restore();
}

// Materials (moonlit, desaturated; highlights are cool).
const WOOD = ['#5f5652', '#433b38', '#2a2422', '#161211'];
const RIM = 'rgba(190,210,255,0.32)';
const BRONZE = ['#d9c79a', '#9a7d4c', '#5a4424', '#261a0c'];

function woodFill(g: G, x0: number, y0: number, x1: number, y1: number, tone = 0) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  gr.addColorStop(0, mix(WOOD[0], '#000', -tone * 0.5 > 0 ? 0 : tone));
  gr.addColorStop(0.5, WOOD[1]);
  gr.addColorStop(1, WOOD[2]);
  return gr;
}
// Oriented timber beam from (x1,y1) to (x2,y2), width w; grain, lit top edge, dark lower edge.
function beam(g: G, px: number, x1: number, y1: number, x2: number, y2: number, w: number, o: { tone?: number; shadow?: boolean; seed?: number } = {}) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const a = Math.atan2(y2 - y1, x2 - x1);
  g.save();
  g.translate(x1, y1); g.rotate(a);
  if (o.shadow !== false) shadowed(g, px, () => rrect(g, 0, -w / 2, len, w, w * 0.25), 0.04, 0.05, 0.7);
  rrect(g, 0, -w / 2, len, w, w * 0.25);
  const t = o.tone ?? 0;
  const gr = g.createLinearGradient(0, -w / 2, 0, w / 2);
  gr.addColorStop(0, mix(WOOD[0], '#8a8fa8', 0.15 + t * 0.1)); gr.addColorStop(0.45, mix(WOOD[1], '#000', -t * 0.2 < 0 ? 0 : 0)); gr.addColorStop(1, WOOD[3]);
  g.fillStyle = gr; g.fill();
  g.save(); rrect(g, 0, -w / 2, len, w, w * 0.25); g.clip();
  const rnd = mulberry32(o.seed ?? Math.floor(len * 1000 + w * 77));
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = Math.min(0.008, w * 0.1);
  for (let k = 0; k < 3; k++) {
    const yy = -w / 2 + w * (0.2 + rnd() * 0.6);
    g.beginPath(); g.moveTo(0, yy);
    for (let s = 0.05; s <= len; s += 0.05) g.lineTo(s, yy + Math.sin(s * 20 + k * 3) * w * 0.05);
    g.stroke();
  }
  g.restore();
  g.lineWidth = Math.min(0.012, w * 0.16);
  g.strokeStyle = RIM;
  g.beginPath(); g.moveTo(w * 0.2, -w / 2 + g.lineWidth); g.lineTo(len - w * 0.2, -w / 2 + g.lineWidth); g.stroke();
  g.restore();
}
function logEnd(g: G, px: number, x: number, y: number, r: number) {
  shadowed(g, px, () => circle(g, x, y, r), 0.05, 0.06);
  const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
  gr.addColorStop(0, '#6c625b'); gr.addColorStop(0.7, '#3a322e'); gr.addColorStop(1, '#1a1513');
  circle(g, x, y, r); g.fillStyle = gr; g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = r * 0.12;
  circle(g, x, y, r * 0.55); g.stroke();
  g.strokeStyle = RIM; g.lineWidth = r * 0.14;
  g.beginPath(); g.arc(x, y, r * 0.88, Math.PI * 1.05, Math.PI * 1.7); g.stroke();
}
function bronzeDot(g: G, x: number, y: number, r: number) {
  const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.35, 0, x, y, r);
  gr.addColorStop(0, BRONZE[0]); gr.addColorStop(0.45, BRONZE[1]); gr.addColorStop(1, BRONZE[3]);
  circle(g, x, y, r); g.fillStyle = gr; g.fill();
}
function bronzeStroke(g: G, w: number) {
  g.lineWidth = w; g.strokeStyle = BRONZE[2]; g.stroke();
  g.lineWidth = w * 0.45; g.strokeStyle = BRONZE[1]; g.stroke();
}
function rope(g: G, w: number, col = '#7a6a52') {
  g.lineWidth = w; g.strokeStyle = '#1e1810'; g.stroke();
  g.lineWidth = w * 0.7; g.strokeStyle = col; g.stroke();
  g.save(); g.setLineDash([w * 0.5, w * 0.6]); g.lineWidth = w * 0.7; g.strokeStyle = 'rgba(0,0,0,0.45)'; g.stroke(); g.restore();
}
// Faint role ring on the ground plus a dark contact shadow.
function roleRing(g: G, px: number, col: string) {
  radial(g, 0, 0, 0.55, [[0, 'rgba(0,0,0,0.35)'], [0.7, 'rgba(0,0,0,0.18)'], [1, 'rgba(0,0,0,0)']]);
  g.save(); g.globalCompositeOperation = 'lighter';
  radial(g, 0, 0, 0.52, [[0.6, rgba(col, 0)], [0.88, rgba(col, 0.13)], [1, rgba(col, 0)]]);
  g.restore();
  circle(g, 0, 0, 0.47);
  g.save(); g.setLineDash([0.07, 0.04]); glowLine(g, px, col, 0.016, 0.07, 0.55); g.restore();
}
// A role-coloured cloth pennant streaming along +x from (x, y).
function pennant(g: G, px: number, x: number, y: number, ang: number, len: number, col: string) {
  g.save(); g.translate(x, y); g.rotate(ang);
  g.beginPath();
  g.moveTo(0, -len * 0.18);
  g.quadraticCurveTo(len * 0.5, -len * 0.28, len, -len * 0.02);
  g.lineTo(len * 0.78, len * 0.02);
  g.quadraticCurveTo(len * 0.45, len * 0.12, 0, len * 0.18);
  g.closePath();
  const gr = g.createLinearGradient(0, -len * 0.2, 0, len * 0.2);
  gr.addColorStop(0, mix(col, '#ffffff', 0.25)); gr.addColorStop(1, mix(col, '#000', 0.45));
  g.save(); g.shadowColor = col; g.shadowBlur = 0.1 * px; g.fillStyle = gr; g.fill(); g.restore();
  g.strokeStyle = rgba(mix(col, '#fff', 0.6), 0.8); g.lineWidth = 0.008; g.stroke();
  g.restore();
}
function amphora(g: G, px: number, x: number, y: number, r: number, lying = -1) {
  g.save(); g.translate(x, y);
  if (lying >= 0) {
    g.rotate(lying);
    shadowed(g, px, () => { g.beginPath(); g.ellipse(0, 0, r * 1.7, r, 0, 0, TAU); }, 0.04, 0.05);
    const gr = g.createLinearGradient(0, -r, 0, r);
    gr.addColorStop(0, '#8a6a5e'); gr.addColorStop(0.5, '#5a4038'); gr.addColorStop(1, '#2a1c18');
    g.beginPath(); g.ellipse(0, 0, r * 1.7, r, 0, 0, TAU); g.fillStyle = gr; g.fill();
    g.beginPath(); g.ellipse(r * 1.75, 0, r * 0.35, r * 0.4, 0, 0, TAU); g.fillStyle = '#3a2824'; g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = r * 0.1;
    g.beginPath(); g.moveTo(-r * 0.5, -r * 0.9); g.lineTo(-r * 0.5, r * 0.9); g.stroke();
  } else {
    shadowed(g, px, () => circle(g, 0, 0, r), 0.04, 0.05);
    const gr = g.createRadialGradient(-r * 0.35, -r * 0.4, 0, 0, 0, r);
    gr.addColorStop(0, '#93766a'); gr.addColorStop(0.5, '#5a4038'); gr.addColorStop(1, '#22160f');
    circle(g, 0, 0, r); g.fillStyle = gr; g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = r * 0.08; circle(g, 0, 0, r * 0.68); g.stroke();
    // handles
    for (const s of [-1, 1]) { circle(g, s * r * 0.55, -r * 0.15, r * 0.14); g.fillStyle = '#3a2824'; g.fill(); }
    circle(g, 0, 0, r * 0.36); g.fillStyle = '#4a3530'; g.fill();
    circle(g, 0, 0, r * 0.24); g.fillStyle = '#0b0706'; g.fill();
  }
  g.restore();
}

// ---------------------------------------------------------------- towers

export interface TowerOpts { angle?: number; ring?: boolean; pool?: boolean; flare?: number }

// Draws one tower centred at tile (x, y). g must have an identity transform (or any base transform
// in device pixels); S is device px per tile.
export function paintTower(g: G, role: Role, x: number, y: number, S: number, o: TowerOpts = {}) {
  const col = ROLE_COLOR[role];
  g.save();
  g.translate(x * S, y * S); g.scale(S, S);
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (o.pool !== false) light(g, 0, 0, 1.2, col, 0.62 + (o.flare ?? 0));
  if (o.ring !== false) roleRing(g, S, col);
  const a = o.angle ?? 0;
  switch (role) {
    case 'shooter': archerTower(g, S, col, a); break;
    case 'bombard': catapult(g, S, col, a); break;
    case 'snare': netThrower(g, S, col, a); break;
    case 'treasury': tradingPost(g, S, col); break;
    case 'marksman': ballista(g, S, col, a); break;
    case 'rally': warDrums(g, S, col); break;
  }
  g.restore();
}

function archerTower(g: G, px: number, col: string, ang: number) {
  const s = 0.35;
  // platform deck: planks
  shadowed(g, px, () => rrect(g, -s, -s, s * 2, s * 2, 0.03), 0.08, 0.1, 0.85);
  g.save(); rrect(g, -s, -s, s * 2, s * 2, 0.03); g.clip();
  const n = 6, ph = (s * 2) / n;
  for (let i = 0; i < n; i++) {
    const yy = -s + i * ph;
    const gr = g.createLinearGradient(0, yy, 0, yy + ph);
    const t = (i * 37 % 5) / 5;
    gr.addColorStop(0, mix('#57504c', '#2c2624', t * 0.4)); gr.addColorStop(1, mix('#2d2725', '#141110', t * 0.3));
    g.fillStyle = gr; g.fillRect(-s, yy, s * 2, ph);
    g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(-s, yy + ph - 0.008, s * 2, 0.008);
    g.fillStyle = 'rgba(190,210,255,0.12)'; g.fillRect(-s, yy, s * 2, 0.006);
    // pegs
    g.fillStyle = 'rgba(0,0,0,0.5)';
    circle(g, -s + 0.1, yy + ph / 2, 0.008); g.fill(); circle(g, s - 0.1, yy + ph / 2, 0.008); g.fill();
  }
  g.restore();
  // railing frame (four beams) with cyan cloth hangings
  const r = s - 0.02;
  beam(g, px, -r, -r, r, -r, 0.055, { shadow: false, seed: 1 });
  beam(g, px, -r, r, r, r, 0.055, { shadow: false, seed: 2 });
  beam(g, px, -r, -r, -r, r, 0.055, { shadow: false, seed: 3 });
  beam(g, px, r, -r, r, r, 0.055, { shadow: false, seed: 4 });
  // cyan cloth draped over the rail at the middle of each side
  for (let i = 0; i < 4; i++) {
    g.save(); g.rotate((i * TAU) / 4);
    g.beginPath(); g.moveTo(-0.1, r - 0.03); g.lineTo(0.1, r - 0.03); g.lineTo(0.08, r + 0.07); g.lineTo(0, r + 0.05); g.lineTo(-0.08, r + 0.07); g.closePath();
    const gr = g.createLinearGradient(0, r - 0.03, 0, r + 0.07);
    gr.addColorStop(0, mix(col, '#ffffff', 0.2)); gr.addColorStop(1, mix(col, '#001018', 0.5));
    g.save(); g.shadowColor = col; g.shadowBlur = 0.08 * px; g.fillStyle = gr; g.fill(); g.restore();
    g.restore();
  }
  // corner posts (log ends) with bronze caps
  for (const [cx, cy] of [[-s, -s], [s, -s], [s, s], [-s, s]]) { logEnd(g, px, cx, cy, 0.075); bronzeDot(g, cx, cy, 0.03); }
  // quiver in a corner
  g.save(); g.translate(-0.2, 0.19); g.rotate(-0.6);
  shadowed(g, px, () => rrect(g, -0.04, -0.09, 0.08, 0.18, 0.035), 0.03, 0.04);
  rrect(g, -0.04, -0.09, 0.08, 0.18, 0.035); g.fillStyle = '#3a2a22'; g.fill();
  g.strokeStyle = BRONZE[2]; g.lineWidth = 0.012; g.stroke();
  for (let k = 0; k < 4; k++) { circle(g, -0.018 + (k % 2) * 0.036, -0.06 + Math.floor(k / 2) * 0.035, 0.016); glowFill(g, px, col, 0.05); }
  g.restore();
  // archer, facing ang
  g.save(); g.rotate(ang); g.scale(1.3, 1.3);
  shadowed(g, px, () => { g.beginPath(); g.ellipse(-0.02, 0, 0.09, 0.13, 0, 0, TAU); }, 0.05, 0.06);
  // cloak / shoulders
  g.beginPath(); g.ellipse(-0.02, 0, 0.09, 0.13, 0, 0, TAU);
  let gr = g.createLinearGradient(-0.1, -0.13, 0.1, 0.13);
  gr.addColorStop(0, '#4a4f66'); gr.addColorStop(1, '#14161f');
  g.fillStyle = gr; g.fill();
  g.strokeStyle = rgba(col, 0.6); g.lineWidth = 0.01; g.stroke();
  // arms to bow
  g.beginPath(); g.moveTo(0.0, -0.08); g.lineTo(0.17, -0.02); g.moveTo(0.0, 0.08); g.lineTo(0.06, 0.02);
  g.strokeStyle = '#2a2a36'; g.lineWidth = 0.035; g.stroke();
  // bow: recurve arc
  g.beginPath(); g.arc(0.06, 0, 0.17, -1.0, 1.0);
  g.strokeStyle = '#120e0c'; g.lineWidth = 0.034; g.stroke();
  g.strokeStyle = '#6b5a48'; g.lineWidth = 0.016; g.stroke();
  const tx = 0.06 + Math.cos(1.0) * 0.17, ty = Math.sin(1.0) * 0.17;
  // drawn string (cyan glint)
  g.beginPath(); g.moveTo(tx, -ty); g.lineTo(0.03, 0); g.lineTo(tx, ty);
  g.strokeStyle = 'rgba(200,215,230,0.6)'; g.lineWidth = 0.005; g.stroke();
  // nocked arrow
  g.beginPath(); g.moveTo(0.02, 0); g.lineTo(0.3, 0);
  g.strokeStyle = '#2a221c'; g.lineWidth = 0.014; g.stroke();
  g.beginPath(); g.moveTo(0.34, 0); g.lineTo(0.29, -0.022); g.lineTo(0.29, 0.022); g.closePath(); g.fillStyle = BRONZE[0]; g.fill();
  g.beginPath(); g.moveTo(0.02, 0); g.lineTo(0.06, 0); g.lineWidth = 0.03; g.strokeStyle = col; g.stroke();
  // head (leather cap)
  circle(g, -0.01, 0, 0.055);
  gr = g.createRadialGradient(-0.03, -0.02, 0, -0.01, 0, 0.055);
  gr.addColorStop(0, '#7a6656'); gr.addColorStop(1, '#2a1f19');
  g.fillStyle = gr; g.fill();
  g.restore();
}

function catapult(g: G, px: number, col: string, ang: number) {
  g.save(); g.rotate(ang);
  // wheels (seen edge-on from above: dark rounded blocks at the sides)
  for (const wx of [-0.27, 0.22]) for (const sy of [-1, 1]) {
    shadowed(g, px, () => rrect(g, wx - 0.08, sy * 0.3 - 0.035, 0.16, 0.07, 0.03), 0.04, 0.05);
    rrect(g, wx - 0.08, sy * 0.3 - 0.035, 0.16, 0.07, 0.03);
    const gr = g.createLinearGradient(wx - 0.08, 0, wx + 0.08, 0);
    gr.addColorStop(0, '#4a403b'); gr.addColorStop(0.5, '#241e1b'); gr.addColorStop(1, '#0e0b0a');
    g.fillStyle = gr; g.fill();
    g.strokeStyle = BRONZE[2]; g.lineWidth = 0.012; g.stroke();
    bronzeDot(g, wx, sy * 0.3, 0.022);
  }
  // frame: two side rails and cross beams
  beam(g, px, -0.42, -0.22, 0.4, -0.22, 0.075, { seed: 11 });
  beam(g, px, -0.42, 0.22, 0.4, 0.22, 0.075, { seed: 12 });
  for (const bx of [-0.36, 0.32]) beam(g, px, bx, -0.25, bx, 0.25, 0.065, { seed: 13 + bx });
  // bronze corner plates
  for (const bx of [-0.36, 0.32]) for (const sy of [-1, 1]) bronzeDot(g, bx, sy * 0.22, 0.026);
  // stop beam (with blue padding) across the front uprights
  beam(g, px, 0.14, -0.3, 0.14, 0.3, 0.07, { seed: 17 });
  rrect(g, 0.105, -0.12, 0.07, 0.24, 0.02);
  const pg = g.createLinearGradient(0.1, 0, 0.18, 0);
  pg.addColorStop(0, mix(col, '#fff', 0.2)); pg.addColorStop(1, mix(col, '#000', 0.5));
  g.save(); g.shadowColor = col; g.shadowBlur = 0.1 * px; g.fillStyle = pg; g.fill(); g.restore();
  // torsion skein: thick rope bundle across the frame, dyed blue
  for (let i = -6; i <= 6; i++) {
    g.beginPath(); g.moveTo(-0.08 + i * 0.004, -0.2); g.lineTo(-0.08 - i * 0.004, 0.2);
  }
  rrect(g, -0.13, -0.21, 0.1, 0.42, 0.04);
  const sg = g.createLinearGradient(-0.13, 0, -0.03, 0);
  sg.addColorStop(0, mix(col, '#ffffff', 0.35)); sg.addColorStop(0.5, col); sg.addColorStop(1, mix(col, '#000', 0.6));
  g.save(); g.shadowColor = col; g.shadowBlur = 0.1 * px; g.fillStyle = sg; g.fill(); g.restore();
  g.save(); rrect(g, -0.13, -0.21, 0.1, 0.42, 0.04); g.clip();
  g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 0.01;
  for (let yy = -0.24; yy < 0.24; yy += 0.03) { g.beginPath(); g.moveTo(-0.14, yy); g.lineTo(-0.02, yy + 0.04); g.stroke(); }
  g.restore();
  // throwing arm, cocked back, with bucket + boulder at the rear
  beam(g, px, -0.06, 0, -0.5, 0, 0.07, { seed: 19 });
  for (const bx of [-0.2, -0.36]) { g.beginPath(); g.moveTo(bx, -0.04); g.lineTo(bx, 0.04); bronzeStroke(g, 0.02); }
  // bucket
  shadowed(g, px, () => circle(g, -0.53, 0, 0.13), 0.06, 0.08, 0.8);
  circle(g, -0.53, 0, 0.13);
  let gr = g.createRadialGradient(-0.56, -0.04, 0, -0.53, 0, 0.13);
  gr.addColorStop(0, '#4a403a'); gr.addColorStop(1, '#141010');
  g.fillStyle = gr; g.fill();
  circle(g, -0.53, 0, 0.13); bronzeStroke(g, 0.025);
  circle(g, -0.53, 0, 0.13); g.save(); g.globalAlpha = 0.7; glowLine(g, px, col, 0.01, 0.08); g.restore();
  // boulder
  blob(g, -0.53, 0, 0.085, 5, 0.22);
  gr = g.createRadialGradient(-0.57, -0.04, 0, -0.53, 0, 0.1);
  gr.addColorStop(0, '#a6a8b8'); gr.addColorStop(0.5, '#5c5e6e'); gr.addColorStop(1, '#202230');
  g.fillStyle = gr; g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 0.008;
  g.beginPath(); g.moveTo(-0.56, -0.02); g.lineTo(-0.52, 0.01); g.lineTo(-0.5, 0.05); g.stroke();
  g.restore();
}

function netThrower(g: G, px: number, col: string, ang: number) {
  // round mud-brick base
  shadowed(g, px, () => circle(g, 0, 0, 0.27), 0.07, 0.09, 0.85);
  circle(g, 0, 0, 0.27);
  let gr = g.createLinearGradient(-0.27, -0.27, 0.27, 0.27);
  gr.addColorStop(0, '#5e5150'); gr.addColorStop(0.5, '#3a3030'); gr.addColorStop(1, '#1a1515');
  g.fillStyle = gr; g.fill();
  g.save(); circle(g, 0, 0, 0.27); g.clip();
  g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 0.008;
  for (const rr of [0.12, 0.2]) { circle(g, 0, 0, rr); g.stroke(); }
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + (i % 2) * 0.2;
    g.beginPath(); g.moveTo(Math.cos(a) * 0.2, Math.sin(a) * 0.2); g.lineTo(Math.cos(a) * 0.27, Math.sin(a) * 0.27); g.stroke();
    const b = a + 0.22;
    g.beginPath(); g.moveTo(Math.cos(b) * 0.12, Math.sin(b) * 0.12); g.lineTo(Math.cos(b) * 0.2, Math.sin(b) * 0.2); g.stroke();
  }
  g.restore();
  g.strokeStyle = RIM; g.lineWidth = 0.012; g.beginPath(); g.arc(0, 0, 0.265, Math.PI * 1.0, Math.PI * 1.65); g.stroke();
  // four arms with weighted nets
  g.save(); g.rotate(ang + Math.PI / 4);
  for (let i = 0; i < 4; i++) {
    g.save(); g.rotate((i * TAU) / 4);
    beam(g, px, 0, 0, 0.36, 0, 0.055, { seed: 30 + i });
    // rope from arm tip
    g.beginPath(); g.moveTo(0.34, 0); g.lineTo(0.36, 0.02);
    rope(g, 0.012);
    // net bundle: mesh disc with stone weights
    const nx = 0.36, ny = 0.0, nr = 0.11;
    g.save();
    circle(g, nx, ny, nr);
    gr = g.createRadialGradient(nx, ny, 0, nx, ny, nr);
    gr.addColorStop(0, rgba(col, 0.25)); gr.addColorStop(1, rgba(col, 0.06));
    g.fillStyle = gr; g.fill();
    g.clip();
    g.beginPath();
    for (let k = -4; k <= 4; k++) {
      g.moveTo(nx + k * 0.03 - nr, ny - nr); g.lineTo(nx + k * 0.03 + nr, ny + nr);
      g.moveTo(nx + k * 0.03 + nr, ny - nr); g.lineTo(nx + k * 0.03 - nr, ny + nr);
    }
    glowLine(g, px, col, 0.007, 0.05, 0.85);
    g.restore();
    circle(g, nx, ny, nr); glowLine(g, px, col, 0.012, 0.08);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + 0.3;
      const wx = nx + Math.cos(a) * nr, wy = ny + Math.sin(a) * nr;
      circle(g, wx, wy, 0.02);
      const wg = g.createRadialGradient(wx - 0.006, wy - 0.006, 0, wx, wy, 0.02);
      wg.addColorStop(0, '#b0b4c4'); wg.addColorStop(1, '#2a2c36');
      g.fillStyle = wg; g.fill();
    }
    g.restore();
  }
  g.restore();
  // central post with bronze crown
  logEnd(g, px, 0, 0, 0.1);
  circle(g, 0, 0, 0.1); bronzeStroke(g, 0.022);
  circle(g, 0, 0, 0.035); glowFill(g, px, col, 0.1);
}

function tradingPost(g: G, px: number, col: string) {
  // amphorae around the stall
  amphora(g, px, -0.33, 0.26, 0.075);
  amphora(g, px, -0.2, 0.34, 0.06);
  amphora(g, px, 0.36, 0.3, 0.065);
  amphora(g, px, 0.27, 0.38, 0.045, 0.3);
  // counter (timber) at the front
  beam(g, px, -0.3, 0.17, 0.3, 0.17, 0.09, { seed: 41 });
  // striped awning, seen from above: ridge down the middle, scalloped front edge
  const x0 = -0.38, x1 = 0.38, y0 = -0.36, y1 = 0.11;
  const awn = () => {
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y0); g.lineTo(x1, y1);
    const nS = 6;
    for (let i = nS; i > 0; i--) {
      const xa = x0 + ((i) / nS) * (x1 - x0), xb = x0 + ((i - 1) / nS) * (x1 - x0);
      g.quadraticCurveTo((xa + xb) / 2, y1 + 0.07, xb, y1);
    }
    g.closePath();
  };
  shadowed(g, px, awn, 0.09, 0.1, 0.85);
  g.save(); awn(); g.clip();
  const nst = 6, sw = (x1 - x0) / nst;
  for (let i = 0; i < nst; i++) {
    const gold = i % 2 === 0;
    const xa = x0 + i * sw;
    const gr = g.createLinearGradient(0, y0, 0, y1 + 0.07);
    if (gold) { gr.addColorStop(0, mix(col, '#ffffff', 0.15)); gr.addColorStop(0.45, mix(col, '#5a3a00', 0.35)); gr.addColorStop(1, mix(col, '#1a0d00', 0.7)); }
    else { gr.addColorStop(0, '#3b3330'); gr.addColorStop(0.45, '#221c1a'); gr.addColorStop(1, '#0d0a09'); }
    g.fillStyle = gr; g.fillRect(xa, y0, sw + 0.002, y1 - y0 + 0.08);
  }
  // ridge: the roof falls away from a ridge at y ~ -0.12 (light above, darker below)
  const rg = g.createLinearGradient(0, y0, 0, y1 + 0.07);
  rg.addColorStop(0, 'rgba(200,215,255,0.16)'); rg.addColorStop(0.5, 'rgba(0,0,0,0)'); rg.addColorStop(0.52, 'rgba(0,0,0,0.25)'); rg.addColorStop(1, 'rgba(0,0,0,0.4)');
  g.fillStyle = rg; g.fillRect(x0, y0, x1 - x0, y1 - y0 + 0.08);
  g.restore();
  awn(); g.save(); g.shadowColor = col; g.shadowBlur = 0.08 * px; g.strokeStyle = rgba(col, 0.7); g.lineWidth = 0.012; g.stroke(); g.restore();
  g.beginPath(); g.moveTo(x0 + 0.01, -0.125); g.lineTo(x1 - 0.01, -0.125);
  g.strokeStyle = '#120d0a'; g.lineWidth = 0.022; g.stroke();
  // poles at the corners
  for (const [cx, cy] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) { logEnd(g, px, cx, cy, 0.04); }
  // balance scale on the counter: bronze beam + two pans, gold glints
  g.beginPath(); g.moveTo(-0.15, 0.17); g.lineTo(0.15, 0.17); bronzeStroke(g, 0.02);
  bronzeDot(g, 0, 0.17, 0.026);
  for (const sx of [-0.15, 0.15]) {
    circle(g, sx, 0.17, 0.055);
    const gr = g.createRadialGradient(sx - 0.02, 0.15, 0, sx, 0.17, 0.055);
    gr.addColorStop(0, BRONZE[0]); gr.addColorStop(0.6, BRONZE[2]); gr.addColorStop(1, BRONZE[3]);
    g.fillStyle = gr; g.fill();
  }
  // coins piled on one pan + a few on the counter
  for (const [cx, cy] of [[0.14, 0.16], [0.165, 0.18], [0.13, 0.185], [-0.27, 0.17], [-0.25, 0.155]]) {
    circle(g, cx, cy, 0.018); glowFill(g, px, col, 0.07);
    circle(g, cx - 0.004, cy - 0.004, 0.007); g.fillStyle = '#fff6d0'; g.fill();
  }
}

function ballista(g: G, px: number, col: string, ang: number) {
  // timber turntable
  shadowed(g, px, () => circle(g, 0, 0, 0.3), 0.07, 0.09, 0.85);
  circle(g, 0, 0, 0.3);
  let gr = g.createLinearGradient(-0.3, -0.3, 0.3, 0.3);
  gr.addColorStop(0, '#554c48'); gr.addColorStop(0.5, '#332c29'); gr.addColorStop(1, '#151110');
  g.fillStyle = gr; g.fill();
  g.save(); circle(g, 0, 0, 0.3); g.clip();
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.008;
  for (let k = -5; k <= 5; k++) { g.beginPath(); g.moveTo(k * 0.06, -0.3); g.lineTo(k * 0.06, 0.3); g.stroke(); }
  g.restore();
  circle(g, 0, 0, 0.3); bronzeStroke(g, 0.024);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; bronzeDot(g, Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.018); }
  g.save(); g.rotate(ang);
  // stock
  beam(g, px, -0.42, 0, 0.36, 0, 0.1, { seed: 51 });
  // torsion frames at the bow roots
  for (const sy of [-1, 1]) {
    const fx = 0.14, fy = sy * 0.09;
    shadowed(g, px, () => rrect(g, fx - 0.06, fy - 0.05, 0.12, 0.1, 0.02), 0.04, 0.05);
    rrect(g, fx - 0.06, fy - 0.05, 0.12, 0.1, 0.02);
    g.fillStyle = '#2a2320'; g.fill(); bronzeStroke(g, 0.014);
    circle(g, fx, fy, 0.032);
    gr = g.createRadialGradient(fx - 0.01, fy - 0.01, 0, fx, fy, 0.032);
    gr.addColorStop(0, '#9a8a6a'); gr.addColorStop(1, '#2a2218');
    g.fillStyle = gr; g.fill();
  }
  // bow arms sweeping back, bronze-tipped
  for (const sy of [-1, 1]) {
    g.beginPath(); g.moveTo(0.14, sy * 0.1); g.quadraticCurveTo(0.12, sy * 0.36, -0.06, sy * 0.47);
    g.strokeStyle = '#0e0b0a'; g.lineWidth = 0.06; g.stroke();
    g.strokeStyle = '#5a4c42'; g.lineWidth = 0.034; g.stroke();
    g.strokeStyle = RIM; g.lineWidth = 0.01; g.stroke();
    bronzeDot(g, -0.06, sy * 0.47, 0.03);
  }
  // drawn bowstring to the slider (mint glint)
  g.beginPath(); g.moveTo(-0.06, -0.47); g.lineTo(-0.3, 0); g.lineTo(-0.06, 0.47);
  glowLine(g, px, col, 0.012, 0.08);
  // winch at the rear
  beam(g, px, -0.42, -0.12, -0.42, 0.12, 0.05, { seed: 52 });
  for (const sy of [-1, 1]) { circle(g, -0.42, sy * 0.13, 0.04); g.fillStyle = '#1a1412'; g.fill(); bronzeStroke(g, 0.012); }
  // the long bolt with a glowing mint head
  g.beginPath(); g.moveTo(-0.3, 0); g.lineTo(0.5, 0);
  g.strokeStyle = '#120d0b'; g.lineWidth = 0.032; g.stroke();
  g.strokeStyle = '#7a6a58'; g.lineWidth = 0.016; g.stroke();
  for (const sy of [-1, 1]) { g.beginPath(); g.moveTo(-0.28, 0); g.lineTo(-0.2, sy * 0.035); g.lineTo(-0.16, 0); g.closePath(); g.fillStyle = mix(col, '#103028', 0.3); g.fill(); }
  g.beginPath(); g.moveTo(0.62, 0); g.lineTo(0.49, -0.045); g.lineTo(0.51, 0); g.lineTo(0.49, 0.045); g.closePath();
  glowFill(g, px, col, 0.14);
  g.beginPath(); g.moveTo(0.6, 0); g.lineTo(0.51, -0.02); g.lineTo(0.51, 0.02); g.closePath(); g.fillStyle = '#e8fff8'; g.fill();
  g.restore();
}

function warDrums(g: G, px: number, col: string) {
  // timber dais (octagon)
  const oct = () => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + TAU / 16; const x = Math.cos(a) * 0.4, y = Math.sin(a) * 0.4; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath(); };
  shadowed(g, px, oct, 0.07, 0.09, 0.8);
  oct();
  let gr = g.createLinearGradient(-0.4, -0.4, 0.4, 0.4);
  gr.addColorStop(0, '#4c4442'); gr.addColorStop(0.5, '#2c2624'); gr.addColorStop(1, '#121010');
  g.fillStyle = gr; g.fill();
  g.save(); oct(); g.clip();
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.008;
  for (let k = -6; k <= 6; k++) { g.beginPath(); g.moveTo(-0.5, k * 0.07); g.lineTo(0.5, k * 0.07); g.stroke(); }
  g.restore();
  oct(); g.strokeStyle = RIM; g.lineWidth = 0.01; g.stroke();
  // three big drums
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU - Math.PI / 2 + 0.2;
    const dx = Math.cos(a) * 0.22, dy = Math.sin(a) * 0.22, R = 0.155;
    shadowed(g, px, () => circle(g, dx, dy, R + 0.02), 0.06, 0.08, 0.85);
    // body ring (wooden shell) with rope lacing
    circle(g, dx, dy, R + 0.02); g.fillStyle = '#2a201b'; g.fill();
    g.save();
    for (let k = 0; k < 16; k++) {
      const b = (k / 16) * TAU, b2 = b + TAU / 32;
      g.beginPath(); g.moveTo(dx + Math.cos(b) * (R + 0.018), dy + Math.sin(b) * (R + 0.018)); g.lineTo(dx + Math.cos(b2) * (R - 0.012), dy + Math.sin(b2) * (R - 0.012));
      g.strokeStyle = '#8a7a5e'; g.lineWidth = 0.007; g.stroke();
    }
    g.restore();
    // hide head: pale, cool-white, glowing faintly in rally white
    circle(g, dx, dy, R - 0.012);
    gr = g.createRadialGradient(dx - R * 0.35, dy - R * 0.35, 0, dx, dy, R);
    gr.addColorStop(0, '#f2f4ff'); gr.addColorStop(0.55, '#b8bccc'); gr.addColorStop(1, '#5a5c6a');
    g.save(); g.shadowColor = col; g.shadowBlur = 0.12 * px; g.fillStyle = gr; g.fill(); g.restore();
    // worn beater spot + painted ring
    circle(g, dx + 0.01, dy + 0.01, R * 0.32); g.fillStyle = 'rgba(70,72,90,0.35)'; g.fill();
    circle(g, dx, dy, R * 0.66); g.strokeStyle = 'rgba(40,44,70,0.45)'; g.lineWidth = 0.008; g.stroke();
    // bronze rim
    circle(g, dx, dy, R - 0.006); bronzeStroke(g, 0.018);
  }
  // crossed drumsticks
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-0.08, 0.32 + s * 0.02); g.lineTo(0.1, 0.27 - s * 0.05); g.strokeStyle = '#1a1412'; g.lineWidth = 0.022; g.stroke(); g.strokeStyle = '#7a6a58'; g.lineWidth = 0.01; g.stroke(); }
  // central standard: pole, white ribbons, bronze sun disc
  for (let k = 0; k < 3; k++) pennant(g, px, 0, 0, -0.5 + k * 0.85, 0.3, col);
  logEnd(g, px, 0, 0, 0.05);
  circle(g, 0, 0, 0.075);
  gr = g.createRadialGradient(-0.02, -0.02, 0, 0, 0, 0.075);
  gr.addColorStop(0, '#fff8e0'); gr.addColorStop(0.4, BRONZE[0]); gr.addColorStop(1, BRONZE[2]);
  g.fillStyle = gr; g.fill();
  circle(g, 0, 0, 0.075); glowLine(g, px, col, 0.012, 0.1);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.beginPath(); g.moveTo(Math.cos(a) * 0.085, Math.sin(a) * 0.085); g.lineTo(Math.cos(a) * 0.115, Math.sin(a) * 0.115); g.strokeStyle = BRONZE[1]; g.lineWidth = 0.014; g.stroke(); }
}

// ---------------------------------------------------------------- swarm

const EMBER = {
  mite: '#FF9022', swarm: '#FFAA45', runner: '#FFC845', shield: '#FF8838', brute: '#FF5A36',
};
function emberHalo(g: G, x: number, y: number, r: number, col: string, a: number) {
  const hc = mix(col, '#c0302a', 0.38);
  const HR = r * 3;
  radial(g, x, y, HR, [[0, rgba(hc, 0.9 * a)], [0.3, rgba(hc, 0.45 * a)], [0.65, rgba(hc, 0.12 * a)], [1, rgba(hc, 0)]]);
}
function emberBody(g: G, px: number, x: number, y: number, r: number, col: string, kind: 'mite' | 'swarm' | 'runner' | 'brute', hx = 1, hy = 0) {
  const hotc = mix(col, '#ffffff', 0.55);
  g.save(); g.translate(x, y); g.rotate(Math.atan2(hy, hx));
  const shape = () => {
    if (kind === 'mite') circle(g, 0, 0, r);
    else if (kind === 'swarm') { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8; const rr = i % 2 ? r * 0.55 : r * 1.15; if (i) g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else g.moveTo(rr, 0); } g.closePath(); }
    else if (kind === 'runner') { g.beginPath(); g.moveTo(r * 1.5, 0); g.lineTo(-r * 0.9, r * 0.85); g.lineTo(-r * 0.4, 0); g.lineTo(-r * 0.9, -r * 0.85); g.closePath(); }
    else { g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6 + Math.PI / 6; if (i) g.lineTo(Math.cos(a) * r, Math.sin(a) * r); else g.moveTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); }
  };
  g.save(); g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 0.04 * px; g.shadowOffsetY = 0.03 * px; shape(); g.fillStyle = '#000'; g.fill(); g.restore();
  const gr = g.createRadialGradient(-r * 0.25, -r * 0.3, 0, 0, 0, r * 1.1);
  if (kind === 'brute') { gr.addColorStop(0, mix(col, '#000', 0.2)); gr.addColorStop(0.7, mix(col, '#1a0508', 0.7)); gr.addColorStop(1, '#14060a'); }
  else { gr.addColorStop(0, '#fff6e8'); gr.addColorStop(0.35, hotc); gr.addColorStop(0.8, col); gr.addColorStop(1, mix(col, '#000', 0.3)); }
  shape(); g.fillStyle = gr; g.fill();
  if (kind === 'brute') {
    shape(); g.save(); g.shadowColor = col; g.shadowBlur = 0.06 * px; g.strokeStyle = col; g.lineWidth = r * 0.3; g.stroke(); g.restore();
    shape(); g.strokeStyle = hotc; g.lineWidth = r * 0.06; g.stroke();
    circle(g, 0, 0, r * 0.32); g.fillStyle = hotc; g.fill();
  } else if (kind === 'runner') { shape(); g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = r * 0.08; g.stroke(); }
  g.restore();
}
// Small round bronze shield carried on the ember's flank.
function emberShield(g: G, px: number, x: number, y: number, r: number, hx: number, hy: number) {
  const sx = x - hy * r * 0.95, sy = y + hx * r * 0.95, R = r * 0.85;
  circle(g, sx, sy, R);
  const gr = g.createRadialGradient(sx - R * 0.3, sy - R * 0.3, 0, sx, sy, R);
  gr.addColorStop(0, '#5a2a14'); gr.addColorStop(1, '#1a0806');
  g.fillStyle = gr; g.fill();
  circle(g, sx, sy, R); g.save(); g.shadowColor = '#FFB060'; g.shadowBlur = 0.05 * px; g.strokeStyle = '#FFC070'; g.lineWidth = R * 0.25; g.stroke(); g.restore();
  circle(g, sx, sy, R * 0.28); g.fillStyle = '#FFD090'; g.fill();
}

// ---------------------------------------------------------------- boss

export interface BossOpts { angle?: number; hp?: number; arc?: boolean }

// War Elephant, heading along `angle`, centred at tile (x, y). Ember style: dark body, glowing
// warm outline, hot eyes; howdah with two ember riders; health arc around it.
export function paintBoss(g: G, x: number, y: number, S: number, o: BossOpts = {}) {
  const ang = o.angle ?? 0;
  const col = '#FF5A30', hotc = '#FFB070';
  g.save();
  g.translate(x * S, y * S); g.scale(S, S);
  g.lineCap = 'round'; g.lineJoin = 'round';
  // warm light it throws on the road
  g.save(); g.globalCompositeOperation = 'lighter';
  radial(g, 0, 0, 1.5, [[0, 'rgba(255,70,40,0.35)'], [0.4, 'rgba(255,60,40,0.14)'], [1, 'rgba(255,40,40,0)']]);
  g.restore();
  g.save(); g.rotate(ang);
  const parts: (() => void)[] = [
    () => { g.beginPath(); g.ellipse(-0.17, 0, 0.5, 0.33, 0, 0, TAU); }, // body
    () => { g.beginPath(); g.ellipse(0.4, 0, 0.19, 0.2, 0, 0, TAU); }, // head
    ...[-1, 1].map((s) => () => { // ears: wide flaps fanned out sideways from the head
      g.beginPath(); g.moveTo(0.44, s * 0.12);
      g.bezierCurveTo(0.6, s * 0.3, 0.52, s * 0.6, 0.32, s * 0.58);
      g.bezierCurveTo(0.16, s * 0.56, 0.1, s * 0.4, 0.16, s * 0.26);
      g.quadraticCurveTo(0.2, s * 0.14, 0.3, s * 0.1);
      g.closePath();
    }),
    ...[[-0.5, -1], [-0.5, 1], [0.08, -1], [0.08, 1]].map(([lx, s]) => () => { g.beginPath(); g.ellipse(lx, s * 0.3, 0.085, 0.07, 0, 0, TAU); }), // feet
  ];
  // trunk: tapered tube sampled along a cubic, curling at the tip
  const tc = (t: number): [number, number] => {
    const P = [[0.5, 0], [0.74, 0.0], [0.86, 0.14], [0.98, 0.06]];
    const u = 1 - t;
    return [u * u * u * P[0][0] + 3 * u * u * t * P[1][0] + 3 * u * t * t * P[2][0] + t * t * t * P[3][0], u * u * u * P[0][1] + 3 * u * u * t * P[1][1] + 3 * u * t * t * P[2][1] + t * t * t * P[3][1]];
  };
  const trunkPoly = () => {
    const L: [number, number][] = [], R: [number, number][] = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20, [x0, y0] = tc(t), [x1, y1] = tc(Math.min(1, t + 0.02));
      const [xa, ya] = tc(Math.max(0, t - 0.02));
      const dx = x1 - xa, dy = y1 - ya, l = Math.hypot(dx, dy) || 1;
      const w = 0.065 - t * 0.035;
      L.push([x0 - (dy / l) * w, y0 + (dx / l) * w]); R.push([x0 + (dy / l) * w, y0 - (dx / l) * w]);
      void x1; void y1;
    }
    g.beginPath(); L.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    for (let i = R.length - 1; i >= 0; i--) g.lineTo(R[i][0], R[i][1]);
    g.closePath();
  };
  parts.push(trunkPoly);
  const sil = () => { for (const p of parts) { p(); g.fill(); } };
  // drop shadow
  g.save(); g.shadowColor = 'rgba(0,0,0,0.85)'; g.shadowBlur = 0.12 * S; g.shadowOffsetX = 0.06 * S; g.shadowOffsetY = 0.1 * S; g.fillStyle = '#000'; sil(); g.restore();
  // glowing outline: draw the silhouette dilated in warm colour, then the dark body on top
  g.save(); g.shadowColor = col; g.shadowBlur = 0.14 * S; g.fillStyle = col;
  g.shadowBlur = 0.09 * S; for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; g.save(); g.translate(Math.cos(a) * 0.022, Math.sin(a) * 0.022); sil(); g.restore(); }
  g.restore();
  g.save(); g.fillStyle = hotc; for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; g.save(); g.translate(Math.cos(a) * 0.012, Math.sin(a) * 0.012); sil(); g.restore(); } g.restore();
  // dark body fill with a soft lit centre
  const bodyGrad = g.createRadialGradient(0.05, -0.08, 0, 0, 0, 0.7);
  bodyGrad.addColorStop(0, '#4a1612'); bodyGrad.addColorStop(0.5, '#25090a'); bodyGrad.addColorStop(1, '#120405');
  g.fillStyle = bodyGrad; sil();
  // trunk rings
  for (let i = 1; i < 14; i++) {
    const t = i / 14, [x, y] = tc(t), [x1, y1] = tc(t + 0.03);
    const dx = x1 - x, dy = y1 - y, l = Math.hypot(dx, dy) || 1, w = 0.06 - t * 0.033;
    g.beginPath(); g.moveTo(x - (dy / l) * w, y + (dx / l) * w); g.lineTo(x + (dy / l) * w, y - (dx / l) * w);
    g.strokeStyle = 'rgba(255,110,60,0.35)'; g.lineWidth = 0.008; g.stroke();
  }
  // ear detail: veins in dim ember
  for (const s of [-1, 1]) {
    g.save(); parts[s < 0 ? 2 : 3](); g.clip();
    const eg = g.createLinearGradient(0.4, s * 0.1, 0.3, s * 0.55);
    eg.addColorStop(0, '#3a0e0c'); eg.addColorStop(1, '#7a2a1c');
    g.fillStyle = eg; g.fillRect(0, -0.7, 0.7, 1.4);
    g.strokeStyle = 'rgba(255,100,60,0.4)'; g.lineWidth = 0.012;
    g.beginPath(); g.moveTo(0.42, s * 0.16); g.bezierCurveTo(0.52, s * 0.32, 0.46, s * 0.52, 0.32, s * 0.52); g.stroke();
    g.restore();
    parts[s < 0 ? 2 : 3](); g.strokeStyle = 'rgba(255,140,80,0.55)'; g.lineWidth = 0.012; g.stroke();
  }
  // head re-drawn on top of the ears
  g.beginPath(); g.ellipse(0.4, 0, 0.19, 0.2, 0, 0, TAU);
  const hg = g.createRadialGradient(0.34, -0.06, 0, 0.38, 0, 0.2);
  hg.addColorStop(0, '#4f1a14'); hg.addColorStop(1, '#170506');
  g.fillStyle = hg; g.fill();
  g.beginPath(); g.ellipse(0.4, 0, 0.19, 0.2, 0, 0, TAU); g.strokeStyle = 'rgba(255,120,70,0.55)'; g.lineWidth = 0.012; g.stroke();
  // brow ridge
  g.beginPath(); g.arc(0.34, 0, 0.13, -0.9, 0.9); g.strokeStyle = 'rgba(255,120,70,0.4)'; g.lineWidth = 0.012; g.stroke();
  // tusks with bronze caps
  for (const s of [-1, 1]) {
    g.beginPath(); g.moveTo(0.5, s * 0.09); g.quadraticCurveTo(0.62, s * 0.15, 0.7, s * 0.1);
    g.save(); g.shadowColor = hotc; g.shadowBlur = 0.08 * S; g.strokeStyle = '#ffe2c0'; g.lineWidth = 0.045; g.stroke(); g.restore();
    circle(g, 0.7, s * 0.1, 0.024); g.fillStyle = '#ffb060'; g.fill();
  }
  // eyes
  for (const s of [-1, 1]) { hot(g, 0.44, s * 0.11, 0.07, '#FF6A30'); circle(g, 0.44, s * 0.11, 0.018); g.fillStyle = '#fff4d0'; g.fill(); }
  // spine ridge and a few skin creases
  g.strokeStyle = 'rgba(255,90,50,0.3)'; g.lineWidth = 0.01;
  g.beginPath(); g.moveTo(-0.62, 0); g.lineTo(0.22, 0); g.stroke();
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-0.6, s * 0.12); g.quadraticCurveTo(-0.5, s * 0.2, -0.44, s * 0.26); g.stroke(); }
  // saddle blanket with glowing tassels
  g.save(); g.beginPath(); g.ellipse(-0.17, 0, 0.5, 0.33, 0, 0, TAU); g.clip();
  const bg = g.createLinearGradient(-0.42, -0.3, 0.05, 0.3);
  bg.addColorStop(0, '#4a1018'); bg.addColorStop(1, '#1a040a');
  g.fillStyle = bg; g.fillRect(-0.44, -0.4, 0.46, 0.8);
  g.strokeStyle = 'rgba(255,130,70,0.75)'; g.lineWidth = 0.014;
  for (const x of [-0.44, 0.02]) { g.beginPath(); g.moveTo(x, -0.4); g.lineTo(x, 0.4); g.stroke(); }
  for (let k = 0; k < 9; k++) for (const x of [-0.44, 0.02]) { circle(g, x, -0.32 + k * 0.08, 0.012); g.fillStyle = '#FFB060'; g.fill(); }
  g.restore();
  // howdah: timber platform with a domed cloth canopy (ribbed), spears poking out
  rrect(g, -0.36, -0.2, 0.34, 0.4, 0.05);
  g.save(); g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 0.06 * S; g.shadowOffsetX = 0.03 * S; g.shadowOffsetY = 0.04 * S; g.fillStyle = '#1a0c08'; g.fill(); g.restore();
  rrect(g, -0.36, -0.2, 0.34, 0.4, 0.05); g.strokeStyle = '#3a2418'; g.lineWidth = 0.03; g.stroke();
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-0.2, s * 0.05); g.lineTo(0.12, s * 0.24); g.strokeStyle = '#3a2418'; g.lineWidth = 0.014; g.stroke(); circle(g, 0.12, s * 0.24, 0.016); g.fillStyle = '#ffc080'; g.fill(); }
  {
    const hx = -0.19, R = 0.15;
    circle(g, hx, 0, R);
    const dg = g.createRadialGradient(hx - 0.05, -0.05, 0, hx, 0, R);
    dg.addColorStop(0, '#6a2016'); dg.addColorStop(0.6, '#3a0e0c'); dg.addColorStop(1, '#1a0506');
    g.fillStyle = dg; g.fill();
    for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; g.beginPath(); g.moveTo(hx, 0); g.lineTo(hx + Math.cos(a) * R, Math.sin(a) * R); g.strokeStyle = 'rgba(255,140,80,0.55)'; g.lineWidth = 0.008; g.stroke(); }
    for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU; circle(g, hx + Math.cos(a) * (R + 0.012), Math.sin(a) * (R + 0.012), 0.01); g.fillStyle = '#FFB060'; g.fill(); }
    hot(g, hx, 0, 0.06, '#FFB060', 0.9);
  }
  // tail
  g.beginPath(); g.moveTo(-0.66, 0); g.quadraticCurveTo(-0.74, 0.04, -0.8, 0.02); g.strokeStyle = col; g.lineWidth = 0.02; g.stroke();
  g.restore();
  // health arc (unrotated)
  if (o.arc !== false) {
    const f = o.hp ?? 0.68, R = 0.86;
    g.lineCap = 'round';
    g.beginPath(); g.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + TAU); g.strokeStyle = 'rgba(20,4,10,0.85)'; g.lineWidth = 0.08; g.stroke();
    g.beginPath(); g.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + TAU * f);
    g.save(); g.shadowColor = '#FF3D6A'; g.shadowBlur = 0.08 * S; g.strokeStyle = '#FF3D6A'; g.lineWidth = 0.05; g.stroke(); g.restore();
    g.strokeStyle = 'rgba(255,200,210,0.7)'; g.lineWidth = 0.015; g.stroke();
  }
  g.restore();
}

// ---------------------------------------------------------------- ground

// Per-pixel base texture in world tile coords. (ox, oy) is the tile at the canvas origin.
function baseTexture(biome: Biome, W: number, H: number, S: number, ox: number, oy: number): HTMLCanvasElement {
  const c = makeCanvas(W, H);
  const g = c.getContext('2d')!;
  const img = g.createImageData(W, H);
  const d = img.data;
  const rnd = mulberry32(biome === 'dunes' ? 77 : 33);
  const lx = -0.6, ly = -0.8; // moon direction (light comes from the top-left)
  for (let py = 0; py < H; py++) {
    const y = oy + (py + 0.5) / S;
    for (let pxi = 0; pxi < W; pxi++) {
      const x = ox + (pxi + 0.5) / S;
      let r: number, gg: number, b: number;
      if (biome === 'greenwood') {
        const n1 = fbm(x * 0.45, y * 0.45, 3, 3);
        const n2 = fbm(x * 3.2, y * 3.2, 9, 3);
        const n3 = rnd();
        const k = 0.75 + n1 * 0.5 + (n2 - 0.5) * 0.35 + (n3 - 0.5) * 0.16;
        r = 42 * k; gg = 38 * k; b = 52 * k;
        // patches of cold moss-green
        const m = Math.max(0, fbm(x * 0.8 + 40, y * 0.8, 21, 3) - 0.55) * 2.2;
        r -= m * 6; gg += m * 10; b += m * 2;
      } else {
        // large dunes: height field, shaded by its gradient
        // ridged noise gives sharp dune crests with a lit windward face and a dark lee face
        const D = (xx: number, yy: number) => { const v = fbm(xx * 0.13 + 3, yy * 0.2, 5, 3); return 1 - Math.abs(v * 2 - 1); };
        const e = 0.06;
        const dx = (D(x + e, y) - D(x - e, y)) / (2 * e), dy = (D(x, y + e) - D(x, y - e)) / (2 * e);
        const big = Math.max(-0.32, Math.min(0.32, -(dx * lx + dy * ly) * 1.5));
        // wind ripples, direction and phase warped by noise; amplitude fades in and out
        const wa = 0.35 + (fbm(x * 0.15, y * 0.15, 8, 2) - 0.5) * 0.8;
        const ca = Math.cos(wa), sa = Math.sin(wa);
        const ph = (x * ca + y * sa) * TAU * 4.2 + fbm(x * 0.9, y * 0.9, 12, 3) * 3.2 + fbm(x * 3, y * 3, 13, 2) * 0.8;
        const amp = Math.min(1, Math.max(0, (fbm(x * 0.35 + 9, y * 0.35, 14, 2) - 0.36) * 2.2)) * 0.7;
        // asymmetric ripple: gentle windward slope, steep lee face
        const s = Math.cos(ph) + 0.45 * Math.cos(2 * ph);
        const rip = -s * (ca * lx + sa * ly) * amp * 0.42;
        const grain = (rnd() - 0.5) * 0.13;
        let t = 0.5 + big + rip + grain;
        t = Math.max(0, Math.min(1, t));
        // cool blue-violet sand ramp
        const lo = [22, 22, 42], mid = [66, 64, 100], hi = [150, 146, 190];
        if (t < 0.5) { const u = t / 0.5; r = lo[0] + (mid[0] - lo[0]) * u; gg = lo[1] + (mid[1] - lo[1]) * u; b = lo[2] + (mid[2] - lo[2]) * u; }
        else { const u = (t - 0.5) / 0.5; r = mid[0] + (hi[0] - mid[0]) * u; gg = mid[1] + (hi[1] - mid[1]) * u; b = mid[2] + (hi[2] - mid[2]) * u; }
        if (rnd() < 0.0025) { r += 70; gg += 70; b += 90; } // moon glints in the sand
      }
      const i = (py * W + pxi) * 4;
      d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

function pathLine(g: G, path: Path, off = 0, step = 2) {
  g.beginPath();
  for (let i = 0; i < path.n; i += step) {
    const x = path.px[i] - path.ty[i] * off, y = path.py[i] + path.tx[i] * off;
    if (i) g.lineTo(x, y); else g.moveTo(x, y);
  }
  g.lineTo(path.px[path.n - 1] - path.ty[path.n - 1] * off, path.py[path.n - 1] + path.tx[path.n - 1] * off);
}

// A polyline "path" for portraits (straight road).
function linePath(x0: number, y0: number, x1: number, y1: number): Path {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.05) + 1;
  const px = new Float32Array(n), py = new Float32Array(n), tx = new Float32Array(n), ty = new Float32Array(n);
  const L = Math.hypot(x1 - x0, y1 - y0);
  for (let i = 0; i < n; i++) { px[i] = x0 + ((x1 - x0) * i) / (n - 1); py[i] = y0 + ((y1 - y0) * i) / (n - 1); tx[i] = (x1 - x0) / L; ty[i] = (y1 - y0) / L; }
  return { px, py, tx, ty, n, len: L, blocked: new Uint8Array(1), pts: [], at: () => { throw new Error('n/a'); } } as unknown as Path;
}

const LW = 0.92; // lane width in tiles

// Packed-earth road (greenwood) or caravan track (dunes), drawn along the path.
function paintRoad(g: G, px: number, path: Path, biome: Biome, W: number, H: number) {
  const S = px;
  // road bed into its own layer so it can be textured and clipped
  const L = makeCanvas(W, H);
  const q = L.getContext('2d')!;
  q.setTransform(g.getTransform());
  q.lineCap = 'round'; q.lineJoin = 'round';
  const dunes = biome === 'dunes';
  pathLine(q, path); q.strokeStyle = dunes ? '#3c3a62' : '#3e3a44'; q.lineWidth = LW; q.stroke();
  // texture: mottling + pebbles + ruts, masked to the road
  const rnd = mulberry32(dunes ? 501 : 401);
  q.save();
  pathLine(q, path); q.lineWidth = LW; q.strokeStyle = '#fff';
  q.globalCompositeOperation = 'source-atop';
  // mottled patches
  for (let k = 0; k < 900; k++) {
    const i = Math.floor(rnd() * path.n), o = (rnd() - 0.5) * LW;
    const x = path.px[i] - path.ty[i] * o, y = path.py[i] + path.tx[i] * o;
    circle(q, x, y, 0.03 + rnd() * 0.09);
    q.fillStyle = rnd() < 0.5 ? `rgba(0,0,0,${0.05 + rnd() * 0.08})` : `rgba(170,170,220,${0.03 + rnd() * 0.05})`;
    q.fill();
  }
  // ruts (two worn grooves): dark groove with a moonlit lower lip
  for (const o of [-0.2, 0.2]) {
    pathLine(q, path, o); q.strokeStyle = dunes ? 'rgba(10,10,30,0.45)' : 'rgba(8,6,12,0.55)'; q.lineWidth = 0.09; q.stroke();
    pathLine(q, path, o + 0.035); q.strokeStyle = 'rgba(160,165,215,0.12)'; q.lineWidth = 0.025; q.stroke();
    pathLine(q, path, o - 0.035); q.strokeStyle = 'rgba(0,0,0,0.35)'; q.lineWidth = 0.02; q.stroke();
  }
  if (dunes) {
    // hoof prints between the ruts
    for (let i = 3; i < path.n; i += 6) {
      const o = (i % 12 < 6 ? -0.06 : 0.06) + (rnd() - 0.5) * 0.04;
      const x = path.px[i] - path.ty[i] * o, y = path.py[i] + path.tx[i] * o;
      q.beginPath(); q.ellipse(x, y, 0.028, 0.022, Math.atan2(path.ty[i], path.tx[i]), 0, TAU);
      q.fillStyle = 'rgba(8,8,26,0.4)'; q.fill();
    }
  }
  // pebbles with a lit top-left and a shadow
  for (let k = 0; k < 700; k++) {
    const i = Math.floor(rnd() * path.n), o = (rnd() - 0.5) * (LW - 0.1);
    const x = path.px[i] - path.ty[i] * o, y = path.py[i] + path.tx[i] * o;
    const r = 0.008 + rnd() * 0.018;
    circle(q, x + r * 0.4, y + r * 0.5, r); q.fillStyle = 'rgba(0,0,0,0.5)'; q.fill();
    circle(q, x, y, r); q.fillStyle = dunes ? '#5c5a88' : '#5a5664'; q.fill();
    circle(q, x - r * 0.3, y - r * 0.3, r * 0.45); q.fillStyle = 'rgba(200,205,255,0.35)'; q.fill();
  }
  // edges darken a little (worn crown in the middle)
  pathLine(q, path); q.strokeStyle = 'rgba(0,0,0,0.25)'; q.lineWidth = LW; q.globalAlpha = 1;
  q.save(); q.globalCompositeOperation = 'source-atop';
  pathLine(q, path); q.lineWidth = LW * 0.55; q.strokeStyle = 'rgba(150,150,200,0.06)'; q.stroke();
  q.restore();
  q.restore();
  // sunken bed: dark rim under the road, then the road itself
  g.save();
  pathLine(g, path); g.strokeStyle = 'rgba(4,4,10,0.7)'; g.lineWidth = LW + 0.1; g.stroke();
  g.restore();
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(L, 0, 0); g.restore();
  // inner bevel: shadow on the upper-left inner edge, light on the lower-right (sunken)
  g.save();
  g.translate(0.025, 0.035); pathLine(g, path, 0); g.restore();
  // kerbs (greenwood: continuous stone kerb; dunes: marker stones at intervals)
  const krnd = mulberry32(dunes ? 909 : 808);
  for (const side of [-1, 1]) {
    const off = side * (LW / 2 - 0.02);
    if (!dunes) {
      let i = 0;
      while (i < path.n) {
        const len = 3 + Math.floor(krnd() * 3); // samples per stone (0.05 tile each)
        const j = Math.min(path.n - 1, i + len);
        const a = i, b = j;
        const w = 0.07 + krnd() * 0.03;
        const pts: [number, number][] = [];
        for (let s = a; s <= b; s++) pts.push([path.px[s] - path.ty[s] * (off - side * w / 2), path.py[s] + path.tx[s] * (off - side * w / 2)]);
        for (let s = b; s >= a; s--) pts.push([path.px[s] - path.ty[s] * (off + side * w / 2), path.py[s] + path.tx[s] * (off + side * w / 2)]);
        const poly = () => { g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
        const t = krnd();
        if (pts[0][1] > -0.5 && pts[0][1] < ROWS + 0.5) {
          shadowed(g, S, poly, 0.03, 0.03, 0.8);
          poly();
          const cx = pts[0][0], cy = pts[0][1];
          const gr = g.createLinearGradient(cx - 0.08, cy - 0.08, cx + 0.08, cy + 0.08);
          gr.addColorStop(0, mix('#77778c', '#4a4a5a', t)); gr.addColorStop(1, mix('#2e2e3a', '#1a1a24', t));
          g.fillStyle = gr; g.fill();
          g.strokeStyle = 'rgba(200,210,255,0.18)'; g.lineWidth = 0.008; g.stroke();
        }
        i = j + 1;
      }
    } else {
      for (let i = 4; i < path.n; i += 14 + Math.floor(krnd() * 6)) {
        const x = path.px[i] - path.ty[i] * off, y = path.py[i] + path.tx[i] * off;
        if (y < -0.3 || y > ROWS + 0.3) continue;
        stone(g, S, x, y, 0.05 + krnd() * 0.03, Math.floor(krnd() * 1000), '#6e6c98');
      }
    }
  }
}

function stone(g: G, px: number, x: number, y: number, r: number, seed: number, base = '#6a6a7e') {
  shadowed(g, px, () => blob(g, x, y, r, seed, 0.3, 10), r * 0.7, r * 0.6, 0.85);
  blob(g, x, y, r, seed, 0.3, 10);
  const gr = g.createLinearGradient(x - r, y - r, x + r, y + r);
  gr.addColorStop(0, mix(base, '#ffffff', 0.18)); gr.addColorStop(0.5, base); gr.addColorStop(1, mix(base, '#000', 0.7));
  g.fillStyle = gr; g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = r * 0.08; g.stroke();
}

// Field patch with furrows (clipped to a rectangle with soft edges).
function field(g: G, px: number, x: number, y: number, w: number, h: number, ang: number, seed: number, kind: 'furrow' | 'crop' | 'stubble') {
  const rnd = mulberry32(seed);
  const shape = () => {
    g.beginPath();
    const j = () => (rnd() - 0.5) * 0.06;
    g.moveTo(x + j(), y + j()); g.lineTo(x + w + j(), y + j()); g.lineTo(x + w + j(), y + h + j()); g.lineTo(x + j(), y + h + j()); g.closePath();
  };
  g.save();
  shape();
  g.fillStyle = kind === 'crop' ? 'rgba(22,66,62,0.5)' : kind === 'furrow' ? 'rgba(30,18,26,0.55)' : 'rgba(170,160,160,0.3)';
  g.fill();
  g.save(); g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 0.05; g.stroke(); g.restore();
  g.clip();
  const cx = x + w / 2, cy = y + h / 2, R = Math.hypot(w, h);
  g.translate(cx, cy); g.rotate(ang);
  const sp = kind === 'crop' ? 0.17 : kind === 'furrow' ? 0.17 : 0.11;
  for (let t = -R; t < R; t += sp * (0.85 + rnd() * 0.3)) {
    // furrow: dark trough, lit ridge (light from top-left)
    g.beginPath();
    for (let s = -R; s <= R; s += 0.08) { const yy = t + Math.sin(s * 3 + seed) * 0.012 + (rnd() - 0.5) * 0.008; if (s === -R) g.moveTo(s, yy); else g.lineTo(s, yy); }
    g.strokeStyle = kind === 'stubble' ? 'rgba(0,0,0,0.3)' : 'rgba(0,0,0,0.55)'; g.lineWidth = sp * 0.45; g.stroke();
    g.save(); g.translate(0, -sp * 0.34);
    g.strokeStyle = kind === 'furrow' ? 'rgba(175,165,215,0.2)' : 'rgba(160,170,215,0.13)'; g.lineWidth = sp * 0.2; g.stroke();
    g.restore();
    if (kind !== 'furrow' && rnd() < 0.92) {
      for (let s = -R; s <= R; s += kind === 'crop' ? 0.07 : 0.05) {
        const yy = t - sp * 0.3;
        if (rnd() < (kind === 'crop' ? 0.85 : 0.5)) {
          const xx = s + (rnd() - 0.5) * 0.03;
          if (kind === 'crop') {
            // young barley tufts, cold green-blue
            for (let k = 0; k < 3; k++) {
              const a = rnd() * TAU, l = 0.025 + rnd() * 0.02;
              g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + Math.cos(a) * l, yy + Math.sin(a) * l);
              g.strokeStyle = k === 0 ? 'rgba(120,170,150,0.42)' : 'rgba(40,70,64,0.7)'; g.lineWidth = 0.012; g.stroke();
            }
          } else { circle(g, xx, yy, 0.008); g.fillStyle = 'rgba(150,140,120,0.3)'; g.fill(); }
        }
      }
    }
  }
  // break the regularity: soil blotches, damp hollows, clods
  for (let k = 0; k < 40 * w * h; k++) {
    const bx = (rnd() - 0.5) * w, by = (rnd() - 0.5) * h;
    blob(g, bx, by, 0.08 + rnd() * 0.22, seed * 100 + k, 0.4, 12);
    g.fillStyle = rnd() < 0.5 ? `rgba(0,0,0,${0.08 + rnd() * 0.12})` : `rgba(170,165,210,${0.03 + rnd() * 0.05})`;
    g.fill();
  }
  g.restore();
}

// Low mud-brick wall from (x1,y1) to (x2,y2).
function mudWall(g: G, px: number, x1: number, y1: number, x2: number, y2: number, w = 0.13) {
  const len = Math.hypot(x2 - x1, y2 - y1), a = Math.atan2(y2 - y1, x2 - x1);
  g.save(); g.translate(x1, y1); g.rotate(a);
  shadowed(g, px, () => g.rect(0, -w / 2, len, w), 0.06, 0.05, 0.8);
  g.beginPath(); g.rect(0, -w / 2, len, w);
  const gr = g.createLinearGradient(0, -w / 2, 0, w / 2);
  gr.addColorStop(0, '#6a5c60'); gr.addColorStop(0.5, '#4a3e42'); gr.addColorStop(1, '#241c20');
  g.fillStyle = gr; g.fill();
  // bricks
  const rnd = mulberry32(Math.floor(x1 * 100 + y1 * 7));
  g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 0.007;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(len, 0); g.stroke();
  for (let row = 0; row < 2; row++) for (let s = row * 0.06; s < len; s += 0.12 + rnd() * 0.02) { g.beginPath(); g.moveTo(s, row ? 0 : -w / 2); g.lineTo(s, row ? w / 2 : 0); g.stroke(); }
  g.fillStyle = 'rgba(200,205,255,0.14)'; g.fillRect(0, -w / 2, len, 0.012);
  g.restore();
}

// Timber palisade (sharpened logs from above) from (x1,y1) to (x2,y2).
function palisade(g: G, px: number, x1: number, y1: number, x2: number, y2: number) {
  const len = Math.hypot(x2 - x1, y2 - y1), n = Math.floor(len / 0.16);
  const rnd = mulberry32(Math.floor(x1 * 31 + y2 * 13));
  // cross rail
  beam(g, px, x1, y1, x2, y2, 0.05, { seed: 3 });
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = x1 + (x2 - x1) * t + (rnd() - 0.5) * 0.015, y = y1 + (y2 - y1) * t + (rnd() - 0.5) * 0.015;
    const r = 0.078 + rnd() * 0.012;
    shadowed(g, px, () => circle(g, x, y, r), 0.12, 0.08, 0.85);
    // pointed tip from above: a cone, lit on the top-left
    const gr = g.createLinearGradient(x - r, y - r, x + r, y + r);
    gr.addColorStop(0, '#6a605a'); gr.addColorStop(0.5, '#3a3230'); gr.addColorStop(1, '#141010');
    circle(g, x, y, r); g.fillStyle = gr; g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.006;
    for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU + rnd(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.stroke(); }
    circle(g, x - r * 0.1, y - r * 0.1, r * 0.18); g.fillStyle = '#8a8288'; g.fill();
  }
}

function tree(g: G, px: number, x: number, y: number, r: number, seed: number, palette: 'oak' | 'palm' = 'oak') {
  const rnd = mulberry32(seed);
  if (palette === 'palm') {
    // trunk shadow streak + radiating fronds
    g.save(); g.globalAlpha = 0.6;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + r * 1.3, y + r * 1.8); g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = r * 0.12; g.stroke();
    g.restore();
    const n = 9;
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd() * 0.3, L = r * (0.8 + rnd() * 0.35);
      const draw = () => {
        g.beginPath(); g.moveTo(x, y);
        const mx = x + Math.cos(a) * L * 0.55, my = y + Math.sin(a) * L * 0.55;
        const ex = x + Math.cos(a + 0.18) * L, ey = y + Math.sin(a + 0.18) * L + L * 0.08;
        const nx = -Math.sin(a) * L * 0.16, ny = Math.cos(a) * L * 0.16;
        g.quadraticCurveTo(mx + nx, my + ny, ex, ey);
        g.quadraticCurveTo(mx - nx, my - ny, x, y);
      };
      if (pass === 0) { g.save(); g.translate(r * 0.35, r * 0.45); draw(); g.fillStyle = 'rgba(0,0,0,0.55)'; g.fill(); g.restore(); continue; }
      draw();
      const gr = g.createLinearGradient(x, y, x + Math.cos(a) * L, y + Math.sin(a) * L);
      const lit = Math.max(0, -(Math.cos(a) * -0.6 + Math.sin(a) * -0.8)) ;
      gr.addColorStop(0, '#2e5250'); gr.addColorStop(1, mix('#4e807a', '#a6d8d0', lit));
      g.fillStyle = gr; g.fill();
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a + 0.1) * L * 0.95, y + Math.sin(a + 0.1) * L * 0.95 + L * 0.05);
      g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 0.008; g.stroke();
    }
    circle(g, x, y, r * 0.1); g.fillStyle = '#3a3028'; g.fill();
    return;
  }
  // oak: clustered canopy blobs, shadow, lit rim
  const blobs: [number, number, number][] = [];
  for (let i = 0; i < 7; i++) { const a = rnd() * TAU, d = rnd() * r * 0.45; blobs.push([x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.45 + rnd() * 0.25)]); }
  g.save(); g.fillStyle = 'rgba(0,0,0,0.6)'; g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = r * 0.4 * px;
  for (const [bx, by, br] of blobs) { blob(g, bx + r * 0.35, by + r * 0.45, br, seed + bx * 10, 0.2); g.fill(); }
  g.restore();
  for (const [bx, by, br] of blobs) {
    blob(g, bx, by, br, Math.floor(seed + bx * 10), 0.22);
    const gr = g.createRadialGradient(bx - br * 0.4, by - br * 0.45, 0, bx, by, br * 1.1);
    gr.addColorStop(0, '#6e9c98'); gr.addColorStop(0.5, '#335450'); gr.addColorStop(1, '#122020');
    g.fillStyle = gr; g.fill();
  }
  // leaf speckle highlights on the moonlit side
  for (let k = 0; k < 60; k++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()) * r * 0.85;
    const xx = x + Math.cos(a) * d, yy = y + Math.sin(a) * d;
    const lit = -(Math.cos(a) * 0.6 + Math.sin(a) * 0.8);
    if (lit < -0.2 && rnd() < 0.7) continue;
    circle(g, xx, yy, 0.012 + rnd() * 0.02);
    g.fillStyle = `rgba(140,190,185,${0.1 + Math.max(0, lit) * 0.3})`; g.fill();
  }
}

function brazier(g: G, px: number, x: number, y: number, r = 0.09) {
  shadowed(g, px, () => circle(g, x, y, r), 0.05, 0.06);
  circle(g, x, y, r); g.fillStyle = '#1a120c'; g.fill();
  circle(g, x, y, r); bronzeStroke(g, r * 0.3);
  for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU + 0.5; bronzeDot(g, x + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2, r * 0.25); }
}
// Flames (additive). Done after the scene so fire glows over everything near it.
function flame(g: G, x: number, y: number, r: number, k = 1) {
  g.save(); g.globalCompositeOperation = 'lighter';
  radial(g, x, y, r * 2.6, [[0, `rgba(255,150,60,${0.5 * k})`], [0.35, `rgba(255,90,30,${0.18 * k})`], [1, 'rgba(255,60,20,0)']]);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7, d = r * 0.35;
    radial(g, x + Math.cos(a) * d, y + Math.sin(a) * d - r * 0.1, r * 0.7, [[0, `rgba(255,240,200,${0.8 * k})`], [0.4, `rgba(255,170,70,${0.5 * k})`], [1, 'rgba(255,90,20,0)']]);
  }
  g.restore();
}

// ---------------------------------------------------------------- decor per biome

function greenwoodDecor(g: G, S: number, path: Path) {
  // grass tufts over the open ground (fields drawn on top mute them)
  {
    const rnd = mulberry32(606);
    for (let k = 0; k < 2600; k++) {
      const x = rnd() * COLS, y = rnd() * ROWS;
      const n = fbm(x * 0.8 + 40, y * 0.8, 21, 3);
      if (rnd() > n * 1.4) continue;
      for (let q = 0; q < 3; q++) {
        const a = -Math.PI / 2 + (rnd() - 0.5) * 1.6, l = 0.03 + rnd() * 0.04;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        g.strokeStyle = q ? 'rgba(20,40,40,0.7)' : 'rgba(110,150,150,0.35)'; g.lineWidth = 0.011; g.stroke();
      }
    }
  }
  // fields (aligned with the tile plots)
  field(g, S, 2.05, 0.05, 3.9, 1.85, 0, 1, 'furrow');
  field(g, S, 2.05, 3.08, 5.9, 1.84, Math.PI / 2, 2, 'crop');
  field(g, S, 0.04, 3.08, 0.9, 1.84, 0, 3, 'stubble');
  field(g, S, 2.05, 6.08, 5.0, 1.84, 0, 4, 'furrow');
  field(g, S, 0.05, 9.08, 3.85, 1.84, 0.6, 5, 'crop');
  field(g, S, 4.1, 9.08, 3.85, 1.84, 0, 6, 'stubble');
  field(g, S, 6.1, 12.08, 3.85, 1.85, Math.PI / 2, 7, 'furrow');
  field(g, S, 0.05, 12.05, 2.6, 1.9, 0.3, 8, 'stubble');
  // plot stakes at free tile corners (subtle survey pegs: readable plots, not a grid)
  for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++) {
    const free = (cc: number, rr: number) => cc >= 0 && rr >= 0 && cc < COLS && rr < ROWS && !path.blocked[rr * COLS + cc];
    if (!(free(c - 1, r - 1) && free(c, r - 1) && free(c - 1, r) && free(c, r))) continue;
    circle(g, c + 0.012, r + 0.018, 0.022); g.fillStyle = 'rgba(0,0,0,0.6)'; g.fill();
    circle(g, c, r, 0.018); g.fillStyle = 'rgba(120,120,150,0.55)'; g.fill();
  }
  // mud-brick walls
  mudWall(g, S, 0.05, 11.55, 3.75, 11.55);
  mudWall(g, S, 4.0, 9.1, 4.0, 10.9, 0.1);
  mudWall(g, S, 6.0, 0.15, 6.0, 1.85, 0.11);
  mudWall(g, S, 7.15, 6.15, 7.15, 7.85, 0.1);
  mudWall(g, S, 5.0, 12.1, 5.95, 12.1, 0.1);
  // small mud-brick house with a flat roof in the top-right yard
  {
    const hx = 7.0, hy = 0.25, hw = 1.4, hh = 1.0;
    shadowed(g, S, () => g.rect(hx, hy, hw, hh), 0.14, 0.12, 0.85);
    g.beginPath(); g.rect(hx, hy, hw, hh);
    const gr = g.createLinearGradient(hx, hy, hx + hw, hy + hh);
    gr.addColorStop(0, '#5e5056'); gr.addColorStop(1, '#2a2226'); g.fillStyle = gr; g.fill();
    // roof beams poking out + reed mat
    g.save(); g.beginPath(); g.rect(hx + 0.06, hy + 0.06, hw - 0.12, hh - 0.12); g.clip();
    g.fillStyle = '#3a3236'; g.fillRect(hx, hy, hw, hh);
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.01;
    for (let s = hx; s < hx + hw; s += 0.035) { g.beginPath(); g.moveTo(s, hy); g.lineTo(s + 0.02, hy + hh); g.stroke(); }
    g.restore();
    for (let k = 0; k < 5; k++) { const yy = hy + 0.15 + k * 0.18; logEnd(g, S, hx - 0.02, yy, 0.03); logEnd(g, S, hx + hw + 0.02, yy, 0.03); }
    g.fillStyle = 'rgba(200,205,255,0.16)'; g.fillRect(hx, hy, hw, 0.025); g.fillRect(hx, hy, 0.025, hh);
    // roof hatch with warm light
    g.fillStyle = '#0a0606'; g.fillRect(hx + 0.95, hy + 0.55, 0.2, 0.2);
  }
  palisade(g, S, 9.78, 0.1, 9.78, 6.1);
  palisade(g, S, 6.2, 1.82, 8.9, 1.82);
  palisade(g, S, 9.78, 8.9, 9.78, 11.9);
  // well
  {
    const wx = 0.75, wy = 12.75;
    shadowed(g, S, () => circle(g, wx, wy, 0.3), 0.08, 0.08);
    for (let i = 0; i < 12; i++) {
      const a0 = (i / 12) * TAU, a1 = ((i + 1) / 12) * TAU - 0.05;
      g.beginPath(); g.arc(wx, wy, 0.3, a0, a1); g.arc(wx, wy, 0.19, a1, a0, true); g.closePath();
      const lit = -(Math.cos((a0 + a1) / 2) * 0.6 + Math.sin((a0 + a1) / 2) * 0.8);
      g.fillStyle = mix('#3a3a48', '#7a7a8e', 0.4 + lit * 0.4); g.fill();
    }
    circle(g, wx, wy, 0.19); const gr = g.createRadialGradient(wx, wy, 0, wx, wy, 0.19);
    gr.addColorStop(0, '#0c1830'); gr.addColorStop(1, '#020308'); g.fillStyle = gr; g.fill();
    g.save(); g.globalCompositeOperation = 'lighter'; g.beginPath(); g.ellipse(wx - 0.04, wy - 0.05, 0.05, 0.02, -0.4, 0, TAU); g.fillStyle = 'rgba(120,160,255,0.35)'; g.fill(); g.restore();
    beam(g, S, wx - 0.36, wy, wx + 0.36, wy, 0.05, { seed: 71 });
    g.beginPath(); g.moveTo(wx, wy); g.lineTo(wx + 0.03, wy + 0.08); rope(g, 0.012);
    amphora(g, S, wx + 0.42, wy + 0.18, 0.07);
  }
  // clay pots near the trading post, the arch and the temple
  amphora(g, S, 8.75, 7.75, 0.06); amphora(g, S, 8.55, 7.85, 0.05); amphora(g, S, 9.6, 6.3, 0.055, 0.8);
  amphora(g, S, 2.75, 12.3, 0.06); amphora(g, S, 2.6, 12.45, 0.045);
  amphora(g, S, 6.2, 13.75, 0.06, 2.4);
  // hay stacks (round, from above)
  for (const [x, y] of [[8.5, 13.0], [9.35, 13.45]]) {
    shadowed(g, S, () => circle(g, x, y, 0.22), 0.1, 0.1);
    circle(g, x, y, 0.22);
    const gr = g.createRadialGradient(x - 0.08, y - 0.08, 0, x, y, 0.24);
    gr.addColorStop(0, '#8e8a8a'); gr.addColorStop(0.6, '#4c4848'); gr.addColorStop(1, '#1a181c'); g.fillStyle = gr; g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.006;
    for (let k = 0; k < 30; k++) { const a = k * 0.7; g.beginPath(); g.moveTo(x + Math.cos(a) * 0.05, y + Math.sin(a) * 0.05); g.lineTo(x + Math.cos(a + 0.4) * 0.2, y + Math.sin(a + 0.4) * 0.2); g.stroke(); }
  }
  // surviving trees
  tree(g, S, 0.4, 2.2, 0.62, 11);
  tree(g, S, 9.2, 2.7, 0.55, 12);
  tree(g, S, 0.2, 7.2, 0.55, 13);
  tree(g, S, 9.3, 9.6, 0.6, 14);
  tree(g, S, 1.9, 13.4, 0.5, 15);
  tree(g, S, 8.2, 3.9, 0.36, 16);
}

function greenwoodLandmarks(g: G, S: number, path: Path, phase: 'under' | 'over') {
  const gx = path.px[0] + 0, ex = path.px[path.n - 1];
  if (phase === 'under') {
    // temple platform at the exit: one raised platform of big irregular flagstones
    const tx = 2.9, ty = 12.35, tw = 3.2, th = 1.75;
    shadowed(g, S, () => g.rect(tx, ty, tw, th), 0.14, 0.12, 0.9);
    // side faces (raised: lit west/north lips, dark east)
    g.fillStyle = '#5a5a70'; g.fillRect(tx, ty, tw, th);
    g.fillStyle = '#20202a'; g.fillRect(tx + tw - 0.07, ty, 0.07, th);
    const fx0 = tx + 0.07, fy0 = ty + 0.07, fw = tw - 0.14, fh = th - 0.07;
    g.save(); g.beginPath(); g.rect(fx0, fy0, fw, fh); g.clip();
    const rnd = mulberry32(90);
    const rows = 5, rh = fh / rows;
    for (let r = 0; r < rows; r++) {
      let x = fx0 - rnd() * 0.3;
      while (x < fx0 + fw) {
        const w = 0.35 + rnd() * 0.4, y = fy0 + r * rh;
        const tone = rnd();
        g.beginPath(); g.rect(x + 0.012, y + 0.012, w - 0.024, rh - 0.024);
        const gr = g.createLinearGradient(x, y, x + w, y + rh);
        gr.addColorStop(0, mix('#55556a', '#6a6a80', tone)); gr.addColorStop(1, mix('#2a2a36', '#34343f', tone));
        g.fillStyle = gr; g.fill();
        g.fillStyle = 'rgba(210,215,255,0.12)'; g.fillRect(x + 0.012, y + 0.012, w - 0.024, 0.012);
        if (rnd() < 0.35) { blob(g, x + w * rnd(), y + rh * rnd(), 0.05 + rnd() * 0.06, r * 50 + Math.floor(x * 10), 0.4); g.fillStyle = 'rgba(40,80,72,0.4)'; g.fill(); }
        x += w;
      }
    }
    g.restore();
    // standing stones at the four corners, bronze-capped
    for (const [sx, sy] of [[tx + 0.25, ty + 0.25], [tx + tw - 0.25, ty + 0.25], [tx + 0.25, ty + th - 0.25], [tx + tw - 0.25, ty + th - 0.25]]) {
      shadowed(g, S, () => g.rect(sx - 0.12, sy - 0.12, 0.24, 0.24), 0.2, 0.1, 0.85);
      g.beginPath(); g.rect(sx - 0.12, sy - 0.12, 0.24, 0.24);
      const gr = g.createLinearGradient(sx - 0.12, sy - 0.12, sx + 0.12, sy + 0.12); gr.addColorStop(0, '#8a8aa0'); gr.addColorStop(1, '#2a2a36');
      g.fillStyle = gr; g.fill();
      bronzeDot(g, sx, sy, 0.05);
    }
    // steps where the road meets the platform
    for (let k = 0; k < 3; k++) {
      const y = ty - 0.3 + k * 0.12, w = 1.0 + k * 0.1;
      g.fillStyle = '#4a4a5c'; g.fillRect(ex - w / 2, y, w, 0.12);
      g.fillStyle = 'rgba(200,205,255,0.2)'; g.fillRect(ex - w / 2, y, w, 0.02);
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(ex - w / 2, y + 0.1, w, 0.02);
    }
    // altar: square stone with fire bowl
    const ax = ex, ay = 13.45;
    shadowed(g, S, () => g.rect(ax - 0.32, ay - 0.32, 0.64, 0.64), 0.08, 0.08);
    g.beginPath(); g.rect(ax - 0.32, ay - 0.32, 0.64, 0.64);
    const ag = g.createLinearGradient(ax - 0.3, ay - 0.3, ax + 0.3, ay + 0.3); ag.addColorStop(0, '#6a6a7e'); ag.addColorStop(1, '#22222c');
    g.fillStyle = ag; g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.012; g.strokeRect(ax - 0.24, ay - 0.24, 0.48, 0.48);
    circle(g, ax, ay, 0.2); g.fillStyle = '#140c08'; g.fill(); circle(g, ax, ay, 0.2); bronzeStroke(g, 0.04);
    circle(g, ax, ay, 0.15); const cg = g.createRadialGradient(ax, ay, 0, ax, ay, 0.15); cg.addColorStop(0, '#ffcf80'); cg.addColorStop(0.5, '#c8501a'); cg.addColorStop(1, '#3a1206'); g.fillStyle = cg; g.fill();
    brazier(g, S, 3.6, 12.75); brazier(g, S, 5.4, 12.75);
    // entrance arch: two piers of rough stacked stone either side of the road
    for (const s of [-1, 1]) {
      const px0 = gx + s * 0.62;
      for (let k = 0; k < 6; k++) stone(g, S, px0 + (k % 2 ? 0.05 : -0.05) * s, 0.0 + k * 0.16, 0.14, 300 + k + (s > 0 ? 9 : 0), '#6a6a80');
    }
  } else {
    // lintel slab across the road (drawn over the swarm so the embers come out from under it)
    const lx = gx - 0.85, ly = 0.3, lw = 1.7, lh = 0.38;
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.85)'; g.shadowBlur = 0.12 * S; g.shadowOffsetX = 0.06 * S; g.shadowOffsetY = 0.14 * S;
    g.beginPath(); g.moveTo(lx, ly + 0.04); g.lineTo(lx + lw * 0.3, ly - 0.02); g.lineTo(lx + lw, ly + 0.03); g.lineTo(lx + lw - 0.05, ly + lh); g.lineTo(lx + 0.06, ly + lh - 0.02); g.closePath();
    g.fillStyle = '#000'; g.fill(); g.restore();
    g.beginPath(); g.moveTo(lx, ly + 0.04); g.lineTo(lx + lw * 0.3, ly - 0.02); g.lineTo(lx + lw, ly + 0.03); g.lineTo(lx + lw - 0.05, ly + lh); g.lineTo(lx + 0.06, ly + lh - 0.02); g.closePath();
    const gr = g.createLinearGradient(lx, ly, lx + lw * 0.4, ly + lh + 0.3);
    gr.addColorStop(0, '#7a7a8e'); gr.addColorStop(0.5, '#454556'); gr.addColorStop(1, '#1c1c26'); g.fillStyle = gr; g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.012;
    g.beginPath(); g.moveTo(lx + 0.5, ly + 0.02); g.lineTo(lx + 0.56, ly + 0.2); g.lineTo(lx + 0.52, ly + lh); g.stroke();
    g.beginPath(); g.moveTo(lx + 1.15, ly + 0.03); g.lineTo(lx + 1.1, ly + lh - 0.01); g.stroke();
    g.fillStyle = 'rgba(210,215,255,0.22)'; g.fillRect(lx + 0.03, ly + 0.03, lw - 0.1, 0.025);
    // warm under-glow on the lower edge (the swarm's fire coming through)
    g.save(); g.globalCompositeOperation = 'lighter';
    g.beginPath(); g.moveTo(lx + 0.4, ly + lh); g.lineTo(lx + lw - 0.4, ly + lh);
    g.shadowColor = '#FF9F43'; g.shadowBlur = 0.15 * S; g.strokeStyle = 'rgba(255,159,67,0.6)'; g.lineWidth = 0.02; g.stroke();
    g.restore();
    // torches on the piers
    brazier(g, S, gx - 0.66, 0.95, 0.06); brazier(g, S, gx + 0.66, 0.95, 0.06);
  }
}

function dunesDecor(g: G, S: number) {
  // pyramid flank in the top-right corner
  {
    const ax = 8.45, ay = 0.55, hs = 1.42; // apex and half side
    const A: [number, number] = [ax, ay];
    const c = [[ax - hs, ay - hs], [ax + hs, ay - hs], [ax + hs, ay + hs], [ax - hs, ay + hs]] as [number, number][];
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 0.3 * S; g.shadowOffsetX = 0.35 * S; g.shadowOffsetY = 0.45 * S;
    g.beginPath(); c.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = '#000'; g.fill();
    g.restore();
    const faces: [number, string, string][] = [[3, '#bab6e2', '#8682b4'], [0, '#c8c4ec', '#9a96c4'], [1, '#2a2848', '#1e1c36'], [2, '#5a5884', '#3e3c66']];
    // faces: west (3->0), north (0->1), east (1->2), south (2->3)
    for (const [i, c1, c2] of faces) {
      const p = c[i], q = c[(i + 1) % 4];
      g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.closePath();
      const gr = g.createLinearGradient(A[0], A[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
      gr.addColorStop(0, c1); gr.addColorStop(1, c2); g.fillStyle = gr; g.fill();
      // block courses parallel to the base edge
      g.save(); g.clip();
      g.strokeStyle = 'rgba(10,8,30,0.4)'; g.lineWidth = 0.014;
      for (let t = 0.06; t < 1; t += 0.06) {
        g.beginPath(); g.moveTo(A[0] + (p[0] - A[0]) * t, A[1] + (p[1] - A[1]) * t); g.lineTo(A[0] + (q[0] - A[0]) * t, A[1] + (q[1] - A[1]) * t); g.stroke();
      }
      g.restore();
    }
    // lit arrises
    for (const k of [3, 0]) { g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(c[k][0], c[k][1]); g.strokeStyle = 'rgba(200,200,255,0.35)'; g.lineWidth = 0.02; g.stroke(); }
    // sand drifted against its base
    g.save(); g.globalAlpha = 0.6;
    g.beginPath(); g.moveTo(c[3][0] - 0.2, c[3][1] + 0.1); g.quadraticCurveTo(ax, ay + hs + 0.35, c[2][0], c[2][1] + 0.15); g.lineTo(c[2][0], c[2][1] - 0.15); g.quadraticCurveTo(ax, ay + hs - 0.05, c[3][0], c[3][1] - 0.15); g.closePath();
    g.fillStyle = '#3a3a66'; g.fill();
    g.restore();
  }
  // rock outcrops
  const outcrop = (x: number, y: number, r: number, seed: number) => {
    const rnd = mulberry32(seed);
    for (let k = 0; k < 4; k++) {
      const a = rnd() * TAU, d = rnd() * r * 0.5;
      const bx = x + Math.cos(a) * d, by = y + Math.sin(a) * d, br = r * (0.4 + rnd() * 0.35);
      shadowed(g, S, () => blob(g, bx, by, br, seed + k, 0.35, 9), br * 0.6, br * 0.5, 0.85);
    }
    const rnd3 = mulberry32(seed);
    for (let k = 0; k < 4; k++) {
      const a = rnd3() * TAU, d = rnd3() * r * 0.5;
      const bx = x + Math.cos(a) * d, by = y + Math.sin(a) * d, br = r * (0.4 + rnd3() * 0.35);
      blob(g, bx, by, br, seed + k, 0.35, 9);
      const gr = g.createLinearGradient(bx - br, by - br, bx + br, by + br);
      gr.addColorStop(0, '#6a6890'); gr.addColorStop(0.45, '#3a3858'); gr.addColorStop(1, '#14132a');
      g.fillStyle = gr; g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 0.012;
      g.beginPath(); g.moveTo(bx - br * 0.3, by - br * 0.5); g.lineTo(bx + br * 0.1, by); g.lineTo(bx - br * 0.1, by + br * 0.5); g.stroke();
      g.strokeStyle = 'rgba(190,190,255,0.18)'; g.beginPath(); g.arc(bx, by, br * 0.85, Math.PI * 1.05, Math.PI * 1.55); g.stroke();
    }
  };
  outcrop(9.25, 4.0, 0.55, 3);
  outcrop(0.4, 3.6, 0.45, 4);
  outcrop(7.2, 13.3, 0.5, 5);
  outcrop(9.4, 12.2, 0.4, 6);
  outcrop(0.45, 9.5, 0.35, 7);
  // oasis pool in the bottom-left with reeds and palms
  {
    const ox = 1.35, oy = 12.6;
    g.save();
    blob(g, ox, oy, 0.95, 40, 0.18); g.fillStyle = 'rgba(20,18,40,0.6)'; g.fill(); // damp sand ring
    blob(g, ox, oy, 0.78, 41, 0.18);
    const gr = g.createRadialGradient(ox - 0.2, oy - 0.2, 0, ox, oy, 0.85);
    gr.addColorStop(0, '#16285a'); gr.addColorStop(0.7, '#0a1434'); gr.addColorStop(1, '#040816');
    g.fillStyle = gr; g.fill();
    blob(g, ox, oy, 0.78, 41, 0.18); g.strokeStyle = 'rgba(140,170,255,0.25)'; g.lineWidth = 0.02; g.stroke();
    g.clip();
    // moon reflection + ripples
    g.globalCompositeOperation = 'lighter';
    radial(g, ox - 0.25, oy - 0.25, 0.4, [[0, 'rgba(150,180,255,0.35)'], [1, 'rgba(150,180,255,0)']]);
    g.strokeStyle = 'rgba(150,180,255,0.18)'; g.lineWidth = 0.01;
    for (let k = 1; k < 5; k++) { g.beginPath(); g.ellipse(ox - 0.25, oy - 0.25, k * 0.12, k * 0.08, 0, 0, TAU); g.stroke(); }
    g.restore();
    // reeds
    const rnd = mulberry32(88);
    for (let k = 0; k < 70; k++) {
      const a = rnd() * TAU, d = 0.72 + rnd() * 0.2;
      const x = ox + Math.cos(a) * d, y = oy + Math.sin(a) * d;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 0.08, y - 0.05 - rnd() * 0.05);
      g.strokeStyle = rnd() < 0.5 ? 'rgba(80,120,120,0.6)' : 'rgba(20,40,44,0.8)'; g.lineWidth = 0.01; g.stroke();
    }
  }
  // obelisk with its long moon shadow
  {
    const x = 0.5, y = 6.5;
    g.save(); g.globalAlpha = 0.45;
    g.beginPath(); g.moveTo(x - 0.12, y + 0.1); g.lineTo(x + 0.75, y + 0.75); g.lineTo(x + 0.1, y - 0.12); g.closePath();
    g.fillStyle = '#05051a'; g.fill(); g.restore();
    shadowed(g, S, () => g.rect(x - 0.17, y - 0.17, 0.34, 0.34), 0.06, 0.06);
    const faces: [string, number[]][] = [['#8a88b8', [-1, -1, 1, -1]], ['#2a2848', [1, -1, 1, 1]], ['#1a1830', [1, 1, -1, 1]], ['#5e5c8c', [-1, 1, -1, -1]]];
    for (const [c, [a, b, cc, d]] of faces) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + a * 0.17, y + b * 0.17); g.lineTo(x + cc * 0.17, y + d * 0.17); g.closePath(); g.fillStyle = c; g.fill(); }
    // bronze-capped pyramidion glint
    circle(g, x, y, 0.035); g.fillStyle = BRONZE[0]; g.fill();
    // stone base
    g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 0.01; g.strokeRect(x - 0.24, y - 0.24, 0.48, 0.48);
  }
  // scattered stones and a caravan's left-over jars
  amphora(g, S, 8.75, 7.75, 0.06); amphora(g, S, 8.55, 7.85, 0.05); amphora(g, S, 9.6, 6.3, 0.055, 0.8);
  amphora(g, S, 2.75, 12.3, 0.06, 1.1);
  const rnd = mulberry32(5150);
  for (let k = 0; k < 40; k++) {
    const x = rnd() * COLS, y = rnd() * ROWS;
    stone(g, S, x, y, 0.02 + rnd() * 0.03, k, '#5a5880');
  }
  // palms around the oasis and a few elsewhere
  tree(g, S, 2.55, 12.0, 0.5, 21, 'palm');
  tree(g, S, 0.35, 11.6, 0.55, 22, 'palm');
  tree(g, S, 2.4, 13.6, 0.45, 23, 'palm');
  tree(g, S, 0.5, 13.65, 0.5, 24, 'palm');
  tree(g, S, 9.35, 9.4, 0.5, 25, 'palm');
}

function dunesLandmarks(g: G, S: number, path: Path, phase: 'under' | 'over') {
  const gx = path.px[0], ex = path.px[path.n - 1];
  if (phase === 'under') {
    // temple pylon: two massive battered towers flanking the gate at the exit
    for (const s of [-1, 1]) {
      const cx = ex + s * 1.35, y0 = 12.95, w = 1.6, h = 0.95;
      const x0 = cx - w / 2;
      shadowed(g, S, () => g.rect(x0, y0, w, h), 0.2, 0.15, 0.9);
      // battered walls: the top is smaller than the base; we see the top and the sloping faces
      const inset = 0.12;
      const top = [x0 + inset, y0 + inset, w - inset * 2, h - inset * 2];
      const faceN = () => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + w, y0); g.lineTo(top[0] + top[2], top[1]); g.lineTo(top[0], top[1]); g.closePath(); };
      const faceW = () => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(top[0], top[1]); g.lineTo(top[0], top[1] + top[3]); g.lineTo(x0, y0 + h); g.closePath(); };
      const faceE = () => { g.beginPath(); g.moveTo(x0 + w, y0); g.lineTo(x0 + w, y0 + h); g.lineTo(top[0] + top[2], top[1] + top[3]); g.lineTo(top[0] + top[2], top[1]); g.closePath(); };
      const faceS = () => { g.beginPath(); g.moveTo(x0, y0 + h); g.lineTo(top[0], top[1] + top[3]); g.lineTo(top[0] + top[2], top[1] + top[3]); g.lineTo(x0 + w, y0 + h); g.closePath(); };
      faceN(); g.fillStyle = '#9a96c4'; g.fill();
      faceW(); g.fillStyle = '#7a76aa'; g.fill();
      faceE(); g.fillStyle = '#2a2848'; g.fill();
      faceS(); g.fillStyle = '#16142a'; g.fill();
      g.beginPath(); g.rect(top[0], top[1], top[2], top[3]);
      const gr = g.createLinearGradient(top[0], top[1], top[0] + top[2], top[1] + top[3]);
      gr.addColorStop(0, '#6a6896'); gr.addColorStop(1, '#3a3860'); g.fillStyle = gr; g.fill();
      // relief: a large carved figure panel on the top
      g.strokeStyle = 'rgba(20,18,40,0.55)'; g.lineWidth = 0.014; g.strokeRect(top[0] + 0.1, top[1] + 0.1, top[2] - 0.2, top[3] - 0.2);
      for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(top[0] + 0.18 + k * 0.22, top[1] + 0.2); g.lineTo(top[0] + 0.18 + k * 0.22, top[1] + top[3] - 0.2); g.stroke(); }
      // carved relief bands on the north face (glyph ticks)
      g.save(); faceN(); g.clip();
      g.strokeStyle = 'rgba(20,18,40,0.6)'; g.lineWidth = 0.012;
      for (let k = 0; k < 14; k++) { const xx = x0 + 0.12 + k * 0.1; g.beginPath(); g.moveTo(xx, y0 + 0.03); g.lineTo(xx + 0.02, y0 + 0.09); g.stroke(); }
      g.restore();
      // cornice
      g.strokeStyle = 'rgba(210,210,255,0.3)'; g.lineWidth = 0.02; g.strokeRect(top[0], top[1], top[2], top[3]);
    }
    // gate threshold + fire bowl on a plinth
    g.fillStyle = '#2a2846'; g.fillRect(ex - 0.55, 12.95, 1.1, 1.05);
    g.fillStyle = 'rgba(200,200,255,0.15)'; g.fillRect(ex - 0.55, 12.95, 1.1, 0.03);
    const ax = ex, ay = 13.45;
    shadowed(g, S, () => circle(g, ax, ay, 0.3), 0.08, 0.08);
    circle(g, ax, ay, 0.3); g.fillStyle = '#3e3c64'; g.fill();
    circle(g, ax, ay, 0.22); g.fillStyle = '#140c08'; g.fill(); circle(g, ax, ay, 0.22); bronzeStroke(g, 0.045);
    circle(g, ax, ay, 0.16); const cg = g.createRadialGradient(ax, ay, 0, ax, ay, 0.16); cg.addColorStop(0, '#ffcf80'); cg.addColorStop(0.5, '#c8501a'); cg.addColorStop(1, '#3a1206'); g.fillStyle = cg; g.fill();
    // flagpoles on the pylon front (cool white pennants)
    for (const s of [-1, 1]) { logEnd(g, S, ex + s * 0.68, 12.9, 0.035); }
    // canyon gap at the entrance: cliff masses on both sides of the track
    const cliff = (pts: [number, number][], seed: number) => {
      const poly = () => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
      shadowed(g, S, poly, 0.25, 0.2, 0.9);
      poly();
      const gr = g.createLinearGradient(pts[0][0], pts[0][1], pts[0][0] + 1.5, pts[0][1] + 2);
      gr.addColorStop(0, '#4a4874'); gr.addColorStop(1, '#16152a'); g.fillStyle = gr; g.fill();
      // strata and cracks
      g.save(); poly(); g.clip();
      const rnd = mulberry32(seed);
      for (let k = 0; k < 18; k++) {
        const x = pts[0][0] + rnd() * 3 - 1, y = -0.5 + rnd() * 2.5;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + 0.3 + rnd() * 0.4, y + 0.1 + rnd() * 0.15); g.lineTo(x + 0.5 + rnd() * 0.5, y + 0.05);
        g.strokeStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.4)' : 'rgba(180,180,255,0.12)'; g.lineWidth = 0.014; g.stroke();
      }
      for (let k = 0; k < 6; k++) stone(g, S, pts[0][0] + rnd() * 1.5, rnd() * 1.6, 0.08 + rnd() * 0.08, seed + k, '#4e4c7a');
      g.restore();
      poly(); g.strokeStyle = 'rgba(190,190,255,0.22)'; g.lineWidth = 0.02; g.stroke();
    };
    cliff([[-0.1, -0.1], [gx - 0.5, -0.1], [gx - 0.52, 0.45], [gx - 0.6, 0.95], [gx - 0.9, 1.35], [-0.1, 1.55]], 61);
    cliff([[gx + 0.5, -0.1], [gx + 2.6, -0.1], [gx + 2.3, 0.4], [gx + 1.6, 0.75], [gx + 0.75, 1.1], [gx + 0.55, 0.6]], 62);
  } else {
    // overhanging cliff lips and boulders at the gap (over the swarm)
    stone(g, S, gx - 0.48, 0.15, 0.16, 71, '#4a4874');
    stone(g, S, gx + 0.5, 0.05, 0.18, 72, '#4a4874');
    brazier(g, S, gx - 0.62, 0.95, 0.06); brazier(g, S, gx + 0.68, 0.85, 0.06);
  }
}

// ---------------------------------------------------------------- board

export interface BoardOpts { biome: Biome; S?: number; scene?: boolean }

export function paintBoard(canvas: HTMLCanvasElement, o: BoardOpts) {
  const S = o.S ?? 78;
  const W = COLS * S, H = ROWS * S;
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d')!;
  const path = buildPath();
  const dunes = o.biome === 'dunes';
  g.drawImage(baseTexture(o.biome, W, H, S, 0, 0), 0, 0);
  g.setTransform(S, 0, 0, S, 0, 0);
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (dunes) dunesDecor(g, S); else greenwoodDecor(g, S, path);
  paintRoad(g, S, path, o.biome, W, H);
  if (dunes) dunesLandmarks(g, S, path, 'under'); else greenwoodLandmarks(g, S, path, 'under');
  // ambient: cool moon wash from the top-left, vignette
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = dunes ? '#b0b0dc' : '#9496d8'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'soft-light';
  const mg = g.createLinearGradient(0, 0, W, H);
  mg.addColorStop(0, dunes ? 'rgba(150,160,255,0.45)' : 'rgba(130,135,255,0.32)'); mg.addColorStop(1, 'rgba(0,0,30,0.25)');
  g.fillStyle = mg; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  const vg = g.createRadialGradient(W * 0.5, H * 0.45, W * 0.35, W * 0.5, H * 0.5, Math.hypot(W, H) * 0.6);
  vg.addColorStop(0, 'rgba(4,4,14,0)'); vg.addColorStop(1, 'rgba(4,4,14,0.45)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  g.restore();
  if (o.scene === false) return;
  paintScene(g, S, path, o.biome);
}

function paintScene(g: G, S: number, path: Path, biome: Biome) {
  const dunes = biome === 'dunes';
  const ex = path.px[path.n - 1], gx = path.px[0];
  // warm light pools: defended fire (big), entrance glow, braziers (small)
  light(g, ex, 13.45, 2.4, '#FF8A3A', 0.75);
  light(g, gx, 0.3, 1.7, '#FF9F43', 0.7);
  const braz: [number, number, number][] = dunes
    ? [[gx - 0.62, 0.95, 0.06], [gx + 0.68, 0.85, 0.06]]
    : [[3.6, 12.75, 0.09], [5.4, 12.75, 0.09], [gx - 0.66, 0.95, 0.06], [gx + 0.66, 0.95, 0.06]];
  for (const [x, y] of braz) light(g, x, y, 1.0, '#FF8A3A', 0.45);
  if (!dunes) light(g, 8.05, 0.9, 0.7, '#FF8A3A', 0.3); // house hatch
  // cool moonlight catch on the oasis / well
  if (dunes) light(g, 1.2, 12.5, 1.3, '#6a8cff', 0.25);

  // towers
  g.setTransform(1, 0, 0, 1, 0, 0);
  for (const [role, c, r, a] of LAYOUT) paintTower(g, role, c + 0.5, r + 0.5, S, { angle: a });
  g.setTransform(S, 0, 0, S, 0, 0);

  // ---- swarm ----
  const pt = { x: 0, y: 0, hx: 0, hy: 0 };
  const rnd = mulberry32(dunes ? 2024 : 1984);
  // boss on the middle lane (row 5), heading west
  let bossD = 0;
  { let best = 1e9; for (let i = 0; i < path.n; i++) { const dd = Math.hypot(path.px[i] - 4.6, path.py[i] - 5.5); if (dd < best) { best = dd; bossD = i * 0.05; } } }
  type E = { x: number; y: number; hx: number; hy: number; r: number; col: string; kind: 'mite' | 'swarm' | 'runner' | 'brute'; shield: boolean; slowed: boolean };
  const es: E[] = [];
  const clumps = [1.2, 3.2, 5.6, 7.8, 9.6, 13.0, 15.6, 19.5, 22.0, 24.6, 27.4, 29.8, 32.5, 35.6, 37.8];
  for (const c of clumps) {
    const n = 5 + Math.floor(rnd() * 8);
    for (let k = 0; k < n; k++) {
      const d = c + (rnd() - 0.5) * 1.6;
      if (Math.abs(d - bossD) < 1.0 || d < 0 || d > path.len - 1.5) continue;
      const off = (rnd() - 0.5) * 0.62;
      path.at(d, off, pt);
      const q = rnd();
      let kind: E['kind'] = 'mite', r = 0.13, col = EMBER.mite;
      if (q < 0.3) { kind = 'swarm'; r = 0.085; col = EMBER.swarm; }
      else if (q < 0.4) { kind = 'runner'; r = 0.12; col = EMBER.runner; }
      else if (q < 0.45) { kind = 'brute'; r = 0.22; col = EMBER.brute; }
      const shield = kind === 'mite' && rnd() < 0.18;
      es.push({ x: pt.x, y: pt.y, hx: pt.hx, hy: pt.hy, r, col, kind, shield, slowed: false });
    }
  }
  // the net landed on a clump near (6.5, 2.5): those are slowed
  for (const e of es) if (Math.hypot(e.x - 6.4, e.y - 2.5) < 0.55) e.slowed = true;
  // additive halos
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const e of es) emberHalo(g, e.x, e.y, e.r, e.col, e.kind === 'brute' ? 0.5 : 0.36);
  for (const e of es) if (e.kind === 'runner') {
    g.beginPath(); g.moveTo(e.x, e.y); g.lineTo(e.x - e.hx * 0.45, e.y - e.hy * 0.45);
    const gr = g.createLinearGradient(e.x, e.y, e.x - e.hx * 0.45, e.y - e.hy * 0.45);
    gr.addColorStop(0, rgba(e.col, 0.6)); gr.addColorStop(1, rgba(e.col, 0));
    g.strokeStyle = gr; g.lineWidth = 0.1; g.stroke();
  }
  g.restore();
  for (const e of es) {
    emberBody(g, S, e.x, e.y, e.r, e.col, e.kind, e.hx, e.hy);
    if (e.shield) emberShield(g, S, e.x, e.y, e.r, e.hx, e.hy);
    if (e.slowed) { circle(g, e.x, e.y, e.r * 1.1); g.fillStyle = 'rgba(160,230,255,0.4)'; g.fill(); }
  }
  // boss
  path.at(bossD, 0, pt);
  g.setTransform(1, 0, 0, 1, 0, 0);
  paintBoss(g, pt.x, pt.y, S, { angle: Math.atan2(pt.hy, pt.hx), hp: 0.68 });
  g.setTransform(S, 0, 0, S, 0, 0);

  // ---- landmarks over the swarm ----
  if (dunes) dunesLandmarks(g, S, path, 'over'); else greenwoodLandmarks(g, S, path, 'over');

  // ---- frozen attacks ----
  // arrows from the archer at (2,3) up toward the clump on row 2, and from (6,7) to row 8
  const arrow = (x0: number, y0: number, x1: number, y1: number, col: string) => {
    const a = Math.atan2(y1 - y0, x1 - x0);
    g.save(); g.globalCompositeOperation = 'lighter';
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1);
    const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, rgba(col, 0)); gr.addColorStop(1, rgba(col, 0.55));
    g.strokeStyle = gr; g.lineWidth = 0.035; g.stroke();
    g.restore();
    g.save(); g.translate(x1, y1); g.rotate(a);
    g.beginPath(); g.moveTo(-0.2, 0); g.lineTo(0, 0); g.strokeStyle = '#1a1410'; g.lineWidth = 0.018; g.stroke();
    g.beginPath(); g.moveTo(0.05, 0); g.lineTo(-0.005, -0.02); g.lineTo(-0.005, 0.02); g.closePath(); g.fillStyle = BRONZE[0]; g.fill();
    g.beginPath(); g.moveTo(-0.2, -0.025); g.lineTo(-0.14, 0); g.lineTo(-0.2, 0.025); g.strokeStyle = col; g.lineWidth = 0.016; g.stroke();
    g.restore();
    hot(g, x1 + Math.cos(a) * 0.02, y1 + Math.sin(a) * 0.02, 0.06, col, 0.6);
  };
  arrow(2.45, 3.3, 2.15, 2.7, ROLE_COLOR.shooter);
  arrow(2.55, 3.35, 3.3, 2.65, ROLE_COLOR.shooter);
  arrow(6.6, 7.6, 7.2, 8.35, ROLE_COLOR.shooter);
  arrow(2.6, 10.6, 3.05, 11.45, ROLE_COLOR.shooter);
  // net thrown from (6,3), spread over a clump on row 2
  {
    const nx = 6.4, ny = 2.5, nr = 0.42;
    const col = ROLE_COLOR.snare;
    g.save();
    circle(g, nx, ny, nr); g.fillStyle = rgba(col, 0.08); g.fill();
    circle(g, nx, ny, nr); g.clip();
    g.beginPath();
    for (let k = -8; k <= 8; k++) { g.moveTo(nx + k * 0.07 - nr, ny - nr); g.lineTo(nx + k * 0.07 + nr, ny + nr); g.moveTo(nx + k * 0.07 + nr, ny - nr); g.lineTo(nx + k * 0.07 - nr, ny + nr); }
    glowLine(g, S, col, 0.009, 0.06, 0.8);
    g.restore();
    blob(g, nx, ny, nr, 7, 0.08); glowLine(g, S, col, 0.014, 0.1);
    for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU; stone(g, S, nx + Math.cos(a) * nr, ny + Math.sin(a) * nr, 0.028, k, '#9a9cb0'); }
    // the rope back to the thrower
    g.beginPath(); g.moveTo(6.5, 3.3); g.quadraticCurveTo(6.7, 3.05, nx + 0.15, ny + 0.38); g.strokeStyle = rgba(col, 0.5); g.lineWidth = 0.01; g.stroke();
  }
  // catapult boulder in flight from (4,3) over row 5, its shadow on the road below, and an impact
  {
    const bx = 4.55, by = 4.55;
    g.save(); g.globalAlpha = 0.5; g.beginPath(); g.ellipse(bx + 0.25, by + 0.55, 0.11, 0.07, 0, 0, TAU); g.fillStyle = '#000'; g.fill(); g.restore();
    g.save(); g.globalCompositeOperation = 'lighter';
    g.beginPath(); g.moveTo(4.5, 3.4); g.quadraticCurveTo(4.45, 3.95, bx, by);
    g.strokeStyle = rgba(ROLE_COLOR.bombard, 0.35); g.lineWidth = 0.08; g.stroke();
    g.restore();
    blob(g, bx, by, 0.11, 9, 0.2);
    const gr = g.createRadialGradient(bx - 0.04, by - 0.04, 0, bx, by, 0.13);
    gr.addColorStop(0, '#b8bccc'); gr.addColorStop(0.5, '#5e6274'); gr.addColorStop(1, '#1a1c28'); g.fillStyle = gr; g.fill();
    blob(g, bx, by, 0.11, 9, 0.2); glowLine(g, S, ROLE_COLOR.bombard, 0.012, 0.1, 0.8);
    // impact from the catapult at (3,9) on row 8
    const ix = 3.0, iy = 8.5;
    g.save(); g.globalCompositeOperation = 'lighter';
    radial(g, ix, iy, 0.9, [[0, rgba(ROLE_COLOR.bombard, 0.4)], [0.5, rgba(ROLE_COLOR.bombard, 0.12)], [1, rgba(ROLE_COLOR.bombard, 0)]]);
    g.restore();
    circle(g, ix, iy, 0.62); glowLine(g, S, ROLE_COLOR.bombard, 0.03, 0.12, 0.85);
    circle(g, ix, iy, 0.4); glowLine(g, S, mix(ROLE_COLOR.bombard, '#fff', 0.4), 0.012, 0.06, 0.6);
    const drnd = mulberry32(17);
    for (let k = 0; k < 14; k++) {
      const a = drnd() * TAU, d = 0.15 + drnd() * 0.4;
      stone(g, S, ix + Math.cos(a) * d, iy + Math.sin(a) * d, 0.02 + drnd() * 0.025, k + 50, '#6a6e84');
    }
    // dust puffs
    for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU + 0.3; blob(g, ix + Math.cos(a) * 0.32, iy + Math.sin(a) * 0.32, 0.13, k, 0.3); g.fillStyle = dunes ? 'rgba(120,120,180,0.18)' : 'rgba(130,130,160,0.16)'; g.fill(); }
  }
  // ballista bolts: (6,9) pierces a line along row 8; (3,6) bolt hits the elephant
  {
    const col = ROLE_COLOR.marksman;
    const bolt = (x0: number, y0: number, x1: number, y1: number) => {
      g.save(); g.globalCompositeOperation = 'lighter';
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1);
      const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, rgba(col, 0)); gr.addColorStop(0.7, rgba(col, 0.5)); gr.addColorStop(1, rgba(col, 0.9));
      g.strokeStyle = gr; g.lineWidth = 0.07; g.stroke();
      g.lineWidth = 0.02; g.strokeStyle = 'rgba(230,255,248,0.7)'; g.stroke();
      g.restore();
      const a = Math.atan2(y1 - y0, x1 - x0);
      g.save(); g.translate(x1, y1); g.rotate(a);
      g.beginPath(); g.moveTo(-0.42, 0); g.lineTo(0, 0); g.strokeStyle = '#1a1410'; g.lineWidth = 0.03; g.stroke();
      g.beginPath(); g.moveTo(0.1, 0); g.lineTo(-0.02, -0.04); g.lineTo(-0.02, 0.04); g.closePath(); glowFill(g, S, col, 0.12);
      g.restore();
      hot(g, x1, y1, 0.14, col, 0.8);
    };
    bolt(6.55, 9.2, 6.75, 8.2);
    g.save(); g.globalCompositeOperation = 'lighter';
    g.beginPath(); g.moveTo(6.75, 8.5); g.lineTo(2.2, 8.5);
    const gr = g.createLinearGradient(6.75, 8.5, 2.2, 8.5); gr.addColorStop(0, rgba(col, 0.75)); gr.addColorStop(1, rgba(col, 0));
    g.strokeStyle = gr; g.lineWidth = 0.05; g.stroke(); g.restore();
    bolt(3.62, 6.15, 4.15, 5.72);
  }
  // war drums: shock rings around (5,6)
  {
    const col = ROLE_COLOR.rally;
    for (const [r, a] of [[0.75, 0.6], [1.25, 0.35], [1.7, 0.18]] as [number, number][]) { circle(g, 5.5, 6.5, r); glowLine(g, S, col, 0.02, 0.1, a); }
    // boosted neighbours get a small white chevron mark
    for (const [c, rr] of [[6, 7], [3, 6]] as [number, number][]) {
      const x = c + 0.5, y = rr + 0.1;
      g.beginPath(); g.moveTo(x - 0.07, y + 0.04); g.lineTo(x, y - 0.03); g.lineTo(x + 0.07, y + 0.04);
      glowLine(g, S, col, 0.02, 0.08);
    }
  }
  // trading post: coins rising
  {
    const col = ROLE_COLOR.treasury;
    for (const [dx, dy, s] of [[-0.15, -0.55, 1], [0.08, -0.75, 0.7], [0.2, -0.45, 0.85]]) {
      const x = 9.5 + dx, y = 7.5 + dy;
      g.beginPath(); g.ellipse(x, y, 0.06 * s, 0.035 * s, 0, 0, TAU); glowFill(g, S, col, 0.1);
      hot(g, x, y, 0.1 * s, col, 0.6);
    }
  }
  // flames on top of everything
  flame(g, ex, 13.45, 0.17, 1);
  for (const [x, y, r] of braz) flame(g, x, y, r, 0.85);
  // a tiny spark of warmth in the house hatch
  if (!dunes) flame(g, 8.05, 0.9, 0.05, 0.6);
}

// ---------------------------------------------------------------- portraits

// Tower portrait: 320x320, ~4x in-game size, on a patch of the age's ground.
export function paintTowerPortrait(canvas: HTMLCanvasElement, role: Role, biome: Biome = 'greenwood', size = 320) {
  const S = size / 1.62; // ~1.6 tiles across: tower about 4x in-game size
  canvas.width = size; canvas.height = size;
  const g = canvas.getContext('2d')!;
  const ox = 3.5 - 0.81, oy = 6.5 - 0.81; // world area of a field tile (3,6)
  g.drawImage(baseTexture(biome, size, size, S, ox, oy), 0, 0);
  g.setTransform(S, 0, 0, S, -ox * S, -oy * S);
  if (biome === 'greenwood') field(g, S, ox - 0.5, oy - 0.5, 3.2, 3.2, role === 'treasury' ? 0 : 0.0, 4, 'furrow');
  // a plot stake at each visible corner
  for (const [cx, cy] of [[3, 6], [4, 6], [3, 7], [4, 7]]) { circle(g, cx + 0.012, cy + 0.018, 0.022); g.fillStyle = 'rgba(0,0,0,0.6)'; g.fill(); circle(g, cx, cy, 0.018); g.fillStyle = 'rgba(120,120,150,0.55)'; g.fill(); }
  g.setTransform(1, 0, 0, 1, 0, 0);
  ambient(g, size, size, biome);
  const angle: Record<Role, number> = { shooter: -0.6, bombard: -0.75, snare: 0.2, treasury: 0, marksman: -0.7, rally: 0 };
  paintTower(g, role, 0.81, 0.81, S, { angle: angle[role] });
}

export function paintBossPortrait(canvas: HTMLCanvasElement, biome: Biome = 'greenwood', size = 320) {
  const S = size / 2.0;
  canvas.width = size; canvas.height = size;
  const g = canvas.getContext('2d')!;
  g.drawImage(baseTexture(biome, size, size, S, 0, 0), 0, 0);
  g.setTransform(S, 0, 0, S, 0, 0);
  g.lineCap = 'round'; g.lineJoin = 'round';
  paintRoad(g, S, linePath(-0.3, 1.05, 2.4, 1.05), biome, size, size);
  g.setTransform(1, 0, 0, 1, 0, 0);
  ambient(g, size, size, biome);
  // a few embers following the elephant
  g.setTransform(S, 0, 0, S, 0, 0);
  const pts: [number, number][] = [[0.1, 0.86], [0.18, 1.24], [0.05, 1.06], [0.3, 1.02]];
  g.save(); g.globalCompositeOperation = 'lighter'; for (const [x, y] of pts) emberHalo(g, x, y, 0.13, EMBER.mite, 0.4); g.restore();
  for (const [x, y] of pts) emberBody(g, S, x, y, 0.13, EMBER.mite, 'mite');
  emberShield(g, S, 0.2, 1.25, 0.13, 1, 0);
  g.setTransform(1, 0, 0, 1, 0, 0);
  paintBoss(g, 1.08, 1.05, S, { angle: -0.02, hp: 0.68 });
}

function ambient(g: G, W: number, H: number, biome: Biome) {
  g.save();
  g.globalCompositeOperation = 'soft-light';
  const mg = g.createLinearGradient(0, 0, W, H);
  mg.addColorStop(0, biome === 'dunes' ? 'rgba(150,160,255,0.55)' : 'rgba(120,130,255,0.5)'); mg.addColorStop(1, 'rgba(0,0,30,0.6)');
  g.fillStyle = mg; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  const vg = g.createRadialGradient(W / 2, H / 2, W * 0.3, W / 2, H / 2, W * 0.75);
  vg.addColorStop(0, 'rgba(4,4,14,0)'); vg.addColorStop(1, 'rgba(4,4,14,0.55)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  g.restore();
}

// In-game-size check strip: the six towers at a given tile size on the board ground.
export function paintLineup(canvas: HTMLCanvasElement, tile: number, biome: Biome = 'greenwood') {
  const W = tile * 6.4, H = tile * 1.4;
  canvas.width = Math.ceil(W); canvas.height = Math.ceil(H);
  const g = canvas.getContext('2d')!;
  g.drawImage(baseTexture(biome, canvas.width, canvas.height, tile, 2, 6), 0, 0);
  ambient(g, canvas.width, canvas.height, biome);
  ROLES.forEach((r, i) => paintTower(g, r, 0.7 + i * 1.0, 0.7, tile, { angle: -0.6 }));
}

