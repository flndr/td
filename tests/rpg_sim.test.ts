// The fight's core (src/rpg/sim): commands, the end-to-end path, the damage pipeline, the loop guards, the
// registry and coverage, and the three worked examples of the mechanic API.
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  coverage, createFight, createTestFight, defineMechanic, defineTag, type FightEvent, type FightTest, type MechanicImpl,
} from '../src/rpg/sim';
import { ALL_MECHANICS } from '../src/rpg/sim/mechanics';
import { EXAMPLES, exampleCharge, exampleCount, exampleFocus } from '../src/rpg/sim/mechanics/examples';
import { PRICE, START_GOLD, trainRate } from '../src/rpg/sim/rules';
import { RULES } from '../src/rpg/data/rules';

/** A free tile next to the lane around lane distance d (the tower then reaches enemies standing there). */
function tileNear(f: FightTest, d: number): [number, number] {
  const i = Math.min(f.lane.px.length - 1, Math.round(d / 0.05));
  const x = f.lane.px[i], y = f.lane.py[i];
  let best: [number, number] = [0, 0], bd = Infinity;
  for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) {
    if (!f.buildable(c, r) || f.towerAt(c, r)) continue;
    const dd = Math.hypot(c + 0.5 - x, r + 0.5 - y);
    if (dd < bd) { bd = dd; best = [c, r]; }
  }
  return best;
}

function collect(f: FightTest, ticks: number): FightEvent[] {
  const out: FightEvent[] = [];
  for (let i = 0; i < ticks; i++) { f.step(); for (const e of f.drainEvents()) out.push({ ...e }); }
  return out;
}

describe('commands', () => {
  test('placing: price rises, lane and occupied tiles and short gold are refused in words', () => {
    const f = createTestFight({ seed: 1, mechanics: [] });
    expect(f.gold).toBe(START_GOLD);
    expect(f.placeQuote().cost).toBe(PRICE.base);
    const [c, r] = tileNear(f, 10);
    const a = f.place('gunner', c, r);
    expect(a.ok).toBe(true);
    expect(f.placeQuote().cost).toBe(Math.round(PRICE.base * PRICE.growth));
    const again = f.place('gunner', c, r);
    expect(again.ok).toBe(false);
    if (!again.ok) { expect(again.code).toBe('tile'); expect(again.reason.length).toBeGreaterThan(5); }
    const lane = f.place('cannon', 4, 2);              // the lane runs along row 2
    expect(lane.ok).toBe(false);
    const [c2, r2] = tileNear(f, 20);
    expect(f.place('cannon', c2, r2).ok).toBe(true);    // 250 - 100 - 125 = 25 left
    const [c3, r3] = tileNear(f, 25);
    const poor = f.place('arc', c3, r3);
    expect(poor.ok).toBe(false);
    if (!poor.ok) expect(poor.code).toBe('gold');
  });

  test('selling refunds part of the price and the training', () => {
    const f = createTestFight({ seed: 1, mechanics: [] });
    const [c, r] = tileNear(f, 10);
    const p = f.place('railgun', c, r);
    if (!p.ok) throw new Error(p.reason);
    f.addGold(10000);
    const tr = f.train(p.tower.id, 2);
    expect(tr.ok).toBe(true);
    const value = f.sellValue(p.tower.id);
    expect(value).toBe(Math.floor(100 * 0.7 + (tr.ok ? tr.cost : 0) * 0.5));
    const g = f.gold;
    expect(f.sell(p.tower.id).ok).toBe(true);
    expect(f.gold).toBe(g + value);
    expect(f.towers.length).toBe(0);
  });

  test('training buys whole levels at the wave rate; max stops at what the gold buys', () => {
    const f = createTestFight({ seed: 1, mechanics: [] });
    const [c, r] = tileNear(f, 10);
    const p = f.place('beam', c, r);
    if (!p.ok) throw new Error(p.reason);
    const q1 = f.trainQuote(p.tower.id, 1);
    expect(q1.xp).toBe(RULES.xpToNext(1));
    expect(q1.cost).toBe(Math.ceil(RULES.xpToNext(1) * trainRate(0)));
    f.addGold(5000 - f.gold);
    const qm = f.trainQuote(p.tower.id, 'max');
    expect(qm.levels).toBeGreaterThan(3);
    const res = f.train(p.tower.id, 'max');
    expect(res.ok).toBe(true);
    expect(p.tower.level).toBe(1 + qm.levels);
    expect(f.gold).toBeGreaterThanOrEqual(0);
  });

  test('builds: buy and pickSecondary go through the model; illegal builds are refused', () => {
    const f = createTestFight({ seed: 1, mechanics: [] });
    const [c, r] = tileNear(f, 10);
    const p = f.place('gunner', c, r);
    if (!p.ok) throw new Error(p.reason);
    const id = p.tower.id;
    const no = f.pickSecondary(id, 'arc');
    expect(no.ok).toBe(false);                          // level 1
    f.setLevel(id, 10);
    expect(f.buy(id, 'p:gunner/fire-rate').ok).toBe(true);
    expect(p.tower.build.ranks['p:gunner/fire-rate']).toBe(1);
    expect(p.tower.sheet.stats.rate).toBeCloseTo(10 * 1.15, 5);
    expect(f.pickSecondary(id, 'arc').ok).toBe(true);
    expect(p.tower.sheet.has['arc.charge']).toBe(true);
    // a build with a node the tower cannot own yet
    const bad = f.setBuild(id, { ...p.tower.build, ranks: { ...p.tower.build.ranks, 'p:gunner/gatling': 1 } });
    expect(bad.ok).toBe(false);
    // another weapon's build
    const other = f.setBuild(id, { ...p.tower.build, weapon: 'beam' });
    expect(other.ok).toBe(false);
    expect(f.respec(id).ok).toBe(true);
    expect(p.tower.build.secondary).toBe(null);
    expect(p.tower.pointsFree).toBe(10);
  });
});

describe('the end-to-end path', () => {
  test('a tower fires, damage comes from the sheet, a kill pays gold and experience', () => {
    const f = createTestFight({ seed: 3, mechanics: [] });
    const [c, r] = tileNear(f, 12);
    const p = f.place('railgun', c, r);   // instant line: the first hit lands at once
    if (!p.ok) throw new Error(p.reason);
    const e = f.spawn('mite', { d: 12, hp: 1000, speed: 0, armor: 0 });
    const gold0 = f.gold;
    const evs = collect(f, 60 * 4);
    const hits = evs.filter((x) => (x.type === 'hit' || x.type === 'crit') && x.enemy === e.id);
    expect(hits.length).toBeGreaterThan(0);
    const dmg = p.tower.sheet.stats.damage;
    for (const h of hits) expect([dmg, dmg * p.tower.sheet.stats.critMult].some((v) => Math.abs(v - h.amount) < 1e-6 || h.amount < v)).toBe(true);
    expect(hits[0].amount === dmg || hits[0].amount === dmg * 2).toBe(true);
    const kill = evs.find((x) => x.type === 'kill' && x.enemy === e.id);
    expect(kill).toBeDefined();
    expect(f.gold).toBeGreaterThan(gold0);
    expect(p.tower.kills).toBe(1);
    expect(p.tower.xp).toBeGreaterThan(0);
  });

  test('a real run: waves come, towers level up, the gate falls in the end', () => {
    const f = createFight({ seed: 11, mechanics: [] });
    const spots: [number, number][] = [];
    for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) if (f.buildable(c, r)) spots.push([c, r]);
    spots.sort((a, b) => Math.abs(a[1] - 6.5) - Math.abs(b[1] - 6.5));
    f.callWave();
    let i = 0;
    for (let k = 0; k < 60 * 60 * 30 && !f.over; k++) {
      if (f.placeQuote().afford && i < spots.length) f.place(i % 2 ? 'gunner' : 'railgun', spots[i][0], spots[i++][1]);
      f.step();
      f.drainEvents();
    }
    expect(f.wave).toBeGreaterThan(5);
    expect(f.stats.kills).toBeGreaterThan(50);
    expect(Math.max(...f.towers.map((t) => t.level))).toBeGreaterThan(3);
    expect(f.over).toBe(true);
  });

  test('the same seed and commands give the same fight', () => {
    const play = () => {
      const f = createTestFight({ seed: 5, mechanics: EXAMPLES });
      const [c, r] = tileNear(f, 8);
      f.place('gunner', c, r);
      f.callWave();
      f.run(60 * 40);
      return [f.time, f.gold, f.gate, f.stats.kills, f.stats.dealt, f.towers[0].xp, f.enemies.length].join(',');
    };
    expect(play()).toBe(play());
  });
});

describe('the damage pipeline', () => {
  test('flat armour per hit with a floor; armour ignored lowers it', () => {
    const f = createTestFight({ seed: 2, mechanics: [] });
    const [c, r] = tileNear(f, 12);
    const p = f.place('railgun', c, r);
    if (!p.ok) throw new Error(p.reason);
    const dmg = p.tower.sheet.stats.damage;                // 160, railgun ignores no armour without its mechanic
    const e = f.spawn('brute', { d: 12, hp: 1e9, speed: 0, armor: dmg - 10 });
    const evs = collect(f, 30).filter((x) => x.type === 'hit' && x.enemy === e.id);
    expect(evs.length).toBeGreaterThan(0);
    expect(evs[0].amount).toBeCloseTo(dmg * 0.25, 6);     // 10 left after armour is below the 25% floor
  });

  test('ONE cap on extra damage taken: exposed far above the cap doubles damage, no more', () => {
    const EXPOSED = defineTag({ id: 'test.exposed', perTower: false, role: 'exposed' });
    const expose = defineMechanic({
      id: 'railgun.pierce',                                // a mechanic the root grants, so it is on
      hooks: { preHit(ctx, hit) { ctx.setTag(hit.enemy, EXPOSED, 5); } },
    });
    const f = createTestFight({ seed: 2, mechanics: [expose] });
    const [c, r] = tileNear(f, 12);
    const p = f.place('railgun', c, r);
    if (!p.ok) throw new Error(p.reason);
    const e = f.spawn('mite', { d: 12, hp: 1e9, speed: 0, armor: 0 });
    const evs = collect(f, 80).filter((x) => x.type === 'hit' && x.enemy === e.id);
    expect(evs.length).toBeGreaterThan(1);
    expect(evs[1].amount).toBeCloseTo(p.tower.sheet.stats.damage * 2, 6);
  });

  test('stuns are weakened on champions and bosses and followed by immunity', () => {
    const stunner = defineMechanic({ id: 'railgun.pierce', hooks: { hit(ctx, hit) { ctx.stun(hit.enemy, 2); } } });
    const f = createTestFight({ seed: 2, mechanics: [stunner] });
    const [c, r] = tileNear(f, 12);
    f.place('railgun', c, r);
    const boss = f.spawn('boss', { d: 12, hp: 1e9, speed: 0.3 });
    const evs = collect(f, 60 * 3).filter((x) => x.type === 'stun' && x.enemy === boss.id);
    expect(evs.length).toBeGreaterThan(0);
    expect(evs[0].amount).toBeCloseTo(0.5, 6);            // 2 s x 0.25 on a boss
    expect(evs.length).toBeLessThanOrEqual(1);            // then 4 s of immunity
  });
});

describe('loop guards', () => {
  const setup = (m: MechanicImpl<any>) => {
    const f = createTestFight({ seed: 4, mechanics: [m] });
    const [c, r] = tileNear(f, 12);
    f.place('railgun', c, r);
    for (let k = 0; k < 30; k++) f.spawn('mite', { d: 11 + k * 0.08, off: ((k % 5) - 2) * 0.08, hp: 1e9, speed: 0 });
    return f;
  };

  test('an explosion never sets off an explosion (makes), even when it listens to explosions', () => {
    const boom = defineMechanic({
      id: 'railgun.pierce', makes: 'explosion', listens: ['attack', 'explosion'],
      hooks: { hit(ctx, hit) { ctx.explode(hit.x, hit.y, 1, 10); } },
    });
    const f = setup(boom);
    const evs = collect(f, 60);
    const blasts = evs.filter((x) => x.type === 'explosion').length;
    const shots = evs.filter((x) => x.type === 'fire').length;
    expect(blasts).toBe(shots);                           // one per attack hit (railgun line hits 1 here)
    expect(f.stats.dropped).toBe(0);
  });

  test('`again` allows its own kind up to a depth; MAX_DEPTH and budgets stop a mechanic with no guard', () => {
    const deep = defineMechanic({
      id: 'railgun.pierce', makes: 'explosion', again: 2, listens: ['attack', 'explosion'],
      hooks: { hit(ctx, hit) { if (ctx.chance(1, true)) ctx.explode(hit.x, hit.y, 0.3, 1); } },
    });
    const f = setup(deep);
    collect(f, 10);
    const wild = defineMechanic({
      id: 'railgun.pierce', listens: ['attack', 'explosion', 'effect'],
      hooks: { hit(ctx, hit) { ctx.explode(hit.x, hit.y, 1, 1); } },
    });
    const g = setup(wild);
    const t0 = performance.now();
    collect(g, 30);
    expect(performance.now() - t0).toBeLessThan(3000);
    expect(g.stats.dropped).toBeGreaterThan(0);           // the depth limit and budgets cut it, nothing hangs
  });
});

describe('registry and coverage', () => {
  test('every mechanic id of the data is listed; coverage counts implementations and unread stats', () => {
    const none = coverage([]);
    expect(none.total).toBeGreaterThan(200);
    expect(none.implemented).toBe(0);
    const ex = coverage(EXAMPLES);
    expect(ex.implemented).toBe(3);
    expect(ex.unknown).toEqual([]);
    expect(coverage([defineMechanic({ id: 'gunner.typo', hooks: {} })]).unknown).toEqual(['gunner.typo']);
    expect(none.unreadStats).not.toContain('damage');
  });

  test('report: the registry today (prints, never fails)', () => {
    const dir = join(import.meta.dir, '../src/rpg/sim/mechanics');
    const files: string[] = [];
    const walk = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (n.endsWith('.ts') && n !== 'examples.ts') files.push(p); } };
    walk(dir);
    const cov = coverage(ALL_MECHANICS, files.map((p) => readFileSync(p, 'utf8')));
    const byOwner = new Map<string, [number, number]>();
    for (const m of cov.mechanics) { const k = m.owner.replace(/^[ps]:/, '').split('+')[0]; const v = byOwner.get(k) ?? [0, 0]; v[1]++; if (m.implemented) v[0]++; byOwner.set(k, v); }
    console.log(`mechanics implemented ${cov.implemented}/${cov.total}; ` + [...byOwner].map(([k, [a, b]]) => `${k} ${a}/${b}`).join(', ') + `; unread stats ${cov.unreadStats.length}; unknown ${cov.unknown.join(', ') || 'none'}`);
    expect(cov.unknown).toEqual([]);
  });

  test('a tag declared twice must agree', () => {
    const a = defineTag({ id: 'test.twice', perTower: true });
    expect(defineTag({ id: 'test.twice', perTower: true })).toBe(a);
    expect(() => defineTag({ id: 'test.twice', perTower: false })).toThrow();
  });
});

describe('the three worked examples', () => {
  test('(1) hit counter: every Nth hit repeats the attack once; repeats do not count', () => {
    const f = createTestFight({ seed: 6, mechanics: [exampleCount] });
    const [c, r] = tileNear(f, 12);
    const p = f.place('railgun', c, r);
    if (!p.ok) throw new Error(p.reason);
    f.setLevel(p.tower.id, 9);
    expect(f.pickSecondary(p.tower.id, 'gunner').ok).toBe(true);
    expect(f.buy(p.tower.id, 's:gunner/hit-counter').ok).toBe(true);
    expect(p.tower.sheet.has['gunner.count']).toBe(true);
    f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0 });
    const evs = collect(f, 60 * 20).filter((x) => x.type === 'fire');
    const attacks = evs.filter((x) => x.cause === 'attack').length;
    const repeats = evs.filter((x) => x.cause === 'repeat').length;
    const nth = p.tower.sheet.stats['gunner.nth'];
    expect(attacks).toBeGreaterThan(nth * 3);
    expect(repeats).toBe(Math.floor(attacks / nth));
  });

  test('(2) charge and discharge: hits fill charge, a full enemy discharges at most once a second and jumps', () => {
    const f = createTestFight({ seed: 6, mechanics: [exampleCharge] });
    const [c, r] = tileNear(f, 12);
    const p = f.place('gunner', c, r);
    if (!p.ok) throw new Error(p.reason);
    f.setLevel(p.tower.id, 8);
    expect(f.pickSecondary(p.tower.id, 'arc').ok).toBe(true);
    const e = f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0 });
    for (let k = 1; k <= 3; k++) f.spawn('mite', { d: 12 + k * 0.4, hp: 1e12, speed: 0 });
    const evs = collect(f, 60 * 5);
    const target = p.tower.target;                       // 'first': the mite furthest along
    expect(target).not.toBe(e.id);
    const discharges = evs.filter((x) => x.type === 'hit' && x.cause === 'discharge' && x.enemy === target).length;
    const jumps = evs.filter((x) => x.type === 'chain' && x.name === 'arc.charge').length;
    expect(discharges).toBeGreaterThanOrEqual(3);
    expect(discharges).toBeLessThanOrEqual(5);           // 10 hits/s x 10 charge: full every second, guard 1 s
    expect(jumps).toBeGreaterThanOrEqual(discharges);    // 2 jumps each when enemies are near
    expect(evs.some((x) => x.type === 'hit' && x.cause === 'chain' && x.enemy !== target)).toBe(true);
  });

  test('(3) focus: climbs while firing at one target, resets when the target switches', () => {
    const f = createTestFight({ seed: 6, mechanics: [exampleFocus] });
    const [c, r] = tileNear(f, 12);
    const p = f.place('beam', c, r);
    if (!p.ok) throw new Error(p.reason);
    const a = f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0 });
    f.run(60 * 3);
    expect(p.tower.target).toBe(a.id);
    expect(p.tower.focus).toBeGreaterThan(0.45);          // 10%/s for 3 s of a 60% cap
    f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });   // further along: 'first' switches to it
    f.run(2);
    expect(p.tower.target).not.toBe(a.id);
    expect(p.tower.focus).toBeLessThan(0.05);
  });
});

describe('effect primitives', () => {
  /** A Cannon with the Railgun mastery: two mechanics on one tower (an actor and an observer); its shells are made
   *  instant lines by the actor's fire hook (delivery is writable). */
  const towerWith = (actor: MechanicImpl<any>, observer: MechanicImpl<any>, seed: number) => {
    const f = createTestFight({ seed, mechanics: [actor, observer] });
    const [c, r] = tileNear(f, 12);
    const p = f.place('cannon', c, r);
    if (!p.ok) throw new Error(p.reason);
    f.setLevel(p.tower.id, 8);
    expect(f.pickSecondary(p.tower.id, 'railgun').ok).toBe(true);
    expect(p.tower.sheet.has['cannon+railgun.pierce'] && p.tower.sheet.has['railgun.breach']).toBe(true);
    return f;
  };

  test('explosion hits know their group size; a death hook fires whoever kills a tagged enemy', () => {
    const LIMPET = defineTag({ id: 'test.limpet', perTower: true });
    const sizes: number[] = [];
    let deaths = 0;
    const actor = defineMechanic({
      id: 'cannon+railgun.pierce', makes: 'explosion',
      hooks: {
        fire(_ctx, shot) { shot.delivery = 'line'; },
        hit(ctx, hit) { ctx.addTag(hit.enemy, LIMPET, 1); ctx.explode(hit.x, hit.y, 1.5, 1); },
        death() { deaths++; },
      },
    });
    const observer = defineMechanic({ id: 'railgun.breach', listens: ['explosion'], hooks: { hit(_ctx, hit) { sizes.push(hit.groupSize); } } });
    const f = towerWith(actor, observer, 8);
    f.spawn('mite', { d: 12, hp: 1e9, speed: 0 });
    f.spawn('mite', { d: 12.3, hp: 1e9, speed: 0 });
    f.spawn('mite', { d: 11.7, hp: 1e9, speed: 0 });
    f.run(30);
    expect(sizes.length).toBeGreaterThan(0);
    expect(sizes.every((n) => n === 3)).toBe(true);
    // another tower (no mechanics of its own) kills the tagged enemy: the tagger's death hook runs
    const target = f.enemy(f.towers[0].target)!;
    const [c2, r2] = tileNear(f, 12);
    expect(f.place('gunner', c2, r2).ok).toBe(true);
    (target as { hp: number }).hp = 1;
    f.run(60);
    expect(deaths).toBeGreaterThanOrEqual(1);
  });

  test('launch: an instant line from a point; zones hurt what stands inside; links end when an end dies', () => {
    let landed = 0, expired = '';
    const actor = defineMechanic<{ done: boolean }>({
      id: 'cannon+railgun.pierce', makes: 'projectile', state: () => ({ done: false }),
      hooks: {
        fire(_ctx, shot) { shot.delivery = 'line'; },
        hit(ctx, hit) {
          if (ctx.state.done) return;
          ctx.state.done = true;
          const other = ctx.nearest(hit.x, hit.y, 3, hit.enemy)!;
          ctx.launch({ kind: 'slug', delivery: 'line', x: hit.x, y: hit.y, target: other, damage: 7, reach: 4 });
          ctx.zone({ kind: 'field', x: hit.x, y: hit.y, r: 1, seconds: 1, dps: 40 });
          ctx.link({ kind: 'tether', a: hit.enemy, b: other, seconds: 10, dps: 4 });
        },
        expire(_ctx, _thing, why) { if (why !== 'time') expired = why; },
      },
    });
    const observer = defineMechanic({
      id: 'railgun.breach', listens: ['projectile'],
      hooks: { land(_ctx, l) { if (l.shot.cause === 'projectile') landed += l.hits.length; } },
    });
    const f = towerWith(actor, observer, 9);
    f.spawn('mite', { d: 12, hp: 1e9, speed: 0 });
    const b = f.spawn('mite', { d: 12.5, hp: 1e9, speed: 0 });
    const evs = collect(f, 30);
    expect(landed).toBeGreaterThan(0);
    expect(evs.some((x) => x.type === 'hit' && x.cause === 'zone')).toBe(true);
    expect(f.links.some((l) => l.kind === 'tether')).toBe(true);
    (b as { hp: number }).hp = 0.5;
    collect(f, 60);
    expect(f.links.some((l) => l.kind === 'tether')).toBe(false);
    expect(expired).toBe('died');
  });
});
