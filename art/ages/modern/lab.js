// Lab for the Modern board: renders the board (or single scenery models) without writing the age's files.
//   bun art/bake.ts run /art/ages/modern/lab.js boardShot '{}' --out <dir>
//   bun art/bake.ts run /art/ages/modern/lab.js model '{"fn":"waterTower"}' --out <dir>
import * as K from '../../kit/index.js';
import { buildBoard } from '../../kit/board.js';
import { renderSprite, spriteCanvas, shadowCanvas } from '../../kit/engine.js';

export async function boardShot({ crop } = {}) {
  const mod = await import('./board.js?' + Date.now());
  const warn = [];
  const c = await buildBoard(mod.default, { warn });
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
