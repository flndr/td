// The Colossus (wave 100, and every fifth boss of endless play): three health phases, each a different defence,
// each announced by a 2 s stagger in which it stands still. Tests prove the rules with the written numbers
// (src/rpg/data/enemies/boss-colossus.ts COLOSSUS), not how strong it is.
import { describe, expect, test } from 'bun:test';
import { BOSSES, ENEMIES } from '../src/rpg/data/enemies';
import { COLOSSUS } from '../src/rpg/data/enemies/boss-colossus';
import { ST_REPAIRING, ST_SHIELDED, ST_STAGGERED, ST_WARN, type EnemyView, type FightEvent, type FightTest } from '../src/rpg/sim/contract';
import { ARMOR_FLOOR, REPAIR_CAP, STATUS_RULE } from '../src/rpg/sim/rules';
import { enemy, enemyBench, ofType, run, strike, tower } from '../src/rpg/sim/enemies/core/testkit';
import { campaignWave } from '../src/rpg/sim/waves/index';

const close = (a: number, b: number, rel = 1e-6) => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(b)));
const HP = 100_000;
const B = BOSSES.colossus;

/** A Colossus of HP health on the bench (standing still unless `speed`). */
function colossus(o: { speed?: number } = {}) {
  const { f, rt } = enemyBench();
  const e = enemy(f, 'colossus', 7, { hp: HP, speed: o.speed });
  run(f, 1 / 60);
  return { f, rt, e };
}
/** Takes it just below a health share with hits that ignore its armour (one hit, unless the shield is up). */
function downTo(f: FightTest, e: EnemyView, share: number): FightEvent[] {
  const evs: FightEvent[] = [];
  for (let k = 0; k < 20 && e.hp > share * HP - 1; k++) {
    strike(f, e, e.shield + (e.hp - (share * HP - 1)), { armorIgnore: 1 });
    for (const ev of f.drainEvents()) evs.push({ ...ev });
  }
  return evs;
}
/** Status and speed bits read like the renderer reads them. */
const has = (e: EnemyView, bit: number) => (e.status & bit) !== 0;

describe('the Colossus: data', () => {
  test('a built boss with a name, a line, a rule and three phases with the written numbers', () => {
    expect(B.stub).toBeFalsy();
    expect(ENEMIES.colossus).toBe(B);
    expect(B.family).toBe('boss');
    expect(B.name).toBe('Colossus');
    for (const s of [B.name, B.plural, B.line, B.rule]) { expect(s.length).toBeGreaterThan(3); expect(s).not.toMatch(/—/); }
    expect(B.phases.map((p) => p.at)).toEqual([1, 0.66, 0.33]);
    expect(B.phases.map((p) => p.name)).toEqual(['Plated', 'Shielded', 'Regenerating']);
    for (const p of B.phases) { expect(p.line.length).toBeGreaterThan(10); expect(p.line).not.toMatch(/—/); }
    const [plated, shielded, regen] = B.phases;
    expect(plated.armour).toBe(8);                      // High: 8 reference hits
    expect(plated.shield ?? 0).toBe(0);
    expect(shielded.armour).toBe(0);
    expect(shielded.shield).toBe(0.3);
    expect(shielded.shieldDelay).toBe(2);
    expect(shielded.shieldRegen).toBe(0.2);           // WAVES section D: regrows at 20% a second
    expect(regen.armour).toBe(0);
    expect(regen.shield).toBe(0);
    expect(regen.repair).toBe(0.02);
    expect(B.stagger).toBe(2);
    expect(B.staggerSpeed).toBe(0);                     // it stands still
    expect(B.speed).toBe(COLOSSUS.speed);
    expect(B.abilities.length).toBe(0);                 // nothing that could touch a tower
  });
  test('the generator puts it on wave 100 alone, as a boss without modifiers, with its own health', () => {
    const w = campaignWave(100);
    expect(w.boss?.id).toBe('colossus');
    expect(w.boss?.rank).toBe(1);
    expect(w.boss?.tier).toBe('boss');
    expect(w.boss?.modifiers.length).toBe(0);
    expect(w.boss!.hp).toBeGreaterThan(0);
    for (let n = 1; n < 100; n++) expect(campaignWave(n).boss?.id === 'colossus').toBe(false);
  });
});

describe('the Colossus: phases', () => {
  test('plated: high armour, a hit loses 8 reference hits and keeps at least a quarter; penetration counts', () => {
    const { f, e } = colossus();
    expect(e.phase).toBe(0);
    expect(e.armourHits).toBe(8);
    expect(e.maxShield).toBe(0);
    const A = e.armor;
    expect(A).toBeGreaterThan(0);
    close(strike(f, e, A * 3).dealt, A * 2);
    close(strike(f, e, A).dealt, A * ARMOR_FLOOR);
    close(strike(f, e, A * 0.1).dealt, A * 0.1 * ARMOR_FLOOR);   // a tiny hit keeps its quarter: never immune
    close(strike(f, e, A * 3, { armorIgnore: 0.5 }).dealt, A * 2.5);
    close(strike(f, e, 10, { cause: 'dot' }).dealt, 10);         // lasting damage ignores armour
    expect(e.nextPhaseAt).toBe(0.66);
  });

  test('at 66%: the phase event, the plates go, a shield of 30% of its health, the stagger without invulnerability', () => {
    const { f, e } = colossus();
    const evs = downTo(f, e, 0.66);
    const ph = ofType(evs, 'phase');
    expect(ph.length).toBe(1);
    expect(ph[0].amount).toBe(1);
    expect(ph[0].name).toBe('Shielded');
    expect(ph[0].enemy).toBe(e.id);
    expect(e.phase).toBe(1);
    expect(e.armourHits).toBe(0);
    close(e.maxShield, 0.3 * HP);
    close(e.shield, 0.3 * HP);
    expect(e.nextPhaseAt).toBe(0.33);
    run(f, 1 / 60);
    expect(has(e, ST_STAGGERED)).toBe(true);
    expect(has(e, ST_WARN)).toBe(true);
    expect(has(e, ST_SHIELDED)).toBe(true);
    expect(strike(f, e, 1000).dealt).toBe(1000);            // staggered and still hurt, all of it, by the shield
    close(e.shield, 0.3 * HP - 1000);
  });

  test('the shield regrows only after 2 s without a hit, at 20% of itself a second; lasting damage does not reset it', () => {
    const { f, e } = colossus();
    downTo(f, e, 0.66);
    const S = e.maxShield;
    strike(f, e, S);                                        // the shield is down
    expect(e.shield).toBe(0);
    run(f, 1.5);
    expect(e.shield).toBe(0);                               // the ordinary 1 s is not its rule
    strike(f, e, 1, { cause: 'dot' });                      // a burn tick: the clock keeps running
    run(f, 0.45);
    expect(e.shield).toBe(0);
    run(f, 1.05);                                           // 3 s after the hit: 1 s of regrowth
    close(e.shield, S * COLOSSUS.shieldRegen * 1, 0.05);
    strike(f, e, 1);                                        // a direct hit resets the clock
    const after = e.shield;
    run(f, 1.9);
    close(e.shield, after, 1e-9);
    run(f, 5);
    expect(e.shield).toBe(S);                               // and never above its maximum
  });

  test('at 33%: no shield, no armour, it repairs 2% a second through the cap, never above the 33% line', () => {
    const { f, e } = colossus();
    downTo(f, e, 0.66);
    const evs = downTo(f, e, 0.33);
    expect(ofType(evs, 'phase').map((p) => p.name)).toEqual(['Regenerating']);
    expect(e.phase).toBe(2);
    expect(e.armourHits).toBe(0);
    expect(e.shield).toBe(0);
    expect(e.maxShield).toBe(0);
    expect(e.nextPhaseAt).toBe(0);
    strike(f, e, 0.1 * HP, { armorIgnore: 1 });            // 23% of its health left
    const h0 = e.hp;
    run(f, 2);
    const per = (e.hp - h0) / 2 / HP;
    expect(per).toBeGreaterThan(COLOSSUS.repair * 0.85);
    expect(per).toBeLessThanOrEqual(COLOSSUS.repair + 0.003);
    expect(per).toBeLessThanOrEqual(REPAIR_CAP);
    expect(has(e, ST_REPAIRING)).toBe(true);
    close(e.repair!, COLOSSUS.repair, 0.002);              // the view's repair a second (a share)
    run(f, 30);
    expect(e.hp).toBeLessThanOrEqual(0.33 * HP + 1e-6);    // up to the line, never past it
    run(f, 1);
    expect(e.repair!).toBe(0);                              // at the line it repairs nothing, and the view says so
    expect(has(e, ST_REPAIRING)).toBe(false);
    expect(e.hp).toBeGreaterThan(0.33 * HP - 1);
    expect(e.phase).toBe(2);
  });

  test('one hit across both lines: two phase events in order, ends regenerating without a shield', () => {
    const { f, e } = colossus();
    strike(f, e, 0.8 * HP, { armorIgnore: 1 });
    const ph = ofType(f.drainEvents().map((x) => ({ ...x })), 'phase');
    expect(ph.map((p) => p.amount)).toEqual([1, 2]);
    expect(e.phase).toBe(2);
    expect(e.shield).toBe(0);
    expect(e.armourHits).toBe(0);
    run(f, 10);
    expect(e.hp).toBeLessThanOrEqual(0.33 * HP + 1e-6);
  });

  test('the stagger: it stands still for 2 s at each change, then walks on; never invulnerable', () => {
    const { f, e } = colossus({ speed: 0.5 });
    run(f, 1);
    const walk = e.d;
    run(f, 1);
    close(e.d - walk, 0.5, 0.02);                           // walks before
    downTo(f, e, 0.66);
    const d0 = e.d;
    for (let k = 0; k < 6; k++) {                           // every third of a second of the stagger
      run(f, 0.3);
      expect(e.d).toBe(d0);
      expect(has(e, ST_STAGGERED)).toBe(true);
      expect(f.bossBar!.staggered).toBe(true);
      expect(strike(f, e, 10, { armorIgnore: 1 }).dealt).toBe(10);
    }
    run(f, 0.25);
    expect(has(e, ST_STAGGERED)).toBe(false);
    expect(f.bossBar!.staggered).toBe(false);
    const d1 = e.d;
    run(f, 1);
    expect(e.speed!).toBeGreaterThan(0);
    close(e.d - d1, e.speed!, 0.02);                        // walks again at its own speed (the phase's numbers)
    downTo(f, e, 0.33);
    const d2 = e.d;
    run(f, 1.9);
    expect(e.d).toBe(d2);                                   // the second change stops it too
  });
});

describe('the Colossus: fairness', () => {
  test('no complete immunity at any moment: every hit in every phase and in each stagger keeps at least 12.5%', () => {
    const { f, e } = colossus();
    const probe = () => {
      for (const amount of [1, 50, 5000]) {
        for (const shieldMult of [0.5, 1, 2]) {
          const d = strike(f, e, amount, { shieldMult }).dealt;
          expect(d).toBeGreaterThanOrEqual(amount * 0.125 - 1e-9);
        }
      }
    };
    probe();                                                // plated
    downTo(f, e, 0.66);
    probe();                                                // staggered and shielded
    strike(f, e, e.shield);
    probe();                                                // shield down
    run(f, 3);
    downTo(f, e, 0.33);
    probe();                                                // staggered and regenerating
    run(f, 3);
    probe();
  });

  test('Medics never heal it; its own repair stays at 2% a second with Medics around', () => {
    const { f, e } = colossus();
    for (let k = 0; k < 4; k++) enemy(f, 'medic', 7.1 + 0.1 * k, { hp: 1e9 });
    strike(f, e, 0.1 * HP, { armorIgnore: 1 });
    const h0 = e.hp;
    const evs = run(f, 3);
    expect(e.hp).toBe(h0);                                  // plated: no repair of its own, and no Medic heals it
    expect(ofType(evs, 'heal').filter((x) => x.enemy === e.id).length).toBe(0);
    downTo(f, e, 0.66);
    downTo(f, e, 0.33);
    strike(f, e, 0.1 * HP, { armorIgnore: 1 });
    const h1 = e.hp;
    const evs2 = run(f, 2);
    expect(ofType(evs2, 'heal').filter((x) => x.enemy === e.id).length).toBe(0);
    expect((e.hp - h1) / 2 / HP).toBeLessThanOrEqual(COLOSSUS.repair + 0.003);
  });

  test('it never touches a tower: a tower beside it keeps its numbers through all three phases', () => {
    const { f, e } = colossus();
    const t = tower(f, 'gunner', { level: 10 });
    const before = JSON.stringify(f.tower(t.id)!.sheet.stats);
    const range = f.tower(t.id)!.sheet.stats.range;
    run(f, 1);
    expect(f.tower(t.id)!.target).toBe(e.id);
    downTo(f, e, 0.66);
    run(f, 3);
    downTo(f, e, 0.33);
    run(f, 3);
    const now = f.tower(t.id)!;
    expect(JSON.stringify(now.sheet.stats)).toBe(before);
    expect(now.sheet.stats.range).toBe(range);
    expect(now.target).toBe(e.id);                          // still aiming at it, never re-aimed
  });

  test('status effects follow the boss rule (stuns x0.25, slows x0.35), in every phase', () => {
    const { f, e } = colossus();
    const fx = f as unknown as { stunE(e: unknown, s: number, t: null): number; slowE(e: unknown, share: number, s: number, t: null): void };
    expect(fx.stunE(e, 2, null)).toBeCloseTo(2 * STATUS_RULE.boss.stun, 9);
    fx.slowE(e, 0.4, 2, null);
    expect((e as unknown as { slow: number }).slow).toBeCloseTo(0.4 * STATUS_RULE.boss.slow, 9);
    downTo(f, e, 0.66);
    run(f, 6);                                              // past the stun's pause
    expect(fx.stunE(e, 2, null)).toBeCloseTo(2 * STATUS_RULE.boss.stun, 9);
  });

  test('the boss bar is right at every moment of a whole fight to its death', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'colossus', 1, { hp: HP, speed: 0.05 });
    run(f, 1 / 60);
    expect(f.bossBar).not.toBeNull();
    const bar = f.bossBar!;
    expect(bar.id).toBe('colossus');
    expect(bar.name).toBe('Colossus');
    expect(bar.thresholds).toEqual([1, 0.66, 0.33]);
    let seen = 0, k = 0, paused = [0, 0, 0];
    while (e.alive && k++ < 60 * 60) {
      // about 5% of its health a second; in the shielded and regenerating phases a pause of 3 s once, below 50%
      // and below 25%, so the shield regrows and the repair runs while the bar is read
      const p = e.phase!;
      const pause = p > 0 && e.hp < (p === 1 ? 0.5 : 0.25) * HP && paused[p] < 180;
      if (pause) paused[p]++; else strike(f, e, e.armor + 90);
      f.step();
      if (!e.alive) break;
      const b = f.bossBar!;
      expect(b.enemy).toBe(e.id);
      expect(b.hp).toBe(e.hp);
      expect(b.maxHp).toBe(HP);
      expect(b.shield).toBe(e.shield);
      expect(b.maxShield).toBe(e.maxShield);
      expect(b.phase).toBe(e.phase!);
      expect(b.phaseName).toBe(B.phases[e.phase!].name);
      expect(b.phaseLine).toBe(B.phases[e.phase!].line);
      expect(b.staggered).toBe(has(e, ST_STAGGERED));
      expect(b.guards).toBe(0);
      expect(b.cycle).toBe(-1);                              // phases by health only, no cycle by time
      expect(b.changeIn).toBe(Infinity);
      expect(e.hp).toBeLessThanOrEqual(B.phases[e.phase!].at * HP + 1e-6);
      seen |= 1 << e.phase!;
    }
    expect(seen).toBe(7);
    expect(paused).toEqual([0, 180, 180]);
    expect(e.alive).toBe(false);
    expect(f.stats.leaked).toBe(0);
    run(f, 1 / 60);
    expect(f.bossBar).toBeNull();
  });
});
