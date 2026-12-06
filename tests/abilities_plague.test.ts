// Plague abilities (src/abilities/plague.ts) through the stand-alone harness and through the real game. The
// harness has no pools of its own, so `pool()` and `tickPools()` below play the core's landPool / zoneStep: a
// 'pool' zone of the tower and the zoneTick hooks every 0.25 s with the enemies inside.
// Every tier number is read from the generated data (the constants below), so the tests hold through balance
// passes; the only literals are engineering limits of the module (24 carriers, 0.25 s ticks) and shared rules.
import { describe, expect, test } from 'bun:test';
import { harness, type Harness } from './harness';
import { num } from '../src/abilities/define';
import { plagueState } from '../src/abilities/plague';
import * as St from '../src/abilities/statuses';
import { EF_CARRIER } from '../src/data/marks';
import { TRACK_STEP } from '../src/config';
import { TIERS } from '../src/data/abilities';
import { fmtNum } from '../src/abilities/cards';
import { PCT_HIT_MUL } from '../src/abilities/api';
import { F_DOT, F_PIERCE, F_QUIET, type SimEnemy, type SimTower, type SimZone } from '../src/abilities/api';

// ---- tier numbers from the data
const PZ_EVERY = num('plague.carrier.1', 'every');
const PZ_DUR = num('plague.carrier.1', 'duration');
const PZ_MAX = num('plague.carrier.1', 'max_per_tower');
const numOr = (id: keyof typeof TIERS, k: string, d: number) => { const v = TIERS[id].numbers[k]; return typeof v === 'number' ? v : d; };
const PZ_POISON = numOr('plague.carrier.1', 'poison_mul', 2);
const ROT = num('plague.carrier.2', 'linger');
const DEL_DUR = num('plague.carrier.3', 'duration');
const DEL_IMM = num('plague.carrier.3', 'immunity');
const PAN_EXTRA = num('plague.carrier.4', 'extra_time');
const PAN_RANGE = num('plague.carrier.4', 'jump_range');
const PAN_MAX = num('plague.carrier.4', 'max_per_tower');
const PAN_R = num('plague.carrier.4', 'radius');
const FL_RATE = num('plague.flood.1', 'rate_mul');
const FL_RADIUS = num('plague.flood.1', 'radius_mul');
const FL_LIFE = num('plague.flood.1', 'life_mul');
const FL_POISON = num('plague.flood.1', 'poison_mul');
const CREEP = num('plague.flood.2', 'speed');
const BLOOM_R = num('plague.flood.3', 'radius_per_kill');
const BLOOM_R_CAP = num('plague.flood.3', 'radius_cap');
const BLOOM_LIFE = num('plague.flood.3', 'life_per_kill');
const BLOOM_LIFE_CAP = num('plague.flood.3', 'life_cap');
const BOG_SLOW = num('plague.flood.4', 'slow');
const BOG_CAP = num('plague.flood.4', 'life_cap');
const ACID_CRACK = num('plague.corrosion.1', 'cracked');
const ACID_MUL = num('plague.corrosion.1', 'shield_mul');
const ACID_EXPOSED = typeof TIERS['plague.corrosion.1'].numbers.exposed === 'number' ? TIERS['plague.corrosion.1'].numbers.exposed as number : 0.15;
const BU_PER = num('plague.corrosion.2', 'per_second');
const BU_MAX = num('plague.corrosion.2', 'max_mul');
const W_PER = num('plague.corrosion.3', 'per_second');
const W_FLOOR = num('plague.corrosion.3', 'floor');
const W_FLOOR_BOSS = num('plague.corrosion.3', 'floor_boss');
const MI_R = num('plague.corrosion.4', 'radius');
const MI_MUL = num('plague.corrosion.4', 'poison_mul');
// ---- module limits and shared rules (not balance)
const BOARD_CARRIERS = 24;
const BOSS_SLOW = 0.5;                     // statuses.ts: bosses take half a slow
const poolTrack = (lv: number) => { const s = TRACK_STEP.plague[2]; return s.mode === 'mul' ? Math.pow(1 + s.step, lv) : 1 + s.step * lv; };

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
    for (let k = 0; k < n; k++) St.poison(buf[k], z.base, z.src.s.linger ?? St.POISON_LINGER, z.src, h.ctx);
    if (z.src.hk.zoneTick) for (const f of z.src.hk.zoneTick) f(z.src, z, buf, n, h.ctx);
  }
}
/** Steps `seconds` in 0.25 s chunks with pool ticks in between. */
function run(h: Harness, seconds: number): void {
  for (let s = 0; s < seconds - 1e-9; s += 0.25) { h.step(0.25); tickPools(h); }
}
/** Steps until just after the next Patient Zero infection is due. */
const toInfection = (h: Harness) => h.step(PZ_EVERY + 0.05);
/** Pins every carrier's time far ahead so the caps, not expiry, limit them. */
function holdCarriers(h: Harness): void { const S = plagueState(h.ctx); for (let i = 0; i < S.n; i++) S.cUntil[i] = h.ctx.time + 1e3; }
const carriers = (h: Harness) => plagueState(h.ctx).n;
const zonesOf = (h: Harness, kind: string) => h.zones.filter((z) => z.kind === kind);
function crowd(h: Harness, n: number, d0 = 5, gap = 0.3, type: 'brute' | 'mite' | 'shield' | 'boss' = 'brute'): SimEnemy[] {
  const out: SimEnemy[] = [];
  for (let i = 0; i < n; i++) out.push(h.enemy(type, { d: d0 + i * gap, hp: 1e6 }));
  return out;
}

// ======================================================================================== A. Carrier
describe('A1 Patient Zero', () => {
  test('on its timer its target becomes a carrier whose cloud poisons enemies near it at its multiple of the poison', () => {
    const h = harness();
    const t = plagueTower(h, [1, 0, 0]);
    const [a, b] = [h.enemy('brute', { d: 6, hp: 1e6 }), h.enemy('brute', { d: 6.3, hp: 1e6 })];
    h.step(PZ_EVERY - 0.1);
    expect(carriers(h)).toBe(0);
    expect(t.meter).toBeGreaterThan(0.5);
    h.step(0.2);
    expect(carriers(h)).toBe(1);
    expect(a.eflags & EF_CARRIER || b.eflags & EF_CARRIER).toBeTruthy();
    expect(zonesOf(h, 'cloud').length).toBe(1);
    expect(h.fx.count('ability_plague.carrier.1')).toBe(1);
    h.step(0.3);
    expect(St.isPoisoned(a, h.ctx.time) && St.isPoisoned(b, h.ctx.time)).toBe(true);
    expect(a.poison).toBeCloseTo(t.s.dmg * PZ_POISON);
    expect(a.poisonSrc).toBe(t);
  });
  test('the cloud follows the carrier and ends after its duration (flag cleared, zone removed)', () => {
    const h = harness();
    plagueTower(h, [1, 0, 0]);
    const e = h.enemy('brute', { d: 6, hp: 1e6 });
    toInfection(h);
    const z = zonesOf(h, 'cloud')[0];
    e.x += 0.3;
    h.step(1 / 60);
    expect(z.x).toBeCloseTo(e.x);
    expect(z.follow).toBe(e);
    // the same target is refreshed at the next infection, so move it out of range to let it run out
    e.x = 40; e.y = 40;
    h.step(PZ_DUR + 0.1);
    expect(e.eflags & EF_CARRIER).toBe(0);
    expect(zonesOf(h, 'cloud').length).toBe(0);
  });
  test('timer runs only while a wave is on the board; no target: no carrier', () => {
    const h = harness();
    plagueTower(h, [1, 0, 0]);
    h.ctx.waveActive = false;
    h.enemy('brute', { d: 6, hp: 1e6 });
    h.step(PZ_EVERY * 2);
    expect(carriers(h)).toBe(0);
    const h2 = harness();
    plagueTower(h2, [1, 0, 0]);
    h2.step(PZ_EVERY * 2);
    expect(carriers(h2)).toBe(0);
  });
  test('carriers per tower are capped; the carrier is the enemy furthest back in range, whatever the mode', () => {
    for (const mode of ['first', 'strong', 'last'] as const) {
      const h = harness();
      plagueTower(h, [1, 0, 0], { mode });
      const front = h.enemy('brute', { d: 6.5, hp: 5e6 }); // furthest along and toughest
      const back = h.enemy('mite', { d: 4.4, hp: 1e6 });   // most recently entered, still in range
      toInfection(h);
      expect(back.eflags & EF_CARRIER).toBeTruthy();
      expect(front.eflags & EF_CARRIER).toBe(0);
    }
    const h = harness();
    const t = plagueTower(h, [1, 0, 0], { mode: 'strong' });
    const es = crowd(h, 12, 4.4, 0.35);
    const big = h.enemy('brute', { d: 5.1, hp: 5e6 });
    toInfection(h);
    expect(es[0].eflags & EF_CARRIER).toBeTruthy();
    for (let k = 0; k < PZ_MAX + 3; k++) { holdCarriers(h); h.step(PZ_EVERY); }
    expect(carriers(h)).toBe(PZ_MAX);
    expect(es.concat(big).filter((e) => e.eflags & EF_CARRIER).length).toBe(PZ_MAX);
    expect(zonesOf(h, 'cloud').length).toBe(PZ_MAX);
    expect(plagueState(h.ctx).cT.filter((x) => x === t).length).toBe(PZ_MAX);
  });
  test('carriers on the board are capped', () => {
    const h = harness();
    const modes = ['first', 'last', 'strong'] as const;
    for (let i = 0; i < 12; i++) plagueTower(h, [1, 0, 0], { at: [2 + (i % 6), i < 6 ? 1 : 3], mode: modes[i % 3] });
    crowd(h, 60, 4.2, 0.08);
    for (let k = 0; k < Math.ceil(BOARD_CARRIERS / 12) + PZ_MAX + 2; k++) { holdCarriers(h); h.step(PZ_EVERY); }
    expect(carriers(h)).toBe(Math.min(BOARD_CARRIERS, 12 * PZ_MAX));
    expect(h.enemies.filter((e) => e.eflags & EF_CARRIER).length).toBe(carriers(h));
    expect(zonesOf(h, 'cloud').length).toBe(carriers(h));
  });
  test('selling removes its carriers and clouds', () => {
    const h = harness();
    const t = plagueTower(h, [1, 0, 0]);
    const e = h.enemy('brute', { d: 6, hp: 1e6 });
    toInfection(h);
    expect(carriers(h)).toBe(1);
    for (const f of t.hk.sold!) f(t, h.ctx);
    expect(carriers(h)).toBe(0);
    expect(e.eflags & EF_CARRIER).toBe(0);
    expect(zonesOf(h, 'cloud').length).toBe(0);
  });
});

describe('A2 Long Rot', () => {
  test('its poison lingers longer, from pools and from carrier clouds', () => {
    const h = harness();
    const plain = plagueTower(h, [0, 0, 0]);
    expect(plain.s.linger).toBe(St.POISON_LINGER);
    const t = plagueTower(h, [2, 0, 0], { at: [4, 3] });
    expect(t.s.linger).toBe(ROT);
    expect(ROT).toBeGreaterThan(St.POISON_LINGER);
    const e = h.enemy('brute', { d: 6, hp: 1e6 });
    h.step(PZ_EVERY + 0.1);
    expect(e.poisonUntil - h.ctx.time).toBeGreaterThan(ROT - 0.5);
    // a pool of a Long Rot tower poisons with its linger (the core reads s.linger)
    pool(h, t, 7);
    const o = h.enemy('mite', { d: 7, hp: 1e6 });
    tickPools(h);
    expect(o.poisonUntil - h.ctx.time).toBeCloseTo(ROT);
  });
});

describe('A3 Delirium', () => {
  test('enemies poisoned by it stumble now and then, never again within the stumble plus its immunity', () => {
    const h = harness();
    const t = plagueTower(h, [3, 0, 0]);
    h.ctx.waveActive = false; // keep Patient Zero out of it
    const es = crowd(h, 40, 4, 0.1, 'mite');
    const starts = new Map<SimEnemy, number[]>();
    const secs = 30;
    for (let s = 0; s < secs * 60; s++) {
      for (const e of es) {
        St.poison(e, t.s.dmg, 2, t, h.ctx);
        const prev = e.stumbleUntil;
        if (prev > 0 && !starts.get(e)?.includes(prev)) starts.set(e, [...(starts.get(e) ?? []), prev]);
      }
      h.step(1 / 60);
    }
    const all = [...starts.values()];
    const total = all.reduce((a, l) => a + l.length, 0);
    expect(total).toBeGreaterThan(0);
    expect(total).toBeLessThanOrEqual(es.length * (secs / (DEL_DUR + DEL_IMM) + 1));
    for (const l of all) for (let i = 1; i < l.length; i++) expect(l[i] - l[i - 1]).toBeGreaterThanOrEqual(DEL_DUR + DEL_IMM - 1e-6);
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
  test('a carrier that dies passes the disease to the enemy furthest down the lane in reach, with extra time', () => {
    const h = harness();
    const t = plagueTower(h, [4, 0, 0]);
    const a = h.enemy('brute', { d: 5, hp: 100 }); // furthest back: the carrier
    h.enemy('mite', { d: 5.3, hp: 1e6 });            // nearest, but further back
    const near = h.enemy('mite', { d: 5 + PAN_RANGE * 0.6, hp: 1e6 }); // in reach and furthest down the lane
    h.enemy('mite', { d: 5 + PAN_RANGE + 1, hp: 1e6 }); // further down still, but out of reach
    toInfection(h);
    expect(a.eflags & EF_CARRIER).toBeTruthy();
    expect(zonesOf(h, 'cloud')[0].r).toBeCloseTo(PAN_R);
    const left = plagueState(h.ctx).cUntil[0] - h.ctx.time;
    h.hit(t, a, 1e3);
    expect(a.alive).toBe(false);
    h.step(1 / 60);
    expect(near.eflags & EF_CARRIER).toBeTruthy();
    expect(a.eflags & EF_CARRIER).toBe(0);
    expect(plagueState(h.ctx).cUntil[0] - h.ctx.time).toBeCloseTo(Math.min(left + PAN_EXTRA, PZ_DUR + PAN_EXTRA), 1);
    expect(zonesOf(h, 'cloud')[0].follow).toBe(near);
    expect(h.fx.count('ability_plague.carrier.4')).toBe(1);
  });
  test('a chain of jumps never lives longer than a fresh carrier plus the bonus', () => {
    const h = harness();
    const t = plagueTower(h, [4, 0, 0]);
    const es = crowd(h, 30, 4.2, 0.15);
    toInfection(h);
    for (let k = 0; k < 20; k++) {
      const S = plagueState(h.ctx);
      const c = S.cE.slice(0, S.n).find((e) => e && e.alive);
      if (!c) break;
      h.hit(t, c, 1e9);
      h.step(1 / 60);
      for (let i = 0; i < S.n; i++) expect(S.cUntil[i] - h.ctx.time).toBeLessThanOrEqual(PZ_DUR + PAN_EXTRA + 1e-6);
    }
    expect(es.filter((e) => !e.alive).length).toBeGreaterThan(5);
  });
  test('no jump without Pandemic, for a leaked carrier, or with nobody in reach', () => {
    for (const c of ['nopan', 'leak', 'alone'] as const) {
      const h = harness();
      const t = plagueTower(h, [c === 'nopan' ? 3 : 4, 0, 0]);
      const a = h.enemy('brute', { d: 5, hp: 100 });
      const b = h.enemy('mite', { d: 5.3, hp: 1e6 });
      if (c === 'alone') { b.x = 30; b.y = 30; }
      toInfection(h);
      expect(a.eflags & EF_CARRIER).toBeTruthy();
      if (c === 'leak') a.alive = false; else h.hit(t, a, 1e3);
      h.step(1 / 60);
      expect(carriers(h)).toBe(0);
      expect(b.eflags & EF_CARRIER).toBe(0);
      expect(zonesOf(h, 'cloud').length).toBe(0);
    }
  });
  test('more carriers per tower; jumps never land on another carrier and are budgeted per step', () => {
    const h = harness();
    const t = plagueTower(h, [4, 0, 0]);
    const es = crowd(h, 12, 4.5, 0.35);
    for (let k = 0; k < PAN_MAX + 3; k++) { holdCarriers(h); h.step(PZ_EVERY); }
    expect(carriers(h)).toBe(PAN_MAX);
    expect(PAN_MAX).toBeGreaterThanOrEqual(PZ_MAX);
    // kill all carriers at once: each passes on to a distinct non-carrier
    for (const e of es) if (e.eflags & EF_CARRIER) h.hit(t, e, 1e7);
    h.step(1 / 60);
    const now = es.filter((e) => e.alive && e.eflags & EF_CARRIER);
    expect(now.length).toBe(carriers(h));
    expect(carriers(h)).toBeLessThanOrEqual(PAN_MAX);
    expect(carriers(h)).toBeGreaterThan(0);
    expect(new Set(plagueState(h.ctx).cE.slice(0, carriers(h))).size).toBe(carriers(h));
  });
});

// ======================================================================================== B. Flood
describe('B1 Flood', () => {
  test('slower throws, wider and longer pools, stronger poison, by the data', () => {
    const h = harness();
    const a = plagueTower(h, [0, 0, 0]);
    const b = plagueTower(h, [0, 1, 0], { at: [6, 3] });
    expect(b.s.rate / a.s.rate).toBeCloseTo(FL_RATE);
    expect(b.s.radius / a.s.radius).toBeCloseTo(FL_RADIUS);
    expect(b.s.dur / a.s.dur).toBeCloseTo(FL_LIFE);
    expect(b.s.dmg / a.s.dmg).toBeCloseTo(FL_POISON);
  });
});

describe('B2 Creeping Slick', () => {
  test('its pools crawl toward the entrance at its speed and stop at the lane start', () => {
    const h = harness();
    const t = plagueTower(h, [0, 2, 0]);
    const z = pool(h, t, 8);
    const x0 = z.x;
    tickPools(h);
    expect(z.d).toBeCloseTo(8, 0);
    const d0 = z.d;
    h.step(2);
    expect(d0 - z.d).toBeCloseTo(CREEP * 2, 1);
    expect(z.x).toBeLessThan(x0);
    const far = pool(h, t, 0.5);
    far.until = 1e9; z.until = 1e9;
    run(h, 0.5 / CREEP + 1);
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
    const c1 = pool(h, t, 8), c2 = pool(h, t, 8 + t.s.radius * 0.35), c3 = pool(h, t, 8 + t.s.radius * 0.7);
    c2.r *= 1.5;
    run(h, 0.5);
    const left = [c1, c2, c3].filter((z) => h.zones.includes(z));
    expect(left).toEqual([c2]);
  });
});

describe('B3 Corpse Bloom', () => {
  test('each death inside grows the pool and its life, up to its caps', () => {
    const h = harness();
    const t = plagueTower(h, [0, 3, 0]);
    const z = pool(h, t, 7);
    tickPools(h);
    const r0 = z.r0, u0 = z.until;
    const e = h.enemy('mite', { d: z.d, hp: 10 });
    h.hit(t, e, 100);
    h.flushDeaths();
    expect(z.r).toBeCloseTo(Math.min(r0 * (1 + BLOOM_R), r0 * BLOOM_R_CAP));
    expect(z.until).toBeCloseTo(Math.min(u0 + BLOOM_LIFE, Math.max(u0, h.ctx.time + BLOOM_LIFE_CAP)));
    expect(h.fx.count('ability_plague.flood.3')).toBe(1);
    const r1 = z.r;
    // outside the pool: nothing; leaked: nothing
    const out = h.enemy('mite', { d: z.d + 3 + z.r, hp: 10 });
    h.hit(t, out, 100);
    const leak = h.enemy('mite', { d: z.d, hp: 10 });
    leak.alive = false;
    h.deferred.push(leak);
    h.flushDeaths();
    expect(z.r).toBeCloseTo(r1);
    const many = Math.ceil((BLOOM_R_CAP - 1) / BLOOM_R) + Math.ceil(BLOOM_LIFE_CAP / BLOOM_LIFE) + 5;
    for (let i = 0; i < many; i++) { const k = h.enemy('mite', { d: z.d, hp: 1 }); h.hit(t, k, 10); }
    h.flushDeaths();
    expect(z.r).toBeCloseTo(r0 * BLOOM_R_CAP);
    expect(z.until - h.ctx.time).toBeLessThanOrEqual(Math.max(BLOOM_LIFE_CAP, u0 - h.ctx.time) + 1e-9);
  });
});

describe('B4 Bog', () => {
  test('enemies in its pools are Slowed (bosses half); a busy pool does not dry, up to its life cap', () => {
    const h = harness();
    const t = plagueTower(h, [0, 4, 0]);
    const z = pool(h, t, 7);
    const e = h.enemy('mite', { d: 7, hp: 1e9 });
    const b = h.enemy('boss', { d: 7.1, hp: 1e9 });
    tickPools(h);
    expect(e.slow).toBeCloseTo(BOG_SLOW);
    expect(b.slow).toBeCloseTo(BOG_SLOW * BOSS_SLOW);
    expect(e.slowSrc).toBe(t.id);
    expect(z.inside).toBe(2);
    run(h, BOG_CAP + 10);
    expect(h.zones.includes(z)).toBe(false);
    expect(h.ctx.time - z.born).toBeGreaterThan(Math.max(t.s.dur, BOG_CAP - 1));
    expect(z.until - z.born).toBeLessThanOrEqual(Math.max(BOG_CAP, t.s.dur) + 1e-9);
  });
  test('an empty pool dries on time; nothing slowed at the live cap', () => {
    const h = harness();
    const t = plagueTower(h, [0, 4, 0]);
    const z = pool(h, t, 7);
    const u = z.until;
    run(h, 0.5);
    expect(z.until).toBe(u);
    const e = h.enemy('mite', { d: 7, hp: 1e9 });
    h.ctx.full = true;
    tickPools(h);
    expect(e.slow).toBe(0);
  });
});

// ======================================================================================== C. Corrosion
describe('C1 Acid Bath', () => {
  test('poisoned by it: Cracked (armour stripped), its poison eats shields faster; stops after the poison', () => {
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
    expect(St.armorNow(e, h.ctx.time)).toBeCloseTo(5 * (1 - Math.min(St.CRACKED_CAP, ACID_CRACK)));
    // poisoned by it: also Exposed (shared status, capped)
    expect(St.exposedMul(e, h.ctx.time)).toBeCloseTo(1 + Math.min(St.EXPOSED_CAP, ACID_EXPOSED));
    const X = St.exposedMul(s, h.ctx.time);
    // its poison ticks (F_DOT) eat shield at the multiplier; a plain hit does not
    const DOT = F_PIERCE | F_QUIET | F_DOT;
    h.hit(t, s, 1, DOT);
    expect(sh0 - s.shield).toBeCloseTo(ACID_MUL * X);
    h.hit(t, s, 1, F_PIERCE);
    expect(sh0 - s.shield).toBeCloseTo((ACID_MUL + 1) * X);
    expect(s.hp).toBe(hp0);
    // a tick bigger than the shield: the multiplier only on the shield part, the rest hits health normally
    const left = s.shield;
    h.hit(t, s, left, DOT);
    expect(s.shield).toBe(0);
    expect(hp0 - s.hp).toBeCloseTo((2 * left - left / ACID_MUL) * X - left);
    h.step(1.5);
    expect(St.isCracked(e, h.ctx.time)).toBe(false);
    expect(St.exposedMul(e, h.ctx.time)).toBe(1);
  });
  test('poison from another tower does not crack or expose', () => {
    const h = harness();
    plagueTower(h, [0, 0, 1]);
    const o = plagueTower(h, [0, 0, 0], { at: [6, 3] });
    const e = h.enemy('brute', { d: 7, hp: 1000, armor: 5 });
    St.poison(e, 5, 3, o, h.ctx);
    h.step(1);
    expect(St.isCracked(e, h.ctx.time)).toBe(false);
    expect(St.exposedMul(e, h.ctx.time)).toBe(1);
  });
});

describe('C2 Build-up', () => {
  test('poison grows with the time poisoned up to its cap, back to the base after the poison ends', () => {
    const h = harness();
    const t = plagueTower(h, [0, 0, 2]);
    const e = h.enemy('brute', { d: 7, hp: 1e9 });
    const base = t.s.dmg;
    St.poison(e, base, 1, t, h.ctx);
    for (let i = 0; i < 8; i++) { h.step(0.25); St.poison(e, base, 1, t, h.ctx); }
    const want = Math.min(BU_MAX, 1 + BU_PER * 2);
    expect(e.poison / base).toBeGreaterThan(want - BU_PER * 0.3);
    expect(e.poison / base).toBeLessThan(want + BU_PER * 0.3);
    for (let i = 0; i < ((BU_MAX - 1) / BU_PER + 4) * 4; i++) { h.step(0.25); St.poison(e, base, 1, t, h.ctx); }
    expect(e.poison / base).toBeCloseTo(BU_MAX);
    h.step(2);
    St.poison(e, base, 1, t, h.ctx);
    expect(e.poison).toBe(base);
  });
});

describe('C3 Wither', () => {
  test('max health shrinks over time to its floor (bosses a higher floor), health clamped, permanent', () => {
    const h = harness();
    const t = plagueTower(h, [0, 0, 3]);
    // small enough that the shrink is not held by the cap of the next test (a multiple of the tower's own hit)
    const hp = Math.min(1000, PCT_HIT_MUL * t.s.dmg / W_PER / 2);
    const e = h.enemy('brute', { d: 7, hp });
    const b = h.enemy('boss', { d: 7.5, hp });
    const keep = () => { St.poison(e, 0.01, 3, t, h.ctx); St.poison(b, 0.01, 3, t, h.ctx); };
    for (let i = 0; i < 2; i++) { keep(); h.step(1); }
    expect(e.maxHp / e.maxHp0).toBeCloseTo(Math.max(W_FLOOR, 1 - 2 * W_PER), 1);
    expect(e.hp).toBeLessThanOrEqual(e.maxHp);
    for (let i = 0; i < (1 - W_FLOOR) / W_PER + 3; i++) { keep(); h.step(1); }
    expect(e.maxHp / e.maxHp0).toBeCloseTo(W_FLOOR);
    expect(b.maxHp / b.maxHp0).toBeCloseTo(W_FLOOR_BOSS);
    expect(e.hp).toBeCloseTo(e.maxHp);
    h.step(5);
    expect(e.maxHp / e.maxHp0).toBeCloseTo(W_FLOOR);
  });
});

describe('C3 Wither cap', () => {
  test('on a huge enemy the shrink per second is capped at a multiple of the tower\'s own hit', () => {
    const h = harness();
    const t = plagueTower(h, [0, 0, 3]);
    const e = h.enemy('boss', { d: 7, hp: 1e12 });
    const m0 = e.maxHp;
    for (let i = 0; i < 4; i++) { St.poison(e, 0.01, 3, t, h.ctx); h.step(1); }
    const perS = (m0 - e.maxHp) / 4;
    expect(perS).toBeGreaterThan(0);
    expect(perS).toBeLessThanOrEqual(PCT_HIT_MUL * t.s.dmg * 1.1);
    expect(perS).toBeLessThan(m0 * W_PER);
  });
});

describe('C4 Miasma', () => {
  test('one permanent cloud per tower, scaled by the Pool track, poisoning above its throw; it keeps throwing', () => {
    const h = harness();
    const t = plagueTower(h, [0, 0, 4]);
    let m = zonesOf(h, 'miasma');
    expect(m.length).toBe(1);
    expect(m[0].r).toBeCloseTo(MI_R);
    expect(m[0].until).toBe(Infinity);
    const inside = h.enemy('brute', { d: 6.1, hp: 1e9 }); // the lane point nearest the tower, about 1 tile away
    const p = h.ctx.path.at(6.1, 0, { x: 0, y: 0, hx: 0, hy: 1 });
    expect(Math.hypot(p.x - t.x, p.y - t.y)).toBeLessThan(MI_R);
    const outside = h.enemy('brute', { d: 10, hp: 1e9 });
    outside.x = t.x + MI_R + 2; outside.y = t.y;
    h.step(0.3);
    expect(inside.poisonSrc).toBe(t);
    expect(inside.poison).toBeGreaterThanOrEqual(t.s.dmg * MI_MUL - 1e-9);
    expect(St.isPoisoned(outside, h.ctx.time)).toBe(false);
    h.step(30);
    expect(zonesOf(h, 'miasma').length).toBe(1);
    expect(h.fire(t)).toBe(true); // still throws (no family fire: the core lob)
    const u = plagueTower(h, [0, 0, 4], { at: [10, 6], lv: [0, 0, 5] });
    h.step(0.3);
    m = zonesOf(h, 'miasma');
    expect(m.length).toBe(2);
    expect(m.find((z) => z.src === u)!.r).toBeCloseTo(MI_R * poolTrack(5));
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
    run(h, PZ_EVERY * 4 + 2);
    expect(carriers(h)).toBeGreaterThan(0);
    expect(carriers(h)).toBeLessThanOrEqual(PAN_MAX);
    expect(es.filter((e) => e.poisonSrc === t && e.poisonUntil - h.ctx.time > St.POISON_LINGER).length).toBeGreaterThan(3);
    expect(es.some((e) => e.stumbleUntil > 0)).toBe(true);
  });
  test('pure Flood (0-4-0): one big creeping bog that holds while busy; no carriers', () => {
    const { h, t, es, z } = scene([0, 4, 0]);
    expect(t.s.radius).toBeCloseTo(t.def.base.radius * FL_RADIUS);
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
    // cracked WHILE poisoned by it (an enemy that has walked out of the cloud and its poison keeps poisonSrc)
    const now = hit.filter((e) => St.isPoisoned(e, h.ctx.time));
    expect(now.length).toBeGreaterThan(0);
    expect(now.every((e) => St.isCracked(e, h.ctx.time))).toBe(true);
    expect(Math.max(...hit.map((e) => e.poison)) / t.s.dmg).toBeGreaterThan(Math.min(BU_MAX, MI_MUL) - 1e-9);
    expect(hit.some((e) => e.maxHp < e.maxHp0)).toBe(true);
  });
  test('The Fog (2-0-2): carriers spread poison that cracks and lingers', () => {
    const { h, t, es } = scene([2, 0, 2]);
    run(h, PZ_EVERY * 2 + 1);
    const hit = es.filter((e) => e.poisonSrc === t && St.isPoisoned(e, h.ctx.time));
    expect(hit.length).toBeGreaterThan(1);
    expect(hit.every((e) => St.isCracked(e, h.ctx.time))).toBe(true);
    expect(hit.some((e) => e.poisonUntil - h.ctx.time > St.POISON_LINGER)).toBe(true);
  });
  test('Flood 2 + Carrier 2 (2-2-0): crawling lakes and carriers together; Flood stats apply', () => {
    const { h, t, z } = scene([2, 2, 0]);
    expect(t.s.linger).toBe(ROT);
    expect(t.s.rate).toBeCloseTo(t.def.base.rate * FL_RATE);
    run(h, PZ_EVERY + 1);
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
  test('Acid Bath speeds up only poison ticks of its own tower on shields', () => {
    const h = harness();
    plagueTower(h, [0, 0, 1]);
    const o = plagueTower(h, [0, 0, 0], { at: [6, 3] });
    const s = h.enemy('shield', { d: 7, hp: 1000 });
    const sh0 = s.shield;
    h.hit(o, s, 1, F_PIERCE | F_QUIET | F_DOT);
    expect(sh0 - s.shield).toBeCloseTo(1);
  });
});

// ======================================================================================== the real game
// Towers advanced with real picks, real waves (a late start so the lane is crowded), the real core calling every
// hook. Assertions are about behaviour (it happens, it stays inside its limits), not balance numbers.
import { Game } from '../src/game';
import { spots } from '../scripts/bots';
import { advanceTo, recorder, type Rec } from './helpers';
import type { AbilityCtx } from '../src/abilities/api';
import { MAX_SLOW } from '../src/config';
import { MAX_ZONES } from '../src/config';

interface Live { g: Game; r: Rec; ctx: AbilityCtx; ts: SimTower[]; tough: number; seen: WeakSet<SimEnemy> }
/** A game with `n` Plague towers on the best lane spots, each advanced to the age its picks need (build pick,
 *  then one pick per age step) with `paths`, started at `wave`. Enemy health does not depend on the wave's
 *  toughness (which balance passes keep changing): every new enemy gets `tough` seconds of the first tower's
 *  base poison as health (bosses 5x), shields scaled with it. */
function live(paths: Paths, o: { n?: number; wave?: number; seed?: number; tough?: number } = {}): Live {
  const r = recorder();
  const g = new Game({ seed: o.seed ?? 3, fx: r.fx, sfx: r.sfx });
  const w = g as unknown as { gold: number; lives: number; wave: number; techLevel: number; ctx: AbilityCtx };
  w.gold = 1e12; w.lives = 1e9; w.techLevel = 5;
  const seq: (0 | 1 | 2)[] = [];
  for (let p = 0; p < 3; p++) for (let k = 0; k < paths[p]; k++) seq.push(p as 0 | 1 | 2);
  const sp = spots(g, 2.6);
  const ts: SimTower[] = [];
  for (let k = 0; k < (o.n ?? 1); k++) {
    const t = g.build('plague', sp[k].c, sp[k].r)! as SimTower;
    let i = 0;
    if (seq.length) {
      expect(g.pick(t, seq[i++])).toBe(true);
      if (seq.length > 1) advanceTo(g, t, 2 + seq.length - 1, () => seq[i++]);
    }
    expect([...t.paths]).toEqual(paths);
    ts.push(t);
  }
  w.wave = o.wave ?? 30;
  g.start();
  return { g, r, ctx: w.ctx, ts, tough: o.tough ?? 20, seen: new WeakSet() };
}
/** Runs the game for `seconds`, calling waves while fewer than `crowd` enemies are alive; `each` after every step. */
function normalize(L: Live): void {
  const base = L.ts[0].s.dmg * L.tough;
  for (const e of L.g.enemies as SimEnemy[]) {
    if (L.seen.has(e)) continue;
    L.seen.add(e);
    const hp = base * (e.boss ? 5 : 1), share = e.maxHp > 0 ? e.maxShield / e.maxHp : 0;
    e.hp = e.maxHp = e.maxHp0 = hp;
    e.shield = e.maxShield = share * hp;
  }
}
function play(L: Live, seconds: number, each?: () => void, crowd = 250): void {
  for (let s = 0; s < seconds * 60; s++) {
    L.g.step(1 / 60);
    normalize(L);
    if (L.g.canCall && L.g.enemies.length < crowd) L.g.callWave();
    each?.();
  }
}
const alive = (g: Game) => (g.enemies as SimEnemy[]).filter((e) => e.alive);

describe('real game: Carrier path (Black Death, 4-0-0)', () => {
  test('carriers walk with clouds, poison lingers longer, enemies stumble back within their push budget, Pandemic passes it on', () => {
    const L = live([4, 0, 0], { tough: 5 }); // carriers must die in range for Pandemic to show
    const t = L.ts[0];
    let carriersSeen = 0, longPoison = 0, stumbling = 0, maxLeft = 0, maxCarriers = 0, cloudsOk = true;
    play(L, 60, () => {
      const S = plagueState(L.ctx);
      maxCarriers = Math.max(maxCarriers, S.n);
      for (let i = 0; i < S.n; i++) {
        maxLeft = Math.max(maxLeft, S.cUntil[i] - L.g.time);
        const z = S.cZ[i]!;
        if (!L.g.zones.includes(z) || z.kind !== 'cloud' || (S.cE[i]!.alive && Math.hypot(z.x - S.cE[i]!.x, z.y - S.cE[i]!.y) > 1e-6)) cloudsOk = false;
      }
      for (const e of alive(L.g)) {
        if (e.eflags & EF_CARRIER) carriersSeen++;
        if (e.poisonSrc === t && e.poisonUntil - L.g.time > St.POISON_LINGER) longPoison++;
        if (L.g.time < e.stumbleUntil) { stumbling++; expect(e.boss).toBe(false); }
        expect(e.pushed).toBeLessThanOrEqual(St.pushBudget(e) + 1e-9);
      }
    });
    expect(carriersSeen).toBeGreaterThan(0);
    expect(maxCarriers).toBeLessThanOrEqual(PAN_MAX);
    expect(cloudsOk).toBe(true);
    expect(longPoison).toBeGreaterThan(0);
    expect(stumbling).toBeGreaterThan(0);
    expect(L.g.enemies.some((e) => (e as SimEnemy).pushed > 0) || L.g.stats.kills > 0).toBe(true);
    expect(L.r.calls['ability_plague.carrier.1']).toBeGreaterThan(0);
    expect(L.r.calls['ability_plague.carrier.4']).toBeGreaterThan(0);
    // a chain never outlives a fresh carrier's time plus the Pandemic bonus
    expect(maxLeft).toBeLessThanOrEqual(PZ_DUR + PAN_EXTRA + 1e-6);
    // selling takes carriers and clouds with it
    L.g.sell(t);
    L.g.step(1 / 60);
    expect(plagueState(L.ctx).n).toBe(0);
    expect(L.g.zones.filter((z) => z.kind === 'cloud').length).toBe(0);
    expect(alive(L.g).some((e) => e.eflags & EF_CARRIER)).toBe(false);
  });
});

describe('real game: Flood path (The Swamp, 0-4-0)', () => {
  test('few huge pools that crawl toward the entrance, bloom on deaths, slow and outlast their throw', () => {
    const L = live([0, 4, 0]);
    const t = L.ts[0];
    const base = new Game({ seed: 3 }).build('plague', 0, 0); // a fresh tower for the base radius
    let crawled = 0, bloomed = 0, slowed = 0, maxPools = 0, maxLife = 0;
    const lastD = new Map<SimZone, number>();
    play(L, 60, () => {
      const pools = (L.g.zones as SimZone[]).filter((z) => z.kind === 'pool' && z.src === t);
      maxPools = Math.max(maxPools, pools.length);
      for (const z of pools) {
        const d0 = lastD.get(z);
        if (d0 !== undefined && z.d >= 0 && z.d < d0) crawled++;
        lastD.set(z, z.d);
        if (z.r > z.r0 + 1e-9) bloomed++;
        expect(z.r).toBeLessThanOrEqual(BLOOM_R_CAP * z.r0 + 1e-9);
        maxLife = Math.max(maxLife, L.g.time - z.born);
      }
      for (const e of alive(L.g)) if (e.slowSrc === t.id && L.g.time < e.slowUntil) { slowed++; expect(e.slow).toBeLessThanOrEqual(MAX_SLOW); }
    });
    expect(t.s.radius).toBeGreaterThanOrEqual(FL_RADIUS * (base?.s.radius ?? 0) - 1e-9);
    expect(crawled).toBeGreaterThan(0);
    expect(bloomed).toBeGreaterThan(0);
    expect(L.r.calls['ability_plague.flood.3']).toBeGreaterThan(0);
    expect(slowed).toBeGreaterThan(0);
    expect(maxLife).toBeGreaterThan(t.s.dur); // busy bog pools (and blooms) outlive one throw's life
    expect(maxPools).toBeLessThanOrEqual(MAX_ZONES);
  });
});

describe('real game: Corrosion path (0-0-4)', () => {
  test('one permanent cloud, armour gone while poisoned, poison builds up, max health shrinks to the floor; it still throws', () => {
    const L = live([0, 0, 4], { tough: 200 }); // they must live long enough for Build-up and Wither
    const t = L.ts[0];
    let cracked = 0, built = 0, withered = 0, threw = 0, crackedWithout = 0;
    play(L, 60, () => {
      expect((L.g.zones as SimZone[]).filter((z) => z.kind === 'miasma').length).toBe(1);
      if (L.g.shells.some((s) => (s as unknown as { src: SimTower }).src === t)) threw++;
      for (const e of alive(L.g)) {
        const mine = e.poisonSrc === t && St.isPoisoned(e, L.g.time);
        if (mine && St.isCracked(e, L.g.time)) cracked++;
        if (!mine && St.isCracked(e, L.g.time) && L.g.time > e.poisonUntil + 1) crackedWithout++;
        if (mine && e.poison > t.s.dmg * Math.max(1, MI_MUL) * 1.01) built++;
        expect(e.poison).toBeLessThanOrEqual(t.s.dmg * Math.max(BU_MAX, MI_MUL) + 1e-6);
        if (e.maxHp < e.maxHp0) withered++;
        expect(e.maxHp).toBeGreaterThanOrEqual(e.maxHp0 * (e.boss ? W_FLOOR_BOSS : W_FLOOR) - 1e-6);
        expect(e.hp).toBeLessThanOrEqual(e.maxHp + 1e-6);
      }
    });
    expect(cracked).toBeGreaterThan(0);
    expect(crackedWithout).toBe(0);
    expect(built).toBeGreaterThan(0);
    expect(withered).toBeGreaterThan(0);
    expect(threw).toBeGreaterThan(0);
    L.g.sell(t);
    L.g.step(1 / 60);
    expect(L.g.zones.filter((z) => z.kind === 'miasma').length).toBe(0);
  });
});

describe('real game: mixed builds', () => {
  test('The Fog (2-0-2): carriers spread poison that strips armour and lingers', () => {
    const L = live([2, 0, 2], { tough: 100 });
    const t = L.ts[0];
    let both = 0;
    play(L, 40, () => {
      for (const e of alive(L.g)) if (e.poisonSrc === t && St.isCracked(e, L.g.time) && e.poisonUntil - L.g.time > St.POISON_LINGER) both++;
    });
    expect(both).toBeGreaterThan(0);
    expect(L.r.calls['ability_plague.carrier.1']).toBeGreaterThan(0);
  });
  test('Flood 2 + Carrier 2 (2-2-0): crawling lakes and carriers; Flood stats in play', () => {
    const L = live([2, 2, 0]);
    const t = L.ts[0];
    let crawl = 0, car = 0;
    play(L, 40, () => {
      if (plagueState(L.ctx).n > 0) car++;
      for (const z of L.g.zones as SimZone[]) if (z.kind === 'pool' && z.src === t && z.d >= 0) crawl++;
    });
    expect(t.s.linger).toBe(ROT);
    expect(crawl).toBeGreaterThan(0);
    expect(car).toBeGreaterThan(0);
  });
  test('Corrosion 3 + Flood 1 (0-1-3): wide pools carry Acid Bath, Build-up and Wither', () => {
    const L = live([0, 1, 3], { tough: 200 });
    const t = L.ts[0];
    let w = 0, c = 0;
    play(L, 40, () => { for (const e of alive(L.g)) { if (e.maxHp < e.maxHp0) w++; if (e.poisonSrc === t && St.isCracked(e, L.g.time)) c++; } });
    expect(w).toBeGreaterThan(0);
    expect(c).toBeGreaterThan(0);
  });
});

describe('real game: limits under real crowds', () => {
  test('many Plague towers: pools within the cap, carriers and shells within their caps, statuses within caps', () => {
    for (const p of [[4, 0, 0], [0, 4, 0], [1, 1, 2]] as Paths[]) {
      const L = live(p, { n: 10 });
      let maxPools = 0, maxCar = 0, maxShells = 0;
      play(L, 30, () => {
        maxPools = Math.max(maxPools, L.g.zones.filter((z) => z.kind === 'pool').length);
        maxCar = Math.max(maxCar, plagueState(L.ctx).n);
        maxShells = Math.max(maxShells, L.g.shells.length);
        for (const e of alive(L.g)) {
          expect(e.pushed).toBeLessThanOrEqual(St.pushBudget(e) + 1e-9);
          expect(e.cracked).toBeLessThanOrEqual(St.CRACKED_CAP);
          expect(e.slow).toBeLessThanOrEqual(MAX_SLOW);
        }
      }, 400);
      expect(maxPools).toBeLessThanOrEqual(MAX_ZONES);
      expect(maxCar).toBeLessThanOrEqual(BOARD_CARRIERS);
      expect(maxShells).toBeLessThanOrEqual(400);
      if (p[0] >= 1) expect(maxCar).toBeGreaterThan(0);
      const miasmas = L.g.zones.filter((z) => z.kind === 'miasma').length;
      expect(miasmas).toBe(p[2] >= 4 ? 10 : 0);
    }
  });
  test('at the live cap nothing walks back (Delirium) and nothing moves backwards; poison keeps ticking', () => {
    const L = live([3, 0, 0], { n: 2, tough: 2000 }); // they pile up to the live cap
    const prev = new Map<SimEnemy, number>();
    let fullSteps = 0, poisoned = 0;
    for (let s = 0; s < 60 * 40; s++) {
      const full = (L.ctx as { full: boolean }).full;
      if (full) for (const e of alive(L.g)) prev.set(e, e.d);
      L.g.step(1 / 60);
      normalize(L);
      if (L.g.canCall) L.g.callWave();
      if (full && (L.ctx as { full: boolean }).full) {
        fullSteps++;
        for (const e of alive(L.g)) {
          const d0 = prev.get(e);
          if (d0 !== undefined) expect(e.d).toBeGreaterThanOrEqual(d0 - 1e-9);
          if (e.poisonSrc && St.isPoisoned(e, L.g.time)) poisoned++;
        }
      }
      prev.clear();
    }
    expect(fullSteps).toBeGreaterThan(0);
    expect(poisoned).toBeGreaterThan(0);
  });
});

describe('real game: pick cards', () => {
  test('card numbers match what the tiers do', () => {
    const g = new Game({ seed: 3 });
    Object.assign(g as unknown as object, { gold: 1e12, techLevel: 5 });
    const t = g.build('plague', spots(g, 2.6)[0].c, spots(g, 2.6)[0].r)!;
    const cards = g.pickOffer(t, false);
    const flood = cards.find((c) => c.tierId === 'plague.flood.1')!;
    const fmt = fmtNum;
    expect(flood.numbers).toContain(fmt(t.s.radius));
    expect(flood.numbers).toContain(fmt(FL_RADIUS * t.s.radius));
    expect(flood.after.radius).toBeCloseTo(FL_RADIUS * t.s.radius);
    expect(flood.after.dur).toBeCloseTo(FL_LIFE * t.s.dur);
    expect(cards.find((c) => c.tierId === 'plague.carrier.1')!.numbers).toContain(String(PZ_MAX));
    g.pick(t, 0);
    const c2 = g.pickOffer(t, false).find((c) => c.tierId === 'plague.carrier.2')!;
    expect(c2.numbers).toContain(String(ROT));
    expect(c2.after.linger).toBe(ROT);
  });
});
