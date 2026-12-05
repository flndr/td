// The eight Modern tower forms, built from primitives. Units: tiles. +Z = model front (south), y up.
// Each builder returns { root, turn } where `turn` is the Object3D that aims (rotation.y), if any.
import * as K from './kit.js';
const { THREE } = K;

const GUN = 0x3c4046, STEEL = 0x5a5f66, OLIVE = 0x5c6045, CONC = 0x75726b;

export function rod(a, b, r, mat, seg = 10) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const v = B.clone().sub(A); const len = v.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize());
  return m;
}

let hazardTex;
export function hazard() {
  if (!hazardTex) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 32;
    const x = c.getContext('2d');
    x.fillStyle = '#e8b81c'; x.fillRect(0, 0, 128, 32);
    x.fillStyle = '#1b1b1b';
    for (let i = -2; i < 10; i++) { x.beginPath(); x.moveTo(i * 16, 32); x.lineTo(i * 16 + 8, 32); x.lineTo(i * 16 + 24, 0); x.lineTo(i * 16 + 16, 0); x.fill(); }
    hazardTex = new THREE.CanvasTexture(c); hazardTex.colorSpace = THREE.SRGBColorSpace;
    hazardTex.wrapS = hazardTex.wrapT = THREE.RepeatWrapping; hazardTex.repeat.set(3, 1);
  }
  return new THREE.MeshPhysicalMaterial({ map: hazardTex, roughness: 0.5, clearcoat: 0.3 });
}

// round concrete foundation with a painted role-colour line and a kerb
export function pad(role, r = 0.43) {
  const g = K.group();
  const conc = K.concrete(CONC);
  g.add(K.lathe([[0, 0], [r - 0.012, 0], [r, 0.012], [r, 0.04], [r - 0.012, 0.055], [0, 0.055]], conc, 40));
  const line = new THREE.Mesh(new THREE.RingGeometry(r - 0.06, r - 0.035, 48), K.paint(K.ROLE[role], 0.55));
  line.rotation.x = -Math.PI / 2; line.position.y = 0.0565; g.add(line);
  // bolts around the edge
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.add(K.cyl(0.012, 0.012, 0.012, K.metal(0x6a6d70), 8, Math.cos(a) * (r - 0.018), 0.05, Math.sin(a) * (r - 0.018))); }
  return g;
}

// ---------------------------------------------------------------- Machine-Gun Nest (Shooter)
export function mgNest(aim = 0.5) {
  const root = K.group(pad('shooter'));
  root.add(K.at(K.bcyl(0.31, 0.03, K.matte(0x6e6451)), 0, 0.05, 0));
  const tans = [K.cloth(0xb6a57c), K.cloth(0xa8976e), K.cloth(0xc0b08a), K.cloth(0x9c8c66)];
  let s = 7;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let row = 0; row < 3; row++) {
    const R = 0.335 - row * 0.012, n = 14;
    for (let i = 0; i < n; i++) {
      const a = (i + (row % 2) * 0.5) / n * Math.PI * 2;
      if (row === 2 && Math.abs(Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2))) < 0.3) continue; // gap at the back
      const b = K.sandbag(tans[Math.floor(rnd() * 4)], 0.165);
      b.position.set(Math.cos(a) * R, 0.085 + row * 0.068, Math.sin(a) * R);
      b.rotation.y = -a + Math.PI / 2 + (rnd() - 0.5) * 0.15;
      b.rotation.z = (rnd() - 0.5) * 0.08;
      root.add(b);
    }
  }
  // ammo crates inside
  root.add(K.at(K.box(0.09, 0.06, 0.07, K.paint(0x4d5a3a), 0.008), -0.17, 0.08, -0.1));
  root.add(K.at(K.box(0.09, 0.06, 0.07, K.paint(0x4d5a3a), 0.008), -0.15, 0.14, -0.12));
  const gun = K.group(); gun.position.set(0, 0.08, 0); gun.rotation.y = aim; gun.scale.setScalar(1.35); root.add(gun);
  const dark = K.metal(0x2c2f33, 0.45), m2 = K.metal(0x4a4e54, 0.35);
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + Math.PI / 2; gun.add(rod([0, 0.15, 0], [Math.cos(a) * 0.13, 0, Math.sin(a) * 0.13], 0.011, dark)); }
  gun.add(K.cyl(0.022, 0.026, 0.05, dark, 12, 0, 0.13, 0));
  gun.add(K.box(0.075, 0.065, 0.2, m2, 0.012, 0, 0.17, 0.0));
  gun.add(K.box(0.08, 0.02, 0.1, K.paint(K.ROLE.shooter, 0.4), 0.006, 0, 0.233, -0.02)); // feed cover
  const jacket = K.barrel(0.028, 0.22, dark, 16); jacket.position.set(0, 0.2, 0.1); gun.add(jacket);
  for (let i = 0; i < 5; i++) { const r = K.torus(0.029, 0.005, m2, 16); r.rotation.x = 0; r.rotation.set(0, 0, 0); r.geometry = new THREE.TorusGeometry(0.029, 0.005, 6, 16); r.position.set(0, 0.2, 0.13 + i * 0.04); gun.add(r); }
  const muz = K.barrel(0.014, 0.08, dark); muz.position.set(0, 0.2, 0.32); gun.add(muz);
  gun.add(K.box(0.075, 0.08, 0.1, K.paint(K.ROLE.shooter, 0.45), 0.01, -0.085, 0.13, 0.01)); // ammo box
  // belt
  for (let i = 0; i < 5; i++) gun.add(K.at(K.box(0.012, 0.022, 0.012, K.metal(0xb08d3c, 0.3), 0.002), -0.05 + i * 0.008, 0.2 - Math.abs(i - 2) * 0.004, 0.0));
  const shield = K.box(0.26, 0.14, 0.018, K.paint(K.ROLE.shooter, 0.45), 0.008, 0, 0.13, 0.17);
  shield.rotation.x = -0.12; gun.add(shield);
  gun.add(K.box(0.03, 0.03, 0.05, dark, 0.005, 0.0, 0.17, -0.12)); // grips
  return { root, turn: gun, h: 0.32 };
}

// ---------------------------------------------------------------- Howitzer (Bombard)
export function howitzer(aim = 0.6) {
  const root = K.group(pad('bombard'));
  root.add(K.at(K.bcyl(0.345, 0.045, K.paint(0x3a404a, 0.5), 0.012), 0, 0.055, 0));
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; root.add(K.cyl(0.011, 0.011, 0.01, K.metal(0x777b80), 8, Math.cos(a) * 0.32, 0.098, Math.sin(a) * 0.32)); }
  const blue = K.paint(K.ROLE.bombard, 0.45), blueD = K.paint(0x3858b8, 0.5), dark = K.metal(0x33363b, 0.4), stl = K.metal(0x6a6f76, 0.35);
  const t = K.group(); t.position.set(0, 0.1, 0); t.rotation.y = aim; root.add(t);
  t.add(K.at(K.bcyl(0.2, 0.04, blueD, 0.01), 0, 0, 0));
  t.add(K.box(0.3, 0.06, 0.3, K.paint(0x434955, 0.5), 0.015, 0, 0.035, -0.02));
  for (const sx of [-1, 1]) t.add(K.box(0.04, 0.15, 0.26, blue, 0.012, sx * 0.095, 0.06, 0.0));
  // trails to the rear with spades
  for (const sx of [-1, 1]) {
    t.add(rod([sx * 0.08, 0.06, -0.1], [sx * 0.21, 0.02, -0.38], 0.022, K.paint(0x434955, 0.5)));
    const sp = K.box(0.1, 0.08, 0.02, blueD, 0.006, sx * 0.22, -0.02, -0.4); sp.rotation.y = sx * 0.3; t.add(sp);
  }
  const cradle = K.group(); cradle.position.set(0, 0.17, 0.0); cradle.rotation.x = -0.2; t.add(cradle);
  cradle.add(rod([-0.12, 0, 0], [0.12, 0, 0], 0.025, dark));
  cradle.add(K.box(0.12, 0.11, 0.18, K.paint(0x434955, 0.5), 0.015, 0, -0.055, -0.14)); // breech
  cradle.add(K.box(0.1, 0.07, 0.36, stl, 0.012, 0, -0.035, 0.05)); // cradle
  const b = K.barrel(0.034, 0.66, K.paint(0x4b515a, 0.4), 20); b.position.set(0, 0, 0.02); cradle.add(b);
  for (const sx of [-1, 1]) { const r = K.barrel(0.02, 0.34, blue); r.position.set(sx * 0.03, 0.045, 0.02); cradle.add(r); }
  cradle.add(K.box(0.1, 0.06, 0.09, dark, 0.01, 0, -0.03, 0.67)); // muzzle brake
  cradle.add(K.box(0.104, 0.012, 0.092, K.metal(0x222428), 0.004, 0, -0.006, 0.67));
  // shield
  const sh = K.box(0.36, 0.16, 0.02, blue, 0.008, 0, 0.02, 0.13); sh.rotation.x = -0.18; t.add(sh);
  t.add(K.box(0.05, 0.05, 0.05, K.metal(0x2a2c30), 0.008, -0.12, 0.2, 0.08)); // sight
  t.add(K.at(K.sphere(0.016, K.glass(0x88a8ff)), -0.12, 0.225, 0.106));
  return { root, turn: t, h: 0.4 };
}

// ---------------------------------------------------------------- Cryo Sprayer (Snare)
export function cryo(aim = 0) {
  const root = K.group(pad('snare'));
  const frost = K.matte(0xeef7fb, 0.95), white = K.paint(0xe9eef0, 0.35), ice = K.paint(K.ROLE.snare, 0.35), stl = K.metal(0x9aa4ac, 0.3);
  // frost crust on the pad
  root.add(K.at(K.lathe([[0, 0], [0.36, 0], [0.33, 0.012], [0, 0.016]], frost, 32), 0, 0.055, 0));
  const spin = K.group(); spin.rotation.y = aim; root.add(spin);
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2 + Math.PI / 2 + 0.5;
    const x = Math.cos(a) * 0.2, z = Math.sin(a) * 0.2;
    const tk = K.lathe([[0, 0], [0.1, 0], [0.108, 0.015], [0.108, 0.32], [0.1, 0.37], [0.072, 0.4], [0.035, 0.415], [0, 0.418]], white, 32);
    tk.position.set(x, 0.06, z); spin.add(tk);
    for (const y of [0.1, 0.27]) spin.add(K.at(K.bcyl(0.112, 0.035, ice, 0.006), x, 0.06 + y, z));
    // frost on the lower tank
    spin.add(K.at(K.lathe([[0, 0], [0.118, 0], [0.116, 0.06], [0.11, 0.1], [0, 0.1]], frost, 24), x, 0.06, z));
    spin.add(K.at(K.cyl(0.018, 0.018, 0.05, stl, 10), x, 0.47, z));
    spin.add(rod([x, 0.5, z], [x * 0.25, 0.53, z * 0.25], 0.014, stl));
    spin.add(K.at(K.cyl(0.03, 0.03, 0.02, K.paint(0x2b6ea8)), x, 0.47, z));
  }
  spin.add(K.cyl(0.035, 0.045, 0.55, stl, 14, 0, 0.06, 0));
  const ring = K.torus(0.15, 0.022, stl, 40); ring.position.y = 0.6; spin.add(ring);
  const gl = K.torus(0.15, 0.01, K.glow(K.ROLE.snare, 2.5), 40); gl.position.y = 0.578; spin.add(gl);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    spin.add(rod([Math.cos(a) * 0.15, 0.6, Math.sin(a) * 0.15], [Math.cos(a) * 0.2, 0.57, Math.sin(a) * 0.2], 0.012, K.metal(0x5d666e, 0.3)));
    spin.add(K.at(K.sphere(0.011, K.glow(0xd8f6ff, 2.0)), Math.cos(a) * 0.205, 0.567, Math.sin(a) * 0.205));
  }
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; spin.add(rod([0, 0.55, 0], [Math.cos(a) * 0.15, 0.6, Math.sin(a) * 0.15], 0.009, stl)); }
  spin.add(K.at(K.sphere(0.05, ice), 0, 0.62, 0));
  return { root, turn: spin, h: 0.65 };
}

// ---------------------------------------------------------------- Bank Tower (Treasury)
export function bank() {
  const root = K.group(pad('treasury', 0.44));
  const gold = K.paint(0xd9a92a, 0.3), goldB = K.paint(K.ROLE.treasury, 0.3), gl = K.glass(0x2c4a5e), conc = K.concrete(0xd8d4c8);
  root.add(K.box(0.62, 0.05, 0.62, conc, 0.01, 0, 0.055, 0));
  // lower block: glass with slab bands and gold fins
  const W1 = 0.54, H1 = 0.5, y1 = 0.105;
  root.add(K.box(W1, H1, W1, gl, 0.004, 0, y1, 0));
  for (let f = 0; f <= 4; f++) root.add(K.box(W1 + 0.014, 0.022, W1 + 0.014, conc, 0.004, 0, y1 + f * (H1 / 4) - (f === 4 ? 0.022 : 0), 0));
  const fins = (w, y, h, n, mat) => {
    for (let i = 0; i <= n; i++) {
      const u = -w / 2 + (i / n) * w;
      root.add(K.box(0.018, h, 0.03, mat, 0.004, u, y, w / 2));
      root.add(K.box(0.018, h, 0.03, mat, 0.004, u, y, -w / 2));
      root.add(K.box(0.03, h, 0.018, mat, 0.004, w / 2, y, u));
      root.add(K.box(0.03, h, 0.018, mat, 0.004, -w / 2, y, u));
    }
  };
  fins(W1, y1, H1, 4, gold);
  // ticker band
  root.add(K.box(W1 + 0.03, 0.045, W1 + 0.03, K.paint(0x1a1a1c, 0.4), 0.004, 0, y1 + H1, 0));
  root.add(K.box(W1 + 0.034, 0.022, W1 + 0.034, K.glow(K.ROLE.treasury, 2.6), 0.002, 0, y1 + H1 + 0.012, 0));
  // upper setback
  const W2 = 0.4, H2 = 0.28, y2 = y1 + H1 + 0.045;
  root.add(K.box(W2, H2, W2, gl, 0.004, 0, y2, 0));
  for (let f = 0; f <= 2; f++) root.add(K.box(W2 + 0.012, 0.02, W2 + 0.012, conc, 0.004, 0, y2 + f * (H2 / 2) - (f === 2 ? 0.02 : 0), 0));
  fins(W2, y2, H2, 3, gold);
  // gold crown
  const yc = y2 + H2;
  const cw = W2 + 0.05;
  root.add(K.box(cw - 0.02, 0.03, cw - 0.02, K.paint(0x6d7074, 0.7), 0.006, 0, yc, 0));
  for (const [w, d, x, z] of [[cw, 0.035, 0, cw / 2], [cw, 0.035, 0, -cw / 2], [0.035, cw, cw / 2, 0], [0.035, cw, -cw / 2, 0]]) root.add(K.box(w, 0.07, d, K.metal(0xd4a43a, 0.3), 0.008, x, yc, z));
  root.add(K.box(0.2, 0.06, 0.16, K.paint(0x8a8d90, 0.6), 0.01, -0.06, yc + 0.05, -0.05));
  root.add(K.cyl(0.006, 0.006, 0.16, K.metal(0xcccccc), 8, 0.12, yc + 0.05, 0.1));
  root.add(K.at(K.sphere(0.016, K.glow(0xfff1b0, 3)), 0.12, yc + 0.215, 0.1));
  // entrance canopy (south)
  root.add(K.box(0.28, 0.02, 0.1, goldB, 0.005, 0, y1 + 0.12, W1 / 2 + 0.05));
  root.add(K.box(0.16, 0.11, 0.01, K.glow(0xffe7a0, 0.6), 0.002, 0, y1, W1 / 2 + 0.006));
  return { root, turn: null, h: 1.0 };
}

// ---------------------------------------------------------------- Sniper Nest (Marksman)
export function sniper(aim = 0.4) {
  const root = K.group(pad('marksman'));
  const conc = K.concrete(0xa7a397), mint = K.paint(K.ROLE.marksman, 0.4), dark = K.metal(0x2b2e31, 0.45);
  // the "rooftop": a squat concrete block with a stair box, parapet and a mint stripe
  root.add(K.box(0.52, 0.32, 0.46, conc, 0.02, 0, 0.055, 0.0));
  root.add(K.box(0.524, 0.035, 0.464, mint, 0.006, 0, 0.3, 0.0));
  root.add(K.box(0.3, 0.025, 0.01, K.matte(0x1d1f20), 0.004, 0.0, 0.2, 0.232)); // slit
  root.add(K.box(0.18, 0.2, 0.01, K.paint(0x56606a, 0.5), 0.004, -0.13, 0.055, 0.232)); // door
  const top = 0.375;
  for (const [w, d, x, z] of [[0.52, 0.04, 0, 0.21], [0.52, 0.04, 0, -0.21], [0.04, 0.46, 0.24, 0], [0.04, 0.46, -0.24, 0]]) root.add(K.box(w, 0.05, d, conc, 0.008, x, top, z));
  // camo-net awning on poles, covering the back half
  const net = new THREE.PlaneGeometry(0.56, 0.3, 10, 6);
  const pos = net.attributes.position;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i); pos.setZ(i, -0.03 * Math.cos(x * 9) * Math.cos(y * 12) - 0.02 * Math.sin(x * 23 + y * 7)); }
  net.computeVertexNormals();
  const nm = new THREE.Mesh(net, new THREE.MeshStandardMaterial({ color: 0x5f6b3b, roughness: 1, side: THREE.DoubleSide }));
  nm.rotation.x = -Math.PI / 2 + 0.25; nm.position.set(0, top + 0.2, -0.1); root.add(nm);
  for (const [x, z] of [[-0.24, -0.22], [0.24, -0.22], [-0.24, 0.03], [0.24, 0.03]]) root.add(K.cyl(0.008, 0.008, z < 0 ? 0.17 : 0.21, K.metal(0x55585c), 6, x, top + 0.02, z));
  // patches on the net
  for (const [x, z, c] of [[-0.1, -0.12, 0x7a6d48], [0.12, -0.05, 0x46512c], [0.0, -0.2, 0x6e7a46]]) { const p = K.box(0.12, 0.012, 0.08, K.cloth(c), 0.005, x, top + 0.2 + (-0.1 - z) * 0.25, z); p.rotation.y = x * 5; root.add(p); }
  // rifle
  const r = K.group(); r.position.set(0.02, top + 0.06, 0.08); r.rotation.y = aim; root.add(r);
  r.add(K.box(0.05, 0.05, 0.2, mint, 0.01, 0, 0, -0.06)); // body/stock
  r.add(K.box(0.04, 0.06, 0.1, mint, 0.01, 0, -0.015, -0.2));
  const bl = K.barrel(0.019, 0.52, dark); bl.position.set(0, 0.028, 0.02); r.add(bl);
  r.add(K.box(0.05, 0.03, 0.06, dark, 0.006, 0, 0.012, 0.55));
  const sc = K.barrel(0.02, 0.15, K.metal(0x1f2224, 0.3)); sc.position.set(0, 0.075, -0.07); r.add(sc);
  r.add(K.at(K.sphere(0.017, K.glow(K.ROLE.marksman, 2.4)), 0, 0.075, 0.082));
  r.add(rod([0, 0.02, 0.32], [-0.06, -0.06, 0.36], 0.006, dark));
  r.add(rod([0, 0.02, 0.32], [0.06, -0.06, 0.36], 0.006, dark));
  r.add(K.box(0.07, 0.05, 0.06, mint, 0.008, 0.11, -0.04, -0.12)); // ammo case
  return { root, turn: r, h: 0.65 };
}

// ---------------------------------------------------------------- Radar Tower (Rally)
export function radar(aim = 0.6) {
  const root = K.group(pad('rally'));
  const white = K.paint(0xeef1f4, 0.4), lat = K.paint(0xdfe3e8, 0.45), dk = K.paint(0x3f454c, 0.5);
  // equipment hut
  root.add(K.box(0.34, 0.24, 0.24, white, 0.015, -0.1, 0.055, 0.15));
  root.add(K.box(0.35, 0.025, 0.25, dk, 0.005, -0.1, 0.295, 0.15));
  root.add(K.box(0.08, 0.16, 0.01, K.paint(0x5a6570), 0.003, -0.02, 0.055, 0.272));
  root.add(K.box(0.08, 0.05, 0.01, K.glow(0xcfe8ff, 0.8), 0.002, -0.17, 0.19, 0.272));
  root.add(K.box(0.09, 0.06, 0.09, K.metal(0x8b9096), 0.01, -0.17, 0.32, 0.12));
  // lattice mast
  const mx = 0.1, mz = -0.08, H = 0.82;
  const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const pt = (c, y) => { const s = 0.1 - 0.06 * (y / H); return [mx + c[0] * s, y, mz + c[1] * s]; };
  for (const c of legs) root.add(rod(pt(c, 0.055), pt(c, H), 0.016, lat, 8));
  for (let k = 0; k < 5; k++) {
    const y0 = 0.055 + k * (H - 0.055) / 5, y1 = 0.055 + (k + 1) * (H - 0.055) / 5;
    for (let i = 0; i < 4; i++) { const a = legs[i], b = legs[(i + 1) % 4]; root.add(rod(pt(a, y0), pt(b, y1), 0.007, lat, 6)); root.add(rod(pt(a, y1), pt(b, y1), 0.008, lat, 6)); }
  }
  root.add(K.at(K.bcyl(0.09, 0.03, dk, 0.008), mx, H, mz));
  root.add(K.at(K.sphere(0.02, K.glow(K.ROLE.rally, 3)), mx + 0.06, H + 0.05, mz + 0.06));
  // rotating dish
  const d = K.group(); d.position.set(mx, H + 0.03, mz); d.rotation.y = aim; root.add(d);
  d.add(K.cyl(0.03, 0.035, 0.07, K.metal(0x7b8086), 12, 0, 0, 0));
  d.add(K.box(0.2, 0.025, 0.04, dk, 0.006, 0, 0.07, 0));
  for (const sx of [-1, 1]) d.add(K.box(0.02, 0.09, 0.04, dk, 0.004, sx * 0.09, 0.07, 0));
  const dish = K.lathe([[0.0, 0.0], [0.07, 0.007], [0.14, 0.03], [0.2, 0.065], [0.24, 0.095], [0.245, 0.104]], new THREE.MeshPhysicalMaterial({ color: 0xf3f5f7, roughness: 0.35, clearcoat: 0.4, side: THREE.DoubleSide }), 40);
  dish.rotation.x = Math.PI / 2 - 0.55; dish.position.set(0, 0.13, -0.02); d.add(dish);
  d.add(rod([0, 0.13, -0.02], [0, 0.13 + Math.cos(0.55) * 0.0 + 0.11, 0.16], 0.006, K.metal(0x666a70)));
  d.add(K.at(K.sphere(0.022, K.paint(K.ROLE.rally)), 0, 0.245, 0.17));
  d.add(K.at(K.sphere(0.012, K.glow(K.ROLE.rally, 2.5)), 0, 0.245, 0.19));
  // whip antenna
  root.add(K.cyl(0.004, 0.006, 0.28, K.metal(0xbbbbbb), 6, mx - 0.07, H, mz - 0.06));
  root.add(K.at(K.sphere(0.012, K.glow(0xffffff, 3)), mx - 0.07, H + 0.285, mz - 0.06));
  return { root, turn: d, h: 1.15 };
}

// ---------------------------------------------------------------- Toxin Sprayer (Plague)
export function toxin(aim = 0.7) {
  const root = K.group(pad('plague'));
  const green = K.paint(0x5fae2c, 0.45), greenB = K.paint(K.ROLE.plague, 0.4), dk = K.paint(0x34383c, 0.5), hz = hazard();
  for (const z of [-0.17, 0.03]) {
    // cradles
    for (const x of [-0.15, 0.15]) root.add(K.box(0.05, 0.08, 0.2, dk, 0.008, x, 0.055, z));
    const tk = K.barrel(0.1, 0.44, green, 28); tk.rotation.y = Math.PI / 2; tk.position.set(-0.22, 0.2, z); root.add(tk);
    for (const sx of [-1, 1]) { const cap = K.sphere(0.1, green, sx * 0.22, 0.2, z, 28); cap.scale.set(0.45, 1, 1); root.add(cap); }
    for (const x of [-0.16, 0.16]) { const band = K.barrel(0.103, 0.05, hz, 28); band.rotation.y = Math.PI / 2; band.position.set(x - 0.025, 0.2, z); root.add(band); }
    root.add(K.at(K.cyl(0.02, 0.02, 0.04, K.metal(0x777777), 10), 0.0, 0.29, z));
  }
  // sight glass with glowing toxin
  const sg = K.barrel(0.022, 0.12, K.glow(K.ROLE.plague, 1.8)); sg.rotation.y = Math.PI / 2; sg.position.set(-0.06, 0.2, 0.135); root.add(sg);
  // pump box and swivel nozzle at the front
  root.add(K.box(0.14, 0.12, 0.1, greenB, 0.012, 0.2, 0.055, 0.25));
  const n = K.group(); n.position.set(0.2, 0.175, 0.25); n.rotation.y = aim; root.add(n);
  n.add(K.cyl(0.035, 0.04, 0.05, dk, 14));
  const arm = K.group(); arm.position.y = 0.05; arm.rotation.x = -0.35; n.add(arm);
  arm.add(K.box(0.04, 0.04, 0.16, K.metal(0x55595e, 0.35), 0.008, 0, 0, 0.06));
  const nz = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.032, 0.08, 14), K.metal(0x2c2f32, 0.4)); nz.rotation.x = Math.PI / 2; nz.position.set(0, 0, 0.18); arm.add(nz);
  arm.add(K.at(K.sphere(0.016, K.glow(K.ROLE.plague, 2.5)), 0, 0, 0.222));
  // hose
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.02, 0.29, 0.03), new THREE.Vector3(0.08, 0.33, 0.14), new THREE.Vector3(0.2, 0.22, 0.22)]);
  root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.014, 8), K.rubber()));
  // drums
  root.add(K.at(K.bcyl(0.05, 0.12, greenB, 0.008), -0.25, 0.055, 0.25));
  root.add(K.at(K.bcyl(0.05, 0.12, K.paint(0x2f3a2a), 0.008), -0.14, 0.055, 0.3));
  // spill
  const sp = new THREE.Mesh(new THREE.CircleGeometry(0.06, 20), K.glow(0x7fd43a, 0.5)); sp.rotation.x = -Math.PI / 2; sp.scale.set(1.4, 1, 1); sp.position.set(0.05, 0.057, 0.3); root.add(sp);
  return { root, turn: n, h: 0.36 };
}

// ---------------------------------------------------------------- Arc Projector (Storm)
export function arc() {
  const root = K.group(pad('storm'));
  const vio = K.paint(K.ROLE.storm, 0.4), dk = K.paint(0x353844, 0.5), cer = new THREE.MeshPhysicalMaterial({ color: 0xece6da, roughness: 0.25, clearcoat: 0.8 }), cu = K.metal(0xc07a45, 0.3);
  root.add(K.box(0.6, 0.11, 0.44, dk, 0.015, 0, 0.055, 0));
  for (const x of [-0.2, 0, 0.2]) root.add(K.box(0.16, 0.06, 0.012, K.glow(K.ROLE.storm, 0.7), 0.004, x, 0.08, 0.222));
  root.add(K.box(0.012, 0.06, 0.3, vio, 0.004, -0.302, 0.08, 0));
  // capacitor bank at the back
  for (let i = 0; i < 4; i++) {
    const x = -0.21 + i * 0.14, z = -0.12;
    root.add(K.at(K.bcyl(0.055, 0.2, K.paint(0x5a5f6c, 0.4), 0.01), x, 0.165, z));
    root.add(K.at(K.bcyl(0.057, 0.03, vio, 0.006), x, 0.29, z));
    const ins = [];
    for (let k = 0; k < 4; k++) { const y = 0.365 + k * 0.03; ins.push([0.02, y], [0.035, y + 0.008], [0.035, y + 0.014], [0.02, y + 0.022]); }
    root.add(K.lathe([[0, 0.365], ...ins, [0, 0.49]], cer, 16));
    root.children[root.children.length - 1].position.set(x, 0, z);
    root.add(K.at(K.sphere(0.018, cu), x, 0.495, z));
  }
  root.add(K.box(0.48, 0.02, 0.025, cu, 0.005, 0, 0.5, -0.12));
  // twin electrodes: ceramic stacks with diverging copper horns
  for (const sx of [-1, 1]) {
    const x = sx * 0.08, z = 0.08;
    const ins = [];
    for (let k = 0; k < 6; k++) { const y = 0.165 + k * 0.035; ins.push([0.028, y], [0.05, y + 0.01], [0.05, y + 0.018], [0.028, y + 0.028]); }
    const st = K.lathe([[0, 0.165], ...ins, [0, 0.38]], cer, 18); st.position.set(x, 0, z); root.add(st);
    root.add(K.at(K.bcyl(0.045, 0.03, vio, 0.006), x, 0.375, z));
    const tip = [sx * 0.24, 0.78, z + 0.02];
    root.add(rod([x, 0.4, z], [sx * 0.12, 0.55, z], 0.024, cu));
    root.add(rod([sx * 0.12, 0.55, z], tip, 0.02, cu));
    root.add(K.at(K.sphere(0.04, K.glow(K.ROLE.storm, 3)), ...tip));
  }
  // thick cables
  for (const sx of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(sx * 0.21, 0.5, -0.12), new THREE.Vector3(sx * 0.2, 0.36, -0.02), new THREE.Vector3(sx * 0.08, 0.37, 0.08)]);
    root.add(new THREE.Mesh(new THREE.TubeGeometry(c, 16, 0.012, 8), K.rubber()));
  }
  return { root, turn: null, h: 0.8, tips: [[-0.24, 0.78, 0.1], [0.24, 0.78, 0.1]] };
}

export const BUILDERS = { shooter: mgNest, bombard: howitzer, snare: cryo, treasury: bank, marksman: sniper, rally: radar, plague: toxin, storm: arc };
