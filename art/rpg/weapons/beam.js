// Beam: the continuous focused beam whose damage ramps up on one target. Four heads (PATHS ids):
//   plain  a heavy octagonal projector barrel with focusing rings, a large glowing lens in an armoured iris,
//          thick cyan-banded coolant lines and a power block on the back
//   focus  Focused Laser: a long barrel that steps down through a train of focusing rings and glowing lenses to
//          a small intense emitter, long stabilising struts, a big ribbed heat-sink spine on the roof
//   sweep  Sweeping Laser: a low wide housing carrying a broad curved emitter bar with five lenses in a fan
//   pulse  Pulsed Laser: a short, very thick barrel wrapped in four capacitor banks under a crown of massive
//          radiator fins, with a huge lens in a heavy iris
// The beam itself is drawn by the fight; only the glowing emitter (hot orange-white lens with a bloom) is baked.
// Each build() returns { head, muzzles, hp }: head = Group with its origin at the base's pivot, nose +Z.
import * as R from '../kit.js';
import { yoke, housing, mantlet, fins } from './gunner.js';
const { K } = R;

/** Model scale of the Beam's heads (applied by tower.js to the head and its hardware together). */
export const SCALE = 1.25;

// ---------------------------------------------------------------- small parts (not in the kit)

const noSh = (m) => { m.userData.noShadow = true; return m; };
/** Lens light: a hot orange rim and a near-white core. */
const LENS_RIM = 0xff9a3c, LENS_CORE = 0xffe2b8;

/** n-sided armoured tube along +Z from z0 to z1 (circumradius r, rTop at the far end), centred on (x, y). */
function oct(r, z0, z1, y, mat, n = 8, rTop = r, x = 0, c = 0.012) {
  const d = R.drum(r, z1 - z0, mat, n, c, rTop);
  d.rotation.set(Math.PI / 2, Math.PI / n, 0);            // lay the drum along +Z, a flat facet on top
  d.position.set(x, y, z0);
  return d;
}
/** Hex bolts on a circle of radius R0 around the z axis, facing +Z (or -Z with back), at z. */
function ringBolts(R0, z, n, y, x = 0, r = 0.0065, back = false) {
  const g = K.group();
  for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2; g.add(R.onFace(R.bolt(r), [x + Math.cos(a) * R0, y + Math.sin(a) * R0, z], [0, 0, back ? -1 : 1])); }
  return g;
}
/** Bolts on the outside of a ring, facing outward. */
function rimBolts(R0, z, n, y, x = 0, r = 0.0055, a0 = 0.5) {
  const g = K.group();
  for (let i = 0; i < n; i++) { const a = (i + a0) / n * Math.PI * 2; g.add(R.onFace(R.bolt(r), [x + Math.cos(a) * R0, y + Math.sin(a) * R0, z], [Math.cos(a), Math.sin(a), 0])); }
  return g;
}

/**
 * Focusing ring: a heavy 8-sided clamp band (outer radius R0, length l) with a bright steel lip, outward bolts
 * and cyan light segments on its side and top facets. o: { cyan: true, lens: false (a glowing lens band just
 * in front of the ring, radius o.lens) }.
 */
function focusRing(R0, l, z, y, o = {}) {
  const M = R.mats();
  const g = K.group();
  g.add(oct(R0, z, z + l, y, M.dark, 8, R0, 0, Math.min(0.01, l * 0.25)));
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
function emitter(r, z, y, o = {}, x = 0) {
  const M = R.mats();
  const g = K.group();
  const Ro = o.housing ?? r * 1.6, dep = o.depth ?? 0.09;
  g.add(oct(Ro, z - dep, z - 0.012, y, M.plate2, 8, Ro, x, 0.014));
  g.add(oct(Ro * 1.04, z - dep + 0.012, z - dep + 0.034, y, M.dark, 8, Ro * 1.04, x, 0.006));     // rear band
  // front bezel: a thick dark 8-sided frame ring
  g.add(oct(Ro * 0.98, z - 0.016, z + 0.004, y, M.dark, 8, Ro * 0.9, x, 0.006));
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
function coolant(points, r = 0.014, sleeves = [0.3, 0.7]) {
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
function capacitor(r, z0, z1, x, y, bands = 2) {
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
function powerBlock(w, h, d, zb, y0) {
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
    g.add(capacitor(0.026, z - d * 0.42, z + d * 0.42, sx * w * 0.24, yc, 1));
  }
  return { g, top: yc + 0.026, z, zr };
}

/**
 * Heat-sink spine on the roof: a row of thick plate fins across x, stepped in height, on a dark rail with a
 * glowing cyan core visible between the fins. From z0 to z1, base at y, fin width w, heights h0 (rear) to h1.
 */
function heatSpine(z0, z1, y, w, h0, h1, n) {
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
function strut(a, b, r) {
  const M = R.mats();
  const m = a.map((v, i) => v + (b[i] - v) * 0.5);
  return K.group(K.rod(a, m, r * 1.35, M.dark, 10), K.rod(m, b, r, M.steelLight, 10),
    R.cbox(r * 3.4, r * 3.4, r * 3.4, M.plate2, { c: r * 0.8, b: 0.003 }, a[0], a[1] - r * 1.7, a[2]),
    R.cbox(r * 3, r * 3, r * 3, M.plate2, { c: r * 0.7, b: 0.003 }, b[0], b[1] - r * 1.5, b[2]));
}

/** Rows of black cooling slots on the side facets of an 8-sided barrel (circumradius r) from z0 to z1. */
function slots(r, z0, z1, y, step = 0.03, facets = [1, 2, 6, 7]) {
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

// ---------------------------------------------------------------- heads

function plain() {
  const M = R.mats();
  const head = K.group(yoke());
  const H = housing({ w: 0.3, h: 0.24, d: 0.38, z: -0.09, y0: 0.05, cheek: 0.055 });
  head.add(H.g);
  const gy = 0.17;
  head.add(mantlet(H.zf - 0.02, gy, 0.3, 0.23, 0.13));
  // the projector barrel: a heavy 8-sided body with slotted side facets and an orange strip on top
  const z0 = H.zf + 0.04, zE = 0.61, r = 0.126;
  head.add(oct(r, z0, zE - 0.08, gy, M.plate2, 8));
  head.add(slots(r, z0 + 0.09, 0.38, gy, 0.028));
  { const s = R.strip(0.13, 0.014, 'orange', { vertical: true }); R.onFace(s, [0, gy + r * Math.cos(Math.PI / 8) + 0.002, 0.3], [0, 1, 0]); head.add(s); }
  // focusing rings: a thick rear ring at the mantlet and a pair before the emitter
  head.add(focusRing(0.155, 0.046, z0 + 0.01, gy));
  head.add(focusRing(0.15, 0.036, 0.4, gy, { lens: 0.136 }));
  head.add(focusRing(0.158, 0.036, 0.455, gy));
  // the emitter: a large glowing lens in an armoured iris
  head.add(emitter(0.1, zE, gy, { housing: 0.172, depth: 0.11, blades: 10, bolts: 10 }));
  // power block on the back, coolant lines from it over the roof edges down to the rear ring
  const P = powerBlock(0.26, 0.19, 0.1, H.zb - 0.005, 0.07);
  head.add(P.g);
  for (const sx of [-1, 1]) {
    head.add(coolant([[sx * 0.1, 0.27, H.zb - 0.06], [sx * 0.15, 0.32, H.zb + 0.04], [sx * 0.165, 0.315, -0.02], [sx * 0.13, 0.27, z0 + 0.0], [sx * 0.11, 0.25, z0 + 0.03]], 0.017, [0.62]));
  }
  const muzzles = [R.muzzle(head, 0, gy, zE + 0.03)];
  const hp = R.hardPoints({
    top: [[-0.07, H.yt + 0.04, -0.15], [0.07, H.yt + 0.04, -0.15]], roofY: H.yt + 0.04,
    sides: [{ p: [-H.w / 2 - 0.005, 0.17, -0.09], n: [-1, 0, 0] }, { p: [H.w / 2 + 0.005, 0.17, -0.09], n: [1, 0, 0] }],
    barrels: [{ x: 0, y: gy, z0: z0 + 0.06, z1: 0.392, r }],
    back: [0, 0.17, P.zr],
  });
  return { head, muzzles, hp };
}

function focus() {
  const M = R.mats();
  const head = K.group(yoke());
  const H = housing({ w: 0.26, h: 0.22, d: 0.42, z: -0.1, y0: 0.05, cheek: 0.05, long: 0.02 });
  head.add(H.g);
  const gy = 0.16;
  head.add(mantlet(H.zf - 0.02, gy, 0.22, 0.19, 0.088));
  // a barrel stepping down in three stages through a train of focusing rings, each with a glowing lens
  const z0 = H.zf + 0.03;
  head.add(oct(0.088, z0, 0.37, gy, M.plate2, 8));
  head.add(slots(0.088, z0 + 0.08, 0.35, gy, 0.026));
  head.add(focusRing(0.112, 0.04, z0 + 0.005, gy));
  head.add(focusRing(0.108, 0.034, 0.36, gy, { lens: 0.09 }));
  head.add(oct(0.07, 0.4, 0.53, gy, M.plate2, 8, 0.064));
  head.add(focusRing(0.09, 0.03, 0.455, gy, { lens: 0.07, cyan: false }));
  head.add(focusRing(0.088, 0.03, 0.52, gy, { lens: 0.07 }));
  head.add(oct(0.055, 0.55, 0.66, gy, M.plate2, 8, 0.05));
  head.add(focusRing(0.072, 0.026, 0.6, gy, { lens: 0.056, cyan: false }));
  head.add(focusRing(0.07, 0.026, 0.655, gy, { lens: 0.05 }));
  // the nozzle: a tapered armoured cone with a small intense emitter
  head.add(oct(0.058, 0.69, 0.735, gy, M.dark, 8, 0.046));
  head.add(emitter(0.026, 0.765, gy, { housing: 0.05, depth: 0.04, blades: 6, bolts: 6, core: 6 }));
  // long stabilising struts from the cheeks and the roof to the middle of the barrel
  for (const sx of [-1, 1]) head.add(strut([sx * 0.17, 0.2, H.zf - 0.04], [sx * 0.078, gy + 0.03, 0.48], 0.014));
  head.add(strut([0, H.yt + 0.03, H.zf - 0.04], [0, gy + 0.078, 0.44], 0.014));
  // the big heat-sink spine on the roof
  head.add(heatSpine(-0.31, 0.06, H.yt + 0.01, 0.1, 0.07, 0.13, 13));
  // power block and coolant lines along the cheeks into the first ring
  const P = powerBlock(0.22, 0.16, 0.08, H.zb - 0.025, 0.07);
  head.add(P.g);
  for (const sx of [-1, 1]) head.add(coolant([[sx * 0.08, 0.25, H.zb - 0.05], [sx * 0.15, 0.29, H.zb + 0.06], [sx * 0.16, 0.285, 0.0], [sx * 0.1, 0.23, z0 + 0.02]], 0.014, [0.62]));
  const muzzles = [R.muzzle(head, 0, gy, 0.79)];
  const hp = R.hardPoints({
    top: [[-0.115, H.yt + 0.03, -0.24], [0.115, H.yt + 0.03, -0.24]], roofY: H.yt + 0.03,
    sides: [{ p: [-H.w / 2 - 0.005, 0.15, -0.1], n: [-1, 0, 0] }, { p: [H.w / 2 + 0.005, 0.15, -0.1], n: [1, 0, 0] }],
    barrels: [{ x: 0, y: gy, z0: z0 + 0.05, z1: 0.35, r: 0.088 }],
    back: [0, 0.15, P.zr],
  });
  return { head, muzzles, hp };
}

function sweep() {
  const M = R.mats();
  const head = K.group(yoke());
  const H = housing({ w: 0.34, h: 0.18, d: 0.36, z: -0.11, y0: 0.05, cheek: 0.05 });
  head.add(H.g);
  const gy = 0.15;
  // a short thick neck from the housing to the emitter bar
  const z0 = H.zf - 0.02, zb = 0.3;
  head.add(mantlet(H.zf - 0.02, gy, 0.3, 0.17, 0.08));
  head.add(oct(0.08, z0, zb + 0.02, gy, M.plate2, 8));
  head.add(slots(0.08, z0 + 0.1, zb - 0.02, gy, 0.026, [2, 6]));
  head.add(focusRing(0.1, 0.034, z0 + 0.04, gy));
  // the wide emitter bar: a curved armoured block with five lenses fanned outward
  const half = 0.34, depth = 0.13, bh = 0.15, bend = 0.07;
  const fz = (x) => zb + depth - bend * (x / half) * (x / half);      // front face z at x
  const plan = [];
  for (let i = 0; i <= 12; i++) { const x = -half + i / 12 * 2 * half; plan.push([x, fz(x)]); }
  plan.push([half, zb - 0.0], [half - 0.04, zb - 0.03], [-half + 0.04, zb - 0.03], [-half, zb]);
  plan.reverse();
  const ybar = gy - bh / 2;
  head.add(K.at(R.prism(plan, bh, M.plate2, 0.014), 0, ybar, 0));
  // top and bottom armour plates (stepped), dark seam band along the front
  const planIn = plan.map(([x, z]) => [x * 0.94, zb + (z - zb) * 0.9]);
  head.add(K.at(R.prism(planIn, 0.026, M.plate, 0.009), 0, ybar + bh - 0.004, 0));
  head.add(K.at(R.prism(planIn.map(([x, z]) => [x * 0.9, z - 0.01]), 0.02, M.plateDark, 0.006), 0, ybar - 0.016, 0));
  head.add(R.onFace(R.inset(0.11, 0.07, M.plate2, { c: 0.014 }), [0, ybar + bh + 0.022, zb + 0.05], [0, 1, 0]));
  for (const sx of [-1, 1]) head.add(R.onFace(R.inset(0.2, 0.05, M.plate2, { c: 0.012 }), [sx * 0.17, ybar + bh + 0.022, zb + 0.055], [0, 1, 0]));
  head.add(R.onFace(R.vents(0.08, 0.04, 3, { vertical: true, slotLit: 'cyan' }), [0, ybar + bh + 0.037, zb + 0.05], [0, 1, 0]));
  for (const sx of [-1, 1]) {
    // strips and bolts on the top plate
    const s = R.strip(0.15, 0.014, 'orange'); R.onFace(s, [sx * 0.17, ybar + bh + 0.039, zb + 0.055], [0, 1, 0]); head.add(s);
    head.add(R.bolts([sx * 0.06, ybar + bh + 0.023, zb + 0.005], [sx * 0.26, ybar + bh + 0.023, zb + 0.005], 4, [0, 1, 0], 0.0055));
    // radiator wings at both ends: a stack of horizontal fins
    const xw = sx * (half + 0.012);
    head.add(R.cbox(0.03, bh + 0.03, depth + 0.02, M.dark, { c: 0.01, b: 0.005 }, xw, ybar - 0.015, zb + depth * 0.45));
    for (let i = 0; i < 5; i++) head.add(R.cbox(0.05, 0.01, depth * 0.9, i === 2 ? M.plate : M.plate2, { c: 0.003, b: 0.003 }, xw + sx * 0.035, ybar + 0.004 + i * 0.026, zb + depth * 0.45));
    head.add(R.onFace(R.strip(0.08, 0.011, 'cyan', { vertical: true }), [xw + sx * 0.016, ybar + bh * 0.5, zb + depth * 0.45], [sx, 0, 0]));
  }
  // the five lenses, each in its own iris, turned outward along the curved face
  const muzzles = [];
  const xs = [0, -0.135, 0.135, -0.265, 0.265];
  for (const x of xs) {
    const z = fz(x);
    const slope = (2 * bend * x / (half * half));          // dz/dx of the front face
    const yaw = Math.atan(slope);
    const e = emitter(0.05, 0.0, 0, { housing: 0.066, depth: 0.05, blades: 6, bolts: 6, core: 5.5 });
    e.position.set(x, gy, z + 0.035); e.rotation.y = yaw;
    head.add(e);
    muzzles.push(R.muzzle(head, x + Math.sin(yaw) * 0.05, gy, z + 0.035 + Math.cos(yaw) * 0.05));
  }
  // coolant manifold along the back of the bar, fed from the housing
  const man = R.zTube(0.02, -half * 0.8, half * 0.8, M.steel, 0, 0, 14); man.rotation.y = Math.PI / 2; man.position.set(0, gy + 0.03, zb - 0.045); head.add(man);
  for (const x of [-0.18, 0.18]) {
    const c = noSh(K.cyl(0.024, 0.024, 0.03, R.lit('cyan', 3.2), 14));
    c.geometry.translate(0, -0.015, 0); c.position.set(x, gy + 0.03, zb - 0.045); c.rotation.z = Math.PI / 2;
    head.add(c);
  }
  // power block and coolant lines from it over the cheeks to the manifold
  const P = powerBlock(0.28, 0.15, 0.09, H.zb - 0.005, 0.07);
  head.add(P.g);
  for (const sx of [-1, 1]) head.add(coolant([[sx * 0.11, 0.24, H.zb - 0.06], [sx * 0.19, 0.25, H.zb + 0.05], [sx * 0.2, 0.22, 0.05], [sx * 0.2, gy + 0.03, zb - 0.06], [sx * 0.24, gy + 0.03, zb - 0.045]], 0.015, [0.55]));
  const hp = R.hardPoints({
    top: [[-0.08, H.yt + 0.04, -0.17], [0.08, H.yt + 0.04, -0.17]], roofY: H.yt + 0.04,
    sides: [{ p: [-H.w / 2 - 0.005, 0.14, -0.11], n: [-1, 0, 0] }, { p: [H.w / 2 + 0.005, 0.14, -0.11], n: [1, 0, 0] }],
    barrels: [{ x: 0, y: gy, z0: z0 + 0.08, z1: zb - 0.06, r: 0.08 }],
    back: [0, 0.14, P.zr],
  });
  return { head, muzzles, hp };
}

function pulse() {
  const M = R.mats();
  const head = K.group(yoke());
  const H = housing({ w: 0.32, h: 0.26, d: 0.36, z: -0.12, y0: 0.05, cheek: 0.06 });
  head.add(H.g);
  const gy = 0.205, r = 0.128;
  // the short, very thick barrel
  const z0 = H.zf - 0.03, zE = 0.53;
  head.add(oct(r, z0, zE - 0.08, gy, M.plateDark, 16, r, 0, 0.014));
  // a crown of massive radiator fins over the top and sides of the breech (none below: clear of the collar)
  const nF = 13, fz0 = z0 + 0.02, fl = 0.13;
  for (let i = 0; i < nF; i++) {
    const a = -0.35 + i / (nF - 1) * (Math.PI + 0.7);              // from right-below over the top to left-below
    const f = R.cbox(0.014, 0.1, fl, i % 2 ? M.plate : M.plate2, { c: 0.006, b: 0.004, taper: 0.12, taperX: false }, 0, r - 0.01, fl / 2);
    const h = K.group(f); h.rotation.z = a - Math.PI / 2; h.position.set(0, gy, fz0);
    head.add(h);
  }
  for (const z of [fz0 - 0.022, fz0 + fl + 0.002]) { head.add(R.zRing(r + 0.022, 0.02, z, M.dark, 0, gy, 16, 0.005)); head.add(rimBolts(r + 0.022, z + 0.01, 10, gy)); }
  // four capacitor banks strapped around the barrel
  const cz0 = fz0 + fl + 0.035, cz1 = cz0 + 0.14;
  for (const [cx, cy] of [[-0.13, 0.09], [0.13, 0.09], [-0.15, -0.055], [0.15, -0.055]]) {
    head.add(capacitor(0.046, cz0, cz1, cx, gy + cy, 2));
  }
  for (const z of [cz0 + 0.025, cz1 - 0.045]) { head.add(R.zRing(r + 0.012, 0.02, z, M.dark, 0, gy, 16, 0.005)); }
  { const s = R.strip(0.12, 0.016, 'orange', { vertical: true }); R.onFace(s, [0, gy + r + 0.002, (cz0 + cz1) / 2], [0, 1, 0]); head.add(s); }
  // heavy ring in front of the banks, then the huge lens in a heavy iris
  head.add(focusRing(0.158, 0.04, cz1 + 0.01, gy));
  head.add(emitter(0.118, zE, gy, { housing: 0.185, depth: 0.09, blades: 10, bolts: 10 }));
  // power block on the back, coolant lines into the fin crown
  const P = powerBlock(0.3, 0.2, 0.1, H.zb - 0.005, 0.07);
  head.add(P.g);
  for (const sx of [-1, 1]) head.add(coolant([[sx * 0.12, 0.29, H.zb - 0.06], [sx * 0.17, 0.34, H.zb + 0.05], [sx * 0.18, 0.33, fz0 - 0.08], [sx * 0.12, 0.3, fz0 - 0.03]], 0.017, [0.6]));
  const muzzles = [R.muzzle(head, 0, gy, zE + 0.04)];
  const hp = R.hardPoints({
    top: [[-0.075, H.yt + 0.04, -0.17], [0.075, H.yt + 0.04, -0.17]], roofY: H.yt + 0.04,
    sides: [{ p: [-H.w / 2 - 0.005, 0.17, -0.12], n: [-1, 0, 0] }, { p: [H.w / 2 + 0.005, 0.17, -0.12], n: [1, 0, 0] }],
    barrels: [{ x: 0, y: gy, z0: cz0 - 0.03, z1: cz1 + 0.005, r: r + 0.004 }],
    back: [0, 0.17, P.zr],
  });
  return { head, muzzles, hp };
}

/** The Beam's heads: plain and its three specializations by PATHS id (src/rpg/contract.ts). */
export const HEADS = {
  plain: { name: 'Beam', build: plain },
  focus: { name: 'Focused Laser', build: focus },
  sweep: { name: 'Sweeping Laser', build: sweep },
  pulse: { name: 'Pulsed Laser', build: pulse },
};
