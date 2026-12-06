// Greenwood in the Bronze Age, daylight: a dry, sunlit river-valley land. Ochre and sandy earth with
// sparse dry grass as the base; greener irrigated plots (basins with low bunds) fed by small ditches; a
// couple of harvested stubble fields; scrub; sun-baked cracked clay. About half the ground stays calm.
// The lane is a packed-earth road with pale limestone kerbs. A palisade and palms along the north edge,
// a rough stone gateway where the road enters (top-left), low mud-brick walls along the south edge and
// a temple pylon gateway with fire bowls where it leaves. Scenery plots: palm grove with a well and a
// water lift (NE), mud-brick farmstead with granaries (SW), sandstone quarry yard (SE).
import * as K from '../../kit/index.js';
import { dullBronze, timberDark, pot, amphora } from './lib.js';
import { palm, palmGrove, farmstead, quarryYard, scrub } from './scenery.js';
const { THREE } = K;
const { fbm2, noise2, hash2, smoothstep, mix, clamp } = K;

// sandy ochre earth: clearly warmer and lighter than every other age, low contrast
const SAND = { c: [[136, 110, 74], [149, 123, 84], [160, 135, 93]], blade: [178, 156, 110], dark: [112, 90, 62], dry: [164, 140, 98] };

const SANDROCK = { colors: [0x9a8668, 0x8e7a5e, 0xa48e6e, 0x86745a], moss: 0 };

// irrigated plots (green crops in basins) and harvested stubble fields, in board tiles
const FIELDS = [
  { x0: 2.12, y0: 3.14, x1: 4.96, y1: 4.86, kind: 'green', rows: 'x', seed: 1 },
  { x0: 6.12, y0: 6.12, x1: 9.92, y1: 7.88, kind: 'green', rows: 'y', seed: 2 },
  { x0: 0.08, y0: 9.12, x1: 2.92, y1: 10.88, kind: 'green', rows: 'y', seed: 3 },
  { x0: 5.12, y0: 12.12, x1: 7.9, y1: 13.92, kind: 'green', rows: 'x', seed: 4 },
  { x0: 2.12, y0: 0.1, x1: 4.92, y1: 1.88, kind: 'stubble', rows: 'y', seed: 5 },
  { x0: 5.1, y0: 9.12, x1: 7.9, y1: 9.95, kind: 'stubble', rows: 'x', seed: 6 },
];
// small ditches along the plots (polylines, tiles)
const DITCHES = [
  [[1.98, 3.06], [5.0, 3.06]], [[3.56, 3.06], [3.56, 4.9]],
  [[6.06, 6.0], [6.06, 7.94]], [[6.06, 7.0], [9.9, 7.0]],
  [[0.0, 9.06], [2.96, 9.06]], [[1.5, 9.06], [1.5, 10.9]],
  [[7.96, 12.06], [7.96, 13.98]], [[5.2, 13.0], [7.96, 13.0]],
  [[5.0, 0.96], [9.0, 0.96], [9.0, 1.98]],
];
// sun-baked cracked clay
const CRACKED = [
  { x: 6.5, y: 3.8, r: 0.55, ry: 0.4 }, { x: 0.45, y: 7.0, r: 0.35, ry: 0.55 }, { x: 4.6, y: 10.3, r: 0.55, ry: 0.42 },
  { x: 9.45, y: 10.2, r: 0.35, ry: 0.5 }, { x: 2.7, y: 12.7, r: 0.5, ry: 0.55 }, { x: 6.8, y: 1.45, r: 0.5, ry: 0.3 },
  { x: 3.4, y: 6.75, r: 0.45, ry: 0.35 }, { x: 0.5, y: 0.7, r: 0.3, ry: 0.5 },
];

function inField(x, y) {
  for (const f of FIELDS) {
    const cx = (f.x0 + f.x1) / 2, cy = (f.y0 + f.y1) / 2, a = (hash2(f.seed, 9) - 0.5) * 0.06;
    const u = cx + (x - cx) * Math.cos(a) + (y - cy) * Math.sin(a), v = cy - (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a);
    const wob = (fbm2(x * 1.1 + f.seed * 7, y * 1.1, 3) - 0.5) * 0.24;
    const e = Math.min(u - f.x0, f.x1 - u, v - f.y0, f.y1 - v) + wob;
    if (e > -0.08) return { f, e, u, v };
  }
  return null;
}
function segDist(px, py, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  const t = clamp(((px - a[0]) * dx + (py - a[1]) * dy) / L2);
  return Math.hypot(px - a[0] - dx * t, py - a[1] - dy * t);
}
function ditchDist(x, y) {
  let d = 9;
  for (const L of DITCHES) for (let i = 1; i < L.length; i++) {
    const a = L[i - 1], b = L[i];
    if (x < Math.min(a[0], b[0]) - 0.3 || x > Math.max(a[0], b[0]) + 0.3 || y < Math.min(a[1], b[1]) - 0.3 || y > Math.max(a[1], b[1]) + 0.3) continue;
    d = Math.min(d, segDist(x, y, a, b));
  }
  return d;
}
// Voronoi cells for the crack network: distance to the nearest border
function cellEdge(u, v) {
  const iu = Math.floor(u), iv = Math.floor(v);
  let d1 = 9, d2 = 9;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const px = iu + a + 0.5 + (hash2(iu + a, iv + b) - 0.5) * 0.8, py = iv + b + 0.5 + (hash2(iv + b + 31, iu + a) - 0.5) * 0.8;
    const d = Math.hypot(u - px, v - py);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return d2 - d1;
}
/** Distance field to the road line for the whole board: d (tiles), lateral sign, arc index. */
function roadField(line, W, H, ppt, reach) {
  const D = new Float32Array(W * H).fill(9), LAT = new Float32Array(W * H), I = new Int32Array(W * H);
  const { xs, ys } = line, n = xs.length, R = Math.ceil(reach * ppt);
  for (let i = 0; i < n; i++) {
    const cx = xs[i] * ppt, cy = (ys[i] + 0.5) * ppt;
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    let hx = xs[b] - xs[a], hy = ys[b] - ys[a]; const hl = Math.hypot(hx, hy) || 1; hx /= hl; hy /= hl;
    for (let py = Math.max(0, Math.floor(cy - R)); py <= Math.min(H - 1, Math.ceil(cy + R)); py++) {
      for (let px = Math.max(0, Math.floor(cx - R)); px <= Math.min(W - 1, Math.ceil(cx + R)); px++) {
        const tx = (px + 0.5) / ppt, ty = (py + 0.5) / ppt - 0.5;
        const d = Math.hypot(tx - xs[i], ty - ys[i]), k = py * W + px;
        if (d < D[k]) { D[k] = d; I[k] = i; LAT[k] = hx * (ty - ys[i]) - hy * (tx - xs[i]); }
      }
    }
  }
  return { D, LAT, I, step: line.step };
}

export default async function board(B) {
  const T = B.ground, W = B.W, H = B.H, PPT = B.PPT;
  T.base(SAND, { calm: 0.85, seed: 7, grain: 0.75 });

  // broad variation: reddish ochre and pale sandy zones; sparse dry grass in drifts
  T.fn((x, y, c, gx, gy) => {
    const red = smoothstep(0.5, 0.78, fbm2(x * 0.2 + 3, y * 0.2 + 7, 3)) * 0.4;
    const pale = smoothstep(0.55, 0.8, fbm2(x * 0.32 + 50, y * 0.32 - 9, 3)) * 0.35;
    const tR = [152, 112, 74], tP = [168, 146, 106];
    for (let i = 0; i < 3; i++) { c[i] = mix(c[i], tR[i] + (c[i] - 140) * 0.6, red); c[i] = mix(c[i], tP[i] + (c[i] - 140) * 0.6, pale); }
    const gz = smoothstep(0.48, 0.72, fbm2(x * 0.8 + 20, y * 0.8 - 3, 3));
    if (gz > 0) {
      const h = hash2(gx * 5 + 3, gy * 3 + 1), h2 = hash2(gx + 11, (gy >> 1) * 7);
      if (h > 0.84) { const t = gz * 0.65 * (h - 0.84) / 0.16 + gz * 0.2; c[0] = mix(c[0], 186, t); c[1] = mix(c[1], 168, t); c[2] = mix(c[2], 118, t); } // straw blades
      else if (h < 0.1 && h2 > 0.4) { const t = gz * 0.5; c[0] = mix(c[0], 112, t); c[1] = mix(c[1], 110, t); c[2] = mix(c[2], 70, t); } // grey-green tufts
    }
  });

  // irrigated basins and stubble fields (gently warped edges, irregular basins, low contrast)
  T.fn((x, y, c, gx, gy) => {
    const hit = inField(x, y);
    if (!hit) return;
    const { f, e, u, v } = hit;
    const w = smoothstep(-0.08, 0.1, e);
    const fine = hash2(gx, gy) - 0.5, n = fbm2(x * 1.3 + f.seed * 9, y * 1.3, 3);
    const along = f.rows === 'x' ? v : u;
    const rows = 0.5 + 0.5 * Math.sin(along * Math.PI * 2 / 0.12 + (fbm2(x * 2, y * 2, 2) - 0.5) * 2);
    let tgt;
    if (f.kind === 'green') {
      const wu = (u - f.x0) / 0.66 + (fbm2(x * 1.7 + 3, y * 1.7, 2) - 0.5) * 0.5, wv = (v - f.y0) / 0.56 + (fbm2(x * 1.7, y * 1.7 + 8, 2) - 0.5) * 0.5;
      const bid = hash2(Math.floor(wu) + f.seed * 13, Math.floor(wv) + 3);
      const soil = bid < 0.18 ? [108, 92, 64] : [126, 106, 74]; // a few freshly flooded basins
      const lush = clamp((bid < 0.18 ? 0.15 : 0.5 + bid * 0.4) + (n - 0.5) * 0.5);
      const crop = [94, 104, 60];
      const k = clamp(lush * (0.7 + rows * 0.3));
      tgt = [mix(soil[0], crop[0], k) + fine * 14, mix(soil[1], crop[1], k) + fine * 14, mix(soil[2], crop[2], k) + fine * 10];
      const fu = wu - Math.floor(wu), fv = wv - Math.floor(wv);
      const bund = Math.max(smoothstep(0.06, 0.0, Math.min(fu, 1 - fu)), smoothstep(0.07, 0.0, Math.min(fv, 1 - fv))) * 0.45;
      tgt = [mix(tgt[0], 146 + fine * 12, bund), mix(tgt[1], 126 + fine * 12, bund), mix(tgt[2], 88 + fine * 10, bund)];
    } else {
      tgt = [158 + rows * 8 + fine * 18 + (n - 0.5) * 14, 138 + rows * 7 + fine * 16 + (n - 0.5) * 12, 94 + rows * 5 + fine * 12];
    }
    const rim = smoothstep(0.06, 0.0, Math.abs(e - 0.03)) * 0.4;
    tgt = [mix(tgt[0], 150, rim), mix(tgt[1], 128, rim), mix(tgt[2], 90, rim)];
    for (let i = 0; i < 3; i++) c[i] = mix(c[i], tgt[i], w * 0.88);
  });

  // ditches: a thread of water, damp dark banks, a green fringe with reeds
  T.fn((x, y, c, gx, gy) => {
    const d = ditchDist(x + (fbm2(x * 2.2, y * 2.2 + 3, 3) - 0.5) * 0.1, y + (fbm2(x * 2.2 + 6, y * 2.2, 3) - 0.5) * 0.1) + (noise2(gx * 0.12, gy * 0.12) - 0.5) * 0.012;
    if (d > 0.2) return;
    const sp = hash2(gx * 3, gy + 17);
    const fringe = smoothstep(0.2, 0.05, d) * (0.35 + 0.45 * noise2(gx * 0.15 + 4, gy * 0.15));
    c[0] = mix(c[0], 104, fringe); c[1] = mix(c[1], 112, fringe); c[2] = mix(c[2], 64, fringe);
    if (sp > 0.82 && d < 0.13) { const t = 0.6 * smoothstep(0.13, 0.05, d); c[0] = mix(c[0], 74, t); c[1] = mix(c[1], 90, t); c[2] = mix(c[2], 46, t); }
    const damp = smoothstep(0.065, 0.03, d);
    c[0] = mix(c[0], 92, damp); c[1] = mix(c[1], 80, damp); c[2] = mix(c[2], 58, damp);
    const water = smoothstep(0.03, 0.018, d);
    const hl = sp > 0.93 ? 30 : 0;
    c[0] = mix(c[0], 84 + hl, water); c[1] = mix(c[1], 98 + hl, water); c[2] = mix(c[2], 90 + hl, water);
  });

  // sun-baked cracked clay: pale plates with a dark crack network, frayed edges
  T.fn((x, y, c, gx, gy) => {
    let w = 0;
    for (const p of CRACKED) {
      const dd = Math.hypot((x - p.x) / p.r, (y - p.y) / p.ry) + (fbm2(x * 2.4 + 70, y * 2.4 + 5, 3) - 0.5) * 0.7;
      w = Math.max(w, smoothstep(1.0, 0.55, dd));
    }
    if (w <= 0) return;
    const fine = hash2(gx, gy) - 0.5;
    const plate = [170 + fine * 12, 150 + fine * 11, 110 + fine * 9];
    for (let i = 0; i < 3; i++) c[i] = mix(c[i], plate[i], w * 0.75);
    const ce = cellEdge(x * 9 + 0.3, y * 9 + 0.7);
    const crack = smoothstep(0.07, 0.025, ce) * w;
    c[0] = mix(c[0], 104, crack * 0.75); c[1] = mix(c[1], 86, crack * 0.75); c[2] = mix(c[2], 62, crack * 0.75);
  });

  // the road: packed earth, two cart ruts, pale limestone kerbs that cast a short shadow; dusty verges
  const P = B.path, xs = [1.5, ...Array.from(P.px), 4.5], ys = [-1.8, ...Array.from(P.py), 15.2];
  const line = K.toLine({ xs, ys });
  const RF = roadField(line, W, H, PPT, 0.62);
  const hw0 = 0.31;
  T.fn((x, y, c, gx, gy) => {
    const k = (gy + Math.round(0.5 * PPT)) * W + gx; if (k < 0 || k >= W * H) return;
    const d0 = RF.D[k]; if (d0 > 0.62) return;
    const lat = RF.LAT[k], s = RF.I[k] * RF.step, al = Math.abs(lat);
    const en = fbm2(x * 1.6 + 70, y * 1.6 + 5, 4), sp = hash2(gx, gy), fine = sp - 0.5;
    const hw = hw0 + (noise2(RF.I[k] * 0.11, lat > 0 ? 3 : 9) - 0.5) * 0.02;
    // dusty verge: lighter trodden earth fraying into the ground
    const verge = smoothstep(hw + 0.3, hw + 0.04, d0 + (en - 0.5) * 0.22);
    if (verge > 0) { const keep = hash2(gx >> 1, (gy >> 1) + 5) > 0.55 ? 0.4 * (1 - verge) : 0; const t = verge * 0.7 * (1 - keep); c[0] = mix(c[0], 164 + fine * 16, t); c[1] = mix(c[1], 142 + fine * 14, t); c[2] = mix(c[2], 102 + fine * 12, t); }
    // kerb shadow outside the kerb on the side away from the sun (south-east)
    const nx = (x - line.xs[RF.I[k]]) / (d0 || 1), ny = (y - line.ys[RF.I[k]]) / (d0 || 1);
    const toSE = (nx + ny) * 0.7071;
    if (d0 > hw && d0 < hw + 0.05 && toSE > 0) { const t = smoothstep(hw + 0.05, hw + 0.01, d0) * toSE * 0.35; for (let i = 0; i < 3; i++) c[i] *= 1 - t; }
    if (d0 < hw + 0.01) {
      const ruts = Math.exp(-Math.pow((al - hw * 0.45) / 0.05, 2));
      const st = fbm2(x * 4 + 300, y * 4, 3);
      let r = 136 + (st - 0.5) * 14 + fine * 16 - ruts * 16, g = 111 + (st - 0.5) * 12 + fine * 14 - ruts * 14, b = 78 + (st - 0.5) * 9 + fine * 11 - ruts * 10;
      if (sp > 0.96) { r += 20; g += 18; b += 14; } // grit
      // kerb shadow inside the road where the kerb is on the sun side (north-west)
      if (toSE < 0 && d0 > hw - 0.08) { const t = smoothstep(hw - 0.08, hw - 0.04, d0) * -toSE * 0.3; r *= 1 - t; g *= 1 - t; b *= 1 - t; }
      // kerb stones: pale limestone blocks with dark joints, lit on the top
      const kb = smoothstep(0.03, 0.016, Math.abs(d0 - hw + 0.018));
      if (kb > 0) {
        const bi = Math.floor(s * 7.5), joint = (s * 7.5) % 1 < 0.1 ? 1 : 0;
        const kc = 166 + (hash2(bi, lat > 0 ? 1 : 2) - 0.5) * 26 + fine * 12;
        let kr = kc, kg = kc * 0.95, kbb = kc * 0.84;
        if (joint) { kr *= 0.62; kg *= 0.62; kbb *= 0.62; }
        r = mix(r, kr, kb); g = mix(g, kg, kb); b = mix(b, kbb, kb);
      }
      const t = smoothstep(hw + 0.012, hw - 0.004, d0);
      c[0] = mix(c[0], r, t); c[1] = mix(c[1], g, t); c[2] = mix(c[2], b, t);
    }
  });
  // trodden ground at both ends of the road and under the walls
  T.patches([
    { x: 1.5, y: -0.25, r: 1.0, ry: 0.35, kind: 'own', colors: [[150, 128, 92], [166, 144, 104]], strength: 0.6 },
    { x: 4.5, y: 14.35, r: 1.4, ry: 0.3, kind: 'own', colors: [[150, 128, 92], [166, 144, 104]], strength: 0.6 },
  ]);

  // ground of the three scenery plots
  // NE: dark irrigated earth under the palms with green underplanting
  T.fn((x, y, c, gx, gy) => {
    const inNE = (x > 5 && y < 1) || (x > 9 && y < 2);
    const soft = smoothstep(-0.15, 0.12, Math.min(x - 5.0, 1.0 - y + (x > 9 ? 1 : 0)) + (fbm2(x * 2.5, y * 2.5 + 1, 3) - 0.5) * 0.25);
    if (!inNE && soft <= 0) return;
    const fine = hash2(gx, gy) - 0.5, n = fbm2(x * 2 + 4, y * 2, 3);
    const green = smoothstep(0.42, 0.62, n);
    const tgt = [mix(112, 90, green) + fine * 16, mix(96, 102, green) + fine * 16, mix(66, 56, green) + fine * 12];
    const w = soft * 0.8;
    for (let i = 0; i < 3; i++) c[i] = mix(c[i], tgt[i], w);
  }, 4.8, -0.5, 10, 2.2);
  T.patches([
    { x: 1.0, y: 13.0, r: 1.05, ry: 1.0, kind: 'own', colors: [[156, 134, 98], [172, 150, 110]], strength: 0.85 }, // SW: swept yard
    { x: 9.15, y: 13.15, r: 0.95, ry: 0.9, kind: 'own', colors: [[150, 134, 106], [174, 156, 124]], strength: 0.85 }, // SE: stone chippings
    { x: 9.4, y: 12.5, r: 0.5, ry: 0.45, kind: 'gravel', strength: 0.4 },
  ]);

  // scrub: small dark bushes painted flat with a soft shadow to the south-east
  {
    const r = K.rng(77), spots = [];
    let tries = 0;
    while (spots.length < 70 && tries++ < 2000) {
      const x = 0.05 + r() * 9.9, y = -0.3 + r() * 14.6;
      const k = Math.floor((y + 0.5) * PPT) * W + Math.floor(x * PPT);
      if (RF.D[k] < 0.5) continue;
      if (inField(x, y)) continue;
      if ((x > 5 && y < 1) || (x > 9 && y < 2) || (x < 2 && y > 12) || (x > 8 && y > 12)) continue;
      const n = 1 + Math.floor(r() * 3);
      for (let j = 0; j < n; j++) spots.push([x + (r() - 0.5) * 0.18, y + (r() - 0.5) * 0.14, 0.035 + r() * 0.035]);
    }
    for (const [sx, sy, sr] of spots) {
      T.fn((x, y, c, gx, gy) => {
        const lump = (noise2(gx * 0.5 + sx * 9, gy * 0.5 + sy * 9) - 0.5) * 0.4;
        const dsh = Math.hypot(x - sx - sr * 0.55, y - sy - sr * 0.5) / sr + lump;
        const sh = smoothstep(1.15, 0.6, dsh) * 0.3;
        for (let i = 0; i < 3; i++) c[i] *= 1 - sh;
        const db = Math.hypot(x - sx, y - sy) / sr + lump;
        const t = smoothstep(1.0, 0.75, db);
        if (t <= 0) return;
        const lit = clamp(0.5 - ((x - sx) + (y - sy)) / sr * 0.6), fine = hash2(gx, gy) - 0.5;
        c[0] = mix(c[0], 76 + lit * 34 + fine * 14, t); c[1] = mix(c[1], 80 + lit * 30 + fine * 14, t); c[2] = mix(c[2], 46 + lit * 18 + fine * 10, t);
      }, sx - sr * 2, sy - sr * 2, sx + sr * 2.5, sy + sr * 2.5);
    }
  }
  T.darken([[-0.3, -0.12], [10.3, -0.12]], 0.1, 0.2);

  // ---- north edge: palisade with a rough stone gateway where the road comes in; palms behind ----
  [[0.35, -0.3, 0.95], [3.3, -0.32, 1.0], [4.4, -0.26, 0.85]].forEach(([x, y, h], i) => B.place(palm(400 + i * 7, h), x, y, { name: 'palm', sort: y - 0.05, shadow: 0.5 }));
  for (const [x0, x1] of [[-0.2, 0.92], [2.08, 10.2]]) B.place(palisade(x1 - x0, Math.round(x0 * 10) + 5), (x0 + x1) / 2, -0.3, { name: 'palisade', sort: -0.3 });
  B.place(stoneGate(), 1.5, 0.12, { name: 'stone gateway', ss: 2, quality: 1, sort: 0.12 });

  // ---- corner dressing: pots, stones and scrub on the free outer corner of each turn (lane tiles) ----
  const WP = [[1, -1.3], [1, 2], [8, 2], [8, 5], [1, 5], [1, 8], [8, 8], [8, 11], [4, 11], [4, 14.3]];
  for (let i = 1; i < WP.length - 1; i++) {
    const [c, r] = WP[i];
    const d1 = [Math.sign(WP[i][0] - WP[i - 1][0]), Math.sign(WP[i][1] - WP[i - 1][1])], d2 = [Math.sign(WP[i + 1][0] - c), Math.sign(WP[i + 1][1] - r)];
    const ox = d1[0] - d2[0], oy = d1[1] - d2[1];
    const x = c + 0.5 + ox * 0.36, y = r + 0.5 + oy * 0.36;
    const m = i % 3 === 0 ? scrub(60 + i, 0.8) : i % 3 === 1 ? potGroup(i) : K.rocks(30 + i, 3, 0.04, 0.035, SANDROCK);
    B.place(m, x, y, { name: 'corner dressing', sort: y });
  }
  B.place(potGroup(21), 1.86, 0.8, { name: 'pots', sort: 0.8 });

  // ---- scenery plots (never buildable, filled in every age) ----
  // each standing thing is its own model at its real ground position (the game y-sorts plot scenery against towers)
  for (const [fn, ax, ay, name] of [[palmGrove, 7.5, 0.5, 'NE palm grove'], [farmstead, 1.0, 13.0, 'SW farmstead'], [quarryYard, 9.0, 13.0, 'SE quarry yard']]) {
    fn().forEach(({ model, bx, by }, i) => B.place(model, ax + bx, ay + by, { name: `${name} ${i}`, ss: 2, quality: 1, shadow: 0.75 }));
  }

  // ---- south edge: the temple pylon gateway and mud-brick walls ----
  B.place(pylon(), 4.5, 14.28, { name: 'gate', ss: 2, quality: 1, sort: 14.28 });
  for (const [x0, x1] of [[-0.1, 3.42], [5.58, 10.1]]) B.place(mudWall(x1 - x0), (x0 + x1) / 2, 14.36, { name: 'wall', sort: 14.36 });
  [[2.4, 14.1], [7.0, 14.1]].forEach(([x, y], i) => B.place(i % 2 ? potGroup(10 + i) : scrub(40 + i, 1.1), x, y, { name: 'margin', sort: y }));

  // flat stones lying in the fields (allowed on tiles)
  [[7.3, 3.6, 0.12], [0.5, 6.5, 0.1], [9.4, 9.6, 0.12], [3.6, 12.4, 0.1]].forEach(([x, y, s], i) => B.place(K.outcrop(80 + i, s, SANDROCK), x, y, { flat: true, name: 'outcrop', sort: y - 1 }));
}

/** Clay pots and an amphora in a small group. */
function potGroup(seed) {
  const r = K.rng(seed), g = K.group();
  const mats = [K.terracotta(0xa0603c), K.terracotta(0x8e6a48, { c2: 0x6a4a30 }), K.terracotta(0x946048)];
  const n = 2 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const m = mats[Math.floor(r() * mats.length)];
    const p = i === 0 && r() > 0.4 ? amphora(m, 0.9) : pot(m, 0.8 + r() * 0.4);
    p.position.set((r() - 0.5) * 0.12, 0, (r() - 0.5) * 0.1); p.rotation.y = r() * 6; g.add(p);
  }
  return g;
}

/** A palisade of sharpened logs along board x, length L tiles. */
export function palisade(L, seed = 1) {
  const r = K.rng(seed), part = K.group();
  const n = Math.round(L / 0.075);
  const bk = K.bark(0x5a4836), end = K.wood(0x8a7050);
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + (i + 0.5) * L / n, h = 0.3 + r() * 0.06, rr = 0.032 + r() * 0.006;
    const log = K.group();
    log.add(K.cyl(rr, rr * 1.05, h, bk, 8, 0, 0, 0));
    log.add(K.cyl(0.0, rr, 0.06, end, 8, 0, h, 0));
    log.position.set(x, 0, (r() - 0.5) * 0.015); log.rotation.z = (r() - 0.5) * 0.06;
    part.add(log);
  }
  for (const y of [0.1, 0.22]) part.add(K.box(L, 0.03, 0.02, timberDark(), 0.006, 0, y, 0.04));
  part.rotation.y = K.yawFor(0, 1);
  return K.group(part);
}

/** Rough stone gateway: two piers of stacked rough blocks with a lintel slab, the road passing under. */
export function stoneGate() {
  const g = K.group(), part = K.group();
  const st = (c) => K.stone(c, { c2: 0x5a6038 });
  const cols = [0x746c5e, 0x686254, 0x7a7264];
  for (const s of [-1, 1]) {
    let y = 0;
    for (let k = 0; k < 4; k++) {
      const h = 0.13 + (k % 2) * 0.03, w = 0.17 - k * 0.01;
      const b = K.box(w, h, 0.22 - k * 0.01, st(cols[(k + (s > 0 ? 1 : 0)) % 3]), 0.03, s * 0.38 + (k % 2 ? 0.008 : -0.004) * s, y, 0);
      b.geometry = K.lumpy(b.geometry, 0.012, 14, k * 7 + s);
      b.rotation.y = (k % 2 ? 0.08 : -0.06);
      part.add(b); y += h;
    }
  }
  const lin = K.box(1.04, 0.13, 0.26, st(0x70695c), 0.035, 0, 0.6, 0);
  lin.geometry = K.lumpy(lin.geometry, 0.014, 10, 3);
  part.add(lin);
  // a capstone and two torches in brackets
  part.add(K.box(0.3, 0.07, 0.18, st(0x7a7264), 0.025, 0.1, 0.73, 0));
  for (const s of [-1, 1]) {
    part.add(K.rod([s * 0.3, 0.3, 0.1], [s * 0.3, 0.46, 0.15], 0.012, timberDark(), 6));
    part.add(K.at(K.sphere(0.03, K.glow(0xffb050, 2.0)), s * 0.3, 0.49, 0.155));
  }
  part.rotation.y = K.yawFor(0, 1);
  g.add(part);
  return g;
}

/** Low mud-brick wall with a plastered coping, length L along board x. */
export function mudWall(L) {
  const g = K.group(), part = K.group();
  const mb = K.mudBrick(0x86705a), cap = K.plaster(0x8a765c, { c2: 0x6e5c46 });
  part.add(K.box(L, 0.2, 0.12, mb, 0.012, 0, 0, 0));
  part.add(K.box(L + 0.01, 0.03, 0.14, cap, 0.008, 0, 0.2, 0));
  const n = Math.max(2, Math.round(L / 0.6));
  for (let i = 0; i <= n; i++) part.add(K.box(0.1, 0.25, 0.15, mb, 0.012, -L / 2 + i * L / n, 0, 0));
  part.rotation.y = K.yawFor(0, 1);
  g.add(part);
  return g;
}

/** The defended gate: a temple pylon gateway facing the camera, two battered towers with a lintel and fire bowls. */
export function pylon() {
  const g = K.group(), part = K.group();
  const plas = K.plaster(0x9a8a6c, { c2: 0x7a684c, size: 0.12 }), mb = K.mudBrick(0xa08a68), dk = K.plaster(0x6e5e46, { c2: 0x54462f });
  const band = K.cloth(0x2f5f8a, { side: THREE.FrontSide }), white = K.cloth(0xd8d4c8, { side: THREE.FrontSide });
  for (const s of [-1, 1]) {
    // a battered (tapering) tower: wide at the foot, narrower at the top
    const tw = K.group(); tw.position.x = s * 0.5; part.add(tw);
    const geo = new THREE.CylinderGeometry(0.2, 0.27, 0.62, 4, 1); geo.rotateY(Math.PI / 4); geo.scale(1.0, 1, 0.75); geo.translate(0, 0.31, 0);
    tw.add(new THREE.Mesh(geo, plas));
    tw.add(K.box(0.3, 0.06, 0.24, dk, 0.012, 0, 0.6, 0)); // cornice
    tw.add(K.box(0.34, 0.03, 0.27, plas, 0.01, 0, 0.66, 0));
    // painted bands on the face (plain, no emblems)
    tw.add(K.box(0.3, 0.035, 0.01, band, 0.003, 0, 0.47, 0.155));
    tw.add(K.box(0.32, 0.02, 0.01, white, 0.003, 0, 0.43, 0.165));
    tw.add(K.box(0.06, 0.24, 0.012, dk, 0.004, 0, 0.12, 0.175)); // recessed slot
    // mast with a white pennant on the outer side
    tw.add(K.cyl(0.01, 0.012, 0.5, timberDark(), 6, s * 0.13, 0.4, 0.12));
    const fl = K.flag(0.16, 0.06, K.cloth(0xdcdcd4), 0.3, 0.01); fl.position.set(s * 0.13, 0.86, 0.12); fl.rotation.y = s > 0 ? 0 : Math.PI; tw.add(fl);
  }
  // the lintel over the road
  part.add(K.box(0.76, 0.14, 0.2, plas, 0.015, 0, 0.42, 0));
  part.add(K.box(0.8, 0.04, 0.22, dk, 0.008, 0, 0.56, 0));
  part.add(K.box(0.7, 0.03, 0.01, band, 0.003, 0, 0.47, 0.101));
  part.add(K.at(K.cyl(0.05, 0.05, 0.012, dullBronze(), 20), 0, 0.49, 0.105));
  part.children[part.children.length - 1].rotation.x = Math.PI / 2;
  // open gate leaves (timber, bronze studs) folded back inside the passage
  for (const s of [-1, 1]) {
    const lf = K.box(0.03, 0.38, 0.22, K.planks(0x5e4630, { axis: 'y', size: 0.05 }), 0.006, s * 0.28, 0.0, -0.08); part.add(lf);
  }
  // fire bowls on stands in front of each tower
  for (const s of [-1, 1]) {
    const x = s * 0.8, z = 0.02;
    part.add(K.at(K.cyl(0.04, 0.06, 0.2, K.mudBrick(0x7a6650), 10), x, 0, z));
    part.add(K.at(K.lathe([[0, 0], [0.04, 0], [0.085, 0.05], [0.09, 0.065], [0.08, 0.065], [0.06, 0.03], [0, 0.03]], dullBronze(), 18), x, 0.2, z));
    part.add(K.at(K.sphere(0.065, K.glow(0xff8a2a, 2.6)), x, 0.26, z));
    part.children[part.children.length - 1].scale.set(1, 0.5, 1);
    part.add(K.at(K.cyl(0.0, 0.06, 0.17, K.glow(0xffc060, 2.4), 10), x, 0.25, z));
    part.add(K.at(K.cyl(0.0, 0.03, 0.1, K.glow(0xfff0b0, 2.6), 8), x + 0.02, 0.33, z));
  }
  part.scale.setScalar(1.15);
  part.rotation.y = K.yawFor(0, 1);
  g.add(part);
  return g;
}

