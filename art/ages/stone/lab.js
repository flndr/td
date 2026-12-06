// Quick looks while iterating (not part of the bake):
//   bun art/bake.ts run /art/ages/stone/lab.js towers '{"ppt":234}' --out <dir>
//   bun art/bake.ts run /art/ages/stone/lab.js units '{"kinds":["mite"]}' --out <dir>
import * as K from '../../kit/index.js';
import { renderSprite, spriteCanvas, shadowCanvas, yawForFacing } from '../../kit/engine.js';
import { TOWERS } from './towers.js';
import { UNITS, BOSS } from './units.js';

function sheet(cells, cw, ch, cols) {
  const rows = Math.ceil(cells.length / cols);
  const c = document.createElement('canvas'); c.width = cw * cols; c.height = ch * rows;
  const x = c.getContext('2d'); x.fillStyle = '#34442c'; x.fillRect(0, 0, c.width, c.height);
  cells.forEach((s, i) => {
    const ox = (i % cols) * cw + cw / 2 - s.ax, oy = Math.floor(i / cols) * ch + ch * 0.62 - s.ay;
    x.drawImage(shadowCanvas(s, [12, 16, 22], 0.8), ox, oy); x.drawImage(spriteCanvas(s), ox, oy);
  });
  return c.toDataURL('image/png');
}

export function towers({ ppt = 234, fams = Object.keys(TOWERS), facing = 3, t = 0 } = {}) {
  const win = { x0: -0.9, z0: -1.9, w: 1.8, h: 2.55 };
  const cells = [];
  for (const f of fams) {
    const m = TOWERS[f].build({ aim: 0, t });
    if (m.turn) m.turn.rotation.y = yawForFacing(facing, 16);
    cells.push(renderSprite(m.root, win, ppt, { quality: 1, ss: 2 }));
  }
  const small = fams.map((f) => { const m = TOWERS[f].build({ aim: 0, t }); if (m.turn) m.turn.rotation.y = yawForFacing(facing, 16); return renderSprite(m.root, win, 78, { quality: 1, ss: 3 }); });
  return { 'lab-towers.png': sheet(cells, win.w * ppt, win.h * ppt * 0.8, cells.length), 'lab-towers-1x.png': sheet(small, 1.8 * 78, 2.55 * 78 * 0.8, small.length) };
}

export function units({ ppt = 312, kinds = Object.keys(UNITS), facings = [1, 3, 5], phase = 0 } = {}) {
  const all = { ...UNITS, boss: BOSS };
  const cells = [];
  let S = 0;
  for (const k of kinds) S = Math.max(S, all[k].size);
  for (const k of kinds) {
    const sp = all[k], s = sp.size;
    const win = { x0: -s, z0: -1.65 * s, w: 2 * s, h: 2.3 * s };
    for (const f of facings) {
      const g = sp.build(phase); const root = new K.THREE.Group(); root.add(g); g.rotation.y = yawForFacing(f, 8);
      cells.push(renderSprite(root, win, ppt * Math.min(1, 0.3 / s), { quality: 0, ss: 2 }));
    }
  }
  return { 'lab-units.png': sheet(cells, 0.6 * ppt, 0.75 * ppt, facings.length * Math.min(3, kinds.length)) };
}

/** The board's ground alone (no models): fast look at the terrain layers. */
export async function ground() {
  const { buildBoard } = await import('../../kit/board.js');
  const { paintGround } = await import('./board.js');
  const c = await buildBoard(async (B) => paintGround(B));
  const s = document.createElement('canvas'); s.width = 390; s.height = 585;
  s.getContext('2d').drawImage(c, 0, 0, 390, 585);
  return { 'ground.png': c.toDataURL('image/png'), 'ground-390.png': s.toDataURL('image/png') };
}
