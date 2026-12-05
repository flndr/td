// Boulders, trees and bushes through the same projection.
import { R, P, Pg, Wl, Nl, M, face, frustum, sphere, contact, rng, shadeW, css, norm3, visibleW, depthL, TAU, CAM, SHX, SHY, scrW, hull2, type V3 } from './engine';

// Low-poly boulder: noisy rings of vertices, flat-shaded facets (the facets read as rock planes).
export function boulder(seed: number, size: number, col = '#8d877c', squash = 0.62) {
  col = mixHex(col, '#8a7a62', 0.35);
  const r = rng(seed);
  const n = 7 + Math.floor(r() * 3);
  const rings: V3[][] = [];
  const zs = [0, 0.42, 0.82, 1];
  const rs = [1, 0.96, 0.66, 0.28];
  const rot = r() * TAU;
  const ex = 0.8 + r() * 0.5; // elongation
  for (let k = 0; k < zs.length; k++) {
    const ring: V3[] = [];
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * TAU + (r() - 0.5) * 0.4;
      const rr = size * rs[k] * (0.78 + r() * 0.4);
      ring.push([Math.cos(a) * rr * ex, Math.sin(a) * rr, size * squash * zs[k] * (0.85 + r() * 0.3) * (k ? 1 : 0)]);
    }
    rings.push(ring);
  }
  const all = rings.flat();
  if (R.pass === 'shadow') { face(all.slice(0, n), M(col)); const h = hull2(all.map((q) => Pg(q[0], q[1], q[2]))); const gs = R.gs!; gs.beginPath(); h.forEach(([x, y], i) => (i ? gs.lineTo(x, y) : gs.moveTo(x, y))); gs.closePath(); gs.fillStyle = '#000'; gs.fill(); return; }
  contact(0, 0, 0, size * 1.25 * ex, size * 1.2, 0.45);
  const mat = M(col, { tex: 0.45 });
  const faces: { pts: V3[]; d: number }[] = [];
  for (let k = 0; k < zs.length - 1; k++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const q: V3[] = [rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]];
    faces.push({ pts: q, d: depthL((q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2, (q[0][2] + q[2][2]) / 2) });
  }
  faces.sort((a, b) => a.d - b.d);
  for (const f of faces) {
    // split quads into triangles so non-planar facets shade correctly
    const cx = (f.pts[0][0] + f.pts[2][0]) / 2, cy = (f.pts[0][1] + f.pts[2][1]) / 2, cz = (f.pts[0][2] + f.pts[2][2]) / 2 - size * squash * 0.3;
    face([f.pts[0], f.pts[1], f.pts[2]], mat, { ao: 0.12, out: [cx, cy, cz] });
    face([f.pts[0], f.pts[2], f.pts[3]], mat, { ao: 0.12, out: [cx, cy, cz] });
  }
  face(rings[3].slice().reverse(), M(col, { tex: 0.45 }), {});
  // lichen / grass at the foot
  const g = R.g;
  for (let i = 0; i < 6; i++) {
    const a = r() * Math.PI + 0.1; const [x, y] = P(Math.cos(a) * size * ex, Math.sin(a) * size, 0.01);
    g.fillStyle = `rgba(${70 + r() * 30},${96 + r() * 20},${44},0.7)`;
    g.beginPath(); g.ellipse(x, y, 1.6 * R.S / 78 * (1 + r()), 1 * R.S / 78, 0, 0, TAU); g.fill();
  }
}

// Broadleaf tree: trunk + clustered foliage balls with leaf stipple.
export function tree(seed: number, sc = 1) {
  const r = rng(seed);
  const h = (0.55 + r() * 0.2) * sc;
  const bark = M('#5a4434', { tex: 0.3 });
  const leaf = ['#3c6629', '#45702c', '#365e26', '#4a6e2a'][Math.floor(r() * 4)];
  const balls: [V3, number][] = [];
  const nb = 6 + Math.floor(r() * 3);
  for (let i = 0; i < nb; i++) {
    const a = r() * TAU, d = r() * 0.2 * sc;
    balls.push([[Math.cos(a) * d, Math.sin(a) * d, h + (r() - 0.3) * 0.18 * sc], (0.17 + r() * 0.08) * sc]);
  }
  balls.push([[0, 0, h + 0.1 * sc], 0.22 * sc]);
  if (R.pass === 'shadow') { frustum([0, 0, 0], [0, 0, h], 0.05 * sc, 0.03 * sc, bark); for (const [c, rr] of balls) sphere(c, rr, M(leaf)); return; }
  contact(0, 0, 0, 0.14 * sc, 0.12 * sc, 0.5);
  frustum([0, 0, 0], [0, 0, h], 0.05 * sc, 0.03 * sc, bark, { rim: 0.3 });
  balls.sort((a, b) => depthL(...a[0]) + a[0][2] * 0.3 - depthL(...b[0]) - b[0][2] * 0.3);
  const g = R.g;
  for (const [c, rr] of balls) {
    sphere(c, rr, M(leaf, { tex: 0.35 }));
    // leaf stipple: small lit and dark dabs, clipped to the ball
    const [cx, cy] = P(...c); const Rp = rr * R.S;
    g.save(); g.beginPath(); g.arc(cx, cy, Rp, 0, TAU); g.clip();
    const nd = Math.round(Rp * Rp * 0.22);
    for (let i = 0; i < nd; i++) {
      const a = r() * TAU, d = Math.sqrt(r()) * Rp;
      const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
      // brightness by direction towards the sun on screen (upper left)
      const lit = (-(x - cx) * 0.6 - (y - cy) * 0.8) / Rp;
      const c2 = shadeW(M(leaf), norm3([-(x - cx) / Rp * 0.2 + (lit > 0 ? -0.5 : 0.4), (y - cy) / Rp * 0.3 + (lit > 0 ? -0.5 : 0.4), 0.7]), lit > 0.1 ? 1.08 + r() * 0.12 : 0.72 + r() * 0.12);
      g.fillStyle = css(c2, 0.75);
      const s = (0.9 + r() * 1.4) * R.S / 78;
      g.beginPath(); g.ellipse(x, y, s * 1.2, s, r() * 3, 0, TAU); g.fill();
    }
    g.restore();
  }
  void Wl; void Nl; void visibleW; void CAM; void SHX; void SHY; void scrW;
}

// Conifer: stacked jagged skirts of flat-shaded triangles (reads as needle clumps).
export function pine(seed: number, sc = 1) {
  const r = rng(seed);
  const h = (0.85 + r() * 0.3) * sc;
  const col = ['#2f5a32', '#355e36', '#2b5230'][Math.floor(r() * 3)];
  const bark = M('#4a3a2c');
  if (R.pass === 'draw') contact(0, 0, 0, 0.18 * sc, 0.16 * sc, 0.5);
  frustum([0, 0, 0], [0, 0, 0.2 * sc], 0.04 * sc, 0.03 * sc, bark);
  const tiers = 4;
  for (let t = 0; t < tiers; t++) {
    const z0 = 0.12 * sc + (t / tiers) * h * 0.72, z1 = z0 + h * 0.36;
    const rr = (0.27 - t * 0.05) * sc * (0.9 + r() * 0.2);
    const n = 14, rot = r() * TAU;
    const ring: V3[] = [];
    for (let i = 0; i < n; i++) { const a = rot + (i / n) * TAU; const k = i % 2 ? 0.72 : 1; ring.push([Math.cos(a) * rr * k, Math.sin(a) * rr * k, z0 + (i % 2 ? 0.03 * sc : -0.01 * sc)]); }
    const apex: V3 = [0, 0, z1];
    if (R.pass === 'shadow') { face(ring.concat([apex]), M(col)); const hh = hull2(ring.concat([apex]).map((q) => Pg(...q))); const gs = R.gs!; gs.beginPath(); hh.forEach(([x, y], k) => (k ? gs.lineTo(x, y) : gs.moveTo(x, y))); gs.closePath(); gs.fillStyle = '#000'; gs.fill(); continue; }
    const tris = ring.map((p, i) => { const q = ring[(i + 1) % n]; return { pts: [p, q, apex] as V3[], d: depthL((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, z0) }; }).sort((a, b) => a.d - b.d);
    for (const tr of tris) face(tr.pts, M(col, { tex: 0.3 }), { out: [(tr.pts[0][0] + tr.pts[1][0]) / 2, (tr.pts[0][1] + tr.pts[1][1]) / 2, 0.15], tex: 0.3 });
  }
}

export function bush(seed: number, sc = 1) {
  const r = rng(seed);
  const leaf = M(['#40682c', '#4a7030'][Math.floor(r() * 2)], { tex: 0.4 });
  if (R.pass === 'draw') contact(0, 0, 0, 0.16 * sc, 0.12 * sc, 0.4);
  const n = 3 + Math.floor(r() * 3);
  const bs: [V3, number][] = [];
  for (let i = 0; i < n; i++) { const a = r() * TAU, d = r() * 0.08 * sc; bs.push([[Math.cos(a) * d, Math.sin(a) * d, 0.06 * sc], (0.07 + r() * 0.05) * sc]); }
  bs.sort((a, b) => depthL(...a[0]) - depthL(...b[0]));
  for (const [c, rr] of bs) sphere(c, rr, leaf, { dome: false });
}

function mixHex(a: string, b: string, t: number) {
  const A = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16)), B = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
