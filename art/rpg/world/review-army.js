// Check pictures of the baked enemy army by id, drawn ONLY from the baked images and src/rpg/art/world.ts with a 2D
// canvas, by the game's drawing rules (anchor at the ground point, facing from the lane direction, shadow under the
// sprite at shadow.scale, k = tile / ppt): a 1:1 crop of the dark board at DPR 3 (tile 117 px) with every baked
// id walking the lane among Grunts, and a sheet of every id at every facing at phone scale.
//   bun art/rpg/world/bake.ts run /art/rpg/world/review-army.js reviewArmy '{}' --out <dir>   (no lock needed)
import { WORLD_ART } from '/src/rpg/art/world.ts';
import { buildPath } from '/src/path.ts';

const T = 117; // tile px on a DPR-3 phone
const cache = new Map();
function img(url) {
  if (!cache.has(url)) cache.set(url, (async () => { const im = new Image(); im.src = '/public/' + url + '?' + Date.now(); await im.decode(); return im; })());
  return cache.get(url);
}
function blit(ctx, im, f, gx, gy, k) {
  if (f[2] <= 1 && f[3] <= 1) return;
  ctx.drawImage(im, f[0], f[1], f[2], f[3], gx - f[4] * k, gy - f[5] * k, f[2] * k, f[3] * k);
}
const facingIndex = (dx, dy, n) => ((Math.round((Math.atan2(dy, dx) / (Math.PI * 2)) * n) % n) + n) % n;
const ALIASES = new Set(['mite', 'swarmling', 'brute', 'shield', 'healer']);

function ids(A, only) {
  const u = Object.keys(A.units).filter((k) => !ALIASES.has(k) && k !== 'champion');
  const b = Object.keys(A.bosses);
  return { units: only ? u.filter((k) => only.includes(k)) : u, bosses: only ? b.filter((k) => only.includes(k)) : b };
}
const sheetOf = (A, id) => A.units[id] ?? A.bosses[id];

/** opts: { only: [ids], boss: id (one boss in the scene) } */
export async function reviewArmy(opts = {}) {
  const A = WORLD_ART;
  if (!A) throw new Error('WORLD_ART is null');
  const { units, bosses } = ids(A, opts.only);
  const out = {};
  // ---- the board scene: the whole board at DPR 3, crowd along the lane
  const B = A.board, bi = await img(B.image), kb = T / B.ppt;
  const W = Math.round(B.w * kb), H = Math.round(B.h * kb);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bi, 0, 0, W, H);
  const gp = (x, y) => [x * T, (y + 0.5) * T];
  const path = buildPath(), p = { x: 0, y: 0, hx: 0, hy: 0 };
  const crowd = [];
  let d = 1.0;
  for (const id of units) {
    crowd.push({ id: 'grunt', d, off: 0.12 }); d += 0.55;
    crowd.push({ id, d, off: -0.05 }); d += sheetOf(A, id).facings === 16 ? 1.0 : 0.7;
  }
  const boss = opts.boss ?? bosses[bosses.length - 1];
  if (boss) { d += 0.6; crowd.push({ id: boss, d, off: 0 }); d += 1.5; crowd.push({ id: 'grunt', d, off: 0 }); }
  const items = [];
  for (const u of crowd) {
    if (u.d > path.len - 0.3) continue;
    path.at(u.d, u.off, p);
    const S = sheetOf(A, u.id);
    const im = await img(S.image), sim = await img(S.shadowImage);
    const fi = facingIndex(p.hx, p.hy, S.facings), fr = Math.floor(u.d / S.stride * S.frames) % S.frames;
    const k = T / S.ppt;
    const [gx, gy] = gp(p.x, p.y);
    items.push({ y: p.y, shadow: () => blit(ctx, sim, S.shadow.frames[fi], gx, gy, k * S.shadow.scale), draw: () => blit(ctx, im, S.sprites[fi * S.frames + fr], gx, gy, k) });
  }
  if (B.front) { const fim = await img(B.front.image); for (const s of B.front.sprites) items.push({ y: s.y, draw: () => blit(ctx, fim, s.frame, s.at[0] * kb, s.at[1] * kb, kb) }); }
  for (const it of items) if (it.shadow) it.shadow();
  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();
  out['army-board.png'] = c.toDataURL('image/png');
  // ---- the sheet: every id at every facing, frame 0 and frame 2, at phone scale, on the deck colour
  const rows = [...units, ...bosses];
  const cellW = (S) => Math.ceil(S.radius / 0.8 * 2 * (T / S.ppt) + 16);
  const rowH = (S) => Math.ceil((S.top + 30) * (T / S.ppt) + 26);
  let totalH = 10, maxW = 0;
  for (const id of rows) { const S = sheetOf(A, id); totalH += rowH(S) * (S.facings === 16 ? 2 : 1); maxW = Math.max(maxW, 150 + cellW(S) * 8); }
  const s = document.createElement('canvas'); s.width = maxW; s.height = totalH;
  const sx = s.getContext('2d'); sx.fillStyle = '#24282e'; sx.fillRect(0, 0, s.width, s.height);
  sx.imageSmoothingEnabled = true; sx.imageSmoothingQuality = 'high';
  let y = 10;
  for (const id of rows) {
    const S = sheetOf(A, id), im = await img(S.image), sim = await img(S.shadowImage), k = T / S.ppt;
    const dec = ((S.atlas[0] * S.atlas[1] + S.shadowAtlas[0] * S.shadowAtlas[1]) * 4 / 1048576).toFixed(1);
    sx.fillStyle = '#dfe6ee'; sx.font = '600 18px sans-serif'; sx.fillText(id, 8, y + 24);
    sx.font = '13px sans-serif'; sx.fillStyle = '#9fb0c4';
    sx.fillText(`${S.facings} x ${S.frames}`, 8, y + 44); sx.fillText(`${dec} MB dec.`, 8, y + 62);
    for (let r = 0; r < S.facings / 8; r++) {
      const gy = y + rowH(S) - 14;
      for (let i = 0; i < 8; i++) {
        const f = r * 8 + i, gx = 150 + (i + 0.5) * cellW(S);
        blit(sx, sim, S.shadow.frames[f], gx, gy, k * S.shadow.scale);
        blit(sx, im, S.sprites[f * S.frames], gx, gy, k);
      }
      y += rowH(S);
    }
  }
  out['army-sheet.png'] = s.toDataURL('image/png');
  return out;
}
