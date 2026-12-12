// CONCEPT (design round "next", ART-C): the five bosses of the new enemy system as models of the same hostile
// army as art/rpg/world/units.js (dark steel frames, lacquered red armour, red lights), each with the phase
// states a player must read at a glance. Concept stills only: nothing here is registered in UNITS / BOSS, nothing
// is baked into public/. Report: concept/docs/next/ART_C.md.
//
// Units are tiles, y up, nose +Z, standing on y = 0 (as units.js). Every builder takes (state = {}) with
// state.phase in [0, 1) for the walk cycle (phase 0 and 1 give the same pose) plus its own phase-state fields.
//
// The mechanic lights (one rule for all five, so a player learns them once):
//   red        the army's own lights (eyes, vents, engines): no mechanic
//   pale blue  an energy shield is up (the game already draws enemy shields in this blue, view.ts ST_SHIELDED)
//   green      repair: regeneration and healing
//   no light   armour: heavy physical plates, counted by their shape, never by a colour
//
// Run (behind the shared lock):
//   flock $L bun art/rpg/world/bake.ts run /art/rpg/world/next/bosses.js stills '{}' --out <dir>
//   opts: { only: ['hive', ...] (ids, or 'lineup'), ss: 2, px: 1024 }
import * as K from '../../../kit/index.js';
import * as R from '../../kit.js';
import { yawForFacing, renderSprite } from '../../../kit/engine.js';
import { trimColor, trimShadow, pack } from '../../../kit/pack.js';
import { render } from '../../render.js';
import { rim } from '../bakeunits.js';
import { RED_LIGHT, android, drone, trooper, harvester, UNITS, BOSS } from '../units.js';
import { hatchling } from './spawner-support.js';
const { THREE } = K;

// ---------------------------------------------------------------- palette and small parts (as units.js)

export const SHIELD_LIGHT = 0x5cb8ff;  // the game's enemy-shield blue (view.ts '#5CB8FF'), as heavy-energy.js
export const REPAIR_LIGHT = 0x3cff6a;  // repair green, as heavy-energy.js HEAL_LIGHT
let _P = null;
function pal() {
  if (_P) return _P;
  const M = R.mats();
  _P = {
    red: K.surface('plain', 0x8c120b, { rough: 0.42, metal: 0.45, grime: 0.3, edge: 1.3, wear: 0.15, seed: 11 }),
    redP: K.surface('plain', 0x7e1009, { rough: 0.46, metal: 0.45, grime: 0.34, edge: 1.3, wear: 0.15, seed: 12 }),
    redD: K.surface('plain', 0x4a0a06, { rough: 0.46, metal: 0.5, grime: 0.32, edge: 1.2, wear: 0.15, seed: 13 }),
    // the heaviest armour: a darker, rougher, more worn red (a cast slab, not a lacquered panel)
    slab: K.surface('plain', 0x5e0f09, { rough: 0.6, metal: 0.4, grime: 0.45, edge: 1.6, wear: 0.35, seed: 15 }),
    frame: M.dark, black: M.black, steel: M.steel, steelL: M.steelLight, plateDark: M.plateDark,
    glass: K.glass(0x14181c),
    white: K.surface('plain', 0xc9cbc8, { rough: 0.38, metal: 0.1, grime: 0.3, edge: 1.4, wear: 0.3, seed: 14, physical: true, clearcoat: 0.3 }),
    rubber: K.rubber(),
  };
  return _P;
}
const lit = (i = 3.8) => R.lit(RED_LIGHT, i * 1.25);
const litC = (c, i = 3.5) => R.lit(c, i);
const strip = (len, th, o = {}) => R.strip(len, th, o.color ?? RED_LIGHT, { ...o, intensity: (o.intensity ?? 3.0) * (o.color ? 1 : 1.35) });
const ns = (m) => { m.userData.noShadow = true; return m; };
function lens(r, depth = 0.008, color = RED_LIGHT, i = 3.2) {
  const P = pal(), g = K.group();
  g.add(R.zTube(r * 1.3, -depth, 0, P.frame, 0, 0, 14));
  g.add(ns(R.zTube(r, -depth * 0.4, 0.002, color === RED_LIGHT ? lit(i) : litC(color, i * 1.2), 0, 0, 14)));
  return g;
}
function beam(a, b, w, h, mat, c = 0.008) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
  const g = K.group(R.cbox(w, h, L, mat, { c, b: Math.min(c, 0.006) }, 0, -h / 2, 0));
  g.position.copy(A.clone().add(B).multiplyScalar(0.5));
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize());
  return g;
}
function hinge(r, len, x = 0, y = 0, z = 0) {
  const P = pal(), g = K.group();
  const c = K.cyl(r, r, len, P.steel, 14); c.rotation.z = Math.PI / 2; g.add(c);
  for (const s of [-1, 1]) { const cap = K.cyl(r * 0.55, r * 0.55, 0.004, P.black, 10); cap.rotation.z = Math.PI / 2; cap.position.set(s * len / 2, 0, 0); g.add(cap); }
  g.position.set(x, y, z);
  return g;
}
function hoverPad(r, y, color = RED_LIGHT) {
  const P = pal(), g = K.group();
  g.add(K.at(K.bcyl(r, 0.03, P.frame, 0.008, 16), 0, y - 0.015, 0));
  g.add(K.at(K.torus(r * 0.96, 0.007, P.steel, 20), 0, y + 0.014, 0));
  g.add(ns(K.at(K.cyl(r * 0.72, r * 0.72, 0.004, color === RED_LIGHT ? lit(2.6) : litC(color, 2.6), 16), 0, y - 0.019, 0)));
  return g;
}
/** Plan outline [[x, z]] of an elongated hull: width w, length l, corner chamfer c, a prow point p ahead. */
function hullPlan(w, l, c, p = 0) {
  const x = w / 2, z = l / 2;
  return [[0, z + p], [x - c * 0.6, z], [x, z - c], [x, -z + c], [x - c, -z], [-x + c, -z], [-x, -z + c], [-x, z - c], [-x + c * 0.6, z]];
}
/** A glowing band following a plan outline (a flat ring of light just under a tier's top edge). */
function planBand(pts, y, th, mat, grow = 1.012) {
  const outer = pts.map(([x, z]) => [x * grow, z * grow]);
  const shape = new THREE.Shape(outer.map(([x, z]) => new THREE.Vector2(x, -z)));
  shape.holes.push(new THREE.Path(pts.map(([x, z]) => new THREE.Vector2(x * 0.97, -z * 0.97)).reverse()));
  const g = new THREE.ExtrudeGeometry(shape, { depth: th, bevelEnabled: false });
  g.rotateX(-Math.PI / 2); g.translate(0, y, 0);
  return ns(new THREE.Mesh(g, mat));
}

// ---------------------------------------------------------------- 1. the Leviathan

/**
 * The Leviathan: a land-ship on two long tracks whose hull is a stack of nested armour casings, like a stepped
 * ziggurat seen from above. Each casing is a layer: the outer one is the widest and lowest, every one has a red
 * rim of light along its upper edge, so a player counts the rims (3 = all layers, 1 = one left). When a layer is
 * shot off, the outer casing is gone and the boss is visibly smaller and lower-edged; with no layer left the dark
 * core with its glowing reactor ribs is bare. state: { layers: 0..3, phase }.
 */
export function leviathan(state = {}) {
  const P = pal(), g = K.group();
  const layers = state.layers ?? 3, phase = state.phase ?? 0, part = state.part ?? 'all';
  const bob = 0; // no bob: the casing overlays are one frame per facing and must sit exactly on the body
  const G = g;
  const body = K.group(), cas = [K.group(), K.group(), K.group()];
  // tracks: long dark tread units with road wheels, a red guard on top; the tread shoes crawl with the phase
  for (const s of [-1, 1]) {
    const t = K.group(); t.position.set(s * 0.37, 0, -0.02); body.add(t);
    t.add(R.slab([[-0.66, 0.05], [-0.6, 0.0], [0.56, 0.0], [0.66, 0.07], [0.62, 0.2], [-0.62, 0.2], [-0.69, 0.13]], 0.17, P.rubber, 0.012));
    for (let i = 0; i < 12; i++) t.add(R.cbox(0.176, 0.012, 0.03, P.frame, { c: 0.004 }, 0, 0.194, -0.6 + ((i + phase) % 12) * 0.105)); // tread shoes on top
    for (let i = 0; i < 6; i++) { const w = K.cyl(0.062, 0.062, 0.19, P.steel, 14); w.rotation.z = Math.PI / 2; w.position.set(0, 0.075, -0.5 + i * 0.2); t.add(w); const h = K.cyl(0.026, 0.026, 0.196, lit(2.2), 10); h.rotation.z = Math.PI / 2; h.position.set(0, 0.075, -0.5 + i * 0.2); ns(h); t.add(h); }
    t.add(R.cbox(0.2, 0.03, 1.22, P.redD, { c: 0.01 }, 0, 0.2, 0.0));
  }
  const hull = K.group(); hull.position.y = bob; body.add(hull);
  // chassis keel and the ram prow (always there)
  hull.add(R.cbox(0.5, 0.1, 1.24, P.frame, { c: 0.03 }, 0, 0.1, 0));
  hull.add(R.slab([[0.55, 0.06], [0.8, 0.1], [0.84, 0.16], [0.6, 0.27], [0.5, 0.24]], 0.36, P.steel, 0.018));
  for (const s of [-1, 1]) hull.add(K.taper([[s * 0.13, 0.15, 0.72], [s * 0.15, 0.13, 0.86], [s * 0.11, 0.1, 0.96]], 0.03, 0.004, P.steelL, 10, 6)); // ram tusks
  // the core: dark, with glowing reactor ribs (exposed and vulnerable once every layer is gone)
  const core = hullPlan(0.34, 0.86, 0.08, 0.06);
  hull.add(R.prism(core, 0.6, P.plateDark, 0.02).translateY(0.0));
  for (let i = 0; i < 5; i++) hull.add(ns(R.cbox(0.26, 0.012, 0.022, lit(3.4), { c: 0.004 }, 0, 0.6, -0.26 + i * 0.12)));
  // command bridge on top of the core: the boss's eyes (always visible above every layer)
  const br = K.group(); br.position.set(0, 0.6, 0.26); hull.add(br);
  br.add(R.cbox(0.24, 0.07, 0.18, P.red, { c: 0.03, taper: 0.25 }, 0, 0, 0));
  br.add(K.at(strip(0.17, 0.014, { frame: 0.004, intensity: 4 }), 0, 0.045, 0.085).rotateX(-0.35));
  for (const s of [-1, 1]) br.add(K.at(lens(0.016), s * 0.07, 0.018, 0.092));
  // dorsal gun: a heavy twin barrel over the bridge
  const gun = K.group(); gun.position.set(0, 0.67, 0.08); hull.add(gun);
  gun.add(K.at(K.bcyl(0.09, 0.05, P.frame, 0.012, 12), 0, 0, 0));
  gun.add(R.cbox(0.14, 0.07, 0.16, P.redD, { c: 0.02, taper: 0.2 }, 0, 0.04, 0.0));
  for (const s of [-1, 1]) { gun.add(R.zTube(0.022, 0.05, 0.4, P.steel, s * 0.04, 0.08, 12)); gun.add(R.zRing(0.03, 0.04, 0.33, P.frame, s * 0.04, 0.08, 12)); gun.add(K.at(lens(0.015), s * 0.04, 0.08, 0.4)); }
  // stern: exhaust stacks
  for (const s of [-1, 1]) { hull.add(K.cyl(0.03, 0.036, 0.2, P.steelL, 12, s * 0.09, 0.5, -0.4)); hull.add(ns(K.at(K.cyl(0.024, 0.024, 0.006, lit(3.6), 12), s * 0.09, 0.7, -0.4))); }
  // the three armour layers (casings), inner to outer; each a stepped tier with its own rim of light
  const L = [
    { w: 0.5, l: 1.04, c: 0.12, p: 0.08, top: 0.5, mat: P.red, kind: 'vents' },
    { w: 0.68, l: 1.24, c: 0.16, p: 0.1, top: 0.4, mat: P.redP, kind: 'ribs' },
    { w: 0.92, l: 1.42, c: 0.2, p: 0.12, top: 0.31, mat: P.slab, kind: 'slabs' },
  ];
  for (let i = 0; i < 3; i++) {
    const hull = cas[i];
    const d = L[i], pts = hullPlan(d.w, d.l, d.c, d.p);
    hull.add(R.prism(pts, d.top - 0.12, d.mat, 0.022).translateY(0.12));
    hull.add(planBand(pts, d.top - 0.036, 0.018, lit(5)));
    const tw = (d.w - (i ? L[i - 1].w : 0.34)) / 2; // width of the tier's visible top step
    if (d.kind === 'slabs') {
      // outer layer: heavy cast slabs bolted along the step, steel bolts, plates over the tracks
      for (const s of [-1, 1]) for (let k = 0; k < 5; k++) {
        const z = -0.5 + k * 0.25;
        hull.add(R.cbox(tw * 0.8, 0.03, 0.21, P.slab, { c: 0.012 }, s * (d.w / 2 - tw / 2), d.top, z));
        hull.add(K.at(R.bolt(0.01), s * (d.w / 2 - tw * 0.22), d.top + 0.03, z + 0.07).rotateX(-Math.PI / 2));
        hull.add(K.at(R.bolt(0.01), s * (d.w / 2 - tw * 0.22), d.top + 0.03, z - 0.07).rotateX(-Math.PI / 2));
      }
      hull.add(R.cbox(0.4, 0.04, 0.12, P.slab, { c: 0.02, taper: 0.2 }, 0, d.top, 0.66));
    } else if (d.kind === 'ribs') {
      for (const s of [-1, 1]) for (let k = 0; k < 7; k++) hull.add(R.cbox(tw * 0.7, 0.026, 0.04, P.redD, { c: 0.006 }, s * (d.w / 2 - tw / 2), d.top, -0.48 + k * 0.16));
    } else {
      for (const s of [-1, 1]) for (const z of [-0.3, 0.0]) hull.add(K.at(R.vents(0.12, 0.05, 3, { slotLit: RED_LIGHT }), s * (d.w / 2 - tw / 2), d.top + 0.004, z).rotateX(-Math.PI / 2));
    }
  }
  // mounting stubs on the core where the casings sit (hidden under them, bare when they are gone)
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) hull.add(R.cbox(0.03, 0.06, 0.03, P.steel, { c: 0.006 }, s * 0.18, 0.5, -0.3 + k * 0.2));
  if (part === 'body') G.add(body);
  else if (part.startsWith('casing')) G.add(cas[Number(part.slice(6)) - 1]);
  else { G.add(body); for (let i = 0; i < layers; i++) G.add(cas[i]); }
  return G;
}

// ---------------------------------------------------------------- 2. the Hive

/**
 * The Hive: a slow armoured hive-truck on six heavy wheels carrying a domed honeycomb of seven launch cells, a
 * folded Hatchling (the Broodmother's offspring, spawner-support.js) in every full cell. Hatchlings leave through
 * the stern bay, behind the parent. What it still holds is the number of full cells: a full cell is a red-shelled
 * Hatchling under a lit rim, a spent cell a black hole with a dark rim.
 * state: { held: 0..7 cells still full, phase, part: 'all' | 'body' | 'cell0'..'cell6' }.
 * The cells empty in HIVE_CELL_ORDER (stern first, the top cell last).
 */
export const HIVE_CELL_ORDER = [4, 3, 5, 2, 6, 1, 0];
export function hive(state = {}) {
  const P = pal(), G = K.group();
  const held = state.held ?? 7, phase = state.phase ?? 0, part = state.part ?? 'all';
  const g = K.group(); // the body
  // six wheels; nine lugs each, turned one lug-pitch per walk cycle so the cycle loops
  for (const s of [-1, 1]) for (const z of [-0.32, 0.0, 0.32]) {
    const w = K.group(); w.position.set(s * 0.37, 0.12, z); w.rotation.x = phase * Math.PI * 2 / 9; g.add(w);
    const t = K.cyl(0.12, 0.12, 0.1, P.rubber, 18); t.rotation.z = Math.PI / 2; w.add(t);
    for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2; const lug = R.cbox(0.104, 0.02, 0.03, P.frame, { c: 0.004 }, 0, 0, 0); lug.position.set(0, Math.cos(a) * 0.11 - 0.01, Math.sin(a) * 0.11); lug.rotation.x = -a; w.add(lug); }
    const hub = K.cyl(0.06, 0.06, 0.108, P.redD, 8); hub.rotation.z = Math.PI / 2; w.add(hub);
    const hl = ns(K.cyl(0.022, 0.022, 0.112, lit(2.4), 8)); hl.rotation.z = Math.PI / 2; w.add(hl);
  }
  const b = K.group(); g.add(b); // no bob: the cell overlays are one frame per facing
  b.add(R.cbox(0.6, 0.1, 0.92, P.frame, { c: 0.03 }, 0, 0.1, 0));
  const hex = (r) => R.ngon(6, r, Math.PI / 6).map(([x, z]) => [x * 1.08, z * 1.12]);
  b.add(R.prism(hex(0.42), 0.16, P.red, 0.03).translateY(0.18));
  b.add(planBand(hex(0.42), 0.3, 0.012, lit(3.4)));
  b.add(R.prism(hex(0.38), 0.07, P.frame, 0.02).translateY(0.34));
  for (const s of [-1, 1]) b.add(R.slab([[-0.48, 0.2], [0.46, 0.2], [0.42, 0.27], [-0.44, 0.27]], 0.13, P.redD, 0.012).translateX(s * 0.37));
  b.add(R.slab([[0.44, 0.12], [0.58, 0.16], [0.54, 0.28], [0.4, 0.33]], 0.42, P.redP, 0.02));
  for (const x of [-0.12, -0.04, 0.04, 0.12]) b.add(K.at(lens(0.016), x, 0.25, 0.56).rotateX(-0.3));
  b.add(K.at(K.cyl(0.33, 0.4, 0.12, P.redD, 6), 0, 0.4, 0).rotateY(Math.PI / 6)); // raised collar under the comb
  const comb = K.group(); comb.position.y = 0.52; b.add(comb);
  comb.add(K.at(K.cyl(0.3, 0.34, 0.06, P.frame, 6), 0, 0, 0).rotateY(Math.PI / 6));
  const cells = [[0, 0, 0.16, 0]];
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; cells.push([Math.sin(a) * 0.24, Math.cos(a) * 0.24, 0.02, a]); }
  const cellPose = (grp, i) => { const [x, z, y, a] = cells[i]; grp.position.set(x, 0.52 + y, z); if (i) { grp.rotation.y = a; grp.rotateX(0.62); } return grp; };
  cells.forEach(([x, z, y, a], i) => {
    const c = K.group(); c.position.set(x, y, z); comb.add(c);
    if (i) { c.rotation.y = a; c.rotateX(0.62); }
    c.add(R.prism(R.ngon(6, 0.115, Math.PI / 6), 0.07, P.redP, 0.012).translateY(-0.02));
    c.add(R.prism(R.ngon(6, 0.088, Math.PI / 6), 0.012, P.black, 0.003).translateY(0.046));
    c.add(K.at(K.torus(0.1, 0.007, P.frame, 6), 0, 0.054, 0).rotateY(Math.PI / 6));
  });
  // a full cell: a folded Hatchling in the socket under a lit rim (a hair above the body's dark rim, so it wins)
  const cell = (i) => {
    const c = cellPose(K.group(), i);
    c.add(ns(K.at(K.torus(0.1, 0.0085, lit(3.8), 6), 0, 0.058, 0).rotateY(Math.PI / 6)));
    const h = hatchling(0); h.scale.multiplyScalar(0.95); h.position.set(0, 0.03, -0.005); h.rotation.y = Math.PI * 0.85; c.add(h);
    return c;
  };
  // stern launch bay: an open ramp with lit rails into a glowing hold (where the Hatchlings come out)
  const bay = K.group(); bay.position.set(0, 0.2, -0.5); b.add(bay);
  bay.add(R.cbox(0.3, 0.2, 0.04, P.frame, { c: 0.02 }, 0, 0, 0.02));
  bay.add(ns(R.cbox(0.22, 0.14, 0.02, lit(3.2), { c: 0.01 }, 0, 0.03, 0.0)));
  const ramp = K.group(); ramp.position.set(0, 0.0, -0.01); ramp.rotation.x = 0.55; bay.add(ramp);
  ramp.add(R.cbox(0.24, 0.02, 0.2, P.redD, { c: 0.006 }, 0, 0, -0.1));
  for (const s of [-1, 1]) ramp.add(ns(R.cbox(0.012, 0.01, 0.2, lit(3.6), { c: 0.003 }, s * 0.1, 0.02, -0.1)));
  for (const s of [-1, 1]) b.add(K.at(R.vents(0.2, 0.08, 3, { slotLit: RED_LIGHT }), s * 0.39, 0.3, 0.0).rotateY(s * Math.PI / 2));
  if (part === 'body') G.add(g);
  else if (part.startsWith('cell')) G.add(cell(Number(part.slice(4))));
  else { G.add(g); for (const i of HIVE_CELL_ORDER.slice(7 - held)) G.add(cell(i)); }
  return G;
}

// ---------------------------------------------------------------- 3. the Aegis

/**
 * The Aegis: a shield engine on three long legs: a round armoured hull, a tall emitter spire and four big
 * emitter vanes round the hull. Shielded: vanes raised like a crown, their emitters pale blue, the core hatch
 * closed (the renderer draws the dome). Warning: vanes half-way, emitters flicker (the renderer flashes the
 * dome and runs a timer arc). Exposed: vanes folded flat and dark, the hatch open on a glowing red core.
 * state: { shield: 'up' | 'warn' | 'down', phase }.
 */
export function aegis(state = {}) {
  const P = pal(), g = K.group();
  const mode = state.shield ?? 'up', ph = (state.phase ?? 0) * Math.PI * 2, part = state.part ?? 'all';
  const bodyY = 0.44;
  const G = g; // parts: 'body' (legs, hull, mast) or a pose overlay 'up' | 'warn' | 'down' (vanes, hatch, lights)
  const BG = K.group(), body = K.group(); body.position.y = bodyY; BG.add(body); // no bob: the pose overlays are one frame per facing
  const st = K.group(); st.position.y = bodyY;
  // three legs: two forward-out, one at the back; long, steel-and-red, with spike feet
  for (let k = 0; k < 3; k++) {
    const a = [Math.PI * 0.27, -Math.PI * 0.27, Math.PI][k] + Math.sin(ph + k * 2.1) * 0.08;
    const leg = K.group(); leg.position.y = bodyY; leg.rotation.y = a; BG.add(leg);
    leg.add(K.at(K.sphere(0.05, P.steel, 0, 0, 0, 14), 0, 0, 0.24));
    leg.add(beam([0, 0, 0.24], [0, 0.18, 0.46], 0.08, 0.07, P.red, 0.018));
    leg.add(K.at(K.sphere(0.042, P.steel, 0, 0, 0, 12), 0, 0.18, 0.46));
    leg.add(ns(K.at(K.sphere(0.012, lit(3), 0, 0, 0, 8), 0, 0.23, 0.46)));
    leg.add(beam([0, 0.18, 0.46], [0, -0.16, 0.62], 0.06, 0.05, P.frame, 0.012));
    leg.add(K.taper([[0, -0.14, 0.61], [0, -bodyY + 0.01, 0.68]], 0.03, 0.008, P.steelL, 8, 8));
    leg.add(K.rod([0, 0.0, 0.3], [0, 0.12, 0.44], 0.012, P.steelL, 8));
  }
  // hull: a round armoured drum with a dark underside
  body.add(K.at(K.cyl(0.34, 0.18, 0.12, P.frame, 16), 0, -0.13, 0));
  body.add(R.drum(0.36, 0.13, P.red, 16, 0.025, 0.33).translateY(-0.02));
  body.add(K.at(K.torus(0.355, 0.012, P.frame, 32), 0, 0.03, 0));
  for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + Math.PI / 4; body.add(K.at(lens(0.018), Math.sin(a) * 0.36, 0.05, Math.cos(a) * 0.36).rotateY(a)); }
  // the core hatch: two half-lids over a red reactor; open when exposed
  const open = mode === 'down' ? 1 : mode === 'warn' ? 0.25 : 0;
  body.add(K.at(K.cyl(0.17, 0.17, 0.04, P.black, 20), 0, 0.09, 0));
  st.add(ns(K.at(K.cyl(0.13, 0.13, 0.03, lit(mode === 'down' ? 5 : 2.5), 20), 0, 0.105, 0)));
  for (const s of [-1, 1]) {
    const lid = K.group(); lid.position.set(s * 0.2, 0.12, 0); lid.rotation.z = -s * open * 1.25; st.add(lid);
    lid.add(R.cbox(0.2, 0.03, 0.32, P.redP, { c: 0.02, taper: 0.1 }, -s * 0.1, 0, 0));
  }
  // the spire: a tapering mast with emitter rings, a pale-blue crown node when the shield is up
  const shieldOn = mode !== 'down';
  const mast = K.group(); mast.position.set(0, 0.12, -0.16); body.add(mast);
  mast.add(R.drum(0.06, 0.58, P.frame, 8, 0.01, 0.03));
  const spire = K.group(); spire.position.set(0, 0.12, -0.16); st.add(spire);
  for (const [y, r] of [[0.16, 0.06], [0.3, 0.05], [0.44, 0.04]]) spire.add(K.at(K.torus(r, 0.008, shieldOn ? litC(SHIELD_LIGHT, mode === 'warn' ? 2.4 : 3.6) : P.steel, 20), 0, y, 0));
  spire.add(K.at(K.sphere(0.036, shieldOn ? litC(SHIELD_LIGHT, 4.5) : P.steelL, 0, 0, 0, 14), 0, 0.61, 0));
  // four emitter vanes: raised (up), half (warn), folded flat (down)
  const raise = mode === 'up' ? 1 : mode === 'warn' ? 0.5 : 0;
  for (let k = 0; k < 4; k++) {
    const a = k / 4 * Math.PI * 2;
    const v = K.group(); v.rotation.y = a; st.add(v);
    const hg = K.group(); hg.position.set(0, 0.05, 0.31); hg.rotation.x = mode === 'up' ? 0.3 : mode === 'warn' ? 0.85 : 1.45; hg.scale.setScalar(1.3); v.add(hg);
    hg.add(hinge(0.024, 0.1));
    // the vane: a tall chamfered blade, red outside, dark inside, an emitter at the tip
    hg.add(R.slab([[0.0, 0.0], [0.05, 0.08], [0.06, 0.32], [0.02, 0.4], [-0.03, 0.36], [-0.03, 0.04]], 0.12, P.red, 0.014));
    hg.add(R.slab([[-0.03, 0.04], [-0.025, 0.34], [-0.045, 0.34], [-0.05, 0.06]], 0.08, P.frame, 0.006));
    const tipMat = mode === 'down' ? P.steel : litC(SHIELD_LIGHT, mode === 'warn' ? 2.2 : 4.2);
    hg.add(ns(K.at(K.sphere(0.03, tipMat, 0, 0, 0, 12), 0, 0.4, 0.0)));
    hg.add(ns(R.cbox(0.014, 0.22, 0.01, mode === 'down' ? P.black : litC(SHIELD_LIGHT, 2.6), { c: 0.004 }, 0, 0.1, -0.052)));
  }
  if (part === 'body') G.add(BG);
  else if (part === 'all') { G.add(BG); G.add(st); }
  else G.add(st); // a pose overlay: build with { shield: pose, part: pose }
  return G;
}

// ---------------------------------------------------------------- 4. the Overlord

/**
 * The Overlord: a command engine floating on four hover pads: a broad red hull carrying a tall pale-ceramic
 * command spire (the pale plates of the Field Technician: support), a hot halo ring round the spire's crown (the
 * source of the protection aura the renderer draws on the ground) and two arms with green repair emitters (the
 * source of its healing pulses). state: { phase, pulse: 0..1 (how bright the repair emitters are) }.
 */
export function overlord(state = {}) {
  const P = pal(), g = K.group();
  const part = state.part ?? 'all', guarded = state.guarded ?? true;
  const y0 = 0.16; // no bob in the model: the renderer floats the whole stack (body + halo) as one
  const b = K.group(); b.position.y = y0;
  const halo = K.group(); halo.position.y = y0;
  // hover hull: an octagonal red deck on a dark keel, four pads
  const oct = R.ngon(8, 0.44).map(([x, z]) => [x * 0.95, z * 1.08]);
  b.add(R.prism(oct.map(([x, z]) => [x * 0.9, z * 0.9]), 0.08, P.frame, 0.02).translateY(-0.04));
  b.add(R.prism(oct, 0.09, P.red, 0.025).translateY(0.03));
  b.add(planBand(oct, 0.085, 0.012, lit(3.4)));
  for (const [x, z] of [[-0.28, 0.24], [0.28, 0.24], [-0.28, -0.24], [0.28, -0.24]]) b.add(hoverPad(0.09, -0.04).translateX(x).translateZ(z));
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + Math.PI / 8; b.add(R.cbox(0.06, 0.04, 0.08, P.redD, { c: 0.01 }, Math.sin(a) * 0.36, 0.11, Math.cos(a) * 0.38)); }
  // the spire: a pale ceramic tower in three tiers with red trim, a command head with a lit visor
  const sp = K.group(); sp.position.set(0, 0.12, -0.02); b.add(sp);
  sp.add(R.drum(0.2, 0.14, P.frame, 8, 0.02, 0.18));
  sp.add(R.drum(0.17, 0.2, P.white, 8, 0.02, 0.12).translateY(0.14));
  sp.add(K.at(K.cyl(0.125, 0.125, 0.02, P.red, 8), 0, 0.34, 0).rotateY(Math.PI / 8));
  sp.add(R.drum(0.12, 0.22, P.white, 8, 0.02, 0.07).translateY(0.36));
  // shoulder fins: four pale blades raking up and out (a crown silhouette)
  for (let k = 0; k < 4; k++) {
    const a = k / 4 * Math.PI * 2 + Math.PI / 4;
    const f = K.group(); f.rotation.y = a; sp.add(f);
    const bl = R.slab([[0.0, 0.0], [0.06, 0.04], [0.08, 0.3], [0.04, 0.34], [0.0, 0.12]], 0.03, P.white, 0.008);
    bl.position.set(0, 0.2, 0.13); bl.rotation.x = 0.35; f.add(bl);
    f.add(R.cbox(0.036, 0.03, 0.05, P.red, { c: 0.008 }, 0, 0.2, 0.14));
  }
  // head: a crested command helm with a lit visor slit facing forward
  const hd = K.group(); hd.position.set(0, 0.58, 0.02); sp.add(hd);
  hd.add(R.cbox(0.13, 0.1, 0.14, P.white, { c: 0.03, taper: 0.25 }, 0, 0, 0));
  hd.add(K.at(strip(0.1, 0.016, { frame: 0.004, intensity: 4.4 }), 0, 0.055, 0.072));
  hd.add(R.cbox(0.018, 0.08, 0.12, P.red, { c: 0.006, taper: 0.4 }, 0, 0.09, -0.01));
  // the halo: a big ring of light round the crown on four struts (the aura's source)
  const hy = 0.74;
  for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2; sp.add(K.rod([Math.sin(a) * 0.04, hy - 0.16, Math.cos(a) * 0.04], [Math.sin(a) * 0.2, hy, Math.cos(a) * 0.2], 0.008, P.steelL, 6)); }
  sp.add(K.at(K.torus(0.21, 0.022, P.frame, 40), 0, hy, 0));
  sp.add(K.at(K.torus(0.205, 0.012, P.steel, 40), 0, hy + 0.012, 0)); // the dark ring when the guard is broken
  sp.add(K.at(K.sphere(0.026, P.steelL, 0, 0, 0, 12), 0, hy + 0.08, 0));
  { const hs = K.group(); hs.position.set(0, 0.12, -0.02); halo.add(hs);
    hs.add(ns(K.at(K.torus(0.21, 0.015, lit(4.8), 40), 0, hy + 0.014, 0)));
    hs.add(ns(K.at(K.sphere(0.029, lit(5.2), 0, 0, 0, 12), 0, hy + 0.08, 0))); }
  sp.add(K.rod([0, hy - 0.1, 0], [0, hy + 0.06, 0], 0.01, P.steelL, 6));
  // two guard arms: jointed, ending in red emitters (the renderer's guard lines start here; it has no heal of its own)
  for (const s of [-1, 1]) {
    const arm = K.group(); arm.position.set(s * 0.16, 0.3, 0.06); sp.add(arm);
    arm.add(K.at(K.sphere(0.035, P.steel, 0, 0, 0, 12), 0, 0, 0));
    arm.add(beam([0, 0, 0], [s * 0.16, 0.06, 0.1], 0.04, 0.04, P.white, 0.01));
    arm.add(beam([s * 0.16, 0.06, 0.1], [s * 0.26, -0.06, 0.2], 0.034, 0.034, P.frame, 0.008));
    const em = K.group(); em.position.set(s * 0.26, -0.06, 0.2); arm.add(em);
    em.add(K.at(K.cyl(0.04, 0.03, 0.04, P.frame, 12), 0, -0.02, 0));
    em.add(ns(K.at(K.sphere(0.03, lit(4.2), 0, 0, 0, 12), 0, -0.03, 0)));
    em.add(ns(K.at(K.torus(0.045, 0.006, lit(3.2), 16), 0, -0.01, 0)));
  }
  // front: an eye bar on the deck
  b.add(K.at(strip(0.22, 0.014, { frame: 0.004 }), 0, 0.1, 0.47));
  if (part !== 'halo') g.add(b);
  if (part === 'halo' || (part === 'all' && guarded)) g.add(halo);
  g.scale.setScalar(1.2);
  return g;
}

// ---------------------------------------------------------------- 5. the Colossus

/**
 * The Colossus: an upright giant on two column legs, a triple cannon for a right forearm and a great left fist,
 * shoulders far above everything else on the board. Parts: 'legs' (the walk, body atlas) and 'upper' (one static
 * overlay per defence: plated 100 to 66 %, shielded 66 to 33 %, regenerating 33 to 0 %). It wears one of three defences at a time, each the
 * ordinary enemies' look made huge, so the silhouette itself says which one is up:
 *   armour: slab plates bolted over chest, shoulders, forearms and the head (a boxy, plated bulk, no light);
 *   shield: two tall emitter fins rise from the shoulders and a curved pale-blue screen hangs in front;
 *   regen:  the chest plates swing open on a green repair core, two repair arms over the back, green vents.
 * state: { defence: 'armour' | 'shield' | 'regen', phase, part: 'all' | 'legs' | 'upper' }.
 */
export function colossus(state = {}) {
  const P = pal(), g = K.group();
  const def = state.defence ?? 'armour', ph = (state.phase ?? 0) * Math.PI * 2, part = state.part ?? 'all';
  const LG = K.group(), UG = K.group(); // the walking legs (body atlas) and the static upper body (one overlay per defence)
  const s0 = Math.sin(ph), c0 = Math.cos(ph);
  const hipY = 0.5, bob = 0; // the upper body is one frame per facing: no bob or sway in the model (the renderer bobs it)
  const armour = def === 'armour', shield = def === 'shield', regen = def === 'regen';
  const A = armour ? P.slab : P.red;
  // legs: thick columns with a knee armour block and wide feet; a slow, heavy stride
  for (const side of [-1, 1]) {
    const leg = K.group(); leg.position.set(side * 0.19, hipY, 0); leg.rotation.x = side * s0 * 0.25; LG.add(leg);
    leg.add(hinge(0.07, 0.16));
    leg.add(R.cbox(0.13, 0.24, 0.14, P.frame, { c: 0.02 }, 0, -0.26, 0));
    leg.add(R.cbox(0.17, 0.2, 0.13, P.red, { c: 0.035, taper: 0.12 }, side * 0.012, -0.24, 0.03)); // thigh armour
    leg.add(R.cbox(0.18, 0.09, 0.11, P.redD, { c: 0.02 }, 0, -0.32, 0.08)); // knee block
    leg.add(R.cbox(0.16, 0.2, 0.17, P.red, { c: 0.035, taper: -0.12 }, 0, -0.45, 0.0)); // shin
    leg.add(K.rod([0, -0.08, -0.08], [0, -0.38, -0.1], 0.018, P.steelL, 8));
    leg.add(R.cbox(0.22, 0.06, 0.3, P.frame, { c: 0.02 }, 0, -hipY, 0.04)); // foot
    leg.add(R.cbox(0.2, 0.035, 0.09, P.redD, { c: 0.008 }, 0, -hipY + 0.05, 0.15));
  }
  const body = K.group(); body.position.set(0, hipY + bob, 0); body.rotation.x = 0.12; UG.add(body);
  // pelvis, a torso widening to the shoulders, the high hump of the shoulders
  body.add(R.cbox(0.36, 0.12, 0.26, P.frame, { c: 0.03 }, 0, -0.04, 0));
  for (let i = 0; i < 3; i++) body.add(R.cbox(0.28, 0.014, 0.28, P.steel, { c: 0.004 }, 0, 0.08 + i * 0.03, 0.0));
  body.add(R.cbox(0.52, 0.3, 0.36, P.red, { c: 0.05, taper: -0.25 }, 0, 0.16, -0.01));
  body.add(R.cbox(0.64, 0.14, 0.38, P.redP, { c: 0.05, taper: 0.28 }, 0, 0.44, -0.04)); // shoulder hump
  // head: set forward and low under the hump, a heavy brow, a lit visor, horns raking back
  const hd = K.group(); hd.position.set(0, 0.44, 0.18); body.add(hd);
  hd.add(R.cbox(0.17, 0.13, 0.16, P.red, { c: 0.035, taper: 0.2 }, 0, 0, 0));
  hd.add(K.at(strip(armour ? 0.1 : 0.13, armour ? 0.008 : 0.018, { frame: 0.004, intensity: 4.6 }), 0, 0.07, 0.08));
  if (armour) hd.add(R.cbox(0.19, 0.05, 0.05, P.slab, { c: 0.012 }, 0, 0.0, 0.07));
  for (const s of [-1, 1]) hd.add(K.taper([[s * 0.07, 0.1, 0.0], [s * 0.13, 0.17, -0.07], [s * 0.14, 0.22, -0.16]], 0.024, 0.004, P.steelL, 8, 6));
  // back: a reactor with lit vents and two stacks (green while it regenerates)
  const re = K.group(); re.position.set(0, 0.26, -0.2); body.add(re);
  re.add(R.cbox(0.34, 0.22, 0.1, P.frame, { c: 0.02 }, 0, 0, 0));
  re.add(K.at(R.vents(0.24, 0.12, 3, { slotLit: regen ? REPAIR_LIGHT : RED_LIGHT }), 0, 0.17, -0.051).rotateY(Math.PI));
  for (const s of [-1, 1]) { re.add(K.cyl(0.026, 0.03, 0.2, P.steelL, 10, s * 0.12, 0.18, -0.02)); re.add(ns(K.at(K.cyl(0.02, 0.02, 0.005, regen ? litC(REPAIR_LIGHT, 3.6) : lit(3.6), 10), s * 0.12, 0.38, -0.02))); }
  // chest: closed plates (armour, shield) or swung open on the green repair core (regen)
  const chest = K.group(); chest.position.set(0, 0.18, 0.18); body.add(chest);
  if (regen) {
    chest.add(K.at(K.cyl(0.12, 0.12, 0.06, P.black, 20), 0, 0.12, -0.03).rotateX(Math.PI / 2));
    chest.add(ns(K.at(K.sphere(0.08, litC(REPAIR_LIGHT, 5), 0, 0, 0, 16), 0, 0.12, 0.0)));
    chest.add(ns(K.at(new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.013, 8, 32), litC(REPAIR_LIGHT, 3.6)), 0, 0.12, 0.035)));
    for (const s of [-1, 1]) { const lid = R.cbox(0.13, 0.22, 0.04, P.red, { c: 0.02 }, 0, 0, 0); lid.position.set(s * 0.22, 0.01, 0.0); lid.rotation.y = -s * 1.1; chest.add(lid); }
  } else {
    for (const s of [-1, 1]) chest.add(R.cbox(0.2, 0.24, 0.05, A, { c: 0.03 }, s * 0.105, 0.0, 0.0));
    chest.add(K.at(strip(0.14, 0.012), 0, 0.2, 0.03));
    if (armour) {
      chest.add(R.cbox(0.46, 0.08, 0.06, P.slab, { c: 0.02 }, 0, 0.25, 0.02)); // a cross plate
      for (const s of [-1, 1]) for (const y of [0.05, 0.15]) chest.add(K.at(R.bolt(0.013), s * 0.17, y, 0.03));
    }
  }
  // shoulders and arms: huge pauldrons; the right arm ends in a triple cannon, the left in a great fist
  for (const side of [-1, 1]) {
    const sh = K.group(); sh.position.set(side * 0.34, 0.46, -0.02); body.add(sh);
    sh.add(K.at(K.sphere(0.085, P.steel, 0, 0, 0, 14), 0, 0, 0));
    const pa = armour ? 1.28 : 1;
    sh.add(R.cbox(0.22 * pa, 0.13 * pa, 0.28 * pa, A, { c: 0.045, taper: 0.3 }, side * 0.035, -0.01, 0.0));
    sh.add(R.cbox(0.23 * pa, 0.022, 0.29 * pa, P.redD, { c: 0.006 }, side * 0.035, -0.02, 0.0));
    if (armour) for (const z of [-0.09, 0.09]) sh.add(K.at(R.bolt(0.015), side * 0.07, 0.15, z).rotateX(-Math.PI / 2));
    if (shield) {
      const fin = K.group(); fin.position.set(side * 0.05, 0.1, -0.05); fin.rotation.z = -side * 0.22; sh.add(fin);
      fin.add(R.slab([[-0.07, 0.0], [0.07, 0.0], [0.035, 0.34], [-0.01, 0.38], [-0.06, 0.22]], 0.05, P.red, 0.012));
      fin.add(ns(R.cbox(0.016, 0.3, 0.014, litC(SHIELD_LIGHT, 3.4), { c: 0.004 }, 0, 0.03, 0.05)));
      fin.add(ns(K.at(K.sphere(0.03, litC(SHIELD_LIGHT, 4.6), 0, 0, 0, 12), 0, 0.37, 0.0)));
    }
    // upper arm hanging, forearm raised forward
    const arm = K.group(); arm.position.set(side * 0.06, -0.02, 0.0); sh.add(arm);
    arm.add(beam([0, -0.04, 0], [side * 0.06, -0.3, 0.02], 0.12, 0.12, P.frame, 0.02));
    arm.add(beam([side * 0.02, -0.06, 0.04], [side * 0.07, -0.28, 0.05], 0.14, 0.06, A, 0.02));
    arm.add(K.at(K.sphere(0.07, P.steel, 0, 0, 0, 12), side * 0.06, -0.32, 0.02));
    const fa = K.group(); fa.position.set(side * 0.06, -0.32, 0.02); fa.rotation.x = 0.2; arm.add(fa);
    fa.add(R.cbox(0.17, 0.16, 0.3, A, { c: 0.035, taper: -0.1 }, 0, -0.08, 0.14)); // forearm
    if (armour) fa.add(R.cbox(0.05, 0.2, 0.28, P.slab, { c: 0.015 }, side * 0.1, -0.1, 0.14));
    if (side > 0) {
      // triple cannon
      for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2 + Math.PI / 2; fa.add(R.zTube(0.024, 0.26, 0.5, P.steel, Math.cos(a) * 0.04, 0.0 + Math.sin(a) * 0.04, 10)); }
      fa.add(R.zRing(0.075, 0.05, 0.3, P.frame, 0, 0.0, 16));
      fa.add(R.zRing(0.07, 0.04, 0.44, P.frame, 0, 0.0, 16));
      fa.add(K.at(lens(0.03), 0, 0.0, 0.5));
    } else {
      // great fist: an armoured block with steel knuckles
      fa.add(R.cbox(0.2, 0.18, 0.18, P.frame, { c: 0.035 }, 0, -0.1, 0.36));
      fa.add(R.cbox(0.21, 0.06, 0.13, armour ? P.slab : P.redD, { c: 0.015 }, 0, 0.06, 0.34));
      for (let k = 0; k < 3; k++) fa.add(R.cbox(0.05, 0.06, 0.05, P.steel, { c: 0.012 }, -0.06 + k * 0.06, -0.06, 0.46));
    }
  }
  if (shield) {
    // the screen: a curved pale-blue lattice in front of the body (rails, ribs), the Shield Trooper's screen made huge
    const sc = K.group(); sc.position.set(0, 0.0, 0.08); UG.add(sc);
    const Rr = 0.5, a0 = -0.8, a1 = 0.8, y0 = 0.3, y1 = 0.92, zc = -0.04;
    const mat = litC(SHIELD_LIGHT, 3.2), matW = litC(SHIELD_LIGHT, 1.5);
    for (const [y, th, m] of [[y0, 0.012, mat], [y1, 0.012, mat], [(y0 + y1) / 2, 0.005, matW]]) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(Rr, th, 6, 40, a1 - a0), m);
      t.rotation.set(Math.PI / 2, 0, Math.PI / 2 + a0); t.position.set(0, y, zc); sc.add(ns(t));
    }
    for (let i = 0; i <= 6; i++) { const a = a0 + (a1 - a0) * i / 6; sc.add(ns(K.at(K.cyl(0.006, 0.006, y1 - y0, i % 3 === 0 ? mat : matW, 6), Math.sin(a) * Rr, y0, zc + Math.cos(a) * Rr))); }
  }
  if (regen) {
    // two repair arms over the back, green tips pointing at the shoulders
    for (const s of [-1, 1]) {
      const ra = K.group(); UG.add(ra);
      const a = [s * 0.12, 1.08, -0.24], b2 = [s * 0.3, 1.26, -0.06], c = [s * 0.3, 1.1, 0.08];
      ra.add(K.rod(a, b2, 0.017, P.steelL, 8)); ra.add(K.rod(b2, c, 0.014, P.steelL, 8));
      ra.add(K.at(K.sphere(0.022, P.steel, 0, 0, 0, 10), ...b2));
      ra.add(ns(K.at(K.sphere(0.026, litC(REPAIR_LIGHT, 4.6), 0, 0, 0, 10), ...c)));
    }
  }
  if (part !== 'upper') g.add(LG);
  if (part !== 'legs') g.add(UG);
  g.scale.setScalar(1.22); // the tallest thing on the board
  return g;
}

// ---------------------------------------------------------------- registry of this concept

/** id -> { name, build, size (render window half-width in tiles, as units.js `size`), states: [[id, state, means]] } */
export const BOSSES = {
  leviathan: { name: 'The Leviathan', build: leviathan, size: 1.0, frames: 4, stride: 1.0,
    states: [['full', { layers: 3 }, 'all three armour layers: three rims of light'], ['two', { layers: 2 }, 'two layers left: two rims'], ['last', { layers: 1 }, 'one layer left: one rim'], ['core', { layers: 0 }, 'no layer left: the bare core with burning reactor ribs']] },
  hive: { name: 'The Hive', build: hive, size: 0.85, frames: 4, stride: 0.8,
    states: [['full', { held: 7 }, 'every cell holds a Hatchling'], ['half', { held: 3 }, 'three of seven cells still full'], ['spent', { held: 0 }, 'every cell empty: it spawns nothing more']] },
  aegis: { name: 'The Aegis', build: aegis, size: 0.9, frames: 4, stride: 0.9,
    states: [['shielded', { shield: 'up' }, 'vanes raised, emitters blue, dome up'], ['warning', { shield: 'warn' }, 'vanes half-way, emitters flicker: the phase is about to change'], ['exposed', { shield: 'down' }, 'vanes folded and dark, the core hatch open']] },
  overlord: { name: 'The Overlord', build: overlord, size: 0.85, frames: 1, stride: 1,
    states: [['aura', {}, 'with its guard, the aura ring and guard lines (drawn by the renderer)']] },
  colossus: { name: 'The Colossus', build: colossus, size: 0.95, frames: 4, stride: 1.0,
    states: [['armoured', { defence: 'armour' }, 'armour phase: slab plates, closed visor, no light'], ['shielded', { defence: 'shield' }, 'shield phase: shoulder fins and a blue screen in front'], ['regenerating', { defence: 'regen' }, 'regeneration phase: chest open on a green core, repair arms']] },
};

// ---------------------------------------------------------------- run-time effects, as the renderer would draw them (2D)

const SIN_E = Math.sin(50 * Math.PI / 180);
/** Effects drawn by the renderer at run time, in 2D over/under the sprite: ctx, anchor (ax, ay) and px per tile. */
const FX = {
  /** Aegis dome: a translucent pale-blue ellipsoid with a bright rim and a few lattice lines; warn: broken, dimmer. */
  dome(x, ax, ay, k, mode) {
    if (mode === 'down') return;
    const rx = 0.78 * k, ry = 0.62 * k, cy = ay - 0.5 * k;
    x.save();
    x.globalCompositeOperation = 'lighter';
    const gr = x.createRadialGradient(ax, cy, ry * 0.2, ax, cy, rx);
    const a = mode === 'warn' ? 0.5 : 1;
    gr.addColorStop(0, `rgba(92,184,255,${0.05 * a})`); gr.addColorStop(0.8, `rgba(92,184,255,${0.16 * a})`); gr.addColorStop(1, `rgba(150,215,255,${0.34 * a})`);
    x.fillStyle = gr; x.beginPath(); x.ellipse(ax, cy, rx, ry, 0, 0, Math.PI * 2); x.fill();
    x.strokeStyle = `rgba(189,235,255,${0.9 * a})`; x.lineWidth = Math.max(1, k * 0.018);
    if (mode === 'warn') x.setLineDash([k * 0.12, k * 0.08]);
    x.beginPath(); x.ellipse(ax, cy, rx, ry, 0, 0, Math.PI * 2); x.stroke();
    x.lineWidth = Math.max(0.6, k * 0.007); x.strokeStyle = `rgba(189,235,255,${0.35 * a})`;
    for (const f of [0.35, 0.7]) { x.beginPath(); x.ellipse(ax, cy, rx * f, ry, 0, 0, Math.PI * 2); x.stroke(); }
    x.beginPath(); x.ellipse(ax, cy + ry * 0.35, rx * 0.94, ry * 0.25, 0, 0, Math.PI * 2); x.stroke();
    if (mode === 'warn') {
      // the timer arc: how long until the shield drops (or rises)
      x.setLineDash([]); x.lineWidth = Math.max(1.5, k * 0.03); x.strokeStyle = 'rgba(240,250,255,0.95)';
      x.beginPath(); x.ellipse(ax, ay, rx * 0.95, rx * 0.95 * SIN_E * 0.9, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * 0.3); x.stroke();
    }
    x.restore();
  },
  /** Overlord aura on the ground: a red ring with turning brackets (under the units). r in tiles. */
  aura(x, ax, ay, k, r = 1.5) {
    x.save();
    const rx = r * k, ry = rx * SIN_E;
    const gr = x.createRadialGradient(ax, ay, 0, ax, ay, rx);
    gr.addColorStop(0, 'rgba(255,60,40,0.0)'); gr.addColorStop(0.85, 'rgba(255,60,40,0.10)'); gr.addColorStop(1, 'rgba(255,90,74,0.22)');
    x.setTransform(1, 0, 0, SIN_E, 0, ay * (1 - SIN_E));
    x.fillStyle = gr; x.beginPath(); x.arc(ax, ay, rx, 0, Math.PI * 2); x.fill();
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.strokeStyle = 'rgba(255,90,74,0.85)'; x.lineWidth = Math.max(1, k * 0.022);
    x.beginPath(); x.ellipse(ax, ay, rx, ry, 0, 0, Math.PI * 2); x.stroke();
    x.strokeStyle = 'rgba(255,212,200,0.9)'; x.lineWidth = Math.max(1, k * 0.03);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3; x.beginPath(); x.ellipse(ax, ay, rx * 1.04, ry * 1.04, 0, a, a + 0.32); x.stroke(); }
    x.restore();
  },
  /** A healing pulse: a thin green line from the emitter to a target and a + over it. */
  heal(x, sx, sy, tx, ty, k) {
    x.save(); x.globalCompositeOperation = 'lighter';
    x.strokeStyle = 'rgba(93,255,122,0.85)'; x.lineWidth = Math.max(1, k * 0.016);
    x.beginPath(); x.moveTo(sx, sy); x.lineTo(tx, ty); x.stroke();
    x.fillStyle = 'rgba(160,255,170,0.95)'; const s = k * 0.05;
    x.fillRect(tx - s, ty - s * 0.3, s * 2, s * 0.6); x.fillRect(tx - s * 0.3, ty - s, s * 0.6, s * 2);
    x.restore();
  },
  /** Regeneration pulse: two green rings rising off the ground round the boss. */
  regen(x, ax, ay, k) {
    x.save(); x.globalCompositeOperation = 'lighter';
    for (const [f, a] of [[0.55, 0.8], [0.75, 0.45]]) { x.strokeStyle = `rgba(93,255,122,${a})`; x.lineWidth = Math.max(1, k * 0.02); x.beginPath(); x.ellipse(ax, ay - k * 0.15 * (f - 0.4), k * f, k * f * SIN_E, 0, 0, Math.PI * 2); x.stroke(); }
    x.restore();
  },
};

// ---------------------------------------------------------------- rendering (bakeunits.js's look)

const EXPOSURE = 0.68;
const FACING = 2, FACINGS = 16; // the lower-right walking facing of a 16-facing kind
function renderModel(g, win, ppt, ss, facing = FACING, n = FACINGS) {
  const root = new THREE.Group(); root.add(g); g.rotation.y = yawForFacing(facing, n);
  const shadowSize = Math.min(4096, Math.round(Math.max(1536, win.w * ppt * 1.2)));
  return rim(render(root, win, ppt, { exposure: EXPOSURE, quality: 1, ss, shadowSize, ground: true, glow: { r: 0.016, k: 1.1 } }), ppt);
}
function spriteCanvasWithShadow(sp, shadow = 0.7) {
  const c = document.createElement('canvas'); c.width = sp.W; c.height = sp.H;
  const x = c.getContext('2d');
  x.drawImage(K.shadowCanvas(sp, [8, 10, 14], shadow), 0, 0);
  x.drawImage(K.spriteCanvas(sp), 0, 0);
  return c;
}
/** A still: px x px, see-through, the model at the lower-right facing; fx(ctx, ax, ay, ppt, under) adds run-time effects. */
function still(g, size, px, ss, fx) {
  const s = size, win = { x0: -1.6 * s, z0: -2.0 * s, w: 3.2 * s, h: 3.2 * s };
  const ppt = px / (2.4 * s);
  const sp = renderModel(g, win, ppt, ss);
  const c = document.createElement('canvas'); c.width = sp.W; c.height = sp.H;
  const x = c.getContext('2d');
  if (fx) fx(x, sp.ax, sp.ay, ppt, true);
  x.drawImage(spriteCanvasWithShadow(sp), 0, 0);
  if (fx) fx(x, sp.ax, sp.ay, ppt, false);
  return { canvas: c, sp, ppt };
}
/** Alpha bounds [x0, y0, x1, y1] of a canvas. */
function bounds(c) {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 6) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return [x0, y0, x1, y1];
}
/** Crop every still of one boss to the same square (the union of their bounds, 6 % margin) at px x px. */
function frameAll(list, px) {
  let X0 = 1e9, Y0 = 1e9, X1 = -1, Y1 = -1;
  for (const l of list) { const [a, b, c2, d] = bounds(l.canvas); X0 = Math.min(X0, a); Y0 = Math.min(Y0, b); X1 = Math.max(X1, c2); Y1 = Math.max(Y1, d); }
  const side = Math.max(X1 - X0, Y1 - Y0) * 1.06, cx = (X0 + X1) / 2, cy = (Y0 + Y1) / 2;
  return list.map((l) => {
    const o = document.createElement('canvas'); o.width = px; o.height = px;
    const x = o.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(l.canvas, cx - side / 2, cy - side / 2, side, side, 0, 0, px, px);
    return o.toDataURL('image/png');
  });
}

/** fx for a boss state (what the renderer draws at run time). */
function fxFor(id, st) {
  if (id === 'aegis') return (x, ax, ay, k, under) => { if (!under) FX.dome(x, ax, ay, k, st.shield ?? 'up'); };
  if (id === 'colossus' && st.defence === 'regen') return (x, ax, ay, k, under) => { if (under) FX.regen(x, ax, ay, k); };
  return null;
}

// the Overlord's aura still: the boss with two escorts (Troopers), the ground ring and one healing pulse
function overlordScene(px, ss) {
  const s = 1.25, win = { x0: -1.3 * s, z0: -1.7 * s, w: 2.6 * s, h: 2.6 * s }, ppt = px / (2.4 * s);
  const parts = [];
  const yaw = yawForFacing(FACING, FACINGS);
  const add = (g, x, z) => { g.rotation.y = yaw; const w = K.group(g); w.position.set(x, 0, z); return w; };
  const root = new THREE.Group();
  root.add(add(overlord({ pulse: 1 }), 0, 0));
  const t1 = add(trooper(0.25), 0.72, -0.05), t2 = add(trooper(0.75), -0.55, 0.62), t3 = add(trooper(0.5), 0.15, -0.8);
  root.add(t1); root.add(t2); root.add(t3);
  const sp = rim(render(root, win, ppt, { exposure: EXPOSURE, quality: 1, ss, shadowSize: 3072, ground: true, glow: { r: 0.016, k: 1.1 } }), ppt);
  const c = document.createElement('canvas'); c.width = sp.W; c.height = sp.H;
  const x = c.getContext('2d');
  FX.aura(x, sp.ax, sp.ay, ppt, 1.45);
  x.drawImage(spriteCanvasWithShadow(sp), 0, 0);
  // healing pulse from the right emitter to the trooper at (0.72, -0.05): project the world points
  const proj = (wx, wy, wz) => { const p = K.pointPx(new THREE.Vector3(wx, wy, wz), ppt); return [sp.ax + p[0], sp.ay + p[1]]; };
  const [sx, sy] = proj(0.3, 0.5, 0.15), [tx, ty] = proj(0.72, 0.42, -0.05);
  FX.heal(x, sx, sy, tx, ty, ppt);
  parts.push(c);
  return frameAll([{ canvas: c }], px)[0];
}

/** Render a kind at board resolution (234 px/tile, as the game's atlases) at the facing the lineup uses. */
function boardSprite(g, size, n, facing, ss = 2) {
  const s = size, win = { x0: -1.6 * s, z0: -2.0 * s, w: 3.2 * s, h: 3.2 * s };
  const sp = renderModel(g, win, 234, ss, facing, n);
  return sp;
}
/** Draw a sprite as the game does: scaled by k, with the dark 1-2 px outline of view.ts, shadow under it. */
function drawGameSprite(x, sp, X, Y, k, outlinePx, fx) {
  const sc = spriteCanvasWithShadow(sp, 0.75);
  const W = sp.W * k, H = sp.H * k, ox = X - sp.ax * k, oy = Y - sp.ay * k;
  // outline: the silhouette in near-black, offset round a circle
  const sil = document.createElement('canvas'); sil.width = sp.W; sil.height = sp.H;
  const sx = sil.getContext('2d'); sx.drawImage(K.spriteCanvas(sp), 0, 0); sx.globalCompositeOperation = 'source-in'; sx.fillStyle = 'rgba(3,5,9,0.92)'; sx.fillRect(0, 0, sp.W, sp.H);
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  if (fx) fx(x, X, Y, 234 * k, true);
  const sh = K.shadowCanvas(sp, [8, 10, 14], 0.75); x.drawImage(sh, ox, oy, W, H);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; x.drawImage(sil, ox + Math.cos(a) * outlinePx, oy + Math.sin(a) * outlinePx, W, H); }
  x.drawImage(K.spriteCanvas(sp), ox, oy, W, H);
  if (fx) fx(x, X, Y, 234 * k, false);
  return { W, H };
}

/** lineup-bosses.png: Trooper (Grunt), Harvester and the five bosses at board size on #0b1018, and the same row at 3 x. */
function lineup(ss) {
  const items = [
    { name: 'Grunt (Trooper)', g: () => trooper(0), size: UNITS.mite.size, n: 8, f: 1, grow: 1.6 },
    { name: 'Harvester (today)', g: () => harvester(0), size: BOSS.size, n: 16, f: 2, grow: 1.7 },
    ...Object.entries(BOSSES).map(([id, b]) => ({ name: b.name.replace('The ', ''), id, g: () => b.build(b.states[0][1]), size: b.size, n: 16, f: 2, grow: 1.7, fx: id === 'overlord' ? (x, ax, ay, k, under) => { if (under) FX.aura(x, ax, ay, k, 1.45); } : fxFor(id, b.states[0][1]) })),
  ];
  const sprites = items.map((it) => ({ ...it, sp: boardSprite(it.g(), it.size, it.n, it.f, ss) }));
  const measures = [];
  const rows = [];
  const trims = sprites.map((s) => trimColor(s.sp));
  for (const mode of [1, 'fit', 3]) {
    const scale = mode === 3 ? 3 : 1;
    const tile = 39 * scale; // a tile on the phone: 39 CSS px, 117 device px
    // 'fit': every boss shrunk to 56 px across its larger side (the brief's 45 to 60 px test); the Grunt stays at game size
    const ks = sprites.map((s, i) => mode === 'fit' && i > 0 ? 56 / Math.max(trims[i].w, trims[i].h) : Math.min(scale === 3 ? 1 : 1 / 3, (tile / 234) * s.grow));
    const gap = tile * 0.5;
    const cellW = sprites.map((s, i) => Math.max(tile * 1.3, (s.sp.W - 0) * ks[i] * 0.62, s.id === 'overlord' ? 2.9 * 234 * ks[i] : 0));
    const W = Math.ceil(cellW.reduce((a, b) => a + b, 0) + gap * (sprites.length + 1));
    const H = Math.ceil(tile * 3.5 + (scale === 3 ? 40 : 14));
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'); x.fillStyle = '#0b1018'; x.fillRect(0, 0, W, H);
    let X = gap;
    sprites.forEach((s, i) => {
      const cx = X + cellW[i] / 2, gy = tile * 2.6;
      // the tile under it, as a faint square (scale reference)
      x.strokeStyle = 'rgba(120,140,160,0.35)'; x.lineWidth = 1; x.strokeRect(Math.round(cx - tile / 2) + 0.5, Math.round(gy - tile / 2) + 0.5, tile, tile);
      drawGameSprite(x, s.sp, cx, gy, ks[i], Math.max(scale === 3 ? 1.9 : 0.63, 0.6), s.fx);
      if (mode === 1) {
        const tr = trims[i];
        measures.push({ name: s.name, widthTiles: +(tr.w / 234).toFixed(2), heightTiles: +(tr.h / 234).toFixed(2), phoneCssW: Math.round(tr.w * ks[i]), phoneCssH: Math.round(tr.h * ks[i]) });
      }
      x.fillStyle = '#9aa7b4'; x.font = `${scale === 3 ? 22 : 8}px sans-serif`; x.textAlign = 'center';
      x.fillText(s.name, cx, H - (scale === 3 ? 12 : 3));
      X += cellW[i] + gap;
    });
    rows.push(c);
  }
  const W = Math.max(...rows.map((r) => r.width)), H = rows.reduce((a, r) => a + r.height, 0) + 8 * rows.length;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); x.fillStyle = '#0b1018'; x.fillRect(0, 0, W, H);
  let Y = 0;
  rows.forEach((r, i) => { if (i) { x.fillStyle = '#1a2230'; x.fillRect(0, Y + 2, W, 2); Y += 8; } x.drawImage(r, 0, Y); Y += r.height; });
  return { url: c.toDataURL('image/png'), row1: rows[0].toDataURL('image/png'), measures };
}

// ---------------------------------------------------------------- the run function

export async function stills(opts = {}) {
  const px = opts.px ?? 1024, ss = opts.ss ?? 2;
  const only = opts.only ? new Set(opts.only) : null;
  const out = { errors: [] };
  const notes = [];
  for (const [id, b] of Object.entries(BOSSES)) {
    if (only && !only.has(id)) continue;
    const t0 = performance.now();
    try {
      const st0 = b.states[0][1];
      if (id === 'overlord') {
        out[`boss-${id}.png`] = frameAll([still(b.build(st0), b.size, px, ss, null)], px)[0];
        out[`boss-${id}-aura.png`] = overlordScene(px, ss);
      } else {
        const list = b.states.map(([, st]) => still(b.build(st), b.size, px, ss, fxFor(id, st)));
        const urls = frameAll(list, px);
        out[`boss-${id}.png`] = urls[0];
        b.states.forEach(([sid], i) => { out[`boss-${id}-${sid}.png`] = urls[i]; });
      }
      notes.push(`${id} ${Math.round(performance.now() - t0)} ms`);
    } catch (e) { out.errors.push(`${id}: ${e && e.stack || e}`); }
    console.log(`  ${id} done`);
  }
  if (!only || only.has('lineup')) {
    try { const l = lineup(ss); out['lineup-bosses.png'] = l.url; out['lineup-bosses-1x.png'] = l.row1; notes.push('measures ' + JSON.stringify(l.measures)); console.log('MEASURES ' + JSON.stringify(l.measures)); }
    catch (e) { out.errors.push(`lineup: ${e && e.stack || e}`); }
  }
  out.result = notes.join('; ');
  console.log('RESULT ' + out.result);
  return out;
}

// ================================================================ BAKE-READY FORM (build round)
//
// The memory rule (ENEMIES_BUILD.md, "Art memory"): 8 facings, one boss decoded at a time, at most about 35 MB
// decoded (atlas w x h x 4). So no boss bakes its states as full frame sets. Each boss is ONE colour atlas that holds
//   (a) the body: its walk, `frames` frames per facing (8 facings, index f * frames + k as bakeunits.js), and
//   (b) overlays: one frame per facing (8), drawn at the SAME anchor as the body frame, on top of it, in list order.
// An overlay is rendered with the body (walk frame 0) and the overlays listed in its `occ` as invisible occluders
// (the kit's markOccluders): wherever those stand in front of it, it has no pixels, so body + overlays drawn in
// order composite like one render. The rim light is computed on the union silhouette, so no seam lines.
// Shadows: one half-size shadow per facing, from the boss in its fullest state (as bakeunits.js: frame 0).
//
// Run (behind the shared lock, niced):
//   flock $L nice -n 15 bun art/rpg/world/bake.ts run /art/rpg/world/next/bosses.js bakeBoss '{"id":"aegis","test":true}' --out <scratch>
// With test: true the keys are boss-<id>.webp, boss-<id>.shadow.webp, boss-<id>.json and phone previews;
// without it the keys are bakeKind's own (public/art/rpg/world/boss-<id>.webp, ...shadow.webp, data), so bake.ts's
// publish() can take the result as it takes bakeKind's (the bake owner decides; this file never writes public/).

const F8 = 8;
/** The lower-right walking facing of an 8-facing kind (facings from east, clockwise). */
export const BOSS_FACING_LOWER_RIGHT = 1;

/**
 * The five bosses in the form today's boss has (units.js BOSS: name, build, frames, stride, size) plus the
 * overlay description. `build(phase)` is the whole boss in its opening state (a plain bakeKind of it would work, at
 * 8 facings, without the states); `body(phase)` is what the body atlas holds; `overlays` are the state pieces.
 * `show` is the renderer's rule for each overlay; `rule` says which overlays to draw for the boss's state.
 */
export const NEXT_BOSSES = {
  leviathan: {
    name: 'Leviathan', size: 1.0, frames: 4, stride: 1.0, facings: F8,
    build: (phase = 0) => leviathan({ phase, layers: 3 }),
    body: (phase = 0) => leviathan({ phase, part: 'body' }),
    full: () => leviathan({ layers: 3 }),
    overlays: [
      { id: 'casing1', build: () => leviathan({ part: 'casing1' }), occ: [], show: 'inner armour layer: drawn while 1 or more layers are left' },
      { id: 'casing2', build: () => leviathan({ part: 'casing2' }), occ: ['casing1'], show: 'middle armour layer: drawn while 2 or more layers are left' },
      { id: 'casing3', build: () => leviathan({ part: 'casing3' }), occ: ['casing1', 'casing2'], show: 'outer armour layer: drawn while all 3 layers are left' },
    ],
    rule: 'draw the body, then casing1..casingN in order, N = armour layers left (3, 2, 1, 0). When a layer is lost, keep drawing its casing for 0.4 s sliding 0.08 tiles down and fading out, with debris (FX_BLAST). The player counts the red rims.',
    preview: [['3 layers', ['casing1', 'casing2', 'casing3']], ['2 layers', ['casing1', 'casing2']], ['1 layer', ['casing1']], ['bare core', []]],
  },
  aegis: {
    name: 'Aegis', size: 0.9, frames: 4, stride: 0.9, facings: F8,
    build: (phase = 0) => aegis({ phase, shield: 'up' }),
    body: (phase = 0) => aegis({ phase, part: 'body' }),
    full: () => aegis({ shield: 'up' }),
    overlays: [
      { id: 'up', build: () => aegis({ shield: 'up', part: 'up' }), occ: [], show: 'shielded: vanes raised, blue emitters, hatch shut; the renderer adds the dome' },
      { id: 'warn', build: () => aegis({ shield: 'warn', part: 'warn' }), occ: [], show: 'the warning before either change (the last 1.5 s of a phase): vanes half-way; the renderer flickers the dome (dashed) and runs the timer arc' },
      { id: 'down', build: () => aegis({ shield: 'down', part: 'down' }), occ: [], show: 'exposed: vanes folded flat and dark, hatch open on the red core; no dome' },
    ],
    rule: 'draw the body and exactly one pose overlay: up while shielded, down while exposed, warn during the last 1.5 s before either change (blink it with up/down at 4 Hz for the first half if wanted).',
    preview: [['shielded', ['up']], ['warning', ['warn']], ['exposed', ['down']]],
  },
  hive: {
    name: 'Hive', size: 0.85, frames: 4, stride: 0.8, facings: F8,
    build: (phase = 0) => hive({ phase, held: 7 }),
    body: (phase = 0) => hive({ phase, part: 'body' }),
    full: () => hive({ held: 7 }),
    overlays: [0, 1, 2, 3, 4, 5, 6].map((i) => ({ id: 'cell' + i, build: () => hive({ part: 'cell' + i }), occ: [], show: `cell ${i}: a Hatchling under a lit rim` })),
    rule: 'cells full = ceil(7 * left / 80) (left = Hatchlings it can still lay); draw the body, then the full cells; the cells empty in the order 4, 3, 5, 2, 6, 1, 0 (stern first, the top cell 0 last), so the full ones are the last `full` entries of that order. At each laying: a short red flash at the stern bay.',
    cellOrder: HIVE_CELL_ORDER,
    preview: [['7 cells', HIVE_CELL_ORDER.map((i) => 'cell' + i)], ['4 cells', HIVE_CELL_ORDER.slice(3).map((i) => 'cell' + i)], ['1 cell', ['cell0']], ['spent', []]],
  },
  overlord: {
    name: 'Overlord', size: 0.85, frames: 1, stride: 1, facings: F8,
    build: () => overlord({}),
    body: () => overlord({ part: 'body' }),
    full: () => overlord({}),
    overlays: [{ id: 'halo', build: () => overlord({ part: 'halo' }), occ: [], show: 'the lit halo ring: drawn while its guard holds (3 or more guards alive, half damage); not drawn when the guard is broken (the body has a dark ring)' }],
    rule: 'draw the body and, while 3 or more of its guard live, the halo overlay; float the whole stack (body + halo + shadow offset) by sin(t * 2) * 0.012 tiles. The renderer draws the aura ring (2.5 tiles) on the ground and the guard lines from the two red arm emitters to each guard.',
    preview: [['guarded', ['halo']], ['guard broken', []]],
  },
  colossus: {
    name: 'Colossus', size: 0.95, frames: 4, stride: 1.0, facings: F8,
    build: (phase = 0) => colossus({ phase, defence: 'armour' }),
    body: (phase = 0) => colossus({ phase, part: 'legs' }),
    full: () => colossus({ defence: 'armour' }),
    overlays: [
      { id: 'plated', build: () => colossus({ defence: 'armour', part: 'upper' }), occ: [], show: '100 to 66 % health: plated upper body' },
      { id: 'shielded', build: () => colossus({ defence: 'shield', part: 'upper' }), occ: [], show: '66 to 33 %: fins up, blue screen in front' },
      { id: 'regenerating', build: () => colossus({ defence: 'regen', part: 'upper' }), occ: [], show: '33 to 0 %: chest open on the green core, repair arms' },
    ],
    rule: 'draw the legs (body atlas, the walk) and exactly one upper overlay by health; bob the upper overlay with the stride: dy = -|sin(pi * walkPhase)| * 0.012 tiles (one step per half cycle). At each threshold a burst (FX_BLAST) and, while regenerating, green rings rising.',
    preview: [['plated', ['plated']], ['shielded', ['shielded']], ['regenerating', ['regenerating']]],
  },
};

/** The rim of bakeunits.js, but edges are found on the union of the sprite and `masks` (alpha arrays of the same grid). */
function rimUnion(sp, ppt, masks, o = { width: 0.009, k: 0.5, color: [255, 176, 150] }) {
  const { W, H, rgba } = sp, Rr = Math.max(1, Math.round(o.width * ppt));
  const a = (x, y) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return 0;
    let v = rgba[(y * W + x) * 4 + 3]; const j = y * W + x;
    for (const m of masks) if (m[j] > v) v = m[j];
    return v;
  };
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (rgba[(y * W + x) * 4 + 3] < 8) continue;
    let e = 0;
    for (let k = 1; k <= Rr; k++) { const w = 1 - (k - 1) / Rr; e = Math.max(e, (1 - a(x, y - k) / 255) * w, (1 - a(x - k, y - k) / 255) * w * 0.7, (1 - a(x + k, y - k) / 255) * w * 0.7); }
    out[y * W + x] = e;
  }
  for (let i = 0; i < W * H; i++) { const e = out[i] * o.k; if (e <= 0) continue; for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.round(rgba[i * 4 + c] + (o.color[c] - rgba[i * 4 + c]) * e); }
  return sp;
}
const alphaOf = (sp) => { const n = sp.W * sp.H, a = new Uint8ClampedArray(n); for (let i = 0; i < n; i++) a[i] = sp.rgba[i * 4 + 3]; return a; };
/** True when the sprite has visible pixels on the window's border (the window clips the model). */
function touchesEdge(sp) {
  const { W, H, rgba } = sp, A = (x, y) => rgba[(y * W + x) * 4 + 3] > 24;
  for (let x = 0; x < W; x++) if (A(x, 0) || A(x, H - 1)) return true;
  for (let y = 0; y < H; y++) if (A(0, y) || A(W - 1, y)) return true;
  return false;
}
/** Free a rendered model's GPU buffers (geometries are per build; materials are shared and cached: kept). */
const dispose = (root) => root.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
const bossWin = (s) => ({ x0: -1.25 * s, z0: -1.95 * s, w: 2.5 * s, h: 2.7 * s });
function posed(g, f) { g.rotation.y = yawForFacing(f, F8); return g; }

/**
 * Bake one boss: body atlas + overlays in ONE colour atlas, a half-size shadow atlas, the data, phone previews.
 * opts: { id, ppt = 234, ss = 2, test = false, facings: [..] (for a quick look only) }.
 */
export async function bakeBoss({ id, ppt = 234, ss = 2, test = false, facings } = {}) {
  const t0 = performance.now();
  const spec = NEXT_BOSSES[id];
  if (!spec) throw new Error('unknown boss ' + id + ' (' + Object.keys(NEXT_BOSSES).join(' ') + ')');
  const s = spec.size, win = bossWin(s), frames = spec.frames;
  const fs = facings ?? [...Array(F8).keys()];
  const shadowSize = Math.min(4096, Math.round(512 * ppt / 78 * Math.max(1, s / 0.35)));
  const opts = { exposure: EXPOSURE, quality: 1, ss, shadowSize, ground: false, glow: { r: 0.016, k: 1.1 } };
  const body = [], shadows = [], ovs = Object.fromEntries(spec.overlays.map((o) => [o.id, []])), errors = [], tops = [];
  let top = 0, radius = 0;
  for (const f of fs) {
    let ft = 0;
    let body0 = null;
    for (let k = 0; k < frames; k++) {
      const root = new THREE.Group(); root.add(posed(spec.body(k / frames), f));
      const sp = rim(render(root, win, ppt, opts), ppt); dispose(root);
      if (k === 0) body0 = alphaOf(sp);
      if (touchesEdge(sp)) errors.push(`${id}: facing ${f} frame ${k} touches the window edge (clipped)`);
      const tr = trimColor(sp);
      if (tr.empty || tr.w < 8 || tr.h < 8) errors.push(`${id}: facing ${f} frame ${k} is empty (${tr.w} x ${tr.h})`);
      body.push(tr); ft = Math.max(ft, tr.ay); radius = Math.max(radius, tr.ax, tr.w - tr.ax);
    }
    // shadow of the fullest state, frame 0 (ss 1: it is stored at half size anyway)
    {
      const root = new THREE.Group(); root.add(posed(spec.full(), f));
      const sp = renderSprite(root, win, ppt, { exposure: EXPOSURE, quality: 1, ss: 1, shadowSize, ground: true }); dispose(root);
      const sh = trimShadow(sp, 0.75); if (sh.empty) errors.push(`${id}: facing ${f} shadow is empty`); shadows.push(sh);
    }
    // overlays, each over the body (frame 0) and its `occ` overlays as occluders
    const alphas = {};
    for (const o of spec.overlays) {
      const root = new THREE.Group();
      root.add(K.markOccluders(posed(spec.body(0), f), true));
      for (const oc of o.occ) root.add(K.markOccluders(posed(spec.overlays.find((x) => x.id === oc).build(), f), true));
      root.add(posed(o.build(), f));
      const sp = render(root, win, ppt, opts); dispose(root);
      alphas[o.id] = alphaOf(sp);
      rimUnion(sp, ppt, [body0, ...o.occ.map((x) => alphas[x])], undefined);
      if (touchesEdge(sp)) errors.push(`${id}: overlay ${o.id} facing ${f} touches the window edge (clipped)`);
      const tr = trimColor(sp);
      ovs[o.id].push(tr);
      if (!tr.empty) { ft = Math.max(ft, tr.ay); radius = Math.max(radius, tr.ax, tr.w - tr.ax); }
    }
    tops.push(Math.round(ft)); top = Math.max(top, ft);
    console.log(`  ${id} facing ${f}: ${Math.round(performance.now() - t0)} ms`);
  }
  const pieces = [...body, ...spec.overlays.flatMap((o) => ovs[o.id])];
  const pc = pack(pieces, 4096), ps = pack(shadows, 4096);
  const nb = body.length;
  const overlayFrames = {};
  let at = nb;
  for (const o of spec.overlays) { overlayFrames[o.id] = pc.frames.slice(at, at + fs.length); at += fs.length; }
  const decoded = pc.canvas.width * pc.canvas.height * 4, decodedShadow = ps.canvas.width * ps.canvas.height * 4;
  if (pc.canvas.width > 4096 || pc.canvas.height > 4096) errors.push(`${id}: atlas ${pc.canvas.width} x ${pc.canvas.height} is over 4096`);
  if (decoded + decodedShadow > 36 * 1024 * 1024) errors.push(`${id}: ${(decoded / 1048576).toFixed(1)} + ${(decodedShadow / 1048576).toFixed(1)} MB decoded is over the budget`);
  const name = 'boss-' + id;
  const data = {
    kind: id, name: spec.name, facings: F8, frames, stride: spec.stride,
    sprites: pc.frames.slice(0, nb), shadow: { scale: 2, frames: ps.frames },
    top: Math.round(top), tops, radius: Math.round(radius * 0.8),
    image: `art/rpg/world/${name}.webp`, shadowImage: `art/rpg/world/${name}.shadow.webp`, ppt,
    atlas: [pc.canvas.width, pc.canvas.height], shadowAtlas: [ps.canvas.width, ps.canvas.height], ss,
    overlays: spec.overlays.map((o, i) => ({ id: o.id, order: i, frames: overlayFrames[o.id], show: o.show })),
    rule: spec.rule, ...(spec.cellOrder ? { cellOrder: spec.cellOrder } : {}),
    decodedBytes: decoded, decodedShadowBytes: decodedShadow,
  };
  const seconds = Math.round((performance.now() - t0) / 100) / 10;
  const summary = `${id}: ${nb} body frames + ${spec.overlays.length} x ${fs.length} overlay frames; atlas ${pc.canvas.width} x ${pc.canvas.height} = ${(decoded / 1048576).toFixed(1)} MB decoded, shadow ${ps.canvas.width} x ${ps.canvas.height} = ${(decodedShadow / 1048576).toFixed(1)} MB; ${seconds} s`;
  console.log(summary);
  const out = { errors, result: summary };
  if (!test) {
    out[`public/art/rpg/world/${name}.webp`] = pc.canvas.toDataURL('image/png');
    out[`public/art/rpg/world/${name}.shadow.webp`] = ps.canvas.toDataURL('image/png');
    out.data = JSON.stringify(data);
    return out;
  }
  out[`${name}.webp`] = pc.canvas.toDataURL('image/png');
  out[`${name}.shadow.webp`] = ps.canvas.toDataURL('image/png');
  out[`${name}.json`] = 'data:application/json;base64,' + btoa(JSON.stringify(data, null, 1));
  const pv = phonePreview(spec, data, pc.canvas, ps.canvas, fs);
  out[`${name}-phone-3x.png`] = pv.x3; out[`${name}-phone-1x.png`] = pv.x1;
  return out;
}

/**
 * What a 390 CSS px wide phone (DPR 3: 1170 device px, a tile 117 px) shows, drawn from the atlas as the game would:
 * k = min(1, 117 / ppt * 1.7), body then overlays at one anchor, a dark outline drawn for the whole stack first.
 * Rows: every state at the lower-right facing; every state at the upper-left facing; the walk (4 frames, facing 3).
 */
function phonePreview(spec, data, atlas, shadowAtlas, fs) {
  const tile = 117, k = Math.min(1, (tile / data.ppt) * 1.7), W = 1170;
  const rowsSpec = [];
  const fLR = fs.includes(1) ? 1 : fs[0], fUL = fs.includes(5) ? 5 : fs[fs.length - 1], fW = fs.includes(3) ? 3 : fs[0];
  rowsSpec.push(spec.preview.map(([label, ids]) => ({ label, ids, f: fLR, kf: 0 })));
  rowsSpec.push(spec.preview.map(([label, ids]) => ({ label, ids, f: fUL, kf: 0 })));
  rowsSpec.push([...Array(data.frames).keys()].map((kf) => ({ label: 'walk ' + kf, ids: spec.preview[0][1], f: fW, kf })));
  const rowH = Math.round(Math.max(tile * 2.9, (data.top + data.radius * 0.25) * k + 70));
  const c = document.createElement('canvas'); c.width = W; c.height = rowH * rowsSpec.length + 40;
  const x = c.getContext('2d'); x.fillStyle = '#0b1018'; x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = 'rgba(120,140,160,0.18)'; x.lineWidth = 1;
  for (let gx = 0; gx <= W; gx += tile) { x.beginPath(); x.moveTo(gx + 0.5, 0); x.lineTo(gx + 0.5, c.height); x.stroke(); }
  for (let gy = 0; gy <= c.height; gy += tile) { x.beginPath(); x.moveTo(0, gy + 0.5); x.lineTo(W, gy + 0.5); x.stroke(); }
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  const fi = (f) => fs.indexOf(f);
  const crop = (fr) => { const o = document.createElement('canvas'); o.width = fr[2]; o.height = fr[3]; o.getContext('2d').drawImage(atlas, fr[0], fr[1], fr[2], fr[3], 0, 0, fr[2], fr[3]); return o; };
  const dark = (cv) => { const o = document.createElement('canvas'); o.width = cv.width; o.height = cv.height; const ox = o.getContext('2d'); ox.drawImage(cv, 0, 0); ox.globalCompositeOperation = 'source-in'; ox.fillStyle = 'rgba(3,5,9,0.92)'; ox.fillRect(0, 0, o.width, o.height); return o; };
  rowsSpec.forEach((row, r) => {
    const n = row.length, cw = W / n;
    row.forEach((cell, i) => {
      const X = cw * (i + 0.5), Y = r * rowH + rowH - 0.42 * tile;
      const j = fi(cell.f);
      const frs = [data.sprites[j * data.frames + cell.kf], ...cell.ids.map((id) => data.overlays.find((o) => o.id === id).frames[j])].filter((fr) => fr[2] > 1);
      const sf = data.shadow.frames[j];
      x.globalAlpha = 1;
      x.drawImage(shadowAtlas, sf[0], sf[1], sf[2], sf[3], X - sf[4] * 2 * k, Y - sf[5] * 2 * k, sf[2] * 2 * k, sf[3] * 2 * k);
      const ow = Math.max(1.2, tile * 0.016);
      const cs = frs.map(crop);
      for (let q = 0; q < frs.length; q++) { const d = dark(cs[q]), fr = frs[q]; for (let a = 0; a < 8; a++) { const t = a / 8 * Math.PI * 2; x.drawImage(d, X - fr[4] * k + Math.cos(t) * ow, Y - fr[5] * k + Math.sin(t) * ow, fr[2] * k, fr[3] * k); } }
      frs.forEach((fr, q) => x.drawImage(cs[q], X - fr[4] * k, Y - fr[5] * k, fr[2] * k, fr[3] * k));
      x.fillStyle = '#9aa7b4'; x.font = '24px sans-serif'; x.textAlign = 'center'; x.fillText(cell.label, X, r * rowH + 26);
    });
  });
  const s1 = document.createElement('canvas'); s1.width = Math.round(c.width / 3); s1.height = Math.round(c.height / 3);
  const sx = s1.getContext('2d'); sx.imageSmoothingEnabled = true; sx.imageSmoothingQuality = 'high'; sx.drawImage(c, 0, 0, s1.width, s1.height);
  return { x3: c.toDataURL('image/png'), x1: s1.toDataURL('image/png') };
}
