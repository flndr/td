// The Aegis, the boss of wave 40 (src/rpg/data/enemies/boss-aegis.ts). Rules, not strength: a 20 s cycle by time
// (14 s shielded, 6 s exposed) from its spawn, never by health; the shield is 60% of its health and regrows at 15% of
// itself a second after 2 s without a hit; exposed it has no shield and takes 25% more damage; a warning 2 s before
// each change and the seconds to it on the views; no complete immunity at any moment; Medics never heal it; status
// effects follow the boss rule; it never touches a tower; the boss bar is right at every moment.
import { describe, expect, test } from 'bun:test';
import { BOSSES } from '../src/rpg/data/enemies';
import { AEGIS } from '../src/rpg/data/enemies/boss-aegis';
import { ABILITIES } from '../src/rpg/sim/enemies/boss-aegis';
import { ST_WARN, type EnemyView, type FightEvent, type FightTest } from '../src/rpg/sim/contract';
import { enemy, enemyBench, ofType, run, strike, tower } from '../src/rpg/sim/enemies/core/testkit';
import { ALL_MECHANICS } from '../src/rpg/sim/mechanics';

const DEF = BOSSES.aegis;
const STEPS = DEF.cycle!.steps;
const TICK = 1 / 60;
const close = (a: number, b: number, rel = 1e-6) => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(b)));
const hitsOn = (evs: readonly FightEvent[], e: EnemyView, tw?: number) => evs.filter((v) => v.type === 'hit' && v.enemy === e.id && v.cause === 'attack' && (tw === undefined || v.tower === tw));
function watch(f: FightTest, seconds: number, each: (evs: FightEvent[]) => void): FightEvent[] {
  const all: FightEvent[] = [];
  for (let i = 0; i < Math.round(seconds * 60); i++) { f.step(); const evs = f.drainEvents().map((v) => ({ ...v })); all.push(...evs); each(evs); }
  return all;
}
/** Seconds since spawn of the k-th change (k = 1, 2, ...): 14, 20, 34, 40, ... */
const changeAt = (k: number) => Math.floor((k - 1) / 2) * 20 + (k % 2 === 1 ? 14 : 20);

describe('the Aegis: data', () => {
  test('the written numbers: 14 s shielded with 60% shield regrowing at 15% a second after 2 s, 6 s exposed taking +25%', () => {
    expect(DEF.family).toBe('boss');
    expect(DEF.stub).toBeUndefined();
    expect(STEPS.map((s) => [s.name, s.seconds])).toEqual([['Shielded', 14], ['Exposed', 6]]);
    expect(STEPS[0].shield).toBe(0.6);
    expect(STEPS[0].shieldDelay).toBe(2);
    expect(STEPS[0].shieldRegen).toBe(0.15);
    expect(STEPS[0].takes ?? 0).toBe(0);
    expect(STEPS[1].shield).toBe(0);
    expect(STEPS[1].takes).toBe(0.25);
    expect(DEF.cycle!.warn).toBe(2);
    expect(DEF.shield).toBe(AEGIS.shield);   // spawns with its shield up
    expect(DEF.phases.length).toBe(1);        // no phases by health: the cycle is by time
    expect(DEF.speed).toBe(0.45);
    expect(DEF.word).toBe('SHIELD');
  });
  test('player-facing: a name, a line, a rule and the one-line rule of each step, plain and British', () => {
    for (const s of [DEF.name, DEF.plural, DEF.line, DEF.rule, ...STEPS.flatMap((p) => [p.name, p.line])]) {
      expect(s.length).toBeGreaterThan(3);
      expect(s).not.toMatch(/—|armor|Tesla/);
    }
  });
  test('no abilities of its own: nothing that could reach a tower', () => {
    expect(ABILITIES.length).toBe(0);
    expect(DEF.abilities.length).toBe(0);
  });
});

describe('the Aegis: the cycle by time', () => {
  test('changes at 14, 20, 34, 40, 54 and 60 s after its spawn, one event each, in order, whatever its health does', () => {
    const { f } = enemyBench();
    const t0 = f.time;
    const b = enemy(f, 'aegis', 7, { hp: 1000 });
    const seen: { k: number; name: string; t: number }[] = [];
    watch(f, 61, (evs) => {
      for (const v of ofType(evs, 'phase')) if (v.enemy === b.id) seen.push({ k: v.amount, name: v.name ?? '', t: f.time - t0 });
      // health falls a lot in the first step: the cycle does not care
      if (Math.abs(f.time - t0 - 5) < TICK / 2) strike(f, b, 1300);   // shield 600 and 700 of 1000 health
    });
    expect(b.alive).toBe(true);
    expect(b.hp).toBeCloseTo(300, 6);
    expect(seen.map((s) => s.k)).toEqual([1, 0, 1, 0, 1, 0]);
    expect(seen.map((s) => s.name)).toEqual(['Exposed', 'Shielded', 'Exposed', 'Shielded', 'Exposed', 'Shielded']);
    seen.forEach((s, i) => expect(Math.abs(s.t - changeAt(i + 1))).toBeLessThanOrEqual(TICK + 1e-9));
    for (const v of seen) expect(v.k).toBeGreaterThanOrEqual(0);
  });
  test('the shield is 60% of its health while shielded, full again at each shielded start, and gone while exposed', () => {
    const { f } = enemyBench();
    const b = enemy(f, 'aegis', 7, { hp: 1000 });
    run(f, 0.1);
    expect([b.shield, b.maxShield]).toEqual([600, 600]);
    strike(f, b, 500);
    run(f, 14);                                   // into the exposed step (t = 14.1)
    expect(b.cycle).toBe(1);
    expect([b.shield, b.maxShield]).toEqual([0, 0]);
    run(f, 5);                                     // more than 2 s without a hit: still nothing while exposed
    expect(b.shield).toBe(0);
    run(f, 1.05);                                  // shielded again (t = 20.15): full at once
    expect(b.cycle).toBe(0);
    expect([b.shield, b.maxShield]).toEqual([600, 600]);
  });
  test('the shield regrows at 15% of itself a second, only after 2 s without a hit', () => {
    const { f } = enemyBench();
    const b = enemy(f, 'aegis', 7, { hp: 1000 });
    run(f, 0.5);
    strike(f, b, 400);                             // 600 -> 200
    run(f, 1.95);
    expect(b.shield).toBe(200);                    // waits 2 s
    run(f, 0.1);
    run(f, 2);
    // 2 s of regrowth at 90 a second (give or take the tick it starts on)
    expect(Math.abs(b.shield - (200 + 2.05 * 0.15 * 600))).toBeLessThanOrEqual(0.15 * 600 * 2 * TICK + 1e-6);
    // lasting damage hurts it but does not reset the clock
    strike(f, b, 50, { cause: 'dot' });
    const s1 = b.shield;
    run(f, 0.5);
    close(b.shield, s1 + 0.5 * 0.15 * 600, 1e-3);
  });
  test('a real tower that keeps hitting keeps the shield down; once it stops, the shield is back 2 s later', () => {
    const { f } = enemyBench({ mechanics: ALL_MECHANICS });
    const b = enemy(f, 'aegis', 7, { hp: 1e4, wave: 40 });
    const t = tower(f, 'gunner', { level: 40 });
    let prev = b.shield;
    watch(f, 6, () => { expect(b.shield).toBeLessThanOrEqual(prev + 1e-9); prev = b.shield; });
    expect(b.shield).toBeLessThan(6000);
    expect(f.sell(t.id).ok).toBe(true);
    const s0 = b.shield;
    run(f, 1.9);
    expect(b.shield).toBe(s0);
    run(f, 1.1);
    expect(b.shield).toBeGreaterThan(s0);
  });
  test('exposed it takes 25% more damage: a real Gunner bullet lands 1.25 times what it lands while shielded', () => {
    const { f } = enemyBench();
    const b = enemy(f, 'aegis', 7, { hp: 1e9, wave: 40 });
    const t = tower(f, 'gunner');
    const D = f.tower(t.id)!.sheet.stats.damage;
    const shielded = hitsOn(run(f, 13), b, t.id);
    run(f, 1.2);
    expect(b.cycle).toBe(1);
    expect(b.takes).toBe(0.25);
    const exposed = hitsOn(run(f, 4.5), b, t.id);
    expect(shielded.length).toBeGreaterThan(20);
    expect(exposed.length).toBeGreaterThan(10);
    for (const h of shielded) close(h.amount, D);
    for (const h of exposed) close(h.amount, D * 1.25);
    run(f, 1.5);                                   // shielded again at 20 s
    expect(b.cycle).toBe(0);
    expect(b.takes).toBe(0);
  });
  test('a warning 2 s before each change, and the seconds to the next change on the enemy and the bar', () => {
    const { f } = enemyBench();
    const t0 = f.time;
    const b = enemy(f, 'aegis', 7, { hp: 1e9 });
    let checked = 0;
    watch(f, 41, () => {
      const s = f.time - t0;
      let k = 1;
      while (changeAt(k) <= s + 1e-9) k++;
      const left = changeAt(k) - s;
      const B = f.bossBar!;
      if (left < 1.5 * TICK || changeAt(k) - (k > 1 ? changeAt(k - 1) : 0) - left < 1.5 * TICK) return;   // the tick of a change
      close(B.changeIn, left, 1e-6);
      expect(Math.abs(b.changeIn! - left)).toBeLessThanOrEqual(TICK + 1e-9);   // the enemy's own view: within a tick
      const warn = (b.status & ST_WARN) !== 0;
      if (left < AEGIS.warn - TICK) expect(warn).toBe(true);
      if (left > AEGIS.warn + TICK) expect(warn).toBe(false);
      checked++;
    });
    expect(checked).toBeGreaterThan(41 * 60 - 20);
  });
});

describe('the Aegis: fairness', () => {
  test('no complete immunity at any moment: every hit, shielded or exposed, deals at least what it was', () => {
    const { f } = enemyBench();
    const b = enemy(f, 'aegis', 7, { hp: 1e9 });
    watch(f, 41, () => { expect(strike(f, b, 10).dealt).toBeGreaterThanOrEqual(10); });
    const { f: g } = enemyBench({ mechanics: ALL_MECHANICS });
    const c = enemy(g, 'aegis', 7, { hp: 1e9, wave: 40 });
    const t = tower(g, 'gunner', { level: 20 });
    const hits = hitsOn(run(g, 41), c, t.id);
    expect(hits.length).toBeGreaterThan(300);
    for (const h of hits) expect(h.amount).toBeGreaterThan(0);
  });
  test('Medics never heal it, shielded or exposed', () => {
    const { f } = enemyBench();
    const b = enemy(f, 'aegis', 7, { hp: 1000 });
    for (let k = 0; k < 4; k++) enemy(f, 'medic', 7.2 + k * 0.1, { hp: 1e9 });
    strike(f, b, 1100);                                  // shield gone, health 500
    const evs = run(f, 22);
    expect(b.hp).toBe(500);
    expect(ofType(evs, 'heal').filter((v) => v.enemy === b.id).length).toBe(0);
  });
  test('status effects follow the boss rule: a Heavy Artillery stun lasts a quarter of a Grunt\'s', () => {
    const stunOf = (id: 'grunt' | 'aegis') => {
      const { f } = enemyBench({ mechanics: ALL_MECHANICS });
      const e = enemy(f, id, 7, { hp: 1e9 });
      const t = tower(f, 'cannon', { tile: [6, 6], level: 40 });
      expect(f.buy(t.id, 'p:cannon/heavy-artillery').ok).toBe(true);
      const s = ofType(run(f, 6), 'stun').filter((v) => v.enemy === e.id);
      expect(s.length).toBeGreaterThan(0);
      return { e, s: s[0].amount };
    };
    const g = stunOf('grunt'), a = stunOf('aegis');
    expect(a.e.rank).toBe('boss');
    close(a.s, g.s * 0.25);
  });
  test('the cycle runs on while it is stunned (by time, not by its abilities)', () => {
    const { f } = enemyBench({ mechanics: ALL_MECHANICS });
    const t0 = f.time;
    const b = enemy(f, 'aegis', 7, { hp: 1e9 });
    const t = tower(f, 'cannon', { tile: [6, 6], level: 40 });
    f.buy(t.id, 'p:cannon/heavy-artillery');
    let at = -1;
    watch(f, 15, (evs) => { for (const v of ofType(evs, 'phase')) if (v.enemy === b.id && at < 0) at = f.time - t0; });
    expect(Math.abs(at - 14)).toBeLessThanOrEqual(TICK + 1e-9);
  });
  test('it never touches a tower: sheets, levels and aim are the same before and after a whole cycle', () => {
    const { f } = enemyBench({ mechanics: ALL_MECHANICS });
    const b = enemy(f, 'aegis', 7, { hp: 1e9 });
    const ts = [tower(f, 'arc', { tile: [5, 7], level: 20 }), tower(f, 'gunner', { level: 20 })];
    const before = ts.map((t) => JSON.stringify(f.tower(t.id)!.sheet.stats));
    watch(f, 21, () => { for (const t of ts) { const tv = f.tower(t.id)!; if (tv.target >= 0) expect(tv.target).toBe(b.id); } });
    expect(ts.map((t) => JSON.stringify(f.tower(t.id)!.sheet.stats))).toEqual(before);
    expect(ts.map((t) => f.tower(t.id)!.level)).toEqual([20, 20]);
  });
});

describe('the Aegis: the boss bar', () => {
  test('name, step, its line, the shield, the thresholds and the seconds to the change are right at every moment', () => {
    const { f } = enemyBench();
    const b = enemy(f, 'aegis', 7, { hp: 1e6 });
    tower(f, 'gunner', { level: 30 });
    let n = 0;
    watch(f, 45, () => {
      const B = f.bossBar!;
      n++;
      expect(B.enemy).toBe(b.id);
      expect(B.id).toBe('aegis');
      expect(B.name).toBe('Aegis');
      expect(B.thresholds).toEqual([1]);
      expect(B.phase).toBe(0);
      expect(B.cycle).toBe(b.cycle!);
      expect(B.phaseName).toBe(STEPS[B.cycle].name);
      expect(B.phaseLine).toBe(STEPS[B.cycle].line);
      expect(B.maxShield).toBe(B.cycle === 0 ? 0.6 * b.maxHp : 0);
      expect(B.shield).toBe(b.shield);
      expect(B.hp).toBe(b.hp);
      expect(B.changeIn).toBeGreaterThan(0);
      expect(B.changeIn).toBeLessThanOrEqual(STEPS[B.cycle].seconds + 1e-9);
      expect(B.staggered).toBe(false);
    });
    expect(n).toBe(45 * 60);
  });
});
