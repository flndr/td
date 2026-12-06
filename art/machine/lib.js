// The Machine (the one tower of the mastery rework): materials per frame and small shared builders.
// Built only from kit functions. Frames: industrial (steam frame), modern (servo frame), future (neural frame).
import * as K from '../kit/index.js';
const { THREE, ROLE, ROLE_PAINT } = K;

export const FRAMES = ['industrial', 'modern', 'future'];
export const MASTERIES = ['shooter', 'bombard', 'snare', 'treasury', 'marksman', 'rally', 'plague', 'storm'];

/** The machine's own light (eye, core, firebox): a warm amber that is none of the role colours. */
export const EYE = 0xff9a3c;

/** Material palette of a frame. Every builder takes P = palette(frame). */
export function palette(frame) {
  if (frame === 'industrial') return {
    frame,
    pad: K.masonry(0x625e57, { size: 0.09, grime: 0.6 }),
    body: K.iron(0x5c554c, { c2: 0x7a4426 }),            // riveted boiler iron
    bodyP: K.iron(0x5c554c, { c2: 0x7a4426 }),
    body2: K.paint(0x5d5a49, { panels: 0.09, rough: 0.6 }), // dull olive-grey enamel plates
    dark: K.iron(0x2a2826, { c2: 0x5a301a }),
    metal: K.brass(),                                     // fittings, bands, sockets
    metal2: K.copper(),
    rod: K.steel(0x8d9094, { rough: 0.35 }),              // piston rods
    face: K.ceramic(0xd8cfb8, { clearcoat: 0.2 }),        // gauge faces
    glass: K.glass(0x3a4a44),
    black: K.paint(0x24211f, { panels: 0, rough: 0.6 }),
    rubber: K.rubber(),
    eye: K.glow(EYE, 2.6),
    rivet: K.brass(),
    role: (r) => K.paint(ROLE_PAINT[r], { panels: 0.08, rough: 0.55 }),
    roleP: (r) => K.paint(ROLE_PAINT[r], { panels: 0, rough: 0.55 }),
    lit: (r, i = 2.4) => K.glow(ROLE[r], i),
  };
  if (frame === 'modern') return {
    frame,
    pad: K.concrete(0x6f6c66),
    body: K.paint(0x8a8370, { panels: 0.1, rough: 0.6 }),  // painted steel, warm service grey
    bodyP: K.paint(0x8a8370, { panels: 0, rough: 0.6 }),
    body2: K.paint(0x5f5c52, { panels: 0.09, rough: 0.62 }),
    dark: K.gunmetal(),
    metal: K.steel(0x8d949b),
    metal2: K.paint(0xc9a227, { panels: 0, rough: 0.55 }), // safety yellow accents
    rod: K.steel(0xb4bac0, { rough: 0.25 }),
    face: K.glass(0x1d2a30),
    glass: K.glass(0x26343c),
    black: K.paint(0x222426, { panels: 0, rough: 0.6 }),
    rubber: K.rubber(),
    eye: K.glow(EYE, 2.6),
    rivet: K.steel(0x5d6166),
    role: (r) => K.paint(ROLE_PAINT[r], { panels: 0.08, rough: 0.55 }),
    roleP: (r) => K.paint(ROLE_PAINT[r], { panels: 0, rough: 0.55 }),
    lit: (r, i = 2.4) => K.glow(ROLE[r], i),
  };
  return {
    frame,
    pad: K.surface('panels', 0x575c61, { rough: 0.66, metal: 0.1, grime: 0.45, size: 0.12, edge: 1, wear: 0.1 }),
    body: K.shell(0xb9bec1, { grime: 0.3 }),                // white ceramic composite
    bodyP: K.surface('plain', 0xb9bec1, { rough: 0.34, physical: true, clearcoat: 0.35, grime: 0.22, edge: 1.3, wear: 0 }),
    body2: K.shell(0xa8a498, { grime: 0.3 }),
    dark: K.graphite(0x2e3237),
    metal: K.surface('plain', 0x2e3237, { rough: 0.5, metal: 0.3, grime: 0.2, edge: 1.1, wear: 0 }),
    metal2: K.surface('bronze', 0x5f5a86, { rough: 0.3, metal: 1, grime: 0.12, c2: 0x3c8c8a, edge: 1.4, wear: 0 }),
    rod: K.steel(0x9aa1a8, { rough: 0.3 }),
    face: K.glass(0x22303a),
    glass: K.glass(0x22303a),
    black: K.surface('plain', 0x2e3237, { rough: 0.5, metal: 0.3, grime: 0.2, edge: 1.1, wear: 0 }),
    rubber: K.rubber(),
    eye: K.glow(EYE, 2.8),
    rivet: K.surface('plain', 0x2e3237, { rough: 0.5, metal: 0.3, grime: 0.2, edge: 1.1, wear: 0 }),
    role: (r) => K.paint(ROLE_PAINT[r], { panels: 0, rough: 0.45 }),
    roleP: (r) => K.paint(ROLE_PAINT[r], { panels: 0, rough: 0.45 }),
    lit: (r, i = 2.4) => K.glow(ROLE[r], i),
  };
}

/** A cylinder lying along x (axles, shoulder drums), centred at (x, y, z). */
export function xcyl(r, len, mat, x = 0, y = 0, z = 0, seg = 20) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat);
  m.rotation.z = Math.PI / 2; m.position.set(x, y, z); return m;
}
/** A cylinder lying along z (lenses, doors), centred at (x, y, z). */
export function zcyl(r, len, mat, x = 0, y = 0, z = 0, seg = 20, r2 = r) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, len, seg), mat);
  m.rotation.x = Math.PI / 2; m.position.set(x, y, z); return m;
}
/** A ring lying in the x-y plane (facing z), centred at (x, y, z). */
export function zring(R, r, mat, x = 0, y = 0, z = 0, seg = 28) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(R, r, 8, seg), mat); m.position.set(x, y, z); return m;
}
/** A ring facing x. */
export function xring(R, r, mat, x = 0, y = 0, z = 0, seg = 28) {
  const m = zring(R, r, mat, x, y, z, seg); m.rotation.y = Math.PI / 2; return m;
}
/** A piston between a and b: outer sleeve on the a half, bright rod on the b half. */
export function piston(a, b, r, sleeve, rodMat) {
  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const t = [a[0] + (b[0] - a[0]) * 0.58, a[1] + (b[1] - a[1]) * 0.58, a[2] + (b[2] - a[2]) * 0.58];
  return K.group(K.rod(a, t, r, sleeve, 10), K.rod(m, b, r * 0.55, rodMat, 8), K.sphere(r * 1.15, sleeve, ...a, 10), K.sphere(r * 0.9, rodMat, ...b, 10));
}
/** A ring of small rivet heads around the y axis at radius R, height y. */
export function rivetBand(R, y, n, mat, r = 0.0075) {
  const g = K.group();
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2;
    const m = K.sphere(r, mat, Math.cos(a) * R, y, Math.sin(a) * R, 6);
    g.add(m);
  }
  return g;
}
/** Gauge facing +z: rim, face, needle. */
export function gauge(r, P, x, y, z) {
  const g = K.group();
  g.add(zcyl(r, 0.018, P.metal, 0, 0, 0, 18));
  g.add(zcyl(r * 0.8, 0.02, P.face, 0, 0, 0.002, 18));
  const n = K.box(r * 0.14, r * 0.75, 0.006, P.black, 0.001, 0, 0, 0.012); n.rotation.z = -0.7; n.position.set(r * 0.25, -r * 0.05, 0.012); g.add(n);
  g.position.set(x, y, z); return g;
}
