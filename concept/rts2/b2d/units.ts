// The red swarm: tiny soldiers and vehicles built from the same primitives, any facing, simple walk.
import { R, at, box, tube, cyl, sphere, frustum, face, contact, M, getFrame, setFrame, P, plane, depthL, TAU, rgba, type V3, type Mat } from './engine';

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
  const red = M('#c42a20', { spec: 0.3, pw: 22, tex: 0.18 });
  const redD = M('#8c1c16', { spec: 0.2, tex: 0.18 });
  const steel = M('#3b3e42', { spec: 0.35, tex: 0.15 });
  const L = 1.15, W = 0.66, tw = 0.16;
  contact(0, 0, 0, L * 0.62, W * 0.6, 0.55);
  // tracks (two long boxes with road wheels on the visible side)
  const track = (sy: number) => {
    const y0 = sy > 0 ? W / 2 - tw : -W / 2;
    box(-L / 2, y0, 0.0, L, tw, 0.14, M('#2a2b2d', { spec: 0.15, tex: 0.3 }), { bevel: 0.4 });
    // track links on the outer face
    const yo = sy > 0 ? W / 2 + 0.001 : -W / 2 - 0.001;
    if (R.pass === 'draw' && depthL(0, sy, 0) > 0) {
      for (let i = 0; i < 6; i++) { const x = -L / 2 + 0.11 + i * (L - 0.22) / 5; tube([x, yo, 0.065], [x, yo + sy * 0.012, 0.065], 0.05, M('#4a4d52', { spec: 0.4, tex: 0.1 }), { seg: 14 }); }
      for (let i = 0; i < 22; i++) { const x = -L / 2 + (i + ((ph * 4) % 1)) * L / 22; const a = P(x, yo, 0.0), b = P(x, yo, 0.14); const g = R.g; g.strokeStyle = 'rgba(10,10,12,0.35)'; g.lineWidth = R.S / 160; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
    }
  };
  const hull = () => {
    // hull: low box with sloped glacis (wedge) and fenders
    box(-L / 2 + 0.04, -W / 2 + 0.02, 0.1, L - 0.2, W - 0.04, 0.14, red, { bevel: 0.7 });
    face([[L / 2 - 0.16, -W / 2 + 0.02, 0.24], [L / 2 - 0.16, W / 2 - 0.02, 0.24], [L / 2 - 0.01, W / 2 - 0.02, 0.13], [L / 2 - 0.01, -W / 2 + 0.02, 0.13]], red, { tex: 0.18 });
    face([[L / 2 - 0.01, -W / 2 + 0.02, 0.13], [L / 2 - 0.01, W / 2 - 0.02, 0.13], [L / 2 - 0.05, W / 2 - 0.02, 0.08], [L / 2 - 0.05, -W / 2 + 0.02, 0.08]], redD, { tex: 0.18 });
    for (const sy of [-1, 1]) face([[L / 2 - 0.16, sy * (W / 2 - 0.02), 0.24], [L / 2 - 0.01, sy * (W / 2 - 0.02), 0.13], [L / 2 - 0.05, sy * (W / 2 - 0.02), 0.08], [L / 2 - 0.16, sy * (W / 2 - 0.02), 0.1]], redD, { tex: 0.18, out: [0, sy, 0] });
    for (const sy of [-1, 1]) box(-L / 2, sy > 0 ? W / 2 - tw - 0.01 : -W / 2 - 0.01, 0.14, L - 0.02, tw + 0.02, 0.02, redD, { bevel: 0.6 });
    // engine deck grille and stowage boxes
    for (let i = 0; i < 5; i++) { const x = -L / 2 + 0.08 + i * 0.035; face([[x, -0.14, 0.241], [x + 0.018, -0.14, 0.241], [x + 0.018, 0.14, 0.241], [x, 0.14, 0.241]], M('#5a1410'), { tex: 0 }); }
    box(-L / 2 + 0.02, -W / 2 + 0.04, 0.24, 0.12, 0.1, 0.05, M('#6a6448', { tex: 0.3 }), { bevel: 0.5 });
  };
  const turret = () => {
    const f = getFrame(); at(f.x, f.y, aim, f.k, f.z);
    contact(0.02, 0, 0.24, 0.3, 0.26, 0.4);
    // angular turret: hexagonal prism with a chamfered top
    const poly: [number, number][] = [[0.24, -0.1], [0.24, 0.1], [0.06, 0.22], [-0.22, 0.2], [-0.22, -0.2], [0.06, -0.22]];
    const lo = 0.24, hi = 0.38;
    // sides
    const top: [number, number][] = poly.map(([x, y]) => [x * 0.86 - 0.01, y * 0.82]);
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], ta = top[i], tb = top[(i + 1) % poly.length];
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      face([[a[0], a[1], lo], [b[0], b[1], lo], [tb[0], tb[1], hi], [ta[0], ta[1], hi]], red, { out: [mx, my, -0.4], ao: 0.1, tex: 0.18 });
    }
    face(top.map(([x, y]) => [x, y, hi] as V3), red, { grad: 0.1, tex: 0.18 });
    // hatch, sight, gun
    cyl(-0.06, 0.07, hi, 0.06, 0.03, redD);
    box(0.02, -0.15, hi, 0.07, 0.06, 0.04, steel, { bevel: 0.5 });
    tube([0.2, 0, 0.31], [0.32, 0, 0.31], 0.045, redD, {});
    tube([0.3, 0, 0.31], [0.86, 0, 0.32], 0.028, M('#3a3c40', { spec: 0.5, tex: 0.1 }), { aoA: 0.3 });
    tube([0.56, 0, 0.315], [0.66, 0, 0.317], 0.04, M('#3a3c40', { spec: 0.5, tex: 0.1 }));
    if (fire && R.pass === 'draw') { const [x, y] = P(0.9, 0, 0.32); const gr = R.g; void gr; }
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
