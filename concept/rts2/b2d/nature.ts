// Boulders, trees and bushes through the same projection.
import { R, P, Pg, Wl, Nl, M, face, frustum, sphere, contact, rng, shadeW, css, norm3, visibleW, depthL, TAU, CAM, SHX, SHY, scrW, hull2, type V3 } from './engine';

// Low-poly boulder: noisy rings of vertices, flat-shaded facets (the facets read as rock planes).
export function boulder(seed: number, size: number, col = '#8d877c', squash = 0.62) {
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

// Conifer: stacked cones.
export function pine(seed: number, sc = 1) {
  const r = rng(seed);
  const h = (0.85 + r() * 0.3) * sc;
  const needle = M(['#2f5a32', '#355e36', '#2b5230'][Math.floor(r() * 3)], { tex: 0.4 });
  const bark = M('#4a3a2c');
  if (R.pass === 'draw') contact(0, 0, 0, 0.18 * sc, 0.16 * sc, 0.5);
  frustum([0, 0, 0], [0, 0, 0.2 * sc], 0.04 * sc, 0.03 * sc, bark);
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const z0 = 0.12 * sc + (i / tiers) * h * 0.75, z1 = z0 + h * 0.38;
    const rr = (0.26 - i * 0.05) * sc * (0.9 + r() * 0.2);
    frustum([0, 0, z0], [0, 0, z1], rr, 0.01, needle, { rim: 0.25, seg: 9 });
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
