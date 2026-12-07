// Missile Launcher as a secondary mastery: HOMING AND PURSUIT lent to the head's own attack. Hardware with purple
// light, mounted on any head through its hard points (README 8a); the tower keeps its one weapon.
//   - a seeker on the roof: two bolted sockets on the roof spots, a bridge deck with a turntable, a gimbal fork and
//     an armoured eight-sided seeker housing pitched down at the ground ahead, with a large purple seeker lens in a
//     dark iris, a purple scan slit along its back and a purple band at its tail
//   - a guidance computer on the free side: an armoured box with a grid of purple status lights and vents, cabled
//     up to the seeker, carrying an open rack of three small purple-tipped seeker darts (a sign of pursuit, not a
//     second launcher)
//   - steering collars clamped at every muzzle: a dark collar (round on tubes and clusters, rectangular on pairs
//     and pods) with steerable vanes, each vane on a pivot hub with a purple-lit edge, and a thin purple ring
//   - a small datalink box with a purple lamp and a whip antenna on the crowded side
// build(hp) returns a Group in the head's space (pivot origin, nose +Z).
import * as R from '../kit.js';
import * as P from '../parts.js';
const { K, THREE } = R;

export const NAME = 'Missile';

const glow = (m) => R.noShadow(m);
const purple = (i) => R.lit('purple', i);

// ---------------------------------------------------------------- the seeker on the roof

const SK = { r: 0.08, d: 0.2 };
SK.w = SK.h = 2 * SK.r * Math.cos(Math.PI / 8);

/**
 * Armoured seeker housing centred on the origin, looking along +Z: an eight-sided armoured body (round among the
 * boxy heads, it reads as a sensor at once) with a heavy dark hood and visor, a large purple seeker dome standing
 * proud of a bolted steel iris, a purple band round the tail (seen from every side), a purple scan slit along the
 * roof spine and purple sensor windows on the flanks. r = circumradius, d = length.
 */
export function seekerHousing(r = SK.r, d = SK.d) {
  const M = R.mats();
  const g = K.group();
  const z1 = d / 2, z0 = -d / 2, ap = r * Math.cos(Math.PI / 8);
  // body: a light armoured prism widening to the front over a stepped rear: dark cap, purple band, dark ring
  g.add(P.zPrism(r * 0.9, z0 + 0.05, z1 - 0.03, 0, M.plate, 8, r, 0, 0.014));
  g.add(P.zPrism(r * 0.74, z0, z0 + 0.03, 0, M.plateDark, 8, r * 0.84, 0, 0.008));
  g.add(P.zPrism(r * 0.5, z0 - 0.012, z0 + 0.002, 0, M.dark, 8, r * 0.56, 0, 0.005));
  g.add(glow(P.zPrism(r * 0.9, z0 + 0.03, z0 + 0.04, 0, purple(4), 8, r * 0.9, 0, 0.002)));
  g.add(P.zPrism(r * 0.96, z0 + 0.04, z0 + 0.055, 0, M.dark, 8, r * 0.96, 0, 0.004));
  // front: a heavy dark hood and a visor plate reaching over the dome
  g.add(P.zPrism(r * 1.08, z1 - 0.036, z1, 0, M.dark, 8, r * 1.04, 0, 0.01));
  g.add(R.cbox(r * 1.5, 0.018, 0.07, M.plate2, { c: 0.008, b: 0.005 }, 0, ap * 1.02, z1 + 0.004, ));
  for (const sx of [-1, 1]) g.add(R.cbox(0.016, r * 0.9, 0.05, M.plate2, { c: 0.006, b: 0.004 }, sx * ap * 1.04, -r * 0.45, z1 - 0.004));
  // the seeker lens: a large purple dome standing proud of a bolted steel iris (its profile glows from the side
  // too), a hot core, a dark reticle ring
  const lr = r * 0.7;
  g.add(R.zRing(lr * 1.24, 0.02, z1 - 0.006, M.steelLight, 0, 0, 28, 0.005));
  g.add(P.ringBolts(lr * 1.13, z1 + 0.014, 6, 0, 0, 0.0042));
  g.add(R.zTube(lr * 1.03, z1 - 0.008, z1 + 0.008, M.black, 0, 0, 28));
  const dome = (rr, hh, mat) => { const m = K.lathe([[0, 0], [rr, 0], [rr * 0.97, hh * 0.3], [rr * 0.84, hh * 0.62], [rr * 0.56, hh * 0.88], [rr * 0.22, hh * 0.99], [0, hh]], mat, 28); m.geometry.rotateX(Math.PI / 2); return glow(m); };
  g.add(K.at(dome(lr, lr * 0.8, purple(3.2)), 0, 0, z1 + 0.006));
  g.add(K.at(dome(lr * 0.5, lr * 0.92, purple(6.5)), 0, 0, z1 + 0.006));
  g.add(R.zRing(lr * 0.86, 0.006, z1 + 0.006 + lr * 0.42, M.black, 0, 0, 28, 0.001));
  // roof spine with a purple scan slit (seen from above at every facing)
  g.add(R.cbox(0.036, 0.016, d * 0.56, M.plateDark, { c: 0.007, b: 0.004 }, 0, ap * 0.94, -d * 0.06));
  g.add(glow(R.cbox(0.013, 0.006, d * 0.46, purple(4), { c: 0.002, b: 0.001 }, 0, ap * 0.94 + 0.014, -d * 0.06)));
  for (const sx of [-1, 1]) {
    // a purple sensor window on each flank, ahead of the trunnion, and bolts along the lower facet
    g.add(R.onFace(R.strip(d * 0.18, 0.012, 'purple', { intensity: 4 }), [sx * ap * 0.97, r * 0.12, d * 0.25], [sx, 0, 0]));
    g.add(R.bolts([sx * ap * 0.68, -ap * 0.7, -d * 0.2], [sx * ap * 0.68, -ap * 0.7, d * 0.3], 3, [sx * 0.7, -0.7, 0], 0.0045));
  }
  return g;
}

/** Seeker assembly standing on the two roof spots (head space). */
function seeker(hp) {
  const M = R.mats();
  const g = K.group();
  const [a, b] = hp.top;
  const along = Math.abs(a[0] - b[0]) >= Math.abs(a[2] - b[2]); // spots side by side (x) or front/back (z)
  const m = [(a[0] + b[0]) / 2, Math.max(a[1], b[1]), (a[2] + b[2]) / 2];
  const span = Math.hypot(a[0] - b[0], a[2] - b[2]);
  const sockH = 0.05, deckY = m[1] + 0.058;
  for (const p of [a, b]) {
    // bolted socket on the roof spot, a steel post up to the deck
    g.add(R.cbox(0.074, sockH, 0.074, M.dark, { c: 0.014, b: 0.006 }, p[0], p[1], p[2]));
    g.add(R.cbox(0.056, 0.008, 0.056, M.plate2, { c: 0.01, b: 0.003 }, p[0], p[1] + sockH, p[2]));
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(R.onFace(R.bolt(0.0055), [p[0] + dx * 0.026, p[1] + sockH + 0.008, p[2] + dz * 0.026], [0, 1, 0]));
    g.add(K.cyl(0.018, 0.021, deckY - (p[1] + sockH), M.steel, 10, p[0], p[1] + sockH, p[2]));
  }
  // bridge deck between the posts
  const dl = span + 0.08;
  g.add(along ? R.cbox(dl, 0.022, 0.08, M.plate2, { c: 0.012, b: 0.006 }, m[0], deckY, m[2])
              : R.cbox(0.08, 0.022, dl, M.plate2, { c: 0.012, b: 0.006 }, m[0], deckY, m[2]));
  const u = K.group();
  // turntable with a purple ring
  const tY = deckY + 0.022;
  u.add(K.at(R.drum(0.056, 0.016, M.dark, 12, 0.005), m[0], tY, m[2]));
  u.add(glow(K.cyl(0.05, 0.05, 0.005, purple(3.2), 24, m[0], tY + 0.014, m[2])));
  u.add(K.at(R.drum(0.046, 0.01, M.steel, 12, 0.003), m[0], tY + 0.016, m[2]));
  // gimbal fork: a cross beam and two cheek plates holding the housing on trunnions
  const hw = SK.w / 2, cY = tY + 0.026 + SK.h / 2 + 0.004;
  u.add(R.cbox(SK.w + 0.05, 0.016, 0.07, M.dark, { c: 0.006, b: 0.004 }, m[0], tY + 0.022, m[2]));
  for (const sx of [-1, 1]) {
    const x = m[0] + sx * (hw + 0.013);
    const top = cY - tY - 0.022 + 0.026;
    const cheek = R.slab([[-0.045, 0], [0.045, 0], [0.032, top], [-0.032, top]], 0.018, M.plate2, 0.005);
    cheek.position.set(x, tY + 0.022, m[2]);
    u.add(cheek);
    const hub = K.group(P.zDrum(0.024, 0.014, M.steelLight, 0, 0, 0, 10, 0.004));
    hub.rotation.y = sx * Math.PI / 2; hub.position.set(x + sx * 0.006, cY, m[2]);
    u.add(hub);
    const ring = K.group(glow(R.zRing(0.017, 0.004, 0.013, purple(4), 0, 0, 16, 0.001)));
    ring.rotation.y = sx * Math.PI / 2; ring.position.set(x + sx * 0.006, cY, m[2]);
    u.add(ring);
  }
  const h = seekerHousing();
  h.rotation.x = -0.12; // lifted a little: scanning ahead
  h.position.set(m[0], cY, m[2] + 0.02);
  u.add(h);
  // a compact seeker where the roof spots are close together (a crowded roof: Arc Network's mast ring)
  const k = Math.max(0.82, Math.min(1, span / 0.14));
  u.position.set(-m[0], -(deckY + 0.022), -m[2]);
  const wrap = K.group(u);
  wrap.position.set(m[0], deckY + 0.022, m[2]);
  wrap.scale.setScalar(k);
  g.add(wrap);
  return { g, deckY, m };
}

// ---------------------------------------------------------------- steering collars at the muzzles

/** One steering vane standing out along +Y from y = r0: a swept plate on a pivot hub with a purple-lit edge. */
function vane(r0, span, len) {
  const M = R.mats();
  const g = K.group();
  const f = R.slab([[-len * 0.5, 0], [len * 0.5, 0], [len * 0.12, span], [-len * 0.5, span]], 0.012, M.plate2, 0.003);
  f.position.y = r0;
  g.add(f);
  const hub = K.cyl(0.011, 0.011, 0.024, M.steelLight, 8, 0, r0 - 0.01, -len * 0.08);
  g.add(hub);
  g.add(glow(R.cbox(0.018, 0.011, len * 0.7, purple(5), { c: 0.003, b: 0.0015 }, 0, r0 + span - 0.003, -len * 0.16)));
  return g;
}

function collarRound(f, b, L, angles) {
  const M = R.mats();
  const cl = Math.min(0.046, L);
  const z = L - cl;
  const R0 = b.r + 0.012;
  f.add(R.zRing(R0, cl, z, M.dark, 0, 0, 24, 0.007));
  f.add(R.zRing(R0 + 0.004, 0.01, z + cl * 0.5 - 0.005, M.steel, 0, 0, 24, 0.003));
  f.add(glow(R.zRing(R0 + 0.002, 0.005, z + cl - 0.008, purple(3.2), 0, 0, 24, 0.0015)));
  const span = Math.max(0.05, Math.min(0.07, b.r * 0.6)), len = 0.064;
  for (const a of angles) {
    const v = vane(R0 - 0.002, span, len);
    v.rotation.z = a; v.position.z = z + cl * 0.5;
    f.add(v);
  }
}

function collarRect(f, b, L, angles) {
  const M = R.mats();
  const cl = Math.min(0.046, L);
  // on a pod the free length ends at the launch face: clamp a little behind it so the face stays clear
  const z = R.barrelKind(b) === 'pod' ? Math.max(0, L - cl - 0.04) : L - cl;
  const w = (b.w ?? b.r * 1.4) + 0.016, h = (b.h ?? b.r * 1.4) + 0.016, t = 0.016;
  // four bars around the pair, bolted corner blocks
  f.add(R.cbox(w + 2 * t, t, cl, M.dark, { c: 0.005, b: 0.004 }, 0, h / 2, z + cl / 2));
  f.add(R.cbox(w + 2 * t, t, cl, M.dark, { c: 0.005, b: 0.004 }, 0, -h / 2 - t, z + cl / 2));
  for (const sx of [-1, 1]) f.add(R.cbox(t, h, cl, M.dark, { c: 0.005, b: 0.004 }, sx * (w / 2 + t / 2), -h / 2, z + cl / 2));
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) f.add(R.onFace(R.bolt(0.005), [sx * (w / 2 + t * 0.5), sy * (h / 2 + t * 0.5), z + cl + 0.0005], [0, 0, 1]));
  f.add(glow(R.cbox(w + 2 * t + 0.004, 0.005, 0.006, purple(4), { c: 0.001, b: 0.001 }, 0, h / 2 + t - 0.002, z + cl - 0.01)));
  f.add(glow(R.cbox(w + 2 * t + 0.004, 0.005, 0.006, purple(4), { c: 0.001, b: 0.001 }, 0, -h / 2 - t - 0.003, z + cl - 0.01)));
  const span = 0.052, len = 0.064;
  for (const a of angles) {
    // corner vanes stand out from the frame's corners
    const cx = Math.sign(Math.round(Math.sin(-a) * 1000)) * (w / 2 + t), cy = Math.sign(Math.round(Math.cos(a) * 1000)) * (h / 2 + t);
    const v = vane(0, span, len);
    v.rotation.z = a; v.position.set(cx * (Math.abs(Math.sin(a)) > 0.2 ? 1 : 0), cy * (Math.abs(Math.cos(a)) > 0.2 ? 1 : 0), z + cl * 0.5);
    f.add(v);
  }
}

function collars(hp) {
  const g = K.group();
  const bs = hp.barrels;
  for (let i = 0; i < bs.length; i++) {
    const b = bs[i];
    const kind = R.barrelKind(b);
    const rect = kind === 'pair' || kind === 'pod';
    const half = rect ? (b.w ?? b.r) / 2 + 0.032 : b.r + 0.012;
    const reach = half + 0.045;
    // a neighbour beside this barrel at about the same height: no vanes on that flank
    const crowded = bs.some((o, j) => j !== i && Math.abs(o.y - b.y) < 0.1 && Math.abs(o.x - b.x) < reach + (R.barrelKind(o) === 'pair' || R.barrelKind(o) === 'pod' ? (o.w ?? o.r) / 2 + 0.032 : o.r + 0.012) + 0.045);
    const angles = crowded ? [0, Math.PI] : [Math.PI / 4, 3 * Math.PI / 4, 5 * Math.PI / 4, 7 * Math.PI / 4];
    const { g: f, L } = R.barrelFrame(b);
    if (rect) collarRect(f, b, L, angles); else collarRound(f, b, L, angles);
    g.add(f);
  }
  return g;
}

// ---------------------------------------------------------------- guidance computer and seeker darts

/** A small seeker dart along +Z (tail at 0, length len): dark body, tail fins, purple tip. */
export function dart(r = 0.011, len = 0.15) {
  const M = R.mats();
  const g = K.group();
  g.add(R.zTube(r, 0.012, len * 0.72, M.plate2, 0, 0, 12));
  g.add(R.zTube(r * 0.7, 0, 0.012, M.dark, 0, 0, 10, r));
  g.add(R.zRing(r + 0.002, 0.008, len * 0.5, M.dark, 0, 0, 12, 0.002));
  g.add(glow(P.zLathe([[0, 0], [r, 0], [r * 0.85, len * 0.1], [r * 0.45, len * 0.22], [0, len * 0.28]], purple(4.5), len * 0.72, 0, 0, 14)));
  for (let i = 0; i < 4; i++) {
    const fin = R.slab([[0.004, 0], [0.04, 0], [0.012, r * 1.6], [0.004, r * 1.6]], 0.004, M.plate2, 0.001);
    fin.position.y = r * 0.8;
    const h = K.group(fin); h.rotation.z = Math.PI / 4 + i * Math.PI / 2;
    g.add(h);
  }
  return g;
}

/** Guidance computer built on the +x side of x = 0 (mirrored onto the side), centred on y = z = 0. */
function computer() {
  const M = R.mats();
  const g = K.group();
  // armoured box: a dark core, a lighter outer plate, a top cap, a mounting flange bolted to the head
  g.add(R.cbox(0.014, 0.13, 0.19, M.dark, { c: 0.01, b: 0.004 }, 0.008, -0.065, 0));
  g.add(R.cbox(0.066, 0.12, 0.18, M.plateDark, { c: 0.016, b: 0.008 }, 0.046, -0.06, 0));
  g.add(R.cbox(0.012, 0.104, 0.15, M.plate2, { c: 0.012, b: 0.004 }, 0.083, -0.052, 0.006));
  g.add(R.cbox(0.072, 0.018, 0.165, M.plate, { c: 0.008, b: 0.004 }, 0.046, 0.05, 0));
  // purple status lights: a 4 x 2 grid in a black window
  const fx = 0.089;
  g.add(R.onFace(R.cbox(0.09, 0.044, 0.006, M.black, { c: 0.006, b: 0.002 }, 0, -0.022, 0), [fx, 0.026, -0.022], [1, 0, 0]));
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
    const on = (i * 2 + j) % 5 !== 3;
    const l = R.cbox(0.014, 0.012, 0.004, on ? purple(4.2) : M.steel, { c: 0.002, b: 0.001 }, 0, -0.006, 0);
    if (on) glow(l);
    g.add(R.onFace(l, [fx + 0.003, 0.04 - j * 0.02, -0.054 + i * 0.022], [1, 0, 0]));
  }
  g.add(R.onFace(R.vents(0.05, 0.034, 3), [fx, -0.018, 0.045], [1, 0, 0]));
  g.add(R.bolts([fx, -0.05, -0.065], [fx, -0.05, 0.07], 4, [1, 0, 0], 0.005));
  // open dart rack under the window: two cradles out from the box, three darts strapped on them
  const zs = [-0.05, 0.05], rx = 0.112;
  for (const z of zs) {
    g.add(R.cbox(0.036, 0.014, 0.02, M.dark, { c: 0.004, b: 0.003 }, 0.1, -0.058, z));
    g.add(R.cbox(0.01, 0.07, 0.02, M.plate2, { c: 0.003, b: 0.002 }, 0.124, -0.058, z));
  }
  for (let k = 0; k < 3; k++) {
    const y = -0.04 + k * 0.026;
    const d = dart(0.012, 0.2);
    d.position.set(rx, y, -0.11 + (k % 2) * 0.012);
    g.add(d);
    for (const z of zs) g.add(R.cbox(0.03, 0.004, 0.012, M.steel, { c: 0.001, b: 0.001 }, rx + 0.002, y + 0.01, z));
  }
  return g;
}

/** Small datalink box with a purple lamp and a whip antenna, built on the +x side (mirrored onto the side). */
function datalink() {
  const M = R.mats();
  const g = K.group();
  g.add(R.cbox(0.034, 0.06, 0.07, M.plateDark, { c: 0.008, b: 0.004 }, 0.032, -0.03, 0));
  g.add(glow(R.onFace(R.cbox(0.02, 0.014, 0.004, purple(4), { c: 0.002, b: 0.001 }, 0, -0.007, 0), [0.0495, 0.012, 0.012], [1, 0, 0])));
  g.add(R.onFace(R.vents(0.04, 0.02, 2), [0.0495, -0.008, -0.002], [1, 0, 0]));
  g.add(K.rod([0.036, 0.03, -0.02], [0.05, 0.16, -0.05], 0.0035, M.steelLight, 6));
  g.add(glow(K.sphere(0.006, purple(4), 0.05, 0.16, -0.05, 8)));
  return g;
}

// ---------------------------------------------------------------- assembly

/** Hardware for a head with hard points hp. */
export function build(hp) {
  const M = R.mats();
  const g = K.group();
  const s = seeker(hp);
  g.add(s.g);
  g.add(collars(hp));
  const side = hp.sides[0];
  if (side) {
    const c = computer();
    c.scale.x = side.n[0] < 0 ? -1 : 1;
    c.position.set(...side.p);
    g.add(c);
    // cable from the computer's top up over the roof edge to the seeker deck
    const sx = side.n[0];
    const p0 = [side.p[0] + sx * 0.035, side.p[1] + 0.06, side.p[2] - 0.05];
    const near = hp.top.reduce((q, t) => (Math.abs(t[0] - side.p[0]) < Math.abs(q[0] - side.p[0]) ? t : q), hp.top[0]);
    const p2 = [near[0] + sx * 0.03, s.deckY + 0.004, near[2] - 0.04];
    const mid = [p0[0] + sx * 0.02, Math.max(p0[1], hp.roofY) + 0.06, (p0[2] + p2[2]) / 2 - 0.03];
    g.add(P.cable([p0, mid, p2], 0.011, 2));
    g.add(R.cbox(0.032, 0.026, 0.03, M.dark, { c: 0.006, b: 0.003 }, p2[0], p2[1] - 0.013, p2[2]));
  }
  const s1 = hp.sides[1];
  if (s1) {
    const d = datalink();
    d.scale.x = s1.n[0] < 0 ? -1 : 1;
    d.position.set(...s1.p);
    g.add(d);
  }
  return g;
}
