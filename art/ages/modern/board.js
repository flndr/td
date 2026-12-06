// Greenwood in the Modern Age: open country, a two-lane asphalt road along the lane, a stream with a
// road bridge, a rocky ridge along the north edge cut by the road (the entrance), and the headquarters
// compound wall with its gate facing the camera along the south edge.
import * as K from '../../kit/index.js';
const { THREE } = K;

// stream: enters from the west edge, passes under the road at tile (4, 12), leaves under the south wall
export const STREAM = [[-0.4, 11.55], [0.8, 11.75], [2.2, 12.05], [3.5, 12.3], [4.5, 12.42], [5.5, 12.6], [6.4, 13.1], [7.0, 13.8], [7.3, 14.7]];

export default async function board(B) {
  const T = B.ground;
  T.base('grass', { calm: 0.75 });
  // quiet variety: a few worn earth patches, gravel and flat rock on open ground
  T.patches([
    { x: 8.4, y: 0.6, r: 0.5, ry: 0.32, kind: 'earth', strength: 0.7 },
    { x: 0.45, y: 9.7, r: 0.35, kind: 'earth', strength: 0.6 },
    { x: 7.2, y: 6.7, r: 0.3, kind: 'moss', strength: 0.6 },
    { x: 9.2, y: 12.4, r: 0.45, kind: 'earth', strength: 0.6 },
    { x: 3.3, y: 4.3, r: 0.22, kind: 'gravel', strength: 0.5 },
    { x: 1.6, y: 13.3, r: 0.5, ry: 0.3, kind: 'earth', strength: 0.6 },
    { x: 5.6, y: 3.6, r: 0.4, ry: 0.25, kind: 'moss', strength: 0.5 },
    { x: 2.4, y: 7.0, r: 0.3, kind: 'moss', strength: 0.5 },
    { x: 9.4, y: 4.3, r: 0.35, kind: 'earth', strength: 0.45 },
    // under the ridge and the cutting: rocky, trodden ground
    { x: 0.2, y: -0.3, r: 1.2, ry: 0.4, kind: 'rock', strength: 0.75 },
    { x: 3.8, y: -0.3, r: 2.2, ry: 0.35, kind: 'rock', strength: 0.7 },
    { x: 8.0, y: -0.35, r: 2.2, ry: 0.3, kind: 'rock', strength: 0.6 },
    // the compound's gravel strip along the south edge
    { x: 2.0, y: 14.4, r: 2.4, ry: 0.28, kind: 'gravel', strength: 0.75 },
    { x: 7.8, y: 14.4, r: 2.4, ry: 0.28, kind: 'gravel', strength: 0.75 },
  ]);
  T.stream(STREAM, { width: 0.2, bank: 0.11 });
  T.road(B.path, { kind: 'asphalt', width: 0.66 });
  // the road continues off the board at both ends
  T.road([[1.5, -1.4], [1.5, -0.2]], { kind: 'asphalt', width: 0.66 });
  T.road([[4.5, 13.8], [4.5, 15.0]], { kind: 'asphalt', width: 0.66 });
  T.darken([[-0.3, -0.05], [10.3, -0.05]], 0.12, 0.25);

  // ---- ridge along the north edge, cut by the road (the entrance) ----
  const ridgeL = [[-0.6, -0.55], [-0.1, -0.33], [0.55, -0.3], [0.95, -0.42]];
  const ridgeR = [[2.05, -0.42], [2.5, -0.3], [3.4, -0.32], [4.4, -0.38], [5.5, -0.3], [6.6, -0.36], [7.7, -0.3], [8.8, -0.38], [10.6, -0.32]];
  for (const [pts, seed, cx] of [[ridgeL, 11, 0.2], [ridgeR, 13, 5.0]]) {
    const local = pts.map(([x, y]) => [x - cx, y + 0.35]);
    const m = K.ridge(local, K.boardToWorld, { width: 0.3, height: 0.42, seed, boulders: 3, shrubs: 3 });
    B.place(m, cx, -0.35, { name: 'ridge', ss: 2, quality: 1, sort: -0.6 });
  }
  // cut faces either side of the road
  for (const [x, seed] of [[0.98, 5], [2.02, 6]]) B.place(K.rocks(seed, 5, 0.12, 0.09), x, -0.3, { name: 'cutting rocks', sort: -0.3 });
  // trees behind the ridge (only their lower crowns show at the top edge)
  const trees = [[0.3, -0.5, 'c'], [3.0, -0.48, 'd'], [4.1, -0.5, 'c'], [5.3, -0.46, 'd'], [6.4, -0.5, 'c'], [7.4, -0.47, 'd'], [8.6, -0.5, 'c'], [9.6, -0.47, 'd']];
  trees.forEach(([x, y, k], i) => {
    const m = k === 'c' ? K.conifer(5 + i, 1.15) : K.tree(17 + i * 7, 1.1);
    B.place(m, x, y, { name: 'tree', sort: y - 0.3 });
  });

  // ---- bridge where the road crosses the stream (lane tile 4,12) ----
  B.place(bridge(), 4.5, 12.42, { name: 'bridge', ss: 3, sort: 12.1 });
  // culvert where the stream leaves under the south wall
  // ---- headquarters compound along the south edge ----
  B.place(gate(), 4.5, 14.28, { name: 'gate', ss: 2, quality: 1, sort: 14.28 });
  for (const [x0, x1] of [[-0.1, 3.55], [5.45, 10.1]]) {
    const w = wall(x1 - x0);
    B.place(w, (x0 + x1) / 2, 14.36, { name: 'wall', sort: 14.36 });
  }
  // low shrubs along the wall
  [[0.6, 14.12], [1.9, 14.1], [8.2, 14.1], [9.4, 14.12], [6.3, 14.1]].forEach(([x, y], i) => B.place(K.bush(40 + i, 1.4), x, y + 0.02, { name: 'shrub', sort: y }));

  // flat rock outcrops on open ground (allowed on tiles: they do not stand)
  [[7.3, 3.6, 0.16], [0.4, 6.6, 0.13], [9.4, 9.6, 0.15], [2.6, 12.9, 0.12]].forEach(([x, y, s], i) => B.place(K.outcrop(70 + i, s), x, y, { flat: true, name: 'outcrop', sort: y - 1 }));
}

/** Road bridge: a concrete deck edge and parapets on either side of the road; the road runs along the board's y. */
export function bridge() {
  const g = K.group();
  const conc = K.concrete(0x7f7b72), dk = K.concrete(0x5e5b55), rail = K.paint(0x5a636b, { panels: 0 });
  // parapets along the board's vertical: build in board space with atBoard
  for (const s of [-1, 1]) {
    const x = s * 0.4;
    const part = K.group();
    const len = 0.9 / K.SIN_E; // world length that covers 0.9 tile on screen
    part.add(K.box(0.07, 0.05, len, conc, 0.012, 0, 0, 0));
    part.add(K.box(0.075, 0.12, len - 0.1, dk, 0.01, 0, -0.12, 0));
    for (let i = 0; i <= 6; i++) part.add(K.box(0.018, 0.07, 0.018, rail, 0.003, 0, 0.05, -len / 2 + 0.05 + i * (len - 0.1) / 6));
    part.add(K.box(0.024, 0.016, len - 0.06, rail, 0.004, 0, 0.115, 0));
    for (const z of [-len / 2, len / 2]) part.add(K.box(0.1, 0.1, 0.08, dk, 0.012, 0, 0, z));
    // yaw so the parapet runs along board y
    part.rotation.y = K.yawFor(0, 1);
    K.atBoard(part, x, 0);
    g.add(part);
  }
  return g;
}

/** Perimeter wall of the compound: low concrete wall with a fence on top, length L tiles along board x. */
export function wall(L) {
  const g = K.group();
  const conc = K.concrete(0x8a857a, { size: 0.12 }), cap = K.concrete(0x6c6860), post = K.steel(0x6a6f74), mesh = K.steel(0x8b9196, { rough: 0.5 });
  const part = K.group();
  part.add(K.box(L, 0.16, 0.08, conc, 0.01, 0, 0, 0));
  part.add(K.box(L + 0.01, 0.02, 0.1, cap, 0.006, 0, 0.16, 0));
  const n = Math.max(2, Math.round(L / 0.4));
  for (let i = 0; i <= n; i++) {
    const x = -L / 2 + i * L / n;
    part.add(K.box(0.05, 0.18, 0.1, cap, 0.008, x, 0, 0.0)); // pilasters
    part.add(K.cyl(0.008, 0.008, 0.16, post, 6, x, 0.18, 0));
  }
  // chain-link: a grid of thin wires
  for (let k = 0; k < 4; k++) part.add(K.box(L, 0.005, 0.005, mesh, 0, 0, 0.2 + k * 0.045, 0));
  for (let i = 0; i < n * 5; i++) part.add(K.box(0.004, 0.14, 0.004, mesh, 0, -L / 2 + (i + 0.5) * L / (n * 5), 0.19, 0));
  part.rotation.y = K.yawFor(0, 1); // length along board x, front facing the camera
  g.add(part);
  return g;
}

/** The defended gate: a squat gatehouse over the road with an open steel gate, facing the camera. */
export function gate() {
  const g = K.group();
  const conc = K.concrete(0x8e897e, { size: 0.14 }), concD = K.concrete(0x6a665e), trim = K.paint(0x3b5e82, { panels: 0.14 });
  const dk = K.paint(0x34383d, { panels: 0 }), glassM = K.glass(0x26394a), steelM = K.steel(0x5d636a);
  const yellow = K.hazardMat();
  const part = K.group();
  // two gate towers either side of the road, octagonal, chunky
  for (const s of [-1, 1]) {
    const x = s * 0.52;
    const t = K.group(); t.position.x = x; part.add(t);
    t.add(K.octagon(0.2, 0.06, concD));
    t.add(K.box(0.3, 0.5, 0.3, conc, 0.02, 0, 0.04, 0));
    t.add(K.box(0.32, 0.05, 0.32, trim, 0.008, 0, 0.36, 0));
    t.add(K.box(0.34, 0.05, 0.34, concD, 0.01, 0, 0.54, 0));
    t.add(K.box(0.2, 0.04, 0.012, glassM, 0.003, 0, 0.44, 0.151));
    t.add(K.box(0.2, 0.012, 0.016, K.glow(0xcfe4ff, 0.6), 0.002, 0, 0.46, 0.152));
    t.add(K.at(K.vent(0.1, 0.06, 0.05, K.steel(0x777c80), K.gunmetal()), -s * 0.05, 0.59, -0.06));
    t.add(K.at(K.lamp(0.022, dk, 0xfff2d0, 2.2), s * 0.1, 0.59, 0.12));
    t.add(K.at(K.stencil('bars', 0.1, 0.05, 0xe8e2cc, { n: 3 }), 0, 0.18, 0.152));
  }
  // lintel / bridge over the road with a blue band
  part.add(K.box(0.78, 0.14, 0.26, conc, 0.02, 0, 0.42, 0));
  part.add(K.box(0.8, 0.04, 0.28, trim, 0.008, 0, 0.42, 0));
  part.add(K.box(0.6, 0.05, 0.01, K.glow(0xe8f2ff, 0.35), 0.002, 0, 0.48, 0.131));
  // open sliding gate leaves parked behind the towers, and a raised barrier arm
  for (const s of [-1, 1]) {
    part.add(K.box(0.32, 0.3, 0.025, steelM, 0.006, s * 0.6, 0.04, -0.18));
    for (let i = 0; i < 6; i++) part.add(K.box(0.012, 0.3, 0.03, K.gunmetal(), 0.003, s * (0.46 + i * 0.05), 0.04, -0.18));
  }
  const arm = K.box(0.03, 0.03, 0.5, yellow, 0.006, 0, 0, 0); arm.rotation.set(-1.1, Math.PI / 2, 0, 'YXZ'); arm.position.set(0.2, 0.22, 0.2); part.add(arm);
  part.add(K.box(0.05, 0.2, 0.05, dk, 0.008, 0.36, 0.04, 0.2));
  // flag mast with a plain blue pennant
  part.add(K.cyl(0.008, 0.011, 0.5, K.steel(0xc9cdd1), 8, -0.6, 0.58, -0.05));
  const fl = K.flag(0.2, 0.12, K.cloth(0x2f6bb0), 0.2, 0.015); fl.position.set(-0.6, 1.02, -0.05); fl.rotation.y = -0.4; part.add(fl);
  part.rotation.y = K.yawFor(0, 1); // front (+Z) faces the camera (board south)
  g.add(part);
  return g;
}
