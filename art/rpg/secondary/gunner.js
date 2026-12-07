// Gunner as a secondary mastery: REPETITION (attacks come faster and repeat, hits are counted). Not a second gun:
// an auxiliary feed system bolted onto the head through its hard points, with purple light:
//   - a fat ammunition drum on the free side (sides[0]), on a bolted bracket with an axle housing and struts;
//     a band of purple windows round its rim and, on its outer face, the loaded rounds' bases in a glowing ring
//   - a heavy armoured feed chute from the drum's throat to the root of the main barrel (the one nearest the
//     drum), a purple feed line along its back
//   - a driven feeder clamped at that barrel's root: a heavy collar with a purple glow ring (tube), plus a geared
//     spin ring (cluster), or a rectangular clamp frame with purple strips (pair, pod: round the tube bundle in
//     front of the launch face); a spin motor with a purple face ring alongside; slim purple cadence clamps on
//     every other barrel
//   - a hit counter on the roof: a socketed block (spanning both roof spots when they sit side by side) with two
//     rows of square purple count lamps, part of them lit, cabled down to the drum
// build(hp) returns a Group in the head's space (pivot origin, nose +Z).
import * as R from '../kit.js';
import * as P from '../parts.js';
const { K, THREE } = R;

export const NAME = 'Gunner';

const glow = (m) => { m.userData.noShadow = true; return m; };
const V = (a) => new THREE.Vector3(...a);

// ---------------------------------------------------------------- helpers (candidates for parts.js)

/** Cylinder along x (axis across the head), radius r, width w, centred on (x, y, z). */
function xCyl(r, w, mat, x = 0, y = 0, z = 0, seg = 28) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, seg), mat);
  m.rotation.z = Math.PI / 2; m.position.set(x, y, z);
  return m;
}
/** Ring along x (outer radius r, width w), a lathe with chamfered rims, centred on (x, y, z). */
function xRing(r, w, mat, x = 0, y = 0, z = 0, seg = 28, c = 0.005) {
  c = Math.min(c, w * 0.3);
  const m = K.lathe([[r * 0.7, -w / 2], [r - c, -w / 2], [r, -w / 2 + c], [r, w / 2 - c], [r - c, w / 2], [r * 0.7, w / 2]], mat, seg);
  m.rotation.z = Math.PI / 2; m.position.set(x, y, z);
  return m;
}

/** Orient an object built along +Z so that +Z runs along tan and +Y stays as close to up as possible. */
function alongCurve(obj, p, tan, up = [0, 1, 0]) {
  const z = tan.clone().normalize();
  let u = V(up);
  if (Math.abs(u.dot(z)) > 0.97) u = new THREE.Vector3(1, 0, 0);
  const x = new THREE.Vector3().crossVectors(u, z).normalize();
  const y = new THREE.Vector3().crossVectors(z, x);
  obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  obj.position.copy(p);
  return obj;
}

/**
 * Ammunition drum built facing +x (its outer face at +x), axis along x, centred at the origin: radius r, width w.
 * A plated body with dark rims and a centre rib, a band of purple-lit windows round the rim, an outer face plate
 * with a ring of purple windows, a bolted hub with a purple ring. Returns { g, throat } (throat: where the feed
 * leaves the drum, local).
 */
export function ammoDrum(r, w, o = {}) {
  const M = R.mats();
  const g = K.group();
  g.add(xCyl(r, w, M.plate2, 0, 0, 0, 32));
  for (const s of [-1, 1]) g.add(xRing(r + 0.009, 0.018, M.dark, s * (w / 2 - 0.009), 0, 0, 32));
  // centre band: a dark groove with lit windows showing the rounds
  g.add(xRing(r + 0.004, w * 0.42, M.black, 0, 0, 0, 32, 0.002));
  const nWin = o.windows ?? 14;
  for (let i = 0; i < nWin; i++) {
    const a = (i + 0.5) / nWin * Math.PI * 2;
    const win = glow(R.cbox(w * 0.3, 0.006, r * 2 * Math.PI / nWin * 0.5, R.lit('purple', 3.6), { c: 0.002, b: 0.001 }));
    win.position.set(0, Math.cos(a) * (r + 0.002), Math.sin(a) * (r + 0.002));
    win.rotation.x = a; g.add(win);
    // steel ribs between the windows
    const rib = R.cbox(w * 0.46, 0.008, 0.008, M.steel, { c: 0.002, b: 0.001 });
    const b = a + Math.PI / nWin;
    rib.position.set(0, Math.cos(b) * (r + 0.001), Math.sin(b) * (r + 0.001)); rib.rotation.x = b; g.add(rib);
  }
  // outer face (+x): a chamfered plate, a glowing purple annulus with the loaded rounds' bases in it, bolts, hub
  const xf = w / 2;
  g.add(K.rot(K.at(R.drum(r * 0.9, 0.012, M.plate, 16, 0.004), xf, 0, 0), 0, 0, -Math.PI / 2));
  g.add(glow(xRing(r * 0.78, 0.008, R.lit('purple', 3.4), xf + 0.012, 0, 0, 32, 0.002)));
  const nr = o.rounds ?? 11;
  for (let i = 0; i < nr; i++) {
    const a = i / nr * Math.PI * 2;
    const cy = Math.cos(a) * r * 0.655, cz = Math.sin(a) * r * 0.655;
    g.add(xCyl(r * 0.088, 0.014, M.steelLight, xf + 0.016, cy, cz, 10));
    g.add(xCyl(r * 0.04, 0.004, M.plateDark, xf + 0.024, cy, cz, 8));
  }
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) / 8 * Math.PI * 2;
    g.add(R.onFace(R.bolt(0.0055), [xf + 0.012, Math.cos(a) * r * 0.845, Math.sin(a) * r * 0.845], [1, 0, 0]));
  }
  g.add(K.rot(K.at(R.drum(r * 0.5, 0.016, M.plateDark, 8, 0.004), xf + 0.004, 0, 0), 0, 0, -Math.PI / 2));
  g.add(xCyl(r * 0.26, 0.022, M.steel, xf + 0.02, 0, 0, 6));
  g.add(glow(xRing(r * 0.2, 0.008, R.lit('purple', 4.2), xf + 0.034, 0, 0, 24, 0.002)));
  g.add(xCyl(r * 0.12, 0.026, M.dark, xf + 0.03, 0, 0, 6));
  g.add(R.onFace(R.bolt(0.008), [xf + 0.043, 0, 0], [1, 0, 0]));
  // throat on the front of the rim, angled up: an armoured outlet box
  const ta = o.throatAngle ?? 0.38;          // from +z toward +y
  const tc = [0, Math.sin(ta) * (r + 0.006), Math.cos(ta) * (r + 0.006)];
  const th = R.cbox(w * 0.78, 0.05, 0.06, M.plateDark, { c: 0.01, b: 0.006 });
  th.geometry.translate(0, -0.025, 0);
  th.position.set(...tc); th.rotation.x = -(Math.PI / 2 - ta); g.add(th);
  const lip = R.cbox(w * 0.86, 0.016, 0.07, M.dark, { c: 0.005, b: 0.003 });
  lip.geometry.translate(0, 0.022, 0);
  lip.position.set(...tc); lip.rotation.x = -(Math.PI / 2 - ta); g.add(lip);
  const out = [0, tc[1] + Math.sin(ta) * 0.02, tc[2] + Math.cos(ta) * 0.02];
  return { g, throat: out, throatDir: [0, Math.sin(ta), Math.cos(ta)] };
}

/** Armoured feed chute along points: overlapping chamfered segments, a purple feed line along its back. */
export function chute(points, w = 0.05, h = 0.032, o = {}) {
  const M = R.mats();
  const g = K.group();
  const c = new THREE.CatmullRomCurve3(points.map(V));
  const L = c.getLength();
  const n = Math.max(4, Math.round(L / 0.032));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, p = c.getPointAt(t), tan = c.getTangentAt(t);
    const seg = R.cbox(w, h, L / n * 0.86, i % 2 ? M.plate2 : M.plateDark, { c: 0.008, b: 0.004 });
    seg.geometry.translate(0, -h / 2, 0);
    g.add(alongCurve(seg, p, tan, o.up));
    const lip = R.cbox(w + 0.008, h * 0.4, L / n * 0.3, M.dark, { c: 0.003, b: 0.002 });
    lip.geometry.translate(0, -h * 0.2, L / n * 0.43);
    g.add(alongCurve(lip, p, tan, o.up));
  }
  // purple feed line on the back of the chute, in a dark groove
  const off = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24, p = c.getPointAt(t), tan = c.getTangentAt(t);
    const z = tan.clone().normalize();
    let u = V(o.up ?? [0, 1, 0]); if (Math.abs(u.dot(z)) > 0.97) u = new THREE.Vector3(1, 0, 0);
    const x = new THREE.Vector3().crossVectors(u, z).normalize(); const y = new THREE.Vector3().crossVectors(z, x);
    off.push([p.clone().addScaledVector(y, h / 2 - 0.001), p.clone().addScaledVector(y, h / 2 + 0.004)]);
  }
  g.add(K.tube(off.map(([v]) => [v.x, v.y, v.z]), 0.011, M.black, 40, 6));
  g.add(glow(K.tube(off.map(([, v]) => [v.x, v.y, v.z]), 0.0068, R.lit('purple', 4.2), 40, 6)));
  return g;
}

/**
 * Hit counter standing on y = 0: width w (x), on one or more sockets (>= 0.045 tall), a low armoured block with a
 * counting display on top: two rows of square purple lamps, part of them lit (the count), in a black recess;
 * a slot of count lamps on the front, vents on the sides.
 */
export function hitCounter(w = 0.1, o = {}) {
  const M = R.mats();
  const g = K.group();
  const d = o.d ?? 0.085, sh = o.socket ?? 0.048, bh = 0.05;
  for (const x of (o.legs ?? [0])) {
    g.add(R.cbox(0.06, sh + 0.004, 0.064, M.dark, { c: 0.01, b: 0.005 }, x, 0, 0));
    g.add(R.bolts([x - 0.021, sh * 0.45, 0.033], [x + 0.021, sh * 0.45, 0.033], 2, [0, 0, 1], 0.005));
  }
  g.add(R.cbox(w, bh, d, M.plateDark, { c: 0.016, b: 0.008, taper: 0.1 }, 0, sh, 0));
  const yt = sh + bh;
  const cols = Math.max(3, Math.round(w * 0.78 / 0.024)), cw = w * 0.78 / cols;
  g.add(R.cbox(cols * cw + 0.012, 0.008, d * 0.66, M.black, { c: 0.004, b: 0.002 }, 0, yt - 0.006, 0));
  const lit = Math.max(2, cols - 2);
  for (let row = 0; row < 2; row++) for (let i = 0; i < cols; i++) {
    const x = (i + 0.5 - cols / 2) * cw, z = (row - 0.5) * d * 0.3;
    const on = row === 0 ? i < lit : i < Math.ceil(lit / 2);
    const lamp = R.cbox(cw * 0.66, 0.006, d * 0.2, on ? R.lit('purple', 4) : M.dark, { c: 0.002, b: 0.001 }, x, yt - 0.003, z);
    if (on) glow(lamp);
    g.add(lamp);
  }
  // front: a black slot with count lamps; sides: vents; bolts on the deck
  g.add(R.onFace(R.strip(w * 0.5, 0.012, 'purple'), [0, sh + bh * 0.55, d / 2 + 0.002], [0, 0, 1]));
  for (const sd of [-1, 1]) g.add(R.onFace(R.vents(d * 0.56, 0.03, 3, { vertical: true }), [sd * (w / 2 - 0.002), sh + bh * 0.8, 0], [sd, 0, 0]));
  g.add(R.bolts([-w / 2 + 0.014, yt - 0.002, -d / 2 + 0.014], [w / 2 - 0.014, yt - 0.002, -d / 2 + 0.014], 2, [0, 1, 0], 0.005));
  g.userData.top = yt;
  return g;
}

/** Cadence clamp: a slim dark band with a purple ring (other barrels), in barrel space at z. */
function cadenceClamp(b, z, rMax, open = {}) {
  const M = R.mats();
  const g = K.group();
  const kind = R.barrelKind(b);
  if (kind === 'pair' || kind === 'pod') {
    const w = (b.w ?? b.r * 1.4) + 0.02, h = (b.h ?? b.r * 1.4) + 0.02;
    frame(g, w, h, z, 0.03, M.dark, 0.014, open);
    g.add(glow(R.cbox(w * 0.6, 0.006, 0.012, R.lit('purple', 3.8), { c: 0.002, b: 0.001 }, 0, h / 2 + 0.014, z + 0.015)));
    return g;
  }
  const rr = Math.min(b.r + 0.014, rMax);
  g.add(R.zRing(rr, 0.034, z, M.dark, 0, 0, 24, 0.005));
  g.add(glow(R.zRing(rr + 0.003, 0.008, z + 0.013, R.lit('purple', 3.8), 0, 0, 24, 0.002)));
  return g;
}

/** A rectangular frame of four bars around the z axis (inner w x h), length l from z, bar thickness t. */
function frame(g, w, h, z, l, mat, t, open = {}) {
  g.add(R.cbox(w + 2 * t, t, l, mat, { c: t * 0.4, b: 0.003 }, 0, h / 2, z + l / 2));
  g.add(R.cbox(w + 2 * t, t, l, mat, { c: t * 0.4, b: 0.003 }, 0, -h / 2 - t, z + l / 2));
  for (const s of [-1, 1]) if (!open[s]) g.add(R.cbox(t, h, l, mat, { c: t * 0.4, b: 0.003 }, s * (w / 2 + t / 2), -h / 2, z + l / 2));
}

/**
 * The driven feeder clamped at a barrel's root, in barrel space (axis = local z from 0 to L). sx: the side (+1 or
 * -1 in x) the feed comes from. Returns { g, inlet } (inlet: where the chute meets it, barrel space).
 */
export function feeder(b, L, sx, rMax = 1, open = {}) {
  const M = R.mats();
  const g = K.group();
  const kind = R.barrelKind(b);
  // pods: clamp round the tube bundle where it leaves the launch face (past the hood), not inside the pod
  const lz = Math.min(kind === 'pod' ? 0.05 : 0.064, L - 0.004), z = kind === 'pod' ? Math.max(0, L * 0.6 - 0.025) : 0.0;
  let inlet, motorX, motorY;
  if (kind === 'pair' || kind === 'pod') {
    const w = (b.w ?? b.r * 1.4) + 0.016, h = (b.h ?? b.r * 1.4) + 0.016, t = 0.022;
    frame(g, w, h, z, lz, M.dark, t, open);
    // glow strips round the frame's front edge
    g.add(glow(R.cbox(w * 0.7, 0.007, 0.012, R.lit('purple', 4), { c: 0.002, b: 0.001 }, 0, h / 2 + t, z + lz * 0.5)));
    g.add(glow(R.cbox(0.007, h * 0.6, 0.012, R.lit('purple', 4), { c: 0.002, b: 0.001 }, sx * (w / 2 + t), -h * 0.3, z + lz * 0.5)));
    g.add(R.bolts([-w * 0.35, h / 2 + t, z + lz * 0.2], [w * 0.35, h / 2 + t, z + lz * 0.2], 4, [0, 1, 0], 0.005));
    motorX = sx * (w / 2 + t + 0.026); motorY = -h * 0.22;
    // feed box on the frame's outer side, above the motor: the chute comes in here
    const fy = Math.min(h * 0.2, h / 2 - 0.02);
    g.add(R.cbox(0.034, 0.05, lz * 0.92, M.plateDark, { c: 0.008, b: 0.004 }, sx * (w / 2 + t + 0.017), fy - 0.025, z + lz / 2));
    inlet = [sx * (w / 2 + t + 0.03), fy + 0.01, z + lz * 0.5];
  } else {
    const rc = Math.min(b.r + 0.03, rMax);
    g.add(R.zRing(rc, lz, z, M.dark, 0, 0, 28, 0.008));
    g.add(R.zRing(rc + 0.006, 0.012, z, M.steel, 0, 0, 28, 0.003));
    g.add(R.zRing(rc + 0.006, 0.012, z + lz - 0.012, M.steel, 0, 0, 28, 0.003));
    g.add(glow(R.zRing(rc + 0.008, 0.011, z + lz / 2 - 0.0055, R.lit('purple', 4.2), 0, 0, 28, 0.002)));
    if (kind === 'cluster') {
      // spin drive: a geared ring of teeth round the collar's back
      const nt = 16;
      for (let i = 0; i < nt; i++) {
        const a = i / nt * Math.PI * 2;
        const tooth = R.cbox(0.014, 0.014, 0.014, M.steelLight, { c: 0.003, b: 0.002 });
        tooth.position.set(Math.cos(a) * (rc + 0.009), Math.sin(a) * (rc + 0.009) - 0.007, z + 0.008);
        tooth.rotation.z = a - Math.PI / 2; g.add(tooth);
      }
    } else {
      g.add(P.rimBolts(rc + 0.006, z + lz - 0.006, 8, 0));
    }
    motorX = sx * (rc + 0.03); motorY = -0.005;
    inlet = [sx * rc * 0.72, rc * 0.72 + 0.012, z + lz * 0.5];
    // feed throat on the collar's upper outer quadrant
    const tb = R.cbox(0.056, 0.03, lz * 0.92, M.plateDark, { c: 0.008, b: 0.004 });
    tb.geometry.translate(0, -0.012, 0);
    tb.position.set(sx * rc * 0.7, rc * 0.7, z + lz / 2); tb.rotation.z = -sx * Math.PI / 4; g.add(tb);
  }
  // spin motor alongside: a ribbed can along z with a purple face ring, strapped to the collar
  const mr = 0.026, m0 = z + 0.008, m1 = z + Math.max(lz, 0.06);
  g.add(R.zTube(mr, m0, m1, M.plateDark, motorX, motorY, 16));
  for (const zz of [m0 + 0.008, m0 + 0.022, m0 + 0.036]) g.add(R.zRing(mr + 0.004, 0.008, zz, M.dark, motorX, motorY, 16, 0.002));
  g.add(R.zRing(mr + 0.002, 0.012, m1, M.steel, motorX, motorY, 16, 0.003));
  g.add(glow(R.zRing(mr - 0.004, 0.006, m1 + 0.012, R.lit('purple', 4.4), motorX, motorY, 16, 0.002)));
  g.add(R.zTube(mr * 0.4, m1 + 0.012, m1 + 0.02, M.steelLight, motorX, motorY, 8));
  g.add(R.zRing(mr + 0.003, 0.012, m0, M.dark, motorX, motorY, 16, 0.004));
  g.add(R.cbox(Math.abs(motorX) * 0.9, 0.016, lz * 0.7, M.dark, { c: 0.004, b: 0.002 }, motorX / 2, motorY - 0.008, z + lz * 0.5));
  return { g, inlet, inletDir: kind === 'pair' || kind === 'pod' ? [-sx * 0.5, -0.12, 0.85] : [-sx * 0.62, -0.5, 0.6] };
}

// ---------------------------------------------------------------- build

/** Hardware for a head with hard points hp. */
export function build(hp) {
  const M = R.mats();
  const g = K.group();
  const s = hp.sides[0];
  const sx = s.n[0] < 0 ? -1 : 1;

  // --- main barrel: the one nearest the drum side, the higher one on a tie
  const bs = hp.barrels;
  let main = bs[0];
  for (const b of bs) if (b.x * sx > main.x * sx + 1e-3 || (Math.abs(b.x - main.x) < 1e-3 && b.y > main.y)) main = b;
  // room around round barrels: half the distance to the nearest other barrel axis
  const rMax = (b) => {
    let m = 1;
    for (const o of bs) if (o !== b) m = Math.min(m, Math.hypot(o.x - b.x, o.y - b.y) / 2 - 0.004);
    return Math.max(b.r + 0.006, m);
  };

  // rectangular frames leave out the side bar that would cut into a neighbouring pair or pod
  const openSides = (b) => {
    const o = {};
    for (const q of bs) if (q !== b && Math.abs(q.y - b.y) < (b.h ?? b.r)) for (const sd of [-1, 1]) {
      const gap = (q.x - b.x) * sd - ((q.w ?? q.r * 1.4) + (b.w ?? b.r * 1.4)) / 2;
      if ((q.x - b.x) * sd > 0 && gap < 0.07) o[sd] = true;
    }
    return o;
  };
  // --- feeder on the main barrel, cadence clamps on the others
  let inletW = null, inletT = null;
  for (const b of bs) {
    const { g: f, L } = R.barrelFrame(b);
    if (b === main) {
      const fd = feeder(b, L, sx, rMax(b), openSides(b));
      f.add(fd.g);
      f.updateMatrix();
      inletW = V(fd.inlet).applyMatrix4(f.matrix);
      inletT = V(fd.inletDir).normalize().applyQuaternion(f.quaternion);
    } else {
      f.add(cadenceClamp(b, Math.min(0.02, L - 0.036), rMax(b), openSides(b)));
    }
    g.add(f);
  }

  // --- the drum on the free side
  const RD = 0.14, WD = 0.115;
  const out0 = 0.036;                             // bracket plate outer face, out along n
  const dx = out0 + 0.03 + WD / 2;                // drum centre, out along n
  const dy = Math.max(s.p[1] + 0.07, 0.07 + RD), dz = s.p[2] - 0.02;
  const D = K.group();
  // bracket: bolted plate on the side, axle housing, two struts
  D.add(R.cbox(0.02, 0.11, 0.17, M.dark, { c: 0.01, b: 0.005 }, 0.026, s.p[1] - 0.055 - dy, 0));
  D.add(R.bolts([0.037, s.p[1] - dy + 0.038, -0.066], [0.037, s.p[1] - dy + 0.038, 0.066], 3, [1, 0, 0], 0.006));
  D.add(R.bolts([0.037, s.p[1] - dy - 0.038, -0.066], [0.037, s.p[1] - dy - 0.038, 0.066], 3, [1, 0, 0], 0.006));
  D.add(xCyl(0.042, dx - WD / 2 - out0 + 0.01, M.plateDark, (out0 + dx - WD / 2) / 2, 0, 0, 8));
  D.add(xRing(0.048, 0.012, M.steel, out0 + 0.008, 0, 0, 8));
  const dr = ammoDrum(RD, WD);
  dr.g.position.x = dx; D.add(dr.g);
  for (const zz of [-1, 1]) D.add(P.strut([out0, s.p[1] - dy - 0.04, zz * 0.06], [dx - WD / 2 + 0.004, -RD * 0.55, zz * RD * 0.55], 0.008));
  D.position.set(s.p[0], dy, dz);
  D.scale.x = sx;
  g.add(D);
  const throatW = [s.p[0] + sx * dx, dy + dr.throat[1], dz + dr.throat[2]];

  // --- the feed chute: forward from the throat, along the outside of the head, into the feeder's inlet
  if (inletW) {
    const iw = [inletW.x, inletW.y, inletW.z];
    // a smooth cubic from the throat (leaving along the throat) into the inlet (arriving from outside and behind)
    const td = V(dr.throatDir); td.x = 0;
    const P0 = V(throatW), P3 = V(iw);
    const dist = P0.distanceTo(P3);
    const P1 = P0.clone().addScaledVector(td.normalize(), dist * 0.4);
    const P2 = P3.clone().addScaledVector(inletT, -dist * 0.38);
    const bz = new THREE.CubicBezierCurve3(P0, P1, P2, P3);
    const pts = bz.getPoints(8).map((v) => [v.x, v.y, v.z]);
    g.add(chute(pts, 0.074, 0.044));
  }

  // --- the hit counter on the roof
  const [t0, t1] = hp.top;
  const dist = Math.hypot(t1[0] - t0[0], t1[2] - t0[2]);
  if (dist <= 0.2 && Math.abs(t1[2] - t0[2]) < 0.02) {
    const c = hitCounter(dist + 0.07, { legs: [-dist / 2, dist / 2] });
    c.position.set((t0[0] + t1[0]) / 2, Math.max(t0[1], t1[1]), (t0[2] + t1[2]) / 2);
    g.add(c);
  } else {
    const t = sx * t0[0] > sx * t1[0] ? t0 : t1;
    const c = hitCounter(0.09);
    c.position.set(...t); g.add(c);
  }
  // cable from the counter to the drum
  {
    const tc = sx * t0[0] > sx * t1[0] ? t0 : t1;
    const a = [tc[0] + sx * 0.03, tc[1] + 0.03, tc[2] - 0.035];
    const b = [s.p[0] + sx * (out0 + 0.012), s.p[1] + 0.05, dz - 0.07];
    g.add(P.cable([a, [a[0] + sx * 0.04, a[1] + 0.02, a[2] - 0.02], [b[0] + sx * 0.02, (a[1] + b[1]) / 2 + 0.03, b[2]], b], 0.011, 2));
  }
  return g;
}
