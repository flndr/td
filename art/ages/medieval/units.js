// Medieval swarm: seven ordinary kinds, the champion (Mounted Knight) and the boss (Siege Tower).
// Builders take a walk phase in [0, 1) and return a Group with its nose to +Z. All red team: red
// tunics, red shields, red banners; skin, wood, iron and steel stay natural.
import * as K from '../../kit/index.js';
import * as L from './lib.js';
const { THREE, TEAM, TEAM_DARK, TEAM_LIGHT } = K;

const tunic = () => K.cloth(TEAM, { grime: 0.2, side: THREE.FrontSide, edge: 0.5 });
const hose = () => K.cloth(TEAM_DARK, { grime: 0.25, side: THREE.FrontSide });
const redPaint = () => K.paint(TEAM, { panels: 0, rough: 0.6, spec: 0.3 });
const redDark = () => K.paint(TEAM_DARK, { panels: 0, rough: 0.65, spec: 0.3 });
const steelM = () => K.steel(0x7d8288, { rough: 0.35 });
const ironHat = () => K.steel(0x5a5e63, { rough: 0.45 });
const boots = () => K.surface('plain', 0x3a2a1c, { rough: 0.8, grime: 0.3 });
const shaft = () => L.oak(0x7a5a38, 'y');

/** Kettle hat: iron dome with a broad brim. */
const kettle = (mat) => (head) => {
  const d = K.dome(0.042, mat, 14, 0.5); d.position.y = 0.006; head.add(d);
  head.add(K.cyl(0.064, 0.064, 0.008, mat, 18, 0, 0.002, 0));
};
/** Great helm: flat-topped iron pot over the whole head, a dark eye slit. */
const greatHelm = (mat) => (head) => {
  head.add(K.cyl(0.044, 0.046, 0.08, mat, 14, 0, -0.04, 0));
  head.add(K.cyl(0.03, 0.044, 0.014, mat, 14, 0, 0.04, 0));
  head.add(K.box(0.06, 0.008, 0.012, K.surface('plain', 0x0e0e0e, { grime: 0 }), 0.002, 0, 0.0, 0.04));
};

/** Spear held upright in the right hand (carry pose), point up and slightly forward. */
function spear(hand, len = 0.5) {
  const s = K.group(); s.rotation.set(0.95, 0, 0.35); hand.add(s);
  s.add(K.cyl(0.009, 0.009, len, shaft(), 6, 0, -len * 0.3, 0));
  s.add(K.cyl(0.0, 0.02, 0.075, steelM(), 4, 0, len * 0.7, 0));
  return s;
}

// mite: footman with a spear, kettle hat and a small red shield on the left arm
export function footman(phase = 0) {
  const h = K.humanoid({ phase, pose: 'carry', headgear: kettle(ironHat()), mats: { top: tunic(), bottom: hose(), boots: boots(), gear: K.hide(0x5a4028) } });
  spear(h.handR, 0.54);
  const sh = L.heater(0.085, 0.1, redPaint(), K.paint(0xd8d0bc, { panels: 0 }), 0.012);
  sh.position.set(-0.012, 0.0, 0.03); sh.rotation.set(0.95, -0.2, 0.3); h.handL.add(sh);
  return h.g;
}

/** Riding pose: legs astride and forward. */
function astride(h, spread = 0.5) {
  h.legs.forEach((leg, i) => { leg.rotation.set(-1.15, 0, (i ? -1 : 1) * spread); });
}

/** Horse on the quadruped rig: long neck and head, mane, tail. o: { length, height, girth, coat, mane } */
function horse(phase, o = {}) {
  const coat = o.coat ?? K.hide(0x6a4630, { c2: 0x4a3020, side: THREE.FrontSide }), mane = o.mane ?? K.fur(0x2a1e16);
  const Lh = o.length ?? 0.3, Hh = o.height ?? 0.2, R = o.girth ?? 0.065;
  const q = K.quadruped({
    phase, length: Lh, height: Hh, girth: R, legR: R * 0.24, bodyMat: coat, legMat: coat, footMat: K.surface('plain', 0x1e1a16, { rough: 0.8 }),
    neck: [R * 0.6, -R * 0.1],
    head: (hd) => {
      hd.add(K.taper([[0, 0, 0], [0, R * 1.3, R * 0.9], [0, R * 1.9, R * 1.3]], R * 0.55, R * 0.4, coat, 8, 8)); // neck
      const sk = K.box(R * 0.62, R * 0.62, R * 1.6, coat, R * 0.2, 0, R * 1.6, R * 1.9); sk.rotation.x = 0.7; hd.add(sk); // head
      hd.add(K.box(R * 0.22, R * 0.5, R * 1.5, mane, 0.004, 0, R * 1.15, R * 0.35)); // mane
      for (const s of [-1, 1]) hd.add(K.cyl(0, R * 0.12, R * 0.4, coat, 5, s * R * 0.2, R * 2.15, R * 1.35));
      if (o.headDress) o.headDress(hd, R);
    },
    tail: false,
  });
  q.body.add(K.taper([[0, R * 0.4, -Lh / 2], [0, -R * 0.2, -Lh / 2 - R * 0.6], [0, -R * 1.2, -Lh / 2 - R * 0.7]], R * 0.22, R * 0.12, mane, 8, 6));
  return q;
}

// runner: light horseman, red tunic and saddle cloth, a javelin
export function horseman(phase = 0) {
  const g = K.group();
  const q = horse(phase, { length: 0.3, height: 0.19, girth: 0.062 });
  g.add(q.g);
  q.body.add(K.box(0.15, 0.06, 0.15, tunic(), 0.02, 0, 0.03, 0.0)); // saddle cloth
  q.body.add(K.box(0.154, 0.016, 0.154, K.cloth(0xd8d0bc, { grime: 0.2 }), 0.004, 0, 0.03, 0.0));
  const h = K.humanoid({ phase: 0.25, pose: 'swing', stride: 0, headgear: 'cap', mats: { top: tunic(), bottom: hose(), boots: boots(), cap: K.cloth(TEAM_DARK), gear: K.hide(0x5a4028) } });
  astride(h, 0.45);
  h.armR.rotation.set(-2.3, 0, -0.2); h.armL.rotation.set(-0.9, 0, 0.2);
  h.g.position.set(0, q.body.position.y - 0.065, -0.01);
  g.add(h.g);
  const jv = K.group(); jv.rotation.set(2.3 - 1.6, 0, 0); h.handR.add(jv);
  jv.add(K.cyl(0.007, 0.007, 0.32, shaft(), 6, 0, -0.12, 0));
  jv.add(K.cyl(0.0, 0.013, 0.05, steelM(), 4, 0, 0.2, 0));
  return g;
}

// swarmling: war dog in a red quilted coat with a spiked collar
export function warDog(phase = 0) {
  const fur = K.fur(0x4a3626), coat = K.cloth(TEAM, { grime: 0.2, side: THREE.FrontSide });
  const q = K.quadruped({
    phase, length: 0.18, height: 0.085, girth: 0.046, legR: 0.012, bodyMat: fur, neck: [0.03, 0.005],
    head: (hd) => {
      const sk = K.sphere(1, fur, 0, 0.01, 0.015, 12); sk.scale.set(0.032, 0.03, 0.036); hd.add(sk);
      hd.add(K.box(0.03, 0.026, 0.036, fur, 0.009, 0, -0.008, 0.045));
      hd.add(K.box(0.014, 0.01, 0.01, K.surface('plain', 0x111111), 0.003, 0, 0.006, 0.064));
      for (const s of [-1, 1]) { const e = K.box(0.016, 0.02, 0.008, fur, 0.003, s * 0.022, 0.018, -0.004); e.rotation.z = s * 0.5; hd.add(e); }
      hd.add(K.at(K.torus(0.032, 0.007, ironHat(), 12), 0, -0.012, -0.012));
    },
  });
  q.body.add(K.box(0.1, 0.05, 0.13, coat, 0.018, 0, 0.0, -0.005));
  q.body.add(K.box(0.104, 0.052, 0.02, K.cloth(0xd8d0bc, { grime: 0.2 }), 0.003, 0, 0.0, 0.03));
  q.g.scale.setScalar(1.15);
  return q.g;
}

// brute: man-at-arms in plate with a red tabard and a great axe on his shoulder
export function manAtArms(phase = 0) {
  const pl = steelM();
  const bascinet = (head) => {
    const d = K.lathe([[0.046, -0.03], [0.047, 0.0], [0.04, 0.03], [0.02, 0.055], [0, 0.065]], pl, 14); head.add(d);
    head.add(K.box(0.05, 0.03, 0.03, pl, 0.008, 0, -0.03, 0.03)); // visor
  };
  const h = K.humanoid({ phase, bulk: 1.3, pose: 'carry', headgear: bascinet, mats: { top: tunic(), bottom: pl, boots: pl, arms: tunic(), gear: K.hide(0x3a2a1c) } });
  h.g.scale.setScalar(1.12);
  for (const s of [-1, 1]) h.body.add(K.at(K.sphere(0.042, pl), s * 0.095, 0.115, 0)); // pauldrons
  h.body.add(K.box(0.13, 0.02, 0.09, K.cloth(0xd8d0bc, { grime: 0.2 }), 0.004, 0, 0.07, 0.0)); // tabard band
  // great axe: haft from the right hand up over the shoulder
  const ax = K.group(); ax.rotation.set(0.6, 0, 0.5); h.handR.add(ax);
  ax.add(K.cyl(0.011, 0.011, 0.4, shaft(), 6, 0, -0.1, 0));
  const blade = K.profile([[-0.01, 0.0], [0.07, -0.03], [0.09, 0.05], [0.07, 0.13], [-0.01, 0.1]], 0.012, steelM(), 0.003);
  blade.position.set(0, 0.2, 0); blade.rotation.y = Math.PI / 2; ax.add(blade);
  return h.g;
}

// shield: soldier walking behind a tall red pavise with a pale stripe
export function paviseBearer(phase = 0) {
  const h = K.humanoid({ phase, pose: 'shield', headgear: kettle(ironHat()), mats: { top: tunic(), bottom: hose(), boots: boots(), gear: K.hide(0x5a4028) } });
  const pv = K.group(); pv.position.set(0, 0.02, 0.085); h.g.add(pv);
  const face = K.box(0.2, 0.3, 0.022, K.paint(TEAM, { panels: 0, rough: 0.65, spec: 0.3 }), 0.008, 0, 0, 0); pv.add(face);
  pv.add(K.box(0.05, 0.302, 0.03, K.paint(0xd8d0bc, { panels: 0, rough: 0.6 }), 0.006, 0, 0, 0.002)); // pale stripe / ridge
  pv.add(K.box(0.206, 0.02, 0.028, L.oak(L.OAK_D, 'x'), 0.004, 0, 0.29, 0));
  pv.add(K.box(0.206, 0.02, 0.028, L.oak(L.OAK_D, 'x'), 0.004, 0, 0.0, 0));
  pv.rotation.x = -0.08;
  return h.g;
}

// splitter: covered handcart packed with soldiers, hauled by one in the shafts
export function handcart(phase = 0) {
  const g = K.group();
  const bed = L.plank(0x6a4c30, 'z'), oakD = L.oak(L.OAK_D, 'z'), iron = L.ironM();
  for (const s of [-1, 1]) { const w = K.spokedWheel(0.1, 0.03, L.oak(0x4a3420), L.oak(0x5a4028), 8); w.position.set(s * 0.15, 0.1, -0.08); g.add(w); }
  g.add(K.rod([-0.16, 0.1, -0.08], [0.16, 0.1, -0.08], 0.012, iron));
  g.add(K.box(0.27, 0.035, 0.36, bed, 0.008, 0, 0.12, -0.08));
  for (const s of [-1, 1]) g.add(K.box(0.02, 0.08, 0.36, bed, 0.005, s * 0.125, 0.155, -0.08));
  g.add(K.box(0.27, 0.08, 0.02, bed, 0.005, 0, 0.155, 0.09));
  // red canvas hood over the back half
  const cv = new THREE.CylinderGeometry(0.14, 0.14, 0.2, 16, 1, false, Math.PI / 2, Math.PI); cv.rotateX(Math.PI / 2);
  const hood = new THREE.Mesh(cv, K.cloth(TEAM_DARK, { grime: 0.25 })); hood.position.set(0, 0.19, -0.16); g.add(hood);
  const hend = new THREE.Mesh(new THREE.CircleGeometry(0.14, 16, 0, Math.PI), K.cloth(0x6e140e)); hend.position.set(0, 0.19, -0.26); hend.rotation.y = Math.PI; g.add(hend);
  // four soldiers packed in the front of the bed: heads, kettle hats, spear points
  const hat = ironHat(), skin = K.surface('plain', K.SKIN, { rough: 0.7 });
  [[-0.06, 0.03], [0.06, 0.02], [-0.06, -0.06], [0.06, -0.07]].forEach(([x, z], i) => {
    g.add(K.box(0.07, 0.07, 0.06, tunic(), 0.014, x, 0.15, z));
    g.add(K.at(K.sphere(0.03, skin), x, 0.25, z));
    const hm = K.dome(0.036, hat, 12, 0.5); hm.position.set(x, 0.258, z); g.add(hm);
    g.add(K.cyl(0.054, 0.054, 0.006, hat, 14, x, 0.256, z));
    g.add(K.cyl(0.006, 0.006, 0.3, shaft(), 5, x + 0.03, 0.15, z - 0.01 - i * 0.005));
    g.add(K.cyl(0, 0.012, 0.04, steelM(), 4, x + 0.03, 0.45, z - 0.01 - i * 0.005));
  });
  // shafts and the hauler
  for (const s of [-1, 1]) g.add(K.rod([s * 0.1, 0.13, 0.08], [s * 0.1, 0.16, 0.34], 0.011, oakD));
  const h = K.humanoid({ phase, pose: 'swing', headgear: kettle(hat), mats: { top: tunic(), bottom: hose(), boots: boots(), gear: K.hide(0x5a4028) } });
  h.armL.rotation.set(-0.5, 0, 0.35); h.armR.rotation.set(-0.5, 0, -0.35);
  h.g.position.set(0, 0, 0.29); h.body.rotation.x = 0.3; g.add(h.g);
  return g;
}

// healer: standard bearer with a tall red banner (pale bands, no emblem)
export function standardBearer(phase = 0) {
  const h = K.humanoid({ phase, pose: 'raise', headgear: 'hood', mats: { top: tunic(), bottom: hose(), boots: boots(), hood: K.cloth(0xd8d0bc, { grime: 0.2 }), gear: K.hide(0x5a4028) } });
  const st = K.group(); st.rotation.set(2.6, 0, 0.15); h.handR.add(st);
  st.add(K.cyl(0.008, 0.008, 0.62, shaft(), 6, 0, -0.42, 0));
  st.add(K.at(K.sphere(0.016, K.gold()), 0, 0.21, 0));
  st.add(K.box(0.2, 0.014, 0.014, shaft(), 0.003, 0.0, 0.17, 0));
  const bn = L.banner(K.cloth(TEAM, { grime: 0.15 }), 0.18, 0.24, K.cloth(0xe2dccb, { grime: 0.15 })); bn.position.set(0, 0.17, 0.008); st.add(bn);
  const bn2 = L.banner(K.cloth(TEAM, { grime: 0.15 }), 0.18, 0.24, K.cloth(0xe2dccb, { grime: 0.15 })); bn2.position.set(0, 0.17, -0.008); bn2.rotation.y = Math.PI; st.add(bn2);
  return h.g;
}

// champion: mounted knight in full plate on a barded horse with a red caparison, couched lance
export function mountedKnight(phase = 0) {
  const g = K.group();
  const pl = steelM(), red = K.cloth(TEAM, { grime: 0.2 }), pale = K.cloth(0xe2dccb, { grime: 0.15 });
  const q = horse(phase, {
    length: 0.42, height: 0.27, girth: 0.09, coat: K.hide(0xa8a298, { c2: 0x7a756c, side: THREE.FrontSide }), mane: K.fur(0xd8d2c4),
    headDress: (hd, R) => { const c = K.box(R * 0.66, R * 0.2, R * 1.2, pl, R * 0.08, 0, R * 1.95, R * 1.6); c.rotation.x = 0.7; hd.add(c); },
  });
  g.add(q.g);
  // caparison: cloth draped over the body down to the knees, with a pale hem band
  for (const sx of [-1, 1]) {
    const sk = K.box(0.02, 0.11, 0.36, red, 0.008, sx * 0.1, -0.08, 0.0); sk.rotation.z = sx * 0.12; q.body.add(sk);
    const hm = K.box(0.024, 0.024, 0.364, pale, 0.006, sx * 0.108, -0.08, 0.0); hm.rotation.z = sx * 0.12; q.body.add(hm);
  }
  q.body.add(K.box(0.17, 0.03, 0.14, red, 0.01, 0, 0.07, -0.16)); // crupper cloth
  q.body.add(K.box(0.12, 0.05, 0.1, K.hide(0x4a3020), 0.015, 0, 0.075, -0.03)); // saddle
  const h = K.humanoid({ phase: 0.25, pose: 'carry', stride: 0, bulk: 1.15, headgear: greatHelm(pl), mats: { top: red, bottom: pl, boots: pl, arms: pl, gear: K.hide(0x3a2a1c) } });
  astride(h, 0.6);
  h.g.scale.setScalar(1.25);
  h.g.position.set(0, q.body.position.y + 0.07 - 0.15 * 1.25, -0.03);
  g.add(h.g);
  for (const s of [-1, 1]) h.body.add(K.at(K.sphere(0.04, pl), s * 0.085, 0.115, 0));
  h.head.add(K.taper([[0, 0.05, 0], [0, 0.1, -0.03], [0, 0.11, -0.08]], 0.012, 0.004, red, 6, 5)); // crest plume
  // shield on the left arm, lance couched under the right
  const sh = L.heater(0.12, 0.15, K.paint(TEAM, { panels: 0, rough: 0.6, spec: 0.3 }), K.paint(0xd8d0bc, { panels: 0 }), 0.014);
  h.armL.rotation.set(-0.7, 0, 0.35); sh.position.set(-0.03, -0.05, 0.03); sh.rotation.set(0.7, -0.5, 0); h.armL.add(sh);
  const ln = K.group(); ln.position.set(0.06, 0.16 * 1.25 + h.g.position.y, 0.0); g.add(ln);
  ln.add(K.taper([[0, 0, -0.12], [0, 0.02, 0.2], [0, 0.07, 0.6]], 0.016, 0.006, K.wood(0x8a6a44, { axis: 'z' }), 8, 8));
  { const vp = K.cyl(0.012, 0.032, 0.05, pl, 10); vp.rotation.x = Math.PI / 2; vp.position.z = 0.02; ln.add(vp); } // vamplate
  const pn = K.flag(0.1, 0.05, red, 0.2, 0.01); pn.position.set(0, 0.04, 0.52); pn.rotation.y = Math.PI / 2; ln.add(pn);
  return g;
}

// boss: siege tower, hide-covered (hides dyed red) on a timber frame, four big wheels, crew on top
export function siegeTower() {
  const g = K.group();
  const oakM = L.oak(0x5e4228), oakD = L.oak(L.OAK_D), hideR = K.hide(0xa62018, { c2: 0x6e140e, side: THREE.FrontSide }), hideD = K.hide(TEAM_DARK, { c2: 0x5a100a, side: THREE.FrontSide });
  const iron = L.ironM(), plankM = L.plank(0x6a4c30, 'y');
  // chassis and wheels
  g.add(K.box(0.74, 0.08, 0.86, L.oak(L.OAK_D, 'z'), 0.015, 0, 0.1, 0));
  for (const z of [-0.3, 0.3]) for (const s of [-1, 1]) {
    const w = K.group(); w.position.set(s * 0.4, 0.14, z); g.add(w);
    const disc = K.cyl(0.14, 0.14, 0.06, L.plank(0x5a4028, 'y'), 18); disc.rotation.z = Math.PI / 2; disc.geometry.translate(0, -0.03, 0); w.add(disc);
    const rim = K.torus(0.135, 0.016, iron, 18); rim.rotation.z = Math.PI / 2; w.add(rim);
    const hub = K.cyl(0.04, 0.04, 0.08, iron, 10); hub.rotation.z = Math.PI / 2; hub.geometry.translate(0, -0.04, 0); w.add(hub);
  }
  // the tower: three storeys tapering, hides between timber posts
  const levels = [[0.76, 0.86, 0.18, 0.36], [0.6, 0.7, 0.54, 0.34], [0.44, 0.54, 0.88, 0.3]];
  for (const [w, d, y, h] of levels) {
    g.add(K.box(w, h, d, hideR, 0.02, 0, y, 0));
    // hide seams: darker vertical strips
    for (const fx of [-0.25, 0.25]) g.add(K.box(0.03, h - 0.02, d + 0.006, hideD, 0.004, fx * w, y + 0.01, 0));
    for (const fz of [-0.25, 0.25]) g.add(K.box(w + 0.006, h - 0.02, 0.03, hideD, 0.004, 0, y + 0.01, fz * d));
    // timber corner posts and floor beams
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.add(K.box(0.05, h + 0.02, 0.05, oakM, 0.008, sx * w / 2, y - 0.01, sz * d / 2));
    g.add(K.box(w + 0.05, 0.04, d + 0.05, oakD, 0.01, 0, y + h - 0.02, 0));
  }
  // top fighting platform with a wicker/plank parapet
  const yT = 1.18, wT = 0.48, dT = 0.58;
  for (const s of [-1, 1]) { g.add(K.box(wT, 0.1, 0.03, plankM, 0.006, 0, yT, s * dT / 2)); g.add(K.box(0.03, 0.1, dT, plankM, 0.006, s * wT / 2, yT, 0)); }
  // drawbridge: a big pale plank ramp hinged at the top storey, half lowered toward the front, on chains
  const db = K.group(); db.position.set(0, 0.9, 0.27); db.rotation.x = 0.55; g.add(db);
  db.add(K.box(0.4, 0.03, 0.42, L.plank(0x9a7a4e, 'z', { grime: 0.3 }), 0.008, 0, 0, 0.21));
  for (const z of [0.1, 0.32]) db.add(K.box(0.41, 0.036, 0.024, iron, 0.003, 0, 0, z));
  for (const sx of [-1, 1]) g.add(K.rod([sx * 0.18, 1.2, 0.25], [sx * 0.18, 0.9 - Math.sin(0.55) * 0.4 + 0.03, 0.27 + Math.cos(0.55) * 0.4], 0.008, iron, 4));
  g.add(K.box(0.42, 0.3, 0.02, K.surface('plain', 0x1a1410, { grime: 0 }), 0.004, 0, 0.9, 0.272)); // dark doorway behind
  // crew on top: helmets and red tunics behind the parapet
  const hat = ironHat(), skin = K.surface('plain', K.SKIN, { rough: 0.7 });
  [[-0.14, 0.12], [0.13, 0.15], [0.0, -0.15]].forEach(([x, z]) => {
    g.add(K.box(0.1, 0.12, 0.08, tunic(), 0.02, x, yT, z));
    g.add(K.at(K.sphere(0.034, skin), x, yT + 0.155, z));
    const hm = K.dome(0.042, hat, 12, 0.5); hm.position.set(x, yT + 0.163, z); g.add(hm);
    g.add(K.cyl(0.06, 0.06, 0.007, hat, 14, x, yT + 0.16, z));
  });
  // red banners on poles at the back corners
  for (const [x, z, ph] of [[-0.22, -0.26, 0.1], [0.22, -0.26, 0.5], [0, 0.0, 0.8]]) {
    const H = z === 0 ? 0.62 : 0.46;
    g.add(K.cyl(0.012, 0.014, H, oakD, 6, x, yT, z));
    g.add(K.at(K.sphere(0.018, K.gold()), x, yT + H + 0.01, z));
    const fl = K.flag(0.3, 0.17, K.cloth(TEAM, { grime: 0.12, spec: 0.3 }), ph, 0.03); fl.position.set(x, yT + H - 0.1, z); fl.rotation.y = Math.PI / 2 + 0.3; g.add(fl);
  }
  // X braces on the flanks of the lower storeys
  for (const s of [-1, 1]) for (const [w, d, y, h] of levels.slice(0, 2)) {
    const x = s * (w / 2 + 0.012);
    g.add(K.rod([x, y + 0.02, -d / 2 + 0.03], [x, y + h - 0.03, d / 2 - 0.03], 0.016, oakM, 5));
    g.add(K.rod([x, y + h - 0.03, -d / 2 + 0.03], [x, y + 0.02, d / 2 - 0.03], 0.016, oakM, 5));
  }
  // push beams out of the back and a crew of three shoving
  for (const x of [-0.22, 0.22]) g.add(K.box(0.06, 0.06, 0.36, L.oak(L.OAK_D, 'z'), 0.01, x, 0.16, -0.58));
  g.add(K.box(0.56, 0.05, 0.06, L.oak(L.OAK_D, 'x'), 0.01, 0, 0.17, -0.74));
  [-0.18, 0.0, 0.18].forEach((x, i) => {
    const h = K.humanoid({ phase: i * 0.33, pose: 'aim', headgear: kettle(hat), mats: { top: tunic(), bottom: hose(), boots: boots(), gear: K.hide(0x5a4028) } });
    h.body.rotation.x = 0.55; h.g.scale.setScalar(1.15); h.g.position.set(x, 0, -0.86); g.add(h.g);
  });
  // arrow slits on the flanks
  for (const s of [-1, 1]) for (const y of [0.3, 0.66]) g.add(K.box(0.02, 0.08, 0.02, K.surface('plain', 0x141210, { grime: 0 }), 0.003, s * (y > 0.5 ? 0.305 : 0.385), y, 0.05));
  return g;
}

export const UNITS = {
  mite: { name: 'Footman', build: footman, frames: 4, stride: 0.4, size: 0.27 },
  runner: { name: 'Light Horseman', build: horseman, frames: 4, stride: 0.7, size: 0.3 },
  swarmling: { name: 'War Dog', build: warDog, frames: 4, stride: 0.36, size: 0.2 },
  brute: { name: 'Man-at-Arms', build: manAtArms, frames: 4, stride: 0.42, size: 0.32 },
  shield: { name: 'Pavise Bearer', build: paviseBearer, frames: 4, stride: 0.4, size: 0.3 },
  splitter: { name: 'Soldiers\' Handcart', build: handcart, frames: 4, stride: 0.4, size: 0.4 },
  healer: { name: 'Standard Bearer', build: standardBearer, frames: 4, stride: 0.42, size: 0.3 },
  champion: { name: 'Mounted Knight', build: (p) => K.scale(mountedKnight(p), 1.2), frames: 4, stride: 0.9, size: 0.55, quality: 1, ss: 3 },
};
export const BOSS = { name: 'Siege Tower', build: siegeTower, frames: 1, stride: 1, size: 1.0 };
