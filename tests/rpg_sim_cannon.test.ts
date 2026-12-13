// The Cannon's mechanics (src/rpg/sim/mechanics/cannon): the primary tree p:cannon (four lanes, three forms, three
// upgrades each), the Cannon as a second weapon (s:cannon: the explosions it adds) and the five pairings with the
// Cannon as primary (lane, two synergies, a bar each). Every tower is built through the model (buy, pickSecondary)
// and every number is read from its sheet or from the data.
//
// Stand-ins: the tests run the Cannon's mechanics only, plus tiny local stand-ins where a test needs another
// weapon's mechanic: the X+cannon gateways that SET OFF the Cannon's explosions (here they only flag shots
// EXPLOSIVE or call cannonExplosion), run under the id the other weapon's data grants, so the tests never load the
// real ones next to them.
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { coverage, createTestFight, defineMechanic, units, type FightEvent, type FightTest, type MechanicImpl, type TowerView } from '../src/rpg/sim';
import type { EnemyView } from '../src/rpg/sim/contract';
import { ST_EXPOSED, ST_LOCKED } from '../src/rpg/sim/contract';
import { MECHANICS } from '../src/rpg/sim/mechanics/cannon';
import { EXPLOSIVE, cannonExplosion, hitDamage } from '../src/rpg/sim/mechanics/cannon/shared';
import type { WeaponId } from '../src/rpg/contract';
import { PAIRS as ALL_PAIRS, WEAPONS } from '../src/rpg/data';
import { ALL_MECHANICS } from '../src/rpg/sim/mechanics';
import { PAIRS, WEAPON } from '../src/rpg/data/weapons/cannon';
import { TOUGH } from '../src/rpg/sim/rules';

/** A straight lane down column 4: an enemy at lane distance d stands at (4.5 - off, 0.5 + d). */
const LANE: [number, number][] = [[4, 0], [4, 13]];

function fight(extra: MechanicImpl<any>[] = [], seed = 7): FightTest {
  return createTestFight({ seed, mechanics: [...MECHANICS, ...extra], waypoints: LANE, startGold: 1e7 });
}
function tower(f: FightTest, weapon: WeaponId = 'cannon', c = 2, r = 8, level = 40): TowerView {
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
function foe(f: FightTest, d: number, o: { off?: number; hp?: number; kind?: Parameters<FightTest['spawn']>[0]; speed?: number } = {}): EnemyView {
  return f.spawn(o.kind ?? 'mite', { d, off: o.off ?? 0, hp: o.hp ?? 1e9, speed: o.speed ?? 0, armor: 0 });
}
function collect(f: FightTest, seconds: number): FightEvent[] {
  const out: FightEvent[] = [];
  for (let i = 0, n = Math.round(seconds * 60); i < n; i++) { f.step(); for (const e of f.drainEvents()) out.push({ ...e }); }
  return out;
}
/** The core's damage-over-time tick: every 15 ticks (0.25 s). */
const DOT_TICK = 15 / 60;
const S = (t: TowerView, id: string): number => t.sheet.stats[id] ?? 0;
/** A node's mod value from the data (rank counted from 1, default its last), so tests never hardcode a balance
 *  number. */
function modOf(nodeId: string, stat: string, rank?: number): number {
  const all = [...WEAPON.primary, ...WEAPON.secondary.nodes, ...PAIRS.flatMap((p) => p.nodes)];
  const n = all.find((x) => x.id === nodeId);
  const m = n?.ranks[(rank ?? n.ranks.length) - 1]?.mods?.find((x) => x.stat === stat);
  if (!m) throw new Error(`no ${stat} on ${nodeId} rank ${rank}`);
  return m.value;
}
/** A stat's base from the Cannon's data. */
function baseOf(stat: string): number {
  const all = [...WEAPON.stats, ...WEAPON.secondary.stats, ...PAIRS.flatMap((p) => p.stats)];
  return all.find((x) => x.id === stat)!.base ?? 0;
}
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));
/** A hit's amount is `base` or `base` x crit multiplier. */
const plainOrCrit = (t: TowerView, amount: number, base: number) => near(amount, base) || near(amount, base * S(t, 'critMult'));
const of = (evs: FightEvent[], type: FightEvent['type'], name?: string) => evs.filter((e) => e.type === type && (name === undefined || e.name === name));
const hitsOn = (evs: FightEvent[], e: EnemyView, cause?: string) => evs.filter((x) => (x.type === 'hit' || x.type === 'crit') && x.enemy === e.id && (!cause || x.cause === cause));
/** n ranks of a node. */
const times = (n: number, id: string): string[] => Array.from({ length: n }, () => id);

/* The forms (each works on a tower that bought nothing else). */
const HEAVY = 'p:cannon/heavy-artillery';
const CLUSTER = 'p:cannon/cluster-cannon';
const SIEGE = 'p:cannon/siege-cannon';

/* ====================================================================================================== */

describe('coverage', () => {
  test('every cannon.* and cannon+* mechanic is implemented; every Cannon stat is read', () => {
    const dir = join(import.meta.dir, '../src/rpg/sim/mechanics/cannon');
    const sources = readdirSync(dir).filter((n) => n.endsWith('.ts')).map((n) => readFileSync(join(dir, n), 'utf8'));
    const cov = coverage(MECHANICS, sources);
    const mine = cov.mechanics.filter((m) => m.id.startsWith('cannon.') || m.id.startsWith('cannon+'));
    expect(mine.length).toBe(WEAPON.mechanics.length + WEAPON.secondary.mechanics.length + PAIRS.reduce((s, p) => s + p.mechanics.length, 0));
    expect(mine.filter((m) => !m.implemented).map((m) => m.id)).toEqual([]);
    expect(cov.unknown).toEqual([]);
    const ours = new Set([...WEAPON.stats, ...WEAPON.secondary.stats, ...PAIRS.flatMap((p) => p.stats)].map((s) => s.id));
    expect(cov.unreadStats.filter((s) => ours.has(s))).toEqual([]);
  });
});

/* ====================================================================================================== */

describe('p:cannon: the blast and the lanes', () => {
  test('cannon.blast: every OTHER enemy within the blast radius takes blast% of the shell; the target takes the shell', () => {
    const f = fight();
    const t = tower(f);
    const tg = foe(f, 8), a = foe(f, 7.5), b = foe(f, 7.2), out = foe(f, 6.5);
    const evs = collect(f, 1);
    const ex = of(evs, 'explosion', 'cannon.blast');
    expect(ex.length).toBeGreaterThan(0);
    const dmg = S(t, 'damage');
    expect(ex[0].amount).toBeCloseTo(dmg * S(t, 'cannon.blast') / 100, 6);
    expect(ex[0].r).toBeCloseTo(units(S(t, 'cannon.blastRadius')), 6);
    expect(Math.hypot(ex[0].x - tg.x, ex[0].y - tg.y)).toBeLessThan(0.05);   // a still target: the shell lands on it
    expect(plainOrCrit(t, hitsOn(evs, tg, 'attack')[0].amount, dmg)).toBe(true);
    expect(hitsOn(evs, tg, 'explosion').length).toBe(0);
    for (const e of [a, b]) expect(hitsOn(evs, e, 'explosion')[0].amount).toBeCloseTo(ex[0].amount, 6);
    expect(hitsOn(evs, out).length).toBe(0);
  });

  test('cannon.blast: a target that speeds up slips out, and the blast lands behind it', () => {
    const f = fight();
    tower(f, 'cannon', 2, 6);
    const run = f.spawn('runner', { d: 6, hp: 1e9, speed: 0.2, armor: 0 });
    f.step();                                             // the shell leaves, led for a slow walk
    (run as unknown as { speed: number }).speed = 6;                 // then it sprints
    const evs = collect(f, 1);
    const ex = of(evs, 'explosion', 'cannon.blast')[0];
    expect(ex).toBeDefined();
    expect(hitsOn(evs, run, 'attack').length).toBe(0);
    expect(run.y - ex.y).toBeGreaterThan(1);
  });

  test('Speed, Power, Reach: each step is the whole effect of its rank, read from the data', () => {
    const f = fight();
    const t = tower(f);
    const before = { rate: S(t, 'rate'), damage: S(t, 'damage'), range: S(t, 'range') };
    buy(f, t, ...times(3, 'p:cannon/speed'), ...times(2, 'p:cannon/power'), ...times(4, 'p:cannon/reach'));
    expect(S(t, 'rate')).toBeCloseTo(before.rate * (1 + modOf('p:cannon/speed', 'rate', 3) / 100), 6);
    // damage also grows with the level (a pct of its own): the lanes' pcts add to it; on the Cannon (a slow gun)
    // each Speed step is half fire rate, half damage (ENEMIES_BUILD.md "The six guns")
    const base = WEAPON.base.damage;
    expect(modOf('p:cannon/speed', 'damage', 3)).toBe(modOf('p:cannon/speed', 'rate', 3));
    expect(S(t, 'damage')).toBeCloseTo(base * (before.damage / base + modOf('p:cannon/power', 'damage', 2) / 100 + modOf('p:cannon/speed', 'damage', 3) / 100), 6);
    expect(S(t, 'range')).toBeCloseTo(before.range * (1 + modOf('p:cannon/reach', 'range', 4) / 100), 6);
  });

  test('Spread: a bigger blast that catches enemies the plain blast misses', () => {
    const f = fight();
    const t = tower(f);
    const r0 = S(t, 'cannon.blastRadius');
    buy(f, t, ...times(10, 'p:cannon/spread'));
    expect(S(t, 'cannon.blastRadius')).toBeCloseTo(r0 * (1 + modOf('p:cannon/spread', 'cannon.blastRadius') / 100), 6);
    foe(f, 8);
    const edge = foe(f, 8 - (units(r0) + units(S(t, 'cannon.blastRadius'))) / 2 - 0.3);   // beyond the plain blast, inside the wide one
    const evs = collect(f, 1);
    const ex = of(evs, 'explosion', 'cannon.blast')[0];
    expect(ex.r).toBeCloseTo(units(S(t, 'cannon.blastRadius')), 6);
    expect(hitsOn(evs, edge, 'explosion').length).toBeGreaterThan(0);
  });
});

describe('p:cannon: Heavy Artillery and its upgrades', () => {
  test('Heavy Artillery alone: one huge shell, a wide blast that stuns everything in it (Shockwave granted)', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, HEAVY);
    expect(t.sheet.has['cannon.shockwave']).toBe(true);
    const stun = modOf(HEAVY, 'cannon.stagger');
    expect(S(t, 'cannon.stagger')).toBeCloseTo(stun, 6);
    const tg = foe(f, 8), a = foe(f, 7.0);
    const evs = collect(f, 1.5);
    expect(of(evs, 'fire')[0].name).toBe('cannon.heavyArtillery');
    expect(of(evs, 'explosion', 'cannon.blast')[0].r).toBeCloseTo(units(S(t, 'cannon.blastRadius')), 6);
    for (const e of [tg, a]) expect(of(evs, 'stun').find((x) => x.enemy === e.id)?.amount).toBeCloseTo(stun, 6);
  });

  test('Heavy Artillery: the impact deals shellHit% of the damage and ignores armour; the blast ignores it too', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, HEAVY);
    expect(S(t, 'cannon.shellHit')).toBeGreaterThan(100);
    const armor = 50;
    const tg = f.spawn('brute', { d: 8, hp: 1e9, speed: 0, armor });
    const side = f.spawn('brute', { d: 7.4, hp: 1e9, speed: 0, armor });
    const evs = collect(f, 1.5);
    expect(plainOrCrit(t, hitsOn(evs, tg, 'attack')[0].amount, S(t, 'damage') * S(t, 'cannon.shellHit') / 100)).toBe(true);
    const blast = of(evs, 'explosion', 'cannon.blast')[0];
    expect(blast.amount).toBeCloseTo(S(t, 'damage') * S(t, 'cannon.blast') / 100, 6);   // the blast is a share of Damage, not of the impact
    expect(hitsOn(evs, side, 'explosion').find((x) => x.name === 'cannon.blast')!.amount).toBeCloseTo(blast.amount, 6);
  });

  test('Heavy Artillery (Dead Zone): enemies closer than cannon.minRange are never targeted', () => {
    const f = fight();
    const t = tower(f, 'cannon', 3, 8);
    buy(f, t, HEAVY);
    expect(t.sheet.has['cannon.deadZone']).toBe(true);
    const close = foe(f, 8.2), far = foe(f, 5.8);      // 'first' would pick the close one
    const min = units(S(t, 'cannon.minRange'));
    expect(Math.hypot(close.x - t.x, close.y - t.y)).toBeLessThan(min);
    expect(Math.hypot(far.x - t.x, far.y - t.y)).toBeGreaterThan(min);
    const evs = collect(f, 1);
    expect(t.target).toBe(far.id);
    expect(of(evs, 'fire').every((x) => Math.hypot(x.x1 - far.x, x.y1 - far.y) < 0.01)).toBe(true);
  });

  test('Shockwave: the blast stun grows by the upgrade\'s step', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, HEAVY, 'p:cannon/shockwave', 'p:cannon/shockwave');
    const stun = modOf(HEAVY, 'cannon.stagger') + modOf('p:cannon/shockwave', 'cannon.stagger', 2);
    expect(S(t, 'cannon.stagger')).toBeCloseTo(stun, 6);
    const a = foe(f, 7.4);
    foe(f, 8);
    const evs = collect(f, 1.5);
    expect(of(evs, 'stun').find((x) => x.enemy === a.id)?.amount).toBeCloseTo(stun, 6);
  });

  test('Aftershock: 0.6 s later the ground blasts again, same radius, aftershock% of the blast', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, HEAVY, 'p:cannon/aftershock');
    expect(S(t, 'cannon.aftershock')).toBe(modOf('p:cannon/aftershock', 'cannon.aftershock', 1));
    const tg = foe(f, 8);
    foe(f, 7.4);
    const evs = collect(f, 2);
    const b = of(evs, 'explosion', 'cannon.blast')[0], a = of(evs, 'explosion', 'cannon.aftershock')[0];
    expect(a.amount).toBeCloseTo(b.amount * S(t, 'cannon.aftershock') / 100, 6);
    expect(a.r).toBeCloseTo(b.r, 6);
    expect(a.time - b.time).toBeCloseTo(S(t, 'cannon.aftershockDelay'), 1);
    expect(hitsOn(evs, tg, 'explosion').some((x) => x.name === 'cannon.aftershock')).toBe(true);   // the ground spares nobody
  });

  test('Recoil Blast: the blast pushes the target and the enemies in it back by cannon.knock', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, HEAVY, 'p:cannon/recoil-blast', 'p:cannon/recoil-blast');
    expect(S(t, 'cannon.knock')).toBe(modOf('p:cannon/recoil-blast', 'cannon.knock', 2));
    const tg = foe(f, 8), a = foe(f, 7.4);
    const evs = collect(f, 1);
    for (const e of [tg, a]) expect(of(evs, 'push').find((x) => x.enemy === e.id)?.amount).toBeCloseTo(units(S(t, 'cannon.knock')), 6);
    expect(tg.d).toBeCloseTo(8 - units(S(t, 'cannon.knock')), 6);
  });
});

describe('p:cannon: Cluster Cannon and its upgrades', () => {
  test('Cluster Cannon alone: its own bomblets, one on each enemy around the impact, the rest on the ground', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, CLUSTER);
    const n = S(t, 'cannon.bomblets');
    expect(n).toBe(modOf(CLUSTER, 'cannon.bomblets'));
    const group = [foe(f, 8), foe(f, 7.6), foe(f, 7.2), foe(f, 8.0, { off: 0.6 })];
    expect(n).toBeGreaterThan(group.length);
    const evs = collect(f, 3);
    const blasts = of(evs, 'explosion', 'cannon.blast');
    const bombs = of(evs, 'explosion', 'cannon.bomblets');
    expect(bombs.length).toBeGreaterThanOrEqual(n * (blasts.length - 2));
    expect(bombs.length).toBeLessThanOrEqual(n * blasts.length);
    for (const b of bombs) {
      expect(b.amount).toBeCloseTo(S(t, 'damage') * S(t, 'cannon.bombletDamage') / 100, 6);
      expect(b.r).toBeCloseTo(units(S(t, 'cannon.bombletRadius')), 6);
    }
    // per shell: every enemy gets one bomblet, the others land on the ground (none on an enemy twice)
    const onEnemy = bombs.filter((b) => Math.min(...group.map((g) => Math.hypot(g.x - b.x, g.y - b.y))) < 0.05);
    expect(onEnemy.length).toBeGreaterThanOrEqual(group.length * (blasts.length - 2));
    expect(onEnemy.length).toBeLessThanOrEqual(group.length * blasts.length);
    expect(bombs.length - onEnemy.length).toBeGreaterThan(0);
    // the airburst: one 'effect' event named cannon.clusterCannon per blast, where the shell breaks apart
    const air = of(evs, 'effect', 'cannon.clusterCannon');
    expect(air.length).toBe(blasts.length);
    for (let k = 0; k < air.length; k++) {
      expect(Math.hypot(air[k].x - blasts[k].x, air[k].y - blasts[k].y)).toBeLessThan(1e-6);
      expect(air[k].tower).toBe(t.id);
      expect(air[k].r).toBeCloseTo(units(S(t, 'cannon.scatter')), 6);
    }
  });

  test('Cluster Cannon: a lone enemy takes the shell\'s impact (shellHit%) and a single bomblet per shell', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, CLUSTER);
    expect(S(t, 'cannon.shellHit')).toBeLessThan(100);
    const boss = foe(f, 8);
    const evs = collect(f, 3);
    const shells = hitsOn(evs, boss, 'attack');
    expect(shells.length).toBeGreaterThan(1);
    for (const h of shells) expect(plainOrCrit(t, h.amount, S(t, 'damage') * S(t, 'cannon.shellHit') / 100)).toBe(true);
    const landed = of(evs, 'explosion', 'cannon.blast').length;
    expect(hitsOn(evs, boss, 'projectile').length).toBeLessThanOrEqual(landed);
    expect(hitsOn(evs, boss, 'projectile').length).toBeGreaterThanOrEqual(landed - 1);
    expect(of(evs, 'explosion', 'cannon.blast')[0].amount).toBeCloseTo(S(t, 'damage') * S(t, 'cannon.blast') / 100, 6);
  });

  test('Packed Casing and Bomblet Charge: more bomblets, harder bomblets', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, CLUSTER);
    const n = S(t, 'cannon.bomblets'), d = S(t, 'cannon.bombletDamage');
    buy(f, t, ...times(3, 'p:cannon/extra-bomblets'), ...times(2, 'p:cannon/bomblet-charge'));
    expect(S(t, 'cannon.bomblets')).toBe(n + modOf('p:cannon/extra-bomblets', 'cannon.bomblets', 3));
    expect(S(t, 'cannon.bombletDamage')).toBeCloseTo(d + modOf('p:cannon/bomblet-charge', 'cannon.bombletDamage', 2), 6);
  });

  test('Second Breakup: resplit% of bomblets split into two of half damage', () => {
    const f = fight([], 3);
    const t = tower(f);
    buy(f, t, CLUSTER, 'p:cannon/second-breakup', 'p:cannon/second-breakup');
    expect(S(t, 'cannon.resplit')).toBe(modOf('p:cannon/second-breakup', 'cannon.resplit', 2));
    foe(f, 8);
    const evs = collect(f, 30);
    const blasts = of(evs, 'explosion', 'cannon.blast').length;
    const bombs = of(evs, 'explosion', 'cannon.bomblets');
    const full = S(t, 'damage') * S(t, 'cannon.bombletDamage') / 100;
    const halves = bombs.filter((b) => near(b.amount, full / 2)).length;
    const whole = bombs.filter((b) => near(b.amount, full)).length;
    expect(halves + whole).toBe(bombs.length);
    expect(halves % 2).toBe(0);                           // two halves per split bomblet (none still in flight at the end, nearly)
    const perShell = bombs.length / blasts;               // n x (1 + resplit)
    const want = S(t, 'cannon.bomblets') * (1 + S(t, 'cannon.resplit') / 100);
    expect(perShell).toBeGreaterThan(want * 0.85);
    expect(perShell).toBeLessThan(want * 1.15);
  });
});

describe('p:cannon: Siege Cannon and its upgrades', () => {
  test('Siege Cannon alone: long range, and Plunging Fire (granted) pays plunge% per range unit beyond plungeFree', () => {
    const f = fight();
    const t = tower(f, 'cannon', 2, 4);
    const before = S(t, 'range');
    buy(f, t, SIEGE);
    expect(t.sheet.has['cannon.plunge']).toBe(true);
    expect(S(t, 'cannon.plunge')).toBeCloseTo(modOf(SIEGE, 'cannon.plunge'), 6);
    expect(S(t, 'range')).toBeCloseTo(before * modOf(SIEGE, 'range'), 6);
    const tg = foe(f, 9);                                 // far down the lane, just in range
    const flown = Math.hypot(tg.x - t.x, tg.y - t.y) / units(1);
    expect(flown).toBeGreaterThan(S(t, 'cannon.plungeFree'));
    const evs = collect(f, 2);
    expect(of(evs, 'fire')[0].name).toBe('cannon.siegeCannon');
    const want = S(t, 'damage') * (1 + S(t, 'cannon.plunge') / 100 * (flown - S(t, 'cannon.plungeFree')));
    expect(plainOrCrit(t, hitsOn(evs, tg, 'attack')[0].amount, want)).toBe(true);
    // the blast is a share of the heavier shell
    expect(of(evs, 'explosion', 'cannon.blast')[0].amount).toBeCloseTo(want * S(t, 'cannon.blast') / 100, 6);
  });

  test('Plunging Fire (upgrade): more per range unit', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, SIEGE, ...times(3, 'p:cannon/plunging-fire'));
    expect(S(t, 'cannon.plunge')).toBeCloseTo(modOf(SIEGE, 'cannon.plunge') + modOf('p:cannon/plunging-fire', 'cannon.plunge', 3), 6);
  });

  test('Armour Crack: each shell adds a stack of +crack% damage taken from every tower, up to crackStacks; they fade', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, SIEGE, ...times(3, 'p:cannon/armour-crack'));
    const per = S(t, 'cannon.crack') / 100, most = S(t, 'cannon.crackStacks');
    expect(S(t, 'cannon.crack')).toBe(modOf('p:cannon/armour-crack', 'cannon.crack', 3));
    const tg = foe(f, 8);
    const evs = collect(f, 7);
    const marks = of(evs, 'mark', 'cannon.crack').map((x) => x.amount);
    expect(marks[0]).toBeCloseTo(per, 6);
    expect(marks[1]).toBeCloseTo(2 * per, 6);
    expect(Math.max(...marks)).toBeCloseTo(most * per, 6);
    // every tower: a plain gunner's bullets take the crack too
    const g = tower(f, 'gunner', 6, 8, 1);
    const gd = S(g, 'damage');
    const bullets = hitsOn(collect(f, 0.5), tg, 'attack').filter((x) => x.tower === g.id);
    expect(bullets.some((x) => plainOrCrit(g, x.amount, gd * (1 + most * per)))).toBe(true);
    f.sell(t.id); f.sell(g.id);
    collect(f, S(t, 'cannon.crackTime') + 0.2);
    expect(tg.status & ST_EXPOSED).toBe(0);
  });

  test('Giant Killer: tough enemies (a boss, or TOUGH x the wave\'s Grunt health) take +giant% from every hit; others do not, whatever their tier', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, SIEGE, ...times(3, 'p:cannon/giant-killer'));
    expect(S(t, 'cannon.giant')).toBe(modOf('p:cannon/giant-killer', 'cannon.giant', 3));
    // the rank text names the threshold from the rules
    expect(WEAPON.primary.find((n) => n.id === 'p:cannon/giant-killer')!.ranks[0].text).toContain(`${TOUGH}x a Grunt's health`);
    const grunt = fight().spawn('grunt', { wave: 100, speed: 0 }).maxHp;   // the wave's Grunt health, measured apart
    f.setTargeting(t.id, 'first');
    const big = f.spawn('grunt', { d: 8, wave: 100, hp: 1e9, speed: 0, armor: 0 });   // 8 range units away: no plunge bonus
    // an Elite of a Grunt's size, next to it: caught by the blast, not tough
    const elite = f.spawn('grunt', { d: 7.7, wave: 100, hp: (TOUGH - 0.5) * grunt, speed: 0, armor: 0, tier: 'elite' });
    expect(big.tough).toBe(true);
    expect(elite.tough).toBe(false);
    const evs = collect(f, 1.5);
    expect(plainOrCrit(t, hitsOn(evs, big, 'attack')[0].amount, S(t, 'damage') * (1 + S(t, 'cannon.giant') / 100))).toBe(true);
    expect(hitsOn(evs, elite, 'explosion')[0].amount).toBeCloseTo(S(t, 'damage') * S(t, 'cannon.blast') / 100, 6);
  });
});

/* ====================================================================================================== */
/* s:cannon on other primaries: the explosions the Cannon adds as a second weapon                           */
/* ====================================================================================================== */

/** The mechanic a pairing x:<w>+cannon switches on in its gateway (the other owners' data), or undefined. */
const setterId = (w: WeaponId): string | undefined => ALL_PAIRS[`${w}+cannon` as keyof typeof ALL_PAIRS]?.gateway.grants?.find((g) => g.startsWith(`${w}+cannon.`));

/** A stand-in under that id: an explosive round on every shot (the EXPLOSIVE flag), or, for a missile, an explosion
 *  of every hit through cannonExplosion(). */
function setter(w: WeaponId, id: string): MechanicImpl<any> {
  if (w === 'missile') {
    return defineMechanic({ id, makes: 'explosion', hooks: { hit(ctx, hit) { cannonExplosion(ctx, hit.x, hit.y, hitDamage(hit), hit.enemy); } } });
  }
  return defineMechanic({ id, hooks: { fire(ctx, shot) { ctx.flag(shot, EXPLOSIVE); } } });
}
const PRIMARIES = (['gunner', 'missile', 'arc'] as const).filter((w) => setterId(w));

describe('s:cannon on other primaries', () => {
  test('the gateway is the whole secondary tree and switches the explosions on', () => {
    expect(WEAPON.secondary.nodes.map((n) => n.id)).toEqual(['s:cannon/gateway']);
    expect(WEAPON.secondary.nodes[0].grants).toContain('cannon.explosion');
    expect(PRIMARIES.length).toBeGreaterThan(0);
  });

  for (const w of PRIMARIES) {
    test(`${w}: cannon.explosion deals payload% of the hit within cannon.radius, sparing the enemy that set it off`, () => {
      const f = fight([setter(w, setterId(w)!)]);
      const t = tower(f, w);
      second(f, t, 'cannon');
      const tg = foe(f, 8), a = foe(f, 7.4), out = foe(f, 6.4);
      const evs = collect(f, 1.5);
      const ex = of(evs, 'explosion', 'cannon.explosion');
      expect(ex.length).toBeGreaterThan(0);
      const hits = hitsOn(evs, tg, 'attack');
      for (const x of ex) expect(hits.some((h) => near(x.amount, h.amount * S(t, 'cannon.payload') / 100))).toBe(true);
      expect(ex[0].r).toBeCloseTo(units(S(t, 'cannon.radius')), 6);
      expect(hitsOn(evs, a, 'explosion').length).toBeGreaterThan(0);
      expect(hitsOn(evs, tg, 'explosion').length).toBe(0);
      expect(hitsOn(evs, out, 'explosion').length).toBe(0);
    });

    test(`${w}: cannon.explosion: one attack sets off at most cannon.perAttack added explosions`, () => {
      // a stand-in setter that explodes at every enemy within 3 tiles of the hit, all from one attack
      const many = defineMechanic({
        id: setterId(w)!, makes: 'explosion',
        hooks: { hit(ctx, hit) { for (const e of ctx.near(hit.x, hit.y, 3)) cannonExplosion(ctx, e.x, e.y, hitDamage(hit), e); } },
      });
      const f = fight([many]);
      const t = tower(f, w);
      second(f, t, 'cannon');
      for (let k = 0; k < 10; k++) foe(f, 8 - k * 0.15, { off: (k % 3 - 1) * 0.2 });
      const evs = collect(f, 0.6);
      const first = of(evs, 'explosion', 'cannon.explosion');
      expect(first.length).toBeGreaterThan(0);
      const t0 = first[0].time;
      expect(first.filter((x) => Math.abs(x.time - t0) < 0.02).length).toBe(S(t, 'cannon.perAttack'));
    });
  }
});

/* ====================================================================================================== */
/* pairings: the gateway, the lane, two synergies (each bought alone at level 40) and their bars             */
/* ====================================================================================================== */

function pair(w: WeaponId, nodes: string[] = [], extra: MechanicImpl<any>[] = [], c = 2, r = 8) {
  const f = fight(extra);
  const t = tower(f, 'cannon', c, r);
  second(f, t, w);
  buy(f, t, ...nodes);
  return { f, t };
}

describe('the pairings\' shape', () => {
  test('every pairing is named "<adds> Shells" and has a lane, two synergies and a bar each', () => {
    for (const p of PAIRS) {
      expect(p.name.endsWith(` ${WEAPON.noun}`)).toBe(true);
      expect(p.nodes.length).toBe(5);
      expect(p.nodes.filter((n) => n.kind === 'hybridKeystone').length).toBe(2);
      expect(p.nodes.filter((n) => n.role === 'bar').length).toBe(2);
    }
  });
});

describe('cannon+beam: Lock-on Shells', () => {
  const LANCE = 'x:cannon+beam/lance-emitters';
  const MELT = 'x:cannon+beam/meltdown';

  test('gateway: burns emitter% of the shell per second; at full Lock (beam.lockTime) it burns +lockBurn% x lockPower', () => {
    const { f, t } = pair('beam');
    const tg = foe(f, 8);
    const evs = collect(f, 6);
    const dots = hitsOn(evs, tg, 'dot').filter((x) => x.name === 'cannon+beam.emitter');
    const base = S(t, 'damage') * S(t, 'cannon+beam.emitter') / 100;
    const full = base * (1 + S(t, 'cannon+beam.lockBurn') / 100 * S(t, 'beam.lockPower') / 100);
    const dt = dots[1].time - dots[0].time;                // the core's burn tick
    expect(dots[0].amount).toBeCloseTo(base * dt, 4);
    const t0 = dots[0].time;
    expect(dots.filter((x) => x.time > t0 + S(t, 'beam.lockTime') + 0.3).every((x) => near(x.amount, full * dt, 1e-4))).toBe(true);
    expect(dots.filter((x) => x.time < t0 + S(t, 'beam.lockTime') - 0.3).every((x) => near(x.amount, base * dt, 1e-4))).toBe(true);
    expect(tg.status & ST_LOCKED).toBeTruthy();
  });

  test('lane: more burn at full Lock', () => {
    const { f, t } = pair('beam');
    const before = S(t, 'cannon+beam.lockBurn');
    buy(f, t, ...times(3, 'x:cannon+beam/lane'));
    expect(S(t, 'cannon+beam.lockBurn')).toBeCloseTo(before + modOf('x:cannon+beam/lane', 'cannon+beam.lockBurn', 3), 6);
  });

  test('Lance Emitters (synergy, with its bar): each emitter also burns the nearest other enemy at the same rate', () => {
    const { f, t } = pair('beam', [LANCE]);
    const tg = foe(f, 8), a = foe(f, 7.3);
    foe(f, 5.5);
    const evs = collect(f, 1.5);
    const base = S(t, 'damage') * S(t, 'cannon+beam.emitter') / 100;
    expect(hitsOn(evs, tg, 'dot').filter((x) => x.name === 'cannon+beam.emitter')[0].amount).toBeCloseTo(base * DOT_TICK, 4);
    const lance = hitsOn(evs, a, 'dot').filter((x) => x.name === 'cannon+beam.lance');
    expect(lance.length).toBeGreaterThan(0);
    expect(lance[0].amount).toBeCloseTo(base * DOT_TICK, 4);
    expect(of(evs, 'explosion', 'cannon.blast')[0].amount).toBeCloseTo(S(t, 'damage') * S(t, 'cannon.blast') / 100, 6);
    const burn = S(t, 'cannon+beam.emitter');
    buy(f, t, ...times(2, 'x:cannon+beam/lance-heat'));
    expect(S(t, 'cannon+beam.emitter')).toBeCloseTo(burn * (1 + modOf('x:cannon+beam/lance-heat', 'cannon+beam.emitter', 2) / 100), 6);
  });

  test('Meltdown (synergy): an enemy with an emitter that dies explodes for meltdown% of the burn left', () => {
    const { f, t } = pair('beam', [MELT]);
    expect(S(t, 'cannon+beam.meltdown')).toBe(modOf(MELT, 'cannon+beam.meltdown'));
    const tg = foe(f, 8);
    const a = foe(f, 7.3);
    collect(f, 0.9);
    (tg as { hp: number }).hp = 1;                        // the next burn tick kills it
    const evs = collect(f, 0.3);
    const m = of(evs, 'explosion', 'cannon+beam.meltdown');
    expect(m.length).toBe(1);
    const base = S(t, 'damage') * S(t, 'cannon+beam.emitter') / 100;
    const most = base * (1 + S(t, 'cannon+beam.lockBurn') / 100 * S(t, 'beam.lockPower') / 100) * S(t, 'cannon+beam.emitterTime');
    expect(m[0].amount).toBeGreaterThan(0.5 * base * S(t, 'cannon+beam.meltdown') / 100);
    expect(m[0].amount).toBeLessThanOrEqual(most * S(t, 'cannon+beam.meltdown') / 100 + 1e-6);
    expect(hitsOn(evs, a, 'explosion').some((x) => x.name === 'cannon+beam.meltdown')).toBe(true);
  });

  test('Meltdown (synergy, with its bar): a new shell that renews the emitter makes it melt down first, on its enemy too', () => {
    const { f, t } = pair('beam', [MELT, ...times(2, 'x:cannon+beam/hot-meltdown')]);
    expect(S(t, 'cannon+beam.meltdown')).toBe(modOf(MELT, 'cannon+beam.meltdown') + modOf('x:cannon+beam/hot-meltdown', 'cannon+beam.meltdown', 2));
    const tg = foe(f, 8);
    const evs = collect(f, 4);
    const shells = hitsOn(evs, tg, 'attack');
    expect(shells.length).toBeGreaterThanOrEqual(2);
    const m = of(evs, 'explosion', 'cannon+beam.meltdown');
    expect(m.length).toBe(shells.length - 1);             // every shell after the first renews the emitter
    expect(hitsOn(evs, tg, 'explosion').filter((x) => x.name === 'cannon+beam.meltdown').length).toBe(m.length);
    const base = S(t, 'damage') * S(t, 'cannon+beam.emitter') / 100;
    const full = base * (1 + S(t, 'cannon+beam.lockBurn') / 100 * S(t, 'beam.lockPower') / 100);
    for (const x of m) {
      expect(x.amount).toBeGreaterThan(0);
      expect(x.amount).toBeLessThanOrEqual(full * S(t, 'cannon+beam.emitterTime') * S(t, 'cannon+beam.meltdown') / 100 + 1e-6);
    }
  });
});

describe('cannon+arc: Charged Shells', () => {
  /** target at 8, one inside the blast, three outside it at 1.4, 1.6 and 2.3 tiles. */
  const layout = (f: FightTest) => ({ tg: foe(f, 8), inside: foe(f, 7.5), o1: foe(f, 6.6), o2: foe(f, 6.4), far: foe(f, 5.7) });
  const STORM = 'x:cannon+arc/storm-front';
  const CAP = 'x:cannon+arc/capacitor-shell';

  test('gateway: every blast throws arcs at arc.jumps enemies outside it within arc.jumpRange, jumpShare% of the shell', () => {
    const { f, t } = pair('arc');
    const L = layout(f);
    const evs = collect(f, 1);
    const blast = of(evs, 'explosion', 'cannon.blast')[0];
    const arcs = of(evs, 'chain', 'cannon+arc.shrapnel').filter((x) => x.time === blast.time);
    expect(arcs.length).toBe(S(t, 'arc.jumps'));
    expect(arcs.map((x) => x.enemy).sort()).toEqual([L.o1.id, L.o2.id].sort());
    for (const a of arcs) expect(a.amount).toBeCloseTo(S(t, 'damage') * S(t, 'arc.jumpShare') / 100, 6);
    expect(hitsOn(evs, L.inside, 'chain').length).toBe(0);
    expect(hitsOn(evs, L.far).length).toBe(0);
  });

  test('gateway charge: the shell\'s target and the chargeTargets nearest enemies in the blast gain charge, nobody else in it', () => {
    const { f, t } = pair('arc');
    const per = S(t, 'arc.chargePerHit');
    const most = S(t, 'cannon+arc.chargeTargets');
    foe(f, 8);
    const inside = [7.75, 7.6, 7.45, 7.3, 7.15].map((d) => foe(f, d));
    expect(inside.length).toBeGreaterThan(most);
    let n = 0;
    while (!of(collect(f, 1 / 60), 'explosion', 'cannon.blast').length && n++ < 120);   // up to the first blast
    collect(f, 2 / 60);                                   // the enemy views take the charge at the end of a tick
    const charged = inside.filter((e) => e.charge > 0);
    expect(charged.length).toBe(most);
    expect(charged.map((e) => e.id)).toEqual(inside.slice(0, most).map((e) => e.id));   // the nearest
    for (const e of charged) expect(e.charge).toBeCloseTo(per / S(t, 'arc.chargeMax'), 6);
  });

  test('lane: arcs hit harder', () => {
    const { f, t } = pair('arc');
    const before = S(t, 'arc.jumpShare');
    buy(f, t, ...times(2, 'x:cannon+arc/lane'));
    expect(S(t, 'arc.jumpShare')).toBeCloseTo(before + modOf('x:cannon+arc/lane', 'arc.jumpShare', 2), 6);
  });

  test('Storm Front (synergy, with its bar): each arc jumps on stormJumps times, losing stormLoss% per jump', () => {
    const { f, t } = pair('arc', [STORM, 'x:cannon+arc/steady-storm']);
    const jumps = S(t, 'cannon+arc.stormJumps');
    expect(jumps).toBe(modOf(STORM, 'cannon+arc.stormJumps'));
    expect(S(t, 'cannon+arc.stormLoss')).toBeCloseTo(baseOf('cannon+arc.stormLoss') + modOf('x:cannon+arc/steady-storm', 'cannon+arc.stormLoss', 1), 6);
    for (const d of [8, 6.6, 6.0, 5.4, 4.8, 4.2, 3.6]) foe(f, d);
    const evs = collect(f, 1);
    const A = S(t, 'damage') * S(t, 'arc.jumpShare') / 100;
    const loss = S(t, 'cannon+arc.stormLoss') / 100;
    const storm = of(evs, 'chain', 'cannon+arc.stormFront');
    expect(storm.length).toBeGreaterThanOrEqual(jumps);
    const steps = Array.from({ length: jumps }, (_, k) => 1 - (k + 1) * loss);   // linear: the k-th jump deals 1 - k x loss
    const amounts = storm.map((x) => x.amount / A);
    for (const v of amounts) expect(steps.some((w) => near(v, w))).toBe(true);
    expect(amounts.some((v) => near(v, steps[jumps - 1]))).toBe(true);
  });

  test('Capacitor Shell (synergy, with its bar): only every capEvery-th shell throws arcs, more of them and harder', () => {
    const { f, t } = pair('arc', [CAP]);
    foe(f, 8);
    for (let k = 0; k < 10; k++) foe(f, 6.72 - k * 0.08, { off: (k % 3 - 1) * 0.25 });
    const evs = collect(f, 8);
    const blasts = of(evs, 'explosion', 'cannon.blast');
    const arcs = of(evs, 'chain', 'cannon+arc.shrapnel');
    const at = [...new Set(arcs.map((x) => x.time))];
    const every = S(t, 'cannon+arc.capEvery');
    expect(at.length).toBe(Math.floor(blasts.length / every));
    expect(arcs.filter((x) => x.time === at[0]).length).toBe(S(t, 'arc.jumps'));
    expect(arcs[0].amount).toBeCloseTo(S(t, 'damage') * S(t, 'arc.jumpShare') / 100, 6);
    const g = pair('arc').t;
    expect(S(t, 'arc.jumps')).toBe(Math.floor(S(g, 'arc.jumps') * modOf(CAP, 'arc.jumps')));
    expect(S(t, 'arc.jumpShare')).toBeCloseTo(S(g, 'arc.jumpShare') + modOf(CAP, 'arc.jumpShare'), 6);
    const share = S(t, 'arc.jumpShare');
    buy(f, t, ...times(3, 'x:cannon+arc/capacitor-charge'));
    expect(S(t, 'arc.jumpShare')).toBeCloseTo(share + modOf('x:cannon+arc/capacitor-charge', 'arc.jumpShare', 3), 6);
  });
});

describe('cannon+gunner: Rapid Shells', () => {
  const ROLL = 'x:cannon+gunner/rolling-barrage';
  const HAMMER = 'x:cannon+gunner/hammer-cycle';
  /** A shell's amount is base x (1 + windUp x spin) for some spin in [0, 1], plain or crit. */
  const grown = (t: TowerView, amount: number, base: number) => {
    const w = S(t, 'gunner.windUp') / 100;
    const ok = (b: number) => amount >= b * (1 - 1e-6) && amount <= b * (1 + w) * (1 + 1e-6);
    return ok(base) || ok(base * S(t, 'critMult'));
  };

  test('gateway: salvos of 2 shells at the gun\'s own rate, never a faster stream; the lane raises the growth', () => {
    const { f, t } = pair('gunner');
    expect(t.sheet.has['cannon+gunner.loader']).toBe(true);
    expect(t.sheet.has['gunner.windUp']).toBeUndefined();     // the Gunner's wind-up would raise the fire rate
    const gate = PAIRS.find((p) => p.id === 'cannon+gunner')!.gateway.mods!;
    expect(S(t, 'cannon+gunner.salvo')).toBe(baseOf('cannon+gunner.salvo') + gate.find((m) => m.stat === 'cannon+gunner.salvo')!.value);
    expect(S(t, 'cannon+gunner.salvo')).toBe(2);
    expect(S(t, 'cannon+gunner.salvoDamage')).toBeCloseTo(baseOf('cannon+gunner.salvoDamage') * gate.find((m) => m.stat === 'cannon+gunner.salvoDamage')!.value, 6);
    const before = S(t, 'gunner.windUp');
    buy(f, t, ...times(4, 'x:cannon+gunner/lane'));
    expect(S(t, 'gunner.windUp')).toBeCloseTo(before + modOf('x:cannon+gunner/lane', 'gunner.windUp', 4), 6);
    const tg = foe(f, 8);
    const T = 10;
    const fires = of(collect(f, T), 'fire');
    const attacks = fires.filter((x) => x.cause === 'attack'), repeats = fires.filter((x) => x.cause === 'repeat');
    expect(Math.abs(attacks.length - S(t, 'rate') * T)).toBeLessThanOrEqual(1.5);
    expect(repeats.length).toBeGreaterThanOrEqual(attacks.length - 1);
    expect(repeats.length).toBeLessThanOrEqual(attacks.length);
    expect(repeats.every((x) => Math.hypot(x.x1 - tg.x, x.y1 - tg.y) < 0.01)).toBe(true);
    expect(repeats[0].time - attacks[0].time).toBeCloseTo(0.12, 1);
  });

  test('gateway: every shell carries salvoDamage% of the damage, growing with the wind-up to +windUp%, not the rate', () => {
    const { f, t } = pair('gunner');
    const tg = foe(f, 8);
    const evs = collect(f, 8);
    const hits = hitsOn(evs, tg).filter((x) => x.cause === 'attack' || x.cause === 'repeat');
    const base = S(t, 'damage') * S(t, 'cannon+gunner.salvoDamage') / 100;
    expect(hits.length).toBeGreaterThan(6);
    for (const h of hits) expect(grown(t, h.amount, base)).toBe(true);
    const plain = hits.filter((h) => !(h.type === 'crit'));
    // the last plain shells are at full wind-up
    expect(plain[plain.length - 1].amount).toBeCloseTo(base * (1 + S(t, 'gunner.windUp') / 100), 4);
    expect(plain[0].amount).toBeLessThan(plain[plain.length - 1].amount);
  });

  test('Rolling Barrage (synergy): a third shell, each harder, at the same attack rate (worth = rate x damage kept)', () => {
    const { f, t } = pair('gunner', [ROLL]);
    const g = pair('gunner').t;
    expect(S(t, 'cannon+gunner.salvo')).toBe(S(g, 'cannon+gunner.salvo') + modOf(ROLL, 'cannon+gunner.salvo'));
    expect(S(t, 'cannon+gunner.salvoDamage')).toBeCloseTo(S(g, 'cannon+gunner.salvoDamage') * modOf(ROLL, 'cannon+gunner.salvoDamage'), 6);
    expect(S(t, 'rate')).toBeCloseTo(S(g, 'rate'), 9);
    // worth: was 3 shells x 50% x fire rate x2.6; now 3 shells x 130% at the band's rate
    expect(S(t, 'cannon+gunner.salvo') * S(t, 'cannon+gunner.salvoDamage') / 100).toBeCloseTo(3 * 0.5 * 2.6, 6);
    foe(f, 8);
    const T = 6;
    const fires = of(collect(f, T), 'fire');
    const attacks = fires.filter((x) => x.cause === 'attack'), repeats = fires.filter((x) => x.cause === 'repeat');
    expect(Math.abs(attacks.length - S(t, 'rate') * T)).toBeLessThanOrEqual(1.5);
    const salvo = S(t, 'cannon+gunner.salvo');
    expect(repeats.length).toBeGreaterThanOrEqual((salvo - 1) * (attacks.length - 1));
    expect(repeats.length).toBeLessThanOrEqual((salvo - 1) * attacks.length);
  });

  test('Rolling Barrage: the salvo rolls back along the path, each next shell on the next enemy behind', () => {
    const { f, t } = pair('gunner', [ROLL]);
    const salvo = S(t, 'cannon+gunner.salvo');
    const lead = foe(f, 8);
    const behind = [7.7, 7.4, 7.1].map((d) => foe(f, d));   // within twice the blast radius of the lead
    expect(Math.hypot(behind[salvo - 2].x - lead.x, behind[salvo - 2].y - lead.y)).toBeLessThan(2 * units(S(t, 'cannon.blastRadius')));
    const evs = collect(f, 1.5);
    const fires = of(evs, 'fire');
    const first = fires.findIndex((x) => x.cause === 'attack');
    const at = (x: FightEvent) => [lead, ...behind].findIndex((e) => Math.hypot(e.x - x.x1, e.y - x.y1) < 0.01);
    expect(at(fires[first])).toBe(0);
    const reps = fires.filter((x) => x.cause === 'repeat').slice(0, salvo - 1);
    expect(reps.map(at)).toEqual(behind.slice(0, salvo - 1).map((_, i) => i + 1));
  });

  test('Rolling Barrage: a hidden enemy behind the target is never aimed at, but the blasts still hit it', () => {
    const { f, t } = pair('gunner', [ROLL]);
    const lead = foe(f, 8);
    const ghost = f.spawn('phantom', { d: 7.7, off: 0, hp: 1e9, speed: 0, armor: 0 });
    const next = foe(f, 7.4);
    collect(f, 3.1);                                   // the cloak: 3 s seen, then 2 s hidden
    expect(f.enemy(ghost.id)?.hidden).toBe(1);
    const evs = collect(f, 1.8);
    const reps = of(evs, 'fire').filter((x) => x.cause === 'repeat');
    expect(reps.length).toBeGreaterThan(0);
    const on = (e: EnemyView, x: FightEvent) => Math.hypot(e.x - x.x1, e.y - x.y1) < 0.01;
    expect(reps.some((x) => on(ghost, x))).toBe(false);
    expect(reps.some((x) => on(next, x))).toBe(true);
    expect(hitsOn(evs, ghost, 'explosion').length).toBeGreaterThan(0);
    void lead; void t;
  });

  test('Rolling Barrage bar: every shell of a salvo carries salvoDamage% of the damage', () => {
    const { f, t } = pair('gunner', [ROLL, ...times(3, 'x:cannon+gunner/salvo-power')]);
    const g = pair('gunner', [ROLL]).t;
    // the bar adds points to the share before the gateway's and the synergy's factors
    const base = baseOf('cannon+gunner.salvoDamage');
    expect(S(t, 'cannon+gunner.salvoDamage') / S(g, 'cannon+gunner.salvoDamage')).toBeCloseTo((base + modOf('x:cannon+gunner/salvo-power', 'cannon+gunner.salvoDamage', 3)) / base, 6);
    const tg = foe(f, 8);
    const hits = hitsOn(collect(f, 4), tg).filter((x) => x.cause === 'attack' || x.cause === 'repeat');
    expect(hits.length).toBeGreaterThan(3);
    for (const h of hits) expect(grown(t, h.amount, S(t, 'damage') * S(t, 'cannon+gunner.salvoDamage') / 100)).toBe(true);
  });

  test('Hammer Cycle (synergy, with its bar): every gunner.nth-th shell hits for hammerMult x countPower and blasts twice as wide', () => {
    const { f, t } = pair('gunner', [HAMMER, 'x:cannon+gunner/heavier-hammer']);
    expect(S(t, 'cannon+gunner.hammerMult')).toBeCloseTo(modOf(HAMMER, 'cannon+gunner.hammerMult') + modOf('x:cannon+gunner/heavier-hammer', 'cannon+gunner.hammerMult', 1), 6);
    const nth = S(t, 'gunner.nth');
    const tg = foe(f, 8);
    const evs = collect(f, nth / S(t, 'rate') + 2);
    const fires = of(evs, 'fire');
    expect(fires[nth - 1].name).toBe('cannon+gunner.hammer');
    expect(fires.slice(0, nth - 1).every((x) => x.name !== 'cannon+gunner.hammer')).toBe(true);
    const hits = hitsOn(evs, tg).filter((x) => x.cause === 'attack' || x.cause === 'repeat');
    const share = S(t, 'cannon+gunner.salvoDamage') / 100;
    const mult = S(t, 'cannon+gunner.hammerMult') * S(t, 'gunner.countPower') / 100;
    expect(grown(t, hits[nth - 1].amount, S(t, 'damage') * share * mult)).toBe(true);
    expect(grown(t, hits[nth - 2].amount, S(t, 'damage') * share)).toBe(true);
    const blasts = of(evs, 'explosion', 'cannon.blast');
    expect(blasts[nth - 1].r).toBeCloseTo(S(t, 'cannon+gunner.hammerRadius') * blasts[nth - 2].r, 6);
  });
});

describe('cannon+missile: Homing Shells', () => {
  const STALKER = 'x:cannon+missile/stalker-shell';
  const SWARM = 'x:cannon+missile/shell-swarm';

  test('gateway: a shell whose target dies first turns to another enemy within missile.seekReach and explodes on it', () => {
    const { f, t } = pair('missile');
    const a = foe(f, 8, { hp: 100 }), b = foe(f, 7.6);
    const rail = f.place('railgun', 6, 9);                // a plain railgun kills a while the shell flies
    if (!rail.ok) throw new Error(rail.reason);
    const evs = collect(f, 1.2);
    expect(a.alive).toBe(false);
    expect(of(evs, 'kill').find((x) => x.enemy === a.id)?.tower).toBe(rail.tower.id);
    const onB = hitsOn(evs, b, 'attack').filter((x) => x.tower === t.id);
    expect(onB.length).toBeGreaterThan(0);
    const blast = of(evs, 'explosion', 'cannon.blast')[0];
    expect(Math.hypot(blast.x - b.x, blast.y - b.y)).toBeLessThan(0.1);
  });

  test('lane: range and re-targets up', () => {
    const { f, t } = pair('missile');
    const range = S(t, 'range'), redirects = S(t, 'missile.redirects');
    buy(f, t, ...times(2, 'x:cannon+missile/lane'));
    expect(S(t, 'missile.redirects')).toBe(redirects + modOf('x:cannon+missile/lane', 'missile.redirects', 2));
    expect(S(t, 'range')).toBeGreaterThan(range);
  });

  test('Shell Swarm (synergy, with its bar): each shell splits into cannon+missile.split guided shells at different enemies', () => {
    const { f, t } = pair('missile', [SWARM, 'x:cannon+missile/swarm-charge']);
    const split = S(t, 'cannon+missile.split');
    expect(split).toBe(baseOf('cannon+missile.split') + modOf(SWARM, 'cannon+missile.split'));
    const es = Array.from({ length: split }, (_, k) => foe(f, 8.4 - k));
    const evs = collect(f, 0.2);
    const fires = of(evs, 'fire');
    expect(fires.filter((x) => x.cause === 'attack').length).toBe(1);
    expect(fires.filter((x) => x.cause === 'repeat').length).toBe(split - 1);
    const aimed = new Set(fires.map((x) => es.findIndex((e) => Math.hypot(e.x - x.x1, e.y - x.y1) < 0.01)));
    expect(aimed.size).toBe(split);
    expect(aimed.has(-1)).toBe(false);
    // each shell carries swarmDamage% of the damage (the bar raises it)
    const share = S(t, 'cannon+missile.swarmDamage') / 100;
    expect(share).toBeCloseTo(baseOf('cannon+missile.swarmDamage') / 100 * modOf(SWARM, 'cannon+missile.swarmDamage') * (1 + modOf('x:cannon+missile/swarm-charge', 'cannon+missile.swarmDamage', 1) / 100), 6);
    const hits = of(collect(f, 1.5), 'hit').filter((x) => x.cause === 'attack' || x.cause === 'repeat');
    expect(hits.length).toBeGreaterThan(0);
    for (const h of hits) expect(plainOrCrit(t, h.amount, S(t, 'damage') * share)).toBe(true);
  });

  test('Stalker Shell (synergy, with its bar): every shell that lands bounces on, killed or not, with missile.carryDamage% each time', () => {
    const { f, t } = pair('missile', [STALKER]);
    expect(t.sheet.has['cannon+missile.stalker']).toBe(true);
    expect(S(t, 'missile.carryOn')).toBe(modOf(STALKER, 'missile.carryOn'));
    const carry = S(t, 'missile.carryDamage');
    buy(f, t, ...times(2, 'x:cannon+missile/hard-bounce'));
    expect(S(t, 'missile.carryDamage')).toBeCloseTo(carry + modOf('x:cannon+missile/hard-bounce', 'missile.carryDamage', 2), 6);
    const a = foe(f, 8), b = foe(f, 6.1), c = foe(f, 4.2);    // tough: nobody dies
    const evs = collect(f, 2.5);
    const blasts = of(evs, 'explosion', 'cannon.blast');
    const first = blasts[0].amount;
    const share = S(t, 'missile.carryDamage') / 100;
    const at = (e: EnemyView) => blasts.filter((x) => Math.hypot(x.x - e.x, x.y - e.y) < 0.1).map((x) => x.amount / first);
    expect(at(a)[0]).toBeCloseTo(1, 6);
    expect(at(b).some((v) => near(v, share))).toBe(true);
    expect(at(c).some((v) => near(v, share * share))).toBe(true);
    expect([a, b, c].every((e) => e.alive)).toBe(true);
  });
});

describe('cannon+railgun: Piercing Shells', () => {
  /** three enemies in a row on the line from the tower at (2.5, 8.5). */
  const row = (f: FightTest) => [foe(f, 8.0), foe(f, 7.99, { off: -0.6 }), foe(f, 7.98, { off: -1.2 })];
  const TUNNEL = 'x:cannon+railgun/tunnel-shell';
  const BREACH = 'x:cannon+railgun/breaching-charge';

  test('gateway: shells pierce railgun.passes enemies (passLoss% less each) and explode at the last one', () => {
    const { f, t } = pair('railgun');
    const [a, b, c] = row(f);
    const evs = collect(f, 0.1);
    const dmg = S(t, 'damage');
    expect(plainOrCrit(t, hitsOn(evs, a, 'attack')[0].amount, dmg)).toBe(true);
    expect(plainOrCrit(t, hitsOn(evs, b, 'attack')[0].amount, dmg * (1 - S(t, 'railgun.passLoss') / 100))).toBe(true);
    expect(hitsOn(evs, c, 'attack').length).toBe(0);
    const blast = of(evs, 'explosion', 'cannon.blast')[0];
    expect(Math.hypot(blast.x - b.x, blast.y - b.y)).toBeLessThan(0.01);
  });

  test('lane: less damage lost per enemy pierced', () => {
    const { f, t } = pair('railgun');
    const loss = S(t, 'railgun.passLoss');
    buy(f, t, ...times(3, 'x:cannon+railgun/lane'));
    expect(S(t, 'railgun.passLoss')).toBeCloseTo(loss + modOf('x:cannon+railgun/lane', 'railgun.passLoss', 3), 6);
  });

  test('Tunnel Shell (synergy, with its bar): pierces everything without loss; each enemy pierced explodes later with tunnelBlast% of the blast', () => {
    const { f, t } = pair('railgun', [TUNNEL, ...times(2, 'x:cannon+railgun/tunnel-charge')]);
    expect(S(t, 'cannon+railgun.tunnelBlast')).toBe(baseOf('cannon+railgun.tunnelBlast') + modOf('x:cannon+railgun/tunnel-charge', 'cannon+railgun.tunnelBlast', 2));
    const es = row(f);
    const evs = collect(f, 0.6);
    const dmg = S(t, 'damage');
    for (const e of es) expect(plainOrCrit(t, hitsOn(evs, e, 'attack')[0].amount, dmg)).toBe(true);
    const fire = of(evs, 'fire')[0];
    const tun = of(evs, 'explosion', 'cannon+railgun.tunnel');
    expect(tun.length).toBe(3);
    for (const x of tun) {
      expect(x.time - fire.time).toBeCloseTo(S(t, 'cannon+railgun.tunnelDelay'), 1);
      expect(x.amount).toBeCloseTo(dmg * S(t, 'cannon.blast') / 100 * S(t, 'cannon+railgun.tunnelBlast') / 100, 6);
    }
    expect(of(evs, 'explosion', 'cannon.blast').length).toBe(0);
  });

  test('Breaching Charge (synergy, with its bar): no pierce; the target takes innerBlast% of the blast; the blast is thrown forward', () => {
    const { f, t } = pair('railgun', [BREACH, 'x:cannon+railgun/deep-charge']);
    expect(t.sheet.has['cannon+railgun.pierce']).toBeFalsy();
    expect(S(t, 'cannon+railgun.innerBlast')).toBe(modOf(BREACH, 'cannon+railgun.innerBlast') + modOf('x:cannon+railgun/deep-charge', 'cannon+railgun.innerBlast', 1));
    const [a, b] = row(f);
    const evs = collect(f, 1);
    expect(hitsOn(evs, b, 'attack').length).toBe(0);
    const blast = of(evs, 'explosion', 'cannon.blast')[0];
    const inner = hitsOn(evs, a, 'explosion').filter((x) => x.name === 'cannon+railgun.breach');
    expect(inner[0].amount).toBeCloseTo(blast.amount * S(t, 'cannon+railgun.innerBlast') / 100, 6);
    expect(Math.hypot(blast.x - a.x, blast.y - a.y)).toBeCloseTo(blast.r, 2);
    expect(Math.hypot(blast.x - t.x, blast.y - t.y)).toBeGreaterThan(Math.hypot(a.x - t.x, a.y - t.y));
  });
});

/* ====================================================================================================== */
/* The rhythm (ENEMIES_BUILD.md "The six guns"; src/rpg/model/band.ts)                                    */
/* ====================================================================================================== */

describe('p:cannon: the rhythm band', () => {
  const band = WEAPON.band!;
  const heavyBand = WEAPON.primary.find((n) => n.id === HEAVY)!.band!;

  test('level 1: 0.8 shells a second of 480, range 4 tiles: twice the damage of a shell of before at about half the rate', () => {
    const f = fight();
    const t = tower(f, 'cannon', 2, 8, 1);
    expect(S(t, 'rate')).toBeCloseTo(0.8, 9);
    expect(S(t, 'damage')).toBeCloseTo(480, 9);
    expect(units(S(t, 'range'))).toBeCloseTo(4, 9);
    expect(band).toEqual({ min: 0.8, max: 1.2 });
  });

  test('the Speed lane full takes the plain Cannon to the top of its band, and no further', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, ...times(10, 'p:cannon/speed'));
    expect(S(t, 'rate')).toBeCloseTo(band.max, 9);
    expect(t.sheet.lines.find((l) => l.id === 'rate')!.text).not.toMatch(/fastest/);
  });

  test('Heavy Artillery fires in its own, slower band; Speed full takes it to 0.75', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, HEAVY);
    expect(S(t, 'rate')).toBeCloseTo(heavyBand.min, 9);
    buy(f, t, ...times(10, 'p:cannon/speed'));
    expect(S(t, 'rate')).toBeCloseTo(heavyBand.max, 9);
    expect(S(t, 'armourPen')).toBe(1);
  });

  test('Cluster Cannon with Speed full: the fire rate beyond 1.2 becomes damage per shell, and the sheet says so', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, CLUSTER, ...times(10, 'p:cannon/speed'));
    const bought = S(t, 'rate.bought');
    expect(bought).toBeGreaterThan(band.max);
    expect(S(t, 'rate')).toBeCloseTo(band.max, 9);
    const line = t.sheet.lines.find((l) => l.id === 'rate')!.text;
    expect(line).toContain(`${Math.round((bought / band.max - 1) * 100)}% damage per shot`);
  });

  test('in the fight a live fire-rate boost cannot break the band: five times the rate fires at the top of the band, the rest is damage per shell', () => {
    const blast = MECHANICS.find((m) => m.id === 'cannon.blast')!;
    const fast = { ...blast, hooks: { ...blast.hooks, modify(_ctx: unknown, lv: { rate: number }) { lv.rate *= 5; } } } as MechanicImpl<any>;
    const f = createTestFight({ seed: 7, mechanics: [fast, ...MECHANICS.filter((m) => m.id !== 'cannon.blast')], waypoints: LANE, startGold: 1e7 });
    const t = tower(f);
    const tg = foe(f, 8);
    const T = 10;
    const evs = collect(f, T);
    const attacks = of(evs, 'fire').filter((x) => x.cause === 'attack' && x.tower === t.id);
    expect(attacks.length / T).toBeLessThanOrEqual(band.max + 0.1);
    expect(attacks.length / T).toBeGreaterThanOrEqual(band.max - 0.1);
    const want = S(t, 'damage') * (S(t, 'rate') * 5) / band.max;
    for (const h of hitsOn(evs, tg, 'attack')) expect(plainOrCrit(t, h.amount, want)).toBe(true);
  });
});

/* ====================================================================================================== */

describe('cannon+plasma: Plasma Shells (with the Plasma mastery owner\'s plasma.lend, which pays the lent fields)', () => {
  const LEND = ALL_MECHANICS.filter((m) => m.id === 'plasma.lend');
  const CRATER = 'x:cannon+plasma/crater-field';
  const MOLTEN = 'x:cannon+plasma/molten-core';
  /** A base of the Cannon's data or of Plasma's lent stats (the second weapon's tree). */
  const baseAny = (stat: string): number => [...WEAPONS.plasma.secondary.stats, ...WEAPON.stats, ...PAIRS.flatMap((p) => p.stats)].find((x) => x.id === stat)?.base ?? WEAPON.base[stat] ?? 0;
  const setup = (...nodes: string[]) => {
    const f = fight(LEND);
    const t = tower(f);
    second(f, t, 'plasma');
    buy(f, t, ...nodes);
    return { f, t };
  };
  const fieldHits = (evs: FightEvent[], e: EnemyView, name: string) => hitsOn(evs, e, 'zone').filter((h) => h.name === name);

  test('gateway: every blast leaves a crater field as wide as the blast for lendTime, lendShare of the shell a second, x2.5 to shields', () => {
    const { f, t } = setup();
    expect(t.sheet.has['cannon+plasma.crater']).toBe(true);
    expect(t.sheet.has['plasma.lend']).toBe(true);
    foe(f, 8);
    const by = foe(f, 7.7);
    const sh = f.spawn('mite', { d: 8.2, off: 0, hp: 1e9, speed: 0, armor: 0, shield: 1e12 });
    const r = units(S(t, 'cannon.blastRadius')) * S(t, 'cannon+plasma.width') / 100;
    let laid = 0;
    const evs: FightEvent[] = [];
    for (let i = 0; i < 60 * 4; i++) {
      f.step();
      for (const e of f.drainEvents()) evs.push({ ...e });
      for (const z of f.fields) if (z.look === 'cannon+plasma.crater') {
        laid++;
        expect(z.r).toBeCloseTo(r, 9);
        expect(z.until - z.born).toBeCloseTo(S(t, 'plasma.lendTime'), 6);
        // in the crater: where a shell's blast went off
        expect(of(evs, 'explosion', 'cannon.blast').some((x) => Math.hypot(z.x - x.x, z.y - x.y) < 1e-6)).toBe(true);
      }
    }
    expect(laid).toBeGreaterThan(0);
    expect(S(t, 'cannon+plasma.width')).toBe(baseAny('cannon+plasma.width'));
    expect(S(t, 'plasma.lendShare')).toBe(baseAny('plasma.lendShare'));
    const tick = S(t, 'damage') * S(t, 'plasma.lendShare') / 100 * DOT_TICK;
    const fh = fieldHits(evs, by, 'cannon+plasma.crater');
    expect(fh.length).toBeGreaterThan(3);
    for (const h of fh) expect(h.amount).toBeCloseTo(tick, 6);
    // one field's damage per enemy per quarter second, however many craters overlap (the stacking rule)
    expect(new Set(fh.map((h) => h.time)).size).toBe(fh.length);
    // against a shield: x lendShield, whatever the Cannon's own x1
    const fs = fieldHits(evs, sh, 'cannon+plasma.crater');
    expect(fs.length).toBeGreaterThan(0);
    for (const h of fs) expect(h.amount).toBeCloseTo(tick * S(t, 'plasma.lendShield'), 6);
  });

  test('lane: the crater field grows by its steps, read from the data', () => {
    for (let r = 1; r <= 5; r++) {
      const { t } = setup(...times(r, 'x:cannon+plasma/lane'));
      expect(S(t, 'plasma.lendShare')).toBe(baseAny('plasma.lendShare') + modOf('x:cannon+plasma/lane', 'plasma.lendShare', r));
    }
    const { f, t } = setup(...times(5, 'x:cannon+plasma/lane'));
    foe(f, 8);
    const by = foe(f, 7.7);
    const fh = fieldHits(collect(f, 3), by, 'cannon+plasma.crater');
    expect(fh.length).toBeGreaterThan(0);
    for (const h of fh) expect(h.amount).toBeCloseTo(S(t, 'damage') * S(t, 'plasma.lendShare') / 100 * DOT_TICK, 6);
  });

  test('Crater Field: craters last longer and are wider, the blast is weaker; its bar makes them hotter', () => {
    const { f, t } = setup(CRATER, ...times(2, 'x:cannon+plasma/deep-craters'));
    expect(S(t, 'plasma.lendTime')).toBeCloseTo(baseAny('plasma.lendTime') + modOf(CRATER, 'plasma.lendTime'), 9);
    expect(S(t, 'cannon+plasma.width')).toBeCloseTo(baseAny('cannon+plasma.width') * (1 + modOf(CRATER, 'cannon+plasma.width') / 100), 9);
    expect(S(t, 'cannon.blast')).toBeCloseTo(WEAPON.base['cannon.blast'] * modOf(CRATER, 'cannon.blast'), 9);
    expect(S(t, 'plasma.lendShare')).toBe(baseAny('plasma.lendShare') + modOf('x:cannon+plasma/deep-craters', 'plasma.lendShare', 2));
    foe(f, 8);
    let seen = 0;
    for (let i = 0; i < 60 * 3; i++) {
      f.step(); f.drainEvents();
      for (const z of f.fields) if (z.look === 'cannon+plasma.crater') {
        seen++;
        expect(z.r).toBeCloseTo(units(S(t, 'cannon.blastRadius')) * S(t, 'cannon+plasma.width') / 100, 9);
        expect(z.until - z.born).toBeCloseTo(S(t, 'plasma.lendTime'), 6);
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  test('Molten Core: a shell that lands on an enemy leaves its field riding on it for coreTime at coreStrength; its bar adds strength', () => {
    const { f, t } = setup(MOLTEN, ...times(5, 'x:cannon+plasma/molten-heat'));
    expect(t.sheet.has['cannon+plasma.molten']).toBe(true);
    expect(S(t, 'cannon.blastRadius')).toBeCloseTo(WEAPON.base['cannon.blastRadius'] * modOf(MOLTEN, 'cannon.blastRadius'), 9);
    expect(S(t, 'cannon+plasma.coreStrength')).toBeCloseTo(baseAny('cannon+plasma.coreStrength') + modOf('x:cannon+plasma/molten-heat', 'cannon+plasma.coreStrength', 5), 9);
    const tg = foe(f, 7, { speed: 0.3 });
    const evs: FightEvent[] = [];
    let rode = 0;
    for (let i = 0; i < 60 * 4; i++) {
      f.step();
      for (const e of f.drainEvents()) evs.push({ ...e });
      for (const z of f.fields) {
        expect(z.look).not.toBe('cannon+plasma.crater');
        if (z.look !== 'cannon+plasma.molten' || f.time >= z.until) continue;
        rode++;
        expect(Math.hypot(z.x - tg.x, z.y - tg.y)).toBeLessThan(1e-6);
        expect(z.until - z.born).toBeCloseTo(S(t, 'cannon+plasma.coreTime'), 6);
        expect(z.r).toBeCloseTo(units(S(t, 'cannon.blastRadius')) * S(t, 'cannon+plasma.width') / 100, 9);
      }
    }
    expect(rode).toBeGreaterThan(0);
    const fh = fieldHits(evs, tg, 'cannon+plasma.molten');
    expect(fh.length).toBeGreaterThan(3);
    for (const h of fh) expect(h.amount).toBeCloseTo(S(t, 'damage') * S(t, 'plasma.lendShare') / 100 * S(t, 'cannon+plasma.coreStrength') * DOT_TICK, 6);
  });

  test('a Cannon without Plasma as its second weapon lays no plasma field', () => {
    for (const sec of [null, 'gunner'] as const) {
      const f = fight();
      const t = tower(f);
      if (sec) second(f, t, sec);
      expect(Object.keys(t.sheet.has).some((m) => m.startsWith('cannon+plasma') || m.startsWith('plasma.'))).toBe(false);
      foe(f, 8); foe(f, 7.7);
      const evs = collect(f, 3);
      expect(f.fields.length).toBe(0);
      expect(evs.some((e) => e.name.startsWith('cannon+plasma') || e.name.startsWith('plasma.'))).toBe(false);
    }
  });

  test('cannon+plasma synergy builds fight a crowd with every weapon\'s mechanics (the real registry)', () => {
    for (const nodes of [[CLUSTER, ...times(5, 'x:cannon+plasma/lane'), CRATER, ...times(5, 'x:cannon+plasma/deep-craters')], [HEAVY, ...times(5, 'x:cannon+plasma/lane'), MOLTEN, ...times(5, 'x:cannon+plasma/molten-heat')]]) {
      const f = createTestFight({ seed: 5, waypoints: LANE, startGold: 1e7 });
      const t = tower(f);
      second(f, t, 'plasma');
      buy(f, t, ...nodes);
      for (let k = 0; k < 12; k++) f.spawn('mite', { d: 5 + k * 0.25, hp: 2e4, speed: 0.2, off: ((k % 3) - 1) * 0.15, shield: 5e3 });
      const evs = collect(f, 10);
      expect(evs.some((e) => (e.type === 'hit' || e.type === 'crit') && e.cause === 'zone' && e.name.startsWith('cannon+plasma.'))).toBe(true);
      expect(f.stats.kills).toBeGreaterThan(0);
    }
  });
});
