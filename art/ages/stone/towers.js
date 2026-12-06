// The four Stone Age tower forms. Each builder: ({ aim, t }) -> { root, turn?, anim?, muzzles? }.
// Units: tiles. +Z = front, y up. Materials: hide, wood, bone, rough stone, rope; the role colour is
// dyed cloth, paint and feathers.
import * as K from '../../kit/index.js';
import { pad, rockMat, hideMat, woodMat, boneMat, ropeMat, stoneLump, stoneRing, stonePile, featherFan, boneRod, rib } from './lib.js';
const { THREE, ROLE, ROLE_PAINT } = K;

const dye = (role, o = {}) => K.cloth(ROLE_PAINT[role], { grime: 0.3, side: THREE.FrontSide, ...o });
const daub = (role) => K.paint(ROLE_PAINT[role], { panels: 0, rough: 0.85, wear: 0.3 });
const bright = (role) => K.paint(ROLE[role], { panels: 0, rough: 0.7 });

// ---------------------------------------------------------------- Sling Thrower (Shooter, cyan)
// A hunter on a flat rock platform, sling cocked above his head, a heap of sling stones at his feet.
export function slingThrower() {
  const root = K.group(pad('shooter'));
  // the flat rock platform, a slab with a dyed hide mat on it
  const slab = K.lumpy(new THREE.CylinderGeometry(0.23, 0.29, 0.15, 12, 2), 0.035, 6, 3, 1);
  const sm = new THREE.Mesh(slab, rockMat(0x80776a)); sm.position.y = 0.055 + 0.075; root.add(sm);
  const top = 0.205;
  root.add(K.at(K.bcyl(0.14, 0.012, K.hide(ROLE_PAINT.shooter, { c2: 0x2a6a74 }), 0.004, 20), 0, top - 0.006, -0.02));
  root.add(K.at(stonePile(5, 0.08, 10, 0.036, rockMat(0x8c8270)), 0.25, 0.05, 0.16));
  root.add(K.at(stonePile(9, 0.05, 4, 0.03), -0.2, 0.05, 0.22));
  // a spare spear leaning on the slab, painted cyan at the binding
  root.add(K.rod([-0.25, 0.06, -0.1], [-0.12, 0.5, -0.2], 0.009, woodMat(0x7a5a3a)));
  root.add(K.rod([-0.135, 0.45, -0.19], [-0.115, 0.52, -0.2], 0.014, daub('shooter')));

  // the hunter turns (faces +Z)
  const turn = K.group(); turn.position.set(0, top, 0); root.add(turn);
  const skin = K.surface('plain', 0xa8785a, { rough: 0.7, grime: 0.15, edge: 0.6, wear: 0 });
  const h = K.humanoid({
    phase: 0.25, stride: 0.35, pose: 'raise', height: 1.75,
    mats: { skin, arms: skin, top: hideMat(0x6a4c32), bottom: hideMat(0x54402c), boots: hideMat(0x4a3a2a), gear: dye('shooter') },
    headgear: (hd) => {
      const hair = K.dome(0.04, K.fur(0x2a2018), 14, 0.6); hair.position.set(0, 0.0, -0.006); hd.add(hair);
      const fan = featherFan(3, 0.07, [bright('shooter'), dye('shooter')], 1.0, -0.5); fan.position.set(0, 0.02, -0.03); hd.add(fan);
    },
  });
  turn.add(h.g);
  // cyan cape over the shoulders and a cyan sash: the role colour at phone size
  const capeG = new THREE.LatheGeometry([[0.07, -0.07], [0.074, 0.0], [0.07, 0.08], [0.055, 0.13], [0.035, 0.145]].map(([r, y]) => new THREE.Vector2(r, y)), 12, Math.PI * 0.55, Math.PI * 0.9);
  const cape = new THREE.Mesh(capeG, dye('shooter', { side: THREE.DoubleSide })); cape.scale.set(1.05, 1, 0.75); cape.position.z = -0.008; h.body.add(cape);
  h.body.add(K.at(K.torus(0.05, 0.016, K.fur(0x5a4632), 14), 0, 0.125, 0));
  const sash = K.box(0.03, 0.15, 0.086, dye('shooter'), 0.006, 0.0, -0.06, 0); sash.rotation.z = 0.7; h.body.add(sash);
  // left arm points at the target
  h.armL.rotation.set(-1.45, 0, 0.12);
  // the sling: two cords from the raised right hand to a cyan pouch with a stone, swung back
  const sl = K.group(); h.handR.add(sl);
  const rope = ropeMat();
  sl.add(K.tube([[0, 0, 0], [0.0, -0.05, -0.04], [0.0, -0.09, -0.1]], 0.004, rope, 10, 5));
  sl.add(K.tube([[0, 0, 0], [0.012, -0.06, -0.03], [0.01, -0.1, -0.09]], 0.004, rope, 10, 5));
  const pouch = K.sphere(0.034, dye('shooter'), 0.004, -0.1, -0.11, 12); pouch.scale.set(1, 0.7, 1.2); sl.add(pouch);
  sl.add(K.sphere(0.02, rockMat(0x9a8e7a), 0.004, -0.09, -0.115, 10));
  const mz = K.muzzle(turn, 0.1, 0.7, 0.1);
  return { root, turn, muzzles: [mz] };
}

// ---------------------------------------------------------------- Rock Thrower (Bombard, blue)
// A log lever lashed between two forked posts over a heap of boulders; a blue hide cup with a boulder
// at the long end, a net of stones as the counterweight. The frame turns on the heap.
export function rockThrower() {
  const root = K.group(pad('bombard'));
  root.add(K.at(stoneRing(0.35, 10, 0.055, 4, 0, rockMat(0x5a5348)), 0, 0.05, 0));
  // the boulder heap (fulcrum), static and round
  const heap = stonePile(11, 0.17, 9, 0.075, rockMat(0x5e574c));
  heap.position.y = 0.04; root.add(heap);

  const wood = woodMat(0x5e4028), rope = ropeMat(), blue = dye('bombard'), blueP = daub('bombard');
  // a cairn of balanced flat stones at the back, every other one daubed blue (vertical silhouette)
  const cairn = K.group(); cairn.position.set(-0.27, 0.05, -0.2); root.add(cairn);
  let cy = 0;
  [[0.075, 0.06], [0.066, 0.055], [0.058, 0.05], [0.05, 0.05], [0.04, 0.045], [0.03, 0.04]].forEach(([r, h], i) => {
    const m = stoneLump(41 + i, r, h / r, i % 2 ? blueP : rockMat([0x6e665a, 0x7a7062][i % 2 ? 1 : 0]));
    m.position.y = cy + h * 0.85; m.position.x = (i % 3 - 1) * 0.008; cy += h * 1.62; cairn.add(m);
  });
  const turn = K.group(); turn.position.set(0, 0.06, 0); root.add(turn);
  const PY = 0.37; // pivot height
  // forked posts either side, standing in the heap, with blue-painted bands
  for (const s of [-1, 1]) {
    turn.add(K.rod([s * 0.17, 0.0, -0.03], [s * 0.13, PY - 0.01, 0.0], 0.036, wood));
    turn.add(K.rod([s * 0.13, PY - 0.03, 0.0], [s * 0.13, PY + 0.07, 0.045], 0.017, wood));
    turn.add(K.rod([s * 0.13, PY - 0.03, 0.0], [s * 0.13, PY + 0.07, -0.045], 0.017, wood));
    turn.add(K.at(K.cyl(0.036, 0.036, 0.05, blueP, 10), s * 0.145, 0.13, -0.015));
  }
  // axle log across the forks, lashed with rope
  const ax = K.barrel(0.026, 0.36, wood, 10); ax.rotation.y = Math.PI / 2; ax.position.set(-0.18, PY, 0); turn.add(ax);
  for (const s of [-1, 1]) turn.add(K.at(K.cyl(0.034, 0.034, 0.04, rope, 10), s * 0.13, PY - 0.02, 0));
  // the lever: long end forward and up (the throwing cup), short end back and down (counterweight)
  const arm = K.group(); arm.position.set(0, PY + 0.02, 0); arm.rotation.x = -0.32; turn.add(arm);
  const beam = K.barrel(0.046, 0.86, wood, 10, 0.034); beam.position.z = -0.28; arm.add(beam);
  for (const z of [0.1, 0.3]) { const b = K.barrel(0.05, 0.06, blue, 10); b.position.z = z; arm.add(b); }
  // throwing cup of blue hide on the long end, with a boulder in it
  const cup = K.lathe([[0.0, 0.0], [0.07, 0.004], [0.11, 0.04], [0.118, 0.075], [0.11, 0.08]], K.hide(ROLE_PAINT.bombard, { c2: 0x23365e }), 16);
  cup.position.set(0, 0.02, 0.52); arm.add(cup);
  arm.add(K.at(stoneLump(31, 0.08, 0.85, rockMat(0x8a7f6c)), 0, 0.04, 0.52));
  // counterweight: stones in a rope net at the short end
  const cw = K.group(); cw.position.set(0, -0.03, -0.26); arm.add(cw);
  cw.add(K.at(stonePile(17, 0.07, 6, 0.05), 0, -0.08, 0));
  for (const a of [0, 1, 2, 3]) { const an = a / 4 * Math.PI * 2 + 0.4; cw.add(K.tube([[0, 0.02, 0], [Math.cos(an) * 0.08, -0.04, Math.sin(an) * 0.08], [Math.cos(an) * 0.06, -0.1, Math.sin(an) * 0.06]], 0.006, rope, 8, 5)); }
  const mz = K.muzzle(arm, 0, 0.12, 0.52);
  return { root, turn, muzzles: [mz] };
}

// ---------------------------------------------------------------- Tar Pit (Snare, ice blue)
// A black, sticky pool in a ring of stones; ribs and long bones stick out at the rim; two stakes carry
// ice-blue strips of dyed hide. The tar bubbles slowly (idle loop).
export function tarPit({ t = 0 } = {}) {
  const root = K.group(pad('snare', { h: 0.04 }));
  const tar = K.surface('plain', 0x0e0f11, { rough: 0.14, metal: 0.1, grime: 0.05, physical: true, clearcoat: 1, edge: 0.3, wear: 0 });
  // the pool: a shallow, slightly domed black disc with a crusted rim
  root.add(K.at(K.lathe([[0, 0], [0.31, 0], [0.3, 0.025], [0.24, 0.032], [0, 0.036]], K.surface('plain', 0x24211c, { rough: 0.6, grime: 0.6 }), 32), 0, 0.04, 0));
  const pool = K.lumpy(new THREE.CircleGeometry(0.27, 40, 0, Math.PI * 2), 0.0, 1, 2, 1);
  const pm = new THREE.Mesh(pool, tar); pm.rotation.x = -Math.PI / 2; pm.position.y = 0.077; root.add(pm);
  for (const [x, z, r] of [[-0.08, 0.05, 0.05], [0.1, -0.08, 0.04], [0.06, 0.12, 0.03]]) { const d = K.sphere(r, tar, x, 0.077, z, 16); d.scale.y = 0.18; root.add(d); }
  // ring of stones, a few daubed with ice-blue handprint bands
  root.add(K.at(stoneRing(0.33, 11, 0.06, 7, 0, rockMat(0x5c554a)), 0, 0.04, 0));
  for (const a of [0.6, 2.4, 4.2]) root.add(K.at(K.box(0.05, 0.03, 0.05, daub('snare'), 0.012), Math.cos(a) * 0.335, 0.115, Math.sin(a) * 0.335));
  // bones: ribs rising out of the tar, a long bone and a tusk on the rim
  const bm = boneMat();
  const cage = K.group(); cage.position.set(-0.03, 0, -0.03); cage.rotation.y = 0.5; root.add(cage);
  for (let i = 0; i < 4; i++) { const x = -0.11 + i * 0.07, hh = 1 - Math.abs(i - 1.5) * 0.12; cage.add(K.taper([[x, 0.07, -0.08], [x, 0.07 + 0.15 * hh, -0.03], [x, 0.07 + 0.17 * hh, 0.05], [x, 0.07 + 0.1 * hh, 0.11]], 0.018, 0.007, bm, 14, 6)); }
  cage.add(boneRod([-0.16, 0.075, -0.085], [0.14, 0.075, -0.085], 0.018, bm));
  root.add(boneRod([0.1, 0.12, 0.22], [0.3, 0.12, 0.04], 0.02, bm));
  root.add(K.taper([[-0.28, 0.11, 0.14], [-0.17, 0.2, 0.24], [-0.04, 0.19, 0.28]], 0.03, 0.008, bm, 14, 8));
  // two stakes with ice-blue strips (the role colour, and a silhouette above the low ring)
  const wood = woodMat(0x5e4630);
  for (const [x, z, lean] of [[-0.25, -0.2, 0.12], [0.23, -0.22, -0.1]]) {
    const st = K.group(); st.position.set(x, 0.04, z); st.rotation.z = lean; root.add(st);
    st.add(K.cyl(0.02, 0.026, 0.55, wood, 8));
    st.add(K.at(K.cyl(0.0, 0.02, 0.05, wood, 8), 0, 0.55, 0));
    for (let k = 0; k < 3; k++) {
      const s = K.box(0.045, 0.24 - k * 0.05, 0.008, dye('snare', { side: THREE.DoubleSide }), 0.003, 0.0, 0.26 + k * 0.03, 0.025);
      s.rotation.set(0.1, k * 0.9 - 0.9, 0.15 * (k - 1)); st.add(s);
    }
    st.add(K.at(K.cyl(0.03, 0.03, 0.05, bright('snare'), 8), 0, 0.46, 0));
  }
  // idle: three bubbles that swell and burst at different times
  const anim = K.group(); root.add(anim);
  for (const [x, z, ph, R] of [[-0.02, 0.0, 0, 0.05], [0.12, 0.05, 0.4, 0.038], [-0.12, 0.12, 0.7, 0.032]]) {
    const u = (t + ph) % 1;
    if (u < 0.8) {
      const r = R * (0.25 + u / 0.8 * 0.75);
      const b = K.sphere(r, tar, x, 0.077, z, 16); b.scale.y = 0.55 + u * 0.4; anim.add(b);
    } else {
      // burst: a low ring of splashes
      const k = (u - 0.8) / 0.2;
      anim.add(K.at(K.torus(R * (0.8 + k * 0.6), 0.008 * (1 - k * 0.5), tar, 16), x, 0.08, z));
    }
  }
  return { root, anim, muzzles: [K.muzzle(root, 0, 0.1, 0)] };
}

// ---------------------------------------------------------------- Forager's Hut (Treasury, gold)
// A hide tent on crossed poles with a gold-dyed band, baskets of gathered food with gold rims and a
// drying rack with hanging strips. Does not aim.
export function foragersHut() {
  const root = K.group(pad('treasury', { r: 0.43 }));
  const wood = woodMat(0x6e5236), hd = hideMat(0x9a7a56, { c2: 0x6e5236 }), gold = dye('treasury'), goldP = daub('treasury');
  const tx = -0.06, tz = -0.07;
  // tent cone
  const tent = K.lathe([[0.3, 0], [0.28, 0.09], [0.21, 0.27], [0.12, 0.45], [0.045, 0.6], [0.02, 0.62]], hd, 9);
  tent.position.set(tx, 0.055, tz); root.add(tent);
  // stitched seams as dark ridges
  for (let i = 0; i < 9; i++) { const a = (i + 0.5) / 9 * Math.PI * 2; root.add(K.rod([tx + Math.cos(a) * 0.298, 0.06, tz + Math.sin(a) * 0.298], [tx + Math.cos(a) * 0.03, 0.67, tz + Math.sin(a) * 0.03], 0.008, wood, 5)); }
  // gold-dyed bands and painted zigzag
  root.add(K.at(K.lathe([[0.28, 0.07], [0.233, 0.21], [0.236, 0.215], [0.283, 0.075]], gold, 9), tx, 0.057, tz));
  root.add(K.at(K.lathe([[0.177, 0.33], [0.143, 0.42], [0.146, 0.425], [0.18, 0.335]], goldP, 9), tx, 0.057, tz));
  // poles crossing above the smoke hole
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.3; root.add(K.rod([tx + Math.cos(a) * 0.02, 0.62, tz + Math.sin(a) * 0.02], [tx - Math.cos(a) * 0.07, 0.8, tz - Math.sin(a) * 0.07], 0.011, wood, 6)); }
  // gold feathers tied at the top
  const fan = featherFan(3, 0.07, [goldP, K.paint(ROLE.treasury, { panels: 0, rough: 0.6 })], 1.4, 0.2); fan.position.set(tx, 0.74, tz + 0.01); root.add(fan);
  // door flap: a dark opening facing the front-right
  const door = K.lathe([[0.0, 0], [0.09, 0], [0.04, 0.2], [0.0, 0.22]], K.surface('plain', 0x1c1612, { rough: 1, grime: 0 }), 12);
  door.scale.set(1.2, 1.1, 0.25); door.position.set(tx + 0.15, 0.055, tz + 0.235); door.rotation.y = 0.55; root.add(door);
  const flap = K.box(0.08, 0.16, 0.01, hideMat(0x86684a), 0.004, tx + 0.22, 0.06, tz + 0.15); flap.rotation.set(0.0, 0.2, 0.25); root.add(flap);
  // baskets of food with gold-dyed rims
  const weave = K.thatch(0x8a6a3a, { axis: 'y', scale: 0.5 });
  const basket = (x, z, r, h, fill) => {
    root.add(K.at(K.lathe([[0, 0], [r * 0.8, 0], [r, h * 0.5], [r * 1.05, h], [r * 0.95, h], [0, h * 0.9]], weave, 14), x, 0.055, z));
    root.add(K.at(K.torus(r * 1.02, 0.009, gold, 18), x, 0.055 + h, z));
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; root.add(K.sphere(r * 0.3, fill, x + Math.cos(a) * r * 0.45, 0.055 + h + 0.008, z + Math.sin(a) * r * 0.45, 8)); }
    root.add(K.sphere(r * 0.32, fill, x, 0.055 + h + 0.02, z, 8));
  };
  basket(0.23, 0.12, 0.065, 0.08, K.paint(0xb08a2e, { panels: 0, rough: 0.6 }));
  basket(0.08, 0.27, 0.055, 0.07, K.paint(0x6a2a40, { panels: 0, rough: 0.5 }));
  // drying rack on the right: two forked posts, a crossbar, hanging strips
  const rx = 0.27, rz = -0.12;
  for (const dz of [-0.13, 0.13]) {
    root.add(K.rod([rx, 0.05, rz + dz], [rx, 0.38, rz + dz], 0.012, wood, 6));
    root.add(K.rod([rx, 0.36, rz + dz], [rx + 0.02, 0.41, rz + dz], 0.007, wood, 5));
  }
  root.add(K.rod([rx, 0.37, rz - 0.17], [rx, 0.37, rz + 0.17], 0.01, wood, 6));
  for (let i = 0; i < 5; i++) {
    const z = rz - 0.1 + i * 0.05, len = 0.11 + (i % 2) * 0.04;
    const m = i % 2 ? hideMat(0x6e2e22, { c2: 0x4a1e16 }) : K.paint(0x6a6a2e, { panels: 0, rough: 0.9 });
    root.add(K.box(0.012, len, 0.028, m, 0.005, rx, 0.37 - len, z));
  }
  root.add(K.box(0.014, 0.03, 0.03, gold, 0.004, rx, 0.355, rz - 0.17));
  return { root, muzzles: [K.muzzle(root, tx, 0.82, tz)] };
}

export const TOWERS = {
  shooter: { id: 'sling-thrower', name: 'Sling Thrower', build: slingThrower },
  bombard: { id: 'rock-thrower', name: 'Rock Thrower', build: rockThrower },
  snare: { id: 'tar-pit', name: 'Tar Pit', build: tarPit, idle: { frames: 6, fps: 4 } },
  treasury: { id: 'foragers-hut', name: "Forager's Hut", build: foragersHut },
};
