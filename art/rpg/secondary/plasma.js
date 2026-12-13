// Plasma as a secondary mastery (PREVIEW, not in the game: NOT listed in tower.js SECONDARY_MODULES, so no bake or
// queue builds it; art/rpg/next/preview.js renders it). Hardware with purple light, mounted through the hard points:
//   - a caged containment cell on the free side (sides[0]) on a bracket, glowing purple
//   - upright cell canisters on the two roof spots (the first larger), hosed together and to the side cell
//   - purple-lit rails along every barrel: two thin rails over the top of the barrel's envelope between two clamp
//     collars, each with a glowing purple line, and a purple coil ring near the muzzle end
// build(hp) returns a Group in the head's space (pivot origin, nose +Z).
import * as R from '../kit.js';
import { cell } from '../weapons/plasma.js';
const { K } = R;

export const NAME = 'Plasma';
const P = R.LIGHT.purple;
const noSh = R.noShadow;

/** Upright cell canister standing on y = 0 (about 0.16 high): socket, dark caps, a purple column in a three-bar cage. */
function canister(r = 0.032, h = 0.1) {
  const M = R.mats();
  const g = K.group();
  g.add(R.cbox(r * 2.8, 0.045, r * 2.8, M.dark, { c: 0.012, b: 0.006 }, 0, 0, 0));
  g.add(K.at(R.drum(r * 1.3, 0.02, M.plateDark, 8, 0.006), 0, 0.045, 0));
  g.add(noSh(K.cyl(r * 0.85, r * 0.85, h, R.lit(P, 3.8), 16, 0, 0.065, 0)));
  g.add(K.at(R.drum(r * 1.3, 0.022, M.plateDark, 8, 0.006), 0, 0.065 + h, 0));
  g.add(K.at(R.drum(r * 0.6, 0.012, M.steelLight, 8, 0.004), 0, 0.087 + h, 0));
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.6; g.add(K.rod([Math.cos(a) * r * 1.1, 0.065, Math.sin(a) * r * 1.1], [Math.cos(a) * r * 1.1, 0.065 + h, Math.sin(a) * r * 1.1], 0.005, M.steelLight, 6)); }
  g.userData.top = 0.1 + h;
  return g;
}

export function build(hp) {
  const M = R.mats();
  const g = K.group();
  // the side cell: built facing +x (cell axis along z), mirrored onto the free side
  const s = hp.sides[0];
  let port = null;
  if (s) {
    const pod = K.group();
    pod.add(R.cbox(0.03, 0.1, 0.16, M.dark, { c: 0.01, b: 0.005 }, 0.03, -0.05, 0));                 // bracket plate
    pod.add(cell(0.036, -0.11, 0.11, 0, { cap: 0.03, bars: 8, light: P, i: 3.6 }, 0.085));
    pod.add(R.cbox(0.04, 0.02, 0.05, M.plateDark, { c: 0.006, b: 0.003 }, 0.06, -0.055, 0));
    pod.scale.x = s.n[0] < 0 ? -1 : 1;
    pod.position.set(...s.p);
    g.add(pod);
    port = [s.p[0] + s.n[0] * 0.085, s.p[1] + 0.03, s.p[2] - 0.11];
  }
  // the roof canister, hosed to the side cell's rear cap
  const tp = hp.top[0], tq = hp.top[1];
  if (tq) { const c2 = canister(0.026, 0.07); c2.position.set(...tq); g.add(c2); }
  if (tp) {
    const c = canister();
    c.position.set(...tp);
    g.add(c);
    if (tq) g.add(K.tube([[tp[0], tp[1] + 0.03, tp[2] - 0.045], [(tp[0] + tq[0]) / 2, Math.max(tp[1], tq[1]) + 0.025, (tp[2] + tq[2]) / 2 - 0.06], [tq[0], tq[1] + 0.03, tq[2] - 0.04]], 0.009, M.rubber, 16, 8));
    if (port) g.add(K.tube([[tp[0], tp[1] + 0.03, tp[2] - 0.045], [(tp[0] + port[0]) / 2 + s.n[0] * 0.03, (tp[1] + port[1]) / 2 + 0.03, (tp[2] + port[2]) / 2 - 0.04], port], 0.011, M.rubber, 16, 8));
  }
  // rails along every barrel
  for (const b of hp.barrels) {
    const { g: f, L } = R.barrelFrame(b);
    const kind = R.barrelKind(b);
    const rr = b.r + 0.012;
    const za = Math.min(0.02, L * 0.2), zb = L - Math.min(0.015, L * 0.1);
    for (const z of [za, zb - 0.03]) f.add(R.zRing(b.r + 0.008, 0.03, z, M.dark, 0, 0, 24, 0.005));
    const angles = kind === 'tube' ? [Math.PI / 2 - 0.6, Math.PI / 2 + 0.6] : [Math.PI / 2 - 0.45, Math.PI / 2 + 0.45, -0.25, Math.PI + 0.25];
    for (const a of angles) {
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      const rail = R.cbox(0.014, 0.012, zb - za, M.steel, { c: 0.003, b: 0.002 }, 0, -0.006, 0);
      const h = K.group(rail); h.position.set(x, y, (za + zb) / 2); h.rotation.z = a - Math.PI / 2; f.add(h);
      const line = R.cbox(0.006, 0.004, zb - za - 0.03, R.lit(P, 3.8), { c: 0.001, b: 0.001 }, 0, 0.005, 0);
      const hl = K.group(noSh(line)); hl.position.set(x, y, (za + zb) / 2); hl.rotation.z = a - Math.PI / 2; f.add(hl);
    }
    f.add(noSh(R.zRing(b.r + 0.012, 0.01, zb - 0.045, R.lit(P, 4), 0, 0, 24, 0.002)));
    g.add(f);
  }
  return g;
}
