// Gunner: the ballistic weapon. Four heads: the plain head and the three specializations (PATHS ids):
//   plain      rotary six-barrel gun in a blocky armoured housing (the owner's Gunner concept)
//   rapid      Gatling: a big eight-barrel rotary cluster in a shroud with a side ammunition drum
//   heavy      Autocannon: two heavy long barrels with muzzle brakes, recoil sleeves and an ammunition box
//   precision  Sniper: a slim housing with one very long slender barrel and a long sight on top
// Each build() returns { head, muzzles, hp }: head = Group with its origin at the base's pivot, nose +Z.
import * as R from '../kit.js';
import { yoke, housing, mantlet, rotary, shroud, ammoDrum, belt, fins, brake, piston, cable, ringBolts, rimBolts } from '../parts.js';
// re-exported for older imports (weapon files used to take these from here; import them from '../parts.js')
export { yoke, housing, mantlet, rotary, shroud, ammoDrum, belt, fins, brake, cable } from '../parts.js';
import { COLLAR_R } from '../base.js';
const { K } = R;

/** Model scale of the Gunner's heads (applied by tower.js to the head and its hardware together). */
export const SCALE = 1.25;

// ---------------------------------------------------------------- shared housing parts


// ---------------------------------------------------------------- weapon parts (heavy)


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
    top: [[0.15, H.yt + 0.04, -0.06], [0.15, H.yt + 0.04, -0.2]], roofY: H.yt + 0.04,   // both right of the magazine: front, then back
    sides: [{ p: [H.w / 2 + 0.005, 0.15, -0.08], n: [1, 0, 0] }, { p: [-H.w / 2 - 0.005, 0.15, -0.08], n: [-1, 0, 0] }],
    barrels: [{ x: -sep, y: gy, z0: z0 + 0.22, z1: z1 - 0.14, r, flare: 0.07 }, { x: sep, y: gy, z0: z0 + 0.22, z1: z1 - 0.14, r, flare: 0.07 }],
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
    barrels: [{ x: 0, y: gy, z0: zs + 0.02, z1: z1 - 0.15, r, flare: 0.055 }],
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
