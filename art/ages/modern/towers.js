// The eight Modern tower forms. Each builder: ({ aim, t }) -> { root, turn?, anim?, muzzles? }.
// Units: tiles. +Z = front, y up. Role colours as paint and trim.
import * as K from '../../kit/index.js';
const { THREE, ROLE, ROLE_PAINT } = K;

const OLIVE = 0x56593f, GUN = 0x34383d;
const pad = (role, o) => K.foundation(role, { mat: K.concrete(0x75716a), ...o });

// ---------------------------------------------------------------- Machine-Gun Nest (Shooter, cyan)
// A ring of sandbags on a pad, belt-fed gun on a tripod with a cyan gun shield and ammo box.
export function mgNest() {
  const root = K.group(pad('shooter'));
  root.add(K.at(K.bcyl(0.33, 0.03, K.surface('stone', 0x5e5444, { grime: 0.6, c2: 0x4a4030 }), 0.01), 0, 0.05, 0));
  const tans = [K.sandbagCloth(0xa8976e), K.sandbagCloth(0x9a8a62), K.sandbagCloth(0xb2a27a), K.sandbagCloth(0x8e7f5a)];
  root.add(K.at(K.sackRing(0.33, 3, 13, tans, 7, -Math.PI / 2, 0.17), 0, 0.05, 0));
  // ammo crates inside, back left
  const crate = K.paint(OLIVE, { panels: 0 });
  root.add(K.at(K.box(0.1, 0.06, 0.07, crate, 0.008), -0.15, 0.08, -0.12));
  root.add(K.at(K.box(0.1, 0.06, 0.07, crate, 0.008), -0.13, 0.14, -0.13));
  root.add(K.at(K.stencil('number', 0.05, 0.03, 0xd8d2bc, { text: '50' }), -0.15, 0.115, -0.084));
  const gun = K.group(); gun.position.set(0, 0.08, 0); root.add(gun);
  const S = 1.35, dark = K.gunmetal(), m2 = K.steel(0x4a4e54), cy = K.paint(ROLE_PAINT.shooter, { panels: 0.08 }), cyB = K.paint(ROLE.shooter, { panels: 0 });
  const gg = K.group(); gg.scale.setScalar(S); gun.add(gg);
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + Math.PI / 2; gg.add(K.rod([0, 0.15, 0], [Math.cos(a) * 0.13, 0, Math.sin(a) * 0.13], 0.012, dark)); }
  gg.add(K.cyl(0.024, 0.028, 0.05, dark, 12, 0, 0.13, 0));
  gg.add(K.box(0.08, 0.07, 0.22, m2, 0.012, 0, 0.165, -0.01)); // receiver
  gg.add(K.box(0.084, 0.022, 0.11, cyB, 0.006, 0, 0.232, -0.03)); // feed cover
  const jacket = K.barrel(0.03, 0.22, dark, 16); jacket.position.set(0, 0.2, 0.1); gg.add(jacket);
  for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.006, 6, 16), m2); r.position.set(0, 0.2, 0.14 + i * 0.045); gg.add(r); }
  const muz = K.barrel(0.016, 0.09, dark); muz.position.set(0, 0.2, 0.32); gg.add(muz);
  gg.add(K.box(0.08, 0.085, 0.1, cy, 0.01, -0.09, 0.12, 0.01)); // ammo can
  for (let i = 0; i < 5; i++) gg.add(K.at(K.box(0.014, 0.024, 0.012, K.brass(), 0.002), -0.05 + i * 0.009, 0.2 - Math.abs(i - 2) * 0.004, 0.0));
  const shield = K.box(0.28, 0.15, 0.02, cy, 0.008, 0, 0.12, 0.17); shield.rotation.x = -0.12; gg.add(shield);
  gg.add(K.at(K.stencil('chevron', 0.06, 0.05, 0x1b2a30, { n: 2 }), 0.075, 0.2, 0.188));
  gg.add(K.box(0.03, 0.035, 0.06, dark, 0.006, 0, 0.165, -0.14)); // grips
  const mz = K.muzzle(gg, 0, 0.2, 0.41);
  return { root, turn: gun, muzzles: [mz] };
}

// ---------------------------------------------------------------- Howitzer (Bombard, blue)
// Long gun on a turntable with box trails and recoil spades, a blue shield and a blue cradle.
export function howitzer() {
  const root = K.group(pad('bombard'));
  root.add(K.at(K.bcyl(0.35, 0.045, K.paint(0x3d434c, { panels: 0.12 }), 0.012), 0, 0.055, 0));
  root.add(K.boltRing(0.32, 0.098, 16, K.steel(0x6d7177), 0.011));
  const blue = K.paint(ROLE_PAINT.bombard, { panels: 0.1 }), blueD = K.paint(0x2f4d92, { panels: 0.1 }), grey = K.paint(0x454b55, { panels: 0.1 }), dark = K.gunmetal(), stl = K.steel(0x6a6f76);
  const t = K.group(); t.position.set(0, 0.1, 0); root.add(t);
  t.add(K.at(K.bcyl(0.21, 0.045, blueD, 0.01), 0, 0, 0));
  t.add(K.box(0.3, 0.065, 0.3, grey, 0.015, 0, 0.04, -0.02));
  for (const sx of [-1, 1]) t.add(K.box(0.045, 0.16, 0.27, blue, 0.012, sx * 0.1, 0.06, 0.0));
  for (const sx of [-1, 1]) {
    t.add(K.rod([sx * 0.08, 0.07, -0.1], [sx * 0.2, 0.025, -0.37], 0.026, grey));
    const sp = K.box(0.11, 0.08, 0.022, blueD, 0.006, sx * 0.21, -0.03, -0.39); sp.rotation.y = sx * 0.3; t.add(sp);
  }
  const cradle = K.group(); cradle.position.set(0, 0.18, 0.0); cradle.rotation.x = -0.22; t.add(cradle);
  cradle.add(K.rod([-0.13, 0, 0], [0.13, 0, 0], 0.028, dark));
  cradle.add(K.box(0.13, 0.12, 0.19, grey, 0.015, 0, -0.06, -0.15)); // breech
  cradle.add(K.box(0.11, 0.075, 0.36, stl, 0.012, 0, -0.037, 0.05)); // cradle
  const b = K.barrel(0.036, 0.64, K.paint(0x4b515a, { panels: 0 }), 20, 0.032); b.position.set(0, 0, 0.02); cradle.add(b);
  for (const sx of [-1, 1]) { const r = K.barrel(0.022, 0.34, blue); r.position.set(sx * 0.032, 0.048, 0.02); cradle.add(r); }
  cradle.add(K.box(0.11, 0.065, 0.1, dark, 0.01, 0, -0.032, 0.66)); // muzzle brake
  cradle.add(K.box(0.114, 0.014, 0.102, K.steel(0x222428), 0.004, 0, -0.007, 0.66));
  const mz = K.muzzle(cradle, 0, 0, 0.76);
  const sh = K.box(0.38, 0.17, 0.022, blue, 0.008, 0, 0.02, 0.14); sh.rotation.x = -0.18; t.add(sh);
  t.add(K.at(K.stencil('number', 0.08, 0.045, 0xe8e2cc, { text: '155' }), 0.09, 0.115, 0.166));
  t.add(K.box(0.05, 0.05, 0.05, K.steel(0x2a2c30), 0.008, -0.13, 0.2, 0.08)); // sight
  t.add(K.at(K.sphere(0.017, K.glass(0x88a8ff)), -0.13, 0.226, 0.107));
  // shells by the trail (static would be nicer, but they turn with the gun: keep them small)
  for (let i = 0; i < 3; i++) t.add(K.at(K.cyl(0.018, 0.018, 0.09, K.brass(), 10), -0.17 + i * 0.04, 0.0, -0.18));
  return { root, turn: t, muzzles: [mz] };
}

// ---------------------------------------------------------------- Cryo Sprayer (Snare, ice)
// Three tall frosted nitrogen tanks around a mast; the nozzle head on top swivels.
export function cryo() {
  const root = K.group(pad('snare'));
  const frost = K.surface('plaster', 0xe6f0f4, { grime: 0.1, c2: 0xd2e2ea, edge: 0.5 }), white = K.paint(0xdfe5e8, { panels: 0.16, rough: 0.45 });
  const ice = K.paint(ROLE_PAINT.snare, { panels: 0 }), stl = K.steel(0x8f99a1), dark = K.paint(0x2c4c68, { panels: 0 });
  root.add(K.at(K.lathe([[0, 0], [0.36, 0], [0.33, 0.012], [0, 0.016]], frost, 32), 0, 0.055, 0));
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2 + Math.PI / 2 + 0.5;
    const x = Math.cos(a) * 0.2, z = Math.sin(a) * 0.2;
    const tk = K.lathe([[0, 0], [0.1, 0], [0.108, 0.015], [0.108, 0.36], [0.1, 0.41], [0.07, 0.44], [0.035, 0.455], [0, 0.458]], white, 32);
    tk.position.set(x, 0.06, z); root.add(tk);
    for (const y of [0.1, 0.3]) root.add(K.at(K.bcyl(0.113, 0.035, ice, 0.006), x, 0.06 + y, z));
    root.add(K.at(K.lathe([[0, 0], [0.118, 0], [0.116, 0.07], [0.11, 0.11], [0, 0.11]], frost, 24), x, 0.06, z));
    root.add(K.at(K.cyl(0.02, 0.02, 0.05, stl, 10), x, 0.51, z));
    root.add(K.rod([x, 0.54, z], [x * 0.2, 0.58, z * 0.2], 0.015, stl));
    root.add(K.at(K.stencil('triangle', 0.06, 0.05, 0x2c4c68), Math.cos(a) * 0.309, 0.3, Math.sin(a) * 0.309));
    root.children[root.children.length - 1].rotation.y = Math.PI / 2 - a;
  }
  root.add(K.cyl(0.04, 0.05, 0.56, stl, 14, 0, 0.06, 0));
  root.add(K.at(K.bcyl(0.07, 0.04, dark, 0.008), 0, 0.6, 0));
  // swivelling nozzle head
  const head = K.group(); head.position.set(0, 0.64, 0); root.add(head);
  head.add(K.cyl(0.06, 0.07, 0.05, ice, 16));
  head.add(K.at(K.sphere(0.05, white), 0, 0.07, 0));
  const arm = K.group(); arm.position.set(0, 0.07, 0); arm.rotation.x = 0.45; head.add(arm);
  arm.add(K.box(0.05, 0.05, 0.16, stl, 0.01, 0, -0.025, 0.06));
  const nz = K.barrel(0.025, 0.08, dark, 14, 0.04); nz.position.set(0, 0, 0.13); arm.add(nz);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 20), K.glow(ROLE.snare, 2.4)); ring.position.set(0, 0, 0.21); arm.add(ring);
  const mz = K.muzzle(arm, 0, 0, 0.23);
  return { root, turn: head, muzzles: [mz] };
}

// ---------------------------------------------------------------- Bank Tower (Treasury, gold)
// A compact glass office block with gold fins and a gold crown; the ticker band and roof beacon cycle.
export function bank({ t = 0 } = {}) {
  const root = K.group(pad('treasury', { r: 0.43 }));
  const gold = K.gold(), conc = K.concrete(0xb9b4a6, { grime: 0.4 }), gl = K.glass(0x2a4458), dark = K.paint(0x1d1f22, { panels: 0 });
  root.add(K.box(0.6, 0.05, 0.6, conc, 0.01, 0, 0.055, 0));
  const W1 = 0.52, H1 = 0.46, y1 = 0.105;
  root.add(K.box(W1, H1, W1, gl, 0.004, 0, y1, 0));
  for (let f = 0; f <= 4; f++) root.add(K.box(W1 + 0.014, 0.024, W1 + 0.014, conc, 0.004, 0, y1 + f * (H1 / 4) - (f === 4 ? 0.024 : 0), 0));
  const fins = (w, y, h, n) => {
    for (let i = 0; i <= n; i++) {
      const u = -w / 2 + (i / n) * w;
      root.add(K.box(0.02, h, 0.03, gold, 0.004, u, y, w / 2));
      root.add(K.box(0.02, h, 0.03, gold, 0.004, u, y, -w / 2));
      root.add(K.box(0.03, h, 0.02, gold, 0.004, w / 2, y, u));
      root.add(K.box(0.03, h, 0.02, gold, 0.004, -w / 2, y, u));
    }
  };
  fins(W1, y1, H1, 4);
  const W2 = 0.38, H2 = 0.24, y2 = y1 + H1 + 0.05;
  root.add(K.box(W1 + 0.03, 0.05, W1 + 0.03, dark, 0.004, 0, y1 + H1, 0));
  root.add(K.box(W2, H2, W2, gl, 0.004, 0, y2, 0));
  for (let f = 0; f <= 2; f++) root.add(K.box(W2 + 0.012, 0.02, W2 + 0.012, conc, 0.004, 0, y2 + f * (H2 / 2) - (f === 2 ? 0.02 : 0), 0));
  fins(W2, y2, H2, 3);
  const yc = y2 + H2;
  root.add(K.box(W2 + 0.03, 0.03, W2 + 0.03, K.paint(0x6d7074, { panels: 0 }), 0.006, 0, yc, 0));
  for (const [w, d, x, z] of [[W2 + 0.06, 0.035, 0, (W2 + 0.06) / 2], [W2 + 0.06, 0.035, 0, -(W2 + 0.06) / 2], [0.035, W2 + 0.06, (W2 + 0.06) / 2, 0], [0.035, W2 + 0.06, -(W2 + 0.06) / 2, 0]]) root.add(K.box(w, 0.075, d, gold, 0.008, x, yc, z));
  root.add(K.at(K.vent(0.16, 0.06, 0.12, K.steel(0x8a8d90), K.gunmetal()), -0.06, yc + 0.03, -0.05));
  root.add(K.cyl(0.006, 0.006, 0.12, K.steel(0xcccccc), 6, 0.11, yc + 0.03, 0.1));
  // entrance canopy (south)
  root.add(K.box(0.28, 0.022, 0.1, gold, 0.005, 0, y1 + 0.12, W1 / 2 + 0.05));
  root.add(K.box(0.16, 0.1, 0.01, K.glow(0xffe7a0, 0.6), 0.002, 0, y1, W1 / 2 + 0.006));
  // animated: ticker band (a running bright section) and roof beacon
  const anim = K.group(); root.add(anim);
  const ph = t;
  const sides = [[0, W1 / 2 + 0.017, 0], [Math.PI / 2, W1 / 2 + 0.017, 1], [Math.PI, W1 / 2 + 0.017, 2], [-Math.PI / 2, W1 / 2 + 0.017, 3]];
  for (const [rot, off, k] of sides) {
    const band = K.group(); band.rotation.y = rot; anim.add(band);
    for (let i = 0; i < 6; i++) {
      const u = (i + k * 6) / 24, lit = 0.5 + 0.5 * Math.cos((u - ph) * Math.PI * 2);
      band.add(K.box(W1 / 6 - 0.006, 0.026, 0.006, K.glow(ROLE.treasury, 0.6 + 2.4 * lit), 0.002, -W1 / 2 + (i + 0.5) * W1 / 6, y1 + H1 + 0.012, off));
    }
  }
  anim.add(K.at(K.sphere(0.017, K.glow(0xfff1b0, ph < 0.5 ? 3.5 : 0.5)), 0.11, yc + 0.16, 0.1));
  return { root, anim, muzzles: [K.muzzle(root, 0, yc + 0.08, 0)] };
}

// ---------------------------------------------------------------- Sniper Nest (Marksman, mint)
// A squat concrete hide under a camouflage net, a very long rifle on a bipod on the roof.
export function sniper() {
  const root = K.group(pad('marksman'));
  const conc = K.concrete(0x8e8a7e, { size: 0.1 }), mint = K.paint(ROLE_PAINT.marksman, { panels: 0.09 }), dark = K.gunmetal();
  root.add(K.box(0.5, 0.3, 0.46, conc, 0.02, 0, 0.055, 0.0));
  root.add(K.box(0.506, 0.04, 0.466, mint, 0.006, 0, 0.28, 0.0));
  root.add(K.box(0.3, 0.03, 0.012, K.surface('plain', 0x141516, { grime: 0 }), 0.004, 0.0, 0.2, 0.232));
  root.add(K.box(0.16, 0.2, 0.012, K.paint(0x4d5660, { panels: 0 }), 0.004, -0.13, 0.055, 0.232));
  const top = 0.355;
  for (const [w, d, x, z] of [[0.5, 0.04, 0, 0.21], [0.5, 0.04, 0, -0.21], [0.04, 0.46, 0.23, 0], [0.04, 0.46, -0.23, 0]]) root.add(K.box(w, 0.05, d, conc, 0.008, x, top, z));
  // camouflage net over the back half, on poles
  const net = new THREE.PlaneGeometry(0.56, 0.32, 12, 8);
  const pos = net.attributes.position;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i); pos.setZ(i, -0.03 * Math.cos(x * 9) * Math.cos(y * 12) - 0.02 * Math.sin(x * 23 + y * 7)); }
  net.computeVertexNormals();
  const nm = new THREE.Mesh(net, K.cloth(0x5a6338, { c2: 0x3c4426, scale: 2 }));
  nm.rotation.x = -Math.PI / 2 + 0.25; nm.position.set(0, top + 0.2, -0.1); root.add(nm);
  for (const [x, z] of [[-0.23, -0.22], [0.23, -0.22], [-0.23, 0.04], [0.23, 0.04]]) root.add(K.cyl(0.009, 0.009, z < 0 ? 0.17 : 0.21, K.steel(0x55585c), 6, x, top + 0.02, z));
  for (const [x, z, c] of [[-0.1, -0.12, 0x7a6d48], [0.12, -0.05, 0x46512c], [0.0, -0.2, 0x6e7a46]]) { const p = K.box(0.12, 0.012, 0.08, K.cloth(c), 0.005, x, top + 0.2 + (-0.1 - z) * 0.25, z); p.rotation.y = x * 5; root.add(p); }
  // the rifle turns
  const r = K.group(); r.position.set(0.0, top + 0.06, 0.06); root.add(r);
  r.add(K.box(0.055, 0.055, 0.22, mint, 0.01, 0, -0.01, -0.07));
  r.add(K.box(0.045, 0.065, 0.11, mint, 0.01, 0, -0.025, -0.21));
  const bl = K.barrel(0.02, 0.56, dark); bl.position.set(0, 0.025, 0.02); r.add(bl);
  r.add(K.box(0.055, 0.035, 0.07, dark, 0.006, 0, 0.007, 0.58));
  const sc = K.barrel(0.022, 0.16, K.steel(0x1f2224)); sc.position.set(0, 0.078, -0.08); r.add(sc);
  r.add(K.at(K.sphere(0.019, K.glow(ROLE.marksman, 2.6)), 0, 0.078, 0.082));
  r.add(K.rod([0, 0.02, 0.33], [-0.06, -0.06, 0.37], 0.007, dark));
  r.add(K.rod([0, 0.02, 0.33], [0.06, -0.06, 0.37], 0.007, dark));
  r.add(K.box(0.07, 0.05, 0.06, mint, 0.008, 0.11, -0.04, -0.12));
  const mz = K.muzzle(r, 0, 0.025, 0.63);
  return { root, turn: r, muzzles: [mz] };
}

// ---------------------------------------------------------------- Radar Tower (Rally, white)
// Equipment hut and a lattice mast; the dish on top turns continuously (spin).
export function radar() {
  const root = K.group(pad('rally'));
  const white = K.paint(0xe6eaee, { panels: 0.1, rough: 0.45 }), lat = K.paint(0xd6dbe0, { panels: 0 }), dk = K.paint(0x3c434a, { panels: 0 });
  root.add(K.box(0.34, 0.24, 0.24, white, 0.015, -0.1, 0.055, 0.15));
  root.add(K.box(0.35, 0.025, 0.25, dk, 0.005, -0.1, 0.295, 0.15));
  root.add(K.box(0.08, 0.16, 0.01, K.paint(0x56616c, { panels: 0 }), 0.003, -0.02, 0.055, 0.272));
  root.add(K.box(0.08, 0.05, 0.01, K.glow(0xcfe8ff, 0.8), 0.002, -0.17, 0.19, 0.272));
  root.add(K.at(K.vent(0.09, 0.06, 0.09, K.steel(0x8b9096), K.gunmetal()), -0.17, 0.32, 0.12));
  root.add(K.at(K.stencil('target', 0.07, 0.07, 0x3c434a), -0.24, 0.12, 0.272));
  const mx = 0.1, mz = -0.08, H = 0.78;
  const mast = K.lattice(0.1, 0.045, H - 0.055, 5, lat, 0.016, 0.007); mast.position.set(mx, 0.055, mz); root.add(mast);
  root.add(K.at(K.bcyl(0.085, 0.03, dk, 0.008), mx, H, mz));
  root.add(K.at(K.roleLight('rally', 0.02, 3), mx + 0.06, H + 0.05, mz + 0.06));
  root.add(K.cyl(0.004, 0.006, 0.26, K.steel(0xbbbbbb), 6, mx - 0.07, H, mz - 0.06));
  const d = K.group(); d.position.set(mx, H + 0.03, mz); root.add(d);
  d.add(K.cyl(0.03, 0.035, 0.07, K.steel(0x7b8086), 12, 0, 0, 0));
  d.add(K.box(0.2, 0.025, 0.04, dk, 0.006, 0, 0.07, 0));
  for (const sx of [-1, 1]) d.add(K.box(0.02, 0.09, 0.04, dk, 0.004, sx * 0.09, 0.07, 0));
  const dish = K.lathe([[0.0, 0.0], [0.07, 0.007], [0.14, 0.03], [0.2, 0.065], [0.24, 0.095], [0.245, 0.104]], K.paint(0xeef1f4, { panels: 0, side: THREE.DoubleSide, rough: 0.4 }), 40);
  dish.rotation.x = Math.PI / 2 - 0.55; dish.position.set(0, 0.13, -0.02); d.add(dish);
  d.add(K.rod([0, 0.13, -0.02], [0, 0.24, 0.16], 0.006, K.steel(0x666a70)));
  d.add(K.at(K.sphere(0.022, K.paint(ROLE_PAINT.rally, { panels: 0 })), 0, 0.245, 0.17));
  d.add(K.at(K.sphere(0.012, K.glow(ROLE.rally, 2.5)), 0, 0.245, 0.19));
  return { root, turn: d, muzzles: [K.muzzle(d, 0, 0.245, 0.17)] };
}

// ---------------------------------------------------------------- Toxin Sprayer (Plague, green)
// Two green tanks with hazard bands in cradles, a pump and a swivelling spray nozzle.
export function toxin() {
  const root = K.group(pad('plague'));
  const green = K.paint(0x4f8a2a, { panels: 0.12 }), greenB = K.paint(ROLE_PAINT.plague, { panels: 0 }), dk = K.paint(0x33373b, { panels: 0 }), hz = K.hazardMat();
  for (const z of [-0.16, 0.05]) {
    for (const x of [-0.15, 0.15]) root.add(K.box(0.05, 0.09, 0.2, dk, 0.008, x, 0.055, z));
    const tk = K.barrel(0.1, 0.42, green, 28); tk.rotation.y = Math.PI / 2; tk.position.set(-0.21, 0.21, z); root.add(tk);
    for (const sx of [-1, 1]) { const cap = K.sphere(0.1, green, sx * 0.21, 0.21, z, 24); cap.scale.set(0.45, 1, 1); root.add(cap); }
    for (const x of [-0.15, 0.15]) { const band = K.barrel(0.103, 0.05, hz, 28); band.rotation.y = Math.PI / 2; band.position.set(x - 0.025, 0.21, z); root.add(band); }
    root.add(K.at(K.cyl(0.02, 0.02, 0.04, K.steel(0x777777), 10), 0.0, 0.3, z));
  }
  const sg = K.barrel(0.022, 0.12, K.glow(ROLE.plague, 1.8)); sg.rotation.y = Math.PI / 2; sg.position.set(-0.06, 0.21, 0.155); root.add(sg);
  root.add(K.box(0.15, 0.12, 0.1, greenB, 0.012, 0.2, 0.055, 0.25));
  root.add(K.at(K.stencil('triangle', 0.06, 0.05, 0x1b1b1b), 0.2, 0.1, 0.302));
  const n = K.group(); n.position.set(0.2, 0.175, 0.25); root.add(n);
  n.add(K.cyl(0.035, 0.04, 0.05, dk, 14));
  const arm = K.group(); arm.position.y = 0.05; arm.rotation.x = -0.35; n.add(arm);
  arm.add(K.box(0.042, 0.042, 0.16, K.steel(0x55595e), 0.008, 0, -0.021, 0.06));
  const nz = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.033, 0.08, 14), K.gunmetal()); nz.rotation.x = Math.PI / 2; nz.position.set(0, 0, 0.18); arm.add(nz);
  arm.add(K.at(K.sphere(0.017, K.glow(ROLE.plague, 2.5)), 0, 0, 0.222));
  const mz = K.muzzle(arm, 0, 0, 0.24);
  root.add(K.tube([[-0.02, 0.3, 0.05], [0.08, 0.34, 0.15], [0.2, 0.23, 0.22]], 0.014, K.rubber()));
  root.add(K.at(K.bcyl(0.05, 0.12, greenB, 0.008), -0.26, 0.055, 0.26));
  root.add(K.at(K.bcyl(0.05, 0.12, K.paint(0x2f3a2a, { panels: 0 }), 0.008), -0.15, 0.055, 0.31));
  const sp = new THREE.Mesh(new THREE.CircleGeometry(0.06, 20), K.glow(0x7fd43a, 0.5)); sp.rotation.x = -Math.PI / 2; sp.scale.set(1.4, 1, 1); sp.position.set(0.02, 0.057, 0.33); root.add(sp);
  return { root, turn: n, muzzles: [mz] };
}

// ---------------------------------------------------------------- Arc Projector (Storm, violet)
// A capacitor bank behind two ceramic insulator stacks with diverging copper horns; the charge glow cycles.
export function arc({ t = 0 } = {}) {
  const root = K.group(pad('storm'));
  const vio = K.paint(ROLE_PAINT.storm, { panels: 0.1 }), dk = K.paint(0x33363f, { panels: 0.1 }), cer = K.ceramic(0xe8e0d0), cu = K.copper();
  root.add(K.box(0.6, 0.05, 0.44, dk, 0.012, 0, 0.055, 0)); // dark plinth
  root.add(K.box(0.58, 0.075, 0.42, vio, 0.015, 0, 0.09, 0)); // violet capacitor cabinet (reads at 1x)
  root.add(K.box(0.012, 0.06, 0.3, vio, 0.004, -0.302, 0.08, 0));
  root.add(K.at(K.stencil('stripes', 0.2, 0.03, 0xd9aa1c), 0.17, 0.12, 0.222));
  for (let i = 0; i < 4; i++) {
    const x = -0.21 + i * 0.14, z = -0.12;
    root.add(K.at(K.bcyl(0.056, 0.2, K.paint(0x565b68, { panels: 0 }), 0.01), x, 0.165, z));
    root.add(K.at(K.bcyl(0.058, 0.032, vio, 0.006), x, 0.29, z));
    const ins = [];
    for (let k = 0; k < 4; k++) { const y = 0.365 + k * 0.03; ins.push([0.02, y], [0.036, y + 0.008], [0.036, y + 0.014], [0.02, y + 0.022]); }
    const st = K.lathe([[0, 0.365], ...ins, [0, 0.49]], cer, 16); st.position.set(x, 0, z); root.add(st);
    root.add(K.at(K.sphere(0.02, cu), x, 0.495, z));
  }
  root.add(K.box(0.48, 0.022, 0.026, cu, 0.005, 0, 0.5, -0.12));
  const tips = [];
  for (const sx of [-1, 1]) {
    const x = sx * 0.09, z = 0.08;
    const ins = [];
    for (let k = 0; k < 6; k++) { const y = 0.165 + k * 0.035; ins.push([0.03, y], [0.052, y + 0.01], [0.052, y + 0.018], [0.03, y + 0.028]); }
    const st = K.lathe([[0, 0.165], ...ins, [0, 0.38]], cer, 18); st.position.set(x, 0, z); root.add(st);
    root.add(K.at(K.bcyl(0.046, 0.032, vio, 0.006), x, 0.375, z));
    const tip = [sx * 0.25, 0.74, z + 0.02];
    root.add(K.rod([x, 0.4, z], [sx * 0.13, 0.55, z], 0.026, cu));
    root.add(K.rod([sx * 0.13, 0.55, z], tip, 0.021, cu));
    tips.push(K.muzzle(root, ...tip));
  }
  for (const sx of [-1, 1]) root.add(K.tube([[sx * 0.21, 0.5, -0.12], [sx * 0.2, 0.36, -0.02], [sx * 0.09, 0.37, 0.08]], 0.013, K.rubber()));
  // animated charge: glowing horn tips and capacitor caps pulse
  const anim = K.group(); root.add(anim);
  const pulse = 0.5 + 0.5 * Math.cos(t * Math.PI * 2);
  for (const sx of [-1, 1]) anim.add(K.at(K.sphere(0.042, K.glow(ROLE.storm, 1.2 + 2.4 * pulse)), sx * 0.25, 0.74, 0.1));
  for (let i = 0; i < 4; i++) { const lit = 0.5 + 0.5 * Math.cos((t - i / 4) * Math.PI * 2); anim.add(K.box(0.07, 0.03, 0.006, K.glow(ROLE.storm, 0.4 + 2 * lit), 0.002, -0.21 + i * 0.14, 0.11, 0.223)); }
  return { root, anim, muzzles: tips };
}

export const TOWERS = {
  shooter: { id: 'machine-gun-nest', name: 'Machine-Gun Nest', build: mgNest },
  bombard: { id: 'howitzer', name: 'Howitzer', build: howitzer },
  snare: { id: 'cryo-sprayer', name: 'Cryo Sprayer', build: cryo },
  treasury: { id: 'bank-tower', name: 'Bank Tower', build: bank, idle: { frames: 8, fps: 6 } },
  marksman: { id: 'sniper-nest', name: 'Sniper Nest', build: sniper },
  rally: { id: 'radar-tower', name: 'Radar Tower', build: radar, spin: true, tallOk: true },
  plague: { id: 'toxin-sprayer', name: 'Toxin Sprayer', build: toxin },
  storm: { id: 'arc-projector', name: 'Arc Projector', build: arc, idle: { frames: 6, fps: 8 } },
};
