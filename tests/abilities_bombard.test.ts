// Bombard abilities (src/abilities/bombard.ts) through the real game: real builds, real age steps and picks,
// the real shellStep (core blast with per-shell falloff, then the family's land hook), real waves. Landings are
// observed through fx.blast (the core draws one per bombard landing, before the land hooks run): the matching
// shell is snapshotted there. Assertions are about behaviour and ratios, not balance numbers.
import { describe, expect, test } from 'bun:test';
import { Game } from '../src/game';
import { HARD_CAP } from '../src/config';
import { F_AREA, F_DOT, type AbilityCtx, type SimEnemy, type SimShell, type SimTower } from '../src/abilities/api';
import { num } from '../src/abilities/define';
import { TIERS } from '../src/data/abilities';
import { isBurning, poison, pushBudget, EXPOSED_CAP, CRACKED_CAP } from '../src/abilities/statuses';
import type { EnemyId, FxSink, PathIx, TargetMode } from '../src/types';
import { advanceTo, recorder, rich, type Rec } from './helpers';

interface Land { sh: SimShell; dmg: number; r: number; tag: number; gen: number; x: number; y: number; falloff: number; at: number }
interface W { g: Game; r: Rec; log: Land[] }
type Pick = PathIx | null;
type Inner = { fire(t: SimTower): boolean; shotHooks(t: SimTower, free: boolean): void; lives: number; wave: number; gold: number };
const inner = (g: Game) => g as unknown as Inner;
const HIT_CAP = 48; // FINAL.md limits (not tier data)
const roleOf = (tag: number) => tag & 7;
// numbers from the generated data (never typed: the balance pass changes them)
const CB_N = num('bombard.cluster.1', 'bomblets');
const SK_HOPS = num('bombard.cluster.2', 'hops');
const CC_N = num('bombard.cluster.4', 'minis_per_bomblet');
const SUB_CAP = num('bombard.cluster.4', 'cap_per_shell');
const CP_EVERY = num('bombard.cluster.5', 'every');
const DH_MUL = num('bombard.heavy.4', 'damage_mul');
const BO_EVERY = num('bombard.heavy.5', 'every');
const TS_N = num('bombard.siege.3', 'shells');
const FL_EVERY = num('bombard.siege.4', 'every');
const SF_EVERY = num('bombard.siege.5', 'every');
/** Landings of one Cluster shell with Skip, Aftershock and Chain Cluster: its own landings + capped sub-blasts. */
const CHAIN_LANDINGS = 1 + Math.min(SUB_CAP, SK_HOPS + 1 + CB_N + CB_N * CC_N);
const SIX_LANDINGS = 1 + SK_HOPS + 1 + CB_N; // the same shell before Chain Cluster

function world(): W {
  const r = recorder();
  const log: Land[] = [];
  const w = { r, log } as W;
  const fx: FxSink = {
    ...r.fx,
    blast(x, y, rad, c) {
      r.fx.blast(x, y, rad, c);
      for (const s of w.g.shells as SimShell[]) {
        if (s.x1 === x && s.y1 === y && s.radius === rad && w.g.time >= s.t0 + s.dur) {
          log.push({ sh: s, dmg: s.dmg, r: s.radius, tag: s.tag, gen: s.gen, x, y, falloff: s.falloff, at: w.g.time });
          break;
        }
      }
    },
  };
  w.g = rich({ fx, sfx: r.sfx });
  inner(w.g).lives = 1e9;
  return w;
}

/** A Bombard advanced with real picks: picks[i] is taken at the i-th age step (null = banked, no tier). */
function bombard(w: W, picks: Pick[], o: { at?: [number, number]; mode?: TargetMode; hold?: boolean } = {}): SimTower {
  const [c, r] = o.at ?? [3, 4];
  const t = w.g.build('bombard', c, r)! as SimTower;
  expect(t).toBeTruthy();
  advanceTo(w.g, t, picks.length, (_t, i) => picks[i]);
  if (o.mode) w.g.setMode(t, o.mode);
  if (o.hold !== false) t.cd = 1e9; // fires only when the test says so
  return t;
}

function foe(w: W, d: number, o: { hp?: number; armor?: number; type?: EnemyId; speed?: number } = {}): SimEnemy {
  const e = w.g.spawnAt(o.type ?? 'mite', d, 0, 1) as SimEnemy;
  e.speed = o.speed ?? 0;
  e.hp = e.maxHp = e.maxHp0 = o.hp ?? 1e15;
  e.shield = e.maxShield = 0;
  e.armor = o.armor ?? 0;
  return e;
}

function run(w: W, seconds: number): void { for (let i = Math.round(seconds * 60); i > 0; i--) w.g.step(1 / 60); }

/** Fires t once now (after a step, so new enemies are bucketed), with its shot hooks. */
function fireNow(w: W, t: SimTower): boolean {
  w.g.step(1 / 60);
  const ok = inner(w.g).fire(t);
  if (ok) inner(w.g).shotHooks(t, false);
  return ok;
}

/** One real shot of t (family fire + shot hooks, as towerStep does), then `seconds` of game. */
function shoot(w: W, t: SimTower, seconds = 3): Land[] {
  w.g.step(1 / 60); // bucket the enemies placed since the last step (targeting reads the buckets)
  const from = w.log.length;
  expect(inner(w.g).fire(t)).toBe(true);
  inner(w.g).shotHooks(t, false);
  run(w, seconds);
  return w.log.slice(from);
}

const ctxOf = (g: Game) => (g as unknown as { ctx: AbilityCtx }).ctx;
const lane = (w: W, x: number, y: number) => ctxOf(w.g).nearestLane(x, y);
const TIERS_OFF = TIERS['bombard.cluster.1'].numbers.offsets as readonly number[];

// ------------------------------------------------------------------------------------------------ Cluster
describe('Cluster path (real game)', () => {
  test('Cluster Bomb: 3 bomblets along the lane at 40% damage, 55% radius; bomblets never cluster again', () => {
    const w = world();
    foe(w, 6);
    const t = bombard(w, [0]);
    const l = shoot(w, t);
    expect(l.length).toBe(1 + CB_N);
    const [root, ...bl] = l;
    expect(root.gen).toBe(0);
    for (const b of bl) {
      expect(b.gen).toBe(1);
      expect(b.dmg / root.dmg).toBeCloseTo(num('bombard.cluster.1', 'damage'));
      expect(b.r / root.r).toBeCloseTo(num('bombard.cluster.1', 'radius'));
      expect(Math.hypot(b.x - root.x, b.y - root.y)).toBeGreaterThan(0.4);
    }
    const ds = bl.map((b) => lane(w, b.x, b.y) - lane(w, root.x, root.y)).sort((a, b) => a - b);
    const want = [...TIERS_OFF].sort((a, b) => a - b);
    for (let i = 0; i < CB_N; i++) expect(ds[i]).toBeCloseTo(want[i % want.length], 0);
    expect(w.r.calls['ability_bombard.cluster.1']).toBe(1);
  });

  test('Cluster Bomb: the bomblets reach enemies the shell itself does not', () => {
    const w = world();
    foe(w, 6, { hp: 2e15 });
    const ahead = foe(w, 7.6);
    const t = bombard(w, [0], { mode: 'strong' });
    shoot(w, t);
    expect(ahead.hp).toBeLessThan(1e15);
    const w2 = world();
    foe(w2, 6, { hp: 2e15 });
    const ahead2 = foe(w2, 7.6);
    const t2 = bombard(w2, [null], { mode: 'strong' }); // same age, no tier
    shoot(w2, t2);
    expect(ahead2.hp).toBe(1e15);
  });

  test('Skip Shot: one hop toward the entrance at 70%; the cluster bursts on the last landing only', () => {
    const w = world();
    foe(w, 6);
    const t = bombard(w, [0, 0]);
    const l = shoot(w, t);
    const roots = l.filter((x) => x.gen === 0);
    expect(roots.length).toBe(1 + SK_HOPS);
    expect(roots[1].dmg / roots[0].dmg).toBeCloseTo(num('bombard.cluster.2', 'damage'));
    expect(lane(w, roots[0].x, roots[0].y) - lane(w, roots[1].x, roots[1].y)).toBeCloseTo(num('bombard.cluster.2', 'hop_length'), 1);
    const bl = l.filter((x) => x.gen === 1);
    expect(bl.length).toBe(CB_N);
    for (const b of bl) expect(b.at).toBeGreaterThan(roots[roots.length - 1].at);
    expect(w.r.calls['ability_bombard.cluster.2']).toBe(SK_HOPS);
  });

  test('Aftershock: the same point erupts again 0.6 s later at 60%, hitting what walked in since', () => {
    const w = world();
    foe(w, 6);
    const t = bombard(w, [0, 0, 0]);
    const l0 = shoot(w, t, 0.5);
    const first = l0[0];
    expect(w.r.calls['ability_bombard.cluster.3']).toBe(1);
    const late = foe(w, lane(w, first.x, first.y));
    run(w, 2);
    const after = w.log.filter((x) => roleOf(x.tag) === 3);
    expect(after.length).toBe(1);
    expect(after[0].x).toBeCloseTo(first.x); expect(after[0].y).toBeCloseTo(first.y);
    expect(after[0].dmg / first.dmg).toBeCloseTo(num('bombard.cluster.3', 'damage'));
    expect(after[0].at - first.at).toBeCloseTo(num('bombard.cluster.3', 'delay'), 1);
    expect(late.hp).toBeLessThan(1e15);
  });

  test('Chain Cluster: each bomblet throws 2 minis (25%, 40% radius), one level only; <= 12 sub-blasts', () => {
    const w = world();
    foe(w, 6);
    const t = bombard(w, [0, 0, 0, 0]);
    const l = shoot(w, t);
    const root = l[0];
    const minis = l.filter((x) => x.gen === 2);
    expect(minis.length).toBe(Math.min(CB_N * CC_N, SUB_CAP - SK_HOPS - 1 - CB_N));
    for (const m of minis) {
      expect(m.dmg / root.dmg).toBeCloseTo(num('bombard.cluster.4', 'damage'));
      expect(m.r / root.r).toBeCloseTo(num('bombard.cluster.4', 'radius'));
    }
    // the shell's own two landings + at most 12 sub-blasts
    expect(l.length - 1 - SK_HOPS).toBeLessThanOrEqual(SUB_CAP);
    expect(l.length).toBe(CHAIN_LANDINGS);
  });

  test('Carpet: every 4th shot lands as full blasts walking along the lane; pips; <= 12 sub-blasts', () => {
    const w = world();
    foe(w, 6);
    const t = bombard(w, [0, 0, 0, 0, 0]);
    expect(t.age).toBe(5);
    for (let i = 0; i < CP_EVERY - 1; i++) shoot(w, t);
    expect(w.r.calls['ability_bombard.cluster.5'] ?? 0).toBe(0);
    expect(t.pipsMax).toBe(CP_EVERY);
    expect(t.pips).toBe(CP_EVERY - 1);
    const l = shoot(w, t);
    expect(w.r.calls['ability_bombard.cluster.5']).toBe(1);
    const root = l[0];
    const carpet = l.filter((x) => roleOf(x.tag) === 4);
    expect(carpet.length).toBe(num('bombard.cluster.5', 'blasts') - 1);
    const d0 = lane(w, root.x, root.y);
    // the blasts walk along the lane from the impact: toward the exit for a positive `step`, up the lane into the swarm for a negative one
    const dir = Math.sign(num('bombard.cluster.5', 'step'));
    for (const c of carpet) { expect(c.dmg).toBeCloseTo(root.dmg); expect((lane(w, c.x, c.y) - d0) * dir).toBeGreaterThan(0); }
    expect(l.length - 1).toBeLessThanOrEqual(SUB_CAP);
    expect(l.filter((x) => x.gen === 2 && roleOf(x.tag) === 2).length).toBe(0); // no second split
    expect(t.pips).toBe(0);
  });
});

// ------------------------------------------------------------------------------------------------ Heavy
describe('Heavy path (real game)', () => {
  test('Heavy Payload: rate x0.4, damage x3, radius x1.5, falloff 16 on its shells', () => {
    const w = world();
    const a = bombard(w, [null], { at: [3, 4] });
    const b = bombard(w, [1], { at: [3, 3] });
    expect(b.s.rate / a.s.rate).toBeCloseTo(num('bombard.heavy.1', 'rate_mul'));
    expect(b.s.dmg / a.s.dmg).toBeCloseTo(num('bombard.heavy.1', 'damage_mul'));
    expect(b.s.radius / a.s.radius).toBeCloseTo(num('bombard.heavy.1', 'radius_mul'));
    expect(b.s.falloff).toBe(num('bombard.heavy.1', 'falloff_from'));
    foe(w, 17);
    const l = shoot(w, b);
    expect(l[0].falloff).toBe(num('bombard.heavy.1', 'falloff_from'));
    expect(w.r.calls['ability_bombard.heavy.1']).toBe(1);
    expect(w.r.calls.shake).toBeGreaterThan(0);
  });

  test('Shockwave: shoves back up the lane, less at the edge; large and bosses less', () => {
    const w = world();
    const c = foe(w, 6);
    const t = bombard(w, [1, 1]);
    shoot(w, t, 0.6);
    const moved = 6 - c.d;
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThanOrEqual(num('bombard.heavy.2', 'push') + 1e-9);
    const w2 = world();
    const boss = foe(w2, 6, { type: 'boss' });
    const t2 = bombard(w2, [1, 1]);
    shoot(w2, t2, 0.6);
    expect(6 - boss.d).toBeGreaterThan(0);
    expect(6 - boss.d).toBeLessThanOrEqual(num('bombard.heavy.2', 'push_boss') + 1e-9);
  });

  test('Shockwave: lifetime Shoved budget holds; nothing moves at the live cap, damage still lands', () => {
    const w = world();
    const e = foe(w, 6);
    const t = bombard(w, [1, 1]);
    for (let i = 0; i < 20; i++) shoot(w, t, 0.5);
    expect(e.pushed).toBeLessThanOrEqual(pushBudget(e) + 1e-9);
    expect(e.pushed).toBeGreaterThan(1.5);
    const w2 = world();
    const t2 = bombard(w2, [1, 1]);
    const f = foe(w2, 6);
    for (let i = 1; i < HARD_CAP; i++) foe(w2, 30 + (i % 50) * 0.1);
    run(w2, 1 / 60);
    shoot(w2, t2, 0.6);
    expect(f.d).toBe(6);
    expect(f.pushed).toBe(0);
    expect(f.hp).toBeLessThan(1e15);
  });

  test('Sunder: everything hit is Cracked 60% for 4 s; a stronger crack is not lowered', () => {
    const w = world();
    const e = foe(w, 6, { armor: 10 });
    const s = foe(w, 6.2, { armor: 10 });
    const t = bombard(w, [1, 1, 1]);
    (s as SimEnemy).cracked = CRACKED_CAP; s.crackedUntil = 1e9;
    shoot(w, t, 0.6);
    expect(e.cracked).toBeCloseTo(num('bombard.heavy.3', 'cracked'));
    expect(e.crackedUntil - w.g.time).toBeGreaterThan(num('bombard.heavy.3', 'duration') - 1);
    expect(s.cracked).toBe(CRACKED_CAP);
  });

  test('Direct Hit: the shell homes onto its moving target; it takes x3 through armour, neighbours normal', () => {
    const mk = (picks: Pick[]) => {
      const w = world();
      const a = foe(w, 6, { type: 'brute', armor: 1e3, speed: 1.2 });
      const b = foe(w, 5.0, { type: 'brute', armor: 1e3 });
      const t = bombard(w, picks, { mode: 'strong' });
      a.hp = a.maxHp = 2e15;
      const l = shoot(w, t, 0.6);
      return { w, a, b, l, t };
    };
    const base = mk([1, 1, 1]);
    const dh = mk([1, 1, 1, 1]);
    const dmgScale = dh.t.s.dmg / base.t.s.dmg; // one more age step on the Direct Hit tower
    const takenA = (x: { a: SimEnemy }) => 2e15 - x.a.hp;
    expect(dh.l[0].x).toBeCloseTo(dh.a.x, 1); // landed on the target where it walked to
    expect(takenA(dh)).toBeGreaterThan(takenA(base) * dmgScale * (DH_MUL - 0.5));
    expect(takenA(dh)).toBeGreaterThan(dh.l[0].dmg * (DH_MUL - 0.1));
    expect(dh.w.r.calls['ability_bombard.heavy.4']).toBe(1);
  });

  test('The Big One: every 5th shell x6 damage, radius x2, falloff 32, double shove', () => {
    const w = world();
    const e = foe(w, 6);
    const t = bombard(w, [1, 1, 1, 1, 1]);
    const ls: Land[] = [];
    for (let i = 0; i < BO_EVERY; i++) {
      e.pushed = 0; e.pushAt = -99; e.d = 6;
      ls.push(shoot(w, t, 0.6)[0]);
    }
    expect(ls[BO_EVERY - 1].dmg / ls[0].dmg).toBeCloseTo(num('bombard.heavy.5', 'damage_mul'));
    expect(ls[BO_EVERY - 1].r / ls[0].r).toBeCloseTo(num('bombard.heavy.5', 'radius_mul'));
    expect(ls[BO_EVERY - 1].falloff).toBe(num('bombard.heavy.5', 'falloff_from'));
    expect(ls[0].falloff).toBe(num('bombard.heavy.1', 'falloff_from'));
    expect(6 - e.d).toBeGreaterThan(num('bombard.heavy.2', 'push') * 1.2);
    expect(w.r.calls['ability_bombard.heavy.5']).toBe(1);
    expect(t.pipsMax).toBe(BO_EVERY);
  });
});

// ------------------------------------------------------------------------------------------------ Siege
describe('Siege path (real game)', () => {
  test('Artillery: range x2, radius x1.15, dead zone 1.2 tiles, 0.8 s flight', () => {
    const w = world();
    const a = bombard(w, [null], { at: [3, 4] });
    const b = bombard(w, [2], { at: [2, 4] });
    expect(b.s.range / a.s.range).toBeCloseTo(num('bombard.siege.1', 'range_mul'));
    expect(b.s.radius / a.s.radius).toBeCloseTo(num('bombard.siege.1', 'radius_mul'));
    expect(b.s.minRange).toBe(num('bombard.siege.1', 'min_range'));
    // an enemy on the lane point nearest b: targetable only outside the dead zone
    const close = foe(w, lane(w, b.x, b.y));
    const inside = Math.hypot(close.x - b.x, close.y - b.y) < num('bombard.siege.1', 'min_range');
    expect(fireNow(w, b)).toBe(!inside);
    if (!inside) run(w, 2);
    foe(w, 6);
    expect(fireNow(w, b)).toBe(true);
    const s = w.g.shells[w.g.shells.length - 1] as SimShell;
    expect(s.dur).toBeCloseTo(num('bombard.siege.1', 'flight'));
  });

  test('Artillery spreads its aim: no second shell at an enemy one is already flying to; else 0.5 x radius behind', () => {
    const w = world();
    const front = foe(w, 7.5);
    const second = foe(w, 6.5);
    const t = bombard(w, [2]);
    expect(fireNow(w, t)).toBe(true);
    expect(fireNow(w, t)).toBe(true);
    const [s1, s2] = w.g.shells as SimShell[];
    expect(lane(w, s1.x1, s1.y1)).toBeCloseTo(front.d, 1);
    expect(lane(w, s2.x1, s2.y1)).toBeCloseTo(second.d, 1);
    // a third shot while both are covered: the front enemy, half a blast radius further back
    expect(fireNow(w, t)).toBe(true);
    const s3 = w.g.shells[2] as SimShell;
    expect(front.d - lane(w, s3.x1, s3.y1)).toBeCloseTo(0.5 * t.s.radius, 1);
    // once the shells have landed the front enemy is a normal target again
    run(w, num('bombard.siege.1', 'flight') + 0.1);
    expect(fireNow(w, t)).toBe(true);
    const s4 = w.g.shells[w.g.shells.length - 1] as SimShell;
    expect(lane(w, s4.x1, s4.y1)).toBeCloseTo(front.d, 1);
  });

  test('without Artillery the aim does not spread: two quick shells land on the front enemy', () => {
    const w = world();
    const front = foe(w, 7.0);
    foe(w, 6.0);
    const t = bombard(w, [1]);
    fireNow(w, t); fireNow(w, t);
    for (const s of w.g.shells as SimShell[]) expect(lane(w, s.x1, s.y1)).toBeCloseTo(front.d, 1);
  });

  test('Incendiary: Burning at 30% of the blast; poisoned enemies take their poison x1.5 at once, poison stays', () => {
    const w = world();
    const e = foe(w, 6);
    const p = foe(w, 6.05);
    const t = bombard(w, [2, 2]);
    const ctx = ctxOf(w.g);
    poison(p, t.s.dmg, 60, null, ctx);
    const l = shoot(w, t, 0.9);
    expect(isBurning(e, w.g.time)).toBe(true);
    expect(e.burn).toBeCloseTo(l[0].dmg * num('bombard.siege.2', 'burn_share'));
    expect(p.poison).toBe(t.s.dmg);
    // the poisoned one took far more than the blast (about 50 s of poison x1.5 at once)
    expect((1e15 - p.hp) - (1e15 - e.hp)).toBeGreaterThan(t.s.dmg * 30 * num('bombard.siege.2', 'poison_burst_mul'));
    expect(w.r.calls['ability_bombard.siege.2']).toBe(1);
  });

  test('Twin Salvo: two shells at two enemies >= 1.2 apart at 75%; a lone target gets both', () => {
    const w = world();
    foe(w, 6); foe(w, 6.3); foe(w, 8);
    const t = bombard(w, [2, 2, 2]);
    fireNow(w, t);
    const [s1, s2] = w.g.shells as SimShell[];
    expect(w.g.shells.length).toBe(TS_N);
    expect(Math.hypot(s1.x1 - s2.x1, s1.y1 - s2.y1)).toBeGreaterThanOrEqual(num('bombard.siege.3', 'min_apart'));
    expect(s1.dmg / t.s.dmg).toBeCloseTo(num('bombard.siege.3', 'damage'));
    const w2 = world();
    foe(w2, 6);
    const t2 = bombard(w2, [2, 2, 2]);
    fireNow(w2, t2);
    expect(w2.g.shells.length).toBe(TS_N);
    expect(w2.g.shells[0].x1).toBeCloseTo(w2.g.shells[1].x1);
  });

  test('Flare: every 3rd shell exposes everything within 1.5x its radius by +25% for 4 s, never above a stronger one', () => {
    const w = world();
    const e = foe(w, 6);
    const t = bombard(w, [2, 2, 2, 2]);
    // Twin Salvo fires TS_N shells a shot; the flare is shell number FL_EVERY
    const before = Math.ceil(FL_EVERY / TS_N) - 1;
    for (let i = 0; i < before; i++) shoot(w, t, 0.9);
    expect(e.exposedUntil).toBe(0);
    shoot(w, t, 0.9);
    expect(e.exposed).toBeCloseTo(num('bombard.siege.4', 'exposed'));
    expect(e.exposedUntil - w.g.time).toBeGreaterThan(num('bombard.siege.4', 'duration') - 1);
    expect(w.r.calls['ability_bombard.siege.4']).toBe(1);
    const w2 = world();
    const s = foe(w2, 6);
    const t2 = bombard(w2, [2, 2, 2, 2]);
    for (let i = 0; i < before; i++) shoot(w2, t2, 0.9);
    s.exposed = EXPOSED_CAP; s.exposedUntil = 1e9;
    shoot(w2, t2, 0.9);
    expect(w2.r.calls['ability_bombard.siege.4']).toBe(1);
    expect(s.exposed).toBe(EXPOSED_CAP);
  });

  test('Skyfall: every 4th shell lands on the densest lane tile anywhere, x4, radius x2, falloff 16, marker', () => {
    const w = world();
    foe(w, 6);
    const knot: SimEnemy[] = [];
    for (let i = 0; i < 10; i++) knot.push(foe(w, 34.6 + i * 0.03));
    const t = bombard(w, [2, 2, 2, 2, 2]);
    expect(Math.hypot(knot[0].x - t.x, knot[0].y - t.y)).toBeGreaterThan(t.s.range);
    const before = Math.ceil(SF_EVERY / TS_N) - 1;
    for (let i = 0; i < before; i++) shoot(w, t, 2);
    expect(knot.every((e) => e.hp === 1e15)).toBe(true);
    fireNow(w, t); // contains shell number SF_EVERY: it goes up
    const sky = (w.g.shells as SimShell[]).find((s) => s.dur === num('bombard.siege.5', 'delay'))!;
    expect(sky).toBeDefined();
    expect(sky.dmg / t.s.dmg).toBeCloseTo(num('bombard.siege.5', 'damage_mul'));
    run(w, 1.0);
    expect(w.g.zones.filter((z) => z.kind === 'strike').length).toBe(1);
    run(w, 1.0);
    expect(w.g.zones.filter((z) => z.kind === 'strike').length).toBe(0);
    const land = w.log.find((x) => x.sh === sky && x.dmg === sky.dmg)!;
    expect(land).toBeDefined();
    expect(land.falloff).toBe(num('bombard.siege.5', 'falloff_from'));
    expect(knot.every((e) => e.hp < 1e15)).toBe(true);
    expect(w.r.calls['ability_bombard.siege.5']).toBe(1);
  });
});

// ------------------------------------------------------------------------------------------------ cards
describe('pick sheet numbers match what the tier does', () => {
  const numsOf = (s: string) => (s.replace(/,/g, '').match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  /** Tower with `before` picks, ready for its next age step; returns the card for path p, then takes it. */
  function card(before: Pick[], p: PathIx) {
    const w = world();
    const t = bombard(w, before);
    w.g.upgrade(t, 0, 5 - t.ageUps);
    const c = w.g.pickOffer(t, true).find((k) => k.path === p)!;
    expect(c.tierId).toBeTruthy();
    expect(w.g.advance(t, p)).toBe(true);
    t.cd = 1e9;
    return { w, t, c, n: numsOf(c.numbers) };
  }
  const close = (a: number, b: number) => expect(Math.abs(a - b) / Math.max(1, Math.abs(b))).toBeLessThan(0.02);

  test('Heavy Payload: rate, damage and blast after = the card', () => {
    const { t, n } = card([], 1);
    close(t.s.rate, n[1]); close(t.s.dmg, n[3]); close(t.s.radius, n[5]);
  });
  test('Artillery: range after = the card', () => {
    const { t, n } = card([], 2);
    close(t.s.range, n[1]);
  });
  test('Skip Shot: second blast = the card', () => {
    const { w, t, n } = card([0], 0);
    foe(w, 6);
    const l = shoot(w, t);
    close(l.filter((x) => x.gen === 0)[1].dmg, n[0]);
  });
  test('Aftershock: delayed blast = the card', () => {
    const { w, t, n } = card([0, 0], 0);
    foe(w, 6);
    close(shoot(w, t).find((x) => roleOf(x.tag) === 3)!.dmg, n[0]);
  });
  test('Twin Salvo and Incendiary: shell damage and burn = the card', () => {
    const a = card([2, 2], 2);
    foe(a.w, 6);
    close(shoot(a.w, a.t)[0].dmg, a.n[2]);
    const b = card([2], 2);
    const e = foe(b.w, 6);
    shoot(b.w, b.t, 1);
    close(e.burn, b.n[0]);
  });
  test('Direct Hit, The Big One and Skyfall: numbers = the card', () => {
    const dh = card([1, 1, 1], 1);
    expect(dh.n[1] / dh.n[0]).toBeCloseTo(DH_MUL);
    close(dh.t.s.dmg, dh.n[0]);
    const big = card([1, 1, 1, 1], 1);
    foe(big.w, 6);
    let l: Land[] = [];
    for (let i = 0; i < BO_EVERY; i++) l = shoot(big.w, big.t, 0.6);
    close(l[0].dmg, big.n[1]); close(l[0].r, big.n[2]);
    const sky = card([2, 2, 2, 2], 2);
    foe(sky.w, 6);
    for (let i = 0; i < Math.ceil(SF_EVERY / TS_N); i++) fireNow(sky.w, sky.t);
    const s = (sky.w.g.shells as SimShell[]).find((x) => x.dur === num('bombard.siege.5', 'delay'))!;
    close(s.dmg, sky.n[1]);
  });
  test('Chain Cluster: blasts per shell before -> after = the card', () => {
    const { w, t, n } = card([0, 0, 0], 0);
    const w0 = world();
    foe(w0, 6);
    const t0 = bombard(w0, [0, 0, 0]);
    expect(shoot(w0, t0).length).toBe(n[0]);
    expect(SIX_LANDINGS).toBe(n[0]);
    foe(w, 6);
    expect(shoot(w, t).length).toBe(n[1]);
  });
});

// ------------------------------------------------------------------------------------------------ real waves
describe('in real waves', () => {
  interface Battle { w: W; t: SimTower; share: number; dealt: number; abilities: Record<string, number> }
  /** One Bombard with `picks` (Future) alone on the board, real waves from `wave` for `seconds`. */
  function battle(picks: Pick[], seconds = 40, wave = 60): Battle {
    const w = world();
    const t = bombard(w, picks, { hold: false });
    // a Shooter as the reference for the damage share
    const s = w.g.build('shooter', 3, 7)!;
    advanceTo(w.g, s, 5, () => null);
    inner(w.g).gold = 0;
    inner(w.g).wave = wave;
    w.g.start();
    for (let i = 0; i < seconds * 60; i++) {
      if (w.g.canCall && w.g.enemies.length < 200) w.g.callWave();
      w.g.step(1 / 60);
    }
    const ab: Record<string, number> = {};
    for (const k of Object.keys(w.r.calls)) if (k.startsWith('ability_')) ab[k.slice(8)] = w.r.calls[k];
    return { w, t, share: t.dealt / Math.max(1, w.g.stats.dealt), dealt: t.dealt, abilities: ab };
  }
  const pure = (p: PathIx): Pick[] => [p, p, p, p, p];

  test('each pure path reaches its showpiece in play and beats the same tower with no tiers', () => {
    const none = battle([null, null, null, null, null]);
    const want: Record<number, string> = { 0: 'bombard.cluster.5', 1: 'bombard.heavy.5', 2: 'bombard.siege.5' };
    for (const p of [0, 1, 2] as PathIx[]) {
      const b = battle(pure(p));
      expect(b.t.paths[p]).toBe(5);
      expect(b.abilities[want[p]]).toBeGreaterThan(0);
      expect(b.dealt).toBeGreaterThan(none.dealt);
      for (const e of b.w.g.enemies as SimEnemy[]) {
        expect(e.pushed).toBeLessThanOrEqual(pushBudget(e) + 1e-9);
        expect(e.exposed).toBeLessThanOrEqual(EXPOSED_CAP);
      }
    }
  }, 60000);

  test('dream builds: Carpet Bomber (Cluster 3 + Heavy 2), Earthquake (Heavy 5), Orbital (Siege 5)', () => {
    const carpet = battle([0, 1, 0, 1, 0]);
    expect(carpet.t.paths).toEqual([3, 2, 0]);
    for (const k of ['bombard.cluster.1', 'bombard.cluster.2', 'bombard.cluster.3', 'bombard.heavy.1', 'bombard.heavy.2']) expect(carpet.abilities[k]).toBeGreaterThan(0);
    const quake = battle(pure(1));
    expect(quake.abilities['bombard.heavy.5']).toBeGreaterThan(0);
    expect((quake.w.g.enemies as SimEnemy[]).some((e) => e.pushed > 0 || e.cracked > 0)).toBe(true);
    const orbital = battle(pure(2));
    expect(orbital.abilities['bombard.siege.4']).toBeGreaterThan(0);
    expect(orbital.abilities['bombard.siege.5']).toBeGreaterThan(0);
    const plain = world();
    const p0 = bombard(plain, [null, null, null, null, null]);
    expect(orbital.t.s.range / p0.s.range).toBeCloseTo(num('bombard.siege.1', 'range_mul'));
  }, 60000);

  test('mixed build 2-2-1 (Heavy shells skipping, shoving, cracking, from far away)', () => {
    const m = battle([1, 0, 2, 1, 0]);
    expect(m.t.paths).toEqual([2, 2, 1]);
    for (const k of ['bombard.cluster.1', 'bombard.cluster.2', 'bombard.heavy.1', 'bombard.heavy.2']) expect(m.abilities[k]).toBeGreaterThan(0);
    expect(m.dealt).toBeGreaterThan(0);
  }, 30000);
});

// ------------------------------------------------------------------------------------------------ limits
describe('limits under real crowds', () => {
  function crowd(w: W, n: number, from: number, to: number): SimEnemy[] {
    const out: SimEnemy[] = [];
    for (let i = 0; i < n; i++) out.push(foe(w, from + ((to - from) * i) / n));
    return out;
  }
  /** Counts, per shot (beginShot), the hits of `t` that count against the cap (not F_AREA / F_DOT), and the
   *  core's own area hits. */
  function countHits(w: W, t: SimTower) {
    const g = w.g as unknown as { hurt(e: SimEnemy, d: number, s: SimTower | null, f: number): number; beginShot(): number };
    const hurt = g.hurt.bind(w.g), begin = g.beginShot.bind(w.g);
    const c = { cur: 0, max: 0, area: 0 };
    g.beginShot = () => { c.cur = 0; return begin(); };
    g.hurt = (e, d, s, f) => {
      if (s === t && e.alive && d > 0) {
        if (f & F_AREA) c.area++;
        else if (!(f & F_DOT)) { c.cur++; if (c.cur > c.max) c.max = c.cur; }
      }
      return hurt(e, d, s, f);
    };
    return c;
  }

  test('the family\'s own extra hits (poison bursts, Direct Hit, merged bomblets) stop at 48 per landing', () => {
    const w = world();
    const es = crowd(w, 120, 5.8, 6.2);
    const t = bombard(w, [2, 1, 2]);
    const ctx = ctxOf(w.g);
    for (const e of es) poison(e, 10, 30, null, ctx);
    const c = countHits(w, t);
    shoot(w, t, 3);
    expect(c.area).toBeGreaterThan(48);          // the core blasts are exempt (crowd falloff limits them)
    expect(c.max).toBeGreaterThan(40);           // the poison bursts on top fill the cap ...
    expect(c.max).toBeLessThanOrEqual(HIT_CAP);  // ... and stop there
    expect(w.r.calls['ability_bombard.siege.2']).toBeGreaterThan(0);
  });

  test('sub-blasts per shell <= 12 and live shells <= 400 with many Chain Cluster towers in a crowd', () => {
    const w = world();
    crowd(w, 300, 3, 9.5);
    const spots: [number, number][] = [[3, 4], [2, 4], [4, 4], [5, 4], [6, 4], [3, 3], [4, 3], [5, 3], [6, 3], [2, 3]];
    for (const at of spots) bombard(w, [0, 0, 0, 0, 1], { at, hold: false });
    let most = 0;
    for (let i = 0; i < 600; i++) { w.g.step(1 / 60); if (w.g.shells.length > most) most = w.g.shells.length; }
    expect(most).toBeGreaterThan(20);
    expect(most).toBeLessThanOrEqual(400);
    // per fired shell: count landings by root (bomblets carry no back-reference: check per-shot totals instead)
    const perRoot = w.log.filter((l) => l.gen === 0 && roleOf(l.tag) === 0).length;
    const subs = w.log.length - perRoot;
    expect(subs / Math.max(1, perRoot / (1 + SK_HOPS))).toBeLessThanOrEqual(SUB_CAP); // each shell lands 1 + hops times
  }, 30000);

  test('Earthquake in a dense crowd: push budgets hold; at the live cap nothing is shoved at all', () => {
    const w = world();
    const es = crowd(w, 80, 4.5, 9);
    const t = bombard(w, [1, 1, 1, 1, 1], { hold: false });
    run(w, 30);
    expect(t.dealt).toBeGreaterThan(0);
    expect(es.some((e) => e.pushed > 0)).toBe(true);
    for (const e of es) expect(e.pushed).toBeLessThanOrEqual(pushBudget(e) + 1e-9);
    const w2 = world();
    const near = crowd(w2, 40, 5, 8);
    for (let i = near.length; i < HARD_CAP; i++) foe(w2, 30 + (i % 80) * 0.1);
    const t2 = bombard(w2, [1, 1, 1, 1, 1], { hold: false });
    run(w2, 15);
    expect(t2.dealt).toBeGreaterThan(0);
    for (const e of near) { expect(e.pushed).toBe(0); }
    expect(near.some((e) => e.cracked > 0)).toBe(true); // damage statuses keep working
  }, 30000);

  test('a tier stops when it is no longer owned: changing the last pick from Cluster to Heavy', () => {
    const w = world();
    foe(w, 6);
    const t = bombard(w, [1, 0]);
    expect(shoot(w, t).length).toBe(1 + CB_N);
    expect(w.g.changePick(t, 1)).toBe(true);
    t.cd = 1e9;
    expect(t.paths).toEqual([0, 2, 0]);
    expect(shoot(w, t).length).toBe(1);
  });
});

