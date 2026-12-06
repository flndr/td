// The eight augment modules of the Machine, one per mastery, for each frame. Each is built in chassis
// coordinates (origin at the pad centre) at its own hard point, so all eight can be shown together.
// Role colour (K.ROLE / K.ROLE_PAINT) as paint and light on every module.
import * as K from '../kit/index.js';
import { palette, xcyl, zcyl, zring, xring, piston } from './lib.js';
import { HP } from './chassis.js';
const { THREE } = K;

/**
 * Build a module in chassis coordinates. o: { board (board layout and bold role paint), t (0..1, idle loop time) }.
 */
export function module(frame, m, o = {}) {
  let P = palette(frame);
  // board version: the module's dark parts take a deep shade of its role colour, so it reads as a colour block
  if (o.board && o.bold !== false) { const c = new THREE.Color(K.ROLE_PAINT[m]).multiplyScalar(0.55).getHex(); P = { ...P, dark: K.paint(c, { panels: 0, rough: 0.55 }) }; }
  P = { ...P, board: !!o.board, portrait: !!o.portrait, t: o.t ?? 0 };   // board: the two-module layout (used by board and portrait)
  return BUILD[m](P, frame);
}

/** Masteries whose module aims at its target (16 facings on the board). */
export const TURNING = ['shooter', 'bombard', 'marksman', 'storm'];
/** Masteries whose module has a short idle loop on the board. */
export const ANIMATED = ['treasury', 'rally', 'snare', 'plague'];
/** Board: pivot (hard point) about which a module is enlarged, and the factor. A machine carries at most two. */
const BOARD_GROW = {
  shooter: [[-0.3, 0.5, 0], 2.25], marksman: [[0.3, 0.5, 0], 2.1], bombard: [[-0.24, 0.6, 0.02], 2.4],
  storm: [[0.26, 0.6, -0.07], 2.1], rally: [[-0.02, 0.4, -0.25], 1.6], snare: [[-0.27, 0.055, 0.15], 2.0],
  treasury: [[0.04, 0.055, 0.27], 1.65], plague: [[0.29, 0.055, 0.1], 2.0],
};
/** Portrait: share of the board enlargement used on the full-size chassis of the portrait. */
const PORTRAIT_GROW = 0.42;
/** Board: where the module sits instead of its portrait place (added before enlarging). */
const BOARD_MOVE = { treasury: [0.06, 0, -0.02], plague: [0.01, 0, -0.04] };
/**
 * A module with its parts named: { root, turn (the aiming Group, nose +Z, pivot at its origin; or null), muzzle }.
 * opts: { board (board layout and size), t (idle time) }.
 */
export function moduleParts(frame, m, opts = {}) {
  const g = module(frame, m, { board: !!(opts.board || opts.portrait), bold: !!opts.board, portrait: !!opts.portrait, t: opts.t });
  const root = K.group();
  if (opts.board || opts.portrait) {
    // portrait: the same layout, enlarged less (the chassis stays full size there)
    const [p, kb] = BOARD_GROW[m], k = opts.portrait ? 1 + (kb - 1) * PORTRAIT_GROW : kb, mv = BOARD_MOVE[m] ?? [0, 0, 0];
    g.position.set(...mv);
    const w = K.group(g); w.scale.setScalar(k); w.position.set(p[0] * (1 - k), p[1] * (1 - k), p[2] * (1 - k));
    root.add(w);
  } else root.add(g);
  return { root, turn: g.userData.turn ?? null, muzzle: g.userData.muzzle };
}

const ind = (P) => P.frame === 'industrial', mod = (P) => P.frame === 'modern', fut = (P) => P.frame === 'future';

// ---------------------------------------------------------------- shooter: a fast gun arm (right shoulder)
function shooter(P) {
  const R = 'shooter';
  const g = K.group();
  const [x, y, z] = HP.shoulderR;
  // shoulder clamp and upper arm going out and down to an elbow
  g.add(xcyl(0.06, 0.05, P.role(R), x - 0.02, y, z, 20));
  g.add(xcyl(0.066, 0.012, P.metal, x - 0.045, y, z, 20));
  const ex = x - 0.1, ey = y - 0.02, ez = z + 0.03;
  g.add(K.rod([x - 0.04, y, z], [ex, ey, ez], 0.032, P.dark, 12));
  g.add(K.sphere(0.04, P.metal, ex, ey, ez, 14));
  // the gun, along +z; it turns about the elbow
  const gun = K.group(); gun.position.set(ex, ey - 0.005, ez); g.add(gun);
  g.userData.turn = gun; g.userData.muzzle = K.muzzle(gun, 0, 0, 0.31);
  gun.add(K.box(0.1, 0.09, 0.15, P.role(R), 0.016, 0, -0.045, -0.06));          // receiver
  gun.add(K.box(0.104, 0.018, 0.154, P.metal, 0.005, 0, 0.03, -0.06));
  if (fut(P)) {
    // pulse emitter: a flat ceramic barrel shroud with lit rings
    gun.add(K.barrel(0.04, 0.26, P.bodyP, 24, 0.03));
    for (const zz of [0.06, 0.13, 0.2]) gun.add(K.at(K.barrel(0.043 - zz * 0.05, 0.012, P.lit(R, 2.2), 24), 0, 0, zz));
    gun.add(K.at(K.barrel(0.02, 0.02, P.lit(R, 3), 16), 0, 0, 0.26));
  } else {
    // rotary barrel cluster
    const n = 6, rr = 0.03;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2;
      gun.add(K.at(K.barrel(0.011, 0.3, P.dark, 10), Math.cos(a) * rr, Math.sin(a) * rr, 0));
    }
    for (const zz of [0.02, 0.17, 0.28]) gun.add(K.at(K.barrel(0.046, 0.022, zz === 0.17 ? P.role(R) : P.metal, 18), 0, 0, zz));
  }
  // ammunition: a drum magazine (industrial), a box with a feed belt (modern), a cell (future)
  if (ind(P)) {
    gun.add(xcyl(0.06, 0.07, P.role(R), -0.005, 0.1, -0.08, 24));
    gun.add(xcyl(0.064, 0.01, P.metal, 0.03, 0.1, -0.08, 24));
    gun.add(xcyl(0.064, 0.01, P.metal, -0.04, 0.1, -0.08, 24));
    gun.add(xcyl(0.02, 0.08, P.metal, -0.005, 0.1, -0.08, 12));
  } else if (mod(P)) {
    gun.add(K.box(0.08, 0.08, 0.11, P.role(R), 0.01, 0.0, 0.035, -0.09));
    gun.add(K.at(K.box(0.084, 0.016, 0.03, P.metal2, 0.004), 0, 0.09, -0.09));
  } else {
    gun.add(K.box(0.07, 0.05, 0.12, P.dark, 0.012, 0, 0.035, -0.08));
    gun.add(K.at(K.box(0.074, 0.012, 0.09, P.lit(R, 2), 0.004), 0, 0.07, -0.08));
  }
  gun.add(K.at(K.sphere(0.013, P.lit(R, 2.4), 0, 0, 0, 10), 0.052, 0.0, 0.0));
  return g;
}

// ---------------------------------------------------------------- bombard: a mortar on the back (back right)
function bombard(P) {
  const R = 'bombard';
  const g = K.group();
  const [bx, by, bz] = P.board ? [-0.24, 0.6, 0.04] : [-0.16, 0.6, -0.19];
  // bracket on the back plate and a trunnion yoke
  g.add(K.at(K.box(0.12, 0.05, 0.08, P.dark, 0.01), bx, by - 0.04, bz - 0.02));
  // yoke and tube turn together about a vertical axis through the bracket
  const T = K.group(); T.position.set(bx, by, bz - 0.02); g.add(T);
  g.userData.turn = T;
  if (P.portrait) T.rotation.y = -1.1;   // portrait: lean the tube outward so its side shows, not its mouth
  for (const sx of [-1, 1]) T.add(K.at(K.box(0.018, 0.09, 0.06, P.role(R), 0.006), sx * 0.075, 0, 0));
  T.add(xcyl(0.02, 0.17, P.metal, 0, 0.07, 0, 12));
  // the tube: short and fat, raised forward
  const tube = K.group(); tube.position.set(0, 0.07, 0); tube.rotation.x = P.board ? -1.3 : -0.95; T.add(tube);
  g.userData.muzzle = K.muzzle(tube, 0, 0, 0.17);
  tube.add(K.at(K.barrel(0.062, 0.22, P.role(R), 24, 0.056), 0, 0, -0.06));
  tube.add(K.at(K.barrel(0.07, 0.03, P.metal, 24), 0, 0, 0.14));
  tube.add(K.at(K.barrel(0.068, 0.025, P.metal, 24), 0, 0, -0.04));
  tube.add(K.at(K.barrel(0.044, 0.01, P.black, 20), 0, 0, 0.165));
  tube.add(K.at(K.sphere(0.06, P.dark, 0, 0, -0.06, 16), 0, 0, -0.06));
  if (fut(P)) tube.add(K.at(K.barrel(0.064, 0.01, P.lit(R, 2.2), 24), 0, 0, 0.06));
  if (mod(P)) for (const sx of [-1, 1]) {   // hydraulic recoil buffers along the tube
    tube.add(K.at(K.barrel(0.016, 0.14, P.black, 10), sx * 0.075, 0, -0.06));
    tube.add(K.at(K.barrel(0.009, 0.1, P.rod, 8), sx * 0.075, 0, 0.06));
  }
  if (P.board) return g;
  // ready shells in a rack beside it
  for (let i = 0; i < 3; i++) {
    const sx = bx - 0.1, sz = bz + 0.03 - i * 0.045;
    g.add(K.cyl(0.018, 0.018, 0.07, fut(P) ? P.bodyP : P.metal2, 12, sx, by - 0.08, sz));
    g.add(K.at(K.sphere(0.018, P.lit(R, fut(P) ? 2 : 0.0001), sx, by - 0.01, sz, 10), sx, by - 0.01, sz));
  }
  g.add(K.at(K.box(0.05, 0.03, 0.15, P.dark, 0.006), bx - 0.1, by - 0.1, bz - 0.015));
  return g;
}

// ---------------------------------------------------------------- snare: cryo/tar projector with its tank (right rear)
function snare(P) {
  const R = 'snare';
  const g = K.group();
  if (P.board) {
    // board: an upright tank at the right front corner of the pad with a frost band, the nozzle on top pointing forward
    const tx = -0.27, tz = 0.15, r = 0.075, h = 0.3, pulse = 0.5 + 0.5 * Math.cos(P.t * Math.PI * 2);
    g.add(K.at(K.bcyl(0.09, 0.025, P.dark, 0.008, 20), tx, 0.055, tz));
    g.add(K.at(K.lathe([[0, 0.08], [r, 0.085], [r, 0.08 + h - 0.04], [r * 0.7, 0.08 + h - 0.01], [0, 0.08 + h]], P.role(R), 24), tx, 0, tz));
    g.add(K.at(K.cyl(r + 0.004, r + 0.004, 0.03, K.glow(0xd8f4ff, 0.8 + 1.6 * pulse), 24), tx, 0.2, tz));
    for (const yy of [0.12, 0.3]) { const b = K.torus(r + 0.003, 0.008, P.metal, 24); b.position.set(tx, yy, tz); g.add(b); }
    const nz = K.group(); nz.position.set(tx, 0.08 + h - 0.02, tz + 0.02); g.add(nz);
    nz.add(K.barrel(0.028, 0.05, P.metal, 16));
    nz.add(K.at(K.barrel(0.028, 0.07, P.role(R), 18, 0.045), 0, 0, 0.04));
    nz.add(K.at(K.barrel(0.04, 0.008, P.lit(R, 1.6 + 1.4 * pulse), 18), 0, 0, 0.108));
    g.userData.muzzle = K.muzzle(nz, 0, 0, 0.115);
    return g;
  }
  // a pressure tank lying on cradles along the right edge of the pad, the projector nozzle on its front end
  const tx = -0.32, ty = 0.15, z0 = -0.22, len = 0.3, r = 0.07;
  for (const zz of [z0 + 0.06, z0 + len - 0.06]) g.add(K.at(K.box(0.12, 0.05, 0.035, P.dark, 0.008), tx, 0.055, zz));
  const tank = K.lathe([[0, 0], [r * 0.6, 0.01], [r, 0.04], [r, len - 0.04], [r * 0.6, len - 0.01], [0, len]], P.role(R), 24);
  tank.rotation.x = Math.PI / 2; tank.position.set(tx, ty, z0); g.add(tank);
  for (const zz of [z0 + 0.08, z0 + 0.2]) g.add(zring(r + 0.003, 0.008, P.metal, tx, ty, zz, 24));
  g.add(K.at(K.box(0.012, 0.04, 0.09, K.glow(0xd8f4ff, 1.6), 0.003), tx - r, ty - 0.02, z0 + 0.14));  // frost gauge strip
  g.add(K.cyl(0.016, 0.016, 0.04, P.metal, 10, tx, ty + r - 0.01, z0 + 0.14));
  g.add(K.cyl(0.024, 0.024, 0.012, P.metal, 10, tx, ty + r + 0.03, z0 + 0.14));
  // projector on the front end
  const nz = K.group(); nz.position.set(tx, ty + 0.01, z0 + len - 0.01); g.add(nz);
  nz.add(K.barrel(0.03, 0.06, P.dark, 16));
  nz.add(K.at(K.barrel(0.03, 0.08, P.role(R), 18, 0.048), 0, 0, 0.05));
  nz.add(K.at(K.barrel(0.04, 0.008, P.lit(R, 2.4), 18), 0, 0, 0.128));
  nz.add(K.at(K.barrel(0.052, 0.014, P.metal, 18), 0, 0, 0.122));
  g.userData.muzzle = K.muzzle(nz, 0, 0, 0.135);
  // feed line up to the hip socket
  const [hx, hy] = HP.hipR;
  g.add(K.tube([[tx + 0.04, ty + 0.05, z0 + 0.2], [hx - 0.04, hy - 0.03, 0.02], [hx - 0.03, hy, 0]], 0.012, P.rubber, 12, 8));
  g.add(xcyl(0.045, 0.03, P.role(R), hx - 0.02, hy, 0, 16));
  return g;
}

// ---------------------------------------------------------------- treasury: salvage and fabrication rig (front of the pad)
function treasury(P) {
  const g0 = K.group(), g = K.group(); g0.add(g);
  g.scale.setScalar(1.35); g.position.set(0.02, -0.055 * 0.35, -0.1);
  treasuryParts(P, g);
  g0.userData.muzzle = g.userData.muzzle;
  return g0;
}
function treasuryParts(P, g) {
  const R = 'treasury';
  const cx = -0.06, cz = 0.3, y0 = 0.055;
  // base plate and anvil
  g.add(K.at(K.box(0.24, 0.025, 0.13, P.dark, 0.008), cx, y0, cz));
  g.add(K.at(K.box(0.244, 0.01, 0.134, P.roleP(R), 0.003), cx, y0 + 0.016, cz));
  g.add(K.at(K.box(0.07, 0.04, 0.06, P.metal, 0.008), cx, y0 + 0.025, cz));
  // stamping press: two posts, crosshead, ram
  for (const sx of [-1, 1]) g.add(K.cyl(0.012, 0.012, 0.17, P.rod, 10, cx + sx * 0.055, y0 + 0.025, cz));
  g.add(K.at(K.box(0.15, 0.04, 0.05, P.role(R), 0.01), cx, y0 + 0.19, cz));
  const ram = 0.035 * (0.5 - 0.5 * Math.cos(P.t * Math.PI * 2));   // idle: the ram strokes down and up
  g.add(K.at(K.box(0.04, 0.05, 0.04, P.metal, 0.006), cx, y0 + 0.11 - ram, cz));
  g.add(K.cyl(0.01, 0.01, 0.04 + ram, P.rod, 8, cx, y0 + 0.155 - ram, cz));
  // gear wheel turning the press (industrial) / drive housing (later frames)
  if (ind(P)) {
    const gw = K.group(); gw.position.set(cx + 0.1, y0 + 0.13, cz); gw.rotation.set(0, Math.PI / 2, P.t * Math.PI * 2 / 10); gw.rotation.order = 'YXZ'; g.add(gw);
    const R0 = 0.05;
    gw.add(K.torus(R0 * 0.8, 0.008, P.metal, 24)).children.at(-1).rotation.x = Math.PI / 2;
    for (let i = 0; i < 10; i++) { const t = K.box(0.012, 0.016, 0.014, P.metal, 0.003, 0, R0 * 0.8, 0); const p = K.group(t); p.rotation.z = i / 10 * Math.PI * 2; gw.add(p); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; gw.add(K.rod([0, 0, 0], [Math.cos(a) * R0 * 0.8, Math.sin(a) * R0 * 0.8, 0], 0.005, P.metal)); }
  } else {
    g.add(K.at(K.box(0.05, 0.12, 0.08, P.role(R), 0.01), cx + 0.1, y0 + 0.025, cz));
    g.add(K.at(K.box(0.054, 0.012, 0.084, fut(P) ? P.lit(R, 2) : P.metal2, 0.004), cx + 0.1, y0 + 0.12, cz));
  }
  // salvage: an open bin of scrap behind the press, the raw stuff the rig turns into gold
  const bin = K.group(); bin.position.set(cx + 0.02, y0 + 0.025, cz - 0.085); g.add(bin);
  bin.add(K.box(0.13, 0.05, 0.06, P.dark, 0.006));
  bin.add(K.at(K.box(0.134, 0.012, 0.064, P.roleP(R), 0.003), 0, 0.045, 0));
  const scrap = [P.metal, P.rod, P.dark, P.body2, P.metal2];
  for (let i = 0; i < 9; i++) {
    const r0 = K.rng(31 + i); const w = 0.02 + r0() * 0.025;
    const b = K.box(w, 0.012 + r0() * 0.01, 0.015 + r0() * 0.02, scrap[i % scrap.length], 0.003, -0.05 + i * 0.012, 0.045 + r0() * 0.012, -0.015 + r0() * 0.03);
    b.rotation.set(r0() * 0.9 - 0.45, r0() * 3, r0() * 0.9 - 0.45); bin.add(b);
  }
  // the gold it makes: a stack of ingots and a fresh coin under the ram
  const gold = K.gold();
  const ing = (x, y, z, ry) => { const b = K.profile([[-0.022, 0], [0.022, 0], [0.016, 0.018], [-0.016, 0.018]], 0.05, gold, 0.003); b.position.set(x, y, z); b.rotation.y = ry; g.add(b); };
  const sx0 = cx - 0.13, sz0 = cz - 0.015;
  ing(sx0, y0, sz0 - 0.025, 0); ing(sx0, y0, sz0 + 0.025, 0); ing(sx0 + 0.055, y0, sz0, 0);
  ing(sx0, y0 + 0.018, sz0, Math.PI / 2); ing(sx0 + 0.04, y0 + 0.018, sz0, Math.PI / 2);
  g.add(K.cyl(0.022, 0.022, 0.008, gold, 16, cx, y0 + 0.065, cz));
  g.userData.muzzle = K.muzzle(g, cx, y0 + 0.08, cz);
  g.add(K.at(K.sphere(0.012, P.lit(R, 1.2 + 2 * (P.t < 0.5 ? 1 : 0)), 0, 0, 0, 10), cx - 0.075, y0 + 0.21, cz + 0.026));
  // salvage chute from the body down to the press
  return g;
}

// ---------------------------------------------------------------- marksman: one long barrel with a scope (left shoulder)
function marksman(P) {
  const R = 'marksman';
  const g = K.group();
  const [x, y, z] = HP.shoulderL;
  g.add(xcyl(0.06, 0.05, P.role(R), x + 0.02, y, z, 20));
  g.add(xcyl(0.066, 0.012, P.metal, x + 0.045, y, z, 20));
  const T = K.group(); T.position.set(x + 0.08, y + 0.02, z); g.add(T);
  const rf = K.group(); rf.rotation.x = -0.14; T.add(rf);
  g.userData.turn = T; g.userData.muzzle = K.muzzle(rf, 0, 0, 0.6);
  rf.add(K.box(0.07, 0.08, 0.2, P.role(R), 0.014, 0, -0.04, -0.03));             // receiver
  rf.add(K.box(0.074, 0.014, 0.204, P.metal, 0.004, 0, -0.045, -0.03));
  rf.add(K.at(K.barrel(0.02, 0.5, fut(P) ? P.bodyP : P.dark, 14, 0.016), 0, 0, 0.06));
  rf.add(K.at(K.barrel(0.028, 0.06, P.metal, 14), 0, 0, 0.53));                    // muzzle brake
  rf.add(K.at(K.barrel(0.026, 0.02, P.role(R), 14), 0, 0, 0.2));
  if (fut(P)) for (const zz of [0.3, 0.4]) rf.add(K.at(K.barrel(0.022, 0.01, P.lit(R, 2), 14), 0, 0, zz));
  // scope on top
  const sc = K.group(); sc.position.set(0, 0.07, -0.02); rf.add(sc);
  sc.add(K.barrel(0.022, 0.2, P.dark, 16));
  sc.add(K.at(K.barrel(0.028, 0.03, P.role(R), 16), 0, 0, 0.17));
  sc.add(K.at(K.barrel(0.022, 0.006, P.lit(R, 2.6), 16), 0, 0, 0.198));
  sc.add(K.at(K.barrel(0.026, 0.03, P.metal, 16), 0, 0, -0.01));
  for (const zz of [0.03, 0.12]) rf.add(K.at(K.box(0.016, 0.04, 0.016, P.metal, 0.003), 0, 0.02, zz - 0.02));
  // counterweight behind the shoulder
  rf.add(K.at(K.box(0.06, 0.06, 0.07, P.dark, 0.01), 0, -0.07, -0.16));
  return g;
}

// ---------------------------------------------------------------- rally: command uplink mast (back centre)
function rally(P) {
  const R = 'rally';
  const g = K.group();
  const mx = -0.02, mz = -0.25, y0 = 0.4;
  g.add(K.at(K.box(0.09, 0.08, 0.05, P.dark, 0.01), mx, y0, mz + 0.02));
  if (fut(P)) {
    // a slender spire with floating emitter rings
    g.add(K.taper([[mx, y0, mz], [mx, 0.9, mz], [mx, 1.32, mz]], 0.03, 0.006, P.bodyP, 12, 10));
    for (const [k, [yy, rr]] of [[0.98, 0.06], [1.1, 0.045], [1.2, 0.032]].entries()) { const t = K.torus(rr, 0.007, P.lit(R, Math.floor(P.t * 4) % 3 === k ? 3.4 : 1.2), 32); t.position.set(mx, yy, mz); t.rotation.x = 0.1; g.add(t); }
    g.add(K.at(K.sphere(0.016, P.lit(R, 3), 0, 0, 0, 12), mx, 1.33, mz));
    g.userData.muzzle = K.muzzle(g, mx, 1.1, mz);
    return g;
  }
  g.add(K.cyl(0.016, 0.022, 0.78, P.metal, 12, mx, y0, mz));
  for (const yy of [0.62, 0.86]) g.add(K.cyl(0.026, 0.026, 0.02, P.dark, 12, mx, yy, mz));
  g.userData.muzzle = K.muzzle(g, mx, ind(P) ? 1.18 : 1.18, mz);
  if (ind(P)) {
    // signal lantern with three white lamps and a semaphore arm
    const L = K.group(); L.position.set(mx, 1.12, mz); L.rotation.y = -0.4; g.add(L);
    L.add(K.box(0.11, 0.13, 0.07, P.role(R), 0.012, 0, 0, 0));
    L.add(K.at(K.box(0.12, 0.015, 0.08, P.metal, 0.004), 0, 0.13, 0));
    L.add(K.cyl(0.03, 0.05, 0.03, P.metal, 12, 0, 0.145, 0));
    for (const [k, yy] of [0.03, 0.065, 0.1].entries()) {
      L.add(zcyl(0.02, 0.012, P.lit(R, Math.floor(P.t * 4) % 3 === k ? 3.4 : 0.6), 0, yy, 0.037, 14));
      L.add(zring(0.021, 0.004, P.metal, 0, yy, 0.04, 14));
    }
    const arm = K.group(); arm.position.set(mx, 1.0, mz + 0.03); arm.rotation.set(0, -0.4, 0.55); g.add(arm);
    arm.add(K.box(0.2, 0.035, 0.012, P.role(R), 0.004, -0.1, -0.017, 0));
  } else {
    // dish and a beacon
    const D = K.group(); D.position.set(mx, 1.08, mz); D.rotation.order = 'YXZ'; D.rotation.set(-0.5, -0.5 + P.t * Math.PI * 2, 0); g.add(D);
    const dish = K.lathe([[0, -0.01], [0.04, -0.005], [0.08, 0.015], [0.095, 0.03], [0.09, 0.034], [0.04, 0.012], [0, 0.005]], P.role(R), 28);
    dish.rotation.x = Math.PI / 2; D.add(dish);
    D.add(K.rod([0, 0, 0.0], [0, 0, 0.08], 0.006, P.metal));
    D.add(K.at(K.sphere(0.012, P.dark, 0, 0, 0, 10), 0, 0, 0.08));
    g.add(K.cyl(0.018, 0.018, 0.03, P.lit(R, 2.6), 12, mx, 1.18, mz));
    g.add(K.cyl(0.024, 0.024, 0.01, P.dark, 12, mx, 1.21, mz));
  }
  return g;
}

// ---------------------------------------------------------------- plague: chemical sprayer with vats (left front of the pad)
function plague(P) {
  const R = 'plague';
  const g = K.group();
  const vx = 0.28, vz = 0.14, y0 = 0.055;
  g.add(K.at(K.box(0.13, 0.025, 0.2, P.dark, 0.008), vx, y0, vz));
  const liquid = K.glow(0x7fd02a, 0.9 + 0.8 * (0.5 + 0.5 * Math.cos(P.t * Math.PI * 2)));
  for (const [dz, h] of [[-0.05, 0.2], [0.055, 0.16]]) {
    const z = vz + dz;
    g.add(K.cyl(0.042, 0.042, h, fut(P) ? P.glass : K.glass(0x6c8a56), 18, vx, y0 + 0.025, z));
    g.add(K.cyl(0.036, 0.036, h * 0.72, liquid, 16, vx, y0 + 0.03, z));
    g.add(K.cyl(0.046, 0.046, 0.022, P.role(R), 18, vx, y0 + 0.02, z));
    g.add(K.cyl(0.046, 0.04, 0.03, P.role(R), 18, vx, y0 + 0.02 + h, z));
    if (!fut(P)) for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; g.add(K.rod([vx + Math.cos(a) * 0.044, y0 + 0.03, z + Math.sin(a) * 0.044], [vx + Math.cos(a) * 0.044, y0 + h + 0.03, z + Math.sin(a) * 0.044], 0.005, P.metal, 6)); }
  }
  // sprayer: a gooseneck pipe up from the vats and a fan nozzle pointing forward
  const top = [vx, y0 + 0.25, vz - 0.05];
  g.add(K.tube([[vx, y0 + 0.23, vz - 0.05], [vx + 0.01, y0 + 0.3, vz - 0.02], [vx + 0.01, y0 + 0.3, vz + 0.06], [vx + 0.01, y0 + 0.26, vz + 0.12]], 0.013, P.metal2, 16, 8));
  const nz = K.group(); nz.position.set(vx + 0.01, y0 + 0.255, vz + 0.12); nz.rotation.x = 0.35; g.add(nz);
  const fan = K.profile([[0, -0.015], [0.06, -0.008], [0.06, 0.008], [0, 0.015]], 0.03, P.role(R), 0.004); nz.add(fan); fan.scale.set(2.2, 1, 1);
  nz.add(K.at(K.box(0.06, 0.008, 0.008, P.lit(R, 2.2), 0.002), 0, -0.004, 0.06));
  g.userData.muzzle = K.muzzle(nz, 0, 0, 0.065);
  g.add(K.tube([[vx - 0.04, y0 + 0.1, vz + 0.05], [vx - 0.09, y0 + 0.16, vz], [HP.hipL[0] + 0.02, HP.hipL[1], 0.03]], 0.01, P.rubber, 12, 6));
  return g;
}

// ---------------------------------------------------------------- storm: caged spark gap on insulators (back left)
function storm(P) {
  const R = 'storm';
  const g = K.group();
  const sx = 0.26, sy = 0.6, sz = -0.07;
  g.add(K.at(K.box(0.15, 0.04, 0.1, P.role(R), 0.01), sx, sy - 0.02, sz));
  // the insulators, prongs and arcs turn together (about the vertical axis through the gap)
  const T = K.group(); T.position.set(sx, 0, sz); g.add(T);
  g.userData.turn = T; g.userData.muzzle = K.muzzle(T, 0, sy + (fut(P) ? 0.3 : 0.24), 0);
  const ins = fut(P) ? P.bodyP : K.ceramic(0xcfc6b2);
  const post = (x) => {
    const p = K.group(); p.position.set(x, sy + 0.02, 0);
    for (let i = 0; i < 4; i++) { p.add(K.cyl(0.024, 0.024, 0.012, ins, 14, 0, i * 0.03, 0)); p.add(K.cyl(0.012, 0.012, 0.03, ins, 10, 0, i * 0.03, 0)); }
    return p;
  };
  // two posts; on each a prong bent outward: the spark jumps across the narrow gap at the bottom of the V
  const prong = fut(P) ? P.metal2 : K.copper();
  for (const d of [-1, 1]) {
    const px = d * 0.04;
    T.add(post(px));
    if (!fut(P)) {
      T.add(K.taper([[px, sy + 0.13, 0], [px - d * 0.025, sy + 0.17, 0], [px + d * 0.01, sy + 0.27, 0], [px + d * 0.08, sy + 0.39, 0]], 0.018, 0.009, prong, 16, 8));
      T.add(K.at(K.sphere(0.012, prong, 0, 0, 0, 8), px + d * 0.08, sy + 0.39, 0));
    }
  }
  const arc = K.glow(0xc9a8ff, 3.2);
  T.add(K.tube([[-0.03, sy + 0.16, 0], [-0.008, sy + 0.175, 0.004], [0.006, sy + 0.165, 0], [0.03, sy + 0.18, 0]], 0.008, arc, 12, 5));
  T.add(K.tube([[-0.045, sy + 0.23, 0], [-0.01, sy + 0.245, 0], [0.015, sy + 0.232, 0], [0.05, sy + 0.25, 0]], 0.007, arc, 12, 5));
  T.add(K.at(K.sphere(0.022, K.glow(0xe6d8ff, 3.2), 0, 0, 0, 12), 0, sy + 0.165, 0));
  T.add(K.at(K.sphere(0.034, K.surface('plain', 0xb38cff, { emissive: 0xb38cff, emissiveIntensity: 1.2, grime: 0, edge: 0 }), 0, 0, 0, 12), 0, sy + 0.165, 0));
  if (fut(P)) {
    // no cage: two tall forked blades in violet composite with lit tips, the arc between them
    for (const d of [-1, 1]) {
      T.add(K.taper([[d * 0.03, sy + 0.12, 0], [d * 0.07, sy + 0.25, 0], [d * 0.13, sy + 0.38, 0]], 0.022, 0.01, P.roleP(R), 16, 8));
      T.add(K.at(K.sphere(0.016, P.lit(R, 3), 0, 0, 0, 10), d * 0.13, sy + 0.385, 0));
    }
    T.add(K.tube([[-0.06, sy + 0.28, 0], [-0.02, sy + 0.3, 0.005], [0.02, sy + 0.285, 0], [0.07, sy + 0.31, 0]], 0.007, arc, 12, 5));
    return g;
  }
  // cage (static): four bars and two rings around the gap
  const cage = P.role(R);
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; g.add(K.box(0.022, 0.2, 0.022, cage, 0.006, sx + Math.cos(a) * 0.1, sy, sz + Math.sin(a) * 0.075)); }
  for (const yy of [sy + 0.01, sy + 0.19]) { const t = K.torus(0.105, 0.014, cage, 24); t.scale.set(1, 1, 0.75); t.position.set(sx, yy, sz); g.add(t); }
  g.add(K.at(K.sphere(0.012, P.lit(R, 2.6), 0, 0, 0, 10), sx + 0.08, sy + 0.01, sz + 0.05));
  return g;
}

const BUILD = { shooter, bombard, snare, treasury, marksman, rally, plague, storm };
