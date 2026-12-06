// Stone Age swarm: seven ordinary kinds, the champion (a chieftain on a woolly rhinoceros) and the boss
// (a war mammoth). Builders take a walk phase in [0, 1) and return a Group with its nose to +Z.
// Red team: red-dyed hides, red war paint and red feathers; skin, fur, wood, bone and stone stay natural.
import * as K from '../../kit/index.js';
import { rockMat, woodMat, boneMat, ropeMat, featherFan, club, spear, stoneLump } from './lib.js';
const { THREE, TEAM, TEAM_DARK } = K;

const redHide = () => K.hide(TEAM, { c2: 0x8e1a12, grime: 0.25, spec: 0.3, side: THREE.FrontSide });
const redHideD = () => K.hide(TEAM_DARK, { c2: 0x5a120c, grime: 0.3, spec: 0.3, side: THREE.FrontSide });
const redPaint = () => K.paint(TEAM, { panels: 0, rough: 0.8, wear: 0.2, spec: 0.3 });
const skinM = () => K.surface('plain', 0xa8785a, { rough: 0.7, grime: 0.15, edge: 0.6, wear: 0 });
const wraps = () => K.hide(0x4a3a2a, { side: THREE.FrontSide });
const flint = () => rockMat(0x5c5650, { grime: 0.2 });

/** Raider mats: red-dyed hide tunic and sleeves, darker red leggings, hide foot wraps. */
const raiderMats = (o = {}) => ({ skin: skinM(), top: redHide(), arms: redHide(), bottom: redHideD(), boots: wraps(), gear: K.hide(0x5a4430, { side: THREE.FrontSide }), ...o });

/** Shaggy hair with red feathers stuck in at the back. */
const hairFeathers = (n = 2, len = 0.055) => (hd) => {
  const hair = K.dome(0.041, K.fur(0x2a2018), 14, 0.62); hair.position.set(0, -0.002, -0.006); hd.add(hair);
  const fan = featherFan(n, len, [redPaint()], 0.9, -0.7); fan.position.set(0, 0.025, -0.03); hd.add(fan);
};

// mite: club warrior
export function clubber(phase = 0) {
  const h = K.humanoid({ phase, pose: 'carry', mats: raiderMats(), headgear: hairFeathers(2) });
  const c = club(0.2, 0.034, woodMat(0x6a4a2c), null, null); c.position.set(0, -0.01, 0.01); c.rotation.x = 1.25; h.handR.add(c);
  return h.g;
}

// runner: wolf with a red hide saddle-cloth and red paint on the muzzle
export function wolf(phase = 0) {
  const coat = K.fur(0x6e6a62, { c2: 0x3e3a34 });
  const q = K.quadruped({
    phase, length: 0.22, height: 0.11, girth: 0.05, legR: 0.014, bodyMat: coat,
    neck: [0.04, 0.012],
    head: (hd) => {
      const sk = K.sphere(1, coat, 0, 0.008, 0.012, 12); sk.scale.set(0.032, 0.03, 0.038); hd.add(sk);
      hd.add(K.box(0.026, 0.022, 0.05, coat, 0.009, 0, -0.008, 0.05));
      hd.add(K.box(0.028, 0.008, 0.03, redPaint(), 0.003, 0, 0.012, 0.045));
      hd.add(K.box(0.012, 0.01, 0.01, K.surface('plain', 0x111111), 0.003, 0, 0.004, 0.076));
      for (const s of [-1, 1]) { const e = K.cyl(0.0, 0.012, 0.03, coat, 5, s * 0.016, 0.03, 0.0); e.rotation.z = -s * 0.25; hd.add(e); }
    },
    tail: false,
  });
  q.body.add(K.box(0.084, 0.03, 0.15, redHide(), 0.014, 0, 0.03, -0.005));
  q.body.add(K.box(0.088, 0.012, 0.03, K.bone(), 0.004, 0, 0.05, 0.05));
  q.body.add(K.taper([[0, 0.02, -0.1], [0, 0.0, -0.15], [0, -0.03, -0.19]], 0.017, 0.006, coat, 8, 6));
  q.g.scale.setScalar(1.15);
  return q.g;
}

// swarmling: giant rat, its back daubed red
export function rat(phase = 0) {
  const coat = K.fur(0x4e4238, { c2: 0x2e2620 });
  const q = K.quadruped({
    phase, length: 0.15, height: 0.05, girth: 0.042, legR: 0.009, bodyMat: coat,
    neck: [0.0, 0.0],
    head: (hd) => {
      const sk = K.cyl(0.004, 0.026, 0.06, coat, 10); sk.rotation.x = Math.PI / 2; sk.position.set(0, 0, 0.02); hd.add(sk);
      for (const s of [-1, 1]) hd.add(K.sphere(0.011, K.hide(0xb08a78), s * 0.016, 0.02, -0.004, 8));
    },
    tail: false,
  });
  q.body.add(K.box(0.054, 0.022, 0.1, redPaint(), 0.01, 0, 0.016, 0.0));
  q.body.add(K.taper([[0, 0, -0.06], [0, -0.02, -0.12], [0.02, -0.03, -0.17]], 0.007, 0.002, K.hide(0xa07a6a), 10, 5));
  q.g.scale.setScalar(1.1);
  return q.g;
}

// brute: a huge raider in bone armour with a great club
export function brute(phase = 0) {
  const bm = boneMat();
  const h = K.humanoid({ phase, bulk: 1.4, pose: 'carry', mats: raiderMats(), headgear: (hd) => {
    hairFeathers(3, 0.06)(hd);
    // a bone brow band
    hd.add(K.cyl(0.042, 0.042, 0.014, bm, 12, 0, 0.012, 0));
  } });
  h.g.scale.setScalar(1.22);
  // bone breastplate: rows of bone slats; shoulder bones
  for (let i = 0; i < 4; i++) h.body.add(K.box(0.15, 0.018, 0.012, bm, 0.005, 0, 0.0 + i * 0.026, 0.056));
  for (const s of [-1, 1]) { const sh = K.sphere(0.04, bm, s * 0.1, 0.115, 0, 10); sh.scale.set(1, 0.6, 1); h.body.add(sh); }
  h.body.add(K.box(0.16, 0.05, 0.03, K.fur(0x4a3a2a), 0.012, 0, 0.1, -0.05));
  const c = club(0.27, 0.055, woodMat(0x5e4228), flint(), ropeMat()); c.position.set(0, -0.01, 0.02); c.rotation.set(1.0, 0, -0.2); h.handR.add(c);
  return h.g;
}

// shield: a raider behind a tall hide shield on a wooden frame, a spear in the other hand
export function shieldRaider(phase = 0) {
  const h = K.humanoid({ phase, pose: 'shield', mats: raiderMats(), headgear: hairFeathers(2) });
  const s = K.group(); s.position.set(0.04, -0.02, 0.07); s.rotation.x = 1.25; h.handL.add(s);
  const frame = woodMat(0x6a4a2c);
  const hideS = K.hide(TEAM, { c2: 0x7a160f, spec: 0.3, side: THREE.DoubleSide });
  const shp = K.lathe([[0, 0], [0.11, 0.004], [0.12, 0.014], [0, 0.018]], hideS, 18); shp.scale.set(1, 1, 1.7); shp.rotation.x = -Math.PI / 2; shp.position.set(0, -0.12, -0.008); s.add(shp);
  // a pale wicker rim round the red hide: separates the shield from the red body at phone size
  const rim = K.torus(0.118, 0.013, K.thatch(0xa88c5a, { axis: 'y', scale: 0.5 }), 22); rim.scale.set(1, 1, 1.7); rim.rotation.x = -Math.PI / 2; rim.position.set(0, -0.12, 0.002); s.add(rim);
  s.add(K.tube([[-0.1, -0.12, 0.014], [0, -0.13, 0.018], [0.1, -0.12, 0.014]], 0.007, frame, 8, 5));
  s.add(K.rod([0, 0.07, 0.014], [0, -0.32, 0.014], 0.008, frame));
  s.add(K.box(0.2, 0.024, 0.006, K.hide(0x5a120c), 0.003, 0, -0.04, 0.016));
  s.add(K.box(0.2, 0.024, 0.006, K.hide(0x5a120c), 0.003, 0, -0.2, 0.016));
  const sp = spear(0.32, woodMat(0x7a5a3a), flint()); sp.rotation.x = 1.1; h.handR.add(sp);
  return h.g;
}

// splitter: a log litter carried by four raiders with three more crowded on it
export function litter(phase = 0) {
  const g = K.group();
  const wood = woodMat(0x6a4a2c), mats = raiderMats();
  // bearers: two in front, two behind, in step
  for (const [x, z, p] of [[-0.12, 0.2, 0], [0.12, 0.2, 0.5], [-0.12, -0.2, 0.5], [0.12, -0.2, 0]]) {
    const h = K.humanoid({ phase: (phase + p) % 1, pose: 'carry', mats, headgear: hairFeathers(1) });
    h.armL.rotation.set(-2.9, 0, 0.1); h.armR.rotation.set(-2.9, 0, -0.1);
    h.g.position.set(x, 0, z); g.add(h.g);
  }
  // poles on the bearers' shoulders and the platform
  const bob = Math.abs(Math.cos(phase * Math.PI * 2)) * 0.006;
  for (const x of [-0.12, 0.12]) { const p = K.barrel(0.012, 0.6, wood, 8); p.position.set(x, 0.38 + bob, -0.3); g.add(p); }
  const deck = K.group(); deck.position.y = 0.39 + bob; g.add(deck);
  for (let i = 0; i < 6; i++) { const l = K.barrel(0.02, 0.27, wood, 8); l.rotation.y = Math.PI / 2; l.position.set(-0.135, 0.02, -0.12 + i * 0.048); deck.add(l); }
  deck.add(K.box(0.26, 0.012, 0.26, K.hide(TEAM_DARK, { side: THREE.FrontSide }), 0.004, 0, 0.035, 0.0));
  // riders squatting on the deck, spears up
  for (const [x, z, yaw] of [[-0.06, -0.06, 0.4], [0.07, -0.04, -0.3], [0.0, 0.08, 0]]) {
    const r = K.humanoid({ phase: 0.25, stride: 0, pose: 'raise', mats, headgear: hairFeathers(2) });
    r.legs.forEach((leg) => { leg.rotation.x = -1.4; });
    r.g.position.set(x, -0.08 + 0.04, z); r.g.rotation.y = yaw; deck.add(r.g);
    const sp = spear(0.3, woodMat(0x7a5a3a), flint()); sp.rotation.x = 0.2; r.handR.add(sp);
  }
  g.scale.setScalar(0.86);
  return g;
}

// healer: a shaman in a red hide cloak, a tall red feathered headdress, a smoking staff
export function shaman(phase = 0) {
  const red = redHide(), bm = boneMat();
  const h = K.humanoid({
    phase, pose: 'raise', mats: raiderMats({ top: K.hide(0x8a6a48, { side: THREE.FrontSide }), bottom: K.hide(0x6a5038, { side: THREE.FrontSide }) }),
    headgear: (hd) => {
      hd.add(K.cyl(0.04, 0.042, 0.02, bm, 12, 0, 0.012, 0));
      const fan = featherFan(7, 0.09, [redPaint(), K.paint(TEAM_DARK, { panels: 0, rough: 0.8 })], 2.2, -0.15); fan.position.set(0, 0.02, -0.01); hd.add(fan);
    },
  });
  // long red cloak over the back and shoulders
  const cloak = K.lathe([[0.075, -0.17], [0.07, -0.08], [0.06, 0.04], [0.05, 0.12], [0.03, 0.14]], red, 12, ); cloak.scale.set(1, 1, 0.8); h.body.add(cloak);
  h.body.add(K.at(K.torus(0.05, 0.008, bm, 14), 0, 0.12, 0.01));
  // staff with a smouldering bundle at the top
  const st = K.group(); st.rotation.x = 0.3; h.handR.add(st);
  st.add(K.cyl(0.009, 0.01, 0.34, woodMat(0x5a4028), 6, 0, -0.24, 0));
  st.add(K.at(K.sphere(0.024, K.thatch(0x6e5a32), 0, 0.11, 0, 10), 0, 0.11, 0));
  st.add(K.sphere(0.014, K.glow(0xff8a3a, 2.2), 0, 0.125, 0.01, 8));
  // a pale plume of smoke rising from the bundle (the shaman's mark at phone size)
  const smoke = K.surface('plain', 0x948f86, { rough: 1, grime: 0, edge: 0 });
  for (let i = 0; i < 3; i++) { const sm = K.sphere(0.016 + i * 0.005, smoke, 0.008 * i, 0.15 + i * 0.032, -0.01 * i, 10); st.add(sm); }
  return h.g;
}

// champion: a chieftain riding a woolly rhinoceros
export function rhinoRider(phase = 0) {
  const g = K.group();
  const coat = K.fur(0x6a5038, { c2: 0x3e2c1e }), horn = K.bone(0xb8a888);
  const q = K.quadruped({
    phase, length: 0.58, height: 0.21, girth: 0.13, legR: 0.036, bodyMat: coat,
    neck: [0.01, 0.0],
    head: (hd) => {
      const sk = K.sphere(1, coat, 0, -0.02, 0.07, 14); sk.scale.set(0.08, 0.08, 0.13); hd.add(sk);
      hd.add(K.taper([[0, 0.01, 0.17], [0, 0.1, 0.22], [0, 0.2, 0.19]], 0.04, 0.005, horn, 12, 8));
      hd.add(K.taper([[0, 0.04, 0.07], [0, 0.08, 0.08]], 0.02, 0.003, horn, 8, 6));
      hd.add(K.box(0.07, 0.012, 0.05, redPaint(), 0.004, 0, 0.045, 0.04));
      for (const s of [-1, 1]) hd.add(K.cyl(0.0, 0.016, 0.03, coat, 6, s * 0.04, 0.05, -0.0));
    },
  });
  // shaggy hump and a red hide blanket with a bone fringe
  const hump = K.sphere(1, coat, 0, 0.06, 0.08, 14); hump.scale.set(0.1, 0.08, 0.14); q.body.add(hump);
  q.body.add(K.box(0.27, 0.04, 0.24, redHide(), 0.02, 0, 0.09, -0.04));
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) q.body.add(K.box(0.008, 0.035, 0.012, boneMat(), 0.003, s * 0.137, 0.06, -0.15 + i * 0.037));
  g.add(q.g);
  // the chieftain
  const h = K.humanoid({ phase: 0.25, stride: 0, pose: 'raise', bulk: 1.15, mats: raiderMats(), headgear: (hd) => {
    hd.add(K.cyl(0.042, 0.042, 0.016, boneMat(), 12, 0, 0.01, 0));
    const fan = featherFan(5, 0.08, [redPaint()], 1.8, -0.3); fan.position.set(0, 0.02, -0.01); hd.add(fan);
  } });
  h.legs.forEach((leg) => { leg.rotation.set(-1.3, 0, 0); });
  h.legs[0].rotation.z = -0.5; h.legs[1].rotation.z = 0.5;
  h.body.add(K.box(0.15, 0.05, 0.1, K.fur(0x3a2c20), 0.02, 0, 0.1, -0.01));
  h.g.position.set(0, 0.2, -0.05); g.add(h.g);
  const sp = spear(0.4, woodMat(0x7a5a3a), flint(), 0.35); sp.rotation.x = 0.5; h.handR.add(sp);
  g.scale.setScalar(1.12);
  return g;
}

// boss: a war mammoth with red war paint, a red blanket and a rider on its neck
export function mammoth(phase = 0) {
  const g = K.group();
  const coat = K.fur(0x5e4430, { c2: 0x34241a }), ivory = K.bone(0xe2d6b8);
  const q = K.quadruped({
    phase, length: 0.95, height: 0.5, girth: 0.27, legR: 0.075, bodyMat: coat,
    neck: [0.08, -0.02],
    head: (hd) => {
      const sk = K.sphere(1, coat, 0, 0.04, 0.08, 18); sk.scale.set(0.15, 0.17, 0.15); hd.add(sk);
      const dome = K.sphere(1, coat, 0, 0.16, 0.04, 14); dome.scale.set(0.11, 0.1, 0.1); hd.add(dome);
      // trunk hanging down and curling forward
      hd.add(K.taper([[0, 0.0, 0.18], [0, -0.14, 0.24], [0, -0.3, 0.24], [0, -0.38, 0.3]], 0.055, 0.02, coat, 20, 10));
      // long curved tusks
      for (const s of [-1, 1]) hd.add(K.taper([[s * 0.07, -0.04, 0.17], [s * 0.12, -0.2, 0.3], [s * 0.1, -0.2, 0.48], [s * 0.02, -0.06, 0.55]], 0.03, 0.008, ivory, 22, 10));
      // war paint across the brow, ears
      const wp = K.sphere(1, redPaint(), 0, 0.1, 0.13, 14); wp.scale.set(0.12, 0.05, 0.08); hd.add(wp);
      for (const s of [-1, 1]) { const e = K.sphere(1, coat, s * 0.13, 0.04, 0.02, 10); e.scale.set(0.03, 0.07, 0.06); hd.add(e); }
    },
  });
  // hump over the shoulders
  const hump = K.sphere(1, coat, 0, 0.18, 0.2, 18); hump.scale.set(0.22, 0.16, 0.26); q.body.add(hump);
  // red blanket with bone fringe, red stripes of war paint on the flanks
  const bl = K.lathe([[0.3, -0.08], [0.295, 0.04], [0.26, 0.12], [0.18, 0.19], [0, 0.22]], redHide(), 20); bl.scale.set(1, 1, 1.05); bl.position.set(0, 0.03, -0.14); q.body.add(bl);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) q.body.add(K.box(0.01, 0.06, 0.02, boneMat(), 0.004, s * 0.3, -0.08, -0.42 + i * 0.07));
  for (const z of [0.3, 0.4]) for (const s of [-1, 1]) { const st = K.box(0.012, 0.2, 0.045, redPaint(), 0.005, s * 0.262, -0.2, z); st.rotation.z = s * 0.3; q.body.add(st); }
  g.add(q.g);
  // the rider on the neck, with a long spear and a red feather crest
  const h = K.humanoid({ phase: 0.25, stride: 0, pose: 'raise', bulk: 1.1, mats: raiderMats(), headgear: (hd) => {
    const fan = featherFan(5, 0.08, [redPaint()], 1.8, -0.3); fan.position.set(0, 0.02, -0.01); hd.add(fan);
  } });
  h.legs.forEach((leg) => { leg.rotation.set(-1.3, 0, 0); });
  h.legs[0].rotation.z = -0.6; h.legs[1].rotation.z = 0.6;
  h.g.position.set(0, 0.79, 0.2); h.g.scale.setScalar(1.3); g.add(h.g);
  const sp = spear(0.5, woodMat(0x7a5a3a), flint(), 0.4); sp.rotation.x = 0.4; h.handR.add(sp);
  g.scale.setScalar(1.12);
  return g;
}

export const UNITS = {
  mite: { name: 'Club Raider', build: clubber, frames: 4, stride: 0.4, size: 0.27 },
  runner: { name: 'War Wolf', build: wolf, frames: 4, stride: 0.5, size: 0.24 },
  swarmling: { name: 'Giant Rat', build: rat, frames: 4, stride: 0.3, size: 0.16 },
  brute: { name: 'Bone Brute', build: brute, frames: 4, stride: 0.44, size: 0.34 },
  shield: { name: 'Hide Shield Raider', build: shieldRaider, frames: 4, stride: 0.4, size: 0.3 },
  splitter: { name: 'War Litter', build: litter, frames: 4, stride: 0.4, size: 0.42 },
  healer: { name: 'Shaman', build: shaman, frames: 4, stride: 0.4, size: 0.3 },
  champion: { name: 'Rhino Chieftain', build: rhinoRider, frames: 4, stride: 0.7, size: 0.55, quality: 1, ss: 3 },
};
export const BOSS = { name: 'War Mammoth', build: mammoth, frames: 4, stride: 1.1, size: 1.0 };
