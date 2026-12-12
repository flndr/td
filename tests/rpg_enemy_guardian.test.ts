// The Guardian (support family): its data, its plating and shield, and its protective field, proved as rules
// (ENEMIES_BUILD.md, "How to test"): who gets the field and who does not, that fields never add up, that a hit
// always keeps the framework's floor, that the field ends with the Guardian and stays behind when an enemy walks out,
// targeting, and that it never touches a tower. Numbers are read from the data. Owner: support.
import { describe, expect, test } from 'bun:test';
import { ENEMIES } from '../src/rpg/data/enemies';
import { ARMOUR } from '../src/rpg/data/enemies/kit';
import { ST_PROTECTED, type EnemyView, type FightTest, type TowerView } from '../src/rpg/sim/contract';
import { ARMOR_FLOOR, PROTECT_CAP, SHIELD } from '../src/rpg/sim/rules';
import { enemy, enemyBench, ofType, run, strike, tower } from '../src/rpg/sim/enemies/core/testkit';

const DEF = ENEMIES.guardian;
const AURA = DEF.abilities.find((a) => a.id === 'protect')!;
const P = { radius: AURA.radius as number, share: AURA.share as number };
/** The longest the core lets protection outlive its refresh (the 'protect' ability refreshes every 0.25 s for 0.3 s). */
const LAPSE = 0.3;
const close = (a: number, b: number, rel = 1e-6) => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(b)));
const isProtected = (e: EnemyView) => (e.status & ST_PROTECTED) !== 0;

describe('the Guardian: data', () => {
  test('the written numbers, a player-facing name, line and rule', () => {
    expect(DEF.stub).toBeFalsy();
    expect(DEF.family).toBe('support');
    expect(DEF.support).toBe(true);
    expect(DEF.hp).toBe(2);
    expect(DEF.speed).toBe(0.7);
    expect(DEF.armour).toBe(ARMOUR.medium);
    expect(ARMOUR.medium).toBe(4);
    expect(DEF.shield).toBe(0.5);
    expect(DEF.repair).toBe(0);
    expect(P).toEqual({ radius: 1.5, share: 0.3 });
    expect(DEF.name).toBe('Guardian');
    expect(DEF.plural).toBe('Guardians');
    for (const s of [DEF.line, DEF.rule]) { expect(s.length).toBeGreaterThan(10); expect(s).not.toMatch(/—/); }
    expect(DEF.rule).toContain('1.5 tiles');
    expect(DEF.rule).toContain('30%');
  });

  test('spawned: a shield of half its health, 4 reference hits of plating, the field in its view', () => {
    const { f } = enemyBench();
    const g = enemy(f, 'guardian', 7);
    run(f, 0.05);
    close(g.maxShield, 0.5 * g.maxHp);
    expect(g.shield).toBe(g.maxShield);
    expect(g.armourHits).toBe(4);
    expect(g.protectGives).toBe(P.share);
    expect(g.protectRadius).toBe(P.radius);
    expect(g.protectGets).toBe(0);                                       // alone: nobody protects it
  });

  test('the shield takes a hit first and armour does not; on health a hit loses 4 reference hits; the shield comes back', () => {
    const { f } = enemyBench();
    const g = enemy(f, 'guardian', 7, { hp: 1e9 });
    const A = g.armor;
    expect(A).toBeGreaterThan(0);
    close(strike(f, g, 100).dealt, 100);                                 // on the shield: no armour, no protection of its own
    strike(f, g, g.shield + 1);                                          // the shield is down (the rest reaches health)
    expect(g.shield).toBe(0);
    close(strike(f, g, A * 3).dealt, A * 2);                             // 4 reference hits off
    close(strike(f, g, A).dealt, A * ARMOR_FLOOR);                       // never below a quarter
    run(f, SHIELD.delay + 0.2);
    expect(g.shield).toBeGreaterThan(0);
  });
});

describe('the Guardian: its field', () => {
  test('an enemy within 1.5 tiles takes 30% less from a real tower; the view says who gets it', () => {
    const measure = (withGuardian: boolean) => {
      const { f } = enemyBench();
      const t = tower(f, 'gunner');
      const e = enemy(f, 'grunt', 7.4, { hp: 1e9 });
      if (withGuardian) enemy(f, 'guardian', 6.6, { hp: 1e9 });
      const evs = run(f, 2).filter((ev) => (ev.type === 'hit' || ev.type === 'crit') && ev.enemy === e.id && ev.tower === t.id);
      expect(evs.length).toBeGreaterThan(5);
      return { per: evs.reduce((a, ev) => a + ev.amount, 0) / evs.length, e };
    };
    const plain = measure(false), guarded = measure(true);
    close(guarded.per, plain.per * (1 - P.share), 1e-6);
    expect(isProtected(guarded.e)).toBe(true);
    expect(guarded.e.protectGets).toBe(P.share);
    expect(isProtected(plain.e)).toBe(false);
  });

  test('never the Guardian itself; never beyond 1.5 tiles', () => {
    const { f } = enemyBench();
    const g = enemy(f, 'guardian', 7, { hp: 1e9 });
    const far = enemy(f, 'grunt', 7 + P.radius + ENEMIES.grunt.radius + 0.05, { hp: 1e9 });
    const near = enemy(f, 'grunt', 7 + P.radius - 0.05, { hp: 1e9 });
    run(f, 0.1);
    expect(g.protectGets).toBe(0);
    close(strike(f, g, 100).dealt, 100);
    expect(isProtected(far)).toBe(false);
    close(strike(f, far, 100).dealt, 100);
    expect(isProtected(near)).toBe(true);
    close(strike(f, near, 100).dealt, 100 * (1 - P.share));
  });

  test('two Guardians overlap without adding up, and each covers the other only by its own 30%', () => {
    const { f } = enemyBench();
    const a = enemy(f, 'guardian', 6.6, { hp: 1e9 });
    const b = enemy(f, 'guardian', 7.4, { hp: 1e9 });
    const e = enemy(f, 'grunt', 7, { hp: 1e9 });
    run(f, 0.1);
    expect(e.protectGets).toBe(P.share);
    close(strike(f, e, 100).dealt, 100 * (1 - P.share));                // 30%, not 60% or 51%
    close(strike(f, a, 100).dealt, 100 * (1 - P.share));                // on its shield: the other's field only
    close(strike(f, b, 100).dealt, 100 * (1 - P.share));
  });

  test("the Overlord's field and a Guardian's: the strongest counts, never the sum; all protection at most 50%", () => {
    const { f } = enemyBench();
    enemy(f, 'guardian', 6.6, { hp: 1e9 });
    // the Overlord's field as the brief writes it (30% within 2.5 tiles), on a stand-in until the boss is built
    enemy(f, 'grunt', 8.8, { hp: 1e9, abilities: [{ id: 'protect', radius: 2.5, share: 0.3 }] });
    const e = enemy(f, 'grunt', 7, { hp: 1e9 });
    run(f, 0.1);
    close(strike(f, e, 100).dealt, 70);
    enemy(f, 'grunt', 7.2, { hp: 1e9, abilities: [{ id: 'protect', radius: 2, share: 0.9 }] });   // anything stronger is capped
    run(f, 0.3);
    close(strike(f, e, 100).dealt, 100 * (1 - PROTECT_CAP));
  });

  test('no complete immunity: a protected, plated enemy still takes at least the floor of every hit', () => {
    const { f } = enemyBench();
    enemy(f, 'guardian', 6.6, { hp: 1e9 });
    enemy(f, 'guardian', 7.4, { hp: 1e9 });
    enemy(f, 'grunt', 7.2, { hp: 1e9, abilities: [{ id: 'protect', radius: 2, share: 0.9 }] });    // the most there can be
    const bw = enemy(f, 'bulwark', 7, { hp: 1e9 });
    run(f, 0.1);
    const floor = ARMOR_FLOOR * (1 - PROTECT_CAP);                      // 12.5%
    expect(floor).toBe(0.125);
    for (const amount of [1, bw.armor * 0.5, bw.armor * 2, bw.armor * 10]) {
      const d = strike(f, bw, amount).dealt;
      expect(d).toBeGreaterThan(0);
      expect(d).toBeGreaterThanOrEqual(amount * floor * (1 - 1e-9));
    }
  });

  test('the field ends with the Guardian: at its next refresh, at most 0.3 s after its death', () => {
    const { f } = enemyBench();
    const g = enemy(f, 'guardian', 6.6, { hp: 100 });
    const e = enemy(f, 'grunt', 7.2, { hp: 1e9 });
    run(f, 0.1);
    expect(isProtected(e)).toBe(true);
    expect(strike(f, g, 1e9).killed).toBe(true);
    let ticks = 0;
    while (ticks < 60 && strike(f, e, 100).dealt < 100 - 1e-9) { f.step(); f.drainEvents(); ticks++; }
    expect(ticks).toBeLessThanOrEqual(Math.ceil(LAPSE * 60));
    run(f, 1 / 60);
    expect(isProtected(e)).toBe(false);
    expect(e.protectGets).toBe(0);
    run(f, 2);
    close(strike(f, e, 100).dealt, 100);                                // and it never comes back
  });

  test('it does not follow an enemy out of its reach', () => {
    const { f } = enemyBench();
    const g = enemy(f, 'guardian', 4, { hp: 1e9 });
    const e = enemy(f, 'grunt', 4.5, { hp: 1e9, speed: 1 });
    run(f, 0.1);
    close(strike(f, e, 100).dealt, 70);                                 // walking inside the field
    let k = 0;
    while (e.d - g.d <= P.radius + e.r && k++ < 600) { f.step(); f.drainEvents(); }
    expect(e.d - g.d).toBeGreaterThan(P.radius + e.r);                   // out of reach now
    run(f, LAPSE + 1 / 60);
    expect(isProtected(e)).toBe(false);
    close(strike(f, e, 100).dealt, 100);
  });
});

describe('the Guardian and the towers', () => {
  test('the Support targeting mode picks a Guardian (or a Medic) before others, the furthest along first', () => {
    const { f } = enemyBench();
    const t = tower(f, 'gunner');
    const lead = enemy(f, 'grunt', 7.6, { hp: 1e9 });
    const big = enemy(f, 'bulwark', 7.4, { hp: 3e9 });
    const g = enemy(f, 'guardian', 6.6, { hp: 1e9 });
    const m = enemy(f, 'medic', 6.4, { hp: 1e9 });
    expect(f.setTargeting(t.id, 'support').ok).toBe(true);
    run(f, 0.3);
    expect(f.tower(t.id)!.target).toBe(g.id);
    strike(f, g, 1e12);
    run(f, 0.3);
    expect(f.tower(t.id)!.target).toBe(m.id);
    strike(f, m, 1e12);
    run(f, 0.3);
    expect(f.tower(t.id)!.target).toBe(lead.id);                        // none left: First
    void big;
  });

  test('it never touches a tower: the sheet, the mode and the aim stay as they were', () => {
    const snap = (f: FightTest, t: TowerView) => {
      const v = f.tower(t.id)!;
      return JSON.stringify({ stats: v.sheet.stats, targeting: v.targeting, level: v.level, c: v.c, r: v.r });
    };
    const { f } = enemyBench();
    const t = tower(f, 'gunner', { level: 10 });
    const before = snap(f, t);
    const e = enemy(f, 'grunt', 7.4, { hp: 1e9 });
    enemy(f, 'guardian', 6.8, { hp: 1e9 });
    enemy(f, 'guardian', 7.0, { hp: 1e9 });
    const evs = run(f, 4);
    expect(isProtected(e)).toBe(true);
    expect(ofType(evs, 'hit').filter((ev) => ev.tower === t.id).length).toBeGreaterThan(0);
    expect(snap(f, t)).toBe(before);
    expect(f.tower(t.id)!.target).toBe(e.id);
  });
});
