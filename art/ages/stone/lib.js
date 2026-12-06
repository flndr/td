// Stone Age helpers built only from kit functions (candidates for the kit: see the age report).
import * as K from '../../kit/index.js';
const { THREE } = K;

// ---- age materials ----
export const rockMat = (c = 0x7a7062, o = {}) => K.stone(c, { c2: 0x5d6636, ...o });
export const hideMat = (c = 0x8a6a48, o = {}) => K.hide(c, o);
export const woodMat = (c = 0x6b4a2e, o = {}) => K.wood(c, o);
export const boneMat = () => K.bone(0xd8cdb0);
export const ropeMat = () => K.rope(0x9a8156);

/** Stone Age tower pad: a low round slab of rough stone with the role stripe, no bolts. */
export function pad(role, o = {}) {
  return K.foundation(role, { mat: rockMat(0x625a4e, { grime: 0.5 }), shape: 'round', bolts: false, ...o });
}

/** Lumpy natural stone of radius r (tiles) squashed by flat, sitting on y = 0. */
export function stoneLump(seed, r, flat = 0.7, mat) {
  const geo = K.lumpy(new THREE.IcosahedronGeometry(r, 2), r * 0.3, 1.4 / r, seed, flat);
  const m = new THREE.Mesh(geo, mat ?? rockMat([0x7d7262, 0x6e6456, 0x857a68, 0x645c50][seed % 4]));
  m.position.y = r * flat * 0.75;
  return m;
}

/** A ring of n rough stones of about `size` radius around radius R (y = base). */
export function stoneRing(R, n, size, seed = 1, y = 0, mat) {
  const r = K.rng(seed), g = K.group();
  for (let i = 0; i < n; i++) {
    const a = (i + r() * 0.3) / n * Math.PI * 2;
    const s = size * (0.8 + r() * 0.45);
    const m = stoneLump(seed * 13 + i, s, 0.55 + r() * 0.2, mat);
    m.position.x = Math.cos(a) * R; m.position.z = Math.sin(a) * R; m.position.y += y; m.rotation.y = r() * 6;
    g.add(m);
  }
  return g;
}

/** A heap of round stones (ammunition): base radius R, n stones of radius s, stacked. */
export function stonePile(seed, R, n, s, mat) {
  const r = K.rng(seed), g = K.group();
  let layer = 0, placed = 0;
  while (placed < n) {
    const rr = R * (1 - layer * 0.45), cnt = Math.max(1, Math.round(n * (layer === 0 ? 0.55 : 0.3)));
    for (let i = 0; i < cnt && placed < n; i++, placed++) {
      const a = i / cnt * Math.PI * 2 + layer + r() * 0.4, d = cnt === 1 ? 0 : rr * (0.4 + r() * 0.5);
      const m = stoneLump(seed + placed * 7, s * (0.8 + r() * 0.4), 0.8, mat);
      m.position.set(Math.cos(a) * d, m.position.y + layer * s * 1.2, Math.sin(a) * d);
      g.add(m);
    }
    layer++;
  }
  return g;
}

/** A feather: a flattened leaf shape from its quill (origin) along +Y, tilted by the caller. */
export function feather(len, mat, w = 0.3) {
  const g = K.group();
  const v = K.sphere(1, mat, 0, len / 2, 0, 10); v.scale.set(len * w * 0.5, len / 2, len * 0.07); g.add(v);
  return g;
}

/** A fan of feathers standing up from a headband (headdress). n feathers over an arc, length len. */
export function featherFan(n, len, mats, spread = 1.6, back = -0.25) {
  const g = K.group();
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0 : i / (n - 1) - 0.5;
    const f = feather(len * (1 - Math.abs(u) * 0.35), mats[i % mats.length]);
    f.rotation.set(back, 0, -u * spread);
    g.add(f);
  }
  return g;
}

/** Bone: a shaft with knobbed ends between a and b ([x, y, z]). */
export function boneRod(a, b, r, mat) {
  const g = K.group(K.rod(a, b, r, mat, 8));
  for (const p of [a, b]) for (const s of [-1, 1]) g.add(K.sphere(r * 1.25, mat, p[0] + s * r * 0.8, p[1], p[2], 8));
  return g;
}

/** A curved rib bone sticking out of the ground at (x, z), leaning toward angle a. */
export function rib(x, z, a, h, mat, r = 0.012) {
  const dx = Math.cos(a), dz = Math.sin(a);
  return K.taper([[x, -0.01, z], [x + dx * h * 0.25, h * 0.6, z + dz * h * 0.25], [x + dx * h * 0.6, h * 0.95, z + dz * h * 0.6]], r, r * 0.45, mat, 12, 6);
}

/** Club: a wooden haft with a knobbed head (head stones lashed on), along +Y from the grip. */
export function club(len, headR, wood, stoneM, rope) {
  const g = K.group();
  g.add(K.cyl(headR * 0.32, headR * 0.26, len, wood, 8, 0, -len * 0.15, 0));
  const hd = K.sphere(headR, wood, 0, len * 0.85, 0, 10); hd.scale.set(1, 1.35, 1); g.add(hd);
  if (stoneM) for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; g.add(K.sphere(headR * 0.5, stoneM, Math.cos(a) * headR * 0.85, len * 0.88, Math.sin(a) * headR * 0.85, 8)); }
  if (rope) g.add(K.cyl(headR * 0.36, headR * 0.36, headR * 0.5, rope, 8, 0, len * 0.55, 0));
  return g;
}

/** Spear along +Y from the grip: shaft and a knapped stone point. */
export function spear(len, wood, point, back = 0.25) {
  const g = K.group();
  g.add(K.cyl(0.008, 0.009, len, wood, 6, 0, -len * back, 0));
  const p = K.cyl(0.0, 0.017, 0.06, point, 4, 0, len * (1 - back), 0); p.scale.z = 0.45; g.add(p);
  return g;
}
