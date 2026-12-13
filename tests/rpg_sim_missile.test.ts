// The Missile Launcher's mechanics (src/rpg/sim/mechanics/missile): its lanes, forms and upgrades, the Missile
// mastery's gateway (Homing) on other primaries, and the five missile+X pairings: lane, synergies and bars.
//
// Every fight here runs on a straight test lane along row 7 (y = 7.5, lane distance d = x + 0.5) with the tower
// at tile (4, 5), two tiles above it; enemies stand still unless a test says otherwise. Fights run the Missile
// mechanics plus, where a pairing needs the secondary's shared mechanic, that mechanic: the real one if its owner
// registered it (beam.lock), else a tiny local stand-in with the same id (see `withShared`).
// Numbers come from the data (modOf, modAt), so a balance pass never has to touch this file.
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  coverage, createTestFight, defineMechanic, units, ST_BURNING, type EnemyView, type FightEvent, type FightTest, type MechanicImpl, type TargetMode, type TowerView,
} from '../src/rpg/sim';
import type { WeaponId } from '../src/rpg/contract';
import { PAIRS, WEAPONS } from '../src/rpg/data';
import { ALL_MECHANICS } from '../src/rpg/sim/mechanics';
import { MECHANICS } from '../src/rpg/sim/mechanics/missile';

const LANE: (readonly [number, number])[] = [[-1, 7], [11, 7]];
const TOWER: [number, number] = [4, 5];          // centre (4.5, 5.5)

const SWARM = 'p:missile/swarm-launcher';
const CRUISE = 'p:missile/cruise-missile';
const SEEKER = 'p:missile/seeker-battery';

/* ---------------------------------------------------------------- helpers */

/** A shared mechanic of another weapon: the registered one, else a stand-in (the same id, the least behaviour). */
const STAND_INS: Record<string, MechanicImpl<any>> = {
  // Lock stand-in: fills over beam.lockTime on one target, empties on a switch.
  'beam.lock': defineMechanic<{ v: number }>({
    id: 'beam.lock', order: -20, state: () => ({ v: 0 }),
    hooks: {
      tick(ctx) { if (ctx.target) ctx.state.v = Math.min(1, ctx.state.v + ctx.dt / ctx.stat('beam.lockTime')); ctx.meter('lock', ctx.state.v); },
      retarget(ctx) { ctx.state.v = 0; ctx.meter('lock', 0); },
    },
  }),
};
function withShared(...ids: string[]): MechanicImpl<any>[] {
  const out: MechanicImpl<any>[] = [...MECHANICS];
  for (const id of ids) out.push(ALL_MECHANICS.find((m) => m.id === id) ?? STAND_INS[id]);
  return out;
}

function fight(mechanics: readonly MechanicImpl<any>[] = MECHANICS, seed = 7): FightTest {
  return createTestFight({ seed, mechanics, waypoints: LANE, startGold: 1e6 });
}

/** Places a tower and builds it through the fight's model commands. Nodes as 'id' or 'id*ranks'. */
function tower(f: FightTest, weapon: WeaponId, level: number, o: { sec?: WeaponId; nodes?: string[]; at?: [number, number]; aim?: TargetMode } = {}): TowerView {
  const [c, r] = o.at ?? TOWER;
  const p = f.place(weapon, c, r);
  if (!p.ok) throw new Error(p.reason);
  const id = p.tower.id;
  f.setLevel(id, level);
  if (o.sec) { const s = f.pickSecondary(id, o.sec); if (!s.ok) throw new Error(`${o.sec}: ${s.reason}`); }
  for (const spec of o.nodes ?? []) {
    const [node, n] = spec.split('*');
    for (let k = 0; k < Number(n ?? 1); k++) {
      const b = f.buy(id, node);
      if (!b.ok) throw new Error(`${node}: ${b.reason}`);
    }
  }
  if (o.aim) f.setTargeting(id, o.aim);
  return p.tower;
}
/** A Missile Launcher at level 40 (every form and synergy open), optionally with a second weapon. */
const launcher = (f: FightTest, nodes: string[] = [], sec?: WeaponId, aim?: TargetMode) => tower(f, 'missile', 40, { sec, nodes, aim });

/** An enemy standing at lane x (y 7.5 + off), with lots of health and no armour unless given. */
function foe(f: FightTest, x: number, o: { hp?: number; armor?: number; off?: number; speed?: number; kind?: 'mite' | 'runner' } = {}) {
  return f.spawn(o.kind ?? 'mite', { d: x + 0.5, off: o.off ?? 0, hp: o.hp ?? 1e9, speed: o.speed ?? 0, armor: o.armor ?? 0 });
}

function collect(f: FightTest, ticks: number, until?: (evs: FightEvent[]) => boolean): FightEvent[] {
  const out: FightEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    f.step();
    for (const e of f.drainEvents()) out.push({ ...e });
    if (until && until(out)) break;
  }
  return out;
}

const hitsOf = (evs: FightEvent[], o: { enemy?: number; tower?: number; cause?: string; name?: string; crit?: boolean } = {}) =>
  evs.filter((e) => (e.type === 'hit' || e.type === 'crit') && (o.enemy === undefined || e.enemy === o.enemy)
    && (o.tower === undefined || e.tower === o.tower) && (o.cause === undefined || e.cause === o.cause)
    && (o.name === undefined || e.name === o.name) && (o.crit === undefined || (e.type === 'crit') === o.crit));

const near = (a: number, b: number, rel = 1e-6) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(b));
const allNodes = () => [...WEAPONS.missile.primary, ...WEAPONS.missile.secondary.nodes, ...Object.values(PAIRS).flatMap((p) => p!.nodes)];
/** A mod's value on a node's rank (default: its last), from the data; 0 if that rank has no such mod. */
function modAt(node: string, statId: string, rank?: number): number {
  const n = allNodes().find((x) => x.id === node);
  if (!n) throw new Error(`no node ${node}`);
  return n.ranks[(rank ?? n.ranks.length) - 1].mods?.find((m) => m.stat === statId)?.value ?? 0;
}
const modOf = (node: string, statId: string) => modAt(node, statId);
const dmg = (t: TowerView) => t.sheet.stats.damage;
const stat = (t: TowerView, id: string) => t.sheet.stats[id] ?? 0;
/** A hit's amount over the tower's damage, without the crit. */
const ratio = (t: TowerView, h: FightEvent) => h.amount / dmg(t) / (h.type === 'crit' ? stat(t, 'critMult') : 1);

/* ---------------------------------------------------------------- coverage */

describe('coverage', () => {
  test('every missile.* and missile+* mechanic is implemented and every one of its stats is read', () => {
    const dir = join(import.meta.dir, '../src/rpg/sim/mechanics/missile');
    const sources = readdirSync(dir).map((n) => readFileSync(join(dir, n), 'utf8'));
    const cov = coverage(MECHANICS, sources);
    const mine = cov.mechanics.filter((m) => m.id.startsWith('missile.') || m.id.startsWith('missile+'));
    expect(mine.filter((m) => !m.implemented).map((m) => m.id)).toEqual([]);
    const declared = [...WEAPONS.missile.mechanics, ...WEAPONS.missile.secondary.mechanics,
      ...Object.values(PAIRS).filter((p) => p!.primary === 'missile').flatMap((p) => p!.mechanics)];
    expect(mine.length).toBe(declared.length);
    expect(MECHANICS.length).toBe(declared.length);
    expect(cov.unknown).toEqual([]);
    expect(cov.unreadStats.filter((s) => s.startsWith('missile.') || s.startsWith('missile+'))).toEqual([]);
  });
});

/* ---------------------------------------------------------------- p:missile: root and lanes */

describe('p:missile: root and lanes', () => {
  test('Homing Missiles: missiles steer after a moving target and hit it', () => {
    const f = fight();
    const t = tower(f, 'missile', 1);
    const e = foe(f, 2.5, { kind: 'runner', speed: 2.4, hp: 1e9 });
    let flying = false;
    const evs = collect(f, 60, () => { if (f.projectiles.some((p) => p.kind === 'missile')) flying = true; return false; });
    expect(flying).toBe(true);
    expect(hitsOf(evs, { enemy: e.id, cause: 'attack', tower: t.id }).length).toBeGreaterThan(0);
  });

  test('Warhead: every other enemy within missile.blast takes missile.splash of the hit; the target is not hit twice', () => {
    const f = fight();
    const t = tower(f, 'missile', 1);
    const a = foe(f, 5.5), b = foe(f, 5.2), c = foe(f, 3.0);
    const evs = collect(f, 120, (x) => x.some((e) => e.type === 'explosion'));
    const ex = evs.find((e) => e.type === 'explosion')!;
    expect(ex.name).toBe('missile.warhead');
    expect(ex.r).toBeCloseTo(units(stat(t, 'missile.blast')), 9);
    expect(near(ex.amount, dmg(t) * stat(t, 'missile.splash') / 100)).toBe(true);
    collect(f, 1).forEach((e) => evs.push(e));
    const blastOnB = hitsOf(evs, { enemy: b.id, cause: 'explosion' });
    expect(blastOnB.length).toBe(1);
    expect(near(blastOnB[0].amount, dmg(t) * stat(t, 'missile.splash') / 100)).toBe(true);
    expect(hitsOf(evs, { enemy: a.id, cause: 'explosion' }).length).toBe(0);
    expect(hitsOf(evs, { enemy: c.id }).length).toBe(0);
  });

  test('Speed, Power, Reach: fire rate and damage (Speed half each), damage and range by the step', () => {
    const f = fight();
    const plain = tower(f, 'missile', 40, { at: [1, 1] });
    const t = tower(f, 'missile', 40, { nodes: ['p:missile/speed*10', 'p:missile/power*5', 'p:missile/reach*4'] });
    expect(stat(t, 'rate') / stat(plain, 'rate')).toBeCloseTo(1 + modOf('p:missile/speed', 'rate') / 100, 9);
    expect(modOf('p:missile/speed', 'damage')).toBe(modOf('p:missile/speed', 'rate'));
    // damage % adds to the level's own damage bonus: the difference is the lanes' share of the base damage
    expect((dmg(t) - dmg(plain)) / WEAPONS.missile.base.damage).toBeCloseTo((modAt('p:missile/power', 'damage', 5) + modOf('p:missile/speed', 'damage')) / 100, 9);
    expect(stat(t, 'range') / stat(plain, 'range')).toBeCloseTo(1 + modAt('p:missile/reach', 'range', 4) / 100, 9);
  });

  test('Spread: pod missiles at other enemies; every step raises their damage, steps add pods', () => {
    for (const rank of [1, 4, 10]) {
      const f = fight();
      const t = launcher(f, [`p:missile/spread*${rank}`]);
      expect(stat(t, 'missile.pods')).toBe(modAt('p:missile/spread', 'missile.pods', rank));
      const base = WEAPONS.missile.stats.find((s) => s.id === 'missile.podDamage')!.base!;
      expect(stat(t, 'missile.podDamage')).toBe(base + modAt('p:missile/spread', 'missile.podDamage', rank));
      const a = foe(f, 5.5), others = [foe(f, 3.0), foe(f, 4.2), foe(f, 2.4)];
      const evs = collect(f, 50);
      const pods = stat(t, 'missile.pods');
      const struck = others.filter((e) => hitsOf(evs, { enemy: e.id, cause: 'projectile' }).length > 0);
      expect(struck.length).toBe(Math.min(pods, others.length));
      for (const e of struck) for (const h of hitsOf(evs, { enemy: e.id, cause: 'projectile' })) expect(near(ratio(t, h), stat(t, 'missile.podDamage') / 100)).toBe(true);
      expect(hitsOf(evs, { enemy: a.id, cause: 'projectile' }).length).toBe(0);   // pods go to OTHER enemies
    }
    expect(modAt('p:missile/spread', 'missile.podDamage', 2)).toBeGreaterThan(modAt('p:missile/spread', 'missile.podDamage', 1));
  });
});

/* ---------------------------------------------------------------- p:missile: forms and upgrades */

describe('p:missile: forms and upgrades', () => {
  test('Swarm Launcher alone: small missiles spread over up to 6 enemies; no Barrage without the upgrade', () => {
    const f = fight();
    const t = tower(f, 'missile', 12, { nodes: [SWARM] });
    expect(t.sheet.has['missile.swarm']).toBe(true);
    expect(stat(t, 'missile.barrageMissiles')).toBe(0);
    const n = stat(t, 'missile.spreadTargets');
    expect(n).toBe(3 + modOf(SWARM, 'missile.spreadTargets'));
    const list = Array.from({ length: n + 1 }, (_, k) => foe(f, 1.8 + k * (5.4 / n)));
    const evs = collect(f, 60 * 3);
    expect(evs.filter((e) => e.type === 'fire').every((e) => e.name === 'missile.swarm')).toBe(true);
    // every missile of a salvo (the attack and its repeats) goes to the next enemy
    expect(stat(t, 'missile.salvo')).toBe(WEAPONS.missile.stats.find((s) => s.id === 'missile.salvo')!.base! + modOf(SWARM, 'missile.salvo'));
    const struck = new Set([...hitsOf(evs, { cause: 'attack' }), ...hitsOf(evs, { cause: 'repeat' })].map((e) => e.enemy));
    expect(struck.size).toBe(n);
    expect(struck.has(list[0].id)).toBe(false);
    // one enemy alone gets them all
    const g = fight();
    tower(g, 'missile', 12, { nodes: [SWARM] });
    const solo = foe(g, 4.5);
    const all2 = collect(g, 60 * 2);
    const evs2 = [...hitsOf(all2, { cause: 'attack' }), ...hitsOf(all2, { cause: 'repeat' })];
    expect(evs2.length).toBeGreaterThan(3);
    expect(evs2.every((e) => e.enemy === solo.id)).toBe(true);
  });

  test('Barrage: salvos carry missile.barrageMissiles more missiles while missile.spreadTargets enemies are in range, not more salvos', () => {
    const launches = (count: number) => {
      const f = fight();
      const t = launcher(f, [SWARM, 'p:missile/barrage*3']);
      for (let k = 0; k < count; k++) foe(f, 6.5 - k * 0.8);
      const evs = collect(f, 60 * 20).filter((e) => e.type === 'fire' && e.tower === t.id);
      return { t, salvos: evs.filter((e) => e.cause === 'attack').length, missiles: evs.filter((e) => e.cause === 'attack' || e.cause === 'repeat').length };
    };
    const few = launches(1);
    expect(stat(few.t, 'missile.barrageMissiles')).toBe(modOf('p:missile/barrage', 'missile.barrageMissiles'));
    const many = launches(stat(few.t, 'missile.spreadTargets'));
    expect(many.salvos).toBe(few.salvos);
    expect(few.missiles).toBe(few.salvos * stat(few.t, 'missile.salvo'));
    expect(many.missiles / few.missiles).toBeCloseTo(1 + stat(few.t, 'missile.barrageMissiles') / 100, 1);
  });

  test('Ripple Fire: every missile.rippleEvery-th launch fires missile.rippleCount extra missiles at missile.rippleDamage', () => {
    const f = fight();
    const t = launcher(f, [SWARM, 'p:missile/ripple-fire*2']);
    const base = WEAPONS.missile.stats.find((s) => s.id === 'missile.rippleEvery')!.base!;
    expect(stat(t, 'missile.rippleEvery')).toBe(base + modAt('p:missile/ripple-fire', 'missile.rippleEvery', 2));
    foe(f, 4.5);
    const evs = collect(f, 60 * 6);
    const every = stat(t, 'missile.rippleEvery'), count = stat(t, 'missile.rippleCount');
    // a launch is every missile of a salvo (the attack and its repeats)
    const launches = evs.filter((e) => e.type === 'fire' && (e.cause === 'attack' || e.cause === 'repeat')).length;
    const ripples = hitsOf(evs, { cause: 'projectile' });
    expect(ripples.length).toBeLessThanOrEqual(count * Math.floor(launches / every));
    expect(ripples.length).toBeGreaterThanOrEqual(count * (Math.floor(launches / every) - 2));   // the last may be in the air
    for (const h of ripples) expect(near(ratio(t, h), stat(t, 'missile.rippleDamage') / 100)).toBe(true);
  });

  test('Deep Magazines: damage at ranks 1 and 2, one missile more a salvo at rank 3; never fire rate', () => {
    const f = fight();
    const a = tower(f, 'missile', 40, { nodes: [SWARM], at: [1, 1] });
    const b = tower(f, 'missile', 40, { nodes: [SWARM, 'p:missile/deep-magazines*2'], at: [7, 1] });
    const c = launcher(f, [SWARM, 'p:missile/deep-magazines*3']);
    expect(stat(b, 'rate')).toBe(stat(a, 'rate'));
    expect((dmg(b) - dmg(a)) / (WEAPONS.missile.base.damage * modOf(SWARM, 'damage'))).toBeCloseTo(modAt('p:missile/deep-magazines', 'damage', 2) / 100, 9);
    expect(stat(c, 'rate')).toBe(stat(a, 'rate'));
    expect(stat(c, 'missile.salvo')).toBe(stat(a, 'missile.salvo') + modAt('p:missile/deep-magazines', 'missile.salvo', 3));
  });

  test('Cruise Missile alone: always at the enemy with the most health in range', () => {
    const f = fight();
    const t = tower(f, 'missile', 12, { nodes: [CRUISE] });
    expect(t.sheet.has['missile.cruise']).toBe(true);
    const a = foe(f, 5.5, { hp: 1e6 }), b = foe(f, 3.0, { hp: 5e6 });
    const evs = collect(f, 60 * 3);
    expect(hitsOf(evs, { enemy: b.id, cause: 'attack' }).length).toBeGreaterThan(0);
    expect(hitsOf(evs, { enemy: a.id, cause: 'attack' }).length).toBe(0);
    expect(evs.filter((e) => e.type === 'fire').every((e) => e.name === 'missile.cruise')).toBe(true);
  });

  test('Long Flight: + missile.flightBonus x (distance / range) on the hit', () => {
    const f = fight();
    const t = launcher(f, [CRUISE, 'p:missile/long-flight*3']);
    expect(stat(t, 'missile.flightBonus')).toBe(modOf('p:missile/long-flight', 'missile.flightBonus'));
    const e = foe(f, 4.5);
    const h = hitsOf(collect(f, 60 * 6), { enemy: e.id, cause: 'attack', crit: false })[0];
    const d = Math.hypot(h.x - t.x, h.y - t.y);
    expect(near(h.amount, dmg(t) * (1 + stat(t, 'missile.flightBonus') / 100 * d / units(stat(t, 'range'))))).toBe(true);
  });

  test('Penetrator Tip: missiles and blasts ignore missile.armorPierce of armour; +missile.armorBonus on armoured enemies', () => {
    const f = fight();
    const t = launcher(f, [CRUISE, 'p:missile/penetrator*2']);
    const e = foe(f, 4.5, { armor: 60, hp: 2e9 }), o = foe(f, 4.3, { armor: 40 }), soft = foe(f, 4.4);
    const evs = collect(f, 60 * 6);
    const h = hitsOf(evs, { enemy: e.id, cause: 'attack', crit: false })[0];
    const keep = 1 - stat(t, 'missile.armorPierce') / 100;
    expect(stat(t, 'missile.armorBonus')).toBe(modAt('p:missile/penetrator', 'missile.armorBonus', 2));
    expect(near(h.amount, dmg(t) * (1 + stat(t, 'missile.armorBonus') / 100) - 60 * keep)).toBe(true);
    // the blast on an armoured neighbour: its share of the hit, armour ignored the same; no bonus on the blast
    const ex = evs.find((x) => x.type === 'explosion')!;
    expect(near(hitsOf(evs, { enemy: o.id, cause: 'explosion' })[0].amount, ex.amount - 40 * keep)).toBe(true);
    expect(near(hitsOf(evs, { enemy: soft.id, cause: 'explosion' })[0].amount, ex.amount)).toBe(true);
  });

  test('Shock Blast: everyone in the blast is slowed by missile.slow for missile.slowTime', () => {
    const f = fight();
    const t = launcher(f, [CRUISE, 'p:missile/shock-blast']);
    expect(stat(t, 'missile.slow')).toBe(modAt('p:missile/shock-blast', 'missile.slow', 1));
    const a = foe(f, 5.5, { hp: 2e9 }), b = foe(f, 5.2), c = foe(f, 3.0);
    const slows = collect(f, 60 * 2).filter((e) => e.type === 'slow');
    expect(slows.some((s) => s.enemy === a.id)).toBe(true);
    expect(slows.some((s) => s.enemy === b.id)).toBe(true);
    expect(slows.some((s) => s.enemy === c.id)).toBe(false);
    for (const s of slows) expect(s.amount).toBeCloseTo(modAt('p:missile/shock-blast', 'missile.slow', 1) / 100, 9);
  });

  test('Seeker Battery alone: no blast, hits mark; a missile that kills flies on to the next enemy with full damage', () => {
    const f = fight();
    const t = tower(f, 'missile', 12, { nodes: [SEEKER], aim: 'last' });
    expect(t.sheet.has['missile.warhead']).toBeFalsy();
    expect(t.sheet.has['missile.mark']).toBe(true);
    expect(stat(t, 'missile.hunts')).toBe(modOf(SEEKER, 'missile.hunts'));
    const a = foe(f, 4.5, { hp: 1 }), b = foe(f, 5.5);
    collect(f, 30, () => f.projectiles.length >= 1);
    const first = f.projectiles[0].id;
    const evs = collect(f, 120, () => !a.alive);
    f.step();
    const p = f.projectiles.find((q) => q.id === first);
    expect(p).toBeDefined();
    expect(p!.tx).toBeCloseTo(b.x, 6);
    evs.push(...collect(f, 60));
    const onB = hitsOf(evs, { enemy: b.id, cause: 'attack' })[0];
    expect(near(ratio(t, onB), 1)).toBe(true);
    expect(evs.some((e) => e.type === 'explosion')).toBe(false);
  });

  test('Target Marking: every hit marks for missile.markTime; marked enemies take +missile.markDamage from this tower', () => {
    const f = fight();
    const t = launcher(f, [SEEKER, 'p:missile/target-marking*2']);
    expect(stat(t, 'missile.markDamage')).toBe(modOf(SEEKER, 'missile.markDamage') + modAt('p:missile/target-marking', 'missile.markDamage', 2));
    const e = foe(f, 4.5);
    const evs = collect(f, 120);
    const marks = evs.filter((x) => x.type === 'mark' && x.name === 'missile.mark');
    expect(marks.length).toBeGreaterThan(0);
    expect(marks[0].amount).toBeCloseTo(stat(t, 'missile.markDamage') / 100, 9);
    // every missile of the salvo hits, the first one unmarked, the ones after it marked
    const hs = [...hitsOf(evs, { enemy: e.id, cause: 'attack' }), ...hitsOf(evs, { enemy: e.id, cause: 'repeat' })].sort((x, y) => x.time - y.time);
    expect(hs.length).toBeGreaterThan(1);
    expect(near(ratio(t, hs[0]), 1)).toBe(true);                          // the first hit is not marked yet
    expect(near(ratio(t, hs[hs.length - 1]), 1 + stat(t, 'missile.markDamage') / 100)).toBe(true);
  });

  test('Terminal Guidance: +missile.markCrit crit chance on marked enemies', () => {
    const f = fight();
    const t = launcher(f, [SEEKER, 'p:missile/terminal-guidance*3']);
    expect(stat(t, 'missile.markCrit')).toBe(modOf('p:missile/terminal-guidance', 'missile.markCrit'));
    const e = foe(f, 4.5);
    const all = collect(f, 60 * 80);
    const hs = [...hitsOf(all, { enemy: e.id, cause: 'attack' }), ...hitsOf(all, { enemy: e.id, cause: 'repeat' })].sort((x, y) => x.time - y.time).slice(1);
    expect(hs.length).toBeGreaterThan(100);
    const rate = hs.filter((h) => h.type === 'crit').length / hs.length;
    expect(Math.abs(rate - (stat(t, 'crit') + stat(t, 'missile.markCrit')) / 100)).toBeLessThan(0.08);
  });

  test('Long Pursuit: more fly-ons after a kill, and range', () => {
    const f = fight();
    const a = tower(f, 'missile', 40, { nodes: [SEEKER], at: [1, 1] });
    const b = launcher(f, [SEEKER, 'p:missile/long-pursuit*2']);
    expect(stat(b, 'missile.hunts')).toBe(stat(a, 'missile.hunts') + modAt('p:missile/long-pursuit', 'missile.hunts', 2));
    expect(stat(b, 'range') / stat(a, 'range')).toBeCloseTo((1 + modAt('p:missile/long-pursuit', 'range', 2) / 100), 9);
  });
});

/* ---------------------------------------------------------------- s:missile (Homing) on other primaries */

/** The tower's target A dies to a railgun placed at `tick` while the tower's attack is on its way; B stands 1 tile
 *  further along the lane, outside the tower's range but within missile.seekReach of A. */
function killMidFlight(weapon: 'gunner' | 'cannon', ax: number, tick: number) {
  const f = fight();
  const t = tower(f, weapon, 8, { sec: 'missile' });
  const a = foe(f, ax, { hp: 1 }), b = foe(f, ax + 1);
  expect(Math.hypot(b.x - t.x, b.y - t.y)).toBeGreaterThan(units(stat(t, 'range')) + 0.2);
  const evs = collect(f, tick);
  tower(f, 'railgun', 1, { at: [6, 5], aim: 'last' });
  evs.push(...collect(f, 90));
  expect(a.alive).toBe(false);
  expect(hitsOf(evs, { enemy: a.id, tower: t.id }).length).toBe(0);      // it died before the attack landed
  return { t, onB: hitsOf(evs, { enemy: b.id, tower: t.id }) };
}

describe('s:missile: Homing on other primaries', () => {
  test('the gateway only', () => {
    expect(WEAPONS.missile.secondary.nodes.map((n) => n.id)).toEqual(['s:missile/gateway']);
    expect(WEAPONS.missile.secondary.adds).toBe('Homing');
  });

  test('Pursuit on the Gunner: a bullet whose target died turns to a new enemy', () => {
    const r = killMidFlight('gunner', 6.6, 4);
    expect(r.onB.length).toBeGreaterThan(0);
    expect(near(ratio(r.t, r.onB[0]), 1)).toBe(true);
  });

  test('Pursuit on the Cannon: a shell whose target died is turned from where it lands', () => {
    // the Cannon reaches 4 tiles (the guns of 12 December): A at the edge of its reach, B a tile past it
    expect(killMidFlight('cannon', 8.0, 20).onB.length).toBeGreaterThan(0);
  });

  test('Pursuit on instant attacks (Arc, Beam): a kill passes missile.overkillPass of the damage beyond it to a new enemy', () => {
    for (const weapon of ['arc', 'beam'] as const) {
      const f = fight();
      const t = tower(f, weapon, 8, { sec: 'missile' });
      const a = foe(f, 6.2, { hp: 10 }), b = foe(f, 5.2);
      const evs = collect(f, 30, () => !a.alive);
      evs.push(...collect(f, 2));
      const k = hitsOf(evs, { enemy: a.id, tower: t.id }).find((h) => h.cause === 'attack')!;
      // the killing hit before the kill took its health: one attack (a beam: one tick, a tenth of a second's damage)
      const raw = (weapon === 'beam' ? dmg(t) / stat(t, 'rate') : dmg(t)) * (k.type === 'crit' ? stat(t, 'critMult') : 1);
      const pass = hitsOf(evs, { enemy: b.id, tower: t.id, cause: 'effect', name: 'missile.redirect' });
      expect(pass.length).toBe(1);
      expect(near(pass[0].amount, (raw - 10) * stat(t, 'missile.overkillPass') / 100, 1e-3)).toBe(true);
    }
  });
});

/* ---------------------------------------------------------------- pairings */

describe('missile+gunner: Rapid Missiles', () => {
  const X = 'x:missile+gunner';

  test('gateway and lane: twice the missiles a salvo at half damage, the same pause; the missiles grow with the wind-up', () => {
    const f = fight();
    const plain = tower(f, 'missile', 8, { at: [1, 1] });
    const g = tower(f, 'missile', 8, { sec: 'gunner', at: [7, 1] });
    expect(g.sheet.has['missile+gunner.rapid']).toBe(true);
    expect(g.sheet.has['gunner.windUp']).toBeFalsy();                       // the Gunner's own wind-up raises fire rate
    const base = (id: string) => WEAPONS.gunner.secondary.stats.find((s) => s.id === id)!.base!;
    const gw = PAIRS['missile+gunner']!.gateway.mods!;
    expect(stat(g, 'gunner.windUp')).toBe(base('gunner.windUp') + gw.find((m) => m.stat === 'gunner.windUp')!.value);
    expect(stat(g, 'gunner.windHold')).toBeCloseTo(base('gunner.windHold') + gw.find((m) => m.stat === 'gunner.windHold')!.value, 9);
    expect(stat(g, 'rate')).toBe(stat(plain, 'rate'));
    expect(stat(g, 'missile.salvo')).toBe(stat(plain, 'missile.salvo') * gw.find((m) => m.stat === 'missile.salvo')!.value);
    expect(dmg(g) / dmg(plain)).toBeCloseTo(gw.find((m) => m.stat === 'damage')!.value, 9);
    expect(g.sheet.stats.dps).toBeCloseTo(plain.sheet.stats.dps, 6);          // the same worth before the wind-up
    const t = launcher(f, [`${X}/lane*5`], 'gunner');
    expect(stat(t, 'gunner.windUp')).toBe(stat(g, 'gunner.windUp') + modOf(`${X}/lane`, 'gunner.windUp'));
    // in the fight: salvos of missile.salvo at the band's rhythm, missiles growing to +gunner.windUp
    const e = foe(f, 4.5);
    const evs = collect(f, 60 * 12);
    const mine = evs.filter((x) => x.type === 'fire' && x.tower === t.id);
    const salvos = mine.filter((x) => x.cause === 'attack');
    expect(mine.filter((x) => x.cause === 'repeat').length).toBeGreaterThanOrEqual((salvos.length - 1) * (stat(t, 'missile.salvo') - 1));
    const early = salvos.filter((x) => x.time < 6).length, late = salvos.filter((x) => x.time >= 6).length;
    expect(Math.abs(late - early)).toBeLessThanOrEqual(1);                   // the pause does not shrink
    const hs = hitsOf(evs, { enemy: e.id, tower: t.id, crit: false }).filter((h) => h.cause === 'attack' || h.cause === 'repeat');
    expect(near(ratio(t, hs[0]), 1, 0.05)).toBe(true);
    expect(near(ratio(t, hs[hs.length - 1]), 1 + stat(t, 'gunner.windUp') / 100, 1e-6)).toBe(true);
  });

  test('Missile Hail and its bar: bigger salvos of lighter missiles at the same worth as before; the bar shortens the wind-up', () => {
    const f = fight();
    const g = tower(f, 'missile', 40, { sec: 'gunner', at: [1, 1] });
    const t = launcher(f, [`${X}/missile-hail`, `${X}/belt-feed*5`], 'gunner');
    expect(stat(t, 'rate')).toBe(stat(g, 'rate'));
    expect(stat(t, 'missile.salvo') / stat(g, 'missile.salvo')).toBeCloseTo(1 + modOf(`${X}/missile-hail`, 'missile.salvo') / 100, 9);
    // the bar's five steps also raise the tower's damage (data/pairstep.ts)
    expect(dmg(t) / dmg(g)).toBeCloseTo(modOf(`${X}/missile-hail`, 'damage') * modOf(`${X}/belt-feed`, 'damage'), 9);
    // fire rate x1.8 with missiles x0.65 before the guns of 12 December: missiles x salvo carry the same worth
    expect((1 + modOf(`${X}/missile-hail`, 'missile.salvo') / 100) * modOf(`${X}/missile-hail`, 'damage')).toBeCloseTo(1.8 * 0.65, 9);
    expect(stat(t, 'gunner.windUp')).toBe(stat(g, 'gunner.windUp') + modOf(`${X}/missile-hail`, 'gunner.windUp'));
    expect(stat(t, 'gunner.windTime') / stat(g, 'gunner.windTime')).toBeCloseTo(1 + modOf(`${X}/belt-feed`, 'gunner.windTime') / 100, 9);
  });

  const surge = (bar: number) => {
    const f = fight();
    const t = launcher(f, [`${X}/reload-surge`, ...(bar ? [`${X}/loaded-racks*${bar}`] : [])], 'gunner');
    expect(t.sheet.has['missile+gunner.surge']).toBe(true);
    const max = stat(t, 'missile+gunner.surge');
    for (let k = 0; k < max + 3; k++) foe(f, 6.0 + 0.03 * k, { hp: 1, off: (k % 3 - 1) * 0.1 });   // one blast kills them all
    foe(f, 3.0);
    const evs: FightEvent[] = [];
    let kills = 0, firstAfter = -1;
    for (let i = 0; i < 600 && firstAfter < 0; i++) {
      f.step();
      for (const e of f.drainEvents()) {
        evs.push({ ...e });
        if (e.type === 'kill' && e.tower === t.id) kills++;
        if (e.type === 'fire' && e.cause === 'attack' && kills > 0) firstAfter = e.time;
      }
    }
    expect(firstAfter).toBeGreaterThan(0);
    expect(kills).toBeGreaterThan(max);
    // the loaded missiles (look 'missile+gunner.surge'; the salvo's own repeats leave after the attack, a gap apart)
    const loaded = evs.filter((e) => e.type === 'fire' && e.cause === 'repeat' && e.name === 'missile+gunner.surge');
    expect(loaded.filter((e) => Math.abs(e.time - firstAfter) < 1e-9).length).toBe(max);
    expect(loaded.filter((e) => e.time < firstAfter).length).toBe(0);
    return max;
  };
  test('Reload Surge: every kill loads a missile, up to missile+gunner.surge; the next launch fires them with it', () => { surge(0); });
  test('Loaded Racks: more missiles loaded', () => {
    expect(surge(5)).toBe(surge(0) + modOf(`${X}/loaded-racks`, 'missile+gunner.surge'));
  });
});

describe('missile+cannon: Explosive Missiles', () => {
  const X = 'x:missile+cannon';
  const second = (lane: number) => {
    const f = fight(withShared('cannon.explosion', 'cannon.concussion'));
    const t = launcher(f, lane ? [`${X}/lane*${lane}`] : [], 'cannon');
    const a = foe(f, 5.5), b = foe(f, 5.0);
    const evs = collect(f, 60 * 3);
    const first = evs.find((e) => e.type === 'explosion' && e.name === 'missile.warhead')!;
    const ex = evs.find((e) => e.type === 'explosion' && e.name === 'missile+cannon.double')!;
    expect(ex.time - first.time).toBeCloseTo(stat(t, 'missile+cannon.delay'), 1);
    expect(ex.r).toBeCloseTo(units(stat(t, 'cannon.radius')), 9);
    expect(near(ex.amount, dmg(t) * stat(t, 'cannon.payload') / 100)).toBe(true);
    expect(hitsOf(evs, { enemy: a.id, cause: 'explosion', name: 'missile+cannon.double' }).length).toBeGreaterThan(0);  // the target too
    // the stun is the Cannon mastery's Concussion answering the explosion (its owner's mechanic, run here)
    const stuns = evs.filter((e) => e.type === 'stun' && Math.abs(e.time - ex.time) < 1e-9);
    expect(stuns.some((s) => s.enemy === a.id) || stuns.some((s) => s.enemy === b.id)).toBe(true);
    return t;
  };

  test('gateway: a second explosion missile+cannon.delay later, cannon.payload of the hit within cannon.radius, a stun', () => {
    const t = second(0);
    expect(stat(t, 'cannon.concussion')).toBeCloseTo(PAIRS['missile+cannon']!.gateway.mods![0].value, 9);
  });

  test('lane: the second explosion takes more of the hit', () => {
    expect(stat(second(5), 'cannon.payload')).toBe(stat(second(0), 'cannon.payload') + modOf(`${X}/lane`, 'cannon.payload'));
  });

  test('Overhead Detonation and Wide Blast: everyone in a wider blast takes the same damage as the target', () => {
    for (const bar of [0, 5]) {
      const f = fight();
      const t = launcher(f, [`${X}/overhead-detonation`, ...(bar ? [`${X}/wide-blast*${bar}`] : [])], 'cannon');
      const blastBase = WEAPONS.missile.base['missile.blast'];
      expect(stat(t, 'missile.blast')).toBeCloseTo(blastBase * (1 + (modOf(`${X}/overhead-detonation`, 'missile.blast') + (bar ? modOf(`${X}/wide-blast`, 'missile.blast') : 0)) / 100), 9);
      foe(f, 5.5); const b = foe(f, 5.0);
      const evs = collect(f, 60);
      const ex = evs.find((e) => e.type === 'explosion' && e.name === 'missile.warhead')!;
      expect(near(ex.amount, dmg(t))).toBe(true);
      expect(ex.r).toBeCloseTo(units(stat(t, 'missile.blast')), 9);
      expect(hitsOf(evs, { enemy: b.id, cause: 'explosion', name: 'missile.warhead' }).length).toBeGreaterThan(0);
    }
  });

  test('Shockwave Warhead and Heavy Shockwave: the second explosion pushes enemies back missile+cannon.push', () => {
    for (const bar of [0, 5]) {
      const f = fight();
      const t = launcher(f, [`${X}/shockwave-warhead`, ...(bar ? [`${X}/heavy-shockwave*${bar}`] : [])], 'cannon');
      expect(stat(t, 'missile+cannon.push')).toBeCloseTo(modOf(`${X}/shockwave-warhead`, 'missile+cannon.push') + (bar ? modOf(`${X}/heavy-shockwave`, 'missile+cannon.push') : 0), 9);
      const a = foe(f, 5.5);
      const push = collect(f, 60 * 2).find((e) => e.type === 'push' && e.enemy === a.id)!;
      expect(push.amount).toBeCloseTo(units(stat(t, 'missile+cannon.push')), 9);
    }
  });
});

describe('missile+railgun: Piercing Missiles', () => {
  const X = 'x:missile+railgun';

  test('gateway and lane: pierces its target at full damage, pursues the next and explodes there, losing railgun.passLoss', () => {
    for (const lane of [0, 5]) {
      const f = fight();
      const t = launcher(f, lane ? [`${X}/lane*${lane}`] : [], 'railgun');
      const passLoss = WEAPONS.railgun.secondary.stats.find((s) => s.id === 'railgun.passLoss')!.base!;
      expect(stat(t, 'railgun.passLoss')).toBe(passLoss + (lane ? modOf(`${X}/lane`, 'railgun.passLoss') : 0));
      const a = foe(f, 6.5), b = foe(f, 5.0);
      const evs = collect(f, 60 * 2);
      const hA = hitsOf(evs, { enemy: a.id, cause: 'attack' })[0];
      const hB = hitsOf(evs, { enemy: b.id, cause: 'attack' })[0];
      expect(hA.time).toBeLessThan(hB.time);
      expect(near(ratio(t, hA), 1)).toBe(true);
      expect(near(ratio(t, hB), 1 - stat(t, 'railgun.passLoss') / 100)).toBe(true);
      expect(evs.find((e) => e.type === 'explosion')!.x).toBeCloseTo(b.x, 6);     // the blast comes at the last enemy
    }
  });

  test('Endless Pursuit and Hardened Nose: one missile pierces railgun.passes enemies in turn', () => {
    for (const bar of [0, 5]) {
      const f = fight();
      const t = launcher(f, [`${X}/endless-pursuit`, ...(bar ? [`${X}/hardened-nose*${bar}`] : [])], 'railgun');
      const passes = stat(t, 'railgun.passes'), keep = 1 - stat(t, 'railgun.passLoss') / 100;
      expect(passes).toBe(1 + modOf(`${X}/endless-pursuit`, 'railgun.passes'));
      expect(stat(t, 'railgun.passLoss')).toBe(30 + modOf(`${X}/endless-pursuit`, 'railgun.passLoss') + (bar ? modOf(`${X}/hardened-nose`, 'railgun.passLoss') : 0));
      for (let k = 0; k < 10; k++) foe(f, 2.0 + 0.7 * k);
      const ratios = hitsOf(collect(f, 60 * 4), { cause: 'attack' }).map((h) => ratio(t, h));
      for (let k = 1; k <= passes; k++) expect(ratios.some((r) => near(r, Math.pow(keep, k), 1e-6))).toBe(true);
    }
  });

  test('Rail Launch: pierces every enemy on the line to its target losing railgun.passLoss, no pursuit past it', () => {
    const f = fight();
    const t = launcher(f, [`${X}/rail-launch`], 'railgun');
    expect(t.sheet.has['missile+railgun.pursuit']).toBeFalsy();                // replaced
    expect(stat(t, 'railgun.passLoss')).toBeGreaterThan(0);
    const target = foe(f, 4.6), mid = foe(f, 4.5, { off: -1 }), side = foe(f, 3.0);
    const evs = collect(f, 60 * 2);
    const hm = hitsOf(evs, { enemy: mid.id, cause: 'attack' });
    const ht = hitsOf(evs, { enemy: target.id, cause: 'attack' });
    expect(hm.length).toBeGreaterThan(0);
    expect(ht.length).toBeGreaterThan(0);
    expect(near(ratio(t, hm[0]), 1)).toBe(true);
    expect(near(ratio(t, ht[0]), 1 - stat(t, 'railgun.passLoss') / 100)).toBe(true);    // one enemy pierced on the way
    expect(evs.find((e) => e.type === 'explosion')!.x).toBeCloseTo(target.x, 6);
    expect(hitsOf(evs, { enemy: side.id, cause: 'attack' }).length).toBe(0);
  });

  test('Long Rails: range by the step', () => {
    const f = fight();
    const a = tower(f, 'missile', 40, { sec: 'railgun', nodes: [`${X}/rail-launch`], at: [1, 1] });
    const b = launcher(f, [`${X}/rail-launch`, `${X}/long-rails*5`], 'railgun');
    expect(stat(b, 'range') / stat(a, 'range')).toBeCloseTo(1 + modOf(`${X}/long-rails`, 'range') / 100, 9);
  });
});

/** The spark's own hit on enemy e (cause chain, the zap: the first chain hit on it). */
function D(evs: FightEvent[], e: number, name: string): FightEvent[] { return hitsOf(evs, { enemy: e, cause: 'chain', name }); }

describe('missile+arc: Charged Missiles', () => {
  const X = 'x:missile+arc';

  test('gateway and lane: every missile+arc.sparkEvery in flight a spark at the nearest enemy, then arc.jumps jumps of arc.jumpShare', () => {
    for (const lane of [0, 5]) {
      const f = fight();
      const t = launcher(f, lane ? [`${X}/lane*${lane}`] : [], 'arc');
      expect(stat(t, 'missile+arc.sparkDamage')).toBe(20 + (lane ? modOf(`${X}/lane`, 'missile+arc.sparkDamage') : 0));
      foe(f, 7.3); const s = foe(f, 6.0); foe(f, 6.8);
      const evs = collect(f, 50);
      const fire = evs.find((e) => e.type === 'fire')!;
      const spark = D(evs, s.id, 'missile+arc.storm')[0];
      expect(spark).toBeDefined();
      expect(spark.time - fire.time).toBeCloseTo(stat(t, 'missile+arc.sparkEvery'), 1);
      const sd = dmg(t) * stat(t, 'missile+arc.sparkDamage') / 100;
      expect(near(spark.amount, sd)).toBe(true);
      const jumps = hitsOf(evs, { cause: 'chain' }).filter((h) => h.time === spark.time && h.enemy !== s.id);
      expect(jumps.length).toBe(Math.min(2, stat(t, 'arc.jumps')));
      for (const j of jumps) expect(near(j.amount, sd * stat(t, 'arc.jumpShare') / 100)).toBe(true);
    }
  });

  test('Thunderhead and Quick Sparks: sparks come more often and jump more times', () => {
    for (const bar of [0, 5]) {
      const f = fight();
      const t = launcher(f, [`${X}/thunderhead`, ...(bar ? [`${X}/static-charge*${bar}`] : [])], 'arc');
      const g = tower(fight(), 'missile', 40, { sec: 'arc' });
      const every = stat(g, 'missile+arc.sparkEvery') * (1 + (bar ? modOf(`${X}/static-charge`, 'missile+arc.sparkEvery') : 0) / 100) * modOf(`${X}/thunderhead`, 'missile+arc.sparkEvery');
      expect(stat(t, 'missile+arc.sparkEvery')).toBeCloseTo(every, 9);
      expect(stat(t, 'arc.jumps')).toBe(stat(g, 'arc.jumps') + modOf(`${X}/thunderhead`, 'arc.jumps'));
      for (const x of [6.1, 5.7, 5.3, 4.9, 4.5, 4.1, 3.7]) foe(f, x);
      const evs = collect(f, 30);
      const fire = evs.find((e) => e.type === 'fire')!;
      const sd = dmg(t) * stat(t, 'missile+arc.sparkDamage') / 100;
      const chain = hitsOf(evs, { cause: 'chain', name: 'missile+arc.storm' });
      const spark = chain.find((h) => near(h.amount, sd))!;
      expect(spark.time - fire.time).toBeCloseTo(stat(t, 'missile+arc.sparkEvery'), 1);
      const jumps = chain.filter((h) => h.time === spark.time && h !== spark);
      expect(jumps.length).toBe(stat(t, 'arc.jumps'));
      for (const j of jumps) expect(near(j.amount, sd * stat(t, 'arc.jumpShare') / 100)).toBe(true);
    }
  });

  test('Relay Warhead and Relay Power: no sparks, the blast stays; the impact jumps to missile+arc.relayJumps enemies for missile+arc.relayDamage', () => {
    for (const bar of [0, 5]) {
      const f = fight();
      const t = launcher(f, [`${X}/relay-warhead`, ...(bar ? [`${X}/relay-power*${bar}`] : [])], 'arc');
      expect(stat(t, 'missile+arc.relayDamage')).toBe(70 + (bar ? modOf(`${X}/relay-power`, 'missile+arc.relayDamage') : 0));
      expect(t.sheet.has['missile.warhead']).toBe(true);
      expect(t.sheet.has['missile+arc.storm']).toBeFalsy();
      const a = foe(f, 6.5);
      for (const x of [5.8, 5.1, 4.4, 3.7, 3.0, 2.3, 1.6, 0.9]) foe(f, x);
      const evs = collect(f, 60);
      expect(evs.some((e) => e.type === 'explosion' && e.name === 'missile.warhead')).toBe(true);
      expect(hitsOf(evs, { name: 'missile+arc.storm' }).length).toBe(0);
      const impact = hitsOf(evs, { enemy: a.id, cause: 'attack' })[0];
      const chain = hitsOf(evs, { cause: 'chain', name: 'missile+arc.relay' }).filter((h) => h.time === impact.time);
      expect(chain.length).toBe(stat(t, 'missile+arc.relayJumps'));
      for (const c of chain) expect(near(c.amount, dmg(t) * stat(t, 'missile+arc.relayDamage') / 100)).toBe(true);
    }
  });
});

describe('missile+beam: Lock-on Missiles', () => {
  const X = 'x:missile+beam';

  test('gateway and lane: at full Lock missiles hit the locked target +missile+beam.lockDamage x beam.lockPower', () => {
    for (const lane of [0, 5]) {
      const f = fight(withShared('beam.lock'));
      const t = launcher(f, lane ? [`${X}/lane*${lane}`] : [], 'beam');
      expect(stat(t, 'missile+beam.lockDamage')).toBe(35 + (lane ? modOf(`${X}/lane`, 'missile+beam.lockDamage') : 0));
      const e = foe(f, 4.5);
      collect(f, 60 * 6);
      expect(t.lock).toBeGreaterThan(0.999);
      const hs = hitsOf(collect(f, 60), { enemy: e.id, cause: 'attack', crit: false });
      expect(near(hs[hs.length - 1].amount, dmg(t) * (1 + stat(t, 'missile+beam.lockDamage') / 100 * stat(t, 'beam.lockPower') / 100))).toBe(true);
    }
  });

  test('Thermal Execution and Hotter Burn: no blast; attached missiles burn missile+beam.burn per second and burn away armour', () => {
    for (const bar of [0, 5]) {
      const f = fight();                                      // no Lock here, so the lens stays out of the numbers
      const t = launcher(f, [`${X}/thermal-execution`, ...(bar ? [`${X}/hotter-burn*${bar}`] : [])], 'beam');
      expect(stat(t, 'missile+beam.burn')).toBe(50 + (bar ? modOf(`${X}/hotter-burn`, 'missile+beam.burn') : 0));
      expect(t.sheet.has['missile.warhead']).toBeFalsy();
      const e = foe(f, 4.5, { armor: 50 });
      const evs = collect(f, 60 * 6);
      expect(evs.some((x) => x.type === 'explosion')).toBe(false);
      const impacts = [...hitsOf(evs, { enemy: e.id, cause: 'attack' }), ...hitsOf(evs, { enemy: e.id, cause: 'repeat' })];
      const impact = impacts.find((h) => h.type === 'hit')!;
      const burns = hitsOf(evs, { enemy: e.id, cause: 'dot', name: 'missile+beam.thermalExecution' });
      const end = burns[burns.length - 1].time, time = stat(t, 'missile+beam.burnTime'), share = stat(t, 'missile+beam.burn') / 100;
      const want = impacts.reduce((s, h) => s + share * dmg(t) * Math.max(0, Math.min(time, end - h.time)), 0);
      // each attached missile burns (the core deals damage over time in 0.25 s steps: a stack is off by at most one)
      expect(near(burns.reduce((s, b) => s + b.amount, 0), want, 0.08)).toBe(true);
      const perStep = new Map<number, number>();
      for (const b of burns) perStep.set(b.time, (perStep.get(b.time) ?? 0) + b.amount);
      expect(Math.max(...perStep.values())).toBeGreaterThan(share * dmg(t) * 0.25 * 2);      // and the burns add up (a missile a second, 3 s each)
      expect(e.status & ST_BURNING).toBeTruthy();                                            // ctx.dot sets the status
      const marks = evs.filter((x) => x.type === 'mark' && x.name === 'missile+beam.armorBurn').map((x) => x.amount);
      expect(marks[0]).toBeCloseTo(stat(t, 'missile+beam.armorBurn') / 100, 9);
      expect(Math.max(...marks)).toBeCloseTo(stat(t, 'missile+beam.armorBurnMax') / 100, 9);
      expect(impact.amount).toBeLessThan(dmg(t));                                            // armour, before it burns away
    }
  });

  test('Orbital Strike and Strike Power: every missile+beam.strikeEvery-th impact calls a standing beam on the impact point', () => {
    for (const bar of [0, 5]) {
      const f = fight(withShared('beam.lock'));
      const t = launcher(f, [`${X}/orbital-strike`, ...(bar ? [`${X}/strike-power*${bar}`] : [])], 'beam');
      expect(stat(t, 'missile+beam.strikeDamage')).toBe(150 + (bar ? modOf(`${X}/strike-power`, 'missile+beam.strikeDamage') : 0));
      foe(f, 5.0); const n = foe(f, 4.5);
      let strikes = 0, r = 0;
      const evs = collect(f, 60 * 3, () => {
        const z = f.fields.filter((x) => x.look === 'missile+beam.orbitalStrike');
        strikes = Math.max(strikes, z.length); if (z[0]) r = z[0].r;
        return false;
      });
      expect(strikes).toBeGreaterThan(0);
      expect(Math.floor((hitsOf(evs, { cause: 'attack' }).length + hitsOf(evs, { cause: 'repeat' }).length) / stat(t, 'missile+beam.strikeEvery'))).toBeGreaterThan(0);
      expect(r).toBeCloseTo(units(stat(t, 'missile+beam.strikeRadius')), 9);
      const z = hitsOf(evs, { enemy: n.id, cause: 'zone' });
      expect(z.length).toBeGreaterThan(0);
      expect(near(z[0].amount, dmg(t) * stat(t, 'missile+beam.strikeDamage') / 100 * 0.25, 1e-3)).toBe(true);
    }
  });
});

/* ---------------------------------------------------------------- with every implementer's mechanics */

describe('with the whole registry', () => {
  const X = (pair: string, slug: string) => `x:missile+${pair}/${slug}`;
  const BUILDS: { name: string; sec?: WeaponId; nodes: string[] }[] = [
    { name: 'swarm', nodes: ['p:missile/speed*5', 'p:missile/spread*10', SWARM, 'p:missile/barrage*3', 'p:missile/ripple-fire*3', 'p:missile/deep-magazines*3'] },
    { name: 'cruise', nodes: ['p:missile/power*10', 'p:missile/reach*5', CRUISE, 'p:missile/long-flight*3', 'p:missile/penetrator*3', 'p:missile/shock-blast*3'] },
    { name: 'seeker', nodes: ['p:missile/power*10', 'p:missile/speed*5', SEEKER, 'p:missile/target-marking*3', 'p:missile/terminal-guidance*3', 'p:missile/long-pursuit*3'] },
    { name: 'hail', sec: 'gunner', nodes: ['p:missile/speed*5', SWARM, X('gunner', 'lane*5'), X('gunner', 'missile-hail'), X('gunner', 'belt-feed*5')] },
    { name: 'surge', sec: 'gunner', nodes: ['p:missile/spread*5', X('gunner', 'lane*5'), X('gunner', 'reload-surge'), X('gunner', 'loaded-racks*5')] },
    { name: 'overhead', sec: 'cannon', nodes: ['p:missile/spread*5', X('cannon', 'lane*5'), X('cannon', 'overhead-detonation'), X('cannon', 'wide-blast*5')] },
    { name: 'shockwave', sec: 'cannon', nodes: ['p:missile/spread*5', SWARM, X('cannon', 'lane*5'), X('cannon', 'shockwave-warhead'), X('cannon', 'heavy-shockwave*5')] },
    { name: 'endless', sec: 'railgun', nodes: ['p:missile/power*5', X('railgun', 'lane*5'), X('railgun', 'endless-pursuit'), X('railgun', 'hardened-nose*5')] },
    { name: 'rail', sec: 'railgun', nodes: ['p:missile/power*5', CRUISE, X('railgun', 'lane*5'), X('railgun', 'rail-launch'), X('railgun', 'long-rails*5')] },
    { name: 'thunderhead', sec: 'arc', nodes: ['p:missile/spread*5', X('arc', 'lane*5'), X('arc', 'thunderhead'), X('arc', 'static-charge*5')] },
    { name: 'relay', sec: 'arc', nodes: ['p:missile/spread*5', X('arc', 'lane*5'), X('arc', 'relay-warhead'), X('arc', 'relay-power*5')] },
    { name: 'thermal', sec: 'beam', nodes: ['p:missile/power*5', SEEKER, X('beam', 'lane*5'), X('beam', 'thermal-execution'), X('beam', 'hotter-burn*5')] },
    { name: 'orbital', sec: 'beam', nodes: ['p:missile/spread*5', X('beam', 'lane*5'), X('beam', 'orbital-strike'), X('beam', 'strike-power*5')] },
  ];
  for (const b of BUILDS) {
    test(`${b.name}: a crowd under fire for 8 s, every mechanic of every folder on`, () => {
      const f = fight(ALL_MECHANICS);
      const t = tower(f, 'missile', 40, { sec: b.sec, nodes: b.nodes });
      for (let k = 0; k < 24; k++) foe(f, 1.5 + (k % 12) * 0.6, { hp: 3000, armor: 20, off: k < 12 ? -0.2 : 0.2, speed: 0.3 });
      f.run(60 * 8);
      expect(t.dealt).toBeGreaterThan(0);
      expect(f.stats.dropped).toBeLessThan(200);
    });
  }
});

/* ---------------------------------------------------------------- the rhythm band (ENEMIES_BUILD.md "The six guns") */

describe('p:missile: the rhythm band', () => {
  const W = WEAPONS.missile;
  const band = W.band!;
  const formBand = (id: string) => W.primary.find((n) => n.id === id)!.band!;
  const speed10 = Array.from({ length: 10 }, () => 'p:missile/speed');

  test('level 1: a salvo of 2 every 2 s, 340 a missile, range 5 tiles, 3.5 tiles a second, a blast of 0.6 tile at 40%', () => {
    const f = fight();
    const t = tower(f, 'missile', 1);
    expect(stat(t, 'rate')).toBeCloseTo(0.5, 9);
    expect(stat(t, 'missile.salvo')).toBe(2);
    expect(dmg(t)).toBeCloseTo(340, 9);
    expect(units(stat(t, 'range'))).toBeCloseTo(5, 9);
    expect(units(stat(t, 'missile.speed'))).toBeCloseTo(3.5, 9);
    expect(units(stat(t, 'missile.blast'))).toBeCloseTo(0.6, 9);
    expect(stat(t, 'missile.splash')).toBe(40);
    expect(band).toEqual({ min: 0.5, max: 0.8 });
    // direct DPS counts every missile of the salvo: 340 a second on average
    expect(t.sheet.stats.dps).toBeCloseTo(340 * (1 + stat(t, 'crit') / 100 * (stat(t, 'critMult') - 1)), 6);
  });

  test('the Speed lane full takes the plain launcher to 0.75 salvos a second, inside its band, and raises each missile as much', () => {
    const f = fight();
    const plain = tower(f, 'missile', 40, { at: [1, 1] });
    const t = launcher(f, speed10);
    expect(stat(t, 'rate')).toBeCloseTo(0.75, 9);
    expect(stat(t, 'rate')).toBeLessThanOrEqual(band.max);
    expect(t.sheet.lines.find((l) => l.id === 'rate')!.text).not.toMatch(/fastest/);
    expect(dmg(t)).toBeGreaterThan(dmg(plain));
  });

  test('the forms: Swarm 1.43 salvos of 4 at 150 (its band 1 to 1.6), Cruise 0.45 single missiles at 1,900 (0.45 to 0.72), Seeker 0.6 salvos of 3 at 1,560 (0.6 to 0.96)', () => {
    const want: [string, number, number, number, { min: number; max: number }][] = [
      [SWARM, 1.43, 4, 150, { min: 1, max: 1.6 }], [CRUISE, 0.45, 1, 1900, { min: 0.45, max: 0.72 }], [SEEKER, 0.6, 3, 1560, { min: 0.6, max: 0.96 }],
    ];
    for (const [form, rate, salvo, hit, b] of want) {
      const f = fight();
      const plain = tower(f, 'missile', 12, { at: [1, 1] });
      const t = tower(f, 'missile', 12, { nodes: [form] });
      expect(formBand(form)).toEqual(b);
      expect(stat(t, 'rate')).toBeCloseTo(rate, 9);
      expect(stat(t, 'missile.salvo')).toBe(salvo);
      // the level's damage bonus on both: the form's missile against the plain one's 340
      expect(dmg(t) / dmg(plain) * 340).toBeCloseTo(hit, 6);
      const full = tower(f, 'missile', 40, { nodes: [...speed10, form], at: [7, 1] });
      expect(stat(full, 'rate')).toBeLessThanOrEqual(b.max + 1e-9);
      expect(stat(full, 'rate')).toBeGreaterThanOrEqual(b.min - 1e-9);
    }
    expect(units(stat(tower(fight(), 'missile', 12, { nodes: [CRUISE] }), 'range'))).toBeCloseTo(7, 9);
    expect(units(stat(tower(fight(), 'missile', 12, { nodes: [CRUISE] }), 'missile.speed'))).toBeCloseTo(2.1, 9);
  });

  test('Swarm Launcher with Speed full: the fire rate beyond 1.6 salvos becomes damage per missile, and the sheet says so', () => {
    const f = fight();
    const t = launcher(f, [...speed10, SWARM]);
    const bought = stat(t, 'rate.bought');
    expect(bought).toBeGreaterThan(formBand(SWARM).max);
    expect(stat(t, 'rate')).toBeCloseTo(formBand(SWARM).max, 9);
    expect(t.sheet.lines.find((l) => l.id === 'rate')!.text).toContain(`${Math.round((bought / formBand(SWARM).max - 1) * 100)}% damage per shot`);
  });

  test('in the fight a live fire-rate boost cannot break the band: five times the rate fires salvos at the top of the band, the rest is damage per missile', () => {
    const homing = MECHANICS.find((m) => m.id === 'missile.homing')!;
    const fast = { ...homing, hooks: { ...homing.hooks, modify(_ctx: unknown, lv: { rate: number }) { lv.rate *= 5; } } } as MechanicImpl<any>;
    const f = fight([fast, ...MECHANICS.filter((m) => m.id !== 'missile.homing')]);
    const t = tower(f, 'missile', 1);
    const tg = foe(f, 4.5);
    const T = 10;
    const evs = collect(f, 60 * T).filter((e) => e.tower === t.id);
    const salvos = evs.filter((e) => e.type === 'fire' && e.cause === 'attack');
    expect(salvos.length / T).toBeLessThanOrEqual(band.max + 0.1);
    expect(salvos.length / T).toBeGreaterThanOrEqual(band.max - 0.1);
    expect(evs.filter((e) => e.type === 'fire' && e.cause === 'repeat').length).toBeGreaterThanOrEqual(salvos.length - 1);
    const want = dmg(t) * (stat(t, 'rate') * 5) / band.max;
    const hs = hitsOf(evs, { enemy: tg.id, crit: false }).filter((h) => h.cause === 'attack' || h.cause === 'repeat');
    expect(hs.length).toBeGreaterThan(0);
    for (const h of hs) expect(near(h.amount, want)).toBe(true);
  });

  test('a missile of a salvo is never aimed at an enemy that hid before it left: it goes to the tower\'s new target', () => {
    const f = fight(ALL_MECHANICS);
    const ghost = f.spawn('phantom', { d: 5.5, off: 0, hp: 1e9, speed: 0, armor: 0 });
    const other = foe(f, 4.0);
    // the cloak: 3 s seen, then hidden. The launcher comes late, so its first salvos leave around the moment it hides.
    collect(f, 160);
    const t = tower(f, 'missile', 8, { sec: 'gunner', aim: 'first' });
    const evs = collect(f, 60 * 2.5);
    const hid = evs.find((e) => e.type === 'cloakIn' && e.enemy === ghost.id);
    expect(hid).toBeDefined();
    const on = (e: EnemyView, x: FightEvent) => Math.hypot(e.x - x.x1, e.y - x.y1) < 0.01;
    const fires = evs.filter((e) => e.type === 'fire' && e.tower === t.id);
    // the salvo began at the ghost while it was seen, and part of it was still waiting to leave when it hid
    const first = fires.find((x) => x.cause === 'attack')!;
    expect(on(ghost, first)).toBe(true);
    expect(first.time + (stat(t, 'missile.salvo') - 1) * 0.15).toBeGreaterThan(hid!.time);
    expect(fires.some((x) => x.cause === 'repeat' && x.time > hid!.time && x.time < first.time + 1)).toBe(true);
    const after = fires.filter((x) => x.time >= hid!.time && x.time < hid!.time + 1.9);
    expect(after.some((x) => on(ghost, x))).toBe(false);
    expect(after.some((x) => on(other, x))).toBe(true);
  });
});

/* ---------------------------------------------------------------- missile+plasma (PAIRS-A) */

describe('missile+plasma: Plasma Missiles (with the Plasma mastery owner\'s plasma.lend, which pays the lent fields)', () => {
  const CARPET = 'x:missile+plasma/plasma-carpet';
  const WARHEAD = 'x:missile+plasma/disruptor-warhead';
  const mech = () => withShared('plasma.lend');
  const S = (t: TowerView, id: string) => t.sheet.stats[id] ?? 0;
  const statBase = (id: string) => [...WEAPONS.plasma.secondary.stats, ...Object.values(PAIRS).flatMap((p) => p!.stats)].find((x) => x.id === id)!.base ?? 0;
  const fieldHits = (evs: FightEvent[], e: EnemyView, name: string) => hitsOf(evs, { enemy: e.id, cause: 'zone', name });
  const isMissileHitEv = (e: FightEvent) => (e.type === 'hit' || e.type === 'crit') && (e.cause === 'attack' || e.cause === 'repeat');

  test('gateway: every impact leaves a field as wide as its blast for lendTime, lendShare of the missile a second, x2.5 to shields', () => {
    const f = fight(mech());
    const t = launcher(f, [], 'plasma');
    expect(t.sheet.has['missile+plasma.impact']).toBe(true);
    expect(t.sheet.has['plasma.lend']).toBe(true);
    const tg = foe(f, 5);
    const by = foe(f, 5.3);
    const sh = f.spawn('mite', { d: 4.7 + 0.5, off: 0, hp: 1e9, speed: 0, armor: 0, shield: 1e12 });
    const evs: FightEvent[] = [];
    let seen = 0;
    for (let i = 0; i < 60 * 6; i++) {
      f.step();
      for (const e of f.drainEvents()) evs.push({ ...e });
      for (const z of f.fields) if (z.look === 'missile+plasma.impact') {
        seen++;
        expect(z.line).toBe(false);
        expect(z.r).toBeCloseTo(units(S(t, 'missile.blast')), 9);
        expect(z.until - z.born).toBeCloseTo(S(t, 'plasma.lendTime'), 6);
        expect([tg, sh, by].some((e) => Math.hypot(z.x - e.x, z.y - e.y) < 0.3)).toBe(true);   // where a missile struck
      }
    }
    expect(seen).toBeGreaterThan(0);
    expect(S(t, 'plasma.lendShare')).toBe(statBase('plasma.lendShare'));
    const tick = dmg(t) * S(t, 'plasma.lendShare') / 100 * 0.25;
    const fh = fieldHits(evs, by, 'missile+plasma.impact');
    expect(fh.length).toBeGreaterThan(3);
    for (const h of fh) expect(h.amount).toBeCloseTo(tick, 6);
    expect(new Set(fh.map((h) => h.time)).size).toBe(fh.length);      // the strongest field only, per quarter second
    const fs = fieldHits(evs, sh, 'missile+plasma.impact');
    expect(fs.length).toBeGreaterThan(0);
    for (const h of fs) expect(h.amount).toBeCloseTo(tick * S(t, 'plasma.lendShield'), 6);
  });

  test('gateway on a Seeker Battery (no blast): the field has the lent radius', () => {
    const f = fight(mech());
    const t = launcher(f, [SEEKER], 'plasma');
    expect(t.sheet.has['missile.warhead']).toBeFalsy();
    foe(f, 5);
    let seen = 0;
    for (let i = 0; i < 60 * 4; i++) {
      f.step(); f.drainEvents();
      for (const z of f.fields) if (z.look === 'missile+plasma.impact') { seen++; expect(z.r).toBeCloseTo(units(S(t, 'plasma.lendRadius')), 9); }
    }
    expect(seen).toBeGreaterThan(0);
  });

  test('lane: impact fields grow by its steps, read from the data', () => {
    for (let r = 1; r <= 5; r++) {
      const t = launcher(fight(mech()), [`x:missile+plasma/lane*${r}`], 'plasma');
      expect(S(t, 'plasma.lendShare')).toBe(statBase('plasma.lendShare') + modAt('x:missile+plasma/lane', 'plasma.lendShare', r));
    }
    const f = fight(mech());
    const t = launcher(f, ['x:missile+plasma/lane*5'], 'plasma');
    foe(f, 5);
    const by = foe(f, 5.3);
    const fh = fieldHits(collect(f, 60 * 5), by, 'missile+plasma.impact');
    expect(fh.length).toBeGreaterThan(0);
    for (const h of fh) expect(h.amount).toBeCloseTo(dmg(t) * S(t, 'plasma.lendShare') / 100 * 0.25, 6);
  });

  test('Plasma Carpet: a salvo lays one strip that stretches to each of its missiles and lies carpetTime; its bar makes it hotter', () => {
    const f = fight(mech());
    const plain = launcher(fight(mech()), [], 'plasma');
    const t = launcher(f, [CARPET, 'x:missile+plasma/carpet-heat*2'], 'plasma');
    expect(t.sheet.has['missile+plasma.carpet']).toBe(true);
    expect(dmg(t) / dmg(plain)).toBeCloseTo(modOf(CARPET, 'damage') * 1.1, 9);       // the bar's 2 paid steps: +10%
    expect(S(t, 'plasma.lendShare')).toBe(statBase('plasma.lendShare') + modAt('x:missile+plasma/carpet-heat', 'plasma.lendShare', 2));
    expect(S(t, 'missile+plasma.carpetTime')).toBe(statBase('missile+plasma.carpetTime'));
    const tg = foe(f, 2, { speed: 1.5 });
    const evs: FightEvent[] = [];
    const strips = new Map<number, { len: number; life: number }>();
    for (let i = 0; i < 60 * 5; i++) {
      f.step();
      for (const e of f.drainEvents()) evs.push({ ...e });
      for (const z of f.fields) {
        expect(z.look).not.toBe('missile+plasma.impact');
        if (z.look !== 'missile+plasma.carpet' || f.time >= z.until) continue;
        expect(z.line).toBe(true);
        expect(z.r).toBeCloseTo(units(S(t, 'missile.blast')), 9);
        strips.set(z.id, { len: Math.hypot(z.x1 - z.x, z.y1 - z.y), life: z.until - z.born });
      }
    }
    const salvos = evs.filter((e) => e.type === 'fire' && e.cause === 'attack').length;
    const missiles = evs.filter(isMissileHitEv).filter((e) => e.enemy === tg.id).length;
    expect(strips.size).toBeGreaterThan(0);
    expect(strips.size).toBeLessThanOrEqual(salvos);
    expect(strips.size).toBeLessThan(missiles);
    // the moving target: the salvo's second missile strikes further on, so the strip is stretched and lies longer
    expect([...strips.values()].some((s) => s.len > 0.05 && s.life > S(t, 'missile+plasma.carpetTime'))).toBe(true);
    const fh = fieldHits(evs, tg, 'missile+plasma.carpet');
    expect(fh.length).toBeGreaterThan(0);
    for (const h of fh) expect(h.amount).toBeCloseTo(dmg(t) * S(t, 'plasma.lendShare') / 100 * 0.25, 6);
  });

  test('Disruptor Warhead: a shield a missile breaks stays down disrupt seconds; Disrupted enemies take +disruptedDamage from this tower', () => {
    const f = fight(mech());
    const t = launcher(f, [WARHEAD, 'x:missile+plasma/open-wounds*5'], 'plasma');
    expect(t.sheet.has['missile+plasma.disruptor']).toBe(true);
    expect(S(t, 'missile+plasma.disrupt')).toBe(statBase('missile+plasma.disrupt') + modOf(WARHEAD, 'missile+plasma.disrupt'));
    const amp = statBase('missile+plasma.disruptedDamage') + modOf(WARHEAD, 'missile+plasma.disruptedDamage') + modAt('x:missile+plasma/open-wounds', 'missile+plasma.disruptedDamage', 5);
    expect(S(t, 'missile+plasma.disruptedDamage')).toBe(amp);
    const e = f.spawn('mite', { d: 5.5, off: 0, hp: 1e12, speed: 0, armor: 0, shield: 1 });
    let downAt = -1;
    const evs: FightEvent[] = [];
    for (let i = 0; i < 60 * 4 && downAt < 0; i++) {
      f.step();
      for (const ev of f.drainEvents()) { evs.push({ ...ev }); if (ev.type === 'shieldDown' && ev.enemy === e.id) downAt = ev.time; }
    }
    expect(downAt).toBeGreaterThan(0);
    const broke = evs.find((ev) => isMissileHitEv(ev) && ev.enemy === e.id && ev.time === downAt);
    expect(broke).toBeDefined();
    f.step(); f.drainEvents();
    expect(e.disrupted ?? 0).toBeGreaterThan(S(t, 'missile+plasma.disrupt') - 0.05);
    expect(e.disrupted ?? 0).toBeLessThanOrEqual(S(t, 'missile+plasma.disrupt') + 1e-9);
    // while Disrupted, every missile of this tower hits it for +amp
    const later = collect(f, 60 * 2).filter((ev) => isMissileHitEv(ev) && ev.enemy === e.id && ev.time < downAt + S(t, 'missile+plasma.disrupt') - 0.05);
    expect(later.length).toBeGreaterThan(0);
    for (const h of later) expect([1, S(t, 'critMult')].some((c) => near(h.amount, dmg(t) * (1 + amp / 100) * c))).toBe(true);
    expect(e.shield).toBe(0);
  });

  test('without Disruptor Warhead a broken shield is not Disrupted; a launcher without Plasma lays no plasma field', () => {
    const f = fight(mech());
    launcher(f, [], 'plasma');
    const e = f.spawn('mite', { d: 5.5, off: 0, hp: 1e12, speed: 0, armor: 0, shield: 1 });
    collect(f, 60 * 3);
    expect(e.shield).toBe(0);
    expect(e.disrupted ?? 0).toBe(0);
    for (const sec of [undefined, 'cannon'] as const) {
      const g = fight(sec ? ALL_MECHANICS : MECHANICS);
      const t = launcher(g, [], sec);
      expect(Object.keys(t.sheet.has).some((m) => m.startsWith('missile+plasma') || m.startsWith('plasma.'))).toBe(false);
      foe(g, 5); foe(g, 5.3);
      const evs = collect(g, 60 * 3);
      expect(g.fields.length).toBe(0);
      expect(evs.some((ev) => ev.name.startsWith('missile+plasma') || ev.name.startsWith('plasma.'))).toBe(false);
    }
  });

  for (const b of [
    { name: 'carpet', nodes: ['p:missile/spread*5', SWARM, 'x:missile+plasma/lane*5', CARPET, 'x:missile+plasma/carpet-heat*5'] },
    { name: 'disruptor', nodes: ['p:missile/power*5', SEEKER, 'x:missile+plasma/lane*5', WARHEAD, 'x:missile+plasma/open-wounds*5'] },
  ]) {
    test(`${b.name}: a shielded crowd under fire for 8 s, every mechanic of every folder on`, () => {
      const f = fight(ALL_MECHANICS);
      const t = tower(f, 'missile', 40, { sec: 'plasma', nodes: b.nodes });
      for (let k = 0; k < 24; k++) f.spawn('mite', { d: 2 + (k % 12) * 0.6, off: k < 12 ? -0.2 : 0.2, hp: 3000, speed: 0.3, armor: 20, shield: 500 });
      const evs = collect(f, 60 * 8);
      expect(t.dealt).toBeGreaterThan(0);
      expect(evs.some((e) => (e.type === 'hit' || e.type === 'crit') && e.cause === 'zone' && e.name.startsWith('missile+plasma.'))).toBe(true);
      expect(f.stats.dropped).toBeLessThan(200);
    });
  }
});
