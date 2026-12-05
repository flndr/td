// Concept page: the existing (Future / Neon) look exported in the standard "ages" layout.
// No new art: the real Renderer + sprites draw a hand-built fixture state (as in src/dev/showcase.ts).
// Every canvas that should be saved gets data-out="<file name>" and is listed in window.__outputs.
import type { Tower, Enemy, Shell, Zone, RenderState, ViewState, TowerId, EnemyId, TowerDef, EnemyDef, TowerStats, PathPoint, Path } from '../../src/types';
import { buildPath } from '../../src/path';
import { Fx } from '../../src/fx';
import { Renderer } from '../../src/render';
import { TOWER_COLOR, ENEMY_COLOR, ENEMY_R, mulberry32, rgba, TAU } from '../../src/sprites';

type Role = 'shooter' | 'bombard' | 'snare' | 'treasury' | 'marksman' | 'rally' | 'plague' | 'storm';
const ROLE_TOWER: Record<Role, TowerId> = {
  shooter: 'pulse', bombard: 'nova', snare: 'cryo', treasury: 'mint', marksman: 'lance', rally: 'beacon', plague: 'venom', storm: 'tesla',
};
const ROLES = Object.keys(ROLE_TOWER) as Role[];
// Standard layout (AGES.md): role -> tiles
const LAYOUT: [Role, number, number][] = [
  ['shooter', 2, 3], ['shooter', 6, 7], ['bombard', 4, 3], ['bombard', 3, 9], ['snare', 6, 3], ['snare', 5, 10],
  ['treasury', 9, 7], ['marksman', 3, 6], ['rally', 5, 6], ['plague', 6, 9], ['storm', 2, 10],
];

const rnd = mulberry32(11);
const RANGE: Record<TowerId, number> = { pulse: 2.4, nova: 3, cryo: 1.8, tesla: 2.3, lance: 5, venom: 2.6, beacon: 1.8, mint: 0 };
const RATE: Record<TowerId, number> = { pulse: 5, nova: 0.8, cryo: 0.85, tesla: 1.2, lance: 0.45, venom: 0.7, beacon: 0, mint: 0.3 };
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

interface St extends RenderState { time: number; towers: Tower[]; enemies: Enemy[]; shells: Shell[]; zones: Zone[] }
let nextId = 1;
function newState(path: Path): St {
  return { time: 10, towers: [], enemies: [], shells: [], zones: [], path, lives: 20, maxLives: 20, wave: 52, over: false } as St;
}
function addTower(st: St, type: TowerId, c: number, r: number, tier: number, angle = -Math.PI / 2): Tower {
  const t: Tower = {
    id: nextId++, type, def: tdef(type), c, r, x: c + 0.5, y: r + 0.5, lv: [0, 0, 0], tier, spent: 0, mode: 'first',
    s: stats(type, tier), angle, cd: rnd() / Math.max(0.1, RATE[type]), charge: rnd(), recoil: 0,
    buffed: false, kills: 0, dealt: 0, born: -100, tierAt: -1,
  };
  st.towers.push(t);
  return t;
}
const pt: PathPoint = { x: 0, y: 0, hx: 0, hy: 0 };
function addEnemy(st: St, type: EnemyId, d: number): Enemy {
  const def = edef(type);
  const lane = Math.max(0, 0.4 - def.r);
  const e: Enemy = {
    id: nextId++, type, def, wave: 52, d, off: (rnd() * 2 - 1) * lane, x: 0, y: 0, hx: 0, hy: 1, r: def.r,
    hp: HP[type], maxHp: HP[type], shield: def.shield * HP[type], maxShield: def.shield * HP[type], armor: 0, speed: SPEED[type] * 0.8,
    slow: 0, slowUntil: 0, frozenUntil: 0, poison: 0, poisonUntil: 0, flash: 0, alive: true, boss: def.boss, gold: 1, xp: 1,
  };
  place(st.path, e);
  st.enemies.push(e);
  return e;
}
function place(path: Path, e: Enemy) {
  path.at(e.d, e.off, pt);
  e.x = pt.x; e.y = pt.y; e.hx = pt.hx; e.hy = pt.hy;
}

// ---------- the board ----------
function boardScene(): HTMLCanvasElement {
  const path = buildPath() as unknown as Path;
  const st = newState(path);
  for (const [role, c, r] of LAYOUT) addTower(st, ROLE_TOWER[role], c, r, role === 'treasury' ? 3 : 2);
  const MIX: EnemyId[] = ['mite', 'mite', 'mite', 'mite', 'mite', 'swarmling', 'swarmling', 'swarmling', 'swarmling', 'swarmling', 'runner', 'runner', 'brute', 'shield', 'splitter', 'healer'];
  const NE = 120;
  const bossD = path.len * 0.42;
  for (let i = 0; i < NE; i++) {
    let d = 0.3 + (i / NE) * path.len * 0.93 + rnd() * 0.15;
    if (Math.abs(d - bossD) < 0.8) d += 1.6;
    addEnemy(st, MIX[Math.floor(rnd() * MIX.length)], d);
  }
  const boss = addEnemy(st, 'boss', bossD);
  boss.speed = 0; // keep it in the middle third for the side-by-side
  boss.hp = boss.maxHp * 0.62;

  const fx = new Fx();
  const canvas = document.createElement('canvas');
  const view: ViewState = { selected: null, ghost: null, quality: 'high' };
  const R = new Renderer(canvas, fx, view);
  R.setState(st);
  R.resize(390, 546, 2); // 780 x 1092 device px

  const damage = (e: Enemy, amt: number) => {
    e.flash = 1; e.hp -= amt;
    if (rnd() < 0.15) fx.text(e.x, e.y - e.r, String(Math.round(amt * 7)), 'dmg');
    if (e.hp <= 0) { fx.death(e); e.hp = e.maxHp; e.d = rnd() * 1.5; place(path, e); }
  };
  const nearest = (t: Tower): Enemy | null => {
    let best: Enemy | null = null, bd = -1;
    for (const e of st.enemies) {
      const dx = e.x - t.x, dy = e.y - t.y;
      if (dx * dx + dy * dy <= t.s.range * t.s.range && e.d > bd) { bd = e.d; best = e; }
    }
    return best;
  };
  const fire = (t: Tower, e: Enemy) => {
    t.recoil = 1;
    fx.towerEvent(t, 'fire');
    const col = t.def.color;
    switch (t.type) {
      case 'pulse': fx.tracer(t.x + Math.cos(t.angle) * 0.25, t.y + Math.sin(t.angle) * 0.25, e.x, e.y, col); fx.hit(e.x, e.y, col); damage(e, 6); break;
      case 'nova': case 'venom': {
        path.at(Math.min(path.len, e.d + e.speed * 0.8), e.off, pt);
        st.shells.push({ kind: t.type, x0: t.x, y0: t.y, x1: pt.x, y1: pt.y, t0: st.time, dur: 0.8, radius: t.type === 'nova' ? 0.95 : 0.8 });
        break;
      }
      case 'cryo':
        fx.ring(t.x, t.y, t.s.range, col);
        for (const o of st.enemies) if (Math.hypot(o.x - t.x, o.y - t.y) < t.s.range) { o.slow = 0.35; o.slowUntil = st.time + 1.6; }
        break;
      case 'tesla': {
        const pts = [t.x, t.y, e.x, e.y];
        let cur = e; const used = new Set([e]);
        for (let k = 0; k < t.s.chain; k++) {
          let nb: Enemy | null = null, nd = 1.6 * 1.6;
          for (const o of st.enemies) { if (used.has(o)) continue; const d2 = (o.x - cur.x) ** 2 + (o.y - cur.y) ** 2; if (d2 < nd) { nd = d2; nb = o; } }
          if (!nb) break;
          used.add(nb); pts.push(nb.x, nb.y); damage(nb, 8); cur = nb;
        }
        fx.bolt(pts, col); damage(e, 10);
        break;
      }
      case 'lance': {
        const dx = e.x - t.x, dy = e.y - t.y, l = Math.hypot(dx, dy) || 1;
        fx.beam(t.x + (dx / l) * 0.75, t.y + (dy / l) * 0.75, t.x + (dx / l) * t.s.range, t.y + (dy / l) * t.s.range, t.s.width, col);
        damage(e, 30);
        break;
      }
    }
  };
  const step = (dt: number) => {
    st.time += dt;
    for (const e of st.enemies) {
      let sp = e.speed;
      if (e.slowUntil > st.time) sp *= 1 - e.slow;
      e.d += sp * dt;
      if (e.flash > 0) e.flash = Math.max(0, e.flash - dt * 8);
      if (e.d >= path.len - 0.2) e.d = rnd() * 1.5;
      place(path, e);
    }
    for (let i = st.zones.length - 1; i >= 0; i--) if (st.zones[i].until < st.time) st.zones.splice(i, 1);
    for (let i = st.shells.length - 1; i >= 0; i--) {
      const s = st.shells[i];
      if (st.time < s.t0 + s.dur) continue;
      st.shells.splice(i, 1);
      if (s.kind === 'nova') { fx.blast(s.x1, s.y1, s.radius, TOWER_COLOR.nova); for (const e of st.enemies) if (Math.hypot(e.x - s.x1, e.y - s.y1) < s.radius) damage(e, 14); }
      else { fx.hit(s.x1, s.y1, TOWER_COLOR.venom); st.zones.push({ x: s.x1, y: s.y1, r: s.radius, born: st.time, until: st.time + 3 }); }
    }
    for (const t of st.towers) t.buffed = t.type !== 'beacon' && Math.hypot(t.x - 5.5, t.y - 6.5) < 1.9;
    for (const t of st.towers) {
      t.recoil = Math.max(0, t.recoil - dt * 5);
      if (t.type === 'beacon') continue;
      if (t.type === 'mint') {
        t.cd -= dt;
        if (t.cd <= 0) { t.cd = 1 / t.s.rate; fx.towerEvent(t, 'fire'); fx.text(t.x, t.y - 0.3, '+34', 'gold'); }
        continue;
      }
      const e = nearest(t);
      t.cd -= dt;
      t.charge = Math.max(0, Math.min(1, 1 - t.cd * t.s.rate));
      if (!e) continue;
      const want = Math.atan2(e.y - t.y, e.x - t.x);
      let da = want - t.angle;
      while (da > Math.PI) da -= TAU;
      while (da < -Math.PI) da += TAU;
      t.angle += da * Math.min(1, dt * 14);
      if (t.cd <= 0) { t.cd = 1 / t.s.rate; fire(t, e); }
    }
  };
  // run 3.2 s of fixed steps so attacks are frozen mid-action, then draw
  const dt = 1 / 60;
  let now = 1000;
  for (let i = 0; i < 192; i++) { step(dt); fx.update(dt); fx.shakeAmt = 0; now += dt * 1000; }
  R.draw(now);
  return canvas;
}

// ---------- portraits: one tower / the boss on a clean patch of floor, 2 x 2 tiles at 160 px per tile ----------
function portrait(kind: Role | 'boss'): HTMLCanvasElement {
  const real = buildPath() as unknown as Path;
  // a lane far off the board so the patch is pure floor plates
  const off = 40;
  const path = { ...real, blocked: new Uint8Array(real.blocked.length), px: real.px.map((v) => v - off), at: (d: number, o: number, out: PathPoint) => { real.at(d, o, out); out.x -= off; return out; } } as unknown as Path;
  const st = newState(path);
  const cx = 4.5, cy = 6.5;
  const fx = new Fx();
  const canvas = document.createElement('canvas');
  const R = new Renderer(canvas, fx, { selected: null, ghost: null, quality: 'high' });
  R.setState(st);
  R.resize(800, 1120, 2); // 160 device px per tile
  const S = 160;
  let col = '#FF2E63';
  if (kind === 'boss') {
    const e = addEnemy(st, 'boss', 1);
    e.x = cx; e.y = cy; e.hp = e.maxHp * 0.62;
    const around: [EnemyId, number, number][] = [['swarmling', -0.88, -0.2], ['mite', -0.8, 0.28], ['swarmling', 0.85, 0.3], ['mite', 0.86, -0.25], ['swarmling', 0.7, 0.62]];
    for (const [k, dx, dy] of around) { const m = addEnemy(st, k, 1); m.x = cx + dx; m.y = cy + dy; }
    st.time = 3.2;
  } else {
    const type = ROLE_TOWER[kind];
    col = TOWER_COLOR[type];
    const t = addTower(st, type, 4, 6, 2, -Math.PI / 4);
    if (type === 'tesla') t.angle = 0;
    st.time = 7.3;
    // faint role ring on the floor, drawn just before the tower pass
    const r = R as unknown as { drawEnemies: (...a: unknown[]) => void };
    const orig = r.drawEnemies.bind(R);
    const ctx = canvas.getContext('2d')!;
    r.drawEnemies = (...a: unknown[]) => {
      ctx.save();
      ctx.setTransform(S, 0, 0, S, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.beginPath(); ctx.arc(cx, cy, 0.56, 0, TAU);
      ctx.strokeStyle = rgba(col, 0.28); ctx.lineWidth = 0.035; ctx.stroke();
      ctx.restore();
      orig(...a);
    };
  }
  fx.update(0.016);
  R.draw(5000);
  const out = document.createElement('canvas');
  out.width = 320; out.height = 320;
  out.getContext('2d')!.drawImage(canvas, cx * S - 160, cy * S - 160, 320, 320, 0, 0, 320, 320);
  return out;
}

const outputs: string[] = [];
function show(c: HTMLCanvasElement, name: string, cssW: number) {
  const f = document.createElement('figure');
  c.dataset.out = name;
  c.style.width = cssW + 'px';
  const cap = document.createElement('figcaption');
  cap.textContent = name;
  f.append(c, cap);
  document.getElementById('out')!.appendChild(f);
  outputs.push(name);
}

async function main() {
  try { await document.fonts.ready; } catch { /* fallback font */ }
  show(boardScene(), 'board.png', 390);
  for (const role of ROLES) show(portrait(role), `tower-${role}.png`, 160);
  show(portrait('boss'), 'boss.png', 160);
  (window as unknown as { __outputs: string[] }).__outputs = outputs;
}
main();
