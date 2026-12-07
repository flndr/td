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
import { yoke, housing, mantlet, fins, zPrism as oct, ringBolts, rimBolts, focusRing, emitter, coolant, capRod as capacitor, powerBlock, heatSpine, braceStrut as strut, slots } from '../parts.js';
const { K } = R;

/** Model scale of the Beam's heads (applied by tower.js to the head and its hardware together). */
export const SCALE = 1.25;

// ---------------------------------------------------------------- small parts (not in the kit)

const noSh = (m) => { m.userData.noShadow = true; return m; };
/** Lens light: a hot orange rim and a near-white core. */
const LENS_RIM = 0xff9a3c, LENS_CORE = 0xffe2b8;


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
    barrels: [{ x: 0, y: gy, z0: z0 + 0.06, z1: 0.392, r, flare: 0.18 }],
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
    barrels: [{ x: 0, y: gy, z0: z0 + 0.05, z1: 0.35, r: 0.088, flare: 0.11 }],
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
    barrels: [{ x: 0, y: gy, z0: z0 + 0.08, z1: zb - 0.06, r: 0.08, flare: 0.42 }],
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
    // r: the envelope over the four capacitor banks (their outer faces about 0.2 from the axis), not the barrel's
    // 0.128, so barrel hardware clamps over the banks instead of sinking into them
    barrels: [{ x: 0, y: gy, z0: cz0 - 0.03, z1: cz1 + 0.005, r: 0.205 }],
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
