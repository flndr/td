// Runtime proof: draws a busy board purely from public/art/ and src/art/manifest.ts with 2D canvas
// calls. Knows nothing about three.js. This is the reference for the game's renderer.
//   /art/preview/index.html?age=modern&n=400&w=390&freeze=0&bench=0
//   age: which age; n: number of units; w: CSS width (390 = phone, 780 = 1:1); freeze=1 stops time
//   (for screenshots); bench=N measures N frames and writes window.previewStats.
import { MANIFEST, facingIndex, FAMILIES } from '../../src/art/manifest.ts';
import { buildPath } from '../../src/path.ts';

const q = new URLSearchParams(location.search);
const AGE = q.get('age') || 'modern';
const N = +(q.get('n') || 400);
const CSSW = +(q.get('w') || 390);
const FREEZE = q.get('freeze') === '1';
const T0 = +(q.get('t') || 12);
const PPT = 78;

const art = MANIFEST[AGE] || (await import(/* @vite-ignore */ `../../src/art/ages/${AGE}.ts`))[AGE + 'Partial'];
const hud = document.getElementById('hud');
if (!art) { hud.textContent = `age ${AGE} has not been baked`; throw new Error('no art'); }

// image URLs in the manifest are relative to the game page, which sits next to public/art/ (site root here)
const base = new URL('/', location.href);
const imgs = new Map();
function load(url) {
  if (!imgs.has(url)) imgs.set(url, new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = new URL(url, base).href; }));
  return imgs.get(url);
}

const canvas = document.getElementById('c');
const W = art.board.w, H = art.board.h;
canvas.width = W; canvas.height = H;
canvas.style.width = CSSW + 'px'; canvas.style.height = Math.round(CSSW * H / W) + 'px';
const ctx = canvas.getContext('2d');
const [ox, oy] = art.board.origin; // board pixel of tile corner (0, 0)
const bx = (x) => ox + x * PPT, by = (y) => oy + y * PPT;

// draw a frame [x, y, w, h, ax, ay] with its anchor at board pixel (gx, gy); s = sheet scale (shadows: 2)
function drawFrame(img, f, gx, gy, s = 1) {
  ctx.drawImage(img, f[0], f[1], f[2], f[3], Math.round(gx - f[4] * s), Math.round(gy - f[5] * s), f[2] * s, f[3] * s);
}

const path = buildPath();
const boardImg = await load(art.board.image);
const unitImg = await load(art.units.image);
const bossImg = await load(art.boss.image);

// towers on the standard showcase tiles
const SHOW = [['shooter', 2, 3], ['shooter', 6, 7], ['bombard', 4, 3], ['bombard', 3, 9], ['snare', 6, 3], ['snare', 5, 10], ['treasury', 9, 7], ['marksman', 3, 6], ['rally', 5, 6], ['plague', 6, 9], ['storm', 2, 10]];
const ROLE = { shooter: '#29E0FF', bombard: '#5B8CFF', snare: '#A8E6FF', storm: '#B38CFF', marksman: '#3DFFC8', plague: '#9BFF3D', rally: '#E8F0FF', treasury: '#FFD23F' };
const towers = [];
for (const [fam, c, r] of SHOW) {
  const form = art.towers[fam] || art.towers[FAMILIES.find((f) => art.towers[f])];
  if (!form) continue;
  towers.push({ fam, form, img: await load(form.image), x: c + 0.5, y: r + 0.5, facing: 4, spin: 0, cool: 0, flash: 0, target: null, range: fam === 'marksman' ? 4.5 : fam === 'bombard' ? 3.2 : 2.6 });
}

// units: a mix of kinds walking the lane
const MIX = [['mite', 30], ['runner', 10], ['swarmling', 22], ['brute', 9], ['shield', 10], ['splitter', 5], ['healer', 8]];
const SPEED = { mite: 0.9, runner: 1.9, swarmling: 1.3, brute: 0.6, shield: 0.75, splitter: 0.8, healer: 0.9, champion: 0.55, boss: 0.4 };
let seed = 12345; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const total = MIX.reduce((s, m) => s + m[1], 0);
const units = [];
for (let i = 0; i < N; i++) {
  let v = rnd() * total, kind = 'mite';
  for (const [k, w] of MIX) { if (v < w) { kind = k; break; } v -= w; }
  units.push({ kind, d: rnd() * path.len, off: (rnd() - 0.5) * 0.42, x: 0, y: 0, hx: 1, hy: 0 });
}
units.push({ kind: 'champion', d: path.len * 0.3, off: 0, x: 0, y: 0, hx: 1, hy: 0 });
units.push({ kind: 'boss', d: path.len * 0.55, off: 0, x: 0, y: 0, hx: 1, hy: 0, hp: 0.68 });
const pp = { x: 0, y: 0, hx: 0, hy: 0 };

function unitSheet(u) { return u.kind === 'boss' ? [art.boss, bossImg] : [art.units.kinds[u.kind], unitImg]; }

function update(t, dt) {
  for (const u of units) {
    u.d += SPEED[u.kind] * dt;
    if (u.d > path.len) u.d -= path.len;
    path.at(u.d, u.off, pp);
    u.x = pp.x; u.y = pp.y; u.hx = pp.hx; u.hy = pp.hy;
  }
  for (const tw of towers) {
    tw.flash = Math.max(0, tw.flash - dt);
    if (tw.form.turret?.spin) { tw.spin = (tw.spin + dt * 6) % 16; tw.facing = Math.floor(tw.spin); continue; }
    let best = null, bd = tw.range;
    for (const u of units) { const d = Math.hypot(u.x - tw.x, u.y - tw.y); if (d < bd) { bd = d; best = u; } }
    tw.target = best;
    if (best && tw.form.turret) tw.facing = facingIndex(best.x - tw.x, best.y - tw.y, 16);
    tw.cool -= dt;
    if (best && tw.cool <= 0) { tw.cool = tw.fam === 'shooter' ? 0.12 : tw.fam === 'marksman' ? 1.2 : 0.7; tw.flash = 0.06; }
  }
}

function render(t) {
  ctx.drawImage(boardImg, 0, 0);
  // 1. ground shadows of everything
  for (const tw of towers) {
    const sh = tw.form.shadow;
    drawFrame(tw.img, sh.frames[tw.form.turret ? tw.facing : 0], bx(tw.x), by(tw.y), sh.scale);
  }
  for (const u of units) {
    const [k, img] = unitSheet(u);
    const f = facingIndex(u.hx, u.hy, k.facings);
    drawFrame(img, k.shadow.frames[f], bx(u.x), by(u.y), k.shadow.scale);
  }
  // 2. role rings (the renderer's own 2D)
  ctx.lineWidth = 2;
  for (const tw of towers) {
    ctx.strokeStyle = ROLE[tw.fam]; ctx.globalAlpha = 0.55;
    ctx.beginPath(); ctx.ellipse(bx(tw.x), by(tw.y), 0.47 * PPT, 0.47 * 0.766 * PPT, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // 3. standing sprites sorted north to south
  const list = [];
  for (const tw of towers) list.push(tw);
  for (const u of units) list.push(u);
  list.sort((a, b) => a.y - b.y);
  for (const o of list) {
    if (o.form) {
      const F = o.form, gx = bx(o.x), gy = by(o.y);
      drawFrame(o.img, F.base, gx, gy);
      if (F.turret) drawFrame(o.img, F.turret.frames[o.facing], gx, gy);
      else if (F.idle) drawFrame(o.img, F.idle.frames[Math.floor(t * F.idle.fps) % F.idle.frames.length], gx, gy);
    } else {
      const [k, img] = unitSheet(o);
      const f = facingIndex(o.hx, o.hy, k.facings);
      const fr = k.frames > 1 ? Math.floor(o.d / k.stride * k.frames) % k.frames : 0;
      drawFrame(img, k.sprites[f * k.frames + fr], bx(o.x), by(o.y));
      if (o.kind === 'boss') {
        const x = bx(o.x), y = by(o.y) - k.top - 10;
        ctx.fillStyle = 'rgba(15,15,15,0.8)'; ctx.fillRect(x - 40, y - 4, 80, 8);
        ctx.fillStyle = '#d8312a'; ctx.fillRect(x - 39, y - 3, 78 * o.hp, 6);
      }
    }
  }
  // 4. effects: muzzle flashes and tracers from the manifest's muzzle points
  ctx.globalCompositeOperation = 'lighter';
  for (const tw of towers) {
    if (!tw.target || tw.flash <= 0) continue;
    const mz = tw.form.turret ? tw.form.turret.muzzles[tw.facing] : tw.form.muzzles;
    if (!mz) continue;
    for (const [dx, dy] of mz) {
      const x = bx(tw.x) + dx, y = by(tw.y) + dy;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 9);
      g.addColorStop(0, 'rgba(255,250,210,1)'); g.addColorStop(1, 'rgba(255,140,30,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
      if (tw.fam === 'shooter' || tw.fam === 'marksman' || tw.fam === 'storm') {
        ctx.strokeStyle = tw.fam === 'storm' ? 'rgba(200,170,255,0.9)' : 'rgba(255,220,150,0.8)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(bx(tw.target.x), by(tw.target.y) - 10); ctx.stroke();
      }
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}

let last = performance.now(), t = T0;
const times = [];
update(t, 0);
const bench = +(q.get('bench') || 0);
function frame(now) {
  const dt = FREEZE ? 0 : Math.min(0.05, (now - last) / 1000);
  last = now; t += dt;
  update(t, dt);
  const a = performance.now();
  render(t);
  times.push(performance.now() - a);
  if (times.length > 120) times.shift();
  const avg = times.reduce((s, v) => s + v, 0) / times.length;
  hud.textContent = `${art.name}: ${units.length} units, draw ${avg.toFixed(2)} ms/frame`;
  if (bench && times.length >= bench) {
    const sorted = [...times].sort((x, y) => x - y);
    window.previewStats = { units: units.length, frames: times.length, avg, median: sorted[sorted.length >> 1], p95: sorted[Math.floor(sorted.length * 0.95)] };
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.previewReady = true;
