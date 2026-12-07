// Shared weapon parts of the tower RPG: everything the six weapon artists built for their heads that another
// head can use. Moved here from art/rpg/weapons/*.js without changing a single vertex (the fingerprint check in
// art/rpg/lab.js proves it); the weapon files import them from here. Build heads from these and art/rpg/kit.js.
//
//   import * as P from '../parts.js';
//
// Index (all in head space: tiles, y up, nose +Z; "along z" parts are centred on (x, y)):
//   bolts        ringBolts (face of a ring, +Z or -Z), rimBolts (outside of a ring, outward)
//   turned / z   turned (crisp turned profile along z), zLathe (smooth lathe along z), zPrism (n-sided armoured tube
//                along z, flat facet on top), zDrum (n-sided disc along z), flatUp (rotation for both)
//   housing      yoke, housing, mantlet, breech (chamfered rectangular collar), emitterBlock, breechCap, pod, cradle
//   barrels      rotary, shroud, jacket, brake, litBand (glowing band in a groove), sleeveSpine, slots, heatSpine,
//                focusRing, emitter (glowing lens in an armoured iris), rail / railPair / along (tapered rails)
//   mechanics    piston, recoilCylinder, strut, braceStrut, clamp, fins, finSet
//   feed, power  ammoDrum, belt, shell, cable, coolant (hose), capCan, capBank, sideCaps, capBlock, capCellUp,
//                capRod, powerBlock, insulatorZ, insulatorY
//   electric     arcBolt (filament: white-blue by default, any colour, e.g. R.LIGHT.purple), arcPair, prong
//   missiles     missile, socket (launch-tube socket), honeycomb, radar (mast with array), warheadMat
import * as R from './kit.js';
import { COLLAR_R } from './base.js';
const { K, THREE } = R;

/** Model scale every weapon uses for its heads (tower.js applies the weapon module's SCALE; all six use 1.25). */
export const HEAD_SCALE = 1.25;
/** White-blue of arcs (hotter than the cyan strips) and the Beam's lens colours: same values as R.LIGHT. */
export const ARC_WHITE = R.LIGHT.arcWhite, LENS_RIM = R.LIGHT.lensRim, LENS_CORE = R.LIGHT.lensCore;
const noSh = R.noShadow, glow = R.noShadow;

// ---------------------------------------------------------------- bolts

/** Hex bolts on a face at radius r0 around the z axis, at z, facing +Z (or -Z with back); phase 0.5 = between axes. */
export function ringBolts(r0, z, n, y, x = 0, r = 0.0065, back = false, phase = 0.5) {
  const g = K.group();
  for (let i = 0; i < n; i++) { const a = (i + phase) / n * Math.PI * 2; g.add(R.onFace(R.bolt(r), [x + Math.cos(a) * r0, y + Math.sin(a) * r0, z], [0, 0, back ? -1 : 1])); }
  return g;
}
/** Bolts on the outside of a ring (facing outward), n around, at z; a0 = angular phase (0.5 = between axes). */
export function rimBolts(r0, z, n, y, x = 0, r = 0.0055, a0 = 0.5) {
  const g = K.group();
  for (let i = 0; i < n; i++) { const a = (i + a0) / n * Math.PI * 2; g.add(R.onFace(R.bolt(r), [x + Math.cos(a) * r0, y + Math.sin(a) * r0, z], [Math.cos(a), Math.sin(a), 0])); }
  return g;
}

// ---------------------------------------------------------------- tubes and discs along z

/**
 * Euler angles that lay an R.drum (axis y, n sides) along +Z with a flat facet on top: [PI / 2, PI / n, 0].
 * three.js applies Euler XYZ as Rx * Ry * Rz, so the spin about the drum's own axis must be the y term; a z term
 * (the old [PI / 2, 0, PI / n]) tilts the axis PI / n off the barrel line. legacy = true reproduces that tilt for
 * heads that were approved and baked with it (Cannon jacket, Arc insulator discs) until they are re-baked.
 */
export function flatUp(n, legacy = false) { return legacy ? [Math.PI / 2, 0, Math.PI / n] : [Math.PI / 2, Math.PI / n, 0]; }
/** A drum (faceted disc) along +Z from z, radius r, length l, centred on (x, y). rTop: radius at the far end. */
export function zDrum(r, l, mat, z, x = 0, y = 0, n = 12, c = 0.006, rTop = r, legacyTilt = false) {
  const d = R.drum(r, l, mat, n, c, rTop);
  d.rotation.set(...flatUp(n, legacyTilt));
  d.position.set(x, y, z);
  return d;
}
/** zDrum with the old tilt (the Arc heads as approved). */
export function zDrumLegacy(r, l, mat, z, x = 0, y = 0, n = 12, c = 0.006, rTop = r) { return zDrum(r, l, mat, z, x, y, n, c, rTop, true); }

/** Yoke: the turning drum that sits in the collar, with a row of small cyan lights on the front. Every head starts with it. */
export function yoke(r = (COLLAR_R - 0.018) / HEAD_SCALE) {
  const M = R.mats();
  const g = K.group(R.drum(r, 0.055, M.dark, 12, 0.01, r - 0.012));
  for (const a of [-0.45, 0, 0.45]) {
    const s = R.strip(0.028, 0.008, 'cyan', { depth: 0.006 });
    R.onFace(s, [Math.sin(a) * (r - 0.004), 0.03, Math.cos(a) * (r - 0.004)], [Math.sin(a), 0.15, Math.cos(a)]);
    g.add(s);
  }
  return g;
}

// ---------------------------------------------------------------- housing, mantlet, feed and barrel parts (from the Gunner)

/** Rotary barrel cluster along +Z: n thick barrels of radius rb on a circle of radius rc, from z0 to z1, with
 *  bolted clamp rings, a wide front muzzle ring holding the barrels and a breech drum. */
export function rotary(n, rc, rb, z0, z1, y, o = {}) {
  const M = R.mats();
  const g = K.group();
  g.add(R.zTube(rc - rb * 0.6, z0, z1 - 0.01, M.dark, 0, y, 16));                   // spindle
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + (o.phase ?? Math.PI / 2);
    const x = Math.cos(a) * rc, yy = y + Math.sin(a) * rc;
    g.add(R.zTube(rb, z0, z1, M.steel, x, yy, 16));
    g.add(R.zRing(rb * 1.22, 0.03, z1 - 0.03, M.steelLight, x, yy, 16, 0.005));    // muzzle lip
    g.add(R.boreCap(rb * 0.66, z1, x, yy));
  }
  const RR = rc + rb;
  for (const [t, l] of o.clamps ?? [[0.3, 0.035]]) {
    const z = z0 + (z1 - z0) * t;
    g.add(R.zRing(RR + 0.012, l, z, M.dark, 0, y, 24, 0.008));
    g.add(rimBolts(RR + 0.012, z + l / 2, 6, y));
  }
  // wide muzzle ring: a thick bolted plate around the barrel ends
  const mz = z1 - (o.ring ?? 0.06);
  g.add(R.zRing(RR + 0.02, 0.045, mz, M.plateDark, 0, y, 8, 0.01));
  g.add(R.zRing(RR + 0.008, 0.012, mz + 0.045, M.steel, 0, y, 24, 0.004));
  g.add(ringBolts(RR + 0.007, mz + 0.046, 8, y));
  // breech drum
  g.add(R.zRing(RR + 0.016, o.breech ?? 0.06, z0 - 0.01, M.steel, 0, y, 24, 0.01));
  return g;
}

/** Ammunition drum (axis along x), radius r, width w, centred at the origin. */
export function ammoDrum(r, w) {
  const M = R.mats();
  const g = K.group();
  const c = (rr, ww, mat, x, seg = 20) => { const m = new R.THREE.Mesh(new R.THREE.CylinderGeometry(rr, rr, ww, seg), mat); m.rotation.z = Math.PI / 2; m.position.x = x; return m; };
  g.add(c(r, w, M.plate2, 0));
  for (const s of [-1, 1]) {
    g.add(c(r + 0.006, 0.016, M.dark, s * (w / 2 - 0.008)));
    g.add(c(r * 0.82, 0.01, M.plate, s * (w / 2 + 0.004), 8));
    g.add(c(r * 0.36, 0.014, M.steel, s * (w / 2 + 0.01), 6));
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.add(R.onFace(R.bolt(0.0055), [s * (w / 2 + 0.009), Math.sin(a) * r * 0.62, Math.cos(a) * r * 0.62], [s, 0, 0])); }
  }
  for (const x of [-w * 0.2, w * 0.2]) g.add(c(r + 0.004, 0.01, M.dark, x));                     // ribs
  { const st = R.strip(w * 0.7, 0.016, 'orange'); R.onFace(st, [0, r + 0.002, 0], [0, 1, 0]); g.add(st); }
  return g;
}

/** Ammunition belt along a curve: a chain of cartridge links. */
export function belt(points, w = 0.05) {
  const M = R.mats();
  const g = K.group();
  const c = new R.THREE.CatmullRomCurve3(points.map((p) => new R.THREE.Vector3(...p)));
  const n = Math.max(4, Math.round(c.getLength() / 0.02));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, p = c.getPointAt(t), tan = c.getTangentAt(t);
    const link = R.cbox(w, 0.02, 0.014, i % 2 ? M.dark : M.steelLight, { c: 0.004, b: 0.002 });
    link.geometry.translate(0, -0.01, 0);
    link.position.copy(p); link.quaternion.setFromUnitVectors(new R.THREE.Vector3(0, 0, 1), tan);
    g.add(link);
  }
  return g;
}

/** Radial cooling fins around the z axis: n fins from radius r0 to r1, length l, starting at z. */
export function fins(n, r0, r1, l, z, y) {
  const M = R.mats();
  const g = K.group();
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) / n * Math.PI * 2;
    const f = R.cbox(0.012, r1 - r0, l, M.plate, { c: 0.003, b: 0.003 }, 0, r0, l / 2);
    const h = K.group(f); h.rotation.z = a - Math.PI / 2; h.position.set(0, y, z);
    g.add(h);
  }
  return g;
}

/** Slotted muzzle brake: a heavy chamfered block w x h x d centred on (x, y), from z to z + d, with side ports. */
export function brake(w, h, d, x, y, z, bore) {
  const M = R.mats();
  const g = K.group();
  g.add(R.cbox(w, h, d, M.plateDark, { c: Math.min(w, h) * 0.22, b: 0.01 }, x, y - h / 2, z + d / 2));
  const nP = 3;
  for (let i = 0; i < nP; i++) {
    const zz = z + d * (0.22 + i * 0.27);
    for (const sx of [-1, 1]) g.add(R.cbox(0.006, h * 0.62, d * 0.13, M.black, { c: 0.002, b: 0.001 }, x + sx * (w / 2 + 0.0005), y - h * 0.31, zz));
    g.add(R.cbox(w * 0.6, 0.006, d * 0.13, M.black, { c: 0.002, b: 0.001 }, x, y + h / 2 - 0.002, zz));
  }
  g.add(R.cbox(w * 0.86, h * 0.86, 0.014, M.steel, { c: Math.min(w, h) * 0.2, b: 0.004 }, x, y - h * 0.43, z + d));
  g.add(R.boreCap(bore, z + d + 0.014, x, y));
  return g;
}

/** A hydraulic recoil piston from a to b: sleeve on the a side, bright rod on the b side, end caps. */
export function piston(a, b, r) {
  const M = R.mats();
  const m = a.map((v, i) => v + (b[i] - v) * 0.55);
  return K.group(K.rod(a, m, r, M.dark, 12), K.rod(m, b, r * 0.55, M.steelLight, 10),
    R.cbox(r * 2.6, r * 2.6, r * 2.2, M.plate2, { c: r * 0.6, b: 0.003 }, a[0], a[1] - r * 1.3, a[2]),
    R.cbox(r * 2.2, r * 2.2, r * 2, M.plate2, { c: r * 0.5, b: 0.003 }, b[0], b[1] - r * 1.1, b[2]));
}

/** Cable run along points (thick insulated cable with clamp blocks). */
export function cable(points, r = 0.01, clamps = 3) {
  const M = R.mats();
  const g = K.group(K.tube(points, r, M.rubber, 24, 8));
  const c = new R.THREE.CatmullRomCurve3(points.map((p) => new R.THREE.Vector3(...p)));
  for (let i = 0; i < clamps; i++) { const p = c.getPointAt((i + 1) / (clamps + 1)); g.add(R.cbox(r * 3.2, r * 2.6, r * 2.4, M.dark, { c: r * 0.6, b: 0.002 }, p.x, p.y - r * 1.3, p.z)); }
  return g;
}

/**
 * The armoured housing shared by the Gunner heads: a dark core; a stepped roof (deck, a light spine with an
 * orange strip, side plates with cyan bars, a rear hatch); on each side a cheek of three stepped plates (inner,
 * dark seam plate, light outer plate with lit vents, an orange L strip and bolts) over a lower skirt plate; a
 * sloped brow above the mantlet; rear vents. o: { w (core width), h, d, z (core centre), y0 (core bottom),
 * cheek (cheek thickness), long (stretch the cheeks back) }.
 */
export function housing(o = {}) {
  const M = R.mats();
  const w = o.w ?? 0.3, h = o.h ?? 0.24, d = o.d ?? 0.4, z = o.z ?? -0.02, y0 = o.y0 ?? 0.05;
  const g = K.group();
  const zf = z + d / 2, zb = z - d / 2, yt = y0 + h;
  // core block
  g.add(R.cbox(w, h, d, M.plateDark, { c: 0.05, b: 0.02 }, 0, y0, z));
  // roof deck, spine, side plates, hatch
  g.add(R.cbox(w * 0.96, 0.035, d * 0.9, M.plate2, { c: 0.035, b: 0.014, taper: 0.1 }, 0, yt - 0.014, z - d * 0.02));
  const spZ = z - d * 0.06, spD = d * 0.64, spW = w * 0.5;
  g.add(R.cbox(spW, 0.052, spD, M.plate, { c: 0.02, b: 0.014, taper: 0.22, taperX: false }, 0, yt + 0.018, spZ));
  g.add(R.cbox(spW * 0.6, 0.012, spD * 0.4, M.plate2, { c: 0.008, b: 0.004 }, 0, yt + 0.068, spZ - spD * 0.12));
  for (const sx of [-1, 1]) {
    g.add(R.cbox(w * 0.2, 0.03, d * 0.5, M.plate2, { c: 0.012, b: 0.008, taper: 0.15 }, sx * (spW / 2 + w * 0.11), yt + 0.016, z - d * 0.12));
    const c = R.strip(0.05, 0.011, 'cyan', { depth: 0.008 });
    R.onFace(c, [sx * (spW / 2 + w * 0.11), yt + 0.034, z - d * 0.37], [0, 0.55, -0.83]); g.add(c);
  }
  {
    const s = R.strip(spW * 0.62, 0.02, 'orange');
    R.onFace(s, [0, yt + 0.045, spZ + spD * 0.5 - 0.012], [0, 0.6, 0.8]); g.add(s);
  }
  g.add(R.bolts([-spW * 0.3, yt + 0.071, spZ - spD * 0.3], [spW * 0.3, yt + 0.071, spZ - spD * 0.3], 3, [0, 1, 0], 0.006));
  // brow: a sloped plate from the roof's front edge down toward the mantlet
  g.add(K.at(R.slab([[zf - 0.08, yt - 0.06], [zf + 0.015, yt - 0.075], [zf + 0.01, yt - 0.04], [zf - 0.05, yt + 0.012], [zf - 0.08, yt + 0.012]], w * 0.84, M.plate2, 0.01), 0, 0, 0));
  // side cheeks
  const ch = o.cheek ?? 0.055, back = o.long ?? 0;
  const zc0 = zb - 0.025 - back, zc1 = zf - 0.02;
  for (const sx of [-1, 1]) {
    const xo = sx * (w / 2 + ch / 2 - 0.01);
    const hex = (z0, z1, ya, yb, k) => [[z0, ya + k * 0.6], [z1 - k, ya], [z1, ya + k], [z1, yb - k], [z1 - k, yb], [z0 + k * 0.8, yb], [z0, yb - k * 0.8]];
    g.add(K.at(R.slab(hex(zc0, zc1, y0 + 0.0, yt + 0.012, 0.06), ch, M.plate2, 0.014), xo, 0, 0));
    // dark seam plate and light outer plate (stepped)
    const xd = sx * (w / 2 + ch - 0.01 + 0.008), xo2 = sx * (w / 2 + ch - 0.01 + 0.022);
    g.add(K.at(R.slab(hex(zc0 + 0.025, zc1 - 0.02, y0 + 0.035, yt - 0.01, 0.05), 0.016, M.plateDark, 0.005), xd, 0, 0));
    const yo0 = y0 + 0.07, yo1 = yt - 0.02, zo0 = zc0 + 0.045, zo1 = zc1 - 0.04;
    g.add(K.at(R.slab(hex(zo0, zo1, yo0, yo1, 0.04), 0.024, M.plate, 0.009), xo2, 0, 0));
    // lower skirt plate along the bottom of the cheek
    g.add(K.at(R.slab([[zc0 + 0.04, y0 - 0.01], [zc1 - 0.03, y0 - 0.01], [zc1 - 0.06, y0 + 0.05], [zc0 + 0.06, y0 + 0.05]], 0.02, M.plate2, 0.006), sx * (w / 2 + ch - 0.01 + 0.006), 0, 0));
    const xs = sx * (w / 2 + ch - 0.01 + 0.034), xk = sx * (w / 2 + ch - 0.01 + 0.017);
    const n = [sx, 0, 0];
    const zm = (zo0 + zo1) / 2, ym = (yo0 + yo1) / 2;
    // lit vents (cyan slots) in an inset at the rear-upper part, an orange L strip at the front-lower corner
    g.add(R.onFace(R.vents(0.07, 0.045, 3, { vertical: true, slotLit: 'cyan' }), [xs, ym + 0.04, zm - 0.04], n));
    g.add(R.onFace(R.bentStrip(0.075, 0.06, 0.012, 'orange', { dx: sx < 0 ? -1 : 1, dy: 1 }), [xs, yo0 + 0.025, sx < 0 ? zo1 - 0.03 : zo1 - 0.03], n));
    g.add(R.onFace(R.strip(0.07, 0.012, 'cyan'), [xk, y0 + 0.022, (zc0 + zc1) / 2], n));
    g.add(R.bolts([xs, yo1 - 0.014, zo0 + 0.03], [xs, yo1 - 0.014, zo1 - 0.05], 3, n, 0.0055));
    g.add(R.bolts([xs, yo0 + 0.012, zo0 + 0.02], [xs, yo0 + 0.012, zo0 + 0.06], 2, n, 0.005));
  }
  // cable runs along both cheeks, from the rear box to the front
  for (const sx of [-1, 1]) {
    const xc = sx * (w / 2 + ch - 0.01 + 0.03);
    g.add(cable([[xc * 0.8, y0 + 0.11, zb - 0.02], [xc, y0 + 0.06, zb + 0.06], [xc, y0 + 0.055, zf - 0.12], [xc * 0.9, y0 + 0.07, zf - 0.04]], 0.009, 2));
  }
  // rear: armour box with vents and a cyan strip
  g.add(R.cbox(w * 0.7, h * 0.6, 0.04, M.plate2, { c: 0.02, b: 0.01 }, 0, y0 + h * 0.2, zb - 0.012));
  g.add(R.onFace(R.vents(w * 0.5, 0.06, 4, { lit: 'orange' }), [0, y0 + h * 0.72, zb - 0.032], [0, 0, -1]));
  g.add(R.onFace(R.strip(w * 0.32, 0.012, 'cyan'), [0, y0 + h * 0.32, zb - 0.032], [0, 0, -1]));
  return { g, top: yt + 0.08, zf, zb, y0, yt, w: w + 2 * ch + 0.05 };
}

/** The front mantlet: a chamfered armoured frame with a round socket for the gun, facing +Z at z. */
export function mantlet(z, y, w, h, r) {
  const M = R.mats();
  const g = K.group();
  g.add(R.cbox(w, h, 0.05, M.plate2, { c: 0.045, b: 0.012 }, 0, y - h / 2, z + 0.01));
  g.add(R.cbox(w * 0.8, h * 0.8, 0.02, M.plateDark, { c: 0.035, b: 0.006 }, 0, y - h * 0.4, z + 0.04));
  g.add(R.zRing(r + 0.032, 0.035, z + 0.04, M.plate, 0, y, 8, 0.008));
  g.add(R.zRing(r + 0.018, 0.04, z + 0.06, M.dark, 0, y, 24, 0.008));
  g.add(R.zRing(r + 0.006, 0.02, z + 0.095, M.steel, 0, y, 24, 0.005));
  // small orange marker lights on the mantlet corners
  for (const sx of [-1, 1]) g.add(R.onFace(R.strip(0.028, 0.01, 'orange', { depth: 0.008 }), [sx * (w / 2 - 0.03), y - h / 2 + 0.035, z + 0.036], [0, 0, 1]));
  return g;
}

/** Octagonal armoured shroud along +Z (r = circumradius) with rows of cooling slots and a strip on top. */
export function shroud(r, z0, z1, y, o = {}) {
  const M = R.mats();
  const g = K.group();
  const d = R.drum(r, z1 - z0, o.mat ?? M.plate2, 8, 0.012);
  d.rotation.set(Math.PI / 2, Math.PI / 8, 0); d.position.set(0, y, z0);
  g.add(d);
  // end bands
  for (const z of [z0, z1 - 0.022]) { const b = R.drum(r + 0.008, 0.022, M.dark, 8, 0.005); b.rotation.set(Math.PI / 2, Math.PI / 8, 0); b.position.set(0, y, z); g.add(b); }
  // cooling slots on the side facets and a strip on the top facet
  const ap = r * Math.cos(Math.PI / 8);
  const L = z1 - z0 - 0.06, nS = Math.max(2, Math.round(L / (o.slotStep ?? 0.035)));
  for (const k of [1, 2, 3, 5, 6, 7]) {
    const a = k * Math.PI / 4;
    for (let i = 0; i < nS; i++) {
      const z = z0 + 0.04 + (i + 0.5) * L / nS;
      const slot = R.cbox(r * 0.42, 0.007, 0.012, M.black, { c: 0.002, b: 0.001 });
      R.onFace(slot, [Math.sin(a) * (ap + 0.001), y + Math.cos(a) * (ap + 0.001), z], [Math.sin(a), Math.cos(a), 0]);
      slot.rotateZ(Math.PI / 2);
      g.add(slot);
    }
  }
  if (o.strip !== false) { const s = R.strip(L * 0.7, 0.014, o.strip ?? 'orange', { vertical: true }); R.onFace(s, [0, y + ap + 0.002, (z0 + z1) / 2], [0, 1, 0]); g.add(s); }
  return g;
}

// ---------------------------------------------------------------- turned profiles, recoil, shells (from the Cannon)

/**
 * Turned profile along +Z: pts [[r, z], ...] revolved about the z axis through (x, y). Every profile segment is
 * its own surface, so steps and chamfers stay crisp (machined edges) while the round stays smooth. A profile
 * that runs out along the outside, over the lip and back in along the bore gives a hollow muzzle.
 */
export function turned(pts, mat, x = 0, y = 0, seg = 32) {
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

/** A glowing ring set into a dark groove around the z axis (a light band on a barrel). */
export function litBand(r, z, l, color, x = 0, y = 0) {
  const M = R.mats();
  const g = K.group(R.zRing(r + 0.004, l + 0.012, z - 0.006, M.black, x, y, 32, 0.002));
  const b = R.zRing(r + 0.007, l, z, R.lit(color, color === 'orange' ? 3 : 2.8), x, y, 32, 0.002);
  b.userData.noShadow = true;
  g.add(b);
  return g;
}

/** A hydraulic recoil cylinder from a to b: dark sleeve with bands on the a side, bright rod, bolted end blocks. */
export function recoilCylinder(a, b, r) {
  const M = R.mats();
  const m = a.map((v, i) => v + (b[i] - v) * 0.62);
  const g = K.group(K.rod(a, m, r, M.dark, 16), K.rod(m, b, r * 0.52, M.steelLight, 12));
  for (const t of [0.15, 0.5]) { const p = a.map((v, i) => v + (m[i] - v) * t), q = a.map((v, i) => v + (m[i] - v) * (t + 0.09)); g.add(K.rod(p, q, r * 1.16, M.steel, 16)); }
  g.add(R.cbox(r * 2.7, r * 2.7, r * 2.4, M.plate2, { c: r * 0.7, b: 0.004 }, a[0], a[1] - r * 1.35, a[2]));
  g.add(R.cbox(r * 2.3, r * 2.3, r * 2.2, M.plate2, { c: r * 0.6, b: 0.004 }, b[0], b[1] - r * 1.15, b[2]));
  return g;
}

/** A big shell along +Z (base at z = 0): steel case, orange driving band, pointed ogive nose. */
export function shell(r, len) {
  const M = R.mats();
  const g = turned([[0, 0], [r * 0.92, 0], [r, r * 0.12], [r, len * 0.58], [r * 0.93, len * 0.7], [r * 0.62, len * 0.86], [r * 0.18, len * 0.98], [0, len]], M.steelLight, 0, 0, 20);
  g.add(turned([[r * 0.995, len * 0.58], [r * 0.93, len * 0.7], [r * 0.62, len * 0.86], [r * 0.18, len * 0.98], [0, len + 0.0005]], M.plateDark, 0, 0, 20));
  const b = R.zRing(r * 1.04, len * 0.07, len * 0.12, R.lit('orange', 2.8), 0, 0, 20, 0.002); b.userData.noShadow = true; g.add(b);
  return g;
}

/** A raised flat plate on top of a round sleeve carrying a light strip along z (strips need a flat seat). */
export function sleeveSpine(y, z0, z1, w, color) {
  const M = R.mats();
  const g = K.group(R.cbox(w, 0.022, z1 - z0, M.plate, { c: 0.008, b: 0.005 }, 0, y - 0.006, (z0 + z1) / 2));
  const s = R.strip((z1 - z0) * 0.62, 0.012, color, { vertical: true, depth: 0.009 });
  R.onFace(s, [0, y + 0.0165, (z0 + z1) / 2], [0, 1, 0]); g.add(s);
  g.add(R.bolts([0, y + 0.017, z0 + 0.012], [0, y + 0.017, z0 + 0.012], 1, [0, 1, 0], 0.005));
  g.add(R.bolts([0, y + 0.017, z1 - 0.012], [0, y + 0.017, z1 - 0.012], 1, [0, 1, 0], 0.005));
  return g;
}

/** Breech cap on the back of a housing: a bolted round plate with a hub (facing -Z at z). */
export function breechCap(r, y, z) {
  const M = R.mats();
  const g = K.group();
  g.add(turned([[0, z - 0.05], [r - 0.012, z - 0.05], [r, z - 0.038], [r, z]], M.plate2, 0, y, 12));
  g.add(turned([[0, z - 0.066], [r * 0.58, z - 0.066], [r * 0.62, z - 0.058], [r * 0.62, z - 0.05]], M.steel, 0, y, 24));
  g.add(turned([[0, z - 0.078], [r * 0.24, z - 0.078], [r * 0.24, z - 0.066]], M.dark, 0, y, 6));
  g.add(ringBolts(r * 0.8, z - 0.05, 8, y, 0, 0.007, true));
  return g;
}

/** Octagonal armoured jacket around a barrel (z0 to z0 + l), circumradius r: bolted facets, dark end bands, light
 *  strips on the facets listed in o.strips (0 = top, 2 = right, 4 = bottom, 6 = left), bolts on o.bolts.
 *  o.legacyTilt: the Cannon's approved heads were baked with the drum tilted 22.5 degrees (see flatUp). */
export function jacket(r, z0, l, y, o = {}) {
  const M = R.mats();
  const g = K.group();
  const d = R.drum(r, l, o.mat ?? M.plate2, 8, 0.014); d.rotation.set(...flatUp(8, o.legacyTilt)); d.position.set(0, y, z0); g.add(d);
  for (const z of [z0 - 0.004, z0 + l - 0.018]) { const e = R.drum(r + 0.008, 0.022, M.dark, 8, 0.005); e.rotation.set(...flatUp(8, o.legacyTilt)); e.position.set(0, y, z); g.add(e); }
  const ap = r * Math.cos(Math.PI / 8);
  const strips = o.strips ?? [1, 7], bolts = o.bolts ?? [2, 3, 5, 6], col = o.color ?? 'orange';
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4, n = [Math.sin(a), Math.cos(a), 0], p = (t) => [n[0] * (ap + 0.001), y + n[1] * (ap + 0.001), z0 + l * t];
    if (strips.includes(k)) { const s = R.strip((l - 0.05) * 0.7, 0.012, col, { depth: 0.008 }); R.onFace(s, p(0.5), n); g.add(s); }
    if (bolts.includes(k)) g.add(R.bolts(p(0.16), p(0.84), Math.max(2, Math.round(l / 0.06)), n, 0.0055));
  }
  return g;
}

// ---------------------------------------------------------------- missiles, pods, cradles, radar (from the Missile Launcher)

/** A z-axis lathe: profile [[r, t]] with t along +Z from z, centred on (x, y). */
export function zLathe(pts, mat, z, x = 0, y = 0, seg = 20) {
  const m = K.lathe(pts, mat, seg);
  m.geometry.rotateX(Math.PI / 2);
  m.position.set(x, y, z);
  return m;
}

/** Fins on a z-axis body of radius r: n swept fins (span, root length len) with the trailing edge at z, rolled by a0. */
export function finSet(n, r, span, len, z, x, y, a0, mat, th = 0.008) {
  const g = K.group();
  for (let i = 0; i < n; i++) {
    const f = R.slab([[z, 0], [z + len, 0], [z + len * 0.45, span], [z, span]], th, mat, 0.002);
    f.position.y = r * 0.92;
    const h = K.group(f);
    h.rotation.z = a0 + i / n * Math.PI * 2;
    h.position.set(x, y, 0);
    g.add(h);
  }
  return g;
}

/**
 * One missile along +Z centred on (x, y): tail at zt, body to zn, ogive nose to zp.
 * o: { glow (nose intensity), tail (nozzle and fins), fins: [n, span, len], canards: [n, span, len],
 *      bands: [t...] (dark bands along the body, 0..1), cyan (a cyan guidance ring), body (material) }
 */
export function missile(r, zt, zn, zp, x, y, o = {}) {
  const M = R.mats();
  const g = K.group();
  g.add(R.zTube(r, zt, zn, o.body ?? M.plate2, x, y, 20));
  // ogive warhead: a steel seeker collar, a painted orange warhead (shaded metal) and a glowing tip
  const l = zp - zn, c = Math.min(0.012, l * 0.12), z0 = zn + c * 0.5, k = 0.6;
  g.add(zLathe([[r * 0.6, 0], [r * 1.02, 0], [r * 1.02, c], [r * 0.6, c]], M.steelLight, zn - c * 0.5, x, y));
  g.add(zLathe([[0, 0], [r * 0.99, 0], [r * 0.96, l * 0.2], [r * 0.86, l * 0.4], [r * 0.66, l * k], [0, l * k]], warheadMat(), z0, x, y, 24));
  g.add(zLathe([[r * 0.68, 0], [r * 0.7, 0.004], [r * 0.6, 0.007], [0, 0.007]], M.dark, z0 + l * k - 0.004, x, y));
  const tip = zLathe([[0, 0], [r * 0.6, 0], [r * 0.5, l * 0.12], [r * 0.3, l * 0.27], [r * 0.08, l * 0.38], [0, l * (1 - k)]], R.lit(0xff7414, o.glow ?? 1.4), z0 + l * k + 0.003, x, y);
  tip.userData.noShadow = true;
  g.add(tip);
  for (const t of o.bands ?? [0.35]) g.add(R.zRing(r + 0.004, 0.012, zt + (zn - zt) * t, M.dark, x, y, 20, 0.003));
  if (o.cyan) { const ring = R.zRing(r + 0.003, 0.008, zn - 0.03, R.lit('cyan', 3), x, y, 20, 0.002); ring.userData.noShadow = true; g.add(ring); }
  if (o.tail) g.add(R.zTube(r * 0.62, zt - 0.022, zt, M.dark, x, y, 14, r * 0.78));
  if (o.fins) g.add(finSet(o.fins[0], r, o.fins[1], o.fins[2], zt + 0.004, x, y, Math.PI / 4, M.plate2));
  if (o.canards) g.add(finSet(o.canards[0], r, o.canards[1], o.canards[2], zn - 0.07, x, y, Math.PI / 4, M.plate2, 0.006));
  return g;
}

/** Launch-tube socket in a face at z (facing +Z): octagonal armoured lip, steel ring, dark bore around the missile. */
export function socket(rt, z, x, y) {
  const M = R.mats();
  return K.group(
    R.zRing(rt + 0.014, 0.026, z, M.plate2, x, y, 8, 0.006),
    R.zRing(rt + 0.005, 0.014, z + 0.02, M.steelLight, x, y, 24, 0.003),
    R.zTube(rt + 0.002, z - 0.04, z + 0.03, M.black, x, y, 20),
  );
}

/**
 * Armoured launcher box: a dark core; a stepped roof (deck, light spine with an orange strip, side plates with
 * cyan bars, bolts, a hatch); a hood (brow, chin and cheek lips) that frames the recessed launch face; on each side
 * a cheek of three stepped plates (lit vents, an orange L strip, bolts, a skirt plate); a rear box with lit vents.
 * o: { w, h, d, z (centre), y0, cheek, hood (how far the frame reaches past the face), exhaust (rear grille) }.
 */
export function pod(o = {}) {
  const M = R.mats();
  const w = o.w ?? 0.36, h = o.h ?? 0.28, d = o.d ?? 0.46, z = o.z ?? -0.03, y0 = o.y0 ?? 0.07;
  const ch = o.cheek ?? 0.05, hood = o.hood ?? 0.05;
  const g = K.group();
  const zf = z + d / 2, zb = z - d / 2, yt = y0 + h;
  g.add(R.cbox(w, h, d, M.plateDark, { c: 0.045, b: 0.018 }, 0, y0, z));
  // recessed launch face
  g.add(R.cbox(w - 0.03, h - 0.03, 0.02, M.dark, { c: 0.03, b: 0.006 }, 0, y0 + 0.015, zf + 0.004));
  // hood: brow over the face and a chin under it
  g.add(K.at(R.slab([[zf - 0.08, yt - 0.05], [zf + hood, yt - 0.045], [zf + hood + 0.005, yt - 0.015], [zf + hood - 0.03, yt + 0.02], [zf - 0.08, yt + 0.02]], w + 0.012, M.plate2, 0.01), 0, 0, 0));
  g.add(R.onFace(R.strip(w * 0.5, 0.013, 'orange'), [0, yt - 0.03, zf + hood + 0.006], [0, 0, 1]));
  g.add(K.at(R.slab([[zf - 0.06, y0 - 0.008], [zf + hood - 0.015, y0 - 0.004], [zf + hood, y0 + 0.02], [zf - 0.06, y0 + 0.03]], w * 0.9, M.plate2, 0.008), 0, 0, 0));
  // roof deck, spine, side plates, hatch
  g.add(R.cbox(w * 0.95, 0.032, d * 0.84, M.plate2, { c: 0.03, b: 0.012, taper: 0.08 }, 0, yt - 0.012, z - d * 0.05));
  const spW = w * 0.46, spD = d * 0.56, spZ = z - d * 0.1;
  g.add(R.cbox(spW, 0.05, spD, M.plate, { c: 0.02, b: 0.014, taper: 0.2, taperX: false }, 0, yt + 0.018, spZ));
  g.add(R.cbox(spW * 0.6, 0.012, spD * 0.42, M.plate2, { c: 0.008, b: 0.004 }, 0, yt + 0.066, spZ - spD * 0.1));
  { const s = R.strip(spW * 0.6, 0.018, 'orange'); R.onFace(s, [0, yt + 0.044, spZ + spD * 0.5 - 0.012], [0, 0.6, 0.8]); g.add(s); }
  g.add(R.bolts([-spW * 0.32, yt + 0.069, spZ - spD * 0.36], [spW * 0.32, yt + 0.069, spZ - spD * 0.36], 3, [0, 1, 0], 0.006));
  g.add(R.bolts([-spW * 0.32, yt + 0.069, spZ + spD * 0.3], [spW * 0.32, yt + 0.069, spZ + spD * 0.3], 3, [0, 1, 0], 0.006));
  for (const sx of [-1, 1]) {
    g.add(R.cbox(w * 0.2, 0.028, d * 0.5, M.plate2, { c: 0.012, b: 0.008, taper: 0.15 }, sx * (spW / 2 + w * 0.12), yt + 0.016, z - d * 0.1));
    const c = R.strip(0.05, 0.011, 'cyan', { depth: 0.008 });
    R.onFace(c, [sx * (spW / 2 + w * 0.12), yt + 0.032, z - d * 0.35], [0, 0.55, -0.83]); g.add(c);
    // vent pair on the deck beside the spine, front
    g.add(R.onFace(R.vents(0.05, 0.05, 3, { vertical: true }), [sx * (spW / 2 + w * 0.12), yt + 0.021, z + d * 0.22], [0, 1, 0]));
  }
  // side cheeks: three stepped plates, reaching forward to frame the face
  const zc0 = zb - 0.02, zc1 = zf + hood;
  const hex = (z0, z1, ya, yb, k) => [[z0, ya + k * 0.6], [z1 - k, ya], [z1, ya + k], [z1, yb - k], [z1 - k, yb], [z0 + k * 0.8, yb], [z0, yb - k * 0.8]];
  for (const sx of [-1, 1]) {
    const n = [sx, 0, 0];
    g.add(K.at(R.slab(hex(zc0, zc1, y0 - 0.005, yt + 0.01, 0.06), ch, M.plate2, 0.014), sx * (w / 2 + ch / 2 - 0.01), 0, 0));
    const xd = sx * (w / 2 + ch - 0.002), xo2 = sx * (w / 2 + ch + 0.012);
    g.add(K.at(R.slab(hex(zc0 + 0.025, zc1 - 0.025, y0 + 0.03, yt - 0.012, 0.05), 0.016, M.plateDark, 0.005), xd, 0, 0));
    const yo0 = y0 + 0.06, yo1 = yt - 0.025, zo0 = zc0 + 0.05, zo1 = zc1 - 0.05;
    g.add(K.at(R.slab(hex(zo0, zo1, yo0, yo1, 0.04), 0.024, M.plate, 0.009), xo2, 0, 0));
    g.add(K.at(R.slab([[zc0 + 0.04, y0 - 0.012], [zc1 - 0.03, y0 - 0.012], [zc1 - 0.06, y0 + 0.045], [zc0 + 0.06, y0 + 0.045]], 0.02, M.plate2, 0.006), sx * (w / 2 + ch - 0.004), 0, 0));
    const xs = sx * (w / 2 + ch + 0.024), xk = sx * (w / 2 + ch + 0.007);
    const zm = (zo0 + zo1) / 2, ym = (yo0 + yo1) / 2;
    g.add(R.onFace(R.inset(0.12, (yo1 - yo0) * 0.5, M.plate2, { c: 0.01 }), [xs, ym + (yo1 - yo0) * 0.25, zm + 0.06], n));
    g.add(R.onFace(R.vents(0.075, 0.05, 3, { vertical: true, slotLit: 'cyan' }), [xs, ym + 0.035, zm - 0.09], n));
    g.add(R.onFace(R.bentStrip(0.08, 0.05, 0.012, 'orange', { dx: sx < 0 ? -1 : 1, dy: 1 }), [xs, yo0 + 0.022, zo1 - 0.035], n));
    g.add(R.onFace(R.strip(0.08, 0.012, 'cyan'), [xk, y0 + 0.02, (zc0 + zc1) / 2], n));
    g.add(R.bolts([xs, yo1 - 0.013, zo0 + 0.03], [xs, yo1 - 0.013, zo1 - 0.03], 4, n, 0.0055));
    g.add(R.bolts([xs, yo0 + 0.012, zo0 + 0.02], [xs, yo0 + 0.012, zo0 + 0.07], 2, n, 0.005));
  }
  // rear: armour box with lit exhaust vents and a cyan strip
  g.add(R.cbox(w * 0.74, h * 0.66, 0.04, M.plate2, { c: 0.022, b: 0.01 }, 0, y0 + h * 0.17, zb - 0.012));
  if (o.exhaust) {
    g.add(R.onFace(R.vents(w * 0.56, h * 0.34, 5, { slotLit: 'orange' }), [0, y0 + h * 0.74, zb - 0.032], [0, 0, -1]));
  } else {
    g.add(R.onFace(R.vents(w * 0.5, 0.06, 4, { lit: 'orange' }), [0, y0 + h * 0.72, zb - 0.032], [0, 0, -1]));
  }
  g.add(R.onFace(R.strip(w * 0.32, 0.012, 'cyan'), [0, y0 + h * 0.28, zb - 0.032], [0, 0, -1]));
  g.add(R.bolts([-w * 0.3, y0 + h * 0.78, zb - 0.033], [-w * 0.3, y0 + h * 0.26, zb - 0.033], 3, [0, 0, -1], 0.006));
  g.add(R.bolts([w * 0.3, y0 + h * 0.78, zb - 0.033], [w * 0.3, y0 + h * 0.26, zb - 0.033], 3, [0, 0, -1], 0.006));
  return { g, zf, zb, y0, yt, top: yt + 0.07, W: w + 2 * ch + 0.05 };
}

/** Trunnion cradle: a mount block on the yoke, a cross bar under the load and a bolted trunnion hub at each side
 *  (at half width hw, height hy, depth hz) on a sloped bracket. */
export function cradle(hw, hy, hz, o = {}) {
  const M = R.mats();
  const g = K.group();
  const yb = o.yb ?? 0.05;
  g.add(R.cbox(o.blockW ?? 0.24, o.blockH ?? 0.03, o.blockD ?? 0.24, M.dark, { c: 0.02, b: 0.008 }, 0, yb, hz));
  g.add(R.cbox(hw * 2 + 0.02, 0.03, 0.08, M.plateDark, { c: 0.012, b: 0.006 }, 0, yb, hz));
  for (const sx of [-1, 1]) {
    const x = sx * (hw + 0.02);
    // bracket: a thick sloped plate from the cross bar up to the hub
    g.add(K.at(R.slab([[hz - 0.075, yb], [hz + 0.075, yb], [hz + 0.05, hy + 0.02], [hz - 0.05, hy + 0.02]], 0.028, M.plate2, 0.008), x, 0, 0));
    const hub = R.drum(0.058, 0.03, M.dark, 8, 0.008); hub.rotation.z = -sx * Math.PI / 2; hub.position.set(x + sx * 0.008, hy, hz); g.add(hub);
    const cap = R.drum(0.036, 0.016, M.steel, 12, 0.005); cap.rotation.z = -sx * Math.PI / 2; cap.position.set(x + sx * 0.036, hy, hz); g.add(cap);
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * Math.PI * 2; g.add(R.onFace(R.bolt(0.0055), [x + sx * 0.039, hy + Math.sin(a) * 0.047, hz + Math.cos(a) * 0.047], [sx, 0, 0])); }
    g.add(R.onFace(R.strip(0.04, 0.009, 'orange', { vertical: true }), [x + sx * 0.0145, yb + 0.045, hz + 0.05], [sx, 0, 0]));
  }
  return g;
}

/** One honeycomb launch face of cols x rows hexagonal cells (pointy top) at z, centred on (cx, cy). */
export function honeycomb(cols, rows, rc, z, cx, cy, len = 0) {
  const M = R.mats();
  const g = K.group();
  const px = rc * Math.sqrt(3), py = rc * 1.5, cells = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = cx + (i - (cols - 1) / 2 + (j % 2 ? 0.25 : -0.25)) * px, y = cy + ((rows - 1) / 2 - j) * py;
    const cell = R.drum(rc * 0.97, len + 0.03, (i + j) % 3 ? M.plate2 : M.plate, 6, 0.004);
    cell.rotation.set(Math.PI / 2, 0, 0); cell.position.set(x, y, z - 0.03);
    // pointy top: the drum's flat side faces +Z before the tilt; after rotateX it faces -y, so a pointy top needs no roll
    g.add(cell);
    const zf = z + len;
    g.add(R.zTube(rc * 0.66, zf - 0.04, zf + 0.002, M.black, x, y, 14));
    g.add(R.zRing(rc * 0.76, 0.01, zf - 0.008, M.steelLight, x, y, 14, 0.002));
    const tip = K.lathe([[0, 0], [rc * 0.5, 0], [rc * 0.46, 0.012], [rc * 0.25, 0.024], [0, 0.03]], R.lit(0xff7414, 0.9), 10);
    tip.geometry.rotateX(Math.PI / 2); tip.position.set(x, y, zf - 0.024);
    tip.userData.noShadow = true;
    g.add(tip);
    cells.push([x, y]);
  }
  return { g, cells, w: (cols + 0.5) * px, h: (rows - 1) * py + rc * 2 };
}

/** A cradle clamp around a z-axis body of radius r at z: a bolted band with side jaws down to a rail bed at yb. */
export function clamp(r, z, y, yb, l = 0.04) {
  const M = R.mats();
  const g = K.group();
  g.add(R.zRing(r + 0.014, l, z - l / 2, M.dark, 0, y, 24, 0.006));
  g.add(R.zRing(r + 0.018, 0.01, z - 0.005, M.steelLight, 0, y, 24, 0.003));
  for (const sx of [-1, 1]) {
    g.add(R.cbox(0.03, y - yb + 0.02, l + 0.016, M.plate2, { c: 0.008, b: 0.005 }, sx * (r + 0.01), yb, z));
    g.add(R.bolts([sx * (r + 0.026), y - 0.02, z - l * 0.3], [sx * (r + 0.026), y - 0.02, z + l * 0.3], 2, [sx, 0, 0], 0.005));
  }
  g.add(R.cbox(0.05, 0.022, l + 0.01, M.plate2, { c: 0.008, b: 0.004 }, 0, y + r + 0.006, z));
  g.add(R.onFace(R.bolt(0.006), [0, y + r + 0.03, z], [0, 1, 0]));
  return g;
}

/** Radar: a mast with a tilted phased-array panel (cyan cells in a dark frame) and two whip antennas. */
export function radar(x, y, z) {
  const M = R.mats();
  const g = K.group();
  g.add(R.cbox(0.07, 0.03, 0.07, M.dark, { c: 0.012, b: 0.006 }, x, y, z));
  g.add(K.cyl(0.016, 0.02, 0.09, M.steel, 10, x, y + 0.03, z));
  g.add(R.cbox(0.05, 0.02, 0.05, M.plate2, { c: 0.008 }, x, y + 0.11, z));
  const p = K.group();
  p.add(R.cbox(0.24, 0.12, 0.024, M.plate2, { c: 0.02, b: 0.006 }, 0, -0.06, 0));
  p.add(R.cbox(0.22, 0.1, 0.01, M.black, { c: 0.016, b: 0.003 }, 0, -0.05, 0.012));
  for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) {
    const c = R.cbox(0.026, 0.022, 0.006, R.lit('cyan', 2.4), { c: 0.004, b: 0.0015 }, (i - 2.5) * 0.034, -0.011 - 0.03 + (1 - j) * 0.03, 0.017);
    c.userData.noShadow = true; p.add(c);
  }
  p.add(R.cbox(0.2, 0.1, 0.02, M.dark, { c: 0.016, b: 0.005 }, 0, -0.05, -0.02));
  p.add(R.onFace(R.strip(0.12, 0.01, 'orange'), [0, 0.0, -0.031], [0, 0, -1]));
  p.rotation.x = -0.35;
  p.position.set(x, y + 0.175, z + 0.01);
  g.add(p);
  for (const sx of [-1, 1]) {
    g.add(K.rod([x + sx * 0.03, y + 0.03, z - 0.03], [x + sx * 0.05, y + 0.21, z - 0.05], 0.004, M.steelLight, 6));
    const t = K.sphere(0.008, R.lit('orange', 3), x + sx * 0.05, y + 0.21, z - 0.05, 8); t.userData.noShadow = true; g.add(t);
  }
  return g;
}

/** Painted orange warhead metal (shaded, worn): R.mats().accent. */
export function warheadMat() { return R.mats().accent; }

// ---------------------------------------------------------------- rails, capacitors, struts (from the Railgun)

/** A slab following two height functions of z (bottom f0, top f1) from zA to zB, width wid, centred at x. */
export function along(zA, zB, f0, f1, wid, x, mat, b = 0.004) {
  const s = R.slab([[zA, f0(zA)], [zB, f0(zB)], [zB, f1(zB)], [zA, f1(zA)]], wid, mat, b);
  return K.at(s, x, 0, 0);
}

/**
 * One armoured rail along +Z from z0 to z1, centred on (x, y), width w, height h (shrinking by `taper` toward
 * the front). s = the outward side (+1 / -1). A dark core with a light chamfered top cap, a bright conductor
 * face toward the channel, a dark under-skirt and a row of stepped outer armour plates with seams, bolts,
 * cyan windows and vents.
 */
export function rail(o) {
  const M = R.mats();
  const g = K.group();
  const { x, y, z0, z1, w, h, s } = o;
  const tp = o.taper ?? 0, L = z1 - z0;
  const hz = (z) => h * (1 - tp * Math.min(1, Math.max(0, (z - z0) / L)));
  const top = (z) => y + hz(z) / 2, bot = (z) => y - hz(z) / 2;
  // core with a chamfered nose
  const c = Math.min(0.02, hz(z1) * 0.25);
  g.add(K.at(R.slab([[z0, bot(z0)], [z1 - c * 0.6, bot(z1)], [z1, bot(z1) + c], [z1, top(z1) - c], [z1 - c, top(z1)], [z0, top(z0)]], w, M.plateDark, 0.007), x, 0, 0));
  // top cap (light plate, the bright face seen from above), a dark seam line along its outer edge
  g.add(along(z0 + 0.012, z1 - 0.03, (z) => top(z) - 0.004, (z) => top(z) + 0.014, w + 0.006, x + s * 0.002, M.plate, 0.005));
  g.add(along(z0 + 0.03, z1 - 0.06, (z) => top(z) + 0.012, (z) => top(z) + 0.019, w * 0.42, x + s * w * 0.12, M.plate2, 0.003));
  // conductor face toward the channel
  g.add(along(z0 + 0.01, z1 - 0.012, (z) => bot(z) + hz(z) * 0.16, (z) => top(z) - hz(z) * 0.1, 0.008, x - s * (w / 2 + 0.002), M.steelLight, 0.002));
  // under-skirt
  g.add(along(z0 + 0.02, z1 - 0.04, (z) => bot(z) - 0.012, (z) => bot(z) + 0.004, w + 0.004, x, M.dark, 0.004));
  // outer armour plates in segments (seams between them), alternating cyan windows and vents
  const n = o.segs ?? Math.max(2, Math.round((L - 0.06) / 0.11));
  const za0 = z0 + (o.plateStart ?? 0.03), segL = (z1 - 0.05 - za0) / n;
  const xo = x + s * (w / 2 + 0.006), xf = x + s * (w / 2 + 0.013);
  for (let i = 0; i < n; i++) {
    const za = za0 + i * segL, zb = za + segL - 0.012, zm = (za + zb) / 2, hm = hz(zm);
    g.add(along(za, zb, (z) => bot(z) + hz(z) * 0.12, (z) => top(z) - hz(z) * 0.1, 0.014, xo, i % 2 ? M.plate2 : M.plate, 0.005));
    if (o.windows !== false && hm > 0.05) {
      if (i % 2 === 0) g.add(R.onFace(R.strip(segL * 0.5, Math.min(0.013, hm * 0.14), 'cyan'), [xf, y + hm * 0.05, zm], [s, 0, 0]));
      else g.add(R.onFace(R.vents(segL * 0.5, hm * 0.38, 4, { vertical: true }), [xf, y + hm * 0.02, zm], [s, 0, 0]));
    }
    const br = Math.min(0.0055, hm * 0.06);
    g.add(R.bolts([xf, top(za) - hz(za) * 0.17, za + 0.012], [xf, top(zb) - hz(zb) * 0.17, zb - 0.012], 2, [s, 0, 0], br));
    g.add(R.bolts([xf, bot(za) + hz(za) * 0.19, za + 0.012], [xf, bot(zb) + hz(zb) * 0.19, zb - 0.012], 2, [s, 0, 0], br));
  }
  return { g, hz, top, bot };
}

/**
 * A rail pair along +Z: two rails at x +- sep/2 with a glowing channel between them (black floor, a cyan
 * strip and a row of glowing armature segments), a spine underneath, clamp frames, accelerator rings and a
 * muzzle frame. o: { x, y, z0, z1, sep, w, h, taper, segs, clamps: [t], bridges: [t], rings: [t], muzzle,
 * windows, plateStart }. Returns { g, muzzle: [x, y, z], hz, W (outer width), H (rail height at z0) }.
 */
export function railPair(o) {
  const M = R.mats();
  const g = K.group();
  const x = o.x ?? 0, y = o.y, z0 = o.z0, z1 = o.z1, sep = o.sep, w = o.w, h = o.h;
  const L = z1 - z0, mL = o.muzzleL ?? Math.max(0.06, h * 0.75);
  const rz1 = z1 - 0.01;
  const rails = [-1, 1].map((s) => rail({ x: x + s * sep / 2, y, z0, z1: rz1, w, h, s, taper: o.taper, segs: o.segs, windows: o.windows, plateStart: o.plateStart }));
  for (const r of rails) g.add(r.g);
  const { hz, top, bot } = rails[0];
  const gap = sep - w - 0.004, W = sep + w + 0.03;
  // spine under both rails
  g.add(along(z0 + 0.01, rz1 - mL * 0.5, (z) => bot(z) - 0.032, (z) => bot(z) - 0.006, sep + w - 0.012, x, M.plateDark, 0.008));
  g.add(along(z0 + 0.04, rz1 - mL, (z) => bot(z) - 0.042, (z) => bot(z) - 0.028, (sep + w) * 0.55, x, M.dark, 0.004));
  // the channel: black floor, glowing strip, armature segments
  g.add(along(z0, rz1 - 0.004, (z) => bot(z) + 0.0, (z) => bot(z) + hz(z) * 0.22, gap + 0.004, x, M.black, 0.002));
  g.add(glow(along(z0 + 0.01, rz1 - 0.01, (z) => bot(z) + hz(z) * 0.22, (z) => bot(z) + hz(z) * 0.3, gap * 0.55, x, R.lit('cyan', 3.2), 0.001)));
  const nA = Math.max(3, Math.round((L - mL - 0.04) / (o.segStep ?? 0.062)));
  for (let i = 0; i < nA; i++) {
    const z = z0 + 0.04 + (i + 0.5) * (L - mL - 0.06) / nA, hh = hz(z);
    g.add(glow(R.cbox(gap * 0.74, Math.max(0.012, hh * 0.2), 0.03, R.lit('cyan', 3.8), { c: 0.004, b: 0.002 }, x, y + hh * 0.2, z)));
    // dark winding bars across the channel floor between the segments
    g.add(R.cbox(gap + 0.002, hh * 0.12, 0.008, M.steel, { c: 0.002, b: 0.001 }, x, bot(z) + hh * 0.12, z + (L - mL - 0.06) / nA / 2));
  }
  // clamp frames (U frames under and beside the rails, an optional bridge over the top)
  const frame = (t, l, bridge, lit) => {
    const z = z0 + L * t, hh = hz(z), Wf = W + 0.012;
    g.add(R.cbox(Wf, 0.026, l, M.dark, { c: 0.01, b: 0.005 }, x, bot(z) - 0.045, z));
    for (const s of [-1, 1]) {
      const xc = x + s * (Wf / 2 - 0.012);
      g.add(R.cbox(0.026, hh + 0.06, l, M.dark, { c: 0.008, b: 0.005 }, xc, bot(z) - 0.045, z));
      g.add(R.cbox(0.012, hh * 0.7, l * 0.6, M.plate2, { c: 0.004, b: 0.003 }, xc + s * 0.012, y - hh * 0.35, z));
      g.add(R.bolts([xc + s * 0.019, top(z) + 0.004, z], [xc + s * 0.019, bot(z) - 0.03, z], 3, [s, 0, 0], 0.0055));
      if (lit) g.add(R.onFace(R.strip(l * 0.45, 0.008, lit, { depth: 0.006 }), [xc + s * 0.014, top(z) + 0.004, z], [0, 1, 0]));
    }
    if (bridge) {
      g.add(R.cbox(Wf, 0.02, l * 0.8, M.plate2, { c: 0.008, b: 0.005 }, x, top(z) + 0.014, z));
      g.add(R.bolts([x - Wf * 0.3, top(z) + 0.034, z], [x + Wf * 0.3, top(z) + 0.034, z], 3, [0, 1, 0], 0.005));
    }
  };
  for (const t of o.clamps ?? []) frame(t, 0.04, (o.bridges ?? []).includes(t), (o.litClamps ?? []).includes(t) ? 'orange' : null);
  // accelerator rings: a chamfered collar around the whole pair with a glowing cyan band and bolts
  for (const t of o.rings ?? []) {
    const z = z0 + L * t, hh = hz(z), Wr = W + 0.03, Hr = hh + 0.07, l = o.ringL ?? 0.036;
    g.add(R.cbox(Wr, Hr, l, M.dark, { c: 0.022, b: 0.006 }, x, y - Hr / 2 - 0.006, z));
    g.add(R.cbox(Wr - 0.02, Hr - 0.02, l + 0.014, M.steel, { c: 0.016, b: 0.004 }, x, y - Hr / 2 + 0.004, z));
    g.add(glow(R.cbox(Wr + 0.008, Hr + 0.008, 0.008, R.lit('cyan', 3.4), { c: 0.024, b: 0.002 }, x, y - Hr / 2 - 0.01, z)));
    for (const s of [-1, 1]) g.add(R.onFace(R.bolt(0.005), [x + s * (Wr / 2 + 0.001), y + hh * 0.2, z + l * 0.3], [s, 0, 0]));
  }
  // muzzle frame: side blocks, floor and roof around the rail ends, a steel face plate, a glowing opening
  if (o.muzzle !== false) {
    const hh = hz(z1 - mL / 2), zc = z1 - mL / 2, Wm = W + 0.024, Hm = hh + 0.05;
    const yb = y - Hm / 2;
    for (const s of [-1, 1]) {
      g.add(R.cbox(0.034, Hm, mL, M.plateDark, { c: 0.012, b: 0.007 }, x + s * (Wm / 2 - 0.017), yb, zc));
      g.add(R.onFace(R.strip(mL * 0.55, 0.011, 'orange'), [x + s * (Wm / 2 + 0.001), y + hh * 0.12, zc], [s, 0, 0]));
      g.add(R.onFace(R.vents(mL * 0.55, hh * 0.3, 3, { vertical: true }), [x + s * (Wm / 2 + 0.001), y - hh * 0.22, zc], [s, 0, 0]));
    }
    g.add(R.cbox(Wm, 0.026, mL, M.plateDark, { c: 0.01, b: 0.006 }, x, yb, zc));
    g.add(R.cbox(Wm, 0.024, mL * 0.9, M.plate2, { c: 0.01, b: 0.006, taper: 0.06 }, x, y + hh / 2 + 0.002, zc - mL * 0.03));
    g.add(R.cbox(Wm * 0.5, 0.01, mL * 0.5, M.plate, { c: 0.004, b: 0.003 }, x, y + hh / 2 + 0.026, zc - mL * 0.1));
    // face plate: a steel frame around the opening
    g.add(R.cbox(Wm - 0.006, 0.016, 0.012, M.steel, { c: 0.006, b: 0.003 }, x, y + hh / 2 + 0.006, z1 + 0.004));
    g.add(R.cbox(Wm - 0.006, 0.016, 0.012, M.steel, { c: 0.006, b: 0.003 }, x, yb + 0.006, z1 + 0.004));
    for (const s of [-1, 1]) g.add(R.cbox(0.016, Hm - 0.01, 0.012, M.steel, { c: 0.005, b: 0.003 }, x + s * (Wm / 2 - 0.012), yb + 0.005, z1 + 0.004));
    g.add(R.cbox(Wm - 0.04, Hm - 0.04, 0.004, M.bore, { c: 0.004, b: 0.001 }, x, yb + 0.02, z1 + 0.001));
    g.add(glow(R.cbox(gap * 0.5, hh * 0.62, 0.006, R.lit('cyan', 4), { c: 0.003, b: 0.001 }, x, y - hh * 0.31, z1 + 0.002)));
    g.add(R.bolts([x - Wm * 0.36, y + hh / 2 + 0.014, z1 + 0.011], [x + Wm * 0.36, y + hh / 2 + 0.014, z1 + 0.011], 3, [0, 0, 1], 0.0045));
  }
  const H = h;
  return { g, muzzle: [x, y, z1 + 0.012], hz, top, bot, W, H, mL };
}

/** The breech collar where the rails leave the housing: a chamfered armoured frame with bolts and markers. */
export function breech(z, y, w, h) {
  const M = R.mats();
  const g = K.group();
  g.add(R.cbox(w, h, 0.06, M.plate2, { c: 0.04, b: 0.012 }, 0, y - h / 2, z + 0.01));
  g.add(R.cbox(w * 0.82, h * 0.78, 0.022, M.plateDark, { c: 0.03, b: 0.006 }, 0, y - h * 0.39, z + 0.045));
  g.add(R.cbox(w * 0.9, 0.014, 0.05, M.plate, { c: 0.006, b: 0.004 }, 0, y + h / 2 - 0.004, z + 0.005));
  for (const sx of [-1, 1]) {
    g.add(R.onFace(R.strip(0.03, 0.01, 'orange', { depth: 0.008 }), [sx * (w / 2 - 0.028), y - h / 2 + 0.032, z + 0.041], [0, 0, 1]));
    g.add(R.bolts([sx * (w / 2 - 0.02), y + h / 2 - 0.03, z + 0.041], [sx * (w / 2 - 0.02), y - h / 2 + 0.06, z + 0.041], 3, [0, 0, 1], 0.0055));
  }
  return g;
}

/**
 * A capacitor block standing on y = 0 (bottom centre at the origin), outer face toward x side s: a dark body,
 * a light lid with two steel terminals, a stepped outer panel with a cyan window and vents, an orange end strip.
 */
export function capBlock(s, bw, bh, bl, o = {}) {
  const M = R.mats();
  const g = K.group();
  g.add(R.cbox(bw, bh, bl, M.plateDark, { c: Math.min(0.014, bw * 0.2), b: 0.006 }, 0, 0, 0));
  g.add(R.cbox(bw * 0.92, 0.016, bl * 0.9, M.plate, { c: 0.008, b: 0.005, taper: 0.1 }, 0, bh - 0.004, 0));
  g.add(R.cbox(bw + 0.006, 0.014, bl + 0.006, M.dark, { c: 0.005, b: 0.003 }, 0, bh * 0.08, 0));
  const xo = s * (bw / 2 + 0.001);
  g.add(R.onFace(R.inset(bl * 0.76, bh * 0.56, M.plate2, { c: 0.01, d: 0.01 }), [xo, bh * 0.55, 0], [s, 0, 0]));
  g.add(R.onFace(R.strip(bl * 0.5, Math.min(0.013, bh * 0.12), o.window ?? 'cyan'), [xo + s * 0.011, bh * 0.66, 0], [s, 0, 0]));
  g.add(R.onFace(R.vents(bl * 0.5, bh * 0.16, 3), [xo + s * 0.011, bh * 0.44, 0], [s, 0, 0]));
  g.add(R.onFace(R.strip(bw * 0.5, 0.01, 'orange', { depth: 0.008 }), [0, bh * 0.72, bl / 2 + 0.001], [0, 0, 1]));
  g.add(R.onFace(R.vents(bw * 0.6, bh * 0.25, 3), [0, bh * 0.45, -bl / 2 - 0.001], [0, 0, -1]));
  for (const zz of [-bl * 0.26, bl * 0.26]) {
    g.add(K.cyl(0.012, 0.014, 0.022, M.steel, 10, 0, bh + 0.008, zz));
    g.add(K.cyl(0.016, 0.016, 0.008, M.dark, 10, 0, bh + 0.026, zz));
  }
  g.add(R.bolts([-bw * 0.3, bh + 0.012, 0], [bw * 0.3, bh + 0.012, 0], 2, [0, 1, 0], 0.0045));
  return g;
}

/** A slender upright capacitor cell on y = 0: socket, banded body with a cyan band, steel cap and terminal. */
export function capCellUp(r, h) {
  const M = R.mats();
  const g = K.group();
  g.add(R.cbox(r * 2.6, 0.014, r * 2.6, M.dark, { c: r * 0.6, b: 0.003 }, 0, 0, 0));
  g.add(K.cyl(r, r, h, M.plate2, 12, 0, 0.012, 0));
  for (const t of [0.12, 0.8]) g.add(K.cyl(r * 1.12, r * 1.12, 0.01, M.dark, 12, 0, 0.012 + h * t, 0));
  g.add(glow(K.cyl(r * 1.06, r * 1.06, 0.012, R.lit('cyan', 3.4), 12, 0, 0.012 + h * 0.5, 0)));
  g.add(K.cyl(r * 0.85, r * 1.02, 0.014, M.steel, 12, 0, 0.012 + h, 0));
  g.add(K.cyl(r * 0.3, r * 0.3, 0.014, M.steelLight, 6, 0, 0.026 + h, 0));
  return g;
}

/** A bracing strut from a to b: a dark sleeve, a bright rod and chamfered end blocks. */
export function strut(a, b, r) {
  const M = R.mats();
  const m = a.map((v, i) => v + (b[i] - v) * 0.5);
  return K.group(K.rod(a, m, r, M.dark, 10), K.rod(m, b, r * 0.62, M.steelLight, 8),
    R.cbox(r * 2.8, r * 2.8, r * 2.6, M.plate2, { c: r * 0.6, b: 0.003 }, a[0], a[1] - r * 1.4, a[2]),
    R.cbox(r * 2.4, r * 2.4, r * 2.2, M.plate2, { c: r * 0.5, b: 0.003 }, b[0], b[1] - r * 1.2, b[2]));
}

// ---------------------------------------------------------------- insulators, arcs, prongs, capacitor banks (from the Arc)

/**
 * Insulator stack along +Z: a dark core with n stacked faceted discs (light gunmetal, chamfered rims), a dark
 * spacer between them and a thin cyan glow ring in every other gap; heavy end flanges with bolts.
 * Returns the group; the stack runs from z0 to z0 + n * pitch. o: { shrink, legacyTilt (as zDrum) }.
 */
export function insulatorZ(r, n, pitch, z0, x = 0, y = 0, o = {}) {
  const M = R.mats();
  const g = K.group();
  const z1 = z0 + n * pitch;
  g.add(R.zTube(r * 0.55, z0 - 0.01, z1 + 0.01, M.dark, x, y, 12));
  for (let i = 0; i < n; i++) {
    const rr = r * (o.shrink ? 1 - o.shrink * i / Math.max(1, n - 1) : 1);
    const z = z0 + i * pitch + pitch * 0.12;
    g.add(zDrum(rr, pitch * 0.62, i % 2 ? M.plate2 : M.plate, z, x, y, 12, Math.min(0.008, pitch * 0.2), rr, o.legacyTilt));
    if (i < n - 1 && i % 2 === 0) g.add(noSh(R.zRing(rr * 0.72, pitch * 0.22, z + pitch * 0.7, R.lit('cyan', 3.2), x, y, 16, 0.001)));
  }
  // flanges at both ends: dark octagonal plates with a ring of bolts
  for (const [z, s] of [[z0 - 0.022, 1], [z1, -1]]) {
    g.add(zDrum(r * 1.12, 0.022, M.dark, z, x, y, 8, 0.006, r * 1.12, o.legacyTilt));
    for (let i = 0; i < 6; i++) {
      const a = (i + 0.5) / 6 * Math.PI * 2;
      g.add(R.onFace(R.bolt(0.0055), [x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9, s > 0 ? z0 : z1 + 0.022], [0, 0, s > 0 ? -1 : 1]));
    }
  }
  return g;
}

/** Vertical insulator stack standing on y = 0 (mast segment): n discs of radius r, pitch p. Returns { g, top }. */
export function insulatorY(r, n, p) {
  const M = R.mats();
  const g = K.group();
  const top = n * p + 0.02;
  g.add(K.cyl(r * 0.5, r * 0.5, top + 0.01, M.dark, 10, 0, 0, 0));
  for (let i = 0; i < n; i++) {
    const y = 0.015 + i * p;
    g.add(K.at(R.drum(r * (1 - 0.06 * i), p * 0.6, i % 2 ? M.plate2 : M.plate, 12, Math.min(0.006, p * 0.2)), 0, y, 0));
    if (i % 2 === 0 && i < n - 1) g.add(noSh(K.cyl(r * 0.7, r * 0.7, p * 0.3, R.lit('cyan', 3.2), 14, 0, y + p * 0.6, 0)));
  }
  return { g, top };
}

/** A jagged glowing filament from a to b; deterministic (white-blue, hot). */
export function arcBolt(a, b, seed = 3, amp = 0.025, n = 7, r = 0.004, color = ARC_WHITE, I = 5.5) {
  const rnd = K.rng(seed);
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, k = Math.sin(t * Math.PI);
    pts.push([a[0] + (b[0] - a[0]) * t + (rnd() - 0.5) * amp * k, a[1] + (b[1] - a[1]) * t + (rnd() - 0.35) * amp * 1.3 * k, a[2] + (b[2] - a[2]) * t + (rnd() - 0.5) * amp * k]);
  }
  const g = K.group();
  for (let i = 0; i < n; i++) g.add(noSh(K.rod(pts[i], pts[i + 1], r, R.lit(color, I), 5)));
  // nodes at the kinks so the filament has no gaps
  for (let i = 1; i < n; i++) g.add(noSh(K.sphere(r * 1.05, R.lit(color, I), ...pts[i], 6)));
  return g;
}

/** A main arc with a fainter cyan twin and a short side branch. */
export function arcPair(a, b, seed, amp = 0.03, n = 8, r = 0.0045) {
  const g = K.group(arcBolt(a, b, seed, amp, n, r), arcBolt(a, b, seed + 17, amp * 1.4, n, r * 0.55, R.LIGHT.cyan, 4));
  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  g.add(arcBolt(m, [m[0] + amp * 0.6, m[1] + amp * 1.4, m[2] + amp * 0.8], seed + 5, amp * 0.5, 3, r * 0.5, R.LIGHT.cyan, 4));
  return g;
}

/**
 * An electrode prong along +Z from z = 0 to len: an armoured bar (side profile tapering from h0 to h1 with a
 * chamfered, slightly raised tip), a light outer plate layered on each side with a cyan strip and bolts, a dark
 * top rib, and a glowing emitter tip (a short faceted point, never a ball). o: { w, h0, h1, tipLen, contact
 * ('in-left' | 'in-right' contact pad facing -x / +x), mat }.
 */
export function prong(len, o = {}) {
  const M = R.mats();
  const g = K.group();
  const w = o.w ?? 0.05, h0 = o.h0 ?? 0.09, h1 = o.h1 ?? 0.05, tl = o.tipLen ?? 0.05;
  const L = len - tl;
  // body: tapering armoured bar
  g.add(R.slab([[0, -h0 / 2], [L - 0.02, -h1 / 2], [L, -h1 / 2 + 0.008], [L, h1 / 2 + 0.006], [L - 0.03, h1 / 2 + 0.012], [L * 0.45, h0 / 2 - 0.004], [0, h0 / 2]], w, o.mat ?? M.plate2, 0.01));
  // layered outer plates on both sides (light, set on a dark seam)
  for (const sx of [-1, 1]) {
    const za = 0.03, zb = L * 0.72;
    const ya = (z) => -h0 / 2 + (h0 - h1) / 2 * (z / L) + 0.012, yb = (z) => h0 / 2 - (h0 - h1) / 2 * (z / L) - 0.012;
    g.add(K.at(R.slab([[za, ya(za)], [zb, ya(zb)], [zb, yb(zb)], [za, yb(za)]], 0.008, M.plateDark, 0.002), sx * (w / 2 + 0.003), 0, 0));
    const zc = za + 0.012, zd = zb - 0.012;
    g.add(K.at(R.slab([[zc, ya(zc) + 0.006], [zd - 0.015, ya(zd) + 0.006], [zd, ya(zd) + 0.02], [zd, yb(zd) - 0.006], [zc + 0.012, yb(zc) - 0.006], [zc, yb(zc) - 0.018]], 0.01, M.plate, 0.004), sx * (w / 2 + 0.009), 0, 0));
    const n = [sx, 0, 0], xs = sx * (w / 2 + 0.014);
    g.add(R.onFace(R.strip((zd - zc) * 0.55, 0.009, 'cyan', { depth: 0.006 }), [xs, -0.004, (zc + zd) / 2 + 0.01], n));
    g.add(R.bolts([xs, (ya(zc) + yb(zc)) / 2 + 0.018, zc + 0.012], [xs, (ya(zc) + yb(zc)) / 2 - 0.018, zc + 0.012], 2, n, 0.0048));
  }
  // dark rib along the top with an orange marker near the root
  g.add(R.cbox(w * 0.45, 0.012, L * 0.42, M.dark, { c: 0.004, b: 0.003 }, 0, h0 / 2 - 0.006, L * 0.24));
  g.add(R.onFace(R.strip(0.03, 0.008, 'orange', { depth: 0.005 }), [0, h0 / 2 + 0.007, 0.03], [0, 1, 0]));
  // steel tip block and the emitter point
  g.add(R.cbox(w * 0.9, h1 * 0.9, 0.022, M.steel, { c: 0.008, b: 0.004 }, 0, -h1 * 0.45 + 0.004, L + 0.005));
  if (!o.noTip) g.add(noSh(K.taper([[0, 0.004, L + 0.012], [0, 0.004, len]], Math.min(w, h1) * 0.32, 0.003, R.lit('cyan', 4.2), 8, 8)));
  if (o.horn) {
    // an inward horn at the tip: a steel claw block toward the other prong with a glowing contact point
    const sx = o.horn, hw = 0.022;
    g.add(R.cbox(hw + 0.01, h1 * 0.8, 0.045, M.steel, { c: 0.01, b: 0.004 }, sx * (w / 2 + hw / 2 - 0.005), -h1 * 0.4 + 0.004, L - 0.03));
    g.add(R.cbox(hw * 0.7, h1 * 0.5, 0.03, M.dark, { c: 0.006, b: 0.003 }, sx * (w / 2 + hw - 0.002), -h1 * 0.25 + 0.004, L - 0.03));
    g.add(noSh(K.taper([[sx * (w / 2 + hw + 0.002), 0.004, L - 0.03], [sx * (w / 2 + hw + 0.014), 0.004, L - 0.03]], 0.011, 0.002, R.lit(ARC_WHITE, 5), 8, 8)));
  }
  g.userData.tip = [0, 0.004, len];
  return g;
}

/** One capacitor can standing on y = 0: a faceted steel body, cyan charge band, dark cap with two terminals. */
export function capCan(r, h) {
  const M = R.mats();
  const g = K.group();
  g.add(R.drum(r, h, M.steel, 12, 0.006));
  g.add(K.at(R.drum(r * 1.06, 0.014, M.dark, 12, 0.004), 0, 0.012, 0));
  g.add(noSh(K.cyl(r * 1.02, r * 1.02, 0.01, R.lit('cyan', 3.2), 16, 0, h * 0.58, 0)));
  g.add(K.at(R.drum(r * 1.08, 0.016, M.dark, 12, 0.005), 0, h * 0.58 + 0.012, 0));
  g.add(K.at(R.drum(r * 1.04, 0.016, M.plateDark, 12, 0.005), 0, h - 0.004, 0));
  for (const sx of [-1, 1]) {
    g.add(K.cyl(r * 0.16, r * 0.2, 0.022, M.steelLight, 6, sx * r * 0.45, h + 0.01, 0));
    g.add(K.at(R.drum(r * 0.26, 0.008, M.dark, 6, 0.002), sx * r * 0.45, h + 0.026, 0));
  }
  return g;
}

/**
 * Capacitor bank standing on y = 0: a heavy armoured tray (dark floor, light side walls with vents, an orange
 * strip and bolts on the front) holding nx x nz cans. Returns { g, w, d, h }.
 */
export function capBank(nx, nz, r, h, o = {}) {
  const M = R.mats();
  const g = K.group();
  const gap = r * 0.45, w = nx * 2 * r + (nx + 1) * gap + 0.02, d = nz * 2 * r + (nz + 1) * gap + 0.02;
  const wh = h * (o.wall ?? 0.5);
  g.add(R.cbox(w, 0.03, d, M.dark, { c: 0.014, b: 0.006 }, 0, 0, 0));
  // walls
  for (const sx of [-1, 1]) {
    g.add(R.cbox(0.022, wh, d, M.plate2, { c: 0.01, b: 0.006, taper: 0.06 }, sx * (w / 2 - 0.011), 0.02, 0));
    g.add(R.onFace(R.vents(d * 0.55, wh * 0.4, 4, { vertical: true, slotLit: o.lit ?? null }), [sx * (w / 2 + 0.001), 0.02 + wh * 0.72, 0], [sx, 0, 0]));
    g.add(R.bolts([sx * (w / 2 + 0.001), 0.02 + wh * 0.2, -d / 2 + 0.02], [sx * (w / 2 + 0.001), 0.02 + wh * 0.2, d / 2 - 0.02], 3, [sx, 0, 0], 0.005));
  }
  for (const sz of [-1, 1]) {
    g.add(R.cbox(w - 0.03, wh * 0.8, 0.02, M.plate, { c: 0.008, b: 0.005 }, 0, 0.02, sz * (d / 2 - 0.01)));
    g.add(R.onFace(R.strip(w * 0.5, 0.012, sz > 0 ? 'orange' : 'cyan'), [0, 0.02 + wh * 0.5, sz * (d / 2 + 0.001)], [0, 0, sz]));
  }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = -w / 2 + 0.01 + gap + r + i * (2 * r + gap), z = -d / 2 + 0.01 + gap + r + j * (2 * r + gap);
    g.add(K.at(capCan(r, h), x, 0.025, z));
  }
  return { g, w, d, h: h + 0.05 };
}

/** The front emitter block of every Arc head: a chamfered armoured frame with an inset plate and markers. */
export function emitterBlock(z, y, w, h, o = {}) {
  const M = R.mats();
  const g = K.group();
  g.add(R.cbox(w, h, 0.06, M.plate2, { c: 0.04, b: 0.012 }, 0, y - h / 2, z + 0.01));
  g.add(R.cbox(w * 0.84, h * 0.8, 0.02, M.plateDark, { c: 0.03, b: 0.006 }, 0, y - h * 0.4, z + 0.045));
  for (const sx of [-1, 1]) {
    g.add(R.onFace(R.strip(0.03, 0.01, 'orange', { depth: 0.007 }), [sx * (w / 2 - 0.03), y - h / 2 + 0.03, z + 0.041], [0, 0, 1]));
    g.add(R.bolts([sx * (w / 2 - 0.02), y + h / 2 - 0.025, z + 0.041], [sx * (w / 2 - 0.02), y - h / 2 + 0.06, z + 0.041], 3, [0, 0, 1], 0.005));
  }
  if (o.vent !== false) g.add(R.onFace(R.vents(w * 0.32, 0.04, 4, { slotLit: 'cyan' }), [0, y + h / 2 - 0.03, z + 0.056], [0, 0, 1]));
  return g;
}

/** Side capacitor block (cheek-mounted, the Gunner's ammo-drum place): an armoured box with three cans. */
export function sideCaps(sx, x, y, z) {
  const M = R.mats();
  const g = K.group();
  const b = capBank(1, 3, 0.03, 0.11, { lit: 'cyan', wall: 0.55 });
  g.add(K.at(b.g, x, y, z));
  // a heavy mount bracket back to the housing
  g.add(R.cbox(0.05, 0.05, b.d * 0.6, M.dark, { c: 0.01, b: 0.005 }, x - sx * (b.w / 2 + 0.01), y + 0.01, z));
  return { g, w: b.w, d: b.d, top: y + b.h };
}

// ---------------------------------------------------------------- lenses, focusing rings, coolant, heat spines (from the Beam)

/** n-sided armoured tube along +Z from z0 to z1 (circumradius r, rTop at the far end), centred on (x, y). */
export function zPrism(r, z0, z1, y, mat, n = 8, rTop = r, x = 0, c = 0.012) {
  const d = R.drum(r, z1 - z0, mat, n, c, rTop);
  d.rotation.set(Math.PI / 2, Math.PI / n, 0);            // lay the drum along +Z, a flat facet on top
  d.position.set(x, y, z0);
  return d;
}

/**
 * Focusing ring: a heavy 8-sided clamp band (outer radius R0, length l) with a bright steel lip, outward bolts
 * and cyan light segments on its side and top facets. o: { cyan: true, lens: false (a glowing lens band just
 * in front of the ring, radius o.lens) }.
 */
export function focusRing(R0, l, z, y, o = {}) {
  const M = R.mats();
  const g = K.group();
  g.add(zPrism(R0, z, z + l, y, M.dark, 8, R0, 0, Math.min(0.01, l * 0.25)));
  g.add(R.zRing(R0 * 0.93, 0.008, z + l, M.steelLight, 0, y, 24, 0.003));
  g.add(R.zRing(R0 * 0.93, 0.008, z - 0.008, M.steelLight, 0, y, 24, 0.003));
  const ap = R0 * Math.cos(Math.PI / 8);
  g.add(rimBolts(ap + 0.001, z + l / 2, 8, y, 0, 0.0055, 0.5));
  if (o.cyan !== false) {
    for (const sx of [-1, 1]) g.add(R.onFace(R.strip(l * 0.55, 0.007, 'cyan', { depth: 0.005, frame: 0.004 }), [sx * (ap + 0.001), y, z + l / 2], [sx, 0, 0]));
    g.add(R.onFace(R.strip(l * 0.55, 0.007, 'cyan', { depth: 0.005, frame: 0.004 }), [0, y + ap + 0.001, z + l / 2], [0, 1, 0], Math.PI / 2));
  }
  if (o.lens) {
    // a glowing lens element seen as a hot band between two rings
    g.add(noSh(R.zRing(o.lens, 0.01, z + l + 0.008, R.lit(LENS_RIM, 3.4), 0, y, 24, 0.002)));
  }
  return g;
}

/**
 * The emitter: an armoured octagonal iris housing from z - depth to z, iris blades around a recessed lens seat,
 * and a domed lens glowing hot orange-white (rim orange, core near white). r: lens radius.
 * o: { depth, housing (outer radius), blades (count), bolts (count), core (core intensity) }.
 */
export function emitter(r, z, y, o = {}, x = 0) {
  const M = R.mats();
  const g = K.group();
  const Ro = o.housing ?? r * 1.6, dep = o.depth ?? 0.09;
  g.add(zPrism(Ro, z - dep, z - 0.012, y, M.plate2, 8, Ro, x, 0.014));
  g.add(zPrism(Ro * 1.04, z - dep + 0.012, z - dep + 0.034, y, M.dark, 8, Ro * 1.04, x, 0.006));     // rear band
  // front bezel: a thick dark 8-sided frame ring
  g.add(zPrism(Ro * 0.98, z - 0.016, z + 0.004, y, M.dark, 8, Ro * 0.9, x, 0.006));
  g.add(ringBolts(Ro * 0.86, z + 0.004, o.bolts ?? 8, y, x, Math.max(0.0045, r * 0.07)));
  // iris blades: overlapping steel leaves around the lens seat, slightly turned (a camera-iris crown)
  const nB = o.blades ?? 8;
  for (let i = 0; i < nB; i++) {
    const a = i / nB * Math.PI * 2;
    const b = R.cbox(r * 0.78, (Ro - r) * 0.6, 0.014, i % 2 ? M.steel : M.steelLight, { c: 0.004, b: 0.003 }, 0, r * 1.04, 0);
    b.rotation.z = 0.22;
    const h = K.group(b);
    h.rotation.z = a; h.position.set(x, y, z - 0.004);
    g.add(h);
  }
  // seat: a bright steel ring and a black gap
  g.add(R.zRing(r * 1.12, 0.022, z - 0.004, M.steelLight, x, y, 28, 0.004));
  g.add(R.zRing(r * 1.03, 0.012, z - 0.006, M.black, x, y, 28, 0.002));
  // the lens: an orange dome and a hot near-white core dome in front of it
  const dome = (rr, hh, mat) => { const m = K.lathe([[0, 0], [rr, 0], [rr * 0.96, hh * 0.35], [rr * 0.75, hh * 0.75], [rr * 0.4, hh * 0.96], [0, hh]], mat, 28); m.geometry.rotateX(Math.PI / 2); return noSh(m); };
  g.add(K.at(dome(r, r * 0.32, R.lit(LENS_RIM, 3.6)), x, y, z - 0.004));
  g.add(K.at(dome(r * 0.62, r * 0.42, R.lit(LENS_CORE, o.core ?? 5)), x, y, z - 0.002));
  g.add(K.at(dome(r * 0.28, r * 0.5, R.lit('white', 6)), x, y, z - 0.001));
  return g;
}

/** Coolant line along points: a thick rubber hose with steel couplings and glowing cyan sleeves. */
export function coolant(points, r = 0.014, sleeves = [0.3, 0.7]) {
  const M = R.mats();
  const g = K.group(K.tube(points, r, M.rubber, 32, 10));
  const c = new R.THREE.CatmullRomCurve3(points.map((p) => new R.THREE.Vector3(...p)));
  for (const t of sleeves) {
    const a = c.getPointAt(Math.max(0, t - 0.035)), b = c.getPointAt(Math.min(1, t + 0.035));
    g.add(noSh(K.rod([a.x, a.y, a.z], [b.x, b.y, b.z], r * 1.22, R.lit('cyan', 3.2), 12)));
    for (const tt of [t - 0.05, t + 0.05]) { const p = c.getPointAt(Math.max(0, Math.min(1, tt))), q = c.getPointAt(Math.max(0, Math.min(1, tt + 0.012))); g.add(K.rod([p.x, p.y, p.z], [q.x, q.y, q.z], r * 1.45, M.steelLight, 10)); }
  }
  // end couplings
  for (const t of [0, 1]) { const p = c.getPointAt(t); g.add(R.cbox(r * 3, r * 3, r * 3, M.dark, { c: r * 0.7, b: 0.003 }, p.x, p.y - r * 1.5, p.z)); }
  return g;
}

/** A capacitor cell lying along +Z: steel can with dark end caps, cyan glowing bands and bolted caps. */
export function capRod(r, z0, z1, x, y, bands = 2) {
  const M = R.mats();
  const g = K.group();
  g.add(R.zTube(r, z0 + 0.012, z1 - 0.012, M.steel, x, y, 16));
  for (const z of [z0, z1 - 0.022]) g.add(R.zRing(r * 1.12, 0.022, z, M.plateDark, x, y, 8, 0.005));
  for (let i = 0; i < bands; i++) { const z = z0 + (z1 - z0) * ((i + 1) / (bands + 1)) - 0.006; g.add(noSh(R.zRing(r * 1.04, 0.012, z, R.lit('cyan', 3.2), x, y, 16, 0.002))); }
  g.add(R.zRing(r * 0.55, 0.01, z1, M.steelLight, x, y, 6, 0.003));
  g.add(ringBolts(r * 0.8, z1, 4, y, x, 0.0045));
  return g;
}

/**
 * Power block on the head's back (facing -Z at zb): a heavy armoured box with stacked plates, cyan lit vents,
 * two capacitor cells on top, an orange strip and bolts. Returns { g, top, z }.
 */
export function powerBlock(w, h, d, zb, y0) {
  const M = R.mats();
  const g = K.group();
  const z = zb - d / 2 + 0.01;
  g.add(R.cbox(w, h, d, M.plateDark, { c: 0.03, b: 0.012 }, 0, y0, z));
  g.add(R.cbox(w * 0.86, h * 0.72, 0.03, M.plate2, { c: 0.024, b: 0.008 }, 0, y0 + h * 0.14, z - d / 2 - 0.006));
  const zr = z - d / 2 - 0.022;
  g.add(R.onFace(R.vents(w * 0.56, h * 0.26, 4, { lit: 'orange' }), [0, y0 + h * 0.74, zr], [0, 0, -1]));
  g.add(R.onFace(R.strip(w * 0.4, 0.013, 'cyan'), [0, y0 + h * 0.32, zr], [0, 0, -1]));
  g.add(R.bolts([-w * 0.36, y0 + h * 0.2, zr], [w * 0.36, y0 + h * 0.2, zr], 4, [0, 0, -1], 0.0065));
  for (const sx of [-1, 1]) {
    g.add(R.onFace(R.inset(d * 0.6, h * 0.5, M.plate2, { c: 0.012 }), [sx * (w / 2 + 0.001), y0 + h * 0.78, z], [sx, 0, 0]));
    g.add(R.onFace(R.strip(d * 0.42, 0.011, 'cyan'), [sx * (w / 2 + 0.016), y0 + h * 0.5, z], [sx, 0, 0]));
  }
  // capacitor cells on top
  const yc = y0 + h + 0.028;
  for (const sx of [-1, 1]) {
    g.add(R.cbox(0.05, 0.02, d * 0.5, M.dark, { c: 0.006 }, sx * w * 0.24, y0 + h - 0.004, z));
    g.add(capRod(0.026, z - d * 0.42, z + d * 0.42, sx * w * 0.24, yc, 1));
  }
  return { g, top: yc + 0.026, z, zr };
}

/**
 * Heat-sink spine on the roof: a row of thick plate fins across x, stepped in height, on a dark rail with a
 * glowing cyan core visible between the fins. From z0 to z1, base at y, fin width w, heights h0 (rear) to h1.
 */
export function heatSpine(z0, z1, y, w, h0, h1, n) {
  const M = R.mats();
  const g = K.group();
  g.add(R.cbox(w * 0.8, 0.03, z1 - z0 + 0.03, M.dark, { c: 0.01, b: 0.006 }, 0, y - 0.004, (z0 + z1) / 2));
  g.add(noSh(R.cbox(w * 0.34, 0.016, z1 - z0, R.lit('cyan', 3.2), { c: 0.004, b: 0.002 }, 0, y + 0.024, (z0 + z1) / 2)));
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : i / (n - 1), z = z0 + (z1 - z0) * t;
    const h = h0 + (h1 - h0) * Math.sin(t * Math.PI * 0.85 + 0.15);
    g.add(R.cbox(w, h, 0.014, i % 3 === 1 ? M.plate : M.plate2, { c: 0.016, b: 0.004, taper: 0.18, taperZ: false }, 0, y + 0.02, z));
  }
  // end plates with orange strips
  for (const [z, nz] of [[z0 - 0.02, -1], [z1 + 0.02, 1]]) {
    g.add(R.cbox(w * 1.06, h0 * 0.7, 0.02, M.plateDark, { c: 0.014, b: 0.005 }, 0, y + 0.01, z));
    g.add(R.onFace(R.strip(w * 0.6, 0.012, 'orange'), [0, y + 0.01 + h0 * 0.45, z + nz * 0.011], [0, 0, nz]));
  }
  return g;
}

/** A stabilising strut from a to b: dark sleeve, bright rod, bolted end blocks. */
export function braceStrut(a, b, r) {
  const M = R.mats();
  const m = a.map((v, i) => v + (b[i] - v) * 0.5);
  return K.group(K.rod(a, m, r * 1.35, M.dark, 10), K.rod(m, b, r, M.steelLight, 10),
    R.cbox(r * 3.4, r * 3.4, r * 3.4, M.plate2, { c: r * 0.8, b: 0.003 }, a[0], a[1] - r * 1.7, a[2]),
    R.cbox(r * 3, r * 3, r * 3, M.plate2, { c: r * 0.7, b: 0.003 }, b[0], b[1] - r * 1.5, b[2]));
}

/** Rows of black cooling slots on the side facets of an 8-sided barrel (circumradius r) from z0 to z1. */
export function slots(r, z0, z1, y, step = 0.03, facets = [1, 2, 6, 7]) {
  const M = R.mats();
  const g = K.group();
  const ap = r * Math.cos(Math.PI / 8), n = Math.max(2, Math.round((z1 - z0) / step));
  for (const k of facets) {
    const a = k * Math.PI / 4;
    for (let i = 0; i < n; i++) {
      const z = z0 + (i + 0.5) * (z1 - z0) / n;
      const s = R.cbox(r * 0.44, 0.007, 0.012, M.black, { c: 0.002, b: 0.001 });
      R.onFace(s, [Math.sin(a) * (ap + 0.001), y + Math.cos(a) * (ap + 0.001), z], [Math.sin(a), Math.cos(a), 0]);
      s.rotateZ(Math.PI / 2);
      g.add(s);
    }
  }
  return g;
}
