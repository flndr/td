// Modern scenery for the three fixed scenery plots (K.SCENERY_PLOTS), each a different kind of place:
//   north-east (6 tiles): a farmstead: steel-clad machine shed, two grain bins with an elevator leg,
//                         wrapped round bales, a tractor;
//   south-west (2 x 2):   a family house with a garage, solar panels, a car on the drive and a garden hedge;
//   south-east (L, 3):    a concrete water tower with its pump house.
// Orientation: every building is turned so its long front faces a little east of south (FACE). Then
// the camera sees the front and the west end, and the west end catches the north-west sun: the lit
// wall towards the camera. Models are in world units (1 = one tile), y up, built around their origin.
import * as K from '../../kit/index.js';
const { THREE } = K;

/** Yaw that turns +Z to face `deg` degrees east of board south. */
export const FACE = (deg = 25) => K.yawFor(Math.sin(deg * Math.PI / 180), Math.cos(deg * Math.PI / 180));

// gable roof of two slabs over a box of depth D (along z), ridge along x: eaves at y0, ridge at y1
function gableRoof(L, D, y0, y1, mat, over = 0.05, th = 0.026) {
  const g = K.group();
  const half = D / 2 + over, rise = (y1 - y0) * (half / (D / 2)), len = Math.hypot(half, rise), a = Math.atan2(rise, half);
  for (const s of [-1, 1]) {
    const slab = K.box(L + over * 2, th, len, mat, 0.006, 0, 0, 0);
    const p = K.group(slab);
    p.position.set(0, y0 - (rise - (y1 - y0)) + rise / 2, s * half / 2);
    p.rotation.x = s * a;
    slab.position.y = th / 2 - 0.004; // slab sits on the roof line, covering the gable prism
    g.add(p);
  }
  return g;
}
// gable wall: a triangle of wall above the eaves at both ends of a box of length L
function gables(L, D, y0, y1, mat) {
  return K.profile([[-D / 2, y0], [D / 2, y0], [0, y1]], L, mat, 0.004);
}

// ------------------------------------------------------------------ north-east: farmstead
/** Machine shed: corrugated green steel cladding on a concrete base course, low-pitch grey roof with
 * roof lights, a big sliding door on the front and an open bay on the lit west end. */
export function barn() {
  const L = 1.55, D = 0.56, H = 0.4;
  const g = K.group(), p = K.group(); g.add(p);
  const clad = K.surface('planks', 0x5c6b58, { axis: 'y', size: 0.03, metal: 0.25, rough: 0.62, grime: 0.55, c2: 0x3f4a3c, edge: 1 });
  const roofM = K.surface('planks', 0x6a6f72, { axis: 'z', size: 0.03, metal: 0.35, rough: 0.55, grime: 0.5, c2: 0x4a4e52, edge: 0.9 });
  const conc = K.concrete(0x7a766c), dark = K.paint(0x222426, { panels: 0 }), door = K.paint(0x4d5a4a, { panels: 0.12 });
  const trim = K.paint(0xb8b2a2, { panels: 0 }), light = K.surface('plain', 0x9fb0b4, { rough: 0.35, metal: 0.1, grime: 0.3, edge: 0.5 });
  p.add(K.box(L + 0.08, 0.035, D + 0.08, conc, 0.01, 0, 0, 0));
  p.add(K.box(L, 0.11, D, conc, 0.012, 0, 0.035, 0)); // base course
  p.add(K.box(L - 0.01, H - 0.11, D - 0.01, clad, 0.01, 0, 0.145, 0));
  p.add(gables(L - 0.01, D - 0.01, H + 0.035, H + 0.2, clad));
  p.add(gableRoof(L, D, H + 0.035, H + 0.2, roofM, 0.05));
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { // translucent roof lights on both slopes
    const rl = K.box(0.16, 0.012, 0.16, light, 0.003, -0.5 + i * 0.5, 0, 0);
    const q = K.group(rl); q.position.set(0, H + 0.2 - (0.165 / (D / 2)) * 0.15 + 0.03, s * 0.15); q.rotation.x = s * Math.atan2(0.2, D / 2 + 0.05); p.add(q);
  }
  // front: big sliding door and a pedestrian door
  p.add(K.box(0.5, 0.36, 0.014, door, 0.005, -0.25, 0.035, D / 2 + 0.002));
  for (let i = 1; i < 4; i++) p.add(K.box(0.5, 0.01, 0.006, dark, 0, -0.25, 0.035 + i * 0.09, D / 2 + 0.01));
  p.add(K.box(0.56, 0.024, 0.03, trim, 0.004, -0.25, 0.4, D / 2 + 0.01)); // door rail
  p.add(K.box(0.1, 0.2, 0.012, K.paint(0x2f3a44, { panels: 0 }), 0.004, 0.45, 0.035, D / 2 + 0.002));
  p.add(K.at(K.stencil('number', 0.14, 0.08, 0xd8d2bc, { text: '3' }), 0.2, 0.28, D / 2 + 0.004));
  // west end: open bay (dark interior) with a trailer's nose inside, framed by trim
  p.add(K.box(0.012, 0.3, 0.36, dark, 0.003, -L / 2 - 0.002, 0.035, 0));
  p.add(K.box(0.03, 0.03, 0.42, trim, 0.005, -L / 2 - 0.005, 0.335, 0));
  for (const z of [-0.2, 0.2]) p.add(K.box(0.03, 0.3, 0.03, trim, 0.005, -L / 2 - 0.005, 0.035, z));
  p.add(K.box(0.14, 0.08, 0.22, K.paint(0x6e5a3a, { panels: 0 }), 0.01, -L / 2 + 0.06, 0.08, 0));
  // gutters and downpipes
  for (const s of [-1, 1]) p.add(K.box(L + 0.1, 0.025, 0.03, trim, 0.005, 0, H + 0.01, s * (D / 2 + 0.05)));
  for (const x of [-L / 2 + 0.03, L / 2 - 0.03]) p.add(K.box(0.02, H, 0.02, trim, 0.004, x, 0.035, D / 2 + 0.03));
  g.rotation.y = FACE(25);
  return g;
}

/** Two corrugated grain bins with conical caps, a square elevator leg between them with spouts, and a
 * drier box; on a concrete pad. Laid out in board offsets so the group fits row 0. */
export function grainBins() {
  const g = K.group();
  const bin = K.surface('planks', 0x9aa0a2, { axis: 'x', size: 0.035, metal: 0.7, rough: 0.42, grime: 0.35, c2: 0x6c7275, edge: 1.2 });
  const cap = K.steel(0x8d9396, { rough: 0.45 }), band = K.steel(0x5f6569), conc = K.concrete(0x7a766c);
  const legM = K.paint(0x8a8b80, { panels: 0.14 }), spoutM = K.steel(0x6f767b), stair = K.steel(0x4e5458);
  const pad = K.group(K.box(1.0, 0.035, 0.62, conc, 0.01, 0, 0, 0)); pad.rotation.y = FACE(0); g.add(pad);
  const bins = [[-0.27, 0.06, 0.25, 0.86], [0.3, -0.02, 0.22, 0.74]];
  for (const [bx, by, r, h] of bins) {
    const b = K.group();
    b.add(K.at(K.bcyl(r + 0.03, 0.05, conc, 0.01, 24), 0, 0, 0));
    b.add(K.at(K.lathe([[0, 0], [r, 0], [r, h], [r * 0.98, h + 0.01], [0, h + 0.01]], bin, 28), 0, 0.05, 0));
    b.add(K.at(K.lathe([[0, 0], [r + 0.015, 0], [r + 0.015, 0.012], [0.05, r * 0.6], [0.04, r * 0.62], [0, r * 0.62]], cap, 28), 0, 0.05 + h, 0));
    for (let k = 1; k < 4; k++) b.add(K.at(K.torus(r + 0.004, 0.006, band, 28), 0, 0.05 + k * h / 4, 0));
    b.add(K.at(K.box(0.08, 0.08, 0.02, K.paint(0x3c4246, { panels: 0 }), 0.004), -r * 0.6, 0.06, r * 0.78)); // hatch
    b.add(K.ladder([-r * 0.92, 0.07, r * 0.36], [-r * 0.78, 0.05 + h, r * 0.32], 0.05, stair));
    K.atBoard(b, bx, by); g.add(b);
  }
  // elevator leg behind and between the bins, with a head box and two spouts
  const leg = K.group();
  leg.add(K.box(0.1, 1.18, 0.1, legM, 0.01, 0, 0, 0));
  leg.add(K.box(0.16, 0.1, 0.14, legM, 0.012, 0, 1.18, 0));
  leg.add(K.box(0.18, 0.02, 0.16, K.paint(0x5a5c56, { panels: 0 }), 0.004, 0, 1.28, 0));
  K.atBoard(leg, 0.04, -0.2); g.add(leg);
  const head = new THREE.Vector3(leg.position.x, 1.2, leg.position.z);
  for (const [bx, by, r, h] of bins) {
    const [x, z] = K.boardToWorld(bx, by);
    g.add(K.rod([head.x, head.y, head.z], [x, 0.05 + h + r * 0.62, z], 0.018, spoutM, 8));
  }
  // drier box at the foot of the leg
  const dr = K.group(K.box(0.18, 0.24, 0.14, K.paint(0x7c7f78, { panels: 0.12 }), 0.012, 0, 0, 0));
  dr.add(K.at(K.vent(0.12, 0.08, 0.03, K.steel(0x777c80), K.gunmetal()), 0, 0.1, 0.07));
  dr.rotation.y = FACE(25); K.atBoard(dr, 0.02, 0.16); g.add(dr);
  return g;
}

/** Round bales wrapped in dark green film, stacked 3-2-1, and two loose straw bales. */
export function bales() {
  const g = K.group(), p = K.group(); g.add(p);
  const film = K.surface('plain', 0x2e3a2c, { rough: 0.35, grime: 0.25, edge: 0.8, wear: 0 }), straw = K.thatch(0xa08a52, { axis: 'x' });
  const R = 0.085, Lb = 0.13;
  const put = (x, y, mat) => { const b = K.barrel(R, Lb, mat, 18); b.rotation.y = Math.PI / 2; b.position.set(x - Lb / 2, y + R, 0); p.add(b); };
  for (let i = 0; i < 3; i++) put(-0.15 + i * 0.15, 0, film);
  for (let i = 0; i < 2; i++) put(-0.075 + i * 0.15, R * 1.75, film);
  put(0, R * 3.5, film);
  for (const [x, z] of [[0.3, 0.12], [0.36, -0.05]]) { const b = K.barrel(R * 0.95, Lb, straw, 16); b.rotation.y = 0.4; b.position.set(x, R * 0.95, z); p.add(b); }
  g.rotation.y = FACE(15);
  return g;
}

/** A farm tractor in a muted blue: big rear wheels, cab with glass, front loader arms. */
export function tractor() {
  const g = K.group(), p = K.group(); g.add(p);
  const body = K.paint(0x3e5872, { panels: 0.1, spec: 0.5 }), dark = K.paint(0x24282c, { panels: 0 }), tyre = K.rubber(), hub = K.paint(0x9a9a8e, { panels: 0 });
  p.add(K.box(0.12, 0.09, 0.3, body, 0.014, 0, 0.07, 0.05)); // bonnet
  p.add(K.box(0.16, 0.05, 0.18, dark, 0.01, 0, 0.06, -0.08));
  p.add(K.box(0.17, 0.17, 0.15, K.glass(0x31424c), 0.01, 0, 0.12, -0.08)); // cab glass
  p.add(K.box(0.19, 0.022, 0.17, body, 0.006, 0, 0.29, -0.08)); // roof
  for (const s of [-1, 1]) {
    const rw = K.wheel(0.1, 0.07, tyre, hub, 16); rw.position.set(s * 0.12, 0.1, -0.1); p.add(rw);
    const fw = K.wheel(0.06, 0.05, tyre, hub, 14); fw.position.set(s * 0.1, 0.06, 0.15); p.add(fw);
    p.add(K.box(0.03, 0.02, 0.2, dark, 0.004, s * 0.08, 0.05, 0.0)); // loader arms
  }
  p.add(K.cyl(0.012, 0.012, 0.09, dark, 8, 0.03, 0.16, 0.15)); // exhaust
  g.rotation.y = K.yawFor(-0.6, 1);
  return g;
}

// ------------------------------------------------------------------ south-west: family house
/** Two-storey house in light render, dark slate gable roof with solar panels on the south slope, a
 * chimney, a flat-roofed garage on the east side and a car on the drive; a clipped hedge along the
 * west and north edges of its garden. */
export function house() {
  const g = K.group(), p = K.group(); g.add(p);
  const L = 0.82, D = 0.5, H = 0.46;
  const render = K.plaster(0xb2aa98, { c2: 0x8f8676, grime: 0.45 }), base = K.concrete(0x6e6a62), slate = K.surface('planks', 0x474c53, { axis: 'x', size: 0.035, rough: 0.7, grime: 0.4, c2: 0x34383e, edge: 0.9 });
  const glassM = K.glass(0x2c3c48), frame = K.paint(0xd4d0c4, { panels: 0 }), doorM = K.paint(0x2f4a5e, { panels: 0 });
  const solar = K.surface('plain', 0x1e2a3a, { rough: 0.25, metal: 0.3, grime: 0.1, edge: 1, wear: 0 }), brickM = K.brick(0x7a5040);
  p.add(K.box(L + 0.04, 0.04, D + 0.04, base, 0.008, 0, 0, 0));
  p.add(K.box(L, H, D, render, 0.01, 0, 0.04, 0));
  p.add(K.box(L + 0.006, 0.016, D + 0.006, frame, 0.003, 0, 0.04 + H * 0.5, 0)); // floor band
  p.add(gables(L, D, H + 0.04, H + 0.25, render));
  p.add(gableRoof(L, D, H + 0.04, H + 0.25, slate, 0.05, 0.03));
  // solar panels on the south slope (a 3 x 2 block)
  const ang = Math.atan2(0.21 * ((D / 2 + 0.05) / (D / 2)), D / 2 + 0.05);
  const sp = K.group(); sp.position.set(-0.05, H + 0.25 - (0.21 / (D / 2)) * (D / 4 + 0.015) + 0.032, D / 4 + 0.015); sp.rotation.x = ang; p.add(sp);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) sp.add(K.box(0.15, 0.012, 0.11, solar, 0.003, -0.16 + i * 0.16, 0, -0.06 + j * 0.12));
  p.add(K.box(0.07, 0.2, 0.07, brickM, 0.008, 0.26, H + 0.14, -0.1)); // chimney
  p.add(K.box(0.085, 0.02, 0.085, base, 0.004, 0.26, H + 0.34, -0.1));
  // windows: front (two rows) and the lit west end
  const win = (x, y, z, w, h, side) => {
    const o = side ? K.group(K.box(0.012, h, w, glassM, 0.002, 0, 0, 0), K.box(0.018, 0.012, w + 0.03, frame, 0.003, 0, -0.012, 0)) : K.group(K.box(w, h, 0.012, glassM, 0.002, 0, 0, 0), K.box(w + 0.03, 0.012, 0.018, frame, 0.003, 0, -0.012, 0));
    o.position.set(x, y, z); p.add(o);
  };
  for (const x of [-0.27, 0.0, 0.26]) win(x, 0.3, D / 2 + 0.003, 0.13, 0.1, false);
  for (const x of [-0.27, 0.26]) win(x, 0.1, D / 2 + 0.003, 0.15, 0.12, false);
  for (const z of [-0.1, 0.12]) { win(-L / 2 - 0.003, 0.3, z, 0.12, 0.1, true); win(-L / 2 - 0.003, 0.1, z, 0.12, 0.12, true); }
  p.add(K.box(0.1, 0.18, 0.014, doorM, 0.004, 0.0, 0.04, D / 2 + 0.003));
  p.add(K.box(0.16, 0.014, 0.08, frame, 0.004, 0.0, 0.235, D / 2 + 0.04)); // porch canopy
  // garage on the east side: flat roof, sectional door
  const gx = L / 2 + 0.17;
  p.add(K.box(0.34, 0.27, D - 0.04, render, 0.01, gx, 0.02, 0.02));
  p.add(K.box(0.37, 0.03, D - 0.01, base, 0.006, gx, 0.29, 0.02));
  p.add(K.box(0.26, 0.2, 0.012, K.paint(0x6c6e6c, { panels: 0 }), 0.004, gx, 0.03, D / 2 + 0.006));
  for (let i = 1; i < 4; i++) p.add(K.box(0.26, 0.006, 0.006, K.paint(0x4a4c4a, { panels: 0 }), 0, gx, 0.03 + i * 0.05, D / 2 + 0.014));
  // car on the drive in front of the garage
  const car = K.group(), cb = K.paint(0x3a4a5c, { panels: 0, spec: 0.6 }), tyre = K.rubber();
  car.add(K.box(0.15, 0.055, 0.3, cb, 0.02, 0, 0.025, 0));
  car.add(K.box(0.13, 0.05, 0.15, K.glass(0x2a3640), 0.015, 0, 0.075, -0.02));
  car.add(K.box(0.125, 0.012, 0.13, cb, 0.006, 0, 0.122, -0.02));
  for (const [x, z] of [[-0.075, 0.09], [0.075, 0.09], [-0.075, -0.1], [0.075, -0.1]]) { const w = K.wheel(0.03, 0.025, tyre, K.steel(0x8a8f94), 12); w.position.set(x, 0.03, z); car.add(w); }
  car.position.set(gx, 0, D / 2 + 0.24); p.add(car);
  // clipped hedge along the west and north sides of the garden, and a garden shed
  const hedgeM = K.foliage(0x37502a, { c2: 0x55702f });
  const hedge = (w, d, x, z) => { const h = K.box(w, 0.11, d, hedgeM, 0.03, x, 0, z); h.geometry = K.lumpy(h.geometry, 0.012, 22, 3, 1); p.add(h); };
  hedge(0.07, 0.95, -L / 2 - 0.3, 0.05);
  hedge(1.0, 0.07, -0.2, -D / 2 - 0.2);
  p.add(K.box(0.14, 0.12, 0.12, K.planks(0x6b5a44, { axis: 'y', size: 0.03 }), 0.008, -L / 2 - 0.16, 0, -D / 2 - 0.08));
  p.add(K.profile([[-0.075, 0.12], [0.075, 0.12], [0, 0.16]], 0.16, K.paint(0x3e4246, { panels: 0 }), 0.004).translateX(-L / 2 - 0.16).translateZ(-D / 2 - 0.08));
  g.rotation.y = FACE(25);
  return g;
}

// ------------------------------------------------------------------ south-east: water tower
/** Concrete water tower: tapered shaft with slit windows and a door, a wide tank with a painted band,
 * a railed walkway on the rim and a short antenna mast; a small brick pump house is separate. */
export function waterTower() {
  const g = K.group();
  const conc = K.concrete(0x8c877c, { size: 0.14 }), concL = K.concrete(0x9c978c, { size: 0.2 }), concD = K.concrete(0x6a665e);
  const band = K.paint(0x4c6a7c, { panels: 0 }), rail = K.steel(0x5c6268), dark = K.paint(0x2a2e33, { panels: 0 });
  const S = 0.98, T0 = S + 0.04;
  g.add(K.octagon(0.24, 0.05, concD, 0.012));
  g.add(K.at(K.lathe([[0, 0], [0.15, 0], [0.135, S * 0.5], [0.12, S], [0, S]], conc, 24), 0, 0.05, 0));
  for (const y of [0.3, 0.55, 0.8]) g.add(K.at(K.box(0.04, 0.09, 0.02, dark, 0.004), -0.07, y, 0.115 - y * 0.012)); // slit windows
  g.add(K.at(K.box(0.08, 0.16, 0.02, K.paint(0x4a5660, { panels: 0 }), 0.004), 0.0, 0.05, 0.145)); // door
  g.add(K.at(K.box(0.12, 0.012, 0.06, concD, 0.003), 0.0, 0.22, 0.16));
  // tank: a flared bowl, a drum and a shallow domed roof
  g.add(K.at(K.lathe([[0.12, 0], [0.2, 0.05], [0.34, 0.15], [0.37, 0.18], [0.37, 0.2], [0, 0.2]], concL, 32), 0, T0, 0));
  g.add(K.at(K.lathe([[0, 0], [0.365, 0], [0.365, 0.3], [0.372, 0.31], [0.372, 0.33], [0.3, 0.37], [0.12, 0.4], [0, 0.405]], conc, 32), 0, T0 + 0.2, 0));
  g.add(K.at(K.bcyl(0.369, 0.06, band, 0.004, 32), 0, T0 + 0.34, 0).translateY(-0.13)); // painted band
  const n = 22;
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; g.add(K.box(0.012, 0.07, 0.012, rail, 0.002, Math.cos(a) * 0.385, T0 + 0.53, Math.sin(a) * 0.385)); }
  g.add(K.at(K.torus(0.385, 0.007, rail, 40), 0, T0 + 0.6, 0));
  g.add(K.at(K.torus(0.385, 0.012, concD, 40), 0, T0 + 0.53, 0));
  g.add(K.at(K.stencil('number', 0.14, 0.08, 0xd8d2bc, { text: '07' }), -0.09, T0 + 0.25, 0.352).rotateY(-0.25));
  // antenna mast and a small equipment box on the roof
  g.add(K.cyl(0.014, 0.02, 0.32, K.steel(0xb0b4b8), 8, 0.06, T0 + 0.6, -0.08));
  g.add(K.box(0.1, 0.07, 0.08, K.paint(0xa8a69c, { panels: 0 }), 0.008, -0.12, T0 + 0.56, -0.06));
  g.add(K.at(K.lamp(0.018, dark, 0xff6a4a, 2.0), 0.06, T0 + 0.92, -0.08));
  return g;
}

/** Brick pump house with a flat concrete roof, steel door, a vent and a pipe running to the tower. */
export function pumpHouse() {
  const g = K.group(), p = K.group(); g.add(p);
  const brickM = K.brick(0x7d5a48, { size: 0.06 }), conc = K.concrete(0x7c786e), door = K.paint(0x4c5862, { panels: 0.1 });
  p.add(K.box(0.44, 0.03, 0.34, conc, 0.008, 0, 0, 0));
  p.add(K.box(0.38, 0.24, 0.28, brickM, 0.01, 0, 0.03, 0));
  p.add(K.box(0.42, 0.035, 0.32, conc, 0.008, 0, 0.27, 0));
  p.add(K.box(0.1, 0.17, 0.012, door, 0.004, 0.08, 0.03, 0.142));
  p.add(K.at(K.vent(0.1, 0.06, 0.02, K.steel(0x777c80), K.gunmetal()), -0.09, 0.15, 0.142));
  p.add(K.at(K.vent(0.012, 0.06, 0.1, K.steel(0x777c80), K.gunmetal()), -0.192, 0.15, 0.0));
  p.add(K.box(0.012, 0.06, 0.1, K.glass(0x2c3c48), 0.003, -0.192, 0.15, 0.0));
  p.add(K.at(K.box(0.07, 0.05, 0.07, K.steel(0x80868a), 0.008), 0.1, 0.305, -0.05));
  g.rotation.y = FACE(25);
  return g;
}
