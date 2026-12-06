// Bronze Age helpers built from kit functions only (candidates for the kit: see the age report).
import * as K from '../../kit/index.js';
const { THREE } = K;

/** Dull, cool bronze: low saturation, rough, blue-green patina in the creases, so it never reads as the swarm's warm red. */
export const dullBronze = (o = {}) => K.bronze(0x857a62, { rough: 0.55, c2: 0x5a837e, grime: 0.45, ...o });
/** Brighter bronze for small accents (bosses, caps, discs). */
export const brightBronze = (o = {}) => K.bronze(0x9a8a68, { rough: 0.45, c2: 0x5f8f88, grime: 0.3, ...o });
export const timber = (o = {}) => K.wood(0x6a5236, o);
export const timberDark = (o = {}) => K.wood(0x4e3c28, o);
export const boards = (o = {}) => K.planks(0x7a6044, o);
export const fieldstone = (o = {}) => K.masonry(0x6c6458, { size: 0.09, c2: 0x4e483e, grime: 0.6, ...o });
export const mud = (o = {}) => K.mudBrick(0x9a8262, o);

/** Round fieldstone pad with the role stripe (no bolts in the Bronze Age). */
export const pad = (role, o = {}) => K.foundation(role, { shape: 'round', mat: fieldstone(), bolts: false, ...o });

/**
 * Attach obj to a rig hand so that obj's axes match the unit's own axes (x right, y up, z forward),
 * whatever the arm pose: build weapons in unit space relative to the hand. root: the humanoid's g.
 */
export function hold(root, hand, obj) {
  root.updateMatrixWorld(true);
  const q = new THREE.Quaternion(), rq = new THREE.Quaternion();
  hand.getWorldQuaternion(q); root.getWorldQuaternion(rq);
  const rel = rq.clone().invert().multiply(q); // hand rotation in root space
  obj.quaternion.copy(rel.invert());
  // undo the rig's uniform scale so sizes stay in tiles
  const s = new THREE.Vector3(); hand.getWorldScale(s); const rs = new THREE.Vector3(); root.getWorldScale(rs);
  obj.scale.setScalar(rs.x / s.x);
  hand.add(obj);
  return obj;
}

/** Amphora (lathe), standing on y = 0. */
export function amphora(mat, s = 1) {
  const p = [[0, 0], [0.012, 0], [0.02, 0.02], [0.045, 0.07], [0.055, 0.11], [0.05, 0.14], [0.03, 0.165], [0.018, 0.18], [0.018, 0.2], [0.026, 0.205], [0.016, 0.21], [0, 0.21]];
  const g = K.group(K.lathe(p.map(([r, y]) => [r * s, y * s]), mat, 16));
  for (const sx of [-1, 1]) g.add(K.tube([[sx * 0.018 * s, 0.195 * s, 0], [sx * 0.04 * s, 0.19 * s, 0], [sx * 0.04 * s, 0.16 * s, 0]], 0.005 * s, mat, 8, 5));
  return g;
}
/** Clay pot (wide, short). */
export function pot(mat, s = 1) {
  const p = [[0, 0], [0.03, 0], [0.055, 0.03], [0.06, 0.06], [0.045, 0.095], [0.038, 0.1], [0.042, 0.11], [0, 0.105]];
  return K.lathe(p.map(([r, y]) => [r * s, y * s]), mat, 16);
}
/** A plumed crest for helmets (red horsehair ridge), front to back over the head. */
export function crest(head, mat, h = 0.03, z0 = -0.04, z1 = 0.03) {
  const pts = [];
  for (let i = 0; i <= 6; i++) { const t = i / 6, z = z0 + (z1 - z0) * t; pts.push([z, 0.04 + Math.sin(t * Math.PI) * h]); }
  const prof = K.profile([[z1 + 0.005, 0.03], ...pts.reverse().map(([z, y]) => [z, y]), [z0 - 0.01, 0.02]], 0.014, mat, 0.004);
  head.add(prof);
  return prof;
}
/** Bronze-age helmet headgear function for K.humanoid: dull bronze cap with cheek guards and an optional crest. */
export function helmetFn({ crestMat = null, mat = null, conical = false } = {}) {
  return (head) => {
    const m = mat ?? dullBronze();
    if (conical) {
      head.add(K.cyl(0.006, 0.042, 0.06, m, 14, 0, 0.0, 0));
    } else {
      const d = K.dome(0.042, m, 16, 0.55); d.position.y = 0.004; head.add(d);
    }
    head.add(K.cyl(0.044, 0.044, 0.012, m, 16, 0, -0.002, 0));
    for (const s of [-1, 1]) head.add(K.box(0.008, 0.03, 0.022, m, 0.003, s * 0.036, -0.028, 0.012));
    if (crestMat) crest(head, crestMat, conical ? 0.02 : 0.032, -0.045, 0.03);
  };
}
