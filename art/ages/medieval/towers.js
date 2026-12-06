// The seven Medieval tower forms. Each builder: ({ aim, t }) -> { root, turn?, anim?, muzzles? }.
// Units: tiles. +Z = front (board south), y up. Stone, oak, iron bands, slate, cloth; role colour as
// pennants, painted shields and trim.
import * as K from '../../kit/index.js';
import * as L from './lib.js';
const { THREE, ROLE, ROLE_PAINT } = K;

// ---------------------------------------------------------------- Repeating Crossbow (Shooter, cyan)
// A low round stone turret with merlons; on its wooden deck a big crossbow with a cyan bolt magazine
// on top turns on a pivot (a T on a drum).
export function repeatingCrossbow() {
  const root = K.group(L.pad('shooter'));
  const st = L.stoneMat(), stD = L.stoneMat(L.STONE_D), cyan = K.paint(ROLE_PAINT.shooter, { panels: 0, rough: 0.7 });
  const iron = L.ironM(), oakM = L.oak(), deck = L.plank(0x4f3b27, 'x');
  const y0 = 0.055, H = 0.3, R = 0.29;
  root.add(K.at(K.lathe([[0, 0], [R + 0.02, 0], [R + 0.01, 0.05], [R - 0.01, H], [0, H]], st, 28), 0, y0, 0));
  root.add(K.at(K.bcyl(R + 0.004, 0.03, stD, 0.008, 28), 0, y0 + H - 0.03, 0));
  // cyan painted boards (a hoarding band) under the parapet
  root.add(K.cyl(R + 0.008, R + 0.008, 0.035, cyan, 28, 0, y0 + H - 0.085, 0));
  root.add(K.at(K.bcyl(R - 0.035, 0.012, deck, 0.004, 28), 0, y0 + H - 0.006, 0));
  root.add(L.merlons(R - 0.012, y0 + H, 9, stD, 0.065, 0.085, 0.05));
  // arrow slit and a little door
  root.add(K.box(0.022, 0.08, 0.02, K.surface('plain', 0x141210, { grime: 0 }), 0.004, 0.0, y0 + 0.12, R - 0.02));
  root.add(K.box(0.09, 0.13, 0.02, L.plank(0x4e3520, 'y'), 0.006, -0.17, y0, 0.22));
  // painted shields hung on the wall (cyan with a pale band)
  for (const a of [Math.PI / 2 + 0.75, Math.PI]) {
    const sh = L.heater(0.085, 0.1, cyan, K.paint(0xdcd8cc, { panels: 0 })); sh.position.set(Math.cos(a) * (R + 0.008), y0 + 0.11, Math.sin(a) * (R + 0.008));
    sh.rotation.y = Math.PI / 2 - a; root.add(sh);
  }
  // bolt bundles leaning at the foot
  root.add(L.pennant('shooter', -0.2, y0 + H, -0.17, 0.24, 0.14, 0.07, 0.2));
  // turning crossbow
  const t = K.group(); t.position.set(0, y0 + H, 0); root.add(t);
  t.add(K.cyl(0.05, 0.065, 0.12, oakM, 10, 0, 0, 0));
  for (const sx of [-1, 1]) t.add(K.box(0.03, 0.1, 0.18, L.oak(L.OAK_D, 'z'), 0.008, sx * 0.05, 0.08, 0.0));
  const cb = L.crossbow(0.5, 0.5, L.oak(0x7a5634, 'z'), K.steel(0x4d5257), K.rope(0xcfc4a4), cyan, 1.5);
  cb.g.position.set(0, 0.2, -0.14); t.add(cb.g);
  // magazine bands and bolt heads poking from the magazine
  for (const z of [0.0, 0.08]) cb.g.add(K.box(0.104, 0.014, 0.018, iron, 0.003, 0, 0.125, z + 0.13));
  // cocking lever (a big arm across the top)
  cb.g.add(K.rod([0, 0.15, 0.27], [0, 0.23, 0.0], 0.014, oakM));
  cb.g.add(K.rod([0, 0.23, 0.0], [0, 0.04, -0.07], 0.014, oakM));
  const mz = K.muzzle(cb.g, 0, 0.0, cb.tipZ + 0.06);
  return { root, turn: t, muzzles: [mz] };
}

// ---------------------------------------------------------------- Trebuchet (Bombard, blue)
// On a round timber turntable: two A-frames, a long throwing arm raised up and back with its sling,
// a plank counterweight box with blue boards hanging in front. The whole engine turns.
export function trebuchet() {
  const root = K.group(L.pad('bombard'));
  const oakM = L.oak(), oakD = L.oak(L.OAK_D), blue = K.paint(ROLE_PAINT.bombard, { panels: 0, rough: 0.7 }), iron = L.ironM();
  root.add(K.at(K.bcyl(0.36, 0.035, L.plank(0x5b4430, 'x'), 0.008, 28), 0, 0.055, 0));
  root.add(L.band(0.362, 0.07, iron, 0.012));
  // stones ready by the turntable (static)
  for (const [x, z, r] of [[-0.3, 0.17, 0.045], [-0.25, 0.25, 0.04], [-0.33, 0.25, 0.035]]) root.add(K.at(K.sphere(r, L.rubble(0x8d8779)), x, 0.055 + r * 0.8, z));
  const t = K.group(); t.position.set(0, 0.09, 0); root.add(t);
  // base frame: two long sills along z and cross beams
  for (const sx of [-1, 1]) t.add(K.box(0.045, 0.045, 0.6, L.oak(L.OAK_D, 'z'), 0.008, sx * 0.13, 0, 0));
  for (const z of [-0.26, 0.0, 0.26]) t.add(K.box(0.3, 0.035, 0.04, oakD, 0.008, 0, 0.01, z));
  const P = 0.44; // pivot height
  for (const sx of [-1, 1]) {
    t.add(K.rod([sx * 0.13, 0.03, -0.26], [sx * 0.11, P, 0], 0.022, oakM, 6));
    t.add(K.rod([sx * 0.13, 0.03, 0.26], [sx * 0.11, P, 0], 0.022, oakM, 6));
    t.add(K.rod([sx * 0.125, 0.18, -0.16], [sx * 0.125, 0.18, 0.16], 0.016, oakD, 6));
  }
  t.add(K.rod([-0.14, P, 0], [0.14, P, 0], 0.016, iron, 8)); // axle
  // the arm: long end up and back, short end down in front with the counterweight
  const arm = K.group(); arm.position.set(0, P, 0); arm.rotation.x = 0.95; t.add(arm); // +rotation tips +Z end down
  const LA = 0.62, SA = 0.16;
  arm.add(K.taper([[0, 0, SA], [0, 0, 0], [0, 0, -LA]], 0.03, 0.014, L.oak(0x76552f, 'z'), 6, 8));
  for (const z of [-0.12, 0.08]) { const c = K.cyl(0.033, 0.033, 0.02, iron, 10); c.geometry.translate(0, -0.01, 0); c.position.set(0, 0, z); c.rotation.x = Math.PI / 2; arm.add(c); }
  // counterweight: hangs from the short end, kept vertical
  const cw = K.group(); cw.position.set(0, 0, SA); cw.rotation.x = -0.95; arm.add(cw);
  cw.add(K.rod([0, 0, 0], [0, -0.07, 0], 0.012, iron));
  cw.add(K.box(0.2, 0.15, 0.14, L.plank(0x5e4632, 'y'), 0.01, 0, -0.22, 0));
  cw.add(K.box(0.204, 0.035, 0.144, blue, 0.006, 0, -0.12, 0));
  for (const sx of [-1, 1]) cw.add(K.box(0.012, 0.155, 0.146, iron, 0.002, sx * 0.07, -0.222, 0));
  cw.add(K.box(0.18, 0.03, 0.12, L.rubble(0x8a8476), 0.008, 0, -0.075, 0)); // stones heaped in the box
  // sling hanging from the long tip with a stone in its pouch
  const tip = K.group(); tip.position.set(0, 0, -LA); tip.rotation.x = -0.95; arm.add(tip);
  tip.add(K.rod([0, 0, 0], [0, -0.16, 0.03], 0.005, K.rope()));
  tip.add(K.at(K.sphere(0.04, L.rubble(0x8d8779)), 0, -0.18, 0.035));
  tip.add(K.at(K.sphere(0.03, K.hide(0x6a4a30)), 0, -0.2, 0.035));
  // blue pennant on the arm head and blue shields on the frame
  for (const sx of [-1, 1]) { const sh = L.heater(0.08, 0.095, blue, K.paint(0xdcd8cc, { panels: 0 })); sh.position.set(sx * 0.16, 0.05, 0.2); sh.rotation.y = sx * Math.PI / 2; t.add(sh); }
  const fl = K.flag(0.15, 0.08, L.roleCloth('bombard'), 0.3, 0.02); fl.position.set(0.14, P + 0.12, 0); fl.rotation.y = Math.PI / 2; t.add(fl);
  t.add(K.cyl(0.008, 0.01, 0.17, oakD, 6, 0.14, P, 0));
  const mz = K.muzzle(tip, 0, -0.18, 0.035);
  return { root, turn: t, muzzles: [mz] };
}

// ---------------------------------------------------------------- Caltrop Scatterer (Snare, ice)
// A squat square stone tower ringed with iron spikes; on top a timber hopper and a three-armed
// flinger that spins (idle loop).
export function caltropScatterer({ t = 0 } = {}) {
  const root = K.group(L.pad('snare'));
  const st = L.stoneMat(0x857e70), stD = L.stoneMat(L.STONE_D), ice = K.paint(ROLE_PAINT.snare, { panels: 0, rough: 0.7 }), iron = L.ironM(0x34322f), oakM = L.oak();
  // spikes around the foot: pairs of crossed iron stakes pointing out
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.1, r0 = 0.3, r1 = 0.43;
    root.add(K.taper([[Math.cos(a) * r0, 0.07, Math.sin(a) * r0], [Math.cos(a) * r1, 0.16, Math.sin(a) * r1]], 0.014, 0.002, iron, 4, 5));
  }
  root.add(K.at(K.bcyl(0.33, 0.02, L.rubble(0x6e685e), 0.006, 28), 0, 0.055, 0));
  // squat tapering tower
  const tw = K.extrude([[-0.2, -0.2], [0.2, -0.2], [0.2, 0.2], [-0.2, 0.2]], 0.3, st, 0.015); tw.position.y = 0.06; root.add(tw);
  root.add(K.box(0.44, 0.04, 0.44, stD, 0.01, 0, 0.36, 0)); // string course
  root.add(K.box(0.446, 0.04, 0.446, ice, 0.006, 0, 0.28, 0)); // ice painted band
  root.add(K.box(0.1, 0.15, 0.02, L.plank(0x4e3520, 'y'), 0.006, 0.06, 0.06, 0.205));
  for (const [x, z] of [[-0.21, 0], [0, 0.21]]) root.add(K.box(x ? 0.02 : 0.03, 0.06, x ? 0.03 : 0.02, K.surface('plain', 0x141210, { grime: 0 }), 0.003, x, 0.17, z));
  // hopper: a timber funnel on the roof, ice bands
  root.add(K.at(K.lathe([[0.07, 0], [0.16, 0.12], [0.17, 0.13], [0.15, 0.13], [0.06, 0.02], [0, 0.02]], L.plank(0x6a4c30, 'y'), 8), 0, 0.4, 0));
  root.add(K.at(L.band(0.165, 0.0, ice, 0.022), 0, 0.5, 0));
  root.add(K.at(K.cyl(0.14, 0.12, 0.02, iron, 16), 0, 0.5, 0)); // caltrops heaped in the hopper
  for (let i = 0; i < 6; i++) { const a = i * 1.1; root.add(K.at(K.cyl(0, 0.012, 0.03, iron, 4), Math.cos(a) * 0.08, 0.52, Math.sin(a) * 0.08)); }
  // the flinger: spins under the hopper
  const anim = K.group(); anim.position.set(0, 0.4, 0); anim.rotation.y = -t * (Math.PI * 2 / 3); root.add(anim);
  anim.add(K.cyl(0.05, 0.05, 0.04, iron, 12, 0, -0.02, 0));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    anim.add(K.rod([0, 0, 0], [c * 0.32, 0.03, s * 0.32], 0.017, oakM, 6));
    const cup = K.box(0.08, 0.04, 0.06, ice, 0.01, c * 0.33, 0.02, s * 0.33); cup.rotation.y = -a; anim.add(cup);
    anim.add(K.at(K.cyl(0, 0.012, 0.025, iron, 4), c * 0.33, 0.06, s * 0.33));
  }
  return { root, anim, muzzles: [K.muzzle(root, 0, 0.45, 0.0)] };
}

// ---------------------------------------------------------------- Mint (Treasury, gold)
// A small stone counting-house with a slate roof and gilt trim; beside it a screw press whose bar
// turns (idle), coin stacks on a bench and a strongbox.
export function mint({ t = 0 } = {}) {
  const root = K.group(L.pad('treasury', { r: 0.43 }));
  const st = L.stoneMat(0x958c7a), stD = L.stoneMat(L.STONE_D), oakM = L.oak(), oakD = L.oak(L.OAK_D), gold = K.gold(), sl = L.slate(), iron = L.ironM();
  // house at the back
  const hx = -0.04, hz = -0.1, W = 0.5, D = 0.32, H = 0.26;
  root.add(K.box(W, H, D, st, 0.012, hx, 0.055, hz));
  root.add(K.box(W + 0.01, 0.03, D + 0.01, stD, 0.006, hx, 0.055, hz));
  const roof = L.gable(W + 0.06, D + 0.08, 0.2, sl); roof.position.set(hx, 0.055 + H, hz); root.add(roof);
  root.add(K.box(W + 0.07, 0.022, 0.022, gold, 0.005, hx, 0.055 + H + 0.19, hz)); // gilt ridge
  for (const sz of [-1, 1]) root.add(K.box(W + 0.064, 0.02, 0.02, gold, 0.004, hx, 0.055 + H - 0.005, hz + sz * (D / 2 + 0.04)));
  root.add(K.box(0.08, 0.16, 0.08, stD, 0.01, hx + 0.16, 0.055 + H + 0.06, hz - 0.04)); // chimney
  // door and shuttered window
  root.add(K.box(0.1, 0.17, 0.02, L.plank(0x4e3520, 'y'), 0.006, hx - 0.12, 0.055, hz + D / 2));
  root.add(K.box(0.12, 0.024, 0.024, gold, 0.004, hx - 0.12, 0.225, hz + D / 2 + 0.004));
  root.add(K.box(0.08, 0.07, 0.02, K.surface('plain', 0x1c1814, { grime: 0 }), 0.004, hx + 0.1, 0.15, hz + D / 2));
  root.add(K.box(0.1, 0.012, 0.03, oakD, 0.003, hx + 0.1, 0.14, hz + D / 2 + 0.01));
  // gold sign board over the door
  const sign = K.group(); sign.position.set(hx - 0.12, 0.27, hz + D / 2 + 0.04); root.add(sign);
  { const c = K.cyl(0.04, 0.04, 0.012, gold, 16); c.rotation.x = Math.PI / 2; sign.add(c); }
  // bench with coin stacks (front left) and a strongbox
  root.add(K.box(0.2, 0.06, 0.1, L.plank(0x6e5034, 'x'), 0.008, -0.16, 0.055, 0.2));
  for (const [x, z, n] of [[-0.22, 0.19, 4], [-0.17, 0.22, 3], [-0.12, 0.18, 5], [-0.1, 0.23, 2]]) root.add(K.at(K.cyl(0.02, 0.02, n * 0.012, gold, 12), x, 0.115, z));
  root.add(K.box(0.1, 0.07, 0.07, oakD, 0.01, -0.3, 0.055, 0.05));
  root.add(K.box(0.104, 0.014, 0.074, gold, 0.003, -0.3, 0.1, 0.05));
  // screw press (front right): two posts, a crossbeam, the screw; the bar turns
  const px = 0.2, pz = 0.17;
  root.add(K.box(0.18, 0.04, 0.1, stD, 0.008, px, 0.055, pz));
  for (const sx of [-1, 1]) root.add(K.box(0.035, 0.28, 0.04, oakM, 0.006, px + sx * 0.07, 0.095, pz));
  root.add(K.box(0.2, 0.045, 0.06, oakD, 0.008, px, 0.37, pz));
  root.add(K.box(0.205, 0.012, 0.064, gold, 0.003, px, 0.39, pz));
  const anim = K.group(); root.add(anim);
  const ph = t * Math.PI * 2;
  const ramY = 0.12 + 0.04 * (0.5 + 0.5 * Math.cos(ph));
  anim.add(K.cyl(0.018, 0.018, 0.37 - ramY - 0.06, iron, 10, px, ramY + 0.06, pz)); // screw
  anim.add(K.cyl(0.04, 0.04, 0.05, iron, 12, px, ramY, pz)); // ram
  const bar = K.group(); bar.position.set(px, ramY + 0.12, pz); bar.rotation.y = ph * 0.5; anim.add(bar);
  bar.add(K.rod([-0.17, 0, 0], [0.17, 0, 0], 0.011, iron));
  for (const sx of [-1, 1]) bar.add(K.at(K.sphere(0.026, gold), sx * 0.17, 0, 0));
  // a freshly struck coin glints on the anvil
  anim.add(K.at(K.cyl(0.026, 0.026, 0.008, K.glow(ROLE.treasury, 0.4 + 1.6 * Math.max(0, Math.cos(ph))), 14), px, 0.096, pz));
  return { root, anim, muzzles: [K.muzzle(root, px, 0.2, pz)] };
}

// ---------------------------------------------------------------- Arbalest Tower (Marksman, mint)
// A tall narrow square tower with a mint-painted timber gallery; on its roof a great steel bow
// (an arbalest on a swivel) turns.
export function arbalestTower() {
  const root = K.group(L.pad('marksman'));
  const st = L.stoneMat(0x8c8576), stD = L.stoneMat(L.STONE_D), mint = K.paint(ROLE_PAINT.marksman, { panels: 0, rough: 0.7 }), oakM = L.oak(), oakD = L.oak(L.OAK_D), iron = L.ironM();
  root.add(K.at(K.bcyl(0.3, 0.035, L.rubble(0x77705f), 0.01, 8), 0, 0.055, 0));
  const S = 0.27, H = 0.52;
  const tw = K.extrude([[-S / 2 - 0.02, -S / 2 - 0.02], [S / 2 + 0.02, -S / 2 - 0.02], [S / 2 + 0.02, S / 2 + 0.02], [-S / 2 - 0.02, S / 2 + 0.02]], 0.12, st, 0.012); tw.position.y = 0.08; root.add(tw);
  root.add(K.box(S, H, S, st, 0.012, 0, 0.08, 0));
  for (const y of [0.24, 0.42]) root.add(K.box(0.022, 0.07, 0.02, K.surface('plain', 0x141210, { grime: 0 }), 0.003, 0.0, y, S / 2));
  for (const y of [0.3]) root.add(K.box(0.02, 0.07, 0.022, K.surface('plain', 0x141210, { grime: 0 }), 0.003, -S / 2, y, 0));
  // timber gallery (hoarding) jutting out at the top, painted mint
  const yg = 0.08 + H;
  root.add(K.box(S + 0.1, 0.1, S + 0.1, L.plank(0x5e4632, 'y'), 0.01, 0, yg, 0));
  root.add(K.box(S + 0.106, 0.035, S + 0.106, mint, 0.006, 0, yg + 0.055, 0));
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) root.add(K.rod([x * (S / 2 + 0.04), yg + 0.002, z * (S / 2 + 0.04)], [x * S / 2, yg - 0.08, z * S / 2], 0.012, oakD));
  root.add(K.box(S + 0.11, 0.025, S + 0.11, oakD, 0.006, 0, yg + 0.1, 0));
  // mint banner down the front face
  const bn = L.banner(L.roleCloth('marksman'), 0.11, 0.2, K.paint(0xdcd8cc, { panels: 0 })); bn.position.set(0, yg - 0.005, S / 2 + 0.006); root.add(bn);
  // the arbalest turns on the roof
  const t = K.group(); t.position.set(0, yg + 0.125, 0); root.add(t);
  t.add(K.cyl(0.05, 0.06, 0.06, oakD, 10, 0, 0, 0));
  t.add(K.box(0.12, 0.06, 0.14, oakM, 0.01, 0, 0.05, -0.02));
  const ab = K.group(); ab.position.set(0, 0.13, -0.12); t.add(ab);
  ab.add(K.box(0.06, 0.05, 0.5, L.oak(0x6e4e2e, 'z'), 0.01, 0, -0.025, 0.17));
  ab.add(K.box(0.066, 0.02, 0.06, mint, 0.004, 0, 0.0, 0.35)); // mint-painted nose
  const zP = 0.4, span = 0.6;
  for (const sx of [-1, 1]) ab.add(K.taper([[0, 0, zP], [sx * span * 0.25, 0, zP], [sx * span * 0.5, 0, zP - 0.1]], 0.026, 0.012, K.steel(0x6c7178, { rough: 0.3 }), 10, 8));
  for (const sx of [-1, 1]) ab.add(K.rod([sx * span * 0.5, 0, zP - 0.1], [0, 0.005, -0.02], 0.005, K.rope(0xcfc4a4), 4));
  ab.add(K.box(0.03, 0.03, 0.28, K.steel(0x55595e), 0.004, 0, 0.0, 0.1)); // the bolt
  { const c = K.cyl(0, 0.022, 0.06, K.steel(0x55595e), 4); c.geometry.translate(0, -0.03, 0); c.position.set(0, 0.015, 0.45); c.rotation.x = Math.PI / 2; ab.add(c); }
  // windlass at the back
  ab.add(K.rod([-0.07, 0, -0.07], [0.07, 0, -0.07], 0.018, oakD));
  for (const sx of [-1, 1]) ab.add(K.box(0.012, 0.08, 0.012, iron, 0.002, sx * 0.075, -0.04, -0.07));
  const mz = K.muzzle(ab, 0, 0.015, 0.5);
  return { root, turn: t, muzzles: [mz] };
}

// ---------------------------------------------------------------- Bell Tower (Rally, white)
// A stone plinth, an open oak belfry under a steep slate spire, white banners; the bronze bell swings.
export function bellTower({ t = 0 } = {}) {
  const root = K.group(L.pad('rally'));
  const st = L.stoneMat(0x938b7c), stD = L.stoneMat(L.STONE_D), white = K.cloth(0xdcdcd4, { grime: 0.2 }), oakM = L.oak(), oakD = L.oak(L.OAK_D), sl = L.slate(0x4a4e55);
  const S = 0.38, H1 = 0.24;
  root.add(K.box(S, H1, S, st, 0.014, 0, 0.055, 0));
  root.add(K.box(S + 0.02, 0.035, S + 0.02, stD, 0.008, 0, 0.055 + H1, 0));
  root.add(K.box(0.1, 0.15, 0.02, L.plank(0x4e3520, 'y'), 0.006, 0, 0.055, S / 2));
  const y1 = 0.055 + H1 + 0.035, HB = 0.3;
  // four oak posts with braces, a floor and a rail
  const P = S / 2 - 0.03;
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) root.add(K.box(0.045, HB, 0.045, oakM, 0.008, x * P, y1, z * P));
  for (const s of [-1, 1]) {
    root.add(K.box(S - 0.02, 0.035, 0.04, oakD, 0.006, 0, y1 + HB - 0.035, s * P));
    root.add(K.box(0.04, 0.035, S - 0.02, oakD, 0.006, s * P, y1 + HB - 0.035, 0));
    root.add(K.box(S - 0.02, 0.025, 0.035, oakD, 0.005, 0, y1 + 0.08, s * P));
    root.add(K.box(0.035, 0.025, S - 0.02, oakD, 0.005, s * P, y1 + 0.08, 0));
  }
  root.add(K.box(0.04, 0.04, S - 0.04, oakD, 0.006, 0, y1 + HB - 0.08, 0)); // bell beam along z... across x below
  // steep pyramid spire
  const sp = L.cone(S / 2 * 1.42, 0.26, sl, 4, 0.03); sp.rotation.y = Math.PI / 4; sp.position.y = y1 + HB; root.add(sp);
  root.add(K.at(K.sphere(0.02, K.gold()), 0, y1 + HB + 0.27, 0));
  // white banners hanging from the rail on the two faces we see
  const bw = L.banner(white, 0.12, 0.22, K.paint(0x8a8f96, { panels: 0 }));
  bw.position.set(0, y1 + 0.075, S / 2 + 0.01); root.add(bw);
  const bw2 = L.banner(white, 0.12, 0.22, K.paint(0x8a8f96, { panels: 0 }));
  bw2.position.set(-S / 2 - 0.01, y1 + 0.075, 0); bw2.rotation.y = -Math.PI / 2; root.add(bw2);
  // the bell swings about x
  const anim = K.group(); anim.position.set(0, y1 + HB - 0.08, 0); anim.rotation.x = Math.sin(t * Math.PI * 2) * 0.55; root.add(anim);
  anim.add(K.box(0.05, 0.03, 0.05, oakD, 0.006, 0, -0.01, 0));
  const bell = K.lathe([[0, -0.03], [0.04, -0.035], [0.055, -0.07], [0.065, -0.14], [0.09, -0.19], [0.092, -0.2], [0, -0.2]], K.bronze(0xa8743a), 24);
  anim.add(bell);
  anim.add(K.at(K.sphere(0.02, L.ironM()), 0, -0.195, 0));
  return { root, anim, muzzles: [K.muzzle(root, 0, y1 + 0.15, 0)] };
}

// ---------------------------------------------------------------- Alchemist's Cauldron (Plague, green)
// A round stone hearth with glowing embers, a big iron cauldron of green brew under an oak tripod,
// a rack of green flasks; the brew bubbles and steams (idle).
export function alchemistCauldron({ t = 0 } = {}) {
  const root = K.group(L.pad('plague'));
  const st = L.stoneMat(0x80796b), stD = L.stoneMat(L.STONE_D), green = K.paint(ROLE_PAINT.plague, { panels: 0, rough: 0.7 }), oakM = L.oak(), oakD = L.oak(L.OAK_D), iron = L.ironM(0x2e2c2a);
  // hearth ring
  root.add(K.at(K.lathe([[0, 0], [0.3, 0], [0.3, 0.09], [0.27, 0.1], [0, 0.1]], st, 20), 0, 0.055, 0));
  root.add(K.at(K.cyl(0.24, 0.24, 0.01, K.glow(0xff7a2a, 0.9), 20), 0, 0.15, 0));
  for (let i = 0; i < 5; i++) { const a = i * 1.25; const lg = K.log(0.022, 0.16, oakD, L.oak(0x8a6a48)); lg.position.set(Math.cos(a) * 0.17, 0.165, Math.sin(a) * 0.17); lg.rotation.y = -a + Math.PI; root.add(lg); }
  // the cauldron
  const cy = 0.15;
  root.add(K.at(K.lathe([[0, 0], [0.12, 0.0], [0.19, 0.06], [0.215, 0.14], [0.205, 0.22], [0.215, 0.235], [0.2, 0.245], [0.19, 0.235], [0, 0.235]], iron, 28), 0, cy, 0));
  root.add(K.at(K.cyl(0.192, 0.192, 0.006, K.glow(0x7fd43a, 0.9), 28), 0, cy + 0.225, 0));
  root.add(K.at(L.band(0.208, 0, green, 0.022), 0, cy + 0.15, 0)); // green painted band
  for (const sx of [-1, 1]) { const r = K.torus(0.03, 0.007, iron, 12); r.position.set(sx * 0.21, cy + 0.2, 0); r.rotation.z = Math.PI / 2; root.add(r); }
  // tripod over it with a chain
  const top = [0, 0.75, 0];
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + Math.PI / 2 + 0.6; root.add(K.rod([Math.cos(a) * 0.34, 0.06, Math.sin(a) * 0.34], top, 0.018, oakM, 6)); }
  root.add(K.rod([0, 0.74, 0], [0, cy + 0.3, 0], 0.006, iron, 4));
  root.add(K.at(K.cyl(0.04, 0.03, 0.03, green, 8), 0, 0.73, 0)); // green cloth wrapping at the lashing
  // ladle in the brew
  root.add(K.rod([0.05, cy + 0.2, 0.02], [0.2, cy + 0.42, 0.1], 0.01, oakM));
  // flask rack at the back right
  root.add(K.box(0.18, 0.03, 0.07, oakD, 0.006, 0.18, 0.2, -0.24));
  for (const sx of [-1, 1]) root.add(K.box(0.02, 0.15, 0.02, oakD, 0.004, 0.18 + sx * 0.08, 0.055, -0.24));
  const gl = K.glass(0x4f9a2a);
  for (const [x, r, h] of [[0.12, 0.025, 0.06], [0.18, 0.03, 0.07], [0.24, 0.022, 0.05]]) {
    root.add(K.at(K.sphere(r, gl), x, 0.23 + r, -0.24));
    root.add(K.cyl(0.008, 0.01, h * 0.5, gl, 8, x, 0.23 + r * 1.7, -0.24));
  }
  root.add(K.at(K.sphere(0.032, gl), -0.27, 0.09, 0.15));
  root.add(K.at(K.cyl(0.02, 0.026, 0.06, K.terracotta(0x8a5a3a), 10), -0.2, 0.055, 0.25));
  // bubbles and steam (idle)
  const anim = K.group(); root.add(anim);
  for (let i = 0; i < 5; i++) {
    const u = (t + i / 5) % 1, a = i * 2.4;
    const r = 0.018 + 0.022 * Math.sin(u * Math.PI);
    anim.add(K.at(K.sphere(r, K.glow(ROLE.plague, 1.0 + 0.8 * u)), Math.cos(a) * 0.1, cy + 0.228, Math.sin(a) * 0.1));
  }
  for (let i = 0; i < 2; i++) {
    const u = (t + i * 0.5) % 1;
    const p = K.sphere(0.04 + u * 0.04, K.surface('plain', 0xb8d8a0, { rough: 1, grime: 0 }), 0.02 - u * 0.05, cy + 0.3 + u * 0.22, -u * 0.04, 12);
    p.material.transparent = true; p.material.opacity = 0.55 * (1 - u); p.userData.noShadow = true; anim.add(p);
  }
  return { root, anim, muzzles: [K.muzzle(root, 0, cy + 0.25, 0)] };
}

export const TOWERS = {
  shooter: { id: 'repeating-crossbow', name: 'Repeating Crossbow', build: repeatingCrossbow },
  bombard: { id: 'trebuchet', name: 'Trebuchet', build: trebuchet },
  snare: { id: 'caltrop-scatterer', name: 'Caltrop Scatterer', build: caltropScatterer, idle: { frames: 6, fps: 10 } },
  treasury: { id: 'mint', name: 'Mint', build: mint, idle: { frames: 8, fps: 6 } },
  marksman: { id: 'arbalest-tower', name: 'Arbalest Tower', build: arbalestTower },
  rally: { id: 'bell-tower', name: 'Bell Tower', build: bellTower, idle: { frames: 8, fps: 8 } },
  plague: { id: 'alchemists-cauldron', name: "Alchemist's Cauldron", build: alchemistCauldron, idle: { frames: 6, fps: 8 } },
};
