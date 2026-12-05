// Modelling kit: materials and bevelled primitives, in tile units (1 = one 78 px tile).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const ROLE = {
  shooter: 0x29e0ff, bombard: 0x5b8cff, snare: 0xa8e6ff, storm: 0xb38cff,
  marksman: 0x3dffc8, plague: 0x9bff3d, rally: 0xe8f0ff, treasury: 0xffd23f,
};
export const TEAM = 0xd8231c; // swarm red

const cache = new Map();
// grime: a tiling noise map multiplied into paint and concrete so surfaces look weathered, not plastic
let grimeTex = null, grimeStrongTex = null;
function makeGrime(strength) {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'), im = x.createImageData(N, N);
  const h = (i, j) => { let v = Math.sin(((i % N) * 12.9898 + (j % N) * 78.233)) * 43758.5453; return v - Math.floor(v); };
  const vn = (u, v, f) => { const i = Math.floor(u * f), j = Math.floor(v * f), fu = u * f - i, fv = v * f - j; const s = (t) => t * t * (3 - 2 * t); const a = h(i % f, j % f), b = h((i + 1) % f, j % f), c2 = h(i % f, (j + 1) % f), d = h((i + 1) % f, (j + 1) % f); return a + (b - a) * s(fu) + (c2 - a) * s(fv) + (a - b - c2 + d) * s(fu) * s(fv); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N;
    const n = 0.5 * vn(u, v, 4) + 0.3 * vn(u, v, 16) + 0.2 * vn(u, v, 64);
    const sp = h(i * 7 + 3, j * 13 + 1);
    let g = 1 - strength * (Math.max(0, n - 0.45) * 1.6) - strength * 0.25 * sp;
    if (sp > 0.985) g -= strength * 0.25;
    g = Math.max(0, Math.min(1, g));
    const o = (j * N + i) * 4; im.data[o] = im.data[o + 1] = g * 255; im.data[o + 2] = g * 250; im.data[o + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
export function grime(strong = false) {
  if (!grimeTex) { grimeTex = makeGrime(0.35); grimeStrongTex = makeGrime(0.7); }
  return strong ? grimeStrongTex : grimeTex;
}
function key(...a) { return a.join('|'); }

// painted metal: dielectric paint with a light clearcoat
export function paint(color, rough = 0.5) {
  const k = key('paint', color, rough);
  if (!cache.has(k)) cache.set(k, new THREE.MeshPhysicalMaterial({ color, map: grime(), roughness: rough, metalness: 0.05, clearcoat: 0.35, clearcoatRoughness: 0.35 }));
  return cache.get(k);
}
export function metal(color = 0x8a8f96, rough = 0.38) {
  const k = key('metal', color, rough);
  if (!cache.has(k)) cache.set(k, new THREE.MeshStandardMaterial({ color, map: grime(), roughness: rough, metalness: 0.85 }));
  return cache.get(k);
}
export function matte(color, rough = 0.85) {
  const k = key('matte', color, rough);
  if (!cache.has(k)) cache.set(k, new THREE.MeshStandardMaterial({ color, map: grime(rough > 0.9), roughness: rough, metalness: 0 }));
  return cache.get(k);
}
export function concrete(color = 0xb9b4a8) { return matte(color, 0.92); }
export function cloth(color) { return matte(color, 0.95); }
export function rubber() { return matte(0x222324, 0.7); }
export function glass(color = 0x5a7c95) {
  const k = key('glass', color);
  if (!cache.has(k)) cache.set(k, new THREE.MeshPhysicalMaterial({ color, roughness: 0.08, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05, reflectivity: 0.8 }));
  return cache.get(k);
}
export function glow(color, intensity = 2.2) {
  const k = key('glow', color, intensity);
  if (!cache.has(k)) cache.set(k, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.3 }));
  return cache.get(k);
}

// ---------- geometry helpers. Positions are given as the centre of the bottom face (y = base). ----------
export function box(w, h, d, mat, r = 0.02, x = 0, y = 0, z = 0) {
  r = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
  const g = r > 0.002 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y + h / 2, z);
  return m;
}
export function cyl(rt, rb, h, mat, seg = 28, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y + h / 2, z);
  return m;
}
// bevelled cylinder via lathe: profile points [r, y]
export function lathe(points, mat, seg = 36) {
  const g = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
// a cylinder with bevelled top and bottom edges
export function bcyl(r, h, mat, bev = 0.02, seg = 32) {
  const b = Math.min(bev, r * 0.4, h * 0.4);
  const pts = [[0, 0], [r - b, 0], [r - b * 0.3, b * 0.3], [r, b], [r, h - b], [r - b * 0.3, h - b * 0.3], [r - b, h], [0, h]];
  return lathe(pts, mat, seg);
}
export function sphere(r, mat, x = 0, y = 0, z = 0, seg = 24) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)), mat);
  m.position.set(x, y, z);
  return m;
}
// tube along an axis: a horizontal barrel pointing +Z by default (length l), centred at its breech
export function barrel(r, l, mat, seg = 18) {
  const g = new THREE.CylinderGeometry(r, r, l, seg);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, l / 2);
  return new THREE.Mesh(g, mat);
}
// extrude a 2D shape (points in x,z plane) upward by h with a bevel
export function extrude(pts, h, mat, bev = 0.015) {
  const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, h - 2 * bev), bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 24 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, bev, 0);
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
export function torus(R, r, mat, seg = 36) {
  const g = new THREE.TorusGeometry(R, r, 10, seg);
  g.rotateX(Math.PI / 2);
  return new THREE.Mesh(g, mat);
}
export function group(...kids) { const g = new THREE.Group(); for (const k of kids) if (k) g.add(k); return g; }
export function at(o, x, y, z) { o.position.set(x, y, z); return o; }
export function rotY(o, a) { o.rotation.y = a; return o; }

// sandbag: squashed rounded box
export function sandbag(mat, l = 0.16) {
  const g = new RoundedBoxGeometry(l, 0.07, 0.085, 3, 0.03);
  return new THREE.Mesh(g, mat);
}
export { THREE, mergeVertices };
