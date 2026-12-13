// The Gunner's mechanics (src/rpg/sim/mechanics/gunner): every 'gunner.*' and 'gunner+*' id of
// src/rpg/data/weapons/gunner.ts, switched on through the model (newBuild / buy / pickSecondary inside the fight),
// with the numbers read from the tower's sheet. Builds use the lanes shape (concept/docs/TOWER_RPG_LANES.md): a form at
// level 12 alone, its upgrades, a second weapon, a synergy at level 20 alone and its bar.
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
import { TOUGH } from '../src/rpg/sim/rules';
import { campaignWave } from '../src/rpg/sim/waves/index';
import { liveRhythm } from '../src/rpg/model/band';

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
/** A Grunt's health in wave w (the campaign's wave, as the fight makes it; difficulty 1). */
const gruntOf = (w: number) => campaignWave(w).gruntHp;
const kill = (e: EnemyView) => { (e as { hp: number }).hp = 1e-3; };

/* The forms (each works on a tower that bought nothing else) and the synergies (level 20 only). */
const GATLING = 'p:gunner/gatling';
const AUTOCANNON = 'p:gunner/autocannon';
const SNIPER = 'p:gunner/sniper';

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
    // gunner.bigHp only prints the fight's TOUGH in Big Game's text (the fight decides toughness: EnemyView.tough)
    expect(cov.unreadStats.filter((s) => (s.startsWith('gunner.') || s.startsWith('gunner+')) && s !== 'gunner.bigHp')).toEqual([]);
  });
});

/* ------------------------------------------------------------------ the primary tree p:gunner */

describe('p:gunner lanes', () => {
  test('Speed, Power, Reach: each step is the whole effect of its rank, read from the data', () => {
    const { s } = bench({ nodes: [['p:gunner/speed', 10], ['p:gunner/reach', 4]] });
    expect(s.rate).toBeCloseTo(WEAPONS.gunner.base.rate * (1 + modOf('p:gunner/speed', 'rate', 'pct', 10) / 100), 9);
    expect(s.range).toBeCloseTo(WEAPONS.gunner.base.range * (1 + modOf('p:gunner/reach', 'range', 'pct', 4) / 100), 9);
    const p = bench({ nodes: [['p:gunner/power', 5]] }).s.damage / bench({}).s.damage;
    expect(p).toBeCloseTo(1 + modOf('p:gunner/power', 'damage', 'pct', 5) / 100 / (1 + 39 * 0.03), 9);
  });

  test('Spread (Bounce): at 10 steps every hit bounces on to the nearest enemy with glanceShare of its damage', () => {
    const { f, t, s } = bench({ nodes: [['p:gunner/spread', 10]] });
    expect(t.sheet.has['gunner.bounce']).toBe(true);
    expect(s['gunner.bounce']).toBe(modOf('p:gunner/spread', 'gunner.bounce', 'add', 10));
    const share = s['gunner.glanceShare'] / 100;
    const target = foe(f, 7);
    const side = foe(f, 7 - units(s['gunner.ricochetReach']) * 0.5);
    const evs = collect(f, 60 * 3);
    expect(t.target).toBe(target.id);
    const direct = hitsOn(evs, target.id, 'attack').length;
    const bounced = hitsOn(evs, side.id);
    expect(Math.abs(bounced.length - direct)).toBeLessThanOrEqual(1);
    for (const h of bounced) expect([s.damage * share, s.damage * share * s.critMult].some((v) => close(h.amount, v))).toBe(true);
  });

  test('Spread: every step is a chance more (3 steps: about 30% of hits); none without it', () => {
    const { f, s } = bench({ nodes: [['p:gunner/spread', 3]], seed: 5 });
    const target = foe(f, 7);
    const side = foe(f, 7 - units(s['gunner.ricochetReach']) * 0.5);
    const evs = collect(f, 60 * 20);
    const ratio = hitsOn(evs, side.id).length / hitsOn(evs, target.id, 'attack').length;
    expect(Math.abs(ratio - s['gunner.bounce'] / 100)).toBeLessThan(0.1);
    const g = bench({});
    foe(g.f, 7);
    const side2 = foe(g.f, 7 - units(g.s['gunner.ricochetReach']) * 0.5);
    expect(hitsOn(collect(g.f, 60 * 3), side2.id).length).toBe(0);
  });

  test('Spread on a Gatling: a chance of one more glancing ricochet', () => {
    const third = (spread: boolean) => {
      const { f, s } = bench({ nodes: spread ? [GATLING, ['p:gunner/spread', 10]] : [GATLING] });
      const r = units(s['gunner.ricochetReach']);
      foe(f, 7);
      foe(f, 7 - r * 0.4);
      const far = foe(f, 7 - r * 0.8);
      return hitsOn(collect(f, 60 * 2), far.id).length;
    };
    expect(third(false)).toBe(0);
    expect(third(true)).toBeGreaterThan(10);
  });
});

describe('p:gunner forms and upgrades', () => {
  test('Gatling alone: spin-up and glancing fire without any other node; Spin-Up adds to it', () => {
    const alone = bench({ nodes: [GATLING] });
    expect(alone.t.sheet.has['gunner.spinUp'] && alone.t.sheet.has['gunner.glance']).toBe(true);
    expect(alone.s['gunner.spinMax']).toBe(modOf(GATLING, 'gunner.spinMax'));
    const up = bench({ nodes: [GATLING, ['p:gunner/spin-up', 3]] });
    expect(up.s['gunner.spinMax']).toBe(modOf(GATLING, 'gunner.spinMax') + modOf('p:gunner/spin-up', 'gunner.spinMax', 'add', 3));
  });

  test('Spin-Up: fire rate climbs over spinTime to +spinMax, holds 1 s without a target, then spins down', () => {
    const { f, t, s } = bench({ nodes: [GATLING, ['p:gunner/spin-up', 2]] });
    const e = foe(f, 7);
    skip(f, Math.ceil(60 * (s['gunner.spinTime'] + 0.3)));
    expect(t.spin).toBeCloseTo(1, 6);
    const evs = collect(f, 60 * 3);
    // the band (12 to 30 a second) holds the spun-up rate: what passes 30 is damage per bullet
    const want = liveRhythm(s, 1 + s['gunner.spinMax'] / 100).rate * 3;
    expect(want).toBeLessThanOrEqual(30 * 3 + 1e-9);
    expect(Math.abs(fires(evs, 'attack').length - want)).toBeLessThanOrEqual(1);
    kill(e);
    skip(f, 50);                                             // ~0.8 s without a target: still at full spin
    expect(t.target).toBe(-1);
    expect(t.spin).toBeCloseTo(1, 6);
    skip(f, 60);                                             // ~1.8 s idle: 0.8 s of spinning down
    expect(t.spin).toBeLessThan(1);
    expect(t.spin).toBeCloseTo(1 - (110 / 60 - 1) / s['gunner.spinTime'], 1);
  });

  test('Coolant: a faster spin, and damage per bullet growing to +overflow at full spin', () => {
    const { f, t, s } = bench({ nodes: [GATLING, ['p:gunner/coolant', 3]] });
    expect(t.sheet.has['gunner.overflow']).toBe(true);
    expect(s['gunner.overflow']).toBe(modOf('p:gunner/coolant', 'gunner.overflow', 'add', 3));
    expect(s['gunner.spinTime']).toBeCloseTo(baseOf('gunner.spinTime') * (1 + modOf('p:gunner/coolant', 'gunner.spinTime', 'pct', 3) / 100), 9);
    const e = foe(f, 7);
    const first = hitsOn(collect(f, 3), e.id).filter((x) => x.type === 'hit');
    skip(f, Math.ceil(60 * (s['gunner.spinTime'] + 0.3)));
    expect(t.spin).toBeCloseTo(1, 6);
    const late = hitsOn(collect(f, 60), e.id).filter((x) => x.type === 'hit');
    expect(late.length).toBeGreaterThan(10);
    // at full spin: the Coolant's share, times what the band moved from fire rate into damage
    const band = liveRhythm(s, 1 + s['gunner.spinMax'] / 100).damage;
    for (const h of late) expect(h.amount).toBeCloseTo(s.damage * (1 + s['gunner.overflow'] / 100) * band, 6);
    for (const h of first) expect(h.amount).toBeLessThan(s.damage * (1 + s['gunner.overflow'] / 100) * band);
  });

  test('Gatling: glancing fire ricochets after every hit with glanceShare of the damage, never off armour', () => {
    const nodes: Buy[] = [GATLING, 'p:gunner/ricochet'];
    const { f, t, s } = bench({ nodes });
    expect(t.sheet.has['gunner.glance'] && t.sheet.has['gunner.ricochet']).toBe(true);
    expect(s['gunner.ricochets']).toBe(modOf('p:gunner/ricochet', 'gunner.ricochets', 'add', 1) + modOf(GATLING, 'gunner.ricochets'));
    const share = s['gunner.glanceShare'] / 100;
    const target = foe(f, 7);
    const side = foe(f, 7 - units(s['gunner.ricochetReach']) * 0.5);   // within reach, never the target ('first')
    const evs = collect(f, 60 * 2);
    expect(t.target).toBe(target.id);
    const glanced = hitsOn(evs, side.id).filter((x) => x.type === 'hit');
    expect(glanced.length).toBeGreaterThan(10);
    expect(glanced.some((x) => close(x.amount, s.damage * share))).toBe(true);
    // an armoured target: no bullet flies on from it; armour alone lowers its hits (the Gatling's own -30% against
    // armour went on 12 December 2026)
    const g = bench({ nodes });
    const plate = foe(g.f, 7, { armor: 1 });
    const beside = foe(g.f, 7 - units(s['gunner.ricochetReach']) * 0.5);
    const evs2 = collect(g.f, 60 * 2);
    expect(hitsOn(evs2, beside.id).length).toBe(0);
    const h = hitsOn(evs2, plate.id).find((x) => x.type === 'hit')!;
    expect(h.amount).toBeCloseTo(s.damage - 1, 6);
    expect(s['gunner.apDamage'] ?? 0).toBe(0);
    expect(g.t.sheet.has['gunner.apCore']).toBeFalsy();
  });

  test('Gatling: a bullet that kills its target flies on to the nearest enemy within reach; not without the form', () => {
    const run = (gatling: boolean) => {
      // beside the kill, at a right angle to the bullet's flight: a carried bullet re-aims at once
      const { f, t, s } = bench({ nodes: gatling ? [GATLING] : [] });
      const a = foe(f, 7, { hp: 1 });                     // the target ('first'), dies to one bullet
      const b = foe(f, 7 - units(s['gunner.ricochetReach']) * 0.6);
      let killed = false;
      for (let k = 0; k < 120 && !killed; k++) { f.step(); killed = f.drainEvents().some((x) => x.type === 'kill' && x.enemy === a.id); }
      expect(killed).toBe(true);
      f.sell(t.id);                                        // only bullets already in flight hit from now on
      return { after: hitsOn(collect(f, 60), b.id), s };
    };
    const yes = run(true);
    expect(yes.after.length).toBe(1);
    const share = yes.s['gunner.glanceShare'] / 100;
    expect([yes.s.damage * share, yes.s.damage * yes.s.critMult * share].some((v) => close(yes.after[0].amount, v))).toBe(true);
    expect(run(false).after.length).toBe(0);
  });

  test('Gatling: a bullet whose target died in flight (another tower) turns to the nearest enemy within reach', () => {
    const turned = (gatling: boolean) => {
      const { f, t, s } = bench({ nodes: gatling ? [GATLING] : [] });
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

  /** Hits before the first stun event (an Autocannon stuns every 4th hit; a stunned enemy takes more). */
  const beforeStun = (evs: FightEvent[], id: number) => {
    const t0 = evs.find((x) => x.type === 'stun' && x.enemy === id)?.time ?? Infinity;
    return hitsOn(evs, id).filter((x) => x.type === 'hit' && x.time <= t0);
  };

  test('Autocannon: stuns every few hits, longer, stunned enemies take more, shots ignore armour', () => {
    const { f, t, s } = bench({ nodes: [AUTOCANNON] });
    const A = AUTOCANNON;
    expect(t.sheet.has['gunner.stagger']).toBe(true);
    expect(s.armourPen).toBeCloseTo(modOf(A, 'armourPen'), 9);   // the pipeline's armour piercing, every hit
    expect(s['gunner.staggerEvery']).toBe(baseOf('gunner.staggerEvery') + modOf(A, 'gunner.staggerEvery'));
    expect(s['gunner.staggerTime']).toBeCloseTo(baseOf('gunner.staggerTime') + modOf(A, 'gunner.staggerTime'), 9);
    expect(s['gunner.staggerAmp']).toBe(baseOf('gunner.staggerAmp') + modOf(A, 'gunner.staggerAmp'));
    const e = foe(f, 7, { armor: 30 });
    const evs = collect(f, 60 * 4);
    const hits = hitsOn(evs, e.id);
    const stun = evs.find((x) => x.type === 'stun' && x.enemy === e.id)!;
    expect(stun.time).toBe(hits[s['gunner.staggerEvery'] - 1].time);
    expect(stun.amount).toBeCloseTo(s['gunner.staggerTime'], 6);
    const plain = hits.find((x) => x.type === 'hit')!;
    expect(plain.amount).toBeCloseTo(s.damage - 30 * (1 - s.armourPen), 6);
  });

  test('Armour-Piercing: more armour ignored and +apDamage to armoured enemies', () => {
    const { f, s } = bench({ nodes: [AUTOCANNON, ['p:gunner/ap-rounds', 2]] });
    expect(s['gunner.armorPen']).toBe(modOf('p:gunner/ap-rounds', 'gunner.armorPen', 'add', 2));
    const pen = s['gunner.armorPen'] / 100 + s.armourPen;            // the upgrade's shots and the form's every hit
    expect(s['gunner.apDamage']).toBe(modOf('p:gunner/ap-rounds', 'gunner.apDamage', 'add', 2));
    const e = foe(f, 7, { armor: 20 });
    const plain = beforeStun(collect(f, 60 * 2), e.id);
    expect(plain.length).toBeGreaterThan(1);
    for (const h of plain) expect(h.amount).toBeCloseTo(s.damage * (1 + s['gunner.apDamage'] / 100) - 20 * (1 - pen), 6);
    const { f: g, s: s2 } = bench({ nodes: [AUTOCANNON, ['p:gunner/ap-rounds', 2]] });
    const bare = foe(g, 7);                                // no armour: no bonus
    for (const h of beforeStun(collect(g, 60), bare.id)) expect(h.amount).toBeCloseTo(s2.damage, 6);
  });

  test('Stun Rounds: every staggerEvery-th hit of the tower is a stun round of staggerTime; stunned enemies take more', () => {
    const { f, s } = bench({ nodes: [AUTOCANNON, 'p:gunner/stagger'] });
    expect(s['gunner.staggerAmp']).toBe(baseOf('gunner.staggerAmp') + modOf(AUTOCANNON, 'gunner.staggerAmp') + modOf('p:gunner/stagger', 'gunner.staggerAmp', 'add', 1));
    expect(s['gunner.staggerTime']).toBeCloseTo(baseOf('gunner.staggerTime') + modOf(AUTOCANNON, 'gunner.staggerTime') + modOf('p:gunner/stagger', 'gunner.staggerTime', 'add', 1), 9);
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
  });

  test('Shredder: each hit on an armoured enemy strips shred of its armour for shredTime, up to shredMax, and exposes it as much', () => {
    const nodes: Buy[] = [AUTOCANNON, ['p:gunner/shredder', 2]];
    const { f, s } = bench({ nodes });
    expect(s['gunner.shred']).toBe(baseOf('gunner.shred') + modOf('p:gunner/shredder', 'gunner.shred', 'add', 2));
    const e = foe(f, 7, { armor: 30 });
    const evs = collect(f, 60 * 4);
    const marks = evs.filter((x) => x.type === 'mark' && x.name === 'gunner.shred' && x.enemy === e.id).map((x) => x.amount);
    const step = s['gunner.shred'] / 100, max = s['gunner.shredMax'] / 100, pen = s.armourPen + (s['gunner.armorPen'] ?? 0) / 100;
    expect(marks[0]).toBeCloseTo(step, 9);
    expect(marks[1]).toBeCloseTo(2 * step, 9);
    expect(Math.max(...marks)).toBeCloseTo(max, 9);
    // at full shred: armour x (1 - max) x (1 - ignored) and +max damage taken (plus the stun bonus while it is
    // stunned), under the core's one cap of +100% on extra damage taken
    const amp = (h: FightEvent) => evs.some((x) => x.type === 'stun' && x.enemy === e.id && h.time > x.time + 1e-9 && h.time < x.time + x.amount - 1e-9) ? s['gunner.staggerAmp'] / 100 : 0;
    const last = hitsOn(evs, e.id).filter((x) => x.type === 'hit').pop()!;
    expect(last.amount).toBeCloseTo(s.damage * (1 + Math.min(1, max + amp(last))) - 30 * (1 - max) * (1 - pen), 6);
    expect(f.enemy(e.id)!.status & 16).toBe(16);           // ST_EXPOSED: from every tower
    // an enemy without armour is neither shredded nor exposed
    const { f: h } = bench({ nodes });
    const bare = foe(h, 7);
    const evs3 = collect(h, 60 * 2);
    expect(evs3.some((x) => x.type === 'mark' && x.name === 'gunner.shred' && x.enemy === bare.id)).toBe(false);
    expect(h.enemy(bare.id)!.status & 48).toBe(0);
    // shredTime after the last hit the shred is gone
    const { f: g, s: s2 } = bench({ nodes });
    const e2 = foe(g, 7, { armor: 30 });
    skip(g, 60);
    g.sell(g.towers[0].id);
    skip(g, Math.ceil(60 * s2['gunner.shredTime']) + 10);
    expect(g.enemy(e2.id)!.status & 32).toBe(0);           // ST_SHREDDED
  });

  test('Sniper alone: first shots crit; Steady Shot and Big Game on', () => {
    const { f, t } = bench({ nodes: [SNIPER] });
    expect(t.sheet.has['gunner.steadyShot'] && t.sheet.has['gunner.bigGame']).toBe(true);
    const a = foe(f, 7);
    const first = collect(f, 60 * 2);
    expect(hitsOn(first, a.id)[0].type).toBe('crit');
    const b = foe(f, 7.4);                                 // further along: the tower turns to it
    const second = collect(f, 60 * 2);
    expect(t.target).toBe(b.id);
    expect(hitsOn(second, b.id)[0].type).toBe('crit');
  });

  test('Big Game (Sniper): hits against tough enemies (bosses, and at least TOUGH Grunts of health) deal +bossDamage, whatever their tier', () => {
    /** Hits on one still enemy spawned with `grunts` Grunts of its wave's health (then made unkillable: toughness is
     *  decided by the fight when it spawns). */
    const hits = (grunts: number, o: { kind?: string; wave?: number; tier?: 'champion' } = {}) => {
      const { f, s } = bench({ nodes: [SNIPER] });
      const w = o.wave ?? 1;
      const e = f.spawn((o.kind ?? 'mite') as 'mite', { d: 7, hp: grunts * gruntOf(w), speed: 0, armor: 0, wave: w, tier: o.tier });
      const tough = !!e.tough;
      (e as { hp: number }).hp = 1e12;
      return { s, tough, h: hitsOn(collect(f, 60 * 4), e.id).filter((x) => x.type === 'hit') };
    };
    const big = hits(TOUGH);
    const s = big.s;
    expect(s['gunner.bossDamage']).toBe(modOf(SNIPER, 'gunner.bossDamage'));
    expect(s['gunner.bigHp']).toBe(TOUGH);                   // the text prints the fight's own number
    const bonus = s.damage * (1 + s['gunner.bossDamage'] / 100);
    for (const x of [big, hits(TOUGH * 1.01, { wave: 60 }), hits(0.5, { kind: 'boss' })]) {
      expect(x.tough).toBe(true);
      expect(x.h.length).toBeGreaterThan(0);
      for (const h of x.h) expect(h.amount).toBeCloseTo(bonus, 6);
    }
    // below it: plain damage, a champion included (the tier does not count, health does)
    for (const o of [{}, { tier: 'champion' as const }, { wave: 60 }]) {
      const small = hits(TOUGH * 0.98, o);
      expect(small.tough).toBe(false);
      expect(small.h.length).toBeGreaterThan(0);
      for (const h of small.h) expect(h.amount).toBeCloseTo(s.damage, 6);
    }
  });

  test('Weak Point: every weakEvery-th hit on the same enemy is a critical hit (fewer hits a rank)', () => {
    for (const ranks of [1, 2, 3]) {
      const { f, s } = bench({ nodes: [SNIPER, ['p:gunner/weak-point', ranks]] });
      const n = s['gunner.weakEvery'];
      expect(n).toBe(baseOf('gunner.weakEvery') + (ranks === 1 ? 0 : modOf('p:gunner/weak-point', 'gunner.weakEvery', 'add', ranks)));
      const e = foe(f, 7);
      const hits = hitsOn(collect(f, 60 * 8), e.id);
      expect(hits.length).toBeGreaterThan(n);
      for (let k = n - 1; k < hits.length; k += n) expect(hits[k].type).toBe('crit');
    }
  });

  test('Expanding Rounds: crit damage up', () => {
    const { s } = bench({ nodes: [SNIPER, ['p:gunner/expanding-rounds', 3]] });
    expect(s.critMult).toBeCloseTo(WEAPONS.gunner.base.critMult + modOf(SNIPER, 'critMult') + modOf('p:gunner/expanding-rounds', 'critMult', 'add', 3), 9);
  });

  test('Kill Order: aims at the enemy with the most health among the front ones and deals it +priority damage', () => {
    const { f, t, s } = bench({ nodes: [SNIPER, ['p:gunner/kill-order', 2]] });
    expect(s['gunner.priority']).toBe(baseOf('gunner.priority') + modOf('p:gunner/kill-order', 'gunner.priority', 'add', 2));
    const small = foe(f, 7.3, { hp: 1e6 });                // 'first' would take this one
    const big = foe(f, 6.7, { hp: 1e9 });
    // both below Big Game's health (the Sniper's own bonus): only Kill Order's is in these numbers
    for (const e of [small, big]) (e as { tough: boolean }).tough = false;
    const evs = collect(f, 60 * 4);
    expect(t.target).toBe(big.id);
    const plain = hitsOn(evs, big.id).filter((x) => x.type === 'hit');
    expect(plain.length).toBeGreaterThan(3);
    for (const h of plain) expect(h.amount).toBeCloseTo(s.damage * (1 + s['gunner.priority'] / 100), 6);
  });
});

/* ------------------------------------------------------------------ the Gunner as a second weapon (s:gunner) */

describe('s:gunner on other primaries', () => {
  // "Rapid": the wind-up, switched on by a pairing's gateway (x:<other>+gunner, the other weapons' files).
  const winders = (['missile', 'cannon', 'railgun', 'arc', 'beam'] as const).filter((w) => PAIRS[`${w}+gunner`]?.gateway.grants?.includes('gunner.windUp'));
  // The slow guns' owners replace the wind-up's faster stream by their own salvo mechanic (ENEMIES_BUILD.md step 5),
  // so this list shrinks as they convert; the mechanic stays for whoever still grants it.
  for (const weapon of winders) {
    test(`Wind-Up on ${weapon}: rate climbs over windTime to +windUp; a pause longer than windHold resets it`, () => {
      const { f, t, s } = bench({ weapon, secondary: 'gunner' });
      expect(t.sheet.has['gunner.windUp']).toBe(true);
      const e = foe(f, 7);
      skip(f, Math.ceil(60 * (s['gunner.windTime'] + 0.2)));
      expect(t.spin).toBeCloseTo(1, 6);
      const evs = collect(f, 60 * 4);
      // on a gun with a band the climb stops at the band's top (the rest is damage)
      const want = liveRhythm(s, 1 + s['gunner.windUp'] / 100).rate * 4;
      expect(Math.abs(fires(evs, 'attack').length - want)).toBeLessThanOrEqual(1.5);
      kill(e);
      skip(f, Math.ceil(60 * (s['gunner.windHold'] + 0.6)));
      expect(t.spin).toBe(0);
    });
  }

  test('Hit Counter (nothing grants it now: run under a <other>+gunner gateway\'s id): every nth hit repeats with countPower', () => {
    const counter = GUNNER.find((m) => m.id === 'gunner.count')!;
    const host = (winders.length ? PAIRS[`${winders[0]}+gunner`] : undefined)
      ?? Object.values(PAIRS).find((p) => p?.secondary === 'gunner' && p.primary !== 'beam' && (p.gateway.grants?.length ?? 0) > 0)!;
    const f = createTestFight({ seed: 7, mechanics: [{ ...counter, id: host.gateway.grants![0] }], waypoints: LANE });
    const p = f.place(host.primary, ...SIDE);
    if (!p.ok) throw new Error(p.reason);
    f.setLevel(p.tower.id, 40);
    expect(f.pickSecondary(p.tower.id, 'gunner').ok).toBe(true);
    const s = p.tower.sheet.stats;
    const e = foe(f, 7);
    const evs = collect(f, 60 * 60);
    const attackHits = hitsOn(evs, e.id, 'attack').length;
    const repeats = fires(evs, 'repeat').length;
    expect(attackHits).toBeGreaterThan(s['gunner.nth'] * 3);
    expect(repeats).toBeGreaterThanOrEqual(Math.floor(attackHits / s['gunner.nth']) - 1);
    expect(repeats).toBeLessThanOrEqual(Math.floor(attackHits / s['gunner.nth']));
  });
});

/* ------------------------------------------------------------------ gunner+arc */

describe('gunner+arc (with the Arc mastery owner\'s arc.* mechanics)', () => {
  const T = 'x:gunner+arc/thunderstorm';
  const O = 'x:gunner+arc/overload-rounds';

  test('gateway: hits charge the enemy; a full enemy discharges (the Arc\'s arc.charge on a Gunner)', () => {
    const { f, t, s } = bench({ secondary: 'arc', also: ARC_OWNER });
    expect(t.sheet.has['arc.charge']).toBe(true);
    const e = foe(f, 7);
    const evs = collect(f, 60 * 3);
    const dis = hitsOn(evs, e.id, 'discharge');
    expect(dis.length).toBeGreaterThanOrEqual(2);
    expect(dis[0].amount).toBeCloseTo(s.damage * s['arc.discharge'] / 100, 6);
  });

  test('lane: charge per hit up', () => {
    const { s } = bench({ secondary: 'arc', also: ARC_OWNER, nodes: [['x:gunner+arc/lane', 5]] });
    expect(s['arc.chargePerHit']).toBeCloseTo(baseOf('arc.chargePerHit') * (1 + modOf('x:gunner+arc/lane', 'arc.chargePerHit', 'pct', 5) / 100), 9);
  });

  test('Thunderstorm (synergy, with its bar): jumps leave stormCharge, discharges set off discharges, once a second per enemy', () => {
    const { f, t, s } = bench({ secondary: 'arc', also: ARC_OWNER, nodes: [T, ['x:gunner+arc/storm-charge', 5]] });
    expect(t.sheet.has['gunner+arc.thunderstorm']).toBe(true);
    expect(s['gunner+arc.stormCharge']).toBe(modOf(T, 'gunner+arc.stormCharge') + modOf('x:gunner+arc/storm-charge', 'gunner+arc.stormCharge', 'add', 5));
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

  test('Boosted Rounds (synergy, with its bar): every 8th shot deals overloadDamage, fills the charge and jumps to 3 more', () => {
    const { f, s } = bench({ secondary: 'arc', also: ARC_OWNER, nodes: [O, ['x:gunner+arc/overload-power', 2]] });
    expect(s['gunner+arc.overloadDamage']).toBe(baseOf('gunner+arc.overloadDamage') + modOf('x:gunner+arc/overload-power', 'gunner+arc.overloadDamage', 'add', 2));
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
});

/* ------------------------------------------------------------------ gunner+beam */

describe('gunner+beam (with the Beam mastery owner\'s beam.* mechanics)', () => {
  test('Lock-on Rounds (gateway): fire rate climbs with Lock to +lockRate x lockPower at full Lock', () => {
    const { f, t, s } = bench({ secondary: 'beam', also: BEAM_OWNER });
    expect(t.sheet.has['gunner+beam.targetLock']).toBe(true);
    foe(f, 7);
    skip(f, Math.ceil(60 * (s['beam.lockTime'] + 0.2)));
    expect(t.lock).toBeCloseTo(1, 6);
    const evs = collect(f, 60 * 4);
    const want = liveRhythm(s, 1 + s['gunner+beam.lockRate'] / 100 * s['beam.lockPower'] / 100).rate * 4;
    expect(Math.abs(fires(evs, 'attack').length - want)).toBeLessThanOrEqual(1);
  });

  test('lane: more fire rate at full Lock', () => {
    const { s } = bench({ secondary: 'beam', also: BEAM_OWNER, nodes: [['x:gunner+beam/lane', 5]] });
    expect(s['gunner+beam.lockRate']).toBe(baseOf('gunner+beam.lockRate') + modOf('x:gunner+beam/lane', 'gunner+beam.lockRate', 'add', 5));
  });

  test('Fixation (synergy, with its bar): keeps its target while it lives and stays in range', () => {
    const F = 'x:gunner+beam/fixation';
    const { f, t, s } = bench({ secondary: 'beam', also: BEAM_OWNER, nodes: [F, ['x:gunner+beam/deep-lock', 5]] });
    expect(s['gunner+beam.lockRate']).toBe(baseOf('gunner+beam.lockRate') + modOf(F, 'gunner+beam.lockRate') + modOf('x:gunner+beam/deep-lock', 'gunner+beam.lockRate', 'add', 5));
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

  test('Rolling Lock (synergy, with its bar): a kill adds killLock Lock on the next target', () => {
    const R = 'x:gunner+beam/rolling-lock';
    const lockAfterKill = (rolling: boolean) => {
      const { f, t, s } = bench({ secondary: 'beam', also: BEAM_OWNER, nodes: rolling ? [R, 'x:gunner+beam/kill-lock'] : [] });
      const a = foe(f, 7.2);
      foe(f, 6.8);
      skip(f, Math.ceil(60 * (s['beam.lockTime'] + 0.5)));
      expect(t.lock).toBeCloseTo(1, 6);
      kill(a);
      for (let k = 0; k < 30 && f.enemy(a.id); k++) skip(f, 1);
      skip(f, 2);
      return { lock: t.lock, keep: s['beam.lockKeep'] / 100, add: s['gunner+beam.killLock'] / 100, tick: 2 / 60 / s['beam.lockTime'], s };
    };
    const r = lockAfterKill(true);
    expect(r.keep).toBeCloseTo((baseOf('beam.lockKeep') + modOf(R, 'beam.lockKeep')) / 100, 9);
    expect(r.s['gunner+beam.killLock']).toBe(baseOf('gunner+beam.killLock') + modOf('x:gunner+beam/kill-lock', 'gunner+beam.killLock', 'add', 1));
    expect(r.lock).toBeGreaterThanOrEqual(r.keep + r.add - 1e-6);
    expect(r.lock).toBeLessThanOrEqual(r.keep + r.add + r.tick + 1e-6);
    const plain = lockAfterKill(false);
    expect(plain.lock).toBeLessThan(plain.keep + plain.tick + 1e-6);
  });
});

/* ------------------------------------------------------------------ gunner+cannon */

describe('gunner+cannon', () => {
  const explosions = (evs: FightEvent[], name: string) => evs.filter((x) => x.type === 'explosion' && x.name === name);
  const B = 'x:gunner+cannon/saturation-barrage';
  const L = 'x:gunner+cannon/limpet-rounds';

  test('Explosive Rounds (gateway): every blastEvery-th hit deals blastMult and explodes for payload around it', () => {
    const { f, t, s } = bench({ secondary: 'cannon' });
    expect(t.sheet.has['gunner+cannon.blast']).toBe(true);
    const target = foe(f, 7.2);
    const near = foe(f, 6.9);
    const evs = collect(f, 60 * 6);
    const hits = hitsOn(evs, target.id);
    const n = Math.max(3, Math.round(s['gunner+cannon.blastEvery']));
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

  test('lane: explosive rounds come more often', () => {
    const { f, s } = bench({ secondary: 'cannon', nodes: [['x:gunner+cannon/lane', 5]] });
    const n = s['gunner+cannon.blastEvery'];
    expect(n).toBe(baseOf('gunner+cannon.blastEvery') + modOf('x:gunner+cannon/lane', 'gunner+cannon.blastEvery', 'add', 5));
    const e = foe(f, 7.2);
    foe(f, 6.9);
    const evs = collect(f, 60 * 4);
    const hits = hitsOn(evs, e.id);
    const at = explosions(evs, 'gunner+cannon.blast').map((b) => hits.findIndex((h) => h.time === b.time));
    expect(at.slice(0, 3)).toEqual([n - 1, 2 * n - 1, 3 * n - 1]);
  });

  test('Saturation Barrage (synergy, with its bar): every 40 hits, 6 shells over 1.5 s on the crowd', () => {
    const { f, s } = bench({ secondary: 'cannon', nodes: [['p:gunner/speed', 10], B, ['x:gunner+cannon/heavy-barrage', 3]] });
    expect(s['gunner+cannon.barrageDamage']).toBe(baseOf('gunner+cannon.barrageDamage') + modOf('x:gunner+cannon/heavy-barrage', 'gunner+cannon.barrageDamage', 'add', 3));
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

  test('Limpet Rounds (synergy): limpetMax charges go off as one explosion; the rest go off when it dies', () => {
    const { f, s } = bench({ secondary: 'cannon', nodes: [L, ['x:gunner+cannon/heavy-limpets', 1]] });
    expect(s['gunner+cannon.limpetDamage']).toBe(baseOf('gunner+cannon.limpetDamage') + modOf('x:gunner+cannon/heavy-limpets', 'gunner+cannon.limpetDamage', 'add', 1));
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
    const g = bench({ secondary: 'cannon', nodes: [L] });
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
    const gs = g.s;
    const first3 = struck.slice(0, 3).reduce((a, h) => a + h.amount, 0) * gs['gunner+cannon.limpetDamage'] / 100;
    const kill4 = [gs.damage, gs.damage * gs.critMult].map((d) => first3 + d * gs['gunner+cannon.limpetDamage'] / 100);
    expect(kill4.some((x) => close(boom!.amount, x))).toBe(true);
  });
});

/* ------------------------------------------------------------------ gunner+missile */

describe('gunner+missile', () => {
  test('Homing Rounds (gateway): a bullet whose target dies first turns to another enemy within seekReach', () => {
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

  test('lane: range and re-targets up', () => {
    const { s } = bench({ secondary: 'missile', nodes: [['x:gunner+missile/lane', 5]] });
    expect(s['missile.redirects']).toBe(baseOf('missile.redirects') + modOf('x:gunner+missile/lane', 'missile.redirects', 'add', 5));
    const pct = modOf('x:gunner+missile/lane', 'range', 'pct', 5) + (PAIRS['gunner+missile']!.gateway.mods?.find((m) => m.stat === 'range')?.value ?? 0);
    expect(s.range).toBeCloseTo(WEAPONS.gunner.base.range * (1 + pct / 100), 9);
  });

  test('Swarm Fire (synergy, with its bar): each bullet that hits splits into fragments with fragmentDamage of its damage', () => {
    const { f, s } = bench({ secondary: 'missile', nodes: ['x:gunner+missile/swarm-fire', ['x:gunner+missile/sharp-fragments', 2]] });
    expect(s['gunner+missile.fragmentDamage']).toBe(baseOf('gunner+missile.fragmentDamage') + modOf('x:gunner+missile/sharp-fragments', 'gunner+missile.fragmentDamage', 'add', 2));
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

  test('Rocket Battery (synergy, with its bar): every rocketEvery-th shot homes in and explodes for rocketDamage', () => {
    const RB = 'x:gunner+missile/rocket-battery';
    const { f, s } = bench({ secondary: 'missile', nodes: [RB, ['x:gunner+missile/bigger-rockets', 1]] });
    const every = Math.floor(baseOf('gunner+missile.rocketEvery') * modOf(RB, 'gunner+missile.rocketEvery', 'mul'));
    expect(s['gunner+missile.rocketEvery']).toBe(every);
    expect(s['gunner+missile.rocketDamage']).toBe(baseOf('gunner+missile.rocketDamage') + modOf('x:gunner+missile/bigger-rockets', 'gunner+missile.rocketDamage', 'add', 1));
    const target = foe(f, 7.2);
    const near = foe(f, 6.8);
    const evs = collect(f, 60 * 4);
    const attacks = fires(evs, 'attack');
    const rockets = fires(evs, 'attack', 'gunner+missile.rocket');
    expect(rockets.length).toBe(Math.floor(attacks.length / every));
    const booms = evs.filter((x) => x.type === 'explosion' && x.name === 'gunner+missile.rocket');
    expect(booms.length).toBeGreaterThanOrEqual(rockets.length - 1);
    expect(booms[0].amount).toBeCloseTo(s.damage * s['gunner+missile.rocketDamage'] / 100, 6);
    expect(booms[0].r).toBeCloseTo(units(s['gunner+missile.rocketRadius']), 9);
    expect(hitsOn(evs, target.id, 'explosion').length).toBe(booms.length);
    expect(hitsOn(evs, near.id, 'explosion').length).toBe(booms.length);
  });
});

/* ------------------------------------------------------------------ gunner+railgun */

describe('gunner+railgun', () => {
  /** A queue on the lane, from the target (nearest the tower) back. */
  const queue = (f: FightTest, n: number, gap = 0.3) => Array.from({ length: n }, (_, k) => foe(f, 10.6 - gap * k));

  test('Piercing Rounds (gateway): bullets pierce passes enemies losing passLoss; pierced enemies count for Stun Rounds', () => {
    const { f, s } = bench({ secondary: 'railgun', tile: END, nodes: [AUTOCANNON] });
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

  test('lane: less damage lost per enemy pierced', () => {
    const { s } = bench({ secondary: 'railgun', nodes: [['x:gunner+railgun/lane', 5]] });
    expect(s['railgun.passLoss']).toBe(baseOf('railgun.passLoss') + modOf('x:gunner+railgun/lane', 'railgun.passLoss', 'add', 5));
  });

  test('Kinetic Spike (synergy, with its bar): bullets lose nothing as they pierce and gain spike per enemy pierced', () => {
    const K = 'x:gunner+railgun/kinetic-spike';
    const { f, s } = bench({ secondary: 'railgun', tile: END, nodes: [K, ['x:gunner+railgun/kinetic-gain', 5]] });
    expect(s['gunner+railgun.spike']).toBe(baseOf('gunner+railgun.spike') + modOf('x:gunner+railgun/kinetic-gain', 'gunner+railgun.spike', 'add', 5));
    const [a, b] = queue(f, 3);
    const evs = collect(f, 60 * 2);
    const first = hitsOn(evs, a.id, 'attack').find((x) => x.type === 'hit')!;
    const second = hitsOn(evs, b.id, 'attack').find((x) => x.type === 'hit')!;
    expect(first.amount).toBeCloseTo(s.damage, 6);
    expect(second.amount).toBeCloseTo(s.damage * (1 + s['gunner+railgun.spike'] / 100), 6);
  });

  test('Rail Round (synergy, with its bar): every railEvery-th shot is an instant rail of railDamage through the whole line', () => {
    const { f, t, s } = bench({ secondary: 'railgun', tile: END, nodes: ['x:gunner+railgun/rail-round', ['x:gunner+railgun/heavy-rail', 2]] });
    expect(s['gunner+railgun.railDamage']).toBe(baseOf('gunner+railgun.railDamage') + modOf('x:gunner+railgun/heavy-rail', 'gunner+railgun.railDamage', 'add', 2));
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

/* ------------------------------------------------------------------ the rhythm band (ENEMIES_BUILD.md "The six guns") */

describe('p:gunner: the rhythm band', () => {
  const W = WEAPONS.gunner;
  const band = W.band!;
  const formBand = (id: string) => W.primary.find((n) => n.id === id)!.band;
  const rateLine = (t: TowerView) => t.sheet.lines.find((l) => l.id === 'rate')!.text;
  /** Attacks a second of the tower over `sec` seconds after `warm` seconds against a still enemy, and its hits. */
  const pace = (b: Bench, warm: number, sec: number) => {
    const e = foe(b.f, 7);
    skip(b.f, Math.ceil(60 * warm));
    const evs = collect(b.f, Math.round(60 * sec));
    return { per: fires(evs, 'attack').length / sec, hits: hitsOn(evs, e.id, 'attack').filter((x) => x.type === 'hit') };
  };

  test('level 1: 12 bullets a second of 40, range 3 tiles; the band is 12 to 30', () => {
    const { s } = bench({ level: 1 });
    expect(s.rate).toBeCloseTo(12, 9);
    expect(s.damage).toBeCloseTo(40, 9);
    expect(units(s.range)).toBeCloseTo(3, 9);
    expect(band).toEqual({ min: 12, max: 30 });
  });

  test('the Speed lane stays fire rate alone: full, 24 a second, inside the band, the damage untouched', () => {
    const plain = bench({});
    const { t, s } = bench({ nodes: [['p:gunner/speed', 10]] });
    expect(s.rate).toBeCloseTo(24, 9);
    expect(s.damage).toBeCloseTo(plain.s.damage, 9);
    expect(rateLine(t)).not.toMatch(/fastest|slowest/);
    for (const r of W.primary.find((n) => n.id === 'p:gunner/speed')!.ranks) expect(r.mods!.map((m) => m.stat)).toEqual(['rate']);
  });

  test('the forms at level 12: Gatling 18 (x2.6), Autocannon 6 (x15.5), Sniper 2.4 (x19.5, 4.5 tiles), each in its band', () => {
    const plain = bench({ level: 12 }).s;
    const g = bench({ level: 12, nodes: [GATLING] }).s;
    expect(g.rate).toBeCloseTo(18, 9);
    expect(g.damage / plain.damage).toBeCloseTo(2.6, 9);
    expect(formBand(GATLING)).toBeUndefined();               // the gun's band
    const a = bench({ level: 12, nodes: [AUTOCANNON] }).s;
    expect(a.rate).toBeCloseTo(6, 9);
    expect(a.damage / plain.damage).toBeCloseTo(15.5, 9);
    expect(a.armourPen).toBeCloseTo(0.4, 9);
    expect(formBand(AUTOCANNON)).toEqual({ min: 6, max: 9 });
    const n = bench({ level: 12, nodes: [SNIPER] }).s;
    expect(n.rate).toBeCloseTo(2.4, 9);
    expect(n.damage / plain.damage).toBeCloseTo(19.5, 9);
    expect(units(n.range)).toBeCloseTo(4.5, 9);
    expect(n.crit).toBeCloseTo(15, 9);
    expect(n.critMult).toBeCloseTo(3, 9);
    expect(formBand(SNIPER)).toEqual({ min: 2.4, max: 3.6 });
  });

  test('Autocannon and Sniper with Speed full: their band\'s top, the rest is damage per shot, and the sheet says so', () => {
    for (const [form, top] of [[AUTOCANNON, 9], [SNIPER, 3.6]] as const) {
      const { t, s } = bench({ nodes: [form, ['p:gunner/speed', 10]] });
      const bought = s['rate.bought'];
      expect(bought).toBeCloseTo(top / 1.5 * 2, 9);           // level-1 rate x 2: above the top
      expect(s.rate).toBeCloseTo(top, 9);
      expect(rateLine(t)).toContain(`${Math.round((bought / top - 1) * 100)}% damage per shot`);
    }
  });

  test('Gatling in the fight: 18 a second at once, 30 at full spin after 1.5 s, never more (Speed full: the rest is damage)', () => {
    const cold = pace(bench({ nodes: [GATLING] }), 0, 0.5);
    expect(cold.per).toBeGreaterThanOrEqual(18 - 2);
    expect(cold.per).toBeLessThanOrEqual(18 * (1 + 0.67 * 0.5 / 1.5) + 2);
    const b = bench({ nodes: [GATLING] });
    expect(b.s['gunner.spinTime']).toBeCloseTo(1.5, 9);
    const hot = pace(b, 1.8, 4);
    expect(Math.abs(hot.per - 30)).toBeLessThanOrEqual(0.5);
    const fast = bench({ nodes: [GATLING, ['p:gunner/speed', 10], ['p:gunner/spin-up', 3]] });
    expect(fast.s.rate).toBeCloseTo(band.max, 9);            // 36 bought, 30 on the sheet
    const full = pace(fast, 1.8, 4);
    expect(Math.abs(full.per - 30)).toBeLessThanOrEqual(0.5);
    const lv = liveRhythm(fast.s, 1 + fast.s['gunner.spinMax'] / 100);
    expect(lv.rate).toBe(30);
    for (const h of full.hits) expect(h.amount).toBeCloseTo(fast.s.damage * lv.damage, 6);
  });

  test('the first bullet leaves the moment an enemy steps into range', () => {
    const { f, t } = bench({});
    skip(f, 30);
    const e = foe(f, 7);
    const evs = collect(f, 2);
    expect(fires(evs, 'attack').length).toBeGreaterThan(0);
    expect(t.target).toBe(e.id);
  });

  test('in the fight a live x5 fire-rate stand-in still fires at 30 a second, the rest in damage per bullet', () => {
    const bounce = GUNNER.find((m) => m.id === 'gunner.bounce')!;
    const fast = { ...bounce, hooks: { ...bounce.hooks, modify(_ctx: unknown, lv: { rate: number }) { lv.rate *= 5; } } } as MechanicImpl<any>;
    const f = createTestFight({ seed: 7, mechanics: [fast, ...GUNNER.filter((m) => m.id !== 'gunner.bounce')], waypoints: LANE });
    const p = f.place('gunner', ...SIDE);
    if (!p.ok) throw new Error(p.reason);
    f.setLevel(p.tower.id, 40);
    expect(f.buy(p.tower.id, 'p:gunner/spread').ok).toBe(true);
    const s = p.tower.sheet.stats;
    const e = foe(f, 7);
    const T = 4;
    const evs = collect(f, 60 * T);
    expect(Math.abs(fires(evs, 'attack').length / T - band.max)).toBeLessThanOrEqual(0.5);
    const want = s.damage * (s.rate * 5) / band.max;
    for (const h of hitsOn(evs, e.id, 'attack')) expect([want, want * s.critMult].some((v) => close(h.amount, v))).toBe(true);
  });
});

/* ------------------------------------------------------------------ with every weapon's mechanics (the real registry) */

describe('integration: the default registry', () => {
  const builds: [WeaponId, Buy[]][] = [
    ['arc', [GATLING, ['p:gunner/speed', 5], ['x:gunner+arc/lane', 5], 'x:gunner+arc/thunderstorm', ['x:gunner+arc/storm-charge', 5]]],
    ['beam', [SNIPER, ['p:gunner/power', 5], ['x:gunner+beam/lane', 5], 'x:gunner+beam/fixation', ['x:gunner+beam/deep-lock', 5]]],
    ['cannon', [GATLING, ['p:gunner/spread', 5], ['x:gunner+cannon/lane', 5], 'x:gunner+cannon/saturation-barrage', ['x:gunner+cannon/heavy-barrage', 5]]],
    ['missile', [AUTOCANNON, ['p:gunner/speed', 5], ['x:gunner+missile/lane', 5], 'x:gunner+missile/swarm-fire', ['x:gunner+missile/sharp-fragments', 5]]],
    ['railgun', [AUTOCANNON, ['p:gunner/stagger', 3], ['x:gunner+railgun/lane', 5], 'x:gunner+railgun/rail-round', ['x:gunner+railgun/heavy-rail', 5]]],
  ];
  for (const [secondary, nodes] of builds) {
    test(`gunner+${secondary} synergy build fights a crowd with all six weapons' mechanics`, () => {
      const f = createTestFight({ seed: 5, waypoints: LANE });
      const p = f.place('gunner', ...SIDE);
      if (!p.ok) throw new Error(p.reason);
      f.setLevel(p.tower.id, 40);
      expect(f.pickSecondary(p.tower.id, secondary).ok).toBe(true);
      for (const n of nodes) { const [id, k] = Array.isArray(n) ? n : [n, 1]; for (let i = 0; i < k; i++) expect(f.buy(p.tower.id, id).ok).toBe(true); }
      for (let k = 0; k < 12; k++) f.spawn('mite', { d: 5 + k * 0.25, hp: 2e4, speed: 0.2, off: ((k % 3) - 1) * 0.15 });
      const evs = collect(f, 60 * 10);
      // a build that kills faster lands fewer hits (a Sniper with Power steps): the count only shows that it fights
      expect(evs.filter(isHit).length).toBeGreaterThan(20);    // a Sniper fires 2.4 a second
      expect(f.stats.kills).toBeGreaterThan(0);
    });
  }
});

/* ------------------------------------------------------------------ gunner+plasma (PAIRS-A) */

describe('gunner+plasma (with the Plasma mastery owner\'s plasma.lend, which pays the lent fields)', () => {
  const PLASMA_OWNER = ALL_MECHANICS.filter((m) => m.id === 'plasma.lend');
  const BELT = 'x:gunner+plasma/plasma-belt';
  const DISRUPTOR = 'x:gunner+plasma/disruptor-round';
  const pb = (nodes: Buy[] = []) => bench({ secondary: 'plasma', nodes, also: PLASMA_OWNER });
  /** The rounds among a target's attack hits: every n-th, at roundMult (its crit on top). */
  const roundsOf = (hits: FightEvent[], n: number) => hits.filter((_, i) => (i + 1) % n === 0);
  const fieldHits = (evs: FightEvent[], id: number) => hitsOn(evs, id, 'zone').filter((h) => h.name === 'gunner+plasma.round');

  test('Plasma Rounds (gateway): every roundEvery-th hit deals roundMult and leaves a lent field of lendShare of it a second', () => {
    const { f, t, s } = pb();
    expect(t.sheet.has['gunner+plasma.round']).toBe(true);
    expect(t.sheet.has['plasma.lend']).toBe(true);
    const target = foe(f, 7.2);
    const near = foe(f, 7.0);
    const evs = collect(f, 60 * 3);
    const n = Math.max(2, Math.round(s['gunner+plasma.roundEvery']));
    expect(n).toBe(baseOf('gunner+plasma.roundEvery'));
    const hits = hitsOn(evs, target.id, 'attack');
    expect(hits.length).toBeGreaterThan(2 * n);
    hits.forEach((h, i) => {
      const per = (i + 1) % n === 0 ? s.damage * s['gunner+plasma.roundMult'] : s.damage;
      expect([per, per * s.critMult].some((v) => close(h.amount, v))).toBe(true);
    });
    // the field: lendShare % of the round a second, paid every quarter second to every enemy in it, the strongest of
    // the tower's fields only (a crit round lays a stronger one)
    const tick = s['plasma.lendShare'] / 100 * 0.25;
    const round = s.damage * s['gunner+plasma.roundMult'];
    const fh = fieldHits(evs, near.id);
    expect(fh.length).toBeGreaterThan(3);
    for (const h of fh) expect([round * tick, round * s.critMult * tick].some((v) => close(h.amount, v))).toBe(true);
    // at most one field's damage per enemy per quarter second (the stacking rule)
    const times = fh.map((h) => h.time);
    expect(new Set(times).size).toBe(times.length);
  });

  test('Plasma Rounds: the field lies lendTime, radius lendRadius, under the round\'s target', () => {
    const { f, s } = pb();
    const target = foe(f, 7.2);
    const r = units(s['plasma.lendRadius']);
    let seen = false;
    for (let i = 0; i < 60 * 2; i++) {
      f.step(); f.drainEvents();
      for (const z of f.fields) if (z.look === 'gunner+plasma.round') {
        seen = true;
        expect(z.r).toBeCloseTo(r, 9);
        expect(z.until - z.born).toBeCloseTo(s['plasma.lendTime'], 6);
        expect(Math.hypot(z.x - target.x, z.y - target.y)).toBeLessThan(1e-6);
      }
    }
    expect(seen).toBe(true);
  });

  test('Plasma Rounds: a round hits shields at roundShield (the Gunner\'s own is x1), other bullets at x1', () => {
    const { f, s } = pb();
    expect(s['gunner+plasma.roundShield']).toBe(baseOf('gunner+plasma.roundShield'));
    const e = foe(f, 7.2, { shield: 1e12 });
    const hits = hitsOn(collect(f, 60 * 2), e.id, 'attack');
    const n = s['gunner+plasma.roundEvery'];
    hits.forEach((h, i) => {
      const per = (i + 1) % n === 0 ? s.damage * s['gunner+plasma.roundMult'] * s['gunner+plasma.roundShield'] : s.damage;
      expect([per, per * s.critMult].some((v) => close(h.amount, v))).toBe(true);
    });
    expect(e.disrupted ?? 0).toBe(0);
  });

  test('lane: plasma rounds hit harder, read from the data', () => {
    const { f, s } = pb([['x:gunner+plasma/lane', 5]]);
    expect(s['gunner+plasma.roundMult']).toBeCloseTo(baseOf('gunner+plasma.roundMult') * (1 + modOf('x:gunner+plasma/lane', 'gunner+plasma.roundMult', 'pct', 5) / 100), 9);
    for (let r = 1; r <= 5; r++) {
      const one = pb([['x:gunner+plasma/lane', r]]).s;
      expect(one['gunner+plasma.roundMult']).toBeCloseTo(baseOf('gunner+plasma.roundMult') * (1 + modOf('x:gunner+plasma/lane', 'gunner+plasma.roundMult', 'pct', r) / 100), 9);
    }
    const e = foe(f, 7.2);
    const rounds = roundsOf(hitsOn(collect(f, 60 * 2), e.id, 'attack'), s['gunner+plasma.roundEvery']);
    expect(rounds.length).toBeGreaterThan(0);
    for (const h of rounds) expect([1, s.critMult].some((c) => close(h.amount, s.damage * s['gunner+plasma.roundMult'] * c))).toBe(true);
  });

  test('Plasma Belt: rounds every 4th hit, fields wider; its bar makes them hotter', () => {
    const { f, t, s } = pb([BELT, ['x:gunner+plasma/belt-fields', 3]]);
    expect(t.sheet.has['gunner+plasma.round']).toBe(true);
    expect(s['gunner+plasma.roundEvery']).toBe(baseOf('gunner+plasma.roundEvery') + modOf(BELT, 'gunner+plasma.roundEvery'));
    expect(s['plasma.lendRadius']).toBeCloseTo(baseOf('plasma.lendRadius') * (1 + modOf(BELT, 'plasma.lendRadius', 'pct') / 100), 9);
    expect(s['plasma.lendShare']).toBe(baseOf('plasma.lendShare') + modOf('x:gunner+plasma/belt-fields', 'plasma.lendShare', 'add', 3));
    const plain = pb().s;
    expect(s.damage / plain.damage).toBeCloseTo(modOf(BELT, 'damage', 'mul') * (1 + 0.15), 9);   // the bar's 3 paid steps: +15%
    const e = foe(f, 7.2);
    const near = foe(f, 7.0);
    const evs = collect(f, 60 * 2);
    const hits = hitsOn(evs, e.id, 'attack');
    const n = s['gunner+plasma.roundEvery'];
    hits.forEach((h, i) => {
      const per = (i + 1) % n === 0 ? s.damage * s['gunner+plasma.roundMult'] : s.damage;
      expect([per, per * s.critMult].some((v) => close(h.amount, v))).toBe(true);
    });
    const round = s.damage * s['gunner+plasma.roundMult'], tick = s['plasma.lendShare'] / 100 * 0.25;
    const fh = fieldHits(evs, near.id);
    expect(fh.length).toBeGreaterThan(0);
    for (const h of fh) expect([round * tick, round * s.critMult * tick].some((v) => close(h.amount, v))).toBe(true);
    expect(f.fields.filter((z) => z.look === 'gunner+plasma.round').every((z) => close(z.r, units(s['plasma.lendRadius'])))).toBe(true);
  });

  test('Disruptor Round: rounds deal x5; a shield a round breaks stays Disrupted disrupt seconds; its bar adds to it', () => {
    const { f, t, s } = pb([DISRUPTOR, ['x:gunner+plasma/lasting-disruption', 5]]);
    expect(t.sheet.has['gunner+plasma.disruptor']).toBe(true);
    expect(s['gunner+plasma.roundMult']).toBe(baseOf('gunner+plasma.roundMult') + modOf(DISRUPTOR, 'gunner+plasma.roundMult'));
    expect(s['gunner+plasma.disrupt']).toBeCloseTo(baseOf('gunner+plasma.disrupt') + modOf(DISRUPTOR, 'gunner+plasma.disrupt') + modOf('x:gunner+plasma/lasting-disruption', 'gunner+plasma.disrupt', 'add', 5), 9);
    expect(s['plasma.lendShare']).toBeCloseTo(baseOf('plasma.lendShare') * modOf(DISRUPTOR, 'plasma.lendShare', 'mul'), 9);
    // a shield the bullets before a round cannot break even if all crit, and the round then can
    const n = s['gunner+plasma.roundEvery'];
    const e = foe(f, 7.2, { shield: s.damage * (n - 1) * s.critMult * 1.01 });
    expect(s['gunner+plasma.roundMult'] * s['gunner+plasma.roundShield']).toBeGreaterThan((n - 1) * s.critMult * 1.01 - (n - 1));
    let downAt = -1, disrupted = 0, idx = -1, count = 0;
    for (let i = 0; i < 60 * 3 && downAt < 0; i++) {
      f.step();
      for (const ev of f.drainEvents()) {
        if (isHit(ev) && ev.enemy === e.id && ev.cause === 'attack') count++;
        if (ev.type === 'shieldDown' && ev.enemy === e.id) { downAt = ev.time; idx = count + 1; }   // before its hit
      }
    }
    f.step(); f.drainEvents();                                // EnemyView.disrupted is refreshed with the next tick
    disrupted = e.disrupted ?? 0;
    expect(downAt).toBeGreaterThan(0);
    expect(idx % n).toBe(0);                                  // the round broke it
    expect(disrupted).toBeGreaterThan(s['gunner+plasma.disrupt'] - 0.05);
    expect(e.shield).toBe(0);
    expect(disrupted).toBeLessThanOrEqual(s['gunner+plasma.disrupt'] + 1e-9);
  });

  test('without Disruptor Round a broken shield is not Disrupted; a Gunner without Plasma lays no field and fires no round', () => {
    const { f, s } = pb();
    const n = s['gunner+plasma.roundEvery'];
    const e = foe(f, 7.2, { shield: s.damage * (n + 2) });
    skip(f, 60 * 3);
    expect(e.shield).toBe(0);
    expect(e.disrupted ?? 0).toBe(0);
    for (const sec of [undefined, 'cannon'] as const) {
      const b = bench(sec ? { secondary: sec } : {});
      expect(Object.keys(b.t.sheet.has).some((m) => m.startsWith('gunner+plasma') || m.startsWith('plasma.'))).toBe(false);
      const x = foe(b.f, 7.2);
      const evs = collect(b.f, 60 * 2);
      expect(b.f.fields.length).toBe(0);
      expect(evs.some((ev) => ev.name.startsWith('gunner+plasma') || ev.name.startsWith('plasma.'))).toBe(false);
      if (!sec) for (const h of hitsOn(evs, x.id, 'attack')) expect([b.s.damage, b.s.damage * b.s.critMult].some((v) => close(h.amount, v))).toBe(true);
    }
  });

  test('gunner+plasma synergy builds fight a crowd with every weapon\'s mechanics (the real registry)', () => {
    for (const nodes of [[GATLING, ['x:gunner+plasma/lane', 5], BELT, ['x:gunner+plasma/belt-fields', 5]], [SNIPER, ['x:gunner+plasma/lane', 5], DISRUPTOR, ['x:gunner+plasma/lasting-disruption', 5]]] as Buy[][]) {
      const f = createTestFight({ seed: 5, waypoints: LANE });
      const p = f.place('gunner', ...SIDE);
      if (!p.ok) throw new Error(p.reason);
      f.setLevel(p.tower.id, 40);
      expect(f.pickSecondary(p.tower.id, 'plasma').ok).toBe(true);
      for (const n of nodes) { const [id, k] = Array.isArray(n) ? n : [n, 1]; for (let i = 0; i < k; i++) expect(f.buy(p.tower.id, id).ok).toBe(true); }
      for (let k = 0; k < 12; k++) f.spawn('mite', { d: 5 + k * 0.25, hp: 2e4, speed: 0.2, off: ((k % 3) - 1) * 0.15, shield: 5e3 });
      const evs = collect(f, 60 * 10);
      expect(evs.filter(isHit).length).toBeGreaterThan(20);
      expect(evs.some((e) => isHit(e) && e.cause === 'zone' && e.name === 'gunner+plasma.round')).toBe(true);
      expect(f.stats.kills).toBeGreaterThan(0);
    }
  });
});
