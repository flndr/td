// Close-up lab renders for iterating (not shipped):
//   bun art/bake.ts run /art/ages/bronze/lab.js view '{"what":["tower:shooter","unit:mite"],"ppt":260}' --out <dir>
import * as K from '../../kit/index.js';
import { TOWERS } from './towers.js';
import { UNITS, BOSS } from './units.js';
import * as BD from './board.js';
import * as SC from './scenery.js';

function model(what, yaw, t) {
  const [kind, name] = what.split(':');
  if (kind === 'tower') { const m = TOWERS[name].build({ aim: 0, t }); if (m.turn) m.turn.rotation.y = yaw; return { root: m.root, win: { x0: -0.6, z0: -1.25, w: 1.25, h: 1.55 } }; }
  if (kind === 'unit' || kind === 'boss') {
    const spec = kind === 'boss' ? BOSS : UNITS[name];
    const g = spec.build(t); const root = K.group(g); g.rotation.y = yaw;
    const s = spec.size; return { root, win: { x0: -s, z0: -1.65 * s, w: 2 * s, h: 2.3 * s } };
  }
  if (kind === 'plot') { const g = SC.plotGroup(SC[name]()); const root = K.group(g); const W = { palmGrove: 5.4, farmstead: 2.6, quarryYard: 2.6 }[name] ?? 2.4; return { root, win: { x0: -W / 2, z0: -W * 0.62, w: W, h: W * 0.9 } }; }
  const g = (BD[name] ?? SC[name])(); g.rotation.y = yaw; const root = K.group(g);
  return { root, win: { x0: -1.0, z0: -1.4, w: 2.0, h: 1.8 } };
}

export async function view({ what = [], ppt = 240, yaw = 0.5, t = 0, cols = 4 } = {}) {
  const sprites = what.map((w) => { const m = model(w, yaw, t); return K.renderSprite(m.root, m.win, ppt, { quality: 1, ss: 2 }); });
  const cw = Math.max(...sprites.map((s) => s.W)), ch = Math.max(...sprites.map((s) => s.H));
  const n = sprites.length, c = document.createElement('canvas');
  c.width = cw * Math.min(cols, n); c.height = ch * Math.ceil(n / cols);
  const ctx = c.getContext('2d'); ctx.fillStyle = '#5a5648'; ctx.fillRect(0, 0, c.width, c.height);
  sprites.forEach((s, i) => {
    const x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
    ctx.drawImage(K.shadowCanvas(s, [16, 22, 30], 0.8), x, y);
    ctx.drawImage(K.spriteCanvas(s), x, y);
  });
  return { 'lab.png': c.toDataURL('image/png') };
}
