import * as E from './engine.js';
import * as K from './kit.js';
import * as T from './terrain.js';
import * as TW from './towers.js';
import * as U from './units.js';
import { buildBoard } from './board.js';

export const SIN_E = () => Math.sin(E.CAM.elev * Math.PI / 180);
const url = (c) => c.toDataURL('image/png');
const css = (hex) => '#' + hex.toString(16).padStart(6, '0');

export function shadowLayer(sprite, color = '#141c26') {
  const c = document.createElement('canvas'); c.width = sprite.W; c.height = sprite.H;
  const x = c.getContext('2d');
  x.drawImage(sprite.shadow, 0, 0);
  x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  return c;
}
// draw a rendered sprite whose model origin sits at board pixel (px, py)
export function place(ctx, s, px, py, { shadow = true, model = true, shadowAlpha = 0.85 } = {}) {
  const x = Math.round(px + s.x0 * s.ppt), y = Math.round(py + s.z0 * s.ppt);
  if (shadow) { ctx.save(); ctx.globalAlpha = shadowAlpha; ctx.drawImage(shadowLayer(s), x, y); ctx.restore(); }
  if (model) ctx.drawImage(s.color, x, y);
}

const DIRS8 = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]]; // S, SE, E, NE, N, NW, W, SW (board, y down)
const DIRN = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];
export function renderUnit(type, hx, hy, phase, ppt, q = 0, ss = 2) {
  const T = U.UNIT_TYPES[type];
  const m = T.build(phase);
  const root = new K.THREE.Group(); root.add(m); m.rotation.y = E.yawFor(hx, hy);
  const w = T.win;
  return E.renderSprite(root, { x0: -w, z0: -1.45 * w, w: 2 * w, h: 2.1 * w }, ppt, { quality: q, ss, shadowSize: 512 });
}

window.jobs = {
  async board(a) {
    const { canvas, timing } = await buildBoard(a);
    const small = document.createElement('canvas'); small.width = 390; small.height = 546;
    const sx = small.getContext('2d'); sx.imageSmoothingQuality = 'high'; sx.drawImage(canvas, 0, 0, 390, 546);
    return { 'board.png': url(canvas), 'board-390.png': url(small), timing: JSON.stringify(timing) };
  },
  async units(a) {
    const ppt = 312, types = Object.keys(U.UNIT_TYPES);
    const cw = 190, ch = 210, lab = 150;
    const rows = types.length + 1;
    const cv = document.createElement('canvas'); cv.width = lab + cw * 8; cv.height = ch * rows + 40;
    const ctx = cv.getContext('2d');
    const g = T.paint({ W: cv.width, H: cv.height, ppt: 156, ox: 0, oy: 0 });
    ctx.drawImage(g, 0, 0);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.font = 'bold 18px sans-serif'; ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle';
    for (let i = 0; i < 8; i++) { ctx.fillText(DIRN[i], lab + i * cw + cw / 2 - 10, 20); }
    const t0 = performance.now();
    types.forEach((type, r) => {
      ctx.fillStyle = '#fff'; ctx.fillText(type, 14, 40 + r * ch + ch / 2);
      for (let i = 0; i < 8; i++) {
        const [hx, hy] = DIRS8[i];
        const s = renderUnit(type, hx, hy, 0.12, ppt, 1);
        place(ctx, s, lab + i * cw + cw / 2, 40 + r * ch + ch * 0.68, { shadowAlpha: 0.8 });
      }
    });
    // walk cycle
    const r = types.length;
    ctx.fillStyle = '#fff'; ctx.fillText('rifleman walk', 14, 40 + r * ch + ch / 2);
    for (let f = 0; f < 4; f++) for (const [k, d] of [[0, [1, 1]], [1, [-1, 0]]]) {
      const s = renderUnit('rifleman', d[0], d[1], f / 4, ppt, 1);
      place(ctx, s, lab + (k * 4 + f) * cw + cw / 2, 40 + r * ch + ch * 0.68, { shadowAlpha: 0.8 });
    }
    return { 'units.png': url(cv), ms: Math.round(performance.now() - t0) };
  },
  async boss(a) {
    const ppt = 156, span = 320 / ppt;
    const root = new K.THREE.Group(); const m = U.tank(a.turret ?? 0.5); root.add(m); m.rotation.y = E.yawFor(1, 0.6);
    const win = { x0: -span / 2, z0: -1.1, w: span, h: span };
    const s = E.renderSprite(root, win, ppt, { quality: 1 });
    const road = { xs: [], ys: [] }; for (let i = 0; i < 200; i++) { road.xs.push(3 + i * 0.03); road.ys.push(5.5 + i * 0.018); }
    const ground = T.paint({ W: 320, H: 320, ppt, ox: 5.5 + win.x0, oy: 5.5 + win.z0, road });
    const ctx = ground.getContext('2d');
    place(ctx, s, -win.x0 * ppt, -win.z0 * ppt);
    return { 'boss.png': url(ground) };
  },

  async portraits(a) {
    const out = {};
    const ppt = 156, span = 320 / ppt;
    const roles = a.roles || Object.keys(TW.BUILDERS);
    const times = {};
    for (const role of roles) {
      const t0 = performance.now();
      const m = TW.BUILDERS[role]();
      const tall = m.h > 0.7;
      const win = { x0: -span / 2, z0: tall ? -1.42 : -1.2, w: span, h: span };
      const s = E.renderSprite(m.root, win, ppt, { quality: a.q ?? 1 });
      times[role] = Math.round(performance.now() - t0);
      const cx = 5.5, cy = 5.5;
      const se = SIN_E();
      const ground = T.paint({ W: 320, H: 320, ppt, ox: cx + win.x0, oy: cy + win.z0, aprons: [{ x: cx, y: cy + 0.02, rx: 0.62, ry: 0.62 * se + 0.06 }], earth: [] });
      const ctx = ground.getContext('2d');
      const px = -win.x0 * ppt, py = -win.z0 * ppt;
      T.ring(ctx, px, py, 0.53 * ppt, 0.53 * se * ppt, css(K.ROLE[role]), 0.6);
      place(ctx, s, px, py);
      out['tower-' + role + '.png'] = url(ground);
    }
    out.times = JSON.stringify(times);
    return out;
  },
};
