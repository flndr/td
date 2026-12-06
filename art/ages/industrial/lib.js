// Industrial Age helpers: the age's material palette and a few builders shared by towers, units and
// the board (riveted plates, flanged pipes, spoked iron wheels, brick piers). Built from kit functions only.
import * as K from '../../kit/index.js';
const { THREE, ROLE, ROLE_PAINT } = K;

// ---- materials (cast iron, brass, rivets, brick, copper, glass; role colour as enamel paint) ----
export const M = {
  iron: () => K.iron(0x3a3734, { c2: 0x6e3a1c }),
  ironD: () => K.iron(0x2a2826, { c2: 0x5a301a }),
  brass: () => K.brass(),
  copper: () => K.copper(),
  brick: (c = 0x7e4330) => K.brick(c, { size: 0.06 }),
  brickD: () => K.brick(0x5e3426, { size: 0.06, grime: 0.7 }),
  setts: (c = 0x67635c) => K.masonry(c, { size: 0.09, grime: 0.6 }),
  stone: (c = 0x8a8478) => K.masonry(c, { size: 0.14 }),
  timber: (c = 0x5d4129) => K.wood(c, { axis: 'y' }),
  planks: (c = 0x6a4c30, axis = 'x') => K.planks(c, { axis, size: 0.05 }),
  /** Role-colour enamel paint for large areas (muted) and small bright trim. */
  enamel: (role, panels = 0.08) => K.paint(ROLE_PAINT[role], { panels, rough: 0.55 }),
  trim: (role) => K.paint(ROLE[role], { panels: 0, rough: 0.5 }),
  black: () => K.paint(0x24211f, { panels: 0, rough: 0.6 }),
  coal: () => K.stone(0x1f1d1c, { c2: 0x2b2826, rough: 0.8 }),
};

/** Industrial tower foundation: an octagonal pad of dark granite setts with the role stripe and iron bolts. */
export function pad(role, o = {}) {
  return K.foundation(role, { mat: M.setts(o.color ?? 0x625e57), ...o });
}

/** Rivet row on a face (shorthand for detail.rivets with brass or iron heads). */
export function rivetRow(a, b, n, mat, r = 0.008, normal = '+z') { return K.rivets(a, b, n, mat, r, normal); }

/** Iron-rimmed spoked wheel (gun carriages, carts): wooden spokes, iron tyre, brass hub cap. Axle along x. */
export function ironWheel(r, w, o = {}) {
  const g = K.spokedWheel(r, w, o.rim ?? M.ironD(), o.spokes ?? M.timber(0x4f3722), o.n ?? 10);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.2, r * 0.2, w * 1.6, 10), o.hub ?? M.brass());
  cap.rotation.z = Math.PI / 2; g.add(cap);
  return g;
}

/** Flanged pipe between points (a run of rod segments with flange rings at the joints). */
export function pipe(points, r, mat, flangeMat = mat) {
  const g = K.group();
  for (let i = 0; i < points.length - 1; i++) g.add(K.rod(points[i], points[i + 1], r, mat, 10));
  for (const p of points) g.add(K.at(K.sphere(r * 1.35, flangeMat, 0, 0, 0, 10), ...p));
  return g;
}

/** A chimney: square brick stack with an iron cap band, standing on y = 0. */
export function chimney(w, h, mat = M.brick(), cap = M.ironD()) {
  const g = K.group(K.box(w, h, w, mat, 0.01));
  g.add(K.box(w * 1.18, 0.04, w * 1.18, cap, 0.008, 0, h - 0.02, 0));
  g.add(K.box(w * 0.8, 0.01, w * 0.8, K.surface('plain', 0x0c0b0a, { rough: 1, grime: 0 }), 0.002, 0, h + 0.016, 0));
  return g;
}

/** Puff of smoke (soft grey lumpy spheres) for idle loops. */
export function smokePuff(r, shade = 0x8d8a86, seed = 1) {
  const geo = K.lumpy(new THREE.IcosahedronGeometry(r, 2), r * 0.25, 9 / r * 0.1, seed);
  return new THREE.Mesh(geo, K.surface('plain', shade, { rough: 1, grime: 0, edge: 0.1, wear: 0 }));
}

/** Gear wheel standing upright (axle along z): toothed rim, spokes, hub. */
export function gear(R, t, teeth, mat, hubMat = mat) {
  const g = K.group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R * 0.84, R * 0.11, 8, 32), mat); g.add(ring);
  for (let i = 0; i < teeth; i++) {
    const p = K.group(K.box(R * 0.24, R * 0.22, t, mat, 0.004, 0, R * 0.86, 0));
    p.rotation.z = i / teeth * Math.PI * 2;
    g.add(p);
  }
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; g.add(K.rod([0, 0, 0], [Math.cos(a) * R * 0.8, Math.sin(a) * R * 0.8, 0], R * 0.07, mat, 6)); }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.2, R * 0.2, t * 1.4, 12), hubMat); hub.rotation.x = Math.PI / 2; g.add(hub);
  ring.scale.z = t / (R * 0.22);
  return g;
}
