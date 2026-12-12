// Gravity: its tree's mechanics in the fight, with the numbers read from the data (src/rpg/data/elements/gravity.ts)
// so that a balance pass never has to touch a test. Owner: the Gravity owner.
//
// The movement rules (specification section 10, decision 8) are tested here for Gravity's own mechanics: an enemy
// moves only back along the lane, never forward, never off the lane, never more than the core's per-tick share,
// within its life budget, less for bosses and champions; nothing holds an enemy for good; a full lane of Gravity
// towers still lets enemies through.
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Mod, NodeId } from '../src/rpg/contract';
import { ELEMENTS } from '../src/rpg/data';
import { ST_PULLED, ST_SLOWED, type EnemyView, type FightTest, type TowerView } from '../src/rpg/sim';
import { elementCoverage, units } from '../src/rpg/sim/elements/core';
import { ELEMENT as GRAVITY } from '../src/rpg/sim/elements/gravity';
import { CAPS, ELEMENT_LIMITS as LIM, STATUS_RULE } from '../src/rpg/sim/rules';
import { addTower, contributionsOf, coreOf, elementBench, foe, meterOf, probe, skip } from '../src/rpg/sim/elements/core/testkit';

const DEF = ELEMENTS.gravity;
const base = (id: string): number => DEF.stats.find((s) => s.id === id)!.base!;
function modOf(node: NodeId, stat: string, op: Mod['op'] = 'add', rank?: number): number {
  const n = DEF.nodes.find((x) => x.id === node)!;
  const m = n.ranks[(rank ?? n.ranks.length) - 1].mods!.find((x) => x.stat === stat && x.op === op)!;
  return m.value;
}
const near = (a: number, b: number, rel: number) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(b));
const hold = (f: FightTest, t: TowerView) => { (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 1e9; };
const S = (f: FightTest, t: TowerView, id: string) => f.tower(t.id)!.sheet.stats[id];
const slowOf = (e: EnemyView) => (e as unknown as { slow: number; slowUntil: number }).slow;
/** Runs one of Gravity's tower abilities ('apply': a hit of the tower left Pressure on e) as the tower would. */
function act(f: FightTest, t: TowerView, mechanic: string, e: EnemyView): void {
  const ab = GRAVITY.abilities.find((a) => a.mechanic === mechanic && a.on === 'apply')!;
  probe(f, f.tower(t.id)!, (ctx) => { if (ab.on === 'apply') ab.run(ctx, e, 0); }, 0, mechanic);
}
const give = (f: FightTest, t: TowerView, e: EnemyView, n: number) => probe(f, f.tower(t.id)!, (ctx) => { ctx.apply(e, n); });

/**
 * Whether the core carries out a second pull order on an enemy whose first one has ended. A pull that ends with a
 * floating-point remainder (pullLeft about 1e-14) takes the enemy off the core's list of pulled enemies while its
 * pullLeft stays above 0, and ElementCore.order puts an enemy back on that list only when pullLeft is 0: every later
 * pull of that enemy is accepted and never carried out (core/engine.ts moveStep; the one-line fix: zero pullLeft when
 * the enemy leaves the list). Reported to the lead; the tests of repeated pulls run once the core is fixed.
 */
const PULLS_REPEAT = (() => {
  const { f, t } = elementBench({ element: 'gravity' });
  hold(f, t);
  const e = foe(f, 9);
  for (let i = 0; i < 2; i++) { probe(f, f.tower(t.id)!, (ctx) => { ctx.displace(e, 1.25); }); skip(f, 60); }
  return e.d < 9 - 2.5 + 1e-6;
})();
if (!PULLS_REPEAT) console.log('rpg gravity: the core does not carry out a second pull order on an enemy (moveStep keeps a remainder in pullLeft); the tests of repeated pulls are skipped until it is fixed');
const repeat = test.skipIf(!PULLS_REPEAT);

const ATTRACTION: [NodeId, number][] = [['e:gravity/gravitational-force', 1], ['e:gravity/attraction-wave', 1]];
const SINGULARITY: [NodeId, number][] = [['e:gravity/gravitational-force', 3], ['e:gravity/attraction-wave', 1], ['e:gravity/attraction-radius', 3], ['e:gravity/sustained-attraction', 3], ['e:gravity/singularity', 1]];
const COMPACTION: [NodeId, number][] = [['e:gravity/gravitational-pressure', 1], ['e:gravity/compaction', 1]];
const DENSITY: [NodeId, number][] = [...COMPACTION, ['e:gravity/critical-density', 1]];
const COLLAPSE: [NodeId, number][] = [['e:gravity/gravitational-pressure', 3], ['e:gravity/compaction', 3], ['e:gravity/critical-density', 1], ['e:gravity/implosion-expansion', 3], ['e:gravity/gravitational-collapse', 1]];
const REVERSE: [NodeId, number][] = [['e:gravity/gravitational-resistance', 1], ['e:gravity/reverse-pull', 1]];
const WELL: [NodeId, number][] = [['e:gravity/gravitational-resistance', 3], ['e:gravity/reverse-pull', 1], ['e:gravity/displacement-strength', 3], ['e:gravity/persistent-well', 3], ['e:gravity/temporal-well', 1]];
/** Two keystones (7 + 7 points): the strongest hold Gravity can put on a lane. */
const TWO_KEYSTONES: [NodeId, number][] = [
  ['e:gravity/gravitational-force', 1], ['e:gravity/attraction-wave', 1], ['e:gravity/attraction-radius', 1], ['e:gravity/sustained-attraction', 1], ['e:gravity/singularity', 1],
  ['e:gravity/gravitational-resistance', 1], ['e:gravity/reverse-pull', 1], ['e:gravity/displacement-strength', 1], ['e:gravity/persistent-well', 1], ['e:gravity/temporal-well', 1],
];

/** Tracks enemies tick by tick: never forward beyond their own walk, never more than the per-tick pull share back,
 *  on the straight test lane, and the total moved back within the life budget. */
function track(f: FightTest, ticks: number, each?: (k: number) => void): { back: Map<number, number>; bad: string[] } {
  const last = new Map<number, number>(), back = new Map<number, number>(), side = new Map<number, number>(), bad: string[] = [];
  for (let k = 0; k < ticks; k++) {
    each?.(k);
    f.step(); f.drainEvents();
    for (const e of f.enemies) {
      if (!e.alive) continue;
      const d0 = last.get(e.id);
      if (d0 !== undefined) {
        const step = e.d - d0;
        if (step > (e.speed ?? 0) / 60 + 1e-9) bad.push(`enemy ${e.id} went forward ${step} in a tick`);
        if (-step > LIM.pull.perTick + 1e-9) bad.push(`enemy ${e.id} went back ${-step} in a tick`);
        if (step < 0) back.set(e.id, (back.get(e.id) ?? 0) - step);
      }
      // its own lane offset (sideways, set at spawn) never changes: it stays on the lane
      if (!side.has(e.id)) side.set(e.id, e.x - 4.5);
      if (Math.abs(e.x - 4.5 - side.get(e.id)!) > 1e-6 || Math.abs(e.y - (e.d - 0.5)) > 1e-6) bad.push(`enemy ${e.id} off the lane at ${e.x}, ${e.y}`);
      last.set(e.id, e.d);
    }
  }
  return { back, bad };
}

describe('coverage', () => {
  test('every gravity mechanic has an ability and every gravity stat is read', () => {
    const src = readFileSync(join(import.meta.dir, '../src/rpg/sim/elements/gravity.ts'), 'utf8');
    expect(elementCoverage(DEF, GRAVITY, src)).toEqual({ missing: [], unknown: [], unread: [] });
  });
  test('gravity is no stub and can be chosen', () => {
    expect(DEF.stub).toBeUndefined();
    const { t, f } = elementBench({ element: 'gravity' });
    expect(f.tower(t.id)!.elementMechanics).toEqual(['gravity.pressure']);
  });
});

describe('Pressure (the root)', () => {
  test('Pressure slows by its fill x gravity.slow, under the slow cap', () => {
    const { f, t } = elementBench({ element: 'gravity' });
    hold(f, t);
    const e = foe(f, 7);
    give(f, t, e, 50);
    skip(f, 20);
    expect(e.status & ST_SLOWED).toBe(ST_SLOWED);
    expect(slowOf(e)).toBeCloseTo(0.5 * base('gravity.slow') / 100, 6);
    give(f, t, e, 100);
    skip(f, 20);
    expect(meterOf(e, 'gravity')).toBe(base('gravity.max'));
    expect(slowOf(e)).toBeCloseTo(base('gravity.slow') / 100, 6);
    expect(slowOf(e)).toBeLessThanOrEqual(CAPS.slow);
  });

  test('Gravitational Resistance strengthens the slow; Force and Pressure raise the build-up, Pressure the most; Persistent Well its time', () => {
    const { f, t } = elementBench({ element: 'gravity', nodes: [['e:gravity/gravitational-resistance', 3], ['e:gravity/gravitational-force', 3], ['e:gravity/gravitational-pressure', 3], ['e:gravity/reverse-pull', 1], ['e:gravity/displacement-strength', 1], ['e:gravity/persistent-well', 3]] });
    expect(S(f, t, 'gravity.slow')).toBe(base('gravity.slow') + modOf('e:gravity/gravitational-resistance', 'gravity.slow'));
    expect(S(f, t, 'gravity.buildup')).toBeCloseTo(base('gravity.buildup') * (1 + (modOf('e:gravity/gravitational-force', 'gravity.buildup', 'pct') + modOf('e:gravity/gravitational-pressure', 'gravity.buildup', 'pct')) / 100), 6);
    expect(S(f, t, 'gravity.max')).toBe(base('gravity.max') + modOf('e:gravity/gravitational-pressure', 'gravity.max'));
    expect(S(f, t, 'gravity.seconds')).toBe(base('gravity.seconds') + modOf('e:gravity/persistent-well', 'gravity.seconds'));
    hold(f, t);
    const e = foe(f, 7);
    give(f, t, e, 1000);
    skip(f, 20);
    expect(slowOf(e)).toBeCloseTo(S(f, t, 'gravity.slow') / 100, 6);
  });

  test('Gravity works on every weapon: Gatling, Cannon, Railgun and Beam all build Pressure and slow', () => {
    for (const w of ['gunner', 'cannon', 'railgun', 'beam'] as const) {
      const { f } = elementBench({ weapon: w, element: 'gravity' });
      const e = foe(f, 7);
      skip(f, 240);
      expect([w, meterOf(e, 'gravity') > 0, (e.status & ST_SLOWED) !== 0]).toEqual([w, true, true]);
    }
  });

  test('bosses take less Pressure and are slowed less (the boss rule)', () => {
    const { f, t } = elementBench({ element: 'gravity' });
    hold(f, t);
    const boss = foe(f, 7, { kind: 'boss' });
    give(f, t, boss, 100);
    expect(meterOf(boss, 'gravity')).toBeCloseTo(100 * LIM.resist.boss, 6);
    skip(f, 20);
    expect(slowOf(boss)).toBeCloseTo(LIM.resist.boss * base('gravity.slow') / 100 * STATUS_RULE.boss.slow, 6);
  });

  test('the effect stops: Pressure fades after gravity.seconds and the enemy walks at full speed again', () => {
    const { f, t } = elementBench({ element: 'gravity' });
    hold(f, t);
    const e = foe(f, 1, { speed: 1 });
    give(f, t, e, 100);
    skip(f, 30);
    expect(e.status & ST_SLOWED).toBe(ST_SLOWED);
    skip(f, Math.ceil(base('gravity.seconds') * 60) + 30);
    expect(meterOf(e, 'gravity')).toBe(0);
    const d = e.d;
    skip(f, 60);
    expect(e.d - d).toBeCloseTo(1, 6);
  });
});

describe('Attraction', () => {
  test('Attraction Wave: enemies ahead within the radius are pulled back towards the struck enemy, never past it; those behind are slowed', () => {
    const { f, t } = elementBench({ element: 'gravity', nodes: ATTRACTION });
    hold(f, t);
    const anchor = foe(f, 5), a = foe(f, 5.6), b = foe(f, 6.2), far = foe(f, 7.5), behind = foe(f, 4.3);
    give(f, t, anchor, base('gravity.waveAt'));
    act(f, t, 'gravity.wave', anchor);
    const { bad } = track(f, 60);
    expect(bad).toEqual([]);
    const pull = units(base('gravity.wavePull'));
    expect(a.d).toBeCloseTo(5, 6);                          // stopped at the anchor, not past it
    expect(b.d).toBeCloseTo(6.2 - pull, 6);
    expect(far.d).toBe(7.5);                                // out of reach
    expect(behind.d).toBe(4.3);                             // behind: slowed, never moved
    expect(slowOf(behind)).toBeCloseTo(LIM.pull.behindSlow, 6);
  });

  test('Attraction Wave: only at gravity.waveAt Pressure, and once per enemy per gravity.waveGuard (also for two towers)', () => {
    const { f, t } = elementBench({ element: 'gravity', nodes: ATTRACTION });
    const B = addTower(f, { tile: [3, 6], element: 'gravity', nodes: ATTRACTION });
    hold(f, t); hold(f, B);
    const anchor = foe(f, 5);
    foe(f, 6);
    const c = coreOf(f).counts;
    give(f, t, anchor, base('gravity.waveAt') - 1);
    act(f, t, 'gravity.wave', anchor);
    expect(c.pulls).toBe(0);
    give(f, t, anchor, 1);
    act(f, t, 'gravity.wave', anchor);
    act(f, B, 'gravity.wave', anchor);                      // the second tower: the enemy's guard holds
    act(f, t, 'gravity.wave', anchor);
    expect(c.pulls).toBe(1);
    skip(f, Math.ceil(base('gravity.waveGuard') * 60) + 1);
    act(f, B, 'gravity.wave', anchor);
    expect(c.pulls).toBe(2);
  });

  test('Attraction Radius widens the wave; Sustained Attraction pulls further', () => {
    const run = (nodes: [NodeId, number][]) => {
      const { f, t } = elementBench({ element: 'gravity', nodes });
      hold(f, t);
      const anchor = foe(f, 3), wide = foe(f, 3 + units(base('gravity.pullRadius')) + 0.6), close = foe(f, 3 + units(base('gravity.pullRadius')) - 0.2);
      give(f, t, anchor, 100);
      act(f, t, 'gravity.wave', anchor);
      skip(f, 90);
      return { wide: wide.d, close: close.d, f, t };
    };
    const plain = run(ATTRACTION);
    const r0 = 3 + units(base('gravity.pullRadius'));
    expect(plain.wide).toBeCloseTo(r0 + 0.6, 9);
    expect(plain.close).toBeCloseTo(r0 - 0.2 - units(base('gravity.wavePull')), 6);
    const wide = run([...ATTRACTION, ['e:gravity/attraction-radius', 3]]);
    expect(wide.wide).toBeLessThan(r0 + 0.6 - 0.1);
    const strong = run([...ATTRACTION, ['e:gravity/attraction-radius', 1], ['e:gravity/sustained-attraction', 3]]);
    expect(S(strong.f, strong.t, 'gravity.wavePull')).toBe(base('gravity.wavePull') + modOf('e:gravity/sustained-attraction', 'gravity.wavePull'));
    expect(strong.close).toBeCloseTo(Math.max(3, r0 - 0.2 - units(S(strong.f, strong.t, 'gravity.wavePull'))), 6);
    expect(strong.close).toBeLessThan(plain.close - 0.1);
  });

  test('real hits set off Attraction Waves; a stream of enemies is pulled together within every movement rule', () => {
    const { f, t } = elementBench({ element: 'gravity', nodes: SINGULARITY });
    void t;
    const { back, bad } = track(f, 900, (k) => { if (k % 15 === 0 && k < 600) foe(f, 0.1, { speed: 0.8 }); });
    expect(bad).toEqual([]);
    for (const [, m] of back) expect(m).toBeLessThanOrEqual(LIM.pull.budget.normal + 1e-6);
    expect(coreOf(f).counts.pulls).toBeGreaterThan(0);
    expect(coreOf(f).counts.zones).toBeGreaterThan(0);
    expect([...back.values()].some((m) => m > 0.1)).toBe(true);
  });

  test('Singularity: a wave leaves a field that pulls enemies walking past its centre back to it, then ends', () => {
    const { f, t } = elementBench({ element: 'gravity', nodes: SINGULARITY });
    hold(f, t);
    const anchor = foe(f, 4);
    const walker = foe(f, 3.5, { speed: 0.8 });
    give(f, t, anchor, 100);
    act(f, t, 'gravity.singularity', anchor);
    act(f, t, 'gravity.singularity', anchor);               // covered: no second field
    const zs = f.elementZones!;
    expect(zs.length).toBe(1);
    expect(zs[0].mechanic).toBe('gravity.singularity');
    expect(zs[0].pulls).toBe(true);
    expect(zs[0].r).toBeCloseTo(Math.min(LIM.zones.maxR, units(S(f, t, 'gravity.pullRadius'))), 9);
    expect(zs[0].until - zs[0].born).toBeCloseTo(S(f, t, 'gravity.fieldTime'), 9);
    const { bad } = track(f, 60);
    expect(bad).toEqual([]);
    expect(walker.status & ST_PULLED).toBe(ST_PULLED);
    expect(walker.d).toBeLessThan(3.5 + 0.8 - 0.05);       // held back (it carries no Pressure: not slowed)
    skip(f, Math.ceil(S(f, t, 'gravity.fieldTime') * 60));
    expect(f.elementZones!.length).toBe(0);
    const d = walker.d;
    skip(f, 60);
    expect(walker.d - d).toBeGreaterThan(0.8 * (1 - base('gravity.slow') / 100) - 1e-6);   // it walks on
  });
});

repeat('Singularity holds a stream: an enemy walking past the centre is pulled back to it again and again, within its budget', () => {
  const { f, t } = elementBench({ element: 'gravity', nodes: SINGULARITY });
  hold(f, t);
  const anchor = foe(f, 4);
  const walker = foe(f, 3.5, { speed: 0.8 });
  give(f, t, anchor, 100);
  act(f, t, 'gravity.singularity', anchor);
  const { back, bad } = track(f, 150);
  expect(bad).toEqual([]);
  // 2.5 s of walking would take it 2 tiles on; the field keeps it near its centre
  expect(walker.d).toBeLessThan(4 + 0.4);
  expect(back.get(walker.id)!).toBeLessThanOrEqual(LIM.pull.budget.normal + 1e-6);
});

describe('Compression', () => {
  test('Compaction: an enemy with Pressure gains compactPressure a second per close neighbour, at most compactNeighbours of them', () => {
    const { f, t } = elementBench({ element: 'gravity', nodes: COMPACTION });
    hold(f, t);
    const e = foe(f, 5);
    for (const d of [5.3, 5.6, 4.7, 4.4]) foe(f, d);        // four close neighbours: three count
    const alone = foe(f, 9);
    give(f, t, e, 10); give(f, t, alone, 10);
    skip(f, 60);
    const want = base('gravity.compactPressure') * Math.min(4, base('gravity.compactNeighbours'));
    expect(near(meterOf(e, 'gravity') - 10, want, 0.3)).toBe(true);
    expect(meterOf(alone, 'gravity')).toBe(10);
    const g = elementBench({ element: 'gravity', nodes: [['e:gravity/gravitational-pressure', 1], ['e:gravity/compaction', 3]] });
    expect(S(g.f, g.t, 'gravity.compactPressure')).toBe(base('gravity.compactPressure') + modOf('e:gravity/compaction', 'gravity.compactPressure'));
  });

  test('Critical Density: at implodeAt the enemy implodes, losing implodeCost of its Pressure and hurting those around it; a guard', () => {
    const { f, t } = elementBench({ element: 'gravity', nodes: DENSITY });
    hold(f, t);
    const e = foe(f, 5), n = foe(f, 6.15), far = foe(f, 8);  // n: inside the implosion, outside Compaction's reach
    const at = S(f, t, 'gravity.implodeAt');
    give(f, t, e, at);
    const h = [n.hp, far.hp];
    skip(f, 1);
    expect(meterOf(e, 'gravity')).toBeCloseTo(at * (1 - base('gravity.implodeCost') / 100), 6);
    const hit = S(f, t, 'dps') * base('gravity.implodeDamage') / 100;
    expect(h[0] - n.hp).toBeCloseTo(hit, 3);
    expect(h[1] - far.hp).toBe(0);
    expect(f.tower(t.id)!.dealtBy!['gravity.implode']).toBeGreaterThan(0);
    give(f, t, e, at);
    skip(f, 1);
    expect(coreOf(f).counts.explosions).toBe(1);            // within its guard
    skip(f, Math.ceil(base('gravity.implodeGuard') * 60));
    give(f, t, e, at);
    skip(f, 1);
    expect(coreOf(f).counts.explosions).toBe(2);
  });

  test('Implosion Expansion raises damage and radius; Gravitational Collapse uses all the Pressure, scales with it and pulls enemies in', () => {
    const { f, t } = elementBench({ element: 'gravity', nodes: COLLAPSE });
    hold(f, t);
    expect(S(f, t, 'gravity.implodeDamage')).toBe(base('gravity.implodeDamage') + modOf('e:gravity/implosion-expansion', 'gravity.implodeDamage'));
    expect(S(f, t, 'gravity.implodeRadius')).toBe(base('gravity.implodeRadius') + modOf('e:gravity/implosion-expansion', 'gravity.implodeRadius'));
    const e = foe(f, 4), ahead = foe(f, 5.2);
    const max = S(f, t, 'gravity.max');
    give(f, t, e, max);
    const h = ahead.hp;
    skip(f, 1);
    expect(meterOf(e, 'gravity')).toBe(0);
    const dmg = S(f, t, 'dps') * S(f, t, 'gravity.implodeDamage') / 100 * S(f, t, 'gravity.collapseBonus') * max / S(f, t, 'gravity.implodeAt');
    expect(h - ahead.hp).toBeCloseTo(dmg, 3);
    skip(f, 60);
    expect(ahead.d).toBeCloseTo(Math.max(4, 5.2 - units(S(f, t, 'gravity.collapsePull'))), 6);
    // without the keystone the implosion moves nobody
    const g = elementBench({ element: 'gravity', nodes: DENSITY });
    hold(g.f, g.t);
    const e2 = foe(g.f, 4), a2 = foe(g.f, 5.2);
    give(g.f, g.t, e2, 100);
    skip(g.f, 60);
    void e2;
    expect(a2.d).toBe(5.2);
  });

  test('two Gravity towers on one enemy: the implosion runs once, for the tower that has Critical Density', () => {
    const { f, t } = elementBench({ element: 'gravity' });                       // A: plain Pressure
    const B = addTower(f, { tile: [3, 6], element: 'gravity', nodes: DENSITY });  // B: Critical Density
    hold(f, t); hold(f, B);
    const e = foe(f, 7), n = foe(f, 8.1);
    void n;
    give(f, t, e, 60);
    give(f, B, e, 40);
    expect(contributionsOf(e, 'gravity').map((c) => c.tower).sort()).toEqual([t.id, B.id].sort());
    skip(f, 1);
    expect(coreOf(f).counts.explosions).toBe(1);
    expect(f.tower(B.id)!.dealtBy!['gravity.implode']).toBeGreaterThan(0);
    expect(f.tower(t.id)!.dealtBy?.['gravity.implode'] ?? 0).toBe(0);
  });
});

describe('Displacement', () => {
  test('Reverse Pull: a hit at pushAt Pressure pulls the enemy back along the lane by pushBack; a guard; bosses and champions resist', () => {
    const { f, t } = elementBench({ element: 'gravity', nodes: REVERSE });
    hold(f, t);
    const e = foe(f, 6), low = foe(f, 8), boss = foe(f, 6, { kind: 'boss', off: 0.1 }), champ = foe(f, 7, { kind: 'champion', off: -0.1 });
    for (const x of [e, boss, champ]) give(f, t, x, 1000);
    give(f, t, low, base('gravity.pushAt') - 1);
    for (const x of [e, low, boss, champ]) act(f, t, 'gravity.reverse', x);
    act(f, t, 'gravity.reverse', e);                        // guard: no second pull now
    const { bad } = track(f, 90);
    expect(bad).toEqual([]);
    const back = units(base('gravity.pushBack'));
    expect(e.d).toBeCloseTo(6 - back, 6);
    expect(low.d).toBe(8);
    expect(boss.d).toBeCloseTo(6 - back * LIM.pull.resist.boss, 6);
    expect(champ.d).toBeCloseTo(7 - back * LIM.pull.resist.champion, 6);
    const g = elementBench({ element: 'gravity', nodes: [...REVERSE, ['e:gravity/displacement-strength', 3]] });
    expect(S(g.f, g.t, 'gravity.pushBack')).toBe(base('gravity.pushBack') + modOf('e:gravity/displacement-strength', 'gravity.pushBack'));
  });

  repeat('Reverse Pull again and again never moves an enemy more than its life budget: nothing is held for good', () => {
    const { f, t } = elementBench({ element: 'gravity', nodes: [...REVERSE, ['e:gravity/displacement-strength', 3]] });
    hold(f, t);
    const e = foe(f, 9), boss = foe(f, 9, { kind: 'boss', off: 0.1 });
    for (let i = 0; i < 20; i++) {
      for (const x of [e, boss]) { give(f, t, x, 1000); act(f, t, 'gravity.reverse', x); }
      skip(f, Math.ceil(base('gravity.pushGuard') * 60) + 1);
    }
    expect(9 - e.d).toBeCloseTo(LIM.pull.budget.normal, 6);
    expect(9 - boss.d).toBeLessThanOrEqual(LIM.pull.budget.boss + 1e-9);
  });

  test('Temporal Well: a well that slows hard (under the cap and the boss rule) and pulls back, then ends', () => {
    const { f, t } = elementBench({ element: 'gravity', nodes: WELL });
    hold(f, t);
    const e = foe(f, 4);
    give(f, t, e, 1000);
    act(f, t, 'gravity.well', e);
    act(f, t, 'gravity.well', e);                           // covered: one well
    const zs = f.elementZones!;
    expect(zs.length).toBe(1);
    expect(zs[0].mechanic).toBe('gravity.well');
    expect(zs[0].until - zs[0].born).toBeCloseTo(base('gravity.wellTime') + modOf('e:gravity/persistent-well', 'gravity.wellTime'), 9);
    const walker = foe(f, 3.2, { speed: 0.8 }), boss = foe(f, 3.4, { kind: 'boss', speed: 0.8, off: 0.1 });
    skip(f, 40);
    expect(slowOf(walker)).toBeCloseTo(Math.min(CAPS.slow, base('gravity.wellSlow') / 100), 6);
    expect(slowOf(boss)).toBeCloseTo(Math.min(CAPS.slow, base('gravity.wellSlow') / 100) * STATUS_RULE.boss.slow, 6);
    skip(f, Math.ceil(S(f, t, 'gravity.wellTime') * 60));
    expect(f.elementZones!.length).toBe(0);
    skip(f, 30);
    const d = walker.d;
    skip(f, 60);
    expect(walker.d - d).toBeCloseTo(0.8, 6);              // the well is gone: it walks at full speed
  });
});

describe('the movement rules on a full lane', () => {
  test('a lane lined with Gravity towers (both pulling keystones) still lets every enemy through, within every rule', () => {
    const { f, t } = elementBench({ element: 'gravity', nodes: TWO_KEYSTONES, tile: [5, 2] });
    void t;
    for (const tile of [[3, 4], [5, 6], [3, 8], [5, 9]] as [number, number][]) addTower(f, { tile, element: 'gravity', nodes: TWO_KEYSTONES });
    const n = 12;
    const { back, bad } = track(f, 60 * 75, (k) => { if (k % 30 === 0 && k < 30 * n) foe(f, 0.1, { speed: 0.8 }); });
    expect(bad).toEqual([]);
    expect(f.stats.leaked).toBe(n);                         // every enemy reached the end of the lane
    for (const [, m] of back) expect(m).toBeLessThanOrEqual(LIM.pull.budget.normal + 1e-6);
    expect(coreOf(f).counts.pulls).toBeGreaterThan(0);
  });
});
