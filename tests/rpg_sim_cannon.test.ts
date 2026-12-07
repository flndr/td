// The Cannon's mechanics (src/rpg/sim/mechanics/cannon): the primary tree p:cannon, the Cannon mastery s:cannon on
// other primaries, and the five pairings with the Cannon as primary. Every tower is built through the model (buy,
// pickSecondary) and every number is read from its sheet.
//
// Stand-ins: the tests run the Cannon's mechanics only, plus tiny local stand-ins where a test needs another
// implementer's mechanic: the X+cannon pairings that SET OFF the mastery's explosions (gunner+cannon.blast,
// missile+cannon.double, arc+cannon.cascade: here they only flag shots EXPLOSIVE or call cannonExplosion) and the
// Missile's Relentless Pursuit (missile.relentless: here it only gives the shot its carries). Same ids as the real
// ones, so the tests never load the real ones next to them.
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { coverage, createTestFight, defineMechanic, units, type FightEvent, type FightTest, type MechanicImpl, type TowerView } from '../src/rpg/sim';
import { CAUSES } from '../src/rpg/sim/contract';
import type { EnemyView } from '../src/rpg/sim/contract';
import { ST_EXPOSED, ST_LOCKED } from '../src/rpg/sim/contract';
import { MECHANICS } from '../src/rpg/sim/mechanics/cannon';
import { EXPLOSIVE, cannonExplosion, fused, hitDamage } from '../src/rpg/sim/mechanics/cannon/shared';
import type { WeaponId } from '../src/rpg/contract';
import { PAIRS } from '../src/rpg/data/weapons/cannon';
import { WEAPON } from '../src/rpg/data/weapons/cannon';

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
/** Stats the core applies by itself (plain modifiers no mechanic reads). */
const CORE_APPLIED: string[] = [];
const S = (t: TowerView, id: string): number => t.sheet.stats[id] ?? 0;
/** A node's mod value from the data (rank counted from 1), so tests never hardcode a balance number (round 2). */
function modOf(nodeId: string, stat: string, rank = 1): number {
  const all = [...WEAPON.primary, ...WEAPON.secondary.nodes, ...PAIRS.flatMap((p) => p.nodes)];
  const n = all.find((x) => x.id === nodeId);
  const m = n?.ranks[rank - 1]?.mods?.find((x) => x.stat === stat);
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

/* path builds (points in p:cannon) */
const HEAVY4 = ['p:cannon/heavy-charge', 'p:cannon/heavy-charge', 'p:cannon/heavy-charge', 'p:cannon/wide-blast'];
const CLUSTER4 = ['p:cannon/quick-loader', 'p:cannon/quick-loader', 'p:cannon/bomblets'];
const SIEGE4 = ['p:cannon/long-barrel', 'p:cannon/long-barrel', 'p:cannon/long-barrel', 'p:cannon/armour-crack'];
/* 4 more points in each secondary tree (the gateway is 2: 6 in all, enough for a hybrid keystone) */
const SEC4: Record<string, string[]> = {
  beam: ['s:beam/residual-lock', 's:beam/residual-lock', 's:beam/quick-lock', 's:beam/quick-lock'],
  arc: ['s:arc/static-build-up', 's:arc/static-build-up', 's:arc/static-build-up', 's:arc/strong-current'],
  gunner: ['s:gunner/quick-cycle', 's:gunner/quick-cycle', 's:gunner/quick-cycle', 's:gunner/wind-up'],
  missile: ['s:missile/guided-impact', 's:missile/guided-impact', 's:missile/guided-impact', 's:missile/redirect'],
  railgun: ['s:railgun/penetrator-core', 's:railgun/penetrator-core', 's:railgun/penetrator-core', 's:railgun/exit-wound'],
};
const SEC1: Record<string, string> = {
  beam: 's:beam/residual-lock', arc: 's:arc/static-build-up', gunner: 's:gunner/quick-cycle', missile: 's:missile/guided-impact', railgun: 's:railgun/penetrator-core',
};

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
    expect(cov.unreadStats.filter((s) => ours.has(s) && !CORE_APPLIED.includes(s))).toEqual([]);
  });
});

/* ====================================================================================================== */

describe('p:cannon', () => {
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

  test('cannon.shockwave: the blast stuns everything in it, the target too, for cannon.stagger', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, 'p:cannon/heavy-charge', 'p:cannon/shockwave');
    const stun = modOf('p:cannon/shockwave', 'cannon.stagger');
    expect(S(t, 'cannon.stagger')).toBeCloseTo(stun, 6);
    const tg = foe(f, 8), a = foe(f, 7.4), out = foe(f, 6);
    const evs = collect(f, 1);
    for (const e of [tg, a]) expect(of(evs, 'stun').find((x) => x.enemy === e.id)?.amount).toBeCloseTo(stun, 6);
    expect(of(evs, 'stun').some((x) => x.enemy === out.id)).toBe(false);
  });

  test('cannon.knockback: the blast pushes the target and the enemies in it back by cannon.knock', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, 'p:cannon/wide-blast', 'p:cannon/dense-filling', 'p:cannon/recoil-blast');
    const tg = foe(f, 8), a = foe(f, 7.4);
    const evs = collect(f, 1);
    for (const e of [tg, a]) expect(of(evs, 'push').find((x) => x.enemy === e.id)?.amount).toBeCloseTo(units(S(t, 'cannon.knock')), 6);
    expect(tg.d).toBeCloseTo(8 - units(S(t, 'cannon.knock')), 6);
  });

  test('cannon.aftershock: 0.6 s later the ground blasts again, same radius, aftershock% of the blast', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, 'p:cannon/heavy-charge', 'p:cannon/shockwave', 'p:cannon/aftershock');
    const tg = foe(f, 8);
    foe(f, 7.4);
    const evs = collect(f, 2);
    const b = of(evs, 'explosion', 'cannon.blast')[0], a = of(evs, 'explosion', 'cannon.aftershock')[0];
    expect(a.amount).toBeCloseTo(b.amount * S(t, 'cannon.aftershock') / 100, 6);
    expect(a.r).toBeCloseTo(b.r, 6);
    expect(a.time - b.time).toBeCloseTo(S(t, 'cannon.aftershockDelay'), 1);
    expect(hitsOn(evs, tg, 'explosion').some((x) => x.name === 'cannon.aftershock')).toBe(true);   // the ground spares nobody
  });

  test('cannon.deadZone (Heavy Artillery): enemies closer than cannon.minRange are never targeted', () => {
    const f = fight();
    const t = tower(f, 'cannon', 3, 8);
    buy(f, t, ...HEAVY4.slice(0, 3), 'p:cannon/shockwave', 'p:cannon/shockwave', 'p:cannon/aftershock', 'p:cannon/wide-blast', 'p:cannon/heavy-artillery');
    expect(t.sheet.has['cannon.deadZone']).toBe(true);
    const close = foe(f, 8.2), far = foe(f, 5.8);      // 'first' would pick the close one
    const min = units(S(t, 'cannon.minRange'));
    expect(Math.hypot(close.x - t.x, close.y - t.y)).toBeLessThan(min);
    expect(Math.hypot(far.x - t.x, far.y - t.y)).toBeGreaterThan(min);
    const evs = collect(f, 1);
    expect(t.target).toBe(far.id);
    expect(of(evs, 'fire').every((x) => Math.hypot(x.x1 - far.x, x.y1 - far.y) < 0.01)).toBe(true);
  });

  test('cannon.bomblets: each shell throws cannon.bomblets bomblets around it, each exploding for bombletDamage% within bombletRadius', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, 'p:cannon/bomblets');
    foe(f, 8);
    const evs = collect(f, 4);
    const blasts = of(evs, 'explosion', 'cannon.blast');
    const bombs = of(evs, 'explosion', 'cannon.bomblets');
    const n = S(t, 'cannon.bomblets');
    expect(n).toBe(modOf('p:cannon/bomblets', 'cannon.bomblets'));
    expect(bombs.length).toBeGreaterThanOrEqual(n * (blasts.length - 1));
    expect(bombs.length).toBeLessThanOrEqual(n * blasts.length);
    for (const b of bombs) {
      expect(b.amount).toBeCloseTo(S(t, 'damage') * S(t, 'cannon.bombletDamage') / 100, 6);
      expect(b.r).toBeCloseTo(units(S(t, 'cannon.bombletRadius')), 6);
      const d = Math.min(...blasts.map((x) => Math.hypot(x.x - b.x, x.y - b.y)));
      expect(d).toBeLessThanOrEqual(units(S(t, 'cannon.scatter')) + 0.05);
    }
  });

  test('cannon.resplit: resplit% of bomblets split into two of half damage', () => {
    const f = fight([], 3);
    const t = tower(f);
    buy(f, t, 'p:cannon/bomblets', 'p:cannon/extra-bomblets', 'p:cannon/second-breakup', 'p:cannon/second-breakup');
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

  test('cannon.airburst: the shell goes for the thickest part of the group within airburstReach of the target', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, 'p:cannon/quick-loader', 'p:cannon/airburst');
    const lone = foe(f, 9.3);                              // 'first'
    const group = [foe(f, 8.6), foe(f, 8.4, { off: 0.2 }), foe(f, 8.2), foe(f, 8.0, { off: -0.2 }), foe(f, 7.8)];
    expect(Math.hypot(lone.x - group[1].x, lone.y - group[1].y)).toBeLessThanOrEqual(units(S(t, 'cannon.airburstReach')));
    const evs = collect(f, 1);
    expect(t.target).toBe(lone.id);
    const first = evs.find((x) => (x.type === 'hit' || x.type === 'crit') && x.cause === 'attack')!;
    expect(group.map((g) => g.id)).toContain(first.enemy);
  });

  test('cannon.crack: each shell adds a stack of +crack% damage taken from every tower, up to crackStacks; they fade after 4 s', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, 'p:cannon/armour-crack', 'p:cannon/armour-crack', 'p:cannon/armour-crack');
    const per = S(t, 'cannon.crack') / 100, most = S(t, 'cannon.crackStacks');
    const tg = foe(f, 8);
    const evs = collect(f, 6);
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
    collect(f, 4.2);
    expect(tg.status & ST_EXPOSED).toBe(0);
  });

  test('cannon.plunge: shells gain plunge% per range unit flown beyond 8', () => {
    const f = fight();
    const t = tower(f, 'cannon', 2, 6);
    buy(f, t, 'p:cannon/long-barrel', 'p:cannon/long-barrel', 'p:cannon/long-barrel', 'p:cannon/plunging-fire');
    const tg = foe(f, 8.5);
    const flown = Math.hypot(tg.x - t.x, tg.y - t.y) / units(1);
    expect(flown).toBeGreaterThan(8);
    const want = S(t, 'damage') * (1 + S(t, 'cannon.plunge') / 100 * (flown - 8));
    const evs = collect(f, 1.2);
    expect(plainOrCrit(t, hitsOn(evs, tg, 'attack')[0].amount, want)).toBe(true);
    // the blast is a share of the heavier shell
    expect(of(evs, 'explosion', 'cannon.blast')[0].amount).toBeCloseTo(want * S(t, 'cannon.blast') / 100, 6);
  });

  test('cannon.spotter: targets the enemy with the most health in range', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, 'p:cannon/long-barrel', 'p:cannon/plunging-fire', 'p:cannon/spotter');
    foe(f, 8.5, { hp: 1e5 });
    const big = foe(f, 7.5, { hp: 1e8 });
    f.run(5);
    expect(t.target).toBe(big.id);
  });

  test('cannon.breach: every breachEvery-th shell at the same target hits for breachMult; Giant Killer adds to elites and bosses', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, 'p:cannon/armour-crack', 'p:cannon/giant-killer', 'p:cannon/giant-killer', 'p:cannon/giant-killer', 'p:cannon/breaching-round');
    // armour crack is on (the path's prerequisite): compare against the crack the enemy carries at each hit
    const tg = foe(f, 8);
    const evs = collect(f, 6.5);
    const dmg = S(t, 'damage'), every = S(t, 'cannon.breachEvery'), mult = S(t, 'cannon.breachMult');
    const hits = hitsOn(evs, tg, 'attack');
    const marks = of(evs, 'mark', 'cannon.crack');
    expect(hits.length).toBeGreaterThanOrEqual(2 * every);
    hits.forEach((h, i) => {
      const crack = i === 0 ? 0 : marks[i - 1].amount;
      const base = dmg * (1 + crack) * ((i + 1) % every === 0 ? mult : 1);
      expect(plainOrCrit(t, h.amount, base)).toBe(true);
    });
    expect(of(evs, 'fire').filter((x) => x.name === 'cannon.breach').length).toBe(Math.floor(of(evs, 'fire').length / every));
    // Giant Killer: a champion takes +giant% from every hit of the tower
    const g = fight();
    const t2 = tower(g);
    buy(g, t2, 'p:cannon/armour-crack', 'p:cannon/giant-killer', 'p:cannon/giant-killer', 'p:cannon/giant-killer');
    const champ = g.spawn('champion', { d: 8, hp: 1e9, speed: 0, armor: 0 });
    const side = foe(g, 7.3);
    const e2 = collect(g, 1);
    expect(plainOrCrit(t2, hitsOn(e2, champ, 'attack')[0].amount, S(t2, 'damage') * (1 + S(t2, 'cannon.giant') / 100))).toBe(true);
    expect(hitsOn(e2, side, 'explosion')[0].amount).toBeCloseTo(S(t2, 'damage') * S(t2, 'cannon.blast') / 100, 6);   // no bonus on a plain enemy
  });

  test('cannon.heavyArtillery: one huge shell, a crater-wide blast that stuns everything it hits', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, ...HEAVY4.slice(0, 3), 'p:cannon/shockwave', 'p:cannon/shockwave', 'p:cannon/aftershock', 'p:cannon/wide-blast', 'p:cannon/heavy-artillery');
    const stat = (id: string, stat: string, rank = 0) => WEAPON.primary.find((n) => n.id === id)!.ranks[rank].mods!.find((m) => m.stat === stat)!.value;
    const stun = stat('p:cannon/shockwave', 'cannon.stagger', 1) + stat('p:cannon/heavy-artillery', 'cannon.stagger');
    expect(S(t, 'cannon.stagger')).toBeCloseTo(stun, 6);
    const tg = foe(f, 8), a = foe(f, 7.0);
    const evs = collect(f, 1.5);
    expect(of(evs, 'fire')[0].name).toBe('cannon.heavyArtillery');
    expect(of(evs, 'explosion', 'cannon.blast')[0].r).toBeCloseTo(units(S(t, 'cannon.blastRadius')), 6);
    for (const e of [tg, a]) expect(of(evs, 'stun').find((x) => x.enemy === e.id)?.amount).toBeCloseTo(stun, 6);
  });

  test('cannon.clusterCannon: one bomblet on each enemy around the impact, the rest on the ground; the airburst is an effect event', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, ...CLUSTER4, 'p:cannon/quick-loader', 'p:cannon/airburst', 'p:cannon/extra-bomblets', 'p:cannon/cluster-cannon');
    const n = S(t, 'cannon.bomblets');
    const group = [foe(f, 8), foe(f, 7.6), foe(f, 7.2), foe(f, 8.0, { off: 0.6 })];
    expect(n).toBeGreaterThan(group.length);
    const evs = collect(f, 3);
    const blasts = of(evs, 'explosion', 'cannon.blast');
    const bombs = of(evs, 'explosion', 'cannon.bomblets');
    expect(bombs.length).toBeGreaterThanOrEqual(n * (blasts.length - 2));
    expect(bombs.length).toBeLessThanOrEqual(n * blasts.length);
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

  test('cannon.clusterCannon: a lone enemy takes the shell\'s impact (shellHit%) and a single bomblet per shell', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, ...CLUSTER4, 'p:cannon/quick-loader', 'p:cannon/airburst', 'p:cannon/extra-bomblets', 'p:cannon/cluster-cannon');
    expect(S(t, 'cannon.shellHit')).toBeLessThan(100);
    const boss = foe(f, 8);
    const evs = collect(f, 3);
    const shells = hitsOn(evs, boss, 'attack');
    expect(shells.length).toBeGreaterThan(1);
    for (const h of shells) expect(plainOrCrit(t, h.amount, S(t, 'damage') * S(t, 'cannon.shellHit') / 100)).toBe(true);
    const bomblet = S(t, 'damage') * S(t, 'cannon.bombletDamage') / 100;
    const direct = hitsOn(evs, boss).filter((x) => x.cause !== 'attack' && near(x.amount, bomblet));
    // its own bomblet hits it directly; ground bomblets that happen to land near it may add an explosion, never a direct hit
    const landed = of(evs, 'explosion', 'cannon.blast').length;
    expect(direct.filter((x) => x.cause === 'attack' || x.cause === 'repeat').length).toBe(0);
    expect(hitsOn(evs, boss, 'projectile').length).toBeLessThanOrEqual(landed);
    expect(hitsOn(evs, boss, 'projectile').length).toBeGreaterThanOrEqual(landed - 1);
    // the blast takes the impact's share too
    expect(of(evs, 'explosion', 'cannon.blast')[0].amount).toBeCloseTo(S(t, 'damage') * S(t, 'cannon.blast') / 100, 6);
  });

  test('cannon.siegeCannon: long range, and Plunging Fire (granted) pays the keystone\'s plunge per range unit beyond plungeFree', () => {
    const f = fight();
    const t = tower(f, 'cannon', 2, 4);
    const before = S(t, 'range');
    buy(f, t, ...SIEGE4, 'p:cannon/armour-crack', 'p:cannon/armour-crack', 'p:cannon/plunging-fire', 'p:cannon/siege-cannon');
    const node = WEAPON.primary.find((n) => n.id === 'p:cannon/siege-cannon')!;
    const mod = (stat: string) => node.ranks[0].mods!.find((m) => m.stat === stat)!.value;
    expect(t.sheet.has['cannon.plunge']).toBe(true);
    expect(S(t, 'cannon.plunge')).toBeCloseTo(WEAPON.primary.find((n) => n.id === 'p:cannon/plunging-fire')!.ranks[0].mods![0].value + mod('cannon.plunge'), 6);
    expect(S(t, 'range')).toBeGreaterThan(before * mod('range') * 0.999);
    const tg = foe(f, 10.5);                              // far down the lane
    const flown = Math.hypot(tg.x - t.x, tg.y - t.y) / units(1);
    expect(flown).toBeGreaterThan(S(t, 'cannon.plungeFree'));
    const evs = collect(f, 2);
    expect(of(evs, 'fire')[0].name).toBe('cannon.siegeCannon');
    const want = S(t, 'damage') * (1 + S(t, 'cannon.plunge') / 100 * (flown - S(t, 'cannon.plungeFree')));
    const crack = of(evs, 'mark', 'cannon.crack');
    const first = hitsOn(evs, tg, 'attack')[0];
    expect(plainOrCrit(t, first.amount, want)).toBe(true);
    expect(crack.length).toBeGreaterThan(0);
  });

  test('cannon.heavyArtillery: the impact deals shellHit% of the damage and ignores armour; the blast ignores it too', () => {
    const f = fight();
    const t = tower(f);
    buy(f, t, ...HEAVY4.slice(0, 3), 'p:cannon/shockwave', 'p:cannon/shockwave', 'p:cannon/aftershock', 'p:cannon/wide-blast', 'p:cannon/heavy-artillery');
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

  test('cannon.spotter: Plunging Fire counts from plungeFree after its mod', () => {
    const f = fight();
    const t = tower(f, 'cannon', 2, 6);
    buy(f, t, 'p:cannon/long-barrel', 'p:cannon/plunging-fire');
    const free = S(t, 'cannon.plungeFree');
    buy(f, t, 'p:cannon/spotter');
    const mod = WEAPON.primary.find((n) => n.id === 'p:cannon/spotter')!.ranks[0].mods![0];
    expect(mod.stat).toBe('cannon.plungeFree');
    expect(S(t, 'cannon.plungeFree')).toBeCloseTo(free + mod.value, 6);
    const tg = foe(f, 8.5);
    const flown = Math.hypot(tg.x - t.x, tg.y - t.y) / units(1);
    const evs = collect(f, 1.2);
    const want = S(t, 'damage') * (1 + S(t, 'cannon.plunge') / 100 * Math.max(0, flown - S(t, 'cannon.plungeFree')));
    expect(plainOrCrit(t, hitsOn(evs, tg, 'attack')[0].amount, want)).toBe(true);
  });
});

/* ====================================================================================================== */
/* s:cannon on other primaries                                                                              */
/* ====================================================================================================== */

/** The X+cannon gateway mechanic that sets explosions off, as a stand-in: an explosive round on every shot (gunner,
 *  arc: the EXPLOSIVE flag) or an explosion of every hit through cannonExplosion() (missile). */
const SETTERS: Record<'gunner' | 'missile' | 'arc', MechanicImpl<any>> = {
  gunner: defineMechanic({ id: 'gunner+cannon.blast', hooks: { fire(ctx, shot) { ctx.flag(shot, EXPLOSIVE); } } }),
  arc: defineMechanic({ id: 'arc+cannon.cascade', hooks: { fire(ctx, shot) { ctx.flag(shot, EXPLOSIVE); } } }),
  missile: defineMechanic({
    id: 'missile+cannon.double', makes: 'explosion',
    hooks: { hit(ctx, hit) { cannonExplosion(ctx, hit.x, hit.y, hitDamage(hit), hit.enemy); } },
  }),
};
const PRIMARIES = ['gunner', 'missile', 'arc'] as const;

function mastery(w: (typeof PRIMARIES)[number], nodes: string[] = [], extra: MechanicImpl<any>[] = [], c = 2, r = 8) {
  const f = fight([SETTERS[w], ...extra]);
  const t = tower(f, w, c, r);
  second(f, t, 'cannon');
  buy(f, t, ...nodes);
  return { f, t };
}

describe('s:cannon on other primaries', () => {
  for (const w of PRIMARIES) {
    test(`${w}: cannon.explosion deals payload% of the hit within cannon.radius, sparing the enemy that set it off`, () => {
      const { f, t } = mastery(w);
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

    test(`${w}: cannon.concussion stuns every enemy an explosion hits`, () => {
      const { f, t } = mastery(w, ['s:cannon/payload', 's:cannon/concussion']);
      expect(t.sheet.has['cannon.concussion']).toBe(true);
      foe(f, 8);
      const a = foe(f, 7.4);
      const evs = collect(f, 1.5);
      expect(of(evs, 'stun').find((x) => x.enemy === a.id)?.amount).toBeCloseTo(S(t, 'cannon.concussion'), 6);
    });

    test(`${w}: cannon.volatile: an enemy it kills explodes for deathBlast% of the killing hit, on the cannon.targets nearest`, () => {
      // the setter stand-in, plus a record of every killing hit (hitDamage: before armour, crit included)
      const killing: number[] = [];
      const base = SETTERS[w];
      const watch = defineMechanic({
        id: base.id, listens: CAUSES,
        hooks: {
          fire: base.hooks.fire,
          hit(ctx, hit) { if (hit.cause === 'attack' && base.hooks.hit) base.hooks.hit(ctx, hit); },
          kill(_ctx, hit) { killing.push(hitDamage(hit)); },
        },
      });
      const f = fight([watch]);
      const t = tower(f, w);
      second(f, t, 'cannon');
      buy(f, t, 's:cannon/volatile');
      const tg = foe(f, 8, { hp: 30 });
      const around = [7.7, 8.35, 7.45, 8.6, 7.25, 8.8].map((d) => foe(f, d));   // nearest first
      const evs = collect(f, 1.5);
      const v = of(evs, 'explosion', 'cannon.volatile');
      expect(v.length).toBe(1);
      expect(tg.alive).toBe(false);
      expect(killing.length).toBe(1);
      expect(v[0].amount).toBeCloseTo(killing[0] * S(t, 'cannon.deathBlast') / 100, 6);
      const most = S(t, 'cannon.targets');
      const struck = around.filter((e) => hitsOn(evs, e, 'explosion').some((x) => x.name === 'cannon.volatile'));
      expect(most).toBeLessThan(around.length);
      expect(struck.map((e) => e.id)).toEqual(around.slice(0, most).map((e) => e.id));
    });

    test(`${w}: cannon.explosion: one attack sets off at most cannon.perAttack added explosions`, () => {
      // a stand-in setter that explodes at every enemy within 3 tiles of the hit, all from one attack
      const many = defineMechanic({
        id: SETTERS[w].id, makes: 'explosion',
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

    test(`${w}: cannon.shapedCharge: smaller, harder explosions that also hit the enemy that set them off`, () => {
      const { f, t } = mastery(w, ['s:cannon/payload', 's:cannon/payload', 's:cannon/payload', 's:cannon/concussion']);
      const payload = S(t, 'cannon.payload'), radius = S(t, 'cannon.radius');
      buy(f, t, 's:cannon/shaped-charge');
      expect(S(t, 'cannon.payload')).toBeCloseTo(payload * 2, 6);
      expect(S(t, 'cannon.radius')).toBeCloseTo(radius * 0.5, 6);
      const tg = foe(f, 8);
      const evs = collect(f, 1.5);
      const self = hitsOn(evs, tg, 'explosion');
      expect(self.length).toBeGreaterThan(0);
      const hits = hitsOn(evs, tg, 'attack');
      expect(hits.some((h) => near(self[0].amount, h.amount * S(t, 'cannon.payload') / 100))).toBe(true);
    });

    test(`${w}: cannon.chainReaction: an enemy killed by an explosion explodes too, chainLinks links in a row`, () => {
      const { f, t } = mastery(w, ['s:cannon/payload', 's:cannon/payload', 's:cannon/short-fuse', 's:cannon/short-fuse', 's:cannon/chain-reaction'], [], 2, 7);
      f.setTargeting(t.id, 'strong');
      const links = S(t, 'cannon.chainLinks');
      expect(links).toBe(modOf('s:cannon/chain-reaction', 'cannon.chainLinks'));
      foe(f, 7);                                          // the strong one the tower shoots
      // a row of one-health enemies, each in reach of the one before: the explosion kills the first, then links
      const row = Array.from({ length: links + 2 }, (_, k) => foe(f, 7.8 + 0.8 * k, { hp: 1 }));
      const evs = collect(f, 1.5);
      expect(of(evs, 'explosion', 'cannon.chainReaction').length).toBe(links);
      expect(row.map((e) => e.alive)).toEqual(row.map((_, k) => k > links));
    });
  }

  test('missile: Concussion stuns in the Cannon mastery\'s explosion, not in the missile\'s own warhead blast', () => {
    // stand-ins: the Missile's warhead (its own blast at impact) and Double Detonation (a mastery explosion 0.3 s later)
    const warhead = defineMechanic({
      id: 'missile.warhead', makes: 'explosion',
      hooks: { hit(ctx, hit) { ctx.explode(hit.x, hit.y, 1, hit.amount * 0.5, { exclude: hit.enemy, name: 'missile.warhead' }); } },
    });
    const double = defineMechanic({
      id: 'missile+cannon.double', makes: 'explosion',
      hooks: { hit(ctx, hit) { cannonExplosion(ctx, hit.x, hit.y, hitDamage(hit), hit.enemy, { delay: 0.3, name: 'missile+cannon.double' }); } },
    });
    const f = fight([warhead, double]);
    const t = tower(f, 'missile');
    second(f, t, 'cannon');
    expect(t.sheet.has['cannon.concussion']).toBe(true);
    foe(f, 8);
    const a = foe(f, 7.4);
    const evs = collect(f, 1.5);
    const war = hitsOn(evs, a, 'explosion').filter((x) => x.name === 'missile.warhead');
    const dbl = hitsOn(evs, a, 'explosion').filter((x) => x.name === 'missile+cannon.double');
    expect(war.length).toBeGreaterThan(0);
    expect(dbl.length).toBeGreaterThan(0);
    const stuns = of(evs, 'stun').filter((x) => x.enemy === a.id);
    expect(stuns.length).toBeGreaterThan(0);
    expect(stuns[0].time).toBeCloseTo(dbl[0].time, 6);
    expect(stuns.every((s) => dbl.some((d) => d.time === s.time))).toBe(true);
    expect(stuns.some((s) => s.time === war[0].time)).toBe(false);
    expect(stuns[0].amount).toBeCloseTo(S(t, 'cannon.concussion'), 6);
  });

  for (const w of ['gunner', 'missile'] as const) {
    test(`${w}: cannon.shortFuse: build-ups that end in a detonation need fuse% of their normal amount (fused())`, () => {
      let seen = -1;
      const reader = defineMechanic({ id: SETTERS[w].id, hooks: { tick(ctx) { seen = fused(ctx, 10); } } });
      const f = fight([reader]);
      const t = tower(f, w);
      second(f, t, 'cannon');
      f.step();
      expect(seen).toBeCloseTo(10, 6);
      buy(f, t, 's:cannon/short-fuse', 's:cannon/short-fuse');
      expect(t.sheet.has['cannon.shortFuse']).toBe(true);
      f.step();
      expect(S(t, 'cannon.fuse')).toBeCloseTo(70, 6);
      expect(seen).toBeCloseTo(10 * S(t, 'cannon.fuse') / 100, 6);
    });
  }
});

/* ====================================================================================================== */
/* pairings                                                                                                 */
/* ====================================================================================================== */

function pair(w: WeaponId, nodes: string[] = [], extra: MechanicImpl<any>[] = [], c = 2, r = 8) {
  const f = fight(extra);
  const t = tower(f, 'cannon', c, r);
  second(f, t, w);
  buy(f, t, ...nodes);
  return { f, t };
}
/** Everything a hybrid keystone needs: 10 points in p:cannon, 6 in the secondary tree, 4 in the pairing tree. */
function keystone(w: WeaponId, path: string[], more: string[], hybrid: string[], key: string, extra: MechanicImpl<any>[] = []) {
  return pair(w, [...path, ...more, ...SEC4[w], ...hybrid, key], extra);
}
const P6B = ['p:cannon/long-barrel', 'p:cannon/long-barrel', 'p:cannon/long-barrel', 'p:cannon/heavy-charge', 'p:cannon/heavy-charge', 'p:cannon/heavy-charge'];
const P6 = ['p:cannon/long-barrel', 'p:cannon/long-barrel', 'p:cannon/long-barrel', 'p:cannon/quick-loader', 'p:cannon/quick-loader', 'p:cannon/quick-loader'];

describe('cannon+beam: Thermal Lance', () => {
  test('emitter: burns emitter% of the shell per second; at full Lock (beam.lockTime) it burns +lockBurn% x lockPower', () => {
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

  test('cores (Stacked Cores): an enemy carries emitters emitters, each its own burn', () => {
    const { f, t } = pair('beam', [...SIEGE4, SEC1.beam, 'x:cannon+beam/stacked-cores']);
    const most = S(t, 'cannon+beam.emitters');
    expect(most).toBe(baseOf('cannon+beam.emitters') + modOf('x:cannon+beam/stacked-cores', 'cannon+beam.emitters'));
    const tg = foe(f, 8);
    const evs = collect(f, most + 0.5);
    const names = new Set(hitsOn(evs, tg, 'dot').map((x) => x.name));
    expect([...names].sort()).toEqual(['cannon+beam.emitter', ...Array.from({ length: most - 1 }, (_, k) => `cannon+beam.emitter.${k + 2}`)]);
  });

  test('seeding (Seeded Blast): enemies caught in the blast get an emitter at seed% strength', () => {
    const { f, t } = pair('beam', [...CLUSTER4, SEC1.beam, 'x:cannon+beam/seeded-blast']);
    foe(f, 8);
    const a = foe(f, 7.4);
    const evs = collect(f, 1.5);
    const dots = hitsOn(evs, a, 'dot').filter((x) => x.name === 'cannon+beam.emitter');
    expect(dots[0].amount).toBeCloseTo(S(t, 'damage') * S(t, 'cannon+beam.emitter') / 100 * S(t, 'cannon+beam.seed') / 100 * DOT_TICK, 4);
  });

  test('keystone Lance Emitters: each emitter also burns the nearest other enemy at the same rate', () => {
    const { f, t } = keystone('beam', HEAVY4, P6, ['x:cannon+beam/focused-emitters', 'x:cannon+beam/focused-emitters'], 'x:cannon+beam/lance-emitters');
    const tg = foe(f, 8), a = foe(f, 7.3);
    foe(f, 5.5);
    const evs = collect(f, 1.5);
    const base = S(t, 'damage') * S(t, 'cannon+beam.emitter') / 100;
    expect(hitsOn(evs, tg, 'dot').filter((x) => x.name === 'cannon+beam.emitter')[0].amount).toBeCloseTo(base * DOT_TICK, 4);
    const lance = hitsOn(evs, a, 'dot').filter((x) => x.name === 'cannon+beam.lance');
    expect(lance.length).toBeGreaterThan(0);
    expect(lance[0].amount).toBeCloseTo(base * DOT_TICK, 4);
    expect(of(evs, 'explosion', 'cannon.blast')[0].amount).toBeCloseTo(S(t, 'damage') * S(t, 'cannon.blast') / 100, 6);
  });

  test('keystone Meltdown: an enemy with emitters that dies explodes for meltdown% of the burn they had left', () => {
    const { f, t } = keystone('beam', HEAVY4, P6, ['x:cannon+beam/focused-emitters', 'x:cannon+beam/focused-emitters'], 'x:cannon+beam/meltdown');
    const node = PAIRS.find((p) => p.id === 'cannon+beam')!.nodes.find((n) => n.id === 'x:cannon+beam/meltdown')!;
    expect(S(t, 'cannon+beam.meltdown')).toBe(node.ranks[0].mods!.find((m) => m.stat === 'cannon+beam.meltdown')!.value);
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

  test('keystone Meltdown: a new shell that replaces an emitter makes it melt down first, on its enemy too', () => {
    const { f, t } = keystone('beam', HEAVY4, P6, ['x:cannon+beam/focused-emitters', 'x:cannon+beam/focused-emitters'], 'x:cannon+beam/meltdown');
    const tg = foe(f, 8);
    const evs = collect(f, 4);
    const shells = hitsOn(evs, tg, 'attack');
    expect(shells.length).toBeGreaterThanOrEqual(2);
    const m = of(evs, 'explosion', 'cannon+beam.meltdown');
    expect(m.length).toBe(shells.length - 1);             // every shell after the first replaces the emitter
    expect(hitsOn(evs, tg, 'explosion').filter((x) => x.name === 'cannon+beam.meltdown').length).toBe(m.length);
    const base = S(t, 'damage') * S(t, 'cannon+beam.emitter') / 100;
    const full = base * (1 + S(t, 'cannon+beam.lockBurn') / 100 * S(t, 'beam.lockPower') / 100);
    for (const x of m) {
      expect(x.amount).toBeGreaterThan(0);
      expect(x.amount).toBeLessThanOrEqual(full * S(t, 'cannon+beam.emitterTime') * S(t, 'cannon+beam.meltdown') / 100 + 1e-6);
    }
  });
});

describe('cannon+arc: Conductive Shrapnel', () => {
  /** target at 8, one inside the blast, three outside it at 1.4, 1.6 and 2.3 tiles. */
  const layout = (f: FightTest) => ({ tg: foe(f, 8), inside: foe(f, 7.5), o1: foe(f, 6.6), o2: foe(f, 6.4), far: foe(f, 5.7) });

  test('shrapnel: every blast throws arcs at arc.jumps enemies outside it within arc.jumpRange, jumpShare% of the shell', () => {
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

  test('relay (Relay Explosion): an enemy struck by an arc explodes for relay% of the shell within 2', () => {
    const { f, t } = pair('arc', [...CLUSTER4, SEC1.arc, 'x:cannon+arc/relay-explosion']);
    const L = layout(f);
    const evs = collect(f, 1);
    const relay = of(evs, 'explosion', 'cannon+arc.relay');
    expect(relay.length).toBeGreaterThanOrEqual(2);
    expect(relay[0].amount).toBeCloseTo(S(t, 'damage') * S(t, 'cannon+arc.relay') / 100, 6);
    expect(relay[0].r).toBeCloseTo(units(S(t, 'cannon+arc.relayRadius')), 6);
    expect(hitsOn(evs, L.o2).some((x) => x.name === 'cannon+arc.relay')).toBe(true);
  });

  test('grounding: arcs stun the enemies they strike for arc.shockTime', () => {
    const { f, t } = pair('arc', [...HEAVY4, SEC1.arc, 'x:cannon+arc/grounding']);
    const L = layout(f);
    const evs = collect(f, 1);
    for (const e of [L.o1, L.o2]) expect(of(evs, 'stun').find((x) => x.enemy === e.id)?.amount).toBeCloseTo(S(t, 'arc.shockTime'), 6);
    expect(of(evs, 'stun').some((x) => x.enemy === L.inside.id)).toBe(false);
  });

  test('keystone Storm Front: each arc jumps on stormJumps times, losing 20% per jump', () => {
    const { f, t } = keystone('arc', HEAVY4, P6, ['x:cannon+arc/grounding', 'x:cannon+arc/grounding'], 'x:cannon+arc/storm-front');
    const jumps = S(t, 'cannon+arc.stormJumps');
    expect(jumps).toBe(modOf('x:cannon+arc/storm-front', 'cannon+arc.stormJumps'));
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

  test('keystone Capacitor Shell: only every capEvery-th shell throws arcs, jumps x4 and +70 points', () => {
    const { f, t } = keystone('arc', HEAVY4, P6, ['x:cannon+arc/grounding', 'x:cannon+arc/grounding'], 'x:cannon+arc/capacitor-shell');
    foe(f, 8);
    for (let k = 0; k < 10; k++) foe(f, 6.72 - k * 0.08, { off: (k % 3 - 1) * 0.25 });
    const evs = collect(f, 8);
    const blasts = of(evs, 'explosion', 'cannon.blast');
    const arcs = of(evs, 'chain', 'cannon+arc.shrapnel');
    const times = [...new Set(arcs.map((x) => x.time))];
    const every = S(t, 'cannon+arc.capEvery');
    expect(times.length).toBe(Math.floor(blasts.length / every));
    expect(arcs.filter((x) => x.time === times[0]).length).toBe(S(t, 'arc.jumps'));
    expect(arcs[0].amount).toBeCloseTo(S(t, 'damage') * S(t, 'arc.jumpShare') / 100, 6);
    // the keystone's numbers, from the data (round 2: no balance number in a test)
    const node = PAIRS.find((p) => p.id === 'cannon+arc')!.nodes.find((n) => n.id === 'x:cannon+arc/capacitor-shell')!;
    const mod = (stat: string) => node.ranks[0].mods!.find((m) => m.stat === stat)!;
    const g = pair('arc', [...HEAVY4, ...P6, ...SEC4.arc, 'x:cannon+arc/grounding', 'x:cannon+arc/grounding']).t;
    expect(S(t, 'arc.jumps')).toBe(Math.floor(S(g, 'arc.jumps') * mod('arc.jumps').value));
    expect(S(t, 'arc.jumpShare')).toBeCloseTo(S(g, 'arc.jumpShare') + mod('arc.jumpShare').value, 6);
  });

  test('gateway charge: the shell\'s target and the chargeTargets nearest enemies in the blast gain charge, nobody else in it', () => {
    const { f, t } = pair('arc');
    const per = S(t, 'arc.chargePerHit');
    const most = S(t, 'cannon+arc.chargeTargets');
    const tg = foe(f, 8);
    const inside = [7.75, 7.6, 7.45, 7.3, 7.15].map((d) => foe(f, d));
    expect(inside.length).toBeGreaterThan(most);
    let n = 0;
    while (!of(collect(f, 1 / 60), 'explosion', 'cannon.blast').length && n++ < 120);   // up to the first blast
    collect(f, 2 / 60);                                   // the enemy views take the charge at the end of a tick
    // (the target's own charge comes from its shell hit through the Arc's arc.charge, not loaded here)
    void tg;
    const charged = inside.filter((e) => e.charge > 0);
    expect(charged.length).toBe(most);
    expect(charged.map((e) => e.id)).toEqual(inside.slice(0, most).map((e) => e.id));   // the nearest
    for (const e of charged) expect(e.charge).toBeCloseTo(per / S(t, 'arc.chargeMax'), 6);
  });
});

describe('cannon+gunner: Autoloader', () => {
  test('rattle: every gunner.nth-th blast on the same enemy stuns it for cannon+gunner.rattle', () => {
    const { f, t } = pair('gunner', [...HEAVY4, SEC1.gunner, 'x:cannon+gunner/rattle']);
    const nth = S(t, 'gunner.nth');
    expect(nth).toBeGreaterThan(1);
    const tg = foe(f, 8), a = foe(f, 7.4);
    const evs = collect(f, 2 * nth + 2);
    const blasts = of(evs, 'explosion', 'cannon.blast');
    for (const e of [tg, a]) {
      const stuns = of(evs, 'stun').filter((x) => x.enemy === e.id);
      expect(stuns.length).toBe(Math.floor(blasts.length / nth));
      expect(stuns[0].amount).toBeCloseTo(S(t, 'cannon+gunner.rattle'), 6);
      expect(stuns[0].time).toBeCloseTo(blasts[nth - 1].time, 6);
    }
  });

  test('keystone Rolling Barrage: salvos of cannon+gunner.salvo shells at the same target; the fire rate still counts shells', () => {
    const { f, t } = keystone('gunner', CLUSTER4, P6.slice(0, 3).concat(['p:cannon/heavy-charge', 'p:cannon/heavy-charge', 'p:cannon/heavy-charge']),
      ['x:cannon+gunner/drum-magazine', 'x:cannon+gunner/drum-magazine'], 'x:cannon+gunner/rolling-barrage');
    const salvo = S(t, 'cannon+gunner.salvo');
    expect(salvo).toBe(baseOf('cannon+gunner.salvo') + modOf('x:cannon+gunner/rolling-barrage', 'cannon+gunner.salvo'));
    const tg = foe(f, 8);
    const T = 6;
    const evs = collect(f, T);
    const fires = of(evs, 'fire');
    const attacks = fires.filter((x) => x.cause === 'attack'), repeats = fires.filter((x) => x.cause === 'repeat');
    expect(Math.abs(attacks.length - Math.ceil(S(t, 'rate') * T / salvo))).toBeLessThanOrEqual(1);
    expect(repeats.length).toBeGreaterThanOrEqual((salvo - 1) * (attacks.length - 1));
    expect(repeats.length).toBeLessThanOrEqual((salvo - 1) * attacks.length);
    expect(repeats.every((x) => Math.hypot(x.x1 - tg.x, x.y1 - tg.y) < 0.01)).toBe(true);
    expect(repeats[0].time - attacks[0].time).toBeCloseTo(0.12, 1);
  });

  test('keystone Rolling Barrage: the salvo rolls back along the path, each next shell on the next enemy behind', () => {
    const { f, t } = keystone('gunner', CLUSTER4, P6.slice(0, 3).concat(['p:cannon/heavy-charge', 'p:cannon/heavy-charge', 'p:cannon/heavy-charge']),
      ['x:cannon+gunner/drum-magazine', 'x:cannon+gunner/drum-magazine'], 'x:cannon+gunner/rolling-barrage');
    const salvo = S(t, 'cannon+gunner.salvo');
    const lead = foe(f, 8);
    const behind = [7.7, 7.4, 7.1].map((d) => foe(f, d));   // within twice the blast radius of the lead
    expect(Math.hypot(behind[salvo - 2].x - lead.x, behind[salvo - 2].y - lead.y)).toBeLessThan(2 * units(S(t, 'cannon.blastRadius')));
    const evs = collect(f, 0.5);
    const fires = of(evs, 'fire');
    const first = fires.findIndex((x) => x.cause === 'attack');
    const at = (x: FightEvent) => [lead, ...behind].findIndex((e) => Math.hypot(e.x - x.x1, e.y - x.y1) < 0.01);
    expect(at(fires[first])).toBe(0);
    const reps = fires.filter((x) => x.cause === 'repeat').slice(0, salvo - 1);
    expect(reps.map(at)).toEqual(behind.slice(0, salvo - 1).map((_, i) => i + 1));
  });

  test('keystone Hammer Cycle: every gunner.nth-th shell hits for hammerMult x countPower and blasts twice as wide', () => {
    const { f, t } = keystone('gunner', CLUSTER4, P6.slice(0, 3).concat(['p:cannon/heavy-charge', 'p:cannon/heavy-charge', 'p:cannon/heavy-charge']),
      ['x:cannon+gunner/drum-magazine', 'x:cannon+gunner/drum-magazine'], 'x:cannon+gunner/hammer-cycle');
    const tg = foe(f, 8);
    const evs = collect(f, 5);
    const fires = of(evs, 'fire');
    expect(fires[3].name).toBe('cannon+gunner.hammer');
    expect(fires.slice(0, 3).every((x) => x.name !== 'cannon+gunner.hammer')).toBe(true);
    const hits = hitsOn(evs, tg, 'attack');
    const mult = S(t, 'cannon+gunner.hammerMult') * S(t, 'gunner.countPower') / 100;
    expect(plainOrCrit(t, hits[3].amount, S(t, 'damage') * mult)).toBe(true);
    expect(plainOrCrit(t, hits[2].amount, S(t, 'damage'))).toBe(true);
    const blasts = of(evs, 'explosion', 'cannon.blast');
    expect(blasts[3].r).toBeCloseTo(2 * blasts[2].r, 6);
  });
});

describe('cannon+missile: Guided Shells', () => {
  test('guided: a shell whose target dies first turns to another enemy within missile.seekReach and explodes on it', () => {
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

  test('fragments (Seeking Fragments): every blast throws homing fragments at enemies outside it, fragmentDamage% each', () => {
    const { f, t } = pair('missile', [...HEAVY4, SEC1.missile, 'x:cannon+missile/seeking-fragments']);
    foe(f, 8);
    const o1 = foe(f, 6.4), o2 = foe(f, 6.0);
    const evs = collect(f, 1.4);
    const frag = [...hitsOn(evs, o1, 'projectile'), ...hitsOn(evs, o2, 'projectile')];
    expect(frag.length).toBeGreaterThanOrEqual(S(t, 'cannon+missile.fragments'));
    for (const h of frag) expect(h.amount).toBeCloseTo(S(t, 'damage') * S(t, 'cannon+missile.fragmentDamage') / 100, 6);
  });

  test('hunterBomblets: bomblets home on separate enemies with +hunterBomblets points of damage', () => {
    const { f, t } = pair('missile', [...CLUSTER4, SEC1.missile, 'x:cannon+missile/hunter-bomblets']);
    const all = [foe(f, 8), foe(f, 7.4), foe(f, 7.0, { off: 0.3 }), foe(f, 6.8, { off: -0.3 })];
    const evs = collect(f, 1.6);
    const per = S(t, 'damage') * (S(t, 'cannon.bombletDamage') + S(t, 'cannon+missile.hunterBomblets')) / 100;
    const struck = new Set<number>();
    for (const e of all) for (const h of hitsOn(evs, e, 'projectile')) { expect(h.amount).toBeCloseTo(per, 6); struck.add(e.id); }
    expect(struck.size).toBe(S(t, 'cannon.bomblets'));
  });

  test('keystone Shell Swarm: each shell splits into cannon+missile.split guided shells at different enemies', () => {
    const { f, t } = keystone('missile', HEAVY4, P6, ['x:cannon+missile/seeking-fragments', 'x:cannon+missile/seeking-fragments'], 'x:cannon+missile/shell-swarm');
    const split = S(t, 'cannon+missile.split');
    expect(split).toBe(baseOf('cannon+missile.split') + modOf('x:cannon+missile/shell-swarm', 'cannon+missile.split'));
    const es = Array.from({ length: split }, (_, k) => foe(f, 8.4 - k));
    const evs = collect(f, 0.2);
    const fires = of(evs, 'fire');
    expect(fires.filter((x) => x.cause === 'attack').length).toBe(1);
    expect(fires.filter((x) => x.cause === 'repeat').length).toBe(split - 1);
    const aimed = new Set(fires.map((x) => es.findIndex((e) => Math.hypot(e.x - x.x1, e.y - x.y1) < 0.01)));
    expect(aimed.size).toBe(split);
    expect(aimed.has(-1)).toBe(false);
    // each shell carries swarmDamage% of the damage (not a mod of Damage: the sheet's DPS keeps the whole salvo's worth)
    const share = S(t, 'cannon+missile.swarmDamage') / 100;
    expect(share).toBeLessThan(1);
    const hits = of(collect(f, 1.5), 'hit').concat([]).filter((x) => x.cause === 'attack' || x.cause === 'repeat');
    expect(hits.length).toBeGreaterThan(0);
    for (const h of hits) expect(plainOrCrit(t, h.amount, S(t, 'damage') * share)).toBe(true);
  });

  test('keystone Stalker Shell: every shell that lands on its target bounces on, killed or not, with missile.carryDamage% each time', () => {
    // (no Seeking Fragments and no bomblets here: they would hit the next enemies first)
    const { f, t } = keystone('missile', SIEGE4, ['p:cannon/quick-loader', 'p:cannon/quick-loader', 'p:cannon/airburst', 'p:cannon/heavy-charge', 'p:cannon/heavy-charge'],
      ['x:cannon+missile/second-pass', 'x:cannon+missile/hunter-bomblets'], 'x:cannon+missile/stalker-shell');
    expect(t.sheet.has['cannon+missile.stalker']).toBe(true);
    const node = PAIRS.find((p) => p.id === 'cannon+missile')!.nodes.find((n) => n.id === 'x:cannon+missile/stalker-shell')!;
    expect(S(t, 'missile.carryOn')).toBe(node.ranks[0].mods!.find((m) => m.stat === 'missile.carryOn')!.value);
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

describe('cannon+railgun: Penetrator Shells', () => {
  /** three enemies in a row on the line from the tower at (2.5, 8.5). */
  const row = (f: FightTest) => [foe(f, 8.0), foe(f, 7.99, { off: -0.6 }), foe(f, 7.98, { off: -1.2 })];

  test('pierce: shells pierce railgun.passes enemies (passLoss% less each) and explode at the last one', () => {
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

  test('channel (Blast Channel): every enemy the shell pierces explodes for channel% of the shell within 2', () => {
    const { f, t } = pair('railgun', [...HEAVY4, SEC1.railgun, 'x:cannon+railgun/blast-channel']);
    const [a] = row(f);
    const evs = collect(f, 0.1);
    const ch = of(evs, 'explosion', 'cannon+railgun.channel');
    expect(ch.length).toBe(1);
    expect(Math.hypot(ch[0].x - a.x, ch[0].y - a.y)).toBeLessThan(0.01);
    expect(ch[0].amount).toBeCloseTo(S(t, 'damage') * S(t, 'cannon+railgun.channel') / 100, 6);
    expect(ch[0].r).toBeCloseTo(units(S(t, 'cannon+railgun.channelRadius')), 6);
  });

  test('kinetic (Kinetic Core): the final blast gains kinetic% per enemy pierced', () => {
    const { f, t } = pair('railgun', [...SIEGE4, SEC1.railgun, 'x:cannon+railgun/kinetic-core']);
    row(f);
    const evs = collect(f, 0.1);
    const pierced = S(t, 'railgun.passes');
    expect(of(evs, 'explosion', 'cannon.blast')[0].amount)
      .toBeCloseTo(S(t, 'damage') * S(t, 'cannon.blast') / 100 * (1 + S(t, 'cannon+railgun.kinetic') / 100 * pierced), 6);
  });

  test('keystone Tunnel Shell: pierces everything without loss; each enemy pierced explodes 0.4 s later with the full blast', () => {
    const { f, t } = keystone('railgun', CLUSTER4, P6B, ['x:cannon+railgun/hardened-tip', 'x:cannon+railgun/hardened-tip'], 'x:cannon+railgun/tunnel-shell');
    const es = row(f);
    const evs = collect(f, 0.6);
    const dmg = S(t, 'damage');
    for (const e of es) expect(plainOrCrit(t, hitsOn(evs, e, 'attack')[0].amount, dmg)).toBe(true);
    const fire = of(evs, 'fire')[0];
    const tun = of(evs, 'explosion', 'cannon+railgun.tunnel');
    expect(tun.length).toBe(3);
    for (const x of tun) {
      expect(x.time - fire.time).toBeCloseTo(S(t, 'cannon+railgun.tunnelDelay'), 1);
      expect(x.amount).toBeCloseTo(dmg * S(t, 'cannon.blast') / 100, 6);
    }
    expect(of(evs, 'explosion', 'cannon.blast').length).toBe(0);
  });

  test('keystone Breaching Charge: no pierce; the target takes innerBlast% of the blast; the blast is thrown forward behind it', () => {
    const { f, t } = keystone('railgun', SIEGE4, CLUSTER4.concat(['p:cannon/quick-loader', 'p:cannon/heavy-charge']),
      ['x:cannon+railgun/kinetic-core', 'x:cannon+railgun/hardened-tip'], 'x:cannon+railgun/breaching-charge');
    expect(t.sheet.has['cannon+railgun.pierce']).toBeFalsy();
    const [a, b] = row(f);
    const evs = collect(f, 1);
    expect(hitsOn(evs, b, 'attack').length).toBe(0);
    const blast = of(evs, 'explosion', 'cannon.blast')[0];
    const inner = hitsOn(evs, a, 'explosion').filter((x) => x.name === 'cannon+railgun.breach');
    // the shell cracked the target just before (Armour Crack, from the Siege points): its inner blast takes the crack
    expect(inner[0].amount).toBeCloseTo(blast.amount * S(t, 'cannon+railgun.innerBlast') / 100 * (1 + S(t, 'cannon.crack') / 100), 6);
    expect(Math.hypot(blast.x - a.x, blast.y - a.y)).toBeCloseTo(blast.r, 2);
    expect(Math.hypot(blast.x - t.x, blast.y - t.y)).toBeGreaterThan(Math.hypot(a.x - t.x, a.y - t.y));
  });
});
