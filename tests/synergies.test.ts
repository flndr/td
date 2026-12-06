// The combination nodes of the mastery tree (src/abilities/synergies.ts), on real machines built through the API.
// Nodes are named by id and every number is read from the data, so the design's numbers can move. A node whose
// rule text was rewritten since its effect was built is skipped here and listed by the coverage test: its effect
// has to be read against the new rule first.
import { describe, expect, test } from 'bun:test';
import { Game } from '../src/game';
import { CLOCK_MASTERY } from '../src/data/ages';
import { FREEZE_TIME } from '../src/config';
import { SYNERGIES } from '../src/mastery/data/synergies';
import { TREE, canBuy, levelCap } from '../src/mastery/model';
import { spineId as S, tierNodeId as T, type Grade, type NodeId } from '../src/mastery/contract';
import { synergyCoverage } from '../src/abilities/synergies';
import { synergyIds } from '../src/abilities/registry';
import { HIT_CAP, SYN_CHARGES, type AbilityCtx, type SimEnemy, type SimShell, type SimTower } from '../src/abilities/api';
import { SHELL } from '../src/abilities/bombard';
import { CHARGE_JUMP_CAP, CHARGE_JUMP_MUL } from '../src/abilities/statuses';
import { BURN_TIME } from '../src/abilities/statuses';
import { TIERS } from '../src/data/abilities';
import type { GameOptions, Machine, TowerId } from '../src/types';
import { spots } from '../scripts/bots';
import { dAt, recorder, run } from './helpers';

const DT = 1 / 60;
const PT = { x: 0, y: 0, hx: 0, hy: 1 };
const COVER = synergyCoverage();
/** The node has an effect that was written against the rule the data has now. */
const live = (id: string): boolean => COVER.built.includes(id) && !COVER.changed.includes(id);
const num = (id: string): Readonly<Record<string, number>> => SYNERGIES.find((d) => d.id === id)!.numbers;
/** A behaviour test of one node: skipped (and listed by the coverage test) while its effect does not fit the data. */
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
/** A machine at the level cap of the age with these nodes, on the k-th best tile or on `at`. */
function build(g: Game, nodes: readonly NodeId[], k = 0, at?: { c: number; r: number }): Machine {
  const sp = at ?? spots(g, 2.5)[k];
  const m = g.buildMachine(sp.c, sp.r)!;
  expect(m).not.toBe(null);
  g.buyLevel(m, levelCap(g.masteryAge) - m.level);
  for (const id of nodes) if (!g.buyNode(m, id)) throw new Error(`${id} refused: ${canBuy(m, id).reasons.map((r) => r.kind).join(', ')}`);
  return m;
}
/** A game in the age the pair's rank needs with one machine that owns ranks 1..rank (and `extra` nodes). */
function pair(a: TowerId, b: TowerId, rank: number, extra: readonly NodeId[] = [], opts: GameOptions = {}): { g: Game; m: Machine; A: SimTower; B: SimTower; id: NodeId } {
  const nodes = [...pairNodes(a, b, rank), ...extra];
  const g = world(ageOf(nodes), opts);
  const m = build(g, nodes);
  return { g, m, A: mod(g, m, a), B: mod(g, m, b), id: syn(a, b, rank) };
}
const mod = (g: Game, m: Machine, f: TowerId) => g.moduleOf(m, f) as SimTower;
/** A free building tile next to m. */
function beside(g: Game, m: Machine): { c: number; r: number } {
  for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) if (g.canBuild(m.c + dc, m.r + dr)) return { c: m.c + dc, r: m.r + dr };
  throw new Error('no free tile beside the machine');
}
/** A stationary enemy without armour at lane distance d (default: nearest the machine), with this much health. */
function foe(g: Game, m: { x: number; y: number }, hp = 1e12, type: Parameters<Game['spawnAt']>[0] = 'brute', dd = 0, off = 0): SimEnemy {
  const e = g.spawnAt(type, dAt(g, m.x, m.y) + dd, off, 1) as SimEnemy;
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
/** An enemy beyond a plain jump of `arc` from e and inside a Charged one, outside the Arc's own range. */
function beyondJump(g: Game, m: { x: number; y: number }, e: SimEnemy, arc: SimTower): SimEnemy {
  const jump = arc.s.jump ?? 1.6;
  for (let dd = 1.4; dd < 4; dd += 0.05) {
    for (const sgn of [1, -1]) {
      const p = g.path.at(e.d + sgn * dd, 0, PT);
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      if (d > jump + 0.05 && d < jump * 1.5 - 0.05 && Math.hypot(p.x - m.x, p.y - m.y) > arc.s.range + 0.05) return foe(g, e, 1e12, 'brute', sgn * dd);
    }
  }
  throw new Error('no lane point beyond a jump and inside a Charged one');
}
/** One payout of a rig right now (as its timer makes them), without starting the waves. */
function payout(g: Game, rig: SimTower): void { (g as unknown as { ctx: AbilityCtx }).ctx.payout(rig, rig.s.income); }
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
const slowed = (g: Game, e: SimEnemy): boolean => g.time < e.slowUntil;
const charged = (g: Game, e: SimEnemy): boolean => g.time < e.chargedUntil;
const frozen = (g: Game, e: SimEnemy): boolean => g.time < e.frozenUntil;
const poisoned = (g: Game, e: SimEnemy): boolean => e.poison > 0 && g.time < e.poisonUntil;
const exposed = (g: Game, e: SimEnemy): number => (g.time < e.exposedUntil ? e.exposed : 0);
function envenom(g: Game, e: SimEnemy, src: SimTower, dps = 10): void { e.poison = dps; e.poisonUntil = g.time + 1e6; e.poisonSrc = src; e.poisonSince = g.time; }

// =====================================================================================================
describe('synergies: the catalogue against the data', () => {
  test('every effect belongs to a node of the data; nodes without an effect are listed', () => {
    const ids = SYNERGIES.map((d) => d.id as string);
    expect(new Set(ids).size).toBe(ids.length);
    // the lists cover the data exactly once
    expect([...COVER.built, ...COVER.missing, ...COVER.off.map((o) => o[0])].sort()).toEqual([...ids].sort());
    for (const id of COVER.built) expect(synergyIds()).toContain(id);
    for (const id of [...COVER.missing, ...COVER.off.map((o) => o[0])]) expect(synergyIds()).not.toContain(id);
    const say = (title: string, list: readonly string[]): void => { if (list.length) console.log(`synergies: ${title} (${list.length}): ${list.join(', ')}`); };
    console.log(`synergies: ${COVER.built.length} of ${ids.length} nodes of the data have an effect`);
    say('no effect yet', COVER.missing);
    say('effect kept off, the data lost a number it reads', COVER.off.map(([id, keys]) => `${id} [${keys.join(' ')}]`));
    say('rule text rewritten since the effect was built (to be re-read; their behaviour tests are skipped)', COVER.changed);
    say('EFFECT WITHOUT A NODE (gone from the data)', COVER.gone);
    // the one failure: an effect whose node is gone from the data
    expect(COVER.gone).toEqual([]);
  });

  test('a node without an effect is harmless: owning it changes no hook table', () => {
    for (const id of COVER.missing.slice(0, 6)) {
      const d = SYNERGIES.find((x) => x.id === id)!;
      const nodes = pairNodes(d.a, d.b, d.rank);
      const g = world(ageOf(nodes));
      const m = build(g, nodes.filter((n) => !COVER.missing.includes(n)));
      const before = [mod(g, m, d.a).hk, mod(g, m, d.b).hk];
      for (const n of nodes) if (COVER.missing.includes(n)) expect(g.buyNode(m, n)).toBe(true);
      expect(mod(g, m, d.a).hk).toEqual(before[0]);
      expect(mod(g, m, d.b).hk).toEqual(before[1]);
      run(g, 0.5);
    }
  });

  test('every built node joins a module of its machine while owned and leaves it on refund', () => {
    for (const id of COVER.built) {
      const d = SYNERGIES.find((x) => x.id === id)!;
      const nodes = pairNodes(d.a, d.b, d.rank);
      const g = world(ageOf(nodes));
      const m = build(g, nodes.slice(0, -1)), other = build(g, nodes.slice(0, -1), 1);
      const tables = (x: Machine) => [mod(g, x, d.a).hk, mod(g, x, d.b).hk];
      const size = (x: Machine) => tables(x).reduce((n, h) => n + (h.flags ? 1 : 0) + Object.values(h).filter((v) => Array.isArray(v)).reduce((k, v) => k + (v as unknown[]).length, 0), 0);
      const [was, wasOther] = [size(m), size(other)];
      expect(g.buyNode(m, d.id)).toBe(true);
      expect(size(m)).toBeGreaterThan(was);
      expect(size(other)).toBe(wasOther); // only the machine that owns it
      expect(g.refundNode(m, d.id)).toBe(true);
      expect(size(m)).toBe(was);
    }
  });
});

// =====================================================================================================
describe('synergies: Salvage + Command', () => {
  /** A Salvage + Command machine with ranks 1..rank and a gun machine beside it that carries its boost. */
  function depot(rank: number) {
    const p = pair('treasury', 'rally', rank);
    const gm = build(p.g, [S('shooter', 0)], 0, beside(p.g, p.m));
    const gun = mod(p.g, gm, 'shooter');
    expect(gun.boostSrc).toBe(p.B.id);
    return { ...p, rig: p.A, cmd: p.B, gm, gun };
  }

  node(syn('treasury', 'rally', 1), 'Salvage Orders: kills of a weapon it boosts pay more, inside the x4 cap; not after a refund', () => {
    const { g, m, gm, gun, id } = depot(1);
    const N = num(id);
    const with1 = killGold(g, gm, gun);
    // a stronger gild wins, and the cap on salvage bonuses holds
    const strong = killGold(g, gm, gun, (e) => { e.gilded = 1; e.gildedUntil = g.time + 9; });
    const capped = killGold(g, gm, gun, (e) => { e.gilded = 50; e.gildedUntil = g.time + 9; });
    expect(g.refundNode(m, id)).toBe(true);
    const plain = killGold(g, gm, gun);
    expect(plain).toBeGreaterThan(0);
    // boost_share of the damage boost the weapon carries, at least `gilded`, at most `max`
    expect(with1 / plain).toBeCloseTo(1 + Math.min(N.max, Math.max(N.gilded, gun.bd * N.boost_share)), 6);
    expect(strong / plain).toBeCloseTo(2, 6);
    expect(capped / plain).toBeCloseTo(4, 6);
  });

  node(syn('treasury', 'rally', 2), 'Claim Tag: tags the toughest enemy in reach; its death makes the rig pay at once, once per gap', () => {
    const { g, m, rig, cmd, gm, gun, id } = depot(2);
    const N = num(id);
    never(gun);
    const big = foe(g, m, 5e6), small = foe(g, m, 5e3, 'brute', 0.3);
    const far = foe(g, m, 9e9, 'brute', away(g, m, cmd.s.range + N.extra_reach + 1)); // tougher, but out of reach
    run(g, N.every + 0.1);
    expect(exposed(g, big)).toBeCloseTo(N.exposed, 9);
    expect(g.time < big.gildedUntil ? big.gilded : 0).toBeCloseTo(N.gilded, 9);
    expect(exposed(g, small)).toBe(0);
    expect(exposed(g, far)).toBe(0);
    // it dies tagged: one full payout of the rig on top of its gold
    const pay = rig.s.income;
    expect(pay).toBeGreaterThan(0);
    const dies = (e: SimEnemy): number => { // the gun beside it kills it with one shot
      e.hp = 1;
      const before = g.stats.goldEarned;
      once(g, gun);
      run(g, 2 * DT);
      return g.stats.goldEarned - before;
    };
    small.alive = false; far.alive = false; // only the tagged one is left for the gun
    expect(Math.hypot(big.x - gm.x, big.y - gm.y)).toBeLessThan(gun.s.range);
    const gold1 = dies(big);
    expect(big.alive).toBe(false);
    expect(gold1).toBeGreaterThanOrEqual(pay);
    // a second tagged death inside the gap pays its own gold only
    const next = foe(g, m, 5e6);
    run(g, N.every + 0.1);
    expect(exposed(g, next)).toBeCloseTo(N.exposed, 9);
    if (N.payout_gap > N.every + 0.3) {
      const gold2 = dies(next);
      expect(next.alive).toBe(false);
      expect(gold2).toBeLessThan(pay);
    }
    // refunded: no more tags
    expect(g.refundNode(m, id)).toBe(true);
    const later = foe(g, m, 5e6);
    run(g, N.every + N.duration + 0.5);
    expect(exposed(g, later)).toBe(0);
  });

  node(syn('treasury', 'rally', 3), 'Windfall: on its timer, while enemies are out, boosted weapons fire faster and their kills pay more', () => {
    const { g, m, cmd, gm, gun, id } = depot(3);
    const N = num(id);
    never(gun);
    const rate = gun.s.rate, br = gun.br;
    // no enemy on the board: the timer does not run
    run(g, N.every + 1);
    expect(gun.s.rate).toBe(rate);
    foe(g, gm);
    run(g, N.every + 0.1);
    const want = Math.min((1 + br) * N.rate_mul, 1 + Math.max(br, 2)) / (1 + br); // inside the +200% cap on the boost's rate
    expect(gun.s.rate / rate).toBeCloseTo(want, 6);
    expect(want).toBeGreaterThan(1);
    expect(cmd.s.buffRate).toBeLessThan(2);
    // a kill while it runs is Gilded
    const e = foe(g, gm, 1, 'brute', 0.2);
    const kill = (x: SimEnemy): number => { const b = g.stats.goldEarned; once(g, gun); expect(x.alive).toBe(false); return g.stats.goldEarned - b; };
    const during = kill(e);
    run(g, N.duration);
    expect(gun.s.rate).toBeCloseTo(rate, 9); // over
    const after = kill(foe(g, gm, 1, 'brute', 0.2));
    const so = num(syn('treasury', 'rally', 1));
    const salvage = Math.min(so.max, Math.max(so.gilded, gun.bd * so.boost_share));
    expect(during / after).toBeCloseTo((1 + Math.max(N.gilded, salvage)) / (1 + salvage), 6);
    // refunded in the middle of one: its effect ends at once
    run(g, N.every - N.duration + 0.1);
    expect(gun.s.rate / rate).toBeCloseTo(want, 6);
    expect(g.refundNode(m, id)).toBe(true);
    expect(gun.s.rate).toBeCloseTo(rate, 9);
  });
});

// =====================================================================================================
describe('synergies: Command + Gun', () => {
  node(syn('rally', 'shooter', 1), 'Tracer Rounds: the gun exposes its main target only; not after a refund', () => {
    const { g, m, A: cmd, B: gun, id } = pair('rally', 'shooter', 1, [T('shooter.volley.1')]);
    const N = num(id);
    const want = Math.max(N.exposed, N.boost_share * cmd.s.buffDmg); // the gun carries the boost onto the enemy
    const a = foe(g, m), b = foe(g, m, 1e12, 'brute', -0.4);
    run(g, 1);
    const main = gun.aim as SimEnemy, extra = main === a ? b : a;
    expect(gun.s.multi).toBeGreaterThan(0);
    expect(extra.hp).toBeLessThan(extra.maxHp); // the second target is hit too
    expect(exposed(g, main)).toBeCloseTo(want, 9);
    expect(main.exposedUntil - g.time).toBeGreaterThan(N.duration - 0.5);
    expect(exposed(g, extra)).toBe(0);
    expect(g.refundNode(m, id)).toBe(true);
    run(g, N.duration + 0.5);
    expect(exposed(g, main)).toBe(0);
  });

  node(syn('rally', 'shooter', 2), 'Line of Sight: the Command reaches as far as its gun, never less than its own reach', () => {
    const long = pair('rally', 'shooter', 2, [T('shooter.longshot.1')]);
    const own = (x: typeof long): number => { expect(x.g.refundNode(x.m, x.id)).toBe(true); return x.A.s.range; };
    expect(long.A.s.range).toBeCloseTo(long.B.s.range - long.B.rangeAdd, 9);
    // a weapon beyond its own reach and inside the gun's carries the full boost
    const far = spots(long.g, 2.5).find((s) => { const d = Math.hypot(s.c + 0.5 - long.m.x, s.r + 0.5 - long.m.y); return d > 2.6 && d < long.A.s.range - 0.1 && long.g.canBuild(s.c, s.r); });
    if (far) {
      const w = mod(long.g, build(long.g, [S('bombard', 0)], 0, far), 'bombard');
      expect(w.bd).toBeCloseTo(long.A.s.buffDmg, 9);
      const r0 = own(long);
      expect(r0).toBeLessThan(2.6);
      expect(w.bd).toBe(0);
    } else expect(own(long)).toBeLessThan(long.B.s.range);
    // a short gun changes nothing
    const spray = pair('rally', 'shooter', 2, [T('shooter.hailstorm.1')]);
    const r = spray.A.s.range;
    expect(spray.B.s.range).toBeLessThan(r);
    expect(own(spray)).toBe(r);
  });

  node(syn('rally', 'shooter', 3), 'Fire Order: every Nth gun shot exposes the target and calls a free shot from boosted weapons, with a gap', () => {
    const rec = recorder();
    const { g, m, A: cmd, B: gun, id } = pair('rally', 'shooter', 3, [], { fx: rec.fx, sfx: rec.sfx });
    const N = num(id);
    const mortar = mod(g, build(g, [S('bombard', 0)], 0, beside(g, m)), 'bombard');
    expect(mortar.boostSrc).toBe(cmd.id);
    never(mortar);
    const e = foe(g, m);
    const fires = () => rec.events.filter((ev) => ev.t === mortar && ev.kind === 'fire').length;
    const calls = () => rec.calls['ability_' + id] ?? 0;
    run(g, 0.9 * N.every / gun.s.rate);
    expect(calls()).toBe(0);
    expect(fires()).toBe(0);
    run(g, 0.3 * N.every / gun.s.rate + 0.1);
    expect(calls()).toBe(1);
    expect(fires()).toBe(N.free_shots); // a free shot: its cooldown never ran out
    expect(mortar.cd).toBeGreaterThan(1e8);
    expect(exposed(g, e)).toBeCloseTo(N.exposed, 9);
    // a much faster gun: still at most one volley per gap
    gun.s.rate = 60;
    const c0 = calls(), t0 = g.time;
    run(g, 3 * N.min_gap + 0.5);
    expect(calls() - c0).toBeLessThanOrEqual(Math.floor((g.time - t0) / N.min_gap) + 1);
    expect(calls() - c0).toBeGreaterThanOrEqual(2);
    expect(g.refundNode(m, id)).toBe(true);
    const c1 = calls(), f1 = fires();
    run(g, N.min_gap + 1);
    expect(calls()).toBe(c1);
    expect(fires()).toBe(f1);
  });
});

// =====================================================================================================
describe('synergies: Gun + Arc', () => {
  node(syn('shooter', 'storm', 1), 'Live Rounds: gun hits Charge enemies, and lightning then reaches them from farther', () => {
    const { g, m, A: gun, B: arc, id } = pair('shooter', 'storm', 1);
    const N = num(id);
    never(arc);
    const e = foe(g, m);
    run(g, 0.5);
    expect(charged(g, e)).toBe(true);
    expect(e.chargedUntil - g.time).toBeGreaterThan(N.charged - 0.5);
    expect(e.chargeSrc).toBe(0); // no Static Charge arcs of its own
    expect(gun.hk.flags & SYN_CHARGES).toBe(SYN_CHARGES);
    // every bullet arcs to the nearest other enemy within the Arc's jump for arc_share of the hit, and Charges it
    {
      gun.s.crit = 0;
      never(gun);
      const near = foe(g, m, 1e12, 'brute', 0.5);
      const first = gun.mode === 'first' ? near : e, other = first === near ? e : near;
      const [h1, h2] = [first.hp, other.hp];
      once(g, gun);
      expect(h1 - first.hp).toBeCloseTo(gun.s.dmg, 2); // (health of 1e12: a float's last digits)
      expect(h2 - other.hp).toBeCloseTo(gun.s.dmg * N.arc_share, 2);
      expect(charged(g, other)).toBe(true);
      // far faster than the limit: at most max_per_s arcs a second
      gun.s.rate = 240; gun.cd = 0;
      const hp = other.hp, t0 = g.time;
      run(g, 2);
      const arcs = (hp - other.hp) / (gun.s.dmg * N.arc_share);
      expect(arcs).toBeLessThanOrEqual((g.time - t0) * N.max_per_s + N.max_per_s * 0.2 + 1);
      expect(arcs).toBeGreaterThan(N.max_per_s);
      near.alive = false;
      never(gun);
    }
    // a second enemy beyond a plain jump and inside a Charged one: the tier-less Arc reaches it only while Charged
    const o: SimEnemy | null = beyondJump(g, m, e, arc);
    never(gun);
    const strike = (): number => { const hp = o!.hp; once(g, arc); return hp - o!.hp; };
    expect(strike()).toBe(0);
    o!.chargedUntil = g.time + 9;
    expect(strike()).toBeGreaterThan(0);
    expect(g.refundNode(m, id)).toBe(true);
    o!.chargedUntil = g.time + 9;
    expect(strike()).toBe(0); // no Arc on the board looks for Charged enemies any more
    gun.cd = 0;
    run(g, N.charged + 0.5);
    expect(charged(g, e)).toBe(false);
  });

  node(syn('shooter', 'storm', 2), 'Charge Feed: gun hits on Charged enemies fill a store up to its cap; the next Arc shot spends it', () => {
    const { g, m, A: gun, B: arc, id } = pair('shooter', 'storm', 2);
    const N = num(id);
    never(arc);
    arc.s.crit = 0;
    const e = foe(g, m);
    const store = () => arc.ab[20];
    run(g, 3 / gun.s.rate + 0.05);
    expect(store()).toBeGreaterThan(0);
    expect(store()).toBeLessThanOrEqual(4 * N.per_hit + 1e-9);
    run(g, 2 * N.max / N.per_hit / gun.s.rate);
    expect(store()).toBeCloseTo(N.max, 9); // the cap
    never(gun);
    const shot = (): number => { const hp = e.hp; once(g, arc); return hp - e.hp; };
    const fed = shot();
    expect(store()).toBe(0);
    const plain = shot();
    expect(plain).toBeGreaterThan(0);
    expect(fed / plain).toBeCloseTo(1 + N.max, 6);
    expect(g.refundNode(m, id)).toBe(true);
    gun.cd = 0;
    run(g, 1);
    expect(store()).toBe(0);
  });

  node(syn('shooter', 'storm', 3), 'Dynamo Barrel: every Nth gun shot throws a free chain at normal damage, rate-limited, off the Arc\'s cooldown', () => {
    const rec = recorder();
    const { g, m, A: gun, B: arc, id } = pair('shooter', 'storm', 3, [T('storm.thunder.1')], { fx: rec.fx, sfx: rec.sfx });
    const N = num(id);
    never(arc);
    arc.s.crit = 0; gun.s.crit = 0;
    const e = foe(g, m);
    const chains = () => rec.calls['ability_' + id] ?? 0;
    run(g, 0.8 * N.every / gun.s.rate);
    expect(chains()).toBe(0);
    expect(arc.dealt).toBe(0);
    const feed = arc.ab[20];
    expect(feed).toBeGreaterThan(0); // Charge Feed fills meanwhile
    run(g, 0.4 * N.every / gun.s.rate + 0.05);
    expect(chains()).toBe(1);
    expect(arc.cd).toBeGreaterThan(1e8); // its own cooldown is untouched
    // one hit on one enemy at the Arc's normal damage: Thunderclap's multiplier is out, the store is neither spent nor used
    const clap = (TIERS['storm.thunder.1'].numbers as unknown as Record<string, number>).damage_mul;
    expect(arc.dealt).toBeCloseTo(arc.s.dmg / clap * (g.time < e.exposedUntil ? 1 + e.exposed : 1), 6);
    expect(arc.ab[20]).toBeGreaterThanOrEqual(feed);
    // a very fast gun: at most max_per_s chains a second
    gun.s.rate = 120;
    const c0 = chains(), t0 = g.time;
    run(g, 3);
    expect(chains() - c0).toBeLessThanOrEqual(Math.ceil((g.time - t0) * N.max_per_s) + 1);
    expect(chains() - c0).toBeGreaterThanOrEqual(Math.floor(3 * N.max_per_s) - 1);
    expect(g.refundNode(m, id)).toBe(true);
    const c1 = chains();
    run(g, 1);
    expect(chains()).toBe(c1);
  });
});

// =====================================================================================================
describe('synergies: Arc + Cryo', () => {
  node(syn('storm', 'snare', 1), 'Rime Charge: enemies its cold pulses slow are Charged; not after a refund', () => {
    const { g, m, A: arc, id } = pair('storm', 'snare', 1);
    const N = num(id);
    never(arc);
    const e = foe(g, m), out = foe(g, m, 1e12, 'brute', away(g, m, 4));
    // its lightning is cold: what it strikes is Slowed by the Cryo's slow, whether the Cryo pulses or not
    {
      const cryo = mod(g, m, 'snare');
      never(cryo);
      once(g, arc);
      expect(slowed(g, e)).toBe(true);
      expect(e.slow).toBeCloseTo(cryo.s.slow * N.slow_share, 9);
      expect(e.slowUntil - g.time).toBeCloseTo(N.slow_time, 1);
      expect(charged(g, e)).toBe(false);
      cryo.cd = 0;
    }
    run(g, 1.5);
    expect(slowed(g, e)).toBe(true);
    expect(charged(g, e)).toBe(true);
    expect(charged(g, out)).toBe(false);
    expect(g.refundNode(m, id)).toBe(true);
    run(g, N.charged + 1.5);
    expect(slowed(g, e)).toBe(true);
    expect(charged(g, e)).toBe(false);
  });

  node(syn('storm', 'snare', 2), 'Cold Snap: the first enemy a shot strikes freezes if it is Slowed: no jump target, no boss, the freeze gate holds', () => {
    const { g, m, A: arc, B: cryo, id } = pair('storm', 'snare', 2);
    never(arc);
    const a = foe(g, m), b = foe(g, m, 1e12, 'brute', 0.3);
    // not Slowed: nothing freezes
    never(cryo);
    once(g, arc);
    expect(frozen(g, a) || frozen(g, b)).toBe(false);
    cryo.cd = 0;
    run(g, 0.2);
    never(cryo);
    expect(slowed(g, a) && slowed(g, b)).toBe(true);
    once(g, arc);
    const first = arc.aim as SimEnemy, second = first === a ? b : a;
    expect(second.hp).toBeLessThan(second.maxHp); // the chain reached it
    expect(frozen(g, first)).toBe(true);
    expect(first.frozenUntil - g.time).toBeCloseTo(FREEZE_TIME, 1);
    expect(frozen(g, second)).toBe(false);
    // the gate: thawed, then immune for as long; over a long fight it is frozen at most about half the time
    cryo.cd = 0; arc.cd = 0;
    let ice = 0, steps = 0;
    for (let i = 0; i < 12 * 60; i++) { g.step(DT); steps++; if (frozen(g, first)) ice++; }
    expect(ice / steps).toBeLessThan(0.56);
    expect(ice / steps).toBeGreaterThan(0.25);
    // a boss is never frozen
    a.alive = false; b.alive = false;
    const boss = foe(g, m, 1e12, 'boss');
    run(g, 5);
    expect(slowed(g, boss)).toBe(true);
    expect(boss.frozenUntil).toBe(0);
    // refunded: no more freezes
    expect(g.refundNode(m, id)).toBe(true);
    const c = foe(g, m);
    boss.alive = false;
    run(g, 5);
    expect(c.frozenUntil).toBe(0);
  });

  node(syn('storm', 'snare', 3), 'Superconductor: jumps onto Slowed enemies are free and lose no damage, up to its limit', () => {
    const { g, m, A: arc, B: cryo, id } = pair('storm', 'snare', 3);
    const N = num(id);
    never(arc); never(cryo);
    arc.s.crit = 0;
    const paid = 1 + arc.s.chain;
    expect(N.max_hits).toBeGreaterThan(paid);
    expect(g.hitsPerShot(arc)).toBe(N.max_hits); // the panel's "up to N enemies"
    // a crowd inside the cold field, more than its limit
    const crowd: SimEnemy[] = [];
    for (let i = 0; i < N.max_hits + 8; i++) crowd.push(foe(g, m, 1e12, 'brute', (i - (N.max_hits + 8) / 2) * 0.04, (i % 5 - 2) * 0.05));
    const shot = (): number[] => { const hp = crowd.map((e) => e.hp); once(g, arc); return crowd.map((e, i) => hp[i] - e.hp).filter((v) => v > 0); };
    // nobody Slowed: the Arc's own jumps
    expect(shot().length).toBe(paid);
    cryo.cd = 0; g.step(DT); never(cryo);
    expect(crowd.every((e) => slowed(g, e))).toBe(true);
    const cold = shot();
    expect(cold.length).toBe(N.max_hits);
    expect(cold.length).toBeLessThanOrEqual(HIT_CAP);
    expect(Math.min(...cold)).toBeCloseTo(Math.max(...cold), 6); // no falloff along free jumps
    // half of them not Slowed: those use up its jumps as usual
    crowd.forEach((e, i) => { if (i % 2) e.slowUntil = 0; });
    const mixed = shot();
    expect(mixed.length).toBeGreaterThan(paid);
    expect(mixed.length).toBeLessThanOrEqual(N.max_hits);
    expect(Math.min(...mixed)).toBeLessThan(Math.max(...mixed));
    expect(g.refundNode(m, id)).toBe(true);
    crowd.forEach((e) => { e.slowUntil = g.time + 9; e.slow = 0.3; });
    expect(shot().length).toBe(paid);
    expect(g.hitsPerShot(arc)).toBe(paid);
  });
});

// =====================================================================================================
describe('synergies: Cryo + Chem', () => {
  node(syn('snare', 'plague', 1), 'Slush: enemies in its pools are Slowed by a share of the Cryo\'s slow while they stand in them', () => {
    const { g, m, A: cryo, B: chem, id } = pair('snare', 'plague', 1);
    const N = num(id);
    never(cryo);
    const e = foe(g, m), boss = foe(g, m, 1e12, 'boss', 0.2), out = foe(g, m, 1e12, 'brute', away(g, m, 5));
    run(g, 2.5);
    expect(g.zones.some((z) => z.kind === 'pool')).toBe(true);
    expect(slowed(g, e)).toBe(true);
    expect(e.slow).toBeCloseTo(cryo.s.slow * N.slow_share, 9);
    expect(boss.slow).toBeCloseTo(cryo.s.slow * N.slow_share * 0.5, 9); // bosses take half
    expect(slowed(g, out)).toBe(false);
    // it leaves the pool (the pools dry up): the slow ends with it
    never(chem);
    run(g, chem.s.dur + 1);
    expect(g.zones.some((z) => z.kind === 'pool')).toBe(false);
    expect(slowed(g, e)).toBe(false);
    chem.cd = 0;
    expect(g.refundNode(m, id)).toBe(true);
    run(g, 2.5);
    expect(poisoned(g, e)).toBe(true);
    expect(slowed(g, e)).toBe(false);
  });

  node(syn('snare', 'plague', 2), 'Shock Dose: a pulse makes Poisoned enemies take their poison at once: rate limit, hit cap, the poison stays', () => {
    const { g, m, A: cryo, B: chem, id } = pair('snare', 'plague', 2);
    const N = num(id);
    never(chem); never(cryo);
    cryo.s.crit = 0;
    const sick = foe(g, m), well = foe(g, m, 1e12, 'brute', 0.3);
    envenom(g, sick, chem, 50);
    const pulse = (): [number, number] => { const [a, b] = [sick.hp, well.hp]; once(g, cryo); return [a - sick.hp - 50 * DT, b - well.hp]; }; // less the poison's own tick
    const [dosed, plain] = pulse();
    expect(plain).toBeGreaterThan(0);
    expect(dosed - plain).toBeCloseTo(50 * N.seconds, 3);
    expect(poisoned(g, sick)).toBe(true); // the poison stays on
    expect(sick.poison).toBe(50);
    // pulses far faster than the limit: at most max_per_s doses a second on one enemy
    let doses = 0, last = sick.doseB;
    cryo.s.rate = 20; cryo.cd = 0;
    const t0 = g.time;
    for (let i = 0; i < 4 * 60; i++) { g.step(DT); if (sick.doseB !== last) { doses++; last = sick.doseB; } }
    expect(doses).toBeLessThanOrEqual(Math.ceil((g.time - t0) * N.max_per_s) + 1);
    expect(doses).toBeGreaterThanOrEqual(Math.floor(4 * N.max_per_s) - 1);
    // a big crowd: one pulse deals at most the 48 hits of a shot
    never(cryo);
    run(g, 1.2);
    const crowd: SimEnemy[] = [];
    for (let i = 0; i < HIT_CAP + 20; i++) { const e = foe(g, m, 1e12, 'mite', (i % 10) * 0.03, (i % 7 - 3) * 0.04); envenom(g, e, chem); crowd.push(e); }
    once(g, cryo);
    expect(crowd.filter((e) => e.doseB! > 0).length).toBe(HIT_CAP - 1); // 48, one of them on the first enemy
    expect(g.refundNode(m, id)).toBe(true);
    run(g, 1.2);
    const at = sick.doseB;
    once(g, cryo);
    expect(sick.doseB).toBe(at);
  });

  node(syn('snare', 'plague', 3), 'Black Ice: on its timer every pool freezes what stands in it; bosses get the Cryo\'s full slow instead', () => {
    const { g, m, A: cryo, id } = pair('snare', 'plague', 3);
    const N = num(id);
    never(cryo);
    const e = foe(g, m), boss = foe(g, m, 1e12, 'boss', 0.2), out = foe(g, m, 1e12, 'brute', away(g, m, 5));
    let freezes = 0, was = false, bossFull = false;
    const T0 = 2 * N.every + 2;
    for (let i = 0; i < T0 * 60; i++) {
      g.step(DT);
      const f = frozen(g, e);
      if (f && !was) freezes++;
      was = f;
      if (slowed(g, boss) && Math.abs(boss.slow - cryo.s.slow) < 1e-9) bossFull = true;
    }
    expect(freezes).toBe(2);
    expect(e.frozenUntil).toBeGreaterThan(0);
    expect(bossFull).toBe(true);
    expect(boss.frozenUntil).toBe(0);
    expect(out.frozenUntil).toBe(0);
    expect(poisoned(g, e)).toBe(true); // it keeps taking the poison
    expect(g.refundNode(m, id)).toBe(true);
    const until = e.frozenUntil;
    run(g, N.every + 2);
    expect(e.frozenUntil).toBe(until);
  });
});

// =====================================================================================================
describe('synergies: Chem + Mortar', () => {
  node(syn('plague', 'bombard', 1), 'Dirty Shells: enemies its blasts hit are Poisoned at a share of the Chem\'s poison; not after a refund', () => {
    const { g, m, A: chem, B: mortar, id } = pair('plague', 'bombard', 1);
    const N = num(id);
    never(chem);
    const e = foe(g, m), out = foe(g, m, 1e12, 'brute', away(g, m, 5));
    once(g, mortar);
    run(g, 0.6);
    expect(poisoned(g, e)).toBe(true);
    expect(e.poison).toBeCloseTo(chem.s.dmg * N.poison_share, 9);
    expect(e.poisonSrc as SimTower).toBe(chem);
    expect(e.poisonUntil - g.time).toBeGreaterThan(N.duration - 0.7);
    expect(e.poisonUntil - g.time).toBeLessThanOrEqual(N.duration);
    expect(poisoned(g, out)).toBe(false);
    expect(g.refundNode(m, id)).toBe(true);
    run(g, N.duration + 0.5);
    once(g, mortar);
    run(g, 0.6);
    expect(e.hp).toBeLessThan(e.maxHp);
    expect(poisoned(g, e)).toBe(false);
  });

  node(syn('plague', 'bombard', 2), 'Flashpoint: a shell landing in its pool sets it off: the poison at once and fire, once per pool per gap; the pool stays', () => {
    const rec = recorder();
    const { g, m, A: chem, B: mortar, id } = pair('plague', 'bombard', 2, [], { fx: rec.fx, sfx: rec.sfx });
    const N = num(id);
    expect(N.burn_time).toBe(BURN_TIME); // the shared Burning lasts one length
    never(mortar);
    mortar.s.crit = 0;
    const e = foe(g, m);
    run(g, 1.5);
    never(chem);
    const pools = g.zones.filter((z) => z.kind === 'pool').length;
    expect(pools).toBeGreaterThan(0);
    expect(poisoned(g, e)).toBe(true);
    const flashes = () => rec.calls['ability_' + id] ?? 0;
    const dealt = mortar.dealt, pois = e.poison;
    once(g, mortar);
    run(g, 0.6);
    expect(flashes()).toBe(1);
    expect(e.burn).toBeCloseTo(mortar.s.dmg * N.burn_share, 6);
    expect(e.burnSrc as SimTower).toBe(mortar);
    // the blast, the poison of `seconds` at once, and the first ticks of the fire
    expect(mortar.dealt - dealt).toBeGreaterThanOrEqual(mortar.s.dmg + pois * N.seconds - 1e-6);
    expect(g.zones.filter((z) => z.kind === 'pool').length).toBe(pools);
    // shells far faster than the gap: one flash per pool per gap
    mortar.s.rate = 6; mortar.cd = 0; chem.cd = 0;
    const f0 = flashes(), t0 = g.time;
    run(g, 3 * N.pool_gap);
    const live = g.zones.filter((z) => z.kind === 'pool').length;
    expect(flashes() - f0).toBeLessThanOrEqual((Math.floor((g.time - t0) / N.pool_gap) + 1) * Math.max(1, live));
    expect(flashes() - f0).toBeGreaterThanOrEqual(2);
    expect(g.refundNode(m, id)).toBe(true);
    const f1 = flashes();
    run(g, N.pool_gap + 1);
    expect(flashes()).toBe(f1);
  });

  node(syn('plague', 'bombard', 3), 'Toxic Cascade: Poisoned enemies its shells kill burst: a capped share of the victim\'s health and the Chem\'s poison, a bounded chain', () => {
    const rec = recorder();
    const { g, m, A: chem, B: mortar, id } = pair('plague', 'bombard', 3, [], { fx: rec.fx, sfx: rec.sfx });
    const N = num(id);
    never(chem); never(mortar);
    mortar.s.crit = 0;
    const bursts = () => rec.calls['ability_' + id] ?? 0;
    // a clean kill does not burst
    const clean = foe(g, m, 1);
    once(g, mortar); run(g, 0.7);
    expect(clean.alive).toBe(false);
    expect(bursts()).toBe(0);
    // a Poisoned victim with enormous health: its neighbour takes at most 3 x the Mortar's hit from the burst
    const victim = foe(g, m, 30), by = foe(g, m, 1e12, 'brute', 0.3); // (30: the poison alone does not kill it in time)
    victim.maxHp = 1e11; envenom(g, victim, chem);
    once(g, mortar); run(g, 0.7);
    expect(victim.alive).toBe(false);
    expect(bursts()).toBe(1);
    const loss = by.maxHp - by.hp;
    expect(loss).toBeGreaterThan(mortar.s.dmg * 3.5);                       // its own blast and the capped burst
    expect(loss).toBeLessThanOrEqual(mortar.s.dmg * 4 * 1.5 + chem.s.dmg);  // (Exposed and a second of poison at most on top)
    expect(by.poison).toBeCloseTo(chem.s.dmg, 9);                           // the Chem's full strength
    expect(by.poisonUntil - g.time).toBeGreaterThan(N.poison_time - 0.8);
    // a packed crowd of Poisoned weaklings: what a burst kills bursts too, max_bursts per shell
    by.alive = false;
    const b0 = bursts();
    const crowd: SimEnemy[] = [];
    for (let i = 0; i < 40; i++) { const e = foe(g, m, 30, 'mite', (i - 20) * 0.08, (i % 5 - 2) * 0.05); e.maxHp = 1e6; envenom(g, e, chem); crowd.push(e); }
    once(g, mortar); run(g, 0.7);
    expect(bursts() - b0).toBe(N.max_bursts);
    expect(crowd.filter((e) => !e.alive).length).toBeGreaterThan(N.max_bursts);
    expect(g.refundNode(m, id)).toBe(true);
    const v2 = foe(g, m, 30); envenom(g, v2, chem);
    const b1 = bursts();
    once(g, mortar); run(g, 0.7);
    expect(v2.alive).toBe(false);
    expect(bursts()).toBe(b1);
  });
});

// =====================================================================================================
describe('synergies: Mortar + Lance', () => {
  node(syn('bombard', 'marksman', 1), 'Ranging Shot: enemies its lance hit take more from its shells for a while; not after a refund', () => {
    const { g, m, A: mortar, B: lance, id } = pair('bombard', 'marksman', 1);
    const N = num(id);
    never(mortar); never(lance);
    mortar.s.crit = 0;
    const e = foe(g, m);
    const shell = (): number => { const d = mortar.dealt; once(g, mortar); run(g, 0.6); return mortar.dealt - d; };
    const plain = shell();
    expect(plain).toBeCloseTo(mortar.s.dmg, 6);
    // the lance shot bursts on the first enemy it hits like a shell of the Mortar; that enemy is ranged already
    const d0 = mortar.dealt;
    once(g, lance);
    expect(mortar.dealt - d0).toBeCloseTo(mortar.s.dmg * N.burst_damage * (1 + N.damage_bonus), 6);
    expect(mortar.ab[0]).toBe(0);
    expect(e.rangedUntil! - g.time).toBeCloseTo(N.duration, 1);
    expect(shell() / plain).toBeCloseTo(1 + N.damage_bonus, 6);
    // its own mark, not Exposed: the two multiply
    e.exposed = 0.5; e.exposedUntil = g.time + 9;
    expect(shell() / plain).toBeCloseTo((1 + N.damage_bonus) * 1.5, 6);
    e.exposedUntil = 0;
    run(g, N.duration + 0.5);
    expect(shell()).toBeCloseTo(plain, 6); // the mark ran out
    once(g, lance);
    expect(g.refundNode(m, id)).toBe(true);
    expect(shell()).toBeCloseTo(plain, 6); // refunded: at once, mark or not
  });

  node(syn('bombard', 'marksman', 2), 'Fire Mission: the Mortar fires as far as the Lance\'s own range; Long Watch does not count, Artillery keeps its own', () => {
    const plain = pair('bombard', 'marksman', 2);
    expect(plain.A.s.range).toBeCloseTo(plain.B.s.range - plain.B.rangeAdd, 9);
    expect(plain.A.s.range).toBeGreaterThan(plain.A.def.base.range);
    expect(plain.g.refundNode(plain.m, plain.id)).toBe(true);
    expect(plain.A.s.range).toBeCloseTo(plain.A.def.base.range, 9);
    const watch = pair('bombard', 'marksman', 2, [T('marksman.painter.1'), T('marksman.painter.2')]);
    expect(watch.B.s.range).toBeGreaterThan(plain.B.s.range * 2);
    expect(watch.A.s.range).toBeCloseTo(plain.B.def.base.range, 9);
    // Artillery: the longer of its own range and the Lance's, and its minimum range holds
    const art = pair('bombard', 'marksman', 2, [T('bombard.siege.1')]);
    const both = art.A.s.range;
    expect(art.A.s.minRange).toBeGreaterThan(0);
    expect(art.g.refundNode(art.m, art.id)).toBe(true);
    expect(both).toBeCloseTo(Math.max(art.A.s.range, art.B.s.range - art.B.rangeAdd), 9);
    expect(art.A.s.range).toBeGreaterThan(art.A.def.base.range);
  });

  node(syn('bombard', 'marksman', 3), 'Line Barrage: after every Nth lance shot a shell lands on each of the first enemies it hit, spare ones on the first', () => {
    const { g, m, A: mortar, B: lance, id } = pair('bombard', 'marksman', 3);
    const N = num(id);
    never(mortar); never(lance);
    const a = foe(g, m), b = foe(g, m, 1e12, 'brute', 0.2);
    const flying = () => (g.shells as SimShell[]).filter((s) => s.src === mortar);
    for (let i = 1; i < N.every; i++) { once(g, lance); expect(flying().length).toBe(0); }
    once(g, lance);
    const sh = flying();
    expect(sh.length).toBe(N.shells);
    for (const s of sh) {
      expect(s.dmg).toBeCloseTo(mortar.s.dmg * N.damage, 9);
      expect(s.dur).toBeCloseTo(N.delay, 9);
      expect(s.gen).toBe(0);
    }
    // two enemies were hit: one shell each, the spare ones on the first
    const first = sh[0].aim as SimEnemy, second = first === a ? b : a;
    expect(sh.filter((s) => s.aim === first).length).toBe(N.shells - 1);
    expect(sh.filter((s) => s.aim === second).length).toBe(1);
    const before = mortar.dealt;
    run(g, N.delay + 0.1);
    expect(flying().length).toBe(0);
    expect(mortar.dealt).toBeGreaterThan(before);
    expect(mortar.cd).toBeGreaterThan(1e8);
    expect(mortar.ab[0]).toBe(0); // its own shot counter did not move
    expect(g.refundNode(m, id)).toBe(true);
    for (let i = 0; i < 2 * N.every; i++) once(g, lance);
    expect(flying().length).toBe(0);
  });
});

// =====================================================================================================
describe('synergies: the designers\' favourites, rank 1', () => {
  node(syn('snare', 'bombard', 1), 'Frost Shells: every blast Slows; every Nth shot is a frost shell that Freezes before it hits; bosses get the full slow', () => {
    const { g, m, A: cryo, B: mortar, id } = pair('snare', 'bombard', 1);
    const N = num(id);
    never(cryo); never(mortar);
    const e = foe(g, m), boss = foe(g, m, 1e12, 'boss', 0.2), out = foe(g, m, 1e12, 'brute', away(g, m, 5));
    let freezes = 0, was = false, bossFull = 0, bossHalf = 0;
    const shot = (): void => {
      mortar.cd = 0; g.step(DT); mortar.cd = 1e9;
      for (let i = 0; i < 80; i++) {
        g.step(DT);
        const f = frozen(g, e);
        if (f && !was) freezes++;
        was = f;
        if (slowed(g, boss)) { if (Math.abs(boss.slow - cryo.s.slow * N.slow_share) < 1e-9) bossFull++; else if (Math.abs(boss.slow - cryo.s.slow * N.slow_share * 0.5) < 1e-9) bossHalf++; }
      }
    };
    for (let i = 1; i < N.every; i++) shot();
    expect(freezes).toBe(0);
    expect(e.slow).toBeCloseTo(cryo.s.slow * N.slow_share, 9);
    expect(e.slowUntil).toBeGreaterThan(0);
    expect(bossHalf).toBeGreaterThan(0);
    expect(bossFull).toBe(0);
    shot(); // the Nth: a frost shell
    expect(freezes).toBe(1);
    expect(bossFull).toBeGreaterThan(0);
    expect(boss.frozenUntil).toBe(0);
    for (let i = 0; i < 2 * N.every; i++) shot();
    expect(freezes).toBe(3);
    expect(out.frozenUntil).toBe(0);
    expect(slowed(g, out)).toBe(false);
    expect(g.refundNode(m, id)).toBe(true);
    run(g, 4);
    const until = e.frozenUntil;
    for (let i = 0; i < 2 * N.every; i++) shot();
    expect(e.frozenUntil).toBe(until);
    expect(slowed(g, e)).toBe(false);
  });

  node(syn('shooter', 'bombard', 1), 'Grenade Belt: every Nth gun shot lands a small shell of the Mortar on its target, rate-limited, off the Mortar\'s counters', () => {
    const rec = recorder();
    const { g, m, A: gun, B: mortar, id } = pair('shooter', 'bombard', 1, [], { fx: rec.fx, sfx: rec.sfx });
    const N = num(id);
    never(mortar); never(gun);
    mortar.s.crit = 0;
    foe(g, m);
    for (let i = 1; i < N.every; i++) once(g, gun);
    expect(mortar.dealt).toBe(0);
    once(g, gun);
    expect(mortar.dealt).toBeCloseTo(mortar.s.dmg * N.damage, 6);
    expect(mortar.cd).toBeGreaterThan(1e8);
    expect(mortar.ab[0]).toBe(0);
    const grenades = () => rec.calls['ability_' + id] ?? 0;
    expect(grenades()).toBe(1);
    gun.s.rate = 120; gun.cd = 0;
    const t0 = g.time;
    run(g, 3);
    expect(grenades() - 1).toBeLessThanOrEqual(Math.ceil((g.time - t0) * N.max_per_s) + 1);
    expect(grenades() - 1).toBeGreaterThanOrEqual(Math.floor(3 * N.max_per_s) - 1);
    expect(g.refundNode(m, id)).toBe(true);
    const n = grenades();
    run(g, 1);
    expect(grenades()).toBe(n);
  });

  node(syn('storm', 'plague', 1), 'Live Pools: enemies in its pools are Charged; an Arc hit on one shares itself with the rest of the pool, once per pool per shot', () => {
    const { g, m, A: arc, B: chem, id } = pair('storm', 'plague', 1);
    const N = num(id);
    never(arc);
    arc.s.crit = 0;
    const a = foe(g, m), b = foe(g, m, 1e12, 'brute', 0.3), out = foe(g, m, 1e12, 'brute', away(g, m, 5));
    run(g, 1.5);
    expect(g.zones.some((z) => z.kind === 'pool')).toBe(true);
    expect(charged(g, a) && charged(g, b)).toBe(true);
    expect(charged(g, out)).toBe(false);
    never(chem);
    const strike = (): number => { const d = arc.dealt; once(g, arc); return arc.dealt - d; };
    const withPool = strike();
    expect(g.refundNode(m, id)).toBe(true);
    const plain = strike();
    expect(g.zones.some((z) => z.kind === 'pool')).toBe(true);
    // the first hit's share for the other enemy of the pool, once
    expect(withPool - plain).toBeCloseTo(arc.s.dmg * N.pool_share, 6);
    run(g, 1);
    expect(charged(g, a)).toBe(false);
  });

  node(syn('storm', 'marksman', 1), 'Live Rail: the enemies a lance shot hits throw arcs of the Arc\'s damage to enemies beside the line; all are Charged', () => {
    const { g, m, A: arc, B: lance, id } = pair('storm', 'marksman', 1);
    const N = num(id);
    never(arc); never(lance);
    const a = foe(g, m), by = foe(g, m, 1e12, 'brute', 1);
    expect(Math.hypot(a.x - by.x, a.y - by.y)).toBeLessThan(arc.s.jump ?? 1.6);
    const [hp, d0] = [by.hp, arc.dealt];
    once(g, lance);
    expect(a.hp).toBeLessThan(a.maxHp);
    expect(charged(g, a) && charged(g, by)).toBe(true);
    expect(a.chargedUntil - g.time).toBeCloseTo(N.charged, 1);
    if (hp - by.hp > 0 && lance.dealt < a.maxHp - a.hp + 1e-6) {
      // `by` stood beside the line: one arc of the Arc's damage, the Arc's own, without its cooldown
      expect(arc.dealt - d0).toBeCloseTo(arc.s.dmg * N.arc_damage, 6);
      expect(hp - by.hp).toBeCloseTo(arc.s.dmg * N.arc_damage, 2);
    }
    expect(arc.dealt - d0).toBeGreaterThan(0);
    expect(arc.cd).toBeGreaterThan(1e8);
    expect(g.refundNode(m, id)).toBe(true);
    run(g, N.charged + 0.5);
    const d1 = arc.dealt;
    once(g, lance);
    expect(arc.dealt).toBe(d1);
    expect(charged(g, a)).toBe(false);
  });
});

// =====================================================================================================
describe('synergies: Salvage + a weapon, rank 1', () => {
  node(syn('treasury', 'shooter', 1), 'Running Tally: kills in quick succession pay more for each step of the tally; it lapses, and it has a top', () => {
    const { g, m, B: gun, id } = pair('treasury', 'shooter', 1);
    const N = num(id);
    never(gun);
    const g1 = killGold(g, m, gun), g2 = killGold(g, m, gun), g3 = killGold(g, m, gun);
    expect(g2 / g1).toBeCloseTo(1 + N.per_step, 6);
    expect(g3 / g1).toBeCloseTo(1 + 2 * N.per_step, 6);
    expect(killGold(g, m, gun, (e) => { e.boss = true; }) / g1).toBeCloseTo(1 + 3 * N.per_step * N.boss_share, 6);
    for (let i = 0; i < N.max_steps + 5; i++) killGold(g, m, gun);
    expect(killGold(g, m, gun) / g1).toBeCloseTo(1 + N.max_steps * N.per_step, 6); // the top
    expect(gun.pips).toBe(N.max_steps);
    run(g, N.window + 0.2);
    expect(gun.pips).toBe(0);
    expect(killGold(g, m, gun) / g1).toBeCloseTo(1, 6);
    expect(g.refundNode(m, id)).toBe(true);
    expect(killGold(g, m, gun) / g1).toBeCloseTo(1, 6);
    expect(killGold(g, m, gun) / g1).toBeCloseTo(1, 6);
  });

  node(syn('treasury', 'storm', 1), 'Electroplate: what the Arc strikes is Gilded, and its jumps reach a Gilded enemy as far as a Charged one', () => {
    const { g, m, B: arc, id } = pair('treasury', 'storm', 1);
    const N = num(id);
    expect([N.jump_mul, N.jump_cap]).toEqual([CHARGE_JUMP_MUL, CHARGE_JUMP_CAP]); // the reach Charged gives
    never(arc);
    const e = foe(g, m), boss = foe(g, m, 1e12, 'boss', 0.2);
    const o = beyondJump(g, m, e, arc);
    const strike = (): number => { const hp = o.hp; once(g, arc); return hp - o.hp; };
    expect(strike()).toBe(0);
    expect(g.time < e.gildedUntil ? e.gilded : 0).toBeCloseTo(N.gilded, 9);
    expect(e.gildedUntil - g.time).toBeCloseTo(N.duration, 1);
    expect(g.time < boss.gildedUntil ? boss.gilded : 0).toBeCloseTo(N.boss_gilded, 9);
    o.gilded = 0.1; o.gildedUntil = g.time + 9; // gold from any source conducts
    expect(strike()).toBeGreaterThan(0);
    expect(g.refundNode(m, id)).toBe(true);
    o.gilded = 0.1; o.gildedUntil = g.time + 9;
    expect(strike()).toBe(0);
  });

  node(syn('treasury', 'snare', 1), 'Frozen Asset: on a payout the enemy worth the most gold in the cold field is frozen and Gilded; freezes are kept', () => {
    const { g, m, A: rig, B: cryo, id } = pair('treasury', 'snare', 1);
    const N = num(id);
    never(cryo);
    // nobody in the field: kept, up to its limit
    for (let i = 0; i < N.kept + 3; i++) payout(g, rig);
    expect(cryo.ab[21]).toBe(N.kept);
    const poor = foe(g, m), rich = foe(g, m, 1e12, 'brute', 0.2);
    rich.gold = poor.gold * 5;
    g.step(DT);
    expect(frozen(g, rich)).toBe(true);
    expect(g.time < rich.gildedUntil ? rich.gilded : 0).toBeCloseTo(N.gilded, 9);
    expect(frozen(g, poor)).toBe(false);
    expect(cryo.ab[21]).toBe(N.kept - 1);
    // the next kept one waits release_gap; a boss cannot freeze: the full slow and its own gild
    rich.alive = false; poor.alive = false;
    const boss = foe(g, m, 1e12, 'boss');
    run(g, N.release_gap + 0.1);
    expect(boss.frozenUntil).toBe(0);
    expect(boss.slow).toBeCloseTo(cryo.s.slow, 9);
    expect(g.time < boss.gildedUntil ? boss.gilded : 0).toBeCloseTo(N.boss_gilded, 9);
    expect(g.refundNode(m, id)).toBe(true);
    const next = foe(g, m);
    payout(g, rig);
    run(g, N.release_gap + 0.5);
    expect(next.frozenUntil).toBe(0);
    expect(g.familyView(rig).treasury!.total.payouts).toBeGreaterThan(0); // the plain rig's panel numbers are kept
  });

  node(syn('treasury', 'plague', 1), 'Leaching: an enemy Poisoned by its Chem drips a share of its kill gold a second, up to its limit', () => {
    const { g, m, B: chem, id } = pair('treasury', 'plague', 1);
    const N = num(id);
    const e = foe(g, m);
    e.gold = 1000;
    run(g, 2); // the first pool has landed
    const g0 = g.stats.goldEarned, t0 = g.time;
    run(g, 5);
    const rate = (g.stats.goldEarned - g0) / (g.time - t0) / (1000 * g.mods.gold);
    expect(rate).toBeGreaterThan(N.per_second * 0.75);
    expect(rate).toBeLessThan(N.per_second * 1.25);
    expect(e.poisonSrc as SimTower).toBe(chem);
    run(g, N.max_share / N.per_second + 2);
    expect(e.leached!).toBeCloseTo(N.max_share, 6); // never more in its whole life
    expect(e.shakePaid).toBeCloseTo(N.max_share, 6); // and it counts toward the x4 on its kill gold
    const g1 = g.stats.goldEarned;
    run(g, 3);
    expect(g.stats.goldEarned).toBe(g1);
    expect((g.stats.goldEarned - 0) / (1000 * g.mods.gold)).toBeGreaterThan(N.max_share * 0.9);
    const fresh = foe(g, m, 1e12, 'brute', 0.1);
    fresh.gold = 1000;
    expect(g.refundNode(m, id)).toBe(true);
    const g2 = g.stats.goldEarned;
    run(g, 3);
    expect(g.stats.goldEarned).toBe(g2);
  });

  node(syn('treasury', 'bombard', 1), 'Pressed Scrap: a payout fires a free scrap shell, stronger for each kill of the mortar since the last; shells are kept', () => {
    const { g, m, A: rig, B: mortar, id } = pair('treasury', 'bombard', 1);
    const N = num(id);
    never(mortar);
    const flying = () => (g.shells as SimShell[]).filter((s) => s.src === mortar);
    for (let i = 0; i < N.kept + 3; i++) payout(g, rig); // no target: kept, up to its limit
    g.step(DT);
    expect(flying().length).toBe(0);
    expect(mortar.ab[21]).toBe(N.kept);
    foe(g, m);
    mortar.ab[20] = 5; // five kills since the last scrap shell
    run(g, 0.3);
    expect(flying().length).toBe(1);
    expect(flying()[0].dmg).toBeCloseTo(mortar.s.dmg * (1 + Math.min(N.max_bonus, 5 * N.per_kill)), 6);
    expect(flying()[0].tag & SHELL.SYN_B).toBe(SHELL.SYN_B);
    expect(mortar.cd).toBeGreaterThan(1e8);
    expect(mortar.ab[21]).toBe(N.kept - 1);
    run(g, N.release_gap); // the next kept one, without a bonus now
    expect(mortar.ab[21]).toBe(N.kept - 2);
    expect(flying().some((s) => Math.abs(s.dmg - mortar.s.dmg) < 1e-6)).toBe(true);
    expect(g.refundNode(m, id)).toBe(true);
    run(g, 2);
    payout(g, rig);
    run(g, 0.3);
    expect(flying().length).toBe(0);
  });

  node(syn('treasury', 'marksman', 1), 'Clean Kill: a lance hit that kills an enemy with more than half its health left pays more; never a boss', () => {
    const { g, m, B: lance, id } = pair('treasury', 'marksman', 1);
    const N = num(id);
    never(lance);
    const worn = killGold(g, m, lance, (e) => { e.maxHp = 10; e.hp = 10 * N.health_above * 0.9; });
    const clean = killGold(g, m, lance, (e) => { e.maxHp = 10; e.hp = 10; });
    const boss = killGold(g, m, lance, (e) => { e.boss = true; });
    expect(clean / worn).toBeCloseTo(1 + N.gold_bonus, 6);
    expect(boss / worn).toBeCloseTo(1, 6);
    expect(g.refundNode(m, id)).toBe(true);
    expect(killGold(g, m, lance) / worn).toBeCloseTo(1, 6);
  });
});

// =====================================================================================================
describe('synergies: Command + a weapon, rank 1', () => {
  node(syn('rally', 'storm', 1), 'Live Links: a standing arc (to the lane when it is alone) hurts and Charges what stands under it', () => {
    const { g, m, B: arc, id } = pair('rally', 'storm', 1);
    const N = num(id);
    never(arc);
    const e = foe(g, m), out = foe(g, m, 1e12, 'brute', away(g, m, 4));
    run(g, 2);
    expect(charged(g, e)).toBe(true);
    expect(arc.dealt / 2).toBeGreaterThan(arc.s.dmg * N.damage_per_s * 0.8);
    expect(arc.dealt / 2).toBeLessThanOrEqual(arc.s.dmg * N.damage_per_s * 1.01);
    expect(out.hp).toBe(out.maxHp);
    // a machine in its reach: the arc runs to it (the lane arc is gone)
    const other = build(g, [S('bombard', 0)], 0, beside(g, m));
    never(mod(g, other, 'bombard'));
    expect(g.refundNode(m, id)).toBe(true);
    const d = arc.dealt;
    run(g, 1);
    expect(arc.dealt).toBe(d);
  });

  node(syn('rally', 'snare', 1), 'Sprung Trap: a pulse that catches enough enemies calls a free shot from boosted weapons and one more pulse, with a gap', () => {
    const rec = recorder();
    const { g, m, A: cmd, B: cryo, id } = pair('rally', 'snare', 1, [], { fx: rec.fx, sfx: rec.sfx });
    const N = num(id);
    never(cryo);
    const mortar = mod(g, build(g, [S('bombard', 0)], 0, beside(g, m)), 'bombard');
    expect(mortar.boostSrc).toBe(cmd.id);
    never(mortar);
    const traps = () => rec.calls['ability_' + id] ?? 0;
    const fires = (t: SimTower) => rec.events.filter((ev) => ev.t === t && ev.kind === 'fire').length;
    for (let i = 0; i < N.enemies - 1; i++) foe(g, m, 1e12, 'mite', (i - 2) * 0.1);
    once(g, cryo);
    expect(traps()).toBe(0); // one short
    foe(g, m, 1e12, 'mite', 0.35);
    const [p0, f0] = [fires(cryo), fires(mortar)];
    once(g, cryo);
    expect(traps()).toBe(1);
    expect(fires(mortar) - f0).toBe(N.free_shots);
    expect(fires(cryo) - p0).toBe(2); // the pulse and one more at once
    cryo.s.rate = 10; cryo.cd = 0;
    const t0 = g.time;
    run(g, 2 * N.min_gap + 0.5);
    expect(traps() - 1).toBeLessThanOrEqual(Math.floor((g.time - t0) / N.min_gap) + 1);
    expect(traps() - 1).toBeGreaterThanOrEqual(1);
    expect(g.refundNode(m, id)).toBe(true);
    const n = traps();
    run(g, N.min_gap + 1);
    expect(traps()).toBe(n);
  });

  node(syn('rally', 'plague', 1), 'Accelerant: its pools smoulder, and hits of weapons it boosts set enemies Poisoned by its Chem Burning', () => {
    const { g, m, A: cmd, B: chem, id } = pair('rally', 'plague', 1);
    const N = num(id);
    expect(N.burn_time).toBe(BURN_TIME);
    const gun = mod(g, build(g, [S('shooter', 0)], 0, beside(g, m)), 'shooter');
    expect(gun.boostSrc).toBe(cmd.id);
    never(gun);
    gun.s.crit = 0;
    const e = foe(g, m);
    run(g, 2);
    expect(poisoned(g, e)).toBe(true);
    expect(e.burn).toBeCloseTo(chem.s.dmg * N.own_pool_burn, 6);
    expect(e.burnSrc as SimTower).toBe(chem);
    gun.s.dmg = chem.s.dmg * 10; // (a hit big enough for its fire to be the stronger one: strongest wins)
    once(g, gun);
    expect(e.burn).toBeCloseTo(gun.s.dmg * N.burn_share, 6);
    expect(e.burnSrc as SimTower).toBe(gun);
    expect(g.refundNode(m, id)).toBe(true);
    run(g, BURN_TIME + 0.5);
    once(g, gun);
    expect(g.time < e.burnUntil).toBe(false);
  });

  node(syn('rally', 'bombard', 1), 'Follow-Up: a kill by a weapon it boosts inside the mortar\'s range calls a shell onto the spot, once a second', () => {
    const { g, m, A: cmd, B: mortar, id } = pair('rally', 'bombard', 1);
    const N = num(id);
    never(mortar);
    const gm = build(g, [S('shooter', 0)], 0, beside(g, m));
    const gun = mod(g, gm, 'shooter');
    expect(gun.boostSrc).toBe(cmd.id);
    never(gun);
    const flying = () => (g.shells as SimShell[]).filter((s) => s.src === mortar);
    killGold(g, gm, gun);
    expect(flying().length).toBe(1);
    expect(flying()[0].dmg).toBeCloseTo(mortar.s.dmg * N.damage, 9);
    expect(flying()[0].radius).toBeCloseTo(mortar.s.radius, 9);
    expect(mortar.cd).toBeGreaterThan(1e8);
    killGold(g, gm, gun); // inside the same second: none
    expect(flying().length).toBe(1);
    run(g, 1 / N.max_per_s + 0.1);
    expect(flying().length).toBe(0);
    expect(g.refundNode(m, id)).toBe(true);
    killGold(g, gm, gun);
    expect(flying().length).toBe(0);
  });

  node(syn('rally', 'marksman', 1), 'Converge: a lone lance fires one more thin beam through its target a moment after the shot', () => {
    const { g, m, B: lance, id } = pair('rally', 'marksman', 1);
    const N = num(id);
    never(lance);
    lance.s.crit = 0;
    const e = foe(g, m);
    once(g, lance);
    expect(lance.dealt).toBeCloseTo(lance.s.dmg, 6);
    run(g, 0.5);
    expect(lance.dealt).toBeCloseTo(lance.s.dmg * (1 + N.damage), 6);
    expect(e.hp).toBeLessThan(e.maxHp);
    expect(g.refundNode(m, id)).toBe(true);
    const d = lance.dealt;
    once(g, lance);
    run(g, 0.5);
    expect(lance.dealt - d).toBeCloseTo(lance.s.dmg, 6);
  });
});

// =====================================================================================================
describe('synergies: the other weapon pairs, rank 1', () => {
  node(syn('shooter', 'snare', 1), 'Ice Rounds: every Nth gun shot Freezes what it hits and Slows everything round it', () => {
    const { g, m, A: gun, B: cryo, id } = pair('shooter', 'snare', 1);
    const N = num(id);
    never(gun); never(cryo);
    const a = foe(g, m), b = foe(g, m, 1e12, 'brute', -0.4);
    for (let i = 1; i < N.every; i++) once(g, gun);
    expect(frozen(g, a) || frozen(g, b) || slowed(g, a) || slowed(g, b)).toBe(false);
    once(g, gun);
    const hit = gun.aim as SimEnemy, near = hit === a ? b : a;
    expect(frozen(g, hit)).toBe(true);
    expect(frozen(g, near)).toBe(false);
    expect(near.slow).toBeCloseTo(cryo.s.slow, 9);
    expect(near.slowUntil - g.time).toBeCloseTo(N.slow_time, 1);
    expect(g.refundNode(m, id)).toBe(true);
    run(g, 4);
    const until = hit.frozenUntil;
    for (let i = 0; i < 2 * N.every; i++) once(g, gun);
    expect(hit.frozenUntil).toBe(until);
  });

  node(syn('shooter', 'plague', 1), 'Dosed Rounds: every gun hit adds a dose of the Chem\'s poison, up to its full strength', () => {
    const { g, m, A: gun, B: chem, id } = pair('shooter', 'plague', 1);
    const N = num(id);
    never(gun); never(chem);
    const e = foe(g, m);
    once(g, gun);
    expect(e.poison).toBeCloseTo(chem.s.dmg * N.dose, 9);
    expect(e.poisonSrc as SimTower).toBe(chem);
    once(g, gun);
    expect(e.poison).toBeCloseTo(chem.s.dmg * N.dose * 2, 9);
    for (let i = 0; i < 2 / N.dose; i++) once(g, gun);
    expect(e.poison).toBeCloseTo(chem.s.dmg * N.max, 9);
    expect(e.poisonUntil - g.time).toBeCloseTo(Math.max(N.duration, chem.s.linger ?? 2), 1);
    expect(g.refundNode(m, id)).toBe(true);
    run(g, N.duration + 3);
    once(g, gun);
    expect(poisoned(g, e)).toBe(false);
  });

  node(syn('shooter', 'marksman', 1), 'Slipstream: for a moment after a lance shot, every gun shot also sends a round down that beam', () => {
    const { g, m, A: gun, B: lance, id } = pair('shooter', 'marksman', 1);
    const N = num(id);
    never(gun); never(lance);
    gun.s.crit = 0;
    foe(g, m);
    const shot = (): number => { const d = gun.dealt; once(g, gun); return gun.dealt - d; };
    expect(shot()).toBeCloseTo(gun.s.dmg, 6);
    once(g, lance);
    expect(shot()).toBeCloseTo(gun.s.dmg * (1 + N.damage), 6);
    run(g, N.duration + 0.1);
    expect(shot()).toBeCloseTo(gun.s.dmg, 6);
    once(g, lance);
    expect(g.refundNode(m, id)).toBe(true);
    expect(shot()).toBeCloseTo(gun.s.dmg, 6);
  });

  node(syn('storm', 'bombard', 1), 'Thunder Shells: what a blast hits is Charged, and it throws arcs of the Arc\'s damage to enemies outside it', () => {
    const { g, m, A: arc, B: mortar, id } = pair('storm', 'bombard', 1);
    const N = num(id);
    never(arc); never(mortar);
    const a = foe(g, m), o = foe(g, m, 1e12, 'brute', -(mortar.s.radius + 0.9));
    const gap = Math.hypot(a.x - o.x, a.y - o.y);
    expect(gap).toBeGreaterThan(mortar.s.radius + 0.3);
    expect(gap).toBeLessThan(mortar.s.radius + (arc.s.jump ?? 1.6));
    once(g, mortar); run(g, 0.6);
    expect(charged(g, a) && charged(g, o)).toBe(true);
    expect(arc.dealt).toBeCloseTo(arc.s.dmg * N.arc_damage, 6); // one enemy outside the blast: one arc
    expect(arc.cd).toBeGreaterThan(1e8);
    expect(g.refundNode(m, id)).toBe(true);
    const d = arc.dealt;
    run(g, N.charged + 0.5);
    once(g, mortar); run(g, 0.6);
    expect(arc.dealt).toBe(d);
    expect(charged(g, a)).toBe(false);
  });

  node(syn('snare', 'marksman', 1), 'Cold Bore: a lance shot Freezes the first enemy it hits and Slows the others; a boss is Slowed', () => {
    const { g, m, A: cryo, B: lance, id } = pair('snare', 'marksman', 1);
    const N = num(id);
    never(cryo); never(lance);
    const a = foe(g, m), b = foe(g, m, 1e12, 'brute', 0.08, 0.1);
    once(g, lance);
    expect(a.hp < a.maxHp && b.hp < b.maxHp).toBe(true);
    const [ice, cold] = frozen(g, a) ? [a, b] : [b, a];
    expect(frozen(g, ice)).toBe(true);
    expect(frozen(g, cold)).toBe(false);
    expect(cold.slow).toBeCloseTo(cryo.s.slow * N.slow_share, 9);
    expect(cold.slowUntil - g.time).toBeCloseTo(N.slow_time, 1);
    a.alive = false; b.alive = false;
    const boss = foe(g, m, 1e12, 'boss');
    once(g, lance);
    expect(boss.frozenUntil).toBe(0);
    expect(boss.slow).toBeCloseTo(cryo.s.slow * N.slow_share * 0.5, 9);
    expect(g.refundNode(m, id)).toBe(true);
    const c = foe(g, m);
    boss.alive = false;
    once(g, lance);
    expect(c.frozenUntil).toBe(0);
    expect(slowed(g, c)).toBe(false);
  });

  node(syn('plague', 'marksman', 1), 'Venom Slug: every enemy the Lance hits is Poisoned with the Chem\'s poison', () => {
    const { g, m, A: chem, B: lance, id } = pair('plague', 'marksman', 1);
    const N = num(id);
    never(chem); never(lance);
    const e = foe(g, m);
    once(g, lance);
    expect(e.poison).toBeCloseTo(chem.s.dmg * N.poison_share, 9);
    expect(e.poisonSrc as SimTower).toBe(chem);
    expect(e.poisonUntil - g.time).toBeCloseTo(N.duration, 1);
    expect(g.refundNode(m, id)).toBe(true);
    run(g, N.duration + 0.5);
    once(g, lance);
    expect(poisoned(g, e)).toBe(false);
  });
});

// =====================================================================================================
describe('synergies: the favourites, ranks 2 and 3', () => {
  node(syn('snare', 'bombard', 2), 'Icebreaker: blasts hit Slowed enemies harder and Frozen ones harder still; a frost shell freezes and breaks in one landing', () => {
    const { g, m, A: cryo, B: mortar, id } = pair('snare', 'bombard', 2);
    const N = num(id), F = num(syn('snare', 'bombard', 1));
    never(cryo); never(mortar);
    mortar.s.crit = 0;
    foe(g, m);
    const shell = (): number => { const d = mortar.dealt; once(g, mortar); run(g, 0.6); return mortar.dealt - d; };
    const first = shell(); // lands on an enemy that is not Slowed yet
    expect(first).toBeCloseTo(mortar.s.dmg, 6);
    for (let i = 2; i < F.every; i++) expect(shell()).toBeCloseTo(mortar.s.dmg * N.slowed_mul, 6); // Slowed by the blast before
    expect(shell()).toBeCloseTo(mortar.s.dmg * N.frozen_mul, 6); // the frost shell
    expect(g.refundNode(m, id)).toBe(true);
    expect(shell()).toBeCloseTo(mortar.s.dmg, 6);
  });

  node(syn('snare', 'bombard', 3), 'Icefall: Frozen enemies a blast hits burst into shards for a share of the shell, a few per shell', () => {
    const rec = recorder();
    const { g, m, A: cryo, B: mortar, id } = pair('snare', 'bombard', 3, [], { fx: rec.fx, sfx: rec.sfx });
    const N = num(id), F = num(syn('snare', 'bombard', 1)), I = num(syn('snare', 'bombard', 2));
    never(cryo); never(mortar);
    mortar.s.crit = 0;
    const a = foe(g, m), b = foe(g, m, 1e12, 'brute', 0.3);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(N.burst_radius);
    const shell = (): number => { const d = mortar.dealt; once(g, mortar); run(g, 0.6); return mortar.dealt - d; };
    const bursts = () => rec.calls['ability_' + id] ?? 0;
    for (let i = 1; i < F.every; i++) shell();
    expect(bursts()).toBe(0);
    // the frost shell: both freeze, both take the blast as Frozen, and each one's shards hit the other (no bonus on shards)
    expect(shell()).toBeCloseTo(mortar.s.dmg * (2 * I.frozen_mul + 2 * N.burst_share), 5);
    expect(bursts()).toBe(2);
    // a crowd of statues: at most max_bursts per shell
    a.alive = false; b.alive = false;
    const crowd: SimEnemy[] = [];
    for (let i = 0; i < 9; i++) { const e = foe(g, m, 1e12, 'mite', (i - 4) * 0.28); e.frozenUntil = g.time + 5; crowd.push(e); } // (spread: the 48 hits of a shot are not the limit here)
    const b0 = bursts();
    shell();
    expect(bursts() - b0).toBeLessThanOrEqual(N.max_bursts); // (and inside the 48 hits of the shot)
    expect(bursts() - b0).toBeGreaterThanOrEqual(3);
    expect(g.refundNode(m, id)).toBe(true);
    crowd.forEach((e) => { e.frozenUntil = g.time + 5; });
    const b1 = bursts();
    shell();
    expect(bursts()).toBe(b1);
  });

  node(syn('shooter', 'bombard', 2), 'Canister Shells: every enemy a blast hits also takes a hit of the gun, a dozen at most, and no counter moves', () => {
    const { g, m, A: gun, B: mortar, id } = pair('shooter', 'bombard', 2);
    const N = num(id);
    never(gun); never(mortar);
    gun.s.crit = 0;
    const e = foe(g, m);
    const count = gun.ab[11];
    once(g, mortar); run(g, 0.6);
    expect(gun.dealt).toBeCloseTo(gun.s.dmg * N.damage, 6);
    expect(gun.ab[11]).toBe(count);
    for (let i = 0; i < 2 * N.max_hits; i++) foe(g, e, 1e12, 'mite', (i - N.max_hits) * 0.04, (i % 3 - 1) * 0.1);
    const d = gun.dealt;
    once(g, mortar); run(g, 0.6);
    expect((gun.dealt - d) / (gun.s.dmg * N.damage)).toBeCloseTo(N.max_hits, 6);
    expect(g.refundNode(m, id)).toBe(true);
    const d1 = gun.dealt;
    once(g, mortar); run(g, 0.6);
    expect(gun.dealt).toBe(d1);
  });

  node(syn('storm', 'plague', 2), 'Boil-Off: the first Arc strike on an enemy in a pool turns the pool into a wider, longer cloud, once', () => {
    const { g, m, A: arc, B: chem, id } = pair('storm', 'plague', 2);
    const N = num(id);
    never(arc);
    foe(g, m);
    run(g, 1.2);
    never(chem);
    const pool = g.zones.find((z) => z.kind === 'pool')!;
    expect(pool).toBeTruthy();
    const r = pool.r;
    once(g, arc);
    expect(pool.r).toBeCloseTo(Math.min(N.max_radius, r * N.radius_mul), 9);
    expect(pool.until - g.time).toBeGreaterThanOrEqual(N.life - 0.05);
    once(g, arc);
    expect(pool.r).toBeCloseTo(Math.min(N.max_radius, r * N.radius_mul), 9); // once per pool
  });

  node(syn('storm', 'plague', 3), 'Storm Cells: on a timer every pool strikes the toughest enemy in it with a share of the Arc\'s damage', () => {
    const { g, m, A: arc, id } = pair('storm', 'plague', 3);
    const N = num(id);
    never(arc);
    foe(g, m);
    run(g, 1.5);
    const d = arc.dealt, t0 = g.time;
    run(g, 4 / N.per_s);
    const strikes = (arc.dealt - d) / (arc.s.dmg * N.damage);
    expect(strikes).toBeGreaterThanOrEqual(3);
    expect(strikes).toBeLessThanOrEqual((g.time - t0) * N.max_per_s + 1);
    expect(arc.cd).toBeGreaterThan(1e8);
    expect(g.refundNode(m, id)).toBe(true);
    const d1 = arc.dealt;
    run(g, 2 / N.per_s);
    expect(arc.dealt).toBe(d1);
  });

  node(syn('treasury', 'snare', 2), 'Weigh Station: the first cold pulse that touches an enemy takes a toll of its kill gold, once in its life', () => {
    const { g, m, B: cryo, id } = pair('treasury', 'snare', 2);
    const N = num(id);
    never(cryo);
    const e = foe(g, m), boss = foe(g, m, 1e12, 'boss', 0.2);
    e.gold = 1000; boss.gold = 1000;
    const g0 = g.stats.goldEarned;
    once(g, cryo);
    expect(g.stats.goldEarned - g0).toBeCloseTo(1000 * g.mods.gold * (N.toll + N.boss_toll), 6);
    expect(e.shakePaid).toBeCloseTo(N.toll, 9); // it counts toward the x4 on its kill gold
    once(g, cryo);
    expect(g.stats.goldEarned - g0).toBeCloseTo(1000 * g.mods.gold * (N.toll + N.boss_toll), 6);
    expect(g.refundNode(m, id)).toBe(true);
    const fresh = foe(g, m, 1e12, 'brute', 0.1);
    fresh.gold = 1000;
    const g1 = g.stats.goldEarned;
    once(g, cryo);
    expect(g.stats.goldEarned).toBe(g1);
  });

  node(syn('treasury', 'snare', 3), 'Liquidation: every Nth payout freezes and gilds everything in the cold field; it is kept while the field is empty', () => {
    const { g, m, A: rig, B: cryo, id } = pair('treasury', 'snare', 3);
    const N = num(id);
    never(cryo);
    for (let i = 0; i < N.every_payouts * (N.kept + 2); i++) payout(g, rig);
    g.step(DT);
    expect(cryo.ab[19]).toBe(N.kept); // kept, up to its limit
    const a = foe(g, m), b = foe(g, m, 1e12, 'brute', 0.3), boss = foe(g, m, 1e12, 'boss', -0.3);
    g.step(DT);
    expect(frozen(g, a) && frozen(g, b)).toBe(true);
    expect(g.time < b.gildedUntil ? b.gilded : 0).toBeCloseTo(N.gilded, 9);
    expect(b.gildedUntil - g.time).toBeCloseTo(N.duration, 1);
    expect(boss.frozenUntil).toBe(0);
    expect(g.time < boss.gildedUntil ? boss.gilded : 0).toBeGreaterThanOrEqual(N.boss_gilded - 1e-9);
    expect(g.refundNode(m, id)).toBe(true);
    expect(cryo.ab[19]).toBe(0);
  });

  node(syn('treasury', 'bombard', 2), 'By the Heap: kills of the mortar close together are one heap, and each further kill of it pays more, up to its top', () => {
    const { g, m, B: mortar, id } = pair('treasury', 'bombard', 2);
    const N = num(id);
    never(mortar);
    const heap = (n: number): number[] => {
      const foes: SimEnemy[] = [];
      for (let i = 0; i < n; i++) foes.push(foe(g, m, 1, 'mite', i * 0.05));
      const texts: number[] = [];
      const before = g.stats.goldEarned;
      once(g, mortar); run(g, 0.6);
      expect(foes.every((e) => !e.alive)).toBe(true);
      texts.push(g.stats.goldEarned - before);
      run(g, N.window + 0.2);
      return texts;
    };
    const one = heap(1)[0];
    expect(heap(2)[0] / one).toBeCloseTo(2 + N.per_kill, 6);
    expect(heap(3)[0] / one).toBeCloseTo(3 + 3 * N.per_kill, 6);
    const big = 12;
    let want = 0;
    for (let i = 0; i < big; i++) want += 1 + Math.min(N.max, i * N.per_kill);
    expect(heap(big)[0] / one).toBeCloseTo(want, 6);
    expect(g.refundNode(m, id)).toBe(true);
    expect(heap(3)[0] / one).toBeCloseTo(3, 6);
  });

  node(syn('treasury', 'bombard', 3), 'Slag Pour: a scrap shell leaves a slag pool: Burning and Gilded while enemies stand in it, a few pools at most', () => {
    const { g, m, A: rig, B: mortar, id } = pair('treasury', 'bombard', 3);
    const N = num(id);
    never(mortar);
    const e = foe(g, m), boss = foe(g, m, 1e12, 'boss', 0.2);
    const slag = () => g.zones.filter((z) => z.kind === 'scar' && g.time < z.until);
    once(g, mortar); run(g, 0.6); // a plain shell leaves none
    expect(slag().length).toBe(0);
    payout(g, rig);
    run(g, 1);
    expect(slag().length).toBe(1);
    expect(slag()[0].r).toBeCloseTo(mortar.s.radius, 9);
    expect(e.burn).toBeCloseTo(mortar.s.dmg * N.burn_share, 6);
    expect(g.time < e.gildedUntil ? e.gilded : 0).toBeCloseTo(N.gilded, 9);
    expect(g.time < boss.gildedUntil ? boss.gilded : 0).toBeCloseTo(N.boss_gilded, 9);
    for (let i = 0; i < N.max_pools + 2; i++) { payout(g, rig); run(g, 1.1); }
    expect(slag().length).toBeLessThanOrEqual(N.max_pools);
    expect(g.refundNode(m, id)).toBe(true);
    expect(slag().length).toBe(0);
    run(g, N.linger + 2.5);
    expect(g.time < e.gildedUntil).toBe(false);
  });
});

// =====================================================================================================
describe('synergies: whole machines', () => {
  const PAIRS: [TowerId, TowerId][] = [];
  for (const d of SYNERGIES) if (d.rank === 3 && [1, 2, 3].every((r) => COVER.built.includes(syn(d.a, d.b, r)))) PAIRS.push([d.a, d.b]);

  /** A fixed-seed board: one machine per fully built pair with all three ranks, waves running. */
  function board(seed: number, withNodes = true, wave = 45): Game {
    const g = new Game({ seed, clock: CLOCK_MASTERY });
    poke(g).gold = 1e12; poke(g).lives = 1e9; poke(g).worldAge = 5; poke(g).wave = wave;
    PAIRS.forEach(([a, b], k) => {
      const nodes = pairNodes(a, b, 3);
      build(g, withNodes ? nodes : nodes.filter((n) => !n.startsWith('syn:')), k);
    });
    return g;
  }
  const print = (g: Game): string => JSON.stringify([
    g.time, g.wave, g.lives, g.gold, g.stats.kills, g.stats.dealt, g.stats.goldEarned, g.enemies.length, g.shells.length, g.zones.length,
    g.towers.map((t) => [t.type, t.kills, t.dealt, t.cd, t.s.rate, t.s.range, Array.from((t as SimTower).ab)]),
  ]);

  test('a machine that owns all three ranks of a pair fights with all of them at once', () => {
    expect(PAIRS.length).toBeGreaterThan(0);
    for (const [a, b] of PAIRS) {
      const { g, m, A, B } = pair(a, b, 3);
      for (let i = 0; i < 14; i++) foe(g, m, 1e7, i === 0 ? 'boss' : i % 3 ? 'mite' : 'brute', (i - 7) * 0.12, (i % 3 - 1) * 0.1);
      run(g, 12);
      expect(g.over).toBe(false);
      const weapons = [A, B].filter((t) => t.type !== 'rally' && t.type !== 'treasury');
      for (const t of weapons) expect(t.dealt).toBeGreaterThan(0);
      for (const t of [A, B]) for (const v of t.ab) expect(Number.isFinite(v)).toBe(true);
      // all three back: the machine is the two bare weapons again
      for (const r of [3, 2, 1]) expect(g.refundNode(m, syn(a, b, r))).toBe(true);
      for (const t of [A, B]) expect(t.hk.flags).toBe(0);
      run(g, 2);
    }
  });

  test('a fixed-seed run with synergies is the same run every time, also beside another game and through a save', () => {
    const play = (g: Game, s: number): void => { g.start(); run(g, s); };
    const a = board(5); play(a, 40);
    const b = board(5); play(b, 40);
    expect(print(b)).toBe(print(a));
    expect(a.stats.kills).toBeGreaterThan(50);
    // two games stepped in turn: nothing of one leaks into the other
    const c = board(5), d = board(9);
    c.start(); d.start();
    for (let i = 0; i < 40 * 60; i++) { c.step(DT); d.step(DT); }
    expect(print(c)).toBe(print(a));
    expect(print(d)).not.toBe(print(a));
    // the snapshot carries the nodes: the restored board has the same hook tables
    const h = Game.fromSave(JSON.parse(JSON.stringify(a.snapshot())), { clock: CLOCK_MASTERY })!;
    expect(h).not.toBe(null);
    expect(h.towers.map((t) => [(t as SimTower).hk.flags, Object.values((t as SimTower).hk).filter((v) => Array.isArray(v)).length]))
      .toEqual(a.towers.map((t) => [(t as SimTower).hk.flags, Object.values((t as SimTower).hk).filter((v) => Array.isArray(v)).length]));
    h.start(); run(h, 5);
    expect(h.over).toBe(false);
  });

  test('a crowded step with synergies owned stays cheap and keeps nothing', () => {
    const { heapStats } = require('bun:jsc') as { heapStats(): { objectCount: number } };
    const time = (withNodes: boolean): { ms: number; live: number; grown: number } => {
      const g = board(21, withNodes, 120);
      // more machines of the same builds, so that most of the board owns nodes
      let k = PAIRS.length;
      for (let rep = 0; rep < 2; rep++) for (const [a, b] of PAIRS) {
        if (k >= 30) break; // (the board holds 32 machines)
        const nodes = pairNodes(a, b, 3);
        build(g, withNodes ? nodes : nodes.filter((n) => !n.startsWith('syn:')), k++);
      }
      g.start();
      run(g, 20);
      for (let i = 0; i < 6 && g.enemies.length < 300; i++) { g.callWave(); run(g, 2); }
      Bun.gc(true);
      const objects = heapStats().objectCount;
      const t0 = performance.now();
      let live = 0;
      const steps = 1500;
      for (let i = 0; i < steps; i++) { g.step(DT); live += g.enemies.length; if (g.canCall && g.enemies.length < 250) g.callWave(); }
      const ms = (performance.now() - t0) / steps;
      Bun.gc(true);
      return { ms, live: live / steps, grown: heapStats().objectCount - objects };
    };
    time(true); // warm up
    const base = time(false), withSyn = time(true);
    console.log(`synergies: step ${withSyn.ms.toFixed(3)} ms with nodes (${withSyn.live.toFixed(0)} enemies alive), ${base.ms.toFixed(3)} ms without (${base.live.toFixed(0)}); objects kept over 1500 steps: ${withSyn.grown} against ${base.grown}`);
    expect(withSyn.live).toBeGreaterThan(40);
    // generous bounds (a shared machine): the same order of cost as the board without nodes, far inside a frame
    expect(withSyn.ms).toBeLessThan(Math.max(3 * base.ms, base.ms + 0.5));
    expect(withSyn.ms).toBeLessThan(4);
    // nothing piles up: what 1500 crowded steps leave behind is of the size the board without nodes leaves
    expect(withSyn.grown).toBeLessThan(Math.max(4 * Math.abs(base.grown), 20000));
  });
});
