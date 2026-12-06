// Lab: render single Industrial models large for inspection.
//   bun art/bake.ts run /art/ages/industrial/lab.js show '{"mod":"units","fn":"standardBearer","arg":0,"yaw":0.6}' --out <dir>
import * as K from '../../kit/index.js';
import { renderSprite, spriteCanvas, yawForFacing } from '../../kit/engine.js';

export async function show({ mod = 'units', fn, arg = 0, ppt = 320, win = 0.6, facings = [3, 6], key = 'root' }) {
  const M = await import('./' + mod + '.js');
  const out = {};
  for (const f of facings) {
    let m = M[fn](mod === 'towers' ? { t: arg } : arg);
    if (m.root) m = m.root;
    const g = K.group(m);
    if (mod !== 'towers' && mod !== 'board') m.rotation.y = yawForFacing(f, 8);
    const s = renderSprite(g, { x0: -win, z0: -win * 1.6, w: win * 2, h: win * 2.2 }, ppt, { quality: 1, ss: 2 });
    out[`lab-${fn}-${f}.png`] = spriteCanvas(s).toDataURL('image/png');
    if (mod === 'towers' || mod === 'board') break;
  }
  return out;
}
