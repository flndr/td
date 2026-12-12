// Dev scenes for the board view, driven by createTestFight. Open /src/rpg/view/dev.html?scene=<name>.
// Mechanics that are not written yet are stood in by injected events, links, fields and projectiles, so that
// every look can be judged without the game. ?shot=1 hides the bars; ?bench=1 records frame times in
// window.__bench; ?low=1 starts in low quality.
import { createTestFight, type EnemyKind, type EnemyView, type FieldKind, type FieldView, type FightEvent, type FightEventType,
  type FightTest, type EventReader, type LinkKind, type LinkView, type ProjectileKind, type ProjectileView, type TowerView,
  ST_BURNING, ST_CHARGED, ST_EXPOSED, ST_LOCKED, ST_MARKED, ST_RESISTING, ST_SHIELDED, ST_SHREDDED, ST_SLOWED, ST_STUNNED } from '../sim';
import { PATHS, type WeaponId } from '../contract';
import { examples } from '../ui/examples';
import { WEAPONS } from '../data';
import { createBoardView, type BoardView, type Fight } from './index';
import { elementScenes } from './dev-elements';
import { enemyScenes } from './dev-enemies';

/* ---------------------------------------------------------------- injection */

class FakeP implements ProjectileView {
  id = 0; kind: ProjectileKind = 'bullet'; look = ''; tower = -1; weapon: WeaponId = 'gunner';
  x = 0; y = 0; z = 0; angle = 0; x0 = 0; y0 = 0; tx = 0; ty = 0; t = 0; size = 1;
  // dev state
  vx = 0; vy = 0; age = 0; life = 1; turn = 0; speed = 4;
}
class FakeL implements LinkView {
  id = 0; kind: LinkKind = 'tether'; look = ''; tower = -1; x0 = 0; y0 = 0; x1 = 0; y1 = 0; a = -1; b = -1; power = 0; width = 0.08;
}
class FakeF implements FieldView {
  id = 0; kind: FieldKind = 'field'; look = ''; tower = -1; line = false; x = 0; y = 0; x1 = 0; y1 = 0; r = 0.5; born = 0; until = Infinity; power = 1;
}

class Inject {
  events: FightEvent[] = [];
  links: FakeL[] = [];
  fields: FakeF[] = [];
  projectiles: FakeP[] = [];
  over = new Map<number, Partial<Record<'status' | 'charge' | 'lock' | 'shield' | 'maxShield', number>>>();
  private wrapped = new Map<number, EnemyView>();
  /** Towers shown with another head: id -> spec (PATHS id) and secondary. */
  looks = new Map<number, { spec: string; secondary: WeaponId | null }>();
  private wrappedT = new Map<number, TowerView>();
  wrapTower(t: TowerView): TowerView {
    const o = this.looks.get(t.id);
    if (!o) return t;
    let w = this.wrappedT.get(t.id);
    if (!w) {
      w = Object.create(t) as TowerView;
      Object.defineProperty(w, 'sheet', { value: { ...t.sheet, spec: o.spec === 'plain' ? null : { id: o.spec, name: o.spec, keystoneName: o.spec } } });
      Object.defineProperty(w, 'build', { value: { ...t.build, secondary: o.secondary } });
      this.wrappedT.set(t.id, w);
    }
    return w;
  }
  ev(type: FightEventType, o: Partial<FightEvent>): void {
    this.events.push({ type, time: 0, tower: -1, enemy: -1, weapon: null, x: 0, y: 0, x1: 0, y1: 0, r: 0, amount: 0, cause: null, name: '', ...o });
  }
  wrapEnemy(e: EnemyView): EnemyView {
    const o = this.over.get(e.id);
    if (!o) return e;
    let w = this.wrapped.get(e.id);
    if (!w || Object.getPrototypeOf(w) !== e) { w = Object.create(e) as EnemyView; this.wrapped.set(e.id, w); }
    Object.assign(w, o);
    return w;
  }
}

let nextFake = 1_000_000;

/** A reader of the fight's events with the scene's injected events appended. */
function injectedReader(f: FightTest, inj: Inject): EventReader {
  const r = FightProto.subscribe.call(f);
  const buf: FightEvent[] = [];
  return {
    drain() {
      const a = r.drain();
      if (!inj.events.length) return a;
      buf.length = 0; for (const e of a) buf.push(e); for (const e of inj.events) buf.push(e); inj.events = [];
      return buf;
    },
    close() { r.close(); },
  };
}
let FightProto: { subscribe(this: FightTest): EventReader };

function wrap(f: FightTest, inj: Inject): Fight {
  const ens: EnemyView[] = [];
  const tws: TowerView[] = [];
  return new Proxy(f as unknown as Fight, {
    get(target, prop) {
      const t = target as unknown as FightTest;
      if (prop === 'subscribe') return () => injectedReader(t, inj);
      if (prop === 'links') return inj.links.length ? [...t.links, ...inj.links] : t.links;
      if (prop === 'fields') return inj.fields.length ? [...t.fields, ...inj.fields] : t.fields;
      if (prop === 'projectiles') return inj.projectiles.length ? [...t.projectiles, ...inj.projectiles] : t.projectiles;
      if (prop === 'towers' && inj.looks.size) { tws.length = 0; for (const tw of t.towers) tws.push(inj.wrapTower(tw)); return tws; }
      if (prop === 'enemies') {
        if (!inj.over.size) return t.enemies;
        ens.length = 0;
        for (const e of t.enemies) ens.push(inj.wrapEnemy(e));
        return ens;
      }
      const v = Reflect.get(target, prop, target);
      return typeof v === 'function' ? v.bind(target) : v;
    },
  });
}

/* ---------------------------------------------------------------- helpers */

const EX = (() => { try { return examples(); } catch { return []; } })();
function exampleFor(w: WeaponId) { return EX.find((e) => e.build.weapon === w) ?? null; }

function place(f: FightTest, w: WeaponId, c: number, r: number, level = 1, build = false): TowerView | null {
  const res = f.place(w, c, r);
  if (!res.ok) return null;
  const t = res.tower;
  if (level > 1) f.setLevel(t.id, level);
  if (build) {
    const ex = exampleFor(w);
    if (ex) { f.setLevel(t.id, 40); f.setBuild(t.id, { ...ex.build, level: 40, xp: 0 }); }
  }
  return f.tower(t.id);
}

/** Buys a tower its specialization keystone through the fight's own commands: the path's nodes first. */
function specialize(f: FightTest, id: number, w: WeaponId, path: string): void {
  const nodes = WEAPONS[w].primary;
  const p = PATHS[w].find((q) => q.id === path);
  if (!p) return;
  const ks = `p:${w}/${p.keystone}`;
  for (let i = 0; i < 90; i++) {
    if (f.buy(id, ks).ok) return;
    let bought = false;
    for (const n of [...nodes].sort((a, b) => a.row - b.row)) {
      if (n.kind === 'keystone' || (n.path && n.path !== path)) continue;
      if (f.buy(id, n.id).ok) { bought = true; break; }
    }
    if (!bought) return;
  }
}

function crowd(f: FightTest, n: number, d0: number, d1: number, hp: number, kinds: EnemyKind[] = ['mite', 'mite', 'runner', 'swarmling', 'brute', 'shield', 'healer', 'splitter'], speed?: number): void {
  for (let i = 0; i < n; i++) {
    const kind = kinds[i % kinds.length];
    f.spawn(kind, { d: d0 + ((d1 - d0) * i) / Math.max(1, n - 1), off: ((i * 7) % 5 - 2) * 0.12, hp, speed });
  }
}

/** Keeps a crowd walking: respawns at the lane start. */
function feed(f: FightTest, want: number, hp: number, kinds?: EnemyKind[]): void {
  let alive = 0;
  for (const e of f.enemies) if (e.alive) alive++;
  const add = Math.min(6, want - alive);
  for (let i = 0; i < add; i++) crowd(f, 1, 1 + Math.random() * 2, 1, hp, kinds ? [kinds[Math.floor(Math.random() * kinds.length)]] : undefined);
}

function alive(f: FightTest): EnemyView[] { return f.enemies.filter((e) => e.alive); }

/* ---------------------------------------------------------------- scenes */

interface Scene {
  name: string;
  proxy?: boolean;
  setup(f: FightTest, inj: Inject, s: State): void;
  tick?(f: FightTest, inj: Inject, s: State, dt: number): void;
  /** After the fight's step (element scenes re-assert their synthetic state here). */
  post?(f: FightTest, inj: Inject, s: State): void;
}
interface State { t: number; acc: Record<string, number>; sel: number | null; view: BoardView | null; ids: number[]; tapped: number | null }

function every(s: State, key: string, period: number, dt: number): boolean {
  s.acc[key] = (s.acc[key] ?? 0) + dt;
  if (s.acc[key] >= period) { s.acc[key] -= period; return true; }
  return false;
}

const SPOTS: [number, number][] = [[2, 3], [4, 3], [6, 3], [3, 6], [5, 6], [7, 6], [2, 9], [4, 9], [6, 9], [3, 4], [5, 4], [7, 4], [2, 7], [4, 7], [6, 7], [3, 10], [5, 10], [7, 10]];

const ALL: WeaponId[] = ['gunner', 'cannon', 'missile', 'railgun', 'arc', 'beam'];

function weaponScene(w: WeaponId): Scene {
  return {
    name: w,
    setup(f, _i, s) {
      place(f, w, 3, 3, 12);
      const b = place(f, w, 5, 4, 40, true);
      place(f, w, 6, 6, 25);
      place(f, w, 3, 7, 8);
      if (b) s.sel = b.id;
      crowd(f, 34, 6, 26, 4000);
    },
    tick(f, _i, _s) { feed(f, 34, 4000); },
  };
}

const SCENES: Scene[] = [
  {
    name: 'weapons',
    setup(f) {
      ALL.forEach((w, i) => place(f, w, SPOTS[i][0], SPOTS[i][1], 5 + i * 6, i % 2 === 1));
      crowd(f, 40, 5, 28, 3000);
    },
    tick(f) { feed(f, 40, 3000); },
  },
  ...ALL.map(weaponScene),
  {
    name: 'boss',
    setup(f) {
      ALL.forEach((w, i) => place(f, w, SPOTS[i][0], SPOTS[i][1], 30, true));
      f.spawn('boss', { d: 12, hp: 2e6 });
      f.spawn('champion', { d: 17, hp: 4e5 });
      f.spawn('champion', { d: 8, off: 0.2, hp: 4e5 });
      crowd(f, 20, 4, 24, 5000);
    },
    tick(f) { feed(f, 24, 5000); },
  },
  {
    name: 'blasts', proxy: true,
    setup(f) {
      place(f, 'cannon', 4, 3, 30, true); place(f, 'missile', 5, 6, 30, true);
      crowd(f, 24, 8, 26, 1e6, undefined, 0.15);
    },
    tick(f, inj, s, dt) {
      if (every(s, 'b', 0.55, dt)) {
        const k = Math.floor(s.t / 0.55) % 6;
        const R = [0.5, 0.9, 1.4, 2.2, 1.0, 1.2][k];
        const name = ['cannon.blast', 'cannon.blast', 'cannon.heavyArtillery', 'cannon.siegeCannon', 'gunner+cannon.blast', 'cannon+missile.swarm'][k];
        const e = alive(f)[(k * 5) % Math.max(1, alive(f).length)];
        const x = e ? e.x : 5, y = e ? e.y : 7;
        inj.ev('explosion', { x, y, r: R, tower: f.towers[0]?.id ?? -1, name });
      }
      if (every(s, 'r', 1.3, dt)) inj.ev('effect', { name: 'cannon.shockwave', x: 2.5, y: 8.5, r: 1.6, tower: f.towers[0]?.id ?? -1 });
      if (every(s, 'o', 2.1, dt)) inj.ev('effect', { name: 'missile+beam.orbitalStrike', x: 6.5, y: 11.5, r: 1.2, tower: f.towers[1]?.id ?? -1 });
    },
  },
  {
    name: 'lightning', proxy: true,
    setup(f, inj) {
      place(f, 'arc', 4, 3, 30, true); place(f, 'gunner', 5, 6, 30, true);
      crowd(f, 22, 9, 25, 1e6, ['mite', 'brute', 'shield', 'runner'], 0.08);
      // a live line and a static link
      const lf = new FakeF(); lf.id = nextFake++; lf.kind = 'live'; lf.line = true; lf.look = 'railgun+arc.liveLine'; lf.x = 1.5; lf.y = 9.2; lf.x1 = 7.5; lf.y1 = 9.6; lf.r = 0.18; inj.fields.push(lf);
      const fd = new FakeF(); fd.id = nextFake++; fd.kind = 'field'; fd.look = 'gunner+arc.field'; fd.x = 5.5; fd.y = 6.5; fd.r = 1.1; inj.fields.push(fd);
    },
    tick(f, inj, s, dt) {
      const es = alive(f);
      if (es.length < 4) return;
      const tw = f.towers[0], tg = f.towers[1];
      if (every(s, 'c', 0.42, dt)) {
        // a chain of 5 jumps: primary Arc cyan-white
        const start = Math.floor(s.t * 3) % (es.length - 5);
        for (let k = 0; k < 5; k++) inj.ev('chain', { x: es[start + k].x, y: es[start + k].y, x1: es[start + k + 1].x, y1: es[start + k + 1].y, enemy: es[start + k + 1].id, tower: tw.id, name: 'arc.chain' });
      }
      if (every(s, 'p', 0.9, dt)) {
        // the Gunner's lent chaining (secondary: purple)
        const a = es[(Math.floor(s.t) * 3) % es.length], b = es[(Math.floor(s.t) * 3 + 2) % es.length], c = es[(Math.floor(s.t) * 3 + 4) % es.length];
        inj.ev('chain', { x: a.x, y: a.y, x1: b.x, y1: b.y, enemy: b.id, tower: tg.id, name: 'gunner+arc.overload' });
        inj.ev('chain', { x: b.x, y: b.y, x1: c.x, y1: c.y, enemy: c.id, tower: tg.id, name: 'gunner+arc.overload' });
      }
      if (every(s, 'd', 1.1, dt)) { const e = es[Math.floor(s.t * 7) % es.length]; inj.ev('discharge', { x: e.x, y: e.y, enemy: e.id, r: 0.9, tower: tw.id, name: 'arc.charge' }); }
      if (every(s, 'h', 1.7, dt)) { const e = es[Math.floor(s.t * 5) % es.length]; inj.ev('effect', { x: e.x, y: e.y, enemy: e.id, r: 1, tower: tg.id, name: 'gunner+arc.thunderstorm' }); }
    },
  },
  {
    name: 'beams', proxy: true,
    setup(f, inj, s) {
      const b = place(f, 'beam', 4, 3, 30, true); place(f, 'railgun', 6, 6, 30); place(f, 'arc', 3, 9, 20); place(f, 'missile', 6, 9, 20);
      crowd(f, 16, 9, 22, 1e6, ['brute', 'mite', 'shield'], 0.1);
      if (b) s.sel = b.id;
      const sc = new FakeF(); sc.id = nextFake++; sc.kind = 'scorch'; sc.look = 'beam.scorch'; sc.x = 2.5; sc.y = 5.5; sc.r = 0.7; inj.fields.push(sc);
      const st = new FakeF(); st.id = nextFake++; st.kind = 'strike'; st.look = 'missile+beam.orbitalStrike'; st.x = 7.6; st.y = 11.5; st.r = 0.45; inj.fields.push(st);
    },
    tick(f, inj, s) {
      const es = alive(f);
      if (es.length < 6) return;
      inj.links.length = 0;
      const t2 = f.towers[1], t3 = f.towers[2];
      const mk = (kind: LinkKind, look: string, tower: TowerView | undefined, a: EnemyView | null, b: EnemyView, power: number, width: number) => {
        const l = new FakeL(); l.id = 9000 + inj.links.length; l.kind = kind; l.look = look; l.tower = tower ? tower.id : -1;
        l.a = a ? a.id : -1; l.b = b.id; l.x0 = a ? a.x : tower!.x; l.y0 = a ? a.y : tower!.y; l.x1 = b.x; l.y1 = b.y; l.power = power; l.width = width;
        inj.links.push(l);
      };
      mk('held', 'railgun+beam.held', t2, null, es[2], 1, 0.06);
      mk('tether', 'arc+beam.tether', t3, es[3], es[4], 0.5, 0.05);
      mk('link', 'arc.link', t3, es[4], es[5], 0.5, 0.05);
      mk('tracer', 'railgun+gunner.tracer', t2, null, es[0], 0.3, 0.02);
      mk('beam', 'missile+beam.lens', f.towers[3], null, es[1], 0.5 + 0.5 * Math.sin(s.t), 0.08);
    },
  },
  {
    name: 'rounds', proxy: true,
    setup(f) {
      ALL.forEach((w, i) => place(f, w, SPOTS[i][0], SPOTS[i][1], 20));
      crowd(f, 12, 10, 24, 1e7, ['brute', 'mite'], 0.05);
    },
    tick(f, inj, s, dt) {
      // special rounds by look, missiles that visibly steer, lobbed shells and bomblets
      for (const p of inj.projectiles) {
        p.age += dt;
        if (p.kind === 'shell' || p.kind === 'bomblet') {
          p.t = Math.min(1, p.age / p.life);
          p.x = p.x0 + (p.tx - p.x0) * p.t; p.y = p.y0 + (p.ty - p.y0) * p.t; p.z = 4 * 1.2 * p.t * (1 - p.t) * (p.kind === 'bomblet' ? 0.5 : 1);
        } else {
          if (p.kind === 'missile' || p.kind === 'rocket') {
            const want = Math.atan2(p.ty - p.y, p.tx - p.x);
            let d = want - p.angle; d = ((d + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
            p.angle += Math.max(-p.turn * dt, Math.min(p.turn * dt, d));
          }
          p.x += Math.cos(p.angle) * p.speed * dt; p.y += Math.sin(p.angle) * p.speed * dt;
          p.t = Math.min(1, p.age / p.life);
        }
      }
      for (let i = inj.projectiles.length - 1; i >= 0; i--) {
        const p = inj.projectiles[i];
        if (p.age >= p.life || Math.hypot(p.tx - p.x, p.ty - p.y) < 0.15) {
          if (p.kind === 'shell') inj.ev('explosion', { x: p.tx, y: p.ty, r: 0.9, tower: p.tower, name: p.look || 'cannon.blast' });
          else if (p.kind === 'missile' || p.kind === 'rocket') inj.ev('explosion', { x: p.x, y: p.y, r: p.kind === 'rocket' ? 0.4 : 0.7, tower: p.tower, name: p.look || 'missile.warhead' });
          inj.projectiles.splice(i, 1);
        }
      }
      const es = alive(f);
      if (!es.length) return;
      const T = (w: WeaponId) => f.towers.find((t) => t.weapon === w)!;
      const shoot = (kind: ProjectileKind, look: string, w: WeaponId, speed: number, life: number, turn = 0, spread = 0) => {
        const t = T(w);
        const e = es[Math.floor(Math.random() * es.length)];
        const p = new FakeP(); p.id = nextFake++; p.kind = kind; p.look = look; p.tower = t.id; p.weapon = w;
        p.x = p.x0 = t.x; p.y = p.y0 = t.y; p.tx = e.x; p.ty = e.y; p.speed = speed; p.life = life; p.turn = turn;
        p.angle = Math.atan2(e.y - t.y, e.x - t.x) + spread * (Math.random() - 0.5);
        inj.projectiles.push(p);
      };
      if (every(s, 'g1', 0.09, dt)) shoot('bullet', '', 'gunner', 14, 0.6);
      if (every(s, 'g2', 0.2, dt)) shoot('bullet', 'gunner+arc.overload', 'gunner', 11, 0.7);
      if (every(s, 'g3', 0.3, dt)) shoot('bullet', 'gunner+arc.thunderstrike', 'gunner', 11, 0.7);
      if (every(s, 'c1', 0.8, dt)) shoot('shell', '', 'cannon', 0, 0.9);
      if (every(s, 'c2', 1.3, dt)) shoot('shell', 'cannon+missile.guided', 'cannon', 0, 0.9);
      if (every(s, 'c3', 0.5, dt)) shoot('bomblet', 'cannon.bomblets', 'cannon', 0, 0.6);
      if (every(s, 'm1', 0.35, dt)) shoot('missile', '', 'missile', 5, 3, 3.5, 2.4);
      if (every(s, 'm2', 0.5, dt)) shoot('rocket', 'gunner+missile.rocket', 'missile', 7, 2, 5, 2);
      if (every(s, 'r1', 0.6, dt)) shoot('slug', 'railgun.massDriver', 'railgun', 9, 0.9);
      if (every(s, 'a1', 0.25, dt)) shoot('spark', 'arc.deathSpark', 'arc', 5, 0.8);
      if (every(s, 'f1', 0.12, dt)) shoot('fragment', 'cannon+missile.fragments', 'beam', 8, 0.4, 0, 1.6);
    },
  },
  {
    name: 'status', proxy: true,
    setup(f, inj) {
      place(f, 'beam', 4, 3, 20); place(f, 'arc', 5, 6, 10);
      const bits = [ST_STUNNED, ST_SLOWED, ST_BURNING, ST_MARKED, ST_EXPOSED, ST_SHREDDED, ST_CHARGED, ST_LOCKED, ST_SHIELDED, ST_RESISTING, ST_EXPOSED | ST_SHREDDED | ST_BURNING, ST_STUNNED | ST_MARKED | ST_LOCKED];
      const kinds: EnemyKind[] = ['mite', 'brute', 'runner', 'mite', 'brute', 'shield', 'mite', 'brute', 'shield', 'swarmling', 'splitter', 'healer'];
      bits.forEach((b, i) => {
        const e = f.spawn(kinds[i], { d: 26 + i * 0.62, hp: 1e9, speed: 0 });
        inj.over.set(e.id, { status: b, charge: b & ST_CHARGED ? 0.7 : 0, lock: b & ST_LOCKED ? (i === 7 ? 0.55 : 1) : 0, shield: b & ST_SHIELDED ? 60 : 0, maxShield: b & ST_SHIELDED ? 100 : 0 });
      });
      f.spawn('champion', { d: 12, hp: 1e9, speed: 0 });
      f.spawn('boss', { d: 16.5, hp: 1e9, speed: 0 });
    },
    tick(f, inj, s, dt) {
      // hurt some so the bars show
      if (every(s, 'h', 0.5, dt)) for (const e of alive(f)) (e as { hp: number }).hp = e.maxHp * (0.35 + 0.6 * ((e.id * 37) % 10) / 10);
      void inj;
    },
  },
  {
    name: 'numbers', proxy: true,
    setup(f) {
      place(f, 'gunner', 3, 3, 30, true); place(f, 'gunner', 5, 4, 30); place(f, 'gunner', 6, 6, 20); place(f, 'railgun', 4, 6, 30, true);
      crowd(f, 40, 5, 26, 6000);
    },
    tick(f, inj, s, dt) {
      feed(f, 40, 6000);
      if (every(s, 'big', 0.7, dt)) {
        const es = alive(f); if (!es.length) return;
        const e = es[Math.floor(s.t * 13) % es.length];
        inj.ev('crit', { enemy: e.id, x: e.x, y: e.y, amount: 51234 + Math.floor(s.t) * 977, tower: f.towers[3]?.id ?? -1, cause: 'attack' });
        const e2 = es[Math.floor(s.t * 7) % es.length];
        inj.ev('hit', { enemy: e2.id, x: e2.x, y: e2.y, amount: 1.3e6, tower: f.towers[3]?.id ?? -1, cause: 'attack' });
      }
    },
  },
  {
    name: 'place', proxy: true,
    setup(f, _i, s) {
      const a = place(f, 'gunner', 3, 3, 9, true); place(f, 'missile', 6, 6, 12); place(f, 'railgun', 3, 9, 4);
      if (a) s.sel = a.id;
      crowd(f, 16, 6, 24, 3000);
    },
    tick(f, inj, s, dt) {
      feed(f, 16, 3000);
      s.view?.ghost({ weapon: 'cannon', c: 5, r: 3, ok: true, range: 3 });
      if (every(s, 'lv', 2.2, dt)) { const t = f.towers[1]; inj.ev('levelUp', { tower: t.id, x: t.x, y: t.y, amount: t.level + 1 }); }
      if (every(s, 'pl', 3.1, dt)) { const t = f.towers[2]; inj.ev('build', { tower: t.id, x: t.x, y: t.y }); }
      if (every(s, 'g', 1.5, dt)) inj.ev('gold', { x: 5, y: 0.8, amount: 120 });
    },
  },
  {
    name: 'ghostbad', proxy: false,
    setup(f, _i, s) { place(f, 'arc', 3, 3, 9); crowd(f, 10, 6, 24, 3000); s.acc.g = 0; },
    tick(f, _i, s) { feed(f, 10, 3000); s.view?.ghost({ weapon: 'railgun', c: 4, r: 2, ok: false, range: 4 }); },
  },
  {
    name: 'heads', proxy: true,
    setup(f, inj) {
      // every weapon's plain head and its three specialization heads (one row each), the last column with hardware
      const rows = [3, 4, 6, 7, 9, 10];
      ALL.forEach((w, i) => {
        const specs = ['plain', ...PATHS[w].map((p) => p.id)];
        specs.forEach((sp, j) => {
          const c = [2, 4, 6, 9][j] ?? 2, r = rows[i];
          const t = place(f, w, c, r, 10 + i * 5 + j);
          if (t) inj.looks.set(t.id, { spec: sp, secondary: j === 3 ? (w === 'arc' ? 'gunner' : 'arc') : null });
        });
      });
      crowd(f, 30, 4, 30, 1e6, undefined, 0.2);
    },
  },
  {
    name: 'keystones',
    setup(f) {
      // all 18 specialization keystones at level 30, one row per weapon
      const rows = [3, 4, 6, 7, 9, 10];
      ALL.forEach((w, i) => PATHS[w].forEach((p, j) => {
        const t = place(f, w, [2, 4, 6][j], rows[i], 30);
        if (t) specialize(f, t.id, w, p.id);
      }));
      crowd(f, 60, 2, 34, 4e5);
    },
    tick(f) { feed(f, 60, 4e5); },
  },
  {
    name: 'massdriver',
    setup(f, _i, s) {
      place(f, 'railgun', 2, 3, 2);
      const a = place(f, 'railgun', 5, 3, 14); if (a) specialize(f, a.id, 'railgun', 'mass');
      const b = place(f, 'railgun', 4, 6, 30); if (b) specialize(f, b.id, 'railgun', 'mass');
      const c = place(f, 'railgun', 6, 9, 30); if (c) specialize(f, c.id, 'railgun', 'multi');
      const d = place(f, 'railgun', 3, 9, 30); if (d) specialize(f, d.id, 'railgun', 'velocity');
      if (b) s.sel = null;
      crowd(f, 40, 4, 30, 2e5);
    },
    tick(f) { feed(f, 40, 2e5); },
  },
  {
    name: 'growth',
    setup(f) {
      // level 1, level 12, level 30 with a keystone, level 40 with a hybrid keystone
      place(f, 'gunner', 2, 3, 1);
      place(f, 'gunner', 4, 3, 12);
      const k = place(f, 'gunner', 6, 3, 30); if (k) specialize(f, k.id, 'gunner', 'rapid');
      place(f, 'gunner', 4, 6, 40, true);
      place(f, 'cannon', 2, 9, 1);
      const c = place(f, 'cannon', 5, 9, 30); if (c) specialize(f, c.id, 'cannon', 'heavy');
      crowd(f, 30, 4, 30, 2e5);
    },
    tick(f) { feed(f, 30, 2e5); },
  },
  {
    name: 'arrival', proxy: true,
    setup(f, _i, s) {
      place(f, 'beam', 4, 3, 20); place(f, 'arc', 5, 6, 20);
      const b = f.spawn('boss', { d: 6, hp: 5e7, speed: 0.15 });
      const c = f.spawn('champion', { d: 14, hp: 4e6, speed: 0.2 });
      s.ids = [b.id, c.id];
      crowd(f, 25, 2, 30, 1e5);
    },
    tick(f, inj, s, dt) {
      feed(f, 25, 1e5);
      // the arrival moment again every 3 s (a test spawn does not announce itself)
      if (every(s, 'arr', 3, dt) || s.t < dt * 1.5) {
        const e = f.enemies.find((q) => q.id === s.ids[Math.floor(s.t / 3) % 2] && q.alive);
        if (e) inj.ev('bossSpawn', { enemy: e.id, x: e.x, y: e.y, amount: 30 });
      }
    },
  },
  {
    name: 'gate', proxy: true,
    setup(f) { place(f, 'gunner', 2, 10, 5); crowd(f, 6, 30, 36, 5e5); },
    tick(f) {
      let alive = 0; for (const e of f.enemies) if (e.alive) alive++;
      if (alive < 8) f.spawn(Math.random() < 0.5 ? 'mite' : 'brute', { d: f.lane.len - 4 - Math.random() * 3, hp: 5e5 });
    },
  },
  {
    name: 'stress',
    setup(f) {
      const spots: [number, number][] = [];
      for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) if (f.buildable(c, r)) spots.push([c, r]);
      // 30 towers spread over the board
      const step = spots.length / 30;
      for (let i = 0; i < 30; i++) {
        const [c, r] = spots[Math.floor(i * step)];
        place(f, ALL[i % 6], c, r, 10 + (i * 7) % 30, i % 3 === 0);
      }
      crowd(f, 450, 0.5, 38, 2e5);
    },
    tick(f, inj, s, dt) {
      feed(f, 450, 2e5);
      const es = alive(f);
      if (es.length < 10) return;
      const tw = (w: WeaponId) => f.towers.find((t) => t.weapon === w);
      // what the mechanics will add: blasts, chains, discharges
      const NO = params.get('no') ?? '';
      if (!NO.includes('x') && every(s, 'x', 0.12, dt)) { const e = es[Math.floor(Math.random() * es.length)]; inj.ev('explosion', { x: e.x, y: e.y, r: 0.8 + Math.random(), tower: tw('cannon')?.id ?? -1, name: 'cannon.blast' }); }
      if (!NO.includes('c') && every(s, 'c', 0.05, dt)) {
        const i = Math.floor(Math.random() * (es.length - 4));
        for (let k = 0; k < 3; k++) inj.ev('chain', { x: es[i + k].x, y: es[i + k].y, x1: es[i + k + 1].x, y1: es[i + k + 1].y, enemy: es[i + k + 1].id, tower: tw('arc')?.id ?? -1, name: 'arc.chain' });
      }
      if (every(s, 'd', 0.3, dt)) { const e = es[Math.floor(Math.random() * es.length)]; inj.ev('discharge', { x: e.x, y: e.y, enemy: e.id, r: 0.8, tower: tw('arc')?.id ?? -1, name: 'gunner+arc.overload' }); }
    },
  },
  ...elementScenes({ place, every, params: new URLSearchParams(location.search) }),
  ...enemyScenes({ place, every, params: new URLSearchParams(location.search) }),
];

/* ---------------------------------------------------------------- the page */

const params = new URLSearchParams(location.search);
if (params.get('shot')) document.body.classList.add('shot');
const canvas = document.getElementById('board') as HTMLCanvasElement;
// ?ch=420: the board's box as tall as inside the game's screen (390 x 590 with the HUD: a tile is about 28 CSS px)
if (params.get('ch')) { canvas.style.height = params.get('ch') + 'px'; canvas.style.top = Math.round((innerHeight - Number(params.get('ch'))) / 2) + 'px'; canvas.style.bottom = 'auto'; }
const bar = document.getElementById('bar')!;
const stat = document.getElementById('stat')!;

let fight: FightTest;
let view: BoardView;
let scene: Scene;
let inj: Inject;
let st: State;

function start(name: string): void {
  view?.destroy();
  scene = SCENES.find((s) => s.name === name) ?? SCENES[0];
  fight = createTestFight({ seed: 7, startGold: 1e9 });
  FightProto = Object.getPrototypeOf(fight);
  inj = new Inject();
  st = { t: 0, acc: {}, sel: null, view: null, ids: [], tapped: null };
  scene.setup(fight, inj, st);
  if (!scene.proxy) {
    // events only: patch the instance (no proxy in the way of the measured path)
    const f0 = fight, i0 = inj;
    (fight as { subscribe: () => EventReader }).subscribe = () => injectedReader(f0, i0);
  }
  const F: Fight = scene.proxy ? wrap(fight, inj) : fight;
  view = createBoardView(canvas, F, { base: '/', quality: params.get('low') ? 'low' : 'high', effects: params.get('fx') === 'reduced' ? 'reduced' : 'full', autoThin: !params.get('nothin') });
  st.view = view;
  (window as unknown as { __view: BoardView }).__view = view;
  view.select(st.sel);
  view.tapEnemy(st.tapped);
  scene.post?.(fight, inj, st);
  if (params.get('prof')) (window as unknown as { __prof: Float64Array | null }).__prof = view.profile(true);
  for (const b of bar.querySelectorAll('button')) b.classList.toggle('on', b.textContent === scene.name);
  history.replaceState(null, '', '?' + new URLSearchParams({ ...Object.fromEntries(params), scene: scene.name }).toString());
}

for (const s of SCENES) {
  const b = document.createElement('button');
  b.textContent = s.name;
  b.onclick = () => start(s.name);
  bar.appendChild(b);
}
const q = document.createElement('button'); q.textContent = 'low/high';
q.onclick = () => { lowQ = !lowQ; view.quality(lowQ ? 'low' : 'high'); };
bar.appendChild(q);
const fxb = document.createElement('button'); fxb.textContent = 'fx full/reduced';
let fxR = params.get('fx') === 'reduced';
fxb.onclick = () => { fxR = !fxR; view.effects(fxR ? 'reduced' : 'full'); };
bar.appendChild(fxb);
let lowQ = !!params.get('low');

canvas.addEventListener('pointerdown', (e) => {
  const id = view.towerAt(e.clientX, e.clientY);
  view.select(id);
  if (id === null) { const en = view.enemyAt(e.clientX, e.clientY); view.tapEnemy(en); }
  const tile = view.tileAt(e.clientX, e.clientY);
  stat.dataset.tap = tile ? `${tile.c},${tile.r} tower ${id}` : 'off board';
});
addEventListener('resize', () => view.resize());

start(params.get('scene') ?? 'weapons');

// optional warm-up: run the fight ahead so effects are mid-flight in screenshots
const warm = Number(params.get('warm') ?? 0);

interface Bench { frames: number; draw: number[]; step: number[]; gaps: number[]; info: unknown }
const bench: Bench = { frames: 0, draw: [], step: [], gaps: [], info: null };
(window as unknown as { __bench: Bench }).__bench = bench;
(window as unknown as { __ready: boolean }).__ready = false;

let last = performance.now();
let fpsT = 0, fpsN = 0, fps = 0, drawAvg = 0, stepAvg = 0;
let warmed = false;
let warmWait = 0;

function frame(now: number): void {
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!warmed && warm > 0) {
    // the warm-up waits for the art (up to 4 s), so that what it builds up is drawn with the real sprites
    const im = (view.raw() as { images: { pending: number } }).images;
    if ((im.pending > 0 || warmWait < 4) && warmWait++ < 1800) { last = now; requestAnimationFrame(frame); return; }
    warmed = true;
    // play `warm` seconds in sixtieths, drawing (so effects and trails build up) without presenting
    for (let i = 0; i < warm * 60; i++) { scene.tick?.(fight, inj, st, 1 / 60); st.t += 1 / 60; fight.frame(1 / 60); scene.post?.(fight, inj, st); view.draw(1 / 60); }
    dt = 1 / 60;
  }
  // &hold=1: time stops at the end of the warm-up (a still of that very moment: effects mid-flight)
  if (params.get('hold') && warmed) { view.draw(0); (window as unknown as { __ready: boolean }).__ready = true; requestAnimationFrame(frame); return; }
  const freeze = Number(params.get('freeze') ?? 0);
  if (freeze > 0 && warmed) {
    // a fixed workload: the same frame drawn again and again (draw(0): no time passes, nothing expires)
    const g = canvas.getContext('2d')!;
    const prof = view.profile(true)!; prof.fill(0);
    const times: number[] = [];
    for (let i = 0; i < freeze; i++) { const a = performance.now(); view.draw(0); g.getImageData(0, 0, 1, 1); times.push(performance.now() - a); }
    times.sort((x, y) => x - y);
    (window as unknown as { __frozen: unknown }).__frozen = { median: times[times.length >> 1], min: times[0], stages: Array.from(prof).map((x) => +(x / freeze).toFixed(2)), info: view.info() };
    return;
  }
  const t0 = performance.now();
  st.t += dt;
  scene.tick?.(fight, inj, st, dt);
  fight.frame(dt);
  scene.post?.(fight, inj, st);
  const t1 = performance.now();
  view.draw(dt);
  const t2 = performance.now();
  bench.frames++; bench.step.push(t1 - t0); bench.draw.push(t2 - t1); bench.gaps.push(dt * 1000);
  if (bench.draw.length > 2000) { bench.draw.splice(0, 1000); bench.step.splice(0, 1000); bench.gaps.splice(0, 1000); }
  drawAvg = drawAvg * 0.95 + (t2 - t1) * 0.05; stepAvg = stepAvg * 0.95 + (t1 - t0) * 0.05;
  fpsT += dt; fpsN++;
  if (fpsT > 0.5) { fps = fpsN / fpsT; fpsT = 0; fpsN = 0; }
  if (bench.frames % 15 === 0) {
    const i = view.info();
    bench.info = i;
    stat.textContent = `${scene.name}  ${fps.toFixed(0)} fps  draw ${drawAvg.toFixed(2)} ms  fight ${stepAvg.toFixed(2)} ms\n` +
      `enemies ${i.enemies} towers ${i.towers} shots ${i.projectiles} fx ${i.fx} parts ${i.particles} nums ${i.numbers}  tile ${i.S}px dpr ${i.dpr} ${i.world} ${stat.dataset.tap ?? ''}`;
  }
  if (bench.frames > 3) (window as unknown as { __ready: boolean }).__ready = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
