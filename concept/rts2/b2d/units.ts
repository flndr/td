// The red swarm: tiny soldiers and vehicles built from the same primitives, any facing, simple walk.
import { R, at, box, tube, cyl, sphere, frustum, face, contact, M, getFrame, setFrame, P, plane, depthL, TAU, rgba, groove, glow, edgeLine, type V3, type Mat } from './engine';

export const RED = M('#cc2a1e', { spec: 0.2, pw: 16, tex: 0 });
export const RED_D = M('#8e1c16', { spec: 0.15, tex: 0 });
const SKIN = M('#d9a27a', { tex: 0 });
const DARK = M('#2a2c2e', { spec: 0.3, tex: 0 });
const BOOT = M('#25221f', { tex: 0 });
const KHAKI = M('#5b4a3a', { tex: 0 });
const nt = { tex: 0 };

export type UnitKind = 'rifleman' | 'scout' | 'heavy' | 'shield' | 'truck' | 'medic' | 'bearer';
export const UNIT_KINDS: UnitKind[] = ['rifleman', 'scout', 'heavy', 'shield', 'truck', 'medic', 'bearer'];
export const UNIT_NAME: Record<UnitKind, string> = { rifleman: 'Rifleman', scout: 'Bike scout', heavy: 'Heavy trooper', shield: 'Shield carrier', truck: 'Light truck (splits)', medic: 'Medic', bearer: 'Standard bearer' };

// Infantry body. ph = walk phase (0..1), heading set by caller's frame yaw (local +X forward).
function soldier(ph: number, op: { helm?: Mat; pack?: Mat; bulk?: number; gun?: 'rifle' | 'lmg' | 'none'; arms?: 'aim' | 'carry' | 'pole' } = {}) {
  const b = op.bulk ?? 1;
  const s = Math.sin(ph * TAU), c = Math.cos(ph * TAU);
  const hip = 0.13, sw = 0.045 * s;
  contact(0, 0, 0, 0.07 * b, 0.05 * b, 0.45);
  const legs: [V3, () => void][] = [-1, 1].map((side) => [[side * sw * 0.5, side * 0.025, 0.06], () => {
    const fx = side * sw, lift = Math.max(0, side * c) * 0.025;
    tube([0, side * 0.024 * b, hip], [fx, side * 0.026 * b, 0.02 + lift], 0.019 * b, RED_D, { capA: false, seg: 8, ...nt });
    box(fx - 0.018, side * 0.026 * b - 0.014, lift, 0.04, 0.028, 0.022, BOOT, { bevel: 0, tex: 0 });
  }]);
  const body = () => {
    box(-0.035 * b, -0.045 * b, hip - 0.005, 0.07 * b, 0.09 * b, 0.115 * b, RED, { bevel: 0.6, tex: 0, ao: 0.1 });
    box(-0.036 * b, -0.046 * b, hip + 0.02, 0.072 * b, 0.092 * b, 0.014, KHAKI, { bevel: 0, tex: 0 }); // belt
    if (op.pack) box(-0.075 * b, -0.032 * b, hip + 0.03, 0.04 * b, 0.064 * b, 0.07 * b, op.pack, { bevel: 0.5, tex: 0 });
    const hz = hip + 0.115 * b + 0.032;
    sphere([0.004, 0, hz], 0.03 * b, SKIN, { tex: 0 });
    sphere([-0.004, 0, hz + 0.008], 0.034 * b, op.helm ?? RED_D, { dome: true, tex: 0 });
  };
  const arms = () => {
    const sz = hip + 0.1 * b;
    if (op.arms === 'pole') {
      tube([0, 0.05 * b, sz], [0.04, 0.05 * b, sz - 0.04], 0.014 * b, RED, { seg: 8, ...nt });
      return;
    }
    if (op.gun !== 'none') {
      const gz = sz - 0.02;
      tube([0.0, 0.05 * b, sz], [0.06, 0.02, gz], 0.014 * b, RED, { seg: 8, ...nt });
      tube([0.0, -0.05 * b, sz], [0.05, -0.01, gz - 0.01], 0.014 * b, RED, { seg: 8, ...nt });
      const len = op.gun === 'lmg' ? 0.2 : 0.16;
      tube([-0.03, 0.012, gz], [-0.03 + len, 0.012, gz + 0.005], op.gun === 'lmg' ? 0.013 : 0.009, DARK, { seg: 8, ...nt });
    }
  };
  // draw order by facing: far parts first
  parts3([...legs, [[0, 0, 0.18], body], [[0.04, 0, 0.2], arms]]);
}
function parts3(list: [V3, () => void][]) {
  if (R.pass === 'shadow') { list.forEach(([, f]) => f()); return; }
  list.map(([p, fn]) => ({ d: depthL(p[0], p[1], 0) + p[2] * 0.02, fn })).sort((a, b) => a.d - b.d).forEach((q) => q.fn());
}

function wheel(x: number, y: number, r: number, w: number) {
  tube([x, y - w / 2, r], [x, y + w / 2, r], r, M('#1f2022', { spec: 0.2, tex: 0 }), { capMat: M('#55595e', { tex: 0 }), seg: 14, rim: 0.3 });
}

export function unit(kind: UnitKind, ph: number) {
  switch (kind) {
    case 'rifleman': return soldier(ph, { pack: KHAKI });
    case 'medic': return soldier(ph, { helm: M('#e8e6e0', { tex: 0 }), pack: M('#eeece6', { spec: 0.2, tex: 0 }), gun: 'none' });
    case 'heavy': { const f = getFrame(); at(f.x, f.y, Math.atan2(f.s, f.c), f.k * 1.28, f.z); soldier(ph, { pack: DARK, helm: DARK, gun: 'lmg' }); setFrame(f); return; }
    case 'shield': {
      parts3([
        [[0, 0, 0.1], () => soldier(ph, { gun: 'none', pack: KHAKI })],
        [[0.08, 0, 0.12], () => {
          // riot shield: curved-looking slab, dark with a red rim
          box(0.075, -0.07, 0.03, 0.018, 0.14, 0.2, M('#3a3e44', { spec: 0.4, tex: 0 }), { bevel: 0.8, tex: 0 });
          box(0.093, -0.06, 0.16, 0.002, 0.12, 0.02, RED, { bevel: 0, tex: 0 });
        }],
      ]);
      return;
    }
    case 'bearer': {
      soldier(ph, { gun: 'none', arms: 'pole', pack: KHAKI });
      tube([0.04, 0.05, 0.02], [0.04, 0.05, 0.52], 0.007, M('#4a3a2a', { tex: 0 }), { seg: 8 });
      // plain swallow-tail pennant in team red with a white stripe
      plane([0.04, 0.05, 0.5], [-1, 0, 0], [0, 0, -1], (q) => {
        if (R.pass !== 'draw') return;
        const w = 0.2, h = 0.11, wv = Math.sin(ph * TAU) * 0.012;
        q.beginPath(); q.moveTo(0, 0); q.quadraticCurveTo(w * 0.5, -0.015 + wv, w, wv); q.lineTo(w * 0.8, h * 0.5); q.lineTo(w, h + wv); q.quadraticCurveTo(w * 0.5, h + 0.015 - wv, 0, h); q.closePath();
        const gr = q.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#d8301f'); gr.addColorStop(0.5, '#a8221a'); gr.addColorStop(1, '#e03a26');
        q.fillStyle = gr; q.fill();
        q.fillStyle = 'rgba(245,240,230,0.9)'; q.fillRect(0, h * 0.42, w * 0.82, h * 0.16);
      });
      return;
    }
    case 'scout': {
      // motorbike with a crouched rider
      contact(0, 0, 0, 0.16, 0.06, 0.45);
      const frame = () => {
        box(-0.09, -0.02, 0.06, 0.18, 0.04, 0.05, RED, { bevel: 0.6, tex: 0 });
        box(-0.02, -0.03, 0.09, 0.08, 0.06, 0.04, DARK, { bevel: 0.4, tex: 0 });
        tube([0.09, 0, 0.11], [0.12, 0, 0.06], 0.008, DARK, { seg: 6 });
        tube([0.08, -0.04, 0.13], [0.08, 0.04, 0.13], 0.006, DARK, { seg: 6 });
        // rider
        tube([-0.04, 0.025, 0.12], [0.03, 0.03, 0.08], 0.016, RED_D, { seg: 8 });
        tube([-0.04, -0.025, 0.12], [0.03, -0.03, 0.08], 0.016, RED_D, { seg: 8 });
        frustum([-0.04, 0, 0.13], [0.03, 0, 0.21], 0.035, 0.03, RED, { seg: 10, tex: 0 });
        tube([0.02, 0.03, 0.2], [0.08, 0.04, 0.13], 0.011, RED, { seg: 8 });
        tube([0.02, -0.03, 0.2], [0.08, -0.04, 0.13], 0.011, RED, { seg: 8 });
        sphere([0.045, 0, 0.235], 0.032, M('#1e1f22', { spec: 0.7, pw: 30 }), { tex: 0 });
      };
      parts3([
        [[0, -0.03, 0.05], () => { if (depthL(0, -1, 0) < 0) { wheel(-0.11, 0, 0.05, 0.03); wheel(0.12, 0, 0.05, 0.03); } }],
        [[0, 0, 0.1], frame],
        [[0, 0.03, 0.05], () => { if (depthL(0, -1, 0) >= 0) { wheel(-0.11, 0, 0.05, 0.03); wheel(0.12, 0, 0.05, 0.03); } }],
      ]);
      return;
    }
    case 'truck': {
      contact(0, 0, 0, 0.3, 0.16, 0.5);
      const L = 0.46, W = 0.22;
      const wl: [V3, () => void][] = [];
      for (const x of [-0.14, 0.13]) for (const sy of [-1, 1]) wl.push([[x, sy * W / 2, 0.06], () => wheel(x, sy * (W / 2 - 0.005), 0.055, 0.045)]);
      const far = wl.filter(([p]) => depthL(p[0], p[1], 0) < depthL(p[0], 0, 0)), near = wl.filter((w) => !far.includes(w));
      parts3(far);
      box(-L / 2, -W / 2 + 0.01, 0.05, L, W - 0.02, 0.04, DARK, { bevel: 0, tex: 0 });
      const body: [V3, () => void][] = [
        [[0.15, 0, 0.15], () => {
          box(0.08, -W / 2, 0.09, 0.15, W, 0.11, RED, { bevel: 0.7, tex: 0 }); // cab
          box(0.13, -W / 2 + 0.01, 0.2, 0.09, W - 0.02, 0.012, RED, { bevel: 0.5, tex: 0 });
          face([[0.231, -W / 2 + 0.02, 0.15], [0.231, W / 2 - 0.02, 0.15], [0.231, W / 2 - 0.02, 0.19], [0.231, -W / 2 + 0.02, 0.19]], M('#26323a', { spec: 0.8, pw: 30 }), { tex: 0 });
          for (const sy of [-1, 1]) face([[0.12, sy * W / 2 * 1.001, 0.15], [0.2, sy * W / 2 * 1.001, 0.15], [0.2, sy * W / 2 * 1.001, 0.19], [0.12, sy * W / 2 * 1.001, 0.19]], M('#26323a', { spec: 0.8, pw: 30 }), { tex: 0 });
          box(0.23, -W / 2 + 0.02, 0.07, 0.012, W - 0.04, 0.04, DARK, { bevel: 0, tex: 0 });
        }],
        [[-0.08, 0, 0.15], () => {
          box(-L / 2, -W / 2, 0.09, 0.3, W, 0.05, RED_D, { bevel: 0.5, tex: 0 }); // bed
          // canvas cover: half-cylinder along X
          const canv = M('#7a6a4c', { tex: 0 });
          tube([-L / 2 + 0.01, 0, 0.14], [0.06, 0, 0.14], W / 2 - 0.005, canv, { rim: 0.2, seg: 18, capMat: M('#6a5a40', { tex: 0 }) });
          box(-L / 2, -W / 2, 0.09, 0.3, W, 0.05, RED_D, { bevel: 0.5, tex: 0, noTop: true });
        }],
      ];
      parts3(body);
      parts3(near);
      return;
    }
  }
}

// ---------- the Tank (age boss) ----------
export function tank(aim: number, ph = 0, fire = false) {
  const red = M('#b8261c', { spec: 0.35, pw: 22, tex: 0.3 });
  const redD = M('#8e1c15', { spec: 0.25, tex: 0.3 });
  const redT = M('#d8342a', { spec: 0.45, pw: 26, tex: 0.3 });
  const trackM = M('#2b2c2e', { spec: 0.15, tex: 0.35 });
  const steel = M('#45484d', { spec: 0.4, tex: 0.2 });
  const L = 1.15, W = 0.68, tw = 0.17;
  contact(0, 0, 0, L * 0.62, W * 0.62, 0.6);
  const track = (sy: number) => {
    const yc = sy * (W / 2 - tw / 2);
    box(-L / 2 + 0.06, yc - tw / 2, 0.02, L - 0.12, tw, 0.13, trackM, { bevel: 0.3 });
    for (const x of [-L / 2 + 0.07, L / 2 - 0.07]) tube([x, yc - tw / 2, 0.075], [x, yc + tw / 2, 0.075], 0.07, trackM, { seg: 16, capMat: steel });
    // road wheels + track links on the outer face
    const yo = yc + sy * (tw / 2 + 0.002);
    if (R.pass === 'draw' && depthL(0, sy, 0) > 0) {
      for (let i = 0; i < 5; i++) {
        const x = -L / 2 + 0.2 + i * (L - 0.4) / 4;
        plane([x, yo, 0.07], [1, 0, 0], [0, 0, 1], (q) => {
          q.beginPath(); q.arc(0, 0, 0.055, 0, TAU);
          const gr = q.createRadialGradient(-0.015, 0.015, 0, 0, 0, 0.055); gr.addColorStop(0, '#6a6e74'); gr.addColorStop(0.7, '#3e4146'); gr.addColorStop(1, '#1c1d20');
          q.fillStyle = gr; q.fill(); q.beginPath(); q.arc(0, 0, 0.018, 0, TAU); q.fillStyle = '#25272a'; q.fill();
        });
      }
      const g = R.g; g.strokeStyle = 'rgba(8,8,10,0.4)'; g.lineWidth = Math.max(0.6, R.S / 170);
      for (let i = 0; i < 26; i++) { const x = -L / 2 + 0.06 + ((i + (ph * 3) % 1) * (L - 0.12)) / 26; const a = P(x, yo, 0.125), b = P(x, yo - sy * tw, 0.15); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
    }
  };
  const hull = () => {
    box(-L / 2 + 0.03, -W / 2 + tw - 0.01, 0.06, L - 0.2, W - 2 * tw + 0.02, 0.1, redD, { bevel: 0.4 });
    // upper hull: one prism-like body with sloped glacis and rear
    const yw = W / 2 + 0.01, zb = 0.15, zt = 0.27;
    const xr = -L / 2 + 0.02, xf = L / 2 - 0.02, xg = L / 2 - 0.22;
    const top: V3[] = [[xr + 0.06, -yw + 0.03, zt], [xg, -yw + 0.03, zt], [xg, yw - 0.03, zt], [xr + 0.06, yw - 0.03, zt]];
    for (const sy of [-1, 1]) face([[xr, sy * yw, zb], [xf, sy * yw, zb], [xg, sy * (yw - 0.03), zt], [xr + 0.06, sy * (yw - 0.03), zt]], red, { out: [0, sy, 0.3], ao: 0.18 });
    face([[xf, -yw, zb], [xf, yw, zb], [xg, yw - 0.03, zt], [xg, -yw + 0.03, zt]], red, { out: [1, 0, 0.6], tex: 0.3 });
    face([[xr, -yw, zb], [xr, yw, zb], [xr + 0.06, yw - 0.03, zt], [xr + 0.06, -yw + 0.03, zt]], redD, { out: [-1, 0, 0.3] });
    face(top, red, { grad: 0.18 });
    face([[xr, -yw, zb], [xf, -yw, zb], [xf, yw, zb], [xr, yw, zb]], redD, { out: [0, 0, -1] });
    // skirts: panel lines along the sides
    for (const sy of [-1, 1]) for (let k = 1; k < 6; k++) { const x = xr + (k * (xf - xr)) / 6; groove([[x, sy * yw, zb], [x - 0.01, sy * (yw - 0.03), zt]], 0.35, 0.7); }
    groove([[xg, -yw + 0.03, zt], [xg, yw - 0.03, zt]], 0.4);
    // engine grille, exhausts, stowage, lights
    for (let i = 0; i < 6; i++) { const x = xr + 0.1 + i * 0.03; face([[x, -0.16, zt + 0.001], [x + 0.016, -0.16, zt + 0.001], [x + 0.016, 0.16, zt + 0.001], [x, 0.16, zt + 0.001]], M('#4a100c'), { tex: 0 }); }
    box(xr + 0.06, yw - 0.13, zt, 0.16, 0.09, 0.05, M('#6c6650', { tex: 0.4 }), { bevel: 0.5 });
    box(xr + 0.06, -yw + 0.04, zt, 0.12, 0.08, 0.05, M('#6c6650', { tex: 0.4 }), { bevel: 0.5 });
    for (const sy of [-1, 1]) { const [lx, ly] = P(xf - 0.04, sy * 0.24, zb + 0.04); if (R.pass === 'draw') glow(lx, ly, R.S * 0.05, '#fff6d0', 0.7); }
  };
  const turret = () => {
    const f = getFrame(); at(f.x, f.y, aim, f.k, f.z);
    contact(0.0, 0, 0.27, 0.4, 0.34, 0.7);
    const lo = 0.27, hi = 0.43;
    const base: [number, number][] = [[0.27, -0.12], [0.27, 0.12], [0.08, 0.24], [-0.28, 0.22], [-0.34, 0.14], [-0.34, -0.14], [-0.28, -0.22], [0.08, -0.24]];
    const top: [number, number][] = base.map(([x, y]) => [x * 0.85 - 0.02, y * 0.8]);
    const n = base.length;
    const sides: { pts: V3[]; c: V3 }[] = [];
    for (let i = 0; i < n; i++) {
      const a = base[i], b = base[(i + 1) % n], ta = top[i], tb = top[(i + 1) % n];
      sides.push({ pts: [[a[0], a[1], lo], [b[0], b[1], lo], [tb[0], tb[1], hi], [ta[0], ta[1], hi]], c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, -0.3] });
    }
    if (R.pass === 'shadow') { face(sides.flatMap((q) => q.pts), red); }
    else for (const sd of sides) face(sd.pts, redT, { out: sd.c, ao: 0.25, tex: 0.3 });
    face(top.map(([x, y]) => [x, y, hi] as V3), redT, { grad: 0.2, tex: 0.3 });
    for (let i = 0; i < n; i++) { const a = top[i], b = top[(i + 1) % n]; edgeLine([a[0], a[1], hi], [b[0], b[1], hi], '#fff0e0', 0.35, 1); }
    groove([[-0.05, -0.19, hi], [-0.05, 0.19, hi]], 0.35);
    // mantlet + gun with fume extractor
    box(0.2, -0.08, 0.3, 0.1, 0.16, 0.11, redD, { bevel: 0.6 });
    const gm = M('#33363a', { spec: 0.55, pw: 30, tex: 0.15 });
    tube([0.28, 0, 0.355], [0.95, 0, 0.365], 0.026, gm, { aoA: 0.35 });
    tube([0.58, 0, 0.36], [0.7, 0, 0.362], 0.04, gm);
    tube([0.93, 0, 0.365], [0.99, 0, 0.366], 0.034, gm);
    // commander cupola with hatch and MG, smoke dischargers, antenna
    cyl(-0.12, 0.09, hi, 0.075, 0.05, redD, { rim: 0.2 });
    cyl(-0.13, 0.09, hi + 0.05, 0.06, 0.012, steel);
    tube([-0.08, 0.13, hi + 0.08], [0.06, 0.14, hi + 0.085], 0.008, gm);
    for (const sy of [-1, 1]) for (let k = 0; k < 3; k++) tube([0.06, sy * (0.18 + k * 0.016), hi - 0.04], [0.12, sy * (0.19 + k * 0.016), hi - 0.0], 0.009, steel, { seg: 8 });
    box(-0.32, -0.15, hi - 0.06, 0.06, 0.3, 0.05, M('#6c6650', { tex: 0.4 }), { bevel: 0.5 });
    tube([-0.26, -0.15, hi], [-0.3, -0.16, hi + 0.42], 0.004, gm, { seg: 6 });
    if (fire && R.pass === 'draw') { const [x, y] = P(1.02, 0, 0.366); glow(x, y, R.S * 0.2, '#ffcf70', 0.9); }
    setFrame(f);
  };
  const tracks: [V3, () => void][] = [[[0, -W / 2, 0.07], () => track(-1)], [[0, W / 2, 0.07], () => track(1)]];
  tracks.sort((a, b) => depthL(...a[0]) - depthL(...b[0]));
  if (R.pass === 'shadow') { track(-1); track(1); hull(); turret(); return; }
  tracks[0][1](); hull(); tracks[1][1](); turret();
}

export function healthBar(x: number, y: number, w: number, frac: number, label?: string) {
  const g = R.g;
  const h = Math.max(4, R.S * 0.07);
  g.save();
  g.fillStyle = 'rgba(10,12,14,0.75)'; g.beginPath(); g.roundRect(x - w / 2 - 2, y - 2, w + 4, h + 4, 3); g.fill();
  const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#ff6a50'); gr.addColorStop(1, '#b01c14');
  g.fillStyle = gr; g.fillRect(x - w / 2, y, w * frac, h);
  g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x - w / 2, y, w * frac, h * 0.4);
  if (label) {
    g.font = `700 ${Math.round(R.S * 0.18)}px system-ui, sans-serif`; g.textAlign = 'center';
    g.lineWidth = 3; g.strokeStyle = 'rgba(10,12,14,0.8)'; g.strokeText(label, x, y - 4); g.fillStyle = '#ffe8e0'; g.fillText(label, x, y - 4);
  }
  g.restore();
  void rgba; void cyl;
}
