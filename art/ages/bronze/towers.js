// The six Bronze Age tower forms. Each builder: ({ aim, t }) -> { root, turn?, anim?, muzzles? }.
// Units: tiles. +Z = front, y up. Materials: timber, rope, mud brick, fieldstone, dull cool bronze, cloth.
// Role colours as cloth, paint and trim.
import * as K from '../../kit/index.js';
import { dullBronze, brightBronze, timber, timberDark, boards, mud, pad, hold, amphora, pot, helmetFn } from './lib.js';
const { THREE, ROLE, ROLE_PAINT } = K;

const rope = () => K.rope(0x8e7a55);
const skin = () => K.surface('plain', 0xb98d68, { rough: 0.7, grime: 0.15, edge: 0.6, wear: 0 });
const linen = (c) => K.cloth(c, { side: THREE.FrontSide });

/** A defender (crew) figure in the role's colour, never red. */
function crew(role, o = {}) {
  return K.humanoid({
    pose: o.pose ?? 'swing', phase: o.phase ?? 0.25, stride: 0, pack: false, height: o.height ?? 1.08, bulk: o.bulk ?? 1,
    headgear: o.headgear ?? helmetFn({}),
    mats: { top: linen(ROLE_PAINT[role]), bottom: K.cloth(0x5c5040, { side: THREE.FrontSide }), skin: skin(), gear: K.hide(0x5a4430, { side: THREE.FrontSide }), boots: K.surface('plain', 0x3a2c20, { rough: 0.8 }) },
  });
}

// ---------------------------------------------------------------- Archer Tower (Shooter, cyan)
// A square timber platform on four posts with a cyan-hung parapet; the archer on top turns and aims.
export function archerTower() {
  const root = K.group(pad('shooter'));
  const wd = timber(), wdD = timberDark(), pl = boards({ axis: 'z' }), cy = K.cloth(ROLE_PAINT.shooter, { side: THREE.FrontSide });
  const H = 0.4, S = 0.19;
  // posts and braces
  for (const [x, z] of [[-S, -S], [S, -S], [-S, S], [S, S]]) root.add(K.box(0.06, H, 0.06, wd, 0.01, x, 0.05, z));
  for (const s of [-1, 1]) {
    root.add(K.rod([s * S, 0.1, -S], [s * S, H - 0.02, S], 0.014, wdD));
    root.add(K.rod([-S, 0.1, s * S], [S, H - 0.02, s * S], 0.014, wdD));
  }
  // platform deck and parapet
  root.add(K.box(0.5, 0.045, 0.5, pl, 0.008, 0, H, 0));
  const y = H + 0.045;
  for (const [w, d, x, z] of [[0.5, 0.035, 0, 0.232], [0.5, 0.035, 0, -0.232], [0.035, 0.5, 0.232, 0], [0.035, 0.5, -0.232, 0]]) root.add(K.box(w, 0.075, d, pl, 0.006, x, y, z));
  for (const [x, z] of [[-0.232, -0.232], [0.232, -0.232], [-0.232, 0.232], [0.232, 0.232]]) root.add(K.box(0.055, 0.11, 0.055, wd, 0.01, x, y - 0.01, z));
  // cyan cloth hangings on the parapet's south and west faces
  root.add(K.box(0.3, 0.09, 0.008, cy, 0.003, 0, y - 0.05, 0.254));
  root.add(K.box(0.008, 0.09, 0.3, cy, 0.003, -0.254, y - 0.05, 0));
  for (const x of [-0.09, 0, 0.09]) root.add(K.box(0.012, 0.09, 0.01, K.cloth(0x2a6a78), 0.002, x, y - 0.05, 0.257));
  // ladder up the east side, quiver basket and spare arrows on the deck
  root.add(K.at(K.ladder([0, 0.05, 0], [0, H + 0.03, -0.1], 0.08, wdD), 0.29, 0, 0.12));
  root.children[root.children.length - 1].rotation.y = Math.PI / 2;
  root.add(K.at(K.bcyl(0.035, 0.09, K.hide(0x6a4c30, { side: THREE.FrontSide }), 0.006), 0.15, y, -0.15));
  for (let i = 0; i < 5; i++) root.add(K.rod([0.15 + (i - 2) * 0.01, y + 0.08, -0.15], [0.15 + (i - 2) * 0.015, y + 0.15, -0.16], 0.004, wdD, 4));
  // stones round the foot of the posts
  // the archer (turns)
  const turn = K.group(); turn.position.set(0, y, 0); root.add(turn);
  const h = crew('shooter', { pose: 'aim', height: 1.3, headgear: helmetFn({ conical: true }) });
  turn.add(h.g);
  h.body.add(K.box(0.04, 0.13, 0.04, K.hide(0x5a3c24, { side: THREE.FrontSide }), 0.008, 0.03, 0.02, -0.06)); // quiver
  h.body.add(K.box(0.044, 0.02, 0.044, cy, 0.004, 0.03, 0.13, -0.06));
  const bow = K.group();
  bow.add(K.tube([[0, -0.16, -0.02], [0, -0.08, 0.035], [0, 0, 0.05], [0, 0.08, 0.035], [0, 0.16, -0.02]], 0.015, K.wood(0x4a3420), 16, 6));
  bow.add(K.rod([0, -0.16, -0.02], [0, 0.16, -0.02], 0.004, K.rope(0xd8d0b8), 4));
  bow.add(K.rod([0, 0, -0.12], [0, 0, 0.09], 0.005, K.wood(0x8a7050), 5)); // nocked arrow
  bow.add(K.at(K.cyl(0.0, 0.01, 0.025, dullBronze(), 6), 0, 0, 0.09));
  bow.children[bow.children.length - 1].rotation.x = Math.PI / 2;
  hold(h.g, h.handL, bow);
  const mz = K.muzzle(bow, 0, 0, 0.11);
  return { root, turn, muzzles: [mz] };
}

// ---------------------------------------------------------------- Catapult (Bombard, blue)
// A timber frame with blue-painted side boards, a twisted-rope spring and a throwing arm with a loaded bucket.
export function catapult() {
  const root = K.group(pad('bombard'));
  const wd = timber(), wdD = timberDark(), blue = K.planks(ROLE_PAINT.bombard, { axis: 'z', size: 0.05, c2: 0x2c4478, grime: 0.55 });
  root.add(K.at(K.bcyl(0.3, 0.03, K.planks(0x5e4a34, { axis: 'x' }), 0.008), 0, 0.055, 0));
  // stone shot by the base (static)
  for (const [x, z] of [[-0.28, 0.12], [-0.25, 0.2], [-0.31, 0.2]]) root.add(K.at(K.sphere(0.035, K.stone(0x8a8274)), x, 0.09, z));
  const t = K.group(); t.position.set(0, 0.085, 0); root.add(t);
  // base frame: two long rails and cross beams
  for (const s of [-1, 1]) {
    t.add(K.box(0.06, 0.07, 0.64, wd, 0.01, s * 0.16, 0, 0));
    t.add(K.box(0.016, 0.075, 0.56, blue, 0.004, s * 0.198, -0.002, 0)); // blue side board
  }
  for (const z of [-0.27, 0.27]) t.add(K.box(0.38, 0.05, 0.06, blue, 0.01, 0, 0.01, z));
  // A-frame uprights and the padded stop bar
  for (const s of [-1, 1]) {
    t.add(K.rod([s * 0.16, 0.06, 0.24], [s * 0.15, 0.4, 0.1], 0.025, wd));
    t.add(K.rod([s * 0.16, 0.06, -0.06], [s * 0.15, 0.4, 0.1], 0.022, wdD));
  }
  t.add(K.rod([-0.19, 0.4, 0.1], [0.19, 0.4, 0.1], 0.03, wd));
  t.add(K.at(K.barrel(0.045, 0.2, K.cloth(ROLE_PAINT.bombard, { side: THREE.FrontSide })), -0.1, 0.4, 0.1));
  t.children[t.children.length - 1].rotation.y = Math.PI / 2;
  // torsion bundle across the frame, bronze caps
  const tb = K.barrel(0.045, 0.3, rope(), 12); tb.rotation.y = Math.PI / 2; tb.position.set(-0.15, 0.1, -0.04); t.add(tb);
  for (const s of [-1, 1]) { const c = K.barrel(0.055, 0.03, dullBronze(), 12); c.rotation.y = Math.PI / 2; c.position.set(s * 0.165 - 0.015, 0.1, -0.04); t.add(c); }
  // throwing arm (cocked back and up) with the bucket and a stone
  const A = [0, 0.1, -0.04], Bk = [0, 0.38, -0.3];
  t.add(K.rod(A, Bk, 0.04, wd));
  t.add(K.rod([0, 0.18, -0.12], [0, 0.22, -0.16], 0.03, K.rope(0x6e5c40))); // lashing
  const bucket = K.lathe([[0, 0], [0.04, 0], [0.065, 0.035], [0.07, 0.05], [0.06, 0.05], [0.055, 0.035], [0, 0.02]], K.wood(0x5a4630), 14);
  bucket.scale.setScalar(1.4); bucket.position.set(0, 0.35, -0.32); bucket.rotation.x = -0.5; t.add(bucket);
  t.add(K.at(K.torus(0.092, 0.011, dullBronze(), 16), 0, 0.395, -0.33));
  t.add(K.at(K.sphere(0.06, K.stone(0x8a8274, { c2: 0x6a6458 })), 0, 0.43, -0.33));
  // winch at the back
  const w = K.barrel(0.03, 0.3, wdD, 10); w.rotation.y = Math.PI / 2; w.position.set(-0.15, 0.08, -0.25); t.add(w);
  t.add(K.rod([0, 0.09, -0.25], [0, 0.36, -0.3], 0.006, rope()));
  const mz = K.muzzle(t, 0, 0.48, -0.33);
  return { root, turn: t, muzzles: [mz] };
}

// ---------------------------------------------------------------- Net Thrower (Snare, ice blue)
// A stout post with three arms; weighted ice-blue nets hang from them. Idle: the arms swing round and
// the nets fly out and fall back (a cast).
export function netThrower({ t = 0 } = {}) {
  const root = K.group(pad('snare'));
  const wd = timber(), wdD = timberDark(), ice = K.cloth(ROLE_PAINT.snare, { side: THREE.DoubleSide, c2: 0x6a8ea0 });
  // braced post
  root.add(K.at(K.bcyl(0.12, 0.06, mud(), 0.01, 12), 0, 0.05, 0));
  root.add(K.cyl(0.042, 0.052, 0.62, wd, 10, 0, 0.1, 0));
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; root.add(K.rod([Math.cos(a) * 0.2, 0.06, Math.sin(a) * 0.2], [Math.cos(a) * 0.03, 0.32, Math.sin(a) * 0.03], 0.017, wdD)); }
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; root.add(K.at(K.sphere(0.03, K.stone(0x837a6c)), Math.cos(a) * 0.2, 0.07, Math.sin(a) * 0.2)); }
  root.add(K.at(K.bcyl(0.055, 0.03, dullBronze(), 0.006, 12), 0, 0.3, 0));
  // folded nets in a basket at the foot
  root.add(K.at(K.lathe([[0, 0], [0.07, 0], [0.085, 0.07], [0.08, 0.075], [0, 0.04]], K.thatch(0x8a7448, { axis: 'y' }), 14), 0.2, 0.05, 0.17));
  root.add(K.at(K.sphere(0.06, ice), 0.2, 0.1, 0.17));
  root.children[root.children.length - 1].scale.y = 0.5;
  // the turning head
  const anim = K.group(); anim.position.set(0, 0.68, 0); root.add(anim);
  const turnA = t * Math.PI * 2 / 3, fling = Math.sin(t * Math.PI);
  anim.rotation.y = turnA;
  anim.add(K.cyl(0.05, 0.05, 0.06, dullBronze(), 12, 0, -0.04, 0));
  anim.add(K.cyl(0.0, 0.05, 0.07, K.cloth(ROLE_PAINT.snare, { side: THREE.FrontSide }), 12, 0, 0.02, 0));
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2 + 0.3;
    const arm = K.group(); arm.rotation.y = -a; anim.add(arm);
    arm.add(K.rod([0, 0, 0], [0.25, -0.03, 0], 0.016, wd));
    const hang = K.group(); hang.position.set(0.25, -0.03, 0); hang.rotation.z = fling * 0.9; arm.add(hang);
    // the net: an open bag of mesh hanging from the arm tip, stone weights round its mouth
    const L = 0.2, R = 0.09;
    const prof = (r) => [[0.006 * r, 0], [0.03 * r, -0.03], [0.06 * r, -0.08], [R * 0.95 * r, -0.15], [R * r, -L]];
    hang.add(K.lathe(prof(1), ice, 16));
    for (let k = 0; k < 4; k++) { const y = -0.04 - k * 0.045, rr = 0.035 + k * 0.018; hang.add(K.at(K.torus(rr, 0.005, K.rope(0x4e6e7e), 16), 0, y, 0)); }
    for (let k = 0; k < 8; k++) { const b = k / 8 * Math.PI * 2; hang.add(K.tube(prof(1.03).map(([r, y]) => [Math.cos(b) * r, y, Math.sin(b) * r]), 0.004, K.rope(0x4e6e7e), 8, 4)); }
    for (let k = 0; k < 6; k++) { const b = k / 6 * Math.PI * 2; hang.add(K.at(K.sphere(0.02, K.stone(0x5e5850)), Math.cos(b) * R, -L, Math.sin(b) * R)); }
  }
  return { root, anim, muzzles: [K.muzzle(root, 0, 0.6, 0)] };
}

// ---------------------------------------------------------------- Trading Post (Treasury, gold)
// A market stall: four posts, a gold-and-linen striped awning, a counter with scales; amphorae and sacks.
// Idle: the scale beam tips and settles, a coin glints.
export function tradingPost({ t = 0 } = {}) {
  const root = K.group(pad('treasury', { r: 0.43 }));
  const wd = timber(), pl = boards(), gold = K.cloth(0xc89e2c, { side: THREE.DoubleSide, c2: 0x8a6a20 }), lin = K.cloth(0xb3a888, { side: THREE.DoubleSide });
  const tc = K.terracotta(0xa0603c), tc2 = K.terracotta(0x8e6a48, { c2: 0x6a4a30 });
  root.add(K.box(0.56, 0.03, 0.44, pl, 0.006, 0, 0.055, -0.03));
  // posts: back ones taller, so the awning slopes down to the front
  for (const [x, z, h] of [[-0.25, -0.22, 0.58], [0.25, -0.22, 0.58], [-0.25, 0.17, 0.44], [0.25, 0.17, 0.44]]) root.add(K.box(0.045, h, 0.045, wd, 0.008, x, 0.085, z));
  // awning: alternating stripes running down the slope
  const aw = K.group(); aw.position.set(0, 0.665, -0.25); aw.rotation.x = Math.atan2(0.14, 0.44); root.add(aw);
  const n = 7, W = 0.62;
  for (let i = 0; i < n; i++) aw.add(K.box(W / n + 0.002, 0.012, 0.5, i % 2 ? lin : gold, 0.003, -W / 2 + (i + 0.5) * W / n, 0, 0.25));
  // front valance with scallops
  const val = K.group(); val.position.set(0, 0.53, 0.235); root.add(val);
  for (let i = 0; i < n; i++) {
    const m = i % 2 ? lin : gold;
    val.add(K.box(W / n, 0.05, 0.01, m, 0.003, -W / 2 + (i + 0.5) * W / n, -0.03, 0));
    val.add(K.at(K.cyl(0.03, 0.03, 0.01, m, 12), -W / 2 + (i + 0.5) * W / n, -0.03, 0));
    val.children[val.children.length - 1].rotation.x = Math.PI / 2;
  }
  // counter with a gold-painted front board
  root.add(K.box(0.48, 0.15, 0.11, pl, 0.008, 0, 0.085, 0.12));
  root.add(K.box(0.46, 0.07, 0.008, K.planks(ROLE_PAINT.treasury, { axis: 'x', c2: 0x7a5a18 }), 0.003, 0, 0.12, 0.177));
  // goods on the counter: a coin stack, a bowl; the scale stand
  for (let k = 0; k < 4; k++) root.add(K.at(K.cyl(0.024, 0.024, 0.008, K.gold(), 12), 0.17 + (k % 2) * 0.003, 0.235 + k * 0.009, 0.12));
  root.add(K.at(K.lathe([[0, 0], [0.03, 0.002], [0.045, 0.03], [0.04, 0.03], [0, 0.01]], tc2, 14), 0.08, 0.235, 0.1));
  root.add(K.cyl(0.008, 0.01, 0.15, dullBronze(), 8, -0.1, 0.235, 0.11));
  // amphorae and sacks around the stall
  for (const [x, z, s, m, ry] of [[-0.31, 0.15, 1.1, tc, 0], [-0.3, 0.02, 1.0, tc2, 0.4], [0.31, -0.05, 1.05, tc, 1.0], [-0.15, -0.14, 1.15, tc2, 2]]) {
    const a = amphora(m, s); a.position.set(x, 0.085, z); a.rotation.y = ry; root.add(a);
  }
  const sk = K.sack(K.sandbagCloth(0xa89a76), 0.12, 0.09, 0.09); sk.position.set(0.16, 0.13, -0.12); sk.rotation.set(0, 0.3, Math.PI / 2); root.add(sk);
  const sk2 = K.sack(K.sandbagCloth(0x9a8a66), 0.12, 0.09, 0.09); sk2.position.set(0.3, 0.13, 0.15); sk2.rotation.set(0, -0.4, Math.PI / 2); root.add(sk2);
  // animated: the scale beam and pans, and a glinting coin
  const anim = K.group(); root.add(anim);
  const tilt = Math.sin(t * Math.PI * 2) * 0.28;
  const beam = K.group(); beam.position.set(-0.1, 0.39, 0.11); beam.rotation.z = tilt; anim.add(beam);
  const bz = brightBronze();
  beam.add(K.rod([-0.11, 0, 0], [0.11, 0, 0], 0.008, bz, 6));
  beam.add(K.at(K.sphere(0.014, bz), 0, 0, 0));
  for (const s of [-1, 1]) {
    const pan = K.group(); pan.position.set(s * 0.11, 0, 0); pan.rotation.z = -tilt; beam.add(pan);
    pan.add(K.rod([0, 0, 0], [0, -0.08, 0], 0.003, K.rope(0x8a7a5a), 4));
    pan.add(K.at(K.lathe([[0, 0], [0.04, 0.004], [0.048, 0.016], [0.044, 0.016], [0, 0.006]], bz, 16), 0, -0.1, 0));
  }
  const glint = Math.max(0, Math.cos(t * Math.PI * 2 - 1));
  anim.add(K.at(K.cyl(0.022, 0.022, 0.01, K.glow(ROLE.treasury, 0.2 + 2.2 * glint), 12), 0.172, 0.272, 0.12));
  return { root, anim, muzzles: [K.muzzle(root, 0.17, 0.32, 0.12)] };
}

// ---------------------------------------------------------------- Ballista (Marksman, mint)
// A giant crossbow on a turntable: long stock, a framed torsion head with two arms, a heavy bronze-tipped bolt.
export function ballista() {
  const root = K.group(pad('marksman'));
  const wd = timber(), wdD = timberDark(), mint = K.planks(ROLE_PAINT.marksman, { axis: 'z', size: 0.05, c2: 0x1e6a54, grime: 0.55 });
  root.add(K.at(K.bcyl(0.22, 0.04, K.planks(0x5e4a34, { axis: 'x' }), 0.01, 16), 0, 0.055, 0));
  root.add(K.cyl(0.05, 0.08, 0.25, wd, 10, 0, 0.09, 0));
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5; root.add(K.rod([Math.cos(a) * 0.17, 0.09, Math.sin(a) * 0.17], [Math.cos(a) * 0.04, 0.28, Math.sin(a) * 0.04], 0.018, wdD)); }
  const t = K.group(); t.position.set(0, 0.34, 0); root.add(t);
  t.add(K.at(K.bcyl(0.075, 0.03, dullBronze(), 0.006, 12), 0, -0.01, 0));
  // stock (mint painted sides) and slide
  t.add(K.box(0.09, 0.06, 0.66, wd, 0.01, 0, 0.02, -0.02));
  for (const s of [-1, 1]) t.add(K.box(0.008, 0.045, 0.5, mint, 0.003, s * 0.048, 0.027, 0.0));
  t.add(K.box(0.06, 0.012, 0.6, wdD, 0.004, 0, 0.08, 0.0));
  // torsion head: a frame with two rope springs and bronze caps
  t.add(K.box(0.32, 0.03, 0.08, mint, 0.008, 0, 0.0, 0.2));
  t.add(K.box(0.32, 0.03, 0.08, mint, 0.008, 0, 0.15, 0.2));
  for (const s of [-1, 1]) {
    t.add(K.box(0.03, 0.13, 0.08, wd, 0.006, s * 0.15, 0.02, 0.2));
    t.add(K.cyl(0.03, 0.03, 0.13, rope(), 10, s * 0.09, 0.02, 0.2));
    for (const y of [0.0, 0.17]) t.add(K.at(K.bcyl(0.034, 0.016, dullBronze(), 0.004, 12), s * 0.09, y, 0.2));
    t.add(K.box(0.02, 0.12, 0.084, mint, 0.004, s * 0.15, 0.025, 0.2));
  }
  // arms, swept back, and the bowstring to the claw
  const tips = [];
  for (const s of [-1, 1]) {
    const tip = [s * 0.36, 0.09, 0.08];
    t.add(K.taper([[s * 0.09, 0.09, 0.22], [s * 0.22, 0.09, 0.19], tip], 0.042, 0.024, K.wood(0x5a4026), 8, 8));
    t.add(K.at(K.sphere(0.018, dullBronze()), ...tip));
    tips.push(tip);
  }
  for (const tip of tips) t.add(K.rod(tip, [0, 0.09, -0.08], 0.005, K.rope(0xcfc2a0), 4));
  // the bolt
  t.add(K.rod([0, 0.1, -0.1], [0, 0.1, 0.46], 0.018, K.wood(0x8a6e4c), 6));
  const head = K.cyl(0.0, 0.026, 0.08, brightBronze(), 8); head.rotation.x = Math.PI / 2; head.position.set(0, 0.1, 0.5); t.add(head);
  for (const r of [0, Math.PI / 2]) { const f = K.box(0.05, 0.004, 0.06, K.cloth(ROLE.marksman), 0.001, 0, 0.1, -0.07); f.rotation.z = r; f.position.y = 0.1 - (r ? 0.025 : 0); t.add(f); }
  // winch at the back
  const w = K.barrel(0.028, 0.16, wdD, 10); w.rotation.y = Math.PI / 2; w.position.set(-0.08, 0.04, -0.3); t.add(w);
  for (const s of [-1, 1]) t.add(K.rod([s * 0.085, 0.04, -0.3], [s * 0.085, 0.1, -0.36], 0.008, wdD));
  const mz = K.muzzle(t, 0, 0.1, 0.56);
  return { root, turn: t, muzzles: [mz] };
}

// ---------------------------------------------------------------- War Drums (Rally, white)
// Two big hide drums and a small one round a standard with a bronze disc and white streamers; a drummer
// in white beats them (idle loop).
function drum(r, h, shell, headM, band) {
  const g = K.group();
  g.add(K.lathe([[0, 0], [r * 0.86, 0], [r, h * 0.45], [r * 0.97, h], [0, h]], shell, 20));
  g.add(K.at(K.cyl(r * 0.99, r * 0.99, 0.01, headM, 20), 0, h, 0));
  g.add(K.at(K.torus(r * 0.99, 0.008, band, 20), 0, h, 0));
  g.add(K.at(K.cyl(r * 1.0, r * 0.98, h * 0.18, band, 20), 0, h * 0.62, 0));
  const n = 8;
  for (let i = 0; i < n; i++) { // rope lacing, zigzag
    const a0 = i / n * Math.PI * 2, a1 = (i + 0.5) / n * Math.PI * 2;
    g.add(K.rod([Math.cos(a0) * r * 0.99, h - 0.01, Math.sin(a0) * r * 0.99], [Math.cos(a1) * r * 0.88, 0.02, Math.sin(a1) * r * 0.88], 0.0045, K.rope(0x9a8862), 4));
  }
  return g;
}
export function warDrums({ t = 0 } = {}) {
  const root = K.group(pad('rally'));
  const shell = K.wood(0x5e4630, { axis: 'y' }), headM = K.hide(0xbdb4a0, { c2: 0x9a9080, side: THREE.FrontSide }), band = K.cloth(ROLE_PAINT.rally, { side: THREE.FrontSide });
  for (const [x, z, r, h] of [[-0.2, 0.09, 0.13, 0.22], [0.2, 0.09, 0.13, 0.22], [0.2, -0.2, 0.085, 0.16]]) {
    const d = drum(r, h, shell, headM, band); d.position.set(x, 0.05, z); root.add(d);
  }
  // the standard: a pole with a bronze disc and white streamers
  const px = -0.12, pz = -0.2;
  root.add(K.at(K.bcyl(0.05, 0.05, K.stone(0x837a6c), 0.008, 10), px, 0.05, pz));
  root.add(K.cyl(0.016, 0.02, 0.86, timberDark(), 8, px, 0.09, pz));
  const disc = K.group(); disc.position.set(px, 0.84, pz); disc.rotation.y = -0.5; root.add(disc);
  const dm = brightBronze();
  const dsk = K.cyl(0.1, 0.1, 0.018, dm, 24); dsk.rotation.x = Math.PI / 2; dsk.position.y = -0.0; disc.add(dsk);
  const boss = K.sphere(0.03, dm); boss.position.z = 0.012; disc.add(boss);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.009, 6, 28), dm); rim.position.z = 0.006; disc.add(rim);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const ray = K.box(0.012, 0.03, 0.01, dm, 0.003, Math.cos(a) * 0.065, Math.sin(a) * 0.065 - 0.015, 0.012); ray.rotation.z = a - Math.PI / 2; disc.add(ray); }
  for (const [dx, ph] of [[-0.02, 0], [0.02, 0.4]]) {
    const st = K.flag(0.07, 0.26, K.cloth(0xe2e6ea), ph, 0.012); st.rotation.z = -Math.PI / 2; st.position.set(px + dx, 0.72, pz + 0.02); st.rotation.y = 0.3; root.add(st);
  }
  root.add(K.at(K.cyl(0.03, 0.03, 0.02, dm, 10), px, 0.72, pz));
  // drummer (animated): stands behind the two big drums and beats them in turn
  const anim = K.group(); root.add(anim);
  const h = crew('rally', { pose: 'swing', height: 1.05, headgear: 'band' });
  h.g.position.set(0, 0.05, -0.02); anim.add(h.g);
  const beatL = Math.max(0, Math.sin(t * Math.PI * 2)), beatR = Math.max(0, -Math.sin(t * Math.PI * 2));
  h.armL.rotation.set(-0.5 - beatL * 1.3, 0, 0.75); h.armR.rotation.set(-0.5 - beatR * 1.3, 0, -0.75);
  for (const [hand, s] of [[h.handL, -1], [h.handR, 1]]) {
    const st = K.group();
    st.add(K.rod([0, 0, 0], [s * 0.06, -0.02, 0.06], 0.007, K.wood(0x8a6e4c), 5));
    st.add(K.at(K.sphere(0.018, K.hide(0xcfc6b0, { side: THREE.FrontSide })), s * 0.06, -0.02, 0.06));
    hold(h.g, hand, st);
  }
  return { root, anim, muzzles: [K.muzzle(root, px, 0.84, pz)] };
}

export const TOWERS = {
  shooter: { id: 'archer-tower', name: 'Archer Tower', build: archerTower },
  bombard: { id: 'catapult', name: 'Catapult', build: catapult },
  snare: { id: 'net-thrower', name: 'Net Thrower', build: netThrower, idle: { frames: 6, fps: 8 } },
  treasury: { id: 'trading-post', name: 'Trading Post', build: tradingPost, idle: { frames: 8, fps: 6 } },
  marksman: { id: 'ballista', name: 'Ballista', build: ballista },
  rally: { id: 'war-drums', name: 'War Drums', build: warDrums, idle: { frames: 6, fps: 8 }, tallOk: true },
};
