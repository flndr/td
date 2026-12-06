// COPY of art/kit/terrain.js for the tower RPG world bake (art/rpg/world/), changed in one respect only: the
// per-pixel coordinates (gx, gy) handed to every layer are measured in pixels of the old 78 px/tile board
// (fractional at higher resolutions), so noise-based features (clumps, tufts, shrubs, slab grain) keep their
// size in tiles when the board is painted at 156 px per tile, while hash-based speckle stays one pixel fine.
// The two-pixel blocks of the original (hash2(gx >> 1, ...)) became smooth noise masks for the same reason.
//
// Ground painter: paints the flat, top-down ground of a board (or of a review patch) pixel by pixel into
// a float RGB buffer, layer by layer, then returns a canvas. All positions are in board tiles
// (x right, y down; the board image spans y -0.5..14.5). Deterministic.
//
// Style rules (judged against the player's references): ground is dark, fine-grained and calm. Fine
// per-pixel grain, big quiet areas, low saturation, soft transitions, roads that fray into the
// verges. Strong colour belongs to the units and the role trims, never to the ground.
//
//   const T = createGround({ W, H, ppt, ox, oy });   // canvas size (px), px per tile, tile coords of pixel (0,0)
//   T.base('grass')                                   // or 'meadow' 'forest' 'dirt' 'field' 'sand' 'snow' 'paving' 'concrete' 'plaza'
//   T.patches([{x, y, r, ry, kind:'earth'|'gravel'|'moss'|'mud'|'snow'|'sand'|'rock'|'leaves'|'scorch'}])
//   T.stream(points, { width: 0.22, bank: 0.12 })
//   T.road(path, { kind: 'asphalt'|'trail'|'earth'|'cobbles'|'paving'|'glass', width: 0.66 })
//   T.rails(path, { gauge: 0.34 })                    // two rails along a road (industrial)
//   T.apron(x, y, rx, ry, 'earth'|'concrete'|'gravel'|'paving')
//   T.fn((x, y, rgb) => ...)                          // custom per-pixel layer; x, y in tiles; rgb is a [r, g, b] 0..255 to edit
//   const canvas = T.canvas();
import { noise2, fbm2, hash2, clamp, mix, smoothstep, rgb as hexRgb } from '../../kit/core.js';

/** Ground palettes: [dark, mid, light, blade-light, blade-dark] in sRGB 0..255. Age artists may pass their own. */
export const GROUND = {
  grass: { c: [[34, 47, 32], [44, 58, 38], [56, 68, 44]], blade: [88, 94, 68], dark: [18, 26, 18], dry: [80, 80, 56] },
  meadow: { c: [[46, 60, 36], [60, 74, 42], [80, 86, 50]], blade: [110, 112, 78], dark: [30, 40, 26], dry: [110, 100, 62] },
  forest: { c: [[30, 38, 26], [40, 48, 30], [54, 56, 36]], blade: [78, 82, 56], dark: [18, 22, 16], dry: [70, 58, 38] },
  dirt: { c: [[82, 68, 50], [100, 84, 62], [118, 102, 78]], blade: [140, 124, 98], dark: [58, 48, 36], dry: [124, 108, 82] },
  field: { c: [[96, 82, 52], [118, 102, 62], [136, 118, 72]], blade: [160, 142, 92], dark: [70, 58, 38], dry: [150, 130, 84] },
  sand: { c: [[150, 128, 92], [172, 150, 108], [190, 170, 128]], blade: [206, 190, 150], dark: [120, 100, 72], dry: [196, 176, 134] },
  snow: { c: [[196, 200, 206], [218, 222, 228], [234, 236, 240]], blade: [248, 248, 250], dark: [168, 176, 186], dry: [210, 212, 218] },
  paving: { c: [[92, 90, 86], [108, 106, 100], [122, 118, 110]], blade: [140, 136, 128], dark: [66, 64, 60], dry: [118, 112, 100] },
  concrete: { c: [[104, 102, 96], [118, 116, 108], [132, 128, 118]], blade: [148, 144, 134], dark: [80, 78, 72], dry: [126, 120, 108] },
  plaza: { c: [[150, 150, 148], [168, 168, 166], [184, 184, 182]], blade: [204, 204, 202], dark: [120, 122, 124], dry: [176, 174, 170] },
};
const PATCH = {
  earth: [[88, 72, 52], [112, 94, 70]], gravel: [[108, 104, 96], [134, 128, 116]], moss: [[44, 58, 30], [62, 76, 38]],
  mud: [[66, 54, 40], [84, 70, 52]], snow: [[210, 214, 220], [236, 238, 242]], sand: [[160, 140, 100], [184, 164, 122]],
  rock: [[96, 90, 82], [124, 116, 104]], leaves: [[78, 58, 34], [104, 76, 40]], scorch: [[30, 26, 22], [48, 42, 36]],
  concrete: [[102, 100, 94], [124, 120, 112]], paving: [[100, 98, 92], [122, 118, 110]],
};

export function createGround({ W, H, ppt, ox = 0, oy = 0, basePpt = 78 }) {
  const gsc = basePpt / ppt; // old-board pixels per pixel
  const buf = new Float32Array(W * H * 3);
  const px2t = (x, y) => [ox + (x + 0.5) / ppt, oy + (y + 0.5) / ppt];
  const gx0 = Math.round(ox * ppt), gy0 = Math.round(oy * ppt); // global pixel origin (stable grain)
  const get = (k) => [buf[k * 3], buf[k * 3 + 1], buf[k * 3 + 2]];
  const set = (k, r, g, b) => { buf[k * 3] = r; buf[k * 3 + 1] = g; buf[k * 3 + 2] = b; };
  const lerpInto = (k, c, t) => { if (t <= 0) return; buf[k * 3] += (c[0] - buf[k * 3]) * t; buf[k * 3 + 1] += (c[1] - buf[k * 3 + 1]) * t; buf[k * 3 + 2] += (c[2] - buf[k * 3 + 2]) * t; };
  // region loop over pixels whose tile coords fall in [x0,x1]x[y0,y1]
  const region = (x0, y0, x1, y1, fn) => {
    const pa = Math.max(0, Math.floor((x0 - ox) * ppt)), pb = Math.min(W - 1, Math.ceil((x1 - ox) * ppt));
    const qa = Math.max(0, Math.floor((y0 - oy) * ppt)), qb = Math.min(H - 1, Math.ceil((y1 - oy) * ppt));
    for (let y = qa; y <= qb; y++) for (let x = pa; x <= pb; x++) { const [tx, ty] = px2t(x, y); fn(y * W + x, tx, ty, (x + gx0) * gsc, (y + gy0) * gsc); }
  };
  // grain shared by layers: fine clumps (about 2 px), single-pixel speckle
  const grain = (gx, gy) => (noise2(gx * 0.55, gy * 0.55) - 0.5) * 0.7 + (hash2(gx, gy) - 0.5) * 0.6 + (noise2(gx * 0.5 + 31, gy * 0.5 + 777) - 0.5) * 0.4;

  const T = {
    W, H, ppt, ox, oy, buf, region,
    /** Fill everything with a ground type (a GROUND key or a palette object). o: { calm (0..1, default 0.7), grain (0..2, default 1), seed } */
    base(kind = 'grass', o = {}) {
      const P = typeof kind === 'string' ? GROUND[kind] : kind;
      const calm = o.calm ?? 0.7, sd = o.seed ?? 0;
      region(ox, oy, ox + W / ppt, oy + H / ppt, (k, tx, ty, gx, gy) => {
        const n1 = fbm2(tx * 0.35 + sd, ty * 0.35, 4);
        const n2 = fbm2(tx * 1.7 + 40 + sd, ty * 1.7, 3);
        let t = clamp((n1 - 0.5) * 2.2 * (1 - calm * 0.6) + 0.5 + (n2 - 0.5) * 0.5);
        const lo = t < 0.5 ? P.c[0] : P.c[1], hi = t < 0.5 ? P.c[1] : P.c[2], u = t < 0.5 ? t * 2 : (t - 0.5) * 2;
        let r = mix(lo[0], hi[0], u), g = mix(lo[1], hi[1], u), b = mix(lo[2], hi[2], u);
        const dry = smoothstep(0.6, 0.8, fbm2(tx * 0.28 + 11 + sd, ty * 0.28 - 4, 3)) * 0.35;
        r = mix(r, P.dry[0], dry); g = mix(g, P.dry[1], dry); b = mix(b, P.dry[2], dry);
        const gr = grain(gx, gy);
        // blades: light and dark flecks, the fine texture of the references
        const bl = hash2(gx * 3 + 1, gy * 7 + 2);
        const fleck = bl > 0.9 ? (bl - 0.9) / 0.1 : 0, dk = bl < 0.16 ? (0.16 - bl) / 0.16 : 0;
        const gs = o.grain ?? 1;
        r += gr * 30 * gs; g += gr * 32 * gs; b += gr * 26 * gs;
        r = mix(r, P.blade[0], fleck * 0.75 * gs); g = mix(g, P.blade[1], fleck * 0.75 * gs); b = mix(b, P.blade[2], fleck * 0.75 * gs);
        r = mix(r, P.dark[0], dk * 0.8 * gs); g = mix(g, P.dark[1], dk * 0.8 * gs); b = mix(b, P.dark[2], dk * 0.8 * gs);
        // clumps: slightly darker tufts a few px across
        const tuft = smoothstep(0.66, 0.8, noise2(gx * 0.16 + 91, gy * 0.16 + 13)) * 0.3;
        r = mix(r, P.dark[0], tuft); g = mix(g, P.dark[1], tuft); b = mix(b, P.dark[2], tuft);
        set(k, r, g, b);
      });
      return T;
    },
    /** Soft-edged patches. Each: {x, y, r, ry?, kind, strength?}. Edges fray with noise. */
    patches(list) {
      for (const p of list) {
        const C = PATCH[p.kind ?? 'earth'] ?? p.colors, ry = p.ry ?? p.r, st = p.strength ?? 1;
        region(p.x - p.r * 1.3, p.y - ry * 1.3, p.x + p.r * 1.3, p.y + ry * 1.3, (k, tx, ty, gx, gy) => {
          const en = fbm2(tx * 2.2 + 70, ty * 2.2 + 5, 4);
          const d = Math.hypot((tx - p.x) / p.r, (ty - p.y) / ry) + (en - 0.5) * 0.8;
          const w = smoothstep(1.0, 0.6, d) * st;
          if (w <= 0) return;
          const t = clamp(fbm2(tx * 3 + 9, ty * 3, 3) * 1.4 - 0.2);
          const gr = grain(gx, gy);
          const c = [mix(C[0][0], C[1][0], t) + gr * 26, mix(C[0][1], C[1][1], t) + gr * 24, mix(C[0][2], C[1][2], t) + gr * 20];
          if (hash2(gx + 5, gy * 3) > 0.94) { c[0] += 26; c[1] += 24; c[2] += 20; } // pebbles
          // grass survives in the fringe
          const keep = noise2(gx * 0.5 + 9, gy * 0.5 + 99) > 0.52 ? 0.35 * (1 - smoothstep(0.6, 0.95, w)) : 0;
          lerpInto(k, c, w * (1 - keep));
        });
      }
      return T;
    },
    /** Worn apron under a structure (elliptical, frayed). kind: patch kind. */
    apron(x, y, rx, ry, kind = 'earth', strength = 1) { return T.patches([{ x, y, r: rx, ry, kind, strength }]); },
    /** A stream through points [[x, y], ...]. o: {width (water), bank, colors}. Returns the sampled line. */
    stream(points, o = {}) {
      const line = catmull(points, 24);
      const hw0 = (o.width ?? 0.22) / 2, bank = o.bank ?? 0.12;
      const df = distField(line, region, hw0 + bank + 0.15);
      for (const [k, { d, i, lat, tx, ty, gx, gy }] of df) {
        const wob = (fbm2(tx * 2.5 + 200, ty * 2.5, 3) - 0.5) * 0.08;
        const hw = hw0 + 0.035 * Math.sin(i * 0.05) + wob, bk = hw + bank + wob * 0.6;
        const sp = hash2(gx, gy);
        if (d < bk) {
          const bt = smoothstep(bk, hw + 0.02, d);
          lerpInto(k, [82 + (sp - 0.5) * 24, 74 + (sp - 0.5) * 20, 56 + (sp - 0.5) * 14], bt * 0.8);
          if (d > hw - 0.03 && sp > 0.9) lerpInto(k, [138, 134, 124], 0.6);
        }
        if (d < hw) {
          const depth = smoothstep(hw, hw * 0.2, d);
          const rip = noise2(i * 0.08, lat * 16 + 3) * noise2(i * 0.025 + 50, lat * 6);
          const hl = smoothstep(0.42, 0.7, rip) * 0.5 + (sp > 0.985 ? 0.5 : 0);
          const edge = smoothstep(hw, hw - 0.025, d);
          const W0 = o.colors?.[0] ?? [86, 108, 104], W1 = o.colors?.[1] ?? [46, 74, 84];
          lerpInto(k, [mix(W0[0], W1[0], depth) + hl * 60, mix(W0[1], W1[1], depth) + hl * 66, mix(W0[2], W1[2], depth) + hl * 64], edge);
          // dark band along the shaded bank (sun from the north-west: south-east banks are lit)
          lerpInto(k, [30, 40, 40], smoothstep(hw - 0.06, hw, d) * 0.35 * (lat > 0 ? 1 : 0.3));
        }
      }
      return line;
    },
    /**
     * A road along a path {xs, ys} (tiles) or a Path from src/path.ts. o: {kind, width, shoulder, lines (bool),
     * kerb (bool), seed}. kinds: 'asphalt' (two-lane country road), 'trail' (trampled earth with a grass
     * crown), 'earth' (packed road, optional kerb stones), 'cobbles', 'paving' (flagstones), 'glass' (future guideway).
     */
    road(path, o = {}) {
      const line = toLine(path);
      const kind = o.kind ?? 'asphalt';
      const hw0 = (o.width ?? 0.66) / 2, sh = o.shoulder ?? (kind === 'trail' ? 0.18 : 0.14);
      const df = distField(line, region, hw0 + sh + 0.35);
      for (const [k, { d, i, lat, tx, ty, gx, gy }] of df) {
        const en = fbm2(tx * 1.6 + 70, ty * 1.6 + 5, 4);
        const sp = hash2(gx, gy), gr = grain(gx, gy);
        const s = i * line.step; // arc length
        // worn verge: earth and trampled grass, fraying into the ground
        const wear = smoothstep(hw0 + sh + 0.3, hw0 + 0.05, d + (en - 0.5) * 0.3);
        if (wear > 0) {
          const ec = [86 + gr * 24, 74 + gr * 22, 56 + gr * 18];
          const keep = noise2(gx * 0.5 + 5, gy * 0.5 + 5) > 0.5 ? 0.4 * (1 - wear) : 0;
          lerpInto(k, ec, wear * 0.8 * (1 - keep));
        }
        const edgeN = (noise2(i * 0.11, lat > 0 ? 3 : 9) - 0.5) * 0.05 + (sp - 0.5) * 0.02;
        const hw = hw0 + (kind === 'trail' ? edgeN * 3 + (en - 0.5) * 0.12 : edgeN);
        const al = Math.abs(lat);
        if (kind === 'asphalt') {
          const shw = smoothstep(hw + sh * 0.9 + (en - 0.5) * 0.06, hw + 0.02, d);
          if (shw > 0) lerpInto(k, [110 + gr * 34, 104 + gr * 32, 92 + gr * 28], shw * 0.75); // gravel shoulder
          const as = smoothstep(hw + 0.012, hw - 0.012, d);
          if (as > 0) {
            const st = fbm2(tx * 3 + 300, ty * 3, 3);
            let a = 64 + (st - 0.5) * 16 + gr * 12;
            const wt = Math.exp(-Math.pow((al - hw * 0.48) / 0.05, 2)); // polished wheel tracks
            a -= wt * 5;
            let r = a, g = a, b = a + 2;
            const patch = smoothstep(0.7, 0.74, fbm2(tx * 1.3 + 50, ty * 1.3, 3)); // repaired patches
            r -= patch * 8; g -= patch * 8; b -= patch * 7;
            if (o.lines !== false) {
              const brk = noise2(i * 0.25, 5) > 0.3 ? 1 : 0.35;
              const el = smoothstep(0.014, 0.006, Math.abs(al - (hw0 - 0.05))) * 0.42 * brk * (sp > 0.15 ? 1 : 0.3);
              const dash = (s % 0.6) < 0.3 ? 1 : 0;
              const cl = smoothstep(0.018, 0.008, al) * dash * 0.55 * (0.6 + 0.4 * noise2(i * 0.3, 2)) * (sp > 0.1 ? 1 : 0.4);
              r = mix(r, 196, el); g = mix(g, 196, el); b = mix(b, 186, el);
              r = mix(r, 206, cl); g = mix(g, 186, cl); b = mix(b, 112, cl);
            }
            const cr = noise2(tx * 17 + 7, ty * 17); if (Math.abs(cr - 0.5) < 0.011 && noise2(gx * 0.5, gy * 0.5) > 0.4) { r -= 12; g -= 12; b -= 12; }
            lerpInto(k, [r, g, b], as);
          }
        } else if (kind === 'trail' || kind === 'earth') {
          const as = smoothstep(hw + 0.05, hw - 0.04, d);
          if (as > 0) {
            const ruts = kind === 'earth' ? Math.exp(-Math.pow((al - hw * 0.5) / 0.06, 2)) : 0;
            const crown = kind === 'trail' ? smoothstep(0.1, 0.02, al) * (noise2(i * 0.2, 7) > 0.45 ? 0.5 : 0.15) : 0;
            const base = kind === 'earth' ? [112, 96, 72] : [100, 84, 62];
            let r = base[0] + gr * 26 - ruts * 12, g = base[1] + gr * 24 - ruts * 11, b = base[2] + gr * 20 - ruts * 9;
            if (sp > 0.95) { r += 22; g += 20; b += 16; }
            lerpInto(k, [r, g, b], as * (1 - crown));
            if (o.kerb && kind === 'earth') {
              const kb = smoothstep(0.03, 0.012, Math.abs(d - hw));
              const block = (s * 9) % 1 < 0.88 ? 1 : 0.2;
              const kc = 118 + (hash2(Math.floor(s * 9), lat > 0 ? 1 : 2) - 0.5) * 30 + gr * 16;
              lerpInto(k, [kc, kc * 0.96, kc * 0.88], kb * block);
            }
          }
        } else if (kind === 'cobbles' || kind === 'paving') {
          const as = smoothstep(hw + 0.012, hw - 0.012, d);
          if (as > 0) {
            const u = s, v = lat;
            const c = kind === 'cobbles' ? cells(u * 11, v * 11, 1) : flags(u * 3.2, v * 3.2);
            const stoneC = kind === 'cobbles' ? 104 + (c.id - 0.5) * 34 : 116 + (c.id - 0.5) * 22;
            const mortar = smoothstep(kind === 'cobbles' ? 0.1 : 0.04, 0.0, c.edge);
            const lit = kind === 'cobbles' ? (0.5 - c.dy) * 18 + (0.5 - c.dx) * 8 : 0; // rounded tops lit from NW
            let r = stoneC + lit + gr * 12, g = stoneC * 0.97 + lit + gr * 12, b = stoneC * 0.9 + lit + gr * 10;
            r = mix(r, 58, mortar); g = mix(g, 54, mortar); b = mix(b, 48, mortar);
            if (o.kerb !== false) {
              const kb = smoothstep(0.05, 0.03, hw - d);
              r = mix(r, 124 + gr * 12, kb); g = mix(g, 120 + gr * 12, kb); b = mix(b, 112 + gr * 10, kb);
              const kl = smoothstep(0.01, 0.0, Math.abs(hw - 0.05 - d)); r -= kl * 30; g -= kl * 30; b -= kl * 30;
            }
            lerpInto(k, [r, g, b], as);
          }
        } else if (kind === 'glass') {
          const as = smoothstep(hw + 0.012, hw - 0.012, d);
          if (as > 0) {
            const pane = flags(s * 2.5, lat * 2.5);
            let r = 28 + (pane.id - 0.5) * 8 + gr * 6, g = 36 + (pane.id - 0.5) * 8 + gr * 6, b = 44 + (pane.id - 0.5) * 10 + gr * 7;
            const seam = smoothstep(0.03, 0.0, pane.edge); r = mix(r, 70, seam); g = mix(g, 76, seam); b = mix(b, 82, seam);
            const refl = smoothstep(0.55, 0.8, noise2(tx * 1.2 - ty * 0.8, ty * 0.3)) * 28; r += refl; g += refl * 1.05; b += refl * 1.1;
            const strip = smoothstep(0.014, 0.004, Math.abs(al - hw * 0.72));
            const sc = o.strip ?? [150, 240, 235];
            r = mix(r, sc[0], strip); g = mix(g, sc[1], strip); b = mix(b, sc[2], strip);
            const rim = smoothstep(0.03, 0.0, Math.abs(d - hw + 0.02)); r = mix(r, 190, rim * 0.7); g = mix(g, 196, rim * 0.7); b = mix(b, 200, rim * 0.7);
            lerpInto(k, [r, g, b], as);
          }
        }
      }
      return line;
    },
    /** Two steel rails with sleepers' hint along a path (lay over a road). */
    rails(path, o = {}) {
      const line = toLine(path), g = (o.gauge ?? 0.34) / 2;
      const df = distField(line, region, g + 0.08);
      for (const [k, { d, i, lat, gx, gy }] of df) {
        const al = Math.abs(lat), s = i * line.step;
        const rail = smoothstep(0.016, 0.008, Math.abs(al - g));
        const groove = smoothstep(0.022, 0.014, Math.abs(al - g + 0.016)) * (1 - rail);
        const gr = hash2(gx, gy) - 0.5;
        lerpInto(k, [44, 40, 36], groove * 0.7);
        lerpInto(k, [150 + gr * 30, 150 + gr * 30, 152 + gr * 30], rail * (al < g ? 0.95 : 0.75));
        if (o.sleepers && al < g + 0.05 && (s * 8) % 1 < 0.35) lerpInto(k, [70, 56, 42], 0.5 * (1 - rail));
        void d;
      }
      return line;
    },
    /** Custom per-pixel layer over a region (tiles). fn(x, y, rgb, gx, gy): edit rgb in place. */
    fn(fn, x0 = ox, y0 = oy, x1 = ox + W / ppt, y1 = oy + H / ppt) {
      region(x0, y0, x1, y1, (k, tx, ty, gx, gy) => { const c = get(k); fn(tx, ty, c, gx, gy); set(k, c[0], c[1], c[2]); });
      return T;
    },
    /** Shade the ground under a polyline (e.g. a soft dark seam where a ridge meets the grass). */
    darken(points, width, amount = 0.3) {
      const line = catmull(points, 16);
      for (const [k, { d }] of distField(line, region, width)) { const t = smoothstep(width, 0, d) * amount; buf[k * 3] *= 1 - t; buf[k * 3 + 1] *= 1 - t; buf[k * 3 + 2] *= 1 - t; }
      return T;
    },
    /** Finish: returns a canvas. Also usable mid-way to draw 2D extras with its context. */
    canvas() {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const im = new ImageData(W, H);
      for (let k = 0; k < W * H; k++) { im.data[k * 4] = clamp(buf[k * 3], 0, 255); im.data[k * 4 + 1] = clamp(buf[k * 3 + 1], 0, 255); im.data[k * 4 + 2] = clamp(buf[k * 3 + 2], 0, 255); im.data[k * 4 + 3] = 255; }
      c.getContext('2d').putImageData(im, 0, 0);
      return c;
    },
    /** Copy a canvas (e.g. after 2D drawing) back into the buffer so later layers paint over it. */
    absorb(c) {
      const d = c.getContext('2d').getImageData(0, 0, W, H).data;
      for (let k = 0; k < W * H; k++) { buf[k * 3] = d[k * 4]; buf[k * 3 + 1] = d[k * 4 + 1]; buf[k * 3 + 2] = d[k * 4 + 2]; }
      return T;
    },
  };
  return T;
}

// ---- helpers ----
/** Catmull-Rom through points, resampled every 0.02 tile: {xs, ys, step}. */
export function catmull(pts, perSeg = 24) {
  const xs = [], ys = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < perSeg; k++) {
      const t = k / perSeg, t2 = t * t, t3 = t2 * t;
      for (let c = 0; c < 2; c++) (c ? ys : xs).push(0.5 * ((2 * p1[c]) + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3));
    }
  }
  xs.push(pts[pts.length - 1][0]); ys.push(pts[pts.length - 1][1]);
  return resample(xs, ys, 0.02);
}
function resample(xs, ys, step) {
  const ox = [xs[0]], oy = [ys[0]]; let acc = 0;
  for (let i = 1; i < xs.length; i++) {
    let x0 = xs[i - 1], y0 = ys[i - 1]; const x1 = xs[i], y1 = ys[i];
    let seg = Math.hypot(x1 - x0, y1 - y0);
    while (acc + seg >= step) { const f = (step - acc) / seg; x0 += (x1 - x0) * f; y0 += (y1 - y0) * f; ox.push(x0); oy.push(y0); seg = Math.hypot(x1 - x0, y1 - y0); acc = 0; }
    acc += seg;
  }
  return { xs: ox, ys: oy, step };
}
/** Accepts a Path (src/path.ts), {xs, ys} or a point list, returns {xs, ys, step}. */
export function toLine(p) {
  if (Array.isArray(p)) return catmull(p);
  if (p.px) return resample(Array.from(p.px), Array.from(p.py), 0.02);
  return p.step ? p : resample(p.xs, p.ys, 0.02);
}
// distance field from a sampled line, within reach (tiles): Map pixel index -> {d, i, lat, tx, ty, gx, gy}
function distField(line, region, reach) {
  const out = new Map();
  const { xs, ys } = line, n = xs.length;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let i = 0; i < n; i++) { x0 = Math.min(x0, xs[i]); x1 = Math.max(x1, xs[i]); y0 = Math.min(y0, ys[i]); y1 = Math.max(y1, ys[i]); }
  // bucket samples on a grid for speed
  const G = Math.max(reach, 0.25), grid = new Map();
  for (let i = 0; i < n; i++) { const key = Math.floor(xs[i] / G) + ',' + Math.floor(ys[i] / G); if (!grid.has(key)) grid.set(key, []); grid.get(key).push(i); }
  region(x0 - reach, y0 - reach, x1 + reach, y1 + reach, (k, tx, ty, gx, gy) => {
    const cx = Math.floor(tx / G), cy = Math.floor(ty / G);
    let best = 1e9, bi = -1;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const L = grid.get((cx + a) + ',' + (cy + b)); if (!L) continue;
      for (const i of L) { const d = (xs[i] - tx) ** 2 + (ys[i] - ty) ** 2; if (d < best) { best = d; bi = i; } }
    }
    if (bi < 0) return;
    const d = Math.sqrt(best);
    if (d > reach) return;
    const a = Math.max(0, bi - 1), b = Math.min(n - 1, bi + 1);
    let hx = xs[b] - xs[a], hy = ys[b] - ys[a]; const hl = Math.hypot(hx, hy) || 1; hx /= hl; hy /= hl;
    const lat = hx * (ty - ys[bi]) - hy * (tx - xs[bi]);
    out.set(k, { d, i: bi, lat, tx, ty, gx, gy });
  });
  return out;
}
// Voronoi cells (cobbles): distance to the border, cell id, position inside the cell (dx, dy in 0..1)
function cells(u, v, jitter = 1) {
  const iu = Math.floor(u), iv = Math.floor(v);
  let d1 = 9, d2 = 9, id = 0, cx = 0, cy = 0;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const px = iu + a + 0.5 + (hash2(iu + a, iv + b) - 0.5) * 0.7 * jitter, py = iv + b + 0.5 + (hash2(iv + b + 31, iu + a) - 0.5) * 0.7 * jitter;
    const d = Math.hypot(u - px, v - py);
    if (d < d1) { d2 = d1; d1 = d; id = hash2(iu + a + 7, iv + b + 3); cx = px; cy = py; } else if (d < d2) d2 = d;
  }
  return { edge: d2 - d1, id, dx: clamp((u - cx) + 0.5), dy: clamp((v - cy) + 0.5) };
}
// rectangular flagstones in running bond
function flags(u, v) {
  const row = Math.floor(v), uu = u + (row % 2) * 0.5 + hash2(row, 5) * 0.3, col = Math.floor(uu);
  const fu = uu - col, fv = v - row;
  return { edge: Math.min(fu, 1 - fu, fv, 1 - fv) * 0.25, id: hash2(col, row), dx: fu, dy: fv };
}
export { hexRgb };
