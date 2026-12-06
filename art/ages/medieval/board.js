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
/** Strip fields in a soft-edged rectangle; strips run along x (dir 'x') or y. */
function stripFields(T, x0, y0, x1, y1, dir, seed, w = 0.3) {
  const PAL = [[46, 62, 34], [80, 78, 48], [72, 60, 44], [56, 66, 38], [66, 70, 40], [50, 58, 34]];
  T.fn((x, y, c, gx, gy) => {
    const en = (fbm2(x * 1.3 + seed, y * 1.3, 3) - 0.5) * 0.25;
    const m = smoothstep(0, 0.25, Math.min(x - x0, x1 - x, y - y0, y1 - y) + en);
    if (m <= 0) return;
    const u = dir === 'x' ? y - y0 : x - x0, v = dir === 'x' ? x : y;
    const k = Math.floor(u / w), f = u / w - k;
    const P = PAL[Math.floor(hash2(k + seed * 7, 3) * PAL.length)];
    const rows = 0.88 + 0.12 * Math.sin((u * 2 * Math.PI) / 0.055 + hash2(k, 9) * 6); // furrows / crop rows
    const tone = 0.94 + 0.12 * fbm2(v * 0.8 + k * 3.1, k * 1.7, 3);
    const edge = smoothstep(0.0, 0.06, Math.min(f, 1 - f)); // dark baulk between strips
    const sh = (0.72 + 0.28 * edge) * rows * tone;
    const gr = (hash2(gx, gy) - 0.5) * 16;
    const t = 0.62 * m;
    c[0] = mix(c[0], P[0] * sh + gr, t); c[1] = mix(c[1], P[1] * sh + gr, t); c[2] = mix(c[2], P[2] * sh + gr * 0.8, t);
  }, x0 - 0.3, y0 - 0.3, x1 + 0.3, y1 + 0.3);
}

export default async function board(B) {
  const T = B.ground;
  T.base('grass', { calm: 0.75 });
  // strip fields between the lane's runs
  stripFields(T, 2.15, 3.08, 7.85, 4.92, 'x', 3);
  stripFields(T, 0.08, 12.08, 3.9, 13.92, 'y', 11, 0.34);
  stripFields(T, 2.15, 9.1, 7.85, 10.9, 'x', 17, 0.36);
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
  [[5.6, -0.14, 1], [6.75, -0.13, 2], [8.15, -0.15, 3], [9.4, -0.13, 4]].forEach(([x, y, s]) => B.place(cottage(s), x, y, { name: 'cottage', sort: y }));
  [[6.2, -0.36, 5], [7.45, -0.38, 6], [8.8, -0.36, 7], [9.95, -0.4, 8]].forEach(([x, y, s]) => B.place(K.tree(s * 13 + 3, 0.75, { leaves: K.LEAVES.summer }), x, y, { name: 'fruit tree', sort: y - 0.3 }));

  // ---- props in the outer corners of the road's bends (lane tiles, clear of the road) ----
  B.place(well(), 1.2, 8.8, { name: 'well', ss: 3 });
  B.place(hayCart(1), 8.78, 2.22, { name: 'hay cart', ss: 3, facing: [-1, 1] });
  B.place(hayCart(2), 8.78, 11.78, { name: 'hay cart', ss: 3, facing: [1, 1] });
  B.place(stall(), 8.8, 8.2, { name: 'market stall', ss: 3 });
  B.place(barrels(), 4.2, 11.2, { name: 'barrels', ss: 3 });

  // ---- bottom edge: the castle gatehouse and the curtain wall ----
  B.place(castleGate(), 4.5, 14.28, { name: 'castle gatehouse', ss: 2, quality: 1, sort: 14.28 });
  B.place(curtainWall(3.7), 1.75, 14.34, { name: 'castle wall', sort: 14.34 });
  B.place(curtainWall(4.6), 7.75, 14.34, { name: 'castle wall', sort: 14.34 });
  [[0.5, 14.14], [2.6, 14.12], [6.9, 14.12], [9.3, 14.14]].forEach(([x, y], i) => B.place(K.bush(60 + i, 1.2), x, y, { name: 'shrub', sort: y }));

  // flat stones in the meadow (allowed on tiles)
  [[7.2, 6.4, 0.12], [0.5, 3.6, 0.1], [9.5, 10.2, 0.12], [5.5, 12.9, 0.1]].forEach(([x, y, s], i) => B.place(K.outcrop(80 + i, s), x, y, { flat: true, name: 'outcrop', sort: y - 1 }));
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
  const daub = K.plaster([0xc8bca2, 0xbfb196, 0xcfc4ac][s % 3], { c2: 0x8a7458 }), oakD = L.oak(L.OAK_D), th = K.thatch(0x9a8250, { c2: 0x6a5632 });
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
  const g = K.group(), bed = L.plank(0x6a4c30, 'z'), hay = K.thatch(0xb29a5a, { c2: 0x7e6a3a }), oakD = L.oak(L.OAK_D, 'z');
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
