// Cannon as a secondary mastery: hardware with purple light, mounted on any head through its hard points.
// It says "what this weapon fires now blows up": an explosive payload system, not a second gun.
//   - a heavy armoured charge MAGAZINE on the roof, raised on two bolted sockets over the top spots, holding a
//     row of fat upright demolition charges (purple-banded cases, dark ogive noses with purple fuse tips) behind
//     purple window slots; two small magazines when the spots lie far apart
//   - a FEED: an armoured feed hose from the magazine down to a breech feed clamp on the barrel
//   - BLAST COLLARS: a thick flared eight-sided shroud clamped over every barrel just behind its muzzle, with
//     glowing purple vent slots, a bolted back clamp and a steel lip; rectangular frames for rail pairs and pods
//   - a LOADER on the free side: a bolted bracket with a hydraulic feed ram and a detonator box with purple slots
// build(hp) returns a Group in the head's space (pivot origin, nose +Z).
import * as R from '../kit.js';
import * as P from '../parts.js';
const { K, THREE } = R;

export const NAME = 'Cannon';

const glow = (m) => R.noShadow(m);

// ---------------------------------------------------------------- parts (candidates for parts.js)

/**
 * A fat demolition charge standing on y = 0 (height len, radius r): dark steel case with a stepped base rim, a
 * glowing purple band in a groove, a dark ogive nose and a steel fuse cap with a purple tip.
 */
export function charge(r, len, o = {}) {
  const M = R.mats();
  const zn = len * 0.56;
  // machined steel case with a stepped base rim and a raised driving band
  const g = P.turned([[0, 0], [r * 0.92, 0], [r, r * 0.12], [r, zn - 0.004], [r * 0.96, zn]], M.steelLight, 0, 0, 20);
  g.add(R.zRing(r * 1.06, len * 0.07, len * 0.14, M.steel, 0, 0, 20, 0.002));
  // dark ogive nose
  g.add(P.turned([[r * 0.96, zn], [r * 0.93, zn + len * 0.07], [r * 0.78, len * 0.76], [r * 0.5, len * 0.88], [r * 0.26, len * 0.94], [0, len * 0.94]], M.plateDark, 0, 0, 20));
  // purple band in a dark groove at the shoulder
  g.add(R.zRing(r * 1.0, len * 0.11, zn - len * 0.1, M.black, 0, 0, 20, 0.002));
  g.add(glow(R.zRing(r * 1.04, len * 0.07, zn - len * 0.08, R.lit('purple', o.I ?? 3.8), 0, 0, 20, 0.002)));
  // fuse cap and glowing tip
  g.add(R.zTube(r * 0.27, len * 0.925, len * 0.975, M.steelLight, 0, 0, 10, r * 0.2));
  g.add(glow(K.sphere(r * 0.15, R.lit('purple', 4.2), 0, 0, len * 0.985, 10)));
  // stand it up: local +Z -> +Y
  const s = K.group(g); g.rotation.x = -Math.PI / 2;
  return s;
}

/** A row of purple vent slots on a flat face: n slots of w x h, built facing +Z, centred. */
function litSlots(n, w, h, pitch, I = 3.4) {
  const M = R.mats();
  const g = K.group();
  g.add(R.cbox(n * pitch + 0.008, h + 0.012, 0.006, M.black, { c: 0.004, b: 0.002 }, 0, -(h + 0.012) / 2, 0));
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * pitch;
    g.add(glow(R.cbox(w, h, 0.006, R.lit('purple', I), { c: Math.min(w, h) * 0.3, b: 0.0015 }, x, -h / 2, 0.003)));
  }
  return g;
}

/**
 * Armoured charge magazine standing on y = 0, long axis along x (length len), depth d, body height h, holding
 * n upright charges. Returns { g, top } (top: height of the charge tips).
 */
export function magazine(len, d, h, n, o = {}) {
  const M = R.mats();
  const g = K.group();
  // body: dark armoured box, a lighter stepped lid, a heavy base plate
  g.add(R.cbox(len + 0.012, 0.014, d + 0.012, M.dark, { c: 0.008, b: 0.004 }, 0, 0, 0));
  g.add(R.cbox(len, h - 0.014, d, M.plateDark, { c: 0.016, b: 0.008 }, 0, 0.012, 0));
  g.add(R.cbox(len - 0.014, 0.016, d - 0.014, M.plate2, { c: 0.012, b: 0.006, taper: 0.05 }, 0, h - 0.004, 0));
  // vertical armour ribs at the ends
  for (const sx of [-1, 1]) g.add(R.cbox(0.016, h + 0.03, d + 0.018, M.plate, { c: 0.006, b: 0.004 }, sx * (len / 2 - 0.004), 0.004, 0));
  // a raised armour wall behind the row of charges, braced by the end ribs
  g.add(R.cbox(len + 0.004, h + 0.06, 0.022, M.plate2, { c: 0.012, b: 0.006 }, 0, 0.004, -d / 2 + 0.006));
  g.add(R.cbox(len - 0.03, 0.012, 0.03, M.plate, { c: 0.005, b: 0.003 }, 0, h + 0.056, -d / 2 + 0.006));
  g.add(R.bolts([-len / 2 + 0.024, h + 0.04, -d / 2 + 0.018], [len / 2 - 0.024, h + 0.04, -d / 2 + 0.018], 4, [0, 0, 1], 0.005));
  // charges in a row, each through a collar in the lid
  const cr = o.r ?? 0.044, cl = o.len ?? 0.14, sink = o.sink ?? 0.012;
  const pitch = (len - 0.036) / n;
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * pitch;
    g.add(K.at(R.drum(cr * 1.3, 0.016, M.dark, 8, 0.005), x, h + 0.008, 0.008));
    g.add(K.at(R.drum(cr * 1.12, 0.006, M.steelLight, 16, 0.002), x, h + 0.022, 0.008));
    g.add(K.at(charge(cr, cl), x, h + 0.012 - sink + 0.016, 0.008));
  }
  // purple windows on both long faces (one per charge) and bolts along the lid
  for (const sz of [-1, 1]) {
    const s = litSlots(n, Math.min(0.022, pitch * 0.5), h * 0.36, pitch);
    g.add(R.onFace(s, [0, h * 0.62, sz * (d / 2 + 0.001)], [0, 0, sz]));
    g.add(R.bolts([-len / 2 + 0.02, h * 0.18, sz * (d / 2 + 0.001)], [len / 2 - 0.02, h * 0.18, sz * (d / 2 + 0.001)], Math.max(3, n + 1), [0, 0, sz], 0.0055));
  }
  return { g, top: h + 0.012 - sink + 0.016 + cl };
}

/** A bolted socket post standing on a roof spot (y = 0), height hgt (at least 0.045). */
function socketPost(hgt) {
  const M = R.mats();
  const g = K.group();
  g.add(R.cbox(0.07, 0.012, 0.07, M.dark, { c: 0.012, b: 0.004 }, 0, 0, 0));
  g.add(R.cbox(0.048, hgt, 0.048, M.plate2, { c: 0.012, b: 0.005, taper: 0.12 }, 0, 0.008, 0));
  for (const [x, z] of [[-0.026, -0.026], [0.026, -0.026], [-0.026, 0.026], [0.026, 0.026]]) g.add(R.onFace(R.bolt(0.005), [x, 0.012, z], [0, 1, 0]));
  return g;
}

/**
 * Blast collar around a round barrel in barrel space (axis z, 0..L), length l ending at zEnd: a bolted back clamp,
 * a thick n-sided shroud flaring forward with glowing purple vent windows and dark slits on alternate facets,
 * and a bright steel lip.
 */
export function roundCollar(r, zEnd, l, n = 8) {
  const M = R.mats();
  const g = K.group();
  const rc = r + Math.min(0.046, Math.max(0.034, r * 0.32)), rf = rc + 0.024;
  const z0 = zEnd - l, zs0 = z0 + l * 0.2, zs1 = zEnd - l * 0.15;
  // back clamp band with bolts
  g.add(R.zRing(r + 0.014, l * 0.26, z0, M.dark, 0, 0, 24, 0.004));
  g.add(P.rimBolts(r + 0.014, z0 + l * 0.13, 8, 0, 0, 0.0055));
  // flared shroud and its lip
  g.add(P.zPrism(rc, zs0, zs1, 0, M.plateDark, n, rf, 0, 0.008));
  g.add(P.zPrism(rf + 0.004, zs1, zEnd, 0, M.steelLight, n, rf + 0.004, 0, 0.004));
  g.add(P.zPrism(rc * 0.98, z0 + l * 0.14, zs0 + 0.002, 0, M.steel, n, rc * 0.98, 0, 0.003));
  // vents on the facets, tilted with the flare
  const cs = Math.cos(Math.PI / n), tilt = Math.atan2((rf - rc) * cs, zs1 - zs0);
  const zm = (zs0 + zs1) / 2, ap = (rc + rf) / 2 * cs;
  const fw = 2 * ((rc + rf) / 2) * Math.sin(Math.PI / n);   // facet width
  for (let i = 0; i < n; i++) {
    const a = Math.PI / 2 + i / n * Math.PI * 2;
    const s = K.group();
    const hole = K.group();
    const lit = i % 2 === 0;
    hole.add(R.cbox(fw * (lit ? 0.62 : 0.5), 0.006, (zs1 - zs0) * 0.7, M.black, { c: 0.002, b: 0.001 }, 0, -0.003, 0));
    if (lit) hole.add(glow(R.cbox(fw * 0.46, 0.006, (zs1 - zs0) * 0.58, R.lit('purple', 4), { c: 0.002, b: 0.001 }, 0, -0.0012, 0)));
    else for (const k of [-1, 0, 1]) hole.add(R.cbox(fw * 0.4, 0.004, 0.004, M.dark, { c: 0.001, b: 0.001 }, 0, 0, k * (zs1 - zs0) * 0.2));
    hole.position.set(0, ap, zm); hole.rotation.x = -tilt;
    s.add(hole);
    s.rotation.z = a - Math.PI / 2;
    g.add(s);
  }
  return g;
}

/** Rectangular blast frame around a rail pair or a pod face (w x h envelope) in barrel space. */
export function boxCollar(w, h, zEnd, l) {
  const M = R.mats();
  const g = K.group();
  const t = 0.03, W = w + 2 * t + 0.01, H = h + 2 * t + 0.01, z0 = zEnd - l;
  const zb = z0 + l * 0.42, lb = l * 0.84;
  // top and bottom plates, side plates: a frame, the rails stay visible through it
  for (const sy of [-1, 1]) g.add(R.cbox(W, t, lb, M.plateDark, { c: 0.008, b: 0.005 }, 0, sy > 0 ? h / 2 + 0.005 : -h / 2 - 0.005 - t, zb));
  for (const sx of [-1, 1]) g.add(R.cbox(t, H, lb, M.plateDark, { c: 0.008, b: 0.005 }, sx * (w / 2 + 0.005 + t / 2), -H / 2, zb));
  // flared steel lip at the front, a step wider than the frame
  const lw = W + 0.03, lh = H + 0.03, ll = l * 0.16, zl = zEnd - ll / 2;
  for (const sy of [-1, 1]) g.add(R.cbox(lw, 0.016, ll, M.steelLight, { c: 0.004, b: 0.002 }, 0, sy > 0 ? lh / 2 - 0.016 : -lh / 2, zl));
  for (const sx of [-1, 1]) g.add(R.cbox(0.016, lh, ll, M.steelLight, { c: 0.004, b: 0.002 }, sx * (lw / 2 - 0.008), -lh / 2, zl));
  // purple vents: tall slots on the sides, a row on the top
  for (const sx of [-1, 1]) {
    const s = litSlots(3, Math.min(0.014, lb * 0.12), H * 0.56, lb * 0.26, 4);
    R.onFace(s, [sx * (W / 2 + 0.001), H * 0.28, zb], [sx, 0, 0]);
    g.add(s);
  }
  { const s = K.group(litSlots(3, W * 0.18, Math.min(0.014, lb * 0.12), W * 0.26, 4)); s.children[0].rotation.z = 0; R.onFace(s, [0, H / 2 + 0.001, zb], [0, 1, 0]); g.add(s); }
  // corner bolts
  for (const sx of [-1, 1]) g.add(R.bolts([sx * (W / 2 + 0.001), H / 2 - 0.014, z0 + 0.012], [sx * (W / 2 + 0.001), -H / 2 + 0.014, z0 + 0.012], 3, [sx, 0, 0], 0.0055));
  return g;
}

/** Breech feed clamp in barrel space at z: a narrow dark ring with a purple band and a hose coupling on top. */
function feedClamp(r, z) {
  const M = R.mats();
  const g = K.group();
  g.add(R.zRing(r + 0.012, 0.032, z, M.dark, 0, 0, 24, 0.005));
  g.add(glow(R.zRing(r + 0.015, 0.007, z + 0.0125, R.lit('purple', 3.6), 0, 0, 24, 0.002)));
  g.add(R.cbox(0.036, 0.022, 0.036, M.plate2, { c: 0.008, b: 0.004 }, 0, r + 0.006, z + 0.016));
  return g;
}

/**
 * Armoured feed chute along points: a thick hose sheathed in steel segment rings, a glowing purple sleeve at its
 * middle and heavy couplings at both ends.
 */
export function feedChute(points, r = 0.016, segs = 9) {
  const M = R.mats();
  const g = K.group(K.tube(points, r, M.rubber, 40, 10));
  const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const seg = (t0, t1, rr, mat) => { const a = c.getPointAt(t0), b = c.getPointAt(t1); return K.rod(a.toArray(), b.toArray(), rr, mat, 12); };
  for (let i = 1; i < segs; i++) { const t = i / segs; if (Math.abs(t - 0.5) < 0.08) continue; g.add(seg(t - 0.012, t + 0.012, r * 1.3, M.steel)); }
  g.add(glow(seg(0.46, 0.54, r * 1.2, R.lit('purple', 3.4))));
  for (const t of [0.43, 0.57]) g.add(seg(t - 0.012, t + 0.012, r * 1.42, M.steelLight));
  for (const [t0, t1] of [[0, 0.05], [0.95, 1]]) g.add(seg(t0, t1, r * 1.55, M.dark));
  return g;
}

/**
 * Charge cassette for a side mount, built facing +x on x = 0: a bolted back plate, an armoured box open at the
 * front showing two fat charge noses, purple slots on its face and a hydraulic feed ram along its top.
 */
function cassette() {
  const M = R.mats();
  const u = K.group();
  u.add(R.cbox(0.012, 0.115, 0.19, M.dark, { c: 0.006, b: 0.003 }, 0.006, -0.0575, 0));
  u.add(R.cbox(0.07, 0.11, 0.16, M.plateDark, { c: 0.016, b: 0.008 }, 0.047, -0.055, -0.015));
  u.add(R.cbox(0.064, 0.016, 0.15, M.plate2, { c: 0.006, b: 0.003, taper: 0.06 }, 0.047, 0.053, -0.02));
  // the open front: a dark frame with two charge noses lying along z
  u.add(R.cbox(0.06, 0.1, 0.012, M.black, { c: 0.01, b: 0.003 }, 0.047, -0.05, 0.063));
  for (const y of [-0.025, 0.025]) {
    const c = charge(0.022, 0.09, { I: 3.6 }); c.rotation.x = Math.PI / 2; c.position.set(0.047, y, 0.0);
    u.add(c);
  }
  { const sl = litSlots(3, 0.016, 0.05, 0.034); R.onFace(sl, [0.0825, 0.028, -0.025], [1, 0, 0]); u.add(sl); }
  u.add(R.bolts([0.013, 0.048, -0.085], [0.013, 0.048, 0.085], 4, [1, 0, 0], 0.005));
  u.add(R.bolts([0.013, -0.048, -0.085], [0.013, -0.048, 0.085], 4, [1, 0, 0], 0.005));
  u.add(P.piston([0.047, 0.078, -0.08], [0.047, 0.078, 0.07], 0.013));
  return u;
}

// ---------------------------------------------------------------- build

/** Hardware for a head with hard points hp. */
export function build(hp) {
  const M = R.mats();
  const g = K.group();

  // ---- roof magazine(s)
  const [t0, t1] = hp.top;
  const dx = t1[0] - t0[0], dz = t1[2] - t0[2], dist = Math.hypot(dx, dz);
  const yaw = Math.atan2(-dz, dx);                  // local +x -> from t0 to t1
  const post = 0.046, bodyH = 0.068;
  const feeds = [];                                  // feed ports [x, y, z] in head space
  const mags = dist <= 0.26 ? [{ c: [(t0[0] + t1[0]) / 2, Math.max(t0[1], t1[1]), (t0[2] + t1[2]) / 2], len: Math.max(0.29, dist + 0.13), n: 3, spots: [t0, t1] }]
    : [t0, t1].map((t) => ({ c: t, len: 0.19, n: 2, spots: [t] }));
  for (const m of mags) {
    for (const s of m.spots) g.add(K.at(socketPost(post + (m.c[1] - s[1])), s[0], s[1], s[2]));
    const mg = magazine(m.len, 0.135, bodyH, m.n);
    const holder = K.group(mg.g);
    holder.position.set(m.c[0], m.c[1] + post, m.c[2]);
    holder.rotation.y = yaw;
    g.add(holder);
    // feed port: the centre of the magazine face that looks most toward the front
    holder.updateMatrix();
    const cands = [[0, bodyH * 0.4, 0.068], [0, bodyH * 0.4, -0.068], [m.len / 2 + 0.006, bodyH * 0.4, 0], [-m.len / 2 - 0.006, bodyH * 0.4, 0]]
      .map((q) => new THREE.Vector3(...q).applyMatrix4(holder.matrix).toArray());
    feeds.push(cands.reduce((p, q) => (q[2] > p[2] ? q : p)));
  }

  // ---- blast collars and feed clamps on every barrel
  const clampPts = [];
  hp.barrels.forEach((b, i) => {
    const { g: f, L } = R.barrelFrame(b);
    const kind = R.barrelKind(b);
    const l = Math.min(0.09, Math.max(0.05, L * 0.5));
    if (kind === 'pair' || kind === 'pod') f.add(boxCollar(b.w ?? b.r * 1.4, b.h ?? b.r * 1.4, L, Math.min(l, 0.07)));
    else f.add(roundCollar(b.r, L, l, kind === 'cluster' ? 12 : 8));
    if (kind !== 'pod' && L - l > 0.05) {
      const zc = Math.min(0.02, (L - l) * 0.3);
      f.add(feedClamp(kind === 'pair' ? (b.h ?? b.r) / 2 : b.r, zc));
      f.updateMatrix();
      const top = new THREE.Vector3(0, (kind === 'pair' ? (b.h ?? b.r) / 2 : b.r) + 0.03, zc + 0.016).applyMatrix4(f.matrix);
      clampPts.push(top.toArray());
    }
    g.add(f);
  });

  // ---- armoured feed chute from the magazine to the nearest barrel's breech clamp
  if (clampPts.length && feeds.length) {
    const a = feeds[0];
    const b = clampPts.reduce((best, p) => (Math.hypot(p[0] - a[0], p[2] - a[2]) < Math.hypot(best[0] - a[0], best[2] - a[2]) ? p : best));
    const mid = [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) + 0.04, (a[2] + b[2]) / 2];
    g.add(feedChute([a, [a[0], a[1] + 0.01, a[2] + 0.05], mid, [b[0], b[1] + 0.05, b[2] - 0.02], b], 0.016));
  }

  // ---- charge cassette with its feed ram on the free side
  const s = hp.sides[0];
  if (s) {
    const u = cassette();
    u.scale.x = s.n[0] < 0 ? -1 : 1;
    u.position.set(...s.p);
    g.add(u);
  }
  return g;
}
