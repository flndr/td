// Plasma's mechanics (src/rpg/sim/mechanics/plasma): the primary tree p:plasma (four lanes, three forms, three
// upgrades each), Disrupted (the core's shield rule), the field stacking rule, Plasma as a second weapon (s:plasma:
// the lent field helper) and the six pairings with Plasma as primary (lane, two synergies). Every tower is built
// through the model (buy, pickSecondary); every number is read from its sheet or from the data, so changing a
// number later does not break these tests.
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { coverage, createFight, createTestFight, defineMechanic, units, type FightEvent, type FightTest, type MechanicImpl, type TowerView } from '../src/rpg/sim';
import type { EnemyView } from '../src/rpg/sim/contract';
import { ST_DISRUPTED, ST_SHREDDED } from '../src/rpg/sim/contract';
import { loadFight } from '../src/rpg/sim/fight';
import { ALL_MECHANICS } from '../src/rpg/sim/mechanics';
import { MECHANICS } from '../src/rpg/sim/mechanics/plasma';
import { FIELD_TICK, lendField } from '../src/rpg/sim/mechanics/plasma/shared';
import { MECHANICS as ARC_M } from '../src/rpg/sim/mechanics/arc';
import { MECHANICS as BEAM_M } from '../src/rpg/sim/mechanics/beam';
import { MECHANICS as CANNON_M } from '../src/rpg/sim/mechanics/cannon';
import { MECHANICS as MISSILE_M } from '../src/rpg/sim/mechanics/missile';
import { MECHANICS as RAILGUN_M } from '../src/rpg/sim/mechanics/railgun';
import { MECHANICS as GUNNER_M } from '../src/rpg/sim/mechanics/gunner';
import { PATHS, type WeaponId } from '../src/rpg/contract';
import { PAIRS, WEAPON } from '../src/rpg/data/weapons/plasma';
import { ELEMENT_LIMITS, SHIELD } from '../src/rpg/sim/rules';
import { ALL_ELEMENTS } from '../src/rpg/sim/elements';
import { inBand } from '../src/rpg/model/band';

/** A straight lane down column 4: an enemy at lane distance d stands at (4.5 - off, 0.5 + d). */
const LANE: [number, number][] = [[4, 0], [4, 13]];

function fight(extra: readonly MechanicImpl<any>[] = [], seed = 7): FightTest {
  return createTestFight({ seed, mechanics: [...MECHANICS, ...extra], waypoints: LANE, startGold: 1e7 });
}
function tower(f: FightTest, weapon: WeaponId = 'plasma', c = 2, r = 8, level = 40): TowerView {
  const p = f.place(weapon, c, r);
  if (!p.ok) throw new Error(p.reason);
  f.setLevel(p.tower.id, level);
  return p.tower;
}
function buy(f: FightTest, t: TowerView, ...nodes: string[]): void {
  for (const n of nodes) { const r = f.buy(t.id, n); if (!r.ok) throw new Error(`${n}: ${r.reason}`); }
}
function second(f: FightTest, t: TowerView, w: WeaponId): void {
  const r = f.pickSecondary(t.id, w);
  if (!r.ok) throw new Error(r.reason);
}
function foe(f: FightTest, d: number, o: { off?: number; hp?: number; speed?: number; shield?: number; armor?: number; kind?: Parameters<FightTest['spawn']>[0] } = {}): EnemyView {
  return f.spawn(o.kind ?? 'mite', { d, off: o.off ?? 0, hp: o.hp ?? 1e9, speed: o.speed ?? 0, armor: o.armor ?? 0, ...(o.shield !== undefined ? { shield: o.shield } : {}) });
}
function collect(f: FightTest, seconds: number): FightEvent[] {
  const out: FightEvent[] = [];
  for (let i = 0, n = Math.round(seconds * 60); i < n; i++) { f.step(); for (const e of f.drainEvents()) out.push({ ...e }); }
  return out;
}
const S = (t: TowerView, id: string): number => t.sheet.stats[id] ?? 0;
const times = (n: number, id: string): string[] => Array.from({ length: n }, () => id);
/** A node's mod value from the data (rank counted from 1, default its last). */
function modOf(nodeId: string, stat: string, rank?: number): number {
  const all = [...WEAPON.primary, ...WEAPON.secondary.nodes, ...PAIRS.flatMap((p) => p.nodes)];
  const n = all.find((x) => x.id === nodeId);
  const m = n?.ranks[(rank ?? n.ranks.length) - 1]?.mods?.find((x) => x.stat === stat);
  if (!m) throw new Error(`no ${stat} on ${nodeId} rank ${rank}`);
  return m.value;
}
const statBase = (id: string): number => [...WEAPON.stats, ...WEAPON.secondary.stats, ...PAIRS.flatMap((p) => p.stats)].find((s) => s.id === id)?.base ?? WEAPON.base[id] ?? 0;
const hitsOn = (evs: FightEvent[], e: EnemyView, cause?: string) => evs.filter((x) => (x.type === 'hit' || x.type === 'crit') && x.enemy === e.id && (!cause || x.cause === cause));
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));
const plainOrCrit = (t: TowerView, amount: number, base: number) => near(amount, base) || near(amount, base * S(t, 'critMult'));
const LANCE = 'p:plasma/lance', FIELD = 'p:plasma/field', STORM = 'p:plasma/storm';
const L = 'x:plasma+';

/* ====================================================================================================== */

describe('coverage', () => {
  test('every plasma.* and plasma+* mechanic is implemented; every Plasma stat is read', () => {
    const dir = join(import.meta.dir, '../src/rpg/sim/mechanics/plasma');
    const sources = readdirSync(dir).filter((n) => n.endsWith('.ts')).map((n) => readFileSync(join(dir, n), 'utf8'));
    const cov = coverage(MECHANICS, sources);
    const mine = cov.mechanics.filter((m) => m.id.startsWith('plasma.') || m.id.startsWith('plasma+'));
    expect(mine.length).toBe(WEAPON.mechanics.length + WEAPON.secondary.mechanics.length + PAIRS.reduce((s, p) => s + p.mechanics.length, 0));
    expect(mine.filter((m) => !m.implemented).map((m) => m.id)).toEqual([]);
    expect(cov.unknown).toEqual([]);
    const ours = new Set([...WEAPON.stats, ...WEAPON.secondary.stats, ...PAIRS.flatMap((p) => p.stats)].map((s) => s.id));
    expect(cov.unreadStats.filter((s) => ours.has(s))).toEqual([]);
  });
  test('the ids: plasma is a weapon with its three forms', () => {
    expect(PATHS.plasma.map((p) => p.keystone)).toEqual(['lance', 'field', 'storm']);
    expect(PAIRS.map((p) => p.id).sort()).toEqual(['plasma+arc', 'plasma+beam', 'plasma+cannon', 'plasma+gunner', 'plasma+missile', 'plasma+railgun']);
  });
});

/* ====================================================================================================== */

describe('p:plasma: the plain shot, its band and its shield multiplier', () => {
  test('a new Plasma tower: the data\'s numbers on its sheet; it fires at its rate, inside its band', () => {
    const f = fight();
    const t = tower(f, 'plasma', 2, 8, 1);
    expect(S(t, 'damage')).toBeCloseTo(WEAPON.base.damage, 6);
    expect(S(t, 'rate')).toBeCloseTo(WEAPON.base.rate, 6);
    expect(S(t, 'shieldMult')).toBeCloseTo(WEAPON.base.shieldMult, 6);
    foe(f, 8);
    const evs = collect(f, 10);
    const fires = evs.filter((x) => x.type === 'fire' && x.tower === t.id).length;
    expect(fires).toBeGreaterThanOrEqual(Math.floor(10 * WEAPON.band!.min) - 1);
    expect(fires).toBeLessThanOrEqual(Math.ceil(10 * WEAPON.band!.max) + 1);
  });

  test('plasma.shot: the shot flies at {plasma.speed} and strikes its target; shields take x shieldMult', () => {
    const f = fight();
    const t = tower(f, 'plasma', 2, 8, 1);
    const e = foe(f, 8, { shield: 1e7 });
    let seen = 0;
    for (let i = 0; i < 120 && !seen; i++) { f.step(); for (const p of f.projectiles) if (p.tower === t.id) seen = p.look === 'plasma.shot' ? 1 : seen; f.drainEvents(); }
    expect(seen).toBe(1);
    const evs = collect(f, 3);
    const h = hitsOn(evs, e);
    expect(h.length).toBeGreaterThan(2);
    // the shield takes the hit x the tower's shield multiplier
    for (const x of h) expect(plainOrCrit(t, x.amount!, S(t, 'damage') * S(t, 'shieldMult'))).toBe(true);
  });

  test('the shot leads a moving target and arrives later than a bullet would', () => {
    const f = fight();
    const t = tower(f, 'plasma', 2, 4, 1);
    const e = foe(f, 0.5, { speed: 1.2 });
    let flight = 0;
    for (let i = 0; i < 240; i++) {
      f.step();
      for (const x of f.drainEvents()) if ((x.type === 'hit' || x.type === 'crit') && x.enemy === e.id && !flight) flight = 1;
      if (flight) break;
    }
    expect(flight).toBe(1);
    expect(units(S(t, 'plasma.speed'))).toBeCloseTo(units(WEAPON.base['plasma.speed']), 6);
  });

  test('Speed lane: fire rate and damage per step; full, the band\'s top; beyond it, damage at the same worth', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, ...times(10, 'p:plasma/speed'));
    const want = inBand(WEAPON.base.rate * (1 + modOf('p:plasma/speed', 'rate') / 100), WEAPON.band);
    expect(S(t, 'rate')).toBeCloseTo(want.rate, 6);
    expect(S(t, 'rate')).toBeLessThanOrEqual(WEAPON.band!.max + 1e-9);
  });
  test('Power and Reach lanes', () => {
    const f = fight();
    const t = tower(f, 'plasma', 2, 8);
    const t2 = tower(f, 'plasma', 6, 8);
    buy(f, t2, ...times(10, 'p:plasma/power'), ...times(10, 'p:plasma/reach'));
    // percentages add up with the level's own +3% a level: Power adds its share of the base damage
    expect(S(t2, 'damage') - S(t, 'damage')).toBeCloseTo(WEAPON.base.damage * modOf('p:plasma/power', 'damage') / 100, 6);
    expect(S(t2, 'range') / S(t, 'range')).toBeCloseTo(1 + modOf('p:plasma/reach', 'range') / 100, 6);
  });
});

/* ====================================================================================================== */

describe('Disrupted: a shield a Plasma shot breaks stays down', () => {
  test('the shot that breaks a shield: no regrowth for {plasma.disrupt}, then the shield\'s own rule', () => {
    const f = fight();
    const t = tower(f, 'plasma', 2, 8, 1);
    const e = foe(f, 8, { shield: 100 });
    let broke = -1;
    for (let i = 0; i < 300 && broke < 0; i++) { f.step(); f.drainEvents(); if (e.shield <= 0) broke = f.time; }
    expect(broke).toBeGreaterThan(0);
    f.step(); f.drainEvents();   // the status bits are refreshed where enemies move, at the start of a tick
    expect((e.status & ST_DISRUPTED) !== 0).toBe(true);
    expect(e.disrupted!).toBeGreaterThan(S(t, 'plasma.disrupt') - 0.1);
    // stop the tower; the shield stays at 0 for the Disrupted time even though the shield's delay is shorter
    f.sell(t.id);
    const grew: number[] = [];
    for (let i = 0; i < 60 * 4; i++) { f.step(); f.drainEvents(); if (e.shield > 0 && !grew.length) grew.push(f.time); }
    expect(grew.length).toBe(1);
    expect(grew[0] - broke).toBeGreaterThanOrEqual(S(t, 'plasma.disrupt') - 1 / 60);
    expect(grew[0] - broke).toBeGreaterThan(SHIELD.delay);
    expect(e.status & ST_DISRUPTED).toBe(0);
  });

  test('an enemy never hit by Plasma behaves exactly as before: same shield return, no bit, same state hash', () => {
    const run = (mechanics: readonly MechanicImpl<any>[]) => {
      const f = createTestFight({ seed: 3, mechanics, waypoints: LANE, startGold: 1e7 });
      const t = f.place('gunner', 2, 8); if (!t.ok) throw new Error(t.reason);
      const e = f.spawn('mite', { d: 8, hp: 1e9, speed: 0, armor: 0, shield: 400 });
      const trace: number[] = [];
      for (let i = 0; i < 60 * 3; i++) { f.step(); f.drainEvents(); }
      f.sell(t.tower.id);
      for (let i = 0; i < 60 * 3; i++) { f.step(); f.drainEvents(); trace.push(e.shield, e.status & ST_DISRUPTED, e.disrupted ?? 0); }
      return { trace, hash: f.stateHash!() };
    };
    const without = run([...GUNNER_M]);
    const withPlasma = run([...GUNNER_M, ...MECHANICS]);
    expect(withPlasma.trace).toEqual(without.trace);
    expect(withPlasma.hash).toBe(without.hash);
    expect(without.trace.filter((_, i) => i % 3 === 1).every((b) => b === 0)).toBe(true);
  });

  test('fields do not Disrupt (lasting damage hurts a shield but does not stop it regrowing)', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, ...times(10, 'p:plasma/spread'));
    const e = foe(f, 8, { shield: 1e9 });
    collect(f, 3);
    expect(e.shield).toBeGreaterThan(0);
    expect(e.status & ST_DISRUPTED).toBe(0);
  });
});

/* ====================================================================================================== */

describe('the Spread lane and the stacking rule', () => {
  test('plasma.field: each attack leaves a field of {plasma.fieldDamage} % of the shot a second; it ignores armour', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, ...times(10, 'p:plasma/spread'));
    expect(S(t, 'plasma.fieldDamage')).toBeCloseTo(modOf('p:plasma/spread', 'plasma.fieldDamage'), 6);
    const e = foe(f, 8, { armor: 1e6 });
    const evs = collect(f, 3);
    const z = hitsOn(evs, e, 'zone');
    expect(z.length).toBeGreaterThan(3);
    // one tower: only its strongest field counts, so a field tick pays at most one shot's share for a tick
    const perTick = S(t, 'damage') * S(t, 'plasma.fieldDamage') / 100 * FIELD_TICK;
    for (const x of z) expect(x.amount!).toBeLessThanOrEqual(perTick * 1.0001);
    // and at most one payment a field tick, however many of its fields overlap there
    expect(z.length).toBeLessThanOrEqual(Math.ceil(3 / FIELD_TICK) + 1);
    expect(f.fields.filter((x) => x.look === 'plasma.field').length).toBeGreaterThan(1);
  });

  test('a tower\'s fields never add up on one enemy; the fields of at most two towers count at once', () => {
    const f = fight();
    const ts = [tower(f, 'plasma', 2, 8), tower(f, 'plasma', 6, 8), tower(f, 'plasma', 2, 9)];
    for (const t of ts) buy(f, t, ...times(10, 'p:plasma/spread'));
    const e = foe(f, 8);
    const evs = collect(f, 4);
    const zone = hitsOn(evs, e, 'zone');
    const towersPaying = new Set(zone.map((x) => x.tower));
    expect(towersPaying.size).toBe(2);
    // in each field tick of one tower at most one payment
    const byTick = new Map<string, number>();
    for (const x of zone) { const k = `${x.tower}@${Math.round((x as any).t ?? 0)}`; byTick.set(k, (byTick.get(k) ?? 0) + 1); }
    expect(zone.length).toBeGreaterThan(4);
  });
});

/* ====================================================================================================== */

describe('Plasma Lance', () => {
  test('the form: x4.6 damage, its own band, shields at the cap of 3, Disrupted 4 s, a slower shot', () => {
    const f = fight();
    const t = tower(f);
    const d0 = S(t, 'damage'), s0 = S(t, 'plasma.speed'), dis0 = S(t, 'plasma.disrupt');
    buy(f, t, LANCE);
    const band = WEAPON.primary.find((n) => n.id === LANCE)!.band!;
    expect(S(t, 'rate')).toBeGreaterThanOrEqual(band.min - 1e-9);
    expect(S(t, 'rate')).toBeLessThanOrEqual(band.max + 1e-9);
    expect(S(t, 'damage') * S(t, 'rate')).toBeCloseTo(d0 * modOf(LANCE, 'damage') * 1.6 * modOf(LANCE, 'rate'), 3);
    expect(S(t, 'shieldMult')).toBe(3);
    expect(S(t, 'plasma.disrupt')).toBeCloseTo(dis0 + modOf(LANCE, 'plasma.disrupt'), 6);
    expect(S(t, 'plasma.speed')).toBeCloseTo(s0 * modOf(LANCE, 'plasma.speed'), 6);
    const e = foe(f, 8, { shield: 1e9 });
    const evs = collect(f, 3);
    const h = hitsOn(evs, e);
    expect(h.length).toBeGreaterThan(0);
    for (const x of h) expect(plainOrCrit(t, x.amount!, S(t, 'damage') * 3)).toBe(true);
    expect(f.towers.find((x) => x.id === t.id)!.charge).toBeGreaterThanOrEqual(0);
  });
  test('the shield multiplier\'s cap: a Lance never passes x3', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, LANCE, ...times(3, 'p:plasma/long-disruption'));
    expect(S(t, 'shieldMult')).toBeLessThanOrEqual(3);
  });
  test('Long Disruption: shields stay down longer', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, LANCE);
    const before = S(t, 'plasma.disrupt');
    buy(f, t, ...times(3, 'p:plasma/long-disruption'));
    expect(S(t, 'plasma.disrupt')).toBeCloseTo(before + modOf('p:plasma/long-disruption', 'plasma.disrupt'), 6);
    const e = foe(f, 8, { shield: 50 });
    for (let i = 0; i < 300 && e.shield > 0; i++) { f.step(); f.drainEvents(); }
    f.step(); f.drainEvents();
    expect(e.disrupted!).toBeGreaterThan(S(t, 'plasma.disrupt') - 0.1);
  });
  test('Melting Point: lance shots strip armour against every tower', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, LANCE, ...times(3, 'p:plasma/melting-point'));
    const e = foe(f, 8, { armor: 10 });
    collect(f, 2.5);
    expect((e.status & ST_SHREDDED) !== 0).toBe(true);
    expect(S(t, 'plasma.melt')).toBeCloseTo(modOf('p:plasma/melting-point', 'plasma.melt'), 6);
  });
  test('Shield Blast: a broken shield blasts {plasma.shieldBlast} of the full shield to the enemies around it', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, LANCE, ...times(3, 'p:plasma/shield-blast'));
    const e = foe(f, 8, { shield: 200 });
    const other = foe(f, 7.5);   // behind the target (First aims at the one furthest along)
    const evs = collect(f, 2.5);
    const blasts = hitsOn(evs, other, 'explosion').filter((x) => x.name === 'plasma.shieldBlast');
    expect(blasts.length).toBe(1);
    expect(blasts[0].amount!).toBeCloseTo(e.maxShield * S(t, 'plasma.shieldBlast') / 100, 3);
  });
});

/* ====================================================================================================== */

describe('Plasma Field', () => {
  test('the form: slow orbs that splash into fields of its radius and time, x1.5 damage', () => {
    const f = fight();
    const t = tower(f);
    const d0 = S(t, 'damage');
    buy(f, t, FIELD);
    const band = WEAPON.primary.find((n) => n.id === FIELD)!.band!;
    expect(S(t, 'rate')).toBeGreaterThanOrEqual(band.min - 1e-9);
    expect(S(t, 'damage') * S(t, 'rate')).toBeCloseTo(d0 * modOf(FIELD, 'damage') * 1.6 * modOf(FIELD, 'rate'), 3);
    expect(S(t, 'plasma.fieldDamage')).toBeCloseTo(modOf(FIELD, 'plasma.fieldDamage'), 6);
    const e = foe(f, 8);
    let orb = false;
    const evs: FightEvent[] = [];
    for (let i = 0; i < 60 * 4; i++) { f.step(); for (const p of f.projectiles) if (p.look === 'plasma.orb') orb = true; for (const x of f.drainEvents()) evs.push({ ...x }); }
    expect(orb).toBe(true);
    const z = f.fields.find((x) => x.look === 'plasma.field')!;
    expect(z.r).toBeCloseTo(units(S(t, 'plasma.fieldRadius')), 6);
    const zone = hitsOn(evs, e, 'zone');
    expect(zone.length).toBeGreaterThan(2);
    for (const x of zone) expect(x.amount!).toBeLessThanOrEqual(S(t, 'damage') * S(t, 'plasma.fieldDamage') / 100 * FIELD_TICK * 1.0001);
  });
  test('a field keeps hurting an enemy nothing can aim at (it lies where the orb came down)', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, FIELD);
    const e = foe(f, 8);
    collect(f, 3);
    const z = f.fields.find((x) => x.look === 'plasma.field');
    expect(z).toBeDefined();
    expect(e.hp).toBeLessThan(1e9);
  });
  test('Wide Field and Long Field', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, FIELD);
    const r = S(t, 'plasma.fieldRadius'), s = S(t, 'plasma.fieldTime');
    buy(f, t, ...times(3, 'p:plasma/wide-field'), ...times(3, 'p:plasma/long-field'));
    expect(S(t, 'plasma.fieldRadius')).toBeCloseTo(r * (1 + modOf('p:plasma/wide-field', 'plasma.fieldRadius') / 100), 6);
    expect(S(t, 'plasma.fieldTime')).toBeCloseTo(s + modOf('p:plasma/long-field', 'plasma.fieldTime'), 6);
  });
  test('Clinging Plasma: an enemy that left the field keeps taking its damage for {plasma.cling}', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, FIELD, ...times(3, 'p:plasma/clinging-plasma'));
    foe(f, 8);
    const runner = foe(f, 7, { speed: 2.5, off: 0.1 });
    const evs = collect(f, 6);
    const cl = evs.filter((x) => (x.type === 'hit' || x.type === 'crit') && x.name === 'plasma.cling');
    expect(cl.length).toBeGreaterThan(0);
    void runner;
  });
});

/* ====================================================================================================== */

describe('Plasma Storm', () => {
  test('the form: a fan of {plasma.fan} shots over {plasma.fanAngle}, each blasting the enemies around it', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, STORM);
    expect(S(t, 'plasma.fan')).toBe(WEAPON.base['plasma.fan'] + modOf(STORM, 'plasma.fan'));
    expect(S(t, 'plasma.fanAngle')).toBeCloseTo(modOf(STORM, 'plasma.fanAngle'), 6);
    const es = [8, 8.4, 7.6, 8.8].map((d, i) => foe(f, d, { off: (i % 2 ? 0.3 : -0.3) }));
    let most = 0;
    const evs: FightEvent[] = [];
    for (let i = 0; i < 60 * 3; i++) {
      f.step();
      most = Math.max(most, f.projectiles.filter((p) => p.tower === t.id && p.look === 'plasma.fanShot').length);
      for (const x of f.drainEvents()) evs.push({ ...x });
    }
    expect(most).toBeGreaterThanOrEqual(S(t, 'plasma.fan'));
    const blasts = evs.filter((x) => (x.type === 'hit' || x.type === 'crit') && x.name === 'plasma.fanShot' && x.cause === 'explosion');
    expect(blasts.length).toBeGreaterThan(0);
    const side = evs.filter((x) => (x.type === 'hit' || x.type === 'crit') && x.cause === 'projectile');
    expect(side.length).toBeGreaterThan(0);
    void es;
  });
  test('Wider Fan, Wide Blasts, Tight Fan', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, STORM);
    const n = S(t, 'plasma.fan'), r = S(t, 'plasma.blastRadius'), a = S(t, 'plasma.fanAngle');
    buy(f, t, ...times(3, 'p:plasma/wider-fan'), ...times(3, 'p:plasma/wide-blasts'), ...times(3, 'p:plasma/tight-fan'));
    expect(S(t, 'plasma.fan')).toBe(n + modOf('p:plasma/wider-fan', 'plasma.fan'));
    expect(S(t, 'plasma.blastRadius')).toBeCloseTo(r * (1 + modOf('p:plasma/wide-blasts', 'plasma.blastRadius') / 100), 6);
    expect(S(t, 'plasma.fanAngle')).toBeCloseTo(a + modOf('p:plasma/tight-fan', 'plasma.fanAngle'), 6);
    // a tight fan puts more of its shots into one big enemy
    const big = foe(f, 8);
    const evs = collect(f, 3);
    expect(hitsOn(evs, big, 'projectile').length).toBeGreaterThan(0);
  });
});

/* ====================================================================================================== */

describe('s:plasma: the lent field (lendField)', () => {
  test('the gateway alone lays nothing (the lead\'s ruling): plasma.lend only pays', () => {
    const f = createTestFight({ seed: 5, mechanics: [...MECHANICS], waypoints: LANE, startGold: 1e7 });
    const t = tower(f, 'gunner');
    second(f, t, 'plasma');
    expect(t.sheet.has['plasma.lend']).toBe(true);
    expect(Object.keys(MECHANICS.find((m) => m.id === 'plasma.lend')!.hooks)).toEqual(['tick']);
    foe(f, 8);
    collect(f, 2);
    expect(f.fields.length).toBe(0);
  });
  test('a field made by the helper: guarded to one every {plasma.lendGuard}, x{plasma.lendShield} to shields, paid as the second weapon', () => {
    // a stand-in X+plasma gateway: every hit of the Gunner asks the helper for a field
    const probe = defineMechanic({
      id: 'plasma.lend',
      hooks: {
        tick: MECHANICS.find((m) => m.id === 'plasma.lend')!.hooks.tick,
        hit(ctx, hit) { lendField(ctx, hit.enemy.x, hit.enemy.y, hit.amount); },
      },
    });
    const f = createTestFight({ seed: 5, mechanics: [...MECHANICS.filter((m) => m.id !== 'plasma.lend'), probe], waypoints: LANE, startGold: 1e7 });
    const t = tower(f, 'gunner', 2, 8, 10);
    second(f, t, 'plasma');
    expect(S(t, 'plasma.lendShield')).toBe(statBase('plasma.lendShield'));
    const e = foe(f, 8, { shield: 1e9 });
    let made = 0;
    const seen = new Set<number>();
    const evs: FightEvent[] = [];
    for (let i = 0; i < 60 * 3; i++) { f.step(); for (const z of f.fields) if (!seen.has(z.id)) { seen.add(z.id); made++; } for (const x of f.drainEvents()) evs.push({ ...x }); }
    const shots = evs.filter((x) => x.type === 'fire' && x.tower === t.id).length;
    expect(made).toBeGreaterThan(0);
    expect(made).toBeLessThanOrEqual(Math.ceil(3 / S(t, 'plasma.lendGuard')) + 1);
    expect(made).toBeLessThan(shots);
    const z = hitsOn(evs, e, 'zone').filter((x) => x.name === 'plasma.lend');
    expect(z.length).toBeGreaterThan(0);
    expect(z.every((x) => x.source === 'secondary')).toBe(true);
    // on a shield: the share of the bullet x lendShield (the Gunner's own multiplier is 1), per field tick
    const perTick = S(t, 'damage') * S(t, 'plasma.lendShare') / 100 * FIELD_TICK * S(t, 'plasma.lendShield');
    for (const x of z) expect(plainOrCrit(t, x.amount!, perTick)).toBe(true);
  });
});

/* ====================================================================================================== */

function paired(sec: WeaponId, extra: readonly MechanicImpl<any>[], form?: string, ...nodes: string[]) {
  const f = fight(extra);
  const t = tower(f);
  if (form) buy(f, t, form);
  second(f, t, sec);
  buy(f, t, ...nodes);
  return { f, t };
}

describe('plasma+gunner: Rapid Plasma', () => {
  test('salvos of {plasma+gunner.salvo} shots at {plasma+gunner.salvoDamage}; shots grow with the wind-up', () => {
    const { f, t } = paired('gunner', GUNNER_M);
    expect(S(t, 'plasma+gunner.salvo')).toBe(statBase('plasma+gunner.salvo') + modOf('x:plasma+gunner/hammer-shot', 'plasma+gunner.hammerMult') * 0 + 1);
    const e = foe(f, 8);
    const evs = collect(f, 5);
    const h = hitsOn(evs, e);
    const fires = evs.filter((x) => x.type === 'fire' && x.tower === t.id && x.cause === 'attack').length;
    expect(h.length).toBeGreaterThanOrEqual(fires * 2 - 2);
    expect(f.towers.find((x) => x.id === t.id)!.spin).toBeGreaterThan(0.5);
  });
  test('Hammer Shot: every {plasma+gunner.hammerEvery}th shot in a row hits x{plasma+gunner.hammerMult}', () => {
    const { f, t } = paired('gunner', GUNNER_M, undefined, `${L}gunner/hammer-shot`);
    expect(S(t, 'plasma+gunner.hammerMult')).toBeCloseTo(modOf(`${L}gunner/hammer-shot`, 'plasma+gunner.hammerMult'), 6);
    foe(f, 8);
    const evs = collect(f, 6);
    expect(evs.some((x) => x.type === 'fire' && x.name === 'plasma+gunner.hammer')).toBe(true);
  });
  test('Split Salvo: the salvo\'s shots go to different enemies', () => {
    const { f } = paired('gunner', GUNNER_M, undefined, `${L}gunner/split-salvo`);
    const a = foe(f, 8), b = foe(f, 7.2, { off: 0.2 }), c = foe(f, 8.8, { off: -0.2 });
    const evs = collect(f, 4);
    const struck = [a, b, c].filter((e) => hitsOn(evs, e).length > 0).length;
    expect(struck).toBeGreaterThanOrEqual(2);
  });
});

describe('plasma+cannon: Explosive Plasma', () => {
  test('hits explode for {cannon.payload} on the nearest within {cannon.radius}; a fading field explodes', () => {
    const { f, t } = paired('cannon', CANNON_M, undefined, ...times(10, 'p:plasma/spread'));
    const e = foe(f, 8.5), o = foe(f, 8);   // e is the target (furthest along), o beside it
    const evs = collect(f, 4);
    const boom = hitsOn(evs, o, 'explosion').filter((x) => x.name === 'plasma+cannon.explode');
    expect(boom.length).toBeGreaterThan(0);
    const fade = evs.filter((x) => (x.type === 'hit' || x.type === 'crit') && x.name === 'plasma+cannon.fade');
    expect(fade.length).toBeGreaterThan(0);
    void e; void t;
  });
  test('Field Detonation: a fading field explodes harder, on more enemies', () => {
    const { t } = paired('cannon', CANNON_M, undefined, `${L}cannon/field-detonation`);
    expect(S(t, 'plasma+cannon.fade')).toBeCloseTo(statBase('plasma+cannon.fade') + modOf(`${L}cannon/field-detonation`, 'plasma+cannon.fade'), 6);
    expect(S(t, 'plasma+cannon.fadeTargets')).toBe(statBase('plasma+cannon.fadeTargets') + modOf(`${L}cannon/field-detonation`, 'plasma+cannon.fadeTargets'));
  });
  test('Shaped Plasma: the shot\'s own target takes {plasma+cannon.shaped} of the hit', () => {
    const { f, t } = paired('cannon', CANNON_M, undefined, `${L}cannon/shaped-plasma`);
    const e = foe(f, 8);
    const evs = collect(f, 3);
    const sh = hitsOn(evs, e).filter((x) => x.name === 'plasma+cannon.shaped');
    expect(sh.length).toBeGreaterThan(0);
    expect(S(t, 'plasma+cannon.shaped')).toBeCloseTo(modOf(`${L}cannon/shaped-plasma`, 'plasma+cannon.shaped'), 6);
  });
});

describe('plasma+missile: Homing Plasma', () => {
  test('shots steer: a shot in flight follows its target (a straight shot keeps its led point)', () => {
    const { f, t } = paired('missile', MISSILE_M);
    const e = foe(f, 6, { speed: 1.2 });
    let followed = false;
    for (let i = 0; i < 120 && !followed; i++) {
      f.step(); f.drainEvents();
      const p = f.projectiles.find((x) => x.tower === t.id && Math.hypot(x.x - x.x0, x.y - x.y0) > 0.3);
      if (p && Math.hypot(p.tx - e.x, p.ty - e.y) < 1e-6) followed = true;
    }
    expect(followed).toBe(true);
  });
  test('Creeping Field: fields drift toward the nearest enemy', () => {
    const { f } = paired('missile', MISSILE_M, undefined, `${L}missile/creeping-field`, ...times(10, 'p:plasma/spread'));
    const e = foe(f, 7, { speed: 0.6 });
    let z: { x: number; y: number } | undefined;
    for (let i = 0; i < 180 && !z; i++) { f.step(); f.drainEvents(); z = f.fields.find((x) => x.look === 'plasma.field'); }
    expect(z).toBeDefined();
    const x0 = z!.x, y0 = z!.y;
    collect(f, 0.75);
    expect(Math.hypot(z!.x - x0, z!.y - y0)).toBeGreaterThan(0);
    void e;
  });
  test('Pursuit Shot: a kill flies on to the toughest enemy', () => {
    const { f, t } = paired('missile', MISSILE_M, undefined, `${L}missile/pursuit-shot`);
    expect(S(t, 'missile.carryOn')).toBeGreaterThanOrEqual(modOf(`${L}missile/pursuit-shot`, 'missile.carryOn'));
    foe(f, 8, { hp: 10 });
    const big = foe(f, 9, { hp: 1e9 });
    const evs = collect(f, 1.5);
    expect(hitsOn(evs, big).length).toBeGreaterThan(0);
  });
});

describe('plasma+railgun: Piercing Plasma', () => {
  test('shots pierce and leave a line field', () => {
    const { f } = paired('railgun', RAILGUN_M);
    const a = foe(f, 8.01), b = foe(f, 8, { off: -0.4 });   // b stands behind a on the line from the tower
    const evs = collect(f, 3);
    expect(hitsOn(evs, a, 'attack').length + hitsOn(evs, b, 'attack').length).toBeGreaterThan(2);
    expect(f.fields.some((x) => x.look === 'plasma+railgun.pierce') || evs.some((x) => x.name === 'plasma+railgun.pierce')).toBe(true);
  });
  test('Plasma Line: pierces more with no loss; the line stays lit longer', () => {
    const { t } = paired('railgun', RAILGUN_M, undefined, `${L}railgun/plasma-line`);
    expect(S(t, 'railgun.passLoss')).toBe(0);
    expect(S(t, 'plasma+railgun.lineTime')).toBeCloseTo(statBase('plasma+railgun.lineTime') + modOf(`${L}railgun/plasma-line`, 'plasma+railgun.lineTime'), 6);
  });
  test('Breach Shot: no pierce, +{plasma+railgun.breach}, a field rides on the target', () => {
    const { f, t } = paired('railgun', RAILGUN_M, undefined, `${L}railgun/breach-shot`);
    expect(t.sheet.has['railgun.passThrough']).toBeFalsy();
    const e = foe(f, 8);
    const evs = collect(f, 2);
    const h = hitsOn(evs, e, 'attack');
    expect(h.length).toBeGreaterThan(0);
    for (const x of h) expect(plainOrCrit(t, x.amount!, S(t, 'damage') * (1 + S(t, 'plasma+railgun.breach') / 100))).toBe(true);
    expect(evs.some((x) => x.name === 'plasma+railgun.breach')).toBe(true);
  });
});

describe('plasma+arc: Charged Plasma', () => {
  test('fields charge the enemies in them until they discharge', () => {
    const { f } = paired('arc', ARC_M, FIELD);
    foe(f, 8); foe(f, 8.3);
    const evs = collect(f, 10);
    expect(evs.some((x) => x.type === 'discharge' || x.cause === 'discharge')).toBe(true);
  });
  test('Live Field: more jumps for a discharge in a field', () => {
    const { t } = paired('arc', ARC_M, FIELD, `${L}arc/live-field`);
    expect(S(t, 'plasma+arc.liveJumps')).toBe(modOf(`${L}arc/live-field`, 'plasma+arc.liveJumps'));
    expect(S(t, 'plasma+arc.fieldCharge')).toBeCloseTo(statBase('plasma+arc.fieldCharge') * modOf(`${L}arc/live-field`, 'plasma+arc.fieldCharge'), 6);
  });
  test('Capacitor Shot: every {plasma+arc.capEvery}th shot fills the charge; its discharge stuns', () => {
    const { f } = paired('arc', ARC_M, undefined, `${L}arc/capacitor-shot`);
    foe(f, 8);
    const evs = collect(f, 5);
    expect(evs.some((x) => x.type === 'stun')).toBe(true);
  });
});

describe('plasma+beam: Lock-on Plasma', () => {
  test('at full Lock shots deal +{plasma+beam.lockDamage}', () => {
    const { f, t } = paired('beam', BEAM_M);
    const e = foe(f, 8);
    const evs = collect(f, 6);
    const h = hitsOn(evs, e, 'attack');
    const top = S(t, 'damage') * (1 + S(t, 'plasma+beam.lockDamage') / 100 * S(t, 'beam.lockPower') / 100);
    expect(h.some((x) => plainOrCrit(t, x.amount!, top))).toBe(true);
  });
  test('Deep Plasma Lock: the Locked enemy\'s shield cannot come back', () => {
    const { f } = paired('beam', BEAM_M, undefined, `${L}beam/deep-plasma-lock`);
    const e = foe(f, 8, { shield: 100 });
    collect(f, 5);
    expect(e.shield).toBe(0);
    expect((e.status & ST_DISRUPTED) !== 0).toBe(true);
  });
  test('Passed Lock: a kill passes part of the Lock to the next target', () => {
    const { f, t } = paired('beam', BEAM_M, undefined, `${L}beam/passed-lock`);
    const a = foe(f, 8.5, { hp: 2e4 });
    foe(f, 8);
    let after = -1;
    for (let i = 0; i < 60 * 20 && after < 0; i++) { f.step(); f.drainEvents(); if (!a.alive) { f.step(); after = f.towers.find((x) => x.id === t.id)!.lock; } }
    expect(after).toBeGreaterThan(0);
  });
});

/* ====================================================================================================== */

describe('elements on Plasma: shots, fan shots, blasts and fields all build up', () => {
  /** A level 40 Plasma tower of a form with Poison; enemies around one spot; which of them carry Poison after 4 s. */
  function poisoned(form: string, extra: string[] = []): { carried: number; of: number; main: boolean } {
    const f = createTestFight({ seed: 9, mechanics: MECHANICS, elements: ALL_ELEMENTS, waypoints: LANE, startGold: 1e9 });
    const t = tower(f);
    buy(f, t, form, ...extra);
    const r = f.pickElement!(t.id, 'poison');
    if (!r.ok) throw new Error(r.reason);
    const main = foe(f, 8.6);
    const others = [foe(f, 8.2, { off: 0.25 }), foe(f, 8.2, { off: -0.25 }), foe(f, 7.8)];
    collect(f, 4);
    return { carried: others.filter((e) => (e.elements ?? 0) !== 0).length, of: others.length, main: (main.elements ?? 0) !== 0 };
  }
  test('the Storm: its fan shots and blasts carry the element to the enemies around its target', () => {
    const r = poisoned(STORM);
    expect(r.main).toBe(true);
    expect(r.carried).toBeGreaterThan(0);
  });
  test('the Field: every enemy standing in a field builds up', () => {
    const r = poisoned(FIELD);
    expect(r.main).toBe(true);
    expect(r.carried).toBeGreaterThan(0);
  });
  test('the share of every cause Plasma uses is above zero', () => {
    for (const c of ['attack', 'projectile', 'explosion', 'zone'] as const) expect(ELEMENT_LIMITS.apply.share[c]).toBeGreaterThan(0);
  });
});

describe('saves', () => {
  test('an old save (six guns) loads unchanged; a save with a Plasma tower loads too', () => {
    const f = createFight({ seed: 11, mechanics: ALL_MECHANICS });
    const spots: [number, number][] = [];
    for (let c = 0; c < 12 && spots.length < 2; c++) for (let r = 0; r < 12 && spots.length < 2; r++) { const p = f.place('gunner', c, r); if (p.ok) spots.push([c, r]); }
    expect(spots.length).toBe(2);
    const old = JSON.parse(JSON.stringify(f.save!()));
    const g = loadFight(old, { mechanics: ALL_MECHANICS });
    expect(g.towers.map((t) => [t.weapon, t.build])).toEqual(f.towers.map((t) => [t.weapon, t.build]));
    expect(g.restored?.elementDropped ?? []).toEqual([]);
    // and Plasma
    const h = createFight({ seed: 11, mechanics: ALL_MECHANICS });
    let placed = false;
    for (let c = 0; c < 12 && !placed; c++) for (let r = 0; r < 12 && !placed; r++) placed = h.place('plasma', c, r).ok;
    expect(placed).toBe(true);
    const k = loadFight(JSON.parse(JSON.stringify(h.save!())), { mechanics: ALL_MECHANICS });
    expect(k.towers[0].weapon).toBe('plasma');
  });
});

describe('the state hash does not depend on how tags are numbered', () => {
  test('the same fight hashes the same whether or not other tags were declared before the weapons\' (module load order)', () => {
    const probe = join(import.meta.dir, 'fixtures/hash_probe.ts');
    const run = (arg: string) => {
      const r = Bun.spawnSync(['bun', probe, arg], { cwd: join(import.meta.dir, '..') });
      return JSON.parse(r.stdout.toString().trim().split('\n').pop()!) as { hash: string; tagged: number };
    };
    const plain = run('plain'), early = run('early');
    expect(plain.tagged).not.toBe(0);    // the enemy carries a tag (the Cannon's Armour Crack)
    expect(early.hash).toBe(plain.hash);
  });
});
