// The Hive, the boss of wave 60 (ENEMIES_BUILD.md "Offspring", "Alive limit", "Bosses"; the owner's specification,
// sections 8 and 13). Tests prove rules, not strength: what it lays and when, the 80, that it stops when it dies,
// every spawning rule of section 8, the alive limit, the bar, the boss rule, fairness.
import { describe, expect, test } from 'bun:test';
import { BOSSES, ENEMIES } from '../src/rpg/data/enemies';
import { HIVE_LAY } from '../src/rpg/data/enemies/boss-hive';
import { BOSSES as WAVE_BOSSES } from '../src/rpg/data/waves/index';
import { createTestFight, loadFight } from '../src/rpg/sim/fight';
import type { EnemyView, FightEvent, FightSave, FightTest } from '../src/rpg/sim/contract';
import { GRUNT_SPEED, OFFSPRING } from '../src/rpg/sim/rules';
import { alive, enemy, enemyBench, ofType, run, strike, tower } from '../src/rpg/sim/enemies/core/testkit';
import { campaignWave } from '../src/rpg/sim/waves/index';

const close = (a: number, b: number, rel = 1e-6) => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(b)));
const HIVE = BOSSES.hive;

/** Runs `seconds`, killing every Hatchling right after it appears (so none walks to the gate), and returns the sizes
 *  of the Hive's layings in order (offspring events of the same tick from this parent are one laying). */
function layings(f: FightTest, hive: EnemyView, seconds: number, kill = true): { sizes: number[]; times: number[]; evs: FightEvent[] } {
  const sizes: number[] = [], times: number[] = [], evs: FightEvent[] = [];
  for (let k = 0, n = Math.round(seconds * 60); k < n; k++) {
    f.step();
    let laid = 0;
    for (const e of f.drainEvents()) {
      evs.push({ ...e });
      if (e.type === 'offspring' && e.amount === hive.id) laid++;
    }
    if (laid) { sizes.push(laid); times.push(f.time); }
    if (kill) for (const h of alive(f, 'hatchling')) strike(f, h, 1e12);
  }
  return { sizes, times, evs };
}

describe('the Hive: data', () => {
  test('the written numbers, a player-facing name, line, rule and a one-line rule for each phase', () => {
    expect(HIVE.stub).toBeUndefined();
    expect(HIVE.family).toBe('boss');
    expect(HIVE.name).toBe('Hive');
    expect(HIVE.word).toBe('SPAWN');
    expect(HIVE_LAY).toMatchObject({ of: 'hatchling', every: 3, count: 4, half: 6, max: 80, hp: 0.1 });
    expect(HIVE.abilities).toEqual([{ id: 'hive.lay', ...HIVE_LAY }]);
    expect(HIVE.speed).toBe(WAVE_BOSSES.hive.speed);       // 0.4 of a Grunt, the wave design's
    expect(HIVE.repair).toBe(0);
    expect(HIVE.phases.map((p) => p.at)).toEqual([1, 0.5]);
    for (const p of [...HIVE.phases, HIVE]) {
      const text = 'line' in p ? p.line : '';
      expect(text.length).toBeGreaterThan(10);
      expect(/—/.test(text)).toBe(false);
    }
    expect(HIVE.phases[0].line).toContain('4 Hatchlings');
    expect(HIVE.phases[1].line).toContain('6 Hatchlings');
    // the generator's 80 (its threat and its worst case) is the same 80
    expect(campaignWave(60).boss?.id).toBe('hive');
    expect(campaignWave(60).boss?.maxOffspring).toBe(HIVE_LAY.max);
    // Hatchlings: offspring, never spawn, never faster than a Grunt
    expect(ENEMIES.hatchling.family).toBe('offspring');
    expect(ENEMIES.hatchling.speed).toBeLessThanOrEqual(1);
    expect(ENEMIES.hatchling.gold).toBe(0);
  });
});

describe('the Hive: laying', () => {
  test('4 every 3 s above half health, 6 every 3 s below half; the bar and the phase change at the same hit', () => {
    const { f } = enemyBench();
    const hive = enemy(f, 'hive', 8, { hp: 1e6 });
    const a = layings(f, hive, 3.05);
    expect(a.sizes).toEqual([4]);                          // the first within one period of its arrival
    const b = layings(f, hive, 9);
    expect(b.sizes).toEqual([4, 4, 4]);
    for (let k = 1; k < b.times.length; k++) close(b.times[k] - b.times[k - 1], 3, 1e-3);
    expect(f.bossBar?.phaseName).toBe('Laying');
    expect(f.bossBar?.thresholds).toEqual([1, 0.5]);
    const evs = run(f, 0);
    void evs;
    strike(f, hive, 0.5e6);                                // exactly half: the line is passed
    expect(hive.phase).toBe(1);
    run(f, 1 / 60);
    expect(f.bossBar?.phaseName).toBe('Swarming');
    expect(f.bossBar?.phaseLine).toBe(HIVE.phases[1].line);
    const c = layings(f, hive, 9);
    expect(c.sizes).toEqual([6, 6, 6]);
    for (let k = 1; k < c.times.length; k++) close(c.times[k] - c.times[k - 1], 3, 1e-3);
    // the phase change kept the rhythm: the first laying below half came one period after the last above it
    close(c.times[0] - b.times[2], 3, 1e-3);
  });

  test('80 at most in its life, across the change at half health; the last laying gives only what is left', () => {
    const { f } = enemyBench();
    const hive = enemy(f, 'hive', 8, { hp: 1e6 });
    expect(hive.offspringLeft).toBe(80);
    const a = layings(f, hive, 30.5);                      // ten layings of 4
    expect(a.sizes.reduce((s, n) => s + n, 0)).toBe(40);
    expect(hive.offspringLeft).toBe(40);
    strike(f, hive, 0.6e6);                                // below half: the count must not start again
    const b = layings(f, hive, 60);
    expect(b.sizes).toEqual([6, 6, 6, 6, 6, 6, 4]);
    expect(hive.offspringLeft).toBe(0);
    expect(a.sizes.reduce((s, n) => s + n, 0) + b.sizes.reduce((s, n) => s + n, 0)).toBe(80);
  });

  test('it stops the moment it dies: what it did not lay is never laid', () => {
    const { f } = enemyBench();
    const hive = enemy(f, 'hive', 8, { hp: 1e6 });
    const a = layings(f, hive, 6.05);
    expect(a.sizes.reduce((s, n) => s + n, 0)).toBe(8);
    expect(hive.offspringLeft).toBe(72);
    expect(strike(f, hive, 1e9).killed).toBe(true);
    const b = layings(f, hive, 30);
    expect(b.sizes).toEqual([]);
    expect(alive(f, 'hatchling').length).toBe(0);
  });

  test('laying pauses while it is stunned (the boss rule: a stun lasts a quarter)', () => {
    const { f } = enemyBench();
    const hive = enemy(f, 'hive', 8, { hp: 1e6 });
    const a = layings(f, hive, 3.05);
    const t0 = a.times[0];
    const took = (f as unknown as { stunE(e: unknown, s: number, t: null): number }).stunE(hive, 4, null);
    close(took, 1);                                        // 4 s x 0.25
    const b = layings(f, hive, 4.5);
    close(b.times[0] - t0, 3 + took, 1e-2);
  });
});

describe('the Hive: the spawning rules (section 8)', () => {
  test('behind it, easing in from its speed over 1 s, never fast, targetable at once, no modifier, 10% of a Grunt', () => {
    const { f } = enemyBench();
    const hive = enemy(f, 'hive', 7, { hp: 1e6, speed: 0.4 * GRUNT_SPEED });
    let kids: EnemyView[] = [];
    for (let k = 0; k < 4 * 60 && !kids.length; k++) { f.step(); f.drainEvents(); kids = alive(f, 'hatchling'); }
    expect(kids.length).toBe(4);
    const g = campaignWave(1).gruntHp;
    for (const h of kids) {
      expect(h.d).toBeLessThanOrEqual(hive.d - HIVE_LAY.back + 1e-9);   // at or behind its back
      expect(h.child).toBe(true);
      expect(h.mods).toBe(0);
      close(h.maxHp, HIVE_LAY.hp * g);
      expect(h.speed!).toBeLessThanOrEqual(GRUNT_SPEED + 1e-9);
      close((h as unknown as { vNow: number }).vNow, hive.speed!, 1e-6);   // starts at the Hive's speed
    }
    expect(strike(f, kids[0], 1).dealt).toBe(1);           // no invulnerable moment
    run(f, 0.5);
    const mid = (kids[1] as unknown as { vNow: number }).vNow;
    expect(mid).toBeGreaterThan(hive.speed!);
    expect(mid).toBeLessThan(kids[1].speed!);
    run(f, OFFSPRING.ease);
    close((kids[1] as unknown as { vNow: number }).vNow, kids[1].speed!);
  });

  test('never from something spawned: a Hatchling given the laying lays nothing (the core refuses it)', () => {
    const { f, rt } = enemyBench();
    const h = enemy(f, 'hatchling', 3, { hp: 1e6 });
    expect(h.child).toBe(true);
    f.giveAbilities!(h, [{ id: 'hive.lay', ...HIVE_LAY }]);
    expect(h.offspringLeft ?? -1).toBeLessThanOrEqual(0);
    run(f, 7);
    expect(rt.counts.released).toBe(0);
    expect(rt.counts.refused).toBeGreaterThanOrEqual(2);
    expect(alive(f, 'hatchling').length).toBe(1);
    expect(ENEMIES.hatchling.abilities.length).toBe(0);
  });

  test('rewards: Hatchlings pay no gold, the Hive pays; experience 2/3 the Hive, 1/3 shared by all 80', () => {
    const { f } = enemyBench();
    const t = tower(f, 'gunner', { tile: [5, 5], level: 1 });
    const hive = enemy(f, 'hive', 8, { hp: 1e6 });
    const hiveXp = (hive as unknown as { xpWorth: number }).xpWorth;
    close(hiveXp, 1 * (1 - OFFSPRING.xpShare));            // the test spawn's worth is 1
    let kids: EnemyView[] = [];
    for (let k = 0; k < 4 * 60 && !kids.length; k++) { f.step(); kids = alive(f, 'hatchling'); }
    for (const h of kids) close((h as unknown as { xpWorth: number }).xpWorth, OFFSPRING.xpShare / 80);
    // a real tower kills them: no gold
    const gold = f.gold;
    let kills = 0;
    for (let k = 0; k < 60 * 2.5; k++) { f.step(); for (const e of f.drainEvents()) if (e.type === 'kill' && e.tower === t.id && kids.some((h) => h.id === e.enemy)) { kills++; expect(e.amount).toBe(0); } }
    expect(kills).toBeGreaterThan(0);
    expect(f.gold).toBe(gold);
    // the Hive pays its own worth
    const g2 = f.gold;
    strike(f, hive, 1e12);
    expect(f.gold - g2).toBe(1);
  });

  test('the alive limit: offspring use the 30 kept places; one waits at most 2 s, then is dropped and counted', () => {
    // 430 alive: above the 420 that waves may fill, inside the 450 kept for offspring
    {
      const { f, rt } = enemyBench();
      for (let k = 0; k < 429; k++) enemy(f, 'grunt', 1 + (k % 9) * 0.1, { hp: 1e9 });
      const hive = enemy(f, 'hive', 8, { hp: 1e6 });
      const a = layings(f, hive, 3.05, false);
      expect(a.sizes).toEqual([4]);
      expect(rt.waiting).toBe(0);
    }
    // 450 alive: no place; the four wait 2 s, then are dropped; they still count against its 80
    {
      const { f, rt } = enemyBench();
      for (let k = 0; k < 449; k++) enemy(f, 'grunt', 1 + (k % 9) * 0.1, { hp: 1e9 });
      const hive = enemy(f, 'hive', 8, { hp: 1e6 });
      let waited = 0;
      for (let k = 0; k < 3.05 * 60; k++) { f.step(); waited = Math.max(waited, rt.waiting); }
      expect(waited).toBe(4);
      run(f, OFFSPRING.wait + 0.05);
      expect(rt.waiting).toBe(0);
      expect(f.stats.droppedBy?.offspring).toBe(4);
      expect(alive(f, 'hatchling').length).toBe(0);
      expect(hive.offspringLeft).toBe(76);
    }
  });

  test('spawning is visible: an offspring event per Hatchling (from the Hive\'s place) and one effect per laying', () => {
    const { f } = enemyBench();
    const hive = enemy(f, 'hive', 8, { hp: 1e6 });
    const a = layings(f, hive, 3.05);
    const off = ofType(a.evs, 'offspring');
    expect(off.length).toBe(4);
    for (const e of off) { expect(e.name).toBe('hatchling'); close(e.x1, hive.x); close(e.y1, hive.y); }
    expect(ofType(a.evs, 'effect').filter((e) => e.name === 'hive').length).toBe(1);
  });
});

describe('the Hive: fairness and the boss rule', () => {
  test('never touches a tower; no immunity at any moment; slows and stuns follow the boss rule', () => {
    const { f } = enemyBench();
    const t = tower(f, 'cannon', { tile: [5, 7], level: 10 });
    const sheet = JSON.stringify(f.tower(t.id)!.sheet.stats);
    const hive = enemy(f, 'hive', 7, { hp: 1e9 });
    let worst = 1;
    for (let k = 0; k < 20 * 60; k++) {
      f.step();
      if (k % 60 === 0) { const d = strike(f, hive, 1000).dealt; worst = Math.min(worst, d / 1000); }
      if (k === 6 * 60) strike(f, hive, 0.55e9);           // into the second phase
    }
    expect(hive.phase).toBe(1);
    expect(worst).toBe(1);                                 // no armour, no shield, no protection: every hit whole
    expect(JSON.stringify(f.tower(t.id)!.sheet.stats)).toBe(sheet);
    expect(f.tower(t.id)!.targeting).toBe(t.targeting);
    const fx = f as unknown as { stunE(e: unknown, s: number, t: null): number; slowE(e: unknown, v: number, s: number, t: null): void };
    run(f, 6);
    close(fx.stunE(hive, 2, null), 0.5);
    fx.slowE(hive, 0.5, 2, null);
    close((hive as unknown as { slow: number }).slow, 0.5 * 0.35);
  });

  test('wave 60 of the campaign: the Hive comes with the generator\'s health and lays Hatchlings behind itself', () => {
    const base = createTestFight({ seed: 3 });
    const sv = (base as unknown as { save(): FightSave }).save();
    const f = loadFight({ ...sv, wave: 59, started: true }, { mechanics: [] }) as FightTest;
    const spec = campaignWave(60);
    let hive: EnemyView | null = null, laid = 0;
    for (let k = 0; k < 60 * 120 && laid < 8; k++) {
      f.step();
      for (const e of f.drainEvents()) {
        if (e.type !== 'offspring' || !hive || e.amount !== hive.id) continue;
        laid++;
        const h = f.enemies.find((o) => o.id === e.enemy)!;
        expect(h.d).toBeLessThanOrEqual(hive.d);              // at or behind it when it appears
      }
      hive ??= f.enemies.find((e) => e.alive && e.arch === 'hive') ?? null;
    }
    expect(hive).not.toBeNull();
    expect(f.wave).toBe(60);
    close(hive!.maxHp, spec.boss!.hp, 1e-6);
    expect(laid).toBeGreaterThanOrEqual(8);
    expect(f.bossBar?.name).toBe('Hive');
    expect(f.bossBar?.phaseName).toBe('Laying');
    run(f, 0.1);
    expect(hive!.offspringLeft).toBe(80 - laid);
  });
});
