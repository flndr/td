// Dev scenes of the element layer (./elements.ts), without the fight's elements: synthetic element state is put on
// the fight's own enemies (their ElemState, re-asserted after every step), zones are a list of plain objects shown as
// FightView.elementZones, towers wear an element through an own property, and events are injected. No proxy: the
// swarm scene measures the real drawing path.
//   el-fire ... el-void  one element: towers with its badge, its zones, meter lines, an elite's marks, its events
//   el-all               the eight side by side (zones, lines, marks, badges): tell them apart in one still
//   el-states            frozen, pulled (leaning to the anchor), full meters, the tapped enemy's marks
//   el-events            every element's explosion, spread, jump, pull, freeze, zone birth and flare, in turn
//                        (&kind=0..6: only one of them: explosion, spread, jump, pull, freeze, zone, flare)
//   el-swarm             400 affected enemies walking, 36 zones, 12 element towers, a stream of events
// URL: &fx=reduced (reduced effects), &nothin=1 (no automatic thinning), &plain=1 (el-swarm without any element).
import { ELEMENT_IDS, type ElementId } from '../contract';
import type { ElementZoneView, EnemyKind, EnemyView, FightEvent, FightEventType, FightTest, TowerView } from '../sim';
import { ElemState } from '../sim/elements/core/state';

export interface ElScene {
  name: string;
  setup(f: FightTest, inj: ElInject, s: ElState): void;
  tick?(f: FightTest, inj: ElInject, s: ElState, dt: number): void;
  /** After the fight's step: re-assert the synthetic element state. */
  post?(f: FightTest, inj: ElInject, s: ElState): void;
}
export interface ElState { t: number; acc: Record<string, number>; sel: number | null; ids: number[]; tapped: number | null }
export interface ElInject { ev(type: FightEventType, o: Partial<FightEvent>): void }
export interface ElHelpers {
  place(f: FightTest, w: 'gunner' | 'cannon' | 'missile' | 'railgun' | 'arc' | 'beam', c: number, r: number, level?: number, build?: boolean): TowerView | null;
  every(s: ElState, key: string, period: number, dt: number): boolean;
  params: URLSearchParams;
}

class FakeZ implements ElementZoneView {
  id = 0; element: ElementId = 'poison'; tower = -1; mechanic = ''; x = 0; y = 0; r = 1; born = 0; until = 10; power = 0.6; pulls = false;
}
let zid = 1;

/** The fight's zone list replaced by ours (an own property over the prototype's getter). */
function zonesOf(f: FightTest): FakeZ[] {
  const o = f as unknown as { __zones?: FakeZ[] };
  if (!o.__zones) {
    o.__zones = [];
    const list = o.__zones;
    Object.defineProperty(f, 'elementZones', { get: () => list, configurable: true });
  }
  return o.__zones;
}

function zone(f: FightTest, el: ElementId, d: number, r: number, power: number, life: number, pulls = false, off = 0): FakeZ {
  const [x, y] = lanePt(f, d);
  const z = new FakeZ();
  z.id = zid++; z.element = el; z.x = x + off; z.y = y; z.r = r; z.power = power; z.born = f.time; z.until = f.time + life; z.pulls = pulls;
  z.mechanic = el + '.zone';
  zonesOf(f).push(z);
  return z;
}

/** Keeps zones alive: a zone whose time is over is born again (so the last second and the birth both show). */
function renewZones(f: FightTest, inj: ElInject, life: number): void {
  for (const z of zonesOf(f)) if (f.time >= z.until) {
    z.born = f.time; z.until = f.time + life;
    inj.ev('elementZone', { x: z.x, y: z.y, r: z.r, amount: life, element: z.element, name: z.mechanic, source: 'element' });
  }
}

export function lanePt(f: FightTest, d: number): [number, number] {
  const L = f.lane, i = Math.max(0, Math.min(L.px.length - 1, Math.round(d / 0.05)));
  return [L.px[i], L.py[i]];
}

function towerEl(t: TowerView | null, el: ElementId): void {
  if (t) Object.defineProperty(t, 'element', { value: el, configurable: true, writable: true });
}

/** Synthetic element state on one enemy: fills by element (0 = none), frozen, pulled toward (px, py). */
interface Want { fills: number[]; frozen?: boolean; px?: number; py?: number; rank?: 'elite' }
const wants = new Map<number, Want>();

function want(e: EnemyView, w: Want): void { wants.set(e.id, w); if (w.rank) (e as { rank: string }).rank = w.rank; }

function assertState(f: FightTest): void {
  const now = f.time;
  for (const e of f.enemies) {
    if (!e.alive) continue;
    const w = wants.get(e.id);
    if (!w) continue;
    const en = e as unknown as { el: ElemState | null };
    const st = en.el ?? (en.el = new ElemState());
    let mask = 0;
    for (let k = 0; k < 8; k++) {
      const v = w.fills[k] ?? 0;
      if (v > 0) { mask |= 1 << k; st.meter[k] = v * 100; st.cap[k] = 100; st.fill[k] = v; st.until[k] = now + 1e6; }
      else { st.meter[k] = 0; st.fill[k] = 0; }
    }
    st.mask = mask;
    if (w.frozen) st.frozenUntil = now + 0.5;
    if (w.px !== undefined && w.py !== undefined) { st.pullAt = now; st.pullX = w.px; st.pullY = w.py; }
  }
}

function fillsOne(k: number, v: number): number[] { const a = [0, 0, 0, 0, 0, 0, 0, 0]; a[k] = v; return a; }

function spawnAt(f: FightTest, kind: EnemyKind, d: number, off = 0): EnemyView {
  return f.spawn(kind, { d, off, hp: 1e9, speed: 0 });
}

function hurt(f: FightTest): void {
  for (const e of f.enemies) if (e.alive) (e as { hp: number }).hp = e.maxHp * (0.4 + 0.55 * (((e.id * 37) % 10) / 10));
}

const KINDS: EnemyKind[] = ['mite', 'runner', 'brute', 'shield', 'swarmling', 'healer', 'splitter', 'mite'];
const W6 = ['gunner', 'cannon', 'missile', 'railgun', 'arc', 'beam'] as const;

/** Events of one element at (x, y) toward a second enemy. */
function fireEvents(inj: ElInject, el: ElementId, kind: number, a: EnemyView, b: EnemyView, tower: number): void {
  const base = { element: el, source: 'element' as const, tower, name: el + '.x' };
  switch (kind % 7) {
    case 0: inj.ev('elementExplosion', { ...base, x: a.x, y: a.y, r: 1.1, amount: 100, enemy: a.id }); break;
    case 1: inj.ev('elementSpread', { ...base, x: a.x, y: a.y, x1: b.x, y1: b.y, enemy: b.id, amount: 20 }); break;
    case 2: inj.ev('elementChain', { ...base, x: a.x, y: a.y, x1: b.x, y1: b.y, enemy: b.id, amount: 50 }); break;
    case 3: inj.ev('elementPull', { ...base, x: a.x, y: a.y, r: 1.4, amount: 5 }); break;
    case 4: inj.ev('elementFreeze', { ...base, x: a.x, y: a.y, enemy: a.id, amount: 1.5 }); break;
    case 5: inj.ev('elementZone', { ...base, x: a.x, y: a.y, r: 1.0, amount: 5 }); break;
    default: inj.ev('elementTrigger', { ...base, x: a.x, y: a.y, enemy: a.id }); break;
  }
}

export function elementScenes(H: ElHelpers): ElScene[] {
  const one = (el: ElementId): ElScene => {
    const k = ELEMENT_IDS.indexOf(el);
    const pulls = el === 'gravity';
    return {
      name: 'el-' + el,
      setup(f, inj, s) {
        wants.clear();
        const a = H.place(f, 'cannon', 4, 3, 30); towerEl(a, el);
        const b = H.place(f, 'arc', 6, 6, 24); towerEl(b, el);
        H.place(f, 'gunner', 3, 9, 18); // a tower without an element: as today
        if (a) s.ids.push(a.id);
        const z1 = zone(f, el, 9, 1.0, 0.6, 7, pulls);
        zone(f, el, 17, 1.4, 1, 9, pulls);
        zone(f, el, 25.5, 0.8, 0.6, 4.5, pulls);
        // normal enemies along the lane, the meter fuller further on
        for (let i = 0; i < 9; i++) want(spawnAt(f, KINDS[i % KINDS.length], 5 + i * 3.1, ((i % 3) - 1) * 0.15), { fills: fillsOne(k, 0.2 + 0.1 * i) });
        // an elite with three elements (this the fullest), a champion with two
        const other1 = (k + 3) % 8, other2 = (k + 5) % 8;
        const fe = fillsOne(k, 0.9); fe[other1] = 0.55; fe[other2] = 0.3;
        want(spawnAt(f, 'brute', 13), { fills: fe, rank: 'elite' });
        const fc = fillsOne(k, 1); fc[other1] = 0.4;
        want(spawnAt(f, 'champion', 21), { fills: fc });
        if (el === 'frost') { want(spawnAt(f, 'brute', 28.5, 0.2), { fills: fillsOne(k, 1), frozen: true }); want(spawnAt(f, 'mite', 30), { fills: fillsOne(k, 1), frozen: true }); }
        if (el === 'gravity' || el === 'void') {
          for (let i = 0; i < 3; i++) { const e = spawnAt(f, KINDS[i], 7.6 + i * 1.1, (i - 1) * 0.3); want(e, { fills: fillsOne(k, 0.6), px: z1.x, py: z1.y }); }
        }
        hurt(f);
        void inj;
      },
      tick(f, inj, s, dt) {
        renewZones(f, inj, 6);
        const es = f.enemies.filter((e) => e.alive);
        if (es.length < 4) return;
        const tw = s.ids[0] ?? -1;
        const pick = (n: number) => es[Math.abs(Math.floor(n)) % es.length];
        if (H.every(s, 'x', 1.3, dt)) fireEvents(inj, el, 0, pick(s.t * 3), pick(s.t * 3 + 1), tw);
        if (H.every(s, 'sp', 0.5, dt)) fireEvents(inj, el, 1, pick(s.t * 5), pick(s.t * 5 + 2), tw);
        if (H.every(s, 'ch', 0.9, dt)) fireEvents(inj, el, 2, pick(s.t * 7), pick(s.t * 7 + 1), tw);
        if (H.every(s, 'tr', 1.1, dt)) fireEvents(inj, el, 6, pick(s.t * 11), pick(0), tw);
        if ((el === 'gravity' || el === 'void') && H.every(s, 'pl', 1.5, dt)) { const z = zonesOf(f)[0]; inj.ev('elementPull', { element: el, x: z.x, y: z.y, r: z.r, amount: 3, name: el + '.pull' }); }
        if (el === 'frost' && H.every(s, 'fz', 1.4, dt)) fireEvents(inj, el, 4, pick(s.t * 13), pick(0), tw);
      },
      post(f) { assertState(f); },
    };
  };

  const scenes: ElScene[] = ELEMENT_IDS.map(one);

  scenes.push({
    name: 'el-all',
    setup(f) {
      wants.clear();
      // eight towers, one element each (badges)
      const spots: [number, number][] = [[2, 3], [4, 3], [6, 3], [3, 6], [5, 6], [7, 6], [2, 9], [4, 9]];
      ELEMENT_IDS.forEach((el, i) => towerEl(H.place(f, W6[i % 6], spots[i][0], spots[i][1], 20 + i * 2), el));
      // one zone of each along the lane, two enemies standing in each with its line, an elite every other one
      ELEMENT_IDS.forEach((el, i) => {
        const d = 4.5 + i * 4.1;
        zone(f, el, d, 0.95, i % 2 ? 1 : 0.6, 1e6, el === 'gravity');
        want(spawnAt(f, KINDS[i], d - 0.5, 0.1), { fills: fillsOne(i, 0.45 + 0.07 * i) });
        const e2 = spawnAt(f, i % 2 ? 'brute' : 'mite', d + 0.6, -0.1);
        const fl = fillsOne(i, 1); if (i % 2) { fl[(i + 2) % 8] = 0.6; fl[(i + 6) % 8] = 0.3; }
        want(e2, { fills: fl, rank: i % 2 ? 'elite' : undefined });
      });
      hurt(f);
    },
    post(f) { assertState(f); },
  });

  scenes.push({
    name: 'el-states',
    setup(f, _inj, s) {
      wants.clear();
      H.place(f, 'beam', 4, 3, 20);
      const g = zone(f, 'gravity', 11, 1.3, 1, 1e6, true);
      // frozen: a mite, a brute, a runner; pulled: four leaning into the well; full meters of every element
      want(spawnAt(f, 'mite', 4), { fills: fillsOne(1, 1), frozen: true });
      want(spawnAt(f, 'brute', 5.5), { fills: fillsOne(1, 0.8), frozen: true });
      want(spawnAt(f, 'runner', 7), { fills: fillsOne(1, 1), frozen: true });
      for (let i = 0; i < 4; i++) want(spawnAt(f, KINDS[i], 9 + i * 0.9 - (i > 1 ? 0 : 0), (i % 2 ? 0.35 : -0.35)), { fills: fillsOne(5, 0.7), px: g.x, py: g.y });
      for (let i = 0; i < 8; i++) want(spawnAt(f, KINDS[i], 16 + i * 1.6, 0), { fills: fillsOne(i, 1) });
      // the tapped one: a normal enemy, its marks shown
      const tp = spawnAt(f, 'mite', 30.5);
      const ft = [0.3, 0, 0.9, 0, 0.6, 0, 0, 0.2];
      want(tp, { fills: ft });
      s.tapped = tp.id;
      hurt(f);
    },
    post(f) { assertState(f); },
  });

  scenes.push({
    name: 'el-events',
    setup(f, _inj, s) {
      wants.clear();
      const t = H.place(f, 'cannon', 4, 3, 30); if (t) s.ids.push(t.id);
      for (let i = 0; i < 20; i++) want(spawnAt(f, KINDS[i % 8], 4 + i * 1.6, ((i % 3) - 1) * 0.2), { fills: fillsOne(i % 8, 0.5) });
      hurt(f);
    },
    tick(f, inj, s, dt) {
      const es = f.enemies.filter((e) => e.alive);
      if (es.length < 8) return;
      // all eight elements at once, one kind of event at a time (explosion, spread, jump, pull, freeze, zone, flare)
      // every 0.8 s one kind of event for all eight elements, one element a frame (the view takes only a few of a
      // kind in one frame, as it does from the fight)
      if (H.every(s, 'e', 0.8, dt)) s.acc.q = 8;
      if ((s.acc.q ?? 0) > 0) {
        const i = 8 - s.acc.q--;
        const fixed = H.params.get('kind');
        const kind = fixed !== null ? Number(fixed) : Math.floor(s.t / 0.8) % 7;
        fireEvents(inj, ELEMENT_IDS[i], kind, es[(i * 2) % es.length], es[(i * 2 + 1) % es.length], s.ids[0] ?? -1);
      }
    },
    post(f) { assertState(f); },
  });

  scenes.push({
    name: 'el-swarm',
    setup(f, inj, s) {
      wants.clear();
      const plain = !!H.params.get('plain');
      const spots: [number, number][] = [];
      for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) if (f.buildable(c, r)) spots.push([c, r]);
      for (let i = 0; i < 12; i++) {
        const [c, r] = spots[Math.floor((i * spots.length) / 12)];
        const t = H.place(f, W6[i % 6], c, r, 20 + i, false);
        if (!plain) towerEl(t, ELEMENT_IDS[i % 8]);
        if (t) s.ids.push(t.id);
      }
      if (!plain) for (let i = 0; i < 36; i++) {
        const el = ELEMENT_IDS[i % 8];
        zone(f, el, 1.5 + i * 1.0, 0.7 + 0.5 * ((i * 7) % 5) / 4, (i % 3) / 2, 3 + (i % 7), el === 'gravity' || (el === 'void' && i % 2 === 0), ((i % 3) - 1) * 0.25);
      }
      for (let i = 0; i < 400; i++) f.spawn(KINDS[i % 8], { d: 0.5 + (i * Math.min(31, f.lane.len - 6)) / 400, off: ((i * 7) % 5 - 2) * 0.12, hp: 1e9, speed: 0.25 + 0.15 * ((i * 13) % 7) / 7 });
      hurt(f);
      void inj;
    },
    tick(f, inj, s, dt) {
      const plain = !!H.params.get('plain');
      // keep 400 walking (the few that reach the gate leak; the gate is kept whole)
      (f as unknown as { gate: number }).gate = 100;
      let n = 0; for (const e of f.enemies) if (e.alive) n++;
      for (let i = n; i < 400 && i < n + 8; i++) f.spawn(KINDS[i % 8], { d: 0.3 + Math.random(), off: (Math.random() - 0.5) * 0.5, hp: 1e9, speed: 0.25 + Math.random() * 0.15 });
      if (plain) return;
      renewZones(f, inj, 5);
      const es = f.enemies;
      // a stream of events every tick: 8 a tick (&evr=30 for a storm; the fight sends at most 96, most are dropped)
      const rate = Number(H.params.get('evr') ?? 8);
      for (let j = 0; j < Math.round(rate * dt * 60); j++) {
        const ia = Math.floor(Math.random() * es.length), a = es[ia], b = es[Math.min(es.length - 1, ia + 1 + Math.floor(Math.random() * 6))];
        if (!a.alive || !b.alive) continue;
        const k = Math.floor(Math.random() * 8);
        const kind = [1, 1, 1, 2, 2, 6, 6, 0, 4, 3, 5][Math.floor(Math.random() * 11)];
        fireEvents(inj, ELEMENT_IDS[k], kind, a, b, s.ids[k % s.ids.length] ?? -1);
      }
    },
    post(f) {
      if (H.params.get('plain')) return;
      const zs = zonesOf(f);
      for (const e of f.enemies) {
        if (!e.alive) continue;
        let w = wants.get(e.id);
        if (!w) {
          // one to three elements per enemy, fills stable by id
          const fills = [0, 0, 0, 0, 0, 0, 0, 0];
          const n = 1 + (e.id % 3);
          for (let j = 0; j < n; j++) fills[(e.id * 3 + j * 5) % 8] = 0.15 + 0.85 * (((e.id * 17 + j * 31) % 23) / 22);
          w = { fills, frozen: e.id % 19 === 0 };
          wants.set(e.id, w);
        }
        // pulled while inside a pulling zone
        w.px = undefined; w.py = undefined;
        for (const z of zs) if (z.pulls && (z.x - e.x) ** 2 + (z.y - e.y) ** 2 < z.r * z.r) { w.px = z.x; w.py = z.y; break; }
      }
      assertState(f);
    },
  });
  return scenes;
}
