// Natural scenery models: trees, bushes, rocks, flat outcrops, ridges. All take a seed and are deterministic.
// Place them on a board with B.place() (board.js); they are only allowed in the margins and on lane
// tiles off the road, except `flat` pieces (outcrops, leaf litter), which may lie on any tile.
import { THREE, rng } from './core.js';
import { group, cyl, lumpy, noise3d, taper } from './shapes.js';
import { foliage, bark, stone } from './materials.js';

function vcolor(geo, base, vari, seed, upLight = 0.25) {
  const p = geo.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color(base);
  for (let i = 0; i < p.count; i++) {
    const n = noise3d(p.getX(i) * 9 + seed, p.getY(i) * 9, p.getZ(i) * 9);
    const up = Math.max(0, Math.min(1, 0.5 + p.getY(i) * 2));
    const k = 1 + (n - 0.5) * vari + (up - 0.5) * upLight;
    c[i * 3] = col.r * k; c[i * 3 + 1] = col.g * k; c[i * 3 + 2] = col.b * k;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}

/** Leaf palettes (base colours of crowns). */
export const LEAVES = {
  summer: [0x3b5424, 0x45602a, 0x33491f, 0x4e6a2e],
  dark: [0x2c4220, 0x34492a, 0x283c1d, 0x3a5126],
  autumn: [0x6b5a24, 0x7a4a22, 0x5e6226, 0x845e2a],
  dry: [0x5e6233, 0x6a663a, 0x545a2e, 0x72703f],
};

/** Broadleaf tree. size ~1 gives a crown about 0.9 tile across and 1.1 tile tall. o: {leaves: palette, trunk} */
export function tree(seed = 1, size = 1, o = {}) {
  const r = rng(seed), g = group();
  const pal = o.leaves ?? LEAVES.summer;
  const bk = bark(o.trunk ?? 0x4a3a2a);
  // trunk with two limbs
  g.add(taper([[0, 0, 0], [0.01, 0.2 * size, 0], [0.02 * size, 0.42 * size, 0.01]], 0.05 * size, 0.03 * size, bk, 8, 8));
  for (let i = 0; i < 2; i++) { const a = r() * 6.28; g.add(taper([[0, 0.3 * size, 0], [Math.cos(a) * 0.12 * size, 0.5 * size, Math.sin(a) * 0.12 * size]], 0.025 * size, 0.012 * size, bk, 6, 6)); }
  // crown: clusters of lumpy blobs, a large one per cluster plus satellites
  const nc = 4 + Math.floor(r() * 3);
  for (let c = 0; c < nc; c++) {
    const a = c / nc * Math.PI * 2 + r() * 0.8, d = (c === 0 ? 0 : 0.14 + r() * 0.1) * size;
    const cx = Math.cos(a) * d, cz = Math.sin(a) * d, cy = (0.52 + r() * 0.22) * size + (c === 0 ? 0.12 * size : 0);
    const nb = 3 + Math.floor(r() * 3);
    for (let b = 0; b < nb; b++) {
      const rad = (b === 0 ? 0.16 + r() * 0.05 : 0.08 + r() * 0.06) * size;
      const geo = vcolor(lumpy(new THREE.IcosahedronGeometry(rad, 3), rad * 0.28, 9 / rad * 0.12, seed * 7 + c * 13 + b), pal[Math.floor(r() * pal.length)], 0.5, c + b, 0.5);
      const m = new THREE.Mesh(geo, foliage(0xffffff, { vertexColors: true, c2: 0x8fa860, seed: (seed + c) % 7 }));
      const ba = r() * 6.28, bd = b === 0 ? 0 : (0.1 + r() * 0.06) * size;
      m.position.set(cx + Math.cos(ba) * bd, cy + (r() - 0.4) * 0.08 * size, cz + Math.sin(ba) * bd);
      m.scale.y = 0.82;
      g.add(m);
    }
  }
  return g;
}
/** Conifer: tiers of ragged, drooping branches. size ~1 gives about 1.2 tile tall. */
export function conifer(seed = 1, size = 1, o = {}) {
  const r = rng(seed), g = group();
  const col = o.color ?? 0x2b4424;
  g.add(cyl(0.022 * size, 0.034 * size, 0.24 * size, bark(0x3e3024), 8));
  const tiers = o.tiers ?? 5;
  for (let k = 0; k < tiers; k++) {
    const t = k / tiers;
    const rad = (0.27 - t * 0.2) * size, h = (0.3 - t * 0.12) * size;
    const geo = new THREE.ConeGeometry(rad, h, 18, 4, true);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
      const ang = Math.atan2(z, x), rr = Math.hypot(x, z);
      const jag = 1 + (Math.sin(ang * 9 + seed + k) * 0.12 + (noise3d(x * 20, y * 20 + k, z * 20 + seed) - 0.5) * 0.4) * (rr / rad);
      const droop = -Math.pow(rr / rad, 2) * h * 0.18;
      p.setXYZ(i, x * jag, y + droop, z * jag);
    }
    geo.computeVertexNormals();
    vcolor(geo, col, 0.55, k + seed, 0.6);
    const m = new THREE.Mesh(geo, foliage(0xffffff, { vertexColors: true, c2: 0x5c7a44, side: THREE.DoubleSide, scale: 1.4 }));
    m.position.y = (0.16 + t * 0.78) * size + h / 2; m.rotation.y = r() * 6;
    g.add(m);
  }
  return g;
}
/** Low bush or shrub. */
export function bush(seed = 1, size = 1, o = {}) {
  const r = rng(seed), g = group();
  const pal = o.leaves ?? LEAVES.summer;
  const n = 3 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const rad = (0.06 + r() * 0.05) * size;
    const geo = vcolor(lumpy(new THREE.IcosahedronGeometry(rad, 2), rad * 0.3, 1.6 / rad * 0.12, seed + i), pal[Math.floor(r() * pal.length)], 0.5, i, 0.5);
    const m = new THREE.Mesh(geo, foliage(0xffffff, { vertexColors: true, c2: 0x8fa860 }));
    m.position.set((r() - 0.5) * 0.16 * size, rad * 0.65, (r() - 0.5) * 0.13 * size); m.scale.y = 0.8; g.add(m);
  }
  return g;
}
/** Dead or winter tree: bare branching limbs. */
export function deadTree(seed = 1, size = 1, o = {}) {
  const r = rng(seed), g = group(), bk = bark(o.color ?? 0x55493c);
  const limb = (p0, dir, len, rad, depth) => {
    const p1 = [p0[0] + dir[0] * len, p0[1] + dir[1] * len, p0[2] + dir[2] * len];
    g.add(taper([p0, p1], rad, rad * 0.6, bk, 4, 6));
    if (depth <= 0) return;
    const n = 2 + (r() < 0.4 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const a = r() * 6.28, s = 0.5 + r() * 0.4;
      const d = [dir[0] * 0.6 + Math.cos(a) * s, dir[1] * 0.7 + 0.2, dir[2] * 0.6 + Math.sin(a) * s];
      const l = Math.hypot(...d);
      limb(p1, d.map((v) => v / l), len * 0.68, rad * 0.62, depth - 1);
    }
  };
  limb([0, 0, 0], [0, 1, 0], 0.32 * size, 0.04 * size, 3);
  return g;
}
/** Boulder. size: radius in tiles. flat: vertical squash. o: {color, moss (0..1), fade: true for half-buried} */
export function rock(seed = 1, size = 0.2, flat = 0.6, o = {}) {
  const geo = new THREE.IcosahedronGeometry(size, 4);
  lumpy(geo, size * 0.38, 1.5 / size, seed, flat);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), st = size * 0.2, ty = Math.round(y / st) * st;
    p.setY(i, Math.max(-size * 0.15, y + (ty - y) * 0.35));
  }
  geo.computeVertexNormals();
  const cols = o.colors ?? [0x7d7262, 0x6e6456, 0x857a68, 0x645c50];
  const m = new THREE.Mesh(geo, stone(cols[seed % cols.length], { c2: o.moss === 0 ? 0x7d7262 : 0x56622f, fadeBase: o.fade ? size * 0.25 : 0 }));
  m.position.y = size * 0.1;
  return m;
}
/** A cluster of rocks (count n) around the origin within radius R. */
export function rocks(seed, n, R, size = 0.1, o = {}) {
  const r = rng(seed), g = group();
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * R;
    const m = rock(Math.floor(r() * 997), size * (0.5 + r() * 0.8), 0.5 + r() * 0.4, o);
    m.position.x = Math.cos(a) * d; m.position.z = Math.sin(a) * d; m.rotation.y = r() * 6; g.add(m);
  }
  return g;
}
/**
 * Rocky ridge or cliff band as a heightfield along a polyline given in BOARD offsets (tiles, relative to
 * where you place it). toWorld: (bx, by) -> [x, z] (pass K.boardToWorld). The base fades into the ground,
 * so paint rock/earth patches under it; there is no hard outline.
 * o: {width, height, seed, res, colors: {rock, dark, light, moss, dirt}, snow (0..1)}
 */
export function ridge(pts, toWorld, o = {}) {
  const width = o.width ?? 0.5, height = o.height ?? 0.35, seed = o.seed ?? 1, res = o.res ?? 0.025;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  x0 -= width * 1.4; y0 -= width * 1.4; x1 += width * 1.4; y1 += width * 1.4;
  const nx = Math.ceil((x1 - x0) / res) + 1, ny = Math.ceil((y1 - y0) / res) + 1;
  const pos = new Float32Array(nx * ny * 3), hs = new Float32Array(nx * ny);
  const segd = (px, py) => {
    let best = 1e9;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy || 1;
      const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / l2));
      best = Math.min(best, Math.hypot(px - ax - vx * t, py - ay - vy * t));
    }
    return best;
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const bx = x0 + i * res, by = y0 + j * res;
    const wob = (noise3d(bx * 2.2 + seed, by * 2.2, 3.3) - 0.5) * width * 0.8;
    const t = Math.max(0, segd(bx, by) + wob) / width;
    const prof = t < 1 ? Math.pow(1 - t * t, 1.3) : 0;
    const n = noise3d(bx * 3.5 + seed, by * 3.5, 1.7);
    const rid = 1 - Math.abs(2 * noise3d(bx * 7 + 9, by * 7 - seed, 0.5) - 1);
    const crag = noise3d(bx * 16 + 3, by * 16, seed);
    let h = height * prof * (0.4 + 0.65 * n + 0.4 * rid * rid) + prof * 0.06 * (crag - 0.5);
    const st = 0.05; h = h + (Math.round(h / st) * st - h) * 0.6 * Math.min(1, prof * 3); // terraces
    h = Math.max(-0.01, h);
    const [wx, wz] = toWorld(bx, by);
    const k = j * nx + i;
    pos[k * 3] = wx; pos[k * 3 + 1] = h; pos[k * 3 + 2] = wz; hs[k] = h;
  }
  const idx = [];
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    if (Math.max(hs[a], hs[b], hs[c], hs[d]) < 0.004) continue;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  let up = 0; for (let i = 0; i < nrm.count; i += 37) up += nrm.getY(i);
  if (up < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } geo.setIndex(idx); geo.computeVertexNormals(); }
  const C = { rock: 0x6b6152, dark: 0x463f36, light: 0x8a7e6a, moss: 0x4a5a2a, dirt: 0x5a4c3a, snow: 0xe8ecf0, ...(o.colors || {}) };
  const col = new Float32Array(nx * ny * 3);
  const cR = new THREE.Color(C.rock), cD = new THREE.Color(C.dark), cL = new THREE.Color(C.light), cM = new THREE.Color(C.moss), cE = new THREE.Color(C.dirt), cS = new THREE.Color(C.snow);
  const c = new THREE.Color();
  for (let k = 0; k < nx * ny; k++) {
    const nyv = geo.attributes.normal.getY(k), h = hs[k], x = pos[k * 3], z = pos[k * 3 + 2];
    const band = 0.5 + 0.5 * Math.sin(h * 80 + noise3d(x * 5, h * 20, seed) * 4);
    c.copy(cD).lerp(cR, band).lerp(cL, Math.max(0, noise3d(x * 14, h * 30, z * 14) - 0.5) * 1.6);
    const flat = Math.max(0, (nyv - 0.8) / 0.2);
    if (h > 0.03) c.lerp(cM, flat * 0.8 * (noise3d(x * 8, 1, z * 8) > 0.45 ? 1 : 0.35));
    if (o.snow) c.lerp(cS, Math.min(1, flat * 1.3) * o.snow * (noise3d(x * 6, 2, z * 6) > 0.35 ? 1 : 0.5));
    if (h < 0.05) c.lerp(cE, 1 - h / 0.05);
    col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(geo, stone(0xffffff, { vertexColors: true, c2: 0xb0b8a0, fadeBase: 0.045, grime: 0.2, edge: 1.3 }));
  const g = group(m);
  // boulders at the foot, shrubs on ledges
  const r = rng(seed + 5);
  for (let q = 0; q < pts.length - 1; q++) {
    const [ax, ay] = pts[q], [bx, by] = pts[q + 1], L = Math.hypot(bx - ax, by - ay) || 1;
    for (let k = 0; k < L * (o.boulders ?? 5); k++) {
      const f = r(), side = r() < 0.5 ? -1 : 1, nxv = -(by - ay) / L, nyv = (bx - ax) / L;
      const off = side * width * (0.8 + r() * 0.5);
      const [wx, wz] = toWorld(ax + (bx - ax) * f + nxv * off, ay + (by - ay) * f + nyv * off);
      const rk = rock(Math.floor(r() * 999), 0.035 + r() * 0.06, 0.6, { fade: true }); rk.position.x = wx; rk.position.z = wz; g.add(rk);
    }
    for (let k = 0; k < L * (o.shrubs ?? 2.5); k++) {
      const f = r(), off = (r() - 0.5) * width * 1.2;
      const px = ax + (bx - ax) * f - (by - ay) / L * off, py = ay + (by - ay) * f + (bx - ax) / L * off;
      const gx = Math.round((px - x0) / res), gy = Math.round((py - y0) / res);
      const hh = hs[Math.max(0, Math.min(ny - 1, gy)) * nx + Math.max(0, Math.min(nx - 1, gx))];
      const [wx, wz] = toWorld(px, py);
      const b = bush(Math.floor(r() * 100), 0.6 + r() * 0.5, { leaves: o.leaves }); b.position.set(wx, hh - 0.01, wz); g.add(b);
    }
  }
  return g;
}
/** A flat rock outcrop flush with the ground (allowed on buildable tiles: it does not stand). */
export function outcrop(seed = 1, size = 0.25, o = {}) {
  const m = rock(seed, size, 0.12, { fade: true, ...o });
  m.position.y = -size * 0.02;
  return m;
}
