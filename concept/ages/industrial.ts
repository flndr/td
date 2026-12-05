// Industrial Age (c. 1880) concept art: the factory-district board, the eight tower forms and the
// Ironclad Locomotive boss. Everything is drawn once with plain 2D canvas calls, using the same
// bake-time techniques as src/sprites.ts and src/render.ts: an unlit albedo pass multiplied by a
// light map (cool ambient + gaslight + furnace + tower pools), bevelled dark bodies with lit edges,
// role-colour glows added with 'lighter', and the warm ember swarm drawn last so it stays the
// brightest warm thing on the board.
import { buildPath } from '../../src/path';
import { COLS, ROWS } from '../../src/config';
import { mulberry32, rgba, mix, makeCanvas, TAU } from '../../src/sprites';
import type { Path, PathPoint } from '../../src/types';

export type Role = 'shooter' | 'bombard' | 'snare' | 'treasury' | 'marksman' | 'rally' | 'plague' | 'storm';
export const ROLES: Role[] = ['shooter', 'bombard', 'snare', 'treasury', 'marksman', 'rally', 'plague', 'storm'];
export const ROLE_COLOR: Record<Role, string> = {
  shooter: '#29E0FF', bombard: '#5B8CFF', snare: '#A8E6FF', storm: '#B38CFF',
  marksman: '#3DFFC8', plague: '#9BFF3D', rally: '#E8F0FF', treasury: '#FFD23F',
};
export const ROLE_NAME: Record<Role, string> = {
  shooter: 'Gatling Gun', bombard: 'Field Cannon', snare: 'Barbed-Wire Post', treasury: 'Factory',
  marksman: 'Sharpshooter', rally: 'Signal Tower', plague: 'Chem Works', storm: 'Tesla Coil',
};
export const TILE = 78;
// Standard placements from AGES.md (column, row).
export const PLACEMENTS: [Role, number, number][] = [
  ['shooter', 2, 3], ['shooter', 6, 7], ['bombard', 4, 3], ['bombard', 3, 9], ['snare', 6, 3], ['snare', 5, 10],
  ['treasury', 9, 7], ['marksman', 3, 6], ['rally', 5, 6], ['plague', 6, 9], ['storm', 2, 10],
];

type G = CanvasRenderingContext2D;
let PX = TILE; // device px per tile of the current paint (shadowBlur and shadow offsets ignore transforms)

// ---------- palette ----------
const IRON = ['#5e6a74', '#232b33', '#080a0d'];
const IRON_D = ['#3c4650', '#161c22', '#050608'];
const BRASS = ['#e2c070', '#7c5c28', '#24180a'];
const COPPER = ['#e8986a', '#7a3a22', '#200d07'];
const BRICK = ['#8a5040', '#4a2a22', '#1c0f0c'];
const WOOD = ['#7a5a3e', '#3c2a1c', '#140d08'];
const GAS = '#C8FFB4'; // pale green gaslight
const FURNACE = '#FF9A3C';
const enamel = (c: string) => [mix(c, '#ffffff', 0.05), mix(c, '#05070c', 0.55), mix(c, '#05070c', 0.88)];

// ---------- primitives ----------
function circ(g: G, x: number, y: number, r: number) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
function rrect(g: G, x: number, y: number, w: number, h: number, r: number) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function ngon(g: G, n: number, r: number, rot = 0, x = 0, y = 0) {
  g.beginPath();
  for (let i = 0; i < n; i++) { const a = rot + (i * TAU) / n; const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
  g.closePath();
}
function gearPath(g: G, x: number, y: number, r: number, teeth: number, depth: number, rot = 0) {
  g.beginPath();
  const N = teeth * 4;
  for (let i = 0; i <= N; i++) {
    const a = rot + (i * TAU) / N;
    const k = i % 4;
    const rr = k === 0 || k === 1 ? r : r - depth;
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (i) g.lineTo(px, py); else g.moveTo(px, py);
  }
  g.closePath();
}
// World light comes from the top-left; returns that direction in the current local frame.
function lightVec(g: G): [number, number] {
  const inv = g.getTransform().inverse();
  const a = inv.transformPoint(new DOMPoint(0, 0));
  const b = inv.transformPoint(new DOMPoint(-1, -1));
  const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
  return [dx / l, dy / l];
}
function dropShadow(g: G, shape: () => void, h: number, a = 0.75) {
  g.save();
  g.shadowColor = `rgba(0,0,0,${a})`;
  g.shadowBlur = (0.03 + h * 0.6) * PX;
  g.shadowOffsetX = h * 0.55 * PX;
  g.shadowOffsetY = h * 0.9 * PX;
  shape(); g.fillStyle = '#000'; g.fill();
  g.restore();
}
interface BodyOpt { mat?: string[]; h?: number; cx?: number; cy?: number; ext?: number; edge?: string; edgeW?: number; glow?: number; bevel?: number }
// A solid part: cast shadow, material gradient lit from the top-left, inner bevel, optional glowing edge.
function body(g: G, shape: () => void, o: BodyOpt = {}) {
  const mat = o.mat ?? IRON, h = o.h ?? 0.05, cx = o.cx ?? 0, cy = o.cy ?? 0, ext = o.ext ?? 0.4;
  if (h > 0) dropShadow(g, shape, h);
  const [lx, ly] = lightVec(g);
  const gr = g.createLinearGradient(cx + lx * ext, cy + ly * ext, cx - lx * ext, cy - ly * ext);
  gr.addColorStop(0, mat[0]); gr.addColorStop(0.5, mat[1]); gr.addColorStop(1, mat[2]);
  shape(); g.fillStyle = gr; g.fill();
  const bw = o.bevel ?? 0.022;
  if (bw > 0) {
    g.save();
    shape(); g.clip();
    g.lineWidth = bw * 1.6;
    g.translate(-lx * bw, -ly * bw);
    shape(); g.strokeStyle = 'rgba(235,240,230,0.22)'; g.stroke();
    g.translate(lx * bw * 2, ly * bw * 2);
    shape(); g.strokeStyle = 'rgba(0,0,0,0.6)'; g.stroke();
    g.restore();
  }
  if (o.edge) edgeGlow(g, shape, o.edge, o.edgeW ?? 0.02, o.glow ?? 0.1);
}
function edgeGlow(g: G, shape: () => void, col: string, w: number, blur = 0.1) {
  g.save();
  g.shadowColor = col; g.shadowBlur = blur * PX;
  shape(); g.strokeStyle = col; g.lineWidth = w; g.stroke();
  g.shadowBlur = 0;
  shape(); g.strokeStyle = rgba(mix(col, '#ffffff', 0.65), 0.85); g.lineWidth = w * 0.35; g.stroke();
  g.restore();
}
function rivet(g: G, x: number, y: number, r = 0.016, brass = false) {
  const [lx, ly] = lightVec(g);
  const gr = g.createRadialGradient(x + lx * r * 0.45, y + ly * r * 0.45, 0, x, y, r);
  gr.addColorStop(0, brass ? '#ffe7a8' : '#b4c0cc'); gr.addColorStop(1, brass ? '#3a2a10' : '#10141a');
  circ(g, x, y, r); g.fillStyle = gr; g.fill();
}
function sphere(g: G, x: number, y: number, r: number, mat: string[]) {
  const [lx, ly] = lightVec(g);
  const gr = g.createRadialGradient(x + lx * r * 0.45, y + ly * r * 0.45, r * 0.05, x, y, r);
  gr.addColorStop(0, mat[0]); gr.addColorStop(0.55, mat[1]); gr.addColorStop(1, mat[2]);
  circ(g, x, y, r); g.fillStyle = gr; g.fill();
}
// Additive radial light.
function glowAt(g: G, x: number, y: number, r: number, col: string, a = 1, core = 0.9) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, rgba(col, core * a)); gr.addColorStop(0.3, rgba(col, 0.42 * a)); gr.addColorStop(0.65, rgba(col, 0.12 * a)); gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  g.restore();
}
// Glowing glass lens / lamp.
function lens(g: G, x: number, y: number, r: number, col: string, hot = 1) {
  circ(g, x, y, r * 1.35); g.fillStyle = '#07090c'; g.fill();
  const gr = g.createRadialGradient(x - r * 0.25, y - r * 0.25, 0, x, y, r);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, mix(col, '#ffffff', 0.5)); gr.addColorStop(1, mix(col, '#000000', 0.25));
  g.save(); g.shadowColor = col; g.shadowBlur = 0.12 * PX;
  circ(g, x, y, r); g.fillStyle = gr; g.fill(); g.restore();
  glowAt(g, x, y, r * 4, col, 0.55 * hot);
}
function cylX(g: G, x0: number, x1: number, hw: number, mat: string[], h = 0.06, r = 0.02) {
  // horizontal cylinder along local x with lengthwise shading
  dropShadow(g, () => rrect(g, x0, -hw, x1 - x0, hw * 2, r), h);
  const [, ly] = lightVec(g);
  const s = ly <= 0 ? 1 : -1; // which side faces the light
  const gr = g.createLinearGradient(0, -hw * s, 0, hw * s);
  gr.addColorStop(0, mat[2]); gr.addColorStop(0.22, mat[0]); gr.addColorStop(0.5, mat[1]); gr.addColorStop(1, mat[2]);
  rrect(g, x0, -hw, x1 - x0, hw * 2, r); g.fillStyle = gr; g.fill();
}
function bolt(g: G, pts: [number, number][], col: string, w: number, seed: number, jag = 0.06) {
  const rnd = mulberry32(seed);
  g.beginPath();
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const n = Math.max(3, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.08));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const j = k === 0 || k === n ? 0 : (rnd() - 0.5) * jag * 2;
      const nx = -(by - ay), ny = bx - ax, l = Math.hypot(nx, ny) || 1;
      const x = ax + (bx - ax) * t + (nx / l) * j, y = ay + (by - ay) * t + (ny / l) * j;
      if (i === 0 && k === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
  }
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.shadowColor = col; g.shadowBlur = 0.18 * PX;
  g.strokeStyle = rgba(col, 0.75); g.lineWidth = w * 2.4; g.stroke();
  g.shadowBlur = 0.05 * PX;
  g.strokeStyle = rgba(mix(col, '#ffffff', 0.75), 1); g.lineWidth = w; g.stroke();
  g.restore();
}
function smokePuff(g: G, x: number, y: number, r: number, a: number, col = '#9aa8a8') {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, rgba(col, a)); gr.addColorStop(0.55, rgba(col, a * 0.5)); gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
}

// ---------- towers (origin at the tile centre, units in tiles, forward is +x before `aim`) ----------

function roleRing(g: G, col: string, r = 0.47) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  const gr = g.createRadialGradient(0, 0, r * 0.55, 0, 0, r * 1.08);
  gr.addColorStop(0, rgba(col, 0)); gr.addColorStop(0.8, rgba(col, 0.1)); gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr; circ(g, 0, 0, r * 1.08); g.fill();
  g.shadowColor = col; g.shadowBlur = 0.12 * PX;
  circ(g, 0, 0, r); g.strokeStyle = rgba(col, 0.34); g.lineWidth = 0.018; g.stroke();
  g.restore();
}

function wheel(g: G, cx: number, cy: number, len: number, w: number, side: number) {
  // spoked carriage wheel seen from straight above: rim with tread, hub cap pointing outwards
  const sh = () => rrect(g, cx - len / 2, cy - w / 2, len, w, w * 0.45);
  body(g, sh, { mat: WOOD, h: 0.07, ext: len / 2, cx, cy, bevel: 0.012 });
  g.save(); sh(); g.clip();
  g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 0.008;
  for (let k = 1; k < 9; k++) { const x = cx - len / 2 + (k * len) / 9; g.beginPath(); g.moveTo(x, cy - w / 2); g.lineTo(x, cy + w / 2); g.stroke(); }
  g.fillStyle = 'rgba(10,12,14,0.85)'; g.fillRect(cx - len / 2, cy - w / 2, len, w * 0.22); g.fillRect(cx - len / 2, cy + w * 0.28, len, w * 0.22);
  g.restore();
  body(g, () => rrect(g, cx - w * 0.42, cy + side * w * 0.3 - w * 0.3, w * 0.84, w * 0.6, 0.012), { mat: BRASS, h: 0.03, ext: w * 0.5, cx, cy: cy + side * w * 0.3, bevel: 0.006 });
}

function gatling(g: G, col: string, aim: number, fire: boolean) {
  const base = () => circ(g, 0, 0, 0.4);
  body(g, base, { mat: IRON_D, h: 0.03, edge: col, edgeW: 0.022, glow: 0.12 });
  circ(g, 0, 0, 0.3); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.012; g.stroke();
  for (let i = 0; i < 12; i++) { const a = (i * TAU) / 12 + 0.26; rivet(g, Math.cos(a) * 0.35, Math.sin(a) * 0.35, 0.014); }
  g.save(); g.rotate(aim);
  // trail and spade
  body(g, () => { g.beginPath(); g.moveTo(-0.02, -0.065); g.lineTo(-0.42, -0.03); g.lineTo(-0.47, 0); g.lineTo(-0.42, 0.03); g.lineTo(-0.02, 0.065); g.closePath(); }, { mat: WOOD, h: 0.04, ext: 0.3, cx: -0.2 });
  body(g, () => rrect(g, -0.06, -0.3, 0.06, 0.6, 0.02), { mat: IRON, h: 0.05, ext: 0.3 });
  wheel(g, -0.03, -0.29, 0.3, 0.07, -1);
  wheel(g, -0.03, 0.29, 0.3, 0.07, 1);
  // curved gun shield with an enamel stripe
  const shield = () => { g.beginPath(); g.arc(-0.42, 0, 0.55, -0.55, 0.55); g.arc(-0.42, 0, 0.47, 0.55, -0.55, true); g.closePath(); };
  body(g, shield, { mat: enamel(col), h: 0.12, ext: 0.25, cx: 0.08, bevel: 0.01, edge: col, edgeW: 0.014, glow: 0.12 });
  for (const a of [-0.45, -0.25, 0.25, 0.45]) rivet(g, -0.42 + Math.cos(a) * 0.51, Math.sin(a) * 0.51, 0.011);
  // breech casing
  body(g, () => rrect(g, -0.21, -0.1, 0.27, 0.2, 0.04), { mat: BRASS, h: 0.09, ext: 0.16, cx: -0.08 });
  // six-barrel cluster: three tubes visible from above, two clamp bands, muzzle collar
  rrect(g, 0.03, -0.075, 0.55, 0.15, 0.02); g.fillStyle = '#05070a'; g.fill();
  for (const y of [-0.052, 0.052, 0]) { g.save(); g.translate(0, y); cylX(g, 0.03, 0.6, y === 0 ? 0.026 : 0.022, ['#c0d0da', '#3a4650', '#07090b'], 0.09, 0.012); g.restore(); }
  for (const x of [0.2, 0.42]) body(g, () => rrect(g, x, -0.088, 0.035, 0.176, 0.012), { mat: BRASS, h: 0.02, ext: 0.09, cx: x, bevel: 0.006 });
  body(g, () => rrect(g, 0.55, -0.085, 0.04, 0.17, 0.015), { mat: BRASS, h: 0.02, ext: 0.09, cx: 0.57, bevel: 0.006 });
  for (const y of [-0.05, 0, 0.05]) lens(g, 0.6, y, 0.016, col, fire ? 1 : 0.5);
  // hopper (feed magazine) standing on the breech, enamelled
  body(g, () => rrect(g, -0.17, -0.07, 0.14, 0.14, 0.02), { mat: enamel(col), h: 0.16, ext: 0.1, cx: -0.1, edge: col, edgeW: 0.01, glow: 0.06 });
  for (let k = 0; k < 4; k++) { g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(-0.15, -0.05 + k * 0.03, 0.1, 0.012); }
  // crank handle
  g.beginPath(); g.moveTo(-0.08, 0.1); g.lineTo(-0.08, 0.18); g.lineTo(-0.14, 0.2); g.strokeStyle = '#1a1f24'; g.lineWidth = 0.028; g.stroke();
  g.strokeStyle = '#8a96a0'; g.lineWidth = 0.012; g.stroke();
  sphere(g, -0.14, 0.2, 0.024, BRASS);
  if (fire) {
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 5; k++) {
      const a = (k - 2) * 0.32; g.beginPath(); g.moveTo(0.62, 0); g.lineTo(0.62 + Math.cos(a) * (k === 2 ? 0.22 : 0.12), Math.sin(a) * (k === 2 ? 0.22 : 0.12));
      g.strokeStyle = rgba(mix(col, '#ffffff', 0.6), 0.9); g.lineWidth = 0.022; g.shadowColor = col; g.shadowBlur = 0.15 * PX; g.stroke();
    }
    g.restore();
    glowAt(g, 0.64, 0, 0.3, col, 0.9);
  }
  g.restore();
}

function cannon(g: G, col: string, aim: number, fire: boolean) {
  const base = () => ngon(g, 8, 0.43, Math.PI / 8);
  body(g, base, { mat: IRON_D, h: 0.03, edge: col, edgeW: 0.022, glow: 0.12 });
  ngon(g, 8, 0.36, Math.PI / 8); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.012; g.stroke();
  for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + (i * TAU) / 8; rivet(g, Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0.016); }
  g.save(); g.rotate(aim);
  // single heavy trail
  body(g, () => { g.beginPath(); g.moveTo(-0.05, -0.1); g.lineTo(-0.48, -0.055); g.lineTo(-0.52, 0); g.lineTo(-0.48, 0.055); g.lineTo(-0.05, 0.1); g.closePath(); }, { mat: WOOD, h: 0.05, ext: 0.3, cx: -0.25 });
  rivet(g, -0.44, 0, 0.02);
  body(g, () => rrect(g, -0.07, -0.37, 0.08, 0.74, 0.03), { mat: IRON, h: 0.05, ext: 0.35 });
  wheel(g, -0.03, -0.36, 0.56, 0.1, -1);
  wheel(g, -0.03, 0.36, 0.56, 0.1, 1);
  // enamelled carriage cheeks
  for (const s of [-1, 1]) body(g, () => rrect(g, -0.2, s * 0.155 - 0.035, 0.32, 0.07, 0.02), { mat: enamel(col), h: 0.08, ext: 0.18, cx: -0.04, cy: s * 0.155, edge: col, edgeW: 0.01, glow: 0.07 });
  // fat tapered barrel with muzzle swell and cascabel
  const barrel = () => {
    g.beginPath();
    g.moveTo(-0.3, -0.13); g.lineTo(0.34, -0.085); g.lineTo(0.36, -0.105); g.lineTo(0.47, -0.105); g.quadraticCurveTo(0.5, -0.105, 0.5, -0.07);
    g.lineTo(0.5, 0.07); g.quadraticCurveTo(0.5, 0.105, 0.47, 0.105); g.lineTo(0.36, 0.105); g.lineTo(0.34, 0.085); g.lineTo(-0.3, 0.13);
    g.quadraticCurveTo(-0.36, 0.13, -0.36, 0); g.quadraticCurveTo(-0.36, -0.13, -0.3, -0.13); g.closePath();
  };
  dropShadow(g, barrel, 0.12);
  const [, ly] = lightVec(g);
  const s = ly <= 0 ? 1 : -1;
  const bg = g.createLinearGradient(0, -0.13 * s, 0, 0.13 * s);
  bg.addColorStop(0, '#05070a'); bg.addColorStop(0.25, '#7a8896'); bg.addColorStop(0.38, '#3a4550'); bg.addColorStop(0.75, '#12171c'); bg.addColorStop(1, '#030405');
  barrel(); g.fillStyle = bg; g.fill();
  edgeGlow(g, barrel, col, 0.012, 0.06);
  for (const x of [-0.22, -0.05, 0.2]) {
    const hw = 0.13 - ((x + 0.3) / 0.64) * 0.045 + 0.008;
    g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(x, -hw, 0.022, hw * 2);
    g.fillStyle = 'rgba(200,215,230,0.22)'; g.fillRect(x - 0.008, -hw, 0.008, hw * 2);
  }
  sphere(g, -0.39, 0, 0.04, IRON);
  for (const sy of [-1, 1]) rivet(g, 0.0, sy * 0.125, 0.022, true); // trunnions
  // muzzle face and the blue glow inside the bore
  g.beginPath(); g.moveTo(0.5, -0.09); g.lineTo(0.5, 0.09); g.strokeStyle = rgba(mix(col, '#fff', 0.5), 0.9); g.lineWidth = 0.014; g.stroke();
  glowAt(g, 0.5, 0, fire ? 0.36 : 0.16, col, fire ? 1 : 0.7);
  if (fire) {
    for (let k = 0; k < 6; k++) smokePuff(g, 0.62 + k * 0.05, (k % 2 ? 1 : -1) * 0.05 * k * 0.4, 0.09 + k * 0.02, 0.22, '#aab4c4');
    glowAt(g, 0.58, 0, 0.32, '#ffffff', 0.5);
  }
  g.restore();
  // cannonball pyramid at the back corner (does not turn)
  g.save(); g.translate(-0.25, 0.25);
  const R = 0.036;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const x = (i - 1) * R * 2, y = (j - 1) * R * 2; dropShadow(g, () => circ(g, x, y, R), 0.03); sphere(g, x, y, R, IRON); }
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const x = (i - 0.5) * R * 2, y = (j - 0.5) * R * 2; dropShadow(g, () => circ(g, x, y, R), 0.03); sphere(g, x, y, R, ['#8090a0', '#2a3038', '#06080a']); }
  sphere(g, 0, 0, R, ['#a0b0c0', '#38404a', '#08090b']);
  circ(g, 0, 0, R); g.strokeStyle = rgba(col, 0.6); g.lineWidth = 0.006; g.stroke();
  g.restore();
}

function barbed(g: G, col: string, seed: number) {
  const rnd = mulberry32(seed);
  const base = () => circ(g, 0, 0, 0.44);
  body(g, base, { mat: ['#34404a', '#161c22', '#06080a'], h: 0.015, bevel: 0.012 });
  edgeGlow(g, base, col, 0.02, 0.14);
  // churned ground with frost glints
  for (let i = 0; i < 40; i++) { const a = rnd() * TAU, r = 0.1 + rnd() * 0.32; g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.35)' : 'rgba(170,200,210,0.12)'; circ(g, Math.cos(a) * r, Math.sin(a) * r, 0.006 + rnd() * 0.012); g.fill(); }
  // concertina coil: overlapping loops of wire around a ring of iron pickets
  const R = 0.33, N = 30;
  const loops = (stroke: string, w: number, blur: number) => {
    g.save();
    if (blur) { g.shadowColor = col; g.shadowBlur = blur * PX; }
    g.strokeStyle = stroke; g.lineWidth = w;
    for (let k = 0; k < N; k++) {
      const a = (k * TAU) / N;
      g.beginPath(); g.ellipse(Math.cos(a) * R, Math.sin(a) * R, 0.085, 0.06, a, 0, TAU); g.stroke();
    }
    g.restore();
  };
  g.save(); g.translate(0.02, 0.035); loops('rgba(0,0,0,0.6)', 0.014, 0); g.restore();
  loops('#4a5258', 0.012, 0);
  loops(rgba(col, 0.95), 0.006, 0.1);
  // barbs
  g.strokeStyle = rgba(mix(col, '#ffffff', 0.4), 0.9); g.lineWidth = 0.006;
  for (let k = 0; k < 60; k++) {
    const a = (k * TAU) / 60 + 0.05, r = R + (k % 3 - 1) * 0.06;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    g.beginPath(); g.moveTo(x - 0.012, y - 0.012); g.lineTo(x + 0.012, y + 0.012); g.moveTo(x + 0.012, y - 0.012); g.lineTo(x - 0.012, y + 0.012); g.stroke();
  }
  // iron pickets (screw posts)
  for (let k = 0; k < 6; k++) {
    const a = (k * TAU) / 6 + 0.25, x = Math.cos(a) * R, y = Math.sin(a) * R;
    body(g, () => rrect(g, x - 0.028, y - 0.028, 0.056, 0.056, 0.01), { mat: IRON, h: 0.14, ext: 0.04, cx: x, cy: y, bevel: 0.008 });
    rivet(g, x, y, 0.012);
  }
  // wire leads from the winch out to the coil
  g.strokeStyle = rgba(mix(col, '#ffffff', 0.3), 0.6); g.lineWidth = 0.006;
  g.beginPath(); g.moveTo(0.06, -0.05); g.quadraticCurveTo(0.18, -0.2, Math.cos(-0.8) * R, Math.sin(-0.8) * R); g.stroke();
  // hand winch: iron frame, wound drum, crank
  body(g, () => rrect(g, -0.15, -0.12, 0.3, 0.24, 0.03), { mat: IRON_D, h: 0.06, ext: 0.2, edge: col, edgeW: 0.012, glow: 0.08 });
  for (const sx of [-1, 1]) body(g, () => rrect(g, sx * 0.13 - 0.025, -0.11, 0.05, 0.22, 0.01), { mat: enamel(col), h: 0.1, ext: 0.12, cx: sx * 0.13, bevel: 0.008 });
  cylX(g, -0.105, 0.105, 0.075, ['#9aa8b0', '#363e44', '#0a0c0e'], 0.05, 0.02);
  g.save(); rrect(g, -0.1, -0.07, 0.2, 0.14, 0.02); g.clip();
  for (let k = 0; k < 16; k++) { const x = -0.1 + k * 0.0135; g.beginPath(); g.moveTo(x, -0.075); g.lineTo(x + 0.006, 0.075); g.strokeStyle = k % 2 ? 'rgba(0,0,0,0.55)' : rgba(mix(col, '#ffffff', 0.4), 0.5); g.lineWidth = 0.006; g.stroke(); }
  g.restore();
  g.beginPath(); g.moveTo(0.16, 0); g.lineTo(0.22, 0); g.lineTo(0.22, 0.09); g.strokeStyle = '#14181c'; g.lineWidth = 0.026; g.stroke(); g.strokeStyle = '#8a96a0'; g.lineWidth = 0.01; g.stroke();
  sphere(g, 0.22, 0.09, 0.024, BRASS);
  lens(g, -0.13, -0.15, 0.026, col, 0.9);
  // frost sparkles
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 9; k++) {
    const a = rnd() * TAU, r = R + (rnd() - 0.5) * 0.12, x = Math.cos(a) * r, y = Math.sin(a) * r, s = 0.02 + rnd() * 0.025;
    g.strokeStyle = rgba('#ffffff', 0.85); g.lineWidth = 0.006; g.shadowColor = col; g.shadowBlur = 0.08 * PX;
    g.beginPath(); g.moveTo(x - s, y); g.lineTo(x + s, y); g.moveTo(x, y - s); g.lineTo(x, y + s); g.stroke();
  }
  g.restore();
}

function factory(g: G, col: string, fire: boolean) {
  // brick block with a two-bay saw-tooth roof; the north-light glazing glows gold from the works inside
  const x0 = -0.4, y0 = -0.32, w = 0.76, h = 0.68;
  const block = () => rrect(g, x0, y0, w, h, 0.03);
  body(g, block, { mat: BRICK, h: 0.2, ext: 0.45, edge: col, edgeW: 0.018, glow: 0.12, bevel: 0.016 });
  g.save(); block(); g.clip();
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.005;
  for (let x = x0; x < x0 + w; x += 0.045) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y0 + 0.04); g.moveTo(x + 0.022, y0 + h - 0.04); g.lineTo(x + 0.022, y0 + h); g.stroke(); }
  g.restore();
  const teeth = 2, tw = (h - 0.09) / teeth;
  for (let t = 0; t < teeth; t++) {
    const ty = y0 + 0.045 + t * tw;
    const gr = g.createLinearGradient(0, ty + tw, 0, ty);
    gr.addColorStop(0, '#161c1e'); gr.addColorStop(0.7, '#56626a'); gr.addColorStop(1, '#7e8a90');
    g.fillStyle = gr; g.fillRect(x0 + 0.045, ty, w - 0.09, tw - 0.09);
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.005;
    for (let x = x0 + 0.09; x < x0 + w - 0.05; x += 0.055) { g.beginPath(); g.moveTo(x, ty + 0.01); g.lineTo(x, ty + tw - 0.1); g.stroke(); }
    // skylight glass on the steep face
    const sy = ty + tw - 0.09, sh = 0.075;
    g.save(); g.shadowColor = col; g.shadowBlur = 0.14 * PX;
    const sg = g.createLinearGradient(0, sy, 0, sy + sh);
    sg.addColorStop(0, mix(col, '#ffffff', 0.6)); sg.addColorStop(1, mix(col, '#7a3a00', 0.3));
    g.fillStyle = sg; g.fillRect(x0 + 0.05, sy, w - 0.1, sh); g.restore();
    g.fillStyle = 'rgba(30,18,4,0.9)';
    for (let x = x0 + 0.05; x < x0 + w - 0.05; x += 0.06) g.fillRect(x, sy, 0.012, sh);
    g.fillRect(x0 + 0.05, sy + sh * 0.5 - 0.005, w - 0.1, 0.01);
    g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(x0 + 0.045, sy + sh, w - 0.09, 0.015);
  }
  glowAt(g, x0 + w / 2, 0.05, 0.5, col, 0.25);
  // turning gear bolted to the gable wall
  const gx = -0.36, gy = 0.32;
  const gg = () => gearPath(g, gx, gy, 0.18, 12, 0.04, 0.1);
  dropShadow(g, gg, 0.12);
  body(g, gg, { mat: BRASS, h: 0, ext: 0.18, cx: gx, cy: gy, edge: col, edgeW: 0.012, glow: 0.1 });
  circ(g, gx, gy, 0.1); g.strokeStyle = 'rgba(30,20,5,0.9)'; g.lineWidth = 0.022; g.stroke();
  for (let k = 0; k < 5; k++) { const a = 0.4 + (k * TAU) / 5; g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx + Math.cos(a) * 0.1, gy + Math.sin(a) * 0.1); g.strokeStyle = 'rgba(30,20,5,0.9)'; g.lineWidth = 0.028; g.stroke(); }
  sphere(g, gx, gy, 0.045, BRASS);
  // smokestack: round brick chimney top with a smoke puff
  const cx = 0.3, cy = -0.28;
  body(g, () => circ(g, cx, cy, 0.13), { mat: BRICK, h: 0.45, ext: 0.13, cx, cy, bevel: 0.012 });
  circ(g, cx, cy, 0.112); g.strokeStyle = '#1a1c1e'; g.lineWidth = 0.024; g.stroke();
  circ(g, cx, cy, 0.072); g.fillStyle = '#050403'; g.fill();
  glowAt(g, cx, cy, 0.1, '#ffb040', 0.6);
  for (let k = 0; k < 6; k++) smokePuff(g, cx + 0.06 + k * 0.06, cy + 0.02 + k * 0.03, 0.06 + k * 0.025, 0.35 - k * 0.045, '#8a9494');
  if (fire) {
    g.save(); g.translate(0.05, 0.0);
    g.shadowColor = col; g.shadowBlur = 0.2 * PX;
    circ(g, 0, 0, 0.085); g.fillStyle = col; g.fill(); g.shadowBlur = 0;
    circ(g, 0, 0, 0.06); g.strokeStyle = mix(col, '#7a4a00', 0.5); g.lineWidth = 0.012; g.stroke();
    g.fillStyle = '#fff6d0'; g.fillRect(-0.012, -0.035, 0.024, 0.07);
    g.restore();
    glowAt(g, 0.05, 0, 0.3, col, 0.6);
  }
}

function sharpshooter(g: G, col: string, aim: number, fire: boolean) {
  g.save(); g.rotate(Math.PI / 4); aim -= Math.PI / 4;
  // lattice watchtower: splayed legs and braces below the platform cast a long shadow
  const legs = () => {
    g.beginPath();
    for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { g.moveTo(sx * 0.2, sy * 0.2); g.lineTo(sx * 0.33, sy * 0.33); }
    g.moveTo(0.33, 0.33); g.lineTo(-0.33, 0.33); g.lineTo(-0.33, -0.33); g.lineTo(0.33, -0.33); g.closePath();
    g.moveTo(0.33, 0.33); g.lineTo(-0.2, 0.2); g.moveTo(-0.33, 0.33); g.lineTo(0.2, 0.2);
    g.moveTo(-0.33, -0.33); g.lineTo(-0.2, 0.2); g.moveTo(0.33, -0.33); g.lineTo(0.2, 0.2);
  };
  g.save(); g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 0.12 * PX; g.shadowOffsetX = 0.3 * PX; g.shadowOffsetY = 0.45 * PX;
  legs(); g.strokeStyle = '#000'; g.lineWidth = 0.035; g.stroke(); g.restore();
  legs(); g.strokeStyle = '#2a3036'; g.lineWidth = 0.03; g.stroke();
  legs(); g.strokeStyle = 'rgba(160,175,185,0.25)'; g.lineWidth = 0.01; g.stroke();
  for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { body(g, () => rrect(g, sx * 0.33 - 0.035, sy * 0.33 - 0.035, 0.07, 0.07, 0.01), { mat: IRON, h: 0.02, ext: 0.05, cx: sx * 0.33, cy: sy * 0.33, bevel: 0.008 }); }
  // timber platform with railing
  const plat = () => rrect(g, -0.25, -0.25, 0.5, 0.5, 0.02);
  dropShadow(g, plat, 0.35, 0.65);
  body(g, plat, { mat: ['#a07e5a', '#4e3826', '#1a120a'], h: 0, ext: 0.3, bevel: 0.014 });
  g.save(); plat(); g.clip(); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.006;
  for (let x = -0.25; x < 0.25; x += 0.062) { g.beginPath(); g.moveTo(x, -0.25); g.lineTo(x, 0.25); g.stroke(); }
  g.restore();
  rrect(g, -0.235, -0.235, 0.47, 0.47, 0.02); g.strokeStyle = '#14181c'; g.lineWidth = 0.03; g.stroke();
  edgeGlow(g, () => rrect(g, -0.235, -0.235, 0.47, 0.47, 0.02), col, 0.034, 0.2);
  for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) rivet(g, sx * 0.235, sy * 0.235, 0.02, true);
  // mint pennant streaming in the wind
  g.save(); g.translate(-0.235, -0.235);
  g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(0.1, -0.06, 0.2, -0.02); g.lineTo(0.02, 0.04); g.closePath();
  g.fillStyle = enamel(col)[1]; g.fill(); edgeGlow(g, () => { g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(0.1, -0.06, 0.2, -0.02); g.lineTo(0.02, 0.04); g.closePath(); }, col, 0.008, 0.08);
  g.restore();
  // ammunition box
  body(g, () => rrect(g, 0.05, 0.1, 0.14, 0.1, 0.01), { mat: enamel(col), h: 0.04, ext: 0.1, cx: 0.12, cy: 0.15, bevel: 0.008 });
  g.save(); g.rotate(aim);
  // swivel mount
  sphere(g, 0, 0, 0.07, BRASS);
  // very long rifle: stock, receiver, barrel past the tile edge, muzzle brake, scope with mint lenses
  body(g, () => { g.beginPath(); g.moveTo(-0.3, -0.045); g.lineTo(-0.08, -0.03); g.lineTo(-0.02, -0.022); g.lineTo(-0.02, 0.022); g.lineTo(-0.08, 0.03); g.lineTo(-0.3, 0.05); g.quadraticCurveTo(-0.33, 0, -0.3, -0.045); g.closePath(); }, { mat: WOOD, h: 0.06, ext: 0.15, cx: -0.15, bevel: 0.008 });
  cylX(g, -0.04, 0.12, 0.028, IRON, 0.07, 0.01);
  cylX(g, 0.1, 0.8, 0.021, ['#b0c0cc', '#38424a', '#07090b'], 0.08, 0.01);
  cylX(g, 0.78, 0.87, 0.03, IRON, 0.08, 0.01);
  g.save(); g.shadowColor = col; g.shadowBlur = 0.08 * PX; g.beginPath(); g.moveTo(0.12, 0); g.lineTo(0.78, 0); g.strokeStyle = rgba(mix(col, '#ffffff', 0.3), 0.8); g.lineWidth = 0.01; g.stroke(); g.restore();
  for (const x of [0.8, 0.83]) { g.fillStyle = 'rgba(0,0,0,0.7)'; g.fillRect(x, -0.024, 0.008, 0.048); }
  g.save(); g.translate(0, -0.052);
  cylX(g, -0.08, 0.26, 0.026, BRASS, 0.1, 0.012);
  body(g, () => rrect(g, 0.22, -0.038, 0.06, 0.076, 0.012), { mat: BRASS, h: 0.02, ext: 0.04, cx: 0.25, bevel: 0.005 });
  g.restore();
  lens(g, 0.285, -0.052, 0.026, col, fire ? 1.4 : 1.0);
  lens(g, -0.09, -0.052, 0.01, col, 0.4);
  // bipod
  g.beginPath(); g.moveTo(0.42, 0); g.lineTo(0.38, -0.11); g.moveTo(0.42, 0); g.lineTo(0.38, 0.11); g.strokeStyle = '#1a1f24'; g.lineWidth = 0.016; g.stroke();
  if (fire) glowAt(g, 0.88, 0, 0.22, col, 1);
  g.restore();
  g.restore();
}

function signalTower(g: G, col: string, t: number, fire: boolean) {
  // square lattice mast seen from above, semaphore arms, spectacle lamps, steam whistle
  const sq = () => rrect(g, -0.34, -0.34, 0.68, 0.68, 0.02);
  g.save(); g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 0.12 * PX; g.shadowOffsetX = 0.28 * PX; g.shadowOffsetY = 0.42 * PX;
  sq(); g.strokeStyle = '#000'; g.lineWidth = 0.04; g.stroke(); g.restore();
  const lattice = () => {
    g.beginPath();
    g.rect(-0.34, -0.34, 0.68, 0.68); g.rect(-0.17, -0.17, 0.34, 0.34);
    for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { g.moveTo(sx * 0.34, sy * 0.34); g.lineTo(sx * 0.17, sy * 0.17); }
    for (let k = 0; k < 4; k++) { const r = k % 2 ? 1 : -1; g.moveTo(-0.34, 0.34 * r); g.lineTo(-0.17, -0.17 * r); g.moveTo(0.34, 0.34 * r); g.lineTo(0.17, -0.17 * r); g.moveTo(0.34 * r, -0.34); g.lineTo(-0.17 * r, -0.17); g.moveTo(0.34 * r, 0.34); g.lineTo(-0.17 * r, 0.17); }
  };
  lattice(); g.strokeStyle = '#262c32'; g.lineWidth = 0.028; g.stroke();
  lattice(); g.strokeStyle = 'rgba(170,185,195,0.28)'; g.lineWidth = 0.009; g.stroke();
  edgeGlow(g, sq, col, 0.014, 0.12);
  for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) body(g, () => circ(g, sx * 0.34, sy * 0.34, 0.04), { mat: IRON, h: 0.02, ext: 0.05, cx: sx * 0.34, cy: sy * 0.34, bevel: 0.008 });
  // mast head
  body(g, () => circ(g, 0, 0, 0.11), { mat: IRON, h: 0.4, ext: 0.12, bevel: 0.012 });
  // semaphore arms (white-enamelled paddles with a spectacle lamp at the pivot end)
  const arm = (a: number, L: number) => {
    g.save(); g.rotate(a);
    const sh = () => { g.beginPath(); g.moveTo(0.05, -0.03); g.lineTo(L, -0.05); g.lineTo(L + 0.02, 0); g.lineTo(L, 0.05); g.lineTo(0.05, 0.03); g.closePath(); };
    body(g, sh, { mat: ['#e8eef4', '#7a8692', '#1c2228'], h: 0.18, ext: 0.1, cx: L / 2, bevel: 0.008 });
    g.fillStyle = '#0c1014';
    for (let k = 1; k < 4; k++) { const x = 0.05 + (k * (L - 0.05)) / 4; g.fillRect(x, -0.05, 0.03, 0.1); }
    g.save(); sh(); g.clip(); g.fillStyle = 'rgba(0,0,0,0)'; g.restore();
    edgeGlow(g, sh, col, 0.008, 0.08);
    // spectacle plate with lamp
    body(g, () => circ(g, 0.1, 0, 0.055), { mat: IRON, h: 0.05, ext: 0.06, cx: 0.1, bevel: 0.006 });
    lens(g, 0.1, 0, 0.03, col, 1);
    g.restore();
  };
  arm(-0.62 + t * 0, 0.5);
  arm(-2.2, 0.44);
  lens(g, 0, 0, 0.04, col, 1.2);
  // steam whistle with a white plume
  const wx = 0.22, wy = 0.2;
  body(g, () => circ(g, wx, wy, 0.045), { mat: BRASS, h: 0.12, ext: 0.05, cx: wx, cy: wy, bevel: 0.008 });
  circ(g, wx, wy, 0.02); g.fillStyle = '#100a04'; g.fill();
  if (fire) for (let k = 0; k < 6; k++) smokePuff(g, wx + 0.04 + k * 0.06, wy - 0.02 - k * 0.035, 0.06 + k * 0.02, 0.35 - k * 0.04, '#e8f0ff');
}

function chemWorks(g: G, col: string, aim: number, fire: boolean) {
  const plate = () => rrect(g, -0.42, -0.4, 0.84, 0.8, 0.05);
  body(g, plate, { mat: IRON_D, h: 0.03, edge: col, edgeW: 0.02, glow: 0.12, ext: 0.45 });
  for (const [x, y] of [[-0.36, -0.34], [0.36, -0.34], [0.36, 0.34], [-0.36, 0.34]]) rivet(g, x, y, 0.016);
  // copper pipework under the vessels
  const pipe = (pts: [number, number][], w = 0.042) => {
    const p = () => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); };
    g.save(); g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 0.04 * PX; g.shadowOffsetX = 0.03 * PX; g.shadowOffsetY = 0.05 * PX;
    p(); g.strokeStyle = '#2a120a'; g.lineWidth = w; g.lineJoin = 'round'; g.stroke(); g.restore();
    p(); g.strokeStyle = COPPER[1]; g.lineWidth = w * 0.8; g.stroke();
    g.save(); g.translate(-0.008, -0.01); p(); g.strokeStyle = 'rgba(255,200,160,0.55)'; g.lineWidth = w * 0.22; g.stroke(); g.restore();
    for (const [x, y] of pts.slice(1, -1)) { circ(g, x, y, w * 0.62); g.fillStyle = COPPER[1]; g.fill(); g.strokeStyle = '#1a0a05'; g.lineWidth = 0.006; g.stroke(); }
  };
  pipe([[-0.1, -0.05], [0.1, -0.05], [0.1, -0.26], [0.26, -0.26]]);
  pipe([[-0.1, -0.05], [-0.1, 0.24], [0.25, 0.24], [0.25, 0.12]]);
  // vial rack
  body(g, () => rrect(g, -0.4, 0.2, 0.3, 0.13, 0.015), { mat: IRON, h: 0.05, ext: 0.2, cx: -0.25, cy: 0.26, bevel: 0.008 });
  for (let k = 0; k < 4; k++) {
    const x = -0.36 + k * 0.073, y = 0.265;
    circ(g, x, y, 0.03); g.fillStyle = '#0a0f06'; g.fill();
    g.save(); g.shadowColor = col; g.shadowBlur = 0.1 * PX;
    const vg = g.createRadialGradient(x - 0.008, y - 0.008, 0, x, y, 0.025);
    vg.addColorStop(0, '#f4ffe0'); vg.addColorStop(0.4, col); vg.addColorStop(1, mix(col, '#103000', 0.6));
    circ(g, x, y, 0.024); g.fillStyle = vg; g.fill(); g.restore();
    glowAt(g, x, y, 0.08, col, 0.5);
  }
  // big riveted brass tank (domed)
  const tx = -0.12, ty = -0.06, TR = 0.25;
  dropShadow(g, () => circ(g, tx, ty, TR), 0.2);
  sphere(g, tx, ty, TR, BRASS);
  for (const [rr, n] of [[0.22, 22], [0.14, 14]] as [number, number][]) for (let k = 0; k < n; k++) { const a = (k * TAU) / n; rivet(g, tx + Math.cos(a) * rr, ty + Math.sin(a) * rr, 0.009, true); }
  circ(g, tx, ty, 0.22); g.strokeStyle = 'rgba(30,20,5,0.6)'; g.lineWidth = 0.006; g.stroke();
  body(g, () => circ(g, tx, ty, 0.07), { mat: BRASS, h: 0.02, ext: 0.07, cx: tx, cy: ty, bevel: 0.008 });
  // green sight-glass band
  g.save(); g.beginPath(); g.arc(tx, ty, 0.185, 0.3, 1.45);
  g.strokeStyle = mix(col, '#ffffff', 0.25); g.lineWidth = 0.03; g.shadowColor = col; g.shadowBlur = 0.15 * PX; g.stroke(); g.restore();
  edgeGlow(g, () => circ(g, tx, ty, TR), col, 0.01, 0.08);
  // small retort with a glowing vent
  body(g, () => circ(g, 0.27, -0.26, 0.09), { mat: COPPER, h: 0.14, ext: 0.1, cx: 0.27, cy: -0.26, bevel: 0.01 });
  lens(g, 0.27, -0.26, 0.03, col, 0.9);
  // launcher tube (turns towards the target)
  g.save(); g.translate(0.25, 0.12); g.rotate(aim);
  body(g, () => circ(g, 0, 0, 0.08), { mat: IRON, h: 0.04, ext: 0.08, bevel: 0.008 });
  cylX(g, -0.04, 0.24, 0.05, IRON, 0.16, 0.015);
  for (const x of [0.04, 0.19]) body(g, () => rrect(g, x, -0.058, 0.025, 0.116, 0.008), { mat: BRASS, h: 0.0, ext: 0.06, cx: x, bevel: 0.004 });
  g.beginPath(); g.ellipse(0.24, 0, 0.012, 0.045, 0, 0, TAU); g.fillStyle = mix(col, '#ffffff', 0.4); g.fill();
  glowAt(g, 0.25, 0, fire ? 0.26 : 0.14, col, 0.9);
  g.restore();
}

function teslaCoil(g: G, col: string, seed: number, fire: boolean) {
  const base = () => circ(g, 0, 0, 0.43);
  body(g, base, { mat: ['#4a3e3a', '#1e1816', '#080606'], h: 0.03, edge: col, edgeW: 0.02, glow: 0.12 });
  // brick ring courses on the plinth
  g.save(); base(); g.clip(); g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 0.006;
  for (let k = 0; k < 28; k++) { const a = (k * TAU) / 28; g.beginPath(); g.moveTo(Math.cos(a) * 0.33, Math.sin(a) * 0.33); g.lineTo(Math.cos(a) * 0.43, Math.sin(a) * 0.43); g.stroke(); }
  circ(g, 0, 0, 0.33); g.stroke(); g.restore();
  // three insulator stacks with copper leads
  for (let k = 0; k < 3; k++) {
    const a = -Math.PI / 2 + (k * TAU) / 3 + 0.5, x = Math.cos(a) * 0.32, y = Math.sin(a) * 0.32;
    g.beginPath(); g.moveTo(x, y); g.lineTo(Math.cos(a) * 0.2, Math.sin(a) * 0.2); g.strokeStyle = COPPER[1]; g.lineWidth = 0.016; g.stroke();
    dropShadow(g, () => circ(g, x, y, 0.07), 0.12);
    for (const [r, c] of [[0.07, '#c8ccc8'], [0.058, '#3a3e40'], [0.052, '#e0e4e0'], [0.04, '#3a3e40'], [0.034, '#f0f2f0']] as [number, string][]) {
      sphere(g, x, y, r, [c, mix(c, '#000', 0.4), mix(c, '#000', 0.8)]);
    }
    rivet(g, x, y, 0.014, true);
    glowAt(g, x, y, 0.1, col, 0.35);
  }
  // copper secondary coil showing inside the toroid
  circ(g, 0, 0, 0.17); g.fillStyle = '#2a130a'; g.fill();
  for (let r = 0.04; r < 0.17; r += 0.012) { circ(g, 0, 0, r); g.strokeStyle = r % 0.024 < 0.012 ? '#b86a3a' : '#5a2a14'; g.lineWidth = 0.006; g.stroke(); }
  // polished toroid
  dropShadow(g, () => { g.beginPath(); g.arc(0, 0, 0.255, 0, TAU); g.arc(0, 0, 0.15, 0, TAU, true); }, 0.3);
  const [lx, ly] = lightVec(g);
  const tg = g.createRadialGradient(lx * 0.06, ly * 0.06, 0.13, 0, 0, 0.26);
  tg.addColorStop(0, '#101418'); tg.addColorStop(0.3, '#c8d0d8'); tg.addColorStop(0.5, '#6a747e'); tg.addColorStop(0.8, '#20262c'); tg.addColorStop(1, '#06080a');
  g.beginPath(); g.arc(0, 0, 0.255, 0, TAU); g.arc(0, 0, 0.15, 0, TAU, true); g.fillStyle = tg; g.fill('evenodd');
  g.save(); g.beginPath(); g.arc(0, 0, 0.2, Math.PI * 1.05, Math.PI * 1.55); g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 0.014; g.stroke(); g.restore();
  edgeGlow(g, () => circ(g, 0, 0, 0.255), col, 0.008, 0.1);
  // terminal sphere
  sphere(g, 0, 0, 0.05, [mix(col, '#ffffff', 0.8), col, mix(col, '#000', 0.5)]);
  glowAt(g, 0, 0, 0.3, col, 0.7);
  // arcs crawling off the toroid
  const rnd = mulberry32(seed);
  const n = fire ? 3 : 2;
  for (let k = 0; k < n; k++) {
    const a = rnd() * TAU;
    const p0: [number, number] = [Math.cos(a) * 0.25, Math.sin(a) * 0.25];
    const p1: [number, number] = [Math.cos(a + 0.3) * 0.42, Math.sin(a + 0.3) * 0.42];
    bolt(g, [p0, p1], col, 0.008, seed + k * 7, 0.04);
  }
}

export interface TowerOpts { aim?: number; fire?: boolean; ring?: boolean; seed?: number; t?: number }
// Draws one tower centred at (x, y) px at S px per tile on g (whose transform should be identity
// or a pure translation/scale).
export function paintTower(role: Role, g: G, x: number, y: number, S: number, o: TowerOpts = {}) {
  const col = ROLE_COLOR[role];
  const aim = o.aim ?? -0.7;
  const fire = o.fire ?? false;
  const prevPX = PX;
  g.save();
  g.translate(x, y); g.scale(S, S);
  { const m = g.getTransform(); PX = Math.hypot(m.a, m.b); } // device px per tile, including any outer scale
  g.lineJoin = 'round'; g.lineCap = 'round';
  if (o.ring !== false) roleRing(g, col);
  switch (role) {
    case 'shooter': gatling(g, col, aim, fire); break;
    case 'bombard': cannon(g, col, aim, fire); break;
    case 'snare': barbed(g, col, o.seed ?? 3); break;
    case 'treasury': factory(g, col, fire); break;
    case 'marksman': sharpshooter(g, col, aim, fire); break;
    case 'rally': signalTower(g, col, o.t ?? 0, fire); break;
    case 'plague': chemWorks(g, col, aim, fire); break;
    case 'storm': teslaCoil(g, col, o.seed ?? 11, fire); break;
  }
  g.restore();
  PX = prevPX;
}

// ---------- the swarm ----------

type Foe = 'mite' | 'runner' | 'spark' | 'gear' | 'rivet' | 'splitter' | 'healer';
const FOE_COLOR: Record<Foe, string> = {
  mite: '#FF6A12', runner: '#FFB01E', spark: '#FF8A36', gear: '#FF4A26', rivet: '#FF7A28', splitter: '#FF5468', healer: '#FFD27A',
};
const FOE_R: Record<Foe, number> = { mite: 0.13, runner: 0.12, spark: 0.085, gear: 0.24, rivet: 0.18, splitter: 0.22, healer: 0.17 };
interface Enemy { x: number; y: number; hx: number; hy: number; type: Foe; r: number; d: number }

function foeShape(g: G, type: Foe, r: number) {
  switch (type) {
    case 'mite': case 'healer': circ(g, 0, 0, r); break;
    case 'spark': g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8, rr = i % 2 ? r * 0.55 : r * 1.15; if (i) g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else g.moveTo(rr, 0); } g.closePath(); break;
    case 'runner': g.beginPath(); g.moveTo(r * 1.5, 0); g.lineTo(-r * 0.9, r * 0.85); g.lineTo(-r * 0.4, 0); g.lineTo(-r * 0.9, -r * 0.85); g.closePath(); break;
    case 'gear': gearPath(g, 0, 0, r, 9, r * 0.22); break;
    case 'rivet': ngon(g, 6, r, Math.PI / 6); break;
    case 'splitter': g.beginPath(); for (let i = 0; i <= 60; i++) { const a = (i * TAU) / 60 - Math.PI / 2, rr = r * (0.82 + 0.2 * Math.cos(3 * a)); if (i) g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); break;
  }
}

function drawFoeTrail(g: G, e: Enemy) {
  // sooty smoke puffs streaming behind each ember, widening and fading
  const n = e.type === 'runner' ? 6 : 5;
  const step = e.type === 'runner' ? 0.13 : 0.09 + e.r * 0.35;
  for (let k = 1; k <= n; k++) {
    const x = e.x - e.hx * step * k + Math.sin(k * 2.1 + e.d) * 0.03, y = e.y - e.hy * step * k + Math.cos(k * 1.7 + e.d) * 0.03;
    smokePuff(g, x, y, e.r * (0.7 + k * 0.3), 0.55 * (1 - k / (n + 1)), '#0a0605');
  }
}
function drawFoeHalo(g: G, e: Enemy) {
  const col = FOE_COLOR[e.type];
  const hc = mix(col, '#c0102a', 0.38);
  const HR = e.r * (e.r > 0.16 ? 2.9 : 3.0);
  const a = e.r > 0.16 ? 0.62 : 0.5;
  const gr = g.createRadialGradient(e.x, e.y, 0, e.x, e.y, HR);
  gr.addColorStop(0, rgba(hc, 0.9 * a)); gr.addColorStop(0.3, rgba(hc, 0.45 * a)); gr.addColorStop(0.65, rgba(hc, 0.12 * a)); gr.addColorStop(1, rgba(hc, 0));
  g.fillStyle = gr; g.fillRect(e.x - HR, e.y - HR, HR * 2, HR * 2);
  // ember wake
  const L = e.type === 'runner' ? 0.6 : 0.25;
  const wg = g.createLinearGradient(e.x, e.y, e.x - e.hx * L, e.y - e.hy * L);
  wg.addColorStop(0, rgba(col, 0.35)); wg.addColorStop(1, rgba(col, 0));
  g.strokeStyle = wg; g.lineWidth = e.r * 0.7; g.beginPath(); g.moveTo(e.x, e.y); g.lineTo(e.x - e.hx * L, e.y - e.hy * L); g.stroke();
}
function drawFoeBody(g: G, e: Enemy) {
  const col = FOE_COLOR[e.type], r = e.r;
  const hot = mix(col, '#ffffff', 0.55), dark = mix(col, '#1a0508', 0.7);
  g.save(); g.translate(e.x, e.y);
  const ang = Math.atan2(e.hy, e.hx);
  g.rotate(e.type === 'gear' ? e.d * 1.7 : e.type === 'runner' ? ang : 0);
  g.save(); g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 0.04 * PX; g.shadowOffsetY = 0.03 * PX; foeShape(g, e.type, r); g.fillStyle = '#000'; g.fill(); g.restore();
  const gr = g.createRadialGradient(-r * 0.25, -r * 0.3, 0, 0, 0, r * 1.1);
  const small = e.type === 'mite' || e.type === 'spark' || e.type === 'runner';
  if (small) { gr.addColorStop(0, '#fff6e8'); gr.addColorStop(0.35, hot); gr.addColorStop(0.8, col); gr.addColorStop(1, mix(col, '#000', 0.3)); }
  else { gr.addColorStop(0, mix(col, '#000', 0.2)); gr.addColorStop(0.7, dark); gr.addColorStop(1, '#14060a'); }
  foeShape(g, e.type, r); g.fillStyle = gr; g.fill();
  const core = (x: number, y: number, rr: number) => {
    const cg = g.createRadialGradient(x, y, 0, x, y, rr);
    cg.addColorStop(0, '#ffffff'); cg.addColorStop(0.4, hot); cg.addColorStop(1, rgba(col, 0));
    circ(g, x, y, rr); g.fillStyle = cg; g.fill();
  };
  switch (e.type) {
    case 'gear': {
      g.save(); g.shadowColor = col; g.shadowBlur = 0.06 * PX; foeShape(g, 'gear', r); g.strokeStyle = col; g.lineWidth = r * 0.16; g.stroke(); g.restore();
      foeShape(g, 'gear', r); g.strokeStyle = hot; g.lineWidth = r * 0.05; g.stroke();
      circ(g, 0, 0, r * 0.5); g.strokeStyle = rgba(col, 0.7); g.lineWidth = r * 0.08; g.stroke();
      for (let k = 0; k < 3; k++) { const a = (k * TAU) / 3; g.beginPath(); g.moveTo(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2); g.lineTo(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5); g.stroke(); }
      core(0, 0, r * 0.3);
      break;
    }
    case 'rivet': {
      ngon(g, 6, r, Math.PI / 6); g.strokeStyle = col; g.lineWidth = r * 0.14; g.stroke();
      for (let k = 0; k < 6; k++) { const a = (k * TAU) / 6; circ(g, Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.68, r * 0.08); g.fillStyle = hot; g.fill(); }
      core(0, 0, r * 0.42);
      break;
    }
    case 'splitter': {
      foeShape(g, 'splitter', r); g.strokeStyle = col; g.lineWidth = r * 0.12; g.stroke();
      for (let i = 0; i < 3; i++) { const a = (i * TAU) / 3 - Math.PI / 2; core(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, r * 0.3); }
      break;
    }
    case 'healer': {
      const hg = g.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r);
      hg.addColorStop(0, '#FFFBEA'); hg.addColorStop(0.55, '#FFE0A0'); hg.addColorStop(1, '#D07A30');
      circ(g, 0, 0, r * 0.95); g.fillStyle = hg; g.fill();
      circ(g, 0, 0, r); g.strokeStyle = '#FF8A2A'; g.lineWidth = r * 0.14; g.stroke();
      const k = r * 0.2, L = r * 0.62; g.fillStyle = '#FF4A10'; g.fillRect(-L, -k, L * 2, k * 2); g.fillRect(-k, -L, k * 2, L * 2);
      break;
    }
    case 'runner': foeShape(g, 'runner', r); g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = r * 0.08; g.stroke(); break;
    default: foeShape(g, e.type, r); g.strokeStyle = mix(col, '#000', 0.35); g.lineWidth = r * 0.12; g.stroke();
  }
  g.restore();
}

// ---------- the Ironclad Locomotive ----------

// Draws the boss centred at (x, y) px, heading `ang` (radians, +x forward), S px per tile.
export function paintBoss(g: G, x: number, y: number, ang: number, S: number, o: { hp?: number; smoke?: boolean; t?: number } = {}) {
  const prevPX = PX;
  g.save(); g.translate(x, y); g.scale(S, S);
  PX = S;
  g.lineJoin = 'round'; g.lineCap = 'round';
  const col = '#FF2E63', warm = '#FF7A2A';
  const hp = o.hp ?? 0.68;
  // warm under-glow on the cobbles
  glowAt(g, 0, 0, 1.6, '#d0202a', 0.55);
  g.rotate(ang);
  const L = 0.95, Wd = 0.34; // half length, half width
  const hull = () => {
    g.beginPath();
    g.moveTo(-L, -Wd + 0.04); g.lineTo(L - 0.28, -Wd); g.lineTo(L - 0.05, -0.2); g.lineTo(L + 0.12, 0); g.lineTo(L - 0.05, 0.2); g.lineTo(L - 0.28, Wd);
    g.lineTo(-L, Wd - 0.04); g.quadraticCurveTo(-L - 0.04, 0, -L, -Wd + 0.04); g.closePath();
  };
  // wheels / bogies just peeking out
  for (const xx of [-0.62, -0.28, 0.08, 0.44]) for (const s of [-1, 1]) { rrect(g, xx - 0.11, s * (Wd + 0.015) - 0.035, 0.22, 0.07, 0.02); g.fillStyle = '#0a0606'; g.fill(); g.strokeStyle = rgba(warm, 0.55); g.lineWidth = 0.012; g.stroke(); }
  dropShadow(g, hull, 0.16, 0.9);
  const hg = g.createLinearGradient(0, -Wd, 0, Wd);
  hg.addColorStop(0, '#7a3a30'); hg.addColorStop(0.35, '#3a1416'); hg.addColorStop(1, '#100506');
  hull(); g.fillStyle = hg; g.fill();
  // glowing warm outline (ember style)
  g.save(); g.shadowColor = col; g.shadowBlur = 0.3 * PX; hull(); g.strokeStyle = col; g.lineWidth = 0.045; g.stroke(); g.stroke(); g.restore();
  hull(); g.strokeStyle = '#ffb0a0'; g.lineWidth = 0.01; g.stroke();
  // armour plates with rivet seams
  g.save(); hull(); g.clip();
  g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 0.012;
  for (const xx of [-0.55, -0.15, 0.25, 0.6]) { g.beginPath(); g.moveTo(xx, -Wd); g.lineTo(xx, Wd); g.stroke(); }
  for (const xx of [-0.55, -0.15, 0.25, 0.6]) for (let k = -3; k <= 3; k++) { circ(g, xx + 0.025, k * 0.09, 0.011); g.fillStyle = rgba('#ff9a70', 0.6); g.fill(); }
  g.restore();
  // glowing gun ports along both flanks
  for (const xx of [-0.35, 0.05, 0.45]) for (const sd of [-1, 1]) {
    g.save(); g.shadowColor = warm; g.shadowBlur = 0.1 * PX;
    g.fillStyle = '#ffc080'; rrect(g, xx - 0.05, sd * (Wd - 0.035) - 0.012, 0.1, 0.024, 0.01); g.fill(); g.restore();
  }
  // cowcatcher / ram at the front
  const ram = () => { g.beginPath(); g.moveTo(L - 0.05, -0.22); g.lineTo(L + 0.22, 0); g.lineTo(L - 0.05, 0.22); g.closePath(); };
  body(g, ram, { mat: ['#9a5444', '#3a1614', '#0a0304'], h: 0.04, ext: 0.2, cx: L + 0.05, bevel: 0.01 });
  g.strokeStyle = rgba(warm, 0.8); g.lineWidth = 0.008;
  for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(L - 0.03, k * 0.08); g.lineTo(L + 0.2 - Math.abs(k) * 0.08, k * 0.025); g.stroke(); }
  // boiler: long armoured cylinder with bands
  g.save(); g.translate(0.18, 0);
  cylX(g, -0.42, 0.68, 0.2, ['#b0604a', '#4a1c18', '#0c0405'], 0.08, 0.06);
  for (const xx of [-0.3, -0.05, 0.2, 0.45]) { g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(xx, -0.2, 0.03, 0.4); g.fillStyle = rgba(warm, 0.35); g.fillRect(xx + 0.03, -0.2, 0.006, 0.4); }
  g.restore();
  // smokebox front: headlamp glaring forward
  body(g, () => circ(g, 0.8, 0, 0.13), { mat: ['#9a5444', '#3a1614', '#0a0304'], h: 0.06, ext: 0.14, cx: 0.8, bevel: 0.01 });
  lens(g, 0.9, 0, 0.04, '#FFB070', 1);
  // smokestack and steam dome
  body(g, () => circ(g, 0.62, 0, 0.1), { mat: ['#9a5444', '#3a1614', '#0a0304'], h: 0.3, ext: 0.1, cx: 0.62, bevel: 0.01 });
  circ(g, 0.62, 0, 0.065); g.fillStyle = '#100404'; g.fill();
  glowAt(g, 0.62, 0, 0.14, warm, 0.8);
  sphere(g, 0.2, 0, 0.09, ['#c08050', '#5a2a18', '#140604']);
  // armoured cab with gun slits and firebox glow at the rear
  const cab = () => rrect(g, -0.9, -0.3, 0.42, 0.6, 0.05);
  body(g, cab, { mat: ['#9a5444', '#3a1614', '#0a0304'], h: 0.2, ext: 0.35, cx: -0.69, bevel: 0.014 });
  edgeGlow(g, cab, col, 0.014, 0.1);
  rrect(g, -0.85, -0.25, 0.32, 0.5, 0.03); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.01; g.stroke();
  for (const s of [-1, 1]) { g.fillStyle = '#ffcf8a'; g.save(); g.shadowColor = warm; g.shadowBlur = 0.1 * PX; g.fillRect(-0.8, s * 0.26 - 0.008, 0.2, 0.016); g.restore(); }
  // firebox: hot slot between cab and boiler
  g.save(); g.shadowColor = '#FF8A2A'; g.shadowBlur = 0.2 * PX;
  const fg = g.createLinearGradient(-0.48, 0, -0.38, 0); fg.addColorStop(0, '#fff2c8'); fg.addColorStop(1, '#ff6a1a');
  g.fillStyle = fg; rrect(g, -0.48, -0.16, 0.08, 0.32, 0.02); g.fill(); g.restore();
  glowAt(g, -0.44, 0, 0.55, '#FF7A2A', 0.9);
  // gun turret on the cab roof
  body(g, () => circ(g, -0.69, 0, 0.12), { mat: ['#7a4436', '#2e1212', '#0a0404'], h: 0.08, ext: 0.12, cx: -0.69, bevel: 0.01 });
  cylX(g, -0.69, -0.4, 0.025, ['#7a4436', '#2e1212', '#0a0404'], 0.06, 0.01);
  for (let k = 0; k < 8; k++) { const a = (k * TAU) / 8; rivet(g, -0.69 + Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0.01); }
  // smoke plume from the stack, rolling back over the cab and downwind (drawn over the body)
  if (o.smoke !== false) {
    const rnd = mulberry32(77);
    for (let k = 0; k < 30; k++) {
      const t = k / 29;
      const px = 0.62 - t * 2.6 + (rnd() - 0.5) * 0.12, py = Math.pow(t, 0.9) * 0.45 + Math.sin(t * 6) * 0.1 * t + (rnd() - 0.5) * 0.2 * t;
      smokePuff(g, px, py, 0.08 + t * 0.4, (t < 0.45 ? 0.1 + t * 0.4 : 0.55 - t * 0.42) * (0.7 + rnd() * 0.5), mix('#8a7062', '#a8b6b6', t));
    }
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 6; k++) { const t = k / 5; smokePuff(g, 0.62 - t * 0.5, t * 0.03, 0.1 + t * 0.08, 0.16 * (1 - t), warm); }
    g.restore();
  }
  // health arc around the boss (stadium-shaped ellipse arc, as the game's boss ring)
  g.rotate(-ang);
  g.restore();
  g.save(); g.translate(x, y); g.scale(S, S); g.rotate(ang);
  const RX = 1.24, RY = 0.6;
  g.lineCap = 'round';
  g.lineWidth = 0.08; g.strokeStyle = 'rgba(20,4,10,0.85)';
  g.beginPath(); g.ellipse(0, 0, RX, RY, 0, 0, TAU); g.stroke();
  g.lineWidth = 0.05; g.strokeStyle = '#FF3D6A';
  g.save(); g.shadowColor = '#FF3D6A'; g.shadowBlur = 0.1 * S;
  const a0 = Math.PI * 1.5 - (Math.cos(ang) < 0 ? Math.PI : 0);
  g.beginPath(); g.ellipse(0, 0, RX, RY, 0, a0, a0 + TAU * hp); g.stroke(); g.restore();
  g.restore();
  PX = prevPX;
}

// ---------- the board ----------

interface Lamp { x: number; y: number }
const LAMPS: Lamp[] = [
  { x: 3.0, y: 1.97 }, { x: 6.0, y: 1.97 }, { x: 5.5, y: 3.03 }, { x: 9.03, y: 4.0 },
  { x: 7.0, y: 4.97 }, { x: 2.0, y: 6.03 }, { x: 0.97, y: 7.0 }, { x: 4.0, y: 7.97 }, { x: 7.5, y: 9.03 },
  { x: 9.03, y: 10.0 }, { x: 6.5, y: 12.03 }, { x: 3.97, y: 12.4 },
  // yard lamps off the street, wall lanterns at the tunnel mouth
  { x: 0.7, y: 0.6 }, { x: 2.3, y: 0.6 },
  { x: 8.3, y: 1.45 }, { x: 2.4, y: 12.0 }, { x: 8.0, y: 12.6 }, { x: 0.35, y: 11.95 },
];
function lampLight(x: number, y: number): number {
  let s = 0;
  for (const l of LAMPS) { const d = Math.hypot(x - l.x, y - l.y); if (d < 1.8) s += (1 - d / 1.8) ** 2; }
  return s;
}

function lanePath(g: G, path: Path, off = 0) {
  g.beginPath();
  for (let i = 0; i < path.n; i += 2) {
    const x = path.px[i] - path.ty[i] * off, y = path.py[i] + path.tx[i] * off;
    if (i) g.lineTo(x, y); else g.moveTo(x, y);
  }
  g.lineTo(path.px[path.n - 1] - path.ty[path.n - 1] * off, path.py[path.n - 1] + path.tx[path.n - 1] * off);
}

function jitter(hex: string, rnd: () => number, k: number) { return mix(hex, rnd() < 0.5 ? '#000000' : '#ffffff', rnd() * k); }

function cinder(g: G, x0: number, y0: number, x1: number, y1: number, rnd: () => number) {
  g.fillStyle = '#4c5452'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  const n = Math.floor((x1 - x0) * (y1 - y0) * 260);
  for (let i = 0; i < n; i++) {
    const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0);
    g.fillStyle = rnd() < 0.55 ? `rgba(0,0,0,${0.15 + rnd() * 0.3})` : `rgba(200,210,205,${0.05 + rnd() * 0.12})`;
    g.fillRect(x, y, 0.008 + rnd() * 0.016, 0.008 + rnd() * 0.016);
  }
  for (let i = 0; i < (x1 - x0) * (y1 - y0) * 1.2; i++) {
    const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0), r = 0.15 + rnd() * 0.4;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(0,0,0,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

function bricks(g: G, x0: number, y0: number, x1: number, y1: number, rnd: () => number, kind: 'basket' | 'bond') {
  g.save();
  rrect(g, x0, y0, x1 - x0, y1 - y0, 0.06); g.clip();
  g.fillStyle = '#2e2a28'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  const base = '#7c5444';
  const brick = (x: number, y: number, w: number, h: number) => {
    const m = 0.007;
    g.fillStyle = jitter(base, rnd, 0.28);
    g.fillRect(x + m, y + m, w - m * 2, h - m * 2);
    g.fillStyle = 'rgba(255,230,210,0.10)'; g.fillRect(x + m, y + m, w - m * 2, 0.007);
    g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(x + m, y + h - m - 0.008, w - m * 2, 0.008);
    if (rnd() < 0.08) { g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x + m, y + m, w - m * 2, h - m * 2); }
  };
  if (kind === 'basket') {
    const u = 0.2;
    for (let y = Math.floor(y0 / u) * u; y < y1; y += u) for (let x = Math.floor(x0 / u) * u; x < x1; x += u) {
      const odd = (Math.round(x / u) + Math.round(y / u)) % 2;
      if (odd) { brick(x, y, u, u / 2); brick(x, y + u / 2, u, u / 2); } else { brick(x, y, u / 2, u); brick(x + u / 2, y, u / 2, u); }
    }
  } else {
    const bh = 0.1, bw = 0.2;
    let row = 0;
    for (let y = Math.floor(y0 / bh) * bh; y < y1; y += bh, row++) for (let x = Math.floor(x0 / bw) * bw - (row % 2 ? bw / 2 : 0); x < x1; x += bw) brick(x, y, bw, bh);
  }
  // soot and wear
  for (let i = 0; i < (x1 - x0) * (y1 - y0) * 3; i++) {
    const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0), r = 0.1 + rnd() * 0.35;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(10,12,12,${0.15 + rnd() * 0.25})`); gr.addColorStop(1, 'rgba(10,12,12,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.restore();
  lotEdge(g, x0, y0, x1, y1);
}

function lotEdge(g: G, x0: number, y0: number, x1: number, y1: number) {
  // raised kerbstone around the lot: lit top-left, dark bottom-right
  rrect(g, x0, y0, x1 - x0, y1 - y0, 0.06); g.strokeStyle = '#151817'; g.lineWidth = 0.045; g.stroke();
  rrect(g, x0 + 0.012, y0 + 0.012, x1 - x0 - 0.024, y1 - y0 - 0.024, 0.05); g.strokeStyle = 'rgba(200,210,205,0.22)'; g.lineWidth = 0.012; g.stroke();
}

function ironDeck(g: G, x0: number, y0: number, x1: number, y1: number, rnd: () => number) {
  // raised cast-iron platform: chequer-plate panels in a staggered bond, riveted seams, rust
  dropShadow(g, () => rrect(g, x0, y0, x1 - x0, y1 - y0, 0.04), 0.05, 0.8);
  g.save();
  rrect(g, x0, y0, x1 - x0, y1 - y0, 0.04); g.clip();
  g.fillStyle = '#0c1010'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  const pw = 0.66, ph = 0.5;
  let row = 0;
  for (let y = y0; y < y1; y += ph, row++) for (let x = x0 - (row % 2 ? 0.33 : 0.1); x < x1; x += pw) {
    const m = 0.014;
    const b = 0.8 + rnd() * 0.35;
    const gr = g.createLinearGradient(x, y, x + pw * 0.4, y + ph);
    gr.addColorStop(0, mix('#7a8686', '#000', 1 - b * 0.9)); gr.addColorStop(1, mix('#525c5c', '#000', 1 - b * 0.9));
    g.fillStyle = gr; g.fillRect(x + m, y + m, pw - m * 2, ph - m * 2);
    // chequer tread: raised lozenges, lit on one side
    g.save(); g.beginPath(); g.rect(x + 0.03, y + 0.03, pw - 0.06, ph - 0.06); g.clip();
    let k = 0;
    for (let ty = y + 0.03; ty < y + ph; ty += 0.045, k++) for (let tx = x + 0.03 + (k % 2) * 0.0225; tx < x + pw; tx += 0.045) {
      const s = (k % 2) ? 1 : -1;
      g.beginPath(); g.moveTo(tx - 0.011, ty - 0.011 * s); g.lineTo(tx + 0.011, ty + 0.011 * s);
      g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 0.011; g.stroke();
      g.beginPath(); g.moveTo(tx - 0.011, ty - 0.011 * s - 0.005); g.lineTo(tx + 0.011, ty + 0.011 * s - 0.005);
      g.strokeStyle = 'rgba(230,240,235,0.16)'; g.lineWidth = 0.005; g.stroke();
    }
    g.restore();
    g.fillStyle = 'rgba(230,240,235,0.2)'; g.fillRect(x + m, y + m, pw - m * 2, 0.01); g.fillRect(x + m, y + m, 0.01, ph - m * 2);
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(x + m, y + ph - m - 0.012, pw - m * 2, 0.012); g.fillRect(x + pw - m - 0.012, y + m, 0.012, ph - m * 2);
    for (let q = 0; q < 4; q++) { const rx = x + 0.04 + (q * (pw - 0.08)) / 3; rivet(g, rx, y + 0.035, 0.013); rivet(g, rx, y + ph - 0.035, 0.013); }
    if (rnd() < 0.55) { const sx = x + rnd() * pw, sy = y + rnd() * ph, r = 0.08 + rnd() * 0.2; const rg = g.createRadialGradient(sx, sy, 0, sx, sy, r); rg.addColorStop(0, 'rgba(130,64,30,0.45)'); rg.addColorStop(1, 'rgba(130,64,30,0)'); g.fillStyle = rg; g.fillRect(sx - r, sy - r, r * 2, r * 2); }
  }
  g.restore();
  // steel angle frame around the deck
  rrect(g, x0, y0, x1 - x0, y1 - y0, 0.04); g.strokeStyle = '#1a2020'; g.lineWidth = 0.05; g.stroke();
  rrect(g, x0 + 0.015, y0 + 0.015, x1 - x0 - 0.03, y1 - y0 - 0.03, 0.035); g.strokeStyle = 'rgba(220,235,230,0.3)'; g.lineWidth = 0.012; g.stroke();
  for (let x = x0 + 0.1; x < x1 - 0.05; x += 0.2) { rivet(g, x, y0 + 0.012, 0.012); rivet(g, x, y1 - 0.012, 0.012); }
}

// Little survey studs at tile corners inside lots: hints of where towers go, without grid lines.
function studs(g: G, x0: number, y0: number, x1: number, y1: number) {
  for (let y = Math.ceil(y0 + 0.01); y < y1 - 0.01; y++) for (let x = Math.ceil(x0 + 0.01); x < x1 - 0.01; x++) {
    circ(g, x, y, 0.035); g.fillStyle = '#0c0e0e'; g.fill();
    rivet(g, x, y, 0.024, true);
  }
}

function laneSurface(g: G, path: Path, rnd: () => number) {
  const TW = 0.94;
  // gutter and kerb
  lanePath(g, path); g.strokeStyle = '#0d0f10'; g.lineWidth = TW + 0.1; g.stroke();
  lanePath(g, path); g.strokeStyle = '#8c9490'; g.lineWidth = TW + 0.04; g.stroke();
  lanePath(g, path); g.strokeStyle = '#2a2e2e'; g.lineWidth = TW - 0.04; g.stroke();
  // kerbstone joints
  for (const off of [-0.48, 0.48]) for (let i = 0; i < path.n; i += 6) {
    const x = path.px[i] - path.ty[i] * off, y = path.py[i] + path.tx[i] * off;
    g.beginPath(); g.moveTo(x - path.ty[i] * 0.025, y + path.tx[i] * 0.025); g.lineTo(x + path.ty[i] * 0.025, y - path.tx[i] * 0.025); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.008; g.stroke();
  }
  // granite setts in rows across the street
  g.save();
  lanePath(g, path); g.lineWidth = TW - 0.06; g.strokeStyle = '#000'; g.stroke();
  // clip to the lane by drawing into an offscreen mask is costly; use the stroke as clip region via path ops
  g.restore();
  const step = 0.105;
  let row = 0;
  for (let d = 0; d < path.len; d += step, row++) {
    const i = Math.min(path.n - 1, Math.round(d / 0.05));
    const px = path.px[i], py = path.py[i], tx = path.tx[i], ty = path.ty[i];
    const nx = -ty, ny = tx;
    let o = -0.43 + (row % 2 ? 0.05 : 0);
    while (o < 0.43) {
      const w = 0.085 + rnd() * 0.04;
      const c = Math.min(0.43, o + w) - 0.004;
      const mid = (o + c) / 2, half = (c - o) / 2;
      if (half > 0.015) {
        const cx = px + nx * mid, cy = py + ny * mid;
        g.save(); g.translate(cx, cy); g.transform(tx, ty, nx, ny, 0, 0);
        const v = rnd();
        g.fillStyle = mix(v < 0.5 ? '#6e7a78' : '#7c8480', '#000', rnd() * 0.35);
        rrect(g, -0.045, -half, 0.09, half * 2, 0.018); g.fill();
        g.fillStyle = 'rgba(230,240,235,0.13)'; rrect(g, -0.04, -half + 0.006, 0.03, half * 2 - 0.02, 0.01); g.fill();
        g.fillStyle = 'rgba(0,0,0,0.25)'; rrect(g, 0.012, -half + 0.01, 0.03, half * 2 - 0.016, 0.01); g.fill();
        g.restore();
      }
      o = c + 0.008;
    }
  }
  // tram rails: steel heads with a dark groove beside each, set in a band of long setts
  for (const off of [-0.17, 0.17]) {
    lanePath(g, path, off); g.strokeStyle = '#1a1c1c'; g.lineWidth = 0.06; g.stroke();
    lanePath(g, path, off + 0.012); g.strokeStyle = '#050606'; g.lineWidth = 0.02; g.stroke();
    lanePath(g, path, off - 0.012); g.strokeStyle = '#8a9696'; g.lineWidth = 0.02; g.stroke();
    lanePath(g, path, off - 0.018); g.strokeStyle = '#c4d0cc'; g.lineWidth = 0.006; g.stroke();
  }
}

function manhole(g: G, x: number, y: number) {
  circ(g, x, y, 0.15); g.fillStyle = '#0a0b0b'; g.fill();
  body(g, () => circ(g, x, y, 0.13), { mat: ['#6a7472', '#2a3030', '#0a0c0c'], h: 0, ext: 0.13, cx: x, cy: y, bevel: 0.01 });
  g.save(); circ(g, x, y, 0.11); g.clip();
  g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 0.01;
  for (let k = -5; k <= 5; k++) { g.beginPath(); g.moveTo(x + k * 0.022, y - 0.12); g.lineTo(x + k * 0.022, y + 0.12); g.stroke(); g.beginPath(); g.moveTo(x - 0.12, y + k * 0.022); g.lineTo(x + 0.12, y + k * 0.022); g.stroke(); }
  g.restore();
  circ(g, x, y, 0.11); g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 0.008; g.stroke();
  circ(g, x, y, 0.05); g.strokeStyle = 'rgba(180,190,185,0.3)'; g.lineWidth = 0.008; g.stroke();
}

function puddleShape(g: G, x: number, y: number, s: number, seed: number) {
  const rnd = mulberry32(seed);
  g.beginPath();
  for (let k = 0; k <= 24; k++) {
    const a = (k * TAU) / 24, r = s * (0.75 + rnd() * 0.4);
    const px = x + Math.cos(a) * r * 1.4, py = y + Math.sin(a) * r * 0.8;
    if (k) g.lineTo(px, py); else g.moveTo(px, py);
  }
  g.closePath();
}

function chimneyTop(g: G, x: number, y: number, r: number, h = 0.9) {
  body(g, () => circ(g, x, y, r), { mat: BRICK, h, ext: r, cx: x, cy: y, bevel: 0.014 });
  g.save(); circ(g, x, y, r); g.clip();
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.006;
  for (let k = 0; k < 24; k++) { const a = (k * TAU) / 24; g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.stroke(); }
  g.restore();
  circ(g, x, y, r * 0.86); g.strokeStyle = '#141616'; g.lineWidth = 0.025; g.stroke();
  circ(g, x, y, r * 0.58); g.fillStyle = '#030303'; g.fill();
}

function sawRoof(g: G, x0: number, y0: number, x1: number, y1: number, teethH: number) {
  body(g, () => rrect(g, x0, y0, x1 - x0, y1 - y0, 0.02), { mat: BRICK, h: 0.35, ext: 1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, bevel: 0.016 });
  for (let ty = y0 + 0.06; ty + teethH <= y1 - 0.04; ty += teethH) {
    const gr = g.createLinearGradient(0, ty + teethH, 0, ty);
    gr.addColorStop(0, '#2a3234'); gr.addColorStop(0.8, '#8a9696'); gr.addColorStop(1, '#b0bcbc');
    g.fillStyle = gr; g.fillRect(x0 + 0.06, ty, x1 - x0 - 0.12, teethH - 0.07);
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 0.006;
    for (let x = x0 + 0.1; x < x1 - 0.08; x += 0.09) { g.beginPath(); g.moveTo(x, ty); g.lineTo(x, ty + teethH - 0.07); g.stroke(); }
    // north-light glazing
    g.fillStyle = '#8aa0a0'; g.fillRect(x0 + 0.06, ty + teethH - 0.07, x1 - x0 - 0.12, 0.055);
    g.fillStyle = 'rgba(10,14,14,0.85)';
    for (let x = x0 + 0.06; x < x1 - 0.06; x += 0.07) g.fillRect(x, ty + teethH - 0.07, 0.012, 0.055);
    g.fillStyle = 'rgba(0,0,0,0.7)'; g.fillRect(x0 + 0.06, ty + teethH - 0.015, x1 - x0 - 0.12, 0.012);
  }
}

function factoryFront(g: G, x0: number, x1: number, yTop: number, yBot: number, rnd: () => number) {
  // the mill's long brick front, seen slightly from the front, with tall gas-lit windows and a loading door
  archFace(g, x0, x1, yTop, yBot, 7.35, 7.85, rnd, () => {
    g.fillStyle = '#0a0c0a'; g.fillRect(7.3, yTop, 0.6, yBot - yTop);
    g.fillStyle = 'rgba(160,220,170,0.25)'; g.fillRect(7.35, yTop + 0.12, 0.5, yBot - yTop - 0.12);
  });
  for (let x = x0 + 0.25; x < x1 - 0.1; x += 0.36) {
    if (Math.abs(x - 7.6) < 0.4) continue;
    g.fillStyle = '#081010'; g.fillRect(x - 0.06, yTop + 0.06, 0.12, yBot - yTop - 0.1);
    g.fillStyle = '#9adcb0'; g.fillRect(x - 0.05, yTop + 0.07, 0.1, yBot - yTop - 0.12);
    g.fillStyle = 'rgba(8,14,12,0.9)'; g.fillRect(x - 0.005, yTop + 0.07, 0.01, yBot - yTop - 0.12); g.fillRect(x - 0.05, (yTop + yBot) / 2, 0.1, 0.01);
  }
}

function coalHeap(g: G, x: number, y: number, rx: number, ry: number, seed: number) {
  const rnd = mulberry32(seed);
  dropShadow(g, () => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); }, 0.08, 0.8);
  const gr = g.createRadialGradient(x - rx * 0.3, y - ry * 0.3, 0, x, y, Math.max(rx, ry));
  gr.addColorStop(0, '#5a6062'); gr.addColorStop(1, '#141618');
  g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fillStyle = gr; g.fill();
  for (let i = 0; i < 160; i++) {
    const a = rnd() * TAU, f = Math.sqrt(rnd());
    const px = x + Math.cos(a) * rx * f, py = y + Math.sin(a) * ry * f, s = 0.015 + rnd() * 0.03;
    ngon(g, 5, s, rnd() * TAU, px, py);
    g.fillStyle = mix('#4a5052', '#000', rnd() * 0.6 + (f * 0.3)); g.fill();
    if (rnd() < 0.55) { g.fillStyle = `rgba(210,230,230,${0.3 + (1 - f) * 0.4})`; g.fillRect(px - s * 0.4, py - s * 0.5, s * 0.6, s * 0.3); }
  }
}

function crate(g: G, x: number, y: number, s: number, rot: number) {
  g.save(); g.translate(x, y); g.rotate(rot);
  const sh = () => rrect(g, -s / 2, -s / 2, s, s, 0.01);
  body(g, sh, { mat: WOOD, h: 0.08, ext: s, bevel: 0.01 });
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.008;
  for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(-s / 2, -s / 2 + (k * s) / 4); g.lineTo(s / 2, -s / 2 + (k * s) / 4); g.stroke(); }
  g.beginPath(); g.moveTo(-s / 2 + 0.02, -s / 2 + 0.02); g.lineTo(s / 2 - 0.02, s / 2 - 0.02); g.strokeStyle = 'rgba(160,120,80,0.4)'; g.lineWidth = 0.014; g.stroke();
  g.restore();
}

function barrel(g: G, x: number, y: number, r: number) {
  dropShadow(g, () => circ(g, x, y, r), 0.12);
  sphere(g, x, y, r, WOOD);
  for (const f of [0.92, 0.6]) { circ(g, x, y, r * f); g.strokeStyle = '#141616'; g.lineWidth = r * 0.14; g.stroke(); g.strokeStyle = 'rgba(190,200,195,0.25)'; g.lineWidth = r * 0.04; g.stroke(); }
  circ(g, x + r * 0.3, y - r * 0.1, r * 0.1); g.fillStyle = '#0a0806'; g.fill();
}

function fence(g: G, pts: [number, number][]) {
  const p = () => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); };
  g.save(); g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 0.03 * PX; g.shadowOffsetX = 0.05 * PX; g.shadowOffsetY = 0.08 * PX;
  p(); g.strokeStyle = '#141818'; g.lineWidth = 0.022; g.stroke(); g.restore();
  p(); g.strokeStyle = 'rgba(170,185,180,0.25)'; g.lineWidth = 0.007; g.stroke();
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.09);
    for (let k = 0; k <= n; k++) { const x = ax + ((bx - ax) * k) / n, y = ay + ((by - ay) * k) / n; circ(g, x, y, k % 6 === 0 ? 0.03 : 0.016); g.fillStyle = k % 6 === 0 ? '#2a3030' : '#1c2020'; g.fill(); }
  }
}

function pipeRun(g: G, pts: [number, number][], w: number) {
  const p = () => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); };
  g.save(); g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 0.06 * PX; g.shadowOffsetX = 0.06 * PX; g.shadowOffsetY = 0.1 * PX;
  p(); g.strokeStyle = '#101212'; g.lineWidth = w; g.lineJoin = 'round'; g.stroke(); g.restore();
  p(); g.strokeStyle = '#3e4646'; g.lineWidth = w * 0.85; g.stroke();
  g.save(); g.translate(-w * 0.18, -w * 0.18); p(); g.strokeStyle = 'rgba(200,215,210,0.35)'; g.lineWidth = w * 0.2; g.stroke(); g.restore();
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const L = Math.hypot(bx - ax, by - ay), n = Math.floor(L / 0.45);
    for (let k = 1; k <= n; k++) {
      const x = ax + ((bx - ax) * k) / (n + 1), y = ay + ((by - ay) * k) / (n + 1);
      const nx = -(by - ay) / L, ny = (bx - ax) / L;
      g.beginPath(); g.moveTo(x - nx * w * 0.6, y - ny * w * 0.6); g.lineTo(x + nx * w * 0.6, y + ny * w * 0.6);
      g.strokeStyle = '#1a1e1e'; g.lineWidth = w * 0.35; g.stroke();
      g.strokeStyle = 'rgba(200,215,210,0.25)'; g.lineWidth = w * 0.08; g.stroke();
    }
  }
}

function gasometer(g: G, x: number, y: number, R: number) {
  // gas holder bell inside a ring of cast-iron guide columns
  dropShadow(g, () => circ(g, x, y, R * 0.9), 0.4, 0.8);
  sphere(g, x, y, R * 0.88, ['#a8b6b4', '#4e5c5a', '#141a1a']);
  g.save(); circ(g, x, y, R * 0.88); g.clip();
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.01;
  for (let k = 0; k < 24; k++) { const a = (k * TAU) / 24; g.beginPath(); g.moveTo(x + Math.cos(a) * R * 0.2, y + Math.sin(a) * R * 0.2); g.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R); g.stroke(); }
  for (const f of [0.35, 0.6, 0.8]) { circ(g, x, y, R * f); g.stroke(); }
  g.restore();
  circ(g, x, y, R * 0.12); g.fillStyle = '#1a1e1e'; g.fill();
  const ring = () => circ(g, x, y, R);
  g.save(); g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 0.05 * PX; g.shadowOffsetX = 0.15 * PX; g.shadowOffsetY = 0.25 * PX;
  ring(); g.strokeStyle = '#161a1a'; g.lineWidth = 0.05; g.stroke(); g.restore();
  // lattice girder ring
  for (let k = 0; k < 48; k++) { const a = (k * TAU) / 48, b = ((k + 1) * TAU) / 48; g.beginPath(); g.moveTo(x + Math.cos(a) * (R - 0.025), y + Math.sin(a) * (R - 0.025)); g.lineTo(x + Math.cos(b) * (R + 0.025), y + Math.sin(b) * (R + 0.025)); g.strokeStyle = 'rgba(150,165,160,0.35)'; g.lineWidth = 0.006; g.stroke(); }
  for (let k = 0; k < 12; k++) {
    const a = (k * TAU) / 12, cx = x + Math.cos(a) * R, cy = y + Math.sin(a) * R;
    body(g, () => rrect(g, cx - 0.045, cy - 0.045, 0.09, 0.09, 0.01), { mat: IRON, h: 0.5, ext: 0.06, cx, cy, bevel: 0.01 });
  }
}

function waterTower(g: G, x: number, y: number, R: number) {
  // legs and braces poke out beyond the tank
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * TAU) / 4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * R * 1.25, y + Math.sin(a) * R * 1.25); g.strokeStyle = '#161a1a'; g.lineWidth = 0.05; g.stroke();
    body(g, () => rrect(g, x + Math.cos(a) * R * 1.25 - 0.04, y + Math.sin(a) * R * 1.25 - 0.04, 0.08, 0.08, 0.01), { mat: IRON, h: 0.02, ext: 0.05, bevel: 0.006 });
  }
  dropShadow(g, () => circ(g, x, y, R), 0.8, 0.75);
  body(g, () => circ(g, x, y, R), { mat: ['#9a7e66', '#4a3a30', '#120d0b'], h: 0, ext: R, cx: x, cy: y, bevel: 0.016 });
  // conical roof
  g.save(); circ(g, x, y, R * 0.92); g.clip();
  const [lx, ly] = [-0.7, -0.7];
  const cg = g.createRadialGradient(x + lx * R * 0.3, y + ly * R * 0.3, 0, x, y, R);
  cg.addColorStop(0, '#8a9696'); cg.addColorStop(1, '#1e2424');
  g.fillStyle = cg; g.fillRect(x - R, y - R, R * 2, R * 2);
  g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 0.008;
  for (let k = 0; k < 16; k++) { const a = (k * TAU) / 16; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R); g.stroke(); }
  g.restore();
  for (let k = 0; k < 20; k++) { const a = (k * TAU) / 20; rivet(g, x + Math.cos(a) * R * 0.96, y + Math.sin(a) * R * 0.96, 0.012); }
  sphere(g, x, y, 0.05, IRON);
}

// Brick facade seen slightly from the front (as walls in top-down games are), with an arched opening.
function archFace(g: G, x0: number, x1: number, yTop: number, yBot: number, ax0: number, ax1: number, rnd: () => number, inner: (clip: () => void) => void) {
  const ar = (ax1 - ax0) / 2, acx = (ax0 + ax1) / 2, springY = yTop + 0.1 + ar * 0.9;
  const opening = () => { g.beginPath(); g.moveTo(ax0, yBot + 0.01); g.lineTo(ax0, springY); g.ellipse(acx, springY, ar, ar * 0.9, 0, Math.PI, 0); g.lineTo(ax1, yBot + 0.01); g.closePath(); };
  // face
  dropShadow(g, () => rrect(g, x0, yTop, x1 - x0, yBot - yTop, 0.02), 0.08, 0.8);
  const fg = g.createLinearGradient(0, yTop, 0, yBot);
  fg.addColorStop(0, '#9a5a46'); fg.addColorStop(1, '#5a3024');
  g.save();
  g.beginPath(); g.rect(x0, yTop, x1 - x0, yBot - yTop);
  g.moveTo(ax0, yBot + 0.01); g.lineTo(ax1, yBot + 0.01); g.lineTo(ax1, springY); g.ellipse(acx, springY, ar, ar * 0.9, 0, 0, Math.PI, true); g.closePath();
  g.fillStyle = fg; g.fill('evenodd');
  g.clip('evenodd');
  // brick courses
  const bh = 0.055;
  let row = 0;
  for (let y = yTop; y < yBot; y += bh, row++) {
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x0, y, x1 - x0, 0.008);
    for (let x = x0 + (row % 2 ? 0.06 : 0); x < x1; x += 0.12) { g.fillRect(x, y, 0.008, bh); if (rnd() < 0.25) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.25})`; g.fillRect(x + 0.01, y + 0.01, 0.11, bh - 0.01); g.fillStyle = 'rgba(0,0,0,0.35)'; } }
  }
  // soot streaks down the face
  for (let i = 0; i < 10; i++) { const x = x0 + rnd() * (x1 - x0); const sg = g.createLinearGradient(0, yTop, 0, yBot); sg.addColorStop(0, 'rgba(0,0,0,0.35)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sg; g.fillRect(x, yTop, 0.05 + rnd() * 0.1, yBot - yTop); }
  g.restore();
  // what is inside the opening
  g.save(); opening(); g.clip(); inner(opening); g.restore();
  // voussoirs around the arch + keystone
  for (let k = 0; k <= 12; k++) {
    const a = Math.PI + (k * Math.PI) / 12;
    const c = Math.cos(a), s = Math.sin(a);
    g.beginPath();
    g.moveTo(acx + c * ar, springY + s * ar * 0.9); g.lineTo(acx + c * (ar + 0.1), springY + s * (ar + 0.1) * 0.9);
    g.strokeStyle = k === 6 ? '#c8c4b8' : k % 2 ? '#8a8a82' : '#a4a298'; g.lineWidth = 0.075; g.lineCap = 'butt'; g.stroke();
  }
  g.lineCap = 'round';
  g.beginPath(); g.ellipse(acx, springY, ar, ar * 0.9, 0, Math.PI, 0); g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 0.012; g.stroke();
  for (const x of [ax0 - 0.05, ax1 + 0.05]) { g.fillStyle = '#8a8a82'; g.fillRect(x - 0.05, springY - 0.02, 0.1, yBot - springY + 0.02); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x + 0.03, springY - 0.02, 0.02, yBot - springY + 0.02); }
  // coping on top
  rrect(g, x0 - 0.03, yTop - 0.06, x1 - x0 + 0.06, 0.08, 0.015); g.fillStyle = '#8e948e'; g.fill();
  g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x0 - 0.02, yTop - 0.055, x1 - x0 + 0.04, 0.014);
  g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(x0 - 0.03, yTop + 0.01, x1 - x0 + 0.06, 0.012);
}

function tunnel(g: G, rnd: () => number) {
  // embankment above the portal (rough soot and scrub), then the portal face with the rail tunnel mouth
  g.save();
  g.beginPath(); g.rect(-0.1, -0.1, 3.2, 0.2);
  g.fillStyle = '#343a36'; g.fill(); g.clip();
  for (let i = 0; i < 500; i++) { const x = rnd() * 3.2, y = rnd() * 0.2; g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.45)' : 'rgba(150,175,150,0.14)'; g.fillRect(x, y, 0.025, 0.025); }
  g.restore();
  archFace(g, 0.12, 2.88, 0.1, 0.86, 1.04, 1.96, rnd, () => {
    const tg = g.createLinearGradient(0, 0.2, 0, 0.9);
    tg.addColorStop(0, '#000000'); tg.addColorStop(0.75, '#060404'); tg.addColorStop(1, '#2a1a14');
    g.fillStyle = tg; g.fillRect(1.0, 0.1, 1.0, 0.8);
    // rails running into the dark
    for (const x of [1.33, 1.67]) { const rg = g.createLinearGradient(0, 0.5, 0, 0.9); rg.addColorStop(0, 'rgba(150,160,160,0)'); rg.addColorStop(1, 'rgba(150,160,160,0.6)'); g.fillStyle = rg; g.fillRect(x - 0.01, 0.5, 0.02, 0.4); }
  });
  // wing walls angled away
  for (const [ax, bx] of [[0.14, -0.12], [2.86, 3.12]]) {
    g.beginPath(); g.moveTo(ax, 0.86); g.lineTo(bx, 1.5); g.strokeStyle = '#100c0a'; g.lineWidth = 0.16; g.stroke();
    g.strokeStyle = '#6a4234'; g.lineWidth = 0.12; g.stroke();
    g.strokeStyle = '#8e948e'; g.lineWidth = 0.035; g.stroke();
  }
  // date stone
  rrect(g, 2.2, 0.22, 0.42, 0.13, 0.01); g.fillStyle = '#a8a69c'; g.fill();
  g.fillStyle = '#2a2a28'; g.font = 'bold 0.085px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('1880', 2.41, 0.29);
  // wall lanterns either side of the mouth
  for (const x of [0.7, 2.3]) { body(g, () => rrect(g, x - 0.05, 0.5, 0.1, 0.12, 0.02), { mat: IRON, h: 0.05, ext: 0.08, cx: x, cy: 0.56, bevel: 0.006 }); }
}

function powerStation(g: G, rnd: () => number) {
  // boiler house at the exit: slate roof running off the board, brick front facing up the lane,
  // tall arched windows lit by the furnaces, and the great furnace door where the lane ends
  const x0 = 2.6, x1 = 6.35, yF = 13.3, yR = 13.78;
  body(g, () => rrect(g, x0, yR - 0.02, x1 - x0, 0.6, 0.02), { mat: ['#7a8686', '#2e3638', '#0c1010'], h: 0.3, ext: 1.6, cx: (x0 + x1) / 2, cy: yR + 0.2, bevel: 0.016 });
  g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 0.006;
  for (let y = yR + 0.04; y < 14; y += 0.05) { g.beginPath(); g.moveTo(x0 + 0.02, y); g.lineTo(x1 - 0.02, y); g.stroke(); }
  archFace(g, x0, x1, yF, yR, 4.08, 4.92, rnd, (open) => {
    const fg = g.createLinearGradient(0, yF, 0, yR);
    fg.addColorStop(0, '#ffe2a0'); fg.addColorStop(0.5, '#ff9a3c'); fg.addColorStop(1, '#c8401a');
    g.fillStyle = fg; g.fillRect(4.0, yF, 1.0, 0.6);
    g.fillStyle = 'rgba(40,10,0,0.75)'; for (let k = 1; k < 8; k++) g.fillRect(4.08 + k * 0.105, yF, 0.016, 0.6);
    g.fillStyle = 'rgba(40,10,0,0.6)'; g.fillRect(4.0, yF + 0.28, 1.0, 0.016);
    void open;
  });
  // arched windows with warm glow
  for (const wx of [2.85, 3.25, 3.65, 5.35, 5.75, 6.15]) {
    const w = 0.2, top = yF + 0.1, bot = yR - 0.08;
    g.beginPath(); g.moveTo(wx - w / 2, bot); g.lineTo(wx - w / 2, top + w / 2); g.arc(wx, top + w / 2, w / 2, Math.PI, 0); g.lineTo(wx + w / 2, bot); g.closePath();
    g.fillStyle = '#1a0c06'; g.fill();
    g.save(); g.clip();
    const wg = g.createLinearGradient(0, top, 0, bot); wg.addColorStop(0, 'rgba(255,170,80,0.5)'); wg.addColorStop(1, 'rgba(255,120,40,0.85)');
    g.fillStyle = wg; g.fillRect(wx - w, top, w * 2, bot - top);
    g.fillStyle = 'rgba(20,8,2,0.85)'; g.fillRect(wx - 0.006, top, 0.012, bot - top);
    for (let y = top + 0.1; y < bot; y += 0.08) g.fillRect(wx - w, y, w * 2, 0.01);
    g.restore();
  }
  chimneyTop(g, 3.25, 13.95, 0.2, 1.3);
  chimneyTop(g, 5.75, 13.95, 0.2, 1.3);
}

function flywheel(g: G, x: number, y: number, R: number) {
  // engine pit with the great flywheel (roof cut away)
  rrect(g, x - R - 0.12, y - R - 0.1, R * 2 + 0.24, R * 2 + 0.2, 0.04); g.fillStyle = '#060707'; g.fill();
  rrect(g, x - R - 0.12, y - R - 0.1, R * 2 + 0.24, R * 2 + 0.2, 0.04); g.strokeStyle = '#6a3a2c'; g.lineWidth = 0.06; g.stroke();
  dropShadow(g, () => { g.beginPath(); g.arc(x, y, R, 0, TAU); g.arc(x, y, R - 0.09, 0, TAU, true); }, 0.15);
  for (let k = 0; k < 8; k++) {
    const a = (k * TAU) / 8 + 0.2;
    g.beginPath(); g.moveTo(x + Math.cos(a) * 0.08, y + Math.sin(a) * 0.08); g.lineTo(x + Math.cos(a) * (R - 0.06), y + Math.sin(a) * (R - 0.06));
    g.strokeStyle = '#0c0e0e'; g.lineWidth = 0.07; g.stroke();
    g.strokeStyle = '#4a5454'; g.lineWidth = 0.045; g.stroke();
    g.strokeStyle = 'rgba(220,230,225,0.25)'; g.lineWidth = 0.012; g.stroke();
  }
  const [lx, ly] = [-0.7, -0.7];
  const rg = g.createLinearGradient(x + lx * R, y + ly * R, x - lx * R, y - ly * R);
  rg.addColorStop(0, '#9aa6a6'); rg.addColorStop(0.5, '#3a4444'); rg.addColorStop(1, '#0a0c0c');
  g.beginPath(); g.arc(x, y, R, 0, TAU); g.arc(x, y, R - 0.09, 0, TAU, true); g.fillStyle = rg; g.fill('evenodd');
  for (let k = 0; k < 24; k++) { const a = (k * TAU) / 24; rivet(g, x + Math.cos(a) * (R - 0.045), y + Math.sin(a) * (R - 0.045), 0.01); }
  sphere(g, x, y, 0.1, BRASS);
  // motion streaks
  g.save(); g.globalAlpha = 0.25;
  g.beginPath(); g.arc(x, y, R - 0.2, 0.3, 1.6); g.strokeStyle = '#c8d4d0'; g.lineWidth = 0.01; g.stroke();
  g.beginPath(); g.arc(x, y, R - 0.3, 3.4, 4.6); g.stroke();
  g.restore();
}

function lampPost(g: G, x: number, y: number) {
  // seen from above: lantern cap with a glowing glass ring, bracket shadow
  dropShadow(g, () => circ(g, x, y, 0.06), 0.5, 0.6);
  g.save(); g.shadowColor = GAS; g.shadowBlur = 0.15 * PX;
  ngon(g, 6, 0.075, 0, x, y); g.fillStyle = mix(GAS, '#ffffff', 0.4); g.fill(); g.restore();
  body(g, () => ngon(g, 6, 0.05, 0, x, y), { mat: ['#4a5450', '#1a1e1c', '#060807'], h: 0, ext: 0.06, cx: x, cy: y, bevel: 0.006 });
  sphere(g, x, y, 0.016, BRASS);
}

function smokeTrail(g: G, x: number, y: number, rnd: () => number, len = 2.2, dir = 0.35, scale = 1) {
  // billowing plume that meanders downwind and thins out
  const n = 34;
  for (let k = 0; k < n; k++) {
    const t = k / (n - 1);
    const wob = Math.sin(t * 7 + x) * 0.22 * t;
    const px = x + Math.cos(dir) * t * len - Math.sin(dir) * wob + (rnd() - 0.5) * 0.25 * t;
    const py = y + Math.sin(dir) * t * len + Math.cos(dir) * wob + (rnd() - 0.5) * 0.25 * t;
    const r = (0.1 + t * 0.45) * scale * (0.7 + rnd() * 0.6);
    smokePuff(g, px, py, r, 0.26 * (1 - t * 0.85) * (0.6 + rnd() * 0.6), mix('#5a5650', '#90a0a0', t));
  }
}

function lightMap(W: number, H: number, S: number, path: Path, foes: Enemy[]): HTMLCanvasElement {
  const c = makeCanvas(W, H);
  const g = c.getContext('2d')!;
  // cool, sooty teal ambient (darker towards the edges)
  g.fillStyle = 'rgb(56,78,86)'; g.fillRect(0, 0, W, H);
  g.setTransform(S, 0, 0, S, 0, 0);
  g.globalCompositeOperation = 'lighter';
  const pool = (x: number, y: number, r: number, col: string, a: number) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, rgba(col, a)); gr.addColorStop(0.3, rgba(col, a * 0.55)); gr.addColorStop(0.65, rgba(col, a * 0.18)); gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  for (const l of LAMPS) pool(l.x, l.y, 1.9, '#9cf0a4', 1.0);
  for (const l of LAMPS) pool(l.x, l.y, 0.8, '#f0ffe8', 0.8);
  // furnace at the power station
  pool(4.5, 13.3, 2.6, '#ff8a30', 1.0);
  pool(4.5, 13.3, 0.8, '#ffc070', 0.7);
  // the swarm lights the cobbles warm
  for (const e of foes) pool(e.x, e.y, e.r * 4, '#ff6a20', 0.22);
  // tower light pools in role colours
  for (const [role, c0, r0] of PLACEMENTS) pool(c0 + 0.5, r0 + 0.5, 1.2, ROLE_COLOR[role], 0.42);
  // edge falloff
  g.globalCompositeOperation = 'multiply';
  g.setTransform(1, 0, 0, 1, 0, 0);
  const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.55);
  vg.addColorStop(0, '#ffffff'); vg.addColorStop(1, '#a0a8ac');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  void path;
  return c;
}

function makeSwarm(path: Path, bossD: number): Enemy[] {
  const rnd = mulberry32(31337);
  const out: Enemy[] = [];
  const P: PathPoint = { x: 0, y: 0, hx: 1, hy: 0 };
  const types: Foe[] = [];
  for (let i = 0; i < 120; i++) {
    const r = rnd();
    types.push(r < 0.42 ? 'mite' : r < 0.66 ? 'spark' : r < 0.8 ? 'runner' : r < 0.87 ? 'rivet' : r < 0.93 ? 'gear' : r < 0.97 ? 'splitter' : 'healer');
  }
  // clumped stream: groups along the lane, a gap around the boss
  let d = 0.2;
  for (let i = 0; i < types.length; i++) {
    d += 0.12 + rnd() * 0.32 + (rnd() < 0.08 ? 0.9 : 0);
    if (Math.abs(d - bossD) < 1.25) d = bossD + 1.25 + rnd() * 0.2;
    if (d > path.len - 1.6) break;
    const type = types[i];
    const rad = FOE_R[type];
    path.at(d, (rnd() - 0.5) * (0.62 - rad), P);
    out.push({ x: P.x, y: P.y, hx: P.hx, hy: P.hy, type, r: rad, d });
  }
  return out;
}

export interface BoardOpts { towers?: boolean; swarm?: boolean; effects?: boolean }

export function paintBoard(cv: HTMLCanvasElement, o: BoardOpts = {}) {
  const S = TILE, W = COLS * S, H = ROWS * S;
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  PX = S;
  const path = buildPath();
  const rnd = mulberry32(1880);
  const P: PathPoint = { x: 0, y: 0, hx: 1, hy: 0 };
  const bossD = 17.6;
  const foes = o.swarm === false ? [] : makeSwarm(path, bossD);
  g.lineJoin = 'round'; g.lineCap = 'round';

  // ===== 1. albedo =====
  g.setTransform(S, 0, 0, S, 0, 0);
  cinder(g, 0, 0, COLS, ROWS, rnd);
  // lots
  const lot = (x0: number, y0: number, x1: number, y1: number, kind: 'basket' | 'bond' | 'iron') => {
    const m = 0.06;
    if (kind === 'iron') ironDeck(g, x0 + m, y0 + m, x1 - m, y1 - m, rnd); else bricks(g, x0 + m, y0 + m, x1 - m, y1 - m, rnd, kind);
    studs(g, x0, y0, x1, y1);
  };
  lot(2, 0.7, 5, 2, 'bond');
  lot(0, 3, 3, 5, 'basket');
  lot(3, 3, 5, 5, 'iron');
  lot(5, 3, 8, 5, 'basket');
  lot(9, 1.2, 10, 7, 'bond');
  lot(2, 6, 5, 8, 'iron');
  lot(5, 6, 8, 8, 'bond');
  lot(8, 6, 10, 8, 'basket');
  lot(0, 9, 2, 11, 'bond');
  lot(2, 9, 4, 11, 'iron');
  lot(4, 9, 8, 11, 'basket');
  lot(9, 8, 10, 12, 'bond');
  lot(0, 5, 1, 9, 'bond');
  lot(5, 12, 8, 13.4, 'bond');
  // street
  laneSurface(g, path, rnd);
  for (const d of [4.2, 11.0, 21.8, 27.0, 34.6]) { path.at(d, 0, P); manhole(g, P.x, P.y); }
  // wet patches (darker, glossy)
  const wet: [number, number, number][] = [];
  for (const d of [2.0, 7.5, 14.0, 19.6, 25.0, 31.5, 36.5]) { path.at(d, (rnd() - 0.5) * 0.3, P); wet.push([P.x, P.y, 0.13 + rnd() * 0.08]); }
  wet.push([7.2, 4.65, 0.2], [2.55, 7.6, 0.18], [6.2, 10.7, 0.2], [9.5, 9.4, 0.16], [1.4, 3.6, 0.17]);
  for (const [x, y, s] of wet) { puddleShape(g, x, y, s, Math.floor(x * 100 + y)); g.fillStyle = 'rgba(4,8,10,0.75)'; g.fill(); }
  // scenery
  sawRoof(g, 5.05, -0.2, 10.2, 0.98, 0.36);
  factoryFront(g, 5.05, 10.2, 0.98, 1.32, rnd);
  fence(g, [[5.0, 1.42], [10.1, 1.42]]);
  fence(g, [[0.15, 0.75], [0.15, 2.9]]);
  fence(g, [[9.85, 8.1], [9.85, 11.9]]);
  chimneyTop(g, 9.5, 2.1, 0.22, 1.4);
  chimneyTop(g, 0.5, 9.45, 0.2, 1.2);
  coalHeap(g, 0.5, 3.6, 0.36, 0.5, 5);
  coalHeap(g, 9.5, 5.6, 0.32, 0.6, 9);
  coalHeap(g, 2.45, 13.2, 0.28, 0.22, 13);
  crate(g, 0.32, 10.35, 0.24, 0.1); crate(g, 0.5, 10.66, 0.2, -0.2); crate(g, 2.4, 1.0, 0.22, 0.05); crate(g, 7.6, 6.3, 0.2, 0.3);
  crate(g, 9.3, 12.2, 0.2, 0.2);
  barrel(g, 2.16, 9.18, 0.075); barrel(g, 2.33, 9.13, 0.07); barrel(g, 9.82, 8.2, 0.075); barrel(g, 7.84, 3.17, 0.07); barrel(g, 0.18, 7.8, 0.07);
  pipeRun(g, [[6.2, 13.05], [7.0, 12.55], [8.35, 12.55]], 0.09);
  pipeRun(g, [[-0.1, 11.45], [1.2, 11.45], [1.2, 12.1]], 0.08);
  gasometer(g, 1.25, 12.95, 0.92);
  waterTower(g, 8.95, 13.1, 0.48);
  tunnel(g, rnd);
  powerStation(g, rnd);
  flywheel(g, 7.1, 13.55, 0.48);

  // ===== 2. light =====
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'multiply';
  g.drawImage(lightMap(W, H, S, path, foes), 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.setTransform(S, 0, 0, S, 0, 0);

  // ===== 3. emissive + reflections =====
  g.save(); g.globalCompositeOperation = 'lighter';
  // rail and puddle specular from the gas lamps
  for (const off of [-0.186, 0.154]) {
    for (let i = 0; i < path.n - 2; i += 2) {
      const x = path.px[i] - path.ty[i] * off, y = path.py[i] + path.tx[i] * off;
      const L = lampLight(x, y);
      if (L < 0.02) continue;
      g.strokeStyle = rgba('#c8ffcc', Math.min(0.7, L * 0.6));
      g.lineWidth = 0.012;
      g.beginPath(); g.moveTo(x, y); g.lineTo(path.px[i + 2] - path.ty[i + 2] * off, path.py[i + 2] + path.tx[i + 2] * off); g.stroke();
    }
  }
  for (const [x, y, s] of wet) {
    const L = lampLight(x, y);
    g.save(); puddleShape(g, x, y, s, Math.floor(x * 100 + y)); g.clip();
    // the nearest lamp mirrored in the water, plus a cool sheen
    let best = LAMPS[0], bd = 1e9; for (const l of LAMPS) { const d = Math.hypot(l.x - x, l.y - y); if (d < bd) { bd = d; best = l; } }
    const ax = (best.x - x) / (bd || 1), ay = (best.y - y) / (bd || 1);
    const rx = x + ax * s * 0.55, ry = y + ay * s * 0.35;
    g.fillStyle = 'rgba(70,120,130,0.10)'; g.fillRect(x - s * 2, y - s * 2, s * 4, s * 4);
    const rg = g.createRadialGradient(rx, ry, 0, rx, ry, s * 0.9);
    const k = Math.min(1, L + 0.3);
    rg.addColorStop(0, rgba('#f0fff0', 0.9 * k)); rg.addColorStop(0.2, rgba(GAS, 0.5 * k)); rg.addColorStop(1, rgba(GAS, 0));
    g.fillStyle = rg; g.fillRect(x - s * 2, y - s * 2, s * 4, s * 4);
    g.restore();
    puddleShape(g, x, y, s, Math.floor(x * 100 + y)); g.strokeStyle = rgba(GAS, 0.18 * k); g.lineWidth = 0.008; g.stroke();
  }
  g.restore();
  // factory skylights faintly lit from inside (cool, not warm)
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let ty = -0.2 + 0.06; ty + 0.36 <= 0.98 - 0.04; ty += 0.36) {
    const gy = ty + 0.29;
    const gg = g.createLinearGradient(0, gy, 0, gy + 0.055); gg.addColorStop(0, 'rgba(170,230,190,0.75)'); gg.addColorStop(1, 'rgba(90,160,120,0.35)');
    g.fillStyle = gg; g.fillRect(5.11, gy, 4.98, 0.055);
    const sp = g.createLinearGradient(0, gy + 0.055, 0, gy + 0.3); sp.addColorStop(0, 'rgba(120,200,150,0.18)'); sp.addColorStop(1, 'rgba(120,200,150,0)');
    g.fillStyle = sp; g.fillRect(5.11, gy + 0.055, 4.98, 0.25);
  }
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = 'rgba(8,12,12,0.9)';
  for (let ty = -0.2 + 0.06; ty + 0.36 <= 0.98 - 0.04; ty += 0.36) for (let x = 5.11; x < 10.1; x += 0.07) g.fillRect(x, ty + 0.29, 0.012, 0.055);
  g.restore();
  for (let x = 5.3; x < 10.1; x += 0.36) if (Math.abs(x - 7.6) >= 0.4) glowAt(g, x, 1.15, 0.28, GAS, 0.35);
  // chimney flues: a dull ember deep inside
  for (const [x, y, r] of [[9.5, 2.1, 0.22], [0.5, 9.45, 0.2], [3.25, 13.95, 0.2], [5.75, 13.95, 0.2]] as [number, number, number][]) glowAt(g, x, y, r * 0.8, '#ff7030', 0.35);
  // furnace door: the one strong warm light the swarm is drawn to
  glowAt(g, 4.5, 13.55, 0.9, FURNACE, 0.7);
  for (const wx of [2.85, 3.25, 3.65, 5.35, 5.75, 6.15]) glowAt(g, wx, 13.55, 0.3, FURNACE, 0.35);
  // tunnel throat: ember light from the swarm inside
  glowAt(g, 1.5, 0.75, 0.8, '#ff5a20', 0.4);
  // lamp posts
  for (const l of LAMPS) lampPost(g, l.x, l.y);
  for (const l of LAMPS) glowAt(g, l.x, l.y, 0.55, GAS, 0.55);
  // additive gaslight glare on the ground (as the game's tower pools)
  for (const l of LAMPS) glowAt(g, l.x, l.y, 1.6, '#7ee08e', 0.16, 0.6);
  glowAt(g, 4.5, 13.3, 2.0, FURNACE, 0.22, 0.6);

  // ===== 4. smoke and fog (under towers and swarm) =====
  const srnd = mulberry32(99);
  smokeTrail(g, 9.5, 2.1, srnd, 1.6, 0.9, 0.9);
  smokeTrail(g, 0.5, 9.45, srnd, 1.4, 0.75, 0.8);
  smokeTrail(g, 3.25, 13.95, srnd, 1.6, -0.9, 0.9);
  smokeTrail(g, 5.75, 13.95, srnd, 1.6, -0.6, 0.9);
  for (let i = 0; i < 16; i++) {
    const x = srnd() * COLS, y = srnd() * ROWS, r = 1 + srnd() * 1.8;
    smokePuff(g, x, y, r, 0.07, '#6a8a8a');
  }

  // ===== 5. towers and their attacks =====
  const T = (c: number, r: number): [number, number] => [(c + 0.5) * S, (r + 0.5) * S];
  if (o.towers !== false) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    const aimAt = (c: number, r: number, x: number, y: number) => Math.atan2(y - (r + 0.5), x - (c + 0.5));
    const fx: (() => void)[] = [];
    // effect anchors (tile units)
    const eff = o.effects !== false;
    // Shooter (2,3): at the lane above (row 2)
    path.at(5.6, 0.05, P); const s1 = [P.x, P.y];
    // Shooter (6,7): at the lane below (row 8)
    path.at(27.6, 0, P); const s2 = [P.x, P.y];
    // Bombard (4,3): blast on row 5, Bombard (3,9): blast on row 8 / col 1
    path.at(15.2, 0, P); const b1 = [P.x, P.y];
    path.at(22.2, 0, P); const b2 = [P.x, P.y];
    path.at(19.9, 0, P); const mk = [P.x, P.y];
    path.at(25.6, 0, P); const pl = [P.x, P.y];
    for (const [role, c, r] of PLACEMENTS) {
      const [x, y] = T(c, r);
      let aim = -0.8, fire = false;
      if (role === 'shooter' && c === 2) { aim = aimAt(c, r, s1[0], s1[1]); fire = true; }
      if (role === 'shooter' && c === 6) { aim = aimAt(c, r, s2[0], s2[1]); fire = true; }
      if (role === 'bombard' && c === 4) { aim = aimAt(c, r, b1[0], b1[1]); fire = true; }
      if (role === 'bombard' && c === 3) { aim = aimAt(c, r, b2[0], b2[1]); }
      if (role === 'marksman') { aim = Math.PI; fire = true; }
      if (role === 'plague') { aim = aimAt(c, r, pl[0], pl[1]); fire = true; }
      if (role === 'treasury' || role === 'rally' || role === 'storm') fire = true;
      paintTower(role, g, x, y, S, { aim, fire: fire && eff, seed: c * 13 + r, t: 0 });
    }
    void fx;
    if (eff) {
      g.setTransform(S, 0, 0, S, 0, 0);
      // gatling tracers (cyan)
      const tracer = (x0: number, y0: number, x1: number, y1: number, col: string, n: number) => {
        g.save(); g.globalCompositeOperation = 'lighter';
        for (let k = 0; k < n; k++) {
          const t0 = 0.25 + k * 0.2, t1 = t0 + 0.12;
          const ax = x0 + (x1 - x0) * t0, ay = y0 + (y1 - y0) * t0, bx = x0 + (x1 - x0) * t1, by = y0 + (y1 - y0) * t1;
          const gr = g.createLinearGradient(ax, ay, bx, by); gr.addColorStop(0, rgba(col, 0)); gr.addColorStop(1, rgba(mix(col, '#fff', 0.6), 1));
          g.strokeStyle = gr; g.lineWidth = 0.035; g.shadowColor = col; g.shadowBlur = 0.12 * S;
          g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
        }
        g.restore();
        glowAt(g, x1, y1, 0.25, mix(col, '#ffffff', 0.4), 0.8);
      };
      tracer(2.5, 3.5, s1[0], s1[1], ROLE_COLOR.shooter, 4);
      tracer(6.5, 7.5, s2[0], s2[1], ROLE_COLOR.shooter, 4);
      // cannon shell in flight (4,3) -> b1 with a smoke trail, and a blast ring at b2 from (3,9)
      {
        const col = ROLE_COLOR.bombard;
        const sx = 4.5, sy = 3.5, ex = b1[0], ey = b1[1];
        const t = 0.62, mx = (sx + ex) / 2, my = (sy + ey) / 2 - 0.5;
        const qx = (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * mx + t * t * ex, qy = (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * my + t * t * ey;
        g.save(); g.setLineDash([0.04, 0.06]); g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(mx, my, ex, ey); g.strokeStyle = rgba(col, 0.25); g.lineWidth = 0.012; g.stroke(); g.restore();
        for (let k = 1; k < 7; k++) { const tt = t - k * 0.06; const px = (1 - tt) * (1 - tt) * sx + 2 * (1 - tt) * tt * mx + tt * tt * ex, py = (1 - tt) * (1 - tt) * sy + 2 * (1 - tt) * tt * my + tt * tt * ey; smokePuff(g, px, py, 0.05 + k * 0.012, 0.35 - k * 0.04, '#8a96a8'); }
        sphere(g, qx, qy, 0.06, ['#c8d4ff', '#2a3450', '#05070c']);
        glowAt(g, qx, qy, 0.22, col, 0.8);
        // target marker
        g.save(); g.globalCompositeOperation = 'lighter'; g.setLineDash([0.08, 0.06]); circ(g, ex, ey, 0.5); g.strokeStyle = rgba(col, 0.4); g.lineWidth = 0.016; g.stroke(); g.restore();
        // blast at b2
        const bx = b2[0], by = b2[1];
        glowAt(g, bx, by, 0.9, col, 0.8);
        glowAt(g, bx, by, 0.35, '#ffffff', 0.7);
        g.save(); g.globalCompositeOperation = 'lighter'; g.shadowColor = col; g.shadowBlur = 0.2 * S;
        circ(g, bx, by, 0.62); g.strokeStyle = rgba(mix(col, '#fff', 0.4), 0.85); g.lineWidth = 0.04; g.stroke();
        circ(g, bx, by, 0.45); g.strokeStyle = rgba(col, 0.4); g.lineWidth = 0.015; g.stroke();
        g.restore();
        const drnd = mulberry32(4);
        for (let k = 0; k < 14; k++) { const a = drnd() * TAU, r = 0.2 + drnd() * 0.45; g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = rgba(mix(col, '#fff', 0.5), 0.8); g.lineWidth = 0.015; g.beginPath(); g.moveTo(bx + Math.cos(a) * r, by + Math.sin(a) * r); g.lineTo(bx + Math.cos(a) * (r + 0.1), by + Math.sin(a) * (r + 0.1)); g.stroke(); g.restore(); }
        void P;
        // trace from the (3,9) cannon
        g.save(); g.setLineDash([0.04, 0.06]); g.beginPath(); g.moveTo(3.5, 9.5); g.quadraticCurveTo((3.5 + bx) / 2, (9.5 + by) / 2 - 0.6, bx, by); g.strokeStyle = rgba(col, 0.25); g.lineWidth = 0.012; g.stroke(); g.restore();
      }
      // barbed wire entanglements on the lane (ice): near (6,3) on row 2, near (5,10) on row 11
      const tangle = (d0: number, d1: number, seed: number) => {
        const col = ROLE_COLOR.snare;
        const r2 = mulberry32(seed);
        g.save(); g.globalCompositeOperation = 'lighter';
        for (let d = d0; d < d1; d += 0.06) {
          path.at(d, (r2() - 0.5) * 0.6, P);
          g.beginPath(); g.ellipse(P.x, P.y, 0.1, 0.07, r2() * TAU, 0, TAU);
          g.strokeStyle = rgba(col, 0.6); g.lineWidth = 0.01; g.shadowColor = col; g.shadowBlur = 0.08 * S; g.stroke();
        }
        g.restore();
        for (let d = d0; d < d1; d += 0.5) { path.at(d, -0.4, P); circ(g, P.x, P.y, 0.025); g.fillStyle = '#20282c'; g.fill(); path.at(d, 0.4, P); circ(g, P.x, P.y, 0.025); g.fill(); }
        path.at((d0 + d1) / 2, 0, P); glowAt(g, P.x, P.y, 1.0, col, 0.3);
      };
      tangle(7.6, 9.4, 21);
      tangle(35.6, 37.6, 22);
      // sharpshooter: long mint shot through several embers along row 5 (towards the left)
      {
        const col = ROLE_COLOR.marksman;
        const x0 = 3.5 - 0.86, y0 = 6.5;
        void mk;
        g.save(); g.globalCompositeOperation = 'lighter';
        const ex = 1.1, ey = 5.55;
        const gr = g.createLinearGradient(x0, y0, ex, ey); gr.addColorStop(0, rgba(col, 0.9)); gr.addColorStop(1, rgba(col, 0.15));
        g.strokeStyle = gr; g.lineWidth = 0.05; g.shadowColor = col; g.shadowBlur = 0.2 * S;
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(ex, ey); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 0.012; g.beginPath(); g.moveTo(x0, y0); g.lineTo(ex, ey); g.stroke();
        g.restore();
      }
      // signal tower: white rally rings and links to neighbours
      {
        const col = ROLE_COLOR.rally;
        g.save(); g.globalCompositeOperation = 'lighter';
        for (const r of [0.75, 1.15]) { circ(g, 5.5, 6.5, r); g.strokeStyle = rgba(col, r < 1 ? 0.35 : 0.18); g.lineWidth = 0.02; g.shadowColor = col; g.shadowBlur = 0.12 * S; g.stroke(); }
        g.setLineDash([0.06, 0.08]);
        for (const [c, r] of [[3, 6], [6, 7], [4, 3], [6, 3]]) { g.beginPath(); g.moveTo(5.5, 6.5); g.lineTo(c + 0.5, r + 0.5); g.strokeStyle = rgba(col, 0.22); g.lineWidth = 0.014; g.stroke(); }
        g.restore();
      }
      // chem works: green poison pool on the lane at pl, plus a vial in flight
      {
        const col = ROLE_COLOR.plague;
        const [px, py] = pl;
        g.save(); puddleShape(g, px, py, 0.32, 7); g.fillStyle = rgba(mix(col, '#002000', 0.6), 0.5); g.fill(); g.restore();
        glowAt(g, px, py, 0.8, col, 0.55);
        const br = mulberry32(8);
        for (let k = 0; k < 10; k++) { const a = br() * TAU, r = br() * 0.35; circ(g, px + Math.cos(a) * r * 1.3, py + Math.sin(a) * r * 0.7, 0.02 + br() * 0.025); g.strokeStyle = rgba(mix(col, '#fff', 0.5), 0.7); g.lineWidth = 0.008; g.stroke(); }
        const vx = (6.75 + px) / 2 + 0.1, vy = (9.62 + py) / 2 - 0.25;
        lens(g, vx, vy, 0.03, col, 0.8);
      }
      // tesla: violet chain lightning from (2,10) into the swarm on column 1 and row 11
      {
        const col = ROLE_COLOR.storm;
        const targets = foes.filter((e) => Math.hypot(e.x - 2.5, e.y - 10.5) < 2.4).sort((a, b) => Math.hypot(a.x - 2.5, a.y - 10.5) - Math.hypot(b.x - 2.5, b.y - 10.5)).slice(0, 4);
        let px = 2.5, py = 10.5;
        targets.forEach((e, k) => { bolt(g, [[px, py], [e.x, e.y]], col, 0.014, 50 + k, 0.08); glowAt(g, e.x, e.y, 0.3, col, 0.8); px = e.x; py = e.y; });
      }
      // treasury: little coin chips floating up
      g.save(); g.fillStyle = ROLE_COLOR.treasury; g.globalAlpha = 0.9; g.font = 'bold 0.22px "Chakra Petch", system-ui, sans-serif'; g.textAlign = 'center';
      g.shadowColor = ROLE_COLOR.treasury; g.shadowBlur = 0.15 * S; g.fillText('+34', 9.5, 6.95); g.restore();
    }
  }

  // ===== 6. the swarm =====
  g.setTransform(S, 0, 0, S, 0, 0);
  const vis = foes.filter((e) => e.y > 0.3);
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const e of foes) drawFoeHalo(g, e);
  g.restore();
  for (const e of vis) drawFoeTrail(g, e);
  for (const e of vis) drawFoeBody(g, e);
  // marksman pierce hits
  for (const e of foes) if (Math.abs(e.y - 6.0) < 0.5 && e.x < 3.0 && e.x > 1.0 && Math.abs((e.y - 6.5) - ((5.55 - 6.5) / (1.1 - 2.64)) * (e.x - 2.64)) < 0.18) glowAt(g, e.x, e.y, 0.3, ROLE_COLOR.marksman, 0.9);

  // ===== 7. the boss on the rails =====
  g.setTransform(1, 0, 0, 1, 0, 0);
  path.at(bossD, 0, P);
  paintBoss(g, P.x * S, P.y * S, Math.atan2(P.hy, P.hx), S, { hp: 0.66 });

  // ===== 8. vignette + grain =====
  g.setTransform(1, 0, 0, 1, 0, 0);
  const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.38, W / 2, H / 2, Math.hypot(W, H) * 0.56);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,4,6,0.38)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  grain(g, W, H, rnd);
}

function grain(g: G, W: number, H: number, rnd: () => number) {
  const N = 128;
  const nc = makeCanvas(N, N);
  const nq = nc.getContext('2d')!;
  const img = nq.createImageData(N, N);
  for (let i = 0; i < N * N; i++) { const v = rnd() < 0.5 ? 0 : 255; img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = Math.floor(rnd() * 16); }
  nq.putImageData(img, 0, 0);
  const pat = g.createPattern(nc, 'repeat');
  if (pat) { g.fillStyle = pat; g.fillRect(0, 0, W, H); }
}

// ---------- portraits (320 x 320) ----------

function portraitGround(g: G, size: number, S: number, kind: 'basket' | 'bond' | 'iron' | 'street', seed: number) {
  const rnd = mulberry32(seed);
  const span = size / S;
  g.save(); g.setTransform(S, 0, 0, S, size / 2, size / 2);
  PX = S;
  cinder(g, -span / 2, -span / 2, span / 2, span / 2, rnd);
  if (kind === 'iron') ironDeck(g, -0.95, -0.95, 0.95, 0.95, rnd);
  else if (kind === 'basket' || kind === 'bond') bricks(g, -0.95, -0.95, 0.95, 0.95, rnd, kind);
  g.restore();
}
function portraitLight(g: G, size: number, S: number, col: string | null, warm = false) {
  const L = makeCanvas(size, size);
  const q = L.getContext('2d')!;
  q.fillStyle = 'rgb(84,110,116)'; q.fillRect(0, 0, size, size);
  q.globalCompositeOperation = 'lighter';
  const pool = (x: number, y: number, r: number, c: string, a: number) => {
    const gr = q.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, rgba(c, a)); gr.addColorStop(0.3, rgba(c, a * 0.55)); gr.addColorStop(0.65, rgba(c, a * 0.18)); gr.addColorStop(1, rgba(c, 0));
    q.fillStyle = gr; q.fillRect(x - r, y - r, r * 2, r * 2);
  };
  pool(size * 0.08, size * 0.06, S * 2.0, '#8ef0a0', 0.9);
  if (col) pool(size / 2, size / 2, S * 1.2, col, 0.45);
  if (warm) pool(size / 2, size / 2, S * 1.6, '#ff6a20', 0.5);
  q.globalCompositeOperation = 'multiply';
  const vg = q.createRadialGradient(size / 2, size / 2, size * 0.2, size / 2, size / 2, size * 0.72);
  vg.addColorStop(0, '#ffffff'); vg.addColorStop(1, '#5a666a');
  q.fillStyle = vg; q.fillRect(0, 0, size, size);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'multiply'; g.drawImage(L, 0, 0); g.restore();
}

const PORTRAIT_GROUND: Record<Role, 'basket' | 'bond' | 'iron'> = {
  shooter: 'basket', bombard: 'iron', snare: 'basket', treasury: 'basket', marksman: 'iron', rally: 'bond', plague: 'bond', storm: 'iron',
};

export function paintTowerPortrait(cv: HTMLCanvasElement, role: Role, size = 320) {
  cv.width = size; cv.height = size;
  const g = cv.getContext('2d')!;
  const S = 172;
  portraitGround(g, size, S, PORTRAIT_GROUND[role], 7 + ROLES.indexOf(role));
  portraitLight(g, size, S, ROLE_COLOR[role]);
  g.setTransform(1, 0, 0, 1, 0, 0);
  const aim = role === 'marksman' ? -0.55 : role === 'bombard' ? -0.75 : -0.7;
  paintTower(role, g, size / 2 - (role === 'marksman' ? 22 : 0), size / 2 + (role === 'marksman' ? 14 : 0), S, { aim, fire: true, seed: 5 });
  const vg = g.createRadialGradient(size / 2, size / 2, size * 0.35, size / 2, size / 2, size * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,4,6,0.6)');
  g.fillStyle = vg; g.fillRect(0, 0, size, size);
  grain(g, size, size, mulberry32(3));
}

export function paintBossPortrait(cv: HTMLCanvasElement, size = 320) {
  cv.width = size; cv.height = size;
  const g = cv.getContext('2d')!;
  const S = 118;
  const rnd = mulberry32(42);
  // a straight piece of the tram street
  g.setTransform(S, 0, 0, S, size / 2, size / 2);
  PX = S;
  const span = size / S;
  cinder(g, -span / 2, -span / 2, span / 2, span / 2, rnd);
  const path: Path = straightPath(-span / 2 - 0.5, span / 2 + 0.5);
  laneSurface(g, path, rnd);
  portraitLight(g, size, S, null, true);
  void 0;
  g.setTransform(1, 0, 0, 1, 0, 0);
  paintBoss(g, size / 2 + 6, size / 2, 0, S, { hp: 0.66 });
  // a few embers escorting it
  g.setTransform(S, 0, 0, S, size / 2, size / 2);
  const foes: Enemy[] = [
    { x: -1.15, y: -0.62, hx: 1, hy: 0, type: 'mite', r: 0.13, d: 0 }, { x: -0.7, y: 0.75, hx: 1, hy: 0, type: 'spark', r: 0.085, d: 0 },
    { x: 1.2, y: -0.62, hx: 1, hy: 0, type: 'runner', r: 0.12, d: 0 }, { x: 0.6, y: 0.78, hx: 1, hy: 0, type: 'rivet', r: 0.18, d: 0.4 },
  ];
  for (const e of foes) drawFoeTrail(g, e);
  g.save(); g.globalCompositeOperation = 'lighter'; for (const e of foes) drawFoeHalo(g, e); g.restore();
  for (const e of foes) drawFoeBody(g, e);
  g.setTransform(1, 0, 0, 1, 0, 0);
  const vg = g.createRadialGradient(size / 2, size / 2, size * 0.35, size / 2, size / 2, size * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,4,6,0.6)');
  g.fillStyle = vg; g.fillRect(0, 0, size, size);
  grain(g, size, size, rnd);
}

function straightPath(x0: number, x1: number): Path {
  const n = Math.ceil((x1 - x0) / 0.05) + 1;
  const px = new Float32Array(n), py = new Float32Array(n), tx = new Float32Array(n).fill(1), ty = new Float32Array(n);
  for (let i = 0; i < n; i++) px[i] = x0 + i * 0.05;
  return {
    len: (n - 1) * 0.05, n, px, py, tx, ty, blocked: new Uint8Array(0), pts: [],
    at(d: number, off: number, out: PathPoint) { out.x = x0 + d; out.y = off; out.hx = 1; out.hy = 0; return out; },
  };
}
