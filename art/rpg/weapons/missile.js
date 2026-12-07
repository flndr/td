// Missile Launcher: guided explosive missiles. Four heads: the plain head and the three specializations (PATHS ids):
//   plain   an armoured launch pod with six big missiles in two rows of three, orange warheads showing
//   swarm   Swarm Launcher: two wide honeycomb pods of twenty small tubes each, exhaust grilles at the back
//   cruise  Cruise Missile: one enormous missile on an open launch rail with cradle clamps, big fins, a glowing
//           warhead, and a heavy blast shield behind it
//   seeker  Seeker Battery: a large armoured sensor head with a cyan lens and a radar array on a mast, four sleek
//           missiles on side rails around it
// Each build() returns { head, muzzles, hp }: head = Group with its origin at the base's pivot, nose +Z.
// Built on the Gunner's yoke() and cable() (weapons/gunner.js) and the shared kit; the parts a launcher needs that
// the kit lacks (missile, launch tube socket, honeycomb cell, armoured pod, trunnion cradle, blast shield, radar)
// are built here.
import * as R from '../kit.js';
import { yoke, cable, zLathe, finSet, warheadMat, missile, socket, pod, cradle, honeycomb, clamp, radar } from '../parts.js';
export { missile } from '../parts.js';
const { K, THREE } = R;

/** Model scale of the Missile Launcher's heads (applied by tower.js to the head and its hardware together). */
export const SCALE = 1.25;

// ---------------------------------------------------------------- missiles


// ---------------------------------------------------------------- armoured pod


// ---------------------------------------------------------------- heads

function plain() {
  const head = K.group(yoke());
  const P = pod({ w: 0.4, h: 0.29, d: 0.46, z: -0.06, y0: 0.075, hood: 0.05 });
  head.add(P.g);
  head.add(cradle(P.W / 2 - 0.005, 0.15, -0.1, { blockH: 0.03 }));
  // six big missiles in two rows of three
  const rt = 0.05, xs = [-0.126, 0, 0.126], ys = [0.155, 0.28];
  const zn = 0.5, zp = 0.64, muzzles = [], barrels = [];
  for (const y of ys) for (const x of xs) {
    head.add(socket(rt, P.zf, x, y));
    head.add(missile(rt - 0.004, P.zf - 0.02, zn, zp, x, y, { bands: [0.45, 0.62] }));
    muzzles.push(R.muzzle(head, x, y, zp));
    barrels.push({ x, y, z0: P.zf + 0.06, z1: zn - 0.01, r: rt - 0.004 });
  }
  // feed cables from the rear box up into the cradle hubs
  for (const sx of [-1, 1]) head.add(cable([[sx * 0.12, 0.1, P.zb - 0.02], [sx * 0.2, 0.07, P.zb + 0.04], [sx * (P.W / 2 + 0.01), 0.08, -0.16]], 0.009, 2));
  const hp = R.hardPoints({
    top: [[-0.085, P.yt + 0.04, -0.17], [0.085, P.yt + 0.04, -0.17]], roofY: P.yt + 0.04,
    sides: [{ p: [-(P.W / 2 + 0.016), 0.2, 0.05], n: [-1, 0, 0] }, { p: [P.W / 2 + 0.016, 0.2, 0.05], n: [1, 0, 0] }],
    barrels,
    back: [0, 0.2, P.zb - 0.03],
  });
  return { head, muzzles, hp };
}


function swarm() {
  const M = R.mats();
  const head = K.group(yoke());
  const muzzles = [], barrels = [];
  const y0 = 0.1, h = 0.25, d = 0.42, z = 0.0, gap = 0.045;
  const rc = 0.026, cols = 5, rows = 4, len = 0.2;
  const faceW = (cols + 0.5) * rc * Math.sqrt(3);
  const w = faceW + 0.035;
  // both pods are raised on the trunnion axle at (ay, az), elevated by `tilt` (nose up)
  const ay = 0.19, az = -0.06, tilt = 0.13;
  const lift = K.group(); lift.position.set(0, ay, az); lift.rotation.x = -tilt;
  const inner = K.group(); inner.position.set(0, -ay, -az); lift.add(inner);
  head.add(lift);
  const tf = (p) => { const v = new THREE.Vector3(...p); inner.updateMatrix(); lift.updateMatrix(); v.applyMatrix4(inner.matrix).applyMatrix4(lift.matrix); return [v.x, v.y, v.z]; };
  let W = 0, P = null;
  for (const sx of [-1, 1]) {
    P = pod({ w, h, d, z, y0, cheek: 0.04, hood: 0.03, exhaust: true });
    const cx = sx * (gap + w / 2 + 0.04);
    P.g.position.x = cx;
    inner.add(P.g);
    const cy = y0 + h / 2 + 0.002;
    const H = honeycomb(cols, rows, rc, P.zf + 0.006, cx, cy, len);
    inner.add(H.g);
    // a dark collar frame around the protruding tube bundle
    inner.add(R.cbox(faceW + 0.03, H.h + 0.03, 0.03, M.dark, { c: 0.02, b: 0.006 }, cx, cy - (H.h + 0.03) / 2, P.zf + 0.03));
    // a bolted strap band around the bundle near its mouth
    { const bw = faceW + 0.026, bh = H.h + 0.022, bz = P.zf + len * 0.62;
      for (const sy of [-1, 1]) inner.add(R.cbox(bw, 0.014, 0.03, M.dark, { c: 0.004, b: 0.003 }, cx, cy + sy * bh / 2 - 0.007, bz));
      for (const s2 of [-1, 1]) {
        inner.add(R.cbox(0.014, bh, 0.03, M.dark, { c: 0.004, b: 0.003 }, cx + s2 * bw / 2, cy - bh / 2, bz));
        inner.add(R.onFace(R.strip(0.05, 0.009, 'orange', { vertical: true }), [cx + s2 * (bw / 2 + 0.008), cy, bz], [s2, 0, 0]));
      }
      inner.add(R.bolts([cx - bw * 0.3, cy + bh / 2 + 0.001, bz], [cx + bw * 0.3, cy + bh / 2 + 0.001, bz], 3, [0, 1, 0], 0.005)); }
    muzzles.push(R.muzzle(inner, cx, cy, P.zf + len + 0.01));
    // the pod's launch axis, raised with the pods: starts at the face (minus 0.1) and runs along the tilt
    const c = tf([cx, cy, P.zf - 0.1]);
    barrels.push({ x: c[0], y: c[1], z0: c[2], z1: c[2] + len + 0.1, r: Math.hypot(faceW, H.h) / 2 + 0.012, kind: 'pod', dir: [0, Math.sin(tilt), Math.cos(tilt)], w: faceW + 0.03, h: H.h + 0.03 });
    // exhaust deflector under the rear grille
    inner.add(K.at(R.slab([[P.zb - 0.06, y0 + 0.01], [P.zb, y0 + 0.01], [P.zb, y0 + 0.07], [P.zb - 0.03, y0 + 0.07]], w * 0.7, M.plateDark, 0.006), cx, 0, 0));
    W = Math.abs(cx) + P.W / 2;
  }
  // central spine between the pods: armoured block with a cyan sensor slit and vents
  inner.add(R.cbox(gap * 2 + 0.03, 0.2, 0.36, M.plate2, { c: 0.02, b: 0.01 }, 0, 0.1, -0.03));
  inner.add(R.cbox(gap * 2 - 0.005, 0.03, 0.3, M.plate, { c: 0.012, b: 0.006, taper: 0.15 }, 0, 0.3, -0.04));
  inner.add(R.onFace(R.strip(0.05, 0.016, 'cyan'), [0, 0.24, 0.151], [0, 0, 1]));
  inner.add(R.onFace(R.vents(0.06, 0.07, 3), [0, 0.18, 0.151], [0, 0, 1]));
  inner.add(R.onFace(R.strip(0.16, 0.012, 'orange', { vertical: true }), [0, 0.332, -0.04], [0, 1, 0]));
  inner.add(cable([[-0.04, 0.28, -0.2], [-0.08, 0.34, -0.22], [-(gap + 0.1), P.yt + 0.03, P.zb + 0.05]], 0.009, 2));
  inner.add(cable([[0.04, 0.28, -0.2], [0.08, 0.34, -0.22], [gap + 0.1, P.yt + 0.03, P.zb + 0.05]], 0.009, 2));
  // cross axle and the cradle on the yoke
  head.add(K.rod([-W + 0.02, ay, az], [W - 0.02, ay, az], 0.03, M.steel, 12));
  head.add(cradle(W - 0.03, ay, az, { blockW: 0.26, blockD: 0.28, blockH: 0.04 }));
  // elevation rams from the block to the front of each pod
  for (const sx of [-1, 1]) {
    const a = [sx * 0.1, 0.075, 0.06], b = tf([sx * 0.1, y0 + 0.004, 0.17]);
    const m = a.map((v, i) => v + (b[i] - v) * 0.5);
    head.add(K.rod(a, m, 0.016, M.dark, 10), K.rod(m, b, 0.009, M.steelLight, 8));
  }
  const xt = gap + w / 2 + 0.04;
  const hp = R.hardPoints({
    top: [tf([-xt, P.yt + 0.04, -0.15]), tf([xt, P.yt + 0.04, -0.15])], roofY: tf([0, P.yt + 0.04, -0.15])[1],
    sides: [{ p: tf([-(W + 0.045), 0.2, 0.06]), n: [-1, 0, 0] }, { p: tf([W + 0.045, 0.2, 0.06]), n: [1, 0, 0] }],
    barrels,
    back: tf([0, 0.24, P.zb - 0.03]),
  });
  return { head, muzzles, hp };
}


function cruise() {
  const M = R.mats();
  const head = K.group(yoke());
  const my = 0.235, r = 0.088, zt = -0.27, zn = 0.43, zp = 0.68;
  // mount: block on the yoke, raised rail bed, two steel rails
  head.add(R.cbox(0.26, 0.04, 0.3, M.dark, { c: 0.02, b: 0.008 }, 0, 0.05, -0.06));
  const yb = 0.09, ybt = 0.125;
  head.add(R.cbox(0.17, ybt - yb, 0.72, M.plateDark, { c: 0.016, b: 0.008 }, 0, yb, 0.0));
  for (const sx of [-1, 1]) {
    head.add(R.cbox(0.022, 0.026, 0.76, M.steel, { c: 0.005, b: 0.003 }, sx * 0.042, ybt - 0.004, 0.01));
    head.add(R.onFace(R.strip(0.5, 0.009, 'orange'), [sx * 0.086, yb + 0.018, 0.02], [sx, 0, 0], sx < 0 ? Math.PI : 0));
    head.add(R.bolts([sx * 0.086, yb + 0.006, -0.3], [sx * 0.086, yb + 0.006, 0.3], 6, [sx, 0, 0], 0.005));
  }
  // rail front: a chamfered end stop
  head.add(R.cbox(0.17, 0.05, 0.04, M.plate2, { c: 0.014, b: 0.008 }, 0, yb - 0.005, 0.37));
  // elevation rams from the mount block to the front of the rail bed
  for (const sx of [-1, 1]) {
    const a = [sx * 0.07, 0.07, 0.08], b = [sx * 0.07, yb - 0.004, 0.3];
    const m = a.map((v, i) => v + (b[i] - v) * 0.55);
    head.add(K.rod(a, m, 0.014, M.dark, 10), K.rod(m, b, 0.008, M.steelLight, 8));
  }
  // side armour boxes on the mount (guidance and fuel feed), the roof spots of this head
  const bx = 0.2, bz = -0.07, by1 = 0.215;
  for (const sx of [-1, 1]) {
    const x = sx * bx;
    head.add(R.cbox(0.12, by1 - 0.05, 0.2, M.plate2, { c: 0.02, b: 0.01 }, x, 0.05, bz));
    head.add(R.cbox(0.13, 0.025, 0.21, M.dark, { c: 0.008 }, x, by1 - 0.025, bz));
    head.add(R.cbox(0.09, 0.012, 0.15, M.plate, { c: 0.008, b: 0.004 }, x, by1, bz));
    head.add(R.onFace(R.strip(0.13, 0.016, 'orange'), [x + sx * 0.061, 0.15, bz], [sx, 0, 0]));
    head.add(R.onFace(R.vents(0.12, 0.04, 3, { slotLit: 'cyan' }), [x + sx * 0.061, 0.11, bz], [sx, 0, 0]));
    head.add(R.bolts([x + sx * 0.061, 0.07, bz - 0.08], [x + sx * 0.061, 0.07, bz + 0.08], 4, [sx, 0, 0], 0.005));
    head.add(R.onFace(R.strip(0.05, 0.012, 'cyan'), [x, 0.16, bz + 0.101], [0, 0, 1]));
    head.add(R.cbox(0.06, 0.04, 0.06, M.dark, { c: 0.01 }, sx * 0.115, 0.07, bz));
  }
  // the missile: segmented body, orange band, cyan guidance ring, X fins and canards, huge warhead
  head.add(missile(r, zt, zn, zp, 0, my, { tail: true, bands: [0.2, 0.5, 0.78], fins: [4, 0.1, 0.17], canards: [4, 0.035, 0.06], cyan: true }));
  head.add(R.zTube(r * 1.004, zt + 0.12, zt + 0.32, M.plate2, 0, my, 20));            // fuel section armour sleeve
  { const b = R.zRing(r + 0.002, 0.02, zt + 0.42, R.lit('orange', 2.6), 0, my, 24, 0.003); b.userData.noShadow = true; head.add(b); }
  for (const z of [zt + 0.06, 0.08, zn - 0.08]) head.add(clamp(r, z, my, ybt));
  // blast shield behind the tail: a tall sloped plate on two struts, a hot deflector facing the nozzle
  const sz = zt - 0.075;
  head.add(K.at(R.slab([[sz + 0.035, 0.05], [sz + 0.07, 0.05], [sz + 0.005, 0.44], [sz - 0.03, 0.44]], 0.4, M.plate2, 0.012), 0, 0, 0));
  head.add(K.at(R.slab([[sz + 0.005, 0.11], [sz + 0.03, 0.11], [sz - 0.013, 0.4], [sz - 0.038, 0.4]], 0.34, M.plateDark, 0.008), 0, 0, 0));
  {
    const v = R.vents(0.16, 0.12, 5, { slotLit: 'orange', frameMat: M.dark }); R.onFace(v, [0, my + 0.07, sz + 0.042], [0, 0.17, 1]); head.add(v);
    for (const sx of [-1, 1]) {
      // stepped armour ribs on the front face, framing the deflector
      head.add(K.at(R.slab([[sz + 0.06, 0.06], [sz + 0.09, 0.06], [sz + 0.03, 0.43], [sz + 0.0, 0.43]], 0.05, M.plate, 0.01), sx * 0.165, 0, 0));
      head.add(R.onFace(R.strip(0.16, 0.011, 'orange', { vertical: true }), [sx * 0.165, 0.27, sz + 0.064], [0, 0.16, 1]));
      head.add(R.onFace(R.strip(0.22, 0.014, 'cyan', { vertical: true }), [sx * 0.15, 0.26, sz - 0.022], [0, 0.17, -1]));
      head.add(K.rod([sx * 0.12, 0.07, -0.16], [sx * 0.15, 0.33, sz + 0.0], 0.013, M.dark, 8));
      head.add(R.bolts([sx * 0.118, 0.1, sz + 0.05], [sx * 0.118, 0.4, sz + 0.006], 5, [0, 0.17, 1], 0.0055));
    }
    head.add(R.onFace(R.strip(0.18, 0.016, 'orange'), [0, 0.42, sz - 0.03], [0, 0.17, -1]));
    head.add(R.onFace(R.vents(0.16, 0.06, 4), [0, 0.32, sz - 0.022], [0, 0.17, -1]));
  }
  head.add(cable([[-0.15, 0.2, -0.17], [-0.1, 0.24, -0.2], [-0.06, my + r * 0.7, -0.12]], 0.009, 1));
  head.add(cable([[0.15, 0.2, -0.17], [0.1, 0.24, -0.2], [0.06, my + r * 0.7, -0.12]], 0.009, 1));
  const muzzles = [R.muzzle(head, 0, my, zp)];
  const hp = R.hardPoints({
    top: [[-bx, by1 + 0.012, bz - 0.01], [bx, by1 + 0.012, bz - 0.01]], roofY: by1 + 0.012,
    sides: [{ p: [-(bx + 0.065), 0.16, bz + 0.03], n: [-1, 0, 0] }, { p: [bx + 0.065, 0.16, bz + 0.03], n: [1, 0, 0] }],
    barrels: [{ x: 0, y: my, z0: 0.14, z1: zn - 0.03, r }],
    back: [0, 0.25, sz - 0.04],
  });
  return { head, muzzles, hp };
}


function seeker() {
  const M = R.mats();
  const head = K.group(yoke());
  // sensor head: an armoured box with an octagonal lens housing on the front
  const P = pod({ w: 0.22, h: 0.25, d: 0.42, z: -0.04, y0: 0.075, cheek: 0.035, hood: 0.02 });
  head.add(P.g);
  const ly = 0.2, lz = P.zf + 0.02;
  { const d = R.drum(0.105, 0.05, M.plate2, 8, 0.012); d.rotation.set(Math.PI / 2, 0, Math.PI / 8); d.position.set(0, ly, lz - 0.02); head.add(d); }
  head.add(R.zRing(0.088, 0.04, lz + 0.02, M.dark, 0, ly, 24, 0.008));
  head.add(R.zRing(0.072, 0.016, lz + 0.055, M.steelLight, 0, ly, 24, 0.004));
  { const lens = R.zTube(0.064, lz + 0.03, lz + 0.062, R.lit('cyan', 3.4), 0, ly, 24); lens.userData.noShadow = true; head.add(lens); }
  head.add(R.zTube(0.03, lz + 0.062, lz + 0.066, M.glass, 0, ly, 16));
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2; head.add(R.onFace(R.bolt(0.006), [Math.cos(a) * 0.094, ly + Math.sin(a) * 0.094, lz + 0.031], [0, 0, 1])); }
  // radar array on the roof, toward the front
  head.add(radar(0, P.yt + 0.06, 0.02));
  // four sleek missiles on side rails: a rail rack on each side of the sensor head
  const rt = 0.034, zt = -0.17, zn = 0.4, zp = 0.56, muzzles = [], barrels = [];
  const xr = P.W / 2 + 0.06, rowsY = [0.15, 0.275];
  for (const sx of [-1, 1]) {
    const x = sx * xr;
    // rack: a vertical armour plate against the head and a rail arm under each missile
    head.add(R.cbox(0.03, 0.27, 0.3, M.plate2, { c: 0.012, b: 0.008 }, sx * (P.W / 2 + 0.005), 0.07, -0.02));
    head.add(R.onFace(R.strip(0.2, 0.012, 'orange', { vertical: true }), [sx * (P.W / 2 + 0.021), 0.2, 0.1], [sx, 0, 0]));
    for (const y of rowsY) {
      head.add(R.cbox(0.05, 0.024, 0.46, M.plateDark, { c: 0.008, b: 0.005 }, x, y - rt - 0.026, 0.02));
      head.add(R.cbox(0.06, 0.02, 0.07, M.dark, { c: 0.006 }, sx * (P.W / 2 + 0.035), y - rt - 0.026, -0.02));
      for (const z of [-0.1, 0.12]) {
        head.add(R.zRing(rt + 0.008, 0.026, z, M.dark, x, y, 18, 0.005));
        head.add(R.cbox(0.014, 0.03, 0.026, M.plate2, { c: 0.004 }, x, y - rt - 0.012, z + 0.013));
      }
      head.add(missile(rt, zt, zn, zp, x, y, { tail: true, cyan: true, bands: [0.55], fins: [4, 0.03, 0.07], canards: [4, 0.018, 0.04] }));
      muzzles.push(R.muzzle(head, x, y, zp));
      barrels.push({ x, y, z0: 0.16, z1: zn - 0.04, r: rt });
    }
  }
  // cables from the rear box to the racks
  for (const sx of [-1, 1]) head.add(cable([[sx * 0.06, 0.13, P.zb - 0.02], [sx * 0.15, 0.1, P.zb + 0.02], [sx * (P.W / 2 + 0.02), 0.12, -0.15]], 0.009, 2));
  const hp = R.hardPoints({
    top: [[-0.07, P.yt + 0.04, -0.16], [0.07, P.yt + 0.04, -0.16]], roofY: P.yt + 0.04,
    sides: [{ p: [-(xr + 0.05), 0.2, -0.05], n: [-1, 0, 0] }, { p: [xr + 0.05, 0.2, -0.05], n: [1, 0, 0] }],
    barrels,
    back: [0, 0.2, P.zb - 0.03],
  });
  return { head, muzzles, hp };
}

/** The Missile Launcher's heads: plain and its three specializations by PATHS id (src/rpg/contract.ts). */
export const HEADS = {
  plain: { name: 'Missile Launcher', build: plain },
  swarm: { name: 'Swarm Launcher', build: swarm },
  cruise: { name: 'Cruise Missile', build: cruise },
  seeker: { name: 'Seeker Battery', build: seeker },
};
