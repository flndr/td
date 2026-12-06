// Bevelled primitives in tile units. Convention: positions are the centre of the bottom face (y = base),
// +Z is the model's front (it faces the board's south before any turning), y is up.
// Bevels matter: the renderer's detail pass turns every bevel into a bright worn edge, so give hard
// objects a small radius (0.006 to 0.03) rather than 0.
import { THREE, rng } from './core.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** Rounded box. w (x), h (y), d (z); r = bevel radius; (x, y, z) = centre of the bottom face. */
export function box(w, h, d, mat, r = 0.012, x = 0, y = 0, z = 0) {
  r = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
  const g = r > 0.002 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y + h / 2, z);
  return m;
}
/** Plain cylinder (or cone/frustum): top radius, bottom radius, height. */
export function cyl(rt, rb, h, mat, seg = 24, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y + h / 2, z);
  return m;
}
/** Surface of revolution from a profile [[r, y], ...] (bottom to top). */
export function lathe(points, mat, seg = 32) {
  const g = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)), seg);
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
/** Cylinder with bevelled top and bottom edges. seg = 8 gives an octagon. */
export function bcyl(r, h, mat, bev = 0.015, seg = 32) {
  const b = Math.min(bev, r * 0.4, h * 0.4);
  const pts = [[0, 0], [r - b, 0], [r - b * 0.3, b * 0.3], [r, b], [r, h - b], [r - b * 0.3, h - b * 0.3], [r - b, h], [0, h]];
  const m = lathe(pts, mat, seg);
  if (seg <= 12) m.rotation.y = Math.PI / seg; // flat side to the front
  return m;
}
/** Octagonal slab with bevelled edges (tower foundations). r = circumradius. */
export function octagon(r, h, mat, bev = 0.015) { return bcyl(r, h, mat, bev, 8); }
export function sphere(r, mat, x = 0, y = 0, z = 0, seg = 20) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, Math.round(seg * 0.7))), mat);
  m.position.set(x, y, z);
  return m;
}
/** Dome (upper half sphere) sitting on y = 0. */
export function dome(r, mat, seg = 24, part = 0.5) {
  const g = new THREE.SphereGeometry(r, seg, Math.round(seg / 2), 0, Math.PI * 2, 0, Math.PI * part);
  return new THREE.Mesh(g, mat);
}
/** Tube pointing +Z from its breech at the origin (barrels, pipes, logs lying down). */
export function barrel(r, l, mat, seg = 16, r2 = r) {
  const g = new THREE.CylinderGeometry(r2, r, l, seg);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, l / 2);
  return new THREE.Mesh(g, mat);
}
/** Extrude a 2D outline [[x, z], ...] upward by h with a bevel. */
export function extrude(pts, h, mat, bev = 0.012) {
  const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, h - 2 * bev), bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 16 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, bev, 0);
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
/** Extrude a side profile [[z, y], ...] across x (width w, centred): hulls, wedges, ramps, roofs. */
export function profile(pts, w, mat, bev = 0.01) {
  const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, w - 2 * bev), bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 12 });
  g.translate(0, 0, -(w - 2 * bev) / 2);
  g.rotateY(-Math.PI / 2);
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
/** Horizontal torus (ring lying flat) of radius R and tube radius r. */
export function torus(R, r, mat, seg = 32, arc = Math.PI * 2) {
  const g = new THREE.TorusGeometry(R, r, 8, seg, arc);
  g.rotateX(Math.PI / 2);
  return new THREE.Mesh(g, mat);
}
/** Cylinder between two points a and b ([x, y, z]). Struts, legs, poles, cables. */
export function rod(a, b, r, mat, seg = 8) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const v = B.clone().sub(A); const len = v.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize());
  return m;
}
/** Smooth tube through points [[x, y, z], ...]: hoses, cables, ropes, tusks, trunks. */
export function tube(points, r, mat, seg = 24, radial = 8) {
  const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.Mesh(new THREE.TubeGeometry(c, seg, r, radial), mat);
}
/** Tapered tube: radius goes from r0 to r1 along the curve (tusks, horns, tails, trunks). */
export function taper(points, r0, r1, mat, seg = 20, radial = 10) {
  const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(c, seg, 1, radial);
  const pos = g.attributes.position, fr = c.computeFrenetFrames(seg, false);
  const P = new THREE.Vector3(), Q = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, r = r0 + (r1 - r0) * t;
    c.getPointAt(t, P);
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      Q.set(pos.getX(k), pos.getY(k), pos.getZ(k)).sub(P).multiplyScalar(r).add(P);
      pos.setXYZ(k, Q.x, Q.y, Q.z);
    }
  }
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
export function group(...kids) { const g = new THREE.Group(); for (const k of kids) if (k) g.add(k); return g; }
export function at(o, x, y, z) { o.position.set(x, y, z); return o; }
export function rotY(o, a) { o.rotation.y = a; return o; }
export function rot(o, x, y, z) { o.rotation.set(x, y, z); return o; }
export function scale(o, s, sy = s, sz = s) { o.scale.set(s, sy, sz); return o; }

/** Squashed, rounded sack (sandbags, grain sacks, bundles). */
export function sack(mat, l = 0.16, h = 0.07, d = 0.085) {
  return new THREE.Mesh(new RoundedBoxGeometry(l, h, d, 3, Math.min(h, d) * 0.42), mat);
}
/** A ring of sacks laid in courses: radius R, rows, sacks per row, gapAt: angle (radians, 0 = +x) left open. */
export function sackRing(R, rows, perRow, mats, seed = 7, gapAt = null, l = 0.16) {
  const g = group(), r = rng(seed);
  for (let row = 0; row < rows; row++) {
    const rr = R - row * 0.012;
    for (let i = 0; i < perRow; i++) {
      const a = (i + (row % 2) * 0.5) / perRow * Math.PI * 2;
      if (gapAt !== null && row === rows - 1 && Math.abs(Math.atan2(Math.sin(a - gapAt), Math.cos(a - gapAt))) < 0.35) continue;
      const b = sack(mats[Math.floor(r() * mats.length)], l);
      b.position.set(Math.cos(a) * rr, 0.035 + row * 0.064, Math.sin(a) * rr);
      b.rotation.set(0, -a + Math.PI / 2 + (r() - 0.5) * 0.15, (r() - 0.5) * 0.08);
      g.add(b);
    }
  }
  return g;
}
/** Wheel with tyre and hub, axle along x, centred on its axle. */
export function wheel(r, w, tyreMat, hubMat, seg = 18) {
  const wg = group();
  const t = lathe([[r * 0.62, -w / 2], [r * 0.93, -w / 2], [r, -w * 0.3], [r, w * 0.3], [r * 0.93, w / 2], [r * 0.62, w / 2]], tyreMat, seg);
  t.rotation.z = Math.PI / 2; wg.add(t);
  const h = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.62, w * 0.9, seg), hubMat); h.rotation.z = Math.PI / 2; wg.add(h);
  const c = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.2, r * 0.25, w * 1.05, 10), hubMat); c.rotation.z = Math.PI / 2; wg.add(c);
  return wg;
}
/** Spoked wooden wheel (carts, carriages, cannons), axle along x. */
export function spokedWheel(r, w, rimMat, spokeMat, spokes = 10) {
  const wg = group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.92, r * 0.08, 6, 24), rimMat); rim.rotation.y = Math.PI / 2; rim.scale.set(1, 1, w / (r * 0.16)); wg.add(rim);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.16, r * 0.16, w * 1.3, 10), spokeMat); hub.rotation.z = Math.PI / 2; wg.add(hub);
  for (let i = 0; i < spokes; i++) { const a = i / spokes * Math.PI * 2; wg.add(rod([0, 0, 0], [0, Math.cos(a) * r * 0.88, Math.sin(a) * r * 0.88], r * 0.045, spokeMat, 6)); }
  return wg;
}
/** Track unit (tank / bulldozer tracks) of length l, width w, height h; pads on top and bottom. */
export function track(l, w, h, beltMat, wheelMat, nWheels = 5) {
  const g = group();
  g.add(box(w, h, l, beltMat, Math.min(h * 0.45, 0.06)));
  for (let i = 0; i < nWheels; i++) {
    const wl = wheel(h * 0.36, 0.02, wheelMat, wheelMat, 12);
    wl.position.set(w / 2 + 0.006, h * 0.42, -l / 2 + h * 0.5 + i * (l - h) / (nWheels - 1)); g.add(wl);
  }
  const n = Math.round(l / 0.05);
  for (let i = 0; i < n; i++) g.add(box(w + 0.004, 0.01, 0.026, beltMat, 0.003, 0, h - 0.004, -l / 2 + 0.025 + i * (l - 0.05) / (n - 1)));
  return g;
}
/** A log (cylinder with rough end caps) lying along +Z from its origin. */
export function log(r, l, mat, endMat = mat) {
  const g = group(barrel(r, l, mat, 12));
  for (const z of [0, l]) { const c = new THREE.Mesh(new THREE.CircleGeometry(r * 0.97, 12), endMat); c.position.z = z + (z ? 0.001 : -0.001); c.rotation.y = z ? 0 : Math.PI; g.add(c); }
  return g;
}
/** Simple ladder between two points (two rails, rungs every 0.05). */
export function ladder(a, b, w, mat) {
  const g = group();
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B);
  const off = new THREE.Vector3(w / 2, 0, 0);
  g.add(rod(A.clone().add(off).toArray(), B.clone().add(off).toArray(), 0.007, mat, 6));
  g.add(rod(A.clone().sub(off).toArray(), B.clone().sub(off).toArray(), 0.007, mat, 6));
  const n = Math.max(2, Math.floor(L / 0.05));
  for (let i = 1; i < n; i++) { const P = A.clone().lerp(B, i / n); g.add(rod(P.clone().add(off).toArray(), P.clone().sub(off).toArray(), 0.005, mat, 5)); }
  return g;
}
/** Lattice mast (4 legs tapering from base half-width w0 to w1, height h, n bays). */
export function lattice(w0, w1, h, n, mat, legR = 0.012, braceR = 0.006) {
  const g = group();
  const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const pt = (c, y) => { const s = w0 + (w1 - w0) * (y / h); return [c[0] * s, y, c[1] * s]; };
  for (const c of legs) g.add(rod(pt(c, 0), pt(c, h), legR, mat, 6));
  for (let k = 0; k < n; k++) {
    const y0 = k * h / n, y1 = (k + 1) * h / n;
    for (let i = 0; i < 4; i++) { const a = legs[i], b = legs[(i + 1) % 4]; g.add(rod(pt(a, y0), pt(b, y1), braceR, mat, 5)); g.add(rod(pt(a, y1), pt(b, y1), braceR * 1.1, mat, 5)); }
  }
  return g;
}
/** Waving flag or banner: a cloth plane w x h attached at its left edge (x = 0), hanging in the y-x plane. */
export function flag(w, h, mat, phase = 0, wave = 0.02) {
  const fg = new THREE.PlaneGeometry(w, h, 10, 4);
  const p = fg.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) + w / 2; p.setZ(i, Math.sin(x * 20 + phase * 6.283) * wave * (x / w)); }
  fg.translate(w / 2, 0, 0);
  fg.computeVertexNormals();
  return new THREE.Mesh(fg, mat);
}
/** Displace a geometry's vertices radially with 3D noise (rocks, crowns, lumpy clay). */
export function lumpy(geo, amp, freq, seed = 0, flatY = 1) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const d = (n3(x * freq + seed, y * freq, z * freq) - 0.5) * 2 * amp + (n3(x * freq * 2.7, y * freq * 2.7 + seed, z * freq * 2.7) - 0.5) * amp * 0.6;
    const l = Math.hypot(x, y, z) || 1;
    p.setXYZ(i, x + x / l * d, (y + y / l * d) * flatY, z + z / l * d);
  }
  geo.computeVertexNormals();
  return geo;
}
function h3(x, y, z) { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); }
function n3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const s = (t) => t * t * (3 - 2 * t); const u = s(xf), v = s(yf), w = s(zf);
  let r = 0;
  for (let dz = 0; dz < 2; dz++) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++)
    r += h3(xi + dx, yi + dy, zi + dz) * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
  return r;
}
export { n3 as noise3d };
