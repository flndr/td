// Character rigs for units. Nose = +Z, y up, tiles. Infantry stand about 0.37 tile tall in the world,
// which reads as about a third of a tile on the board. All builders take a walk phase in [0, 1):
// the baker calls them with phase = frame / frames (4 frames): 0 and 0.5 are passing poses (one knee
// lifted), 0.25 and 0.75 contact poses (legs apart). Keep silhouettes chunky: thin parts vanish at 30 px.
import { THREE, TEAM, TEAM_DARK } from './core.js';
import { box, group, sphere, cyl, rod, dome } from './shapes.js';
import { paint, cloth, surface } from './materials.js';

const SKIN = 0xc89a74;

/**
 * Humanoid. o:
 *  phase, bulk (width, 1), height (scale, 1), stride (leg swing, 0.5)
 *  mats: { skin, top, bottom, boots, gear, arms } materials (defaults: red-team uniform)
 *  headgear: 'helmet' | 'cap' | 'hood' | 'band' | 'none' | (headGroup, mats) => void
 *  pose: 'carry' (weapon across the chest), 'swing' (free arms), 'aim' (weapon forward at the shoulder),
 *        'shield' (left forearm forward), 'raise' (right hand high, e.g. a pole or banner), 'cast' (both arms raised)
 *  pack: true for a backpack / bedroll
 * Returns { g, body, head, handL, handR, armL, armR }: attach weapons to handR / handL (they move with the arms).
 */
export function humanoid(o = {}) {
  const ph = o.phase ?? 0, bulk = o.bulk ?? 1, st = o.stride ?? 0.5;
  const M = {
    skin: surface('plain', SKIN, { rough: 0.7, grime: 0.15, edge: 0.6, wear: 0 }),
    top: paint(TEAM, { panels: 0, rough: 0.8, wear: 0.05, metal: 0, spec: 0.3 }),
    bottom: paint(TEAM_DARK, { panels: 0, rough: 0.85, wear: 0.05, metal: 0, spec: 0.3 }),
    boots: surface('plain', 0x1f1d1b, { rough: 0.7, grime: 0.3 }),
    gear: cloth(0x3d3a30, { side: THREE.FrontSide }),
    ...(o.mats || {}),
  };
  M.arms = M.arms ?? M.top;
  const g = group(); g.scale.setScalar(o.height ?? 1);
  const s = Math.sin(ph * Math.PI * 2), c = Math.cos(ph * Math.PI * 2);
  const hipY = 0.15, legL = 0.15;
  // legs: swing about the hip, the passing leg lifts its foot
  const legs = [];
  for (const side of [-1, 1]) {
    const leg = group(); leg.position.set(side * 0.032 * bulk, hipY, 0);
    const swing = side * s * st;
    const lift = Math.max(0, side * c) * 0.5;
    leg.rotation.x = swing - lift * 0.35;
    g.add(leg);
    const thigh = box(0.048 * bulk, legL * 0.55, 0.054 * bulk, M.bottom, 0.012, 0, -legL * 0.55, 0); leg.add(thigh);
    const knee = group(); knee.position.set(0, -legL * 0.5, 0); knee.rotation.x = lift * 0.9; leg.add(knee);
    knee.add(box(0.044 * bulk, legL * 0.52, 0.05 * bulk, M.bottom, 0.011, 0, -legL * 0.52, 0));
    knee.add(box(0.05 * bulk, 0.032, 0.072 * bulk, M.boots, 0.01, 0, -legL * 0.52 - 0.006, 0.01));
    legs.push(leg);
  }
  const bob = Math.abs(c) * 0.008;
  const body = group(); body.position.y = hipY + bob; body.rotation.x = o.lean ?? 0.06; g.add(body);
  body.add(box(0.118 * bulk, 0.13, 0.078 * bulk, M.top, 0.024, 0, -0.005, 0));
  body.add(box(0.122 * bulk, 0.024, 0.082 * bulk, M.gear, 0.008, 0, 0.0, 0)); // belt
  if (o.pack) body.add(box(0.085 * bulk, 0.095, 0.046, M.gear, 0.014, 0, 0.022, -0.058 * bulk));
  const head = group(); head.position.set(0, 0.168, 0.004); body.add(head);
  head.add(sphere(0.035, M.skin, 0, 0, 0, 14));
  const hg = o.headgear ?? 'helmet';
  if (typeof hg === 'function') hg(head, M);
  else if (hg === 'helmet') {
    const hmat = M.helmet ?? paint(TEAM, { panels: 0, rough: 0.6, metal: 0, spec: 0.4 });
    const hm = dome(0.045, hmat, 16, 0.55); hm.position.y = 0.002; head.add(hm);
    head.add(cyl(0.048, 0.048, 0.008, hmat, 16, 0, 0.0, 0));
  } else if (hg === 'cap') {
    head.add(cyl(0.037, 0.039, 0.03, M.cap ?? M.top, 14, 0, 0.012, 0));
    head.add(box(0.05, 0.008, 0.04, M.cap ?? M.top, 0.003, 0, 0.014, 0.03));
  } else if (hg === 'hood') {
    const hd = dome(0.043, M.hood ?? M.gear, 14, 0.62); hd.position.set(0, -0.004, -0.004); head.add(hd);
  } else if (hg === 'band') {
    head.add(cyl(0.037, 0.037, 0.012, M.band ?? M.gear, 14, 0, 0.008, 0));
  }
  // arms: shoulder pivots; poses
  const pose = o.pose ?? 'carry';
  const arms = [];
  const hands = [];
  for (const side of [-1, 1]) {
    const arm = group(); arm.position.set(side * 0.074 * bulk, 0.11, 0);
    let rx = -side * s * 0.45, rz = 0;
    if (pose === 'carry') { rx = -0.95 + side * 0.12; rz = -side * 0.4; }
    if (pose === 'aim') { rx = -1.45; rz = -side * (side > 0 ? 0.15 : 0.55); }
    if (pose === 'shield' && side === -1) { rx = -1.25; rz = 0.2; }
    if (pose === 'shield' && side === 1) { rx = -0.6; rz = -0.25; }
    if (pose === 'raise' && side === 1) { rx = -2.6; rz = -0.15; }
    if (pose === 'cast') { rx = -2.4; rz = -side * 0.35; }
    arm.rotation.set(rx, 0, rz);
    body.add(arm);
    arm.add(box(0.036 * bulk, 0.112, 0.04 * bulk, M.arms, 0.012, 0, -0.108, 0));
    const hand = group(); hand.position.set(0, -0.112, 0); arm.add(hand);
    hand.add(sphere(0.018, M.skin, 0, 0, 0, 10));
    arms.push(arm); hands.push(hand);
  }
  return { g, body, head, armL: arms[0], armR: arms[1], handL: hands[0], handR: hands[1], legs, M };
}

/**
 * Quadruped (dogs, wolves, boars, horses, elephants, mammoths). o:
 *  phase, length (body length, 0.3), height (shoulder height, 0.2), girth (body radius, 0.08),
 *  legR (leg radius), bodyMat, legMat, footMat,
 *  head: (headGroup, o) => void — build the head at the front; neck: [dy, dz] offset of the head pivot
 * Diagonal gait: front-left with back-right. Returns { g, body, head, legs }.
 */
export function quadruped(o = {}) {
  const ph = o.phase ?? 0, L = o.length ?? 0.3, Hs = o.height ?? 0.2, R = o.girth ?? 0.08, lr = o.legR ?? R * 0.32;
  const bm = o.bodyMat ?? paint(TEAM, { panels: 0 }), lm = o.legMat ?? bm, fm = o.footMat ?? lm;
  const g = group();
  const s = Math.sin(ph * Math.PI * 2), c = Math.cos(ph * Math.PI * 2);
  const bob = Math.abs(c) * Hs * 0.03;
  const body = group(); body.position.y = Hs + bob; g.add(body);
  const torso = sphere(1, bm, 0, 0, 0, 18); torso.scale.set(R, R * 0.95, L / 2); body.add(torso);
  const legs = [];
  for (const [fx, fz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const pair = fx * fz; // diagonal pairs share a phase
    const leg = group(); leg.position.set(fx * R * 0.62, -R * 0.2, fz * L * 0.34); body.add(leg);
    leg.rotation.x = pair * s * 0.45 - Math.max(0, pair * c) * 0.2;
    const up = Hs - R * 0.2 - 0.0;
    leg.add(cyl(lr * 1.1, lr, up * 0.55, lm, 10, 0, -up * 0.55, 0));
    const knee = group(); knee.position.y = -up * 0.52; knee.rotation.x = Math.max(0, pair * c) * 0.6 * (fz > 0 ? -1 : 1); leg.add(knee);
    knee.add(cyl(lr, lr * 0.9, up * 0.5, lm, 10, 0, -up * 0.5, 0));
    knee.add(cyl(lr * 1.05, lr * 1.15, up * 0.08, fm, 10, 0, -up * 0.5 - 0.004, 0));
    legs.push(leg);
  }
  const head = group(); head.position.set(0, (o.neck?.[0] ?? R * 0.5), L / 2 + (o.neck?.[1] ?? R * 0.3)); body.add(head);
  if (o.head) o.head(head, o); else { const h = sphere(1, bm, 0, 0, R * 0.5, 14); h.scale.set(R * 0.55, R * 0.55, R * 0.8); head.add(h); }
  if (o.tail !== false) body.add(rod([0, R * 0.3, -L / 2], [0, -R * 0.4, -L / 2 - R * 0.6], Math.max(0.006, lr * 0.4), bm, 6));
  return { g, body, head, legs };
}

export { SKIN };
