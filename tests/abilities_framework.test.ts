// The ability framework: registry, generated data, card templates, statuses, and the harness itself.
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FAMILY_ABILITIES, TIERS, type TierId } from '../src/data/abilities';
import { FAMILY_MODULES, buildHooks, hasTier, ownedTiers } from '../src/abilities/registry';
import { EMPTY_HOOKS } from '../src/abilities/api';
import { cardLine, evalExpr } from '../src/abilities/cards';
import * as St from '../src/abilities/statuses';
import { FAMILIES, FAMILY_IDS, formName, worldAgeOfWave, isAgeBossWave, facing8 } from '../src/data/ages';
import { generate } from '../scripts/gen-abilities';
import { harness } from './harness';
import { FREEZE_IMMUNE, FREEZE_TIME } from '../src/config';

describe('generated data and registry', () => {
  test('src/data/abilities.ts is up to date with abilities.json', () => {
    const cur = readFileSync(join(import.meta.dir, '../src/data/abilities.ts'), 'utf8');
    expect(cur).toBe(generate());
  });
  test('111 tiers, every one registered in its family module in path order', () => {
    expect(Object.keys(TIERS).length).toBe(111);
    for (const f of FAMILY_IDS) {
      const m = FAMILY_MODULES[f];
      expect(m.family).toBe(f);
      for (let p = 0; p < 3; p++) {
        expect(m.paths[p].map((t) => t.id)).toEqual([...FAMILY_ABILITIES[f].paths[p].tiers]);
        expect(m.paths[p].length).toBe(FAMILIES[f].picks);
      }
    }
  });
  test('ages data: forms, first ages, picks', () => {
    expect(FAMILIES.storm.firstAge).toBe(3);
    expect(FAMILIES.storm.forms.map((x) => x.name)).toEqual(['Lightning Cage', 'Arc Projector', 'Storm Lattice']);
    expect(formName('shooter', 1)).toBe('Archer Tower');
    expect(FAMILIES.plague.picks).toBe(4);
    expect(FAMILIES.marksman.buildPick).toBe(true);
    expect(FAMILIES.shooter.buildPick).toBe(false);
    expect([1, 30, 31, 150, 151, 400].map(worldAgeOfWave)).toEqual([0, 0, 1, 4, 5, 5]);
    expect([10, 30, 150, 180].map(isAgeBossWave)).toEqual([false, true, true, false]);
    expect([0, Math.PI / 2, Math.PI, -Math.PI / 2].map(facing8)).toEqual([0, 2, 4, 6]);
  });
  test('buildHooks: no tiers -> EMPTY_HOOKS; stub tiers -> no hook lists', () => {
    expect(buildHooks({ type: 'shooter', paths: [0, 0, 0] })).toBe(EMPTY_HOOKS);
    const h = buildHooks({ type: 'shooter', paths: [2, 1, 0] });
    expect(ownedTiers('shooter', [2, 1, 0])).toEqual(['shooter.volley.1', 'shooter.volley.2', 'shooter.hailstorm.1']);
    expect(hasTier({ type: 'shooter', paths: [2, 1, 0] }, 'shooter.volley.2')).toBe(true);
    expect(hasTier({ type: 'shooter', paths: [2, 1, 0] }, 'shooter.volley.3')).toBe(false);
    expect(h.listensDeaths).toBe(false);
  });
});

describe('card number templates', () => {
  test('expressions', () => {
    const v = { dmg: 10, rate: 2, multi: 1, crit: 0.25, buffRate: 0.5 };
    expect(evalExpr('2+multi', v)).toBe(3);
    expect(evalExpr('0.6*range', v)).toBeNaN();
    expect(evalExpr('3*dmg', v)).toBe(30);
    expect(evalExpr('crit%+40', v)).toBe(65);
    expect(evalExpr('3/(1+buffRate)', v)).toBe(2);
    expect(cardLine('shooter.volley.1', { multi: 0 })).toBe('Targets 1 → 2');
  });
  test('every template renders with stats-only vars (unknown extras render as ?)', () => {
    const vars: Record<string, number> = {
      dmg: 10, rate: 2, range: 2.4, crit: 0.1, radius: 1, slow: 0.35, dur: 1.6, chain: 4, width: 0.4, multi: 0,
      buffDmg: 0.2, buffRate: 0.1, income: 10, bounty: 0, critMul: 2.5,
    };
    for (const id of Object.keys(TIERS) as TierId[]) expect(typeof cardLine(id, vars)).toBe('string');
  });
});

describe('shared statuses', () => {
  test('slow: strongest wins, equal extends, weaker waits; bosses half; cap 85%', () => {
    const h = harness();
    const e = h.enemy('mite', { d: 3 });
    St.slow(e, 0.3, 1, null, h.ctx);
    St.slow(e, 0.2, 5, null, h.ctx);
    expect(e.slow).toBe(0.3); expect(e.slowUntil).toBeCloseTo(1);
    St.slow(e, 0.3, 2, null, h.ctx);
    expect(e.slowUntil).toBeCloseTo(2);
    St.slow(e, 0.99, 1, null, h.ctx);
    expect(e.slow).toBe(0.85);
    const b = h.enemy('boss', { d: 3 });
    St.slow(b, 0.6, 1, null, h.ctx);
    expect(b.slow).toBeCloseTo(0.3);
    St.slow(b, 0.6, 1, null, h.ctx, 1);
    expect(b.slow).toBeCloseTo(0.6);
  });
  test('freeze gate: no bosses, immunity, live cap', () => {
    const h = harness();
    const e = h.enemy('mite', { d: 3 });
    expect(St.freeze(e, h.ctx)).toBe(true);
    expect(St.freeze(e, h.ctx)).toBe(false);
    h.ctx.time = FREEZE_TIME + FREEZE_IMMUNE - 0.01;
    expect(St.freeze(e, h.ctx)).toBe(false);
    h.ctx.time = FREEZE_TIME + FREEZE_IMMUNE + 0.01;
    h.ctx.full = true;
    expect(St.freeze(e, h.ctx)).toBe(false);
    h.ctx.full = false;
    expect(St.freeze(e, h.ctx)).toBe(true);
    expect(St.freeze(h.enemy('boss', { d: 3 }), h.ctx)).toBe(false);
  });
  test('exposed caps at 50% and multiplies damage; cracked strips armour; shred adds to 50%', () => {
    const h = harness();
    const t = h.tower('shooter');
    const e = h.enemy('brute', { d: 3, hp: 1000, armor: 4 });
    St.expose(e, 0.9, 4, h.ctx);
    expect(e.exposed).toBe(0.5);
    St.crack(e, 1, 4, h.ctx);
    expect(St.armorNow(e, h.ctx.time)).toBe(0);
    expect(h.hit(t, e, 10)).toBeCloseTo(15);
    const f = h.enemy('brute', { d: 4, armor: 4 });
    for (let i = 0; i < 20; i++) St.shred(f, 0.05, St.SHRED_CAP, 3, h.ctx);
    expect(f.cracked).toBeCloseTo(0.5);
  });
  test('shove: budget per life, one push per 0.25 s, max 1 tile, never toward the exit, nothing at the cap', () => {
    const h = harness();
    const e = h.enemy('mite', { d: 5 });
    expect(St.shove(e, -1, h.ctx)).toBe(0);
    expect(St.shove(e, 3, h.ctx)).toBe(1);
    expect(St.shove(e, 0.5, h.ctx)).toBe(0);
    h.ctx.time += 0.3;
    expect(St.shove(e, 1, h.ctx)).toBe(1);
    h.ctx.time += 0.3;
    expect(St.shove(e, 1, h.ctx)).toBe(0); // budget 2.0 spent
    const b = h.enemy('boss', { d: 5 });
    expect(St.shove(b, 1, h.ctx)).toBeCloseTo(0.6);
    h.ctx.full = true;
    expect(St.shove(h.enemy('mite', { d: 5 }), 1, h.ctx)).toBe(0);
  });
  test('gilded kill-gold multiplier caps at x4 with the toll; poison and burn', () => {
    const h = harness();
    const e = h.enemy('mite', { d: 3 });
    St.gild(e, 1, 3, h.ctx);
    expect(St.killGoldMul(e, 1, h.ctx.time)).toBe(2);
    expect(St.killGoldMul(e, 2, h.ctx.time)).toBe(4);
    expect(St.killGoldMul(e, 3, h.ctx.time)).toBe(4);
    St.poison(e, 5, 2, null, h.ctx);
    St.poison(e, 3, 8, null, h.ctx);
    expect(e.poison).toBe(5); expect(e.poisonUntil).toBeCloseTo(8);
    St.burn(e, 100, 10, null, h.ctx);
    expect(e.burn).toBe(30);
  });
});

describe('harness', () => {
  test('drives hooks of a tier defined at test time', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [1, 0, 0], at: [2, 3] });
    const e = h.enemy('mite', { x: 2.5, y: 2.5, hp: 100 });
    expect(h.fire(t)).toBe(true);
    expect(e.hp).toBeLessThan(100);
    // a hook installed ad hoc (as a family module would) runs on the next recompute, after the tier's own
    const impl = FAMILY_MODULES.shooter.paths[0][0];
    const base = t.s.multi;
    const n0 = t.hk.stats?.length ?? 0;
    const saved = impl.hooks.stats;
    (impl.hooks as { stats?: unknown }).stats = (tt: never, s: { multi: number }, c: never) => {
      if (saved) (saved as unknown as (a: never, b: unknown, c: never) => void)(tt, s, c);
      s.multi += 5;
    };
    try {
      h.recompute();
      expect(t.s.multi).toBe(base + 5);
      expect(t.hk.stats?.length).toBe(Math.max(1, n0));
    } finally {
      (impl.hooks as { stats?: unknown }).stats = saved;
      h.recompute();
    }
    expect(t.s.multi).toBe(base);
  });
});
