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
 * The Gunner set on the old Future board as an iPhone shows it: a 390 x 844 CSS px screen at devicePixelRatio 3
 * (1170 x 2532 device px), 39 CSS px tiles = 117 device px per tile. New towers are drawn DOWN from their 312 px
 * sprites (k = 0.375); today's machine and today's Future Pulse Laser (78 px sprites) and the board image
 * (78 px per tile) have to be drawn UP by 1.5, which is how they look on that phone today.
 */
export async function phoneScreen({ base = BASE_DEFAULT, dpr = 3 } = {}) {
  const { A, MA, M } = await mods();
  const board = await load(base, 'art/future/board.webp');
  const T = 39 * dpr, W = 390 * dpr, H = 844 * dpr, top = 120 * dpr;
  const [c, x] = canvas(W, H, '#0b0f14');
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  // the board: rows -0.5 .. 14.5 at T px per tile below a header
  x.drawImage(board, 0, 0, 780, 1170, 0, top, 10 * T, 15 * T);
  const bx = (cx) => cx * T, by = (cy) => top + (cy + 0.5) * T;
  const target = [4.6, 5.5];
  const towers = [];
  SPECS.forEach(([spec, name], i) => { towers.push({ c: 2 + i, r: 3, spec, sec: null, name }); towers.push({ c: 2 + i, r: 4, spec, sec: 'arc', name: name + ' + Arc' }); });
  SPECS.forEach(([spec], i) => { towers.push({ c: 2 + i, r: 6, spec, sec: i % 2 ? 'arc' : null, name: '' }); towers.push({ c: 2 + i, r: 9, spec, sec: i % 2 ? null : 'arc', name: '' }); });
  const arts = towers.map((t) => A.towerBoardArt('gunner', t.spec, t.sec));
  const imgs = await loadAll(base, [...new Set(arts.filter(Boolean).flatMap((a) => a.images))]);
  const machineImg = await load(base, MA.MACHINE_BOARD.future.image);
  const old = M.MANIFEST.future.towers.shooter, oldImg = await load(base, old.image);
  const items = towers.map((t, i) => ({ ...t, art: arts[i], gx: bx(t.c + 0.5), gy: by(t.r + 0.5) }));
  const cmp = [{ c: 7, r: 3, kind: 'machine', name: 'today: machine' }, { c: 7, r: 4, kind: 'old', name: 'today: Pulse Laser' }, { c: 7, r: 6, kind: 'machine', name: '' }, { c: 7, r: 9, kind: 'old', name: '' }]
    .map((t) => ({ ...t, gx: bx(t.c + 0.5), gy: by(t.r + 0.5) }));
  const face = (t) => A.towerFacing(target[0] - (t.c + 0.5), target[1] - (t.r + 0.5));
  for (const t of items) if (t.art) A.drawTowerShadow(x, t.art, imgs, t.gx, t.gy, T, face(t));
  const all = [...items, ...cmp].sort((a, b) => a.gy - b.gy || a.gx - b.gx);
  for (const t of all) {
    if (t.kind === 'machine') drawMachine(x, MA.MACHINE_BOARD, machineImg, t.gx, t.gy, T / 78, face(t));
    else if (t.kind === 'old') drawOldTower(x, old, oldImg, t.gx, t.gy, T / 78, face(t));
    else if (t.art) A.drawTower(x, t.art, imgs, t.gx, t.gy, T, face(t));
  }
  for (const t of all) if (t.name) label(x, t.name, t.gx - 15 * dpr, t.gy + 13 * dpr, 4.2 * dpr);
  label(x, 'iPhone 390 x 844 CSS px at DPR 3 (1170 x 2532 px), 39 CSS px tiles = 117 px', 12 * dpr, 40 * dpr, 6 * dpr);
  label(x, 'New Gunner towers: 312 px sprites drawn at k = 0.375. Right column: today\'s art (78 px, drawn x1.5).', 12 * dpr, 62 * dpr, 5 * dpr);
  return { c, crop: { x: bx(1.2), y: by(2.3), w: bx(7.4), h: 3.2 * T } };
}

export async function boardSheet(o = {}) { return (await phoneScreen(o)).c; }

/** 16 facings of one head at 1:1 (312 px per tile), two rows of eight, on a dark neutral ground. */
export async function facingsFull({ base = BASE_DEFAULT, spec = 'plain', secondary = null } = {}) {
  const { A } = await mods();
  const art = A.towerBoardArt('gunner', spec, secondary);
  const imgs = await loadAll(base, art.images);
  let l = 0, r = 0, t = 0, b = 0;
  for (let f = 0; f < 16; f++) for (const fr of [art.base.frame, art.head.frames[f], ...(art.hardware ? [art.hardware.frames[f]] : [])]) { l = Math.max(l, fr[4]); r = Math.max(r, fr[2] - fr[4]); t = Math.max(t, fr[5]); b = Math.max(b, fr[3] - fr[5]); }
  const cw = Math.ceil(l + r + 20), ch = Math.ceil(t + b + 50);
  const [c, x] = canvas(cw * 8, ch * 2 + 60, '#1b1f24');
  label(x, `Gunner ${SPECS.find((q) => q[0] === spec)[1]}${secondary ? ' + Arc' : ''}: the 16 facings at 1:1 (312 px per tile; index 0 = east, clockwise)`, 16, 40, 28);
  for (let f = 0; f < 16; f++) {
    const gx = (f % 8) * cw + 10 + l, gy = 60 + Math.floor(f / 8) * ch + 40 + t;
    A.drawTowerShadow(x, art, imgs, gx, gy, art.ppt, f);
    A.drawTower(x, art, imgs, gx, gy, art.ppt, f);
    label(x, String(f), (f % 8) * cw + 14, 60 + Math.floor(f / 8) * ch + 30, 24, '#9fb');
  }
  return c;
}

/** A large three-quarter picture of one tower (the portrait layers, 1536 px) on a dark neutral background. */
export async function ownerHead({ base = BASE_DEFAULT, spec = 'plain', secondary = null } = {}) {
  const { A } = await mods();
  const P = A.towerPortrait('gunner', spec, secondary);
  const [c, x] = canvas(P.w, P.h, '#16191d');
  const g = x.createRadialGradient(P.w / 2, P.h * 0.55, 40, P.w / 2, P.h * 0.55, P.w * 0.62);
  g.addColorStop(0, '#2a2f36'); g.addColorStop(1, '#121417'); x.fillStyle = g; x.fillRect(0, 0, P.w, P.h);
  for (const u of P.layers) x.drawImage(await load(base, u), 0, 0);
  label(x, `Gunner: ${SPECS.find((q) => q[0] === spec)[1]}${secondary ? ' + Arc mastery' : ''}`, 36, 64, 40);
  return c;
}

/** The pictures for the owner (owner-*.png). */
export async function owner(o = {}) {
  const out = {};
  const ph = await phoneScreen(o);
  out['owner-phone-dpr3.png'] = ph.c.toDataURL('image/png');
  const [cc, cx] = canvas(Math.round(ph.crop.w), Math.round(ph.crop.h));
  cx.drawImage(ph.c, ph.crop.x, ph.crop.y, ph.crop.w, ph.crop.h, 0, 0, ph.crop.w, ph.crop.h);
  out['owner-phone-crop-1to1.png'] = cc.toDataURL('image/png');
  for (const [spec] of SPECS) for (const sec of [null, 'arc']) out[`owner-head-${spec}${sec ? '+arc' : ''}.png`] = (await ownerHead({ ...o, spec, secondary: sec })).toDataURL('image/png');
  out['owner-facings-plain.png'] = (await facingsFull({ ...o, spec: 'plain' })).toDataURL('image/png');
  out['owner-facings-rapid+arc.png'] = (await facingsFull({ ...o, spec: 'rapid', secondary: 'arc' })).toDataURL('image/png');
  return out;
}

/** All 16 facings of every head, plain and with Arc, on a flat ground (k: scale of the 312 px sprites). */
export async function facingsSheet({ base = BASE_DEFAULT, k = 0.375 } = {}) {
  const { A } = await mods();
  const ppt = 312, cell = Math.round(ppt * 1.6 * k), rowH = Math.round(ppt * 1.4 * k);
  const rows = SPECS.flatMap(([spec, name]) => [[spec, null, name], [spec, 'arc', name + ' + Arc']]);
  const [c, x] = canvas(cell * 16 + 20, rows.length * rowH + 50, '#2b3138');
  const arts = rows.map(([s, sec]) => A.towerBoardArt('gunner', s, sec));
  const imgs = await loadAll(base, [...new Set(arts.filter(Boolean).flatMap((a) => a.images))]);
  label(x, 'Gunner heads at all 16 facings (index 0 = east, clockwise; 4 = south, 8 = west, 12 = north), drawn from the atlases at k = ' + k, 10, 28, 16);
  rows.forEach(([spec, sec, name], r) => {
    const art = arts[r]; if (!art) return;
    for (let f = 0; f < 16; f++) {
      const gx = 10 + cell * f + cell / 2, gy = 50 + r * rowH + rowH * 0.72;
      A.drawTowerShadow(x, art, imgs, gx, gy, ppt * k, f);
      A.drawTower(x, art, imgs, gx, gy, ppt * k, f);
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
  label(x, 'Portraits (1536 px layers, shown at ' + cell + ' px): base + head (+ hardware), drawn back to front', 10, 21, 15);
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
