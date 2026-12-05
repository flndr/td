// Board composition: top-down painted ground + pre-rendered 3D sprites sorted north to south + 2D effects.
import * as E from './engine.js';
import * as K from './kit.js';
import * as T from './terrain.js';
import * as TW from './towers.js';
import * as U from './units.js';
import * as PR from './props.js';
import { buildPath } from '../../../src/path.ts';
const { THREE } = K;

const PPT = 78, W = 780, H = 1092;
const css = (hex) => '#' + hex.toString(16).padStart(6, '0');
const SIN_E = () => Math.sin(E.CAM.elev * Math.PI / 180);
const COS_E = () => Math.cos(E.CAM.elev * Math.PI / 180);

function rng(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

export const TOWERS = [
  ['shooter', 2, 3, 2.3], ['shooter', 6, 7, 1.0], ['bombard', 4, 3, 3.3], ['bombard', 3, 9, 2.6],
  ['snare', 6, 3, 0.3], ['snare', 5, 10, 1.2], ['treasury', 9, 7, 0], ['marksman', 3, 6, -1.5],
  ['rally', 5, 6, 0.9], ['plague', 6, 9, 3.0], ['storm', 2, 10, 0],
];
export const STREAM = [[-0.3, 11.65], [1.2, 11.9], [2.8, 12.1], [4.5, 12.3], [5.8, 12.42], [6.8, 12.8], [7.4, 13.5], [7.75, 14.4]];

function wrap(model, yaw = 0) { const r = new THREE.Group(); r.add(model); model.rotation.y = yaw; return r; }
// a model placed so that its local board offsets land where they should (props built in board offsets)
function atBoard(obj, bx, by) { const [x, z] = E.boardToWorld(bx, by); obj.position.x = x; obj.position.z = z; return obj; }

export function towerSprite(role, aim, ppt = PPT, ss = 3) {
  const m = TW.BUILDERS[role](aim);
  return E.renderSprite(m.root, { x0: -0.78, z0: -1.4, w: 1.56, h: 1.92 }, ppt, { quality: 1, ss });
}

const unitCache = new Map();
function unitSprite(type, ang, phase) {
  const nf = 16;
  const fi = ((Math.round(ang / (Math.PI * 2) * nf) % nf) + nf) % nf;
  const ph = U.UNIT_TYPES[type].walk ? phase : 0;
  const key = type + fi + ':' + ph;
  if (!unitCache.has(key)) {
    const a = fi / nf * Math.PI * 2;
    const T = U.UNIT_TYPES[type];
    const m = wrap(T.build(ph), E.yawFor(Math.cos(a), Math.sin(a)));
    const w = T.win;
    unitCache.set(key, E.renderSprite(m, { x0: -w, z0: -1.45 * w, w: 2 * w, h: 2.1 * w }, PPT, { quality: 0, ss: 3, shadowSize: 512 }));
  }
  return unitCache.get(key);
}

// ---------- 2D effects ----------
function glowLine(ctx, pts, core, glow, w) {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighter';
  for (const [lw, a, c] of [[w * 5, 0.12, glow], [w * 2.5, 0.3, glow], [w, 0.95, core]]) {
    ctx.strokeStyle = c; ctx.globalAlpha = a; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]); ctx.stroke();
  }
  ctx.restore();
}
function bolt(a, b, r, jag = 7, n = 9) {
  const pts = [a];
  for (let i = 1; i < n; i++) { const t = i / n; pts.push([a[0] + (b[0] - a[0]) * t + (r() - 0.5) * jag * 2, a[1] + (b[1] - a[1]) * t + (r() - 0.5) * jag * 2]); }
  pts.push(b); return pts;
}
function radial(ctx, x, y, r, stops, op = 'source-over', sy = 1) {
  ctx.save(); ctx.globalCompositeOperation = op; ctx.translate(x, y); ctx.scale(1, sy);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  for (const [o, c] of stops) g.addColorStop(o, c);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
function blob(ctx, x, y, r, sy, color, r0, n = 14) {
  ctx.beginPath();
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; const k = r * (0.8 + r0() * 0.35); const px = x + Math.cos(a) * k, py = y + Math.sin(a) * k * sy; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
  ctx.fillStyle = color; ctx.fill();
}
function damage(ctx, x, y, text, color = '#fff', size = 15) {
  ctx.save(); ctx.font = `900 ${size}px "Arial Black", Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(20,16,12,0.9)'; ctx.lineJoin = 'round'; ctx.strokeText(text, x, y);
  ctx.fillStyle = color; ctx.fillText(text, x, y); ctx.restore();
}

export async function buildBoard(opts = {}) {
  const t0 = performance.now();
  const timing = {};
  const path = buildPath();
  const se = SIN_E(), ce = COS_E();
  const road = { xs: Array.from(path.px), ys: Array.from(path.py) };
  const stream = T.catmull(STREAM, 24);
  const aprons = TOWERS.map(([, c, r]) => ({ x: c + 0.5, y: r + 0.52, rx: 0.6, ry: 0.6 * se + 0.07 }));
  aprons.push({ x: 4.5, y: 13.6, rx: 1.95, ry: 0.6 });
  const earth = [{ x: 8.3, y: 0.7, r: 0.55, ry: 0.35 }, { x: 0.45, y: 9.6, r: 0.4 }, { x: 7.4, y: 6.6, r: 0.28 }, { x: 9.3, y: 12.2, r: 0.45 }, { x: 3.2, y: 4.3, r: 0.25 }, { x: 1.5, y: 13.2, r: 0.5, ry: 0.3 }];
  const rough = [{ x: 0.35, y: 2.2, rx: 0.75, ry: 2.8 }, { x: 0.6, y: 0.4, rx: 0.75, ry: 1.3 }, { x: 2.6, y: 0.5, rx: 0.6, ry: 1.0 }, { x: 3.9, y: 0.45, rx: 1.6, ry: 0.6 }];
  const ground = T.paint({ W, H, ppt: PPT, ox: 0, oy: 0, road, stream, aprons, earth, rough });
  timing.terrain = Math.round(performance.now() - t0);
  const ctx = ground.getContext('2d');
  const R = rng(4242);

  // ---------- sprites ----------
  const items = []; // {s, x, y, sort}
  const add = (s, bx, by, sort = by) => items.push({ s, x: bx * PPT, y: by * PPT, sort });
  let t1 = performance.now();
  for (const [role, c, r, aim] of TOWERS) add(towerSprite(role, aim), c + 0.5, r + 0.5);
  timing.towers = Math.round(performance.now() - t1); t1 = performance.now();

  // HQ gate, seen nearly straight on
  {
    const hm = PR.hq(); hm.scale.setScalar(0.85); const m = wrap(hm, E.yawFor(0, 1) + 0.22);
    add(E.renderSprite(m, { x0: -2.25, z0: -1.75, w: 4.5, h: 2.75 }, PPT, { quality: 1, ss: 2, shadowSize: 2048 }), 4.5, 13.5);
  }
  // bridge parapets, aligned with the road (board vertical)
  {
    const m = wrap(PR.bridge(0.78 / se, 0.84), E.yawFor(0, 1));
    add(E.renderSprite(m, { x0: -0.65, z0: -0.7, w: 1.3, h: 1.3 }, PPT, { quality: 1, ss: 3 }), 4.5, STREAM[3][1] - 0.02, STREAM[3][1] - 0.3);
  }
  // ridge and entrance cutting: rocks laid out in board offsets
  const ridgeSprite = (ptsBoard, seed, width, height, cx, cy, win) => {
    const local = ptsBoard.map(([x, y]) => [x - cx, y - cy]);
    const m = PR.ridgeField(local, (bx, by) => E.boardToWorld(bx, by), { width, height, seed });
    return E.renderSprite(m, win, PPT, { quality: 1, ss: 2, shadowSize: 2048 });
  };
  add(ridgeSprite([[0.2, -0.9], [0.45, 0.3], [0.62, 1.4], [0.4, 2.4], [0.25, 3.4], [0.3, 4.5]], 11, 0.45, 0.55, 0.45, 1.8, { x0: -1.2, z0: -3.6, w: 2.4, h: 6.9 }), 0.45, 1.8, 0.3);
  add(ridgeSprite([[2.55, -0.9], [2.5, 0.35], [2.85, 1.05], [3.6, 0.75], [4.6, 0.4], [5.5, -0.4]], 13, 0.45, 0.55, 3.6, 0.3, { x0: -2.0, z0: -1.8, w: 4.4, h: 3.2 }), 3.6, 0.3, 0.5);
  timing.props = Math.round(performance.now() - t1); t1 = performance.now();

  // trees in clumps
  const treeSpots = [
    [6.4, 0.6, 'd'], [7.1, 0.25, 'd'], [7.8, 0.75, 'c'], [9.3, 0.4, 'c'], [8.8, 1.2, 'd'], [9.55, 1.5, 'c'], 
    [9.5, 3.2, 'd'], [9.6, 4.3, 'c'], [9.2, 5.1, 'b'],
    [9.45, 9.4, 'd'], [9.5, 10.6, 'c'], [9.2, 12.6, 'd'], [9.6, 13.5, 'c'], [8.6, 13.4, 'b'], [8.6, 12.2, 'b'],
    [0.4, 10.2, 'd'], [0.35, 11.0, 'c'], [1.2, 10.4, 'b'], [0.5, 13.1, 'd'], [1.4, 13.7, 'c'], [0.3, 7.2, 'b'],
    [7.3, 6.5, 'b'], [3.4, 4.35, 'b'], [7.2, 3.5, 'd'], [3.0, 12.9, 'b'],
  ];
  const treeCache = {};
  treeSpots.forEach(([x, y, k], i) => {
    const v = i % 4, key = k + v;
    if (!treeCache[key]) {
      const m = k === 'd' ? PR.tree(17 + v * 7, 1.15 + v * 0.06) : k === 'c' ? PR.conifer(5 + v, 1.2 + v * 0.08) : PR.bush(3 + v, 1.4);
      const big = k !== 'b';
      treeCache[key] = E.renderSprite(m, big ? { x0: -0.65, z0: -1.35, w: 1.6, h: 2.1 } : { x0: -0.35, z0: -0.45, w: 0.85, h: 0.8 }, PPT, { quality: 1, ss: 2 });
    }
    add(treeCache[key], x, y);
  });
  timing.trees = Math.round(performance.now() - t1); t1 = performance.now();

  // ---------- the swarm ----------
  const pp = { x: 0, y: 0, hx: 0, hy: 0 };
  const tankD = 17.6;
  const units = [];
  let d = 0.2;
  const pick = () => { const v = R(); return v < 0.5 ? 'rifleman' : v < 0.62 ? 'scout' : v < 0.74 ? 'heavy' : v < 0.85 ? 'shield' : v < 0.93 ? 'bearer' : 'truck'; };
  while (units.length < 118 && d < path.len - 0.2) {
    if (Math.abs(d - tankD) < 1.0) { d += 0.2; continue; }
    const type = pick();
    if (type === 'truck') {
      path.at(d + 0.25, (R() - 0.5) * 0.12, pp);
      units.push({ type, x: pp.x, y: pp.y, hx: pp.hx, hy: pp.hy, ph: 0 });
      d += 0.75; continue;
    }
    const n = type === 'scout' ? 1 + Math.floor(R() * 2) : 2 + Math.floor(R() * 3);
    for (let i = 0; i < n; i++) {
      const off = (i % 3 - 1) * 0.17 + (R() - 0.5) * 0.08;
      path.at(d + (R() - 0.5) * 0.12, off, pp);
      units.push({ type: i === 0 && type === 'bearer' ? 'bearer' : type === 'bearer' ? 'rifleman' : type, x: pp.x, y: pp.y, hx: pp.hx, hy: pp.hy, ph: Math.floor(R() * 4) / 4 });
      if (i % 3 === 2) d += 0.2;
    }
    d += 0.22 + R() * 0.25 + (R() < 0.12 ? 0.5 : 0);
  }
  for (const u of units) add(unitSprite(u.type, Math.atan2(u.hy, u.hx), u.ph), u.x, u.y);
  timing.units = Math.round(performance.now() - t1); t1 = performance.now();
  path.at(tankD, 0, pp);
  const tank = { x: pp.x, y: pp.y };
  {
    const m = wrap(U.tank(-0.5), E.yawFor(pp.hx, pp.hy));
    add(E.renderSprite(m, { x0: -1.0, z0: -1.05, w: 2.0, h: 1.75 }, PPT, { quality: 1, ss: 3 }), pp.x, pp.y);
  }
  timing.tank = Math.round(performance.now() - t1);

  // ---------- ground decals (under sprites) ----------
  for (const [role, c, r] of TOWERS) T.ring(ctx, (c + 0.5) * PPT, (r + 0.52) * PPT, 0.53 * PPT, 0.53 * se * PPT, css(K.ROLE[role]), 0.5);
  // stream shadow under the bridge deck
  ctx.save(); ctx.fillStyle = 'rgba(10,20,25,0.35)'; ctx.fillRect(4.95 * PPT, (STREAM[3][1] - 0.36) * PPT, 0.16 * PPT, 0.72 * PPT); ctx.restore();
  // scorch where the howitzer shell landed earlier
  const fr = rng(77);
  radial(ctx, 2.55 * PPT, 8.55 * PPT, 0.5 * PPT, [[0, 'rgba(25,20,15,0.75)'], [0.6, 'rgba(35,28,20,0.35)'], [1, 'rgba(0,0,0,0)']], 'source-over', 0.8);
  // poison pool on the road by the Toxin Sprayer
  ctx.save(); ctx.globalAlpha = 0.85;
  blob(ctx, 6.3 * PPT, 8.52 * PPT, 0.42 * PPT, 0.62, 'rgba(96,170,30,0.55)', fr, 18);
  blob(ctx, 6.3 * PPT, 8.52 * PPT, 0.3 * PPT, 0.6, 'rgba(150,230,60,0.45)', fr, 14);
  for (let i = 0; i < 12; i++) { ctx.fillStyle = 'rgba(210,255,140,0.7)'; ctx.beginPath(); ctx.arc((6.3 + (fr() - 0.5) * 0.6) * PPT, (8.52 + (fr() - 0.5) * 0.4) * PPT, 1 + fr() * 2.2, 0, 7); ctx.fill(); }
  ctx.restore();
  // frost on the road in front of both Cryo Sprayers
  const frost = (x, y, rx) => {
    ctx.save();
    radial(ctx, x * PPT, y * PPT, rx * PPT, [[0, 'rgba(235,248,255,0.75)'], [0.55, 'rgba(200,235,255,0.5)'], [1, 'rgba(180,225,255,0)']], 'source-over', 0.7);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1;
    for (let i = 0; i < 26; i++) { const a = fr() * 6.28, rr = fr() * rx * 0.8 * PPT, px = x * PPT + Math.cos(a) * rr, py = y * PPT + Math.sin(a) * rr * 0.7, l = 2 + fr() * 4; ctx.beginPath(); ctx.moveTo(px - l, py); ctx.lineTo(px + l, py); ctx.moveTo(px, py - l * 0.7); ctx.lineTo(px, py + l * 0.7); ctx.stroke(); }
    ctx.restore();
  };
  frost(6.5, 2.5, 0.75); frost(5.6, 11.5, 0.7);

  // ---------- shadows: all into one layer, overlapping shadows do not double ----------
  const sl = document.createElement('canvas'); sl.width = W; sl.height = H;
  const sx = sl.getContext('2d');
  sx.fillStyle = '#000'; sx.fillRect(0, 0, W, H);
  sx.globalCompositeOperation = 'lighten';
  const white = (s) => { if (!s._w) { const c = document.createElement('canvas'); c.width = s.W; c.height = s.H; const x = c.getContext('2d'); x.drawImage(s.shadow, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, s.W, s.H); s._w = c; } return s._w; };
  for (const it of items) sx.drawImage(white(it.s), Math.round(it.x + it.s.x0 * it.s.ppt), Math.round(it.y + it.s.z0 * it.s.ppt));
  const sd = sx.getImageData(0, 0, W, H);
  for (let i = 0; i < sd.data.length; i += 4) { const a = sd.data[i]; sd.data[i] = 18; sd.data[i + 1] = 24; sd.data[i + 2] = 34; sd.data[i + 3] = a * 0.82; }
  sx.globalCompositeOperation = 'source-over'; sx.putImageData(sd, 0, 0);
  ctx.drawImage(sl, 0, 0);

  // ---------- sprites, north to south ----------
  items.sort((a, b) => a.sort - b.sort);
  for (const it of items) ctx.drawImage(it.s.color, Math.round(it.x + it.s.x0 * it.s.ppt), Math.round(it.y + it.s.z0 * it.s.ppt));

  // ---------- effects ----------
  const P = (x, y, h = 0) => [x * PPT, (y - h * ce) * PPT];
  // MG nest (2,3) firing north at the column on row 2
  {
    const m = P(2.5 + Math.cos(2.3 + Math.PI / 2) * 0.0, 3.5, 0.38);
    const mz = [m[0] + 0.0 * PPT, m[1] - 0.32 * PPT];
    glowLine(ctx, [mz, P(2.9, 2.55, 0.15)], '#fff6c8', '#ffb43a', 1.6);
    glowLine(ctx, [[mz[0] + 3, mz[1] - 10], P(3.2, 2.5, 0.15)], '#fff6c8', '#ffb43a', 1.3);
    radial(ctx, mz[0], mz[1], 9, [[0, 'rgba(255,250,210,1)'], [0.4, 'rgba(255,190,70,0.8)'], [1, 'rgba(255,120,0,0)']], 'lighter');
  }
  // MG nest (6,7) firing south at row 8
  {
    const mz = P(6.72, 7.72, 0.38);
    glowLine(ctx, [mz, P(6.95, 8.45, 0.15)], '#fff6c8', '#ffb43a', 1.6);
    glowLine(ctx, [[mz[0] - 2, mz[1] + 4], P(7.3, 8.6, 0.15)], '#fff6c8', '#ffb43a', 1.2);
    radial(ctx, mz[0], mz[1], 9, [[0, 'rgba(255,250,210,1)'], [0.4, 'rgba(255,190,70,0.8)'], [1, 'rgba(255,120,0,0)']], 'lighter');
  }
  // Howitzer (4,3) shell in flight with its shadow on the ground
  {
    const gx = 4.05, gy = 4.55, h = 0.95;
    radial(ctx, gx * PPT, gy * PPT, 6, [[0, 'rgba(10,14,20,0.55)'], [1, 'rgba(10,14,20,0)']], 'source-over', 0.6);
    const [x, y] = P(gx, gy, h);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(x + 22, y - 18, x, y); g.addColorStop(0, 'rgba(255,200,120,0)'); g.addColorStop(1, 'rgba(255,220,160,0.6)');
    ctx.strokeStyle = g; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x + 22, y - 18); ctx.lineTo(x, y); ctx.stroke(); ctx.restore();
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.7); ctx.fillStyle = '#2a2c2e'; ctx.beginPath(); ctx.ellipse(0, 0, 5.5, 2.6, 0, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.ellipse(-1, -1, 3, 0.8, 0, 0, 7); ctx.fill(); ctx.restore();
    // muzzle smoke at the howitzer
    const [mx, my] = P(4.5 + 0.35, 3.5 + 0.3, 0.3);
    for (let i = 0; i < 5; i++) radial(ctx, mx + (fr() - 0.5) * 12, my - i * 3, 7 + fr() * 6, [[0, 'rgba(210,210,200,0.35)'], [1, 'rgba(210,210,200,0)']]);
  }
  // explosion on row 8 from the Howitzer (3,9)
  {
    const [x, y] = P(2.55, 8.5, 0.15);
    for (let i = 0; i < 9; i++) radial(ctx, x + (fr() - 0.5) * 34, y - 10 - fr() * 22, 10 + fr() * 12, [[0, 'rgba(70,64,58,0.55)'], [1, 'rgba(70,64,58,0)']]);
    radial(ctx, x, y, 34, [[0, 'rgba(255,250,220,1)'], [0.25, 'rgba(255,200,90,0.95)'], [0.55, 'rgba(240,110,30,0.75)'], [1, 'rgba(200,60,10,0)']], 'source-over', 0.85);
    for (let i = 0; i < 6; i++) radial(ctx, x + (fr() - 0.5) * 30, y + (fr() - 0.5) * 18, 8 + fr() * 8, [[0, 'rgba(255,230,150,0.9)'], [1, 'rgba(255,120,20,0)']], 'lighter');
    radial(ctx, x, y, 60, [[0, 'rgba(255,170,80,0.35)'], [1, 'rgba(255,120,40,0)']], 'lighter', 0.8);
    ctx.fillStyle = '#2b2520';
    for (let i = 0; i < 14; i++) { const a = fr() * 6.28, r = 20 + fr() * 22; ctx.fillRect(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7 - 8, 2.5, 2.5); }
    damage(ctx, x + 18, y - 40, '120', '#ffd35a', 18);
  }
  // Arc Projector (2,10): electrodes to a chain of three units on row 8
  {
    const ar = rng(5);
    const tips = [P(2.5 - 0.19, 10.5 + 0.08, 0.86), P(2.5 + 0.19, 10.5 - 0.15, 0.86)];
    glowLine(ctx, bolt(tips[0], tips[1], ar, 4, 6), '#f4ecff', '#b38cff', 1.4);
    let a = [(tips[0][0] + tips[1][0]) / 2, tips[0][1] - 4];
    for (const [ux, uy] of [[2.1, 8.62], [2.95, 8.4], [3.75, 8.65]]) {
      const b = P(ux, uy, 0.18);
      glowLine(ctx, bolt(a, b, ar, 7, 8), '#f8f2ff', '#a874ff', 1.6);
      radial(ctx, b[0], b[1], 14, [[0, 'rgba(230,210,255,0.8)'], [1, 'rgba(160,110,255,0)']], 'lighter');
      a = b;
    }
    damage(ctx, P(3.8, 8.4)[0] + 14, P(3.8, 8.4, 0.6)[1], '45', '#e2d0ff', 14);
  }
  // Sniper (3,6): a long streak to a heavy trooper on the left road
  {
    const a = P(3.5 + 0.2, 6.5 + 0.05, 0.42), b = P(1.55, 6.95, 0.2);
    glowLine(ctx, [a, b], '#e8fff7', '#3dffc8', 1.1);
    radial(ctx, b[0], b[1], 10, [[0, 'rgba(220,255,240,0.9)'], [1, 'rgba(60,255,200,0)']], 'lighter');
    damage(ctx, b[0] - 4, b[1] - 18, '260', '#9dffe0', 15);
  }
  // Cryo mist over the frost
  for (const [x, y] of [[6.5, 2.5], [5.6, 11.5]]) for (let i = 0; i < 6; i++) radial(ctx, (x + (fr() - 0.5) * 0.9) * PPT, (y + (fr() - 0.5) * 0.4) * PPT - 6, 16 + fr() * 10, [[0, 'rgba(225,245,255,0.35)'], [1, 'rgba(225,245,255,0)']]);
  // spray from the cryo nozzle ring toward the road
  {
    const [x, y] = P(6.5, 3.5, 0.6);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 18; i++) { const t = fr(); const tx = x + (fr() - 0.5) * 30, ty = y - 20 - t * 26; ctx.fillStyle = `rgba(200,240,255,${0.25 + fr() * 0.3})`; ctx.beginPath(); ctx.arc(tx, ty, 1 + fr() * 2.5, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  // Toxin haze
  for (let i = 0; i < 6; i++) radial(ctx, (6.3 + (fr() - 0.5) * 0.7) * PPT, 8.5 * PPT - 6 - fr() * 10, 14 + fr() * 8, [[0, 'rgba(170,240,80,0.28)'], [1, 'rgba(170,240,80,0)']]);
  // Radar pulse
  {
    const [x, y] = P(5.5, 6.5);
    ctx.save(); ctx.strokeStyle = 'rgba(232,240,255,0.5)'; ctx.lineWidth = 1.5;
    for (const r of [0.85, 1.25]) { ctx.globalAlpha = r < 1 ? 0.55 : 0.3; ctx.beginPath(); ctx.ellipse(x, y, r * PPT, r * se * PPT, 0, 0, 7); ctx.stroke(); }
    ctx.restore();
  }
  // Bank income
  damage(ctx, 9.5 * PPT - 6, 6.0 * PPT, '+25', '#ffd23f', 15);
  damage(ctx, 2.95 * PPT, 2.0 * PPT, '18', '#ffffff', 13);
  damage(ctx, 7.2 * PPT, 8.05 * PPT, '18', '#ffffff', 13);
  // tank health bar
  {
    const x = tank.x * PPT, y = tank.y * PPT - 0.95 * PPT;
    ctx.save();
    ctx.fillStyle = 'rgba(15,15,15,0.8)'; ctx.fillRect(x - 40, y - 4, 80, 8);
    ctx.fillStyle = '#d8312a'; ctx.fillRect(x - 39, y - 3, 78 * 0.68, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x - 39, y - 3, 78 * 0.68, 2);
    ctx.font = '900 10px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.strokeText('TANK', x, y - 10); ctx.fillStyle = '#fff'; ctx.fillText('TANK', x, y - 10);
    ctx.restore();
  }
  timing.total = Math.round(performance.now() - t0);
  timing.unitSprites = unitCache.size;
  return { canvas: ground, timing };
}
