// The Beam's mechanics (src/rpg/sim/mechanics/beam): the primary tree p:beam, the Beam mastery s:beam (the shared
// Lock, on all six attacks) and the five pairings beam+gunner, beam+cannon, beam+missile, beam+railgun, beam+arc.
// Every tower is built through the model (buy, pickSecondary); every number is read from its sheet.
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  coverage, createTestFight, defineMechanic, defineTag, units, type FightEvent, type FightTest, type MechanicImpl, type TowerView,
} from '../src/rpg/sim';
import type { WeaponId } from '../src/rpg/contract';
import { MECHANICS as BEAM } from '../src/rpg/sim/mechanics/beam';
import { LOCK, isLock, lockBefore, pushLock, setLock } from '../src/rpg/sim/mechanics/beam/lock';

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

function collect(f: FightTest, ticks: number, out: FightEvent[] = []): FightEvent[] {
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

  test('Lock Heat: at full Lock each hit adds a burn of beam.lockBurn of its damage over 2 s', () => {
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
