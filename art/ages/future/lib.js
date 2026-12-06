// Future Age helpers: the age's material set and a few shared shapes. Built only from kit functions.
// Look: daylight, physical models. White ceramic shells, graphite, glass, a little iridescent alien
// alloy and crystal; role colour as lit lenses, bands and trim. Never glowing line art.
import * as K from '../../kit/index.js';
const { THREE, ROLE, ROLE_PAINT } = K;

/** White ceramic composite shell (large parts: panel seams). Kept under ~80% brightness. */
export const white = (o = {}) => K.shell(0xb9bec1, { grime: 0.3, ...o });
/** The same shell without panel seams, for small parts. */
export const whiteP = (o = {}) => K.surface('plain', 0xb9bec1, { rough: 0.34, physical: true, clearcoat: 0.35, grime: 0.22, edge: 1.3, wear: 0, ...o });
/** Warm off-white for a second shade on big shells. */
export const ivory = (o = {}) => K.shell(0xa8a498, { grime: 0.3, ...o });
/** Graphite: dark composite. */
export const graph = (o = {}) => K.graphite(0x2e3237, o);
export const graphP = (o = {}) => K.surface('plain', 0x2e3237, { rough: 0.5, metal: 0.3, grime: 0.2, edge: 1.1, wear: 0, ...o });
/** Mid grey composite (pads, plinths). */
export const slate = (o = {}) => K.surface('panels', 0x575c61, { rough: 0.66, metal: 0.1, grime: 0.45, size: 0.12, edge: 1, wear: 0.1, ...o });
/** Iridescent alien alloy: violet steel with a teal sheen in its patina. Use sparingly. */
export const alloy = (o = {}) => K.surface('bronze', 0x5f5a86, { rough: 0.3, metal: 1, grime: 0.12, c2: 0x3c8c8a, edge: 1.4, wear: 0, ...o });
/** Bright machined steel for small fittings. */
export const chrome = () => K.steel(0x9aa1a8, { rough: 0.3 });
/** Dark glass. */
export const dglass = (c = 0x22303a) => K.glass(c);
/** Lit lens / light strip in the role colour (small parts only). */
export const lit = (role, i = 2.2) => K.glow(ROLE[role], i);
/** Muted role paint (bands, large trim). */
export const rolePaint = (role, o = {}) => K.paint(ROLE_PAINT[role], { panels: 0, rough: 0.5, ...o });
/** Crystal of the age (architecture, storm shards, uplink). */
export const crys = (c, glowC, gi = 0.5) => K.crystal(c, { glow: glowC ?? 0x000000, glowIntensity: gi });

/** The Future foundation: a mid-grey ceramic pad, round or octagonal, role stripe, no bolts. */
export function pad(role, o = {}) {
  const g = K.foundation(role, { mat: slate(), bolts: false, shape: o.shape ?? 'round', r: o.r ?? 0.42, h: o.h ?? 0.05 });
  // a thin graphite lip so the pad reads as a manufactured part
  const r = o.r ?? 0.42;
  const lip = K.torus(r - 0.004, 0.012, graphP(), o.shape === 'oct' ? 8 : 40);
  if (o.shape === 'oct') lip.rotation.y = Math.PI / 8;
  lip.position.y = 0.012;
  g.add(lip);
  return g;
}

/** A lens: dark glass disc with a lit role-colour core and a rim, facing +Z, centred at origin. */
export function lens(role, r, rimMat, depth = 0.02) {
  const g = K.group();
  const rim = K.barrel(r * 1.12, depth, rimMat ?? graphP(), 24); rim.position.z = -depth; g.add(rim);
  const core = K.barrel(r, depth * 0.5 + 0.004, lit(role, 2.4), 24); core.position.z = -depth * 0.5; g.add(core);
  const hi = K.sphere(r * 0.35, K.glow(0xffffff, 1.2), 0, 0, depth * 0.05, 12); hi.scale.z = 0.25; g.add(hi);
  return g;
}

/** Hexagonal prism (canisters, panels): circumradius r, height h, bevelled. Flat side to the front. */
export function hexPrism(r, h, mat, bev = 0.01) {
  const m = K.bcyl(r, h, mat, bev, 6);
  m.rotation.y = 0;
  return m;
}

/** A crystal shard: hexagonal tapered prism with a pointed tip, standing on y = 0, leaning by (lx, lz). */
export function shard(h, r, mat, lx = 0, lz = 0, seed = 1) {
  const R = K.rng(seed);
  const pts = [[0, 0], [r * 0.9, 0], [r, h * 0.1], [r * (0.82 + R() * 0.1), h * 0.72], [r * 0.2, h * 0.97], [0, h]];
  const m = K.lathe(pts, mat, 6);
  m.rotation.set(lx, R() * 1.0, lz);
  return m;
}

/** A jagged arc (lightning) between a and b, as a few short glowing rods. */
export function arc(a, b, r, mat, seed = 1, jag = 0.04, n = 5) {
  const g = K.group(), R = K.rng(seed);
  let prev = a;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const p = i === n ? b : [a[0] + (b[0] - a[0]) * t + (R() - 0.5) * jag * 2, a[1] + (b[1] - a[1]) * t + (R() - 0.5) * jag * 2, a[2] + (b[2] - a[2]) * t + (R() - 0.5) * jag * 2];
    g.add(K.rod(prev, p, r, mat, 5));
    prev = p;
  }
  return g;
}

/** A soft opaque puff of haze (lumpy sphere). */
export function puff(r, mat, seed = 1) {
  const m = new THREE.Mesh(K.lumpy(new THREE.SphereGeometry(1, 14, 10), 0.18, 2.2, seed, 1), mat);
  m.scale.setScalar(r);
  return m;
}
