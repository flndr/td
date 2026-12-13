// The lane engine of the preview pages (src/site/preview/): a tower on a piece of the game's board fires at enemies
// walking the lane, one staged scene per variation, and the picker that shows one variation at a time.
// Plain browser JavaScript, inlined into the page by layout.ts right after `const LANE = {...}`, which carries:
//   id          the preview's id (the chosen variation is remembered under '<id>-variation')
//   colour      { core, main, deep }: the glow; stormTint: the glow of fan shots
//   board       { src, rect: [x, y, w, h] in the board image, tiles: [w, h] }: the piece of the game's board
//   tower       { at: [x, y] tiles, base, heads: { <head>: cut atlas, frames, shadows, muzzles, grounds } }
//   laneY       the lane's row, in tiles from the top of the piece
//   units       { <kind>: the game's atlas, the frames walking west, the shadow, ppt, stride, top, radius }
//   kinds       { <kind>: { speed (tiles a second), bar (health bar width, tiles), r (size factor), cloak } }
//   scenes      { <variation>: { head, rate, speed, range, dmg, kind: 'shot' | 'lance' | 'orb' | 'fan', ...,
//                 spawn: [[time, kind, lane offset]], hp: { <kind>: [health, shield, armour factor] } } }
//   words       { disrupted }: the word over an enemy whose shield cannot come back
// The scenes are staged: their numbers are chosen to read well, not the game's. What each shot kind does (a shot,
// a charged lance, a lobbed orb that leaves a field, a fan of small shots with a blast) is here; a new kind of
// shot is a new case in fire(), step() and drawShot().
const TAU = Math.PI * 2;
const RM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const SHIELD_FILL = '#5CB8FF', SHIELD_RIM = '#BDEBFF', CLOAK = '#DCE8F4';
const C = LANE.colour, CS = LANE.stormTint;
const store = (() => { try { const s = window.localStorage; s.setItem('_t', '1'); s.removeItem('_t'); return s; } catch (e) { return null; } })();

const imgs = {};
function load(src) {
  if (!imgs[src]) {
    const im = new Image();
    im.src = src;
    im.ready = new Promise((res) => { if (im.complete && im.naturalWidth) res(); else { im.onload = () => res(); im.onerror = () => res(); } });
    imgs[src] = im;
  }
  return imgs[src];
}
function rgba(h, a) { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
function mk(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; }
function glow(t) {
  const c = mk(128, 128), g = c.getContext('2d'), r = 64;
  const gr = g.createRadialGradient(r, r, 0, r, r, r);
  gr.addColorStop(0, rgba(t.core, 1)); gr.addColorStop(0.12, rgba(t.core, 0.9)); gr.addColorStop(0.3, rgba(t.main, 0.55));
  gr.addColorStop(0.6, rgba(t.deep, 0.18)); gr.addColorStop(1, rgba(t.deep, 0));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return c;
}
function halo(t) {
  const c = mk(128, 128), g = c.getContext('2d'), r = 64;
  const gr = g.createRadialGradient(r, r, 0, r, r, r);
  gr.addColorStop(0, rgba(t.main, 0.55)); gr.addColorStop(0.45, rgba(t.deep, 0.25)); gr.addColorStop(1, rgba(t.deep, 0));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return c;
}
const GL = glow(C), GS = glow(CS), HL = halo(C), GW = glow({ core: '#FFFFFF', main: '#FFF4E8', deep: '#8AA4C8' });
const GD = glow({ core: '#E8EEF8', main: '#8C96A8', deep: '#3A4250' });
function put(g, spr, x, y, d, a) { if (a !== undefined) g.globalAlpha = a; g.drawImage(spr, x - d / 2, y - d / 2, d, d); }
function whiteOf(im) {
  const c = mk(im.naturalWidth, im.naturalHeight), g = c.getContext('2d');
  g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  return c;
}
function blit(g, im, f, X, Y, k) { g.drawImage(im, f[0], f[1], f[2], f[3], X - f[4] * k, Y - f[5] * k, f[2] * k, f[3] * k); }
const clamp01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
// a small fixed random, so every loop is the same film
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// ---- the scenes, one per variation (LANE.scenes)
const U = LANE.units, CFG = LANE.scenes, KIND = LANE.kinds;

class Lane {
  constructor(fig) {
    this.id = fig.dataset.v; this.cfg = CFG[this.id];
    this.fig = fig; this.cv = fig.querySelector('canvas'); this.g = this.cv.getContext('2d');
    this.btn = fig.querySelector('.playbtn');
    this.head = LANE.tower.heads[this.cfg.head];
    this.playing = !RM; this.visible = false; this.ok = false;
    this.btn.addEventListener('click', () => this.toggle());
    const need = [LANE.board.src];
    if (this.head) need.push(this.head.src, this.head.sh);
    if (LANE.tower.base) need.push(LANE.tower.base.src);
    const kinds = new Set(this.cfg.spawn.map((s) => s[1]));
    this.kinds = [...kinds];
    for (const k of kinds) need.push(U[k].src, U[k].sh);
    this.ready = Promise.all(need.map((s) => load(s).ready)).then(() => {
      this.white = {};
      for (const k of kinds) this.white[k] = whiteOf(imgs[U[k].src]);
      this.ok = true; this.resize(); this.reset();
      if (!this.playing) this.still(); else this.draw();
      this.syncBtn(); kick();
    });
    new ResizeObserver(() => { if (this.ok) { this.resize(); if (!this.playing) this.draw(); } }).observe(this.cv);
    new IntersectionObserver((es) => { this.visible = es[es.length - 1].isIntersecting; kick(); }, { rootMargin: '40px' }).observe(this.cv);
  }
  resize() {
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const w = Math.max(200, Math.round(this.cv.clientWidth * dpr)), h = Math.round(w * LANE.board.tiles[1] / LANE.board.tiles[0]);
    if (this.cv.width === w && this.bd) return;
    this.cv.width = w; this.cv.height = h; this.dpr = dpr;
    this.S = w / LANE.board.tiles[0];
    this.bd = mk(w, h);
    const b = this.bd.getContext('2d'); b.imageSmoothingQuality = 'high';
    const r = LANE.board.rect; b.drawImage(imgs[LANE.board.src], r[0], r[1], r[2], r[3], 0, 0, w, h);
  }
  toggle() {
    this.playing = !this.playing;
    if (this.playing && this.loopDone) this.reset();
    this.syncBtn(); kick();
  }
  syncBtn() {
    this.btn.textContent = this.playing ? 'Pause' : 'Play';
    this.btn.setAttribute('aria-label', this.playing ? 'Pause the demonstration' : 'Play the demonstration');
    this.btn.classList.toggle('big', !this.playing);
  }
  reset() {
    this.t = 0; this.es = []; this.shots = []; this.fx = []; this.fields = []; this.si = 0; this.nid = 1; this.endAt = -1;
    this.tw = { a: Math.PI / 2, cd: 0.4, rec: 0, gat: -1, bar: 0, tgt: null, flashT: -9 };
    this.r = rng(11);
  }
  still() { this.reset(); const dt = 1 / 60; for (let i = 0; i < this.cfg.still * 60; i++) this.step(dt); this.draw(); }

  // ---------------------------------------------------------------- the staged fight
  spawn(kind, dy) {
    const h = this.cfg.hp[kind], u = U[kind];
    const K = KIND[kind] || {};
    const e = { id: this.nid++, kind, x: LANE.board.tiles[0] + 0.5, y: LANE.laneY + dy, v: K.speed || 0.7, hp: h[0], max: h[0], sh: h[1], msh: h[1], arm: h[2],
      dis: -9, last: -9, magT: -9, flash: 0, dead: -1, walk: this.r() * 2, inF: 0, cl: K.cloak ? this.r() * 1.2 : 0,
      H: (u.top / u.ppt) * 1.6, R: Math.max(0.22, (u.radius / u.ppt) * 1.6 * 0.5) * (K.r || 1) };
    this.es.push(e);
  }
  hidden(e) { if (!(KIND[e.kind] || {}).cloak) return 0; const p = (this.t + e.cl) % 4.2; return p < 1.8 ? 0 : p < 2.2 ? 1 : 2; } // 0 shown, 1 warning, 2 hidden
  tower() { const a = LANE.tower.at; return { x: a[0], y: a[1] }; }
  muzzle(f, i) {
    const h = this.head, m = h.muzzles[f], gr = h.grounds[f], j = i % m.length, P = LANE.tower.at;
    return { x: P[0] + gr[j][0] / h.ppt, y: P[1] + gr[j][1] / h.ppt, z: (gr[j][1] - m[j][1]) / h.ppt };
  }
  facing() { let f = Math.round(this.tw.a / (TAU / 16)); f = ((f % 16) + 16) % 16; if (f > 8) f = f > 12 ? 0 : 8; return f; }
  lead(px, py, e, s) {
    const dx = e.x - px, dy = e.y - py, vx = -e.v;
    const a = vx * vx - s * s, b = 2 * dx * vx, c = dx * dx + dy * dy;
    const d = b * b - 4 * a * c; if (d < 0) return null;
    const r = Math.sqrt(d), t1 = (-b - r) / (2 * a), t2 = (-b + r) / (2 * a);
    const t = t1 > 0 && t2 > 0 ? Math.min(t1, t2) : Math.max(t1, t2);
    return t > 0 ? { x: e.x + vx * t, y: e.y, t } : null;
  }
  pick() {
    const T = this.tower(), cf = this.cfg;
    let best = null, bs = null;
    for (const e of this.es) {
      if (e.dead >= 0 || this.hidden(e) === 2 || e.x > Math.min(LANE.board.tiles[0] - 0.15, cf.reach || 99)) continue;
      if (Math.hypot(e.x - T.x, e.y - T.y) > cf.range) continue;
      if (!best || e.x < best.x) best = e;
      if (e.sh > 0 && (!bs || e.x < bs.x)) bs = e;
    }
    return (cf.kind === 'shot' || cf.kind === 'lance') && bs ? bs : best; // Shielded, else First
  }
  hit(e, dmg, big) {
    const cf = this.cfg, now = this.t;
    if (e.dead >= 0) return;
    e.flash = 1;
    if (e.sh > 0 && cf.mult) {
      const s = dmg * cf.mult; e.magT = now; e.last = now;
      if (s >= e.sh) {
        e.sh = 0; e.dis = now + cf.dis;
        const n = big ? 8 : 6;
        for (let i = 0; i < n; i++) { const a = (i / n) * TAU + this.r() * 0.5; this.fx.push({ k: 'shard', x: e.x, y: e.y, z: e.H * 0.48, a, rx: e.R * 1.05, ry: e.H * 0.62, t0: now, d: 0.3, s: big ? 1 : 0.7 }); }
        this.fx.push({ k: 'break', x: e.x, y: e.y, z: e.H * 0.48, t0: now, d: 0.25, e });
      } else e.sh -= s;
      return;
    }
    e.hp -= dmg * e.arm; e.last = now;
    if (e.hp <= 0) this.kill(e);
  }
  kill(e) {
    e.hp = 0; e.dead = this.t;
    this.fx.push({ k: 'die', x: e.x, y: e.y, z: e.H * 0.4, t0: this.t, d: 0.45, s: e.H });
    for (let i = 0; i < 5; i++) this.fx.push({ k: 'spark', x: e.x, y: e.y, z: e.H * 0.4, vx: (this.r() - 0.5) * 1.4, vz: 0.6 + this.r() * 0.9, t0: this.t, d: 0.4 + this.r() * 0.2 });
  }
  fire(e) {
    const cf = this.cfg, tw = this.tw, f = this.facing();
    const m = this.muzzle(f, tw.bar++);
    tw.rec = 1; tw.flashT = this.t; tw.fx = m;
    if (cf.kind === 'fan') {
      const L = this.lead(m.x, m.y, e, cf.speed) || e;
      const a0 = Math.atan2(L.y - m.y, L.x - m.x);
      for (let i = 0; i < cf.fan; i++) {
        const a = a0 + ((i - (cf.fan - 1) / 2) * cf.spread * Math.PI) / 180;
        this.shots.push({ k: 'fan', x: m.x, y: m.y, z0: m.z, z: m.z, vx: Math.cos(a) * cf.speed, vy: Math.sin(a) * cf.speed, d: 0, t0: this.t });
      }
      return;
    }
    const L = this.lead(m.x, m.y, e, cf.speed);
    if (!L) return;
    const T = Math.hypot(L.x - m.x, L.y - m.y) / cf.speed;
    this.shots.push({ k: cf.kind, x0: m.x, y0: m.y, z0: m.z, x1: L.x, y1: L.y, z1: cf.kind === 'orb' ? 0 : e.H * 0.45, t0: this.t, T, e, x: m.x, y: m.y, z: m.z });
  }
  step(dt) {
    const cf = this.cfg, tw = this.tw;
    this.t += dt; const now = this.t;
    while (this.si < cf.spawn.length && cf.spawn[this.si][0] <= now) { const s = cf.spawn[this.si++]; this.spawn(s[1], s[2]); }
    // enemies walk
    for (const e of this.es) {
      if (e.dead >= 0) continue;
      e.x -= e.v * dt; e.walk += e.v * dt; e.flash = Math.max(0, e.flash - dt * 6); e.inF = Math.max(0, e.inF - dt * 4);
      if (e.msh > 0 && e.sh < e.msh && now > Math.max(e.dis, e.last + 1)) e.sh = Math.min(e.msh, e.sh + e.msh * dt / 1.2);
    }
    // fields: the strongest counts; they burn hidden enemies too
    for (const F of this.fields) {
      if (now - F.t0 > cf.fieldT) continue;
      for (const e of this.es) {
        if (e.dead >= 0 || e.hit === now) continue;
        if (Math.hypot(e.x - F.x, (e.y - F.y) * 1.2) < F.r + 0.08) { e.hit = now; e.inF = 1; e.hp -= cf.fieldDps * dt; e.last = now; if (e.hp <= 0) this.kill(e); }
      }
    }
    this.fields = this.fields.filter((F) => now - F.t0 < cf.fieldT + 0.25);
    // the tower turns and fires
    const tgt = this.pick(); tw.tgt = tgt;
    tw.cd -= dt; tw.rec = Math.max(0, tw.rec - dt * 9);
    if (tgt) {
      const T = this.tower();
      const L = this.lead(T.x, T.y, tgt, cf.speed) || tgt;
      const want = Math.atan2(L.y - T.y, L.x - T.x);
      let d = want - tw.a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU;
      tw.a += Math.sign(d) * Math.min(Math.abs(d), 7 * dt);
      const aligned = Math.abs(d) < 0.22;
      if (cf.gather) {
        if (tw.gat < 0 && tw.cd <= cf.gather && aligned) tw.gat = now;
        if (tw.gat >= 0 && now - tw.gat >= cf.gather) { this.fire(tgt); tw.gat = -1; tw.cd = 1 / cf.rate; }
      } else if (tw.cd <= 0 && aligned) { this.fire(tgt); tw.cd = 1 / cf.rate; }
    } else if (tw.gat >= 0 && now - tw.gat > cf.gather) tw.gat = -1;
    // shots
    const keep = [];
    for (const s of this.shots) {
      if (s.k === 'fan') {
        s.x += s.vx * dt; s.y += s.vy * dt; s.d += cf.speed * dt; s.z = s.z0 + (0.2 - s.z0) * clamp01(s.d / 1.4);
        if (s.fade !== undefined) { if (now - s.fade < 0.15) keep.push(s); continue; }
        let hitE = null;
        for (const e of this.es) if (e.dead < 0 && Math.hypot(e.x - s.x, (e.y - s.y) * 1.3) < 0.2) { hitE = e; break; }
        if (hitE) {
          this.hit(hitE, cf.dmg);
          for (const o of this.es) if (o !== hitE && o.dead < 0 && Math.hypot(o.x - s.x, o.y - s.y) < cf.blastR) this.hit(o, cf.dmg * cf.blast);
          this.fx.push({ k: 'puff', x: s.x, y: s.y, z: s.z, t0: now, d: 0.12 });
          for (let i = 0; i < 3 + (this.r() < 0.5 ? 1 : 0); i++) this.fx.push({ k: 'spark', x: s.x, y: s.y, z: s.z, vx: (this.r() - 0.5) * 1.6, vz: 0.3 + this.r() * 0.8, t0: now, d: 0.3, c: 1 });
          continue;
        }
        if (Math.hypot(s.x - LANE.tower.at[0], s.y - LANE.tower.at[1]) > cf.range) s.fade = now;
        keep.push(s); continue;
      }
      const u = (now - s.t0) / s.T;
      if (u >= 1) {
        const e = s.e;
        if (s.k === 'orb') {
          if (e.dead < 0 && Math.hypot(e.x - s.x1, e.y - s.y1) < 0.4) this.hit(e, cf.dmg);
          this.fields.push({ x: s.x1, y: s.y1, t0: now, r: cf.fieldR, sp: this.r() * TAU });
          this.fx.push({ k: 'splash', x: s.x1, y: s.y1, z: 0, t0: now, d: 0.15, r: cf.fieldR });
        } else if (e.dead < 0 && Math.hypot(e.x - s.x1, e.y - s.y1) < 0.4) {
          const big = s.k === 'lance';
          this.fx.push({ k: 'impact', x: e.x, y: e.y, z: s.z1, t0: now, d: big ? 0.25 : 0.15, big });
          this.hit(e, cf.dmg, big);
        }
        continue;
      }
      s.x = s.x0 + (s.x1 - s.x0) * u; s.y = s.y0 + (s.y1 - s.y0) * u;
      s.z = s.z0 + (s.z1 - s.z0) * u + (s.k === 'orb' ? 4 * 0.6 * u * (1 - u) : 0);
      keep.push(s);
    }
    this.shots = keep;
    this.fx = this.fx.filter((f) => now - f.t0 < f.d);
    this.es = this.es.filter((e) => (e.dead < 0 || now - e.dead < 0.45) && e.x > -0.8);
    // the loop
    if (this.si >= cf.spawn.length && !this.es.length && !this.shots.length && !this.fields.length) {
      if (this.endAt < 0) this.endAt = now;
      if (now - this.endAt > 0.7) this.reset();
    }
  }

  // ---------------------------------------------------------------- drawing
  draw() {
    if (!this.ok) return;
    const g = this.g, S = this.S, now = this.t, cf = this.cfg, tw = this.tw;
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(this.bd, 0, 0);
    const X = (x) => x * S, Y = (y, z) => (y - (z || 0)) * S;
    // fields on the ground
    for (const F of this.fields) this.drawField(g, F, X(F.x), Y(F.y));
    // shadows: the tower, then the units
    const P = LANE.tower.at, gx = X(P[0]), gy = Y(P[1]), f = this.facing(), h = this.head;
    if (h) { const kk = S / h.ppt; blit(g, imgs[h.sh], h.shadows[f], gx, gy, kk * h.shScale); }
    const es = this.es.slice().sort((a, b) => a.y - b.y);
    for (const e of es) {
      const u = U[e.kind], k = (S / u.ppt) * 1.6;
      g.globalAlpha = (e.dead >= 0 ? 1 - (now - e.dead) / 0.45 : 1) * (this.hidden(e) === 2 ? 0.3 : 1);
      blit(g, imgs[u.sh], u.shadow, X(e.x), Y(e.y), k * u.shScale);
    }
    g.globalAlpha = 1;
    // the tower: base, head (with a small recoil), the Lance's gathering glow
    if (LANE.tower.base) { const b = LANE.tower.base; blit(g, imgs[b.src], b.frame, gx, gy, S / b.ppt); }
    if (h) {
      const r = tw.rec * cf.recoil * S;
      blit(g, imgs[h.src], h.frames[f], gx - Math.cos(tw.a) * r, gy - Math.sin(tw.a) * r * 0.7, S / h.ppt);
    }
    g.globalCompositeOperation = 'lighter';
    if (tw.gat >= 0 && h) {
      const q = clamp01((now - tw.gat) / cf.gather), m = this.muzzle(f, tw.bar);
      put(g, HL, X(m.x), Y(m.y, m.z), S * (0.3 + 0.7 * q), 0.6 + 0.4 * q);
      put(g, GL, X(m.x), Y(m.y, m.z), S * (0.15 + 0.5 * q), 0.9);
    }
    if (now - tw.flashT < 0.09 && tw.fx) {
      const m = tw.fx, q = 1 - (now - tw.flashT) / 0.09, d = cf.kind === 'fan' ? 0.9 : cf.kind === 'lance' ? 0.7 : 0.45;
      put(g, GL, X(m.x), Y(m.y, m.z), S * d * (0.6 + 0.4 * q), q);
    }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    // enemies
    for (const e of es) this.drawEnemy(g, e, X(e.x), Y(e.y));
    // shots and effects
    g.globalCompositeOperation = 'lighter';
    for (const s of this.shots) this.drawShot(g, s, X, Y);
    for (const fx of this.fx) this.drawFx(g, fx, X, Y);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    for (const e of es) if (e.dead < 0) this.drawBar(g, e, X(e.x), Y(e.y));
  }
  drawField(g, F, x, y) {
    const S = this.S, now = this.t, age = now - F.t0, life = this.cfg.fieldT, R = F.r * S;
    let a = 1;
    if (age > life) a = 1 - (age - life) / 0.2;
    a = clamp01(a);
    const warn = age > life - 0.5 && age <= life ? (Math.floor(age * 16) % 2 ? 0.35 : 1) : 1;
    g.save();
    g.globalAlpha = 0.45 * a; g.fillStyle = C.deep;
    g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.5 * a; put(g, HL, x, y, R * 2.1);
    // a slow swirl: once every 2 s
    const sp = F.sp + (age / 2) * TAU;
    g.strokeStyle = C.main; g.lineWidth = Math.max(1.5, S * 0.03);
    for (let i = 0; i < 3; i++) {
      g.globalAlpha = 0.45 * a; g.beginPath();
      g.arc(x, y, R * (0.35 + i * 0.2), sp + i * 2.1, sp + i * 2.1 + 1.6); g.stroke();
    }
    // the rim
    g.globalAlpha = 0.95 * a * warn; g.lineWidth = Math.max(2, S * 0.035); g.strokeStyle = C.main;
    g.beginPath(); g.arc(x, y, R, 0, TAU); g.stroke();
    g.globalAlpha = 0.5 * a * warn; g.lineWidth = Math.max(1, S * 0.012); g.strokeStyle = C.core;
    g.beginPath(); g.arc(x, y, R - S * 0.02, 0, TAU); g.stroke();
    // sparks bubbling up
    for (let i = 0; i < 6; i++) {
      const ph = (age * 1.3 + i * 0.37 + F.sp) % 1, an = F.sp * 3 + i * 1.7, rr = R * (0.2 + 0.7 * ((i * 0.61) % 1));
      const sx = x + Math.cos(an) * rr, sy = y + Math.sin(an) * rr * 0.9 - ph * S * 0.35;
      put(g, GL, sx, sy, S * 0.12 * (1 - ph), a * (1 - ph));
    }
    g.restore();
  }
  drawEnemy(g, e, x, y) {
    const S = this.S, now = this.t, u = U[e.kind], k = (S / u.ppt) * 1.6, im = imgs[u.src];
    const nf = u.frames.length, fr = u.frames[Math.floor((e.walk / u.stride) * nf) % nf];
    const H = e.H * S, hid = this.hidden(e);
    // the field glowing at its feet
    if (e.inF > 0 && e.dead < 0) {
      g.globalCompositeOperation = 'lighter';
      g.save(); g.translate(x, y); g.scale(1, 0.45); put(g, GL, 0, 0, S * 0.8, 0.85 * e.inF); g.restore();
      g.globalCompositeOperation = 'source-over';
    }
    let a = 1;
    if (hid === 2) a = 0.15; else if (hid === 1) a = 0.55 + 0.45 * Math.abs(Math.sin(now * 18 + e.id));
    if (e.dead >= 0) a *= 1 - clamp01((now - e.dead) / 0.45);
    g.globalAlpha = a;
    const sink = e.dead >= 0 ? clamp01((now - e.dead) / 0.45) * S * 0.06 : 0;
    blit(g, im, fr, x, y + sink, k);
    const fl = e.dead >= 0 ? 1 - clamp01((now - e.dead) / 0.2) : e.flash;
    if (fl > 0.05) { g.globalAlpha = fl * 0.55; blit(g, this.white[e.kind], fr, x, y + sink, k); }
    g.globalAlpha = 1;
    if (hid === 2 && e.dead < 0) {
      g.globalAlpha = 0.16; blit(g, this.white[e.kind], fr, x, y, k);
      g.globalAlpha = 0.85; g.strokeStyle = CLOAK; g.lineWidth = Math.max(1.2, S * 0.018);
      g.setLineDash([S * 0.07, S * 0.06]); g.lineDashOffset = -now * S * 0.2;
      g.beginPath(); g.ellipse(x, y - H * 0.45, e.R * S * 0.9, H * 0.58, 0, 0, TAU); g.stroke();
      g.setLineDash([]); g.globalAlpha = 1;
    }
    if (e.msh > 0 && e.dead < 0) this.drawShield(g, e, x, y, H);
  }
  drawShield(g, e, X, Y, H) {
    const S = this.S, now = this.t, q = e.sh / e.msh;
    const rx = e.R * S * 1.05, ry = H * 0.62, cy = Y - H * 0.48;
    const mag = clamp01(1 - (now - e.magT) / 0.18);
    if (q > 0) {
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.18 * (0.4 + 0.6 * q) + 0.25 * mag; g.fillStyle = mag > 0 ? C.main : SHIELD_FILL;
      g.beginPath(); g.ellipse(X, cy, rx, ry, 0, 0, TAU); g.fill();
      g.globalAlpha = 0.9 * (0.35 + 0.65 * q); g.strokeStyle = mag > 0 ? C.core : SHIELD_RIM; g.lineWidth = Math.max(1.4, S * 0.024) * (1 + mag);
      g.beginPath(); g.ellipse(X, cy, rx, ry, 0, Math.PI - 1.4, Math.PI + 1.4); g.stroke();
      g.globalAlpha = 0.35 * q + 0.5 * mag; g.lineWidth = Math.max(1, S * 0.012) * (1 + mag);
      g.beginPath(); g.ellipse(X, cy, rx, ry, 0, 0, TAU); g.stroke();
      g.globalAlpha = 0.25 * q; g.strokeStyle = SHIELD_RIM; g.lineWidth = Math.max(1, S * 0.012); g.beginPath();
      g.moveTo(X - rx * 0.7, cy - ry * 0.2); g.lineTo(X, cy - ry * 0.55); g.lineTo(X + rx * 0.7, cy - ry * 0.2);
      g.moveTo(X - rx * 0.75, cy + ry * 0.25); g.lineTo(X, cy - ry * 0.05); g.lineTo(X + rx * 0.75, cy + ry * 0.25);
      g.stroke();
      g.globalCompositeOperation = 'source-over';
      if (q < 0.999) { // refilling: the game's recharge arc at the feet
        g.globalAlpha = 0.9; g.strokeStyle = SHIELD_RIM; g.lineWidth = Math.max(1.5, S * 0.026);
        g.beginPath(); g.ellipse(X, Y, e.R * S * 1.05, e.R * S * 0.6, 0, -Math.PI / 2, -Math.PI / 2 + q * TAU); g.stroke();
      }
    } else if (now < e.dis) {
      // shield kept down: a dim, broken ring in the glow colour, flickering (4 times a second)
      const on = Math.floor(now * 8) % 2 === 0;
      g.globalAlpha = on ? 0.85 : 0.4; g.strokeStyle = C.main; g.lineWidth = Math.max(1.6, S * 0.026);
      const n = 7;
      g.beginPath();
      for (let i = 0; i < n; i++) { const a0 = (i / n) * TAU + 0.15 + now * 0.4, a1 = a0 + (TAU / n) * 0.55; g.moveTo(X + Math.cos(a0) * rx, cy + Math.sin(a0) * ry); g.ellipse(X, cy, rx, ry, 0, a0, a1); }
      g.stroke();
      // the time it stays down, as a draining arc at the feet
      const left = (e.dis - now) / this.cfg.dis;
      g.globalAlpha = 0.9; g.setLineDash([S * 0.04, S * 0.03]);
      g.beginPath(); g.ellipse(X, Y, e.R * S * 1.05, e.R * S * 0.6, 0, -Math.PI / 2, -Math.PI / 2 + left * TAU); g.stroke(); g.setLineDash([]);
    } else {
      g.globalAlpha = 0.35; g.strokeStyle = SHIELD_RIM; g.lineWidth = Math.max(1, S * 0.012); g.setLineDash([S * 0.05, S * 0.06]);
      g.beginPath(); g.ellipse(X, cy, rx, ry, 0, 0, TAU); g.stroke(); g.setLineDash([]);
    }
    g.globalAlpha = 1;
  }
  drawBar(g, e, X, Y) {
    const S = this.S, now = this.t, hid = this.hidden(e);
    const hurt = e.hp < e.max - 1e-6 || (e.msh > 0 && e.sh < e.msh);
    const dis = e.msh > 0 && e.sh <= 0 && now < e.dis;
    if (!hurt && !dis) return;
    const w = Math.round(S * ((KIND[e.kind] || {}).bar || 0.5)), h = Math.max(2, Math.round(S * 0.045));
    const x0 = Math.round(X - w / 2), y0 = Math.round(Y - e.H * S - S * 0.12 - h);
    g.globalAlpha = hid === 2 ? 0.6 : 1;
    if (hurt) {
      const q = clamp01(e.hp / e.max);
      g.fillStyle = '#05080E'; g.fillRect(x0 - 1, y0 - 1, w + 2, h + 2);
      g.fillStyle = '#20262E'; g.fillRect(x0, y0, w, h);
      g.fillStyle = q > 0.5 ? '#62E36C' : q > 0.25 ? '#F2C83A' : '#FF4A3A'; g.fillRect(x0, y0, Math.round(w * q), h);
      if (e.msh > 0 && e.sh > 0) { const s = clamp01(e.sh / e.msh); g.fillStyle = '#05080E'; g.fillRect(x0 - 1, y0 - 4, w + 2, 4); g.fillStyle = '#9FE4FF'; g.fillRect(x0, y0 - 3, Math.round(w * s), 2); }
    }
    if (dis) {
      const fs = Math.round(11 * this.dpr), txt = LANE.words.disrupted + ' ' + (e.dis - now).toFixed(1) + ' s';
      g.font = `700 ${fs}px 'Chakra Petch', system-ui, sans-serif`;
      const tw = g.measureText(txt).width, px = Math.round(X - tw / 2 - fs * 0.4), py = y0 - Math.round(fs * 1.75);
      g.fillStyle = 'rgba(20,4,18,0.85)'; g.fillRect(px, py, tw + fs * 0.8, fs * 1.4);
      g.fillStyle = C.main; g.fillRect(px, py + fs * 1.4 - Math.max(1, this.dpr), (tw + fs * 0.8) * clamp01((e.dis - now) / this.cfg.dis), Math.max(1, this.dpr));
      g.fillStyle = C.core; g.textBaseline = 'middle'; g.fillText(txt, px + fs * 0.4, py + fs * 0.72);
    }
    g.globalAlpha = 1;
  }
  drawShot(g, s, X, Y) {
    const S = this.S, now = this.t, cf = this.cfg;
    const x = X(s.x), y = Y(s.y, s.z);
    if (s.k === 'shot' || s.k === 'lance') {
      const dx = X(s.x1) - X(s.x0), dy = Y(s.y1, s.z1) - Y(s.y0, s.z0), L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
      const big = s.k === 'lance';
      const flown = (now - s.t0) * cf.speed * S;
      const tail = Math.min(flown, (big ? 0.8 : 0.3) * S);
      // the tail: a tapering glow behind the shot
      const gr = g.createLinearGradient(x, y, x - ux * tail, y - uy * tail);
      gr.addColorStop(0, rgba(C.main, 0.9)); gr.addColorStop(0.5, rgba(C.deep, 0.45)); gr.addColorStop(1, rgba(C.deep, 0));
      g.globalAlpha = 1; g.strokeStyle = gr; g.lineCap = 'round';
      g.lineWidth = (big ? 0.2 : 0.11) * S; g.beginPath(); g.moveTo(x, y); g.lineTo(x - ux * tail, y - uy * tail); g.stroke();
      if (big) {
        // an elongated shot: deep halo, coloured edge, white-hot core
        const ang = Math.atan2(uy, ux);
        g.save(); g.translate(x, y); g.rotate(ang);
        g.globalAlpha = 0.8; g.scale(1, 0.5); put(g, HL, 0, 0, S * 0.9); g.restore();
        g.save(); g.translate(x, y); g.rotate(ang);
        g.fillStyle = rgba(C.main, 0.95); g.beginPath(); g.ellipse(0, 0, 0.225 * S, 0.11 * S, 0, 0, TAU); g.fill();
        g.fillStyle = rgba(C.core, 1); g.beginPath(); g.ellipse(0.02 * S, 0, 0.15 * S, 0.05 * S, 0, 0, TAU); g.fill();
        g.restore();
      } else {
        put(g, GL, x, y, S * 0.42, 1);
        g.globalAlpha = 1; g.fillStyle = C.core; g.beginPath(); g.arc(x, y, 0.04 * S, 0, TAU); g.fill();
      }
    } else if (s.k === 'orb') {
      const pulse = 0.8 + 0.2 * (0.5 + 0.5 * Math.sin((now - s.t0) * TAU * 3));
      // its shadow on the ground shows the lob
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 0.35; g.fillStyle = '#000';
      g.beginPath(); g.ellipse(X(s.x), Y(s.y), S * 0.12, S * 0.05, 0, 0, TAU); g.fill();
      g.globalCompositeOperation = 'lighter';
      put(g, HL, x, y, S * 0.75 * pulse, pulse);
      put(g, GL, x, y, S * 0.5, pulse);
      g.globalAlpha = pulse; g.fillStyle = C.core; g.beginPath(); g.arc(x, y, 0.07 * S, 0, TAU); g.fill();
    } else if (s.k === 'fan') {
      const a = s.fade !== undefined ? 1 - (now - s.fade) / 0.15 : 1;
      const L = Math.hypot(s.vx, s.vy), ux = s.vx / L, uy = s.vy / L;
      g.globalAlpha = 0.85 * a; g.strokeStyle = CS.main; g.lineCap = 'round'; g.lineWidth = 0.07 * S;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - ux * 0.18 * S, y - uy * 0.18 * S); g.stroke();
      put(g, GS, x, y, S * 0.38, a);
      g.globalAlpha = a; g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 0.03 * S, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
  }
  drawFx(g, f, X, Y) {
    const S = this.S, q = clamp01((this.t - f.t0) / f.d), x = X(f.x), y = Y(f.y, f.z);
    switch (f.k) {
      case 'impact':
        put(g, GL, x, y, S * (f.big ? 0.6 : 0.3) * (1.4 - 0.4 * q) * 1.6, 1 - q);
        if (f.big) { g.globalAlpha = 1 - q; g.strokeStyle = C.main; g.lineWidth = Math.max(1.5, S * 0.03); g.beginPath(); g.arc(x, y, S * 0.5 * q, 0, TAU); g.stroke(); }
        break;
      case 'break':
        g.globalAlpha = 1 - q; g.strokeStyle = C.core; g.lineWidth = Math.max(1.5, S * 0.03);
        g.beginPath(); g.ellipse(x, y, f.e.R * S * 1.05 * (1 + q * 0.5), f.e.H * S * 0.62 * (1 + q * 0.3), 0, 0, TAU); g.stroke();
        break;
      case 'shard': {
        const d = 0.4 * S * q * f.s, cx = x + Math.cos(f.a) * (f.rx * S + d), cy = y + Math.sin(f.a) * (f.ry * S + d * 0.8);
        g.save(); g.translate(cx, cy); g.rotate(f.a + q * 3);
        g.globalAlpha = 1 - q; g.fillStyle = q < 0.3 ? C.core : SHIELD_RIM;
        const s = S * 0.07 * f.s; g.beginPath(); g.moveTo(-s, -s * 0.4); g.lineTo(s, 0); g.lineTo(-s * 0.6, s * 0.5); g.closePath(); g.fill();
        g.restore();
        put(g, GL, cx, cy, S * 0.12, (1 - q) * 0.7);
        break;
      }
      case 'splash':
        g.globalAlpha = 1 - q; g.strokeStyle = C.core; g.lineWidth = Math.max(2, S * 0.04);
        g.beginPath(); g.arc(x, y, f.r * S * (0.2 + 0.8 * q), 0, TAU); g.stroke();
        put(g, GL, x, y, S * 0.9 * (1 - q), 1 - q);
        break;
      case 'puff':
        put(g, GS, x, y, S * 0.8 * (0.6 + 0.4 * q), 1 - q);
        put(g, HL, x, y, S * 0.9, (1 - q) * 0.6);
        break;
      case 'spark': {
        const t = this.t - f.t0, sx = x + f.vx * t * S, sy = y - (f.vz * t - 2.2 * t * t) * S;
        put(g, f.c ? GS : GL, sx, sy, S * 0.09, 1 - q);
        break;
      }
      case 'die':
        put(g, GW, x, y, S * 0.7 * (0.5 + q), (1 - q) * 0.7);
        g.globalCompositeOperation = 'source-over';
        put(g, GD, x, y + S * 0.05, S * (0.4 + 0.6 * q), (1 - q) * 0.35);
        g.globalCompositeOperation = 'lighter';
        break;
    }
    g.globalAlpha = 1;
  }
}

// ---- one clock for every lane: runs only while a lane is playing and on screen
const lanes = {};
const stats = (window.__lane = { frames: 0, ms: [] });
let raf = 0, last = 0;
function active() { return Object.values(lanes).filter((l) => l.ok && l.playing && l.visible && !document.hidden); }
function kick() { if (!raf && active().length) { last = performance.now(); raf = requestAnimationFrame(tick); } }
function tick(t) {
  raf = 0;
  const run = active();
  if (!run.length) return;
  let dt = Math.min(0.1, (t - last) / 1000); last = t;
  const t0 = performance.now();
  for (const l of run) { while (dt > 0) { const s = Math.min(dt, 1 / 50); l.step(s); dt -= s; } l.draw(); dt = 0; }
  stats.frames++; stats.ms.push(performance.now() - t0); if (stats.ms.length > 600) stats.ms.shift();
  raf = requestAnimationFrame(tick);
}
document.addEventListener('visibilitychange', kick);

// ---- the picker
const tiles = [...document.querySelectorAll('.tile')];
function choose(id, save) {
  for (const b of tiles) b.setAttribute('aria-pressed', String(b.dataset.v === id));
  for (const a of document.querySelectorAll('.var')) a.hidden = a.dataset.v !== id;
  const fig = document.querySelector(`.var[data-v="${id}"] .lane`);
  const sc = CFG[id];
  if (fig && !lanes[id] && sc && LANE.tower.heads[sc.head]) lanes[id] = new Lane(fig);
  if (fig && !(sc && LANE.tower.heads[sc.head])) fig.hidden = true;
  if (save && store) try { store.setItem(LANE.id + '-variation', id); } catch (e) { /* no storage */ }
  kick();
}
for (const b of tiles) b.addEventListener('click', () => choose(b.dataset.v, true));
let first = tiles[0] ? tiles[0].dataset.v : '';
try { const s = store && store.getItem(LANE.id + '-variation'); if (s && CFG[s]) first = s; } catch (e) { /* none */ }
if (first) choose(first, false);
