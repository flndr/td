// Greenwood in the Medieval Age, daylight: meadow and strip fields, a cobbled road with a central
// drain along the lane, the town wall with its gate along the top-left edge (the entrance),
// thatched cottages and fruit trees along the top edge, a well, hay carts and a market stall in the
// outer corners of the road's bends, and the castle gatehouse with banners facing the camera at the
// bottom (the defended gate), flanked by a low curtain wall.
import * as K from '../../kit/index.js';
import * as L from './lib.js';
const { THREE, clamp, smoothstep, fbm2, hash2, mix } = K;

const ROAD_W = 0.66;

// ---- ground helpers ----
/** Strip fields in a soft-edged rectangle bordered by a painted hedgerow; strips run along x (dir 'x') or y.
 *  Crops: ripe wheat, barley, green pasture, young green crop, brown fallow, ploughed earth. */
const CROPS = [
  { c: [122, 102, 54], rows: 0.1, speck: 0.18 },  // ripe wheat
  { c: [62, 80, 42], rows: 0.0, speck: 0.08 },    // pasture
  { c: [80, 63, 45], rows: 0.24, speck: 0.06 },   // ploughed
  { c: [106, 98, 60], rows: 0.1, speck: 0.16 },   // barley
  { c: [90, 76, 54], rows: 0.06, speck: 0.12 },   // fallow
  { c: [72, 88, 46], rows: 0.16, speck: 0.08 },   // young crop
];
function stripFields(T, x0, y0, x1, y1, dir, seed, w = 0.34, order = null) {
  T.fn((x, y, c, gx, gy) => {
    const en = (fbm2(x * 1.6 + seed, y * 1.6, 3) - 0.5) * 0.08;
    const inset = Math.min(x - x0, x1 - x, y - y0, y1 - y) + en;
    if (inset < -0.06) return;
    const gr = (hash2(gx, gy) - 0.5);
    // hedgerow: a dark, knobbly band along the field's border
    const hb = smoothstep(-0.06, -0.02, inset) * smoothstep(0.07, 0.03, inset);
    const u = dir === 'x' ? y - y0 : x - x0, v = dir === 'x' ? x : y;
    const ww = w * (0.85 + 0.3 * hash2(seed, 5));
    const k = Math.floor(u / ww), f = u / ww - k;
    const C = CROPS[order ? order[((k % order.length) + order.length) % order.length] : Math.floor(hash2(k + seed * 7, 3) * CROPS.length)];
    const rows = 1 - C.rows * (0.5 + 0.5 * Math.sin((u * 2 * Math.PI) / 0.05 + hash2(k, 9) * 6));
    const tone = 0.93 + 0.12 * fbm2(v * 0.9 + k * 3.1, k * 1.7, 3);
    const balk = smoothstep(0.035, 0.0, Math.min(f, 1 - f) * ww); // grassy balk between strips
    let r = C.c[0] * rows * tone + gr * 40 * C.speck * 3, g = C.c[1] * rows * tone + gr * 38 * C.speck * 3, b = C.c[2] * rows * tone + gr * 26 * C.speck * 3;
    r = mix(r, 66, balk * 0.8); g = mix(g, 78, balk * 0.8); b = mix(b, 44, balk * 0.8);
    const inside = smoothstep(0.03, 0.08, inset) * 0.9;
    c[0] = mix(c[0], r, inside); c[1] = mix(c[1], g, inside); c[2] = mix(c[2], b, inside);
    if (hb > 0) {
      const knob = K.noise2(gx * 0.35, gy * 0.35);
      const lit = (hash2(gx >> 1, gy >> 1) - 0.5) * 14 + (knob - 0.5) * 26;
      c[0] = mix(c[0], 30 + lit, hb * 0.9); c[1] = mix(c[1], 42 + lit, hb * 0.9); c[2] = mix(c[2], 24 + lit * 0.6, hb * 0.9);
    }
  }, x0 - 0.2, y0 - 0.2, x1 + 0.2, y1 + 0.2);
}

export default async function board(B) {
  const T = B.ground;
  T.base('grass', { calm: 0.75 });
  T.fn((x, y, c) => { const t = 0.2 * fbm2(x * 0.5 + 9, y * 0.5, 3); c[0] = mix(c[0], 74, t); c[1] = mix(c[1], 78, t); c[2] = mix(c[2], 46, t); });
  // strip fields between the lane's runs
  // farmland: strip fields between the lane's runs, hedgerows round each block; the rest stays meadow
  stripFields(T, 2.12, 3.08, 7.88, 4.92, 'x', 3, 0.36, [0, 2, 1, 3, 4]);
  stripFields(T, 2.12, 9.08, 7.88, 10.92, 'x', 17, 0.4, [3, 5, 0, 2, 1]);
  stripFields(T, 2.08, 12.08, 3.92, 13.92, 'y', 11, 0.36, [0, 4, 5, 2, 3]);
  stripFields(T, 2.08, 0.06, 4.92, 1.94, 'y', 23, 0.4, [5, 0, 2, 3, 0, 4, 1]);
  stripFields(T, 5.06, 1.08, 8.92, 1.94, 'x', 29, 0.42, [2, 5]);
  // the common by the castle: grazed, trodden, worn paths to the gate
  T.patches([
    { x: 6.4, y: 13.1, r: 1.3, ry: 0.75, kind: 'earth', strength: 0.4 },
    { x: 5.6, y: 13.6, r: 0.5, ry: 0.35, kind: 'mud', strength: 0.5 },
    { x: 7.2, y: 12.6, r: 0.45, ry: 0.3, kind: 'earth', strength: 0.55 },
  ]);
  T.road([[8.0, 12.4], [6.8, 12.9], [5.6, 13.5], [5.0, 13.8]], { kind: 'trail', width: 0.1 });

  T.patches([
    { x: 9.4, y: 4.0, r: 0.4, ry: 0.3, kind: 'earth', strength: 0.5 },
    { x: 0.5, y: 10.4, r: 0.35, kind: 'moss', strength: 0.6 },
    { x: 5.0, y: 6.9, r: 0.6, ry: 0.35, kind: 'moss', strength: 0.45 },
    { x: 9.3, y: 13.0, r: 0.45, kind: 'earth', strength: 0.5 },
    { x: 0.45, y: 1.4, r: 0.35, kind: 'earth', strength: 0.45 },
    { x: 6.2, y: 0.8, r: 0.5, ry: 0.3, kind: 'moss', strength: 0.4 },
    { x: 3.2, y: 7.2, r: 0.25, kind: 'gravel', strength: 0.35 },
    // trodden ground along the town wall and the castle wall
    { x: 2.5, y: -0.25, r: 2.8, ry: 0.32, kind: 'earth', strength: 0.55 },
    { x: 7.6, y: -0.25, r: 2.8, ry: 0.3, kind: 'earth', strength: 0.45 },
    { x: 2.0, y: 14.35, r: 2.6, ry: 0.26, kind: 'earth', strength: 0.55 },
    { x: 7.8, y: 14.35, r: 2.6, ry: 0.26, kind: 'earth', strength: 0.55 },
    // aprons for the bend-corner props
    { x: 1.2, y: 8.8, r: 0.22, kind: 'gravel', strength: 0.6 },
    { x: 8.78, y: 2.22, r: 0.24, kind: 'earth', strength: 0.6 },
    { x: 8.78, y: 11.78, r: 0.24, kind: 'earth', strength: 0.6 },
    { x: 8.8, y: 8.2, r: 0.22, kind: 'earth', strength: 0.55 },
  ]);
  // plot grounds: farmyard, mill yard, clearing with a pond
  T.patches([
    { x: 7.5, y: 0.5, r: 2.6, ry: 0.55, kind: 'earth', strength: 0.75 },
    { x: 9.5, y: 1.45, r: 0.5, ry: 0.55, kind: 'earth', strength: 0.6 },
    { x: 1.0, y: 13.0, r: 0.95, ry: 0.9, kind: 'earth', strength: 0.55 },
    { x: 9.2, y: 13.1, r: 0.9, ry: 0.85, kind: 'leaves', strength: 0.5 },
    { x: 9.1, y: 12.9, r: 0.6, kind: 'moss', strength: 0.5 },
  ]);
  pond(T, 8.95, 13.45, 0.36, 0.26);
  const line = T.road(B.path, { kind: 'cobbles', width: ROAD_W });
  T.road([[1.5, -1.4], [1.5, -0.2]], { kind: 'cobbles', width: ROAD_W });
  T.road([[4.5, 13.8], [4.5, 15.0]], { kind: 'cobbles', width: ROAD_W });
  { const pts = []; for (let i = 0; i < line.xs.length; i += 12) pts.push([line.xs[i], line.ys[i]]); T.darken([[1.5, -1], ...pts, [4.5, 15]], 0.34, 0.14); }
  // central drain channel: a shallow line of dark, wet flat stones down the middle of the road
  B.overlay((ctx) => {
    const P = B.PPT;
    const pts = [[1.5, -1], ...line.xs.map((x, i) => [x, line.ys[i]]), [4.5, 15]];
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const stroke = (w, col, dx = 0, dy = 0) => { ctx.beginPath(); pts.forEach(([x, y], i) => { const X = x * P + dx, Y = (y + 0.5) * P + dy; if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); }); ctx.lineWidth = w; ctx.strokeStyle = col; ctx.stroke(); };
    stroke(7, 'rgba(70,66,58,0.45)');
    stroke(3.5, 'rgba(34,34,32,0.6)');
    stroke(1.2, 'rgba(150,150,140,0.22)', -1, -1);
  });
  T.darken([[-0.3, -0.06], [10.3, -0.06]], 0.1, 0.22);
  T.darken([[-0.3, 14.06], [10.3, 14.06]], 0.08, 0.18);

  // ---- top edge: the town wall with its gate (left), cottages and fruit trees (right) ----
  B.place(townGate(), 1.5, -0.12, { name: 'town gate', ss: 2, quality: 1, sort: -0.2 });
  B.place(townWall(0.62), 0.32, -0.1, { name: 'town wall', sort: -0.3 });
  B.place(townWall(2.6), 3.3, -0.1, { name: 'town wall', sort: -0.3 });
  B.place(wallTower(), 4.65, -0.13, { name: 'wall tower', sort: -0.24 });
  [[5.5, -0.38, 5], [6.6, -0.4, 6], [7.7, -0.38, 7], [8.8, -0.4, 8], [9.8, -0.38, 9]].forEach(([x, y, s]) => B.place(K.tree(s * 13 + 3, 0.8, { leaves: K.LEAVES.summer }), x, y, { name: 'tree', sort: y - 0.3 }));

  // ---- scenery plots (never buildable) ----
  // north-east: a timber-framed farmstead (hall, barn, haystacks, fence, fruit trees) on a trodden yard
  B.place(K.scale(house({ W: 1.25, D: 0.5, H: 0.36, roofH: 0.36, seed: 2 }), 1.25), 6.55, 0.55, { name: 'farm hall', ss: 2, quality: 1 });
  B.place(K.scale(barn(), 1.25), 8.35, 0.5, { name: 'barn', ss: 2, quality: 1 });
  B.place(haystack(1), 9.55, 1.12, { name: 'haystack', ss: 3 });
  B.place(haystack(2), 9.4, 1.62, { name: 'haystack', ss: 3 });
  B.place(fence(1.6), 8.2, 0.94, { name: 'fence', ss: 3 });
  B.place(K.tree(41, 0.75, { leaves: K.LEAVES.summer }), 5.3, 0.35, { name: 'fruit tree' });
  B.place(K.tree(43, 0.65, { leaves: K.LEAVES.summer }), 5.38, 0.82, { name: 'fruit tree' });
  // south-west: a post windmill with millstones and sacks
  B.place(K.scale(windmill(), 1.8), 1.0, 12.95, { name: 'windmill', ss: 2, quality: 1 });
    B.place(haystack(3), 1.75, 12.3, { name: 'haystack', ss: 3 });
  B.place(sacks(), 1.6, 13.55, { name: 'sacks', ss: 3 });
  B.place(K.bush(91, 1.0), 0.3, 13.7, { name: 'shrub' });
  // south-east: a woodcutter's clearing by a pond: oaks, a fir, stacked logs, a chopping block
  B.place(K.tree(57, 1.7, { leaves: K.LEAVES.dark }), 9.5, 12.6, { name: 'great oak', sort: 12.6, ss: 2, quality: 1 });
  B.place(K.conifer(12, 0.95), 9.55, 13.55, { name: 'fir' });
  B.place(K.bush(77, 1.3), 8.25, 13.2, { name: 'shrub' });
  B.place(logPile(), 8.55, 13.75, { name: 'log pile', ss: 3, sort: 13.75 });
  B.place(K.rocks(31, 3, 0.1, 0.06), 9.05, 13.25, { name: 'pond stones', sort: 13.2 });

  // ---- props in the outer corners of the road's bends (lane tiles, clear of the road) ----
  B.place(K.scale(well(), 1.6), 1.2, 8.8, { name: 'well', ss: 3 });
  B.place(K.scale(hayCart(1), 1.6), 8.78, 2.22, { name: 'hay cart', ss: 3, facing: [-1, 1] });
  B.place(K.scale(hayCart(2), 1.6), 8.78, 11.78, { name: 'hay cart', ss: 3, facing: [1, 1] });

  // ---- bottom edge: the castle gatehouse and the curtain wall ----
  B.place(castleGate(), 4.5, 14.28, { name: 'castle gatehouse', ss: 2, quality: 1, sort: 14.28 });
  B.place(curtainWall(3.7), 1.75, 14.34, { name: 'castle wall', sort: 14.34 });
  B.place(curtainWall(4.6), 7.75, 14.34, { name: 'castle wall', sort: 14.34 });
  [[0.5, 14.14], [2.6, 14.12], [6.9, 14.12], [9.3, 14.14]].forEach(([x, y], i) => B.place(K.bush(60 + i, 1.2), x, y, { name: 'shrub', sort: y }));

  // flat stones in the meadow (allowed on tiles)
  [[7.2, 6.4, 0.12], [0.5, 3.6, 0.1], [9.5, 10.2, 0.12], [5.5, 12.9, 0.1]].forEach(([x, y, s], i) => B.place(K.outcrop(80 + i, s), x, y, { flat: true, name: 'outcrop', sort: y - 1 }));
}

function pond(T, cx, cy, rx, ry) {
  T.fn((x, y, c, gx, gy) => {
    const n = (fbm2(x * 3 + 40, y * 3, 3) - 0.5) * 0.35;
    const d = Math.hypot((x - cx) / rx, (y - cy) / ry) + n;
    if (d > 1.35) return;
    const sp = hash2(gx, gy);
    const bank = smoothstep(1.35, 1.0, d);
    c[0] = mix(c[0], 74 + (sp - 0.5) * 20, bank * 0.8); c[1] = mix(c[1], 70 + (sp - 0.5) * 18, bank * 0.8); c[2] = mix(c[2], 52 + (sp - 0.5) * 14, bank * 0.8);
    const w = smoothstep(1.0, 0.9, d), deep = smoothstep(0.9, 0.2, d);
    const hl = smoothstep(0.6, 0.75, K.noise2(gx * 0.08, gy * 0.3)) * 18 + (sp > 0.99 ? 30 : 0);
    c[0] = mix(c[0], mix(78, 40, deep) + hl, w); c[1] = mix(c[1], mix(100, 66, deep) + hl, w); c[2] = mix(c[2], mix(96, 76, deep) + hl, w);
  }, cx - rx * 1.6, cy - ry * 1.6, cx + rx * 1.6, cy + ry * 1.6);
}

// ---------------------------------------------------------------- scenery models
const faceCam = (part) => { part.rotation.y = K.yawFor(0, 1); return K.group(part); };

/** Town wall: L tiles along board x, dressed stone with a walkway and merlons. */
export function townWall(Lw) {
  const p = K.group(), st = L.stoneMat(0x857d6e), stD = L.stoneMat(L.STONE_D);
  p.add(K.box(Lw, 0.42, 0.14, st, 0.012, 0, 0, 0));
  p.add(K.box(Lw + 0.01, 0.03, 0.16, stD, 0.006, 0, 0.42, 0));
  const n = Math.max(2, Math.round(Lw / 0.13));
  for (let i = 0; i < n; i++) p.add(K.box(0.07, 0.07, 0.06, stD, 0.008, -Lw / 2 + (i + 0.5) * Lw / n, 0.45, 0.045));
  p.add(K.box(Lw, 0.05, 0.16, stD, 0.008, 0, 0.0, 0.01)); // plinth
  return faceCam(p);
}
/** A square wall tower on the town wall. */
export function wallTower() {
  const p = K.group(), st = L.stoneMat(0x857d6e), stD = L.stoneMat(L.STONE_D);
  p.add(K.box(0.3, 0.62, 0.26, st, 0.014, 0, 0, 0));
  p.add(K.box(0.32, 0.035, 0.28, stD, 0.008, 0, 0.62, 0));
  p.add(K.box(0.025, 0.08, 0.02, K.surface('plain', 0x141210, { grime: 0 }), 0.003, 0, 0.3, 0.13));
  return faceCam(p);
}
/** The town gate: two towers over the road, an arch with a raised portcullis, slate roofs. */
export function townGate() {
  const p = K.group(), st = L.stoneMat(0x8a8272), stD = L.stoneMat(L.STONE_D), sl = L.slate(), dark = K.surface('plain', 0x1a1714, { grime: 0 });
  for (const s of [-1, 1]) {
    const x = s * 0.48;
    p.add(K.box(0.3, 0.72, 0.3, st, 0.014, x, 0, 0));
    p.add(K.box(0.32, 0.035, 0.32, stD, 0.008, x, 0.72, 0));
    const r = L.cone(0.22, 0.3, sl, 4, 0.02); r.rotation.y = Math.PI / 4; r.position.set(x, 0.755, 0); p.add(r);
    p.add(K.box(0.025, 0.09, 0.02, dark, 0.003, x, 0.42, 0.151));
  }
  // arch block over the road
  p.add(K.box(0.68, 0.24, 0.24, st, 0.012, 0, 0.42, 0));
  p.add(K.box(0.7, 0.03, 0.26, stD, 0.006, 0, 0.42, 0));
  for (let i = 0; i < 5; i++) p.add(K.box(0.07, 0.07, 0.06, stD, 0.008, -0.26 + i * 0.13, 0.66, 0.09));
  // raised portcullis bottom showing under the arch
  for (let i = 0; i < 6; i++) p.add(K.box(0.014, 0.08, 0.014, L.ironM(), 0.002, -0.2 + i * 0.08, 0.36, 0.06));
  p.add(K.box(0.44, 0.016, 0.016, L.ironM(), 0.002, 0, 0.4, 0.06));
  return faceCam(p);
}
/** Thatched cottage: daub walls in an oak frame, a thick thatch gable roof; variant s. */
export function cottage(s = 1) {
  const r = K.rng(s * 31), p = K.group();
  const W = 0.44 + r() * 0.14, D = 0.26, H = 0.17;
  const daub = K.plaster([0xc8bca2, 0xbfb196, 0xcfc4ac][s % 3], { c2: 0x8a7458 }), oakD = L.oak(L.OAK_D), th = K.thatch(0x7a6740, { c2: 0x54462a });
  p.add(K.box(W, H, D, daub, 0.008, 0, 0, 0));
  for (const x of [-W / 2, -W / 6, W / 6, W / 2]) p.add(K.box(0.022, H, D + 0.008, oakD, 0.004, x, 0, 0));
  p.add(K.box(W + 0.01, 0.02, D + 0.01, oakD, 0.004, 0, H - 0.02, 0));
  p.add(K.box(0.07, 0.12, 0.01, L.plank(0x4e3520, 'y'), 0.004, -W / 6 - 0.08 + r() * 0.04, 0, D / 2 + 0.002));
  const roof = L.gable(W + 0.08, D + 0.12, 0.2, th, 0.02); roof.position.y = H; p.add(roof);
  if (s % 2) p.add(K.box(0.06, 0.1, 0.06, L.stoneMat(0x6c665b), 0.008, W * 0.3, H + 0.1, -0.03));
  return faceCam(p);
}
/** A stone well with a little shingled roof and a windlass. */
export function well() {
  const g = K.group(), st = L.stoneMat(0x857e70), oakM = L.oak(), sh = L.slate(0x5a4a3a);
  g.add(K.lathe([[0.09, 0], [0.13, 0], [0.13, 0.12], [0.11, 0.13], [0.09, 0.13]], st, 16));
  g.add(K.at(K.cyl(0.09, 0.09, 0.01, K.surface('plain', 0x1a2224, { rough: 0.2 }), 16), 0, 0.09, 0));
  for (const s of [-1, 1]) g.add(K.box(0.022, 0.24, 0.022, oakM, 0.004, s * 0.12, 0.08, 0));
  g.add(K.rod([-0.12, 0.22, 0], [0.12, 0.22, 0], 0.016, oakM));
  { const rf = L.gable(0.3, 0.24, 0.1, sh, 0.008); rf.position.y = 0.31; rf.rotation.y = Math.PI / 2; g.add(rf); }
  g.add(K.at(K.cyl(0.03, 0.026, 0.05, L.oak(0x5a4028), 10), 0.04, 0.12, 0.0));
  return g;
}
/** Two-wheeled hay cart heaped with hay; variant s. */
export function hayCart(s = 1) {
  const g = K.group(), bed = L.plank(0x6a4c30, 'z'), hay = K.thatch(0x8c7748, { c2: 0x5e4e30 }), oakD = L.oak(L.OAK_D, 'z');
  for (const sx of [-1, 1]) { const w = K.spokedWheel(0.075, 0.022, L.oak(0x4a3420), L.oak(0x5a4028), 8); w.position.set(sx * 0.1, 0.075, -0.02); g.add(w); }
  g.add(K.box(0.17, 0.025, 0.26, bed, 0.006, 0, 0.08, -0.02));
  const h = K.lumpy(new THREE.SphereGeometry(1, 14, 10), 0.12, 2.2, s * 3);
  const hm = new THREE.Mesh(h, hay); hm.scale.set(0.1, 0.08, 0.14); hm.position.set(0, 0.13, -0.02); g.add(hm);
  for (const sx of [-1, 1]) g.add(K.rod([sx * 0.05, 0.09, 0.1], [sx * 0.05, 0.02, 0.24], 0.008, oakD));
  return g;
}
/** Market stall: a trestle with goods under a striped awning. */
export function stall() {
  const g = K.group(), oakM = L.oak(), cl = K.cloth(0xb8ad92, { grime: 0.3 }), cl2 = K.cloth(0x7a6a48, { grime: 0.3 });
  for (const [x, z] of [[-0.12, -0.08], [0.12, -0.08], [-0.12, 0.08], [0.12, 0.08]]) g.add(K.box(0.016, z < 0 ? 0.24 : 0.2, 0.016, oakM, 0.003, x, 0, z));
  g.add(K.box(0.27, 0.02, 0.14, L.plank(0x6e5034, 'x'), 0.004, 0, 0.09, 0.01));
  for (let i = 0; i < 4; i++) { const a = K.box(0.072, 0.012, 0.2, i % 2 ? cl2 : cl, 0.003, -0.11 + i * 0.073, 0.21, 0.0); a.rotation.x = 0.25; g.add(a); }
  for (const [x, c] of [[-0.08, 0xa0602a], [0.0, 0x6a7a2a], [0.08, 0xb08a3a]]) g.add(K.at(K.sphere(0.03, K.cloth(c, { side: THREE.FrontSide })), x, 0.13, 0.02));
  return g;
}
/** A few barrels and a sack. */
export function barrels() {
  const g = K.group(), w = L.plank(0x6e5034, 'y'), ir = L.ironM();
  for (const [x, z] of [[0, 0], [0.09, -0.06], [-0.05, -0.1]]) {
    g.add(K.at(K.lathe([[0.04, 0], [0.05, 0.05], [0.04, 0.1], [0, 0.1]], w, 12), x, 0, z));
    g.add(K.at(L.band(0.051, 0.045, ir, 0.01), x, 0, z));
  }
  g.add(K.at(K.sack(K.sandbagCloth(0xa8976e), 0.1, 0.06, 0.07), 0.08, 0.03, 0.06));
  return g;
}
/** Low curtain wall along board x (the castle's bottom edge), under 0.4 tall. */
export function curtainWall(Lw) {
  const p = K.group(), st = L.stoneMat(0x8a8272), stD = L.stoneMat(L.STONE_D);
  p.add(K.box(Lw, 0.24, 0.12, st, 0.012, 0, 0, 0));
  p.add(K.box(Lw + 0.01, 0.025, 0.14, stD, 0.006, 0, 0.24, 0));
  const n = Math.max(2, Math.round(Lw / 0.12));
  for (let i = 0; i < n; i++) if (i % 2 === 0) p.add(K.box(0.07, 0.06, 0.05, stD, 0.006, -Lw / 2 + (i + 0.5) * Lw / n, 0.265, 0.035));
  return faceCam(p);
}
/** The defended gate: a castle gatehouse with two round towers, an open arch over the road, banners. */
export function castleGate() {
  const p = K.group(), st = L.stoneMat(0x91897a), stD = L.stoneMat(L.STONE_D), sl = L.slate(), dark = K.surface('plain', 0x161412, { grime: 0 });
  const blue = K.cloth(0x2f5a9a, { grime: 0.15 }), gold = K.cloth(0xc9a23a, { grime: 0.1 });
  for (const s of [-1, 1]) {
    const x = s * 0.55;
    p.add(K.at(K.lathe([[0, 0], [0.25, 0], [0.23, 0.08], [0.22, 0.7], [0, 0.7]], st, 24), x, 0, 0));
    p.add(K.at(K.bcyl(0.24, 0.04, stD, 0.008, 24), x, 0.68, 0));
    p.add(K.at(L.merlons(0.215, 0.72, 10, stD, 0.07, 0.08, 0.05, (i) => i === 7 || i === 8), x, 0, 0));
    const r = L.cone(0.2, 0.32, sl, 16, 0.02); r.position.set(x, 0.72, 0); p.add(r);
    p.add(K.cyl(0.008, 0.01, 0.2, L.oak(L.OAK_D), 6, x, 1.02, 0)); p.add(K.at(K.sphere(0.014, K.gold()), x, 1.225, 0));
    const fl = K.flag(0.16, 0.08, blue, s * 0.3, 0.02); fl.position.set(x, 1.15, 0); fl.rotation.y = -0.4; p.add(fl);
    p.add(K.box(0.025, 0.09, 0.02, dark, 0.003, x, 0.4, 0.222));
    // long banner down the tower face
    const bn = L.banner(blue, 0.13, 0.34, gold); bn.position.set(x - s * 0.02, 0.62, 0.236); p.add(bn);
  }
  // the gate block: walls either side of the arch and a bridge of stone over it
  for (const s of [-1, 1]) p.add(K.box(0.12, 0.5, 0.3, st, 0.012, s * 0.27, 0, 0));
  p.add(K.box(0.66, 0.2, 0.32, st, 0.014, 0, 0.42, 0));
  p.add(K.box(0.68, 0.03, 0.34, stD, 0.006, 0, 0.42, 0));
  for (let i = 0; i < 5; i++) p.add(K.box(0.075, 0.07, 0.06, stD, 0.008, -0.24 + i * 0.12, 0.62, 0.13));
  // dark gate passage behind the arch, raised portcullis teeth, open oak doors folded back
  p.add(K.box(0.42, 0.42, 0.02, dark, 0.002, 0, 0, -0.14));
  for (let i = 0; i < 6; i++) p.add(K.box(0.016, 0.07, 0.016, L.ironM(), 0.002, -0.17 + i * 0.068, 0.36, 0.08));
  p.add(K.box(0.4, 0.018, 0.018, L.ironM(), 0.002, 0, 0.41, 0.08));
  return faceCam(p);
}

/** Timber-framed house: daub panels in an oak frame, a thick thatch roof, a chimney. */
export function house({ W = 0.8, D = 0.36, H = 0.22, roofH = 0.26, seed = 1 } = {}) {
  const r = K.rng(seed * 17), p = K.group();
  const daub = K.plaster(0xd4c8ac, { c2: 0x9a8466, grime: 0.3 }), oakD = L.oak(0x3e2a1a), th = K.thatch(0x7a6740, { c2: 0x54462a });
  p.add(K.box(W, 0.04, D + 0.02, L.stoneMat(0x6c665b), 0.006, 0, 0, 0));
  p.add(K.box(W, H, D, daub, 0.008, 0, 0.04, 0));
  const n = Math.round(W / 0.14);
  for (let i = 0; i <= n; i++) { const x = -W / 2 + i * W / n; p.add(K.box(0.022, H, D + 0.008, oakD, 0.004, x, 0.04, 0)); }
  p.add(K.box(W + 0.01, 0.022, D + 0.01, oakD, 0.004, 0, 0.04 + H * 0.5, 0));
  p.add(K.box(W + 0.01, 0.022, D + 0.01, oakD, 0.004, 0, 0.04 + H - 0.022, 0));
  for (let i = 0; i < n; i += 2) { const x = -W / 2 + (i + 0.5) * W / n; const b = K.rod([x - W / n / 2 + 0.01, 0.05, D / 2 + 0.004], [x + W / n / 2 - 0.01, 0.04 + H * 0.5, D / 2 + 0.004], 0.009, oakD, 4); p.add(b); }
  p.add(K.box(0.09, 0.15, 0.012, L.plank(0x4e3520, 'y'), 0.004, -W * 0.2 + r() * 0.05, 0.04, D / 2 + 0.004));
  for (const x of [W * 0.12, W * 0.33]) p.add(K.box(0.06, 0.05, 0.012, K.surface('plain', 0x1c1814, { grime: 0 }), 0.003, x, 0.04 + H * 0.6, D / 2 + 0.004));
  const roof = L.gable(W + 0.08, D + 0.07, roofH, th, 0.02); roof.position.y = 0.04 + H; p.add(roof);
  p.add(K.box(W + 0.11, 0.03, 0.05, K.thatch(0x7e6a3e, { c2: 0x5a4a2a }), 0.012, 0, 0.04 + H + roofH - 0.02, 0)); // ridge
  p.add(K.box(0.08, roofH + 0.1, 0.08, L.stoneMat(0x6c665b), 0.008, W * 0.3, 0.04 + H, -0.04));
  return faceCam(p);
}
/** Barn: plank walls, a big door, a steep slate-shingled roof. */
export function barn() {
  const p = K.group(), wd = L.plank(0x5e4430, 'y'), oakD = L.oak(0x3e2a1a), sh = L.slate(0x55504a);
  const W = 0.62, D = 0.5, H = 0.3;
  p.add(K.box(W, H, D, wd, 0.008, 0, 0, 0));
  for (const x of [-W / 2, W / 2]) p.add(K.box(0.03, H, D + 0.01, oakD, 0.004, x, 0, 0));
  p.add(K.box(0.24, 0.24, 0.014, L.plank(0x4a3424, 'y'), 0.004, 0, 0, D / 2 + 0.004));
  p.add(K.rod([-0.11, 0.02, D / 2 + 0.012], [0.11, 0.22, D / 2 + 0.012], 0.01, oakD, 4));
  const roof = L.gable(W + 0.08, D + 0.14, 0.32, sh, 0.012); roof.position.y = H; p.add(roof);
  return faceCam(p);
}
/** Haystack: a lumpy dome of hay with a pole. */
export function haystack(s = 1) {
  const g = K.group(), hay = K.thatch(0x8c7748, { c2: 0x5e4e30 });
  const m = new THREE.Mesh(K.lumpy(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0.08, 2.5, s * 5), hay);
  m.scale.set(0.2, 0.3, 0.2); g.add(m);
  g.add(K.cyl(0.008, 0.008, 0.1, L.oak(0x4e3520), 5, 0, 0.27, 0));
  return g;
}
/** Wattle fence along board x, length Lf. */
export function fence(Lf) {
  const p = K.group(), oakM = L.oak(0x5a4028);
  const n = Math.round(Lf / 0.16);
  for (let i = 0; i <= n; i++) p.add(K.cyl(0.012, 0.014, 0.14, oakM, 6, -Lf / 2 + i * Lf / n, 0, 0));
  for (const y of [0.05, 0.11]) p.add(K.box(Lf, 0.018, 0.016, oakM, 0.004, 0, y, 0));
  return faceCam(p);
}
/** Small two-wheeled farm cart, empty. */
export function cart() {
  const g = K.group(), bed = L.plank(0x6a4c30, 'z');
  for (const sx of [-1, 1]) { const w = K.spokedWheel(0.075, 0.022, L.oak(0x4a3420), L.oak(0x5a4028), 8); w.position.set(sx * 0.1, 0.075, 0); g.add(w); }
  g.add(K.box(0.17, 0.06, 0.24, bed, 0.006, 0, 0.08, 0));
  for (const sx of [-1, 1]) g.add(K.rod([sx * 0.05, 0.1, 0.12], [sx * 0.05, 0.02, 0.3], 0.008, L.oak(0x4e3520)));
  return g;
}
/** Post windmill: a plank body on a trestle, a gable roof, four lattice sails facing the camera. */
export function windmill() {
  const p = K.group(), wd = L.plank(0x6a4e34, 'y'), oakM = L.oak(), oakD = L.oak(0x3e2a1a), sl = L.slate(0x504a44), sail = K.cloth(0xd6ccb4, { grime: 0.3 });
  // trestle and roundhouse base
  p.add(K.at(K.lathe([[0, 0], [0.3, 0], [0.29, 0.16], [0, 0.16]], L.stoneMat(0x7a7366), 16), 0, 0, 0));
  p.add(K.at(cone_(0.33, 0.12, K.thatch(0x6e5c3a, { c2: 0x4a3e26 })), 0, 0.16, 0));
  p.add(K.cyl(0.05, 0.06, 0.2, oakD, 8, 0, 0.22, 0));
  // body
  const B0 = 0.4, W = 0.36, D = 0.42, H = 0.4;
  p.add(K.box(W, H, D, wd, 0.01, 0, B0, 0));
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p.add(K.box(0.03, H, 0.03, oakD, 0.004, x * W / 2, B0, z * D / 2));
  p.add(K.box(0.08, 0.1, 0.012, K.surface('plain', 0x1c1814, { grime: 0 }), 0.003, 0.08, B0 + 0.2, D / 2 + 0.004));
  const roof = L.gable(W + 0.06, D + 0.08, 0.16, sl, 0.01); roof.rotation.y = Math.PI / 2; roof.position.y = B0 + H; p.add(roof);
  // ladder down the back and tail pole
  p.add(K.rod([0, B0 + 0.02, -D / 2], [0, 0.02, -D / 2 - 0.16], 0.014, oakM));
  // sails on the front
  const hub = K.group(); hub.position.set(0, B0 + 0.28, D / 2 + 0.05); hub.rotation.z = 0.35; p.add(hub);
  hub.add(K.at(K.sphere(0.035, L.ironM()), 0, 0, 0));
  for (let i = 0; i < 4; i++) {
    const a = K.group(); a.rotation.z = i * Math.PI / 2; hub.add(a);
    a.add(K.box(0.026, 0.6, 0.026, oakM, 0.004, 0, 0, 0));
    a.add(K.box(0.12, 0.44, 0.008, sail, 0.002, 0.07, 0.15, 0.012));
    for (let k = 0; k < 4; k++) a.add(K.box(0.14, 0.012, 0.014, oakD, 0.002, 0.065, 0.16 + k * 0.13, 0.02));
  }
  return faceCam(p);
}
const cone_ = (r, h, mat) => L.cone(r, h, mat, 16, 0.02);
/** Flour sacks and a spare millstone. */
export function sacks() {
  const g = K.group();
  for (const [x, z, y] of [[0, 0, 0], [0.09, -0.03, 0], [0.04, -0.01, 0.06]]) g.add(K.at(K.sack(K.sandbagCloth(0xc8bca0), 0.1, 0.06, 0.07), x, y + 0.03, z));
  const ms = K.bcyl(0.08, 0.035, L.stoneMat(0x8e887c), 0.008, 18); ms.rotation.z = 1.2; ms.position.set(-0.12, 0.08, 0.02); g.add(ms);
  return g;
}
/** Woodcutter's log pile with a chopping block and an axe. */
export function logPile() {
  const g = K.group(), bk = K.bark(0x4a3a2a), end = L.oak(0x9a7a52);
  const rows = [[0.04, 5], [0.11, 4], [0.18, 3]];
  for (const [y, n] of rows) for (let i = 0; i < n; i++) {
    const lg = K.log(0.036, 0.34, bk, end); lg.position.set(-((n - 1) * 0.074) / 2 + i * 0.074, y, -0.17); g.add(lg);
  }
  g.add(K.cyl(0.06, 0.065, 0.08, bk, 12, 0.3, 0, 0.0));
  g.add(K.rod([0.3, 0.08, 0.0], [0.33, 0.2, 0.05], 0.008, L.oak(0x7a5a38)));
  g.add(K.at(K.box(0.012, 0.05, 0.06, K.steel(0x6a6e72), 0.003, 0, 0, 0), 0.3, 0.07, 0.0));
  return g;
}
