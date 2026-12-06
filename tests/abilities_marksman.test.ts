// Marksman abilities (src/abilities/marksman.ts) through the stand-alone harness.
// Board: lane rows at y = 2.5 (x 1.5..8.5), 5.5, 8.5 (x 1.5..8.5), 11.5 (x 4.5..8.5); a tower at tile (4, 4)
// sits at (4.5, 4.5) between rows 2.5 and 5.5. Assertions are about behaviour and ratios, not balance.
import { describe, expect, test } from 'bun:test';
import { COLS, ROWS } from '../src/config';
import { harness, type Harness } from './harness';
import * as St from '../src/abilities/statuses';
import { scarCount, SHOT_HITS } from '../src/abilities/marksman';
import { TM_CHARGING } from '../src/data/marks';
import type { SimEnemy, SimTower } from '../src/abilities/api';

const BIG = 1e7;
type P = [number, number, number];

function setup(paths: P, o: { at?: [number, number]; mode?: 'first' | 'last' | 'strong' } = {}) {
  const h = harness();
  const t = h.tower('marksman', { paths, at: o.at ?? [4, 4], mode: o.mode ?? 'first' });
  return { h, t };
}
const lost = (e: SimEnemy) => e.maxHp - e.hp;
function mites(h: Harness, n: number, x: number, y: number, hp = BIG): SimEnemy[] {
  const out: SimEnemy[] = [];
  for (let i = 0; i < n; i++) out.push(h.enemy('mite', { x, y, hp }));
  return out;
}

describe('family fire basics', () => {
  test('a tower with a tier fires a beam through its target and hits everything on it once', () => {
    const { h, t } = setup([0, 0, 1]);
    const a = h.enemy('mite', { x: 4.5, y: 5.5, hp: BIG });
    const b = h.enemy('mite', { x: 4.5, y: 8.5, hp: BIG }); // 4 tiles down, inside range 5
    expect(h.fire(t)).toBe(true);
    expect(lost(a)).toBeCloseTo(t.s.dmg);
    expect(lost(b)).toBeCloseTo(t.s.dmg);
    expect(h.fx.count('beam')).toBe(1);
    expect(h.sounds.length).toBe(1);
    expect(h.sounds[0].startsWith('marksman_')).toBe(true);
  });
  test('nothing in range: no shot', () => {
    const { h, t } = setup([0, 0, 1]);
    h.enemy('mite', { x: 4.5, y: 13, hp: BIG });
    expect(h.fire(t)).toBe(false);
  });
});

describe('A. Lance', () => {
  test('Horizon: the beam goes on past its range to the board edge (range still decides the aim)', () => {
    for (const [paths, hitFar] of [[[0, 0, 1], false], [[1, 0, 0], true]] as [P, boolean][]) {
      const { h, t } = setup(paths);
      h.enemy('mite', { x: 4.5, y: 5.5, hp: BIG });
      const far = h.enemy('mite', { x: 4.5, y: 12.5, hp: BIG }); // 8 tiles away: out of range
      expect(h.fire(t)).toBe(true);
      expect(lost(far) > 0).toBe(hitFar);
    }
    // only the far enemy: out of range, so no shot even with Horizon
    const { h, t } = setup([1, 0, 0]);
    h.enemy('mite', { x: 4.5, y: 12.5, hp: BIG });
    expect(h.fire(t)).toBe(false);
  });
  test('Horizon: crowd falloff counts each lane crossing separately', () => {
    const { h, t } = setup([1, 0, 0]);
    const near = mites(h, 8, 4.5, 5.5);
    const far = mites(h, 8, 4.5, 8.5);
    h.fire(t);
    for (const e of [...near, ...far]) expect(lost(e)).toBeCloseTo(t.s.dmg); // 8 per crossing: full damage
    const g = setup([1, 0, 0]);
    const crowd = mites(g.h, 16, 4.5, 5.5);
    g.h.fire(g.t);
    for (const e of crowd) expect(lost(e)).toBeCloseTo(g.t.s.dmg * Math.sqrt(8 / 16));
  });
  test('hit cap: at most 48 hits per shot', () => {
    const { h, t } = setup([1, 0, 0]);
    const all = [...mites(h, 30, 4.5, 5.5), ...mites(h, 30, 4.5, 8.5)];
    h.fire(t);
    expect(all.filter((e) => lost(e) > 0).length).toBe(SHOT_HITS);
  });
  test('Trident: splits at the first hit into prongs at +-20 degrees doing 60%; every enemy hit once', () => {
    const run = (paths: P) => {
      const { h, t } = setup(paths, { mode: 'last' }); // aim at the nearest-lane-start enemy, straight down
      const first = h.enemy('mite', { x: 4.5, y: 5.5, hp: BIG });
      const centre = h.enemy('mite', { x: 4.5, y: 8.5, hp: BIG });
      const dx = 3 * Math.tan((20 * Math.PI) / 180);
      const left = h.enemy('mite', { x: 4.5 - dx, y: 8.5, hp: BIG });
      const right = h.enemy('mite', { x: 4.5 + dx, y: 8.5, hp: BIG });
      h.fire(t);
      return { t, h, first, centre, left, right };
    };
    const off = run([0, 0, 1]);
    expect(lost(off.left)).toBe(0);
    expect(lost(off.right)).toBe(0);
    const on = run([2, 0, 0]);
    expect(lost(on.first)).toBeCloseTo(on.t.s.dmg);   // once, not once per prong
    expect(lost(on.centre)).toBeCloseTo(on.t.s.dmg);
    expect(lost(on.left)).toBeCloseTo(on.t.s.dmg * 0.6);
    expect(lost(on.right)).toBeCloseTo(on.t.s.dmg * 0.6);
    expect(on.h.fx.count('beam')).toBe(3);
    expect(on.h.fx.count('ability_marksman.lance.2')).toBe(1);
  });
  test('Momentum: kills along a line make the later hits stronger, up to +300%', () => {
    const { h, t } = setup([3, 0, 0]);
    mites(h, 3, 4.5, 5.5, 1);                   // three kills first
    const tank = h.enemy('mite', { x: 4.5, y: 8.5, hp: BIG });
    h.fire(t);
    expect(lost(tank)).toBeCloseTo(t.s.dmg * (1 + 3 * 0.15));
    expect(h.fx.count('ability_marksman.lance.3')).toBe(3);
    const g = setup([3, 0, 0]);
    mites(g.h, 30, 4.5, 5.5, 1);                // 30 kills: capped at +300%
    const tank2 = g.h.enemy('mite', { x: 4.5, y: 8.5, hp: BIG });
    g.h.fire(g.t);
    expect(lost(tank2)).toBeCloseTo(g.t.s.dmg * 4);
  });
  test('Line Up: fires along the line through the most enemies; a boss counts as 5', () => {
    const run = (paths: P, loneType: 'mite' | 'boss', n: number) => {
      const { h, t } = setup(paths, { mode: 'last' });
      const lone = h.enemy(loneType, { x: 2.5, y: 2.5, hp: BIG, armor: 0 }); // the mode's favourite (lowest d)
      const pack = mites(h, n, 4.5, 5.5);
      h.fire(t);
      return { h, lone, pack };
    };
    const off = run([0, 0, 1], 'mite', 5);
    expect(lost(off.lone)).toBeGreaterThan(0);
    expect(off.pack.every((e) => lost(e) === 0)).toBe(true);
    const on = run([4, 0, 0], 'mite', 5);
    expect(on.pack.every((e) => lost(e) > 0)).toBe(true);
    expect(on.h.fx.count('ability_marksman.lance.4')).toBe(1);
    const boss = run([4, 0, 0], 'boss', 3);   // 5 > 3: the boss line wins
    expect(lost(boss.lone)).toBeGreaterThan(0);
    expect(boss.pack.every((e) => lost(e) === 0)).toBe(true);
  });
  test('Starburst: five lines, each reflecting once off the board edge; at most 10 segments', () => {
    const probe = (paths: P) => {
      const { h, t } = setup(paths);
      h.enemy('mite', { x: 4.5, y: 5.5, hp: BIG });
      // reachable only by the +15 degree prong after it bounces off the bottom edge
      const bounce = h.enemy('mite', { x: 4.5 + 8.5 * Math.tan(Math.PI / 12) + 2.5 * Math.tan(Math.PI / 12), y: 11.5, hp: BIG });
      h.fire(t);
      return { h, t, bounce };
    };
    const four = probe([4, 0, 0]);
    expect(lost(four.bounce)).toBe(0);
    const five = probe([5, 0, 0]);
    expect(lost(five.bounce)).toBeCloseTo(five.t.s.dmg * 0.75);
    expect(five.h.fx.count('beam')).toBe(10);
    expect(five.h.fx.count('ability_marksman.lance.5')).toBe(1);
  });
});

describe('B. Executioner', () => {
  test('Heavy Draw: rate x0.5, damage x2.6, width x1.6; a lingering beam and a shake', () => {
    const { h, t } = setup([0, 1, 0]);
    const b = h.tower('marksman', { at: [6, 4] });
    expect(t.s.rate / b.s.rate).toBeCloseTo(0.5);
    expect(t.s.dmg / b.s.dmg).toBeCloseTo(2.6);
    expect(t.s.width / b.s.width).toBeCloseTo(1.6);
    h.enemy('mite', { x: 4.5, y: 5.5, hp: BIG });
    h.fire(t);
    expect(h.fx.count('ability_marksman.executioner.1')).toBe(1);
    expect(h.fx.count('shake')).toBe(1);
  });
  test('Heartseeker: aims at the biggest enemy and adds 2% of its max health', () => {
    const { h, t } = setup([0, 2, 0]);
    expect(t.s.bigFirst).toBe(1);
    const mite = h.enemy('mite', { x: 4.5, y: 5.5, hp: BIG });  // higher d: the 'first' favourite
    const brute = h.enemy('brute', { x: 3.5, y: 2.5, hp: 10000, armor: 0 });
    h.fire(t);
    expect(lost(mite)).toBe(0);
    expect(lost(brute)).toBeCloseTo(t.s.dmg + 0.02 * 10000);
    expect(h.fx.count('ability_marksman.executioner.2')).toBe(1);
  });
  test('Heartseeker: the share lands exactly at 2% even on an Exposed boss (boss %-health rule)', () => {
    const { h, t } = setup([0, 2, 0]);
    const boss = h.enemy('boss', { x: 4.5, y: 5.5, hp: 100000, armor: 0 });
    St.expose(boss, 0.5, 10, h.ctx);
    h.fire(t);
    expect(lost(boss)).toBeCloseTo(t.s.dmg * 1.5 + 0.02 * 100000);
  });
  test('Pin Down: shoves large enemies 0.35 and bosses 0.2, once per 1.5 s, within the budget', () => {
    const { h, t } = setup([0, 3, 0]);
    const brute = h.enemy('brute', { d: 8, hp: BIG });
    const boss = h.enemy('boss', { d: 8, hp: BIG });
    const mite = h.enemy('mite', { d: 8, hp: BIG });
    h.hit(t, brute, 1); h.hit(t, boss, 1); h.hit(t, mite, 1);
    expect(brute.d).toBeCloseTo(8 - 0.35);
    expect(boss.d).toBeCloseTo(8 - 0.2);
    expect(mite.d).toBe(8);
    h.ctx.time += 0.5;
    h.hit(t, brute, 1);
    expect(brute.d).toBeCloseTo(8 - 0.35);  // Pin Down cooldown
    for (let i = 0; i < 6; i++) { h.ctx.time += 1.6; h.hit(t, brute, 1); h.hit(t, boss, 1); }
    expect(brute.pushed).toBeCloseTo(St.PUSH_BUDGET_LARGE);
    expect(boss.pushed).toBeCloseTo(St.PUSH_BUDGET_BOSS);
    expect(h.fx.count('ability_marksman.executioner.3')).toBeGreaterThan(2);
  });
  test('Pin Down does nothing while the live cap suspends crowd control', () => {
    const { h, t } = setup([0, 3, 0]);
    const brute = h.enemy('brute', { d: 8, hp: BIG });
    h.ctx.full = true;
    h.hit(t, brute, 1);
    expect(brute.d).toBe(8);
    expect(brute.pushed).toBe(0);
  });
  test('Needle Point: every hit ignores armour, the first enemy on the line always crits', () => {
    const run = (paths: P) => {
      const { h, t } = setup(paths);
      const a = h.enemy('brute', { x: 4.5, y: 5.5, hp: BIG, armor: 30 });
      const b = h.enemy('brute', { x: 4.5, y: 8.5, hp: BIG, armor: 30 });
      h.fire(t);
      return { h, t, a, b };
    };
    // Heartseeker aims at b (both large, b further along); a is the first enemy on the line
    const off = run([0, 3, 0]);
    expect(lost(off.a)).toBeLessThan(off.t.s.dmg);
    const on = run([0, 4, 0]);
    expect(lost(on.a)).toBeCloseTo(on.t.s.dmg * on.h.ctx.mods.critMul);
    expect(lost(on.b)).toBeCloseTo(on.t.s.dmg + 0.02 * BIG);
  });
  test('Kill Shot: with a boss in range normal shots pause; every 3 s a x10 crit + 6% + shove 0.4', () => {
    const { h, t } = setup([0, 5, 0]);
    const boss = h.enemy('boss', { x: 4.5, y: 5.5, hp: 1e6, armor: 0 });
    const d0 = boss.d;
    h.step(0.1);
    expect(t.marks & TM_CHARGING).toBeTruthy();
    expect(h.fire(t)).toBe(false);          // charging: no normal shot
    expect(lost(boss)).toBe(0);
    expect(t.meter).toBeGreaterThan(0);
    h.step(2.8);
    expect(lost(boss)).toBe(0);
    h.step(0.15);
    const one = t.s.dmg * 10 * h.ctx.mods.critMul + 0.06 * 1e6;
    expect(lost(boss)).toBeCloseTo(one);
    expect(boss.d).toBeCloseTo(d0 - 0.4);
    expect(h.fx.count('ability_marksman.executioner.5')).toBe(1);
    h.step(3);
    expect(h.fx.count('ability_marksman.executioner.5')).toBe(2);
    expect(boss.pushed).toBeCloseTo(St.PUSH_BUDGET_BOSS);  // 0.4 + what is left of 0.6
    // the boss leaves: it fires normally again
    boss.alive = false;
    const m = h.enemy('mite', { x: 4.5, y: 5.5, hp: BIG });
    h.step(0.05);
    expect(t.marks & TM_CHARGING).toBe(0);
    expect(h.fire(t)).toBe(true);
    expect(lost(m)).toBeGreaterThan(0);
  });
  test('Kill Shot still hits at the live cap, but does not shove', () => {
    const { h } = setup([0, 5, 0]);
    const boss = h.enemy('boss', { x: 4.5, y: 5.5, hp: 1e6, armor: 0 });
    h.ctx.full = true;
    h.step(3.1);
    expect(lost(boss)).toBeGreaterThan(0);
    expect(boss.pushed).toBe(0);
  });
});

describe('C. Painter', () => {
  test('Paint: enemies hit are Exposed +15% for 4 s; a stronger Exposed is kept', () => {
    const { h, t } = setup([0, 0, 1]);
    const a = h.enemy('mite', { x: 4.5, y: 5.5, hp: BIG });
    const b = h.enemy('mite', { x: 4.5, y: 8.5, hp: BIG });
    St.expose(b, 0.5, 10, h.ctx);
    h.fire(t);
    expect(a.exposed).toBeCloseTo(0.15);
    expect(a.exposedUntil).toBeCloseTo(4);
    expect(b.exposed).toBeCloseTo(0.5);
  });
  test('Long Watch: whole-board range; the beam ends 1.5 tiles past the target unless Horizon', () => {
    const { t } = setup([0, 0, 2]);
    expect(t.s.range).toBeGreaterThanOrEqual(Math.hypot(COLS, ROWS));
    const run = (paths: P) => {
      const { h, t } = setup(paths, { at: [0, 11] });  // (0.5, 11.5), looking along lane row 11.5
      const target = h.enemy('mite', { x: 5.0, y: 11.5, hp: BIG });
      const behind = h.enemy('mite', { x: 6.0, y: 11.5, hp: BIG });
      const far = h.enemy('mite', { x: 8.0, y: 11.5, hp: BIG });
      h.fire(t);
      return { target, behind, far };
    };
    const lw = run([0, 0, 2]);
    expect(lost(lw.target)).toBeGreaterThan(0);
    expect(lost(lw.behind)).toBeGreaterThan(0);
    expect(lost(lw.far)).toBe(0);
    const both = run([1, 0, 2]);
    expect(lost(both.far)).toBeGreaterThan(0);
    // anywhere on the map
    const g = setup([0, 0, 2], { at: [0, 0] });
    const e = g.h.enemy('mite', { x: 4.5, y: 13.5, hp: BIG });
    expect(g.h.fire(g.t)).toBe(true);
    expect(lost(e)).toBeGreaterThan(0);
  });
  test('Afterglow: the lane part of the beam stays 2 s and sets enemies on it Burning', () => {
    const { h, t } = setup([0, 0, 3]);
    h.enemy('mite', { x: 4.5, y: 5.5, hp: BIG });
    h.fire(t);
    expect(scarCount(h.ctx, t)).toBe(1);
    expect(h.zones.filter((z) => z.kind === 'scar').length).toBe(1);
    const walker = h.enemy('mite', { x: 4.6, y: 5.5, hp: BIG });
    h.step(0.3);
    expect(walker.burn).toBeCloseTo(0.3 * t.s.dmg);
    expect(St.isBurning(walker, h.ctx.time)).toBe(true);
    h.step(2);
    expect(scarCount(h.ctx, t)).toBe(0);
    const late = h.enemy('mite', { x: 4.4, y: 5.5, hp: BIG });
    h.step(0.3);
    expect(late.burn).toBe(0);
  });
  test('Afterglow caps: 4 scars per tower, 24 on the board; selling removes a tower\'s scars', () => {
    const { h, t } = setup([2, 0, 3]);           // Trident: three lines per shot
    mites(h, 3, 4.5, 5.5);
    for (let i = 0; i < 4; i++) { h.fire(t); h.ctx.time += 0.1; }
    expect(scarCount(h.ctx, t)).toBeLessThanOrEqual(4);
    expect(scarCount(h.ctx, t)).toBeGreaterThan(1);
    const more: SimTower[] = [];
    for (let c = 0; c < 8; c++) more.push(h.tower('marksman', { paths: [2, 0, 3], at: [c % 2 === 0 ? 0 : 9, 3 + c] }));
    for (let k = 0; k < 3; k++) { for (const m of more) h.fire(m); h.ctx.time += 0.1; }
    expect(scarCount(h.ctx)).toBeLessThanOrEqual(24);
    for (const tw of [t, ...more]) expect(scarCount(h.ctx, tw)).toBeLessThanOrEqual(4);
    const mine = scarCount(h.ctx, more[0]);
    for (const f of more[0].hk.sold ?? []) f(more[0], h.ctx);
    expect(scarCount(h.ctx, more[0])).toBe(0);
    expect(mine).toBeGreaterThanOrEqual(0);
  });
  test('Catalyst: poison and burn left go off at once x1.5; frozen enemies take x2', () => {
    const { h, t } = setup([0, 0, 4]);
    const p = h.enemy('mite', { x: 4.5, y: 5.5, hp: BIG });
    St.poison(p, 10, 2, null, h.ctx);
    const q = setup([0, 0, 4]);
    const plain = q.h.enemy('mite', { x: 4.5, y: 5.5, hp: BIG });
    h.fire(t); q.h.fire(q.t);
    expect(lost(p) - lost(plain)).toBeCloseTo(10 * 2 * 1.5 * 1.15); // after Paint's +15%
    expect(St.isPoisoned(p, h.ctx.time)).toBe(true);
    expect(h.fx.count('ability_marksman.painter.4')).toBe(1);
    const f = setup([0, 0, 4]);
    const ice = f.h.enemy('mite', { x: 4.5, y: 5.5, hp: BIG });
    St.freeze(ice, f.h.ctx);
    f.h.fire(f.t);
    expect(lost(ice)).toBeCloseTo(f.t.s.dmg * 2);
  });
  test('Sweep: one shot swept 60 degrees toward the enemies behind over 0.5 s, each hit once; paint +30% for 6 s', () => {
    const { h, t } = setup([0, 0, 5]);
    const target = h.enemy('mite', { x: 4.5, y: 5.5, hp: BIG });
    const b1 = h.enemy('mite', { x: 5.0, y: 5.5, hp: BIG });   // behind the target (lower lane distance)
    const b2 = h.enemy('mite', { x: 5.5, y: 5.5, hp: BIG });
    expect(h.fire(t)).toBe(true);
    expect(lost(target)).toBeCloseTo(t.s.dmg);
    expect(h.fire(t)).toBe(false);             // held while sweeping
    h.step(0.55);
    for (const e of [target, b1, b2]) expect(lost(e)).toBeCloseTo(t.s.dmg); // once each
    expect(b2.exposed).toBeCloseTo(0.3);
    expect(b2.exposedUntil - h.ctx.time).toBeGreaterThan(5);
    expect(h.fx.count('ability_marksman.painter.5')).toBe(1);
    expect(h.fx.count('beam')).toBe(1);        // one fan, not five beams
    expect(h.fire(t)).toBe(true);
  });
  test('Sweep keeps the 48-hit cap across its sub-beams', () => {
    const { h, t } = setup([0, 0, 5]);
    const all = [...mites(h, 30, 4.5, 5.5), ...mites(h, 30, 5.5, 5.5)];
    h.fire(t);
    h.step(0.6);
    expect(all.filter((e) => lost(e) > 0).length).toBe(SHOT_HITS);
  });
});

describe('builds', () => {
  const crowd = (h: Harness) => {
    const out: SimEnemy[] = [];
    for (const [x, y] of [[2.5, 2.5], [4.5, 2.5], [6.5, 2.5], [8.5, 4], [3.5, 5.5], [4.5, 5.5], [6.5, 5.5], [4.5, 8.5], [6.5, 8.5], [8.5, 10], [6.5, 11.5], [4.5, 13]] as const) {
      for (let i = 0; i < 12; i++) out.push(h.enemy(i === 0 ? 'brute' : 'mite', { x, y, hp: BIG }));
    }
    out.push(h.enemy('boss', { x: 5.5, y: 5.5, hp: BIG }));
    return out;
  };
  for (const paths of [[5, 0, 0], [0, 5, 0], [0, 0, 5], [2, 0, 3], [0, 3, 2], [3, 2, 0], [1, 1, 3]] as P[]) {
    test(`build ${paths.join('-')}: fires in a crowd within the hit and beam limits`, () => {
      const { h, t } = setup(paths);
      const all = crowd(h);
      for (let k = 0; k < 6; k++) {
        const before = h.fx.count('beam');
        const hpBefore = all.map((e) => e.hp);
        const ok = h.fire(t);
        h.step(0.6);
        if (ok) {
          expect(h.fx.count('beam') - before).toBeLessThanOrEqual(10);
          const hitCount = all.filter((e, i) => e.hp < hpBefore[i]).length;
          expect(hitCount).toBeLessThanOrEqual(SHOT_HITS + 1); // + a scar/Kill Shot hit in the same 0.6 s
        }
        h.ctx.time += 0.5;
      }
      expect(t.dealt).toBeGreaterThan(0);
    });
  }
  test('mixed Painter 3 + Lance 2: split beams from anywhere, painted, leaving scars', () => {
    const { h, t } = setup([2, 0, 3], { mode: 'last' });
    const target = h.enemy('mite', { x: 4.5, y: 5.5, hp: BIG });
    const dx = 3 * Math.tan((20 * Math.PI) / 180);
    const side = h.enemy('mite', { x: 4.5 + dx, y: 8.5, hp: BIG });
    h.fire(t);
    // Long Watch + Horizon: aimed from anywhere, and the beam and its prongs still run to the edge
    expect(lost(side)).toBeCloseTo(t.s.dmg * 0.6);
    expect(side.exposed).toBeCloseTo(0.15);
    expect(target.exposed).toBeCloseTo(0.15);
    expect(h.fx.count('beam')).toBe(3);
    expect(scarCount(h.ctx, t)).toBeGreaterThanOrEqual(2);
  });
  test('mixed Executioner 2 + Lance 3: Heartseeker aims the split, heavy prongs follow', () => {
    const { h, t } = setup([3, 2, 0]);
    const mite = h.enemy('mite', { x: 4.5, y: 5.5, hp: BIG });
    const brute = h.enemy('brute', { x: 3.5, y: 2.5, hp: 10000, armor: 0 });
    h.fire(t);
    expect(t.aim).toBe(brute);
    expect(lost(brute)).toBeCloseTo(t.s.dmg + 200);
    expect(lost(mite)).toBe(0);
  });
});

// =====================================================================================================
// In the real game (src/game.ts): towers built, advanced and picked as a player would, real waves.
// =====================================================================================================
import { Game } from '../src/game';
import { recorder, rich, advanceTo, dummy, run, type Rec } from './helpers';
import { HARD_CAP } from '../src/config';
import type { Enemy, Tower } from '../src/types';

type G = { g: Game; rec: Rec; t: Tower };
const cast = <T>(x: unknown) => x as T;

/** A Marksman at tile (c, r) taken to Future with the five picks in `plan` (build pick first). */
function real(plan: (0 | 1 | 2 | null)[], at: [number, number] = [4, 4], g0?: { g: Game; rec: Rec }): G {
  const rec = g0?.rec ?? recorder();
  const g = g0?.g ?? rich({ fx: rec.fx, sfx: rec.sfx });
  cast<{ lives: number }>(g).lives = 1e9;
  const t = g.build('marksman', at[0], at[1])!;
  expect(t).toBeTruthy();
  expect(t.pendingPicks).toBe(1);
  expect(g.pick(t, plan[0]!)).toBe(true);
  advanceTo(g, t, 5, (_t, i) => plan[i + 1]);
  return { g, rec, t };
}
/** Spawns a stationary enemy and makes it as tough as asked. */
function tough(g: Game, type: Parameters<Game['spawnAt']>[0], x: number, y: number, hp = 1e15): Enemy {
  const e = dummy(g, type, x, y);
  e.hp = e.maxHp = hp;
  return e;
}
/** Exactly one shot of t on the next step. */
function oneShot(g: Game, t: Tower): void {
  cast<{ cd: number }>(t).cd = 0;
  g.step(1 / 60);
}
/** Runs real waves from `wave` for `seconds`, calling the next wave whenever allowed; calls `each` per step. */
function waves(g: Game, wave: number, seconds: number, each?: () => void): void {
  cast<{ wave: number }>(g).wave = wave;
  g.start();
  for (let i = 0; i < seconds * 60; i++) {
    if (g.canCall && g.enemies.length < 300) g.callWave();
    g.step(1 / 60);
    each?.();
  }
}
const hitBy = (list: Enemy[]) => list.filter((e) => !e.alive || e.hp < e.maxHp).length;

describe('real game: picks reach the top tier of each path', () => {
  test('paths and stats after real picks', () => {
    const a = real([0, 0, 0, 0, 0]);
    expect(a.t.paths).toEqual([5, 0, 0]);
    const b = real([1, 1, 1, 1, 1]);
    expect(b.t.paths).toEqual([0, 5, 0]);
    expect(b.t.s.bigFirst).toBe(1);
    const c = real([2, 2, 2, 2, 2]);
    expect(c.t.paths).toEqual([0, 0, 5]);
    expect(c.t.s.range).toBeGreaterThanOrEqual(Math.hypot(COLS, ROWS));
  });
});

describe('real game: Lance 5 (The Meridian)', () => {
  test('one shot: five lines bounce into 10 segments, at most 48 hits, every enemy once', () => {
    const { g, rec, t } = real([0, 0, 0, 0, 0]);
    const crowd: Enemy[] = [];
    for (const [x, y] of [[2.5, 2.5], [4.5, 2.5], [6.5, 2.5], [8.5, 4], [3.5, 5.5], [4.5, 5.5], [6.5, 5.5], [4.5, 8.5], [6.5, 8.5], [8.5, 10], [6.5, 11.5], [4.5, 13]] as const) {
      for (let i = 0; i < 15; i++) crowd.push(tough(g, 'mite', x, y));
    }
    const beams = rec.calls.beam ?? 0;
    oneShot(g, t);
    expect((rec.calls.beam ?? 0) - beams).toBe(10);
    expect(rec.calls['ability_marksman.lance.5']).toBe(1);
    const n = hitBy(crowd);
    expect(n).toBeGreaterThan(8);
    expect(n).toBeLessThanOrEqual(SHOT_HITS);
  });
  test('in real waves: starbursts fire and kills feed Momentum', () => {
    const { g, rec, t } = real([0, 0, 0, 0, 0]);
    waves(g, 60, 40);
    expect(rec.calls['ability_marksman.lance.5'] ?? 0).toBeGreaterThan(3);
    expect(rec.calls['ability_marksman.lance.3'] ?? 0).toBeGreaterThan(0);
    expect(t.kills).toBeGreaterThan(0);
  });
});

describe('real game: Executioner 5 (Kill Shot)', () => {
  test('a boss in range: normal shots pause, then a crit x10 + 6% hit and a shove inside the boss budget', () => {
    const { g, rec, t } = real([1, 1, 1, 1, 1]);
    const boss = tough(g, 'boss', 4.5, 5.5, 1e15);
    tough(g, 'mite', 4.5, 2.5, 1e15);
    const d0 = boss.d;
    run(g, 0.5);
    expect(t.marks & TM_CHARGING).toBeTruthy();
    expect(rec.calls.beam ?? 0).toBe(0);              // no normal shots while charging
    run(g, 2.7);
    expect(rec.calls['ability_marksman.executioner.5']).toBe(1);
    expect(boss.maxHp - boss.hp).toBeGreaterThanOrEqual(0.06 * boss.maxHp);
    expect(d0 - boss.d).toBeGreaterThan(0.3);
    run(g, 12);
    expect(rec.calls['ability_marksman.executioner.5']).toBeGreaterThanOrEqual(4);
    expect(cast<{ pushed: number }>(boss).pushed).toBeLessThanOrEqual(St.PUSH_BUDGET_BOSS + 1e-9);
  });
  test('in real waves: the age boss of wave 30 meets Kill Shots', () => {
    const { g, rec } = real([1, 1, 1, 1, 1]);
    waves(g, 29, 120);
    expect(rec.calls['ability_marksman.executioner.5'] ?? 0).toBeGreaterThan(0);
  });
  test('the Kill Shot card shows the hit it really lands (10x, crit)', () => {
    // Future reached with the last pick banked: the sheet offers Kill Shot
    const { g, t } = real([1, 1, 1, 1, null]);
    expect(t.paths).toEqual([0, 4, 0]);
    expect(t.pendingPicks).toBe(1);
    const card = g.pickOffer(t, false).find((c) => c.tierId === 'marksman.executioner.5')!;
    const shown = Number(card.numbers.split(':')[1].split('+')[0].replace(/[^0-9]/g, ''));
    expect(g.pick(t, 1)).toBe(true);
    expect(shown / (10 * t.s.dmg * g.mods.critMul)).toBeCloseTo(1, 2);
  });
});

describe('real game: Painter 5 (Sweep) and The Painter (Painter 3 + Lance 2)', () => {
  test('Sweep in real waves: fans fire, painted +30%, from anywhere on the map', () => {
    const { g, rec } = real([2, 2, 2, 2, 2], [0, 0]);
    let painted = 0;
    waves(g, 60, 30, () => { for (const e of g.enemies) if (e.exposed > 0.29 && g.time < e.exposedUntil) painted++; });
    expect(rec.calls['ability_marksman.painter.5'] ?? 0).toBeGreaterThan(3);
    expect(painted).toBeGreaterThan(0);
    for (const e of g.enemies) expect(e.exposed).toBeLessThanOrEqual(St.EXPOSED_CAP);
  });
  test('The Painter: split beams from anywhere leave burning scars, 4 per tower, 24 on the board', () => {
    const rec = recorder();
    const g = rich({ fx: rec.fx, sfx: rec.sfx });
    const ts: Tower[] = [];
    const spotsList: [number, number][] = [[0, 0], [9, 0], [0, 4], [4, 4], [9, 7], [0, 10], [3, 7], [6, 7]];
    for (const at of spotsList) ts.push(real([0, 0, 2, 2, 2], at, { g, rec }).t);
    let burning = 0, maxScars = 0;
    waves(g, 60, 30, () => {
      const sc = g.zones.filter((z) => z.kind === 'scar' && g.time < z.until).length;
      if (sc > maxScars) maxScars = sc;
      for (const e of g.enemies) if (e.burn > 0 && g.time < e.burnUntil) burning++;
    });
    expect(burning).toBeGreaterThan(0);
    expect(maxScars).toBeGreaterThan(0);
    expect(maxScars).toBeLessThanOrEqual(24);
    const ctx = cast<{ ctx: Parameters<typeof scarCount>[0] }>(g).ctx;
    for (const t of ts) expect(scarCount(ctx, cast<SimTower>(t))).toBeLessThanOrEqual(4);
  });
});

describe('real game: mixed Executioner 3 + Painter 2, and the limits under real crowds', () => {
  test('Pin Down from anywhere: pushes stay inside every enemy\'s lifetime budget', () => {
    const { g, rec } = real([1, 2, 1, 2, 1], [0, 0]);
    let over = 0;
    const seen = new Set<Enemy>();
    waves(g, 60, 40, () => {
      for (const e of g.enemies) {
        if (e.pushed > 0) seen.add(e);
        if (e.pushed > St.pushBudget(cast<SimEnemy>(e)) + 1e-9) over++;
      }
    });
    expect(over).toBe(0);
    expect(rec.calls['ability_marksman.executioner.3'] ?? 0).toBeGreaterThan(0);
    expect(seen.size).toBeGreaterThan(0);
  });
  test('at the live-enemy cap nothing is shoved, damage still lands', () => {
    const { g, t } = real([1, 2, 1, 2, 1]);
    const big: Enemy[] = [];
    for (let i = 0; i < HARD_CAP; i++) big.push(tough(g, i % 2 ? 'brute' : 'splitter', 1.5 + (i % 8), 5.5));
    const boss = tough(g, 'boss', 4.5, 5.5);
    oneShot(g, t);
    run(g, 2);
    expect(g.enemies.length).toBeGreaterThanOrEqual(HARD_CAP);
    expect(big.every((e) => e.pushed === 0) && boss.pushed === 0).toBe(true);
    expect(hitBy([...big, boss])).toBeGreaterThan(0);
  });
  test('every build keeps 48 hits and 10 beams per shot in a packed lane', () => {
    for (const plan of [[0, 0, 0, 0, 0], [0, 0, 2, 2, 2], [2, 2, 2, 2, 2], [1, 0, 0, 1, 0], [0, 1, 2, 0, 1]] as (0 | 1 | 2)[][]) {
      const { g, rec, t } = real(plan);
      const crowd: Enemy[] = [];
      for (let i = 0; i < 300; i++) crowd.push(tough(g, 'mite', 1.5 + (i % 15) * 0.5, [2.5, 5.5, 8.5][i % 3]));
      const beams = rec.calls.beam ?? 0;
      oneShot(g, t);
      expect((rec.calls.beam ?? 0) - beams).toBeLessThanOrEqual(10);
      expect(hitBy(crowd)).toBeLessThanOrEqual(SHOT_HITS);
      run(g, 0.6); // Sweep's later sub-beams share the cap (painted = hit by a beam; scar burns paint nothing)
      if (t.paths[2] > 0) expect(crowd.filter((e) => e.exposed > 0).length).toBeLessThanOrEqual(SHOT_HITS);
    }
  });
});
