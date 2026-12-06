// Modern Age swarm: seven ordinary kinds, the champion (every 10 waves) and the boss (the Tank).
// Builders take a walk phase in [0, 1) and return a Group with its nose to +Z. All red team.
import * as K from '../../kit/index.js';
const { THREE, TEAM, TEAM_DARK } = K;

const red = () => K.paint(TEAM, { panels: 0, rough: 0.7, metal: 0, spec: 0.3 });
const redPanels = () => K.paint(TEAM, { panels: 0.12, rough: 0.68, metal: 0, wear: 0.4, spec: 0.3 });
const redD = () => K.paint(TEAM_DARK, { panels: 0.12, rough: 0.7, metal: 0, wear: 0.4, spec: 0.3 });
const dark = () => K.paint(0x2c2e30, { panels: 0, rough: 0.6 });
const gun = () => K.gunmetal();

function rifle(hand, len = 0.2) {
  const r = K.group(); r.position.set(0.0, -0.01, 0.02); r.rotation.x = 1.0; hand.add(r);
  r.add(K.box(0.024, 0.032, len, gun(), 0.006, 0, 0, len * 0.25));
  r.add(K.box(0.022, 0.042, 0.055, K.wood(0x5a3d26, { axis: 'z' }), 0.006, 0, -0.02, -len * 0.25));
  return r;
}

// mite: rifleman
export function rifleman(phase = 0) {
  const h = K.humanoid({ phase, pose: 'carry', pack: true });
  rifle(h.handR, 0.22);
  return h.g;
}
// runner: motorbike scout
export function bike() {
  const g = K.group();
  const rb = K.paint(TEAM, { panels: 0, rough: 0.35 }), dk = K.gunmetal(), tyre = K.rubber(), hub = K.steel(0x77797c);
  for (const z of [-0.11, 0.12]) { const w = K.wheel(0.056, 0.032, tyre, hub); w.position.set(0, 0.056, z); g.add(w); }
  g.add(K.box(0.05, 0.05, 0.2, dk, 0.01, 0, 0.065, 0.0));
  g.add(K.box(0.074, 0.055, 0.11, rb, 0.022, 0, 0.105, 0.035)); // tank
  g.add(K.box(0.062, 0.026, 0.1, K.surface('plain', 0x1c1c1c, { rough: 0.7 }), 0.01, 0, 0.13, -0.06));
  g.add(K.box(0.06, 0.03, 0.05, rb, 0.012, 0, 0.12, -0.13)); // tail
  g.add(K.rod([0, 0.1, 0.12], [0, 0.2, 0.09], 0.008, K.steel(0x999999)));
  g.add(K.rod([-0.06, 0.2, 0.085], [0.06, 0.2, 0.085], 0.008, dk));
  g.add(K.at(K.sphere(0.02, K.glow(0xfff2c0, 1.5)), 0, 0.17, 0.13));
  const h = K.humanoid({ phase: 0.25, pose: 'swing', pack: false, stride: 0 });
  h.g.position.set(0, -0.015, -0.035);
  h.legs.forEach((leg) => { leg.rotation.x = -1.25; });
  h.body.rotation.x = 0.45;
  h.armL.rotation.set(-1.25, 0, 0.15); h.armR.rotation.set(-1.25, 0, -0.15);
  g.add(h.g);
  return g;
}
// swarmling: attack dog in a red vest
export function dog(phase = 0) {
  const coat = K.hide(0x5a4030, { c2: 0x3a2a20, side: THREE.FrontSide }), vest = redPanels();
  const q = K.quadruped({
    phase, length: 0.17, height: 0.085, girth: 0.042, legR: 0.012, bodyMat: coat,
    neck: [0.03, 0.01],
    head: (hd) => {
      const sk = K.sphere(1, coat, 0, 0.01, 0.015, 12); sk.scale.set(0.028, 0.026, 0.034); hd.add(sk);
      hd.add(K.box(0.026, 0.022, 0.04, coat, 0.008, 0, -0.004, 0.045));
      hd.add(K.box(0.012, 0.01, 0.01, K.surface('plain', 0x111111), 0.003, 0, 0.008, 0.066));
      for (const s of [-1, 1]) { const e = K.cyl(0.0, 0.01, 0.022, coat, 6, s * 0.016, 0.026, 0.0); e.rotation.z = -s * 0.3; hd.add(e); }
    },
  });
  q.body.add(K.box(0.07, 0.03, 0.11, vest, 0.012, 0, 0.022, 0.0));
  q.body.add(K.box(0.074, 0.008, 0.02, K.surface('plain', 0xe8e2cc, { grime: 0.2 }), 0.002, 0, 0.05, 0.02));
  q.g.scale.setScalar(1.15);
  return q.g;
}
// brute: heavy trooper in armour with a big drum-fed gun
export function heavy(phase = 0) {
  const pl = K.paint(0x494c51, { panels: 0.06 });
  const h = K.humanoid({ phase, bulk: 1.32, pose: 'carry', pack: true, mats: { helmet: K.paint(0x3a3c40, { panels: 0 }) } });
  h.g.scale.setScalar(1.12);
  h.body.add(K.box(0.15, 0.085, 0.104, pl, 0.02, 0, 0.03, 0.01));
  for (const s of [-1, 1]) h.body.add(K.at(K.sphere(0.036, pl), s * 0.092, 0.115, 0));
  h.head.add(K.box(0.05, 0.016, 0.01, K.glass(0x1e2a33), 0.003, 0, 0.0, 0.034));
  const gn = K.group(); gn.position.set(0.0, -0.01, 0.03); gn.rotation.x = 1.0; h.handR.add(gn);
  gn.add(K.box(0.036, 0.046, 0.25, gun(), 0.008, 0, 0, 0.04));
  gn.add(K.at(K.bcyl(0.036, 0.03, red(), 0.006), 0.0, -0.05, 0.02));
  return h.g;
}
// shield: riot shield carrier
export function shieldBearer(phase = 0) {
  const h = K.humanoid({ phase, pose: 'shield', pack: false });
  const s = K.group(); s.position.set(0.04, -0.02, 0.06); s.rotation.x = 1.25; h.handL.add(s);
  const plate = K.box(0.18, 0.26, 0.018, K.paint(0x3e4248, { panels: 0.08 }), 0.008, 0, -0.16, 0);
  s.add(plate);
  s.add(K.box(0.182, 0.035, 0.022, red(), 0.004, 0, 0.06, 0.002));
  s.add(K.box(0.075, 0.025, 0.024, K.glass(0x9fc3d6), 0.003, 0, 0.0, 0.002));
  const p = K.box(0.02, 0.026, 0.09, gun(), 0.004, 0, -0.01, 0.04); p.rotation.x = 1.0; h.handR.add(p);
  return h.g;
}
// splitter: light truck with a canvas tilt (breaks into riflemen)
export function truck() {
  const g = K.group();
  const r = redPanels(), rd = redD(), dk = dark(), tyre = K.rubber(), hub = K.steel(0x77797c);
  for (const z of [-0.2, 0.18]) for (const s of [-1, 1]) { const w = K.wheel(0.062, 0.05, tyre, hub); w.position.set(s * 0.125, 0.062, z); g.add(w); }
  g.add(K.box(0.24, 0.05, 0.58, dk, 0.01, 0, 0.06, -0.01));
  g.add(K.box(0.27, 0.11, 0.17, r, 0.03, 0, 0.1, 0.17));
  g.add(K.box(0.25, 0.08, 0.12, r, 0.03, 0, 0.2, 0.155));
  g.add(K.box(0.23, 0.05, 0.01, K.glass(0x283844), 0.004, 0, 0.215, 0.216));
  for (const s of [-1, 1]) g.add(K.box(0.01, 0.05, 0.08, K.glass(0x283844), 0.003, s * 0.126, 0.215, 0.155));
  g.add(K.box(0.2, 0.04, 0.02, K.steel(0x2a2a2a), 0.006, 0, 0.11, 0.258));
  for (const s of [-1, 1]) g.add(K.at(K.sphere(0.016, K.glow(0xfff2c0, 1.6)), s * 0.09, 0.14, 0.258));
  g.add(K.box(0.28, 0.06, 0.36, rd, 0.01, 0, 0.11, -0.11));
  const cv = new THREE.CylinderGeometry(0.14, 0.14, 0.36, 20, 1, false, Math.PI / 2, Math.PI); cv.rotateX(Math.PI / 2);
  const cm = new THREE.Mesh(cv, K.cloth(0x6a2018, { c2: 0x4a140e })); cm.position.set(0, 0.17, -0.11); cm.scale.set(1, 0.9, 1); g.add(cm);
  const endc = new THREE.Mesh(new THREE.CircleGeometry(0.14, 20, 0, Math.PI), K.cloth(0x5e1e15)); endc.position.set(0, 0.17, -0.29); endc.rotation.y = Math.PI; endc.scale.set(1, 0.9, 1); g.add(endc);
  for (const z of [-0.05, -0.17]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.141, 0.005, 6, 20, Math.PI), K.cloth(0x5e1e15)); t.position.set(0, 0.17, z); t.scale.set(1, 0.9, 1); g.add(t); }
  return g;
}
// healer: medic with a white helmet and a big pack (plain bands, no emblem)
export function medic(phase = 0) {
  const white = K.paint(0xe6e4dc, { panels: 0, rough: 0.5 });
  const h = K.humanoid({ phase, pose: 'swing', pack: false, mats: { helmet: white } });
  h.body.add(K.box(0.1, 0.12, 0.06, white, 0.016, 0, -0.005, -0.065));
  h.body.add(K.box(0.104, 0.024, 0.064, K.paint(0x3aa860, { panels: 0 }), 0.004, 0, 0.04, -0.065));
  h.armL.add(K.box(0.04, 0.022, 0.044, white, 0.004, 0, -0.04, 0));
  const bag = K.box(0.05, 0.05, 0.03, white, 0.01, 0, -0.05, 0.0); h.handR.add(bag);
  return h.g;
}
// champion: armoured car (4x4, small turret with a cannon)
export function armouredCar() {
  const g = K.group();
  const r = redPanels(), rd = redD(), dk = dark(), tyre = K.rubber(), hub = K.steel(0x5a5d60);
  for (const z of [-0.2, 0.2]) for (const s of [-1, 1]) { const w = K.wheel(0.085, 0.065, tyre, hub); w.position.set(s * 0.19, 0.085, z); g.add(w); }
  const hull = K.profile([[-0.36, 0.06], [0.28, 0.06], [0.38, 0.14], [0.3, 0.24], [-0.3, 0.26], [-0.37, 0.16]], 0.34, r, 0.015);
  g.add(hull);
  for (const s of [-1, 1]) g.add(K.box(0.06, 0.03, 0.62, rd, 0.008, s * 0.19, 0.17, 0));
  g.add(K.box(0.2, 0.012, 0.03, K.glass(0x283844), 0.003, 0, 0.215, 0.315));
  for (const s of [-1, 1]) g.add(K.at(K.sphere(0.02, K.glow(0xfff0c0, 1.3)), s * 0.12, 0.17, 0.37));
  g.add(K.at(K.vent(0.16, 0.05, 0.1, dk, K.gunmetal()), 0, 0.24, -0.22));
  const t = K.group(); t.position.set(0, 0.26, -0.03); g.add(t);
  t.add(K.lathe([[0, 0], [0.13, 0], [0.135, 0.02], [0.12, 0.08], [0.09, 0.1], [0, 0.1]], r, 16));
  t.add(K.box(0.06, 0.06, 0.06, dk, 0.01, 0, 0.02, 0.12));
  const b = K.barrel(0.02, 0.3, K.gunmetal()); b.position.set(0, 0.05, 0.13); t.add(b);
  t.add(K.at(K.hatch(0.04, rd, dk), -0.04, 0.1, -0.03));
  g.scale.setScalar(1.05);
  return g;
}
// boss: the Tank
export function tank() {
  const g = K.group();
  const r = K.paint(0xa81b13, { panels: 0.14, rough: 0.7, metal: 0, wear: 0.5, spec: 0.3 }), rd = K.paint(0x6a120c, { panels: 0.14, rough: 0.7, metal: 0, spec: 0.3 }), dk = dark(), stl = K.steel(0x55585c);
  const belt = K.surface('panels', 0x262626, { rough: 0.85, size: 0.05, metal: 0.4 }), wm = K.steel(0x3a3c3e);
  for (const s of [-1, 1]) { const tr = K.track(1.22, 0.2, 0.2, belt, wm, 6); tr.position.x = s * 0.36; if (s < 0) tr.rotation.y = Math.PI; g.add(tr); }
  const gr = K.paint(0x3a3d40, { panels: 0.1, rough: 0.7 });
  for (const s of [-1, 1]) {
    g.add(K.box(0.1, 0.025, 1.18, gr, 0.008, s * 0.3, 0.205, 0)); // narrow fender: track tops stay visible
    for (let i = 0; i < 4; i++) g.add(K.box(0.025, 0.1, 0.27, i % 2 ? r : rd, 0.006, s * 0.49, 0.06, -0.42 + i * 0.28)); // side skirts
    for (let i = 0; i < 3; i++) g.add(K.box(0.08, 0.05, 0.12, gr, 0.008, s * 0.33, 0.23, -0.3 + i * 0.3)); // stowage bins
  }
  const hull = K.profile([[-0.6, 0.0], [0.42, 0.0], [0.64, 0.14], [0.6, 0.2], [0.28, 0.27], [-0.62, 0.27], [-0.66, 0.1]], 0.54, r, 0.02);
  hull.position.y = 0.08; g.add(hull);
  g.add(K.box(0.46, 0.02, 0.42, gr, 0.004, 0, 0.35, -0.34)); // engine deck
  for (const x of [-0.12, 0.12]) g.add(K.at(K.vent(0.18, 0.03, 0.3, K.paint(0x2a2c2e, { panels: 0 }), K.gunmetal()), x, 0.36, -0.36));
  g.add(K.at(K.stencil('stripes', 0.3, 0.04, 0xd9aa1c), 0, 0.282, 0.555)); // glacis marking
  g.children[g.children.length - 1].rotation.x = -0.6;
  for (const s of [-1, 1]) g.add(K.at(K.sphere(0.03, K.glow(0xfff0c0, 1.2)), s * 0.2, 0.28, 0.66));
  for (const s of [-1, 1]) { g.add(K.box(0.12, 0.05, 0.04, K.iron(0x2a2724), 0.008, s * 0.15, 0.27, -0.66)); g.add(K.box(0.05, 0.04, 0.05, K.steel(0x333333), 0.008, s * 0.2, 0.12, 0.66)); }
  const t = K.group(); t.position.set(0, 0.36, -0.05); g.add(t);
  const ts = [[-0.24, -0.32], [0.24, -0.32], [0.3, 0.0], [0.2, 0.3], [-0.2, 0.3], [-0.3, 0.0]];
  const tm = K.extrude(ts, 0.17, r, 0.03); t.add(tm);
  t.add(K.box(0.24, 0.06, 0.14, gr, 0.01, 0.0, 0.17, -0.18)); // turret bustle rack
  t.add(K.at(K.hatch(0.06, rd, dk), 0.1, 0.17, -0.08));
  t.add(K.box(0.15, 0.11, 0.08, dk, 0.015, 0, 0.03, 0.3));
  const gn = K.barrel(0.036, 0.85, stl, 18); gn.position.set(0, 0.085, 0.32); t.add(gn);
  const ev = K.barrel(0.052, 0.13, K.paint(0x2e3033, { panels: 0 }), 18); ev.position.set(0, 0.085, 0.62); t.add(ev);
  t.add(K.box(0.05, 0.05, 0.06, K.steel(0x222222), 0.006, 0.18, 0.2, 0.05));
  t.add(K.cyl(0.005, 0.005, 0.3, K.steel(0x999999), 6, -0.18, 0.18, -0.22));
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const sd = K.barrel(0.015, 0.06, K.steel(0x2b2b2b)); sd.position.set(s * (0.22 + k * 0.02), 0.13, 0.12 + k * 0.03); sd.rotation.y = s * 0.6; t.add(sd); }
  for (const x of [-0.05, 0.05]) t.add(K.box(0.03, 0.025, 0.02, K.glass(0x6a8aa0), 0.004, x, 0.17, 0.14));
  for (const s of [-1, 1]) t.add(K.box(0.06, 0.08, 0.22, gr, 0.01, s * 0.27, 0.04, -0.1));
  t.add(K.at(K.stencil('number', 0.12, 0.07, 0xe8e2cc, { text: '01' }), 0.0, 0.1, -0.322));
  t.children[t.children.length - 1].rotation.y = Math.PI;
  return g;
}

export const UNITS = {
  mite: { name: 'Rifleman', build: rifleman, frames: 4, stride: 0.42, size: 0.27 },
  runner: { name: 'Motorbike Scout', build: bike, frames: 1, stride: 1, size: 0.3 },
  swarmling: { name: 'Attack Dog', build: dog, frames: 4, stride: 0.36, size: 0.2 },
  brute: { name: 'Heavy Trooper', build: heavy, frames: 4, stride: 0.42, size: 0.32 },
  shield: { name: 'Shield Carrier', build: shieldBearer, frames: 4, stride: 0.4, size: 0.3 },
  splitter: { name: 'Light Truck', build: truck, frames: 1, stride: 1, size: 0.46 },
  healer: { name: 'Medic', build: medic, frames: 4, stride: 0.42, size: 0.27 },
  champion: { name: 'Armoured Car', build: armouredCar, frames: 1, stride: 1, size: 0.55, quality: 1, ss: 3 },
};
export const BOSS = { name: 'Tank', build: tank, frames: 1, stride: 1, size: 1.0 };
