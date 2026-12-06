// Greenwood in the Future Age, in daylight: the same ground centuries on, landscaped. Trimmed turf,
// ceramic paving, translucent floor panels with conduits beneath, the lane a dark glass maglev guideway
// with light strips and guide rails between pale ceramic kerbs. The city shield wall runs along the top
// edge, torn open by a rift where the lane enters; the arcology's shield generator stands over the lane
// at the bottom as the defended gate, with a low perimeter wall, hanging-garden terraces, a landing pad
// with a parked craft and crystal spires in the margins.
import * as K from '../../kit/index.js';
import { white, whiteP, ivory, graph, graphP, slate, alloy, dglass, crys, hexPrism, shard, arc } from './lib.js';
const { THREE, clamp, smoothstep, mix, hash2, noise2, fbm2 } = K;

// turf: the grass palette a touch cooler and more even (mown)
const TURF = { c: [[32, 46, 33], [41, 56, 39], [52, 66, 46]], blade: [96, 104, 82], dark: [18, 27, 20], dry: [70, 76, 54] };

// landscaped areas (tiles): irregular plazas of hexagonal ceramic pavers whose edges fray into the
// turf, and a few translucent floor panels (rounded rectangles) with conduits beneath
const PLAZAS = [[3.9, 0.8, 0.55, 0.32], [6.9, 13.1, 0.55, 0.32], [1.4, 10.0, 0.45, 0.3]];
// footpaths of small ceramic pavers winding through the turf
const PATHS = [
  [[2.6, -0.6], [3.2, 0.3], [3.9, 0.8], [5.4, 1.4], [7.2, 1.45], [8.7, 1.5], [8.8, 2.2]],
  [[9.5, 2.0], [9.45, 3.2], [9.6, 6.9], [9.45, 10.5], [9.5, 11.9]],
  [[-0.4, 3.9], [1.6, 3.7], [3.5, 4.1], [5.6, 3.6], [7.6, 3.85]],
  [[9.5, 6.9], [7.0, 7.1], [4.5, 6.6], [2.4, 6.95]],
  [[-0.4, 10.0], [1.4, 10.0], [3.6, 9.6], [6.0, 10.1], [7.8, 9.8]],
  [[4.95, 12.6], [6.0, 13.2], [7.3, 13.0], [8.0, 12.5], [9.5, 11.9]],
];
const PANELS = [[3.05, 3.42, 4.55, 4.48, 0.1], [4.9, 6.45, 6.3, 7.5, 0.1], [2.45, 12.3, 3.55, 13.3, 0.1], [6.55, 9.5, 7.45, 10.45, 0.1]];

function rrDist(x, y, [x0, y0, x1, y1, r]) {
  // signed distance to a rounded rectangle (negative inside)
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hx = (x1 - x0) / 2 - r, hy = (y1 - y0) / 2 - r;
  const qx = Math.abs(x - cx) - hx, qy = Math.abs(y - cy) - hy;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

/** Distance (tiles) from a board point to a sampled line {xs, ys}, via a bucket grid (exact within 1 tile). */
function lineDistance(line) {
  const xs = line.xs, ys = line.ys, G = 1, grid = new Map();
  for (let i = 0; i < xs.length; i++) { const k = Math.floor(xs[i] / G) + ',' + Math.floor(ys[i] / G); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); }
  return (x, y) => {
    const cx = Math.floor(x / G), cy = Math.floor(y / G);
    let best = 1e9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const L = grid.get((cx + a) + ',' + (cy + b)); if (!L) continue;
      for (const i of L) { const d = (xs[i] - x) ** 2 + (ys[i] - y) ** 2; if (d < best) best = d; }
    }
    return Math.sqrt(best);
  };
}

/** Distance (tiles) from any board point to the lane centre line, via a bucket grid of path samples. */
function laneDistance(path) {
  const xs = path.px, ys = path.py, G = 1, grid = new Map();
  for (let i = 0; i < xs.length; i++) { const k = Math.floor(xs[i] / G) + ',' + Math.floor(ys[i] / G); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); }
  // extend straight off both edges
  const ext = [[1.5, -1.5, 1.5, 0], [4.5, 14, 4.5, 15.5]];
  return (x, y) => {
    const cx = Math.floor(x / G), cy = Math.floor(y / G);
    let best = 1e9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const L = grid.get((cx + a) + ',' + (cy + b)); if (!L) continue;
      for (const i of L) { const d = (xs[i] - x) ** 2 + (ys[i] - y) ** 2; if (d < best) best = d; }
    }
    let d = Math.sqrt(best);
    for (const [ax, ay, , by] of ext) if (y >= Math.min(ay, by) && y <= Math.max(ay, by)) d = Math.min(d, Math.abs(x - ax));
    return d;
  };
}

export default async function board(B) {
  const T = B.ground;
  T.base(TURF, { calm: 0.85, grain: 0.85 });
  // mowing bands: very faint broad stripes, and a few darker garden beds
  T.fn((x, y, c) => {
    const band = Math.sin((x + y * 0.05) * Math.PI * 2) > 0 ? 1 : -1;
    const k = band * 2.2 * (0.6 + 0.4 * noise2(x * 0.7, y * 0.7));
    c[0] += k; c[1] += k * 1.2; c[2] += k;
  });
  T.patches([
    { x: 8.3, y: 0.7, r: 0.45, ry: 0.3, kind: 'moss', strength: 0.55 },
    { x: 0.5, y: 6.8, r: 0.3, ry: 0.5, kind: 'moss', strength: 0.5 },
    { x: 3.2, y: 6.9, r: 0.5, ry: 0.3, kind: 'moss', strength: 0.45 },
    { x: 8.4, y: 9.9, r: 0.35, kind: 'moss', strength: 0.5 },
    { x: 4.6, y: 13.2, r: 0.4, ry: 0.28, kind: 'moss', strength: 0.45 },
    { x: 6.9, y: 3.9, r: 0.35, kind: 'moss', strength: 0.45 },
  ]);

  // ceramic paving: small hexagonal pavers in close cool greys, laid as footpaths and small plazas;
  // at the edges pavers drop out into the turf
  const HS = 0.05; // paver circumradius
  const hexCell = (x, y) => {
    const q = (x * Math.sqrt(3) / 3 - y / 3) / HS, r = (y * 2 / 3) / HS;
    let rx = Math.round(q), ry = Math.round(r), rz = Math.round(-q - r);
    const dx = Math.abs(rx - q), dy = Math.abs(ry - r), dz = Math.abs(rz + q + r);
    if (dx > dy && dx > dz) rx = -ry - rz; else if (dy > dz) ry = -rx - rz;
    const cx = HS * Math.sqrt(3) * (rx + ry / 2), cy = HS * 1.5 * ry;
    const px = Math.abs(x - cx), py = Math.abs(y - cy);
    const edge = HS * Math.sqrt(3) / 2 - Math.max(px, px * 0.5 + py * Math.sqrt(3) / 2);
    return { id: hash2(rx + 500, ry + 91), cx, cy, edge };
  };
  const pathD = PATHS.map((pts) => lineDistance(K.catmull(pts, 16)));
  const PW = 0.1; // half width of a footpath
  T.fn((x, y, c, gx, gy) => {
    const h = hexCell(x, y);
    let dn = 9; // normalised distance of the paver centre to the paved area (<1 inside)
    for (const f of pathD) dn = Math.min(dn, f(h.cx, h.cy) / PW);
    for (const [px0, py0, rx, ry] of PLAZAS) dn = Math.min(dn, Math.hypot((h.cx - px0) / rx, (h.cy - py0) / ry));
    dn += (noise2(h.cx * 5 + 30, h.cy * 5) - 0.5) * 0.35;
    if (dn > 1.15) return;
    if (dn > 0.75 && h.id < (dn - 0.75) / 0.4) return;
    const gr = (hash2(gx, gy) - 0.5) * 7;
    const dirt = smoothstep(0.55, 0.85, fbm2(x * 1.6 + 5, y * 1.6, 3)) * 10;
    const v0 = 86 + (h.id - 0.5) * 10 + gr - dirt;
    const seam = smoothstep(0.012, 0.003, h.edge);
    let r = mix(v0, 46, seam * 0.7), g = mix(v0 + 2, 54, seam * 0.7), b = mix(v0 + 2, 46, seam * 0.7);
    const lit = smoothstep(0.0, 0.015, h.edge) * ((h.cy - y) * 0.5 + (h.cx - x) * 0.3) * 80;
    const w = dn > 0.9 ? 0.85 : 1;
    c[0] = mix(c[0], r + lit, w); c[1] = mix(c[1], g + lit, w); c[2] = mix(c[2], b + lit, w);
  }, -0.5, -0.6, 10.5, 14.6);
  // translucent panels: dark glass in ceramic frames, conduits glowing faintly beneath
  for (const [i, R] of PANELS.entries()) {
    const vertical = (R[3] - R[1]) > (R[2] - R[0]);
    T.fn((x, y, c, gx, gy) => {
      const sd = rrDist(x, y, R);
      const w = smoothstep(0.01, -0.01, sd);
      if (w <= 0) return;
      const S = 0.52, u = (x - R[0]) / S, v = (y - R[1]) / S;
      const fu = u - Math.floor(u), fv = v - Math.floor(v);
      const frame = Math.max(smoothstep(0.03, 0.012, Math.min(fu, 1 - fu)), smoothstep(0.03, 0.012, Math.min(fv, 1 - fv)), smoothstep(-0.045, -0.03, sd));
      const gr = (hash2(gx, gy) - 0.5) * 5;
      const refl = smoothstep(0.35, 0.9, noise2((x - y) * 0.9 + i, (x + y) * 0.2)) * 10;
      let r = 38 + gr + refl, g = 48 + gr + refl * 1.05, b = 54 + gr + refl * 1.1;
      // conduits: parallel lines with a node now and then
      const a = vertical ? x : y, along = vertical ? y : x;
      const ca = (a - (vertical ? R[0] : R[1])) / 0.16;
      const lane = Math.abs(ca - Math.round(ca));
      const cond = smoothstep(0.16, 0.05, lane) * (Math.round(ca) % 3 === 1 ? 1 : 0.55);
      const pulse = 0.75 + 0.25 * noise2(along * 2 + Math.round(ca) * 7, 3);
      r = mix(r, 62, cond * pulse * 0.8); g = mix(g, 108, cond * pulse * 0.8); b = mix(b, 106, cond * pulse * 0.8);
      const node = smoothstep(0.06, 0.03, Math.hypot(fu - 0.5, fv - 0.5)) * (hash2(Math.floor(u) + i * 13, Math.floor(v)) > 0.6 ? 1 : 0);
      r = mix(r, 120, node * 0.6); g = mix(g, 176, node * 0.6); b = mix(b, 170, node * 0.6);
      r = mix(r, 92, frame); g = mix(g, 96, frame); b = mix(b, 98, frame);
      c[0] = mix(c[0], r, w); c[1] = mix(c[1], g, w); c[2] = mix(c[2], b, w);
    }, R[0] - 0.05, R[1] - 0.05, R[2] + 0.05, R[3] + 0.05);
  }
  // ground under the three scenery plots: ceramic paving (north-east), the landing apron (south-west),
  // rock and gravel round the crystal grove (south-east)
  T.fn((x, y, c, gx, gy) => {
    const inNE = (y < 1 && x > 5) || (x > 9 && y < 2);
    const sd = inNE ? Math.min(y - 1 + 0.0, 0) : 0;
    const e = Math.min(x - 5, (x > 9 ? 2 : 1) - y);
    const w = smoothstep(-0.02, 0.08, e + (noise2(x * 5, y * 5) - 0.5) * 0.1);
    if (w <= 0 || y > 2) return;
    const u = x / 0.25, v = y / 0.25, fu = u - Math.floor(u), fv = v - Math.floor(v);
    const seam = Math.max(smoothstep(0.05, 0.0, Math.min(fu, 1 - fu)), smoothstep(0.05, 0.0, Math.min(fv, 1 - fv)));
    const v0 = 92 + (hash2(Math.floor(u), Math.floor(v) + 40) - 0.5) * 8 + (hash2(gx, gy) - 0.5) * 7 - smoothstep(0.55, 0.85, fbm2(x * 1.5, y * 1.5, 3)) * 12;
    const r = mix(v0, 56, seam * 0.6);
    c[0] = mix(c[0], r, w); c[1] = mix(c[1], r + 2, w); c[2] = mix(c[2], r + 3, w); void sd;
  }, 4.8, -0.6, 10.2, 2.1);
  T.fn((x, y, c, gx, gy) => {
    const e = Math.min(2 - x, y - 12);
    const w = smoothstep(-0.02, 0.08, e + (noise2(x * 5, y * 5) - 0.5) * 0.1);
    if (w <= 0) return;
    const u = x / 0.25, v = y / 0.25, fu = u - Math.floor(u), fv = v - Math.floor(v);
    const seam = Math.max(smoothstep(0.05, 0.0, Math.min(fu, 1 - fu)), smoothstep(0.05, 0.0, Math.min(fv, 1 - fv)));
    const v0 = 84 + (hash2(Math.floor(u), Math.floor(v) + 90) - 0.5) * 8 + (hash2(gx, gy) - 0.5) * 7 - smoothstep(0.5, 0.85, fbm2(x * 1.5 + 3, y * 1.5, 3)) * 14;
    const r = mix(v0, 54, seam * 0.6);
    c[0] = mix(c[0], r, w); c[1] = mix(c[1], r + 2, w); c[2] = mix(c[2], r + 3, w);
  }, -0.2, 11.8, 2.2, 14.6);
  T.patches([
    { x: 9.35, y: 13.4, r: 0.75, ry: 0.65, kind: 'rock', strength: 0.85 },
    { x: 9.5, y: 12.45, r: 0.45, ry: 0.4, kind: 'gravel', strength: 0.75 },
  ]);
  // scorched ground at the rift
  T.patches([{ x: 1.5, y: 0.1, r: 0.6, ry: 0.35, kind: 'scorch', strength: 0.5 }]);

  // ---- the guideway ----
  const snap = T.buf.slice();
  const HW = 0.31;
  T.road(B.path, { kind: 'glass', width: HW * 2, strip: [30, 38, 46] });
  T.road([[1.5, -1.4], [1.5, -0.2]], { kind: 'glass', width: HW * 2, strip: [30, 38, 46] });
  T.road([[4.5, 13.8], [4.5, 15.0]], { kind: 'glass', width: HW * 2, strip: [30, 38, 46] });
  T.rails(B.path, { gauge: 0.3 });
  T.rails([[1.5, -1.4], [1.5, -0.2]], { gauge: 0.3 });
  T.rails([[4.5, 13.8], [4.5, 15.0]], { gauge: 0.3 });
  // replace the earthy verge with ceramic kerbs and a clean edge into the turf
  const ld = laneDistance(B.path);
  T.fn((x, y, c, gx, gy) => {
    const d = ld(x, y);
    if (d < HW - 0.08 || d > HW + 0.7) return;
    const k = (Math.round((y + 0.5) * 78 - 0.5) * T.W + Math.round(x * 78 - 0.5)) * 3;
    const orig = [snap[k], snap[k + 1], snap[k + 2]];
    if (!(orig[0] >= 0)) return;
    const back = smoothstep(HW + 0.07, HW + 0.1, d) * (d < HW ? 0 : 1);
    for (let j = 0; j < 3; j++) c[j] = mix(c[j], orig[j], back);
    // kerb: pale ceramic band with joints, a dark gap against the glass
    const kb = smoothstep(HW + 0.085, HW + 0.07, d) * smoothstep(HW - 0.004, HW + 0.012, d);
    if (kb > 0) {
      const gr = (hash2(gx, gy) - 0.5) * 8;
      const kv = 128 + gr;
      c[0] = mix(c[0], kv, kb); c[1] = mix(c[1], kv + 2, kb); c[2] = mix(c[2], kv + 3, kb);
      const gap = smoothstep(0.012, 0.0, Math.abs(d - HW - 0.008));
      c[0] = mix(c[0], 34, gap * 0.8); c[1] = mix(c[1], 38, gap * 0.8); c[2] = mix(c[2], 42, gap * 0.8);
    }
    // a dark glass margin inside the kerb (covers the painter's bright rim)
    const dm = smoothstep(HW - 0.05, HW - 0.035, d) * (d < HW + 0.004 ? 1 : 0);
    if (dm > 0) { const v = 30 + (hash2(gx, gy) - 0.5) * 5; c[0] = mix(c[0], v, dm); c[1] = mix(c[1], v + 5, dm); c[2] = mix(c[2], v + 10, dm); }
    // straight light strips inside the glass, just within the kerbs
    const ls = smoothstep(0.011, 0.004, Math.abs(d - (HW - 0.06)));
    if (ls > 0) { c[0] = mix(c[0], 150, ls * 0.85); c[1] = mix(c[1], 204, ls * 0.85); c[2] = mix(c[2], 204, ls * 0.85); }
    // soft shade where the kerb meets the turf
    const sh = smoothstep(HW + 0.16, HW + 0.085, d) * (1 - kb) * (d > HW ? 1 : 0);
    c[0] *= 1 - sh * 0.25; c[1] *= 1 - sh * 0.25; c[2] *= 1 - sh * 0.25;
  }, -0.2, -0.6, 10.2, 14.6);

  // ---- top margin: the city shield wall, torn by the rift at the entrance ----
  B.place(shieldWall(1.02 + 0.1, 'L'), (-0.1 + 1.02) / 2, -0.16, { name: 'shield wall', sort: -0.4, ss: 2 });
  B.place(shieldWall(10.1 - 1.98, 'R'), (1.98 + 10.1) / 2, -0.16, { name: 'shield wall', sort: -0.4, ss: 2 });
  B.place(riftEdge(-1), 0.98, -0.12, { name: 'rift edge', sort: -0.1 });
  B.place(riftEdge(1), 2.02, -0.12, { name: 'rift edge', sort: -0.1 });
  // shattered panels thrown onto the lane by the breach (lane tile 1,0, beside the guideway)
  B.place(debris(5), 1.13, 0.22, { name: 'debris', sort: 0.22 });
  B.place(debris(9), 1.88, 0.42, { name: 'debris', sort: 0.42 });
  // big crystal spires grown through the shield line (only their roots show at the top edge)
  B.place(spire(31, 1.6), 6.9, -0.38, { name: 'spire', sort: -0.38, ss: 2 });
  B.place(spire(37, 1.2), 4.1, -0.42, { name: 'spire', sort: -0.42, ss: 2 });

  // crystal clusters on the outer corners of the guideway's turns (lane tiles)
  const corners = [[1.19, 2.81], [8.81, 2.19], [8.81, 5.81], [1.19, 5.19], [1.19, 8.81], [8.81, 8.19], [8.81, 11.81], [4.19, 11.19]];
  corners.forEach(([x, y], i) => B.place(cluster(50 + i * 7, i % 3 === 0 ? 1.15 : 0.85), x, y, { name: 'crystal cluster', sort: y }));

  // ---- the three scenery plots ----
  // north-east: a habitat block of the arcology with hanging-garden terraces, and a greenhouse dome
  B.place(habitat(), 6.95, 0.55, { name: 'habitat', ss: 2, quality: 1, sort: 0.55 });
  B.place(greenhouse(), 9.5, 1.15, { name: 'greenhouse', ss: 2, quality: 1, sort: 1.15 });
  // south-west: a landing pad with a parked craft and cargo pods
  B.place(landingPad(), 1.0, 13.0, { name: 'landing pad', ss: 2, quality: 1, sort: 13.0 });
  // south-east: a grove of big crystal spires among rocks, with a relay mast
  B.place(crystalGrove(), 9.25, 13.2, { name: 'crystal grove', ss: 2, quality: 1, sort: 13.2 });

  // ---- bottom margin: the shield generator gate, perimeter wall, terraces, landing pad ----
  B.place(gate(), 4.5, 14.27, { name: 'gate', ss: 2, quality: 1, sort: 14.27 });
  B.place(terrace(2.3), 1.55, 14.2, { name: 'terrace', sort: 14.15 });
  B.place(terrace(1.8), 7.4, 14.2, { name: 'terrace', sort: 14.15 });
  for (const [x0, x1] of [[-0.1, 3.62], [5.38, 10.1]]) B.place(perimeterWall(x1 - x0), (x0 + x1) / 2, 14.4, { name: 'wall', sort: 14.4 });
}

// ---------------------------------------------------------------- scenery models

/** Shield wall segment, length L along board x: graphite plinth, ceramic posts, hex-framed glass panels. */
export function shieldWall(L, which) {
  const g = K.group(), part = K.group();
  const G = graph(), Gp = graphP(), Wp = whiteP(), W = white();
  const pane = K.glass(0x4f7684, { emissive: 0x1f4a55, emissiveIntensity: 0.35 });
  const H = 0.72;
  part.add(K.box(L, 0.08, 0.14, G, 0.012, 0, 0, 0));
  part.add(K.box(L, 0.025, 0.16, Wp, 0.008, 0, 0.08, 0));
  part.add(K.box(L - 0.02, H - 0.1, 0.02, pane, 0.004, 0, 0.1, 0));
  const n = Math.max(2, Math.round(L / 0.5));
  for (let i = 0; i <= n; i++) {
    const x = -L / 2 + i * L / n;
    if ((which === 'L' && i === n) || (which === 'R' && i === 0)) continue;
    part.add(K.box(0.07, H, 0.1, W, 0.016, x, 0.06, 0));
    part.add(K.box(0.074, 0.02, 0.104, K.glow(0x9fe0e6, 1.2), 0.004, x, 0.3, 0));
  }
  // hex frame lattice over the glass
  const R = 0.085, rows = 4, cols = Math.ceil(L / (R * 1.5)) + 1;
  for (let rr = 0; rr < rows; rr++) for (let cc = 0; cc < cols; cc++) {
    const x = -L / 2 + cc * R * 1.5 + 0.02, y = 0.18 + rr * R * 1.73 + (cc % 2) * R * 0.86;
    if (x > L / 2 - 0.04 || y > H - 0.05) continue;
    const h = new THREE.Mesh(new THREE.TorusGeometry(R * 0.98, 0.009, 4, 6), Gp);
    h.position.set(x, y, 0.014); part.add(h);
  }
  part.rotation.y = K.yawFor(0, 1);
  g.add(part);
  return g;
}

/** The torn end of the shield wall at the rift: a bent post, broken panes, a glowing torn edge. dir: -1 left side, +1 right. */
export function riftEdge(dir) {
  const g = K.group(), part = K.group();
  const W = white(), Gp = graphP(), shardM = K.glass(0x6f98a4, { emissive: 0x2a5a66, emissiveIntensity: 0.4 });
  part.add(K.box(0.12, 0.08, 0.14, graph(), 0.012, 0, 0, 0));
  const post = K.box(0.07, 0.5, 0.09, W, 0.016, 0, 0.05, 0); post.rotation.z = dir * 0.35; part.add(post);
  // torn panes jutting into the gap, the frame bent outward
  for (let i = 0; i < 6; i++) {
    const s = shard(0.14 + (i % 3) * 0.08, 0.05, shardM, 0.25 * ((i % 2) - 0.5), dir * (0.6 + i * 0.18), 60 + i + (dir > 0 ? 10 : 0));
    s.position.set(-dir * (0.02 + i * 0.012), 0.08 + i * 0.07, (i % 2) * 0.02); part.add(s);
  }
  part.add(K.rod([0, 0.08, 0.03], [dir * 0.16, 0.36, 0.05], 0.012, Gp));
  part.add(K.rod([dir * 0.16, 0.36, 0.05], [dir * 0.1, 0.55, 0.02], 0.01, Gp));
  for (let j = 0; j < 2; j++) part.add(arc([-dir * 0.02, 0.1 + j * 0.2, 0.03], [dir * 0.12, 0.3 + j * 0.25, 0.03], 0.008, K.glow(0xa8eef2, 1.6), (dir > 0 ? 3 : 4) + j * 9, 0.05, 6));
  part.rotation.y = K.yawFor(0, 1);
  g.add(part);
  return g;
}

/** Broken panes and a twisted frame piece lying beside the guideway. */
export function debris(seed) {
  const g = K.group(), R = K.rng(seed);
  const shardM = K.glass(0x6f98a4, { emissive: 0x2a5a66, emissiveIntensity: 0.3 }), Gp = graphP();
  for (let i = 0; i < 4; i++) {
    const a = R() * 6.28, d = R() * 0.07;
    const p = K.box(0.06 + R() * 0.04, 0.008, 0.05 + R() * 0.03, shardM, 0.002, Math.cos(a) * d, 0, Math.sin(a) * d);
    p.rotation.set((R() - 0.5) * 0.5, R() * 6, (R() - 0.5) * 0.5); g.add(p);
  }
  const f = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.008, 4, 6, 4), Gp); f.rotation.set(-1.4, 0, R() * 6); f.position.y = 0.01; g.add(f);
  return g;
}

/** A large faceted crystal spire (architecture): a tall main crystal with smaller ones at its foot. */
export function spire(seed, h) {
  const g = K.group(), R = K.rng(seed);
  const C = crys(0x8fc8c6, 0x5fd6cf, 0.22), C2 = crys(0xb4d4d8, 0x7fd8d0, 0.18);
  g.add(K.at(K.bcyl(0.16 * Math.min(1, h), 0.04, slate(), 0.01, 6), 0, 0, 0));
  const main = shard(h, 0.1 * Math.min(1.2, h * 0.9), C, 0.03, -0.04, seed); main.position.y = 0.02; g.add(main);
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + R() * 0.8, d = 0.08 * Math.min(1, h);
    const s = shard(h * (0.25 + R() * 0.2), 0.04 + R() * 0.02, i % 2 ? C : C2, Math.sin(a) * 0.4, -Math.cos(a) * 0.4, seed + i);
    s.position.set(Math.cos(a) * d, 0.02, Math.sin(a) * d); g.add(s);
  }
  return g;
}

/** A small cluster of crystals at a guideway corner, in a ceramic hex planter. */
export function cluster(seed, k = 1) {
  const g = K.group(), R = K.rng(seed);
  const C = crys(0x8fc8c6, 0x5fd6cf, 0.25);
  g.add(K.at(hexPrism(0.1, 0.035, whiteP(), 0.008), 0, 0, 0));
  g.add(K.at(hexPrism(0.08, 0.01, slate(), 0.003), 0, 0.03, 0));
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + R(), d = i === 0 ? 0 : 0.045;
    const s = shard((i === 0 ? 0.32 : 0.14 + R() * 0.08) * k, (i === 0 ? 0.035 : 0.022) * k, C, Math.sin(a) * (i ? 0.35 : 0.05), -Math.cos(a) * (i ? 0.35 : 0.05), seed + i);
    s.position.set(Math.cos(a) * d, 0.035, Math.sin(a) * d); g.add(s);
  }
  return g;
}

/** Hanging-garden terrace: stepped ceramic planters with plants spilling over the edges, length L along board x. */
export function terrace(L) {
  const g = K.group(), part = K.group();
  const W = white(), Wp = whiteP(), G = graph(), soil = K.surface('plain', 0x3a2e24, { rough: 1, grime: 0.2 });
  const leaf = K.foliage(0x3e5a2c, { c2: 0x6a8a3e }), leaf2 = K.foliage(0x4d6a30, { c2: 0x7f9a48 });
  // lower and upper tiers (the upper one behind)
  part.add(K.box(L, 0.1, 0.24, W, 0.016, 0, 0, 0));
  part.add(K.box(L - 0.04, 0.012, 0.2, soil, 0.004, 0, 0.1, 0));
  part.add(K.box(L * 0.7, 0.22, 0.12, ivory(), 0.016, -L * 0.1, 0, -0.07));
  part.add(K.box(L * 0.7 - 0.04, 0.012, 0.09, soil, 0.004, -L * 0.1, 0.22, -0.07));
  part.add(K.box(L + 0.01, 0.018, 0.025, G, 0.004, 0, 0.06, 0.11));
  const R = K.rng(17);
  for (let i = 0; i < 9; i++) {
    const x = -L / 2 + 0.08 + i * (L - 0.16) / 8;
    const b = new THREE.Mesh(K.lumpy(new THREE.SphereGeometry(1, 12, 8), 0.25, 2.5, i), i % 2 ? leaf : leaf2);
    b.scale.set(0.07 + R() * 0.03, 0.05 + R() * 0.02, 0.06); b.position.set(x, 0.11, 0.02 + R() * 0.04); part.add(b);
    // trailing vines down the front
    if (i % 2 === 0) part.add(K.taper([[x, 0.11, 0.1], [x + 0.01, 0.07, 0.125], [x - 0.01, 0.02, 0.13]], 0.016, 0.007, leaf, 6, 6));
  }
  for (let i = 0; i < 6; i++) {
    const x = -L * 0.1 - L * 0.35 + 0.08 + i * (L * 0.7 - 0.16) / 5;
    const b = new THREE.Mesh(K.lumpy(new THREE.SphereGeometry(1, 12, 8), 0.25, 2.5, i + 20), i % 2 ? leaf2 : leaf);
    b.scale.set(0.07, 0.07, 0.05); b.position.set(x, 0.23, -0.07); part.add(b);
    part.add(K.taper([[x, 0.23, -0.01], [x + 0.01, 0.17, 0.0], [x, 0.12, 0.005]], 0.015, 0.006, leaf2, 6, 6));
  }
  part.rotation.y = K.yawFor(0, 1);
  g.add(part);
  return g;
}

/** Landing pad for the south-west plot: an octagonal graphite pad with lit edge, a parked craft and
 *  a stack of cargo pods beside it. Fits the 2 x 2 tile plot. */
export function landingPad() {
  const g = K.group();
  const W = white(), Wp = whiteP(), G = graph(), Gp = graphP(), iv = ivory();
  const part = K.group(); part.rotation.y = K.yawFor(0, 1); g.add(part);
  part.add(K.bcyl(0.72, 0.04, G, 0.012, 8));
  part.add(K.at(K.torus(0.66, 0.012, K.paint(0xc9cdcf, { panels: 0 }), 8), 0, 0.042, 0).rotateY(Math.PI / 8));
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8; part.add(K.at(K.sphere(0.016, K.glow(0xffe0a0, 1.6)), Math.cos(a) * 0.7, 0.045, Math.sin(a) * 0.7)); }
  // the craft, nose to the board north-east
  const c = K.group(); c.position.set(0.05, 0.05, 0.05); c.rotation.y = 0.5; c.scale.setScalar(2.1); part.add(c);
  for (const s of [-1, 1]) c.add(K.box(0.03, 0.03, 0.2, Gp, 0.006, s * 0.06, -0.01, 0)); // skids
  const hull = K.profile([[-0.24, 0.02], [0.18, 0.02], [0.27, 0.06], [0.16, 0.11], [-0.1, 0.12], [-0.25, 0.08]], 0.15, W, 0.02);
  hull.rotation.y = Math.PI / 2; c.add(hull);
  const can = K.sphere(1, dglass(), 0.05, 0.11, 0, 16); can.scale.set(0.09, 0.035, 0.05); c.add(can);
  for (const s of [-1, 1]) {
    const e = K.barrel(0.035, 0.16, Wp, 14); e.rotation.y = -Math.PI / 2; e.position.set(-0.04, 0.06, s * 0.11); c.add(e);
    const n = K.barrel(0.028, 0.02, Gp, 14); n.rotation.y = -Math.PI / 2; n.position.set(-0.2, 0.06, s * 0.11); c.add(n);
    c.add(K.box(0.08, 0.012, 0.06, iv, 0.004, -0.06, 0.07, s * 0.07));
  }
  // cargo pods: rounded ceramic capsules with coloured bands, stacked at the pad's back corner
  const band = [K.paint(0x5f7f86, { panels: 0 }), K.paint(0x8a7a5a, { panels: 0 }), K.paint(0x5a6a50, { panels: 0 })];
  const pods = [[-0.48, 0, -0.3, 0.3], [-0.5, 0, -0.08, 0.2], [-0.26, 0, -0.52, 1.2], [-0.49, 0.11, -0.19, 0.25], [0.34, 0, -0.5, 0.0], [0.5, 0, -0.3, 0.6]];
  pods.forEach(([x, y, z, r], i) => {
    const p = K.group(); p.position.set(x, 0.04 + y, z); p.rotation.y = r; part.add(p);
    p.add(K.box(0.2, 0.11, 0.12, i % 2 ? iv : Wp, 0.04));
    p.add(K.box(0.04, 0.114, 0.124, band[i % 3], 0.01, 0.05, -0.002, 0));
  });
  return g;
}

/** North-east plot: a habitat block of the arcology, stepped terraces of white ceramic with gardens
 *  spilling over their edges, dark glass bands and a roof garden. Spans board x 5..9, y 0..1. */
export function habitat() {
  const g = K.group(), part = K.group();
  const W = white(), Wp = whiteP(), G = graph(), iv = ivory(), gl = dglass(0x24343c);
  const soil = K.surface('plain', 0x3a2e24, { rough: 1, grime: 0.2 });
  const leaf = K.foliage(0x3e5a2c, { c2: 0x6a8a3e }), leaf2 = K.foliage(0x4d6a30, { c2: 0x7f9a48 });
  const R = K.rng(23);
  const L = 3.7;
  // tiers: [width, depth, height, z offset]; the back tiers rise higher
  const tiers = [[L, 0.7, 0.2, 0.05], [L - 0.5, 0.5, 0.45, -0.05], [L - 1.4, 0.34, 0.75, -0.12]];
  tiers.forEach(([w, d, h, z], k) => {
    part.add(K.box(w, h, d, k === 1 ? iv : W, 0.025, 0, 0, z));
    part.add(K.box(w + 0.01, 0.06, d * 0.4, gl, 0.01, 0, h - 0.12, z + d / 2 - d * 0.2 + 0.006));
    part.add(K.box(w - 0.06, 0.012, 0.012, G, 0.003, 0, h - 0.04, z + d / 2 + 0.002));
    // planters along the front edge of each tier's roof, with foliage and trailing vines
    part.add(K.box(w - 0.05, 0.015, 0.1, soil, 0.004, 0, h, z + d / 2 - 0.07));
    const n = Math.round(w / 0.18);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + 0.1 + i * (w - 0.2) / (n - 1);
      const b = new THREE.Mesh(K.lumpy(new THREE.SphereGeometry(1, 10, 8), 0.25, 2.5, i + k * 30), (i + k) % 2 ? leaf : leaf2);
      b.scale.set(0.08 + R() * 0.03, 0.05 + R() * 0.03, 0.06); b.position.set(x, h + 0.02, z + d / 2 - 0.06); part.add(b);
      if ((i + k) % 3 === 0) part.add(K.taper([[x, h, z + d / 2 - 0.01], [x + 0.01, h - 0.08, z + d / 2 + 0.01], [x, h - 0.16, z + d / 2 + 0.012]], 0.018, 0.007, leaf, 6, 6));
    }
  });
  // roof garden trees on the top tier
  for (const x of [-0.6, 0.0, 0.6]) { const t = K.tree(60 + Math.round(x * 10), 0.5); t.position.set(x, 0.75, -0.14); part.add(t); }
  // a slim mast with a light
  part.add(K.cyl(0.012, 0.016, 0.4, K.steel(0xbfc4c8), 8, 1.0, 0.75, -0.15));
  part.add(K.at(K.sphere(0.018, K.glow(0xffe0a0, 2)), 1.0, 1.16, -0.15));
  part.rotation.y = K.yawFor(0, 1);
  g.add(part);
  return g;
}

/** North-east plot, column 9: a greenhouse dome of glass in a ceramic frame with trees inside. */
export function greenhouse() {
  const g = K.group();
  const W = white(), Wp = whiteP(), G = graph();
  g.add(K.bcyl(0.46, 0.06, W, 0.014, 12));
  // trees inside (glass is partly see-through only by its dark tint: keep them low inside the ribs)
  const glassM = K.glass(0x6f8f88, { rough: 0.1 });
  const dome = K.dome(0.42, glassM, 24, 0.5); dome.position.y = 0.06; dome.scale.y = 1.05; g.add(dome);
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.012, 6, 24, Math.PI), Wp);
    rib.rotation.y = i / 6 * Math.PI; rib.position.y = 0.06; rib.scale.y = 1.05; g.add(rib);
  }
  for (const y of [0.22, 0.37]) { const r = Math.sqrt(0.42 * 0.42 - (y / 1.05) * (y / 1.05)); g.add(K.at(K.torus(r, 0.01, Wp, 32), 0, 0.06 + y, 0)); }
  g.add(K.at(K.bcyl(0.06, 0.05, G, 0.01, 12), 0, 0.5, 0));
  g.add(K.at(K.sphere(0.016, K.glow(0xd8f0f0, 1.4)), 0, 0.56, 0));
  // a tree crown pressing against the glass on the sunny side, and a doorway
  const t = K.tree(77, 0.6); t.position.set(0.0, 0.06, 0.0); t.scale.setScalar(0.55); g.add(t);
  const door = K.box(0.14, 0.16, 0.08, Wp, 0.012); door.position.set(0.0, 0.06, 0.4); door.rotation.y = 0; g.add(door);
  g.add(K.box(0.09, 0.12, 0.012, dglass(), 0.003, 0, 0.07, 0.44));
  g.rotation.y = K.yawFor(0, 1);
  return g;
}

/** South-east plot: big faceted crystal spires grown up among rocks, and a slim relay mast. */
export function crystalGrove() {
  const g = K.group();
  const C = crys(0x86bfc0, 0x5fd6cf, 0.2), C2 = crys(0xa8cfd4, 0x7fd8d0, 0.16);
  // positions in board offsets from (9.25, 13.2); plot: (9,12) (8,13) (9,13)
  const add = (o, bx, by) => { K.atBoard(o, bx, by); g.add(o); };
  const rocks = K.rocks(19, 9, 0.45, 0.13); add(rocks, 0.05, 0.25);
  const big = [[0.25, -0.75, 1.15, 0.13, 3], [0.0, 0.1, 0.95, 0.12, 5], [-0.75, 0.35, 0.6, 0.09, 7], [0.45, 0.4, 0.55, 0.08, 9], [-0.4, 0.15, 0.4, 0.07, 11]];
  for (const [bx, by, h, r, sd] of big) {
    const sp = K.group();
    sp.add(shard(h, r, sd % 2 ? C : C2, 0.06 * (sd % 3 - 1), -0.08, sd));
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + sd; const s2 = shard(h * 0.35, r * 0.5, C, Math.sin(a) * 0.5, -Math.cos(a) * 0.5, sd + i); s2.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); sp.add(s2); }
    add(sp, bx, by);
  }
  // relay mast: a slender graphite pylon with a ceramic head
  const m = K.group();
  m.add(K.bcyl(0.06, 0.05, graph(), 0.01, 6));
  m.add(K.cyl(0.018, 0.028, 0.9, graphP(), 8, 0, 0.05, 0));
  m.add(K.at(K.box(0.1, 0.06, 0.06, whiteP(), 0.012), 0, 0.9, 0));
  m.add(K.at(K.sphere(0.016, K.glow(0xffe0a0, 2)), 0, 0.98, 0));
  for (const s of [-1, 1]) m.add(K.at(K.box(0.012, 0.16, 0.05, whiteP(), 0.003), s * 0.06, 0.75, 0));
  add(m, -0.55, -0.0);
  return g;
}

/** Low perimeter wall along the bottom edge: graphite base, ceramic coping, short hex glass panels. */
export function perimeterWall(L) {
  const g = K.group(), part = K.group();
  const G = graph(), Wp = whiteP(), W = white(), pane = K.glass(0x4f7684, { emissive: 0x1f4a55, emissiveIntensity: 0.3 });
  part.add(K.box(L, 0.12, 0.09, W, 0.012, 0, 0, 0));
  part.add(K.box(L + 0.01, 0.02, 0.1, G, 0.006, 0, 0.12, 0));
  part.add(K.box(L - 0.02, 0.1, 0.014, pane, 0.003, 0, 0.14, 0));
  const n = Math.max(2, Math.round(L / 0.45));
  for (let i = 0; i <= n; i++) {
    const x = -L / 2 + i * L / n;
    part.add(K.box(0.05, 0.25, 0.1, Wp, 0.01, x, 0, 0));
    part.add(K.at(K.sphere(0.012, K.glow(0x9fe0e6, 1.6)), x, 0.26, 0.0));
  }
  part.rotation.y = K.yawFor(0, 1);
  g.add(part);
  return g;
}

/** The defended gate: the arcology's shield generator built as a gate over the guideway, facing the camera.
 *  Two ceramic generator towers on graphite plinths, a lintel over the guideway, and on it the generator
 *  ring standing on edge with its crystal core; a teal shield band runs along the towers. */
export function gate() {
  const g = K.group(), part = K.group();
  const W = white(), Wp = whiteP(), G = graph(), Gp = graphP(), iv = ivory();
  const teal = K.glow(0x8fe6e0, 1.8), C = crys(0x9fd8d4, 0x6fe0d6, 0.5);
  for (const s of [-1, 1]) {
    const x = s * 0.56;
    const t = K.group(); t.position.x = x; part.add(t);
    t.add(K.box(0.42, 0.08, 0.36, G, 0.016, 0, 0, 0));
    // the housing: a chamfered ceramic block
    t.add(K.profile([[-0.16, 0], [0.16, 0], [0.16, 0.26], [0.1, 0.36], [-0.12, 0.36], [-0.16, 0.3]], 0.34, W, 0.02).translateY(0.08));
    t.add(K.box(0.345, 0.03, 0.2, iv, 0.008, 0, 0.44, -0.02));
    t.add(K.box(0.04, 0.2, 0.012, teal, 0.003, s * 0.08, 0.12, 0.165));
    t.add(K.box(0.12, 0.14, 0.012, dglass(), 0.004, -s * 0.06, 0.13, 0.163));
    t.add(K.at(K.vent(0.12, 0.06, 0.04, Wp, Gp), -s * 0.06, 0.29, 0.13));
    // tower rising from the housing, crowned by an emitter crystal
    t.add(K.at(K.lathe([[0, 0], [0.12, 0], [0.12, 0.03], [0.1, 0.2], [0.085, 0.3], [0.1, 0.32], [0, 0.32]], Wp, 8), 0, 0.46, -0.03));
    t.add(K.at(K.torus(0.106, 0.01, teal, 8), 0, 0.6, -0.03));
    t.add(K.at(K.bcyl(0.09, 0.04, Gp, 0.01, 8), 0, 0.78, -0.03));
    const cr = shard(0.2, 0.06, C, 0, 0, 7 + (s > 0 ? 1 : 0)); cr.position.set(0, 0.82, -0.03); t.add(cr);
    // kerb guard beside the guideway
    t.add(K.at(K.box(0.07, 0.09, 0.26, iv, 0.014), -s * 0.24, 0.0, 0.06));
  }
  // lintel over the guideway
  part.add(K.box(0.84, 0.12, 0.26, W, 0.022, 0, 0.44, -0.02));
  part.add(K.box(0.86, 0.025, 0.28, G, 0.008, 0, 0.43, -0.02));
  part.add(K.box(0.6, 0.016, 0.012, teal, 0.003, 0, 0.49, 0.112));
  // the generator ring on edge, its crystal core inside
  const ring = K.group(); ring.position.set(0, 0.76, -0.02); part.add(ring);
  const rg = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.055, 12, 40), W); ring.add(rg);
  const rg2 = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 8, 40), Gp); rg2.scale.z = 2.4; ring.add(rg2);
  const rg3 = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.008, 6, 40), teal); rg3.position.z = 0.03; ring.add(rg3);
  for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) ring.add(K.at(K.box(0.06, 0.06, 0.12, Gp, 0.012), Math.cos(a) * 0.2, Math.sin(a) * 0.2 - 0.03, -0.06));
  const core = shard(0.2, 0.06, C, 0, 0, 3); core.position.set(0, -0.1, 0); ring.add(core);
  ring.add(K.at(K.sphere(0.04, K.glow(0xbff4ee, 1.4)), 0, 0.0, 0.0));
  // ring stand on the lintel
  part.add(K.box(0.22, 0.06, 0.18, Gp, 0.012, 0, 0.56, -0.02));
  part.rotation.y = K.yawFor(0, 1);
  g.add(part);
  return g;
}
