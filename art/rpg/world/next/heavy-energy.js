// Design round "next" (concept stills only, nothing here is baked into the game): ART-A's enemy units.
//
// NEW models: Juggernaut (a knuckle-walking mass of round tanks, no plating), Revenant (a patched android with
// a green repair core and two welding arms over its shoulders), Phantom (a legless hovering wraith whose
// skirt of emitter vanes drives its cloak). EXISTING models under their new names: Grunt (trooper), Swarm
// (drone), Runner (hoverBike), Bulwark (exoSuit), Sentinel (shieldTrooper), Medic (technician), rendered as
// they are, plus proposals (`-next`) where the role needs a change to the model: Bulwark with bolted steel
// plating, Sentinel with a pane in the shield colour (and its pane off when the shield is down), Medic with a
// beacon in the heal colour.
//
// The effects the renderer would draw at run time (shield bubble, recharge arc, repair ring, heal pulse and
// beams, the cloak) are drawn here in 2D over the sprite, the way src/rpg/view would draw them, so the stills
// show what a player would see.
//
// Run (behind the shared lock):
//   flock $L bun art/rpg/world/bake.ts run /art/rpg/world/next/heavy-energy.js stills '{}' --out <dir>
import * as K from '../../../kit/index.js';
import * as R from '../../kit.js';
import { render } from '../../render.js';
import { rim } from '../bakeunits.js';
import { RED_LIGHT, android, trooper, drone, hoverBike, exoSuit, shieldTrooper, technician } from '../units.js';
const { THREE } = K;
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- palette (as units.js, plus effect colours)

/** Heal / repair light: the health bar's green (src/rpg/view/view.ts draws health in #62E36C). */
export const HEAL_LIGHT = 0x3cff6a;
/** Shield: the colours the view already uses for the shield bar and the shielded status (#5CB8FF, #BDEBFF). */
export const SHIELD_LIGHT = 0x5cb8ff;
const FX = { heal: '#62E36C', healCore: '#D8FFE0', shield: '#5CB8FF', shieldRim: '#BDEBFF', cloak: '#DCE8F4' };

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
    white: K.surface('plain', 0xc9cbc8, { rough: 0.38, metal: 0.1, grime: 0.3, edge: 1.4, wear: 0.3, seed: 14, physical: true, clearcoat: 0.3 }),
    // Bulwark plating: unpainted, heavy, blued steel with bright worn edges (layered slabs read as armour)
    armour: K.surface('plain', 0x5d636b, { rough: 0.36, metal: 0.85, grime: 0.4, edge: 1.8, wear: 0.55, seed: 21 }),
    armourD: K.surface('plain', 0x3b4047, { rough: 0.4, metal: 0.85, grime: 0.42, edge: 1.6, wear: 0.45, seed: 22 }),
    // Revenant's scorched, mismatched plates: a darker, burnt red and bare steel patches
    scorch: K.surface('plain', 0x5a0d08, { rough: 0.55, metal: 0.45, grime: 0.55, edge: 1.4, wear: 0.35, seed: 23 }),
    // Juggernaut: a duller, heavier red for its big round tanks
    tank: K.surface('plain', 0x7a120c, { rough: 0.5, metal: 0.4, grime: 0.4, edge: 1.1, wear: 0.2, seed: 24 }),
  };
  return _P;
}
const lit = (i = 3.8, c = RED_LIGHT) => R.lit(c, i * 1.25);
const strip = (len, th, o = {}, c = RED_LIGHT) => R.strip(len, th, c, { ...o, intensity: (o.intensity ?? 3.0) * 1.35 });
function lens(r, depth = 0.008, c = RED_LIGHT, i = 3.2) {
  const P = pal(), g = K.group();
  g.add(R.zTube(r * 1.3, -depth, 0, P.frame, 0, 0, 14));
  const core = R.zTube(r, -depth * 0.4, 0.002, lit(i, c), 0, 0, 14); core.userData.noShadow = true; g.add(core);
  return g;
}
function hinge(r, len, x = 0, y = 0, z = 0) {
  const P = pal(), g = K.group();
  const c = K.cyl(r, r, len, P.steel, 14); c.rotation.z = Math.PI / 2; g.add(c);
  for (const s of [-1, 1]) { const cap = K.cyl(r * 0.55, r * 0.55, 0.004, P.black, 10); cap.rotation.z = Math.PI / 2; cap.position.set(s * len / 2, 0, 0); g.add(cap); }
  g.position.set(x, y, z);
  return g;
}
const glowing = (m) => { m.userData.noShadow = true; return m; };
/** An ellipsoid (sphere scaled), centred at (x, y, z). */
function ovoid(rx, ry, rz, mat, x = 0, y = 0, z = 0, seg = 18) {
  const m = K.sphere(1, mat, x, y, z, seg); m.scale.set(rx, ry, rz); return m;
}

// ================================================================ NEW: Juggernaut

/**
 * Juggernaut: the biggest ordinary enemy, extremely high health, slow, NO heavy armour. A hunched machine that
 * walks on two short legs and two huge arms (knuckle-walking): the body is ROUND mass (a big pressure hull,
 * ballast tanks on its back, ball joints), never flat stepped plates, so it reads as "much health" and not as
 * "armour" next to the Bulwark. One small head with one red visor low in front; a glowing furnace port in the
 * belly. Moving thing: the heavy arm swing (the arms are wider than the legs).
 */
export function juggernaut(phase = 0) {
  const P = pal(), g = K.group();
  const a = phase * TAU, s = Math.sin(a), c = Math.cos(a);
  const bob = Math.abs(c) * 0.014;
  // legs: short, bowed pillars under the rear of the hull
  for (const side of [-1, 1]) {
    const leg = K.group(); leg.position.set(side * 0.12, 0.2, -0.1); leg.rotation.set(side * s * 0.3, 0, side * 0.1); g.add(leg);
    leg.add(K.sphere(0.06, P.steel, 0, 0, 0, 16));
    leg.add(K.cyl(0.062, 0.05, 0.1, P.frame, 14, 0, -0.11, 0));
    leg.add(K.sphere(0.046, P.steel, 0, -0.12, 0.01, 14));
    leg.add(K.cyl(0.05, 0.068, 0.07, P.tank, 14, 0, -0.19, 0.015));
    leg.add(R.cbox(0.13, 0.03, 0.17, P.frame, { c: 0.014 }, 0, -0.2, 0.03));
  }
  // the hull: one big round tank leaning forward, dark hoop ribs (bands, never plates)
  const body = K.group(); body.position.set(0, 0.31 + bob, 0.0); body.rotation.x = 0.28; g.add(body);
  body.add(ovoid(0.2, 0.18, 0.19, P.tank, 0, 0, 0, 24));
  for (const [y, k] of [[-0.09, 0.87], [0.0, 1.0], [0.09, 0.87]]) {
    const t = K.torus(0.198 * k, 0.011, P.frame, 28); t.position.y = y; t.scale.set(1, 1, 0.95); body.add(t);
  }
  // a vertical rib over the top, front to back
  { const t = new THREE.Mesh(new THREE.TorusGeometry(0.183, 0.012, 8, 28, Math.PI), P.frame); t.rotation.set(0, Math.PI / 2, 0); body.add(t); }
  body.add(R.cbox(0.24, 0.06, 0.22, P.frame, { c: 0.02 }, 0, -0.2, -0.02));
  // the furnace port in the belly
  const port = K.group(); port.position.set(0, -0.05, 0.175); port.rotation.x = -0.25; body.add(port);
  port.add(R.zRing(0.064, 0.03, -0.02, P.steel, 0, 0, 22));
  port.add(glowing(R.zTube(0.048, -0.02, 0.004, lit(3.8), 0, 0, 22)));
  for (const x of [-0.024, 0, 0.024]) port.add(R.cbox(0.008, 0.096, 0.008, P.frame, { c: 0.002 }, x, -0.048, 0.012));
  // ballast drum across the back (a hump, not a plate) with two short stacks
  body.add(K.at(R.zTube(0.075, -0.13, 0.13, P.tank, 0, 0, 20), 0, 0.12, -0.1).rotateY(Math.PI / 2));
  for (const side of [-1, 1]) {
    body.add(K.at(R.zRing(0.08, 0.02, 0, P.frame, 0, 0, 20), side * 0.11, 0.12, -0.1).rotateY(Math.PI / 2));
    body.add(K.cyl(0.016, 0.02, 0.1, P.steelL, 10, side * 0.05, 0.16, -0.16));
    body.add(glowing(K.cyl(0.012, 0.012, 0.004, lit(3.8), 10, side * 0.05, 0.261, -0.16)));
  }
  // shoulders: big round red joints standing above the hull; arms spread wide, huge forearms, ram fists
  for (const side of [-1, 1]) {
    body.add(ovoid(0.072, 0.068, 0.072, P.tank, side * 0.22, 0.09, 0.05, 18));
    body.add(K.at(K.torus(0.07, 0.01, P.frame, 22), side * 0.22, 0.08, 0.05));
    body.add(glowing(K.sphere(0.012, lit(3.6), side * 0.25, 0.15, 0.11, 10)));
    const arm = K.group(); arm.position.set(side * 0.25, 0.08, 0.05);
    arm.rotation.set(-0.75 - side * s * 0.3, 0, -side * 0.3); body.add(arm);
    arm.add(K.cyl(0.046, 0.04, 0.14, P.frame, 14, 0, -0.16, 0));
    arm.add(K.rod([0, -0.03, -0.045], [0, -0.15, -0.04], 0.011, P.steelL));
    arm.add(K.sphere(0.048, P.steel, 0, -0.18, 0, 14));
    arm.add(K.cyl(0.075, 0.06, 0.15, P.tank, 16, 0, -0.34, 0.0));
    arm.add(K.at(K.torus(0.076, 0.009, P.frame, 20), 0, -0.24, 0));
    arm.add(K.at(K.torus(0.072, 0.009, P.frame, 20), 0, -0.3, 0));
    arm.add(K.cyl(0.08, 0.08, 0.06, P.frame, 16, 0, -0.41, 0));
    arm.add(K.cyl(0.07, 0.06, 0.016, P.steel, 16, 0, -0.426, 0));
  }
  // the head: small, sunk low and forward between the shoulders, one wide visor
  const head = K.group(); head.position.set(0, 0.1, 0.16); head.rotation.x = -0.25; body.add(head);
  head.add(ovoid(0.062, 0.048, 0.058, P.frame, 0, 0, 0, 16));
  head.add(R.cbox(0.09, 0.016, 0.06, P.tank, { c: 0.006 }, 0, 0.022, -0.004));
  head.add(K.at(strip(0.074, 0.012, { frame: 0.004, intensity: 4.2 }), 0, 0.008, 0.056));
  return g;
}

// ================================================================ NEW: Revenant

/**
 * Revenant: repairs itself all the time. A gaunt android whose plates are patched (burnt red, bare steel, glowing
 * green weld seams), a caged green repair core in the chest, and two thin welding arms that arch up from its
 * back over the shoulders and point their green torches at its own body. Silhouette: an upright figure with a
 * forward-curving "crown" of two arms. The repair pulse (a green ring that climbs the body every regeneration
 * tick, and the core flaring) is drawn by the renderer at run time (see revenantFx).
 */
export function revenant(phase = 0) {
  const P = pal();
  const h = android({ phase, bulk: 1.0, pose: 'swing', armour: P.scorch, trim: P.frame, stride: 0.45, lean: 0.12 });
  h.g.scale.setScalar(1.08);
  // patches: bare steel plates riveted over the cuirass, green weld seams beside them
  h.body.add(R.cbox(0.05, 0.04, 0.012, P.steelL, { c: 0.006 }, 0.03, 0.03, 0.044));
  h.body.add(glowing(R.cbox(0.004, 0.044, 0.006, lit(3.2, HEAL_LIGHT), { c: 0.001, b: 0.001 }, 0.003, 0.028, 0.05)));
  h.body.add(R.cbox(0.036, 0.03, 0.04, P.steelL, { c: 0.006 }, -0.058, 0.08, 0.0));
  h.body.add(glowing(R.cbox(0.04, 0.004, 0.006, lit(3.2, HEAL_LIGHT), { c: 0.001, b: 0.001 }, -0.058, 0.112, 0.022)));
  // the repair core: a caged green sphere in the chest
  const core = K.group(); core.position.set(0, 0.075, 0.046); h.body.add(core);
  core.add(R.zRing(0.03, 0.016, -0.006, P.steel, 0, 0, 18));
  core.add(glowing(K.sphere(0.022, lit(4.2, HEAL_LIGHT), 0, 0, 0.004, 16)));
  for (const a of [0, Math.PI / 2]) { const bar = R.cbox(0.05, 0.004, 0.004, P.frame, { c: 0.001, b: 0.001 }, 0, -0.002, 0.026); bar.rotation.z = a; core.add(bar); }
  // two welding arms from the power pack over the shoulders, torches aimed at the shoulders and chest
  for (const side of [-1, 1]) {
    const pts = [[side * 0.03, 0.11, -0.075], [side * 0.07, 0.25, -0.09], [side * 0.1, 0.32, -0.01], [side * 0.085, 0.27, 0.07]];
    h.body.add(K.taper(pts, 0.012, 0.007, P.steelL, 16, 8));
    h.body.add(K.sphere(0.017, P.frame, ...pts[1], 12));
    h.body.add(K.sphere(0.015, P.frame, ...pts[2], 12));
    // a red-armoured segment on the upper arm
    h.body.add(K.taper([pts[1], [side * 0.09, 0.3, -0.05]], 0.02, 0.016, P.scorch, 6, 8));
    // torch head and its green flame pointing down at the body
    h.body.add(K.cyl(0.012, 0.016, 0.03, P.frame, 10, side * 0.083, 0.24, 0.075));
    h.body.add(glowing(K.sphere(0.012, lit(4.6, HEAL_LIGHT), side * 0.08, 0.232, 0.076, 12)));
    h.body.add(glowing(K.rod([side * 0.08, 0.232, 0.076], [side * 0.07, 0.17, 0.05], 0.0045, lit(4, HEAL_LIGHT), 6)));
  }
  return h.g;
}

// ================================================================ NEW: Phantom

/**
 * Phantom: cloaks in a predictable cycle, faster than average. A LEGLESS hovering wraith: a narrow red torso with
 * swept-back pauldrons and a hooded head with one eye, long blade arms trailing behind, and below the waist a
 * tapering skirt of emitter vanes with red light edges (the cloak generator) over a small hover glow. Silhouette:
 * a tall inverted teardrop leaning forward, no legs. Moving thing: the hover bob and the vanes' lights.
 * o.charge (0..1): the vanes flare before a cloak change (the announcement).
 */
export function phantom(phase = 0, o = {}) {
  const P = pal(), g = K.group();
  const a = phase * TAU;
  const bob = Math.sin(a) * 0.012, charge = o.charge ?? 0, vi = 3.0 + charge * 3.5;
  const body = K.group(); body.position.set(0, 0.3 + bob, 0); body.rotation.x = 0.18; g.add(body);
  // the robe: a bell of eight slats from the waist down, flaring out, lit hems; gaps between them
  body.add(K.cyl(0.045, 0.03, 0.2, P.frame, 12, 0, -0.22, 0));
  for (let i = 0; i < 10; i++) {
    const ang = (i + 0.5) / 10 * TAU + Math.sin(a + i) * 0.03;
    const v = K.group(); v.rotation.y = ang; body.add(v);
    const top = [0, -0.02, 0.045], hem = [0, -0.23, 0.115 + (i % 2) * 0.01];
    v.add(beamZY(top, hem, 0.044, 0.008, i % 2 ? P.redD : P.red));
    v.add(glowing(K.rod([-0.028, hem[1] + 0.005, hem[2] + 0.004], [0.028, hem[1] + 0.005, hem[2] + 0.004], 0.0045, lit(vi), 6)));
  }
  // torso: narrow, red, a dark spine
  body.add(R.cbox(0.1, 0.1, 0.07, P.red, { c: 0.02, taper: -0.3 }, 0, 0.0, 0));
  body.add(K.at(strip(0.04, 0.006), 0, 0.06, 0.037));
  body.add(R.cbox(0.05, 0.1, 0.03, P.frame, { c: 0.01, taper: 0.2 }, 0, 0.0, -0.045));
  for (const side of [-1, 1]) {
    const pd = R.cbox(0.06, 0.03, 0.08, P.red, { c: 0.012, taper: 0.4 }, 0, 0, 0); pd.position.set(side * 0.065, 0.085, -0.005); pd.rotation.set(-0.2, 0, -side * 0.4); body.add(pd);
  }
  // hood: tall, peaked, reaching forward; one eye
  const head = K.group(); head.position.set(0, 0.105, 0.01); body.add(head);
  head.add(R.slab([[-0.045, 0.0], [0.04, 0.0], [0.062, 0.035], [0.02, 0.1], [-0.045, 0.075]], 0.062, P.red, 0.01));
  head.add(R.slab([[-0.02, 0.006], [0.045, 0.006], [0.058, 0.03], [0.035, 0.06], [-0.02, 0.05]], 0.066, P.frame, 0.006));
  head.add(K.at(lens(0.01, 0.006, RED_LIGHT, 4.4), 0, 0.032, 0.06));
  // long thin arms along the robe, ending in blades pointing down
  for (const side of [-1, 1]) {
    const arm = K.group(); arm.position.set(side * 0.075, 0.07, 0); arm.rotation.set(0.15, 0, -side * 0.28); body.add(arm);
    arm.add(K.sphere(0.018, P.steel, 0, 0, 0, 10));
    arm.add(K.cyl(0.011, 0.011, 0.09, P.frame, 8, 0, -0.1, 0));
    arm.add(R.cbox(0.026, 0.07, 0.028, P.red, { c: 0.006, taper: -0.2 }, 0, -0.17, 0));
    arm.add(K.taper([[0, -0.17, 0.005], [0, -0.25, 0.012], [0, -0.31, 0.03]], 0.011, 0.0015, P.steelL, 8, 6));
  }
  // hover glow under the robe
  g.add(glowing(K.cyl(0.03, 0.03, 0.004, lit(1.6 + charge * 2.4), 14, 0, 0.02, 0)));
  return g;
}
/** A flat chamfered plank from a to b ([x, y, z] in the y-z plane), width w along x, thickness t. */
function beamZY(a, b, w, t, mat) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
  const m = R.cbox(w, L, t, mat, { c: 0.006, b: 0.002, taper: -0.4, taperZ: false }, 0, -L / 2, 0);
  const gr = K.group(m); gr.position.copy(A.clone().add(B).multiplyScalar(0.5));
  gr.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  return gr;
}

// ================================================================ EXISTING models, re-roled (proposals: -next)

/** Bulwark proposal: the Exo-Suit under heavy bolted steel plating (layered slabs over the red), so "armour"
 *  reads at board size as a grey, stepped block that the red only shows between. */
export function bulwarkNext(phase = 0) {
  const P = pal();
  const h = android({ phase, bulk: 1.5, pose: 'carry', stride: 0.4, head: 'heavy', armour: P.redP });
  h.g.scale.setScalar(1.22);
  // glacis: three overlapping steel slabs down the front, bolted
  for (let i = 0; i < 3; i++) {
    const y = 0.11 - i * 0.042, w = 0.2 - i * 0.03;
    const sl = R.cbox(w, 0.05, 0.03, i % 2 ? P.armourD : P.armour, { c: 0.01 }, 0, 0, 0); sl.position.set(0, y - 0.025, 0.072 - i * 0.004); sl.rotation.x = -0.12; h.body.add(sl);
    h.body.add(R.bolts([-w / 2 + 0.014, y + 0.012, 0.09 - i * 0.004], [w / 2 - 0.014, y + 0.012, 0.09 - i * 0.004], 3, [0, 0, 1], 0.006));
  }
  h.body.add(R.cbox(0.2, 0.06, 0.13, P.red, { c: 0.024, taper: 0.15 }, 0, 0.076, 0.0));
  for (const s of [-1, 1]) {
    // stacked shoulder slabs: three steps of steel
    for (let k = 0; k < 3; k++) h.body.add(R.cbox(0.1 - k * 0.018, 0.026, 0.13 - k * 0.02, k === 1 ? P.armourD : P.armour, { c: 0.008 }, s * (0.11 + k * 0.004), 0.1 + k * 0.024, 0));
    h.body.add(R.bolts([s * 0.07, 0.11, 0.066], [s * 0.15, 0.11, 0.066], 3, [0, 0, 1], 0.005));
    // thigh and shin plates
    const leg = h.legs[s < 0 ? 0 : 1];
    leg.add(R.cbox(0.056, 0.06, 0.016, P.armour, { c: 0.008 }, 0, -0.072, 0.03));
  }
  h.body.add(K.at(strip(0.08, 0.008), 0, 0.122, 0.078));
  h.head.position.y -= 0.024;
  // a steel brow over the heavy helm
  h.head.add(R.cbox(0.08, 0.016, 0.07, P.armour, { c: 0.006 }, 0, 0.012, 0.004));
  // reactor on the back
  const re = K.group(); re.position.set(0, 0.06, -0.1); h.body.add(re);
  re.add(R.cbox(0.13, 0.11, 0.06, P.frame, { c: 0.014 }, 0, 0, 0));
  re.add(K.at(R.vents(0.09, 0.05, 3, { slotLit: RED_LIGHT }), 0, 0.075, -0.031).rotateY(Math.PI));
  for (const s of [-1, 1]) { re.add(K.cyl(0.012, 0.014, 0.07, P.steelL, 10, s * 0.045, 0.09, -0.01)); re.add(glowing(K.at(K.cyl(0.009, 0.009, 0.004, lit(3.6), 10), s * 0.045, 0.161, -0.01))); }
  // rotary cannon on the right fist
  const gn = K.group(); gn.position.set(0, -0.03, 0.0); gn.rotation.x = 1.0; h.handR.add(gn);
  gn.add(R.cbox(0.05, 0.05, 0.1, P.frame, { c: 0.012 }, 0, -0.05, 0.02));
  gn.add(R.cbox(0.052, 0.02, 0.07, P.red, { c: 0.006 }, 0, -0.004, 0.02));
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; gn.add(R.zTube(0.007, 0.06, 0.17, P.steel, Math.cos(a) * 0.014, -0.026 + Math.sin(a) * 0.014, 8)); }
  gn.add(R.zRing(0.024, 0.014, 0.15, P.frame, 0, -0.026, 16));
  gn.add(K.at(lens(0.01), 0, -0.026, 0.172));
  // a big steel slab shield on the left forearm (was a thin red plate)
  const sp = K.group(); sp.position.set(-0.014, -0.02, 0.01); sp.rotation.x = 1.0; h.handL.add(sp);
  sp.add(R.cbox(0.022, 0.13, 0.1, P.armour, { c: 0.012 }, -0.014, -0.1, 0));
  sp.add(R.cbox(0.012, 0.11, 0.08, P.armourD, { c: 0.008 }, -0.028, -0.09, 0));
  return h.g;
}

/**
 * Sentinel: the Shield Trooper. o.pane: 'red' (as it is), 'blue' (proposal: the pane in the shield colour while
 * the shield holds), 'off' (shield down: the frame stays, the pane is gone).
 */
export function sentinel(phase = 0, o = {}) {
  const P = pal(), pane = o.pane ?? 'red';
  const h = android({ phase, pose: 'shield', bulk: 1.12 });
  const s = K.group(); s.position.set(0.04, -0.02, 0.06); s.rotation.x = 1.25; h.handL.add(s);
  const col = pane === 'blue' ? SHIELD_LIGHT : RED_LIGHT, off = pane === 'off';
  s.add(R.cbox(0.05, 0.03, 0.05, P.frame, { c: 0.008 }, 0, -0.03, -0.01));
  s.add(K.at(off ? R.strip(0.03, 0.005, 0x301010, { frame: 0.002, intensity: 0.2 }) : strip(0.03, 0.005, { frame: 0.002 }, col), 0, 0.0, 0.016));
  if (!off) {
    const geo = new THREE.CylinderGeometry(0.2, 0.2, 0.3, 24, 1, true, -0.62, 1.24);
    const m = pane === 'blue'
      ? K.glass(0x1a4a7a, { emissive: 0x3aa0ff, emissiveIntensity: 1.2, side: THREE.DoubleSide })
      : K.glass(0x7a1810, { emissive: 0xd0200e, emissiveIntensity: 1.1, side: THREE.DoubleSide });
    const p = new THREE.Mesh(geo, m); p.position.set(0, -0.15, -0.19); s.add(p);
  }
  for (const y of [-0.15, 0.15]) {
    const e = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 6, 24, 1.24), P.frame); e.rotation.set(Math.PI / 2, 0, Math.PI / 2 - 0.62); e.position.set(0, -0.15 + y, -0.19); s.add(e);
    if (!off) { const l = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.006, 6, 24, 1.24), lit(4, col)); l.rotation.set(Math.PI / 2, 0, Math.PI / 2 - 0.62); l.position.set(0, -0.15 + y, -0.19); l.userData.noShadow = true; s.add(l); }
  }
  for (const a of [-0.62, 0.62]) s.add(K.at(K.cyl(0.012, 0.012, 0.32, P.frame, 8), Math.sin(a) * 0.2, -0.31, -0.19 + Math.cos(a) * 0.2));
  if (!off) for (let i = -2; i <= 2; i++) { const a = i * 0.22; s.add(K.at(K.cyl(0.004, 0.004, 0.29, P.frame, 4), Math.sin(a) * 0.201, -0.295, -0.19 + Math.cos(a) * 0.201)); }
  const p = K.group(); p.rotation.x = 1.0; p.position.set(0, -0.02, 0.0); h.handR.add(p);
  p.add(R.cbox(0.022, 0.028, 0.08, P.frame, { c: 0.005 }, 0, -0.024, 0.04));
  p.add(K.at(lens(0.006), 0, -0.01, 0.082));
  return h.g;
}

/** Medic proposal: the Field Technician with its beacon, ring and chest cross in the heal colour. */
export function medicNext(phase = 0) {
  const P = pal();
  const h = android({ phase, pose: 'swing', armour: P.white, trim: P.red, head: 'tech' });
  h.body.add(R.cbox(0.1, 0.1, 0.05, P.frame, { c: 0.012 }, 0, 0.0, -0.07));
  h.body.add(R.cbox(0.104, 0.02, 0.054, P.red, { c: 0.005 }, 0, 0.07, -0.07));
  h.body.add(K.rod([0.03, 0.1, -0.08], [0.03, 0.29, -0.09], 0.007, P.steelL));
  h.body.add(K.at(K.cyl(0.022, 0.018, 0.012, P.frame, 12), 0.03, 0.24, -0.09));
  h.body.add(glowing(K.at(K.sphere(0.026, lit(4.4, HEAL_LIGHT), 0, 0, 0, 14), 0.03, 0.29, -0.09)));
  const ring = K.at(K.torus(0.042, 0.006, lit(4, HEAL_LIGHT), 20), 0.03, 0.262, -0.09); ring.userData.noShadow = true; h.body.add(ring);
  h.body.add(K.at(strip(0.032, 0.008, {}, HEAL_LIGHT), 0, 0.09, 0.05));
  h.body.add(K.at(strip(0.032, 0.008, { vertical: true }, HEAL_LIGHT), 0, 0.106, 0.05));
  const w = K.group(); w.rotation.x = 1.1; h.handR.add(w);
  w.add(R.cbox(0.016, 0.016, 0.1, P.frame, { c: 0.004 }, 0, -0.02, 0.03));
  w.add(R.zTube(0.012, 0.08, 0.1, P.steel, 0, -0.012, 10));
  w.add(K.at(lens(0.01, 0.008, HEAL_LIGHT), 0, -0.012, 0.102));
  return h.g;
}

// ================================================================ registry of this file

/**
 * The units of ART-A: id -> { name, build, size (render window half-width in tiles, as UNITS.size), frames,
 * stride, facings, from (existing kind), states: { id: { phase opts, fx } } }.
 */
export const ART_A = {
  grunt: { name: 'Grunt', from: 'mite', build: trooper, size: 0.27, frames: 4, stride: 0.42 },
  swarm: { name: 'Swarm', from: 'swarmling', build: drone, size: 0.2, frames: 4, stride: 0.36 },
  runner: { name: 'Runner', from: 'runner', build: hoverBike, size: 0.3, frames: 1, stride: 1 },
  bulwark: { name: 'Bulwark', from: 'brute', build: exoSuit, size: 0.34, frames: 4, stride: 0.44 },
  'bulwark-next': { name: 'Bulwark (plated, proposal)', build: bulwarkNext, size: 0.36, frames: 4, stride: 0.44 },
  sentinel: { name: 'Sentinel (shield up)', from: 'shield', build: (p) => sentinel(p, { pane: 'red' }), size: 0.3, frames: 4, stride: 0.4, fx: 'shieldUp' },
  'sentinel-down': { name: 'Sentinel (shield down)', build: (p) => sentinel(p, { pane: 'off' }), size: 0.3, frames: 4, stride: 0.4, fx: 'shieldDown' },
  'sentinel-next': { name: 'Sentinel (blue pane, proposal)', build: (p) => sentinel(p, { pane: 'blue' }), size: 0.3, frames: 4, stride: 0.4, fx: 'shieldUp' },
  medic: { name: 'Medic', from: 'healer', build: technician, size: 0.27, frames: 4, stride: 0.42, fx: 'heal' },
  'medic-next': { name: 'Medic (green beacon, proposal)', build: medicNext, size: 0.27, frames: 4, stride: 0.42, fx: 'heal' },
  juggernaut: { name: 'Juggernaut', build: juggernaut, size: 0.46, frames: 4, stride: 0.5, isNew: true },
  revenant: { name: 'Revenant', build: revenant, size: 0.3, frames: 4, stride: 0.42, fx: 'repair', isNew: true },
  phantom: { name: 'Phantom (visible)', build: phantom, size: 0.3, frames: 4, stride: 0.6, isNew: true },
  'phantom-cloaking': { name: 'Phantom (announcing the cloak)', build: (p) => phantom(p, { charge: 1 }), size: 0.3, frames: 4, stride: 0.6, fx: 'cloakWarn', isNew: true },
  'phantom-cloaked': { name: 'Phantom (cloaked)', build: phantom, size: 0.3, frames: 4, stride: 0.6, fx: 'cloaked', isNew: true },
};

// ================================================================ rendering (as bakeunits.js renderU)

const EXPOSURE = 0.68;
/** Render one unit, facing f of n (1 of 8 = walking towards the lower right), the bake's look (light set,
 *  glow on the lights, warm rim). square: a square window for stills. */
function shoot(spec, ppt, { phase = 0, facing = 1, n = 8, ss = 2, square = false } = {}) {
  const s = spec.size;
  const g = spec.build(phase);
  const root = new THREE.Group(); root.add(g); g.rotation.y = K.yawForFacing(facing, n);
  const win = square ? { x0: -0.95 * s, z0: -1.5 * s, w: 1.9 * s, h: 1.9 * s } : { x0: -s, z0: -1.65 * s, w: 2 * s, h: 2.3 * s };
  const shadowSize = Math.min(4096, Math.round(512 * ppt / 78 * Math.max(1, s / 0.35)));
  const sp = rim(render(root, win, ppt, { exposure: EXPOSURE, quality: 1, ss, shadowSize, glow: { r: 0.016, k: 1.1 } }), ppt);
  sp.yaw = g.rotation.y; sp.ppt = ppt;
  return sp;
}
/** Opaque bounds of a sprite (alpha > 60). */
function bounds(sp) {
  let x0 = sp.W, y0 = sp.H, x1 = 0, y1 = 0;
  for (let y = 0; y < sp.H; y++) for (let x = 0; x < sp.W; x++) if (sp.rgba[(y * sp.W + x) * 4 + 3] > 60) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}
/** Screen point (canvas px) of a model-space point of sprite sp drawn at (ox, oy). */
function px(sp, ox, oy, x, y, z) {
  const v = new THREE.Vector3(x, y, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), sp.yaw);
  const [dx, dy] = K.pointPx(v, sp.ppt);
  return [ox + sp.ax + dx, oy + sp.ay + dy];
}
/** A horizontal ring of radius r at height y around the unit's origin, as a path. */
function ringPath(g, sp, ox, oy, r, y, a0 = 0, a1 = TAU) {
  g.beginPath();
  for (let i = 0; i <= 64; i++) { const a = a0 + (a1 - a0) * i / 64; const [X, Y] = px(sp, ox, oy, Math.cos(a) * r, y, Math.sin(a) * r); i ? g.lineTo(X, Y) : g.moveTo(X, Y); }
}

// ---------------------------------------------------------------- run-time effects (what the view would draw)

/** Line width of run-time strokes: about 1.5 CSS px on the phone (tile = 39 CSS px) -> 0.04 tile, at least 1 px. */
let LWT = 0.04;
const LW = (ppt, k = 1) => Math.max(1, LWT * ppt * k);

/** Shield up: a pale blue energy field over the unit, a hex lattice, a bright rim (stronger at the front). */
function shieldUp(g, sp, ox, oy, b) {
  const cx = ox + b.cx, cy = oy + b.cy + b.h * 0.04, rx = b.w * 0.56 + sp.ppt * 0.02, ry = b.h * 0.55 + sp.ppt * 0.02;
  g.save();
  g.globalCompositeOperation = 'lighter';
  const gr = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(rx, ry));
  gr.addColorStop(0, 'rgba(92,184,255,0.05)'); gr.addColorStop(0.75, 'rgba(92,184,255,0.16)'); gr.addColorStop(1, 'rgba(160,220,255,0.38)');
  g.fillStyle = gr; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, TAU); g.fill();
  // hex lattice inside the field
  g.save(); g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, TAU); g.clip();
  g.strokeStyle = 'rgba(189,235,255,0.22)'; g.lineWidth = LW(sp.ppt, 0.35);
  const hs = sp.ppt * 0.07;
  for (let j = -12; j <= 12; j++) for (let i = -12; i <= 12; i++) {
    const hx = cx + i * hs * 1.5, hy = cy + j * hs * 1.732 + (i & 1) * hs * 0.866;
    if (Math.abs(hx - cx) > rx + hs || Math.abs(hy - cy) > ry + hs) continue;
    g.beginPath(); for (let k = 0; k <= 6; k++) { const a = k / 6 * TAU; const X = hx + Math.cos(a) * hs, Y = hy + Math.sin(a) * hs; k ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.stroke();
  }
  g.restore();
  g.strokeStyle = FX.shieldRim; g.lineWidth = LW(sp.ppt, 0.8); g.globalAlpha = 0.95;
  g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, TAU); g.stroke();
  g.lineWidth = LW(sp.ppt, 1.4); g.globalAlpha = 0.8;
  g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, -0.2, Math.PI * 0.9); g.stroke();
  g.restore();
}
/** Shield down: the field is gone; a faint dashed outline where it will return, a recharge arc that fills
 *  clockwise during the delay and the refill (here: 35 % through), and blue sparks at the emitter. */
function shieldDown(g, sp, ox, oy, b) {
  const cx = ox + b.cx, cy = oy + b.cy + b.h * 0.04, rx = b.w * 0.56 + sp.ppt * 0.02, ry = b.h * 0.55 + sp.ppt * 0.02;
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = 'rgba(189,235,255,0.35)'; g.lineWidth = LW(sp.ppt, 0.45);
  g.setLineDash([sp.ppt * 0.04, sp.ppt * 0.05]);
  g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, TAU); g.stroke();
  g.setLineDash([]);
  g.strokeStyle = FX.shieldRim; g.lineWidth = LW(sp.ppt, 1.1); g.globalAlpha = 0.9;
  g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, -Math.PI / 2, -Math.PI / 2 + TAU * 0.35); g.stroke();
  // sparks: short broken strokes near the emitter (left of the body)
  g.strokeStyle = '#DFF4FF'; g.lineWidth = LW(sp.ppt, 0.4);
  const ex = cx - b.w * 0.18, ey = cy - b.h * 0.05;
  for (let i = 0; i < 6; i++) { const a = i * 2.3 + 0.4, r0 = sp.ppt * 0.02, r1 = sp.ppt * (0.05 + (i % 3) * 0.015); g.beginPath(); g.moveTo(ex + Math.cos(a) * r0, ey + Math.sin(a) * r0); g.lineTo(ex + Math.cos(a) * r1, ey + Math.sin(a) * r1); g.stroke(); }
  g.restore();
}
/** Revenant: the repair ring climbing the body (one per regeneration tick), a fainter earlier ring, a soft
 *  green bloom over the core, and two small plus-shaped sparks rising. */
function repair(g, sp, ox, oy, b) {
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const [y, al] of [[0.22, 0.95], [0.08, 0.3]]) {
    const r = 0.1;
    // back half fainter, front half bright (the ring goes round the body)
    ringPath(g, sp, ox, oy, r, y, Math.PI, TAU); g.strokeStyle = FX.heal; g.globalAlpha = al * 0.45; g.lineWidth = LW(sp.ppt, 0.7); g.stroke();
    ringPath(g, sp, ox, oy, r, y, 0, Math.PI); g.globalAlpha = al; g.lineWidth = LW(sp.ppt, 0.9); g.stroke();
  }
  g.globalAlpha = 1;
  const [qx, qy] = px(sp, ox, oy, 0, 0.32, 0.07);
  const gr = g.createRadialGradient(qx, qy, 0, qx, qy, sp.ppt * 0.08);
  gr.addColorStop(0, 'rgba(98,227,108,0.55)'); gr.addColorStop(1, 'rgba(98,227,108,0)');
  g.fillStyle = gr; g.fillRect(qx - sp.ppt * 0.1, qy - sp.ppt * 0.1, sp.ppt * 0.2, sp.ppt * 0.2);
  plus(g, ox + b.x1 - b.w * 0.05, oy + b.y0 + b.h * 0.25, sp.ppt * 0.028, FX.heal, LW(sp.ppt, 0.6));
  plus(g, ox + b.x0 + b.w * 0.1, oy + b.y0 + b.h * 0.12, sp.ppt * 0.02, FX.heal, LW(sp.ppt, 0.5));
  g.restore();
}
function plus(g, x, y, r, col, lw) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(x - r, y); g.lineTo(x + r, y); g.moveTo(x, y - r); g.lineTo(x, y + r); g.stroke(); }
/** Medic: a heal pulse ring on the ground expanding from the Medic (here at 0.34 tiles, fading) and beams from
 *  the beacon to the healed allies (out of frame, right and left). */
function heal(g, sp, ox, oy, b, W) {
  g.save(); g.globalCompositeOperation = 'lighter';
  ringPath(g, sp, ox, oy, 0.34, 0.01); g.strokeStyle = FX.heal; g.globalAlpha = 0.75; g.lineWidth = LW(sp.ppt, 1.0); g.stroke();
  ringPath(g, sp, ox, oy, 0.2, 0.01); g.globalAlpha = 0.3; g.lineWidth = LW(sp.ppt, 0.6); g.stroke();
  // beams: from the beacon (body space (0.03, 0.29, -0.09) on the hip at 0.15 -> about y 0.44)
  const [bx, by] = px(sp, ox, oy, 0.03, 0.44, -0.08);
  for (const [tx, ty] of [px(sp, ox, oy, 0.5, 0.15, -0.15), px(sp, ox, oy, -0.2, 0.12, 0.45)]) {
    g.globalAlpha = 0.35; g.strokeStyle = FX.heal; g.lineWidth = LW(sp.ppt, 1.6);
    g.beginPath(); g.moveTo(bx, by); g.lineTo(tx, ty); g.stroke();
    g.globalAlpha = 0.95; g.strokeStyle = FX.healCore; g.lineWidth = LW(sp.ppt, 0.45);
    g.beginPath(); g.moveTo(bx, by); g.lineTo(tx, ty); g.stroke();
  }
  g.restore();
}
/** Phantom announcing the cloak (0.6 s before it fades): the vanes flare (in the model, charge 1) and a
 *  shimmer ring runs up the body from the hover glow. */
function cloakWarn(g, sp, ox, oy, b) {
  g.save(); g.globalCompositeOperation = 'lighter';
  ringPath(g, sp, ox, oy, 0.1, 0.16); g.strokeStyle = FX.cloak; g.globalAlpha = 0.9; g.lineWidth = LW(sp.ppt, 0.7); g.stroke();
  ringPath(g, sp, ox, oy, 0.11, 0.06); g.globalAlpha = 0.35; g.lineWidth = LW(sp.ppt, 0.5); g.stroke();
  g.restore();
}

/**
 * Cloaked: the same sprite, drawn by the renderer at about a fifth of its opacity with horizontal shimmer bands,
 * its red lights at half strength, and a broken pale outline (an edge mask made once per frame at load, like
 * the view's white hit-flash sprites). The shadow stays at a third. Never invisible: shape and lights remain.
 * lw: outline width in px.
 */
function cloakSprite(sp, lw) {
  const { W, H, rgba } = sp, out = new Uint8ClampedArray(rgba.length), sh = new Uint8ClampedArray(sp.shadow.length);
  const a = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? 0 : rgba[(y * W + x) * 4 + 3];
  const R = Math.max(1, Math.round(lw)), band = Math.max(2, Math.round(lw * 1.6)), dash = Math.max(3, Math.round(lw * 5));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, al = rgba[i + 3];
    if (al < 6) continue;
    let edge = false;
    if (al > 90) for (let dy = -R; dy <= R && !edge; dy++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy <= R * R && a(x + dx, y + dy) < 90) { edge = true; break; }
    const r = rgba[i], gg = rgba[i + 1], bb = rgba[i + 2];
    const light = r > 200 && r - gg > 70;
    if (edge && (((x + y) / dash) | 0) % 4 !== 3) { out[i] = 220; out[i + 1] = 232; out[i + 2] = 244; out[i + 3] = 185; continue; }
    if (light) { out[i] = r; out[i + 1] = gg; out[i + 2] = bb; out[i + 3] = al * 0.55; continue; }
    const shimmer = ((y / band) | 0) % 3 === 0 ? 1.6 : 0.8;
    out[i] = (r * 0.4 + 150 * 0.6); out[i + 1] = (gg * 0.4 + 172 * 0.6); out[i + 2] = (bb * 0.4 + 196 * 0.6);
    out[i + 3] = al * 0.16 * shimmer;
  }
  for (let k = 0; k < sh.length; k++) sh[k] = sp.shadow[k] * 0.33;
  return { ...sp, rgba: out, shadow: sh };
}

/** One unit as a canvas (shadow, sprite, run-time effects), with its anchor. */
function compose(id, ppt, o = {}) {
  const spec = ART_A[id];
  LWT = o.lwTile ?? 0.04;
  let sp = shoot(spec, ppt, o);
  if (spec.fx === 'cloaked') sp = cloakSprite(sp, o.cloakLine ?? LW(ppt, 0.4));
  // ambient darkening of the ground far from the unit is not a shadow: drop it (as the bake's trimmed shadows)
  const shd = sp.shadow; for (let k = 0; k < shd.length; k++) shd[k] = Math.max(0, shd[k] - 26) * 255 / 229;
  const P = Math.round(o.pad ?? 0);
  const c = document.createElement('canvas'); c.width = sp.W + 2 * P; c.height = sp.H + 2 * P;
  const g = c.getContext('2d');
  g.drawImage(K.shadowCanvas(sp, [8, 10, 14], 0.7), P, P);
  const b = bounds(sp);
  if (spec.fx === 'heal') heal(g, sp, P, P, b, sp.W);
  g.drawImage(K.spriteCanvas(sp), P, P);
  if (spec.fx === 'shieldUp') shieldUp(g, sp, P, P, b);
  if (spec.fx === 'shieldDown') shieldDown(g, sp, P, P, b);
  if (spec.fx === 'repair') repair(g, sp, P, P, b);
  if (spec.fx === 'cloakWarn') cloakWarn(g, sp, P, P, b);
  return { c, ax: sp.ax + P, ay: sp.ay + P, b };
}
/** Downscale a canvas in halving steps (as smooth as the game's pre-scaled atlases). */
function shrink(src, w, h) {
  let c = src;
  while (c.width / 2 >= w * 1.0001 && c.height / 2 >= h) {
    const n = document.createElement('canvas'); n.width = Math.round(c.width / 2); n.height = Math.round(c.height / 2);
    const x = n.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, n.width, n.height); c = n;
  }
  const n = document.createElement('canvas'); n.width = Math.round(w); n.height = Math.round(h);
  const x = n.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, n.width, n.height);
  return n;
}

// ---------------------------------------------------------------- the stills

const STILLS = ['grunt', 'swarm', 'runner', 'bulwark', 'bulwark-next', 'sentinel', 'sentinel-down', 'sentinel-next', 'medic', 'medic-next', 'juggernaut', 'revenant', 'phantom', 'phantom-cloaking', 'phantom-cloaked'];
const LINEUP = ['swarm', 'grunt', 'runner', 'medic', 'phantom', 'phantom-cloaking', 'phantom-cloaked', 'revenant', 'sentinel', 'sentinel-down', 'bulwark', 'bulwark-next', 'juggernaut'];

/**
 * opts: { only: [ids] (default all), still: 768, lineup: true, board: 39 (CSS px per tile), facing: 1 }.
 * Returns '<id>.png' stills (768 x 768, transparent, facing 1 of 8 = walking towards the lower right),
 * 'lineup-a.png' (every unit at board size on #0b1018 and the same row at 4 x), and 'sheet-a.png' (every unit
 * at 4 x board size from four facings).
 */
export async function stills(opts = {}) {
  const t0 = performance.now(), out = {}, errors = [], log = [];
  const size = opts.still ?? 768;
  const ids = opts.only ?? STILLS;
  for (const id of ids) {
    const spec = ART_A[id]; if (!spec) { errors.push('unknown ' + id); continue; }
    const ppt = size / (1.9 * spec.size);
    const r = compose(id, ppt, { square: true, ss: opts.ss ?? 2, facing: opts.facing ?? 1, cloakLine: ppt * 0.007, lwTile: 0.014 });
    if (r.b.w < 20) errors.push(`${id}: empty still`);
    out[`${id}.png`] = r.c.toDataURL('image/png');
    log.push(`${id} ${Math.round(r.b.w)}x${Math.round(r.b.h)} px of ${size} at ${ppt.toFixed(0)} ppt`);
  }
  if (opts.lineup !== false) {
    // board: 78 px per tile (a DPR-2 phone, the line-up scale of ART-B: a Grunt is about 30 px high); also the
    // same row at 39 px per tile (CSS pixels) and at 4 x (312 px per tile, rendered at that scale)
    const board = opts.board ?? 78, src = board * 4;
    const cells = (opts.lineupIds ?? LINEUP).map((id) => ({ id, ...compose(id, src, { ss: 2, cloakLine: src / 39 * 1.1, lwTile: 0.03, pad: src * 0.12 }) }));
    for (const c of cells) log.push(`board ${c.id}: ${(c.b.h / src).toFixed(2)} x ${(c.b.w / src).toFixed(2)} tiles high x wide (${(c.b.h * 39 / src).toFixed(1)} CSS px high)`);
    const gap = 0.05 * src, padL = 0.9 * src;
    const W = Math.round(padL + cells.reduce((a, c) => a + c.c.width + gap, 0)), base = Math.max(...cells.map((c) => c.ay)), below = Math.max(...cells.map((c) => c.c.height - c.ay));
    const H = Math.round(base + below);
    const row = document.createElement('canvas'); row.width = W; row.height = H;
    const rx = row.getContext('2d'); rx.fillStyle = '#0b1018'; rx.fillRect(0, 0, W, H);
    rx.strokeStyle = 'rgba(120,160,190,0.5)'; rx.lineWidth = src / board;
    rx.strokeRect(0.1 * src, base - 0.8 * src, src * 0.7, src * 0.7);
    let x = padL;
    const centres = [];
    for (const c of cells) { rx.drawImage(c.c, Math.round(x), Math.round(base - c.ay)); centres.push(x + c.ax); x += c.c.width + gap; }
    const s1 = board / src, sC = 39 / src;
    const r1 = shrink(row, W * s1, H * s1), rC = shrink(row, W * sC, H * sC), r4 = row;
    const lab = 22, pad = 16;
    const LW_ = Math.round(r4.width + 2 * pad), LH = Math.round(rC.height + r1.height + r4.height + 4 * pad + lab * 3 + 10);
    const L = document.createElement('canvas'); L.width = LW_; L.height = LH;
    const lx = L.getContext('2d'); lx.fillStyle = '#0b1018'; lx.fillRect(0, 0, LW_, LH);
    lx.fillStyle = '#9fb0c0'; lx.font = '15px sans-serif';
    let y = pad + 12;
    lx.fillText(`board size: ${board} px per tile (a phone at DPR 2; the square is 0.7 tile)`, pad, y);
    lx.drawImage(r1, pad, y + 8); y += 8 + r1.height + lab;
    lx.fillText('39 px per tile (CSS pixels: the size the eye sees on the phone)', pad, y);
    lx.drawImage(rC, pad, y + 8); y += 8 + rC.height + lab;
    lx.fillText(`the same row at 4 x (${src} px per tile)`, pad, y);
    const y4 = y + 8;
    lx.drawImage(r4, pad, y4);
    lx.fillStyle = '#c8d4de'; lx.font = '15px sans-serif'; lx.textAlign = 'center';
    cells.forEach((c, i) => {
      const nm = c.id.replace('-next', ' (proposal)').replace('phantom-', '').replace('sentinel-', '');
      lx.fillText(nm, pad + centres[i], y4 + r4.height - 4);
    });
    out['lineup-a.png'] = L.toDataURL('image/png');
  }
  if (opts.sheet !== false) {
    // every unit from four facings at 4 x board size (156 px per tile), frames 0 and 2 of the walk
    const ppt = (opts.board ?? 39) * 4, ids2 = opts.sheetIds ?? LINEUP, facings = [1, 3, 5, 7];
    const rows = [];
    for (const id of ids2) {
      const cs = facings.map((f) => compose(id, 234, { ss: 2, facing: f, cloakLine: 6.5, pad: 234 * 0.12 }));
      rows.push({ id, cs });
    }
    const cw = Math.max(...rows.flatMap((r) => r.cs.map((c) => c.c.width))) * ppt / 234, ch = Math.max(...rows.flatMap((r) => r.cs.map((c) => c.c.height))) * ppt / 234;
    const S = document.createElement('canvas'); S.width = Math.round(150 + cw * 4); S.height = Math.round(rows.length * ch);
    const sx = S.getContext('2d'); sx.fillStyle = '#0b1018'; sx.fillRect(0, 0, S.width, S.height);
    sx.fillStyle = '#c8d4de'; sx.font = '14px sans-serif';
    rows.forEach((r, j) => {
      sx.fillText(r.id, 8, j * ch + ch / 2);
      r.cs.forEach((c, i) => { const sm = shrink(c.c, c.c.width * ppt / 234, c.c.height * ppt / 234); sx.drawImage(sm, Math.round(150 + i * cw + (cw - sm.width) / 2), Math.round(j * ch + (ch - sm.height))); });
    });
    out['sheet-a.png'] = S.toDataURL('image/png');
  }
  const result = `${Object.keys(out).length} pictures in ${Math.round(performance.now() - t0)} ms\n` + log.join('\n');
  console.log(result);
  return { ...out, errors, result };
}
