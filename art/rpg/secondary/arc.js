// Arc as a secondary mastery: hardware with purple light, mounted on any head through its hard points.
//   - two field-coil stacks on the roof: a socket, a stack of steel winding discs with glowing purple gaps,
//     topped by a flat three-prong discharge crown (never a ball)
//   - a jagged purple discharge between the two crowns
//   - purple energy bands clamped around every barrel and a purple glow ring at each muzzle
//   - a capacitor pod on the left side with purple windows, cabled to the coils
// build(hp) returns a Group in the head's space (pivot origin, nose +Z).
import * as R from '../kit.js';
const { K, THREE } = R;

export const NAME = 'Arc';

/** One coil stack standing on y = 0: height about 0.15 tiles. */
export function coilStack(o = {}) {
  const M = R.mats();
  const g = K.group();
  const r = o.r ?? 0.034, n = o.n ?? 4, step = o.step ?? 0.024;
  g.add(R.cbox(r * 2.6, 0.03, r * 2.6, M.dark, { c: 0.012, b: 0.006 }, 0, 0, 0));            // socket
  g.add(K.cyl(r * 0.55, r * 0.55, 0.03 + n * step + 0.01, M.steel, 10, 0, 0.02, 0));         // core
  for (let i = 0; i < n; i++) {
    const y = 0.034 + i * step;
    const glowR = K.cyl(r * 0.9, r * 0.9, step * 0.55, R.lit('purple', 3.6), 16, 0, y, 0);
    glowR.userData.noShadow = true;
    g.add(glowR);
    g.add(K.at(R.drum(r * (i === n - 1 ? 1.05 : 1.15), step * 0.42, M.steel, 12, 0.003), 0, y + step * 0.5, 0)); // winding disc
  }
  // discharge crown: a flat hexagonal plate with three short prongs
  const top = 0.034 + n * step + 0.006;
  g.add(K.at(R.drum(r * 1.05, 0.014, M.plateDark, 6, 0.004), 0, top, 0));
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2 + 0.5;
    g.add(K.rod([Math.cos(a) * r * 0.6, top + 0.012, Math.sin(a) * r * 0.6], [Math.cos(a) * r * 0.9, top + 0.04, Math.sin(a) * r * 0.9], 0.004, M.steelLight, 6));
    const tip = K.sphere(0.006, R.lit('purple', 4), Math.cos(a) * r * 0.9, top + 0.04, Math.sin(a) * r * 0.9, 8);
    tip.userData.noShadow = true; g.add(tip);
  }
  g.userData.top = top + 0.04;
  return g;
}

/** A jagged glowing filament from a to b ([x, y, z]); deterministic. */
export function bolt(a, b, seed = 3, amp = 0.025, n = 7, r = 0.0035) {
  const rnd = K.rng(seed);
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, k = Math.sin(t * Math.PI);
    pts.push([a[0] + (b[0] - a[0]) * t + (rnd() - 0.5) * amp * k, a[1] + (b[1] - a[1]) * t + (rnd() - 0.2) * amp * 1.4 * k, a[2] + (b[2] - a[2]) * t + (rnd() - 0.5) * amp * k]);
  }
  const g = K.group();
  for (let i = 0; i < n; i++) { const m = K.rod(pts[i], pts[i + 1], r, R.lit('purple', 5), 5); m.userData.noShadow = true; g.add(m); }
  return g;
}

/** Hardware for a head with hard points hp. */
export function build(hp) {
  const M = R.mats();
  const g = K.group();
  // coils on the roof
  const tops = [];
  hp.top.slice(0, 2).forEach((p, i) => {
    const c = coilStack({ n: 5, r: 0.05, step: 0.03 });
    c.position.set(...p);
    g.add(c);
    tops.push([p[0], p[1] + c.userData.top, p[2]]);
  });
  if (tops.length === 2) g.add(bolt(tops[0], tops[1], 11, 0.04, 8));
  // energy bands on the barrels: a dark clamp with a glowing purple ring, two per barrel, and a muzzle ring
  for (const b of hp.barrels) {
    // built in the barrel's own frame (follows tilted barrels and pods): axis = local z from 0 to L
    const { g: f, L } = R.barrelFrame(b);
    const wide = R.barrelKind(b) !== 'tube';
    // one clamp collar with two glowing purple bands, and glowing purple lines along the barrel
    const z = L * (wide ? 0.3 : 0.25);
    f.add(R.zRing(b.r + 0.01, 0.05, z, M.dark, 0, 0, 24, 0.006));
    for (const dz of [0.008, 0.034]) { const ring = R.zRing(b.r + 0.013, 0.008, z + dz, R.lit('purple', 3.8), 0, 0, 24, 0.002); ring.userData.noShadow = true; f.add(ring); }
    const nL = wide ? 4 : 2;
    for (let i = 0; i < nL; i++) {
      const a = i / nL * Math.PI * 2 + Math.PI / 4;
      const rr = b.r + 0.003;
      const line = R.zTube(0.0045, z + 0.06, L - 0.02, R.lit('purple', 3.6), Math.cos(a) * rr, Math.sin(a) * rr, 6);
      line.userData.noShadow = true; f.add(line);
    }
    const mz = R.zRing(b.r + 0.006, 0.01, L - 0.012, R.lit('purple', 4.2), 0, 0, 24, 0.002); mz.userData.noShadow = true;
    f.add(mz);
    g.add(f);
  }
  // capacitor pod on the left side
  const s = hp.sides[0];
  if (s) {
    const pod = K.group();
    pod.add(R.cbox(0.06, 0.12, 0.2, M.plateDark, { c: 0.014, b: 0.008 }, 0.025, -0.05, 0));
    for (const zz of [-0.045, 0.0, 0.045]) {
      const w = R.cbox(0.006, 0.06, 0.026, R.lit('purple', 3.4), { c: 0.004, b: 0.002 }, 0.052, -0.03, zz);
      w.userData.noShadow = true; pod.add(w);
    }
    pod.add(R.cbox(0.056, 0.016, 0.175, M.dark, { c: 0.004 }, 0.025, 0.045, 0));
    // pod is built facing +x; mirror onto the side
    pod.scale.x = s.n[0] < 0 ? -1 : 1;
    pod.position.set(s.p[0] + (s.n[0] < 0 ? -0.0 : 0.0), s.p[1], s.p[2]);
    g.add(pod);
    // cable from the pod up to the first coil
    if (tops.length) {
      const p0 = [s.p[0] + s.n[0] * 0.03, s.p[1] + 0.05, s.p[2] - 0.06], p1 = [hp.top[0][0] - 0.03, hp.top[0][1] + 0.01, hp.top[0][2] - 0.02];
      for (let k = 0; k < Math.min(2, hp.top.length); k++) {
        const q1 = [hp.top[k][0] + (hp.top[k][0] < 0 ? -0.04 : 0.04) * 0, hp.top[k][1] + 0.012, hp.top[k][2] - 0.055];
        g.add(K.tube([p0, [p0[0] + s.n[0] * 0.03, (p0[1] + q1[1]) / 2 + 0.05, (p0[2] + q1[2]) / 2 - 0.05], q1], 0.013, M.rubber, 16, 8));
        g.add(R.cbox(0.04, 0.03, 0.03, M.dark, { c: 0.006 }, q1[0], q1[1] - 0.012, q1[2]));
      }
    }
  }
  return g;
}
