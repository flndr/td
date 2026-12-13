// Plasma (PREVIEW, not in the game): glowing bolts of plasma made in a visible containment cell and fed forward
// through coils. This module is NOT listed in tower.js (WEAPON_MODULES), so no bake, queue or manifest command
// picks it up; the preview pictures are made by art/rpg/next/preview.js. To adopt it: list it in WEAPON_MODULES and
// add `plasma` to src/rpg/contract.ts (the ids below are the forms the lead fixed).
//   plain  twin short, thick emitter barrels wound with glowing coils, fed from a caged containment cell that sits
//          between the housing and the barrels like a glowing breech
//   lance  Plasma Lance: one long heavy barrel inside a cage of containment rings and four rails, fed by an enlarged
//          cell; a heavy counterweight at the back
//   field  Plasma Field: a low wide mortar: a short, wide launcher tube tilted up on trunnions, ending in an open
//          bowl that holds a big glowing plasma sphere in four claws
//   storm  Plasma Storm: four short coil barrels spread in a fan from a wide manifold, a cell lying across the
//          front, and heavy venting: radiator stacks on both cheeks and twin exhaust stacks on the roof
// Glow: every head keeps the family's orange and cyan strips; the plasma parts (cell, coils, muzzles) glow in the
// Plasma colour (R.LIGHT.plasma; setGlow('plasmaAlt') switches to the losing candidate for comparison pictures).
// Each build() returns { head, muzzles, hp }: head = Group with its origin at the base's pivot, nose +Z.
import * as R from '../kit.js';
import { yoke, housing, mantlet, cable, coolant, rimBolts, ringBolts, turned, zPrism, braceStrut, cradle, powerBlock } from '../parts.js';
import { COLLAR_R } from '../base.js';
const { K, THREE } = R;

/** Model scale of the Plasma heads (as every weapon: tower.js scales head and hardware together). */
export const SCALE = 1.25;

// ---------------------------------------------------------------- the plasma glow

const PL = { hex: R.LIGHT.plasma };
/** Choose the glow of the plasma parts: a key of R.LIGHT ('plasma', 'plasmaAlt') or a hex number. */
export function setGlow(c) { PL.hex = typeof c === 'number' ? c : R.LIGHT[c]; }
const mix = (a, b, t) => { const ch = (s) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t); return (ch(16) << 16) | (ch(8) << 8) | ch(0); };
const noSh = R.noShadow;
/** Plasma light (coils, cell). */
const pl = (i = 3.6) => R.lit(PL.hex, i);
/** The hot core of the plasma: the glow colour pushed toward white. */
const hot = (i = 4.6) => R.lit(mix(PL.hex, 0xffffff, 0.55), i);

// ---------------------------------------------------------------- plasma parts

/**
 * Containment cell along +Z from z0 to z1, radius r, centred on (x, y): heavy bolted octagonal end caps, a glowing
 * plasma column (o.light: another light colour, e.g. purple for secondary hardware), a cage of steel bars over it (none below, so it sits on its cradle) and
 * clamp bands that split the glow into windows.
 */
export function cell(r, z0, z1, y, o = {}, x = 0) {
  const M = R.mats();
  const g = K.group();
  const cap = o.cap ?? 0.04, n = o.bars ?? 8;
  const za = z0 + cap, zb = z1 - cap;
  // the plasma: an outer glowing column and a hotter core that shows through its ends and the windows
  g.add(noSh(R.zTube(r * 0.86, za - 0.004, zb + 0.004, o.light ? R.lit(o.light, o.i ?? 3.6) : pl(o.i ?? 3.4), x, y, 24)));
  // end caps: an octagonal armoured drum, a steel lip toward the plasma, rim bolts
  for (const [zc, s] of [[z0, 1], [zb, -1]]) {
    g.add(zPrism(r * 1.38, zc, zc + cap, y, M.plateDark, 8, r * 1.38, x, 0.012));
    g.add(R.zRing(r * 1.02, 0.01, s > 0 ? zc + cap - 0.002 : zc - 0.008, M.steelLight, x, y, 24, 0.003));
    g.add(rimBolts(r * 1.38 * Math.cos(Math.PI / 8) + 0.001, zc + cap / 2, 8, y, x, 0.0058));
  }
  // cage bars: a ring of flat steel bars over the top and sides
  const rb = r * 1.1;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + Math.PI / n;
    if (Math.sin(a) < -0.5) continue;                    // leave the underside to the cradle
    const bar = R.cbox(0.016, 0.014, zb - za + 0.01, i % 2 ? M.steel : M.steelLight, { c: 0.004, b: 0.003 }, 0, -0.007, 0);
    const h = K.group(bar); h.position.set(x + Math.cos(a) * rb, y + Math.sin(a) * rb, (za + zb) / 2); h.rotation.z = a - Math.PI / 2;
    g.add(h);
  }
  // clamp bands across the cage
  for (const t of o.bands ?? [0.5]) {
    const z = za + (zb - za) * t;
    g.add(R.zRing(rb + 0.014, 0.022, z - 0.011, M.dark, x, y, 8, 0.005));
  }
  return g;
}

/**
 * A coil barrel along +Z from z0 to z1 (radius r of the coil rings) centred on (x, y): a steel inner tube wound with
 * n coil rings (dark steel discs with glowing plasma gaps between them), then a flared emitter nozzle with a glowing
 * throat. Returns { g, zm (muzzle z), rn (nozzle radius), zc1 (end of the coils) }.
 */
export function coilBarrel(x, y, z0, z1, r, o = {}) {
  const M = R.mats();
  const g = K.group();
  const nl = o.nozzle ?? 0.07, zn = z1 - nl, rn = r * (o.flare ?? 1.32);
  g.add(R.zTube(r * 0.62, z0, zn + 0.01, M.steel, x, y, 18));
  // coils: groups of discs with glowing gaps
  const n = o.coils ?? 3, cz0 = z0 + (o.lead ?? 0.02), cz1 = zn - (o.gap ?? 0.03);
  const pitch = (cz1 - cz0) / n;
  for (let i = 0; i < n; i++) {
    const z = cz0 + i * pitch, w = pitch * 0.72;
    g.add(noSh(R.zRing(r * 0.9, w, z + 0.002, pl(3.6), x, y, 24, 0.002)));
    const k = o.discs ?? 3;
    for (let j = 0; j < k; j++) {
      const dz = z + j * (w / (k - 1)) - 0.006;
      g.add(R.zRing(r, 0.012, dz, j === 1 && k === 3 ? M.steelLight : M.dark, x, y, 16, 0.003));
    }
  }
  // the nozzle: a flared turned throat, bolted, with a glowing core deep in the bore
  g.add(turned([[r * 0.62, zn - 0.006], [r * 0.95, zn], [rn - 0.008, z1 - 0.02], [rn, z1 - 0.012], [rn, z1 - 0.004], [rn - 0.008, z1], [rn * 0.68, z1], [rn * 0.6, z1 - 0.012], [r * 0.5, z1 - 0.05], [0, z1 - 0.05]], M.plateDark, x, y, 16));
  g.add(R.zRing(rn + 0.006, 0.016, z1 - 0.03, M.dark, x, y, 16, 0.004));
  g.add(noSh(R.zRing(rn * 0.62, 0.014, z1 - 0.018, pl(4), x, y, 24, 0.002)));
  const core = K.lathe([[0, 0], [r * 0.52, 0], [r * 0.4, 0.014], [0, 0.02]], hot(5.5), 18);
  core.geometry.rotateX(Math.PI / 2); core.position.set(x, y, z1 - 0.05);
  g.add(noSh(core));
  return { g, zm: z1, rn, zc1: cz1 };
}

/** A transverse cell (axis along x) of half length hl, radius r, centred at (0, y, z). */
function crossCell(r, hl, y, z, o = {}) {
  const c = cell(r, -hl, hl, 0, o);
  const g = K.group(c);
  c.rotation.y = Math.PI / 2;
  g.position.set(0, y, z);
  return g;
}

/** Radiator stack on a cheek (facing ±x): a dark frame with n horizontal fins and glowing plasma slits between them. */
function radiator(sx, x, y, z, n = 5, d = 0.2) {
  const M = R.mats();
  const g = K.group();
  g.add(R.cbox(0.03, n * 0.026 + 0.02, d + 0.02, M.dark, { c: 0.01, b: 0.005 }, x, y - 0.01, z));
  for (let i = 0; i < n; i++) {
    g.add(R.cbox(0.06, 0.012, d, i % 2 ? M.plate : M.plate2, { c: 0.004, b: 0.003 }, x + sx * 0.03, y + i * 0.026, z));
    if (i < n - 1) g.add(noSh(R.cbox(0.012, 0.01, d * 0.86, pl(3.2), { c: 0.002, b: 0.001 }, x + sx * 0.012, y + i * 0.026 + 0.014, z)));
  }
  return g;
}

/** An exhaust stack standing on y = 0: armoured chimney, a slotted cap and a glowing plasma throat. */
function stack(h = 0.12, r = 0.032) {
  const M = R.mats();
  const g = K.group();
  g.add(R.cbox(r * 2.8, 0.025, r * 2.8, M.dark, { c: 0.01, b: 0.005 }, 0, 0, 0));
  g.add(K.at(R.drum(r, h, M.plate2, 8, 0.008, r * 0.9), 0, 0.02, 0));
  g.add(K.at(R.drum(r * 1.2, 0.02, M.dark, 8, 0.006), 0, 0.02 + h * 0.35, 0));
  g.add(K.at(R.drum(r * 1.12, 0.016, M.dark, 8, 0.005), 0, 0.02 + h - 0.016, 0));
  g.add(noSh(K.cyl(r * 0.62, r * 0.62, 0.012, pl(4), 16, 0, 0.02 + h - 0.006, 0)));
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; g.add(R.onFace(R.cbox(0.006, 0.03, 0.004, M.black, { c: 0.001, b: 0.001 }), [Math.sin(a) * r * 0.93, 0.02 + h * 0.65, Math.cos(a) * r * 0.93], [Math.sin(a), 0, Math.cos(a)])); }
  return g;
}

/** The front manifold block where the cell's plasma splits into the barrels (facing +Z, front face at z). */
function manifold(w, h, d, y, z) {
  const M = R.mats();
  const g = K.group();
  g.add(R.cbox(w, h, d, M.plate2, { c: 0.035, b: 0.012 }, 0, y - h / 2, z - d / 2));
  g.add(R.cbox(w * 0.86, h * 0.78, 0.016, M.plateDark, { c: 0.028, b: 0.005 }, 0, y - h * 0.39, z + 0.004));
  g.add(R.cbox(w * 0.9, 0.02, d * 0.8, M.plate, { c: 0.008, b: 0.005, taper: 0.1 }, 0, y + h / 2 - 0.004, z - d / 2));
  for (const sx of [-1, 1]) {
    g.add(R.onFace(R.strip(0.03, 0.01, 'orange', { depth: 0.008 }), [sx * (w / 2 - 0.03), y - h / 2 + 0.03, z + 0.012], [0, 0, 1]));
    g.add(R.onFace(R.strip(d * 0.5, 0.011, 'cyan'), [sx * (w / 2 + 0.001), y, z - d / 2], [sx, 0, 0]));
  }
  g.add(R.bolts([-w * 0.32, y + h / 2 - 0.022, z + 0.001], [w * 0.32, y + h / 2 - 0.022, z + 0.001], 4, [0, 0, 1], 0.0055));
  return g;
}

// ---------------------------------------------------------------- heads

function plain() {
  const M = R.mats();
  const head = K.group(yoke());
  const H = housing({ w: 0.28, h: 0.22, d: 0.34, z: -0.1, y0: 0.05, cheek: 0.055 });
  head.add(H.g);
  const gy = 0.17;
  head.add(mantlet(H.zf - 0.02, gy, 0.27, 0.21, 0.1));
  // the containment cell as a glowing breech between the housing and the barrels
  const c0 = H.zf + 0.04, c1 = 0.31, rc = 0.085;
  head.add(cell(rc, c0, c1, gy, { bands: [0.5] }));
  head.add(R.cbox(0.12, 0.05, c1 - c0 - 0.04, M.dark, { c: 0.012, b: 0.006 }, 0, gy - rc - 0.045, (c0 + c1) / 2));   // cradle under the cell
  // the manifold and the twin coil barrels
  const zm0 = c1 + 0.045;
  head.add(manifold(0.27, 0.17, 0.05, gy, zm0));
  const sep = 0.072, r = 0.046, z1 = 0.66;
  const bs = [-1, 1].map((sx) => coilBarrel(sx * sep, gy, zm0, z1, r, { coils: 3 }));
  for (const b of bs) head.add(b.g);
  // a bridge clamp between the barrels and a cyan marker on it
  const zbr = zm0 + 0.11;
  head.add(R.cbox(sep * 2, 0.03, 0.03, M.plate2, { c: 0.008, b: 0.004 }, 0, gy - 0.015, zbr));
  // feed hoses from the cheeks into the cell's caps
  for (const sx of [-1, 1]) head.add(coolant([[sx * 0.2, 0.13, -0.2], [sx * 0.215, 0.15, -0.02], [sx * 0.15, gy + 0.05, c0 + 0.012]], 0.013, [0.5]));
  const muzzles = bs.map((b, i) => R.muzzle(head, (i ? 1 : -1) * sep, gy, b.zm + 0.01));
  const hp = R.hardPoints({
    top: [[-0.07, H.yt + 0.04, -0.17], [0.07, H.yt + 0.04, -0.17]], roofY: H.yt + 0.04,
    sides: [{ p: [-H.w / 2 - 0.005, 0.15, -0.1], n: [-1, 0, 0] }, { p: [H.w / 2 + 0.005, 0.15, -0.1], n: [1, 0, 0] }],
    barrels: [-1, 1].map((sx) => ({ x: sx * sep, y: gy, z0: zm0 + 0.01, z1: bs[0].zc1, r, flare: bs[0].rn })),
    back: [0, 0.16, H.zb],
  });
  return { head, muzzles, hp };
}

function lance() {
  const M = R.mats();
  const head = K.group(yoke((COLLAR_R - 0.03) / SCALE));
  const H = housing({ w: 0.26, h: 0.22, d: 0.38, z: -0.12, y0: 0.05, cheek: 0.05, long: 0.02 });
  head.add(H.g);
  const gy = 0.175;
  head.add(mantlet(H.zf - 0.02, gy, 0.28, 0.24, 0.12));
  // the enlarged cell: long, fat, two clamp bands
  const c0 = H.zf + 0.04, c1 = 0.36, rc = 0.105;
  head.add(cell(rc, c0, c1, gy, { bands: [0.33, 0.67], bars: 10, i: 3.6 }));
  head.add(R.cbox(0.14, 0.05, c1 - c0 - 0.05, M.dark, { c: 0.012, b: 0.006 }, 0, gy - rc - 0.05, (c0 + c1) / 2));
  // reducer cone from the cell into the long barrel
  const zr = c1 + 0.005, zb0 = zr + 0.06, r = 0.04, z1 = 0.8;
  head.add(turned([[0, zr], [rc * 1.25, zr], [rc * 1.25, zr + 0.02], [r * 1.5, zb0], [0, zb0]], M.plate2, 0, gy, 8));
  head.add(R.zRing(rc * 1.3, 0.02, zr, M.dark, 0, gy, 8, 0.005));
  // the long barrel inside its containment cage: rings with glowing gaps, four rails tying them together
  const b = coilBarrel(0, gy, zb0, z1, r, { coils: 4, discs: 2, flare: 1.45, nozzle: 0.08, gap: 0.04 });
  head.add(b.g);
  const rr = r * 1.8;
  const rings = [0, 1, 2, 3].map((i) => zb0 + 0.01 + i * (b.zc1 - zb0) / 3);
  for (const z of rings) { head.add(zPrism(rr + 0.016, z, z + 0.026, gy, M.dark, 8, rr + 0.016, 0, 0.006)); head.add(rimBolts((rr + 0.016) * Math.cos(Math.PI / 8) + 0.001, z + 0.013, 8, gy, 0, 0.005)); }
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 4;
    head.add(K.rod([Math.cos(a) * rr, gy + Math.sin(a) * rr, zb0 + 0.01], [Math.cos(a) * rr, gy + Math.sin(a) * rr, b.zc1 + 0.036], 0.011, M.steelLight, 8));
  }
  // a glowing plasma line along the top rail's inside: the charge running to the muzzle
  head.add(noSh(R.cbox(0.008, 0.006, b.zc1 - zb0 - 0.04, pl(3.4), { c: 0.002, b: 0.001 }, 0, gy + rr * 0.62, (zb0 + b.zc1) / 2 + 0.02)));
  // counterweight at the back with an orange strip
  const cz = H.zb - 0.05;
  head.add(R.cbox(0.26, 0.17, 0.08, M.plateDark, { c: 0.03, b: 0.012 }, 0, 0.06, cz));
  head.add(R.cbox(0.22, 0.13, 0.03, M.plate2, { c: 0.025, b: 0.008 }, 0, 0.08, cz - 0.05));
  head.add(R.onFace(R.strip(0.14, 0.016, 'orange'), [0, 0.18, cz - 0.066], [0, 0, -1]));
  head.add(R.bolts([-0.09, 0.105, cz - 0.066], [0.09, 0.105, cz - 0.066], 4, [0, 0, -1], 0.007));
  for (const sx of [-1, 1]) head.add(coolant([[sx * 0.19, 0.13, -0.24], [sx * 0.205, 0.15, -0.04], [sx * 0.165, gy + 0.06, c0 + 0.014]], 0.014, [0.5]));
  const muzzles = [R.muzzle(head, 0, gy, b.zm + 0.01)];
  const hp = R.hardPoints({
    top: [[-0.07, H.yt + 0.04, -0.2], [0.07, H.yt + 0.04, -0.2]], roofY: H.yt + 0.04,
    sides: [{ p: [-H.w / 2 - 0.015, 0.15, -0.12], n: [-1, 0, 0] }, { p: [H.w / 2 + 0.015, 0.15, -0.12], n: [1, 0, 0] }],   // outside the feed hoses
    // the caged run: r is the envelope over the four rails
    barrels: [{ x: 0, y: gy, z0: zb0 + 0.04, z1: b.zc1 - 0.01, r: rr + 0.01, flare: b.rn }],
    back: [0, 0.15, cz - 0.07],
  });
  return { head, muzzles, hp };
}

function field() {
  const M = R.mats();
  const head = K.group(yoke());
  const H = housing({ w: 0.34, h: 0.17, d: 0.34, z: -0.13, y0: 0.05, cheek: 0.055 });
  head.add(H.g);
  // the mortar: a short wide launcher tube tilted up on trunnions, ending in an open bowl holding the plasma sphere
  const tilt = 0.7, hy = 0.2, hz = 0.08;
  head.add(cradle(0.15, hy, hz, { yb: 0.05, blockW: 0.26, blockD: 0.2 }));
  const dir = [0, Math.sin(tilt), Math.cos(tilt)];
  const L = K.group(); L.position.set(0, hy, hz); L.rotation.x = -tilt; head.add(L);
  // in L: local +Z is the launch axis
  const rt = 0.105, t0 = -0.09, t1 = 0.15;
  L.add(zPrism(rt + 0.02, t0, t0 + 0.07, 0, M.plateDark, 8, rt + 0.02, 0, 0.014));          // breech block
  L.add(R.zTube(rt, t0 + 0.06, t1, M.steel, 0, 0, 24));
  for (const z of [t0 + 0.085, t1 - 0.05]) { L.add(R.zRing(rt + 0.014, 0.026, z, M.dark, 0, 0, 24, 0.006)); L.add(rimBolts(rt + 0.014, z + 0.013, 10, 0)); }
  L.add(noSh(R.zRing(rt + 0.004, 0.012, t1 - 0.075, pl(3.4), 0, 0, 32, 0.002)));
  // the bowl: a flared cup, octagonal outside, with a bolted rim and a glowing ring inside the lip
  const rb = 0.165, b0 = t1 - 0.005, b1 = t1 + 0.07;
  const cup = turned([[rt * 0.9, b0], [rt + 0.02, b0], [rb - 0.025, b1 - 0.025], [rb, b1 - 0.012], [rb - 0.008, b1], [rb - 0.028, b1], [rb - 0.036, b1 - 0.012], [rt * 0.8, b0 + 0.03], [0, b0 + 0.03]], M.plate2, 0, 0, 8);
  cup.rotation.z = Math.PI / 8; L.add(cup);
  L.add(zPrism(rb + 0.012, b1 - 0.028, b1 - 0.006, 0, M.dark, 8, rb + 0.012, 0, 0.006));
  L.add(rimBolts((rb + 0.012) * Math.cos(Math.PI / 8) + 0.001, b1 - 0.017, 8, 0, 0, 0.0058));
  L.add(noSh(R.zRing(rb - 0.03, 0.008, b1 - 0.01, pl(4), 0, 0, 32, 0.002)));
  // the sphere: a big plasma ball sitting high in the bowl, a hot core breaking out at its front, a lattice of
  // three dark meridian hoops and an equator band (they show its roundness), held by four claws
  const rs = 0.135, zs = b1 + 0.035;
  L.add(noSh(K.sphere(rs, pl(2.2), 0, 0, zs, 32)));
  L.add(noSh(K.sphere(rs * 0.55, hot(5.2), 0, rs * 0.1, zs + rs * 0.56, 20)));
  for (let i = 0; i < 3; i++) { const h = K.torus(rs + 0.004, 0.0065, i ? M.dark : M.steelLight, 40); h.rotation.set(0, Math.PI / 2, 0); const w = K.group(h); w.rotation.z = i / 3 * Math.PI + Math.PI / 2; w.position.set(0, 0, zs); L.add(w); }
  { const eq = K.torus(rs + 0.006, 0.009, M.dark, 40); eq.position.set(0, 0, zs); L.add(eq); }
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 4;
    const cx = Math.cos(a), cy = Math.sin(a);
    const p0 = [cx * (rb - 0.02), cy * (rb - 0.02), b1 - 0.02], p1 = [cx * (rs + 0.018), cy * (rs + 0.018), zs + rs * 0.2], p2 = [cx * (rs * 0.78), cy * (rs * 0.78), zs + rs * 0.72];
    L.add(K.rod(p0, p1, 0.013, M.plate2, 8));
    L.add(K.rod(p1, p2, 0.01, M.steelLight, 8));
    L.add(K.at(K.sphere(0.016, M.dark, 0, 0, 0, 10), ...p1));
    L.add(noSh(K.at(K.sphere(0.008, pl(4.4), 0, 0, 0, 8), ...p2)));
  }
  // under the tube: a recoil sleeve down to the cradle block
  head.add(braceStrut([0, 0.1, -0.04], [0, hy - 0.06 * Math.cos(tilt) + 0.0, hz + 0.06], 0.016));
  // feed: a cell lying across the back of the roof, hoses from its caps forward into the breech
  head.add(crossCell(0.05, 0.12, H.yt + 0.09, -0.2, { cap: 0.03, bars: 8 }));
  for (const sx of [-1, 1]) {
    head.add(R.cbox(0.05, 0.05, 0.06, M.dark, { c: 0.01, b: 0.005 }, sx * 0.12, H.yt - 0.005, -0.2));
    head.add(coolant([[sx * 0.16, H.yt + 0.09, -0.2], [sx * 0.2, H.yt + 0.06, -0.06], [sx * 0.13, hy + 0.06, hz - 0.03]], 0.013, [0.5]));
  }
  const tip = new THREE.Vector3(0, 0, zs + rs).applyAxisAngle(new THREE.Vector3(1, 0, 0), -tilt);
  const muzzles = [R.muzzle(head, 0, hy + tip.y, hz + tip.z)];
  // the barrel hard point: the free run of the launcher tube between its two clamp bands, along dir
  const s0 = t0 + 0.115, s1 = t1 - 0.055;
  const p0 = new THREE.Vector3(0, 0, s0).applyAxisAngle(new THREE.Vector3(1, 0, 0), -tilt);
  const hp = R.hardPoints({
    top: [[-0.08, H.yt + 0.04, -0.06], [0.08, H.yt + 0.04, -0.06]], roofY: H.yt + 0.04,
    sides: [{ p: [-H.w / 2 - 0.005, 0.13, -0.13], n: [-1, 0, 0] }, { p: [H.w / 2 + 0.005, 0.13, -0.13], n: [1, 0, 0] }],
    barrels: [{ x: 0, y: hy + p0.y, z0: hz + p0.z, z1: hz + p0.z + (s1 - s0), r: rt, dir, flare: rb + 0.012 }],
    back: [0, 0.13, H.zb],
  });
  return { head, muzzles, hp };
}

function storm() {
  const M = R.mats();
  const head = K.group(yoke());
  const H = housing({ w: 0.3, h: 0.22, d: 0.34, z: -0.13, y0: 0.05, cheek: 0.055 });
  head.add(H.g);
  const gy = 0.165;
  // the cell lies across the front of the housing, the fan manifold in front of it
  head.add(crossCell(0.065, 0.17, gy + 0.005, H.zf + 0.05, { cap: 0.035, bars: 8 }));
  head.add(R.cbox(0.3, 0.06, 0.12, M.dark, { c: 0.014, b: 0.006 }, 0, 0.06, H.zf + 0.05));
  // the fan manifold: a wedge-shaped block whose front is a shallow arc
  const zb = H.zf + 0.13, half = 0.25, depth = 0.08, bend = 0.05, bh = 0.15;
  const fz = (x) => zb + depth - bend * (x / half) * (x / half);
  const plan = [];
  for (let i = 0; i <= 12; i++) { const x = -half + i / 12 * 2 * half; plan.push([x, fz(x)]); }
  plan.push([half * 0.8, zb - 0.03], [-half * 0.8, zb - 0.03]);
  plan.reverse();
  const ybar = gy - bh / 2;
  head.add(K.at(R.prism(plan, bh, M.plateDark, 0.014), 0, ybar, 0));
  head.add(K.at(R.prism(plan.map(([x, z]) => [x * 0.92, zb + (z - zb) * 0.85]), 0.02, M.plate2, 0.007), 0, ybar + bh - 0.004, 0));
  head.add(R.onFace(R.vents(0.1, 0.04, 4, { vertical: true, slotLit: 'cyan' }), [0, ybar + bh + 0.017, zb + 0.03], [0, 1, 0]));
  head.add(R.bolts([-0.2, ybar + bh + 0.017, zb - 0.01], [0.2, ybar + bh + 0.017, zb - 0.01], 6, [0, 1, 0], 0.0055));
  for (const sx of [-1, 1]) {
    const s = R.strip(0.12, 0.013, 'orange'); R.onFace(s, [sx * 0.13, ybar + bh + 0.017, zb + 0.03], [0, 1, 0]); head.add(s);
    head.add(R.onFace(R.strip(0.06, 0.011, 'cyan'), [sx * (half - 0.004), gy, zb + 0.02], [sx * 0.9, 0, 0.45]));
  }
  // four short coil barrels spread in a fan
  const yaws = [-0.42, -0.14, 0.14, 0.42], xs = [-0.18, -0.06, 0.06, 0.18];
  const muzzles = [], barrels = [];
  const r = 0.034, len = 0.3;
  yaws.forEach((yaw, i) => {
    const x = xs[i], z = fz(x) - 0.01;
    const b = coilBarrel(0, 0, 0, len, r, { coils: 2, nozzle: 0.06, flare: 1.35 });
    const G = K.group(b.g); G.position.set(x, gy, z); G.rotation.y = yaw;
    head.add(G);
    const collar = zPrism(r * 1.55, -0.012, 0.022, 0, M.dark, 8); G.add(collar);
    const d = [Math.sin(yaw), 0, Math.cos(yaw)];
    muzzles.push(R.muzzle(head, x + d[0] * (b.zm + 0.01), gy, z + d[2] * (b.zm + 0.01)));
    const a0 = 0.025, a1 = b.zc1;
    barrels.push({ x: x + d[0] * a0, y: gy, z0: z + d[2] * a0, z1: z + d[2] * a0 + (a1 - a0), r, dir: d, flare: b.rn });
  });
  // heavy venting: radiator stacks on both cheeks, twin exhaust stacks on the roof behind the hard points
  const rx = H.w / 2 + 0.005;
  for (const sx of [-1, 1]) head.add(radiator(sx, sx * rx, 0.1, -0.1, 5, 0.22));
  for (const sx of [-1, 1]) head.add(K.at(stack(0.12, 0.03), sx * 0.075, H.yt + 0.02, H.zb + 0.03));
  for (const sx of [-1, 1]) head.add(coolant([[sx * 0.215, 0.12, -0.22], [sx * 0.225, 0.15, -0.0], [sx * 0.2, gy + 0.02, H.zf + 0.05]], 0.012, [0.5]));
  const hp = R.hardPoints({
    top: [[-0.08, H.yt + 0.04, -0.06], [0.08, H.yt + 0.04, -0.06]], roofY: H.yt + 0.04,
    sides: [{ p: [-rx - 0.065, 0.15, -0.1], n: [-1, 0, 0] }, { p: [rx + 0.065, 0.15, -0.1], n: [1, 0, 0] }],
    barrels,
    back: [0, 0.15, H.zb],
  });
  return { head, muzzles, hp };
}

/** The Plasma heads: plain and its three forms (ids fixed by the lead). */
export const HEADS = {
  plain: { name: 'Plasma', build: plain },
  lance: { name: 'Plasma Lance', build: lance },
  field: { name: 'Plasma Field', build: field },
  storm: { name: 'Plasma Storm', build: storm },
};
