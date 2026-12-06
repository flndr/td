// Bronze Age swarm: seven ordinary kinds, the champion (War Chariot) and the boss (War Elephant).
// Builders take a walk phase in [0, 1) and return a Group with its nose to +Z. All red team:
// red tunics, red shields, red plumes; skin, wood, hide and bronze stay natural.
import * as K from '../../kit/index.js';
import { dullBronze, brightBronze, hold, helmetFn } from './lib.js';
const { THREE, TEAM, TEAM_DARK } = K;

const redCloth = () => K.cloth(TEAM, { side: THREE.FrontSide, grime: 0.25 });
const redDark = () => K.cloth(TEAM_DARK, { side: THREE.FrontSide, grime: 0.3 });
const redPaint = () => K.paint(TEAM, { panels: 0, rough: 0.6, spec: 0.3 });
const plume = () => K.cloth(0xd62a1e, { side: THREE.FrontSide, grime: 0.1 });
const shaft = () => K.wood(0x7a5c3a, { axis: 'y' });
const legs = () => K.surface('plain', 0xb08060, { rough: 0.7, grime: 0.2, edge: 0.6, wear: 0 }); // bare legs
const sandal = () => K.surface('plain', 0x3e2c1c, { rough: 0.8 });
const MATS = () => ({ top: redCloth(), bottom: legs(), boots: sandal(), gear: K.hide(0x5a4028, { side: THREE.FrontSide }) });

/** Spear in unit space relative to the hand: from butt to tip, bronze head. */
function spear(len = 0.5, back = 0.18, tilt = 0.25) {
  const g = K.group();
  const a = [0, -back * Math.cos(tilt), -back * Math.sin(tilt)], b = [0, (len - back) * Math.cos(tilt), (len - back) * Math.sin(tilt)];
  g.add(K.rod(a, b, 0.008, shaft(), 6));
  const hd = K.cyl(0.0, 0.016, 0.055, brightBronze(), 6); hd.position.set(...b); hd.rotation.x = tilt; g.add(hd);
  return g;
}
/** Round shield facing out from the left arm. */
function roundShield(r = 0.075) {
  const g = K.group();
  const d = K.lathe([[0, 0.012], [r * 0.7, 0.008], [r, 0], [r, -0.006], [0, -0.002]], redPaint(), 20); d.rotation.z = Math.PI / 2; g.add(d);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.007, 6, 24), dullBronze()); rim.rotation.y = Math.PI / 2; g.add(rim);
  g.add(K.at(K.sphere(0.017, brightBronze()), -0.012, 0, 0));
  return g;
}

// mite: spearman with a small round shield
export function spearman(phase = 0) {
  const h = K.humanoid({ phase, pose: 'shield', pack: false, headgear: helmetFn({ crestMat: plume() }), mats: MATS() });
  h.body.add(K.box(0.124, 0.03, 0.084, redDark(), 0.006, 0, -0.08, 0)); // kilt hem
  const s = roundShield(0.07); s.position.set(-0.03, 0, 0.01); s.rotation.y = -0.9; hold(h.g, h.handL, s);
  hold(h.g, h.handR, spear(0.5, 0.2, 0.35));
  return h.g;
}
// runner: light rider on a pony with javelins
function horse(phase, o = {}) {
  const coat = K.hide(o.color ?? 0x7a5236, { c2: 0x4e3420, side: THREE.FrontSide });
  const mane = K.fur(0x2e2218);
  const q = K.quadruped({
    phase, length: o.length ?? 0.27, height: o.height ?? 0.16, girth: o.girth ?? 0.058, legR: 0.014, bodyMat: coat, neck: [0.04, 0.0],
    head: (hd) => {
      hd.add(K.taper([[0, -0.03, -0.03], [0, 0.03, 0.01], [0, 0.085, 0.04]], 0.034, 0.022, coat, 10, 8)); // neck
      const sk = K.box(0.036, 0.036, 0.085, coat, 0.014, 0, 0.0, 0.0); sk.position.set(0, 0.07, 0.075); sk.rotation.x = 0.95; hd.add(sk);
      hd.add(K.box(0.01, 0.025, 0.08, mane, 0.003, 0, 0.055, 0.0));
      hd.children[hd.children.length - 1].rotation.x = -0.7;
      for (const s of [-1, 1]) hd.add(K.at(K.cyl(0.0, 0.008, 0.022, coat, 5), s * 0.011, 0.095, 0.05));
      if (o.plume) hd.add(K.at(K.sphere(0.014, plume()), 0, 0.11, 0.05));
    },
  });
  q.body.add(K.rod([0, 0.01, -0.13], [0, -0.06, -0.17], 0.012, mane, 6)); // tail
  return q;
}
export function rider(phase = 0) {
  const g = K.group();
  const q = horse(phase, { color: 0x8a6440 });
  g.add(q.g);
  q.body.add(K.box(0.125, 0.016, 0.1, redCloth(), 0.006, 0, 0.05, -0.01)); // saddle cloth
  for (const s of [-1, 1]) q.body.add(K.box(0.008, 0.045, 0.09, redCloth(), 0.002, s * 0.062, 0.012, -0.01));
  const h = K.humanoid({ phase: 0.25, pose: 'raise', stride: 0, headgear: helmetFn({ crestMat: plume() }), mats: MATS() });
  h.g.position.set(0, -0.085, -0.02);
  h.legs.forEach((leg, i) => { leg.rotation.set(-0.7, 0, (i ? 1 : -1) * 0.6); });
  h.armR.rotation.set(-2.3 - Math.sin(phase * Math.PI * 2) * 0.15, 0, -0.2);
  q.body.add(h.g);
  const jv = K.group(); jv.add(K.rod([0, -0.08, -0.08], [0, 0.04, 0.2], 0.006, shaft(), 5)); jv.add(K.at(K.cyl(0, 0.011, 0.04, brightBronze(), 6), 0, 0.04, 0.2)); jv.children[1].rotation.x = 1.15;
  hold(h.g, h.handR, jv);
  for (const dz of [-0.02, 0.02]) h.body.add(K.rod([-0.07, -0.06, -0.04 + dz], [-0.07, 0.12, -0.03 + dz], 0.005, shaft(), 4)); // javelins in the quiver
  h.body.add(K.box(0.03, 0.08, 0.03, K.hide(0x5a3c24, { side: THREE.FrontSide }), 0.006, -0.07, -0.05, -0.04));
  g.scale.setScalar(1.12);
  return g;
}
// swarmling: war hound with a red blanket and a studded collar
export function hound(phase = 0) {
  const coat = K.hide(0x6a5038, { c2: 0x3e2c1e, side: THREE.FrontSide });
  const q = K.quadruped({
    phase, length: 0.17, height: 0.085, girth: 0.044, legR: 0.012, bodyMat: coat, neck: [0.03, 0.01],
    head: (hd) => {
      const sk = K.sphere(1, coat, 0, 0.01, 0.015, 12); sk.scale.set(0.03, 0.027, 0.035); hd.add(sk);
      hd.add(K.box(0.026, 0.022, 0.042, coat, 0.008, 0, -0.004, 0.047));
      hd.add(K.box(0.012, 0.01, 0.01, K.surface('plain', 0x111111), 0.003, 0, 0.008, 0.068));
      for (const s of [-1, 1]) { const e = K.box(0.012, 0.02, 0.014, coat, 0.003, s * 0.017, 0.022, 0.0); e.rotation.z = s * 0.5; hd.add(e); }
      hd.add(K.at(K.torus(0.03, 0.008, redPaint(), 14), 0, -0.01, -0.01));
    },
  });
  q.body.add(K.box(0.075, 0.03, 0.11, redCloth(), 0.012, 0, 0.022, -0.005));
  q.body.add(K.box(0.079, 0.008, 0.112, dullBronze(), 0.002, 0, 0.018, -0.005));
  q.g.scale.setScalar(1.15);
  return q.g;
}
// brute: heavy axeman in a bronze cuirass with a big crescent axe on his shoulder
export function axeman(phase = 0) {
  const bz = dullBronze();
  const h = K.humanoid({ phase, bulk: 1.34, pose: 'carry', pack: false, headgear: helmetFn({ crestMat: plume() }), mats: MATS() });
  h.g.scale.setScalar(1.14);
  h.body.add(K.box(0.166, 0.11, 0.108, bz, 0.024, 0, 0.0, 0.0)); // cuirass
  h.body.add(K.box(0.17, 0.035, 0.11, redDark(), 0.006, 0, -0.03, 0));
  for (const s of [-1, 1]) { const sp = K.sphere(0.036, bz, s * 0.098, 0.12, 0, 12); sp.scale.y = 0.7; h.body.add(sp); }
  for (let i = 0; i < 5; i++) h.body.add(K.box(0.03, 0.05, 0.012, redCloth(), 0.003, -0.06 + i * 0.03, -0.075, 0.056)); // pteruges
  const ax = K.group();
  ax.add(K.rod([0, -0.12, 0.02], [0, 0.2, -0.03], 0.011, shaft(), 6));
  const blade = K.extrude([[0, 0], [0.085, -0.055], [0.1, 0.0], [0.085, 0.055]], 0.014, brightBronze(), 0.003);
  blade.rotation.z = Math.PI / 2; blade.position.set(0.006, 0.17, -0.02); ax.add(blade);
  hold(h.g, h.handR, ax);
  return h.g;
}
// shield: soldier behind a tall tower shield (red hide over a frame, bronze rim), spear point over the top
export function towerShield(phase = 0) {
  const h = K.humanoid({ phase, pose: 'shield', pack: false, headgear: helmetFn({ crestMat: plume() }), mats: MATS() });
  const s = K.group();
  const geo = new THREE.CylinderGeometry(0.2, 0.2, 0.3, 16, 1, true, -0.42, 0.84);
  const m = new THREE.Mesh(geo, K.hide(TEAM, { c2: TEAM_DARK, side: THREE.DoubleSide })); m.position.set(0, 0, -0.17); s.add(m);
  for (const y of [-0.15, 0.15]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.007, 5, 16, 0.84), dullBronze()); r.rotation.set(Math.PI / 2, 0, Math.PI / 2 - 0.42); r.position.set(0, y, -0.17); s.add(r); }
  for (const a of [-0.42, 0.42]) s.add(K.rod([Math.sin(a) * 0.2, -0.15, Math.cos(a) * 0.2 - 0.17], [Math.sin(a) * 0.2, 0.15, Math.cos(a) * 0.2 - 0.17], 0.008, dullBronze(), 5));
  s.add(K.at(K.sphere(0.022, brightBronze()), 0, 0.02, 0.035));
  s.position.set(0.05, 0.02, 0.04);
  hold(h.g, h.handL, s);
  hold(h.g, h.handR, spear(0.48, 0.16, 0.12));
  return h.g;
}
// splitter: an ox cart carrying three warriors (they jump out when it breaks)
function ox(phase) {
  const coat = K.hide(0x6e5a44, { c2: 0x45382a, side: THREE.FrontSide });
  const q = K.quadruped({
    phase, length: 0.27, height: 0.13, girth: 0.07, legR: 0.017, bodyMat: coat, neck: [0.0, 0.0],
    head: (hd) => {
      const sk = K.box(0.06, 0.055, 0.08, coat, 0.02, 0, -0.03, 0.03); hd.add(sk);
      hd.add(K.box(0.045, 0.035, 0.03, K.hide(0x4a3c2e), 0.01, 0, -0.035, 0.075));
      for (const s of [-1, 1]) hd.add(K.taper([[s * 0.028, 0.012, 0.03], [s * 0.06, 0.03, 0.03], [s * 0.065, 0.06, 0.05]], 0.009, 0.003, K.bone(0xd6cbb0), 8, 6));
    },
  });
  return q;
}
export function oxCart(phase = 0) {
  const g = K.group();
  const wd = K.planks(0x6e5638, { axis: 'z', size: 0.05 }), wdD = K.wood(0x4e3c28);
  // the ox in front
  const o = ox(phase); o.g.position.set(0, 0, 0.2); g.add(o.g);
  o.body.add(K.box(0.1, 0.03, 0.08, redCloth(), 0.008, 0, 0.055, -0.02));
  // yoke and pole
  g.add(K.box(0.14, 0.02, 0.025, wdD, 0.005, 0, 0.19, 0.3));
  g.add(K.rod([0, 0.12, -0.08], [0, 0.18, 0.3], 0.01, wdD, 6));
  // the cart: plank box on two solid wheels
  g.add(K.box(0.24, 0.05, 0.26, wd, 0.008, 0, 0.1, -0.16));
  for (const s of [-1, 1]) {
    g.add(K.box(0.014, 0.07, 0.26, K.planks(TEAM, { axis: 'z', size: 0.05, c2: TEAM_DARK, grime: 0.4 }), 0.004, s * 0.12, 0.15, -0.16));
    const wl = K.group();
    const disc = K.cyl(0.075, 0.075, 0.024, K.planks(0x5a4630, { axis: 'y', size: 0.04 }), 16); disc.rotation.z = Math.PI / 2; wl.add(disc);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.073, 0.009, 6, 18), wdD); rim.rotation.y = Math.PI / 2; wl.add(rim);
    const hub = K.cyl(0.02, 0.02, 0.04, dullBronze(), 8); hub.rotation.z = Math.PI / 2; wl.add(hub);
    wl.position.set(s * 0.14, 0.075, -0.16); wl.rotation.x = -phase * Math.PI; g.add(wl);
  }
  g.add(K.box(0.24, 0.07, 0.014, wd, 0.004, 0, 0.15, -0.29));
  // three warriors riding, round red shields hung on the sides
  for (const [x, z, sp] of [[-0.05, -0.08, 0], [0.06, -0.14, 1], [-0.03, -0.23, 2]]) {
    const h = K.humanoid({ phase: 0, pose: sp === 1 ? 'raise' : 'carry', stride: 0, headgear: helmetFn({ crestMat: plume() }), mats: MATS() });
    h.g.position.set(x, 0.0, z); h.g.scale.setScalar(0.95);
    g.add(h.g);
    if (sp !== 2) hold(h.g, h.handR, spear(0.44, 0.2, sp === 1 ? 0.05 : 0.5));
  }
  for (const [s, z] of [[-1, -0.1], [-1, -0.22], [1, -0.16]]) { const sh = roundShield(0.055); sh.position.set(s * 0.13, 0.17, z); if (s > 0) sh.rotation.y = Math.PI; g.add(sh); }
  g.position.z = 0.03;
  const outer = K.group(g);
  return outer;
}
// healer: priest in a long red robe with a red banner on a standard
export function priest(phase = 0) {
  const robe = redCloth();
  const h = K.humanoid({ phase, pose: 'raise', pack: false, stride: 0.3, headgear: (head) => {
    head.add(K.cyl(0.03, 0.04, 0.06, K.cloth(0xa89c80, { side: THREE.FrontSide }), 14, 0, 0.01, 0));
  }, mats: { ...MATS(), bottom: robe } });
  // robe: a cone skirt from the waist
  h.body.add(K.cyl(0.07, 0.1, 0.12, robe, 14, 0, -0.14, 0));
  h.body.add(K.box(0.02, 0.12, 0.084, K.cloth(0xd8d0b8, { side: THREE.FrontSide }), 0.004, 0, -0.06, 0.0)); // sash
  const st = K.group();
  st.add(K.rod([0, -0.32, 0], [0, 0.2, 0], 0.008, shaft(), 6));
  st.add(K.rod([-0.01, 0.17, 0], [0.12, 0.17, 0], 0.006, shaft(), 5));
  const ban = K.box(0.11, 0.13, 0.008, K.cloth(TEAM, { side: THREE.DoubleSide }), 0.003, 0.06, 0.035, 0); st.add(ban);
  st.add(K.box(0.112, 0.016, 0.01, K.cloth(0xd8d0b8), 0.002, 0.06, 0.07, 0));
  st.add(K.at(K.sphere(0.018, brightBronze()), 0, 0.21, 0));
  hold(h.g, h.handR, st);
  return h.g;
}
// champion: two-horse war chariot with a driver and an archer
export function chariot(phase = 0) {
  const g = K.group();
  for (const s of [-1, 1]) { const q = horse(phase + (s > 0 ? 0.1 : 0), { color: s > 0 ? 0x6a4630 : 0x7e5838, plume: true, length: 0.28, height: 0.17 }); q.g.position.set(s * 0.085, 0, 0.18); g.add(q.g); q.body.add(K.box(0.11, 0.016, 0.1, redCloth(), 0.005, 0, 0.052, 0.0)); q.body.add(K.box(0.03, 0.03, 0.03, dullBronze(), 0.006, 0, 0.06, 0.1)); }
  const wd = K.wood(0x5a4630), wdD = K.wood(0x3e2e20);
  g.add(K.rod([0, 0.1, -0.15], [0, 0.17, 0.32], 0.012, wdD, 6)); // pole
  g.add(K.box(0.26, 0.022, 0.03, wdD, 0.006, 0, 0.19, 0.27)); // yoke
  // the car: floor, red-painted front screen with a bronze rail
  g.add(K.box(0.26, 0.03, 0.2, K.planks(0x6a5236, { axis: 'x' }), 0.006, 0, 0.09, -0.2));
  const fr = K.profile([[-0.1, 0], [0.1, 0], [0.1, 0.13], [0.06, 0.16], [-0.1, 0.1]], 0.27, K.hide(TEAM, { c2: TEAM_DARK, side: THREE.FrontSide }), 0.008);
  fr.position.set(0, 0.11, -0.2); g.add(fr);
  g.add(K.at(K.torus(0.12, 0.008, dullBronze(), 16, Math.PI), 0, 0.26, -0.12));
  for (const s of [-1, 1]) {
    const wl = K.spokedWheel(0.11, 0.025, wdD, wd, 6); wl.position.set(s * 0.165, 0.11, -0.22); wl.rotation.x = -phase * Math.PI * 2 / 6; g.add(wl);
    g.add(K.at(K.cyl(0.018, 0.018, 0.03, dullBronze(), 8), s * 0.19, 0.11, -0.22));
    g.children[g.children.length - 1].rotation.z = Math.PI / 2;
  }
  // crew
  const drv = K.humanoid({ phase: 0, pose: 'carry', stride: 0, headgear: helmetFn({ crestMat: plume() }), mats: MATS() });
  drv.g.position.set(-0.05, 0.11, -0.16); drv.armL.rotation.set(-1.2, 0, 0.1); drv.armR.rotation.set(-1.2, 0, -0.1); g.add(drv.g);
  const ar = K.humanoid({ phase: 0, pose: 'aim', stride: 0, headgear: helmetFn({ crestMat: plume(), conical: true }), mats: MATS() });
  ar.g.position.set(0.06, 0.11, -0.25); ar.g.rotation.y = 0.3; g.add(ar.g);
  const bow = K.group();
  bow.add(K.tube([[0, -0.11, -0.01], [0, 0, 0.035], [0, 0.11, -0.01]], 0.009, K.wood(0x4a3420), 12, 6));
  bow.add(K.rod([0, -0.11, -0.01], [0, 0.11, -0.01], 0.003, K.rope(0xd8d0b8), 4));
  hold(ar.g, ar.handL, bow);
  // reins
  for (const s of [-1, 1]) g.add(K.tube([[s * 0.085, 0.25, 0.33], [s * 0.04, 0.27, 0.05], [-0.05, 0.22, -0.1]], 0.003, K.rope(0x4a3424), 8, 4));
  g.scale.setScalar(1.1);
  return g;
}
// boss: the War Elephant with a timber howdah, a red caparison and a mahout
export function elephant(phase = 0) {
  const skinM = K.hide(0x77706a, { c2: 0x56504a, side: THREE.FrontSide, rough: 0.95 });
  const L = 0.86, R = 0.24, Hs = 0.42;
  const q = K.quadruped({
    phase, length: L, height: Hs, girth: R, legR: 0.07, bodyMat: skinM, neck: [0.06, 0.02], tail: false,
    head: (hd) => {
      const sk = K.sphere(0.16, skinM, 0, 0.02, 0.04, 20); sk.scale.set(0.95, 1.0, 0.9); hd.add(sk);
      hd.add(K.at(K.sphere(0.1, skinM, 0, 0.1, 0.07, 14), 0, 0, 0)); // brow
      hd.children[hd.children.length - 1].position.set(0, 0.1, 0.07);
      // big round ear flaps, a little away from the head
      for (const s of [-1, 1]) {
        const ear = K.lathe([[0, -0.006], [0.14, -0.004], [0.155, 0], [0.14, 0.006], [0, 0.008]], K.hide(0x6e6862, { c2: 0x8a6a62, side: THREE.DoubleSide }), 20);
        ear.rotation.set(0, 0, s * Math.PI / 2); ear.rotation.y = s * 0.45; ear.position.set(s * 0.14, 0.0, -0.03); ear.scale.set(1, 1, 1.15);
        hd.add(ear);
      }
      // trunk: thick, curling down and forward
      hd.add(K.taper([[0, -0.03, 0.15], [0, -0.14, 0.22], [0, -0.26, 0.25], [0, -0.34, 0.31], [0, -0.35, 0.37]], 0.055, 0.022, skinM, 24, 10));
      // short tusks
      for (const s of [-1, 1]) {
        hd.add(K.taper([[s * 0.06, -0.07, 0.14], [s * 0.075, -0.16, 0.22], [s * 0.075, -0.17, 0.32], [s * 0.065, -0.12, 0.4]], 0.026, 0.008, K.bone(0xe8dfc8), 12, 8));
        hd.add(K.at(K.cyl(0.02, 0.024, 0.03, brightBronze(), 10), s * 0.074, -0.165, 0.26)); // bronze tusk rings
        hd.children[hd.children.length - 1].rotation.x = Math.PI / 2;
      }
      for (const s of [-1, 1]) hd.add(K.at(K.sphere(0.012, K.surface('plain', 0x1a1612)), s * 0.1, 0.06, 0.13));
      // red forehead cloth with a bronze fringe
      const fc = K.box(0.16, 0.12, 0.02, redCloth(), 0.008, 0, 0.0, 0.16); fc.rotation.x = -0.3; hd.add(fc);
      hd.add(K.at(K.sphere(0.022, brightBronze()), 0, 0.08, 0.175));
    },
  });
  const g = K.group(q.g);
  // legs: thicker columns with pale feet
  q.legs.forEach((leg) => leg.scale.set(1.15, 1, 1.15));
  q.body.add(K.rod([0, 0.05, -L / 2], [0, -0.14, -L / 2 - 0.05], 0.014, skinM));
  // caparison: a big red blanket over the back with dark red border
  const cap = K.lathe([[0.262, -0.1], [0.264, 0.04], [0.235, 0.13], [0.15, 0.215], [0.0, 0.238]], redCloth(), 24);
  cap.scale.set(1, 1, 1.05); cap.position.set(0, 0.0, -0.02); q.body.add(cap);
  const bd = K.cyl(0.268, 0.268, 0.04, redDark(), 24, 0, -0.12, -0.02); bd.scale.set(1, 1, 1.05); q.body.add(bd);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; q.body.add(K.at(K.sphere(0.017, brightBronze()), Math.cos(a) * 0.272, -0.1, -0.02 + Math.sin(a) * 0.272 * 1.05)); }
  // the howdah: a square timber box with red panels and a flat canopy on four posts
  const hw = K.group(); hw.position.set(0, R * 0.95 + 0.0, -0.08); q.body.add(hw);
  const wd = K.wood(0x5a4630), pl = K.planks(0x6e5638, { axis: 'x', size: 0.05 });
  hw.add(K.box(0.34, 0.03, 0.36, pl, 0.008, 0, 0.0, 0));
  for (const [w, d, x, z] of [[0.34, 0.03, 0, 0.165], [0.34, 0.03, 0, -0.165], [0.03, 0.36, 0.155, 0], [0.03, 0.36, -0.155, 0]]) hw.add(K.box(w, 0.1, d, K.planks(TEAM, { axis: 'x', size: 0.05, c2: TEAM_DARK, grime: 0.35 }), 0.006, x, 0.03, z));
  for (const [w, d, x, z] of [[0.36, 0.02, 0, 0.17], [0.36, 0.02, 0, -0.17], [0.02, 0.36, 0.165, 0], [0.02, 0.36, -0.165, 0]]) hw.add(K.box(w, 0.02, d, dullBronze(), 0.004, x, 0.13, z));
  for (const [x, z] of [[-0.16, -0.17], [0.16, -0.17], [-0.16, 0.17], [0.16, 0.17]]) hw.add(K.box(0.025, 0.26, 0.025, wd, 0.005, x, 0.03, z));
  // no roof: the crew stands in the open; round shields hung along both sides, a pennant at the back
  for (const sx of [-1, 1]) for (const z of [-0.09, 0.09]) { const sh = roundShield(0.07); sh.position.set(sx * 0.175, 0.09, z); if (sx > 0) sh.rotation.y = Math.PI; hw.add(sh); }
  hw.add(K.cyl(0.01, 0.012, 0.6, wd, 6, -0.15, 0.03, -0.16));
  { const fl = K.flag(0.2, 0.09, K.cloth(TEAM, { side: THREE.DoubleSide }), 0.3, 0.012); fl.position.set(-0.15, 0.6, -0.16); fl.rotation.y = Math.PI; hw.add(fl); }
  // warriors in the howdah
  for (const [x, z, sp] of [[-0.07, 0.05, 1], [0.08, -0.05, 0]]) {
    const h = K.humanoid({ phase: 0, pose: sp ? 'raise' : 'aim', stride: 0, headgear: helmetFn({ crestMat: plume() }), mats: MATS() });
    h.g.position.set(x, -0.08, z); hw.add(h.g);
    if (sp) hold(h.g, h.handR, spear(0.42, 0.2, 0.25));
  }
  // mahout on the neck
  const m = K.humanoid({ phase: 0, pose: 'carry', stride: 0, headgear: 'band', mats: { ...MATS(), band: redCloth() } });
  m.g.position.set(0, R * 0.8, L / 2 - 0.08); m.legs.forEach((leg, i) => leg.rotation.set(-1.2, 0, (i ? -1 : 1) * 0.5)); q.body.add(m.g);
  g.scale.setScalar(1.2);
  return g;
}

export const UNITS = {
  mite: { name: 'Spearman', build: spearman, frames: 4, stride: 0.4, size: 0.27 },
  runner: { name: 'Javelin Rider', build: rider, frames: 4, stride: 0.6, size: 0.34 },
  swarmling: { name: 'War Hound', build: hound, frames: 4, stride: 0.36, size: 0.2 },
  brute: { name: 'Bronze Axeman', build: axeman, frames: 4, stride: 0.42, size: 0.32 },
  shield: { name: 'Tower Shield', build: towerShield, frames: 4, stride: 0.4, size: 0.3 },
  splitter: { name: 'Ox Cart', build: oxCart, frames: 4, stride: 0.5, size: 0.46 },
  healer: { name: 'Priest', build: priest, frames: 4, stride: 0.4, size: 0.27 },
  champion: { name: 'War Chariot', build: chariot, frames: 4, stride: 0.8, size: 0.55, quality: 0, ss: 3 },
};
export const BOSS = { name: 'War Elephant', build: elephant, frames: 4, stride: 1.0, size: 1.0, quality: 0 };
