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
  // clover and wildflowers: sparse, muted, in drifts
  T.fn((x, y, c, gx, gy) => {
    const drift = K.smoothstep(0.62, 0.75, K.fbm2(x * 0.9 + 31, y * 0.9 - 7, 3));
    if (drift <= 0) return;
    const h = K.hash2(gx * 7 + 3, gy * 5 + 1);
    if (h > 1 - 0.035 * drift) { const w = K.hash2(gx, gy * 3) > 0.5; c[0] = w ? 196 : 200; c[1] = w ? 196 : 180; c[2] = w ? 180 : 92; }
    else { const k = 0.12 * drift; c[0] *= 1 - k; c[1] *= 1 - k * 0.4; c[2] *= 1 - k; }
  });
  // ---- ground of the three scenery plots ----
  T.patches([
    { x: 7.5, y: 0.45, r: 2.7, ry: 0.65, kind: 'leaves', strength: 0.55 },
    { x: 7.6, y: 0.3, r: 2.4, ry: 0.4, kind: 'rock', strength: 0.5 },
    { x: 9.5, y: 1.45, r: 0.55, ry: 0.5, kind: 'leaves', strength: 0.5 },
    { x: 1.0, y: 13.35, r: 1.05, ry: 0.85, kind: 'earth', strength: 0.85 },
    { x: 1.05, y: 13.5, r: 0.8, ry: 0.55, kind: 'gravel', strength: 0.6 },
    { x: 9.1, y: 13.3, r: 1.0, ry: 0.85, kind: 'moss', strength: 0.6 },
    { x: 8.5, y: 13.7, r: 0.55, ry: 0.4, kind: 'rock', strength: 0.6 },
  ]);
  pond(T, 9.05, 13.25, 0.42, 0.28);
  T.stream(STREAM, { width: 0.2, bank: 0.11 });
  T.road(B.path, { kind: 'asphalt', width: 0.66 });
  // the road continues off the board at both ends
  T.road([[1.5, -1.4], [1.5, -0.2]], { kind: 'asphalt', width: 0.66 });
  T.road([[4.5, 13.8], [4.5, 15.0]], { kind: 'asphalt', width: 0.66 });
  T.darken([[-0.3, -0.05], [10.3, -0.05]], 0.12, 0.25);

  // ---- ridge along the north edge, cut by the road (the entrance) ----
  const ridgeL = [[-0.6, -0.6], [-0.1, -0.42], [0.55, -0.4], [0.95, -0.48]];
  const ridgeR = [[2.05, -0.48], [2.5, -0.4], [3.4, -0.42], [4.4, -0.46], [5.5, -0.4], [6.6, -0.45], [7.7, -0.4], [8.8, -0.46], [10.6, -0.42]];
  for (const [pts, seed, cx] of [[ridgeL, 11, 0.2], [ridgeR, 13, 5.0]]) {
    const local = pts.map(([x, y]) => [x - cx, y + 0.35]);
    const m = K.ridge(local, K.boardToWorld, { width: 0.26, height: 0.42, seed, boulders: 3, shrubs: 3 });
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
  // ---- scenery plots (never buildable, filled in every age) ----
  // north-east: a wooded crag; the ridge rises into a rock knoll with a stand of trees
  {
    const crest = [[5.5, 0.2], [6.3, 0.12], [7.2, 0.22], [8.1, 0.1], [9.0, 0.22], [9.6, 0.45], [9.62, 1.15]];
    const local = crest.map(([x, y]) => [x - 7.5, y - 0.5]);
    B.place(K.ridge(local, K.boardToWorld, { width: 0.24, height: 0.55, seed: 21, boulders: 0, shrubs: 3 }), 7.5, 0.5, { name: 'NE crag', ss: 2, sort: 0.2 });
    const trees = [[5.45, 0.55, 'c', 1.05], [6.25, 0.8, 'd', 1.0], [6.9, 0.42, 'c', 1.15], [7.6, 0.75, 'd', 1.05], [8.35, 0.5, 'c', 1.2],
      [9.05, 0.8, 'd', 1.0], [9.55, 0.35, 'c', 1.1], [9.45, 1.62, 'c', 1.0], [5.9, 0.35, 'd', 0.9], [8.75, 0.25, 'd', 1.0]];
    trees.forEach(([x, y, k, sz], i) => B.place(k === 'c' ? K.conifer(60 + i, sz) : K.tree(80 + i * 5, sz), x, y, { name: 'NE tree', sort: y }));
    [[5.2, 0.85], [7.15, 0.88], [8.1, 0.92], [9.8, 1.85]].forEach(([x, y], i) => B.place(K.bush(120 + i, 1.3), x, y, { name: 'NE bush', sort: y }));
    B.place(K.rocks(31, 5, 0.18, 0.08), 6.6, 0.85, { name: 'NE rocks', sort: 0.85 });
  }
  // south-west: a small farm depot (shed, silo, bales, fence) on its own yard
  B.place(K.scale(farm(), 1.35), 1.02, 13.28, { name: 'SW farm', ss: 2, sort: 13.28 });
  [[0.25, 12.4], [1.8, 12.55]].forEach(([x, y], i) => B.place(K.tree(140 + i * 3, 0.85), x, y, { name: 'SW tree', sort: y }));
  // south-east: a rock field around a pond with reeds and two pines
  B.place(K.rocks(41, 7, 0.26, 0.1), 8.45, 13.6, { name: 'SE rocks', sort: 13.6 });
  B.place(K.rocks(42, 4, 0.16, 0.08), 9.6, 13.75, { name: 'SE rocks', sort: 13.75 });
  B.place(K.rock(43, 0.16, 0.75), 8.4, 13.25, { name: 'SE boulder', sort: 13.25 });
  [[9.5, 12.45, 1.05], [9.78, 13.05, 0.9]].forEach(([x, y, sz], i) => B.place(K.conifer(150 + i, sz), x, y, { name: 'SE pine', sort: y }));
  B.place(reeds(7), 8.75, 13.45, { name: 'SE reeds', sort: 13.45 });
  B.place(reeds(8), 9.35, 13.1, { name: 'SE reeds', sort: 13.1 });

  // low shrubs along the wall
  [[0.6, 14.12], [1.9, 14.1], [8.2, 14.1], [9.4, 14.12], [6.3, 14.1]].forEach(([x, y], i) => B.place(K.bush(40 + i, 1.4), x, y + 0.02, { name: 'shrub', sort: y }));

  // low shrubs and white marker posts on the free outer corners of the lane's turns (lane tiles)
  const W = [[1, -1.3], [1, 2], [8, 2], [8, 5], [1, 5], [1, 8], [8, 8], [8, 11], [4, 11], [4, 14.3]];
  for (let i = 1; i < W.length - 1; i++) {
    const [c, r] = W[i];
    const d1 = [Math.sign(W[i][0] - W[i - 1][0]), Math.sign(W[i][1] - W[i - 1][1])], d2 = [Math.sign(W[i + 1][0] - c), Math.sign(W[i + 1][1] - r)];
    const ox = d1[0] - d2[0], oy = d1[1] - d2[1];
    const x = c + 0.5 + ox * 0.37, y = r + 0.5 + oy * 0.37;
    B.place(cornerDressing(i), x, y, { name: 'corner shrub', sort: y });
  }
  // flat rock outcrops on open ground (allowed on tiles: they do not stand)
  [[7.3, 3.6, 0.16], [0.4, 6.6, 0.13], [9.4, 9.6, 0.15], [2.6, 12.9, 0.12], [3.7, 1.2, 0.18], [0.35, 4.4, 0.16],
   [6.6, 6.35, 0.12], [9.5, 6.0, 0.14], [2.3, 9.6, 0.13], [7.6, 9.7, 0.17], [5.8, 13.6, 0.14], [4.3, 7.3, 0.1]]
    .forEach(([x, y, s], i) => B.place(K.outcrop(70 + i, s), x, y, { flat: true, name: 'outcrop', sort: y - 1 }));
  // a few small stones by each outcrop
  [[3.95, 1.35], [7.45, 9.9]].forEach(([x, y], i) => B.place(K.rocks(200 + i, 4, 0.12, 0.035, { fade: true }), x, y, { flat: true, name: 'pebbles', sort: y - 1 }));
}

/** A shrub clump with two white-and-red marker posts (fits the free corner of a lane tile). */
function cornerDressing(seed) {
  const g = K.group(K.bush(90 + seed, 1.0));
  const post = K.paint(0xd8d6ce, { panels: 0 }), band = K.paint(0xa8261c, { panels: 0 });
  for (const [x, z] of [[0.07, 0.05], [-0.06, 0.08]]) {
    g.add(K.box(0.022, 0.12, 0.022, post, 0.004, x, 0, z));
    g.add(K.box(0.024, 0.025, 0.024, band, 0.003, x, 0.085, z));
  }
  return g;
}

/** A small pond painted into the ground: muddy bank, dark water, a few highlights. */
function pond(T, cx, cy, rx, ry) {
  T.fn((x, y, c, gx, gy) => {
    const n = (K.fbm2(x * 3 + 7, y * 3, 3) - 0.5) * 0.35;
    const d = Math.hypot((x - cx) / rx, (y - cy) / ry) + n;
    if (d > 1.35) return;
    const bank = K.smoothstep(1.35, 1.0, d), water = K.smoothstep(1.02, 0.94, d), deep = K.smoothstep(0.9, 0.3, d);
    const sp = K.hash2(gx, gy);
    for (let i = 0; i < 3; i++) c[i] = c[i] + ([78, 70, 54][i] + (sp - 0.5) * 20 - c[i]) * bank * 0.75;
    const w = [K.mix(70, 34, deep), K.mix(92, 58, deep), K.mix(88, 66, deep)];
    const hl = (sp > 0.985 ? 40 : 0) + K.smoothstep(0.6, 0.8, K.noise2(x * 9 - y * 4, y * 20)) * 18;
    for (let i = 0; i < 3; i++) c[i] = c[i] + (w[i] + hl - c[i]) * water;
  }, cx - rx * 1.6, cy - ry * 1.6, cx + rx * 1.6, cy + ry * 1.6);
}
/** A clump of reeds and rushes. */
function reeds(seed) {
  const g = K.group(), r = K.rng(seed), m = K.thatch(0x6f7a3e, { c2: 0x4a5428, grime: 0.2 }), head = K.hide(0x5a3e26);
  for (let i = 0; i < 16; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 0.09, h = 0.12 + r() * 0.12;
    const x = Math.cos(a) * d, z = Math.sin(a) * d, lean = (r() - 0.5) * 0.05;
    g.add(K.rod([x, 0, z], [x + lean, h, z + lean], 0.005, m, 4));
    if (r() < 0.35) g.add(K.at(K.cyl(0.011, 0.011, 0.04, head, 6), x + lean, h - 0.02, z + lean));
  }
  return g;
}
/** Small farm depot: a shed with a corrugated gable roof, a grain silo, hay bales and a fence. Front faces the camera. */
function farm() {
  const g = K.group();
  const wallM = K.paint(0x8c8a78, { panels: 0.16, rough: 0.75 }), roof = K.surface('planks', 0x52575c, { axis: 'z', size: 0.022, metal: 0.35, rough: 0.55, grime: 0.55, c2: 0x3a3e42 });
  const trimM = K.paint(0x5c4632, { panels: 0 }), conc = K.concrete(0x6f6b63), silo = K.steel(0x9aa1a6, { rough: 0.45 }), hay = K.thatch(0xa48a52, { axis: 'x' });
  const part = K.group();
  part.add(K.box(0.9, 0.04, 0.6, conc, 0.01, -0.12, 0, 0));
  part.add(K.box(0.78, 0.34, 0.5, wallM, 0.012, -0.15, 0.04, 0));
  part.add(K.profile([[-0.3, 0.38], [0.3, 0.38], [0.0, 0.58]], 0.86, roof, 0.008).translateX(-0.15));
  part.add(K.box(0.24, 0.26, 0.012, K.paint(0x4a3c2e, { panels: 0.08 }), 0.004, -0.2, 0.04, 0.256)); // big door
  part.add(K.box(0.26, 0.02, 0.02, trimM, 0.004, -0.2, 0.3, 0.258));
  for (const x of [-0.45, 0.08]) part.add(K.box(0.09, 0.07, 0.012, K.glass(0x2e3e48), 0.003, x, 0.2, 0.256));
  // silo with a conical cap, bands and a ladder
  part.add(K.at(K.lathe([[0, 0], [0.13, 0], [0.13, 0.7], [0.1, 0.78], [0.02, 0.82], [0, 0.82]], silo, 24), 0.4, 0, -0.06));
  for (const y of [0.18, 0.38, 0.58]) part.add(K.at(K.torus(0.133, 0.006, K.steel(0x6e757a), 24), 0.4, y, -0.06));
  part.add(K.ladder([0.4, 0.02, 0.075], [0.4, 0.72, 0.075], 0.04, K.steel(0x5a6066)));
  // hay bales and a fence along the yard
  for (const [x, z] of [[0.18, 0.34], [0.3, 0.3], [0.24, 0.42]]) { const b = K.barrel(0.06, 0.1, hay, 14); b.rotation.y = Math.PI / 2; b.position.set(x - 0.05, 0.06, z); part.add(b); }
  for (let i = 0; i < 6; i++) part.add(K.box(0.02, 0.1, 0.02, K.wood(0x6b5034), 0.004, -0.62 + i * 0.14, 0, 0.42));
  part.add(K.box(0.72, 0.016, 0.012, K.wood(0x6b5034, { axis: 'x' }), 0.003, -0.27, 0.075, 0.42));
  part.rotation.y = K.yawFor(0, 1);
  g.add(part);
  return g;
}

/** Road bridge: concrete deck edges with parapet walls and railings either side of the road, abutments
 * at the four corners, the deck's south face visible over the water. The road runs along board y. */
export function bridge() {
  const g = K.group();
  const conc = K.concrete(0x726e66, { size: 0.1 }), dk = K.concrete(0x55524c), rail = K.paint(0x4d565e, { panels: 0 });
  const len = 1.0 / K.SIN_E; // world length covering 1.0 tile on screen
  const deck = K.group();
  deck.add(K.box(0.86, 0.02, len - 0.1, K.asphalt({ color: 0x2c2d2f }), 0.004, 0, -0.012, 0));
  deck.add(K.box(0.84, 0.14, 0.06, dk, 0.01, 0, -0.16, len / 2 - 0.08)); // south face of the deck over the water
  deck.rotation.y = K.yawFor(0, 1); g.add(deck);
  for (const s of [-1, 1]) {
    const part = K.group();
    part.add(K.box(0.09, 0.07, len, conc, 0.014, 0, 0, 0)); // parapet wall
    part.add(K.box(0.1, 0.018, len + 0.01, dk, 0.006, 0, 0.07, 0)); // coping
    part.add(K.box(0.07, 0.16, len - 0.16, dk, 0.012, s * 0.02, -0.16, 0)); // deck edge down to the water
    for (let i = 0; i <= 5; i++) part.add(K.box(0.016, 0.06, 0.016, rail, 0.003, 0, 0.088, -len / 2 + 0.08 + i * (len - 0.16) / 5));
    part.add(K.box(0.022, 0.016, len - 0.12, rail, 0.004, 0, 0.145, 0));
    for (const z of [-len / 2 + 0.06, len / 2 - 0.06]) part.add(K.box(0.13, 0.11, 0.13, dk, 0.014, 0, 0, z)); // abutments
    part.add(K.at(K.stencil('chevron', 0.05, 0.05, 0xd9aa1c, { n: 1 }), 0, 0.04, len / 2 + 0.001));
    part.rotation.y = K.yawFor(0, 1);
    K.atBoard(part, s * 0.42, 0);
    g.add(part);
  }
  return g;
}

/** Perimeter wall of the compound: low concrete wall with a chain-link fence, length L tiles along board x. */
export function wall(L) {
  const g = K.group();
  const conc = K.concrete(0x7e7a70, { size: 0.12 }), cap = K.concrete(0x5f5c55), post = K.steel(0x5a5f64), mesh = K.steel(0x7d838a, { rough: 0.5 });
  const part = K.group();
  part.add(K.box(L, 0.15, 0.09, conc, 0.012, 0, 0, 0));
  part.add(K.box(L + 0.01, 0.022, 0.11, cap, 0.006, 0, 0.15, 0));
  const n = Math.max(2, Math.round(L / 0.45));
  for (let i = 0; i <= n; i++) {
    const x = -L / 2 + i * L / n;
    part.add(K.box(0.06, 0.18, 0.12, cap, 0.01, x, 0, 0.0));
    part.add(K.cyl(0.009, 0.009, 0.17, post, 6, x, 0.18, 0));
  }
  for (let k = 0; k < 3; k++) part.add(K.box(L, 0.006, 0.006, mesh, 0, 0, 0.21 + k * 0.06, 0));
  for (let i = 0; i < n * 6; i++) part.add(K.box(0.004, 0.15, 0.004, mesh, 0, -L / 2 + (i + 0.5) * L / (n * 6), 0.2, 0));
  part.rotation.y = K.yawFor(0, 1); // length along board x, front facing the camera
  g.add(part);
  return g;
}

/** The defended gate: headquarters gatehouse over the road, facing the camera. Two blocky guard towers
 * with flat roofs and parapets, a heavy lintel with the operations room, open blast doors, barriers. */
export function gate() {
  const g = K.group();
  const conc = K.concrete(0x847f74, { size: 0.13 }), concD = K.concrete(0x625e57), trim = K.paint(0x34577a, { panels: 0.14 });
  const dk = K.paint(0x30343a, { panels: 0 }), glassM = K.glass(0x22364a), steelM = K.paint(0x56606a, { panels: 0.09 });
  const part = K.group();
  for (const s of [-1, 1]) {
    const t = K.group(); t.position.x = s * 0.66; t.scale.set(1.2, 1.45, 1.0); part.add(t);
    t.add(K.box(0.42, 0.06, 0.4, concD, 0.012, 0, 0, 0)); // plinth
    t.add(K.box(0.38, 0.62, 0.36, conc, 0.022, 0, 0.05, 0));
    for (const yy of [0.2, 0.38]) t.add(K.box(0.385, 0.014, 0.365, concD, 0.004, 0, yy, 0)); // floor lines
    t.add(K.box(0.4, 0.06, 0.38, trim, 0.008, 0, 0.5, 0)); // blue band
    t.add(K.box(0.42, 0.05, 0.4, concD, 0.01, 0, 0.67, 0)); // roof slab
    for (const [w, d, x, z] of [[0.42, 0.03, 0, 0.185], [0.42, 0.03, 0, -0.185], [0.03, 0.4, 0.195, 0], [0.03, 0.4, -0.195, 0]]) t.add(K.box(w, 0.05, d, conc, 0.006, x, 0.72, z)); // parapet
    t.add(K.box(0.26, 0.05, 0.012, glassM, 0.003, 0, 0.56, 0.183)); // observation slit
    t.add(K.box(0.24, 0.012, 0.014, K.glow(0xcfe4ff, 0.7), 0.002, 0, 0.585, 0.184));
    t.add(K.box(0.012, 0.05, 0.2, glassM, 0.003, -0.193, 0.56, 0.0));
    t.add(K.at(K.vent(0.12, 0.07, 0.07, K.steel(0x777c80), K.gunmetal()), -s * 0.06, 0.72, -0.06));
    t.add(K.at(K.lamp(0.026, dk, 0xfff2d0, 2.4), s * 0.12, 0.72, 0.13));
    t.add(K.at(K.stencil('bars', 0.12, 0.06, 0xd8d2bc, { n: 3 }), 0, 0.3, 0.182));
    // sandbag walls in front of each tower
    t.add(K.at(K.sackRing(0.24, 2, 10, [K.sandbagCloth(0xa8976e), K.sandbagCloth(0x968660)], 11 + s, Math.PI / 2 * -1), 0, 0, 0.0));
  }
  // lintel: operations room bridging the road
  part.add(K.box(0.9, 0.26, 0.3, conc, 0.02, 0, 0.62, -0.02));
  part.add(K.box(0.92, 0.06, 0.32, trim, 0.008, 0, 0.7, -0.02));
  part.add(K.box(0.62, 0.07, 0.012, glassM, 0.003, 0, 0.78, 0.135));
  part.add(K.box(0.58, 0.014, 0.014, K.glow(0xe8f2ff, 0.6), 0.002, 0, 0.81, 0.136));
  part.add(K.box(0.94, 0.05, 0.34, concD, 0.01, 0, 0.88, -0.02));
  part.add(K.at(K.stencil('number', 0.16, 0.08, 0xd8d2bc, { text: '01' }), 0, 0.64, 0.132));
  part.add(K.at(K.vent(0.2, 0.06, 0.1, K.steel(0x777c80), K.gunmetal()), 0.15, 0.93, -0.06));
  // open blast doors folded back along the passage
  for (const s of [-1, 1]) {
    const d = K.box(0.03, 0.54, 0.3, steelM, 0.006, s * 0.37, 0.04, -0.02);
    part.add(d);
    part.add(K.box(0.034, 0.05, 0.3, K.hazardMat(), 0.004, s * 0.37, 0.04, -0.02));
  }
  // barrier: raised boom on a post at the right of the road
  part.add(K.box(0.06, 0.2, 0.06, dk, 0.008, 0.3, 0.0, 0.22));
  const arm = K.box(0.032, 0.032, 0.55, K.hazardMat(0xd9aa1c, 0x1c1c1c, 4), 0.006, 0, 0, 0);
  arm.rotation.set(-1.15, Math.PI / 2, 0, 'YXZ'); arm.position.set(0.3, 0.19, 0.22); part.add(arm);
  // concrete road blocks staggered outside the gate
  for (const [x, z] of [[-0.3, 0.3], [0.26, 0.36]]) part.add(K.profile([[-0.06, 0], [0.06, 0], [0.025, 0.09], [-0.025, 0.09]], 0.2, conc, 0.008).translateX(x).translateZ(z));
  // flag mast with a plain blue pennant on the left tower
  part.add(K.cyl(0.009, 0.012, 0.4, K.steel(0xc9cdd1), 8, -0.72, 1.05, -0.08));
  const fl = K.flag(0.22, 0.13, K.cloth(0x2f6bb0), 0.2, 0.015); fl.position.set(-0.72, 1.38, -0.08); fl.rotation.y = -0.4; part.add(fl);
  part.rotation.y = K.yawFor(0, 1);
  g.add(part);
  return g;
}
