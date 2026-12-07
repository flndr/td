// Railgun: the piercing weapon. Four heads: the plain head and the three specializations (PATHS ids):
//   plain     a long flat rail assembly: two parallel armoured rails with a glowing cyan channel between them,
//             clamp frames, a muzzle frame and capacitor blocks along both sides (the owner's Railgun concept)
//   velocity  Hypervelocity: very long, slim, tapering rails through a row of cyan accelerator rings, a row of
//             slender capacitors on racks beside the rails and a counterweight at the back (the longest weapon)
//   mass      Mass Driver: short, enormously thick rails behind a huge slug chamber (a glowing slug in a barred
//             window), giant capacitor banks on both sides and diagonal bracing (the heaviest weapon)
//   multi     Multi-Rail: three rail pairs side by side in a wide flat array on shared cross frames, each with
//             its own glowing channel and muzzle frame (the centre pair longest)
// Each build() returns { head, muzzles, hp }: head = Group with its origin at the base's pivot, nose +Z.
// Built on the Gunner's shared parts (yoke, housing, cable) so the family reads as one machine.
import * as R from '../kit.js';
import { yoke, housing, cable, along, rail, railPair, breech, capBlock as capacitor, capCellUp as cell, strut } from '../parts.js';
import { COLLAR_R } from '../base.js';
const { K } = R;

/** Model scale of the Railgun's heads (as the Gunner: tower.js scales head and hardware together). */
export const SCALE = 1.25;

const glow = (m) => { m.userData.noShadow = true; return m; };


// ---------------------------------------------------------------- rails


/** Half-diagonal of a rail pair (for the barrel hard point: secondaries wrap bands of this radius around it). */
const reach = (p, z) => Math.hypot(p.W / 2 + 0.006, p.hz(z) / 2 + 0.02);

// ---------------------------------------------------------------- housing parts


/** Hard points shared by the heads: roof spots, the housing's side faces, the back face. */
function baseHp(H, y = 0.15, zTop = -0.15, sides = null) {
  return {
    top: [[-0.07, H.yt + 0.04, zTop], [0.07, H.yt + 0.04, zTop]], roofY: H.yt + 0.04,
    sides: sides ?? [{ p: [H.w / 2 + 0.005, y, -0.08], n: [1, 0, 0] }, { p: [-H.w / 2 - 0.005, y, -0.08], n: [-1, 0, 0] }],
    back: [0, y, H.zb],
  };
}

// ---------------------------------------------------------------- heads

function plain() {
  const M = R.mats();
  const head = K.group(yoke());
  const H = housing({ w: 0.28, h: 0.22, d: 0.38, z: -0.08, y0: 0.05 });
  head.add(H.g);
  const gy = 0.175, z0 = H.zf - 0.03, z1 = 0.68;
  const P = railPair({ y: gy, z0, z1, sep: 0.135, w: 0.062, h: 0.14, clamps: [0.27, 0.62], bridges: [0.62], litClamps: [0.27], plateStart: 0.2 });
  head.add(P.g);
  head.add(breech(H.zf - 0.02, gy, 0.31, 0.25));
  // capacitor blocks along both sides of the rails' rear half, on brackets, cabled into the housing
  for (const s of [-1, 1]) {
    const xc = s * (0.135 / 2 + 0.062 / 2 + 0.018 + 0.038);
    for (const [zc, l] of [[H.zf + 0.1, 0.11], [H.zf + 0.22, 0.09]]) {
      head.add(K.at(capacitor(s, 0.076, 0.1, l), xc, gy - 0.075, zc));
      head.add(R.cbox(0.03, 0.022, l * 0.6, M.dark, { c: 0.005, b: 0.003 }, s * (0.1 + 0.012), gy - 0.08, zc));
    }
    head.add(cable([[xc, gy + 0.05, H.zf + 0.1], [xc * 1.05, gy + 0.075, H.zf + 0.02], [s * (H.w / 2 - 0.03), gy + 0.06, H.zf - 0.06]], 0.009, 1));
  }
  // a support strut under the rails from the housing
  head.add(strut([0, 0.075, H.zf - 0.02], [0, gy - 0.115, z0 + 0.3], 0.016));
  const zb0 = H.zf + 0.29;
  const hp = R.hardPoints({ ...baseHp(H, 0.15, -0.15), barrels: [{ x: 0, y: gy, z0: zb0, z1: z1 - P.mL - 0.01, r: reach(P, zb0), kind: 'pair', w: P.W, h: P.hz(zb0) + 0.04 }] });
  const muzzles = [R.muzzle(head, ...P.muzzle)];
  return { head, muzzles, hp };
}

function velocity() {
  const M = R.mats();
  const head = K.group(yoke((COLLAR_R - 0.03) / SCALE));
  const H = housing({ w: 0.24, h: 0.2, d: 0.42, z: -0.1, y0: 0.05, cheek: 0.045, long: 0.02 });
  head.add(H.g);
  const gy = 0.16, z0 = H.zf - 0.03, z1 = 0.82;
  const rings = [0.43, 0.505, 0.58, 0.655, 0.73].map((z) => (z - z0) / (z1 - z0));
  const P = railPair({ y: gy, z0, z1, sep: 0.07, w: 0.032, h: 0.085, taper: 0.38, segs: 7, rings, ringL: 0.03, clamps: [0.08], muzzleL: 0.055, segStep: 0.055, plateStart: 0.02 });
  head.add(P.g);
  head.add(breech(H.zf - 0.02, gy, 0.22, 0.18));
  // racks of slender capacitors along both sides of the rails' rear part
  for (const s of [-1, 1]) {
    const xr = s * (0.07 / 2 + 0.032 / 2 + 0.05);
    const za = H.zf + 0.04, zb = 0.37;
    head.add(R.cbox(0.05, 0.016, zb - za + 0.03, M.plate2, { c: 0.008, b: 0.005 }, xr, gy - 0.06, (za + zb) / 2));
    head.add(R.cbox(0.054, 0.01, zb - za + 0.04, M.dark, { c: 0.004, b: 0.003 }, xr, gy - 0.066, (za + zb) / 2));
    head.add(R.onFace(R.strip((zb - za) * 0.7, 0.008, 'orange', { depth: 0.006 }), [xr + s * 0.026, gy - 0.052, (za + zb) / 2], [s, 0, 0]));
    for (let i = 0; i < 5; i++) head.add(K.at(cell(0.014, 0.075), xr, gy - 0.044, za + (i + 0.5) * (zb - za) / 5));
    // bracket arms to the rails
    for (const zz of [za + 0.01, zb - 0.01]) head.add(R.cbox(0.04, 0.014, 0.02, M.dark, { c: 0.004, b: 0.003 }, s * 0.06, gy - 0.062, zz));
    head.add(cable([[xr, gy + 0.03, za], [xr * 1.1, gy + 0.05, H.zf - 0.02], [s * (H.w / 2 - 0.03), gy + 0.05, H.zf - 0.1]], 0.008, 1));
  }
  head.add(strut([0, 0.075, H.zf - 0.02], [0, gy - 0.075, 0.4], 0.012));
  // counterweight at the back: stacked plates with an orange strip
  const cz = H.zb - 0.06;
  head.add(R.cbox(0.24, 0.16, 0.08, M.plateDark, { c: 0.03, b: 0.012 }, 0, 0.065, cz));
  head.add(R.cbox(0.2, 0.12, 0.03, M.plate2, { c: 0.024, b: 0.008 }, 0, 0.085, cz - 0.05));
  head.add(R.onFace(R.strip(0.12, 0.016, 'orange'), [0, 0.18, cz - 0.066], [0, 0, -1]));
  head.add(R.bolts([-0.08, 0.105, cz - 0.066], [0.08, 0.105, cz - 0.066], 4, [0, 0, -1], 0.0065));
  const zb0 = 0.4;
  const hp = R.hardPoints({ ...baseHp(H, 0.15, -0.28), barrels: [{ x: 0, y: gy, z0: zb0, z1: z1 - P.mL - 0.01, r: reach(P, zb0), kind: 'pair', w: P.W, h: P.hz(zb0) + 0.04 }], back: [0, 0.15, cz] });
  const muzzles = [R.muzzle(head, ...P.muzzle)];
  return { head, muzzles, hp };
}

function mass() {
  const M = R.mats();
  const head = K.group(yoke());
  const H = housing({ w: 0.32, h: 0.25, d: 0.38, z: -0.12, y0: 0.05, cheek: 0.06 });
  head.add(H.g);
  const gy = 0.2;
  // the slug chamber: a huge armoured block in front of the housing
  const cz0 = H.zf - 0.04, cz1 = H.zf + 0.16, cw = 0.42, ch = 0.26, cy0 = gy - 0.12, czm = (cz0 + cz1) / 2;
  head.add(R.cbox(cw, ch, cz1 - cz0, M.plateDark, { c: 0.06, b: 0.016 }, 0, cy0, czm));
  head.add(R.cbox(cw * 0.92, 0.03, (cz1 - cz0) * 0.9, M.plate2, { c: 0.03, b: 0.012, taper: 0.08 }, 0, cy0 + ch - 0.012, czm));
  // the slug window on top: black well, a fat glowing slug, three steel bars over it
  const wy = cy0 + ch + 0.016;
  head.add(R.cbox(0.12, 0.012, 0.16, M.black, { c: 0.01, b: 0.003 }, 0, wy - 0.006, czm));
  const slug = R.zTube(0.034, czm - 0.07, czm + 0.06, R.lit('cyan', 3.6), 0, wy - 0.022, 14); head.add(glow(slug));
  head.add(glow(K.sphere(0.034, R.lit('cyan', 3.8), 0, wy - 0.022, czm + 0.06, 12)));
  for (const zz of [czm - 0.05, czm, czm + 0.05]) head.add(R.cbox(0.14, 0.016, 0.014, M.steel, { c: 0.004, b: 0.003 }, 0, wy, zz));
  for (const sx of [-1, 1]) head.add(R.cbox(0.022, 0.02, 0.18, M.plate, { c: 0.006, b: 0.004 }, sx * 0.075, wy - 0.006, czm));
  head.add(R.bolts([-0.1, wy + 0.004, czm - 0.08], [-0.1, wy + 0.004, czm + 0.08], 3, [0, 1, 0], 0.006));
  head.add(R.bolts([0.1, wy + 0.004, czm - 0.08], [0.1, wy + 0.004, czm + 0.08], 3, [0, 1, 0], 0.006));
  // chamber sides: a round bolted hatch between two cyan strips, an orange strip
  for (const sx of [-1, 1]) {
    const xs = sx * (cw / 2 + 0.001), n = [sx, 0, 0];
    head.add(R.onFace(R.inset(0.17, 0.16, M.plate2, { c: 0.03, d: 0.014 }), [xs, gy + 0.005, czm], n));
    // the hatch is built facing +Z (a faceted drum on its side, a raised steel boss, a big centre bolt) and turned onto the side
    const hd = R.drum(0.055, 0.02, M.plate, 8, 0.006); hd.rotation.set(Math.PI / 2, 0, Math.PI / 8);
    const hb = R.drum(0.03, 0.012, M.steel, 8, 0.004); hb.rotation.set(Math.PI / 2, 0, Math.PI / 8); hb.position.z = 0.018;
    const hatch = K.group(hd, hb, K.at(R.bolt(0.012), 0, 0, 0.03));
    for (const sy of [-1, 1]) hatch.add(K.at(R.strip(0.05, 0.01, 'cyan', { depth: 0.006 }), 0, sy * 0.072, 0.003));
    head.add(R.onFace(hatch, [xs + sx * 0.012, gy + 0.005, czm], n));
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; head.add(R.onFace(R.bolt(0.0055), [xs + sx * 0.033, gy + 0.005 + Math.sin(a) * 0.04, czm + Math.cos(a) * 0.04], n)); }
    head.add(R.onFace(R.strip(0.15, 0.013, 'orange'), [xs + sx * 0.012, cy0 + 0.03, czm], n));
  }
  head.add(R.onFace(R.strip(0.2, 0.016, 'orange'), [0, cy0 + ch - 0.04, cz1 + 0.001], [0, 0, 1]));
  // enormously thick rails
  const z0 = cz1 - 0.01, z1 = 0.6;
  const P = railPair({ y: gy, z0, z1, sep: 0.18, w: 0.095, h: 0.2, clamps: [0.22, 0.55], bridges: [0.22, 0.55], litClamps: [0.55], muzzleL: 0.1, segs: 3, segStep: 0.07 });
  head.add(P.g);
  // heavy diagonal bracing from the chamber to the rails, and a thick strut underneath
  for (const sx of [-1, 1]) {
    head.add(strut([sx * (cw / 2 - 0.03), cy0 + ch - 0.04, cz1 - 0.02], [sx * (P.W / 2 + 0.01), gy + 0.04, z0 + 0.22], 0.016));
    head.add(strut([sx * (cw / 2 - 0.03), cy0 + 0.04, cz1 - 0.02], [sx * (P.W / 2 + 0.01), gy - 0.06, z0 + 0.22], 0.016));
  }
  head.add(strut([0, cy0 + 0.02, cz1 - 0.02], [0, gy - 0.13, z0 + 0.25], 0.02));
  // giant capacitor banks on both sides of the housing: a big block with three upright cells, cabled forward
  const bx = H.w / 2 + 0.045;
  for (const s of [-1, 1]) {
    head.add(K.at(capacitor(s, 0.1, 0.16, 0.3), s * bx, 0.06, -0.12));
    head.add(R.cbox(0.11, 0.02, 0.26, M.dark, { c: 0.006, b: 0.004 }, s * bx, 0.235, -0.12));
    for (const zz of [-0.21, -0.12, -0.03]) head.add(K.at(cell(0.03, 0.09), s * bx, 0.25, zz));
    head.add(cable([[s * bx, 0.28, -0.03], [s * (bx + 0.01), 0.3, 0.05], [s * (cw / 2 - 0.02), cy0 + ch - 0.03, czm]], 0.013, 1));
  }
  const zb0 = z0 + 0.08;
  const hp = R.hardPoints({
    ...baseHp(H, 0.16, -0.22, [{ p: [bx + 0.055, 0.16, -0.12], n: [1, 0, 0] }, { p: [-bx - 0.055, 0.16, -0.12], n: [-1, 0, 0] }]),
    barrels: [{ x: 0, y: gy, z0: zb0, z1: z1 - P.mL - 0.01, r: reach(P, zb0), kind: 'pair', w: P.W, h: P.hz(zb0) + 0.04 }],
  });
  const muzzles = [R.muzzle(head, ...P.muzzle)];
  return { head, muzzles, hp };
}

function multi() {
  const M = R.mats();
  const head = K.group(yoke());
  const H = housing({ w: 0.3, h: 0.2, d: 0.38, z: -0.1, y0: 0.05, cheek: 0.05 });
  head.add(H.g);
  const gy = 0.165, z0 = H.zf + 0.02, dx = 0.172;
  const pairs = [-1, 0, 1].map((i) => railPair({ x: i * dx, y: gy, z0, z1: i ? 0.6 : 0.67, sep: 0.082, w: 0.038, h: 0.1, clamps: [], muzzleL: 0.055, segs: 3, segStep: 0.055, plateStart: 0.12 }));
  for (const p of pairs) head.add(p.g);
  // wide manifold at the housing front: one armoured plate across all three pairs
  const mw = 2 * dx + pairs[0].W + 0.05, mz = H.zf - 0.02;
  head.add(R.cbox(mw, 0.2, 0.07, M.plate2, { c: 0.035, b: 0.012 }, 0, gy - 0.105, mz + 0.02));
  head.add(R.cbox(mw - 0.03, 0.02, 0.06, M.plate, { c: 0.008, b: 0.005, taper: 0.1 }, 0, gy + 0.09, mz + 0.015));
  for (const i of [-1, 0, 1]) head.add(R.cbox(pairs[0].W + 0.012, 0.15, 0.016, M.plateDark, { c: 0.02, b: 0.005 }, i * dx, gy - 0.08, mz + 0.058));
  for (const sx of [-1, 1]) {
    head.add(R.onFace(R.strip(0.04, 0.011, 'orange', { depth: 0.008 }), [sx * (mw / 2 - 0.035), gy - 0.068, mz + 0.056], [0, 0, 1]));
    head.add(R.onFace(R.vents(0.08, 0.05, 3, { vertical: true }), [sx * (mw / 2 + 0.001), gy - 0.01, mz + 0.02], [sx, 0, 0]));
    head.add(R.onFace(R.strip(0.05, 0.011, 'cyan'), [sx * (mw / 2 + 0.001), gy - 0.06, mz + 0.02], [sx, 0, 0]));
  }
  // shared cross frames: a wide floor bar under all pairs, bridges between them, end blocks with lights
  for (const [zc, l] of [[z0 + 0.16, 0.05], [z0 + 0.38, 0.045]]) {
    const yb = gy - 0.1 / 2 - 0.05;
    head.add(R.cbox(mw - 0.02, 0.028, l, M.dark, { c: 0.01, b: 0.005 }, 0, yb, zc));
    head.add(R.cbox(mw - 0.06, 0.012, l * 0.7, M.plate2, { c: 0.004, b: 0.003 }, 0, yb - 0.01, zc));
    for (const sx of [-1, 1]) {
      head.add(R.cbox(0.06, 0.04, l + 0.01, M.dark, { c: 0.01, b: 0.005 }, sx * dx / 2, gy - 0.02, zc));
      head.add(R.onFace(R.strip(0.03, 0.009, 'cyan', { depth: 0.006 }), [sx * dx / 2, gy + 0.021, zc], [0, 1, 0]));
      const xe = sx * (mw / 2 - 0.02);
      head.add(R.cbox(0.036, 0.13, l + 0.01, M.plateDark, { c: 0.012, b: 0.006 }, xe, yb, zc));
      head.add(R.onFace(R.strip(l * 0.6, 0.01, 'orange'), [xe + sx * 0.019, yb + 0.095, zc], [sx, 0, 0]));
      head.add(R.bolts([xe + sx * 0.019, yb + 0.012, zc - l * 0.3], [xe + sx * 0.019, yb + 0.012, zc + l * 0.3], 2, [sx, 0, 0], 0.005));
    }
    head.add(R.bolts([-mw * 0.4, yb + 0.03, zc + l / 2 + 0.001], [mw * 0.4, yb + 0.03, zc + l / 2 + 0.001], 6, [0, 0, 1], 0.005));
  }
  // capacitor blocks on the outer flanks of the array, behind the first frame, cabled into the housing
  for (const sx of [-1, 1]) {
    const xc = sx * (dx + pairs[0].W / 2 + 0.042);
    head.add(K.at(capacitor(sx, 0.064, 0.085, 0.12), xc, gy - 0.07, z0 + 0.075));
    head.add(cable([[xc, gy + 0.03, z0 + 0.03], [xc * 1.02, gy + 0.05, H.zf - 0.04], [sx * (H.w / 2 - 0.03), gy + 0.05, H.zf - 0.12]], 0.009, 1));
  }
  head.add(strut([0, 0.075, H.zf - 0.02], [0, gy - 0.1, z0 + 0.3], 0.014));
  const hp = R.hardPoints({
    ...baseHp(H, 0.15, -0.16, [{ p: [H.w / 2 + 0.017, 0.15, -0.08], n: [1, 0, 0] }, { p: [-H.w / 2 - 0.017, 0.15, -0.08], n: [-1, 0, 0] }]),
    barrels: pairs.map((p) => ({ x: p.muzzle[0], y: gy, z0: z0 + 0.2, z1: p.muzzle[2] - p.mL - 0.02, r: reach(p, z0 + 0.2), kind: 'pair', w: p.W, h: p.hz(z0 + 0.2) + 0.04 })),
  });
  const muzzles = pairs.map((p) => R.muzzle(head, ...p.muzzle));
  return { head, muzzles, hp };
}

/** The Railgun's heads: plain and its three specializations by PATHS id (src/rpg/contract.ts). */
export const HEADS = {
  plain: { name: 'Railgun', build: plain },
  velocity: { name: 'Hypervelocity', build: velocity },
  mass: { name: 'Mass Driver', build: mass },
  multi: { name: 'Multi-Rail', build: multi },
};
