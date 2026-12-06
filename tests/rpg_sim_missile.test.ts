// The Missile Launcher's mechanics (src/rpg/sim/mechanics/missile): one focused test per mechanic of p:missile,
// s:missile on other primaries, and the five missile+X pairings with their keystones.
//
// Every fight here runs on a straight test lane along row 7 (y = 7.5, lane distance d = x + 0.5) with the tower
// at tile (4, 5), two tiles above it; enemies stand still unless a test says otherwise. Fights run the Missile
// mechanics plus, where a pairing needs the secondary's shared mechanic, that mechanic: the real one if its owner
// registered it (beam.lock, gunner.windUp), else a tiny local stand-in with the same id (see `withShared`).
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  coverage, createTestFight, defineMechanic, units, ST_BURNING, type FightEvent, type FightTest, type MechanicImpl, type TargetMode, type TowerView,
} from '../src/rpg/sim';
import type { WeaponId } from '../src/rpg/contract';
import { ALL_MECHANICS } from '../src/rpg/sim/mechanics';
import { MECHANICS } from '../src/rpg/sim/mechanics/missile';

const LANE: (readonly [number, number])[] = [[-1, 7], [11, 7]];
const TOWER: [number, number] = [4, 5];          // centre (4.5, 5.5)

/* ---------------------------------------------------------------- helpers */

/** A shared mechanic of another weapon: the registered one, else a stand-in (the same id, the least behaviour). */
const STAND_INS: Record<string, MechanicImpl<any>> = {
  // Focus Lock stand-in: fills over beam.lockTime on one target, empties on a switch.
  'beam.lock': defineMechanic<{ v: number }>({
    id: 'beam.lock', order: -20, state: () => ({ v: 0 }),
    hooks: {
      tick(ctx) { if (ctx.target) ctx.state.v = Math.min(1, ctx.state.v + ctx.dt / ctx.stat('beam.lockTime')); ctx.meter('lock', ctx.state.v); },
      retarget(ctx) { ctx.state.v = 0; ctx.meter('lock', 0); },
    },
  }),
  // Wind-up stand-in: climbs over gunner.windTime while firing.
  'gunner.windUp': defineMechanic<{ v: number }>({
    id: 'gunner.windUp', state: () => ({ v: 0 }),
    hooks: {
      tick(ctx) { if (ctx.tower.activity !== 'idle') ctx.state.v = Math.min(1, ctx.state.v + ctx.dt / ctx.stat('gunner.windTime')); ctx.meter('spin', ctx.state.v); },
      modify(ctx, live) { live.rate *= 1 + ctx.stat('gunner.windUp') / 100 * ctx.state.v; },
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
const dmg = (t: TowerView) => t.sheet.stats.damage;
const stat = (t: TowerView, id: string) => t.sheet.stats[id] ?? 0;

/* ---------------------------------------------------------------- coverage */

describe('coverage', () => {
  test('every missile.* and missile+* mechanic is implemented and every one of its stats is read', () => {
    const dir = join(import.meta.dir, '../src/rpg/sim/mechanics/missile');
    const sources = readdirSync(dir).map((n) => readFileSync(join(dir, n), 'utf8'));
    const cov = coverage(MECHANICS, sources);
    const mine = cov.mechanics.filter((m) => m.id.startsWith('missile.') || m.id.startsWith('missile+'));
    expect(mine.filter((m) => !m.implemented).map((m) => m.id)).toEqual([]);
    expect(mine.length).toBe(37);
    expect(cov.unknown).toEqual([]);
    expect(cov.unreadStats.filter((s) => s.startsWith('missile.') || s.startsWith('missile+'))).toEqual([]);
  });
});

/* ---------------------------------------------------------------- p:missile */

describe('p:missile', () => {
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
    expect(near(blastOnB[0].amount, dmg(t) * 0.5)).toBe(true);
    expect(hitsOf(evs, { enemy: a.id, cause: 'explosion' }).length).toBe(0);
    expect(hitsOf(evs, { enemy: c.id }).length).toBe(0);
  });

  test('Pod Missiles: each launch fires missile.pods pods at other enemies for missile.podDamage of the damage', () => {
    const f = fight();
    const t = tower(f, 'missile', 3, { nodes: ['p:missile/pod-missiles*2'] });
    expect(stat(t, 'missile.pods')).toBe(2);
    const a = foe(f, 5.5), b = foe(f, 3.0), c = foe(f, 4.2);
    const evs = collect(f, 50);
    const share = stat(t, 'missile.podDamage') / 100;
    for (const e of [b, c]) {
      const pods = hitsOf(evs, { enemy: e.id, cause: 'projectile', crit: false });
      expect(pods.length).toBeGreaterThan(0);
      expect(near(pods[0].amount, dmg(t) * share)).toBe(true);
    }
    expect(hitsOf(evs, { enemy: a.id, cause: 'projectile' }).length).toBe(0);   // pods go to OTHER enemies
  });

  test('Spread Fire: launches in a row cover missile.spreadTargets enemies; one enemy alone gets them all', () => {
    const f = fight();
    const t = tower(f, 'missile', 2, { nodes: ['p:missile/rapid-racks', 'p:missile/spread-fire'] });
    const n = stat(t, 'missile.spreadTargets');
    expect(n).toBe(3);
    const list = [2.5, 3.5, 4.5, 5.5, 6.5].map((x) => foe(f, x));
    const evs = collect(f, 60 * 4);
    const struck = new Set(hitsOf(evs, { cause: 'attack' }).map((e) => e.enemy));
    expect([...struck].sort()).toEqual([list[2].id, list[3].id, list[4].id].sort());   // the three furthest ('first')
    const g = fight();
    tower(g, 'missile', 2, { nodes: ['p:missile/rapid-racks', 'p:missile/spread-fire'] });
    const solo = foe(g, 4.5);
    const evs2 = collect(g, 60 * 2);
    expect(hitsOf(evs2, { cause: 'attack' }).every((e) => e.enemy === solo.id)).toBe(true);
    expect(hitsOf(evs2, { cause: 'attack' }).length).toBeGreaterThan(3);
  });

  test('Ripple Fire: every missile.rippleEvery-th launch fires missile.rippleCount extra missiles at missile.rippleDamage', () => {
    const f = fight();
    const t = tower(f, 'missile', 4, { nodes: ['p:missile/rapid-racks', 'p:missile/spread-fire', 'p:missile/ripple-fire'] });
    foe(f, 4.5);
    const every = stat(t, 'missile.rippleEvery'), count = stat(t, 'missile.rippleCount');
    let fires = 0;
    const evs: FightEvent[] = [];
    for (let i = 0; i < 600 && fires < every + 1; i++) {   // up to the launch after the ripple
      f.step();
      for (const e of f.drainEvents()) { evs.push({ ...e }); if (e.type === 'fire') fires++; }
    }
    evs.push(...collect(f, 45));
    const ripple = hitsOf(evs, { cause: 'projectile' });
    expect(ripple.length).toBe(count);
    for (const h of ripple) expect(near(h.amount / dmg(t), h.type === 'crit' ? 2 * stat(t, 'missile.rippleDamage') / 100 : stat(t, 'missile.rippleDamage') / 100)).toBe(true);
  });

  test('Swarm Launcher: small missiles spread over up to 6 enemies', () => {
    const f = fight();
    const t = tower(f, 'missile', 13, {
      nodes: ['p:missile/rapid-racks*3', 'p:missile/spread-fire', 'p:missile/ripple-fire', 'p:missile/pod-missiles', 'p:missile/pod-racks', 'p:missile/swarm-launcher'],
    });
    expect(t.sheet.has['missile.swarm']).toBe(true);
    expect(stat(t, 'missile.spreadTargets')).toBe(6);
    const list = [1.8, 2.7, 3.6, 4.5, 5.4, 6.3, 7.2].map((x) => foe(f, x));
    const evs = collect(f, 60 * 3);
    expect(evs.filter((e) => e.type === 'fire').every((e) => e.name === 'missile.swarm')).toBe(true);
    const struck = new Set(hitsOf(evs, { cause: 'attack' }).map((e) => e.enemy));
    expect(struck.size).toBe(6);
    expect(struck.has(list[0].id)).toBe(false);
  });

  test('Long Flight: + missile.flightBonus x (distance / range) on the hit', () => {
    const f = fight();
    const t = tower(f, 'missile', 4, { nodes: ['p:missile/heavy-warhead', 'p:missile/long-flight*2'] });
    const e = foe(f, 4.5);
    const evs = collect(f, 60);
    const h = hitsOf(evs, { enemy: e.id, cause: 'attack', crit: false })[0];
    const d = Math.hypot(h.x - t.x, h.y - t.y);
    expect(near(h.amount, dmg(t) * (1 + 0.4 * d / units(stat(t, 'range'))))).toBe(true);
    expect(stat(t, 'missile.flightBonus')).toBe(40);
  });

  test('Penetrator Tip: missiles ignore missile.armorPierce of the armour', () => {
    const f = fight();
    const t = tower(f, 'missile', 6, { nodes: ['p:missile/heavy-warhead', 'p:missile/long-flight', 'p:missile/penetrator*2'] });
    const e = foe(f, 4.5, { armor: 60 });
    const evs = collect(f, 60);
    const h = hitsOf(evs, { enemy: e.id, cause: 'attack', crit: false })[0];
    const ff = 1 + 0.2 * Math.hypot(h.x - t.x, h.y - t.y) / units(stat(t, 'range'));
    expect(near(h.amount, dmg(t) * ff - 60 * (1 - stat(t, 'missile.armorPierce') / 100))).toBe(true);
  });

  test('Shock Blast: everyone in the blast is slowed by missile.slow for missile.slowTime', () => {
    const f = fight();
    const t = tower(f, 'missile', 4, { nodes: ['p:missile/blast-charge', 'p:missile/extended-fuel', 'p:missile/shock-blast'] });
    const a = foe(f, 5.5), b = foe(f, 5.2), c = foe(f, 3.0);
    const evs = collect(f, 60);
    const slows = evs.filter((e) => e.type === 'slow');
    expect(slows.some((s) => s.enemy === a.id)).toBe(true);
    expect(slows.some((s) => s.enemy === b.id)).toBe(true);
    expect(slows.some((s) => s.enemy === c.id)).toBe(false);
    for (const s of slows) expect(s.amount).toBeCloseTo(stat(t, 'missile.slow') / 100, 9);
    expect(stat(t, 'missile.slowTime')).toBe(1);
  });

  test('Cruise Missile: always at the enemy with the most health in range', () => {
    const f = fight();
    const t = tower(f, 'missile', 13, {
      nodes: ['p:missile/heavy-warhead*3', 'p:missile/blast-charge*3', 'p:missile/long-flight', 'p:missile/extended-fuel', 'p:missile/cruise-missile'],
    });
    expect(t.sheet.has['missile.cruise']).toBe(true);
    const a = foe(f, 5.5, { hp: 1e6 }), b = foe(f, 3.0, { hp: 5e6 });
    const evs = collect(f, 60 * 3);
    expect(hitsOf(evs, { enemy: b.id, cause: 'attack' }).length).toBeGreaterThan(0);
    expect(hitsOf(evs, { enemy: a.id, cause: 'attack' }).length).toBe(0);
    expect(evs.filter((e) => e.type === 'fire').every((e) => e.name === 'missile.cruise')).toBe(true);
  });

  /** Two missiles at A, the first kills it: where does the second go? */
  function secondMissile(nodes: string[]) {
    const f = fight();
    tower(f, 'missile', 3, { nodes, aim: 'near' });
    const a = foe(f, 4.5, { hp: 1 }), b = foe(f, 5.5);
    collect(f, 30, () => f.projectiles.length >= 2);
    const second = f.projectiles[f.projectiles.length - 1].id;
    collect(f, 120, () => !a.alive);
    f.step();
    return { p: f.projectiles.find((p) => p.id === second), b };
  }

  test('Pursuit Logic: a missile whose target died turns to the nearest enemy (missile.retargets times)', () => {
    const on = secondMissile(['p:missile/pursuit-logic']);
    expect(on.p).toBeDefined();
    expect(on.p!.tx).toBeCloseTo(on.b.x, 6);
    const off = secondMissile([]);
    expect(off.p === undefined || Math.abs(off.p.tx - off.b.x) > 0.5).toBe(true);   // control: on to A's spot
  });

  test('Threat Sorting: counts missiles in flight, the next launch goes to an enemy not yet covered', () => {
    const run = (nodes: string[]) => {
      const f = fight();
      const t = tower(f, 'missile', 2, { nodes });
      const a = foe(f, 5.5, { hp: 100 }), b = foe(f, 3.5);
      const fires = collect(f, 30, (x) => x.filter((e) => e.type === 'fire').length >= 2).filter((e) => e.type === 'fire');
      expect(dmg(t)).toBeGreaterThan(100);
      return { fires, a, b };
    };
    const on = run(['p:missile/target-optics', 'p:missile/threat-sorting']);
    expect(on.fires[0].x1).toBeCloseTo(on.a.x, 6);
    expect(on.fires[1].x1).toBeCloseTo(on.b.x, 6);
    const off = run(['p:missile/target-optics']);
    expect(off.fires[1].x1).toBeCloseTo(off.a.x, 6);
  });

  test('Target Marking: every hit marks for missile.markTime; marked enemies take +missile.markDamage from this tower', () => {
    const f = fight();
    const t = tower(f, 'missile', 3, { nodes: ['p:missile/pursuit-logic', 'p:missile/target-marking'] });
    const e = foe(f, 4.5);
    const evs = collect(f, 120);
    const marks = evs.filter((x) => x.type === 'mark' && x.name === 'missile.mark');
    expect(marks.length).toBeGreaterThan(0);
    expect(marks[0].amount).toBeCloseTo(stat(t, 'missile.markDamage') / 100, 9);
    const hs = hitsOf(evs, { enemy: e.id, cause: 'attack' });
    const m = (h: FightEvent) => h.amount / (h.type === 'crit' ? stat(t, 'critMult') : 1);
    expect(near(m(hs[0]), dmg(t))).toBe(true);                         // the first hit is not marked yet
    expect(near(m(hs[hs.length - 1]), dmg(t) * 1.1)).toBe(true);
  });

  test('Terminal Guidance: +missile.markCrit crit chance on marked enemies', () => {
    const f = fight();
    const t = tower(f, 'missile', 7, { nodes: ['p:missile/pursuit-logic', 'p:missile/target-marking', 'p:missile/terminal-guidance*2'] });
    const e = foe(f, 4.5);
    const evs = collect(f, 60 * 60);
    const hs = hitsOf(evs, { enemy: e.id, cause: 'attack' }).slice(1);
    const rate = hs.filter((h) => h.type === 'crit').length / hs.length;
    expect(hs.length).toBeGreaterThan(150);
    expect(stat(t, 'crit') / 100 + stat(t, 'missile.markCrit') / 100).toBeCloseTo(0.25 + 0.03 * 0, 1);
    expect(rate).toBeGreaterThan(0.17);
    expect(rate).toBeLessThan(0.35);
  });

  test('Seeker Battery: no blast; a missile that kills flies on to the next enemy with full damage', () => {
    const f = fight();
    const t = tower(f, 'missile', 13, {
      nodes: ['p:missile/target-optics*3', 'p:missile/pursuit-logic', 'p:missile/threat-sorting', 'p:missile/target-marking', 'p:missile/weak-point', 'p:missile/seeker-battery'],
      aim: 'near',
    });
    expect(t.sheet.has['missile.warhead']).toBeFalsy();
    expect(stat(t, 'missile.hunts')).toBe(2);
    const a = foe(f, 5.5, { hp: 1 }), b = foe(f, 4.5);        // Threat Sorting aims at A (nearest the exit)
    collect(f, 30, () => f.projectiles.length >= 1);
    const first = f.projectiles[0].id;
    const evs = collect(f, 120, () => !a.alive);
    f.step();
    const p = f.projectiles.find((q) => q.id === first);
    expect(p).toBeDefined();
    expect(p!.tx).toBeCloseTo(b.x, 6);
    evs.push(...collect(f, 60));
    const onB = hitsOf(evs, { enemy: b.id, cause: 'attack' })[0];
    expect([1, stat(t, 'critMult')].some((m) => near(onB.amount, dmg(t) * m))).toBe(true);
    expect(evs.some((e) => e.type === 'explosion')).toBe(false);
  });
});

/* ---------------------------------------------------------------- s:missile on other primaries */

/** The tower's target A dies to a railgun placed at `tick` while the tower's attack is on its way; B stands 1 tile
 *  further along the lane, outside the tower's range but within missile.seekReach of A. */
function killMidFlight(weapon: 'gunner' | 'cannon', nodes: string[], ax: number, tick: number) {
  const f = fight();
  const t = tower(f, weapon, 8, { sec: 'missile', nodes });
  const a = foe(f, ax, { hp: 1 }), b = foe(f, ax + 1);
  expect(Math.hypot(b.x - t.x, b.y - t.y)).toBeGreaterThan(units(stat(t, 'range')) + 0.2);
  const evs = collect(f, tick);
  const rail = tower(f, 'railgun', 1, { at: [6, 5], aim: 'near' });
  evs.push(...collect(f, 90));
  expect(a.alive).toBe(false);
  expect(hitsOf(evs, { enemy: a.id, tower: t.id }).length).toBe(0);      // it died before the attack landed
  void rail;
  return { t, onB: hitsOf(evs, { enemy: b.id, tower: t.id }) };
}

describe('s:missile on other primaries', () => {
  test('Pursuit and Second Wind on the Gunner: a bullet whose target died turns to a new enemy, +redirectBonus', () => {
    const plain = killMidFlight('gunner', [], 6.6, 4);
    expect(plain.onB.length).toBeGreaterThan(0);
    expect(near(plain.onB[0].amount / dmg(plain.t), plain.onB[0].type === 'crit' ? 2 : 1)).toBe(true);
    const wind = killMidFlight('gunner', ['s:missile/redirect', 's:missile/second-wind'], 6.6, 4);
    expect(near(wind.onB[0].amount / dmg(wind.t), (wind.onB[0].type === 'crit' ? 2 : 1) * 1.3)).toBe(true);
  });

  test('Pursuit and Second Wind on the Cannon: a shell whose target died is turned from where it lands', () => {
    const plain = killMidFlight('cannon', [], 7.25, 20);
    expect(plain.onB.length).toBeGreaterThan(0);
    const wind = killMidFlight('cannon', ['s:missile/redirect', 's:missile/second-wind'], 7.25, 20);
    expect(near(wind.onB[0].amount / dmg(wind.t), (wind.onB[0].type === 'crit' ? 2 : 1) * 1.3)).toBe(true);
  });

  test('Overkill Guard on the Gunner and the Cannon: the next attack skips an enemy already doomed', () => {
    const run = (weapon: 'gunner' | 'cannon', nodes: string[], ax: number, bx: number) => {
      const f = fight();
      tower(f, weapon, 8, { sec: 'missile', nodes });
      const a = foe(f, ax, { hp: 30 }), b = foe(f, bx);
      const fires = collect(f, 60, (x) => x.filter((e) => e.type === 'fire').length >= 2).filter((e) => e.type === 'fire');
      return { fires, a, b };
    };
    const g = run('gunner', ['p:gunner/fire-rate*3', 's:missile/guided-impact', 's:missile/overkill-guard'], 6.6, 6.0);
    expect(g.fires[0].x1).toBeCloseTo(g.a.x, 6);
    expect(g.fires[1].x1).toBeCloseTo(g.b.x, 6);
    const gOff = run('gunner', ['p:gunner/fire-rate*3', 's:missile/guided-impact'], 6.6, 6.0);
    expect(gOff.fires[1].x1).toBeCloseTo(gOff.a.x, 6);
    const c = run('cannon', ['p:cannon/quick-loader*3', 's:missile/guided-impact', 's:missile/overkill-guard'], 6.0, 4.0);
    expect(c.fires[0].x1).toBeCloseTo(c.a.x, 6);
    expect(c.fires[1].x1).toBeCloseTo(c.b.x, 6);
  });

  test('Tracking Mark on the Gunner and the Arc: hits mark; marked enemies take +missile.tagDamage from this tower', () => {
    for (const weapon of ['gunner', 'arc'] as const) {
      const f = fight();
      const t = tower(f, weapon, 8, { sec: 'missile', nodes: ['s:missile/guided-impact', 's:missile/tracking-mark'] });
      const e = foe(f, 4.5);
      const evs = collect(f, 120);
      const m = evs.find((x) => x.type === 'mark' && x.name === 'missile.tag')!;
      expect(m.amount).toBeCloseTo(stat(t, 'missile.tagDamage') / 100, 9);
      expect(m.amount).toBeCloseTo(0.08, 9);
      const hs = hitsOf(evs, { enemy: e.id, cause: 'attack' });
      const k = (h: FightEvent) => h.amount / (h.type === 'crit' ? stat(t, 'critMult') : 1);
      expect(near(k(hs[0]), dmg(t))).toBe(true);
      expect(near(k(hs[hs.length - 1]), dmg(t) * 1.08)).toBe(true);
    }
  });

  test('Relentless Pursuit on the Gunner (flying) and the Arc (instant): a kill flies on with missile.carryDamage', () => {
    const nodes = ['s:missile/redirect*2', 's:missile/second-wind', 's:missile/relentless'];
    for (const weapon of ['gunner', 'arc'] as const) {
      const f = fight();
      const t = tower(f, weapon, 12, { sec: 'missile', nodes });
      expect(stat(t, 'missile.carryOn')).toBe(2);
      const a = foe(f, 5.5, { hp: 1 }), b = foe(f, 4.7);
      const evs = collect(f, 30);
      expect(a.alive).toBe(false);
      const onB = hitsOf(evs, { enemy: b.id, tower: t.id })[0];
      expect(onB).toBeDefined();
      expect(onB.cause).toBe(weapon === 'gunner' ? 'attack' : 'repeat');
      expect(near(onB.amount / dmg(t), (onB.type === 'crit' ? stat(t, 'critMult') : 1) * stat(t, 'missile.carryDamage') / 100)).toBe(true);
    }
  });

  test('Lethal Tracking on the Gunner and the Arc: crits on a marked enemy deal +missile.tagCritMult', () => {
    for (const weapon of ['gunner', 'arc'] as const) {
      const f = fight();
      const t = tower(f, weapon, 12, { sec: 'missile', nodes: ['s:missile/guided-impact*3', 's:missile/lethal-tracking'] });
      expect(t.sheet.has['missile.tag']).toBe(true);
      const e = foe(f, 4.5);
      const evs = collect(f, 60 * 8);
      const hs = hitsOf(evs, { enemy: e.id, cause: 'attack' }).slice(1);
      const crits = hs.filter((h) => h.type === 'crit');
      expect(crits.length / hs.length).toBeGreaterThan(0.2);             // 5% + 12% + 15%
      for (const c of crits) expect(near(c.amount, dmg(t) * (stat(t, 'critMult') + stat(t, 'missile.tagCritMult')), 1e-4)).toBe(true);
    }
  });
});

/* ---------------------------------------------------------------- pairings */

const P10 = ['p:missile/rapid-racks*3', 'p:missile/heavy-warhead*3', 'p:missile/blast-charge*3', 'p:missile/target-optics'];
const P10_SWARM = ['p:missile/rapid-racks*3', 'p:missile/pod-missiles', 'p:missile/heavy-warhead*3', 'p:missile/blast-charge*3'];

describe('missile+gunner: Belt-Fed Launcher', () => {
  test('Reload Surge: when the target dies the next missile+gunner.surge missiles leave at once; the wind-up stays', () => {
    const f = fight(withShared('gunner.windUp'));
    const t = tower(f, 'missile', 40, {
      sec: 'gunner',
      nodes: [...P10_SWARM, 's:gunner/quick-cycle*3', 's:gunner/wind-up', 'x:missile+gunner/long-belt*2', 'x:missile+gunner/reload-surge'],
      aim: 'near',
    });
    expect(t.sheet.has['missile+gunner.surge']).toBe(true);
    const a = foe(f, 4.5, { hp: 1 }); foe(f, 6.0);
    const evs = collect(f, 120, () => !a.alive);
    const spin = t.spin;
    evs.push(...collect(f, 2));
    expect(evs.filter((e) => e.type === 'fire' && e.cause === 'repeat').length).toBe(stat(t, 'missile+gunner.surge'));
    expect(t.spin).toBeGreaterThanOrEqual(spin);
  });
});

describe('missile+cannon: Double Detonation', () => {
  const S6 = ['s:cannon/payload*3', 's:cannon/concussion'];

  test('gateway: a second explosion missile+cannon.delay later, cannon.payload of the hit within cannon.radius', () => {
    const f = fight(withShared('cannon.explosion', 'cannon.concussion'));
    const t = tower(f, 'missile', 8, { sec: 'cannon' });
    const a = foe(f, 5.5), b = foe(f, 5.0);
    const evs = collect(f, 60 * 3);
    const first = evs.find((e) => e.type === 'explosion' && e.name === 'missile.warhead')!;
    const second = evs.find((e) => e.type === 'explosion' && e.name === 'missile+cannon.double')!;
    expect(second.time - first.time).toBeCloseTo(stat(t, 'missile+cannon.delay'), 1);
    expect(second.r).toBeCloseTo(units(stat(t, 'cannon.radius')), 9);
    expect(near(second.amount, dmg(t) * stat(t, 'cannon.payload') / 100)).toBe(true);
    expect(hitsOf(evs, { enemy: a.id, cause: 'explosion', name: 'missile+cannon.double' }).length).toBeGreaterThan(0);  // the target too
    // the stun is the Cannon mastery's Concussion answering the explosion (its owner's mechanic, run here)
    const stuns = evs.filter((e) => e.type === 'stun' && Math.abs(e.time - second.time) < 1e-9);
    expect(stuns.some((s) => s.enemy === a.id) || stuns.some((s) => s.enemy === b.id)).toBe(true);
    expect(stat(t, 'cannon.concussion')).toBeCloseTo(0.2, 9);
  });

  test('Bursting Pods: pod missiles set off the second explosion too', () => {
    const f = fight();
    tower(f, 'missile', 14, { sec: 'cannon', nodes: ['p:missile/rapid-racks*3', 'p:missile/pod-missiles', ...S6, 'x:missile+cannon/bursting-pods'] });
    foe(f, 5.5); const b = foe(f, 2.5);
    const evs = collect(f, 60 * 2);
    expect(evs.some((e) => e.type === 'explosion' && e.name === 'missile+cannon.double' && Math.abs(e.x - b.x) < 1e-6)).toBe(true);
  });

  test('Overhead Detonation: everyone in the blast takes the same damage as the target', () => {
    const f = fight();
    const t = tower(f, 'missile', 40, { sec: 'cannon', nodes: [...P10, ...S6, 'x:missile+cannon/shock-front*2', 'x:missile+cannon/overhead-detonation'] });
    foe(f, 5.5); const b = foe(f, 5.0);
    const evs = collect(f, 60);
    const ex = evs.find((e) => e.type === 'explosion' && e.name === 'missile.warhead')!;
    expect(near(ex.amount, dmg(t))).toBe(true);
    expect(hitsOf(evs, { enemy: b.id, cause: 'explosion', name: 'missile.warhead' }).length).toBeGreaterThan(0);
  });

  test('Shockwave Warhead: the second explosion pushes enemies back missile+cannon.push', () => {
    const f = fight();
    const t = tower(f, 'missile', 40, { sec: 'cannon', nodes: [...P10, ...S6, 'x:missile+cannon/shock-front*2', 'x:missile+cannon/shockwave-warhead'] });
    const a = foe(f, 5.5);
    const evs = collect(f, 60 * 2);
    const push = evs.find((e) => e.type === 'push' && e.enemy === a.id)!;
    expect(push.amount).toBeCloseTo(units(stat(t, 'missile+cannon.push')), 9);
  });
});

describe('missile+railgun: Piercing Pursuit', () => {
  const S6 = ['s:railgun/penetrator-core*3', 's:railgun/hardened-tips'];

  test('gateway: pierces its target at full damage, pursues the next and explodes there, losing railgun.passLoss', () => {
    const f = fight();
    const t = tower(f, 'missile', 8, { sec: 'railgun' });
    const a = foe(f, 6.5), b = foe(f, 5.0);
    const evs = collect(f, 60 * 2);
    const hA = hitsOf(evs, { enemy: a.id, cause: 'attack' })[0];
    const hB = hitsOf(evs, { enemy: b.id, cause: 'attack' })[0];
    expect(hA.time).toBeLessThan(hB.time);
    const m = (h: FightEvent) => (h.type === 'crit' ? stat(t, 'critMult') : 1);
    expect(near(hA.amount, dmg(t) * m(hA))).toBe(true);
    expect(near(hB.amount, dmg(t) * m(hB) * (1 - stat(t, 'railgun.passLoss') / 100))).toBe(true);
    const ex = evs.find((e) => e.type === 'explosion')!;
    expect(ex.x).toBeCloseTo(b.x, 6);                    // the blast comes at the last enemy
  });

  test('Endless Pursuit: one missile pierces railgun.passes enemies in turn', () => {
    const f = fight();
    const t = tower(f, 'missile', 40, { sec: 'railgun', nodes: [...P10, ...S6, 'x:missile+railgun/hardened-nose*2', 'x:missile+railgun/endless-pursuit'] });
    const passes = stat(t, 'railgun.passes'), keep = 1 - stat(t, 'railgun.passLoss') / 100;
    expect(passes).toBeGreaterThanOrEqual(8);                // 1 + 2 (Hardened Nose) + 5 (Endless Pursuit)
    for (let k = 0; k < 10; k++) foe(f, 2.0 + 0.7 * k);
    const evs = collect(f, 60 * 4);
    const ratios = hitsOf(evs, { cause: 'attack' }).map((h) => h.amount / dmg(t) / (h.type === 'crit' ? stat(t, 'critMult') : 1));
    for (let k = 1; k <= passes; k++) expect(ratios.some((r) => near(r, Math.pow(keep, k), 1e-6))).toBe(true);
  });

  test('Rail Launch: pierces every enemy on the line to its target with no loss, no pursuit past it', () => {
    const f = fight();
    const t = tower(f, 'missile', 40, { sec: 'railgun', nodes: [...P10, ...S6, 'x:missile+railgun/hardened-nose*2', 'x:missile+railgun/rail-launch'] });
    const target = foe(f, 4.6), mid = foe(f, 4.5, { off: -1 }), side = foe(f, 3.0);
    const evs = collect(f, 60 * 2);
    const ratio = (h: FightEvent) => h.amount / dmg(t) / (h.type === 'crit' ? stat(t, 'critMult') : 1);
    const hm = hitsOf(evs, { enemy: mid.id, cause: 'attack' });
    const ht = hitsOf(evs, { enemy: target.id, cause: 'attack' });
    expect(hm.length).toBeGreaterThan(0);
    expect(ht.length).toBeGreaterThan(0);
    expect(near(ratio(hm[0]), 1)).toBe(true);
    expect(near(ratio(ht[0]), 1)).toBe(true);                // no damage lost on the way
    expect(evs.find((e) => e.type === 'explosion')!.x).toBeCloseTo(target.x, 6);
    expect(hitsOf(evs, { enemy: side.id, cause: 'attack' }).length).toBe(0);
  });

  test('Needle Pods: pods pierce and pursue like the main missile', () => {
    const f = fight();
    const t = tower(f, 'missile', 12, { sec: 'railgun', nodes: ['p:missile/rapid-racks*3', 'p:missile/pod-missiles', 's:railgun/penetrator-core', 'x:missile+railgun/needle-pods'] });
    foe(f, 6.5); foe(f, 3.7); const b = foe(f, 3.0);
    const evs = collect(f, 60 * 2);
    const want = stat(t, 'missile.podDamage') / 100 * (1 - stat(t, 'railgun.passLoss') / 100);
    const pods = hitsOf(evs, { enemy: b.id, cause: 'projectile' }).map((h) => h.amount / dmg(t) / (h.type === 'crit' ? stat(t, 'critMult') : 1));
    expect(pods.some((r) => near(r, want))).toBe(true);
  });
});

describe('missile+arc: Storm Carrier', () => {
  const S6 = ['s:arc/strong-current*2', 's:arc/static-build-up*2'];

  test('gateway: every missile+arc.sparkEvery in flight a spark at the nearest enemy, then arc.jumps jumps of arc.jumpShare', () => {
    const f = fight();
    const t = tower(f, 'missile', 8, { sec: 'arc' });
    const a = foe(f, 7.3), s = foe(f, 6.0), o = foe(f, 6.8);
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
    void a; void o;
  });

  test('Thunderhead: a spark every 0.2 s that jumps 2 more times', () => {
    const f = fight();
    const t = tower(f, 'missile', 40, { sec: 'arc', nodes: [...P10, ...S6, 'x:missile+arc/charged-fuel*2', 'x:missile+arc/thunderhead'] });
    expect(stat(t, 'missile+arc.sparkEvery')).toBeCloseTo(0.2, 9);
    for (const x of [6.1, 5.7, 5.3, 4.9, 4.5, 4.1, 3.7]) foe(f, x);
    const evs = collect(f, 30);
    const fire = evs.find((e) => e.type === 'fire')!;
    const sd = dmg(t) * stat(t, 'missile+arc.sparkDamage') / 100;
    const chain = hitsOf(evs, { cause: 'chain', name: 'missile+arc.storm' });
    const spark = chain.find((h) => near(h.amount, sd))!;
    expect(spark.time - fire.time).toBeCloseTo(0.2, 1);
    const jumps = chain.filter((h) => h.time === spark.time && h !== spark);
    expect(jumps.length).toBe(stat(t, 'arc.jumps'));
    for (const j of jumps) expect(near(j.amount, sd * stat(t, 'arc.jumpShare') / 100)).toBe(true);
    expect(stat(t, 'arc.jumps')).toBe(4);
  });

  test('Relay Warhead: no blast and no sparks; the impact jumps to missile+arc.relayJumps enemies for missile+arc.relayDamage', () => {
    const f = fight();
    const t = tower(f, 'missile', 40, { sec: 'arc', nodes: [...P10, ...S6, 'x:missile+arc/charged-fuel*2', 'x:missile+arc/relay-warhead'] });
    expect(t.sheet.has['missile.warhead']).toBeFalsy();
    expect(t.sheet.has['missile+arc.storm']).toBeFalsy();
    const a = foe(f, 6.5);
    for (const x of [5.8, 5.1, 4.4, 3.7, 3.0, 2.3]) foe(f, x);
    const evs = collect(f, 60);
    expect(evs.some((e) => e.type === 'explosion')).toBe(false);
    const impact = hitsOf(evs, { enemy: a.id, cause: 'attack' })[0];
    const chain = hitsOf(evs, { cause: 'chain' }).filter((h) => h.time === impact.time);
    expect(chain.length).toBe(stat(t, 'missile+arc.relayJumps'));
    for (const c of chain) expect(near(c.amount, dmg(t) * stat(t, 'missile+arc.relayDamage') / 100)).toBe(true);
  });
});

/** The spark's own hit on enemy e (cause chain, the zap: the first chain hit on it). */
function D(evs: FightEvent[], e: number, name: string): FightEvent[] { return hitsOf(evs, { enemy: e, cause: 'chain', name }); }

describe('missile+beam: Focused Warheads', () => {
  const S6 = ['s:beam/quick-lock*2', 's:beam/concentrate*2'];

  test('gateway: at full Lock missiles hit the locked target +missile+beam.lockDamage x beam.lockPower', () => {
    const f = fight(withShared('beam.lock'));
    const t = tower(f, 'missile', 8, { sec: 'beam' });
    const e = foe(f, 4.5);
    const evs = collect(f, 60 * 6);
    expect(t.lock).toBeGreaterThan(0.999);
    const hs = hitsOf(evs, { enemy: e.id, cause: 'attack', crit: false });
    expect(near(hs[0].amount, dmg(t))).toBe(true);
    expect(near(hs[hs.length - 1].amount, dmg(t) * (1 + stat(t, 'missile+beam.lockDamage') / 100 * stat(t, 'beam.lockPower') / 100))).toBe(true);
  });

  test('Lock Relay: when the locked target dies the Lock passes in full to the next', () => {
    const run = (relay: boolean) => {
      const f = fight(withShared('beam.lock'));
      const nodes = ['p:missile/target-optics*3', 'p:missile/pursuit-logic', 's:beam/quick-lock'];
      if (relay) nodes.push('x:missile+beam/lock-relay');
      const t = tower(f, 'missile', 12, { sec: 'beam', nodes, aim: 'near' });
      const a = foe(f, 4.5, { hp: dmg(t) * 20 }); foe(f, 6.5);
      collect(f, 60 * 20, () => !a.alive);
      f.step(); f.step();
      return t.lock;
    };
    expect(run(true)).toBeGreaterThan(0.99);
    expect(run(false)).toBeLessThan(0.1);
  });

  test('Superheated Warheads: at full Lock the blast deals +missile+beam.lockBlast x Lock strength to others', () => {
    const f = fight(withShared('beam.lock'));
    const t = tower(f, 'missile', 12, { sec: 'beam', nodes: ['p:missile/heavy-warhead*3', 'p:missile/blast-charge', 's:beam/quick-lock', 'x:missile+beam/superheated'] });
    foe(f, 4.5);
    const evs = collect(f, 60 * 6);
    const ex = evs.filter((e) => e.type === 'explosion' && e.name === 'missile.warhead');
    const splash = stat(t, 'missile.splash') / 100;
    expect(near(ex[0].amount, dmg(t) * splash)).toBe(true);
    expect(near(ex[ex.length - 1].amount, dmg(t) * Math.min(1, splash + stat(t, 'missile+beam.lockBlast') / 100 * stat(t, 'beam.lockPower') / 100))).toBe(true);
  });

  test('Solar Pursuit: missiles in flight beam the nearest enemy for missile+beam.flightBeam of their damage per second', () => {
    const f = fight(withShared('beam.lock'));
    const t = tower(f, 'missile', 40, { sec: 'beam', nodes: [...P10, ...S6, 'x:missile+beam/lens-charge*2', 'x:missile+beam/solar-pursuit'] });
    foe(f, 7.3); const s = foe(f, 6.0, { armor: 500 });
    let beams = 0;
    let rides = false;
    const evs = collect(f, 60, () => {
      const ls = f.links.filter((l) => l.look === 'missile+beam.solarPursuit');
      beams = Math.max(beams, ls.length);
      if (ls.some((l) => f.projectiles.some((p) => Math.hypot(p.x - l.x0, p.y - l.y0) < 0.3) && Math.hypot(l.x0 - t.x, l.y0 - t.y) > 0.3)) rides = true;
      return false;
    });
    expect(rides).toBe(true);                                // the beam's end rides on the missile
    expect(beams).toBeGreaterThan(0);
    const ticks = hitsOf(evs, { enemy: s.id, cause: 'link' });
    expect(ticks.length).toBeGreaterThan(0);
    expect(near(ticks[0].amount, dmg(t) * stat(t, 'missile+beam.flightBeam') / 100 * 0.25)).toBe(true);   // armour ignored
  });

  test('Thermal Execution: no blast; attached missiles burn missile+beam.burn per second and burn away armour', () => {
    const f = fight();                                      // no Lock here, so the lens stays out of the numbers
    const t = tower(f, 'missile', 40, { sec: 'beam', nodes: [...P10, ...S6, 'x:missile+beam/lens-charge*2', 'x:missile+beam/thermal-execution'] });
    expect(t.sheet.has['missile.warhead']).toBeFalsy();
    const e = foe(f, 4.5, { armor: 50 });
    const evs = collect(f, 60 * 6);
    expect(evs.some((x) => x.type === 'explosion')).toBe(false);
    const impacts = hitsOf(evs, { enemy: e.id, cause: 'attack' });
    const impact = impacts.find((h) => h.type === 'hit')!;
    const burns = hitsOf(evs, { enemy: e.id, cause: 'dot', name: 'missile+beam.thermalExecution' });
    const end = burns[burns.length - 1].time, time = stat(t, 'missile+beam.burnTime'), share = stat(t, 'missile+beam.burn') / 100;
    const want = impacts.reduce((s, h) => s + share * dmg(t) * Math.max(0, Math.min(time, end - h.time)), 0);
    // each attached missile burns (the core deals damage over time in 0.25 s steps: a stack is off by at most one)
    expect(near(burns.reduce((s, b) => s + b.amount, 0), want, 0.08)).toBe(true);
    const perStep = new Map<number, number>();
    for (const b of burns) perStep.set(b.time, (perStep.get(b.time) ?? 0) + b.amount);
    expect(Math.max(...perStep.values())).toBeGreaterThan(share * dmg(t) * 0.25 * 5);      // and the burns add up
    expect(e.status & ST_BURNING).toBeTruthy();                                            // ctx.dot sets the status
    const marks = evs.filter((x) => x.type === 'mark' && x.name === 'missile+beam.armorBurn').map((x) => x.amount);
    expect(marks[0]).toBeCloseTo(stat(t, 'missile+beam.armorBurn') / 100, 9);
    expect(Math.max(...marks)).toBeCloseTo(stat(t, 'missile+beam.armorBurnMax') / 100, 9);
    expect(impact.amount).toBeLessThan(dmg(t));                                            // armour, before it burns away
  });

  test('Orbital Strike: every missile+beam.strikeEvery-th impact calls a standing beam on the impact point', () => {
    const f = fight(withShared('beam.lock'));
    const t = tower(f, 'missile', 40, { sec: 'beam', nodes: [...P10, ...S6, 'x:missile+beam/lens-charge*2', 'x:missile+beam/orbital-strike'] });
    foe(f, 5.0); const n = foe(f, 4.5);
    let strikes = 0, r = 0;
    const evs = collect(f, 60 * 3, () => {
      const z = f.fields.filter((x) => x.look === 'missile+beam.orbitalStrike');
      strikes = Math.max(strikes, z.length); if (z[0]) r = z[0].r;
      return false;
    });
    const impacts = hitsOf(evs, { cause: 'attack' }).length;
    expect(strikes).toBeGreaterThan(0);
    expect(Math.floor(impacts / stat(t, 'missile+beam.strikeEvery'))).toBeGreaterThan(0);
    expect(r).toBeCloseTo(units(stat(t, 'missile+beam.strikeRadius')), 9);
    const z = hitsOf(evs, { enemy: n.id, cause: 'zone' });
    expect(z.length).toBeGreaterThan(0);
    expect(near(z[0].amount, dmg(t) * stat(t, 'missile+beam.strikeDamage') / 100 * 0.25, 1e-3)).toBe(true);
  });
});

/* ---------------------------------------------------------------- with every implementer's mechanics */

describe('with the whole registry', () => {
  const BUILDS: { name: string; sec?: WeaponId; nodes: string[] }[] = [
    { name: 'swarm', nodes: ['p:missile/rapid-racks*3', 'p:missile/spread-fire', 'p:missile/ripple-fire', 'p:missile/pod-missiles*2', 'p:missile/pod-racks', 'p:missile/swarm-launcher'] },
    { name: 'cruise', nodes: ['p:missile/heavy-warhead*3', 'p:missile/blast-charge*3', 'p:missile/long-flight*2', 'p:missile/extended-fuel', 'p:missile/penetrator', 'p:missile/shock-blast', 'p:missile/cruise-missile'] },
    { name: 'seeker', nodes: ['p:missile/target-optics*3', 'p:missile/pursuit-logic', 'p:missile/threat-sorting', 'p:missile/target-marking*2', 'p:missile/terminal-guidance', 'p:missile/seeker-battery'] },
    { name: 'hail', sec: 'gunner', nodes: [...P10_SWARM, 's:gunner/quick-cycle*3', 's:gunner/wind-up', 'x:missile+gunner/long-belt*2', 'x:missile+gunner/missile-hail'] },
    { name: 'surge', sec: 'gunner', nodes: [...P10_SWARM, 's:gunner/quick-cycle*3', 's:gunner/wind-up', 'x:missile+gunner/long-belt*2', 'x:missile+gunner/reload-surge'] },
    { name: 'shockwave', sec: 'cannon', nodes: [...P10_SWARM, 's:cannon/payload*3', 's:cannon/concussion', 'x:missile+cannon/bursting-pods', 'x:missile+cannon/shock-front', 'x:missile+cannon/shockwave-warhead'] },
    { name: 'endless', sec: 'railgun', nodes: [...P10_SWARM, 's:railgun/penetrator-core*3', 's:railgun/hardened-tips', 'x:missile+railgun/needle-pods', 'x:missile+railgun/sabot-casing', 'x:missile+railgun/endless-pursuit'] },
    { name: 'rail', sec: 'railgun', nodes: [...P10_SWARM, 's:railgun/penetrator-core*3', 's:railgun/hardened-tips', 'x:missile+railgun/needle-pods', 'x:missile+railgun/sabot-casing', 'x:missile+railgun/rail-launch'] },
    { name: 'thunderhead', sec: 'arc', nodes: [...P10_SWARM, 's:arc/strong-current*2', 's:arc/static-build-up*2', 'x:missile+arc/forked-sparks*2', 'x:missile+arc/thunderhead'] },
    { name: 'relay', sec: 'arc', nodes: [...P10_SWARM, 's:arc/strong-current*2', 's:arc/static-build-up*2', 'x:missile+arc/forked-sparks*2', 'x:missile+arc/relay-warhead'] },
    { name: 'solar', sec: 'beam', nodes: [...P10, 's:beam/quick-lock*2', 's:beam/concentrate*2', 'x:missile+beam/superheated*2', 'x:missile+beam/solar-pursuit'] },
    { name: 'thermal', sec: 'beam', nodes: [...P10, 's:beam/quick-lock*2', 's:beam/concentrate*2', 'x:missile+beam/superheated*2', 'x:missile+beam/thermal-execution'] },
    { name: 'orbital', sec: 'beam', nodes: [...P10, 's:beam/quick-lock*2', 's:beam/concentrate*2', 'x:missile+beam/superheated*2', 'x:missile+beam/orbital-strike'] },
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
