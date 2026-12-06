// Greenwood in the Bronze Age, daylight: the forest has been cleared into fields (dry earth, stubble,
// a few green plots), the lane is a packed-earth road with stone kerbs and cart ruts. A palisade and a
// few surviving trees along the north edge, a rough stone gateway where the road enters (top-left), low
// mud-brick walls along the south edge and a temple pylon gateway with fire bowls where it leaves.
import * as K from '../../kit/index.js';
import { dullBronze, timber, timberDark, mud, pot, amphora } from './lib.js';
const { THREE } = K;
const { fbm2, noise2, hash2, smoothstep, mix, clamp } = K;
const OLIVE = [0x4a5236, 0x535b3c, 0x434a30, 0x5a6242];

// dry cleared ground: close natural earth tones, a touch darker than the kit's 'field'
const FIELDS = { c: [[66, 58, 42], [80, 70, 50], [94, 84, 60]], blade: [124, 112, 80], dark: [44, 38, 28], dry: [100, 88, 62] };

// field plots: a patchwork of large, slightly rotated strips, independent of the tile grid
const KINDS = ['stubble', 'fallow', 'green', 'ploughed', 'stubble', 'green', 'fallow', 'stubble', 'fallow'];
function plotAt(x, y) {
  const a = 0.07, u = x * Math.cos(a) + y * Math.sin(a), v = -x * Math.sin(a) + y * Math.cos(a);
  const RH = 2.3, row = Math.floor(v / RH + 0.35);
  const off = hash2(row, 11) * 4;
  const w = 2.6 + hash2(row, 7) * 2.2;
  const col = Math.floor((u + off) / w);
  const fu = ((u + off) / w) - col, fv = (v / RH + 0.35) - row;
  const id = hash2(col * 3 + 1, row * 5 + 2);
  const kind = KINDS[Math.floor(id * KINDS.length)];
  const edge = Math.min(fu * w, (1 - fu) * w, fv * RH, (1 - fv) * RH);
  const dir = hash2(col, row + 40) > 0.5;
  return { kind, edge, along: dir ? u : v, id };
}

export default async function board(B) {
  const T = B.ground;
  T.base(FIELDS, { calm: 0.8, seed: 3 });
  // the fields: each plot tints the ground; soft baulks (grassy strips) between plots
  T.fn((x, y, c, gx, gy) => {
    const wob = 0.5;
    const p = plotAt(x + (fbm2(x * 0.9, y * 0.9, 3) - 0.5) * wob, y + (fbm2(x * 0.9 + 9, y * 0.9, 3) - 0.5) * wob);
    const fine = hash2(gx, gy) - 0.5, n = fbm2(x * 1.5 + 30, y * 1.5, 3);
    const inside = smoothstep(0.02, 0.22, p.edge);
    let tgt, k;
    if (p.kind === 'green') { // young crop or pasture in faint rows
      const rows = 0.5 + 0.5 * Math.sin(p.along * 52);
      tgt = [60 + rows * 5 + fine * 12 + n * 8, 66 + rows * 6 + fine * 12 + n * 8, 44 + rows * 3 + fine * 9]; k = 0.6;
    } else if (p.kind === 'stubble') { // cut straw: pale, fine rows
      const rows = 0.5 + 0.5 * Math.sin(p.along * 64);
      tgt = [96 + rows * 6 + fine * 20, 86 + rows * 5 + fine * 18, 60 + rows * 4 + fine * 12]; k = 0.5;
    } else if (p.kind === 'ploughed') { // darker furrows
      const rows = 0.5 + 0.5 * Math.sin(p.along * 40);
      tgt = [66 + rows * 9 + fine * 12, 56 + rows * 8 + fine * 10, 40 + rows * 6 + fine * 8]; k = 0.55;
    } else { // fallow: dry earth with weeds
      const weed = smoothstep(0.5, 0.75, noise2(gx * 0.1, gy * 0.1));
      tgt = [mix(82, 62, weed) + fine * 16, mix(72, 64, weed) + fine * 14, mix(52, 42, weed) + fine * 10]; k = 0.35;
    }
    const w = inside * k * (0.8 + 0.2 * n);
    for (let i = 0; i < 3; i++) c[i] = mix(c[i], tgt[i], w);
    // baulk: a soft strip of rough grass between plots
    const baulk = smoothstep(0.14, 0.03, p.edge) * 0.35 * (0.6 + 0.4 * noise2(gx * 0.08, gy * 0.08));
    if (baulk > 0) { const gr = [50 + fine * 14, 56 + fine * 14, 38 + fine * 10]; for (let i = 0; i < 3; i++) c[i] = mix(c[i], gr[i], baulk); }
  });
  T.patches([
    { x: 0.4, y: 9.6, r: 0.4, kind: 'earth', strength: 0.5 },
    { x: 9.3, y: 6.6, r: 0.35, kind: 'moss', strength: 0.4 },
    { x: 6.2, y: 12.8, r: 0.4, kind: 'earth', strength: 0.4 },
    // trodden ground at both ends of the road
    { x: 1.5, y: -0.25, r: 1.0, ry: 0.35, kind: 'earth', strength: 0.7 },
    { x: 4.5, y: 14.35, r: 1.4, ry: 0.3, kind: 'earth', strength: 0.7 },
    // under the palisade and the walls
    { x: 5.5, y: -0.4, r: 5.5, ry: 0.22, kind: 'earth', strength: 0.5 },
    { x: 1.8, y: 14.45, r: 2.2, ry: 0.18, kind: 'earth', strength: 0.5 },
    { x: 7.8, y: 14.45, r: 2.4, ry: 0.18, kind: 'earth', strength: 0.5 },
  ]);
  // the road runs on off the board at both ends: one continuous line, so no kerb caps show
  const P = B.path, xs = [1.5, ...Array.from(P.px), 4.5], ys = [-1.8, ...Array.from(P.py), 15.2];
  // ground of the three scenery plots
  T.patches([
    { x: 7.5, y: 0.5, r: 2.6, ry: 0.6, kind: 'earth', strength: 0.55 },
    { x: 9.5, y: 1.5, r: 0.55, ry: 0.55, kind: 'earth', strength: 0.5 },
    { x: 1.0, y: 13.0, r: 1.05, ry: 1.0, kind: 'earth', strength: 0.85 },
    { x: 1.0, y: 13.1, r: 0.7, ry: 0.6, kind: 'gravel', strength: 0.4 },
    { x: 9.1, y: 13.2, r: 0.95, ry: 0.9, kind: 'earth', strength: 0.8 },
    { x: 8.6, y: 13.55, r: 0.5, ry: 0.4, kind: 'rock', strength: 0.6 },
    { x: 9.5, y: 12.6, r: 0.35, kind: 'scorch', strength: 0.35 },
  ]);
  T.road({ xs, ys }, { kind: 'earth', width: 0.62, kerb: true });
  T.darken([[-0.3, -0.12], [10.3, -0.12]], 0.1, 0.25);

  // ---- north edge: palisade with a rough stone gateway where the road comes in; trees behind ----
  const trees = [[0.3, -0.28, 0], [3.4, -0.25, 1], [6.1, -0.28, 0], [8.9, -0.25, 1]];
  trees.forEach(([x, y, k], i) => B.place(k ? K.tree(31 + i * 5, 1.05) : K.tree(53 + i * 3, 1.15, { leaves: K.LEAVES.dark }), x, y, { name: 'tree', sort: y, shadow: 0.45 }));
  for (const [x0, x1] of [[-0.2, 0.92], [2.08, 10.2]]) B.place(palisade(x1 - x0, Math.round(x0 * 10) + 5), (x0 + x1) / 2, -0.3, { name: 'palisade', sort: -0.3 });
  B.place(stoneGate(), 1.5, 0.12, { name: 'stone gateway', ss: 2, quality: 1, sort: 0.12 });

  // ---- corner dressing: pots, stones and a dry shrub on the free outer corner of each turn (lane tiles) ----
  const W = [[1, -1.3], [1, 2], [8, 2], [8, 5], [1, 5], [1, 8], [8, 8], [8, 11], [4, 11], [4, 14.3]];
  for (let i = 1; i < W.length - 1; i++) {
    const [c, r] = W[i];
    const d1 = [Math.sign(W[i][0] - W[i - 1][0]), Math.sign(W[i][1] - W[i - 1][1])], d2 = [Math.sign(W[i + 1][0] - c), Math.sign(W[i + 1][1] - r)];
    const ox = d1[0] - d2[0], oy = d1[1] - d2[1];
    const x = c + 0.5 + ox * 0.36, y = r + 0.5 + oy * 0.36;
    const m = i % 3 === 0 ? K.bush(60 + i, 0.8, { leaves: K.LEAVES.dry }) : i % 3 === 1 ? potGroup(i) : K.rocks(30 + i, 3, 0.04, 0.035);
    B.place(m, x, y, { name: 'corner dressing', sort: y });
  }
  B.place(potGroup(21), 1.86, 0.8, { name: 'pots', sort: 0.8 });

  // ---- scenery plots (never buildable, filled in every age) ----
  // north-east: an olive grove with a stone well
  {
    const rows = [[5.35, 0.3], [6.15, 0.3], [6.95, 0.3], [7.75, 0.3], [8.55, 0.3], [9.4, 0.3], [5.75, 0.8], [6.55, 0.8], [7.35, 0.8], [8.95, 0.8], [9.55, 1.3], [9.45, 1.82]];
    rows.forEach(([x, y], i) => B.place(K.tree(200 + i * 7, 0.72, { leaves: OLIVE, trunk: 0x5e564a }), x + ((i * 37) % 7 - 3) * 0.02, y, { name: 'NE olive', sort: y }));
    B.place(well(), 8.2, 0.85, { name: 'NE well', sort: 0.85 });
    B.place(potGroup(31), 7.9, 0.95, { name: 'NE pots', sort: 0.95 });
  }
  // south-west: two flat-roofed mud-brick houses and a domed granary
  B.place(K.scale(house(0.5, 0.34, 0.4, 1), 1.35), 0.6, 12.4, { name: 'SW house', ss: 2, sort: 12.45 });
  B.place(K.scale(granary(), 1.3), 1.5, 12.6, { name: 'SW granary', ss: 2, sort: 12.55 });
  B.place(K.scale(house(0.62, 0.28, 0.42, 2), 1.3), 0.8, 13.5, { name: 'SW house', ss: 2, sort: 13.45 });
  B.place(K.tree(260, 0.75, { leaves: OLIVE, trunk: 0x5e564a }), 1.75, 13.2, { name: 'SW olive', sort: 13.2 });
  B.place(potGroup(33), 1.65, 13.75, { name: 'SW pots', sort: 13.55 });
  // south-east: a potter's kiln yard with stacked stone blocks
  B.place(K.scale(kiln(), 1.4), 9.5, 12.55, { name: 'SE kiln', ss: 2, sort: 12.5 });
  B.place(K.scale(blocks(5), 1.4), 8.45, 13.45, { name: 'SE blocks', sort: 13.5 });
  B.place(K.tree(270, 0.8, { leaves: OLIVE, trunk: 0x5e564a }), 9.7, 13.2, { name: 'SE olive', sort: 13.2 });
  B.place(potRows(), 9.25, 13.6, { name: 'SE pots', sort: 13.45 });

  // ---- south edge: the temple pylon gateway and mud-brick walls ----
  B.place(pylon(), 4.5, 14.28, { name: 'gate', ss: 2, quality: 1, sort: 14.28 });
  for (const [x0, x1] of [[-0.1, 3.42], [5.58, 10.1]]) B.place(mudWall(x1 - x0), (x0 + x1) / 2, 14.36, { name: 'wall', sort: 14.36 });
  [[0.7, 14.12], [2.4, 14.1], [7.0, 14.1], [8.9, 14.12]].forEach(([x, y], i) => B.place(i % 2 ? potGroup(10 + i) : K.bush(40 + i, 1.2, { leaves: K.LEAVES.dry }), x, y, { name: 'margin', sort: y }));

  // flat stones lying in the fields (allowed on tiles)
  [[7.3, 3.6, 0.12], [0.5, 6.5, 0.1], [9.4, 9.6, 0.12], [2.6, 12.9, 0.1]].forEach(([x, y, s], i) => B.place(K.outcrop(80 + i, s), x, y, { flat: true, name: 'outcrop', sort: y - 1 }));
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

/** Stone well: a round curb, two posts and a beam with a rope and bucket. */
function well() {
  const g = K.group(), st = K.masonry(0x7a7264, { size: 0.06, c2: 0x5a544a });
  g.add(K.lathe([[0.1, 0], [0.13, 0], [0.13, 0.12], [0.1, 0.12]], st, 20));
  g.add(K.at(K.cyl(0.1, 0.1, 0.005, K.surface('plain', 0x1e2426, { rough: 0.3 }), 20), 0, 0.09, 0));
  for (const s of [-1, 1]) g.add(K.box(0.03, 0.26, 0.03, timber(), 0.006, s * 0.12, 0.0, 0));
  g.add(K.rod([-0.14, 0.25, 0], [0.14, 0.25, 0], 0.014, timberDark()));
  g.add(K.rod([0, 0.25, 0], [0, 0.15, 0], 0.004, K.rope(0x8a7a5a), 4));
  g.add(K.at(K.cyl(0.025, 0.02, 0.04, K.wood(0x5a4630), 10), 0, 0.12, 0));
  return g;
}
/** Flat-roofed mud-brick house: plastered walls, roof beams sticking out, a dark doorway and a parapet. */
function house(w, h, d, seed) {
  const g = K.group(), part = K.group();
  const wall = K.plaster(seed % 2 ? 0x958064 : 0x8a7860, { c2: 0x76644c }), roof = K.plaster(0x7a6a52, { c2: 0x5e503c });
  part.add(K.box(w, h, d, wall, 0.02, 0, 0, 0));
  part.add(K.box(w + 0.02, 0.03, d + 0.02, roof, 0.01, 0, h, 0));
  for (const [ww, dd, x, z] of [[w + 0.02, 0.03, 0, d / 2], [w + 0.02, 0.03, 0, -d / 2], [0.03, d + 0.02, w / 2, 0], [0.03, d + 0.02, -w / 2, 0]]) part.add(K.box(ww, 0.04, dd, wall, 0.008, x, h + 0.03, z));
  for (let i = 0; i < 4; i++) part.add(K.rod([-w / 2 + 0.07 + i * (w - 0.14) / 3, h - 0.04, d / 2 - 0.04], [-w / 2 + 0.07 + i * (w - 0.14) / 3, h - 0.04, d / 2 + 0.05], 0.012, timberDark(), 6));
  part.add(K.box(0.1, 0.17, 0.01, K.surface('plain', 0x2a2018, { rough: 0.9 }), 0.003, -w * 0.2, 0, d / 2 + 0.002));
  part.add(K.box(0.06, 0.05, 0.01, K.surface('plain', 0x2a2018, { rough: 0.9 }), 0.003, w * 0.25, h * 0.55, d / 2 + 0.002));
  // an awning of cloth on poles by the door and a few sacks on the roof
  part.add(K.box(0.16, 0.012, 0.1, K.cloth(0x8a7a5a), 0.004, -w * 0.2, 0.2, d / 2 + 0.05));
  for (const s of [-1, 1]) part.add(K.cyl(0.007, 0.007, 0.2, timberDark(), 5, -w * 0.2 + s * 0.07, 0, d / 2 + 0.095));
  const sk = K.sack(K.sandbagCloth(0x9a8a66), 0.09, 0.05, 0.06); sk.position.set(w * 0.2, h + 0.055, -0.05); part.add(sk);
  part.rotation.y = K.yawFor(0, 1);
  g.add(part);
  return g;
}
/** Beehive granary: a domed mud store on a low plinth with a hatch near the top and a ladder. */
function granary() {
  const g = K.group(), m = K.plaster(0x9a8668, { c2: 0x7a684e });
  g.add(K.bcyl(0.24, 0.06, K.mudBrick(0x7e6a52), 0.01, 20));
  g.add(K.at(K.lathe([[0.2, 0], [0.22, 0.12], [0.2, 0.3], [0.14, 0.44], [0.06, 0.52], [0, 0.54]], m, 24), 0, 0.06, 0));
  g.add(K.at(K.box(0.07, 0.06, 0.03, K.wood(0x4e3c28), 0.006, 0, 0.0, 0), 0.0, 0.45, 0.13));
  g.children[g.children.length - 1].rotation.x = -0.6;
  g.add(K.ladder([0.12, 0.06, 0.24], [0.08, 0.5, 0.12], 0.06, timberDark()));
  return g;
}
/** Potter's kiln: a squat round mud-brick kiln with a glowing fire mouth and a smoke hole, firewood stacked by it. */
function kiln() {
  const g = K.group(), m = K.mudBrick(0x8a6a50, { c2: 0x6a5038 });
  g.add(K.lathe([[0.24, 0], [0.25, 0.1], [0.22, 0.24], [0.14, 0.34], [0.08, 0.37], [0.08, 0.4], [0.05, 0.4], [0.05, 0.34]], m, 24));
  g.add(K.at(K.cyl(0.05, 0.05, 0.01, K.surface('plain', 0x1a1410), 12), 0, 0.37, 0));
  const mouth = K.box(0.1, 0.08, 0.02, K.glow(0xff8a2a, 2.2), 0.01, 0, 0.0, 0.235); g.add(mouth);
  g.add(K.box(0.14, 0.03, 0.06, m, 0.008, 0, 0.08, 0.235));
  for (let i = 0; i < 5; i++) { const l = K.log(0.022, 0.2, K.bark(0x5a4836), K.wood(0x9a7a56)); l.rotation.y = Math.PI / 2; l.position.set(-0.32, 0.022 + (i > 2 ? 0.04 : 0), 0.05 + (i % 3) * 0.045 + (i > 2 ? 0.02 : 0)); g.add(l); }
  return g;
}
/** Stacked squared stone blocks from the quarry. */
function blocks(seed) {
  const r = K.rng(seed), g = K.group(), cols = [0x7a7264, 0x847a6a, 0x6e665a];
  const put = (x, y, z, w, h, d) => { const b = K.box(w, h, d, K.masonry(cols[Math.floor(r() * 3)], { size: 0.2, c2: 0x5a544a }), 0.015, x, y, z); b.rotation.y = (r() - 0.5) * 0.2; g.add(b); };
  put(-0.1, 0, 0, 0.18, 0.1, 0.14); put(0.1, 0, 0.02, 0.18, 0.1, 0.14); put(0.0, 0.1, 0.01, 0.18, 0.09, 0.13);
  put(-0.05, 0, -0.17, 0.16, 0.1, 0.12); put(0.16, 0, -0.16, 0.12, 0.08, 0.12);
  return g;
}
/** Rows of fresh pots drying on planks. */
function potRows() {
  const g = K.group(), pl = K.planks(0x6a5236, { axis: 'x' });
  for (const z of [-0.08, 0.1]) {
    g.add(K.box(0.36, 0.03, 0.09, pl, 0.006, 0, 0, z));
    for (let i = 0; i < 4; i++) { const p = pot(K.terracotta(i % 2 ? 0x9a6a48 : 0xa8764e), 0.75); p.position.set(-0.13 + i * 0.087, 0.03, z); g.add(p); }
  }
  return g;
}
