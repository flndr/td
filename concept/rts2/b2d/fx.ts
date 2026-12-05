// Frozen attacks: ground decals (drawn under objects) and air effects (drawn over them).
import { R, at, P, glow, rgba, rng, TAU, SHS, CAM } from './engine';

// screen point of a world ground position (tiles) at height z
export function SP(x: number, y: number, z = 0): [number, number] { at(x, y); return P(0, 0, z); }

export function scorch(x: number, y: number, r: number) {
  const g = R.g; const [cx, cy] = SP(x, y); const Rr = r * R.S;
  const gr = g.createRadialGradient(cx, cy, 0, cx, cy, Rr);
  gr.addColorStop(0, 'rgba(20,16,12,0.7)'); gr.addColorStop(0.5, 'rgba(30,24,18,0.45)'); gr.addColorStop(1, 'rgba(30,24,18,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, Rr, 0, TAU); g.fill();
}

export function frostPatch(x: number, y: number, r: number, seed = 3) {
  const g = R.g; const [cx, cy] = SP(x, y); const Rr = r * R.S; const rn = rng(seed);
  g.save();
  const gr = g.createRadialGradient(cx, cy, 0, cx, cy, Rr);
  gr.addColorStop(0, 'rgba(236,248,255,0.75)'); gr.addColorStop(0.55, 'rgba(200,232,250,0.5)'); gr.addColorStop(1, 'rgba(180,220,245,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, Rr, 0, TAU); g.fill();
  // crystalline streaks
  g.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const a = rn() * TAU, d = Math.sqrt(rn()) * Rr * 0.95, len = (0.04 + rn() * 0.08) * R.S;
    const x0 = cx + Math.cos(a) * d, y0 = cy + Math.sin(a) * d, b = a + (rn() - 0.5) * 1.2;
    g.strokeStyle = `rgba(255,255,255,${0.35 + rn() * 0.45})`; g.lineWidth = R.S / 110;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + Math.cos(b) * len, y0 + Math.sin(b) * len); g.stroke();
  }
  g.restore();
}
// ice shards standing up (drawn over units)
export function frostShards(x: number, y: number, r: number, seed = 4) {
  const g = R.g; const rn = rng(seed);
  for (let i = 0; i < 9; i++) {
    const a = rn() * TAU, d = Math.sqrt(rn()) * r * 0.85;
    const [bx, by] = SP(x + Math.cos(a) * d, y + Math.sin(a) * d);
    const h = (0.06 + rn() * 0.07) * R.S, w = (0.015 + rn() * 0.015) * R.S, lean = (rn() - 0.5) * w * 2;
    g.beginPath(); g.moveTo(bx - w, by); g.lineTo(bx + lean, by - h); g.lineTo(bx + w, by); g.closePath();
    const gr = g.createLinearGradient(bx - w, 0, bx + w, 0); gr.addColorStop(0, 'rgba(250,254,255,0.9)'); gr.addColorStop(1, 'rgba(150,200,230,0.8)');
    g.fillStyle = gr; g.fill();
  }
  // cold mist
  for (let i = 0; i < 6; i++) { const a = rn() * TAU, d = rn() * r; const [mx, my] = SP(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.08); puff(mx, my, R.S * (0.12 + rn() * 0.08), 0.22, '#e8f6ff'); }
}

export function poisonPool(x: number, y: number, r: number, seed = 5) {
  const g = R.g; const rn = rng(seed); const [cx, cy] = SP(x, y); const Rr = r * R.S;
  g.save();
  g.beginPath();
  const n = 14;
  for (let i = 0; i <= n; i++) { const a = (i / n) * TAU, rr = Rr * (0.75 + rn() * 0.3); const px = cx + Math.cos(a) * rr * 1.15, py = cy + Math.sin(a) * rr * 0.85; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
  g.closePath();
  const gr = g.createRadialGradient(cx - Rr * 0.2, cy - Rr * 0.2, 0, cx, cy, Rr * 1.1);
  gr.addColorStop(0, 'rgba(200,255,120,0.85)'); gr.addColorStop(0.5, 'rgba(120,210,40,0.75)'); gr.addColorStop(1, 'rgba(60,130,20,0.55)');
  g.fillStyle = gr; g.fill();
  g.strokeStyle = 'rgba(40,80,10,0.5)'; g.lineWidth = R.S / 60; g.stroke();
  for (let i = 0; i < 9; i++) { const a = rn() * TAU, d = rn() * Rr * 0.7; const bx = cx + Math.cos(a) * d, by = cy + Math.sin(a) * d * 0.8; const br = (0.012 + rn() * 0.02) * R.S; g.beginPath(); g.arc(bx, by, br, 0, TAU); g.strokeStyle = 'rgba(230,255,180,0.8)'; g.lineWidth = R.S / 120; g.stroke(); g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.arc(bx - br * 0.3, by - br * 0.3, br * 0.3, 0, TAU); g.fill(); }
  g.restore();
}
export function poisonHaze(x: number, y: number, r: number, seed = 6) {
  const rn = rng(seed);
  for (let i = 0; i < 7; i++) { const a = rn() * TAU, d = rn() * r; const [mx, my] = SP(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.1 + rn() * 0.1); puff(mx, my, R.S * (0.1 + rn() * 0.08), 0.22, '#b8ff6a'); }
}

export function puff(x: number, y: number, r: number, a: number, col = '#d8dcdc') {
  const g = R.g;
  const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
  gr.addColorStop(0, rgba(col, a)); gr.addColorStop(0.6, rgba(col, a * 0.75)); gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
}

export function tracer(a: [number, number, number], b: [number, number, number], n = 3, seed = 1) {
  const g = R.g; const rn = rng(seed);
  const A = SP(a[0], a[1], a[2]), B = SP(b[0], b[1], b[2]);
  for (let i = 0; i < n; i++) {
    const t0 = 0.1 + rn() * 0.7, t1 = t0 + 0.12;
    const x0 = A[0] + (B[0] - A[0]) * t0, y0 = A[1] + (B[1] - A[1]) * t0, x1 = A[0] + (B[0] - A[0]) * t1, y1 = A[1] + (B[1] - A[1]) * t1;
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    g.strokeStyle = 'rgba(255,190,80,0.45)'; g.lineWidth = R.S / 26; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    g.strokeStyle = 'rgba(255,250,220,0.95)'; g.lineWidth = R.S / 70; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    g.restore();
  }
  // impact sparks
  glow(B[0], B[1], R.S * 0.1, '#ffd27a', 0.8);
}

export function shell(a: [number, number], b: [number, number], t: number, apex: number) {
  // ballistic shell between ground points a and b, at fraction t; shadow straight below on the ground
  const g = R.g;
  const pos = (tt: number) => [a[0] + (b[0] - a[0]) * tt, a[1] + (b[1] - a[1]) * tt, 4 * apex * tt * (1 - tt)] as [number, number, number];
  const p = pos(t);
  // ground shadow
  const [gx, gy] = SP(p[0], p[1], 0);
  const sx = gx + p[2] * SHS.x * R.S, sy = gy + p[2] * SHS.y * R.S;
  g.fillStyle = 'rgba(16,24,30,0.4)'; g.beginPath(); g.ellipse(sx, sy, R.S * 0.07, R.S * 0.04, 0, 0, TAU); g.fill();
  // smoke trail
  for (let k = 1; k <= 7; k++) { const q = pos(Math.max(0, t - k * 0.035)); const [qx, qy] = SP(q[0], q[1], q[2]); puff(qx, qy, R.S * (0.03 + k * 0.008), 0.3 - k * 0.03, '#e0e0dc'); }
  const [x, y] = SP(p[0], p[1], p[2]);
  const q = pos(t + 0.02); const [x2, y2] = SP(q[0], q[1], q[2]);
  const ang = Math.atan2(y2 - y, x2 - x);
  g.save(); g.translate(x, y); g.rotate(ang);
  const gr = g.createLinearGradient(0, -R.S * 0.025, 0, R.S * 0.025); gr.addColorStop(0, '#9aa0a4'); gr.addColorStop(0.4, '#5a6066'); gr.addColorStop(1, '#2a2e32');
  g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, R.S * 0.08, R.S * 0.034, 0, 0, TAU); g.fill();
  g.restore();
  glow(x, y, R.S * 0.08, '#ffb060', 0.5);
}

export function explosion(x: number, y: number, r: number, seed = 2) {
  const g = R.g; const rn = rng(seed);
  const [cx, cy] = SP(x, y, 0.1);
  // dark smoke behind, fireball, bright core, debris
  for (let i = 0; i < 7; i++) { const a = rn() * TAU, d = rn() * r * 0.6; puff(cx + Math.cos(a) * d * R.S, cy - r * R.S * (0.3 + rn() * 0.4) + Math.sin(a) * d * R.S * 0.5, R.S * r * (0.35 + rn() * 0.25), 0.55, '#4a4440'); }
  for (let i = 0; i < 9; i++) {
    const a = rn() * TAU, d = rn() * r * 0.5;
    const fx = cx + Math.cos(a) * d * R.S, fy = cy - r * R.S * 0.25 + Math.sin(a) * d * R.S * 0.6, fr = R.S * r * (0.25 + rn() * 0.25);
    const gr = g.createRadialGradient(fx - fr * 0.2, fy - fr * 0.3, 0, fx, fy, fr);
    gr.addColorStop(0, 'rgba(255,250,210,0.95)'); gr.addColorStop(0.35, 'rgba(255,190,70,0.9)'); gr.addColorStop(0.75, 'rgba(230,90,30,0.75)'); gr.addColorStop(1, 'rgba(150,40,20,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(fx, fy, fr, 0, TAU); g.fill();
  }
  glow(cx, cy - r * R.S * 0.2, R.S * r * 1.6, '#ffaa40', 0.6);
  g.fillStyle = '#2a2420';
  for (let i = 0; i < 12; i++) { const a = rn() * TAU, d = R.S * r * (0.6 + rn() * 0.7); g.fillRect(cx + Math.cos(a) * d, cy - r * R.S * 0.3 + Math.sin(a) * d * 0.7, R.S / 60 + rn() * 2, R.S / 60 + rn() * 2); }
}

export function arc(pts: [number, number, number][], seed = 7) {
  const g = R.g; const rn = rng(seed);
  const sp = pts.map((p) => SP(p[0], p[1], p[2]));
  g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
  for (let s = 0; s < sp.length - 1; s++) {
    const A = sp[s], B = sp[s + 1];
    const path: [number, number][] = [A];
    const n = 7;
    for (let i = 1; i < n; i++) { const t = i / n; path.push([A[0] + (B[0] - A[0]) * t + (rn() - 0.5) * R.S * 0.12, A[1] + (B[1] - A[1]) * t + (rn() - 0.5) * R.S * 0.12]); }
    path.push(B);
    for (const [w, c, al] of [[R.S / 14, '#9a6cff', 0.3], [R.S / 36, '#c8a8ff', 0.7], [R.S / 90, '#ffffff', 1]] as [number, string, number][]) {
      g.strokeStyle = rgba(c, al); g.lineWidth = w; g.beginPath(); path.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke();
    }
    glow(B[0], B[1], R.S * 0.16, '#b38cff', 0.8);
  }
  g.restore();
}

export function damage(x: number, y: number, z: number, txt: string, col = '#ffffff', size = 0.24) {
  const g = R.g; const [sx, sy] = SP(x, y, z);
  g.save(); g.font = `800 ${Math.round(R.S * size)}px system-ui, sans-serif`; g.textAlign = 'center';
  g.lineJoin = 'round'; g.lineWidth = R.S / 20; g.strokeStyle = 'rgba(16,14,12,0.85)'; g.strokeText(txt, sx, sy);
  g.fillStyle = col; g.fillText(txt, sx, sy); g.restore();
}
export function sniperTrail(a: [number, number, number], b: [number, number, number]) {
  const g = R.g; const A = SP(...a), B = SP(...b);
  g.save(); g.globalCompositeOperation = 'lighter';
  const gr = g.createLinearGradient(A[0], A[1], B[0], B[1]); gr.addColorStop(0, 'rgba(61,255,200,0)'); gr.addColorStop(1, 'rgba(200,255,240,0.9)');
  g.strokeStyle = gr; g.lineWidth = R.S / 45; g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke(); g.restore();
  glow(B[0], B[1], R.S * 0.12, '#3dffc8', 0.8);
  void CAM;
}
