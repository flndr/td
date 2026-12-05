// Procedural ground, seen straight from above, painted per pixel from layered value noise and
// distance fields (road, stream), then finished with canvas details (markings, tufts, pebbles).
import { rng, TAU, SUN } from './engine';

// ---------- noise ----------
export function makeNoise(seed: number) {
  const r = rng(seed);
  const perm = new Uint16Array(512); const val = new Float32Array(256);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  for (let i = 0; i < 256; i++) val[i] = r();
  return (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const X = xi & 255, Y = yi & 255;
    const a = val[perm[perm[X] + Y]], b = val[perm[perm[X + 1] + Y]];
    const c = val[perm[perm[X] + Y + 1]], d = val[perm[perm[X + 1] + Y + 1]];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
export type Noise = ReturnType<typeof makeNoise>;
export function fbm(n: Noise, x: number, y: number, oct: number, gain = 0.5) {
  let s = 0, a = 1, f = 1, t = 0;
  for (let i = 0; i < oct; i++) { s += n(x * f + i * 17.3, y * f - i * 9.1) * a; t += a; a *= gain; f *= 2.03; }
  return s / t;
}
const sm = (e0: number, e1: number, x: number) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// ---------- distance to a dense polyline, bucketed ----------
export class DistField {
  cell: number; cols: number; rows: number; buckets: number[][];
  xs: number[]; ys: number[]; ts: number[]; // ts: arc parameter per sample
  constructor(pts: [number, number][], cell: number, W: number, H: number, pad = 2) {
    this.cell = cell; this.cols = Math.ceil((W + pad * 2) / cell); this.rows = Math.ceil((H + pad * 2) / cell);
    this.buckets = Array.from({ length: this.cols * this.rows }, () => []);
    this.xs = []; this.ys = []; this.ts = [];
    let acc = 0;
    pts.forEach(([x, y], i) => {
      if (i) acc += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]);
      this.xs.push(x); this.ys.push(y); this.ts.push(acc);
      const c = Math.floor((x + pad) / cell), r = Math.floor((y + pad) / cell);
      if (c >= 0 && r >= 0 && c < this.cols && r < this.rows) this.buckets[r * this.cols + c].push(i);
    });
    this.pad = pad;
  }
  pad: number;
  // returns [distance, index of nearest sample]
  near(x: number, y: number, maxCells = 2): [number, number] {
    const c0 = Math.floor((x + this.pad) / this.cell), r0 = Math.floor((y + this.pad) / this.cell);
    let best = 1e9, bi = -1;
    for (let r = r0 - maxCells; r <= r0 + maxCells; r++) {
      if (r < 0 || r >= this.rows) continue;
      for (let c = c0 - maxCells; c <= c0 + maxCells; c++) {
        if (c < 0 || c >= this.cols) continue;
        const b = this.buckets[r * this.cols + c];
        for (let k = 0; k < b.length; k++) {
          const i = b[k]; const dx = this.xs[i] - x, dy = this.ys[i] - y; const d = dx * dx + dy * dy;
          if (d < best) { best = d; bi = i; }
        }
      }
    }
    return [Math.sqrt(best), bi];
  }
}
export function catmull(pts: [number, number][], step = 0.03): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// ---------- terrain spec ----------
export interface Blob { x: number; y: number; r: number; k?: number }
export interface TerrainSpec {
  seed: number;
  road?: [number, number][]; roadHalf?: number; // dense centre line (tiles)
  stream?: [number, number][]; // dense centre line
  aprons: Blob[]; // worn dirt/concrete under structures
  earth: Blob[]; // bare earth patches
  ridge?: (x: number, y: number) => number; // 0..1 rocky mask
  shade?: Blob[]; // darker lusher grass (under tree clumps)
  hqPad?: [number, number, number, number]; // concrete forecourt rect
}
export interface View { x0: number; y0: number; S: number; w: number; h: number }

const C = {
  grassA: [70, 94, 44], grassB: [84, 106, 50], grassC: [60, 82, 40], grassDry: [112, 112, 70],
  earth: [134, 112, 80], earthD: [112, 92, 64], gravel: [150, 140, 120],
  asph: [84, 86, 88], asphD: [66, 68, 72], asphL: [112, 112, 110],
  mud: [96, 84, 64], water: [50, 90, 112], waterDeep: [34, 66, 90], waterShal: [92, 124, 126],
  rock: [138, 132, 120], rockD: [104, 98, 90], rockL: [176, 170, 156],
  conc: [158, 154, 144],
};

export function paintTerrain(g: CanvasRenderingContext2D, spec: TerrainSpec, view: View) {
  const { S, w: Wp, h: Hp } = view;
  const im = g.createImageData(Wp, Hp);
  const d = im.data;
  const N1 = makeNoise(spec.seed), N2 = makeNoise(spec.seed + 1), N3 = makeNoise(spec.seed + 2), N4 = makeNoise(spec.seed + 3);
  const rnd = rng(spec.seed + 9);
  const roadDF = spec.road ? new DistField(spec.road, 0.35, 12, 16) : null;
  const strDF = spec.stream ? new DistField(spec.stream, 0.35, 12, 16) : null;
  const half = spec.roadHalf ?? 0.36;
  const H = new Float32Array(Wp * Hp); // height for relief shading
  const col = new Float32Array(Wp * Hp * 3);
  const wet = new Float32Array(Wp * Hp); // 1 = water surface (skips relief)
  const rock = new Float32Array(Wp * Hp);
  const px2t = 1 / S;
  for (let py = 0; py < Hp; py++) {
    for (let px = 0; px < Wp; px++) {
      const x = view.x0 + (px + 0.5) * px2t, y = view.y0 + (py + 0.5) * px2t;
      const i = py * Wp + px;
      // --- grass ---
      const lo = fbm(N1, x * 0.35, y * 0.35, 3);
      const mi = fbm(N2, x * 1.6, y * 1.6, 3);
      const hi = N3(px * 0.45 * 78 / S, py * 0.45 * 78 / S); // ~2px grain in board pixels
      const hi2 = N4(px * 1.3 * 78 / S, py * 1.1 * 78 / S);
      let r = lerp(C.grassA[0], C.grassB[0], sm(0.35, 0.7, lo)), gg = lerp(C.grassA[1], C.grassB[1], sm(0.35, 0.7, lo)), b = lerp(C.grassA[2], C.grassB[2], sm(0.35, 0.7, lo));
      const dark = sm(0.55, 0.3, mi) * 0.6;
      r = lerp(r, C.grassC[0], dark); gg = lerp(gg, C.grassC[1], dark); b = lerp(b, C.grassC[2], dark);
      const dry = sm(0.62, 0.8, fbm(N4, x * 0.5 + 40, y * 0.5, 3)) * 0.55;
      r = lerp(r, C.grassDry[0], dry); gg = lerp(gg, C.grassDry[1], dry); b = lerp(b, C.grassDry[2], dry);
      const fine = ((Math.imul(px * 73856093 ^ py * 19349663, 2654435761) >>> 0) / 4294967296 - 0.5);
      const speck = fine > 0.47 ? 0.18 : fine < -0.47 ? -0.16 : 0;
      let tex = (hi - 0.5) * 0.08 + (hi2 - 0.5) * 0.1 + fine * 0.14 + speck;
      let h = (lo - 0.5) * 0.18 + (mi - 0.5) * 0.05 + (hi - 0.5) * 0.012;
      // lush shade under tree clumps
      if (spec.shade) for (const s of spec.shade) {
        const dd = Math.hypot(x - s.x, y - s.y) / s.r; if (dd < 1.4) { const t = sm(1.3, 0.4, dd + (mi - 0.5) * 0.6) * 0.5; r = lerp(r, 62, t); gg = lerp(gg, 92, t); b = lerp(b, 42, t); }
      }
      // --- bare earth patches and aprons ---
      const edgeN = (fbm(N2, x * 4.5, y * 4.5, 3) - 0.5);
      let e = 0;
      for (const p of spec.earth) { const dd = Math.hypot((x - p.x) / (p.k ?? 1), y - p.y) / p.r; if (dd < 1.6) e = Math.max(e, sm(1.0, 0.55, dd + edgeN * 0.9)); }
      let ap = 0;
      for (const p of spec.aprons) { const dd = Math.hypot(x - p.x, y - p.y) / p.r; if (dd < 1.6) ap = Math.max(ap, sm(1.0, 0.7, dd + edgeN * 0.7)); }
      if (spec.hqPad) { const [a0, b0, a1, b1] = spec.hqPad; const dd = Math.max(a0 - x, x - a1, b0 - y, y - b1); ap = Math.max(ap, sm(0.25, -0.05, dd + edgeN * 0.35)); }
      const ea = Math.max(e, ap);
      if (ea > 0) {
        const pe = fbm(N3, x * 3, y * 3, 2);
        const er = lerp(C.earth[0], C.earthD[0], pe), eg = lerp(C.earth[1], C.earthD[1], pe), eb = lerp(C.earth[2], C.earthD[2], pe);
        // grass tufts survive in the patch
        const tuft = sm(0.62, 0.72, N4(x * 9, y * 9)) * (1 - ea) * 1.5;
        const t = ea * (1 - Math.min(1, tuft));
        r = lerp(r, er, t); gg = lerp(gg, eg, t); b = lerp(b, eb, t);
        tex += (N3(px * 0.9 * 78 / S + 300, py * 0.9 * 78 / S) - 0.5) * 0.18 * t;
        h -= 0.03 * t;
      }
      // --- stream ---
      if (strDF) {
        const [ds] = strDF.near(x, y, 3);
        const sn = (fbm(N2, x * 3.2, y * 3.2, 3) - 0.5);
        const bank = sm(0.5, 0.18, ds + sn * 0.25);
        if (bank > 0) {
          // pebbly grey-brown bank and dark wet mud at the water line
          const pb = N4(px * 0.7 * 78 / S, py * 0.7 * 78 / S);
          const br = lerp(C.mud[0], C.rock[0], pb * 0.7), bg = lerp(C.mud[1], C.rock[1], pb * 0.7), bb = lerp(C.mud[2], C.rock[2], pb * 0.7);
          const t = bank * (1 - sm(0.55, 0.7, N1(x * 7, y * 7)) * (1 - bank) * 2);
          r = lerp(r, br, Math.max(0, t)); gg = lerp(gg, bg, Math.max(0, t)); b = lerp(b, bb, Math.max(0, t));
          tex += (pb - 0.5) * 0.25 * bank;
          h -= bank * 0.12 + sm(0.3, 0.1, ds) * 0.1;
        }
        const wt = sm(0.2, 0.15, ds + sn * 0.07);
        if (wt > 0) {
          const depth = sm(0.17, 0.02, ds + sn * 0.05);
          let wr = lerp(C.waterShal[0], C.water[0], depth), wg = lerp(C.waterShal[1], C.water[1], depth), wb = lerp(C.waterShal[2], C.water[2], depth);
          const flow = fbm(N3, x * 9 + y * 4, y * 3 - x * 2.5, 4);
          const sparkle = sm(0.68, 0.78, flow) * 0.5;
          wr = lerp(wr, 196, sparkle * 0.6); wg = lerp(wg, 220, sparkle * 0.6); wb = lerp(wb, 224, sparkle * 0.6);
          wr = lerp(wr, C.waterDeep[0], sm(0.4, 0.2, flow) * depth * 0.6); wg = lerp(wg, C.waterDeep[1], sm(0.4, 0.2, flow) * depth * 0.6); wb = lerp(wb, C.waterDeep[2], sm(0.4, 0.2, flow) * depth * 0.6);
          r = lerp(r, wr, wt); gg = lerp(gg, wg, wt); b = lerp(b, wb, wt);
          tex = lerp(tex, 0, wt);
          wet[i] = wt;
        }
      }
      // --- road ---
      if (roadDF) {
        const [dr] = roadDF.near(x, y, 3);
        const rn = (fbm(N1, x * 5, y * 5, 3) - 0.5);
        // worn shoulder: gravel and dirt fading into grass
        const sh = sm(half + 0.26, half + 0.02, dr + rn * 0.3 + (N4(x * 11, y * 11) - 0.5) * 0.12);
        if (sh > 0) {
          const gv = N3(px * 0.8 * 78 / S + 77, py * 0.8 * 78 / S);
          const sr = lerp(C.earthD[0], C.gravel[0], gv * 0.6), sg = lerp(C.earthD[1], C.gravel[1], gv * 0.6), sb = lerp(C.earthD[2], C.gravel[2], gv * 0.6);
          const t = sh * 0.85 * (1 - sm(0.55, 0.7, N4(x * 8, y * 8)) * (1 - sh) * 2.2);
          r = lerp(r, sr, Math.max(0, t)); gg = lerp(gg, sg, Math.max(0, t)); b = lerp(b, sb, Math.max(0, t));
          tex += (gv - 0.5) * 0.2 * sh;
        }
        // asphalt with a slightly ragged edge
        const as = sm(half + 0.012, half - 0.012, dr + rn * 0.03);
        if (as > 0) {
          const patch = fbm(N2, x * 1.3 + 5, y * 1.3, 3);
          let ar = lerp(C.asph[0], C.asphD[0], sm(0.5, 0.75, patch) * 0.6), ag = lerp(C.asph[1], C.asphD[1], sm(0.5, 0.75, patch) * 0.6), ab = lerp(C.asph[2], C.asphD[2], sm(0.5, 0.75, patch) * 0.6);
          // wheel tracks (lighter, polished) in each lane
          const tr = Math.exp(-((dr - 0.09) ** 2) / 0.0012) + Math.exp(-((dr - 0.26) ** 2) / 0.0012);
          const tw = tr * 0.16 * (0.6 + N1(x * 2, y * 2) * 0.6);
          ar = lerp(ar, C.asphL[0], tw); ag = lerp(ag, C.asphL[1], tw); ab = lerp(ab, C.asphL[2], tw);
          // edge wear lightens near the shoulder
          const ew = sm(half - 0.08, half, dr) * 0.3;
          ar = lerp(ar, 120, ew); ag = lerp(ag, 114, ew); ab = lerp(ab, 104, ew);
          r = lerp(r, ar, as); gg = lerp(gg, ag, as); b = lerp(b, ab, as);
          const agg = N3(px * 1.7 * 78 / S + 900, py * 1.7 * 78 / S);
          tex = lerp(tex, (agg - 0.5) * 0.22 + (hi - 0.5) * 0.08, as);
        }
      }
      // --- rocky ridge: outcrops from a ridged heightfield, grass in the gaps ---
      if (spec.ridge) {
        const m = spec.ridge(x, y);
        if (m > 0.001) {
          const rn = fbm(N4, x * 2.2, y * 2.2, 4);
          const ridged = 1 - Math.abs(fbm(N1, x * 2.1 + 11, y * 2.1, 5) * 2 - 1);
          const mm = sm(0.05, 0.6, m + (rn - 0.5) * 0.6);
          // rock where the ridged field is high enough for this mask level
          const rockH = sm(0.72 - mm * 0.2, 0.88 - mm * 0.15, ridged * 0.7 + rn * 0.4) * mm;
          const hh = rockH * (0.5 + ridged * 0.6 + fbm(N3, x * 7, y * 7, 3) * 0.35) + mm * 0.15;
          h += hh * 0.9;
          const scree = sm(0.2, 0.8, mm) * 0.55 * sm(0.35, 0.6, N4(x * 6 + 3, y * 6));
          r = lerp(r, 118, scree); gg = lerp(gg, 108, scree); b = lerp(b, 88, scree);
          const rk = sm(0.05, 0.25, rockH);
          const rc = fbm(N2, x * 6, y * 6, 3);
          const rr = lerp(C.rockD[0], C.rockL[0], rc), rg = lerp(C.rockD[1], C.rockL[1], rc), rb = lerp(C.rockD[2], C.rockL[2], rc);
          r = lerp(r, rr, rk); gg = lerp(gg, rg, rk); b = lerp(b, rb, rk);
          tex += (N3(px * 1.1 * 78 / S, py * 1.1 * 78 / S) - 0.5) * 0.14 * rk;
          rock[i] = rk;
        }
      }
      H[i] = h;
      col[i * 3] = r * (1 + tex); col[i * 3 + 1] = gg * (1 + tex); col[i * 3 + 2] = b * (1 + tex);
    }
  }
  // relief: light from the sun direction on the heightfield
  const lx = SUN[0], ly = SUN[1], lz = SUN[2];
  const amp = S * 0.75;
  for (let py = 0; py < Hp; py++) {
    for (let px = 0; px < Wp; px++) {
      const i = py * Wp + px;
      const hx = (H[py * Wp + Math.min(Wp - 1, px + 1)] - H[py * Wp + Math.max(0, px - 1)]) * amp * 0.5 * (78 / S);
      const hy = (H[Math.min(Hp - 1, py + 1) * Wp + px] - H[Math.max(0, py - 1) * Wp + px]) * amp * 0.5 * (78 / S);
      const nx = -hx, ny = -hy, nz = 1; const nl = Math.hypot(nx, ny, nz);
      const dl = (nx * lx + ny * ly + nz * lz) / nl;
      let sh = 0.42 + 0.6 * Math.max(0, dl) / lz * 0.98;
      sh = lerp(sh, 1, wet[i] * 0.85);
      if (rock[i] > 0 || H[i] < 0.5) {
        // march towards the sun: darken where a higher outcrop blocks it
        let occl = 0; const h0 = H[i];
        for (let k = 2; k < 28; k += 2) {
          const qx = Math.round(px + lx / Math.hypot(lx, ly) * k), qy = Math.round(py + ly / Math.hypot(lx, ly) * k);
          if (qx < 0 || qy < 0 || qx >= Wp || qy >= Hp) break;
          const rise = H[qy * Wp + qx] - h0 - (k * (78 / S) / 78) * (lz / Math.hypot(lx, ly)) * 1.1;
          if (rise > 0) { occl = Math.max(occl, Math.min(1, rise * 12)); }
        }
        sh *= 1 - occl * 0.38;
      }
      d[i * 4] = Math.min(255, col[i * 3] * sh);
      d[i * 4 + 1] = Math.min(255, col[i * 3 + 1] * sh);
      d[i * 4 + 2] = Math.min(255, col[i * 3 + 2] * sh);
      d[i * 4 + 3] = 255;
    }
  }
  g.putImageData(im, 0, 0);
  void rnd; void TAU;
  return { H, roadDF, strDF };
}
