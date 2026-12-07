// The enemy army of the tower RPG world: the nine kinds of the old Future age (art/ages/future/units.js) rebuilt
// for 234 px per tile. The old models were made to be read at about 25 px tall (soldiers in red suits with bare
// hands, flat red blocks); here every kind is a MACHINE of a hostile mechanical army in red armour against the
// player's gunmetal, orange and cyan: chamfered red plates on dark steel frames, exposed joints and pistons,
// panel seams, red light strips and lenses (glow added by the bake), each kind with its own silhouette.
//
// Kept from the old game, because the fight reuses its enemy logic: the nine kinds, their names, relative sizes,
// render windows (size), strides, frame counts (4 walk frames, 1 for vehicles) and facings (8; 16 for the
// champion and the boss). Builders take a walk phase in [0, 1) and return a Group, nose +Z, standing on y = 0;
// phase 0 and 1 give the same pose, so every walk cycle loops.
import * as K from '../../kit/index.js';
import * as R from '../kit.js';
const { THREE } = K;

// ---------------------------------------------------------------- palette

/** Enemy light colour: a hot red that reads apart from the towers' orange. */
export const RED_LIGHT = 0xff2a12;
let _P = null;
function pal() {
  if (_P) return _P;
  const M = R.mats();
  _P = {
    // red armour: lacquered plates with worn bright edges, a darker red for under-plates and trim
    red: K.surface('plain', 0x8c120b, { rough: 0.42, metal: 0.45, grime: 0.3, edge: 1.3, wear: 0.15, seed: 11 }),
    redP: K.surface('plain', 0x7e1009, { rough: 0.46, metal: 0.45, grime: 0.34, edge: 1.3, wear: 0.15, seed: 12 }), // (the 'panels' pattern read as dot noise at 234 px/tile)
    redD: K.surface('plain', 0x4a0a06, { rough: 0.46, metal: 0.5, grime: 0.32, edge: 1.2, wear: 0.15, seed: 13 }),
    // the frame between the plates: dark steel and machined joints (the towers' own dark materials)
    frame: M.dark, black: M.black, steel: M.steel, steelL: M.steelLight, plateDark: M.plateDark,
    glass: K.glass(0x14181c),
    // the technician's pale ceramic plates (the healer must read apart from the soldiers)
    white: K.surface('plain', 0xc9cbc8, { rough: 0.38, metal: 0.1, grime: 0.3, edge: 1.4, wear: 0.3, seed: 14, physical: true, clearcoat: 0.3 }),
  };
  return _P;
}
const lit = (i = 3.8) => R.lit(RED_LIGHT, i * 1.25);
const strip = (len, th, o = {}) => R.strip(len, th, RED_LIGHT, { ...o, intensity: (o.intensity ?? 3.0) * 1.35 });
/** A lit lens facing +Z: dark rim, red core, hot centre. */
function lens(r, depth = 0.008) {
  const P = pal(), g = K.group();
  g.add(R.zTube(r * 1.3, -depth, 0, P.frame, 0, 0, 14));
  const core = R.zTube(r, -depth * 0.4, 0.002, lit(3.2), 0, 0, 14); core.userData.noShadow = true; g.add(core);
  return g;
}
/** A chamfered beam between points a and b ([x, y, z]), cross-section w x h (h along the local up). */
function beam(a, b, w, h, mat, c = 0.008) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
  const g = K.group(R.cbox(w, h, L, mat, { c, b: Math.min(c, 0.006) }, 0, -h / 2, 0));
  g.position.copy(A.clone().add(B).multiplyScalar(0.5));
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize());
  return g;
}
/** Joint: a short machined cylinder along x (a hinge) with a dark core. */
function hinge(r, len, x = 0, y = 0, z = 0) {
  const P = pal(), g = K.group();
  const c = K.cyl(r, r, len, P.steel, 14); c.rotation.z = Math.PI / 2; c.position.set(0, 0, 0); g.add(c);
  for (const s of [-1, 1]) { const cap = K.cyl(r * 0.55, r * 0.55, 0.004, P.black, 10); cap.rotation.z = Math.PI / 2; cap.position.set(s * len / 2, 0, 0); g.add(cap); }
  g.position.set(x, y, z);
  return g;
}

// ---------------------------------------------------------------- the android rig

/**
 * Combat android with the proportions and walk cycle of the kit's humanoid (art/kit/rigs.js), so the old
 * strides and animation timing still fit: hips at 0.15, about 0.37 tall. o: phase, bulk, stride, pose
 * ('carry' | 'swing' | 'shield' | 'aim'), armour (material), trim (material), head ('trooper' | 'heavy' | 'tech').
 * Returns { g, body, head, armL, armR, handL, handR, legs }.
 */
export function android(o = {}) {
  const P = pal();
  const ph = o.phase ?? 0, b = o.bulk ?? 1, st = o.stride ?? 0.5;
  const A = o.armour ?? P.red, A2 = o.trim ?? P.redD, F = P.frame;
  const g = K.group();
  const s = Math.sin(ph * Math.PI * 2), c = Math.cos(ph * Math.PI * 2);
  const hipY = 0.15;
  const legs = [];
  for (const side of [-1, 1]) {
    const leg = K.group(); leg.position.set(side * 0.034 * b, hipY, 0);
    const swing = side * s * st, lift = Math.max(0, side * c) * 0.5;
    leg.rotation.x = swing - lift * 0.35;
    g.add(leg);
    leg.add(hinge(0.016 * b, 0.05 * b, 0, -0.004, 0));
    // thigh: a dark strut with a red armour plate on the front and outer side
    leg.add(R.cbox(0.026 * b, 0.07, 0.03 * b, F, { c: 0.006 }, 0, -0.078, -0.002));
    leg.add(R.cbox(0.044 * b, 0.06, 0.026 * b, A, { c: 0.01, taper: 0.12, taperZ: false }, side * 0.003, -0.07, 0.01));
    leg.add(K.at(strip(0.022, 0.004, { vertical: true, frame: 0.002, depth: 0.004 }), side * 0.024 * b, -0.034, 0.012).rotateY(side * Math.PI / 2));
    const knee = K.group(); knee.position.set(0, -0.078, 0); knee.rotation.x = lift * 0.9; leg.add(knee);
    knee.add(hinge(0.014 * b, 0.042 * b));
    knee.add(R.cbox(0.04 * b, 0.032, 0.02, A2, { c: 0.008 }, 0, -0.024, 0.02)); // knee guard
    // shin: armoured, wider at the calf; a piston behind
    knee.add(R.cbox(0.04 * b, 0.064, 0.042 * b, A, { c: 0.011, taper: -0.15 }, 0, -0.07, 0.002));
    knee.add(K.rod([0, -0.012, -0.02 * b], [0, -0.06, -0.024 * b], 0.006 * b, P.steelL, 8));
    // foot: a dark wedge with a red toe cap
    knee.add(R.cbox(0.046 * b, 0.018, 0.07 * b, F, { c: 0.007 }, 0, -0.078, 0.012));
    knee.add(R.cbox(0.044 * b, 0.012, 0.022 * b, A2, { c: 0.005 }, 0, -0.07, 0.04 * b));
    legs.push(leg);
  }
  const bob = Math.abs(c) * 0.008;
  const body = K.group(); body.position.y = hipY + bob; body.rotation.x = o.lean ?? 0.06; g.add(body);
  // pelvis and abdomen: dark, ribbed
  body.add(R.cbox(0.1 * b, 0.034, 0.064 * b, F, { c: 0.01 }, 0, -0.022, 0));
  body.add(R.cbox(0.064 * b, 0.05, 0.05 * b, P.plateDark, { c: 0.01 }, 0, 0.0, 0));
  for (let i = 0; i < 3; i++) body.add(R.cbox(0.07 * b, 0.007, 0.054 * b, P.steel, { c: 0.003 }, 0, 0.008 + i * 0.013, 0));
  // chest: a red cuirass widening to the shoulders, an inset plate and a light strip
  body.add(R.cbox(0.124 * b, 0.084, 0.082 * b, A, { c: 0.022, taper: -0.12 }, 0, 0.046, 0));
  body.add(K.at(R.inset(0.06 * b, 0.032, A2, { c: 0.008, d: 0.008 }), 0, 0.098, 0.044 * b));
  body.add(K.at(strip(0.034 * b, 0.006), 0, 0.068, 0.046 * b));
  body.add(R.cbox(0.084 * b, 0.016, 0.07 * b, F, { c: 0.006 }, 0, 0.128, -0.004)); // collar
  // power pack on the back: vents with a red glow
  body.add(R.cbox(0.084 * b, 0.084, 0.04 * b, F, { c: 0.012 }, 0, 0.034, -0.056 * b));
  body.add(K.at(R.vents(0.056 * b, 0.04, 3, { slotLit: RED_LIGHT }), 0, 0.094, -0.077 * b).rotateY(Math.PI));
  body.add(R.cbox(0.09 * b, 0.016, 0.044 * b, A2, { c: 0.006 }, 0, 0.116, -0.056 * b));
  // head
  const head = K.group(); head.position.set(0, 0.168, 0.004); body.add(head);
  buildHead(head, o.head ?? 'trooper', A, A2);
  // arms: shoulder pivots and the humanoid's poses
  const pose = o.pose ?? 'carry';
  const arms = [], hands = [];
  for (const side of [-1, 1]) {
    const arm = K.group(); arm.position.set(side * 0.078 * b, 0.112, 0);
    let rx = -side * s * 0.45, rz = 0;
    if (pose === 'carry') { rx = -0.95 + side * 0.12; rz = -side * 0.4; }
    if (pose === 'aim') { rx = -1.45; rz = -side * (side > 0 ? 0.15 : 0.55); }
    if (pose === 'shield' && side === -1) { rx = -1.25; rz = 0.2; }
    if (pose === 'shield' && side === 1) { rx = -0.6; rz = -0.25; }
    arm.rotation.set(rx, 0, rz);
    body.add(arm);
    // pauldron: a red plate over the shoulder joint (does not turn with the swing as much as it would on a person)
    arm.add(R.cbox(0.05 * b, 0.034, 0.062 * b, A, { c: 0.012, taper: 0.2 }, side * 0.008, -0.016, 0));
    arm.add(R.cbox(0.052 * b, 0.008, 0.064 * b, A2, { c: 0.003 }, side * 0.008, -0.022, 0));
    arm.add(R.cbox(0.026 * b, 0.06, 0.028 * b, F, { c: 0.006 }, 0, -0.07, 0));
    arm.add(hinge(0.012 * b, 0.032 * b, 0, -0.066, 0));
    arm.add(R.cbox(0.036 * b, 0.05, 0.04 * b, A, { c: 0.01, taper: -0.1 }, 0, -0.114, 0)); // forearm armour
    const hand = K.group(); hand.position.set(0, -0.112, 0); arm.add(hand);
    hand.add(R.cbox(0.028 * b, 0.026, 0.03 * b, F, { c: 0.006 }, 0, -0.026, 0)); // armoured fist
    arms.push(arm); hands.push(hand);
  }
  return { g, body, head, armL: arms[0], armR: arms[1], handL: hands[0], handR: hands[1], legs };
}

function buildHead(head, kind, A, A2) {
  const P = pal();
  head.add(K.cyl(0.014, 0.018, 0.026, P.steel, 10, 0, -0.034, 0)); // neck
  if (kind === 'heavy') {
    // low armoured dome sunk between the shoulders, a wide visor slit
    head.add(R.cbox(0.07, 0.04, 0.066, A, { c: 0.016, taper: 0.25 }, 0, -0.02, 0));
    head.add(K.at(strip(0.05, 0.007, { frame: 0.003 }), 0, 0.0, 0.034));
    head.add(R.cbox(0.05, 0.014, 0.012, P.frame, { c: 0.004 }, 0, -0.022, 0.032));
    return;
  }
  // skull: a faceted helm with a dark face plate and a glowing visor slit; a crest ridge on top
  head.add(R.cbox(0.054, 0.05, 0.062, A, { c: 0.014, taper: 0.18 }, 0, -0.022, 0));
  head.add(R.cbox(0.046, 0.026, 0.014, P.frame, { c: 0.005 }, 0, -0.022, 0.028));
  head.add(K.at(strip(0.038, 0.007, { frame: 0.003, depth: 0.006 }), 0, 0.006, 0.031));
  head.add(R.cbox(0.012, 0.016, 0.054, A2, { c: 0.004, taper: 0.3 }, 0, 0.024, -0.002));
  for (const s of [-1, 1]) head.add(R.cbox(0.008, 0.03, 0.03, A2, { c: 0.003 }, s * 0.028, -0.016, -0.006)); // cheek plates
  if (kind === 'tech') {
    head.add(K.rod([0.024, 0.01, -0.01], [0.032, 0.06, -0.02], 0.003, P.steelL, 6));
    head.add(K.at(K.sphere(0.006, lit(3)), 0.032, 0.062, -0.02));
  } else {
    head.add(K.rod([-0.026, 0.0, -0.014], [-0.03, 0.05, -0.03], 0.0028, P.steelL, 6)); // antenna
  }
}

/** Pulse carbine for a hand: dark chamfered body, steel barrel, red cell and muzzle light. */
function carbine(hand, len = 0.2) {
  const P = pal();
  const r = K.group(); r.position.set(0, -0.022, 0.02); r.rotation.x = 1.0; hand.add(r);
  r.add(R.cbox(0.026, 0.036, len * 0.62, P.frame, { c: 0.007 }, 0, -0.026, len * 0.12));
  r.add(R.cbox(0.028, 0.012, len * 0.4, P.redD, { c: 0.004 }, 0, 0.008, len * 0.06));
  r.add(R.cbox(0.014, 0.03, 0.024, P.frame, { c: 0.004 }, 0, -0.05, len * 0.0)); // grip / magazine
  r.add(R.zTube(0.008, len * 0.4, len * 0.78, P.steel, 0, -0.008, 12));
  r.add(R.zTube(0.011, len * 0.66, len * 0.74, P.frame, 0, -0.008, 12));
  const m = K.at(lens(0.007), 0, -0.008, len * 0.785); r.add(m);
  r.add(K.at(strip(0.04, 0.005, { frame: 0.002, depth: 0.004 }), 0.0141, -0.01, len * 0.16).rotateY(Math.PI / 2));
  return r;
}

// ---------------------------------------------------------------- the seven ordinary kinds

// mite: Trooper. The basic android soldier with a carbine.
export function trooper(phase = 0) {
  const h = android({ phase, pose: 'carry' });
  carbine(h.handR, 0.27); // a long rifle: the trooper's silhouette is a line across the body
  h.head.add(R.cbox(0.01, 0.034, 0.05, pal().redD, { c: 0.003, taper: 0.5 }, 0, 0.03, -0.012)); // tall crest
  return h.g;
}

/** Hover pad: a dark ducted ring with a red glowing emitter underneath. */
function hoverPad(r, y) {
  const P = pal(), g = K.group();
  g.add(K.at(K.bcyl(r, 0.026, P.frame, 0.006, 16), 0, y - 0.013, 0));
  g.add(K.at(K.torus(r * 0.96, 0.006, P.steel, 20), 0, y + 0.012, 0).rotateX(Math.PI / 2));
  const e = K.at(K.cyl(r * 0.72, r * 0.72, 0.004, lit(2.4), 16), 0, y - 0.016, 0); e.userData.noShadow = true; g.add(e);
  return g;
}

// runner: Hover Bike. A sleek red hull with a raked nose, intakes, a rear thruster and an android rider.
export function hoverBike() {
  const P = pal(), g = K.group();
  // hull: side profile [z, y] extruded across x, a dark keel under it
  g.add(R.slab([[-0.21, 0.07], [0.1, 0.06], [0.235, 0.085], [0.215, 0.115], [0.07, 0.14], [-0.12, 0.15], [-0.225, 0.125]], 0.1, P.red, 0.014));
  g.add(R.slab([[-0.19, 0.045], [0.16, 0.045], [0.2, 0.075], [-0.2, 0.08]], 0.07, P.frame, 0.008));
  // side armour skirts with a light strip and intake grilles
  for (const s of [-1, 1]) {
    const sk = R.slab([[-0.16, 0.065], [0.14, 0.065], [0.18, 0.095], [-0.13, 0.11]], 0.018, P.redD, 0.005); sk.position.x = s * 0.058; g.add(sk);
    g.add(K.at(strip(0.12, 0.006, { frame: 0.002, depth: 0.004 }), s * 0.0675, 0.088, 0.0).rotateY(s * Math.PI / 2));
    g.add(K.at(R.vents(0.05, 0.026, 3), s * 0.052, 0.125, 0.12).rotateY(s * 0.5));
    g.add(R.cbox(0.03, 0.022, 0.13, P.redD, { c: 0.006, taper: 0.3 }, s * 0.07, 0.12, -0.11)); // rear fins
  }
  g.add(hoverPad(0.05, 0.055).translateZ(0.13));
  g.add(hoverPad(0.055, 0.055).translateZ(-0.12));
  // thruster: a steel nozzle with a red core at the stern
  g.add(R.zTube(0.034, -0.26, -0.2, P.steel, 0, 0.105, 16, 0.03));
  const th = R.zTube(0.024, -0.264, -0.255, lit(3.4), 0, 0.105, 16); th.userData.noShadow = true; g.add(th);
  g.add(R.cbox(0.06, 0.02, 0.1, P.frame, { c: 0.008 }, 0, 0.15, -0.06)); // seat
  g.add(R.cbox(0.09, 0.034, 0.03, P.glass, { c: 0.008, taper: 0.3 }, 0, 0.128, 0.15)); // screen
  g.add(K.at(lens(0.012), -0.03, 0.1, 0.232)); g.add(K.at(lens(0.012), 0.03, 0.1, 0.232)); // headlamps
  g.add(K.at(strip(0.06, 0.008), 0, 0.123, -0.225).rotateY(Math.PI));
  // rider: crouched over the hull, arms forward to the bars
  const h = android({ phase: 0.25, pose: 'swing', stride: 0 });
  h.g.position.set(0, 0.0, -0.05);
  h.legs.forEach((leg) => { leg.rotation.x = -1.3; });
  h.body.rotation.x = 0.6;
  h.armL.rotation.set(-1.15, 0, 0.12); h.armR.rotation.set(-1.15, 0, -0.12);
  g.add(h.g);
  return g;
}

// swarmling: Swarm Drone. A small armoured hover drone: hexagonal red shell, a red eye, three rotor ducts.
export function drone(phase = 0) {
  const P = pal(), g = K.group();
  const y = 0.1 + Math.sin(phase * Math.PI * 2) * 0.012;
  const b = K.group(); b.position.y = y; b.rotation.x = 0.15; g.add(b);
  // body: a dark core with a faceted red shell on top
  b.add(R.prism(R.ngon(6, 0.05), 0.03, P.frame, 0.006).translateY(-0.03));
  const sh = R.prism(R.ngon(6, 0.046), 0.026, P.red, 0.008); sh.position.y = 0.0; b.add(sh);
  b.add(R.prism(R.ngon(6, 0.026), 0.012, P.redD, 0.004).translateY(0.024));
  b.add(K.at(lens(0.013), 0, -0.006, 0.05)); // eye
  b.add(K.at(strip(0.02, 0.004, { frame: 0.002, depth: 0.003 }), 0, 0.016, -0.04).rotateY(Math.PI));
  // a short barrel slung under the eye
  b.add(R.zTube(0.006, 0.0, 0.07, P.steel, 0, -0.03, 8));
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2 + Math.PI / 2 + Math.PI / 3;
    const x = Math.cos(a) * 0.08, z = Math.sin(a) * 0.08;
    b.add(beam([Math.cos(a) * 0.03, 0.0, Math.sin(a) * 0.03], [x, 0.006, z], 0.014, 0.01, P.frame, 0.003));
    // rotor duct: a red ring, a dark hub and a translucent blur disc
    b.add(K.at(K.torus(0.032, 0.008, P.redD, 20), x, 0.008, z).rotateX(Math.PI / 2));
    b.add(K.at(K.cyl(0.008, 0.008, 0.012, P.steel, 10), x, 0.0, z));
    b.add(K.at(K.cyl(0.028, 0.028, 0.002, K.surface('plain', 0x3a3e44, { rough: 0.6, edge: 0.3 }), 18), x, 0.008, z));
    const tip = K.at(K.sphere(0.004, lit(3)), x + Math.cos(a) * 0.04, 0.008, z + Math.sin(a) * 0.04); tip.userData.noShadow = true; b.add(tip);
  }
  return g;
}

// brute: Exo-Suit. A heavy assault frame: broad armoured shoulders, the head sunk between them, a rotary
// cannon on the right arm, a shield plate on the left forearm, a reactor on the back.
export function exoSuit(phase = 0) {
  const P = pal();
  const h = android({ phase, bulk: 1.5, pose: 'carry', stride: 0.4, head: 'heavy', armour: P.redP });
  h.g.scale.setScalar(1.22);
  h.body.add(R.cbox(0.2, 0.06, 0.13, P.red, { c: 0.024, taper: 0.15 }, 0, 0.076, 0.004)); // chest block
  h.body.add(K.at(strip(0.08, 0.008), 0, 0.108, 0.07));
  for (const s of [-1, 1]) {
    h.body.add(R.cbox(0.08, 0.06, 0.11, P.red, { c: 0.02, taper: 0.25 }, s * 0.105, 0.1, 0)); // shoulder armour
    h.body.add(R.cbox(0.082, 0.012, 0.112, P.redD, { c: 0.004 }, s * 0.105, 0.096, 0));
    h.body.add(K.at(lens(0.008), s * 0.105, 0.13, 0.056));
  }
  h.head.position.y -= 0.024;
  // reactor: a dark drum on the back with glowing ribs and two exhaust stacks
  const re = K.group(); re.position.set(0, 0.06, -0.1); h.body.add(re);
  re.add(R.cbox(0.13, 0.11, 0.06, P.frame, { c: 0.014 }, 0, 0, 0));
  re.add(K.at(R.vents(0.09, 0.05, 3, { slotLit: RED_LIGHT }), 0, 0.075, -0.031).rotateY(Math.PI));
  for (const s of [-1, 1]) { re.add(K.cyl(0.012, 0.014, 0.07, P.steelL, 10, s * 0.045, 0.09, -0.01)); const t = K.at(K.cyl(0.009, 0.009, 0.004, lit(3.6), 10), s * 0.045, 0.161, -0.01); t.userData.noShadow = true; re.add(t); }
  // rotary cannon on the right fist
  const gn = K.group(); gn.position.set(0, -0.03, 0.0); gn.rotation.x = 1.0; h.handR.add(gn);
  gn.add(R.cbox(0.05, 0.05, 0.1, P.frame, { c: 0.012 }, 0, -0.05, 0.02));
  gn.add(R.cbox(0.052, 0.02, 0.07, P.red, { c: 0.006 }, 0, -0.004, 0.02));
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; gn.add(R.zTube(0.007, 0.06, 0.17, P.steel, Math.cos(a) * 0.014, -0.026 + Math.sin(a) * 0.014, 8)); }
  gn.add(R.zRing(0.024, 0.014, 0.15, P.frame, 0, -0.026, 16));
  gn.add(K.at(lens(0.01), 0, -0.026, 0.172));
  // shield plate on the left forearm
  const sp = K.group(); sp.position.set(-0.014, -0.02, 0.01); sp.rotation.x = 1.0; h.handL.add(sp);
  sp.add(R.cbox(0.014, 0.09, 0.07, P.red, { c: 0.01 }, -0.01, -0.08, 0));
  return h.g;
}

// shield: Shield Trooper. An android behind a projected red energy screen held in a heavy forearm frame.
export function shieldTrooper(phase = 0) {
  const P = pal();
  const h = android({ phase, pose: 'shield', bulk: 1.12 });
  const s = K.group(); s.position.set(0.04, -0.02, 0.06); s.rotation.x = 1.25; h.handL.add(s);
  s.add(R.cbox(0.05, 0.03, 0.05, P.frame, { c: 0.008 }, 0, -0.03, -0.01)); // emitter
  s.add(K.at(strip(0.03, 0.005, { frame: 0.002 }), 0, 0.0, 0.016));
  // the screen: a curved translucent pane in a dark frame with red-lit rails top and bottom and two struts
  const geo = new THREE.CylinderGeometry(0.2, 0.2, 0.3, 24, 1, true, -0.62, 1.24);
  const pane = new THREE.Mesh(geo, K.glass(0x7a1810, { emissive: 0xd0200e, emissiveIntensity: 1.1, side: THREE.DoubleSide }));
  pane.position.set(0, -0.15, -0.19); s.add(pane);
  for (const y of [-0.15, 0.15]) {
    const e = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 6, 24, 1.24), P.frame); e.rotation.set(Math.PI / 2, 0, Math.PI / 2 - 0.62); e.position.set(0, -0.15 + y, -0.19); s.add(e);
    const l = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.006, 6, 24, 1.24), lit(4)); l.rotation.set(Math.PI / 2, 0, Math.PI / 2 - 0.62); l.position.set(0, -0.15 + y, -0.19); l.userData.noShadow = true; s.add(l);
  }
  // side posts of the frame at both ends of the arc
  for (const a of [-0.62, 0.62]) s.add(K.at(K.cyl(0.012, 0.012, 0.32, P.frame, 8), Math.sin(a) * 0.2, -0.31, -0.19 + Math.cos(a) * 0.2));
  // a hex lattice etched into the screen: thin dark ribs
  for (let i = -2; i <= 2; i++) { const a = i * 0.22; const r = K.at(K.cyl(0.004, 0.004, 0.29, P.frame, 4), Math.sin(a) * 0.201, -0.295, -0.19 + Math.cos(a) * 0.201); s.add(r); }
  // a sidearm in the right hand
  const p = K.group(); p.rotation.x = 1.0; p.position.set(0, -0.02, 0.0); h.handR.add(p);
  p.add(R.cbox(0.022, 0.028, 0.08, P.frame, { c: 0.005 }, 0, -0.024, 0.04));
  p.add(K.at(lens(0.006), 0, -0.01, 0.082));
  return h.g;
}

// splitter: Hover Carrier. An open armoured hover pod carrying a squad of androids.
export function carrier() {
  const P = pal(), g = K.group();
  const y0 = 0.07;
  const outer = [], inner = [];
  for (let i = 0; i <= 28; i++) { const a = i / 28 * Math.PI * 2; outer.push([Math.cos(a) * 0.16, Math.sin(a) * 0.29]); inner.push([Math.cos(a) * 0.12, Math.sin(a) * 0.24]); }
  const shape = new THREE.Shape(outer.map(([x, z]) => new THREE.Vector2(x, -z)));
  shape.holes.push(new THREE.Path(inner.slice().reverse().map(([x, z]) => new THREE.Vector2(x, -z))));
  const tg = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 12 });
  tg.rotateX(-Math.PI / 2); tg.computeVertexNormals();
  const tub = new THREE.Mesh(tg, P.redP); tub.position.y = y0 + 0.012; g.add(tub);
  g.add(K.extrude(outer.map(([x, z]) => [x * 0.95, z * 0.95]), 0.04, P.frame, 0.01).translateY(y0 - 0.02));
  // a dark rim band with lights along both sides, armour ribs down the flanks
  const rim = K.extrude(outer.map(([x, z]) => [x * 1.01, z * 1.01]), 0.018, P.frame, 0.004); rim.position.y = y0 + 0.07; g.add(rim);
  g.add(K.extrude(outer.map(([x, z]) => [x * 1.0, z * 1.0]), 0.03, P.red, 0.008).translateY(y0 + 0.088));
  for (const s of [-1, 1]) {
    for (const z of [-0.16, -0.05, 0.06]) g.add(R.cbox(0.018, 0.07, 0.03, P.redD, { c: 0.006 }, s * 0.162, y0 + 0.01, z));
    g.add(K.at(strip(0.18, 0.006, { frame: 0.002, depth: 0.004 }), s * 0.163, y0 + 0.095, -0.05).rotateY(s * Math.PI / 2));
  }
  // nose: an armoured prow with two lenses; stern: an engine block with a glowing grille
  g.add(R.cbox(0.2, 0.05, 0.06, P.red, { c: 0.016, taper: 0.2 }, 0, y0 + 0.06, 0.27));
  g.add(K.at(lens(0.012), -0.05, y0 + 0.085, 0.302)); g.add(K.at(lens(0.012), 0.05, y0 + 0.085, 0.302));
  g.add(R.cbox(0.16, 0.06, 0.06, P.frame, { c: 0.012 }, 0, y0 + 0.05, -0.27));
  g.add(K.at(R.vents(0.12, 0.04, 3, { slotLit: RED_LIGHT }), 0, y0 + 0.1, -0.302).rotateY(Math.PI));
  for (const z of [0.17, -0.17]) for (const sx of [-1, 1]) g.add(hoverPad(0.045, y0 - 0.04).translateX(sx * 0.09).translateZ(z));
  // passengers: androids chest up, helmets with lit visors
  for (const [x, z] of [[-0.055, 0.12], [0.055, 0.12], [-0.055, -0.02], [0.055, -0.02], [0, -0.15]]) {
    const p = K.group(); p.position.set(x, y0 + 0.02, z); g.add(p);
    p.add(R.cbox(0.075, 0.09, 0.056, P.red, { c: 0.016, taper: -0.1 }, 0, 0, 0));
    p.add(R.cbox(0.085, 0.022, 0.06, P.redD, { c: 0.008 }, 0, 0.076, 0));
    const hd = K.group(); hd.position.set(0, 0.13, 0); p.add(hd); buildHead(hd, 'trooper', P.red, P.redD);
  }
  return g;
}

// healer: Field Technician. A repair android in pale ceramic plates with red trim, a beacon mast and a
// repair arm (the one kind that is not red-armoured, so it is found at a glance).
export function technician(phase = 0) {
  const P = pal();
  const h = android({ phase, pose: 'swing', armour: P.white, trim: P.red, head: 'tech' });
  // tool pack on the back with a mast and a lit beacon ring
  h.body.add(R.cbox(0.1, 0.1, 0.05, P.frame, { c: 0.012 }, 0, 0.0, -0.07));
  h.body.add(R.cbox(0.104, 0.02, 0.054, P.red, { c: 0.005 }, 0, 0.07, -0.07));
  h.body.add(K.rod([0.03, 0.1, -0.08], [0.03, 0.29, -0.09], 0.007, P.steelL));
  h.body.add(K.at(K.cyl(0.022, 0.018, 0.012, P.frame, 12), 0.03, 0.24, -0.09));
  const bc = K.at(K.sphere(0.024, lit(4.4), 0, 0, 0, 14), 0.03, 0.29, -0.09); bc.userData.noShadow = true; h.body.add(bc);
  const ring = K.at(K.torus(0.04, 0.006, lit(4), 20), 0.03, 0.262, -0.09); ring.rotation.x = Math.PI / 2; ring.userData.noShadow = true; h.body.add(ring);
  // a red cross-shaped light on the chest marks the healer
  h.body.add(K.at(strip(0.03, 0.007), 0, 0.09, 0.05));
  h.body.add(K.at(strip(0.03, 0.007, { vertical: true }), 0, 0.105, 0.05));
  // repair wand: a steel arm with a glowing emitter tip
  const w = K.group(); w.rotation.x = 1.1; h.handR.add(w);
  w.add(R.cbox(0.016, 0.016, 0.1, P.frame, { c: 0.004 }, 0, -0.02, 0.03));
  w.add(R.zTube(0.012, 0.08, 0.1, P.steel, 0, -0.012, 10));
  w.add(K.at(lens(0.01), 0, -0.012, 0.102));
  return h.g;
}

// ---------------------------------------------------------------- the champion

// champion: Walker. A two-legged assault walker: an armoured cab with a dark canopy between two big hip
// actuators, forward-kneed legs with pistons, twin cannons under the cab and a missile pod on its back.
export function walker(phase = 0) {
  const P = pal(), g = K.group();
  const s0 = Math.sin(phase * Math.PI * 2), c0 = Math.cos(phase * Math.PI * 2);
  const hipY = 0.36, bob = Math.abs(c0) * 0.012, HX = 0.22;
  for (const side of [-1, 1]) {
    const leg = K.group(); leg.position.set(side * HX, hipY, 0); g.add(leg);
    const sw = side * s0 * 0.42, lift = Math.max(0, side * c0) * 0.45;
    leg.rotation.x = sw - lift * 0.4 - 0.25;
    // thigh: a dark frame with red armour on the outer side and front
    leg.add(R.cbox(0.06, 0.18, 0.07, P.frame, { c: 0.012 }, 0, -0.19, 0));
    leg.add(R.cbox(0.08, 0.15, 0.06, P.red, { c: 0.018, taper: 0.1 }, side * 0.008, -0.17, 0.02));
    leg.add(K.at(strip(0.09, 0.008, { vertical: true }), side * 0.049, -0.09, 0.02).rotateY(side * Math.PI / 2));
    leg.add(K.rod([0, -0.03, -0.05], [0, -0.16, -0.045], 0.011, P.steelL, 10)); // piston
    leg.add(K.rod([0, -0.03, -0.05], [0, -0.09, -0.048], 0.016, P.frame, 10));
    const knee = K.group(); knee.position.set(0, -0.17, 0.0); knee.rotation.x = lift * 1.0 + 0.5; leg.add(knee);
    knee.add(hinge(0.04, 0.09));
    knee.add(R.cbox(0.056, 0.18, 0.06, P.frame, { c: 0.012 }, 0, -0.19, 0));
    knee.add(R.cbox(0.078, 0.12, 0.04, P.red, { c: 0.014, taper: -0.15 }, 0, -0.15, 0.035)); // shin guard
    knee.add(R.cbox(0.08, 0.016, 0.044, P.redD, { c: 0.004 }, 0, -0.04, 0.036));
    knee.add(K.rod([0, -0.03, -0.04], [0, -0.16, -0.036], 0.009, P.steelL, 10));
    const ft = K.group(); ft.position.set(0, -0.18, 0); ft.rotation.x = -(sw - lift * 0.4 - 0.25) - (lift + 0.5); knee.add(ft);
    ft.add(hinge(0.024, 0.07));
    ft.add(R.cbox(0.11, 0.03, 0.18, P.frame, { c: 0.012 }, 0, -0.03, 0.035));
    ft.add(R.cbox(0.1, 0.016, 0.05, P.red, { c: 0.006 }, 0, 0.0, 0.1));
    for (const tx of [-0.035, 0.035]) ft.add(R.cbox(0.03, 0.018, 0.04, P.steel, { c: 0.006, taper: 0.3 }, tx, -0.03, 0.135)); // toes
    ft.add(R.cbox(0.04, 0.02, 0.05, P.steel, { c: 0.006 }, 0, -0.03, -0.07)); // heel spur
  }
  const hull = K.group(); hull.position.y = hipY + bob; g.add(hull);
  for (const side of [-1, 1]) {
    const act = K.barrel(0.075, 0.1, P.steel, 20); act.rotation.y = Math.PI / 2 * side; act.position.set(side * 0.13, 0.02, 0); hull.add(act);
    hull.add(K.at(R.zRing(0.08, 0.02, 0, P.frame, 0, 0, 20), side * 0.17, 0.02, 0).rotateY(Math.PI / 2 * side));
    const cap = K.barrel(0.06, 0.02, P.red, 8); cap.rotation.y = Math.PI / 2 * side; cap.position.set(side * 0.23, 0.02, 0); hull.add(cap);
    hull.add(K.at(lens(0.016), side * 0.252, 0.02, 0).rotateY(Math.PI / 2 * side));
    // armour horns on the hip actuators, raking up and back
    hull.add(K.taper([[side * 0.2, 0.07, 0.02], [side * 0.25, 0.15, -0.03], [side * 0.27, 0.2, -0.1]], 0.026, 0.004, P.steelL, 10, 6));
    hull.add(K.taper([[side * 0.21, 0.0, -0.05], [side * 0.27, 0.04, -0.12]], 0.018, 0.003, P.steelL, 8, 6));
  }
  hull.add(R.cbox(0.24, 0.08, 0.2, P.frame, { c: 0.02 }, 0, -0.06, 0));
  // cab: a chamfered red shell, raked front, panel seams; canopy; side vents
  hull.add(R.slab([[-0.2, 0.0], [0.17, 0.0], [0.26, 0.06], [0.2, 0.15], [-0.14, 0.17], [-0.21, 0.1]], 0.24, P.redP, 0.022).translateY(0.03));
  hull.add(R.slab([[-0.19, 0.12], [0.15, 0.12], [0.19, 0.155], [-0.13, 0.205], [-0.2, 0.17]], 0.18, P.red, 0.016).translateY(0.0));
  // canopy: a raked dark windscreen on the front slope (a flat dark top read as a hole from above)
  const ws = R.cbox(0.15, 0.012, 0.09, P.glass, { c: 0.012 }, 0, 0, 0); ws.position.set(0, 0.168, 0.15); ws.rotation.x = 0.62; hull.add(ws);
  hull.add(K.at(strip(0.17, 0.016, { frame: 0.004, intensity: 4 }), 0, 0.15, 0.22).rotateX(-0.95)); // a glowing visor slit
  // roof: an armour plate with a lit spine, bolts and a sensor mast
  hull.add(R.cbox(0.13, 0.02, 0.17, P.redD, { c: 0.01, taper: 0.15 }, 0, 0.195, -0.02));
  hull.add(K.at(strip(0.12, 0.008, { vertical: true }), 0, 0.216, -0.02).rotateX(-Math.PI / 2));
  for (const sx of [-1, 1]) for (const z of [-0.08, 0.04]) hull.add(K.at(R.bolt(0.006), sx * 0.05, 0.215, z).rotateX(-Math.PI / 2));
  hull.add(K.rod([0, 0.2, -0.17], [0, 0.34, -0.2], 0.005, P.steelL, 6));
  { const ml = K.at(K.sphere(0.011, lit(3.6), 0, 0, 0, 10), 0, 0.345, -0.2); ml.userData.noShadow = true; hull.add(ml); }
    hull.add(K.at(strip(0.14, 0.01), 0, 0.12, 0.236).rotateX(-0.6));
  for (const s of [-1, 1]) {
    hull.add(K.at(R.vents(0.1, 0.05, 3, { slotLit: RED_LIGHT }), s * 0.122, 0.12, -0.04).rotateY(s * Math.PI / 2));
    hull.add(K.at(lens(0.012), s * 0.07, 0.07, 0.25));
  }
  // missile pod on the back: a box with a 2 x 3 grid of red-tipped tubes facing forward and up
  for (const px of [-0.1, 0.1]) {
    const pod = K.group(); pod.position.set(px, 0.2, -0.12); pod.rotation.x = -0.3; hull.add(pod);
    pod.add(R.cbox(0.1, 0.08, 0.11, P.frame, { c: 0.014 }, 0, 0, 0));
    pod.add(R.cbox(0.104, 0.02, 0.114, P.red, { c: 0.006 }, 0, 0.06, 0));
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      pod.add(R.zTube(0.015, 0.03, 0.06, P.steel, -0.025 + i * 0.05, 0.022 + j * 0.032, 10));
      const tip = K.at(K.sphere(0.01, lit(3.4), 0, 0, 0, 10), -0.025 + i * 0.05, 0.022 + j * 0.032, 0.062); tip.userData.noShadow = true; pod.add(tip);
    }
  }
  // twin cannons slung under the cab
  for (const side of [-1, 1]) {
    hull.add(R.cbox(0.05, 0.05, 0.1, P.frame, { c: 0.012 }, side * 0.07, -0.08, 0.1));
    hull.add(R.zTube(0.028, 0.1, 0.38, P.steel, side * 0.075, -0.055, 14));
    hull.add(R.zRing(0.038, 0.04, 0.22, P.frame, side * 0.075, -0.055, 14));
    hull.add(R.zRing(0.034, 0.04, 0.34, P.frame, side * 0.075, -0.055, 14));
    hull.add(K.at(lens(0.02), side * 0.075, -0.055, 0.382));
  }
  hull.add(K.at(K.vent(0.12, 0.04, 0.06, P.frame, P.steel), 0, 0.2, -0.2));
  return g;
}

// ---------------------------------------------------------------- the boss

// boss: Harvester. A six-legged siege machine: a long segmented red carapace on a dark chassis, a heavy
// harvester head with a cluster of red eyes and two steel cutter jaws that open and close as it walks,
// a reactor at the stern with glowing vents and exhaust stacks; tripod gait. Same size, legs and gait as the
// old age's bio-mechanical Harvester, but all machine.
export function harvester(phase = 0) {
  const P = pal(), g = K.group();
  const ph = phase * Math.PI * 2;
  const bodyY = 0.42 + Math.abs(Math.cos(ph)) * 0.015;
  const body = K.group(); body.position.y = bodyY; g.add(body);
  // chassis: a dark keel along the length with steel ribs under it
  body.add(R.cbox(0.28, 0.1, 0.8, P.frame, { c: 0.04 }, 0, -0.14, -0.14));
  for (let i = 0; i < 6; i++) body.add(R.cbox(0.32, 0.02, 0.03, P.steel, { c: 0.006 }, 0, -0.12, 0.16 - i * 0.12));
  // carapace: overlapping faceted shell segments (half domes, flat facets), wide at the thorax and tapering
  // to a pointed tail; dark seams between them glow red; a ridge of spikes along the spine
  const seg = (rx, ry, rz, mat, n = 9) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, n, 5, 0, Math.PI * 2, 0, Math.PI * 0.5).toNonIndexed(), mat); m.geometry.computeVertexNormals(); m.scale.set(rx, ry, rz); return m; };
  const segs = [[0.1, 0.27, 0.2, 0.17], [-0.06, 0.29, 0.21, 0.17], [-0.22, 0.27, 0.19, 0.16], [-0.37, 0.23, 0.16, 0.15], [-0.5, 0.18, 0.13, 0.13], [-0.61, 0.12, 0.09, 0.1]];
  segs.forEach(([z, rx, ry, rz], i) => {
    const sh = seg(rx, ry, rz, i % 2 ? P.red : P.redP, i < 2 ? 10 : 8); sh.position.set(0, -0.06 - i * 0.012, z); sh.rotation.x = -0.18; body.add(sh);
    const lip = seg(rx * 1.04, ry * 0.25, rz * 1.04, P.frame, i < 2 ? 10 : 8); lip.position.set(0, -0.075 - i * 0.012, z); lip.rotation.x = -0.18; body.add(lip);
    // a glowing vent slot on the back of each segment
    if (i > 0 && i < 5) { const gv = R.cbox(rx * 0.7, 0.012, 0.016, lit(3.6), { c: 0.004 }, 0, 0, 0); gv.position.set(0, ry * 0.62 - 0.07 - i * 0.012, z - rz * 0.62); gv.rotation.x = -0.9; gv.userData.noShadow = true; body.add(gv); }
    // a spike on the spine of every segment, raked back
    body.add(K.taper([[0, ry - 0.075 - i * 0.012, z + 0.02], [0, ry - 0.035 - i * 0.012, z - 0.04], [0, ry - 0.01 - i * 0.012, z - 0.1]], 0.026, 0.003, P.steelL, 8, 6));
    for (const s of [-1, 1]) body.add(K.taper([[s * rx * 0.6, ry * 0.55 - 0.07 - i * 0.012, z], [s * rx * 0.85, ry * 0.5 - 0.05 - i * 0.012, z - 0.06]], 0.016, 0.003, P.redD, 6, 6));
  });
  // a weapon pod clamped on the left flank, a sensor mast on the right
  const pod = K.group(); pod.position.set(-0.27, 0.0, -0.28); body.add(pod);
  pod.add(R.cbox(0.08, 0.08, 0.24, P.frame, { c: 0.016 }, 0, -0.04, 0));
  for (const yy of [-0.012, 0.02]) pod.add(R.zTube(0.012, 0.1, 0.18, P.steel, 0, yy, 10));
  pod.add(K.at(lens(0.016), 0, 0.004, 0.122));
  body.add(K.rod([0.18, 0.08, -0.3], [0.24, 0.3, -0.34], 0.01, P.steelL, 8));
  const ml = K.at(K.sphere(0.016, lit(4), 0, 0, 0, 12), 0.24, 0.31, -0.34); ml.userData.noShadow = true; body.add(ml);
  // reactor at the tail: glowing vents
  const re = K.group(); re.position.set(0, -0.06, -0.66); body.add(re);
  re.add(R.cbox(0.2, 0.1, 0.08, P.frame, { c: 0.025 }, 0, -0.05, 0));
  re.add(K.at(R.vents(0.14, 0.06, 3, { slotLit: RED_LIGHT }), 0, 0.03, -0.041).rotateY(Math.PI));
  // neck collar and head: a big armoured skull reaching forward, eyes and maw glowing, huge cutter jaws
  body.add(R.zRing(0.15, 0.06, 0.2, P.frame, 0, -0.03, 20));
  const head = K.group(); head.position.set(0, -0.04, 0.33); head.rotation.x = 0.16; head.scale.setScalar(1.3); body.add(head);
  head.add(R.cbox(0.26, 0.14, 0.2, P.frame, { c: 0.05, taper: 0.25 }, 0, -0.1, 0));
  // brow: two swept red plates meeting in a ridge, horns raking back
  for (const s of [-1, 1]) {
    const br = R.cbox(0.13, 0.05, 0.2, P.red, { c: 0.03, taper: 0.3 }, 0, 0, 0); br.position.set(s * 0.06, 0.02, 0.0); br.rotation.set(-0.1, 0, -s * 0.28); head.add(br);
    head.add(K.taper([[s * 0.09, 0.06, -0.06], [s * 0.16, 0.12, -0.16], [s * 0.2, 0.13, -0.26]], 0.03, 0.004, P.steelL, 10, 6));
  }
  // eyes: two big glowing slits and a row of small eyes under them
  for (const s of [-1, 1]) {
    const ey = R.strip(0.06, 0.016, RED_LIGHT, { intensity: 5, frame: 0.005, depth: 0.008 }); ey.position.set(s * 0.055, 0.0, 0.1); ey.rotation.set(0, s * 0.35, -s * 0.3); head.add(ey);
    for (let i = 0; i < 2; i++) head.add(K.at(lens(0.009), s * (0.03 + i * 0.035), -0.03, 0.1));
    head.add(R.cbox(0.05, 0.1, 0.13, P.red, { c: 0.018, taper: 0.2 }, s * 0.14, -0.11, 0.02)); // cheek armour
  }
  // the maw: a glowing slot between the jaws
  const maw = R.cbox(0.11, 0.025, 0.02, lit(4.2), { c: 0.008 }, 0, -0.085, 0.1); maw.userData.noShadow = true; head.add(maw);
  // cutter jaws: long curved steel blades on red arms, opening and closing with the gait, glowing inner edges
  const open = 0.14 + 0.1 * Math.sin(ph * 2);
  for (const s of [-1, 1]) {
    const jaw = K.group(); jaw.position.set(s * 0.12, -0.08, 0.06); jaw.rotation.y = s * open * 1.6; head.add(jaw);
    jaw.add(hinge(0.03, 0.06).rotateZ(Math.PI / 2));
    jaw.add(beam([0, 0, 0], [s * 0.05, -0.01, 0.16], 0.06, 0.05, P.red, 0.014));
    jaw.add(K.taper([[s * 0.05, -0.02, 0.15], [s * 0.05, -0.03, 0.27], [-s * 0.01, -0.035, 0.31], [-s * 0.06, -0.035, 0.34]], 0.036, 0.004, P.steelL, 14, 6));
    const edge = K.taper([[s * 0.03, -0.03, 0.17], [s * 0.025, -0.035, 0.27], [-s * 0.015, -0.04, 0.31]], 0.007, 0.002, lit(4), 10, 5); edge.userData.noShadow = true; jaw.add(edge);
    for (let i = 0; i < 3; i++) jaw.add(K.at(R.cbox(0.014, 0.024, 0.022, P.steel, { c: 0.004, taper: 0.6 }), s * (0.025 - i * 0.014), -0.04, 0.18 + i * 0.05));
  }
  // six legs, tripod gait: (front-left, mid-right, rear-left) against the others; the old legs' geometry
  const legZ = [0.2, 0.0, -0.22];
  legZ.forEach((z, k) => {
    for (const s of [-1, 1]) {
      const grp = ((k % 2 === 0) === (s < 0)) ? 0 : 1;
      const sw = Math.sin(ph + grp * Math.PI), lift = Math.max(0, Math.cos(ph + grp * Math.PI));
      const hip = K.group(); hip.position.set(s * 0.2, bodyY - 0.03, z); g.add(hip);
      hip.rotation.y = s * (k - 1) * -0.45 + sw * 0.28 * s * -1;
      hip.add(K.at(K.sphere(0.05, P.steel, 0, 0, 0, 16), 0, 0, 0));
      hip.add(K.at(R.zRing(0.056, 0.03, -0.015, P.frame, 0, 0, 16), 0, 0, 0).rotateY(Math.PI / 2));
      const up = [s * 0.4, 0.17 + lift * 0.08, 0], kn = [s * 0.7, -bodyY + 0.03 + lift * 0.07, 0];
      // upper leg: red armoured beam with a light strip and a hydraulic ram under it
      hip.add(beam([0, 0, 0], [s * 0.2, 0.14 + lift * 0.04, 0], 0.09, 0.08, P.red, 0.02));
      hip.add(beam([s * 0.2, 0.14 + lift * 0.04, 0], up, 0.08, 0.07, P.red, 0.018));
      hip.add(K.rod([s * 0.06, -0.04, 0], [s * 0.3, 0.1 + lift * 0.05, 0], 0.014, P.steelL, 8));
      hip.add(K.at(K.sphere(0.046, P.steel, 0, 0, 0, 14), ...up));
      hip.add(K.at(K.sphere(0.012, lit(3), 0, 0, 0, 10), up[0], up[1] + 0.045, up[2]));
      // lower leg: a dark tapered strut with an armour plate and a steel spike foot
      const mid = [s * 0.6, 0.06 + lift * 0.06, 0];
      hip.add(beam(up, mid, 0.064, 0.06, P.frame, 0.014));
      hip.add(beam([up[0] + s * 0.03, up[1] + 0.02, 0], [mid[0] - s * 0.04, mid[1] + 0.04, 0], 0.056, 0.03, P.redD, 0.01));
      hip.add(K.taper([mid, kn], 0.034, 0.01, P.steelL, 8, 8));
      hip.add(K.at(R.zRing(0.03, 0.03, 0, P.frame, 0, 0, 12), ...mid).rotateX(Math.PI / 2));
    }
  });
  return g;
}

export const UNITS = {
  mite: { name: 'Trooper', build: trooper, frames: 4, stride: 0.42, size: 0.27 },
  runner: { name: 'Hover Bike', build: hoverBike, frames: 1, stride: 1, size: 0.3 },
  swarmling: { name: 'Swarm Drone', build: drone, frames: 4, stride: 0.36, size: 0.2 },
  brute: { name: 'Exo-Suit', build: exoSuit, frames: 4, stride: 0.44, size: 0.34 },
  shield: { name: 'Shield Trooper', build: shieldTrooper, frames: 4, stride: 0.4, size: 0.3 },
  splitter: { name: 'Hover Carrier', build: carrier, frames: 1, stride: 1, size: 0.46 },
  healer: { name: 'Field Technician', build: technician, frames: 4, stride: 0.42, size: 0.27 },
  champion: { name: 'Walker', build: walker, frames: 4, stride: 0.7, size: 0.55 },
};
export const BOSS = { name: 'Harvester', build: harvester, frames: 4, stride: 1.1, size: 0.95 };
