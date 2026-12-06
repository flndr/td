// DEV ONLY: visual showcase for the renderer + fx, driven by a hand-built fixture RenderState
// instead of the real simulation. Open /showcase.html (?q=low, ?stress=1, ?seed=N).
import type { Tower, Enemy, Shell, Zone, RenderState, ViewState, TowerId, EnemyId, TowerDef, EnemyDef, TowerStats, PathPoint, Path } from '../types';
import { buildPath } from '../path';
import { enemyAgeFields, towerAgeFields } from '../data/entity';
import { COLS, ROWS } from '../config';
import { Fx } from '../fx';
import { Renderer } from '../render';
import { TOWER_COLOR, ENEMY_COLOR, ENEMY_R, mulberry32 } from '../sprites';

const q = new URLSearchParams(location.search);
const STRESS = q.has('stress');
const LOW = q.get('q') === 'low';
const SYNC = q.has('sync'); // force the canvas to rasterise inside the timed region (honest frame cost)
const rnd = mulberry32(Number(q.get('seed') ?? 7));

const path = buildPath() as unknown as Path;

const RANGE: Record<TowerId, number> = { shooter: 2.4, bombard: 3, snare: 1.8, storm: 2.3, marksman: 5, plague: 2.6, rally: 1.8, treasury: 0 };
const RATE: Record<TowerId, number> = { shooter: 5, bombard: 0.8, snare: 0.85, storm: 1.2, marksman: 0.45, plague: 0.7, rally: 0, treasury: 0.3 };
const SPEED: Record<EnemyId, number> = { mite: 1, runner: 1.9, swarmling: 1.25, brute: 0.6, shield: 0.9, splitter: 0.8, healer: 0.85, boss: 0.42 };
const HP: Record<EnemyId, number> = { mite: 60, runner: 40, swarmling: 20, brute: 300, shield: 120, splitter: 160, healer: 140, boss: 4000 };

function tdef(id: TowerId): TowerDef {
  return { id, name: id, role: '', color: TOWER_COLOR[id], cost: 100, blurb: '', base: {} as TowerDef['base'], tracks: [] as unknown as TowerDef['tracks'] };
}
function edef(id: EnemyId): EnemyDef {
  return {
    id, name: id, color: ENEMY_COLOR[id], hp: HP[id], speed: SPEED[id], r: ENEMY_R[id], gold: 1, xp: 1, w: 1,
    armor: 0, shield: id === 'shield' ? 0.8 : 0, split: 0, heal: 0, lives: 1, boss: id === 'boss',
  };
}
function stats(type: TowerId, tier: number): TowerStats {
  return {
    dmg: 10, rate: RATE[type], range: RANGE[type] * (1 + tier * 0.04), crit: 0.1, radius: 0.9, slow: 0.3, dur: 2, chain: 3 + tier,
    width: 0.35 + tier * 0.03, multi: 1, buffDmg: 0, buffRate: 0, income: 0, bounty: 0,
  };
}

let nextId = 1;
const st = {
  time: 0,
  towers: [] as Tower[],
  enemies: [] as Enemy[],
  shells: [] as (Shell & { hit?: boolean })[],
  zones: [] as Zone[],
  path,
  lives: 20,
  maxLives: 20,
  wave: 37,
  worldAge: 0 as const,
  worldAgeAt: -1,
  over: false,
};

function addTower(type: TowerId, c: number, r: number, tier: number): Tower {
  const t: Tower = {
    id: nextId++, type, def: tdef(type), c, r, x: c + 0.5, y: r + 0.5, lv: [0, 0, 0], tier, spent: 0, mode: 'first',
    s: stats(type, tier), angle: -Math.PI / 2 + rnd() * 2, cd: rnd() / Math.max(0.1, RATE[type]), charge: rnd(), recoil: 0,
    buffed: false, kills: 0, dealt: 0, born: st.time - 10, tierAt: -1, ...towerAgeFields(type),
  };
  st.towers.push(t);
  return t;
}

const pt: PathPoint = { x: 0, y: 0, hx: 0, hy: 0 };
function addEnemy(type: EnemyId, d: number): Enemy {
  const def = edef(type);
  const lane = Math.max(0, 0.4 - def.r);
  const hp = HP[type];
  const e: Enemy = {
    id: nextId++, type, def, wave: 37, d, off: (rnd() * 2 - 1) * lane, x: 0, y: 0, hx: 0, hy: 1, r: def.r,
    hp, maxHp: hp, shield: def.shield * hp, maxShield: def.shield * hp, armor: 0, speed: SPEED[type] * 0.8,
    slow: 0, slowUntil: 0, frozenUntil: 0, poison: 0, poisonUntil: 0, flash: 0, alive: true, boss: def.boss, gold: 1, xp: 1, ...enemyAgeFields(0, d, hp),
  };
  place(e);
  st.enemies.push(e);
  return e;
}
function place(e: Enemy) {
  path.at(e.d, e.off, pt);
  e.x = pt.x; e.y = pt.y; e.hx = pt.hx; e.hy = pt.hy;
}

// ---------- fixture layout ----------
const ORDER: TowerId[] = ['shooter', 'bombard', 'snare', 'storm', 'marksman', 'plague', 'rally', 'treasury'];
// row 3: every tower at Mk I; row 4: every tower at higher tiers
ORDER.forEach((t, i) => addTower(t, i, 3, 0));
ORDER.forEach((t, i) => addTower(t, i, 4, [1, 2, 3, 4, 5, 6, 6, 4][i]));
const extra: [TowerId, number, number, number][] = [
  ['storm', 3, 6, 2], ['shooter', 4, 6, 1], ['rally', 5, 6, 3], ['marksman', 6, 7, 4], ['snare', 3, 7, 1], ['plague', 0, 9, 2],
  ['bombard', 2, 9, 3], ['shooter', 5, 9, 5], ['treasury', 9, 1, 2], ['shooter', 9, 6, 0], ['snare', 5, 12, 2], ['storm', 6, 12, 5],
  ['bombard', 3, 12, 0], ['marksman', 9, 12, 1],
];
const stressExtra: [TowerId, number, number, number][] = [
  ['shooter', 2, 7, 3], ['bombard', 4, 7, 2], ['plague', 7, 6, 3], ['storm', 2, 6, 4], ['shooter', 1, 9, 2], ['snare', 3, 9, 3],
  ['marksman', 4, 9, 2], ['storm', 6, 9, 4], ['bombard', 7, 10, 5], ['shooter', 2, 10, 4], ['plague', 3, 10, 1], ['rally', 1, 10, 2],
  ['shooter', 0, 12, 3], ['storm', 1, 12, 2], ['bombard', 2, 13, 1], ['shooter', 7, 12, 6], ['snare', 8, 13, 5], ['marksman', 9, 9, 3],
];
for (const [t, c, r, tier] of extra) addTower(t, c, r, tier);
if (STRESS) for (const [t, c, r, tier] of stressExtra) addTower(t, c, r, tier);

const MIX: EnemyId[] = ['mite', 'mite', 'mite', 'mite', 'mite', 'swarmling', 'swarmling', 'swarmling', 'swarmling', 'swarmling', 'swarmling', 'runner', 'runner', 'runner', 'brute', 'shield', 'splitter', 'healer'];
const NE = STRESS ? 400 : 300;
for (let i = 0; i < NE; i++) {
  addEnemy(MIX[Math.floor(rnd() * MIX.length)], (i / NE) * path.len * 0.97 + rnd() * 0.1);
}
let boss = addEnemy('boss', path.len * 0.42);
(window as unknown as { __st: unknown }).__st = st;

const fx = new Fx();
const canvas = document.getElementById('field') as HTMLCanvasElement;
const view: ViewState = { selected: st.towers.find((t) => t.type === 'storm' && t.r === 4) ?? null, ghost: { type: 'marksman', c: 9, r: 3, ok: true }, quality: LOW ? 'low' : 'high' };
// ?off=drawEnemies,drawTowers,... disables renderer passes for profiling
for (const m of (q.get('off') ?? '').split(',').filter(Boolean)) (Renderer.prototype as unknown as Record<string, () => void>)[m] = () => {};
const renderer = new Renderer(canvas, fx, view);
renderer.setState(st as RenderState);
(window as unknown as { __renderer: unknown }).__renderer = renderer;

function fit() {
  const w = q.has('w') ? Number(q.get('w')) : Math.min(window.innerWidth, 520);
  const h = w * (ROWS / COLS);
  renderer.resize(w, h, window.devicePixelRatio || 1);
}
fit();
window.addEventListener('resize', fit);

// icons
{
  const r1 = document.getElementById('icons1')!, r2 = document.getElementById('icons2')!, r3 = document.getElementById('icons3')!;
  for (const t of ORDER) r1.appendChild(renderer.towerIcon(t, 40, 0));
  for (const t of ORDER) r2.appendChild(renderer.towerIcon(t, 40, 5));
  for (const e of ['mite', 'runner', 'swarmling', 'brute', 'shield', 'splitter', 'healer', 'boss'] as EnemyId[]) r3.appendChild(renderer.enemyIcon(e, 28));
}

// ---------- fake simulation ----------
const targets = new Map<number, Enemy>();
let leakCount = 0;
let nextUpgrade = 1, nextTier = 2.5, nextSell = 4, nextGhost = 2;
let pendingPlace: { type: TowerId; c: number; r: number; tier: number; at: number } | null = null;

function findTarget(t: Tower): Enemy | null {
  let best: Enemy | null = null, bd = -1;
  const r2 = t.s.range * t.s.range;
  for (const e of st.enemies) {
    if (!e.alive) continue;
    const dx = e.x - t.x, dy = e.y - t.y;
    if (dx * dx + dy * dy <= r2 && e.d > bd) { bd = e.d; best = e; }
  }
  return best;
}

function damage(e: Enemy, amt: number, t: Tower | null, text = true) {
  e.flash = 1;
  if (e.shield > 0) { e.shield = Math.max(0, e.shield - amt); return; }
  e.hp -= amt;
  const crit = rnd() < 0.06;
  if (text && rnd() < (STRESS ? 0.3 : 0.18)) fx.text(e.x, e.y - e.r, String(Math.round(amt * (crit ? 4 : 1))), crit ? 'crit' : 'dmg');
  if (e.hp <= 0) kill(e, t);
}

function kill(e: Enemy, t: Tower | null) {
  fx.death(e);
  if (t) t.kills++;
  if (rnd() < 0.08) fx.text(e.x, e.y, '' + Math.ceil(rnd() * 9), 'gold');
  respawn(e);
}

function respawn(e: Enemy) {
  // re-enter somewhere along the lane so the swarm stays spread out (a real wave streams in)
  e.d = e.boss ? 0 : rnd() < 0.5 ? rnd() * 1.4 : rnd() * path.len * 0.6;
  e.hp = e.maxHp;
  e.shield = e.maxShield;
  e.slowUntil = e.frozenUntil = e.poisonUntil = 0;
  e.flash = 0;
  place(e);
  if (e.boss) fx.spawn(e);
}

function fire(t: Tower, e: Enemy) {
  t.recoil = 1;
  fx.towerEvent(t, 'fire');
  const col = t.def.color;
  switch (t.type) {
    case 'shooter': {
      const L = 0.45;
      fx.tracer(t.x + Math.cos(t.angle) * L * 0.5, t.y + Math.sin(t.angle) * L * 0.5, e.x, e.y, col);
      fx.hit(e.x, e.y, col);
      damage(e, 6, t);
      break;
    }
    case 'bombard':
    case 'plague': {
      path.at(Math.min(path.len, e.d + e.speed * 0.8), e.off, pt);
      st.shells.push({ kind: t.type, x0: t.x, y0: t.y, x1: pt.x, y1: pt.y, t0: st.time, dur: 0.8, radius: t.type === 'bombard' ? 0.95 : 0.8, look: t.type === 'bombard' ? 'shell' : 'glob', age: 0, size: 1, high: 1 });
      break;
    }
    case 'snare': {
      fx.ring(t.x, t.y, t.s.range, col);
      for (const o of st.enemies) {
        const dx = o.x - t.x, dy = o.y - t.y;
        if (dx * dx + dy * dy < t.s.range * t.s.range) {
          o.slow = 0.35; o.slowUntil = st.time + 1.6;
          if (t.tier >= 3 && rnd() < 0.2) o.frozenUntil = st.time + 0.8;
          damage(o, 2, t, false);
        }
      }
      break;
    }
    case 'storm': {
      const pts = [t.x, t.y, e.x, e.y];
      let cur = e;
      damage(e, 10, t);
      const used = new Set<Enemy>([e]);
      for (let k = 0; k < t.s.chain; k++) {
        let nb: Enemy | null = null, nd = 1.6 * 1.6;
        for (const o of st.enemies) {
          if (used.has(o)) continue;
          const dx = o.x - cur.x, dy = o.y - cur.y, d2 = dx * dx + dy * dy;
          if (d2 < nd) { nd = d2; nb = o; }
        }
        if (!nb) break;
        used.add(nb);
        pts.push(nb.x, nb.y);
        damage(nb, 8, t, false);
        cur = nb;
      }
      fx.bolt(pts, col);
      break;
    }
    case 'marksman': {
      const dx = e.x - t.x, dy = e.y - t.y, l = Math.hypot(dx, dy) || 1;
      const x1 = t.x + (dx / l) * t.s.range, y1 = t.y + (dy / l) * t.s.range;
      fx.beam(t.x + (dx / l) * 0.75, t.y + (dy / l) * 0.75, x1, y1, t.s.width, col);
      for (const o of st.enemies) {
        // distance from segment
        const px = o.x - t.x, py = o.y - t.y;
        const along = (px * dx + py * dy) / l;
        if (along < 0 || along > t.s.range) continue;
        const perp = Math.abs(px * dy - py * dx) / l;
        if (perp < t.s.width) damage(o, 30, t, rnd() < 0.3);
      }
      break;
    }
  }
}

// ?state=frozen|slowed|poison|shield|plain forces one per-enemy state on every enemy (cost profiling)
const FORCE = q.get('state');
// ?pile=1 (with ?state=) heaps every enemy into ~1 tile of lane, like the playtest's frozen pile
const PILE = q.has('pile');
const PILE_D = 14;
function step(dt: number) {
  st.time += dt;
  const time = st.time;
  if (FORCE) {
    for (const e of st.enemies) {
      if (PILE) { e.d = PILE_D + (e.id % 40) * 0.03; place(e); }
      e.frozenUntil = FORCE === 'frozen' ? time + 1 : 0;
      e.slow = 0.4; e.slowUntil = FORCE === 'slowed' ? time + 1 : 0;
      e.poison = 3; e.poisonUntil = FORCE === 'poison' ? time + 1 : 0;
      e.maxShield = e.maxHp; e.shield = FORCE === 'shield' ? e.maxHp : 0;
      e.flash = 0;
    }
  }
  // enemies
  for (const e of st.enemies) {
    let sp = e.speed;
    if (e.frozenUntil > time) sp = 0;
    else if (e.slowUntil > time) sp *= 1 - e.slow;
    e.d += sp * dt;
    if (e.flash > 0) e.flash = Math.max(0, e.flash - dt * 8);
    if (e.poisonUntil > time) { e.hp -= dt * 2; if (e.hp <= 0) { kill(e, null); continue; } }
    if (e.d >= path.len - 0.2) {
      if (++leakCount % 12 === 0 || e.boss) { fx.leak(e); st.lives = Math.max(1, st.lives - 1); }
      respawn(e);
      continue;
    }
    place(e);
  }
  if (st.lives <= 2) st.lives = 20; // cycle the reactor colour from healthy to critical
  // zones poison enemies
  for (let i = st.zones.length - 1; i >= 0; i--) {
    const z = st.zones[i];
    if (z.until < time) { st.zones.splice(i, 1); continue; }
    for (const e of st.enemies) {
      const dx = e.x - z.x, dy = e.y - z.y;
      if (dx * dx + dy * dy < z.r * z.r) { e.poison = 3; e.poisonUntil = time + 1.5; }
    }
  }
  // shells
  for (let i = st.shells.length - 1; i >= 0; i--) {
    const s = st.shells[i];
    if (time < s.t0 + s.dur) continue;
    st.shells.splice(i, 1);
    if (s.kind === 'bombard') {
      fx.blast(s.x1, s.y1, s.radius, TOWER_COLOR.bombard);
      fx.shake(0.12);
      for (const e of st.enemies) {
        const dx = e.x - s.x1, dy = e.y - s.y1;
        if (dx * dx + dy * dy < s.radius * s.radius) damage(e, 14, null, rnd() < 0.4);
      }
    } else {
      fx.hit(s.x1, s.y1, TOWER_COLOR.plague);
      st.zones.push({ x: s.x1, y: s.y1, r: s.radius, born: time, until: time + 3, kind: 'pool', x1: s.x1, y1: s.y1, fam: 'plague' });
    }
  }
  // rallies
  for (const t of st.towers) t.buffed = false;
  for (const b of st.towers) {
    if (b.type !== 'rally') continue;
    for (const t of st.towers) {
      if (t === b || t.type === 'rally') continue;
      if (Math.hypot(t.x - b.x, t.y - b.y) <= b.s.range) t.buffed = true;
    }
  }
  // towers
  for (const t of st.towers) {
    t.recoil = Math.max(0, t.recoil - dt * 5);
    if (t.type === 'rally') continue;
    if (t.type === 'treasury') {
      t.cd -= dt;
      t.charge = Math.max(0, 1 - t.cd * t.s.rate);
      if (t.cd <= 0) {
        t.cd = 1 / t.s.rate;
        fx.towerEvent(t, 'fire');
        fx.text(t.x, t.y - 0.3, String(10 + t.tier * 6), 'gold');
      }
      continue;
    }
    let e = targets.get(t.id) ?? null;
    if (!e || !e.alive || Math.hypot(e.x - t.x, e.y - t.y) > t.s.range || e.d < 0.6) {
      e = findTarget(t);
      if (e) targets.set(t.id, e); else targets.delete(t.id);
    }
    t.cd -= dt * (t.buffed ? 1.15 : 1);
    t.charge = Math.max(0, Math.min(1, 1 - t.cd * t.s.rate));
    if (e) {
      const want = Math.atan2(e.y - t.y, e.x - t.x);
      let da = want - t.angle;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      t.angle += da * Math.min(1, dt * 14);
      if (t.cd <= 0) { t.cd = 1 / t.s.rate; fire(t, e); }
    } else if (t.cd < 0) t.cd = 0;
  }
  // lifecycle events so every towerEvent kind keeps showing
  if (time > nextUpgrade) {
    nextUpgrade = time + 1.3;
    const t = st.towers[Math.floor(rnd() * st.towers.length)];
    fx.towerEvent(t, 'upgrade');
  }
  if (time > nextTier) {
    nextTier = time + 3.2;
    const t = st.towers[16 + Math.floor(rnd() * (st.towers.length - 16))];
    t.tier = (t.tier + 1) % 7;
    t.tierAt = time;
    fx.towerEvent(t, 'tier');
    fx.text(t.x, t.y - 0.5, 'MK ' + ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][t.tier], 'info', t.def.color);
  }
  if (time > nextSell && !pendingPlace) {
    nextSell = time + 5;
    const i = 16 + Math.floor(rnd() * (st.towers.length - 16));
    const t = st.towers[i];
    fx.towerEvent(t, 'sell');
    fx.text(t.x, t.y, '' + 70, 'gold');
    st.towers.splice(i, 1);
    if (view.selected === t) view.selected = null;
    pendingPlace = { type: t.type, c: t.c, r: t.r, tier: t.tier, at: time + 0.9 };
  }
  if (pendingPlace && time > pendingPlace.at) {
    const t = addTower(pendingPlace.type, pendingPlace.c, pendingPlace.r, pendingPlace.tier);
    t.born = time;
    fx.towerEvent(t, 'place');
    pendingPlace = null;
  }
  if (time > nextGhost && view.ghost) {
    nextGhost = time + 2;
    view.ghost.ok = !view.ghost.ok;
  }
  if (!boss.alive) boss = addEnemy('boss', 0);
}

// ---------- loop + measurement ----------
const info = document.getElementById('info')!;
const syncCtx = canvas.getContext('2d')!;
const frameCost: number[] = [];
const intervals: number[] = [];
let last = performance.now();
let lastInfo = 0;
declare global { interface Window { __perf: () => { n: number; avg: number; worst: number; p95: number; rafAvg: number; rafWorst: number }; __reset: () => void } }
window.__perf = () => {
  const s = frameCost.slice().sort((a, b) => a - b);
  const avg = s.reduce((a, b) => a + b, 0) / (s.length || 1);
  const ri = intervals.slice();
  return {
    n: s.length, avg, worst: s[s.length - 1] ?? 0, p95: s[Math.floor(s.length * 0.95)] ?? 0,
    rafAvg: ri.reduce((a, b) => a + b, 0) / (ri.length || 1), rafWorst: Math.max(0, ...ri),
  };
};
window.__reset = () => { frameCost.length = 0; intervals.length = 0; };

function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  intervals.push(now - last);
  last = now;
  const t0 = performance.now();
  step(dt);
  const t1 = performance.now();
  fx.update(dt);
  renderer.draw(now);
  if (SYNC) syncCtx.getImageData(0, 0, 1, 1);
  const t2 = performance.now();
  frameCost.push(t2 - t1);
  if (frameCost.length > 2000) { frameCost.shift(); intervals.shift(); }
  if (now - lastInfo > 500) {
    lastInfo = now;
    const p = window.__perf();
    info.textContent = `${STRESS ? 'STRESS ' : ''}${LOW ? 'LOW ' : ''}enemies ${st.enemies.length}  towers ${st.towers.length}  particles ${fx.pCount}\n` +
      `fx+draw avg ${p.avg.toFixed(2)} ms  p95 ${p.p95.toFixed(2)}  worst ${p.worst.toFixed(2)}  sim ${(t1 - t0).toFixed(2)} ms  frame ${p.rafAvg.toFixed(1)} ms`;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
