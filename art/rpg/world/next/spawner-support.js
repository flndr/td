// Concept models for the next update (design round, ART-B): the spawner family (Splitter, Carrier,
// Broodmother), the Guardian, and the offspring (Splitter part, Tick = Carrier offspring, Hatchling =
// Broodmother offspring). Same army as art/rpg/world/units.js: red lacquered plates on dark steel frames,
// red lights with glow. Builders take a walk phase in [0, 1) and options, return a Group, nose +Z, on y = 0.
// `stills(opts)` renders the concept stills and the line-up (run in the bake page, see art/rpg/world/README.md).
// Nothing here is baked into the game; the unit registry (UNITS) is not touched.
import * as K from '../../../kit/index.js';
import * as R from '../../kit.js';
import { yawForFacing } from '../../../kit/engine.js';
import { render } from '../../render.js';
import { rim } from '../bakeunits.js';
import { RED_LIGHT, trooper, drone as swarmDrone } from '../units.js';
import { trimColor, trimShadow, pack } from '../../../kit/pack.js';
const { THREE } = K;

// ---------------------------------------------------------------- palette and small parts (as units.js)

let _P = null;
function pal() {
  if (_P) return _P;
  const M = R.mats();
  _P = {
    red: K.surface('plain', 0x8c120b, { rough: 0.42, metal: 0.45, grime: 0.3, edge: 1.3, wear: 0.15, seed: 11 }),
    redP: K.surface('plain', 0x7e1009, { rough: 0.46, metal: 0.45, grime: 0.34, edge: 1.3, wear: 0.15, seed: 12 }),
    redD: K.surface('plain', 0x4a0a06, { rough: 0.46, metal: 0.5, grime: 0.32, edge: 1.2, wear: 0.15, seed: 13 }),
    frame: M.dark, black: M.black, steel: M.steel, steelL: M.steelLight, plateDark: M.plateDark,
    glass: K.glass(0x14181c),
    // the eggs' and ticks' shell: a darker, glossier red than the armour (a living load, not a plate)
    shell: K.surface('plain', 0x5e0c08, { rough: 0.3, metal: 0.3, grime: 0.2, edge: 1.0, wear: 0.1, seed: 21, physical: true, clearcoat: 0.6 }),
  };
  return _P;
}
const lit = (i = 3.8) => R.lit(RED_LIGHT, i * 1.25);
const strip = (len, th, o = {}) => R.strip(len, th, RED_LIGHT, { ...o, intensity: (o.intensity ?? 3.0) * 1.35 });
const noSh = (m) => { m.userData.noShadow = true; return m; };
/** An invisible point the bake reports per facing and frame (pixel offset from the sprite's anchor): overlays. */
function mark(parent, name, x, y, z) { const o = new THREE.Object3D(); o.userData.mark = name; o.position.set(x, y, z); parent.add(o); return o; }
function lens(r, depth = 0.008) {
  const P = pal(), g = K.group();
  g.add(R.zTube(r * 1.3, -depth, 0, P.frame, 0, 0, 14));
  g.add(noSh(R.zTube(r, -depth * 0.4, 0.002, lit(3.2), 0, 0, 14)));
  return g;
}
function beam(a, b, w, h, mat, c = 0.008) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
  const g = K.group(R.cbox(w, h, L, mat, { c, b: Math.min(c, 0.006) }, 0, -h / 2, 0));
  g.position.copy(A.clone().add(B).multiplyScalar(0.5));
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize());
  return g;
}
/** Ellipsoid (rx, ry, rz) at (x, y, z); half: only the upper half. */
function ellipsoid(rx, ry, rz, mat, x = 0, y = 0, z = 0, half = false, seg = 16) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, seg, Math.round(seg * 0.6), 0, Math.PI * 2, 0, half ? Math.PI / 2 : Math.PI), mat);
  m.scale.set(rx, ry, rz); m.position.set(x, y, z);
  return m;
}
/**
 * An insect-like machine leg from hip [x, y, z] out to a foot on the ground: an upper strut rising to a knee,
 * a tapered steel shin down to the foot. side -1 | 1; reach (x out), rise (knee above hip), dz (foot z offset),
 * lift (foot height), th (thickness). Plates the upper strut with `armour` when given.
 */
function leg(g, side, hip, reach, rise, dz, lift, th, armour) {
  const P = pal();
  const kn = [hip[0] + side * reach * 0.55, hip[1] + rise + lift * 0.6, hip[2] + dz * 0.6];
  const ft = [hip[0] + side * reach, lift, hip[2] + dz];
  g.add(beam(hip, kn, th, th * 0.85, P.frame, th * 0.25));
  if (armour) g.add(beam([hip[0], hip[1] + th * 0.5, hip[2]], [kn[0], kn[1] + th * 0.5, kn[2]], th * 1.25, th * 0.5, armour, th * 0.2));
  g.add(K.at(K.sphere(th * 0.62, P.steel, 0, 0, 0, 10), ...kn));
  g.add(K.taper([kn, [(kn[0] + ft[0]) / 2, (kn[1] + ft[1]) / 2 + th * 0.2, (kn[2] + ft[2]) / 2], ft], th * 0.5, th * 0.16, P.steelL, 6, 6));
}
/** Gait helper: foot swing (z) and lift for a leg with its own phase offset. */
const gait = (phase, off, stride, liftH) => {
  const a = (phase + off) * Math.PI * 2;
  return { dz: Math.sin(a) * stride, lift: Math.max(0, Math.cos(a)) * liftH };
};

// ---------------------------------------------------------------- Splitter and its part

/**
 * One Splitter module, which is also the Splitter part (what walks on when the Splitter breaks): a faceted
 * hexagonal red shell with a dark keel, a glowing seam across its back, a lens in front, four short crab legs.
 * o: phase, couplers ('locked' | 'broken' | 'none'), front/back (which ends get a coupler), eye (lens in front).
 */
export function splitterModule(o = {}) {
  const P = pal(), g = K.group();
  const ph = o.phase ?? 0, L = 1.18; // elongated along z
  const body = K.group(); body.position.y = 0.05 + Math.abs(Math.cos(ph * Math.PI * 4)) * 0.004; g.add(body);
  const keel = R.drum(0.066, 0.034, P.frame, 6, 0.008); keel.scale.z = L; keel.position.y = -0.012; body.add(keel);
  const sh = R.drum(0.074, 0.05, P.red, 6, 0.014, 0.05); sh.scale.z = L; sh.position.y = 0.018; body.add(sh);
  const cap = R.drum(0.044, 0.016, P.redD, 6, 0.006, 0.036); cap.scale.z = L; cap.position.y = 0.066; body.add(cap);
  // a glowing seam across the back (the module's own light; the Splitter shows three of them in a row)
  body.add(noSh(K.at(R.cbox(0.07, 0.006, 0.012, lit(3.4), { c: 0.003, b: 0.001 }), 0, 0.08, 0)));
  if (o.eye !== false) body.add(K.at(lens(0.012), 0, 0.04, 0.084));
  // couplers: a dark collar with a red lock light; broken ones are torn, short and glowing hotter
  const ends = [];
  if (o.front !== false) ends.push(1);
  if (o.back !== false) ends.push(-1);
  const cp = o.couplers ?? 'none';
  if (cp !== 'none') for (const e of ends) {
    if (cp === 'locked') {
      body.add(R.zTube(0.022, e > 0 ? 0.074 : -0.096, e > 0 ? 0.096 : -0.074, P.steel, 0, 0.036, 12));
    } else {
      body.add(R.zTube(0.02, e > 0 ? 0.074 : -0.09, e > 0 ? 0.09 : -0.074, P.frame, 0, 0.036, 8));
      body.add(noSh(R.zTube(0.012, e > 0 ? 0.088 : -0.094, e > 0 ? 0.094 : -0.088, lit(4.2), 0, 0.036, 8)));
    }
  }
  // four crab legs, alternating gait
  for (const side of [-1, 1]) for (const [z, off] of [[0.036, 0], [-0.036, 0.5]]) {
    const s = gait(ph, off + (side > 0 ? 0.5 : 0), 0.022, 0.018);
    leg(g, side, [side * 0.05, 0.052, z], 0.07, 0.026, s.dz + z * 0.6, s.lift, 0.014);
  }
  return g;
}

/** Splitter: three modules locked nose to tail, walking as one with a ripple through their legs. */
export function splitter(phase = 0) {
  const P = pal(), g = K.group();
  const zs = [0.17, 0, -0.17];
  zs.forEach((z, i) => {
    const m = splitterModule({ phase: (phase + i / 3) % 1, couplers: 'locked', front: i > 0, back: i < 2, eye: i === 0 });
    m.position.z = z; g.add(m);
  });
  // the clamps between the modules: a dark yoke over the joint with a hot red lock ring (where it will break)
  for (const z of [0.085, -0.085]) {
    g.add(R.cbox(0.06, 0.02, 0.05, P.frame, { c: 0.006 }, 0, 0.1, z));
    const ring = K.at(K.torus(0.03, 0.007, lit(4.4), 18), 0, 0.086, z); ring.rotation.x = Math.PI / 2; noSh(ring); g.add(ring);
    for (const s of [-1, 1]) g.add(K.at(K.sphere(0.008, lit(3.6), 0, 0, 0, 8), s * 0.036, 0.112, z));
  }
  // a spine rail over all three (it holds them together)
  g.add(R.cbox(0.016, 0.012, 0.42, P.steel, { c: 0.004 }, 0, 0.118, 0));
  return g;
}
/** Splitter part: one module alone, the couplers torn and glowing. */
export function splitterPart(phase = 0) { return splitterModule({ phase, couplers: 'broken' }); }

// ---------------------------------------------------------------- Tick (Carrier offspring)

/** A Tick folded up, as it rides in the Carrier: a round glossy pod with a lit eye. */
function tickPod(r = 0.03, eyeI = 4) {
  const P = pal(), g = K.group();
  g.add(ellipsoid(r * 1.05, r * 0.5, r * 1.15, P.frame, 0, r * 0.4, 0));
  g.add(ellipsoid(r, r * 0.85, r * 1.1, P.shell, 0, r * 0.45, 0, true));
  g.add(R.cbox(r * 0.25, r * 0.2, r * 1.6, P.redD, { c: r * 0.08 }, 0, r * 1.15, -r * 0.1));
  g.add(noSh(K.at(K.sphere(r * 0.4, lit(eyeI), 0, 0, 0, 10), 0, r * 0.75, r * 0.95)));
  return g;
}
/** Tick: the Carrier's offspring. A small round pod on four thin legs with one lit eye; it walks, never flies. */
export function tick(phase = 0) {
  const g = K.group();
  g.scale.setScalar(1.4);
  const p = tickPod(0.034); p.position.y = 0.03 + Math.abs(Math.sin(phase * Math.PI * 2)) * 0.003; g.add(p);
  for (const side of [-1, 1]) for (const [z, off] of [[0.018, 0], [-0.02, 0.5]]) {
    const s = gait(phase, off + (side > 0 ? 0.5 : 0), 0.014, 0.012);
    leg(g, side, [side * 0.026, 0.045, z], 0.05, 0.016, s.dz + z * 0.8, s.lift, 0.008);
  }
  return g;
}

// ---------------------------------------------------------------- Carrier

/**
 * Carrier: today's hover carrier (units.js `carrier`, the game's splitter model) turned into a transport of
 * Ticks: the same armoured open pod on four hover pads, but its load is a rack of `load` folded Ticks (default
 * 10, two rows of five) under a dark cage of cross bars, each pod with a lit eye, so the load can be counted
 * roughly. The prow and the engine grille stay; a red hatch band runs round the rim (where it bursts open).
 */
export function carrierB(phase = 0, o = {}) {
  const P = pal(), g = K.group();
  const load = o.load ?? 10;
  const y0 = 0.07 + Math.sin(phase * Math.PI * 2) * 0.006;
  const outer = [], inner = [];
  for (let i = 0; i <= 28; i++) { const a = i / 28 * Math.PI * 2; outer.push([Math.cos(a) * 0.17, Math.sin(a) * 0.3]); inner.push([Math.cos(a) * 0.13, Math.sin(a) * 0.25]); }
  const shape = new THREE.Shape(outer.map(([x, z]) => new THREE.Vector2(x, -z)));
  shape.holes.push(new THREE.Path(inner.slice().reverse().map(([x, z]) => new THREE.Vector2(x, -z))));
  const tg = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 12 });
  tg.rotateX(-Math.PI / 2); tg.computeVertexNormals();
  const tub = new THREE.Mesh(tg, P.redP); tub.position.y = y0 + 0.012; g.add(tub);
  g.add(K.extrude(outer.map(([x, z]) => [x * 0.95, z * 0.95]), 0.04, P.frame, 0.01).translateY(y0 - 0.02));
  // the floor of the hold: dark deck plate
  g.add(K.extrude(inner.map(([x, z]) => [x * 1.02, z * 1.02]), 0.02, P.plateDark, 0.004).translateY(y0 + 0.02));
  // rim: dark band, red lacquer lip, a lit hatch band (the seam that bursts when it dies)
  g.add(K.extrude(outer.map(([x, z]) => [x * 1.01, z * 1.01]), 0.018, P.frame, 0.004).translateY(y0 + 0.07));
  { // the lacquered lip: a ring (the hold stays open)
    const ls = new THREE.Shape(outer.map(([x, z]) => new THREE.Vector2(x, -z)));
    ls.holes.push(new THREE.Path(inner.map(([x, z]) => [x * 1.04, z * 1.04]).slice().reverse().map(([x, z]) => new THREE.Vector2(x, -z))));
    const lg = new THREE.ExtrudeGeometry(ls, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1, curveSegments: 12 });
    lg.rotateX(-Math.PI / 2); lg.computeVertexNormals();
    const lip = new THREE.Mesh(lg, P.red); lip.position.y = y0 + 0.094; g.add(lip);
  }
  for (const s of [-1, 1]) {
    for (const z of [-0.17, -0.06, 0.05, 0.16]) g.add(R.cbox(0.018, 0.07, 0.03, P.redD, { c: 0.006 }, s * 0.172, y0 + 0.01, z));
    g.add(K.at(strip(0.22, 0.006, { frame: 0.002, depth: 0.004 }), s * 0.173, y0 + 0.095, -0.0).rotateY(s * Math.PI / 2));
  }
  // load: two rows of folded Ticks in cradles
  const slots = [];
  for (let i = 0; i < 5; i++) for (const x of [-0.055, 0.055]) slots.push([x, 0.18 - i * 0.09]);
  slots.slice(0, Math.min(load, slots.length)).forEach(([x, z]) => {
    g.add(K.at(K.torus(0.04, 0.007, P.frame, 14), x, y0 + 0.05, z));
    const t = tickPod(0.038, 5.2); t.position.set(x, y0 + 0.05, z); t.rotation.y = 0; g.add(t);
  });
  mark(g, 'hold', 0, y0 + 0.08, 0);
  // the cage over the hold: a dark spine and five cross bars (a rack, not a hull: the load shows)
  g.add(R.cbox(0.016, 0.014, 0.5, P.frame, { c: 0.004 }, 0, y0 + 0.13, 0));
  for (const i of [0.5, 3.5]) {
    const z = 0.18 - i * 0.09, hw = Math.sqrt(Math.max(0, 1 - (z / 0.3) ** 2)) * 0.165;
    g.add(beam([-hw, y0 + 0.11, z], [0, y0 + 0.14, z], 0.012, 0.012, P.frame, 0.003));
    g.add(beam([0, y0 + 0.14, z], [hw, y0 + 0.11, z], 0.012, 0.012, P.frame, 0.003));
  }
  // prow with two lenses; stern engine block with a glowing grille
  g.add(R.cbox(0.2, 0.05, 0.06, P.red, { c: 0.016, taper: 0.2 }, 0, y0 + 0.06, 0.285));
  g.add(K.at(lens(0.012), -0.05, y0 + 0.085, 0.317)); g.add(K.at(lens(0.012), 0.05, y0 + 0.085, 0.317));
  g.add(R.cbox(0.17, 0.06, 0.06, P.frame, { c: 0.012 }, 0, y0 + 0.05, -0.285));
  g.add(K.at(R.vents(0.12, 0.04, 3, { slotLit: RED_LIGHT }), 0, y0 + 0.1, -0.317).rotateY(Math.PI));
  for (const z of [0.18, -0.18]) for (const sx of [-1, 1]) g.add(hoverPad(0.045, y0 - 0.04).translateX(sx * 0.095).translateZ(z));
  return g;
}
function hoverPad(r, y) {
  const P = pal(), g = K.group();
  g.add(K.at(K.bcyl(r, 0.026, P.frame, 0.006, 16), 0, y - 0.013, 0));
  g.add(K.at(K.torus(r * 0.96, 0.006, P.steel, 20), 0, y + 0.012, 0).rotateX(Math.PI / 2));
  g.add(noSh(K.at(K.cyl(r * 0.72, r * 0.72, 0.004, lit(2.4), 16), 0, y - 0.016, 0)));
  return g;
}

// ---------------------------------------------------------------- Hatchling and the egg

/** An egg as the Broodmother carries it: a glossy dark-red ovoid with a lit band (the Hatchling, folded). */
function egg(s = 1, glowI = 3.6, round = false) {
  const P = pal(), g = K.group(), L = round ? 1 : 1.33;
  g.add(ellipsoid(0.04 * s, 0.036 * s, 0.04 * L * s, P.shell, 0, 0.034 * s, 0));
  const band = K.at(K.torus(0.0405 * s, 0.0045 * s, lit(glowI), 20), 0, 0.04 * s, 0); band.scale.z = L; noSh(band); g.add(band);
  g.add(ellipsoid(0.022 * s, 0.01 * s, 0.022 * L * s, P.redD, 0, 0.068 * s, 0));
  return g;
}
/** Hatchling: the Broodmother's offspring. The egg's shell is its back; six short legs, a low head, two eyes. */
export function hatchling(phase = 0) {
  const P = pal(), g = K.group(); g.scale.setScalar(1.3);
  const b = K.group(); b.position.y = 0.035 + Math.abs(Math.cos(phase * Math.PI * 2)) * 0.003; g.add(b);
  b.add(ellipsoid(0.044, 0.02, 0.06, P.frame, 0, 0.0, -0.004));
  b.add(ellipsoid(0.046, 0.04, 0.062, P.shell, 0, 0.004, -0.008, true));
  const band = K.at(K.torus(0.046, 0.004, lit(3.4), 20), 0, 0.012, -0.008); band.scale.z = 1.33; noSh(band); b.add(band);
  b.add(ellipsoid(0.024, 0.01, 0.034, P.redD, 0, 0.04, -0.012));
  // head: a low dark wedge with two lit eyes and two short mandibles
  b.add(R.cbox(0.05, 0.026, 0.03, P.frame, { c: 0.008, taper: 0.2 }, 0, -0.01, 0.058));
  for (const s of [-1, 1]) {
    b.add(noSh(K.at(K.sphere(0.0065, lit(4.2), 0, 0, 0, 8), s * 0.013, 0.008, 0.074)));
    b.add(K.taper([[s * 0.016, -0.004, 0.07], [s * 0.022, -0.012, 0.09], [s * 0.01, -0.016, 0.104]], 0.005, 0.0015, P.steelL, 6, 5));
  }
  for (const side of [-1, 1]) [[0.03, 0], [0, 0.5], [-0.032, 0]].forEach(([z, off]) => {
    const s = gait(phase, off + (side > 0 ? 0.5 : 0), 0.016, 0.014);
    leg(g, side, [side * 0.032, 0.04, z], 0.058, 0.018, s.dz + z * 0.5, s.lift, 0.009);
  });
  return g;
}

// ---------------------------------------------------------------- Broodmother

/**
 * Broodmother: a big, low, four-legged hauler (an ordinary heavy unit, not a boss: no spikes, no horns, plain
 * work machine). Its back is a rack of six cradles holding glowing eggs (held = 0..6: empty cradles are dark
 * cups), and at its stern a chute runs down to the ground behind it with a hatch at the top. lay (0..1): an
 * egg sliding down the chute (0 = none). Slow diagonal gait, the body rocking a little.
 */
export function broodmother(phase = 0, o = {}) {
  const P = pal(), g = K.group();
  const held = o.held ?? 6, lay = o.lay ?? 0, overlay = !!o.overlay; // overlay: the game's bake (eggs drawn by the renderer)
  const ph = phase * Math.PI * 2;
  const top = g; top.scale.setScalar(0.82);
  const bodyY = 0.2 + Math.abs(Math.sin(ph)) * 0.008;
  const body = K.group(); body.position.y = bodyY; body.rotation.z = Math.sin(ph) * 0.02; g.add(body);
  // hull: a broad low belly (dark) under a red armoured deck; a raised armoured head block in front
  body.add(ellipsoid(0.2, 0.1, 0.38, P.frame, 0, -0.03, -0.02, false, 20));
  body.add(R.cbox(0.42, 0.07, 0.68, P.redP, { c: 0.05, taper: 0.12 }, 0, -0.01, -0.02));
  // the abdomen: a rounded red stern that bulges over the chute
  body.add(ellipsoid(0.19, 0.11, 0.16, P.red, 0, 0.0, -0.26, true, 20));
  for (const s of [-1, 1]) body.add(R.cbox(0.05, 0.05, 0.5, P.red, { c: 0.016, taper: 0.3 }, s * 0.2, -0.04, -0.02)); // flank armour
  // the deck: six cradles in two rows of three
  const slots = [];
  for (const z of [0.12, -0.02, -0.16]) for (const x of [-0.085, 0.085]) slots.push([x, z]);
  slots.forEach(([x, z], i) => {
    body.add(K.at(K.bcyl(0.058, 0.022, P.frame, 0.006, 16), x, 0.076, z));
    body.add(K.at(K.cyl(0.046, 0.046, 0.004, P.black, 16), x, 0.097, z));
    // the order it lays: back row first, so a nearly empty Broodmother has its eggs at the front
    const order = [4, 5, 2, 3, 0, 1].indexOf(i);
    mark(body, 'cradle' + order, x, 0.1, z);
    if (!overlay && order < held) { const e = egg(1.05); e.position.set(x, 0.09, z); body.add(e); }
    else body.add(noSh(K.at(K.cyl(0.012, 0.012, 0.004, lit(1.6), 10), x, 0.099, z))); // a dim pilot light in an empty cradle
  });
  // a counter on each flank: six lamps, lit for each egg held (reads from the side facings)
  if (!overlay) for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const on = i < held;
    const m = K.at(R.cbox(0.006, 0.018, 0.03, on ? lit(3.6) : P.black, { c: 0.003, b: 0.001 }), s * 0.228, -0.01, 0.16 - i * 0.055);
    if (on) noSh(m); body.add(m);
  }
  // cradle frame: two side rails and a centre spine between the rows
  for (const x of [-0.17, 0.17]) body.add(R.cbox(0.03, 0.04, 0.5, P.frame, { c: 0.008 }, x, 0.07, -0.02));
  body.add(R.cbox(0.03, 0.03, 0.46, P.steel, { c: 0.006 }, 0, 0.08, -0.02));
  // head: an armoured block with a cluster of three lenses and a visor strip
  body.add(R.cbox(0.28, 0.13, 0.14, P.red, { c: 0.035, taper: 0.22 }, 0, -0.02, 0.31));
  body.add(K.at(strip(0.16, 0.012), 0, 0.085, 0.37).rotateX(-0.4));
  for (const [x, y] of [[-0.06, 0.04], [0.06, 0.04], [0, 0.02]]) body.add(K.at(lens(0.017), x, y, 0.38));
  // stern: the chute. A dark ramp from the deck down to the ground behind, with lit side rails; a hatch on top.
  const ch = K.group(); ch.position.set(0, 0.01, -0.43); body.add(ch);
  ch.add(R.cbox(0.16, 0.08, 0.08, P.frame, { c: 0.02 }, 0, -0.02, 0)); // hatch housing
  const open = lay > 0 || overlay ? 1 : 0; // the game's bake keeps the hatch open: the chute's mouth
  const hatch = R.cbox(0.13, 0.014, 0.09, P.redD, { c: 0.008 }, 0, 0, 0); hatch.position.set(0, 0.066 + open * 0.03, 0.01 - open * 0.03); hatch.rotation.x = open * -0.9; ch.add(hatch);
  const rampLen = 0.27, ang = 0.78;
  const ramp = K.group(); ramp.position.set(0, -0.02, -0.03); ramp.rotation.x = -ang; ch.add(ramp);
  ramp.add(R.cbox(0.11, 0.012, rampLen, P.plateDark, { c: 0.004 }, 0, 0, -rampLen / 2));
  for (const s of [-1, 1]) {
    ramp.add(R.cbox(0.014, 0.03, rampLen, P.frame, { c: 0.004 }, s * 0.062, 0, -rampLen / 2));
    ramp.add(noSh(K.at(R.cbox(0.004, 0.006, rampLen * 0.8, lit(3.2), { c: 0.001, b: 0.001 }), s * 0.07, 0.022, -rampLen / 2)));
  }
  mark(ramp, 'chuteTop', 0, 0.02, -0.02); mark(ramp, 'chuteEnd', 0, 0.02, -rampLen);
  if (lay > 0) { const e = egg(1.0, 4.4); e.position.set(0, 0.012, -lay * rampLen * 0.9); ramp.add(e); }
  // legs: four heavy legs, armoured upper struts, diagonal pairs
  for (const side of [-1, 1]) for (const [z, off] of [[0.2, 0], [-0.2, 0.5]]) {
    const s = gait(phase, off + (side > 0 ? 0.5 : 0), 0.06, 0.04);
    leg(g, side, [side * 0.2, bodyY - 0.03, z], 0.17, 0.07, s.dz + z * 0.35, s.lift, 0.056, P.red);
    g.add(K.at(K.sphere(0.05, P.steel, 0, 0, 0, 12), side * 0.2, bodyY - 0.03, z));
  }
  return g;
}

// ---------------------------------------------------------------- Guardian

/**
 * Guardian: a tripod. A heavy faceted armoured drum on three legs, and above it the aura projector: a mast
 * carrying a wide horizontal halo with three emitter vanes that turn as it walks (a third of a turn per walk
 * cycle, so the loop is seamless). The ring on the ground (the aura's reach) is drawn by the renderer.
 */
export function guardian(phase = 0) {
  const P = pal(), g = K.group();
  const bodyY = 0.17 + Math.abs(Math.sin(phase * Math.PI * 3)) * 0.006;
  const body = K.group(); body.position.y = bodyY; g.add(body);
  // drum: dark underbelly, thick red armour, a darker armour skirt, a collar
  body.add(R.drum(0.09, 0.04, P.frame, 6, 0.01).translateY(-0.04));
  body.add(R.drum(0.115, 0.08, P.red, 6, 0.02, 0.1));
  body.add(R.drum(0.122, 0.02, P.redD, 6, 0.006).translateY(-0.006));
  for (let i = 0; i < 6; i++) { // bolted armour plates on the facets (medium armour)
    const a = i / 6 * Math.PI * 2;
    body.add(R.onFace(R.inset(0.06, 0.04, P.redP, { c: 0.008, d: 0.01 }), [Math.sin(a) * 0.104, 0.062, Math.cos(a) * 0.104], [Math.sin(a), 0.22, Math.cos(a)]));
  }
  body.add(R.drum(0.07, 0.03, P.frame, 6, 0.008).translateY(0.08));
  // front eye: a visor slit
  body.add(K.at(strip(0.08, 0.01), 0, 0.05, 0.112).rotateX(-0.2));
  // the projector: a mast, three struts up to the halo, the halo (dark ring with a lit inner ring) and a core
  const top = K.group(); top.position.y = 0.11; body.add(top);
  top.add(K.cyl(0.024, 0.032, 0.14, P.steel, 12));
  top.add(noSh(K.at(K.sphere(0.03, lit(4.6), 0, 0, 0, 14), 0, 0.16, 0)));
  top.add(K.at(K.torus(0.036, 0.008, P.frame, 16), 0, 0.15, 0));
  mark(top, 'halo', 0, 0.16, 0);
  const halo = K.group(); halo.position.y = 0.13; halo.rotation.y = phase * Math.PI * 2 / 3; top.add(halo);
  const Rh = 0.17;
  halo.add(K.torus(Rh, 0.012, P.frame, 40));
  halo.add(noSh(K.at(K.torus(Rh - 0.014, 0.0055, lit(4.2), 40), 0, 0.006, 0)));
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2;
    const x = Math.sin(a) * Rh, z = Math.cos(a) * Rh;
    halo.add(beam([Math.sin(a) * 0.03, -0.004, Math.cos(a) * 0.03], [x, 0, z], 0.014, 0.012, P.frame, 0.003));
    // emitter vane: a red fin standing on the ring with a hot node
    const v = K.group(); v.position.set(x, 0, z); v.rotation.y = a; halo.add(v);
    v.add(R.cbox(0.016, 0.06, 0.05, P.red, { c: 0.006, taper: 0.4 }, 0, -0.012, 0));
    v.add(noSh(K.at(K.sphere(0.013, lit(5), 0, 0, 0, 10), 0, 0.054, 0)));
  }
  // three legs at 120 degrees (one forward), each lifts in turn
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2;
    const s = gait(phase, i / 3, 0.03, 0.035);
    const hip = [Math.sin(a) * 0.08, bodyY + 0.01, Math.cos(a) * 0.08];
    // built along local +x, turned so it points out at angle a (local +x -> (sin a, 0, cos a))
    const lg = K.group(); lg.rotation.y = a - Math.PI / 2; g.add(lg);
    leg(lg, 1, [0.08, bodyY + 0.01, 0], 0.13, 0.05, s.dz, s.lift, 0.03, P.redP);
    g.add(K.at(K.sphere(0.03, P.steel, 0, 0, 0, 12), ...hip));
  }
  return g;
}

// ---------------------------------------------------------------- Spark (the Volatile modifier's offspring)

/**
 * Spark: the smallest unit. A bit of its parent's machinery that walks on: a torn power cell (a short dark hex
 * canister lying on its side) with a red-hot core showing through a split in its red armour scrap, two torn
 * cable ends with hot tips trailing behind, on four thin legs. Any parent can be Volatile, so it shows no
 * parent's shape, only its parts: steel, a scrap of red plate, a hot core.
 */
export function spark(phase = 0) {
  const P = pal(), g = K.group(); g.scale.setScalar(1.2);
  const b = K.group(); b.position.y = 0.036 + Math.abs(Math.sin(phase * Math.PI * 2)) * 0.003; g.add(b);
  const can = R.drum(0.028, 0.07, P.frame, 6, 0.006); can.rotation.x = Math.PI / 2; can.position.set(0, 0.0, -0.035); b.add(can);
  for (const z of [-0.03, 0.03]) { const r = K.at(K.torus(0.029, 0.005, P.steel, 6), 0, 0, z); r.rotation.x = Math.PI / 2; r.rotation.z = Math.PI / 6; b.add(r); }
  // a bent scrap of red armour over it, split open on top: the hot core shows through the split
  for (const sd of [-1, 1]) { const pl = R.cbox(0.03, 0.008, 0.07, P.red, { c: 0.003 }, 0, 0, 0); pl.position.set(sd * 0.018, 0.022, 0); pl.rotation.z = -sd * 0.55; b.add(pl); }
  b.add(noSh(K.at(K.sphere(0.017, lit(6.5), 0, 0, 0, 12), 0, 0.014, 0.004)));
  b.add(noSh(K.at(K.sphere(0.009, lit(5), 0, 0, 0, 8), 0, 0.0, 0.04)));
  // torn cables out of the back with hot tips
  for (const sd of [-1, 1]) {
    b.add(K.taper([[sd * 0.012, 0.004, -0.035], [sd * 0.024, 0.016, -0.06], [sd * 0.03, 0.03, -0.072]], 0.004, 0.003, P.black, 6, 5));
    b.add(noSh(K.at(K.sphere(0.0055, lit(5.5), 0, 0, 0, 8), sd * 0.03, 0.031, -0.073)));
  }
  for (const side of [-1, 1]) for (const [z, off] of [[0.02, 0], [-0.022, 0.5]]) {
    const st = gait(phase, off + (side > 0 ? 0.5 : 0), 0.012, 0.012);
    leg(g, side, [side * 0.022, 0.036, z], 0.045, 0.014, st.dz + z * 0.8, st.lift, 0.007);
  }
  return g;
}

// ---------------------------------------------------------------- the game's registry (for art/rpg/world/bake.ts)

/**
 * The units of ART-B as the game bakes them, in the form of units.js UNITS: id -> { name, build(phase), frames,
 * stride (tiles per walk cycle), size (render window half-width in tiles, as UNITS.size; a Grunt is 0.27),
 * facings (8, or 16 for carrier and broodmother; facings from east clockwise as yawForFacing), shadowStrength,
 * points (names of the overlay points the bake reports per facing and frame), overlay (what the renderer draws) }.
 * Builders face +Z and stand on y = 0 as every unit. Offspring: splitling, drone, hatchling, spark.
 */
export const ART_B = {
  splitter: { name: 'Splitter', build: (p) => splitter(p), frames: 4, stride: 0.36, size: 0.34, facings: 8 },
  splitling: { name: 'Splitling', build: (p) => splitterPart(p), frames: 2, stride: 0.22, size: 0.15, facings: 8 },
  carrier: { name: 'Carrier', build: (p) => carrierB(p, { load: 10 }), frames: 1, stride: 1, size: 0.42, facings: 16, points: ['hold'] },
  drone: { name: 'Drone', build: (p) => tick(p), frames: 2, stride: 0.18, size: 0.13, facings: 8 },
  broodmother: { name: 'Broodmother', build: (p) => broodmother(p, { overlay: true, held: 0 }), frames: 4, stride: 0.6, size: 0.64, facings: 16,
    points: ['cradle0', 'cradle1', 'cradle2', 'cradle3', 'cradle4', 'cradle5', 'chuteTop', 'chuteEnd'] },
  'brood-egg': { name: 'Broodmother egg (overlay)', build: () => egg(1.05, 3.6, true), frames: 1, stride: 1, size: 0.09, facings: 1, overlayOnly: true, shadow: false },
  hatchling: { name: 'Hatchling', build: (p) => hatchling(p), frames: 2, stride: 0.2, size: 0.16, facings: 8 },
  spark: { name: 'Spark', build: (p) => spark(p), frames: 2, stride: 0.16, size: 0.12, facings: 8 },
  guardian: { name: 'Guardian', build: (p) => guardian(p), frames: 4, stride: 0.4, size: 0.3, facings: 8, points: ['halo'] },
};

/** World positions of the named points of a built model, as pixel offsets from the anchor at ppt. */
function pointsOf(root, names, ppt) {
  root.updateMatrixWorld(true);
  const out = {};
  root.traverse((o) => {
    const n = o.userData && o.userData.mark;
    if (n && names.includes(n)) { const v = new THREE.Vector3(); o.getWorldPosition(v); out[n] = K.pointPx(v, ppt).map((a) => Math.round(a * 10) / 10); }
  });
  return out;
}

/**
 * Bake one ART-B unit as bakeunits.js bakeKind does (same light set, glow, rim, supersampling 3, trimming,
 * packing, half-size shadows), with the facings of ART_B and the overlay points in the data. Returns the same
 * shape as bakeKind: { '<prefix>unit-<id>.webp': png, '<prefix>unit-<id>.shadow.webp': png, data, errors }.
 * prefix defaults to 'public/art/rpg/world/' (bakeKind's), so with --out <scratch> nothing reaches the game.
 */
export async function bakeB({ id, ppt = 234, ss = 3, prefix = 'public/art/rpg/world/', proof = false } = {}) {
  const t0 = performance.now();
  const spec = ART_B[id];
  if (!spec) throw new Error('unknown ART-B id ' + id);
  const facings = spec.facings, frames = spec.frames, s = spec.size;
  const win = { x0: -s, z0: -1.65 * s, w: 2 * s, h: 2.3 * s };
  const shadowSize = Math.min(4096, Math.round(512 * ppt / 78 * Math.max(1, s / 0.35)));
  const sprites = [], shadows = [], tops = [], errors = [], points = [];
  let top = 0, radius = 0;
  for (let f = 0; f < facings; f++) {
    let ft = 0;
    for (let k = 0; k < frames; k++) {
      const g = spec.build(k / frames);
      const root = new K.THREE.Group(); root.add(g); g.rotation.y = yawForFacing(f, facings);
      if (spec.points) points.push(pointsOf(root, spec.points, ppt));
      const sp = rim(render(root, win, ppt, { exposure: EXPOSURE, quality: 1, ss, shadowSize, ground: k === 0, glow: { r: 0.016, k: 1.1 } }), ppt);
      // a sprite that touches its window's edge is clipped: the window (size) is too small
      const edge = edgeAlpha(sp);
      if (edge) errors.push(`${id}: facing ${f} frame ${k} touches the window edge (${edge}); raise size`);
      const tr = trimColor(sp);
      if (tr.empty || tr.w < 4 || tr.h < 4) errors.push(`${id}: facing ${f} frame ${k} is empty (${tr.w} x ${tr.h})`);
      sprites.push(tr);
      top = Math.max(top, tr.ay); ft = Math.max(ft, tr.ay);
      radius = Math.max(radius, tr.ax, tr.w - tr.ax);
      if (k === 0 && spec.shadow !== false) { const sh = trimShadow(sp, spec.shadowStrength ?? 0.75); if (sh.empty) errors.push(`${id}: facing ${f} shadow is empty`); shadows.push(sh); }
    }
    tops.push(Math.round(ft));
  }
  if (sprites.length !== facings * frames) errors.push(`${id}: ${sprites.length} sprites, expected ${facings * frames}`);
  const pc = pack(sprites, 4096), ps = shadows.length ? pack(shadows, 4096) : null;
  const name = 'unit-' + id;
  const data = {
    kind: id, name: spec.name, facings, frames, stride: spec.stride ?? 0.5,
    sprites: pc.frames, shadow: ps ? { scale: 2, frames: ps.frames } : null,
    top: Math.round(top), tops, radius: Math.round(radius * 0.8),
    image: `art/rpg/world/${name}.webp`, shadowImage: ps ? `art/rpg/world/${name}.shadow.webp` : null, ppt,
    atlas: [pc.canvas.width, pc.canvas.height], shadowAtlas: ps ? [ps.canvas.width, ps.canvas.height] : null, ss,
    decodedBytes: pc.canvas.width * pc.canvas.height * 4 + (ps ? ps.canvas.width * ps.canvas.height * 4 : 0),
    ...(spec.points ? { points } : {}),
  };
  const ms = Math.round(performance.now() - t0);
  console.log(`${id}: ${sprites.length} frames, atlas ${pc.canvas.width} x ${pc.canvas.height}${ps ? `, shadows ${ps.canvas.width} x ${ps.canvas.height}` : ''}, ${ms} ms`);
  const out = { [`${prefix}${name}.webp`]: pc.canvas.toDataURL('image/png'), data: JSON.stringify(data), errors, result: `${id} ${ms} ms` };
  if (ps) out[`${prefix}${name}.shadow.webp`] = ps.canvas.toDataURL('image/png');
  // the data as a file too (bake.ts `run` writes data: URLs only)
  out[`${name}.json`] = 'data:application/json;base64,' + btoa(JSON.stringify(data, null, 1));
  if (proof) Object.assign(out, proofB(id, data, pc.canvas, ps ? ps.canvas : null));
  return out;
}
function edgeAlpha(sp) {
  const { W, H, rgba } = sp, a = (x, y) => rgba[(y * W + x) * 4 + 3];
  for (let x = 0; x < W; x++) { if (a(x, 0) > 8) return 'top'; if (a(x, H - 1) > 8) return 'bottom'; }
  for (let y = 0; y < H; y++) { if (a(0, y) > 8) return 'left'; if (a(W - 1, y) > 8) return 'right'; }
  return null;
}

/**
 * Proof sheet of a baked atlas (bakeB with proof: true): every facing and frame cut from the packed atlas and
 * drawn at its anchor on #0b1018 with its shadow, a cyan cross at the anchor and the overlay points (green:
 * cradles, halo, hold; yellow: chute); plus the same at k = 1/3 (a Grunt about 30 px high).
 */
function proofB(id, d, img, sh) {
  const below = Math.max(...d.sprites.map((q) => q[3] - q[5]));
  const n = d.facings, cell = Math.ceil(d.radius / 0.8 * 2 + 30), H = Math.ceil(d.top + below + 40);
  const c = document.createElement('canvas'); c.width = cell * n; c.height = H * d.frames;
  const x = c.getContext('2d'); x.fillStyle = '#0b1018'; x.fillRect(0, 0, c.width, c.height);
  for (let f = 0; f < n; f++) for (let k = 0; k < d.frames; k++) {
    const i = f * d.frames + k, [sx, sy, w, h, ax, ay] = d.sprites[i];
    const ox = f * cell + cell / 2, oy = k * H + d.top + 20;
    if (sh && k === 0) { const [qx, qy, qw, qh, qax, qay] = d.shadow.frames[f]; x.drawImage(sh, qx, qy, qw, qh, ox - qax * 2, oy - qay * 2, qw * 2, qh * 2); }
    x.drawImage(img, sx, sy, w, h, ox - ax, oy - ay, w, h);
    x.strokeStyle = '#2fe4ff'; x.beginPath(); x.moveTo(ox - 4, oy); x.lineTo(ox + 4, oy); x.moveTo(ox, oy - 4); x.lineTo(ox, oy + 4); x.stroke();
    if (d.points) for (const [nm, [px, py]] of Object.entries(d.points[i])) { x.fillStyle = nm.startsWith('chute') ? '#ffd23a' : '#7dff8a'; x.fillRect(ox + px - 2, oy + py - 2, 4, 4); }
    x.fillStyle = '#8b97a8'; x.font = '11px sans-serif'; x.fillText(`f${f} k${k}`, f * cell + 3, k * H + 12);
  }
  const s3 = document.createElement('canvas'); s3.width = Math.ceil(c.width / 3); s3.height = Math.ceil(c.height / 3);
  const x3 = s3.getContext('2d'); x3.imageSmoothingQuality = 'high'; x3.drawImage(c, 0, 0, s3.width, s3.height);
  return { [`proof-${id}.png`]: c.toDataURL('image/png'), [`proof-${id}-small.png`]: s3.toDataURL('image/png') };
}

// ---------------------------------------------------------------- registry (concept only; not UNITS)

/** id -> builder, render window size (tiles, as UNITS[k].size), frames, facings (final), name. */
export const NEXT_B = {
  splitter: { name: 'Splitter', build: (p) => splitter(p), size: 0.34, frames: 4 },
  'splitter-part': { name: 'Splitter part', build: (p) => splitterPart(p), size: 0.14, frames: 4 },
  carrier: { name: 'Carrier', build: (p) => carrierB(p, { load: 10 }), size: 0.42, frames: 1 },
  'carrier-offspring': { name: 'Tick', build: (p) => tick(p), size: 0.13, frames: 4 },
  broodmother: { name: 'Broodmother', build: (p) => broodmother(p, { held: 6 }), size: 0.5, frames: 4 },
  'broodmother-empty': { name: 'Broodmother (1 left)', build: (p) => broodmother(p, { held: 1 }), size: 0.5, frames: 4 },
  'broodmother-laying': { name: 'Broodmother (laying)', build: (p) => broodmother(p, { held: 3, lay: 0.6 }), size: 0.5, frames: 4 },
  'brood-offspring': { name: 'Hatchling', build: (p) => hatchling(p), size: 0.16, frames: 4 },
  guardian: { name: 'Guardian', build: (p) => guardian(p), size: 0.3, frames: 4 },
  spark: { name: 'Spark', build: (p) => spark(p), size: 0.12, frames: 2 },
};

// ---------------------------------------------------------------- rendering

const EXPOSURE = 0.68;
/** Render a model as the game's sprites are rendered (bakeunits.js: render + glow + warm rim). */
function renderModel(g, size, ppt, facing = 1, n = 8, ss = 2) {
  const win = { x0: -size, z0: -1.65 * size, w: 2 * size, h: 2.3 * size };
  const root = new K.THREE.Group(); root.add(g); g.rotation.y = yawForFacing(facing, n);
  const shadowSize = Math.min(4096, Math.round(512 * ppt / 78 * Math.max(1, size / 0.35)));
  return rim(render(root, win, ppt, { exposure: EXPOSURE, quality: 1, ss, shadowSize: Math.min(shadowSize, 4096), glow: { r: 0.016, k: 1.1 } }), ppt);
}
/** Sprite + shadow on one canvas (transparent background). */
function spCanvas(sp, shadowAlpha = 0.7) {
  const c = document.createElement('canvas'); c.width = sp.W; c.height = sp.H;
  const x = c.getContext('2d');
  x.drawImage(K.shadowCanvas(sp, [8, 10, 14], shadowAlpha), 0, 0);
  x.drawImage(K.spriteCanvas(sp), 0, 0);
  return c;
}
function bbox(c) {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 6) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
/** Downscale by halving steps (high quality), then to the exact size. */
function scaleTo(src, w, h) {
  let c = src;
  while (c.width / 2 >= w && c.height / 2 >= h) {
    const n = document.createElement('canvas'); n.width = Math.round(c.width / 2); n.height = Math.round(c.height / 2);
    const x = n.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, n.width, n.height); c = n;
  }
  const n = document.createElement('canvas'); n.width = Math.max(1, Math.round(w)); n.height = Math.max(1, Math.round(h));
  const x = n.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, n.width, n.height);
  return n;
}

/** One large still: the facing of a unit walking towards the lower right, 768 x 768, see-through. */
function still(spec, frame = 0, S = 768) {
  // render big enough that the unit fills about 88 % of the still after trimming
  const ppt = Math.min(4200, (S * 1.25) / (2 * spec.size));
  const sp = renderModel(spec.build(frame / (spec.frames || 4)), spec.size, ppt, 1, 8, 2);
  const c = spCanvas(sp, 0.55), b = bbox(c);
  const out = document.createElement('canvas'); out.width = S; out.height = S;
  if (!b) return { canvas: out, empty: true };
  const k = Math.min((S * 0.88) / b.w, (S * 0.88) / b.h);
  const crop = document.createElement('canvas'); crop.width = b.w; crop.height = b.h;
  crop.getContext('2d').drawImage(c, -b.x0, -b.y0);
  const sc = k < 1 ? scaleTo(crop, b.w * k, b.h * k) : crop;
  const w = k < 1 ? sc.width : b.w * k, h = k < 1 ? sc.height : b.h * k;
  const x = out.getContext('2d'); x.imageSmoothingQuality = 'high';
  x.drawImage(sc, Math.round((S - w) / 2), Math.round((S - h) / 2), w, h);
  return { canvas: out, empty: false };
}

/**
 * The stills and the line-up. opts: { only: [ids] } to render some stills only; { lineup: false } to skip it;
 * { ppt (line-up render, 234), tile (line-up pixels per tile, 78 = the size on a phone at DPR 2) }.
 */
export async function stills(opts = {}) {
  const out = {}, errors = [], notes = [];
  const ids = opts.only ?? Object.keys(NEXT_B);
  if (opts.stills !== false) for (const id of ids) {
    const spec = NEXT_B[id];
    if (!spec) { errors.push('unknown id ' + id); continue; }
    const t0 = performance.now();
    const r = still(spec, opts.frame ?? 0);
    if (r.empty) errors.push(id + ': empty still');
    out[id + '.png'] = r.canvas.toDataURL('image/png');
    notes.push(`${id} ${Math.round(performance.now() - t0)} ms`);
  }
  if (opts.lineup !== false) {
    const ppt = opts.ppt ?? 234, tile = opts.tile ?? 78, k = tile / ppt;
    // groups: each unit followed by what comes out of it; references (today's Grunt and Swarm) at the end
    const row = [
      ['splitter', 'Splitter', NEXT_B.splitter], ['splitter-part', 'part', NEXT_B['splitter-part']],
      ['carrier', 'Carrier', NEXT_B.carrier], ['carrier-offspring', 'Tick', NEXT_B['carrier-offspring']],
      ['broodmother', 'Broodmother', NEXT_B.broodmother], ['broodmother-empty', '1 left', NEXT_B['broodmother-empty']],
      ['broodmother-laying', 'laying', NEXT_B['broodmother-laying']], ['brood-offspring', 'Hatchling', NEXT_B['brood-offspring']],
      ['guardian', 'Guardian', NEXT_B.guardian],
      ['ref-grunt', 'ref: Grunt', { build: (p) => trooper(p), size: 0.27, frames: 4 }],
      ['ref-swarm', 'ref: Swarm', { build: (p) => swarmDrone(p), size: 0.2, frames: 4 }],
    ];
    const facings = opts.facings ?? [1, 0, 3, 6]; // SE (the stills), E, SW, N (of 8)
    const cells = [];
    for (const [id, label, spec] of row) {
      const sprites = facings.map((f) => { const c = spCanvas(renderModel(spec.build(0), spec.size, ppt, f, 8, 2), 0.7); return scaleTo(c, c.width * k, c.height * k); });
      cells.push({ id, label, sprites });
    }
    const pad = 6, labelH = 14;
    const cellW = (c) => c.sprites.reduce((a, s) => a + s.width, 0) - (c.sprites.length - 1) * Math.round(tile * 0.1) + pad * 2;
    const W = cells.reduce((a, c) => a + cellW(c), 0) + pad * 2;
    const H = Math.max(...cells.flatMap((c) => c.sprites.map((s) => s.height))) + labelH + pad * 2;
    const small = document.createElement('canvas'); small.width = W; small.height = H;
    const x = small.getContext('2d'); x.fillStyle = '#0b1018'; x.fillRect(0, 0, W, H);
    let ox = pad;
    for (const c of cells) {
      let sx = ox + pad;
      for (const s of c.sprites) { x.drawImage(s, sx, H - labelH - pad - s.height); sx += s.width - Math.round(tile * 0.1); }
      x.fillStyle = '#8b97a8'; x.font = '10px sans-serif'; x.fillText(c.label, ox + pad, H - 4);
      x.strokeStyle = '#1a2230'; x.beginPath(); x.moveTo(ox + cellW(c) - 0.5, 4); x.lineTo(ox + cellW(c) - 0.5, H - 4); x.stroke();
      ox += cellW(c);
    }
    // a tile for scale: one board tile at this size, outlined at the left top
    x.strokeStyle = '#2f4a5a'; x.strokeRect(pad + 0.5, pad + 0.5, tile, tile); x.fillStyle = '#3d5566'; x.fillText('1 tile', pad + 3, pad + 12);
    // the same at 4 x (nearest), stacked under it
    const big = document.createElement('canvas'); big.width = W * 4; big.height = H * 4 + H;
    const bx = big.getContext('2d'); bx.fillStyle = '#0b1018'; bx.fillRect(0, 0, big.width, big.height);
    bx.drawImage(small, 0, 0);
    bx.imageSmoothingEnabled = false; bx.drawImage(small, 0, H, W * 4, H * 4);
    out['lineup-b.png'] = big.toDataURL('image/png');
    out['lineup-b-1x.png'] = small.toDataURL('image/png');
    notes.push(`lineup ${W} x ${H} at ${tile} px per tile`);
  }
  if (opts.scene) Object.assign(out, scene(opts));
  return { ...out, errors, result: notes.join('; ') };
}

/**
 * A mock-up at board size of what the renderer would add at run time: the Guardian's aura ring (radius in
 * tiles) around it with Grunts inside it, and a Broodmother with Hatchlings behind it on the lane.
 */
function scene(opts = {}) {
  const ppt = 234, tile = opts.tile ?? 78, k = tile / ppt, aura = opts.aura ?? 1.5;
  const W = Math.round(tile * 8), H = Math.round(tile * 4);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); x.fillStyle = '#0b1018'; x.fillRect(0, 0, W, H);
  // a lane band
  x.fillStyle = '#141b26'; x.fillRect(0, H * 0.25, W, H * 0.5);
  const put = (spec, f, px, py) => {
    const sp = renderModel(spec.build(0), spec.size, ppt, f, 8, 2);
    const cv = scaleTo(spCanvas(sp, 0.7), sp.W * k, sp.H * k);
    // the window's ground origin is at (size, 1.65 size) tiles from the top left
    x.drawImage(cv, px - spec.size * tile, py - 1.65 * spec.size * tile);
  };
  const grunt = { build: (p) => trooper(p), size: 0.27, frames: 4 };
  // Guardian with its ring (the renderer's part: a thin bright ring and a faint fill, plus a hex glint on protected units)
  const gx = tile * 2.2, gy = H * 0.5;
  x.save(); x.translate(gx, gy); x.scale(1, 0.62);
  x.beginPath(); x.arc(0, 0, aura * tile, 0, Math.PI * 2);
  x.fillStyle = 'rgba(255,60,30,0.07)'; x.fill();
  x.setLineDash([tile * 0.18, tile * 0.1]); x.lineWidth = 2; x.strokeStyle = 'rgba(255,70,40,0.75)'; x.stroke();
  x.restore();
  for (const [dx, dy] of [[-0.9, -0.25], [0.8, 0.3], [-0.4, 0.45], [0.7, -0.35]]) {
    put(grunt, 0, gx + dx * tile, gy + dy * tile);
    // protected mark over the unit: a small red chevron (the renderer's part, not colour alone: a shape)
    x.fillStyle = 'rgba(255,90,60,0.9)';
    const mx = gx + dx * tile, my = gy + dy * tile - tile * 0.5;
    x.beginPath(); x.moveTo(mx - 4, my - 3); x.lineTo(mx, my + 1); x.lineTo(mx + 4, my - 3); x.lineTo(mx + 4, my - 1); x.lineTo(mx, my + 3); x.lineTo(mx - 4, my - 1); x.closePath(); x.fill();
  }
  put(NEXT_B.guardian, 0, gx, gy);
  // Broodmother walking east, Hatchlings behind it
  const bx = tile * 6.0, by = H * 0.5;
  for (const dx of [-1.6, -1.1, -0.7]) put(NEXT_B['brood-offspring'], 0, bx + dx * tile, by + (dx === -1.1 ? 0.12 : -0.08) * tile);
  put(NEXT_B['broodmother-laying'], 0, bx, by);
  return { 'scene-b.png': c.toDataURL('image/png') };
}

/**
 * Quick check of every ART-B id at the game's scale with supersampling 1 (about a ninth of a bake's work): no
 * frame touches its window edge, and the atlas sizes (packed as the bake packs; trimmed sizes equal the bake's
 * within a pixel). Returns a JSON summary and a proof sheet of facing-0..n frame 0 of every id at k = 1/3.
 */
export async function checkB({ ppt = 234, ids = Object.keys(ART_B) } = {}) {
  const errors = [], rows = [], sum = {};
  for (const id of ids) {
    const spec = ART_B[id], s = spec.size, win = { x0: -s, z0: -1.65 * s, w: 2 * s, h: 2.3 * s };
    const sprites = [], shadows = [], first = [];
    for (let f = 0; f < spec.facings; f++) for (let k = 0; k < spec.frames; k++) {
      const g = spec.build(k / spec.frames);
      const root = new K.THREE.Group(); root.add(g); g.rotation.y = yawForFacing(f, spec.facings);
      const sp = render(root, win, ppt, { exposure: EXPOSURE, quality: 1, ss: 1, shadowSize: 1024, ground: k === 0, glow: { r: 0.016, k: 1.1 } });
      const e = edgeAlpha(sp); if (e) errors.push(`${id}: facing ${f} frame ${k} touches the ${e} edge`);
      const tr = trimColor(sp); sprites.push(tr);
      if (k === 0 && spec.shadow !== false) shadows.push(trimShadow(sp, 0.75));
      if (k === 0) first.push(sp);
    }
    const pc = pack(sprites, 4096), ps = shadows.length ? pack(shadows, 4096) : null;
    const hMax = Math.max(...sprites.map((q) => q.h)), wMax = Math.max(...sprites.map((q) => q.w));
    sum[id] = { facings: spec.facings, frames: spec.frames, sprites: sprites.length, atlas: [pc.canvas.width, pc.canvas.height], shadowAtlas: ps ? [ps.canvas.width, ps.canvas.height] : null,
      decodedBytes: pc.canvas.width * pc.canvas.height * 4 + (ps ? ps.canvas.width * ps.canvas.height * 4 : 0), maxSprite: [wMax, hMax], heightTiles: Math.round(Math.max(...sprites.map((q) => q.ay)) / ppt * 100) / 100 };
    rows.push({ id, first });
  }
  // sheet: each id one row, its facings (frame 0) side by side, at k = 1/3 on #0b1018
  const k = 1 / 3, cw = 90, rh = 110;
  const c = document.createElement('canvas'); c.width = cw * 16 + 90; c.height = rh * rows.length;
  const x = c.getContext('2d'); x.fillStyle = '#0b1018'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high';
  rows.forEach(({ id, first }, r) => {
    x.fillStyle = '#8b97a8'; x.font = '11px sans-serif'; x.fillText(id, 4, r * rh + 14);
    first.forEach((sp, f) => {
      const cv = spCanvas(sp, 0.7), ox = 90 + f * cw + cw / 2, oy = r * rh + rh * 0.72;
      x.drawImage(cv, ox - sp.ax * k, oy - sp.ay * k, sp.W * k, sp.H * k);
    });
  });
  return { 'check-b.png': c.toDataURL('image/png'), 'check-b.json': 'data:application/json;base64,' + btoa(JSON.stringify(sum, null, 1)), errors, result: Object.entries(sum).map(([i, v]) => `${i} ${v.atlas.join('x')} ${(v.decodedBytes / 1e6).toFixed(2)} MB`).join('; ') };
}
