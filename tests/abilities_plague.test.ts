// Plague abilities (src/abilities/plague.ts) through the stand-alone harness. The harness has no pools of its
// own, so `pool()` and `tickPools()` below play the core's landPool / zoneStep: a 'pool' zone of the tower and
// the zoneTick hooks every 0.25 s with the enemies inside. Behaviour and ratios, not balance numbers.
import { describe, expect, test } from 'bun:test';
import { harness, type Harness } from './harness';
import { num } from '../src/abilities/define';
import { plagueState } from '../src/abilities/plague';
import * as St from '../src/abilities/statuses';
import { EF_CARRIER } from '../src/data/marks';
import type { SimEnemy, SimTower, SimZone } from '../src/abilities/api';

type Paths = [number, number, number];
const AT: [number, number] = [4, 3]; // (4.5, 3.5): the lane runs along y = 2.5 for d = 4..9 just above it

function plagueTower(h: Harness, paths: Paths, o: { at?: [number, number]; lv?: Paths; mode?: 'first' | 'strong' | 'last' } = {}): SimTower {
  return h.tower('plague', { paths, at: o.at ?? AT, lv: o.lv, mode: o.mode });
}
/** A pool of t at lane distance d, as the core's landPool makes it. */
function pool(h: Harness, t: SimTower, d: number): SimZone {
  const z = h.ctx.zone(t, 'cloud');
  const p = h.ctx.path.at(d, 0, { x: 0, y: 0, hx: 0, hy: 1 });
  Object.assign(z, {
    kind: 'pool', x: p.x, y: p.y, x1: p.x, y1: p.y, r: t.s.radius, r0: t.s.radius, born: h.ctx.time,
    until: h.ctx.time + t.s.dur, dps: t.s.dmg, base: t.s.dmg, tick: 0, d: -1, inside: 0, follow: null,
  });
  return z;
}
/** The core's zoneStep for pools: drop expired ones, then poison + zoneTick hooks with the enemies inside. */
function tickPools(h: Harness): void {
  for (let i = h.zones.length - 1; i >= 0; i--) {
    const z = h.zones[i];
    if (z.kind !== 'pool') continue;
    if (h.ctx.time >= z.until) { h.zones.splice(i, 1); continue; }
    const buf: SimEnemy[] = [];
    const n = h.ctx.query(z.x, z.y, z.r, true, buf);
    for (let k = 0; k < n; k++) St.poison(buf[k], z.base, z.src.s.linger ?? 2, z.src, h.ctx);
    if (z.src.hk.zoneTick) for (const f of z.src.hk.zoneTick) f(z.src, z, buf, n, h.ctx);
  }
}
/** Steps `seconds` in 0.25 s chunks with pool ticks in between. */
function run(h: Harness, seconds: number): void {
  for (let s = 0; s < seconds - 1e-9; s += 0.25) { h.step(0.25); tickPools(h); }
}
const carriers = (h: Harness) => plagueState(h.ctx).n;
const zonesOf = (h: Harness, kind: string) => h.zones.filter((z) => z.kind === kind);
function crowd(h: Harness, n: number, d0 = 5, gap = 0.3, type: 'brute' | 'mite' | 'shield' | 'boss' = 'brute'): SimEnemy[] {
  const out: SimEnemy[] = [];
  for (let i = 0; i < n; i++) out.push(h.enemy(type, { d: d0 + i * gap, hp: 1e6 }));
  return out;
}

// ======================================================================================== A. Carrier
describe('A1 Patient Zero', () => {
  test('every 2.5 s its target becomes a carrier whose cloud poisons enemies near it with full poison', () => {
    const h = harness();
    const t = plagueTower(h, [1, 0, 0]);
    const [a, b] = [h.enemy('brute', { d: 6, hp: 1e6 }), h.enemy('brute', { d: 6.5, hp: 1e6 })];
    h.step(2.4);
    expect(carriers(h)).toBe(0);
    expect(t.meter).toBeGreaterThan(0.9);
    h.step(0.2);
    expect(carriers(h)).toBe(1);
    expect(a.eflags & EF_CARRIER || b.eflags & EF_CARRIER).toBeTruthy();
    expect(zonesOf(h, 'cloud').length).toBe(1);
    expect(h.fx.count('ability_plague.carrier.1')).toBe(1);
    h.step(0.3);
    expect(St.isPoisoned(a, h.ctx.time) && St.isPoisoned(b, h.ctx.time)).toBe(true);
    expect(a.poison).toBeCloseTo(t.s.dmg);
    expect(a.poisonSrc).toBe(t);
  });
  test('the cloud follows the carrier and ends after 6 s (flag cleared, zone removed)', () => {
    const h = harness();
    plagueTower(h, [1, 0, 0]);
    const e = h.enemy('brute', { d: 6, hp: 1e6 });
    h.step(2.55);
    const z = zonesOf(h, 'cloud')[0];
    e.x += 0.3;
    h.step(1 / 60);
    expect(z.x).toBeCloseTo(e.x);
    expect(z.follow).toBe(e);
    // the same target is refreshed at the next infection, so move it out of range to let it run out
    e.x = 40; e.y = 40;
    h.step(6.1);
    expect(e.eflags & EF_CARRIER).toBe(0);
    expect(zonesOf(h, 'cloud').length).toBe(0);
  });
  test('timer runs only while a wave is on the board; no target: no carrier', () => {
    const h = harness();
    plagueTower(h, [1, 0, 0]);
    h.ctx.waveActive = false;
    h.enemy('brute', { d: 6, hp: 1e6 });
    h.step(5);
    expect(carriers(h)).toBe(0);
    const h2 = harness();
    plagueTower(h2, [1, 0, 0]);
    h2.step(5);
    expect(carriers(h2)).toBe(0);
  });
  test('at most 3 carriers per tower; strong targeting picks the toughest', () => {
    const h = harness();
    const t = plagueTower(h, [1, 0, 0], { mode: 'strong' });
    const es = crowd(h, 8);
    const big = h.enemy('brute', { d: 5.1, hp: 5e6 });
    h.step(2.55);
    expect(big.eflags & EF_CARRIER).toBeTruthy();
    // stretch every carrier's time so the cap, not the expiry, is what limits them
    for (let k = 0; k < 6; k++) { h.step(2.5); const S = plagueState(h.ctx); for (let i = 0; i < S.n; i++) S.cUntil[i] = h.ctx.time + 100; }
    expect(carriers(h)).toBe(3);
    expect(es.concat(big).filter((e) => e.eflags & EF_CARRIER).length).toBe(3);
    expect(zonesOf(h, 'cloud').length).toBe(3);
    expect(plagueState(h.ctx).cT.filter((x) => x === t).length).toBe(3);
  });
  test('at most 24 carriers on the board', () => {
    const h = harness();
    const ts: SimTower[] = [];
    const modes = ['first', 'last', 'strong'] as const;
    for (let i = 0; i < 12; i++) ts.push(plagueTower(h, [1, 0, 0], { at: [2 + (i % 6), i < 6 ? 1 : 3], mode: modes[i % 3] }));
    crowd(h, 60, 4.2, 0.08);
    for (let k = 0; k < 8; k++) { h.step(2.5); const S = plagueState(h.ctx); for (let i = 0; i < S.n; i++) S.cUntil[i] = h.ctx.time + 100; }
    expect(carriers(h)).toBe(24);
    expect(h.enemies.filter((e) => e.eflags & EF_CARRIER).length).toBe(24);
    expect(zonesOf(h, 'cloud').length).toBe(24);
  });
  test('selling removes its carriers and clouds', () => {
    const h = harness();
    const t = plagueTower(h, [1, 0, 0]);
    const e = h.enemy('brute', { d: 6, hp: 1e6 });
    h.step(2.55);
    expect(carriers(h)).toBe(1);
    for (const f of t.hk.sold!) f(t, h.ctx);
    expect(carriers(h)).toBe(0);
    expect(e.eflags & EF_CARRIER).toBe(0);
    expect(zonesOf(h, 'cloud').length).toBe(0);
  });
});

describe('A2 Long Rot', () => {
  test('linger 2 s -> 8 s, also for carrier clouds', () => {
    const h = harness();
    expect(plagueTower(h, [0, 0, 0]).s.linger).toBe(2);
    const t = plagueTower(h, [2, 0, 0], { at: [4, 3] });
    expect(t.s.linger).toBe(num('plague.carrier.2', 'linger'));
    const e = h.enemy('brute', { d: 6, hp: 1e6 });
    h.step(2.6);
    expect(e.poisonUntil - h.ctx.time).toBeGreaterThan(7.5);
    // a pool of a Long Rot tower poisons with an 8 s linger (the core reads s.linger)
    const p = pool(h, t, 7);
    const o = h.enemy('mite', { d: 7, hp: 1e6 });
    tickPools(h);
    expect(o.poisonUntil - h.ctx.time).toBeCloseTo(8);
    expect(p.kind).toBe('pool');
  });
});

describe('A3 Delirium', () => {
  test('enemies poisoned by it stumble now and then, at most once per 0.6 + 2 s', () => {
    const h = harness();
    const t = plagueTower(h, [3, 0, 0]);
    h.ctx.waveActive = false; // keep Patient Zero out of it
    const es = crowd(h, 40, 4, 0.1, 'mite');
    const starts = new Map<SimEnemy, number[]>();
    for (let s = 0; s < 30 * 60; s++) {
      for (const e of es) {
        St.poison(e, t.s.dmg, 2, t, h.ctx);
        const prev = e.stumbleUntil;
        if (prev > 0 && !starts.get(e)?.includes(prev)) starts.set(e, [...(starts.get(e) ?? []), prev]);
      }
      h.step(1 / 60);
    }
    const all = [...starts.values()];
    const total = all.reduce((a, l) => a + l.length, 0);
    // 15%/s with 2.6 s between stumbles: roughly 0.1 per enemy-second; 40 enemies x 30 s -> ~100
    expect(total).toBeGreaterThan(40);
    expect(total).toBeLessThan(200);
    for (const l of all) for (let i = 1; i < l.length; i++) expect(l[i] - l[i - 1]).toBeGreaterThanOrEqual(0.6 + 2 - 1e-6);
  });
  test('no bosses, not when poisoned by another tower, not with the push budget spent (live cap: see limits)', () => {
    const h = harness();
    const t = plagueTower(h, [3, 0, 0]);
    const other = plagueTower(h, [0, 0, 0], { at: [6, 3] });
    h.ctx.waveActive = false;
    const boss = h.enemy('boss', { d: 5, hp: 1e7 });
    const foreign = h.enemy('mite', { d: 5.5, hp: 1e6 });
    const spent = h.enemy('mite', { d: 6, hp: 1e6 });
    spent.pushed = St.pushBudget(spent);
    for (let s = 0; s < 40 * 4; s++) {
      St.poison(boss, t.s.dmg, 2, t, h.ctx); St.poison(spent, t.s.dmg, 2, t, h.ctx);
      St.poison(foreign, t.s.dmg, 2, other, h.ctx);
      h.step(0.25);
    }
    expect(boss.stumbleUntil).toBe(0);
    expect(foreign.stumbleUntil).toBe(0);
    expect(spent.stumbleUntil).toBe(0);
  });
});

describe('A4 Pandemic', () => {
  test('a carrier that dies passes the disease to the nearest enemy within 2 tiles for time left + 3 s', () => {
    const h = harness();
    const t = plagueTower(h, [4, 0, 0]);
    const a = h.enemy('brute', { d: 7.5, hp: 100 }); // furthest along: the first target
    const near = h.enemy('mite', { d: 7, hp: 1e6 });
    h.enemy('mite', { d: 6, hp: 1e6 });
    h.step(2.55);
    expect(a.eflags & EF_CARRIER).toBeTruthy();
    expect(zonesOf(h, 'cloud')[0].r).toBeCloseTo(num('plague.carrier.4', 'radius'));
    const left = plagueState(h.ctx).cUntil[0] - h.ctx.time;
    h.hit(t, a, 1e3);
    expect(a.alive).toBe(false);
    h.step(1 / 60);
    expect(near.eflags & EF_CARRIER).toBeTruthy();
    expect(a.eflags & EF_CARRIER).toBe(0);
    expect(plagueState(h.ctx).cUntil[0] - h.ctx.time).toBeCloseTo(left + 3, 1);
    expect(zonesOf(h, 'cloud')[0].follow).toBe(near);
    expect(h.fx.count('ability_plague.carrier.4')).toBe(1);
  });
  test('no jump without Pandemic, for a leaked carrier, or with nobody within 2 tiles', () => {
    for (const c of ['nopan', 'leak', 'alone'] as const) {
      const h = harness();
      const t = plagueTower(h, [c === 'nopan' ? 3 : 4, 0, 0]);
      const a = h.enemy('brute', { d: 7.5, hp: 100 });
      const b = h.enemy('mite', { d: 6.6, hp: 1e6 });
      if (c === 'alone') { b.x = 30; b.y = 30; }
      h.step(2.55);
      expect(a.eflags & EF_CARRIER).toBeTruthy();
      if (c === 'leak') a.alive = false; else h.hit(t, a, 1e3);
      h.step(1 / 60);
      expect(carriers(h)).toBe(0);
      expect(b.eflags & EF_CARRIER).toBe(0);
      expect(zonesOf(h, 'cloud').length).toBe(0);
    }
  });
  test('up to 5 carriers per tower; jumps never land on another carrier and are budgeted per step', () => {
    const h = harness();
    const t = plagueTower(h, [4, 0, 0]);
    const es = crowd(h, 12, 4.5, 0.4);
    for (let k = 0; k < 8; k++) { h.step(2.5); const S = plagueState(h.ctx); for (let i = 0; i < S.n; i++) S.cUntil[i] = h.ctx.time + 100; }
    expect(carriers(h)).toBe(5);
    // kill all five carriers at once: each passes on to a distinct non-carrier
    for (const e of es) if (e.eflags & EF_CARRIER) h.hit(t, e, 1e7);
    h.step(1 / 60);
    const now = es.filter((e) => e.alive && e.eflags & EF_CARRIER);
    expect(now.length).toBe(carriers(h));
    expect(carriers(h)).toBeLessThanOrEqual(5);
    expect(carriers(h)).toBeGreaterThan(0);
    expect(new Set(plagueState(h.ctx).cE.slice(0, carriers(h))).size).toBe(carriers(h));
  });
});

// ======================================================================================== B. Flood
describe('B1 Flood', () => {
  test('rate x0.35, pool radius x2, life x3, poison x1.25', () => {
    const h = harness();
    const a = plagueTower(h, [0, 0, 0]);
    const b = plagueTower(h, [0, 1, 0], { at: [6, 3] });
    expect(b.s.rate / a.s.rate).toBeCloseTo(0.35);
    expect(b.s.radius / a.s.radius).toBeCloseTo(2);
    expect(b.s.dur / a.s.dur).toBeCloseTo(3);
    expect(b.s.dmg / a.s.dmg).toBeCloseTo(1.25);
  });
});

describe('B2 Creeping Slick', () => {
  test('its pools crawl toward the entrance at 0.35 tiles/s and stop at the lane start', () => {
    const h = harness();
    const t = plagueTower(h, [0, 2, 0]);
    const z = pool(h, t, 8);
    const x0 = z.x;
    tickPools(h);
    expect(z.d).toBeCloseTo(8, 0);
    const d0 = z.d;
    h.step(2);
    expect(d0 - z.d).toBeCloseTo(0.7, 1);
    expect(z.x).toBeLessThan(x0);
    const far = pool(h, t, 0.5);
    far.until = 1e9; z.until = 1e9;
    run(h, 4);
    expect(far.d).toBe(0);
  });
  test('pools of a tower without it stay put; two of its pools that meet merge into one', () => {
    const h = harness();
    const still = plagueTower(h, [0, 1, 0], { at: [6, 3] });
    const s = pool(h, still, 8);
    const t = plagueTower(h, [0, 2, 0]);
    const a = pool(h, t, 6);
    const b = pool(h, t, 6 + t.s.radius * 0.8);
    b.until += 3;
    const sx = s.x;
    run(h, 0.5);
    expect(s.x).toBe(sx);
    const live = h.zones.filter((z) => z.kind === 'pool' && z.src === t);
    expect(live.length).toBe(1);
    expect(live[0].until).toBeCloseTo(b.until);
    expect(a.until <= h.ctx.time || b.until <= h.ctx.time || a === b).toBe(true);
    // three in a row collapse into one, the widest survives
    const c1 = pool(h, t, 8), c2 = pool(h, t, 8.3), c3 = pool(h, t, 8.6);
    c2.r *= 1.5;
    run(h, 0.5);
    const left = [c1, c2, c3].filter((z) => h.zones.includes(z));
    expect(left).toEqual([c2]);
  });
});

describe('B3 Corpse Bloom', () => {
  test('each death inside grows the pool by 6% of its start radius and +0.5 s life, capped', () => {
    const h = harness();
    const t = plagueTower(h, [0, 3, 0]);
    const z = pool(h, t, 7);
    tickPools(h);
    const r0 = z.r0, u0 = z.until;
    const e = h.enemy('mite', { d: z.d, hp: 10 });
    h.hit(t, e, 100);
    h.flushDeaths();
    expect(z.r).toBeCloseTo(r0 * 1.06);
    expect(z.until).toBeCloseTo(u0 + 0.5);
    expect(h.fx.count('ability_plague.flood.3')).toBe(1);
    // outside the pool: nothing; leaked: nothing
    const out = h.enemy('mite', { d: z.d + 3, hp: 10 });
    h.hit(t, out, 100);
    const leak = h.enemy('mite', { d: z.d, hp: 10 });
    leak.alive = false;
    h.deferred.push(leak);
    h.flushDeaths();
    expect(z.r).toBeCloseTo(r0 * 1.06);
    for (let i = 0; i < 100; i++) { const k = h.enemy('mite', { d: z.d, hp: 1 }); h.hit(t, k, 10); }
    h.flushDeaths();
    expect(z.r).toBeCloseTo(r0 * 2.5);
    expect(z.until - h.ctx.time).toBeLessThanOrEqual(15 + 1e-9);
  });
});

describe('B4 Bog', () => {
  test('enemies in its pools are Slowed 35% (bosses half); a busy pool does not dry, up to 20 s', () => {
    const h = harness();
    const t = plagueTower(h, [0, 4, 0]);
    const z = pool(h, t, 7);
    const e = h.enemy('mite', { d: 7, hp: 1e9 });
    const b = h.enemy('boss', { d: 7.1, hp: 1e9 });
    tickPools(h);
    expect(e.slow).toBeCloseTo(0.35);
    expect(b.slow).toBeCloseTo(0.175);
    expect(z.inside).toBe(2);
    run(h, 30);
    expect(h.zones.includes(z)).toBe(false);
    expect(h.ctx.time - z.born).toBeGreaterThan(19);
    expect(z.until - z.born).toBeLessThanOrEqual(20 + 1e-9);
  });
  test('an empty pool dries on time; nothing slowed at the live cap', () => {
    const h = harness();
    const t = plagueTower(h, [0, 4, 0]);
    const z = pool(h, t, 7);
    const u = z.until;
    run(h, 2);
    expect(z.until).toBe(u);
    const e = h.enemy('mite', { d: 7, hp: 1e9 });
    h.ctx.full = true;
    tickPools(h);
    expect(e.slow).toBe(0);
  });
});

// ======================================================================================== C. Corrosion
describe('C1 Acid Bath', () => {
  test('poisoned by it: Cracked 100% (armour 0), shields drained twice as fast; stops after the poison', () => {
    const h = harness();
    const t = plagueTower(h, [0, 0, 1]);
    const e = h.enemy('brute', { d: 7, hp: 1000, armor: 5 });
    const s = h.enemy('shield', { d: 7.5, hp: 1000 });
    const hp0 = s.hp, sh0 = s.shield;
    expect(sh0).toBeGreaterThan(0);
    St.poison(e, t.s.dmg, 1, t, h.ctx);
    St.poison(s, 4, 1, t, h.ctx);
    h.step(0.02);
    expect(St.isCracked(e, h.ctx.time)).toBe(true);
    expect(St.armorNow(e, h.ctx.time)).toBe(0);
    h.step(0.5);
    // 3 sweeps x 4/s x 0.25 s of extra shield damage, no health lost
    expect(sh0 - s.shield).toBeCloseTo(3 * 4 * 0.25 * (num('plague.corrosion.1', 'shield_mul') - 1), 3);
    expect(s.hp).toBe(hp0);
    h.step(1.5);
    expect(St.isCracked(e, h.ctx.time)).toBe(false);
  });
  test('poison from another tower does not crack', () => {
    const h = harness();
    plagueTower(h, [0, 0, 1]);
    const o = plagueTower(h, [0, 0, 0], { at: [6, 3] });
    const e = h.enemy('brute', { d: 7, hp: 1000, armor: 5 });
    St.poison(e, 5, 3, o, h.ctx);
    h.step(1);
    expect(St.isCracked(e, h.ctx.time)).toBe(false);
  });
});

describe('C2 Build-up', () => {
  test('+50% of the base per second poisoned, x4 at most, back to the base after the poison ends', () => {
    const h = harness();
    const t = plagueTower(h, [0, 0, 2]);
    const e = h.enemy('brute', { d: 7, hp: 1e9 });
    const base = t.s.dmg;
    St.poison(e, base, 1, t, h.ctx);
    for (let i = 0; i < 8; i++) { h.step(0.25); St.poison(e, base, 1, t, h.ctx); }
    expect(e.poison / base).toBeGreaterThan(1.8);
    expect(e.poison / base).toBeLessThan(2.1);
    for (let i = 0; i < 40; i++) { h.step(0.25); St.poison(e, base, 1, t, h.ctx); }
    expect(e.poison / base).toBeCloseTo(4);
    h.step(2);
    St.poison(e, base, 1, t, h.ctx);
    expect(e.poison).toBe(base);
  });
});

describe('C3 Wither', () => {
  test('max health shrinks 5%/s to 60% (bosses 80%), health clamped, permanent', () => {
    const h = harness();
    const t = plagueTower(h, [0, 0, 3]);
    const e = h.enemy('brute', { d: 7, hp: 1000 });
    const b = h.enemy('boss', { d: 7.5, hp: 1000 });
    for (let i = 0; i < 4; i++) { St.poison(e, 0.01, 3, t, h.ctx); St.poison(b, 0.01, 3, t, h.ctx); h.step(1); }
    expect(e.maxHp / e.maxHp0).toBeCloseTo(0.8, 1);
    expect(e.hp).toBeLessThanOrEqual(e.maxHp);
    for (let i = 0; i < 20; i++) { St.poison(e, 0.01, 3, t, h.ctx); St.poison(b, 0.01, 3, t, h.ctx); h.step(1); }
    expect(e.maxHp / e.maxHp0).toBeCloseTo(0.6);
    expect(b.maxHp / b.maxHp0).toBeCloseTo(0.8);
    expect(e.hp).toBeCloseTo(e.maxHp);
    h.step(5);
    expect(e.maxHp / e.maxHp0).toBeCloseTo(0.6);
  });
});

describe('C4 Miasma', () => {
  test('one permanent cloud per tower (radius 1.7, scaled by the Pool track) poisoning at 1.5x; it keeps throwing', () => {
    const h = harness();
    const t = plagueTower(h, [0, 0, 4]);
    let m = zonesOf(h, 'miasma');
    expect(m.length).toBe(1);
    expect(m[0].r).toBeCloseTo(1.7);
    expect(m[0].until).toBe(Infinity);
    const inside = h.enemy('brute', { d: 6.5, hp: 1e9 }); // (5.9, 2.5): 1.7 from (4.5, 3.5)
    const outside = h.enemy('brute', { d: 10, hp: 1e9 });
    h.step(0.3);
    expect(inside.poisonSrc).toBe(t);
    expect(inside.poison).toBeGreaterThanOrEqual(t.s.dmg * 1.5 - 1e-9);
    expect(St.isPoisoned(outside, h.ctx.time)).toBe(false);
    h.step(30);
    expect(zonesOf(h, 'miasma').length).toBe(1);
    expect(h.fire(t)).toBe(true); // still throws (no family fire: the core lob)
    const u = plagueTower(h, [0, 0, 4], { at: [10, 6], lv: [0, 0, 5] });
    h.step(0.3);
    m = zonesOf(h, 'miasma');
    expect(m.length).toBe(2);
    expect(m.find((z) => z.src === u)!.r).toBeCloseTo(1.7 * Math.pow(1.08, 5));
    for (const f of t.hk.sold!) f(t, h.ctx);
    h.towers.splice(h.towers.indexOf(t), 1);
    h.step(0.3);
    expect(zonesOf(h, 'miasma').map((z) => z.src)).toEqual([u]);
  });
  test('a tower that loses the tier (pick changed) loses the cloud', () => {
    const h = harness();
    const t = plagueTower(h, [0, 0, 4]);
    expect(zonesOf(h, 'miasma').length).toBe(1);
    t.paths = [1, 0, 3];
    h.recompute();
    h.step(0.3);
    expect(zonesOf(h, 'miasma').length).toBe(0);
  });
});

// ======================================================================================== builds and limits
describe('builds', () => {
  function scene(paths: Paths) {
    const h = harness();
    const t = plagueTower(h, paths);
    const es = crowd(h, 20, 4.2, 0.2);
    const z = pool(h, t, 6);
    return { h, t, es, z };
  }
  test('pure Carrier (4-0-0): walking clouds spread lingering poison, stumbles happen', () => {
    const { h, t, es } = scene([4, 0, 0]);
    run(h, 12);
    expect(carriers(h)).toBeGreaterThan(0);
    expect(carriers(h)).toBeLessThanOrEqual(5);
    expect(es.filter((e) => e.poisonSrc === t && e.poisonUntil - h.ctx.time > 6).length).toBeGreaterThan(3);
    expect(es.some((e) => e.stumbleUntil > 0)).toBe(true);
  });
  test('pure Flood (0-4-0): one big creeping bog that holds while busy; no carriers', () => {
    const { h, t, es, z } = scene([0, 4, 0]);
    expect(t.s.radius).toBeCloseTo(t.def.base.radius * 2);
    run(h, 3);
    expect(carriers(h)).toBe(0);
    expect(z.d).toBeLessThan(6);
    expect(es.some((e) => e.slow > 0)).toBe(true);
  });
  test('pure Corrosion (0-0-4): miasma, cracked, built-up and withered enemies', () => {
    const { h, t, es } = scene([0, 0, 4]);
    run(h, 8);
    const hit = es.filter((e) => e.poisonSrc === t);
    expect(hit.length).toBeGreaterThan(0);
    expect(hit.every((e) => St.isCracked(e, h.ctx.time))).toBe(true);
    expect(Math.max(...hit.map((e) => e.poison)) / t.s.dmg).toBeGreaterThan(2);
    expect(hit.some((e) => e.maxHp < e.maxHp0)).toBe(true);
  });
  test('The Fog (2-0-2): carriers spread poison that cracks and builds up for 8 s after', () => {
    const { h, t, es } = scene([2, 0, 2]);
    run(h, 6);
    const hit = es.filter((e) => e.poisonSrc === t && St.isPoisoned(e, h.ctx.time));
    expect(hit.length).toBeGreaterThan(1);
    expect(hit.every((e) => St.isCracked(e, h.ctx.time))).toBe(true);
    expect(hit.some((e) => e.poisonUntil - h.ctx.time > 6)).toBe(true);
  });
  test('Flood 2 + Carrier 2 (2-2-0): crawling lakes and carriers together; Flood stats apply', () => {
    const { h, t, z } = scene([2, 2, 0]);
    expect(t.s.linger).toBe(8);
    expect(t.s.rate).toBeCloseTo(t.def.base.rate * 0.35);
    run(h, 4);
    expect(carriers(h)).toBeGreaterThan(0);
    expect(z.d).toBeLessThan(6);
  });
  test('every split of the four picks loads and steps without error', () => {
    for (let a = 0; a <= 4; a++) for (let b = 0; a + b <= 4; b++) {
      const c = 4 - a - b;
      const { h } = scene([a, b, c]);
      run(h, 3);
      h.flushDeaths();
    }
  });
});

describe('limits', () => {
  test('the family adds no pools: pool count is unchanged by any tier', () => {
    const h = harness();
    const t = plagueTower(h, [0, 4, 0]);
    crowd(h, 10, 5, 0.3);
    pool(h, t, 6);
    run(h, 5);
    expect(zonesOf(h, 'pool').length).toBeLessThanOrEqual(1);
  });
  test('crowd control does nothing at the live cap (Delirium, Bog); damage statuses keep working', () => {
    const h = harness();
    const t = plagueTower(h, [3, 0, 0]);
    const bog = plagueTower(h, [0, 4, 0], { at: [6, 3] });
    h.ctx.full = true;
    const es = crowd(h, 20, 4.2, 0.2, 'mite');
    pool(h, bog, 6);
    for (let i = 0; i < 40; i++) { for (const e of es) St.poison(e, t.s.dmg, 2, t, h.ctx); h.step(0.25); tickPools(h); }
    expect(es.every((e) => e.stumbleUntil === 0 && e.slow === 0)).toBe(true);
    expect(es.some((e) => St.isPoisoned(e, h.ctx.time))).toBe(true);
  });
  test('Acid Bath extra shield damage is secondary (no hooks) and never touches health', () => {
    const h = harness();
    const t = plagueTower(h, [0, 0, 1]);
    const s = h.enemy('shield', { d: 7, hp: 1000 });
    const hp0 = s.hp;
    St.poison(s, 1e6, 5, t, h.ctx);
    h.step(0.02);
    expect(s.shield).toBe(0);
    expect(s.hp).toBe(hp0);
  });
});
