// The Medic (support family): its data and its repair, proved as rules (ENEMIES_BUILD.md, "How to test"): whom it
// picks, how far it reaches, the one cap on repair, death, the elements' heal cut, targeting, and that it never
// touches a tower. Numbers are read from the data, so the tests hold whatever the numbers become. Owner: support.
import { describe, expect, test } from 'bun:test';
import { ENEMIES } from '../src/rpg/data/enemies';
import { ST_REPAIRING, type EnemyView, type FightTest, type TowerView } from '../src/rpg/sim/contract';
import { REPAIR_CAP, ELEMENT_LIMITS as LIM } from '../src/rpg/sim/rules';
import { alive, enemy, enemyBench, ofType, run, strike, tower } from '../src/rpg/sim/enemies/core/testkit';
import type { CoreEnemy } from '../src/rpg/sim/elements/core/engine';
import { coreOf, elementBench, probe, skip } from '../src/rpg/sim/elements/core/testkit';

const DEF = ENEMIES.medic;
const HEAL = DEF.abilities.find((a) => a.id === 'heal')!;
const P = { radius: HEAL.radius as number, every: HEAL.every as number, share: HEAL.share as number, targets: HEAL.targets as number };
const close = (a: number, b: number, rel = 1e-6) => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(b)));
/** Hurts e down to `share` of its health (no armour, no shield on these). */
const hurtTo = (f: FightTest, e: EnemyView, share: number) => { strike(f, e, e.hp - share * e.maxHp, { cause: 'dot' }); };

describe('the Medic: data', () => {
  test('the written numbers, a player-facing name, line and rule', () => {
    expect(DEF.stub).toBeFalsy();
    expect(DEF.family).toBe('support');
    expect(DEF.support).toBe(true);
    expect(DEF.hp).toBe(0.8);
    expect(DEF.speed).toBe(1);
    expect(DEF.armour).toBe(0);
    expect(DEF.shield).toBe(0);
    expect(DEF.repair).toBe(0);
    expect(P).toEqual({ radius: 1.5, every: 1, share: 0.1, targets: 4 });
    expect(DEF.name).toBe('Medic');
    expect(DEF.plural).toBe('Medics');
    for (const s of [DEF.line, DEF.rule]) { expect(s.length).toBeGreaterThan(10); expect(s).not.toMatch(/—/); }
    expect(DEF.rule).toContain('4 most hurt');
    expect(DEF.rule).toContain('1.5 tiles');
    expect(DEF.rule).toContain('10%');
  });
});

describe('the Medic: whom it repairs', () => {
  test('the 4 most hurt within 1.5 tiles, by 10% of THEIR health; never itself, never a boss, never beyond its reach', () => {
    const { f } = enemyBench();
    const m = enemy(f, 'medic', 7, { hp: 1000 });
    hurtTo(f, m, 0.1);                                                   // the most hurt of all: never itself
    // six Grunts in reach, hurt from 10% to 60%
    const ds = [6.2, 6.5, 6.8, 7.2, 7.5, 7.8];
    const gs = ds.map((d, i) => { const g = enemy(f, 'grunt', d, { hp: 1000 }); hurtTo(f, g, 0.9 - 0.1 * i); return g; });
    const boss = enemy(f, 'harvester', 7.1, { hp: 1000 });
    hurtTo(f, boss, 0.05);                                               // a boss, more hurt than all: never
    const far = enemy(f, 'grunt', 7 - (P.radius + ENEMIES.grunt.radius + 0.05), { hp: 1000 });
    hurtTo(f, far, 0.05);                                                // just beyond its reach: never
    const before = [...gs, boss, far, m].map((e) => e.hp);
    const evs = run(f, P.every + 0.05);                                  // exactly one pulse (the first comes within 1 s)
    const gain = [...gs, boss, far, m].map((e, i) => e.hp - before[i]);
    for (let i = 0; i < 2; i++) expect(gain[i]).toBe(0);                 // the two least hurt: not picked
    for (let i = 2; i < 6; i++) close(gain[i], P.share * gs[i].maxHp);   // the four most hurt: 10% of their health
    expect(gain[6]).toBe(0);                                             // the boss
    expect(gain[7]).toBe(0);                                             // beyond 1.5 tiles
    expect(gain[8]).toBe(0);                                             // itself
    const heals = ofType(evs, 'heal');
    expect(heals.length).toBe(P.targets);
    for (const h of heals) { expect(h.x1).toBe(m.x); expect(h.y1).toBe(m.y); }  // the board draws a beam from the Medic
    expect(new Set(heals.map((h) => h.enemy))).toEqual(new Set(gs.slice(2).map((g) => g.id)));
  });

  test('the views: the repaired ones show it (ST_REPAIRING, repair a second) right after a pulse', () => {
    const { f } = enemyBench();
    enemy(f, 'medic', 7, { hp: 1000 });
    const g = enemy(f, 'grunt', 7.3, { hp: 1000 });
    hurtTo(f, g, 0.5);
    let healed = false;
    for (let k = 0; k < 90 && !healed; k++) { f.step(); healed = f.drainEvents().some((ev) => ev.type === 'heal' && ev.enemy === g.id); }
    expect(healed).toBe(true);
    f.step();
    expect(g.status & ST_REPAIRING).toBeTruthy();
    expect(g.repair).toBeGreaterThan(0);
    expect(g.repair).toBeLessThanOrEqual(REPAIR_CAP);
  });

  test('just inside its reach counts; an enemy at full health is skipped and its place goes to the next', () => {
    const { f } = enemyBench();
    enemy(f, 'medic', 7, { hp: 1000 });
    const inside = enemy(f, 'grunt', 7 + P.radius - 0.05, { hp: 1000 });
    hurtTo(f, inside, 0.95);
    const full = enemy(f, 'grunt', 7.1, { hp: 1000 });
    const h0 = inside.hp;
    run(f, P.every + 0.05);
    close(inside.hp - h0, Math.min(P.share * 1000, 1000 - h0));
    expect(full.hp).toBe(1000);                                          // never above full
  });

  test('it repairs every second, not more often', () => {
    const { f } = enemyBench();
    enemy(f, 'medic', 7, { hp: 1000 });
    const g = enemy(f, 'grunt', 7.3, { hp: 1e6 });
    hurtTo(f, g, 0.1);
    const evs = run(f, 5 * P.every + 0.02);
    const n = ofType(evs, 'heal').length;
    expect(n).toBeGreaterThanOrEqual(5);
    expect(n).toBeLessThanOrEqual(6);
  });
});

describe('the Medic: bounded', () => {
  test('four Medics around one enemy give no more than the one cap (10% of its health a second)', () => {
    const { f } = enemyBench();
    const g = enemy(f, 'grunt', 7, { hp: 1e5 });
    for (const d of [6.4, 6.8, 7.2, 7.6]) enemy(f, 'medic', d, { hp: 1e9 });
    hurtTo(f, g, 0.01);
    run(f, 2);                                                           // the bucket that starts full is spent
    const h0 = g.hp, W = 5;
    run(f, W);
    const gain = g.hp - h0;
    expect(g.hp).toBeLessThan(g.maxHp);                                  // still hurt: the cap, not full health, bounds it
    expect(gain).toBeLessThanOrEqual(REPAIR_CAP * g.maxHp * (W + 1));    // at most one second's worth held over (four
    expect(gain).toBeGreaterThan(REPAIR_CAP * g.maxHp * (W - 1.5));      // Medics alone would give 40% a second)
  });

  test('its own regeneration counts in the same cap (a Revenant among four Medics)', () => {
    const { f } = enemyBench();
    const r = enemy(f, 'revenant', 7, { hp: 1e5 });
    for (const d of [6.4, 6.8, 7.2, 7.6]) enemy(f, 'medic', d, { hp: 1e9 });
    hurtTo(f, r, 0.01);
    run(f, 2);
    const h0 = r.hp, W = 6;
    run(f, W);
    expect(r.hp - h0).toBeLessThanOrEqual(REPAIR_CAP * r.maxHp * (W + 1));
  });

  test('a dead Medic repairs nothing', () => {
    const { f } = enemyBench();
    const m = enemy(f, 'medic', 7, { hp: 100 });
    const g = enemy(f, 'grunt', 7.3, { hp: 1000 });
    hurtTo(f, g, 0.5);
    expect(strike(f, m, 1e9).killed).toBe(true);                         // before its first pulse (at 0.5 s or later)
    const h0 = g.hp;
    const evs = run(f, 3 * P.every);
    expect(g.hp).toBe(h0);
    expect(ofType(evs, 'heal').length).toBe(0);
    expect(alive(f, 'medic').length).toBe(0);
  });

  test("the elements' heal cut (Radiation) cuts what a Medic gives", () => {
    const { f, t } = elementBench({ element: 'radiation' });
    (f.tower(t.id) as unknown as { pausedUntil: number }).pausedUntil = 1e9;   // held: it only contaminates by hand
    const g = enemy(f, 'grunt', 7, { hp: 1e6 });
    enemy(f, 'medic', 7.3, { hp: 1e9 });
    hurtTo(f, g, 0.1);
    const mul = () => coreOf(f).healMul(g as unknown as CoreEnemy);
    const ticks = Math.round(LIM.tick * 60) + 1;
    probe(f, t, (ctx) => ctx.apply(g, 100));
    skip(f, ticks);
    expect(mul()).toBeLessThan(1);
    let seen = 0;
    for (let k = 0; k < 150; k++) {
      if (k % 20 === 0) probe(f, t, (ctx) => ctx.apply(g, 1));          // keep it contaminated
      f.step();
      for (const ev of f.drainEvents()) {
        if (ev.type !== 'heal' || ev.enemy !== g.id) continue;
        seen++;
        close(ev.amount, P.share * g.maxHp * mul(), 1e-3);               // 10% of its health x the cut
        expect(ev.amount).toBeLessThan(P.share * g.maxHp * 0.999);
      }
    }
    expect(seen).toBeGreaterThanOrEqual(1);
  });
});

describe('the Medic and the towers', () => {
  test('the Support targeting mode picks a Medic before others; First when none is in reach', () => {
    const { f } = enemyBench();
    const t = tower(f, 'gunner');
    const lead = enemy(f, 'grunt', 7.4, { hp: 1e9 });
    const big = enemy(f, 'bulwark', 7.2, { hp: 1e9 });
    const m = enemy(f, 'medic', 6.6, { hp: 1e9 });
    expect(f.setTargeting(t.id, 'support').ok).toBe(true);
    run(f, 0.3);
    expect(f.tower(t.id)!.target).toBe(m.id);
    strike(f, m, 1e12);
    run(f, 0.3);
    expect(f.tower(t.id)!.target).toBe(lead.id);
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
    const g = enemy(f, 'grunt', 7.4, { hp: 1e9 });
    for (const d of [6.8, 7.0, 7.2]) enemy(f, 'medic', d, { hp: 1e9 });
    hurtTo(f, g, 0.3);
    const evs = run(f, 4);
    expect(ofType(evs, 'heal').length).toBeGreaterThan(0);
    expect(snap(f, t)).toBe(before);
    expect(f.tower(t.id)!.target).toBe(g.id);                            // First: it still aims where it chose
    for (const ev of ofType(evs, 'heal')) expect(ev.tower).toBe(-1);
  });
});
