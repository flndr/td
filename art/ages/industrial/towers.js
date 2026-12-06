// The eight Industrial tower forms (around 1880). Each builder: ({ aim, t }) -> { root, turn?, anim?, muzzles? }.
// Units: tiles. +Z = front, y up. Cast iron, brass, rivets, brick, copper, glass; role colour as enamel
// paint, lenses and trim.
import * as K from '../../kit/index.js';
import { M, pad, ironWheel, pipe, chimney, smokePuff, gear } from './lib.js';
const { THREE, ROLE, ROLE_PAINT } = K;

// ---------------------------------------------------------------- Gatling Gun (Shooter, cyan)
// A cluster of six barrels in a brass breech housing on a cyan two-wheeled carriage with a trail,
// a tall brass gravity hopper on top and a side crank. Static: a low curved brick breastwork behind.
export function gatling() {
  const root = K.group(pad('shooter'));
  const brick = M.brick(), cap = M.stone(0x7a756b);
  // breastwork: a low brick arc at the back with a stone coping, and two ammunition boxes
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (1.05 + i * 0.15), r = 0.33;
    const seg = K.group(K.box(0.15, 0.1, 0.07, brick, 0.008), K.box(0.16, 0.025, 0.085, cap, 0.006, 0, 0.1, 0));
    seg.position.set(Math.cos(a) * r, 0.055, Math.sin(a) * r); seg.rotation.y = -a - Math.PI / 2; root.add(seg);
  }
  const crate = M.planks(0x5c4630, 'x');
  root.add(K.at(K.box(0.1, 0.06, 0.07, crate, 0.008), 0.25, 0.055, 0.12));
  root.add(K.at(K.box(0.1, 0.012, 0.074, M.enamel('shooter', 0), 0.004), 0.25, 0.1, 0.12));

  const t = K.group(); t.position.set(0, 0.055, 0.02); root.add(t);
  const tt = K.group(); tt.scale.setScalar(1.4); t.add(tt);
  const cy = M.enamel('shooter'), cyB = M.trim('shooter'), iron = M.ironD(), brass = M.brass();
  // carriage: two cheeks and a trail running back to the ground
  for (const sx of [-1, 1]) { const ch = K.profile([[-0.06, 0.08], [0.1, 0.12], [0.12, 0.2], [0.02, 0.22], [-0.08, 0.16]], 0.025, cy, 0.006); ch.position.x = sx * 0.075; tt.add(ch); }
  const trail = K.box(0.07, 0.05, 0.22, cy, 0.01, 0, 0.0, -0.14); trail.rotation.x = -0.4; trail.position.y = 0.06; tt.add(trail);
  tt.add(K.box(0.09, 0.02, 0.05, iron, 0.005, 0, 0.0, -0.25));
  // axle and wheels
  tt.add(K.rod([-0.17, 0.1, 0.02], [0.17, 0.1, 0.02], 0.014, iron));
  for (const sx of [-1, 1]) { const w = ironWheel(0.105, 0.035, { n: 10, spokes: cy }); w.position.set(sx * 0.15, 0.1, 0.02); tt.add(w); }
  // gun: breech housing, barrel cluster, muzzle ring
  const gun = K.group(); gun.position.set(0, 0.2, 0.02); gun.rotation.x = -0.06; tt.add(gun);
  gun.add(K.box(0.1, 0.09, 0.12, brass, 0.014, 0, -0.045, -0.07));
  gun.add(K.at(K.box(0.104, 0.02, 0.124, cyB, 0.004), 0, 0.03, -0.07));
  const n = 6, R = 0.032;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2;
    const b = K.barrel(0.014, 0.34, iron, 10); b.position.set(Math.cos(a) * R, Math.sin(a) * R, -0.02); gun.add(b);
  }
  for (const z of [0.02, 0.33]) { const ring = K.barrel(0.046, 0.025, brass, 18); ring.position.z = z; gun.add(ring); }
  const mid = K.barrel(0.04, 0.02, iron, 18); mid.position.z = 0.18; gun.add(mid);
  // hopper: a tall brass magazine box on top
  gun.add(K.box(0.06, 0.16, 0.08, brass, 0.01, 0, 0.0, -0.05));
  gun.add(K.box(0.066, 0.022, 0.086, cyB, 0.004, 0, 0.15, -0.05));
  // crank on the right
  gun.add(K.rod([0.05, -0.01, -0.09], [0.09, -0.01, -0.09], 0.008, iron));
  gun.add(K.rod([0.09, -0.01, -0.09], [0.09, -0.07, -0.11], 0.008, iron));
  gun.add(K.at(K.sphere(0.014, K.wood(0x3e2a18)), 0.1, -0.07, -0.11));
  // riveted cyan shield plate in front of the wheels, barrels through it
  const sh = K.box(0.36, 0.17, 0.018, cy, 0.008, 0, 0.09, 0.15); sh.rotation.x = -0.1; tt.add(sh);
  tt.add(K.box(0.364, 0.02, 0.022, K.brass(), 0.004, 0, 0.255, 0.165));
  tt.add(K.rivets([-0.16, 0.12, 0.162], [0.16, 0.12, 0.162], 9, K.brass(), 0.007));
  // cyan lens on the sight
  gun.add(K.at(K.sphere(0.012, K.glow(ROLE.shooter, 2)), 0, 0.055, 0.02));
  const mz = K.muzzle(gun, 0, 0, 0.36);
  return { root, turn: t, muzzles: [mz] };
}

// ---------------------------------------------------------------- Field Cannon (Bombard, blue)
// A long cast-iron muzzle-loader with reinforcing rings on a blue carriage with two big spoked wheels;
// a pyramid of cannonballs and a rammer on the pad (static).
export function fieldCannon() {
  const root = K.group(pad('bombard'));
  const iron = M.ironD(), ball = K.iron(0x262422, { c2: 0x4a2a18, rough: 0.55 });
  // cannonball pyramid, back left
  const bx = -0.24, bz = -0.2, br = 0.032;
  for (const [i, j, k] of [[0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 1, 0], [1, 1, 0], [0, 2, 0], [0.33, 0.33, 1], [1.33, 0.33, 1], [0.33, 1.33, 1], [0.67, 0.67, 2]]) {
    root.add(K.sphere(br, ball, bx + (i + j * 0.5) * br * 2 - 0.05, 0.055 + br + k * br * 1.6, bz + j * br * 1.73 - 0.04, 12));
  }
  root.add(K.at(K.box(0.2, 0.012, 0.18, M.planks(0x4e3a26, 'x'), 0.004), bx, 0.055, bz));
  // rammer and sponge leaning on a rest, back right
  root.add(K.rod([0.18, 0.06, -0.3], [0.3, 0.2, -0.05], 0.01, M.timber(0x6a4a2c)));
  root.add(K.at(K.cyl(0.022, 0.022, 0.06, K.cloth(0x3a3630), 12), 0.3, 0.19, -0.05));

  const t = K.group(); t.position.set(0, 0.055, 0); root.add(t);
  const bl = M.enamel('bombard'), blB = M.trim('bombard');
  const g = K.group(); g.scale.setScalar(1.25); t.add(g);
  // carriage: a block trail running back to the ground with blue cheeks
  for (const sx of [-1, 1]) { const ch = K.profile([[-0.05, 0.1], [0.08, 0.13], [0.09, 0.2], [-0.02, 0.21], [-0.28, 0.02], [-0.3, 0.0], [-0.22, 0.0]], 0.026, bl, 0.006); ch.position.x = sx * 0.06; g.add(ch); }
  g.add(K.box(0.12, 0.03, 0.08, M.planks(0x4e3a26, 'z'), 0.005, 0, 0.0, -0.27));
  g.add(K.box(0.15, 0.022, 0.03, blB, 0.004, 0, 0.12, 0.03));
  g.add(K.rod([-0.2, 0.15, 0.0], [0.2, 0.15, 0.0], 0.016, iron));
  for (const sx of [-1, 1]) { const w = ironWheel(0.15, 0.035, { n: 12, spokes: bl }); w.position.set(sx * 0.18, 0.15, 0.0); g.add(w); }
  // barrel: trunnions on the axle line, breech knob behind, rings, muzzle swell
  const b = K.group(); b.position.set(0, 0.215, 0.0); b.rotation.x = -0.12; g.add(b);
  const prof = [[0, -0.14], [0.03, -0.14], [0.055, -0.12], [0.062, -0.09], [0.062, -0.07], [0.056, -0.06], [0.05, 0.2], [0.043, 0.36], [0.05, 0.38], [0.05, 0.4], [0.034, 0.41], [0.0, 0.41]];
  const lb = K.lathe(prof.map(([r, y]) => [r, y]), iron, 24); lb.rotation.x = Math.PI / 2; b.add(lb);
  b.add(K.at(K.sphere(0.028, iron), 0, 0, -0.16));
  for (const z of [-0.06, 0.12]) { const ring = K.barrel(0.06, 0.02, blB, 24); ring.position.z = z; b.add(ring); }
  const bore = new THREE.Mesh(new THREE.CircleGeometry(0.024, 16), K.surface('plain', 0x0a0a0a, { rough: 1, grime: 0 })); bore.position.z = 0.4105; b.add(bore);
  b.add(K.rod([-0.075, 0, 0], [0.075, 0, 0], 0.02, iron));
  const mz = K.muzzle(b, 0, 0, 0.42);
  return { root, turn: t, muzzles: [mz] };
}

// ---------------------------------------------------------------- Barbed-Wire Post (Snare, ice blue)
// Four ice-blue iron posts around the pad, joined by coils of barbed wire, a hand winch with a
// big wire drum in front. Does not aim.
function coil(a, b, R, turns, mat) {
  // a concertina coil from a to b ([x, y, z] centres), as a helix tube
  const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), dir = Bv.clone().sub(A), L = dir.length(); dir.normalize();
  const up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3().crossVectors(dir, up).normalize();
  const pts = [];
  const n = Math.round(turns * 14);
  for (let i = 0; i <= n; i++) {
    const u = i / n, ang = u * turns * Math.PI * 2;
    const p = A.clone().addScaledVector(dir, u * L).addScaledVector(up, Math.cos(ang) * R).addScaledVector(side, Math.sin(ang) * R);
    pts.push(p.toArray());
  }
  const g = K.group(K.tube(pts, 0.0075, mat, n * 2, 5));
  // barbs: little knots along the coil
  for (let i = 3; i < pts.length; i += 5) g.add(K.at(K.sphere(0.011, mat, 0, 0, 0, 6), ...pts[i]));
  return g;
}
export function barbedWire() {
  const root = K.group(pad('snare'));
  const ice = M.enamel('snare'), iceB = M.trim('snare'), iron = M.iron(), wire = K.steel(0xa4a6a8, { rough: 0.45 });
  // earth mound inside the pad
  root.add(K.at(K.lathe([[0, 0], [0.34, 0], [0.3, 0.025], [0.15, 0.04], [0, 0.045]], K.stone(0x2f2a24, { c2: 0x24201b }), 28), 0, 0.055, 0));
  const posts = [];
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i - 2) * 0.95 + Math.PI; // around the back and sides
    posts.push([Math.cos(a) * 0.3, Math.sin(a) * 0.3]);
  }
  const H = 0.4;
  posts.forEach(([x, z], i) => {
    const p = K.box(0.05, H, 0.05, ice, 0.008, x, 0.06, z); p.rotation.y = i * 0.4; root.add(p);
    root.add(K.at(K.box(0.064, 0.03, 0.064, iron, 0.006), x, 0.06 + H, z));
    root.add(K.at(K.box(0.06, 0.05, 0.06, iron, 0.006), x, 0.06, z));
  });
  for (let i = 0; i < posts.length - 1; i++) {
    const [x0, z0] = posts[i], [x1, z1] = posts[i + 1];
    root.add(coil([x0, 0.15, z0], [x1, 0.15, z1], 0.08, 5, wire));
    root.add(K.rod([x0, 0.36, z0], [x1, 0.36, z1], 0.005, wire));
    root.add(K.rod([x0, 0.27, z0], [x1, 0.27, z1], 0.005, wire));
  }
  // the winch: an ice-blue frame with a wire drum and a crank
  const w = K.group(); w.position.set(0.02, 0.07, 0.12); root.add(w);
  for (const sx of [-1, 1]) { const fr = K.profile([[-0.07, 0], [0.07, 0], [0.03, 0.16], [-0.03, 0.16]], 0.03, ice, 0.006); fr.position.x = sx * 0.11; w.add(fr); }
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.19, 24), K.surface('rope', 0x9a9c9e, { rough: 0.5, metal: 0.6, axis: 'x' }));
  drum.rotation.z = Math.PI / 2; drum.position.y = 0.12; w.add(drum);
  for (const sx of [-1, 1]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.014, 24), iceB); f.rotation.z = Math.PI / 2; f.position.set(sx * 0.1, 0.12, 0); w.add(f); }
  w.add(K.rod([0.13, 0.12, 0], [0.17, 0.12, 0], 0.01, iron));
  w.add(K.rod([0.17, 0.12, 0], [0.17, 0.05, 0.04], 0.01, iron));
  w.add(K.at(K.sphere(0.016, K.wood(0x3e2a18)), 0.185, 0.05, 0.04));
  // wire paid out from the drum to the front
  w.add(K.tube([[0, 0.05, 0.06], [0.0, 0.02, 0.14], [-0.05, -0.0, 0.2]], 0.006, wire));
  return { root, muzzles: [K.muzzle(root, 0.02, 0.2, 0.2)] };
}

// ---------------------------------------------------------------- Factory (Treasury, gold)
// A low brick workshop with a saw-tooth roof of glazed north lights, one small chimney, gold trim and
// a big gold gear wheel on its front that turns; smoke rises from the chimney (idle loop).
export function factory({ t = 0 } = {}) {
  const root = K.group(pad('treasury', { r: 0.43 }));
  const brick = M.brick(0x86604a), stone = M.stone(0x8c8476), gold = K.gold(), roof = K.paint(0x3c3f44, { panels: 0.06 }), gl = K.glass(0x3a5262);
  const W = 0.56, D = 0.42, H = 0.24, y0 = 0.055, z0 = -0.03;
  root.add(K.box(W, H, D, brick, 0.012, 0, y0, z0));
  root.add(K.box(W + 0.02, 0.03, D + 0.02, stone, 0.006, 0, y0, z0)); // plinth
  root.add(K.box(W + 0.024, 0.026, D + 0.024, gold, 0.005, 0, y0 + H - 0.026, z0)); // gold cornice band
  // saw-tooth roof: 3 teeth running across x, glass faces to the back (north), slopes to the front
  const n = 3, tw = D / n;
  for (let i = 0; i < n; i++) {
    const zb = z0 - D / 2 + i * tw;
    const tooth = K.profile([[zb, 0], [zb + tw, 0], [zb, 0.12]], W, roof, 0.006); tooth.position.y = y0 + H; root.add(tooth);
    const pane = K.box(W - 0.06, 0.1, 0.008, gl, 0.002, 0, y0 + H + 0.008, zb - 0.002); root.add(pane);
    root.add(K.box(W + 0.01, 0.014, 0.02, gold, 0.003, 0, y0 + H + 0.112, zb + 0.004));
  }
  // windows and a door on the front, gold-framed
  for (const x of [-0.2]) {
    root.add(K.box(0.1, 0.11, 0.01, gl, 0.003, x, y0 + 0.07, z0 + D / 2 + 0.002));
    root.add(K.box(0.11, 0.014, 0.016, stone, 0.003, x, y0 + 0.18, z0 + D / 2 + 0.002));
  }
  root.add(K.box(0.11, 0.15, 0.01, K.planks(0x4a3826, { axis: 'y', size: 0.03 }), 0.003, -0.18 + 0.115, y0, z0 + D / 2 + 0.001));
  // single small chimney, back right
  const ch = chimney(0.075, 0.36, M.brick(0x6e4a3a)); ch.position.set(0.2, y0 + H, z0 - 0.12); root.add(ch);
  root.add(K.at(K.box(0.082, 0.018, 0.082, gold, 0.004), 0.2, y0 + H + 0.22, z0 - 0.12));
  // gear axle housing on the right side
  root.add(K.at(K.box(0.07, 0.07, 0.03, M.iron(), 0.008), 0.15, y0 + 0.125, z0 + D / 2 + 0.01));
  // anim: the gear (on the right end wall, facing +x), and smoke from the chimney
  const anim = K.group(); root.add(anim);
  const gr = gear(0.13, 0.03, 12, gold, M.iron());
  gr.position.set(0.15, y0 + 0.16, z0 + D / 2 + 0.035);
  gr.rotateZ(t * Math.PI * 2 / 12);
  anim.add(gr);
  for (let k = 0; k < 3; k++) {
    const u = (t + k / 3) % 1;
    const p = smokePuff(0.035 + u * 0.03, 0x8a8784, 11 + k);
    p.position.set(0.2 + u * 0.06, y0 + H + 0.4 + u * 0.2, z0 - 0.12 + u * 0.03); anim.add(p);
  }
  return { root, anim, muzzles: [K.muzzle(root, 0, y0 + H + 0.15, 0)] };
}

// ---------------------------------------------------------------- Sharpshooter (Marksman, mint)
// A tall timber watchtower with a mint-painted plank parapet; on top a marksman with a very long rifle
// (the turning part).
export function sharpshooter() {
  const root = K.group(pad('marksman'));
  const tim = M.timber(0x5a3f28), mint = M.enamel('marksman'), mintB = M.trim('marksman'), plank = M.planks(0x6b5035, 'x');
  const h = 0.5, w0 = 0.2, w1 = 0.15;
  const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [sx, sz] of legs) root.add(K.rod([sx * w0, 0.055, sz * w0], [sx * w1, h, sz * w1], 0.022, tim, 8));
  for (const y of [0.2]) for (let i = 0; i < 4; i++) {
    const [ax, az] = legs[i], [bx, bz] = legs[(i + 1) % 4];
    const f = (yy) => w0 + (w1 - w0) * (yy / h);
    root.add(K.rod([ax * f(0.06), 0.06, az * f(0.06)], [bx * f(y + 0.2), y + 0.2, bz * f(y + 0.2)], 0.011, tim, 6));
    root.add(K.rod([ax * f(y), y, az * f(y)], [bx * f(y), y, bz * f(y)], 0.012, tim, 6));
  }
  root.add(K.ladder([0.06, 0.06, w0 + 0.05], [0.06, h, w1 + 0.02], 0.07, tim));
  // platform and mint parapet
  root.add(K.box(0.4, 0.03, 0.4, plank, 0.006, 0, h, 0));
  for (const [ww, dd, x, z] of [[0.4, 0.025, 0, 0.19], [0.4, 0.025, 0, -0.19], [0.025, 0.4, 0.19, 0], [0.025, 0.4, -0.19, 0]]) root.add(K.box(ww, 0.09, dd, mint, 0.006, x, h + 0.03, z));
  for (const [x, z] of [[0.19, 0.19], [-0.19, 0.19], [0.19, -0.19], [-0.19, -0.19]]) root.add(K.box(0.04, 0.11, 0.04, tim, 0.006, x, h + 0.03, z));
  // the marksman (turning part)
  const t = K.group(); t.position.set(0, h + 0.03, 0); root.add(t);
  const m = K.humanoid({ phase: 0, pose: 'aim', stride: 0, pack: false, headgear: 'cap', mats: { top: K.paint(0x3e5a48, { panels: 0, rough: 0.7 }), bottom: K.paint(0x2e2b28, { panels: 0 }), cap: mint } });
  m.g.scale.setScalar(1.05); m.g.position.set(0, -0.02, -0.04); t.add(m.g);
  const r = K.group(); r.position.set(0.035, 0.27, 0.0); t.add(r);
  r.add(K.box(0.026, 0.035, 0.14, K.wood(0x5a3d26, { axis: 'z' }), 0.006, 0, -0.018, -0.02));
  const bl = K.barrel(0.011, 0.42, K.gunmetal()); bl.position.set(0, 0.0, 0.03); r.add(bl);
  const sc = K.barrel(0.013, 0.14, K.brass()); sc.position.set(0, 0.026, 0.02); r.add(sc);
  r.add(K.at(K.sphere(0.012, K.glow(ROLE.marksman, 2.6)), 0, 0.026, 0.165));
  const mz = K.muzzle(r, 0, 0, 0.46);
  return { root, turn: t, muzzles: [mz] };
}

// ---------------------------------------------------------------- Signal Tower (Rally, white)
// A white iron lattice mast with two semaphore arms that swing (idle loop) and a lamp on top; at its
// foot a small boiler hut with a brass steam whistle that puffs.
export function signalTower({ t = 0 } = {}) {
  const root = K.group(pad('rally'));
  const wh = M.enamel('rally', 0.1), whB = M.trim('rally'), dk = K.paint(0x34373b, { panels: 0 }), brick = M.brick(0x7a4a36);
  const mx = 0.06, mz = -0.06, H = 0.82;
  const mast = K.lattice(0.11, 0.035, H - 0.055, 6, wh, 0.017, 0.008); mast.position.set(mx, 0.055, mz); root.add(mast);
  root.add(K.at(K.box(0.09, 0.03, 0.09, dk, 0.006), mx, H, mz));
  root.add(K.at(K.lamp(0.024, M.brass(), 0xfff4d0, 2.2), mx, H + 0.03, mz + 0.02));
  root.add(K.cyl(0.0, 0.035, 0.04, dk, 10, mx, H + 0.08, mz));
  // semaphore post: arms pivot at the mast's front face
  root.add(K.at(K.box(0.03, 0.05, 0.03, dk, 0.004), mx, H - 0.2, mz + 0.05));
  // boiler hut, front left
  const hx = -0.15, hz = 0.12;
  root.add(K.box(0.2, 0.17, 0.18, brick, 0.01, hx, 0.055, hz));
  const hr = K.profile([[-0.11, 0], [0.11, 0], [0, 0.06]], 0.22, K.paint(0x3c3f44, { panels: 0.06 }), 0.006); hr.position.set(hx, 0.225, hz); root.add(hr);
  root.add(K.box(0.07, 0.11, 0.01, K.planks(0x4a3826, { axis: 'y', size: 0.03 }), 0.003, hx + 0.04, 0.055, hz + 0.091));
  root.add(K.box(0.205, 0.02, 0.185, wh, 0.004, hx, 0.19, hz));
  // whistle: a brass pipe up the hut's side with a bell whistle
  root.add(K.cyl(0.012, 0.012, 0.18, M.copper(), 10, hx - 0.07, 0.225, hz - 0.03));
  root.add(K.at(K.lathe([[0.0, 0], [0.022, 0], [0.026, 0.05], [0.02, 0.07], [0.0, 0.075]], K.brass(), 16), hx - 0.07, 0.4, hz - 0.03));
  // anim: semaphore arms and whistle steam
  const anim = K.group(); root.add(anim);
  const ph = t * Math.PI * 2;
  const arms = [[0.7 + 0.6 * Math.sin(ph), H - 0.14, 1], [-0.5 + 0.6 * Math.sin(ph + 2.1), H - 0.36, 1]];
  for (const [ang, y, side] of arms) {
    const a = K.group(); a.position.set(mx + side * 0.03, y, mz + 0.07); a.rotation.z = side * ang; anim.add(a);
    a.add(K.box(0.34, 0.065, 0.024, wh, 0.006, side * 0.18, -0.032, 0));
    for (const u of [0.12, 0.3]) a.add(K.box(0.06, 0.067, 0.026, K.paint(0x2a2c30, { panels: 0 }), 0.004, side * u, -0.033, 0));
    a.add(K.at(K.sphere(0.012, K.glow(ROLE.rally, 2)), side * 0.02, 0, 0.012));
  }
  const u = t;
  if (u < 0.5) { const p = smokePuff(0.03 + u * 0.06, 0xd8d8d6, 5); p.position.set(hx - 0.07 - u * 0.04, 0.5 + u * 0.15, hz - 0.03); anim.add(p); }
  return { root, anim, muzzles: [K.muzzle(root, mx, H + 0.06, mz)] };
}

// ---------------------------------------------------------------- Chem Works (Plague, green)
// A riveted brass tank on iron cradles at the back, pipes to a rack of glowing green glass vials, and a
// green launcher tube on a swivel that aims.
export function chemWorks() {
  const root = K.group(pad('plague'));
  const brass = M.brass(), iron = M.ironD(), green = M.enamel('plague'), greenB = M.trim('plague'), cu = M.copper();
  // horizontal brass tank, back
  const z = -0.15;
  for (const x of [-0.17, 0.17]) root.add(K.box(0.05, 0.08, 0.2, iron, 0.008, x, 0.055, z));
  const tk = K.barrel(0.11, 0.46, brass, 28); tk.rotation.y = Math.PI / 2; tk.position.set(-0.23, 0.2, z); root.add(tk);
  for (const sx of [-1, 1]) { const cap = K.sphere(0.11, brass, sx * 0.23, 0.2, z, 24); cap.scale.set(0.4, 1, 1); root.add(cap); }
  for (const x of [-0.12, 0.12]) { const band = K.barrel(0.114, 0.035, green, 28); band.rotation.y = Math.PI / 2; band.position.set(x - 0.017, 0.2, z); root.add(band); }
  root.add(K.at(K.cyl(0.03, 0.03, 0.05, cu, 12), 0.0, 0.3, z));
  root.add(K.at(K.sphere(0.03, cu), 0.0, 0.35, z));
  // vial rack: front left, iron frame with green glass vials
  const rx = -0.2, rz = 0.13;
  root.add(K.box(0.18, 0.03, 0.13, iron, 0.006, rx, 0.055, rz));
  root.add(K.box(0.18, 0.02, 0.13, iron, 0.006, rx, 0.17, rz));
  for (const [x, zz] of [[-0.07, -0.04], [0.07, -0.04], [-0.07, 0.04], [0.07, 0.04]]) root.add(K.cyl(0.008, 0.008, 0.12, iron, 6, rx + x, 0.06, rz + zz));
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    const x = rx - 0.05 + i * 0.05, zz = rz - 0.03 + j * 0.06;
    root.add(K.at(K.lathe([[0, 0], [0.018, 0], [0.02, 0.03], [0.018, 0.06], [0.008, 0.07], [0.008, 0.085], [0, 0.085]], K.glow(ROLE.plague, 1.1 + (i + j) % 2 * 0.6), 12), x, 0.085, zz));
  }
  // pipes from tank to rack and to the launcher
  root.add(pipe([[-0.15, 0.25, z + 0.08], [-0.15, 0.25, 0.04], [-0.2, 0.22, 0.08]], 0.014, cu, brass));
  root.add(pipe([[0.1, 0.12, z + 0.1], [0.1, 0.12, 0.02], [0.13, 0.12, 0.08]], 0.014, cu, brass));
  // launcher on a swivel, front right
  const lx = 0.13, lz = 0.12;
  root.add(K.at(K.bcyl(0.09, 0.06, iron, 0.01), lx, 0.055, lz));
  const t = K.group(); t.position.set(lx, 0.115, lz); root.add(t);
  t.add(K.cyl(0.07, 0.075, 0.03, green, 18));
  for (const sx of [-1, 1]) t.add(K.box(0.02, 0.09, 0.06, green, 0.005, sx * 0.055, 0.02, 0));
  const tube = K.group(); tube.position.set(0, 0.09, 0); tube.rotation.x = -0.55; t.add(tube);
  const tb = K.barrel(0.04, 0.24, K.paint(0x3d5a2a, { panels: 0 }), 18); tb.position.z = -0.08; tube.add(tb);
  for (const zz of [-0.06, 0.13]) { const r = K.barrel(0.046, 0.022, brass, 18); r.position.z = zz; tube.add(r); }
  const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.032, 16), K.glow(ROLE.plague, 1.6)); mouth.position.z = 0.161; tube.add(mouth);
  tube.add(K.rod([-0.05, 0, 0], [0.05, 0, 0], 0.014, iron));
  const mz = K.muzzle(tube, 0, 0, 0.17);
  return { root, turn: t, muzzles: [mz] };
}

// ---------------------------------------------------------------- Tesla Coil (Storm, violet)
// Not a coil column with a ball or ring on top: a laboratory transformer. A fat copper winding sits
// inside an open riveted iron cage on an octagonal plinth with a violet enamel band; on the cage's
// violet roof plate stand two tall ribbed porcelain insulator stacks, and from their tops two copper
// horns spread apart in a V (a horn gap) with an arc that climbs between them (idle loop). Cables run
// from the winding to the stacks.
function insulator(h, mat, capMat) {
  // ribbed porcelain stack: a core with sheds (discs) along it, a metal cap on top
  const g = K.group(K.cyl(0.03, 0.034, h, mat, 12));
  const n = Math.max(2, Math.round(h / 0.05));
  for (let i = 0; i < n; i++) g.add(K.at(K.lathe([[0.03, 0], [0.066, 0.01], [0.06, 0.022], [0.03, 0.03]], mat, 18), 0, 0.012 + i * (h - 0.03) / n, 0));
  g.add(K.at(K.cyl(0.04, 0.04, 0.035, capMat, 12), 0, h, 0));
  return g;
}
export function teslaCoil({ t = 0 } = {}) {
  const root = K.group(pad('storm'));
  const vio = M.enamel('storm'), vioB = M.trim('storm'), cu = M.copper(), iron = M.ironD(), ir2 = M.iron();
  const por = K.ceramic(0xe4dfd2), brass = M.brass();
  const y0 = 0.055;
  // octagonal iron plinth with a violet band
  root.add(K.at(K.bcyl(0.29, 0.1, ir2, 0.012, 8), 0, y0, 0));
  root.add(K.at(K.bcyl(0.295, 0.032, vio, 0.006, 8), 0, y0 + 0.035, 0));
  const yb = y0 + 0.1;
  // copper winding: a fat drum of copper turns on a dark core, with end cheeks
  const Hw = 0.27, Rw = 0.12;
  root.add(K.at(K.cyl(Rw - 0.02, Rw - 0.02, Hw, K.paint(0x2a2622, { panels: 0 }), 18), 0, yb, 0));
  for (let i = 0; i < 10; i++) root.add(K.at(K.bcyl(Rw, 0.022, cu, 0.006, 24), 0, yb + 0.02 + i * 0.024, 0));
  for (const y of [yb, yb + Hw - 0.02]) root.add(K.at(K.bcyl(Rw + 0.02, 0.022, iron, 0.005, 24), 0, y, 0));
  // open iron cage: four corner angle posts, rails at three heights, riveted
  const C = 0.17, Hc = 0.3;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) root.add(K.box(0.032, Hc, 0.032, iron, 0.006, sx * C, yb, sz * C));
  for (const y of [yb + 0.1, yb + 0.22]) for (const [w, d, x, z] of [[2 * C, 0.018, 0, C], [2 * C, 0.018, 0, -C], [0.018, 2 * C, C, 0], [0.018, 2 * C, -C, 0]]) root.add(K.box(w + 0.02, 0.018, d + 0.002, iron, 0.004, x, y, z));
  // vertical bars on the front and west faces (the faces the camera sees)
  for (let i = 1; i < 4; i++) { const u = -C + i * C / 2; root.add(K.box(0.012, Hc, 0.012, iron, 0.003, u, yb, C)); root.add(K.box(0.012, Hc, 0.012, iron, 0.003, -C, yb, u)); }
  // roof plate: violet enamel with an iron rim
  const yr = yb + Hc;
  root.add(K.box(2 * C + 0.06, 0.03, 2 * C + 0.06, iron, 0.008, 0, yr, 0));
  root.add(K.box(2 * C + 0.035, 0.022, 2 * C + 0.035, vio, 0.006, 0, yr + 0.03, 0));
  root.add(K.box(2 * C - 0.03, 0.026, 2 * C - 0.03, iron, 0.006, 0, yr + 0.03, 0));
  // two porcelain insulator stacks on the roof, violet caps
  const Hi = 0.22, xs = 0.09, top = yr + 0.052 + Hi + 0.03;
  for (const sx of [-1, 1]) {
    root.add(K.at(K.bcyl(0.045, 0.02, brass, 0.004, 12), sx * xs, yr + 0.052, 0));
    const st = insulator(Hi, por, vioB); st.position.set(sx * xs, yr + 0.052, 0); root.add(st);
  }
  // copper horns: from each cap, up and outwards in a V
  const horn = (sx) => [[sx * xs, top - 0.01, 0], [sx * (xs - 0.01), top + 0.06, 0], [sx * (xs + 0.03), top + 0.13, 0], [sx * (xs + 0.1), top + 0.2, 0]];
  for (const sx of [-1, 1]) root.add(K.taper(horn(sx), 0.022, 0.013, cu, 16, 8));
  // cables from the winding's top cheek to the stack bases, and small insulators on the plinth front
  for (const sx of [-1, 1]) root.add(K.tube([[sx * 0.06, yb + Hw, 0.08], [sx * 0.1, yr - 0.02, 0.13], [sx * xs, yr + 0.06, 0.04]], 0.008, K.rubber(), 12, 6));
  for (const sx of [-1, 1]) { const st = insulator(0.08, por, vioB); st.position.set(sx * 0.2, yb, 0.2); root.add(st); }
  // anim: the arc climbs the horn gap (4 frames), bright violet-white, with a glow on the horn tips
  const anim = K.group(); root.add(anim);
  const k = Math.floor(t * 4) % 4, u = 0.15 + k * 0.27, rng = K.rng(71 + k);
  const ha = horn(-1), hb = horn(1);
  const lerp3 = (P, v) => { const f = v * (P.length - 1), i = Math.min(P.length - 2, Math.floor(f)), r = f - i; return [0, 1, 2].map((c) => P[i][c] + (P[i + 1][c] - P[i][c]) * r); };
  const A = lerp3(ha, u), Bp = lerp3(hb, u), pts = [];
  for (let i = 0; i <= 6; i++) {
    const v = i / 6, jit = i === 0 || i === 6 ? 0 : 0.03;
    pts.push([A[0] + (Bp[0] - A[0]) * v + (rng() - 0.5) * jit * 0.5, A[1] + (Bp[1] - A[1]) * v + Math.sin(v * Math.PI) * (0.03 + k * 0.012) + (rng() - 0.5) * jit, A[2] + (rng() - 0.5) * jit]);
  }
  for (let i = 0; i < 6; i++) anim.add(K.rod(pts[i], pts[i + 1], 0.009, K.glow(0xeadcff, 3)));
  for (let i = 0; i < 6; i++) anim.add(K.rod(pts[i], pts[i + 1], 0.02, K.glow(ROLE.storm, 0.9)));
  // the winding glows faintly through the cage
  anim.add(K.at(K.cyl(Rw + 0.003, Rw + 0.003, 0.02, K.glow(ROLE.storm, 0.8 + (k % 2) * 0.8), 24), 0, yb + 0.12 + (k % 2) * 0.05, 0));
  return { root, anim, muzzles: [K.muzzle(root, 0, top + 0.12, 0)] };
}

export const TOWERS = {
  shooter: { id: 'gatling-gun', name: 'Gatling Gun', build: gatling },
  bombard: { id: 'field-cannon', name: 'Field Cannon', build: fieldCannon },
  snare: { id: 'barbed-wire-post', name: 'Barbed-Wire Post', build: barbedWire },
  treasury: { id: 'factory', name: 'Factory', build: factory, idle: { frames: 6, fps: 6 } },
  marksman: { id: 'sharpshooter', name: 'Sharpshooter', build: sharpshooter },
  rally: { id: 'signal-tower', name: 'Signal Tower', build: signalTower, idle: { frames: 6, fps: 4 }, tallOk: true },
  plague: { id: 'chem-works', name: 'Chem Works', build: chemWorks },
  storm: { id: 'lightning-cage', name: 'Lightning Cage', build: teslaCoil, idle: { frames: 4, fps: 10 } },
};
