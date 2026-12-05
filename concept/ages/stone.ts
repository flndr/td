// "Ages" concept art: the Stone Age. Plain 2D canvas, drawn once (bake-time) like the existing
// board in src/render.ts: textured, moonlit ground built from a height field, dark bodies with
// lit edges, additive glow for light. Coordinates are in tiles; a View maps tiles to pixels.
//
// Exports meant for reuse if the concept is approved:
//   paintBoard(g, view, path, towerTiles)   static board: ground, trail, decor, cave, camp
//   paintLights(g, view, path, time)         additive night light: bonfire, cave glow
//   paintTower(g, role, view, x, y, opts)    one tower (ring + light pool + body)
//   paintBoss(g, view, x, y, opts)           the Mammoth, with its health arc
//   paintEmber(g, view, x, y, kind, hx, hy)  one swarm enemy in the Stone tint
import type { Path } from '../../src/types';
import { COLS, ROWS } from '../../src/config';
import { TAU, rgba, mix, makeCanvas, mulberry32 } from '../../src/sprites';

export type StoneRole = 'shooter' | 'bombard' | 'snare' | 'treasury';
export const STONE_ROLES: StoneRole[] = ['shooter', 'bombard', 'snare', 'treasury'];
export const ROLE_COLOR = {
  shooter: '#29E0FF', bombard: '#5B8CFF', snare: '#A8E6FF', storm: '#B38CFF',
  marksman: '#3DFFC8', plague: '#9BFF3D', rally: '#E8F0FF', treasury: '#FFD23F',
} as const;
// Swarm palette for this age: the usual embers pushed towards deep orange-red.
export const STONE_EMBER = { mite: '#FF5A1A', swarmling: '#FF7A3A', runner: '#FFA02E', brute: '#FF3A22', boss: '#FF4A1C' } as const;
export type EmberKind = keyof typeof STONE_EMBER;
export const EMBER_R: Record<EmberKind, number> = { mite: 0.13, swarmling: 0.085, runner: 0.12, brute: 0.18, boss: 0.75 };
export const FIRE = '#FF9A3C';

export interface View { S: number; ox: number; oy: number }
type G = CanvasRenderingContext2D;

function setT(g: G, v: View, x = 0, y = 0, ang = 0, k = 1) {
  const c = Math.cos(ang) * v.S * k, s = Math.sin(ang) * v.S * k;
  g.setTransform(c, s, -s, c, v.ox + x * v.S, v.oy + y * v.S);
}
function circle(g: G, x: number, y: number, r: number) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
function blob(g: G, x: number, y: number, r: number, rnd: () => number, n = 11, wob = 0.22, sx = 1, sy = 1) {
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const rr = r * (1 - wob / 2 + rnd() * wob);
    pts.push([x + Math.cos(a) * rr * sx, y + Math.sin(a) * rr * sy]);
  }
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    if (i === 0) { const l = pts[n - 1]; g.moveTo((l[0] + p[0]) / 2, (l[1] + p[1]) / 2); }
    g.quadraticCurveTo(p[0], p[1], mx, my);
  }
  g.closePath();
}
function glowDot(g: G, x: number, y: number, r: number, col: string, a = 1, white = 0.9) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(255,255,255,${white * a})`);
  gr.addColorStop(0.2, rgba(mix(col, '#ffffff', 0.45), 0.9 * a));
  gr.addColorStop(0.5, rgba(col, 0.35 * a));
  gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}
function pool(g: G, x: number, y: number, r: number, col: string, a: number) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, rgba(col, 0.55 * a)); gr.addColorStop(0.25, rgba(col, 0.32 * a));
  gr.addColorStop(0.55, rgba(col, 0.11 * a)); gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}
function shadowed(g: G, v: View, blur: number, dx: number, dy: number, a: number, draw: () => void) {
  g.save();
  g.shadowColor = `rgba(0,0,0,${a})`;
  g.shadowBlur = blur * v.S; g.shadowOffsetX = dx * v.S; g.shadowOffsetY = dy * v.S;
  draw();
  g.restore();
}

// ---------- noise ----------
function hash2(ix: number, iy: number, seed: number): number {
  let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed), c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
}
function fbm(x: number, y: number, seed: number, oct: number): number {
  let s = 0, amp = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { s += vnoise(x * f, y * f, seed + i * 17) * amp; n += amp; amp *= 0.5; f *= 2.03; }
  return s / n;
}

// ---------- layout of the Greenwood map in the Stone Age ----------
// Tree crowns (x, y, radius) pushing in from the edges and filling a few unused corners.
const TREES: [number, number, number][] = [
  [9.55, 0.15, 1.25], [10.3, 3.9, 0.95], [-0.45, 3.5, 0.95], [-0.5, 10.0, 0.9], [0.35, 13.35, 1.2],
  [9.6, 13.35, 1.15], [10.35, 10.3, 0.8], [7.3, -0.55, 0.75], [-0.2, 6.9, 0.55],
];
const BOULDERS: [number, number, number, number][] = [ // x, y, radius, seed
  [4.1, 0.75, 0.25, 3], [4.5, 1.05, 0.13, 4], [7.55, 10.4, 0.27, 5], [7.85, 10.05, 0.13, 6], [0.5, 9.0, 0.2, 7],
  [9.2, 9.75, 0.22, 8], [5.0, 12.25, 0.16, 9], [8.6, 6.3, 0.15, 10], [0.55, 4.6, 0.14, 11], [6.05, 0.75, 0.13, 12],
];
const LOGS: [number, number, number, number, number][] = [ // x0, y0, x1, y1, radius
  [1.15, 12.05, 3.55, 12.6, 0.13], [6.4, 4.42, 7.75, 3.65, 0.1], [7.6, 6.85, 8.75, 7.35, 0.085],
];
const FERNS: [number, number, number][] = [ // x, y, size
  [2.0, 0.95, 0.42], [4.85, 1.35, 0.36], [0.6, 2.9, 0.34], [9.4, 2.7, 0.4], [7.2, 6.05, 0.36], [0.55, 6.35, 0.3],
  [4.4, 7.35, 0.32], [9.35, 8.75, 0.34], [1.1, 10.85, 0.36], [7.4, 9.3, 0.3], [2.4, 13.6, 0.38], [6.6, 13.5, 0.4],
  [8.1, 12.45, 0.38], [3.6, 4.6, 0.26], [0.45, 7.75, 0.28], [6.85, 12.0, 0.26],
];
export const CAVE = { x: 1.5, y: 0.62 };
// Clusters of faintly glowing fungus at tree roots: cool light, so they read as the player's side of the palette.
const SHROOMS: [number, number][] = [[8.65, 1.55], [0.4, 5.55], [9.55, 5.35], [7.3, 12.75], [1.55, 12.85], [0.35, 8.4], [9.45, 11.4], [5.6, 0.35]];
const SHROOM = '#8CF0DC';

function bonfirePos(path: Path): [number, number] {
  for (let i = path.n - 1; i > 0; i--) if (path.py[i] <= ROWS) return [path.px[i], ROWS - 0.6];
  return [4.5, ROWS - 0.6];
}

// ---------- ground ----------
export interface GroundLayout {
  path?: Path;                    // the trail (omit for a portrait patch)
  clearings: [number, number][];  // buildable tiles (c, r): flattened, trampled patches
  trees: [number, number, number][];
  rocks?: [number, number, number][]; // rock outcrops (x, y, radius), part of the height field
  seed: number;
}

// Paints a rect (tiles) of moonlit forest floor.
export function paintGround(g: G, v: View, x0: number, y0: number, wT: number, hT: number, L: GroundLayout) {
  const S = v.S;
  const W = Math.round(wT * S), H = Math.round(hT * S);
  const rnd = mulberry32(L.seed);
  const mk = () => { const q = makeCanvas(W, H).getContext('2d')!; q.setTransform(S, 0, 0, S, -x0 * S, -y0 * S); q.lineCap = 'round'; q.lineJoin = 'round'; return q; };
  // structure height (grey, 128 = neutral)
  const hq = mk();
  hq.save(); hq.setTransform(1, 0, 0, 1, 0, 0); hq.fillStyle = 'rgb(128,128,128)'; hq.fillRect(0, 0, W, H); hq.restore();
  // masks: trail (R = trail, G = worn centre, B = pebbles); clearings (R), roots (G), litter (B)
  const tq = mk();
  const cq = mk();
  const rq = mk();
  const blurPx = (t: number) => `blur(${Math.max(0.5, t * S).toFixed(1)}px)`;

  const lane = L.path;
  const laneStroke = (q: G, w: number, off = 0) => {
    if (!lane) return;
    q.beginPath();
    for (let i = 0; i < lane.n; i += 2) {
      const x = lane.px[i] - lane.ty[i] * off, y = lane.py[i] + lane.tx[i] * off;
      if (i) q.lineTo(x, y); else q.moveTo(x, y);
    }
    q.lineWidth = w; q.stroke();
  };
  if (lane) {
    // wavy, uneven outline: several offset strokes of varying width
    tq.filter = blurPx(0.2);
    tq.strokeStyle = 'rgb(255,0,0)';
    laneStroke(tq, 0.74);
    tq.globalAlpha = 0.7;
    laneStroke(tq, 0.62, 0.08); laneStroke(tq, 0.62, -0.08);
    tq.globalAlpha = 1;
    tq.globalCompositeOperation = 'lighter';
    tq.filter = blurPx(0.06);
    tq.strokeStyle = 'rgb(0,255,0)';
    laneStroke(tq, 0.2, 0.05);
    tq.filter = 'none';
    // pebbles on the trail
    tq.fillStyle = 'rgb(0,0,255)';
    for (let i = 0; i < lane.n; i += 3) {
      if (rnd() < 0.55) continue;
      const o = (rnd() * 2 - 1) * 0.4;
      circle(tq, lane.px[i] - lane.ty[i] * o, lane.py[i] + lane.tx[i] * o, 0.012 + rnd() * 0.022);
      tq.fill();
    }
    tq.globalCompositeOperation = 'source-over';
    // trail trench in the height field + footprints
    hq.filter = blurPx(0.012);
    for (let i = 20; i < lane.n - 10; i += 9) {
      const kind = rnd();
      const tx = lane.tx[i], ty = lane.ty[i];
      const side = (Math.floor(i / 9) % 2 ? 1 : -1);
      const o = (kind < 0.5 ? 0.1 : 0.2) * side + (rnd() - 0.5) * 0.25;
      const x = lane.px[i] - ty * o, y = lane.py[i] + tx * o;
      const ang = Math.atan2(ty, tx);
      hq.save(); hq.translate(x, y); hq.rotate(ang);
      hq.fillStyle = 'rgba(70,70,70,0.6)';
      if (kind < 0.45) {
        // bare human foot
        hq.beginPath(); hq.ellipse(0, 0, 0.085, 0.035, 0, 0, TAU); hq.fill();
        for (let k = 0; k < 4; k++) { circle(hq, 0.1, (k - 1.5) * 0.017, 0.009); hq.fill(); }
      } else if (kind < 0.8) {
        // paw
        circle(hq, 0, 0, 0.03); hq.fill();
        for (let k = 0; k < 4; k++) { circle(hq, 0.045, (k - 1.5) * 0.02, 0.011); hq.fill(); }
      } else {
        // cloven hoof
        for (const s of [-1, 1]) { hq.beginPath(); hq.ellipse(0.01, s * 0.018, 0.04, 0.014, s * 0.15, 0, TAU); hq.fill(); }
      }
      hq.restore();
    }
    hq.filter = 'none';
  }
  // clearings: flattened rounded patches, slightly jittered so there is no hard grid
  cq.filter = blurPx(0.07);
  cq.fillStyle = 'rgb(255,0,0)';
  for (const [c, r] of L.clearings) {
    const jx = (hash2(c, r, 5) - 0.5) * 0.06, jy = (hash2(c, r, 6) - 0.5) * 0.06;
    const k = 0.39 + hash2(c, r, 7) * 0.03;
    blob(cq, c + 0.5 + jx, r + 0.5 + jy, k, mulberry32(c * 31 + r * 7 + 1), 9, 0.12, 1, 1);
    cq.fill();
  }
  // roots radiating from trees (G channel) and as ridges in the height field
  const roots: [number, number][][] = [];
  for (const [tx, ty, tr] of L.trees) {
    const n = 4 + Math.floor(tr * 3);
    for (let k = 0; k < n; k++) {
      const toward = Math.atan2(ROWS / 2 - ty, COLS / 2 - tx);
      let a = toward + (rnd() - 0.5) * 2.6;
      let x = tx + Math.cos(a) * tr * 0.5, y = ty + Math.sin(a) * tr * 0.5;
      const pts: [number, number][] = [[x, y]];
      const len = tr * (0.6 + rnd() * 0.9);
      for (let s = 0; s < 12; s++) { a += (rnd() - 0.5) * 0.7; x += Math.cos(a) * len / 12; y += Math.sin(a) * len / 12; pts.push([x, y]); }
      roots.push(pts);
    }
  }
  const drawRoots = (q: G, col: string, wk: number) => {
    q.strokeStyle = col;
    for (const pts of roots) {
      for (let i = 1; i < pts.length; i++) {
        q.lineWidth = Math.max(0.012, 0.075 * (1 - i / pts.length)) * wk;
        q.beginPath(); q.moveTo(pts[i - 1][0], pts[i - 1][1]); q.lineTo(pts[i][0], pts[i][1]); q.stroke();
      }
    }
  };
  cq.globalCompositeOperation = 'lighter';
  cq.filter = blurPx(0.012);
  drawRoots(cq, 'rgb(0,255,0)', 1);
  // leaf litter patches (B)
  cq.filter = blurPx(0.2);
  cq.fillStyle = 'rgba(0,0,255,0.8)';
  for (let k = 0; k < (wT * hT) * 0.5; k++) {
    circle(cq, x0 + rnd() * wT, y0 + rnd() * hT, 0.2 + rnd() * 0.4); cq.fill();
  }
  cq.filter = 'none';
  cq.globalCompositeOperation = 'source-over';
  hq.filter = blurPx(0.025);
  drawRoots(hq, 'rgba(230,230,230,0.9)', 1.25);
  hq.filter = 'none';

  // rock outcrops
  rq.filter = blurPx(0.05);
  rq.fillStyle = '#fff';
  for (const [x, y, r] of L.rocks ?? []) { blob(rq, x, y, r, mulberry32(Math.round(x * 97 + y * 13)), 10, 0.3); rq.fill(); }
  rq.filter = 'none';
  // mask canvases are transparent: weight each channel by alpha (getImageData is unpremultiplied)
  const masks = (q: G) => { const d = q.getImageData(0, 0, W, H).data; for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; d[i] *= a; d[i + 1] *= a; d[i + 2] *= a; } return d; };
  const rd = masks(rq);
  const hd = hq.getImageData(0, 0, W, H).data;
  const td = masks(tq);
  const cd = masks(cq);
  const seed = L.seed;
  // pass 1: height
  const hgt = new Float32Array(W * H);
  const tmask = new Float32Array(W * H);
  const tex = new Float32Array(W * H * 3); // n2, patch, fine
  for (let py = 0; py < H; py++) {
    const y = y0 + (py + 0.5) / S;
    for (let px = 0; px < W; px++) {
      const x = x0 + (px + 0.5) / S;
      const i = py * W + px;
      const T0 = td[i * 4] / 255, C = cd[i * 4] / 255, Rt = cd[i * 4 + 1] / 255;
      // ragged trail edge: threshold the soft mask against noise
      const en = fbm(x * 4.5, y * 4.5, seed + 601, 3) - 0.5;
      const te = Math.max(0, Math.min(1, (T0 + en * 0.55 - 0.32) / 0.3));
      const T = te * te * (3 - 2 * te);
      tmask[i] = T;
      const n1 = fbm(x * 0.6, y * 0.6, seed, 3);
      const n2 = fbm(x * 3.1, y * 3.1, seed + 101, 4);        // moss clumps
      const n3 = vnoise(x * 19, y * 19, seed + 203) * 0.6 + vnoise(x * 41, y * 41, seed + 207) * 0.4; // moss fuzz
      const patch = fbm(x * 1.3 + 7, y * 1.3, seed + 307, 3);
      const smooth = 1 - 0.72 * C - 0.55 * T;
      const clumps = (n2 - 0.5) * 0.7 + (n3 - 0.5) * 0.09 * (1 - 0.6 * T);
      let h = (hd[i * 4] - 128) / 128 + (n1 - 0.5) * 0.8 + clumps * smooth;
      h -= C * 0.05 + T * 0.32;
      const Rk = rd[i * 4] / 255;
      if (Rk > 0) {
        const ridge = 1 - Math.abs(2 * fbm(x * 1.5, y * 1.5, seed + 701, 4) - 1);
        const ridge2 = 1 - Math.abs(2 * vnoise(x * 5, y * 5, seed + 709) - 1);
        h = h * (1 - Rk) + Rk * (1.2 + ridge * 0.9 + ridge2 * 0.12 + (n3 - 0.5) * 0.03);
      }
      h += Rt * 0.25 * (1 - 0.7 * C);
      hgt[i] = h;
      tex[i * 3] = n2; tex[i * 3 + 1] = patch; tex[i * 3 + 2] = n3;
    }
  }
  // pass 2: normals, albedo, moonlight
  const out = new ImageData(W, H);
  const o = out.data;
  const LX = -0.52, LY = -0.62, LZ = 0.59; // moon from the top left
  const relief = 0.3 * S / 2;
  for (let py = 0; py < H; py++) {
    const y = y0 + (py + 0.5) / S;
    for (let px = 0; px < W; px++) {
      const x = x0 + (px + 0.5) / S;
      const i = py * W + px;
      const xl = px > 0 ? i - 1 : i, xr = px < W - 1 ? i + 1 : i;
      const yu = py > 0 ? i - W : i, yd = py < H - 1 ? i + W : i;
      const dx = (hgt[xr] - hgt[xl]) * relief * 2 / ((xr - xl) || 1);
      const dy = (hgt[yd] - hgt[yu]) * relief * 2 / (((yd - yu) / W) || 1);
      const inv = 1 / Math.hypot(dx, dy, 1);
      const nx = -dx * inv, ny = -dy * inv, nz = inv;
      const dif = Math.max(0, nx * LX + ny * LY + nz * LZ);
      const T = tmask[i], Tc = td[i * 4 + 1] / 255, Pb = td[i * 4 + 2] / 255 * T;
      const C = cd[i * 4] / 255, Rt = cd[i * 4 + 1] / 255, Lt = cd[i * 4 + 2] / 255;
      const n2 = tex[i * 3], patch = tex[i * 3 + 1], n3 = tex[i * 3 + 2];
      // moss: deep green to blue-green, darker in hollows, brighter tips
      const m = Math.min(1, Math.max(0, (patch - 0.35) * 2.2));
      let r = 30 + 10 * m, gg = 58 + 8 * m, b = 40 + 16 * m;
      const tip = Math.max(0, n3 - 0.55) * 2.2 * (0.4 + n2);
      r += tip * 16; gg += tip * 30; b += tip * 16;
      // leaf litter (dead leaves, needles)
      const lit = Math.min(1, Lt * 1.3) * Math.max(0, Math.min(1, (n3 - 0.25) * 2));
      r += (62 - r) * lit * 0.75; gg += (50 - gg) * lit * 0.75; b += (36 - b) * lit * 0.75;
      // clearings: shorter, flattened grass with bare earth showing
      const bare = C * Math.max(0, Math.min(1, (fbm(x * 6, y * 6, seed + 401, 2) - 0.35) * 2.5));
      r += (66 - r) * C * 0.6; gg += (86 - gg) * C * 0.6; b += (64 - b) * C * 0.6;
      r += (78 - r) * bare * 0.5; gg += (72 - gg) * bare * 0.5; b += (60 - b) * bare * 0.5;
      // trail: packed earth, worn lighter centre, pebbles
      const dirt = Math.min(1, T * 1.25);
      const dn = n2 * 0.6 + n3 * 0.4;
      const dr = 92 + dn * 30 + Tc * 22, dg = 80 + dn * 24 + Tc * 18, db = 64 + dn * 18 + Tc * 14;
      r += (dr - r) * dirt; gg += (dg - gg) * dirt; b += (db - b) * dirt;
      if (Pb > 0.3) { r += (112 - r) * Pb * 0.7; gg += (108 - gg) * Pb * 0.7; b += (102 - b) * Pb * 0.7; }
      // rock: blue-grey stone with pale lichen
      const Rk = rd[i * 4] / 255;
      if (Rk > 0) {
        const lich = Math.max(0, (patch - 0.55) * 3) * (n3 > 0.5 ? 1 : 0.4);
        const rr = 96 + n2 * 40 + lich * 20, rg = 104 + n2 * 40 + lich * 36, rb = 112 + n2 * 40 + lich * 12;
        r += (rr - r) * Rk; gg += (rg - gg) * Rk; b += (rb - b) * Rk;
      }
      // roots: dark bark
      const rt = Math.min(1, Rt * 1.5) * (1 - 0.6 * C);
      r += (58 - r) * rt; gg += (46 - gg) * rt; b += (38 - b) * rt;
      // light: cool ambient + moon
      const occl = Math.max(0.55, Math.min(1.15, 0.85 + hgt[i] * 0.25)) * (0.66 + 0.34 * Math.max(C, dirt));
      const amb = 0.34 * occl, k = dif * 0.95;
      let R = r * (amb * 0.8 + k * 0.8), Gc = gg * (amb * 0.95 + k * 0.95), B = b * (amb * 1.1 + k * 1.0);
      // canopy shade near trees, a little moon dapple elsewhere
      let shade = 1;
      for (const [tx, ty, tr] of L.trees) {
        const d = Math.hypot(x - tx - 0.25, y - ty - 0.3) / (tr + 1.0);
        if (d < 1) shade *= 0.55 + 0.45 * d * d;
      }
      const dapple = 0.85 + 0.3 * fbm(x * 0.9 + 3, y * 0.9 - 5, seed + 509, 2);
      const f = shade * dapple * 0.62;
      o[i * 4] = Math.min(255, R * f);
      o[i * 4 + 1] = Math.min(255, Gc * f);
      o[i * 4 + 2] = Math.min(255, B * f);
      o[i * 4 + 3] = 255;
    }
  }
  const oc = makeCanvas(W, H);
  oc.getContext('2d')!.putImageData(out, 0, 0);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(oc, Math.round(v.ox + x0 * S), Math.round(v.oy + y0 * S));
  g.restore();
}

// ---------- decor ----------
function grassTuft(g: G, x: number, y: number, s: number, rnd: () => number) {
  const n = 5 + Math.floor(rnd() * 4);
  for (let k = 0; k < n; k++) {
    const a = -Math.PI / 2 + (rnd() - 0.5) * 2.4;
    const l = s * (0.6 + rnd() * 0.6);
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 0.02, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.strokeStyle = rnd() < 0.4 ? 'rgba(58,88,72,0.75)' : 'rgba(26,44,36,0.85)';
    g.lineWidth = 0.012;
    g.stroke();
  }
}

function fern(g: G, v: View, x: number, y: number, s: number, seed: number) {
  const rnd = mulberry32(seed);
  const n = 6 + Math.floor(rnd() * 3);
  const a0 = rnd() * TAU;
  shadowed(g, v, 0.06, 0.04, 0.06, 0.7, () => {
    for (let k = 0; k < n; k++) {
      const a = a0 + (k / n) * TAU + (rnd() - 0.5) * 0.4;
      const L = s * (0.75 + rnd() * 0.35);
      const bend = (rnd() - 0.5) * 0.6;
      const ca = Math.cos(a), sa = Math.sin(a);
      // lit side faces the moon (top-left)
      const lit = Math.max(0, -(ca * 0.6 + sa * 0.75));
      const col = mix('#1d3a2c', '#4f8a66', lit * 0.75);
      g.strokeStyle = col;
      g.fillStyle = col;
      const pts: [number, number][] = [];
      for (let q = 0; q <= 10; q++) {
        const t = q / 10;
        const ang = a + bend * t;
        pts.push([x + Math.cos(ang) * L * t, y + Math.sin(ang) * L * t]);
      }
      g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
      for (const p of pts) g.lineTo(p[0], p[1]);
      g.lineWidth = 0.012; g.stroke();
      for (let q = 1; q < 10; q++) {
        const t = q / 10;
        const [px, py] = pts[q];
        const ang = a + bend * t;
        const ll = L * 0.2 * Math.sin(t * Math.PI) + 0.01;
        for (const sd of [-1, 1]) {
          const la = ang + sd * 1.1;
          g.beginPath();
          g.moveTo(px, py);
          g.quadraticCurveTo(px + Math.cos(la) * ll * 0.6 + Math.cos(ang) * ll * 0.3, py + Math.sin(la) * ll * 0.6 + Math.sin(ang) * ll * 0.3, px + Math.cos(la) * ll + Math.cos(ang) * ll * 0.5, py + Math.sin(la) * ll + Math.sin(ang) * ll * 0.5);
          g.lineWidth = 0.022 * (1 - t * 0.5);
          g.stroke();
        }
      }
    }
  });
  // moonlit midrib highlights
  g.globalAlpha = 0.35;
  for (let k = 0; k < 3; k++) {
    const a = a0 + (k / 3) * TAU;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * s * 0.6, y + Math.sin(a) * s * 0.6);
    g.strokeStyle = '#9fd8b8'; g.lineWidth = 0.006; g.stroke();
  }
  g.globalAlpha = 1;
}

function stoneBody(g: G, v: View, x: number, y: number, r: number, seed: number, o: { moss?: number; light?: string; dark?: string; flat?: number; shadow?: number } = {}) {
  const rnd = mulberry32(seed);
  const sy = o.flat ?? 0.85;
  const shape = () => blob(g, x, y, r, mulberry32(seed), 9, 0.32, 1, sy);
  shadowed(g, v, r * 0.5, r * 0.25, r * 0.4, o.shadow ?? 0.85, () => { shape(); g.fillStyle = '#07090b'; g.fill(); });
  const gr = g.createLinearGradient(x - r * 0.7, y - r * 0.7, x + r * 0.6, y + r * 0.8);
  gr.addColorStop(0, o.light ?? '#76828c');
  gr.addColorStop(0.45, mix(o.light ?? '#76828c', o.dark ?? '#1a1f25', 0.55));
  gr.addColorStop(1, o.dark ?? '#11151a');
  shape(); g.fillStyle = gr; g.fill();
  g.save();
  shape(); g.clip();
  // facets and grain
  for (let k = 0; k < 14; k++) {
    const px = x + (rnd() - 0.5) * r * 1.8, py = y + (rnd() - 0.5) * r * 1.8;
    g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
    circle(g, px, py, r * (0.1 + rnd() * 0.25)); g.fill();
  }
  // crack
  g.beginPath();
  let cx = x - r * 0.4, cy = y - r * 0.1;
  g.moveTo(cx, cy);
  for (let k = 0; k < 4; k++) { cx += r * 0.22; cy += (rnd() - 0.4) * r * 0.25; g.lineTo(cx, cy); }
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = Math.max(0.006, r * 0.04); g.stroke();
  // moss cap on the moonward top
  const moss = o.moss ?? 0.6;
  if (moss > 0) {
    for (let k = 0; k < 60 * moss; k++) {
      const a = -2.3 + (rnd() - 0.5) * 2.0, d = r * Math.sqrt(rnd()) * 0.85;
      const mx = x + Math.cos(a) * d * 0.9, my = y + Math.sin(a) * d * sy;
      g.fillStyle = rnd() < 0.4 ? 'rgba(70,112,74,0.45)' : 'rgba(38,70,50,0.5)';
      g.beginPath(); g.ellipse(mx, my, r * (0.05 + rnd() * 0.08), r * (0.03 + rnd() * 0.05), rnd() * 3, 0, TAU); g.fill();
    }
  }
  // inner bevel: lit top-left rim, dark bottom-right
  g.translate(r * 0.05, r * 0.06); shape(); g.strokeStyle = 'rgba(190,220,235,0.22)'; g.lineWidth = r * 0.08; g.stroke();
  g.translate(-r * 0.12, -r * 0.13); shape(); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = r * 0.1; g.stroke();
  g.restore();
}

function log(g: G, v: View, x0: number, y0: number, x1: number, y1: number, r: number, seed: number) {
  const rnd = mulberry32(seed);
  const L = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0);
  g.save();
  g.translate(x0, y0); g.rotate(a);
  const body = () => { g.beginPath(); g.moveTo(0, -r); g.lineTo(L, -r * 0.9); g.arc(L, 0, r * 0.9, -Math.PI / 2, Math.PI / 2); g.lineTo(0, r); g.closePath(); };
  // shadow in world space direction (down-right): approximate with offset in local space
  const sdx = Math.cos(-a) * 0.05 - Math.sin(-a) * 0.08, sdy = Math.sin(-a) * 0.05 + Math.cos(-a) * 0.08;
  g.save(); g.translate(sdx, sdy); g.filter = `blur(${(0.05 * v.S).toFixed(1)}px)`; body(); g.fillStyle = 'rgba(0,0,0,0.75)'; g.fill(); g.restore();
  // lit side depends on which side faces the moon
  const up = Math.sin(a) * -0.6 + Math.cos(a) * 0.75 > 0 ? 1 : -1; // sign of local -y facing moon
  const gr = g.createLinearGradient(0, -r * up, 0, r * up);
  gr.addColorStop(0, '#5d5244'); gr.addColorStop(0.5, '#2c251e'); gr.addColorStop(1, '#0d0b09');
  body(); g.fillStyle = gr; g.fill();
  g.save(); body(); g.clip();
  for (let k = 0; k < 16; k++) {
    const yy = (rnd() * 2 - 1) * r * 0.9;
    const xa = rnd() * L, xb = xa + 0.1 + rnd() * 0.4;
    g.beginPath(); g.moveTo(xa, yy); g.lineTo(xb, yy + (rnd() - 0.5) * 0.02);
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 0.01 + rnd() * 0.01; g.stroke();
  }
  for (let k = 0; k < Math.round(L * 40); k++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(66,110,72,0.4)' : 'rgba(40,74,52,0.5)';
    g.beginPath(); g.ellipse(rnd() * L, -r * up * (0.1 + rnd() * 0.7), r * (0.1 + rnd() * 0.2), r * (0.06 + rnd() * 0.1), rnd(), 0, TAU); g.fill();
  }
  g.restore();
  // cut end with rings at x = 0
  g.beginPath(); g.ellipse(0, 0, r * 0.32, r, 0, 0, TAU);
  const eg = g.createRadialGradient(0, 0, 0, 0, 0, r);
  eg.addColorStop(0, '#8a7558'); eg.addColorStop(1, '#4a3c2c');
  g.fillStyle = eg; g.fill();
  for (let k = 1; k < 4; k++) { g.beginPath(); g.ellipse(0, 0, r * 0.32 * k / 4, r * k / 4, 0, 0, TAU); g.strokeStyle = 'rgba(30,20,10,0.5)'; g.lineWidth = 0.006; g.stroke(); }
  g.beginPath(); g.ellipse(0, 0, r * 0.32, r, 0, 0, TAU); g.strokeStyle = 'rgba(200,220,230,0.25)'; g.lineWidth = 0.01; g.stroke();
  // a broken branch stub
  g.beginPath(); g.moveTo(L * 0.6, -r * 0.8 * up); g.lineTo(L * 0.66, -r * 2.0 * up);
  g.strokeStyle = '#2a231c'; g.lineWidth = r * 0.35; g.stroke();
  g.restore();
}

function treeCrown(g: G, v: View, x: number, y: number, R: number, seed: number) {
  const rnd = mulberry32(seed);
  const clumps: [number, number, number][] = [];
  const n = Math.round(9 + R * 9);
  for (let k = 0; k < n; k++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()) * R * 0.7;
    clumps.push([x + Math.cos(a) * d, y + Math.sin(a) * d, R * (0.24 + rnd() * 0.2)]);
  }
  // sort so clumps nearer the moon (top-left) are drawn last (they sit higher)
  clumps.sort((p, q) => (p[0] + p[1]) - (q[0] + q[1])).reverse();
  // ground shadow, offset away from the moon
  g.save();
  g.filter = `blur(${(0.22 * v.S).toFixed(1)}px)`;
  g.fillStyle = 'rgba(0,0,0,0.6)';
  for (const [cx, cy, r] of clumps) { circle(g, cx + 0.32, cy + 0.42, r * 1.05); g.fill(); }
  g.restore();
  for (const [cx, cy, r] of clumps) {
    const gr = g.createRadialGradient(cx - r * 0.45, cy - r * 0.5, r * 0.05, cx, cy, r * 1.1);
    gr.addColorStop(0, '#5e9482'); gr.addColorStop(0.35, '#284c42'); gr.addColorStop(0.8, '#0f201c'); gr.addColorStop(1, '#050a09');
    shadowed(g, v, r * 0.35, r * 0.1, r * 0.15, 0.6, () => { blob(g, cx, cy, r, rnd, 10, 0.3); g.fillStyle = gr; g.fill(); });
    // leaf texture: small lit flecks on the moon side, dark flecks elsewhere
    for (let k = 0; k < 26; k++) {
      const a = rnd() * TAU, d = Math.sqrt(rnd()) * r * 0.95;
      const lx = cx + Math.cos(a) * d, ly = cy + Math.sin(a) * d;
      const litf = Math.max(0, -(Math.cos(a) * 0.65 + Math.sin(a) * 0.75)) * (d / r);
      g.fillStyle = litf > 0.3 ? `rgba(140,205,180,${0.2 + litf * 0.35})` : 'rgba(0,0,0,0.3)';
      g.beginPath(); g.ellipse(lx, ly, r * 0.09, r * 0.05, a + 1, 0, TAU); g.fill();
    }
  }
  // cool moon rim along the top-left of the whole crown
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (const [cx, cy, r] of clumps) {
    g.beginPath(); g.arc(cx, cy, r * 0.92, Math.PI * 1.05, Math.PI * 1.45);
    g.strokeStyle = 'rgba(120,190,200,0.12)'; g.lineWidth = r * 0.08; g.stroke();
  }
  g.restore();
}

// Rock outcrop that holds the cave mouth (part of the ground height field).
const CAVE_ROCKS: [number, number, number][] = [
  [0.05, 0.05, 0.8], [0.6, -0.25, 0.6], [1.5, -0.3, 0.78], [2.4, -0.25, 0.6], [2.95, 0.15, 0.7], [0.2, 0.75, 0.5],
  [2.85, 0.8, 0.42], [-0.15, 1.3, 0.4], [3.4, -0.1, 0.5], [0.85, 0.05, 0.3], [2.15, 0.05, 0.3],
  [0.3, 1.35, 0.42], [2.75, 1.3, 0.3], [3.4, 0.65, 0.38],
];

function cave(g: G, v: View) {
  const { x, y } = CAVE;
  const rnd = mulberry32(77);
  // cracks and ledges across the outcrop
  g.save();
  g.beginPath();
  for (const [rx, ry, rr] of CAVE_ROCKS) { g.moveTo(rx + rr * 0.9, ry); g.arc(rx, ry, rr * 0.9, 0, TAU); }
  g.clip();
  for (let k = 0; k < 16; k++) {
    let cx = -0.3 + rnd() * 4, cy = -0.4 + rnd() * 1.8;
    const pts: [number, number][] = [[cx, cy]];
    let a = rnd() * TAU;
    for (let q = 0; q < 6; q++) { a += (rnd() - 0.5) * 1.2; cx += Math.cos(a) * 0.12; cy += Math.sin(a) * 0.12; pts.push([cx, cy]); }
    g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 0.022; g.stroke();
    g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px - 0.012, py - 0.014) : g.moveTo(px - 0.012, py - 0.014)));
    g.strokeStyle = 'rgba(190,210,220,0.14)'; g.lineWidth = 0.01; g.stroke();
  }
  g.restore();
  const mouth = () => {
    g.beginPath(); g.moveTo(x - 0.5, y + 0.36);
    g.bezierCurveTo(x - 0.6, y - 0.2, x - 0.32, y - 0.55, x, y - 0.55);
    g.bezierCurveTo(x + 0.32, y - 0.55, x + 0.6, y - 0.2, x + 0.5, y + 0.36);
    g.quadraticCurveTo(x, y + 0.24, x - 0.5, y + 0.36); g.closePath();
  };
  shadowed(g, v, 0.1, 0, 0.03, 0.95, () => { mouth(); g.fillStyle = '#000'; g.fill(); });
  const mg = g.createLinearGradient(x, y + 0.36, x, y - 0.55);
  mg.addColorStop(0, '#2a1a12'); mg.addColorStop(0.3, '#0c0706'); mg.addColorStop(1, '#000000');
  mouth(); g.fillStyle = mg; g.fill();
  g.save(); mouth(); g.clip();
  for (let k = 0; k < 4; k++) {
    g.beginPath(); g.arc(x + (rnd() - 0.5) * 0.2, y - 0.75, 0.45 + k * 0.15, 0.4, Math.PI - 0.4);
    g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 0.04; g.stroke();
  }
  g.restore();
  // shadowed overhang lip with a faint moonlit edge
  g.beginPath(); g.moveTo(x - 0.5, y + 0.36);
  g.bezierCurveTo(x - 0.6, y - 0.2, x - 0.32, y - 0.55, x, y - 0.55);
  g.bezierCurveTo(x + 0.32, y - 0.55, x + 0.6, y - 0.2, x + 0.5, y + 0.36);
  g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 0.12; g.stroke();
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.05; g.stroke();
  for (let k = 0; k < 8; k++) stoneBody(g, v, x + (rnd() - 0.5) * 1.3, y + 0.45 + rnd() * 0.3, 0.03 + rnd() * 0.04, 40 + k, { moss: 0, shadow: 0.6 });
}

// A tiny tribesman seen from above (head, shoulders, arms), facing +x.
function person(g: G, v: View, x: number, y: number, ang: number, k: number, cloak: string, seed: number) {
  const rnd = mulberry32(seed);
  g.save();
  g.translate(x, y); g.rotate(ang); g.scale(k, k);
  shadowed(g, v, 0.04 * k, 0.02, 0.04, 0.85, () => {
    g.beginPath(); g.ellipse(-0.02, 0, 0.09, 0.15, 0, 0, TAU);
    g.fillStyle = hideFill(g, -0.02, 0, 0.15, cloak, '#140e0a'); g.fill();
  });
  for (const s of [-1, 1]) {
    g.beginPath(); g.moveTo(0.0, s * 0.11); g.quadraticCurveTo(0.08, s * 0.12, 0.12, s * 0.04);
    g.strokeStyle = '#7a5a40'; g.lineWidth = 0.035; g.stroke();
  }
  circle(g, 0.0, 0, 0.06); g.fillStyle = '#1a120c'; g.fill();
  circle(g, -0.01, -0.015, 0.03); g.fillStyle = 'rgba(120,90,70,0.35)'; g.fill();
  void rnd;
  g.restore();
}

function camp(g: G, v: View, path: Path) {
  const [fx, fy] = bonfirePos(path);
  // a fence of sharpened stakes around the camp
  for (let k = 0; k < 23; k++) {
    const a = Math.PI * (0.98 + 1.04 * (k / 22));
    const sx = fx + Math.cos(a) * 2.15, sy = fy + Math.sin(a) * 1.25 + 0.35;
    if (sx > fx - 0.62 && sx < fx + 0.62) continue;
    shadowed(g, v, 0.04, 0.05, 0.08, 0.85, () => { circle(g, sx, sy, 0.07); g.fillStyle = '#2b241d'; g.fill(); });
    circle(g, sx - 0.018, sy - 0.018, 0.035); g.fillStyle = '#8a765c'; g.fill();
    circle(g, sx, sy, 0.012); g.fillStyle = '#3a2e22'; g.fill();
  }
  // sitting logs in a ring around the fire, a tribesman on each
  const seats: [number, number][] = [[Math.PI * 1.0, 0.9], [Math.PI * 0.0, 0.9], [Math.PI * 1.3, 0.95], [Math.PI * 1.7, 0.95]];
  seats.forEach(([a, d], i) => {
    const sx = fx + Math.cos(a) * d, sy = fy + Math.sin(a) * d * 0.8;
    const t = a + Math.PI / 2;
    log(g, v, sx - Math.cos(t) * 0.24, sy - Math.sin(t) * 0.24, sx + Math.cos(t) * 0.24, sy + Math.sin(t) * 0.24, 0.07, 71 + i);
    person(g, v, sx - Math.cos(a) * 0.04, sy - Math.sin(a) * 0.04, a + Math.PI, 1.25, i % 2 ? '#7a644c' : '#66503a', 90 + i);
  });
  // fire pit: ash bed, ring of stones, a star of logs
  circle(g, fx, fy, 0.4);
  const ash = g.createRadialGradient(fx, fy, 0, fx, fy, 0.4);
  ash.addColorStop(0, '#3a2014'); ash.addColorStop(0.6, '#1c130e'); ash.addColorStop(1, '#100c09');
  g.fillStyle = ash; g.fill();
  for (let k = 0; k < 13; k++) {
    const a = (k / 13) * TAU;
    stoneBody(g, v, fx + Math.cos(a) * 0.4, fy + Math.sin(a) * 0.36, 0.065, 60 + k, { moss: 0, shadow: 0.6, light: '#7a7470' });
  }
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + 0.4;
    g.beginPath(); g.moveTo(fx + Math.cos(a) * 0.03, fy + Math.sin(a) * 0.03); g.lineTo(fx + Math.cos(a) * 0.33, fy + Math.sin(a) * 0.33);
    g.strokeStyle = '#140d08'; g.lineWidth = 0.075; g.stroke();
    g.strokeStyle = '#4a3220'; g.lineWidth = 0.03; g.stroke();
  }
}

function shrooms(g: G, v: View, x: number, y: number, seed: number) {
  const rnd = mulberry32(seed);
  for (let k = 0; k < 6; k++) {
    const a = rnd() * TAU, d = rnd() * 0.13;
    const mx = x + Math.cos(a) * d, my = y + Math.sin(a) * d, r = 0.022 + rnd() * 0.03;
    shadowed(g, v, 0.02, 0.01, 0.02, 0.8, () => { circle(g, mx, my, r); g.fillStyle = '#1c3a38'; g.fill(); });
    const mg = g.createRadialGradient(mx - r * 0.3, my - r * 0.3, 0, mx, my, r);
    mg.addColorStop(0, '#d8fff4'); mg.addColorStop(0.5, '#6ab8a8'); mg.addColorStop(1, '#1a3a36');
    circle(g, mx, my, r); g.fillStyle = mg; g.fill();
  }
}

// Small dressing around a single clearing (portraits): grass, pebbles, a fern in a corner.
export function paintPatchDecor(g: G, v: View, cx: number, cy: number, seed: number) {
  setT(g, v);
  g.lineCap = 'round';
  const rnd = mulberry32(seed);
  for (let k = 0; k < 60; k++) {
    const a = rnd() * TAU, d = 0.5 + rnd() * 0.6;
    grassTuft(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 0.06 + rnd() * 0.05, rnd);
  }
  for (let k = 0; k < 14; k++) {
    const a = rnd() * TAU, d = 0.5 + rnd() * 0.5;
    stoneBody(g, v, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 0.02 + rnd() * 0.03, 900 + k + seed * 20, { moss: 0, shadow: 0.5 });
  }
  const fa = rnd() * TAU;
  fern(g, v, cx + Math.cos(fa) * 0.92, cy + Math.sin(fa) * 0.92, 0.34, seed * 7);
}

// Static board at v.S px per tile (canvas of COLS*S x ROWS*S at v.ox, v.oy).
export function paintBoard(g: G, v: View, path: Path, towerTiles: [number, number][]) {
  const clear: [number, number][] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (!path.blocked[r * COLS + c]) clear.push([c, r]);
  paintGround(g, v, 0, 0, COLS, ROWS, { path, clearings: clear.filter(([c, r]) => !(r < 2 && c < 4)), trees: TREES, rocks: CAVE_ROCKS, seed: 1234 });
  setT(g, v);
  g.lineCap = 'round'; g.lineJoin = 'round';
  const rnd = mulberry32(4321);
  const towerSet = new Set(towerTiles.map(([c, r]) => c + ',' + r));
  // grass tufts, denser along the trail edges and between clearings
  for (let k = 0; k < 650; k++) {
    const x = rnd() * COLS, y = rnd() * ROWS;
    const c = Math.floor(x), r = Math.floor(y);
    const fx = x - c - 0.5, fy = y - r - 0.5;
    const blocked = path.blocked[r * COLS + c] === 1;
    const centre = Math.max(Math.abs(fx), Math.abs(fy)) < 0.34;
    if (towerSet.has(c + ',' + r) && centre) continue;
    if (!blocked && centre && rnd() < 0.85) continue;
    if (blocked) {
      // only near the trail edge
      let near = 9;
      for (let i = 0; i < path.n; i += 4) near = Math.min(near, Math.hypot(path.px[i] - x, path.py[i] - y));
      if (near < 0.38 || near > 0.6) continue;
    }
    grassTuft(g, x, y, 0.06 + rnd() * 0.05, rnd);
  }
  // small pebbles scattered on the moss
  for (let k = 0; k < 120; k++) {
    const x = rnd() * COLS, y = rnd() * ROWS;
    const c = Math.floor(x), r = Math.floor(y);
    if (path.blocked[r * COLS + c]) continue;
    stoneBody(g, v, x, y, 0.02 + rnd() * 0.03, 500 + k, { moss: 0, shadow: 0.5 });
  }
  for (const [x0, y0, x1, y1, r] of LOGS) log(g, v, x0, y0, x1, y1, r, Math.round(x0 * 100));
  for (const [x, y, r, s] of BOULDERS) stoneBody(g, v, x, y, r, s, { moss: 0.7 });
  for (const [x, y, s] of FERNS) fern(g, v, x, y, s, Math.round(x * 31 + y * 7));
  for (const [x, y] of SHROOMS) shrooms(g, v, x, y, Math.round(x * 71 + y * 3));
  camp(g, v, path);
  cave(g, v);
  for (const [x, y, R] of TREES) treeCrown(g, v, x, y, R, Math.round(x * 13 + y * 101));
  // vignette + grain, as on the existing board
  g.setTransform(1, 0, 0, 1, 0, 0);
  const W = COLS * v.S, H = ROWS * v.S;
  const vg = g.createRadialGradient(v.ox + W / 2, v.oy + H / 2, Math.min(W, H) * 0.35, v.ox + W / 2, v.oy + H / 2, Math.hypot(W, H) * 0.55);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,2,6,0.6)');
  g.fillStyle = vg; g.fillRect(v.ox, v.oy, W, H);
}

// Region of the cave roof: redraw the finished board inside it after the swarm so that enemies
// still inside the cave are hidden under the rock (pass a snapshot of the board taken before the swarm).
export function paintCaveRoof(g: G, v: View, snapshot: HTMLCanvasElement) {
  g.save();
  setT(g, v);
  g.beginPath(); g.rect(-0.5, -0.5, 4.2, CAVE.y - 0.12 + 0.5);
  g.clip();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(snapshot, 0, 0);
  g.restore();
}

// Additive night light that belongs to the board: the bonfire and the swarm glow in the cave.
export function paintLights(g: G, v: View, path: Path, time: number) {
  const [fx, fy] = bonfirePos(path);
  setT(g, v);
  g.save();
  g.globalCompositeOperation = 'lighter';
  const fl = 0.85 + 0.1 * Math.sin(time * 7.3) + 0.05 * Math.sin(time * 17);
  pool(g, fx, fy - 0.1, 2.6, '#FF7A2A', 0.42 * fl);
  pool(g, fx, fy, 1.3, '#FFA040', 0.75 * fl);
  // cave: the swarm boiling inside
  pool(g, CAVE.x, CAVE.y - 0.1, 1.6, '#FF5A1A', 0.5);
  pool(g, CAVE.x, CAVE.y - 0.3, 0.6, '#FF8A3A', 0.7);
  for (const [x, y] of SHROOMS) { pool(g, x, y, 0.55, SHROOM, 0.35); glowDot(g, x, y, 0.16, SHROOM, 0.35, 0.3); }
  // eyes of the swarm in the dark of the cave
  const er = mulberry32(5);
  for (let k = 0; k < 6; k++) {
    const ex = CAVE.x + (er() - 0.5) * 0.6, ey = CAVE.y - 0.15 - er() * 0.35;
    for (const s of [-1, 1]) glowDot(g, ex + s * 0.025, ey, 0.035, '#FF7A2A', 0.9, 0.7);
  }
  g.restore();
  // flames seen from above: tongues licking out from the log star, a hot core
  g.save();
  g.globalCompositeOperation = 'lighter';
  const rnd = mulberry32(Math.floor(time * 10));
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * TAU + rnd() * 0.4;
    const L = 0.16 + rnd() * 0.14;
    const gx = fx + Math.cos(a) * L * 0.5, gy = fy + Math.sin(a) * L * 0.5;
    g.save(); g.translate(gx, gy); g.rotate(a);
    const fg = g.createRadialGradient(-L * 0.3, 0, 0, 0, 0, L * 0.7);
    fg.addColorStop(0, 'rgba(255,200,110,0.55)'); fg.addColorStop(0.5, 'rgba(255,120,40,0.35)'); fg.addColorStop(1, 'rgba(255,80,20,0)');
    g.fillStyle = fg;
    g.beginPath(); g.ellipse(0, 0, L * 0.7, L * 0.28, 0, 0, TAU); g.fill();
    g.restore();
  }
  glowDot(g, fx, fy, 0.22, '#FF9A3C', 0.7, 0.35);
  for (let k = 0; k < 8; k++) glowDot(g, fx + (rnd() - 0.5) * 0.7, fy - 0.15 - rnd() * 0.7, 0.025, '#FFA040', 0.8, 0.5);
  g.restore();
}

// ---------- towers ----------
export interface TowerOpts { angle?: number; time?: number; ring?: boolean; pool?: boolean; fire?: number }

// Faint role ring on the ground + soft light pool. Called by paintTower unless disabled.
export function paintTowerFloor(g: G, role: StoneRole, v: View, x: number, y: number) {
  const col = ROLE_COLOR[role];
  setT(g, v);
  g.save();
  g.globalCompositeOperation = 'lighter';
  pool(g, x, y, 1.15, col, 0.75);
  g.beginPath(); g.arc(x, y, 0.47, 0, TAU);
  g.strokeStyle = rgba(col, 0.16); g.lineWidth = 0.07; g.stroke();
  g.strokeStyle = rgba(col, 0.38); g.lineWidth = 0.018; g.stroke();
  g.restore();
}

export function paintTower(g: G, role: StoneRole, v: View, x: number, y: number, o: TowerOpts = {}) {
  if (o.ring !== false) paintTowerFloor(g, role, v, x, y);
  const ang = o.angle ?? -Math.PI / 2;
  const time = o.time ?? 0;
  g.save();
  g.lineCap = 'round'; g.lineJoin = 'round';
  switch (role) {
    case 'shooter': slinger(g, v, x, y, ang, time); break;
    case 'bombard': rockThrower(g, v, x, y, ang, o.fire ?? 0); break;
    case 'snare': tarPit(g, v, x, y, time); break;
    case 'treasury': hut(g, v, x, y, time); break;
  }
  g.restore();
}

function hideFill(g: G, x: number, y: number, r: number, light = '#7a6248', dark = '#1f1610') {
  const gr = g.createLinearGradient(x - r, y - r, x + r, y + r);
  gr.addColorStop(0, light); gr.addColorStop(0.5, mix(light, dark, 0.55)); gr.addColorStop(1, dark);
  return gr;
}

// Sling Thrower: a hunter on a flat rock, whirling a sling (cyan trail), a pile of stones.
function slinger(g: G, v: View, x: number, y: number, ang: number, time: number) {
  const col = ROLE_COLOR.shooter;
  const skin = '#8a6448', skinLit = '#b88a66';
  setT(g, v, x, y);
  // flat rock slab
  stoneBody(g, v, 0.02, 0.03, 0.38, 301, { moss: 0.35, light: '#56616a', dark: '#0e1216', flat: 0.88 });
  // ammo pile
  const rnd = mulberry32(17);
  for (let k = 0; k < 7; k++) {
    const a = rnd() * TAU, d = rnd() * 0.07;
    stoneBody(g, v, -0.2 + Math.cos(a) * d, 0.2 + Math.sin(a) * d, 0.04 + rnd() * 0.015, 310 + k, { moss: 0, light: '#9aa4ac', shadow: 0.7 });
  }
  // the hunter, facing the target (+x after rotation)
  setT(g, v, x, y, ang, 1.3);
  const hx = 0.06, hy = 0.27; // throwing hand, arm stretched out to the right
  const R = 0.15;
  const spin = time * 9;
  // feet planted wide, toes forward
  for (const s of [-1, 1]) {
    g.beginPath(); g.ellipse(0.1, s * 0.08, 0.045, 0.026, s * 0.2, 0, TAU);
    g.fillStyle = skin; g.fill();
  }
  // shoulders: fur cloak seen from above, wider than deep
  const cloak = () => { g.beginPath(); g.ellipse(-0.03, 0, 0.1, 0.18, 0, 0, TAU); };
  shadowed(g, v, 0.05, 0.03, 0.05, 0.85, () => { cloak(); g.fillStyle = hideFill(g, -0.03, 0, 0.18, '#b89470', '#3a2a1c'); g.fill(); });
  g.save(); cloak(); g.clip();
  for (let k = 0; k < 40; k++) {
    const py = -0.18 + rnd() * 0.36, px = -0.12 + rnd() * 0.16;
    g.beginPath(); g.moveTo(px, py); g.lineTo(px - 0.03, py + Math.sign(py) * 0.012);
    g.strokeStyle = rnd() < 0.5 ? 'rgba(230,200,160,0.35)' : 'rgba(0,0,0,0.35)'; g.lineWidth = 0.006; g.stroke();
  }
  g.restore();
  // arms: left reaching forward towards the target, right stretched out to the sling
  const arm = (x0: number, y0: number, x1: number, y1: number, cx: number, cy: number) => {
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1);
    g.strokeStyle = '#2a1c12'; g.lineWidth = 0.05; g.stroke();
    g.strokeStyle = skin; g.lineWidth = 0.034; g.stroke();
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1);
    g.strokeStyle = rgba(skinLit, 0.6); g.lineWidth = 0.01; g.stroke();
    circle(g, x1, y1, 0.026); g.fillStyle = skin; g.fill();
  };
  arm(-0.01, -0.14, 0.22, -0.08, 0.12, -0.19);
  arm(-0.01, 0.15, hx, hy, 0.0, 0.24);
  // cyan whirl: the sling spinning around the outstretched hand
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 20; k++) {
    const f = k / 20;
    const a = spin - f * 5.0;
    g.beginPath(); g.arc(hx, hy, R, a - 0.25, a);
    g.strokeStyle = rgba(col, 0.9 * (1 - f) * (1 - f));
    g.lineWidth = 0.035 * (1 - f * 0.6);
    g.stroke();
  }
  g.beginPath(); g.arc(hx, hy, R, 0, TAU); g.strokeStyle = rgba(col, 0.18); g.lineWidth = 0.01; g.stroke();
  g.restore();
  const px = hx + Math.cos(spin) * R, py = hy + Math.sin(spin) * R;
  g.beginPath(); g.moveTo(hx, hy); g.lineTo(px, py);
  g.strokeStyle = '#e8d4b4'; g.lineWidth = 0.008; g.stroke();
  // head: dark hair with a cyan headband and one feather
  shadowed(g, v, 0.03, 0.02, 0.03, 0.85, () => { circle(g, 0.0, 0, 0.075); g.fillStyle = '#16100c'; g.fill(); });
  const hg = g.createRadialGradient(-0.02, -0.03, 0, 0, 0, 0.075);
  hg.addColorStop(0, '#6a5444'); hg.addColorStop(1, '#120c08');
  circle(g, 0.0, 0, 0.075); g.fillStyle = hg; g.fill();
  for (let k = 0; k < 9; k++) {
    const a = Math.PI + (k - 4) * 0.28;
    g.beginPath(); g.moveTo(0.04, (k - 4) * 0.008); g.quadraticCurveTo(-0.01, (k - 4) * 0.014, Math.cos(a) * 0.07, Math.sin(a) * 0.07);
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.004; g.stroke();
  }
  circle(g, 0.0, 0, 0.068); g.strokeStyle = col; g.lineWidth = 0.014; g.stroke();
  g.beginPath(); g.moveTo(-0.05, -0.03); g.quadraticCurveTo(-0.13, -0.06, -0.19, -0.02);
  g.strokeStyle = '#0c2830'; g.lineWidth = 0.032; g.stroke();
  g.strokeStyle = col; g.lineWidth = 0.022; g.stroke();
  g.strokeStyle = '#e8fbff'; g.lineWidth = 0.005; g.stroke();
  g.beginPath(); g.arc(0.0, 0, 0.05, Math.PI * 1.05, Math.PI * 1.55);
  g.strokeStyle = 'rgba(190,220,230,0.35)'; g.lineWidth = 0.012; g.stroke();
  // glowing stone in the pouch
  g.save(); g.globalCompositeOperation = 'lighter';
  glowDot(g, px, py, 0.1, col, 1, 0.95);
  g.restore();
  circle(g, px, py, 0.022); g.fillStyle = '#dff8ff'; g.fill();
}

// Rock Thrower: a log lever balanced on a forked stump, a boulder in its cradle, a boulder pile.
function rockThrower(g: G, v: View, x: number, y: number, ang: number, fire: number) {
  const col = ROLE_COLOR.bombard;
  void fire;
  setT(g, v, x, y);
  // boulder pile (ammunition) behind the lever
  const pa = ang + Math.PI * 0.75;
  const pile: [number, number, number][] = [[0.3, 0, 0.09], [0.36, 0.5, 0.075], [0.34, -0.5, 0.07], [0.22, 0.25, 0.06]];
  for (const [d, da, r] of pile) stoneBody(g, v, Math.cos(pa + da) * d, Math.sin(pa + da) * d, r, 420 + Math.round(r * 100), { moss: 0.3, light: '#7c8892' });
  setT(g, v, x, y, ang);
  // lever: a thick log, throwing end towards the target (+x)
  const L0 = -0.4, L1 = 0.3, lr = 0.07;
  const logShape = () => { g.beginPath(); g.moveTo(L0, -lr); g.lineTo(L1, -lr * 0.85); g.lineTo(L1, lr * 0.85); g.lineTo(L0, lr); g.closePath(); };
  shadowed(g, v, 0.06, 0.05, 0.09, 0.9, () => {
    logShape();
    const lg = g.createLinearGradient(0, -lr, 0, lr);
    lg.addColorStop(0, '#7a684f'); lg.addColorStop(0.45, '#40321f'); lg.addColorStop(1, '#130d08');
    g.fillStyle = lg; g.fill();
  });
  g.save(); logShape(); g.clip();
  for (let k = 0; k < 9; k++) {
    const yy = -lr + (k + 0.5) * (lr * 2 / 9);
    g.beginPath(); g.moveTo(L0, yy); g.lineTo(L1, yy + 0.004);
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.005; g.stroke();
  }
  g.restore();
  // blue ochre bands
  for (const bx of [-0.25, 0.14, 0.2]) { g.fillStyle = rgba(col, 0.9); g.fillRect(bx, -lr * 0.95, 0.022, lr * 1.9); }
  // counterweight: a net full of stones on the short end
  stoneBody(g, v, L0 - 0.02, 0, 0.11, 431, { moss: 0, light: '#68727a' });
  g.beginPath();
  for (let k = -2; k <= 2; k++) { g.moveTo(L0 - 0.12, k * 0.045); g.lineTo(L0 + 0.09, k * 0.045 + 0.02); g.moveTo(L0 - 0.02 + k * 0.045, -0.11); g.lineTo(L0 - 0.02 + k * 0.045 + 0.01, 0.11); }
  g.strokeStyle = 'rgba(200,180,140,0.5)'; g.lineWidth = 0.007; g.stroke();
  // fulcrum: two forked posts either side of the log, lashed with blue cord
  for (const s of [-1, 1]) {
    shadowed(g, v, 0.03, 0.03, 0.05, 0.85, () => { circle(g, -0.08, s * 0.12, 0.05); g.fillStyle = '#3c2e20'; g.fill(); });
    for (let k = 1; k < 3; k++) { circle(g, -0.08, s * 0.12, 0.05 * k / 3); g.strokeStyle = 'rgba(15,8,4,0.6)'; g.lineWidth = 0.005; g.stroke(); }
    circle(g, -0.095, s * 0.105, 0.02); g.fillStyle = 'rgba(160,140,110,0.5)'; g.fill();
  }
  g.beginPath(); g.moveTo(-0.08, -0.12); g.lineTo(-0.08, 0.12);
  g.strokeStyle = '#2a1f14'; g.lineWidth = 0.03; g.stroke();
  for (const dx of [-0.11, -0.05]) {
    g.beginPath(); g.moveTo(-0.08 + dx * 0.2, -lr - 0.01); g.lineTo(-0.08 - dx * 0.2, lr + 0.01);
    g.strokeStyle = col; g.lineWidth = 0.014; g.stroke();
  }
  // cradle at the throwing end: a hide cup with a big boulder in it
  g.beginPath(); g.ellipse(L1 + 0.06, 0, 0.16, 0.16, 0, 0, TAU);
  shadowed(g, v, 0.04, 0.03, 0.05, 0.8, () => { g.fillStyle = '#2a2018'; g.fill(); });
  g.beginPath(); g.ellipse(L1 + 0.06, 0, 0.16, 0.16, 0, 0, TAU);
  g.strokeStyle = '#8a7050'; g.lineWidth = 0.014; g.stroke();
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU;
    g.beginPath(); g.moveTo(L1 + 0.06 + Math.cos(a) * 0.12, Math.sin(a) * 0.12); g.lineTo(L1 + 0.06 + Math.cos(a) * 0.16, Math.sin(a) * 0.16);
    g.strokeStyle = rgba(col, 0.8); g.lineWidth = 0.009; g.stroke();
  }
  stoneBody(g, v, L1 + 0.06, 0, 0.13, 440, { moss: 0.25, light: '#9aa6b0', dark: '#1a1f24' });
  // blue handprint on the boulder
  g.save(); g.globalCompositeOperation = 'lighter';
  glowDot(g, L1 + 0.05, -0.01, 0.1, col, 0.7, 0.2);
  g.restore();
  g.fillStyle = rgba(mix(col, '#ffffff', 0.35), 0.95);
  circle(g, L1 + 0.05, 0, 0.03); g.fill();
  for (let k = 0; k < 4; k++) { circle(g, L1 + 0.09, (k - 1.5) * 0.02, 0.01); g.fill(); }
  circle(g, L1 + 0.04, -0.045, 0.01); g.fill();
}

// Tar Pit: a black, glossy pool with bones at its rim; the gloss catches the moon in ice blue.
function tarPit(g: G, v: View, x: number, y: number, time: number) {
  const col = ROLE_COLOR.snare;
  setT(g, v, x, y);
  // mud rim
  const rim = () => blob(g, 0, 0, 0.44, mulberry32(51), 12, 0.16);
  shadowed(g, v, 0.04, -0.02, -0.03, 0.5, () => { rim(); g.fillStyle = '#2a2219'; g.fill(); });
  rim(); g.fillStyle = hideFill(g, 0, 0, 0.44, '#4c4031', '#15110c'); g.fill();
  // inner tar pool (a recess: dark rim on the moon side)
  const tar = () => blob(g, 0.01, 0.01, 0.34, mulberry32(52), 12, 0.2);
  tar(); g.fillStyle = '#020203'; g.fill();
  g.save(); tar(); g.clip();
  const tg = g.createRadialGradient(-0.05, -0.08, 0.02, 0, 0, 0.36);
  tg.addColorStop(0, '#141a22'); tg.addColorStop(0.6, '#06080b'); tg.addColorStop(1, '#000');
  tar(); g.fillStyle = tg; g.fill();
  // inner shadow from the rim on the top-left
  g.translate(0.03, 0.04); tar(); g.strokeStyle = 'rgba(0,0,0,0.9)'; g.lineWidth = 0.06; g.stroke(); g.translate(-0.03, -0.04);
  // gloss: moon reflection arcs and bubbles, ice blue
  g.globalCompositeOperation = 'lighter';
  g.beginPath(); g.ellipse(-0.08, -0.1, 0.16, 0.06, -0.6, Math.PI * 1.05, Math.PI * 1.85);
  g.strokeStyle = rgba(col, 0.5); g.lineWidth = 0.025; g.stroke();
  g.beginPath(); g.ellipse(0.08, 0.1, 0.18, 0.08, -0.5, 0.1, 0.9);
  g.strokeStyle = rgba(col, 0.22); g.lineWidth = 0.014; g.stroke();
  const rnd = mulberry32(53);
  for (let k = 0; k < 7; k++) {
    const a = rnd() * TAU, d = rnd() * 0.24, r = 0.015 + rnd() * 0.025;
    const bx = Math.cos(a) * d, by = Math.sin(a) * d;
    g.beginPath(); g.arc(bx, by, r, Math.PI * 1.0, Math.PI * 1.7);
    g.strokeStyle = rgba(col, 0.75); g.lineWidth = 0.008; g.stroke();
    g.beginPath(); g.arc(bx, by, r, 0, TAU); g.strokeStyle = rgba(col, 0.15); g.lineWidth = 0.004; g.stroke();
  }
  // slow ripple rings (the snare at work)
  for (let k = 0; k < 2; k++) {
    const p = (time * 0.4 + k * 0.5) % 1;
    g.beginPath(); g.ellipse(0.02, 0.02, 0.05 + p * 0.25, 0.04 + p * 0.22, 0, 0, TAU);
    g.strokeStyle = rgba(col, 0.25 * (1 - p)); g.lineWidth = 0.01; g.stroke();
  }
  g.restore();
  // bones at the rim: rib cage, a skull, a long bone, a tusk
  const bone = '#d8ccb0', boneDark = '#5a5040';
  const boneStroke = (w: number) => { g.strokeStyle = boneDark; g.lineWidth = w + 0.012; g.stroke(); g.strokeStyle = bone; g.lineWidth = w; g.stroke(); };
  // ribs sinking on the right
  for (let k = 0; k < 4; k++) {
    g.beginPath(); g.arc(0.3, 0.05 + k * 0.06 - 0.1, 0.1, Math.PI * 0.6, Math.PI * 1.25);
    boneStroke(0.014);
  }
  g.beginPath(); g.moveTo(0.27, -0.14); g.lineTo(0.33, 0.14); boneStroke(0.018);
  // skull half sunk at the top-left
  shadowed(g, v, 0.02, 0.01, 0.02, 0.8, () => { g.beginPath(); g.ellipse(-0.24, -0.25, 0.07, 0.055, -0.6, 0, TAU); g.fillStyle = bone; g.fill(); });
  for (const s of [-1, 1]) { circle(g, -0.24 + s * 0.022, -0.24 + s * 0.012, 0.014); g.fillStyle = '#1a1612'; g.fill(); }
  // long bone across the bottom rim
  g.beginPath(); g.moveTo(-0.28, 0.24); g.lineTo(-0.04, 0.36); boneStroke(0.02);
  for (const [bx, by] of [[-0.28, 0.24], [-0.04, 0.36]]) { circle(g, bx, by, 0.022); g.fillStyle = bone; g.fill(); }
  // tusk curving out of the tar
  g.beginPath(); g.moveTo(-0.12, 0.08); g.quadraticCurveTo(-0.3, 0.06, -0.36, -0.06); boneStroke(0.022);
  // a couple of sharpened stakes
  for (const [sx, sy] of [[0.18, -0.36], [0.36, -0.22]]) {
    circle(g, sx, sy, 0.03); g.fillStyle = '#2e251c'; g.fill();
    circle(g, sx - 0.008, sy - 0.008, 0.012); g.fillStyle = '#7a6650'; g.fill();
  }
  // faint ice glints
  g.save(); g.globalCompositeOperation = 'lighter';
  glowDot(g, -0.12, -0.14, 0.06, col, 0.6, 0.6);
  glowDot(g, 0.1, 0.06, 0.04, col, 0.4, 0.4);
  g.restore();
}

// Forager's Hut: a conical hide tent seen from above, baskets of gold forage, a drying rack.
function hut(g: G, v: View, x: number, y: number, time: number) {
  const col = ROLE_COLOR.treasury;
  setT(g, v, x, y);
  // drying rack along the top: two posts, a bar, hanging strips
  const rx0 = -0.36, rx1 = 0.12, ry = -0.36;
  for (const px of [rx0, rx1]) { shadowed(g, v, 0.02, 0.02, 0.03, 0.8, () => { circle(g, px, ry, 0.025); g.fillStyle = '#3a2e22'; g.fill(); }); }
  g.beginPath(); g.moveTo(rx0, ry); g.lineTo(rx1, ry); g.strokeStyle = '#5c4a36'; g.lineWidth = 0.018; g.stroke();
  for (let k = 0; k < 6; k++) {
    const sx = rx0 + 0.06 + k * 0.07;
    g.beginPath(); g.moveTo(sx, ry); g.lineTo(sx + 0.01, ry + 0.07 + (k % 2) * 0.02);
    g.strokeStyle = k % 3 === 1 ? '#7a3a28' : '#8a5a38'; g.lineWidth = 0.022; g.stroke();
  }
  // baskets of forage (gold) at the lower right
  const basket = (bx: number, by: number, r: number, seed: number) => {
    shadowed(g, v, 0.03, 0.025, 0.04, 0.8, () => { circle(g, bx, by, r); g.fillStyle = '#4a3a26'; g.fill(); });
    for (let k = 0; k < 3; k++) { circle(g, bx, by, r * (0.55 + k * 0.17)); g.strokeStyle = k % 2 ? '#6e5634' : '#2c2216'; g.lineWidth = 0.012; g.stroke(); }
    const rnd = mulberry32(seed);
    g.save(); g.globalCompositeOperation = 'lighter';
    glowDot(g, bx, by, r * 1.6, col, 0.8, 0.3);
    g.restore();
    for (let k = 0; k < 7; k++) {
      const a = rnd() * TAU, d = rnd() * r * 0.55;
      circle(g, bx + Math.cos(a) * d, by + Math.sin(a) * d, r * 0.18);
      g.fillStyle = k % 2 ? '#FFD23F' : '#E8A020'; g.fill();
      circle(g, bx + Math.cos(a) * d - r * 0.05, by + Math.sin(a) * d - r * 0.05, r * 0.06);
      g.fillStyle = '#FFF4C0'; g.fill();
    }
  };
  basket(0.32, 0.22, 0.11, 61);
  basket(0.12, 0.36, 0.085, 62);
  basket(-0.34, 0.2, 0.07, 63);
  // the tent: 8 hide panels converging to the smoke hole
  const N = 8, R = 0.33;
  const cx = -0.04, cy = -0.02;
  const corner = (k: number) => { const a = (k / N) * TAU + 0.2; const rr = R * (k % 2 ? 0.96 : 1.04); return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr] as const; };
  shadowed(g, v, 0.08, 0.05, 0.08, 0.9, () => {
    g.beginPath();
    for (let k = 0; k < N; k++) { const [px, py] = corner(k); if (k) g.lineTo(px, py); else g.moveTo(px, py); }
    g.closePath(); g.fillStyle = '#2a2018'; g.fill();
  });
  for (let k = 0; k < N; k++) {
    const [ax, ay] = corner(k), [bx, by] = corner(k + 1);
    const mid = Math.atan2((ay + by) / 2 - cy, (ax + bx) / 2 - cx);
    const lit = Math.max(0, -(Math.cos(mid) * 0.62 + Math.sin(mid) * 0.75));
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(ax, ay); g.lineTo(bx, by); g.closePath();
    const base = k % 2 ? '#5e4a36' : '#6c563e';
    const pg = g.createLinearGradient(cx, cy, (ax + bx) / 2, (ay + by) / 2);
    pg.addColorStop(0, mix(base, '#000', 0.5)); pg.addColorStop(1, mix(mix(base, '#000', 0.55), '#a89070', lit * 0.55));
    g.fillStyle = pg; g.fill();
    g.strokeStyle = 'rgba(10,6,3,0.7)'; g.lineWidth = 0.008; g.stroke();
    // stitching along the seam
    g.save(); g.setLineDash([0.012, 0.014]);
    g.beginPath(); g.moveTo(cx + (ax - cx) * 0.25, cy + (ay - cy) * 0.25); g.lineTo(ax, ay);
    g.strokeStyle = 'rgba(200,180,140,0.35)'; g.lineWidth = 0.005; g.stroke();
    g.restore();
  }
  // gold sun spiral painted on two panels
  for (const k of [1, 5]) {
    const [ax, ay] = corner(k), [bx, by] = corner(k + 1);
    const sx = cx + ((ax + bx) / 2 - cx) * 0.62, sy = cy + ((ay + by) / 2 - cy) * 0.62;
    g.beginPath();
    for (let q = 0; q < 24; q++) { const a = q * 0.55, r = 0.004 + q * 0.0018; const px = sx + Math.cos(a) * r, py = sy + Math.sin(a) * r; if (q) g.lineTo(px, py); else g.moveTo(px, py); }
    g.strokeStyle = rgba(col, 0.9); g.lineWidth = 0.008; g.stroke();
  }
  // door flap on the lower left, warm light inside
  const [dx0, dy0] = corner(3), [dx1, dy1] = corner(4);
  g.beginPath(); g.moveTo(cx + (dx0 - cx) * 0.45, cy + (dy0 - cy) * 0.45); g.lineTo(dx0, dy0); g.lineTo((dx0 + dx1) / 2, (dy0 + dy1) / 2); g.closePath();
  g.fillStyle = '#120a04'; g.fill();
  g.save(); g.globalCompositeOperation = 'lighter';
  glowDot(g, (dx0 * 2 + dx1) / 3, (dy0 * 2 + dy1) / 3, 0.08, col, 0.5, 0.2);
  g.restore();
  // poles poking out of the smoke hole
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU + 0.5;
    g.beginPath(); g.moveTo(cx - Math.cos(a) * 0.03, cy - Math.sin(a) * 0.03); g.lineTo(cx + Math.cos(a) * 0.12, cy + Math.sin(a) * 0.12);
    g.strokeStyle = '#1a120a'; g.lineWidth = 0.022; g.stroke();
    g.strokeStyle = '#7a6448'; g.lineWidth = 0.009; g.stroke();
  }
  // smoke hole glow
  g.save(); g.globalCompositeOperation = 'lighter';
  const p = 0.8 + 0.2 * Math.sin(time * 3);
  glowDot(g, cx, cy, 0.16, col, 0.9 * p, 0.7);
  g.restore();
}

// ---------- swarm ----------
const emberCache = new Map<string, HTMLCanvasElement>();
// One swarm enemy: additive halo + a small hot body with a hint of a beast (ears, tail).
export function paintEmber(g: G, v: View, x: number, y: number, kind: EmberKind, hx: number, hy: number, pass: 'halo' | 'body') {
  const col = STONE_EMBER[kind];
  const r = EMBER_R[kind];
  setT(g, v, x, y, Math.atan2(hy, hx));
  if (pass === 'halo') {
    const hc = mix(col, '#b0101a', 0.4);
    const HR = r * 3;
    const key = 'h' + kind + v.S;
    let c = emberCache.get(key);
    if (!c) {
      const n = Math.max(4, Math.ceil(HR * 2 * v.S));
      c = makeCanvas(n, n);
      const q = c.getContext('2d')!;
      const gr = q.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
      gr.addColorStop(0, rgba(hc, 0.9)); gr.addColorStop(0.3, rgba(hc, 0.45)); gr.addColorStop(0.65, rgba(hc, 0.12)); gr.addColorStop(1, rgba(hc, 0));
      q.fillStyle = gr; q.fillRect(0, 0, n, n);
      emberCache.set(key, c);
    }
    g.drawImage(c, -HR, -HR, HR * 2, HR * 2);
    return;
  }
  const hot = mix(col, '#ffffff', 0.55);
  if (kind === 'brute') {
    // cave-boar: dark body, glowing warm outline, tusks
    const body = () => { g.beginPath(); g.ellipse(-0.02, 0, r * 1.15, r * 0.8, 0, 0, TAU); };
    shadowed(g, v, 0.04, 0.02, 0.03, 0.8, () => { body(); g.fillStyle = '#1a0806'; g.fill(); });
    const gr = g.createRadialGradient(r * 0.2, -r * 0.2, 0, 0, 0, r * 1.2);
    gr.addColorStop(0, mix(col, '#000', 0.45)); gr.addColorStop(1, '#140504');
    body(); g.fillStyle = gr; g.fill();
    g.save(); g.shadowColor = col; g.shadowBlur = 0.06 * v.S; body(); g.strokeStyle = col; g.lineWidth = r * 0.12; g.stroke(); g.restore();
    body(); g.strokeStyle = hot; g.lineWidth = r * 0.05; g.stroke();
    const cg = g.createRadialGradient(r * 0.45, 0, 0, r * 0.45, 0, r * 0.4);
    cg.addColorStop(0, '#fff0d0'); cg.addColorStop(0.4, hot); cg.addColorStop(1, rgba(col, 0));
    g.fillStyle = cg; g.fillRect(-r * 0.3, -r * 0.5, r, r);
    for (const s of [-1, 1]) {
      g.beginPath(); g.moveTo(r * 0.95, s * r * 0.3); g.quadraticCurveTo(r * 1.35, s * r * 0.4, r * 1.3, s * r * 0.75);
      g.strokeStyle = '#ffe2b0'; g.lineWidth = r * 0.12; g.stroke();
      circle(g, r * 0.7, s * r * 0.3, r * 0.1); g.fillStyle = '#fff0c0'; g.fill();
    }
    return;
  }
  // small ember beast: teardrop body, two ear nubs, short tail
  const body = () => {
    g.beginPath();
    g.moveTo(r * 1.15, 0);
    g.quadraticCurveTo(r * 0.9, -r * 0.8, -r * 0.2, -r * 0.75);
    g.quadraticCurveTo(-r * 1.1, -r * 0.6, -r * 1.05, 0);
    g.quadraticCurveTo(-r * 1.1, r * 0.6, -r * 0.2, r * 0.75);
    g.quadraticCurveTo(r * 0.9, r * 0.8, r * 1.15, 0);
    g.closePath();
  };
  const gr = g.createRadialGradient(r * 0.25, -r * 0.2, 0, 0, 0, r * 1.15);
  gr.addColorStop(0, '#fff3e0'); gr.addColorStop(0.35, hot); gr.addColorStop(0.8, col); gr.addColorStop(1, mix(col, '#000', 0.35));
  body(); g.fillStyle = gr; g.fill();
  if (kind !== 'swarmling') {
    g.fillStyle = col;
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(r * 0.55, s * r * 0.35); g.lineTo(r * 0.3, s * r * 1.0); g.lineTo(r * 0.1, s * r * 0.5); g.closePath(); g.fill(); }
    g.beginPath(); g.moveTo(-r * 0.95, 0); g.lineTo(-r * 1.45, (kind === 'runner' ? 0.15 : -0.2) * r);
    g.strokeStyle = rgba(col, 0.6); g.lineWidth = r * 0.14; g.stroke();
  }
  body(); g.strokeStyle = mix(col, '#000', 0.4); g.lineWidth = r * 0.1; g.stroke();
}

// ---------- boss ----------
export interface BossOpts { angle?: number; hp?: number; time?: number; scale?: number }
// The Mammoth, heading +x when angle = 0: a shaggy dark mass with a glowing ember rim,
// a domed head, long tapering tusks and a trunk hanging forward between them.
export function paintBoss(g: G, v: View, x: number, y: number, o: BossOpts = {}) {
  const col = STONE_EMBER.boss;
  const hot = '#FFB070';
  const ang = o.angle ?? 0;
  const K = o.scale ?? 1;
  const rnd = mulberry32(808);
  setT(g, v, x, y, 0, K);
  g.save(); g.globalCompositeOperation = 'lighter';
  pool(g, 0, 0, 1.5, mix(col, '#b0101a', 0.35), 0.8);
  g.restore();
  setT(g, v, x, y, ang, K);
  // silhouette from a smooth union of body and head (signed distance, soft min)
  const el = (px: number, py: number, cx: number, rx: number, ry: number) => (Math.hypot((px - cx) / rx, py / ry) - 1) * Math.min(rx, ry);
  const sdf = (px: number, py: number) => {
    const smin = (a: number, b: number, k: number) => { const h = Math.max(0, Math.min(1, 0.5 + 0.5 * (b - a) / k)); return b * (1 - h) + a * h - k * h * (1 - h); };
    const shoulders = el(px, py, 0.0, 0.4, 0.45);
    const hips = el(px, py, -0.4, 0.34, 0.31);
    const head = el(px, py, 0.42, 0.25, 0.29);
    return smin(smin(shoulders, hips, 0.2), head, 0.1);
  };
  const N = 140;
  const outline: [number, number][] = [];
  const normal: [number, number][] = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU;
    let t = 0.05;
    while (t < 1.2 && sdf(Math.cos(a) * t, Math.sin(a) * t) < 0) t += 0.003;
    const px = Math.cos(a) * t, py = Math.sin(a) * t;
    outline.push([px, py]);
    const e = 0.01;
    const nx = sdf(px + e, py) - sdf(px - e, py), ny = sdf(px, py + e) - sdf(px, py - e);
    const l = Math.hypot(nx, ny) || 1;
    normal.push([nx / l, ny / l]);
  }
  const silhouette = (grow = 0) => {
    g.beginPath();
    for (let i = 0; i <= N; i++) {
      const p = outline[i % N], n = normal[i % N];
      const X = p[0] + n[0] * grow, Y = p[1] + n[1] * grow;
      if (i) g.lineTo(X, Y); else g.moveTo(X, Y);
    }
    g.closePath();
  };
  // drop shadow
  g.save();
  g.translate(Math.cos(-ang) * 0.07 - Math.sin(-ang) * 0.11, Math.sin(-ang) * 0.07 + Math.cos(-ang) * 0.11);
  g.filter = `blur(${(0.1 * v.S * K).toFixed(1)}px)`;
  silhouette(0.05); g.fillStyle = 'rgba(0,0,0,0.85)'; g.fill();
  g.restore();
  // tapering tusk along a cubic bezier
  const tusk = (s: number) => {
    const P = [[0.5, s * 0.13], [0.84, s * 0.34], [1.08, s * 0.58], [1.26, s * 0.42]];
    const L: [number, number][] = [], R: [number, number][] = [];
    const M = 28;
    for (let i = 0; i <= M; i++) {
      const t = i / M, u = 1 - t;
      const bx = u * u * u * P[0][0] + 3 * u * u * t * P[1][0] + 3 * u * t * t * P[2][0] + t * t * t * P[3][0];
      const by = u * u * u * P[0][1] + 3 * u * u * t * P[1][1] + 3 * u * t * t * P[2][1] + t * t * t * P[3][1];
      const dx = 3 * u * u * (P[1][0] - P[0][0]) + 6 * u * t * (P[2][0] - P[1][0]) + 3 * t * t * (P[3][0] - P[2][0]);
      const dy = 3 * u * u * (P[1][1] - P[0][1]) + 6 * u * t * (P[2][1] - P[1][1]) + 3 * t * t * (P[3][1] - P[2][1]);
      const l = Math.hypot(dx, dy) || 1;
      const w = 0.07 * (1 - t) + 0.008;
      L.push([bx - (dy / l) * w, by + (dx / l) * w]);
      R.push([bx + (dy / l) * w, by - (dx / l) * w]);
    }
    g.beginPath();
    L.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    for (let i = R.length - 1; i >= 0; i--) g.lineTo(R[i][0], R[i][1]);
    g.closePath();
  };
  for (const s of [-1, 1]) {
    g.save(); g.shadowColor = col; g.shadowBlur = 0.12 * v.S * K;
    tusk(s); g.fillStyle = '#3a1a0c'; g.fill();
    g.restore();
    const tg = g.createLinearGradient(0.5, 0, 1.2, s * 0.4);
    tg.addColorStop(0, '#8a7050'); tg.addColorStop(0.4, '#e6d2ae'); tg.addColorStop(1, '#fff6e2');
    tusk(s); g.fillStyle = tg; g.fill();
    tusk(s); g.strokeStyle = 'rgba(60,30,10,0.8)'; g.lineWidth = 0.008; g.stroke();
    // growth rings on the ivory
    for (let k = 1; k < 5; k++) {
      const t = k / 6, u = 1 - t;
      const bx = u * u * u * 0.5 + 3 * u * u * t * 0.84 + 3 * u * t * t * 1.08 + t * t * t * 1.26;
      const by = s * (u * u * u * 0.13 + 3 * u * u * t * 0.34 + 3 * u * t * t * 0.58 + t * t * t * 0.42);
      circle(g, bx, by, 0.006); g.fillStyle = 'rgba(90,60,30,0.5)'; g.fill();
    }
  }
  // trunk: thick, tapering, hanging forward between the tusks, tip curled to one side
  {
    const C = [[0.5, 0], [0.82, 0.02], [0.98, -0.06], [1.06, 0.06]];
    const M = 30;
    const Lp: [number, number][] = [], Rp: [number, number][] = [], mid: [number, number, number, number][] = [];
    for (let i = 0; i <= M; i++) {
      const t = i / M, u = 1 - t;
      const bx = u * u * u * C[0][0] + 3 * u * u * t * C[1][0] + 3 * u * t * t * C[2][0] + t * t * t * C[3][0];
      const by = u * u * u * C[0][1] + 3 * u * u * t * C[1][1] + 3 * u * t * t * C[2][1] + t * t * t * C[3][1];
      const dx = 3 * u * u * (C[1][0] - C[0][0]) + 6 * u * t * (C[2][0] - C[1][0]) + 3 * t * t * (C[3][0] - C[2][0]);
      const dy = 3 * u * u * (C[1][1] - C[0][1]) + 6 * u * t * (C[2][1] - C[1][1]) + 3 * t * t * (C[3][1] - C[2][1]);
      const l = Math.hypot(dx, dy) || 1;
      const w = 0.085 * (1 - t) + 0.03 * t;
      Lp.push([bx - (dy / l) * w, by + (dx / l) * w]);
      Rp.push([bx + (dy / l) * w, by - (dx / l) * w]);
      mid.push([bx, by, -dy / l * w, dx / l * w]);
    }
    const shape = () => {
      g.beginPath();
      Lp.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
      const [ex, ey] = [(Lp[M][0] + Rp[M][0]) / 2, (Lp[M][1] + Rp[M][1]) / 2];
      g.quadraticCurveTo(ex + 0.04, ey + 0.01, Rp[M][0], Rp[M][1]);
      for (let i = M; i >= 0; i--) g.lineTo(Rp[i][0], Rp[i][1]);
      g.closePath();
    };
    g.save(); g.shadowColor = col; g.shadowBlur = 0.12 * v.S * K;
    shape(); g.strokeStyle = col; g.lineWidth = 0.03; g.stroke();
    g.restore();
    const tg = g.createLinearGradient(0, -0.08, 0, 0.08);
    tg.addColorStop(0, '#4a1c0e'); tg.addColorStop(1, '#140604');
    shape(); g.fillStyle = tg; g.fill();
    for (let i = 3; i < M; i += 2) {
      const [bx, by, nx, ny] = mid[i];
      g.beginPath(); g.moveTo(bx + nx, by + ny); g.quadraticCurveTo(bx + 0.012, by, bx - nx, by - ny);
      g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 0.007; g.stroke();
    }
    shape(); g.strokeStyle = rgba(hot, 0.7); g.lineWidth = 0.008; g.stroke();
  }
  // glowing ember rim, drawn under the fur fringe
  g.save();
  g.shadowColor = col; g.shadowBlur = 0.2 * v.S * K;
  silhouette(0.01); g.strokeStyle = col; g.lineWidth = 0.05; g.stroke();
  g.restore();
  // body fill
  const bg = g.createRadialGradient(0.12, -0.1, 0.02, -0.05, 0, 0.75);
  bg.addColorStop(0, '#5a2412'); bg.addColorStop(0.45, '#2c130b'); bg.addColorStop(1, '#0d0504');
  silhouette(); g.fillStyle = bg; g.fill();
  // fur: locks falling from the spine to the flanks, swept back
  g.save(); silhouette(0.02); g.clip();
  for (let k = 0; k < 700; k++) {
    const px = -0.72 + rnd() * 1.0, py = (rnd() * 2 - 1) * 0.44;
    if (sdf(px, py) > 0) continue;
    const side = Math.sign(py) || 1;
    const a = Math.PI - side * (0.35 + Math.abs(py) * 1.6) + (rnd() - 0.5) * 0.3;
    const l = 0.05 + rnd() * 0.1;
    g.beginPath(); g.moveTo(px, py);
    g.quadraticCurveTo(px + Math.cos(a) * l * 0.5 - 0.015, py + Math.sin(a) * l * 0.5, px + Math.cos(a) * l, py + Math.sin(a) * l);
    const w = rnd();
    g.strokeStyle = w < 0.45 ? 'rgba(120,56,30,0.45)' : 'rgba(0,0,0,0.5)';
    g.lineWidth = 0.008 + rnd() * 0.01;
    g.stroke();
  }
  // domed head with shorter hair, shoulder hump highlight
  const hg = g.createRadialGradient(0.4, -0.07, 0.01, 0.42, 0, 0.3);
  hg.addColorStop(0, 'rgba(150,70,34,0.85)'); hg.addColorStop(0.55, 'rgba(60,24,12,0.6)'); hg.addColorStop(1, 'rgba(10,4,3,0)');
  g.fillStyle = hg; g.beginPath(); g.ellipse(0.42, 0, 0.3, 0.32, 0, 0, TAU); g.fill();

  const sg = g.createRadialGradient(0.05, -0.08, 0.01, 0.05, 0, 0.3);
  sg.addColorStop(0, 'rgba(110,48,24,0.55)'); sg.addColorStop(1, 'rgba(10,4,3,0)');
  g.fillStyle = sg; g.beginPath(); g.ellipse(0.05, 0, 0.32, 0.3, 0, 0, TAU); g.fill();
  // embers glowing through the hide
  g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 5; k++) {
    let cx = -0.5 + rnd() * 0.7, cy = (rnd() * 2 - 1) * 0.25;
    g.beginPath(); g.moveTo(cx, cy);
    for (let q = 0; q < 4; q++) { cx += -0.04 - rnd() * 0.04; cy += Math.sign(cy) * 0.03 + (rnd() - 0.5) * 0.05; g.lineTo(cx, cy); }
    g.strokeStyle = rgba(col, 0.25); g.lineWidth = 0.01; g.stroke();
  }
  g.restore();
  // shaggy fringe: locks hanging over the rim, warm-lit tips
  for (let i = 0; i < N; i++) {
    const [px, py] = outline[i], [nx, ny] = normal[i];
    if (px > 0.25 && Math.abs(py) < 0.22) continue; // keep the face clean
    for (let q = 0; q < 1; q++) {
      const l = 0.025 + rnd() * 0.05;
      const bx = px - nx * 0.04, by = py - ny * 0.04;
      const ex = px + nx * l - 0.03 - rnd() * 0.02, ey = py + ny * l;
      g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(px + nx * l * 0.4, py + ny * l * 0.4 + (rnd() - 0.5) * 0.02, ex, ey);
      g.strokeStyle = '#1a0805'; g.lineWidth = 0.02; g.stroke();
      g.strokeStyle = rgba(rnd() < 0.6 ? col : hot, 0.5); g.lineWidth = 0.007; g.stroke();
    }
  }
  // the ember rim again, thin and hot, over the fringe
  g.save();
  g.shadowColor = col; g.shadowBlur = 0.1 * v.S * K;
  silhouette(0.015); g.strokeStyle = rgba(col, 0.75); g.lineWidth = 0.022; g.stroke();
  g.restore();
  silhouette(0.015); g.strokeStyle = rgba(hot, 0.6); g.lineWidth = 0.007; g.stroke();
  // tail tuft
  g.beginPath(); g.moveTo(-0.7, 0); g.quadraticCurveTo(-0.82, 0.04, -0.88, -0.02);
  g.strokeStyle = col; g.lineWidth = 0.03; g.stroke();
  // eyes
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const s of [-1, 1]) glowDot(g, 0.42, s * 0.22, 0.07, '#FFB040', 1, 1);
  g.restore();
  for (const s of [-1, 1]) { circle(g, 0.42, s * 0.22, 0.014); g.fillStyle = '#fff6d8'; g.fill(); }
  // health arc, as on the existing boss
  setT(g, v, x, y, 0, K);
  const f = Math.max(0, Math.min(1, o.hp ?? 1));
  const R = 1.08;
  g.lineCap = 'round';
  g.lineWidth = 0.08; g.strokeStyle = 'rgba(20,4,10,0.85)';
  g.beginPath(); g.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + TAU); g.stroke();
  g.lineWidth = 0.05; g.strokeStyle = '#FF3D6A';
  g.beginPath(); g.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + TAU * f); g.stroke();
}
