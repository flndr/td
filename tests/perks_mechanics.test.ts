import { describe, expect, test } from 'bun:test';
import type { Game } from '../src/game';
import { PERKS, REINFORCE_LIVES, baseMods, earlyHp, ENEMIES, ARMOR_KNEE, ARMOR_GROWTH } from '../src/config';
import type { Enemy, Mods } from '../src/types';
import { dummy, givePerk, recorder, rich, run } from './helpers';

type Hurt = { hurt(e: Enemy, d: number, src: unknown, flags: number): number; slowE(e: Enemy, s: number, d: number): void };
const hurt = (g: Game, e: Enemy, d: number, flags = 0) => (g as unknown as Hurt).hurt(e, d, null, flags);

describe('perks change what they claim', () => {
  const after = (id: string, n = 1): Mods => {
    const m = baseMods();
    PERKS.find((p) => p.id === id)!.apply(m, n);
    return m;
  };
  const b = baseMods();
  const cases: Record<string, (m: Mods) => void> = {
    dmg: (m) => expect(m.dmg).toBeCloseTo(b.dmg * 1.15),
    rate: (m) => expect(m.rate).toBeCloseTo(1.1),
    range: (m) => expect(m.range).toBeCloseTo(1.06),
    gold: (m) => expect(m.gold).toBeCloseTo(1.15),
    xp: (m) => expect(m.xp).toBeCloseTo(1.15),
    crit: (m) => expect(m.crit).toBeCloseTo(0.05),
    critmul: (m) => expect(m.critMul).toBeCloseTo(b.critMul + 0.5),
    shooter: (m) => { expect(m.t.shooter.multi).toBe(1); expect(m.t.shooter.dmg).toBeCloseTo(1.15); },
    bombard: (m) => { expect(m.t.bombard.dmg).toBeCloseTo(1.25); expect(m.t.bombard.radius).toBeCloseTo(1.1); },
    snare: (m) => { expect(m.t.snare.dmg).toBeCloseTo(1.4); expect(m.t.snare.freeze).toBeCloseTo(0.06); },
    storm: (m) => { expect(m.t.storm.chain).toBe(2); expect(m.t.storm.dmg).toBeCloseTo(1.15); },
    marksman: (m) => { expect(m.t.marksman.dmg).toBeCloseTo(1.35); expect(m.t.marksman.width).toBeGreaterThan(1); },
    plague: (m) => { expect(m.t.plague.dmg).toBeCloseTo(1.3); expect(m.t.plague.spread).toBe(1); },
    rally: (m) => expect(m.t.rally.power).toBeCloseTo(1.25),
    treasury: (m) => expect(m.t.treasury.income).toBeCloseTo(1.35),
    boom: (m) => expect(m.boom).toBeCloseTo(0.08),
    execute: (m) => expect(m.execute).toBeCloseTo(0.06),
    echo: (m) => expect(m.echo).toBeCloseTo(0.12),
    interest: (m) => expect(m.interest).toBeCloseTo(0.03),
    cost: (m) => expect(m.cost).toBeCloseTo(0.93),
    lives: (m) => expect(m).toEqual(baseMods()),
  };
  for (const p of PERKS) {
    test(`${p.id}: ${p.desc}`, () => {
      expect(cases[p.id]).toBeDefined();
      cases[p.id](after(p.id));
    });
  }

  test('perk numbers in descriptions match the numbers applied', () => {
    for (const p of PERKS) {
      const pct = p.desc.match(/(\d+)%/);
      if (!pct) continue;
      const v = Number(pct[1]) / 100;
      const m = after(p.id);
      const flat = JSON.stringify(m);
      const near = (x: number) => Math.abs(x - v) < 1e-9 || Math.abs(x - (1 + v)) < 1e-9 || Math.abs(x - (1 - v)) < 1e-9;
      const nums = (flat.match(/-?\d+(\.\d+)?(e-?\d+)?/g) ?? []).map(Number);
      expect(nums.some((x) => near(x) || Math.abs(x - (b.critMul + v)) < 1e-9)).toBe(true);
    }
  });
});

describe('perks in play', () => {
  test('Fire Sale makes towers and upgrades cheaper', () => {
    const g = rich();
    const c0 = g.cost('bombard');
    givePerk(g, 'cost', 2);
    expect(g.cost('bombard')).toBe(Math.round(c0 * 0.93 ** 2));
  });

  test('Culling kills non-bosses below the threshold, never bosses', () => {
    const g = rich();
    givePerk(g, 'execute', 1);
    const e = dummy(g, 'mite', 4.5, 2.5, 0, 30);
    hurt(g, e, e.maxHp * 0.95);
    expect(e.alive).toBe(false);
    const boss = dummy(g, 'boss', 4.5, 2.5, 0, 30);
    hurt(g, boss, boss.maxHp * 0.97 + boss.armor);
    expect(boss.alive).toBe(true);
  });

  test('Chain Reaction: a dying enemy hurts its neighbours for a share of its max hp', () => {
    const g = rich();
    givePerk(g, 'boom', 1);
    const a = dummy(g, 'mite', 4.5, 2.5, 0, 30);
    const nb = dummy(g, 'mite', 4.8, 2.5, 0, 30);
    const far = dummy(g, 'mite', 7.5, 2.5, 0, 30);
    g.step(1 / 60); // bucket
    hurt(g, a, 1e12);
    g.step(1 / 60);
    expect(nb.maxHp - nb.hp).toBeCloseTo(a.maxHp * 0.08, 3);
    expect(far.hp).toBe(far.maxHp);
  });

  test('Echo: shots sometimes fire twice', () => {
    // counted as damage dealt: tracers of a shot and its echo are coalesced into one (FINAL.md limits)
    const dealt: number[] = [];
    for (const echo of [0, 8]) {
      const g = rich();
      if (echo) givePerk(g, 'echo', echo);
      const t = g.build('shooter', 4, 3)!;
      const e = dummy(g, 'mite', 4.5, 2.5, 0, 60);
      e.hp = e.maxHp = 1e12;
      run(g, 3);
      dealt.push(t.dealt);
    }
    expect(dealt[1]).toBeGreaterThan(dealt[0] * 1.6);
  });

  test('Sharp Eyes / Lethality: crits happen and hit harder', () => {
    const r = recorder();
    const g = rich({ fx: r.fx, sfx: r.sfx });
    givePerk(g, 'crit', 12);
    const t = g.build('marksman', 4, 4)!;
    expect(t.s.crit).toBeCloseTo(0.6);
    const e = dummy(g, 'mite', 4.5, 5.5, 0, 80);
    run(g, 20);
    const lost = e.maxHp - e.hp;
    const shots = r.calls.beam;
    expect(lost).toBeGreaterThan(shots * t.s.dmg * 1.3);
    expect(r.texts.some((x) => x.kind === 'crit')).toBe(true);
  });

  test('Contagion: a poisoned enemy that dies passes its poison on', () => {
    const g = rich();
    givePerk(g, 'plague', 1);
    const a = dummy(g, 'mite', 4.5, 2.5, 0, 30);
    const nb = dummy(g, 'mite', 4.9, 2.5, 0, 30);
    a.poison = 50; a.poisonUntil = 10;
    g.step(1 / 60);
    hurt(g, a, 1e12);
    g.step(1 / 60);
    expect(nb.poison).toBe(50);
    expect(nb.poisonUntil).toBeGreaterThan(g.time + 1.5);
  });

  test('Deep Freeze: Snare pulses sometimes freeze enemies solid', () => {
    const g = rich();
    givePerk(g, 'snare', 8);
    g.build('snare', 4, 3);
    const es = [3.5, 3.8, 4.1, 4.4, 4.7, 5.0, 5.3].map((x) => dummy(g, 'mite', x, 2.5, 0, 60));
    run(g, 3);
    expect(es.some((e) => e.frozenUntil > 0)).toBe(true);
    const boss = dummy(g, 'boss', 4.5, 2.5, 0, 60);
    run(g, 5);
    expect(boss.frozenUntil).toBe(0);
  });

  test('Reinforce adds REINFORCE_LIVES to the gate and its maximum', () => {
    const g = rich({}, 1000);
    const x = g as unknown as { pendingPerks: number; xp: number };
    x.pendingPerks = 1;
    // force the choice to contain Reinforce
    const all = g.perkChoices();
    (g as unknown as { choices: unknown }).choices = [PERKS.find((p) => p.id === 'lives')!, ...all.slice(1)];
    const l = g.lives;
    g.pickPerk('lives');
    expect(g.lives).toBe(l + REINFORCE_LIVES);
    expect(g.maxLives).toBe(l + REINFORCE_LIVES);
    expect(g.pendingPerks).toBe(0);
  });
});

describe('enemy mechanics', () => {
  test('armour is flat per hit but a hit always does at least 30%', () => {
    const g = rich();
    const e = dummy(g, 'brute', 4.5, 2.5, 0, 1);
    expect(e.armor).toBeCloseTo(ENEMIES.brute.armor, 6);
    let hp = e.hp;
    hurt(g, e, 10);
    expect(hp - e.hp).toBeCloseTo(10 - e.armor, 6);
    hp = e.hp;
    hurt(g, e, e.armor); // would be 0 after armour: the 30% floor applies
    expect(hp - e.hp).toBeCloseTo(e.armor * 0.3, 6);
  });

  test('armour follows hp (without the early factor) up to ARMOR_KNEE, then grows ARMOR_GROWTH per world age', () => {
    const g = rich();
    const a = dummy(g, 'brute', 4.5, 2.5, 0, 1);
    const k = dummy(g, 'brute', 4.5, 2.5, 0, ARMOR_KNEE);
    const b = dummy(g, 'brute', 4.5, 2.5, 0, ARMOR_KNEE + 30);
    expect(k.armor / a.armor).toBeCloseTo((k.maxHp / earlyHp(ARMOR_KNEE)) / (a.maxHp / earlyHp(1)), 6);
    expect(b.armor / k.armor).toBeCloseTo(ARMOR_GROWTH, 6);
    // a boss carries a Brute's armour, not more (bosses are defined by their health)
    const boss = dummy(g, 'boss', 4.5, 2.5, 0, ARMOR_KNEE + 30);
    expect(boss.armor).toBeLessThanOrEqual(b.armor * 1.0001);
  });

  test('poison ignores armour and never crits', () => {
    const g = rich();
    givePerk(g, 'crit', 12);
    givePerk(g, 'critmul', 5);
    const e = dummy(g, 'brute', 4.5, 2.5, 0, 1);
    e.poison = 6; e.poisonUntil = 100;
    const hp = e.hp;
    run(g, 1);
    expect(hp - e.hp).toBeCloseTo(6, 3);
  });

  test('lingering poison stops after it runs out', () => {
    const g = rich();
    const e = dummy(g, 'mite', 4.5, 2.5, 0, 30);
    e.poison = 5; e.poisonUntil = g.time + 0.5;
    run(g, 2);
    expect(e.maxHp - e.hp).toBeCloseTo(2.5, 1);
    expect(e.poison).toBe(0);
  });

  test('strongest slow wins; bosses take half; frozen enemies stop', () => {
    const g = rich();
    const x = g as unknown as Hurt & { speedOf(e: Enemy): number };
    const e = dummy(g, 'mite', 4.5, 2.5, 0, 1);
    e.speed = 1;
    x.slowE(e, 0.5, 1);
    x.slowE(e, 0.3, 5);
    expect(e.slow).toBe(0.5);
    expect(x.speedOf(e)).toBeCloseTo(0.5);
    x.slowE(e, 0.7, 1);
    expect(e.slow).toBe(0.7);
    const boss = dummy(g, 'boss', 4.5, 2.5, 0, 1);
    x.slowE(boss, 0.6, 1);
    expect(boss.slow).toBeCloseTo(0.3);
    e.frozenUntil = g.time + 1;
    expect(x.speedOf(e)).toBe(0);
    run(g, 1.1);
    expect(x.speedOf(e)).toBe(1);
  });

  test('shields absorb first and regenerate after 3 s without hits', () => {
    const g = rich();
    const e = dummy(g, 'shield', 4.5, 2.5, 0, 30);
    expect(e.maxShield).toBeCloseTo(e.maxHp * ENEMIES.shield.shield, 6);
    hurt(g, e, 5);
    expect(e.hp).toBe(e.maxHp);
    expect(e.shield).toBeCloseTo(e.maxShield - 5, 6);
    hurt(g, e, e.shield + 3);
    expect(e.shield).toBe(0);
    expect(e.hp).toBeCloseTo(e.maxHp - 3, 6);
    run(g, 2.5);
    expect(e.shield).toBe(0);
    run(g, 2);
    expect(e.shield).toBeGreaterThan(0);
  });

  test('hits flash the enemy and the flash decays', () => {
    const g = rich();
    const e = dummy(g, 'mite', 4.5, 2.5, 0, 30);
    hurt(g, e, 1);
    expect(e.flash).toBe(1);
    run(g, 0.2);
    expect(e.flash).toBe(0);
  });

  test('splitters release mites where they die', () => {
    const g = rich();
    const e = dummy(g, 'splitter', 4.5, 2.5, 0, 1);
    g.step(1 / 60);
    const n = g.enemies.length;
    hurt(g, e, 1e9);
    g.step(1 / 60);
    const mites = g.enemies.filter((m) => m.type === 'mite');
    expect(g.enemies.length).toBe(n - 1 + ENEMIES.splitter.split);
    expect(mites.length).toBe(ENEMIES.splitter.split);
    for (const m of mites) expect(Math.abs(m.d - e.d)).toBeLessThan(0.5);
  });

  test('menders heal others nearby', () => {
    const g = rich();
    dummy(g, 'healer', 4.5, 2.5, 0, 5);
    const m = dummy(g, 'mite', 4.9, 2.5, 0, 5);
    const far = dummy(g, 'mite', 1.5, 7.5, 0, 5);
    hurt(g, m, m.maxHp / 2);
    hurt(g, far, far.maxHp / 2);
    run(g, 2);
    expect(m.hp).toBeGreaterThan(m.maxHp / 2 + m.maxHp * ENEMIES.healer.heal);   // about four heals in 2 s
    expect(far.hp).toBeCloseTo(far.maxHp / 2, 6);
  });

  test('kills pay gold and xp, play sounds, and big kills get a gold text', () => {
    const r = recorder();
    const g = rich({ fx: r.fx, sfx: r.sfx });
    const small = dummy(g, 'mite', 4.5, 2.5);
    const big = dummy(g, 'brute', 4.5, 2.5);
    const gold = g.gold;
    hurt(g, small, 1e9);
    hurt(g, big, 1e9);
    expect(g.gold).toBeCloseTo(gold + small.gold + big.gold, 6);
    expect(g.xp).toBeCloseTo(small.xp + big.xp, 6);
    expect(r.sounds).toContain('death_stone');
    expect(r.sounds).toContain('death_big_stone');
    expect(r.calls.death).toBe(2);
    expect(r.texts.filter((x) => x.kind === 'gold').length).toBe(1);
    expect(g.stats.kills).toBe(2);
  });

  test('bosses announce themselves and die big', () => {
    const r = recorder();
    const g = rich({ fx: r.fx, sfx: r.sfx });
    const b = dummy(g, 'boss', 4.5, 2.5, 0, 10);
    expect(r.calls.spawn).toBe(1);
    expect(r.sounds).toContain('boss_spawn');
    hurt(g, b, 1e15);
    expect(r.sounds).toContain('boss_die');
    expect(r.calls.shake).toBeGreaterThanOrEqual(2);
    expect(r.calls.blast).toBeGreaterThanOrEqual(1);
  });

  test('damage numbers are rate limited', () => {
    const r = recorder();
    const g = rich({ fx: r.fx });
    for (let i = 0; i < 300; i++) dummy(g, 'brute', 1.5 + (i % 7), 2.5, 0, 1);
    for (let s = 0; s < 60; s++) {
      for (const e of g.enemies.slice(0, 30)) hurt(g, e, e.maxHp * 0.2);
      g.step(1 / 60);
    }
    expect(r.texts.filter((x) => x.kind === 'dmg' || x.kind === 'crit').length).toBeLessThanOrEqual(16);
    expect(r.calls.hit).toBeLessThanOrEqual(55);
  });
});
