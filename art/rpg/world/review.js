// The owner's review pictures of the tower RPG world, drawn ONLY from the baked images and the generated data
// with a 2D canvas (exactly what the game gets): a 390 x 844 CSS px phone at device pixel ratio 3 (1170 x 2532
// px) with the new board, a crowd of every enemy kind walking the lane, the champion, the boss and the new
// Gunner towers drawn through src/rpg/art.ts; the same scene with the old 78 px art; 1:1 crops of both; and a
// sheet of every kind at all facings at phone scale.
//   bun art/rpg/world/bake.ts review          (no lock needed: no models are rendered)
import { WORLD_ART, WORLD_BOARD_DARK, WORLD_BOARD_GARDEN } from '/src/rpg/art/world.ts';
import { towerBoardArt, drawTower, drawTowerShadow, towerFacing } from '/src/rpg/art.ts';
import { future } from '/src/art/ages/future.ts';
import { buildPath } from '/src/path.ts';

const DPR = 3, CSS_W = 390, CSS_H = 844, W = CSS_W * DPR, H = CSS_H * DPR;
const T = 39 * DPR; // tile px on the phone: 117
const BOARD_Y = 96 * DPR; // the board starts below a 96 CSS px top bar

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

// the scene: who walks where (distance along the lane, lateral offset), towers on build tiles
const CROWD = [];
{
  const order = ['mite', 'mite', 'swarmling', 'swarmling', 'swarmling', 'shield', 'mite', 'runner', 'healer', 'brute', 'splitter', 'mite', 'swarmling', 'swarmling', 'shield', 'runner', 'healer', 'brute', 'mite', 'mite'];
  let d = 1.2;
  for (let i = 0; i < 46; i++) {
    const kind = order[i % order.length];
    const off = kind === 'swarmling' ? ((i * 37) % 7 - 3) * 0.07 : ((i * 13) % 5 - 2) * 0.05;
    CROWD.push({ kind, d, off });
    d += kind === 'splitter' || kind === 'brute' ? 0.75 : kind === 'swarmling' ? 0.3 : 0.5;
    if (i === 15) { CROWD.push({ kind: 'champion', d: d + 0.4, off: 0 }); d += 1.3; }
    if (i === 33) { CROWD.push({ kind: 'boss', d: d + 0.8, off: 0 }); d += 2.2; }
  }
}
const TOWERS = [
  ['plain', null, 3, 3], ['rapid', null, 6, 3], ['heavy', 'arc', 3, 6], ['precision', null, 6, 6],
  ['rapid', 'arc', 2, 9], ['heavy', null, 6, 9], ['plain', 'arc', 5, 12], ['precision', 'arc', 7, 12],
];

/** Draw the phone at DPR 3 with either the new world art ('new') or the old 78 px art ('old'). */
async function phone(which, boardSel = null) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, W, H);
  const A = which === 'new' ? WORLD_ART : null;
  if (which === 'new' && !A) throw new Error('src/rpg/art/world.ts is incomplete: bake board, units and boss first');
  const F = future;
  // board
  const BD = which === 'new' ? (boardSel === 'dark' ? WORLD_BOARD_DARK : boardSel === 'garden' ? WORLD_BOARD_GARDEN : A.board) : null;
  if (which === 'new' && !BD) throw new Error('board ' + boardSel + ' not baked');
  const boardImg = await img(which === 'new' ? BD.image : F.board.image);
  const kb = T / (which === 'new' ? BD.ppt : 78);
  ctx.drawImage(boardImg, 0, 0, boardImg.width, boardImg.height, 0, BOARD_Y, boardImg.width * kb, boardImg.height * kb);
  const gp = (x, y) => [x * T, BOARD_Y + (y + 0.5) * T];
  // units on the lane
  const path = buildPath(), p = { x: 0, y: 0, hx: 0, hy: 0 };
  const sheet = (kind) => which === 'new' ? (kind === 'boss' ? A.boss : A.units[kind]) : (kind === 'boss' ? F.boss : F.units.kinds[kind]);
  const items = [];
  for (const u of CROWD) {
    if (u.d > path.len - 0.3) continue;
    path.at(u.d, u.off, p);
    const S = sheet(u.kind);
    const im = await img(which === 'new' ? S.image : (u.kind === 'boss' ? F.boss.image : F.units.image));
    const sim = which === 'new' ? await img(S.shadowImage) : im;
    const fi = facingIndex(p.hx, p.hy, S.facings), fr = Math.floor(u.d / S.stride * S.frames) % S.frames;
    const k = T / (which === 'new' ? S.ppt : 78);
    const [gx, gy] = gp(p.x, p.y);
    items.push({ y: p.y, shadow: () => blit(ctx, sim, S.shadow.frames[fi], gx, gy, k * S.shadow.scale), draw: () => blit(ctx, im, S.sprites[fi * S.frames + fr], gx, gy, k) });
  }
  // towers: the new Gunner art in both pictures (the towers are not part of this comparison)
  for (const [spec, sec, col, row] of TOWERS) {
    const art = towerBoardArt('gunner', spec, sec);
    if (!art) continue;
    const ims = {}; for (const u of art.images) ims[u] = await img(u);
    const [gx, gy] = gp(col + 0.5, row + 0.5);
    // aim at the nearest unit
    let best = 1e9, fx = 1, fy = 0;
    for (const u of CROWD) { path.at(u.d, u.off, p); const dd = Math.hypot(p.x - col - 0.5, p.y - row - 0.5); if (dd < best) { best = dd; fx = p.x - col - 0.5; fy = p.y - row - 0.5; } }
    const f = towerFacing(fx, fy);
    items.push({ y: row + 0.5, shadow: () => drawTowerShadow(ctx, art, ims, gx, gy, T, f), draw: () => drawTower(ctx, art, ims, gx, gy, T, f) });
  }
  // front scenery
  const front = which === 'new' ? BD.front : F.board.front;
  if (front) {
    const fim = await img(front.image);
    for (const s of front.sprites) items.push({ y: s.y, draw: () => blit(ctx, fim, s.frame, s.at[0] * kb, BOARD_Y + s.at[1] * kb, kb) });
  }
  ctx.imageSmoothingQuality = 'high';
  for (const it of items) if (it.shadow) it.shadow();
  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();
  // top bar and bottom panel stand-ins
  ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, W, BOARD_Y);
  ctx.fillRect(0, BOARD_Y + 15 * T, W, H - BOARD_Y - 15 * T);
  ctx.fillStyle = "#e8eef6"; ctx.font = `600 ${12.5 * DPR}px sans-serif`;
  ctx.fillText(which === 'new' ? (boardSel === 'dark' ? 'Dark board (proposal), units and boss v2' : 'Garden board (live), units and boss v2') : 'Old 78 px world art (board, units, boss), same scene', 10 * DPR, 30 * DPR);
  ctx.font = `${10.5 * DPR}px sans-serif`; ctx.fillStyle = "#9fb0c4";
  ctx.fillText(`iPhone 390 x 844 CSS px at DPR 3 (1170 x 2532), tile ${T} px. Gunner towers: 312 px/tile.`, 10 * DPR, 54 * DPR);
  if (which === 'new') ctx.fillText(`Drawn at k = ${(T / BD.ppt).toFixed(2)} (board) and ${(T / A.boss.ppt).toFixed(2)} (units, boss): always downward.`, 10 * DPR, 74 * DPR);
  else ctx.fillText('Drawn at k = 1.50: enlarged, so everything is soft.', 10 * DPR, 74 * DPR);
  return c;
}

/** Every kind at all facings and frame 0 at phone scale (k = T / ppt) on the new board's ground colour. */
async function unitSheet(bg = '#34463a') {
  const A = WORLD_ART;
  const kinds = ['mite', 'runner', 'swarmling', 'brute', 'shield', 'splitter', 'healer', 'champion', 'boss'];
  const rowH = (kind) => kind === 'boss' ? 2.1 * T : kind === 'champion' ? 1.3 * T : kind === 'splitter' ? 1.0 * T : 0.8 * T;
  const Hs = kinds.reduce((s, k) => s + rowH(k) * (k === 'boss' || k === 'champion' ? 2 : 1), 0) + 40;
  const c = document.createElement('canvas'); c.width = W; c.height = Math.ceil(Hs);
  const ctx = c.getContext('2d'); ctx.fillStyle = bg; ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  let y = 20;
  for (const kind of kinds) {
    const S = kind === 'boss' ? A.boss : A.units[kind];
    const im = await img(S.image), sim = await img(S.shadowImage), k = T / S.ppt;
    const perRow = S.facings === 16 ? 8 : 8, rows = S.facings / perRow;
    for (let rr = 0; rr < rows; rr++) {
      y += rowH(kind);
      for (let i = 0; i < perRow; i++) {
        const f = rr * perRow + i, gx = (i + 0.5) * (W / perRow), gy = y - rowH(kind) * 0.22;
        blit(ctx, sim, S.shadow.frames[f], gx, gy, k * 2);
        blit(ctx, im, S.sprites[f * S.frames], gx, gy, k);
      }
    }
    ctx.fillStyle = '#fff'; ctx.font = '600 26px sans-serif'; ctx.fillText(`${kind}: ${S.name}`, 8, y - rowH(kind) * (rows) + 26);
  }
  return c;
}

/** Walk cycle strip: every frame of the ordinary walkers at one facing, 1:1 atlas pixels (k = 1). */
async function walkSheet() {
  const A = WORLD_ART;
  const kinds = ['mite', 'swarmling', 'brute', 'shield', 'healer', 'champion', 'boss'];
  const c = document.createElement('canvas'); c.width = 2000; c.height = 2600;
  const ctx = c.getContext('2d'); ctx.fillStyle = '#34463a'; ctx.fillRect(0, 0, c.width, c.height);
  let y = 0;
  for (const kind of kinds) {
    const S = kind === 'boss' ? A.boss : A.units[kind];
    const im = await img(S.image), sim = await img(S.shadowImage);
    const f = S.facings === 16 ? 2 : 1, cell = Math.ceil(S.radius / 0.8 * 2 + 20), hh = S.top + 60;
    y += hh;
    for (let k = 0; k < S.frames; k++) {
      const gx = cell / 2 + 10 + k * cell;
      blit(ctx, sim, S.shadow.frames[f], gx, y - 30, 2);
      blit(ctx, im, S.sprites[f * S.frames + k], gx, y - 30, 1);
    }
  }
  const out = document.createElement('canvas'); out.width = 2000; out.height = Math.min(2600, y + 10);
  out.getContext('2d').drawImage(c, 0, 0);
  return out;
}

function crop(src, x, y, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(src, x, y, w, h, 0, 0, w, h);
  return c;
}
function side(a, b, gap = 12) {
  const c = document.createElement('canvas'); c.width = a.width + b.width + gap; c.height = Math.max(a.height, b.height);
  const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(a, 0, 0); x.drawImage(b, a.width + gap, 0); // new left, old right
  return c;
}

export async function review() {
  const nw = await phone('new'), od = await phone('old');
  // 1:1 crops: the middle of the board with the champion, towers and a crowd; the bottom with the gate
  const cx = 0, cy = BOARD_Y + 4.7 * T, cw = 640, ch = 760;
  const c1 = crop(nw, cx, cy, cw, ch), c1o = crop(od, cx, cy, cw, ch);
  const by = BOARD_Y + 9.3 * T, bx = 420;
  const c2 = crop(nw, bx, by, 750, 760), c2o = crop(od, bx, by, 750, 760);
  const u = await unitSheet(), wk = await walkSheet();
  return {
    'owner-world-phone.png': nw.toDataURL('image/png'),
    'owner-world-phone-old.png': od.toDataURL('image/png'),
    'owner-world-crop.png': c1.toDataURL('image/png'),
    'owner-world-crop-old.png': c1o.toDataURL('image/png'),
    'owner-world-crop-gate.png': c2.toDataURL('image/png'),
    'owner-world-crop-gate-old.png': c2o.toDataURL('image/png'),
    'owner-world-compare.png': side(c1, c1o).toDataURL('image/png'),
    'owner-world-units.png': u.toDataURL('image/png'),
    'owner-world-walk.png': wk.toDataURL('image/png'),
  };
}

/** Round 2: the dark board proposal next to the live garden board, with the v2 army, plus 1:1 crops. */
export async function reviewV2() {
  const out = {};
  const g = await phone('new', 'garden');
  out['v2-phone-garden.png'] = g.toDataURL('image/png');
  const cx = 0, cy = BOARD_Y + 4.7 * T, cw = 640, ch = 760;
  out['v2-crop-garden.png'] = crop(g, cx, cy, cw, ch).toDataURL('image/png');
  const u = await unitSheet();
  out['v2-units.png'] = u.toDataURL('image/png');
  if (WORLD_BOARD_DARK) {
    const d = await phone('new', 'dark');
    out['owner-board-dark-phone.png'] = d.toDataURL('image/png');
    out['owner-board-dark-vs-garden.png'] = side(d, g, 24).toDataURL('image/png');
    const cd = crop(d, cx, cy, cw, ch), cg = crop(g, cx, cy, cw, ch);
    out['owner-board-dark-crop.png'] = cd.toDataURL('image/png');
    out['owner-board-dark-crop-compare.png'] = side(cd, cg).toDataURL('image/png');
    const by = BOARD_Y + 10.2 * T, bx = 0;
    out['owner-board-dark-crop-gate.png'] = side(crop(d, bx, by, 1170, 760), crop(g, bx, by, 1170, 760)).toDataURL('image/png');
    const ty = BOARD_Y - 0.5 * T;
    out['owner-board-dark-crop-top.png'] = crop(d, 300, ty, 870, 700).toDataURL('image/png');
  }
  return out;
}

/** Round 3: the live (dark) board with the gate and the breach, the army lit for it; 1:1 crops of both ends. */
export async function reviewR3() {
  const d = await phone('new');
  return {
    'r3-phone.png': d.toDataURL('image/png'),
    'r3-crop-gate.png': crop(d, 120, BOARD_Y + 11.4 * T, 930, 3.6 * T).toDataURL('image/png'),
    'r3-crop-entry.png': crop(d, 0, BOARD_Y, 760, 3.4 * T).toDataURL('image/png'),
    'r3-crop-middle.png': crop(d, 0, BOARD_Y + 4.7 * T, 640, 760).toDataURL('image/png'),
    'r3-units.png': (await unitSheet('#22262b')).toDataURL('image/png'),
  };
}
