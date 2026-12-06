// Surface detail that is geometry or a painted decal rather than a shader pattern: stencils and
// markings of our own invention, hazard bands, rivet and bolt rows, vents, hatches, lamps.
// Panel seams, grime, rust, patina and edge wear come from materials.js and the renderer; use these
// for the few deliberate marks that make a model read as a manufactured object.
//
// Rule: markings are plain shapes, numbers and stripes. No letters spelling words, no emblems, no
// faction or national symbols, nothing copied from any game or army.
import { THREE, rng } from './core.js';
import { box, cyl, group } from './shapes.js';
import { surface } from './materials.js';

const texCache = new Map();
function canvasTex(key, w, h, draw) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  texCache.set(key, t);
  return t;
}

const css = (c) => '#' + c.toString(16).padStart(6, '0');

/**
 * Stencil artwork drawn into a canvas. kind:
 *  'number'   o.text: digits only (e.g. '07'), stencil-cut
 *  'chevron'  o.n: count of chevrons pointing up
 *  'arrow'    single arrow pointing up
 *  'stripes'  diagonal hazard stripes (o.c2 second colour)
 *  'triangle' warning triangle with a bar
 *  'target'   two rings and a dot
 *  'bars'     o.n vertical tally bars
 *  'band'     solid band with thin edge lines
 *  'grid'     small vent / grille
 */
function drawStencil(x, W, H, kind, color, o) {
  x.clearRect(0, 0, W, H);
  x.fillStyle = css(color); x.strokeStyle = css(color);
  const r = rng(o.seed ?? 3);
  if (kind === 'number') {
    x.font = `900 ${Math.round(H * 0.86)}px "DejaVu Sans Mono", monospace`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(String(o.text ?? '01').replace(/[^0-9]/g, ''), W / 2, H * 0.54);
    // stencil bridges
    x.globalCompositeOperation = 'destination-out';
    x.fillRect(0, H * 0.47, W, H * 0.07);
    x.globalCompositeOperation = 'source-over';
  } else if (kind === 'chevron') {
    const n = o.n ?? 2;
    x.lineWidth = H / (n * 3.2); x.lineJoin = 'miter';
    for (let i = 0; i < n; i++) { const y = H * (0.3 + i * 0.6 / n); x.beginPath(); x.moveTo(W * 0.12, y + H * 0.22); x.lineTo(W / 2, y); x.lineTo(W * 0.88, y + H * 0.22); x.stroke(); }
  } else if (kind === 'arrow') {
    x.beginPath(); x.moveTo(W / 2, H * 0.08); x.lineTo(W * 0.9, H * 0.5); x.lineTo(W * 0.64, H * 0.5); x.lineTo(W * 0.64, H * 0.92);
    x.lineTo(W * 0.36, H * 0.92); x.lineTo(W * 0.36, H * 0.5); x.lineTo(W * 0.1, H * 0.5); x.closePath(); x.fill();
  } else if (kind === 'stripes') {
    x.fillStyle = css(o.c2 ?? 0x1b1b1b); x.fillRect(0, 0, W, H);
    x.fillStyle = css(color);
    const s = H * 0.9;
    for (let i = -2; i < W / s + 2; i++) { x.beginPath(); x.moveTo(i * s * 2, H); x.lineTo(i * s * 2 + s, H); x.lineTo(i * s * 2 + s + H, 0); x.lineTo(i * s * 2 + H, 0); x.fill(); }
  } else if (kind === 'triangle') {
    x.lineWidth = H * 0.1; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(W / 2, H * 0.1); x.lineTo(W * 0.92, H * 0.88); x.lineTo(W * 0.08, H * 0.88); x.closePath(); x.stroke();
    x.fillRect(W * 0.46, H * 0.36, W * 0.08, H * 0.28); x.fillRect(W * 0.46, H * 0.7, W * 0.08, H * 0.08);
  } else if (kind === 'target') {
    x.lineWidth = H * 0.09;
    for (const rr of [0.42, 0.25]) { x.beginPath(); x.arc(W / 2, H / 2, H * rr, 0, 7); x.stroke(); }
    x.beginPath(); x.arc(W / 2, H / 2, H * 0.08, 0, 7); x.fill();
  } else if (kind === 'bars') {
    const n = o.n ?? 3;
    for (let i = 0; i < n; i++) x.fillRect(W * (0.15 + i * 0.7 / n), H * 0.12, W * 0.42 / n, H * 0.76);
  } else if (kind === 'band') {
    x.fillRect(0, H * 0.18, W, H * 0.64);
    x.fillRect(0, 0, W, H * 0.07); x.fillRect(0, H * 0.93, W, H * 0.07);
  } else if (kind === 'grid') {
    x.fillStyle = '#111'; x.fillRect(0, 0, W, H);
    x.fillStyle = css(color);
    for (let i = 0; i < 6; i++) x.fillRect(0, H * (i / 6) + H * 0.04, W, H * 0.06);
  }
  // wear: knock small holes out of the paint
  if (o.worn !== false && kind !== 'stripes' && kind !== 'grid') {
    x.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 26; i++) { x.globalAlpha = 0.4 + r() * 0.6; x.beginPath(); x.arc(r() * W, r() * H, 0.5 + r() * W * 0.025, 0, 7); x.fill(); }
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  }
}

/**
 * A painted stencil or marking: a thin plane w x h facing +Z, centred on its origin.
 * Place it 0.002 in front of a face. color: paint colour. Example: K.at(K.stencil('number', 0.08, 0.05, 0xe8e0c8, {text: '27'}), 0, 0.2, 0.152)
 */
export function stencil(kind, w, h, color = 0xe8e2cc, o = {}) {
  const pxH = 64, pxW = Math.max(16, Math.round(pxH * w / h));
  const key = JSON.stringify([kind, pxW, pxH, color, o]);
  const tex = canvasTex(key, pxW, pxH, (x, W, H) => drawStencil(x, W, H, kind, color, o));
  const m = new THREE.MeshStandardMaterial({ map: tex, transparent: false, alphaTest: 0.5, roughness: 0.7, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.userData = { edge: 0, wear: 0 };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  mesh.userData.noShadow = true;
  return mesh;
}
/** Hazard band material (yellow and black diagonal stripes) for tanks and barriers; wraps around cylinders. */
export function hazardMat(c1 = 0xd9aa1c, c2 = 0x1c1c1c, repeat = 3) {
  const key = 'hz' + c1 + c2 + repeat;
  const tex = canvasTex(key, 128, 32, (x, W, H) => drawStencil(x, W, H, 'stripes', c1, { c2 }));
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(repeat, 1);
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });
  m.userData = { edge: 1, wear: 0.6 };
  return m;
}
/** A row of rivets or bolt heads from a to b ([x, y, z]), facing direction normal ('x'|'y'|'z' with sign). */
export function rivets(a, b, n, mat, r = 0.007, normal = '+z') {
  const g = group();
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), mat);
    m.position.set(...p);
    const ax = normal[1], s = normal[0] === '-' ? -1 : 1;
    if (ax === 'x') m.rotation.z = -s * Math.PI / 2; else if (ax === 'z') m.rotation.x = s * Math.PI / 2; else if (s < 0) m.rotation.x = Math.PI;
    g.add(m);
  }
  return g;
}
/** Bolts around a circle of radius R at height y (flanges, turret rings, pads). */
export function boltRing(R, y, n, mat, r = 0.01) {
  const g = group();
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; g.add(cyl(r, r, r * 0.9, mat, 6, Math.cos(a) * R, y, Math.sin(a) * R)); }
  return g;
}
/** Louvred vent box on a surface (w x h, depth d), facing +Z. */
export function vent(w, h, d, mat, slatMat) {
  const g = group(box(w, h, d, mat, 0.005));
  const n = Math.max(2, Math.round(h / 0.022));
  for (let i = 0; i < n; i++) { const s = box(w * 0.86, 0.006, 0.01, slatMat, 0.002, 0, h * 0.12 + i * h * 0.76 / (n - 1) - 0.003, d / 2 + 0.002); s.rotation.x = -0.4; g.add(s); }
  return g;
}
/** Round hatch with a hinge, lying flat (top of turrets, tanks, roofs). */
export function hatch(r, mat, hingeMat) {
  const g = group(cyl(r, r * 1.04, 0.014, mat, 16));
  g.add(box(r * 0.9, 0.012, 0.02, hingeMat, 0.004, 0, 0.012, -r * 0.8));
  g.add(cyl(r * 0.12, r * 0.12, 0.012, hingeMat, 8, r * 0.4, 0.014, 0.0));
  return g;
}
/** Small lamp: housing with an emissive lens facing +Z. */
export function lamp(r, housingMat, color = 0xfff1c8, intensity = 2) {
  const g = group(cyl(r, r, r * 1.2, housingMat, 10));
  g.children[0].rotation.x = Math.PI / 2;
  const lens = cyl(r * 0.8, r * 0.8, 0.004, surface('plain', color, { emissive: color, emissiveIntensity: intensity, grime: 0, edge: 0.2 }), 10);
  lens.rotation.x = Math.PI / 2; lens.position.set(0, r, r * 0.62);
  g.children[0].position.set(0, r, 0);
  g.add(lens);
  return g;
}
/** Scattered small clutter (crates, jerrycans, sacks) around a ring: returns a group. */
export function clutter(items, R, seed = 1) {
  const g = group(), r = rng(seed);
  items.forEach((it, i) => { const a = (i + r() * 0.5) / items.length * Math.PI * 2; it.position.x += Math.cos(a) * R; it.position.z += Math.sin(a) * R; it.rotation.y = r() * 6; g.add(it); });
  return g;
}
