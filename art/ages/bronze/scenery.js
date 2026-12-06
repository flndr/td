// Bronze Age standing scenery for the three scenery plots and the margins: a date-palm grove with a
// well and a counterweight water lift (north-east), a mud-brick farmstead with granaries (south-west),
// and a sandstone quarry yard with a timber lifting frame (south-east). Each plot is ONE model whose
// parts are laid out in board offsets (K.atBoard) from the plot's anchor point.
import * as K from '../../kit/index.js';
import { timber, timberDark, pot, amphora } from './lib.js';
const { THREE } = K;

/** Board-aligned group: its +Z faces board south (the camera), x runs along board east. */
function aligned(...kids) { const p = K.group(...kids); p.rotation.y = K.yawFor(0, 1); return K.group(p); }
/** Put obj at board offset (bx, by) from the plot anchor, rotated so its +Z faces board south. */
function put(plot, obj, bx, by, yaw = 0) { const w = K.group(obj); obj.rotation.y = K.yawFor(0, 1) + yaw; K.atBoard(w, bx, by); plot.add(w); return w; }

// ---------------------------------------------------------------- date palm
/** A date palm: ringed, gently leaning trunk; a crown of long arching fronds; two date clusters. h: trunk height (tiles). */
export function palm(seed = 1, h = 1.0, o = {}) {
  const r = K.rng(seed), g = K.group();
  const lean = 0.06 + r() * 0.12, dir = r() * Math.PI * 2;
  const P = (t) => [Math.cos(dir) * lean * h * t * t, h * t, Math.sin(dir) * lean * h * t * t];
  const bk = K.bark(o.trunk ?? 0x6e5c46, { c2: 0x3e3226 });
  const pts = []; for (let i = 0; i <= 8; i++) pts.push(P(i / 8));
  g.add(K.taper(pts, 0.048, 0.032, bk, 24, 8));
  // ring scars (leaf bases): a few slightly wider bands up the trunk
  for (let i = 1; i < 9; i++) { const t = i / 9.5, [x, y, z] = P(t); g.add(K.at(K.cyl(0.044 - t * 0.012, 0.04 - t * 0.012, 0.022, bk, 8), x, y, z)); }
  const [tx, ty, tz] = P(1);
  g.add(K.at(K.sphere(0.05, K.bark(0x5e4e3a)), tx, ty, tz));
  // fronds: V-folded ribbons with feathered edges, arching out and drooping
  const greens = o.leaves ?? [0x435426, 0x4c5c2c, 0x3c4c22, 0x56622e];
  const nf = 11, len = 0.42 + r() * 0.06;
  for (let k = 0; k < nf; k++) {
    const a = k / nf * Math.PI * 2 + (r() - 0.5) * 0.4;
    const up = k % 3 === 0 ? 0.2 : 0.08 + r() * 0.06, L = len * (0.8 + r() * 0.3), droop = 0.22 + r() * 0.12;
    const dead = k === 4 || k === 9;
    g.add(frond([tx, ty + 0.02, tz], a, L, up, dead ? droop * 2.4 : droop, dead ? 0x7c6a44 : greens[k % greens.length]));
  }
  // date clusters under the crown
  const dm = K.terracotta(0xa4642c, { c2: 0x7a4420 });
  for (const s of [-1, 1]) {
    const cl = K.sphere(0.04, dm); cl.scale.set(1, 1.3, 1); cl.position.set(tx + s * 0.045, ty - 0.06, tz + 0.02 * s); g.add(cl);
  }
  return g;
}
function frond(base, a, L, up, droop, color) {
  const n = 14, pos = [], idx = [];
  const ca = Math.cos(a), sa = Math.sin(a), side = [-sa, 0, ca];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = base[0] + ca * L * t, z = base[2] + sa * L * t;
    const y = base[1] + up * Math.sin(t * Math.PI * 0.6) - droop * t * t;
    const w = 0.065 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.95)) * (i % 2 ? 1 : 0.62);
    const lift = w * 0.45;
    pos.push(x + side[0] * w, y + lift, z + side[2] * w, x, y, z, x - side[0] * w, y + lift, z - side[2] * w);
    if (i) { const b = (i - 1) * 3, c = i * 3; idx.push(b, c, b + 1, c, c + 1, b + 1, b + 1, c + 1, b + 2, c + 1, c + 2, b + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  return new THREE.Mesh(geo, K.foliage(color, { side: THREE.DoubleSide, c2: 0x7e8a46, scale: 1.4 }));
}

// ---------------------------------------------------------------- north-east: palm grove, well and water lift
/** Stone well with a plastered rim and a pot on the curb. */
function well() {
  const g = K.group(), st = K.masonry(0x968a74, { size: 0.06, c2: 0x6a6052 });
  g.add(K.lathe([[0.13, 0], [0.165, 0], [0.165, 0.15], [0.13, 0.15]], st, 24));
  g.add(K.at(K.cyl(0.17, 0.17, 0.025, K.plaster(0xb0a07e, { c2: 0x8a7a5c }), 24), 0, 0.15, 0));
  g.add(K.at(K.cyl(0.13, 0.13, 0.005, K.surface('plain', 0x1c2628, { rough: 0.25 }), 20), 0, 0.12, 0));
  const p = amphora(K.terracotta(0xa0603c), 0.8); p.position.set(0.12, 0.175, 0.06); g.add(p);
  return g;
}
/** Counterweight water lift: two mud-brick pillars, a crossbar, a long tilted sweep with a clay weight and a bucket. */
function shaduf() {
  const g = K.group(), mb = K.mudBrick(0x9e8462, { c2: 0x7e664a });
  for (const s of [-1, 1]) g.add(K.box(0.09, 0.42, 0.09, mb, 0.015, s * 0.1, 0, 0));
  g.add(K.rod([-0.16, 0.44, 0], [0.16, 0.44, 0], 0.022, timberDark()));
  // the sweep: short end down at the back with the weight, long end up over the well at the front
  const A = [0, 0.3, -0.26], Bp = [0, 0.66, 0.42];
  g.add(K.rod(A, Bp, 0.02, timber()));
  const wt = K.sphere(0.075, K.mudBrick(0x7e6a50)); wt.position.set(0, 0.27, -0.28); wt.scale.y = 0.85; g.add(wt);
  g.add(K.rod(Bp, [0, 0.36, 0.42], 0.005, K.rope(0x8a7a5a), 4));
  g.add(K.at(K.lathe([[0, 0], [0.03, 0], [0.042, 0.05], [0.036, 0.055], [0, 0.01]], K.terracotta(0x8e5a38), 12), 0, 0.31, 0.42));
  return g;
}
/** The north-east plot (anchor 7.5, 0.5): an irrigated date-palm grove with a well and a water lift. */
export function palmGrove() {
  const plot = K.group();
  const palms = [
    [-2.05, -0.2, 1.05], [-1.2, 0.18, 1.2], [-0.45, -0.25, 1.15], [0.55, 0.15, 1.25], [1.25, -0.28, 1.1],
    [1.95, 0.1, 1.2], [1.9, 1.05, 1.05], [-1.75, 0.35, 0.8],
  ];
  palms.forEach(([bx, by, h], i) => put(plot, palm(300 + i * 11, h), bx, by));
  put(plot, well(), -0.02, 0.22);
  put(plot, shaduf(), -0.02, 0.0, Math.PI / 2);
  // low mud-brick basin walls (irrigation bunds) and a pot stack
  const bund = K.mudBrick(0x927a5a, { c2: 0x76604a });
  put(plot, K.box(1.0, 0.05, 0.06, bund, 0.015, 0, 0, 0), -0.9, 0.62);
  put(plot, K.box(0.9, 0.05, 0.06, bund, 0.015, 0, 0, 0), 1.0, 0.62);
  put(plot, K.box(0.06, 0.05, 0.62, bund, 0.015, 0, 0, 0), 1.48, 1.12);
  put(plot, pots(41), 0.35, 0.4);
  return plot;
}
function pots(seed) {
  const r = K.rng(seed), g = K.group();
  const mats = [K.terracotta(0xa0603c), K.terracotta(0x8e6a48, { c2: 0x6a4a30 }), K.terracotta(0x946048)];
  for (let i = 0; i < 3; i++) {
    const m = mats[i % 3], p = i === 0 ? amphora(m, 1.0) : pot(m, 0.9 + r() * 0.4);
    p.position.set((r() - 0.5) * 0.14, 0, (r() - 0.5) * 0.1); p.rotation.y = r() * 6; g.add(p);
  }
  return g;
}

// ---------------------------------------------------------------- south-west: mud-brick farmstead
const plasterLight = () => K.plaster(0xbaa684, { c2: 0x927e5e, size: 0.12 });
const plasterWarm = () => K.plaster(0xb09a76, { c2: 0x8a7656, size: 0.12 });
const dark = () => K.surface('plain', 0x2a2018, { rough: 0.95 });
/** Flat-roofed mud-brick block: plastered walls, parapet, protruding roof beams, door or window. */
function block(w, h, d, wallM, o = {}) {
  const g = K.group();
  g.add(K.box(w, h, d, wallM, 0.025, 0, 0, 0));
  g.add(K.box(w - 0.03, 0.02, d - 0.03, K.plaster(0x8e7c5e, { c2: 0x6e5e44 }), 0.006, 0, h - 0.005, 0));
  for (const [ww, dd, x, z] of [[w, 0.04, 0, d / 2 - 0.02], [w, 0.04, 0, -d / 2 + 0.02], [0.04, d, w / 2 - 0.02, 0], [0.04, d, -w / 2 + 0.02, 0]]) g.add(K.box(ww, 0.05, dd, wallM, 0.01, x, h, z));
  // roof beam ends along the front and the west side (the two sides the camera sees)
  const nb = Math.max(3, Math.round(w / 0.12));
  for (let i = 0; i < nb; i++) { const x = -w / 2 + (i + 0.5) * w / nb; g.add(K.rod([x, h - 0.05, d / 2 - 0.03], [x, h - 0.05, d / 2 + 0.035], 0.012, timberDark(), 6)); }
  if (o.door !== false) g.add(K.box(0.1, 0.19, 0.012, dark(), 0.004, o.doorX ?? -w * 0.22, 0, d / 2 + 0.002));
  for (const x of o.windows ?? [w * 0.22]) g.add(K.box(0.055, 0.05, 0.012, dark(), 0.003, x, h * 0.62, d / 2 + 0.002));
  g.add(K.box(0.012, 0.05, 0.05, dark(), 0.003, -w / 2 - 0.002, h * 0.62, 0)); // west window
  return g;
}
/** Beehive granary on a plinth, with a top hatch and a leaning ladder. */
function granary(s = 1) {
  const g = K.group(), m = K.plaster(0xb4a07c, { c2: 0x8e7a5a });
  g.add(K.bcyl(0.2 * s, 0.05, K.mudBrick(0x8a7458), 0.012, 20));
  g.add(K.at(K.lathe([[0.17, 0], [0.185, 0.1], [0.17, 0.26], [0.12, 0.38], [0.05, 0.45], [0, 0.46]].map(([a, b]) => [a * s, b * s]), m, 24), 0, 0.05, 0));
  const hatch = K.box(0.06 * s, 0.05 * s, 0.025, K.wood(0x4e3c28), 0.006, 0, 0, 0); hatch.position.set(0, 0.05 + 0.36 * s, 0.11 * s); hatch.rotation.x = -0.7; g.add(hatch);
  g.add(K.box(0.05, 0.07, 0.012, dark(), 0.003, 0, 0.07, 0.185 * s)); // low door
  return g;
}
/** The south-west plot (anchor 1.0, 13.0): a two-storey mud-brick house, a low house, a courtyard wall and two granaries. */
export function farmstead() {
  const plot = K.group();
  // main house, two storeys: lower block with an upper room at the back-west, stair along the front
  const main = K.group();
  main.add(block(0.78, 0.4, 0.56, plasterLight(), { doorX: 0.15, windows: [-0.2] }));
  const up = block(0.4, 0.28, 0.34, plasterLight(), { door: true, doorX: 0.06, windows: [] }); up.position.set(-0.17, 0.44, -0.08); main.add(up);
  // parasol of reeds on poles on the roof terrace
  main.add(K.box(0.22, 0.02, 0.16, K.thatch(0x9a8452, { axis: 'x' }), 0.006, 0.2, 0.66, 0.05));
  for (const [x, z] of [[0.11, -0.02], [0.29, -0.02], [0.11, 0.12], [0.29, 0.12]]) main.add(K.cyl(0.008, 0.008, 0.22, timberDark(), 5, x, 0.44, z));
  // outside stair up the west wall
  for (let i = 0; i < 5; i++) main.add(K.box(0.1, 0.08 * (i + 1), 0.07, plasterWarm(), 0.01, -0.44, 0, 0.21 - i * 0.075));
  put(plot, main, -0.42, -0.42);
  // low house to the south-east with an awning
  const low = K.group();
  low.add(block(0.52, 0.3, 0.42, plasterWarm(), { doorX: -0.1, windows: [0.14] }));
  low.add(K.box(0.24, 0.014, 0.12, K.cloth(0x8e7c58), 0.004, -0.1, 0.22, 0.27));
  for (const s of [-1, 1]) low.add(K.cyl(0.008, 0.008, 0.22, timberDark(), 5, -0.1 + s * 0.1, 0, 0.32));
  const sk = K.sack(K.sandbagCloth(0x9a8a66), 0.1, 0.05, 0.07); sk.position.set(0.12, 0.33, -0.05); low.add(sk);
  put(plot, low, 0.42, 0.5);
  // two granaries in the north-east corner of the yard
  put(plot, granary(1.15), 0.5, -0.55);
  put(plot, granary(0.9), 0.78, -0.18);
  // courtyard wall along the south-west, a gap at the yard entrance
  const cw = K.mudBrick(0x9a8262, { c2: 0x7a664c });
  put(plot, K.box(0.08, 0.16, 0.5, cw, 0.012, 0, 0, 0), -0.88, 0.5);
  put(plot, K.box(0.5, 0.16, 0.08, cw, 0.012, 0, 0, 0), -0.6, 0.86);
  put(plot, pots(52), -0.25, 0.45);
  put(plot, K.bush(70, 0.9, { leaves: K.LEAVES.dry }), 0.85, 0.12);
  return plot;
}

// ---------------------------------------------------------------- south-east: sandstone quarry yard
const sandstone = (c = 0xa48c66) => K.stone(c, { c2: 0x7e6a4c, grime: 0.3 });
const dressed = (c = 0xa8916c) => K.masonry(c, { size: 0.3, c2: 0x80705a, grime: 0.35 });
/** A cut block with bevelled edges. */
function stoneBlock(w, h, d, m, x, y, z, ry = 0) { const b = K.box(w, h, d, m, 0.018, x, y, z); b.rotation.y = ry; return b; }
/** The south-east plot (anchor 9.0, 13.0): a stepped quarry face in the corner, stacked blocks, shear legs with a hanging block, a sledge. */
export function quarryYard() {
  const plot = K.group();
  // the quarry face: stepped benches of sandstone, highest in the north-east corner (9,12)
  const face = K.group();
  const benches = [[0.62, 0.58, 0.52, 0.0, -0.05], [0.7, 0.38, 0.72, 0.0, 0.05], [0.78, 0.18, 0.86, 0.02, 0.12]];
  benches.forEach(([w, h, d, x, z], i) => {
    const b = K.box(w, h, d, sandstone([0xa08866, 0xa89070, 0x9a8462][i]), 0.03, x, 0, z);
    b.geometry = K.lumpy(b.geometry, 0.012, 9, 11 + i); face.add(b);
  });
  // half-cut blocks still in the bench (channels between them)
  for (const [x, z] of [[-0.22, 0.52], [0.02, 0.52], [0.26, 0.52]]) face.add(stoneBlock(0.2, 0.1, 0.16, dressed(), x, 0.18, z));
  put(plot, face, 0.55, -0.62);
  // stacked dressed blocks by the road side of the yard
  const st = K.group(), r = K.rng(9);
  for (const [x, y, z] of [[-0.12, 0, 0], [0.12, 0, 0], [0.0, 0.12, 0.0], [-0.12, 0, -0.2], [0.12, 0, -0.2], [0.0, 0.12, -0.2], [0, 0.24, -0.1]]) st.add(stoneBlock(0.22, 0.12, 0.18, dressed([0xa8916c, 0xb09a74, 0x9e8866][Math.floor(r() * 3)]), x, y, z, (r() - 0.5) * 0.12));
  put(plot, st, -0.6, 0.45);
  // shear legs (timber A-frame lashed at the top) with a rope and a hanging block
  const sh = K.group();
  const top = [0, 0.92, 0.04];
  sh.add(K.rod([-0.22, 0, 0.1], top, 0.02, timber()));
  sh.add(K.rod([0.22, 0, 0.1], top, 0.02, timber()));
  sh.add(K.rod([0, 0, -0.36], top, 0.018, timberDark()));
  sh.add(K.at(K.cyl(0.028, 0.028, 0.05, K.rope(0x8e7a55), 8), 0, 0.88, 0.04));
  sh.add(K.rod(top, [0, 0.42, 0.05], 0.006, K.rope(0x8e7a55), 4));
  sh.add(stoneBlock(0.2, 0.13, 0.15, dressed(0xb09a74), 0, 0.29, 0.05, 0.3));
  sh.add(K.rod([-0.08, 0.42, 0.05], [0.08, 0.42, 0.05], 0.006, K.rope(0x8e7a55), 4));
  // windlass at the foot of the back leg
  const wl = K.barrel(0.03, 0.2, timberDark(), 10); wl.rotation.y = Math.PI / 2; wl.position.set(-0.1, 0.12, -0.28); sh.add(wl);
  for (const s of [-1, 1]) sh.add(K.box(0.03, 0.14, 0.03, timber(), 0.006, s * 0.1, 0, -0.28));
  put(plot, sh, 0.25, 0.42);
  // a timber sledge with a block, and chips of stone
  const sl = K.group();
  for (const s of [-1, 1]) sl.add(K.box(0.04, 0.04, 0.4, timberDark(), 0.008, s * 0.1, 0, 0));
  sl.add(K.box(0.26, 0.02, 0.3, K.planks(0x6e5638, { axis: 'x' }), 0.006, 0, 0.04, 0));
  sl.add(stoneBlock(0.22, 0.14, 0.24, dressed(0xa48c68), 0, 0.06, 0));
  put(plot, sl, 0.75, 0.62, 0.15);
  put(plot, K.rocks(17, 4, 0.08, 0.04), -0.15, 0.8);
  return plot;
}

/** Low scrub for the margins and lane-tile corners. */
export function scrub(seed, s = 0.8) { return K.bush(seed, s, { leaves: K.LEAVES.dry }); }
export { aligned };
