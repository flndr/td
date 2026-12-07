// Review pictures of the tower RPG art, drawn ONLY from the baked images and the generated data, with 2D canvas
// calls as the game will (through src/rpg/art.ts). No WebGL: no bake lock needed. Every function takes the weapon,
// and where it matters the head (spec: 'plain' or a PATHS id) and the secondary (a weapon id or null).
//
//   bun art/rpg/bake.ts run /art/rpg/review.js owner '{"weapon":"cannon"}' --out <dir>
//        owner-head-<spec>[+<sec>].png (every head, plain and with each secondary that has hardware for it),
//        owner-facings-<spec>[+<sec>].png (the 16 facings at 1:1), owner-phone-dpr3.png, owner-phone-crop-1to1.png
//        options: specs: [...], secondaries: [...] (default: all with art), facings: [[spec, sec], ...],
//                 tight: false (full portrait canvas instead of the drawn box)
//   ... review.js ownerHead '{"weapon":"beam","spec":"focus","secondary":"arc"}'     one picture (returns a canvas;
//        through bake.ts use owner with specs/secondaries to get files)
//   ... review.js all '{"weapon":"railgun"}'      the older contact sheets (phone board, facings sheet, portraits)
// Browser page: art/rpg/review.html?weapon=<id> under vite (base '/').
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
  const T = await import('/art/rpg/tower.js?' + Date.now());
  return { A, MA, M, T };
}
/** [[spec, display name], ...] of a weapon: plain first, then its specializations (from its art module). */
async function specsOf(T, weapon) {
  const H = (await T.weaponModule(weapon)).HEADS;
  return Object.keys(H).map((k) => [k, H[k].name]);
}
async function secName(T, s) { return s ? (await T.secondaryModule(s)).NAME : ''; }
/** Secondaries that have baked hardware for weapon/spec (board or portrait). */
function secsWithArt(A, weapon, spec) {
  const keys = [...Object.keys(A.RPG_ART.board.hardware), ...Object.keys(A.RPG_ART.portrait.layers)];
  return [...new Set(keys.filter((k) => k.startsWith(`${weapon}/${spec}+`)).map((k) => k.split('+')[1]))].sort();
}
const fileKey = (spec, sec) => `${spec}${sec ? '+' + sec : ''}`;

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
 * A weapon's heads on the old Future board as an iPhone shows it: a 390 x 844 CSS px screen at devicePixelRatio 3
 * (1170 x 2532 device px), 39 CSS px tiles = 117 device px per tile. New towers are drawn DOWN from their 312 px
 * sprites (k = 0.375); today's machine and today's Future Pulse Laser (78 px sprites) and the board image
 * (78 px per tile) have to be drawn UP by 1.5, which is how they look on that phone today.
 * Rows 3 and 4: each head plain and with `secondary` (default: the first secondary with hardware on the plain head).
 */
export async function phoneScreen({ base = BASE_DEFAULT, dpr = 3, weapon = 'gunner', secondary } = {}) {
  const { A, MA, M, T } = await mods();
  const specs = await specsOf(T, weapon);
  const sec = secondary === undefined ? (secsWithArt(A, weapon, 'plain')[0] ?? null) : secondary;
  const sname = await secName(T, sec);
  const board = await load(base, 'art/future/board.webp');
  const TP = 39 * dpr, W = 390 * dpr, H = 844 * dpr, top = 120 * dpr;
  const [c, x] = canvas(W, H, '#0b0f14');
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  x.drawImage(board, 0, 0, 780, 1170, 0, top, 10 * TP, 15 * TP);
  const bx = (cx) => cx * TP, by = (cy) => top + (cy + 0.5) * TP;
  const target = [4.6, 5.5];
  const towers = [];
  specs.forEach(([spec, name], i) => {
    towers.push({ c: 2 + i, r: 3, spec, sec: null, name });
    if (sec) towers.push({ c: 2 + i, r: 4, spec, sec, name: `${name} + ${sname}` });
  });
  specs.forEach(([spec], i) => { towers.push({ c: 2 + i, r: 6, spec, sec: i % 2 ? sec : null, name: '' }); towers.push({ c: 2 + i, r: 9, spec, sec: i % 2 ? null : sec, name: '' }); });
  const arts = towers.map((t) => A.towerBoardArt(weapon, t.spec, t.sec));
  const imgs = await loadAll(base, [...new Set(arts.filter(Boolean).flatMap((a) => a.images))]);
  const machineImg = await load(base, MA.MACHINE_BOARD.future.image);
  const old = M.MANIFEST.future.towers.shooter, oldImg = await load(base, old.image);
  const items = towers.map((t, i) => ({ ...t, art: arts[i], gx: bx(t.c + 0.5), gy: by(t.r + 0.5) }));
  const cmp = [{ c: 7, r: 3, kind: 'machine', name: 'today: machine' }, { c: 7, r: 4, kind: 'old', name: 'today: Pulse Laser' }, { c: 7, r: 6, kind: 'machine', name: '' }, { c: 7, r: 9, kind: 'old', name: '' }]
    .map((t) => ({ ...t, gx: bx(t.c + 0.5), gy: by(t.r + 0.5) }));
  const face = (t) => A.towerFacing(target[0] - (t.c + 0.5), target[1] - (t.r + 0.5));
  for (const t of items) if (t.art) A.drawTowerShadow(x, t.art, imgs, t.gx, t.gy, TP, face(t));
  const all = [...items, ...cmp].sort((a, b) => a.gy - b.gy || a.gx - b.gx);
  for (const t of all) {
    if (t.kind === 'machine') drawMachine(x, MA.MACHINE_BOARD, machineImg, t.gx, t.gy, TP / 78, face(t));
    else if (t.kind === 'old') drawOldTower(x, old, oldImg, t.gx, t.gy, TP / 78, face(t));
    else if (t.art) A.drawTower(x, t.art, imgs, t.gx, t.gy, TP, face(t));
  }
  for (const t of all) if (t.name) label(x, t.name, t.gx - 15 * dpr, t.gy + 13 * dpr, 4.2 * dpr);
  label(x, 'iPhone 390 x 844 CSS px at DPR 3 (1170 x 2532 px), 39 CSS px tiles = 117 px', 12 * dpr, 40 * dpr, 6 * dpr);
  label(x, `New ${specs[0][1]} towers: 312 px sprites drawn at k = 0.375. Right column: today's art (78 px, drawn x1.5).`, 12 * dpr, 62 * dpr, 5 * dpr);
  return { c, crop: { x: bx(1.2), y: by(2.3), w: bx(7.4), h: 3.2 * TP } };
}
export async function boardSheet(o = {}) { return (await phoneScreen(o)).c; }

/** 16 facings of one head (and its secondary's hardware) at 1:1 (312 px per tile), two rows of eight. */
export async function facingsFull({ base = BASE_DEFAULT, weapon = 'gunner', spec = 'plain', secondary = null } = {}) {
  const { A, T } = await mods();
  const art = A.towerBoardArt(weapon, spec, secondary);
  if (!art) throw new Error(`no board art for ${weapon}/${spec}`);
  const imgs = await loadAll(base, art.images);
  const names = Object.fromEntries(await specsOf(T, weapon));
  let l = 0, r = 0, t = 0, b = 0;
  for (let f = 0; f < 16; f++) for (const fr of [art.base.frame, art.head.frames[f], ...(art.hardware ? [art.hardware.frames[f]] : [])]) { l = Math.max(l, fr[4]); r = Math.max(r, fr[2] - fr[4]); t = Math.max(t, fr[5]); b = Math.max(b, fr[3] - fr[5]); }
  const cw = Math.ceil(l + r + 20), ch = Math.ceil(t + b + 50);
  const [c, x] = canvas(cw * 8, ch * 2 + 60, '#1b1f24');
  label(x, `${names.plain} ${spec === 'plain' ? '' : names[spec]}${art.hardware ? ' + ' + await secName(T, secondary) : ''}: the 16 facings at 1:1 (312 px per tile; index 0 = east, clockwise)`, 16, 40, 28);
  for (let f = 0; f < 16; f++) {
    const gx = (f % 8) * cw + 10 + l, gy = 60 + Math.floor(f / 8) * ch + 40 + t;
    A.drawTowerShadow(x, art, imgs, gx, gy, art.ppt, f);
    A.drawTower(x, art, imgs, gx, gy, art.ppt, f);
    label(x, String(f), (f % 8) * cw + 14, 60 + Math.floor(f / 8) * ch + 30, 24, '#9fb');
  }
  return c;
}

/**
 * A large three-quarter picture of one tower (its 1536 px portrait layers) on a dark neutral background. With
 * tight (default) and a drawn box in the data, the picture is cropped to that box plus a margin, never scaled:
 * every pixel is a sprite pixel at 1:1 (at least 1200 px on the long side when the box allows it).
 */
export async function ownerHead({ base = BASE_DEFAULT, weapon = 'gunner', spec = 'plain', secondary = null, tight = true, minSide = 1200 } = {}) {
  const { A, T } = await mods();
  const P = A.towerPortrait(weapon, spec, secondary);
  if (!P) throw new Error(`no portrait for ${weapon}/${spec}`);
  let [cx, cy, cw, chh] = [0, 0, P.w, P.h];
  if (tight && P.box) {
    const m = 0.06 * P.w, side = Math.min(P.w, Math.max(minSide, P.box[2] + 2 * m, P.box[3] + 2 * m + 80));
    const mx = P.box[0] + P.box[2] / 2, my = P.box[1] + P.box[3] / 2 - 40;
    cx = Math.round(Math.min(P.w - side, Math.max(0, mx - side / 2))); cy = Math.round(Math.min(P.h - side, Math.max(0, my - side / 2))); cw = chh = Math.round(side);
  }
  const [c, x] = canvas(cw, chh, '#16191d');
  const g = x.createRadialGradient(cw / 2, chh * 0.55, 40, cw / 2, chh * 0.55, cw * 0.62);
  g.addColorStop(0, '#2a2f36'); g.addColorStop(1, '#121417'); x.fillStyle = g; x.fillRect(0, 0, cw, chh);
  for (const u of P.layers) x.drawImage(await load(base, u), cx, cy, cw, chh, 0, 0, cw, chh);
  const names = Object.fromEntries(await specsOf(T, weapon));
  const hw = P.layers.length > 2 ? await secName(T, secondary) : '';
  label(x, `${names.plain}: ${names[spec]}${hw ? ' + ' + hw + ' mastery' : ''}`, 36, 64, 40);
  return c;
}

/** The pictures for the owner (owner-*.png) for one weapon. */
export async function owner({ weapon = 'gunner', specs = null, secondaries = null, facings = null, phone = true, ...o } = {}) {
  const { A, T } = await mods();
  const all = (await specsOf(T, weapon)).map((s) => s[0]);
  const out = {};
  if (phone) {
    const ph = await phoneScreen({ ...o, weapon });
    out['owner-phone-dpr3.png'] = ph.c.toDataURL('image/png');
    const [cc, cx] = canvas(Math.round(ph.crop.w), Math.round(ph.crop.h));
    cx.drawImage(ph.c, ph.crop.x, ph.crop.y, ph.crop.w, ph.crop.h, 0, 0, ph.crop.w, ph.crop.h);
    out['owner-phone-crop-1to1.png'] = cc.toDataURL('image/png');
  }
  for (const spec of specs ?? all) {
    const secs = secondaries ?? secsWithArt(A, weapon, spec);
    for (const sec of [null, ...secs]) {
      if (!A.towerPortrait(weapon, spec, sec)) continue;
      out[`owner-head-${fileKey(spec, sec)}.png`] = (await ownerHead({ ...o, weapon, spec, secondary: sec })).toDataURL('image/png');
    }
  }
  const fl = facings ?? [['plain', null], ...(secsWithArt(A, weapon, 'plain').length ? [['plain', secsWithArt(A, weapon, 'plain')[0]]] : [])];
  for (const [spec, sec] of fl) if (A.towerBoardArt(weapon, spec, sec)) out[`owner-facings-${fileKey(spec, sec)}.png`] = (await facingsFull({ ...o, weapon, spec, secondary: sec })).toDataURL('image/png');
  return out;
}

/** All 16 facings of every head, plain and with one secondary, on a flat ground (k: scale of the 312 px sprites). */
export async function facingsSheet({ base = BASE_DEFAULT, weapon = 'gunner', secondary = 'arc', k = 0.375 } = {}) {
  const { A, T } = await mods();
  const specs = await specsOf(T, weapon), sname = await secName(T, secondary);
  const ppt = 312, cell = Math.round(ppt * 1.6 * k), rowH = Math.round(ppt * 1.4 * k);
  const rows = specs.flatMap(([spec, name]) => [[spec, null, name], ...(secondary ? [[spec, secondary, name + ' + ' + sname]] : [])]);
  const [c, x] = canvas(cell * 16 + 20, rows.length * rowH + 50, '#2b3138');
  const arts = rows.map(([s, sec]) => A.towerBoardArt(weapon, s, sec));
  const imgs = await loadAll(base, [...new Set(arts.filter(Boolean).flatMap((a) => a.images))]);
  label(x, `${specs[0][1]} heads at all 16 facings (index 0 = east, clockwise; 4 = south, 8 = west, 12 = north), drawn from the atlases at k = ` + k, 10, 28, 16);
  rows.forEach(([spec, sec, name], r) => {
    const art = arts[r]; if (!art) return;
    for (let f = 0; f < 16; f++) {
      const gx = 10 + cell * f + cell / 2, gy = 50 + r * rowH + rowH * 0.72;
      A.drawTowerShadow(x, art, imgs, gx, gy, ppt * k, f);
      A.drawTower(x, art, imgs, gx, gy, ppt * k, f);
      const m = art.head.muzzles[f]; x.fillStyle = '#ff3355'; for (const p of m) { x.fillRect(gx + p[0] * k - 1.5, gy + p[1] * k - 1.5, 3, 3); }
      if (r === 0) label(x, String(f), gx - 5, 46, 12, '#9fb');
    }
    label(x, name + (sec && !art.hardware ? ' (no hardware yet)' : ''), 14, 50 + r * rowH + 18, 14, '#ffd27a');
  });
  return c;
}

/** Portraits of every head, plain and with one secondary, from the registered layers (towerPortrait). */
export async function portraitSheet({ base = BASE_DEFAULT, weapon = 'gunner', secondary = 'arc', cell = 512 } = {}) {
  const { A, T } = await mods();
  const specs = await specsOf(T, weapon), sname = await secName(T, secondary);
  const rows = secondary ? 2 : 1;
  const [c, x] = canvas(cell * specs.length, cell * rows + 30, '#141a22');
  for (let r = 0; r < rows; r++) for (let i = 0; i < specs.length; i++) {
    const [spec, name] = specs[i];
    const P = A.towerPortrait(weapon, spec, r ? secondary : null);
    const X = i * cell, Y = 30 + r * cell;
    const g = x.createRadialGradient(X + cell / 2, Y + cell * 0.55, 10, X + cell / 2, Y + cell * 0.55, cell * 0.6);
    g.addColorStop(0, '#26364a'); g.addColorStop(1, '#141a22'); x.fillStyle = g; x.fillRect(X, Y, cell, cell);
    if (P) for (const u of P.layers) x.drawImage(await load(base, u), X, Y, cell, cell);
    label(x, name + (r ? ' + ' + sname : '') + (P ? (r && P.layers.length < 3 ? ' (no hardware yet)' : '') : ' (missing)'), X + 12, Y + 24, 18);
  }
  label(x, `Portraits (1536 px layers, shown at ${cell} px): base + head (+ hardware), drawn back to front`, 10, 21, 15);
  return c;
}

export async function all(o = {}) {
  const out = {};
  out['review-board-phone.png'] = (await boardSheet(o)).toDataURL('image/png');
  out['review-facings.png'] = (await facingsSheet(o)).toDataURL('image/png');
  out['review-portraits.png'] = (await portraitSheet(o)).toDataURL('image/png');
  return out;
}
