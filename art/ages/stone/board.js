// Greenwood in the Stone Age: a forest clearing in daylight. Wild grass, moss and bare earth; the lane is
// a trampled game trail. A rock face with a cave mouth at the top-left (the entrance), dense forest along
// the rest of the north edge, and the camp palisade with its gateway and a bonfire along the south edge.
import * as K from '../../kit/index.js';
import { rockMat, woodMat, boneMat, ropeMat, stoneLump, stoneRing } from './lib.js';
const { THREE } = K;

// a calmer, slightly mossier grass than the kit's default, same darkness
const WILD = { c: [[33, 45, 29], [43, 56, 35], [55, 66, 41]], blade: [100, 104, 74], dark: [18, 25, 16], dry: [78, 74, 50] };

export default async function board(B) {
  const T = B.ground;
  T.base(WILD, { calm: 0.7, seed: 3 });
  T.patches([
    // moss and leaf litter under the forest edge, rocky ground under the cave face
    { x: 0.9, y: -0.3, r: 1.6, ry: 0.42, kind: 'rock', strength: 0.75 },
    { x: 2.6, y: -0.25, r: 0.9, ry: 0.35, kind: 'earth', strength: 0.6 },
    { x: 5.0, y: -0.3, r: 1.8, ry: 0.4, kind: 'leaves', strength: 0.55 },
    { x: 8.4, y: -0.3, r: 1.9, ry: 0.42, kind: 'leaves', strength: 0.5 },
    { x: 6.8, y: 0.2, r: 0.8, ry: 0.3, kind: 'moss', strength: 0.55 },
    { x: 3.8, y: 0.25, r: 0.7, ry: 0.28, kind: 'moss', strength: 0.5 },
    // quiet variety on open ground
    { x: 4.3, y: 3.6, r: 0.42, ry: 0.3, kind: 'earth', strength: 0.55 },
    { x: 7.1, y: 6.7, r: 0.4, kind: 'moss', strength: 0.6 },
    { x: 2.5, y: 6.9, r: 0.35, kind: 'moss', strength: 0.55 },
    { x: 0.45, y: 3.3, r: 0.35, ry: 0.5, kind: 'moss', strength: 0.5 },
    { x: 9.4, y: 3.9, r: 0.4, kind: 'earth', strength: 0.45 },
    { x: 5.6, y: 9.6, r: 0.45, ry: 0.3, kind: 'moss', strength: 0.5 },
    { x: 9.3, y: 12.6, r: 0.5, ry: 0.35, kind: 'earth', strength: 0.5 },
    { x: 1.8, y: 10.4, r: 0.4, kind: 'leaves', strength: 0.35 },
    { x: 2.2, y: 12.8, r: 0.5, ry: 0.35, kind: 'moss', strength: 0.5 },
    { x: 6.9, y: 12.9, r: 0.35, kind: 'earth', strength: 0.4 },
    // the camp's trampled ground along the south edge
    { x: 4.5, y: 14.45, r: 2.6, ry: 0.32, kind: 'earth', strength: 0.75 },
    { x: 1.0, y: 14.45, r: 1.4, ry: 0.25, kind: 'earth', strength: 0.5 },
    { x: 8.6, y: 14.45, r: 1.6, ry: 0.25, kind: 'earth', strength: 0.5 },
    { x: 5.6, y: 14.45, r: 0.35, ry: 0.15, kind: 'scorch', strength: 0.6 },
  ]);
  // a wet hollow beside the trail
  T.patches([{ x: 8.5, y: 6.5, r: 0.22, ry: 0.12, kind: 'mud', strength: 0.8 }]);
  // tiny pale flowers and seed heads in the grass: sparse, calm (the meadow of an untouched land)
  T.fn((x, y, c, gx, gy) => {
    const n = K.noise2(x * 0.9 + 5, y * 0.9);
    if (n < 0.62) return;
    const h = K.hash2(gx * 7 + 3, gy * 5 + 1);
    if (h > 0.996) { c[0] = c[0] * 0.4 + 170; c[1] = c[1] * 0.4 + 160; c[2] = c[2] * 0.4 + 120; }
    else if (h > 0.992) { c[0] = c[0] * 0.5 + 110; c[1] = c[1] * 0.5 + 100; c[2] = c[2] * 0.5 + 60; }
  });
  const trail = { kind: 'trail', width: 0.6 };
  T.road(B.path, trail);
  T.road([[1.5, -1.2], [1.5, -0.1]], trail);
  T.road([[4.5, 13.8], [4.5, 15.0]], trail);
  T.darken([[-0.3, -0.06], [3.3, -0.06]], 0.14, 0.3);
  T.darken([[3.3, -0.04], [10.3, -0.04]], 0.2, 0.35); // the forest's shade on the clearing's edge

  // ---- the entrance: a rock face with a cave mouth over the trail ----
  const faceL = [[-0.6, -0.42], [0.0, -0.33], [0.55, -0.3], [0.95, -0.36]];
  const faceR = [[2.05, -0.36], [2.5, -0.3], [3.1, -0.36], [3.6, -0.45]];
  for (const [pts, seed, cx] of [[faceL, 21, 0.2], [faceR, 23, 2.8]]) {
    const local = pts.map(([x, y]) => [x - cx, y + 0.35]);
    const m = K.ridge(local, K.boardToWorld, { width: 0.26, height: 0.5, seed, boulders: 2, shrubs: 2 });
    B.place(m, cx, -0.35, { name: 'rock face', ss: 2, quality: 1, sort: -0.6 });
  }
  B.place(cave(), 1.5, -0.36, { name: 'cave', ss: 2, quality: 1, sort: -0.5 });

  // ---- the forest along the rest of the north edge ----
  const trees = [[3.5, -0.48, 'c', 1.15], [4.2, -0.4, 't', 1.05], [4.95, -0.5, 'c', 1.2], [5.6, -0.42, 't', 1.1], [6.35, -0.48, 'c', 1.15],
    [7.05, -0.4, 't', 1.0], [7.8, -0.5, 'c', 1.2], [8.5, -0.42, 't', 1.1], [9.25, -0.48, 'c', 1.15], [9.9, -0.4, 't', 1.0], [0.3, -0.52, 'c', 1.1], [2.9, -0.52, 't', 1.0]];
  trees.forEach(([x, y, k, s], i) => {
    const m = k === 'c' ? K.conifer(31 + i, s) : K.tree(57 + i * 5, s, { leaves: i % 3 ? K.LEAVES.summer : K.LEAVES.dark });
    B.place(m, x, y, { name: 'tree', sort: y - 0.3 });
  });
  // undergrowth, boulders and a fallen log at the forest edge
  [[3.85, -0.2], [5.3, -0.18], [6.7, -0.2], [8.15, -0.17], [9.6, -0.2], [4.6, -0.12]].forEach(([x, y], i) => B.place(K.bush(70 + i, 1.5, { leaves: K.LEAVES.dark }), x, y, { name: 'bush', sort: y }));
  [[6.0, -0.16, 0.08], [8.9, -0.14, 0.07], [3.25, -0.15, 0.06]].forEach(([x, y, s], i) => B.place(K.rock(80 + i, s, 0.6, { fade: true }), x, y, { name: 'boulder', sort: y }));
  B.place(fallenLog(0.9, 5), 7.4, -0.18, { name: 'fallen log', sort: -0.17 });
  // roots of the edge trees reaching out onto the clearing (flat)
  [[4.2, -0.05], [5.6, -0.05], [7.05, -0.05], [8.5, -0.05], [9.9, -0.08]].forEach(([x, y], i) => B.place(roots(90 + i), x, y, { flat: true, name: 'roots', sort: -0.2, shadow: 0.4 }));

  // ---- beside the trail: stones and ferns in the free corners of the bends (lane tiles) ----
  [[1.2, 2.82], [8.82, 2.18], [8.82, 5.82], [1.18, 5.18], [1.2, 8.82], [8.82, 8.18], [8.8, 11.8], [4.18, 11.18]].forEach(([x, y], i) => {
    B.place(i % 2 ? K.rocks(100 + i, 3, 0.04, 0.035, { fade: true }) : fern(110 + i, 0.8), x, y, { name: 'trail-side', sort: y, flat: i % 2 === 0 });
  });
  // flat stones and ferns on open ground (allowed anywhere: they do not stand)
  [[7.3, 3.5, 0.15], [0.4, 6.6, 0.12], [9.4, 9.7, 0.14], [2.6, 12.9, 0.12], [5.2, 7.4, 0.1]].forEach(([x, y, s], i) => B.place(K.outcrop(120 + i, s), x, y, { flat: true, name: 'outcrop', sort: y - 1 }));
  [[0.35, 1.4], [9.6, 0.6], [6.4, 4.4], [3.2, 7.6], [9.5, 13.4], [0.4, 12.2], [7.6, 9.6]].forEach(([x, y], i) => B.place(fern(130 + i, 1), x, y, { flat: true, name: 'fern', sort: y - 1, shadow: 0.5 }));

  // ---- the camp along the south edge: palisade, gateway, bonfire ----
  B.place(gate(), 4.5, 14.3, { name: 'gate', ss: 2, quality: 1, sort: 14.3 });
  for (const [x0, x1, seed] of [[-0.1, 3.62, 1], [5.38, 10.1, 2]]) B.place(palisade(x1 - x0, seed), (x0 + x1) / 2, 14.34, { name: 'palisade', sort: 14.34 });
  B.place(bonfire(), 5.62, 14.46, { name: 'bonfire', sort: 14.46, ss: 2 });
}

/** The cave mouth: a dark opening in a rock mass, framed by boulders, facing the camera. */
export function cave() {
  const g = K.group(), part = K.group();
  const rk = (s) => rockMat([0x6b6152, 0x625a4c, 0x75695a][s % 3], { grime: 0.4 });
  // the mass behind
  const mass = K.lumpy(new THREE.IcosahedronGeometry(0.5, 4), 0.09, 3.5, 7, 1);
  const mm = new THREE.Mesh(mass, rk(0)); mm.scale.set(1.25, 0.95, 0.6); mm.position.set(0, 0.12, -0.32); part.add(mm);
  // the opening: a dark arch with a soft inner shade
  const holeS = new THREE.Shape(); holeS.moveTo(-0.27, 0); holeS.quadraticCurveTo(-0.3, 0.36, 0, 0.4); holeS.quadraticCurveTo(0.3, 0.36, 0.27, 0); holeS.lineTo(-0.27, 0);
  const hole = new THREE.Mesh(new THREE.ShapeGeometry(holeS, 16), K.surface('plain', 0x0a0908, { rough: 1, grime: 0, edge: 0, wear: 0 }));
  hole.position.set(0, 0.0, 0.0); part.add(hole);
  const inner = new THREE.Mesh(new THREE.ShapeGeometry(holeS, 16), K.surface('plain', 0x1a1612, { rough: 1, grime: 0, edge: 0, wear: 0 }));
  inner.scale.set(1.12, 1.1, 1); inner.position.set(0, 0, -0.02); part.add(inner);
  // the trail runs in over a dark sill
  const sill = K.box(0.5, 0.004, 0.16, K.surface('plain', 0x2a241c, { rough: 1, grime: 0.3 }), 0, 0, 0, -0.06); part.add(sill);
  // jambs and lintel: big rocks around the opening
  const jamb = (x, y, z, r, s, fl) => { const m = stoneLump(s, r, fl, rk(s)); m.position.x = x; m.position.y += y; m.position.z = z; part.add(m); };
  jamb(-0.36, -0.02, 0.02, 0.15, 3, 1.3); jamb(0.36, -0.02, 0.02, 0.15, 4, 1.25);
  jamb(-0.3, 0.2, 0.0, 0.12, 5, 1.1); jamb(0.3, 0.22, 0.0, 0.12, 6, 1.1);
  jamb(0.0, 0.33, 0.0, 0.17, 8, 0.6); jamb(-0.15, 0.36, -0.05, 0.12, 9, 0.7); jamb(0.17, 0.36, -0.05, 0.12, 10, 0.7);
  jamb(-0.5, -0.03, 0.08, 0.08, 11, 0.8); jamb(0.52, -0.03, 0.1, 0.07, 12, 0.8);
  // moss and a few hanging roots on the lintel
  const mossM = K.foliage(0x3e5226);
  for (const [x, z] of [[-0.12, 0.05], [0.1, 0.06], [0.28, 0.02]]) { const m = K.sphere(0.05, mossM, x, 0.47, z, 10); m.scale.y = 0.4; part.add(m); }
  for (const x of [-0.12, 0.04, 0.15]) part.add(K.taper([[x, 0.4, 0.05], [x + 0.01, 0.3, 0.07], [x - 0.01, 0.22, 0.06]], 0.006, 0.002, K.bark(0x4a3a2a), 8, 5));
  part.rotation.y = K.yawFor(0, 1);
  g.add(part);
  return g;
}

/** A fallen, mossy log of length L lying along board x. */
export function fallenLog(L, seed) {
  const g = K.group(), part = K.group();
  const lg = K.log(0.06, L, K.bark(0x4e3e2c), K.wood(0x8a6a48, { axis: 'z' })); lg.position.set(0, 0.05, -L / 2); part.add(lg);
  for (let i = 0; i < 4; i++) { const m = K.sphere(0.035, K.foliage(0x435a28), 0, 0.1, -L / 2 + 0.15 + i * L / 4.5, 8); m.scale.set(1, 0.4, 1.4); part.add(m); }
  part.add(K.rod([0, 0.07, L * 0.2], [0.06, 0.16, L * 0.25], 0.012, K.bark(0x4e3e2c)));
  part.rotation.y = K.yawFor(1, 0) + 0.08;
  g.add(part);
  void seed;
  return g;
}

/** Flat surface roots spreading south from a tree at the forest edge (at most 0.03 tall). */
export function roots(seed) {
  const r = K.rng(seed), g = K.group(), bk = K.bark(0x4a3a2a);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * (0.15 + 0.7 * r());
    const [dx, dz] = K.boardToWorld(Math.cos(a), Math.sin(a));
    const L = 0.25 + r() * 0.3;
    const pts = [];
    for (let k = 0; k <= 4; k++) { const t = k / 4, w = (r() - 0.5) * 0.06; pts.push([dx * L * t + dz * w, 0.012 - t * 0.006, dz * L * t - dx * w]); }
    const m = K.taper(pts, 0.022, 0.006, bk, 16, 6); m.scale.y = 0.6; g.add(m);
  }
  return g;
}

/** A flat fern rosette (fronds lying on the ground, at most 0.04 tall). */
export function fern(seed, size = 1) {
  const r = K.rng(seed), g = K.group();
  const mats = [K.foliage(0x3e5a26), K.foliage(0x4a6a2e), K.foliage(0x35501f)];
  const n = 6 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + r() * 0.4, L = (0.07 + r() * 0.04) * size;
    const f = K.group(); f.rotation.y = a; g.add(f);
    const frond = K.sphere(1, mats[i % 3], 0, 0.012, L * 0.55, 8); frond.scale.set(0.018 * size, 0.006, L * 0.55); frond.rotation.x = -0.12; f.add(frond);
    for (let k = 0; k < 3; k++) { const lf = K.sphere(1, mats[(i + k) % 3], 0, 0.014, L * (0.25 + k * 0.22), 6); lf.scale.set(0.03 * size * (1 - k * 0.25), 0.005, 0.012 * size); f.add(lf); }
  }
  return g;
}

/** Palisade: sharpened log stakes lashed to a rail, length L tiles along board x, facing the camera. */
export function palisade(L, seed) {
  const r = K.rng(seed), g = K.group(), part = K.group();
  const wood = K.wood(0x6a5034, { axis: 'y' }), wood2 = K.wood(0x5a4430, { axis: 'y' }), tip = K.wood(0x9a7a56, { axis: 'y' }), rope = ropeMat();
  const n = Math.round(L / 0.09);
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + (i + 0.5) * L / n, h = 0.36 + r() * 0.08, rr = 0.04 + r() * 0.008;
    const st = K.group(); st.position.set(x, 0, (r() - 0.5) * 0.02); st.rotation.z = (r() - 0.5) * 0.06; part.add(st);
    st.add(K.cyl(rr, rr * 1.05, h, i % 3 ? wood : wood2, 8));
    st.add(K.at(K.cyl(0.004, rr, 0.08, tip, 8), 0, h, 0));
  }
  part.add(K.box(L, 0.03, 0.03, K.wood(0x5a4430, { axis: 'x' }), 0.01, 0, 0.2, 0.045));
  for (let i = 0; i < n; i += 3) part.add(K.box(0.03, 0.045, 0.035, rope, 0.008, -L / 2 + (i + 0.5) * L / n, 0.19, 0.05));
  // earth bank at the foot
  part.add(K.box(L, 0.04, 0.12, K.surface('stone', 0x5a4c3a, { grime: 0.6, c2: 0x4a3e30, fadeBase: 0.03 }), 0.03, 0, -0.01, 0.02));
  part.rotation.y = K.yawFor(0, 1);
  g.add(part);
  return g;
}

/** The camp gateway: two big posts topped with crossed tusks and a lintel, flanked by stacked-log
 *  watch platforms; open in the middle for the trail. Faces the camera. */
export function gate() {
  const g = K.group(), part = K.group();
  const wood = K.wood(0x6a5034, { axis: 'y' }), woodX = K.wood(0x5e4630, { axis: 'z' }), rope = ropeMat(), ivory = K.bone(0xe2d6b8), hd = K.hide(0x8a6a48);
  // gate posts and lintel
  for (const s of [-1, 1]) {
    part.add(K.cyl(0.06, 0.07, 0.72, wood, 10, s * 0.4, 0, 0));
    part.add(K.at(K.cyl(0.005, 0.06, 0.1, K.wood(0x9a7a56), 10), s * 0.4, 0.72, 0));
    part.add(K.at(K.cyl(0.075, 0.075, 0.05, rope, 10), s * 0.4, 0.5, 0));
  }
  const lin = K.barrel(0.05, 1.0, woodX, 10); lin.rotation.y = Math.PI / 2; lin.position.set(-0.5, 0.58, 0.04); part.add(lin);
  // a pair of mammoth tusks crossed over the gateway
  for (const s of [-1, 1]) part.add(K.taper([[s * 0.34, 0.62, 0.06], [s * 0.22, 0.86, 0.08], [s * 0.02, 0.95, 0.08], [-s * 0.12, 0.88, 0.07]], 0.04, 0.01, ivory, 22, 10));
  // hide hangings under the lintel at the sides
  for (const s of [-1, 1]) { const f = K.box(0.12, 0.18, 0.01, hd, 0.004, s * 0.28, 0.38, 0.07); f.rotation.z = s * 0.05; part.add(f); }
  // stacked-log watch platforms either side (chunky shoulders of the gate)
  for (const s of [-1, 1]) {
    const t = K.group(); t.position.x = s * 0.66; part.add(t);
    for (let k = 0; k < 4; k++) {
      const a = (k % 2) * Math.PI / 2;
      for (const o of [-1, 1]) {
        const lg = K.barrel(0.035, 0.34, k % 2 ? woodX : K.wood(0x6e5236, { axis: 'z' }), 8);
        lg.rotation.y = a; lg.position.set(a ? -0.17 : o * 0.13, 0.035 + k * 0.065, a ? o * 0.13 : -0.17); t.add(lg);
      }
    }
    t.add(K.box(0.34, 0.03, 0.34, K.planks(0x6a5034, { axis: 'x', size: 0.07 }), 0.008, 0, 0.27, 0));
    for (const [x, z] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) t.add(K.at(K.cyl(0.02, 0.022, 0.16, wood, 6), x, 0.3, z));
    // a hide windbreak on the back of the platform
    t.add(K.box(0.3, 0.12, 0.01, hd, 0.004, 0, 0.31, -0.14));
  }
  part.rotation.y = K.yawFor(0, 1);
  g.add(part);
  return g;
}

/** The camp bonfire: a ring of stones, crossed logs and flames. */
export function bonfire() {
  const g = K.group();
  g.add(stoneRing(0.11, 8, 0.03, 9, 0, rockMat(0x5e564a)));
  const wd = K.wood(0x4a3828), ch = K.surface('plain', 0x1e1814, { rough: 1, grime: 0 });
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; g.add(K.rod([Math.cos(a) * 0.1, 0.01, Math.sin(a) * 0.1], [0, 0.12, 0], 0.016, i % 2 ? wd : ch, 6)); }
  g.add(K.at(K.sphere(0.06, K.glow(0xff6a1a, 2.4), 0, 0.03, 0, 10), 0, 0.04, 0));
  const fl = [[0, 0.06, 0, 0.055, 0.2, 0xff8a2a, 2.6], [0.03, 0.05, 0.02, 0.04, 0.14, 0xffb04a, 3.0], [-0.03, 0.05, -0.01, 0.035, 0.12, 0xff7020, 2.4], [0, 0.1, 0, 0.025, 0.16, 0xffd070, 3.2]];
  for (const [x, y, z, r, h, c, e] of fl) { const f = K.cyl(0.0, r, h, K.glow(c, e), 10, x, y, z); g.add(f); }
  return g;
}
