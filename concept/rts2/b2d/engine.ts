// Hand-painted "rendered model" engine: plain 2D canvas, no 3D library.
// Every object is built from boxes, frusta, spheres, domes and flat faces in a local frame
// (X east, Y south, Z up, units = tiles), turned by an orthographic camera that looks from the
// south-south-west and from above, so a box shows its top, its west face and its south face.
// The ground stays a top-down plane: an object only borrows the board position of its anchor.
// Lighting: one sun in the north-west, Lambert + sky fill + optional Blinn specular, computed per
// face (flat faces) or per gradient stop (curved faces, sampled from the true surface normals).

export type V3 = [number, number, number];
export type G = CanvasRenderingContext2D;
export const TAU = Math.PI * 2;

// ---------- colour ----------
const rgbCache = new Map<string, [number, number, number]>();
export function rgbOf(hex: string): [number, number, number] {
  let c = rgbCache.get(hex);
  if (!c) {
    const h = hex.replace('#', '');
    c = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    rgbCache.set(hex, c);
  }
  return c;
}
export function css(c: number[], a = 1): string {
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return a >= 1 ? `rgb(${f(c[0])},${f(c[1])},${f(c[2])})` : `rgba(${f(c[0])},${f(c[1])},${f(c[2])},${a})`;
}
export function mixc(a: string, b: string, t: number): string {
  const A = rgbOf(a), B = rgbOf(b);
  const f = (i: number) => Math.round(A[i] + (B[i] - A[i]) * t).toString(16).padStart(2, '0');
  return '#' + f(0) + f(1) + f(2);
}
export function rgba(hex: string, a: number) { return css(rgbOf(hex), a); }
export function rng(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- camera and sun ----------
export const CAM = { az: 0, el: 0, ca: 1, sa: 0, sE: 1, cE: 0, VC: [0, 0, 1] as V3 };
export function setCamera(azDeg: number, elDeg: number) {
  CAM.az = (azDeg * Math.PI) / 180; CAM.el = (elDeg * Math.PI) / 180;
  CAM.ca = Math.cos(CAM.az); CAM.sa = Math.sin(CAM.az);
  CAM.sE = Math.sin(CAM.el); CAM.cE = Math.cos(CAM.el);
  CAM.VC = [-CAM.sa * CAM.cE, CAM.ca * CAM.cE, CAM.sE];
  HALF = norm3([SUN[0] + CAM.VC[0], SUN[1] + CAM.VC[1], SUN[2] + CAM.VC[2]]);
}
export function norm3(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
export const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// Shading sun: north-west and high, swung a little west so the faces the camera sees get modelled light.
export const SUN: V3 = norm3([-0.6, -0.24, 0.74]);
export const SHX = -SUN[0] / SUN[2], SHY = -SUN[1] / SUN[2];
let HALF: V3 = [0, 0, 1];
setCamera(30, 50);

// ---------- render state ----------
export const R = {
  g: null as unknown as G,
  gs: null as G | null, // shadow layer (opaque black silhouettes, blurred later)
  pass: 'draw' as 'draw' | 'shadow',
  S: 78, OX: 0, OY: 0,
  detail: 1, // 1 = board scale, >1 portraits (more texture, finer lines)
};
const o = { x: 0, y: 0, c: 1, s: 0, k: 1, z: 0 };
export function at(x: number, y: number, yaw = 0, k = 1, z = 0) { o.x = x; o.y = y; o.c = Math.cos(yaw); o.s = Math.sin(yaw); o.k = k; o.z = z; }
export function getFrame() { return { ...o }; }
export function setFrame(f: typeof o) { Object.assign(o, f); }
// Yaw that turns local +X towards the world ground direction (dx, dy).
export function yawTo(dx: number, dy: number) { return Math.atan2(dy, dx); }
// World yaw whose turned projection points along the top-down screen direction (dx, dy):
// used for things that move along or aim across the flat board, so they line up with it on screen.
export function yawScreen(dx: number, dy: number) {
  const u = dx, v = dy / CAM.sE;
  return Math.atan2(u * CAM.sa + v * CAM.ca, u * CAM.ca - v * CAM.sa);
}

// local -> world offset from anchor (tiles)
export function Wl(X: number, Y: number, Z: number): V3 { const k = o.k; return [(X * o.c - Y * o.s) * k, (X * o.s + Y * o.c) * k, Z * k + o.z]; }
export function Nl(n: V3): V3 { return [n[0] * o.c - n[1] * o.s, n[0] * o.s + n[1] * o.c, n[2]]; }
export function scrW(w: V3): [number, number] {
  const u = w[0] * CAM.ca + w[1] * CAM.sa, v = -w[0] * CAM.sa + w[1] * CAM.ca;
  return [(o.x + u) * R.S + R.OX, (o.y + v * CAM.sE - w[2] * CAM.cE) * R.S + R.OY];
}
export function P(X: number, Y: number, Z: number): [number, number] { return scrW(Wl(X, Y, Z)); }
// point dropped onto the ground along the sun ray
// Shadows fall to the screen south-east (the ground is top-down), whatever the object's turned frame.
export const SHS = { x: 0.44, y: 0.36 };
export function Pg(X: number, Y: number, Z: number): [number, number] {
  const w = Wl(X, Y, Z);
  return shW(w);
}
export function shW(w: V3): [number, number] {
  const p = scrW([w[0], w[1], 0]);
  return [p[0] + w[2] * SHS.x * R.S, p[1] + w[2] * SHS.y * R.S];
}
export function depthL(X: number, Y: number, Z: number) { return dot3(Wl(X, Y, Z), CAM.VC); }
// project a world ground point (top-down board coords, tiles) to screen
export function boardPx(x: number, y: number): [number, number] { return [x * R.S + R.OX, y * R.S + R.OY]; }

// ---------- materials and lighting ----------
export interface Mat { c: string; spec?: number; pw?: number; tex?: number; emis?: number; ao?: number }
export function M(c: string, op: Partial<Mat> = {}): Mat { return { c, ...op }; }
export function lightN(n: V3): number { return dot3(n, SUN); }
// shade a colour for a world-space normal
export function shadeW(mat: Mat, n: V3, mul = 1): number[] {
  const base = rgbOf(mat.c);
  if (mat.emis && mat.emis >= 1) return [base[0], base[1], base[2]];
  const d = dot3(n, SUN);
  const amb = 0.56 + 0.1 * (n[2] * 0.5 + 0.5);
  const dif = Math.max(0, d) * 0.58;
  const bounce = Math.max(0, -n[2]) * 0.06 + Math.max(0, -d) * 0.04;
  let r = base[0] * (amb * 0.92 + dif * 1.06 + bounce) * mul;
  let gg = base[1] * (amb * 0.97 + dif * 1.0 + bounce * 0.95) * mul;
  let b = base[2] * (amb * 1.05 + dif * 0.92 + bounce * 0.8) * mul;
  if (mat.spec) {
    const s = mat.spec * Math.pow(Math.max(0, dot3(n, HALF)), mat.pw ?? 30) * 255;
    r += s; gg += s * 0.98; b += s * 0.94;
  }
  if (mat.emis) { r += (base[0] - r) * mat.emis; gg += (base[1] - gg) * mat.emis; b += (base[2] - b) * mat.emis; }
  return [r, gg, b];
}
export function shadeL(mat: Mat, nLocal: V3, mul = 1) { return css(shadeW(mat, norm3(Nl(nLocal)), mul)); }
export function visibleW(n: V3) { return dot3(n, CAM.VC) > 1e-4; }

// ---------- surface texture ----------
let noisePat: CanvasPattern | null = null;
let noiseCv: HTMLCanvasElement | null = null;
function noisePattern(): CanvasPattern {
  if (noisePat) return noisePat;
  const n = 256;
  noiseCv = document.createElement('canvas'); noiseCv.width = n; noiseCv.height = n;
  const q = noiseCv.getContext('2d')!;
  const im = q.createImageData(n, n);
  const r = rng(77);
  // speckle + soft blotches
  const bl = new Float32Array(n * n);
  for (let k = 0; k < 140; k++) {
    const cx = r() * n, cy = r() * n, rad = 3 + r() * 14, v = (r() - 0.5) * 0.8;
    for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) {
      const d = Math.hypot(x, y) / rad; if (d > 1) continue;
      const px = ((cx + x) | 0 + n) % n, py = ((cy + y) | 0 + n) % n;
      bl[((py + n) % n) * n + ((px + n) % n)] += v * (1 - d) * (1 - d);
    }
  }
  for (let i = 0; i < n * n; i++) {
    const v = 128 + (r() - 0.5) * 70 + bl[i] * 60;
    im.data[i * 4] = v; im.data[i * 4 + 1] = v; im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255;
  }
  q.putImageData(im, 0, 0);
  noisePat = R.g.createPattern(noiseCv, 'repeat')!;
  return noisePat;
}
export function texture(amount: number) {
  if (amount <= 0) return;
  const g = R.g;
  g.save(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = Math.min(1, amount);
  g.fillStyle = noisePattern(); g.fill(); g.restore();
}

// ---------- low-level path helpers ----------
function pathPts(pts: [number, number][]) {
  const g = R.g; g.beginPath();
  for (let i = 0; i < pts.length; i++) { const p = pts[i]; if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }
  g.closePath();
}
export function hull2(p: [number, number][]): [number, number][] {
  const pts = p.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const cr = (O: number[], A: number[], B: number[]) => (A[0] - O[0]) * (B[1] - O[1]) - (A[1] - O[1]) * (B[0] - O[0]);
  const lo: [number, number][] = [], up: [number, number][] = [];
  for (const q of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = pts.length - 1; i >= 0; i--) { const q = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
// shadow of a set of local points (convex hull on the ground)
export function shadowPts(pts: V3[]) {
  if (R.pass !== 'shadow' || !R.gs) return;
  const h = hull2(pts.map((q) => Pg(q[0], q[1], q[2])));
  const gs = R.gs; gs.beginPath(); h.forEach(([x, y], i) => (i ? gs.lineTo(x, y) : gs.moveTo(x, y))); gs.closePath(); gs.fillStyle = '#000'; gs.fill();
}
const lw = (f: number) => Math.max(0.5, (R.S / 78) * f);

// ---------- primitives ----------
export interface FaceOpt { ao?: number; tex?: number; hi?: boolean; grad?: number; noShadow?: boolean; out?: V3; mul?: number }
// Flat polygon face in local coordinates. Returns screen points if drawn.
export function face(pts: V3[], mat: Mat, op: FaceOpt = {}): [number, number][] | null {
  if (R.pass === 'shadow') { if (!op.noShadow) shadowPts(pts); return null; }
  const a = Wl(...pts[0]), b = Wl(...pts[1]), c = Wl(...pts[pts.length - 1]);
  let n = norm3(cross3([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]));
  if (op.out) { const ow = Nl(op.out); if (dot3(n, ow) < 0) n = [-n[0], -n[1], -n[2]]; if (!visibleW(n)) return null; }
  else if (!visibleW(n)) { n = [-n[0], -n[1], -n[2]]; if (!visibleW(n)) return null; }
  const sp = pts.map((q) => P(q[0], q[1], q[2]));
  const g = R.g;
  pathPts(sp);
  const base = shadeW(mat, n, op.mul ?? 1);
  const ao = op.ao ?? mat.ao ?? 0;
  let zmin = Infinity, zmax = -Infinity;
  for (const q of pts) { zmin = Math.min(zmin, q[2]); zmax = Math.max(zmax, q[2]); }
  if (ao > 0 && zmax - zmin > 1e-3 && Math.abs(n[2]) < 0.9) {
    // ambient darkening towards the lower edge of a wall
    let ymin = Infinity, ymax = -Infinity; for (const p of sp) { ymin = Math.min(ymin, p[1]); ymax = Math.max(ymax, p[1]); }
    const gr = g.createLinearGradient(0, ymin, 0, ymax);
    gr.addColorStop(0, css(base.map((v) => v * 1.04)));
    gr.addColorStop(0.55, css(base));
    gr.addColorStop(1, css(base.map((v) => v * (1 - ao))));
    g.fillStyle = gr;
  } else if (op.grad) {
    // gentle diagonal falloff across flat tops (light comes from the upper left)
    let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
    for (const p of sp) { xmin = Math.min(xmin, p[0]); xmax = Math.max(xmax, p[0]); ymin = Math.min(ymin, p[1]); ymax = Math.max(ymax, p[1]); }
    const gr = g.createLinearGradient(xmin, ymin, xmax, ymax);
    gr.addColorStop(0, css(base.map((v) => v * (1 + op.grad! * 0.5))));
    gr.addColorStop(1, css(base.map((v) => v * (1 - op.grad! * 0.5))));
    g.fillStyle = gr;
  } else g.fillStyle = css(base);
  g.fill();
  // hairline in the same colour closes anti-aliasing seams between neighbouring faces
  g.strokeStyle = g.fillStyle; g.lineWidth = 0.6; g.stroke();
  const t = op.tex ?? mat.tex ?? 0.22;
  if (t > 0) { pathPts(sp); texture(t); }
  return sp;
}
export function edgeLine(a: V3, b: V3, col: string, alpha: number, width = 1) {
  if (R.pass !== 'draw') return;
  const g = R.g; const A = P(...a), B = P(...b);
  g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]);
  g.strokeStyle = rgba(col, alpha); g.lineWidth = lw(width); g.lineCap = 'round'; g.stroke();
}
// Engraved panel line: dark groove with a light lip below it.
export function groove(pts: V3[], alpha = 0.35, width = 0.8) {
  if (R.pass !== 'draw') return;
  const g = R.g; const sp = pts.map((q) => P(q[0], q[1], q[2]));
  const d = lw(0.6);
  g.beginPath(); sp.forEach((p, i) => (i ? g.lineTo(p[0], p[1] + d) : g.moveTo(p[0], p[1] + d)));
  g.strokeStyle = `rgba(255,250,235,${alpha * 0.5})`; g.lineWidth = lw(width); g.stroke();
  g.beginPath(); sp.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  g.strokeStyle = `rgba(10,14,20,${alpha})`; g.lineWidth = lw(width); g.stroke();
}

export interface BoxOpt { top?: Mat; side?: Mat; ao?: number; bevel?: number; tex?: number; noShadow?: boolean; noTop?: boolean }
// Axis-aligned (in local frame) box. Bevel adds a lit rim on the upper edges.
export function box(x0: number, y0: number, z0: number, w: number, d: number, h: number, mat: Mat, op: BoxOpt = {}) {
  const x1 = x0 + w, y1 = y0 + d, z1 = z0 + h;
  const v: V3[] = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  if (R.pass === 'shadow') { if (!op.noShadow) shadowPts(v); return; }
  const sd = op.side ?? mat, tp = op.top ?? mat;
  const ao = op.ao ?? (z0 < 0.02 ? 0.28 : 0.14);
  const fo = { ao, tex: op.tex };
  const sides: [V3[], V3][] = [
    [[v[3], v[2], v[6], v[7]], [0, 1, 0]],
    [[v[1], v[0], v[4], v[5]], [0, -1, 0]],
    [[v[2], v[1], v[5], v[6]], [1, 0, 0]],
    [[v[0], v[3], v[7], v[4]], [-1, 0, 0]],
  ];
  const vis: boolean[] = [];
  for (const [f, n] of sides) {
    const nw = Nl(n); const isV = visibleW(nw); vis.push(isV);
    if (isV) face(f, sd, fo);
  }
  if (!op.noTop) face([v[4], v[5], v[6], v[7]], tp, { tex: op.tex, grad: 0.16 });
  // bevel highlight along the top edges of visible walls, strongest on lit walls
  const bv = op.bevel ?? 0.55;
  if (bv > 0) {
    const tops: [V3, V3][] = [[v[7], v[6]], [v[4], v[5]], [v[6], v[5]], [v[7], v[4]]];
    sides.forEach(([, n], i) => {
      if (!vis[i]) return;
      const l = Math.max(0.25, lightN(Nl(n)) + 0.6);
      edgeLine(tops[i][0], tops[i][1], '#fffbee', bv * 0.6 * l, 1);
    });
    // vertical corner between two visible walls
    const corners: [number, number, V3, V3][] = [[0, 2, v[2], v[6]], [0, 3, v[3], v[7]], [1, 2, v[1], v[5]], [1, 3, v[0], v[4]]];
    for (const [a, b, p, q] of corners) if (vis[a] && vis[b]) edgeLine(p, q, '#fffbee', bv * 0.35, 0.8);
  }
}

// Generic convex prism: polygon (local XY, counter- or clockwise) extruded from z0 to z1.
export function prism(poly: [number, number][], z0: number, z1: number, mat: Mat, op: BoxOpt = {}) {
  const pts: V3[] = [];
  for (const [x, y] of poly) pts.push([x, y, z0], [x, y, z1]);
  if (R.pass === 'shadow') { if (!op.noShadow) shadowPts(pts); return; }
  const n = poly.length;
  // orientation
  let area = 0; for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const sgn = area > 0 ? 1 : -1;
  const ao = op.ao ?? (z0 < 0.02 ? 0.28 : 0.14);
  const top: V3[] = [];
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    const nx = (b[1] - a[1]) * sgn, ny = -(b[0] - a[0]) * sgn;
    const nn = norm3([nx, ny, 0]);
    if (visibleW(Nl(nn))) {
      face([[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]], op.side ?? mat, { ao, tex: op.tex });
      const l = Math.max(0.2, lightN(Nl(nn)) + 0.6);
      if ((op.bevel ?? 0.5) > 0) edgeLine([a[0], a[1], z1], [b[0], b[1], z1], '#fffbee', (op.bevel ?? 0.5) * 0.6 * l, 1);
    }
    top.push([a[0], a[1], z1]);
  }
  if (!op.noTop) face(top, op.top ?? mat, { tex: op.tex, grad: 0.16 });
}

// Frustum / cylinder / tube between local points a and b with radii ra, rb. Smoothly shaded side.
export interface CylOpt { capA?: boolean; capB?: boolean; capMat?: Mat; tex?: number; noShadow?: boolean; seg?: number; aoA?: number; rim?: number }
export function frustum(a: V3, b: V3, ra: number, rb: number, mat: Mat, op: CylOpt = {}) {
  const aw = Wl(...a), bw = Wl(...b);
  const ax = norm3([bw[0] - aw[0], bw[1] - aw[1], bw[2] - aw[2]]);
  // two unit vectors perpendicular to the axis (world)
  let p1 = cross3(ax, [0, 0, 1]); if (Math.hypot(...p1) < 1e-3) p1 = cross3(ax, [1, 0, 0]);
  p1 = norm3(p1); const p2 = norm3(cross3(ax, p1));
  const seg = op.seg ?? 28;
  const k = o.k;
  const ring = (c: V3, r: number): V3[] => {
    const out: V3[] = [];
    for (let i = 0; i < seg; i++) {
      const t = (i / seg) * TAU, cs = Math.cos(t) * r * k, sn = Math.sin(t) * r * k;
      out.push([c[0] + p1[0] * cs + p2[0] * sn, c[1] + p1[1] * cs + p2[1] * sn, c[2] + p1[2] * cs + p2[2] * sn]);
    }
    return out;
  };
  const RA = ring(aw, ra), RB = ring(bw, rb);
  if (R.pass === 'shadow') {
    if (op.noShadow || !R.gs) return;
    const h = hull2(RA.concat(RB).map(shW));
    const gs = R.gs; gs.beginPath(); h.forEach(([x, y], i) => (i ? gs.lineTo(x, y) : gs.moveTo(x, y))); gs.closePath(); gs.fillStyle = '#000'; gs.fill();
    return;
  }
  const g = R.g;
  const SA = RA.map(scrW), SB = RB.map(scrW);
  const facingB = dot3(ax, CAM.VC) > 0;
  const openFace = facingB ? op.capB === false : op.capA === false;
  let sil: [number, number][];
  if (openFace) {
    // only the camera-facing half of the mantle (the open end is attached to something)
    const V0 = CAM.VC, va0 = dot3(V0, ax);
    let w0 = norm3([V0[0] - va0 * ax[0], V0[1] - va0 * ax[1], V0[2] - va0 * ax[2]]);
    if (Math.abs(va0) > 0.999) w0 = p1;
    const q0 = norm3(cross3(ax, w0));
    const half = (c: V3, r: number, rev: boolean) => {
      const out: [number, number][] = [];
      for (let i = 0; i <= 16; i++) {
        const t = -Math.PI / 2 + (i / 16) * Math.PI;
        const rr = r * k, cs = Math.cos(t) * rr, sn = Math.sin(t) * rr;
        out.push(scrW([c[0] + w0[0] * cs + q0[0] * sn, c[1] + w0[1] * cs + q0[1] * sn, c[2] + w0[2] * cs + q0[2] * sn]));
      }
      return rev ? out.reverse() : out;
    };
    sil = half(aw, ra, false).concat(half(bw, rb, true));
  } else sil = hull2(SA.concat(SB));
  // gradient across the silhouette, perpendicular to the projected axis
  const V = CAM.VC;
  const va = dot3(V, ax);
  let w = norm3([V[0] - va * ax[0], V[1] - va * ax[1], V[2] - va * ax[2]]);
  if (Math.abs(va) > 0.999) w = p1;
  const pp = norm3(cross3(ax, w));
  const slope = Math.atan2(ra - rb, Math.hypot(bw[0] - aw[0], bw[1] - aw[1], bw[2] - aw[2]) / k);
  const cb = Math.cos(slope), sb = Math.sin(slope);
  const mid: V3 = [(aw[0] + bw[0]) / 2, (aw[1] + bw[1]) / 2, (aw[2] + bw[2]) / 2];
  const rm = ((ra + rb) / 2) * k;
  const s0 = scrW([mid[0] - pp[0] * rm, mid[1] - pp[1] * rm, mid[2] - pp[2] * rm]);
  const s1 = scrW([mid[0] + pp[0] * rm, mid[1] + pp[1] * rm, mid[2] + pp[2] * rm]);
  const gr = g.createLinearGradient(s0[0], s0[1], s1[0], s1[1]);
  const N = 12;
  for (let i = 0; i <= N; i++) {
    const t = -Math.PI / 2 + (i / N) * Math.PI;
    const nh: V3 = [w[0] * Math.cos(t) + pp[0] * Math.sin(t), w[1] * Math.cos(t) + pp[1] * Math.sin(t), w[2] * Math.cos(t) + pp[2] * Math.sin(t)];
    const n = norm3([nh[0] * cb + ax[0] * sb, nh[1] * cb + ax[1] * sb, nh[2] * cb + ax[2] * sb]);
    const rimDark = 1 - (op.rim ?? 0.12) * Math.pow(Math.abs(Math.sin(t)), 6);
    gr.addColorStop((Math.sin(t) + 1) / 2, css(shadeW(mat, n, rimDark)));
  }
  pathPts(sil); g.fillStyle = gr; g.fill();
  const tx = op.tex ?? mat.tex ?? 0.18;
  if (tx > 0) { pathPts(sil); texture(tx); }
  // ambient darkening near end a (where it meets the part it stands on)
  if (op.aoA) {
    const sa_ = scrW(aw), sb_ = scrW(bw);
    const ag = g.createLinearGradient(sa_[0], sa_[1], sa_[0] + (sb_[0] - sa_[0]) * 0.5, sa_[1] + (sb_[1] - sa_[1]) * 0.5);
    ag.addColorStop(0, `rgba(12,16,22,${op.aoA})`); ag.addColorStop(1, 'rgba(12,16,22,0)');
    pathPts(sil); g.fillStyle = ag; g.fill();
  }
  // caps
  const cm = op.capMat ?? mat;
  const capA = op.capA ?? true, capB = op.capB ?? true;
  if (capB && dot3(ax, V) > 0.01) { pathPts(SB); g.fillStyle = css(shadeW(cm, ax, 1.02)); g.fill(); if (tx > 0) texture(tx); capRim(SB); }
  if (capA && dot3(ax, V) < -0.01) { pathPts(SA); g.fillStyle = css(shadeW(cm, [-ax[0], -ax[1], -ax[2]])); g.fill(); capRim(SA); }
}
function capRim(sp: [number, number][]) {
  const g = R.g;
  // lit lip on the far (upper-left) half of the cap edge
  g.save(); pathPts(sp); g.strokeStyle = 'rgba(255,251,238,0.35)'; g.lineWidth = lw(0.9); g.stroke(); g.restore();
}
export function cyl(x: number, y: number, z0: number, r: number, h: number, mat: Mat, op: CylOpt = {}) {
  frustum([x, y, z0], [x, y, z0 + h], r, r, mat, op);
}
export function tube(a: V3, b: V3, r: number, mat: Mat, op: CylOpt = {}) { frustum(a, b, r, r, mat, op); }

// Sphere (or hemisphere when `dome`), smooth radial shading.
export function sphere(c: V3, r: number, mat: Mat, op: { dome?: boolean; squash?: number; noShadow?: boolean; tex?: number } = {}) {
  const cw = Wl(...c);
  const rr = r * o.k;
  const sq = op.squash ?? 1;
  if (R.pass === 'shadow') {
    if (op.noShadow || !R.gs) return;
    const pts: [number, number][] = [];
    for (let i = 0; i < 20; i++) {
      const t = (i / 20) * TAU;
      for (const zz of op.dome ? [0, 0.7, 1] : [-0.7, 0, 0.7]) {
        const rad = rr * Math.sqrt(1 - zz * zz);
        const w: V3 = [cw[0] + Math.cos(t) * rad, cw[1] + Math.sin(t) * rad, cw[2] + zz * rr * sq];
        pts.push(shW(w));
      }
    }
    const h = hull2(pts); const gs = R.gs; gs.beginPath(); h.forEach(([x, y], i) => (i ? gs.lineTo(x, y) : gs.moveTo(x, y))); gs.closePath(); gs.fillStyle = '#000'; gs.fill();
    return;
  }
  const g = R.g;
  const [cx, cy] = scrW(cw);
  const Rp = rr * R.S;
  // silhouette: circle (ortho), vertically scaled by squash for ellipsoids
  const ry = Rp * Math.sqrt(CAM.sE * CAM.sE * 0 + CAM.cE * CAM.cE * sq * sq + CAM.sE * CAM.sE);
  g.beginPath();
  if (op.dome) {
    // upper half-silhouette + front half of the base ellipse
    g.ellipse(cx, cy, Rp, ry, 0, Math.PI, 0, false);
    g.ellipse(cx, cy, Rp, Rp * CAM.sE, 0, 0, Math.PI, false);
  } else g.ellipse(cx, cy, Rp, ry, 0, 0, TAU);
  g.closePath();
  // diffuse hot spot where the surface faces the sun
  const hs: V3 = [cw[0] + SUN[0] * rr * 0.75, cw[1] + SUN[1] * rr * 0.75, cw[2] + SUN[2] * rr * 0.75 * sq];
  const [hx, hy] = scrW(hs);
  const gr = g.createRadialGradient(hx, hy, 0, cx + (cx - hx) * 0.15, cy + (cy - hy) * 0.15, Rp * 1.18);
  const lit = shadeW(mat, SUN), mid = shadeW(mat, norm3([CAM.VC[0], CAM.VC[1], CAM.VC[2]])), dk = shadeW(mat, norm3([-SUN[0], -SUN[1], 0.15]));
  gr.addColorStop(0, css(lit.map((v) => v * 1.06)));
  gr.addColorStop(0.35, css(lit.map((v, i) => (v + mid[i]) / 2)));
  gr.addColorStop(0.7, css(mid.map((v, i) => (v + dk[i]) / 2)));
  gr.addColorStop(0.92, css(dk));
  gr.addColorStop(1, css(dk.map((v) => v * 1.08)));
  g.fillStyle = gr; g.fill();
  if (mat.spec) {
    const hh: V3 = [cw[0] + HALF[0] * rr, cw[1] + HALF[1] * rr, cw[2] + HALF[2] * rr * sq];
    const [sx, sy] = scrW(hh);
    const sg = g.createRadialGradient(sx, sy, 0, sx, sy, Rp * 0.45);
    sg.addColorStop(0, `rgba(255,255,250,${0.75 * mat.spec})`); sg.addColorStop(1, 'rgba(255,255,250,0)');
    g.fillStyle = sg; g.fill();
  }
  const tx = op.tex ?? mat.tex ?? 0.15;
  if (tx > 0) texture(tx);
}

// Soft darkening blob in a local plane (contact shadow where parts meet or touch the ground).
export function contact(x: number, y: number, z: number, rx: number, ry: number, a = 0.35) {
  if (R.pass !== 'draw') return;
  const g = R.g; const [cx, cy] = P(x, y, z);
  const RX = rx * o.k * R.S, RY = ry * o.k * R.S * CAM.sE;
  g.save(); g.translate(cx, cy); g.scale(1, RY / RX);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, RX);
  gr.addColorStop(0, `rgba(14,18,24,${a})`); gr.addColorStop(0.6, `rgba(14,18,24,${a * 0.6})`); gr.addColorStop(1, 'rgba(14,18,24,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, RX, 0, TAU); g.fill(); g.restore();
}

// Draw arbitrary 2D content in a local plane through p spanned by local vectors u, v.
export function plane(p: V3, u: V3, v: V3, fn: (q: G) => void) {
  if (R.pass !== 'draw') return;
  const O = P(...p), U = P(p[0] + u[0], p[1] + u[1], p[2] + u[2]), Vv = P(p[0] + v[0], p[1] + v[1], p[2] + v[2]);
  const g = R.g; g.save(); g.transform(U[0] - O[0], U[1] - O[1], Vv[0] - O[0], Vv[1] - O[1], O[0], O[1]); fn(g); g.restore();
}

// Parts drawn back to front by camera depth (each entry: local centre, drawer)
export function parts(list: [V3, () => void][]) {
  if (R.pass === 'shadow') { list.forEach(([, f]) => f()); return; }
  list.map(([p, fn]) => ({ d: depthL(p[0], p[1], p[2]), fn })).sort((a, b) => a.d - b.d).forEach((q) => q.fn());
}

// Glow (additive) at a screen point
export function glow(x: number, y: number, r: number, col: string, a = 1) {
  const g = R.g;
  g.save(); g.globalCompositeOperation = 'lighter';
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, rgba(mixc(col, '#ffffff', 0.55), a)); gr.addColorStop(0.25, rgba(col, a * 0.55)); gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore();
}

// ---------- shadow layer management ----------
export function beginShadows(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  R.gs = c.getContext('2d')!; R.pass = 'shadow';
  return c;
}
export function endShadows(c: HTMLCanvasElement, blur: number, alpha: number, tint = '#16222c') {
  R.pass = 'draw'; R.gs = null;
  const g = R.g;
  // tint the silhouettes, then blur them onto the ground
  const t = document.createElement('canvas'); t.width = c.width; t.height = c.height;
  const q = t.getContext('2d')!;
  q.drawImage(c, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = tint; q.fillRect(0, 0, t.width, t.height);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = alpha; g.filter = `blur(${blur}px)`; g.drawImage(t, 0, 0);
  g.restore();
}
