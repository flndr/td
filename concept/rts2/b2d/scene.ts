// Modern Age board, open country: terrain + towers + swarm, hand-painted through the turned projection.
import { buildPath } from '../../../src/path';
import { R, at, beginShadows, endShadows, rng } from './engine';
import { paintTerrain, catmull, makeNoise, type TerrainSpec } from './terrain';
import { drawTower, roleRing, ROLE_COLOR, ROLES, type Role } from './towers';
import { boulder, tree, pine, bush } from './nature';
import { TAU, M, box, rgba, getFrame, setFrame, CAM, face, tube, sphere, P, glow, depthL, cyl, contact, yawScreen } from './engine';
import { unit, tank, healthBar, type UnitKind } from './units';
import { scorch, frostPatch, frostShards, poisonPool, poisonHaze, tracer, shell, explosion, arc, damage, sniperTrail, SP } from './fx';

export const STREAM: [number, number][] = [[5.0, -0.3], [4.5, 0.45], [3.5, 0.9], [2.4, 1.1], [1.5, 1.4], [0.75, 1.95], [0.4, 2.7], [-0.3, 3.4]];

export function ridgeMask(x: number, y: number) {
  // top-right L-shaped ridge, and the rocky cutting at the top-left where the lane enters
  const top = x > 5.8 ? Math.max(0, Math.min(1, (0.95 - y) / 0.45)) * Math.min(1, (x - 5.8) / 0.6) : 0;
  const right = y < 6.4 ? Math.max(0, Math.min(1, (x - 9.15) / 0.45)) * Math.min(1, (6.4 - y) / 0.8) : 0;
  const cutL = Math.max(0, Math.min(1, (0.95 - x) / 0.35)) * Math.max(0, Math.min(1, (0.8 - y) / 0.35));
  const cutR = x > 2.05 && x < 3.4 ? Math.max(0, Math.min(1, (x - 2.05) / 0.3)) * Math.min(1, (3.4 - x) / 0.5) * Math.max(0, Math.min(1, (0.65 - y) / 0.35)) : 0;
  return Math.max(top, right, cutL, cutR);
}

export function boardSpec(): TerrainSpec {
  const path = buildPath();
  const road: [number, number][] = [];
  for (let i = 0; i < path.n; i++) road.push([path.px[i], path.py[i]]);
  const tiles: [number, number][] = [[2, 3], [6, 7], [4, 3], [3, 9], [6, 3], [5, 10], [9, 7], [3, 6], [5, 6], [6, 9], [2, 10]];
  return {
    seed: 4242,
    road, roadHalf: 0.36,
    stream: catmull(STREAM, 0.03),
    aprons: tiles.map(([c, r]) => ({ x: c + 0.5, y: r + 0.52, r: 0.46 })),
    earth: [{ x: 3.3, y: 4.3, r: 0.32, k: 2.2 }, { x: 0.45, y: 10.4, r: 0.4, k: 0.8 }, { x: 7.2, y: 12.7, r: 0.35, k: 2 }, { x: 7.4, y: 6.6, r: 0.22, k: 1.8 }],
    ridge: ridgeMask,
    shade: [{ x: 9.5, y: 10.5, r: 1.2 }, { x: 1.2, y: 12.6, r: 1.3 }, { x: 8.3, y: 13.1, r: 1.1 }],
    hqPad: [2.6, 12.2, 6.4, 14.2],
  };
}

export interface Obj { x: number; y: number; draw: () => void; layer?: number }

function roadDist(spec: TerrainSpec) {
  const pts = spec.road!;
  return (x: number, y: number) => { let b = 1e9; for (let i = 0; i < pts.length; i += 3) b = Math.min(b, Math.hypot(pts[i][0] - x, pts[i][1] - y)); return b; };
}

export function scenery(spec: TerrainSpec): Obj[] {
  const objs: Obj[] = [];
  const r = rng(99);
  const rd = roadDist(spec);
  const str = spec.stream!;
  const sd = (x: number, y: number) => { let b = 1e9; for (const p of str) b = Math.min(b, Math.hypot(p[0] - x, p[1] - y)); return b; };
  // boulders along the ridge and the cutting
  let tries = 0;
  let cx0 = 0, cy0 = 0, left = 0;
  while (tries++ < 6000) {
    // boulders come in clusters: pick a cluster centre, then scatter round it
    if (left <= 0) { cx0 = r() * 10.4 - 0.2; cy0 = r() * 7 - 0.3; left = ridgeMask(cx0, cy0) > 0.5 ? 4 + Math.floor(r() * 5) : 0; continue; }
    left--;
    const x = cx0 + (r() - 0.5) * 0.7, y = cy0 + (r() - 0.5) * 0.6;
    const m = ridgeMask(x, y);
    if (m < 0.3) continue;
    if (rd(x, y) < 0.62 || sd(x, y) < 0.4) continue;
    const big = r() < 0.4;
    const size = (big ? 0.2 + r() * 0.16 : 0.07 + r() * 0.09) * (0.7 + m * 0.45);
    const tone = ['#7d776b', '#867f70', '#736e66', '#8a8476'][Math.floor(r() * 4)];
    const seed = Math.floor(r() * 1e6);
    if (objs.some((o) => Math.hypot(o.x - x, o.y - y) < size * 1.15)) continue;
    objs.push({ x, y, draw: () => { at(x, y); boulder(seed, size, tone, 0.5 + (seed % 7) * 0.05); } });
    if (objs.length > 120) break;
  }
  // a few loose stones by the stream
  for (let i = 0; i < 14; i++) {
    const p = str[2 + Math.floor(r() * (str.length - 4))]; const a = r() * TAU, d = 0.24 + r() * 0.12;
    const x = p[0] + Math.cos(a) * d, y = p[1] + Math.sin(a) * d; if (rd(x, y) < 0.6 || x < 0 || y < 0) continue;
    const seed = Math.floor(r() * 1e6), size = 0.04 + r() * 0.06;
    objs.push({ x, y, draw: () => { at(x, y); boulder(seed, size, '#9a958a'); } });
  }
  // tree clumps
  const clumps: [number, number, number, number][] = [[9.5, 10.4, 0.55, 6], [8.1, 13.2, 0.9, 8], [1.1, 12.5, 1.0, 9], [0.45, 6.6, 0.4, 3], [3.0, 0.2, 0.4, 2], [9.6, 1.6, 0.3, 2]];
  for (const [cx, cy, rad, n] of clumps) {
    for (let k = 0; k < n; k++) {
      const a = r() * TAU, d = Math.sqrt(r()) * rad;
      const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
      if (rd(x, y) < 0.65 || x < -0.1 || x > 10.1) continue;
      const seed = Math.floor(r() * 1e6), sc = 0.8 + r() * 0.45;
      const kind = r();
      objs.push({ x, y, draw: () => { at(x, y); if (kind < 0.3) pine(seed, sc); else tree(seed, sc); } });
    }
  }
  for (let i = 0; i < 16; i++) {
    const x = r() * 10, y = 0.5 + r() * 13;
    if (rd(x, y) < 0.7 || sd(x, y) < 0.4 || ridgeMask(x, y) > 0.2) continue;
    if (TOWER_TILES.some(([c, rr]) => Math.abs(c + 0.5 - x) < 0.8 && Math.abs(rr + 0.5 - y) < 0.8)) continue;
    const seed = Math.floor(r() * 1e6);
    objs.push({ x, y, draw: () => { at(x, y); bush(seed, 0.9); } });
  }
  return objs;
}
export const TOWER_TILES: [number, number][] = [[2, 3], [6, 7], [4, 3], [3, 9], [6, 3], [5, 10], [9, 7], [3, 6], [5, 6], [6, 9], [2, 10]];

export function drawObjects(objs: Obj[], W: number, H: number) {
  objs.sort((a, b) => (a.layer ?? 0) - (b.layer ?? 0) || a.y - b.y);
  const sc = beginShadows(W, H); for (const o of objs) o.draw(); endShadows(sc, 2.2, 0.45);
  for (const o of objs) o.draw();
}

interface Foe { kind: UnitKind; x: number; y: number; yaw: number; ph: number; d: number }
export function makeSwarm(path: ReturnType<typeof buildPath>, bossD: number): Foe[] {
  const r = rng(2024); const pp = { x: 0, y: 0, hx: 1, hy: 0 };
  const foes: Foe[] = [];
  const bag: UnitKind[] = [];
  const add = (k: UnitKind, n: number) => { for (let i = 0; i < n; i++) bag.push(k); };
  add('rifleman', 58); add('scout', 12); add('heavy', 12); add('shield', 12); add('truck', 7); add('medic', 8); add('bearer', 6);
  for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
  let d = 0.3;
  for (const k of bag) {
    // groups with small gaps; leave room round the tank
    d += k === 'truck' ? 0.5 : 0.17 + r() * 0.22;
    if (r() < 0.06) d += 0.6;
    if (Math.abs(d - bossD) < 0.95) d = bossD + 0.95;
    if (d > path.len - 1.9) break;
    const off = k === 'truck' ? (r() - 0.5) * 0.2 : (r() - 0.5) * 0.5;
    path.at(d, off, pp);
    foes.push({ kind: k, x: pp.x, y: pp.y, yaw: yawScreen(pp.hx, pp.hy), ph: r(), d });
  }
  return foes;
}
export const UK = 1.38; // unit scale on the board

export function paintBoard(cv: HTMLCanvasElement) {
  const W = 780, H = 1092; cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  R.g = g; R.S = 78; R.OX = 0; R.OY = 0;
  const spec = boardSpec();
  paintTerrain(g, spec, { x0: 0, y0: 0, S: 78, w: W, h: H });
  roadMarkings(g);
  const path = buildPath();
  const nearD = (x: number, y: number) => { let b = 1e9, bi = 0; for (let i = 0; i < path.n; i++) { const dd = Math.hypot(path.px[i] - x, path.py[i] - y); if (dd < b) { b = dd; bi = i; } } return bi * 0.05; };
  const pp = { x: 0, y: 0, hx: 1, hy: 0 };
  const bossD = nearD(4.7, 5.5);
  const foes = makeSwarm(path, bossD);
  // ground decals
  scorch(6.1, 5.5, 0.35); scorch(2.6, 2.6, 0.18);
  frostPatch(6.55, 2.5, 0.42);
  poisonPool(7.45, 8.5, 0.3);
  const objs = scenery(spec);
  objs.push({ x: 1.5, y: 1.4, draw: () => { at(1.5, 1.4); bridge(); } });
  objs.push({ x: 4.5, y: 13.1, draw: () => { at(4.5, 13.1); hq(); } });
  const aimAt = (c: number, r: number, tx: number, ty: number) => Math.atan2(ty - (r + 0.55), tx - (c + 0.5));
  const aimS = (c: number, r: number, tx: number, ty: number) => yawScreen(tx - (c + 0.5), ty - (r + 0.55));
  const AIM: Record<string, [number, number]> = { '2,3': [2.8, 2.5], '6,7': [6.2, 8.5], '4,3': [6.1, 5.5], '3,9': [6.0, 11.5], '6,3': [6.55, 2.5], '6,9': [7.45, 8.5], '2,10': [2.2, 8.5], '3,6': [2.0, 5.5], '5,10': [5.5, 11.6] };
  for (const t of PLACED) {
    const x = t.c + 0.5, y = t.r + 0.55;
    roleRing(x, y, ROLE_COLOR[t.role]);
    const tg = AIM[t.c + ',' + t.r];
    const aim = tg ? aimS(t.c, t.r, tg[0], tg[1]) : t.aim;
    objs.push({ x, y, draw: () => { at(x, y, 0, TK); drawTower(t.role, aim, t.fire, 0); } });
  }
  for (const f of foes) objs.push({ x: f.x, y: f.y, draw: () => { at(f.x, f.y, f.yaw, f.kind === 'truck' ? UK * 0.9 : UK); unit(f.kind, f.ph); } });
  path.at(bossD, 0, pp);
  const boss = { x: pp.x, y: pp.y, yaw: yawScreen(pp.hx, pp.hy) };
  objs.push({ x: boss.x, y: boss.y, draw: () => { at(boss.x, boss.y, boss.yaw, 0.95); tank(yawScreen(3.5 - boss.x, 6.55 - boss.y), 0.3, false); } });
  drawObjects(objs, W, H);
  // air effects
  frostShards(6.55, 2.5, 0.38);
  poisonHaze(7.45, 8.5, 0.25);
  tracer([2.5 + Math.cos(aimAt(2, 3, 2.8, 2.5)) * 0.5, 3.55 + Math.sin(aimAt(2, 3, 2.8, 2.5)) * 0.5, 0.36], [2.8, 2.5, 0.15], 3, 1);
  tracer([6.5 + Math.cos(aimAt(6, 7, 6.2, 8.5)) * 0.5, 7.55 + Math.sin(aimAt(6, 7, 6.2, 8.5)) * 0.5, 0.36], [6.2, 8.5, 0.15], 3, 2);
  shell([3.5, 9.55], [6.0, 11.5], 0.45, 1.5);
  explosion(6.1, 5.5, 0.42);
  arc([[2.42, 10.48, 0.62], [2.2, 8.5, 0.18], [1.65, 8.05, 0.18], [1.5, 7.3, 0.18]], 3);
  sniperTrail([3.0, 6.3, 0.5], [2.0, 5.5, 0.2]);
  damage(6.1, 5.25, 0.9, '120', '#ffe9a0', 0.26);
  damage(2.0, 5.25, 0.6, '340', '#9effe0', 0.24);
  damage(2.9, 2.3, 0.6, '18', '#ffffff', 0.2);
  damage(6.3, 8.3, 0.6, '18', '#ffffff', 0.2);
  damage(1.7, 7.9, 0.7, '45', '#e0ccff', 0.22);
  damage(9.5, 6.95, 1.6, '+34', '#ffd23f', 0.26);
  // boss health bar
  const [bx, by] = SP(boss.x, boss.y, 0.95);
  healthBar(bx, by - 26, 92, 0.68, 'TANK');
}

function hq() {
  // The headquarters: a gate compound across the lane, turned part-way towards the camera.
  const f = getFrame(); at(f.x, f.y, CAM.az * 0.6, 1);
  const conc = M('#c2bdae', { tex: 0.32 }), concD = M('#958f82', { tex: 0.32 });
  const steel = M('#5a6270', { spec: 0.4, tex: 0.12 });
  const trim = M('#1d86a6', { spec: 0.35, tex: 0.15 });
  const glass = M('#2c4250', { spec: 0.9, pw: 40, tex: 0.05 });
  const H = 0.82;
  const list: [number[], () => void][] = [];
  for (const s of [-1, 1]) list.push([[s * 1.9, -0.1, 0.1], () => {
    const xa = s > 0 ? 1.15 : -2.75;
    box(xa, -0.1, 0, 1.6, 0.2, 0.3, conc, { bevel: 0.6 });
    box(xa, -0.11, 0.3, 1.6, 0.22, 0.035, concD, { bevel: 0.5 });
    for (let k = 0; k < 5; k++) box(xa + 0.08 + k * 0.36, -0.12, 0, 0.07, 0.24, 0.34, concD, { bevel: 0.4 });
    box(xa, 0.101, 0.13, 1.6, 0.001, 0.04, trim, { bevel: 0, noTop: true });
  }]);
  for (const s of [-1, 1]) list.push([[s * 0.85, 0, 0.4], () => {
    const x0 = s > 0 ? 0.42 : -1.24, w = 0.82;
    contact(x0 + w / 2, 0, 0, 0.6, 0.55, 0.4);
    box(x0, -0.4, 0, w, 0.8, H, conc, { bevel: 0.7, ao: 0.3 });
    box(x0 - 0.012, -0.412, 0.1, w + 0.024, 0.824, 0.05, concD, { bevel: 0.4, noTop: true });
    box(x0 - 0.012, -0.412, H - 0.2, w + 0.024, 0.824, 0.07, trim, { bevel: 0.6, noTop: true });
    for (let k = 0; k < 3; k++) {
      const xx = x0 + 0.1 + k * 0.24;
      face([[xx, 0.401, 0.3], [xx + 0.15, 0.401, 0.3], [xx + 0.15, 0.401, 0.5], [xx, 0.401, 0.5]], glass, { tex: 0 });
      face([[x0 - 0.001, -0.3 + k * 0.24, 0.3], [x0 - 0.001, -0.15 + k * 0.24, 0.3], [x0 - 0.001, -0.15 + k * 0.24, 0.5], [x0 - 0.001, -0.3 + k * 0.24, 0.5]], glass, { tex: 0 });
    }
    box(x0 - 0.02, -0.42, H, w + 0.04, 0.84, 0.05, concD, { bevel: 0.6 });
    box(x0 + 0.1, -0.3, H + 0.05, 0.28, 0.24, 0.12, steel, { bevel: 0.6 });
    cyl(x0 + 0.6, -0.2, H + 0.05, 0.07, 0.06, steel);
    if (s < 0) { tube([x0 + 0.62, 0.2, H + 0.05], [x0 + 0.62, 0.2, H + 0.75], 0.014, steel); for (const z of [H + 0.42, H + 0.56, H + 0.68]) tube([x0 + 0.52, 0.2, z], [x0 + 0.72, 0.2, z], 0.007, steel); if (R.pass === 'draw') { const [lx, ly] = P(x0 + 0.62, 0.2, H + 0.77); glow(lx, ly, R.S * 0.08, '#ff5a40', 0.9); } }
    else sphere([x0 + 0.5, 0.12, H + 0.05], 0.2, M('#eceae4', { spec: 0.4, tex: 0.1 }), { dome: true });
  }]);
  list.push([[0, 0.05, 0.75], () => {
    box(-0.43, -0.24, H - 0.22, 0.86, 0.48, 0.2, conc, { bevel: 0.7 });
    box(-0.44, -0.25, H - 0.2, 0.88, 0.5, 0.07, trim, { bevel: 0.4, noTop: true });
    box(-0.45, -0.26, H - 0.02, 0.9, 0.52, 0.04, concD, { bevel: 0.6 });
    if (R.pass === 'draw') for (const x of [-0.28, 0, 0.28]) { const [lx, ly] = P(x, 0.24, H - 0.22); glow(lx, ly + 2, R.S * 0.13, '#fff2c8', 0.65); }
  }]);
  list.push([[0, 0.5, 0.1], () => {
    face([[-0.42, 0.4, 0], [-0.2, 0.66, 0], [-0.2, 0.66, 0.4], [-0.42, 0.4, 0.4]], steel, { ao: 0.2 });
    face([[0.42, 0.4, 0], [0.2, 0.66, 0], [0.2, 0.66, 0.4], [0.42, 0.4, 0.4]], steel, { ao: 0.2 });
  }]);
  list.sort((a, b) => depthL(a[0][0], a[0][1], a[0][2]) - depthL(b[0][0], b[0][1], b[0][2]));
  for (const [, fn] of list) fn();
  setFrame(f);
}

function roadMarkings(g: CanvasRenderingContext2D) {
  const path = buildPath(); const pp = { x: 0, y: 0, hx: 0, hy: 0 };
  const n1 = makeNoise(5);
  const mark = (off: number, dash: number, gap: number, w: number, col: string, a0: number) => {
    for (let d = 0.4; d < path.len - 0.2; d += 0.04) {
      if (dash > 0 && (d % (dash + gap)) > dash) continue;
      path.at(d, off, pp);
      const wear = n1(pp.x * 3, pp.y * 3);
      const a = a0 * Math.max(0, Math.min(1, (wear - 0.25) * 1.6));
      if (a <= 0.02) continue;
      const nx = -pp.hy, ny = pp.hx; void nx; void ny;
      g.fillStyle = rgba(col, a);
      g.beginPath(); g.arc(pp.x * 78, pp.y * 78, w * 78 / 2, 0, TAU); g.fill();
    }
  };
  mark(0, 0.22, 0.26, 0.03, '#e0d8b8', 0.42);
  mark(0.3, 0, 0, 0.025, '#e8e6dc', 0.4);
  mark(-0.3, 0, 0, 0.025, '#e8e6dc', 0.4);
}

function bridge() {
  // short concrete bridge: deck edge beams and low parapets on both sides of the road
  // counter-rotated so the parapets run along the top-down road (a ground-aligned object)
  const c = M('#b4afa2', { tex: 0.35 });
  const f = getFrame(); at(f.x, f.y, CAM.az);
  const L = 0.5 / CAM.sE;
  for (const s of [-1, 1]) {
    box(s * 0.42 - 0.04, -L, -0.06, 0.08, 2 * L, 0.1, c, { bevel: 0.6 });
    for (const yy of [-L, L - 0.08]) box(s * 0.42 - 0.05, yy, -0.06, 0.1, 0.08, 0.14, c, { bevel: 0.6 });
  }
  setFrame(f);
}

export const TK = 1.18; // tower scale on the board
export interface Placed { role: Role; c: number; r: number; aim: number; fire: boolean }
export const PLACED: Placed[] = [
  { role: 'shooter', c: 2, r: 3, aim: -2.2, fire: true },
  { role: 'shooter', c: 6, r: 7, aim: 1.6, fire: true },
  { role: 'bombard', c: 4, r: 3, aim: 0.3, fire: false },
  { role: 'bombard', c: 3, r: 9, aim: -0.4, fire: true },
  { role: 'snare', c: 6, r: 3, aim: 0.4, fire: true },
  { role: 'snare', c: 5, r: 10, aim: 0, fire: false },
  { role: 'treasury', c: 9, r: 7, aim: 0, fire: false },
  { role: 'marksman', c: 3, r: 6, aim: -1.3, fire: true },
  { role: 'rally', c: 5, r: 6, aim: 2.2, fire: false },
  { role: 'plague', c: 6, r: 9, aim: 1.2, fire: true },
  { role: 'storm', c: 2, r: 10, aim: -2.6, fire: true },
];

export function paintTowerPortrait(cv: HTMLCanvasElement, role: Role, aim = 0.45) {
  const W = 320; cv.width = W; cv.height = W;
  const g = cv.getContext('2d')!;
  const S = 165, wx = 5.5, wy = 5.5;
  R.g = g; R.S = S; R.OX = 0; R.OY = 0;
  const x0 = wx - 160 / S, y0 = wy - 192 / S;
  R.OX = -x0 * S; R.OY = -y0 * S;
  paintTerrain(g, { seed: 77 + ROLES.indexOf(role), aprons: [{ x: wx, y: wy + 0.02, r: 0.5 }], earth: [], shade: [] }, { x0, y0, S, w: W, h: W });
  roleRing(wx, wy, ROLE_COLOR[role]);
  const objs: Obj[] = [{ x: wx, y: wy, draw: () => { at(wx, wy, 0, TK); drawTower(role, aim, true, 0); } }];
  objs.push({ x: wx - 0.9, y: wy - 0.75, draw: () => { at(wx - 0.85, wy - 0.8); bush(5, 1); } });
  objs.push({ x: wx + 0.85, y: wy + 0.6, draw: () => { at(wx + 0.88, wy + 0.62); boulder(11, 0.09); } });
  drawObjects(objs, W, W);
  vignette(g, W);
}
export function vignette(g: CanvasRenderingContext2D, W: number) {
  const gr = g.createRadialGradient(W / 2, W / 2, W * 0.38, W / 2, W / 2, W * 0.75);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(10,14,10,0.35)');
  g.fillStyle = gr; g.fillRect(0, 0, W, W);
}
