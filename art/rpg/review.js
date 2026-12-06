// Review sheets of the tower RPG art, drawn ONLY from the baked images and the generated data, with 2D canvas
// calls as the game will (through src/rpg/art.ts). No WebGL: no bake lock needed.
//   bun art/rpg/bake.ts run /art/rpg/review.js all '{}'      (writes PNGs to the scratch folder rpg-art)
// Also usable in a browser page: art/rpg/review.html (base '/' under vite).
const BASE_DEFAULT = '/public/';

async function load(base, url) {
  const im = new Image(); im.src = base + url + '?v=' + Date.now();
  await im.decode(); return im;
}
async function loadAll(base, urls) { const o = {}; for (const u of urls) o[u] = await load(base, u); return o; }
function canvas(w, h, bg) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); } x.imageSmoothingQuality = 'high'; return [c, x]; }
function label(x, t, X, Y, size = 15, color = '#fff') { x.font = `600 ${size}px sans-serif`; x.lineWidth = 3; x.strokeStyle = 'rgba(0,0,0,.85)'; x.strokeText(t, X, Y); x.fillStyle = color; x.fillText(t, X, Y); }

async function mods() {
  const A = await import('/src/rpg/art.ts?' + Date.now());
  const MA = await import('/src/art/machine.ts?' + Date.now());
  const M = await import('/src/art/manifest.ts?' + Date.now());
  return { A, MA, M };
}
const SPECS = [['plain', 'Gunner'], ['rapid', 'Gatling'], ['heavy', 'Autocannon'], ['precision', 'Sniper']];

/** Today's machine (future frame, gun module) at tile centre (gx, gy) on a 78 px/tile canvas scaled by k78. */
function drawMachine(x, MB, img, gx, gy, k78, facing) {
  const F = MB.future, m = F.modules.shooter, s = F.shadowScale;
  const b = (f, kk) => { if (f[2] > 1) x.drawImage(img, f[0], f[1], f[2], f[3], gx - f[4] * kk, gy - f[5] * kk, f[2] * kk, f[3] * kk); };
  b(F.chassis.shadow, k78 * s); if (m.shadow) b(m.shadow, k78 * s);
  b(F.chassis.base, k78); b(F.chassis.bands.shooter, k78); b(m.base, k78); b(m.turret.frames[facing], k78);
}
function drawOldTower(x, T, img, gx, gy, k78, facing) {
  const b = (f, kk) => { if (f[2] > 1) x.drawImage(img, f[0], f[1], f[2], f[3], gx - f[4] * kk, gy - f[5] * kk, f[2] * kk, f[3] * kk); };
  b(T.shadow.frames[facing], k78 * T.shadow.scale); b(T.base, k78); b(T.turret.frames[facing], k78);
}

/**
 * The Gunner set on the old Future board at phone size: the board image is 78 px per tile = a 39 CSS px tile at
 * devicePixelRatio 2 (an iPhone in portrait), so this sheet is what the phone shows, pixel for pixel. The new
 * towers are drawn at k = 78 / 156 = 0.5, today's machine and today's Future Pulse Laser at k = 1.
 */
export async function boardSheet({ base = BASE_DEFAULT, rows = [2.6, 9.4], scale = 1 } = {}) {
  const { A, MA, M } = await mods();
  const board = await load(base, 'art/future/board.webp');
  const T = 78;
  const y0 = rows[0] * T + 39, y1 = rows[1] * T + 39;
  const W = 780, H = Math.round(y1 - y0);
  const [c, x] = canvas(W * scale, H * scale + 40, '#11161c');
  x.save(); x.scale(scale, scale); x.translate(0, 40 / scale);
  x.drawImage(board, 0, y0, W, H, 0, 0, W, H);
  x.translate(0, -y0);
  const target = [4.6, 5.5];            // a point on the lane every tower aims at
  const towers = [];
  SPECS.forEach(([spec, name], i) => { towers.push({ c: 2 + i, r: 3, spec, sec: null, name }); towers.push({ c: 2 + i, r: 4, spec, sec: 'arc', name: name + '+Arc' }); });
  SPECS.forEach(([spec, name], i) => { towers.push({ c: 2 + i, r: 6, spec, sec: i % 2 ? 'arc' : null, name: '' }); });
  SPECS.forEach(([spec, name], i) => { towers.push({ c: 2 + i, r: 7, spec, sec: i % 2 ? null : 'arc', name: '' }); });
  const arts = towers.map((t) => A.towerBoardArt('gunner', t.spec, t.sec));
  const imgs = await loadAll(base, [...new Set(arts.filter(Boolean).flatMap((a) => a.images))]);
  const machineImg = await load(base, MA.MACHINE_BOARD.future.image);
  const old = M.MANIFEST.future.towers.shooter, oldImg = await load(base, old.image);
  const items = towers.map((t, i) => ({ ...t, art: arts[i], gx: (t.c + 0.5) * T, gy: (t.r + 1) * T }));
  const cmp = [{ c: 7, r: 3, kind: 'machine', name: 'today: machine' }, { c: 7, r: 4, kind: 'old', name: 'today: Pulse Laser' }, { c: 7, r: 6, kind: 'machine', name: '' }, { c: 7, r: 7, kind: 'old', name: '' }]
    .map((t) => ({ ...t, gx: (t.c + 0.5) * T, gy: (t.r + 1) * T }));
  const face = (t) => A.towerFacing(target[0] - (t.c + 0.5), target[1] - (t.r + 0.5));
  // ground pass, then standing pass sorted by y
  for (const t of items) if (t.art) A.drawTowerShadow(x, t.art, imgs, t.gx, t.gy, T, face(t));
  const all = [...items, ...cmp].sort((a, b) => a.gy - b.gy || a.gx - b.gx);
  for (const t of all) {
    if (t.kind === 'machine') drawMachine(x, MA.MACHINE_BOARD, machineImg, t.gx, t.gy, 1, face(t));
    else if (t.kind === 'old') drawOldTower(x, old, oldImg, t.gx, t.gy, 1, face(t));
    else if (t.art) A.drawTower(x, t.art, imgs, t.gx, t.gy, T, face(t));
  }
  for (const t of all) if (t.name) label(x, t.name, t.gx - 36, t.gy + 30, 11);
  x.restore();
  label(x, 'Phone size: board at 78 px per tile (39 CSS px at 2x). New Gunner towers (k = 0.5 of the 156 px sprites) vs today (right column).', 8, 24, 13);
  return c;
}

/** All 16 facings of every head, plain and with Arc, on a flat ground (k: scale of the 156 px sprites). */
export async function facingsSheet({ base = BASE_DEFAULT, k = 0.75 } = {}) {
  const { A } = await mods();
  const cell = Math.round(156 * 1.45 * k), rowH = Math.round(156 * 1.3 * k);
  const rows = SPECS.flatMap(([spec, name]) => [[spec, null, name], [spec, 'arc', name + ' + Arc']]);
  const [c, x] = canvas(cell * 16 + 20, rows.length * rowH + 50, '#2b3138');
  const arts = rows.map(([s, sec]) => A.towerBoardArt('gunner', s, sec));
  const imgs = await loadAll(base, [...new Set(arts.filter(Boolean).flatMap((a) => a.images))]);
  label(x, 'Gunner heads at all 16 facings (index 0 = east, clockwise; 4 = south, 8 = west, 12 = north), drawn from the atlases at k = ' + k, 10, 28, 16);
  rows.forEach(([spec, sec, name], r) => {
    const art = arts[r]; if (!art) return;
    for (let f = 0; f < 16; f++) {
      const gx = 10 + cell * f + cell / 2, gy = 50 + r * rowH + rowH * 0.72;
      A.drawTowerShadow(x, art, imgs, gx, gy, 156 * k, f);
      A.drawTower(x, art, imgs, gx, gy, 156 * k, f);
      // muzzle marker
      const m = art.head.muzzles[f]; x.fillStyle = '#ff3355'; for (const p of m) { x.fillRect(gx + p[0] * k - 1.5, gy + p[1] * k - 1.5, 3, 3); }
      if (r === 0) label(x, String(f), gx - 5, 46, 12, '#9fb');
    }
    label(x, name, 14, 50 + r * rowH + 18, 14, '#ffd27a');
  });
  return c;
}

/** Portraits: the four heads, plain and with Arc, from the registered layers (towerPortrait). */
export async function portraitSheet({ base = BASE_DEFAULT, cell = 512 } = {}) {
  const { A } = await mods();
  const [c, x] = canvas(cell * 4, cell * 2 + 30, '#141a22');
  for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) {
    const [spec, name] = SPECS[i];
    const P = A.towerPortrait('gunner', spec, r ? 'arc' : null);
    const X = i * cell, Y = 30 + r * cell;
    const g = x.createRadialGradient(X + cell / 2, Y + cell * 0.55, 10, X + cell / 2, Y + cell * 0.55, cell * 0.6);
    g.addColorStop(0, '#26364a'); g.addColorStop(1, '#141a22'); x.fillStyle = g; x.fillRect(X, Y, cell, cell);
    if (P) for (const u of P.layers) x.drawImage(await load(base, u), X, Y, cell, cell);
    label(x, name + (r ? ' + Arc' : '') + (P ? '' : ' (missing)'), X + 12, Y + 24, 18);
  }
  label(x, 'Portraits (1024 px layers, shown at ' + cell + ' px): base + head (+ hardware), drawn back to front', 10, 21, 15);
  return c;
}

/** One portrait at full size. */
export async function portraitFull({ base = BASE_DEFAULT, spec = 'plain', secondary = 'arc' } = {}) {
  const { A } = await mods();
  const P = A.towerPortrait('gunner', spec, secondary);
  const [c, x] = canvas(P.w, P.h, '#151b23');
  for (const u of P.layers) x.drawImage(await load(base, u), 0, 0);
  return c;
}

export async function all(o = {}) {
  const out = {};
  out['review-board-phone.png'] = (await boardSheet(o)).toDataURL('image/png');
  out['review-facings.png'] = (await facingsSheet(o)).toDataURL('image/png');
  out['review-portraits.png'] = (await portraitSheet(o)).toDataURL('image/png');
  for (const [spec] of SPECS) for (const sec of [null, 'arc']) {
    try { out[`review-portrait-${spec}${sec ? '+' + sec : ''}.png`] = (await portraitFull({ ...o, spec, secondary: sec })).toDataURL('image/png'); } catch {}
  }
  return out;
}
