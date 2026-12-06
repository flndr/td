// Greenwood in the Industrial Age (around 1880), in daylight: sooty grass, cinder ground and brick
// paving in close tones; the lane is a stone-sett street with two tram rails set into it, manholes and
// wet patches. Brick factory fronts, a gasometer, a water tower, chimneys and coal heaps stand only in
// the top margin; the street enters from a brick rail tunnel at the top-left; at the bottom the
// defended gate is a power station gate arch facing the camera with the furnace glowing inside,
// flanked by a low brick wall with iron railings and coal heaps.
import * as K from '../../kit/index.js';
import { M, chimney, ironWheel } from './lib.js';
const { THREE, clamp, mix, smoothstep, fbm2, noise2, hash2 } = K;
const capStone = () => K.surface('masonry', 0x3c3834, { size: 0.14, rough: 0.92, grime: 0.6, c2: 0x2e2b28, edge: 0.7 });

// worked, sooty land in daylight: tired grey-green grass (greyer and browner than every other age, about
// as bright as the Medieval board), cinder and gravel yards, frayed brick paving, coal dust and ash
// stains, a rail siding into the gasworks, cart ruts and puddles. Low contrast; half the ground stays calm.
const SOOTY = { c: [[54, 58, 46], [66, 69, 55], [80, 81, 64]], blade: [106, 106, 88], dark: [36, 38, 32], dry: [96, 90, 72] };
const CINDER = [[74, 71, 66], [94, 90, 83]];      // cinder and gravel yards: grey, a touch warm
const ASH = [[46, 45, 43], [58, 56, 53]];          // coal dust and ash stains: darker, soft
const WORN = [[86, 76, 62], [102, 92, 76]];        // trodden earth

const PUDDLES = [[1.48, 1.2, 0.2, 0.12], [5.2, 2.55, 0.26, 0.1], [8.45, 4.1, 0.14, 0.2], [3.4, 5.42, 0.3, 0.11], [1.55, 7.2, 0.12, 0.22], [6.1, 8.58, 0.24, 0.1], [8.5, 10.1, 0.12, 0.18], [4.52, 12.9, 0.14, 0.18],
  [3.1, 1.15, 0.16, 0.08], [6.9, 6.75, 0.14, 0.07], [2.2, 9.85, 0.15, 0.08], [6.7, 13.1, 0.18, 0.09]];
// brick-paved yards on open ground [x, y, rx, ry] (flat paint, bricks missing at the frayed edges)
const YARDS = [[1.0, 13.0, 1.05, 1.0], [5.1, 3.85, 0.8, 0.42], [2.7, 10.05, 0.55, 0.36], [7.1, 12.75, 0.62, 0.38], [9.45, 6.9, 0.4, 0.5], [0.45, 12.0, 0.35, 0.5], [3.0, 0.75, 0.75, 0.42]];
const MANHOLES = [[3.3, 2.5], [8.5, 3.6], [6.6, 5.5], [1.5, 6.9], [4.0, 8.5], [8.5, 10.6], [6.3, 11.5], [4.5, 13.4], [1.5, 0.7]];
// gas lamps at the outer corners of the bends (lane tiles, beside the road)
const LAMPS = [[1.1, 2.9], [8.9, 2.1], [8.9, 5.9], [1.1, 5.1], [1.1, 8.9], [8.9, 8.1], [8.9, 11.9], [4.1, 11.1]];
// the rail siding into the gasworks coal yard: along row 1, then a curve north into the plot
const SIDING = (() => {
  const pts = [];
  for (let x = 3.7; x <= 8.75; x += 0.05) pts.push([x, 1.6]);
  for (let i = 1; i <= 16; i++) { const a = i / 16 * Math.PI / 2; pts.push([8.75 + Math.sin(a) * 0.6, 1.0 + Math.cos(a) * 0.6]); }
  for (let y = 0.95; y >= -0.6; y -= 0.05) pts.push([9.35, y]);
  return pts;
})();

export default async function board(B) {
  const T = B.ground;
  T.base(SOOTY, { calm: 0.82 });
  // worked ground: cinder and gravel yards, trodden earth, a few moss corners (soft, close in tone)
  T.patches([
    // top strip: the yard beside the factory front and along the siding
    { x: 3.2, y: 0.8, r: 1.3, ry: 0.65, kind: 'cinder', colors: CINDER, strength: 0.75 },
    { x: 6.4, y: 1.55, r: 2.6, ry: 0.32, kind: 'cinder', colors: CINDER, strength: 0.55 },
    { x: 0.45, y: 3.9, r: 0.42, ry: 0.7, kind: 'cinder', colors: CINDER, strength: 0.5 },
    // field B (rows 3-4): mostly calm, a gravel corner at the east end
    { x: 7.2, y: 3.7, r: 0.6, ry: 0.4, kind: 'cinder', colors: CINDER, strength: 0.55 },
    { x: 2.1, y: 4.1, r: 0.5, ry: 0.3, kind: 'worn', colors: WORN, strength: 0.4 },
    // field C (rows 6-7): calm grass crossed by cart ruts, a gravel yard at the east edge
    { x: 9.35, y: 6.9, r: 0.55, ry: 0.85, kind: 'cinder', colors: CINDER, strength: 0.6 },
    { x: 4.0, y: 6.8, r: 0.6, ry: 0.3, kind: 'worn', colors: WORN, strength: 0.3 },
    // left strip and field D (rows 9-10): a cinder yard at the west end
    { x: 0.45, y: 9.9, r: 0.45, ry: 0.9, kind: 'cinder', colors: CINDER, strength: 0.55 },
    { x: 2.8, y: 9.9, r: 1.25, ry: 0.55, kind: 'cinder', colors: CINDER, strength: 0.65 },
    { x: 6.6, y: 10.0, r: 0.5, ry: 0.3, kind: 'moss', strength: 0.3 },
    // bottom: cinder around the gate yard and the corners
    { x: 2.6, y: 12.6, r: 0.75, ry: 0.4, kind: 'cinder', colors: CINDER, strength: 0.55 },
    { x: 6.9, y: 12.9, r: 1.1, ry: 0.5, kind: 'cinder', colors: CINDER, strength: 0.55 },
    // cinder under the margins along both edges
    { x: 5.5, y: -0.3, r: 5.5, ry: 0.4, kind: 'cinder', colors: CINDER, strength: 0.75 },
    { x: 5.0, y: 14.35, r: 5.5, ry: 0.3, kind: 'cinder', colors: CINDER, strength: 0.65 },
  ]);
  // ground under the scenery plots: cinder for the gasworks and the railway corner, brick yard for the houses
  T.patches([
    { x: 7.4, y: 0.45, r: 2.8, ry: 0.75, kind: 'cinder', colors: CINDER, strength: 0.9 },
    { x: 9.5, y: 1.4, r: 0.6, ry: 0.7, kind: 'cinder', colors: CINDER, strength: 0.9 },
    { x: 9.1, y: 13.2, r: 1.0, ry: 0.9, kind: 'cinder', colors: CINDER, strength: 0.9 },
  ]);
  // brick paving: yard strips along the top and bottom edges and patches on open ground
  brickPaving(T, (x, y) => {
    const top = smoothstep(0.2, -0.15, y + (fbm2(x * 1.5, 3) - 0.5) * 0.3);
    const bot = smoothstep(13.85, 14.15, y - (fbm2(x * 1.5, 9) - 0.5) * 0.3);
    let yard = 0;
    for (const [cx, cy, rx, ry] of YARDS) { const dx = Math.abs(x - cx) / rx, dy = Math.abs(y - cy) / ry; yard = Math.max(yard, smoothstep(1.0, 0.6, Math.pow(dx ** 4 + dy ** 4, 0.25) + (fbm2(x * 2.4 + cx, y * 2.4, 3) - 0.5) * 0.55)); }
    return Math.max(top, bot, yard);
  });
  // coal dust and ash: dark, soft stains around the yards, the siding and the works (low contrast)
  T.patches([
    { x: 8.3, y: 1.3, r: 0.8, ry: 0.35, kind: 'ash', colors: ASH, strength: 0.55 },
    { x: 4.4, y: 1.2, r: 0.45, ry: 0.3, kind: 'ash', colors: ASH, strength: 0.45 },
    { x: 3.4, y: 10.2, r: 0.5, ry: 0.3, kind: 'ash', colors: ASH, strength: 0.5 },
    { x: 0.3, y: 6.6, r: 0.35, ry: 0.5, kind: 'ash', colors: ASH, strength: 0.4 },
    { x: 6.0, y: 4.2, r: 0.4, ry: 0.22, kind: 'ash', colors: ASH, strength: 0.35 },
    { x: 8.3, y: 12.6, r: 0.5, ry: 0.3, kind: 'ash', colors: ASH, strength: 0.45 },
    { x: 2.6, y: 13.75, r: 0.6, ry: 0.25, kind: 'ash', colors: ASH, strength: 0.5 },
    { x: 6.6, y: 13.8, r: 0.6, ry: 0.25, kind: 'ash', colors: ASH, strength: 0.5 },
    { x: 9.5, y: 9.4, r: 0.3, ry: 0.4, kind: 'ash', colors: ASH, strength: 0.35 },
  ]);
  // the rail siding on its cinder bed, and cart ruts across the middle field
  siding(T, SIDING);
  ruts(T, K.catmull([[1.9, 6.15], [3.6, 6.55], [5.6, 6.95], [7.4, 6.7], [8.2, 6.2]], 20), 0.075);
  ruts(T, K.catmull([[1.9, 3.2], [3.2, 3.5], [4.0, 4.0], [4.4, 4.8]], 20), 0.07);
  // the street: stone setts with kerbs, two tram rails set into it
  const SW = 0.76;
  T.road(B.path, { kind: 'cobbles', width: SW, shoulder: 0.1 });
  T.road([[1.5, -1.4], [1.5, -0.2]], { kind: 'cobbles', width: SW, shoulder: 0.1 });
  T.road([[4.5, 13.8], [4.5, 15.0]], { kind: 'cobbles', width: SW, shoulder: 0.1 });
  for (const p of [B.path, [[1.5, -1.4], [1.5, -0.2]], [[4.5, 13.8], [4.5, 15.0]]]) T.rails(p, { gauge: 0.36 });
  // soot: cinder verges instead of the kit's warm earth, and darker streaks on the setts
  sootStreet(T, B.path, SW / 2);
  // wet patches
  for (const [x, y, rx, ry] of PUDDLES) puddle(T, x, y, rx, ry);
  T.darken([[-0.3, -0.06], [10.3, -0.06]], 0.14, 0.25);
  T.darken([[-0.3, 14.1], [10.3, 14.1]], 0.1, 0.15);
  // manholes: cast-iron lids between the rails
  B.overlay((ctx) => { for (const [x, y] of MANHOLES) manhole(ctx, B, x, y); });

  // ---- top margin: the brick rail tunnel mouth (entrance) and the works behind a retaining wall ----
  B.place(tunnel(), 1.5, 0.1, { name: 'tunnel', ss: 2, quality: 1, sort: 0.1 });
  for (const [x0, x1] of [[-0.2, 1.02], [1.98, 2.62]]) B.place(retainingWall(x1 - x0), (x0 + x1) / 2, -0.08, { name: 'retaining wall', sort: -0.11 });
  B.place(tallChimney(3), 0.3, -0.42, { name: 'chimney', sort: -0.5 });
  B.place(factoryFront(1.45, 3), 3.38, -0.06, { name: 'factory front', sort: -0.3 });
  B.place(tallChimney(2), 4.3, -0.2, { name: 'chimney', sort: -0.35 });
  B.place(retainingWall(5.3), 7.45, -0.08, { name: 'retaining wall', sort: -0.11 });

  // ---- scenery plots (never buildable) ----
  // north-east: the gasworks — a gasometer in its guide frame, the retort house with its chimney, coal
  B.place(gasometer(1.15), 6.0, 0.48, { name: 'gasometer', ss: 2, quality: 1, sort: 0.48 });
  B.place(retortHouse(), 8.05, 0.5, { name: 'retort house', ss: 2, quality: 1, sort: 0.5 });
  B.place(coalHeap(7, 0.34), 9.5, 1.45, { name: 'coal heap', sort: 1.45 });
  B.place(coalWagon(), 9.35, 0.95, { name: 'coal wagon', sort: 1.0 });
  // south-west: a row of workers' terraced houses running north-south, their sunlit fronts to the west,
  // back yards with two trees to the east
  B.place(K.tree(23, 0.95, { leaves: K.LEAVES.dark }), 1.62, 12.25, { name: 'tree', sort: 12.2 });
  B.place(K.tree(31, 0.85, { leaves: K.LEAVES.dark }), 1.7, 13.35, { name: 'tree', sort: 13.3 });
  B.place(terrace(1.86, 3, K.yawFor(-1, 0)), 0.72, 13.0, { name: 'terrace', ss: 2, quality: 1, sort: 13.0 });
  // south-east: the railway yard — a tall brick water tower with an iron tank, a timber goods shed and sleepers
  B.place(waterTower(), 9.5, 12.55, { name: 'water tower', ss: 2, quality: 1, sort: 12.55 });
  B.place(goodsShed(), 8.5, 13.5, { name: 'goods shed', ss: 2, quality: 1, sort: 13.5 });
  B.place(sleeperStack(), 9.55, 13.6, { name: 'sleepers', sort: 13.6 });
  B.place(coalHeap(19, 0.16), 9.1, 13.2, { name: 'coal heap', sort: 13.2 });

  // ---- gas lamps on the lane tiles at the outer corners of the bends ----
  LAMPS.forEach(([x, y]) => B.place(gasLamp(), x, y, { name: 'gas lamp', sort: y }));

  // ---- bottom margin: the power station gate, its wall with iron railings, coal heaps ----
  B.place(gate(), 4.5, 14.3, { name: 'gate', ss: 2, quality: 1, sort: 14.3 });
  for (const [x0, x1] of [[-0.1, 3.62], [5.38, 10.1]]) B.place(perimeterWall(x1 - x0), (x0 + x1) / 2, 14.36, { name: 'wall', sort: 14.36 });
  [[2.7, 14.2, 13, 0.17], [6.6, 14.22, 12, 0.17]].forEach(([x, y, s, r]) => B.place(coalHeap(s, r), x, y, { name: 'coal heap', sort: y }));
}

// ---------------------------------------------------------------- ground helpers
function brickPaving(T, weight) {
  // stretcher bond, bricks 0.16 x 0.08 tile; at the frayed edge single bricks are missing (ground shows)
  T.fn((x, y, c, gx, gy) => {
    const w = weight(x, y);
    if (w <= 0.01) return;
    const row = Math.floor(y / 0.08), u = x / 0.16 + (row % 2) * 0.5, col = Math.floor(u);
    const fu = u - col, fv = y / 0.08 - row;
    const joint = Math.min(fu * 2, (1 - fu) * 2, fv, 1 - fv);
    const id = hash2(col, row) - 0.5, gr = hash2(gx, gy) - 0.5;
    const present = smoothstep(0.0, 0.25, w - (hash2(col + 31, row * 7) * 0.7 + 0.05));
    if (present <= 0) return;
    const soot = 0.12 + fbm2(x * 1.4 + 9, y * 1.4, 3) * 0.2;
    let r = 98 + id * 16 + gr * 12, g = 80 + id * 11 + gr * 10, b = 68 + id * 9 + gr * 9;
    r = mix(r, 70, soot); g = mix(g, 66, soot); b = mix(b, 62, soot);
    const lit = smoothstep(0.35, 0.1, fv) * 6 - smoothstep(0.65, 0.9, fv) * 6; // worn tops catch the sun
    r += lit; g += lit; b += lit;
    const m = smoothstep(0.14, 0.04, joint);
    r = mix(r, 78, m); g = mix(g, 74, m); b = mix(b, 68, m);
    const k = clamp(present) * 0.92;
    c[0] = mix(c[0], r, k); c[1] = mix(c[1], g, k); c[2] = mix(c[2], b, k);
  }, 0, -0.5, 10, 14.5);
}
/** Distance from (x, y) to a polyline [[x, y], ...]: { d, s (arc length), side }. */
function polyDist(pts, x, y) {
  let best = 1e9, bs = 0, side = 1, acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy, L = Math.sqrt(L2);
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / L2), px = ax + dx * t, py = ay + dy * t, d = Math.hypot(x - px, y - py);
    if (d < best) { best = d; bs = acc + t * L; side = (dx * (y - ay) - dy * (x - ax)) > 0 ? 1 : -1; }
    acc += L;
  }
  return { d: best, s: bs, side };
}
/** A rail siding: cinder ballast bed, timber sleepers, two dull steel rails (lower contrast than the street's). */
function siding(T, pts) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const g = 0.15;
  T.fn((x, y, c, gx, gy) => {
    const { d, s } = polyDist(pts, x, y);
    if (d > 0.34) return;
    const gr = hash2(gx, gy) - 0.5, en = fbm2(x * 3 + 17, y * 3, 3);
    const bed = smoothstep(0.32, 0.18, d + (en - 0.5) * 0.12);
    const bc = 84 + gr * 26 + (hash2(gx * 3, gy + 7) > 0.92 ? 18 : 0);
    c[0] = mix(c[0], bc, bed * 0.8); c[1] = mix(c[1], bc * 0.97, bed * 0.8); c[2] = mix(c[2], bc * 0.92, bed * 0.8);
    // sleepers every 0.12 tile, some missing or rotten
    const sl = (s / 0.12) % 1, sid = Math.floor(s / 0.12);
    if (d < g + 0.06 && sl < 0.42 && hash2(sid, 3) > 0.08) {
      const k = 0.7 * smoothstep(g + 0.06, g + 0.04, d);
      const w = 62 + (hash2(sid, 9) - 0.5) * 14 + gr * 10;
      c[0] = mix(c[0], w, k); c[1] = mix(c[1], w * 0.86, k); c[2] = mix(c[2], w * 0.72, k);
    }
    // rails: dark shadow side, dull top
    const rl = smoothstep(0.013, 0.006, Math.abs(d - g));
    const sh = smoothstep(0.016, 0.008, Math.abs(d - g - 0.014)) * (1 - rl);
    c[0] = mix(c[0], 40, sh * 0.6); c[1] = mix(c[1], 38, sh * 0.6); c[2] = mix(c[2], 36, sh * 0.6);
    const rc = 124 + gr * 16;
    c[0] = mix(c[0], rc, rl * 0.85); c[1] = mix(c[1], rc * 0.98, rl * 0.85); c[2] = mix(c[2], rc * 0.95, rl * 0.85);
  }, x0 - 0.4, y0 - 0.4, x1 + 0.4, y1 + 0.4);
}
/** Two cart ruts along a sampled line {xs, ys}: soft darker grooves with a trodden strip between them, broken in places. */
function ruts(T, line, half) {
  const pts = line.xs.map((x, i) => [x, line.ys[i]]);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const total = (pts.length - 1) * line.step;
  T.fn((x, y, c, gx, gy) => {
    const { d, s } = polyDist(pts, x, y);
    if (d > half + 0.06) return;
    const fade = smoothstep(0, 0.5, s) * smoothstep(total, total - 0.6, s) * (0.55 + 0.45 * smoothstep(0.3, 0.6, noise2(s * 2.2, 4)));
    const gr = hash2(gx, gy) - 0.5;
    const rut = smoothstep(0.026, 0.008, Math.abs(d - half)) * fade;
    const mid = smoothstep(half - 0.02, half - 0.05, d) * fade * 0.25;
    c[0] = mix(c[0], 92 + gr * 16, mid); c[1] = mix(c[1], 84 + gr * 14, mid); c[2] = mix(c[2], 70 + gr * 12, mid);
    c[0] = mix(c[0], 50 + gr * 10, rut * 0.65); c[1] = mix(c[1], 47 + gr * 10, rut * 0.65); c[2] = mix(c[2], 42 + gr * 8, rut * 0.65);
  }, x0 - 0.2, y0 - 0.2, x1 + 0.2, y1 + 0.2);
}
function sootStreet(T, path, hw) {
  // distance to the street's centre line (bucketed samples of the lane plus its two extensions)
  const xs = [], ys = [];
  for (let i = 0; i < path.px.length; i++) { xs.push(path.px[i]); ys.push(path.py[i]); }
  for (let y = -1.4; y < 0; y += 0.05) { xs.push(1.5); ys.push(y); }
  for (let y = 13.8; y < 15; y += 0.05) { xs.push(4.5); ys.push(y); }
  const G = 0.5, grid = new Map();
  xs.forEach((x, i) => { const k = Math.floor(x / G) + ',' + Math.floor(ys[i] / G); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
  const dist = (x, y) => {
    let best = 9; const cx = Math.floor(x / G), cy = Math.floor(y / G);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const i of grid.get((cx + a) + ',' + (cy + b)) || []) best = Math.min(best, Math.hypot(xs[i] - x, ys[i] - y));
    return best;
  };
  T.fn((x, y, c, gx, gy) => {
    const d = dist(x, y);
    if (d > hw + 0.6) return;
    const en = fbm2(x * 1.6 + 70, y * 1.6 + 5, 4);
    if (d > hw + 0.01) {
      // verge: cinder and soot, grey, fraying into the grass
      const k = smoothstep(hw + 0.5, hw + 0.04, d + (en - 0.5) * 0.25);
      const l = (c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15) * 0.78, gr = (hash2(gx, gy) - 0.5) * 10;
      c[0] = mix(c[0], l + 2 + gr, k * 0.85); c[1] = mix(c[1], l + gr, k * 0.85); c[2] = mix(c[2], l - 1 + gr, k * 0.85);
    } else {
      // setts: soot streaks and a little darkening overall
      const k = 0.1 + smoothstep(0.5, 0.75, fbm2(x * 1.3 + 40, y * 1.3, 3)) * 0.2;
      c[0] *= 1 - k; c[1] *= 1 - k; c[2] *= 1 - k;
    }
  }, 0, -0.5, 10, 14.5);
}
function puddle(T, px, py, rx, ry) {
  T.fn((x, y, c, gx, gy) => {
    const d = Math.hypot((x - px) / rx, (y - py) / ry) + (fbm2(x * 6 + px, y * 6, 3) - 0.5) * 0.7;
    const w = smoothstep(1.0, 0.75, d);
    if (w <= 0) return;
    // dark wet stone, then a sky-tinted sheen in the middle
    c[0] = mix(c[0], c[0] * 0.62, w); c[1] = mix(c[1], c[1] * 0.64, w); c[2] = mix(c[2], c[2] * 0.7, w);
    const sheen = smoothstep(0.7, 0.3, d) * (0.5 + 0.5 * noise2(x * 9 - y * 4, y * 3));
    c[0] = mix(c[0], 92, sheen * 0.35); c[1] = mix(c[1], 102, sheen * 0.35); c[2] = mix(c[2], 112, sheen * 0.35);
    void gx; void gy;
  }, px - rx * 1.6, py - ry * 1.6, px + rx * 1.6, py + ry * 1.6);
}
function manhole(ctx, B, x, y) {
  const [cx, cy] = B.px(x, y), R = 0.1 * B.PPT;
  ctx.save();
  ctx.fillStyle = 'rgba(20,18,16,0.85)'; ctx.beginPath(); ctx.arc(cx + 0.5, cy + 0.8, R + 1.2, 0, Math.PI * 2); ctx.fill();
  const g = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.3, 1, cx, cy, R);
  g.addColorStop(0, '#4a4642'); g.addColorStop(1, '#2c2a28');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(90,86,80,0.8)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R - 1.5, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(16,14,12,0.7)'; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.55, 0, Math.PI * 2); ctx.stroke();
  for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(cx + i * R * 0.28, cy - R * 0.8); ctx.lineTo(cx + i * R * 0.28, cy + R * 0.8); ctx.stroke(); }
  ctx.restore();
}

// ---------------------------------------------------------------- scenery models
/** Lay a part out along board x, facing the camera (board south). */
function facing(part) { part.rotation.y = K.yawFor(0, 1); return K.group(part); }

/** The brick rail tunnel mouth: a portal with a stone arch ring, dark inside; the street runs into it. */
export function tunnel() {
  const p = K.group();
  const brick = M.brick(0x744232), stone = M.stone(0x5e584f), dark = K.surface('plain', 0x0a0908, { rough: 1, grime: 0, edge: 0 });
  const W = 0.98, H = 0.62, D = 0.46, ow = 0.36, oh = 0.26; // half-width of opening, spring height
  const sh = new THREE.Shape();
  sh.moveTo(-W / 2, 0); sh.lineTo(-ow, 0); sh.lineTo(-ow, oh); sh.absarc(0, oh, ow, Math.PI, 0, true); sh.lineTo(ow, 0); sh.lineTo(W / 2, 0); sh.lineTo(W / 2, H); sh.lineTo(-W / 2, H); sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: D, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 24 });
  geo.translate(0, 0, -D); geo.computeVertexNormals();
  p.add(new THREE.Mesh(geo, brick));
  // voussoir ring of dressed stone around the opening, and a keystone
  const ring = new THREE.Mesh(new THREE.TorusGeometry(ow + 0.04, 0.045, 8, 28, Math.PI), stone); ring.position.set(0, oh, 0.02); ring.scale.z = 0.6; p.add(ring);
  for (const sx of [-1, 1]) p.add(K.box(0.1, oh, 0.05, stone, 0.008, sx * (ow + 0.04), 0, 0.0));
  p.add(K.box(0.1, 0.12, 0.07, stone, 0.01, 0, oh + ow - 0.02, 0.01));
  // coping and pilasters
  p.add(K.box(W + 0.06, 0.05, D + 0.04, capStone(), 0.01, 0, H, -D / 2));
  for (const sx of [-1, 1]) p.add(K.box(0.14, H, 0.08, M.brick(0x6a3c2c), 0.01, sx * (W / 2 - 0.07), 0, 0.02));
  // darkness inside
  const back = K.box(ow * 2, oh + ow, 0.02, dark, 0, 0, 0, -D + 0.05); p.add(back);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(ow - 0.01, ow - 0.01, D - 0.04, 20, 1, true, -Math.PI / 2, Math.PI), dark);
  inner.rotation.x = Math.PI / 2; inner.position.set(0, oh, -D / 2); inner.material.side = THREE.BackSide; p.add(inner);
  for (const sx of [-1, 1]) p.add(K.box(0.012, oh, D - 0.04, dark, 0, sx * (ow - 0.01), 0, -D / 2));
  return facing(p);
}
/** Brick retaining wall along the top edge, length L (board x), with a stone coping. */
export function retainingWall(L) {
  const p = K.group();
  p.add(K.box(L, 0.36, 0.14, M.brick(0x6e3e30), 0.01, 0, 0, -0.07));
  p.add(K.box(L + 0.02, 0.04, 0.18, capStone(), 0.008, 0, 0.36, -0.07));
  const n = Math.max(1, Math.round(L / 0.9));
  for (let i = 0; i <= n; i++) p.add(K.box(0.08, 0.36, 0.04, M.brick(0x5e3426), 0.008, -L / 2 + i * L / n, 0, 0.0));
  // iron railings along the top
  const ir = K.paint(0x23221f, { panels: 0, rough: 0.6 });
  p.add(K.box(L, 0.012, 0.012, ir, 0.002, 0, 0.55, -0.07));
  for (let i = 0; i < L / 0.09; i++) p.add(K.cyl(0.005, 0.005, 0.17, ir, 5, -L / 2 + 0.045 + i * 0.09, 0.4, -0.07));
  return facing(p);
}
/** A brick factory front with tall arched windows and a slate gable roof; n bays. */
export function factoryFront(L, n, col = 0x7a4634) {
  const p = K.group();
  const brick = M.brick(col), stone = M.stone(0x8c8476), slate = K.paint(0x2a2c31, { panels: 0.05, rough: 0.8 }), gl = K.glass(0x33454f);
  const H = 0.7, D = 0.6;
  p.add(K.box(L, H, D, brick, 0.012, 0, 0, -D / 2));
  p.add(K.box(L + 0.02, 0.035, D + 0.02, stone, 0.006, 0, 0, -D / 2));
  p.add(K.box(L + 0.03, 0.03, D + 0.03, stone, 0.006, 0, H - 0.03, -D / 2));
  const roof = K.profile([[-D - 0.02, 0], [0.02, 0], [-D / 2, 0.3]], L + 0.04, slate, 0.008); roof.position.y = H; p.add(roof);
  const bw = L / n;
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + (i + 0.5) * bw;
    for (const y of [0.1, 0.4]) {
      p.add(K.box(bw * 0.45, 0.2, 0.012, gl, 0.003, x, y, 0.002));
      p.add(K.box(bw * 0.5, 0.025, 0.03, stone, 0.004, x, y - 0.02, 0.008));
      const arch = new THREE.Mesh(new THREE.CylinderGeometry(bw * 0.24, bw * 0.24, 0.02, 14, 1, false, -Math.PI / 2, Math.PI), M.brick(0x5e3426));
      arch.rotation.x = Math.PI / 2; arch.position.set(x, y + 0.2, 0.008); p.add(arch);
      for (const sx of [-1, 1]) p.add(K.box(0.008, 0.2, 0.016, stone, 0.002, x + sx * bw * 0.11, y, 0.008));
    }
    if (i < n - 1) p.add(K.box(0.06, H, 0.04, M.brick(0x5e3426), 0.008, x + bw / 2, 0, 0.0));
  }
  return facing(p);
}
/** A gasometer: a dark iron gas holder inside a ring of lattice guide columns. */
export function gasometer(scale = 1) {
  const g = K.group();
  const iron = K.paint(0x4a4d48, { panels: 0.1, rough: 0.6 }), frame = K.paint(0x5d5a52, { panels: 0, rough: 0.6 });
  const R = 0.62, H = 0.75 * scale;
  g.add(K.cyl(R, R, H, iron, 40, 0, 0, 0));
  g.add(K.at(K.lathe([[R, 0], [R * 0.7, 0.06], [0, 0.09]], K.paint(0x2c2f2b, { panels: 0.06, rough: 0.85 }), 40), 0, H, 0));
  for (let k = 1; k < 4; k++) g.add(K.at(K.cyl(R + 0.006, R + 0.006, 0.014, K.paint(0x34362f, { panels: 0 }), 40), 0, k * H / 4, 0));
  const n = 10, Rc = R + 0.06;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2;
    const c = K.lattice(0.022, 0.022, 1.05 * scale, 6, frame, 0.008, 0.004); c.position.set(Math.cos(a) * Rc, 0, Math.sin(a) * Rc); g.add(c);
  }
  for (const y of [0.5 * scale, 1.05 * scale]) { const t = new THREE.Mesh(new THREE.TorusGeometry(Rc, 0.012, 6, 48), frame); t.rotation.x = Math.PI / 2; t.position.y = y; g.add(t); }
  return g;
}
/** A railway water tower: a tall octagonal brick shaft with lit arched windows and a stone string course,
 *  a riveted iron tank on a corbelled ring, a low conical cap, a ladder and a swinging water crane arm. */
export function waterTower() {
  const g = K.group();
  const brick = M.brick(0x7e4634), brickD = M.brick(0x5e3426), cap = capStone(), ir = K.paint(0x2c2e2b, { panels: 0, rough: 0.6 });
  const tank = K.paint(0x4d524c, { panels: 0.07, rough: 0.6 }), gl = K.glass(0x33454f);
  const R = 0.26, H = 0.74;
  g.add(K.at(K.bcyl(R + 0.03, 0.06, cap, 0.01, 8), 0, 0, 0));
  const shaft = K.bcyl(R, H, brick, 0.012, 8); shaft.rotation.y = Math.PI / 8; g.add(shaft);
  const sc = K.at(K.bcyl(R + 0.018, 0.035, cap, 0.006, 8), 0, H * 0.5, 0); sc.rotation.y = Math.PI / 8; g.add(sc);
  // arched windows on the faces the camera sees (west, south-west, south), and a door
  for (const [a, y, hh] of [[Math.PI, 0.1, 0.2], [Math.PI * 0.75, 0.45, 0.17], [Math.PI * 0.5, 0.45, 0.17], [Math.PI, 0.45, 0.17]]) {
    const w = K.group(); w.rotation.y = a - Math.PI / 2; g.add(w);
    const z = R * Math.cos(Math.PI / 8) + 0.004;
    w.add(K.box(0.09, hh, 0.012, gl, 0.003, 0, y, z));
    const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.014, 12, 1, false, -Math.PI / 2, Math.PI), brickD);
    arch.rotation.x = Math.PI / 2; arch.position.set(0, y + hh, z + 0.002); w.add(arch);
    w.add(K.box(0.11, 0.02, 0.025, cap, 0.004, 0, y - 0.02, z + 0.004));
  }
  { const w = K.group(); w.rotation.y = Math.PI * 0.5 - Math.PI / 2; g.add(w); w.add(K.box(0.1, 0.2, 0.014, K.planks(0x3a4a3c, { axis: 'y', size: 0.03 }), 0.003, 0, 0.06, R * Math.cos(Math.PI / 8) + 0.004)); }
  // corbelled ring and the tank
  const cb = K.at(K.bcyl(R + 0.05, 0.05, brickD, 0.008, 8), 0, H, 0); cb.rotation.y = Math.PI / 8; g.add(cb);
  g.add(K.at(K.bcyl(R + 0.08, 0.035, cap, 0.008, 24), 0, H + 0.05, 0));
  const TH = 0.3, TR = R + 0.07;
  g.add(K.at(K.cyl(TR, TR, TH, tank, 32), 0, H + 0.085, 0));
  for (const y of [0.02, TH / 2, TH - 0.03]) g.add(K.at(K.cyl(TR + 0.006, TR + 0.006, 0.016, ir, 32), 0, H + 0.085 + y, 0));
  g.add(K.at(K.cyl(0.05, TR + 0.02, 0.12, K.paint(0x30332f, { panels: 0, rough: 0.8 }), 32), 0, H + 0.085 + TH, 0));
  g.add(K.at(K.cyl(0.02, 0.03, 0.04, ir, 8), 0, H + 0.085 + TH + 0.12, 0));
  // ladder up the west side, and the water crane arm swung out to the south-west
  g.add(K.ladder([-R - 0.03, 0.06, 0.04], [-TR - 0.02, H + TH + 0.08, 0.04], 0.07, ir));
  const crane = K.group(); crane.position.set(0.1, H + 0.12, TR - 0.02); crane.rotation.y = -0.6; g.add(crane);
  crane.add(K.rod([0, 0, 0], [0, -0.04, 0.26], 0.02, ir)); crane.add(K.rod([0, -0.04, 0.26], [0, -0.16, 0.3], 0.016, K.rubber()));
  return g;
}
/** A timber goods shed on a brick plinth with a corrugated iron roof and a big sliding door on its west end. */
export function goodsShed() {
  const p = K.group();
  const brick = M.brick(0x744232), wall = K.planks(0x6e5a40, { axis: 'y', size: 0.035 }), roof = K.paint(0x5a5e60, { panels: 0.04, rough: 0.6 }), door = K.planks(0x4a3a2a, { axis: 'y', size: 0.04 }), ir = K.paint(0x2c2e2b, { panels: 0 });
  const L = 0.78, D = 0.52, H = 0.34;
  p.add(K.box(L, 0.07, D, brick, 0.01, 0, 0, 0));
  p.add(K.box(L - 0.02, H, D - 0.02, wall, 0.01, 0, 0.07, 0));
  const r = K.profile([[-D / 2 - 0.05, 0], [D / 2 + 0.05, 0], [0, 0.2]], L + 0.08, roof, 0.008); r.position.y = 0.07 + H; p.add(r);
  for (let i = 0; i < 9; i++) p.add(K.box(0.008, 0.006, D + 0.1, ir, 0.002, -L / 2 + 0.04 + i * (L - 0.08) / 8, 0.07 + H + 0.004, 0));
  // west end (towards -x): gable, big door, a lamp
  const gab = K.profile([[-D / 2 + 0.01, 0], [D / 2 - 0.01, 0], [0, 0.18]], 0.02, wall, 0.004); gab.position.set(-L / 2 + 0.01, 0.07 + H, 0); p.add(gab);
  p.add(K.box(0.012, 0.26, 0.26, door, 0.003, -L / 2 + 0.002, 0.07, 0));
  p.add(K.box(0.014, 0.014, 0.4, ir, 0.002, -L / 2, 0.36, 0));
  // windows along the south side
  for (const x of [-0.18, 0.06, 0.28]) p.add(K.box(0.08, 0.08, 0.01, K.glass(0x33454f), 0.002, x, 0.24, D / 2 - 0.005));
  p.rotation.y = 0.12;
  return K.group(p);
}
/** A tall round brick chimney (cut by the top edge on the board). */
export function tallChimney(seed = 1) {
  const g = K.group();
  const r = K.rng(seed), H = 1.7 + r() * 0.4;
  g.add(K.at(K.box(0.32, 0.22, 0.32, M.brick(0x6a3a2c), 0.01), 0, 0, 0));
  g.add(K.lathe([[0.12, 0.2], [0.09, H], [0.11, H + 0.05], [0.11, H + 0.1], [0.08, H + 0.1]], M.brick(0x744232), 20));
  for (const y of [0.6, 1.1]) g.add(K.at(K.cyl(0.115 - y * 0.017, 0.12 - y * 0.017, 0.03, M.ironD(), 20), 0, y, 0));
  return g;
}
/** A low heap of coal. */
export function coalHeap(seed, R) {
  const geo = K.lumpy(new THREE.SphereGeometry(R, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), R * 0.12, 9, seed, 1);
  geo.scale(1, 0.5, 0.8);
  const m = new THREE.Mesh(geo, K.surface('stone', 0x121110, { c2: 0x1c1a18, rough: 0.5, grime: 0, edge: 0.6 }));
  const g = K.group(m);
  const rr = K.rng(seed);
  for (let i = 0; i < 6; i++) { const a = rr() * 6.3, d = R * (0.9 + rr() * 0.3); g.add(K.at(K.rock(seed * 10 + i, 0.03, 0.7, { colors: [0x24211e], moss: 0 }), Math.cos(a) * d, 0, Math.sin(a) * d * 0.8)); }
  return g;
}
/** A cast-iron gas lamp post with a glass lantern. */
export function gasLamp() {
  const g = K.group();
  const ir = K.paint(0x262826, { panels: 0, rough: 0.55 });
  g.add(K.cyl(0.03, 0.036, 0.06, ir, 10));
  g.add(K.cyl(0.012, 0.016, 0.42, ir, 8, 0, 0.06, 0));
  g.add(K.rod([-0.05, 0.4, 0], [0.05, 0.4, 0], 0.006, ir));
  g.add(K.at(K.cyl(0.03, 0.022, 0.06, K.glow(0xffe2a0, 1.2), 8), 0, 0.48, 0));
  g.add(K.at(K.cyl(0.0, 0.042, 0.035, ir, 8), 0, 0.54, 0));
  g.add(K.at(K.sphere(0.008, ir), 0, 0.58, 0));
  return g;
}
/** Low brick perimeter wall with stone piers and iron railings, length L along board x. */
export function perimeterWall(L) {
  const p = K.group();
  const brick = M.brick(0x744232), stone = M.stone(0x524d46), ir = K.paint(0x23221f, { panels: 0, rough: 0.6 }), brass = K.brass();
  p.add(K.box(L, 0.14, 0.08, brick, 0.01, 0, 0, 0));
  p.add(K.box(L + 0.01, 0.025, 0.1, capStone(), 0.006, 0, 0.14, 0));
  const n = Math.max(2, Math.round(L / 0.5));
  for (let i = 0; i <= n; i++) {
    const x = -L / 2 + i * L / n;
    p.add(K.box(0.08, 0.26, 0.1, brick, 0.01, x, 0, 0));
    p.add(K.box(0.1, 0.03, 0.12, capStone(), 0.006, x, 0.26, 0));
    p.add(K.at(K.sphere(0.022, capStone()), x, 0.31, 0));
  }
  p.add(K.box(L, 0.012, 0.012, ir, 0.002, 0, 0.3, 0));
  for (let i = 0; i < L / 0.06; i++) { const x = -L / 2 + 0.03 + i * 0.06; p.add(K.cyl(0.005, 0.005, 0.16, ir, 5, x, 0.165, 0)); p.add(K.cyl(0.0, 0.009, 0.02, ir, 5, x, 0.32, 0)); }
  void brass;
  return facing(p);
}
/** The defended gate: a power station gate arch facing the camera — two brick towers with stone caps,
 *  a wide round arch over the street with its furnace glowing inside, open iron gate leaves, arched
 *  windows lit orange, and a gable with a round oculus. */
export function gate() {
  const p = K.group();
  const brick = M.brick(0x7a4232), brickD = M.brick(0x5e3426), stone = M.stone(0x5e584f), slate = K.paint(0x2a2c31, { panels: 0.05, rough: 0.8 });
  const ir = K.paint(0x22241f, { panels: 0, rough: 0.55 }), fire = K.glow(0xff8a2a, 2.6), fireD = K.surface('concrete', 0x4a2a1a, { emissive: 0xd8641c, emissiveIntensity: 0.55, size: 0.05, rough: 0.9, grime: 0.3 }), warm = K.glow(0xffb560, 1.2);
  const W = 1.6, H = 0.78, D = 0.36, ow = 0.42, oh = 0.34;
  // the arch block
  const sh = new THREE.Shape();
  sh.moveTo(-W / 2, 0); sh.lineTo(-ow, 0); sh.lineTo(-ow, oh); sh.absarc(0, oh, ow, Math.PI, 0, true); sh.lineTo(ow, 0); sh.lineTo(W / 2, 0); sh.lineTo(W / 2, H); sh.lineTo(-W / 2, H); sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: D, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 24 });
  geo.translate(0, 0, -D / 2); geo.computeVertexNormals();
  p.add(new THREE.Mesh(geo, brick));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(ow + 0.04, 0.045, 8, 28, Math.PI), stone); ring.position.set(0, oh, D / 2 + 0.01); ring.scale.z = 0.6; p.add(ring);
  p.add(K.box(0.11, 0.13, 0.07, stone, 0.01, 0, oh + ow - 0.03, D / 2));
  for (const sx of [-1, 1]) p.add(K.box(0.1, oh, 0.05, stone, 0.008, sx * (ow + 0.04), 0, D / 2 - 0.01));
  // furnace glow inside the passage: the soffit and inner walls lit from within
  const soff = new THREE.Mesh(new THREE.CylinderGeometry(ow - 0.006, ow - 0.006, D - 0.02, 20, 1, true, -Math.PI / 2, Math.PI), brickD);
  soff.rotation.x = Math.PI / 2; soff.position.set(0, oh, 0); soff.material.side = THREE.BackSide; p.add(soff);
  for (const sx of [-1, 1]) {
    p.add(K.box(0.012, oh, D - 0.02, brickD, 0, sx * (ow - 0.007), 0, 0));
    // furnace doors in the inner walls, glowing
    p.add(K.box(0.014, 0.14, 0.12, fire, 0.002, sx * (ow - 0.014), 0.04, 0.02));
  }
  // the furnace light spilling over the street inside the passage
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(ow * 2 - 0.03, D + 0.04), fireD); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0.004, 0.02); fl.userData.noShadow = true; p.add(fl);
  // cornice, gable with an oculus, slate roof behind
  p.add(K.box(W + 0.04, 0.05, D + 0.04, capStone(), 0.01, 0, H, 0));
  const gab = K.profile([[-0.32, 0], [0.32, 0], [0, 0.22]], 0.06, brick, 0.008); gab.rotation.y = Math.PI / 2; gab.position.set(0, H + 0.05, D / 2 - 0.03); p.add(gab);
  const ocu = K.barrel(0.065, 0.02, stone, 20); ocu.position.set(0, H + 0.13, D / 2); p.add(ocu);
  const ocg = K.barrel(0.05, 0.022, warm, 20); ocg.position.set(0, H + 0.13, D / 2 + 0.002); p.add(ocg);
  const roof = K.profile([[-D / 2 - 0.03, 0], [D / 2 + 0.03, 0], [0, 0.16]], W - 0.1, slate, 0.008); roof.position.y = H + 0.05; p.add(roof);
  // flanking towers, a bit taller, with stone caps and lit arched windows
  for (const sx of [-1, 1]) {
    const x = sx * (W / 2 - 0.12);
    p.add(K.box(0.3, H + 0.16, D + 0.08, brickD, 0.012, x, 0, 0));
    p.add(K.box(0.34, 0.05, D + 0.12, capStone(), 0.01, x, H + 0.16, 0));
    p.add(K.box(0.24, 0.07, D + 0.02, K.paint(0x2c2e32, { panels: 0.05 }), 0.01, x, H + 0.21, 0));
    p.add(K.box(0.32, 0.04, D + 0.1, stone, 0.008, x, 0, 0));
    for (const y of [0.12, 0.5]) {
      p.add(K.box(0.1, 0.18, 0.012, warm, 0.003, x, y, (D + 0.08) / 2 + 0.002));
      const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.014, 12, 1, false, -Math.PI / 2, Math.PI), warm); arch.rotation.x = Math.PI / 2; arch.position.set(x, y + 0.18, (D + 0.08) / 2 + 0.003); p.add(arch);
      p.add(K.box(0.012, 0.2, 0.016, ir, 0.002, x, y, (D + 0.08) / 2 + 0.008));
      p.add(K.box(0.13, 0.025, 0.03, stone, 0.004, x, y - 0.02, (D + 0.08) / 2 + 0.008));
    }
  }
  // open iron gate leaves, swung back against the towers
  for (const sx of [-1, 1]) {
    const leaf = K.group(); leaf.position.set(sx * (ow + 0.02), 0, D / 2 + 0.06); leaf.rotation.y = sx * -1.2; p.add(leaf);
    for (let i = 0; i < 7; i++) { const z = 0.02 + i * 0.05; leaf.add(K.cyl(0.007, 0.007, 0.32, ir, 5, 0, 0.0, z)); leaf.add(K.cyl(0.0, 0.012, 0.03, ir, 5, 0, 0.32, z)); }
    for (const y of [0.04, 0.28]) leaf.add(K.box(0.014, 0.018, 0.36, ir, 0.003, 0, y, 0.18));
  }
  // lamps either side of the arch
  for (const sx of [-1, 1]) p.add(K.at(K.lamp(0.024, ir, 0xffe2a0, 2), sx * (ow + 0.14), 0.42, D / 2 + 0.02));
  p.rotation.y = K.yawFor(0, 1);
  return K.group(p);
}

/** The retort house of the gasworks: a long brick hall with a slate roof and a louvred ridge, arched
 *  windows, a tall square chimney at its west end. */
export function retortHouse() {
  const p = K.group();
  const brick = M.brick(0x7a4634), brickD = M.brick(0x5e3426), slate = K.paint(0x2a2c31, { panels: 0.05, rough: 0.8 }), gl = K.glass(0x33454f), cap = capStone();
  const L = 1.5, D = 0.62, H = 0.42;
  p.add(K.box(L, H, D, brick, 0.012, 0, 0, 0));
  p.add(K.box(L + 0.02, 0.03, D + 0.02, cap, 0.006, 0, H - 0.02, 0));
  const roof = K.profile([[-D / 2 - 0.03, 0], [D / 2 + 0.03, 0], [0, 0.24]], L + 0.04, slate, 0.008); roof.position.y = H; p.add(roof);
  p.add(K.box(L * 0.7, 0.07, 0.12, K.paint(0x2e3034, { panels: 0 }), 0.006, 0.05, H + 0.22, 0));
  p.add(K.box(L * 0.72, 0.02, 0.18, slate, 0.004, 0.05, H + 0.29, 0));
  for (let i = 0; i < 5; i++) {
    const x = -L / 2 + 0.2 + i * 0.28;
    p.add(K.box(0.12, 0.2, 0.01, gl, 0.003, x, 0.1, D / 2 + 0.002));
    const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.016, 12, 1, false, -Math.PI / 2, Math.PI), brickD); arch.rotation.x = Math.PI / 2; arch.position.set(x, 0.3, D / 2 + 0.006); p.add(arch);
    p.add(K.box(0.14, 0.02, 0.03, cap, 0.004, x, 0.08, D / 2 + 0.008));
    if (i < 4) p.add(K.box(0.05, H, 0.03, brickD, 0.006, x + 0.14, 0, D / 2));
  }
  // a glowing retort door at the west end
  p.add(K.box(0.01, 0.12, 0.14, K.glow(0xff8a2a, 1.4), 0.002, -L / 2 - 0.002, 0.03, 0.08));
  const ch = K.group(K.box(0.2, 1.4, 0.2, brickD, 0.012), K.box(0.25, 0.06, 0.25, M.ironD(), 0.008, 0, 1.38, 0));
  for (const y of [0.5, 0.95]) ch.add(K.box(0.21, 0.04, 0.21, cap, 0.004, 0, y, 0));
  ch.position.set(-L / 2 + 0.15, 0, -D / 2 - 0.04); p.add(ch);
  return facing(p);
}
/** A small four-wheeled coal tub on a stub of rail. */
export function coalWagon() {
  const p = K.group();
  const ir = M.ironD(), rail = K.steel(0x7d7f80);
  for (const sx of [-1, 1]) p.add(K.box(0.02, 0.015, 0.5, rail, 0.003, sx * 0.1, 0, 0));
  for (let i = 0; i < 6; i++) p.add(K.box(0.3, 0.012, 0.04, K.wood(0x3e2c1e), 0.003, 0, 0, -0.22 + i * 0.09));
  for (const z of [-0.08, 0.08]) for (const sx of [-1, 1]) { const w = ironWheel(0.045, 0.02, { n: 6, spokes: ir }); w.position.set(sx * 0.1, 0.05, z); p.add(w); }
  p.add(K.profile([[-0.15, 0.05], [0.15, 0.05], [0.19, 0.2], [-0.19, 0.2]], 0.24, K.paint(0x3c3a36, { panels: 0.12 }), 0.008));
  const coal = K.lumpy(new THREE.SphereGeometry(0.16, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0.02, 20, 4, 1); coal.scale(0.7, 0.35, 1.1);
  const cm = new THREE.Mesh(coal, K.surface('stone', 0x121110, { rough: 0.5, grime: 0 })); cm.position.y = 0.19; p.add(cm);
  return p;
}
/** A row of brick workers' houses with slate roofs, chimney stacks and doors, n houses over L tiles. */
export function terrace(L, n, yaw = null) {
  const p = K.group();
  const slate = K.paint(0x2a2c31, { panels: 0.05, rough: 0.8 }), gl = K.glass(0x33454f), cap = capStone(), door = K.planks(0x2e3a30, { axis: 'y', size: 0.03 });
  const D = 0.66, H = 0.46, w = L / n;
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + (i + 0.5) * w;
    p.add(K.box(w - 0.004, H, D, M.brick([0x7a4634, 0x6e4232, 0x845040][i % 3]), 0.01, x, 0, 0));
    p.add(K.box(0.09, 0.17, 0.01, door, 0.003, x - w * 0.22, 0, D / 2 + 0.002));
    for (const [dx, y] of [[w * 0.15, 0.07], [w * 0.15, 0.22], [-w * 0.22, 0.22]]) {
      p.add(K.box(0.1, 0.1, 0.01, gl, 0.003, x + dx, y, D / 2 + 0.002));
      p.add(K.box(0.12, 0.018, 0.025, cap, 0.003, x + dx, y - 0.015, D / 2 + 0.006));
    }
    if (i > 0) p.add(K.box(0.03, H + 0.02, D + 0.02, M.brick(0x5e3426), 0.006, x - w / 2, 0, 0));
    const st = K.box(0.1, 0.16, 0.12, M.brick(0x5e3426), 0.008, x - w / 2 + (i === 0 ? 0.06 : 0), H + 0.12, 0); p.add(st);
    for (const dz of [-0.02, 0.02]) p.add(K.cyl(0.014, 0.014, 0.04, K.terracotta(0x8a4a2c), 8, x - w / 2 + (i === 0 ? 0.06 : 0) + dz * 1.5, H + 0.28, 0));
  }
  const roof = K.profile([[-D / 2 - 0.04, 0], [D / 2 + 0.04, 0], [0, 0.22]], L + 0.03, slate, 0.008); roof.position.y = H; p.add(roof);
  // low back-yard wall in front
  p.add(K.box(L, 0.08, 0.04, M.brick(0x6a3c2c), 0.006, 0, 0, D / 2 + 0.22));
  if (yaw !== null) { p.rotation.y = yaw; return K.group(p); }
  return facing(p);
}
/** A timber signal box on a brick base, glazed all round, with a lever-frame bay and a hip roof. */
export function signalBox() {
  const p = K.group();
  const brick = M.brick(0x744232), timber = K.planks(0x6a5a3e, { axis: 'y', size: 0.03 }), trim = K.paint(0x8a8270, { panels: 0 }), gl = K.glass(0x3a5060), slate = K.paint(0x2a2c31, { panels: 0.05, rough: 0.8 });
  p.add(K.box(0.5, 0.26, 0.34, brick, 0.01, 0, 0, 0));
  p.add(K.box(0.54, 0.24, 0.38, timber, 0.01, 0, 0.26, 0));
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) p.add(K.box(0.1, 0.1, 0.008, gl, 0.002, -0.17 + i * 0.17, 0.36, sx * 0.192));
  p.add(K.box(0.56, 0.02, 0.4, trim, 0.004, 0, 0.34, 0));
  p.add(K.box(0.56, 0.02, 0.4, trim, 0.004, 0, 0.48, 0));
  p.add(K.at(K.cyl(0.0, 0.36, 0.16, slate, 4), 0, 0.5, 0)); p.children[p.children.length - 1].rotation.y = Math.PI / 4; p.children[p.children.length - 1].scale.set(1, 1, 0.72);
  // steps up the side
  for (let i = 0; i < 5; i++) p.add(K.box(0.1, 0.02, 0.06, K.wood(0x4a3828), 0.004, 0.32, i * 0.055, 0.12 - i * 0.05));
  // a semaphore signal post beside it
  const post = K.group(K.cyl(0.012, 0.016, 0.75, K.paint(0xd8d2c2, { panels: 0 }), 8));
  post.add(K.box(0.16, 0.035, 0.012, K.paint(0x2e2e2c, { panels: 0 }), 0.004, 0.08, 0.62, 0.01));
  post.position.set(-0.34, 0, 0.1); p.add(post);
  p.scale.setScalar(1.3);
  return facing(p);
}
/** A stack of tarred railway sleepers. */
export function sleeperStack() {
  const p = K.group(), wd = K.wood(0x2e241c, { axis: 'x' });
  for (let k = 0; k < 4; k++) for (let i = 0; i < 4 - (k > 1 ? 1 : 0); i++) {
    const b = K.box(0.46, 0.05, 0.08, wd, 0.008, 0, k * 0.05, -0.14 + i * 0.09 + (k % 2) * 0.02); p.add(b);
  }
  p.rotation.y = 0.4;
  return K.group(p);
}
