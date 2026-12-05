// Modern Age tower forms, built from primitives through the turned projection.
// Every turning part is drawn in its own frame (yaw = aim), so any facing comes for free.
import {
  R, at, box, cyl, tube, frustum, sphere, prism, face, contact, parts, groove, M, getFrame, setFrame,
  glow, P, rgba, TAU, edgeLine, plane, depthL, type V3, type Mat,
} from './engine';

export const ROLE_COLOR = {
  shooter: '#29E0FF', bombard: '#5B8CFF', snare: '#A8E6FF', treasury: '#FFD23F',
  marksman: '#3DFFC8', rally: '#E8F0FF', plague: '#9BFF3D', storm: '#B38CFF',
} as const;
export type Role = keyof typeof ROLE_COLOR;
export const ROLES: Role[] = ['shooter', 'bombard', 'snare', 'treasury', 'marksman', 'rally', 'plague', 'storm'];
export const ROLE_NAME: Record<Role, string> = {
  shooter: 'Machine-Gun Nest', bombard: 'Howitzer', snare: 'Cryo Sprayer', treasury: 'Bank Tower',
  marksman: 'Sniper Nest', rally: 'Radar Tower', plague: 'Toxin Sprayer', storm: 'Arc Projector',
};
// paint: the role colour as a saturated, slightly deeper enamel so it survives shading
export const PAINT: Record<Role, string> = {
  shooter: '#12b4d8', bombard: '#3f6be0', snare: '#9cd8f2', treasury: '#e8b21c',
  marksman: '#1ec898', rally: '#eef2f6', plague: '#6cc81c', storm: '#8a5ae0',
};
const paint = (r: Role, op: Partial<Mat> = {}) => M(PAINT[r], { spec: 0.3, pw: 22, tex: 0.26, ...op });
export const CONC = M('#a9a598', { tex: 0.32 });
export const CONC_D = M('#8f8b80', { tex: 0.32 });
export const STEEL = M('#6a7078', { spec: 0.4, pw: 26, tex: 0.12 });
export const STEEL_D = M('#454a52', { spec: 0.3, pw: 20, tex: 0.1 });
export const GUNMETAL = M('#34383e', { spec: 0.6, pw: 30, tex: 0.08 });
export const OLIVE = M('#626b48', { tex: 0.25 });
export const SAND = M('#b59f72', { tex: 0.5 });
export const RUBBER = M('#26282b', { tex: 0.1 });
const WHITE = M('#e4e6e2', { spec: 0.25, tex: 0.15 });

function ngon(n: number, r: number, rot = Math.PI / n): [number, number][] {
  return Array.from({ length: n }, (_, i) => [Math.cos(rot + (i * TAU) / n) * r, Math.sin(rot + (i * TAU) / n) * r]);
}
function withYaw(yaw: number, fn: () => void) {
  const f = getFrame(); at(f.x, f.y, yaw, f.k, f.z); fn(); setFrame(f);
}

// Concrete foundation slab with a chamfered rim and a painted role stripe.
export function foundation(role: Role, r = 0.38, h = 0.06) {
  contact(0, 0, 0, r * 1.3, r * 1.3, 0.5);
  prism(ngon(8, r), 0, h, CONC_D, { bevel: 0.5 });
  prism(ngon(8, r * 0.985), h, h + 0.012, paint(role, { spec: 0.1 }), { bevel: 0.2, ao: 0.05 });
  prism(ngon(8, r * 0.9), h + 0.012, h + 0.03, CONC, { bevel: 0.35, ao: 0.1 });
}

// Faint ring of role colour on the (top-down) ground.
export function roleRing(x: number, y: number, col: string, r = 0.47) {
  const g = R.g; const cx = x * R.S + R.OX, cy = y * R.S + R.OY, Rr = r * R.S;
  g.save();
  const gr = g.createRadialGradient(cx, cy, Rr * 0.6, cx, cy, Rr * 1.04);
  gr.addColorStop(0, rgba(col, 0)); gr.addColorStop(0.88, rgba(col, 0.14)); gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, Rr * 1.05, 0, TAU); g.fill();
  g.beginPath(); g.arc(cx, cy, Rr * 0.97, 0, TAU); g.strokeStyle = rgba(col, 0.5); g.lineWidth = Math.max(1, R.S / 55); g.stroke();
  g.restore();
}

// Sandbag: a short lying pillow (tube with rounded look), along local angle a at radius rr.
function sandbag(a: number, rr: number, z: number, len = 0.13, rad = 0.04, mat = SAND) {
  const cx = Math.cos(a) * rr, cy = Math.sin(a) * rr, tx = -Math.sin(a), ty = Math.cos(a);
  tube([cx - tx * len / 2, cy - ty * len / 2, z + rad * 0.8], [cx + tx * len / 2, cy + ty * len / 2, z + rad * 0.8], rad, mat, { rim: 0.35, seg: 14 });
}
// Ring of sandbags, drawn back to front; `gap` (rad) leaves an opening at angle gapAt.
function sandbagRing(rr: number, layers: number, n: number, gapAt = -99, gap = 0) {
  const list: [V3, () => void][] = [];
  for (let l = 0; l < layers; l++) for (let i = 0; i < n; i++) {
    const a = (i + (l % 2) * 0.5) / n * TAU;
    let da = Math.abs(((a - gapAt + Math.PI) % TAU + TAU) % TAU - Math.PI);
    if (da < gap) continue;
    const z = 0.07 + l * 0.062;
    list.push([[Math.cos(a) * rr, Math.sin(a) * rr, z + 0.03 + l * 0.2], () => sandbag(a, rr - l * 0.01, z, (TAU * rr) / n * 1.08, 0.04)]);
  }
  return list;
}

// ---------- Machine-Gun Nest (Shooter) ----------
export function mgGun(aim: number, fire = false) {
  const f0 = getFrame(); at(f0.x, f0.y, 0, f0.k * 1.3, f0.z);
  withYaw(aim, () => {
    const z = 0.2;
    // tripod legs
    for (const a of [Math.PI, Math.PI * 0.35, -Math.PI * 0.35]) tube([0, 0, z + 0.05], [Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0.08], 0.011, STEEL_D, { capA: false, capB: false });
    // receiver, feed cover, ammo can (cyan)
    parts([
      [[-0.03, 0.08, z], () => { box(-0.08, 0.04, z - 0.03, 0.1, 0.08, 0.07, paint('shooter'), { bevel: 0.6 }); groove([[-0.08, 0.12, z + 0.01], [0.02, 0.12, z + 0.01]], 0.3); tube([-0.03, 0.06, z + 0.04], [0.0, 0.01, z + 0.06], 0.012, M('#a08a3a', { spec: 0.5 })); }],
      [[0, 0, z + 0.06], () => {
        box(-0.1, -0.03, z + 0.03, 0.17, 0.06, 0.055, GUNMETAL, { bevel: 0.5 });
        box(-0.06, -0.032, z + 0.085, 0.09, 0.064, 0.012, paint('shooter'), { bevel: 0.6 });
        box(-0.17, -0.018, z + 0.035, 0.08, 0.036, 0.035, GUNMETAL, { bevel: 0.4 }); // stock / grips
        tube([0.07, 0, z + 0.06], [0.24, 0, z + 0.06], 0.022, STEEL_D, { rim: 0.3 }); // jacket
        tube([0.24, 0, z + 0.06], [0.34, 0, z + 0.06], 0.009, GUNMETAL);
        // small shield plate
        face([[0.06, -0.08, z + 0.0], [0.06, 0.08, z + 0.0], [0.06, 0.08, z + 0.12], [0.06, -0.08, z + 0.12]], paint('shooter'), { ao: 0.15 });
        if (fire && R.pass === 'draw') { const [mx, my] = P(0.37, 0, z + 0.06); glow(mx, my, R.S * 0.16, '#ffd070', 0.9); glow(mx, my, R.S * 0.07, '#ffffff', 0.9); }
      }],
    ]);
  });
  setFrame(f0);
}
export function mgNest(aim: number, fire = false) {
  foundation('shooter', 0.4, 0.05);
  // floor plate inside the ring
  cyl(0, 0, 0.08, 0.27, 0.01, STEEL_D, { rim: 0.2 });
  contact(0, 0, 0.09, 0.2, 0.2, 0.35);
  const ring = sandbagRing(0.31, 2, 11, Math.PI * 1.3, 0.35);
  // split ring into back half (drawn first) and front half (after the gun)
  const back = ring.filter(([p]) => depthL(p[0], p[1], 0) < 0), front = ring.filter(([p]) => depthL(p[0], p[1], 0) >= 0);
  parts(back);
  mgGun(aim, fire);
  parts(front);
  // spare ammo cans at the gap
  box(-0.36, -0.2, 0.06, 0.07, 0.05, 0.05, paint('shooter'), { bevel: 0.5 });
}

// ---------- Howitzer (Bombard) ----------
export function howitzerTurret(aim: number, recoil = 0) {
  withYaw(aim, () => {
    const blue = paint('bombard');
    const blueD = M('#2c4ba8', { spec: 0.2, tex: 0.18 });
    const z0 = 0.13;
    const el = 0.2;
    const bx = (t: number): V3 => [0.02 + Math.cos(el) * t - recoil, 0, 0.3 + Math.sin(el) * t];
    parts([
      [[-0.3, 0, z0], () => {
        // split trail with recoil spades
        for (const s of [-1, 1]) {
          tube([-0.08, s * 0.07, z0 + 0.04], [-0.42, s * 0.17, z0 - 0.04], 0.03, blueD, { rim: 0.3 });
          box(-0.48, s * 0.17 - 0.07, z0 - 0.09, 0.05, 0.14, 0.09, STEEL_D, { bevel: 0.5 });
        }
      }],
      [[0, 0, z0 + 0.05], () => {
        contact(0, 0, z0, 0.22, 0.2, 0.45);
        box(-0.17, -0.12, z0, 0.3, 0.24, 0.09, blue, { bevel: 0.7 });
        groove([[-0.17, 0.12, z0 + 0.045], [0.13, 0.12, z0 + 0.045]], 0.3);
        for (const s of [-1, 1]) box(-0.07, s * 0.1 - 0.03, z0 + 0.09, 0.14, 0.06, 0.1, blueD, { bevel: 0.6 });
        // seat and handwheels
        cyl(-0.1, 0.13, z0 + 0.02, 0.03, 0.06, STEEL_D);
        tube([-0.02, 0.15, z0 + 0.13], [-0.02, 0.17, z0 + 0.13], 0.035, STEEL, { seg: 16 });
      }],
      [[0.25, 0, 0.36], () => {
        tube(bx(-0.22), bx(0.2), 0.07, blue, { rim: 0.2 }); // cradle sleeve
        tube(bx(-0.2), bx(0.24), 0.026, STEEL, {});
        tube([bx(-0.2)[0] - 0.01, 0, bx(-0.2)[2] + 0.075], [bx(0.18)[0] - 0.01, 0, bx(0.18)[2] + 0.075], 0.022, STEEL, {});
        tube(bx(0.2), bx(0.6), 0.036, GUNMETAL, { aoA: 0.35 });
        tube(bx(0.58), bx(0.68), 0.05, GUNMETAL, {});
        groove([bx(-0.02), bx(-0.02)], 0.2);
      }],
      [[0.12, 0, 0.32], () => {
        for (const s of [-1, 1]) face([[0.1, s * 0.07, z0 + 0.04], [0.1, s * 0.22, z0 + 0.04], [0.07, s * 0.22, z0 + 0.24], [0.08, s * 0.07, z0 + 0.3]], blue, { ao: 0.15 });
      }],
    ]);
  });
}
export function howitzer(aim: number, recoil = 0) {
  foundation('bombard', 0.4);
  cyl(0, 0, 0.09, 0.32, 0.03, STEEL_D, { rim: 0.2 });
  cyl(0, 0, 0.12, 0.29, 0.015, STEEL, {});
  if (R.pass === 'draw') for (let i = 0; i < 14; i++) { const a = (i * TAU) / 14; const [x, y] = P(Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0.136); R.g.fillStyle = 'rgba(20,24,30,0.45)'; R.g.beginPath(); R.g.arc(x, y, R.S / 70, 0, TAU); R.g.fill(); }
  howitzerTurret(aim, recoil);
  // shell crates
  box(0.18, 0.24, 0.06, 0.12, 0.08, 0.06, OLIVE, { bevel: 0.5 });
}

// ---------- Cryo Sprayer (Snare) ----------
function frostTank(x: number, y: number, r: number, h: number) {
  const frost = M('#e9f0f3', { spec: 0.12, pw: 10, tex: 0.4 });
  cyl(x, y, 0.07, r, h, frost, { rim: 0.25, capB: false });
  sphere([x, y, 0.07 + h], r, frost, { dome: true });
  // ice-blue painted bands
  cyl(x, y, 0.07 + h * 0.18, r * 1.015, h * 0.1, paint('snare'), { capB: false, capA: false });
  cyl(x, y, 0.07 + h * 0.72, r * 1.015, h * 0.06, paint('snare'), { capB: false, capA: false });
  // frost streaks
  if (R.pass === 'draw') {
    const g = R.g;
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.15 + i * 0.11);
      const p0 = P(x + Math.cos(a) * r, y + Math.sin(a) * r, 0.07 + h * 0.3), p1 = P(x + Math.cos(a) * r, y + Math.sin(a) * r, 0.07 + h * (0.5 + (i % 3) * 0.12));
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = R.S / 90; g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]); g.stroke();
    }
  }
}
export function cryo(aim: number, fire = false) {
  foundation('snare', 0.4);
  const list: [V3, () => void][] = [
    [[-0.15, -0.13, 0.3], () => frostTank(-0.15, -0.13, 0.13, 0.4)],
    [[0.13, -0.18, 0.3], () => frostTank(0.13, -0.18, 0.1, 0.32)],
    [[-0.2, 0.15, 0.3], () => frostTank(-0.2, 0.15, 0.1, 0.28)],
    [[0.08, 0.08, 0.3], () => {
      // pump housing and mast
      box(0.0, 0.0, 0.09, 0.18, 0.16, 0.12, paint('snare'), { bevel: 0.6 });
      groove([[0.0, 0.16, 0.15], [0.18, 0.16, 0.15]], 0.3);
      cyl(0.09, 0.08, 0.21, 0.035, 0.2, STEEL, { aoA: 0.3 });
      // nozzle ring (turns)
      withYaw(aim, () => {
        const z = 0.45, rr = 0.13;
        const seg: [V3, () => void][] = [];
        for (let i = 0; i < 12; i++) {
          const a0 = (i / 12) * TAU, a1 = ((i + 1) / 12) * TAU;
          seg.push([[0.09 + Math.cos(a0) * rr, 0.08 + Math.sin(a0) * rr, z], () => {
            tube([0.09 + Math.cos(a0) * rr, 0.08 + Math.sin(a0) * rr, z], [0.09 + Math.cos(a1) * rr, 0.08 + Math.sin(a1) * rr, z], 0.022, paint('snare'), { capA: false, capB: false, seg: 10 });
            if (i % 2 === 0) frustum([0.09 + Math.cos(a0) * rr, 0.08 + Math.sin(a0) * rr, z], [0.09 + Math.cos(a0) * rr * 1.45, 0.08 + Math.sin(a0) * rr * 1.45, z - 0.03], 0.016, 0.028, paint('snare'), { seg: 10 });
          }]);
        }
        for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; seg.push([[0.09, 0.08, z - 0.05], () => tube([0.09, 0.08, z - 0.05], [0.09 + Math.cos(a) * rr, 0.08 + Math.sin(a) * rr, z], 0.01, STEEL_D)]); }
        parts(seg);
      });
    }],
  ];
  parts(list);
  // pipes from tanks to the pump
  tube([-0.06, -0.06, 0.12], [0.03, 0.04, 0.12], 0.018, STEEL, { capA: false });
  tube([0.12, -0.08, 0.12], [0.1, 0.02, 0.12], 0.016, STEEL, { capA: false });
  if (fire && R.pass === 'draw') {
    const g = R.g;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + aim;
      const [x, y] = P(0.09 + Math.cos(a) * 0.3, 0.08 + Math.sin(a) * 0.3, 0.34);
      const gr = g.createRadialGradient(x, y, 0, x, y, R.S * 0.13);
      gr.addColorStop(0, 'rgba(235,248,255,0.55)'); gr.addColorStop(1, 'rgba(200,235,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, R.S * 0.13, 0, TAU); g.fill();
    }
  }
}

// ---------- Bank Tower (Treasury) ----------
export function bankTower(t = 0) {
  contact(0, 0, 0, 0.5, 0.5, 0.5);
  // podium
  box(-0.36, -0.36, 0, 0.72, 0.72, 0.08, CONC_D, { bevel: 0.5 });
  box(-0.34, -0.34, 0.08, 0.68, 0.68, 0.012, paint('treasury', { spec: 0.15 }), { bevel: 0.3 });
  // lobby: dark glass between gold columns
  const gold = M('#d9a522', { spec: 0.7, pw: 30, tex: 0.1 });
  box(-0.27, -0.27, 0.092, 0.54, 0.54, 0.12, M('#2c3a44', { spec: 0.6, pw: 40, tex: 0.05 }), { bevel: 0.2 });
  for (const [x, y] of [[-0.29, 0.23], [0.23, 0.23], [-0.29, -0.29], [0.23, -0.29]] as [number, number][]) box(x, y, 0.092, 0.06, 0.06, 0.12, gold, { bevel: 0.6 });
  // glass shaft: floors with gold spandrels
  const glass = M('#3e6478', { spec: 0.9, pw: 46, tex: 0.04 });
  const z0 = 0.212, floors = 6, fh = 0.115;
  const x0 = -0.25, y0 = -0.25, w = 0.5;
  box(x0, y0, z0, w, w, floors * fh, glass, { bevel: 0.6, noTop: true, ao: 0.05 });
  if (R.pass === 'draw') {
    const g = R.g;
    // sky reflection gradient on the lit (west) face and the south face
    for (const [fa, n] of [[[[x0, y0 + w, z0], [x0, y0, z0], [x0, y0, z0 + floors * fh], [x0, y0 + w, z0 + floors * fh]], 0], [[[x0, y0 + w, z0], [x0 + w, y0 + w, z0], [x0 + w, y0 + w, z0 + floors * fh], [x0, y0 + w, z0 + floors * fh]], 1]] as [V3[], number][]) {
      const sp = fa.map((q) => P(...q));
      g.save(); g.beginPath(); sp.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.clip();
      const gr = g.createLinearGradient(sp[0][0], sp[2][1], sp[1][0], sp[0][1]);
      gr.addColorStop(0, `rgba(220,238,248,${n ? 0.18 : 0.38})`); gr.addColorStop(0.45, 'rgba(120,170,200,0.05)'); gr.addColorStop(0.7, `rgba(200,225,240,${n ? 0.12 : 0.22})`); gr.addColorStop(1, 'rgba(20,30,40,0.25)');
      g.fillStyle = gr; g.fill();
      g.restore();
    }
  }
  // floor bands (gold) and mullions
  for (let i = 1; i <= floors; i++) {
    const z = z0 + i * fh;
    box(x0 - 0.005, y0 - 0.005, z - 0.018, w + 0.01, w + 0.01, 0.018, gold, { bevel: 0.5, noTop: i !== floors });
  }
  for (let k = 1; k < 4; k++) {
    const t_ = k / 4;
    edgeLine([x0 + w * t_, y0 + w, z0], [x0 + w * t_, y0 + w, z0 + floors * fh], '#1a242c', 0.5, 0.8);
    edgeLine([x0, y0 + w * t_, z0], [x0, y0 + w * t_, z0 + floors * fh], '#1a242c', 0.5, 0.8);
  }
  // ticker: glowing band of lit digits wrapped round the crown
  const zt = z0 + floors * fh;
  box(x0 - 0.01, y0 - 0.01, zt, w + 0.02, w + 0.02, 0.07, M('#1d2228', { spec: 0.3 }), { bevel: 0.4, noTop: true });
  if (R.pass === 'draw') {
    const g = R.g;
    for (const [a, b] of [[[x0 - 0.011, y0 + w + 0.011], [x0 + w + 0.011, y0 + w + 0.011]], [[x0 - 0.011, y0 - 0.011], [x0 - 0.011, y0 + w + 0.011]]] as [number[], number[]][]) {
      const n = 22;
      for (let i = 0; i < n; i++) {
        const tt = (i + 0.5) / n; if (((i + Math.floor(t * 5)) % 7) === 3) continue;
        const [x, y] = P(a[0] + (b[0] - a[0]) * tt, a[1] + (b[1] - a[1]) * tt, zt + 0.035);
        g.fillStyle = i % 5 === 0 ? '#fff4c0' : '#ffcf3a';
        g.fillRect(x - R.S / 140, y - R.S / 70, R.S / 70, R.S / 35);
      }
      const [mx, my] = P((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, zt + 0.035);
      glow(mx, my, R.S * 0.32, '#ffd23f', 0.25);
    }
  }
  // roof: parapet, plant, gold mast
  box(x0 - 0.01, y0 - 0.01, zt + 0.07, w + 0.02, w + 0.02, 0.02, CONC, { bevel: 0.6 });
  box(x0 + 0.06, y0 + 0.06, zt + 0.09, 0.2, 0.16, 0.07, STEEL, { bevel: 0.6 });
  cyl(0.12, 0.1, zt + 0.09, 0.06, 0.05, STEEL_D);
  tube([-0.12, 0.12, zt + 0.09], [-0.12, 0.12, zt + 0.32], 0.012, gold);
  sphere([-0.12, 0.12, zt + 0.33], 0.02, M('#fff2a0', { emis: 0.8 }));
}

// ---------- Sniper Nest (Marksman) ----------
export function sniperRifle(aim: number, fire = false) {
  withYaw(aim, () => {
    const z = 0.38;
    const mint = paint('marksman');
    tube([0.05, 0.02, z - 0.06], [0.1, 0.06, z], 0.008, STEEL_D); // bipod
    tube([0.05, -0.02, z - 0.06], [0.1, -0.06, z], 0.008, STEEL_D);
    box(-0.2, -0.025, z, 0.2, 0.05, 0.045, mint, { bevel: 0.6 }); // stock / receiver
    box(-0.06, -0.02, z + 0.045, 0.1, 0.04, 0.012, GUNMETAL, { bevel: 0.4 });
    tube([-0.07, 0, z + 0.075], [0.05, 0, z + 0.075], 0.017, GUNMETAL); // scope
    tube([0.0, 0, z + 0.025], [0.42, 0, z + 0.025], 0.011, GUNMETAL);
    box(0.42, -0.016, z + 0.012, 0.05, 0.032, 0.026, GUNMETAL, { bevel: 0.5 }); // muzzle brake
    if (fire && R.pass === 'draw') { const [mx, my] = P(0.5, 0, z + 0.025); glow(mx, my, R.S * 0.14, '#ffe2a0', 0.9); }
  });
}
export function sniperNest(aim: number, fire = false) {
  contact(0, 0, 0, 0.48, 0.48, 0.5);
  // squat concrete hide with a firing parapet on the roof
  const L = 0.56, Dd = 0.5;
  box(-L / 2, -Dd / 2, 0, L, Dd, 0.24, M('#9d9888', { tex: 0.35 }), { bevel: 0.6 });
  // slit window and door on the visible faces
  face([[-L / 2 + 0.08, Dd / 2 + 0.001, 0.1], [L / 2 - 0.08, Dd / 2 + 0.001, 0.1], [L / 2 - 0.08, Dd / 2 + 0.001, 0.14], [-L / 2 + 0.08, Dd / 2 + 0.001, 0.14]], M('#1e2226'), { tex: 0 });
  face([[-L / 2 - 0.001, 0.02, 0], [-L / 2 - 0.001, 0.14, 0], [-L / 2 - 0.001, 0.14, 0.16], [-L / 2 - 0.001, 0.02, 0.16]], paint('marksman', { spec: 0.1 }), { tex: 0.2 });
  groove([[-L / 2, -Dd / 2 + 0.001, 0.1], [L / 2, -Dd / 2, 0.1]], 0.2);
  box(-L / 2 - 0.006, -Dd / 2 - 0.006, 0.16, L + 0.012, Dd + 0.012, 0.06, paint('marksman', { spec: 0.15 }), { bevel: 0.3, noTop: true });
  box(-L / 2 - 0.015, -Dd / 2 - 0.015, 0.24, L + 0.03, Dd + 0.03, 0.03, M('#b3ae9e', { tex: 0.35 }), { bevel: 0.6 });
  // roof parapet of sandbags (back) + camo net over the rear half
  const bags: [V3, () => void][] = [];
  for (let i = 0; i < 5; i++) bags.push([[-0.22 + i * 0.11, -0.2, 0.3], () => tube([-0.27 + i * 0.11, -0.2, 0.3], [-0.17 + i * 0.11, -0.2, 0.3], 0.036, SAND, { rim: 0.35, seg: 12 })]);
  for (let i = 0; i < 3; i++) bags.push([[-0.25, -0.12 + i * 0.1, 0.3], () => tube([-0.25, -0.17 + i * 0.1, 0.3], [-0.25, -0.07 + i * 0.1, 0.3], 0.036, SAND, { rim: 0.35, seg: 12 })]);
  parts(bags);
  // camo net: a draped sheet on four poles
  const net = M('#56643c', { tex: 0.3 });
  for (const [x, y] of [[-0.26, -0.24], [0.26, -0.24]] as [number, number][]) tube([x, y, 0.26], [x, y, 0.46], 0.008, STEEL_D);
  const sp = face([[-0.3, -0.27, 0.46], [0.3, -0.27, 0.46], [0.28, -0.04, 0.4], [-0.28, -0.04, 0.4]], net, { tex: 0.3 });
  if (R.pass === 'draw' && sp) { // leafy camo dabs clipped to the net, ragged fringe
    const g = R.g; let a = 7;
    const rn = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
    g.save(); g.beginPath(); sp.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.clip();
    const xs = sp.map((p) => p[0]), ys = sp.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    for (let i = 0; i < 70; i++) { const x = x0 + rn() * (x1 - x0), y = y0 + rn() * (y1 - y0); g.fillStyle = ['rgba(98,112,64,0.8)', 'rgba(60,72,40,0.8)', 'rgba(120,110,70,0.7)'][i % 3]; g.beginPath(); g.ellipse(x, y, R.S * 0.022, R.S * 0.014, rn() * 3, 0, TAU); g.fill(); }
    g.restore();
    for (let i = 0; i <= 12; i++) { const x = -0.28 + i * 0.047; const [p0, p1] = P(x, -0.04, 0.4); g.fillStyle = i % 2 ? 'rgba(64,76,44,0.95)' : 'rgba(90,100,60,0.95)'; g.beginPath(); g.ellipse(p0, p1 + R.S * 0.01, R.S * 0.02, R.S * 0.013, 0, 0, TAU); g.fill(); }
  }
  box(0.08, 0.02, 0.27, 0.14, 0.12, 0.035, paint('marksman'), { bevel: 0.6 });
  sniperRifle(aim, fire);
}

// ---------- Radar Tower (Rally) ----------
export function radarDish(yaw: number, zTop: number) {
  withYaw(yaw, () => {
    const z = zTop + 0.16, tilt = 0.55, rad = 0.2;
    tube([0, 0, zTop], [0, 0, z - 0.02], 0.022, STEEL);
    box(-0.05, -0.05, zTop + 0.02, 0.1, 0.1, 0.06, STEEL_D, { bevel: 0.5 });
    // dish plane: u = local +Y, v = tilted up/back; normal points forward (+X) and up
    const u: V3 = [0, 1, 0], v: V3 = [-Math.sin(tilt), 0, Math.cos(tilt)];
    const nrm: V3 = [Math.cos(tilt), 0, Math.sin(tilt)];
    const c: V3 = [0.03, 0, z];
    if (R.pass === 'shadow') {
      const pts: V3[] = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; pts.push([c[0] + v[0] * Math.sin(a) * rad, Math.cos(a) * rad, c[2] + v[2] * Math.sin(a) * rad]); }
      face(pts, WHITE); return;
    }
    const front = depthL(nrm[0], nrm[1], nrm[2]) > 0;
    const disc = (off: number, fill: (q: CanvasRenderingContext2D) => void) => plane([c[0] - nrm[0] * off, 0, c[2] - nrm[2] * off], u, v, fill);
    const back = () => {
      disc(0.035, (q) => { q.beginPath(); q.arc(0, 0, rad * 0.55, 0, TAU); q.fillStyle = '#8f969a'; q.fill(); });
      disc(0.012, (q) => { q.beginPath(); q.arc(0, 0, rad, 0, TAU); const gr = q.createLinearGradient(-rad, -rad, rad, rad); gr.addColorStop(0, '#c6cbcd'); gr.addColorStop(1, '#7e8589'); q.fillStyle = gr; q.fill(); });
      // ribs
      disc(0.0, (q) => { q.strokeStyle = 'rgba(60,66,70,0.6)'; q.lineWidth = rad * 0.05; for (let k = 0; k < 4; k++) { q.beginPath(); q.moveTo(0, 0); const a = k * Math.PI / 2 + 0.4; q.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); q.stroke(); } });
    };
    const face_ = () => {
      disc(0, (q) => {
        q.beginPath(); q.arc(0, 0, rad, 0, TAU);
        const gr = q.createRadialGradient(rad * 0.25, rad * 0.25, 0, 0, 0, rad);
        gr.addColorStop(0, '#f6f8f6'); gr.addColorStop(0.6, '#dfe3e2'); gr.addColorStop(0.9, '#b4bbbd'); gr.addColorStop(1, '#eef0ee');
        q.fillStyle = gr; q.fill();
        q.lineWidth = rad * 0.06; q.strokeStyle = '#fafbf8'; q.stroke();
        q.beginPath(); q.arc(0, 0, rad * 0.55, 0, TAU); q.lineWidth = rad * 0.02; q.strokeStyle = 'rgba(80,90,95,0.35)'; q.stroke();
      });
      // feed horn on three struts
      const fp: V3 = [c[0] + nrm[0] * 0.16, 0, c[2] + nrm[2] * 0.16];
      for (const a of [0, 2.1, 4.2]) tube([c[0] + v[0] * Math.sin(a) * rad * 0.9, Math.cos(a) * rad * 0.9, c[2] + v[2] * Math.sin(a) * rad * 0.9], fp, 0.006, STEEL_D, { capA: false, capB: false });
      sphere(fp, 0.022, M('#e8eaea', { spec: 0.5 }));
    };
    if (front) { back(); face_(); } else { face_(); back(); }
  });
}
export function radarTower(yaw: number) {
  foundation('rally', 0.4);
  const H = 0.78, b = 0.2, t = 0.07;
  const legs: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const steel = M('#d6dadc', { spec: 0.3, tex: 0.1 });
  const drawLegs = (front: boolean) => {
    legs.forEach(([sx, sy]) => {
      const isFront = depthL(sx, sy, 0) > depthL(-sx, -sy, 0) - 1e-6 && (sy > 0 || sx < 0);
      if (isFront !== front) return;
      tube([sx * b, sy * b, 0.08], [sx * t, sy * t, H], 0.016, steel, { capA: false });
    });
    // cross bracing on the faces of this half
    if (R.pass === 'draw') for (let k = 0; k < 4; k++) {
      const z0 = 0.08 + (k * (H - 0.08)) / 4, z1 = 0.08 + ((k + 1) * (H - 0.08)) / 4;
      const w0 = b + (t - b) * (k / 4), w1 = b + (t - b) * ((k + 1) / 4);
      const faces: [number, number][] = front ? [[0, 1], [-1, 0]] : [[0, -1], [1, 0]];
      for (const [fx, fy] of faces) {
        const A: V3 = fx ? [fx * w0, -w0, z0] : [-w0, fy * w0, z0], B: V3 = fx ? [fx * w1, w1, z1] : [w1, fy * w1, z1];
        const C: V3 = fx ? [fx * w0, w0, z0] : [w0, fy * w0, z0], D: V3 = fx ? [fx * w1, -w1, z1] : [-w1, fy * w1, z1];
        edgeLine(A, B, front ? '#c8ccce' : '#8a9094', 0.95, 1.1); edgeLine(C, D, front ? '#c8ccce' : '#8a9094', 0.95, 1.1);
        edgeLine(B, D, front ? '#c8ccce' : '#8a9094', 0.9, 1.1);
      }
    }
  };
  // equipment hut at the foot
  box(0.12, 0.08, 0.09, 0.2, 0.16, 0.12, WHITE, { bevel: 0.6 });
  drawLegs(false);
  cyl(0, 0, 0.09, 0.04, 0.05, STEEL_D);
  drawLegs(true);
  // platform with white rail and the turning dish
  prism(ngon(8, 0.13), H, H + 0.025, M('#d0d4d6', { tex: 0.15 }), { bevel: 0.5 });
  radarDish(yaw, H + 0.025);
  // antenna mast with a warning light
  tube([-0.09, -0.06, H], [-0.09, -0.06, H + 0.4], 0.008, STEEL);
  if (R.pass === 'draw') { const [x, y] = P(-0.09, -0.06, H + 0.41); glow(x, y, R.S * 0.07, '#ff5040', 0.9); }
}

// ---------- Toxin Sprayer (Plague) ----------
function hazardTube(a: V3, b: V3, r: number, body: Mat) {
  tube(a, b, r, body, { rim: 0.2 });
  // yellow/black band near each end
  const lerp3 = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  for (const t0 of [0.12, 0.78]) for (let k = 0; k < 4; k++) {
    tube(lerp3(t0 + k * 0.025), lerp3(t0 + (k + 1) * 0.025), r * 1.02, k % 2 ? M('#2a2a28', { spec: 0.2 }) : M('#e8c020', { spec: 0.3 }), { capA: false, capB: false, rim: 0.2 });
  }
}
export function toxinTurret(aim: number, fire = false) {
  withYaw(aim, () => {
    const z = 0.27;
    cyl(0, 0, 0.2, 0.08, 0.06, STEEL_D, {});
    parts([
      [[0, 0, z], () => {
        box(-0.09, -0.07, z, 0.14, 0.14, 0.08, paint('plague'), { bevel: 0.6 });
        groove([[-0.09, 0.07, z + 0.04], [0.05, 0.07, z + 0.04]], 0.3);
      }],
      [[0.15, 0, z + 0.05], () => {
        tube([0.03, 0, z + 0.05], [0.32, 0, z + 0.1], 0.024, STEEL, {});
        frustum([0.32, 0, z + 0.1], [0.38, 0, z + 0.11], 0.024, 0.036, paint('plague'), {});
        if (fire && R.pass === 'draw') { const [x, y] = P(0.44, 0, z + 0.11); glow(x, y, R.S * 0.12, '#9bff3d', 0.6); }
      }],
    ]);
  });
}
export function toxinSprayer(aim: number, fire = false) {
  foundation('plague', 0.4);
  // skid frame
  for (const s of [-1, 1]) box(-0.3, s * 0.2 - 0.025, 0.08, 0.6, 0.05, 0.03, STEEL_D, { bevel: 0.4 });
  const body = M('#c9cdc4', { spec: 0.4, pw: 20, tex: 0.2 });
  parts([
    [[0, -0.12, 0.2], () => { for (const x of [-0.2, 0.2]) box(x - 0.03, -0.18, 0.08, 0.06, 0.12, 0.06, STEEL_D); hazardTube([-0.29, -0.12, 0.19], [0.29, -0.12, 0.19], 0.085, body); }],
    [[0, 0.13, 0.2], () => { for (const x of [-0.2, 0.2]) box(x - 0.03, 0.07, 0.08, 0.06, 0.12, 0.06, STEEL_D); hazardTube([-0.29, 0.13, 0.19], [0.29, 0.13, 0.19], 0.085, body); }],
  ]);
  // green valve wheels and a hose loop
  tube([-0.3, -0.12, 0.19], [-0.33, -0.12, 0.19], 0.03, paint('plague'));
  tube([-0.3, 0.13, 0.19], [-0.33, 0.13, 0.19], 0.03, paint('plague'));
  toxinTurret(aim, fire);
  tube([-0.05, 0.13, 0.28], [0.0, 0.03, 0.3], 0.014, M('#2c2e2a'), { capA: false });
}

// ---------- Arc Projector (Storm) ----------
function insulator(x: number, y: number, z0: number, h: number, r: number) {
  const ceramic = M('#d8d2c6', { spec: 0.6, pw: 30, tex: 0.08 });
  const n = Math.max(3, Math.round(h / 0.035));
  for (let i = 0; i < n; i++) {
    const z = z0 + (i * h) / n;
    frustum([x, y, z], [x, y, z + (h / n) * 0.55], r * 1.6, r * 0.8, ceramic, { seg: 18 });
    cyl(x, y, z + (h / n) * 0.55, r * 0.8, (h / n) * 0.45, ceramic, { seg: 18 });
  }
}
export function arcHead(aim: number, fire = false, seed = 1) {
  withYaw(aim, () => {
    const z = 0.43;
    const vio = paint('storm');
    // yoke on a swivel, two forward-angled electrodes with copper tips
    cyl(0, 0, z - 0.04, 0.05, 0.05, STEEL_D);
    sphere([0, 0, z + 0.03], 0.05, vio);
    tube([-0.01, -0.15, z + 0.04], [-0.01, 0.15, z + 0.04], 0.026, vio, { rim: 0.25 });
    const tips: V3[] = [];
    parts([-1, 1].map((s) => [[0.15, s * 0.1, z + 0.08], () => {
      tube([0.0, s * 0.13, z + 0.04], [0.3, s * 0.065, z + 0.12], 0.022, STEEL, {});
      for (let k = 0; k < 3; k++) cyl(0.06 + k * 0.05, s * (0.105 - k * 0.012), z + 0.055 + k * 0.018, 0.03, 0.012, M('#d8d2c6', { spec: 0.5 }), { seg: 14 });
      sphere([0.32, s * 0.06, z + 0.125], 0.034, M('#c87a40', { spec: 0.8, pw: 40 }));
      tips.push([0.32, s * 0.06, z + 0.125]);
    }] as [V3, () => void]));
    if (fire && R.pass === 'draw' && tips.length === 2) {
      const g = R.g; const A = P(...tips[0]), B = P(...tips[1]);
      const r = (() => { let a = seed; return () => { a = (a * 9301 + 49297) % 233280; return a / 233280; }; })();
      for (const [w, c, al] of [[R.S / 20, '#b38cff', 0.35], [R.S / 60, '#f4eaff', 1]] as [number, string, number][]) {
        g.beginPath(); g.moveTo(A[0], A[1]);
        for (let i = 1; i < 6; i++) { const t = i / 6; g.lineTo(A[0] + (B[0] - A[0]) * t + (r() - 0.5) * R.S * 0.06, A[1] + (B[1] - A[1]) * t - Math.sin(t * Math.PI) * R.S * 0.05 + (r() - 0.5) * R.S * 0.04); }
        g.lineTo(B[0], B[1]); g.strokeStyle = rgba(c, al); g.lineWidth = w; g.lineCap = 'round'; g.stroke();
      }
      glow((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, R.S * 0.22, '#b38cff', 0.7);
    }
  });
}
export function arcProjector(aim: number, fire = false, seed = 1) {
  foundation('storm', 0.4);
  const vio = paint('storm');
  // two tall capacitor cans at the rear, a violet housing, an insulator column carrying the head
  const can = (x: number, y: number) => {
    cyl(x, y, 0.08, 0.085, 0.3, M('#7a808a', { spec: 0.5, pw: 24, tex: 0.15 }), { capB: false, rim: 0.25 });
    for (let k = 0; k < 4; k++) cyl(x, y, 0.13 + k * 0.05, 0.088, 0.012, M('#4a4f58'), { capA: false, capB: false });
    cyl(x, y, 0.38, 0.09, 0.03, vio, {});
    insulator(x, y, 0.41, 0.07, 0.022);
    sphere([x, y, 0.49], 0.03, M('#c87a40', { spec: 0.8, pw: 40 }));
  };
  parts([
    [[-0.2, -0.16, 0.2], () => can(-0.2, -0.16)],
    [[-0.2, 0.17, 0.2], () => can(-0.2, 0.17)],
    [[0.08, 0, 0.25], () => {
      box(-0.08, -0.13, 0.08, 0.3, 0.26, 0.09, vio, { bevel: 0.7 });
      groove([[-0.08, 0.13, 0.12], [0.22, 0.13, 0.12]], 0.3);
      for (let k = 0; k < 4; k++) groove([[-0.08, -0.1 + k * 0.06, 0.17], [-0.08, -0.1 + k * 0.06, 0.1]], 0.25, 0.6);
      insulator(0.07, 0, 0.17, 0.24, 0.032);
      arcHead(aim, fire, seed);
    }],
  ]);
  // cable runs
  tube([-0.06, -0.1, 0.12], [0.0, -0.05, 0.12], 0.012, RUBBER, { capA: false });
  tube([-0.06, 0.1, 0.12], [0.0, 0.05, 0.12], 0.012, RUBBER, { capA: false });
  void plane;
}

export function drawTower(role: Role, aim: number, fire = false, t = 0) {
  switch (role) {
    case 'shooter': return mgNest(aim, fire);
    case 'bombard': return howitzer(aim, fire ? 0.05 : 0);
    case 'snare': return cryo(aim, fire);
    case 'treasury': return bankTower(t);
    case 'marksman': return sniperNest(aim, fire);
    case 'rally': return radarTower(aim);
    case 'plague': return toxinSprayer(aim, fire);
    case 'storm': return arcProjector(aim, fire, 3);
  }
}
export type { Mat };
