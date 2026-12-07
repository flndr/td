// Cannon: heavy explosive shells, slow, with a blast. Four heads: the plain head and the three specializations
// (PATHS ids, src/rpg/contract.ts):
//   plain    one thick stepped barrel with a massive bolted breech sleeve, twin recoil cylinders over the barrel,
//            a heavy bolted muzzle ring with a glowing orange bore rim and a round breech cap behind the housing
//   heavy    Heavy Artillery: an enormous fat howitzer barrel (the biggest bore in the game), giant recoil pistons
//            on both sides, a huge breech block out the back and a shell hoist carrying three big shells
//   cluster  Cluster Cannon: a revolving shell drum before the mantlet, a short barrel ending in a wide flared
//            octagonal muzzle with seven chambers, and racks of orange-capped bomblet canisters on both sides
//   siege    Siege Cannon: a very long reinforced barrel with bands, a strut collar braced back to the housing,
//            a heavy counterweight at the rear and a wide stereo rangefinder across the roof
// Built on the Gunner's shared parts (yoke, housing, mantlet, cable): the same family, a different weapon.
// Each build() returns { head, muzzles, hp }: head = Group with its origin at the base's pivot, nose +Z.
import * as R from '../kit.js';
import { yoke, housing, mantlet, cable } from './gunner.js';
const { K, THREE } = R;

/** Model scale of the Cannon's heads (applied by tower.js to the head and its hardware together). */
export const SCALE = 1.25;

// ---------------------------------------------------------------- parts this weapon needs (not in the kit)

/**
 * Turned profile along +Z: pts [[r, z], ...] revolved about the z axis through (x, y). Every profile segment is
 * its own surface, so steps and chamfers stay crisp (machined edges) while the round stays smooth. A profile
 * that runs out along the outside, over the lip and back in along the bore gives a hollow muzzle.
 */
function turned(pts, mat, x = 0, y = 0, seg = 32) {
  const g = K.group();
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (a[0] === b[0] && a[1] === b[1]) continue;
    const geo = new THREE.LatheGeometry([new THREE.Vector2(Math.max(1e-4, a[0]), a[1]), new THREE.Vector2(Math.max(1e-4, b[0]), b[1])], seg);
    geo.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, 0);
    g.add(m);
  }
  return g;
}
/** Hex bolts on a face at radius r0 around the z axis, at z, facing +Z (or -Z with back). */
function ringBolts(r0, z, n, y, x = 0, r = 0.0065, back = false, phase = 0.5) {
  const g = K.group();
  for (let i = 0; i < n; i++) { const a = (i + phase) / n * Math.PI * 2; g.add(R.onFace(R.bolt(r), [x + Math.cos(a) * r0, y + Math.sin(a) * r0, z], [0, 0, back ? -1 : 1])); }
  return g;
}
/** Bolts on the outside of a ring (facing outward), n around, at z. */
function rimBolts(r0, z, n, y, x = 0, r = 0.0055) {
  const g = K.group();
  for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2; g.add(R.onFace(R.bolt(r), [x + Math.cos(a) * r0, y + Math.sin(a) * r0, z], [Math.cos(a), Math.sin(a), 0])); }
  return g;
}
/** A glowing ring set into a dark groove around the z axis (a light band on a barrel). */
function litBand(r, z, l, color, x = 0, y = 0) {
  const M = R.mats();
  const g = K.group(R.zRing(r + 0.004, l + 0.012, z - 0.006, M.black, x, y, 32, 0.002));
  const b = R.zRing(r + 0.007, l, z, R.lit(color, color === 'orange' ? 3 : 2.8), x, y, 32, 0.002);
  b.userData.noShadow = true;
  g.add(b);
  return g;
}
/** A hydraulic recoil cylinder from a to b: dark sleeve with bands on the a side, bright rod, bolted end blocks. */
function recoilCylinder(a, b, r) {
  const M = R.mats();
  const m = a.map((v, i) => v + (b[i] - v) * 0.62);
  const g = K.group(K.rod(a, m, r, M.dark, 16), K.rod(m, b, r * 0.52, M.steelLight, 12));
  for (const t of [0.15, 0.5]) { const p = a.map((v, i) => v + (m[i] - v) * t), q = a.map((v, i) => v + (m[i] - v) * (t + 0.09)); g.add(K.rod(p, q, r * 1.16, M.steel, 16)); }
  g.add(R.cbox(r * 2.7, r * 2.7, r * 2.4, M.plate2, { c: r * 0.7, b: 0.004 }, a[0], a[1] - r * 1.35, a[2]));
  g.add(R.cbox(r * 2.3, r * 2.3, r * 2.2, M.plate2, { c: r * 0.6, b: 0.004 }, b[0], b[1] - r * 1.15, b[2]));
  return g;
}
/** A big shell along +Z (base at z = 0): steel case, orange driving band, pointed ogive nose. */
function shell(r, len) {
  const M = R.mats();
  const g = turned([[0, 0], [r * 0.92, 0], [r, r * 0.12], [r, len * 0.58], [r * 0.93, len * 0.7], [r * 0.62, len * 0.86], [r * 0.18, len * 0.98], [0, len]], M.steelLight, 0, 0, 20);
  g.add(turned([[r * 0.995, len * 0.58], [r * 0.93, len * 0.7], [r * 0.62, len * 0.86], [r * 0.18, len * 0.98], [0, len + 0.0005]], M.plateDark, 0, 0, 20));
  const b = R.zRing(r * 1.04, len * 0.07, len * 0.12, R.lit('orange', 2.8), 0, 0, 20, 0.002); b.userData.noShadow = true; g.add(b);
  return g;
}
/** A raised flat plate on top of a round sleeve carrying a light strip along z (strips need a flat seat). */
function sleeveSpine(y, z0, z1, w, color) {
  const M = R.mats();
  const g = K.group(R.cbox(w, 0.022, z1 - z0, M.plate, { c: 0.008, b: 0.005 }, 0, y - 0.006, (z0 + z1) / 2));
  const s = R.strip((z1 - z0) * 0.62, 0.012, color, { vertical: true, depth: 0.009 });
  R.onFace(s, [0, y + 0.0165, (z0 + z1) / 2], [0, 1, 0]); g.add(s);
  g.add(R.bolts([0, y + 0.017, z0 + 0.012], [0, y + 0.017, z0 + 0.012], 1, [0, 1, 0], 0.005));
  g.add(R.bolts([0, y + 0.017, z1 - 0.012], [0, y + 0.017, z1 - 0.012], 1, [0, 1, 0], 0.005));
  return g;
}
/** Breech cap on the back of a housing: a bolted round plate with a hub (facing -Z at z). */
function breechCap(r, y, z) {
  const M = R.mats();
  const g = K.group();
  g.add(turned([[0, z - 0.05], [r - 0.012, z - 0.05], [r, z - 0.038], [r, z]], M.plate2, 0, y, 12));
  g.add(turned([[0, z - 0.066], [r * 0.58, z - 0.066], [r * 0.62, z - 0.058], [r * 0.62, z - 0.05]], M.steel, 0, y, 24));
  g.add(turned([[0, z - 0.078], [r * 0.24, z - 0.078], [r * 0.24, z - 0.066]], M.dark, 0, y, 6));
  g.add(ringBolts(r * 0.8, z - 0.05, 8, y, 0, 0.007, true));
  return g;
}

/** Octagonal armoured jacket around a barrel (z0 to z0 + l), circumradius r: bolted facets, dark end bands, light
 *  strips on the facets listed in o.strips (0 = top, 2 = right, 4 = bottom, 6 = left), bolts on o.bolts. */
function jacket(r, z0, l, y, o = {}) {
  const M = R.mats();
  const g = K.group();
  const d = R.drum(r, l, o.mat ?? M.plate2, 8, 0.014); d.rotation.set(Math.PI / 2, 0, Math.PI / 8); d.position.set(0, y, z0); g.add(d);
  for (const z of [z0 - 0.004, z0 + l - 0.018]) { const e = R.drum(r + 0.008, 0.022, M.dark, 8, 0.005); e.rotation.set(Math.PI / 2, 0, Math.PI / 8); e.position.set(0, y, z); g.add(e); }
  const ap = r * Math.cos(Math.PI / 8);
  const strips = o.strips ?? [1, 7], bolts = o.bolts ?? [2, 3, 5, 6], col = o.color ?? 'orange';
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4, n = [Math.sin(a), Math.cos(a), 0], p = (t) => [n[0] * (ap + 0.001), y + n[1] * (ap + 0.001), z0 + l * t];
    if (strips.includes(k)) { const s = R.strip((l - 0.05) * 0.7, 0.012, col, { depth: 0.008 }); R.onFace(s, p(0.5), n); g.add(s); }
    if (bolts.includes(k)) g.add(R.bolts(p(0.16), p(0.84), Math.max(2, Math.round(l / 0.06)), n, 0.0055));
  }
  return g;
}

// ---------------------------------------------------------------- heads

function plain() {
  const M = R.mats();
  const head = K.group(yoke());
  const H = housing({ w: 0.3, h: 0.24, d: 0.38, z: -0.08, y0: 0.05, cheek: 0.06 });
  head.add(H.g);
  const gy = 0.18;
  head.add(mantlet(H.zf - 0.02, gy, 0.29, 0.22, 0.09));
  // the barrel: a long octagonal armoured breech jacket, a thick tube, a heavy bolted muzzle swell
  const zj = H.zf + 0.03, zs = H.zf + 0.25, zm = 0.54, z1 = 0.65, rj = 0.135, rt = 0.076;
  head.add(jacket(rj, zj, zs - zj, gy, { strips: [2, 6], bolts: [1, 3, 5, 7] }));
  head.add(sleeveSpine(gy + rj * Math.cos(Math.PI / 8), zj + 0.03, zs - 0.03, 0.06, 'cyan'));
  head.add(turned([[0, zs - 0.01], [rt + 0.02, zs - 0.01], [rt + 0.02, zs + 0.012], [rt + 0.006, zs + 0.02], [rt, zs + 0.03], [rt * 0.94, zm - 0.012], [0, zm - 0.012]], M.steel, 0, gy));
  // twin recoil cylinders on the jacket's shoulders, their rods clamped to a bolted ring on the tube
  const zc = zs + 0.07;
  for (const sx of [-1, 1]) head.add(recoilCylinder([sx * 0.064, gy + 0.128, zj + 0.03], [sx * 0.062, gy + 0.112, zc + 0.012], 0.021));
  head.add(R.zRing(rt + 0.018, 0.034, zc - 0.005, M.dark, 0, gy, 32, 0.007));
  head.add(rimBolts(rt + 0.018, zc + 0.012, 10, gy));
  head.add(R.cbox(0.17, 0.034, 0.036, M.plate2, { c: 0.01, b: 0.005 }, 0, gy + 0.084, zc + 0.012));
  head.add(litBand(rt * 0.97, zc + 0.08, 0.012, 'orange', 0, gy));
  // muzzle: a bolted swell with a deep bore and a glowing orange rim inside the lip
  const rmu = 0.104, rb = 0.056;
  head.add(turned([[rt * 0.9, zm - 0.03], [rmu - 0.008, zm - 0.012], [rmu, zm], [rmu, z1 - 0.018], [rmu - 0.012, z1], [rb + 0.012, z1], [rb, z1 - 0.012], [rb, z1 - 0.1], [0, z1 - 0.1]], M.plateDark, 0, gy, 16));
  head.add(R.zRing(rmu + 0.008, 0.024, zm + 0.02, M.dark, 0, gy, 32, 0.006));
  head.add(rimBolts(rmu + 0.008, zm + 0.032, 8, gy));
  head.add(ringBolts((rmu + rb) / 2 + 0.006, z1 + 0.001, 8, gy, 0, 0.0058));
  { const rim = R.zRing(rb + 0.002, 0.012, z1 - 0.026, R.lit('orange', 3.4), 0, gy, 32, 0.002); rim.userData.noShadow = true; head.add(rim); }
  head.add(R.boreCap(rb, z1 - 0.1));
  // breech cap out of the housing's back
  head.add(breechCap(0.1, 0.16, H.zb - 0.02));
  const muzzles = [R.muzzle(head, 0, gy, z1 + 0.01)];
  const hp = R.hardPoints({
    top: [[-0.07, H.yt + 0.04, -0.15], [0.07, H.yt + 0.04, -0.15]], roofY: H.yt + 0.04,
    sides: [{ p: [-H.w / 2 - 0.005, 0.17, -0.08], n: [-1, 0, 0] }, { p: [H.w / 2 + 0.005, 0.17, -0.08], n: [1, 0, 0] }],
    barrels: [{ x: 0, y: gy, z0: zc + 0.04, z1: zm - 0.01, r: rt }],
    back: [0, 0.16, H.zb - 0.08],
  });
  return { head, muzzles, hp };
}

function heavy() {
  const M = R.mats();
  const head = K.group(yoke());
  const H = housing({ w: 0.36, h: 0.26, d: 0.42, z: -0.1, y0: 0.05, cheek: 0.065 });
  head.add(H.g);
  const gy = 0.215;
  head.add(mantlet(H.zf - 0.02, gy, 0.38, 0.29, 0.13));
  // the howitzer: a huge ribbed cradle sleeve, a fat short tube and an enormous muzzle ring
  const z0 = H.zf + 0.07, zs = z0 + 0.2, zm = 0.56, z1 = 0.67, rs = 0.148, rt = 0.124;
  head.add(turned([[0, z0], [rs - 0.014, z0], [rs, z0 + 0.014], [rs, zs - 0.016], [rs - 0.016, zs], [rt + 0.006, zs + 0.012], [rt, zs + 0.03], [rt * 0.96, zm - 0.012], [0, zm - 0.012]], M.steel, 0, gy, 40));
  for (const z of [z0 + 0.014, z0 + 0.074, zs - 0.05]) { head.add(R.zRing(rs + 0.013, 0.034, z, M.dark, 0, gy, 40, 0.008)); head.add(rimBolts(rs + 0.013, z + 0.017, 12, gy, 0, 0.0062)); }
  head.add(litBand(rs, z0 + 0.124, 0.016, 'orange', 0, gy));
  head.add(sleeveSpine(gy + rs + 0.004, z0 + 0.05, zs - 0.06, 0.07, 'cyan'));
  head.add(R.zRing(rt + 0.012, 0.028, zs + 0.09, M.steelLight, 0, gy, 40, 0.006));
  const rmu = 0.16, rb = 0.094;
  head.add(turned([[rt * 0.94, zm - 0.034], [rmu - 0.01, zm - 0.012], [rmu, zm], [rmu, z1 - 0.022], [rmu - 0.014, z1], [rb + 0.016, z1], [rb, z1 - 0.016], [rb, z1 - 0.13], [0, z1 - 0.13]], M.plateDark, 0, gy, 16));
  head.add(R.zRing(rmu + 0.01, 0.03, zm + 0.024, M.dark, 0, gy, 40, 0.007));
  head.add(rimBolts(rmu + 0.01, zm + 0.039, 12, gy, 0, 0.0065));
  head.add(ringBolts((rmu + rb) / 2 + 0.008, z1 + 0.001, 12, gy, 0, 0.007));
  { const rim = R.zRing(rb + 0.002, 0.016, z1 - 0.034, R.lit('orange', 3.4), 0, gy, 40, 0.002); rim.userData.noShadow = true; head.add(rim); }
  head.add(R.boreCap(rb, z1 - 0.13));
  // giant recoil pistons on both sides of the cradle
  for (const sx of [-1, 1]) {
    head.add(recoilCylinder([sx * 0.178, gy - 0.045, H.zf - 0.02], [sx * 0.172, gy - 0.045, zs + 0.02], 0.032));
    head.add(R.cbox(0.05, 0.07, 0.07, M.plate2, { c: 0.014, b: 0.006 }, sx * 0.16, gy - 0.085, zs + 0.0));
  }
  // huge breech block out of the back: stepped armoured block, screw plate, lever, orange warning strip
  const bz = H.zb + 0.02;
  head.add(R.cbox(0.28, 0.22, 0.1, M.plateDark, { c: 0.035, b: 0.014 }, 0, 0.07, bz));
  head.add(R.cbox(0.24, 0.17, 0.04, M.plate2, { c: 0.03, b: 0.01 }, 0, 0.095, bz - 0.06));
  head.add(breechCap(0.072, 0.18, bz - 0.08));
  head.add(R.onFace(R.strip(0.16, 0.016, 'orange'), [0, 0.105, bz - 0.081], [0, 0, -1]));
  head.add(R.bolts([-0.1, 0.25, bz - 0.081], [0.1, 0.25, bz - 0.081], 4, [0, 0, -1], 0.007));
  head.add(K.rod([0.09, 0.2, bz - 0.09], [0.13, 0.13, bz - 0.11], 0.009, M.steelLight, 8));
  // shell hoist on the left (the side the portrait shows): a rail frame rising to the breech with three big shells
  const hs = -1, hx = hs * (H.w / 2 + 0.06), a = [hx, 0.07, -0.29], b = [hx - hs * 0.02, 0.27, 0.0];
  const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
  for (const dx of [-0.04, 0.04]) {
    const p = [a[0] + dx, a[1], a[2]], q = [b[0] + dx, b[1], b[2]];
    head.add(K.rod(p, q, 0.011, M.dark, 8));
  }
  for (let i = 0; i < 4; i++) { const t = 0.1 + i * 0.27, p = a.map((v, k) => v + (b[k] - v) * t); head.add(R.cbox(0.1, 0.016, 0.02, M.plate2, { c: 0.005, b: 0.003 }, p[0], p[1] - 0.02, p[2])); }
  for (let i = 0; i < 3; i++) {
    const t = 0.12 + i * 0.3, p = a.map((v, k) => v + (b[k] - v) * t);
    const s = shell(0.036, 0.13);
    s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    s.position.set(p[0], p[1] + 0.03, p[2]);
    head.add(s);
  }
  head.add(R.cbox(0.12, 0.08, 0.1, M.plate2, { c: 0.02, b: 0.008 }, hx - hs * 0.02, 0.25, 0.04));
  head.add(R.onFace(R.vents(0.07, 0.04, 3, { slotLit: 'cyan' }), [hx + hs * 0.041, 0.29, 0.04], [hs, 0, 0]));
  head.add(cable([[hx - hs * 0.02, 0.07, -0.29], [hx + hs * 0.02, 0.06, -0.16], [hx + hs * 0.02, 0.2, -0.02]], 0.009, 2));
  const muzzles = [R.muzzle(head, 0, gy, z1 + 0.01)];
  const hp = R.hardPoints({
    top: [[-0.08, H.yt + 0.04, -0.14], [0.08, H.yt + 0.04, -0.14]], roofY: H.yt + 0.04,
    sides: [{ p: [H.w / 2 + 0.005, 0.18, -0.1], n: [1, 0, 0] }, { p: [hx + hs * 0.05, 0.18, -0.12], n: [hs, 0, 0] }],
    barrels: [{ x: 0, y: gy, z0: zs + 0.02, z1: zm - 0.01, r: rt }],
    back: [0, 0.18, bz - 0.13],
  });
  return { head, muzzles, hp };
}

function cluster() {
  const M = R.mats();
  const head = K.group(yoke());
  const H = housing({ w: 0.32, h: 0.24, d: 0.38, z: -0.09, y0: 0.05, cheek: 0.06 });
  head.add(H.g);
  const gy = 0.18;
  // revolving shell drum before the mantlet: a fluted twelve-sided cylinder between bolted rims
  const d0 = H.zf - 0.03, d1 = d0 + 0.17, rd = 0.15;
  const dr = R.drum(rd, d1 - d0, M.plateDark, 12, 0.014); dr.rotation.x = Math.PI / 2; dr.position.set(0, gy, d0); head.add(dr);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + Math.PI / 6;
    const c = R.zTube(0.034, d0 + 0.03, d1 - 0.03, M.steel, Math.cos(a) * (rd - 0.012), gy + Math.sin(a) * (rd - 0.012), 16);
    head.add(c);
    const cap = R.zTube(0.022, d1 - 0.031, d1 - 0.024, R.lit('orange', 2.6), Math.cos(a) * (rd - 0.012), gy + Math.sin(a) * (rd - 0.012), 14);
    cap.userData.noShadow = true;
    head.add(cap);
  }
  for (const z of [d0, d1 - 0.026]) { head.add(R.zRing(rd + 0.012, 0.026, z, M.dark, 0, gy, 36, 0.006)); head.add(rimBolts(rd + 0.012, z + 0.013, 12, gy)); }
  head.add(R.zRing(rd - 0.03, 0.03, d1, M.steel, 0, gy, 32, 0.008));
  // short barrel and a wide flared octagonal muzzle with seven chambers
  const zb0 = d1 + 0.02, zf0 = 0.45, z1 = 0.62, rt = 0.07, rf = 0.165;
  head.add(turned([[0, zb0], [rt + 0.012, zb0], [rt, zb0 + 0.02], [rt, zf0], [0, zf0]], M.steel, 0, gy));
  head.add(R.zRing(rt + 0.012, 0.03, zb0 + 0.06, M.dark, 0, gy, 32, 0.007));
  head.add(rimBolts(rt + 0.012, zb0 + 0.075, 8, gy));
  head.add(litBand(rt, zb0 + 0.11, 0.012, 'cyan', 0, gy));
  const bell = turned([[rt, zf0 - 0.01], [rt + 0.02, zf0 + 0.02], [rf - 0.01, z1 - 0.06], [rf, z1 - 0.05], [rf, z1 - 0.012], [rf - 0.012, z1], [0, z1]], M.plateDark, 0, 0, 8);
  bell.rotation.z = Math.PI / 8; bell.position.set(0, gy, 0); head.add(bell);
  const bandO = turned([[rf + 0.006, z1 - 0.05], [rf + 0.012, z1 - 0.044], [rf + 0.012, z1 - 0.024], [rf + 0.006, z1 - 0.018]], M.dark, 0, 0, 8);
  bandO.rotation.z = Math.PI / 8; bandO.position.set(0, gy, 0); head.add(bandO);
  // the octagon's flats: a bolt on each facet of the band
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const rr = (rf + 0.012) * Math.cos(Math.PI / 8); head.add(R.onFace(R.bolt(0.0058), [Math.cos(a) * rr, gy + Math.sin(a) * rr, z1 - 0.034], [Math.cos(a), Math.sin(a), 0])); }
  // seven chambers in the muzzle face
  const ch = [[0, 0]];
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 2; ch.push([Math.cos(a) * 0.098, Math.sin(a) * 0.098]); }
  for (const [cx, cy] of ch) {
    head.add(turned([[0.036, z1 - 0.004], [0.036, z1 + 0.014], [0.03, z1 + 0.02], [0.024, z1 + 0.02], [0.024, z1 - 0.012], [0, z1 - 0.012]], M.steel, cx, gy + cy, 18));
    const rim = R.zRing(0.0255, 0.007, z1 + 0.004, R.lit('orange', 3.2), cx, gy + cy, 18, 0.001); rim.userData.noShadow = true; head.add(rim);
    head.add(R.boreCap(0.024, z1 - 0.011, cx, gy + cy));
  }
  // bomblet canister racks on both sides: a tray, two rows of three canisters with glowing orange caps, a top bar
  const rx = H.w / 2 + 0.105;
  for (const sx of [-1, 1]) {
    const x = sx * rx, zc = -0.07;
    head.add(R.cbox(0.11, 0.024, 0.27, M.plate2, { c: 0.01, b: 0.006 }, x, 0.07, zc));
    head.add(R.cbox(0.05, 0.05, 0.2, M.dark, { c: 0.01, b: 0.005 }, sx * (H.w / 2 + 0.06), 0.1, zc));
    for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) {
      const cx = x + (r - 0.5) * 0.05, cz = zc + (i - 1) * 0.08;
      head.add(K.cyl(0.023, 0.023, 0.09, i % 2 === r ? M.steel : M.steelLight, 16, cx, 0.094, cz));
      head.add(K.cyl(0.025, 0.025, 0.012, M.dark, 16, cx, 0.12, cz));
      const cap = K.cyl(0.016, 0.019, 0.016, R.lit('orange', 2.8), 14, cx, 0.184, cz); cap.userData.noShadow = true; head.add(cap);
      head.add(K.cyl(0.021, 0.024, 0.005, M.dark, 16, cx, 0.181, cz));
    }
    for (const dz of [-0.13, 0.13]) head.add(R.cbox(0.11, 0.13, 0.016, M.plate2, { c: 0.008, b: 0.004 }, x, 0.08, zc + dz));
    head.add(R.cbox(0.02, 0.016, 0.27, M.dark, { c: 0.005, b: 0.003 }, x + sx * 0.05, 0.19, zc));
    head.add(R.onFace(R.strip(0.08, 0.011, 'cyan'), [x + sx * 0.056, 0.13, zc + 0.13], [sx, 0, 0]));
    head.add(R.onFace(R.strip(0.08, 0.011, 'cyan'), [x + sx * 0.056, 0.13, zc - 0.13], [sx, 0, 0]));
  }
  // feed chute from the roof to the drum
  head.add(R.cbox(0.09, 0.05, 0.12, M.plate2, { c: 0.014, b: 0.006 }, 0, H.yt + 0.0, H.zf - 0.03));
  head.add(R.onFace(R.strip(0.06, 0.012, 'orange'), [0, H.yt + 0.03, H.zf + 0.031], [0, 0.3, 1]));
  const muzzles = [R.muzzle(head, 0, gy, z1 + 0.02)];
  const hp = R.hardPoints({
    top: [[-0.075, H.yt + 0.04, -0.17], [0.075, H.yt + 0.04, -0.17]], roofY: H.yt + 0.04,
    sides: [{ p: [-rx - 0.06, 0.13, -0.07], n: [-1, 0, 0] }, { p: [rx + 0.06, 0.13, -0.07], n: [1, 0, 0] }],
    barrels: [{ x: 0, y: gy, z0: zb0 + 0.02, z1: zf0 + 0.06, r: rt }],
    back: [0, 0.16, H.zb],
  });
  return { head, muzzles, hp };
}

function siege() {
  const M = R.mats();
  const head = K.group(yoke());
  const H = housing({ w: 0.28, h: 0.23, d: 0.44, z: -0.1, y0: 0.05, cheek: 0.055, long: 0.02 });
  head.add(H.g);
  const gy = 0.165;
  head.add(mantlet(H.zf - 0.02, gy, 0.26, 0.21, 0.07));
  // the long gun: reinforced breech sleeve, a long tapered tube with bands, a bolted muzzle collar
  const z0 = H.zf + 0.07, zs = z0 + 0.2, z1 = 0.82, rs = 0.07, rt = 0.047;
  head.add(turned([[0, z0], [rs - 0.012, z0], [rs, z0 + 0.012], [rs, zs - 0.012], [rs - 0.012, zs], [rt + 0.004, zs + 0.01], [rt, zs + 0.025], [rt * 0.86, z1 - 0.07], [0, z1 - 0.07]], M.steel, 0, gy));
  for (const z of [z0 + 0.016, zs - 0.046]) { head.add(R.zRing(rs + 0.011, 0.028, z, M.dark, 0, gy, 32, 0.006)); head.add(rimBolts(rs + 0.011, z + 0.014, 10, gy)); }
  head.add(litBand(rs, z0 + 0.07, 0.012, 'orange', 0, gy));
  head.add(sleeveSpine(gy + rs + 0.004, z0 + 0.095, zs - 0.055, 0.044, 'cyan'));
  const band = (z, l = 0.02) => { const rr = rt * (1 - 0.14 * (z - zs) / (z1 - 0.07 - zs)); head.add(R.zRing(rr + 0.01, l, z, M.dark, 0, gy, 28, 0.005)); return rr; };
  for (const z of [zs + 0.07, 0.6, 0.7]) band(z);
  // strut collar braced back to the cheeks and the brow
  const sc = 0.5, rsc = band(sc - 0.02, 0.05) + 0.018;
  head.add(rimBolts(rsc - 0.008, sc + 0.005, 8, gy));
  for (const sx of [-1, 1]) {
    const a = [sx * (H.w / 2 + 0.03), 0.09, H.zf - 0.04], b = [sx * (rsc - 0.004), gy - 0.012, sc];
    head.add(K.rod(a, b, 0.012, M.plate2, 8));
    head.add(R.cbox(0.036, 0.036, 0.036, M.dark, { c: 0.008, b: 0.003 }, a[0], a[1] - 0.018, a[2]));
    head.add(R.cbox(0.03, 0.032, 0.04, M.dark, { c: 0.008, b: 0.003 }, b[0], b[1] - 0.016, b[2]));
  }
  head.add(K.rod([0, H.yt - 0.02, H.zf - 0.03], [0, gy + rsc - 0.004, sc + 0.005], 0.011, M.plate2, 8));
  head.add(R.cbox(0.032, 0.03, 0.04, M.dark, { c: 0.008, b: 0.003 }, 0, gy + rsc - 0.02, sc + 0.005));
  // muzzle collar: a thick bolted ring with a deep bore and an orange rim
  const rmu = 0.062, rb = 0.03, zm = z1 - 0.085;
  head.add(turned([[rt * 0.84, zm], [rmu - 0.008, zm + 0.01], [rmu, zm + 0.018], [rmu, z1 - 0.014], [rmu - 0.01, z1], [rb + 0.01, z1], [rb, z1 - 0.01], [rb, z1 - 0.08], [0, z1 - 0.08]], M.plateDark, 0, gy, 12));
  head.add(R.zRing(rmu + 0.006, 0.02, zm + 0.03, M.dark, 0, gy, 28, 0.005));
  head.add(rimBolts(rmu + 0.006, zm + 0.04, 8, gy, 0, 0.005));
  { const rim = R.zRing(rb + 0.002, 0.01, z1 - 0.022, R.lit('orange', 3.4), 0, gy, 24, 0.002); rim.userData.noShadow = true; head.add(rim); }
  head.add(R.boreCap(rb, z1 - 0.08));
  // counterweight at the back: a stack of heavy bolted plates
  const cz = H.zb - 0.035;
  head.add(R.cbox(0.3, 0.2, 0.09, M.plateDark, { c: 0.035, b: 0.014 }, 0, 0.06, cz));
  head.add(R.cbox(0.26, 0.16, 0.035, M.plate2, { c: 0.03, b: 0.01 }, 0, 0.08, cz - 0.058));
  head.add(R.cbox(0.2, 0.11, 0.03, M.plate, { c: 0.024, b: 0.008 }, 0, 0.105, cz - 0.088));
  head.add(R.onFace(R.strip(0.14, 0.016, 'orange'), [0, 0.13, cz - 0.104], [0, 0, -1]));
  head.add(R.bolts([-0.115, 0.215, cz - 0.076], [0.115, 0.215, cz - 0.076], 5, [0, 0, -1], 0.007));
  for (const sx of [-1, 1]) head.add(R.onFace(R.vents(0.06, 0.1, 3, { vertical: true }), [sx * 0.151, 0.16, cz], [sx, 0, 0]));
  // wide stereo rangefinder across the roof: a pedestal, a long armoured tube, lens heads with cyan windows
  const ry = H.yt + 0.1, rz = -0.02, rw = 0.25;
  head.add(R.cbox(0.08, ry - H.yt + 0.02, 0.07, M.dark, { c: 0.012, b: 0.005 }, 0, H.yt + 0.0, rz));
  head.add(R.cbox(rw * 2 - 0.05, 0.05, 0.06, M.plate2, { c: 0.012, b: 0.006 }, 0, ry - 0.005, rz));
  head.add(R.cbox(rw * 2 - 0.1, 0.012, 0.04, M.plate, { c: 0.005, b: 0.003 }, 0, ry + 0.045, rz));
  head.add(R.bolts([-rw + 0.06, ry + 0.02, rz + 0.031], [rw - 0.06, ry + 0.02, rz + 0.031], 6, [0, 0, 1], 0.005));
  head.add(R.cbox(0.12, 0.06, 0.08, M.plate, { c: 0.016, b: 0.006 }, 0, ry - 0.01, rz));
  head.add(R.onFace(R.strip(0.07, 0.012, 'orange'), [0, ry + 0.02, rz + 0.041], [0, 0, 1]));
  for (const sx of [-1, 1]) {
    const x = sx * rw;
    head.add(R.cbox(0.07, 0.07, 0.08, M.plateDark, { c: 0.016, b: 0.007 }, x, ry - 0.015, rz));
    head.add(R.zRing(0.024, 0.016, rz + 0.04, M.dark, x, ry + 0.02, 20, 0.004));
    const lens = R.zTube(0.018, rz + 0.054, rz + 0.059, R.lit('cyan', 3.4), x, ry + 0.02, 18); lens.userData.noShadow = true; head.add(lens);
    head.add(R.zRing(0.03, 0.01, sx < 0 ? rz - 0.003 : rz - 0.003, M.steel, sx * (rw - 0.07), ry + 0.02, 20, 0.003));
    head.add(R.onFace(R.strip(0.04, 0.01, 'cyan'), [x + sx * 0.036, ry + 0.02, rz], [sx, 0, 0]));
  }
  const muzzles = [R.muzzle(head, 0, gy, z1 + 0.01)];
  const hp = R.hardPoints({
    top: [[-0.07, H.yt + 0.04, -0.22], [0.07, H.yt + 0.04, -0.22]], roofY: H.yt + 0.04,
    sides: [{ p: [-H.w / 2 - 0.005, 0.16, -0.12], n: [-1, 0, 0] }, { p: [H.w / 2 + 0.005, 0.16, -0.12], n: [1, 0, 0] }],
    barrels: [{ x: 0, y: gy, z0: zs + 0.1, z1: sc - 0.03, r: rt * 0.95 }],
    back: [0, 0.16, cz - 0.1],
  });
  return { head, muzzles, hp };
}

/** The Cannon's heads: plain and its three specializations by PATHS id (src/rpg/contract.ts). */
export const HEADS = {
  plain: { name: 'Cannon', build: plain },
  heavy: { name: 'Heavy Artillery', build: heavy },
  cluster: { name: 'Cluster Cannon', build: cluster },
  siege: { name: 'Siege Cannon', build: siege },
};
