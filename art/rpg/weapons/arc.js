// Arc: the lightning weapon. Electrical bolts that strike and jump between enemies. Four heads (PATHS ids):
//   plain    a heavy tuning-fork emitter: two thick armoured electrode prongs on stacked insulators, a bright
//            arc between their tips, fat conduits from two capacitor blocks on the cheeks
//   chain    Chain Lightning: a wide claw of five forward tines of different lengths on a crescent manifold,
//            sparks jumping from tip to tip, five conduits from a bus box on the roof
//   voltage  High Voltage: one massive lance on a stack of big insulator discs, a long faceted spike, and an
//            oversized capacitor bank on the back
//   network  Tesla Network: four forked emitter masts on the roof joined by standing arcs, and a short
//            three-prong projector in front
// The energy of the primary weapon is cyan and white-blue (purple belongs to secondary hardware). A lightning
// weapon here is never a coil with a ball on top: prongs, tines, forks, insulator stacks, capacitor cans.
// Each build() returns { head, muzzles, hp }: head = Group with its origin at the base's pivot, nose +Z.
import * as R from '../kit.js';
import { COLLAR_R } from '../base.js';
import { yoke, housing, cable } from './gunner.js';
const { K, THREE } = R;

/** Model scale of the Arc's heads (tower.js scales the head and its hardware together). */
export const SCALE = 1.25;

/** White-blue of the arcs themselves (hotter than the cyan strips). */
const ARC_WHITE = 0xd6f7ff;
const noSh = (m) => { m.userData.noShadow = true; return m; };

// ---------------------------------------------------------------- parts (not in the kit)

/** A drum (faceted disc) along +Z from z, radius r, length l, centred on (x, y). rTop: radius at the far end. */
function zDrum(r, l, mat, z, x = 0, y = 0, n = 12, c = 0.006, rTop = r) {
  const d = R.drum(r, l, mat, n, c, rTop);
  d.rotation.set(Math.PI / 2, 0, Math.PI / n);
  d.position.set(x, y, z);
  return d;
}

/**
 * Insulator stack along +Z: a dark core with n stacked faceted discs (light gunmetal, chamfered rims), a dark
 * spacer between them and a thin cyan glow ring in every other gap; heavy end flanges with bolts.
 * Returns the group; the stack runs from z0 to z0 + n * pitch.
 */
function insulatorZ(r, n, pitch, z0, x = 0, y = 0, o = {}) {
  const M = R.mats();
  const g = K.group();
  const z1 = z0 + n * pitch;
  g.add(R.zTube(r * 0.55, z0 - 0.01, z1 + 0.01, M.dark, x, y, 12));
  for (let i = 0; i < n; i++) {
    const rr = r * (o.shrink ? 1 - o.shrink * i / Math.max(1, n - 1) : 1);
    const z = z0 + i * pitch + pitch * 0.12;
    g.add(zDrum(rr, pitch * 0.62, i % 2 ? M.plate2 : M.plate, z, x, y, 12, Math.min(0.008, pitch * 0.2)));
    if (i < n - 1 && i % 2 === 0) g.add(noSh(R.zRing(rr * 0.72, pitch * 0.22, z + pitch * 0.7, R.lit('cyan', 3.2), x, y, 16, 0.001)));
  }
  // flanges at both ends: dark octagonal plates with a ring of bolts
  for (const [z, s] of [[z0 - 0.022, 1], [z1, -1]]) {
    g.add(zDrum(r * 1.12, 0.022, M.dark, z, x, y, 8, 0.006));
    for (let i = 0; i < 6; i++) {
      const a = (i + 0.5) / 6 * Math.PI * 2;
      g.add(R.onFace(R.bolt(0.0055), [x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9, s > 0 ? z0 : z1 + 0.022], [0, 0, s > 0 ? -1 : 1]));
    }
  }
  return g;
}

/** Vertical insulator stack standing on y = 0 (mast segment): n discs of radius r, pitch p. Returns { g, top }. */
function insulatorY(r, n, p) {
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
function arcBolt(a, b, seed = 3, amp = 0.025, n = 7, r = 0.004, color = ARC_WHITE, I = 5.5) {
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
function arcPair(a, b, seed, amp = 0.03, n = 8, r = 0.0045) {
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
function prong(len, o = {}) {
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
function can(r, h) {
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
function capBank(nx, nz, r, h, o = {}) {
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
    g.add(K.at(can(r, h), x, 0.025, z));
  }
  return { g, w, d, h: h + 0.05 };
}

/** The front emitter block of every Arc head: a chamfered armoured frame with an inset plate and markers. */
function emitterBlock(z, y, w, h, o = {}) {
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
function sideCaps(sx, x, y, z) {
  const M = R.mats();
  const g = K.group();
  const b = capBank(1, 3, 0.03, 0.11, { lit: 'cyan', wall: 0.55 });
  g.add(K.at(b.g, x, y, z));
  // a heavy mount bracket back to the housing
  g.add(R.cbox(0.05, 0.05, b.d * 0.6, M.dark, { c: 0.01, b: 0.005 }, x - sx * (b.w / 2 + 0.01), y + 0.01, z));
  return { g, w: b.w, d: b.d, top: y + b.h };
}

// ---------------------------------------------------------------- heads

function plain() {
  const M = R.mats();
  const head = K.group(yoke());
  const H = housing({ w: 0.29, h: 0.23, d: 0.38, z: -0.08, y0: 0.05 });
  head.add(H.g);
  const gy = 0.17;
  head.add(emitterBlock(H.zf - 0.02, gy, 0.28, 0.21));
  // the fork: a heavy yoke bar across both prong roots, two sleeves, two insulator stacks, two prongs
  const sep = 0.11, zb = H.zf + 0.04;
  // the stem of the fork: a heavy bridge block across both prong roots
  head.add(R.cbox(sep * 2 + 0.13, 0.12, 0.07, M.plate2, { c: 0.035, b: 0.012 }, 0, gy - 0.06, zb + 0.005));
  head.add(R.cbox(sep * 2 + 0.08, 0.02, 0.05, M.plate, { c: 0.008, b: 0.004 }, 0, gy + 0.06, zb + 0.005));
  head.add(R.onFace(R.strip(0.12, 0.014, 'cyan'), [0, gy + 0.0, zb + 0.041], [0, 0, 1]));
  head.add(R.bolts([-0.12, gy - 0.04, zb + 0.041], [0.12, gy - 0.04, zb + 0.041], 4, [0, 0, 1], 0.0055));
  const zi0 = zb + 0.07, n = 4, pitch = 0.045, zi1 = zi0 + n * pitch, z1 = 0.7;
  for (const sx of [-1, 1]) {
    const x = sx * sep;
    head.add(R.zRing(0.085, 0.035, zb + 0.035, M.dark, x, gy, 8, 0.008));
    head.add(insulatorZ(0.075, n, pitch, zi0, x, gy));
    const p = prong(z1 - zi1 - 0.012, { w: 0.07, h0: 0.14, h1: 0.08, tipLen: 0.04, horn: -sx });
    p.position.set(x, gy, zi1 + 0.014);
    head.add(p);
  }
  // the arc between the two inward horns at the prong tips
  const tz = z1 - 0.068, hx = sep - 0.035 - 0.018 - 0.014;
  head.add(arcPair([-hx, gy + 0.004, tz], [hx, gy + 0.004, tz], 7, 0.04, 8, 0.009));
  head.add(arcBolt([-hx, gy + 0.004, tz], [hx, gy + 0.004, tz], 12, 0.05, 6, 0.005));
  // the discharge bows up over the gap, so it reads from above in every facing
  const top = [0.004, gy + 0.075, tz + 0.012];
  head.add(arcBolt([-hx, gy + 0.01, tz], top, 14, 0.025, 5, 0.0075));
  head.add(arcBolt(top, [hx, gy + 0.01, tz], 15, 0.025, 5, 0.0075));
  head.add(arcBolt([-sep, gy + 0.035, tz + 0.02], [0, gy + 0.05, tz + 0.03], 16, 0.02, 4, 0.004, R.LIGHT.cyan, 4.4));
  // a second, thinner arc further back between the inner faces of the prongs, on white-hot contact strips
  const zm = tz - 0.13, ix = sep - 0.035;
  for (const sx of [-1, 1]) head.add(noSh(R.cbox(0.005, 0.03, 0.07, R.lit(ARC_WHITE, 4.5), { c: 0.002, b: 0.0015 }, sx * (ix - 0.001), gy - 0.012, zm)));
  head.add(arcBolt([-ix, gy + 0.004, zm], [ix, gy + 0.004, zm + 0.01], 21, 0.03, 7, 0.0055, R.LIGHT.cyan, 4.6));
  // capacitor blocks on both cheeks with fat conduits into the insulator roots
  const cx = H.w / 2 + 0.035;
  for (const sx of [-1, 1]) {
    const c = sideCaps(sx, sx * cx, 0.11, -0.1);
    head.add(c.g);
    head.add(cable([[sx * cx, c.top - 0.01, -0.04], [sx * (cx - 0.01), c.top + 0.02, 0.04], [sx * (sep + 0.06), gy + 0.07, zb - 0.01], [sx * sep, gy + 0.05, zi0 + 0.01]], 0.014, 2));
  }
  const muzzles = [R.muzzle(head, 0, gy + 0.004, tz)];
  const hp = R.hardPoints({
    top: [[-0.07, H.yt + 0.04, -0.15], [0.07, H.yt + 0.04, -0.15]], roofY: H.yt + 0.04,
    sides: [{ p: [-(cx + 0.06), 0.15, -0.1], n: [-1, 0, 0] }, { p: [cx + 0.06, 0.15, -0.1], n: [1, 0, 0] }],
    barrels: [{ x: -sep, y: gy, z0: zi1 + 0.04, z1: z1 - 0.12, r: 0.055 }, { x: sep, y: gy, z0: zi1 + 0.04, z1: z1 - 0.12, r: 0.055 }],
    back: [0, 0.17, H.zb],
  });
  return { head, muzzles, hp };
}

function chain() {
  const M = R.mats();
  const head = K.group(yoke());
  const H = housing({ w: 0.3, h: 0.22, d: 0.36, z: -0.1, y0: 0.05, cheek: 0.055 });
  head.add(H.g);
  const gy = 0.16;
  // crescent manifold: a wide armoured plate in front of the housing (plan outline), two layers
  const mz0 = H.zf - 0.03, mz1 = mz0 + 0.13;
  const crescent = (w0, w1, z0, z1) => [[-w0, z0], [w0, z0], [w1, z1 - 0.07], [w1 * 0.6, z1], [-w1 * 0.6, z1], [-w1, z1 - 0.07]];
  head.add(K.at(R.prism(crescent(0.17, 0.28, mz0, mz1), 0.13, M.plate2, 0.014), 0, gy - 0.065, 0));
  head.add(K.at(R.prism(crescent(0.14, 0.24, mz0 + 0.01, mz1 - 0.025), 0.022, M.plate, 0.008), 0, gy + 0.065, 0));
  head.add(K.at(R.prism(crescent(0.15, 0.26, mz0 + 0.005, mz1 - 0.01), 0.02, M.dark, 0.006), 0, gy - 0.085, 0));
  head.add(R.onFace(R.strip(0.18, 0.014, 'orange'), [0, gy + 0.087, mz0 + 0.04], [0, 1, 0]));
  // the manifold's top: inset wing panels with lit vents, bolt rows along the front edge
  for (const sx of [-1, 1]) {
    const wx = sx * 0.17, wz = mz0 + 0.055;
    head.add(R.onFace(R.inset(0.08, 0.06, M.plate2, { c: 0.012 }), [wx, gy + 0.087, wz], [0, 1, 0], 0));
    head.add(R.onFace(R.vents(0.06, 0.032, 3, { slotLit: 'cyan' }), [wx, gy + 0.103, wz], [0, 1, 0]));
    head.add(R.bolts([sx * 0.06, gy + 0.088, mz1 - 0.035], [sx * 0.2, gy + 0.088, mz1 - 0.06], 3, [0, 1, 0], 0.0055));
  }
  for (const sx of [-1, 1]) head.add(R.onFace(R.vents(0.06, 0.045, 3, { vertical: true, slotLit: 'cyan' }), [sx * 0.235, gy + 0.035, mz1 - 0.04], [sx * 0.75, 0, 0.66]));
  // five tines fanned out, different lengths: a wide claw
  const fan = [[-0.72, 0.4, 0], [-0.36, 0.47, 0], [0, 0.54, 0], [0.36, 0.47, 0], [0.72, 0.4, 0]];
  const tips = [];
  const muzzles = [];
  fan.forEach(([a, len, xo], i) => {
    const root = [Math.sin(a) * 0.16, gy, mz1 - 0.06 + Math.cos(a) * 0.02];
    const g = K.group();
    g.add(insulatorZ(0.054, 2, 0.038, 0.0, 0, 0));
    // the outer tines curl back inward at the end: a straight prong and a hooked steel claw tip
    const hook = i === 2 ? 0 : -Math.sign(a) * (Math.abs(a) > 0.5 ? 0.75 : 0.45);
    const hl = 0.11, pl = len - 0.09 - (hook ? hl * 0.8 : 0);
    const p = prong(pl, { w: 0.06, h0: 0.11, h1: 0.058, tipLen: hook ? 0.0 : 0.05, noTip: !!hook });
    p.position.set(0, 0, 0.09);
    g.add(p);
    const mark = new THREE.Object3D();
    if (hook) {
      const c = K.group();
      c.add(R.slab([[0, -0.03], [hl * 0.55, -0.026], [hl, -0.004], [hl, 0.006], [hl * 0.5, 0.03], [0, 0.03]], 0.05, M.plate, 0.008));
      c.add(R.slab([[0.01, -0.012], [hl * 0.6, -0.01], [hl * 0.8, 0.0], [hl * 0.6, 0.014], [0.01, 0.014]], 0.058, M.dark, 0.004));
      c.add(noSh(K.taper([[0, 0.002, hl - 0.006], [0, 0.002, hl + 0.04]], 0.013, 0.002, R.lit('cyan', 4.4), 8, 8)));
      mark.position.set(0, 0.002, hl + 0.035); c.add(mark);
      c.position.set(0, 0.004, 0.09 + pl - 0.012);
      c.rotation.y = hook;
      g.add(c);
    } else { mark.position.set(0, 0.004, 0.09 + pl - 0.004); g.add(mark); }
    g.position.set(...root);
    g.rotation.y = a;
    head.add(g);
    head.updateMatrixWorld(true);
    const tl = mark.getWorldPosition(new THREE.Vector3());
    tips.push([tl.x, tl.y, tl.z]);
    muzzles.push(R.muzzle(head, tl.x, tl.y, tl.z));
    void xo;
  });
  // sparks jumping from tip to tip, and a fork from the middle tip
  for (let i = 0; i < 4; i++) head.add(arcPair(tips[i], tips[i + 1], 30 + i * 7, 0.02, 6, 0.006));
  head.add(arcBolt(tips[2], [tips[2][0] + 0.03, tips[2][1] + 0.03, tips[2][2] + 0.05], 61, 0.02, 4, 0.0035));
  // bus box on the roof front with five conduits down to the tine roots
  const by = H.yt + 0.03, bz = -0.02;
  head.add(R.cbox(0.2, 0.06, 0.08, M.plate2, { c: 0.016, b: 0.008 }, 0, by, bz));
  head.add(R.cbox(0.17, 0.014, 0.06, M.plate, { c: 0.006, b: 0.003 }, 0, by + 0.06, bz));
  head.add(R.onFace(R.strip(0.12, 0.012, 'cyan'), [0, by + 0.03, bz + 0.041], [0, 0, 1]));
  head.add(R.bolts([-0.08, by + 0.067, bz], [0.08, by + 0.067, bz], 4, [0, 1, 0], 0.005));
  fan.forEach(([a], i) => {
    const x0 = (i - 2) * 0.035, root = [Math.sin(a) * 0.17, gy + 0.03, mz1 - 0.05 + Math.cos(a) * 0.02];
    head.add(cable([[x0, by + 0.03, bz + 0.04], [x0 * 1.3, by + 0.02, bz + 0.1], [root[0] * 0.9, gy + 0.09, mz0 + 0.05], [root[0], root[1] + 0.03, root[2] - 0.02]], 0.0085, 1));
  });
  const hp = R.hardPoints({
    top: [[-0.07, H.yt + 0.04, -0.17], [0.07, H.yt + 0.04, -0.17]], roofY: H.yt + 0.04,
    sides: [{ p: [-(H.w / 2 + 0.005), 0.15, -0.1], n: [-1, 0, 0] }, { p: [H.w / 2 + 0.005, 0.15, -0.1], n: [1, 0, 0] }],
    barrels: [{ x: 0, y: gy, z0: mz1 + 0.1, z1: mz1 + 0.36, r: 0.045 }],
    back: [0, 0.16, H.zb],
  });
  return { head, muzzles, hp };
}

function voltage() {
  const M = R.mats();
  const head = K.group(yoke());
  const H = housing({ w: 0.3, h: 0.24, d: 0.36, z: -0.06, y0: 0.05, cheek: 0.06 });
  head.add(H.g);
  const gy = 0.2;
  head.add(emitterBlock(H.zf - 0.02, gy, 0.29, 0.22, { vent: false }));
  // stacked insulator discs, large and shrinking toward the lance, between two heavy flanges
  const zi0 = H.zf + 0.05, n = 5, pitch = 0.045;
  head.add(R.zRing(0.15, 0.045, zi0 - 0.055, M.dark, 0, gy, 8, 0.01));
  head.add(insulatorZ(0.14, n, pitch, zi0, 0, gy, { shrink: 0.32 }));
  const zi1 = zi0 + n * pitch;
  // lance: a faceted octagonal spike with collars, root vanes and a white-hot point
  const zl0 = zi1 + 0.02, z1 = 0.8;
  head.add(zDrum(0.1, 0.06, M.plate2, zi1 + 0.02, 0, gy, 8, 0.014));
  // the spike: a heavy octagonal steel core under a light armoured taper, banded by dark and steel collars
  head.add(zDrum(0.092, z1 - zl0 - 0.08, M.plate, zl0 + 0.06, 0, gy, 8, 0.012, 0.024));
  for (const [t, rr, m] of [[0.0, 0.1, M.dark], [0.1, 0.092, M.steelLight], [0.34, 0.072, M.dark], [0.58, 0.052, M.steelLight]]) head.add(zDrum(rr, t ? 0.02 : 0.03, m, zl0 + 0.06 + t * (z1 - zl0 - 0.08), 0, gy, 8, 0.005));
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2; head.add(R.onFace(R.bolt(0.006), [Math.cos(a) * 0.085, gy + Math.sin(a) * 0.085, zl0 + 0.09], [0, 0, 1])); }
  // cyan lines along the lance facets
  for (const sx of [-1, 1]) {
    // along the facet edge at 45 degrees, following the taper (radius 0.085 -> 0.026 over the spike)
    const za = zl0 + 0.1, zb2 = z1 - 0.14, zs0 = zl0 + 0.06, zs1 = z1 - 0.02;
    const rad = (z) => (0.092 + (0.024 - 0.092) * (z - zs0) / (zs1 - zs0)) * 0.95;
    const c = Math.SQRT1_2;
    head.add(noSh(K.rod([sx * rad(za) * c, gy + rad(za) * c, za], [sx * rad(zb2) * c, gy + rad(zb2) * c, zb2], 0.006, R.lit('cyan', 3.6), 6)));
  }
  const tip = K.taper([[0, gy, z1 - 0.03], [0, gy, z1 + 0.035]], 0.024, 0.002, R.lit(ARC_WHITE, 5.5), 8, 8);
  head.add(noSh(tip));
  // a crackle of short discharges around the point
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2 + 0.6;
    head.add(arcBolt([0, gy, z1 - 0.01], [Math.cos(a) * 0.06, gy + Math.sin(a) * 0.06, z1 - 0.12], 80 + i, 0.022, 4, 0.0045));
  }
  // oversized capacitor bank on the back: 3 x 2 big cans in an armoured tray, on a heavy rear frame
  const bank = capBank(3, 2, 0.042, 0.17, { lit: 'cyan', wall: 0.45 });
  const bz = H.zb - bank.d / 2 + 0.05, by = 0.12;
  head.add(R.cbox(bank.w + 0.02, 0.07, bank.d * 0.7, M.dark, { c: 0.02, b: 0.008 }, 0, by - 0.065, bz + 0.02));
  head.add(K.at(bank.g, 0, by, bz));
  // fat conduits from the bank over the cheeks into the insulator root
  for (const sx of [-1, 1]) {
    head.add(cable([[sx * bank.w * 0.32, by + bank.h - 0.01, bz + bank.d * 0.3], [sx * (H.w / 2 - 0.02), H.yt + 0.03, -0.02], [sx * 0.12, gy + 0.11, H.zf + 0.01], [sx * 0.09, gy + 0.05, zi0 - 0.03]], 0.017, 2));
  }
  const muzzles = [R.muzzle(head, 0, gy, z1 + 0.02)];
  const hp = R.hardPoints({
    top: [[-0.07, H.yt + 0.04, -0.02], [0.07, H.yt + 0.04, -0.02]], roofY: H.yt + 0.04,
    sides: [{ p: [-(H.w / 2 + 0.005), 0.15, -0.02], n: [-1, 0, 0] }, { p: [H.w / 2 + 0.005, 0.15, -0.02], n: [1, 0, 0] }],
    barrels: [{ x: 0, y: gy, z0: zl0 + 0.28, z1: z1 - 0.1, r: 0.05 }],
    back: [0, 0.2, bz - bank.d / 2],
  });
  return { head, muzzles, hp };
}

/** One forked emitter mast standing on y = 0: socket, insulator stack, a two-tine fork on a crossbar. */
function mast(nDisc, fork = 0.05) {
  const M = R.mats();
  const g = K.group();
  g.add(R.cbox(0.095, 0.035, 0.095, M.dark, { c: 0.016, b: 0.006 }, 0, 0, 0));
  g.add(R.bolts([-0.034, 0.036, 0.034], [0.034, 0.036, 0.034], 2, [0, 1, 0], 0.005));
  const s = insulatorY(0.042, nDisc, 0.028);
  s.g.position.y = 0.025; g.add(s.g);
  const y0 = 0.025 + s.top;
  g.add(R.cbox(0.06, 0.03, 0.05, M.steel, { c: 0.01, b: 0.004 }, 0, y0, 0));
  g.add(R.cbox(fork * 2 + 0.03, 0.022, 0.032, M.plate2, { c: 0.008, b: 0.003 }, 0, y0 + 0.026, 0));
  const tips = [];
  for (const sx of [-1, 1]) {
    const a = [sx * fork, y0 + 0.03, 0], b = [sx * (fork + 0.012), y0 + 0.108, 0];
    g.add(R.cbox(0.022, 0.075, 0.026, M.plate, { c: 0.006, b: 0.003, taper: 0.4 }, sx * (fork + 0.004), y0 + 0.034, 0));
    g.add(noSh(K.taper([[b[0], b[1] - 0.006, 0], [b[0], b[1] + 0.032, 0]], 0.009, 0.0015, R.lit('cyan', 4.4), 6, 6)));
    tips.push([b[0], b[1] + 0.024, 0]);
  }
  g.add(arcBolt(tips[0], tips[1], 90 + nDisc, 0.02, 5, 0.003));
  g.userData.tips = tips;
  g.userData.top = y0 + 0.13;
  return g;
}

function network() {
  const M = R.mats();
  const head = K.group(yoke());
  const H = housing({ w: 0.34, h: 0.22, d: 0.4, z: -0.08, y0: 0.05, cheek: 0.055 });
  head.add(H.g);
  const gy = 0.18;
  // a broad roof platform for the masts
  const py = H.yt + 0.005, pw = 0.36, pd = 0.34, pz = -0.09;
  head.add(R.cbox(pw, 0.03, pd, M.plateDark, { c: 0.03, b: 0.01 }, 0, py, pz));
  head.add(R.cbox(pw - 0.04, 0.012, pd - 0.04, M.plate2, { c: 0.024, b: 0.005 }, 0, py + 0.03, pz));
  for (const sz of [-1, 1]) head.add(R.onFace(R.strip(0.18, 0.012, sz > 0 ? 'orange' : 'cyan'), [0, py + 0.015, pz + sz * (pd / 2 + 0.001)], [0, 0, sz]));
  const top = py + 0.042;
  // four masts at the corners: taller at the back
  const spots = [[-0.135, pz + 0.12, 3], [0.135, pz + 0.12, 3], [-0.135, pz - 0.12, 5], [0.135, pz - 0.12, 5]];
  const heads = [];
  for (const [x, z, nd] of spots) {
    const m = mast(nd, 0.04);
    m.position.set(x, top, z);
    m.rotation.y = x < 0 ? 0.35 : -0.35;
    head.add(m);
    m.updateMatrixWorld(true);
    const t = m.userData.tips.map((p) => new THREE.Vector3(...p).applyEuler(m.rotation).add(m.position));
    heads.push(t);
  }
  // standing links between the masts (a ring of arcs) and a crossing link
  const near = (A, B) => { let best = null, d = 1e9; for (const a of A) for (const b of B) { const dd = a.distanceTo(b); if (dd < d) { d = dd; best = [a, b]; } } return best.map((v) => [v.x, v.y, v.z]); };
  [[0, 1], [2, 3], [0, 2], [1, 3]].forEach(([i, j], k) => { const [a, b] = near(heads[i], heads[j]); head.add(arcPair(a, b, 120 + k * 9, 0.028, 8, 0.005)); });
  // cables from the platform to each mast socket
  // forward projector: an octagonal emitter barrel with three short prongs around a white-hot core
  head.add(emitterBlock(H.zf - 0.02, gy, 0.3, 0.2));
  const z0 = H.zf + 0.06, z1 = 0.64;
  head.add(insulatorZ(0.1, 3, 0.045, z0, 0, gy));
  const zp = z0 + 0.135 + 0.025;
  head.add(zDrum(0.12, 0.07, M.plate2, zp, 0, gy, 8, 0.014));
  head.add(zDrum(0.126, 0.018, M.dark, zp + 0.025, 0, gy, 8, 0.005));
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2; head.add(R.onFace(R.bolt(0.006), [Math.cos(a) * 0.1, gy + Math.sin(a) * 0.1, zp + 0.07], [0, 0, 1])); }
  for (let i = 0; i < 3; i++) {
    const a = Math.PI / 2 + i / 3 * Math.PI * 2;
    const g = prong(z1 - zp - 0.07, { w: 0.05, h0: 0.075, h1: 0.045, tipLen: 0.045 });
    const k = K.group(g);
    g.position.set(0, 0.07, 0);
    k.rotation.z = a - Math.PI / 2;
    k.position.set(0, gy, zp + 0.06);
    // tines lean inward toward the core at the tips
    g.rotation.x = 0.1;
    head.add(k);
  }
  const core = K.taper([[0, gy, zp + 0.06], [0, gy, z1 - 0.05]], 0.03, 0.008, R.lit(ARC_WHITE, 4.5), 10, 8);
  head.add(noSh(core));
  const muzzles = [R.muzzle(head, 0, gy, z1 - 0.02)];
  const hp = R.hardPoints({
    top: [[-0.05, top, pz], [0.05, top, pz]], roofY: top,
    sides: [{ p: [-(H.w / 2 + 0.005), 0.15, -0.08], n: [-1, 0, 0] }, { p: [H.w / 2 + 0.005, 0.15, -0.08], n: [1, 0, 0] }],
    barrels: [{ x: 0, y: gy, z0: zp + 0.09, z1: z1 - 0.07, r: 0.09, cluster: true }],
    back: [0, 0.16, H.zb],
  });
  return { head, muzzles, hp };
}

/** The Arc's heads: plain and its three specializations by PATHS id (src/rpg/contract.ts). */
export const HEADS = {
  plain: { name: 'Arc', build: plain },
  chain: { name: 'Chain Lightning', build: chain },
  voltage: { name: 'High Voltage', build: voltage },
  network: { name: 'Tesla Network', build: network },
};
void COLLAR_R;
