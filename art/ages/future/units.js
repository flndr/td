// Future Age swarm: seven ordinary kinds, the champion (a two-legged walker) and the boss (the Harvester).
// Builders take a walk phase in [0, 1) and return a Group with its nose to +Z. All red team: red armour
// panels and red lights; graphite and dark glass for the parts between.
import * as K from '../../kit/index.js';
const { THREE, TEAM, TEAM_DARK, TEAM_LIGHT } = K;

const redA = () => K.paint(TEAM, { panels: 0, rough: 0.45, wear: 0.3, spec: 0.3 });
const redP = () => K.paint(TEAM, { panels: 0.1, rough: 0.45, wear: 0.3, spec: 0.3 });
const redD = () => K.paint(TEAM_DARK, { panels: 0, rough: 0.5, wear: 0.2, spec: 0.3 });
const gph = () => K.surface('plain', 0x2a2d31, { rough: 0.5, metal: 0.3, grime: 0.2, edge: 1.1, wear: 0 });
const visor = () => K.glass(0x1a2128);
const redL = (i = 2.2) => K.glow(0xff3a24, i);

/** Full helmet with a dark wrap-around visor (the trooper's head). */
function suitHelmet(mat) {
  return (head) => {
    const h = K.sphere(0.047, mat, 0, 0.006, -0.002, 16); h.scale.set(1, 0.95, 1.05); head.add(h);
    const v = K.box(0.07, 0.022, 0.03, visor(), 0.008, 0, -0.004, 0.03); head.add(v);
    head.add(K.box(0.014, 0.034, 0.05, mat, 0.006, 0, 0.03, -0.004)); // crest ridge
  };
}
/** Compact pulse carbine in the right hand. */
function carbine(hand, len = 0.2) {
  const r = K.group(); r.position.set(0, -0.01, 0.02); r.rotation.x = 1.0; hand.add(r);
  r.add(K.box(0.03, 0.04, len, gph(), 0.008, 0, -0.01, len * 0.2));
  r.add(K.box(0.032, 0.012, len * 0.4, redD(), 0.003, 0, 0.026, len * 0.1));
  r.add(K.at(K.sphere(0.011, redL(2.4)), 0, 0.01, len * 0.72));
  return r;
}

// mite: trooper in a light suit
export function trooper(phase = 0) {
  const h = K.humanoid({ phase, pose: 'carry', pack: false, headgear: suitHelmet(redA()), mats: { boots: gph(), gear: gph() } });
  // chest plate and a small power pack with a red light
  h.body.add(K.box(0.11, 0.07, 0.03, redP(), 0.012, 0, 0.03, 0.03));
  h.body.add(K.box(0.075, 0.08, 0.04, gph(), 0.012, 0, 0.02, -0.06));
  h.body.add(K.at(K.sphere(0.01, redL(2.6)), 0, 0.09, -0.08));
  carbine(h.handR, 0.2);
  return h.g;
}

/** Hover pad: a graphite disc with a red glowing emitter underneath (vehicles float above the ground). */
function hoverPad(r, y) {
  const g = K.group();
  g.add(K.at(K.cyl(r, r * 0.85, 0.025, gph(), 16), 0, y, 0));
  g.add(K.at(K.cyl(r * 0.7, r * 0.7, 0.004, redL(1.8), 16), 0, y - 0.004, 0));
  return g;
}

// runner: hover bike, the rider crouched over a sleek red hull
export function hoverBike() {
  const g = K.group();
  const r = redA(), rd = redD(), dk = gph();
  const hull = K.profile([[-0.2, 0.07], [0.12, 0.06], [0.22, 0.09], [0.2, 0.12], [0.06, 0.15], [-0.12, 0.15], [-0.22, 0.12]], 0.09, r, 0.02);
  g.add(hull);
  g.add(K.box(0.13, 0.03, 0.12, dk, 0.01, 0, 0.055, 0.1));
  g.add(K.box(0.13, 0.03, 0.12, dk, 0.01, 0, 0.055, -0.12));
  g.add(hoverPad(0.05, 0.055).translateZ(0.12));
  g.add(hoverPad(0.05, 0.055).translateZ(-0.12));
  for (const s of [-1, 1]) g.add(K.box(0.03, 0.02, 0.14, rd, 0.006, s * 0.065, 0.085, 0.1)); // fins
  g.add(K.box(0.07, 0.02, 0.1, dk, 0.008, 0, 0.15, -0.05)); // seat
  g.add(K.box(0.08, 0.035, 0.03, visor(), 0.008, 0, 0.13, 0.15)); // screen
  g.add(K.at(K.sphere(0.015, K.glow(0xfff2d8, 1.6)), 0, 0.1, 0.225));
  g.add(K.box(0.06, 0.012, 0.01, redL(2.6), 0.003, 0, 0.12, -0.222));
  const h = K.humanoid({ phase: 0.25, pose: 'swing', pack: false, stride: 0, headgear: suitHelmet(redA()), mats: { boots: gph(), gear: gph() } });
  h.g.position.set(0, 0.0, -0.05);
  h.legs.forEach((leg) => { leg.rotation.x = -1.3; });
  h.body.rotation.x = 0.6;
  h.armL.rotation.set(-1.15, 0, 0.12); h.armR.rotation.set(-1.15, 0, -0.12);
  g.add(h.g);
  return g;
}

// swarmling: a small hovering drone, red dome, three rotor rings and a red eye
export function drone(phase = 0) {
  const g = K.group();
  const y = 0.1 + Math.sin(phase * Math.PI * 2) * 0.012;
  const b = K.group(); b.position.y = y; b.rotation.x = 0.15; g.add(b);
  const body = K.sphere(1, redA(), 0, 0, 0, 16); body.scale.set(0.045, 0.032, 0.05); b.add(body);
  b.add(K.at(K.cyl(0.04, 0.03, 0.02, gph(), 14), 0, -0.035, 0));
  b.add(K.at(K.sphere(0.014, redL(2.8)), 0, 0.0, 0.046));
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2 + Math.PI / 2 + Math.PI / 3;
    const x = Math.cos(a) * 0.075, z = Math.sin(a) * 0.075;
    b.add(K.rod([0, 0, 0], [x, 0.005, z], 0.008, gph()));
    b.add(K.at(K.torus(0.03, 0.007, redD(), 16), x, 0.006, z));
    b.add(K.at(K.cyl(0.026, 0.026, 0.003, K.surface('plain', 0x3a3e44, { rough: 0.6 }), 12), x, 0.004, z));
  }
  return g;
}

// brute: heavy powered suit, head sunk between big shoulder plates, an arm cannon
export function exoSuit(phase = 0) {
  const pl = redP(), dk = gph();
  const h = K.humanoid({ phase, bulk: 1.5, pose: 'carry', pack: false, stride: 0.4, headgear: suitHelmet(redD()), mats: { top: pl, arms: redA(), bottom: K.paint(0x3a3c40, { panels: 0 }), boots: dk, gear: dk } });
  h.g.scale.setScalar(1.22);
  h.body.add(K.box(0.19, 0.1, 0.12, pl, 0.024, 0, 0.03, 0.01));
  h.body.add(K.box(0.12, 0.11, 0.06, dk, 0.016, 0, 0.02, -0.08)); // power pack
  for (const s of [-1, 1]) {
    h.body.add(K.box(0.075, 0.055, 0.1, redA(), 0.02, s * 0.1, 0.11, 0));
    h.body.add(K.at(K.sphere(0.011, redL(2.4)), s * 0.03, 0.1, -0.115));
  }
  h.head.position.y -= 0.02;
  const gn = K.group(); gn.position.set(0, -0.02, 0.0); gn.rotation.x = 1.0; h.handR.add(gn);
  gn.add(K.box(0.05, 0.05, 0.2, dk, 0.012, 0, -0.01, 0.04));
  gn.add(K.at(K.bcyl(0.03, 0.03, redA(), 0.006), 0, -0.03, 0.04));
  const muz = K.barrel(0.018, 0.03, redL(2.2), 12); muz.position.set(0, 0.015, 0.14); gn.add(muz);
  h.handL.add(K.box(0.04, 0.04, 0.04, dk, 0.01, 0, -0.02, 0));
  return h.g;
}

// shield: trooper behind a projected red energy panel from a forearm emitter
export function shieldTrooper(phase = 0) {
  const h = K.humanoid({ phase, pose: 'shield', pack: false, headgear: suitHelmet(redA()), mats: { boots: gph(), gear: gph() } });
  h.body.add(K.box(0.11, 0.07, 0.03, redP(), 0.012, 0, 0.03, 0.03));
  const s = K.group(); s.position.set(0.04, -0.02, 0.06); s.rotation.x = 1.25; h.handL.add(s);
  s.add(K.box(0.05, 0.03, 0.04, gph(), 0.008, 0, -0.03, -0.01)); // emitter
  const geo = new THREE.CylinderGeometry(0.2, 0.2, 0.26, 20, 1, true, -0.55, 1.1);
  const pane = new THREE.Mesh(geo, K.glass(0x9a2a22, { emissive: 0xb02418, emissiveIntensity: 0.55, side: THREE.DoubleSide }));
  pane.position.set(0, -0.15, -0.19); s.add(pane);
  for (const y of [-0.13, 0.13]) { const e = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.006, 6, 20, 1.1), redL(2.6)); e.rotation.set(Math.PI / 2, 0, Math.PI / 2 - 0.55); e.position.set(0, -0.15 + y, -0.19); s.add(e); }
  const p = K.box(0.024, 0.03, 0.09, gph(), 0.005, 0, -0.01, 0.04); p.rotation.x = 1.0; h.handR.add(p);
  return h.g;
}

// splitter: an open hover carrier pod with four troopers visible inside
export function carrier() {
  const g = K.group();
  const r = redP(), rd = redD(), dk = gph();
  const y0 = 0.07;
  // tub: an oval wall around an open bay
  const outer = [], inner = [];
  for (let i = 0; i <= 28; i++) { const a = i / 28 * Math.PI * 2; outer.push([Math.cos(a) * 0.16, Math.sin(a) * 0.29]); inner.push([Math.cos(a) * 0.12, Math.sin(a) * 0.24]); }
  const shape = new THREE.Shape(outer.map(([x, z]) => new THREE.Vector2(x, -z)));
  shape.holes.push(new THREE.Path(inner.slice().reverse().map(([x, z]) => new THREE.Vector2(x, -z))));
  const tg = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 12 });
  tg.rotateX(-Math.PI / 2); tg.computeVertexNormals();
  const tub = new THREE.Mesh(tg, r); tub.position.y = y0 + 0.012; g.add(tub);
  const floor = K.extrude(outer.map(([x, z]) => [x * 0.95, z * 0.95]), 0.04, dk, 0.01); floor.position.y = y0 - 0.02; g.add(floor);
  // nose and stern
  g.add(K.box(0.2, 0.04, 0.05, rd, 0.012, 0, y0 + 0.07, 0.27));
  g.add(K.box(0.18, 0.012, 0.012, K.glow(0xfff2d8, 1.4), 0.003, 0, y0 + 0.09, 0.298));
  g.add(K.box(0.14, 0.012, 0.01, redL(2.6), 0.003, 0, y0 + 0.08, -0.295));
  for (const z of [0.17, -0.17]) for (const sx of [-1, 1]) g.add(hoverPad(0.045, y0 - 0.04).translateX(sx * 0.09).translateZ(z));
  // passengers: helmeted troopers, chest up
  for (const [x, z] of [[-0.055, 0.12], [0.055, 0.12], [-0.055, -0.02], [0.055, -0.02], [0, -0.15]]) {
    const p = K.group(); p.position.set(x, y0 + 0.02, z); g.add(p);
    p.add(K.box(0.075, 0.09, 0.055, redA(), 0.016, 0, 0, 0));
    const hd = K.group(); hd.position.set(0, 0.12, 0); p.add(hd); suitHelmet(redA())(hd);
  }
  return g;
}

// healer: field technician with a beacon mast on the back pack and a repair wand
export function technician(phase = 0) {
  const white = K.paint(0xd6d6d0, { panels: 0, rough: 0.5 });
  const h = K.humanoid({ phase, pose: 'swing', pack: false, headgear: suitHelmet(white), mats: { boots: gph(), gear: gph() } });
  h.body.add(K.box(0.1, 0.11, 0.06, gph(), 0.014, 0, 0.0, -0.068));
  h.body.add(K.box(0.104, 0.022, 0.064, white, 0.004, 0, 0.07, -0.068));
  h.body.add(K.rod([0.03, 0.1, -0.08], [0.03, 0.26, -0.09], 0.007, gph()));
  h.body.add(K.at(K.sphere(0.02, redL(3.2)), 0.03, 0.27, -0.09));
  h.body.add(K.at(K.cyl(0.024, 0.02, 0.008, gph(), 10), 0.03, 0.245, -0.09));
  for (const a of [h.armL, h.armR]) a.add(K.box(0.04, 0.02, 0.044, white, 0.004, 0, -0.05, 0));
  const w = K.group(); w.rotation.x = 1.1; h.handR.add(w);
  w.add(K.box(0.018, 0.018, 0.1, gph(), 0.004, 0, 0, 0.03));
  w.add(K.at(K.sphere(0.012, redL(2.4)), 0, 0.009, 0.085));
  return h.g;
}

// champion: a two-legged walker. A compact armoured cab with a dark canopy rides between two big hip
// actuators; forward-kneed legs stand clear of the hull on both sides; cannons under the cab.
export function walker(phase = 0) {
  const g = K.group();
  const r = redP(), ra = redA(), rd = redD(), dk = gph(), jt = K.steel(0x55595e);
  const s0 = Math.sin(phase * Math.PI * 2), c0 = Math.cos(phase * Math.PI * 2);
  const hipY = 0.36, bob = Math.abs(c0) * 0.012, HX = 0.22;
  for (const side of [-1, 1]) {
    const leg = K.group(); leg.position.set(side * HX, hipY, 0); g.add(leg);
    const sw = side * s0 * 0.42, lift = Math.max(0, side * c0) * 0.45;
    leg.rotation.x = sw - lift * 0.4 - 0.25;
    leg.add(K.box(0.075, 0.18, 0.085, ra, 0.02, 0, -0.18, 0.0));
    leg.add(K.box(0.08, 0.05, 0.07, rd, 0.012, 0, -0.1, 0.035));
    const knee = K.group(); knee.position.set(0, -0.17, 0.0); knee.rotation.x = lift * 1.0 + 0.5; leg.add(knee);
    knee.add(K.at(K.sphere(0.042, jt), 0, 0, 0));
    knee.add(K.box(0.06, 0.18, 0.065, dk, 0.014, 0, -0.18, 0));
    knee.add(K.box(0.074, 0.08, 0.04, ra, 0.014, 0, -0.08, 0.035)); // shin guard
    const ft = K.group(); ft.position.set(0, -0.18, 0); ft.rotation.x = -(sw - lift * 0.4 - 0.25) - (lift + 0.5); knee.add(ft);
    ft.add(K.box(0.1, 0.03, 0.17, dk, 0.012, 0, -0.012, 0.035));
    ft.add(K.box(0.1, 0.014, 0.05, ra, 0.004, 0, 0.016, 0.09));
  }
  const hull = K.group(); hull.position.y = hipY + bob; g.add(hull);
  // hip actuators outside the cab
  for (const side of [-1, 1]) {
    const act = K.barrel(0.075, 0.1, jt, 18); act.rotation.y = Math.PI / 2 * side; act.position.set(side * 0.13, 0.02, 0); hull.add(act);
    const cap = K.barrel(0.06, 0.02, ra, 18); cap.rotation.y = Math.PI / 2 * side; cap.position.set(side * 0.23, 0.02, 0); hull.add(cap);
  }
  hull.add(K.box(0.24, 0.08, 0.2, dk, 0.02, 0, -0.04, 0));
  hull.add(K.profile([[-0.2, 0.0], [0.16, 0.0], [0.26, 0.06], [0.2, 0.15], [-0.14, 0.17], [-0.21, 0.1]], 0.24, r, 0.02).translateY(0.03));
  hull.add(K.box(0.14, 0.05, 0.16, visor(), 0.02, 0, 0.17, 0.02)); // canopy
  hull.add(K.box(0.2, 0.03, 0.1, ra, 0.012, 0, 0.19, -0.13));
  hull.add(K.box(0.12, 0.012, 0.012, redL(2.6), 0.003, 0, 0.11, 0.235));
  // twin cannons slung under the cab
  for (const side of [-1, 1]) {
    const b = K.barrel(0.024, 0.24, dk, 12); b.position.set(side * 0.06, -0.03, 0.05); hull.add(b);
    hull.add(K.at(K.sphere(0.013, redL(2.4)), side * 0.06, -0.03, 0.3));
  }
  hull.add(K.at(K.vent(0.12, 0.04, 0.06, dk, jt), 0, 0.21, -0.18));
  return g;
}

// boss: the Harvester, a six-legged alien bio-mechanical walker: mandibled head, segmented carapace
export function harvester(phase = 0) {
  const g = K.group();
  const shellR = K.paint(0xb3211a, { panels: 0, rough: 0.45, wear: 0.2, edge: 1.3, spec: 0.3 }), shellD = K.paint(0x7e1812, { panels: 0, rough: 0.45, wear: 0.2, spec: 0.3 });
  const flesh = K.surface('hide', 0x3a2228, { rough: 0.6, grime: 0.2, c2: 0x23161b, edge: 0.6, wear: 0 });
  const al = K.surface('bronze', 0x4f4a6e, { rough: 0.3, metal: 1, grime: 0.1, c2: 0x3c7c7a, edge: 1.4, wear: 0 });
  const bone = K.bone(0xcabfa4);
  const ph = phase * Math.PI * 2;
  const bodyY = 0.42 + Math.abs(Math.cos(ph)) * 0.015;
  const body = K.group(); body.position.y = bodyY; g.add(body);
  const dark = K.surface('panels', 0x2c2a30, { rough: 0.45, metal: 0.5, grime: 0.2, size: 0.07, edge: 1.2, wear: 0 });
  const half = (seg) => new THREE.SphereGeometry(1, seg, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
  // underside: dark flesh core along the length
  const core = K.sphere(1, flesh, 0, -0.02, -0.08, 22); core.scale.set(0.24, 0.15, 0.6); body.add(core);
  // abdomen: uneven faceted carapace plates with flesh showing in the gaps; one plate is a machine plate
  const plates = [[-0.12, 0.32, 0.0, 0.05, shellR], [-0.23, 0.3, 0.015, -0.06, shellD], [-0.33, 0.28, -0.01, 0.08, shellR], [-0.45, 0.25, 0.02, -0.04, dark], [-0.55, 0.2, 0.0, 0.1, shellR], [-0.64, 0.15, -0.015, 0.0, shellD]];
  plates.forEach(([z, rr, x, rz, m], i) => {
    const seg = new THREE.Mesh(half(i % 2 ? 9 : 11), m);
    seg.scale.set(rr, rr * 0.72, 0.07 + (i % 3) * 0.012); seg.position.set(x, 0.0 - i * 0.008, z); seg.rotation.set(-0.28, 0, rz); body.add(seg);
  });
  // a torn plate on the right flank: raw flesh with a bone spur
  body.add(K.at(K.sphere(0.06, flesh, 0, 0, 0, 10), 0.21, 0.05, -0.33));
  body.add(K.taper([[0.2, 0.08, -0.33], [0.27, 0.16, -0.36]], 0.02, 0.003, bone, 4, 6));
  // a machine pod clamped to the left flank, tubes running into the body
  const pod = K.barrel(0.06, 0.24, dark, 12); pod.position.set(-0.25, 0.07, -0.45); body.add(pod);
  for (const z of [-0.4, -0.3]) body.add(K.at(K.torus(0.064, 0.01, al, 12), -0.25, 0.07, z).rotateX(Math.PI / 2));
  body.add(K.tube([[-0.25, 0.12, -0.26], [-0.18, 0.18, -0.2], [-0.08, 0.17, -0.12]], 0.015, al));
  body.add(K.at(K.sphere(0.022, K.glow(0xff3a24, 2.4)), -0.25, 0.07, -0.205));
  // spine: alloy plates and uneven spikes
  [[-0.12, 0.045], [-0.23, 0.03], [-0.34, 0.06], [-0.55, 0.035]].forEach(([z, h], i) => {
    const top = 0.22 - i * 0.025;
    body.add(K.box(0.06, 0.03, 0.07, al, 0.01, 0.01 * (i % 2), top - 0.02, z));
    body.add(K.taper([[0, top, z], [0.01 * (i - 1), top + h, z - 0.04]], 0.02, 0.003, bone, 4, 6));
  });
  for (let i = 0; i < 3; i++) body.add(K.at(K.sphere(0.018, K.glow(0xff3a24, 2.2)), 0.1 - i * 0.012, 0.18 - i * 0.03, -0.2 - i * 0.16));
  // thorax: a heavier faceted plate with an alloy collar in front
  const th = new THREE.Mesh(half(10), shellR);
  th.scale.set(0.3, 0.21, 0.2); th.position.set(0, 0.0, 0.1); body.add(th);
  body.add(K.box(0.2, 0.04, 0.12, dark, 0.012, -0.03, 0.17, 0.08));
  const collar = K.torus(0.13, 0.03, al, 16); collar.rotation.x = Math.PI / 2; collar.position.set(0, 0.0, 0.3); body.add(collar);
  // head: a dark armoured skull clearly set off from the red body, red cheek plates, bone mandibles
  const head = K.group(); head.position.set(0, -0.01, 0.42); head.rotation.x = 0.12; body.add(head);
  const hs = K.sphere(1, dark, 0, 0, 0, 12); hs.scale.set(0.15, 0.11, 0.15); head.add(hs);
  const crest = new THREE.Mesh(half(8), shellD); crest.scale.set(0.1, 0.08, 0.13); crest.position.set(0, 0.04, -0.02); head.add(crest);
  for (const s of [-1, 1]) {
    const ch = K.box(0.05, 0.07, 0.12, shellR, 0.02, s * 0.13, -0.04, 0.02); ch.rotation.z = s * 0.3; head.add(ch);
    head.add(K.at(K.sphere(0.026, K.glow(0xff4a2a, 2.8)), s * 0.065, 0.06, 0.1));
    head.add(K.at(K.sphere(0.016, K.glow(0xff4a2a, 2.2)), s * 0.11, 0.035, 0.08));
    const open = 0.12 + 0.08 * Math.sin(ph * 2);
    head.add(K.taper([[s * 0.09, -0.03, 0.09], [s * (0.18 + open * 0.3), -0.04, 0.22], [s * (0.08 + open * 0.2), -0.05, 0.36]], 0.035, 0.006, bone, 14, 8));
    head.add(K.taper([[s * 0.05, -0.06, 0.11], [s * 0.08, -0.08, 0.19], [s * 0.04, -0.09, 0.24]], 0.016, 0.004, bone, 10, 6));
  }
  // a sensor stalk on the right side of the head only
  head.add(K.taper([[0.08, 0.07, -0.02], [0.14, 0.18, -0.06], [0.2, 0.22, -0.02]], 0.014, 0.006, al, 8, 6));
  head.add(K.at(K.sphere(0.02, K.glow(0xff4a2a, 2.4)), 0.2, 0.22, -0.02));
  // six legs, tripod gait: (front-left, mid-right, rear-left) against the others
  const legZ = [0.2, 0.0, -0.22];
  legZ.forEach((z, k) => {
    for (const s of [-1, 1]) {
      const grp = ((k % 2 === 0) === (s < 0)) ? 0 : 1;
      const sw = Math.sin(ph + grp * Math.PI), lift = Math.max(0, Math.cos(ph + grp * Math.PI));
      const hip = K.group(); hip.position.set(s * 0.2, bodyY - 0.03, z); g.add(hip);
      hip.rotation.y = s * (k - 1) * -0.45 + sw * 0.28 * s * -1;
      hip.add(K.at(K.sphere(0.045, al), 0, 0, 0));
      const up = [s * 0.4, 0.24 + lift * 0.08, 0], kn = [s * 0.7, -bodyY + 0.03 + lift * 0.07, 0];
      hip.add(K.taper([[0, 0, 0], [s * 0.2, 0.18 + lift * 0.04, 0], up], 0.055, 0.038, shellR, 10, 8));
      hip.add(K.at(K.sphere(0.042, al), ...up));
      hip.add(K.taper([up, [s * 0.6, 0.06 + lift * 0.06, 0], kn], 0.036, 0.012, flesh, 12, 8));
      hip.add(K.taper([up, [s * 0.52, 0.18 + lift * 0.06, 0], [s * 0.6, 0.06 + lift * 0.06, 0]], 0.042, 0.02, shellD, 8, 8));
      hip.add(K.taper([[s * 0.66, -bodyY + 0.12 + lift * 0.07, 0], kn], 0.016, 0.004, bone, 4, 6));
    }
  });
  return g;
}

export const UNITS = {
  mite: { name: 'Trooper', build: trooper, frames: 4, stride: 0.42, size: 0.27 },
  runner: { name: 'Hover Bike', build: hoverBike, frames: 1, stride: 1, size: 0.3 },
  swarmling: { name: 'Swarm Drone', build: drone, frames: 4, stride: 0.36, size: 0.2 },
  brute: { name: 'Exo-Suit', build: exoSuit, frames: 4, stride: 0.44, size: 0.34 },
  shield: { name: 'Shield Trooper', build: shieldTrooper, frames: 4, stride: 0.4, size: 0.3 },
  splitter: { name: 'Hover Carrier', build: carrier, frames: 1, stride: 1, size: 0.46 },
  healer: { name: 'Field Technician', build: technician, frames: 4, stride: 0.42, size: 0.27 },
  champion: { name: 'Walker', build: walker, frames: 4, stride: 0.7, size: 0.55, quality: 1, ss: 3 },
};
export const BOSS = { name: 'Harvester', build: harvester, frames: 4, stride: 1.1, size: 1.0 };
