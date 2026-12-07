// Beam as a secondary mastery: FOCUSING (staying on one target builds Lock). Hardware with purple light, mounted
// on any head through its hard points; it is a targeting and focusing system, never a second gun:
//   - a heavy optical designator on the roof: a long armoured octagonal barrel with a big purple lens in an
//     iris at its front, aimed along the weapon, held in a trunnion yoke on a bolted saddle with an elevation
//     piston and a brace (on the two roof spots; on one spot when the spots are far apart)
//   - focusing apertures at the barrels: a heavy octagonal ring (or a rectangular frame around a rail pair, a
//     launch pod or a group of close barrels) standing off the barrel on spokes from a clamp collar, glowing
//     purple inside; a second, smaller ring further back on long free barrels (a telescope's stepped optics)
//   - a cooling unit on the free side: a finned radiator block with a purple-hot core, two purple-lit coolant
//     hoses running up to the designator
// build(hp) returns a Group in the head's space (pivot origin, nose +Z), before the weapon's SCALE.
import * as R from '../kit.js';
import * as P from '../parts.js';
const { K, THREE } = R;

export const NAME = 'Beam';

const PURPLE = R.LIGHT.purple;
const lit = (i) => R.lit('purple', i);
const glow = R.noShadow;

// ---------------------------------------------------------------- helpers (candidates for parts.js)

/** Chamfered rectangle outline (half sizes hx, hy, corner leg c) as a THREE.Path or Shape. */
function chamferPath(hx, hy, c, P0 = THREE.Shape) {
  c = Math.max(0, Math.min(c, hx * 0.95, hy * 0.95));
  const s = new P0();
  s.moveTo(-hx + c, -hy); s.lineTo(hx - c, -hy); s.lineTo(hx, -hy + c); s.lineTo(hx, hy - c); s.lineTo(hx - c, hy);
  s.lineTo(-hx + c, hy); s.lineTo(-hx, hy - c); s.lineTo(-hx, -hy + c); s.closePath();
  return s;
}
/** Corner leg that makes a chamfered square of half size a a regular octagon. */
const OCT = 1 - Math.tan(Math.PI / 8);

/**
 * Hollow chamfered frame along +Z from z to z + l: outer half sizes hx, hy, wall t (the hole is hx - t, hy - t),
 * corner legs as a fraction of each outline's smaller half size (oct: OCT makes regular octagons). Machined bevel b.
 */
export function aperture(hx, hy, t, l, mat, z = 0, o = {}) {
  const b = Math.min(o.b ?? 0.004, l * 0.3, t * 0.3);
  const k = o.corner ?? OCT;
  const ox = hx - b, oy = hy - b, ix = hx - t + b, iy = hy - t + b;
  const sh = chamferPath(ox, oy, Math.min(ox, oy) * k);
  sh.holes.push(chamferPath(ix, iy, Math.min(ix, iy) * k, THREE.Path));
  const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.001, l - 2 * b), bevelEnabled: b > 1e-4, bevelThickness: b, bevelSize: b, bevelSegments: 1, curveSegments: 4 });
  g.translate(0, 0, z + b);
  const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals();
  return new THREE.Mesh(n, mat);
}

/** A rod from a to b with chamfered end blocks (a spoke or a stay). */
function stay(a, b, r, mat) {
  const M = R.mats();
  return K.group(K.rod(a, b, r, mat ?? M.steel, 8),
    R.cbox(r * 2.8, r * 2.8, r * 2.8, M.dark, { c: r * 0.7, b: 0.002 }, a[0], a[1] - r * 1.4, a[2]),
    R.cbox(r * 2.8, r * 2.8, r * 2.8, M.dark, { c: r * 0.7, b: 0.002 }, b[0], b[1] - r * 1.4, b[2]));
}

/**
 * Focusing aperture along +Z at z (local barrel space): a heavy frame (outer half sizes hx, hy, wall t, depth l) with
 * a bright steel lip, rim bolts, a purple lining inside the hole and a purple glow lip on the front face.
 */
export function focusAperture(hx, hy, t, l, z, o = {}) {
  const M = R.mats();
  const g = K.group();
  g.add(aperture(hx, hy, t, l, o.mat ?? M.plateDark, z, { corner: o.corner }));
  // stepped rear band: a thinner, slightly smaller dark frame behind (the ring reads as machined, two-stage)
  g.add(aperture(hx - t * 0.18, hy - t * 0.18, t * 0.64, l * 0.45, M.dark, z - l * 0.4, { corner: o.corner }));
  // bright steel lip on the front face, outer edge
  g.add(aperture(hx - 0.002, hy - 0.002, Math.min(0.009, t * 0.3), 0.006, M.steelLight, z + l - 0.002, { corner: o.corner, b: 0.0015 }));
  // purple: the lining of the hole (inner glow) and a glowing lip around the hole on the front face
  const hx0 = hx - t, hy0 = hy - t;
  g.add(glow(aperture(hx0 + 0.0008, hy0 + 0.0008, 0.0055, l * 0.8, lit(o.inner ?? 3.6), z + l * 0.1, { corner: o.corner, b: 0.001 })));
  g.add(glow(aperture(hx0 + 0.009, hy0 + 0.009, 0.008, 0.005, lit(o.lip ?? 4.4), z + l - 0.0005, { corner: o.corner, b: 0.0015 })));
  // bolts on the front face, at the corners of the frame
  const bx = hx - t * 0.5, by = hy - t * 0.5;
  for (const [x, y] of [[bx, by * 0.55], [-bx, by * 0.55], [bx, -by * 0.55], [-bx, -by * 0.55], [bx * 0.55, by], [-bx * 0.55, by], [bx * 0.55, -by], [-bx * 0.55, -by]]) {
    if (t < 0.02) continue;
    g.add(R.onFace(R.bolt(Math.min(0.0055, t * 0.2)), [x, y, z + l + 0.004], [0, 0, 1]));
  }
  return g;
}

/** Coolant hose along points: rubber hose, steel couplings, glowing purple sleeves (P.coolant in purple). */
export function hose(points, r = 0.012, sleeves = [0.35, 0.68]) {
  const M = R.mats();
  const g = K.group(K.tube(points, r, M.rubber, 32, 10));
  const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  for (const t of sleeves) {
    const a = c.getPointAt(Math.max(0, t - 0.045)), b = c.getPointAt(Math.min(1, t + 0.045));
    g.add(glow(K.rod([a.x, a.y, a.z], [b.x, b.y, b.z], r * 1.25, lit(3.8), 12)));
    for (const tt of [t - 0.06, t + 0.06]) { const p = c.getPointAt(Math.max(0, Math.min(1, tt))), q = c.getPointAt(Math.max(0, Math.min(1, tt + 0.014))); g.add(K.rod([p.x, p.y, p.z], [q.x, q.y, q.z], r * 1.5, M.steelLight, 10)); }
  }
  return g;
}

/** The lens: an iris crown of steel blades in a dark bezel around a big purple dome lens facing +Z at z. */
export function purpleLens(r, z, o = {}) {
  const M = R.mats();
  const g = K.group();
  const Ro = o.housing ?? r * 1.45;
  // bezel: thick dark octagonal frame ring with bolts
  g.add(P.zPrism(Ro, z - 0.02, z + 0.004, 0, M.dark, 8, Ro * 0.92, 0, 0.006));
  g.add(P.ringBolts(Ro * 0.84, z + 0.004, 8, 0, 0, Math.max(0.0045, r * 0.08)));
  // iris blades: overlapping steel leaves around the lens seat, turned like a camera iris
  const nB = o.blades ?? 8;
  for (let i = 0; i < nB; i++) {
    const a = i / nB * Math.PI * 2;
    const b = R.cbox(r * 0.82, (Ro - r) * 0.62, 0.012, i % 2 ? M.steel : M.steelLight, { c: 0.003, b: 0.002 }, 0, r * 1.02, 0);
    b.rotation.z = 0.24;
    const h = K.group(b); h.rotation.z = a; h.position.set(0, 0, z - 0.002);
    g.add(h);
  }
  g.add(R.zRing(r * 1.1, 0.02, z - 0.006, M.steelLight, 0, 0, 28, 0.004));
  g.add(R.zRing(r * 1.02, 0.012, z - 0.006, M.black, 0, 0, 28, 0.002));
  // the lens: a deep purple dome, a brighter inner dome and a hot core
  const dome = (rr, hh, mat) => { const m = K.lathe([[0, 0], [rr, 0], [rr * 0.96, hh * 0.35], [rr * 0.75, hh * 0.75], [rr * 0.4, hh * 0.96], [0, hh]], mat, 28); m.geometry.rotateX(Math.PI / 2); return glow(m); };
  g.add(K.at(dome(r, r * 0.34, lit(3.4)), 0, 0, z - 0.004));
  g.add(K.at(dome(r * 0.64, r * 0.44, lit(5)), 0, 0, z - 0.002));
  g.add(K.at(dome(r * 0.3, r * 0.52, lit(7)), 0, 0, z - 0.001));
  return g;
}

/**
 * The optical designator, built along +Z with its axis at the origin: rear cap, long octagonal armoured body with
 * bands, a wider lens hood at the front with the lens, purple strips on its flanks, vents on its back.
 * len: body length (rear at -len * 0.45, lens at +len * 0.55), r: body radius. Returns { g, zr, zf, hood }.
 */
export function designator(len = 0.32, r = 0.052, o = {}) {
  const M = R.mats();
  const g = K.group();
  const zr = -len * 0.45, zf = len * 0.55, hood = r * 1.38, hl = 0.085;
  // rear cap: a stepped dark block with a purple status ring and bolts
  g.add(P.zPrism(r * 0.96, zr - 0.026, zr + 0.004, 0, M.dark, 8, r * 0.96, 0, 0.008));
  g.add(P.zPrism(r * 0.7, zr - 0.04, zr - 0.02, 0, M.plateDark, 8, r * 0.62, 0, 0.005));
  g.add(glow(R.zRing(r * 0.5, 0.008, zr - 0.046, lit(4.2), 0, 0, 20, 0.002)));
  g.add(P.ringBolts(r * 0.8, zr - 0.026, 6, 0, 0, 0.005, true));
  // body: octagonal armoured tube, a little slimmer toward the back
  g.add(P.zPrism(r, zr, zf - hl, 0, M.plate2, 8, r, 0, 0.012));
  // armour bands
  for (const t of [0.1, 0.52]) g.add(P.zPrism(r * 1.09, zr + (zf - hl - zr) * t, zr + (zf - hl - zr) * t + 0.03, 0, M.dark, 8, r * 1.09, 0, 0.006));
  // top: a raised spine plate with vents
  const ap = r * Math.cos(Math.PI / 8);
  g.add(R.cbox(r * 0.7, 0.014, (zf - hl - zr) * 0.5, M.plate, { c: 0.006, b: 0.004 }, 0, ap - 0.002, zr + (zf - hl - zr) * 0.66));
  g.add(R.onFace(R.vents(r * 0.5, (zf - hl - zr) * 0.18, 3, { vertical: true }), [0, ap + 0.0125, zr + (zf - hl - zr) * 0.28], [0, 1, 0]));
  // purple strips on both flanks and an upper-flank strip (reads purple from behind and from the side)
  for (const sx of [-1, 1]) {
    g.add(R.onFace(R.strip((zf - hl - zr) * 0.4, 0.013, 'purple', { depth: 0.006, frame: 0.005, intensity: 4.2 }), [sx * (ap + 0.001), 0, zr + (zf - hl - zr) * 0.8], [sx, 0, 0]));
    const a = Math.PI / 4;
    g.add(R.onFace(R.strip((zf - hl - zr) * 0.3, 0.01, 'purple', { depth: 0.005, frame: 0.004, intensity: 4 }), [sx * Math.sin(a) * (ap + 0.001), Math.cos(a) * (ap + 0.001), zr + (zf - hl - zr) * 0.3], [sx * Math.sin(a), Math.cos(a), 0]));
    g.add(R.bolts([sx * (ap + 0.001), -r * 0.45, zr + 0.03], [sx * (ap + 0.001), -r * 0.45, zf - hl - 0.03], 4, [sx, 0, 0], 0.0045));
  }
  // lens hood: a wider octagonal housing at the front, a step out from the body, with a dark collar behind it
  g.add(P.zPrism(r * 1.18, zf - hl - 0.022, zf - hl + 0.006, 0, M.dark, 8, hood * 0.98, 0, 0.006));
  g.add(P.zPrism(hood, zf - hl, zf - 0.016, 0, M.plate2, 8, hood, 0, 0.012));
  g.add(P.rimBolts(hood * Math.cos(Math.PI / 8) + 0.001, zf - hl * 0.55, 8, 0, 0, 0.005, 0.5));
  // the lens
  g.add(purpleLens(r * 1.1, zf, { housing: hood * 0.99 }));
  return { g, zr: zr - 0.046, zf, r, hood };
}

/**
 * Radiator (cooling unit) built facing +x from a side plate at x = 0: mount plate, finned block with a purple-hot core
 * glowing between the fins, caps, bolts and two coolant ports on top. Returns { g, ports } (ports in local space).
 */
export function radiator(h = 0.12, d = 0.18, o = {}) {
  const M = R.mats();
  const g = K.group();
  const y0 = -h / 2;
  g.add(R.cbox(0.014, h + 0.012, d + 0.012, M.dark, { c: 0.008, b: 0.004 }, 0.012, y0 - 0.006, 0));          // mount plate
  g.add(R.cbox(0.04, h, d, M.plateDark, { c: 0.012, b: 0.006 }, 0.038, y0, 0));                              // block
  g.add(glow(R.cbox(0.02, h * 0.8, d * 0.84, lit(o.core ?? 4.4), { c: 0.004, b: 0.002 }, 0.066, y0 + h * 0.1, 0)));  // hot core
  // upright fins along the side: the camera looks down between them onto the hot core
  const nF = o.fins ?? 6;
  for (let i = 0; i < nF; i++) {
    const z = -d * 0.42 + (i + 0.5) * (d * 0.84) / nF;
    g.add(R.cbox(0.046, h * 0.86, 0.008, i % 2 ? M.plate : M.plate2, { c: 0.004, b: 0.002 }, 0.08, y0 + h * 0.07, z));
  }
  // top and bottom caps, end plates with a purple strip on the front one
  g.add(R.cbox(0.09, 0.018, d + 0.008, M.dark, { c: 0.007, b: 0.004 }, 0.058, y0 + h - 0.01, 0));
  g.add(R.cbox(0.09, 0.016, d + 0.008, M.dark, { c: 0.007, b: 0.004 }, 0.058, y0 - 0.008, 0));
  for (const sz of [-1, 1]) g.add(R.cbox(0.096, h * 0.94, 0.014, M.plate2, { c: 0.008, b: 0.003 }, 0.06, y0 + h * 0.03, sz * (d / 2 - 0.002)));
  g.add(R.onFace(R.strip(h * 0.6, 0.009, 'purple', { vertical: true, depth: 0.005, frame: 0.004 }), [0.07, 0, d / 2 + 0.006], [0, 0, 1]));
  // bolts on the mount plate and the end plates
  for (const sz of [-1, 1]) for (const sy of [-1, 1]) g.add(R.onFace(R.bolt(0.005), [0.03, sy * (h / 2 - 0.006), sz * (d / 2 + 0.005)], [0, 0, sz]));
  // coolant ports on the top cap
  const ports = [];
  for (const sz of [-1, 1]) {
    const p = [0.05, y0 + h + 0.008, sz * d * 0.24];
    g.add(K.cyl(0.017, 0.017, 0.016, M.steelLight, 8, p[0], p[1], p[2]));
    g.add(glow(K.cyl(0.0135, 0.0135, 0.006, lit(4), 12, p[0], p[1] + 0.015, p[2])));
    ports.push([p[0], p[1] + 0.02, p[2]]);
  }
  return { g, ports };
}

// ---------------------------------------------------------------- barrel optics

/** Envelope half sizes of a barrel hard point in its own frame (round for tubes and clusters). */
function envelope(b) {
  const k = R.barrelKind(b);
  if ((k === 'pair' || k === 'pod') && b.w && b.h) return { hx: b.w / 2, hy: b.h / 2, round: false };
  return { hx: b.r, hy: b.r, round: true };
}

/** Groups of barrels whose focusing rings would collide (they get one shared frame). */
function groupBarrels(barrels, margin) {
  const n = barrels.length, parent = barrels.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const a = barrels[i], b = barrels[j];
    if (R.barrelKind(a) === 'pod' || R.barrelKind(b) === 'pod') continue;
    const ea = envelope(a), eb = envelope(b);
    const gx = Math.abs(a.x - b.x) - ea.hx - eb.hx, gy = Math.abs(a.y - b.y) - ea.hy - eb.hy;
    if (Math.max(gx, gy) < 2 * margin) parent[find(i)] = find(j);
  }
  const out = new Map();
  barrels.forEach((b, i) => { const r = find(i); if (!out.has(r)) out.set(r, []); out.get(r).push(b); });
  return [...out.values()];
}

/** Clamp collar around a barrel envelope at local z (round band or rectangular band). */
function collar(e, z, l = 0.034) {
  const M = R.mats();
  const g = K.group();
  if (e.round) {
    g.add(R.zRing(e.hx + 0.013, l, z, M.dark, 0, 0, 24, 0.005));
    g.add(R.zRing(e.hx + 0.017, 0.008, z + l * 0.5 - 0.004, M.steelLight, 0, 0, 24, 0.002));
  } else {
    g.add(aperture(e.hx + 0.014, e.hy + 0.014, 0.016, l, M.dark, z, { corner: 0.25 }));
    g.add(aperture(e.hx + 0.018, e.hy + 0.018, 0.008, 0.008, M.steelLight, z + l * 0.5 - 0.004, { corner: 0.25, b: 0.0015 }));
  }
  return g;
}

/** One focusing ring around a single barrel (in its frame), at local z, with spokes from a collar. */
function ringOn(b, z, scale = 1) {
  const g = K.group();
  const e = envelope(b);
  const wall = (e.round ? 0.03 : 0.028) * Math.max(0.8, scale);
  const gap = (e.round ? Math.max(0.026, Math.min(0.045, e.hx * 0.45)) : 0.024) * scale;
  const hx = e.hx + 0.016 + gap + wall, hy = e.hy + 0.016 + gap + wall;
  const l = 0.042 * Math.max(0.8, scale);
  g.add(collar(e, z - 0.002, l + 0.004));
  g.add(focusAperture(hx, hy, wall, l, z, { corner: e.round ? OCT : 0.3 }));
  // spokes from the collar to the ring: diagonals for round rings, left and right (on the rails) for frames
  const sp = e.round ? [0.25, 0.75, 1.25, 1.75].map((k) => [Math.cos(k * Math.PI), Math.sin(k * Math.PI)]) : [[1, 0.45], [1, -0.45], [-1, 0.45], [-1, -0.45]];
  for (const [cx, cy] of sp) {
    const a = e.round ? [cx * (e.hx + 0.012), cy * (e.hy + 0.012), z + l * 0.5] : [Math.sign(cx) * (e.hx + 0.014), cy * e.hy, z + l * 0.5];
    const bb = e.round ? [cx * (hx - wall + 0.002), cy * (hy - wall + 0.002), z + l * 0.5] : [Math.sign(cx) * (hx - wall + 0.002), cy * e.hy, z + l * 0.5];
    g.add(stay(a, bb, 0.0055));
  }
  return { g, hx, hy, l };
}

/** A shared frame around a group of close barrels (head space, all along +Z), spokes to the outer barrels' collars. */
function groupFrame(group) {
  const M = R.mats();
  const g = K.group();
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const b of group) { const e = envelope(b); x0 = Math.min(x0, b.x - e.hx); x1 = Math.max(x1, b.x + e.hx); y0 = Math.min(y0, b.y - e.hy); y1 = Math.max(y1, b.y + e.hy); }
  const zS = Math.max(...group.map((b) => b.z0)), zE = Math.min(...group.map((b) => b.z1));
  const L = zE - zS, l = 0.034, wall = 0.026, gap = 0.024;
  const z = zS + Math.max(0, L - l - 0.012);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hx = (x1 - x0) / 2 + 0.016 + gap + wall, hy = (y1 - y0) / 2 + 0.016 + gap + wall;
  const fr = K.group(focusAperture(hx, hy, wall, l, z, { corner: 0.22 }));
  fr.position.set(cx, cy, 0);
  g.add(fr);
  for (const b of group) {
    const e = envelope(b);
    const c = collar(e, z - 0.002, l + 0.004); c.position.set(b.x, b.y, 0); g.add(c);
    // spokes from this barrel's collar to the nearest frame edges (only where the barrel is on the group's border)
    const zm = z + l * 0.5;
    if (b.x - e.hx <= x0 + 1e-3) g.add(stay([b.x - e.hx - 0.013, b.y, zm], [cx - hx + wall - 0.002, b.y, zm], 0.0055));
    if (b.x + e.hx >= x1 - 1e-3) g.add(stay([b.x + e.hx + 0.013, b.y, zm], [cx + hx - wall + 0.002, b.y, zm], 0.0055));
    if (b.y + e.hy >= y1 - 1e-3) g.add(stay([b.x, b.y + e.hy + 0.013, zm], [b.x, cy + hy - wall + 0.002, zm], 0.0055));
    if (b.y - e.hy <= y0 + 1e-3) g.add(stay([b.x, b.y - e.hy - 0.013, zm], [b.x, cy - hy + wall - 0.002, zm], 0.0055));
  }
  void M;
  return g;
}

/** Optics for one barrel hard point (in its own frame: follows tilted barrels and pods). */
function barrelOptics(b) {
  const M = R.mats();
  const kind = R.barrelKind(b);
  const { g: f, L } = R.barrelFrame(b);
  const e = envelope(b);
  if (kind === 'pod') {
    // a focusing frame standing in front of the launch face on four corner stays from the pod's face
    const wall = 0.026, l = 0.03, stand = 0.034;
    const hx = e.hx + 0.012, hy = e.hy + 0.012;
    f.add(focusAperture(hx, hy, wall, l, L + stand, { corner: 0.22 }));
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const a = [sx * (e.hx - 0.012), sy * (e.hy - 0.012), L - 0.03], c = [sx * (hx - wall * 0.5), sy * (hy - wall * 0.5), L + stand + 0.004];
      f.add(stay(a, c, 0.0065));
      f.add(R.cbox(0.03, 0.03, 0.05, M.dark, { c: 0.006, b: 0.003 }, a[0], a[1] - 0.015, L - 0.04));
    }
    return f;
  }
  // main ring at the front end of the free length; a smaller ring further back when the barrel is long
  const l = 0.042;
  const zMain = Math.max(0, L - l - 0.01);
  f.add(ringOn(b, zMain, 1).g);
  if (L > 0.17 && kind !== 'pair') f.add(ringOn(b, Math.max(0.006, L * 0.3 - l / 2), 0.62).g);
  else if (L > 0.22 && kind === 'pair') f.add(ringOn(b, Math.max(0.006, L * 0.3 - l / 2), 0.6).g);
  return f;
}

// ---------------------------------------------------------------- mount

/** Socket on a roof spot (0.05 tall, inside the guaranteed cylinder), bolted. */
function socket(p, w = 0.07, d = 0.07) {
  const M = R.mats();
  const g = K.group();
  g.add(R.cbox(w + 0.012, 0.012, d + 0.012, M.dark, { c: 0.008, b: 0.004 }, p[0], p[1], p[2]));
  g.add(R.cbox(w, 0.042, d, M.plateDark, { c: 0.012, b: 0.005, taper: 0.12 }, p[0], p[1] + 0.008, p[2]));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(R.onFace(R.bolt(0.0045), [p[0] + sx * (w / 2 + 0.001), p[1] + 0.006, p[2] + sz * d * 0.3], [sx, 0, 0]));
  return g;
}

/** Hardware for a head with hard points hp. */
export function build(hp) {
  const M = R.mats();
  const g = K.group();
  const tops = hp.top.slice(0, 2);
  const side = hp.sides[0];
  // ---- designator on the roof
  let D = null;                // { axis: [x, y, z], g }
  if (tops.length === 2) {
    const [a, b] = tops;
    const dx = Math.abs(a[0] - b[0]), dz = Math.abs(a[2] - b[2]);
    const sy = Math.max(a[1], b[1]);
    let mode, cx, cz, spots;
    if (dz > dx) { mode = 'line'; cx = (a[0] + b[0]) / 2; cz = (a[2] + b[2]) / 2; spots = [a, b]; }
    else if (dx <= 0.2) { mode = 'bridge'; cx = (a[0] + b[0]) / 2; cz = (a[2] + b[2]) / 2; spots = [a, b]; }
    else {
      // spots far apart: the designator on the spot of the free side, a relay box on the other
      mode = 'single';
      const sgn = side ? Math.sign(side.n[0]) : -1;
      const s = Math.sign(a[0]) === sgn ? a : b;
      cx = s[0]; cz = s[2]; spots = [s];
    }
    const r = 0.064, len = 0.4;
    const yAxis = sy + 0.066 + r * 1.38 * 0.93 + 0.002;   // the hood clears the roof detail (0.045) in front of the spots
    const zc = cz + (mode === 'line' ? 0.01 : 0.03);
    // sockets and saddle
    for (const s of spots) g.add(socket(s));
    if (mode === 'bridge') {
      g.add(R.cbox(dx + 0.09, 0.018, 0.09, M.plate2, { c: 0.008, b: 0.005 }, cx, sy + 0.048, cz));
      g.add(R.bolts([cx - dx / 2 - 0.035, sy + 0.068, cz + 0.03], [cx + dx / 2 + 0.035, sy + 0.068, cz + 0.03], 4, [0, 1, 0], 0.0045));
    } else if (mode === 'line') {
      g.add(R.cbox(0.09, 0.018, dz + 0.09, M.plate2, { c: 0.008, b: 0.005 }, cx, sy + 0.048, cz));
    } else {
      g.add(R.cbox(0.09, 0.018, 0.1, M.plate2, { c: 0.008, b: 0.005 }, cx, sy + 0.048, cz));
    }
    const ys = sy + 0.066;  // saddle top
    // trunnion yoke: two cheek plates rising beside the body, trunnion caps on the axis
    for (const sx of [-1, 1]) {
      const x = cx + sx * (r + 0.016);
      g.add(R.slab([[zc - 0.05, ys], [zc + 0.05, ys], [zc + 0.03, yAxis + 0.02], [zc - 0.03, yAxis + 0.02]], 0.016, M.plate2, 0.004).translateX(x));
      const cap = P.zDrum(0.024, 0.014, M.dark, 0, 0, 0, 8, 0.004);
      const hcap = K.group(cap); hcap.rotation.y = sx * Math.PI / 2; hcap.position.set(x + sx * 0.006, yAxis, zc);
      g.add(hcap);
      g.add(R.onFace(R.bolt(0.0065), [x + sx * 0.022, yAxis, zc], [sx, 0, 0]));
    }
    // designator body
    const dg = designator(len, r);
    dg.g.position.set(cx, yAxis, zc);
    g.add(dg.g);
    // elevation piston at the back, brace stay at the front
    g.add(P.piston([cx, ys + 0.004, zc - 0.075], [cx, yAxis - r * 0.92, zc - 0.11], 0.009));
    g.add(stay([cx, ys + 0.002, zc + 0.05], [cx, yAxis - r * 0.92, zc + 0.11], 0.007, M.steelLight));
    D = { cx, yAxis, zc, r, zr: zc + dg.zr, zf: zc + dg.zf };
    if (mode === 'single') {
      // relay box with a purple lock lamp on the other roof spot, cabled to the designator
      const o = tops.find((t) => t !== spots[0]);
      g.add(socket(o, 0.06, 0.06));
      g.add(R.cbox(0.075, 0.05, 0.085, M.plate2, { c: 0.012, b: 0.005 }, o[0], o[1] + 0.05, o[2]));
      g.add(glow(K.cyl(0.018, 0.018, 0.012, lit(4.4), 12, o[0], o[1] + 0.1, o[2])));
      g.add(R.onFace(R.strip(0.05, 0.008, 'purple', { depth: 0.005, frame: 0.004 }), [o[0], o[1] + 0.075, o[2] + 0.043], [0, 0, 1]));
      g.add(P.cable([[o[0], o[1] + 0.07, o[2] - 0.045], [(o[0] + cx) / 2, Math.max(o[1], sy) + 0.07, (o[2] + zc) / 2 - 0.08], [cx, yAxis - r * 0.6, D.zr + 0.04]], 0.009, 1));
    }
  }
  // ---- cooling unit on the free side, hoses to the designator
  if (side) {
    const s = side, nx = Math.sign(s.n[0]) || -1;
    const rad = radiator();
    rad.g.scale.x = nx;
    rad.g.position.set(s.p[0], s.p[1], s.p[2]);
    g.add(rad.g);
    if (D) {
      rad.ports.forEach((p, i) => {
        const p0 = [s.p[0] + nx * p[0], s.p[1] + p[1], s.p[2] + p[2]];
        const roof = hp.roofY ?? (s.p[1] + 0.15);
        const tx = D.cx + nx * (D.r * 0.75), ty = D.yAxis - D.r * 0.35 + i * 0.022, tz = D.zr + 0.05 + i * 0.03;
        const p1 = [p0[0] + nx * 0.03, Math.max(p0[1] + 0.05, roof - 0.02), p0[2] - 0.01];
        const p2 = [(p0[0] + nx * 0.03 + tx) / 2, Math.max(roof + 0.06, ty), (p0[2] + tz) / 2 - 0.02];
        const p3 = [tx + nx * 0.02, ty, tz];
        g.add(hose([[p0[0], p0[1] - 0.004, p0[2]], [p0[0], p0[1] + 0.025, p0[2]], p1, p2, p3], 0.0105));
        g.add(R.cbox(0.022, 0.026, 0.026, M.dark, { c: 0.005, b: 0.003 }, p3[0], p3[1] - 0.013, p3[2]));
      });
    }
  }
  // ---- focusing optics on the barrels
  const solo = [], groups = groupBarrels(hp.barrels, 0.05);
  for (const gr of groups) {
    const tilted = gr.some((b) => b.dir && Math.abs(b.dir[2] - 1) > 1e-6);
    if (gr.length === 1 || tilted) solo.push(...gr);
    else g.add(groupFrame(gr));
  }
  for (const b of solo) g.add(barrelOptics(b));
  return g;
}
