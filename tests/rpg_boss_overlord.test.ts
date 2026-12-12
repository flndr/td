// The Overlord, the boss of wave 80 (ENEMIES_BUILD.md "Protection", "Bosses"; the owner's specification, section 13
// and the support section). Tests prove rules, not strength: the aura's radius and the strongest-counts rule, the
// guard count and the damage taken on both sides of 3, guards dying one by one, no heal, the views naming the guard,
// the boss rule, fairness.
import { describe, expect, test } from 'bun:test';
import { BOSSES, ENEMIES } from '../src/rpg/data/enemies';
import { OVERLORD_AURA, OVERLORD_GUARD, OVERLORD_STATES, overlordState } from '../src/rpg/data/enemies/boss-overlord';
import { createTestFight, loadFight } from '../src/rpg/sim/fight';
import type { EnemyView, FightSave, FightTest } from '../src/rpg/sim/contract';
import { guardOf } from '../src/rpg/sim/enemies/boss-overlord';
import { alive, enemy, enemyBench, run, strike, tower } from '../src/rpg/sim/enemies/core/testkit';
import { campaignWave } from '../src/rpg/sim/waves/index';

const close = (a: number, b: number, rel = 1e-6) => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(b)));
const OV = BOSSES.overlord;
/** Ties an enemy of a test bench to a boss, as the fight ties the guard a wave sends with it. */
const tie = (g: EnemyView, boss: EnemyView) => { (g as unknown as { guardOf: number }).guardOf = boss.id; };
/** What one hit of 1000 deals to e now (no armour or shield on the enemies used for it). */
const hit = (f: FightTest, e: EnemyView) => strike(f, e, 1000).dealt;

/** An Overlord at d = 3 with 4 Guardians and 4 Medics of its guard, all more than 3 tiles ahead of it (out of reach of
 *  their own auras and heals on it). */
function guarded(): { f: FightTest; boss: EnemyView; guard: EnemyView[] } {
  const { f } = enemyBench();
  const boss = enemy(f, 'overlord', 3, { hp: 1e9 });
  const guard: EnemyView[] = [];
  for (let k = 0; k < 4; k++) guard.push(enemy(f, 'guardian', 7 + k * 0.6, { hp: 1e6 }));
  for (let k = 0; k < 4; k++) guard.push(enemy(f, 'medic', 7.3 + k * 0.6, { hp: 1e6 }));
  for (const g of guard) tie(g, boss);
  run(f, 1 / 60);
  return { f, boss, guard };
}

describe('the Overlord: data', () => {
  test('the written numbers, a player-facing name, line, rule, and the one-line rule of its phase and states', () => {
    expect(OV.stub).toBeUndefined();
    expect(OV.name).toBe('Overlord');
    expect(OV.word).toBe('SUPPORT');
    expect(OVERLORD_AURA).toEqual({ radius: 2.5, share: 0.3 });
    expect(OVERLORD_GUARD).toEqual({ least: 3, takes: 0.5 });
    expect(OV.abilities).toEqual([{ id: 'protect', radius: 2.5, share: 0.3 }, { id: 'overlord.guard', least: 3, takes: 0.5 }]);
    expect(OV.repair).toBe(0);
    expect(OV.abilities.some((a) => a.id === 'heal')).toBe(false);   // no heal of its own (the review cut it)
    expect(OV.phases.length).toBe(1);
    for (const t of [OV.line, OV.rule, OV.phases[0].line, OVERLORD_STATES.guarded.line, OVERLORD_STATES.exposed.line]) {
      expect(t.length).toBeGreaterThan(10);
      expect(/—/.test(t)).toBe(false);
    }
    expect(overlordState(3)).toBe(OVERLORD_STATES.guarded);
    expect(overlordState(2)).toBe(OVERLORD_STATES.exposed);
    // the wave generator sends its guard: 4 Elite Guardians and 4 Elite Medics
    const b = campaignWave(80).boss!;
    expect(b.id).toBe('overlord');
    expect(b.guards.map((g) => [g.archetype, g.count, g.tier])).toEqual([['guardian', 4, 'elite'], ['medic', 4, 'elite']]);
  });
});

describe('the Overlord: its aura', () => {
  test('enemies within 2.5 tiles take 30% less; beyond, full; never the Overlord itself', () => {
    const { f } = enemyBench();
    const boss = enemy(f, 'overlord', 3, { hp: 1e9 });
    const r = ENEMIES.grunt.radius;                       // the reach is to the body's edge (the core's query)
    const inside = enemy(f, 'grunt', 3 + 2.5 + r - 0.05, { hp: 1e6 });
    const outside = enemy(f, 'grunt', 3 + 2.5 + r + 0.05, { hp: 1e6 });
    run(f, 0.3);
    expect(boss.protectGives).toBe(0.3);
    expect(boss.protectRadius).toBe(2.5);
    close(inside.protectGets!, 0.3);
    expect(outside.protectGets ?? 0).toBe(0);
    close(hit(f, inside), 700);
    close(hit(f, outside), 1000);
    close(hit(f, boss), 1000);                             // alone (no guard): its own aura never covers it
  });

  test('beside a Guardian the strongest counts, never added: 30%, not 51%', () => {
    const { f } = enemyBench();
    enemy(f, 'overlord', 3, { hp: 1e9 });
    const guardian = enemy(f, 'guardian', 4.5, { hp: 1e6 });
    const g = enemy(f, 'grunt', 5, { hp: 1e6 });            // inside both
    if (!ENEMIES.guardian.abilities.some((a) => a.id === 'protect')) f.giveAbilities!(guardian, [{ id: 'protect', radius: 1.5, share: 0.3 }]);
    run(f, 0.3);
    close(g.protectGets!, 0.3);
    close(hit(f, g), 700);
  });
});

describe('the Overlord: its guard', () => {
  test('half damage while 3 or more of its guard live, full damage with 2 or fewer; guards dying one by one', () => {
    const { f, boss, guard } = guarded();
    expect(f.bossBar?.guards).toBe(8);
    const seen: [number, number][] = [];
    for (let k = 0; k <= guard.length; k++) {
      seen.push([f.bossBar!.guards, hit(f, boss)]);
      if (k < guard.length) { expect(strike(f, guard[k], 1e12).killed).toBe(true); run(f, 1 / 60); }
    }
    expect(seen).toEqual([[8, 500], [7, 500], [6, 500], [5, 500], [4, 500], [3, 500], [2, 1000], [1, 1000], [0, 1000]]);
    for (const [n] of seen) expect(overlordState(n).name).toBe(n >= 3 ? 'Guarded' : 'Exposed');
  });

  test('the half ends in the tick after the third-last guard dies; no lag', () => {
    const { f, boss, guard } = guarded();
    for (let k = 0; k < 5; k++) strike(f, guard[k], 1e12);
    run(f, 1 / 60);
    close(hit(f, boss), 500);                             // 3 left
    strike(f, guard[5], 1e12);
    run(f, 1 / 60);
    close(hit(f, boss), 1000);
  });

  test('guarded beside a Guardian of its own: half (the strongest), never half and 30% together', () => {
    const { f } = enemyBench();
    const boss = enemy(f, 'overlord', 3, { hp: 1e9 });
    const guard = [enemy(f, 'guardian', 3.5, { hp: 1e6 }), enemy(f, 'medic', 8, { hp: 1e6 }), enemy(f, 'medic', 8.5, { hp: 1e6 })];
    if (!ENEMIES.guardian.abilities.some((a) => a.id === 'protect')) f.giveAbilities!(guard[0], [{ id: 'protect', radius: 1.5, share: 0.3 }]);
    for (const g of guard) tie(g, boss);
    run(f, 0.3);
    close(hit(f, boss), 500);
    // with 2 left the half is gone; a living Guardian beside it gives it nothing (the lead: protection never covers a
    // boss; changed by ENGINE, batch 6)
    strike(f, guard[2], 1e12);
    run(f, 1 / 60);
    close(hit(f, boss), 1000);
  });

  test('no heal: Medics beside it never heal it, and it has no repair of its own', () => {
    const { f } = enemyBench();
    const boss = enemy(f, 'overlord', 3, { hp: 1e6 });
    for (let k = 0; k < 4; k++) tie(enemy(f, 'medic', 3.2 + k * 0.2, { hp: 1e6 }), boss);
    const grunt = enemy(f, 'grunt', 3.4, { hp: 1e6 });
    strike(f, boss, 5e5);
    strike(f, grunt, 5e5);
    const hp = boss.hp;
    run(f, 10);
    expect(boss.hp).toBe(hp);
    expect(boss.repair ?? 0).toBe(0);
    expect(grunt.hp).toBeGreaterThan(5e5 / 2);             // the Medics do heal an ordinary enemy beside it
  });
});

describe('the Overlord: fairness, the boss rule, the views, wave 80', () => {
  test('never touches a tower; no hit ever loses more than half; stuns and slows follow the boss rule', () => {
    const { f, boss } = guarded();
    const t = tower(f, 'railgun', { tile: [5, 3], level: 10 });
    const stats = JSON.stringify(f.tower(t.id)!.sheet.stats);
    let worst = 1;
    for (let k = 0; k < 10 * 60; k++) { f.step(); if (k % 30 === 0) worst = Math.min(worst, hit(f, boss) / 1000); }
    expect(worst).toBeGreaterThanOrEqual(0.5);
    expect(JSON.stringify(f.tower(t.id)!.sheet.stats)).toBe(stats);
    expect(f.tower(t.id)!.targeting).toBe(t.targeting);
    const fx = f as unknown as { stunE(e: unknown, s: number, t: null): number; slowE(e: unknown, v: number, s: number, t: null): void };
    close(fx.stunE(boss, 2, null), 0.5);
    fx.slowE(boss, 0.5, 2, null);
    close((boss as unknown as { slow: number }).slow, 0.5 * 0.35);
  });

  test('a real tower: a Gunner\'s bullets on the Overlord land at half while guarded and whole once exposed', () => {
    const { f, boss, guard } = guarded();
    const t = tower(f, 'gunner', { tile: [5, 3], level: 1 });
    expect(f.setTargeting(t.id, 'strong').ok).toBe(true);   // the healthiest: the Overlord
    const per = (): number[] => {
      const out: number[] = [];
      for (let k = 0; k < 60; k++) { f.step(); for (const e of f.drainEvents()) if (e.type === 'hit' && e.tower === t.id && e.enemy === boss.id) out.push(e.amount); }
      return out;
    };
    const a = per();
    for (let k = 0; k < 6; k++) strike(f, guard[k], 1e12);
    const b = per();
    expect(a.length).toBeGreaterThan(3);
    expect(b.length).toBeGreaterThan(3);
    const ma = Math.max(...a), mb = Math.max(...b);
    close(ma / mb, 0.5, 1e-6);
  });

  test('wave 80 of the campaign: the guard is tied to it, the bar counts it, the views name it, then it is exposed', () => {
    const base = createTestFight({ seed: 3 });
    const sv = (base as unknown as { save(): FightSave }).save();
    const f = loadFight({ ...sv, wave: 79, started: true }, { mechanics: [] }) as FightTest;
    let boss: EnemyView | null = null;
    for (let k = 0; k < 60 * 120; k++) {
      f.step();
      boss ??= f.enemies.find((e) => e.alive && e.arch === 'overlord') ?? null;
      if (boss && f.enemies.filter((e) => e.alive && guardOf(e) === boss!.id).length === 8) break;
    }
    expect(boss).not.toBeNull();
    // the guard walks faster than the Overlord (see the report): after 10 s no Guardian's aura reaches it any more, so
    // what is measured below is the guard rule alone
    run(f, 10);
    expect(boss!.protectGets ?? 0).toBe(0);
    const spec = campaignWave(80).boss!;
    close(boss!.maxHp, spec.hp, 1e-6);
    const guard = f.enemies.filter((e) => e.alive && guardOf(e) === boss!.id);
    expect(guard.length).toBe(8);
    expect(guard.filter((g) => g.arch === 'guardian').length).toBe(4);
    expect(guard.filter((g) => g.arch === 'medic').length).toBe(4);
    for (const g of guard) expect(g.tier).toBe('elite');
    // nothing else is tied to it
    expect(f.enemies.filter((e) => e.alive && guardOf(e) >= 0 && guardOf(e) !== boss!.id).length).toBe(0);
    expect(f.bossBar?.name).toBe('Overlord');
    expect(f.bossBar?.phaseLine).toBe(OV.phases[0].line);
    expect(f.bossBar?.guards).toBe(8);
    expect(boss!.protectGives).toBe(0.3);
    expect(boss!.protectRadius).toBe(2.5);
    close(strike(f, boss!, 1000).dealt, 500);
    for (let k = 0; k < 8; k++) {
      strike(f, guard[k], 1e15);
      run(f, 1 / 60);
      expect(f.bossBar?.guards).toBe(7 - k);
      close(strike(f, boss!, 1000).dealt, 7 - k >= 3 ? 500 : 1000);
    }
    expect(alive(f, 'overlord').length).toBe(1);
  });
});
