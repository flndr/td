// Helpers for tower forms. A tower builder has the signature
//   build({ aim, t }) -> { root, turn?, anim?, muzzles?: Object3D[] }
// root: the whole tower, origin at the centre of its ground tile.
// turn: the turning part (a Group whose rotation.y the baker sets; nose = +Z at 0, pivot at its origin).
// anim: for forms without a turning part, the part that changes with t in [0, 1) (idle loop).
// muzzles: empty Object3Ds (use muzzle()) where shots start; inside `turn` if it has one.
//
// Size rules (ruling 13): the foundation stays inside the tile (radius <= 0.44), solid bodies no higher
// than about 1.0 (their sprite top <= ~74 px above the tile centre), thin masts may go higher (set
// tallOk: true in the spec). Role colour: paint and trim (ROLE_PAINT for big areas, ROLE for small
// bright accents and glows); the renderer adds the role ring on the ground.
import { THREE, ROLE, ROLE_PAINT } from './core.js';
import { octagon, bcyl, group, cyl } from './shapes.js';
import { concrete, paint, steel, glow } from './materials.js';
import { boltRing } from './detail.js';

/**
 * Foundation pad with a role-colour stripe. o: { r (0.42), h (0.055), shape: 'oct'|'round', mat, trim (bool),
 * bolts (bool) }. Age artists pass their own material: masonry(), planks(), stone(), shell() ...
 */
export function foundation(role, o = {}) {
  const r = o.r ?? 0.42, h = o.h ?? 0.055;
  const g = group();
  const mat = o.mat ?? concrete(0x77736a);
  g.add(o.shape === 'round' ? bcyl(r, h, mat, 0.014, 40) : octagon(r, h, mat, 0.014));
  if (o.trim !== false) {
    const stripe = o.shape === 'round'
      ? new THREE.Mesh(new THREE.RingGeometry(r - 0.06, r - 0.035, 48), paint(ROLE_PAINT[role], { panels: 0, rough: 0.6 }))
      : new THREE.Mesh(new THREE.RingGeometry(r * 0.92 - 0.06, r * 0.92 - 0.035, 8, 1, Math.PI / 8), paint(ROLE_PAINT[role], { panels: 0, rough: 0.6 }));
    stripe.rotation.x = -Math.PI / 2; stripe.position.y = h + 0.0015;
    stripe.material.polygonOffset = true; stripe.material.polygonOffsetFactor = -2;
    g.add(stripe);
  }
  if (o.bolts !== false) g.add(boltRing(r - 0.025, h - 0.004, 12, steel(0x5d6166), 0.011));
  return g;
}
/** Empty marker for a muzzle or effect origin at (x, y, z) inside parent. */
export function muzzle(parent, x, y, z) { const m = new THREE.Object3D(); m.position.set(x, y, z); parent.add(m); return m; }
/** A turntable ring (bearing) under a turning part. */
export function turntable(r, y, mat, trim) {
  const g = group(cyl(r, r * 1.03, 0.03, mat, 32, 0, y, 0));
  if (trim) g.add(cyl(r * 1.04, r * 1.04, 0.008, trim, 32, 0, y + 0.012, 0));
  return g;
}
/** Glowing role-colour lamp or lens (small sphere). */
export function roleLight(role, r = 0.018, intensity = 2.5) { return new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), glow(ROLE[role], intensity)); }

