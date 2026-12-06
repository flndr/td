// DEV ONLY: preview of the sprite renderer (SpriteRenderer + DayFx) driven by a hand-built state and a tiny
// fake simulation. Open /view-preview.html.
//   ?stress=1   450 units, 40 towers, constant effects
//   ?age=N      starting world age (0 stone .. 5 future)
//   ?real=0     ignore the art team's images even when present (stand-ins only)
//   ?standin=0  no stand-in atlases at all (shows the renderer's own markers and fallback board)
//   ?q=low      low quality
// Keys: A advance the world age, R back to stone, B send a boss, S select the next tower, G toggle the ghost.
// window.__measure(frames) -> { js, sync } ms per frame (sync forces rasterisation: dev only).
import type { AgeIx, Enemy, EnemyDef, EnemyId, Machine, Path, PathPoint, RenderState, Shell, Tower, TowerDef, TowerId, TowerStats, ViewState, Zone } from '../../types';
import { buildPath } from '../../path';
import { SHOT_LOOK } from '../../data/ages';
import { towerAgeFields, enemyAgeFields } from '../../data/entity';
import { SM_SLOWED, SM_FROZEN, SM_POISONED, SM_BURNING, SM_EXPOSED, SM_CRACKED, SM_GILDED, SM_CHARGED, TM_PICK, TM_SHOWPIECE } from '../../data/marks';
import { TIERS } from '../../data/abilities';
import { MANIFEST, type Manifest } from '../../art/manifest';
import { DayFx } from '../dayfx';
import { SpriteRenderer } from '../renderer';
import { FIRST_AGE, ROLE, AGES } from '../vtypes';
import { makeStandinManifest } from './standin';

const q = new URLSearchParams(location.search);
const STRESS = q.get('stress') === '1';
const LOW = q.get('q') === 'low';
let seed = Number(q.get('seed') ?? 7);
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

const path = buildPath() as unknown as Path;
const info = document.getElementById('info')!;

const RANGE: Record<TowerId, number> = { shooter: 2.4, bombard: 3, snare: 1.8, storm: 2.3, marksman: 5, plague: 2.6, rally: 1.8, treasury: 0 };
const RATE: Record<TowerId, number> = { shooter: 5, bombard: 0.8, snare: 0.85, storm: 1.2, marksman: 0.45, plague: 0.7, rally: 0, treasury: 0.3 };
const SPEED: Record<EnemyId, number> = { mite: 1, runner: 1.9, swarmling: 1.25, brute: 0.6, shield: 0.9, splitter: 0.8, healer: 0.85, boss: 0.42 };
const HP: Record<EnemyId, number> = { mite: 60, runner: 40, swarmling: 20, brute: 300, shield: 120, splitter: 160, healer: 140, boss: 4000 };
const R: Record<EnemyId, number> = { mite: 0.13, runner: 0.12, swarmling: 0.085, brute: 0.24, shield: 0.18, splitter: 0.22, healer: 0.17, boss: 0.42 };

const st = {
  time: 0, towers: [] as Tower[], enemies: [] as Enemy[], shells: [] as Shell[], zones: [] as Zone[], path,
  lives: 20, maxLives: 20, wave: 37, over: false, worldAge: 0 as AgeIx, worldAgeAt: -1,
};
st.worldAge = Math.max(0, Math.min(5, Number(q.get('age') ?? 4))) as AgeIx;
st.wave = st.worldAge * 30 + 7;

let nextId = 1;
function tdef(id: TowerId): TowerDef {
  return { id, name: id, role: '', color: ROLE[id], cost: 100, blurb: '', base: {} as TowerDef['base'], tracks: [] as unknown as TowerDef['tracks'] };
}
function stats(type: TowerId): TowerStats {
  return { dmg: 10, rate: RATE[type], range: RANGE[type], crit: 0.1, radius: 0.9, slow: 0.3, dur: 2, chain: 4, width: 0.35, multi: 1, buffDmg: 0, buffRate: 0, income: 0, bounty: 0 };
}
function addTower(type: TowerId, c: number, r: number, age: number): Tower {
  const a = Math.max(FIRST_AGE[type], Math.min(5, age)) as AgeIx;
  const t = {
    id: nextId++, type, def: tdef(type), c, r, x: c + 0.5, y: r + 0.5, lv: [0, 0, 0], tier: 0, spent: 0, mode: 'first',
    s: stats(type), angle: rnd() * 6.28, cd: rnd(), charge: 0, recoil: 0, buffed: rnd() < 0.2, kills: 0, dealt: 0, born: -10, tierAt: -1,
    ...towerAgeFields(type, a),
  } as Tower;
  st.towers.push(t);
  return t;
}
function edef(id: EnemyId): EnemyDef {
  return { id, name: id, color: '#FF7A1A', hp: HP[id], speed: SPEED[id], r: R[id], gold: 1, xp: 1, w: 1, armor: id === 'brute' || id === 'boss' ? 3 : 0, shield: id === 'shield' ? 0.6 : 0, split: 0, heal: id === 'healer' ? 0.05 : 0, lives: 1, boss: id === 'boss' };
}
const pt: PathPoint = { x: 0, y: 0, hx: 0, hy: 0 };
function addEnemy(type: EnemyId, d: number): Enemy {
  const def = edef(type);
  const e = {
    id: nextId++, type, def, wave: type === 'boss' ? st.worldAge * 30 + 30 : st.wave, d, off: (rnd() * 2 - 1) * Math.max(0, 0.38 - def.r), x: 0, y: 0, hx: 0, hy: 1, r: def.r,
    hp: HP[type], maxHp: HP[type], shield: def.shield * HP[type], maxShield: def.shield * HP[type], armor: def.armor, speed: SPEED[type] * 0.7,
    slow: 0, slowUntil: 0, frozenUntil: 0, poison: 0, poisonUntil: 0, flash: 0, alive: true, boss: type === 'boss', gold: 1, xp: 1,
    ...enemyAgeFields(st.worldAge, d, HP[type]),
  } as Enemy;
  e.ageBoss = type === 'boss';
  e.elite = type !== 'boss' && rnd() < 0.08;
  place(e);
  st.enemies.push(e);
  return e;
}
function place(e: Enemy) { path.at(e.d, e.off, pt); e.x = pt.x; e.y = pt.y; e.hx = pt.hx; e.hy = pt.hy; }

// ---------- fixture: towers of mixed ages on the standard tiles ----------
const ORDER: TowerId[] = ['shooter', 'bombard', 'snare', 'storm', 'marksman', 'plague', 'rally', 'treasury'];
ORDER.forEach((t, i) => addTower(t, i, 3, FIRST_AGE[t]));
ORDER.forEach((t, i) => addTower(t, i, 4, [4, 3, 4, 4, 2, 4, 3, 5][i]));
const extra: [TowerId, number, number, number][] = [
  ['storm', 3, 6, 5], ['shooter', 4, 6, 1], ['rally', 5, 6, 4], ['marksman', 6, 7, 3], ['snare', 3, 7, 1], ['plague', 0, 9, 3],
  ['bombard', 2, 9, 2], ['shooter', 5, 9, 3], ['treasury', 8, 1, 2], ['shooter', 9, 6, 5], ['snare', 5, 12, 5], ['storm', 6, 12, 4],
  ['bombard', 3, 12, 4], ['marksman', 7, 13, 5],
];
for (const [t, c, r, a] of extra) addTower(t, c, r, a);
if (STRESS) {
  const more: [TowerId, number, number][] = [
    ['shooter', 2, 7], ['bombard', 4, 7], ['plague', 7, 6], ['storm', 2, 6], ['shooter', 1, 9], ['snare', 3, 9], ['marksman', 4, 9], ['storm', 6, 9],
    ['bombard', 7, 10], ['shooter', 2, 10], ['plague', 3, 10], ['rally', 1, 10], ['shooter', 0, 12], ['storm', 1, 12], ['bombard', 2, 13], ['shooter', 7, 12],
    ['snare', 8, 13], ['marksman', 9, 9],
  ];
  for (const [t, c, r] of more) addTower(t, c, r, Math.floor(rnd() * 6));
}
if (q.has('worst')) {
  // worst realistic case: all eight families present in three different ages (24 towers)
  st.towers.length = 0;
  const tiles: [number, number][] = [];
  for (let r = 0; r < 14; r++) for (let c = 0; c < 10; c++) if (!path.blocked[r * 10 + c] && !(r <= 1 && c >= 5) && !(r >= 12 && (c <= 1 || c >= 8))) tiles.push([c, r]);
  let n = 0;
  for (const t of ORDER) {
    const f = FIRST_AGE[t];
    const ages = f <= 3 ? [f, Math.min(5, f + 2), 5] : [3, 4, 5];
    for (const a of ages) { const [c, r] = tiles[Math.floor((n++ * tiles.length) / 24)]; addTower(t, c, r, a); }
  }
}
if (q.has('forms')) {
  // memory scenario: exactly N distinct tower forms on the board in one world age
  st.towers.length = 0;
  const want = Number(q.get('forms'));
  const tiles: [number, number][] = [[0, 3], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [6, 3], [7, 3], [0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4]];
  let n = 0;
  for (let age = 5; age >= 0 && n < want; age--) for (const t of ORDER) if (n < want && FIRST_AGE[t] <= age) { addTower(t, tiles[n][0], tiles[n][1], age); n++; }
  while (st.towers.length < 16) addTower('shooter', 9, 7, 0);
}
// marks on a few towers
if (st.towers.length > 14) {
  st.towers[1].pendingPicks = 1; st.towers[1].marks |= TM_PICK;
  st.towers[9].meter = 0.6; st.towers[12].pipsMax = 8; st.towers[12].pips = 5; st.towers[14].marks |= TM_SHOWPIECE;
  st.towers[14].link = st.towers[13].id;
}

const MIX: EnemyId[] = ['mite', 'mite', 'mite', 'mite', 'swarmling', 'swarmling', 'swarmling', 'swarmling', 'runner', 'runner', 'brute', 'shield', 'splitter', 'healer'];
const NE = STRESS ? 450 : 260;
for (let i = 0; i < NE; i++) addEnemy(MIX[Math.floor(rnd() * MIX.length)], (i / NE) * path.len * 0.97 + rnd() * 0.1);
const champ = addEnemy('boss', path.len * 0.25); champ.ageBoss = false; champ.wave = st.wave;
addEnemy('boss', path.len * 0.48);
// zones
st.zones.push({ x: 1.5, y: 6.6, r: 0.75, born: -5, until: Infinity, kind: 'pool', x1: 1.5, y1: 6.6, fam: 'plague' });
st.zones.push({ x: 8.5, y: 9.5, r: 0.8, born: -5, until: Infinity, kind: 'dust', x1: 8.5, y1: 9.5, fam: 'treasury' });
st.zones.push({ x: 2.5, y: 8.5, r: 0.1, born: -5, until: Infinity, kind: 'scar', x1: 5.5, y1: 8.5, fam: 'marksman' });
// Golden Road (treasury.toll.5) down the last stretch of lane and through the gate
for (const [d0, d1] of [[path.len - 3, path.len], [path.len * 0.42, path.len * 0.42 + 3]]) {
  // laid like the simulation does: the ends are lane points 3 tiles of lane apart (here one across a bend)
  path.at(d0, 0, pt); const x0 = pt.x, y0 = pt.y; path.at(d1, 0, pt);
  st.zones.push({ x: x0, y: y0, r: 0.45, born: -5, until: Infinity, kind: 'road', x1: pt.x, y1: pt.y, fam: 'treasury' });
}

// ?scene=plain: the bare board (frame-time baseline). ?scene=units: every unit kind, champion and boss spread
// along the lane at 60% health, standing still, no towers (health bars and marks against the sprite tops).
const SCENE = q.get('scene') ?? '';
if (SCENE === 'plain' || SCENE === 'units') { st.towers.length = 0; st.enemies.length = 0; st.zones.length = 0; }
if (SCENE === 'plots') {
  // towers on every buildable tile touching a scenery plot (tall forms), to judge the board's scenery against them
  st.towers.length = 0; st.zones.length = 0;
  const around: [TowerId, number, number][] = [
    ['marksman', 4, 0], ['storm', 4, 1], ['rally', 5, 1], ['marksman', 6, 1], ['storm', 7, 1], ['bombard', 8, 1], ['marksman', 9, 2],
    ['storm', 0, 11], ['marksman', 1, 11], ['rally', 2, 11], ['storm', 2, 12], ['marksman', 2, 13],
    ['storm', 9, 11], ['marksman', 8, 11], ['rally', 8, 12], ['storm', 7, 12], ['marksman', 7, 13],
  ];
  for (const [t, c, r] of around) addTower(t, c, r, Math.max(FIRST_AGE[t], st.worldAge));
}
if (SCENE === 'units') {
  const kinds: EnemyId[] = ['mite', 'runner', 'swarmling', 'brute', 'shield', 'splitter', 'healer', 'boss', 'boss'];
  const n = kinds.length * 4;
  for (let i = 0; i < n; i++) {
    const k = kinds[i % kinds.length];
    const e = addEnemy(k, ((i + 0.5) / n) * path.len);
    e.off = 0; place(e);
    if (k === 'boss' && i % kinds.length === 7) { e.ageBoss = false; e.wave = st.wave; }
    e.speed = 0; e.hp = e.maxHp * 0.6; e.marks = (i & 1) ? SM_EXPOSED : SM_POISONED;
  }
}

// ---------- renderer ----------
const fx = new DayFx();
const canvas = document.getElementById('field') as HTMLCanvasElement;
// ?scene=machines: machines of the mastery rework with 0, 1, 2 and 4 modules (plus a legacy tower), the 4-module one
// selected and a new machine being placed. ?scene=mcrowd: 16 machines with two to four modules each.
// Both: a node arrives on a random machine every 1.5 s, sometimes a level. Frame = the world age (use age=3..5).
const machines: Machine[] = [];
function addMachine(c: number, r: number, mods: TowerId[], level: number, overdrive: number): Machine {
  const m = {
    id: nextId++, c, r, x: c + 0.5, y: r + 0.5, legacy: false, level, worldAge: Math.max(0, st.worldAge - 3), points: level, pointsLeft: 0,
    overdrive, spent: 0, nodes: [], modules: [] as Tower[], main: null as Tower | null, frame: st.worldAge, mode: 'first',
  } as unknown as Machine & { modules: Tower[]; main: Tower | null };
  mods.forEach((fam, i) => {
    const t = addTower(fam, c, r, st.worldAge);
    t.host = m; t.grade = Math.max(0, 4 - i); t.buffed = false;
    m.modules.push(t);
  });
  m.main = m.modules[0] ?? null;
  machines.push(m);
  return m;
}
if (SCENE === 'pairs') {
  // every mastery alone (row 3) and all 28 pairs (rows 4, 6, 7, 9, 10), no enemies: can machines be told apart?
  st.towers.length = 0; st.zones.length = 0; st.enemies.length = 0;
  (st as unknown as { machines: Machine[] }).machines = machines;
  ORDER.forEach((f, i) => addMachine(i, 3, [f], 12, 0));
  const slots: [number, number][] = [];
  for (const r of [4, 9, 10]) for (let c = 0; c < 8; c++) slots.push([c, r]);
  for (const r of [6, 7]) for (let c = 2; c < 10; c++) slots.push([c, r]);
  let k = 0;
  for (let i = 0; i < ORDER.length; i++) for (let j = i + 1; j < ORDER.length; j++) { const [c, r] = slots[k++]; addMachine(c, r, [ORDER[i], ORDER[j]], 20, 0); }
}
if (SCENE === 'machines' || SCENE === 'mcrowd') {
  st.towers.length = 0; st.zones.length = 0;
  (st as unknown as { machines: Machine[] }).machines = machines;
  if (SCENE === 'machines') {
    addMachine(2, 3, [], 1, 0);
    addMachine(4, 3, ['bombard'], 6, 0);
    addMachine(6, 3, ['marksman', 'storm'], 24, 0);
    addMachine(4, 6, ['shooter', 'snare'], 47, 3);
    addTower('shooter', 6, 6, st.worldAge); // a legacy tower for comparison
  } else {
    const tiles: [number, number][] = [[0, 3], [2, 3], [4, 3], [6, 3], [9, 3], [0, 6], [3, 6], [5, 6], [7, 6], [9, 6], [1, 9], [3, 9], [5, 9], [7, 9], [2, 12], [6, 12]];
    for (const [c, r] of tiles) {
      const n = 1 + Math.floor(rnd() * 2); // at most two masteries per machine (owner's ruling)
      const pool = [...ORDER];
      const mods: TowerId[] = [];
      for (let k = 0; k < n; k++) mods.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
      addMachine(c, r, mods, 5 + Math.floor(rnd() * 50), rnd() < 0.2 ? 2 : 0);
    }
  }
}

const view: ViewState = { selected: SCENE ? null : st.towers[11], ghost: SCENE ? null : { type: 'marksman', c: 9, r: 3, ok: true }, quality: LOW ? 'low' : 'high' };
if (SCENE === 'machines') {
  view.selected = null;
  // the empty machine selected (ViewState.selectedMachine), points to spend on two, a free item slot on one
  Object.assign(view, { selectedMachine: machines[0], stashHasItem: true });
  Object.assign(machines[1], { pointsLeft: 2 });
  Object.assign(machines[2], { pointsLeft: 1, items: [null], itemSlots: 1 });
  view.ghost = { type: 'shooter', c: 8, r: 6, ok: true, machine: true } as ViewState['ghost'];
}

async function manifest(): Promise<{ m: Manifest; note: string }> {
  if (q.get('standin') === '0') return { m: MANIFEST, note: 'manifest as shipped (no stand-ins)' };
  // the real art of an age counts once its board, unit, boss and tower images all exist; stand-ins elsewhere
  const real: number[] = [];
  if (q.get('real') !== '0') {
    for (let a = 0; a < 6; a++) {
      const md = MANIFEST[AGES[a]];
      if (!md) continue;
      const urls = [md.board.image, md.units.image, md.boss.image, ...Object.values(md.towers).map((t) => t!.image)];
      let ok = true;
      for (const u of urls) {
        try {
          const r = await fetch(u, { method: 'HEAD' });
          if (!r.ok || !(r.headers.get('content-type') ?? '').startsWith('image/')) { ok = false; break; }
        } catch { ok = false; break; }
      }
      if (ok) real.push(a);
    }
  }
  const missing = [0, 1, 2, 3, 4, 5].filter((a) => real.indexOf(a) < 0);
  const m = missing.length ? await makeStandinManifest(path, missing) : ({} as Manifest);
  for (const a of real) m[AGES[a]] = MANIFEST[AGES[a]];
  const note = real.length === 6 ? 'REAL art for all six ages' : real.length ? `REAL art: ${real.map((a) => AGES[a]).join(', ')}; stand-ins: ${missing.map((a) => AGES[a]).join(', ')}` : 'stand-in atlases for all ages';
  return { m, note };
}

const { m, note } = await manifest();
const renderer = new SpriteRenderer(canvas, fx, view, m);
renderer.setState(st as unknown as RenderState);
(window as unknown as Record<string, unknown>).__renderer = renderer;
(window as unknown as Record<string, unknown>).__st = st;
(window as unknown as Record<string, unknown>).__fx = fx;
(window as unknown as Record<string, unknown>).__view = view;
(window as unknown as Record<string, unknown>).__pause = (p: boolean) => { paused = p; };

function fit() {
  const w = q.has('w') ? Number(q.get('w')) : Math.min(window.innerWidth, 520);
  renderer.resize(w, w * 1.5, window.devicePixelRatio || 1);
}
fit();
window.addEventListener('resize', fit);

// icons
{
  const r1 = document.getElementById('icons1')!, r2 = document.getElementById('icons2')!, r3 = document.getElementById('icons3')!;
  for (const t of ORDER) r1.appendChild(renderer.towerIcon(t, 40, FIRST_AGE[t]));
  for (const t of ORDER) r2.appendChild(renderer.towerIcon(t, 40, 4));
  for (const e of ['mite', 'runner', 'swarmling', 'brute', 'shield', 'splitter', 'healer', 'boss'] as EnemyId[]) r3.appendChild(renderer.enemyIcon(e, 30));
}

// ---------- fake simulation ----------
const STATUS = [SM_SLOWED, SM_FROZEN, SM_POISONED, SM_BURNING, SM_EXPOSED, SM_CRACKED, SM_GILDED, SM_CHARGED];
if (!SCENE) for (let i = 0; i < st.enemies.length; i++) if (rnd() < 0.3) st.enemies[i].marks = STATUS[i % 8] | (rnd() < 0.3 ? STATUS[(i + 3) % 8] : 0);

function target(t: Tower): Enemy | null {
  let best: Enemy | null = null, bd = -1;
  const r2 = t.s.range * t.s.range;
  for (const e of st.enemies) {
    const dx = e.x - t.x, dy = e.y - t.y;
    if (dx * dx + dy * dy <= r2 && e.d > bd) { bd = e.d; best = e; }
  }
  return best;
}
function hurt(e: Enemy, amt: number) {
  e.flash = 1;
  e.hp -= amt;
  if (rnd() < (STRESS ? 1 : 0.15)) { const crit = rnd() < 0.08; fx.text(e.x, e.y - e.r, String(Math.round(amt * (crit ? 4 : 1))), crit ? 'crit' : 'dmg'); }
  if (e.hp <= 0) {
    fx.death(e);
    if (rnd() < 0.1) fx.text(e.x, e.y, '' + Math.ceil(rnd() * 12), 'gold');
    e.hp = e.maxHp; e.shield = e.maxShield;
    e.d = rnd() * 1.2; e.walk = e.d; e.age = renderer ? (st.worldAge as AgeIx) : e.age;
    place(e);
  }
}
function fire(t: Tower, e: Enemy) {
  t.angle = Math.atan2(e.y - t.y, e.x - t.x);
  t.recoil = 1;
  fx.towerEvent(t, 'fire');
  const look = SHOT_LOOK[t.type][t.age];
  switch (t.type) {
    case 'shooter': fx.tracer(t.x, t.y, e.x, e.y, t.def.color, look, t.age); fx.hit(e.x, e.y, ''); hurt(e, 8); break;
    case 'marksman': {
      const dx = e.x - t.x, dy = e.y - t.y, l = Math.hypot(dx, dy) || 1;
      fx.beam(t.x, t.y, t.x + dx / l * t.s.range, t.y + dy / l * t.s.range, 0.35, t.def.color, look, t.age); hurt(e, 40); break;
    }
    case 'bombard': case 'plague':
      path.at(Math.min(path.len, e.d + e.speed * 0.8), e.off, pt);
      {
        // Direct Hit (heavy path tier 4) homes on its enemy: the simulation's shells carry it as `aim`
        const aim = t.type === 'bombard' && (t.paths?.[1] ?? 0) >= 4 ? e : null;
        st.shells.push({ kind: t.type, x0: t.x, y0: t.y, x1: aim ? e.x : pt.x, y1: aim ? e.y : pt.y, t0: st.time, dur: 0.8, radius: 0.9, look, age: t.age, size: 1, high: 1, aim } as Shell);
      }
      break;
    case 'snare': fx.ring(t.x, t.y, t.s.range, t.def.color); break;
    case 'storm': {
      const pts = [t.x, t.y, e.x, e.y];
      let cur = e;
      for (let k = 0; k < 3; k++) {
        let best: Enemy | null = null, bd = 1.6 * 1.6;
        for (const o of st.enemies) { if (o === cur) continue; const d2 = (o.x - cur.x) ** 2 + (o.y - cur.y) ** 2; if (d2 < bd && pts.indexOf(o.x) < 0) { bd = d2; best = o; } }
        if (!best) break;
        pts.push(best.x, best.y); cur = best;
      }
      fx.bolt(pts, t.def.color);
      for (let k = 2; k < pts.length; k += 2) fx.hit(pts[k], pts[k + 1], '');
      hurt(e, 20);
      break;
    }
  }
}

const tierList = Object.keys(TIERS);
let nodeAt = 1;
let abilityAt = 0, abilityIx = 0, advanceAt = 3, pickAt = 5, sellAt = 7;
function step(dt: number) {
  st.time += dt;
  for (const e of st.enemies) {
    const frozen = (e.marks & SM_FROZEN) !== 0;
    if (!frozen) { e.d += e.speed * dt * ((e.marks & SM_SLOWED) ? 0.5 : 1); e.walk = e.d; }
    if (e.d >= path.len) {
      if (rnd() < 0.05) fx.leak(e);
      e.d = 0; e.walk = 0; e.age = st.worldAge;
    }
    place(e);
    e.flash = Math.max(0, e.flash - dt * 6);
  }
  for (const t of st.towers) {
    t.recoil = Math.max(0, t.recoil - dt * 6);
    if (t.type === 'rally') continue;
    if (t.type === 'treasury') {
      if ((t.cd -= dt) <= 0) { t.cd = 3 + rnd() * 2; fx.text(t.x, t.y - 0.4, '' + (5 + Math.floor(rnd() * 20)), 'gold'); fx.towerEvent(t, 'fire'); }
      continue;
    }
    if ((t.cd -= dt) > 0) continue;
    const e = target(t);
    if (!e) continue;
    t.cd = 1 / (t.s.rate * (STRESS ? 1.5 : 1));
    fire(t, e);
  }
  for (let i = st.shells.length - 1; i >= 0; i--) {
    const s = st.shells[i];
    const aim = (s as Shell & { aim?: Enemy | null }).aim;
    if (aim) { s.x1 = aim.x; s.y1 = aim.y; }
    if (st.time < s.t0 + s.dur) continue;
    st.shells.splice(i, 1);
    if (s.kind === 'bombard') fx.blast(s.x1, s.y1, 0.9, '');
    else fx.ability('plague.flood.3', s.x1, s.y1, s.x1, s.y1, 0.5, null);
    for (const e of st.enemies) if ((e.x - s.x1) ** 2 + (e.y - s.y1) ** 2 < 0.6) hurt(e, 25);
  }
  for (const t of st.towers) if (t.meter >= 0) t.meter = (t.meter + dt * 0.2) % 1.2;
  // abilities: walk through every tier id, a few per second
  if (machines.length && st.time > nodeAt) {
    nodeAt = st.time + 1.5;
    const m = machines[Math.floor(rnd() * machines.length)];
    const t = m.modules[Math.floor(rnd() * m.modules.length)];
    if (t) fx.machineEvent(m, 'node', 'spine:' + t.type + ':2');
    if (rnd() < 0.4) { (m as { level: number }).level++; fx.machineEvent(m, 'level'); }
  }
  if (SCENE) { fx.update(dt); return; }
  if (st.time > abilityAt) {
    abilityAt = st.time + (STRESS ? 0.15 : 0.4);
    const id = tierList[abilityIx++ % tierList.length];
    const e = st.enemies[Math.floor(rnd() * st.enemies.length)];
    const fam = id.slice(0, id.indexOf('.'));
    const t = st.towers.find((x) => x.type === fam) ?? st.towers[0];
    fx.ability(id, e.x, e.y, rnd() < 0.4 ? t.x : e.x, rnd() < 0.4 ? t.y : e.y, 0.8, t);
  }
  if (st.time > advanceAt) {
    advanceAt = st.time + 4;
    const t = st.towers.filter((x) => x.age < 5)[Math.floor(rnd() * 10)];
    if (t) { t.age = (t.age + 1) as AgeIx; t.advancedAt = st.time; fx.towerEvent(t, 'advance'); fx.text(t.x, t.y - 0.6, AGES[t.age].toUpperCase(), 'info', ROLE[t.type]); }
  }
  if (st.time > pickAt) { pickAt = st.time + 3.3; const t = st.towers[Math.floor(rnd() * st.towers.length)]; fx.towerEvent(t, 'pick'); fx.towerEvent(t, 'upgrade'); }
  if (st.time > sellAt) {
    sellAt = st.time + 6;
    const t = st.towers[Math.floor(rnd() * st.towers.length)];
    if (t !== view.selected) {
      fx.towerEvent(t, 'sell');
      t.born = st.time + 0.5; // re-placed half a second later
      setTimeout(() => fx.towerEvent(t, 'place'), 500);
    }
  }
  fx.update(dt);
}

function advanceWorld() {
  if (st.worldAge >= 5) return;
  st.worldAge = (st.worldAge + 1) as AgeIx;
  st.wave = st.worldAge * 30 + 1;
  st.worldAgeAt = st.time;
  fx.worldAge(st.worldAge, st.wave);
}
window.addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === 'a') advanceWorld();
  if (k === 'r') { st.worldAge = 0; st.wave = 7; renderer.setState(st as unknown as RenderState); }
  if (k === 'b') { const b = st.enemies.find((e) => e.type === 'boss'); if (b) { b.d = 0.5; place(b); fx.spawn(b); } }
  if (k === 's') { const i = st.towers.indexOf(view.selected!); view.selected = st.towers[(i + 1) % st.towers.length]; }
  if (k === 'g') view.ghost = view.ghost ? null : { type: 'marksman', c: 9, r: 3, ok: true };
});
(window as unknown as Record<string, unknown>).__advance = advanceWorld;

// ---------- loop and measurement ----------
let last = performance.now();
let paused = q.has('paused');
/** ?freeze=1 (with ?paused=1): every frame drawn at the same clock, for pixel comparisons. */
const FREEZE = q.has('freeze');
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!paused) step(dt);
  renderer.draw(FREEZE ? 10000 : now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
setInterval(() => {
  const mem = renderer.memory();
  info.textContent = `${note}\nworld ${AGES[st.worldAge]} | ${st.enemies.length} units, ${st.towers.length} towers | particles ${fx.pCount} | waiting for ${renderer.loading} | stand-ins ${renderer.standins} | decoded art ${mem.images} images ${(mem.bytes / 1048576).toFixed(1)} MB\nkeys: A advance world, R reset, B boss, S select, G ghost`;
}, 500);

/** Draw cost: mean ms per draw() call (JS issuing only) and with rasterisation forced (dev-only readback). */
(window as unknown as Record<string, unknown>).__measure = (frames = 120) => {
  paused = true;
  const ctx = canvas.getContext('2d')!;
  const js: number[] = [], sync: number[] = [];
  let t = performance.now();
  for (let i = 0; i < frames; i++) {
    step(1 / 60);
    t += 16.7;
    const a = performance.now();
    renderer.draw(t);
    const b = performance.now();
    ctx.getImageData(0, 0, 1, 1);
    const c = performance.now();
    js.push(b - a); sync.push(c - a);
  }
  paused = false;
  const med = (v: number[]) => { const s = [...v].sort((x, y) => x - y); return +s[s.length >> 1].toFixed(2); };
  const mean = (v: number[]) => +(v.reduce((x, y) => x + y, 0) / v.length).toFixed(2);
  return { jsMedian: med(js), jsMean: mean(js), syncMedian: med(sync), syncMean: mean(sync), units: st.enemies.length, towers: st.towers.length, particles: fx.pCount };
};
