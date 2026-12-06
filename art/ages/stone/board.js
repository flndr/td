// Greenwood in the Stone Age: a forest clearing in daylight. Wild grass, moss and bare earth; the lane is
// a trampled game trail. A rock face with a cave mouth at the top-left (the entrance), dense forest along
// the rest of the north edge, and the camp palisade with its gateway and a bonfire along the south edge.
import * as K from '../../kit/index.js';
import { rockMat, woodMat, boneMat, ropeMat, stoneLump, stoneRing } from './lib.js';
const { THREE } = K;

// a calmer, slightly mossier grass than the kit's default, same darkness
export const BROOK = [[9.15, -0.7], [9.0, -0.1], [8.6, 0.45], [7.9, 0.82], [7.25, 1.02], [6.85, 1.1]];
const POND = [6.3, 1.12, 0.55, 0.34];
const WILD = { c: [[33, 45, 29], [43, 56, 35], [55, 66, 41]], blade: [100, 104, 74], dark: [18, 25, 16], dry: [78, 74, 50] };

export default async function board(B) {
  const T = B.ground;
  T.base(WILD, { calm: 0.7, seed: 3 });
  // large, soft areas of darker, mossier undergrowth and of drier grass: an untouched clearing
  T.fn((x, y, c) => {
    const n = K.fbm2(x * 0.45 + 17, y * 0.45 - 3, 3);
    const moss = K.smoothstep(0.55, 0.72, n) * 0.35, dry = K.smoothstep(0.42, 0.28, n) * 0.18;
    c[0] = K.mix(c[0], 30, moss); c[1] = K.mix(c[1], 44, moss); c[2] = K.mix(c[2], 24, moss);
    c[0] = K.mix(c[0], 76, dry); c[1] = K.mix(c[1], 74, dry); c[2] = K.mix(c[2], 50, dry);
    // the forest's shade falls on the first row of the clearing
    const sh = K.smoothstep(0.9, -0.1, y + (K.noise2(x * 2, 3) - 0.5) * 0.4) * (x > 3.2 ? 0.28 : 0.12);
    c[0] *= 1 - sh; c[1] *= 1 - sh; c[2] *= 1 - sh;
  });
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
  // a brook from the forest into a small pond in the clearing (painted: flat water)
  T.patches([{ x: 6.35, y: 1.15, r: 0.62, ry: 0.36, kind: 'mud', strength: 0.55 }]);
  T.stream(BROOK, { width: 0.13, bank: 0.08 });
  T.fn((x, y, c, gx, gy) => {
    const n = K.fbm2(x * 2.4 + 40, y * 2.4, 3);
    const d = Math.hypot((x - POND[0]) / POND[2], (y - POND[1]) / POND[3]) + (n - 0.5) * 0.5;
    if (d > 1.05) return;
    const bank = K.smoothstep(1.05, 0.85, d), deep = K.smoothstep(0.85, 0.2, d);
    const sp = K.hash2(gx, gy);
    const mudC = [74 + (sp - 0.5) * 20, 64 + (sp - 0.5) * 16, 48 + (sp - 0.5) * 12];
    for (let i = 0; i < 3; i++) c[i] = K.mix(c[i], mudC[i], bank * 0.8);
    if (d < 0.88) {
      const rip = K.smoothstep(0.55, 0.75, K.noise2(gx * 0.08, gy * 0.3)) * 0.35 + (sp > 0.993 ? 0.5 : 0);
      const W = [K.mix(70, 38, deep) + rip * 50, K.mix(88, 62, deep) + rip * 54, K.mix(86, 70, deep) + rip * 54];
      const e = K.smoothstep(0.88, 0.8, d);
      for (let i = 0; i < 3; i++) c[i] = K.mix(c[i], W[i], e);
      // the shaded north-west bank
      const sh = K.smoothstep(0.6, 0.86, d) * (x < POND[0] || y < POND[1] ? 0.35 : 0.1);
      for (let i = 0; i < 3; i++) c[i] *= 1 - sh;
    }
  }, POND[0] - 1, POND[1] - 0.8, POND[0] + 1, POND[1] + 0.8);
  const trail = { kind: 'trail', width: 0.58, shoulder: 0.07 };
  T.road(B.path, trail);
  T.road([[1.5, -1.2], [1.5, -0.1]], trail);
  T.road([[4.5, 13.8], [4.5, 15.0]], trail);
  T.darken([[-0.3, -0.06], [3.3, -0.06]], 0.14, 0.3);
  T.darken([[3.3, -0.04], [10.3, -0.04]], 0.2, 0.35); // the forest's shade on the clearing's edge

  // ---- the entrance: a rock face with a cave mouth over the trail ----
  const faceL = [[-0.6, -0.26], [0.0, -0.22], [0.55, -0.2], [0.98, -0.18]];
  const faceR = [[2.02, -0.18], [2.5, -0.22], [3.0, -0.26], [3.4, -0.34]];
  for (const [pts, seed, cx] of [[faceL, 21, 0.2], [faceR, 23, 2.7]]) {
    const local = pts.map(([x, y]) => [x - cx, y + 0.3]);
    const m = K.ridge(local, K.boardToWorld, { width: 0.13, height: 0.62, seed, boulders: 2, shrubs: 1.5 });
    B.place(m, cx, -0.3, { name: 'rock face', ss: 2, quality: 1, sort: -0.6 });
  }
  B.place(cave(), 1.5, -0.14, { name: 'cave', ss: 2, quality: 1, sort: -0.2 });

  // ---- the forest along the rest of the north edge (only its lower part shows) ----
  const trees = [[3.55, -0.3, 'c', 0.95], [4.15, -0.14, 't', 0.8], [4.85, -0.32, 'c', 1.0], [5.5, -0.16, 't', 0.85], [6.2, -0.3, 'c', 0.95],
    [6.85, -0.13, 't', 0.8], [7.55, -0.32, 'c', 1.0], [8.2, -0.15, 't', 0.85], [8.9, -0.3, 'c', 0.95], [9.6, -0.14, 't', 0.8], [10.05, -0.34, 'c', 1.0]];
  trees.forEach(([x, y, k, s], i) => {
    const m = k === 'c' ? K.conifer(31 + i, s) : K.tree(57 + i * 5, s, { leaves: i % 3 ? K.LEAVES.summer : K.LEAVES.dark });
    B.place(m, x, y, { name: 'tree', sort: y - 0.3 });
  });
  // undergrowth, boulders and a fallen log at the forest edge
  [[3.85, -0.08], [5.2, -0.07], [6.5, -0.08], [7.9, -0.07], [9.25, -0.13], [4.5, -0.06], [8.6, -0.13]].forEach(([x, y], i) => B.place(K.bush(70 + i, 1.3, { leaves: i % 2 ? K.LEAVES.dark : K.LEAVES.summer }), x, y, { name: 'bush', sort: y }));
  [[5.85, -0.08, 0.08], [9.95, -0.08, 0.07], [3.3, -0.1, 0.07]].forEach(([x, y, s], i) => B.place(K.rock(80 + i, s, 0.6, { fade: true }), x, y, { name: 'boulder', sort: y }));
  B.place(fallenLog(0.8, 5), 7.2, -0.1, { name: 'fallen log', sort: -0.05 });

  // ---- beside the trail: stones and ferns in the free corners of the bends (lane tiles) ----
  [[1.2, 2.82], [8.82, 2.18], [8.82, 5.82], [1.18, 5.18], [1.2, 8.82], [8.82, 8.18], [8.8, 11.8], [4.18, 11.18]].forEach(([x, y], i) => {
    B.place(i % 2 ? K.rocks(100 + i, 3, 0.04, 0.035, { fade: true }) : fern(110 + i, 0.8), x, y, { name: 'trail-side', sort: y, flat: i % 2 === 0 });
  });
  // flat stones and ferns on open ground (allowed anywhere: they do not stand)
  [[7.3, 3.5, 0.15], [0.4, 6.6, 0.12], [9.4, 9.7, 0.14], [2.6, 12.9, 0.12], [5.2, 7.4, 0.1]].forEach(([x, y, s], i) => B.place(K.outcrop(120 + i, s), x, y, { flat: true, name: 'outcrop', sort: y - 1 }));
  [[0.35, 1.4], [9.6, 0.6], [6.4, 4.4], [3.2, 7.6], [9.5, 13.4], [0.4, 12.2], [7.6, 9.6]].forEach(([x, y], i) => B.place(fern(130 + i, 1), x, y, { flat: true, name: 'fern', sort: y - 1, shadow: 0.5 }));

  // fallen branches lying in the grass (flat)
  [[2.6, 4.3, 0.3], [7.7, 7.3, 1.9], [0.6, 10.6, 0.9], [6.2, 12.6, 2.4], [3.6, 1.3, 1.2]].forEach(([x, y, a], i) => B.place(branch(140 + i, a), x, y, { flat: true, name: 'branch', sort: y - 1, shadow: 0.5 }));
  // reeds and stones on the pond's rim
  [[5.75, 1.0], [6.85, 1.32], [6.0, 1.42]].forEach(([x, y], i) => B.place(fern(150 + i, 0.7), x, y, { flat: true, name: 'pond fern', sort: y - 1, shadow: 0.4 }));

  // ---- the camp along the south edge: palisade, gateway, bonfire ----
  B.place(gate(), 4.5, 14.24, { name: 'gate', ss: 2, quality: 1, sort: 14.24 });
  for (const [x0, x1, seed] of [[-0.1, 3.62, 1], [5.38, 10.1, 2]]) B.place(palisade(x1 - x0, seed), (x0 + x1) / 2, 14.24, { name: 'palisade', sort: 14.26 });
  B.place(bonfire(), 5.68, 14.42, { name: 'bonfire', sort: 14.42, ss: 2 });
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
  hole.position.set(0, 0.0, 0.04); part.add(hole);
  const inner = new THREE.Mesh(new THREE.ShapeGeometry(holeS, 16), K.surface('plain', 0x1a1612, { rough: 1, grime: 0, edge: 0, wear: 0 }));
  inner.scale.set(1.12, 1.1, 1); inner.position.set(0, 0, 0.02); part.add(inner);
  // the trail runs in over a dark sill
  const sill = K.box(0.5, 0.004, 0.16, K.surface('plain', 0x2a241c, { rough: 1, grime: 0.3 }), 0, 0, 0, -0.06); part.add(sill);
  // jambs and lintel: big rocks around the opening
  const jamb = (x, y, z, r, s, fl) => { const m = stoneLump(s, r, fl, rk(s)); m.position.x = x; m.position.y += y; m.position.z = z; part.add(m); };
  jamb(-0.36, -0.02, -0.04, 0.13, 3, 1.4); jamb(0.36, -0.02, -0.04, 0.13, 4, 1.35);
  jamb(-0.31, 0.2, -0.04, 0.12, 5, 1.1); jamb(0.31, 0.22, -0.04, 0.12, 6, 1.1);
  jamb(0.0, 0.34, -0.03, 0.17, 8, 0.6); jamb(-0.16, 0.37, -0.07, 0.12, 9, 0.7); jamb(0.18, 0.37, -0.07, 0.12, 10, 0.7);
  jamb(-0.5, -0.03, -0.06, 0.08, 11, 0.8); jamb(0.52, -0.03, -0.05, 0.07, 12, 0.8);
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

/** A fallen branch lying flat (at most 0.04 tall), turned by a. */
export function branch(seed, a = 0) {
  const r = K.rng(seed), g = K.group(), bk = K.bark(0x55463a);
  const L = 0.35 + r() * 0.15;
  g.add(K.taper([[-L / 2, 0.012, 0], [0, 0.014, (r() - 0.5) * 0.05], [L / 2, 0.01, (r() - 0.5) * 0.06]], 0.014, 0.005, bk, 12, 6));
  for (let i = 0; i < 2; i++) { const x = (r() - 0.3) * L * 0.6, s = r() < 0.5 ? -1 : 1; g.add(K.taper([[x, 0.01, 0], [x + 0.06, 0.009, s * 0.07], [x + 0.1, 0.008, s * 0.1]], 0.007, 0.003, bk, 8, 5)); }
  g.rotation.y = a;
  return g;
}

/** A flat fern rosette (fronds lying on the ground, at most 0.04 tall). */
export function fern(seed, size = 1) {
  const r = K.rng(seed), g = K.group();
  const mats = [K.foliage(0x2e4420), K.foliage(0x364c24), K.foliage(0x2a3c1c)];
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
  const wood = K.wood(0x6a5034, { axis: 'y' }), wood2 = K.wood(0x5a4430, { axis: 'y' }), tip = K.wood(0xb09068, { axis: 'y', c2: 0x8a6a48 }), rope = ropeMat();
  const n = Math.round(L / 0.088);
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + (i + 0.5) * L / n, h = 0.4 + r() * 0.08, rr = 0.042 + r() * 0.008;
    const st = K.group(); st.position.set(x, 0, (r() - 0.5) * 0.02); st.rotation.z = (r() - 0.5) * 0.06; part.add(st);
    st.add(K.cyl(rr, rr * 1.05, h, i % 3 ? wood : wood2, 8));
    st.add(K.at(K.cyl(0.003, rr, 0.13, tip, 8), 0, h, 0));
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
    part.add(K.cyl(0.07, 0.08, 0.8, wood, 10, s * 0.4, 0, 0));
    part.add(K.at(K.cyl(0.005, 0.07, 0.12, K.wood(0x9a7a56), 10), s * 0.4, 0.8, 0));
    part.add(K.at(K.cyl(0.075, 0.075, 0.05, rope, 10), s * 0.4, 0.5, 0));
  }
  const lin = K.barrel(0.055, 1.0, woodX, 10); lin.rotation.y = Math.PI / 2; lin.position.set(-0.5, 0.66, 0.05); part.add(lin);
  // a pair of mammoth tusks crossed over the gateway
  for (const s of [-1, 1]) part.add(K.taper([[s * 0.36, 0.7, 0.07 + s * 0.012], [s * 0.28, 0.92, 0.08 + s * 0.012], [s * 0.08, 1.02, 0.08 + s * 0.012], [-s * 0.1, 0.95, 0.07 + s * 0.012]], 0.042, 0.01, ivory, 22, 10));
  // hide hangings under the lintel at the sides
  for (const s of [-1, 1]) { const f = K.box(0.1, 0.2, 0.01, hd, 0.004, s * 0.29, 0.44, 0.08); f.rotation.z = s * 0.05; part.add(f); }
  // stacked-log watch platforms either side (chunky shoulders of the gate)
  for (const s of [-1, 1]) {
    const t = K.group(); t.position.x = s * 0.66; part.add(t);
    for (let k = 0; k < 6; k++) {
      const a = (k % 2) * Math.PI / 2;
      for (const o of [-1, 1]) {
        const lg = K.barrel(0.035, 0.34, k % 2 ? woodX : K.wood(0x6e5236, { axis: 'z' }), 8);
        lg.rotation.y = a; lg.position.set(a ? -0.17 : o * 0.13, 0.035 + k * 0.065, a ? o * 0.13 : -0.17); t.add(lg);
      }
    }
    t.add(K.box(0.36, 0.03, 0.36, K.planks(0x6a5034, { axis: 'x', size: 0.07 }), 0.008, 0, 0.4, 0));
    for (const [x, z] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]]) { t.add(K.at(K.cyl(0.022, 0.024, 0.2, wood, 6), x, 0.43, z)); t.add(K.at(K.cyl(0.0, 0.024, 0.05, K.wood(0x9a7a56), 6), x, 0.63, z)); }
    // hide windbreaks on the platform
    t.add(K.box(0.3, 0.13, 0.012, hd, 0.004, 0, 0.45, -0.15));
    t.add(K.box(0.012, 0.13, 0.3, hd, 0.004, -s * 0.15, 0.45, 0));
  }
  part.rotation.y = K.yawFor(0, 1);
  part.scale.setScalar(1.12);
  g.add(part);
  return g;
}

/** The camp bonfire: a ring of stones, crossed logs and flames. */
export function bonfire() {
  const g = K.group();
  g.add(stoneRing(0.14, 9, 0.035, 9, 0, rockMat(0x5e564a)));
  const wd = K.wood(0x4a3828), ch = K.surface('plain', 0x1e1814, { rough: 1, grime: 0 });
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; g.add(K.rod([Math.cos(a) * 0.1, 0.01, Math.sin(a) * 0.1], [0, 0.12, 0], 0.016, i % 2 ? wd : ch, 6)); }
  g.add(K.at(K.sphere(0.06, K.glow(0xff6a1a, 2.4), 0, 0.03, 0, 10), 0, 0.04, 0));
  // flames: a few licking tongues, bent and of different heights
  const r = K.rng(4);
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2, d = i === 0 ? 0 : 0.045, h = i === 0 ? 0.3 : 0.14 + r() * 0.1;
    const x = Math.cos(a) * d, z = Math.sin(a) * d, bx = (r() - 0.5) * 0.06, bz = (r() - 0.5) * 0.06;
    const c = i === 0 ? 0xffc060 : [0xff7a22, 0xff9a36, 0xff6a1a][i % 3];
    g.add(K.taper([[x, 0.04, z], [x * 0.8 + bx * 0.4, 0.04 + h * 0.5, z * 0.8 + bz * 0.4], [x * 0.5 + bx, 0.04 + h, z * 0.5 + bz]], i === 0 ? 0.05 : 0.032, 0.002, K.glow(c, i === 0 ? 3.2 : 2.6), 10, 8));
  }
  for (let i = 0; i < 3; i++) g.add(K.sphere(0.008, K.glow(0xffd080, 3), (r() - 0.5) * 0.12, 0.32 + i * 0.07, (r() - 0.5) * 0.08, 6));
  return g;
}
