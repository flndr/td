// Red-team swarm units. Units: tiles; infantry ~0.33 tall. Nose = +Z. Each builder takes a walk phase
// (0..1) and returns a Group.
import * as K from './kit.js';
import { rod } from './towers.js';
const { THREE } = K;

const RED = 0xc8241b, REDD = 0x8e1a14, SKIN = 0xd2a27e, DARK = 0x2b2d2f, GEAR = 0x3d3a30, BOOT = 0x1f1d1b;

function soldier({ phase = 0, bulk = 1, helmet = RED, torso = RED, arms = 'rifle', pack = true } = {}) {
  const g = K.group();
  const red = K.paint(torso, 0.6), redd = K.paint(REDD, 0.6), gear = K.matte(GEAR, 0.8), dk = K.metal(DARK, 0.5);
  const sw = Math.sin(phase * Math.PI * 2);
  const hipY = 0.15, legL = 0.15;
  // legs pivot at the hip
  for (const s of [-1, 1]) {
    const leg = K.group(); leg.position.set(s * 0.032 * bulk, hipY, 0); leg.rotation.x = s * sw * 0.55; g.add(leg);
    leg.add(K.box(0.046 * bulk, legL, 0.052 * bulk, redd, 0.012, 0, -legL, 0));
    leg.add(K.box(0.05 * bulk, 0.035, 0.07 * bulk, K.matte(BOOT, 0.7), 0.01, 0, -legL - 0.005, 0.01));
  }
  // torso with a slight bob
  const bob = Math.abs(sw) * 0.008;
  const body = K.group(); body.position.y = hipY + bob; g.add(body);
  body.add(K.box(0.115 * bulk, 0.125, 0.075 * bulk, red, 0.025, 0, 0, 0));
  body.add(K.box(0.12 * bulk, 0.025, 0.08 * bulk, gear, 0.008, 0, 0.0, 0)); // belt
  if (pack) body.add(K.box(0.085 * bulk, 0.09, 0.045, gear, 0.012, 0, 0.025, -0.055 * bulk));
  // head + helmet
  body.add(K.at(K.sphere(0.034, K.matte(SKIN, 0.7)), 0, 0.165, 0.004));
  const hm = new THREE.Mesh(new THREE.SphereGeometry(0.044, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), K.paint(helmet, 0.5));
  hm.position.set(0, 0.168, -0.002); body.add(hm);
  hm.add(K.at(new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.008, 18), K.paint(helmet, 0.5)), 0, 0.006, 0));
  // arms
  const armSwing = arms === 'swing' ? 0.5 : 0.12;
  for (const s of [-1, 1]) {
    const arm = K.group(); arm.position.set(s * 0.072 * bulk, 0.11, 0);
    arm.rotation.x = arms === 'rifle' ? -0.9 + s * 0.15 : -s * sw * armSwing;
    if (arms === 'rifle') arm.rotation.z = -s * 0.35;
    if (arms === 'flag' && s === 1) { arm.rotation.x = -1.2; arm.rotation.z = -0.1; }
    if (arms === 'shield' && s === -1) { arm.rotation.x = -1.2; }
    body.add(arm);
    arm.add(K.box(0.036 * bulk, 0.11, 0.04 * bulk, red, 0.012, 0, -0.105, 0));
    arm.add(K.at(K.sphere(0.018, K.matte(SKIN, 0.7)), 0, -0.11, 0));
  }
  return { g, body };
}

export function rifleman(phase = 0) {
  const { g, body } = soldier({ phase });
  const r = K.group(); r.position.set(0.02, 0.06, 0.07); body.add(r);
  r.add(K.box(0.022, 0.03, 0.2, K.metal(0x252729, 0.5), 0.005, 0, 0, 0));
  r.add(K.box(0.02, 0.04, 0.05, K.matte(0x5a3d26, 0.7), 0.005, 0, -0.02, -0.06));
  return g;
}

export function heavy(phase = 0) {
  const { g, body } = soldier({ phase, bulk: 1.3, helmet: 0x3a3c40, pack: true });
  g.scale.setScalar(1.12);
  const pl = K.paint(0x4a4d52, 0.5);
  body.add(K.box(0.15, 0.08, 0.1, pl, 0.02, 0, 0.03, 0.01)); // chest plate
  for (const s of [-1, 1]) body.add(K.at(K.sphere(0.035, pl), s * 0.09, 0.115, 0));
  // big gun with drum
  const gn = K.group(); gn.position.set(0.04, 0.06, 0.08); body.add(gn);
  gn.add(K.box(0.035, 0.045, 0.24, K.metal(0x2a2c2e, 0.45), 0.008, 0, 0, 0));
  gn.add(K.at(K.bcyl(0.035, 0.03, K.paint(RED, 0.5), 0.006), 0, -0.05, 0.02));
  return g;
}

export function shield(phase = 0) {
  const { g, body } = soldier({ phase, arms: 'shield' });
  const s = K.group(); s.position.set(-0.015, 0.0, 0.1); body.add(s);
  const sh = K.box(0.17, 0.25, 0.018, K.paint(0x45494f, 0.4), 0.008, 0, -0.13, 0); s.add(sh);
  s.add(K.box(0.172, 0.03, 0.02, K.paint(RED, 0.4), 0.004, 0, 0.05, 0.003));
  s.add(K.box(0.07, 0.022, 0.022, K.glass(0x9fc3d6), 0.003, 0, 0.0, 0.004)); // view port
  const pis = K.box(0.02, 0.025, 0.09, K.metal(0x252729), 0.004, 0.08, 0.06, 0.06); body.add(pis);
  return g;
}

export function bearer(phase = 0) {
  const { g, body } = soldier({ phase, arms: 'flag', helmet: 0xe0e0d8 });
  body.add(rod([0.06, -0.03, 0.06], [0.06, 0.42, 0.0], 0.007, K.metal(0x8a7a5a, 0.5)));
  // flag: plain red with a black band, slightly waved
  const fg = new THREE.PlaneGeometry(0.2, 0.12, 8, 3);
  const p = fg.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, Math.sin((x + 0.1) * 22 + phase * 6) * 0.015 * (x + 0.1) * 5); }
  fg.computeVertexNormals(); fg.translate(0.1, 0, 0);
  const fl = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: 0xd42a1e, roughness: 0.8, side: THREE.DoubleSide }));
  fl.position.set(0.06, 0.35, 0.0); fl.rotation.y = Math.PI / 2 + 0.4; body.add(fl);
  const bd = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.025), new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.8, side: THREE.DoubleSide }));
  bd.position.set(0.1, 0, 0.002); fl.add(bd);
  return g;
}

function wheel(r, w, mat = K.rubber()) {
  const wg = K.group();
  const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 18), mat); t.rotation.z = Math.PI / 2; wg.add(t);
  const h = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.004, 14), K.metal(0x77797c, 0.4)); h.rotation.z = Math.PI / 2; wg.add(h);
  return wg;
}

export function bike(phase = 0) {
  const g = K.group();
  const red = K.paint(RED, 0.35), dk = K.metal(0x2a2c2e, 0.4);
  for (const z of [-0.11, 0.12]) { const w = wheel(0.055, 0.03); w.position.set(0, 0.055, z); g.add(w); }
  g.add(K.box(0.05, 0.05, 0.2, dk, 0.01, 0, 0.07, 0.0)); // frame/engine
  g.add(K.box(0.07, 0.05, 0.1, red, 0.02, 0, 0.11, 0.03)); // tank
  g.add(K.box(0.06, 0.025, 0.1, K.matte(0x1c1c1c), 0.01, 0, 0.13, -0.06)); // seat
  g.add(rod([0, 0.1, 0.12], [0, 0.2, 0.09], 0.008, K.metal(0x999999, 0.3)));
  g.add(rod([-0.06, 0.2, 0.085], [0.06, 0.2, 0.085], 0.007, dk));
  g.add(K.at(K.sphere(0.018, K.glow(0xfff2c0, 1.5)), 0, 0.17, 0.125));
  // rider (seated, leaning forward)
  const { g: r, body } = soldier({ phase: 0.25, arms: 'swing', pack: false });
  r.scale.setScalar(0.95);
  r.position.set(0, 0.0, -0.04);
  // legs out to the pegs
  r.children.slice(0, 2).forEach((leg, i) => { leg.rotation.x = -1.2; leg.position.y = 0.15; });
  body.rotation.x = 0.35; body.position.y = 0.16;
  body.children.filter((c) => c.isGroup).forEach((a) => { a.rotation.x = -1.3; });
  r.position.y = -0.005;
  g.add(r);
  return g;
}

export function truck() {
  const g = K.group();
  const red = K.paint(RED, 0.4), redd = K.paint(REDD, 0.55), dk = K.paint(0x2c2e30, 0.5), canvas = K.cloth(0x8b2a1f);
  for (const z of [-0.22, 0.2]) for (const s of [-1, 1]) { const w = wheel(0.06, 0.05); w.position.set(s * 0.12, 0.06, z); g.add(w); }
  g.add(K.box(0.26, 0.05, 0.62, dk, 0.01, 0, 0.06, -0.01)); // chassis
  // cab
  g.add(K.box(0.27, 0.12, 0.16, red, 0.03, 0, 0.1, 0.19));
  g.add(K.box(0.25, 0.08, 0.12, red, 0.03, 0, 0.21, 0.17));
  g.add(K.box(0.23, 0.05, 0.01, K.glass(0x283844), 0.004, 0, 0.225, 0.233));
  for (const s of [-1, 1]) g.add(K.box(0.01, 0.05, 0.08, K.glass(0x283844), 0.003, s * 0.126, 0.225, 0.17));
  g.add(K.box(0.2, 0.04, 0.02, K.metal(0x2a2a2a), 0.006, 0, 0.11, 0.275)); // grille
  for (const s of [-1, 1]) g.add(K.at(K.sphere(0.016, K.glow(0xfff2c0, 1.6)), s * 0.09, 0.14, 0.277));
  // cargo bed with arched canvas
  g.add(K.box(0.28, 0.06, 0.38, redd, 0.01, 0, 0.11, -0.1));
  const cv = new THREE.CylinderGeometry(0.14, 0.14, 0.38, 20, 1, false, Math.PI / 2, Math.PI);
  cv.rotateX(Math.PI / 2);
  const cm = new THREE.Mesh(cv, new THREE.MeshStandardMaterial({ color: 0x8b2a1f, roughness: 0.95, map: K.grime(true), side: THREE.DoubleSide }));
  cm.position.set(0, 0.17, -0.1); cm.scale.set(1, 0.9, 1); g.add(cm);
  const endc = new THREE.Mesh(new THREE.CircleGeometry(0.14, 20, 0, Math.PI), K.cloth(0x6e2016)); endc.position.set(0, 0.17, -0.29); endc.rotation.y = Math.PI; endc.scale.set(1, 0.9, 1); g.add(endc);
  // canvas end + ribs
  for (const z of [-0.06, -0.15]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.141, 0.004, 6, 20, Math.PI), K.cloth(0x6e2016)); t.rotation.set(0, 0, 0); t.position.set(0, 0.17, z); t.scale.set(1, 0.9, 1); g.add(t); }
  return g;
}

export function tank(turretYaw = 0) {
  const g = K.group();
  const red = K.paint(0xb3211a, 0.5), redd = K.paint(0x7e1812, 0.55), dk = K.paint(0x2e3033, 0.6), steel = K.metal(0x55585c, 0.4);
  // tracks
  for (const s of [-1, 1]) {
    const tr = K.box(0.2, 0.2, 1.22, K.matte(0x262626, 0.85), 0.07, s * 0.36, 0.0, 0); g.add(tr);
    for (let i = 0; i < 6; i++) { const w = wheel(0.075, 0.03, K.metal(0x3a3c3e, 0.5)); w.position.set(s * 0.465, 0.09, -0.45 + i * 0.18); g.add(w); }
    // track pads
    for (let i = 0; i < 22; i++) g.add(K.box(0.205, 0.012, 0.03, K.metal(0x3a3a3a, 0.6), 0.003, s * 0.36, 0.198, -0.58 + i * 0.055));
    // fenders and armoured side skirts in panels
    g.add(K.box(0.24, 0.025, 1.24, redd, 0.008, s * 0.37, 0.205, 0));
    for (let i = 0; i < 5; i++) g.add(K.box(0.025, 0.11, 0.23, i % 2 ? red : redd, 0.006, s * 0.49, 0.1, -0.48 + i * 0.24));
    g.add(K.box(0.02, 0.012, 1.2, K.metal(0x2a2a2a), 0.003, s * 0.5, 0.215, 0));
  }
  // hull with sloped glacis
  const hs = new THREE.Shape();
  hs.moveTo(-0.6, 0.0); hs.lineTo(0.42, 0.0); hs.lineTo(0.64, 0.14); hs.lineTo(0.6, 0.2); hs.lineTo(0.28, 0.27); hs.lineTo(-0.62, 0.27); hs.lineTo(-0.66, 0.1); hs.lineTo(-0.6, 0.0);
  const hg = new THREE.ExtrudeGeometry(hs, { depth: 0.5, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 });
  hg.translate(0, 0, -0.25); hg.rotateY(-Math.PI / 2);
  const hull = new THREE.Mesh(hg, red); hull.position.y = 0.08; g.add(hull);
  g.add(K.box(0.5, 0.012, 0.6, dk, 0.004, 0, 0.36, -0.2)); // engine deck
  for (let i = 0; i < 5; i++) g.add(K.box(0.42, 0.012, 0.03, K.metal(0x222222), 0.003, 0, 0.37, -0.4 + i * 0.07));
  for (const s of [-1, 1]) g.add(K.at(K.sphere(0.03, K.glow(0xfff0c0, 1.2)), s * 0.2, 0.28, 0.66));
  // exhausts and tow hooks
  for (const s of [-1, 1]) { g.add(K.box(0.12, 0.05, 0.04, K.metal(0x2a2724, 0.6), 0.008, s * 0.15, 0.27, -0.66)); g.add(K.box(0.05, 0.04, 0.05, K.metal(0x333333), 0.008, s * 0.2, 0.12, 0.66)); }
  // turret
  const t = K.group(); t.position.set(0, 0.36, -0.05); t.rotation.y = turretYaw; g.add(t);
  const ts = new THREE.Shape();
  ts.moveTo(-0.24, -0.32); ts.lineTo(0.24, -0.32); ts.lineTo(0.3, 0.0); ts.lineTo(0.2, 0.3); ts.lineTo(-0.2, 0.3); ts.lineTo(-0.3, 0.0); ts.lineTo(-0.24, -0.32);
  const tg = new THREE.ExtrudeGeometry(ts, { depth: 0.13, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 3 });
  tg.rotateX(Math.PI / 2); tg.translate(0, 0.16, 0);
  const tm = new THREE.Mesh(tg, red); t.add(tm);
  t.add(K.box(0.2, 0.05, 0.12, K.paint(0x2e3033, 0.5), 0.01, 0.0, 0.17, -0.18)); // hatch base
  t.add(K.at(K.bcyl(0.06, 0.04, dk, 0.01), 0.1, 0.17, -0.1));
  t.add(K.box(0.14, 0.1, 0.08, dk, 0.015, 0, 0.03, 0.3)); // mantlet
  const gun = K.barrel(0.035, 0.85, steel, 18); gun.position.set(0, 0.085, 0.32); t.add(gun);
  const ev = K.barrel(0.05, 0.12, K.paint(0x2e3033, 0.5), 18); ev.position.set(0, 0.085, 0.62); t.add(ev);
  t.add(K.box(0.04, 0.04, 0.05, K.metal(0x222222), 0.006, 0.18, 0.2, 0.05));
  t.add(K.cyl(0.004, 0.004, 0.3, K.metal(0x999999), 6, -0.18, 0.18, -0.22));
  // turret roof panel, smoke dischargers, periscopes
  t.add(K.box(0.3, 0.012, 0.3, redd, 0.004, 0, 0.29, -0.04));
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const sd = K.barrel(0.014, 0.06, K.metal(0x2b2b2b)); sd.position.set(s * (0.22 + k * 0.02), 0.22, 0.12 + k * 0.03); sd.rotation.y = s * 0.6; t.add(sd); }
  for (const x of [-0.05, 0.05]) t.add(K.box(0.03, 0.025, 0.02, K.glass(0x6a8aa0), 0.004, x, 0.29, 0.14));
  // stowage boxes
  for (const s of [-1, 1]) t.add(K.box(0.06, 0.08, 0.2, K.paint(0x5a2a1f, 0.6), 0.01, s * 0.27, 0.05, -0.1));
  return g;
}

export const UNIT_TYPES = {
  rifleman: { build: rifleman, walk: true, win: 0.27 },
  scout: { build: bike, walk: false, win: 0.32 },
  heavy: { build: heavy, walk: true, win: 0.3 },
  shield: { build: shield, walk: true, win: 0.28 },
  truck: { build: truck, walk: false, win: 0.5 },
  bearer: { build: bearer, walk: true, win: 0.34 },
};
