// The Machine's chassis, one per frame. Origin: centre of the pad on the ground, +Z = front, y up.
// The same skeleton in every frame (pad, turntable, a pedestal braced by four struts, pelvis drum,
// torso drum with shoulder sockets, neck, a sideways drum head with one lens, a crest), so the three
// frames read as one design growing up. Hard points are the same in every frame (HP below).
import * as K from '../kit/index.js';
import { palette, xcyl, zcyl, zring, xring, piston, rivetBand, gauge } from './lib.js';
const { THREE } = K;

/** Hard points (mount positions) shared by chassis and modules. */
export const HP = {
  shoulderR: [-0.3, 0.5, 0.0],   // machine's right = -x (the side the camera sees)
  shoulderL: [0.3, 0.5, 0.0],
  hipR: [-0.17, 0.27, 0.0],
  hipL: [0.17, 0.27, 0.0],
  back: [0.0, 0.55, -0.2],
  head: [0.0, 0.8, 0.03],
};

export function chassis(frame, o = {}) {
  const P = palette(frame);
  const g = K.group();
  const ind = frame === 'industrial', mod = frame === 'modern', fut = frame === 'future';

  // ---- pad: octagon (industrial, modern) or round (future), with a neutral trim ring
  const padR = 0.42, padH = 0.055;
  g.add(fut ? K.bcyl(padR, padH, P.pad, 0.014, 40) : K.octagon(padR, padH, P.pad, 0.014));
  const trim = K.torus(fut ? 0.37 : 0.355, fut ? 0.005 : 0.007, fut ? K.glow(0xd08040, 0.5) : P.metal, fut ? 48 : 8);
  if (!fut) trim.rotation.y = Math.PI / 8;
  trim.position.y = padH; g.add(trim);
  if (!fut) g.add(K.boltRing(padR - 0.03, padH - 0.004, 12, P.rivet, 0.011));

  // ---- turntable and pedestal
  g.add(K.at(K.bcyl(0.25, 0.045, P.dark, 0.012, fut ? 40 : 24), 0, padH, 0));
  if (!fut) g.add(K.boltRing(0.225, padH + 0.04, 16, P.rivet, 0.009));
  g.add(K.cyl(0.11, 0.135, 0.16, P.dark, 20, 0, 0.1, 0));
  // four struts from the turntable rim to the pelvis (steam pistons / hydraulic rams / composite fins)
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
    if (fut) {
      const fin = K.profile([[0, 0], [0.11, 0], [0.04, 0.17], [0, 0.17]], 0.03, P.body2, 0.008);
      fin.position.set(c * 0.12, 0.1, s * 0.12); fin.rotation.y = Math.atan2(c, s); g.add(fin);
      const seam = K.box(0.008, 0.12, 0.008, P.eye, 0.002); seam.position.set(c * 0.155, 0.12, s * 0.155); g.add(seam);
    } else {
      g.add(piston([c * 0.215, 0.11, s * 0.215], [c * 0.13, 0.29, s * 0.13], ind ? 0.026 : 0.022, ind ? P.body : P.metal2, P.rod));
      g.add(K.at(K.box(0.05, 0.02, 0.05, P.dark, 0.005), c * 0.215, 0.1, s * 0.215));
    }
  }

  // ---- pelvis drum with hip sockets
  g.add(K.at(K.bcyl(0.175, 0.06, P.dark, 0.014, fut ? 40 : 24), 0, 0.24, 0));
  for (const sx of [-1, 1]) {
    g.add(xcyl(0.045, 0.06, P.metal, sx * 0.175, 0.27, 0, 16));
    g.add(xcyl(0.03, 0.065, P.dark, sx * 0.18, 0.27, 0, 12));
  }

  // ---- torso drum
  if (ind) {
    g.add(K.lathe([[0.15, 0.29], [0.19, 0.31], [0.212, 0.36], [0.218, 0.45], [0.208, 0.55], [0.185, 0.6], [0.13, 0.64], [0.06, 0.655], [0, 0.66]], P.body, 32));
    for (const [y, R] of [[0.335, 0.208], [0.455, 0.22], [0.575, 0.198]]) {
      const b = K.torus(R, 0.011, P.metal, 40); b.position.y = y; g.add(b);
      if (y < 0.5) g.add(rivetBand(R - 0.002, y + 0.022, 22, P.rivet, 0.006));
    }
    // firebox door with a glowing grate: the machine's heart
    g.add(zcyl(0.08, 0.04, P.dark, 0, 0.4, 0.212, 24));
    g.add(zring(0.08, 0.011, P.metal, 0, 0.4, 0.234));
    g.add(zcyl(0.062, 0.012, K.glow(0xff8a2a, o.board ? 1.2 : 2.6), 0, 0.4, 0.236, 24));
    for (let i = -1; i <= 1; i++) g.add(K.at(K.box(0.012, 0.11, 0.012, P.dark, 0.003), i * 0.03, 0.345, 0.246));
    g.add(K.at(K.box(0.02, 0.02, 0.02, P.metal, 0.004), 0.07, 0.39, 0.236));
    // two gauges on the chest
    for (const sx of [-1, 1]) { const ga = gauge(0.03, P, sx * 0.085, 0.515, 0.19); ga.rotation.y = sx * 0.42; g.add(ga); }
    // safety valve and whistle on the dome, back
    g.add(K.cyl(0.018, 0.022, 0.05, P.metal, 12, 0.06, 0.63, -0.08));
    g.add(K.cyl(0.012, 0.012, 0.05, P.metal, 10, -0.07, 0.63, -0.07));
    g.add(K.cyl(0.02, 0.014, 0.025, P.metal, 10, -0.07, 0.68, -0.07));
  } else if (mod) {
    g.add(K.lathe([[0.16, 0.29], [0.2, 0.31], [0.214, 0.34], [0.214, 0.56], [0.19, 0.61], [0.12, 0.645], [0, 0.65]], P.body, 12));
    // armour plates on the chest, a sensor window and two status lamps
    const plate = K.profile([[-0.03, 0.33], [0.04, 0.33], [0.05, 0.56], [-0.03, 0.6]], 0.2, P.body2, 0.012);
    plate.position.z = 0.17; g.add(plate);
    g.add(K.at(K.box(0.12, 0.04, 0.02, P.glass, 0.006), 0, 0.47, 0.215));
    g.add(K.at(K.box(0.1, 0.012, 0.02, P.eye, 0.003), 0, 0.483, 0.218));
    g.add(K.at(K.box(0.2, 0.025, 0.04, P.metal2, 0.006), 0, 0.345, 0.195));
    // cable runs down the sides
    for (const sx of [-1, 1]) g.add(K.tube([[sx * 0.12, 0.62, -0.12], [sx * 0.2, 0.5, -0.12], [sx * 0.205, 0.36, -0.1], [sx * 0.16, 0.27, -0.12]], 0.012, P.black, 16, 6));
    g.add(K.rotY(K.at(K.vent(0.12, 0.08, 0.02, P.dark, P.black), 0, 0.4, -0.215), Math.PI));
  } else {
    // ceramic shell in two halves with a lit seam, and a window onto the thinking core
    g.add(K.lathe([[0.15, 0.29], [0.2, 0.31], [0.22, 0.38], [0.215, 0.5], [0.19, 0.59], [0.12, 0.64], [0, 0.655]], P.body, 40));
    const seam = K.torus(0.218, 0.005, P.eye, 48); seam.position.y = 0.38; g.add(seam);
    const seam2 = K.torus(0.2, 0.004, P.eye, 48); seam2.position.y = 0.585; g.add(seam2);
    // core window: a dark glass oval with the glowing core behind
    const win = K.sphere(0.09, P.glass, 0, 0.48, 0.15, 24); win.scale.set(1, 0.85, 0.75); g.add(win);
    const core = K.sphere(0.05, P.eye, 0, 0.48, 0.19, 16); g.add(core);
    for (let i = 0; i < 3; i++) { const r = K.torus(0.06 + i * 0.012, 0.0035, K.glow(0xffc27a, 1.4), 32); r.rotation.set(Math.PI / 2 + i * 0.5, i * 0.7, 0); r.position.set(0, 0.48, 0.19); g.add(r); }
    const rim = zring(0.088, 0.012, P.dark, 0, 0.48, 0.205); rim.scale.set(1, 0.85, 1); g.add(rim);
  }

  // ---- shoulder axle with two mounting sockets (the main hard points)
  g.add(xcyl(0.07, 0.5, P.dark, 0, 0.5, 0, 20));
  for (const sx of [-1, 1]) {
    g.add(xcyl(0.092, 0.07, P.body2, sx * 0.24, 0.5, 0, fut ? 32 : 20));   // shoulder pod
    g.add(xcyl(0.098, 0.018, P.metal, sx * 0.205, 0.5, 0, fut ? 32 : 20));
    g.add(xcyl(0.08, 0.02, P.metal, sx * 0.282, 0.5, 0, fut ? 32 : 20));   // socket flange
    g.add(xcyl(0.045, 0.026, P.dark, sx * 0.29, 0.5, 0, 16));
    if (!fut) for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.add(K.sphere(0.008, P.rivet, sx * 0.293, 0.5 + Math.cos(a) * 0.064, Math.sin(a) * 0.064, 6)); }
    else g.add(xring(0.064, 0.004, P.eye, sx * 0.293, 0.5, 0, 32));
  }

  // ---- back mounting plate
  g.add(K.at(K.box(0.24, 0.24, 0.04, P.body2, 0.01), 0, 0.38, -0.2));
  if (!fut) g.add(K.rivets([-0.1, 0.6, -0.222], [0.1, 0.6, -0.222], 6, P.rivet, 0.007, '-z'));

  // ---- neck
  g.add(K.cyl(0.05, 0.065, 0.1, P.dark, 16, 0, 0.64, 0.01));
  if (!fut) for (let i = 0; i < 3; i++) { const r = K.torus(0.056, 0.008, mod ? P.black : P.metal, 20); r.position.set(0, 0.665 + i * 0.022, 0.01); g.add(r); }

  // ---- head: a drum lying sideways with one lens under a hood
  const head = K.group(); head.position.set(...HP.head); head.rotation.order = 'YXZ'; head.rotation.set(-0.3, -0.38, 0); g.add(head);
  const hr = fut ? 0.095 : 0.1, hl = fut ? 0.22 : 0.24;
  if (fut) {
    const shell = K.sphere(hr * 1.15, P.body, 0, 0, 0, 32); shell.scale.set(1.25, 0.8, 1); head.add(shell);
    const visor = K.sphere(hr * 1.02, P.glass, 0, -0.005, 0.03, 32); visor.scale.set(1.2, 0.5, 1); head.add(visor);
  } else {
    head.add(xcyl(hr, hl, P.body, 0, 0, 0, 24));
    for (const sx of [-1, 1]) {
      head.add(xcyl(hr * 1.08, 0.022, P.metal, sx * hl / 2, 0, 0, 24));
      head.add(xcyl(hr * 0.5, 0.03, mod ? P.glass : P.face, sx * (hl / 2 + 0.008), 0, 0, 16)); // ear discs
    }
  }
  // the eye
  head.add(zcyl(0.062, 0.05, P.dark, 0, -0.005, hr - 0.005, 24));
  head.add(zcyl(0.05, 0.012, P.eye, 0, -0.005, hr + 0.02, 24));
  head.add(zcyl(0.02, 0.016, K.glow(0xfff0d0, 3), 0, -0.005, hr + 0.022, 12));
  head.add(zring(0.062, 0.01, fut ? P.dark : P.metal, 0, -0.005, hr + 0.02));
  // brow: a short riveted band over the eye
  const brow = K.torus(hr + 0.004, 0.012, P.metal, 24, Math.PI * 0.5); brow.rotation.set(0, Math.PI / 2, -Math.PI * 0.25); brow.rotation.order = 'YZX';
  head.add(K.at(K.box(0.15, 0.022, 0.03, P.metal, 0.008), 0, hr * 0.62, hr * 0.62));
  // a second, small lens beside the eye (a rangefinder): gives the face its asymmetry
  head.add(zcyl(0.024, 0.04, P.dark, -0.07, 0.025, hr - 0.02, 16));
  head.add(zcyl(0.017, 0.01, P.eye, -0.07, 0.025, hr + 0.0, 14));
  head.add(zring(0.024, 0.006, fut ? P.dark : P.metal, -0.07, 0.025, hr + 0.0, 16));

  // ---- crest
  if (ind) {
    // flyball governor on top of the head
    const gov = K.group(); gov.position.set(0, HP.head[1] + hr - 0.01, HP.head[2] - 0.01); g.add(gov);
    gov.add(K.cyl(0.03, 0.035, 0.02, P.metal, 12));
    gov.add(K.rod([0, 0, 0], [0, 0.17, 0], 0.008, P.rod));
    gov.add(K.cyl(0.018, 0.018, 0.02, P.metal, 10, 0, 0.16, 0));
    gov.add(K.cyl(0.02, 0.02, 0.016, P.metal, 10, 0, 0.07, 0));
    for (const sx of [-1, 1]) {
      const d = [Math.cos(0.52) * sx, 0, Math.sin(0.52) * sx]; // arms in the plane facing the camera
      const ball = [d[0] * 0.075, 0.09, d[2] * 0.075];
      gov.add(K.rod([0, 0.165, 0], ball, 0.006, P.rod));
      gov.add(K.rod([0, 0.078, 0], [ball[0] * 0.55, 0.115, ball[2] * 0.55], 0.005, P.rod));
      gov.add(K.sphere(0.03, P.metal, ...ball, 16));
    }
  } else if (mod) {
    // sensor mast with a small turning radar bar
    const m = K.group(); m.position.set(0.0, HP.head[1] + hr - 0.01, HP.head[2] - 0.03); g.add(m);
    m.add(K.cyl(0.03, 0.035, 0.02, P.dark, 12));
    m.add(K.cyl(0.011, 0.014, 0.14, P.metal, 10, 0, 0.0, 0));
    const bar = K.box(0.16, 0.03, 0.025, P.body2, 0.008, 0, 0.14, 0); bar.rotation.y = 0.52; m.add(bar);
    m.add(K.at(K.box(0.02, 0.02, 0.02, P.eye, 0.004), 0, 0.17, 0));
  } else {
    // a floating halo ring above the head
    const halo = K.torus(0.085, 0.01, P.eye, 48); halo.position.set(0, HP.head[1] + 0.14, HP.head[2]); halo.rotation.x = 0.15; g.add(halo);
    const halo2 = K.torus(0.085, 0.016, P.dark, 48); halo2.position.set(0, HP.head[1] + 0.13, HP.head[2]); halo2.rotation.x = 0.15; g.add(halo2);
  }
  return g;
}

/** A paint band around the upper torso in a mastery's role colour (board: the machine's main mastery). */
export function band(frame, role) {
  const P = palette(frame);
  const [[r1, y1], [r2, y2]] = frame === 'industrial' ? [[0.226, 0.47], [0.204, 0.585]] : frame === 'modern' ? [[0.222, 0.46], [0.222, 0.56]] : [[0.226, 0.44], [0.207, 0.56]];
  const m = K.lathe([[r1 - 0.012, y1], [r1, y1], [r2, y2], [r2 - 0.012, y2]], K.paint(K.ROLE_PAINT[role], { panels: 0, rough: 0.55 }), frame === 'modern' ? 12 : 40);
  return K.group(m);
}
