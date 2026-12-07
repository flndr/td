// Railgun as a secondary mastery (Piercing: shots pierce enemies and ignore armour): hardware with purple light,
// mounted on any head through its hard points. It says "the shots go straight through now" by clamping a magnetic
// accelerator stage onto the weapon:
//   - two solid accelerator rails, left and right of every barrel (or of a bank of barrels), like two heavy
//     tuning-fork prongs: thick chamfered armoured slabs, full height at a heavy bolted root clamp on the barrel,
//     stepping down to a lower tip section that runs on past the muzzle (the weapon gets visibly longer: the
//     silhouette change). The head's own barrel and muzzle stay open between them. Purple only where the energy is:
//     a strip on each rail's inner face, a thin line on its inner top edge and a hot glow at the tips. A dark steel
//     yoke under the barrel (and a bridge over the root on single barrels) ties the rails together.
//     Barrel kinds: a 'tube' or 'cluster' gets its own pair; tubes side by side share one pair on the bank's outer
//     sides (shorter); a 'pod' gets a short pair standing on its launch face's outer edges (its box is wider than
//     the face; never a tunnel over the face). Tilted barrels and pods are followed through R.barrelFrame. b.flare
//     (optional: the radius of the muzzle device in front of the free length) sets the rails outside it, or, when
//     it is much wider (a fan, claws), ends the stage at the end of the free length.
//   - a capacitor block on the free side: a heavy armoured box with a row of cells behind purple charge windows,
//     cell caps, on a bolted bracket, feeding the root clamps' terminals through two thick power cables
// build(hp) returns a Group in the head's space (pivot origin, nose +Z, before the weapon's SCALE).
import * as R from '../kit.js';
import { rail } from '../parts.js';
const { K, THREE } = R;

export const NAME = 'Railgun';

const glow = R.noShadow;
/** How far forward (head space z, before SCALE) a stage may reach: the portrait canvas is the fixed window (1536 px,
 *  right edge 1.14 tiles from the tile centre; the head aims east, 12 degrees toward the camera, so a stage's far
 *  outer corner comes first). The tip of a stage of lateral reach X (|axis x| + half its ring width + 0.034) may go to
 *  Z_CAP - Z_CAP_X * X: measured on all 20 heads, the geometry then ends at least 0.053 tile short of the canvas edge
 *  and at least about 40 px of the 1536 stay free with the glow halo. That is 0.83 to 0.87 for a single barrel: just
 *  past the muzzles of the longest heads (Arc Voltage 0.835, Cannon Siege 0.82, Gunner Sniper 0.80); on the board
 *  the sprite window grows from about 650 to 860 px (312 px per tile). */
export const Z_CAP = 0.9, Z_CAP_X = 0.24;
/** How far a stage runs on past the end of the barrel's free length (head space, before the cap): enough to clear
 *  the muzzle devices after it (up to 0.43 on the Beam Focus head); a pod's tunnel runs this far in front of its face. */
const EXT = 0.42, EXT_BANK = 0.26, EXT_POD = 0.2;
/** A flare (muzzle device wider than the barrel) up to this much past the envelope is cleared by setting the rails
 *  outside it; a wider one (a fan, claws) ends the stage at the end of the free length instead. */
const FLARE_OUT = 0.115;

// ---------------------------------------------------------------- barrel groups

/** Group the barrel hard points into stages: separate 'tube' barrels that run side by side (same axis direction and
 *  length) and close together share one cage (the Autocannon's pair, a missile bank, the Arc's prongs); pairs,
 *  clusters and pods get their own. Each stage: { x, y, z0, z1, dir, a (half width), c (half height), kind, n }. */
export function stages(barrels) {
  const out = [];
  const env = (b) => {
    const k = R.barrelKind(b);
    if ((k === 'pair' || k === 'pod') && b.w && b.h) return { a: b.w / 2, c: b.h / 2 };
    return { a: b.r, c: b.r };
  };
  const same = (p, q) => Math.abs(p.z0 - q.z0) < 0.02 && Math.abs(p.z1 - q.z1) < 0.02 && JSON.stringify(p.dir ?? [0, 0, 1]) === JSON.stringify(q.dir ?? [0, 0, 1]);
  const tubes = barrels.filter((b) => R.barrelKind(b) === 'tube');
  const used = new Set();
  for (const b of barrels) {
    if (used.has(b)) continue;
    used.add(b);
    const k = R.barrelKind(b);
    let members = [b];
    if (k === 'tube') {
      // grow the group with tubes whose envelope is within reach of one already in it
      let grew = true;
      while (grew) {
        grew = false;
        for (const q of tubes) {
          if (used.has(q) || !same(b, q)) continue;
          if (members.some((m) => Math.hypot(m.x - q.x, m.y - q.y) < m.r + q.r + 0.13)) { members.push(q); used.add(q); grew = true; }
        }
      }
    }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const m of members) { const e = env(m); x0 = Math.min(x0, m.x - e.a); x1 = Math.max(x1, m.x + e.a); y0 = Math.min(y0, m.y - e.c); y1 = Math.max(y1, m.y + e.c); }
    // flare: how far past its envelope a member's muzzle device reaches sideways (b.flare, optional; absent = b.r)
    const flare = Math.max(0, ...members.map((m) => (m.flare ?? m.r) - m.r));
    out.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z0: b.z0, z1: b.z1, dir: b.dir, a: (x1 - x0) / 2, c: (y1 - y0) / 2, flare, kind: members.length > 1 ? 'bank' : k, n: members.length });
  }
  return out;
}

// ---------------------------------------------------------------- the rail stage

/** Cross-section of a stage around an envelope a x c: gap to the rails, rail thickness and root height, rail centre,
 *  and `half`, the stage's lateral reach used by the length cap (rail outer face + 0.034). */
export function stageDims(a, c, o = {}) {
  const gap = o.gap ?? 0.014 + Math.min(0.03, 0.3 * Math.min(a, c));   // envelope to a rail's inner face
  // mass first: each rail at least a third of the barrel's diameter thick, never thinner than 0.056
  const rw = o.rw ?? Math.min(0.09, Math.max(0.056, 0.7 * Math.min(a, c)));
  const rh = o.rh ?? Math.min(0.24, Math.max(0.13, 1.6 * c));
  const xr = a + gap + rw / 2;
  return { gap, rw, rh, xr, half: xr + rw / 2 + 0.034 };
}

/** A slab between two linear height lines from zA to zB (bottom b0 -> b1, top t0 -> t1), width wid, centred at x. */
function band(zA, zB, b0, b1, t0, t1, wid, x, mat, bev = 0.004) {
  return K.at(R.slab([[zA, b0], [zB, b1], [zB, t1], [zA, t0]], wid, mat, bev), x, 0, 0);
}

/**
 * One solid accelerator rail along +Z on side s (outer face toward s): a thick chamfered armoured slab from zs to ze,
 * full height at the root, tapering to a step at zm and running on as a lower tip section with a chamfered nose.
 * Outer face: stepped armour plates with seams and bolt rows; top: a light cap. Purple only where the energy is: a
 * glowing strip in a dark groove along the inner face (at the line of fire), a thin line on the inner top edge and a
 * bright glowing tip face.
 */
export function solidRail(s, xr, rw, rh, zs, zm, ze) {
  const M = R.mats();
  const g = K.group();
  const h0 = rh / 2, h1 = rh * 0.42, h2 = rh * 0.3, n0 = 0.05;            // half heights: root, body end, tip
  const zt = zm + 0.022;                                                  // the step down to the tip section
  const top = (z) => (z <= zm ? h0 + (h1 - h0) * (z - zs) / (zm - zs) : h2), bot = (z) => -(z <= zm ? h0 + (h1 - h0) * 0.6 * (z - zs) / (zm - zs) : h2 + 0.012);
  const bm = bot(zm);
  // the core: one profile with the step and a sloped nose
  const prof = [[zs, -h0], [zm, bm], [zt, -(h2 + 0.012)], [ze - 0.012, -(h2 + 0.012)], [ze, -(h2 + 0.012) + 0.012], [ze, h2 - n0 * 0.7], [ze - n0, h2], [zt, h2], [zm, h1], [zs, h0]];
  g.add(K.at(R.slab(prof, rw, M.plateDark, 0.009), s * xr, 0, 0));
  // top caps (light plates, bright from above) on both sections
  g.add(band(zs + 0.01, zm - 0.006, h0 - 0.004, h1 - 0.004, h0 + 0.014, h1 + 0.014, rw + 0.006, s * xr, M.plate, 0.005));
  g.add(band(zt + 0.006, ze - n0 - 0.004, h2 - 0.004, h2 - 0.004, h2 + 0.012, h2 + 0.012, rw * 0.9, s * xr, M.plate2, 0.004));
  // outer armour: plates on the root/body section and on the tip section, seams between, bolt rows top and bottom
  const xo = s * (xr + rw / 2 + 0.006), xb = s * (xr + rw / 2 + 0.0135);
  const plates = (zA, zB, nSeg, mats) => {
    const seg = (zB - zA) / nSeg;
    for (let i = 0; i < nSeg; i++) {
      const za = zA + i * seg + 0.006, zb = za + seg - 0.012;
      const b0 = bot(za) * 0.78, b1 = bot(zb) * 0.78, t0 = top(za) * 0.8, t1 = top(zb) * 0.8;
      g.add(band(za, zb, b0, b1, t0, t1, 0.014, xo, mats[i % 2], 0.005));
      g.add(R.bolts([xb, t0 - 0.012, za + 0.014], [xb, t1 - 0.012, zb - 0.014], 3, [s, 0, 0], 0.0055));
      g.add(R.bolts([xb, b0 + 0.012, za + 0.014], [xb, b1 + 0.012, zb - 0.014], 3, [s, 0, 0], 0.0055));
    }
  };
  plates(zs + 0.09, zm, Math.max(1, Math.round((zm - zs - 0.09) / 0.13)), [M.plate2, M.plate]);
  if (ze - n0 - zt > 0.05) plates(zt + 0.004, ze - n0, Math.max(1, Math.round((ze - n0 - zt) / 0.13)), [M.plate, M.plate2]);
  // a dark under-skirt along the body
  g.add(band(zs + 0.02, zm - 0.01, bot(zs + 0.02) - 0.012, bot(zm - 0.01) - 0.012, bot(zs + 0.02) + 0.006, bot(zm - 0.01) + 0.006, rw * 0.7, s * xr, M.dark, 0.004));
  // purple: the inner-face strip in a dark groove (the field in the gap), the inner top-edge line, the hot tip
  const xi = s * (xr - rw / 2 - 0.0015);
  g.add(band(zs + 0.07, ze - 0.02, -0.017, -0.017, 0.017, 0.017, 0.006, xi, M.black, 0.001));
  g.add(glow(band(zs + 0.075, ze - 0.025, -0.011, -0.011, 0.011, 0.011, 0.007, xi - s * 0.0015, R.lit('purple', 3.8), 0.001)));
  const xe = s * (xr - rw / 2 + 0.006);
  g.add(glow(band(zs + 0.09, zm - 0.004, h0 + 0.012, h1 + 0.012, h0 + 0.018, h1 + 0.018, 0.006, xe, R.lit('purple', 3.4), 0.001)));
  g.add(glow(band(zt + 0.008, ze - n0, h2 + 0.01, h2 + 0.01, h2 + 0.016, h2 + 0.016, 0.006, xe, R.lit('purple', 3.4), 0.001)));
  g.add(glow(R.cbox(rw * 0.62, (h2 + 0.012) + h2 - n0 * 0.7 - 0.016, 0.008, R.lit('purple', 4.6), { c: 0.006, b: 0.002 }, s * (xr - rw * 0.12), -(h2 + 0.012) + 0.01, ze + 0.001)));
  g.add(glow(R.cbox(0.012, h2 * 1.1, n0 * 0.9, R.lit('purple', 4.4), { c: 0.003, b: 0.001 }, s * (xr - rw / 2 - 0.002), -h2 * 0.55, ze - n0 * 0.45)));
  return { g, top, bot };
}

/**
 * One accelerator stage in its own frame (axis = local z from 0, centred on x = y = 0): two solid rails, left and
 * right of an envelope of half width a and half height c (the barrel, bank or launch face), from zs to ze, gripped at
 * the root by a heavy clamp each (jaw pads onto the envelope, bolted blocks, cable terminals) and tied by a dark steel
 * yoke under the barrel (and a bridge over it when o.bridge). The head's barrel and muzzle stay open between them.
 * o.Lb: the barrel's free length (the step to the tip section sits at its end when that leaves room).
 * Returns { g, rear (z of the root clamp), tip (z of the rail tips), plugs: [[x, y, z] left, right] }.
 */
export function railStage(a, c, zs, ze, o = {}) {
  const M = R.mats();
  const g = K.group();
  const { gap, rw, rh, xr } = stageDims(a, c, o);
  const L = ze - zs;
  const zm = Math.min(ze - 0.09, Math.max(zs + L * 0.45, (o.Lb ?? zs + L * 0.55)));
  for (const s of [-1, 1]) g.add(solidRail(s, xr, rw, rh, zs, zm, ze).g);
  // root clamps: a heavy bolted block around each rail's root, a jaw pad onto the envelope, a cable terminal
  const cl = 0.085, zc = zs + cl / 2 - 0.005, ch = rh + 0.044, cw = rw + 0.03;
  for (const s of [-1, 1]) {
    g.add(R.cbox(cw, ch, cl, M.dark, { c: 0.016, b: 0.007 }, s * xr, -ch / 2, zc));
    g.add(R.cbox(cw - 0.012, 0.016, cl - 0.012, M.plate, { c: 0.006, b: 0.004, taper: 0.1 }, s * xr, ch / 2 - 0.004, zc));
    const xo = s * (xr + cw / 2 + 0.001);
    g.add(R.onFace(R.inset(cl * 0.7, ch * 0.5, M.plate2, { c: 0.01, d: 0.012 }), [xo, ch * 0.22, zc], [s, 0, 0]));
    g.add(R.bolts([xo, ch / 2 - 0.016, zc - cl * 0.36], [xo, ch / 2 - 0.016, zc + cl * 0.36], 3, [s, 0, 0], 0.006));
    g.add(R.bolts([xo, -ch / 2 + 0.016, zc - cl * 0.36], [xo, -ch / 2 + 0.016, zc + cl * 0.36], 3, [s, 0, 0], 0.006));
    // terminal box with two steel studs (the cables plug in here)
    g.add(R.cbox(0.026, 0.05, 0.05, M.plateDark, { c: 0.006, b: 0.003 }, s * (xr + cw / 2 + 0.012), -0.05, zc));
    for (const dz of [-0.012, 0.012]) g.add(R.onFace(R.bolt(0.008, M.steelLight), [s * (xr + cw / 2 + 0.025), -0.026, zc + dz], [s, 0, 0]));
    // the jaw: a steel pad from the rail's inner face onto the envelope's side
    if (gap > 0.004) g.add(R.cbox(gap + 0.006, Math.min(0.05, c * 1.1), cl * 0.7, M.steel, { c: 0.004, b: 0.002 }, s * (a + gap / 2 - 0.002), -Math.min(0.025, c * 0.55), zc));
  }
  // the yoke: a dark steel bridge under the envelope between the two clamps; a bridge over it where there is room
  const yy = Math.min(-c - 0.004, -ch / 2 + 0.03);
  g.add(R.cbox(2 * xr, 0.034, cl * 0.8, M.dark, { c: 0.01, b: 0.005 }, 0, yy - 0.034, zc));
  g.add(R.bolts([-xr * 0.6, yy - 0.017, zc + cl * 0.4 + 0.001], [xr * 0.6, yy - 0.017, zc + cl * 0.4 + 0.001], 3, [0, 0, 1], 0.005));
  if (o.bridge && ch / 2 - (c + 0.006) > 0.016) {
    const yb = c + 0.006, hb = ch / 2 - yb;
    g.add(R.cbox(2 * xr, hb, cl * 0.6, M.plateDark, { c: 0.008, b: 0.004 }, 0, yb, zc));
    g.add(R.bolts([-xr * 0.6, yb + hb + 0.002, zc], [xr * 0.6, yb + hb + 0.002, zc], 3, [0, 1, 0], 0.005));
  }
  const plugs = [-1, 1].map((s) => [s * (xr + cw / 2 + 0.026), -0.026, zc]);
  return { g, rear: zc, tip: ze, plugs };
}

// ---------------------------------------------------------------- capacitor block

/** Capacitor block built facing +x (outer face at x = +), standing on its bracket at the origin (the mount). */
export function capacitorBlock(o = {}) {
  const M = R.mats();
  const g = K.group();
  // the body hangs just outside the mount's guaranteed room (0.015 to 0.07 out): only the bracket is inside it
  const bw = o.w ?? 0.1, bh = o.h ?? 0.165, bl = o.l ?? 0.26, x0 = 0.064;
  const xc = x0 + bw / 2, yb = -0.065;
  // bracket: a bolted plate in the mount's room and two arms
  g.add(R.cbox(0.016, 0.1, 0.15, M.dark, { c: 0.006, b: 0.003 }, 0.012, -0.05, 0));
  for (const zz of [-0.05, 0.05]) {
    g.add(R.cbox(0.048, 0.04, 0.03, M.plate2, { c: 0.008, b: 0.004 }, 0.042, -0.035, zz));
    g.add(R.cbox(0.05, 0.012, 0.034, M.dark, { c: 0.004, b: 0.002 }, 0.042, 0.003, zz));
  }
  g.add(R.bolts([0.021, 0.035, -0.06], [0.021, 0.035, 0.06], 3, [1, 0, 0], 0.005));
  // body
  g.add(R.cbox(bw, bh, bl, M.plateDark, { c: 0.016, b: 0.008 }, xc, yb, 0));
  g.add(R.cbox(bw + 0.008, 0.018, bl + 0.008, M.dark, { c: 0.006, b: 0.003 }, xc, yb + 0.012, 0));
  g.add(R.cbox(bw * 0.9, 0.018, bl * 0.92, M.plate, { c: 0.008, b: 0.005, taper: 0.08 }, xc, yb + bh - 0.004, 0));
  // outer face: three cells behind tall purple charge windows in recessed frames, a vent row below
  const xo = x0 + bw + 0.001;
  const n = 3;
  for (let i = 0; i < n; i++) {
    const z = (i - (n - 1) / 2) * (bl * 0.28);
    g.add(R.onFace(R.inset(bl * 0.2, bh * 0.66, M.plate2, { c: 0.008, d: 0.01 }), [xo, yb + bh * 0.6, z], [1, 0, 0]));
    g.add(R.onFace(R.strip(bh * 0.44, 0.014, 'purple', { vertical: true, intensity: 3.8 }), [xo + 0.011, yb + bh * 0.62, z], [1, 0, 0]));
  }
  g.add(R.onFace(R.vents(bl * 0.7, 0.026, 4, { vertical: true }), [xo, yb + 0.05, 0], [1, 0, 0]));
  g.add(R.bolts([xo, yb + bh - 0.02, -bl * 0.44], [xo, yb + bh - 0.02, bl * 0.44], 4, [1, 0, 0], 0.005));
  // cell caps on the lid with purple charge rings, and two terminals at the front
  for (let i = 0; i < n; i++) {
    const z = (i - (n - 1) / 2) * (bl * 0.28);
    g.add(K.cyl(0.024, 0.026, 0.02, M.steel, 12, xc, yb + bh + 0.008, z));
    g.add(glow(K.cyl(0.0255, 0.0255, 0.008, R.lit('purple', 3.6), 12, xc, yb + bh + 0.016, z)));
    g.add(K.at(R.drum(0.026, 0.012, M.dark, 12, 0.004), xc, yb + bh + 0.026, z));
    g.add(K.cyl(0.006, 0.006, 0.014, M.steelLight, 6, xc, yb + bh + 0.036, z));
  }
  // front face: an armoured end plate with the cable glands
  g.add(R.cbox(bw * 0.86, bh * 0.8, 0.016, M.plate2, { c: 0.012, b: 0.005 }, xc, yb + bh * 0.1, bl / 2 + 0.006));
  const glands = [[xc - bw * 0.2, yb + bh * 0.72], [xc + bw * 0.2, yb + bh * 0.72]];
  for (const [gx, gy] of glands) { g.add(R.zRing(0.018, 0.024, bl / 2 + 0.008, M.dark, gx, gy, 10, 0.004)); }
  return { g, glands: glands.map(([gx, gy]) => [gx, gy, bl / 2 + 0.03]), top: yb + bh };
}

// ---------------------------------------------------------------- build

/** Hardware for a head with hard points hp. */
export function build(hp) {
  const M = R.mats();
  const g = K.group();
  const plugs = [];   // head-space plug points on the outer face of each stage's rear terminals
  for (const S of stages(hp.barrels)) {
    const L = S.z1 - S.z0;
    const pod = S.kind === 'pod', bank = S.kind === 'bank';
    let o = { Lb: L, bridge: !bank && !pod }, ext = pod ? EXT_POD : bank ? EXT_BANK : EXT, zs = Math.min(0.04, L * 0.25);
    if (pod) {
      // a pod's box is wider than its launch face: the rails stand on the face, on its two outer edges, and run on
      // in front of it (never a tunnel over the face)
      const d0 = stageDims(S.a, S.c);
      o = { gap: -d0.rw * 0.35, rh: 2 * S.c * 0.95 };
      zs = L;
    } else if (S.flare > 0) {
      const d0 = stageDims(S.a, S.c);
      if (S.flare <= FLARE_OUT) o.gap = Math.max(d0.gap, S.flare + 0.014);   // rails set outside the flare
      else { ext = 0; zs = 0; }                                              // too wide: stop at the free length
    }
    const dims = stageDims(S.a, S.c, o);
    const lat = Math.abs(S.x) + dims.half;
    const dz = (S.dir ?? [0, 0, 1])[2];
    const ze = ext ? Math.max(zs + 0.16, Math.min(L + ext, (Z_CAP - Z_CAP_X * lat - S.z0) / dz)) : L;
    const { g: f } = R.barrelFrame({ x: S.x, y: S.y, z0: S.z0, z1: S.z1, dir: S.dir });
    const stg = railStage(S.a, S.c, zs, ze, o);
    f.add(stg.g);
    g.add(f);
    f.updateMatrixWorld(true);
    stg.plugs.forEach((q, i) => {
      const v = new THREE.Vector3(...q).applyMatrix4(f.matrix);
      const n = new THREE.Vector3(i ? 1 : -1, 0, 0).applyQuaternion(f.quaternion);
      plugs.push({ p: [v.x, v.y, v.z], n: [n.x, n.y, n.z] });
    });
  }
  // capacitor block on the free side, cabled to the nearest rear terminal
  const sd = hp.sides[0];
  if (sd) {
    const sx = sd.n[0];
    const cap = capacitorBlock();
    const blk = K.group(cap.g);
    blk.scale.x = sx;
    blk.position.set(...sd.p);
    g.add(blk);
    const g0 = [sd.p[0] + sx * 0.08, sd.p[1] + 0.06, sd.p[2] + 0.15];
    const target = plugs.map((q) => ({ ...q, d: Math.hypot(q.p[0] - g0[0], q.p[1] - g0[1], q.p[2] - g0[2]) })).sort((a, b) => a.d - b.d)[0];
    if (target) {
      cap.glands.forEach(([gx, gy, gz], i) => {
        const p0 = [sd.p[0] + sx * gx, sd.p[1] + gy, sd.p[2] + gz];
        const o = (i ? -0.016 : 0.016), up = Math.abs(target.n[1]) > 0.5;   // the two plugs side by side on the terminal
        const p3 = [target.p[0] + (up ? o : 0), target.p[1] + (up ? 0 : o), target.p[2] + (i ? 0.012 : -0.012)];
        const p1 = [p0[0] + sx * 0.012 * (i + 1), p0[1] - 0.01, p0[2] + 0.07];
        const n = target.n;
        const p2 = [p3[0] + n[0] * 0.05, p3[1] + n[1] * 0.05 - 0.01, p3[2] + n[2] * 0.05 - 0.03];
        g.add(K.tube([p0, p1, p2, p3], 0.0135, M.rubber, 24, 8));
        // plug: a short steel coupling into the terminal
        g.add(K.rod([p3[0] + n[0] * 0.022, p3[1] + n[1] * 0.022, p3[2] + n[2] * 0.022], [p3[0] - n[0] * 0.004, p3[1] - n[1] * 0.004, p3[2] - n[2] * 0.004], 0.018, M.steel, 10));
      });
    }
  }
  return g;
}
