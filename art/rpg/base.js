// The shared tower base: a wide, stepped, armoured octagonal mount with a static collar ring on top. Every
// weapon stands on it; only the head (and its secondary hardware) turns. Origin = tile centre on the ground,
// +Z = board south (the camera sees the south and west faces). The head's pivot is PIVOT (on the collar).
import * as R from './kit.js';
const { K } = R;

/** Pivot of every head: the centre of the collar's top face. Heads are built with their origin here. */
export const PIVOT = [0, 0.33, 0];
/** Collar radius: a head's lowest part (the yoke) must stay inside this radius to sit cleanly in the ring. */
export const COLLAR_R = 0.2;
/** Footprint: the base stays inside the tile (radius 0.47 tiles at its widest feet). */
export const FOOT_R = 0.47;

const SIDE = Math.PI / 4;

/** The base. o: { lights: true }. */
export function base(o = {}) {
  const M = R.mats();
  const g = K.group();
  // 1. plinth: a low dark octagon on the ground (casts the contact shadow, shows between the feet)
  g.add(R.drum(0.41, 0.05, M.dark, 8, 0.012));
  // 2. skirt: eight sloped armour plates, one per side, each with a stepped lip; four big corner feet
  for (let i = 0; i < 8; i++) {
    const a = i * SIDE;                     // side normal angle (0 = +Z, the front)
    const nx = Math.sin(a), nz = Math.cos(a);
    const sk = K.group();
    // side plate: sloped wedge profile in (z outward, y up), width across x
    const w = 0.27;
    sk.add(K.at(R.slab([[0.2, 0], [0.43, 0], [0.43, 0.03], [0.36, 0.15], [0.2, 0.15]], w, M.plate2, 0.012), 0, 0.02, 0));
    // the stepped upper plate (lighter), set back
    sk.add(K.at(R.slab([[0.2, 0], [0.355, 0], [0.33, 0.075], [0.2, 0.075]], w * 0.86, M.plate, 0.01), 0, 0.165, 0));
    // lights: front and back sides carry a wide cyan strip, the others an orange strip on the slope
    const slope = Math.atan2(0.07, 0.12);
    if (o.lights !== false) {
      const front = i === 0;
      const col = i % 2 === 0 ? 'cyan' : 'orange';
      const s = R.strip(front ? 0.14 : 0.11, front ? 0.022 : 0.017, col);
      s.rotation.x = -slope; s.position.set(0, 0.11, 0.4);
      sk.add(s);
      // small vent pair beside the strip on the even sides
      if (i % 2 === 0) for (const sx of [-1, 1]) { const v = R.vents(0.035, 0.028, 3, { vertical: true }); v.rotation.x = -slope; v.position.set(sx * 0.1, 0.13, 0.39); sk.add(v); }
    }
    sk.rotation.y = a;
    g.add(sk);
    void nx; void nz;
  }
  // 3. corner feet between the side plates (eight buttresses): tall blocks with a sloped outer face
  for (let i = 0; i < 8; i++) {
    const a = i * SIDE + SIDE / 2;
    const f = K.group();
    const big = i % 2 === 1;  // alternate big and small feet
    const reach = big ? 0.47 : 0.44, hgt = big ? 0.2 : 0.16, w = big ? 0.1 : 0.075;
    f.add(R.slab([[0.24, 0], [reach, 0], [reach, 0.035], [reach - 0.07, hgt], [0.24, hgt + 0.02]], w, big ? M.plate : M.plate2, 0.012));
    f.add(K.at(R.cbox(w + 0.012, 0.02, 0.05, M.dark, { c: 0.006 }), 0, 0, reach - 0.03));
    if (o.lights !== false && big) {
      const s = R.strip(0.08, 0.016, 'orange', { vertical: true });
      const sl = Math.atan2(0.07, hgt - 0.035);
      s.rotation.x = -sl; s.position.set(0, 0.125, reach - 0.035 + 0.004);
      f.add(s);
    }
    f.add(R.bolts([-w * 0.28, 0.03, reach + 0.001], [w * 0.28, 0.03, reach + 0.001], 2, [0, 0, 1], 0.0065));
    f.rotation.y = a;
    g.add(f);
  }
  // 4. mid drum and deck
  g.add(K.at(R.drum(0.315, 0.09, M.plateDark, 8, 0.014, 0.29), 0, 0.16, 0));
  g.add(K.at(R.drum(0.285, 0.035, M.plate, 8, 0.012, 0.27), 0, 0.245, 0));
  // deck ring of small recessed lights between the steps
  if (o.lights !== false) for (let i = 0; i < 8; i++) {
    const a = i * SIDE;
    const s = R.strip(0.06, 0.009, i % 2 ? 'orange' : 'cyan', { depth: 0.008 });
    const slope = Math.atan2(0.025, 0.09);
    R.onFace(s, [Math.sin(a) * 0.305, 0.215, Math.cos(a) * 0.305], [Math.sin(a), Math.sin(slope), Math.cos(a)]);
    g.add(s);
  }
  // 5. collar: static ring the head turns in (dark steel, bolts, a thin orange bearing seam)
  const cy = 0.28;
  g.add(K.at(R.drum(0.23, 0.03, M.dark, 16, 0.008), 0, cy - 0.002, 0));
  g.add(K.at(K.cyl(COLLAR_R + 0.008, COLLAR_R + 0.012, 0.026, M.steel, 32), 0, cy + 0.026, 0));
  g.add(K.at(K.cyl(COLLAR_R - 0.02, COLLAR_R - 0.02, 0.003, M.black, 32), 0, PIVOT[1] - 0.0035, 0));
  g.add(K.boltRing(0.214, cy + 0.028, 16, M.steelLight, 0.0065));
  if (o.lights !== false) { const t = K.torus(COLLAR_R + 0.013, 0.0035, R.lit('orange', 2.2), 48); t.position.y = cy + 0.03; t.userData.noShadow = true; g.add(t); }
  return g;
}
