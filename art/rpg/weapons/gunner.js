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

/** Rotary barrel cluster along +Z: n barrels of radius rb on a circle of radius rc, from z0 to z1. */
export function rotary(n, rc, rb, z0, z1, y, o = {}) {
  const M = R.mats();
  const g = K.group();
  g.add(R.zTube(rc * 0.55, z0, z1 - 0.02, M.dark, 0, y, 12));                  // spindle
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + (o.phase ?? 0.3);
    const x = Math.cos(a) * rc, yy = y + Math.sin(a) * rc;
    g.add(R.zTube(rb, z0, z1, M.steel, x, yy, 12));
    g.add(R.zRing(rb * 1.18, 0.022, z1 - 0.022, M.steelLight, x, yy, 12, 0.004)); // muzzle lip
    g.add(R.boreCap(rb * 0.62, z1, x, yy));
  }
  // clamp rings
  for (const [t, l] of o.clamps ?? [[0.12, 0.035], [0.78, 0.028]]) g.add(R.zRing(rc + rb + 0.012, l, z0 + (z1 - z0) * t, M.dark, 0, y, 24, 0.007));
  // rear drum (the breech that spins)
  g.add(R.zRing(rc + rb + 0.018, o.breech ?? 0.07, z0 - 0.01, M.steel, 0, y, 24, 0.01));
  return g;
}

// ---------------------------------------------------------------- heads

function plain() {
  const M = R.mats();
  const head = K.group(yoke());
  const H = housing({ w: 0.28, h: 0.23, d: 0.38, z: -0.03, y0: 0.05 });
  head.add(H.g);
  const gy = 0.165;
  head.add(mantlet(H.zf - 0.02, gy, 0.24, 0.2, 0.09));
  const z0 = H.zf + 0.04, z1 = 0.5;
  head.add(rotary(6, 0.05, 0.021, z0, z1, gy, { clamps: [[0.1, 0.04], [0.8, 0.03]] }));
  const muzzles = [R.muzzle(head, 0, gy, z1 + 0.01)];
  const hp = R.hardPoints({
    top: [[-0.07, H.yt + 0.04, -0.12], [0.07, H.yt + 0.04, -0.12]], roofY: H.yt + 0.04,
    sides: [{ p: [-H.w / 2 - 0.005, 0.17, -0.05], n: [-1, 0, 0] }, { p: [H.w / 2 + 0.005, 0.17, -0.05], n: [1, 0, 0] }],
    barrels: [{ x: 0, y: gy, z0, z1, r: 0.05 + 0.021, cluster: true }],
    back: [0, 0.17, H.zb],
  });
  return { head, muzzles, hp };
}

function rapid() {
  const M = R.mats();
  const head = K.group(yoke());
  const H = housing({ w: 0.3, h: 0.25, d: 0.4, z: -0.04, y0: 0.05, cheek: 0.06 });
  head.add(H.g);
  const gy = 0.175;
  head.add(mantlet(H.zf - 0.02, gy, 0.27, 0.22, 0.11));
  const z0 = H.zf + 0.045, z1 = 0.58;
  // big eight-barrel cluster with a perforated cooling shroud over its rear half
  head.add(rotary(8, 0.064, 0.021, z0, z1, gy, { clamps: [[0.08, 0.045], [0.5, 0.03], [0.84, 0.035]], breech: 0.08, phase: 0.2 }));
  const shroud = R.zTube(0.098, z0 + 0.06, z0 + 0.17, M.plateDark, 0, gy, 16);
  head.add(shroud);
  for (let i = 0; i < 3; i++) head.add(R.zRing(0.1, 0.012, z0 + 0.075 + i * 0.035, M.black, 0, gy, 16, 0.003));
  // ammunition drum on the left side (-x), fed by a chute into the housing
  const dx = -(H.w / 2 + 0.065);
  const drum = K.group();
  const dcyl = new R.THREE.Mesh(new R.THREE.CylinderGeometry(0.1, 0.1, 0.1, 16), M.plate2);
  dcyl.rotation.z = Math.PI / 2; drum.add(dcyl);
  for (const s of [-1, 1]) { const rim = new R.THREE.Mesh(new R.THREE.CylinderGeometry(0.104, 0.104, 0.018, 16), M.dark); rim.rotation.z = Math.PI / 2; rim.position.x = s * 0.045; drum.add(rim); }
  for (const s of [-1, 1]) { const cap = new R.THREE.Mesh(new R.THREE.CylinderGeometry(0.085, 0.09, 0.012, 8), M.plate); cap.rotation.z = Math.PI / 2; cap.position.x = s * 0.058; drum.add(cap);
    const hub = new R.THREE.Mesh(new R.THREE.CylinderGeometry(0.035, 0.035, 0.012, 6), M.steel); hub.rotation.z = Math.PI / 2; hub.position.x = s * 0.066; drum.add(hub); }
  drum.add(R.onFace(R.strip(0.1, 0.014, 'orange'), [-0.0, 0.104, 0.0], [0, 1, 0]));
  for (const a of [0.9, 2.2, 3.5]) drum.add(R.onFace(R.strip(0.06, 0.012, 'cyan'), [-0.064, Math.sin(a) * 0.05, Math.cos(a) * 0.05], [-1, 0, 0], a));
  drum.position.set(dx, 0.17, -0.07);
  head.add(drum);
  head.add(R.cbox(0.06, 0.05, 0.08, M.dark, { c: 0.01 }, dx + 0.04, 0.24, 0.0));
  const muzzles = [R.muzzle(head, 0, gy, z1 + 0.01)];
  const hp = R.hardPoints({
    top: [[-0.07, H.yt + 0.04, -0.13], [0.07, H.yt + 0.04, -0.13]], roofY: H.yt + 0.04,
    sides: [{ p: [dx - 0.05, 0.17, -0.07], n: [-1, 0, 0] }, { p: [H.w / 2 + 0.005, 0.17, -0.05], n: [1, 0, 0] }],
    barrels: [{ x: 0, y: gy, z0: z0 + 0.17, z1, r: 0.064 + 0.021, cluster: true }],
    back: [0, 0.17, H.zb],
  });
  return { head, muzzles, hp };
}

/** A heavy barrel along +Z with a recoil sleeve and a slotted muzzle brake. */
function heavyBarrel(x, y, z0, z1, r) {
  const M = R.mats();
  const g = K.group();
  g.add(R.zTube(r * 1.55, z0, z0 + (z1 - z0) * 0.34, M.dark, x, y, 16));                 // recoil sleeve
  g.add(R.zRing(r * 1.7, 0.03, z0 + (z1 - z0) * 0.3, M.steel, x, y, 16, 0.006));
  g.add(R.zTube(r, z0, z1 - 0.07, M.steel, x, y, 16, r * 0.92));
  // muzzle brake: a chamfered block with side ports
  const bz = z1 - 0.075;
  g.add(R.cbox(r * 2.6, r * 2.3, 0.075, M.plateDark, { c: r * 0.7, b: 0.008 }, x, y - r * 1.15, bz + 0.0375));
  for (const k of [0.25, 0.6]) for (const sx of [-1, 1]) g.add(R.cbox(0.004, r * 1.3, 0.016, M.black, { c: 0.001, b: 0.001 }, x + sx * r * 1.3, y - r * 0.65, bz + 0.075 * k));
  g.add(R.boreCap(r * 0.7, z1 - 0.0005, x, y));
  g.add(R.zRing(r * 1.12, 0.012, z1 - 0.1, M.steelLight, x, y, 16, 0.003));
  return g;
}

function heavy() {
  const M = R.mats();
  const head = K.group(yoke());
  // lower, wider, longer housing with a heavy glacis: a tank-like block
  const H = housing({ w: 0.34, h: 0.21, d: 0.44, z: -0.05, y0: 0.05, cheek: 0.05 });
  head.add(H.g);
  const gy = 0.155;
  head.add(mantlet(H.zf - 0.02, gy, 0.32, 0.19, 0.08));
  const z0 = H.zf + 0.03, z1 = 0.62, r = 0.03, sep = 0.062;
  for (const sx of [-1, 1]) head.add(heavyBarrel(sx * sep, gy, z0, z1, r));
  head.add(R.cbox(sep * 2 + 0.05, 0.03, 0.05, M.plate2, { c: 0.01 }, 0, gy - 0.015, z0 + 0.22));
  // ammunition box on the left side (-x, the side the camera sees when the gun aims east), belt chute
  const bx = -(H.w / 2 + 0.03);
  head.add(R.cbox(0.11, 0.15, 0.22, M.plate2, { c: 0.02, b: 0.01 }, bx, 0.07, -0.06));
  head.add(R.cbox(0.114, 0.026, 0.224, M.dark, { c: 0.006 }, bx, 0.17, -0.06));
  head.add(R.onFace(R.strip(0.13, 0.016, 'orange'), [bx - 0.056, 0.12, -0.06], [-1, 0, 0]));
  head.add(R.onFace(R.vents(0.11, 0.04, 3, { lit: 'cyan' }), [bx - 0.056, 0.185 - 0.03, -0.06], [-1, 0, 0]));
  head.add(R.bolts([bx - 0.056, 0.085, -0.15], [bx - 0.056, 0.085, 0.03], 4, [-1, 0, 0], 0.0055));
  head.add(R.cbox(0.06, 0.04, 0.1, M.dark, { c: 0.008 }, bx + 0.03, 0.18, 0.08));
  // a small roof ammunition hopper for a different top silhouette
  head.add(R.cbox(0.1, 0.05, 0.12, M.plateDark, { c: 0.015, b: 0.008 }, 0.06, H.yt + 0.06, -0.17));
  const muzzles = [R.muzzle(head, -sep, gy, z1 + 0.01), R.muzzle(head, sep, gy, z1 + 0.01)];
  const hp = R.hardPoints({
    top: [[-0.08, H.yt + 0.04, -0.13], [0.0, H.yt + 0.04, -0.21]], roofY: H.yt + 0.04,
    sides: [{ p: [bx - 0.055, 0.1, -0.06], n: [-1, 0, 0] }, { p: [H.w / 2 + 0.005, 0.15, -0.06], n: [1, 0, 0] }],
    barrels: [{ x: -sep, y: gy, z0: z0 + 0.26, z1: z1 - 0.08, r }, { x: sep, y: gy, z0: z0 + 0.26, z1: z1 - 0.08, r }],
    back: [0, 0.15, H.zb],
  });
  return { head, muzzles, hp };
}

function precision() {
  const M = R.mats();
  const head = K.group(yoke((COLLAR_R - 0.03) / SCALE));
  const H = housing({ w: 0.24, h: 0.2, d: 0.44, z: -0.06, y0: 0.05, cheek: 0.045, long: 0.03 });
  head.add(H.g);
  const gy = 0.15;
  head.add(mantlet(H.zf - 0.02, gy, 0.2, 0.16, 0.05));
  const z0 = H.zf + 0.03, z1 = 0.68, r = 0.016;
  // long slender barrel: thicker fluted chamber, thin long tube, small muzzle brake
  head.add(R.zTube(0.034, z0, z0 + 0.16, M.dark, 0, gy, 16));
  for (let i = 0; i < 4; i++) head.add(R.zRing(0.036, 0.008, z0 + 0.025 + i * 0.033, M.black, 0, gy, 16, 0.002));
  head.add(R.zTube(r, z0 + 0.16, z1 - 0.05, M.steel, 0, gy, 14, r * 0.85));
  head.add(R.zRing(0.024, 0.02, z0 + 0.4, M.steel, 0, gy, 14, 0.004));
  head.add(R.cbox(0.045, 0.036, 0.055, M.plateDark, { c: 0.01, b: 0.006 }, 0, gy - 0.018, z1 - 0.0275));
  for (const sx of [-1, 1]) head.add(R.cbox(0.003, 0.02, 0.012, M.black, { c: 0.0008, b: 0.0008 }, sx * 0.023, gy - 0.01, z1 - 0.03));
  head.add(R.boreCap(0.011, z1, 0, gy));
  // long sight on top: tube on two mounts, cyan lens at the front, orange at the rear
  const sy = H.yt + 0.085, sz0 = -0.12, sz1 = 0.2;
  for (const zz of [-0.06, 0.12]) head.add(R.cbox(0.03, sy - H.yt - 0.02, 0.03, M.dark, { c: 0.006 }, 0, H.yt + 0.02, zz));
  head.add(R.zTube(0.03, sz0, sz1, M.plateDark, 0, sy, 16));
  head.add(R.zTube(0.038, sz1 - 0.06, sz1, M.dark, 0, sy, 16, 0.042));
  head.add(R.zRing(0.034, 0.02, sz0 + 0.03, M.steel, 0, sy, 16, 0.004));
  const lens = R.zTube(0.034, sz1, sz1 + 0.004, R.lit('cyan', 3.4), 0, sy, 16); lens.userData.noShadow = true; head.add(lens);
  const lens2 = R.zTube(0.02, sz0 - 0.004, sz0, R.lit('orange', 2.6), 0, sy, 12); lens2.userData.noShadow = true; head.add(lens2);
  // a stabiliser fin under the barrel's front (a precision silhouette cue)
  head.add(K.at(R.slab([[0, 0], [0.12, 0], [0.12, 0.012], [0.02, 0.035], [0, 0.035]], 0.012, M.plate2, 0.003), 0, gy - 0.05, z0 + 0.06));
  const muzzles = [R.muzzle(head, 0, gy, z1 + 0.01)];
  const hp = R.hardPoints({
    top: [[-0.065, H.yt + 0.04, -0.2], [0.065, H.yt + 0.04, -0.2]], roofY: H.yt + 0.04,
    sides: [{ p: [-H.w / 2 - 0.005, 0.15, -0.06], n: [-1, 0, 0] }, { p: [H.w / 2 + 0.005, 0.15, -0.06], n: [1, 0, 0] }],
    barrels: [{ x: 0, y: gy, z0: z0 + 0.2, z1: z1 - 0.06, r }],
    back: [0, 0.15, H.zb],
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
