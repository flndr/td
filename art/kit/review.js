// Review sheets drawn ONLY from the baked atlases and manifest data (exactly what the game gets), so a
// sheet that looks right also proves the anchors, facings, muzzles and shadows are right.
//   bun art/bake.ts run /art/kit/review.js sheets '{"age":"modern"}'
// writes to the scratch folder: <age>-towers.png, <age>-turrets.png, <age>-units.png, <age>-board-390.png
import { PPT, ROLE, css } from './core.js';
import { createGround } from './terrain.js';

async function loadImg(url) {
  const im = new Image(); im.src = url; await im.decode(); return im;
}
const draw = (ctx, img, f, gx, gy, k = 1, s = 1) => ctx.drawImage(img, f[0], f[1], f[2], f[3], gx - f[4] * k * s, gy - f[5] * k * s, f[2] * k * s, f[3] * k * s);
function ring(ctx, x, y, r, color, k = 1) {
  ctx.save(); ctx.strokeStyle = color; ctx.globalAlpha = 0.6; ctx.lineWidth = 1.6 * k;
  ctx.beginPath(); ctx.ellipse(x, y, r * k, r * 0.766 * k, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
}
function label(ctx, x, y, t, size = 14) { ctx.save(); ctx.font = `600 ${size}px sans-serif`; ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 3; ctx.strokeText(t, x, y); ctx.fillText(t, x, y); ctx.restore(); }

export async function sheets({ age = 'modern', zoom = 3 } = {}) {
  const man = await (await fetch(`/art/.cache/${age}.json`, { cache: 'no-store' })).json();
  const src = (u) => '/public/' + u + '?' + Date.now();
  const out = {};
  const fams = Object.keys(man.towers || {});
  if (fams.length) {
    // 1. towers: each tower at 1x and at `zoom`x on its own patch of ground, with its role ring
    const cw = Math.round(1.4 * PPT * zoom), ch = Math.round(1.7 * PPT * zoom), small = 130;
    const cols = 4, rows = Math.ceil(fams.length / cols);
    const W = cols * cw, H = rows * (ch + small);
    const G = createGround({ W, H, ppt: PPT * zoom, ox: 0, oy: 0 }); G.base('grass');
    const c = G.canvas(), ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    for (let i = 0; i < fams.length; i++) {
      const t = man.towers[fams[i]], img = await loadImg(src(t.image));
      const cx = (i % cols) * cw + cw / 2, top = Math.floor(i / cols) * (ch + small);
      for (const [k, gy] of [[zoom, top + ch * 0.68], [1, top + ch + small * 0.62]]) {
        const gx = k === 1 ? cx : cx;
        ring(ctx, gx, gy, PPT * 0.47, css(ROLE[fams[i]]), k);
        const facing = 3;
        draw(ctx, img, t.shadow.frames[t.turret ? facing : 0], gx, gy, k, t.shadow.scale);
        draw(ctx, img, t.base, gx, gy, k);
        if (t.turret) draw(ctx, img, t.turret.frames[facing], gx, gy, k);
        if (t.idle) draw(ctx, img, t.idle.frames[0], gx, gy, k);
      }
      label(ctx, cx - cw / 2 + 8, top + 20, `${t.name} (${fams[i]}) ${(t.bytes / 1024).toFixed(0)} KB`);
    }
    out[`${age}-towers.png`] = c.toDataURL('image/png');
    // 2. turning parts: 16 facings at 1x and 2x, muzzles marked
    const turr = fams.filter((f) => man.towers[f].turret || man.towers[f].idle);
    const cell = 96, W2 = 16 * cell + 120, H2 = turr.length * (cell * 2 + 10);
    const G2 = createGround({ W: W2, H: H2, ppt: PPT * 2, ox: 0, oy: 0 }); G2.base('grass');
    const c2 = G2.canvas(), x2 = c2.getContext('2d');
    for (let r = 0; r < turr.length; r++) {
      const t = man.towers[turr[r]], img = await loadImg(src(t.image));
      const frames = t.turret ? t.turret.frames : t.idle.frames;
      label(x2, 6, r * (cell * 2 + 10) + 18, turr[r], 13);
      for (let i = 0; i < frames.length; i++) {
        const gx = 120 + i * cell + cell / 2, gy = r * (cell * 2 + 10) + cell * 1.45;
        draw(x2, img, t.shadow.frames[t.turret ? i : 0], gx, gy, 1, t.shadow.scale);
        draw(x2, img, t.base, gx, gy, 1); draw(x2, img, frames[i], gx, gy, 1);
        const mz = t.turret ? t.turret.muzzles[i] : t.muzzles;
        for (const [dx, dy] of mz || []) { x2.fillStyle = '#ff2d2d'; x2.fillRect(gx + dx - 1.5, gy + dy - 1.5, 3, 3); }
        x2.fillStyle = '#fff'; x2.fillRect(gx - 1, gy - 1, 2, 2);
      }
    }
    out[`${age}-turrets.png`] = c2.toDataURL('image/png');
  }
  if (man.units) {
    // 3. units: every kind, every facing, every walk frame, at 2x; plus a 1x row
    const img = await loadImg(src(man.units.image));
    const kinds = Object.keys(man.units.kinds);
    const cell = 64, k = 2;
    const W = 150 + 16 * cell, rowsH = kinds.map((kd) => { const u = man.units.kinds[kd]; return u.facings === 16 ? 2 * 70 : u.frames * 60; });
    const H = rowsH.reduce((a, b) => a + b, 0) + 40;
    const G = createGround({ W, H, ppt: PPT * k, ox: 0, oy: 0 }); G.base('grass');
    const c = G.canvas(), ctx = c.getContext('2d');
    let y = 20;
    for (let r = 0; r < kinds.length; r++) {
      const u = man.units.kinds[kinds[r]];
      label(ctx, 6, y + 24, kinds[r], 13); label(ctx, 6, y + 42, u.name, 11);
      const rowH = rowsH[r];
      if (u.facings === 16) {
        for (let f = 0; f < 16; f++) { const gx = 150 + f * cell + cell / 2, gy = y + rowH * 0.6; draw(ctx, img, u.shadow.frames[f], gx, gy, k * 0.5, u.shadow.scale); draw(ctx, img, u.sprites[f * u.frames], gx, gy, k * 0.5); }
      } else {
        for (let fr = 0; fr < u.frames; fr++) for (let f = 0; f < 8; f++) {
          const gx = 150 + f * cell * 2 + cell, gy = y + fr * 60 + 48;
          draw(ctx, img, u.shadow.frames[f], gx, gy, k, u.shadow.scale); draw(ctx, img, u.sprites[f * u.frames + fr], gx, gy, k);
        }
      }
      y += rowH;
    }
    out[`${age}-units.png`] = c.toDataURL('image/png');
  }
  if (man.boss) {
    const img = await loadImg(src(man.boss.image));
    const u = man.boss, cell = 150;
    const G = createGround({ W: 8 * cell, H: 2 * cell, ppt: PPT, ox: 0, oy: 0 }); G.base('grass');
    const c = G.canvas(), ctx = c.getContext('2d');
    for (let f = 0; f < 16; f++) { const gx = (f % 8) * cell + cell / 2, gy = Math.floor(f / 8) * cell + cell * 0.62; draw(ctx, img, u.shadow.frames[f], gx, gy, 1, u.shadow.scale); draw(ctx, img, u.sprites[f * u.frames], gx, gy, 1); }
    out[`${age}-boss.png`] = c.toDataURL('image/png');
  }
  if (man.board) {
    const img = await loadImg(src(man.board.image));
    const c = document.createElement('canvas'); c.width = 390; c.height = 585;
    const ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, 0, 0, 390, 585);
    out[`${age}-board-390.png`] = c.toDataURL('image/png');
    const c3 = document.createElement('canvas'); c3.width = 780; c3.height = 1170; c3.getContext('2d').drawImage(img, 0, 0);
    out[`${age}-board.png`] = c3.toDataURL('image/png');
  }
  return out;
}
