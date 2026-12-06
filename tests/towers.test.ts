import { describe, expect, test } from 'bun:test';
import { ENEMIES, SPLASH_SOFTCAP, TOWERS, goldScale } from '../src/config';
import { dummy, givePerk, recorder, rich, run } from './helpers';

describe('towers', () => {
  test('Shooter: instant hits on one target, tracer, sound, recoil, head turns', () => {
    const r = recorder();
    const g = rich({ fx: r.fx, sfx: r.sfx });
    const t = g.build('shooter', 4, 3)!;
    const e = dummy(g, 'mite', 4.5, 2.5, 0, 30);
    const hp = e.hp;
    g.step(1 / 60);
    expect(e.hp).toBeCloseTo(hp - t.s.dmg, 6);
    expect(r.calls.tracer).toBe(1);
    expect(r.sounds).toContain('shooter_stone');
    expect(r.calls.ev_fire).toBe(1);
    expect(t.recoil).toBeGreaterThan(0.8);
    expect(t.angle).toBeCloseTo(-Math.PI / 2, 1);
    const e2 = dummy(g, 'mite', 4.5, 2.5, 0, 30);
    void e2;
    run(g, 1);
    const shots = r.calls.tracer;
    expect(shots).toBeGreaterThanOrEqual(Math.floor(t.s.rate)); // ~rate shots per second
    expect(shots).toBeLessThanOrEqual(Math.ceil(t.s.rate) + 2);
  });

  test('Shooter: Twin-Link hits extra distinct targets', () => {
    const r = recorder();
    const g = rich({ fx: r.fx });
    givePerk(g, 'shooter', 1);
    g.build('shooter', 4, 3);
    const a = dummy(g, 'mite', 4.5, 2.5, 0, 30);
    const b = dummy(g, 'mite', 3.5, 2.5, 0, 30);
    const c = dummy(g, 'mite', 5.5, 2.5, 0, 30);
    g.step(1 / 60);
    expect(r.calls.tracer).toBe(2);
    const hit = [a, b, c].filter((e) => e.hp < e.maxHp).length;
    expect(hit).toBe(2);
    expect(c.hp).toBeLessThan(c.maxHp); // 'first' = furthest along the lane
  });

  test('targeting modes pick first / last / strong', () => {
    const g = rich();
    const t = g.build('shooter', 4, 3)!;
    const back = dummy(g, 'mite', 3.5, 2.5, 0, 30);
    const front = dummy(g, 'mite', 5.5, 2.5, 0, 30);
    const tough = dummy(g, 'brute', 4.5, 2.5, 0, 30);
    g.step(1 / 60);
    expect(front.hp).toBeLessThan(front.maxHp);
    g.setMode(t, 'last'); t.cd = 0;
    g.step(1 / 60);
    expect(back.hp).toBeLessThan(back.maxHp);
    g.setMode(t, 'strong'); t.cd = 0;
    g.step(1 / 60);
    expect(tough.hp).toBeLessThan(tough.maxHp);
  });

  test('Bombard: shell flies, then blasts everything in its radius', () => {
    const r = recorder();
    const g = rich({ fx: r.fx, sfx: r.sfx });
    const t = g.build('bombard', 4, 3)!;
    const a = dummy(g, 'mite', 4.5, 2.5, 0, 30);
    const b = dummy(g, 'mite', 4.0, 2.5, 0, 30);
    const far = dummy(g, 'mite', 1.5, 3.5, 0, 30); // other lane piece, out of blast
    g.step(1 / 60);
    expect(g.shells.length).toBe(1);
    expect(g.shells[0].kind).toBe('bombard');
    expect(a.hp).toBe(a.maxHp);
    run(g, 0.5);
    expect(a.hp).toBeCloseTo(a.maxHp - t.s.dmg, 4);
    expect(b.hp).toBeCloseTo(b.maxHp - t.s.dmg, 4);
    expect(far.hp).toBe(far.maxHp);
    expect(r.calls.blast).toBeGreaterThanOrEqual(1);
    expect(r.sounds).toContain('bombard_stone');
    expect(r.sounds).toContain('bombard_hit_stone');
  });

  test('area damage softens past SPLASH_SOFTCAP targets (sqrt falloff)', () => {
    const g = rich();
    const t = g.build('snare', 4, 3)!;
    const es = Array.from({ length: 20 }, (_, i) => dummy(g, 'mite', 3.0 + i * 0.15, 2.5, 0, 30));
    g.step(1 / 60);
    const n = es.filter((e) => e.hp < e.maxHp).length;
    expect(n).toBeGreaterThan(SPLASH_SOFTCAP);
    for (const e of es) if (e.hp < e.maxHp) expect(e.maxHp - e.hp).toBeCloseTo(t.s.dmg * Math.sqrt(SPLASH_SOFTCAP / n), 4);
  });

  test('Snare: pulses damage and slow on everything in range', () => {
    const r = recorder();
    const g = rich({ fx: r.fx, sfx: r.sfx });
    const t = g.build('snare', 4, 3)!;
    const a = dummy(g, 'mite', 4.5, 2.5, 0, 30);
    const b = dummy(g, 'mite', 3.5, 2.5, 0, 30);
    const boss = dummy(g, 'boss', 5.2, 2.5, 0, 30);
    g.step(1 / 60);
    for (const e of [a, b]) {
      expect(e.hp).toBeCloseTo(e.maxHp - t.s.dmg, 4);
      expect(e.slow).toBeCloseTo(t.s.slow, 6);
      expect(e.slowUntil).toBeCloseTo(g.time + t.s.dur, 6);
    }
    expect(boss.slow).toBeCloseTo(t.s.slow / 2, 6);
    expect(r.calls.ring).toBe(1);
    expect(r.sounds).toContain('snare_stone');
    // no enemies in range: no pulse
    const g2 = rich({ fx: recorder().fx });
    const t2 = g2.build('snare', 4, 3)!;
    g2.step(1 / 60);
    expect(t2.cd).toBe(0);
  });

  test('Storm: chains to nearby enemies with falloff, one bolt with all points', () => {
    const r = recorder();
    const g = rich({ fx: r.fx, sfx: r.sfx });
    const t = g.build('storm', 4, 3)!;
    const e1 = dummy(g, 'mite', 5.5, 2.5, 0, 30);
    const e2 = dummy(g, 'mite', 4.5, 2.5, 0, 30);
    const e3 = dummy(g, 'mite', 3.5, 2.5, 0, 30);
    const lone = dummy(g, 'mite', 1.5, 7.5, 0, 30); // > 1.6 from all
    for (const e of [e1, e2, e3, lone]) e.hp = e.maxHp = 1e9; // a Storm is built with its skipped ages' power
    g.step(1 / 60);
    const d = t.s.dmg;
    expect(e1.hp).toBeCloseTo(e1.maxHp - d, 4);
    expect(e2.hp).toBeCloseTo(e2.maxHp - d * 0.85, 4);
    expect(e3.hp).toBeCloseTo(e3.maxHp - d * 0.85 * 0.85, 4);
    expect(lone.hp).toBe(lone.maxHp);
    expect(r.bolts.length).toBe(1);
    expect(r.bolts[0].length).toBe(8);
    expect(r.sounds).toContain('storm_industrial');
  });

  test('Marksman: beam pierces everything on the line out to full range, nothing beside it', () => {
    const r = recorder();
    const g = rich({ fx: r.fx, sfx: r.sfx });
    const t = g.build('marksman', 4, 4)!;
    const near = dummy(g, 'mite', 4.5, 5.5, 0, 30);
    const far = dummy(g, 'mite', 4.5, 8.5, 0, 30);
    const off = dummy(g, 'mite', 2.5, 8.5, 0, 30);
    for (const e of [near, far, off]) e.hp = e.maxHp = 1e9;
    g.step(1 / 60);
    expect(far.hp).toBeCloseTo(far.maxHp - t.s.dmg, 4);
    expect(near.hp).toBeCloseTo(near.maxHp - t.s.dmg, 4);
    expect(off.hp).toBe(off.maxHp);
    expect(r.calls.beam).toBe(1);
    expect(r.sounds).toContain('marksman_bronze');
    expect(t.charge).toBeLessThan(0.1);
    run(g, 1);
    expect(t.charge).toBeGreaterThan(0.2);
  });

  test('Plague: glob leaves a pool that poisons; poison lingers after leaving', () => {
    const r = recorder();
    const g = rich({ fx: r.fx, sfx: r.sfx });
    const t = g.build('plague', 4, 3)!;
    const e = dummy(g, 'brute', 4.5, 2.5, 0, 30);
    g.step(1 / 60);
    expect(g.shells[0].kind).toBe('plague');
    run(g, 0.5);
    expect(g.zones.length).toBe(1);
    expect(e.poison).toBeCloseTo(t.s.dmg, 6);
    expect(e.poisonUntil).toBeGreaterThan(g.time + 1.5);
    expect(e.hp).toBeLessThan(e.maxHp);
    expect(r.sounds).toContain('plague_medieval');
    g.sell(t);
    run(g, t.s.dur + 0.1);
    expect(g.zones.length).toBe(0); // pools expire
  });

  test('Rally: boosts towers in range; overlapping Rallies do not stack, strongest wins', () => {
    const g = rich();
    const p = g.build('shooter', 4, 3)!;
    const base = { dmg: p.s.dmg, rate: p.s.rate };
    const b1 = g.build('rally', 5, 3)!;
    expect(p.buffed).toBe(true);
    expect(p.s.dmg).toBeCloseTo(base.dmg * (1 + b1.s.buffDmg), 6);
    expect(p.s.rate).toBeCloseTo(base.rate * (1 + b1.s.buffRate), 6);
    const b2 = g.build('rally', 3, 3)!;
    g.upgrade(b2, 0, 3);
    expect(b2.s.buffDmg).toBeGreaterThan(b1.s.buffDmg);
    expect(p.s.dmg).toBeCloseTo(base.dmg * (1 + b2.s.buffDmg), 6);
    expect(p.s.rate).toBeCloseTo(base.rate * (1 + b2.s.buffRate), 6);
    expect(b1.buffed).toBe(false);
    expect(g.dps(b1)).toBe(0);
    g.sell(b1); g.sell(b2);
    expect(p.buffed).toBe(false);
    expect(p.s.dmg).toBeCloseTo(base.dmg, 6);
  });

  test('Treasury: pays income on a timer only after start; Bounty adds kill gold', () => {
    const r = recorder();
    const g = rich({ fx: r.fx, sfx: r.sfx }, 10000);
    const m = g.build('treasury', 0, 13)!;
    const gold0 = g.gold;
    run(g, 6);
    expect(g.gold).toBe(gold0);
    g.start();
    const g1 = g.gold;
    run(g, 1 / m.s.rate + 0.05);
    expect(g.gold).toBeGreaterThanOrEqual(g1 + m.s.income - 1e-9);
    expect(r.sounds).toContain('treasury_stone');
    expect(r.texts.some((x) => x.kind === 'gold')).toBe(true);
    expect(g.dps(m)).toBe(0);
    // bounty
    const h = rich({}, 1e6);
    const mm = h.build('treasury', 0, 13)!;
    h.upgrade(mm, 2, 5);
    expect(mm.s.bounty).toBeCloseTo(0.1, 9);
    const e = dummy(h, 'mite', 4.5, 2.5, 0, 1);
    const before = h.gold;
    (h as unknown as { hurt(e: unknown, d: number, s: null, f: number): void }).hurt(e, 1e9, null, 0);
    expect(h.gold - before).toBeCloseTo(ENEMIES.mite.gold * goldScale(1) * 1.1, 6);
  });

  test('dps is positive for firing towers', () => {
    const g = rich();
    let c = 3;
    for (const id of ['shooter', 'bombard', 'snare', 'storm', 'marksman', 'plague'] as const) {
      const t = g.build(id, c++, 0)!;
      expect(t).not.toBeNull();
      expect(g.dps(t)).toBeGreaterThan(0);
      expect(t.def).toBe(TOWERS[id]);
    }
  });
});
