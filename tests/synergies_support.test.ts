// Ranks 2 and 3 of the nine pairs of Salvage or Command with a weapon (src/abilities/synergies.support.ts), on
// real machines built through the API. As tests/synergies.test.ts: nodes are named by id and every number is
// read from the data, so the design's numbers can move; a node whose rule text was rewritten since its effect was
// built is skipped (the coverage test of synergies.test.ts lists it).
import { describe, expect, test } from 'bun:test';
import { Game } from '../src/game';
import { CLOCK_MASTERY } from '../src/data/ages';
import { COLS, FREEZE_TIME, SHELL_FLIGHT } from '../src/config';
import { SYNERGIES } from '../src/mastery/data/synergies';
import { TIERS } from '../src/data/abilities';
import { TREE, canBuy, levelCap } from '../src/mastery/model';
import { spineId as S, tierNodeId as T, type Grade, type NodeId } from '../src/mastery/contract';
import { synergyCoverage } from '../src/abilities/synergies';
import { SPECS_SUPPORT } from '../src/abilities/synergies.support';
import { BORROW_FAR, BORROW_PAIR } from '../src/abilities/rally';
import { F_NOHOOK, PCT_HIT_MUL, type AbilityCtx, type SimEnemy, type SimShell, type SimTower, type SimZone } from '../src/abilities/api';
import type { GameOptions, Machine, TowerId } from '../src/types';
import { spots } from '../scripts/bots';
import { dAt, recorder, run } from './helpers';

const DT = 1 / 60;
const PT = { x: 0, y: 0, hx: 0, hy: 1 };
const COVER = synergyCoverage();
const live = (id: string): boolean => COVER.built.includes(id) && !COVER.changed.includes(id);
const num = (id: string): Readonly<Record<string, number>> => SYNERGIES.find((d) => d.id === id)!.numbers;
/** A behaviour test of one node (and of the nodes it builds on): skipped while an effect does not fit the data. */
const node = (id: string, name: string, fn: () => void, needs: readonly string[] = []): void => {
  test.skipIf(![id, ...needs].every(live))(`${id} ${name}`, fn);
};

type Poke = { gold: number; lives: number; wave: number; worldAge: number; time: number; ctx: AbilityCtx };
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
/** A machine at the level cap of the age with these nodes, on the k-th best tile or on `at`. */
function build(g: Game, nodes: readonly NodeId[], k = 0, at?: { c: number; r: number }): Machine {
  const sp = at ?? spots(g, 2.5)[k];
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
  const g = world(ageOf(nodes), opts);
  const m = build(g, nodes);
  return { g, m, A: mod(g, m, a), B: mod(g, m, b), id: syn(a, b, rank) };
}
/** A free building tile next to m. */
function beside(g: Game, m: Machine): { c: number; r: number } {
  for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) if (g.canBuild(m.c + dc, m.r + dr)) return { c: m.c + dc, r: m.r + dr };
  throw new Error('no free tile beside the machine');
}
/** A machine with one weapon beside m (it carries the boost of m's Command, if m has one); the weapon never fires by itself. */
function neighbour(g: Game, m: Machine, f: TowerId, at?: { c: number; r: number }): { nm: Machine; w: SimTower } {
  const nm = build(g, [S(f, 0)], 0, at ?? beside(g, m));
  const w = mod(g, nm, f);
  never(w);
  w.s.crit = 0;
  return { nm, w };
}
/** A stationary enemy without armour at lane distance d (default: nearest the machine), with this much health. */
function foe(g: Game, m: { x: number; y: number }, hp = 1e9, type: Parameters<Game['spawnAt']>[0] = 'brute', dd = 0, off = 0): SimEnemy {
  const e = g.spawnAt(type, dAt(g, m.x, m.y) + dd, off, 1) as SimEnemy;
  e.speed = 0; e.armor = 0; e.shield = 0; e.maxShield = 0;
  e.hp = e.maxHp = e.maxHp0 = hp;
  return e;
}
/** A stationary enemy at the lane point of distance d. */
function foeAt(g: Game, d: number, hp = 1e9, type: Parameters<Game['spawnAt']>[0] = 'brute'): SimEnemy {
  const e = g.spawnAt(type, d, 0, 1) as SimEnemy;
  e.speed = 0; e.armor = 0; e.shield = 0; e.maxShield = 0;
  e.hp = e.maxHp = e.maxHp0 = hp;
  return e;
}
/** A stationary enemy at lane distance d, on the side of the lane that is nearer to `to`. */
function foeToward(g: Game, d: number, to: { x: number; y: number }, hp = 1e9, type: Parameters<Game['spawnAt']>[0] = 'brute'): SimEnemy {
  const a = g.path.at(d, 0.3, { ...PT }), b = g.path.at(d, -0.3, { ...PT });
  const e = g.spawnAt(type, d, Math.hypot(a.x - to.x, a.y - to.y) < Math.hypot(b.x - to.x, b.y - to.y) ? 0.3 : -0.3, 1) as SimEnemy;
  e.speed = 0; e.armor = 0; e.shield = 0; e.maxShield = 0;
  e.hp = e.maxHp = e.maxHp0 = hp;
  return e;
}
/** A lane offset (for foe) whose point is at least r tiles away from the machine in a straight line. */
function away(g: Game, m: { x: number; y: number }, r: number): number {
  const d0 = dAt(g, m.x, m.y);
  for (let dd = 0.5; dd < g.path.len; dd += 0.25) {
    for (const s of [1, -1]) {
      const d = d0 + s * dd;
      if (d < 0.5 || d > g.path.len - 0.5) continue;
      const p = g.path.at(d, 0, PT);
      if (Math.hypot(p.x - m.x, p.y - m.y) >= r) return s * dd;
    }
  }
  throw new Error('no lane point that far away');
}
/** The lane distance of a point that `ok` accepts (searched outward from the point nearest (x, y)). */
function laneWhere(g: Game, x: number, y: number, ok: (px: number, py: number) => boolean): number {
  const d0 = dAt(g, x, y);
  for (let dd = 0; dd < g.path.len; dd += 0.05) {
    for (const s of [1, -1]) {
      const d = d0 + s * dd;
      if (d < 0.5 || d > g.path.len - 0.5) continue;
      const p = g.path.at(d, 0, PT);
      if (ok(p.x, p.y)) return d;
    }
  }
  throw new Error('no such lane point');
}
const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);
/** One payout of a rig right now (as its timer makes them), without starting the waves. */
function payout(g: Game, rig: SimTower): void { poke(g).ctx.payout(rig, rig.s.income); }
/** Gold the kill of a 1-health enemy in front of `at` pays when `gun` shoots it. */
function killGold(g: Game, at: { x: number; y: number }, gun: SimTower, prep?: (e: SimEnemy) => void): number {
  const e = foe(g, at, 1);
  prep?.(e);
  const before = g.stats.goldEarned;
  once(g, gun);
  expect(e.alive).toBe(false);
  return g.stats.goldEarned - before;
}
const never = (t: SimTower): void => { t.cd = 1e9; };
/** t fires once now (if it has a target) and then never again. */
function once(g: Game, t: SimTower): void { t.cd = 0; g.step(DT); t.cd = 1e9; }
/** a is b but for rounding (enemy health is a large number: what a hit takes off it is exact to about 1e-7). */
function same(a: number, b: number): void { expect(Math.abs(a - b)).toBeLessThanOrEqual(1e-6 * Math.max(1, Math.abs(b))); }
/** Health e loses while fn runs. */
function loss(e: SimEnemy, fn: () => void): number { const hp = e.hp; fn(); return hp - e.hp; }
const frozen = (g: Game, e: SimEnemy): boolean => g.time < e.frozenUntil;
const gilded = (g: Game, e: SimEnemy): number => (g.time < e.gildedUntil ? e.gilded : 0);
const poisoned = (g: Game, e: SimEnemy): boolean => e.poison > 0 && g.time < e.poisonUntil;
function envenom(g: Game, e: SimEnemy, src: SimTower | null, dps = 1e-6): void { e.poison = dps; e.poisonUntil = g.time + 1e6; e.poisonSrc = src; e.poisonSince = g.time; }
const zonesOf = (g: Game, t: SimTower, kind: string): SimZone[] => (g.zones as SimZone[]).filter((z) => z.src === t && z.kind === kind && g.time < z.until);
const flying = (g: Game, t: SimTower): SimShell[] => (g.shells as SimShell[]).filter((s) => s.src === t);

// =====================================================================================================
describe('support synergies: the catalogue', () => {
  test('all eighteen nodes are built against the rule text the data has now', () => {
    const ids = Object.keys(SPECS_SUPPORT);
    expect(ids.length).toBe(18);
    for (const id of ids) {
      expect(COVER.built).toContain(id);
      expect(COVER.changed).not.toContain(id);
      const d = SYNERGIES.find((x) => x.id === id)!;
      expect(d.rank).toBeGreaterThan(1);
      expect(d.a === 'treasury' || d.a === 'rally').toBe(true);
    }
  });
});

// =====================================================================================================
describe('support synergies: Salvage + Gun', () => {
  node(syn('treasury', 'shooter', 2), 'Scrap Belt: a payout loads scrap rounds: harder hits and a faster tally while the gun fires; loaded up to its top', () => {
    const { g, m, A: rig, B: gun, id } = pair('treasury', 'shooter', 2);
    const N = num(id), TA = num(syn('treasury', 'shooter', 1));
    never(gun); gun.s.crit = 0;
    const e = foe(g, m);
    const plain = loss(e, () => once(g, gun));
    same(plain, gun.s.dmg);
    payout(g, rig);
    expect(gun.ab[16]).toBeCloseTo(N.seconds, 9);
    run(g, 2); // the belt only runs while the gun fires
    expect(gun.ab[16]).toBeCloseTo(N.seconds, 9);
    expect(loss(e, () => once(g, gun)) / plain).toBeCloseTo(1 + N.damage_bonus, 6);
    expect(gun.ab[16]).toBeCloseTo(N.seconds - 1 / gun.s.rate, 9); // one shot's time of it
    // kills while it runs raise the tally by tally_steps
    e.alive = false;
    const g1 = killGold(g, m, gun), g2 = killGold(g, m, gun), g3 = killGold(g, m, gun);
    expect(g2 / g1).toBeCloseTo(1 + N.tally_steps * TA.per_step, 6);
    expect(g3 / g1).toBeCloseTo(1 + 2 * N.tally_steps * TA.per_step, 6);
    expect(gun.ab[13]).toBe(Math.min(TA.max_steps, 3 * N.tally_steps));
    for (let i = 0; i < TA.max_steps; i++) killGold(g, m, gun);
    expect(gun.ab[13]).toBe(TA.max_steps); // the tally's own top holds
    // loaded up to its top
    for (let i = 0; i < 20; i++) payout(g, rig);
    expect(gun.ab[16]).toBeCloseTo(N.max_loaded, 9);
    g.step(DT);
    same(gun.s.dmg, plain * (1 + N.damage_bonus)); // while the belt holds rounds it is the gun's damage (the sheet shows it)
    // it runs dry: plain rounds again
    gun.ab[16] = 1.5 * gun.s.rate ** -1;
    const e2 = foe(g, m);
    expect(loss(e2, () => once(g, gun)) / plain).toBeCloseTo(1 + N.damage_bonus, 6);
    expect(loss(e2, () => once(g, gun)) / plain).toBeCloseTo(1 + N.damage_bonus, 6);
    expect(gun.ab[16]).toBe(0);
    expect(loss(e2, () => once(g, gun)) / plain).toBeCloseTo(1, 6);
    same(gun.s.dmg, plain);
    // refunded: payouts load nothing
    payout(g, rig);
    expect(g.refundNode(m, id)).toBe(true);
    expect(gun.ab[16]).toBe(0);
    payout(g, rig);
    expect(loss(e2, () => once(g, gun)) / plain).toBeCloseTo(1, 6);
  }, [syn('treasury', 'shooter', 1)]);

  node(syn('treasury', 'shooter', 3), 'Full Tally: a full tally cashes in: a payout at once, a while of double fire rate, the tally restarts; one per gap', () => {
    const { g, m, A: rig, B: gun, id } = pair('treasury', 'shooter', 3);
    const N = num(id), TA = num(syn('treasury', 'shooter', 1)), SB = num(syn('treasury', 'shooter', 2));
    never(gun);
    const rate = gun.s.rate, pay = rig.s.income;
    expect(N.at).toBeLessThanOrEqual(TA.max_steps);
    for (let i = 0; i < N.at - 1; i++) killGold(g, m, gun);
    expect(gun.ab[13]).toBe(N.at - 1);
    expect(gun.s.rate).toBe(rate);
    const before = g.stats.goldEarned, t0 = g.time;
    const kill = killGold(g, m, gun); // the kill that fills it
    expect(gun.ab[13]).toBe(N.restart);
    expect(gun.pips).toBe(N.restart);
    g.step(DT); // the cash-in: the rig pays, the belt is loaded, the gun speeds up
    expect(g.stats.goldEarned - before - kill).toBeCloseTo(pay, 6);
    expect(gun.ab[16]).toBeCloseTo(SB.seconds, 9);
    expect(gun.s.rate / rate).toBeCloseTo(N.rate_mul, 9);
    // full again inside the gap: it simply stays full
    gun.ab[16] = 0;
    for (let i = 0; i < TA.max_steps; i++) killGold(g, m, gun);
    expect(g.time - t0).toBeLessThan(N.min_gap);
    expect(gun.ab[13]).toBe(TA.max_steps);
    expect(gun.ab[16]).toBe(0); // no second payout
    // the fire rate goes back after its time
    run(g, N.duration);
    expect(gun.s.rate).toBeCloseTo(rate, 9);
    // after the gap the next kill at a full tally cashes in again; refunded in the middle of it the rate is back at once
    run(g, N.min_gap);
    for (let i = 0; i < TA.max_steps + 1; i++) killGold(g, m, gun);
    g.step(DT);
    expect(gun.s.rate / rate).toBeCloseTo(N.rate_mul, 9);
    expect(g.refundNode(m, id)).toBe(true);
    expect(gun.s.rate).toBeCloseTo(rate, 9);
    for (let i = 0; i < TA.max_steps + 2; i++) killGold(g, m, gun);
    run(g, 0.1);
    expect(gun.s.rate).toBeCloseTo(rate, 9);
    expect(gun.ab[13]).toBe(TA.max_steps);
  }, [syn('treasury', 'shooter', 1), syn('treasury', 'shooter', 2)]);
});

// =====================================================================================================
describe('support synergies: Salvage + Arc', () => {
  /** e dies of something that is no tower's. */
  const slay = (g: Game, e: SimEnemy): void => { poke(g).ctx.hurt(e, e.hp * 2 + 1, null, F_NOHOOK); };
  const gild = (g: Game, e: SimEnemy, v = 0.1): void => { e.gilded = v; e.gildedUntil = g.time + 99; };

  node(syn('treasury', 'storm', 2), 'Ground Fault: a Gilded enemy that dies in the Arc\'s range throws a spark into the nearest enemy and gilds it', () => {
    const { g, m, B: arc, id } = pair('treasury', 'storm', 2);
    const N = num(id);
    never(arc); arc.s.crit = 0;
    const a = foe(g, m), b = foe(g, m, 1e9, 'brute', 0.6), far = foe(g, m, 1e9, 'brute', away(g, m, arc.s.range + N.reach + 1));
    expect(dist(a, b)).toBeLessThan(N.reach);
    // a death without gold: nothing
    slay(g, a);
    g.step(DT);
    expect(b.hp).toBe(b.maxHp);
    // a Gilded death, killed by anything: half a strike into the nearest enemy, credited to the Arc, and it is gilded
    const c = foe(g, m);
    gild(g, c);
    slay(g, c);
    g.step(DT);
    same(b.maxHp - b.hp, arc.s.dmg * N.damage);
    same(arc.dealt, arc.s.dmg * N.damage);
    expect(gilded(g, b)).toBeCloseTo(N.gilded, 9);
    expect(b.gildedUntil - g.time).toBeCloseTo(N.duration, 1);
    expect(arc.cd).toBeGreaterThan(1e8);
    // outside the Arc's range: none
    const lone = foe(g, far, 1e9, 'brute', 0.4);
    gild(g, far);
    slay(g, far);
    g.step(DT);
    expect(lone.hp).toBe(lone.maxHp);
    // at most max_per_s a second, and a spark's own kill throws none
    run(g, 1);
    const hp0 = b.hp, t0 = g.time;
    let sparks = 0;
    for (let i = 0; i < 120; i++) {
      const v = foe(g, m, 1, 'mite', 0.1);
      gild(g, v);
      slay(g, v);
      const hp = b.hp;
      g.step(DT);
      if (b.hp < hp) sparks++;
    }
    expect(sparks).toBeGreaterThan(N.max_per_s);
    expect(sparks).toBeLessThanOrEqual(Math.ceil((g.time - t0) * N.max_per_s) + 2);
    same(hp0 - b.hp, sparks * arc.s.dmg * N.damage);
    b.alive = false;
    run(g, 1);
    const weak = foe(g, m, 1, 'mite', 0.3), next = foe(g, m, 1e9, 'brute', 0.5), dead = foe(g, m, 1, 'mite');
    gild(g, weak); gild(g, dead);
    slay(g, dead);
    run(g, 3 * DT);
    expect(weak.alive).toBe(false); // the spark killed it,
    expect(next.hp).toBe(next.maxHp); // and its death threw no spark
    // refunded: no sparks
    expect(g.refundNode(m, id)).toBe(true);
    run(g, 1);
    const d = foe(g, m);
    gild(g, d);
    slay(g, d);
    g.step(DT);
    expect(next.hp).toBe(next.maxHp);
  });

  node(syn('treasury', 'storm', 3), 'Lodestrike: every Nth payout one bolt strikes every Gilded enemy on the board; its kills pay more; kept until the Arc strikes', () => {
    const { g, m, A: rig, B: arc, id } = pair('treasury', 'storm', 3);
    const N = num(id);
    never(arc); arc.s.crit = 0;
    const farD = away(g, m, arc.s.range + 3);
    const a = foe(g, m, 1e9, 'brute', farD), plain = foe(g, m, 1e9, 'brute', farD + 0.3), boss = foe(g, m, 1e9, 'boss', farD - 0.3);
    const rich = foe(g, m, 1, 'brute', farD + 0.6), twin = foe(g, m, 1, 'brute', farD + 0.6);
    const g0 = g.stats.goldEarned;
    slay(g, twin);
    const base = g.stats.goldEarned - g0; // what such an enemy pays as it is
    for (const e of [a, boss, rich]) gild(g, e, 0.01);
    expect(dist(a, m)).toBeGreaterThan(arc.s.range + 2); // anywhere on the board
    for (let i = 0; i < N.every_payouts - 1; i++) payout(g, rig);
    g.step(DT);
    expect(a.hp).toBe(a.maxHp);
    payout(g, rig);
    const before = g.stats.goldEarned;
    g.step(DT); g.step(DT);
    same(a.maxHp - a.hp, arc.s.dmg * N.damage);
    same(boss.maxHp - boss.hp, arc.s.dmg * N.damage);
    expect(plain.hp).toBe(plain.maxHp);
    expect(rich.alive).toBe(false);
    expect((g.stats.goldEarned - before) / base).toBeCloseTo(1 + N.gilded, 6); // its kill pays more
    expect(arc.cd).toBeGreaterThan(1e8);
    // no gold on the board: kept, up to its limit, and thrown a second after the Arc next strikes
    for (const e of [a, boss]) e.gildedUntil = 0;
    for (let i = 0; i < N.every_payouts * (N.kept + 2); i++) payout(g, rig);
    run(g, 1.5);
    expect(arc.ab[16]).toBe(N.kept);
    const near = foe(g, m);
    once(g, arc); // Electroplate gilds what it strikes
    const hp = near.hp;
    run(g, 0.9);
    expect(near.hp).toBe(hp);
    run(g, 0.3);
    same(hp - near.hp, arc.s.dmg * N.damage);
    expect(arc.ab[16]).toBe(N.kept - 1);
    // max_hits at most
    near.alive = false;
    arc.ab[16] = 0;
    const crowd: SimEnemy[] = [];
    for (let i = 0; i < N.max_hits + 12; i++) { const e = foe(g, m, 1e9, 'mite', farD + (i % 20) * 0.05, (i % 5 - 2) * 0.05); gild(g, e, 0.01); crowd.push(e); }
    for (let i = 0; i < N.every_payouts; i++) payout(g, rig);
    run(g, 1.2); // (a bolt follows the one before it a second later at the earliest)
    expect(crowd.filter((e) => e.hp < e.maxHp).length).toBe(Math.min(N.max_hits, 48));
    // refunded: payouts throw nothing
    expect(g.refundNode(m, id)).toBe(true);
    const d0 = arc.dealt;
    for (let i = 0; i < 2 * N.every_payouts; i++) payout(g, rig);
    run(g, 1.5);
    expect(arc.dealt).toBe(d0);
  });
});

// =====================================================================================================
describe('support synergies: Salvage + Chem', () => {
  /** The machine's tailings pool: a pool of the Chem outside the pool cap. */
  const tails = (g: Game, chem: SimTower): SimZone[] => zonesOf(g, chem, 'pool').filter((z) => z.extra === true);

  node(syn('treasury', 'plague', 2), 'Tailings: a payout tips a wide pool of its poison onto the lane beside it: one per machine, kept while the board is empty', () => {
    const { g, m, A: rig, B: chem, id } = pair('treasury', 'plague', 2);
    const N = num(id);
    never(chem);
    // no enemy on the board: kept, up to its limit
    for (let i = 0; i < N.kept + 3; i++) payout(g, rig);
    run(g, 0.2);
    expect(tails(g, chem).length).toBe(0);
    expect(chem.ab[16]).toBe(N.kept);
    const e = foe(g, m);
    g.step(DT);
    expect(tails(g, chem).length).toBe(1);
    const z = tails(g, chem)[0];
    const p = g.path.at(dAt(g, m.x, m.y), 0, PT);
    expect(Math.hypot(z.x - p.x, z.y - p.y)).toBeLessThan(0.2); // the lane point nearest the machine
    expect(z.r).toBeCloseTo(chem.s.radius * N.radius_mul, 9);
    expect(z.until - g.time).toBeCloseTo(N.duration, 1);
    expect(z.dps).toBe(chem.s.dmg); // its poison at full strength
    expect(chem.ab[16]).toBe(N.kept - 1);
    run(g, 0.5);
    expect(poisoned(g, e)).toBe(true);
    expect(e.poison).toBeCloseTo(chem.s.dmg, 6);
    expect(e.poisonSrc as SimTower).toBe(chem);
    expect(e.leached!).toBeGreaterThan(0); // a pool of the Chem like any other: enemies in it drip
    // kept ones are poured one after another: as the pool dries, the next
    run(g, N.duration - 0.6);
    expect(chem.ab[16]).toBe(N.kept - 1);
    run(g, 0.3);
    expect(chem.ab[16]).toBe(N.kept - 2);
    expect(tails(g, chem).length).toBe(1);
    expect(tails(g, chem)[0]).toBe(z); // the same pool, poured over
    // a payout while enemies are out is poured at once, over the old one
    const born = z.born;
    payout(g, rig);
    run(g, 2 * DT);
    expect(tails(g, chem).length).toBe(1);
    expect(tails(g, chem)[0].born).toBeGreaterThan(born);
    expect(chem.ab[16]).toBe(N.kept - 2);
    expect(chem.cd).toBeGreaterThan(1e8);
    // refunded: the pool goes with it and payouts pour nothing
    expect(g.refundNode(m, id)).toBe(true);
    g.step(DT);
    expect(tails(g, chem).length).toBe(0);
    payout(g, rig);
    run(g, 0.5);
    expect(tails(g, chem).length).toBe(0);
  });

  node(syn('treasury', 'plague', 3), 'Aqua Regia: every Nth tailings pool is golden: wider, faster drip inside the limit, no armour, deaths pay more', () => {
    const { g, m, A: rig, B: chem, id } = pair('treasury', 'plague', 3);
    const N = num(id), L = num(syn('treasury', 'plague', 1)), TL = num(syn('treasury', 'plague', 2));
    never(chem);
    const e = foe(g, m), boss = foe(g, m, 1e9, 'boss', 0.2);
    e.gold = 1000; boss.gold = 1000;
    for (let i = 1; i < N.every_payouts; i++) {
      payout(g, rig);
      run(g, 0.3);
      expect(tails(g, chem)[0].r).toBeCloseTo(chem.s.radius * TL.radius_mul, 9);
      expect(gilded(g, e)).toBe(0);
    }
    payout(g, rig);
    run(g, 0.3);
    const z = tails(g, chem)[0];
    expect(tails(g, chem).length).toBe(1);
    expect(z.r).toBeCloseTo(chem.s.radius * N.radius_mul, 9);
    expect(z.until - g.time).toBeGreaterThan(N.duration - 0.5);
    expect(g.time < e.crackedUntil ? e.cracked : 0).toBeCloseTo(N.cracked, 9);
    expect(gilded(g, e)).toBeCloseTo(N.gilded, 9);
    expect(gilded(g, boss)).toBeCloseTo(N.boss_gilded, 9);
    // the drip: drip_mul times as fast, inside the enemy's lifetime limit
    const l0 = e.leached!, t0 = g.time;
    run(g, 1);
    const rate = (e.leached! - l0) / (g.time - t0);
    expect(rate).toBeGreaterThan(L.per_second * N.drip_mul * 0.8);
    expect(rate).toBeLessThan(L.per_second * N.drip_mul * 1.2);
    run(g, N.duration - 1.5);
    expect(e.leached!).toBeLessThanOrEqual(L.max_share + 1e-9);
    expect(boss.leached!).toBeLessThanOrEqual(L.boss_max_share + 1e-9);
    expect(e.shakePaid).toBeCloseTo(e.leached!, 9); // and it counts toward the x4 on its kill gold
    // the pool dries: the gold lasts `linger` longer, the armour is back
    run(g, 0.4 + N.linger + 0.5);
    expect(tails(g, chem).length).toBe(0);
    expect(gilded(g, e)).toBe(0);
    expect(g.time < e.crackedUntil).toBe(false);
    // the next one is a plain tailings pool again; without the node none is golden
    payout(g, rig);
    run(g, 0.3);
    expect(tails(g, chem)[0].r).toBeCloseTo(chem.s.radius * TL.radius_mul, 9);
    expect(g.refundNode(m, id)).toBe(true);
    for (let i = 0; i < 2 * N.every_payouts; i++) {
      payout(g, rig);
      run(g, 0.3);
      expect(tails(g, chem)[0].r).toBeCloseTo(chem.s.radius * TL.radius_mul, 9);
    }
    expect(gilded(g, e)).toBe(0);
  }, [syn('treasury', 'plague', 1), syn('treasury', 'plague', 2)]);
});

// =====================================================================================================
describe('support synergies: Salvage + Lance', () => {
  const slay = (g: Game, e: SimEnemy): void => { poke(g).ctx.hurt(e, e.hp * 2 + 1, null, F_NOHOOK); };
  /** What a brute pays when it simply dies (the rig's bounty share included). */
  function plainGold(g: Game, m: Machine): number {
    const e = foe(g, m, 1, 'brute', away(g, m, 7));
    const before = g.stats.goldEarned;
    slay(g, e);
    return g.stats.goldEarned - before;
  }

  node(syn('treasury', 'marksman', 2), 'Scrap Slug: a payout casts a slug: the next shot hits twice as hard and its kills are clean; one a shot, a few waiting', () => {
    const { g, m, A: rig, B: lance, id } = pair('treasury', 'marksman', 2);
    const N = num(id), CK = num(syn('treasury', 'marksman', 1));
    never(lance); lance.s.crit = 0;
    const e = foe(g, m), second = foe(g, m, 1e9, 'brute', 0.3);
    const plain = loss(e, () => once(g, lance));
    same(plain, lance.s.dmg);
    payout(g, rig); payout(g, rig);
    expect(lance.ab[11]).toBe(2);
    expect(lance.pips).toBe(2);
    const hp2 = second.hp;
    same(loss(e, () => once(g, lance)), plain * N.damage_mul);
    if (hp2 > second.hp) same(hp2 - second.hp, plain * N.damage_mul); // every hit of that shot
    expect(lance.ab[11]).toBe(1); // one slug per shot
    same(loss(e, () => once(g, lance)), plain * N.damage_mul);
    same(loss(e, () => once(g, lance)), plain);
    for (let i = 0; i < N.kept + 3; i++) payout(g, rig);
    expect(lance.ab[11]).toBe(N.kept); // a few waiting at most
    // every kill of a slug shot is clean whatever health the enemy had; a boss never is
    e.alive = false; second.alive = false;
    const base = plainGold(g, m);
    const worn = (boss: boolean): number => killGold(g, m, lance, (x) => { x.maxHp = 100; x.hp = 100 * CK.health_above * 0.5; x.boss = boss; });
    expect(worn(false) / base).toBeCloseTo(1 + CK.gold_bonus, 6);
    expect(worn(true) / base).toBeCloseTo(1, 6);
    lance.ab[11] = 0;
    expect(worn(false) / base).toBeCloseTo(1, 6); // no slug: a worn enemy is no clean kill
    // refunded: no slugs
    payout(g, rig);
    expect(g.refundNode(m, id)).toBe(true);
    expect(lance.ab[11]).toBe(0);
    payout(g, rig);
    const e3 = foe(g, m);
    same(loss(e3, () => once(g, lance)), plain);
  }, [syn('treasury', 'marksman', 1)]);

  node(syn('treasury', 'marksman', 3), 'Reel-In: every Nth slug is a harpoon: it flies on to the board edge and comes back along its line; its kills pay more', () => {
    // a board spot whose lance can shoot at a lane point A in its range with a lane point B behind it on the
    // same line beyond its range
    const nodes = pairNodes('treasury', 'marksman', 3), id = syn('treasury', 'marksman', 3);
    let found: { dA: number; dB: number } | null = null;
    let g = world(ageOf(nodes)), m = build(g, nodes, 0);
    for (let k = 0; k < 12 && !found; k++) {
      if (k > 0) { g = world(ageOf(nodes)); m = build(g, nodes, k); }
      const range = mod(g, m, 'marksman').s.range;
      for (let dA = 0.5; dA < g.path.len - 0.5 && !found; dA += 0.1) {
        const a = g.path.at(dA, 0, { ...PT }), la = Math.hypot(a.x - m.x, a.y - m.y);
        if (la > range * 0.6 || la < 0.8) continue;
        const ux = (a.x - m.x) / la, uy = (a.y - m.y) / la;
        for (let dB = 0.5; dB < g.path.len - 0.5; dB += 0.05) {
          const b = g.path.at(dB, 0, { ...PT });
          const along = (b.x - m.x) * ux + (b.y - m.y) * uy, off = Math.abs((b.x - m.x) * uy - (b.y - m.y) * ux);
          if (along > range + 0.6 && off < 0.03) { found = { dA, dB }; break; }
        }
      }
    }
    expect(found).not.toBe(null);
    const rig = mod(g, m, 'treasury'), lance = mod(g, m, 'marksman');
    const N = num(id), SL = num(syn('treasury', 'marksman', 2));
    never(lance); lance.s.crit = 0;
    const a = foeAt(g, found!.dA), b = foeAt(g, found!.dB);
    expect(dist(b, m)).toBeGreaterThan(lance.s.range + 0.3);
    const dmg = lance.s.dmg, slug = dmg * SL.damage_mul;
    for (let i = 0; i < N.every_slugs; i++) payout(g, rig);
    // the slugs before it are plain slugs: the shot ends at its range
    for (let i = 1; i < N.every_slugs; i++) {
      same(loss(a, () => once(g, lance)), slug);
      run(g, N.return_delay + 0.2);
      expect(b.hp).toBe(b.maxHp);
    }
    // the harpoon: on to the edge of the board ...
    const hpA = a.hp;
    once(g, lance);
    same(hpA - a.hp, slug);
    same(b.maxHp - b.hp, slug);
    expect(lance.ab[11]).toBe(0);
    // ... and return_delay later back along the same line, everything on it once more at full slug damage
    run(g, N.return_delay - 0.1);
    same(hpA - a.hp, slug);
    const base = plainGold(g, m);
    const prize = foeAt(g, found!.dA, 1); // an enemy the way back kills: a clean kill that pays gold_bonus
    const before = g.stats.goldEarned;
    run(g, 0.2);
    same(hpA - a.hp, slug * (1 + N.return_damage));
    same(b.maxHp - b.hp, slug * (1 + N.return_damage));
    expect(prize.alive).toBe(false);
    expect((g.stats.goldEarned - before) / base).toBeCloseTo(1 + N.gold_bonus, 6);
    expect(lance.cd).toBeGreaterThan(1e8);
    // it never returns twice, and the shot after it is a plain one
    run(g, 2);
    same(hpA - a.hp, slug * (1 + N.return_damage));
    same(loss(a, () => once(g, lance)), dmg);
    // a harpoon's own kill on the way out pays gold_bonus too
    for (let i = 0; i < N.every_slugs; i++) payout(g, rig);
    for (let i = 1; i < N.every_slugs; i++) once(g, lance);
    const out = foeAt(g, found!.dB, 1);
    const g1 = g.stats.goldEarned;
    once(g, lance);
    expect(out.alive).toBe(false);
    expect((g.stats.goldEarned - g1) / base).toBeCloseTo(1 + N.gold_bonus, 6);
    run(g, 1);
    // refunded: the third slug is a slug like the others
    expect(g.refundNode(m, id)).toBe(true);
    const hpB = b.hp;
    for (let i = 0; i < 2 * N.every_slugs; i++) { payout(g, rig); same(loss(a, () => once(g, lance)), slug); run(g, N.return_delay + 0.2); }
    expect(b.hp).toBe(hpB);
  }, [syn('treasury', 'marksman', 1), syn('treasury', 'marksman', 2)]);
});

// =====================================================================================================
// Command pairs: the machine under test (m) and machines around it that carry its Command's boost.
/** A free building tile whose centre `ok` accepts, or null. */
function tileWhere(g: Game, ok: (x: number, y: number) => boolean): { c: number; r: number } | null {
  for (let r = 0; r < 14; r++) for (let c = 0; c < COLS; c++) if (g.canBuild(c, r) && ok(c + 0.5, r + 0.5)) return { c, r };
  return null;
}
/** One weapon machine on every free tile inside `reach` of m; the weapons (they carry the boost of m's Command). */
function ring(g: Game, m: Machine, reach: number, f: TowerId): SimTower[] {
  const out: SimTower[] = [];
  for (;;) {
    const at = tileWhere(g, (x, y) => Math.hypot(x - m.x, y - m.y) <= reach + 1e-9);
    if (!at) return out;
    out.push(neighbour(g, m, f, at).w);
  }
}
/** A tile for a neighbour inside `reach` of m and a lane point P that `near` (its distance from that tile) and
 *  `far` (its distance from m) accept: an enemy at P stands near the neighbour and away from m. */
function outpost(g: Game, m: Machine, reach: number, near: (d: number) => boolean, far: (d: number) => boolean): { at: { c: number; r: number }; d: number } {
  for (let d = 0.5; d < g.path.len - 0.5; d += 0.1) {
    const p = g.path.at(d, 0, { ...PT });
    if (!far(Math.hypot(p.x - m.x, p.y - m.y))) continue;
    const at = tileWhere(g, (x, y) => Math.hypot(x - m.x, y - m.y) <= reach + 1e-9 && near(Math.hypot(x - p.x, y - p.y)));
    if (at) return { at, d };
  }
  throw new Error('no outpost on this board');
}

describe('support synergies: Command + Arc', () => {
  node(syn('rally', 'storm', 2), 'Induction: every Nth hit of the weapons it boosts gives its Arc a free strike at normal damage: one a second, it waits for a target', () => {
    const { g, m, A: cmd, B: arc, id } = pair('rally', 'storm', 2);
    const N = num(id);
    never(arc); arc.s.crit = 0;
    const { nm, w: gun } = neighbour(g, m, 'shooter');
    expect(gun.boostSrc).toBe(cmd.id);
    expect(gun.borrow & BORROW_PAIR).toBe(BORROW_PAIR);
    const e = foe(g, nm);
    expect(dist(e, m)).toBeLessThan(arc.s.range);
    // the gun's hits are counted
    for (let i = 0; i < N.every_hits - 1; i++) once(g, gun);
    expect(arc.ab[13]).toBe(N.every_hits - 1);
    expect(arc.dealt).toBe(0);
    once(g, gun);
    g.step(DT);
    same(arc.dealt, arc.s.dmg); // one free strike on its own target, at its normal damage
    expect(arc.cd).toBeGreaterThan(1e8);
    expect(arc.ab[13]).toBe(0); // and a free strike's own hits are not counted
    // its own strikes count
    once(g, arc);
    expect(arc.ab[13]).toBe(1);
    // at most max_per_s a second
    const d0 = arc.dealt, t0 = g.time;
    gun.s.rate = 60; gun.cd = 0;
    run(g, 3);
    never(gun);
    const strikes = Math.round((arc.dealt - d0) / arc.s.dmg);
    expect(strikes).toBeGreaterThanOrEqual(2);
    expect(strikes).toBeLessThanOrEqual(Math.floor((g.time - t0) * N.max_per_s) + 1);
    // nothing in the Arc's range: the count waits at its top
    run(g, 1.1 / N.max_per_s);
    e.alive = false;
    const out = foe(g, nm, 1e9, 'brute', away(g, nm, 0.1));
    const farGun = neighbour(g, m, 'shooter', outpost(g, m, cmd.s.range, (d) => d < 2, (d) => d > arc.s.range + 0.6).at).w;
    out.alive = false;
    const lone = foeAt(g, outpost(g, m, cmd.s.range, (d) => d < 2, (d) => d > arc.s.range + 0.6).d);
    expect(dist(lone, m)).toBeGreaterThan(arc.s.range);
    arc.ab[13] = 0;
    const d1 = arc.dealt;
    for (let i = 0; i < N.every_hits + 10; i++) once(g, farGun);
    expect(lone.hp).toBeLessThan(lone.maxHp);
    run(g, 0.5);
    expect(arc.ab[13]).toBe(N.every_hits);
    expect(arc.dealt).toBe(d1);
    const back = foe(g, m);
    run(g, 0.5);
    same(arc.dealt - d1, arc.s.dmg);
    expect(back.hp).toBeLessThan(back.maxHp);
    // refunded: nothing is counted
    expect(g.refundNode(m, id)).toBe(true);
    expect(gun.borrow & BORROW_PAIR).toBe(0);
    for (let i = 0; i < 5; i++) once(g, gun);
    expect(arc.ab[13]).toBe(0);
  });

  node(syn('rally', 'storm', 3), 'Grid Strike: every Nth strike a chain also starts from each machine in reach on the enemy nearest it; alone, its own chain twice', () => {
    const { g, m, A: cmd, B: arc, id } = pair('rally', 'storm', 3);
    const N = num(id), IN = num(syn('rally', 'storm', 2));
    never(arc); arc.s.crit = 0;
    const dmg = arc.s.dmg;
    const e = foe(g, m);
    // alone: on the Nth strike its own chain is thrown once more
    for (let i = 1; i < N.every; i++) same(loss(e, () => once(g, arc)), dmg);
    same(loss(e, () => once(g, arc)), 2 * dmg);
    same(loss(e, () => once(g, arc)), dmg);
    // a machine in reach, and an enemy near it that the Arc's own chain cannot reach
    const post = outpost(g, m, cmd.s.range, (d) => d < arc.s.range - 0.3, (d) => d > arc.s.range + 1.2);
    neighbour(g, m, 'bombard', post.at);
    const o = foeAt(g, post.d);
    expect(dist(o, e)).toBeGreaterThan(2.5); // (beyond a jump, also a Charged one)
    arc.ab[15] = 0;
    for (let i = 1; i < N.every; i++) { same(loss(e, () => once(g, arc)), dmg); expect(o.hp).toBe(o.maxHp); }
    const hpE = e.hp;
    once(g, arc);
    same(hpE - e.hp, dmg); // no enemy is hit twice by one grid strike
    same(o.maxHp - o.hp, dmg * N.damage); // the chain from the other machine, at its share
    // free strikes count for it (Induction's)
    arc.ab[15] = N.every - 1;
    arc.ab[13] = IN.every_hits;
    const hpO = o.hp;
    run(g, 2 * DT);
    same(hpO - o.hp, dmg * N.damage);
    expect(arc.ab[13]).toBe(0);
    // refunded: plain strikes
    expect(g.refundNode(m, id)).toBe(true);
    const hp = o.hp;
    for (let i = 0; i < 2 * N.every; i++) once(g, arc);
    expect(o.hp).toBe(hp);
  }, [syn('rally', 'storm', 2)]);
});

// =====================================================================================================
describe('support synergies: Command + Cryo', () => {
  node(syn('rally', 'snare', 2), 'Cold Chain: a pulse is repeated around each machine in reach: part of the radius, the full slow, part of the damage, no enemy twice', () => {
    const rec = recorder();
    const { g, m, A: cmd, B: cryo, id } = pair('rally', 'snare', 2, [T('snare.brittle.1')], { fx: rec.fx, sfx: rec.sfx });
    const N = num(id), TRAP = num(syn('rally', 'snare', 1));
    never(cryo); cryo.s.crit = 0;
    const r = cryo.s.range * N.radius;
    const post = outpost(g, m, cmd.s.range, (d) => d < 1.05, (d) => d > cryo.s.range + 0.4);
    const spot = { x: post.at.c + 0.5, y: post.at.r + 0.5 };
    const inField = foe(g, m), relayed = foeToward(g, post.d, spot);
    expect(dist(relayed, spot)).toBeLessThan(r);
    expect(dist(relayed, m)).toBeGreaterThan(cryo.s.range + 0.2);
    // no machine there yet: the pulse stays at home
    once(g, cryo);
    expect(relayed.hp).toBe(relayed.maxHp);
    const own = inField.maxHp - inField.hp; // a pulse's hit (with Brittle's Exposed on it)
    expect(own).toBeGreaterThanOrEqual(cryo.s.dmg);
    neighbour(g, m, 'bombard', post.at);
    run(g, 2);
    const hpIn = inField.hp;
    once(g, cryo);
    same(relayed.maxHp - relayed.hp, own * N.damage);
    expect(relayed.slow).toBeCloseTo(cryo.s.slow * N.slow, 9);
    expect(g.time < relayed.slowUntil).toBe(true);
    expect(g.time < relayed.exposedUntil ? relayed.exposed : 0).toBeGreaterThan(0); // Brittle's Exposed comes with it
    expect(frozen(g, relayed)).toBe(false);
    same(hpIn - inField.hp, own);
    // an enemy in the field and in a relay's reach is hit by one pulse of the round only
    const near2 = neighbour(g, m, 'bombard').nm;
    const both = foeToward(g, laneWhere(g, near2.x, near2.y, (x, y) => Math.hypot(x - near2.x, y - near2.y) < 1.05 && Math.hypot(x - m.x, y - m.y) < cryo.s.range - 0.4), near2);
    expect(dist(both, near2)).toBeLessThan(r);
    expect(dist(both, m)).toBeLessThan(cryo.s.range);
    run(g, 2);
    once(g, cryo);
    same(both.maxHp - both.hp, own);
    both.alive = false;
    // enemies a relay pulse catches count for the Sprung Trap
    const traps = () => rec.calls['ability_' + syn('rally', 'snare', 1)] ?? 0;
    inField.alive = false; relayed.alive = false;
    run(g, TRAP.min_gap + 0.5);
    const n0 = traps();
    for (let i = 0; i < TRAP.enemies - 2; i++) foe(g, m, 1e9, 'mite', (i - 2) * 0.1);
    foeToward(g, post.d, spot, 1e9, 'mite');
    once(g, cryo);
    expect(traps()).toBe(n0); // one short
    run(g, 1);
    foeToward(g, post.d + 0.05, spot, 1e9, 'mite');
    once(g, cryo);
    expect(traps()).toBe(n0 + 1);
    // refunded: the pulse stays at home
    expect(g.refundNode(m, id)).toBe(true);
    const late = foeToward(g, post.d, spot);
    once(g, cryo);
    expect(late.hp).toBe(late.maxHp);
  }, [syn('rally', 'snare', 1)]);

  node(syn('rally', 'snare', 3), 'Zero Hour: a trap sprung on enough enemies freezes them all, calls more free shots, and its cluster hits Frozen harder for a while', () => {
    const rec = recorder();
    const { g, m, A: cmd, B: cryo, id } = pair('rally', 'snare', 3, [], { fx: rec.fx, sfx: rec.sfx });
    const N = num(id), TRAP = num(syn('rally', 'snare', 1));
    never(cryo); cryo.s.crit = 0;
    const { w: gun } = neighbour(g, m, 'shooter');
    expect(gun.boostSrc).toBe(cmd.id);
    const zeros = () => rec.calls['ability_' + id] ?? 0;
    const traps = () => rec.calls['ability_' + syn('rally', 'snare', 1)] ?? 0;
    const fires = (t: SimTower) => rec.events.filter((ev) => ev.t === t && ev.kind === 'fire').length;
    const crowd = (n: number): SimEnemy[] => { const out: SimEnemy[] = []; for (let i = 0; i < n; i++) out.push(foe(g, m, 1e9, 'mite', (i % 8 - 4) * 0.08, (i % 3 - 1) * 0.1)); return out; };
    // a smaller catch springs the plain trap only
    let mob = crowd(N.enemies - 1);
    let f0 = fires(gun);
    once(g, cryo);
    run(g, 2 * DT);
    expect(traps()).toBe(1);
    expect(zeros()).toBe(0);
    expect(fires(gun) - f0).toBe(TRAP.free_shots);
    expect(mob.some((e) => frozen(g, e))).toBe(false);
    for (const e of mob) e.alive = false;
    run(g, TRAP.min_gap + 0.2);
    // enough enemies (a boss counts as the trap counts it): Zero Hour
    mob = crowd(N.enemies - TRAP.boss_counts);
    const boss = foe(g, m, 1e9, 'boss');
    f0 = fires(gun);
    const t0 = g.time;
    once(g, cryo);
    expect(zeros()).toBe(1);
    expect(mob.every((e) => frozen(g, e))).toBe(true);
    expect(mob[0].frozenUntil - g.time).toBeCloseTo(FREEZE_TIME, 1);
    expect(boss.frozenUntil).toBe(0);
    expect(boss.slow).toBeCloseTo(cryo.s.slow, 9); // a boss: the full slow instead
    run(g, 2 * DT);
    expect(fires(gun) - f0).toBe(N.free_shots);
    // for `duration` the weapons it boosts hit Frozen enemies harder
    for (const e of mob) e.alive = false;
    boss.alive = false;
    never(gun);
    /** What the gun's hit takes off an enemy (Frozen or not) that stands alone in front of it. */
    const hit = (ice: boolean): number => {
      const e = foe(g, m);
      if (ice) e.frozenUntil = g.time + 99;
      const v = loss(e, () => once(g, gun));
      e.alive = false;
      return v;
    };
    const plain = hit(false);
    same(plain, gun.s.dmg);
    same(hit(true), plain * N.frozen_mul);
    run(g, N.duration);
    same(hit(true), plain);
    // at most one every min_gap: a big catch inside it springs the plain trap
    run(g, TRAP.min_gap);
    expect(g.time - t0).toBeLessThan(N.min_gap);
    mob = crowd(N.enemies + 2);
    once(g, cryo);
    expect(traps()).toBe(3);
    expect(zeros()).toBe(1);
    for (const e of mob) e.alive = false;
    // refunded: no more
    run(g, N.min_gap);
    expect(g.refundNode(m, id)).toBe(true);
    mob = crowd(N.enemies + 2);
    once(g, cryo);
    expect(zeros()).toBe(1);
    expect(mob.some((e) => frozen(g, e))).toBe(false);
  }, [syn('rally', 'snare', 1)]);
});

// =====================================================================================================
describe('support synergies: Command + Chem', () => {
  node(syn('rally', 'plague', 2), 'Mop-Up: a Poisoned enemy with little health left dies when a weapon it boosts hits it, or at a tick of its own poison; never a boss', () => {
    const { g, m, A: cmd, B: chem, id } = pair('rally', 'plague', 2);
    const N = num(id);
    never(chem);
    const { nm, w: gun } = neighbour(g, m, 'shooter');
    expect(gun.boostSrc).toBe(cmd.id);
    const D = gun.s.dmg;
    /** An enemy that has `left` x the gun's hit of health left after the gun's hit, out of `max` x. */
    const worn = (max: number, left: number, sick: boolean, boss = false): SimEnemy => {
      const e = foe(g, nm, D * max);
      e.hp = D * (left + 1); e.boss = boss;
      if (sick) envenom(g, e, null);
      once(g, gun);
      return e;
    };
    const kills = gun.kills;
    expect(worn(20, 1.3, true).alive).toBe(false); // 6.5% left: it dies, and the kill is the gun's
    expect(gun.kills).toBe(kills + 1);
    const healthy = worn(20, 1.3, false); // not Poisoned
    expect(healthy.alive).toBe(true);
    healthy.alive = false;
    const boss = worn(20, 1.3, true, true); // never a boss
    expect(boss.alive).toBe(true);
    boss.alive = false;
    const above = worn(20, 20 * N.health_below + 0.2, true); // above the mark
    expect(above.alive).toBe(true);
    above.alive = false;
    const big = worn(1000, PCT_HIT_MUL + 1, true); // (as Culling: never more than a few of its own hits left)
    expect(big.alive).toBe(true);
    big.alive = false;
    // the poison ticks of its own Chem count as hits
    const P = chem.s.dmg;
    const e = foe(g, m, P * 20);
    e.hp = P * 20 * N.health_below * 0.9;
    envenom(g, e, chem, P);
    const ck = chem.kills;
    g.step(DT);
    expect(e.alive).toBe(false);
    expect(chem.kills).toBe(ck + 1);
    // refunded: no more
    expect(g.refundNode(m, id)).toBe(true);
    const later = worn(20, 1.3, true);
    expect(later.alive).toBe(true);
    const e2 = foe(g, m, P * 20);
    e2.hp = P * 20 * N.health_below * 0.9;
    envenom(g, e2, chem, P);
    g.step(DT);
    expect(e2.alive).toBe(true);
  });

  node(syn('rally', 'plague', 3), 'Gas Mains: every machine in reach stands in a cloud of its poison, and the hits of the weapons it boosts poison', () => {
    const { g, m, A: cmd, B: chem, id } = pair('rally', 'plague', 3);
    const N = num(id);
    never(chem);
    const clouds = () => zonesOf(g, chem, 'miasma');
    expect(clouds().length).toBe(1); // its own machine
    expect(clouds()[0].r).toBeCloseTo(N.cloud_radius, 9);
    const post = outpost(g, m, cmd.s.range, (d) => d < N.cloud_radius + 0.05, (d) => d > N.cloud_radius + 1);
    const { nm, w: gun } = neighbour(g, m, 'shooter', post.at);
    expect(gun.boostSrc).toBe(cmd.id);
    expect(clouds().length).toBe(2);
    expect(clouds().some((z) => z.x === nm.x && z.y === nm.y)).toBe(true);
    // an enemy in the other machine's cloud is Poisoned with the Chem's own poison
    const e = foeToward(g, post.d, nm);
    expect(dist(e, nm)).toBeLessThan(N.cloud_radius);
    run(g, 0.6);
    expect(poisoned(g, e)).toBe(true);
    expect(e.poison).toBeCloseTo(chem.s.dmg * N.cloud_share, 6);
    expect(e.poisonSrc as SimTower).toBe(chem);
    e.alive = false;
    // coated rounds: a hit of a weapon it boosts poisons, wherever the enemy stands
    const out = foeAt(g, laneWhere(g, nm.x, nm.y, (x, y) => Math.hypot(x - nm.x, y - nm.y) > N.cloud_radius + 0.6 && Math.hypot(x - nm.x, y - nm.y) < gun.s.range - 0.2 && Math.hypot(x - m.x, y - m.y) > N.cloud_radius + 0.6));
    run(g, 0.6);
    expect(poisoned(g, out)).toBe(false);
    once(g, gun);
    expect(out.poison).toBeCloseTo(chem.s.dmg * N.hit_share, 6);
    expect(out.poisonUntil - g.time).toBeCloseTo(N.hit_time, 1);
    expect(out.poisonSrc as SimTower).toBe(chem);
    // the machine goes: its cloud goes
    g.sellMachine(nm);
    g.step(DT);
    expect(clouds().length).toBe(1);
    // refunded: no clouds, plain rounds
    const { w: gun2 } = neighbour(g, m, 'shooter');
    expect(clouds().length).toBe(2);
    expect(g.refundNode(m, id)).toBe(true);
    g.step(DT);
    expect(clouds().length).toBe(0);
    const fresh = foe(g, m, 1e9, 'brute', away(g, m, 1.6));
    out.alive = false;
    if (dist(fresh, gun2) < gun2.s.range) { once(g, gun2); expect(fresh.hp).toBeLessThan(fresh.maxHp); expect(poisoned(g, fresh)).toBe(false); }
  });
});

// =====================================================================================================
describe('support synergies: Command + Mortar', () => {
  node(syn('rally', 'bombard', 2), 'Spotting Net: the mortar may shell what stands near a machine in reach, and a kill a spotter saw calls a follow-up shell', () => {
    const { g, m, A: cmd, B: mortar, id } = pair('rally', 'bombard', 2);
    const N = num(id), FU = num(syn('rally', 'bombard', 1));
    never(mortar); mortar.s.crit = 0;
    const range0 = mortar.s.range;
    const post = outpost(g, m, cmd.s.range, (d) => d < N.spot_radius - 0.3, (d) => d > mortar.s.range + 0.3);
    const far = foeAt(g, post.d);
    // out of its own range and no spotter there: it has nothing to shoot at
    once(g, mortar);
    expect(flying(g, mortar).length).toBe(0);
    const { nm, w: gun } = neighbour(g, m, 'shooter', post.at);
    expect(gun.boostSrc).toBe(cmd.id);
    expect(mortar.spot).toBeInstanceOf(Int32Array);
    expect(mortar.s.range).toBe(range0); // its own range is unchanged
    once(g, mortar);
    expect(flying(g, mortar).length).toBe(1);
    run(g, SHELL_FLIGHT + 0.1);
    same(far.maxHp - far.hp, mortar.s.dmg);
    // an enemy inside its own range is picked once (not through the net as well)
    const home = foe(g, m);
    far.alive = false;
    once(g, mortar);
    expect(flying(g, mortar).length).toBe(1);
    run(g, SHELL_FLIGHT + 0.1);
    home.alive = false;
    // a kill a spotter saw calls a follow-up shell: Follow-Up's shell, through its one-a-second gate
    run(g, 1 / FU.max_per_s);
    const victim = foeAt(g, post.d, 1);
    expect(dist(victim, nm)).toBeLessThan(gun.s.range);
    expect(dist(victim, m)).toBeGreaterThan(mortar.s.range);
    once(g, gun);
    expect(victim.alive).toBe(false);
    expect(flying(g, mortar).length).toBe(1);
    expect(flying(g, mortar)[0].dmg).toBeCloseTo(mortar.s.dmg * FU.damage, 6);
    expect(mortar.cd).toBeGreaterThan(1e8);
    const again = foeAt(g, post.d, 1);
    once(g, gun);
    expect(again.alive).toBe(false);
    expect(flying(g, mortar).length).toBe(1); // inside the same second: none
    run(g, 1 / FU.max_per_s + 0.2);
    // a kill out of its range that no spotter saw calls none
    const lost = foe(g, m, 1, 'brute', away(g, m, Math.max(mortar.s.range, cmd.s.range + N.spot_radius) + 2));
    expect(dist(lost, nm)).toBeGreaterThan(N.spot_radius + 1.5);
    poke(g).ctx.hurt(lost, 10, gun, F_NOHOOK);
    expect(lost.alive).toBe(false);
    expect(flying(g, mortar).length).toBe(0);
    // the spotter goes: so does its part of the net
    g.sellMachine(nm);
    expect(mortar.spot ?? null).toBe(null);
    const late = foeAt(g, post.d);
    once(g, mortar);
    expect(flying(g, mortar).length).toBe(0);
    // refunded with a spotter in place: its own range only
    neighbour(g, m, 'shooter', post.at);
    expect(mortar.spot).toBeInstanceOf(Int32Array);
    expect(g.refundNode(m, id)).toBe(true);
    expect(mortar.spot ?? null).toBe(null);
    once(g, mortar);
    expect(flying(g, mortar).length).toBe(0);
    expect(late.hp).toBe(late.maxHp);
  }, [syn('rally', 'bombard', 1)]);

  node(syn('rally', 'bombard', 3), 'Time on Target: with every Nth shot one more shell lands on the target of each other weapon it boosts; alone, on its own', () => {
    const { g, m, A: cmd, B: mortar, id } = pair('rally', 'bombard', 3);
    const N = num(id), FU = num(syn('rally', 'bombard', 1));
    never(mortar); mortar.s.crit = 0;
    const e = foe(g, m);
    const volley = (): void => { for (let i = 1; i < N.every; i++) { once(g, mortar); expect(flying(g, mortar).length).toBe(1); run(g, SHELL_FLIGHT + 0.1); } };
    // alone: the Nth shell lands twice
    volley();
    let hp = e.hp;
    once(g, mortar);
    expect(flying(g, mortar).length).toBe(2);
    run(g, SHELL_FLIGHT + 0.1);
    same(hp - e.hp, mortar.s.dmg * (1 + N.damage));
    // a weapon it boosts with a target of its own: the extra shell lands there, at the same moment
    const { w: gun } = neighbour(g, m, 'shooter');
    expect(gun.boostSrc).toBe(cmd.id);
    const other = foe(g, m, 1e9, 'brute', away(g, m, mortar.s.range + 1.2));
    expect(dist(other, m)).toBeGreaterThan(mortar.s.range); // wherever that target is
    gun.aim = other;
    volley();
    hp = e.hp;
    once(g, mortar);
    const fl = flying(g, mortar);
    expect(fl.length).toBe(2);
    expect(fl[1].aim as SimEnemy).toBe(other);
    expect(fl[1].dmg).toBeCloseTo(mortar.s.dmg * N.damage, 6);
    expect(fl[1].t0 + fl[1].dur).toBeCloseTo(fl[0].t0 + fl[0].dur, 9);
    expect(mortar.cd).toBeGreaterThan(1e8);
    run(g, SHELL_FLIGHT + 0.1);
    same(hp - e.hp, mortar.s.dmg);
    same(other.maxHp - other.hp, mortar.s.dmg * N.damage);
    // a kill of the mortar calls a follow-up shell (Follow-Up); a kill of the extra shell calls none
    run(g, 1 / FU.max_per_s);
    const weak = foe(g, m, 1, 'mite', 0.2);
    once(g, mortar);
    run(g, SHELL_FLIGHT + 2 * DT);
    expect(weak.alive).toBe(false);
    expect(flying(g, mortar).length).toBe(1); // (the follow-up)
    run(g, 1 / FU.max_per_s + SHELL_FLIGHT);
    mortar.ab[20] = N.every - 1; // (the next shot is the Nth)
    const prey = foe(g, m, 1, 'mite', 1.6);
    expect(dist(prey, m)).toBeLessThan(mortar.s.range);
    expect(dist(prey, e)).toBeGreaterThan(mortar.s.radius + 0.3);
    gun.aim = prey;
    once(g, mortar);
    expect(flying(g, mortar).length).toBe(2);
    run(g, SHELL_FLIGHT + 2 * DT);
    expect(prey.alive).toBe(false);
    expect(flying(g, mortar).length).toBe(0);
    // `shells` at most, however many weapons it boosts
    const guns = ring(g, m, cmd.s.range, 'shooter');
    expect(guns.length + 1).toBeGreaterThan(N.shells);
    for (const x of guns) { expect(x.boostSrc).toBe(cmd.id); x.aim = other; }
    gun.aim = other;
    run(g, 1 / FU.max_per_s);
    mortar.ab[20] = N.every - 1;
    once(g, mortar);
    expect(flying(g, mortar).length).toBe(1 + N.shells);
    run(g, SHELL_FLIGHT + 0.1);
    // refunded: the Nth shot is one shell
    expect(g.refundNode(m, id)).toBe(true);
    gun.aim = other;
    for (let i = 0; i < 2 * N.every; i++) { once(g, mortar); expect(flying(g, mortar).length).toBe(1); run(g, SHELL_FLIGHT + 0.1); }
  }, [syn('rally', 'bombard', 1)]);
});

// =====================================================================================================
describe('support synergies: Command + Lance', () => {
  node(syn('rally', 'marksman', 2), 'Indirect Fire: a weapon it boosts with nothing in range fires at what the lance has just hit, at a share of its damage', () => {
    const { g, m, A: cmd, B: lance, id } = pair('rally', 'marksman', 2);
    const N = num(id);
    never(lance); lance.s.crit = 0;
    const { nm, w: gun } = neighbour(g, m, 'shooter');
    expect(gun.boostSrc).toBe(cmd.id);
    expect(gun.borrow & BORROW_FAR).toBe(BORROW_FAR);
    expect(lance.borrow & BORROW_FAR).toBe(0); // the lance itself gains nothing
    const far = foe(g, m, 1e9, 'brute', away(g, m, gun.s.range + 1.6));
    expect(dist(far, nm)).toBeGreaterThan(gun.s.range + 0.5);
    expect(dist(far, m)).toBeLessThan(lance.s.range);
    // not spotted: the gun has nothing to shoot at
    once(g, gun);
    expect(gun.dealt).toBe(0);
    once(g, lance);
    expect(far.hp).toBeLessThan(far.maxHp);
    const t0 = g.time;
    once(g, gun); // however far away it is
    same(gun.dealt, gun.s.dmg * N.damage);
    expect(gun.dynDmg).toBe(1);
    expect(gun.aim as SimEnemy).toBe(far);
    // an enemy in its own range: it shoots that one, at its full damage
    const near = foe(g, nm);
    let d0 = gun.dealt;
    once(g, gun);
    same(gun.dealt - d0, gun.s.dmg);
    expect(gun.aim as SimEnemy).toBe(near);
    near.alive = false;
    // a mortar's shell flies there at the same share; a Cryo does not answer
    const { w: mortar } = neighbour(g, m, 'bombard');
    const { w: cryo } = neighbour(g, m, 'snare');
    expect(cryo.borrow & BORROW_FAR).toBe(0);
    expect(dist(far, mortar)).toBeGreaterThan(mortar.s.range);
    once(g, mortar);
    expect(flying(g, mortar).length).toBe(1);
    expect(flying(g, mortar)[0].dmg).toBeCloseTo(mortar.s.dmg * N.damage, 6);
    once(g, cryo);
    expect(cryo.dealt).toBe(0);
    // spotted for a while only
    run(g, N.spotted + 0.5 - (g.time - t0));
    d0 = gun.dealt;
    once(g, gun);
    expect(gun.dealt).toBe(d0);
    // refunded: no more
    once(g, lance);
    once(g, gun);
    expect(gun.dealt).toBeGreaterThan(d0);
    expect(g.refundNode(m, id)).toBe(true);
    expect(gun.borrow & BORROW_FAR).toBe(0);
    once(g, lance);
    d0 = gun.dealt;
    once(g, gun);
    expect(gun.dealt).toBe(d0);
  });

  node(syn('rally', 'marksman', 3), 'Full Battery: on every Nth shot the machines in reach fire full lances instead of thin beams; the copies are no shots', () => {
    const rec = recorder();
    const { g, m, B: lance, id } = pair('rally', 'marksman', 3, [], { fx: rec.fx, sfx: rec.sfx });
    const N = num(id), CV = num(syn('rally', 'marksman', 1));
    never(lance); lance.s.crit = 0;
    const e = foe(g, m);
    const thin = () => rec.calls['ability_' + syn('rally', 'marksman', 1)] ?? 0;
    const full = () => rec.calls['ability_' + id] ?? 0;
    const dmg = lance.s.dmg;
    // alone: Converge's own late beam on every shot, the Nth like the others
    for (let i = 0; i < N.every; i++) { const hp = e.hp; once(g, lance); run(g, 0.5); same(hp - e.hp, dmg * (1 + CV.damage)); }
    expect(full()).toBe(0);
    // machines all around it: more than the full lances it may call
    const around = ring(g, m, mod(g, m, 'rally').s.range, 'bombard').length;
    expect(around).toBeGreaterThan(N.machines);
    const k = Math.min(around, N.machines), beams = Math.min(around, CV.machines);
    expect(lance.ab[11]).toBe(0);
    for (let i = 1; i < N.every; i++) {
      const hp = e.hp, th = thin();
      once(g, lance);
      run(g, 0.5);
      same(hp - e.hp, dmg); // (a thin beam passes over the enemy the lance itself has hit)
      expect(thin() - th).toBe(beams);
    }
    const hp = e.hp, th = thin();
    once(g, lance);
    expect(thin()).toBe(th); // this time no thin beams:
    expect(full()).toBe(k); // a full lance from each, with its own hits
    same(hp - e.hp, dmg * (1 + k * N.damage));
    expect(lance.aim as SimEnemy).toBe(e);
    expect(lance.ab[11]).toBe(0); // the copies are no shots: the count did not move
    expect(lance.cd).toBeGreaterThan(1e8);
    run(g, 0.5);
    same(hp - e.hp, dmg * (1 + k * N.damage));
    // refunded: thin beams on every shot
    expect(g.refundNode(m, id)).toBe(true);
    for (let i = 0; i < 2 * N.every; i++) {
      const h = e.hp, t = thin();
      once(g, lance);
      run(g, 0.5);
      same(h - e.hp, dmg);
      expect(thin() - t).toBe(beams);
    }
    expect(full()).toBe(k);
  }, [syn('rally', 'marksman', 1)]);
});

// =====================================================================================================
describe('support synergies: with the weapons\' own tiers', () => {
  const gild = (g: Game, e: SimEnemy, v = 0.01): void => { e.gilded = v; e.gildedUntil = g.time + 99; };
  const tierNum = (id: string, key: string): number => (TIERS as unknown as Record<string, { numbers: Record<string, number> }>)[id].numbers[key];

  node(syn('treasury', 'storm', 3), 'Lodestrike and Ground Fault deal the Arc\'s normal damage: Thunderclap\'s multiplier does not apply', () => {
    const { g, m, A: rig, B: arc, id } = pair('treasury', 'storm', 3, [T('storm.thunder.1')]);
    const N = num(id), GF = num(syn('treasury', 'storm', 2));
    never(arc); arc.s.crit = 0;
    const normal = arc.s.dmg / tierNum('storm.thunder.1', 'damage_mul');
    expect(normal).toBeLessThan(arc.s.dmg);
    const a = foe(g, m, 1e9, 'brute', away(g, m, 6));
    gild(g, a);
    for (let i = 0; i < N.every_payouts; i++) payout(g, rig);
    run(g, 2 * DT);
    same(a.maxHp - a.hp, normal * N.damage);
    a.alive = false;
    const b = foe(g, m), c = foe(g, m, 1e9, 'brute', 0.5);
    gild(g, b);
    poke(g).ctx.hurt(b, b.hp * 2 + 1, null, F_NOHOOK);
    g.step(DT);
    same(c.maxHp - c.hp, normal * GF.damage);
  }, [syn('treasury', 'storm', 2)]);

  node(syn('rally', 'storm', 2), 'Induction\'s free strike is at the Arc\'s normal damage with Thunderclap too', () => {
    const { g, m, B: arc, id } = pair('rally', 'storm', 2, [T('storm.thunder.1')]);
    const N = num(id);
    never(arc); arc.s.crit = 0;
    const e = foe(g, m);
    arc.ab[13] = N.every_hits;
    run(g, 2 * DT);
    same(e.maxHp - e.hp, arc.s.dmg / tierNum('storm.thunder.1', 'damage_mul'));
  });

  node(syn('rally', 'snare', 3), 'Zero Hour\'s double on Frozen enemies does not multiply with Shatter\'s: the stronger of the two counts', () => {
    const { g, m, A: cmd, B: cryo } = pair('rally', 'snare', 3, [T('snare.frost.1'), T('snare.frost.2'), T('snare.frost.3')]);
    const N = num(syn('rally', 'snare', 3));
    never(cryo);
    const { w: gun } = neighbour(g, m, 'shooter');
    const hit = (zero: boolean): number => {
      const e = foe(g, m);
      expect(dist(e, m)).toBeLessThan(cryo.s.range); // in the Shatter field
      e.frozenUntil = g.time + 99;
      run(g, 0.5); // (the field marks what is Frozen in it)
      cmd.ab[15] = zero ? g.time + 9 : 0;
      const v = loss(e, () => once(g, gun));
      e.alive = false;
      return v;
    };
    const shatter = hit(false) / gun.s.dmg, both = hit(true) / gun.s.dmg;
    expect(shatter).toBeCloseTo(tierNum('snare.frost.3', 'damage_mul'), 6);
    expect(both).toBeCloseTo(Math.max(tierNum('snare.frost.3', 'damage_mul'), N.frozen_mul), 6);
  }, [syn('rally', 'snare', 1)]);

  node(syn('rally', 'snare', 2), 'Cold Chain carries Undertow\'s shove to its relay pulses, inside the shared budget', () => {
    const { g, m, A: cmd, B: cryo } = pair('rally', 'snare', 2, [T('snare.tide.1')]);
    never(cryo);
    const post = outpost(g, m, cmd.s.range, (d) => d < 1.05, (d) => d > cryo.s.range + 0.4);
    const spot = { x: post.at.c + 0.5, y: post.at.r + 0.5 };
    neighbour(g, m, 'bombard', post.at);
    foe(g, m);
    const relayed = foeToward(g, post.d, spot);
    const d0 = relayed.d;
    once(g, cryo);
    expect(relayed.pushed).toBeGreaterThan(0);
    expect(relayed.pushed).toBeLessThanOrEqual(tierNum('snare.tide.1', 'push') + 1e-9);
    expect(relayed.d).toBeLessThan(d0);
  }, [syn('rally', 'snare', 1)]);

  node(syn('rally', 'plague', 3), 'Gas Mains: a Chem with Miasma keeps that cloud on its own machine; the others get theirs', () => {
    const { g, m, B: chem } = pair('rally', 'plague', 3, [T('plague.corrosion.1'), T('plague.corrosion.2'), T('plague.corrosion.3'), T('plague.corrosion.4')]);
    const gas = () => zonesOf(g, chem, 'miasma').filter((z) => z.d === -7);
    expect(zonesOf(g, chem, 'miasma').length).toBe(1); // its Miasma
    expect(gas().length).toBe(0);
    const { nm } = neighbour(g, m, 'shooter');
    expect(gas().length).toBe(1);
    expect(gas()[0].x).toBe(nm.x);
  });

  node(syn('treasury', 'marksman', 2), 'Scrap Slug: a held Sweep is one shot and fires one slug', () => {
    // (Sweep sits in the last column: the machine owns all three ranks)
    const { g, m, A: rig, B: lance } = pair('treasury', 'marksman', 3, [T('marksman.painter.1'), T('marksman.painter.2'), T('marksman.painter.3'), T('marksman.painter.4'), T('marksman.painter.5')]);
    never(lance);
    foe(g, m); foe(g, m, 1e9, 'brute', 0.8); foe(g, m, 1e9, 'brute', -0.8);
    for (let i = 0; i < 3; i++) payout(g, rig);
    once(g, lance);
    expect(lance.ab[11]).toBe(2);
    run(g, 1); // its later beams
    expect(lance.ab[11]).toBe(2);
    once(g, lance);
    run(g, 1);
    expect(lance.ab[11]).toBe(1);
  }, [syn('treasury', 'marksman', 1), syn('treasury', 'marksman', 3)]);

  node(syn('treasury', 'marksman', 3), 'Reel-In with Horizon: the beam is at the edge already; the harpoon still comes back once', () => {
    const { g, m, A: rig, B: lance, id } = pair('treasury', 'marksman', 3, [T('marksman.lance.1')]);
    const N = num(id), SL = num(syn('treasury', 'marksman', 2));
    never(lance); lance.s.crit = 0;
    const e = foe(g, m);
    for (let i = 0; i < N.every_slugs; i++) payout(g, rig);
    const slug = lance.s.dmg * SL.damage_mul;
    for (let i = 1; i < N.every_slugs; i++) { same(loss(e, () => once(g, lance)), slug); run(g, N.return_delay + 0.2); }
    same(loss(e, () => { once(g, lance); run(g, N.return_delay + 0.2); }), slug * (1 + N.return_damage));
    same(loss(e, () => run(g, 1)), 0);
  }, [syn('treasury', 'marksman', 1), syn('treasury', 'marksman', 2)]);

  node(syn('rally', 'marksman', 2), 'Indirect Fire: another machine\'s lance reaches a spotted enemy beyond its range, with or without tiers', () => {
    const { g, m, B: lance, id } = pair('rally', 'marksman', 2, [T('marksman.painter.1'), T('marksman.painter.2')]); // (Long Watch: it sees the whole board)
    const N = num(id);
    never(lance);
    const plain = neighbour(g, m, 'marksman').w;
    const tiered = mod(g, build(g, [S('marksman', 0), S('marksman', 1), T('marksman.executioner.1')], 0, beside(g, m)), 'marksman');
    never(tiered); tiered.s.crit = 0;
    for (const w of [plain, tiered]) expect(w.borrow & BORROW_FAR).toBe(BORROW_FAR);
    const far = foe(g, m, 1e9, 'brute', away(g, m, Math.max(plain.s.range, tiered.s.range) + 1.5));
    for (const w of [plain, tiered]) expect(dist(far, w)).toBeGreaterThan(w.s.range + 0.3);
    once(g, plain);
    expect(plain.dealt).toBe(0);
    once(g, lance);
    expect(far.hp).toBeLessThan(far.maxHp);
    const exp = g.time < far.exposedUntil ? 1 + far.exposed : 1; // (Paint)
    for (const w of [plain, tiered]) {
      once(g, w);
      same(w.dealt, w.s.dmg * N.damage * exp);
      expect(w.dynDmg).toBe(1);
    }
  });
});

// =====================================================================================================
describe('support synergies: whole boards', () => {
  const IDS = Object.keys(SPECS_SUPPORT);
  const PAIRS: [TowerId, TowerId][] = [];
  for (const id of IDS) { const d = SYNERGIES.find((x) => x.id === id)!; if (d.rank === 3) PAIRS.push([d.a, d.b]); }
  const PLAIN: TowerId[] = ['shooter', 'bombard', 'storm', 'marksman', 'shooter', 'plague'];

  /** A fixed-seed board: one machine per pair of this file with all three ranks, plain weapons among them (so
   *  that every Command has machines in its reach), waves running. `anvils`: enemies that stand in front of
   *  every machine and never die, so that every weapon fights whatever the waves' strength is this week;
   *  `crowd`: that many more of them along the whole lane. */
  function board(seed: number, withNodes = true, opts: GameOptions = {}, more = 0, anvils = true, crowd = 0): Game {
    const g = new Game({ seed, clock: CLOCK_MASTERY, ...opts });
    poke(g).gold = 1e12; poke(g).lives = 1e9; poke(g).worldAge = 5; poke(g).wave = 100;
    let k = 0;
    const one = (a: TowerId, b: TowerId): void => {
      const nodes = pairNodes(a, b, 3);
      const m = build(g, withNodes ? nodes : nodes.filter((n) => !n.startsWith('syn:')), k++);
      if (anvils && b === 'snare') for (let i = 0; i < 14; i++) foe(g, m, 1e15, 'mite', (i - 7) * 0.08, (i % 3 - 1) * 0.1); // (a trap's worth)
    };
    for (const [a, b] of PAIRS) one(a, b);
    for (const f of PLAIN) build(g, [S(f, 0), S(f, 1), S(f, 2)], k++);
    for (let i = 0; i < more && k < 30; i++) one(...PAIRS[i % PAIRS.length]);
    if (anvils) for (const m of g.machines) for (const dd of [-0.4, 0, 0.4]) foe(g, m, 1e15, 'brute', dd);
    for (let i = 0; i < crowd; i++) foeAt(g, 1 + (i * (g.path.len - 2)) / crowd, 1e15, i % 4 ? 'mite' : 'brute');
    return g;
  }
  const print = (g: Game): string => JSON.stringify([
    g.time, g.wave, g.lives, g.gold, g.stats.kills, g.stats.dealt, g.stats.goldEarned, g.enemies.length, g.shells.length, g.zones.length,
    g.towers.map((t) => [t.type, t.kills, t.dealt, t.cd, t.s.rate, t.s.range, Array.from((t as SimTower).ab)]),
  ]);

  test('a fixed-seed run with these nodes owned is the same run every time, and the nodes take part in it', () => {
    expect(PAIRS.length).toBe(9);
    const rec = recorder();
    const a = board(5, true, { fx: rec.fx, sfx: rec.sfx });
    a.start(); run(a, 60);
    const b = board(5);
    b.start(); run(b, 60);
    expect(print(b)).toBe(print(a)); // (with and without a listener for its effects)
    expect(a.over).toBe(false);
    expect(a.stats.dealt).toBeGreaterThan(0);
    for (const t of a.towers) for (const v of (t as SimTower).ab) expect(Number.isFinite(v)).toBe(true);
    const shown = IDS.filter((id) => (rec.calls['ability_' + id] ?? 0) > 0);
    const quiet = IDS.filter((id) => !shown.includes(id));
    console.log(`support synergies: ${shown.length} of ${IDS.length} nodes showed an effect in 60 s of waves` + (quiet.length ? ` (not: ${quiet.join(', ')})` : ''));
    expect(shown.length).toBeGreaterThanOrEqual(12);
    // two games stepped in turn: nothing of one leaks into the other
    const c = board(5), d = board(9);
    c.start(); d.start();
    for (let i = 0; i < 60 * 60; i++) { c.step(DT); d.step(DT); }
    expect(print(c)).toBe(print(a));
    expect(print(d)).not.toBe(print(a));
    // through a save: the restored board has the same hook tables and goes on
    const h = Game.fromSave(JSON.parse(JSON.stringify(a.snapshot())), { clock: CLOCK_MASTERY })!;
    expect(h).not.toBe(null);
    const tables = (x: Game) => x.towers.map((t) => [(t as SimTower).hk.flags, Object.values((t as SimTower).hk).filter((v) => Array.isArray(v)).length]);
    expect(tables(h)).toEqual(tables(a));
    h.start(); run(h, 10);
    expect(h.over).toBe(false);
  });

  test('refunding all of them leaves the bare machines: no flag, no mark on another weapon, no zone', () => {
    const g = board(7);
    g.start(); run(g, 20);
    for (const m of [...g.machines]) for (const r of [3, 2]) for (const [a, b] of PAIRS) { const id = syn(a, b, r); if ((m as unknown as { nodes: NodeId[] }).nodes.includes(id)) expect(g.refundNode(m, id)).toBe(true); }
    g.step(DT);
    for (const t of g.towers as SimTower[]) {
      expect(t.hk.flags & (0xff << 20)).toBe(0);
      expect(t.borrow & BORROW_FAR).toBe(0);
      expect(t.spot ?? null).toBe(null);
    }
    const left = (g.zones as SimZone[]).filter((z) => g.time < z.until);
    expect(left.filter((z) => z.extra === true).length).toBe(0); // no tailings pool
    expect(left.filter((z) => z.kind === 'miasma').length).toBe(0); // no Gas Mains cloud
    run(g, 5);
    expect(g.over).toBe(false);
  });

  test('a crowded step with these nodes owned stays cheap and keeps nothing', () => {
    const { heapStats } = require('bun:jsc') as { heapStats(): { objectCount: number } };
    const time = (withNodes: boolean): { ms: number; live: number; grown: number } => {
      const g = board(21, withNodes, {}, 14, true, 240); // 29 machines, most of them with nodes, in a standing crowd
      g.start();
      run(g, 20);
      Bun.gc(true);
      const objects = heapStats().objectCount;
      const t0 = performance.now();
      let live = 0;
      const steps = 1500;
      for (let i = 0; i < steps; i++) { g.step(DT); live += g.enemies.length; if (g.canCall && g.enemies.length < 400) g.callWave(); }
      const ms = (performance.now() - t0) / steps;
      Bun.gc(true);
      return { ms, live: live / steps, grown: heapStats().objectCount - objects };
    };
    time(true); // warm up
    const base = time(false), withSyn = time(true);
    console.log(`support synergies: step ${withSyn.ms.toFixed(3)} ms with nodes (${withSyn.live.toFixed(0)} enemies alive), ${base.ms.toFixed(3)} ms without (${base.live.toFixed(0)}); objects kept over 1500 steps: ${withSyn.grown} against ${base.grown}`);
    expect(withSyn.live).toBeGreaterThan(300);
    // generous bounds (a shared machine): the same order of cost as the board without nodes, far inside a frame
    expect(withSyn.ms).toBeLessThan(Math.max(4 * base.ms, base.ms + 0.5));
    expect(withSyn.ms).toBeLessThan(4);
    // nothing piles up: what 1500 crowded steps leave behind is of the size the board without nodes leaves
    expect(withSyn.grown).toBeLessThan(Math.max(4 * Math.abs(base.grown), 20000));
  });
});
