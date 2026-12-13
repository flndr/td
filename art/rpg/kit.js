// The tower RPG art kit: materials, armour plates, light strips and small machined details for the heavy
// gunmetal towers of the owner's concept pictures. Built only from the shared kit (art/kit, never edited).
// Units are tiles (1 = one board tile), y up, +Z = the model's front; positions as in art/kit/shapes.js.
//
//   import * as R from '../kit.js';          (from art/rpg/weapons/*.js and art/rpg/secondary/*.js)
//   const M = R.mats();                      the material palette (cached)
//   R.cbox(w, h, d, M.plate, { c: 0.02 })     a box with machined 45-degree chamfers on every edge
//   R.slab([[z, y] ...], w, M.plate)          a side profile extruded across x with chamfered edges
//   R.prism([[x, z] ...], h, M.plate)         a plan outline extruded upward with chamfered edges
//   R.strip(len, th, 'orange')                a light strip set into a dark recess, facing +Z
//   R.onFace(obj, [x, y, z], [nx, ny, nz])    turn a +Z-facing detail onto a face and place it
//   R.vents(w, h, n), R.bolt(r), R.bolts(...), R.inset(w, h, mat), R.noShadow(mesh)
// Weapon parts built from these (housings, barrels, rails, insulators, missiles ...) are in art/rpg/parts.js.
import * as K from '../kit/index.js';
const { THREE } = K;

/** Light colours: orange and cyan in the armour of every tower, purple for secondary-mastery hardware. */
export const LIGHT = { orange: 0xff8a1c, cyan: 0x2fe4ff, purple: 0xb45cff, white: 0xfff3e0,
  /** white-blue of electric arcs (hotter than the cyan strips) */ arcWhite: 0xd6f7ff,
  /** the Beam's lens: hot orange rim, near-white core */ lensRim: 0xff9a3c, lensCore: 0xffe2b8,
  /** PREVIEW (art/rpg/weapons/plasma.js, not in the game): the Plasma gun's own glow (cell, coils, muzzles), and the
   *  second candidate that lost the comparison. Only the Plasma preview uses these keys. */ plasma: 0xff3a8c, plasmaAlt: 0x35ffc4 };
/** Default emissive strength of strips (the renderer tone-maps it to a hot core with a coloured rim). */
export const GLOW_I = { orange: 3.2, cyan: 3.0, purple: 3.4, white: 2.4, arcWhite: 5.5, lensRim: 3.6, lensCore: 5, plasma: 3.6, plasmaAlt: 3.4 };

let _M = null;
/** The material palette, shared by every tower so they read as one family. */
export function mats() {
  if (_M) return _M;
  _M = {
    // armour: light gunmetal plates on top faces and big panels, a darker tone for the stepped under-plates
    plate: K.surface('plain', 0x5f656d, { rough: 0.44, metal: 0.55, grime: 0.32, edge: 1.5, wear: 0.45, seed: 1 }),
    plate2: K.surface('plain', 0x454a51, { rough: 0.48, metal: 0.55, grime: 0.35, edge: 1.4, wear: 0.4, seed: 2 }),
    plateDark: K.surface('plain', 0x2d3136, { rough: 0.5, metal: 0.5, grime: 0.35, edge: 1.3, wear: 0.35, seed: 3 }),
    // dark steel: frames, recesses, the collar, barrels' housings
    dark: K.surface('plain', 0x24272c, { rough: 0.48, metal: 0.7, grime: 0.3, edge: 1.2, wear: 0.25, seed: 4 }),
    black: K.surface('plain', 0x0f1113, { rough: 0.7, metal: 0.2, grime: 0.1, edge: 0.5, wear: 0 }),
    // machined steel: barrels, rings, bolts
    steel: K.surface('plain', 0x4a4f56, { rough: 0.3, metal: 0.92, grime: 0.22, edge: 1.5, wear: 0.15, seed: 5 }),
    steelLight: K.surface('plain', 0x7f868e, { rough: 0.28, metal: 0.95, grime: 0.18, edge: 1.4, wear: 0.1, seed: 6 }),
    bore: K.surface('plain', 0x07080a, { rough: 0.9, metal: 0, grime: 0, edge: 0.2, wear: 0 }),
    // painted accent metal (shaded, worn at the edges): the missiles' orange warheads; a colour, not a light
    accent: K.surface('plain', 0xc9621a, { rough: 0.4, metal: 0.55, grime: 0.28, edge: 1.4, wear: 0.35, seed: 11 }),
    glass: K.glass(0x1b2a33),
    rubber: K.rubber(),
  };
  return _M;
}
/** Mark a mesh (light, emitter, glow strip) as casting no shadow; returns it. */
export function noShadow(m) { m.userData.noShadow = true; return m; }
/** Emissive material for a light colour ('orange' | 'cyan' | 'purple' | 'white' | hex). */
export function lit(color, intensity) {
  const hex = typeof color === 'number' ? color : LIGHT[color];
  return K.glow(hex, intensity ?? GLOW_I[color] ?? 3);
}

// ---------------------------------------------------------------- chamfered solids

function chamferRect(w, h, c) {
  const x = w / 2, y = h / 2; c = Math.min(c, x * 0.9, y * 0.9);
  const s = new THREE.Shape();
  if (c <= 1e-4) { s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath(); return s; }
  s.moveTo(-x + c, -y); s.lineTo(x - c, -y); s.lineTo(x, -y + c); s.lineTo(x, y - c); s.lineTo(x - c, y);
  s.lineTo(-x + c, y); s.lineTo(-x, y - c); s.lineTo(-x, -y + c); s.closePath();
  return s;
}

/**
 * Box with machined chamfers. w (x), h (y), d (z); (x, y, z) = centre of the bottom face (as K.box).
 * o: { c: chamfer of the edges along z (front view corners), b: chamfer of the front and back edges
 *      (default min(c, d/4)), taper: 0..0.5 shrink of the top face (a sloped armour block) }.
 */
export function cbox(w, h, d, mat, o = {}, x = 0, y = 0, z = 0) {
  const b = Math.min(o.b ?? Math.min(o.c ?? 0.015, 0.03), d * 0.3, w * 0.3, h * 0.3);
  const c = Math.max(0, (o.c ?? 0.015) - b * 0.4);
  const shape = chamferRect(w - 2 * b, h - 2 * b, c);
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.001, d - 2 * b), bevelEnabled: b > 1e-4, bevelThickness: b, bevelSize: b, bevelSegments: 1, curveSegments: 4 });
  g.translate(0, 0, -(d - 2 * b) / 2);
  if (o.taper) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = (p.getY(i) + h / 2) / h; const k = 1 - o.taper * t; p.setX(i, p.getX(i) * (o.taperX === false ? 1 : k)); p.setZ(i, p.getZ(i) * (o.taperZ === false ? 1 : k)); }
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(toFlat(g), mat);
  m.position.set(x, y + h / 2, z);
  return m;
}
// flat shading for chamfered solids: every facet a clean plane (bevelled edges read as bright machined lines)
function toFlat(g) { const n = g.toNonIndexed ? (g.index ? g.toNonIndexed() : g) : g; n.computeVertexNormals(); return n; }

/** Side profile [[z, y], ...] (counter-clockwise) extruded across x (width w, centred), chamfer b on both sides. */
export function slab(pts, w, mat, b = 0.012) {
  b = Math.min(b, w * 0.3);
  const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, w - 2 * b), bevelEnabled: b > 1e-4, bevelThickness: b, bevelSize: b * 0.8, bevelSegments: 1, curveSegments: 6 });
  g.translate(0, 0, -(w - 2 * b) / 2);
  g.rotateY(-Math.PI / 2);
  return new THREE.Mesh(toFlat(g), mat);
}
/** Plan outline [[x, z], ...] extruded upward from y = 0 to h with chamfer b. */
export function prism(pts, h, mat, b = 0.012) {
  b = Math.min(b, h * 0.3);
  const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, h - 2 * b), bevelEnabled: b > 1e-4, bevelThickness: b, bevelSize: b * 0.8, bevelSegments: 1, curveSegments: 8 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, b, 0);
  return new THREE.Mesh(toFlat(g), mat);
}
/** Regular polygon plan points (n sides, circumradius r, first side facing +Z). */
export function ngon(n, r, rot = 0) {
  const out = [];
  for (let i = 0; i < n; i++) { const a = rot + Math.PI / n + i / n * Math.PI * 2; out.push([Math.sin(a) * r, Math.cos(a) * r]); }
  return out;
}
/** Stepped ring of n flat facets (a faceted drum): lathe with n segments, flat side to +Z, chamfered rims. */
export function drum(r, h, mat, n = 8, c = 0.012, rTop = r) {
  c = Math.min(c, h * 0.3);
  const pts = [[0, 0], [r - c, 0], [r, c], [rTop, h - c], [rTop - c, h], [0, h]];
  const m = K.lathe(pts, mat, n);
  m.geometry = toFlat(m.geometry);
  m.rotation.y = Math.PI / n;
  return m;
}

// ---------------------------------------------------------------- placing details on faces

const _z = new THREE.Vector3(0, 0, 1);
/** Orient an object built facing +Z so it faces `normal` ([x, y, z]) and place it at `pos`. spin: roll about the normal. */
export function onFace(obj, pos, normal, spin = 0) {
  const n = new THREE.Vector3(...normal).normalize();
  const q = new THREE.Quaternion();
  if (Math.abs(n.y) > 0.999) {
    // facing straight up or down: tip forward so the strip's long axis stays along x
    q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), n.y > 0 ? -Math.PI / 2 : Math.PI / 2);
  } else {
    const yaw = Math.atan2(n.x, n.z), pitch = -Math.asin(n.y);
    q.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
  }
  if (spin) q.multiply(new THREE.Quaternion().setFromAxisAngle(_z, spin));
  obj.quaternion.copy(q);
  obj.position.set(...pos);
  return obj;
}

// ---------------------------------------------------------------- lights, vents, bolts

/**
 * Light strip set into the armour, facing +Z, centred at the origin, long axis along x.
 * len x th (tiles), color 'orange' | 'cyan' | 'purple'. o: { frame (recess margin), depth, intensity, bar: false
 * for a plain emissive bar without the dark recess, vertical: long axis along y }.
 */
export function strip(len, th, color = 'orange', o = {}) {
  const M = mats();
  const g = K.group();
  const f = o.frame ?? Math.max(0.006, th * 0.45), d = o.depth ?? 0.012;
  const w = o.vertical ? th : len, h = o.vertical ? len : th;
  if (o.bar !== false) {
    const rec = cbox(w + 2 * f, h + 2 * f, d, M.black, { c: f * 0.9, b: Math.min(0.004, d * 0.3) }, 0, -(h + 2 * f) / 2, 0);
    g.add(rec);
  }
  const bar = cbox(w, h, d * 0.6, lit(color, o.intensity), { c: Math.min(w, h) * 0.3, b: 0.0015 }, 0, -h / 2, d * 0.35);
  bar.userData.noShadow = true;
  g.add(bar);
  return g;
}
/** An L-shaped (bent) strip: two legs a (along x) and b (along -y from the corner at the left end). */
export function bentStrip(a, b, th, color = 'orange', o = {}) {
  const g = K.group(), dx = o.dx ?? 1, dy = o.dy ?? -1;
  g.add(K.at(strip(a, th, color, o), dx * a / 2, 0, 0));
  g.add(K.at(strip(b, th, color, { ...o, vertical: true }), 0, dy * (b / 2 - th / 2), 0));
  return g;
}
/** Row of dark vent slots in a recessed frame, facing +Z: w x h with n slots (vertical slots when o.vertical). */
export function vents(w, h, n = 4, o = {}) {
  const M = mats();
  const g = K.group(cbox(w, h, 0.01, o.frameMat ?? M.dark, { c: 0.006, b: 0.003 }, 0, -h / 2, 0));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n - 0.5;
    const sm = o.slotLit ? lit(o.slotLit) : M.black;
    const slot = o.vertical
      ? cbox(w / n * 0.4, h * 0.72, 0.006, sm, { c: 0.002, b: 0.001 }, t * w * 0.9, -h * 0.36, 0.004)
      : cbox(w * 0.82, h / n * 0.5, 0.006, sm, { c: 0.002, b: 0.001 }, 0, t * h * 0.9 - h / n * 0.25, 0.004);
    g.add(slot);
  }
  if (o.lit) { const l = strip(o.vertical ? w * 0.8 : w * 0.7, 0.007, o.lit, { bar: false }); l.position.set(0, o.vertical ? -h * 0.5 - 0.012 : 0, 0.006); if (!o.vertical) l.position.y = -h * 0.5 - 0.012; g.add(l); }
  return g;
}
/** A hex bolt head facing +Z. */
export function bolt(r = 0.008, mat) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, r * 0.8, 6), mat ?? mats().steelLight);
  m.rotation.x = Math.PI / 2; m.position.z = r * 0.4;
  return K.group(m);
}
/** n bolts along a line from a to b ([x, y, z]), all facing `normal`. */
export function bolts(a, b, n, normal = [0, 0, 1], r = 0.007, mat) {
  const g = K.group();
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    g.add(onFace(bolt(r, mat), [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], normal));
  }
  return g;
}
/** Raised inset panel facing +Z: a thin chamfered plate on a dark seam (reads as a separate armour panel). */
export function inset(w, h, mat, o = {}) {
  const M = mats();
  const g = K.group(cbox(w + 0.01, h + 0.01, 0.006, M.black, { c: (o.c ?? 0.012) + 0.004, b: 0.002 }, 0, -(h + 0.01) / 2, 0));
  g.add(cbox(w, h, o.d ?? 0.014, mat, { c: o.c ?? 0.012, b: o.b ?? 0.005 }, 0, -h / 2, (o.d ?? 0.014) / 2));
  return g;
}

// ---------------------------------------------------------------- tubes along z (barrels, sleeves)

/** Cylinder along +Z from z0 to z1 (radius r, r1 at the far end), centred on (x, y). */
export function zTube(r, z0, z1, mat, x = 0, y = 0, seg = 18, r1 = r) {
  const g = new THREE.CylinderGeometry(r1, r, z1 - z0, seg, 1, false);
  g.rotateX(Math.PI / 2); g.translate(x, y, (z0 + z1) / 2);
  return new THREE.Mesh(g, mat);
}
/** Ring (collar, clamp band) around the z axis at z, outer radius R, length l, with chamfered rims. */
export function zRing(R, l, z, mat, x = 0, y = 0, seg = 24, c = 0.006) {
  c = Math.min(c, l * 0.3);
  const pts = [[R * 0.6, 0], [R - c, 0], [R, c], [R, l - c], [R - c, l], [R * 0.6, l]];
  const m = K.lathe(pts, mat, seg);
  m.geometry.rotateX(Math.PI / 2);
  m.position.set(x, y, z);
  return m;
}
/** Muzzle bore: a black disc set into the end of a tube at z, radius r. */
export function boreCap(r, z, x = 0, y = 0) {
  const g = new THREE.CircleGeometry(r, 14);
  const m = new THREE.Mesh(g, mats().bore);
  m.position.set(x, y, z + 0.0015);
  return m;
}

// ---------------------------------------------------------------- hard points

/**
 * Hard points: named mounting places a weapon head exposes for secondary-mastery hardware (head space: pivot at
 * the origin, nose +Z, before SCALE). Every head returns them; every secondary builds from them only. Contract
 * (README "Hard points"): top = two roof spots, left then right (front then back when both are on one side);
 * sides = two side faces, the FREE side first; barrels = every launch axis { x, y, z0, z1, r, kind, dir?, w?, h? };
 * back = rear face centre; roofY = roof height.
 */
export function hardPoints(o) { return { top: [], sides: [], barrels: [], back: [0, 0.2, -0.2], roofY: 0.3, ...o }; }
// The full contract (ordering, kinds, room each point guarantees) is in art/rpg/README.md, "Hard points";
// art/rpg/lab.js hpcheck tests every head against it.

/**
 * A Group placed at a barrel hard point's start (x, y, z0) and turned so its +Z runs along the barrel (b.dir, a unit
 * vector in head space; default +Z). Build barrel hardware inside it in barrel space: the axis is the local z axis
 * from 0 to L = z1 - z0, centred on x = y = 0. Returns { g, L }.
 */
export function barrelFrame(b) {
  const g = K.group();
  g.position.set(b.x, b.y, b.z0);
  if (b.dir) g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...b.dir).normalize());
  return { g, L: b.z1 - b.z0 };
}
/** The kind of a barrel hard point: 'tube' (default), 'cluster', 'pair' or 'pod' (b.cluster: true means 'cluster'). */
export function barrelKind(b) { return b.kind ?? (b.cluster ? 'cluster' : 'tube'); }

/** Empty marker for a muzzle (where shots start). */
export function muzzle(parent, x, y, z) { return K.muzzle(parent, x, y, z); }
export { K, THREE };
