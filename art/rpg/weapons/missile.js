// Missile Launcher: guided explosive missiles. Four heads: the plain head and the three specializations (PATHS ids):
//   plain   an armoured launch pod with six big missiles in two rows of three, orange warheads showing
//   swarm   Swarm Launcher: two wide honeycomb pods of twenty small tubes each, exhaust grilles at the back
//   cruise  Cruise Missile: one enormous missile on an open launch rail with cradle clamps, big fins, a glowing
//           warhead, and a heavy blast shield behind it
//   seeker  Seeker Battery: a large armoured sensor head with a cyan lens and a radar array on a mast, four sleek
//           missiles on side rails around it
// Each build() returns { head, muzzles, hp }: head = Group with its origin at the base's pivot, nose +Z.
// Built on the Gunner's yoke() and cable() (weapons/gunner.js) and the shared kit; the parts a launcher needs that
// the kit lacks (missile, launch tube socket, honeycomb cell, armoured pod, trunnion cradle, blast shield, radar)
// are built here.
import * as R from '../kit.js';
import { yoke, cable } from './gunner.js';
const { K, THREE } = R;

/** Model scale of the Missile Launcher's heads (applied by tower.js to the head and its hardware together). */
export const SCALE = 1.25;

// ---------------------------------------------------------------- missiles

/** A z-axis lathe: profile [[r, t]] with t along +Z from z, centred on (x, y). */
function zLathe(pts, mat, z, x = 0, y = 0, seg = 20) {
  const m = K.lathe(pts, mat, seg);
  m.geometry.rotateX(Math.PI / 2);
  m.position.set(x, y, z);
  return m;
}

/** Fins on a z-axis body of radius r: n swept fins (span, root length len) with the trailing edge at z, rolled by a0. */
function finSet(n, r, span, len, z, x, y, a0, mat, th = 0.008) {
  const g = K.group();
  for (let i = 0; i < n; i++) {
    const f = R.slab([[z, 0], [z + len, 0], [z + len * 0.45, span], [z, span]], th, mat, 0.002);
    f.position.y = r * 0.92;
    const h = K.group(f);
    h.rotation.z = a0 + i / n * Math.PI * 2;
    h.position.set(x, y, 0);
    g.add(h);
  }
  return g;
}

let _warhead = null;
/** Painted orange warhead metal (shaded, worn at the edges): the missile family's colour, not a light. */
function warheadMat() { return _warhead ??= K.surface('plain', 0xc9621a, { rough: 0.4, metal: 0.55, grime: 0.28, edge: 1.4, wear: 0.35, seed: 11 }); }

/**
 * One missile along +Z centred on (x, y): tail at zt, body to zn, ogive nose to zp.
 * o: { glow (nose intensity), tail (nozzle and fins), fins: [n, span, len], canards: [n, span, len],
 *      bands: [t...] (dark bands along the body, 0..1), cyan (a cyan guidance ring), body (material) }
 */
export function missile(r, zt, zn, zp, x, y, o = {}) {
  const M = R.mats();
  const g = K.group();
  g.add(R.zTube(r, zt, zn, o.body ?? M.plate2, x, y, 20));
  // ogive warhead: a steel seeker collar, a painted orange warhead (shaded metal) and a glowing tip
  const l = zp - zn, c = Math.min(0.012, l * 0.12), z0 = zn + c * 0.5, k = 0.6;
  g.add(zLathe([[r * 0.6, 0], [r * 1.02, 0], [r * 1.02, c], [r * 0.6, c]], M.steelLight, zn - c * 0.5, x, y));
  g.add(zLathe([[0, 0], [r * 0.99, 0], [r * 0.96, l * 0.2], [r * 0.86, l * 0.4], [r * 0.66, l * k], [0, l * k]], warheadMat(), z0, x, y, 24));
  g.add(zLathe([[r * 0.68, 0], [r * 0.7, 0.004], [r * 0.6, 0.007], [0, 0.007]], M.dark, z0 + l * k - 0.004, x, y));
  const tip = zLathe([[0, 0], [r * 0.6, 0], [r * 0.5, l * 0.12], [r * 0.3, l * 0.27], [r * 0.08, l * 0.38], [0, l * (1 - k)]], R.lit(0xff7414, o.glow ?? 1.4), z0 + l * k + 0.003, x, y);
  tip.userData.noShadow = true;
  g.add(tip);
  for (const t of o.bands ?? [0.35]) g.add(R.zRing(r + 0.004, 0.012, zt + (zn - zt) * t, M.dark, x, y, 20, 0.003));
  if (o.cyan) { const ring = R.zRing(r + 0.003, 0.008, zn - 0.03, R.lit('cyan', 3), x, y, 20, 0.002); ring.userData.noShadow = true; g.add(ring); }
  if (o.tail) g.add(R.zTube(r * 0.62, zt - 0.022, zt, M.dark, x, y, 14, r * 0.78));
  if (o.fins) g.add(finSet(o.fins[0], r, o.fins[1], o.fins[2], zt + 0.004, x, y, Math.PI / 4, M.plate2));
  if (o.canards) g.add(finSet(o.canards[0], r, o.canards[1], o.canards[2], zn - 0.07, x, y, Math.PI / 4, M.plate2, 0.006));
  return g;
}

/** Launch-tube socket in a face at z (facing +Z): octagonal armoured lip, steel ring, dark bore around the missile. */
function socket(rt, z, x, y) {
  const M = R.mats();
  return K.group(
    R.zRing(rt + 0.014, 0.026, z, M.plate2, x, y, 8, 0.006),
    R.zRing(rt + 0.005, 0.014, z + 0.02, M.steelLight, x, y, 24, 0.003),
    R.zTube(rt + 0.002, z - 0.04, z + 0.03, M.black, x, y, 20),
  );
}

// ---------------------------------------------------------------- armoured pod

/**
 * Armoured launcher box: a dark core; a stepped roof (deck, light spine with an orange strip, side plates with
 * cyan bars, bolts, a hatch); a hood (brow, chin and cheek lips) that frames the recessed launch face; on each side
 * a cheek of three stepped plates (lit vents, an orange L strip, bolts, a skirt plate); a rear box with lit vents.
 * o: { w, h, d, z (centre), y0, cheek, hood (how far the frame reaches past the face), exhaust (rear grille) }.
 */
function pod(o = {}) {
  const M = R.mats();
  const w = o.w ?? 0.36, h = o.h ?? 0.28, d = o.d ?? 0.46, z = o.z ?? -0.03, y0 = o.y0 ?? 0.07;
  const ch = o.cheek ?? 0.05, hood = o.hood ?? 0.05;
  const g = K.group();
  const zf = z + d / 2, zb = z - d / 2, yt = y0 + h;
  g.add(R.cbox(w, h, d, M.plateDark, { c: 0.045, b: 0.018 }, 0, y0, z));
  // recessed launch face
  g.add(R.cbox(w - 0.03, h - 0.03, 0.02, M.dark, { c: 0.03, b: 0.006 }, 0, y0 + 0.015, zf + 0.004));
  // hood: brow over the face and a chin under it
  g.add(K.at(R.slab([[zf - 0.08, yt - 0.05], [zf + hood, yt - 0.045], [zf + hood + 0.005, yt - 0.015], [zf + hood - 0.03, yt + 0.02], [zf - 0.08, yt + 0.02]], w + 0.012, M.plate2, 0.01), 0, 0, 0));
  g.add(R.onFace(R.strip(w * 0.5, 0.013, 'orange'), [0, yt - 0.03, zf + hood + 0.006], [0, 0, 1]));
  g.add(K.at(R.slab([[zf - 0.06, y0 - 0.008], [zf + hood - 0.015, y0 - 0.004], [zf + hood, y0 + 0.02], [zf - 0.06, y0 + 0.03]], w * 0.9, M.plate2, 0.008), 0, 0, 0));
  // roof deck, spine, side plates, hatch
  g.add(R.cbox(w * 0.95, 0.032, d * 0.84, M.plate2, { c: 0.03, b: 0.012, taper: 0.08 }, 0, yt - 0.012, z - d * 0.05));
  const spW = w * 0.46, spD = d * 0.56, spZ = z - d * 0.1;
  g.add(R.cbox(spW, 0.05, spD, M.plate, { c: 0.02, b: 0.014, taper: 0.2, taperX: false }, 0, yt + 0.018, spZ));
  g.add(R.cbox(spW * 0.6, 0.012, spD * 0.42, M.plate2, { c: 0.008, b: 0.004 }, 0, yt + 0.066, spZ - spD * 0.1));
  { const s = R.strip(spW * 0.6, 0.018, 'orange'); R.onFace(s, [0, yt + 0.044, spZ + spD * 0.5 - 0.012], [0, 0.6, 0.8]); g.add(s); }
  g.add(R.bolts([-spW * 0.32, yt + 0.069, spZ - spD * 0.36], [spW * 0.32, yt + 0.069, spZ - spD * 0.36], 3, [0, 1, 0], 0.006));
  g.add(R.bolts([-spW * 0.32, yt + 0.069, spZ + spD * 0.3], [spW * 0.32, yt + 0.069, spZ + spD * 0.3], 3, [0, 1, 0], 0.006));
  for (const sx of [-1, 1]) {
    g.add(R.cbox(w * 0.2, 0.028, d * 0.5, M.plate2, { c: 0.012, b: 0.008, taper: 0.15 }, sx * (spW / 2 + w * 0.12), yt + 0.016, z - d * 0.1));
    const c = R.strip(0.05, 0.011, 'cyan', { depth: 0.008 });
    R.onFace(c, [sx * (spW / 2 + w * 0.12), yt + 0.032, z - d * 0.35], [0, 0.55, -0.83]); g.add(c);
    // vent pair on the deck beside the spine, front
    g.add(R.onFace(R.vents(0.05, 0.05, 3, { vertical: true }), [sx * (spW / 2 + w * 0.12), yt + 0.021, z + d * 0.22], [0, 1, 0]));
  }
  // side cheeks: three stepped plates, reaching forward to frame the face
  const zc0 = zb - 0.02, zc1 = zf + hood;
  const hex = (z0, z1, ya, yb, k) => [[z0, ya + k * 0.6], [z1 - k, ya], [z1, ya + k], [z1, yb - k], [z1 - k, yb], [z0 + k * 0.8, yb], [z0, yb - k * 0.8]];
  for (const sx of [-1, 1]) {
    const n = [sx, 0, 0];
    g.add(K.at(R.slab(hex(zc0, zc1, y0 - 0.005, yt + 0.01, 0.06), ch, M.plate2, 0.014), sx * (w / 2 + ch / 2 - 0.01), 0, 0));
    const xd = sx * (w / 2 + ch - 0.002), xo2 = sx * (w / 2 + ch + 0.012);
    g.add(K.at(R.slab(hex(zc0 + 0.025, zc1 - 0.025, y0 + 0.03, yt - 0.012, 0.05), 0.016, M.plateDark, 0.005), xd, 0, 0));
    const yo0 = y0 + 0.06, yo1 = yt - 0.025, zo0 = zc0 + 0.05, zo1 = zc1 - 0.05;
    g.add(K.at(R.slab(hex(zo0, zo1, yo0, yo1, 0.04), 0.024, M.plate, 0.009), xo2, 0, 0));
    g.add(K.at(R.slab([[zc0 + 0.04, y0 - 0.012], [zc1 - 0.03, y0 - 0.012], [zc1 - 0.06, y0 + 0.045], [zc0 + 0.06, y0 + 0.045]], 0.02, M.plate2, 0.006), sx * (w / 2 + ch - 0.004), 0, 0));
    const xs = sx * (w / 2 + ch + 0.024), xk = sx * (w / 2 + ch + 0.007);
    const zm = (zo0 + zo1) / 2, ym = (yo0 + yo1) / 2;
    g.add(R.onFace(R.inset(0.12, (yo1 - yo0) * 0.5, M.plate2, { c: 0.01 }), [xs, ym + (yo1 - yo0) * 0.25, zm + 0.06], n));
    g.add(R.onFace(R.vents(0.075, 0.05, 3, { vertical: true, slotLit: 'cyan' }), [xs, ym + 0.035, zm - 0.09], n));
    g.add(R.onFace(R.bentStrip(0.08, 0.05, 0.012, 'orange', { dx: sx < 0 ? -1 : 1, dy: 1 }), [xs, yo0 + 0.022, zo1 - 0.035], n));
    g.add(R.onFace(R.strip(0.08, 0.012, 'cyan'), [xk, y0 + 0.02, (zc0 + zc1) / 2], n));
    g.add(R.bolts([xs, yo1 - 0.013, zo0 + 0.03], [xs, yo1 - 0.013, zo1 - 0.03], 4, n, 0.0055));
    g.add(R.bolts([xs, yo0 + 0.012, zo0 + 0.02], [xs, yo0 + 0.012, zo0 + 0.07], 2, n, 0.005));
  }
  // rear: armour box with lit exhaust vents and a cyan strip
  g.add(R.cbox(w * 0.74, h * 0.66, 0.04, M.plate2, { c: 0.022, b: 0.01 }, 0, y0 + h * 0.17, zb - 0.012));
  if (o.exhaust) {
    g.add(R.onFace(R.vents(w * 0.56, h * 0.34, 5, { slotLit: 'orange' }), [0, y0 + h * 0.74, zb - 0.032], [0, 0, -1]));
  } else {
    g.add(R.onFace(R.vents(w * 0.5, 0.06, 4, { lit: 'orange' }), [0, y0 + h * 0.72, zb - 0.032], [0, 0, -1]));
  }
  g.add(R.onFace(R.strip(w * 0.32, 0.012, 'cyan'), [0, y0 + h * 0.28, zb - 0.032], [0, 0, -1]));
  g.add(R.bolts([-w * 0.3, y0 + h * 0.78, zb - 0.033], [-w * 0.3, y0 + h * 0.26, zb - 0.033], 3, [0, 0, -1], 0.006));
  g.add(R.bolts([w * 0.3, y0 + h * 0.78, zb - 0.033], [w * 0.3, y0 + h * 0.26, zb - 0.033], 3, [0, 0, -1], 0.006));
  return { g, zf, zb, y0, yt, top: yt + 0.07, W: w + 2 * ch + 0.05 };
}

/** Trunnion cradle: a mount block on the yoke, a cross bar under the load and a bolted trunnion hub at each side
 *  (at half width hw, height hy, depth hz) on a sloped bracket. */
function cradle(hw, hy, hz, o = {}) {
  const M = R.mats();
  const g = K.group();
  const yb = o.yb ?? 0.05;
  g.add(R.cbox(o.blockW ?? 0.24, o.blockH ?? 0.03, o.blockD ?? 0.24, M.dark, { c: 0.02, b: 0.008 }, 0, yb, hz));
  g.add(R.cbox(hw * 2 + 0.02, 0.03, 0.08, M.plateDark, { c: 0.012, b: 0.006 }, 0, yb, hz));
  for (const sx of [-1, 1]) {
    const x = sx * (hw + 0.02);
    // bracket: a thick sloped plate from the cross bar up to the hub
    g.add(K.at(R.slab([[hz - 0.075, yb], [hz + 0.075, yb], [hz + 0.05, hy + 0.02], [hz - 0.05, hy + 0.02]], 0.028, M.plate2, 0.008), x, 0, 0));
    const hub = R.drum(0.058, 0.03, M.dark, 8, 0.008); hub.rotation.z = -sx * Math.PI / 2; hub.position.set(x + sx * 0.008, hy, hz); g.add(hub);
    const cap = R.drum(0.036, 0.016, M.steel, 12, 0.005); cap.rotation.z = -sx * Math.PI / 2; cap.position.set(x + sx * 0.036, hy, hz); g.add(cap);
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * Math.PI * 2; g.add(R.onFace(R.bolt(0.0055), [x + sx * 0.039, hy + Math.sin(a) * 0.047, hz + Math.cos(a) * 0.047], [sx, 0, 0])); }
    g.add(R.onFace(R.strip(0.04, 0.009, 'orange', { vertical: true }), [x + sx * 0.0145, yb + 0.045, hz + 0.05], [sx, 0, 0]));
  }
  return g;
}

// ---------------------------------------------------------------- heads

function plain() {
  const head = K.group(yoke());
  const P = pod({ w: 0.4, h: 0.29, d: 0.46, z: -0.06, y0: 0.075, hood: 0.05 });
  head.add(P.g);
  head.add(cradle(P.W / 2 - 0.005, 0.15, -0.1, { blockH: 0.03 }));
  // six big missiles in two rows of three
  const rt = 0.05, xs = [-0.126, 0, 0.126], ys = [0.155, 0.28];
  const zn = 0.5, zp = 0.64, muzzles = [], barrels = [];
  for (const y of ys) for (const x of xs) {
    head.add(socket(rt, P.zf, x, y));
    head.add(missile(rt - 0.004, P.zf - 0.02, zn, zp, x, y, { bands: [0.45, 0.62] }));
    muzzles.push(R.muzzle(head, x, y, zp));
    barrels.push({ x, y, z0: P.zf + 0.06, z1: zn - 0.01, r: rt - 0.004 });
  }
  // feed cables from the rear box up into the cradle hubs
  for (const sx of [-1, 1]) head.add(cable([[sx * 0.12, 0.1, P.zb - 0.02], [sx * 0.2, 0.07, P.zb + 0.04], [sx * (P.W / 2 + 0.01), 0.08, -0.16]], 0.009, 2));
  const hp = R.hardPoints({
    top: [[-0.085, P.yt + 0.04, -0.17], [0.085, P.yt + 0.04, -0.17]], roofY: P.yt + 0.04,
    sides: [{ p: [-(P.W / 2 + 0.005), 0.2, 0.05], n: [-1, 0, 0] }, { p: [P.W / 2 + 0.005, 0.2, 0.05], n: [1, 0, 0] }],
    barrels,
    back: [0, 0.2, P.zb - 0.03],
  });
  return { head, muzzles, hp };
}

/** One honeycomb launch face of cols x rows hexagonal cells (pointy top) at z, centred on (cx, cy). */
function honeycomb(cols, rows, rc, z, cx, cy, len = 0) {
  const M = R.mats();
  const g = K.group();
  const px = rc * Math.sqrt(3), py = rc * 1.5, cells = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = cx + (i - (cols - 1) / 2 + (j % 2 ? 0.25 : -0.25)) * px, y = cy + ((rows - 1) / 2 - j) * py;
    const cell = R.drum(rc * 0.97, len + 0.03, (i + j) % 3 ? M.plate2 : M.plate, 6, 0.004);
    cell.rotation.set(Math.PI / 2, 0, 0); cell.position.set(x, y, z - 0.03);
    // pointy top: the drum's flat side faces +Z before the tilt; after rotateX it faces -y, so a pointy top needs no roll
    g.add(cell);
    const zf = z + len;
    g.add(R.zTube(rc * 0.66, zf - 0.04, zf + 0.002, M.black, x, y, 14));
    g.add(R.zRing(rc * 0.76, 0.01, zf - 0.008, M.steelLight, x, y, 14, 0.002));
    const tip = K.lathe([[0, 0], [rc * 0.5, 0], [rc * 0.46, 0.012], [rc * 0.25, 0.024], [0, 0.03]], R.lit(0xff7414, 0.9), 10);
    tip.geometry.rotateX(Math.PI / 2); tip.position.set(x, y, zf - 0.024);
    tip.userData.noShadow = true;
    g.add(tip);
    cells.push([x, y]);
  }
  return { g, cells, w: (cols + 0.5) * px, h: (rows - 1) * py + rc * 2 };
}

function swarm() {
  const M = R.mats();
  const head = K.group(yoke());
  const muzzles = [], barrels = [];
  const y0 = 0.1, h = 0.25, d = 0.42, z = 0.0, gap = 0.045;
  const rc = 0.026, cols = 5, rows = 4, len = 0.2;
  const faceW = (cols + 0.5) * rc * Math.sqrt(3);
  const w = faceW + 0.035;
  // both pods are raised on the trunnion axle at (ay, az), elevated by `tilt` (nose up)
  const ay = 0.19, az = -0.06, tilt = 0.13;
  const lift = K.group(); lift.position.set(0, ay, az); lift.rotation.x = -tilt;
  const inner = K.group(); inner.position.set(0, -ay, -az); lift.add(inner);
  head.add(lift);
  const tf = (p) => { const v = new THREE.Vector3(...p); inner.updateMatrix(); lift.updateMatrix(); v.applyMatrix4(inner.matrix).applyMatrix4(lift.matrix); return [v.x, v.y, v.z]; };
  let W = 0, P = null;
  for (const sx of [-1, 1]) {
    P = pod({ w, h, d, z, y0, cheek: 0.04, hood: 0.03, exhaust: true });
    const cx = sx * (gap + w / 2 + 0.04);
    P.g.position.x = cx;
    inner.add(P.g);
    const cy = y0 + h / 2 + 0.002;
    const H = honeycomb(cols, rows, rc, P.zf + 0.006, cx, cy, len);
    inner.add(H.g);
    // a dark collar frame around the protruding tube bundle
    inner.add(R.cbox(faceW + 0.03, H.h + 0.03, 0.03, M.dark, { c: 0.02, b: 0.006 }, cx, cy - (H.h + 0.03) / 2, P.zf + 0.03));
    // a bolted strap band around the bundle near its mouth
    { const bw = faceW + 0.026, bh = H.h + 0.022, bz = P.zf + len * 0.62;
      for (const sy of [-1, 1]) inner.add(R.cbox(bw, 0.014, 0.03, M.dark, { c: 0.004, b: 0.003 }, cx, cy + sy * bh / 2 - 0.007, bz));
      for (const s2 of [-1, 1]) {
        inner.add(R.cbox(0.014, bh, 0.03, M.dark, { c: 0.004, b: 0.003 }, cx + s2 * bw / 2, cy - bh / 2, bz));
        inner.add(R.onFace(R.strip(0.05, 0.009, 'orange', { vertical: true }), [cx + s2 * (bw / 2 + 0.008), cy, bz], [s2, 0, 0]));
      }
      inner.add(R.bolts([cx - bw * 0.3, cy + bh / 2 + 0.001, bz], [cx + bw * 0.3, cy + bh / 2 + 0.001, bz], 3, [0, 1, 0], 0.005)); }
    muzzles.push(R.muzzle(inner, cx, cy, P.zf + len + 0.01));
    const c = tf([cx, cy, 0]);
    barrels.push({ x: c[0], y: tf([cx, cy, P.zf])[1], z0: P.zf - 0.1, z1: P.zf + len, r: Math.hypot(faceW, H.h) / 2 + 0.012, cluster: true });
    // exhaust deflector under the rear grille
    inner.add(K.at(R.slab([[P.zb - 0.06, y0 + 0.01], [P.zb, y0 + 0.01], [P.zb, y0 + 0.07], [P.zb - 0.03, y0 + 0.07]], w * 0.7, M.plateDark, 0.006), cx, 0, 0));
    W = Math.abs(cx) + P.W / 2;
  }
  // central spine between the pods: armoured block with a cyan sensor slit and vents
  inner.add(R.cbox(gap * 2 + 0.03, 0.2, 0.36, M.plate2, { c: 0.02, b: 0.01 }, 0, 0.1, -0.03));
  inner.add(R.cbox(gap * 2 - 0.005, 0.03, 0.3, M.plate, { c: 0.012, b: 0.006, taper: 0.15 }, 0, 0.3, -0.04));
  inner.add(R.onFace(R.strip(0.05, 0.016, 'cyan'), [0, 0.24, 0.151], [0, 0, 1]));
  inner.add(R.onFace(R.vents(0.06, 0.07, 3), [0, 0.18, 0.151], [0, 0, 1]));
  inner.add(R.onFace(R.strip(0.16, 0.012, 'orange', { vertical: true }), [0, 0.332, -0.04], [0, 1, 0]));
  inner.add(cable([[-0.04, 0.28, -0.2], [-0.08, 0.34, -0.22], [-(gap + 0.1), P.yt + 0.03, P.zb + 0.05]], 0.009, 2));
  inner.add(cable([[0.04, 0.28, -0.2], [0.08, 0.34, -0.22], [gap + 0.1, P.yt + 0.03, P.zb + 0.05]], 0.009, 2));
  // cross axle and the cradle on the yoke
  head.add(K.rod([-W + 0.02, ay, az], [W - 0.02, ay, az], 0.03, M.steel, 12));
  head.add(cradle(W - 0.03, ay, az, { blockW: 0.26, blockD: 0.28, blockH: 0.04 }));
  // elevation rams from the block to the front of each pod
  for (const sx of [-1, 1]) {
    const a = [sx * 0.1, 0.075, 0.06], b = tf([sx * 0.1, y0 + 0.004, 0.17]);
    const m = a.map((v, i) => v + (b[i] - v) * 0.5);
    head.add(K.rod(a, m, 0.016, M.dark, 10), K.rod(m, b, 0.009, M.steelLight, 8));
  }
  const xt = gap + w / 2 + 0.04;
  const hp = R.hardPoints({
    top: [tf([-xt, P.yt + 0.04, -0.15]), tf([xt, P.yt + 0.04, -0.15])], roofY: tf([0, P.yt + 0.04, -0.15])[1],
    sides: [{ p: tf([-(W + 0.005), 0.2, 0.06]), n: [-1, 0, 0] }, { p: tf([W + 0.005, 0.2, 0.06]), n: [1, 0, 0] }],
    barrels,
    back: tf([0, 0.24, P.zb - 0.03]),
  });
  return { head, muzzles, hp };
}

/** A cradle clamp around a z-axis body of radius r at z: a bolted band with side jaws down to a rail bed at yb. */
function clamp(r, z, y, yb, l = 0.04) {
  const M = R.mats();
  const g = K.group();
  g.add(R.zRing(r + 0.014, l, z - l / 2, M.dark, 0, y, 24, 0.006));
  g.add(R.zRing(r + 0.018, 0.01, z - 0.005, M.steelLight, 0, y, 24, 0.003));
  for (const sx of [-1, 1]) {
    g.add(R.cbox(0.03, y - yb + 0.02, l + 0.016, M.plate2, { c: 0.008, b: 0.005 }, sx * (r + 0.01), yb, z));
    g.add(R.bolts([sx * (r + 0.026), y - 0.02, z - l * 0.3], [sx * (r + 0.026), y - 0.02, z + l * 0.3], 2, [sx, 0, 0], 0.005));
  }
  g.add(R.cbox(0.05, 0.022, l + 0.01, M.plate2, { c: 0.008, b: 0.004 }, 0, y + r + 0.006, z));
  g.add(R.onFace(R.bolt(0.006), [0, y + r + 0.03, z], [0, 1, 0]));
  return g;
}

function cruise() {
  const M = R.mats();
  const head = K.group(yoke());
  const my = 0.235, r = 0.088, zt = -0.27, zn = 0.43, zp = 0.68;
  // mount: block on the yoke, raised rail bed, two steel rails
  head.add(R.cbox(0.26, 0.04, 0.3, M.dark, { c: 0.02, b: 0.008 }, 0, 0.05, -0.06));
  const yb = 0.09, ybt = 0.125;
  head.add(R.cbox(0.17, ybt - yb, 0.72, M.plateDark, { c: 0.016, b: 0.008 }, 0, yb, 0.0));
  for (const sx of [-1, 1]) {
    head.add(R.cbox(0.022, 0.026, 0.76, M.steel, { c: 0.005, b: 0.003 }, sx * 0.042, ybt - 0.004, 0.01));
    head.add(R.onFace(R.strip(0.5, 0.009, 'orange'), [sx * 0.086, yb + 0.018, 0.02], [sx, 0, 0], sx < 0 ? Math.PI : 0));
    head.add(R.bolts([sx * 0.086, yb + 0.006, -0.3], [sx * 0.086, yb + 0.006, 0.3], 6, [sx, 0, 0], 0.005));
  }
  // rail front: a chamfered end stop
  head.add(R.cbox(0.17, 0.05, 0.04, M.plate2, { c: 0.014, b: 0.008 }, 0, yb - 0.005, 0.37));
  // elevation rams from the mount block to the front of the rail bed
  for (const sx of [-1, 1]) {
    const a = [sx * 0.07, 0.07, 0.08], b = [sx * 0.07, yb - 0.004, 0.3];
    const m = a.map((v, i) => v + (b[i] - v) * 0.55);
    head.add(K.rod(a, m, 0.014, M.dark, 10), K.rod(m, b, 0.008, M.steelLight, 8));
  }
  // side armour boxes on the mount (guidance and fuel feed), the roof spots of this head
  const bx = 0.2, bz = -0.07, by1 = 0.215;
  for (const sx of [-1, 1]) {
    const x = sx * bx;
    head.add(R.cbox(0.12, by1 - 0.05, 0.2, M.plate2, { c: 0.02, b: 0.01 }, x, 0.05, bz));
    head.add(R.cbox(0.13, 0.025, 0.21, M.dark, { c: 0.008 }, x, by1 - 0.025, bz));
    head.add(R.cbox(0.09, 0.012, 0.15, M.plate, { c: 0.008, b: 0.004 }, x, by1, bz));
    head.add(R.onFace(R.strip(0.13, 0.016, 'orange'), [x + sx * 0.061, 0.15, bz], [sx, 0, 0]));
    head.add(R.onFace(R.vents(0.12, 0.04, 3, { slotLit: 'cyan' }), [x + sx * 0.061, 0.11, bz], [sx, 0, 0]));
    head.add(R.bolts([x + sx * 0.061, 0.07, bz - 0.08], [x + sx * 0.061, 0.07, bz + 0.08], 4, [sx, 0, 0], 0.005));
    head.add(R.onFace(R.strip(0.05, 0.012, 'cyan'), [x, 0.16, bz + 0.101], [0, 0, 1]));
    head.add(R.cbox(0.06, 0.04, 0.06, M.dark, { c: 0.01 }, sx * 0.115, 0.07, bz));
  }
  // the missile: segmented body, orange band, cyan guidance ring, X fins and canards, huge warhead
  head.add(missile(r, zt, zn, zp, 0, my, { tail: true, bands: [0.2, 0.5, 0.78], fins: [4, 0.1, 0.17], canards: [4, 0.035, 0.06], cyan: true }));
  head.add(R.zTube(r * 1.004, zt + 0.12, zt + 0.32, M.plate2, 0, my, 20));            // fuel section armour sleeve
  { const b = R.zRing(r + 0.002, 0.02, zt + 0.42, R.lit('orange', 2.6), 0, my, 24, 0.003); b.userData.noShadow = true; head.add(b); }
  for (const z of [zt + 0.06, 0.08, zn - 0.08]) head.add(clamp(r, z, my, ybt));
  // blast shield behind the tail: a tall sloped plate on two struts, a hot deflector facing the nozzle
  const sz = zt - 0.075;
  head.add(K.at(R.slab([[sz + 0.035, 0.05], [sz + 0.07, 0.05], [sz + 0.005, 0.44], [sz - 0.03, 0.44]], 0.4, M.plate2, 0.012), 0, 0, 0));
  head.add(K.at(R.slab([[sz + 0.005, 0.11], [sz + 0.03, 0.11], [sz - 0.013, 0.4], [sz - 0.038, 0.4]], 0.34, M.plateDark, 0.008), 0, 0, 0));
  {
    const v = R.vents(0.16, 0.12, 5, { slotLit: 'orange', frameMat: M.dark }); R.onFace(v, [0, my + 0.07, sz + 0.042], [0, 0.17, 1]); head.add(v);
    for (const sx of [-1, 1]) {
      // stepped armour ribs on the front face, framing the deflector
      head.add(K.at(R.slab([[sz + 0.06, 0.06], [sz + 0.09, 0.06], [sz + 0.03, 0.43], [sz + 0.0, 0.43]], 0.05, M.plate, 0.01), sx * 0.165, 0, 0));
      head.add(R.onFace(R.strip(0.16, 0.011, 'orange', { vertical: true }), [sx * 0.165, 0.27, sz + 0.064], [0, 0.16, 1]));
      head.add(R.onFace(R.strip(0.22, 0.014, 'cyan', { vertical: true }), [sx * 0.15, 0.26, sz - 0.022], [0, 0.17, -1]));
      head.add(K.rod([sx * 0.12, 0.07, -0.16], [sx * 0.15, 0.33, sz + 0.0], 0.013, M.dark, 8));
      head.add(R.bolts([sx * 0.118, 0.1, sz + 0.05], [sx * 0.118, 0.4, sz + 0.006], 5, [0, 0.17, 1], 0.0055));
    }
    head.add(R.onFace(R.strip(0.18, 0.016, 'orange'), [0, 0.42, sz - 0.03], [0, 0.17, -1]));
    head.add(R.onFace(R.vents(0.16, 0.06, 4), [0, 0.32, sz - 0.022], [0, 0.17, -1]));
  }
  head.add(cable([[-0.15, 0.2, -0.17], [-0.1, 0.24, -0.2], [-0.06, my + r * 0.7, -0.12]], 0.009, 1));
  head.add(cable([[0.15, 0.2, -0.17], [0.1, 0.24, -0.2], [0.06, my + r * 0.7, -0.12]], 0.009, 1));
  const muzzles = [R.muzzle(head, 0, my, zp)];
  const hp = R.hardPoints({
    top: [[-bx, by1 + 0.012, bz - 0.01], [bx, by1 + 0.012, bz - 0.01]], roofY: by1 + 0.012,
    sides: [{ p: [-(bx + 0.065), 0.16, bz + 0.03], n: [-1, 0, 0] }, { p: [bx + 0.065, 0.16, bz + 0.03], n: [1, 0, 0] }],
    barrels: [{ x: 0, y: my, z0: 0.14, z1: zn - 0.03, r }],
    back: [0, 0.25, sz - 0.04],
  });
  return { head, muzzles, hp };
}

/** Radar: a mast with a tilted phased-array panel (cyan cells in a dark frame) and two whip antennas. */
function radar(x, y, z) {
  const M = R.mats();
  const g = K.group();
  g.add(R.cbox(0.07, 0.03, 0.07, M.dark, { c: 0.012, b: 0.006 }, x, y, z));
  g.add(K.cyl(0.016, 0.02, 0.09, M.steel, 10, x, y + 0.03, z));
  g.add(R.cbox(0.05, 0.02, 0.05, M.plate2, { c: 0.008 }, x, y + 0.11, z));
  const p = K.group();
  p.add(R.cbox(0.24, 0.12, 0.024, M.plate2, { c: 0.02, b: 0.006 }, 0, -0.06, 0));
  p.add(R.cbox(0.22, 0.1, 0.01, M.black, { c: 0.016, b: 0.003 }, 0, -0.05, 0.012));
  for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) {
    const c = R.cbox(0.026, 0.022, 0.006, R.lit('cyan', 2.4), { c: 0.004, b: 0.0015 }, (i - 2.5) * 0.034, -0.011 - 0.03 + (1 - j) * 0.03, 0.017);
    c.userData.noShadow = true; p.add(c);
  }
  p.add(R.cbox(0.2, 0.1, 0.02, M.dark, { c: 0.016, b: 0.005 }, 0, -0.05, -0.02));
  p.add(R.onFace(R.strip(0.12, 0.01, 'orange'), [0, 0.0, -0.031], [0, 0, -1]));
  p.rotation.x = -0.35;
  p.position.set(x, y + 0.175, z + 0.01);
  g.add(p);
  for (const sx of [-1, 1]) {
    g.add(K.rod([x + sx * 0.03, y + 0.03, z - 0.03], [x + sx * 0.05, y + 0.21, z - 0.05], 0.004, M.steelLight, 6));
    const t = K.sphere(0.008, R.lit('orange', 3), x + sx * 0.05, y + 0.21, z - 0.05, 8); t.userData.noShadow = true; g.add(t);
  }
  return g;
}

function seeker() {
  const M = R.mats();
  const head = K.group(yoke());
  // sensor head: an armoured box with an octagonal lens housing on the front
  const P = pod({ w: 0.22, h: 0.25, d: 0.42, z: -0.04, y0: 0.075, cheek: 0.035, hood: 0.02 });
  head.add(P.g);
  const ly = 0.2, lz = P.zf + 0.02;
  { const d = R.drum(0.105, 0.05, M.plate2, 8, 0.012); d.rotation.set(Math.PI / 2, 0, Math.PI / 8); d.position.set(0, ly, lz - 0.02); head.add(d); }
  head.add(R.zRing(0.088, 0.04, lz + 0.02, M.dark, 0, ly, 24, 0.008));
  head.add(R.zRing(0.072, 0.016, lz + 0.055, M.steelLight, 0, ly, 24, 0.004));
  { const lens = R.zTube(0.064, lz + 0.03, lz + 0.062, R.lit('cyan', 3.4), 0, ly, 24); lens.userData.noShadow = true; head.add(lens); }
  head.add(R.zTube(0.03, lz + 0.062, lz + 0.066, M.glass, 0, ly, 16));
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2; head.add(R.onFace(R.bolt(0.006), [Math.cos(a) * 0.094, ly + Math.sin(a) * 0.094, lz + 0.031], [0, 0, 1])); }
  // radar array on the roof, toward the front
  head.add(radar(0, P.yt + 0.06, 0.02));
  // four sleek missiles on side rails: a rail rack on each side of the sensor head
  const rt = 0.034, zt = -0.17, zn = 0.4, zp = 0.56, muzzles = [], barrels = [];
  const xr = P.W / 2 + 0.06, rowsY = [0.15, 0.275];
  for (const sx of [-1, 1]) {
    const x = sx * xr;
    // rack: a vertical armour plate against the head and a rail arm under each missile
    head.add(R.cbox(0.03, 0.27, 0.3, M.plate2, { c: 0.012, b: 0.008 }, sx * (P.W / 2 + 0.005), 0.07, -0.02));
    head.add(R.onFace(R.strip(0.2, 0.012, 'orange', { vertical: true }), [sx * (P.W / 2 + 0.021), 0.2, 0.1], [sx, 0, 0]));
    for (const y of rowsY) {
      head.add(R.cbox(0.05, 0.024, 0.46, M.plateDark, { c: 0.008, b: 0.005 }, x, y - rt - 0.026, 0.02));
      head.add(R.cbox(0.06, 0.02, 0.07, M.dark, { c: 0.006 }, sx * (P.W / 2 + 0.035), y - rt - 0.026, -0.02));
      for (const z of [-0.1, 0.12]) {
        head.add(R.zRing(rt + 0.008, 0.026, z, M.dark, x, y, 18, 0.005));
        head.add(R.cbox(0.014, 0.03, 0.026, M.plate2, { c: 0.004 }, x, y - rt - 0.012, z + 0.013));
      }
      head.add(missile(rt, zt, zn, zp, x, y, { tail: true, cyan: true, bands: [0.55], fins: [4, 0.03, 0.07], canards: [4, 0.018, 0.04] }));
      muzzles.push(R.muzzle(head, x, y, zp));
      barrels.push({ x, y, z0: 0.16, z1: zn - 0.04, r: rt });
    }
  }
  // cables from the rear box to the racks
  for (const sx of [-1, 1]) head.add(cable([[sx * 0.06, 0.13, P.zb - 0.02], [sx * 0.15, 0.1, P.zb + 0.02], [sx * (P.W / 2 + 0.02), 0.12, -0.15]], 0.009, 2));
  const hp = R.hardPoints({
    top: [[-0.07, P.yt + 0.04, -0.16], [0.07, P.yt + 0.04, -0.16]], roofY: P.yt + 0.04,
    sides: [{ p: [-(xr + 0.05), 0.2, -0.05], n: [-1, 0, 0] }, { p: [xr + 0.05, 0.2, -0.05], n: [1, 0, 0] }],
    barrels,
    back: [0, 0.2, P.zb - 0.03],
  });
  return { head, muzzles, hp };
}

/** The Missile Launcher's heads: plain and its three specializations by PATHS id (src/rpg/contract.ts). */
export const HEADS = {
  plain: { name: 'Missile Launcher', build: plain },
  swarm: { name: 'Swarm Launcher', build: swarm },
  cruise: { name: 'Cruise Missile', build: cruise },
  seeker: { name: 'Seeker Battery', build: seeker },
};
