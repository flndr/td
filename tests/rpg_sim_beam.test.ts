// The Beam's mechanics (src/rpg/sim/mechanics/beam): the primary tree p:beam, the Beam mastery s:beam (the shared
// Lock, on all six attacks) and the five pairings beam+gunner, beam+cannon, beam+missile, beam+railgun, beam+arc.
// Every tower is built through the model (buy, pickSecondary); every number is read from its sheet.
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  coverage, createTestFight, defineMechanic, units, type FightEvent, type FightTest, type MechanicImpl, type TowerView,
} from '../src/rpg/sim';
import type { TowerBuild, TreeId, WeaponId } from '../src/rpg/contract';
import { buy as mBuy, newBuild, pickSecondary as mPick, pointsIn, treeNodes } from '../src/rpg/model';
import { PAIRS, WEAPONS } from '../src/rpg/data';
import { MECHANICS as BEAM } from '../src/rpg/sim/mechanics/beam';
import { LOCK, isLock, lockBefore, pushLock, setLock } from '../src/rpg/sim/mechanics/beam/lock';
import { BASE_TICKS } from '../src/rpg/sim/mechanics/beam/shared';
import { concussion as cannonConcussion } from '../src/rpg/sim/mechanics/cannon/secondary';
import { windUp as gunnerWindUp } from '../src/rpg/sim/mechanics/gunner/secondary';
import { SECONDARY as ARC_SECONDARY } from '../src/rpg/sim/mechanics/arc/secondary';

/* ---------------------------------------------------------------- helpers */

function tileNear(f: FightTest, d: number): [number, number] {
  const i = Math.min(f.lane.px.length - 1, Math.round(d / 0.05));
  const x = f.lane.px[i], y = f.lane.py[i];
  let best: [number, number] = [0, 0], bd = Infinity;
  for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) {
    if (!f.buildable(c, r) || f.towerAt(c, r)) continue;
    const dd = Math.hypot(c + 0.5 - x, r + 0.5 - y);
    if (dd < bd) { bd = dd; best = [c, r]; }
  }
  return best;
}

/** Runs n ticks and returns their events (what earlier f.run calls left in the buffer is dropped first). */
function collect(f: FightTest, ticks: number, out: FightEvent[] = []): FightEvent[] {
  f.drainEvents();
  for (let i = 0; i < ticks; i++) { f.step(); for (const e of f.drainEvents()) out.push({ ...e }); }
  return out;
}

interface Setup { f: FightTest; t: TowerView }
/** A tower of `weapon` near lane distance d, at `level`, with a secondary and nodes bought in order (each entry
 *  once per rank). */
function build(weapon: WeaponId, opts: { level?: number; secondary?: WeaponId; nodes?: string[]; d?: number; seed?: number; extra?: MechanicImpl<any>[]; mechanics?: MechanicImpl<any>[] } = {}): Setup {
  const f = createTestFight({ seed: opts.seed ?? 7, mechanics: opts.mechanics ?? [...BEAM, ...(opts.extra ?? [])], startGold: 100000 });
  const [c, r] = tileNear(f, opts.d ?? 12);
  const p = f.place(weapon, c, r);
  if (!p.ok) throw new Error(p.reason);
  const id = p.tower.id;
  f.setLevel(id, opts.level ?? 1);
  if (opts.secondary) { const s = f.pickSecondary(id, opts.secondary); if (!s.ok) throw new Error(s.reason); }
  for (const n of opts.nodes ?? []) { const b = f.buy(id, n); if (!b.ok) throw new Error(`${n}: ${b.reason}`); }
  return { f, t: p.tower };
}
const S = (t: TowerView, id: string) => t.sheet.stats[id] ?? 0;
const hitsOn = (evs: FightEvent[], enemy: number, pred: (e: FightEvent) => boolean = () => true) =>
  evs.filter((x) => (x.type === 'hit' || x.type === 'crit') && x.enemy === enemy && pred(x));
const sum = (evs: FightEvent[]) => evs.reduce((a, x) => a + x.amount, 0);

/** Stand-in for a pairing that reads the Lock (the other implementers own these ids): counts the Lock's `full`
 *  signal and records the fill each tick. */
function lockProbe(id: string, log: { fulls: number; fill: number[] }) {
  return defineMechanic({
    id,
    hooks: {
      tick(ctx) { log.fill.push(ctx.tower.lock); },
      full(_ctx, _e, tag) { if (isLock(tag)) log.fulls++; },
    },
  });
}
const PAIR_PROBE: Record<Exclude<WeaponId, 'beam'>, string> = {
  gunner: 'gunner+beam.targetLock', cannon: 'cannon+beam.emitter', missile: 'missile+beam.lens',
  railgun: 'railgun+beam.focus', arc: 'arc+beam.tether',
};

/* ---------------------------------------------------------------- the Beam mastery: Lock */

describe('Beam mastery: the shared Lock', () => {
  for (const w of ['gunner', 'cannon', 'missile', 'railgun', 'arc'] as const) {
    test(`Lock fills over beam.lockTime on one target and signals full once (${w})`, () => {
      const log = { fulls: 0, fill: [] as number[] };
      const { f, t } = build(w, { level: 8, secondary: 'beam', extra: [lockProbe(PAIR_PROBE[w], log)] });
      expect(t.sheet.has['beam.lock']).toBe(true);
      const lt = S(t, 'beam.lockTime');
      const e = f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0 });
      f.run(Math.round(60 * lt * 0.5));
      expect(t.target).toBe(e.id);
      expect(t.lock).toBeGreaterThan(0.4);
      expect(t.lock).toBeLessThan(0.6);
      expect(e.lock).toBeCloseTo(t.lock, 1);
      f.run(Math.round(60 * lt * 0.5) + 5);
      expect(t.lock).toBe(1);
      f.run(60 * 2);
      expect(t.lock).toBe(1);
      expect(log.fulls).toBe(1);             // one signal per fill, not one per tick at full
    });
  }

  test('a switch empties the Lock; Residual Lock keeps beam.lockKeep; a level-up keeps it', () => {
    const { f, t } = build('gunner', { level: 12, secondary: 'beam', nodes: ['s:beam/residual-lock', 's:beam/residual-lock'] });
    const keep = S(t, 'beam.lockKeep') / 100;
    expect(keep).toBeCloseTo(0.6, 6);
    f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0 });
    f.run(60 * 2);
    const before = t.lock;
    f.setLevel(t.id, 13);                   // a new sheet: the core zeroes meters, the owner restores its Lock
    f.run(1);
    expect(t.lock).toBeGreaterThanOrEqual(before);
    const lt = S(t, 'beam.lockTime');
    const was = t.lock;
    f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });   // further along: 'first' switches
    f.run(1);
    expect(t.lock).toBeCloseTo(was * keep + 1 / 60 / lt, 2);
  });

  test('without Residual Lock a switch empties it', () => {
    const { f, t } = build('railgun', { level: 8, secondary: 'beam' });
    f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0 });
    f.run(60 * 3);
    expect(t.lock).toBeGreaterThan(0.5);
    f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    f.run(1);
    expect(t.lock).toBeLessThan(0.02);
  });

  test('a pairing can push the Lock and pass it on (pushLock, setLock, lockBefore)', () => {
    const pusher = defineMechanic({
      id: 'gunner+beam.targetLock',
      hooks: { retarget(ctx, _from, to, why) { if (to && why === 'switched') { setLock(ctx, lockBefore(ctx)); pushLock(ctx, 0.1); } } },
    });
    const { f, t } = build('gunner', { level: 8, secondary: 'beam', extra: [pusher] });
    f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0 });
    f.run(60 * 2);
    const was = t.lock;
    f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    f.run(1);
    expect(t.lock).toBeGreaterThan(was + 0.09);   // kept in full plus 0.1, and the owner carries on from there
    f.run(30);
    expect(t.lock).toBeGreaterThan(was + 0.1);
  });

  test('Split Focus: coming back to an enemy resumes its Lock', () => {
    const { f, t } = build('gunner', {
      level: 20, secondary: 'beam',
      nodes: ['s:beam/residual-lock', 's:beam/residual-lock', 's:beam/lock-mark', 's:beam/split-focus'],
    });
    expect(S(t, 'beam.lockTargets')).toBe(3);
    const a = f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0 });
    f.run(60 * 2);
    const onA = t.lock;
    f.setTargeting(t.id, 'last');
    const b = f.spawn('brute', { d: 11.4, hp: 1e12, speed: 0, armor: 0 });
    f.run(30);
    expect(t.target).toBe(b.id);
    expect(a.lock).toBeCloseTo(onA, 2);     // still held on a, not growing
    f.setTargeting(t.id, 'first');
    f.run(1);
    expect(t.target).toBe(a.id);
    expect(t.lock).toBeGreaterThanOrEqual(onA);
  });

  test('Singularity Lens: a switch keeps no Lock', () => {
    const { f, t } = build('missile', {
      level: 20, secondary: 'beam',
      nodes: ['s:beam/quick-lock', 's:beam/quick-lock', 's:beam/concentrate', 's:beam/concentrate', 's:beam/singularity-lens'],
    });
    expect(t.sheet.has['beam.singularity']).toBe(true);
    expect(S(t, 'beam.lockPower')).toBeCloseTo(200, 6);
    f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0 });
    f.run(60 * 2);
    expect(t.lock).toBeGreaterThan(0.3);
    f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    f.run(1);
    expect(t.lock).toBeLessThan(0.02);
  });

  test('Overfocus: at full Lock hits deal +beam.overfocus', () => {
    const { f, t } = build('railgun', { level: 12, secondary: 'beam', nodes: ['s:beam/quick-lock', 's:beam/concentrate', 's:beam/overfocus'] });
    const e = f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0 });
    const early = hitsOn(collect(f, 30), e.id, (x) => x.type === 'hit');
    collect(f, Math.round(60 * S(t, 'beam.lockTime')));
    const late = hitsOn(collect(f, 60), e.id, (x) => x.type === 'hit');
    expect(early[0].amount).toBeCloseTo(S(t, 'damage'), 6);
    expect(late[0].amount).toBeCloseTo(S(t, 'damage') * (1 + S(t, 'beam.overfocus') / 100), 6);
  });

  test('Lock Mark: at full Lock the target takes +beam.markAmp from every tower', () => {
    const { f, t } = build('gunner', { level: 12, secondary: 'beam', nodes: ['s:beam/residual-lock', 's:beam/lock-mark'] });
    const e = f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0 });
    const [c, r] = tileNear(f, 13);
    const other = f.place('railgun', c, r);
    if (!other.ok) throw new Error(other.reason);
    const early = hitsOn(collect(f, 40), e.id, (x) => x.tower === other.tower.id && x.type === 'hit');
    collect(f, Math.round(60 * S(t, 'beam.lockTime')));
    const late = hitsOn(collect(f, 60), e.id, (x) => x.tower === other.tower.id && x.type === 'hit');
    const dmg = other.tower.sheet.stats.damage;
    expect(early[0].amount).toBeCloseTo(dmg, 6);
    expect(late[0].amount).toBeCloseTo(dmg * (1 + S(t, 'beam.markAmp') / 100), 6);
    expect(e.status & 16).toBe(16);          // ST_EXPOSED
  });

  test('Lock Heat: at full Lock each hit adds a stacking burn of beam.lockBurn of its damage over beam.lockBurnTime', () => {
    const { f, t } = build('railgun', { level: 12, secondary: 'beam', nodes: ['s:beam/residual-lock', 's:beam/lock-mark', 's:beam/lock-heat'] });
    const e = f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0 });
    collect(f, Math.round(60 * S(t, 'beam.lockTime')) + 2);
    const evs = collect(f, 60 * 6);
    const shots = hitsOn(evs, e.id, (x) => x.cause === 'attack');
    const heat = hitsOn(evs, e.id, (x) => x.cause === 'dot' && x.name === 'beam.lockHeat');
    expect(heat.length).toBeGreaterThan(10);
    // steady state: the burns deal lockBurn x the hits' damage (the last 2 s of hits still burn after the window)
    const want = sum(shots) * S(t, 'beam.lockBurn') / 100;
    expect(sum(heat)).toBeGreaterThan(want * 0.55);
    expect(sum(heat)).toBeLessThan(want * 1.05);
    expect(e.status & 4).toBe(4);            // ST_BURNING (ctx.dot)
  });

  test('the Lock tag is per tower and shown on the enemy', () => {
    const { f, t } = build('arc', { level: 8, secondary: 'beam' });
    const e = f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0 });
    f.run(60);
    expect(e.status & 128).toBe(128);        // ST_LOCKED
    expect(e.lock).toBeCloseTo(t.lock, 1);
    void LOCK;
  });
});

/* ---------------------------------------------------------------- builds through the model */

type Step = string | { tree: TreeId; points: number; path?: string; avoid?: string[] };
/** Buys `steps` in order on a model build: a node id (one rank), or "fill `tree` (path) up to `points`" with
 *  attribute nodes first, then mechanic nodes, never keystones. */
function plan(weapon: WeaponId, level: number, secondary: WeaponId | null, steps: Step[]): TowerBuild {
  let b = newBuild(weapon, level);
  if (secondary) { const s = mPick(b, secondary); if (!s) throw new Error(`cannot pick ${secondary}`); b = s; }
  for (const st of steps) {
    if (typeof st === 'string') { const n = mBuy(b, st); if (!n) throw new Error(`cannot buy ${st}`); b = n; continue; }
    for (let g = 0; g < 60 && pointsIn(b, st.tree, st.path) < st.points; g++) {
      const cands = treeNodes(st.tree).filter((n) => (!st.path || n.path === st.path) && !['keystone', 'hybridKeystone', 'gateway'].includes(n.kind) && !(st.avoid ?? []).includes(n.id));
      cands.sort((a, c) => Number(a.kind !== 'attribute') - Number(c.kind !== 'attribute'));
      const n = cands.find((c) => mBuy(b, c.id));
      if (!n) throw new Error(`cannot fill ${st.tree} ${st.path ?? ''} to ${st.points}`);
      b = mBuy(b, n.id)!;
    }
  }
  return b;
}
/** A tower whose build is `plan(...)`, at that level, in a fight running the Beam's mechanics (+ extra). */
function tower(weapon: WeaponId, level: number, secondary: WeaponId | null, steps: Step[], o: { extra?: MechanicImpl<any>[]; d?: number; seed?: number; at?: [number, number]; waypoints?: [number, number][] } = {}): Setup {
  const f = createTestFight({ seed: o.seed ?? 11, mechanics: [...BEAM, ...(o.extra ?? [])], startGold: 100000, waypoints: o.waypoints });
  const [c, r] = o.at ?? tileNear(f, o.d ?? 12);
  const p = f.place(weapon, c, r);
  if (!p.ok) throw new Error(p.reason);
  f.setLevel(p.tower.id, level);
  const res = f.setBuild(p.tower.id, plan(weapon, level, secondary, steps));
  if (!res.ok) throw new Error(res.reason);
  return { f, t: p.tower };
}
const tick = (t: TowerView) => S(t, 'damage') / S(t, 'rate');
/** A stat right after a pairing's gateway: the secondary tree's base plus the gateway's 'add' mods (from the data). */
const afterGateway = (pair: string, stat: string) => {
  const p = (PAIRS as Record<string, (typeof PAIRS)[keyof typeof PAIRS]>)[pair]!;
  const def = WEAPONS[p.secondary].secondary.stats.find((x) => x.id === stat)!;
  return (def.base ?? 0) + (p.gateway.mods ?? []).filter((m) => m.stat === stat && m.op === 'add').reduce((a, m) => a + m.value, 0);
};
/** A node's mod on a stat at its last rank, read from the data (so no test pins a balance number). */
const modOf = (node: string, stat: string, op: 'add' | 'pct' | 'mul' = 'add') => {
  const all = [...Object.values(WEAPONS).flatMap((w) => [...w.primary, ...w.secondary.nodes]), ...Object.values(PAIRS).flatMap((p) => p?.nodes ?? [])];
  const n = all.find((x) => x.id === node);
  const m = n?.ranks[n.ranks.length - 1].mods?.find((x) => x.stat === stat && x.op === op);
  if (!m) throw new Error(`${node}: no ${op} mod on ${stat}`);
  return m.value;
};
const still = (f: FightTest, d: number, o: { hp?: number; kind?: 'brute' | 'mite' | 'boss'; off?: number } = {}) =>
  f.spawn(o.kind ?? 'brute', { d, hp: o.hp ?? 1e12, speed: 0, armor: 0, off: o.off ?? 0 });
const plain = (evs: FightEvent[], enemy: number, cause = 'attack') => hitsOn(evs, enemy, (x) => x.type === 'hit' && x.cause === cause);

/* ---------------------------------------------------------------- the primary tree */

describe('Beam primary: Focus path', () => {
  test('Focus climbs beam.focusRate a second to +beam.focusMax, resets on a switch, survives a level-up', () => {
    const { f, t } = tower('beam', 1, null, []);
    const a = still(f, 12);
    const first = plain(collect(f, 12), a.id)[0];
    expect(first.amount).toBeCloseTo(tick(t), 0);
    const ramp = S(t, 'beam.focusMax') / S(t, 'beam.focusRate');
    collect(f, Math.round(60 * ramp));
    f.setLevel(t.id, 2);
    const late = plain(collect(f, 30), a.id);
    expect(t.focus).toBe(1);
    expect(late[late.length - 1].amount).toBeCloseTo(tick(t) * (1 + S(t, 'beam.focusMax') / 100), 4);
    const b = still(f, 12.6);
    const after = plain(collect(f, 12), b.id);
    expect(t.target).toBe(b.id);
    expect(after[0].amount).toBeLessThan(tick(t) * 1.03);
  });

  test('Afterglow: when the target dies the next starts with beam.focusKeep of the focus; not on a plain switch', () => {
    const { f, t } = tower('beam', 5, null, ['p:beam/wide-aperture', 'p:beam/heat-sinks', 'p:beam/afterglow']);
    expect(S(t, 'beam.focusKeep')).toBe(modOf('p:beam/afterglow', 'beam.focusKeep') / 2);   // rank 1 of 2: half
    const a = still(f, 12.6);
    still(f, 12);
    f.run(60 * 7);
    expect(t.target).toBe(a.id);
    expect(t.focus).toBe(1);
    (a as { hp: number }).hp = 1;
    f.run(3);
    expect(t.target).not.toBe(a.id);
    expect(t.focus).toBeGreaterThan(S(t, 'beam.focusKeep') / 100 - 0.01);
    expect(t.focus).toBeLessThan(S(t, 'beam.focusKeep') / 100 + 0.03);
    f.run(60 * 6);
    still(f, 12.9);                        // a plain switch: 'first' prefers it
    f.run(2);
    expect(t.focus).toBeLessThan(0.02);
  });

  test('Focused Laser (keystone): faster, higher focus, more damage, a new target always starts from zero', () => {
    const { f, t } = tower('beam', 13, null, [{ tree: 'p:beam', path: 'focus', points: 8, avoid: ['p:beam/exposed', 'p:beam/hot-spot'] }, 'p:beam/focused-laser']);
    expect(t.sheet.has['beam.focusedLaser']).toBe(true);
    expect(t.sheet.has['beam.afterglow']).toBeFalsy();
    const a = still(f, 12.6);
    still(f, 12);
    const evs = collect(f, 60 * Math.ceil(S(t, 'beam.focusMax') / S(t, 'beam.focusRate') + 1));
    expect(evs.some((x) => x.type === 'fire' && x.name === 'beam.focusedLaser')).toBe(true);
    expect(t.focus).toBe(1);
    const top = plain(evs, a.id);
    expect(top[top.length - 1].amount).toBeCloseTo(tick(t) * (1 + S(t, 'beam.focusMax') / 100), 3);
    (a as { hp: number }).hp = 1;
    f.run(3);
    expect(t.focus).toBeLessThan(0.02);
  });

  test('Exposed: at full focus the target takes +beam.exposeAmp from every tower', () => {
    const { f, t } = tower('beam', 6, null, ['p:beam/fast-focus', 'p:beam/lens-power', 'p:beam/lens-power', 'p:beam/exposed']);
    const e = still(f, 12);
    const [c, r] = tileNear(f, 13);
    const o = f.place('railgun', c, r);
    if (!o.ok) throw new Error(o.reason);
    const early = plain(collect(f, 30), e.id).filter((x) => x.tower === o.tower.id);
    collect(f, 60 * Math.ceil(S(t, 'beam.focusMax') / S(t, 'beam.focusRate')));
    const late = plain(collect(f, 60), e.id).filter((x) => x.tower === o.tower.id);
    expect(early[0].amount).toBeCloseTo(o.tower.sheet.stats.damage, 6);
    expect(late[0].amount).toBeCloseTo(o.tower.sheet.stats.damage * (1 + S(t, 'beam.exposeAmp') / 100), 6);
  });

  test('Hot Spot: crit chance rises with focus to +beam.focusCrit', () => {
    const { f, t } = tower('beam', 4, null, ['p:beam/lens-power', 'p:beam/deep-focus', 'p:beam/hot-spot', 'p:beam/hot-spot'], { seed: 3 });
    const e = still(f, 12);
    collect(f, 60 * Math.ceil(S(t, 'beam.focusMax') / S(t, 'beam.focusRate')));
    const evs = hitsOn(collect(f, 60 * 40), e.id, (x) => x.cause === 'attack');
    const share = evs.filter((x) => x.type === 'crit').length / evs.length;
    const want = S(t, 'crit') / 100 + S(t, 'beam.focusCrit') / 100;
    expect(share).toBeGreaterThan(want - 0.06);
    expect(share).toBeLessThan(want + 0.06);
  });

  test('Lock-On: the enemy with the most health in range, kept until it dies', () => {
    const { f, t } = tower('beam', 6, null, ['p:beam/fast-focus', 'p:beam/lens-power', 'p:beam/lens-power', 'p:beam/exposed', 'p:beam/lock-on']);
    still(f, 12.6, { hp: 1000 });
    const big = still(f, 12, { hp: 5000 });
    f.run(5);
    expect(t.target).toBe(big.id);       // 'first' would take the one further along
    still(f, 12.3, { hp: 1e6 });
    f.run(30);
    expect(t.target).toBe(big.id);
  });
});

describe('Beam primary: Sweep path', () => {
  test('Spill: enemies within beam.spillRadius of the target take beam.spillShare of each tick', () => {
    const { f, t } = tower('beam', 2, null, ['p:beam/spill']);
    const a = still(f, 12);
    const b = still(f, 11.9);
    const far = still(f, 11.9 - units(S(t, 'beam.spillRadius')) - 0.5);
    const evs = collect(f, 60);
    const main = plain(evs, a.id);
    const sp = hitsOn(evs, b.id, (x) => x.name === 'beam.spill');
    expect(sp.length).toBe(main.length);
    expect(sp[0].amount).toBeCloseTo(main[0].amount * S(t, 'beam.spillShare') / 100, 6);
    expect(hitsOn(evs, far.id).length).toBe(0);
  });

  test('Spill reaches at most beam.spillTargets enemies, the nearest to the target (the cap)', () => {
    const { f, t } = tower('beam', 2, null, ['p:beam/spill']);
    const cap = S(t, 'beam.spillTargets');
    expect(cap).toBeGreaterThan(0);
    const a = still(f, 12);
    const ring = Array.from({ length: cap + 3 }, (_, k) => still(f, 12 - 0.02 * (k + 1), { off: (k % 2 ? 1 : -1) * 0.02 * k }));
    const evs = collect(f, 30);
    const touched = ring.filter((e) => hitsOn(evs, e.id, (x) => x.name === 'beam.spill').length > 0);
    expect(touched.length).toBe(cap);
    expect(plain(evs, a.id).length).toBeGreaterThan(0);
    // the nearest ones: the last three of the ring stand furthest from the target
    for (const e of ring.slice(-3)) expect(touched.includes(e)).toBe(false);
  });

  test('Scorch: every enemy the beam or its spill touches burns for beam.burnShare of the beam per second', () => {
    const { f, t } = tower('beam', 11, null, [{ tree: 'p:beam', path: 'sweep', points: 6, avoid: ['p:beam/afterglow'] }, 'p:beam/spill', 'p:beam/broad-lens', 'p:beam/scorch']);
    const a = still(f, 12);
    const b = still(f, 11.9);
    collect(f, 60 * 8);                  // full focus: the beam's damage per second is steady
    const evs = collect(f, 60 * 4);
    const dps = plain(evs, a.id).slice(-1)[0].amount * S(t, 'rate');
    for (const e of [a, b]) {
      const burn = hitsOn(evs, e.id, (x) => x.cause === 'dot' && x.name === 'beam.scorch');
      expect(sum(burn)).toBeCloseTo(dps * S(t, 'beam.burnShare') / 100 * 4, -1);
    }
  });

  test('Sweeping Laser (keystone): beam.sweepTargets more enemies within beam.sweepRadius take the full tick', () => {
    const { f, t } = tower('beam', 13, null, [{ tree: 'p:beam', path: 'sweep', points: 8, avoid: ['p:beam/afterglow', 'p:beam/scorch'] }, 'p:beam/sweeping-laser'], { seed: 5 });
    expect(S(t, 'beam.sweepTargets')).toBe(modOf('p:beam/sweeping-laser', 'beam.sweepTargets'));
    const a = still(f, 12);
    const near = [11.6, 11.3, 11.0, 10.8].map((d, k) => still(f, d, { off: k % 2 ? 0.1 : -0.1 }));
    const evs = collect(f, 60 * 2);
    const main = plain(evs, a.id);
    const hit = near.filter((e) => hitsOn(evs, e.id, (x) => x.name === 'beam.sweepingLaser').length > 0);
    expect(hit.length).toBe(Math.min(near.length, S(t, 'beam.sweepTargets')));
    const sw = hitsOn(evs, hit[0].id, (x) => x.type === 'hit' && x.name === 'beam.sweepingLaser');
    expect(sw[0].amount).toBeCloseTo(main[0].amount, 6);
    expect(f.links.filter((l) => l.kind === 'beam').length).toBe(1 + hit.length);
  });
});

describe('Beam primary: Pulse path', () => {
  test('Capacitor: every beam.pulseInterval a pulse of beam.pulseShare of the beam per second', () => {
    const { f, t } = tower('beam', 1, null, ['p:beam/capacitor']);
    const a = still(f, 12);
    const evs = collect(f, 60 * 10 + 2);
    const pulses = hitsOn(evs, a.id, (x) => x.cause === 'discharge' && x.name === 'beam.capacitor');
    expect(pulses.length).toBe(Math.floor(10 / S(t, 'beam.pulseInterval')));
    const plainPulse = evs.filter((x) => x.type === 'hit' && x.cause === 'discharge')[0];
    const before = plain(evs.filter((x) => x.time <= plainPulse.time), a.id).slice(-1)[0];
    expect(plainPulse.amount).toBeCloseTo(before.amount * S(t, 'rate') * S(t, 'beam.pulseShare') / 100, 0);
  });

  test('Shock Pulse: pulses stun their target for beam.staggerTime', () => {
    const { f, t } = tower('beam', 4, null, ['p:beam/capacitor', 'p:beam/charge-coils', 'p:beam/shock-pulse']);
    const a = still(f, 12, { kind: 'mite' });
    const evs = collect(f, 60 * 5);
    const stuns = evs.filter((x) => x.type === 'stun' && x.enemy === a.id);
    expect(stuns.length).toBeGreaterThan(1);
    expect(stuns[0].amount).toBeCloseTo(S(t, 'beam.staggerTime'), 6);
  });

  test('Pulsed Laser (keystone): heavy pulses at the sheet\'s rate, each carrying a whole share of the damage per second', () => {
    const { f, t } = tower('beam', 16, null, [{ tree: 'p:beam', path: 'pulse', points: 8, avoid: ['p:beam/shock-pulse'] }, 'p:beam/overcharge', 'p:beam/pulsed-laser'], { seed: 2 });
    // the pulse rate is the tick rate on the sheet: the base rate times the keystone's factor
    const rate = S(t, 'rate');
    expect(rate).toBeCloseTo(WEAPONS.beam.base.rate * modOf('p:beam/pulsed-laser', 'rate', 'mul'), 6);
    const big = still(f, 12);
    const secs = 5;
    const evs = collect(f, 60 * secs + 2);
    const ticks = plain(evs, big.id).length + hitsOn(evs, big.id, (x) => x.type === 'crit' && x.cause === 'attack').length;
    expect(ticks).toBeGreaterThanOrEqual(Math.floor(secs * rate) - 1);
    expect(ticks).toBeLessThanOrEqual(Math.ceil(secs * rate) + 1);
    expect(plain(evs, big.id)[0].amount).toBeCloseTo(S(t, 'damage') / rate, 0);   // focus near 0 on the first pulse
    expect(evs.some((x) => x.type === 'fire' && x.name === 'beam.pulsedLaser')).toBe(true);
  });

  test('Overcharge: a pulse\'s overkill (x beam.overchargeShare) jumps to the nearest enemy, and on from a jump that kills, up to beam.overchargeJumps', () => {
    const g = tower('beam', 16, null, [{ tree: 'p:beam', path: 'pulse', points: 8, avoid: ['p:beam/shock-pulse'] }, 'p:beam/overcharge', 'p:beam/pulsed-laser'], { seed: 2 });
    const jumps = S(g.t, 'beam.overchargeJumps');
    expect(jumps).toBe(modOf('p:beam/overcharge', 'beam.overchargeJumps'));
    // a row of weak enemies, each one nearer to the last than to anything else: the chain runs down the row
    const weak = Array.from({ length: jumps + 2 }, (_, k) => still(g.f, 12.6 - 0.25 * k, { hp: 100, kind: 'mite' }));
    const e2 = collect(g.f, 60 * 2);
    const over = e2.filter((x) => (x.type === 'hit' || x.type === 'crit') && x.name === 'beam.overcharge');
    expect(over.length).toBe(jumps);                               // the cap: no more jumps than beam.overchargeJumps
    expect(new Set(over.map((x) => x.enemy)).size).toBe(jumps);
    expect(over.every((x) => weak.some((e) => e.id === x.enemy))).toBe(true);
    // the amount: the same row, but the last enemy the chain reaches is tough, so it shows what arrives
    const h = tower('beam', 16, null, [{ tree: 'p:beam', path: 'pulse', points: 8, avoid: ['p:beam/shock-pulse'] }, 'p:beam/overcharge', 'p:beam/pulsed-laser'], { seed: 2 });
    for (let k = 0; k < jumps; k++) still(h.f, 12.6 - 0.25 * k, { hp: 100, kind: 'mite' });
    const tough = still(h.f, 12.6 - 0.25 * jumps);
    const e3 = collect(h.f, 30);
    const first = e3.find((x) => (x.type === 'hit' || x.type === 'crit') && x.cause === 'attack')!;
    const last = hitsOn(e3, tough.id, (x) => x.name === 'beam.overcharge');
    expect(last.length).toBe(1);
    const share = S(h.t, 'beam.overchargeShare') / 100;
    let carried = (first.type === 'crit' ? S(h.t, 'critMult') : 1) * S(h.t, 'damage') / S(h.t, 'rate');
    for (let k = 0; k < jumps; k++) carried = (carried - 100) * share;   // each kill keeps what is left over
    close(last[0].amount, carried, 0.06);                                // focus has climbed a little by the first pulse
  });
});

/* ---------------------------------------------------------------- the pairings */

/** Hybrid requirements: 4 points in a p:beam path and 3 in the secondary tree; keystones: level 20, 10 points in
 *  p:beam, 6 in the secondary tree, 4 in the pairing tree. */
const hyb = (other: WeaponId, path: string, avoid: string[] = []): Step[] => [
  { tree: 'p:beam', path, points: 4, avoid }, { tree: `s:${other}` as TreeId, points: 3, avoid: AVOID_S },
];
/** Secondary mechanic nodes whose mechanics belong to the other implementers (not run in these fights): the
 *  wind-up's meter would wait for its owner. */
const AVOID_S = ['s:gunner/wind-up'];
/** The hybrid each keystone test buys for its 4 pairing points (one that changes nothing the test measures). */
const KEY_HYBRID: Record<string, string> = {
  gunner: 'x:beam+gunner/bearings', cannon: 'x:beam+cannon/blast-front', missile: 'x:beam+missile/long-leash',
  railgun: 'x:beam+railgun/back-burn', arc: 'x:beam+arc/hot-current',
};
const key = (other: WeaponId, keystone: string, avoid: string[] = []): Step[] => [
  { tree: 'p:beam', path: 'sweep', points: 4, avoid }, { tree: 'p:beam', points: 10, avoid }, { tree: `s:${other}` as TreeId, points: 6, avoid: AVOID_S },
  KEY_HYBRID[other], KEY_HYBRID[other], keystone,
];
const close = (got: number, want: number, rel = 0.03) => expect(Math.abs(got - want)).toBeLessThanOrEqual(Math.abs(want) * rel + 1e-9);
const AVOID_P = ['p:beam/afterglow', 'p:beam/spill', 'p:beam/capacitor', 'p:beam/exposed', 'p:beam/hot-spot', 'p:beam/lock-on', 'p:beam/scorch', 'p:beam/shock-pulse', 'p:beam/overcharge'];

describe('beam+gunner: Rotary Lens', () => {
  test('wind-up: damage climbs over gunner.windTime to +gunner.windUp and survives a switch (focus does not)', () => {
    const { f, t } = tower('beam', 8, 'gunner', []);
    expect(t.sheet.has['beam+gunner.spin']).toBe(true);
    still(f, 12);
    f.run(60 * (S(t, 'gunner.windTime') + 0.5));
    expect(t.spin).toBe(1);
    const b = still(f, 12.6);
    const evs = collect(f, 13);
    expect(t.target).toBe(b.id);
    close(plain(evs, b.id)[0].amount, tick(t) * (1 + S(t, 'gunner.windUp') / 100));
    f.spawn('mite', { d: 50, speed: 0 });
    (b as { hp: number }).hp = 0.5;
    f.run(3);
    for (const e of f.enemies) if (e.id !== b.id) (e as { hp: number }).hp = 0.5;
    f.run(60 * (S(t, 'gunner.windHold') + 0.5));
    expect(t.spin).toBe(0);                // a pause longer than gunner.windHold resets it
  });

  test('Strobe Edge: at full wind-up, crit chance +beam+gunner.spinCrit', () => {
    const { f, t } = tower('beam', 30, 'gunner', [...hyb('gunner', 'pulse', AVOID_P), 'x:beam+gunner/strobe-edge'], { seed: 9 });
    const e = still(f, 12);
    f.run(60 * (S(t, 'gunner.windTime') + 0.5));
    const evs = hitsOn(collect(f, 60 * 40), e.id, (x) => x.cause === 'attack');
    const share = evs.filter((x) => x.type === 'crit').length / evs.length;
    const want = (S(t, 'crit') + S(t, 'beam+gunner.spinCrit')) / 100;
    expect(share).toBeGreaterThan(want - 0.06);
    expect(share).toBeLessThan(want + 0.06);
  });

  test('Stray Bolts: at full wind-up every gunner.nth tick a bolt hits another enemy for beam+gunner.boltShare of the beam', () => {
    const { f, t } = tower('beam', 30, 'gunner', [...hyb('gunner', 'sweep', AVOID_P), 'x:beam+gunner/stray-bolts']);
    const a = still(f, 12.6);
    const b = still(f, 12);
    f.run(60 * (S(t, 'gunner.windTime') + 0.5));
    const evs = collect(f, 60 * 4);
    const ticks = plain(evs, a.id);
    const bolts = hitsOn(evs, b.id, (x) => x.cause === 'projectile');
    expect(bolts.length).toBeGreaterThanOrEqual(Math.floor(ticks.length / S(t, 'gunner.nth')) - 1);
    expect(bolts.length).toBeLessThanOrEqual(Math.ceil(ticks.length / S(t, 'gunner.nth')) + 1);
    const dps = ticks[ticks.length - 1].amount * S(t, 'rate');
    expect(bolts[bolts.length - 1].amount).toBeCloseTo(dps * S(t, 'beam+gunner.boltShare') / 100, -1);
  });

  test('Overdrive Lens (keystone): wind-up +60 points, range x0.85', () => {
    const { f, t } = tower('beam', 30, 'gunner', key('gunner', 'x:beam+gunner/overdrive-lens', AVOID_P));
    expect(S(t, 'gunner.windUp')).toBeGreaterThanOrEqual(90);
    still(f, 12);
    f.run(60 * (S(t, 'gunner.windTime') + 0.5));
    const b = still(f, 12.6);
    const evs = collect(f, 13);
    close(plain(evs, b.id)[0].amount, tick(t) * (1 + S(t, 'gunner.windUp') / 100));
  });

  test('Bolt Storm (keystone): bolts come gunner.nth x the keystone\'s factor; the focus cap is halved, focus still builds', () => {
    const plainCap = tower('beam', 30, 'gunner', key('gunner', 'x:beam+gunner/overdrive-lens', AVOID_P)).t.sheet.stats['beam.focusMax'];
    const { f, t } = tower('beam', 30, 'gunner', key('gunner', 'x:beam+gunner/bolt-storm', AVOID_P));
    expect(t.sheet.has['beam.focus']).toBe(true);
    expect(t.sheet.has['beam+gunner.bolts']).toBe(true);
    close(S(t, 'beam.focusMax'), plainCap * modOf('x:beam+gunner/bolt-storm', 'beam.focusMax', 'mul'), 0.001);
    const a = still(f, 12.6);
    const b = still(f, 12);
    const evs = collect(f, 60 * 10);
    expect(t.focus).toBe(1);
    const ticks = plain(evs, a.id);
    const late = ticks.slice(-10);
    for (const x of late) close(x.amount, tick(t) * (1 + S(t, 'gunner.windUp') / 100) * (1 + S(t, 'beam.focusMax') / 100));
    const bolts = hitsOn(evs.filter((x) => x.time > S(t, 'gunner.windTime') + 0.5), b.id, (x) => x.cause === 'projectile');
    const nth = Math.max(1, Math.round(S(t, 'gunner.nth')));
    expect(nth).toBeLessThan(WEAPONS.gunner.secondary.stats.find((x) => x.id === 'gunner.nth')!.base!);
    expect(bolts.length).toBeGreaterThan(ticks.length / 2 / nth - 2);
  });
});

/** The Cannon mastery's Concussion (the Cannon implementer's, mechanics/cannon/secondary.ts): explosions of this
 *  tower stun what they hit. Loaded here to show the rupture is a Cannon mastery explosion. */
const concussionStandIn = cannonConcussion;

describe('beam+cannon: Thermal Rupture', () => {
  test('rupture: contact fills pressure in ruptureTime x fuse; an explosion of cannon.payload of the beam per second within cannon.radius', () => {
    const { f, t } = tower('beam', 8, 'cannon', []);
    const a = still(f, 12.3);
    const b = still(f, 12);
    const evs = collect(f, 60 * 9);
    const fill = S(t, 'beam+cannon.ruptureTime') * S(t, 'cannon.fuse') / 100;
    const blasts = evs.filter((x) => x.type === 'explosion' && x.name === 'beam+cannon.rupture');
    expect(blasts.length).toBe(Math.floor(9 / fill));
    close(blasts[0].time, fill, 0.04);
    expect(blasts[0].r).toBeCloseTo(units(S(t, 'cannon.radius')), 6);
    const before = plain(evs.filter((x) => x.time <= blasts[0].time), a.id).slice(-1)[0];
    expect(blasts[0].amount).toBeCloseTo(before.amount * S(t, 'rate') * S(t, 'cannon.payload') / 100, 0);
    expect(hitsOn(evs, b.id, (x) => x.cause === 'explosion').length).toBe(blasts.length);
    expect(a.charge).toBeGreaterThan(0);  // pressure shown as charge
  });

  test('rupture is a Cannon mastery explosion: Concussion stuns and Pressure Valves shorten the fuse', () => {
    const { f, t } = tower('beam', 30, 'cannon', ['s:cannon/payload', 's:cannon/concussion', ...hyb('cannon', 'focus', AVOID_P), 'x:beam+cannon/pressure-valves', 'x:beam+cannon/pressure-valves'], { extra: [concussionStandIn] });
    expect(S(t, 'cannon.fuse')).toBeLessThan(100);
    const a = still(f, 12, { kind: 'mite' });
    const evs = collect(f, 60 * 5);
    const fill = S(t, 'beam+cannon.ruptureTime') * S(t, 'cannon.fuse') / 100;
    const blasts = evs.filter((x) => x.type === 'explosion');
    close(blasts[0].time, fill, 0.04);
    expect(t.sheet.has['cannon.concussion']).toBe(true);
    expect(evs.some((x) => x.type === 'stun' && x.enemy === a.id)).toBe(true);
  });

  test('Chain Rupture: enemies caught gain beam+cannon.spreadPressure; Charged Pulses add beam+cannon.pulsePressure', () => {
    const { f, t } = tower('beam', 30, 'cannon', ['p:beam/capacitor', { tree: 'p:beam', points: 6, avoid: AVOID_P }, { tree: 'p:beam', path: 'pulse', points: 4, avoid: AVOID_P }, { tree: 's:cannon', points: 5 }, 'x:beam+cannon/chain-rupture', 'x:beam+cannon/charged-pulses']);
    expect(t.sheet.has['beam+cannon.chainRupture'] && t.sheet.has['beam+cannon.chargedPulses'] && t.sheet.has['beam.capacitor']).toBe(true);
    const a = still(f, 12);
    const b = still(f, 11.8);
    let pressureB = 0, pressureA = 0, firstBlast = -1;
    for (let k = 0; k < 60 * 6 && firstBlast < 0; k++) {
      pressureA = a.charge; pressureB = b.charge;
      f.step();
      if (f.drainEvents().some((x) => x.type === 'explosion')) firstBlast = f.time;
    }
    expect(firstBlast).toBeGreaterThan(0);
    f.run(1);
    expect(b.charge).toBeCloseTo(pressureB + S(t, 'beam+cannon.spreadPressure') / 100, 1);
    void pressureA;
    // Charged Pulses: a pulse adds pulsePressure at once (the jump in the target's pressure at a pulse)
    const g = tower('beam', 30, 'cannon', ['p:beam/capacitor', { tree: 'p:beam', points: 6, avoid: AVOID_P }, { tree: 'p:beam', path: 'pulse', points: 4, avoid: AVOID_P }, { tree: 's:cannon', points: 5 }, 'x:beam+cannon/charged-pulses']);
    const c = still(g.f, 12);
    let jump = 0;
    for (let k = 0; k < 60 * 3; k++) {
      const before = c.charge;
      g.f.step();
      if (g.f.drainEvents().some((x) => (x.type === 'hit' || x.type === 'crit') && x.cause === 'discharge')) { g.f.step(); jump = c.charge - before; break; }
    }
    expect(jump).toBeGreaterThan(S(g.t, 'beam+cannon.pulsePressure') / 100 - 0.01);
  });

  test('Critical Pressure (keystone): keeps residual pressure, each rupture grows by ruptureGrowth up to six times; radius halved', () => {
    const { f, t } = tower('beam', 30, 'cannon', key('cannon', 'x:beam+cannon/critical-pressure', AVOID_P));
    const a = still(f, 12);
    const evs = collect(f, 60 * 30);
    const blasts = evs.filter((x) => x.type === 'explosion' && x.name === 'beam+cannon.rupture');
    const fill = S(t, 'beam+cannon.ruptureTime') * S(t, 'cannon.fuse') / 100;
    const gap = fill * (1 - S(t, 'beam+cannon.residualPressure') / 100);
    expect(blasts[1].time - blasts[0].time).toBeCloseTo(gap, 1);
    const dpsAt = (time: number) => plain(evs.filter((x) => x.time <= time), a.id).slice(-1)[0].amount * S(t, 'rate');
    const g = S(t, 'beam+cannon.ruptureGrowth') / 100;
    for (let k = 0; k < Math.min(blasts.length, 9); k++) {
      const want = dpsAt(blasts[k].time) * S(t, 'cannon.payload') / 100 * (1 + g * Math.min(k, 6));
      expect(blasts[k].amount).toBeCloseTo(want, 0);
    }
  });

  test('Pressure Cascade (keystone): ruptures set off chain reactions, each enemy at most once every 0.5 s', () => {
    const { f, t } = tower('beam', 30, 'cannon', key('cannon', 'x:beam+cannon/pressure-cascade', AVOID_P), { seed: 4 });
    expect(t.sheet.has['beam+cannon.chainRupture']).toBe(true);
    still(f, 12.4);
    const pack = [12.2, 12.0, 11.8, 11.6].map((d) => still(f, d));
    const evs = collect(f, 60 * 20);
    const blasts = evs.filter((x) => x.type === 'explosion' && x.name === 'beam+cannon.rupture');
    // the pack only gets spill-free beam contact on the target: its ruptures come from the cascade
    expect(blasts.length).toBeGreaterThan(Math.floor(20 / (S(t, 'beam+cannon.ruptureTime') * S(t, 'cannon.fuse') / 100)));
    for (const e of pack) {
      const at = blasts.filter((x) => Math.hypot(x.x - e.x, x.y - e.y) < 1e-6).map((x) => x.time);
      for (let k = 1; k < at.length; k++) expect(at[k] - at[k - 1]).toBeGreaterThanOrEqual(0.5 - 1e-9);
    }
  });
});

describe('beam+missile: Hunter Beam', () => {
  /** A walker leaves the tower's range: the beam keeps it while it is within range + missile.seekReach. */
  const holds = ({ f, t }: Setup) => {
    const e = f.spawn('brute', { d: 10, hp: 1e12, armor: 0, speed: 1.2 });
    const R = units(S(t, 'range')), reach = units(S(t, 'missile.seekReach'));
    let beyond = 0, focusAt = 0, last = 0, dropped = false;
    for (let k = 0; k < 60 * 40; k++) {
      f.step(); f.drainEvents();
      if (!e.alive) break;
      if (t.target === e.id) { if (t.focus < last - 1e-9) dropped = true; last = t.focus; }
      const dist = Math.hypot(e.x - t.x, e.y - t.y) - e.r;
      if (dist > R + 0.3 && dist < R + reach - 0.3) { expect(t.target).toBe(e.id); beyond = Math.max(beyond, dist - R); focusAt = Math.max(focusAt, t.focus); }
      if (dist > R + reach + 0.3) { expect(t.target).not.toBe(e.id); break; }
      if (dist >= R + reach - 0.3) break;  // the lane may bend back: once out of reach the prey is free
    }
    expect(dropped).toBe(false);           // focus intact while chasing
    return { beyond, focusAt };
  };

  test('pursuit: the beam holds its target up to missile.seekReach beyond range, focus intact', () => {
    const s0 = tower('beam', 8, 'missile', [], { d: 10 });
    const r = holds(s0);
    expect(r.beyond).toBeGreaterThan(1);
    expect(r.focusAt).toBeGreaterThan(0.5);
  });

  test('Homing Spark and Focus Relay: a kill sends a spark for missile.carryDamage of the beam; its enemy is the next target with beam+missile.relayFocus of the focus', () => {
    const { f, t } = tower('beam', 30, 'missile', [...hyb('missile', 'pulse', AVOID_P), 'x:beam+missile/focus-relay']);
    expect(t.sheet.has['beam+missile.spark'] && t.sheet.has['beam+missile.relay']).toBe(true);
    const prey = still(f, 12.6);
    const other = still(f, 11.4);
    still(f, 12.3);                         // nearer to the tower's 'first' choice than `other`
    f.run(60 * 7);
    expect(t.focus).toBe(1);
    const dpsNow = tick(t) * S(t, 'rate') * (1 + S(t, 'beam.focusMax') / 100);
    (prey as { hp: number }).hp = 1;
    const evs = collect(f, 60 * 2);
    const sparks = evs.filter((x) => (x.type === 'hit' || x.type === 'crit') && x.cause === 'projectile');
    expect(sparks.length).toBe(Math.round(S(t, 'beam+missile.sparkCount')));
    expect(sparks[0].amount).toBeCloseTo(dpsNow * S(t, 'missile.carryDamage') / 100, -1);
    void other;
    expect(t.target).toBe(sparks[0].enemy);
    const relayed = S(t, 'beam+missile.relayFocus') / 100;
    expect(t.focus).toBeGreaterThan(relayed - 0.05);
  });

  test('Split Spark: beam+missile.sparkCount sparks to different enemies', () => {
    const { f, t } = tower('beam', 30, 'missile', [...hyb('missile', 'sweep', AVOID_P), 'x:beam+missile/split-spark']);
    expect(S(t, 'beam+missile.sparkCount')).toBe(1 + modOf('x:beam+missile/split-spark', 'beam+missile.sparkCount'));
    const prey = still(f, 13.45);
    still(f, 13.4, { off: 0.35 }); still(f, 13.0);
    f.run(30);
    (prey as { hp: number }).hp = 1;
    const all = collect(f, 60 * 2);
    const evs = all.filter((x) => (x.type === 'hit' || x.type === 'crit') && x.cause === 'projectile');
    expect(new Set(evs.map((x) => x.enemy)).size).toBe(2);
  });

  test('Tireless Chase (keystone): the prey is held further, and a kill keeps beam+missile.chaseFocus of the focus, even on a Focused Laser', () => {
    const plainReach = units(tower('beam', 30, 'missile', key('missile', 'x:beam+missile/seeker-swarm', AVOID_P)).t.sheet.stats['missile.seekReach']);
    const s1 = tower('beam', 30, 'missile', key('missile', 'x:beam+missile/tireless-chase', AVOID_P), { d: 10 });
    expect(units(S(s1.t, 'missile.seekReach'))).toBeCloseTo(plainReach + units(modOf('x:beam+missile/tireless-chase', 'missile.seekReach')), 6);
    const r = holds(s1);
    expect(r.beyond).toBeGreaterThan(plainReach);
    // the heat survives a kill: on a Focused Laser too (its own rule would start the next target from zero)
    const { f, t } = tower('beam', 40, 'missile', [{ tree: 'p:beam', path: 'focus', points: 7, avoid: AVOID_P }, 'p:beam/focused-laser',
      ...key('missile', 'x:beam+missile/tireless-chase', AVOID_P)]);
    expect(t.sheet.has['beam.focusedLaser'] && t.sheet.has['beam+missile.chase']).toBe(true);
    const prey = still(f, 12.6);
    still(f, 12.3);
    f.run(60 * Math.ceil(S(t, 'beam.focusMax') / S(t, 'beam.focusRate') + 1));
    expect(t.focus).toBe(1);
    (prey as { hp: number }).hp = 1;
    f.run(3);
    expect(t.target).not.toBe(prey.id);
    const keep = S(t, 'beam+missile.chaseFocus') / 100;
    expect(t.focus).toBeGreaterThan(keep - 0.01);
    expect(t.focus).toBeLessThan(keep + 0.03);
  });

  test('Seeker Swarm (keystone): beam+missile.shedRate seekers a second at other enemies, each beam+missile.shedShare of the beam', () => {
    const { f, t } = tower('beam', 30, 'missile', key('missile', 'x:beam+missile/seeker-swarm', AVOID_P));
    const a = still(f, 12.6);
    const b = still(f, 12);
    const evs = collect(f, 60 * 10);
    const seek = hitsOn(evs, b.id, (x) => x.cause === 'projectile');
    expect(seek.length).toBeGreaterThanOrEqual(S(t, 'beam+missile.shedRate') * 10 - 2);
    const dps = plain(evs.filter((x) => x.time <= seek[seek.length - 1].time), a.id).slice(-1)[0].amount * S(t, 'rate');
    expect(seek[seek.length - 1].amount).toBeCloseTo(dps * S(t, 'beam+missile.shedShare') / 100, -1);
  });
});

describe('beam+railgun: Lancing Beam', () => {
  /** A straight lane down column 2 ending above the tower: every enemy on it is on one line from the tower. */
  const LINE: [number, number][] = [[2, 0], [2, 10]];
  const onLine = (f: FightTest, ds: number[]) => ds.map((d) => still(f, d));

  test('Through-Beam: the next railgun.passes enemies behind the target each take the beam less railgun.passLoss', () => {
    const { f, t } = tower('beam', 8, 'railgun', [], { at: [2, 11], waypoints: LINE });
    expect(S(t, 'railgun.passes')).toBe(afterGateway('beam+railgun', 'railgun.passes'));
    const [a, b, c, d] = onLine(f, [9.2, 8.8, 8.4, 8.0]);
    const evs = collect(f, 60);
    const main = plain(evs, a.id);
    expect(main.length).toBeGreaterThan(5);
    expect(plain(evs, b.id).length).toBe(main.length);
    expect(plain(evs, c.id).length).toBe(main.length);
    expect(plain(evs, d.id).length).toBe(0);
    const k = main.length - 1;
    const f0 = main[k].amount / tick(t);         // the focus bonus of that tick stays with the target
    const loss = 1 - S(t, 'railgun.passLoss') / 100;
    close(plain(evs, b.id)[k].amount, main[k].amount / f0 * loss);
    close(plain(evs, c.id)[k].amount, main[k].amount / f0 * loss);
  });
  test('Carried Heat: pierced enemies get beam+railgun.carryFocus of the focus bonus', () => {
    const { f, t } = tower('beam', 30, 'railgun', [...hyb('railgun', 'focus', AVOID_P), 'x:beam+railgun/carried-heat'], { at: [2, 11], waypoints: LINE });
    const [a, b] = onLine(f, [9.2, 8.8]);
    collect(f, 60 * Math.ceil(S(t, 'beam.focusMax') / S(t, 'beam.focusRate') + 1));
    const evs = collect(f, 30);
    const fb = S(t, 'beam.focusMax') / 100;
    const m = plain(evs, a.id).slice(-1)[0].amount, p = plain(evs, b.id).slice(-1)[0].amount;
    close(m, tick(t) * (1 + fb));
    close(p, tick(t) * (1 - S(t, 'railgun.passLoss') / 100) * (1 + fb * S(t, 'beam+railgun.carryFocus') / 100));
  });

  test('Penetrator Pulse: pulses hit every enemy on the line for beam+railgun.pulsePierce of their damage', () => {
    const { f, t } = tower('beam', 30, 'railgun', ['p:beam/capacitor', ...hyb('railgun', 'pulse', AVOID_P), 'x:beam+railgun/penetrator-pulse'], { at: [2, 11], waypoints: LINE });
    const [a, , , , far] = onLine(f, [9.2, 8.8, 8.4, 8.0, 7.6]);
    const evs = collect(f, 60 * 3);
    const pulse = hitsOn(evs, a.id, (x) => x.cause === 'discharge')[0];
    expect(pulse).toBeDefined();
    const pp = hitsOn(evs, far.id, (x) => x.name === 'beam+railgun.penetratorPulse');
    expect(pp.length).toBe(1);
    close(pp[0].amount, pulse.amount * S(t, 'beam+railgun.pulsePierce') / 100);
  });

  test('Endless Line (keystone): pierces railgun.passes enemies down the line; the focus cap is halved, focus still builds', () => {
    const plainCap = tower('beam', 30, 'railgun', key('railgun', 'x:beam+railgun/core-drill', AVOID_P)).t.sheet.stats['beam.focusMax'];
    const { f, t } = tower('beam', 30, 'railgun', key('railgun', 'x:beam+railgun/endless-line', AVOID_P), { at: [2, 11], waypoints: LINE });
    expect(t.sheet.has['beam.focus']).toBe(true);
    close(S(t, 'beam.focusMax'), plainCap * modOf('x:beam+railgun/endless-line', 'beam.focusMax', 'mul'), 0.001);
    const passes = S(t, 'railgun.passes');
    expect(passes).toBeGreaterThanOrEqual(1 + modOf('x:beam+railgun/endless-line', 'railgun.passes'));
    const es = onLine(f, [9.6, 9.2, 8.8, 8.4, 8.0, 7.6, 7.2, 6.8].slice(0, Math.min(8, passes + 1)));
    const evs = collect(f, 60 * 10);
    expect(t.focus).toBe(1);
    for (const e of es) expect(plain(evs, e.id).length).toBeGreaterThan(50);
    const main = plain(evs, es[0].id);
    for (const x of main.slice(-5)) close(x.amount, tick(t) * (1 + S(t, 'beam.focusMax') / 100));
  });

  test('Core Drill (keystone): each second at full focus the target takes +beam+railgun.breachPerSec from every source, up to the cap', () => {
    const { f, t } = tower('beam', 30, 'railgun', key('railgun', 'x:beam+railgun/core-drill', AVOID_P));
    const e = still(f, 12);
    const [c, r] = tileNear(f, 13);
    const o = f.place('railgun', c, r);
    if (!o.ok) throw new Error(o.reason);
    const toFull = Math.ceil(S(t, 'beam.focusMax') / S(t, 'beam.focusRate'));
    collect(f, 60 * toFull + 10);
    const max = S(t, 'beam+railgun.breachMax');
    const secs = max / S(t, 'beam+railgun.breachPerSec');
    collect(f, Math.round(60 * secs * 0.5));
    const half = plain(collect(f, 40), e.id).filter((x) => x.tower === o.tower.id)[0];
    collect(f, Math.round(60 * secs));
    const top = plain(collect(f, 40), e.id).filter((x) => x.tower === o.tower.id)[0];
    const dmg = o.tower.sheet.stats.damage;
    expect(half.amount).toBeGreaterThan(dmg * 1.1);
    expect(half.amount).toBeLessThan(dmg * (1 + max / 100));
    close(top.amount, dmg * (1 + max / 100), 0.01);
  });
});

describe('beam+arc: Ion Channel', () => {
  const arcHits = (evs: FightEvent[], name: string) => evs.filter((x) => (x.type === 'hit' || x.type === 'crit') && x.cause === 'chain' && x.name === name);

  test('Ion Channel: each tick the target arcs arc.jumps times within arc.jumpRange, each jump arc.jumpShare of the tick', () => {
    const { f, t } = tower('beam', 8, 'arc', []);
    expect(S(t, 'arc.jumps')).toBe(afterGateway('beam+arc', 'arc.jumps'));
    const a = still(f, 12.6);
    const b = still(f, 12.3), c = still(f, 12.0), d = still(f, 10.5);
    const evs = collect(f, 60);
    const main = plain(evs, a.id);
    const ion = arcHits(evs, 'beam+arc.ion');
    expect(ion.filter((x) => x.enemy === b.id).length).toBe(main.length);
    expect(ion.filter((x) => x.enemy === c.id).length).toBe(main.length);
    expect(ion.filter((x) => x.enemy === d.id).length).toBe(0);
    close(ion[0].amount, tick(t) * S(t, 'arc.jumpShare') / 100);
    const late = ion[ion.length - 1];
    close(late.amount, tick(t) * S(t, 'arc.jumpShare') / 100);   // without the focus bonus
  });

  test('Carried Focus: arcs carry beam+arc.carryFocus of the focus bonus', () => {
    const { f, t } = tower('beam', 30, 'arc', [...hyb('arc', 'focus', AVOID_P), 'x:beam+arc/carried-focus']);
    still(f, 12.6); const b = still(f, 12.3);
    collect(f, 60 * Math.ceil(S(t, 'beam.focusMax') / S(t, 'beam.focusRate') + 1));
    const ion = arcHits(collect(f, 30), 'beam+arc.ion').filter((x) => x.enemy === b.id && x.type === 'hit');
    close(ion[0].amount, tick(t) * S(t, 'arc.jumpShare') / 100 * (1 + S(t, 'beam.focusMax') / 100 * S(t, 'beam+arc.carryFocus') / 100));
  });

  test('Pulse Arcs: each pulse arcs down the chain for beam+arc.pulseArc of its damage', () => {
    const { f, t } = tower('beam', 30, 'arc', ['p:beam/capacitor', ...hyb('arc', 'pulse', AVOID_P), 'x:beam+arc/pulse-arcs']);
    const a = still(f, 12.6); const b = still(f, 12.3);
    const evs = collect(f, 60 * 3);
    const pulse = hitsOn(evs, a.id, (x) => x.cause === 'discharge')[0];
    const pa = arcHits(evs, 'beam+arc.pulseArcs').filter((x) => x.enemy === b.id);
    expect(pa.length).toBeGreaterThanOrEqual(1);
    close(pa[0].amount, pulse.amount * S(t, 'beam+arc.pulseArc') / 100);
  });

  test('the CAP: an enemy is hit by at most one arc per tick (Pulse Arcs and Ion Channel together)', () => {
    const { f } = tower('beam', 30, 'arc', ['p:beam/capacitor', ...hyb('arc', 'pulse', AVOID_P), 'x:beam+arc/pulse-arcs']);
    still(f, 12.6); still(f, 12.3); still(f, 12.0);
    const evs = collect(f, 60 * 5);
    const seen = new Set<string>();
    for (const x of evs) {
      if ((x.type !== 'hit' && x.type !== 'crit') || x.cause !== 'chain') continue;
      const k = `${x.time}:${x.enemy}`;
      expect(seen.has(k)).toBe(false);
      seen.add(k);
    }
  });

  test('Overload Discharge (keystone): when focus fills the target takes arc.discharge (focus included) and arc.jumps jumps carry arc.jumpShare of it; focus falls to beam+arc.dischargeFocus; no steady arcs', () => {
    const { f, t } = tower('beam', 30, 'arc', key('arc', 'x:beam+arc/overload-discharge', AVOID_P));
    expect(t.sheet.has['beam+arc.ion']).toBeFalsy();
    still(f, 13.4);
    const pack = [13.1, 12.8, 12.5, 12.2, 11.9, 11.6, 11.3].map((d) => still(f, d));
    const toFull = S(t, 'beam.focusMax') / S(t, 'beam.focusRate');
    const evs = collect(f, Math.round(60 * (toFull + 0.5)));
    const dis = arcHits(evs, 'beam+arc.discharge');
    expect(arcHits(evs, 'beam+arc.ion').length).toBe(0);
    expect(dis.length).toBe(1 + Math.min(pack.length, S(t, 'arc.jumps')));      // the target, then the jumps
    const discharge = tick(t) * S(t, 'rate') * (1 + S(t, 'beam.focusMax') / 100) * S(t, 'arc.discharge') / 100;
    close(dis[0].amount, discharge);
    for (const x of dis.slice(1)) close(x.amount, discharge * S(t, 'arc.jumpShare') / 100);
    const left = S(t, 'beam+arc.dischargeFocus') / 100;
    expect(t.focus).toBeGreaterThan(left - 0.01);
    expect(t.focus).toBeLessThan(left + 0.6 * S(t, 'beam.focusRate') / S(t, 'beam.focusMax'));
    const again = arcHits(collect(f, Math.round(60 * (toFull * (1 - left) + 0.5))), 'beam+arc.discharge');
    expect(again.length).toBeGreaterThan(0);  // fills again from half
  });

  test('Ion Web (keystone): every enemy the beam touches (spill included) starts its own arcs; jump damage x the keystone\'s factor', () => {
    const { f, t } = tower('beam', 30, 'arc', ['p:beam/spill', ...key('arc', 'x:beam+arc/ion-web', AVOID_P.filter((x) => x !== 'p:beam/spill'))], { seed: 6 });
    expect(t.sheet.has['beam+arc.web'] && t.sheet.has['beam.spill'] && t.sheet.has['beam+arc.ion']).toBe(true);
    const a = still(f, 12.6);
    const sp = still(f, 12.45);
    still(f, 11.2); still(f, 10.9);
    const evs = collect(f, 60);
    const main = hitsOn(evs, a.id, (x) => x.cause === 'attack');
    const spill = hitsOn(evs, sp.id, (x) => x.name === 'beam.spill');
    expect(spill.length).toBe(main.length);
    const web = evs.filter((x) => x.type === 'chain' && x.name === 'beam+arc.web');
    expect(web.length).toBeGreaterThan(0);
    const ion = arcHits(evs, 'beam+arc.ion');
    close(ion[0].amount, tick(t) * S(t, 'arc.jumpShare') / 100);
    const plainShare = tower('beam', 30, 'arc', ['p:beam/spill', ...key('arc', 'x:beam+arc/overload-discharge', AVOID_P.filter((x) => x !== 'p:beam/spill'))], { seed: 6 }).t.sheet.stats['arc.jumpShare'];
    close(S(t, 'arc.jumpShare'), plainShare * modOf('x:beam+arc/ion-web', 'arc.jumpShare', 'mul'), 0.001);
  });
});

describe('cleanup round: rulings and the core\'s phase 2', () => {
  test('Singularity Lens beats a pass-on: a switch keeps nothing even when a pairing gives the Lock back', () => {
    const giver = defineMechanic({
      id: 'gunner+beam.rolling',   // stand-in with Rolling Lock's id (the Gunner's): pushes on every retarget
      hooks: { retarget(ctx, _f, to) { if (to) { setLock(ctx, lockBefore(ctx)); pushLock(ctx, 0.5); } } },
    });
    const { f, t } = tower('gunner', 30, 'beam', ['s:beam/quick-lock', 's:beam/quick-lock', 's:beam/concentrate', 's:beam/concentrate', 's:beam/singularity-lens',
      { tree: 'x:gunner+beam' as TreeId, points: 0 }], { extra: [giver] });
    f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0 });
    f.run(60 * 2);
    expect(t.lock).toBeGreaterThan(0.3);
    f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    f.run(1);
    expect(t.lock).toBeLessThan(0.02);
  });

  test('Rotary Lens with the Gunner mastery\'s Wind-Up: damage rises once (wind-up ticks add no damage)', () => {
    const { f, t } = tower('beam', 30, 'gunner', ['s:gunner/quick-cycle', 's:gunner/wind-up'], { extra: [gunnerWindUp] });
    expect(t.sheet.has['gunner.windUp'] && t.sheet.has['beam+gunner.spin']).toBe(true);
    still(f, 12);
    f.run(60 * (S(t, 'gunner.windTime') + 0.5));
    const b = still(f, 12.6);
    f.run(2);
    const evs = collect(f, 60);
    const dealt = sum(hitsOn(evs, b.id, (x) => x.cause === 'attack' && x.type === 'hit'));
    const crits = hitsOn(evs, b.id, (x) => x.cause === 'attack' && x.type === 'crit');
    const n = plain(evs, b.id).length;
    // damage per second without crits: the beam's damage x (1 + windUp) x focus (about 1 s of it)
    const perTick = dealt / n;
    const focusAvg = 1 + 0.5 * S(t, 'beam.focusRate') / 100;
    close(perTick * (n + crits.length), S(t, 'damage') * (1 + S(t, 'gunner.windUp') / 100) * focusAvg, 0.05);
  });

  test('Ion Channel with the Arc mastery\'s charge: beam ticks charge the target and it discharges', () => {
    const { f, t } = tower('beam', 8, 'arc', [], { extra: ARC_SECONDARY });
    expect(t.sheet.has['arc.charge']).toBe(true);
    const a = still(f, 12.6);
    still(f, 12.3);
    const secs = S(t, 'arc.chargeMax') / (S(t, 'arc.chargePerHit') * S(t, 'rate'));
    const evs = collect(f, Math.round(60 * (secs + 1)));
    expect(hitsOn(evs, a.id, (x) => x.cause === 'discharge' && x.name === 'arc.charge').length).toBe(1);
    expect(arcHits0(evs, 'beam+arc.ion').length).toBeGreaterThan(10);
  });
});
const arcHits0 = (evs: FightEvent[], name: string) => evs.filter((x) => (x.type === 'hit' || x.type === 'crit') && x.cause === 'chain' && x.name === name);

describe('coverage', () => {
  test('the mechanics\' tick rate is the data\'s: BASE_TICKS is the Beam\'s base fire rate', () => {
    expect(BASE_TICKS).toBe(WEAPONS.beam.base.rate);
  });


  test('every beam.* and beam+* mechanic of the data is implemented; every Beam stat is read', () => {
    // the sources of every folder: a stat the Beam's pairings use through another mastery's helper (cannon.fuse
    // in the Cannon's fused()) is read there
    const root = join(import.meta.dir, '../src/rpg/sim/mechanics');
    const src: string[] = [];
    for (const d of readdirSync(root)) {
      if (d.endsWith('.ts')) continue;
      for (const n of readdirSync(join(root, d))) if (n.endsWith('.ts')) src.push(readFileSync(join(root, d, n), 'utf8'));
    }
    const cov = coverage(BEAM, src);
    const mine = cov.mechanics.filter((m) => m.id.startsWith('beam.') || m.id.startsWith('beam+'));
    expect(mine.length).toBe(40);
    expect(mine.filter((m) => !m.implemented).map((m) => m.id)).toEqual([]);
    expect(cov.unknown).toEqual([]);
    const own = new Set<string>();
    const w = WEAPONS.beam;
    for (const st of [...w.stats, ...w.secondary.stats]) own.add(st.id);
    for (const p of Object.values(PAIRS)) if (p && p.primary === 'beam') for (const m of p.mechanics) for (const st of m.stats) own.add(st);
    for (const m of [...w.mechanics, ...w.secondary.mechanics]) for (const st of m.stats) own.add(st);
    const unread = cov.unreadStats.filter((x) => own.has(x));
    expect(unread).toEqual([]);
  });
});

describe('with every implementer\'s mechanics (the real registry)', () => {
  test('Beam towers with each mastery, and each weapon with the Beam mastery, fight a few waves without errors', () => {
    const f = createTestFight({ seed: 21, startGold: 1e6 });
    const spots: [number, number][] = [];
    for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) if (f.buildable(c, r)) spots.push([c, r]);
    spots.sort((a, b) => Math.abs(a[1] - 6.5) - Math.abs(b[1] - 6.5));
    let i = 0;
    const others: WeaponId[] = ['gunner', 'cannon', 'missile', 'railgun', 'arc'];
    for (const w of others) {
      const a = f.place('beam', ...spots[i++]);
      const b = f.place(w, ...spots[i++]);
      if (!a.ok || !b.ok) throw new Error('place');
      f.setLevel(a.tower.id, 40); f.setLevel(b.tower.id, 40);
      expect(f.setBuild(a.tower.id, plan('beam', 40, w, [{ tree: 'p:beam', points: 20 }, { tree: `s:${w}` as TreeId, points: 8 }, KEY_HYBRID[w], KEY_HYBRID[w]])).ok).toBe(true);
      expect(f.pickSecondary(b.tower.id, 'beam').ok).toBe(true);
    }
    f.callWave();
    for (let k = 0; k < 60 * 60; k++) { f.step(); f.drainEvents(); }
    expect(f.stats.kills).toBeGreaterThan(20);
    expect(f.towers.filter((t) => t.weapon !== 'beam').every((t) => t.sheet.has['beam.lock'])).toBe(true);
  });
});
