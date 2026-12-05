// Top-down ground painter (2D, per pixel): temperate grass, earth patches, asphalt country road with
// soft shoulders, a stream with muddy banks, worn aprons under towers.
const P = new Uint8Array(512);
(() => { const p = []; for (let i = 0; i < 256; i++) p.push(i); let s = 1234567; for (let i = 255; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) P[i] = p[i & 255]; })();
function h2(x, y) { return P[(P[x & 255] + y) & 255] / 255; }
function sm(t) { return t * t * (3 - 2 * t); }
export function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const a = h2(xi, yi), b = h2(xi + 1, yi), c = h2(xi, yi + 1), d = h2(xi + 1, yi + 1);
  const u = sm(xf), v = sm(yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct = 4) {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f + i * 17.3, y * f - i * 9.1); n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}
function hashPx(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
function hex(c) { return [(c >> 16) & 255, (c >> 8) & 255, c & 255]; }

// Distance field from a sampled polyline: for every pixel within reach, distance (tiles), nearest sample
// index and signed lateral offset.
function stampLine(W, H, ppt, ox, oy, xs, ys, reach) {
  const dist = new Float32Array(W * H).fill(99);
  const idx = new Int32Array(W * H).fill(-1);
  const lat = new Float32Array(W * H);
  const n = xs.length;
  const r = Math.ceil(reach * ppt);
  for (let i = 0; i < n; i++) {
    const cx = (xs[i] - ox) * ppt, cy = (ys[i] - oy) * ppt;
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r));
    if (x0 > x1 || y0 > y1) continue;
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    let tx = xs[b] - xs[a], ty = ys[b] - ys[a]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    for (let y = y0; y <= y1; y++) {
      const dy = (y + 0.5 - cy) / ppt;
      for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5 - cx) / ppt;
        const d = Math.hypot(dx, dy);
        const k = y * W + x;
        if (d < dist[k]) { dist[k] = d; idx[k] = i; lat[k] = tx * dy - ty * dx; }
      }
    }
  }
  return { dist, idx, lat };
}

export function catmull(pts, perSeg = 30) {
  const xs = [], ys = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < perSeg; k++) {
      const t = k / perSeg, t2 = t * t, t3 = t2 * t;
      for (let c = 0; c < 2; c++) {
        const v = 0.5 * ((2 * p1[c]) + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3);
        (c ? ys : xs).push(v);
      }
    }
  }
  xs.push(pts[pts.length - 1][0]); ys.push(pts[pts.length - 1][1]);
  // resample uniformly (0.02 tile)
  const ox = [xs[0]], oy = [ys[0]]; let acc = 0;
  for (let i = 1; i < xs.length; i++) {
    let x0 = xs[i - 1], y0 = ys[i - 1]; const x1 = xs[i], y1 = ys[i];
    let seg = Math.hypot(x1 - x0, y1 - y0);
    while (acc + seg >= 0.02) { const f = (0.02 - acc) / seg; x0 += (x1 - x0) * f; y0 += (y1 - y0) * f; ox.push(x0); oy.push(y0); seg = Math.hypot(x1 - x0, y1 - y0); acc = 0; }
    acc += seg;
  }
  return { xs: ox, ys: oy };
}

// opts: W,H (px), ppt, ox, oy (tile coords of the canvas origin), road {xs,ys,step} or null,
// stream {xs,ys} or null, aprons [{x,y,rx,ry,kind}], earth [{x,y,r}], rough [{x,y,r}] (rocky ground)
export function paint(opts) {
  const { W, H, ppt, ox, oy } = opts;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(W, H);
  const D = img.data;
  const road = opts.road ? stampLine(W, H, ppt, ox, oy, opts.road.xs, opts.road.ys, 0.9) : null;
  const strm = opts.stream ? stampLine(W, H, ppt, ox, oy, opts.stream.xs, opts.stream.ys, 0.75) : null;
  const G1 = hex(0x4f622c), G2 = hex(0x66763a), G3 = hex(0x7b7a46), GD = hex(0x3f5026);
  const EA = hex(0x84704f), EB = hex(0x6c5a3e);
  const AS = hex(0x4e4f50);
  const aprons = opts.aprons || [], earth = opts.earth || [], rough = opts.rough || [];
  const pxs = 1 / ppt;
  for (let y = 0; y < H; y++) {
    const ty = oy + (y + 0.5) * pxs;
    for (let x = 0; x < W; x++) {
      const tx = ox + (x + 0.5) * pxs;
      const k = y * W + x;
      // ---- grass ----  (fine noise in output pixels so it is crisp at every scale)
      const gx = x + Math.round(ox * ppt), gy = y + Math.round(oy * ppt);
      const n1 = fbm(tx * 0.5, ty * 0.5, 3);
      const n2 = fbm(tx * 2.6 + 40, ty * 2.6, 3);
      const n3 = vnoise(gx * 0.45 + 3, gy * 0.45 - 5);
      const sp = hashPx(gx, gy);
      const sp2 = hashPx(gx >> 1, (gy >> 1) + 999);
      let t = clamp(n1 * 1.7 - 0.38);
      let r = mix(G1[0], G2[0], t), g = mix(G1[1], G2[1], t), b = mix(G1[2], G2[2], t);
      const dry = sstep(0.56, 0.78, fbm(tx * 0.33 + 11, ty * 0.33 - 4, 3));
      r = mix(r, G3[0], dry * 0.5); g = mix(g, G3[1], dry * 0.5); b = mix(b, G3[2], dry * 0.5);
      // blades: short vertical-ish strokes give a grassy grain
      const blade = vnoise(gx * 0.9, gy * 0.32 + (gx & 7) * 3.1);
      const fine = (n2 - 0.5) * 12 + (n3 - 0.5) * 12 + (sp - 0.5) * 14 + (sp2 - 0.5) * 8 + (blade - 0.5) * 16;
      r += fine * 0.9; g += fine * 1.05; b += fine * 0.5;
      const tuft = sstep(0.68, 0.8, vnoise(tx * 11 + 91, ty * 11 + 13)) * 0.35;
      r = mix(r, GD[0], tuft); g = mix(g, GD[1], tuft); b = mix(b, GD[2], tuft);
      // tiny flowers / light blades
      if (sp > 0.996) { r += 50; g += 45; b += 20; }
      // ---- earth patches ----
      let ew = 0;
      const en = fbm(tx * 1.6 + 70, ty * 1.6 + 5, 4);
      for (const e of earth) { const d = Math.hypot((tx - e.x) / e.r, (ty - e.y) / (e.ry || e.r)); ew = Math.max(ew, sstep(1.0, 0.55, d + (en - 0.5) * 0.9)); }
      // worn ground near the road
      let roadD = 99, roadLat = 0, roadI = -1;
      if (road) { roadD = road.dist[k]; roadLat = road.lat[k]; roadI = road.idx[k]; }
      const wear = sstep(0.75, 0.46, roadD + (en - 0.5) * 0.35);
      ew = Math.max(ew, wear * 0.85);
      // aprons
      let ap = 0;
      for (const a of aprons) {
        const d = Math.hypot((tx - a.x) / a.rx, (ty - a.y) / a.ry);
        ap = Math.max(ap, sstep(1.0, 0.7, d + (en - 0.5) * 0.45));
      }
      ew = Math.max(ew, ap);
      if (ew > 0) {
        const et = clamp(fbm(tx * 3 + 9, ty * 3, 3) * 1.4 - 0.2);
        let er = mix(EB[0], EA[0], et), eg = mix(EB[1], EA[1], et), eb = mix(EB[2], EA[2], et);
        const peb = (sp - 0.5) * 26 + (n3 - 0.5) * 14;
        er += peb; eg += peb * 0.95; eb += peb * 0.85;
        // pebbles
        if (sp > 0.93) { er += 30; eg += 28; eb += 24; }
        // grass stubble survives in the transition
        const keep = (sp2 > 0.6 ? 0.25 : 0) * (1 - ew);
        const w = ew * (1 - keep);
        r = mix(r, er, w); g = mix(g, eg, w); b = mix(b, eb, w);
      }
      // rocky ground under the ridge
      let rk = 0;
      for (const q of rough) { const d = Math.hypot((tx - q.x) / q.rx, (ty - q.y) / q.ry); rk = Math.max(rk, sstep(1.0, 0.5, d + (en - 0.5) * 0.6)); }
      if (rk > 0) {
        const gr = 112 + (n2 - 0.5) * 40 + (sp - 0.5) * 30;
        r = mix(r, gr, rk * 0.75); g = mix(g, gr * 0.96, rk * 0.75); b = mix(b, gr * 0.86, rk * 0.75);
      }
      // ---- stream ----
      if (strm && strm.dist[k] < 0.75) {
        const d = strm.dist[k];
        const wob = (fbm(tx * 2.5 + 200, ty * 2.5, 3) - 0.5) * 0.12;
        const hw = 0.2 + 0.05 * Math.sin(strm.idx[k] * 0.02) + wob;
        const bank = hw + 0.14 + wob * 0.5;
        if (d < bank) {
          // muddy, wet bank
          const bt = sstep(bank, hw + 0.02, d);
          const mr = 92 + (sp - 0.5) * 24, mg = 82 + (sp - 0.5) * 20, mb = 60 + (sp - 0.5) * 14;
          r = mix(r, mr, bt * 0.85); g = mix(g, mg, bt * 0.85); b = mix(b, mb, bt * 0.85);
          // stones on the bank
          if (d > hw - 0.02 && sp > 0.9) { r = mix(r, 150, 0.6); g = mix(g, 146, 0.6); b = mix(b, 136, 0.6); }
        }
        if (d < hw) {
          const depth = sstep(hw, hw * 0.25, d);
          const wr = mix(96, 52, depth), wg = mix(118, 86, depth), wb = mix(110, 100, depth);
          // ripples: streaks along the flow
          const i = strm.idx[k];
          const rip = vnoise(i * 0.09, strm.lat[k] * 14 + 3) * vnoise(i * 0.03 + 50, strm.lat[k] * 5);
          const hl = sstep(0.45, 0.7, rip) * 0.6 + (sp > 0.97 ? 0.4 : 0);
          const edge = sstep(hw, hw - 0.03, d);
          r = mix(r, wr + hl * 70, edge); g = mix(g, wg + hl * 75, edge); b = mix(b, wb + hl * 75, edge);
        }
      }
      // ---- road ----
      if (road && roadD < 0.6) {
        const edgeN = (vnoise(roadI * 0.11, roadLat > 0 ? 3 : 9) - 0.5) * 0.05 + (sp - 0.5) * 0.02;
        const hw = 0.33 + edgeN;
        // gravel shoulder
        const sh = sstep(hw + 0.13 + (en - 0.5) * 0.08, hw + 0.02, roadD);
        if (sh > 0) {
          const gv = 128 + (sp - 0.5) * 50 + (n3 - 0.5) * 20;
          r = mix(r, gv * 1.02, sh * 0.8); g = mix(g, gv * 0.95, sh * 0.8); b = mix(b, gv * 0.82, sh * 0.8);
        }
        const as = sstep(hw + 0.012, hw - 0.012, roadD);
        if (as > 0) {
          const st = fbm(tx * 3 + 300, ty * 3, 3);
          let ar = AS[0] + (st - 0.5) * 22 + (sp - 0.5) * 18 + (sp2 - 0.5) * 8;
          // wheel tracks darker and polished
          const wt = Math.exp(-Math.pow((Math.abs(roadLat) - 0.16) / 0.05, 2));
          ar -= wt * 6;
          let ag = ar, ab = ar + 3;
          // edge lines (faded, broken), centre dashes
          const al = Math.abs(roadLat);
          const brk = vnoise(roadI * 0.25, 5) > 0.3 ? 1 : 0.35;
          const el = sstep(0.018, 0.008, Math.abs(al - (hw - 0.045))) * 0.55 * brk;
          const s = roadI * 0.05; // arc length (tiles)
          const dash = (s % 0.6) < 0.3 ? 1 : 0;
          const cl = sstep(0.02, 0.01, al) * dash * 0.6 * (0.6 + 0.4 * vnoise(roadI * 0.3, 2));
          ar = mix(ar, 205, el); ag = mix(ag, 205, el); ab = mix(ab, 195, el);
          ar = mix(ar, 214, cl); ag = mix(ag, 196, cl); ab = mix(ab, 120, cl);
          // cracks
          const cr = vnoise(tx * 18 + 7, ty * 18) ; if (Math.abs(cr - 0.5) < 0.012 && sp2 > 0.3) { ar -= 14; ag -= 14; ab -= 14; }
          r = mix(r, ar, as); g = mix(g, ag, as); b = mix(b, ab, as);
        }
      }
      const o = k * 4;
      D[o] = clamp(r, 0, 255); D[o + 1] = clamp(g, 0, 255); D[o + 2] = clamp(b, 0, 255); D[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

// Role-colour ring on the ground, foreshortened like the models (ry = rx * sin(elev)).
export function ring(ctx, cx, cy, rx, ry, color, alpha = 0.55) {
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, rx * 0.06);
  ctx.globalAlpha = alpha * 0.35;
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = Math.max(1, rx * 0.025);
  ctx.globalAlpha = alpha;
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  ctx.translate(cx, cy); ctx.scale(rx, ry);
  g.addColorStop(0.75, 'rgba(0,0,0,0)'); g.addColorStop(1, color);
  ctx.globalAlpha = alpha * 0.25; ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
