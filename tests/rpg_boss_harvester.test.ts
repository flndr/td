// The Harvester (today's boss) as the mini-boss of waves 10, 30, 50, 70 and 90 in the new framework: Low armour, the
// boss frame and bar, and from wave 50 the tier and modifiers the generator gives it (Enhanced: Reinforced at 50,
// Elite: Hardened and Regenerative at 70, Champion: Energized, Hardened and Unstoppable at 90), composed by the
// framework's rules. Its data and code are the framework author's; this file only checks them.
import { describe, expect, test } from 'bun:test';
import { MODIFIER_IDS, type ModifierId } from '../src/rpg/contract';
import { BOSSES, MODIFIERS, TIERS } from '../src/rpg/data/enemies';
import { createTestFight, loadFight } from '../src/rpg/sim/fight';
import type { EnemyView, FightSave, FightTest } from '../src/rpg/sim/contract';
import { ARMOR_FLOOR, REPAIR_CAP, STATUS_RULE } from '../src/rpg/sim/rules';
import { compose, modMask } from '../src/rpg/sim/enemies/core/compose';
import { enemy, enemyBench, ofType, run, strike, tower } from '../src/rpg/sim/enemies/core/testkit';
import { campaignWave } from '../src/rpg/sim/waves/index';

const close = (a: number, b: number, rel = 1e-6) => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(b)));
const H = BOSSES.harvester;
const WAVES = [10, 30, 50, 70, 90] as const;
/** What the generator gives it (WAVES.md section D, the owner's decisions). */
const WANT: Record<number, { tier: string; mods: ModifierId[] }> = {
  10: { tier: 'boss', mods: [] },
  30: { tier: 'boss', mods: [] },
  50: { tier: 'enhanced', mods: ['reinforced'] },
  70: { tier: 'elite', mods: ['hardened', 'regenerative'] },
  90: { tier: 'champion', mods: ['energized', 'hardened', 'unstoppable'] },
};

/** A fight at wave w - 1 that sends wave w; everything but the boss dies at once; returns when the boss walks. */
function bossOf(w: number): { f: FightTest; e: EnemyView } {
  const sv = (createTestFight({ seed: 5 }) as unknown as { save(): FightSave }).save();
  const f = loadFight({ ...sv, wave: w - 1, started: true }, { mechanics: [] }) as FightTest;
  for (let k = 0; k < 60 * 300; k++) {
    f.step();
    f.drainEvents();
    for (const e of f.enemies) {
      if (!e.alive) continue;
      if (e.arch === 'harvester' && f.wave === w) return { f, e };
      f.strike!(e, 1e15);
    }
  }
  throw new Error(`no Harvester on wave ${w}`);
}
const has = (mask: number, id: ModifierId) => (mask & (1 << MODIFIER_IDS.indexOf(id))) !== 0;

describe('the Harvester: data', () => {
  test('a built boss: Low armour, one phase, no stagger, no abilities, the boss frame', () => {
    expect(H.stub).toBeFalsy();
    expect(H.family).toBe('boss');
    expect(H.name).toBe('Harvester');
    expect(H.armour).toBe(1);                          // Low: one reference hit
    expect(H.shield).toBe(0);
    expect(H.repair).toBe(0);
    expect(H.phases.length).toBe(1);
    expect(H.phases[0].at).toBe(1);
    expect(H.stagger).toBe(0);
    expect(H.abilities.length).toBe(0);
    for (const s of [H.name, H.plural, H.line, H.rule, H.phases[0].line]) expect(s).not.toMatch(/—/);
  });
  test('the generator: the Harvester on 10, 30, 50, 70, 90 and nowhere else, with its tier and modifiers', () => {
    for (let n = 1; n <= 100; n++) {
      const b = campaignWave(n).boss;
      expect(b?.id === 'harvester').toBe((WAVES as readonly number[]).includes(n));
    }
    for (const w of WAVES) {
      const b = campaignWave(w).boss!;
      expect(b.tier).toBe(WANT[w].tier as typeof b.tier);
      expect([...b.modifiers].sort()).toEqual([...WANT[w].mods].sort());
      expect(b.rank).toBe(1);
      expect(b.hp).toBeGreaterThan(0);
      expect(b.guards.length).toBe(0);
    }
    for (let n = 101; n <= 200; n++) expect(campaignWave(n).boss?.id === 'harvester').toBe(false);   // retired after 90
  });
});

describe('the Harvester in real waves', () => {
  const seen = new Map<number, { f: FightTest; e: EnemyView }>();
  const at = (w: number) => { if (!seen.has(w)) seen.set(w, bossOf(w)); return seen.get(w)!; };

  for (const w of WAVES) {
    test(`wave ${w}: the generator's health, Low armour plus its modifiers, the bar`, () => {
      const { f, e } = at(w);
      const spec = campaignWave(w).boss!;
      const want = WANT[w];
      close(e.maxHp, spec.hp);
      expect(e.mods).toBe(modMask(want.mods));
      for (const m of want.mods) { expect(MODIFIERS[m].stub).toBeFalsy(); expect(has(e.mods!, m)).toBe(true); }
      const c = compose(H, 'normal', modMask(want.mods));
      expect(e.armourHits).toBe(1 + (want.mods.includes('hardened') ? MODIFIERS.hardened.armour! : 0));
      expect(e.armourHits).toBe(c.armour);
      close(e.maxShield, (want.mods.includes('energized') ? MODIFIERS.energized.shield! : 0) * e.maxHp);
      expect((e as unknown as { statusTime: number }).statusTime).toBe(1);
      expect((e as unknown as { slowPower: number }).slowPower).toBe(want.mods.includes('unstoppable') ? MODIFIERS.unstoppable.slowPower! : 1);
      const bar = f.bossBar!;
      expect(bar).not.toBeNull();
      expect(bar.enemy).toBe(e.id);
      expect(bar.id).toBe('harvester');
      expect(bar.name).toBe('Harvester');
      expect(bar.thresholds).toEqual([1]);
      expect(bar.phase).toBe(0);
      expect(bar.phaseName).toBe('Harvester');
      expect(bar.phaseLine).toBe(H.phases[0].line);
      expect(bar.hp).toBe(e.hp);
      expect(bar.maxHp).toBe(e.maxHp);
      expect(bar.shield).toBe(e.shield);
      expect(bar.maxShield).toBe(e.maxShield);
      expect(bar.guards).toBe(0);
      expect(bar.staggered).toBe(false);
    });
  }

  test('Low armour on every wave: a hit loses one reference hit (three when Hardened), keeps at least a quarter', () => {
    for (const w of WAVES) {
      const { f, e } = at(w);
      strike(f, e, e.shield + 1, { armorIgnore: 1 });   // take the shield (Energized at 90) off first
      const A = e.armor;
      expect(A).toBeGreaterThan(0);
      close(strike(f, e, A * 3).dealt, A * 2);
      close(strike(f, e, A * 0.5).dealt, A * 0.5 * ARMOR_FLOOR);
    }
  });

  test('wave 70: Regenerative repairs 1.5% a second through the cap; wave 90: the Energized shield comes back after 1 s', () => {
    const r = at(70);
    strike(r.f, r.e, r.e.maxHp * 0.2, { armorIgnore: 1 });
    const h0 = r.e.hp;
    run(r.f, 2);
    const per = (r.e.hp - h0) / 2 / r.e.maxHp;
    expect(per).toBeGreaterThan(0.015 * 0.85);
    expect(per).toBeLessThanOrEqual(0.015 + 0.002);
    expect(per).toBeLessThanOrEqual(REPAIR_CAP);
    const c = at(90);
    strike(c.f, c.e, c.e.maxShield);
    expect(c.e.shield).toBe(0);
    run(c.f, 0.9);
    expect(c.e.shield).toBe(0);
    run(c.f, 1.2);
    expect(c.e.shield).toBeGreaterThan(0);
  });

  test('wave 90: the boss rule with Unstoppable on top: stuns x0.25, slows x0.35 x0.5', () => {
    const { f, e } = at(90);
    const fx = f as unknown as { stunE(e: unknown, s: number, t: null): number; slowE(e: unknown, share: number, s: number, t: null): void };
    expect(fx.stunE(e, 2, null)).toBeCloseTo(2 * STATUS_RULE.boss.stun, 9);
    fx.slowE(e, 0.4, 2, null);
    expect((e as unknown as { slow: number }).slow).toBeCloseTo(0.4 * STATUS_RULE.boss.slow * 0.5, 9);
  });

  test('the tier shows on the board and the bar (Enhanced 50, Elite 70, Champion 90), drawn bigger', () => {
    for (const w of [50, 70, 90]) {
      const { f, e } = at(w);
      expect(e.tier).toBe(WANT[w].tier as never);
      expect(f.bossBar!.tier).toBe(WANT[w].tier as never);
      close(e.r, H.radius * TIERS[WANT[w].tier as 'enhanced'].size);
    }
    for (const w of [10, 30]) {
      const { f, e } = at(w);
      expect(e.tier).toBe('normal');
      expect(f.bossBar!.tier).toBe('normal');
      close(e.r, H.radius);
    }
  });
});

describe('the Harvester: fairness', () => {
  test('Medics never heal it, it never touches a tower, no hit is ever fully absorbed', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'harvester', 7, { hp: 100_000, tier: 'champion', mods: ['energized', 'hardened', 'unstoppable'] });
    const t = tower(f, 'gunner', { level: 10 });
    const before = JSON.stringify(f.tower(t.id)!.sheet.stats);
    for (let k = 0; k < 4; k++) enemy(f, 'medic', 7.1 + 0.1 * k, { hp: 1e9 });
    strike(f, e, e.shield + 20_000, { armorIgnore: 1 });
    const h0 = e.hp;
    const evs = run(f, 3);
    expect(ofType(evs, 'heal').filter((x) => x.enemy === e.id).length).toBe(0);
    expect(e.hp).toBeLessThanOrEqual(h0);
    expect(JSON.stringify(f.tower(t.id)!.sheet.stats)).toBe(before);
    for (const amount of [1, 30, 3000]) expect(strike(f, e, amount).dealt).toBeGreaterThanOrEqual(amount * 0.125 - 1e-9);
  });
});
