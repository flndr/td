// The ground of the 3D board (src/rpg/fight3d/board.ts): the dark foundry board's painted floor WITHOUT the
// scenery that stands in it (the models stand there as real 3D models), at about 128 px a tile. Runs in the bake
// page (art/bake/page.html); driven by art/rpg/world/bake-ground3d.ts. Only reads board.js and foundry.js.
//
// Image space as the 2D board: x 0..10 tiles, y -0.5..14.5; pixel = (x * ppt, (y + 0.5) * ppt).
import { makeBoard } from './board.js';
import foundry from './foundry.js';

/** Paint the floor (foundry's per-pixel painter, no model rendered) and return it as a PNG data URL, with the
 *  milliseconds the painter took (what painting it in the game at load would cost on this machine). */
export async function bakeGround3d({ ppt = 128 } = {}) {
  const t0 = performance.now();
  const B = makeBoard(ppt, () => {}, () => {});
  let placed = 0;
  B.place = () => { placed++; return null; }; // the scenery is left out: the 3D board stands it as models
  await foundry(B);
  const tPaint = performance.now() - t0;
  const canvas = B.compose();
  const tAll = performance.now() - t0;
  return {
    'ground-dark.png': canvas.toDataURL('image/png'),
    w: canvas.width, h: canvas.height, ppt, placed,
    paintMs: Math.round(tPaint), composeMs: Math.round(tAll - tPaint),
  };
}
