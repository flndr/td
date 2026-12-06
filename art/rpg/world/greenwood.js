// COPY of the board function of art/ages/future/board.js (the Greenwood board in the Future Age) for the tower
// RPG world bake at high resolution. The scenery models are imported unchanged from the old age; only the
// ground painting is copied, because it indexed its own snapshot with the old board's 78 px per tile.
// Changes against the original: that index uses T.ppt; the planted beds' shrub and flower masks use fractal
// noise in tiles (the value noise of the original showed square cells when painted at twice the resolution).
//
// Greenwood in the Future Age, in daylight: the same ground centuries on, landscaped. Trimmed turf,
// ceramic paving, translucent floor panels with conduits beneath, the lane a dark glass maglev guideway
// with light strips and guide rails between pale ceramic kerbs. The city shield wall runs along the top
// edge, torn open by a rift where the lane enters; the arcology's shield generator stands over the lane
// at the bottom as the defended gate, with a low perimeter wall, hanging-garden terraces, a landing pad
// with a parked craft and crystal spires in the margins.
import * as K from '../../kit/index.js';
import { shieldWall, riftEdge, debris, spire, cluster, terrace, landingPad, habitat, greenhouse, crystalGrove, perimeterWall, gate } from '../../ages/future/board.js';
const { THREE, clamp, smoothstep, mix, hash2, noise2, fbm2 } = K;

// turf: the grass palette a touch cooler and more even (mown)
// turf: lighter and cooler than the other ages' grass, even (mown), still natural
const TURF = { c: [[40, 56, 47], [50, 67, 56], [61, 77, 64]], blade: [110, 122, 102], dark: [24, 36, 29], dry: [80, 90, 70] };

// the garden city's ground plan (tiles): ceramic footpaths, round plazas with a basin at their centre,
// planted beds and one water channel. About half of the ground stays plain turf.
const PATHS = [
  [[2.6, -0.6], [3.0, 0.3], [3.6, 0.85], [4.6, 1.35], [6.4, 1.5], [8.7, 1.45], [9.5, 2.0]],
  [[9.5, 2.0], [9.5, 6.9], [9.5, 11.9]],
  [[-0.4, 3.55], [1.8, 3.6], [3.3, 3.95], [4.05, 3.95]],
  [[9.5, 6.95], [8.0, 7.15], [6.6, 7.6]],
  [[-0.4, 10.0], [2.0, 10.0], [4.0, 9.55], [5.9, 9.55], [7.4, 9.65], [8.2, 9.65]],
  [[4.95, 12.6], [5.9, 13.05], [6.9, 13.05], [8.0, 12.6], [9.5, 11.9]],
];
const PLAZAS = [[3.6, 0.85, 0.5], [2.0, 10.0, 0.55], [6.9, 13.05, 0.42], [9.5, 6.95, 0.4]];
// planted beds: rounded rectangles [x0, y0, x1, y1, corner]
const BEDS = [[4.0, 3.62, 6.9, 4.28, 0.3], [5.2, 10.05, 7.6, 10.5, 0.22], [2.4, 12.55, 3.6, 13.35, 0.3], [0.25, 6.3, 0.75, 7.6, 0.24], [6.3, 0.15, 7.1, 0.45, 0.14]];
// the water channel
const CANAL = [[2.15, 6.45], [3.6, 6.5], [4.8, 6.75], [5.6, 7.2], [6.6, 7.6]];

function rrDist(x, y, [x0, y0, x1, y1, r]) {
  // signed distance to a rounded rectangle (negative inside)
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hx = (x1 - x0) / 2 - r, hy = (y1 - y0) / 2 - r;
  const qx = Math.abs(x - cx) - hx, qy = Math.abs(y - cy) - hy;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

/** Distance (tiles) from a board point to a sampled line {xs, ys}, via a bucket grid (exact within 1 tile). */
function lineDistance(line) {
  const xs = line.xs, ys = line.ys, G = 1, grid = new Map();
  for (let i = 0; i < xs.length; i++) { const k = Math.floor(xs[i] / G) + ',' + Math.floor(ys[i] / G); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); }
  return (x, y) => {
    const cx = Math.floor(x / G), cy = Math.floor(y / G);
    let best = 1e9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const L = grid.get((cx + a) + ',' + (cy + b)); if (!L) continue;
      for (const i of L) { const d = (xs[i] - x) ** 2 + (ys[i] - y) ** 2; if (d < best) best = d; }
    }
    return Math.sqrt(best);
  };
}

/** Distance (tiles) from any board point to the lane centre line, via a bucket grid of path samples. */
function laneDistance(path) {
  const xs = path.px, ys = path.py, G = 1, grid = new Map();
  for (let i = 0; i < xs.length; i++) { const k = Math.floor(xs[i] / G) + ',' + Math.floor(ys[i] / G); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); }
  // extend straight off both edges
  const ext = [[1.5, -1.5, 1.5, 0], [4.5, 14, 4.5, 15.5]];
  return (x, y) => {
    const cx = Math.floor(x / G), cy = Math.floor(y / G);
    let best = 1e9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const L = grid.get((cx + a) + ',' + (cy + b)); if (!L) continue;
      for (const i of L) { const d = (xs[i] - x) ** 2 + (ys[i] - y) ** 2; if (d < best) best = d; }
    }
    let d = Math.sqrt(best);
    for (const [ax, ay, , by] of ext) if (y >= Math.min(ay, by) && y <= Math.max(ay, by)) d = Math.min(d, Math.abs(x - ax));
    return d;
  };
}

export default async function board(B) {
  const T = B.ground;
  T.base(TURF, { calm: 0.85, grain: 0.85 });
  // mowing bands: very faint broad stripes, and a few darker garden beds
  T.fn((x, y, c) => {
    const band = Math.sin((x + y * 0.05) * Math.PI * 2) > 0 ? 1 : -1;
    const k = band * 2.2 * (0.6 + 0.4 * noise2(x * 0.7, y * 0.7));
    c[0] += k; c[1] += k * 1.2; c[2] += k;
  });
  T.patches([
    { x: 8.3, y: 0.7, r: 0.45, ry: 0.3, kind: 'moss', strength: 0.55 },
    { x: 8.4, y: 9.9, r: 0.35, kind: 'moss', strength: 0.5 },
    { x: 4.6, y: 13.2, r: 0.4, ry: 0.28, kind: 'moss', strength: 0.45 },
    { x: 6.9, y: 3.9, r: 0.35, kind: 'moss', strength: 0.45 },
  ]);

  // planted beds: dark soil edged in ceramic, low shrubs and muted flowers
  const FLOWERS = [[138, 128, 152], [168, 160, 132], [150, 110, 108], [118, 130, 156]];
  for (const [i, R] of BEDS.entries()) {
    T.fn((x, y, c, gx, gy) => {
      const sd = rrDist(x, y, R);
      const w = smoothstep(0.02, -0.01, sd);
      if (w <= 0) return;
      const gr = (hash2(gx, gy) - 0.5) * 10;
      let r = 42 + gr, g = 36 + gr, b = 30 + gr;
      // low clipped shrubs cover most of the bed
      const sl = fbm2(x * 30 + i * 50, y * 30, 3); // leaf clumps (was value noise on old pixels: square cells at 156 px/tile)
      const sh = smoothstep(0.36, 0.5, fbm2(x * 6 + i * 7, y * 6, 4));
      r = mix(r, 36 + sl * 18, sh); g = mix(g, 56 + sl * 24, sh); b = mix(b, 38 + sl * 14, sh);
      // flowers in a few soft drifts, muted colours
      const drift = smoothstep(0.58, 0.68, fbm2(x * 4 + i * 3, y * 4 + 9, 3));
      if (drift > 0) {
        const f = FLOWERS[i % 4];
        const t = drift * (hash2(gx * 7 + 3, gy * 3 + 1) > 0.45 ? 0.75 : 0.15);
        r = mix(r, f[0], t * 0.8); g = mix(g, f[1], t * 0.8); b = mix(b, f[2], t * 0.8);
      }
      // ceramic edging
      const kb = smoothstep(0.03, 0.012, Math.abs(sd + 0.02));
      r = mix(r, 122, kb); g = mix(g, 126, kb); b = mix(b, 126, kb);
      c[0] = mix(c[0], r, w); c[1] = mix(c[1], g, w); c[2] = mix(c[2], b, w);
    }, R[0] - 0.05, R[1] - 0.05, R[2] + 0.05, R[3] + 0.05);
  }
  // the water channel: still water between ceramic kerbs
  const canalD = lineDistance(K.catmull(CANAL, 16));
  T.fn((x, y, c, gx, gy) => {
    const d = canalD(x, y), WH = 0.075, KB = 0.04;
    if (d > WH + KB + 0.03) return;
    const sp = hash2(gx, gy);
    const kerb = smoothstep(WH + KB + 0.012, WH + KB - 0.005, d);
    let r = 120 + (sp - 0.5) * 8, g = 124 + (sp - 0.5) * 8, b = 124 + (sp - 0.5) * 8;
    if (d < WH) {
      const rip = smoothstep(0.55, 0.75, noise2(x * 14, y * 3)) * 18;
      r = 52 + rip; g = 78 + rip; b = 84 + rip;
      const shade = smoothstep(WH - 0.025, WH, d); r *= 1 - shade * 0.35; g *= 1 - shade * 0.35; b *= 1 - shade * 0.35;
    }
    c[0] = mix(c[0], r, kerb); c[1] = mix(c[1], g, kerb); c[2] = mix(c[2], b, kerb);
    // soft shade on the turf beside the kerb
    const s2 = smoothstep(WH + KB + 0.03, WH + KB + 0.005, d) * (1 - kerb) * 0.25; c[0] *= 1 - s2; c[1] *= 1 - s2; c[2] *= 1 - s2;
  }, 1.9, 6.1, 6.9, 7.9);
  // ceramic footpaths and round plazas: clean pale slabs with soft edges and a fine kerb line
  const pathD = PATHS.map((pts) => lineDistance(K.catmull(pts, 16)));
  const PW = 0.1;
  T.fn((x, y, c, gx, gy) => {
    let sd = 9, onPath = 9, plaza = null;
    for (const f of pathD) onPath = Math.min(onPath, f(x, y) - PW);
    sd = onPath;
    for (const P of PLAZAS) { const dd = Math.hypot(x - P[0], y - P[1]) - P[2]; if (dd < sd) { sd = dd; plaza = P; } }
    if (sd > 0.03) return;
    const w = smoothstep(0.022, -0.008, sd);
    const gr = (hash2(gx, gy) - 0.5) * 7 + (noise2(gx * 0.5, gy * 0.5) - 0.5) * 4;
    const dirt = smoothstep(0.6, 0.9, fbm2(x * 1.4 + 5, y * 1.4, 3)) * 9;
    let v0 = 114 + gr - dirt, seam = 0;
    if (plaza && sd < onPath - 0.01) {
      // radial slabs in rings
      const dx = x - plaza[0], dy = y - plaza[1], rr = Math.hypot(dx, dy), an = Math.atan2(dy, dx);
      const ring = rr / 0.12, fr = ring - Math.floor(ring), ns = 8 + Math.floor(ring) * 6;
      const fa = (an / (Math.PI * 2) + 0.5) * ns + Math.floor(ring) * 0.37, fA = fa - Math.floor(fa);
      seam = Math.max(smoothstep(0.08, 0.0, Math.min(fr, 1 - fr)), smoothstep(0.06, 0.0, Math.min(fA, 1 - fA)) * (rr > 0.2 ? 1 : 0));
      v0 += (hash2(Math.floor(ring), Math.floor(fa)) - 0.5) * 6;
      // a round basin at the centre
      if (rr < 0.16) {
        const rim = smoothstep(0.16, 0.15, rr) * smoothstep(0.1, 0.115, rr);
        const wat = smoothstep(0.105, 0.095, rr);
        const rip = smoothstep(0.6, 0.8, noise2(x * 20, y * 20)) * 14;
        let r = mix(v0 + 8, 52 + rip, wat), g = mix(v0 + 10, 80 + rip, wat), b = mix(v0 + 10, 86 + rip, wat);
        if (rim > 0) { r = mix(r, 132, rim); g = mix(g, 136, rim); b = mix(b, 136, rim); }
        c[0] = r; c[1] = g; c[2] = b; return;
      }
    } else {
      const u = x / 0.13, v = y / 0.13, fu = u - Math.floor(u), fv = v - Math.floor(v);
      seam = Math.max(smoothstep(0.06, 0.0, Math.min(fu, 1 - fu)), smoothstep(0.06, 0.0, Math.min(fv, 1 - fv))) * 0.7;
      v0 += (hash2(Math.floor(u), Math.floor(v) + 3) - 0.5) * 6;
    }
    let r = mix(v0, 84, seam * 0.5), g = mix(v0 + 3, 88, seam * 0.5), b = mix(v0 + 4, 88, seam * 0.5);
    const kerb = smoothstep(0.022, 0.008, Math.abs(sd + 0.018));
    r = mix(r, 134, kerb * 0.6); g = mix(g, 138, kerb * 0.6); b = mix(b, 138, kerb * 0.6);
    c[0] = mix(c[0], r, w); c[1] = mix(c[1], g, w); c[2] = mix(c[2], b, w);
    // a faint shadow line on the turf just outside the kerb
    const s2 = smoothstep(0.035, 0.01, sd) * (1 - w) * 0.2; c[0] *= 1 - s2; c[1] *= 1 - s2; c[2] *= 1 - s2;
  }, -0.5, -0.6, 10.5, 14.6);
  // ground under the three scenery plots: ceramic paving (north-east), the landing apron (south-west),
  // rock and gravel round the crystal grove (south-east)
  T.fn((x, y, c, gx, gy) => {
    const inNE = (y < 1 && x > 5) || (x > 9 && y < 2);
    const sd = inNE ? Math.min(y - 1 + 0.0, 0) : 0;
    const e = Math.min(x - 5, (x > 9 ? 2 : 1) - y);
    const w = smoothstep(-0.02, 0.08, e + (noise2(x * 5, y * 5) - 0.5) * 0.1);
    if (w <= 0 || y > 2) return;
    const u = x / 0.25, v = y / 0.25, fu = u - Math.floor(u), fv = v - Math.floor(v);
    const seam = Math.max(smoothstep(0.05, 0.0, Math.min(fu, 1 - fu)), smoothstep(0.05, 0.0, Math.min(fv, 1 - fv)));
    const v0 = 108 + (hash2(Math.floor(u), Math.floor(v) + 40) - 0.5) * 8 + (hash2(gx, gy) - 0.5) * 7 - smoothstep(0.55, 0.85, fbm2(x * 1.5, y * 1.5, 3)) * 12;
    const r = mix(v0, 80, seam * 0.5);
    c[0] = mix(c[0], r, w); c[1] = mix(c[1], r + 3, w); c[2] = mix(c[2], r + 4, w); void sd;
  }, 4.8, -0.6, 10.2, 2.1);
  T.fn((x, y, c, gx, gy) => {
    const e = Math.min(2 - x, y - 12);
    const w = smoothstep(-0.02, 0.08, e + (noise2(x * 5, y * 5) - 0.5) * 0.1);
    if (w <= 0) return;
    const u = x / 0.25, v = y / 0.25, fu = u - Math.floor(u), fv = v - Math.floor(v);
    const seam = Math.max(smoothstep(0.05, 0.0, Math.min(fu, 1 - fu)), smoothstep(0.05, 0.0, Math.min(fv, 1 - fv)));
    const v0 = 102 + (hash2(Math.floor(u), Math.floor(v) + 90) - 0.5) * 8 + (hash2(gx, gy) - 0.5) * 7 - smoothstep(0.5, 0.85, fbm2(x * 1.5 + 3, y * 1.5, 3)) * 14;
    const r = mix(v0, 78, seam * 0.5);
    c[0] = mix(c[0], r, w); c[1] = mix(c[1], r + 3, w); c[2] = mix(c[2], r + 4, w);
  }, -0.2, 11.8, 2.2, 14.6);
  T.patches([
    { x: 9.35, y: 13.4, r: 0.75, ry: 0.65, kind: 'rock', strength: 0.85 },
    { x: 9.5, y: 12.45, r: 0.45, ry: 0.4, kind: 'gravel', strength: 0.75 },
  ]);
  // scorched ground at the rift
  T.patches([{ x: 1.5, y: 0.1, r: 0.6, ry: 0.35, kind: 'scorch', strength: 0.5 }]);

  // ---- the guideway ----
  const snap = T.buf.slice();
  const HW = 0.31;
  T.road(B.path, { kind: 'glass', width: HW * 2, strip: [30, 38, 46] });
  T.road([[1.5, -1.4], [1.5, -0.2]], { kind: 'glass', width: HW * 2, strip: [30, 38, 46] });
  T.road([[4.5, 13.8], [4.5, 15.0]], { kind: 'glass', width: HW * 2, strip: [30, 38, 46] });
  T.rails(B.path, { gauge: 0.3 });
  T.rails([[1.5, -1.4], [1.5, -0.2]], { gauge: 0.3 });
  T.rails([[4.5, 13.8], [4.5, 15.0]], { gauge: 0.3 });
  // replace the earthy verge with ceramic kerbs and a clean edge into the turf
  const ld = laneDistance(B.path);
  T.fn((x, y, c, gx, gy) => {
    const d = ld(x, y);
    if (d < HW - 0.08 || d > HW + 0.7) return;
    const k = (Math.round((y + 0.5) * T.ppt - 0.5) * T.W + Math.round(x * T.ppt - 0.5)) * 3; // was 78: the old board's ppt
    const orig = [snap[k], snap[k + 1], snap[k + 2]];
    if (!(orig[0] >= 0)) return;
    const back = smoothstep(HW + 0.07, HW + 0.1, d) * (d < HW ? 0 : 1);
    for (let j = 0; j < 3; j++) c[j] = mix(c[j], orig[j], back);
    // kerb: pale ceramic band with joints, a dark gap against the glass
    const kb = smoothstep(HW + 0.085, HW + 0.07, d) * smoothstep(HW - 0.004, HW + 0.012, d);
    if (kb > 0) {
      const gr = (hash2(gx, gy) - 0.5) * 8;
      const kv = 128 + gr;
      c[0] = mix(c[0], kv, kb); c[1] = mix(c[1], kv + 2, kb); c[2] = mix(c[2], kv + 3, kb);
      const gap = smoothstep(0.012, 0.0, Math.abs(d - HW - 0.008));
      c[0] = mix(c[0], 34, gap * 0.8); c[1] = mix(c[1], 38, gap * 0.8); c[2] = mix(c[2], 42, gap * 0.8);
    }
    // a dark glass margin inside the kerb (covers the painter's bright rim)
    const dm = smoothstep(HW - 0.05, HW - 0.035, d) * (d < HW + 0.004 ? 1 : 0);
    if (dm > 0) { const v = 30 + (hash2(gx, gy) - 0.5) * 5; c[0] = mix(c[0], v, dm); c[1] = mix(c[1], v + 5, dm); c[2] = mix(c[2], v + 10, dm); }
    // straight light strips inside the glass, just within the kerbs
    const ls = smoothstep(0.011, 0.004, Math.abs(d - (HW - 0.06)));
    if (ls > 0) { c[0] = mix(c[0], 150, ls * 0.85); c[1] = mix(c[1], 204, ls * 0.85); c[2] = mix(c[2], 204, ls * 0.85); }
    // soft shade where the kerb meets the turf
    const sh = smoothstep(HW + 0.16, HW + 0.085, d) * (1 - kb) * (d > HW ? 1 : 0);
    c[0] *= 1 - sh * 0.25; c[1] *= 1 - sh * 0.25; c[2] *= 1 - sh * 0.25;
  }, -0.2, -0.6, 10.2, 14.6);

  // ---- top margin: the city shield wall, torn by the rift at the entrance ----
  B.place(shieldWall(1.02 + 0.1, 'L'), (-0.1 + 1.02) / 2, -0.16, { name: 'shield wall', sort: -0.4, ss: 2 });
  B.place(shieldWall(10.1 - 1.98, 'R'), (1.98 + 10.1) / 2, -0.16, { name: 'shield wall', sort: -0.4, ss: 2 });
  B.place(riftEdge(-1), 0.98, -0.12, { name: 'rift edge', sort: -0.1 });
  B.place(riftEdge(1), 2.02, -0.12, { name: 'rift edge', sort: -0.1 });
  // shattered panels thrown onto the lane by the breach (lane tile 1,0, beside the guideway)
  B.place(debris(5), 1.13, 0.22, { name: 'debris', sort: 0.22 });
  B.place(debris(9), 1.88, 0.42, { name: 'debris', sort: 0.42 });
  // big crystal spires grown through the shield line (only their roots show at the top edge)
  B.place(spire(31, 1.6), 6.9, -0.38, { name: 'spire', sort: -0.38, ss: 2 });
  B.place(spire(37, 1.2), 4.1, -0.42, { name: 'spire', sort: -0.42, ss: 2 });

  // crystal clusters on the outer corners of the guideway's turns (lane tiles)
  const corners = [[1.19, 2.81], [8.81, 2.19], [8.81, 5.81], [1.19, 5.19], [1.19, 8.81], [8.81, 8.19], [8.81, 11.81], [4.19, 11.19]];
  corners.forEach(([x, y], i) => B.place(cluster(50 + i * 7, i % 3 === 0 ? 1.15 : 0.85), x, y, { name: 'crystal cluster', sort: y }));

  // ---- the three scenery plots ----
  // north-east: a habitat block of the arcology with hanging-garden terraces, and a greenhouse dome
  B.place(habitat(), 6.95, 0.55, { name: 'habitat', ss: 2, quality: 1, sort: 0.55 });
  B.place(greenhouse(), 9.5, 1.15, { name: 'greenhouse', ss: 2, quality: 1, sort: 1.15 });
  // south-west: a landing pad with a parked craft and cargo pods
  B.place(landingPad(), 1.0, 13.0, { name: 'landing pad', ss: 2, quality: 1, sort: 13.0 });
  // south-east: a grove of big crystal spires among rocks, with a relay mast
  // each piece of the grove is its own model, placed at its own ground point so it sorts correctly
  const GROVE = [[0.05, 0.25], [0.25, -0.75], [0.0, 0.1], [-0.75, 0.35], [0.45, 0.4], [-0.4, 0.15], [-0.55, 0.0]];
  GROVE.forEach(([bx, by], i) => {
    const m = crystalGrove(i);
    m.children.forEach((c) => { c.position.x = 0; c.position.z = 0; });
    B.place(m, 9.25 + bx, 13.2 + by, { name: 'crystal grove', ss: 2, quality: 1 });
  });

  // ---- bottom margin: the shield generator gate, perimeter wall, terraces, landing pad ----
  B.place(gate(), 4.5, 14.27, { name: 'gate', ss: 2, quality: 1, sort: 14.27 });
  B.place(terrace(2.3), 1.55, 14.2, { name: 'terrace', sort: 14.15 });
  B.place(terrace(1.8), 7.4, 14.2, { name: 'terrace', sort: 14.15 });
  for (const [x0, x1] of [[-0.1, 3.62], [5.38, 10.1]]) B.place(perimeterWall(x1 - x0), (x0 + x1) / 2, 14.4, { name: 'wall', sort: 14.4 });
}

