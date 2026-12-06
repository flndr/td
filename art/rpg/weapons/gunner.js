// Gunner: the ballistic weapon. Four heads: the plain head and the three specializations (PATHS ids):
//   plain      rotary six-barrel gun in a blocky armoured housing (the owner's Gunner concept)
//   rapid      Gatling: a big eight-barrel rotary cluster in a shroud with a side ammunition drum
//   heavy      Autocannon: two heavy long barrels with muzzle brakes, recoil sleeves and an ammunition box
//   precision  Sniper: a slim housing with one very long slender barrel and a long sight on top
// Each build() returns { head, muzzles, hp }: head = Group with its origin at the base's pivot, nose +Z.
import * as R from '../kit.js';
import { COLLAR_R } from '../base.js';
const { K } = R;

/** Model scale of the Gunner's heads (applied by tower.js to the head and its hardware together). */
export const SCALE = 1.25;

// ---------------------------------------------------------------- shared housing parts

/** Yoke: the turning drum that sits in the collar, with a row of small cyan lights on the front. */
export function yoke(r = (COLLAR_R - 0.018) / SCALE) {
  const M = R.mats();
  const g = K.group(R.drum(r, 0.055, M.dark, 12, 0.01, r - 0.012));
  for (const a of [-0.45, 0, 0.45]) {
    const s = R.strip(0.028, 0.008, 'cyan', { depth: 0.006 });
    R.onFace(s, [Math.sin(a) * (r - 0.004), 0.03, Math.cos(a) * (r - 0.004)], [Math.sin(a), 0.15, Math.cos(a)]);
    g.add(s);
  }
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

// ---------------------------------------------------------------- weapon parts (heavy)

/** Hex bolts around the z axis at radius R, at z (facing +Z). */
function ringBolts(R0, z, n, y, x = 0, r = 0.0065) {
  const g = K.group();
  for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2; g.add(R.onFace(R.bolt(r), [x + Math.cos(a) * R0, y + Math.sin(a) * R0, z], [0, 0, 1])); }
  return g;
}
/** Bolts on the outside of a ring (facing outward), n around, at z. */
function rimBolts(R0, z, n, y, x = 0, r = 0.0055) {
  const g = K.group();
  for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2; g.add(R.onFace(R.bolt(r), [x + Math.cos(a) * R0, y + Math.sin(a) * R0, z], [Math.cos(a), Math.sin(a), 0])); }
  return g;
}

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

/** Octagonal armoured shroud along +Z (r = circumradius) with rows of cooling slots and a strip on top. */
export function shroud(r, z0, z1, y, o = {}) {
  const M = R.mats();
  const g = K.group();
  const d = R.drum(r, z1 - z0, o.mat ?? M.plate2, 8, 0.012);
  d.rotation.set(Math.PI / 2, 0, Math.PI / 8); d.position.set(0, y, z0);
  g.add(d);
  // end bands
  for (const z of [z0, z1 - 0.022]) { const b = R.drum(r + 0.008, 0.022, M.dark, 8, 0.005); b.rotation.set(Math.PI / 2, 0, Math.PI / 8); b.position.set(0, y, z); g.add(b); }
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
function piston(a, b, r) {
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

// ---------------------------------------------------------------- heads

function plain() {
  const M = R.mats();
  const head = K.group(yoke());
  const H = housing({ w: 0.28, h: 0.23, d: 0.36, z: -0.07, y0: 0.05 });
  head.add(H.g);
  const gy = 0.17;
  head.add(mantlet(H.zf - 0.02, gy, 0.26, 0.21, 0.1));
  const z0 = H.zf + 0.05, z1 = 0.58;
  // heavy armoured shroud over the rear of a thick six-barrel cluster
  head.add(shroud(0.125, z0 - 0.02, z0 + 0.15, gy));
  head.add(rotary(6, 0.058, 0.026, z0 + 0.1, z1, gy, { clamps: [[0.35, 0.035]], breech: 0.04 }));
  // ammunition drum on the left side with a feed chute into the shroud
  const dx = -(H.w / 2 + 0.05);
  head.add(K.at(ammoDrum(0.085, 0.09), dx, 0.15, -0.1));
  head.add(R.cbox(0.07, 0.06, 0.1, M.dark, { c: 0.012, b: 0.006 }, dx + 0.02, 0.2, 0.0));
  head.add(belt([[dx + 0.02, 0.255, -0.02], [dx + 0.03, 0.28, 0.08], [-0.09, 0.26, z0 + 0.02], [-0.07, 0.22, z0 + 0.06]], 0.045));
  const muzzles = [R.muzzle(head, 0, gy, z1 + 0.01)];
  const hp = R.hardPoints({
    top: [[-0.07, H.yt + 0.04, -0.14], [0.07, H.yt + 0.04, -0.14]], roofY: H.yt + 0.04,
    sides: [{ p: [H.w / 2 + 0.005, 0.17, -0.07], n: [1, 0, 0] }, { p: [dx - 0.05, 0.15, -0.1], n: [-1, 0, 0] }],
    barrels: [{ x: 0, y: gy, z0: z0 + 0.15, z1, r: 0.058 + 0.026, cluster: true }],
    back: [0, 0.17, H.zb],
  });
  return { head, muzzles, hp };
}

function rapid() {
  const M = R.mats();
  const head = K.group(yoke());
  const H = housing({ w: 0.3, h: 0.25, d: 0.36, z: -0.1, y0: 0.05, cheek: 0.06 });
  head.add(H.g);
  const gy = 0.18;
  // massive drive housing with radial cooling fins
  const dz0 = H.zf - 0.03, dz1 = H.zf + 0.13;
  const dh = R.drum(0.15, dz1 - dz0, M.plateDark, 12, 0.014); dh.rotation.x = Math.PI / 2; dh.position.set(0, gy, dz0); head.add(dh);
  head.add(fins(14, 0.15, 0.185, 0.09, dz0 + 0.035, gy));
  for (const z of [dz0 + 0.02, dz1 - 0.012]) { head.add(R.zRing(0.17, 0.016, z - 0.008, M.dark, 0, gy, 24, 0.004)); head.add(rimBolts(0.17, z, 10, gy)); }
  head.add(R.zRing(0.13, 0.03, dz1, M.steel, 0, gy, 24, 0.008));
  // huge eight-barrel cluster with three bolted clamps
  const z0 = dz1 + 0.02, z1 = 0.7;
  head.add(rotary(8, 0.08, 0.028, z0, z1, gy, { clamps: [[0.12, 0.04], [0.45, 0.032], [0.72, 0.032]], breech: 0.05, phase: Math.PI / 8 }));
  // twin ammunition drums with feed belts into the drive housing
  for (const sx of [-1, 1]) {
    const dx = sx * (H.w / 2 + 0.06);
    head.add(K.at(ammoDrum(0.1, 0.1), dx, 0.17, -0.13));
    head.add(belt([[dx * 0.9, 0.28, -0.08], [dx * 0.85, 0.3, 0.0], [sx * 0.13, 0.29, dz0 + 0.02], [sx * 0.08, 0.25, dz0 + 0.05]], 0.05));
  }
  const muzzles = [R.muzzle(head, 0, gy, z1 + 0.01)];
  const hp = R.hardPoints({
    top: [[-0.07, H.yt + 0.04, -0.18], [0.07, H.yt + 0.04, -0.18]], roofY: H.yt + 0.04,
    sides: [{ p: [H.w / 2 + 0.12, 0.1, 0.06], n: [1, 0, 0] }, { p: [-(H.w / 2 + 0.12), 0.1, 0.06], n: [-1, 0, 0] }],
    barrels: [{ x: 0, y: gy, z0: z0 + 0.06, z1, r: 0.08 + 0.028, cluster: true }],
    back: [0, 0.17, H.zb],
  });
  return { head, muzzles, hp };
}

/** A heavy barrel along +Z: thick recoil sleeve with bands, long tube, big slotted muzzle brake. */
function heavyBarrel(x, y, z0, z1, r) {
  const M = R.mats();
  const g = K.group();
  const zs = z0 + 0.2;
  g.add(R.zTube(r * 1.65, z0, zs, M.plateDark, x, y, 16));
  for (const t of [0.15, 0.55, 0.92]) g.add(R.zRing(r * 1.8, 0.022, z0 + (zs - z0) * t - 0.011, M.dark, x, y, 16, 0.005));
  g.add(R.zTube(r, zs, z1 - 0.12, M.steel, x, y, 18, r * 0.95));
  g.add(R.zRing(r * 1.2, 0.02, zs + 0.12, M.steelLight, x, y, 16, 0.004));
  g.add(brake(r * 3.2, r * 2.7, 0.13, x, y, z1 - 0.13, r * 0.7));
  return g;
}

function heavy() {
  const M = R.mats();
  const head = K.group(yoke());
  const H = housing({ w: 0.34, h: 0.21, d: 0.42, z: -0.08, y0: 0.05, cheek: 0.05 });
  head.add(H.g);
  const gy = 0.155;
  head.add(mantlet(H.zf - 0.02, gy, 0.34, 0.2, 0.08));
  const z0 = H.zf + 0.03, z1 = 0.72, r = 0.036, sep = 0.075;
  for (const sx of [-1, 1]) {
    head.add(heavyBarrel(sx * sep, gy, z0, z1, r));
    // thick recoil pistons under each barrel
    head.add(piston([sx * sep, gy - 0.075, z0 - 0.03], [sx * sep, gy - 0.075, z0 + 0.19], 0.018));
  }
  head.add(R.cbox(sep * 2 + 0.06, 0.035, 0.06, M.plate2, { c: 0.012 }, 0, gy - 0.02, z0 + 0.12));
  // big box magazine on the roof, belt chutes down to both breeches
  const mx = -0.02, mz = -0.12, my = H.yt + 0.02;
  head.add(R.cbox(0.2, 0.15, 0.22, M.plate2, { c: 0.025, b: 0.012 }, mx, my, mz));
  head.add(R.cbox(0.21, 0.03, 0.225, M.dark, { c: 0.008 }, mx, my + 0.15, mz));
  head.add(R.cbox(0.16, 0.012, 0.17, M.plate, { c: 0.008, b: 0.004 }, mx, my + 0.18, mz));
  for (const sx of [-1, 1]) {
    head.add(R.onFace(R.strip(0.14, 0.016, 'orange'), [mx + sx * 0.101, my + 0.09, mz], [sx, 0, 0]));
    head.add(R.onFace(R.vents(0.12, 0.035, 3, { slotLit: 'cyan' }), [mx + sx * 0.101, my + 0.05, mz], [sx, 0, 0]));
    head.add(R.bolts([mx + sx * 0.101, my + 0.13, mz - 0.09], [mx + sx * 0.101, my + 0.13, mz + 0.09], 4, [sx, 0, 0], 0.0055));
    head.add(belt([[mx + sx * 0.06, my + 0.03, mz + 0.11], [sx * 0.07, my + 0.02, mz + 0.2], [sx * sep, gy + 0.08, H.zf - 0.03], [sx * sep, gy + 0.05, z0 + 0.01]], 0.04));
  }
  head.add(R.onFace(R.strip(0.1, 0.018, 'cyan'), [mx, my + 0.09, mz + 0.111], [0, 0, 1]));
  const muzzles = [R.muzzle(head, -sep, gy, z1 + 0.015), R.muzzle(head, sep, gy, z1 + 0.015)];
  const hp = R.hardPoints({
    top: [[0.12, H.yt + 0.04, -0.06], [0.12, H.yt + 0.04, -0.2]], roofY: H.yt + 0.04,
    sides: [{ p: [H.w / 2 + 0.005, 0.15, -0.08], n: [1, 0, 0] }, { p: [-H.w / 2 - 0.005, 0.15, -0.08], n: [-1, 0, 0] }],
    barrels: [{ x: -sep, y: gy, z0: z0 + 0.22, z1: z1 - 0.14, r }, { x: sep, y: gy, z0: z0 + 0.22, z1: z1 - 0.14, r }],
    back: [0, 0.15, H.zb],
  });
  return { head, muzzles, hp };
}

function precision() {
  const M = R.mats();
  const head = K.group(yoke((COLLAR_R - 0.03) / SCALE));
  const H = housing({ w: 0.24, h: 0.2, d: 0.44, z: -0.09, y0: 0.05, cheek: 0.045, long: 0.02 });
  head.add(H.g);
  const gy = 0.15;
  head.add(mantlet(H.zf - 0.02, gy, 0.2, 0.17, 0.06));
  const z0 = H.zf + 0.03, zs = z0 + 0.3, z1 = 0.78, r = 0.028;
  // barrel shroud with cooling slots, then a long thick-walled barrel and a huge muzzle brake
  head.add(shroud(0.062, z0 - 0.01, zs, gy, { slotStep: 0.03, strip: 'cyan' }));
  head.add(R.zTube(r, zs - 0.01, z1 - 0.13, M.steel, 0, gy, 18, r * 0.92));
  head.add(R.zRing(r * 1.3, 0.024, zs + 0.1, M.dark, 0, gy, 16, 0.005));
  head.add(brake(0.085, 0.075, 0.13, 0, gy, z1 - 0.13, r * 0.6));
  // large sensor block on top: armoured box on two mounts, big cyan lens, orange rear eye
  const sy = H.yt + 0.06, sz0 = -0.2, sz1 = 0.1;
  for (const zz of [-0.12, 0.04]) head.add(R.cbox(0.05, sy - H.yt + 0.02, 0.04, M.dark, { c: 0.008 }, 0, H.yt - 0.01, zz));
  head.add(R.cbox(0.11, 0.1, sz1 - sz0, M.plate2, { c: 0.025, b: 0.01 }, 0, sy, (sz0 + sz1) / 2));
  head.add(R.cbox(0.08, 0.02, (sz1 - sz0) * 0.7, M.plate, { c: 0.008, b: 0.004 }, 0, sy + 0.1, (sz0 + sz1) / 2 - 0.02));
  head.add(R.zRing(0.05, 0.04, sz1 - 0.005, M.dark, 0, sy + 0.05, 20, 0.008));
  const lens = R.zTube(0.04, sz1 + 0.03, sz1 + 0.036, R.lit('cyan', 3.6), 0, sy + 0.05, 20); lens.userData.noShadow = true; head.add(lens);
  const eye = R.zTube(0.022, sz0 - 0.006, sz0, R.lit('orange', 3), 0, sy + 0.05, 14); eye.userData.noShadow = true; head.add(eye);
  for (const sx of [-1, 1]) { head.add(R.onFace(R.strip(0.16, 0.012, 'orange'), [sx * 0.056, sy + 0.035, (sz0 + sz1) / 2], [sx, 0, 0])); head.add(R.onFace(R.vents(0.08, 0.03, 4, { vertical: true }), [sx * 0.056, sy + 0.085, (sz0 + sz1) / 2 - 0.06], [sx, 0, 0])); }
  // counterweight at the back: stacked heavy plates, bolted
  const cz = H.zb - 0.06;
  head.add(R.cbox(0.26, 0.17, 0.08, M.plateDark, { c: 0.03, b: 0.012 }, 0, 0.06, cz));
  head.add(R.cbox(0.22, 0.13, 0.03, M.plate2, { c: 0.025, b: 0.008 }, 0, 0.08, cz - 0.05));
  head.add(R.onFace(R.strip(0.14, 0.016, 'orange'), [0, 0.18, cz - 0.066], [0, 0, -1]));
  head.add(R.bolts([-0.09, 0.105, cz - 0.066], [0.09, 0.105, cz - 0.066], 4, [0, 0, -1], 0.007));
  const muzzles = [R.muzzle(head, 0, gy, z1 + 0.02)];
  const hp = R.hardPoints({
    top: [[-0.09, H.yt + 0.04, -0.3], [0.09, H.yt + 0.04, -0.3]], roofY: H.yt + 0.04,
    sides: [{ p: [H.w / 2 + 0.005, 0.15, -0.08], n: [1, 0, 0] }, { p: [-H.w / 2 - 0.005, 0.15, -0.08], n: [-1, 0, 0] }],
    barrels: [{ x: 0, y: gy, z0: zs + 0.02, z1: z1 - 0.15, r }],
    back: [0, 0.15, cz],
  });
  return { head, muzzles, hp };
}

/** The Gunner's heads: plain and its three specializations by PATHS id (src/rpg/contract.ts). */
export const HEADS = {
  plain: { name: 'Gunner', build: plain },
  rapid: { name: 'Gatling', build: rapid },
  heavy: { name: 'Autocannon', build: heavy },
  precision: { name: 'Sniper', build: precision },
};
