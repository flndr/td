// Ground character of the Modern board: mown lawn as the calm base (faint mowing stripes), and beside the
// road what the modern countryside has there: a ripe wheat field with tractor tramlines and a hedge, a
// ploughed field in straight furrows, an asphalt yard with painted bays, concrete aprons and tracks with
// expansion joints. All low contrast, close to the lawn's darkness, so towers read on every tile.
// Every function paints into the ground painter T (terrain.js) with T.fn; positions in board tiles.
import * as K from '../../kit/index.js';
const { smoothstep, fbm2, noise2, hash2, mix, clamp } = K;

// signed distance to a rounded rectangle [x0, y0, x1, y1] with corner radius r (negative inside)
function rectSD(x, y, [x0, y0, x1, y1], r = 0.08) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hx = (x1 - x0) / 2 - r, hy = (y1 - y0) / 2 - r;
  const qx = Math.abs(x - cx) - hx, qy = Math.abs(y - cy) - hy;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}
const lerp3 = (c, t, k) => { if (k <= 0) return; c[0] += (t[0] - c[0]) * k; c[1] += (t[1] - c[1]) * k; c[2] += (t[2] - c[2]) * k; };
const grain = (gx, gy) => (noise2(gx * 0.55, gy * 0.55) - 0.5) * 0.7 + (hash2(gx, gy) - 0.5) * 0.6;

/** Faint mowing stripes over the whole lawn: bands about 0.45 tile wide running north-south, lighter and
 * a touch yellower on one pass, darker on the return. amount 0..1. */
export function mowStripes(T, amount = 1) {
  T.fn((x, y, c) => {
    const u = x / 0.45 + (fbm2(x * 0.3, y * 0.3 + 40, 2) - 0.5) * 0.25;
    const band = smoothstep(0.12, 0.0, Math.abs((u % 2 + 2) % 2 - 1) - 0.5) * 2 - 1; // +1 / -1 with soft edges
    const k = 0.045 * amount * band;
    c[0] *= 1 + k * 1.2; c[1] *= 1 + k; c[2] *= 1 + k * 0.6;
  });
}

/** Ripe wheat: straw-gold rows running east-west, a darker headland around the edge, pairs of tractor
 * tramlines every `tram` tiles, frayed slightly at the border. rect [x0, y0, x1, y1]. */
export function wheatField(T, rect, { tram = 0.9, seed = 0 } = {}) {
  const [x0, y0, x1, y1] = rect;
  T.fn((x, y, c, gx, gy) => {
    const d = rectSD(x, y, rect, 0.12) + (fbm2(x * 6 + seed, y * 6, 2) - 0.5) * 0.05;
    const w = smoothstep(0.02, -0.03, d);
    if (w <= 0) return;
    const n = fbm2(x * 0.9 + seed, y * 0.9 + 3, 3), gr = grain(gx, gy);
    let r = mix(86, 106, n) + gr * 20, g = mix(80, 96, n) + gr * 18, b = mix(46, 54, n) + gr * 12;
    // drill rows (fine, along x): every 0.055 tile, the gaps show darker
    const row = Math.abs(((y - y0) / 0.055) % 1 - 0.5) * 2;
    const gap = smoothstep(0.75, 1.0, row) * 0.18;
    r *= 1 - gap; g *= 1 - gap; b *= 1 - gap * 0.6;
    // lodged, greener patches
    const lodge = smoothstep(0.62, 0.72, fbm2(x * 1.6 + 70 + seed, y * 1.6, 3)) * 0.35;
    r = mix(r, 76, lodge); g = mix(g, 80, lodge); b = mix(b, 44, lodge);
    // headland: a band along the edge where the tractor turns, greener and darker
    const head = smoothstep(-0.2, -0.12, d) * 0.45;
    r = mix(r, 72, head); g = mix(g, 76, head); b = mix(b, 42, head);
    // tramlines: pairs of wheel tracks along x
    const v = (y - y0 - tram * 0.5) / tram, fv = v - Math.round(v);
    if (Math.abs(v) < (y1 - y0) / tram && x > x0 + 0.18 && x < x1 - 0.18) {
      const off = Math.abs(fv * tram);
      const t = smoothstep(0.022, 0.01, Math.abs(off - 0.085));
      r = mix(r, 70, t * 0.8); g = mix(g, 70, t * 0.8); b = mix(b, 46, t * 0.8);
    }
    lerp3(c, [r, g, b], w);
  });
}

/** Ploughed field: straight furrows along x every 0.07 tile, the ridge tops lit from the north-west,
 * dark brown soil; frayed border. */
export function ploughedField(T, rect, { seed = 0 } = {}) {
  const [, y0] = rect;
  T.fn((x, y, c, gx, gy) => {
    const d = rectSD(x, y, rect, 0.12) + (fbm2(x * 6 + seed, y * 6, 2) - 0.5) * 0.06;
    const w = smoothstep(0.03, -0.04, d);
    if (w <= 0) return;
    const n = fbm2(x * 1.1 + seed, y * 1.1, 3), gr = grain(gx, gy);
    const f = ((y - y0 + (noise2(x * 2, 5) - 0.5) * 0.02) / 0.07) % 1;
    const lit = smoothstep(0.1, 0.35, f) * smoothstep(0.75, 0.45, f); // north flank of each ridge
    const shade = smoothstep(0.6, 0.95, f);
    let r = mix(66, 80, n) + gr * 18 + lit * 14 - shade * 12, g = mix(56, 68, n) + gr * 16 + lit * 12 - shade * 11, b = mix(42, 50, n) + gr * 12 + lit * 9 - shade * 9;
    // weeds greening the edge
    const edge = smoothstep(-0.12, -0.02, d) * 0.4;
    r = mix(r, 54, edge); g = mix(g, 64, edge); b = mix(b, 38, edge);
    lerp3(c, [r, g, b], w);
  });
}

/** A clipped hedge along a polyline, painted flat: dark lumpy band with a lit north-west rim and a soft
 * shadow to the south-east (reads as a low hedgerow without standing on buildable tiles). */
export function hedge(T, pts, width = 0.09) {
  T.darken(pts.map(([x, y]) => [x + 0.05, y + 0.06]), width * 1.4, 0.35);
  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) segs.push([pts[i], pts[i + 1]]);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  T.fn((x, y, c, gx, gy) => {
    let best = 1e9, side = 0;
    for (const [[ax, ay], [bx, by]] of segs) {
      const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy || 1;
      const t = clamp(((x - ax) * vx + (y - ay) * vy) / l2);
      const dx = x - ax - vx * t, dy = y - ay - vy * t, dd = Math.hypot(dx, dy);
      if (dd < best) { best = dd; side = -(dx + dy); }
    }
    const lump = (fbm2(x * 9, y * 9, 2) - 0.5) * 0.04;
    const w = smoothstep(width / 2 + 0.01, width / 2 - 0.01, best + lump);
    if (w <= 0) return;
    const gr = grain(gx, gy), leaf = hash2(gx * 3, gy * 5);
    const rim = smoothstep(0, width / 2, side) * smoothstep(width / 2 + 0.01, width * 0.2, best); // lit north-west side
    let r = 30 + gr * 14 + rim * 26, g = 42 + gr * 16 + rim * 30, b = 26 + gr * 10 + rim * 14;
    if (leaf > 0.9) { r += 14; g += 18; b += 8; }
    lerp3(c, [r, g, b], w);
  }, Math.min(...xs) - width, Math.min(...ys) - width, Math.max(...xs) + width, Math.max(...ys) + width);
}

/** Concrete hardstanding: slabs with expansion joints every `joint` tiles, stains, worn edges. */
export function concreteApron(T, rect, { joint = 0.5, tone = 100, r = 0.06, fray = 0.04 } = {}) {
  const [x0, y0] = rect;
  T.fn((x, y, c, gx, gy) => {
    const d = rectSD(x, y, rect, r) + (fbm2(x * 7, y * 7 + 9, 2) - 0.5) * fray;
    const w = smoothstep(0.015, -0.015, d);
    if (w <= 0) return;
    const gr = grain(gx, gy), n = fbm2(x * 2.2, y * 2.2 + 30, 3);
    let v = tone + (n - 0.5) * 12 + gr * 10;
    const fu = ((x - x0) / joint) % 1, fv = ((y - y0) / joint) % 1;
    const j = Math.max(smoothstep(0.03, 0.0, Math.min(fu, 1 - fu) * joint), smoothstep(0.03, 0.0, Math.min(fv, 1 - fv) * joint));
    v -= j * 0.5 * 26;
    const stain = smoothstep(0.66, 0.8, fbm2(x * 1.8 + 11, y * 1.8, 3)) * 16;
    v -= stain;
    lerp3(c, [v * 1.0, v * 0.98, v * 0.93], w);
  });
}

/** Asphalt yard with faded white parking bays along its north edge and a yellow hatched box. */
export function asphaltYard(T, rect, { bays = 0.34, bayDepth = 0.5, hatch } = {}) {
  const [x0, y0, x1] = rect;
  T.fn((x, y, c, gx, gy) => {
    const d = rectSD(x, y, rect, 0.1) + (fbm2(x * 7, y * 7 - 5, 2) - 0.5) * 0.04;
    const w = smoothstep(0.015, -0.015, d);
    if (w <= 0) return;
    const gr = grain(gx, gy), n = fbm2(x * 2.6 + 3, y * 2.6, 3), sp = hash2(gx, gy);
    let v = 76 + (n - 0.5) * 16 + gr * 10;
    const oil = smoothstep(0.68, 0.8, fbm2(x * 3 + 21, y * 3, 3)) * 10;
    v -= oil;
    let col = [v, v, v + 2];
    // grass and moss creeping in along cracks and the edges
    const weed = Math.max(smoothstep(-0.16, -0.02, d), smoothstep(0.016, 0.004, Math.abs(noise2(x * 5 + 3, y * 5) - 0.5))) * (hash2(gx >> 1, gy >> 1) > 0.45 ? 0.5 : 0.15);
    col = [mix(col[0], 54, weed), mix(col[1], 64, weed), mix(col[2], 42, weed)];
    // gravel shoulder at the border
    const sh = smoothstep(-0.07, -0.0, d);
    col = [mix(col[0], 104 + gr * 20, sh * 0.7), mix(col[1], 100 + gr * 20, sh * 0.7), mix(col[2], 92 + gr * 18, sh * 0.7)];
    // bays along the north edge: a long back line and short separators
    const by = y - y0;
    if (by > 0.1 && by < 0.1 + bayDepth && x > x0 + 0.12 && x < x1 - 0.12) {
      const fx = ((x - x0 - 0.12) / bays) % 1;
      const sep = smoothstep(0.012, 0.005, Math.min(fx, 1 - fx) * bays);
      const back = smoothstep(0.012, 0.005, Math.abs(by - 0.1));
      const m = Math.max(sep, back) * (sp > 0.18 ? 0.55 : 0.2);
      col = [mix(col[0], 176, m), mix(col[1], 174, m), mix(col[2], 164, m)];
    }
    if (hatch) { // yellow box with diagonal hatching (keep clear)
      const hd = rectSD(x, y, hatch, 0.01);
      const outline = smoothstep(0.012, 0.004, Math.abs(hd));
      const diag = hd < 0 ? smoothstep(0.012, 0.004, Math.abs((((x + y) / 0.14) % 1) - 0.5) * 0.14 - 0.0) : 0;
      const m = Math.max(outline, diag * 0.85) * (sp > 0.15 ? 0.5 : 0.2);
      col = [mix(col[0], 176, m), mix(col[1], 148, m), mix(col[2], 58, m)];
    }
    lerp3(c, col, w);
  });
}

/** A concrete farm track (two wheel strips with grass between) along a polyline. */
export function farmTrack(T, pts, { gauge = 0.17, strip = 0.075 } = {}) {
  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) segs.push([pts[i], pts[i + 1]]);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), m = gauge / 2 + strip;
  T.fn((x, y, c, gx, gy) => {
    let best = 1e9, along = 0;
    for (const [[ax, ay], [bx, by]] of segs) {
      const vx = bx - ax, vy = by - ay, l = Math.hypot(vx, vy) || 1;
      const t = clamp(((x - ax) * vx + (y - ay) * vy) / (l * l));
      const dd = Math.hypot(x - ax - vx * t, y - ay - vy * t);
      if (dd < best) { best = dd; along = t * l; }
    }
    const s = Math.abs(best - gauge / 2);
    const w = smoothstep(strip / 2 + 0.01, strip / 2 - 0.01, s + (hash2(gx >> 1, gy >> 1) - 0.5) * 0.01);
    if (w <= 0) return;
    const gr = grain(gx, gy);
    let v = 104 + gr * 12 - ((along / 0.4) % 1 < 0.04 ? 16 : 0);
    lerp3(c, [v, v * 0.98, v * 0.92], w);
    void m;
  }, Math.min(...xs) - m, Math.min(...ys) - m, Math.max(...xs) + m, Math.max(...ys) + m);
}
