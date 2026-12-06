// Lab for the Modern board: renders the board (or single scenery models) without writing the age's files.
//   bun art/bake.ts run /art/ages/modern/lab.js boardShot '{}' --out <dir>
//   bun art/bake.ts run /art/ages/modern/lab.js model '{"fn":"waterTower"}' --out <dir>
import * as K from '../../kit/index.js';
import { buildBoard } from '../../kit/board.js';
import { renderSprite, spriteCanvas, shadowCanvas } from '../../kit/engine.js';

export async function boardShot({ crop, towers = true } = {}) {
  const mod = await import('./board.js?' + Date.now());
  const warn = [];
  const c = await buildBoard(mod.default, { warn });
  if (towers) await drawTowers(c);
  const out = { 'lab-board.png': c.toDataURL('image/png'), warnings: warn.join('\n') };
  const s = document.createElement('canvas'); s.width = 390; s.height = 585;
  const x = s.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, 390, 585);
  out['lab-board-390.png'] = s.toDataURL('image/png');
  if (crop) {
    const [x0, y0, w, h] = crop; const cc = document.createElement('canvas'); cc.width = w; cc.height = h;
    cc.getContext('2d').drawImage(c, x0, y0, w, h, 0, 0, w, h); out['lab-crop.png'] = cc.toDataURL('image/png');
  }
  return out;
}

export async function model({ fn, mod: file = 'plots', ppt = 160, w = 2.6, h = 2.6, yaw }) {
  const mod = await import('./' + file + '.js?' + Date.now());
  const m = mod[fn]();
  if (yaw !== undefined) m.rotation.y = yaw;
  const s = renderSprite(K.group(m), { x0: -w / 2, z0: -h * 0.75, w, h }, ppt, { quality: 1, ss: 2 });
  const c = document.createElement('canvas'); c.width = s.W; c.height = s.H;
  const x = c.getContext('2d'); x.fillStyle = '#34452f'; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(shadowCanvas(s, [12, 16, 22], 0.8), 0, 0); x.drawImage(spriteCanvas(s), 0, 0);
  return { [`lab-${fn}.png`]: c.toDataURL('image/png') };
}

// the baked Modern towers on the standard showcase tiles, to judge readability on the ground
async function drawTowers(c) {
  const man = await (await fetch('/art/.cache/modern.json', { cache: 'no-store' })).json();
  const ctx = c.getContext('2d');
  const draw = (img, f, gx, gy, s = 1) => ctx.drawImage(img, f[0], f[1], f[2], f[3], gx - f[4] * s, gy - f[5] * s, f[2] * s, f[3] * s);
  for (const [fam, col, row] of K.SHOWCASE_TILES ?? (await import('../../kit/board.js')).SHOWCASE_TILES) {
    const t = man.towers[fam]; if (!t) continue;
    const img = new Image(); img.src = '/public/' + t.image; await img.decode();
    const gx = (col + 0.5) * K.PPT, gy = (row + 1) * K.PPT;
    draw(img, t.shadow.frames[t.turret ? 3 : 0], gx, gy, t.shadow.scale);
    draw(img, t.base, gx, gy);
    if (t.turret) draw(img, t.turret.frames[3], gx, gy);
    if (t.idle) draw(img, t.idle.frames[0], gx, gy);
  }
}

// check the front overlay against the board: draw every front sprite over the board image and report the
// largest per-channel difference inside the sprites (WebP noise only); also returns the overlay alone
export async function frontCheck({ age = 'modern' } = {}) {
  const man = await (await fetch(`/art/.cache/${age}.json`, { cache: 'no-store' })).json();
  const load = async (u) => { const im = new Image(); im.src = '/public/' + u + '?' + Date.now(); await im.decode(); return im; };
  const board = await load(man.board.image), F = man.board.front;
  if (!F) return { result: 'no front field' };
  const atlas = await load(F.image);
  const mk = () => { const c = document.createElement('canvas'); c.width = 780; c.height = 1170; return c; };
  const a = mk(), b = mk(), o = mk();
  a.getContext('2d').drawImage(board, 0, 0); b.getContext('2d').drawImage(board, 0, 0);
  const oc = o.getContext('2d'); oc.fillStyle = '#ff00ff'; oc.fillRect(0, 0, 780, 1170);
  for (const s of F.sprites) {
    const [x, y, w, h, ax, ay] = s.frame;
    for (const ctx of [b.getContext('2d'), oc]) ctx.drawImage(atlas, x, y, w, h, s.at[0] - ax, s.at[1] - ay, w, h);
  }
  const da = a.getContext('2d').getImageData(0, 0, 780, 1170).data, db = b.getContext('2d').getImageData(0, 0, 780, 1170).data;
  let max = 0, sum = 0, n = 0;
  for (let i = 0; i < da.length; i += 4) { const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2])); if (d > 0) { n++; sum += d; } max = Math.max(max, d); }
  return { 'front-overlay.png': o.toDataURL('image/png'), result: `sprites ${F.sprites.length}, ${(F.bytes / 1024).toFixed(1)} KB, changed px ${n}, mean diff ${(sum / Math.max(1, n)).toFixed(2)}, max diff ${max}`, sprites: JSON.stringify(F.sprites) };
}
