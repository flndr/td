// Medieval helpers built only from kit functions (candidates for the kit: see the age report).
// Materials of the age: dressed stone, oak, iron bands, slate, cloth. Role colour as pennants,
// painted shields and trim.
import * as K from '../../kit/index.js';
const { THREE, ROLE_PAINT } = K;

// ---- materials ----
export const STONE = 0x8a8273, STONE_D = 0x6c665b, OAK = 0x6b4a2e, OAK_D = 0x4e3520, SLATE = 0x4b5058;
export const stoneMat = (c = STONE, o = {}) => K.masonry(c, { size: 0.1, c2: 0x5f5a50, ...o });
export const rubble = (c = 0x7f786a, o = {}) => K.stone(c, { c2: 0x5d6640, ...o });
export const oak = (c = OAK, axis = 'y', o = {}) => K.wood(c, { axis, ...o });
export const plank = (c = 0x7a5a38, axis = 'x', o = {}) => K.planks(c, { axis, size: 0.05, ...o });
export const ironM = (c = 0x3d3b39) => K.iron(c, { c2: 0x6e3c1e });
export const slate = (c = SLATE) => K.surface('masonry', c, { rough: 0.8, grime: 0.35, size: 0.05, c2: 0x353a40, edge: 0.9, wear: 0.1 });
export const roleCloth = (role, o = {}) => K.cloth(ROLE_PAINT[role], { grime: 0.25, ...o });

/** Foundation for every medieval tower: round dressed-stone pad, role stripe, no bolts. */
export function pad(role, o = {}) {
  return K.foundation(role, { shape: 'round', mat: K.surface('masonry', 0x4e4943, { rough: 0.92, grime: 0.6, size: 0.09, c2: 0x3a3631, edge: 0.7, wear: 0.1 }), bolts: false, ...o });
}

/** Ring of merlons (crenellations) of radius R on top of a wall at height y. */
export function merlons(R, y, n, mat, h = 0.06, w = 0.07, d = 0.05, skip = () => false) {
  const g = K.group();
  for (let i = 0; i < n; i++) {
    if (skip(i)) continue;
    const a = (i / n) * Math.PI * 2;
    const m = K.box(w, h, d, mat, 0.008, 0, 0, 0);
    const p = K.group(m); p.position.set(Math.cos(a) * R, y, Math.sin(a) * R); p.rotation.y = -a + Math.PI / 2;
    g.add(p);
  }
  return g;
}

/** Iron band round a cylinder (radius r, at height y). */
export function band(r, y, mat, h = 0.016) { return K.cyl(r, r, h, mat, 32, 0, y, 0); }

/** Swallow-tailed pennant on a pole: pole height ph, cloth w x h, from (x, y, z). */
export function pennant(role, x, y, z, ph = 0.3, w = 0.16, h = 0.08, phase = 0, yaw = -0.5) {
  const g = K.group();
  g.add(K.cyl(0.008, 0.01, ph, oak(OAK_D), 6, x, y, z));
  g.add(K.at(K.sphere(0.014, K.gold()), x, y + ph + 0.006, z));
  const fl = K.flag(w, h, roleCloth(role), phase, 0.018);
  // swallow tail: notch the free end
  const p = fl.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w, v = p.getY(i) / (h / 2); if (u > 0.7) p.setX(i, p.getX(i) - (1 - Math.abs(v)) * w * 0.25 * ((u - 0.7) / 0.3)); }
  fl.position.set(x, y + ph - h / 2 - 0.01, z); fl.rotation.y = yaw;
  g.add(fl);
  return g;
}

/** A hanging banner (rectangle with a pointed foot) on a crossbar. Front faces +Z. */
export function banner(mat, w, h, trimMat = null) {
  const g = K.group();
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, -h * 0.82); s.lineTo(0, -h); s.lineTo(-w / 2, -h * 0.82); s.lineTo(-w / 2, 0);
  const geo = new THREE.ShapeGeometry(s);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 25) * 0.006 + p.getY(i) * -0.03);
  geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, mat));
  if (trimMat) g.add(K.box(w * 0.98, h * 0.12, 0.004, trimMat, 0.001, 0, -h * 0.35, -h * 0.35 * 0.03 + 0.003));
  return g;
}

/** Kite-ish heater shield (flat top, pointed bottom) facing +Z, with a coloured band. */
export function heater(w, h, mat, bandMat, t = 0.014) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, -h * 0.45);
  s.quadraticCurveTo(w / 2, -h * 0.85, 0, -h); s.quadraticCurveTo(-w / 2, -h * 0.85, -w / 2, -h * 0.45); s.lineTo(-w / 2, 0);
  const geo = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: 8 });
  geo.translate(0, h / 2, -t / 2);
  const g = K.group(new THREE.Mesh(geo, mat));
  if (bandMat) g.add(K.box(w * 0.94, h * 0.16, t + 0.008, bandMat, 0.002, 0, h * 0.18, 0));
  return g;
}

/** Conical roof (slate or thatch) of base radius r and height h, sitting at y. seg 8 = octagonal spire. */
export function cone(r, h, mat, seg = 16, overhang = 0.02) {
  return K.lathe([[0, 0], [r + overhang, 0], [r + overhang * 0.6, 0.02], [0.012, h], [0, h + 0.004]], mat, seg);
}

/** Pitched roof along x: width w (along x), depth d (z), height h; eaves overhang included. */
export function gable(w, d, h, mat, bev = 0.008) {
  return K.profile([[-d / 2, 0], [d / 2, 0], [0, h]], w, mat, bev);
}

/** Timber A-frame (two legs and a foot beam) in the y-z plane at x; apex at height h, feet half-spread s. */
export function aFrame(x, h, s, mat, r = 0.022) {
  const g = K.group();
  g.add(K.rod([x, 0, -s], [x, h, 0], r, mat, 6));
  g.add(K.rod([x, 0, s], [x, h, 0], r, mat, 6));
  g.add(K.rod([x, h * 0.35, -s * 0.65], [x, h * 0.35, s * 0.65], r * 0.8, mat, 6));
  return g;
}

/** Crossbow (T shape): stock along +Z, steel prod across x at the front. Returns {g, tipZ, y}. */
export function crossbow(len, span, stockMat, prodMat, stringMat, magMat = null, k = 1) {
  const g = K.group();
  g.add(K.box(0.05 * k, 0.045 * k, len, stockMat, 0.01, 0, -0.022 * k, len * 0.4));
  const yP = 0.0, zP = len * 0.85;
  // prod: two arms swept back
  for (const sx of [-1, 1]) g.add(K.taper([[0, yP, zP], [sx * span * 0.3, yP, zP - 0.01], [sx * span * 0.5, yP, zP - 0.05]], 0.018 * k, 0.01 * k, prodMat, 8, 6));
  // string
  for (const sx of [-1, 1]) g.add(K.rod([sx * span * 0.5, yP, zP - 0.05], [0, yP + 0.005, zP - len * 0.45], 0.0045 * k, stringMat, 4));
  if (magMat) g.add(K.box(0.065 * k, 0.09 * k, len * 0.45, magMat, 0.01, 0, 0.0, len * 0.42));
  return { g, tipZ: len * 0.92 };
}
