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
import { yoke, housing, cable, zDrumLegacy as zDrum, insulatorY, arcBolt, arcPair, prong, capCan as can, capBank, emitterBlock, sideCaps } from '../parts.js';
import * as P from '../parts.js';
/** Insulator stacks as approved and baked (discs tilted, see P.flatUp). Drop legacyTilt when the Arc is re-baked. */
const insulatorZ = (r, n, pitch, z0, x, y, o = {}) => P.insulatorZ(r, n, pitch, z0, x, y, { ...o, legacyTilt: true });
import { COLLAR_R } from '../base.js';
const { K, THREE } = R;

/** Model scale of the Arc's heads (tower.js scales the head and its hardware together). */
export const SCALE = 1.25;

/** White-blue of the arcs themselves (hotter than the cyan strips). */
const ARC_WHITE = 0xd6f7ff;
const noSh = (m) => { m.userData.noShadow = true; return m; };

// ---------------------------------------------------------------- parts (not in the kit)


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
    barrels: [{ x: 0, y: gy, z0: zl0 + 0.08, z1: z1 - 0.16, r: 0.085 }],   // the lance is a cone: r at its start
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
