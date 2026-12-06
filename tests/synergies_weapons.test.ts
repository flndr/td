// The weapon pairs' combination nodes of src/abilities/synergies.weapons.ts (ranks 2 and 3 of seven pairs and Mad
// Minute), on real machines built through the API. As in tests/synergies.test.ts: nodes are named by id, every
// number is read from the data, and a node whose rule text was rewritten since its effect was built is skipped
// (the coverage test of that file lists it).
import { describe, expect, test } from 'bun:test';
import { Game } from '../src/game';
import { CLOCK_MASTERY } from '../src/data/ages';
import { FREEZE_IMMUNE, FREEZE_TIME } from '../src/config';
import { SYNERGIES } from '../src/mastery/data/synergies';
import { TREE, canBuy, levelCap } from '../src/mastery/model';
import { spineId as S, tierNodeId as T, type Grade, type NodeId } from '../src/mastery/contract';
import { synergyCoverage } from '../src/abilities/synergies';
import { WEAPON_SPECS } from '../src/abilities/synergies.weapons';
import { SYN_ARC_FAR, SYN_LANCE_BEND, type SimEnemy, type SimTower, type SimZone } from '../src/abilities/api';
import { lanceSweeping } from '../src/abilities/marksman';
import { TIERS } from '../src/data/abilities';
import { EF_CARRIER } from '../src/data/marks';
import type { GameOptions, Machine, TowerId } from '../src/types';
import { spots } from '../scripts/bots';
import { dAt, recorder, run } from './helpers';

const DT = 1 / 60;
const PT = { x: 0, y: 0, hx: 0, hy: 1 };
const COVER = synergyCoverage();
const live = (id: string): boolean => COVER.built.includes(id) && !COVER.changed.includes(id);
const num = (id: string): Readonly<Record<string, number>> => SYNERGIES.find((d) => d.id === id)!.numbers;
const tnum = (id: keyof typeof TIERS): Record<string, number> => TIERS[id].numbers as unknown as Record<string, number>;
/** A behaviour test of one node: skipped while its effect does not fit the data. */
const node = (id: string, name: string, fn: () => void): void => { test.skipIf(!live(id))(`${id} ${name}`, fn); };

type Poke = { gold: number; lives: number; wave: number; worldAge: number; time: number };
const poke = (g: Game) => g as unknown as Poke;
/** A rich game on the rework's clock in tree age 0..2. */
function world(age = 0, opts: GameOptions = {}): Game {
  const g = new Game({ seed: 11, clock: CLOCK_MASTERY, ...opts });
  poke(g).gold = 1e12; poke(g).lives = 1e9;
  if (age > 0) { poke(g).worldAge = 3 + age; poke(g).wave = [0, 60, 120][age]; }
  return g;
}
const syn = (a: TowerId, b: TowerId, rank: number): NodeId => `syn:${a}+${b}:${rank}` as NodeId;
/** Both spines up to the column of the pair's rank, then its ranks 1..rank. */
function pairNodes(a: TowerId, b: TowerId, rank: number): NodeId[] {
  const ids = [1, 2, 3].slice(0, rank).map((r) => syn(a, b, r));
  let top = 0;
  for (const id of ids) top = Math.max(top, TREE.nodes[id].column);
  const out: NodeId[] = [];
  for (const f of [a, b]) for (let c = 0; c <= top; c++) out.push(S(f, c as Grade));
  return [...out, ...ids];
}
const ageOf = (nodes: readonly NodeId[]): number => Math.max(0, ...nodes.map((id) => TREE.nodes[id].age));
/** A machine at the level cap of the age with these nodes, on the k-th best tile. */
function build(g: Game, nodes: readonly NodeId[], k = 0): Machine {
  const sp = spots(g, 2.5)[k];
  const m = g.buildMachine(sp.c, sp.r)!;
  expect(m).not.toBe(null);
  g.buyLevel(m, levelCap(g.masteryAge) - m.level);
  for (const id of nodes) if (!g.buyNode(m, id)) throw new Error(`${id} refused: ${canBuy(m, id).reasons.map((r) => r.kind).join(', ')}`);
  return m;
}
const mod = (g: Game, m: Machine, f: TowerId) => g.moduleOf(m, f) as SimTower;
/** A game in the age the pair's rank needs with one machine that owns ranks 1..rank (and `extra` nodes). */
function pair(a: TowerId, b: TowerId, rank: number, extra: readonly NodeId[] = [], opts: GameOptions = {}): { g: Game; m: Machine; A: SimTower; B: SimTower; id: NodeId } {
  const nodes = [...pairNodes(a, b, rank), ...extra];
  const g = world(Math.max(ageOf(nodes), 2), opts); // (the last tree age: every tier is on offer)
  const m = build(g, nodes);
  return { g, m, A: mod(g, m, a), B: mod(g, m, b), id: syn(a, b, rank) };
}
/** A stationary enemy without armour at lane distance d (default: nearest the machine), with this much health. */
function foe(g: Game, m: { x: number; y: number }, hp = 1e12, type: Parameters<Game['spawnAt']>[0] = 'brute', dd = 0, off = 0): SimEnemy {
  const e = g.spawnAt(type, dAt(g, m.x, m.y) + dd, off, 1) as SimEnemy;
  e.speed = 0; e.armor = 0; e.shield = 0; e.maxShield = 0;
  e.hp = e.maxHp = e.maxHp0 = hp;
  return e;
}
/** A lane offset (for foe) whose point is between r0 and r1 tiles away from the machine in a straight line. */
function away(g: Game, m: { x: number; y: number }, r0: number, r1 = Infinity): number {
  const d0 = dAt(g, m.x, m.y);
  for (let dd = 0.25; dd < g.path.len; dd += 0.05) {
    for (const s of [1, -1]) {
      const d = d0 + s * dd;
      if (d < 0.5 || d > g.path.len - 0.5) continue;
      const p = g.path.at(d, 0, PT), r = Math.hypot(p.x - m.x, p.y - m.y);
      if (r >= r0 && r <= r1) return s * dd;
    }
  }
  throw new Error('no lane point at that distance');
}
/** A lane offset from the machine's lane point (for foe(g, mc, ...)) whose point is between `r0` and `reach` from
 *  enemy a and at least `clear` off the line from m through a; lane distance below maxD, apart from `not`. */
function beside(g: Game, mc: { x: number; y: number }, m: { x: number; y: number }, a: SimEnemy, reach: number, clear: number, r0 = 0, maxD = Infinity, not: readonly SimEnemy[] = []): number {
  const d0 = dAt(g, mc.x, mc.y), l = Math.hypot(a.x - m.x, a.y - m.y), ux = (a.x - m.x) / l, uy = (a.y - m.y) / l;
  for (let dd = 0.1; dd < 7; dd += 0.05) {
    for (const s of [-1, 1]) {
      const d = a.d + s * dd;
      if (d < 0.5 || d > g.path.len - 0.5 || d >= maxD) continue;
      const p = g.path.at(d, 0, PT), r = Math.hypot(p.x - a.x, p.y - a.y);
      const perp = Math.abs((p.x - m.x) * uy - (p.y - m.y) * ux);
      if (r >= r0 && r <= reach && perp >= clear && not.every((o) => Math.hypot(p.x - o.x, p.y - o.y) > 0.4)) return d - d0;
    }
  }
  throw new Error('no lane point beside the line');
}
const never = (t: SimTower): void => { t.cd = 1e9; };
/** t fires once now (if it has a target) and then never again. */
function once(g: Game, t: SimTower): void { t.cd = 0; g.step(DT); t.cd = 1e9; }
const frozen = (g: Game, e: SimEnemy): boolean => g.time < e.frozenUntil;
const poisoned = (g: Game, e: SimEnemy): boolean => e.poison > 0 && g.time < e.poisonUntil;
function envenom(g: Game, e: SimEnemy, src: SimTower, dps = 10): void { e.poison = dps; e.poisonUntil = g.time + 1e6; e.poisonSrc = src; e.poisonSince = g.time; }
const zonesOf = (g: Game, src: SimTower, kind: SimZone['kind']): SimZone[] => (g.zones as SimZone[]).filter((z) => z.src === src && z.kind === kind && g.time < z.until);
const deluge = (): Record<string, number> => tnum('plague.flood.1');

// =====================================================================================================
describe('weapon synergies: the catalogue', () => {
  test('all fifteen nodes are in the data, built, and counted by the coverage of synergies.ts', () => {
    const ids = Object.keys(WEAPON_SPECS);
    expect(ids.length).toBe(15);
    for (const id of ids) {
      expect(SYNERGIES.some((d) => d.id === id)).toBe(true);
      expect(COVER.built).toContain(id);
      expect(COVER.missing).not.toContain(id);
    }
    expect(COVER.gone).toEqual([]);
    expect(COVER.off.filter(([id]) => ids.includes(id))).toEqual([]);
    const changed = COVER.changed.filter((id) => ids.includes(id));
    if (changed.length) console.log(`weapon synergies: rule text rewritten since the effect was built (tests skipped): ${changed.join(', ')}`);
  });
});

// =====================================================================================================
describe('weapon synergies: Gun + Cryo', () => {
  node(syn('shooter', 'snare', 2), 'Glass Targets: x2 on Frozen, more on Slowed; a Frozen kill loads an ice round, once per gap; not after a refund', () => {
    const { g, m, A: gun, B: cryo, id } = pair('shooter', 'snare', 2);
    const N = num(id), ICE = num(syn('shooter', 'snare', 1));
    never(gun); never(cryo);
    const a = foe(g, m);
    const shot = (): number => { gun.ab[15] = 0; const d = gun.dealt; once(g, gun); return gun.dealt - d; }; // (no ice round by the counter)
    expect(shot()).toBeCloseTo(gun.s.dmg, 6);
    g.slowE(a, 0.3, 5);
    expect(shot()).toBeCloseTo(gun.s.dmg * N.slowed_mul, 6);
    a.frozenUntil = g.time + 5; // Frozen and Slowed: the x2 only
    expect(shot()).toBeCloseTo(gun.s.dmg * N.frozen_mul, 6);
    a.frozenUntil = 0; a.slowUntil = 0;
    // a Frozen enemy dies by the gun: its next shot is an ice round whatever the counter says
    const victim = (): SimEnemy => { const v = foe(g, m, 1, 'brute', 0.3); v.frozenUntil = g.time + 5; return v; };
    let v = victim();
    expect(ICE.every).toBeGreaterThan(2);
    shot();
    expect(v.alive).toBe(false);
    expect(frozen(g, a)).toBe(false);
    shot();
    expect(frozen(g, a)).toBe(true);
    // at most one load per reload_gap
    v = victim();
    shot();
    expect(v.alive).toBe(false);
    a.alive = false;
    const b = foe(g, m);
    shot();
    expect(frozen(g, b)).toBe(false);
    run(g, N.reload_gap);
    v = victim();
    shot();
    expect(v.alive).toBe(false);
    shot();
    expect(frozen(g, b)).toBe(true);
    // refunded: plain hits on Frozen enemies, no loaded rounds
    expect(g.refundNode(m, id)).toBe(true);
    expect(shot()).toBeCloseTo(gun.s.dmg, 6);
    run(g, N.reload_gap + FREEZE_TIME + FREEZE_IMMUNE);
    v = victim();
    shot();
    expect(v.alive).toBe(false);
    shot();
    expect(frozen(g, b)).toBe(false);
  });

  node(syn('shooter', 'snare', 3), 'Creeping Frost: a hit on a Frozen enemy freezes the nearest that can be: no boss, the freeze gate, a few a second', () => {
    const { g, m, A: gun, B: cryo, id } = pair('shooter', 'snare', 3);
    const N = num(id);
    never(gun); never(cryo);
    const a = foe(g, m, 1e12, 'brute', 0.5);
    const boss = foe(g, m, 1e12, 'boss', 0.45), near = foe(g, m, 1e12, 'brute', 0.2), next = foe(g, m, 1e12, 'brute', -0.1);
    const out = foe(g, m, 1e12, 'brute', away(g, a, N.reach + 0.4) + 0.5);
    expect(Math.hypot(out.x - a.x, out.y - a.y)).toBeGreaterThan(N.reach);
    const shot = (): void => { gun.ab[15] = 0; once(g, gun); };
    // the target is not Frozen: nothing spreads
    shot();
    expect(gun.aim as SimEnemy).toBe(a);
    expect(frozen(g, near) || frozen(g, next)).toBe(false);
    // Frozen: each hit passes the freeze on to the nearest enemy that is not (the boss stands nearer and is passed over)
    a.frozenUntil = g.time + 100;
    shot();
    expect(frozen(g, near)).toBe(true);
    expect(frozen(g, next)).toBe(false);
    expect(boss.frozenUntil).toBe(0);
    run(g, 0.3);
    shot();
    expect(frozen(g, next)).toBe(true);
    expect(frozen(g, out)).toBe(false);
    expect(boss.frozenUntil).toBe(0);
    // at most max_per_s a second, however fast the gun fires
    const crowd: SimEnemy[] = [];
    for (let i = 0; i < 40; i++) crowd.push(foe(g, m, 1e12, 'mite', 0.5 - 0.02 * (i + 1), (i % 3 - 1) * 0.15));
    gun.s.rate = 120; gun.cd = 0;
    const t0 = g.time;
    run(g, 2);
    never(gun);
    const got = crowd.filter((e) => e.frozenUntil > 0).length;
    expect(got).toBeLessThanOrEqual(Math.ceil((g.time - t0) * N.max_per_s) + 2);
    expect(got).toBeGreaterThanOrEqual(Math.floor(2 * N.max_per_s) - 2);
    // refunded: the ice stays where it is
    expect(g.refundNode(m, id)).toBe(true);
    const more = foe(g, m, 1e12, 'brute', 0.45, 0.2);
    for (let i = 0; i < 5; i++) shot();
    expect(more.frozenUntil).toBe(0);
  });
});

// =====================================================================================================
describe('weapon synergies: Gun + Chem', () => {
  node(syn('shooter', 'plague', 2), 'Spill: a Poisoned enemy the gun kills leaves a small pool of the Chem outside the pool cap; rate and count limits', () => {
    const { g, m, A: gun, B: chem, id } = pair('shooter', 'plague', 2);
    const N = num(id);
    never(gun); never(chem);
    const spills = (): SimZone[] => (g.zones as SimZone[]).filter((z) => z.kind === 'pool' && z.extra === true && g.time < z.until);
    const kill = (sick: boolean, dd = 0): SimEnemy => { const e = foe(g, m, 1, 'brute', dd); if (sick) envenom(g, e, chem); once(g, gun); expect(e.alive).toBe(false); return e; };
    kill(false);
    expect(spills().length).toBe(0); // not Poisoned: no pool
    const e = kill(true);
    expect(spills().length).toBe(1);
    const z = spills()[0];
    expect(z.src).toBe(chem);
    expect(Math.hypot(z.x - e.x, z.y - e.y)).toBeLessThan(1e-9);
    expect(z.r).toBeCloseTo(chem.s.radius * N.radius, 9);
    expect(z.until - g.time).toBeCloseTo(N.life, 1);
    // it is a pool of the Chem: what stands in it takes the Chem's poison
    const stander = foe(g, e, 1e12, 'boss');
    run(g, 0.3);
    expect(poisoned(g, stander)).toBe(true);
    expect(stander.poison).toBeCloseTo(chem.s.dmg, 6);
    expect(stander.poisonSrc as SimTower).toBe(chem);
    stander.alive = false;
    // at most max_per_s a second
    kill(true, 0.4);
    expect(spills().length).toBe(1);
    // at most max_pools at a time: the oldest is replaced (kept alive here to count them)
    for (let i = 0; i < N.max_pools + 3; i++) {
      run(g, 1 / N.max_per_s);
      for (const s of spills()) s.until = g.time + 100;
      kill(true, 0.2 * i - 0.6);
    }
    expect(spills().length).toBe(N.max_pools);
    // outside the board's pools: a pool the Chem throws onto one of them is a pool of its own
    const board = (): number => (g.zones as SimZone[]).filter((s) => s.kind === 'pool' && !s.extra && g.time < s.until).length;
    expect(board()).toBe(0);
    foe(g, spills()[0], 1e12, 'boss');
    once(g, chem); run(g, 0.6);
    expect(board()).toBe(1);
    expect(spills().length).toBe(N.max_pools);
    // refunded: no more spills (the pools it left dry up)
    expect(g.refundNode(m, id)).toBe(true);
    for (const s of spills()) s.until = g.time;
    run(g, 0.1);
    for (const o of g.enemies) (o as SimEnemy).alive = false;
    run(g, 1);
    kill(true);
    expect(spills().length).toBe(0);
  });

  node(syn('shooter', 'plague', 2), 'Spill: the pool has the Chem\'s size without Deluge', () => {
    const { g, m, A: gun, B: chem } = pair('shooter', 'plague', 2, [T('plague.flood.1')]);
    const N = num(syn('shooter', 'plague', 2));
    never(gun); never(chem);
    const e = foe(g, m, 1);
    envenom(g, e, chem);
    once(g, gun);
    const z = (g.zones as SimZone[]).find((s) => s.extra === true)!;
    expect(z.r).toBeCloseTo(chem.s.radius / deluge().radius_mul * N.radius, 9);
    expect(z.base).toBeCloseTo(chem.s.dmg, 9);
  });

  node(syn('shooter', 'plague', 3), 'Feeding Frenzy: the gun fires faster per Poisoned enemy in range, a boss counts more, up to its top, inside the rate cap', () => {
    const { g, m, A: gun, B: chem, id } = pair('shooter', 'plague', 3);
    const N = num(id);
    never(gun); never(chem);
    foe(g, m); // not Poisoned
    run(g, 0.3);
    expect(gun.dynRate).toBe(1);
    const sick: SimEnemy[] = [];
    for (let i = 0; i < 4; i++) { const e = foe(g, m, 1e12, 'brute', 0.1 * i - 0.2); envenom(g, e, chem); sick.push(e); }
    envenom(g, foe(g, m, 1e12, 'brute', away(g, m, gun.s.range + 0.5)), chem); // out of the gun's range
    run(g, 0.3);
    expect(gun.dynRate).toBeCloseTo(1 + 4 * N.per_enemy, 9);
    const boss = foe(g, m, 1e12, 'boss');
    envenom(g, boss, chem);
    run(g, 0.3);
    expect(gun.dynRate).toBeCloseTo(1 + Math.min(N.max, (4 + N.boss_counts) * N.per_enemy), 9);
    for (let i = 0; i < 40; i++) envenom(g, foe(g, m, 1e12, 'mite', 0.02 * i - 0.4), chem);
    run(g, 0.3);
    expect(gun.dynRate).toBeCloseTo(1 + N.max, 9);
    // it really fires that much faster
    const shots = (secs: number): number => { const d = gun.dealt; gun.cd = 0; run(g, secs); never(gun); return (gun.dealt - d) / gun.s.dmg; };
    gun.s.multi = 0;
    const fast = shots(4);
    expect(fast).toBeGreaterThan(4 * gun.s.rate * (1 + N.max) * 0.9);
    // with a boost on the gun the product stays inside +200%
    gun.br = 1.5;
    run(g, 0.1);
    expect(gun.dynRate).toBeCloseTo(3 / 2.5, 9);
    gun.br = 0;
    // nothing Poisoned any more: back to its own rate
    for (const e of g.enemies) { (e as SimEnemy).poison = 0; (e as SimEnemy).poisonUntil = 0; }
    never(gun);
    run(g, 0.3);
    expect(gun.dynRate).toBe(1);
    for (const e of g.enemies) envenom(g, e as SimEnemy, chem);
    run(g, 0.3);
    expect(gun.dynRate).toBeGreaterThan(1);
    expect(g.refundNode(m, id)).toBe(true);
    expect(gun.dynRate).toBe(1);
    run(g, 0.5);
    expect(gun.dynRate).toBe(1);
  });

  node(syn('shooter', 'plague', 3), 'Feeding Frenzy: multiplies with Wind-Up', () => {
    const { g, m, A: gun, B: chem, id } = pair('shooter', 'plague', 3, [T('shooter.hailstorm.1'), T('shooter.hailstorm.2')]);
    const N = num(id), WU = tnum('shooter.hailstorm.2');
    never(chem);
    const boss = foe(g, m, 1e12, 'boss');
    envenom(g, boss, chem);
    run(g, 1 / WU.per_second * WU.max + 1.5); // the gun keeps firing: full spin
    const want = Math.min(N.max, N.boss_counts * N.per_enemy);
    expect(want).toBeGreaterThan(0);
    expect(gun.dynRate).toBeCloseTo((1 + WU.max) * (1 + want), 6);
    expect(g.refundNode(m, id)).toBe(true);
    expect(gun.dynRate).toBeCloseTo(1 + WU.max, 6);
  });
});

// =====================================================================================================
describe('weapon synergies: Gun + Mortar', () => {
  node(syn('shooter', 'bombard', 3), 'Mad Minute: on its timer, while enemies are out, every gun shot is a grenade (its own limit) and the Mortar fires faster', () => {
    const rec = recorder();
    const { g, m, A: gun, B: mortar, id } = pair('shooter', 'bombard', 3, [], { fx: rec.fx, sfx: rec.sfx });
    const N = num(id), BELT = num(syn('shooter', 'bombard', 1));
    const grenades = (): number => rec.calls['ability_' + syn('shooter', 'bombard', 1)] ?? 0;
    const minutes = (): number => rec.calls['ability_' + id] ?? 0;
    const fires = (t: SimTower): number => rec.events.filter((ev) => ev.t === t && ev.kind === 'fire').length;
    // no enemy on the board: the timer does not run
    run(g, N.every + 1);
    expect(minutes()).toBe(0);
    foe(g, m);
    run(g, N.every - 0.5);
    expect(minutes()).toBe(0);
    expect(mortar.dynRate).toBe(1);
    const [g0, s0] = [grenades(), fires(gun)];
    expect(g0).toBeGreaterThan(0);
    expect(g0).toBeLessThanOrEqual(Math.ceil(fires(gun) / BELT.every));
    run(g, 0.5 + DT);
    expect(minutes()).toBe(1);
    expect(mortar.dynRate).toBeCloseTo(N.rate_mul, 9);
    // the window: every shot of the gun lands a grenade, and the Mortar fires rate_mul as fast
    const [g1, s1, m1] = [grenades(), fires(gun), fires(mortar)];
    run(g, N.duration - 2 * DT);
    const shots = fires(gun) - s1;
    expect(shots).toBeGreaterThanOrEqual(Math.floor(gun.s.rate * N.duration) - 1);
    expect(grenades() - g1).toBe(shots);
    expect(fires(mortar) - m1).toBeGreaterThanOrEqual(Math.floor(mortar.s.rate * N.rate_mul * N.duration) - 1);
    expect(fires(mortar) - m1).toBeGreaterThan(Math.ceil(mortar.s.rate * N.duration));
    run(g, 4 * DT);
    // over: the Mortar's own rate, the belt counts again
    expect(mortar.dynRate).toBe(1);
    const [g2, s2] = [grenades(), fires(gun)];
    run(g, 5);
    expect(grenades() - g2).toBeLessThanOrEqual(Math.ceil((fires(gun) - s2) / BELT.every));
    expect(s0).toBeGreaterThan(0);
    // a very fast gun: the Mad Minute's own limit of grenades a second
    gun.s.rate = 120;
    run(g, N.every - N.duration - 5 + 2 * DT);
    expect(minutes()).toBe(2);
    const g3 = grenades();
    run(g, N.duration - 4 * DT);
    expect(grenades() - g3).toBeLessThanOrEqual(Math.ceil(N.max_per_s * N.duration) + 1);
    expect(grenades() - g3).toBeGreaterThanOrEqual(Math.floor(N.max_per_s * N.duration) - 2);
    expect(grenades() - g3).toBeGreaterThan(BELT.max_per_s * N.duration + 2);
    run(g, 8 * DT);
    // refunded in the middle of one: over at once
    run(g, N.every - N.duration + 0.5);
    expect(minutes()).toBe(3);
    expect(mortar.dynRate).toBeCloseTo(N.rate_mul, 9);
    expect(g.refundNode(m, id)).toBe(true);
    expect(mortar.dynRate).toBe(1);
    const g4 = grenades(), t4 = g.time;
    run(g, 1.5);
    expect(grenades() - g4).toBeLessThanOrEqual(Math.ceil((g.time - t4) * BELT.max_per_s) + 1);
    run(g, N.every);
    expect(minutes()).toBe(3);
  });

  node(syn('shooter', 'bombard', 3), 'Mad Minute: the Mortar\'s faster fire stays inside the cap on boosted fire rate', () => {
    const { g, m, B: mortar, id } = pair('shooter', 'bombard', 3);
    const N = num(id);
    foe(g, m);
    mortar.br = 1;
    run(g, N.every + 0.2);
    expect(mortar.dynRate).toBeCloseTo(Math.min(N.rate_mul, 3 / 2), 9);
  });
});

// =====================================================================================================
describe('weapon synergies: Gun + Lance', () => {
  node(syn('shooter', 'marksman', 2), 'Hot Reload: a crit of the gun cuts the lance\'s reload, a few crits a second at most; not after a refund', () => {
    const { g, m, A: gun, B: lance, id } = pair('shooter', 'marksman', 2);
    const N = num(id);
    never(gun);
    foe(g, m);
    const cut = (crit: number, secs = 0): number => {
      gun.s.crit = crit; lance.cd = 1000;
      const t0 = g.time;
      if (secs > 0) { gun.cd = 0; run(g, secs); never(gun); } else once(g, gun);
      return 1000 - lance.cd - (g.time - t0); // what the crits took off, the time apart
    };
    expect(cut(0)).toBeCloseTo(0, 6); // no crit: nothing
    run(g, 1);
    expect(cut(1)).toBeCloseTo(N.per_crit, 6);
    run(g, 1);
    // every hit a crit, far more than max_per_s of them: at most max_per_s count
    gun.s.rate = 60;
    const got = cut(1, 3);
    expect(got).toBeLessThanOrEqual((3 * N.max_per_s + 1) * N.per_crit + 1e-6);
    expect(got).toBeGreaterThanOrEqual((3 * N.max_per_s - 2) * N.per_crit);
    expect(got).toBeLessThanOrEqual(3 + N.per_crit); // never more than twice as fast
    // a lance that is ready is left alone
    run(g, 1);
    gun.s.crit = 1; lance.cd = 0.01;
    once(g, gun);
    expect(lance.cd).toBeGreaterThanOrEqual(0);
    run(g, 1);
    expect(g.refundNode(m, id)).toBe(true);
    expect(cut(1)).toBeCloseTo(0, 6);
  });

  node(syn('shooter', 'marksman', 3), 'Belt-Fed Lance: after every Nth shot the lance fires on at the gun\'s rate at a share of its damage; burst shots do not count', () => {
    const rec = recorder();
    const { g, m, A: gun, B: lance, id } = pair('shooter', 'marksman', 3, [], { fx: rec.fx, sfx: rec.sfx });
    const N = num(id);
    never(gun); never(lance);
    foe(g, m);
    const fires = (): number => rec.events.filter((ev) => ev.t === lance && ev.kind === 'fire').length;
    const bursts = (): number => rec.calls['ability_' + id] ?? 0;
    const want = Math.min(N.max_shots, Math.floor(gun.s.rate * N.duration + 1e-9));
    expect(want).toBeGreaterThan(1);
    for (let i = 1; i < N.every; i++) { once(g, lance); run(g, N.duration + 0.2); }
    expect(fires()).toBe(N.every - 1);
    expect(bursts()).toBe(0);
    once(g, lance);
    expect(bursts()).toBe(1);
    const [f0, d0] = [fires(), lance.dealt];
    run(g, N.duration + 0.2);
    expect(fires() - f0).toBe(want);
    expect(lance.dealt - d0).toBeCloseTo(want * lance.s.dmg * N.damage, 3);
    expect(lance.cd).toBeGreaterThan(1e8); // free shots: its own reload is untouched
    expect(lance.dynDmg).toBe(1);
    run(g, 1);
    expect(fires() - f0).toBe(want); // over
    // the burst's shots did not count: the next burst comes after N more shots of its own
    for (let i = 1; i < N.every; i++) { once(g, lance); run(g, 0.2); }
    expect(bursts()).toBe(1);
    // a very fast gun: max_shots at most
    gun.s.rate = 200;
    once(g, lance);
    expect(bursts()).toBe(2);
    const f1 = fires();
    run(g, N.duration + 0.2);
    expect(fires() - f1).toBe(N.max_shots);
    // refunded in the middle of a burst: it stops
    for (let i = 1; i < N.every; i++) { once(g, lance); run(g, 0.1); }
    once(g, lance);
    expect(bursts()).toBe(3);
    run(g, N.duration / 2);
    expect(g.refundNode(m, id)).toBe(true);
    const f2 = fires();
    run(g, N.duration);
    expect(fires()).toBe(f2);
    for (let i = 0; i < 2 * N.every; i++) { once(g, lance); run(g, 0.1); }
    expect(bursts()).toBe(3);
  });

  node(syn('shooter', 'marksman', 3), 'Belt-Fed Lance: Heavy Slug\'s multiplier does not ride on burst shots', () => {
    const { g, m, A: gun, B: lance, id } = pair('shooter', 'marksman', 3, [T('marksman.executioner.1')]);
    const N = num(id), HS = tnum('marksman.executioner.1');
    never(gun); never(lance);
    foe(g, m);
    for (let i = 1; i < N.every; i++) { once(g, lance); run(g, N.duration + 0.2); }
    const d0 = lance.dealt;
    once(g, lance);
    expect(lance.dealt - d0).toBeCloseTo(lance.s.dmg, 3);
    const d1 = lance.dealt;
    run(g, N.duration + 0.2);
    const want = Math.min(N.max_shots, Math.floor(gun.s.rate * N.duration + 1e-9));
    expect(lance.dealt - d1).toBeCloseTo(want * lance.s.dmg / HS.damage_mul * N.damage, 3);
  });

  node(syn('shooter', 'marksman', 3), 'Belt-Fed Lance: with Sweep the whole fan of a burst shot is a burst shot', () => {
    const SWEEP = ['marksman.painter.1', 'marksman.painter.2', 'marksman.painter.3', 'marksman.painter.4', 'marksman.painter.5'] as const;
    const { g, m, A: gun, B: lance, id } = pair('shooter', 'marksman', 3, SWEEP.map((t) => T(t)));
    const N = num(id);
    never(gun); never(lance);
    foe(g, m);
    for (let i = 1; i < N.every; i++) { once(g, lance); run(g, 1); }
    once(g, lance); // the Nth shot: its own fan is a normal shot
    expect(lanceSweeping(lance)).toBe(true);
    expect(lance.dynDmg).toBe(1);
    let held = 0, other = 0;
    for (let i = 0; i < 3 * 60; i++) {
      g.step(DT);
      if (lance.dynDmg === 1) continue;
      if (lanceSweeping(lance) && Math.abs(lance.dynDmg - N.damage) < 1e-9) held++; else other++;
    }
    expect(held).toBeGreaterThan(10); // the fans of its burst shots, swept at the burst's damage
    expect(other).toBe(0);
    expect(lance.dynDmg).toBe(1);
    expect(lanceSweeping(lance)).toBe(false);
  });
});

// =====================================================================================================
describe('weapon synergies: Arc + Mortar', () => {
  node(syn('storm', 'bombard', 2), 'Afterclap: a moment after an Arc shot a shell of the Mortar lands on the enemy struck first, once per gap, off the Mortar\'s counters', () => {
    const { g, m, A: arc, B: mortar, id } = pair('storm', 'bombard', 2);
    const N = num(id), TS = num(syn('storm', 'bombard', 1));
    never(arc); never(mortar);
    const a = foe(g, m), o = foe(g, m, 1e12, 'brute', -(mortar.s.radius + 0.9));
    const gap = Math.hypot(a.x - o.x, a.y - o.y);
    expect(gap).toBeGreaterThan(Math.max(mortar.s.radius + 0.3, arc.s.jump ?? 1.6)); // outside the blast and no jump target
    expect(gap).toBeLessThan(mortar.s.radius + (arc.s.jump ?? 1.6));
    once(g, arc);
    expect(arc.dealt).toBeCloseTo(arc.s.dmg, 6);
    run(g, N.delay - 0.1);
    expect(mortar.dealt).toBe(0); // still in the air
    run(g, 0.2);
    expect(mortar.dealt).toBeCloseTo(mortar.s.dmg * N.damage, 6);
    expect(mortar.cd).toBeGreaterThan(1e8);
    expect(mortar.ab[0]).toBe(0); // no shot of the Mortar: its counters stand
    // its blast throws Thunder Shells arcs like any other
    expect(arc.dealt).toBeCloseTo(arc.s.dmg * (1 + TS.arc_damage), 6);
    // at most one per min_gap
    const d = mortar.dealt;
    once(g, arc);
    run(g, N.delay + 0.2);
    expect(mortar.dealt).toBe(d);
    run(g, N.min_gap);
    // on the spot where it stood if it has died: the neighbour is in the blast
    a.alive = false; o.alive = false;
    const dies = foe(g, m, 1), by = foe(g, m, 1e12, 'brute', -0.3);
    once(g, arc);
    expect(dies.alive).toBe(false);
    const hp = by.hp;
    run(g, N.delay + 0.2);
    expect(mortar.dealt - d).toBeCloseTo(mortar.s.dmg * N.damage, 6);
    expect(hp - by.hp).toBeGreaterThanOrEqual(mortar.s.dmg * N.damage - 0.01);
    // refunded: no more shells
    run(g, N.min_gap);
    expect(g.refundNode(m, id)).toBe(true);
    const d2 = mortar.dealt;
    once(g, arc);
    run(g, N.delay + 0.3);
    expect(mortar.dealt).toBe(d2);
  });

  node(syn('storm', 'bombard', 2), 'Afterclap: the Mortar\'s normal damage (no Heavy Payload), its bigger blast', () => {
    const { g, m, A: arc, B: mortar, id } = pair('storm', 'bombard', 2, [T('bombard.heavy.1')]);
    const N = num(id), HP = tnum('bombard.heavy.1');
    never(arc); never(mortar);
    const a = foe(g, m);
    const edge = foe(g, a, 1e12, 'brute', away(g, a, mortar.s.radius / HP.radius_mul + 0.25, mortar.s.radius - 0.05)); // only the bigger blast reaches it
    once(g, arc);
    const hp = edge.hp;
    run(g, N.delay + 0.2);
    expect(hp - edge.hp).toBeGreaterThanOrEqual(mortar.s.dmg / HP.damage_mul * N.damage - 0.01);
    expect(mortar.dealt).toBeCloseTo(2 * mortar.s.dmg / HP.damage_mul * N.damage, 6);
  });

  node(syn('storm', 'bombard', 3), 'Storm Seed: every Nth shell plants a storm that strikes the nearest enemy and jumps once, a few storms at most', () => {
    const rec = recorder();
    const { g, m, A: arc, B: mortar, id } = pair('storm', 'bombard', 3, [], { fx: rec.fx, sfx: rec.sfx });
    const N = num(id);
    never(arc); never(mortar);
    const a = foe(g, m), b = foe(g, m, 1e12, 'brute', 0.5);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(Math.min(mortar.s.radius, arc.s.jump ?? 1.6)); // both in every blast
    const storms = (): SimZone[] => zonesOf(g, arc, 'strike');
    for (let i = 1; i < N.every; i++) { once(g, mortar); run(g, 0.6); }
    expect(storms().length).toBe(0);
    expect(arc.dealt).toBe(0);
    once(g, mortar); run(g, 0.6);
    expect(storms().length).toBe(1);
    const z = storms()[0];
    expect(z.r).toBeCloseTo(N.radius, 9);
    expect(Math.hypot(z.x - mortar.aim!.x, z.y - mortar.aim!.y)).toBeLessThan(0.2);
    expect(arc.cd).toBeGreaterThan(1e8);
    // strikes_per_s strikes a second for `duration`: each the Arc's plain damage on the nearest and on one more
    run(g, N.duration + 0.5);
    expect(storms().length).toBe(0);
    const unit = arc.s.dmg * N.damage, strikes = arc.dealt / (2 * unit);
    expect(strikes).toBeCloseTo(Math.round(strikes), 6);
    expect(Math.abs(strikes - N.duration * N.strikes_per_s)).toBeLessThanOrEqual(1);
    // at most max_storms at a time
    mortar.s.rate = 12; mortar.cd = 0;
    let most = 0, planted = rec.calls['ability_' + id] ?? 0;
    for (let i = 0; i < 4 * 60; i++) { g.step(DT); most = Math.max(most, storms().length); }
    planted = (rec.calls['ability_' + id] ?? 0) - planted;
    expect(planted).toBeGreaterThan(N.max_storms);
    expect(most).toBe(N.max_storms);
    // refunded: its storms go with it
    expect(storms().length).toBeGreaterThan(0);
    expect(g.refundNode(m, id)).toBe(true);
    expect(storms().length).toBe(0);
    never(mortar);
    run(g, 1);
    const d = arc.dealt;
    for (let i = 0; i < 2 * N.every; i++) { once(g, mortar); run(g, 0.6); }
    expect(storms().length).toBe(0);
    expect(arc.dealt).toBe(d);
  });
});

// =====================================================================================================
describe('weapon synergies: Arc + Lance', () => {
  node(syn('storm', 'marksman', 2), 'Far Strike: the Arc may start on an enemy the lance hit in the last seconds, at any distance; its mode picks; a few are kept', () => {
    const { g, m, A: arc, B: lance, id } = pair('storm', 'marksman', 2);
    const N = num(id);
    never(arc); never(lance);
    expect(arc.hk.flags & SYN_ARC_FAR).toBe(SYN_ARC_FAR);
    const far = foe(g, m, 5e11, 'brute', away(g, m, arc.s.range + 0.9, lance.s.range - 0.5));
    const strike = (): number => { const d = arc.dealt; once(g, arc); return arc.dealt - d; };
    expect(strike()).toBe(0); // out of the Arc's range: nothing to shoot at
    once(g, lance);
    expect(far.hp).toBeLessThan(far.maxHp);
    const hp = far.hp;
    expect(strike()).toBeCloseTo(arc.s.dmg, 6);
    expect(hp - far.hp).toBeCloseTo(arc.s.dmg, 1);
    expect(arc.aim as SimEnemy).toBe(far);
    // the Arc's targeting mode picks among them and the enemies really in range
    const near = foe(g, m, 1e12);
    arc.mode = 'strong';
    strike();
    expect(arc.aim as SimEnemy).toBe(near);
    near.hp = 1e11;
    strike();
    expect(arc.aim as SimEnemy).toBe(far);
    arc.mode = 'first';
    strike();
    expect(arc.aim as SimEnemy).toBe(far.d > near.d ? far : near);
    near.alive = false;
    // after `memory` seconds it is forgotten
    run(g, N.memory);
    expect(strike()).toBe(0);
    // a dead one is no start
    once(g, lance);
    far.alive = false;
    expect(strike()).toBe(0);
    // only the first `remembered` enemies of a shot are kept
    const row: SimEnemy[] = [];
    const dd = away(g, m, arc.s.range + 0.9, lance.s.range - 0.5);
    for (let i = 0; i < N.remembered + 2; i++) row.push(foe(g, m, 1e12, 'mite', dd + 0.004 * i, 0));
    once(g, lance);
    for (const e of row) expect(e.hp).toBeLessThan(e.maxHp);
    const order = [...row].sort((p, q) => Math.hypot(p.x - m.x, p.y - m.y) - Math.hypot(q.x - m.x, q.y - m.y));
    for (let i = 0; i < N.remembered; i++) order[i].alive = false;
    expect(strike()).toBe(0);
    // refunded: its own range again
    once(g, lance);
    expect(g.refundNode(m, id)).toBe(true);
    expect(arc.hk.flags & SYN_ARC_FAR).toBe(0);
    expect(strike()).toBe(0);
  });

  /**
   * A lance shot at `a` with other enemies placed round the bend of the lane so that the shot can turn from one to
   * the next (each within the reach of a turn of the one before, off the segments flown before, and the one
   * after next out of reach): what the lance dealt, the turns shown, each enemy's loss, the beams drawn.
   */
  function crooked(extra: readonly NodeId[], chain: number, others: number) {
    const rec = recorder();
    const { g, m, A: arc, B: lance, id } = pair('storm', 'marksman', 3, extra, { fx: rec.fx, sfx: rec.sfx });
    const N = num(id);
    never(arc); never(lance);
    lance.mode = 'strong';
    const a = foe(g, m, 2e12, 'brute', -1); // the strongest: the lance aims at it
    const all: SimEnemy[] = [a];
    for (const dd of [1, 3.5, 6, 8].slice(0, others)) all.push(foe(g, m, 1e12, 'brute', dd));
    for (let i = 1; i < all.length; i++) {
      expect(Math.hypot(all[i].x - all[i - 1].x, all[i].y - all[i - 1].y)).toBeLessThan(N.turn_reach - 0.3);
      if (i > 1) expect(Math.hypot(all[i].x - all[i - 2].x, all[i].y - all[i - 2].y)).toBeGreaterThan(N.turn_reach + 0.02);
    }
    arc.s.chain = chain;
    expect(lance.hk.flags & SYN_LANCE_BEND).toBe(SYN_LANCE_BEND);
    const shot = (): number => { const d = lance.dealt; for (const e of all) e.hp = e.maxHp; once(g, lance); return lance.dealt - d; };
    const dealt = shot();
    expect(lance.aim as SimEnemy).toBe(a);
    return {
      dealt, turns: rec.calls['ability_' + id] ?? 0, dmg: lance.s.dmg, hits: all.map((e) => e.maxHp - e.hp), beams: rec.calls.beam ?? 0,
      refund: (): number => { expect(g.refundNode(m, id)).toBe(true); expect(lance.hk.flags & SYN_LANCE_BEND).toBe(0); arc.s.chain = chain; return shot(); },
    };
  }

  node(syn('storm', 'marksman', 3), 'Crooked Lance: at its last hit the shot turns toward the nearest enemy it has not hit and flies on weaker, once per few jumps', () => {
    const N = num(syn('storm', 'marksman', 3)), f = N.falloff;
    // a bare Arc with jumps for one turn: the line, then one more segment at `falloff`
    const one = crooked([], N.jumps_per_turn, 3);
    expect(one.turns).toBe(1);
    expect(one.dealt).toBeCloseTo(one.dmg * (1 + f), 3);
    expect(one.hits[0]).toBeGreaterThanOrEqual(one.dmg - 0.01);
    expect(one.hits[1]).toBeGreaterThanOrEqual(one.dmg * f - 0.01);
    // fewer jumps than one turn needs: a straight shot
    const none = crooked([], N.jumps_per_turn - 1, 3);
    expect(none.turns).toBe(0);
    expect(none.dealt).toBeCloseTo(none.dmg, 3);
    // jumps for two turns: each at `falloff` of the one before; every enemy once
    const two = crooked([], 2 * N.jumps_per_turn, 3);
    expect(two.turns).toBe(2);
    expect(two.dealt).toBeCloseTo(two.dmg * (1 + f + f * f), 3);
    // never more than max_turns, however many jumps (a fourth enemy stands ready for one more)
    const many = crooked([], 50, 4);
    expect(many.turns).toBe(N.max_turns);
    let sum = 0;
    for (let k = 0, v = 1; k <= N.max_turns; k++, v *= f) sum += v;
    expect(many.dealt).toBeCloseTo(many.dmg * sum, 3);
    // refunded: straight again
    expect(one.refund()).toBeCloseTo(one.dmg, 3);
  });

  node(syn('storm', 'marksman', 3), 'Crooked Lance: a lance with tiers bends inside its own shot, before its prongs, inside the segment limit', () => {
    const N = num(syn('storm', 'marksman', 3)), f = N.falloff;
    const painter = crooked([T('marksman.painter.1')], N.jumps_per_turn, 3);
    expect(painter.turns).toBe(1);
    expect(painter.dealt).toBeCloseTo(painter.dmg * (1 + f), 3);
    expect(painter.refund()).toBeLessThan(painter.dealt); // (Paint: the second shot finds its target Exposed)
    // Trident: the centre line bends; the prongs fly as before
    const trident = crooked([T('marksman.lance.1'), T('marksman.lance.2')], N.jumps_per_turn, 3);
    expect(trident.turns).toBe(1);
    expect(trident.dealt).toBeGreaterThanOrEqual(trident.dmg * (1 + f) - 0.01);
    // Starburst: the turns come first, and the whole shot stays inside the lance's limit of segments
    const star = crooked([T('marksman.lance.1'), T('marksman.lance.2'), T('marksman.lance.3'), T('marksman.lance.4'), T('marksman.lance.5')], 50, 4);
    expect(star.turns).toBe(N.max_turns);
    expect(star.beams).toBeLessThanOrEqual(tnum('marksman.lance.5').max_segments);
    expect(star.beams).toBeGreaterThan(N.max_turns + 1);
    // Sweep: the aimed beam of the fan bends; the later beams pass over what the turns hit
    const SWEEP = ['marksman.painter.1', 'marksman.painter.2', 'marksman.painter.3', 'marksman.painter.4', 'marksman.painter.5'] as const;
    const sweep = crooked(SWEEP.map((id) => T(id)), N.jumps_per_turn, 3);
    expect(sweep.turns).toBe(1);
    expect(sweep.hits[1]).toBeGreaterThanOrEqual(sweep.dmg * f - 0.01);
  });
});

// =====================================================================================================
describe('weapon synergies: Cryo + Lance', () => {
  node(syn('snare', 'marksman', 2), 'Frost Line: the lane part of the beam stays: enemies on it are Slowed and take the Cryo\'s pulse damage; a few lines at most', () => {
    const { g, m, A: cryo, B: lance, id } = pair('snare', 'marksman', 2);
    const N = num(id);
    never(cryo); never(lance);
    const a = foe(g, m, 1e12, 'boss'); // (a boss: Cold Bore does not freeze it)
    const off = foe(g, m, 1e12, 'brute', away(g, m, lance.s.range + 1));
    const lines = (): SimZone[] => zonesOf(g, cryo, 'scar');
    once(g, lance);
    expect(lines().length).toBeGreaterThan(0);
    const z = lines()[0];
    expect(z.r).toBeCloseTo(N.width / 2, 9);
    expect(z.until - g.time).toBeCloseTo(N.duration, 1);
    expect(z.x1 !== z.x || z.y1 !== z.y).toBe(true);
    // Slowed by the Cryo's slow (a boss: half) while it stands on it, and its pulse damage at every tick
    expect(a.slow).toBeCloseTo(cryo.s.slow * 0.5, 9);
    expect(a.slowUntil - g.time).toBeGreaterThanOrEqual(0.25 + N.linger - 1e-6);
    expect(cryo.dealt).toBeCloseTo(cryo.s.dmg, 6);
    expect(cryo.cd).toBeGreaterThan(1e8);
    expect(g.time < off.slowUntil).toBe(false);
    run(g, N.duration + 0.5);
    expect(lines().length).toBe(0);
    const ticks = cryo.dealt / cryo.s.dmg;
    expect(Math.abs(ticks - N.duration * 4)).toBeLessThanOrEqual(1);
    expect(g.time < a.slowUntil).toBe(true); // `linger` after the line is gone ...
    run(g, N.linger);
    expect(g.time < a.slowUntil).toBe(false); // ... and no longer
    // at most max_lines per machine: the oldest goes
    for (let i = 0; i < N.max_lines + 2; i++) { once(g, lance); run(g, 0.2); }
    expect(new Set(lines().map((s) => s.born)).size).toBe(N.max_lines);
    // refunded: its lines go with it
    expect(g.refundNode(m, id)).toBe(true);
    expect(lines().length).toBe(0);
    run(g, N.linger + 0.5);
    once(g, lance);
    expect(lines().length).toBe(0);
    expect(g.time < a.slowUntil).toBe(true); // (Cold Bore still slows what the shot hits)
  });

  node(syn('snare', 'marksman', 3), 'Frost Gate: the line of every Nth shot freezes what stands on it, once per enemy; bosses take the full slow; one gate at a time', () => {
    const rec = recorder();
    const { g, m, A: cryo, B: lance, id } = pair('snare', 'marksman', 3, [], { fx: rec.fx, sfx: rec.sfx });
    const N = num(id);
    never(cryo); never(lance);
    const boss = foe(g, m, 1e12, 'boss', 0.1);
    const row = [foe(g, m), foe(g, m, 1e12, 'brute', 0.04, 0.1), foe(g, m, 1e12, 'brute', -0.04, -0.1)];
    const gates = (): number => rec.calls['ability_' + id] ?? 0;
    const lines = (): SimZone[] => zonesOf(g, cryo, 'scar');
    for (let i = 1; i < N.every; i++) {
      once(g, lance);
      for (const e of row) expect(e.hp).toBeLessThan(e.maxHp);
      expect(row.filter((e) => frozen(g, e)).length).toBeLessThanOrEqual(1); // Cold Bore's one; the line only slows
      run(g, FREEZE_TIME + FREEZE_IMMUNE + 0.6);
      for (const e of row) e.hp = e.maxHp;
    }
    expect(gates()).toBe(0);
    // the Nth shot: its line is a gate
    once(g, lance);
    expect(gates()).toBeGreaterThan(0);
    expect(row.every((e) => frozen(g, e))).toBe(true);
    expect(boss.frozenUntil).toBe(0);
    expect(boss.slow).toBeCloseTo(cryo.s.slow, 9); // a boss: the Cryo's full slow instead
    const until = row.map((e) => e.frozenUntil);
    expect(lines().every((z) => z.until - g.time <= FREEZE_TIME + FREEZE_IMMUNE + 1e-6)).toBe(true);
    // no enemy is frozen twice by the same gate
    run(g, N.duration + 0.3);
    expect(row.map((e) => e.frozenUntil)).toEqual(until);
    expect(lines().length).toBe(0);
    // the lines between two gates are frost lines
    const n = gates();
    once(g, lance);
    expect(gates()).toBe(n);
    run(g, FREEZE_TIME + FREEZE_IMMUNE + 0.6);
    // refunded: the Nth shot leaves a frost line
    expect(g.refundNode(m, id)).toBe(true);
    for (let i = 0; i < 2 * N.every; i++) {
      once(g, lance);
      expect(row.filter((e) => g.time < e.frozenUntil && e.frozenUntil - g.time > FREEZE_TIME - 0.1).length).toBeLessThanOrEqual(1);
      run(g, FREEZE_TIME + FREEZE_IMMUNE + 0.6);
    }
    expect(gates()).toBe(n);
  });
});

// =====================================================================================================
describe('weapon synergies: Chem + Lance', () => {
  node(syn('plague', 'marksman', 2), 'Vial Round: every lance shot lands a pool of the Chem under the first enemy it hits, however far; a normal pool', () => {
    const { g, m, A: chem, B: lance, id } = pair('plague', 'marksman', 2);
    never(chem); never(lance);
    const pools = (): SimZone[] => (g.zones as SimZone[]).filter((z) => z.kind === 'pool' && g.time < z.until);
    const dd = away(g, m, chem.s.range + 0.8, lance.s.range - 0.5);
    const far = foe(g, m, 1e12, 'brute', dd), behind = foe(g, m, 1e12, 'brute', dd + 0.03, 0.05);
    once(g, lance);
    expect(far.hp < far.maxHp && behind.hp < behind.maxHp).toBe(true);
    expect(pools().length).toBe(1); // one vial per shot, on the first enemy hit
    const z = pools()[0];
    const first = Math.hypot(far.x - m.x, far.y - m.y) <= Math.hypot(behind.x - m.x, behind.y - m.y) ? far : behind;
    expect(Math.hypot(z.x - first.x, z.y - first.y)).toBeLessThan(1e-6);
    expect(Math.hypot(z.x - m.x, z.y - m.y)).toBeGreaterThan(chem.s.range);
    expect(z.src).toBe(chem);
    expect(z.extra).toBeFalsy();
    expect(z.r).toBeCloseTo(chem.s.radius, 9);
    expect(z.until - g.time).toBeCloseTo(chem.s.dur, 1);
    expect(z.base).toBeCloseTo(chem.s.dmg, 9);
    expect(chem.cd).toBeGreaterThan(1e8); // the Chem keeps its own throw
    // a second vial on the same spot tops the pool up, as a glob of the Chem would
    once(g, lance);
    expect(pools().length).toBe(1);
    expect(g.refundNode(m, id)).toBe(true);
    run(g, chem.s.dur + 0.5);
    expect(pools().length).toBe(0);
    once(g, lance);
    run(g, 0.1);
    expect(pools().length).toBe(0);
  });

  node(syn('plague', 'marksman', 2), 'Vial Round: the size and life of the Chem\'s pools without Deluge', () => {
    const { g, m, A: chem, B: lance } = pair('plague', 'marksman', 2, [T('plague.flood.1')]);
    never(chem); never(lance);
    foe(g, m, 1e12, 'brute', away(g, m, 3.4, lance.s.range - 0.5));
    once(g, lance);
    const z = (g.zones as SimZone[]).find((s) => s.kind === 'pool')!;
    expect(z.r).toBeCloseTo(chem.s.radius / deluge().radius_mul, 9);
    expect(z.until - g.time).toBeCloseTo(chem.s.dur / deluge().life_mul, 1);
    expect(z.base).toBeCloseTo(chem.s.dmg, 9);
  });

  /** A machine with the pair's three ranks, `count` enemies on one lance line and one enemy beside them. */
  function outbreak(extra: readonly NodeId[], count: number) {
    const p = pair('plague', 'marksman', 3, extra);
    const N = num(p.id);
    never(p.A); never(p.B);
    const row: SimEnemy[] = [];
    for (let i = 0; i < count; i++) row.push(foe(p.g, p.m, 1e12, 'mite', 0.2 + 0.004 * i, 0));
    // one more beside the line: inside the carriers' clouds, outside the pool Vial Round lands under the first hit
    const R = 0.13, pool = p.A.s.radius / (extra.includes(T('plague.flood.1')) ? deluge().radius_mul : 1);
    expect(N.radius).toBeGreaterThan(pool + 0.12);
    const by = foe(p.g, p.m, 1e12, 'mite', beside(p.g, p.m, p.m, row[0], N.radius + R - 0.05, 0.45, pool + R + 0.05));
    const clouds = (): SimZone[] => zonesOf(p.g, p.A, 'cloud');
    const carriers = (): SimEnemy[] => (p.g.enemies as SimEnemy[]).filter((e) => e.alive && (e.eflags & EF_CARRIER) !== 0);
    const volley = (): void => { for (let i = 0; i < N.every; i++) once(p.g, p.B); };
    return { ...p, chem: p.A, lance: p.B, N, row, by, clouds, carriers, volley };
  }

  node(syn('plague', 'marksman', 3), 'Outbreak Shot: the first enemies of every Nth lance shot carry clouds of the Chem\'s poison; the Chem\'s carrier limits hold', () => {
    const { g, m, chem, lance, id, N, row, by, clouds, carriers, volley } = outbreak([], 7);
    for (let i = 1; i < N.every; i++) { once(g, lance); run(g, 0.3); }
    expect(carriers().length).toBe(0);
    expect(poisoned(g, by)).toBe(false); // beside the line and outside the vial's pool
    once(g, lance);
    for (const e of row) expect(e.hp).toBeLessThan(e.maxHp);
    expect(carriers().length).toBe(N.carriers);
    expect(clouds().length).toBe(N.carriers);
    for (const z of clouds()) expect(z.r).toBeCloseTo(N.radius, 9);
    // the clouds give the Chem's poison at full strength to what they touch
    run(g, 0.3);
    expect(poisoned(g, by)).toBe(true);
    expect(by.poison).toBeCloseTo(chem.s.dmg, 6);
    expect(by.poisonSrc as SimTower).toBe(chem);
    // the same enemies again: they carry on, no more of them
    volley();
    expect(carriers().length).toBe(N.carriers);
    // another group: the Chem's limit of carriers holds, the oldest replaced
    const PZ = tnum('plague.carrier.1');
    expect(2 * N.carriers).toBeGreaterThan(PZ.max_per_tower);
    const front: SimEnemy[] = [];
    for (let i = 0; i < N.carriers; i++) front.push(foe(g, m, 1e12, 'mite', 3 + 0.004 * i, 0));
    volley();
    expect(front.every((e) => (e.eflags & EF_CARRIER) !== 0)).toBe(true);
    expect(carriers().length).toBe(PZ.max_per_tower);
    expect(clouds().length).toBe(PZ.max_per_tower);
    // they last `duration`
    run(g, N.duration + 0.3);
    expect(carriers().length).toBe(0);
    expect(clouds().length).toBe(0);
    // refunded with carriers out: they end with it
    volley();
    expect(carriers().length).toBe(N.carriers);
    expect(g.refundNode(m, id)).toBe(true);
    expect(carriers().length).toBe(0);
    run(g, 0.1);
    expect(clouds().length).toBe(0);
    for (let i = 0; i < 2 * N.every; i++) once(g, lance);
    expect(carriers().length).toBe(0);
  });

  node(syn('plague', 'marksman', 3), 'Outbreak Shot: with Patient Zero its carriers are the tier\'s (stronger poison, its cloud) and stay when the node goes', () => {
    const { g, m, chem, id, N, by, clouds, carriers, volley } = outbreak([T('plague.carrier.1')], 3);
    const PZ = tnum('plague.carrier.1');
    volley();
    expect(carriers().length).toBe(3);
    for (const z of clouds()) expect(z.r).toBeCloseTo(PZ.radius, 9);
    run(g, 0.3);
    expect(by.poison).toBeCloseTo(chem.s.dmg * PZ.poison_mul, 6);
    expect(N.duration).toBeGreaterThan(1);
    expect(g.refundNode(m, id)).toBe(true);
    expect(carriers().length).toBe(3);
    run(g, N.duration + 0.5);
    expect(carriers().length).toBe(0);
  });
});

// =====================================================================================================
describe('weapon synergies: whole machines', () => {
  const PAIRS: [TowerId, TowerId][] = [];
  for (const d of SYNERGIES) if (d.rank === 3 && [2, 3].some((r) => WEAPON_SPECS[syn(d.a, d.b, r)]) && [1, 2, 3].every((r) => live(syn(d.a, d.b, r)))) PAIRS.push([d.a, d.b]);

  /** A fixed-seed board: two machines per pair of this file with all three ranks, waves running. */
  function board(seed: number, withNodes = true, wave = 70, reps = 1): Game {
    const g = new Game({ seed, clock: CLOCK_MASTERY });
    poke(g).gold = 1e12; poke(g).lives = 1e9; poke(g).worldAge = 5; poke(g).wave = wave;
    let k = 0;
    for (let rep = 0; rep < reps; rep++) for (const [a, b] of PAIRS) {
      const nodes = pairNodes(a, b, 3);
      build(g, withNodes ? nodes : nodes.filter((n) => !n.startsWith('syn:')), k++);
    }
    return g;
  }
  const print = (g: Game): string => JSON.stringify([
    g.time, g.wave, g.lives, g.gold, g.stats.kills, g.stats.dealt, g.stats.goldEarned, g.enemies.length, g.shells.length, g.zones.length,
    g.towers.map((t) => [t.type, t.kills, t.dealt, t.cd, t.s.rate, t.s.range, (t as SimTower).dynRate, Array.from((t as SimTower).ab)]),
  ]);

  test('the eight pairs of this file are whole', () => { expect(PAIRS.length).toBe(8); });

  test('a fixed-seed run with these nodes is the same run every time, also beside another game and through a save', () => {
    // The enemies' health is this test's own, not the wave's (the wave numbers are balance and move): every
    // enemy takes HITS hits of the board's heaviest weapon and has no armour or shield, so the first machines
    // cannot clear the lane before the last ones fire, whatever the waves and the weapons are tuned to.
    const HITS = 12;
    const toughOf = (g: Game): number => HITS * Math.max(...g.towers.map((t) => t.s.dmg));
    /** One step, then every enemy that came with it (its spawn health is not the test's yet) gets the test's health. */
    const step = (g: Game, hp: number): void => {
      g.step(DT);
      for (const e of g.enemies as SimEnemy[]) if (e.maxHp0 !== hp) { e.hp = e.maxHp = e.maxHp0 = hp; e.shield = e.maxShield = 0; e.armor = 0; }
    };
    const play = (g: Game, s: number): void => { const hp = toughOf(g); g.start(); for (let i = 0; i < s * 60; i++) step(g, hp); };
    const a = board(5); play(a, 45);
    const b = board(5); play(b, 45);
    expect(print(b)).toBe(print(a));
    expect(a.stats.kills).toBeGreaterThan(50);
    for (const t of a.towers) { expect(t.dealt).toBeGreaterThan(0); for (const v of (t as SimTower).ab) expect(Number.isFinite(v)).toBe(true); }
    // two games stepped in turn: nothing of one leaks into the other
    const c = board(5), d = board(9);
    const hc = toughOf(c), hd = toughOf(d);
    c.start(); d.start();
    for (let i = 0; i < 45 * 60; i++) { step(c, hc); step(d, hd); }
    expect(print(c)).toBe(print(a));
    expect(print(d)).not.toBe(print(a));
    // the nodes change the fight
    const plain = board(5, false); play(plain, 45);
    expect(print(plain)).not.toBe(print(a));
    // the snapshot carries the nodes: the restored board has the same hook tables and plays on
    const h = Game.fromSave(JSON.parse(JSON.stringify(a.snapshot())), { clock: CLOCK_MASTERY })!;
    expect(h).not.toBe(null);
    const tables = (x: Game) => x.towers.map((t) => [(t as SimTower).hk.flags, Object.values((t as SimTower).hk).filter((v) => Array.isArray(v)).length]);
    expect(tables(h)).toEqual(tables(a));
    h.start(); run(h, 8);
    expect(h.over).toBe(false);
    // every node can go again in the middle of the fight: the machines are their bare weapons
    for (const mc of a.machines) for (const r of [3, 2, 1]) {
      const own = mc.nodes.find((n) => n.startsWith('syn:') && n.endsWith(':' + r));
      if (own) expect(a.refundNode(mc, own)).toBe(true);
    }
    for (const t of a.towers) expect((t as SimTower).hk.flags).toBe(0);
    run(a, 5);
    expect(a.over).toBe(false);
    for (const t of a.towers) expect((t as SimTower).dynDmg).toBe(1);
  });

  test('the nodes fight beside every path of their two lanes, and can go in the middle of the fight', () => {
    for (const [a, b] of PAIRS) for (let p = 0; p < 3; p++) {
      const g = new Game({ seed: 3 + p, clock: CLOCK_MASTERY });
      poke(g).gold = 1e12; poke(g).lives = 1e9; poke(g).worldAge = 5; poke(g).wave = 60;
      for (let k = 0; k < 2; k++) {
        const m = build(g, pairNodes(a, b, 3), k);
        // as many tiers of one path of each lane as its points allow (the other machine: the next path)
        for (const [f, q] of [[a, (p + k) % 3], [b, (p + 2 * k) % 3]] as [TowerId, number][]) {
          for (const t of TREE.lane[f].paths[q]?.tiers ?? []) if (!canBuy(m, t.id).ok || !g.buyNode(m, t.id)) break;
        }
      }
      g.start();
      for (let i = 0; i < 25 * 60; i++) { g.step(DT); if (g.canCall && g.enemies.length < 150) g.callWave(); }
      expect(g.over).toBe(false);
      for (const t of g.towers as SimTower[]) {
        for (const v of t.ab) expect(Number.isFinite(v)).toBe(true);
        expect(Number.isFinite(t.dealt) && Number.isFinite(t.cd) && t.dynRate > 0 && t.dynDmg > 0).toBe(true);
      }
      for (const z of g.zones as SimZone[]) expect(Number.isFinite(z.x + z.y + z.r + z.born)).toBe(true);
      for (const mc of g.machines) for (const r of [3, 2, 1]) expect(g.refundNode(mc, syn(a, b, r))).toBe(true);
      run(g, 3);
      for (const t of g.towers as SimTower[]) { expect(t.hk.flags).toBe(0); expect(t.dynDmg).toBe(1); }
    }
  }, 30000);

  test('a crowded step with these nodes owned stays cheap and keeps nothing', () => {
    const { heapStats } = require('bun:jsc') as { heapStats(): { objectCount: number } };
    const time = (withNodes: boolean): { ms: number; live: number; grown: number } => {
      const g = board(21, withNodes, 120, 3); // 24 machines: most of the board owns nodes of this file
      g.start();
      run(g, 20);
      for (let i = 0; i < 6 && g.enemies.length < 300; i++) { g.callWave(); run(g, 2); }
      Bun.gc(true);
      const objects = heapStats().objectCount;
      const t0 = performance.now();
      let alive = 0;
      const steps = 1500;
      for (let i = 0; i < steps; i++) { g.step(DT); alive += g.enemies.length; if (g.canCall && g.enemies.length < 250) g.callWave(); }
      const ms = (performance.now() - t0) / steps;
      Bun.gc(true);
      return { ms, live: alive / steps, grown: heapStats().objectCount - objects };
    };
    time(true); // warm up
    const base = time(false), withSyn = time(true);
    console.log(`weapon synergies: step ${withSyn.ms.toFixed(3)} ms with nodes (${withSyn.live.toFixed(0)} enemies alive), ${base.ms.toFixed(3)} ms without (${base.live.toFixed(0)}); objects kept over 1500 steps: ${withSyn.grown} against ${base.grown}`);
    expect(withSyn.live).toBeGreaterThan(40);
    // generous bounds (a shared machine): the same order of cost as the board without nodes, far inside a frame
    expect(withSyn.ms).toBeLessThan(Math.max(3 * base.ms, base.ms + 0.5));
    expect(withSyn.ms).toBeLessThan(4);
    // nothing piles up: what 1500 crowded steps leave behind is of the size the board without nodes leaves
    expect(withSyn.grown).toBeLessThan(Math.max(4 * Math.abs(base.grown), 20000));
  });
});
