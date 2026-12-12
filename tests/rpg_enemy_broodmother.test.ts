// The Broodmother and her Hatchlings (ENEMIES_BUILD.md; the owner's specification, sections 3.4 and 8). Tests prove
// rules, not strength: the numbers are read from the data, she lays 2 every 4 s and never more than 12, she stops the
// moment she dies, the ten spawning rules hold with real towers and elements, the alive limit is kept, rewards cannot
// be farmed. Owner: the owner of Carrier and Broodmother.
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { EnemyView, FightEvent, FightTest } from '../src/rpg/sim/contract';
import { ENEMIES } from '../src/rpg/data/enemies';
import { ARMOUR, defineEnemy } from '../src/rpg/data/enemies/kit';
import { BROOD } from '../src/rpg/data/enemies/broodmother';
import { ARCHETYPES, OFFSPRING as WAVE_OFFSPRING } from '../src/rpg/data/waves';
import { createTestFight } from '../src/rpg/sim/fight';
import { ALL_MECHANICS } from '../src/rpg/sim/mechanics';
import { addTower, elementBench } from '../src/rpg/sim/elements/core/testkit';
import { compose, modMask } from '../src/rpg/sim/enemies/core/compose';
import { scoreFor } from '../src/rpg/sim/enemies/core/targeting';
import { alive, enemy, enemyBench, ofType, run, strike, tower } from '../src/rpg/sim/enemies/core/testkit';
import { GRUNT_SPEED, OFFSPRING, speedScale } from '../src/rpg/sim/rules';
import { campaignWave } from '../src/rpg/sim/waves/index';
import { offspringThreat, unitThreat } from '../src/rpg/sim/waves/generate';

const BM = ENEMIES.broodmother, HATCH = ENEMIES.hatchling;
const LAY = BM.abilities.find((a) => a.id === 'lay')!;
const TICK = 1 / 60;
const close = (a: number | undefined, b: number | undefined, rel = 1e-6) => expect(Math.abs((a ?? NaN) - (b ?? NaN))).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(b ?? NaN)));
const raw = (e: EnemyView) => e as unknown as { xpWorth: number; vNow: number; gold: number; immuneUntil: number };
const gruntHp = (f: FightTest) => { const g = enemy(f, 'grunt', 1); const hp = g.maxHp; strike(f, g, 1e12); run(f, TICK); return hp; };
const laidBy = (evs: readonly FightEvent[], mother: number) => evs.filter((e) => e.type === 'offspring' && e.amount === mother);
/** Steps until `m` has laid (an offspring event of hers); returns the events of that tick. */
function untilLaid(f: FightTest, m: EnemyView, maxSeconds = 10): FightEvent[] {
  for (let k = 0; k < maxSeconds * 60; k++) {
    const evs = run(f, TICK);
    if (laidBy(evs, m.id).length) return evs;
  }
  throw new Error('she never laid');
}
const BEND: [number, number][] = [[4, -1], [4, 5], [9, 5]];

describe('Broodmother: data', () => {
  test('the written numbers, names and texts', () => {
    expect(BM.family).toBe('spawner');
    expect(BM.stub).toBeUndefined();
    expect(BM.hp).toBe(4);
    expect(BM.speed).toBe(0.5);
    expect(BM.armour).toBe(ARMOUR.low);
    expect(BM.shield).toBe(0);
    expect(BM.repair).toBe(0);
    expect(LAY).toMatchObject({ of: 'hatchling', every: 4, count: 2, max: 12, hp: 0.1 });
    expect(BROOD).toEqual({ every: 4, count: 2, max: 12 });
    expect(LAY.half).toBeUndefined();                       // no faster laying when hurt: that is the Hive's
    expect(HATCH.family).toBe('offspring');
    expect(HATCH.stub).toBeUndefined();
    expect(HATCH.hp).toBe(0.1);
    expect(HATCH.speed).toBe(0.8);
    expect(HATCH.abilities.length).toBe(0);
    expect(HATCH.threat).toBe(0);
    expect(HATCH.gold).toBe(0);
    expect(HATCH.line + HATCH.rule).not.toMatch(/Broodmother|mother/i);   // the Hive lays them too
    for (const d of [BM, HATCH]) {
      for (const s of [d.name, d.plural, d.line, d.rule]) { expect(s.length).toBeGreaterThan(0); expect(s).not.toMatch(/—/); }
    }
    expect([BM.name, BM.plural, HATCH.name, HATCH.plural]).toEqual(['Broodmother', 'Broodmothers', 'Hatchling', 'Hatchlings']);
    const over = JSON.parse(readFileSync(join(import.meta.dir, '../concept/docs/next/data/plan-overrides.json'), 'utf8'));
    expect(BM.rule).toBe(over.archetypes.broodmother.special);
  });
  test('WAVES counts the same Broodmother: health, speed, 2 every 4 s, 12 at most, Hatchlings of the same health and speed', () => {
    const a = ARCHETYPES.broodmother;
    expect(a.hp).toBe(BM.hp);
    expect(a.speed).toBe(BM.speed);
    expect(a.threat).toBe(BM.threat);
    expect(a.offspring).toMatchObject({ id: 'hatchling', max: LAY.max, when: 'laid', every: LAY.every, per: LAY.count });
    expect(WAVE_OFFSPRING.hatchling.hp).toBe(HATCH.hp);
    expect(WAVE_OFFSPRING.hatchling.speed).toBe(HATCH.speed);
  });
  test('in a fight: four Grunts of health, half their speed, every hit loses 1 reference hit', () => {
    const { f } = enemyBench();
    const g = gruntHp(f);
    const m = f.spawn('broodmother', { d: 3 });
    close(m.maxHp, 4 * g);
    close(m.speed, 0.5 * GRUNT_SPEED * speedScale(1));
    expect(m.armourHits).toBe(1);
    expect(m.offspringLeft).toBe(12);
    const unit = m.armor;
    close(strike(f, m, 10 * unit).dealt, 9 * unit);
    close(strike(f, m, unit).dealt, unit / 4);
  });
});

describe('Broodmother: laying', () => {
  test('2 Hatchlings every 4 s behind her, 12 in all, then never again; offspringLeft counts down 12, 10, ... 0', () => {
    const { f } = enemyBench();
    const m = enemy(f, 'broodmother', 8, { hp: 1e12 });
    const times: number[] = [];
    let first: number[] = [];
    const lefts: number[] = [];
    let n = 0;
    for (let k = 0; k < 60 * 60; k++) {
      const evs = run(f, TICK);
      const mine = laidBy(evs, m.id);
      if (!mine.length) continue;
      expect(mine.length).toBe(2);
      n += mine.length;
      times.push(f.time);
      if (!first.length) first = mine.map((e) => f.enemies.find((x) => x.id === e.enemy)!.d).sort((a, b) => b - a);
      run(f, TICK);                                          // the view reads its numbers at the next tick
      lefts.push(m.offspringLeft!);
    }
    expect(n).toBe(12);
    expect(lefts).toEqual([10, 8, 6, 4, 2, 0]);
    expect(times[0]).toBeGreaterThanOrEqual(LAY.every as number / 2 - TICK);   // the first at a random phase, 2 to 4 s
    expect(times[0]).toBeLessThanOrEqual(LAY.every as number + TICK);
    for (let i = 1; i < times.length; i++) expect(Math.abs(times[i] - times[i - 1] - 4)).toBeLessThanOrEqual(TICK * 1.01);
    // behind her: at the chute (0.45 tile) and 0.12 tile behind that
    close(first[0], 8 - 0.45);
    close(first[1], 8 - 0.57);
  });

  test('killed between two layings she lays nothing more: what she did not lay is never laid', () => {
    const { f, rt } = enemyBench();
    const m = enemy(f, 'broodmother', 8, { hp: 1e12 });
    untilLaid(f, m);
    untilLaid(f, m);
    run(f, TICK);
    expect(m.offspringLeft).toBe(8);
    run(f, 1.5);                                             // between the second and the third laying
    const id = m.id;
    strike(f, m, 1e13);
    expect(m.alive).toBe(false);
    const evs = run(f, 30);
    expect(laidBy(evs, id).length).toBe(0);
    expect(rt.waiting).toBe(0);
  });

  test('killed by a real tower in the very tick she would lay, and every tick around it: never more than she laid before', () => {
    // find the tick of her second laying on an undisturbed copy, then kill her at and around it
    const probe = enemyBench({ seed: 11 });
    const pm = enemy(probe.f, 'broodmother', 8, { hp: 1e12 });
    untilLaid(probe.f, pm);
    untilLaid(probe.f, pm);
    const layTick = probe.f.tick;
    for (const dt of [-2, -1, 0, 1]) {
      const { f } = enemyBench({ seed: 11 });
      const m = enemy(f, 'broodmother', 8, { hp: 1e12 });
      const id = m.id;
      let laid = 0;
      while (f.tick < layTick + dt - 1) laid += laidBy(run(f, TICK), id).length;
      strike(f, m, 1e13);
      laid += laidBy(run(f, 20), id).length;
      expect(laid).toBe(dt >= 1 ? 4 : 2);
    }
  });

  test('a stun or freeze pauses laying; it resumes after and still stops at 12', () => {
    const { f } = enemyBench();
    const m = enemy(f, 'broodmother', 8, { hp: 1e12 });
    untilLaid(f, m);
    const t0 = f.time;
    (m as unknown as { stunUntil: number }).stunUntil = f.time + 3;
    untilLaid(f, m);
    expect(f.time - t0).toBeGreaterThanOrEqual(4 + 3 - 2 * TICK);
    run(f, 40);
    expect(m.offspringLeft).toBe(0);
  });

  test('the 12 are never exceeded with several towers and elements acting on three Broodmothers', () => {
    const { f } = elementBench({ weapon: 'arc', element: 'electricity', mechanics: ALL_MECHANICS, tile: [5, 6] });
    addTower(f, { weapon: 'gunner', element: 'frost', tile: [3, 6] });
    addTower(f, { weapon: 'cannon', element: 'fire', tile: [5, 8] });
    addTower(f, { weapon: 'beam', element: 'void', tile: [3, 8] });
    addTower(f, { weapon: 'railgun', element: 'gravity', tile: [5, 4] });
    addTower(f, { weapon: 'missile', element: 'poison', tile: [3, 4] });
    const ms = [6, 7, 8].map((d) => enemy(f, 'broodmother', d, { hp: 1e13 }));
    const laid = new Map<number, number>(ms.map((m) => [m.id, 0]));
    for (let k = 0; k < 70 * 60; k++) {
      const before = new Map(laid);
      f.step();
      for (const e of f.drainEvents()) if (e.type === 'offspring' && laid.has(e.amount)) laid.set(e.amount, laid.get(e.amount)! + 1);
      // the view's offspringLeft is refreshed as the enemies move, before the tick's laying
      for (const m of ms) if (m.alive) { expect(m.offspringLeft).toBeGreaterThanOrEqual(0); expect(before.get(m.id)! + m.offspringLeft!).toBe(12); }
    }
    for (const m of ms) expect(laid.get(m.id)).toBeLessThanOrEqual(12);
    expect([...laid.values()].some((n) => n === 12)).toBe(true);
  });
});

describe('Broodmother: the ten spawning rules (specification section 8)', () => {
  test('1 and 2: Hatchlings are never fast: 80% of a Grunt\'s speed, no modifier on them, none fast on her', () => {
    const { f } = enemyBench();
    const m = enemy(f, 'broodmother', 8, { hp: 1e12 });
    untilLaid(f, m);
    const grunt = GRUNT_SPEED * speedScale(1);
    for (let i = 0; i < 180; i++) { run(f, TICK); for (const h of alive(f, 'hatchling')) { close(h.speed, 0.8 * grunt); expect(raw(h).vNow).toBeLessThanOrEqual(grunt + 1e-9); } }
    expect(compose(HATCH, 'champion', modMask(['accelerated', 'reinforced', 'volatile'])).mods).toBe(0);
    expect(BM.noModifiers).toEqual(expect.arrayContaining(['volatile', 'accelerated']));
    expect(compose(BM, 'enhanced', modMask(['accelerated'])).speed).toBe(BM.speed);
  });

  test('3: a Hatchling starts at her walking speed and eases to its own over 1 s', () => {
    const { f } = enemyBench();
    const m = f.spawn('broodmother', { d: 1, hp: 1e12 });
    untilLaid(f, m);
    const parentV = raw(m).vNow;
    close(parentV, m.speed);
    const hs = alive(f, 'hatchling');
    expect(hs.length).toBe(2);
    for (const h of hs) close(raw(h).vNow, parentV, 0.02);
    const own = hs[0].speed!;
    let last = raw(hs[0]).vNow;
    const most = ((own - parentV) / OFFSPRING.ease) * TICK * 1.0001;
    for (let i = 0; i < 90; i++) { run(f, TICK); const v = raw(hs[0]).vNow; expect(v - last).toBeLessThanOrEqual(most); last = v; }
    close(raw(hs[0]).vNow, own);
  });

  test('4: Hatchlings appear behind her: walking, at a bend of the lane and at the very start of the lane', () => {
    // walking down the lane
    {
      const { f } = enemyBench();
      const m = f.spawn('broodmother', { d: 1, hp: 1e12 });
      for (let k = 0; k < 6; k++) {
        const evs = untilLaid(f, m);
        for (const e of laidBy(evs, m.id)) { const h = f.enemies.find((x) => x.id === e.enemy)!; expect(h.d).toBeLessThan(m.d); }
      }
    }
    // at the bend: laid just past the corner, the young sit on the lane behind her, round the corner
    for (const d of [6.1, 6.3]) {
      const f = createTestFight({ seed: 5, waypoints: BEND, mechanics: [] });
      const m = enemy(f, 'broodmother', d, { hp: 1e12 });
      untilLaid(f, m);
      for (const h of alive(f, 'hatchling')) {
        expect(h.d).toBeLessThan(d);
        expect(Math.hypot(h.x - m.x, h.y - m.y)).toBeLessThanOrEqual(d - h.d + 1e-6);
      }
    }
    // at the very start of the lane: never ahead of her
    for (const d of [0.5, 0.2, 0.05]) {
      const { f } = enemyBench();
      const m = enemy(f, 'broodmother', d, { hp: 1e12 });
      untilLaid(f, m);
      for (const h of alive(f, 'hatchling')) { expect(h.d).toBeLessThanOrEqual(d + 1e-9); expect(h.d).toBeGreaterThan(0); }
    }
  });

  test('5 and 9: no invulnerability, targetable at once: a tower hits a Hatchling right after it appears', () => {
    const { f } = enemyBench();
    const m = enemy(f, 'broodmother', 8, { hp: 1e12 });
    untilLaid(f, m);
    const hs = alive(f, 'hatchling');
    for (const h of hs) {
      expect(raw(h).immuneUntil).toBeLessThanOrEqual(f.time);
      expect(Number.isFinite(scoreFor('weak', h, { x: 5.5, y: 6.5 }))).toBe(true);
      close(strike(f, h, h.maxHp / 2).dealt, h.maxHp / 2);
    }
    const t = tower(f, 'gunner', { level: 5 });
    f.setTargeting?.(t.id, 'weak');
    const evs = run(f, 0.5);
    const ids = new Set(hs.map((h) => h.id));
    expect(evs.some((e) => e.type === 'hit' && ids.has(e.enemy))).toBe(true);
  });

  test('6: nothing spawns from a Hatchling, whoever laid it (a Broodmother or another parent such as the Hive)', () => {
    expect(() => defineEnemy({ ...HATCH, abilities: [{ id: 'lay', of: 'hatchling', every: 1, count: 2, max: 12 }] })).toThrow();
    const { f, rt } = enemyBench({ mechanics: ALL_MECHANICS });
    const m = enemy(f, 'broodmother', 8, { hp: 1e12 });
    // a stand-in for another parent: a Bulwark given a Hive-like lay
    const other = enemy(f, 'bulwark', 7, { hp: 1e12, abilities: [{ id: 'lay', of: 'hatchling', every: 1, count: 4, max: 8, hp: 0.1 }] });
    untilLaid(f, m);
    run(f, 2.5);
    const hs = alive(f, 'hatchling');
    expect(hs.some((h) => h.d > 6.5)).toBe(true);
    const refused = rt.counts.refused;
    for (const h of hs) { expect(h.offspringLeft).toBe(-1); f.giveAbilities!(h, [{ id: 'lay', of: 'hatchling', every: 0.2, count: 2, max: 12 }, { id: 'onDeath', of: 'drone', count: 10, hp: 0.1 }]); }
    expect(rt.counts.refused).toBe(refused + 2 * hs.length);
    const ids = new Set(hs.map((h) => h.id));
    const parents = new Set([m.id, other.id]);
    tower(f, 'arc', { level: 10 });
    tower(f, 'cannon', { tile: [3, 6], level: 10 });
    const evs = run(f, 10);
    for (const e of ofType(evs, 'offspring')) { expect(parents.has(e.amount)).toBe(true); expect(ids.has(e.amount)).toBe(false); }
  });

  test('7: interval, clutch and maximum are data', () => {
    const { f } = enemyBench();
    const m = enemy(f, 'broodmother', 8, { hp: 1e12, abilities: [{ ...LAY, every: 1, count: 3, max: 5 }] });
    expect(m.offspringLeft).toBe(5);
    const evs = run(f, 10);
    const sizes = laidBy(evs, m.id).length;
    expect(sizes).toBe(5);
    expect(m.offspringLeft).toBe(0);
  });

  test('8: the Hatchlings are in her threat (WAVES\' budget and its wave groups)', () => {
    const young = offspringThreat('broodmother');
    expect(young).toBeGreaterThan(0);
    close(young, LAY.max as number * HATCH.hp * Math.pow(HATCH.speed, 0.7));
    expect(unitThreat('broodmother', [], 'normal')).toBe(ARCHETYPES.broodmother.threat);
    let seen = 0;
    for (let w = 39; w <= 50; w++) {
      for (const g of campaignWave(w).groups) if (g.archetype === 'broodmother') { seen++; expect(g.offspring).toBeGreaterThanOrEqual(12); expect(g.threat).toBeGreaterThanOrEqual(young); }
    }
    expect(seen).toBeGreaterThan(0);
  });

  test('10: every laying comes with offspring events at her place; offspringLeft carries the cradles', () => {
    const { f } = enemyBench();
    const m = enemy(f, 'broodmother', 8, { hp: 1e12 });
    const evs = untilLaid(f, m);
    const off = laidBy(evs, m.id);
    expect(off.length).toBe(2);
    for (const e of off) { expect(e.name).toBe('hatchling'); close(e.x1, m.x); close(e.y1, m.y); }
    run(f, TICK);
    expect(m.offspringLeft).toBe(10);
    for (const h of alive(f, 'hatchling')) { expect(h.child).toBe(true); expect(h.family).toBe('offspring'); }
  });
});

describe('Broodmother: the alive limit, rewards', () => {
  test('with the alive limit nearly reached, Hatchlings wait up to 2 s, then appear or are dropped; the 12 still hold; never a crash', () => {
    const { f, rt } = enemyBench();
    const fill: EnemyView[] = [];
    for (let k = 0; k < 448; k++) fill.push(enemy(f, 'grunt', 1 + (k % 9) * 0.1, { hp: 1e9 }));
    const m = enemy(f, 'broodmother', 8, { hp: 1e12 });
    untilLaid(f, m);
    expect(alive(f, 'hatchling').length + rt.waiting).toBe(2);
    expect(alive(f, 'hatchling').length).toBe(1);           // one place was free; the other waits
    strike(f, fill[0], 1e12);
    run(f, 0.5);
    expect(alive(f, 'hatchling').length).toBe(2);           // a place freed within the wait: it appears
    let n = 2;
    for (let k = 0; k < 40 * 60; k++) {
      n += laidBy(run(f, TICK), m.id).length;
      expect(f.enemies.filter((e) => e.alive).length).toBeLessThanOrEqual(450);
    }
    run(f, OFFSPRING.wait + 0.1);
    expect(rt.waiting).toBe(0);
    expect(m.offspringLeft).toBe(0);                         // the dropped ones count: the 12 are never exceeded
    expect(n + (f.stats.droppedBy?.offspring ?? 0)).toBe(12);
  });

  test('rewards cannot be farmed: killed late with all her young she pays no more than her worth; gold only once', () => {
    const killEarly = () => {
      const { f } = enemyBench();
      const m = enemy(f, 'broodmother', 8, { hp: 1e12 });
      const worth = raw(m).xpWorth / (1 - OFFSPRING.xpShare), gold = raw(m).gold, g0 = f.stats.goldEarned;
      run(f, 1);
      const xp = raw(m).xpWorth;
      strike(f, m, 1e13);
      run(f, 10);
      return { worth, gold, xp, earned: f.stats.goldEarned - g0, young: alive(f, 'hatchling').length };
    };
    const killLate = () => {
      const { f } = enemyBench();
      const m = enemy(f, 'broodmother', 8, { hp: 1e12 });
      const worth = raw(m).xpWorth / (1 - OFFSPRING.xpShare), gold = raw(m).gold, g0 = f.stats.goldEarned;
      // every Hatchling is killed as it appears (before it can leak), the mother only when all 12 are laid
      let xp = 0, young = 0;
      for (let k = 0; k < 30 * 60; k++) {
        run(f, TICK);
        for (const h of alive(f, 'hatchling')) { expect(raw(h).gold).toBe(0); xp += raw(h).xpWorth; young++; strike(f, h, 1e12); }
      }
      expect(m.offspringLeft).toBe(0);
      xp += raw(m).xpWorth;
      strike(f, m, 1e13);
      run(f, 0.1);
      return { worth, gold, xp, earned: f.stats.goldEarned - g0, young };
    };
    const a = killEarly(), b = killLate();
    expect(a.young).toBe(0);
    expect(b.young).toBe(12);
    close(a.earned, a.gold);
    close(b.earned, b.gold);                                  // the same gold, however long she lived
    close(a.earned, b.earned);
    close(a.xp, a.worth * 2 / 3);
    close(b.xp, b.worth);                                     // late: 2/3 hers + 12 x 1/36 theirs = her worth, no more
    expect(b.xp).toBeLessThanOrEqual(b.worth * (1 + 1e-9));
  });
});
