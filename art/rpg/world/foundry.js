// The dark board of the tower RPG world: a fortified installation under a night sky, built for the gunmetal
// towers to stand on. Same map as every board of the old game (src/config.ts WAYPOINTS and SCENERY_TILES;
// src/path.ts): the lane, the buildable tiles and the three scenery plots are exactly where they were.
//
// Look (VISION pillar 8 and the round-2 brief): dark plating and concrete; every buildable tile an armoured
// pad with bevelled edges, corner bolts and a recessed gutter around it, so the build grid reads without the
// placing overlay; the lane a darker guideway outlined by steel kerbs with a thin cyan light line inside and
// small amber lamps outside; sparse low scenery that never hides an enemy (corner beacons, pipes on the plots,
// cooling units, a power pylon, a landing pad) and a fortified gate with a cyan reactor core at the exit. The
// ground stays darker and less saturated than any enemy: red units, shots and the towers' light strips pop.
// Our own design. Painted with art/rpg/world/ground.js; models from the shared kit and art/rpg/kit.js.
import * as K from '../../kit/index.js';
import * as R from '../kit.js';
const { THREE, clamp, smoothstep, mix, hash2, noise2, fbm2 } = K;

const HW = 0.31; // half width of the guideway (tiles), as the garden board
const CYAN = [52, 128, 138], AMBER = [138, 92, 40];

/** Distance from a board point to the lane centre, with the arc length s and the signed lateral offset. */
function laneField(path) {
  const xs = path.px, ys = path.py, n = path.n, G = 1, grid = new Map();
  for (let i = 0; i < n; i++) { const k = Math.floor(xs[i] / G) + ',' + Math.floor(ys[i] / G); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); }
  const out = { d: 9, s: 0, lat: 0 };
  return (x, y) => {
    const cx = Math.floor(x / G), cy = Math.floor(y / G);
    let best = 1e9, bi = -1;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const L = grid.get((cx + a) + ',' + (cy + b)); if (!L) continue;
      for (const i of L) { const d = (xs[i] - x) ** 2 + (ys[i] - y) ** 2; if (d < best) { best = d; bi = i; } }
    }
    out.d = 9;
    if (bi >= 0) { out.d = Math.sqrt(best); out.s = bi * 0.05; out.lat = path.tx[bi] * (y - ys[bi]) - path.ty[bi] * (x - xs[bi]); }
    // straight runs off the top and bottom edges
    if (y < ys[0] + 0.02 && Math.abs(x - 1.5) < out.d) { out.d = Math.abs(x - 1.5); out.s = y - ys[0]; out.lat = 1.5 - x; }
    if (y > ys[n - 1] - 0.02 && Math.abs(x - 4.5) < out.d) { out.d = Math.abs(x - 4.5); out.s = (n - 1) * 0.05 + (y - ys[n - 1]); out.lat = 4.5 - x; }
    return out;
  };
}

const lerp3 = (c, t, k) => { c[0] = mix(c[0], t[0], k); c[1] = mix(c[1], t[1], k); c[2] = mix(c[2], t[2], k); };
const add3 = (c, v) => { c[0] += v; c[1] += v; c[2] += v; };

export default async function foundry(B) {
  const T = B.ground;
  const lf = laneField(B.path);
  const plot = (c, r) => B.isPlotTile(c, r);
  T.fn((x, y, c, gx, gy) => {
    const col = Math.floor(x), row = Math.floor(y), fx = x - col, fy = y - row;
    const inGrid = col >= 0 && col < 10 && row >= 0 && row < 14;
    const grime = fbm2(x * 0.9 + 3, y * 0.9, 4), fine = fbm2(x * 9, y * 9, 3), sp = hash2(gx * 1.7, gy * 2.3) - 0.5;
    // ---- deck: dark concrete in large cast slabs (half-tile grid), grime and fine grain
    let v = 33 + (grime - 0.5) * 10 + (fine - 0.5) * 5 + sp * 5;
    c[0] = v; c[1] = v + 3; c[2] = v + 7;
    {
      const u = x * 2, w = y * 2, fu = u - Math.floor(u), fw = w - Math.floor(w);
      const seam = Math.max(smoothstep(0.035, 0.0, Math.min(fu, 1 - fu)), smoothstep(0.035, 0.0, Math.min(fw, 1 - fw)));
      add3(c, (hash2(Math.floor(u) + 11, Math.floor(w) + 7) - 0.5) * 5 - seam * 9);
      // a lit lip on the north-west side of each seam (light from the north-west)
      const lip = smoothstep(0.06, 0.035, fu) * (fu > 0.035 ? 1 : 0) + smoothstep(0.06, 0.035, fw) * (fw > 0.035 ? 1 : 0);
      add3(c, lip * 3);
    }
    // oil stains and wear
    const stain = smoothstep(0.62, 0.8, fbm2(x * 1.6 + 40, y * 1.6 - 9, 4));
    lerp3(c, [18, 20, 23], stain * 0.45);
    // ---- margins (above and below the grid): heavier plating with hazard edging at the grid line
    if (y < 0 || y > 14) {
      const u = x / 0.5, fu = u - Math.floor(u);
      add3(c, -4 + smoothstep(0.04, 0.0, Math.min(fu, 1 - fu)) * -8);
      const e = y < 0 ? -y : y - 14;
      if (e < 0.06) { const hz = ((x + y) * 6) % 1 < 0.5; lerp3(c, hz ? [92, 78, 38] : [26, 26, 26], smoothstep(0.06, 0.045, e) * 0.85); }
    }
    // ---- scenery plots: grated industrial floor
    if (inGrid && plot(col, row)) {
      const u = x * 10, w = y * 10, fu = u - Math.floor(u), fw = w - Math.floor(w);
      const bar = Math.min(fu, fw) < 0.18 ? 1 : 0;
      lerp3(c, bar ? [44, 48, 53] : [16, 18, 21], 0.8);
      // edge where the plot meets the other ground: a steel frame
      const nb = (dc, dr) => plot(col + dc, row + dr);
      const ed = Math.min(nb(-1, 0) ? 1 : fx, nb(1, 0) ? 1 : 1 - fx, nb(0, -1) ? 1 : fy, nb(0, 1) ? 1 : 1 - fy);
      if (ed < 0.05) lerp3(c, [58, 62, 68], 0.9);
    }
    // ---- build pads: an armoured plate on every buildable tile, bevelled, bolted, in a recessed gutter
    if (inGrid && B.isBuildable(col, row)) {
      const m = 0.055, ch = 0.12; // margin to the tile edge, corner chamfer
      const px = Math.min(fx, 1 - fx), py = Math.min(fy, 1 - fy);
      const sd = Math.min(px, py, (px + py - ch) * 0.7071) - m; // > 0 inside the pad
      if (sd < 0) {
        // gutter: dark recess, a faint shadow line inside the pad's south-east edge
        const k = smoothstep(0.0, -0.012, sd);
        lerp3(c, [15, 17, 20], 0.85 * k + 0.4 * (1 - k));
      } else {
        // pad: brushed gunmetal, a little lighter than the deck, per-pad tint
        const id = hash2(col * 7 + 1, row * 13 + 5);
        const br = (noise2(x * 60, y * 4 + id * 9) - 0.5) * 3;
        let pv = 45 + (id - 0.5) * 4 + br + (grime - 0.5) * 6 + sp * 3;
        c[0] = pv; c[1] = pv + 4; c[2] = pv + 9;
        // bevel: a sloped band at the rim, lit on the north-west, dark on the south-east
        const bev = smoothstep(0.03, 0.0, sd);
        if (bev > 0) {
          const nx = fx < 0.5 ? -1 : 1, ny = fy < 0.5 ? -1 : 1;
          const facing = (px < py ? -nx : 0) + (py <= px ? -ny : 0); // +1 when the rim faces north-west
          add3(c, bev * (facing > 0 ? 20 : -14));
        }
        // inner panel line and a raised centre plate where the tower stands
        const inner = Math.abs(sd - 0.075);
        add3(c, -smoothstep(0.006, 0.0, inner) * 9 + smoothstep(0.012, 0.006, Math.abs(sd - 0.083)) * 4);
        // corner bolts (hex heads, lit side)
        for (const [bx, by] of [[0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]]) {
          const dd = Math.hypot(fx - bx, fy - by);
          if (dd < 0.022) { const hl = (by - fy + bx - fx) * 30; add3(c, 14 + hl * 0.6 - smoothstep(0.016, 0.022, dd) * 18); }
        }
        // corner ticks: small L marks, dim cyan, on two diagonal corners only (sparingly)
        const tk = (cx0, cy0, sx, sy) => {
          const ux = (fx - cx0) * sx, uy = (fy - cy0) * sy;
          return (ux >= 0 && ux < 0.1 && uy >= 0 && uy < 0.012) || (uy >= 0 && uy < 0.1 && ux >= 0 && ux < 0.012);
        };
        if (tk(0.105, 0.105, 1, 1) || tk(0.895, 0.895, -1, -1)) lerp3(c, [CYAN[0] * 0.8, CYAN[1] * 0.8, CYAN[2] * 0.8], 0.85);
        // wear on the pad: scuffs
        lerp3(c, [30, 33, 37], smoothstep(0.7, 0.85, fbm2(x * 5 + 20, y * 5, 3)) * 0.4);
      }
    }
    // ---- the guideway
    const L = lf(x, y), d = L.d, al = Math.abs(L.lat);
    if (d < HW + 0.2) {
      // shadow on the deck beside the kerb
      const sh = smoothstep(HW + 0.2, HW + 0.085, d) * (d > HW + 0.085 ? 1 : 0);
      add3(c, -sh * 8);
    }
    if (d < HW + 0.085) {
      if (d < HW) {
        // deck of the guideway: darker than the pads, segmented, two rails, faint chevrons in the travel direction
        const seg = L.s / 0.25, fs = seg - Math.floor(seg);
        let gv = 23 + (hash2(Math.floor(seg), al < 0.15 ? 1 : 2) - 0.5) * 4 + (fine - 0.5) * 4 + sp * 3;
        const r0 = [gv, gv + 3, gv + 8];
        add3(r0, -smoothstep(0.03, 0.0, Math.min(fs, 1 - fs)) * 8);
        const rail = smoothstep(0.012, 0.006, Math.abs(al - 0.15));
        const groove = smoothstep(0.02, 0.012, Math.abs(al - 0.15 + 0.014)) * (1 - rail);
        lerp3(r0, [12, 13, 15], groove * 0.8);
        lerp3(r0, [72, 77, 84], rail * 0.9);
        const chev = (L.s - al * 0.9) * 2, fc = chev - Math.floor(chev);
        if (al < 0.1 && fc < 0.1) add3(r0, 6 * (1 - al / 0.1));
        // the cyan light line just inside each kerb (the outline that makes the lane read)
        const ls = smoothstep(0.009, 0.003, Math.abs(d - (HW - 0.035)));
        lerp3(r0, CYAN, ls);
        const halo = smoothstep(0.04, 0.0, Math.abs(d - (HW - 0.035))) * (1 - ls);
        r0[0] += halo * 3; r0[1] += halo * 9; r0[2] += halo * 10;
        const a = smoothstep(HW, HW - 0.006, d);
        lerp3(c, r0, a);
      }
      // kerb: steel, with joints every half tile, lit on its north-west face
      const kb = smoothstep(HW - 0.004, HW + 0.004, d) * smoothstep(HW + 0.085, HW + 0.077, d);
      if (kb > 0) {
        const j = (L.s * 2) % 1;
        let kv = 54 + sp * 5 - smoothstep(0.03, 0.0, Math.min(j, 1 - j)) * 18;
        const kc = [kv, kv + 4, kv + 9];
        const top = smoothstep(HW + 0.03, HW + 0.012, d); // inner bevel
        add3(kc, top * 8);
        lerp3(c, kc, kb);
      }
    }
    // amber lamps set into the deck just outside the kerb, every half tile, alternating sides
    if (d > HW + 0.06 && d < HW + 0.16) {
      const q = L.s * 2, iq = Math.round(q), side = L.lat > 0 ? 1 : 0;
      if ((iq + side) % 2 === 0) {
        const dd = Math.hypot((q - iq) / 2, d - (HW + 0.11));
        if (dd < 0.06) {
          const core = smoothstep(0.02, 0.013, dd), glow = smoothstep(0.06, 0.0, dd) * 0.3;
          c[0] += glow * 26; c[1] += glow * 14; c[2] += glow * 3;
          lerp3(c, [20, 20, 22], smoothstep(0.028, 0.022, dd) * (1 - core));
          lerp3(c, AMBER, core);
        }
      }
    }
    // the breach: scorched, cracked ground fanning in from the blown gate, a dull ember glow at its heart
    { const bx = x - 1.5, by = y + 0.2, rr = Math.hypot(bx * 0.8, by);
      if (rr < 1.3) {
        const sc = smoothstep(1.3, 0.2, rr + (fbm2(x * 3, y * 3, 3) - 0.5) * 0.5);
        lerp3(c, [14, 12, 11], sc * 0.7);
        const ang = Math.atan2(by, bx), crack = Math.abs(noise2(ang * 7, rr * 2.5) - 0.5);
        if (crack < 0.03 && rr > 0.15) lerp3(c, [8, 8, 9], 0.8 * smoothstep(1.2, 0.4, rr));
        // embers: a dull glowing burn fanning in through the gap and along the first metres of guideway
        const em = smoothstep(0.62, 0.0, rr) * (0.55 + 0.45 * noise2(x * 12, y * 12)) * (Math.abs(bx) < 0.5 ? 1 : 0.5);
        c[0] += em * 70; c[1] += em * 22; c[2] += em * 3;
        // molten splash marks
        if (hash2(Math.floor(x * 18), Math.floor(y * 18)) > 0.985 && rr < 0.9) { c[0] += 40; c[1] += 14; }
      } }
    // night: broad pools of light and shade so the plain grid does not read as wallpaper, and a cool cast
    const pool = 0.84 + 0.26 * fbm2(x * 0.32 + 7, y * 0.32 + 2, 3);
    c[0] *= pool; c[1] *= pool; c[2] = c[2] * pool + 2;
  }, -0.2, -0.6, 10.2, 14.6);

  const S = { exposure: 0.42, shadow: 0.7 };
  // ---- top margin: the breached barrier
  B.place(barrier(1.02 + 0.1, 'L'), (-0.1 + 1.02) / 2, -0.18, { ...S, name: 'barrier', sort: -0.4 });
  B.place(barrier(10.1 - 1.98, 'R'), (1.98 + 10.1) / 2, -0.18, { ...S, name: 'barrier', sort: -0.4 });
  // the breach: the blast gate the swarm blew in. Torn frame posts at the wall, both door leaves thrown inward
  // onto the lane tile beside the guideway (low, never over the line the enemies walk), smouldering edges
  B.place(breachFrame(-1), 0.96, -0.2, { ...S, name: 'breach frame', sort: -0.15 });
  B.place(breachFrame(1), 2.04, -0.2, { ...S, name: 'breach frame', sort: -0.15 });
  B.place(doorLeaf(-1), 1.13, 0.22, { ...S, name: 'door leaf', sort: 0.2 });
  B.place(doorLeaf(1), 1.87, 0.36, { ...S, name: 'door leaf', sort: 0.34 });
  B.place(debrisPile(3), 1.1, 0.72, { ...S, name: 'debris', sort: 0.72 });
  B.place(debrisPile(8), 1.9, 0.86, { ...S, name: 'debris', sort: 0.86 });
  // ---- beacons on the outer corners of the lane's turns (lane tiles, off the line the enemies walk)
  const corners = [[1.13, 2.87], [8.87, 2.13], [8.87, 5.87], [1.13, 5.13], [1.13, 8.87], [8.87, 8.13], [8.87, 11.87], [4.13, 11.13]];
  corners.forEach(([x, y], i) => B.place(beacon(i % 2 ? 'cyan' : 'orange'), x, y, { ...S, name: 'beacon' }));
  // ---- the three scenery plots
  B.place(coolingBlock(), 6.95, 0.55, { ...S, name: 'cooling block', quality: 1, sort: 0.55 });
  B.place(tank(), 9.5, 1.2, { ...S, name: 'tank', quality: 1, sort: 1.2 });
  B.place(landingPad(), 1.0, 13.0, { ...S, name: 'landing pad', quality: 1, sort: 13.0 });
  B.place(pylon(), 9.5, 13.1, { ...S, name: 'pylon', quality: 1, sort: 13.1 });
  B.place(cabinets(), 8.55, 13.5, { ...S, name: 'transformers', quality: 1, sort: 13.5 });
  B.place(cabinets(true), 9.5, 12.5, { ...S, name: 'transformers', quality: 1, sort: 12.5 });
  // ---- bottom margin: the fortified gate and the wall
  // the fortress gate: its footprint stays in the bottom margin (y > 14), across x 2.95 .. 6.05
  B.place(gate(), 4.5, 14.26, { ...S, name: 'gate', quality: 1, ss: 2, sort: 14.26 });
  for (const [x0, x1] of [[-0.1, 2.9], [6.1, 10.1]]) B.place(wall(x1 - x0), (x0 + x1) / 2, 14.36, { ...S, name: 'wall', sort: 14.36 });
}

// ---------------------------------------------------------------- scenery models

const M = () => R.mats();
const conc = () => K.concrete(0x2c2e31, { grime: 0.6 });
/** A straight run along board x (the model is built along x and turned to face the camera, as the garden board). */
const alongX = (part) => { part.rotation.y = K.yawFor(0, 1); return K.group(part); };

/** The breached barrier along the top edge: heavy armoured wall segments with hazard lights. */
export function barrier(L, which) {
  const m = M(), part = K.group();
  part.add(R.cbox(L, 0.08, 0.2, m.dark, { c: 0.02 }, 0, 0, 0));
  part.add(R.cbox(L - 0.02, 0.26, 0.12, m.plateDark, { c: 0.03, taper: 0.12, taperX: false }, 0, 0.08, 0));
  part.add(R.cbox(L, 0.03, 0.14, m.plateDark, { c: 0.01 }, 0, 0.33, 0));
  const n = Math.max(2, Math.round(L / 0.55));
  for (let i = 0; i <= n; i++) {
    const x = -L / 2 + i * L / n;
    if ((which === 'L' && i === n) || (which === 'R' && i === 0)) continue;
    part.add(R.cbox(0.09, 0.38, 0.17, m.plate2, { c: 0.02, taper: 0.1 }, x, 0.0, 0));
    part.add(K.at(R.strip(0.05, 0.012, 'orange', { intensity: 2.2 }), x, 0.3, 0.087));
  }
  for (let i = 0; i < n; i++) part.add(K.at(R.vents(0.22, 0.08, 3), -L / 2 + (i + 0.5) * L / n, 0.24, 0.061));
  return alongX(part);
}

/** A torn frame post of the blast gate at the wall: a heavy pillar, bent, with a smouldering torn edge. */
export function breachFrame(dir) {
  const m = M(), part = K.group();
  part.add(R.cbox(0.2, 0.08, 0.26, m.dark, { c: 0.02 }, 0, 0, 0));
  const p = K.group(); p.position.y = 0.06; p.rotation.z = dir * 0.16; part.add(p);
  p.add(R.cbox(0.13, 0.46, 0.2, m.plateDark, { c: 0.03, taper: 0.12 }, 0, 0, 0));
  for (let i = 0; i < 3; i++) p.add(R.cbox(0.135, 0.025, 0.205, m.dark, { c: 0.006 }, 0, 0.08 + i * 0.12, 0));
  // hazard chevrons on the frame face (dull yellow and black), half torn away
  for (let i = 0; i < 3; i++) p.add(K.at(R.cbox(0.11, 0.03, 0.008, i % 2 ? m.black : K.paint(0x6e5c22, { panels: 0, rough: 0.8 }), { c: 0.004 }), 0, 0.33 + i * 0.03, 0.102));
  // the torn edge facing the gap: jagged steel, an ember glow inside it
  const edge = K.group(); edge.position.set(-dir * 0.07, 0.0, 0); p.add(edge);
  for (let i = 0; i < 5; i++) { const sh = K.taper([[0, 0.05 + i * 0.08, (i % 2 - 0.5) * 0.08], [-dir * (0.05 + (i % 3) * 0.03), 0.09 + i * 0.08, (i % 2 - 0.5) * 0.1]], 0.02, 0.003, m.steel, 6, 5); edge.add(sh); }
  const em = R.cbox(0.016, 0.36, 0.16, R.lit(0xff5a14, 2.4), { c: 0.004 }, 0, 0.04, 0); em.userData.noShadow = true; edge.add(em);
  // a warning lamp, knocked askew
  const l = K.at(K.sphere(0.02, R.lit('orange', 2.6), 0, 0, 0, 10), dir * 0.02, 0.56, 0.0); l.userData.noShadow = true; p.add(l);
  return alongX(part);
}

/** A door leaf of the blast gate, blown inward, lying tilted against its own debris beside the guideway. */
export function doorLeaf(dir) {
  const m = M(), part = K.group();
  const d = K.group(); d.rotation.set(-1.15, dir * 0.5, dir * 0.25); d.position.set(0, 0.03, 0); part.add(d);
  d.add(R.cbox(0.22, 0.36, 0.05, m.plateDark, { c: 0.02 }, 0, 0, 0));
  for (let i = 0; i < 3; i++) d.add(R.cbox(0.225, 0.03, 0.055, m.dark, { c: 0.006 }, 0, 0.06 + i * 0.11, 0));
  d.add(R.cbox(0.06, 0.36, 0.06, m.dark, { c: 0.01 }, dir * 0.08, 0, 0));
  // dented, scorched face and a glowing tear
  d.add(R.cbox(0.16, 0.012, 0.052, R.lit(0xff6a1c, 1.4), { c: 0.003 }, -dir * 0.02, 0.28, 0));
  return part;
}

/** A low pile of broken plates and a bent beam. */
export function debrisPile(seed) {
  const m = M(), g = K.group(), Rn = K.rng(seed);
  for (let i = 0; i < 5; i++) {
    const a = Rn() * 6.28, r = Rn() * 0.08;
    const p = R.cbox(0.07 + Rn() * 0.05, 0.014, 0.05 + Rn() * 0.04, i % 2 ? m.plateDark : m.dark, { c: 0.004 }, 0, 0, 0);
    p.position.set(Math.cos(a) * r, 0.006 + i * 0.006, Math.sin(a) * r); p.rotation.set((Rn() - 0.5) * 0.6, Rn() * 6, (Rn() - 0.5) * 0.6); g.add(p);
  }
  g.add(K.rod([-0.08, 0.01, 0.02], [0.06, 0.06, -0.04], 0.012, m.steel, 6));
  return g;
}

/** A low beacon post at a lane corner: a steel post with a lit cap. */
export function beacon(color) {
  const m = M(), g = K.group();
  g.add(R.prism(R.ngon(6, 0.05), 0.03, m.dark, 0.008));
  g.add(K.cyl(0.014, 0.018, 0.17, m.steel, 10, 0, 0.03, 0));
  g.add(K.cyl(0.024, 0.024, 0.02, m.plateDark, 10, 0, 0.2, 0));
  const l = K.at(K.sphere(0.018, R.lit(color, 2.6), 0, 0, 0, 12), 0, 0.23, 0); l.userData.noShadow = true; g.add(l);
  return g;
}

/** North-east plot: a cooling block, three fan units in a low armoured housing, pipes along its front. */
export function coolingBlock() {
  const m = M(), part = K.group(), L = 3.6;
  part.add(R.cbox(L, 0.1, 0.72, conc(), { c: 0.02 }, 0, 0, 0));
  part.add(R.cbox(L - 0.1, 0.18, 0.58, m.plateDark, { c: 0.03 }, 0, 0.1, -0.02));
  for (let i = 0; i < 3; i++) {
    const x = -L / 2 + 0.6 + i * 1.2;
    const fan = K.group(); fan.position.set(x, 0.28, -0.02); part.add(fan);
    fan.add(R.prism(R.ngon(8, 0.3), 0.06, m.dark, 0.012));
    fan.add(K.at(K.cyl(0.24, 0.24, 0.012, m.black, 24), 0, 0.055, 0));
    for (let b = 0; b < 6; b++) { const bl = R.cbox(0.2, 0.008, 0.05, m.steel, { c: 0.003 }, 0.1, 0.05, 0); bl.rotation.y = b / 6 * Math.PI * 2 + i; const h = K.group(bl); h.rotation.y = b / 6 * Math.PI * 2 + i * 0.7; fan.add(h); }
    fan.add(K.at(K.cyl(0.05, 0.05, 0.03, m.dark, 12), 0, 0.055, 0));
    for (let r = 0; r < 4; r++) { const gr = K.torus(0.08 + r * 0.05, 0.004, m.steel, 24); gr.rotation.x = Math.PI / 2; gr.position.y = 0.07; fan.add(gr); }
    part.add(K.at(R.strip(0.12, 0.012, i === 1 ? 'cyan' : 'orange', { intensity: 2 }), x, 0.23, 0.271));
  }
  // pipes along the front and a valve block
  for (const [y, r] of [[0.06, 0.035], [0.13, 0.025]]) { const p = K.cyl(r, r, L - 0.2, m.steel, 14); p.rotation.z = Math.PI / 2; p.position.set(0, y, 0.33); part.add(p); }
  for (let i = 0; i < 7; i++) part.add(R.cbox(0.03, 0.12, 0.05, m.dark, { c: 0.006 }, -L / 2 + 0.2 + i * (L - 0.4) / 6, 0.02, 0.33));
  part.add(R.cbox(0.16, 0.14, 0.12, m.plateDark, { c: 0.02 }, 0.9, 0.0, 0.33));
  return alongX(part);
}

/** North-east plot, column 9: a coolant tank with steel bands and a cyan level gauge. */
export function tank() {
  const m = M(), g = K.group();
  g.add(R.prism(R.ngon(8, 0.44), 0.06, conc(), 0.012));
  g.add(K.at(K.lathe([[0, 0], [0.32, 0], [0.34, 0.03], [0.34, 0.4], [0.3, 0.48], [0.12, 0.53], [0, 0.54]], m.plateDark, 32), 0, 0.06, 0));
  for (const y of [0.14, 0.3]) g.add(K.at(K.torus(0.345, 0.012, m.steel, 32), 0, 0.06 + y, 0).rotateX(Math.PI / 2));
  const gauge = R.strip(0.2, 0.02, 'cyan', { vertical: true, intensity: 1.8 }); gauge.position.set(0, 0.32, 0.343); g.add(gauge);
  g.add(K.at(K.cyl(0.05, 0.05, 0.08, m.dark, 12), 0, 0.6, 0));
  const l = K.at(K.sphere(0.016, R.lit('orange', 2.6), 0, 0, 0, 10), 0, 0.69, 0); l.userData.noShadow = true; g.add(l);
  g.rotation.y = K.yawFor(0, 1);
  return g;
}

/** South-west plot: a landing pad with edge lights and a parked gunmetal dropship. */
export function landingPad() {
  const m = M(), g = K.group(), part = K.group(); part.rotation.y = K.yawFor(0, 1); g.add(part);
  part.add(R.prism(R.ngon(8, 0.74), 0.04, m.black, 0.012));
  part.add(K.at(K.torus(0.6, 0.012, K.paint(0x8a7a3e, { panels: 0, rough: 0.7 }), 8), 0, 0.042, 0).rotateY(Math.PI / 8).rotateX(Math.PI / 2));
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8; const l = K.at(K.sphere(0.016, R.lit(i % 2 ? 'cyan' : 'orange', 2.4), 0, 0, 0, 10), Math.cos(a) * 0.68, 0.045, Math.sin(a) * 0.68); l.userData.noShadow = true; part.add(l); }
  // dropship: a wedge hull with two engine pods, nose to the board north-east
  const c = K.group(); c.position.set(0.04, 0.05, 0.04); c.rotation.y = 0.6; part.add(c);
  for (const s of [-1, 1]) c.add(R.cbox(0.04, 0.05, 0.36, m.dark, { c: 0.01 }, s * 0.12, 0, 0));
  c.add(R.slab([[-0.42, 0.05], [0.34, 0.05], [0.48, 0.1], [0.3, 0.2], [-0.2, 0.24], [-0.44, 0.18]], 0.3, m.plateDark, 0.02));
  c.add(R.cbox(0.16, 0.05, 0.14, m.glass, { c: 0.02, taper: 0.3 }, 0, 0.19, 0.2));
  for (const s of [-1, 1]) {
    c.add(R.zTube(0.07, -0.42, -0.1, m.dark, s * 0.22, 0.14, 16));
    c.add(R.zTube(0.05, -0.45, -0.42, m.black, s * 0.22, 0.14, 16));
    c.add(R.cbox(0.2, 0.025, 0.2, m.plateDark, { c: 0.01 }, s * 0.2, 0.12, -0.05));
    c.add(K.at(R.strip(0.1, 0.012, 'orange', { intensity: 2 }), s * 0.151, 0.15, 0.1).rotateY(s * Math.PI / 2));
  }
  // cargo crates at the pad's back corner
  [[-0.5, -0.32, 0.3], [-0.52, -0.08, 0.1], [-0.28, -0.52, 1.2]].forEach(([x, z, r]) => {
    const p = K.group(); p.position.set(x, 0.04, z); p.rotation.y = r; part.add(p);
    p.add(R.cbox(0.2, 0.12, 0.13, m.plateDark, { c: 0.02 }));
    p.add(R.cbox(0.204, 0.02, 0.134, K.paint(0x7a6a34, { panels: 0, rough: 0.7 }), { c: 0.004 }, 0, 0.05, 0));
  });
  return g;
}

/** South-east plot: a power pylon, a slim lattice mast with insulators and a warning light. */
export function pylon() {
  const m = M(), g = K.group();
  g.add(R.prism(R.ngon(4, 0.2, Math.PI / 4), 0.05, conc(), 0.01));
  g.add(K.lattice(0.26, 0.08, 0.95, 5, m.plate2, 0.016, 0.007).translateY(0.05));
  for (const yy of [0.8, 0.62]) { g.add(R.cbox(0.44, 0.03, 0.05, m.plate2, { c: 0.006 }, 0, yy, 0)); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) g.add(K.at(K.cyl(0.018, 0.018, 0.014, k % 2 ? m.black : m.steelLight, 10), s * 0.2, yy - 0.02 - k * 0.016, 0)); }
  const l = K.at(K.sphere(0.018, R.lit('orange', 2.8), 0, 0, 0, 10), 0, 1.02, 0); l.userData.noShadow = true; g.add(l);
  return g;
}

/** Transformer cabinets: low armoured boxes with vents and a status light. */
export function cabinets(small = false) {
  const m = M(), g = K.group(), part = K.group();
  const n = small ? 1 : 2;
  part.add(R.cbox(n * 0.36 + 0.06, 0.04, 0.34, conc(), { c: 0.01 }, 0, 0, 0));
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.36;
    part.add(R.cbox(0.3, 0.28, 0.24, m.plateDark, { c: 0.03 }, x, 0.04, 0));
    part.add(R.cbox(0.26, 0.04, 0.2, m.dark, { c: 0.015 }, x, 0.32, 0));
    for (let f = 0; f < 4; f++) part.add(R.cbox(0.012, 0.22, 0.26, m.dark, { c: 0.004 }, x - 0.1 + f * 0.066, 0.06, 0)); // cooling fins
    part.add(K.at(R.vents(0.16, 0.08, 3), x, 0.28, 0.121));
    for (const ix of [-0.07, 0.07]) part.add(K.at(K.cyl(0.02, 0.02, 0.08, m.black, 10), x + ix, 0.36, -0.02));
    part.add(K.at(R.strip(0.06, 0.012, i ? 'orange' : 'cyan', { intensity: 2 }), x + 0.08, 0.1, 0.121));
  }
  g.add(alongX(part));
  return g;
}

/**
 * The fortress gate at the exit, the thing the player defends: a wide armoured plinth along the bottom margin,
 * two massive stepped bastions with cyan light columns and amber crown lamps, inner portal pillars and a heavy
 * lintel over the guideway with dull hazard chevrons, and on top the reactor core: a big armoured ring standing
 * on edge, facing the board, with a cyan core and energy conduits running down into the bastions. Built in tiles
 * along board x (3.1 tiles wide), depth kept within the half-tile margin.
 */
export function gate() {
  const m = M(), part = K.group(), cyan = (i = 2.4) => R.lit('cyan', i);
  part.add(R.cbox(3.1, 0.07, 0.42, m.black, { c: 0.02 }, 0, 0, 0));
  part.add(R.cbox(3.0, 0.1, 0.34, m.dark, { c: 0.025 }, 0, 0.06, -0.02));
  for (const s of [-1, 1]) {
    const t = K.group(); t.position.x = s * 0.92; part.add(t);
    // bastion: three stepped octagonal tiers
    // (kept low: the bastions stand below the buildable tiles of row 13 and must not rise over them)
    t.add(K.at(R.drum(0.34, 0.16, m.plateDark, 8, 0.03, 0.31), 0, 0.12, 0));
    t.add(K.at(R.drum(0.29, 0.12, m.plate2, 8, 0.025, 0.25), 0, 0.28, 0));
    t.add(K.at(R.drum(0.16, 0.04, m.dark, 8, 0.01, 0.14), 0, 0.4, 0));
    // cyan light columns on the front facets, amber lamps on the crown, gun slits
    for (const a of [-0.4, 0.4]) {
      const st = R.strip(0.12, 0.02, 'cyan', { vertical: true, intensity: 2.6 });
      R.onFace(st, [Math.sin(a) * 0.3, 0.27, Math.cos(a) * 0.3], [Math.sin(a), 0, Math.cos(a)]); t.add(st);
    }
    const sl = R.strip(0.14, 0.018, 'cyan', { intensity: 2.2 }); R.onFace(sl, [0, 0.37, 0.262], [0, 0, 1]); t.add(sl);
    for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + Math.PI / 4; const l = K.at(K.sphere(0.018, R.lit('orange', 2.8), 0, 0, 0, 10), Math.sin(a) * 0.12, 0.45, Math.cos(a) * 0.12); l.userData.noShadow = true; t.add(l); }
    t.add(K.at(R.vents(0.2, 0.06, 3), 0, 0.235, 0.33));
    // an outer buttress toward the wall
    t.add(R.cbox(0.3, 0.16, 0.26, m.plateDark, { c: 0.03, taper: 0.3, taperZ: false }, s * 0.38, 0.12, 0));
    // inner portal pillar beside the guideway
    t.add(R.cbox(0.16, 0.36, 0.3, m.plate2, { c: 0.03, taper: 0.08 }, -s * 0.48, 0.12, 0.02));
    t.add(K.at(R.strip(0.2, 0.016, 'cyan', { vertical: true, intensity: 2.2 }), -s * 0.48, 0.42, 0.172));
  }
  // lintel over the guideway with hazard chevrons, and its blast-door slot
  part.add(R.cbox(1.08, 0.16, 0.32, m.plateDark, { c: 0.04 }, 0, 0.46, 0.0));
  part.add(R.cbox(1.1, 0.03, 0.34, m.dark, { c: 0.01 }, 0, 0.44, 0.0));
  for (let i = 0; i < 8; i++) part.add(K.at(R.cbox(0.06, 0.05, 0.008, i % 2 ? m.black : K.paint(0x6a5a22, { panels: 0, rough: 0.8 }), { c: 0.004 }), -0.42 + i * 0.12, 0.5, 0.161));
  part.add(K.at(R.strip(0.8, 0.018, 'cyan', { intensity: 2.2 }), 0, 0.6, 0.155));
  // the reactor core on the lintel: armoured ring on edge, facing the board, with conduits to the bastions
  const core = K.group(); core.position.set(0, 0.84, -0.04); part.add(core);
  core.add(R.cbox(0.5, 0.12, 0.26, m.dark, { c: 0.03, taper: 0.2 }, 0, -0.33, 0));
  const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.075, 10, 8), m.plateDark); ringOuter.rotation.z = Math.PI / 8; core.add(ringOuter);
  const ringBand = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 8, 40), m.dark); ringBand.scale.z = 2.2; core.add(ringBand);
  const ringLit = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.012, 6, 40), cyan(2.6)); ringLit.position.z = 0.03; ringLit.userData.noShadow = true; core.add(ringLit);
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; const cl = R.cbox(0.08, 0.08, 0.16, m.plate2, { c: 0.02 }); cl.position.set(Math.cos(a) * 0.3, Math.sin(a) * 0.3 - 0.04, -0.08); cl.rotation.z = a; core.add(cl); }
  const orb = K.at(K.sphere(0.15, cyan(2.8), 0, 0, 0, 24), 0, 0, 0); orb.userData.noShadow = true; core.add(orb);
  
  for (const s of [-1, 1]) {
    core.add(K.tube([[s * 0.22, -0.2, 0], [s * 0.55, -0.38, 0.02], [s * 0.85, -0.5, 0]], 0.03, m.steel, 20, 8));
    const cd = K.tube([[s * 0.22, -0.2, 0.032], [s * 0.55, -0.38, 0.052], [s * 0.85, -0.5, 0.032]], 0.008, cyan(2.2), 20, 6); cd.userData.noShadow = true; core.add(cd);
  }
  part.rotation.y = K.yawFor(0, 1);
  return K.group(part);
}

/** Low wall along the bottom edge: armoured blocks with lights at the joints. */
export function wall(L) {
  const m = M(), part = K.group();
  part.add(R.cbox(L, 0.14, 0.1, m.plateDark, { c: 0.015 }, 0, 0, 0));
  part.add(R.cbox(L + 0.01, 0.025, 0.12, m.dark, { c: 0.006 }, 0, 0.14, 0));
  const n = Math.max(2, Math.round(L / 0.5));
  for (let i = 0; i <= n; i++) {
    const x = -L / 2 + i * L / n;
    part.add(R.cbox(0.07, 0.24, 0.12, m.plate2, { c: 0.015 }, x, 0, 0));
    const l = K.at(K.sphere(0.012, R.lit(i % 3 ? 'orange' : 'cyan', 2.2), 0, 0, 0, 8), x, 0.25, 0.0); l.userData.noShadow = true; part.add(l);
  }
  return alongX(part);
}
