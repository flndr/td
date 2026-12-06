// The eight Future tower forms. Each builder: ({ aim, t }) -> { root, turn?, anim?, muzzles? }.
// Units: tiles. +Z = front, y up. White ceramic, graphite, glass, a little alien alloy and crystal;
// role colour as lit lenses, bands and trim. Silhouettes: Pulse Laser a small gimballed disc with two
// prongs, Nova Cannon a big finned block, Rail Lance a long thin line, Stasis Emitter a hovering ring,
// Matter Forge a low open fabricator with gold, Uplink Spire a needle, Nanite Hive a cluster of hex
// canisters, Storm Lattice a spiky crown of crystal shards.
import * as K from '../../kit/index.js';
import { white, whiteP, ivory, graph, graphP, slate, alloy, chrome, dglass, lit, rolePaint, crys, pad, lens, hexPrism, shard, arc, puff } from './lib.js';
const { THREE, ROLE, ROLE_PAINT } = K;

// ---------------------------------------------------------------- Pulse Laser (Shooter, cyan)
// A compact gimballed turret: a white ceramic pod held in a fork, two short emitter prongs with cyan lenses.
export function pulseLaser() {
  const root = K.group(pad('shooter'));
  const W = white(), Wp = whiteP(), G = graphP(), cyan = rolePaint('shooter'), cyL = lit('shooter', 2.4);
  // plinth: graphite octagon and a ceramic collar with a lit cyan band
  root.add(K.at(K.bcyl(0.25, 0.06, graph(), 0.012, 8), 0, 0.05, 0));
  root.add(K.at(K.lathe([[0, 0], [0.19, 0], [0.19, 0.02], [0.15, 0.09], [0.13, 0.11], [0, 0.11]], W, 32), 0, 0.11, 0));
  root.add(K.at(K.torus(0.172, 0.01, cyL, 40), 0, 0.135, 0));
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; root.add(K.at(K.box(0.05, 0.035, 0.05, G, 0.008), Math.cos(a) * 0.22, 0.11, Math.sin(a) * 0.22)); }
  // turning part: fork, pod, twin prongs
  const t = K.group(); t.position.set(0, 0.22, 0); t.scale.setScalar(1.15); root.add(t);
  t.add(K.bcyl(0.13, 0.035, G, 0.01, 24));
  for (const s of [-1, 1]) {
    t.add(K.box(0.05, 0.2, 0.11, W, 0.018, s * 0.175, 0.02, 0));
    t.add(K.box(0.054, 0.025, 0.115, cyan, 0.006, s * 0.175, 0.16, 0));
  }
  const pod = K.group(); pod.position.set(0, 0.15, 0); pod.rotation.x = -0.06; t.add(pod);
  const shellM = K.sphere(1, W, 0, 0, 0, 28); shellM.scale.set(0.15, 0.085, 0.15); pod.add(shellM);
  pod.add(K.at(K.torus(0.15, 0.016, cyan, 40), 0, -0.006, 0));
  pod.add(K.at(K.torus(0.152, 0.006, cyL, 40), 0, -0.006, 0));
  const pins = K.barrel(0.03, 0.34, G, 12); pins.rotation.y = Math.PI / 2; pins.position.set(-0.17, 0, 0); pod.add(pins);
  // rear power cell
  pod.add(K.box(0.14, 0.08, 0.08, G, 0.014, 0, -0.03, -0.16));
  pod.add(K.box(0.1, 0.012, 0.012, cyL, 0.003, 0, 0.0, -0.2));
  // top sensor window
  pod.add(K.at(K.box(0.08, 0.02, 0.06, dglass(), 0.008), 0, 0.072, 0.02));
  const mz = [];
  for (const s of [-1, 1]) {
    const x = s * 0.065;
    const pr = K.barrel(0.032, 0.27, Wp, 18, 0.024); pr.position.set(x, 0, 0.08); pod.add(pr);
    const sh = K.barrel(0.037, 0.05, G, 18); sh.position.set(x, 0, 0.14); pod.add(sh);
    const cb = K.barrel(0.03, 0.03, cyan, 18); cb.position.set(x, 0, 0.26); pod.add(cb);
    const l = lens('shooter', 0.022, G, 0.025); l.position.set(x, 0, 0.375); pod.add(l);
    mz.push(K.muzzle(pod, x, 0, 0.39));
  }
  return { root, turn: t, muzzles: mz };
}

// ---------------------------------------------------------------- Nova Cannon (Bombard, blue)
// The heaviest thing on the board: a big white ceramic projector block with graphite cooling fins down
// both flanks, a wide blue lens at the front and a pair of capacitor drums at the back.
export function novaCannon() {
  const root = K.group(pad('bombard', { shape: 'oct', r: 0.43 }));
  const W = white(), Wp = whiteP(), G = graphP(), Gp = graph(), blue = rolePaint('bombard'), blL = lit('bombard', 2.2);
  root.add(K.at(K.bcyl(0.33, 0.07, Gp, 0.014, 8), 0, 0.05, 0));
  root.add(K.at(K.bcyl(0.27, 0.03, slate(), 0.008, 40), 0, 0.12, 0));
  root.add(K.at(K.torus(0.275, 0.008, blL, 48), 0, 0.135, 0));
  const t = K.group(); t.position.set(0, 0.15, 0); root.add(t);
  // main block (side profile), with a second ivory shade on the upper deck
  t.add(K.profile([[-0.27, 0], [0.2, 0], [0.25, 0.05], [0.25, 0.27], [0.17, 0.35], [-0.2, 0.35], [-0.27, 0.27]], 0.34, W, 0.022));
  t.add(K.at(K.box(0.22, 0.03, 0.3, ivory(), 0.01), 0, 0.345, -0.04));
  t.add(K.at(K.box(0.05, 0.014, 0.3, blue, 0.004), 0, 0.374, -0.04));
  t.add(K.at(K.box(0.03, 0.006, 0.26, blL, 0.002), 0, 0.388, -0.04));
  // cooling fins down both flanks
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) t.add(K.box(0.07, 0.25, 0.024, i % 2 ? slate() : ivory(), 0.006, s * 0.2, 0.045, -0.21 + i * 0.065));
    t.add(K.box(0.012, 0.28, 0.4, G, 0.004, s * 0.172, 0.03, -0.05));
    t.add(K.box(0.08, 0.03, 0.4, blue, 0.008, s * 0.2, 0.3, -0.05));
  }
  // wide lens at the front
  const hood = K.barrel(0.165, 0.09, G, 32, 0.15); hood.position.set(0, 0.175, 0.2); t.add(hood);
  const ringB = K.barrel(0.17, 0.025, blue, 32); ringB.position.set(0, 0.175, 0.27); t.add(ringB);
  const L = lens('bombard', 0.125, Wp, 0.03); L.position.set(0, 0.175, 0.31); t.add(L);
  // capacitor drums at the back
  for (const s of [-1, 1]) {
    const d = K.barrel(0.06, 0.16, Wp, 18); d.rotation.y = Math.PI; d.position.set(s * 0.085, 0.12, -0.25); t.add(d);
    const b = K.barrel(0.062, 0.025, blue, 18); b.rotation.y = Math.PI; b.position.set(s * 0.085, 0.12, -0.33); t.add(b);
    t.add(K.at(K.sphere(0.02, blL), s * 0.085, 0.12, -0.425));
  }
  const mz = K.muzzle(t, 0, 0.175, 0.34);
  return { root, turn: t, muzzles: [mz] };
}

// ---------------------------------------------------------------- Stasis Emitter (Snare, ice)
// Three ceramic pylons hold a ring that floats above the pad; inside it a thin disc of ice crystal.
// Idle: the ring bobs and tilts slowly.
export function stasis({ t = 0 } = {}) {
  const root = K.group(pad('snare'));
  const W = white(), Wp = whiteP(), G = graphP(), ice = rolePaint('snare'), iceL = lit('snare', 2.2);
  root.add(K.at(hexPrism(0.17, 0.06, graph(), 0.012), 0, 0.05, 0));
  root.add(K.at(K.bcyl(0.1, 0.04, ice, 0.01, 24), 0, 0.11, 0));
  root.add(K.at(K.sphere(0.05, iceL), 0, 0.15, 0));
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2 + Math.PI / 2;
    const c = Math.cos(a), sn = Math.sin(a);
    root.add(K.at(K.box(0.09, 0.05, 0.09, G, 0.012), c * 0.29, 0.05, sn * 0.29));
    root.add(K.taper([[c * 0.29, 0.08, sn * 0.29], [c * 0.31, 0.2, sn * 0.31], [c * 0.27, 0.33, sn * 0.27]], 0.04, 0.022, Wp, 12, 10));
    root.add(K.at(K.sphere(0.024, iceL), c * 0.27, 0.34, sn * 0.27));
  }
  const anim = K.group(); root.add(anim);
  const ph = t * Math.PI * 2;
  const ring = K.group(); ring.position.set(0, 0.52 + Math.sin(ph) * 0.03, 0.02); ring.rotation.set(0.55 + Math.sin(ph) * 0.08, 0, Math.cos(ph) * 0.08); anim.add(ring);
  ring.add(K.torus(0.215, 0.034, W, 48));
  ring.add(K.torus(0.18, 0.012, iceL, 48));
  ring.add(K.torus(0.25, 0.01, G, 48));
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2 + Math.PI / 2 + ph / 3;
    ring.add(K.at(K.box(0.06, 0.06, 0.06, G, 0.014), Math.cos(a) * 0.215, -0.03, Math.sin(a) * 0.215));
  }
  const disc = K.cyl(0.17, 0.17, 0.006, K.glass(0x3f6f88, { emissive: 0x2a6a8a, emissiveIntensity: 0.5 }), 40, 0, -0.003, 0); ring.add(disc);
  ring.add(K.torus(0.1, 0.006, iceL, 32)); ring.add(K.torus(0.045, 0.006, iceL, 24));
  return { root, anim, muzzles: [K.muzzle(root, 0, 0.5, 0)] };
}

// ---------------------------------------------------------------- Matter Forge (Treasury, gold)
// A low ceramic fabricator: an open graphite frame around a gold-glowing assembly core, two small
// arms working on it, printed gold ingots stacked on the deck. Idle: arms work, core pulses.
export function matterForge({ t = 0 } = {}) {
  const root = K.group(pad('treasury', { shape: 'oct', r: 0.43 }));
  const W = white(), Wp = whiteP(), G = graphP(), Gp = graph(), goldP = rolePaint('treasury'), gold = K.gold();
  root.add(K.box(0.58, 0.1, 0.5, W, 0.02, 0, 0.05, -0.01));
  root.add(K.box(0.6, 0.02, 0.52, goldP, 0.006, 0, 0.13, -0.01));
  root.add(K.box(0.5, 0.02, 0.42, Gp, 0.006, 0, 0.15, -0.01));
  root.add(K.box(0.2, 0.06, 0.012, dglass(), 0.004, -0.14, 0.07, 0.24));
  // open frame around the core
  const fx = 0.12, fz = 0.12, fy = 0.17;
  for (const [x, z] of [[-fx, -fz], [fx, -fz], [-fx, fz], [fx, fz]]) root.add(K.box(0.035, 0.28, 0.035, G, 0.008, x, fy, z - 0.04));
  for (const [w, d, x, z] of [[0.3, 0.05, 0, -fz], [0.3, 0.05, 0, fz], [0.05, 0.3, -fx, 0], [0.05, 0.3, fx, 0]]) root.add(K.at(K.box(w, 0.04, d, W, 0.012), x, fy + 0.28, z - 0.04));
  for (const [x, z] of [[-fx, -fz], [fx, -fz], [-fx, fz], [fx, fz]]) root.add(K.at(K.box(0.05, 0.012, 0.05, goldP, 0.003), x, fy + 0.32, z - 0.04));
  root.add(K.at(K.bcyl(0.09, 0.03, G, 0.008, 24), 0, fy, -0.04));
  // printed ingots on the deck (front right)
  const ingot = (x, y, z, r) => { const m = K.profile([[-0.04, 0], [0.04, 0], [0.03, 0.03], [-0.03, 0.03]], 0.07, gold, 0.006); m.position.set(x, y, z); m.rotation.y = r; root.add(m); };
  ingot(0.18, fy, 0.14, 0); ingot(0.18, fy, 0.05, 0); ingot(0.18, fy + 0.03, 0.095, 0); ingot(-0.19, fy, 0.14, 0.2);
  // vent stack at the back left
  root.add(K.at(K.vent(0.12, 0.08, 0.08, Wp, G), -0.2, fy, -0.2));
  const anim = K.group(); root.add(anim);
  const ph = t * Math.PI * 2, pulse = 0.5 + 0.5 * Math.cos(ph);
  // the core: a turning gold crystal in a glow
  const core = K.group(); core.position.set(0, fy + 0.13, -0.04); core.rotation.y = t * Math.PI / 2; anim.add(core);
  const cm = K.box(0.12, 0.12, 0.12, K.glow(0xffc93a, 1.0 + 1.6 * pulse), 0.012); cm.position.y = -0.04; cm.rotation.set(0.6, 0, 0.6); core.add(cm);
  // two robot arms from the rear corners: they rise above the frame and reach down into the core
  for (const s of [-1, 1]) {
    const a = K.group(); a.position.set(s * 0.22, fy, -0.2); anim.add(a);
    const sw = Math.sin(ph + (s > 0 ? 0 : Math.PI));
    a.add(K.bcyl(0.05, 0.05, G, 0.01, 16));
    const sh = [0, 0.06, 0], el = [-s * 0.04, 0.44 + 0.04 * sw, 0.02], tip = [-s * (0.16 + 0.03 * sw), 0.3 - 0.06 * sw, 0.14];
    a.add(K.rod(sh, el, 0.03, Wp, 10));
    a.add(K.rod(el, tip, 0.024, Wp, 10));
    a.add(K.at(K.sphere(0.04, G), ...el));
    a.add(K.at(K.sphere(0.03, G), ...sh));
    a.add(K.at(K.sphere(0.026, lit('treasury', 2.6)), ...tip));
    a.add(K.rod([el[0], el[1] - 0.04, el[2]], [el[0] * 0.5, 0.12, 0.0], 0.012, rolePaint('treasury')));
  }
  return { root, anim, muzzles: [K.muzzle(root, 0, fy + 0.13, -0.04)] };
}

// ---------------------------------------------------------------- Rail Lance (Marksman, mint)
// A slim graphite column with a small breech housing and very long twin accelerator rails, mint
// capacitor rings along them.
export function railLance() {
  const root = K.group(pad('marksman'));
  const W = white(), Wp = whiteP(), G = graphP(), mint = rolePaint('marksman'), mL = lit('marksman', 2.4);
  root.add(K.at(K.lathe([[0, 0], [0.17, 0], [0.17, 0.02], [0.1, 0.07], [0.07, 0.09], [0, 0.09]], W, 32), 0, 0.05, 0));
  root.add(K.cyl(0.05, 0.06, 0.22, G, 16, 0, 0.13, 0));
  root.add(K.at(K.torus(0.062, 0.008, mL, 24), 0, 0.2, 0));
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; root.add(K.rod([Math.cos(a) * 0.15, 0.06, Math.sin(a) * 0.15], [Math.cos(a) * 0.05, 0.26, Math.sin(a) * 0.05], 0.014, G)); }
  const t = K.group(); t.position.set(0, 0.36, 0); root.add(t);
  t.add(K.at(K.bcyl(0.065, 0.03, G, 0.008, 20), 0, -0.04, 0));
  t.add(K.box(0.13, 0.09, 0.22, W, 0.016, 0, -0.02, -0.05));
  t.add(K.box(0.135, 0.016, 0.1, mint, 0.004, 0, 0.05, -0.05));
  t.add(K.box(0.1, 0.07, 0.08, G, 0.012, 0, -0.01, -0.19));
  for (const s of [-1, 1]) {
    t.add(K.box(0.026, 0.045, 0.82, G, 0.006, s * 0.038, 0.0, 0.25));
    t.add(K.box(0.008, 0.02, 0.74, mL, 0.002, s * 0.022, 0.012, 0.27));
  }
  for (let i = 0; i < 4; i++) {
    const z = 0.1 + i * 0.15;
    t.add(K.box(0.115, 0.06, 0.03, i === 3 ? Wp : mint, 0.008, 0, -0.008, z));
  }
  const mz = K.muzzle(t, 0, 0.022, 0.67);
  return { root, turn: t, muzzles: [mz] };
}

// ---------------------------------------------------------------- Uplink Spire (Rally, white)
// A slender pale crystal antenna in ceramic clamps; small drones orbit it (idle).
export function uplink({ t = 0 } = {}) {
  const root = K.group(pad('rally'));
  const W = white(), Wp = whiteP(), G = graphP(), rL = lit('rally', 2.2);
  root.add(K.at(K.lathe([[0, 0], [0.2, 0], [0.2, 0.03], [0.12, 0.12], [0.08, 0.2], [0, 0.2]], W, 6), 0, 0.05, 0));
  root.add(K.at(hexPrism(0.11, 0.03, G, 0.008), 0, 0.12, 0));
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.3; root.add(K.at(K.box(0.06, 0.04, 0.06, G, 0.01), Math.cos(a) * 0.26, 0.05, Math.sin(a) * 0.26)); }
  const C = crys(0xd8e4ee, 0xbfd6ff, 0.45);
  root.add(K.at(K.lathe([[0, 0], [0.06, 0], [0.055, 0.35], [0.04, 0.7], [0.02, 0.92], [0, 0.98]], C, 6), 0, 0.2, 0));
  for (const [y, r] of [[0.36, 0.068], [0.62, 0.058]]) {
    root.add(K.at(K.bcyl(r, 0.04, Wp, 0.01, 6), 0, y, 0));
    root.add(K.at(K.torus(r + 0.004, 0.006, rL, 6), 0, y + 0.02, 0));
  }
  root.add(K.at(K.sphere(0.022, rL), 0, 1.18, 0));
  const anim = K.group(); root.add(anim);
  for (let i = 0; i < 3; i++) {
    const a = (t + i / 3) * Math.PI * 2, R = 0.26, y = 0.5 + i * 0.14;
    const d = K.group(); d.position.set(Math.cos(a) * R, y, Math.sin(a) * R); d.rotation.y = -a; anim.add(d);
    const body = K.sphere(1, Wp, 0, 0, 0, 16); body.scale.set(0.045, 0.022, 0.045); d.add(body);
    d.add(K.torus(0.045, 0.008, G, 20));
    d.add(K.at(K.sphere(0.012, rL), 0, -0.016, 0));
  }
  return { root, anim, muzzles: [K.muzzle(root, 0, 1.15, 0)] };
}

// ---------------------------------------------------------------- Nanite Hive (Plague, green)
// A cluster of hexagonal graphite canisters with green bands and ceramic caps venting green haze (idle).
export function naniteHive({ t = 0 } = {}) {
  const root = K.group(pad('plague', { shape: 'oct', r: 0.43 }));
  const W = white(), Wp = whiteP(), G = graphP(), Gp = graph(), grn = rolePaint('plague'), gL = lit('plague', 2.0);
  root.add(K.at(K.bcyl(0.3, 0.04, Gp, 0.01, 6), 0, 0.05, 0));
  const cans = [[0, -0.06, 0.12, 0.44], [0.17, 0.05, 0.1, 0.3], [-0.17, 0.06, 0.1, 0.34], [0.05, 0.17, 0.085, 0.22], [-0.1, -0.2, 0.085, 0.26], [0.16, -0.17, 0.075, 0.2]];
  const vents = [];
  cans.forEach(([x, z, r, h], i) => {
    const y = 0.09;
    root.add(K.at(hexPrism(r, h, Gp, 0.012), x, y, z));
    root.add(K.at(hexPrism(r + 0.004, 0.035, grn, 0.006), x, y + h * 0.35, z));
    root.add(K.at(hexPrism(r + 0.006, 0.01, gL, 0.003), x, y + h * 0.35 + 0.012, z));
    root.add(K.at(hexPrism(r * 0.92, 0.04, Wp, 0.012), x, y + h, z));
    root.add(K.at(K.cyl(r * 0.4, r * 0.5, 0.035, G, 12), x, y + h + 0.04, z));
    root.add(K.at(K.cyl(r * 0.32, r * 0.32, 0.004, gL, 12), x, y + h + 0.075, z));
    vents.push([x, y + h + 0.08, z, r, i]);
  });
  root.add(K.tube([[0.17, 0.25, 0.05], [0.09, 0.33, 0.0], [0.0, 0.42, -0.06]], 0.014, Wp));
  root.add(K.tube([[-0.17, 0.28, 0.06], [-0.1, 0.36, 0.0], [0.0, 0.45, -0.06]], 0.014, Wp));
  const anim = K.group(); root.add(anim);
  const haze = K.surface('plain', 0xb4c8a0, { rough: 1, grime: 0, edge: 0.15, wear: 0, emissive: 0x5a9a24, emissiveIntensity: 0.22 });
  for (const [x, y, z, r, i] of vents) {
    if (i > 3) continue;
    for (let k = 0; k < 2; k++) {
      const u = (t + k * 0.5 + i * 0.27) % 1;
      const p = puff(r * (0.3 + u * 0.55), haze, i * 3 + k); p.scale.y *= 0.7;
      p.position.set(x + u * 0.05, y + 0.02 + u * 0.16, z + u * 0.03);
      p.scale.multiplyScalar(1 - Math.max(0, u - 0.7) * 2);
      anim.add(p);
    }
  }
  return { root, anim, muzzles: [K.muzzle(root, 0, 0.6, -0.06)] };
}

// ---------------------------------------------------------------- Storm Lattice (Storm, violet)
// A crown of violet alien crystal shards in alloy sockets on a graphite base; arcs jump between their
// tips (idle crackle).
const SHARDS = [[0, 0, 0.6, 0.075, 0, 0], [0.2, -0.08, 0.4, 0.055, 0.0, -0.28], [-0.2, -0.06, 0.44, 0.055, 0.0, 0.28], [0.1, 0.2, 0.36, 0.05, 0.25, -0.15], [-0.12, 0.19, 0.34, 0.05, 0.25, 0.18]];
function tipOf([x, z, h, , lx, lz]) {
  const v = new THREE.Vector3(0, h, 0).applyEuler(new THREE.Euler(lx, 0, lz));
  return [x + v.x, 0.13 + v.y, z + v.z];
}
export function stormLattice({ t = 0 } = {}) {
  const root = K.group(pad('storm', { shape: 'oct', r: 0.43 }));
  const G = graphP(), Gp = graph(), vio = rolePaint('storm'), vL = lit('storm', 2.4), al = alloy();
  root.add(K.at(K.bcyl(0.32, 0.05, Gp, 0.012, 8), 0, 0.05, 0));
  root.add(K.at(K.bcyl(0.28, 0.03, al, 0.008, 8), 0, 0.1, 0));
  root.add(K.at(K.torus(0.285, 0.008, vio, 8), 0, 0.115, 0));
  const C = crys(0x8a6cc8, ROLE.storm, 0.35);
  SHARDS.forEach((s, i) => {
    const [x, z, h, r, lx, lz] = s;
    root.add(K.at(K.bcyl(r * 1.5, 0.05, al, 0.01, 6), x, 0.1, z));
    const m = shard(h, r, C, lx, lz, 11 + i); m.position.set(x, 0.13, z); m.rotation.y = 0; root.add(m);
  });
  const tips = SHARDS.map(tipOf);
  const anim = K.group(); root.add(anim);
  const k = Math.floor(t * 6);
  const pairs = [[0, 1], [0, 2], [1, 3], [2, 4], [0, 3], [0, 4], [3, 4], [1, 2]];
  for (let j = 0; j < 3; j++) {
    const [a, b] = pairs[(k * 3 + j * 5) % pairs.length];
    anim.add(arc(tips[a], tips[b], 0.011, K.glow(0xe6d8ff, 3.2), 100 + k * 7 + j, 0.05, 6));
  }
  tips.forEach((p, i) => anim.add(K.at(K.sphere(0.022 + ((i + k) % 3 === 0 ? 0.012 : 0), vL), ...p)));
  return { root, anim, muzzles: [K.muzzle(root, ...tips[0])] };
}

export const TOWERS = {
  shooter: { id: 'pulse-laser', name: 'Pulse Laser', build: pulseLaser },
  bombard: { id: 'nova-cannon', name: 'Nova Cannon', build: novaCannon },
  snare: { id: 'stasis-emitter', name: 'Stasis Emitter', build: stasis, idle: { frames: 6, fps: 6 } },
  treasury: { id: 'matter-forge', name: 'Matter Forge', build: matterForge, idle: { frames: 8, fps: 8 } },
  marksman: { id: 'rail-lance', name: 'Rail Lance', build: railLance },
  rally: { id: 'uplink-spire', name: 'Uplink Spire', build: uplink, idle: { frames: 8, fps: 6 }, tallOk: true },
  plague: { id: 'nanite-hive', name: 'Nanite Hive', build: naniteHive, idle: { frames: 6, fps: 6 } },
  storm: { id: 'storm-lattice', name: 'Storm Lattice', build: stormLattice, idle: { frames: 6, fps: 10 } },
};
