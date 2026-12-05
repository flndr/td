// Scenery: trees, rocks and the ridge, the HQ gate, the bridge parapets, the entrance cutting.
import * as K from './kit.js';
import { rod, hazard } from './towers.js';
const { THREE } = K;

function rng(seed) { let s = seed * 9301 + 49297; return () => { s = (s * 16807) % 2147483647; return (s & 0xffffff) / 0xffffff; }; }
// cheap 3D value noise
function h3(x, y, z) { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); }
function n3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const s = (t) => t * t * (3 - 2 * t); const u = s(xf), v = s(yf), w = s(zf);
  let r = 0;
  for (let dz = 0; dz < 2; dz++) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
    r += h3(xi + dx, yi + dy, zi + dz) * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
  }
  return r;
}
function displace(geo, amp, freq, seed, sy = 1) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const d = (n3(x * freq + seed, y * freq, z * freq) - 0.5) * 2 * amp + (n3(x * freq * 2.7, y * freq * 2.7 + seed, z * freq * 2.7) - 0.5) * amp * 0.6;
    const l = Math.hypot(x, y, z) || 1;
    p.setXYZ(i, x + x / l * d, (y + y / l * d) * sy, z + z / l * d);
  }
  geo.computeVertexNormals();
  return geo;
}
function vcolor(geo, base, vari, seed) {
  const p = geo.attributes.position, c = new Float32Array(p.count * 3);
  const col = new THREE.Color(base);
  for (let i = 0; i < p.count; i++) {
    const n = n3(p.getX(i) * 9 + seed, p.getY(i) * 9, p.getZ(i) * 9);
    const up = Math.max(0, Math.min(1, 0.5 + p.getY(i) * 1.5));
    const k = 1 + (n - 0.5) * vari + (up - 0.5) * 0.2;
    c[i * 3] = col.r * k; c[i * 3 + 1] = col.g * k; c[i * 3 + 2] = col.b * k;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}

const leaf = (c) => new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.9, map: K.grime(true) });

export function tree(seed = 1, size = 1) {
  const r = rng(seed), g = K.group();
  const bark = K.matte(0x4a3a2a, 0.9);
  g.add(K.cyl(0.035 * size, 0.05 * size, 0.35 * size, bark, 8));
  const greens = [0x3f5a26, 0x4a6a2c, 0x36501f, 0x557530];
  const n = 9 + Math.floor(r() * 5);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = (i === 0 ? 0 : 0.08 + r() * 0.2) * size;
    const rad = (0.11 + r() * 0.08) * size;
    const geo = vcolor(displace(new THREE.IcosahedronGeometry(rad, 3), rad * 0.3, 14 / size, seed * 3 + i), greens[Math.floor(r() * 4)], 0.8, i);
    const m = new THREE.Mesh(geo, leaf());
    m.position.set(Math.cos(a) * d, (0.36 + r() * 0.24) * size - d * 0.4 + (i === 0 ? 0.1 * size : 0), Math.sin(a) * d);
    m.scale.y = 0.85;
    g.add(m);
  }
  return g;
}
export function conifer(seed = 1, size = 1) {
  const r = rng(seed), g = K.group();
  g.add(K.cyl(0.025 * size, 0.035 * size, 0.2 * size, K.matte(0x3e3024, 0.9), 8));
  for (let k = 0; k < 4; k++) {
    const rad = (0.24 - k * 0.05) * size, h = (0.32 - k * 0.04) * size;
    const geo = new THREE.ConeGeometry(rad, h, 14, 3);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i); const j = 1 + (h3(i, k, seed) - 0.5) * 0.35 * (y < h / 2 - 0.01 ? 1 : 0); p.setXYZ(i, x * j, y, z * j); }
    geo.computeVertexNormals();
    vcolor(geo, 0x2f4a26, 0.5, k + seed);
    const m = new THREE.Mesh(geo, leaf());
    m.position.y = (0.18 + k * 0.17) * size + h / 2; m.rotation.y = r() * 6;
    g.add(m);
  }
  return g;
}
export function bush(seed = 1, size = 1) {
  const r = rng(seed), g = K.group();
  for (let i = 0; i < 3; i++) {
    const rad = (0.07 + r() * 0.05) * size;
    const geo = vcolor(displace(new THREE.IcosahedronGeometry(rad, 2), rad * 0.25, 20, seed + i), 0x4b6528, 0.6, i);
    const m = new THREE.Mesh(geo, leaf()); m.position.set((r() - 0.5) * 0.14 * size, rad * 0.7, (r() - 0.5) * 0.12 * size); g.add(m);
  }
  return g;
}

const rockMat = () => new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.88, flatShading: false, map: K.grime(true) });
export function rock(seed = 1, size = 0.2, flat = 0.6) {
  const geo = new THREE.IcosahedronGeometry(size, 4);
  displace(geo, size * 0.4, 1.6 / size, seed, flat);
  // strata: terrace the height a little, and chip the faces
  {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), st = size * 0.22;
      const ty = Math.round(y / st) * st; p.setY(i, y + (ty - y) * 0.35);
      const k = 1 + (n3(p.getX(i) * 30 / size * 0.2 + seed, y * 30, p.getZ(i) * 6) - 0.5) * 0.12;
      p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
    }
  }
  // flatten the bottom
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < -size * 0.1) p.setY(i, -size * 0.1);
  geo.computeVertexNormals();
  vcolor(geo, [0x857a68, 0x766b5c, 0x8f8470, 0x6b6357][seed % 4], 0.9, seed);
  const m = new THREE.Mesh(geo, rockMat());
  m.position.y = size * 0.08;
  return m;
}
// a ridge segment: rocks scattered along a polyline (local coords, tiles), bigger in the middle
export function ridge(pts, seed = 1, width = 0.5, scale = 1) {
  const r = rng(seed), g = K.group();
  let total = 0; const segs = [];
  for (let i = 0; i < pts.length - 1; i++) { const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); segs.push(l); total += l; }
  const n = Math.round(total * 11);
  for (let k = 0; k < n; k++) {
    let d = r() * total, i = 0; while (i < segs.length - 1 && d > segs[i]) { d -= segs[i]; i++; }
    const f = d / segs[i];
    const x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, z = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f;
    const off = (r() - 0.5) * width;
    const big = 1 - Math.min(1, Math.abs(off) / (width * 0.6));
    const sz = (0.08 + r() * 0.13 + big * 0.15) * scale;
    const m = rock(Math.floor(r() * 1000), sz, 0.55 + r() * 0.35);
    m.position.x = x + off * 0.8; m.position.z = z + off * 0.5; m.rotation.y = r() * 6;
    g.add(m);
  }
  // a few shrubs in the cracks
  for (let k = 0; k < Math.round(total * 2); k++) {
    let d = r() * total, i = 0; while (i < segs.length - 1 && d > segs[i]) { d -= segs[i]; i++; }
    const f = d / segs[i];
    const b = bush(Math.floor(r() * 100), 0.8 + r() * 0.5);
    b.position.set(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f + (r() - 0.5) * width, 0, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f + (r() - 0.5) * width * 0.6);
    g.add(b);
  }
  return g;
}

// Headquarters: a fortified gatehouse that faces the camera; the road runs through its open gate.
export function hq() {
  const g = K.group();
  const conc = K.concrete(0x9a958a), concD = K.concrete(0x7c7870), trim = K.paint(0x34597e, 0.45), dk = K.paint(0x34383d, 0.5), gl = K.glass(0x223544);
  const win = K.glow(0xbfe0ff, 0.5);
  // apron slab
  g.add(K.box(3.6, 0.04, 1.0, K.concrete(0x8e8a82), 0.01, 0, 0, 0));
  // flanking towers
  for (const s of [-1, 1]) {
    const x = s * 0.72;
    g.add(K.box(0.62, 0.78, 0.78, conc, 0.035, x, 0.04, 0));
    g.add(K.box(0.66, 0.07, 0.82, trim, 0.012, x, 0.82, 0)); // cornice
    g.add(K.box(0.56, 0.06, 0.72, concD, 0.01, x, 0.89, 0)); // roof
    // chamfered front buttress with a blue band
    g.add(K.box(0.64, 0.12, 0.8, concD, 0.02, x, 0.04, 0));
    g.add(K.box(0.63, 0.05, 0.79, trim, 0.008, x, 0.52, 0));
    // window slits
    for (const y of [0.3, 0.62]) g.add(K.box(0.3, 0.05, 0.012, win, 0.004, x, y, 0.392));
    for (const y of [0.3, 0.62]) g.add(K.box(0.012, 0.05, 0.3, win, 0.004, x - s * 0.312 * (s > 0 ? -1 : 1) * -1, y, 0));
    // roof kit: AC unit, floodlight
    g.add(K.box(0.16, 0.08, 0.14, K.metal(0x8c9196, 0.5), 0.01, x - s * 0.1, 0.95, -0.15));
    g.add(K.cyl(0.012, 0.012, 0.22, K.metal(0x6a6e72), 8, x + s * 0.2, 0.95, 0.25));
    g.add(K.box(0.07, 0.05, 0.05, dk, 0.008, x + s * 0.2, 1.16, 0.26));
    g.add(K.box(0.06, 0.035, 0.01, K.glow(0xfff6d8, 2.2), 0.003, x + s * 0.2, 1.168, 0.287));
  }
  // bridge over the gate
  g.add(K.box(0.84, 0.3, 0.72, conc, 0.025, 0, 0.5, 0));
  g.add(K.box(0.86, 0.06, 0.74, trim, 0.01, 0, 0.8, 0));
  g.add(K.box(0.6, 0.08, 0.012, gl, 0.003, 0, 0.62, 0.362));
  g.add(K.box(0.56, 0.05, 0.01, win, 0.002, 0, 0.635, 0.366));
  // gate opening shadows + open blast doors pushed aside
  g.add(K.box(0.82, 0.46, 0.7, K.matte(0x1d1f21, 0.95), 0.005, 0, 0.04, -0.03));
  for (const s of [-1, 1]) g.add(K.box(0.06, 0.44, 0.42, K.paint(0x4c5359, 0.45), 0.01, s * 0.37, 0.04, 0.12));
  // barrier boom, raised
  const bm = K.group(); bm.position.set(0.47, 0.2, 0.46); g.add(bm);
  bm.add(K.box(0.07, 0.16, 0.07, dk, 0.01, 0, -0.16, 0));
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.7), hazard()); arm.position.set(0, 0.0, 0); arm.rotation.set(0, Math.PI / 2, 1.15); arm.geometry.translate(0, 0, -0.35); bm.add(arm);
  // side walls with buttresses
  for (const s of [-1, 1]) {
    const x0 = s * 1.03, x1 = s * 1.75;
    g.add(K.box(Math.abs(x1 - x0), 0.36, 0.2, conc, 0.02, (x0 + x1) / 2, 0.04, -0.05));
    g.add(K.box(Math.abs(x1 - x0) + 0.02, 0.04, 0.22, trim, 0.006, (x0 + x1) / 2, 0.4, -0.05));
    for (let k = 0; k < 3; k++) g.add(K.box(0.08, 0.3, 0.12, concD, 0.015, x0 + s * (0.18 + k * 0.25), 0.04, 0.1));
  }
  // flag mast with a plain blue pennant
  g.add(K.cyl(0.01, 0.014, 0.5, K.metal(0xcfd3d6, 0.3), 8, -0.72, 0.95, -0.25));
  const fg = new THREE.PlaneGeometry(0.28, 0.16, 8, 2); const p = fg.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 18) * 0.02); fg.computeVertexNormals(); fg.translate(0.14, 0, 0);
  const fl = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: 0x3a7cc8, roughness: 0.8, side: THREE.DoubleSide })); fl.position.set(-0.72, 1.36, -0.25); fl.rotation.y = -0.5; g.add(fl);
  // antenna mast on the right tower
  // a small comms dish on the right tower
  const dsh = K.lathe([[0, 0], [0.06, 0.005], [0.11, 0.025], [0.13, 0.04]], new THREE.MeshPhysicalMaterial({ color: 0xe8eaec, roughness: 0.4, side: THREE.DoubleSide }), 28);
  dsh.rotation.x = 1.0; dsh.position.set(0.6, 1.08, -0.2); g.add(dsh);
  g.add(K.cyl(0.02, 0.025, 0.1, K.metal(0x8a8e92), 8, 0.6, 0.95, -0.2));
  return g;
}

// short road bridge over the stream: two concrete parapets either side of the road (road runs along z)
export function bridge(len = 0.9, gap = 0.82) {
  const g = K.group();
  const conc = K.concrete(0x8f8a80), dk = K.concrete(0x6e6a63), rail = K.paint(0x56606a, 0.4);
  for (const s of [-1, 1]) {
    const x = s * gap / 2;
    g.add(K.box(0.12, 0.035, len, conc, 0.01, x, 0, 0));
    g.add(K.box(0.14, 0.14, len - 0.06, dk, 0.01, x, -0.14, 0)); // deck edge, down to the water
    const n = 6;
    for (let i = 0; i <= n; i++) g.add(K.box(0.02, 0.06, 0.02, rail, 0.003, x, 0.05, -len / 2 + 0.04 + i * (len - 0.08) / n));
    g.add(K.box(0.025, 0.015, len - 0.06, rail, 0.004, x, 0.105, 0));
    for (const z of [-len / 2, len / 2]) g.add(K.box(0.14, 0.08, 0.08, dk, 0.012, x, 0, z));
  }
  return g;
}

// Rocky ridge as a heightfield: a crest along a polyline (board offsets) with craggy, terraced faces.
// toWorld maps board offsets to model-space ground coordinates (so the crest lands where drawn).
export function ridgeField(pts, toWorld, { width = 0.5, height = 0.35, seed = 1, res = 0.03, pad = 0.6 } = {}) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  x0 -= width + pad * 0.2; y0 -= width + pad * 0.2; x1 += width + pad * 0.2; y1 += width + pad * 0.2;
  const nx = Math.ceil((x1 - x0) / res) + 1, ny = Math.ceil((y1 - y0) / res) + 1;
  const pos = new Float32Array(nx * ny * 3), hs = new Float32Array(nx * ny);
  const segd = (px, py) => {
    let best = 1e9;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy;
      const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / l2));
      best = Math.min(best, Math.hypot(px - ax - vx * t, py - ay - vy * t));
    }
    return best;
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const bx = x0 + i * res, by = y0 + j * res;
    const wob = (n3(bx * 2.2 + seed, by * 2.2, 3.3) - 0.5) * width * 0.7;
    const t = Math.max(0, segd(bx, by) + wob) / width;
    const prof = t < 1 ? Math.pow(1 - t * t, 1.6) : 0;
    const n = n3(bx * 3.5 + seed, by * 3.5, 1.7);
    const rid = 1 - Math.abs(2 * n3(bx * 7 + 9, by * 7 - seed, 0.5) - 1);
    const crag = n3(bx * 16 + 3, by * 16, seed);
    let h = height * prof * (0.45 + 0.6 * n + 0.35 * rid * rid) + prof * 0.05 * (crag - 0.5);
    const st = 0.055; h = h + (Math.round(h / st) * st - h) * 0.55 * Math.min(1, prof * 3);
    h = Math.max(0, h);
    const [wx, wz] = toWorld(bx, by);
    const k = j * nx + i;
    pos[k * 3] = wx; pos[k * 3 + 1] = h; pos[k * 3 + 2] = wz; hs[k] = h;
  }
  const idx = [];
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    if (Math.min(hs[a], hs[b], hs[c], hs[d]) < 0.012) continue;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // the grid's winding depends on the mapping; make normals point up
  const nrm = geo.attributes.normal;
  let up = 0; for (let i = 0; i < nrm.count; i += 50) up += nrm.getY(i);
  if (up < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } geo.setIndex(idx); geo.computeVertexNormals(); }
  const col = new Float32Array(nx * ny * 3);
  const rockA = new THREE.Color(0x5f5548), rockB = new THREE.Color(0x3f3933), rockC = new THREE.Color(0x7a6e5e), moss = new THREE.Color(0x4a5528), dirt = new THREE.Color(0x5a4f3e);
  const c = new THREE.Color();
  for (let k = 0; k < nx * ny; k++) {
    const ny_ = geo.attributes.normal.getY(k), h = hs[k];
    const band = 0.5 + 0.5 * Math.sin(h * 90 + n3(pos[k * 3] * 5, h * 20, seed) * 4);
    c.copy(rockB).lerp(rockA, band).lerp(rockC, Math.max(0, n3(pos[k * 3] * 14, h * 30, pos[k * 3 + 2] * 14) - 0.55) * 1.6);
    const flat = Math.max(0, (ny_ - 0.82) / 0.18);
    if (h > 0.04) c.lerp(moss, flat * 0.75 * (n3(pos[k * 3] * 8, 1, pos[k * 3 + 2] * 8) > 0.45 ? 1 : 0.4));
    if (h < 0.03) c.lerp(dirt, 1 - h / 0.03);
    col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.9, map: K.grime(true) }));
  // planar UVs so the grime map gives grain
  { const uv = new Float32Array(nx * ny * 2); for (let k = 0; k < nx * ny; k++) { uv[k * 2] = pos[k * 3] * 3; uv[k * 2 + 1] = pos[k * 3 + 2] * 3 + pos[k * 3 + 1] * 2; } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
  const g = K.group(m);
  // boulders at the foot and shrubs on the crest
  const r = rng(seed + 5);
  for (let q = 0; q < pts.length - 1; q++) {
    const [ax, ay] = pts[q], [bx, by] = pts[q + 1], L = Math.hypot(bx - ax, by - ay);
    for (let k = 0; k < L * 4; k++) {
      const f = r(), side = r() < 0.5 ? -1 : 1, nxv = -(by - ay) / L, nyv = (bx - ax) / L;
      const off = side * width * (0.75 + r() * 0.35);
      const [wx, wz] = toWorld(ax + (bx - ax) * f + nxv * off, ay + (by - ay) * f + nyv * off);
      const rk = rock(Math.floor(r() * 999), 0.05 + r() * 0.07, 0.7); rk.position.x = wx; rk.position.z = wz; g.add(rk);
    }
    for (let k = 0; k < L * 2.5; k++) {
      const f = r(); const off = (r() - 0.5) * width;
      const px = ax + (bx - ax) * f - (by - ay) / L * off, py = ay + (by - ay) * f + (bx - ax) / L * off;
      const gx = Math.round((px - x0) / res), gy = Math.round((py - y0) / res);
      const hh = hs[Math.max(0, Math.min(ny - 1, gy)) * nx + Math.max(0, Math.min(nx - 1, gx))];
      const [wx, wz] = toWorld(px, py);
      const b = bush(Math.floor(r() * 100), 0.7 + r() * 0.5); b.position.set(wx, hh - 0.01, wz); g.add(b);
    }
  }
  return g;
}
