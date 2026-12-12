// The Revenant (src/rpg/data/enemies/revenant.ts): it repairs 8% of its own health a second, never above full, under
// the one cap on all repair an enemy receives (10% of its health a second, a Medic's healing included); Radiation's
// cut reaches its repair; burning does not stop it. Tests prove rules, not strength: every number is read from the data
// and rules.ts.
import { describe, expect, test } from 'bun:test';
import { ENEMIES } from '../src/rpg/data/enemies';
import { ST_REPAIRING } from '../src/rpg/sim/contract';
import { REPAIR_CAP } from '../src/rpg/sim/rules';
import { compose } from '../src/rpg/sim/enemies/core/compose';
import { enemy, enemyBench, run, strike } from '../src/rpg/sim/enemies/core/testkit';
import type { EnemyRuntime } from '../src/rpg/sim/enemies/core/runtime';
import { campaignWave } from '../src/rpg/sim/waves/index';
import { coreOf, elementBench, probe } from '../src/rpg/sim/elements/core/testkit';
import type { CoreEnemy } from '../src/rpg/sim/elements/core/engine';
import type { EnemyView, FightTest, TowerView } from '../src/rpg/sim';

const DEF = ENEMIES.revenant;
const RATE = DEF.repair;            // 0.08 of its health a second
const close = (a: number, b: number, rel = 1e-6) => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(b)));
const rtOf = (f: FightTest) => (f as unknown as { enemyRuntime: EnemyRuntime }).enemyRuntime;
const hold = (f: FightTest, t: TowerView) => { (f.tower(t.id) as unknown as { pausedUntil: number }).pausedUntil = 1e9; };

describe('Revenant: data', () => {
  test('the written numbers: twice a Grunt\'s health, 80% of its speed, 8% repair a second, no armour, no shield', () => {
    expect(DEF.stub).toBeFalsy();
    expect(DEF.family).toBe('energy');
    expect(DEF.hp).toBe(2);
    expect(DEF.speed).toBe(0.8);
    expect(DEF.repair).toBe(0.08);
    expect(DEF.armour).toBe(0);
    expect(DEF.shield).toBe(0);
    expect(DEF.word).toBe('REPAIR');
    expect(DEF.repair).toBeLessThanOrEqual(REPAIR_CAP);
    const c = compose(DEF, 'normal', 0);
    expect(c.repair).toBe(0.08);
    expect(c.speed).toBe(0.8);
  });
  test('player-facing: a name, a line and a one-line rule with its number, plain text', () => {
    expect(DEF.name).toBe('Revenant');
    expect(DEF.plural).toBe('Revenants');
    for (const s of [DEF.line, DEF.rule]) {
      expect(s.length).toBeGreaterThan(10);
      expect(s).not.toMatch(/[—–]/);
    }
    expect(DEF.rule).toContain('8%');
    expect(DEF.rule).toContain('never above full');
  });
  test('a spawned Revenant has twice the health of a Grunt of its wave', () => {
    const { f } = enemyBench();
    const r = enemy(f, 'revenant', 7, { wave: 30 });
    const g = enemy(f, 'grunt', 6, { wave: 30 });
    close(r.maxHp, 2 * g.maxHp);
    close(r.maxHp, 2 * campaignWave(30).gruntHp, 1e-3);
  });
});

describe('Revenant: repair', () => {
  test('repairs 8% of its health a second, a quarter of it 4 times a second', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'revenant', 7, { hp: 1000 });
    strike(f, e, 600);
    expect(e.hp).toBe(400);
    run(f, 2);
    // 2 s of 8%: 160, in quarter-second steps of 20 (the first step may fall either side of the window's edge)
    expect(e.hp - 400).toBeGreaterThanOrEqual(1000 * RATE * 2 - 1000 * RATE * 0.25 - 1e-6);
    expect(e.hp - 400).toBeLessThanOrEqual(1000 * RATE * 2 + 1e-6);
    expect((e.hp - 400) % (1000 * RATE * 0.25)).toBeCloseTo(0, 6);
  });
  test('never above full: a hurt Revenant climbs back to exactly its maximum and stays there', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'revenant', 7, { hp: 1000 });
    strike(f, e, 333);
    run(f, 10);
    expect(e.hp).toBe(1000);
    run(f, 3);
    expect(e.hp).toBe(1000);
  });
  test('a full Revenant does not repair (no event, no repairing mark)', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'revenant', 7, { hp: 1000 });
    const before = rtOf(f).counts.repaired;
    run(f, 2);
    expect(rtOf(f).counts.repaired).toBe(before);
    expect(e.status & ST_REPAIRING).toBe(0);
    expect(e.repair).toBe(0);
  });
  test('its own repair emits no heal event (that event is a healer\'s beam), but it shows as repairing', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'revenant', 7, { hp: 1000 });
    strike(f, e, 500);
    const evs = run(f, 1);
    expect(evs.filter((v) => v.type === 'heal' && v.enemy === e.id).length).toBe(0);
    expect(e.status & ST_REPAIRING).toBeTruthy();
    expect(e.repair).toBeGreaterThan(0);
    expect(e.repair).toBeLessThanOrEqual(REPAIR_CAP);
  });
  test('the one cap: its own repair and three Medics together give at most 10% of its health a second', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'revenant', 7, { hp: 1000 });
    for (let k = 0; k < 3; k++) enemy(f, 'medic', 7.2 + k * 0.1, { hp: 1e9 });
    strike(f, e, 900);
    run(f, 0.05);
    const h0 = e.hp;
    run(f, 3);
    const gain = e.hp - h0;
    // the cap's bucket holds one second's worth, so a window of 3 s may see at most 3 s + 1 s of a full bucket
    expect(gain).toBeLessThanOrEqual(REPAIR_CAP * 1000 * 3 + REPAIR_CAP * 1000 + 1e-6);
    // after the bucket is spent, the rate is the cap exactly, not 8% + 3 x 10%
    const h1 = e.hp;
    run(f, 2);
    expect(e.hp - h1).toBeLessThanOrEqual(REPAIR_CAP * 1000 * 2 + 1e-6);
    expect(e.hp - h1).toBeGreaterThan(RATE * 1000 * 2);        // the Medics do add above its own 8% ...
    expect(e.repair).toBeLessThanOrEqual(REPAIR_CAP);           // ... and the view never says more than the cap
  });
  test('no immunity: damage above the cap always wins (12% of its health a second kills it in under 50 s)', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'revenant', 7, { hp: 1000 });
    let t = 0;
    while (e.alive && t < 60) { strike(f, e, 120 / 4); run(f, 0.25); t += 0.25; }
    expect(e.alive).toBe(false);
    expect(t).toBeLessThan(50);
  });
  test('stunned or not, it keeps repairing (the repair is a number of the core, not a paused ability)', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'revenant', 7, { hp: 1000 });
    (e as unknown as { stunUntil: number }).stunUntil = 1e9;
    strike(f, e, 500);
    run(f, 1);
    expect(e.hp).toBeGreaterThan(500);
  });
});

describe('Revenant: elements', () => {
  /** A Revenant on an element bench (the element's tower held: it never fires on its own). */
  function bench(element: 'radiation' | 'fire', hp = 1000) {
    const b = elementBench({ element, weapon: 'gunner' });
    hold(b.f, b.t);
    const e = b.f.spawn('revenant', { d: 7, hp, speed: 0 }) as EnemyView;
    return { ...b, e };
  }
  const healMul = (f: FightTest, e: EnemyView) => coreOf(f).healMul(e as unknown as CoreEnemy);
  const regenMul = (f: FightTest, e: EnemyView) => coreOf(f).regenMul(e as unknown as CoreEnemy);
  /** Health it repairs over `seconds`, and what the uncut 8% would give with the element's cut at each step. */
  function measure(f: FightTest, e: EnemyView, seconds: number) {
    let gain = 0, expected = 0, cut = 0, n = 0;
    for (let k = 0; k < Math.round(seconds * 60); k++) {
      const h = e.hp;
      const mul = healMul(f, e);
      f.step(); f.drainEvents();
      if (e.hp > h) { gain += e.hp - h; expected += RATE * e.maxHp * 0.25 * mul; }
      cut += 1 - mul; n++;
    }
    return { gain, expected, cut: cut / n };
  }

  test('Radiation\'s cut reaches its repair: it repairs less, in proportion to the cut', () => {
    const { f, t, e } = bench('radiation');
    strike(f, e, 700);
    const plain = measure(f, e, 1);
    close(plain.gain, RATE * 1000, 0.26);
    expect(plain.cut).toBe(0);
    probe(f, t, (ctx) => ctx.apply(e, 80));
    run(f, 0.25);
    const h = e.hp;
    const cut = measure(f, e, 2);
    expect(cut.cut).toBeGreaterThan(0);
    expect(cut.gain).toBeGreaterThan(0);
    close(cut.gain, cut.expected, 1e-6);                     // each quarter-second step is 8% / 4 x (1 - the cut)
    expect(cut.gain / 2).toBeLessThan(plain.gain);
    expect(e.hp - h).toBeCloseTo(cut.gain, 6);
    // Radiation cuts healing and regeneration alike, so whichever of the two the core reads the Revenant feels it
    expect(regenMul(f, e)).toBeCloseTo(healMul(f, e), 9);
  });
  test('burning does not stop it: under Fire it keeps repairing at 8%', () => {
    const HP = 1e7;   // so that the burn cannot kill it inside the window
    const { f, t, e } = bench('fire', HP);
    strike(f, e, HP * 0.7);
    probe(f, t, (ctx) => ctx.apply(e, 80));
    const rt = rtOf(f);
    run(f, 0.1);
    const r0 = rt.counts.repaired, h0 = e.hp;
    expect(healMul(f, e)).toBe(1);
    run(f, 2);
    expect(e.alive).toBe(true);
    expect(e.hp).toBeLessThan(h0 + (rt.counts.repaired - r0) - 1);   // the fire did burn it ...
    // ... and it repaired its 8% a second all the same (2 s, in quarter-second steps)
    expect(rt.counts.repaired - r0).toBeGreaterThanOrEqual(RATE * HP * 1.75 - 1e-3);
    expect(rt.counts.repaired - r0).toBeLessThanOrEqual(RATE * HP * 2 + 1e-3);
  });
});

describe('Revenant: in the campaign', () => {
  test('it comes in the waves (Energy Assault) with its own data', () => {
    let seen = 0;
    for (let w = 20; w <= 40; w++) for (const l of campaignWave(w).preview.lines) if (l.id === 'revenant') seen += l.count;
    expect(seen).toBeGreaterThan(0);
  });
});
