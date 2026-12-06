// Bombard abilities (src/abilities/bombard.ts) through the harness. The harness has no shellStep, so `land()`
// below emulates the core's (game.ts shellStep, BUILD_PLAN section 2): homing shells follow their aim, a landing
// shell blasts (beginShot, query, crowd falloff from shell.falloff or the tower's, hurt with F_CRIT, 48-hit cap),
// then the tower's land hooks run; a hook returning true keeps the shell flying (Skip Shot).
import { describe, expect, test } from 'bun:test';
import { harness, type Harness } from './harness';
import { F_CRIT, type SimEnemy, type SimShell, type SimTower } from '../src/abilities/api';
import { num } from '../src/abilities/define';
import { pushBudget, poison, isBurning } from '../src/abilities/statuses';
import { SPLASH_SOFTCAP } from '../src/config';

type ShellF = SimShell & { falloff?: number };

function splash(n: number, from: number): number { return n <= from ? 1 : Math.sqrt(from / n); }

interface Log { landings: { sh: SimShell; dmg: number; r: number; tag: number; gen: number; x: number; y: number; n: number; falloff: number }[] }

function landDue(h: Harness, log: Log): void {
  const ctx = h.ctx;
  let i = 0;
  while (i < h.shells.length) {
    const s = h.shells[i];
    if (s.aim && s.aim.alive) { s.x1 = s.aim.x; s.y1 = s.aim.y; }
    if (ctx.time < s.t0 + s.dur - 1e-9) { i++; continue; }
    ctx.beginShot(s.src);
    const buf: SimEnemy[] = [];
    const n = ctx.query(s.x1, s.y1, s.radius, true, buf);
    const fall = (s as ShellF).falloff ?? s.src.s.falloff ?? SPLASH_SOFTCAP;
    const f = splash(n, fall);
    log.landings.push({ sh: s, dmg: s.dmg, r: s.radius, tag: s.tag, gen: s.gen, x: s.x1, y: s.y1, n, falloff: fall });
    for (let k = 0; k < n && ctx.canHit(); k++) ctx.hurt(buf[k], s.dmg * f, s.src, F_CRIT);
    let keep = false;
    if (s.src.hk.land) for (const fn of s.src.hk.land) if (fn(s.src, s, buf, n, ctx)) keep = true;
    if (keep) { i++; continue; }
    h.shells.splice(i, 1);
  }
}

/** Advances `seconds` in 1/60 steps: step hooks + stepFamily (harness), then shell landings. */
function run(h: Harness, seconds: number, log: Log = { landings: [] }): Log {
  const n = Math.round(seconds * 60);
  for (let i = 0; i < n; i++) { h.step(1 / 60); landDue(h, log); }
  return log;
}

/** Fires once and lets everything land. */
function shoot(h: Harness, t: SimTower, seconds = 3): Log {
  const log: Log = { landings: [] };
  expect(h.fire(t)).toBe(true);
  run(h, seconds, log);
  return log;
}

function foe(h: Harness, d: number, o: { hp?: number; armor?: number; type?: 'mite' | 'brute' | 'boss' } = {}): SimEnemy {
  const e = h.enemy(o.type ?? 'mite', { d, hp: o.hp ?? 1e6, armor: o.armor ?? 0 });
  e.speed = 0; e.shield = 0; e.maxShield = 0;
  return e;
}

const bombard = (h: Harness, paths: [number, number, number], mode: 'first' | 'strong' = 'first') =>
  h.tower('bombard', { paths, at: [3, 4], mode });

const roleOf = (tag: number) => tag & 7;

describe('Cluster path', () => {
  test('Cluster Bomb: 3 bomblets along the lane, 40% damage, 55% radius, no further bomblets', () => {
    const h = harness();
    foe(h, 6);
    const t = bombard(h, [1, 0, 0]);
    const log = shoot(h, t);
    expect(log.landings.length).toBe(4);
    const [root, ...bl] = log.landings;
    expect(root.gen).toBe(0);
    for (const b of bl) {
      expect(b.gen).toBe(1);
      expect(b.dmg).toBeCloseTo(root.dmg * num('bombard.cluster.1', 'damage'));
      expect(b.r).toBeCloseTo(root.r * num('bombard.cluster.1', 'radius'));
      expect(Math.hypot(b.x - root.x, b.y - root.y)).toBeGreaterThan(0.4); // along the lane, not on the impact
    }
    expect(h.fx.count('ability_bombard.cluster.1')).toBe(1);
  });

  test('Cluster Bomb: bomblets hit enemies the shell did not reach', () => {
    const h = harness();
    foe(h, 6, { hp: 2e6 });
    const ahead = foe(h, 7.6);
    const t = bombard(h, [1, 0, 0], 'strong');
    const plain = harness();
    foe(plain, 6, { hp: 2e6 });
    const ahead2 = foe(plain, 7.6);
    const t0 = bombard(plain, [0, 0, 1], 'strong'); // Artillery only: no bomblets (radius 1.15x)
    shoot(h, t); shoot(plain, t0);
    expect(ahead.hp).toBeLessThan(1e6);
    expect(ahead2.hp).toBe(1e6);
  });

  test('Skip Shot: hops once toward the entrance at 70%, clusters on the last landing only', () => {
    const h = harness();
    const e = foe(h, 6);
    const t = bombard(h, [2, 0, 0]);
    const log = shoot(h, t);
    const roots = log.landings.filter((l) => roleOf(l.tag) === 0);
    expect(roots.length).toBe(2);
    expect(roots[1].dmg).toBeCloseTo(roots[0].dmg * num('bombard.cluster.2', 'damage'));
    const d0 = h.ctx.nearestLane(roots[0].x, roots[0].y), d1 = h.ctx.nearestLane(roots[1].x, roots[1].y);
    expect(d0 - d1).toBeCloseTo(num('bombard.cluster.2', 'hop_length'), 1);
    expect(log.landings.filter((l) => l.gen === 1).length).toBe(3);
    // bomblets around the second landing
    const b = log.landings.find((l) => l.gen === 1)!;
    expect(Math.hypot(b.x - roots[1].x, b.y - roots[1].y)).toBeLessThan(Math.hypot(b.x - roots[0].x, b.y - roots[0].y) + 1.2);
    expect(e.hp).toBeLessThan(1e6);
  });

  test('Aftershock: a second blast at the impact point 0.6 s later, 60%, not from bomblets', () => {
    const h = harness();
    foe(h, 6);
    const t = bombard(h, [3, 0, 0]);
    expect(h.fire(t)).toBe(true);
    const log = run(h, 0.5);
    const first = log.landings[0];
    expect(h.fx.count('ability_bombard.cluster.3')).toBe(1);
    const late = foe(h, h.ctx.nearestLane(first.x, first.y));
    run(h, 2, log);
    const after = log.landings.filter((l) => roleOf(l.tag) === 3);
    expect(after.length).toBe(1);
    expect(after[0].x).toBeCloseTo(first.x); expect(after[0].y).toBeCloseTo(first.y);
    expect(after[0].dmg).toBeCloseTo(first.dmg * num('bombard.cluster.3', 'damage'));
    expect(after[0].sh.t0 + after[0].sh.dur - (first.sh.t0)).toBeGreaterThan(0); // landed later
    expect(late.hp).toBeLessThan(1e6);
  });

  test('Chain Cluster: each bomblet throws 2 minis (25%, 40% radius), one level only, <= 12 sub-blasts', () => {
    const h = harness();
    foe(h, 6);
    const t = bombard(h, [4, 0, 0]);
    const log = shoot(h, t);
    const minis = log.landings.filter((l) => l.gen === 2);
    expect(minis.length).toBe(6);
    const root = log.landings[0];
    for (const m of minis) {
      expect(m.dmg).toBeCloseTo(root.dmg * num('bombard.cluster.4', 'damage'));
      expect(m.r).toBeCloseTo(root.r * num('bombard.cluster.4', 'radius'));
    }
    const subs = log.landings.length - 2; // minus the shell's two landings (impact and skip)
    expect(subs).toBeLessThanOrEqual(num('bombard.cluster.4', 'cap_per_shell'));
    expect(h.fx.count('ability_bombard.cluster.4')).toBe(3);
  });

  test('Carpet: every 4th shot lands as a line of full blasts toward the exit; sub-blasts capped at 12', () => {
    const h = harness();
    foe(h, 6);
    const t = bombard(h, [5, 0, 0]);
    for (let i = 0; i < 3; i++) shoot(h, t);
    expect(h.fx.count('ability_bombard.cluster.5')).toBe(0);
    expect(t.pipsMax).toBe(num('bombard.cluster.5', 'every'));
    expect(t.pips).toBe(3);
    const log = shoot(h, t);
    expect(h.fx.count('ability_bombard.cluster.5')).toBe(1);
    expect(h.fx.count('shake')).toBeGreaterThan(0);
    const carpet = log.landings.filter((l) => roleOf(l.tag) === 4);
    expect(carpet.length).toBe(num('bombard.cluster.5', 'blasts') - 1);
    const root = log.landings[0];
    const d0 = h.ctx.nearestLane(root.x, root.y);
    for (const c of carpet) {
      expect(c.dmg).toBeCloseTo(root.dmg);
      expect(h.ctx.nearestLane(c.x, c.y)).toBeGreaterThan(d0); // toward the exit
    }
    // no skip, no aftershock, no second split on a carpet; everything after the impact <= 12
    expect(log.landings.filter((l) => roleOf(l.tag) === 2 || roleOf(l.tag) === 3).length).toBe(0);
    expect(log.landings.length - 1).toBeLessThanOrEqual(num('bombard.cluster.4', 'cap_per_shell'));
    expect(t.pips).toBe(0);
  });
});

describe('Heavy path', () => {
  test('Heavy Payload: rate x0.4, damage x3, radius x1.5, falloff from 16', () => {
    const h = harness();
    const a = bombard(h, [0, 0, 0]);
    const b = h.tower('bombard', { paths: [0, 1, 0], at: [3, 4] });
    expect(b.s.rate / a.s.rate).toBeCloseTo(num('bombard.heavy.1', 'rate_mul'));
    expect(b.s.dmg / a.s.dmg).toBeCloseTo(num('bombard.heavy.1', 'damage_mul'));
    expect(b.s.radius / a.s.radius).toBeCloseTo(num('bombard.heavy.1', 'radius_mul'));
    expect(b.s.falloff).toBe(num('bombard.heavy.1', 'falloff_from'));
    foe(h, 6);
    const log = shoot(h, b);
    expect(log.landings[0].falloff).toBe(16);
    expect(h.fx.count('ability_bombard.heavy.1')).toBe(1);
  });

  test('Shockwave: shoves back up the lane, less at the edge, less for large and bosses', () => {
    const h = harness();
    const centre = foe(h, 6);
    const t = bombard(h, [0, 2, 0]);
    const log = shoot(h, t, 0.6);
    const r = log.landings[0];
    expect(centre.d).toBeLessThan(6);
    const moved = 6 - centre.d;
    expect(moved).toBeLessThanOrEqual(num('bombard.heavy.2', 'push') + 1e-9);
    expect(moved).toBeGreaterThan(num('bombard.heavy.2', 'push') * 0.5 - 1e-9);
    expect(r.x).toBeDefined();
    const h2 = harness();
    const boss = foe(h2, 6, { type: 'boss' });
    const t2 = bombard(h2, [0, 2, 0]);
    shoot(h2, t2, 0.6);
    expect(6 - boss.d).toBeLessThanOrEqual(num('bombard.heavy.2', 'push_boss') + 1e-9);
    expect(6 - boss.d).toBeGreaterThan(0);
  });

  test('Shockwave respects the lifetime Shoved budget and does nothing at the live cap', () => {
    const h = harness();
    const e = foe(h, 6);
    const t = bombard(h, [0, 2, 0]);
    for (let i = 0; i < 20; i++) { t.aim = null; shoot(h, t, 0.5); }
    expect(e.pushed).toBeLessThanOrEqual(pushBudget(e) + 1e-9);
    expect(e.pushed).toBeGreaterThan(1.5);
    const h2 = harness();
    const f = foe(h2, 6);
    const t2 = bombard(h2, [0, 2, 0]);
    h2.ctx.full = true;
    shoot(h2, t2);
    expect(f.d).toBe(6);
    expect(f.hp).toBeLessThan(1e6); // damage still works
  });

  test('Sunder: everything hit is Cracked 60% for 4 s', () => {
    const h = harness();
    const e = foe(h, 6, { armor: 10 });
    const t = bombard(h, [0, 3, 0]);
    shoot(h, t, 0.6);
    expect(e.cracked).toBeCloseTo(num('bombard.heavy.3', 'cracked'));
    expect(e.crackedUntil - h.ctx.time).toBeGreaterThan(3);
  });

  test('Direct Hit: shells home; the aimed enemy takes x3 through armour, the rest normal', () => {
    const mk = (paths: [number, number, number]) => {
      const h = harness();
      const a = foe(h, 6, { armor: 20, type: 'brute' });
      const b = foe(h, 5.6, { armor: 20, type: 'brute' });
      const t = bombard(h, paths);
      h.fire(t);
      const sh = h.shells[0];
      // the target walks on during the flight: a homing shell lands on it anyway
      a.d = 6.3; const p = h.ctx.path.at(6.3, 0, { x: 0, y: 0, hx: 0, hy: 1 }); a.x = p.x; a.y = p.y;
      run(h, 0.6);
      return { a: 1e6 - a.hp, b: 1e6 - b.hp, aim: sh.aim, h };
    };
    const base = mk([0, 3, 0]);
    const dh = mk([0, 4, 0]);
    expect(base.aim).toBeNull();
    expect(dh.aim).not.toBeNull();
    expect(dh.a).toBeGreaterThan(base.a * 2.5);
    expect(dh.b).toBeCloseTo(base.b);
    expect(dh.h.fx.count('ability_bombard.heavy.4')).toBe(1);
  });

  test('The Big One: every 5th shell x6 damage, radius x2, falloff from 32, double shove', () => {
    const h = harness();
    const e = foe(h, 6);
    const t = bombard(h, [0, 5, 0]);
    const logs: Log[] = [];
    for (let i = 0; i < 5; i++) { e.pushed = 0; e.pushAt = -99; e.d = 6; const p = h.ctx.path.at(6, 0, { x: 0, y: 0, hx: 0, hy: 1 }); e.x = p.x; e.y = p.y; logs.push(shoot(h, t, 0.6)); }
    const n = logs[0].landings[0], big = logs[4].landings[0];
    expect(big.dmg / n.dmg).toBeCloseTo(num('bombard.heavy.5', 'damage_mul'));
    expect(big.r / n.r).toBeCloseTo(num('bombard.heavy.5', 'radius_mul'));
    expect(big.falloff).toBe(num('bombard.heavy.5', 'falloff_from'));
    expect(h.fx.count('ability_bombard.heavy.5')).toBe(1);
    expect(6 - e.d).toBeGreaterThan(num('bombard.heavy.2', 'push') * 1.2); // pushed more than a normal shove
    expect(t.pipsMax).toBe(5);
  });
});

describe('Siege path', () => {
  test('Artillery: range x2, radius x1.15, dead zone 1.2, slower flight', () => {
    const h = harness();
    const a = bombard(h, [0, 0, 0]);
    const b = h.tower('bombard', { paths: [0, 0, 1], at: [3, 4] });
    expect(b.s.range / a.s.range).toBeCloseTo(num('bombard.siege.1', 'range_mul'));
    expect(b.s.radius / a.s.radius).toBeCloseTo(num('bombard.siege.1', 'radius_mul'));
    expect(b.s.minRange).toBe(num('bombard.siege.1', 'min_range'));
    foe(h, 17.6); // ~1.0 tile from the tower
    expect(h.fire(b)).toBe(false);
    foe(h, 6);
    expect(h.fire(b)).toBe(true);
    expect(h.shells[0].dur).toBeCloseTo(num('bombard.siege.1', 'flight'));
  });

  test('Incendiary: Burning at 30% of the blast; poisoned enemies take their poison x1.5 at once, poison stays', () => {
    const h = harness();
    const e = foe(h, 6);
    const p = foe(h, 6.05);
    poison(p, 10, 4, null, h.ctx);
    const t = bombard(h, [0, 0, 2]);
    shoot(h, t, 0.9);
    expect(isBurning(e, h.ctx.time)).toBe(true);
    expect(e.burn).toBeCloseTo(t.s.dmg * num('bombard.siege.2', 'burn_share'));
    // p: blast + ~ 10 dps x ~3.1 s left x 1.5
    expect((1e6 - p.hp) - (1e6 - e.hp)).toBeGreaterThan(40);
    expect(p.poison).toBe(10);
    expect(h.fx.count('ability_bombard.siege.2')).toBe(1);
  });

  test('Twin Salvo: two shells at two enemies >= 1.2 apart at 75%; one target gets both', () => {
    const h = harness();
    foe(h, 6); foe(h, 6.3); foe(h, 8);
    const t = bombard(h, [0, 0, 3], 'first');
    h.fire(t);
    expect(h.shells.length).toBe(2);
    const [s1, s2] = h.shells;
    expect(Math.hypot(s1.x1 - s2.x1, s1.y1 - s2.y1)).toBeGreaterThanOrEqual(num('bombard.siege.3', 'min_apart'));
    const h0 = harness();
    const t0 = h0.tower('bombard', { paths: [0, 0, 2], at: [3, 4] });
    expect(s1.dmg / t0.s.dmg).toBeCloseTo(num('bombard.siege.3', 'damage'));
    const h1 = harness();
    foe(h1, 6);
    const t1 = bombard(h1, [0, 0, 3]);
    h1.fire(t1);
    expect(h1.shells.length).toBe(2);
    expect(h1.shells[0].x1).toBeCloseTo(h1.shells[1].x1);
  });

  test('Flare: every 3rd shot exposes everything within 1.5x the radius, +25% for 4 s', () => {
    const h = harness();
    const e = foe(h, 6);
    const t = bombard(h, [0, 0, 4]);
    shoot(h, t, 0.9); shoot(h, t, 0.9);
    expect(e.exposedUntil).toBe(0);
    expect(t.pips).toBe(2);
    shoot(h, t, 0.9);
    expect(e.exposed).toBeCloseTo(num('bombard.siege.4', 'exposed'));
    expect(e.exposedUntil - h.ctx.time).toBeGreaterThan(3);
    expect(h.fx.count('ability_bombard.siege.4')).toBe(1);
  });

  test('Skyfall: every 4th shot lands on the densest lane tile anywhere (claimStrike), x4, radius x2, marker', () => {
    const h = harness();
    foe(h, 6);
    // a dense knot far out of range
    const knot: SimEnemy[] = [];
    for (let i = 0; i < 10; i++) knot.push(foe(h, 34.6 + i * 0.03));
    const t = bombard(h, [0, 0, 5]);
    for (let i = 0; i < 3; i++) shoot(h, t, 1);
    expect(knot.every((e) => e.hp === 1e6)).toBe(true);
    expect(h.fire(t)).toBe(true);
    const sky = h.shells.find((s) => s.dur === num('bombard.siege.5', 'delay'))!;
    expect(sky).toBeDefined();
    run(h, 1.0);
    expect(h.zones.filter((z) => z.kind === 'strike').length).toBe(1);
    const log = run(h, 1.2);
    expect(h.zones.filter((z) => z.kind === 'strike').length).toBe(0);
    const land = log.landings.find((l) => l.sh === sky)!;
    expect(land.dmg / (t.s.dmg * num('bombard.siege.3', 'damage'))).toBeCloseTo(num('bombard.siege.5', 'damage_mul'));
    expect(land.falloff).toBe(num('bombard.siege.5', 'falloff_from'));
    expect(knot.every((e) => e.hp < 1e6)).toBe(true);
    expect(h.fx.count('ability_bombard.siege.5')).toBe(1);
  });

  test('Skyfall waits for a strike slot (claimStrike -1) and still lands', () => {
    const h = harness();
    foe(h, 6);
    const t = bombard(h, [0, 0, 5]);
    for (let i = 0; i < 3; i++) shoot(h, t, 1);
    const real = h.ctx.claimStrike;
    let calls = 0;
    (h.ctx as { claimStrike: () => number }).claimStrike = () => (++calls < 10 ? -1 : real.call(h.ctx));
    h.fire(t);
    const log = run(h, 2.5);
    expect(calls).toBeGreaterThanOrEqual(10);
    expect(log.landings.some((l) => l.falloff === 16 && l.dmg > t.s.dmg * 2)).toBe(true);
  });
});

describe('builds and limits', () => {
  function crowd(h: Harness, n: number, from = 4.5, to = 9): SimEnemy[] {
    const out: SimEnemy[] = [];
    for (let i = 0; i < n; i++) out.push(foe(h, from + ((to - from) * i) / n, { hp: 1e7 }));
    return out;
  }
  function battle(paths: [number, number, number], seconds = 10) {
    const h = harness();
    const es = crowd(h, 60);
    const t = bombard(h, paths);
    let shots = 0;
    const log: Log = { landings: [] };
    for (let i = 0; i < seconds * 60; i++) {
      h.step(1 / 60);
      t.cd -= 1 / 60;
      if (t.cd <= 0 && h.fire(t)) { shots++; t.cd += 1 / t.s.rate; }
      landDue(h, log);
    }
    return { h, t, es, shots, log, dealt: t.dealt };
  }

  test('pure builds 5-0-0, 0-5-0, 0-0-5 run and out-damage no abilities on a crowd', () => {
    const none = battle([0, 0, 0]);
    for (const p of [[5, 0, 0], [0, 5, 0], [0, 0, 5]] as [number, number, number][]) {
      const b = battle(p);
      expect(b.shots).toBeGreaterThan(0);
      expect(b.dealt).toBeGreaterThan(none.dealt);
      for (const e of b.es) expect(e.pushed).toBeLessThanOrEqual(pushBudget(e) + 1e-9);
    }
  });

  test('mixed builds 3-2-0 and 1-2-2 combine (bomblets shove and crack; twin shells cluster)', () => {
    const a = battle([3, 2, 0], 4);
    expect(a.log.landings.some((l) => l.gen === 1)).toBe(true);
    expect(a.log.landings.some((l) => (l.tag & 7) === 3)).toBe(true);
    expect(a.es.some((e) => e.pushed > 0)).toBe(true);
    const b = battle([1, 2, 2], 4);
    expect(b.es.some((e) => e.burn > 0)).toBe(true);
    expect(b.es.some((e) => e.pushed > 0)).toBe(true);
    expect(b.log.landings.some((l) => l.gen === 1)).toBe(true);
    const c = battle([2, 1, 3], 4); // Twin Salvo with skipping, clustering shells
    expect(c.log.landings.filter((l) => l.gen === 0).length).toBeGreaterThan(c.shots * 2);
  });

  test('hits per landing stay <= 48 and sub-blasts per shell <= 12 in a huge crowd', () => {
    const h = harness();
    crowd(h, 300, 5.5, 6.5);
    const t = bombard(h, [2, 1, 2]); // Incendiary poison bursts count against the cap too
    for (const e of h.enemies) poison(e, 5, 4, null, h.ctx);
    let maxHits = 0;
    const orig = h.ctx.hurt.bind(h.ctx);
    let cur = 0;
    const begin = h.ctx.beginShot.bind(h.ctx);
    (h.ctx as { beginShot: typeof begin }).beginShot = (x) => { cur = 0; return begin(x); };
    (h.ctx as { hurt: typeof orig }).hurt = (e, d, s, f) => { if (d > 0 && e.alive) { cur++; if (cur > maxHits) maxHits = cur; } return orig(e, d, s, f); };
    const log = shoot(h, t);
    expect(maxHits).toBeGreaterThan(40);
    expect(maxHits).toBeLessThanOrEqual(48);
    expect(log.landings.length - 2).toBeLessThanOrEqual(12);
  });

  test('live-shell cap: bomblets that cannot fly merge into a wider blast of the parent', () => {
    const h = harness();
    const near = foe(h, 6);
    const t = bombard(h, [1, 0, 0]);
    h.fire(t);
    const lob = h.ctx.lob;
    run(h, 0.3); // still in flight (0.45 s)
    (h.ctx as { lob: typeof lob }).lob = (tt, x, y, d, r, f) => (tt === t && h.shells.length > 0 ? null : lob.call(h.ctx, tt, x, y, d, r, f));
    const before = near.hp;
    const log = run(h, 1);
    expect(log.landings.length).toBe(1);
    // the impact plus the merged bomblets: more than the plain blast
    expect(before - near.hp).toBeGreaterThan(t.s.dmg * 1.5);
  });

  test('status caps: Flare stays under the Exposed cap, Sunder does not lower a stronger crack', () => {
    const h = harness();
    const e = foe(h, 6, { armor: 10 });
    h.ctx.time = 0.01;
    const t = bombard(h, [0, 3, 0]);
    // a stronger crack from elsewhere wins
    e.cracked = 1; e.crackedUntil = 100;
    shoot(h, t, 0.6);
    expect(e.cracked).toBe(1);
    // a stronger Exposed from elsewhere is not replaced by the Flare's +25%
    const h2 = harness();
    const f = foe(h2, 6);
    const t2 = bombard(h2, [0, 0, 4]);
    shoot(h2, t2, 0.9); shoot(h2, t2, 0.9);
    f.exposed = 0.5; f.exposedUntil = 100;
    shoot(h2, t2, 0.9);
    expect(h2.fx.count('ability_bombard.siege.4')).toBe(1);
    expect(f.exposed).toBe(0.5);
  });

  test('crowd control does nothing while the live cap is reached (Big One shove at the cap)', () => {
    const h = harness();
    const es = crowd(h, 20, 5.5, 6.5);
    const t = bombard(h, [0, 5, 0]);
    h.ctx.full = true;
    for (let i = 0; i < 5; i++) shoot(h, t, 0.6);
    for (const e of es) expect(e.pushed).toBe(0);
    expect(es.some((e) => e.hp < 1e7)).toBe(true);
  });

  test('tiers stop when not owned: a tower changed from Cluster to Heavy no longer clusters', () => {
    const h = harness();
    foe(h, 6);
    const t = bombard(h, [1, 0, 0]);
    expect(shoot(h, t).landings.length).toBe(4);
    t.paths = [0, 1, 0];
    h.recompute();
    expect(shoot(h, t).landings.length).toBe(1);
  });
});
