// Railgun as a secondary mastery (Piercing: shots pierce enemies and ignore armour): hardware with purple light,
// mounted on any head through its hard points. It says "the shots go straight through now" by turning every
// barrel into the breech of a magnetic accelerator stage:
//   - a squared rail cage clamped along every barrel (or around a bank of barrels) and carried on past the muzzle:
//     two long, heavy armoured rails with purple conductor lines in the gap between them, purple-lit drive rings
//     around the rails along the way and an open end frame with a glowing purple aperture beyond the muzzle
//     (the weapon gets visibly longer: the silhouette change). Barrel kinds: a 'tube' gets its own cage, tubes side
//     by side share one around the bank (Autocannon pair, missile banks, the Arc's prongs), a 'cluster' (rotary) is
//     caged as one, a 'pod' (box of launch tubes) gets an open launch tunnel standing on its face instead (its box is
//     wider than its face); tilted barrels and pods are followed through R.barrelFrame
//   - a capacitor block on the free side: a heavy armoured box with a row of cells behind purple charge windows,
//     cell caps and terminals, on a bolted bracket, feeding the cage through two thick power cables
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
const EXT = 0.42, EXT_POD = 0.34;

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
    out.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z0: b.z0, z1: b.z1, dir: b.dir, a: (x1 - x0) / 2, c: (y1 - y0) / 2, kind: members.length > 1 ? 'bank' : k, n: members.length });
  }
  return out;
}

// ---------------------------------------------------------------- the rail stage

/** Cross-section of a stage around an envelope a x c: gap to the rails, rail width and height, rail centre, and
 *  the ring's outer half width (Wr / 2). */
export function stageDims(a, c, o = {}) {
  // between the envelope and a rail's inner face: wide enough for most muzzle devices (brakes, rings, bore blocks are
  // up to about twice the barrel's radius), capped so a big barrel's stage does not get too wide
  const gap = o.gap ?? 0.02 + Math.min(0.04, 0.5 * Math.min(a, c));
  const rw = Math.min(0.064, Math.max(0.052, 0.3 * c + 0.03));
  const rh = o.rh ?? Math.min(0.2, Math.max(0.115, 1.3 * c));
  const xr = a + gap + rw / 2;                                    // rail centre
  return { gap, rw, rh, xr, half: xr + rw / 2 + 0.054 };
}

/**
 * One accelerator stage in its own frame (axis = local z from 0, centred on x = y = 0) around an envelope of half
 * width a and half height c (the barrel or bank it is clamped to), from zs to ze. o.Lb: the barrel's free length
 * (drive rings standing on it get saddle pads down onto the envelope: clamped, not floating).
 * Returns { g, W, H, rear (z of the rear ring), tip (z where the rails end) }.
 */
export function railStage(a, c, zs, ze, o = {}) {
  const M = R.mats();
  const g = K.group();
  const { gap, rw, rh, xr } = stageDims(a, c, o);
  const tipL = 0.045;                                             // the rails run on past the end frame
  const zeR = ze - tipL;                                          // front face of the end frame
  const L = ze - zs;
  // the two rails (the Railgun's armoured rail, without its cyan windows)
  for (const s of [-1, 1]) {
    const r = rail({ x: s * xr, y: 0, z0: zs, z1: ze, w: rw, h: rh, s, windows: false, segs: Math.max(2, Math.round(L / 0.12)), plateStart: 0.02 });
    g.add(r.g);
    // purple conductor lines on the inner face (the glow in the gap between the rails)
    const xi = s * (xr - rw / 2 - 0.006);
    g.add(glow(R.cbox(0.006, Math.max(0.012, rh * 0.12), L - 0.03, R.lit('purple', 3.8), { c: 0.002, b: 0.001 }, xi, rh * 0.08, zs + L / 2 - 0.005)));
    g.add(glow(R.cbox(0.006, 0.008, L - 0.06, R.lit('purple', 3.2), { c: 0.002, b: 0.001 }, xi, -rh * 0.3, zs + L / 2)));
    // a long purple line in a dark groove along the inner edge of each rail's top cap: the rails read as two long
    // lit lines at phone size
    const xt = s * (xr - rw * 0.22), lt = L - 0.07, zt = zs + 0.025 + lt / 2;
    g.add(R.cbox(0.016, 0.006, lt + 0.008, M.black, { c: 0.002, b: 0.001 }, xt, rh / 2 + 0.0115, zt));
    g.add(glow(R.cbox(0.009, 0.006, lt, R.lit('purple', 3.6), { c: 0.002, b: 0.001 }, xt, rh / 2 + 0.0135, zt)));
    // a hot purple tip face at the front of each rail's conductor
    g.add(glow(R.cbox(0.01, rh * 0.5, 0.006, R.lit('purple', 4), { c: 0.002, b: 0.001 }, s * (xr - rw * 0.25), -rh * 0.25, ze + 0.001)));
  }
  const W = 2 * (xr + rw / 2), H = rh;
  // drive rings: squared collars around both rails (four bars), a purple band around the outside, bolts
  const t = 0.03;
  const Wr = W + 0.04, Hr = H + 0.06, yb = -Hr / 2;
  const ring = (z, l, end, rear) => {
    g.add(R.cbox(Wr, t, l, M.dark, { c: 0.012, b: 0.006 }, 0, yb, z));                 // floor bar
    g.add(R.cbox(Wr, t, l, M.plateDark, { c: 0.012, b: 0.006 }, 0, Hr / 2 - t, z));     // roof bar
    for (const s of [-1, 1]) {
      g.add(R.cbox(0.03, Hr, l, M.dark, { c: 0.012, b: 0.006 }, s * (Wr / 2 - 0.015), yb, z));
      g.add(R.cbox(0.012, Hr * 0.55, l * 0.62, M.plate2, { c: 0.004, b: 0.003 }, s * (Wr / 2 + 0.004), -Hr * 0.3, z));
      g.add(R.bolts([s * (Wr / 2 + 0.011), Hr * 0.18, z], [s * (Wr / 2 + 0.011), -Hr * 0.22, z], 2, [s, 0, 0], 0.0055));
    }
    g.add(R.cbox(Wr * 0.6, 0.012, l * 0.7, M.plate, { c: 0.004, b: 0.003 }, 0, Hr / 2, z));
    g.add(R.bolts([-Wr * 0.38, Hr / 2 + 0.004, z], [Wr * 0.38, Hr / 2 + 0.004, z], 2, [0, 1, 0], 0.005));
    // purple band: a glowing seam around the outside of the ring (four thin bars, open in the middle)
    const bt = 0.0075, bz = z - l / 2 - 0.002, bI = end ? 3.8 : 3.2;
    g.add(glow(R.cbox(Wr + 0.004, bt, bt, R.lit('purple', bI), { c: 0.002, b: 0.001 }, 0, Hr / 2 - bt * 0.6, bz)));
    g.add(glow(R.cbox(Wr + 0.004, bt, bt, R.lit('purple', bI), { c: 0.002, b: 0.001 }, 0, yb - bt * 0.4, bz)));
    for (const s of [-1, 1]) g.add(glow(R.cbox(bt, Hr + 0.004, bt, R.lit('purple', bI), { c: 0.002, b: 0.001 }, s * (Wr / 2 - bt * 0.4), yb - 0.002, bz)));
    // saddle pads down onto the barrel envelope where the ring stands on the barrel
    if (o.Lb != null && z < o.Lb + 0.01) {
      const span = Hr / 2 - t - c;
      if (span > 0.004) for (const sy of [-1, 1]) g.add(R.cbox(Math.min(0.05, a + 0.02), span + 0.004, l * 0.8, M.steel, { c: 0.004, b: 0.002 }, 0, sy > 0 ? c - 0.002 : -(c + span + 0.002), z));
      const sp = gap;
      for (const s of [-1, 1]) g.add(R.cbox(sp + 0.004, Math.min(0.03, c), l * 0.8, M.steel, { c: 0.004, b: 0.002 }, s * (a + sp / 2 - 0.002), -Math.min(0.015, c / 2), z));
    }
    if (rear) {
      // power terminals on the outside of the rear ring: where the capacitor cables plug in
      for (const s of [-1, 1]) {
        const xt = s * (Wr / 2 + 0.016);
        g.add(R.cbox(0.032, Hr * 0.62, l + 0.012, M.plateDark, { c: 0.008, b: 0.004 }, xt, -Hr * 0.34, z));
        g.add(R.cbox(0.036, 0.012, l + 0.018, M.plate, { c: 0.004, b: 0.003 }, xt, Hr * 0.28 - 0.006, z));
        g.add(R.onFace(R.strip(Hr * 0.3, 0.009, 'purple', { vertical: true, intensity: 3.8 }), [xt + s * 0.017, -Hr * 0.06, z + l * 0.18], [s, 0, 0]));
        g.add(R.onFace(R.bolt(0.006), [xt + s * 0.017, -Hr * 0.06, z - l * 0.3], [s, 0, 0]));
      }
    }
    if (end) {
      // the open end frame: a steel face around the aperture and glowing purple rim lines inside it
      const zf = z + l / 2 + 0.002;
      g.add(R.cbox(Wr - 0.004, 0.018, 0.012, M.steel, { c: 0.005, b: 0.003 }, 0, Hr / 2 - 0.022, zf));
      g.add(R.cbox(Wr - 0.004, 0.018, 0.012, M.steel, { c: 0.005, b: 0.003 }, 0, yb + 0.004, zf));
      const ai = W - 2 * rw - 0.004, zl = zf - 0.004;
      g.add(glow(R.cbox(ai, 0.007, 0.012, R.lit('purple', 4.2), { c: 0.002, b: 0.001 }, 0, Hr / 2 - t - 0.007, zl)));
      g.add(glow(R.cbox(ai, 0.007, 0.012, R.lit('purple', 4.2), { c: 0.002, b: 0.001 }, 0, yb + t, zl)));
      g.add(R.bolts([-Wr * 0.36, Hr / 2 - 0.013, zf + 0.006], [Wr * 0.36, Hr / 2 - 0.013, zf + 0.006], 3, [0, 0, 1], 0.0045));
    }
  };
  const rl = 0.046, el = 0.056, al = 0.06;
  const zA = zs + al / 2 + 0.008, zB = zeR - el / 2;
  const n = zB - zA > 0.26 ? 3 : 2;
  for (let i = 0; i < n; i++) { const z = zA + (zB - zA) * i / (n - 1); ring(z, i === n - 1 ? el : i === 0 ? al : rl, i === n - 1, i === 0); }
  // a heavy spine under the floor bars, tying the rings together from the rear terminal ring to the end frame
  g.add(R.cbox(Wr * 0.46, 0.024, zB - zA, M.plateDark, { c: 0.01, b: 0.006 }, 0, yb - 0.02, (zA + zB) / 2));
  g.add(R.cbox(Wr * 0.3, 0.012, zB - zA - 0.04, M.dark, { c: 0.004, b: 0.003 }, 0, yb - 0.03, (zA + zB) / 2));
  // where the cables plug in: the outer face of each rear terminal, [x, y, z] in the stage frame
  const plugs = [-1, 1].map((s) => [s * (Wr / 2 + 0.034), -Hr * 0.2, zA]);
  return { g, W: Wr, H: Hr, rear: zA, tip: ze, plugs };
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
    const pod = S.kind === 'pod';
    // a pod's armoured box is wider than its launch face (w, h), so its stage is not clamped along the box but
    // stands on the face and runs on in front of it: the rails stand on the face's side edges (an open launch
    // tunnel the missiles leave through); pods side by side (the Swarm's two) keep their stages apart
    const podO = { gap: -0.026, rh: 2 * S.c };
    const dims = pod ? stageDims(S.a, S.c, podO) : stageDims(S.a, S.c);
    const lat = Math.abs(S.x) + dims.half;
    const dz = (S.dir ?? [0, 0, 1])[2];
    const ze = Math.min(L + (pod ? EXT_POD : EXT), (Z_CAP - Z_CAP_X * lat - S.z0) / dz);
    // tubes: the rails start a little way along the free length (clear of flanges at the mantlet)
    const zs = pod ? L : Math.min(0.04, L * 0.25);
    const { g: f } = R.barrelFrame({ x: S.x, y: S.y, z0: S.z0, z1: S.z1, dir: S.dir });
    const stg = pod ? railStage(S.a, S.c, zs, ze, podO) : railStage(S.a, S.c, zs, ze, { Lb: L });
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
