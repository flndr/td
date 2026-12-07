// The Gunner's mechanics (src/rpg/sim/mechanics/gunner): every 'gunner.*' and 'gunner+*' id of
// src/rpg/data/weapons/gunner.ts, switched on through the model (newBuild / buy / pickSecondary inside the fight),
// with the numbers read from the tower's sheet.
//
// Each fight runs the Gunner's mechanics plus, for the Arc and Beam pairings, the OWNERS' shared mechanics
// ('arc.*' from mechanics/arc, 'beam.*' from mechanics/beam; no stand-in is needed now that they exist). The
// Cannon, Missile and Railgun pairings set their own explosions, homing and pierce, so their tests run without the
// other weapons' mechanics (whatever those add on a gun stays out of these numbers).
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Mod, NodeDef, NodeId, StatDef, WeaponId } from '../src/rpg/contract';
import { PAIRS, WEAPONS } from '../src/rpg/data';
import { coverage, createTestFight, units, type EnemyView, type FightEvent, type FightTest, type MechanicImpl, type TowerView } from '../src/rpg/sim';
import { ALL_MECHANICS } from '../src/rpg/sim/mechanics';
import { MECHANICS as GUNNER } from '../src/rpg/sim/mechanics/gunner';

/* ------------------------------------------------------------------ the data (tests read balance numbers here) */

const ALL_NODES: NodeDef[] = [
  ...Object.values(WEAPONS).flatMap((w) => [...w.primary, ...w.secondary.nodes]),
  ...Object.values(PAIRS).flatMap((p) => p?.nodes ?? []),
];
const ALL_STATS: StatDef[] = [
  ...Object.values(WEAPONS).flatMap((w) => [...w.stats, ...w.secondary.stats]),
  ...Object.values(PAIRS).flatMap((p) => p?.stats ?? []),
];
/** The value of `stat`'s modifier of `op` that `node` carries at `rank` (default its last rank): the number a
 *  test checks, read from the data so that a balance pass never has to touch a test. */
function modOf(node: NodeId, stat: string, op: Mod['op'] = 'add', rank?: number): number {
  const n = ALL_NODES.find((x) => x.id === node);
  if (!n) throw new Error(`no node ${node}`);
  const m = n.ranks[(rank ?? n.ranks.length) - 1].mods?.find((x) => x.stat === stat && x.op === op);
  if (!m) throw new Error(`${node} rank ${rank ?? n.ranks.length} has no ${op} ${stat}`);
  return m.value;
}
/** A stat's own base (StatDef.base), or a weapon's base value. */
function baseOf(stat: string, weapon: WeaponId = 'gunner'): number {
  const d = ALL_STATS.find((x) => x.id === stat);
  if (d?.base !== undefined) return d.base;
  const b = WEAPONS[weapon].base[stat];
  if (b === undefined) throw new Error(`no base for ${stat}`);
  return b;
}

/* ------------------------------------------------------------------ the bench */

/** A straight lane down column 4: x = 4.5, from y = -0.5 to y = 10.5; an enemy at lane distance d stands at
 *  y = d - 0.5. */
const LANE: [number, number][] = [[4, -1], [4, 10]];
/** Beside the lane: (5.5, 6.5), one tile from an enemy at d = 7. */
const SIDE: [number, number] = [5, 6];
/** Below the lane's end, in line with it: (4.5, 12.5). Its shots at an enemy on the lane fly along the lane, so the
 *  enemies behind the target stand in the shot's line. With 'first' the target is the one nearest the tower. */
const END: [number, number] = [4, 12];

const ARC_OWNER = ALL_MECHANICS.filter((m) => m.id.startsWith('arc.'));
const BEAM_OWNER = ALL_MECHANICS.filter((m) => m.id.startsWith('beam.'));

type Buy = NodeId | [NodeId, number];
interface Bench { f: FightTest; t: TowerView; s: Record<string, number> }

function bench(o: { weapon?: WeaponId; secondary?: WeaponId; nodes?: Buy[]; tile?: [number, number]; also?: readonly MechanicImpl<any>[]; seed?: number; level?: number }): Bench {
  const f = createTestFight({ seed: o.seed ?? 7, mechanics: [...GUNNER, ...(o.also ?? [])], waypoints: LANE });
  const [c, r] = o.tile ?? SIDE;
  const p = f.place(o.weapon ?? 'gunner', c, r);
  if (!p.ok) throw new Error(p.reason);
  const id = p.tower.id;
  f.setLevel(id, o.level ?? 40);
  if (o.secondary) { const s = f.pickSecondary(id, o.secondary); if (!s.ok) throw new Error(s.reason); }
  for (const n of o.nodes ?? []) {
    const [node, ranks] = Array.isArray(n) ? n : [n, 1];
    for (let k = 0; k < ranks; k++) { const b = f.buy(id, node); if (!b.ok) throw new Error(`${node}: ${b.reason}`); }
  }
  return { f, t: p.tower, s: p.tower.sheet.stats };
}

/** A still enemy with no armour (unless given) and a lot of health. */
function foe(f: FightTest, d: number, o: { hp?: number; armor?: number; shield?: number; off?: number } = {}): EnemyView {
  return f.spawn('mite', { d, hp: o.hp ?? 1e12, speed: 0, armor: o.armor ?? 0, shield: o.shield ?? 0, off: o.off ?? 0 });
}

function collect(f: FightTest, ticks: number): FightEvent[] {
  const out: FightEvent[] = [];
  for (let i = 0; i < ticks; i++) { f.step(); for (const e of f.drainEvents()) out.push({ ...e }); }
  return out;
}
/** Runs ticks and throws their events away (events not drained would turn up in the next collect). */
function skip(f: FightTest, ticks: number): void { for (let i = 0; i < ticks; i++) { f.step(); f.drainEvents(); } }
const isHit = (e: FightEvent) => e.type === 'hit' || e.type === 'crit';
const hitsOn = (evs: FightEvent[], id: number, cause?: string) => evs.filter((e) => isHit(e) && e.enemy === id && (!cause || e.cause === cause));
const fires = (evs: FightEvent[], cause: string, name?: string) => evs.filter((e) => e.type === 'fire' && e.cause === cause && (name === undefined || e.name === name));
const close = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));
const kill = (e: EnemyView) => { (e as { hp: number }).hp = 1e-3; };

/* Point fillers for the requirements of the hybrid nodes and keystones. */
const RAPID4: Buy[] = [['p:gunner/fire-rate', 3], 'p:gunner/spin-up'];                          // rapid 5
const HEAVY4: Buy[] = [['p:gunner/heavy-calibre', 3], 'p:gunner/stagger'];                      // heavy 5
const PREC4: Buy[] = [['p:gunner/extended-barrel', 3], 'p:gunner/optics'];                      // precision 4
const P10_RAPID: Buy[] = [['p:gunner/fire-rate', 3], ['p:gunner/spin-up', 2], ['p:gunner/coolant', 3]]; // p 10, rapid 10
const P10_MIX: Buy[] = [...RAPID4, ...HEAVY4];                                                     // p 10, rapid 5, heavy 5

/* ------------------------------------------------------------------ coverage */

describe('coverage', () => {
  test('every gunner.* and gunner+* mechanic is implemented and every Gunner stat is read', () => {
    const dir = join(import.meta.dir, '../src/rpg/sim/mechanics/gunner');
    const sources = readdirSync(dir).filter((n) => n.endsWith('.ts')).map((n) => readFileSync(join(dir, n), 'utf8'));
    const cov = coverage(GUNNER, sources);
    const mine = cov.mechanics.filter((m) => m.id.startsWith('gunner.') || m.id.startsWith('gunner+'));
    const declared = new Set([...WEAPONS.gunner.mechanics, ...WEAPONS.gunner.secondary.mechanics,
      ...Object.values(PAIRS).filter((p) => p?.primary === 'gunner').flatMap((p) => p!.mechanics)].map((m) => m.id));
    expect(mine.length).toBe(declared.size);
    expect(mine.filter((m) => !m.implemented).map((m) => m.id)).toEqual([]);
    expect(cov.unknown).toEqual([]);
    expect(cov.unreadStats.filter((s) => s.startsWith('gunner.') || s.startsWith('gunner+'))).toEqual([]);
  });
});

/* ------------------------------------------------------------------ the primary tree p:gunner */

describe('p:gunner', () => {
  test('Spin-Up: fire rate climbs over spinTime to +spinMax, holds 1 s without a target, then spins down', () => {
    const { f, t, s } = bench({ nodes: ['p:gunner/fire-rate', ['p:gunner/spin-up', 2]] });
    expect(t.sheet.has['gunner.spinUp']).toBe(true);
    const e = foe(f, 7);
    skip(f, Math.ceil(60 * (s['gunner.spinTime'] + 0.3)));
    expect(t.spin).toBeCloseTo(1, 6);
    const evs = collect(f, 60 * 3);
    const want = s.rate * (1 + s['gunner.spinMax'] / 100) * 3;
    expect(Math.abs(fires(evs, 'attack').length - want)).toBeLessThanOrEqual(1);
    kill(e);
    skip(f, 50);                                             // ~0.8 s without a target: still at full spin
    expect(t.target).toBe(-1);
    expect(t.spin).toBeCloseTo(1, 6);
    skip(f, 60);                                             // ~1.8 s idle: 0.8 s of spinning down
    expect(t.spin).toBeLessThan(1);
    expect(t.spin).toBeCloseTo(1 - (110 / 60 - 1) / s['gunner.spinTime'], 1);
  });

  test('Gatling: spin-up even without the Spin-Up node, spinMax points higher', () => {
    const { t } = bench({ nodes: [...P10_RAPID.slice(0, 2), 'p:gunner/twin-feed', 'p:gunner/gatling'] });
    expect(t.sheet.has['gunner.spinUp']).toBe(true);
    expect(t.sheet.stats['gunner.spinMax']).toBe(modOf('p:gunner/spin-up', 'gunner.spinMax') + modOf('p:gunner/gatling', 'gunner.spinMax'));
    const alone = bench({ nodes: [['p:gunner/fire-rate', 3], 'p:gunner/twin-feed', 'p:gunner/ricochet', 'p:gunner/gatling'] });
    expect(alone.t.sheet.has['gunner.spinUp']).toBe(true);
    expect(alone.s['gunner.spinMax']).toBe(modOf('p:gunner/gatling', 'gunner.spinMax'));
  });

  test('Gatling: glancing fire ricochets after every hit with glanceShare of the damage, never off armour', () => {
    const nodes: Buy[] = [['p:gunner/fire-rate', 3], 'p:gunner/twin-feed', 'p:gunner/ricochet', 'p:gunner/gatling'];
    const { f, t, s } = bench({ nodes });
    expect(t.sheet.has['gunner.glance'] && t.sheet.has['gunner.ricochet']).toBe(true);
    expect(s['gunner.ricochets']).toBe(modOf('p:gunner/ricochet', 'gunner.ricochets', 'add', 1) + modOf('p:gunner/gatling', 'gunner.ricochets'));
    const share = s['gunner.glanceShare'] / 100;
    const target = foe(f, 7);
    const side = foe(f, 7 - units(s['gunner.ricochetReach']) * 0.5);   // within reach, never the target ('first')
    const evs = collect(f, 60 * 2);
    expect(t.target).toBe(target.id);
    const glanced = hitsOn(evs, side.id).filter((x) => x.type === 'hit');
    expect(glanced.length).toBeGreaterThan(10);
    expect(glanced.some((x) => close(x.amount, s.damage * share))).toBe(true);
    // an armoured target: no bullet flies on from it, and its hits are lowered by the Gatling's armour malus
    const g = bench({ nodes });
    const plate = foe(g.f, 7, { armor: 1 });
    const beside = foe(g.f, 7 - units(s['gunner.ricochetReach']) * 0.5);
    const evs2 = collect(g.f, 60 * 2);
    expect(hitsOn(evs2, beside.id).length).toBe(0);
    const h = hitsOn(evs2, plate.id).find((x) => x.type === 'hit')!;
    expect(h.amount).toBeCloseTo(s.damage * (1 + s['gunner.apDamage'] / 100) - 1, 6);
    expect(s['gunner.apDamage']).toBe(modOf('p:gunner/gatling', 'gunner.apDamage'));
  });

  test('Twin Feed: every twinEvery-th shot fires a second bullet at the same target', () => {
    const { f, s } = bench({ nodes: [['p:gunner/fire-rate', 2], 'p:gunner/twin-feed'] });
    const e = foe(f, 7);
    const evs = collect(f, 60 * 10);
    const attacks = fires(evs, 'attack').length, repeats = fires(evs, 'repeat').length;
    expect(attacks).toBeGreaterThan(40);
    expect(repeats).toBe(Math.floor(attacks / s['gunner.twinEvery']));
    expect(hitsOn(evs, e.id, 'repeat').length).toBeGreaterThan(0);
  });

  test('Ricochet: a bullet that kills its target flies on to the nearest enemy within reach', () => {
    const run = (withRicochet: boolean) => {
      const nodes: Buy[] = [['p:gunner/fire-rate', 2], 'p:gunner/twin-feed'];
      if (withRicochet) nodes.push('p:gunner/ricochet');
      // beside the kill, at a right angle to the bullet's flight: a carried bullet re-aims at once
      const { f, t, s } = bench({ nodes });
      const a = foe(f, 7, { hp: 1 });                     // the target ('first'), dies to one bullet
      const b = foe(f, 7 - units(s['gunner.ricochetReach']) * 0.6);
      let killed = false;
      for (let k = 0; k < 120 && !killed; k++) { f.step(); killed = f.drainEvents().some((x) => x.type === 'kill' && x.enemy === a.id); }
      expect(killed).toBe(true);
      f.sell(t.id);                                        // only bullets already in flight hit from now on
      const after = hitsOn(collect(f, 60), b.id);
      return { after, dmg: s.damage, critMult: s.critMult };
    };
    const yes = run(true);
    expect(yes.after.length).toBe(1);
    expect([yes.dmg, yes.dmg * yes.critMult].some((v) => close(yes.after[0].amount, v))).toBe(true);
    expect(run(false).after.length).toBe(0);
  });

  test('Ricochet: a bullet whose target died in flight (another tower) turns to the nearest enemy within reach', () => {
    const turned = (withRicochet: boolean) => {
      const nodes: Buy[] = [['p:gunner/fire-rate', 2], 'p:gunner/twin-feed'];
      if (withRicochet) nodes.push('p:gunner/ricochet');
      const { f, t, s } = bench({ nodes });
      const a = foe(f, 7);
      const b = foe(f, 7 - units(s['gunner.ricochetReach']) * 0.6);
      for (let k = 0; k < 60 && !f.drainEvents().some((x) => x.type === 'fire'); k++) f.step();
      expect(f.projectiles.length).toBe(1);
      (a as { alive: boolean }).alive = false;             // killed by someone else before the bullet lands
      f.sell(t.id);
      return hitsOn(collect(f, 60), b.id).length;
    };
    expect(turned(true)).toBe(1);
    expect(turned(false)).toBe(0);
  });

  test('Armour-Piercing Rounds: shots ignore armorPen of the armour and deal +apDamage to armoured enemies', () => {
    const { f, s } = bench({ nodes: ['p:gunner/heavy-calibre', ['p:gunner/ap-rounds', 2]] });
    expect(s['gunner.armorPen']).toBe(modOf('p:gunner/ap-rounds', 'gunner.armorPen'));
    expect(s['gunner.apDamage']).toBe(modOf('p:gunner/ap-rounds', 'gunner.apDamage'));
    const e = foe(f, 7, { armor: 20 });
    const plain = hitsOn(collect(f, 60 * 2), e.id).filter((x) => x.type === 'hit');
    expect(plain.length).toBeGreaterThan(5);
    for (const h of plain) expect(h.amount).toBeCloseTo(s.damage * (1 + s['gunner.apDamage'] / 100) - 20 * (1 - s['gunner.armorPen'] / 100), 6);
    const { f: g, s: s2 } = bench({ nodes: ['p:gunner/heavy-calibre', ['p:gunner/ap-rounds', 2]] });
    const bare = foe(g, 7);                                // no armour: no bonus
    for (const h of hitsOn(collect(g, 60), bare.id).filter((x) => x.type === 'hit')) expect(h.amount).toBeCloseTo(s2.damage, 6);
  });

  test('Stun Rounds: every staggerEvery-th hit of the tower is a stun round of staggerTime', () => {
    const { f, s } = bench({ nodes: ['p:gunner/heavy-calibre', 'p:gunner/stagger'] });
    const e = foe(f, 7);
    const evs = collect(f, 60 * 6);
    const hits = hitsOn(evs, e.id);
    const stuns = evs.filter((x) => x.type === 'stun' && x.enemy === e.id);
    const n = s['gunner.staggerEvery'];
    expect(stuns.length).toBeGreaterThan(2);
    expect(stuns[0].time).toBe(hits[n - 1].time);          // the Nth hit stuns
    expect(stuns[0].amount).toBeCloseTo(s['gunner.staggerTime'], 6);
    expect(stuns.length).toBeLessThanOrEqual(Math.floor(hits.length / n));
    // while it is stunned it takes +staggerAmp from this tower; before the first stun, plain damage
    const t0 = stuns[0].time, t1 = t0 + stuns[0].amount;
    const during = hits.filter((x) => x.type === 'hit' && x.time > t0 + 1e-9 && x.time < t1 - 1e-9);
    expect(during.length).toBeGreaterThan(0);
    for (const h of during) expect(h.amount).toBeCloseTo(s.damage * (1 + s['gunner.staggerAmp'] / 100), 6);
    for (const h of hits.filter((x) => x.type === 'hit' && x.time < t0)) expect(h.amount).toBeCloseTo(s.damage, 6);
    expect(s['gunner.staggerAmp']).toBe(baseOf('gunner.staggerAmp'));
  });

  test('Autocannon: stuns more often and longer, stunned enemies take more, shots ignore more armour', () => {
    const { f, t, s } = bench({ nodes: [['p:gunner/heavy-calibre', 3], ['p:gunner/ap-rounds', 2], 'p:gunner/stagger', 'p:gunner/autocannon'] });
    const A = 'p:gunner/autocannon';
    expect(t.sheet.has['gunner.stagger'] && t.sheet.has['gunner.armorPen']).toBe(true);
    expect(s['gunner.staggerEvery']).toBe(baseOf('gunner.staggerEvery') + modOf(A, 'gunner.staggerEvery'));
    expect(s['gunner.staggerTime']).toBeCloseTo(baseOf('gunner.staggerTime') + modOf(A, 'gunner.staggerTime'), 9);
    expect(s['gunner.staggerAmp']).toBe(baseOf('gunner.staggerAmp') + modOf(A, 'gunner.staggerAmp'));
    expect(s['gunner.armorPen']).toBe(modOf('p:gunner/ap-rounds', 'gunner.armorPen') + modOf(A, 'gunner.armorPen'));
    const e = foe(f, 7, { armor: 30 });
    const evs = collect(f, 60 * 4);
    const hits = hitsOn(evs, e.id);
    const stun = evs.find((x) => x.type === 'stun' && x.enemy === e.id)!;
    expect(stun.time).toBe(hits[s['gunner.staggerEvery'] - 1].time);
    expect(stun.amount).toBeCloseTo(s['gunner.staggerTime'], 6);
    const plain = hits.find((x) => x.type === 'hit')!;
    expect(plain.amount).toBeCloseTo(s.damage * (1 + s['gunner.apDamage'] / 100) - 30 * (1 - s['gunner.armorPen'] / 100), 6);
  });

  test('Shredder: each hit on an armoured enemy strips shred of its armour for shredTime, up to shredMax, and exposes it as much', () => {
    const { f, s } = bench({ nodes: ['p:gunner/heavy-calibre', 'p:gunner/stagger', 'p:gunner/shredder'] });
    const e = foe(f, 7, { armor: 30 });
    const evs = collect(f, 60 * 4);
    const marks = evs.filter((x) => x.type === 'mark' && x.name === 'gunner.shred' && x.enemy === e.id).map((x) => x.amount);
    const step = s['gunner.shred'] / 100, max = s['gunner.shredMax'] / 100;
    expect(marks[0]).toBeCloseTo(step, 9);
    expect(marks[1]).toBeCloseTo(2 * step, 9);
    expect(Math.max(...marks)).toBeCloseTo(max, 9);
    // at full shred: armour x (1 - max) and +max damage taken (plus Stun Rounds' bonus while it is stunned)
    const amp = (h: FightEvent) => evs.some((x) => x.type === 'stun' && x.enemy === e.id && h.time > x.time + 1e-9 && h.time < x.time + x.amount - 1e-9) ? s['gunner.staggerAmp'] / 100 : 0;
    const last = hitsOn(evs, e.id).filter((x) => x.type === 'hit').pop()!;
    expect(last.amount).toBeCloseTo(s.damage * (1 + max + amp(last)) - 30 * (1 - max), 6);
    expect(f.enemy(e.id)!.status & 16).toBe(16);           // ST_EXPOSED: from every tower
    // an enemy without armour is neither shredded nor exposed
    const { f: h } = bench({ nodes: ['p:gunner/heavy-calibre', 'p:gunner/stagger', 'p:gunner/shredder'] });
    const bare = foe(h, 7);
    const evs3 = collect(h, 60 * 2);
    expect(evs3.some((x) => x.type === 'mark' && x.name === 'gunner.shred' && x.enemy === bare.id)).toBe(false);
    expect(h.enemy(bare.id)!.status & 48).toBe(0);
    // 3 s after the last hit the shred is gone: a fresh tower's first hit meets the full armour
    const { f: g, s: s2 } = bench({ nodes: ['p:gunner/heavy-calibre', 'p:gunner/stagger', 'p:gunner/shredder'] });
    const e2 = foe(g, 7, { armor: 30 });
    skip(g, 60);
    g.sell(g.towers[0].id);
    skip(g, 60 * 3 + 10);
    expect(g.enemy(e2.id)!.status & 32).toBe(0);           // ST_SHREDDED
    void s2;
  });

  test('Weak Point: every weakEvery-th hit on the same enemy is a critical hit (rank 2: every 4th)', () => {
    for (const ranks of [1, 2]) {
      const { f, s } = bench({ nodes: ['p:gunner/extended-barrel', ['p:gunner/weak-point', ranks]] });
      const n = s['gunner.weakEvery'];
      expect(n).toBe(baseOf('gunner.weakEvery') + (ranks === 1 ? 0 : modOf('p:gunner/weak-point', 'gunner.weakEvery', 'add', 2)));
      const e = foe(f, 7);
      const hits = hitsOn(collect(f, 60 * 5), e.id);
      for (let k = n - 1; k < hits.length; k += n) expect(hits[k].type).toBe('crit');
    }
  });

  test('Kill Order: aims at the enemy with the most health in range and deals it +priority damage', () => {
    const { f, t, s } = bench({ nodes: ['p:gunner/extended-barrel', 'p:gunner/weak-point', 'p:gunner/kill-order'] });
    foe(f, 7.3, { hp: 1e6 });                              // 'first' would take this one
    const big = foe(f, 6.7, { hp: 1e9 });
    const evs = collect(f, 60 * 2);
    expect(t.target).toBe(big.id);
    const plain = hitsOn(evs, big.id).filter((x) => x.type === 'hit');
    expect(plain.length).toBeGreaterThan(3);
    for (const h of plain) expect(h.amount).toBeCloseTo(s.damage * (1 + s['gunner.priority'] / 100), 6);
  });

  test('Steady Shot (Sniper): the first shot at each new target is a critical hit', () => {
    const { f, t } = bench({ nodes: [['p:gunner/extended-barrel', 3], ['p:gunner/optics', 3], 'p:gunner/weak-point', 'p:gunner/sniper'] });
    expect(t.sheet.has['gunner.steadyShot']).toBe(true);
    const a = foe(f, 7);
    const first = collect(f, 60 * 2);
    expect(hitsOn(first, a.id)[0].type).toBe('crit');
    const b = foe(f, 7.4);                                 // further along: the tower turns to it
    const second = collect(f, 60 * 2);
    expect(t.target).toBe(b.id);
    expect(hitsOn(second, b.id)[0].type).toBe('crit');
  });

  test('Big Game (Sniper): hits on champions and bosses deal +bossDamage', () => {
    const { f, t, s } = bench({ nodes: [['p:gunner/extended-barrel', 3], ['p:gunner/optics', 3], 'p:gunner/weak-point', 'p:gunner/sniper'] });
    expect(t.sheet.has['gunner.bigGame']).toBe(true);
    expect(s['gunner.bossDamage']).toBe(modOf('p:gunner/sniper', 'gunner.bossDamage'));
    const boss = f.spawn('boss', { d: 7, hp: 1e12, speed: 0, armor: 0 });
    const evs = collect(f, 60 * 3);
    const plain = hitsOn(evs, boss.id).filter((x) => x.type === 'hit');
    expect(plain.length).toBeGreaterThan(0);
    for (const h of plain) expect(h.amount).toBeCloseTo(s.damage * (1 + s['gunner.bossDamage'] / 100), 6);
    const { f: g, s: s2 } = bench({ nodes: [['p:gunner/extended-barrel', 3], ['p:gunner/optics', 3], 'p:gunner/weak-point', 'p:gunner/sniper'] });
    const mite = foe(g, 7);
    for (const h of hitsOn(collect(g, 60 * 3), mite.id).filter((x) => x.type === 'hit')) expect(h.amount).toBeCloseTo(s2.damage, 6);
  });
});

/* ------------------------------------------------------------------ the secondary tree s:gunner on other primaries */

describe('s:gunner on other primaries', () => {
  for (const weapon of ['railgun', 'beam'] as const) {
    test(`Wind-Up on ${weapon}: rate climbs over windTime to +windUp; a pause longer than windHold resets it`, () => {
      const { f, t, s } = bench({ weapon, secondary: 'gunner', nodes: ['s:gunner/quick-cycle', 's:gunner/wind-up'] });
      expect(t.sheet.has['gunner.windUp']).toBe(true);
      const e = foe(f, 7);
      skip(f, Math.ceil(60 * (s['gunner.windTime'] + 0.2)));
      expect(t.spin).toBeCloseTo(1, 6);
      const evs = collect(f, 60 * 4);
      const want = s.rate * (1 + s['gunner.windUp'] / 100) * 4;
      expect(Math.abs(fires(evs, 'attack').length - want)).toBeLessThanOrEqual(1.5);
      kill(e);
      skip(f, Math.ceil(60 * (s['gunner.windHold'] + 0.3)));
      expect(t.spin).toBe(0);
    });
  }

  test('Wind-Up where the wind-up is already on (Missile Launcher): wind-up +windUp points', () => {
    const before = bench({ weapon: 'missile', secondary: 'gunner', nodes: ['s:gunner/quick-cycle'] });
    const after = bench({ weapon: 'missile', secondary: 'gunner', nodes: ['s:gunner/quick-cycle', 's:gunner/wind-up'] });
    expect(before.t.sheet.has['gunner.windUp']).toBe(true);              // the pairing's gateway switched it on
    expect(after.s['gunner.windUp'] - before.s['gunner.windUp']).toBe(modOf('s:gunner/wind-up', 'gunner.windUp'));
  });

  test('Momentum on cannon: wind-up higher, kept through pauses of up to windHold', () => {
    const { f, t, s } = bench({ weapon: 'cannon', secondary: 'gunner', nodes: ['s:gunner/quick-cycle', 's:gunner/wind-up', 's:gunner/momentum'] });
    const without = bench({ weapon: 'cannon', secondary: 'gunner', nodes: ['s:gunner/quick-cycle', 's:gunner/wind-up'] }).s;
    expect(s['gunner.windUp'] - without['gunner.windUp']).toBe(modOf('s:gunner/momentum', 'gunner.windUp'));
    expect(s['gunner.windHold'] - without['gunner.windHold']).toBe(modOf('s:gunner/momentum', 'gunner.windHold'));
    const e = foe(f, 7);
    skip(f, 60 * 5);
    expect(t.spin).toBeCloseTo(1, 6);
    kill(e);
    skip(f, Math.floor(60 * (s['gunner.windHold'] - 0.5)));
    expect(t.spin).toBeCloseTo(1, 6);
    skip(f, 60);
    expect(t.spin).toBe(0);
  });

  for (const weapon of ['cannon', 'arc', 'missile'] as const) {
    test(`Hit Counter with Heavy Repeats on ${weapon}: every nth hit repeats the attack with countPower damage`, () => {
      const { f, t, s } = bench({ weapon, secondary: 'gunner', nodes: ['s:gunner/hit-counter', 's:gunner/echo-weight'] });
      expect(t.sheet.has['gunner.count']).toBe(true);
      const e = foe(f, 7);
      const evs = collect(f, 60 * 30);
      const attackHits = hitsOn(evs, e.id, 'attack').length;
      const repeats = fires(evs, 'repeat').length;
      expect(attackHits).toBeGreaterThan(s['gunner.nth'] * 3);
      expect(repeats).toBeGreaterThanOrEqual(Math.floor(attackHits / s['gunner.nth']) - 1);
      expect(repeats).toBeLessThanOrEqual(Math.floor(attackHits / s['gunner.nth']));
      const rep = hitsOn(evs, e.id, 'repeat').find((x) => x.type === 'hit')!;
      expect(rep.amount).toBeCloseTo(s.damage * s['gunner.countPower'] / 100, 6);
      expect(t.pipsMax).toBe(s['gunner.nth']);
    });
  }

  test('Fast Count on railgun: a repeat every nth hits (fewer), critical hits count twice', () => {
    const { f, s } = bench({ weapon: 'railgun', secondary: 'gunner', nodes: ['s:gunner/hit-counter', 's:gunner/crit-count'] });
    const nth = s['gunner.nth'];
    expect(nth).toBe(baseOf('gunner.nth') + modOf('s:gunner/crit-count', 'gunner.nth'));
    const e = foe(f, 7);
    const evs = collect(f, 60 * 60);
    const attack = hitsOn(evs, e.id, 'attack');
    const counted = attack.length + attack.filter((x) => x.type === 'crit').length;
    const repeats = fires(evs, 'repeat').length;
    expect(attack.some((x) => x.type === 'crit')).toBe(true);
    expect(repeats).toBeGreaterThanOrEqual(Math.floor(counted / nth) - 1);
    expect(repeats).toBeLessThanOrEqual(Math.floor(counted / nth));
  });

  test('Drumbeat on arc: repeats twice as often at less damage', () => {
    const { f, s } = bench({ weapon: 'arc', secondary: 'gunner', nodes: ['s:gunner/hit-counter', ['s:gunner/echo-weight', 2], 's:gunner/drumbeat'] });
    const D = 's:gunner/drumbeat';
    expect(s['gunner.nth']).toBe(Math.floor(baseOf('gunner.nth') * modOf(D, 'gunner.nth', 'mul')));
    expect(s['gunner.countPower']).toBeCloseTo((baseOf('gunner.countPower') + modOf('s:gunner/echo-weight', 'gunner.countPower', 'add', 2)) * modOf(D, 'gunner.countPower', 'mul'), 9);
    const e = foe(f, 7);
    const evs = collect(f, 60 * 12);
    const attackHits = hitsOn(evs, e.id, 'attack').length;
    expect(fires(evs, 'repeat').length).toBe(Math.floor(attackHits / s['gunner.nth']));
  });

  for (const weapon of ['beam', 'missile'] as const) {
    test(`Twin Trigger on ${weapon}: each attack repeats with a repeat% chance at full damage`, () => {
      const { f, t, s } = bench({ weapon, secondary: 'gunner', nodes: [['s:gunner/quick-cycle', 3], 's:gunner/twin-trigger'] });
      expect(t.sheet.has['gunner.repeat']).toBe(true);
      foe(f, 7);
      const evs = collect(f, 60 * 60);
      const attacks = fires(evs, 'attack').length, repeats = fires(evs, 'repeat').length;
      expect(attacks).toBeGreaterThan(150);
      expect(repeats / attacks).toBeGreaterThan(s['gunner.repeat'] / 100 - 0.07);
      expect(repeats / attacks).toBeLessThan(s['gunner.repeat'] / 100 + 0.07);
    });
  }
});

/* ------------------------------------------------------------------ gunner+arc */

describe('gunner+arc (with the Arc mastery owner\'s arc.* mechanics)', () => {
  const S3: Buy[] = ['s:arc/static-build-up'];
  const S6: Buy[] = [['s:arc/static-build-up', 3], 's:arc/heavy-discharge'];
  const X4: Buy[] = [['x:gunner+arc/rapid-charge', 2]];

  test('gateway: hits charge the enemy; a full enemy discharges (the Arc\'s arc.charge on a Gunner)', () => {
    const { f, t, s } = bench({ secondary: 'arc', also: ARC_OWNER });
    expect(t.sheet.has['arc.charge']).toBe(true);
    const e = foe(f, 7);
    const evs = collect(f, 60 * 3);
    const dis = hitsOn(evs, e.id, 'discharge');
    expect(dis.length).toBeGreaterThanOrEqual(2);
    expect(dis[0].amount).toBeCloseTo(s.damage * s['arc.discharge'] / 100, 6);
  });

  test('Shockbreaker: discharges deal shield x damage to shields', () => {
    const { f, s } = bench({ secondary: 'arc', also: ARC_OWNER, nodes: [...HEAVY4, ...S3, 'x:gunner+arc/shockbreaker'] });
    expect(s['gunner+arc.shield']).toBe(baseOf('gunner+arc.shield') + modOf('x:gunner+arc/shockbreaker', 'gunner+arc.shield', 'add', 1));
    const e = foe(f, 7, { hp: 1e9, shield: 1e9 });
    const dis = hitsOn(collect(f, 60 * 3), e.id, 'discharge');
    expect(dis.length).toBeGreaterThan(0);
    expect(dis[0].amount).toBeCloseTo(s.damage * s['arc.discharge'] / 100 * s['gunner+arc.shield'], 6);
  });

  test('Thunderstrike: a crit discharges its target at once, and that discharge jumps twice as far', () => {
    const run = (strike: boolean) => {
      const nodes: Buy[] = [...PREC4, ...S3];
      if (strike) nodes.push('x:gunner+arc/thunderstrike');
      const { f, s } = bench({ secondary: 'arc', also: ARC_OWNER, nodes, seed: 3 });
      const reach = units(s['arc.jumpRange']);
      const t0 = foe(f, 7);
      const far = foe(f, 7 - reach * 1.5);                 // beyond a jump, within two
      const evs = collect(f, 60 * 8);
      return { evs, t0, far };
    };
    const { evs, t0, far } = run(true);
    const firstCrit = hitsOn(evs, t0.id, 'attack').find((x) => x.type === 'crit')!;
    expect(firstCrit).toBeDefined();
    const dis = hitsOn(evs, t0.id, 'discharge');
    expect(dis[0].time).toBeLessThanOrEqual(firstCrit.time + 1e-9);   // before the charge could fill by hits
    expect(evs.some((x) => x.type === 'chain' && x.name === 'arc.charge' && x.enemy === far.id)).toBe(true);
    const plain = run(false);
    expect(plain.evs.some((x) => x.type === 'chain' && x.enemy === plain.far.id)).toBe(false);
  });

  test('Conductor Mesh: discharges jump to 1 more enemy (arc.jumps, read by the Arc)', () => {
    const { s } = bench({ secondary: 'arc', also: ARC_OWNER, nodes: [...RAPID4, 'p:gunner/heavy-calibre', ['s:arc/static-build-up', 3], 'x:gunner+arc/conductor-mesh'] });
    expect(s['arc.jumps']).toBe(baseOf('arc.jumps') + modOf('x:gunner+arc/conductor-mesh', 'arc.jumps'));
  });

  test('Thunderstorm (keystone): jumps leave stormCharge, discharges set off discharges, once a second per enemy', () => {
    const { f, t, s } = bench({ secondary: 'arc', also: ARC_OWNER, nodes: [...P10_RAPID, ...S6, ...X4, 'x:gunner+arc/thunderstorm'] });
    expect(t.sheet.has['gunner+arc.thunderstorm']).toBe(true);
    expect(s['gunner+arc.stormCharge']).toBe(modOf('x:gunner+arc/thunderstorm', 'gunner+arc.stormCharge'));
    const target = foe(f, 7.2);
    const crowd = [6.9, 6.6, 6.3, 6.0].map((d, k) => foe(f, d, { off: k % 2 ? 0.1 : -0.1 }));
    const evs = collect(f, 60 * 30);
    expect(t.target).toBe(target.id);
    const ids = new Set(crowd.map((e) => e.id));
    const chained = evs.filter((x) => isHit(x) && x.cause === 'discharge' && ids.has(x.enemy));
    expect(chained.length).toBeGreaterThan(0);              // never shot, only reached by lightning
    for (const e of [target, ...crowd]) {
      const times = hitsOn(evs, e.id, 'discharge').map((x) => x.time);
      for (let k = 1; k < times.length; k++) expect(times[k] - times[k - 1]).toBeGreaterThanOrEqual(1 - 1e-9);
    }
  });

  test('Overload Rounds (keystone): every 8th shot deals overloadDamage, fills the charge and jumps to 3 more', () => {
    const { f, s } = bench({ secondary: 'arc', also: ARC_OWNER, nodes: [...P10_RAPID, ...S6, ...X4, 'x:gunner+arc/overload-rounds'] });
    const target = foe(f, 7.2);
    for (const d of [6.9, 6.6, 6.3, 6.0]) foe(f, d);
    const evs = collect(f, 60 * 6);
    const attacks = fires(evs, 'attack');
    const rounds = fires(evs, 'attack', 'gunner+arc.overload');
    expect(rounds.length).toBe(Math.floor(attacks.length / s['gunner+arc.overloadEvery']));
    expect(attacks.indexOf(rounds[0])).toBe(s['gunner+arc.overloadEvery'] - 1);
    const big = hitsOn(evs, target.id, 'attack').filter((x) => x.type === 'hit' && close(x.amount, s.damage * s['gunner+arc.overloadDamage'] / 100));
    expect(big.length).toBeGreaterThan(0);
    const t0 = big[0].time;
    expect(evs.filter((x) => x.type === 'chain' && x.name === 'gunner+arc.overload' && x.time === t0).length).toBe(s['gunner+arc.overloadJumps']);
    // it fills the charge: the target discharges at the round, or (inside the Arc's once-a-second guard) stays full
    // and discharges at its first hit after the guard
    const dis = hitsOn(evs, target.id, 'discharge').map((x) => x.time);
    const before = dis.filter((x) => x < t0).pop() ?? -9;
    if (!dis.includes(t0)) {
      const next = dis.find((x) => x > t0)!;
      expect(next - before).toBeLessThan(1 + 0.2);
    }
  });

  test('Conductive Field (keystone): a field grows over 3 s, burns fieldDps of direct DPS, charges what is inside', () => {
    const { f, t, s } = bench({ secondary: 'arc', also: ARC_OWNER, nodes: [...P10_RAPID, ...S6, ...X4, 'x:gunner+arc/conductive-field'] });
    const target = foe(f, 7);
    const side = foe(f, 5.6);                              // inside the field, never shot ('first' takes the target)
    skip(f, 60 * 1.5);
    const half = f.fields.find((z) => z.look === 'gunner+arc.field')!;
    expect(half.r).toBeGreaterThan(0);
    expect(half.r).toBeLessThan(units(s['gunner+arc.fieldRadius']));
    const evs = collect(f, 60 * 8);
    expect(t.target).toBe(target.id);
    expect(f.fields.find((z) => z.look === 'gunner+arc.field')!.r).toBeCloseTo(units(s['gunner+arc.fieldRadius']), 6);
    const zone = hitsOn(evs, side.id, 'zone');
    expect(zone.length).toBeGreaterThan(10);
    expect(zone[zone.length - 1].amount).toBeCloseTo(s['gunner+arc.fieldDps'] / 100 * s.dps * 0.25, 6);
    expect(hitsOn(evs, side.id, 'discharge').length).toBeGreaterThan(0);   // 20 charge a second fills it
    kill(target); kill(side);
    skip(f, 30);
    expect(t.target).toBe(-1);
    expect(f.fields.some((z) => z.look === 'gunner+arc.field')).toBe(false);
  });
});

/* ------------------------------------------------------------------ gunner+beam */

describe('gunner+beam (with the Beam mastery owner\'s beam.* mechanics)', () => {
  const S3: Buy[] = ['s:beam/quick-lock'];
  const S5: Buy[] = [['s:beam/quick-lock', 2], 's:beam/concentrate'];
  const S6: Buy[] = [['s:beam/quick-lock', 2], ['s:beam/concentrate', 2]];
  const X4: Buy[] = [['x:gunner+beam/deep-lock', 2]];

  test('Target Lock (gateway): fire rate climbs with Lock to +lockRate x lockPower at full Lock', () => {
    const { f, t, s } = bench({ secondary: 'beam', also: BEAM_OWNER });
    expect(t.sheet.has['gunner+beam.targetLock']).toBe(true);
    foe(f, 7);
    skip(f, Math.ceil(60 * (s['beam.lockTime'] + 0.2)));
    expect(t.lock).toBeCloseTo(1, 6);
    const evs = collect(f, 60 * 4);
    const want = s.rate * (1 + s['gunner+beam.lockRate'] / 100 * s['beam.lockPower'] / 100) * 4;
    expect(Math.abs(fires(evs, 'attack').length - want)).toBeLessThanOrEqual(1);
  });

  test('Lock Volley: each time Lock fills, an instant volley of 8 bullets at the target', () => {
    const { f, t, s } = bench({ secondary: 'beam', also: BEAM_OWNER, nodes: [['p:gunner/fire-rate', 3], ['p:gunner/heavy-calibre', 3], ...S5, 'x:gunner+beam/lock-volley'] });
    const a = foe(f, 7);
    const evs = collect(f, Math.ceil(60 * (s['beam.lockTime'] + 2)));
    const volley = fires(evs, 'repeat', 'gunner+beam.volley');
    expect(volley.length).toBe(s['gunner+beam.volley']);
    expect(new Set(volley.map((x) => x.time)).size).toBe(1);   // all in one tick
    expect(hitsOn(evs, a.id, 'repeat').length).toBe(s['gunner+beam.volley']);
    const b = foe(f, 7.4);                                     // a new target: the Lock fills again
    const again = collect(f, Math.ceil(60 * (s['beam.lockTime'] + 1)));
    expect(t.target).toBe(b.id);
    expect(fires(again, 'repeat', 'gunner+beam.volley').length).toBe(s['gunner+beam.volley']);
  });

  test('Searing Lock: at full Lock shots ignore lockPen x lockPower of the armour and deal +lockSear x lockPower to it', () => {
    const { f, s } = bench({ secondary: 'beam', also: BEAM_OWNER, nodes: [...HEAVY4, ...S3, 'x:gunner+beam/searing-lock'] });
    const e = foe(f, 7, { armor: 20 });
    const early = hitsOn(collect(f, 60), e.id).find((x) => x.type === 'hit')!;
    expect(early.amount).toBeCloseTo(s.damage - 20, 6);
    skip(f, Math.ceil(60 * s['beam.lockTime']));
    const late = hitsOn(collect(f, 60), e.id).find((x) => x.type === 'hit')!;
    const lp = s['beam.lockPower'] / 100;
    expect(s['gunner+beam.lockSear']).toBe(modOf('x:gunner+beam/searing-lock', 'gunner+beam.lockSear'));
    expect(late.amount).toBeCloseTo(s.damage * (1 + s['gunner+beam.lockSear'] / 100 * lp) - 20 * (1 - s['gunner+beam.lockPen'] / 100 * lp), 6);
  });

  test('Tracking Optics: at full Lock crit chance +lockCrit x lockPower', () => {
    const { f, s } = bench({ secondary: 'beam', also: BEAM_OWNER, nodes: [...PREC4, ...S3, ['x:gunner+beam/tracking-optics', 2]], seed: 11 });
    const e = foe(f, 7);
    skip(f, Math.ceil(60 * (s['beam.lockTime'] + 0.2)));
    const hits = hitsOn(collect(f, 60 * 40), e.id, 'attack');
    const want = s.crit / 100 + s['gunner+beam.lockCrit'] / 100 * s['beam.lockPower'] / 100;
    const got = hits.filter((x) => x.type === 'crit').length / hits.length;
    expect(hits.length).toBeGreaterThan(400);
    expect(Math.abs(got - want)).toBeLessThan(0.05);
  });

  test('Fixation (keystone): keeps its target while it lives and stays in range', () => {
    const { f, t } = bench({ secondary: 'beam', also: BEAM_OWNER, nodes: [...P10_RAPID, ...S6, ...X4, 'x:gunner+beam/fixation'] });
    const a = foe(f, 7);
    skip(f, 30);
    foe(f, 7.5);                                               // further along: 'first' would switch
    skip(f, 60 * 2);
    expect(t.target).toBe(a.id);
    kill(a);
    skip(f, 10);
    expect(t.target).not.toBe(a.id);
    expect(t.target).not.toBe(-1);
  });

  test('Tracer Beam (keystone): at full Lock every enemy on the line to the target takes tracer of direct DPS', () => {
    const { f, t, s } = bench({ secondary: 'beam', also: BEAM_OWNER, tile: END, nodes: [...P10_RAPID, ...S6, ...X4, 'x:gunner+beam/tracer-beam'] });
    f.setTargeting(t.id, 'last');
    const far = foe(f, 10.1);                                   // the target: furthest from the tower
    const mid = foe(f, 10.6);                                   // between the tower and the target
    skip(f, Math.ceil(60 * (s['beam.lockTime'] - 0.3)));
    expect(t.target).toBe(far.id);
    expect(f.links.some((l) => l.kind === 'tracer')).toBe(false);
    const evs = collect(f, 60 * 3);
    expect(f.links.some((l) => l.kind === 'tracer' && l.b === far.id)).toBe(true);
    const burn = hitsOn(evs, mid.id, 'link');
    expect(burn.length).toBeGreaterThan(5);
    expect(burn[0].amount).toBeCloseTo(s['gunner+beam.tracer'] / 100 * s.dps * 0.25, 6);
    expect(hitsOn(evs, far.id, 'link').length).toBeGreaterThan(5);
  });

  test('Rolling Lock (keystone): a kill adds killLock Lock on the next target', () => {
    const lockAfterKill = (rolling: boolean) => {
      const nodes: Buy[] = [...P10_RAPID, ...S6, ...X4];
      nodes.push(rolling ? 'x:gunner+beam/rolling-lock' : 'x:gunner+beam/tracer-beam');
      const { f, t, s } = bench({ secondary: 'beam', also: BEAM_OWNER, nodes });
      const a = foe(f, 7.2);
      foe(f, 6.8);
      skip(f, Math.ceil(60 * (s['beam.lockTime'] + 0.5)));
      expect(t.lock).toBeCloseTo(1, 6);
      kill(a);
      for (let k = 0; k < 30 && f.enemy(a.id); k++) skip(f, 1);
      skip(f, 2);
      return { lock: t.lock, keep: s['beam.lockKeep'] / 100, add: s['gunner+beam.killLock'] / 100, tick: 2 / 60 / s['beam.lockTime'] };
    };
    const r = lockAfterKill(true);
    expect(r.keep).toBeCloseTo((baseOf('beam.lockKeep') + modOf('x:gunner+beam/rolling-lock', 'beam.lockKeep')) / 100, 9);
    expect(r.lock).toBeGreaterThanOrEqual(r.keep + r.add - 1e-6);
    expect(r.lock).toBeLessThanOrEqual(r.keep + r.add + r.tick + 1e-6);
    const plain = lockAfterKill(false);
    expect(plain.lock).toBeLessThan(plain.keep + plain.tick + 1e-6);
  });
});

/* ------------------------------------------------------------------ gunner+cannon */

describe('gunner+cannon', () => {
  const S3: Buy[] = ['s:cannon/payload'];
  const S5: Buy[] = [['s:cannon/payload', 3]];
  const S6: Buy[] = [['s:cannon/payload', 3], 's:cannon/wide-charges'];
  const X4: Buy[] = [['x:gunner+cannon/quick-belt', 2]];
  const explosions = (evs: FightEvent[], name: string) => evs.filter((x) => x.type === 'explosion' && x.name === name);

  test('Detonator Rounds (gateway): every blastEvery-th hit deals blastMult and explodes for payload around it', () => {
    const { f, t, s } = bench({ secondary: 'cannon' });
    expect(t.sheet.has['gunner+cannon.blast']).toBe(true);
    const target = foe(f, 7.2);
    const near = foe(f, 6.9);
    const evs = collect(f, 60 * 6);
    const hits = hitsOn(evs, target.id);
    const n = Math.max(3, Math.round(s['gunner+cannon.blastEvery'] * s['cannon.fuse'] / 100));
    const blasts = explosions(evs, 'gunner+cannon.blast');
    expect(blasts.length).toBe(Math.floor(hits.length / n));
    const round = hits[n - 1];
    expect(blasts[0].time).toBe(round.time);
    const power = s.damage * s['gunner+cannon.blastMult'] * (round.type === 'crit' ? s.critMult : 1);
    expect(round.amount).toBeCloseTo(power, 6);
    expect(blasts[0].amount).toBeCloseTo(power * s['cannon.payload'] / 100, 6);
    expect(blasts[0].r).toBeCloseTo(units(s['cannon.radius']), 9);
    expect(hitsOn(evs, near.id, 'explosion').length).toBe(blasts.length);
    expect(hitsOn(evs, target.id, 'explosion').length).toBe(0);      // its own blast spares the round's target
  });

  test('Short Fuse shortens the count of explosive rounds', () => {
    const { f, s } = bench({ secondary: 'cannon', nodes: [['s:cannon/short-fuse', 2]] });
    expect(s['cannon.fuse']).toBeLessThan(baseOf('cannon.fuse'));
    const n = Math.max(3, Math.round(s['gunner+cannon.blastEvery'] * s['cannon.fuse'] / 100));
    expect(n).toBeLessThan(s['gunner+cannon.blastEvery']);
    const e = foe(f, 7.2);
    foe(f, 6.9);
    const evs = collect(f, 60 * 4);
    const hits = hitsOn(evs, e.id);
    const at = explosions(evs, 'gunner+cannon.blast').map((b) => hits.findIndex((h) => h.time === b.time));
    expect(at.slice(0, 3)).toEqual([n - 1, 2 * n - 1, 3 * n - 1]);
  });

  test('Primed Crits: every critical hit explodes too', () => {
    const { f, s } = bench({ secondary: 'cannon', nodes: [...PREC4, ...S3, 'x:gunner+cannon/primed-crits'] });
    const target = foe(f, 7.2);
    foe(f, 6.9);
    const evs = collect(f, 60 * 15);
    const primed = explosions(evs, 'gunner+cannon.primedCrits');
    const crits = hitsOn(evs, target.id).filter((x) => x.type === 'crit');
    expect(primed.length).toBeGreaterThan(0);
    for (const p of primed) {
      const c = crits.find((x) => x.time === p.time)!;
      expect(c).toBeDefined();
      expect(p.amount).toBeCloseTo(c.amount * s['cannon.payload'] / 100, 6);
    }
    const rounds = explosions(evs, 'gunner+cannon.blast').length;
    expect(primed.length + rounds).toBeGreaterThanOrEqual(crits.length);   // every crit explodes (once)
  });

  test('Fire Discipline: an explosion that hits 3 or more enemies counts as 3 hits toward the next round', () => {
    const { f, s } = bench({ secondary: 'cannon', nodes: [...RAPID4, 'p:gunner/heavy-calibre', ...S5, 'x:gunner+cannon/fire-discipline'] });
    const target = foe(f, 7.2);
    for (const d of [7.0, 6.9, 6.8]) foe(f, d, { off: 0.1 });
    const evs = collect(f, 60 * 8);
    const n = s['gunner+cannon.blastEvery'];
    const hits = hitsOn(evs, target.id, 'attack').concat(hitsOn(evs, target.id, 'repeat')).sort((a, b) => a.time - b.time);
    const at = explosions(evs, 'gunner+cannon.blast').map((b) => hits.findIndex((h) => h.time === b.time));
    expect(at.length).toBeGreaterThan(3);
    expect(at[0]).toBe(n - 1);
    for (let k = 1; k < at.length; k++) expect(at[k] - at[k - 1]).toBe(n - s['gunner+cannon.disciplineHits']);
    // two enemies caught (the round's own target is spared): no bonus
    const g = bench({ secondary: 'cannon', nodes: [...RAPID4, 'p:gunner/heavy-calibre', ...S5, 'x:gunner+cannon/fire-discipline'] });
    const t2 = foe(g.f, 7.2);
    for (const d of [7.0, 6.9]) foe(g.f, d, { off: 0.1 });
    const evs2 = collect(g.f, 60 * 8);
    const hits2 = hitsOn(evs2, t2.id, 'attack').concat(hitsOn(evs2, t2.id, 'repeat')).sort((x, y) => x.time - y.time);
    const at2 = explosions(evs2, 'gunner+cannon.blast').map((b2) => hits2.findIndex((h) => h.time === b2.time));
    for (let k = 1; k < at2.length; k++) expect(at2[k] - at2[k - 1]).toBe(n);
  });

  test('Saturation Barrage (keystone): every 40 hits, 6 shells over 1.5 s on the crowd, 200% of damage each', () => {
    const { f, s } = bench({ secondary: 'cannon', nodes: [...P10_RAPID, ...S6, ...X4, 'x:gunner+cannon/saturation-barrage'] });
    foe(f, 7.2);
    for (const d of [7.0, 6.8, 6.6]) foe(f, d);
    const evs = collect(f, 60 * 12);
    const shells = explosions(evs, 'gunner+cannon.barrage');
    const per = s['gunner+cannon.barrageShells'];
    expect(shells.length).toBeGreaterThanOrEqual(2 * per);
    for (let g = 0; g + per <= shells.length; g += per) {
      expect(shells[g + per - 1].time - shells[g].time).toBeCloseTo(s['gunner+cannon.barrageSpan'], 1);
      if (g > 0) expect(shells[g].time - shells[g - per].time).toBeGreaterThanOrEqual(s['gunner+cannon.barrageGuard'] - 1e-9);
    }
    for (const b of shells) expect(b.amount).toBeCloseTo(s.damage * s['gunner+cannon.barrageDamage'] / 100, 6);
    expect(fires(evs, 'attack').length).toBeGreaterThan(s['gunner+cannon.barrageEvery']);
  });

  test('Shell Rounds (keystone): every hit explodes, explosive rounds keep their x blastMult', () => {
    const { f, s } = bench({ secondary: 'cannon', nodes: [...P10_RAPID, ...S6, ...X4, 'x:gunner+cannon/shell-rounds'] });
    const target = foe(f, 7.2);
    foe(f, 6.9);
    const evs = collect(f, 60 * 4);
    const hits = hitsOn(evs, target.id);
    const shell = explosions(evs, 'gunner+cannon.shellRounds').length, round = explosions(evs, 'gunner+cannon.blast').length;
    expect(shell + round).toBe(hits.length);
    expect(round).toBe(Math.floor(hits.length / Math.max(3, Math.round(s['gunner+cannon.blastEvery'] * s['cannon.fuse'] / 100))));
  });

  test('Limpet Rounds (keystone): limpetMax charges go off as one explosion; the rest go off when it dies', () => {
    const { f, s } = bench({ secondary: 'cannon', nodes: [...P10_RAPID, ...S6, ...X4, 'x:gunner+cannon/limpet-rounds'] });
    const e = foe(f, 7);
    const evs = collect(f, 60 * 3);
    const max = s['gunner+cannon.limpetMax'];
    const hits = hitsOn(evs, e.id);
    const limpets = explosions(evs, 'gunner+cannon.limpet');
    expect(limpets.length).toBeGreaterThan(0);
    expect(limpets[0].time).toBe(hits[max - 1].time);
    const load = (hs: FightEvent[]) => hs.reduce((a, h) => a + h.amount, 0) * s['gunner+cannon.limpetDamage'] / 100;
    expect(limpets[0].amount).toBeCloseTo(load(hits.slice(0, max)), 6);     // a share of what each hit did
    expect(hitsOn(evs, e.id, 'explosion').length).toBe(limpets.length);   // it carries them: it is caught too
    // death: whatever is stuck goes off where it dies
    const g = bench({ secondary: 'cannon', nodes: [...P10_RAPID, ...S6, ...X4, 'x:gunner+cannon/limpet-rounds'] });
    const v = foe(g.f, 7);
    let stuck = 0, boom: FightEvent | undefined;
    const struck: FightEvent[] = [];
    for (let k = 0; k < 600 && !boom; k++) {
      g.f.step();
      for (const x of g.f.drainEvents()) {
        if (isHit(x) && x.enemy === v.id && x.cause === 'attack') { stuck++; struck.push({ ...x }); }
        if (x.type === 'explosion' && x.name === 'gunner+cannon.limpet') boom = { ...x };
      }
      if (stuck === 3 && !boom) kill(v);
    }
    expect(boom).toBeDefined();
    expect(struck.length).toBe(4);                         // 3 + the killing hit
    // the killing hit loads what it dealt and its overkill: its full damage, here the plain hit or its crit
    const first3 = load(struck.slice(0, 3));
    const kill4 = [s.damage, s.damage * s.critMult].map((d) => first3 + d * s['gunner+cannon.limpetDamage'] / 100);
    expect(kill4.some((x) => close(boom!.amount, x))).toBe(true);
  });
});

/* ------------------------------------------------------------------ gunner+missile */

describe('gunner+missile', () => {
  const S3: Buy[] = ['s:missile/guided-impact'];
  const S6: Buy[] = [['s:missile/guided-impact', 3], 's:missile/redirect'];
  const X4: Buy[] = [['x:gunner+missile/micro-rockets', 2]];

  test('Seeker Rounds (gateway): a bullet whose target dies first turns to another enemy within seekReach', () => {
    const turned = (secondary: WeaponId | undefined) => {
      // close beside the target, at a right angle to the flight: a straight bullet passes it, a turned one re-aims
      const { f, t } = bench({ secondary });
      const a = foe(f, 7);
      const b = foe(f, 6.2);
      for (let k = 0; k < 60 && !f.drainEvents().some((x) => x.type === 'fire'); k++) f.step();
      expect(f.projectiles.length).toBe(1);
      (a as { alive: boolean }).alive = false;             // dies before the bullet lands
      f.sell(t.id);
      return hitsOn(collect(f, 60), b.id).length;
    };
    expect(turned('missile')).toBe(1);
    expect(turned(undefined)).toBe(0);
  });

  test('Fan Tracking: bullets in a row spread over up to fanTargets enemies, never at one as good as dead', () => {
    const { f, s } = bench({ secondary: 'missile', nodes: [...RAPID4, ...S3, 'x:gunner+missile/fan-tracking'] });
    const n = s['gunner+missile.fanTargets'];
    // apart enough that a bullet at one does not cross another (bullets hit whatever their path crosses)
    const group = [7.4, 6.9, 6.4, 5.9].map((d) => foe(f, d));
    const weak = foe(f, 7.9, { hp: 1 });
    const evs = collect(f, 60 * 4);
    const hit = group.map((e) => hitsOn(evs, e.id).length);
    expect(hitsOn(evs, weak.id).length).toBe(1);
    expect(hit.filter((x) => x > 0).length).toBeLessThanOrEqual(n);
    expect(hit.filter((x) => x > 5).length).toBe(n);
    const atWeak = evs.filter((x) => x.type === 'fire' && close(x.x1, weak.x, 1e-9) && close(x.y1, weak.y, 1e-9));
    expect(atWeak.length).toBeLessThanOrEqual(1);
  });

  test('Micro-Rockets: every rocketEvery-th shot homes in and explodes for rocketDamage within 4', () => {
    const { f, s } = bench({ secondary: 'missile', nodes: [...RAPID4, 'p:gunner/heavy-calibre', ...S3, 'x:gunner+missile/micro-rockets'] });
    const target = foe(f, 7.2);
    const near = foe(f, 6.8);
    const evs = collect(f, 60 * 4);
    const attacks = fires(evs, 'attack');
    const rockets = fires(evs, 'attack', 'gunner+missile.rocket');
    expect(rockets.length).toBe(Math.floor(attacks.length / s['gunner+missile.rocketEvery']));
    const booms = evs.filter((x) => x.type === 'explosion' && x.name === 'gunner+missile.rocket');
    expect(booms.length).toBeGreaterThanOrEqual(rockets.length - 1);
    expect(booms[0].amount).toBeCloseTo(s.damage * s['gunner+missile.rocketDamage'] / 100, 6);
    expect(booms[0].r).toBeCloseTo(units(s['gunner+missile.rocketRadius']), 9);
    expect(hitsOn(evs, target.id, 'explosion').length).toBe(booms.length);
    expect(hitsOn(evs, near.id, 'explosion').length).toBe(booms.length);
  });

  test('Swarm Fire (keystone): each bullet that hits splits into fragments with fragmentDamage of its damage', () => {
    const { f, s } = bench({ secondary: 'missile', nodes: [...P10_MIX, ...S6, ...X4, 'x:gunner+missile/swarm-fire'] });
    const target = foe(f, 7.2);
    const others = [6.9, 6.7].map((d) => foe(f, d));
    const evs = collect(f, 60 * 4);
    const bullets = hitsOn(evs, target.id, 'attack').length + hitsOn(evs, target.id, 'repeat').length;
    const frags = others.flatMap((e) => hitsOn(evs, e.id, 'projectile'));
    expect(Math.abs(frags.length - bullets * s['gunner+missile.fragments'])).toBeLessThanOrEqual(s['gunner+missile.fragments'] * 2);
    const plain = frags.find((x) => x.type === 'hit')!;
    expect(plain.amount).toBeCloseTo(s.damage * s['gunner+missile.fragmentDamage'] / 100, 6);
    expect(hitsOn(evs, target.id, 'projectile').length).toBe(0);   // they seek other enemies
  });

  test('Rocket Battery (keystone): rockets more often, rocketDamage of the damage', () => {
    const { f, s } = bench({ secondary: 'missile', nodes: [...P10_MIX, ...S6, ...X4, 'x:gunner+missile/rocket-battery'] });
    const RB = 'x:gunner+missile/rocket-battery';
    const every = Math.floor((baseOf('gunner+missile.rocketEvery') + modOf('x:gunner+missile/micro-rockets', 'gunner+missile.rocketEvery', 'add', 2)) * modOf(RB, 'gunner+missile.rocketEvery', 'mul'));
    expect(s['gunner+missile.rocketEvery']).toBe(every);
    expect(s['gunner+missile.rocketDamage']).toBe(baseOf('gunner+missile.rocketDamage') + modOf(RB, 'gunner+missile.rocketDamage'));
    foe(f, 7.2);
    const evs = collect(f, 60 * 3);
    expect(fires(evs, 'attack', 'gunner+missile.rocket').length).toBe(Math.floor(fires(evs, 'attack').length / every));
    expect(evs.find((x) => x.type === 'explosion')!.amount).toBeCloseTo(s.damage * s['gunner+missile.rocketDamage'] / 100, 6);
  });
});

/* ------------------------------------------------------------------ gunner+railgun */

describe('gunner+railgun', () => {
  const S3: Buy[] = ['s:railgun/penetrator-core'];
  const S5: Buy[] = [['s:railgun/penetrator-core', 3]];
  const S6: Buy[] = [['s:railgun/penetrator-core', 3], 's:railgun/hardened-tips'];
  const X4: Buy[] = ['x:gunner+railgun/riddle', 'x:gunner+railgun/hardened-jackets'];
  /** A queue on the lane, from the target (nearest the tower) back. */
  const queue = (f: FightTest, n: number, gap = 0.3) => Array.from({ length: n }, (_, k) => foe(f, 10.6 - gap * k));

  test('Penetrator Rounds (gateway): bullets pierce passes enemies losing passLoss; pierced enemies count for Stun Rounds', () => {
    const { f, s } = bench({ secondary: 'railgun', tile: END, nodes: ['p:gunner/heavy-calibre', 'p:gunner/stagger'] });
    const [a, b, c] = queue(f, 3);
    const evs = collect(f, 60 * 4);
    expect(hitsOn(evs, a.id).length).toBeGreaterThan(10);
    const pierced = hitsOn(evs, b.id).filter((x) => x.type === 'hit');
    expect(pierced.length).toBeGreaterThan(10);
    expect(pierced[0].amount).toBeCloseTo(s.damage * (1 - s['railgun.passLoss'] / 100), 6);
    expect(hitsOn(evs, c.id).length).toBe(0);              // one enemy pierced
    // the tower's hits counted together, the pierced ones too: every staggerEvery-th of them is a stun round, and
    // the pierced enemy b is stunned by one
    const n = s['gunner.staggerEvery'];
    const all = evs.filter((x) => isHit(x) && (x.enemy === a.id || x.enemy === b.id) && x.cause === 'attack');
    const onB = evs.find((x) => x.type === 'stun' && x.enemy === b.id)!;
    expect(onB).toBeDefined();
    expect(all.findIndex((x) => x.enemy === b.id && x.time === onB.time) % n).toBe(n - 1);
  });

  test('Riddle: every riddleEvery-th bullet pierces every enemy in its line with no loss', () => {
    const { f, s } = bench({ secondary: 'railgun', tile: END, nodes: [...RAPID4, ...S3, 'x:gunner+railgun/riddle'] });
    const line = queue(f, 5);
    const evs = collect(f, 60 * 4);
    const attacks = fires(evs, 'attack').length;
    const lastHits = hitsOn(evs, line[4].id);
    expect(Math.abs(lastHits.length - Math.floor(attacks / s['gunner+railgun.riddleEvery']))).toBeLessThanOrEqual(1);
    for (const h of lastHits.filter((x) => x.type === 'hit')) expect(h.amount).toBeCloseTo(s.damage, 6);
  });

  test('Piercing Crits: a critical hit pierces every enemy in its line at full damage', () => {
    const { f, s } = bench({ secondary: 'railgun', tile: END, nodes: [...PREC4, ...S3, 'x:gunner+railgun/piercing-crits'] });
    const line = queue(f, 5);
    const evs = collect(f, 60 * 10);
    const crits = hitsOn(evs, line[0].id).filter((x) => x.type === 'crit');
    expect(crits.length).toBeGreaterThan(0);
    const tail = hitsOn(evs, line[4].id);
    for (const c of crits) {                               // the bullet flies on: the last of the line within 0.2 s
      const h = tail.find((x) => x.time >= c.time && x.time <= c.time + 0.2);
      expect(h).toBeDefined();
      if (h!.type === 'hit') expect(h!.amount).toBeCloseTo(s.damage, 6);
    }
    const plain = hitsOn(evs, line[0].id).filter((x) => x.type === 'hit');
    expect(hitsOn(evs, line[4].id).length).toBeLessThan(plain.length);
  });

  test('Long Bore: bullets pierce 1 more enemy (railgun.passes)', () => {
    const { s } = bench({ secondary: 'railgun', nodes: ['p:gunner/fire-rate', ['p:gunner/heavy-calibre', 3], ['p:gunner/extended-barrel', 2], ...S5, 'x:gunner+railgun/long-bore'] });
    expect(s['railgun.passes']).toBe(baseOf('railgun.passes') + modOf('x:gunner+railgun/long-bore', 'railgun.passes'));
  });

  test('Kinetic Spike (keystone): bullets lose nothing as they pierce and gain spike per enemy pierced', () => {
    const { f, s } = bench({ secondary: 'railgun', tile: END, nodes: [...P10_MIX, ...S6, ...X4, 'x:gunner+railgun/kinetic-spike'] });
    const [a, b] = queue(f, 3);
    const evs = collect(f, 60 * 2);
    const first = hitsOn(evs, a.id, 'attack').find((x) => x.type === 'hit')!;
    const second = hitsOn(evs, b.id, 'attack').find((x) => x.type === 'hit')!;
    expect(first.amount).toBeCloseTo(s.damage, 6);
    expect(second.amount).toBeCloseTo(s.damage * (1 + s['gunner+railgun.spike'] / 100), 6);
  });

  test('Rail Round (keystone): every railEvery-th shot is an instant rail of railDamage through the whole line', () => {
    const { f, t, s } = bench({ secondary: 'railgun', tile: END, nodes: [...P10_MIX, ...S6, ...X4, 'x:gunner+railgun/rail-round'] });
    const line = queue(f, 6, 0.18).filter((e) => Math.hypot(e.x - t.x, e.y - t.y) < units(s.range) - 0.2);
    expect(line.length).toBeGreaterThan(2);
    const evs = collect(f, 60 * 4);
    const attacks = fires(evs, 'attack');
    const rails = fires(evs, 'attack', 'gunner+railgun.railRound');
    expect(rails.length).toBeGreaterThan(0);
    expect(attacks.indexOf(rails[0])).toBe(s['gunner+railgun.railEvery'] - 1);
    for (const e of line) {
      const h = hitsOn(evs, e.id).find((x) => x.time === rails[0].time)!;
      expect(h).toBeDefined();
      if (h.type === 'hit') expect(h.amount).toBeCloseTo(s.damage * s['gunner+railgun.railDamage'] / 100, 6);
    }
  });
});

/* ------------------------------------------------------------------ with every weapon's mechanics (the real registry) */

describe('integration: the default registry', () => {
  const builds: [WeaponId, Buy[]][] = [
    ['arc', [...P10_RAPID, ['s:arc/static-build-up', 3], 's:arc/heavy-discharge', ['x:gunner+arc/rapid-charge', 2], 'x:gunner+arc/thunderstorm']],
    ['beam', [...P10_RAPID, ['s:beam/quick-lock', 2], ['s:beam/concentrate', 2], ['x:gunner+beam/deep-lock', 2], 'x:gunner+beam/tracer-beam']],
    ['cannon', [...P10_RAPID, ['s:cannon/payload', 3], 's:cannon/wide-charges', ['x:gunner+cannon/quick-belt', 2], 'x:gunner+cannon/saturation-barrage']],
    ['missile', [...P10_MIX, ['s:missile/guided-impact', 3], 's:missile/redirect', ['x:gunner+missile/micro-rockets', 2], 'x:gunner+missile/swarm-fire']],
    ['railgun', [...P10_MIX, ['s:railgun/penetrator-core', 3], 's:railgun/hardened-tips', 'x:gunner+railgun/riddle', 'x:gunner+railgun/hardened-jackets', 'x:gunner+railgun/rail-round']],
  ];
  for (const [secondary, nodes] of builds) {
    test(`gunner+${secondary} keystone build fights a crowd with all six weapons' mechanics`, () => {
      const f = createTestFight({ seed: 5, waypoints: LANE });
      const p = f.place('gunner', ...SIDE);
      if (!p.ok) throw new Error(p.reason);
      f.setLevel(p.tower.id, 40);
      expect(f.pickSecondary(p.tower.id, secondary).ok).toBe(true);
      for (const n of nodes) { const [id, k] = Array.isArray(n) ? n : [n, 1]; for (let i = 0; i < k; i++) expect(f.buy(p.tower.id, id).ok).toBe(true); }
      for (let k = 0; k < 12; k++) f.spawn('mite', { d: 5 + k * 0.25, hp: 2e4, speed: 0.2, off: ((k % 3) - 1) * 0.15 });
      const evs = collect(f, 60 * 10);
      expect(evs.filter(isHit).length).toBeGreaterThan(50);
      expect(f.stats.kills).toBeGreaterThan(0);
    });
  }
});
