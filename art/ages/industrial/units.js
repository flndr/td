// Industrial Age swarm (around 1880): red coats and red flags. Seven ordinary kinds, the champion
// (an armoured steam tractor) and the boss (the Ironclad Locomotive). Builders take a walk phase in
// [0, 1) and return a Group with its nose to +Z.
import * as K from '../../kit/index.js';
import { M, ironWheel, chimney, smokePuff } from './lib.js';
const { THREE, TEAM, TEAM_DARK } = K;

const red = (o = {}) => K.paint(TEAM, { panels: 0, rough: 0.6, spec: 0.3, ...o });
const redP = () => K.paint(TEAM, { panels: 0.12, rough: 0.5, spec: 0.3 });
const redD = () => K.paint(TEAM_DARK, { panels: 0.1, rough: 0.55, spec: 0.3 });
const trousers = () => K.paint(0x2c2a30, { panels: 0, rough: 0.75, wear: 0.1 });
const white = () => K.paint(0xd8d2c2, { panels: 0, rough: 0.7 });
const blackM = () => K.paint(0x1e1c1b, { panels: 0, rough: 0.55 });

/** Shako: a tall, slightly flared black cap with a red band and a short peak (our own simple design). */
function shako(head) {
  const b = blackM();
  head.add(K.cyl(0.042, 0.036, 0.06, b, 14, 0, 0.0, 0));
  head.add(K.cyl(0.043, 0.043, 0.012, red(), 14, 0, 0.044, 0));
  const pk = K.box(0.06, 0.008, 0.035, b, 0.003, 0, 0.004, 0.032); pk.rotation.x = 0.25; head.add(pk);
}
/** Crossbelts (white) on the coat: two bands crossing on the chest. */
function crossbelts(body) {
  for (const s of [-1, 1]) { const b = K.box(0.016, 0.15, 0.084, white(), 0.003, 0, -0.07, 0); b.rotation.z = s * 0.55; body.add(b); }
}
/** Rifle with a bayonet, held in the carry pose. */
function rifle(hand, len = 0.24) {
  const r = K.group(); r.position.set(0.0, -0.01, 0.02); r.rotation.x = 1.0; hand.add(r);
  r.add(K.box(0.02, 0.026, len, K.wood(0x5a3d26, { axis: 'z' }), 0.006, 0, -0.01, len * 0.15));
  r.add(K.box(0.014, 0.016, len * 0.6, K.gunmetal(), 0.004, 0, 0.012, len * 0.32));
  r.add(K.box(0.008, 0.01, 0.07, K.steel(0xb8bcc0), 0.002, 0, 0.012, len * 0.62 + 0.03));
  return r;
}

// mite: line rifleman — red coat, white crossbelts, black shako, rifle with a bayonet
export function rifleman(phase = 0) {
  const h = K.humanoid({ phase, pose: 'carry', pack: true, headgear: shako, mats: { bottom: trousers(), gear: K.cloth(0x4a3a28, { side: THREE.FrontSide }) } });
  crossbelts(h.body);
  rifle(h.handR);
  return h.g;
}

// runner: bicycle messenger on a high-wheeler (big front wheel, small trailing wheel), pedalling
export function cyclist(phase = 0) {
  const g = K.group();
  const iron = K.paint(0x2a2826, { panels: 0, rough: 0.5 }), tyre = K.rubber(), rd = red({ rough: 0.4 });
  const Rf = 0.13, Rr = 0.045;
  const wheelRim = (r) => {
    const w = K.group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.011, 6, 28), tyre); rim.rotation.y = Math.PI / 2; w.add(rim);
    const rr = new THREE.Mesh(new THREE.TorusGeometry(r * 0.93, 0.006, 5, 28), rd); rr.rotation.y = Math.PI / 2; w.add(rr);
    const n = r > 0.08 ? 10 : 6;
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + phase * 2; w.add(K.rod([0, 0, 0], [0, Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9], 0.0035, K.steel(0x9a9c9e), 4)); }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 8), K.steel(0x8a8c8e)); hub.rotation.z = Math.PI / 2; w.add(hub);
    return w;
  };
  const fw = wheelRim(Rf); fw.position.set(0, Rf, 0.06); g.add(fw);
  const rw = wheelRim(Rr); rw.position.set(0, Rr, -0.17); g.add(rw);
  // curved backbone from the head of the front fork to the rear wheel
  g.add(K.tube([[0, Rf * 2 + 0.01, 0.04], [0, Rf * 1.8, -0.06], [0, 0.11, -0.14], [0, Rr, -0.17]], 0.011, rd, 16, 6));
  g.add(K.rod([0, Rf, 0.06], [0, Rf * 2 + 0.02, 0.04], 0.009, iron));
  g.add(K.rod([-0.06, Rf * 2 + 0.03, 0.03], [0.06, Rf * 2 + 0.03, 0.03], 0.007, iron));
  g.add(K.box(0.04, 0.012, 0.05, K.hide(0x2a1e14), 0.004, 0, Rf * 2 + 0.01, -0.02));
  // rider: legs on the pedals of the front hub
  const h = K.humanoid({ phase: 0, pose: 'swing', pack: false, stride: 0, headgear: 'cap', mats: { bottom: trousers(), cap: red() } });
  h.g.position.set(0, Rf * 2 + 0.015 - 0.15, -0.02);
  const a = phase * Math.PI * 2;
  h.legs.forEach((leg, k) => { const s = k ? 1 : -1; leg.rotation.x = -0.9 + Math.sin(a + (k ? Math.PI : 0)) * 0.45; });
  h.body.rotation.x = 0.3;
  h.armL.rotation.set(-1.1, 0, 0.2); h.armR.rotation.set(-1.1, 0, -0.2);
  // satchel (dispatch bag)
  h.body.add(K.box(0.05, 0.05, 0.03, K.hide(0x5a4028), 0.008, 0.07, -0.05, -0.02));
  g.add(h.g);
  return g;
}

// swarmling: clockwork crawler — a small wind-up beetle with a red enamel shell, brass belly and a key
export function crawler(phase = 0) {
  const g = K.group();
  const shell = K.paint(TEAM, { panels: 0, rough: 0.4, spec: 0.3 }), brass = K.brass(), dk = K.gunmetal();
  const s = Math.sin(phase * Math.PI * 2);
  const body = K.group(); body.position.y = 0.045 + Math.abs(Math.cos(phase * Math.PI * 2)) * 0.004; g.add(body);
  const sh = K.dome(0.06, shell, 18, 0.5); sh.scale.set(0.85, 0.75, 1.05); body.add(sh);
  body.add(K.at(K.box(0.008, 0.046, 0.12, K.paint(TEAM_DARK, { panels: 0 }), 0.003), 0, 0, 0));
  const belly = K.cyl(0.05, 0.045, 0.016, brass, 16, 0, -0.014, 0); belly.scale.z = 1.2; body.add(belly);
  body.add(K.at(K.sphere(0.024, brass), 0, 0.006, 0.058));
  for (const sx of [-1, 1]) body.add(K.at(K.sphere(0.008, K.glow(0xffd28a, 1.6)), sx * 0.012, 0.014, 0.078));
  // wind-up key
  body.add(K.cyl(0.005, 0.005, 0.03, brass, 6, 0, 0.04, -0.01));
  const key = K.group(); key.position.set(0, 0.075, -0.01); key.rotation.y = phase * Math.PI; body.add(key);
  for (const sx of [-1, 1]) { const l = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.005, 6, 12), brass); l.position.x = sx * 0.013; key.add(l); }
  // six legs, alternating tripods
  for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) {
    const z = 0.035 - i * 0.035, tri = (i % 2 === 0) === (sx > 0) ? 1 : -1;
    const sw = s * tri * 0.018;
    g.add(K.rod([sx * 0.035, 0.04, z], [sx * 0.065, 0.025, z + sw], 0.005, dk, 5));
    g.add(K.rod([sx * 0.065, 0.025, z + sw], [sx * 0.075, 0.0, z + sw * 1.4], 0.0045, dk, 5));
  }
  g.scale.setScalar(1.25);
  return g;
}

// brute: armoured trooper — steel breastplate and helmet over the red coat, a two-handed steam hammer
export function hammerTrooper(phase = 0) {
  const pl = K.iron(0x55575a, { c2: 0x6a3a1c, rough: 0.45, metal: 0.8 });
  const h = K.humanoid({ phase, bulk: 1.35, pose: 'carry', pack: false, mats: { bottom: trousers(), helmet: pl } });
  h.g.scale.setScalar(1.12);
  h.body.add(K.box(0.15, 0.1, 0.106, pl, 0.024, 0, 0.0, 0.006));
  for (const sx of [-1, 1]) h.body.add(K.at(K.sphere(0.04, pl), sx * 0.095, 0.115, 0));
  h.head.add(K.box(0.05, 0.012, 0.01, K.surface('plain', 0x0e0e0e), 0.003, 0, -0.004, 0.044));
  // small boiler on the back with a copper pipe
  h.body.add(K.at(K.cyl(0.035, 0.035, 0.1, K.copper(), 12), 0, -0.02, -0.08));
  h.body.add(K.at(K.cyl(0.012, 0.012, 0.05, K.gunmetal(), 8), 0.02, 0.08, -0.08));
  h.body.add(K.at(K.cyl(0.036, 0.036, 0.012, red(), 12), 0, 0.04, -0.08));
  // steam hammer: long shaft from both hands, big iron head with a red band
  const hm = K.group(); hm.position.set(0, -0.01, 0.02); hm.rotation.x = 1.0; h.handR.add(hm);
  hm.add(K.box(0.02, 0.02, 0.24, K.gunmetal(), 0.005, 0, -0.01, 0.06));
  const head = K.group(); head.position.set(0, 0, 0.19); hm.add(head);
  const cylH = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.12, 14), K.iron(0x2c2a28)); cylH.rotation.z = Math.PI / 2; head.add(cylH);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.03, 14), red()); band.rotation.z = Math.PI / 2; head.add(band);
  head.add(K.tube([[0, 0.03, -0.02], [0, 0.06, -0.1], [0, 0.03, -0.2]], 0.006, K.copper()));
  return h.g;
}

// shield: sapper pushing a wheeled iron mantlet painted red, with a vision slit
export function sapper(phase = 0) {
  const g = K.group();
  const h = K.humanoid({ phase, pose: 'carry', pack: true, headgear: shako, mats: { bottom: trousers() } });
  h.armL.rotation.set(-1.3, 0, 0.25); h.armR.rotation.set(-1.3, 0, -0.25);
  h.body.rotation.x = 0.22;
  g.add(h.g);
  const m = K.group(); m.position.set(0, 0, 0.13); g.add(m);
  const plateM = K.paint(TEAM_DARK, { panels: 0.1, rough: 0.5, spec: 0.3 }), rim = K.iron(0x3a3735);
  const plate = K.box(0.2, 0.25, 0.02, plateM, 0.006, 0, 0.04, 0); plate.rotation.x = -0.12; m.add(plate);
  const top = K.box(0.2, 0.05, 0.022, red(), 0.005, 0, 0.23, -0.025); top.rotation.x = -0.12; m.add(top);
  m.add(K.box(0.08, 0.012, 0.024, K.surface('plain', 0x0e0e0e), 0.002, 0, 0.21, -0.01));
  m.add(K.rivets([-0.085, 0.07, 0.006], [0.085, 0.07, 0.006], 6, rim, 0.006));
  for (const sx of [-1, 1]) { const w = ironWheel(0.04, 0.02, { n: 6 }); w.position.set(sx * 0.11, 0.04, -0.02); m.add(w); }
  for (const sx of [-1, 1]) m.add(K.rod([sx * 0.06, 0.14, -0.03], [sx * 0.05, 0.12, -0.1], 0.007, rim));
  return g;
}

// splitter: a small steam cart crowded with riflemen (breaks into them)
export function steamCart() {
  const g = K.group();
  const r = redP(), rd = redD(), iron = K.iron(0x2c2a28), brass = K.brass();
  for (const [z, R] of [[0.17, 0.065], [-0.15, 0.08]]) for (const sx of [-1, 1]) { const w = ironWheel(R, 0.03, { n: 8, spokes: K.wood(0x4a3422) }); w.position.set(sx * 0.14, R, z); g.add(w); }
  g.add(K.box(0.24, 0.035, 0.52, iron, 0.008, 0, 0.07, 0.0));
  // vertical boiler and chimney at the front
  g.add(K.at(K.cyl(0.06, 0.065, 0.16, r, 16), 0, 0.105, 0.18));
  g.add(K.at(K.cyl(0.066, 0.066, 0.02, brass, 16), 0, 0.21, 0.18));
  g.add(K.at(K.cyl(0.022, 0.026, 0.13, iron, 10), 0, 0.265, 0.18));
  g.add(K.at(K.cyl(0.034, 0.024, 0.03, iron, 10), 0, 0.39, 0.18));
  // the bed: low red side boards
  g.add(K.box(0.26, 0.012, 0.32, K.planks(0x5a4028, { axis: 'z', size: 0.04 }), 0.004, 0, 0.105, -0.06));
  for (const sx of [-1, 1]) g.add(K.box(0.014, 0.06, 0.32, rd, 0.004, sx * 0.124, 0.105, -0.06));
  g.add(K.box(0.26, 0.06, 0.014, rd, 0.004, 0, 0.105, -0.22));
  // six soldiers packed in the bed (upper bodies with shakos and rifles)
  for (const [x, z] of [[-0.06, 0.04], [0.06, 0.04], [-0.06, -0.06], [0.06, -0.06], [-0.06, -0.16], [0.06, -0.16]]) {
    const s = K.humanoid({ phase: 0, pose: 'carry', stride: 0, pack: false, headgear: shako, mats: { bottom: trousers() } });
    s.legs.forEach((l) => { l.visible = false; });
    s.g.position.set(x, 0.0, z); s.g.scale.setScalar(0.92); g.add(s.g);
    rifle(s.handR, 0.2);
  }
  // a small red flag at the back
  g.add(K.cyl(0.004, 0.004, 0.2, iron, 6, 0.11, 0.16, -0.21));
  const fl = K.flag(0.08, 0.05, K.cloth(TEAM), 0.3, 0.008); fl.position.set(0.11, 0.33, -0.21); fl.rotation.y = Math.PI / 2 + 0.4; g.add(fl);
  return g;
}

// healer: field nurse — a long red skirt (a cone, unlike every trousered kind), a white apron and a white
// veil cap, a big leather medical bag with a plain white band (no emblem) in the left hand, and a small
// lit lantern held up in the right
function nurseCap(head) {
  const w = white();
  const cp = K.dome(0.042, w, 14, 0.55); cp.position.set(0, 0.004, -0.004); head.add(cp);
  head.add(K.cyl(0.043, 0.043, 0.01, w, 14, 0, 0.006, 0));
  const veil = K.box(0.07, 0.07, 0.012, w, 0.004, 0, -0.05, -0.038); veil.rotation.x = 0.25; head.add(veil);
}
export function fieldNurse(phase = 0) {
  const h = K.humanoid({ phase, pose: 'swing', pack: false, headgear: nurseCap, mats: { bottom: K.paint(TEAM_DARK, { panels: 0, rough: 0.8, spec: 0.3 }) } });
  const s = Math.sin(phase * Math.PI * 2);
  // long skirt: a flared cone from the waist to the ankles, swaying with the stride
  const sk = K.group(); sk.position.set(0, 0.16, 0); sk.rotation.x = s * 0.06; h.g.add(sk);
  sk.add(K.at(K.lathe([[0.0, 0], [0.066, 0], [0.078, -0.05], [0.094, -0.12], [0.1, -0.135], [0.0, -0.135]], red({ rough: 0.75 }), 18), 0, 0, 0));
  // white apron: bib on the chest and a panel down the front of the skirt
  h.body.add(K.box(0.08, 0.1, 0.008, white(), 0.003, 0, -0.04, 0.04));
  const ap = K.box(0.1, 0.12, 0.008, white(), 0.003, 0, -0.125, 0.082); ap.rotation.x = -0.15; sk.add(ap);
  // white sleeve bands on the upper arms (plain bands)
  for (const arm of [h.armL, h.armR]) arm.add(K.box(0.04, 0.02, 0.044, white(), 0.003, 0, -0.04, 0));
  // medical bag in the left hand: brown leather, brass clasp, a plain white band
  h.armL.rotation.set(-0.15 + s * 0.2, 0, 0.18);
  const bag = K.group(); bag.position.set(0, -0.045, 0.0); h.handL.add(bag);
  bag.add(K.box(0.05, 0.06, 0.085, K.hide(0x5a3a22), 0.012, 0, -0.06, 0));
  bag.add(K.box(0.052, 0.018, 0.087, white(), 0.003, 0, -0.035, 0));
  bag.add(K.at(K.sphere(0.009, K.brass()), 0, 0.0, 0));
  // lantern held up in the right hand, glowing warm
  h.armR.rotation.set(-2.0 - s * 0.1, 0, -0.2);
  const ln = K.group(); ln.position.set(0, -0.02, 0.0); h.handR.add(ln);
  ln.rotation.x = 2.0;
  ln.add(K.at(K.cyl(0.0, 0.026, 0.02, K.paint(0x2a2826, { panels: 0 }), 8), 0, -0.035, 0));
  ln.add(K.at(K.cyl(0.02, 0.022, 0.045, K.glow(0xffd890, 1.8), 8), 0, -0.08, 0));
  ln.add(K.at(K.cyl(0.026, 0.026, 0.01, K.brass(), 8), 0, -0.09, 0));
  return h.g;
}

// champion: armoured steam tractor — big iron rear wheels, a red armoured boiler casing, chimney, a
// small riveted gun cupola on the cab
export function steamTractor() {
  const g = K.group();
  const r = redP(), rd = redD(), iron = K.iron(0x2c2a28), brass = K.brass(), dk = K.gunmetal();
  // rear driving wheels: wide iron wheels with cleats
  for (const sx of [-1, 1]) {
    const w = K.group(); w.position.set(sx * 0.2, 0.15, -0.16); g.add(w);
    const tyreG = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 24), iron); tyreG.rotation.z = Math.PI / 2; w.add(tyreG);
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.084, 16), rd); face.rotation.z = Math.PI / 2; w.add(face);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; w.add(K.at(K.box(0.084, 0.014, 0.02, iron, 0.003), 0, Math.cos(a) * 0.15 - 0.007, Math.sin(a) * 0.15)); w.children[w.children.length - 1].rotation.x = a; }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.1, 10), brass); hub.rotation.z = Math.PI / 2; w.add(hub);
  }
  // front steering wheels
  for (const sx of [-1, 1]) { const w = ironWheel(0.08, 0.04, { n: 8, spokes: rd }); w.position.set(sx * 0.15, 0.08, 0.24); g.add(w); }
  // boiler with armour casing (a long box with a rounded top) and smokebox
  g.add(K.box(0.2, 0.06, 0.56, iron, 0.01, 0, 0.1, 0.02));
  const hull = K.profile([[-0.12, 0.0], [0.3, 0.0], [0.33, 0.1], [0.3, 0.16], [-0.12, 0.16]], 0.24, r, 0.015);
  hull.position.y = 0.13; g.add(hull);
  for (const z of [0.0, 0.14]) g.add(K.box(0.25, 0.012, 0.02, rd, 0.003, 0, 0.29, z));
  g.add(K.rivets([0.122, 0.2, -0.1], [0.122, 0.2, 0.28], 8, iron, 0.007, '+x'));
  g.add(K.rivets([-0.122, 0.2, -0.1], [-0.122, 0.2, 0.28], 8, iron, 0.007, '-x'));
  // chimney (stack) on the smokebox, with a brass ring
  g.add(K.at(K.cyl(0.03, 0.034, 0.2, iron, 12), 0, 0.29, 0.23));
  g.add(K.at(K.cyl(0.045, 0.032, 0.04, iron, 12), 0, 0.48, 0.23));
  g.add(K.at(K.cyl(0.036, 0.036, 0.015, brass, 12), 0, 0.33, 0.23));
  for (const sx of [-1, 1]) g.add(K.at(K.lamp(0.016, brass, 0xfff0c0, 1.4), sx * 0.09, 0.22, 0.33));
  // armoured cab at the back with a gun cupola
  g.add(K.box(0.3, 0.2, 0.2, r, 0.014, 0, 0.13, -0.2));
  g.add(K.box(0.32, 0.025, 0.22, rd, 0.006, 0, 0.33, -0.2));
  for (const sx of [-1, 1]) g.add(K.box(0.008, 0.02, 0.08, K.surface('plain', 0x0e0e0e), 0.002, sx * 0.152, 0.25, -0.2));
  const cup = K.group(); cup.position.set(0, 0.355, -0.2); g.add(cup);
  cup.add(K.lathe([[0, 0], [0.085, 0], [0.085, 0.05], [0.06, 0.08], [0, 0.085]], rd, 16));
  const gn = K.barrel(0.014, 0.16, dk); gn.position.set(0, 0.04, 0.06); cup.add(gn);
  // red pennant on a staff at the back
  g.add(K.cyl(0.004, 0.004, 0.22, iron, 6, -0.13, 0.33, -0.29));
  const fl = K.flag(0.1, 0.06, K.cloth(TEAM), 0.2, 0.01); fl.position.set(-0.13, 0.52, -0.29); fl.rotation.y = Math.PI / 2 + 0.3; g.add(fl);
  g.scale.setScalar(1.05);
  return g;
}

// boss: the Ironclad Locomotive — an armoured engine riding the tram rails: a long casemate of red
// riveted plates with gun ports, a squat armoured chimney, a wedge ram at the front, six driving
// wheels behind armour skirts
export function ironclad() {
  const g = K.group();
  const r = K.paint(TEAM, { panels: 0.14, spec: 0.3 }), rd = K.paint(TEAM_DARK, { panels: 0.14, spec: 0.3 }), iron = K.iron(0x2c2a28), ironL = K.iron(0x4a4744), brass = K.brass(), dk = K.gunmetal();
  const W = 0.54;
  // running gear: frame, six big driving wheels with red centres and coupling rods
  g.add(K.box(W - 0.1, 0.08, 1.2, iron, 0.01, 0, 0.07, -0.02));
  for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) {
    const z = -0.48 + i * 0.27, w = ironWheel(0.12, 0.05, { n: 12, spokes: rd, rim: iron });
    w.position.set(sx * 0.22, 0.12, z); g.add(w);
  }
  for (const sx of [-1, 1]) g.add(K.box(0.022, 0.03, 0.86, K.steel(0x8a8c8e), 0.006, sx * 0.255, 0.1, -0.075));
  // low armour skirts over the upper half of the wheels
  for (const sx of [-1, 1]) {
    g.add(K.box(0.03, 0.07, 1.16, rd, 0.008, sx * (W / 2 + 0.005), 0.19, -0.04));
    g.add(K.rivets([sx * (W / 2 + 0.022), 0.225, -0.58], [sx * (W / 2 + 0.022), 0.225, 0.5], 12, iron, 0.008, sx > 0 ? '+x' : '-x'));
  }
  g.add(K.box(W + 0.04, 0.03, 1.22, iron, 0.008, 0, 0.26, -0.04));
  // the boiler: a long armoured cylinder at the front with red plate bands
  const boiler = K.barrel(0.17, 0.62, r, 28); boiler.position.set(0, 0.42, -0.08); g.add(boiler);
  for (const z of [-0.02, 0.16, 0.34, 0.5]) { const band = K.barrel(0.178, 0.045, iron, 28); band.position.set(0, 0.42, z); g.add(band); }
  const face = K.barrel(0.18, 0.05, iron, 28); face.position.set(0, 0.42, 0.54); g.add(face);
  g.add(K.at(K.hatch(0.08, ironL, iron), 0, 0.42, 0.6)); g.children[g.children.length - 1].rotation.x = Math.PI / 2;
  // squat armoured chimney and brass steam dome on the boiler
  g.add(K.at(K.cyl(0.065, 0.075, 0.18, iron, 14), 0, 0.55, 0.4));
  g.add(K.at(K.cyl(0.085, 0.065, 0.04, ironL, 14), 0, 0.73, 0.4));
  g.add(K.at(K.lathe([[0, 0], [0.07, 0], [0.07, 0.04], [0.045, 0.08], [0, 0.09]], brass, 16), 0, 0.57, 0.12));
  // armoured cab casemate at the back with a twin-gun turret
  const cab = K.profile([[-0.64, 0.0], [-0.1, 0.0], [-0.04, 0.3], [-0.58, 0.32], [-0.66, 0.16]], W, r, 0.02);
  cab.position.y = 0.27; g.add(cab);
  for (const z of [-0.5, -0.3]) for (const sx of [-1, 1]) g.add(K.box(0.012, 0.035, 0.08, K.surface('plain', 0x0c0c0c), 0.003, sx * (W / 2 + 0.006), 0.43, z));
  g.add(K.rivets([-W / 2 + 0.03, 0.55, -0.05], [W / 2 - 0.03, 0.55, -0.05], 7, iron, 0.008, '+z'));
  const t = K.group(); t.position.set(0, 0.585, -0.36); g.add(t);
  t.add(K.lathe([[0, 0], [0.16, 0], [0.16, 0.08], [0.13, 0.12], [0, 0.12]], rd, 20));
  for (const sx of [-1, 1]) { const b = K.barrel(0.022, 0.26, dk); b.position.set(sx * 0.055, 0.06, 0.1); t.add(b); }
  t.add(K.at(K.hatch(0.045, r, iron), 0.0, 0.12, -0.05));
  // ironclad armour: sloped dark-red plates along the boiler flanks, iron roof plates on the casemate,
  // a grey iron saddle along the boiler top (breaks the red mass into armour)
  for (const sx of [-1, 1]) {
    const pl = K.box(0.03, 0.2, 0.6, rd, 0.008, 0, 0, 0); pl.position.set(sx * 0.2, 0.27, 0.18); pl.rotation.z = sx * 0.42; g.add(pl);
    g.add(K.rivets([sx * 0.245, 0.4, -0.08], [sx * 0.245, 0.4, 0.44], 7, iron, 0.008, sx > 0 ? '+x' : '-x'));
  }
  g.add(K.box(0.12, 0.03, 0.5, ironL, 0.008, 0, 0.585, 0.12));
  g.add(K.box(W - 0.08, 0.025, 0.46, iron, 0.008, 0, 0.585, -0.34));
  g.add(K.box(W + 0.02, 0.03, 0.06, iron, 0.008, 0, 0.27, -0.06));
  // coal bunker on the back of the casemate: dark iron with a black coal top
  g.add(K.box(W - 0.12, 0.06, 0.1, iron, 0.01, 0, 0.59, -0.59));
  { const coal = K.lumpy(new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0.015, 20, 3, 1); coal.scale(1.6, 0.3, 0.45); const cm = new THREE.Mesh(coal, K.surface('stone', 0x141312, { rough: 0.5, grime: 0 })); cm.position.set(0, 0.645, -0.59); g.add(cm); }
  // the ram: an iron wedge at the front, low over the rails
  const ram = K.profile([[0.52, 0.0], [0.78, 0.02], [0.56, 0.3], [0.52, 0.3]], W - 0.04, ironL, 0.014); g.add(ram);
  for (const sx of [-1, 1]) g.add(K.at(K.lamp(0.028, brass, 0xfff0c0, 1.6), sx * 0.17, 0.32, 0.58));
  // red flags on the back corners
  for (const sx of [-1, 1]) {
    g.add(K.cyl(0.006, 0.006, 0.28, iron, 6, sx * 0.21, 0.55, -0.6));
    const fl = K.flag(0.14, 0.09, K.cloth(TEAM), sx * 0.3, 0.012); fl.position.set(sx * 0.21, 0.78, -0.6); fl.rotation.y = Math.PI / 2 + 0.2; g.add(fl);
  }
  g.add(K.at(K.stencil('number', 0.14, 0.08, 0xe8dcc0, { text: '07' }), 0.0, 0.42, -0.663));
  g.children[g.children.length - 1].rotation.y = Math.PI;
  return g;
}

export const UNITS = {
  mite: { name: 'Line Rifleman', build: rifleman, frames: 4, stride: 0.42, size: 0.27 },
  runner: { name: 'Bicycle Messenger', build: cyclist, frames: 4, stride: 0.8, size: 0.3 },
  swarmling: { name: 'Clockwork Crawler', build: crawler, frames: 4, stride: 0.3, size: 0.2 },
  brute: { name: 'Hammer Trooper', build: hammerTrooper, frames: 4, stride: 0.42, size: 0.32 },
  shield: { name: 'Mantlet Sapper', build: sapper, frames: 4, stride: 0.4, size: 0.3 },
  splitter: { name: 'Steam Cart', build: steamCart, frames: 1, stride: 1, size: 0.46 },
  healer: { name: 'Field Nurse', build: fieldNurse, frames: 4, stride: 0.42, size: 0.3 },
  champion: { name: 'Armoured Steam Tractor', build: steamTractor, frames: 1, stride: 1, size: 0.55, quality: 1, ss: 3 },
};
export const BOSS = { name: 'Ironclad Locomotive', build: ironclad, frames: 1, stride: 1, size: 1.0 };
