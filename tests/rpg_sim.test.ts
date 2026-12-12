// The fight's core (src/rpg/sim): commands, the end-to-end path, the damage pipeline, the loop guards, the
// registry and coverage, and the three worked examples of the mechanic API.
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  coverage, createFight, createTestFight, defineMechanic, defineTag, shotFlag as shotFlagOf, type FightEvent, type FightTest, type MechanicImpl,
} from '../src/rpg/sim';
import { ALL_MECHANICS } from '../src/rpg/sim/mechanics';
import { EXAMPLES, exampleCharge, exampleCount, exampleFocus } from '../src/rpg/sim/mechanics/examples';
import { ARMOR_FLOOR, CALL_BONUS, GATE, GATE_REGEN, KINDS, LEAK, MOVE, PRICE, SELL, START_GOLD, STATUS_RULE, trainRate } from '../src/rpg/sim/rules';
import { RULES } from '../src/rpg/data/rules';
import { WEAPONS } from '../src/rpg/data';
import { newBuild, sheet as modelSheet } from '../src/rpg/model';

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
    expect(value).toBe(Math.floor(PRICE.base * SELL.price + (tr.ok ? tr.cost : 0) * SELL.training));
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
    const rate0 = p.tower.sheet.stats.rate;
    expect(f.buy(id, 'p:gunner/speed').ok).toBe(true);
    expect(p.tower.build.ranks['p:gunner/speed']).toBe(1);
    // the sheet the fight took is the model's sheet of that build (the node's numbers live in the data)
    expect(p.tower.sheet.stats.rate).toBeCloseTo(modelSheet({ ...newBuild('gunner', 10), ranks: { ...p.tower.build.ranks } }).stats.rate, 9);
    const mod = WEAPONS.gunner.primary.find((n) => n.id === 'p:gunner/speed')!.ranks[0].mods!.find((m) => m.stat === 'rate')!;
    if (mod.op === 'pct') expect(p.tower.sheet.stats.rate).toBeCloseTo(rate0 * (1 + mod.value / 100), 5);
    else expect(p.tower.sheet.stats.rate).toBeGreaterThan(rate0);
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
    expect(p.tower.pointsFree).toBe(p.tower.level);              // one point per level, all back after the reset
  });
});

describe('the end-to-end path', () => {
  test('a tower fires, damage comes from the sheet, a kill pays gold and experience', () => {
    const f = createTestFight({ seed: 3, mechanics: [] });
    const [c, r] = tileNear(f, 12);
    const p = f.place('railgun', c, r);   // instant line: the first hit lands at once
    if (!p.ok) throw new Error(p.reason);
    // a mite with more health than one slug (GUNS' ladder: the Railgun hits for 1,430) so the first hit is a whole one
    const e = f.spawn('mite', { d: 12, hp: 3 * p.tower.sheet.stats.damage * p.tower.sheet.stats.critMult, speed: 0, armor: 0 });
    const gold0 = f.gold;
    const evs = collect(f, 60 * 12);
    const hits = evs.filter((x) => (x.type === 'hit' || x.type === 'crit') && x.enemy === e.id);
    expect(hits.length).toBeGreaterThan(0);
    const dmg = p.tower.sheet.stats.damage;
    for (const h of hits) expect([dmg, dmg * p.tower.sheet.stats.critMult].some((v) => Math.abs(v - h.amount) < 1e-6 || h.amount < v)).toBe(true);
    expect(Math.abs(hits[0].amount - dmg) < 1e-6 || Math.abs(hits[0].amount - dmg * p.tower.sheet.stats.critMult) < 1e-6).toBe(true);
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
    // changed with the enemy framework: the weapon stat armourPen (the Railgun ignores 40%) lowers the armour
    const dmg = p.tower.sheet.stats.damage, pen = p.tower.sheet.stats.armourPen ?? 0;
    const e = f.spawn('brute', { d: 12, hp: 1e9, speed: 0, armor: (dmg - 10) / (1 - pen) });
    const evs = collect(f, 60 * 3).filter((x) => x.type === 'hit' && x.enemy === e.id);
    expect(evs.length).toBeGreaterThan(0);
    expect(evs[0].amount).toBeCloseTo(dmg * ARMOR_FLOOR, 6);   // 10 left after armour is below the floor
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
    const evs = collect(f, 60 * 6).filter((x) => x.type === 'hit' && x.enemy === e.id);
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
    expect(evs[0].amount).toBeCloseTo(2 * STATUS_RULE.boss.stun, 6);   // 2 s, weakened on a boss
    expect(STATUS_RULE.boss.stun * 2 + STATUS_RULE.boss.immune).toBeGreaterThan(3);
    expect(evs.length).toBeLessThanOrEqual(1);            // then the boss's immunity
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
    // the lanes rebuild made the catalogue smaller (far fewer nodes, so fewer mechanics); it is still well over a hundred
    expect(none.total).toBeGreaterThan(120);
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
    // Since the lanes redesign no node of the data grants gunner.count any more (the Gunner as a second weapon adds
    // its wind-up, gunner.windUp, through the pairing's gateway): the worked example runs under that id on a
    // Beam with the Gunner as its second weapon (the sheet carries gunner.nth and gunner.countPower). (Was a Missile
    // Launcher: since GUNS' bands the Gunner adds salvos on the slow guns, not its wind-up.)
    const f = createTestFight({ seed: 6, mechanics: [{ ...exampleCount, id: 'beam+gunner.spin' }] });
    const [c, r] = tileNear(f, 12);
    const p = f.place('beam', c, r);
    if (!p.ok) throw new Error(p.reason);
    f.setLevel(p.tower.id, 9);
    expect(f.pickSecondary(p.tower.id, 'gunner').ok).toBe(true);
    expect(p.tower.sheet.has['beam+gunner.spin']).toBe(true);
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

/* ======================================================================================================
 * Phase 2: deliveries, the run, saves.
 * ====================================================================================================== */

/** A tower of `weapon` near lane distance d with one mechanic that changes its shots (fire hook). */
function shooter(weapon: 'gunner' | 'cannon' | 'missile' | 'railgun' | 'arc' | 'beam', d: number, fire?: (shot: import('../src/rpg/sim').Shot) => void, extra: MechanicImpl<any>[] = []) {
  const root: Record<string, string> = { cannon: 'cannon.blast', missile: 'missile.homing', railgun: 'railgun.pierce', arc: 'arc.chain', beam: 'beam.focus' };
  const ms: MechanicImpl<any>[] = [...extra];
  if (fire) {
    if (weapon === 'gunner') throw new Error('the gunner root grants nothing: use another weapon');
    ms.push(defineMechanic({ id: root[weapon], hooks: { fire(_ctx, shot) { fire(shot); } } }));
  }
  const f = createTestFight({ seed: 21, mechanics: ms });
  const [c, r] = tileNear(f, d);
  const p = f.place(weapon, c, r);
  if (!p.ok) throw new Error(p.reason);
  return { f, t: p.tower };
}

describe('deliveries', () => {
  test('a flying shot pierces in flight: enemies behind the target are hit in order, losing damage', () => {
    const { f } = shooter('missile', 12, (s) => { s.delivery = 'projectile'; s.speed = 20; s.homing = false; s.pierce = 2; s.pierceLoss = 0.5; });
    const a = f.spawn('brute', { d: 12, hp: 1e9, speed: 0, armor: 0 });
    const b = f.spawn('brute', { d: 11.8, hp: 1e9, speed: 0, armor: 0 });
    const evs = collect(f, 40).filter((x) => (x.type === 'hit' || x.type === 'crit') && x.amount > 0);
    expect(evs.some((x) => x.enemy === a.id)).toBe(true);
    // the two stand 0.2 apart on the lane: the shot passes through both, the second taking half (crits aside)
    const ia = evs.findIndex((x) => x.enemy === a.id), ib = evs.findIndex((x) => x.enemy === b.id);
    expect(ib).toBeGreaterThanOrEqual(0);
    const first = evs[Math.min(ia, ib)], second = evs[Math.max(ia, ib)];
    if (first.type === 'hit' && second.type === 'hit') expect(second.amount).toBeCloseTo(first.amount * 0.5, 6);
  });

  test('missiles steer onto a moving target and hit it; a lobbed shell leads its target along the lane', () => {
    const m = shooter('missile', 14);
    const e = m.f.spawn('runner', { d: 13, hp: 1e9, speed: 2.4, armor: 0 });
    // GUNS' ladder: a salvo of two missiles every two seconds
    const hits = collect(m.f, 60 * 5).filter((x) => (x.type === 'hit' || x.type === 'crit') && x.enemy === e.id);
    expect(hits.length).toBeGreaterThanOrEqual(2);   // one whole salvo lands on the runner before it is out of reach
    const c = shooter('cannon', 14);
    const g = c.f.spawn('mite', { d: 13, hp: 1e9, speed: 1.2, armor: 0 });
    const shells = collect(c.f, 180);
    const fired = shells.filter((x) => x.type === 'fire').length;
    const landed = shells.filter((x) => (x.type === 'hit' || x.type === 'crit') && x.enemy === g.id).length;
    expect(fired).toBeGreaterThan(2);
    expect(landed).toBeGreaterThanOrEqual(fired - 1);        // the lead puts nearly every shell on it
  });

  test('a guided shell follows a target that stops; an unguided one lands where it was going', () => {
    const run = (homing: boolean) => {
      const { f } = shooter('cannon', 14, (s) => { s.homing = homing; });
      const e = f.spawn('mite', { d: 13, hp: 1e9, speed: 1.5, armor: 0 });
      f.step();                                            // the shell leaves, leading a moving target
      (e as unknown as { speed: number }).speed = 0;       // then the target stops dead
      return collect(f, 50).filter((x) => x.type === 'hit' && x.enemy === e.id).length;
    };
    expect(run(true)).toBeGreaterThan(0);
    expect(run(false)).toBe(0);
  });

  test('bolts and beam ticks pierce only BEHIND their target', () => {
    const { f, t } = shooter('arc', 12, (s) => { s.pierce = 3; });
    const target = f.spawn('brute', { d: 12, hp: 1e9, speed: 0, armor: 0 });
    collect(f, 2);
    expect(t.target).toBe(target.id);
    const ang = Math.atan2(target.y - t.y, target.x - t.x);
    const evs = collect(f, 60);
    const hitIds = new Set(evs.filter((x) => x.type === 'hit' || x.type === 'crit').map((x) => x.enemy));
    for (const e of f.enemies) {
      const along = (e.x - t.x) * Math.cos(ang) + (e.y - t.y) * Math.sin(ang);
      const targetAlong = (target.x - t.x) * Math.cos(ang) + (target.y - t.y) * Math.sin(ang);
      if (hitIds.has(e.id) && e !== target) expect(along).toBeGreaterThan(targetAlong);
    }
  });

  test('a link can ride on a missile and a zone can follow it; both end when it lands', () => {
    let ended = 0;
    const rider = defineMechanic<{ done: boolean }>({
      id: 'missile.warhead', state: () => ({ done: false }), makes: 'link',
      hooks: {
        tick(ctx) {
          if (ctx.state.done) return;
          const p = ctx.projectiles()[0];
          const e = ctx.target;
          if (!p || !e) return;
          ctx.state.done = true;
          ctx.link({ kind: 'beam', a: null, from: p, b: e, seconds: 9, dps: 10 });
          ctx.zone({ kind: 'field', x: p.x, y: p.y, r: 0.5, seconds: 9, follow: p });
        },
        expire() { ended++; },
      },
    });
    const { f } = shooter('missile', 14, undefined, [rider]);
    f.spawn('brute', { d: 13, hp: 1e9, speed: 0, armor: 0 });
    collect(f, 3);
    expect(f.links.length + f.fields.length).toBeGreaterThan(0);
    collect(f, 240);
    expect(ended).toBe(2);
  });
});

describe('the run', () => {
  test('moving keeps build and experience, costs 10% of the purchase price (not the training), and pauses the tower', () => {
    const f = createTestFight({ seed: 1, mechanics: [] });
    const [c, r] = tileNear(f, 10);
    const p = f.place('gunner', c, r);
    if (!p.ok) throw new Error(p.reason);
    f.addGold(1000);
    f.train(p.tower.id, 3);
    const lv = p.tower.level;
    expect(p.tower.spent).toBeGreaterThan(p.cost);
    const [c2, r2] = tileNear(f, 25);
    const q = f.moveQuote!(p.tower.id, c2, r2);
    expect(q.cost).toBe(Math.ceil(p.cost * 0.1));
    const g = f.gold;
    expect(f.move!(p.tower.id, c2, r2).ok).toBe(true);
    expect([p.tower.c, p.tower.r]).toEqual([c2, r2]);
    expect(p.tower.level).toBe(lv);
    expect(f.gold).toBe(g - q.cost);
    f.spawn('mite', { d: 25, hp: 1e9, speed: 0 });
    expect(collect(f, 30).some((x) => x.type === 'fire')).toBe(false);   // still paused
    expect(collect(f, 60).some((x) => x.type === 'fire')).toBe(true);
    expect(f.move!(p.tower.id, 4, 2).ok).toBe(false);                     // the lane
  });

  test('thickest is offered to area weapons only', () => {
    const f = createTestFight({ seed: 1, mechanics: [] });
    f.addGold(1000);
    const [c, r] = tileNear(f, 10);
    const g = f.place('gunner', c, r);
    const [c2, r2] = tileNear(f, 20);
    const k = f.place('cannon', c2, r2);
    if (!g.ok || !k.ok) throw new Error('place');
    expect(f.modes(g.tower.id)).not.toContain('thickest');
    expect(f.setTargeting(g.tower.id, 'thickest').ok).toBe(false);
    expect(f.setTargeting(k.tower.id, 'thickest').ok).toBe(true);
  });

  test('assists: a tower that only stuns earns experience when another kills, at most its own damage experience', () => {
    const stunner = defineMechanic({ id: 'railgun.pierce', hooks: { preHit(_ctx, hit) { hit.amount = 1; }, hit(ctx, hit) { ctx.stun(hit.enemy, 0.2); } } });
    const f = createTestFight({ seed: 3, mechanics: [stunner] });
    const [c, r] = tileNear(f, 12);
    const helper = f.place('railgun', c, r);
    const [c2, r2] = tileNear(f, 12);
    const killer = f.place('gunner', c2, r2);
    if (!helper.ok || !killer.ok) throw new Error('place');
    f.callWave();                                         // a real wave, so enemies are worth experience
    f.run(60 * 30);
    expect(helper.tower.xp + (helper.tower.level - 1) * 1e6).toBeGreaterThan(0);
    // capped: the helper's assist experience never exceeds its own (tiny) damage experience by more than x1
    expect(helper.tower.level).toBeLessThanOrEqual(killer.tower.level);
  });

  // Changed with the enemy framework (ENEMIES_BUILD.md): a Splitter releases 3 Splitlings of 30% of a Grunt's health
  // (no longer 4 riders sharing half its own); tests/rpg_enemies_core.test.ts has the spawning rules.
  test('splitters release their Splitlings', () => {
    const f = createTestFight({ seed: 1, mechanics: [] });
    const [c, r] = tileNear(f, 12);
    f.place('railgun', c, r);
    const s = f.spawn('splitter', { d: 12, hp: 100, speed: 0, armor: 0 });
    collect(f, 60);
    expect(f.enemy(s.id)).toBe(null);
    const riders = f.enemies.filter((e) => e.arch === 'splitling');
    expect(riders.length + f.stats.kills - 1).toBeGreaterThanOrEqual(3);
    for (const m of riders) expect(m.child).toBe(true);
  });

  test('training may take a tower to the level cap; the difficulty option scales enemy health', () => {
    const f = createTestFight({ seed: 1, mechanics: [], difficulty: 0.5 });
    const [c, r] = tileNear(f, 12);
    const p = f.place('beam', c, r);
    if (!p.ok) throw new Error(p.reason);
    f.addGold(1e9);
    expect(f.train(p.tower.id, 'max').ok).toBe(true);
    expect(p.tower.level).toBe(RULES.levelCap);
    expect(f.train(p.tower.id, 1).ok).toBe(false);
    const g = createTestFight({ seed: 1, mechanics: [] });
    g.callWave(); f.callWave();
    g.run(60 * 3); f.run(60 * 3);
    const hp = (x: FightTest) => x.enemies.reduce((s, e) => s + e.maxHp, 0) / Math.max(1, x.enemies.length);
    expect(hp(f) / hp(g)).toBeCloseTo(0.5, 1);
  });
});

describe('saves', () => {
  test('between waves a save is the board as it stands, and loads to the same state', async () => {
    const { loadFight } = await import('../src/rpg/sim/fight');
    const f = createTestFight({ seed: 13, mechanics: [] });
    const [c, r] = tileNear(f, 10);
    const p = f.place('railgun', c, r);
    if (!p.ok) throw new Error(p.reason);
    f.addGold(2000);
    f.train(p.tower.id, 9);
    expect(f.buy(p.tower.id, 'p:railgun/speed').ok).toBe(true);
    const sv = f.save!();
    const json = JSON.parse(JSON.stringify(sv));
    const g = loadFight(json, { mechanics: [] });
    expect(g.gold).toBe(f.gold);
    expect(g.wave).toBe(f.wave);
    expect(g.towers.map((t) => [t.id, t.weapon, t.level, t.xp, t.c, t.r, JSON.stringify(t.build.ranks)])).toEqual(f.towers.map((t) => [t.id, t.weapon, t.level, t.xp, t.c, t.r, JSON.stringify(t.build.ranks)]));
    // the same commands after a load give the same fight
    const play = () => { const h = loadFight(JSON.parse(JSON.stringify(sv)), { mechanics: [] }); h.callWave(); for (let k = 0; k < 600; k++) h.step(); return [h.gold, h.stats.kills, h.towers[0].xp].join(','); };
    expect(play()).toBe(play());
  });

  test('during a wave a save is the board when that wave was sent', async () => {
    const { loadFight } = await import('../src/rpg/sim/fight');
    const f = createTestFight({ seed: 14, mechanics: [] });
    const [c, r] = tileNear(f, 10);
    f.place('gunner', c, r);
    const goldBefore = f.gold;
    f.callWave();
    f.run(60 * 8);
    expect(f.enemies.length + f.stats.kills).toBeGreaterThan(0);
    const sv = f.save!();
    expect(sv.wave).toBe(0);
    expect(sv.gold).toBe(goldBefore);
    const g = loadFight(sv, { mechanics: [] });
    expect(g.enemies.length).toBe(0);
    expect(g.nextWave().wave).toBe(1);
    expect(() => loadFight({ ...sv, v: 2 as 1 })).toThrow();
  });
});

describe('API additions from the implementers (phase 2)', () => {
  const railTower = (ms: MechanicImpl<any>[], seed = 31) => {
    const f = createTestFight({ seed, mechanics: ms });
    const [c, r] = tileNear(f, 12);
    const p = f.place('railgun', c, r);
    if (!p.ok) throw new Error(p.reason);
    return { f, t: p.tower };
  };

  test('a chain whose origin died in the very hit still jumps, from where it stood', () => {
    const m = defineMechanic({ id: 'railgun.pierce', makes: 'chain', hooks: { hit(ctx, hit) { ctx.chain(hit.enemy, { amount: 10, jumps: 2, range: 1.5, share: 1 }); } } });
    const { f } = railTower([m]);
    const a = f.spawn('mite', { d: 12, hp: 1, speed: 0 });
    f.spawn('mite', { d: 12.5, hp: 1e9, speed: 0 });
    f.spawn('mite', { d: 13, hp: 1e9, speed: 0 });
    const evs = collect(f, 5);
    expect(evs.some((x) => x.type === 'kill' && x.enemy === a.id)).toBe(true);
    expect(evs.filter((x) => x.type === 'chain').length).toBe(2);
  });

  test('the core applies the rebound share; per-jump delays spread a chain over time', () => {
    const amounts: number[] = [];
    const rebound = defineMechanic({ id: 'railgun.pierce', makes: 'chain', hooks: { hit(ctx, hit) { if (ctx.ready(99)) ctx.chain(hit.enemy, { amount: 100, jumps: 3, range: 1.5, share: 1, rebound: 0.5 }); } } });
    const watch = defineMechanic({ id: 'railgun.breach', listens: ['chain'], hooks: { hit(_ctx, hit) { amounts.push(hit.amount); } } });
    const f = createTestFight({ seed: 5, mechanics: [rebound, watch] });
    const [c, r] = tileNear(f, 12);
    const p = f.place('cannon', c, r);                     // a Cannon with the Railgun mastery carries both ids
    if (!p.ok) throw new Error(p.reason);
    f.setLevel(p.tower.id, 8);
    f.pickSecondary(p.tower.id, 'railgun');
    // the actor is on railgun.pierce, which this tower lacks: use its own railgun.passThrough instead
    void rebound;
    const actor = defineMechanic({ id: 'railgun.passThrough', makes: 'chain', hooks: { hit(ctx, hit) { if (ctx.ready(99)) ctx.chain(hit.enemy, { amount: 100, jumps: 3, range: 1.5, share: 1, rebound: 0.5, delay: 0.5 }); } } });
    const g = createTestFight({ seed: 5, mechanics: [actor, watch] });
    const q = g.place('cannon', c, r);
    if (!q.ok) throw new Error(q.reason);
    g.setLevel(q.tower.id, 8);
    expect(g.pickSecondary(q.tower.id, 'railgun').ok).toBe(true);
    g.spawn('brute', { d: 12, hp: 1e9, speed: 0, armor: 0 });
    g.spawn('brute', { d: 12.6, hp: 1e9, speed: 0, armor: 0 });
    const evs = collect(g, 60 * 3).filter((x) => x.type === 'chain');
    expect(evs.length).toBe(3);                            // one new enemy, then two rebounds
    expect(evs[1].time - evs[0].time).toBeCloseTo(0.5, 1);
    expect(amounts.slice(0, 3)).toEqual([100, 50, 50]);
  });

  test('perRoot counts per attack; lineage and depth are visible in a full hook; the discharge event exists', () => {
    const T = defineTag({ id: 'test.full', perTower: true, max: 1 });
    const seen: number[] = [];
    let perRootYes = 0;
    const m = defineMechanic({
      id: 'railgun.pierce', makes: 'discharge',
      hooks: {
        hit(ctx, hit) {
          for (let k = 0; k < 5; k++) if (ctx.perRoot!('x', 3)) perRootYes++;
          ctx.addTag(hit.enemy, T, 1);
        },
        full(ctx, e) { seen.push(ctx.depth!); ctx.setTag(e, T, 0); ctx.discharge!(e, 5); expect(ctx.lineage! & 1).toBe(1); },
      },
    });
    const { f } = railTower([m]);
    f.spawn('mite', { d: 12, hp: 1e9, speed: 0 });
    const evs = collect(f, 60);
    const shots = evs.filter((x) => x.type === 'fire').length;
    expect(perRootYes).toBe(3 * shots);
    expect(seen.length).toBe(shots);
    expect(seen.every((d) => d === 0)).toBe(true);
    expect(evs.filter((x) => x.type === 'discharge').length).toBe(shots);
  });

  test('a mechanic that makes projectiles sees its own projectiles land', () => {
    let landed = 0;
    const m = defineMechanic({
      id: 'railgun.pierce', makes: 'projectile',
      hooks: {
        hit(ctx, hit) { if (hit.cause === 'attack') ctx.launch({ kind: 'spark', target: ctx.nearest(hit.x, hit.y, 3, hit.enemy), damage: 1, speed: 10 }); },
        land(_ctx, l) { if (l.shot.kind === 'spark') landed++; },
      },
    });
    const { f } = railTower([m]);
    f.spawn('mite', { d: 12, hp: 1e9, speed: 0 });
    f.spawn('mite', { d: 12.6, hp: 1e9, speed: 0 });
    collect(f, 90);
    expect(landed).toBeGreaterThan(0);
  });

  test('a chain gets a stable copy of the shot it was started with', () => {
    const F = shotFlagOf('test.flagged');
    let flagged = 0;
    const m = defineMechanic({
      id: 'railgun.pierce', makes: 'chain',
      hooks: {
        fire(ctx, shot) { ctx.flag(shot, F); },
        hit(ctx, hit) { ctx.chain(hit.enemy, { amount: 1, jumps: 1, range: 2, share: 1, shot: hit.shot }, 0.3); },
        chain(ctx, spec) { if (ctx.flagged(spec.shot, F)) flagged++; },
      },
    });
    const { f } = railTower([m]);
    f.spawn('mite', { d: 12, hp: 1e9, speed: 0 });
    f.spawn('mite', { d: 12.6, hp: 1e9, speed: 0 });
    collect(f, 90);
    expect(flagged).toBeGreaterThan(0);
  });
});

describe('fixes from the implementers\' findings (phase 2)', () => {
  test('a Beam\'s live fire rate adds ticks, never damage per second', () => {
    const fast = defineMechanic({ id: 'beam.focus', hooks: { modify(_ctx, live) { live.rate *= 2; } } });
    const sum = (ms: MechanicImpl<any>[]) => {
      const f = createTestFight({ seed: 2, mechanics: ms });
      const [c, r] = tileNear(f, 12);
      f.place('beam', c, r);
      f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0 });
      const evs = collect(f, 120).filter((x) => x.type === 'hit');
      return { n: evs.length, dmg: evs.reduce((a, b) => a + b.amount, 0) };
    };
    const plain = sum([]), quick = sum([fast]);
    expect(quick.n).toBeGreaterThan(plain.n * 1.6);
    expect(Math.abs(quick.dmg / plain.dmg - 1)).toBeLessThan(0.15);
  });

  test('meters survive a new sheet while their mechanic stays on', () => {
    const m = defineMechanic({ id: 'railgun.pierce', hooks: { on(ctx) { ctx.meter('lock', 0.7); } } });
    const f = createTestFight({ seed: 2, mechanics: [m] });
    const [c, r] = tileNear(f, 12);
    const p = f.place('railgun', c, r);
    if (!p.ok) throw new Error(p.reason);
    expect(p.tower.lock).toBeCloseTo(0.7, 6);
    f.setLevel(p.tower.id, 5);
    expect(p.tower.lock).toBeCloseTo(0.7, 6);
  });

  test('ctx.dot stacks up to its cap and sets the burning status', () => {
    const m = defineMechanic({ id: 'railgun.pierce', makes: 'dot', hooks: { hit(ctx, hit) { ctx.dot!(hit.enemy, 100, 10, { stacks: 3 }); } } });
    const f = createTestFight({ seed: 2, mechanics: [m] });
    const [c, r] = tileNear(f, 12);
    f.place('railgun', c, r);
    const e = f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0 });
    const evs = collect(f, 60 * 4).filter((x) => x.type === 'hit' && x.cause === 'dot');
    expect(f.enemy(e.id)!.status & 4).toBe(4);
    const last = evs.slice(-3).reduce((a, b) => a + b.amount, 0);
    expect(last).toBeCloseTo(3 * 100 * 0.25, 4);          // three stacks of 100/s, every 0.25 s
  });

  test('explode hooks change any explosion; the group id is known when it is queued; a killed enemy is dead in hit hooks', () => {
    let group = 0, seenGroup = 0, aliveInHit = true;
    const T = defineTag({ id: 'test.dying', perTower: true });
    let tagged = 0;
    const actor = defineMechanic({
      id: 'cannon+railgun.pierce', makes: 'explosion',
      hooks: {
        fire(_ctx, shot) { shot.delivery = 'line'; },
        hit(ctx, hit) { if (hit.killed) { aliveInHit = hit.enemy.alive; ctx.addTag(hit.enemy, T, 1); } else group = ctx.explode(hit.x, hit.y, 1, 1); },
        death() { tagged++; },
      },
    });
    const widen = defineMechanic({ id: 'railgun.breach', listens: ['explosion'], hooks: { explode(_ctx, x) { x.r = 2.5; }, hit(_ctx, hit) { seenGroup = hit.group; } } });
    const f = createTestFight({ seed: 3, mechanics: [actor, widen] });
    const [c, r] = tileNear(f, 12);
    const p = f.place('cannon', c, r);
    if (!p.ok) throw new Error(p.reason);
    f.setLevel(p.tower.id, 8);
    f.pickSecondary(p.tower.id, 'railgun');
    f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0 });
    const evs = collect(f, 30);
    expect(evs.find((x) => x.type === 'explosion')!.r).toBeCloseTo(2.5, 6);
    expect(seenGroup).toBe(group);
    const m2 = f.spawn('mite', { d: 14, hp: 50, speed: 0 });         // further along ('first'), out of the brute's line
    const evs2 = collect(f, 120);
    expect(evs2.some((x) => x.type === 'kill' && x.enemy === m2.id)).toBe(true);
    expect(aliveInHit).toBe(false);
    expect(tagged).toBeGreaterThan(0);                     // the killing hit tagged it, then its death hook ran
  });

  test('shells re-target in flight when their target dies, and fly on after a kill', () => {
    const m = defineMechanic({ id: 'cannon.blast', hooks: { fire(_ctx, shot) { shot.retargets = 1; shot.reach = 2; shot.carry = 1; shot.carryReach = 2; } } });
    const f = createTestFight({ seed: 4, mechanics: [m] });
    const [c, r] = tileNear(f, 12);
    const p = f.place('cannon', c, r);
    if (!p.ok) throw new Error(p.reason);
    const a = f.spawn('mite', { d: 12, hp: 1, speed: 0, armor: 0 });
    const b = f.spawn('mite', { d: 11.2, hp: 1e9, speed: 0, armor: 0 });   // behind a: 'first' aims at a
    const evs = collect(f, 90);
    expect(evs.some((x) => x.type === 'kill' && x.enemy === a.id)).toBe(true);
    expect(evs.some((x) => (x.type === 'hit' || x.type === 'crit') && x.enemy === b.id)).toBe(true);
  });

  test('a repeat can count as an attack; a chain can skip enemies', () => {
    let attacks = 0;
    const burst = defineMechanic({ id: 'railgun.pierce', makes: 'repeat', hooks: { fire(ctx, shot) { if (shot.cause === 'attack' && ctx.ready(10)) ctx.repeat({ asAttack: true, delay: 0.1 }); } } });
    const count = defineMechanic({ id: 'railgun.breach', hooks: { fire(_ctx, shot) { if (shot.cause === 'attack') attacks++; } } });
    void count;
    const f = createTestFight({ seed: 5, mechanics: [burst] });
    const [c, r] = tileNear(f, 12);
    f.place('railgun', c, r);
    f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0 });
    const evs = collect(f, 30);
    expect(evs.filter((x) => x.type === 'fire' && x.cause === 'attack').length).toBeGreaterThanOrEqual(2);
    void attacks;
    const skip = defineMechanic({
      id: 'railgun.pierce', makes: 'chain',
      hooks: { hit(ctx, hit) { const n = ctx.nearest(hit.x, hit.y, 3, hit.enemy); if (n && ctx.ready(10)) ctx.chain(hit.enemy, { amount: 1, jumps: 1, range: 3, share: 1, skip: [n.id] }); } },
    });
    const g = createTestFight({ seed: 5, mechanics: [skip] });
    g.place('railgun', c, r);
    const t0 = g.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0 });
    const near = g.spawn('brute', { d: 12.4, hp: 1e12, speed: 0, armor: 0 });
    g.spawn('brute', { d: 13, hp: 1e12, speed: 0, armor: 0 });
    const jumps = collect(g, 30).filter((x) => x.type === 'chain');
    void t0;
    expect(jumps.length).toBe(1);
    expect(jumps[0].enemy).not.toBe(near.id);
  });
});

describe('the bot harness (scripts/rpg-bots.ts)', () => {
  test('a short run reports waves, levels, the pace and damage by source; the table prints', async () => {
    const { runBot, table, POLICIES } = await import('../scripts/rpg-bots');
    const r = runBot({ ...POLICIES.specialist, weapons: ['gunner', 'cannon'] }, 1, { maxWave: 4 });
    expect(r.wave).toBeGreaterThanOrEqual(4);
    expect(r.towers).toBeGreaterThan(0);
    expect(Object.keys(r.bySource)).toContain('direct');
    expect(table([r])).toContain('specialist');
  });
});

describe('phase 3: what the renderer and the interface asked for', () => {
  test('several event readers: each sees every event once; drainEvents stays the default reader; close stops one', () => {
    const f = createTestFight({ seed: 2, mechanics: [] });
    const a = f.subscribe(), b = f.subscribe();
    const [c, r] = tileNear(f, 12);
    f.place('railgun', c, r);
    f.spawn('mite', { d: 12, hp: 1e9, speed: 0, armor: 0 });
    const seenA: string[] = [], seenB: string[] = [], seenM: string[] = [];
    for (let i = 0; i < 600; i++) {
      f.step();
      if (i % 3 === 0) for (const e of a.drain()) seenA.push(`${e.type}@${e.time}`);
      if (i % 7 === 0) for (const e of b.drain()) seenB.push(`${e.type}@${e.time}`);
      for (const e of f.drainEvents()) seenM.push(`${e.type}@${e.time}`);
    }
    for (const e of a.drain()) seenA.push(`${e.type}@${e.time}`);
    for (const e of b.drain()) seenB.push(`${e.type}@${e.time}`);
    expect(seenM.length).toBeGreaterThan(8);
    expect(seenM[0]).toStartWith('place');
    expect(seenA).toEqual(seenM);
    expect(seenB).toEqual(seenM);
    b.close();
    f.run(10);
    expect(b.drain().length).toBe(0);
    expect(a.drain().length).toBe(f.drainEvents().length);
  });

  test('loadFight is exported; modes are in the contract; the move fee is 10% of the price', async () => {
    const sim = await import('../src/rpg/sim');
    expect(typeof sim.loadFight).toBe('function');
    const f = createTestFight({ seed: 1, mechanics: [] });
    const [c, r] = tileNear(f, 10);
    const p = f.place('cannon', c, r);
    if (!p.ok) throw new Error(p.reason);
    expect(f.modes(p.tower.id)).toContain('thickest');
    f.addGold(100000);
    f.train(p.tower.id, 20);
    const [c2, r2] = tileNear(f, 25);
    expect(f.moveQuote!(p.tower.id, c2, r2).cost).toBe(Math.ceil(PRICE.base * MOVE.fee));   // the purchase price only
  });

  test('the early-call bonus is readable at any time and is what callWave pays', () => {
    const f = createTestFight({ seed: 4, mechanics: [] });
    expect(f.callBonus.gold).toBe(0);
    f.callWave();
    f.run(60);
    expect(f.callBonus.ok).toBe(true);
    expect(f.callBonus.max).toBe(Math.round(f.nextWave().gold * CALL_BONUS));
    expect(f.callBonus.gold).toBeGreaterThan(0);
    expect(f.callBonus.gold).toBeLessThanOrEqual(f.callBonus.max);
    expect(f.callBonus.perSecond).toBeGreaterThan(0);
    const before = f.callBonus.gold;
    f.run(60);
    expect(f.callBonus.gold).toBeLessThan(before);
    const promised = f.callBonus.gold;
    const r = f.callWave();
    expect(r.ok && r.bonus).toBe(promised);
  });

  test('build source: primary, secondary (lent mastery or pairing), keystone (a hybrid keystone the tower owns)', async () => {
    const { buildSource } = await import('../src/rpg/sim/fight');
    const { PAIRS } = await import('../src/rpg/data');
    const pair = Object.values(PAIRS).find((p) => p && p.nodes.some((n) => n.kind === 'hybridKeystone' && (n.grants ?? []).length > 0))!;
    const hk = pair.nodes.find((n) => n.kind === 'hybridKeystone' && (n.grants ?? []).length > 0)!;
    const granted = hk.grants![0];
    const plain = { weapon: pair.primary, level: 30, xp: 0, ranks: {} as Record<string, number>, secondary: pair.secondary };
    expect(buildSource(`${pair.primary}.anything`, plain)).toBe('primary');
    expect(buildSource(`${pair.secondary}.anything`, plain)).toBe('secondary');
    expect(buildSource(`${pair.id}.notAKeystone`, plain)).toBe('secondary');
    if (granted.startsWith(pair.id)) {
      expect(buildSource(granted, plain)).toBe('secondary');
      expect(buildSource(granted, { ...plain, ranks: { [hk.id]: 1 } })).toBe('keystone');
    }
    // on events: a primary mechanic's explosion and a lent mechanic's effect
    const blast = defineMechanic({ id: 'cannon.blast', makes: 'explosion', hooks: { hit(ctx, hit) { ctx.explode(hit.x, hit.y, 1, 1); } } });
    const lent = defineMechanic({ id: 'railgun.breach', hooks: { hit(ctx, hit) { ctx.show(hit.x, hit.y, 0.5); } } });
    const f = createTestFight({ seed: 6, mechanics: [blast, lent] });
    const [c, r] = tileNear(f, 12);
    const p = f.place('cannon', c, r);
    if (!p.ok) throw new Error(p.reason);
    f.setLevel(p.tower.id, 8);
    expect(f.pickSecondary(p.tower.id, 'railgun').ok).toBe(true);
    f.spawn('brute', { d: 12, hp: 1e9, speed: 0, armor: 0 });
    const evs = collect(f, 120);
    const ex = evs.find((x) => x.type === 'explosion'), ef = evs.find((x) => x.type === 'effect' && x.name === 'railgun.breach');
    const fire = evs.find((x) => x.type === 'fire');
    expect(ex?.source).toBe('primary');
    expect(ef?.source).toBe('secondary');
    expect(fire?.source).toBe('primary');
    expect(evs.find((x) => x.type === 'hit')?.source).toBe('primary');     // phase 4: hits carry their source
  });

  test('projectiles, links and fields carry their build source', () => {
    const rider = defineMechanic({
      id: 'railgun.breach',   // on a Cannon with the Railgun mastery: a lent mastery's mechanic
      makes: 'projectile',
      hooks: {
        fire(ctx) {
          const t = ctx.target;
          if (!t || ctx.zones().length) return;
          ctx.zone({ kind: 'field', x: t.x, y: t.y, r: 0.5, seconds: 2 });
          ctx.link({ kind: 'tether', a: null, b: t, seconds: 2 });
          ctx.launch({ kind: 'bomblet', target: t, damage: 1, flight: 0.5 });
        },
      },
    });
    const f = createTestFight({ seed: 7, mechanics: [rider] });
    const [c, r] = tileNear(f, 12);
    const p = f.place('cannon', c, r);
    if (!p.ok) throw new Error(p.reason);
    f.setLevel(p.tower.id, 8);
    expect(f.pickSecondary(p.tower.id, 'railgun').ok).toBe(true);
    f.spawn('brute', { d: 12, hp: 1e9, speed: 0, armor: 0 });
    collect(f, 4);
    expect(f.fields.length).toBeGreaterThan(0);
    expect(f.fields.every((z) => z.source === 'secondary')).toBe(true);
    expect(f.links.some((l) => l.source === 'secondary')).toBe(true);
    expect(f.projectiles.some((x) => x.kind === 'shell' && x.source === 'primary')).toBe(true);
    expect(f.projectiles.some((x) => x.kind === 'bomblet' && x.source === 'secondary')).toBe(true);
  });

  test('an instant line carries its real end point; a launched line is a fire event from where it starts', () => {
    const f = createTestFight({ seed: 8, mechanics: [] });
    const [c, r] = tileNear(f, 12);
    const p = f.place('railgun', c, r);
    if (!p.ok) throw new Error(p.reason);
    const e = f.spawn('mite', { d: 12, hp: 1e9, speed: 0, armor: 0 });
    const fire = collect(f, 30).find((x) => x.type === 'fire')!;
    const range = p.tower.sheet.stats.range / 4;
    expect(Math.hypot(fire.x1 - p.tower.x, fire.y1 - p.tower.y)).toBeCloseTo(range, 6);
    // on the line through the target
    const a = Math.atan2(e.y - p.tower.y, e.x - p.tower.x), b = Math.atan2(fire.y1 - p.tower.y, fire.x1 - p.tower.x);
    expect(Math.abs(a - b)).toBeLessThan(1e-6);
    expect(fire.r).toBe(1);
    const side = defineMechanic({ id: 'railgun.pierce', makes: 'projectile', hooks: { fire(ctx, shot) { if (shot.cause === 'attack') ctx.launch({ kind: 'slug', delivery: 'line', x: 1.5, y: 1.5, target: shot.target, damage: 1, reach: 3 }); } } });
    const g = createTestFight({ seed: 8, mechanics: [side] });
    const q = g.place('railgun', c, r);
    if (!q.ok) throw new Error(q.reason);
    g.spawn('mite', { d: 12, hp: 1e9, speed: 0, armor: 0 });
    const lines = collect(g, 30).filter((x) => x.type === 'fire' && x.cause === 'projectile');
    expect(lines.length).toBeGreaterThan(0);
    expect([lines[0].x, lines[0].y]).toEqual([1.5, 1.5]);
    expect(Math.hypot(lines[0].x1 - 1.5, lines[0].y1 - 1.5)).toBeCloseTo(3, 6);
    expect(lines[0].source).toBe('primary');
  });

  test('a shell that lands without hurting anyone sends a land event', () => {
    const { f } = shooter('cannon', 14, (s) => { s.homing = false; });
    const e = f.spawn('mite', { d: 13, hp: 1e9, speed: 1.5, armor: 0 });
    f.step();
    (e as unknown as { speed: number }).speed = 0;     // the shell was led to where it no longer goes
    const evs = collect(f, 50);
    const land = evs.find((x) => x.type === 'land');
    expect(land).toBeDefined();
    expect(land!.weapon).toBe('cannon');
    expect(land!.source).toBe('primary');
  });
});

describe('phase 3: the run\'s rules', () => {
  test('a leak costs the gate by the health the enemy still has; a clean wave wins strength back', () => {
    const f = createTestFight({ seed: 9, mechanics: [] });
    const full = f.spawn('brute', { d: f.lane.len - 0.05, hp: 100, speed: 3, armor: 0 });
    void full;
    f.run(5);
    const g1 = GATE - KINDS.brute.gate;
    expect(f.gate).toBeCloseTo(g1, 6);                             // a whole brute: its gate value
    const hurt = f.spawn('brute', { d: f.lane.len - 0.05, hp: 100, speed: 3, armor: 0 }) as unknown as { hp: number };
    hurt.hp = 10;
    f.run(5);
    expect(f.gate).toBeCloseTo(g1 - Math.round(KINDS.brute.gate * (LEAK.floor + (1 - LEAK.floor) * 0.1) * 10) / 10, 6);
    // a real wave cleared without a leak gives back GATE_REGEN
    f.addGold(1e6);
    for (const d of [3, 6, 9, 12]) {
      const [c, r] = tileNear(f, d);
      const p = f.place('railgun', c, r);
      if (p.ok) f.train(p.tower.id, 'max');
    }
    f.callWave();
    let back = -1, gateBefore = 0;
    for (let i = 0; i < 60 * 60 && back < 0; i++) {
      gateBefore = f.gate;
      f.step();
      for (const e of f.drainEvents()) if (e.type === 'waveClear' && e.amount === 1) back = e.r;
    }
    expect(back).toBe(GATE_REGEN);                                // wave 1 leaked nothing
    expect(f.gate).toBeCloseTo(gateBefore + GATE_REGEN, 6);
  });

  test('the wave\'s shared experience goes to every tower that fought in it, whoever killed', () => {
    const f = createTestFight({ seed: 10, mechanics: [] });
    f.addGold(1e5);
    const [c, r] = tileNear(f, 6);
    const killer = f.place('railgun', c, r);
    const [c2, r2] = tileNear(f, 6);
    const idle = f.place('gunner', c2, r2);
    if (!killer.ok || !idle.ok) throw new Error('place');
    f.train(killer.tower.id, 'max');
    const sh = defineMechanic({ id: 'gunner.none', hooks: {} });
    void sh;
    f.callWave();
    let xpAtClear = -1;
    for (let i = 0; i < 60 * 60 && xpAtClear < 0; i++) {
      f.step();
      for (const e of f.drainEvents()) if (e.type === 'waveClear') xpAtClear = idle.tower.xp + (idle.tower.level - 1) * 1e6;
    }
    expect(xpAtClear).toBeGreaterThan(0);
  });

  test('catch-up: a tower far below the top earns its fight experience multiplied; training never is', async () => {
    const { catchUp, CATCH_UP } = await import('../src/rpg/sim/rules');
    expect(catchUp(CATCH_UP.free)).toBe(1);
    expect(catchUp(CATCH_UP.free + 3)).toBeCloseTo(Math.pow(CATCH_UP.base, 3), 9);
    expect(catchUp(100)).toBe(CATCH_UP.max);
    const run = (topLevel: number) => {
      const f = createTestFight({ seed: 12, mechanics: [] });
      f.addGold(1e7);
      const [c, r] = tileNear(f, 12);
      const low = f.place('railgun', c, r);
      const [c2, r2] = tileNear(f, 40);
      const top = f.place('gunner', c2, r2);
      if (!low.ok || !top.ok) throw new Error('place');
      f.setLevel(top.tower.id, topLevel);
      const q = f.trainQuote(low.tower.id, 1);
      f.spawn('mite', { d: 12, hp: 50, speed: 0, armor: 0 });
      f.run(60);
      return { xp: low.tower.xp + (low.tower.level - 1) * 1e6, trainXp: q.xp };
    };
    const near = run(2), far = run(30);
    expect(far.xp).toBeGreaterThan(near.xp * 5);
    expect(far.trainXp).toBe(near.trainXp);
  });
});

describe('phase 3: fixes from the Railgun owner', () => {
  test('ctx.launch copies flagsFrom at call time: the next attack of another tower does not change the flags', () => {
    const F = shotFlagOf('test.core3.flag');
    let seen = 0, flagged = 0;
    const m = defineMechanic({
      id: 'railgun.pierce', makes: 'projectile',
      hooks: {
        fire(ctx, shot) {
          if (shot.cause !== 'attack') return;
          ctx.flag(shot, F);
          ctx.launch({ kind: 'slug', target: shot.target, damage: 1, speed: 30, flagsFrom: shot });
        },
        land(ctx, l) { if (l.shot.cause === 'projectile') { seen++; if (ctx.flagged(l.shot, F)) flagged++; } },
      },
    });
    const f = createTestFight({ seed: 15, mechanics: [m] });
    const [c, r] = tileNear(f, 12);
    const a = f.place('railgun', c, r);
    const [c2, r2] = tileNear(f, 12);
    const b = f.place('gunner', c2, r2);          // fires in the same tick, after the railgun: reuses the scratch shot
    if (!a.ok || !b.ok) throw new Error('place');
    f.spawn('brute', { d: 12, hp: 1e9, speed: 0, armor: 0 });
    collect(f, 60);
    expect(seen).toBeGreaterThan(0);
    expect(flagged).toBe(seen);
  });

  test('a shot that turned to an enemy and pierced it flies on along its heading', () => {
    const { f, t } = shooter('missile', 12, (s) => {
      s.delivery = 'projectile'; s.speed = 12; s.homing = false; s.pierce = 3; s.carry = 1; s.carryOnHit = true; s.reach = 3;
    });
    const a = f.spawn('brute', { d: 12, hp: 1e9, speed: 0, armor: 0 });
    const b = f.spawn('brute', { d: 13.5, hp: 1e9, speed: 0, armor: 0 });
    const order: number[] = [];
    const after: { x: number; y: number }[] = [];
    for (let i = 0; i < 90; i++) {
      f.step();
      for (const e of f.drainEvents()) if ((e.type === 'hit' || e.type === 'crit') && !order.includes(e.enemy)) order.push(e.enemy);
      if (order.length >= 2) { const p = f.projectiles.find((x) => x.tower === t.id); if (p) after.push({ x: p.x, y: p.y }); if (after.length >= 6) break; }
    }
    expect(order.length).toBe(2);                     // the first hit, then the turn to the other, pierced
    expect(after.length).toBeGreaterThan(2);
    const [p1, p2] = order[0] === a.id ? [a, b] : [b, a];
    const head = Math.atan2(p2.y - p1.y, p2.x - p1.x);
    const flown = Math.atan2(after[after.length - 1].y - after[0].y, after[after.length - 1].x - after[0].x);
    let d = Math.abs(head - flown); if (d > Math.PI) d = 2 * Math.PI - d;
    expect(d).toBeLessThan(0.6);
    expect(Math.hypot(after[after.length - 1].x - p2.x, after[after.length - 1].y - p2.y)).toBeGreaterThan(0.2);
  });
});

describe('phase 4: independent readers, shot damage on fire, hit sources, the damage meter', () => {
  /** A tower whose test mechanic shows `n` effects every tick: a flood of events. */
  function flood(n: number): FightTest {
    const m = defineMechanic({ id: 'cannon.blast', hooks: { tick(ctx) { for (let i = 0; i < n; i++) ctx.show(1, 1); } } });
    const f = createTestFight({ seed: 3, mechanics: [m] });
    const [c, r] = tileNear(f, 12);
    if (!f.place('cannon', c, r).ok) throw new Error('place');
    return f;
  }

  test('a reader that falls behind loses only its own oldest events, with a count; nobody else loses any', async () => {
    const { EVENT_RING } = await import('../src/rpg/sim');
    const f = flood(200);
    const idle = f.subscribe();          // never drained until the end
    const live = f.subscribe();          // drained every tick
    let seen = 0, effects = 0;
    const ticks = Math.ceil((EVENT_RING * 1.5) / 200);
    for (let i = 0; i < ticks; i++) {
      f.step();
      for (const e of live.drain()) { seen++; if (e.type === 'effect') effects++; }
    }
    expect(effects).toBe(200 * ticks);   // nothing dropped for the reader that keeps up, though two others never drained
    expect(live.lost ?? 0).toBe(0);
    const late = idle.drain();
    expect(late.length).toBe(EVENT_RING);
    expect(idle.lost).toBe(seen - EVENT_RING);
    // the newest events, oldest first, ending with the last one emitted
    expect(late[late.length - 1].time).toBe(f.time);
    for (let i = 1; i < late.length; i++) expect(late[i].time).toBeGreaterThanOrEqual(late[i - 1].time);
    // the default reader was never drained: it held nothing back and lost the same, readable on f.events
    expect(f.drainEvents().length).toBe(EVENT_RING);
    expect(f.events!.lost).toBeGreaterThan(0);
    f.step();
    expect(f.drainEvents().length).toBe(200);
    expect(idle.drain().length).toBe(200);
  });

  test('an undrained default reader costs nothing: tick time with and without draining is the same order', () => {
    const run = (drain: boolean) => {
      const f = flood(50);
      const t0 = performance.now();
      for (let i = 0; i < 600; i++) { f.step(); if (drain) f.drainEvents(); }
      return performance.now() - t0;
    };
    run(false); run(true);
    const a = run(false), b = run(true);
    expect(a).toBeLessThan(b * 3 + 20);
  });

  test('fire events carry the damage of that shot; hit and crit events carry their build source', () => {
    let n = 0;
    const heavy = defineMechanic({ id: 'railgun.pierce', hooks: { fire(_ctx, shot) { if (++n % 3 === 0) shot.damage *= 5; } } });
    const lent = defineMechanic({ id: 'arc.charge', makes: 'discharge', hooks: { hit(ctx, hit) { ctx.damage(hit.enemy, 7); } } });
    const f = createTestFight({ seed: 9, mechanics: [heavy, lent] });
    const [c, r] = tileNear(f, 12);
    const p = f.place('railgun', c, r);
    if (!p.ok) throw new Error(p.reason);
    f.setLevel(p.tower.id, 8);
    expect(f.pickSecondary(p.tower.id, 'arc').ok).toBe(true);
    f.spawn('brute', { d: 12, hp: 1e9, speed: 0, armor: 0 });
    const evs = collect(f, 60 * 16);
    const fires = evs.filter((x) => x.type === 'fire');
    expect(fires.length).toBeGreaterThan(5);
    const base = p.tower.sheet.stats.damage;
    for (const x of fires) expect([base, base * 5].some((v) => Math.abs(v - x.amount) < 1e-6)).toBe(true);
    expect(fires.some((x) => Math.abs(x.amount - base * 5) < 1e-6)).toBe(true);
    const hits = evs.filter((x) => x.type === 'hit' || x.type === 'crit');
    expect(hits.filter((x) => x.name === '').every((x) => x.source === 'primary')).toBe(true);
    const lentHits = hits.filter((x) => x.name === 'arc.charge');
    expect(lentHits.length).toBeGreaterThan(0);
    expect(lentHits.every((x) => x.source === 'secondary')).toBe(true);
  });

  test('the damage meter: by source and by mechanic, total and the last 10 s, cheap, saved and loaded', async () => {
    const { METER_WINDOW, loadFight } = await import('../src/rpg/sim');
    const lent = defineMechanic({ id: 'arc.charge', makes: 'discharge', hooks: { hit(ctx, hit) { ctx.damage(hit.enemy, 7); } } });
    const burn = defineMechanic({ id: 'railgun+arc.spine', hooks: { hit(ctx, hit) { ctx.burn(hit.enemy, 30, 1); } } });
    const f = createTestFight({ seed: 10, mechanics: [lent, burn] });
    const [c, r] = tileNear(f, 12);
    const p = f.place('railgun', c, r);
    if (!p.ok) throw new Error(p.reason);
    const id = p.tower.id;
    f.setLevel(id, 8);
    expect(f.pickSecondary(id, 'arc').ok).toBe(true);
    const e = f.spawn('brute', { d: 12, hp: 4000, speed: 0, armor: 0 });
    const m = f.meter!(id)!;
    expect(m).toBe(p.tower.meter!);
    for (let i = 0; i < 600 && e.alive; i++) f.step();
    expect(e.alive).toBe(false);
    const tot = m.total;
    expect(tot.all).toBeCloseTo(p.tower.dealt, 6);
    expect(tot.primary).toBeGreaterThan(0);
    expect(tot.secondary).toBeGreaterThan(0);
    expect(tot.keystone).toBe(0);
    expect(tot.primary + tot.secondary + tot.keystone).toBeCloseTo(tot.all, 9);
    const names = m.names.map((x) => `${x.name}:${x.source}`);
    expect(names).toContain('direct:primary');
    expect(names).toContain('arc.charge:secondary');
    // a burn of a lent mastery's mechanic counts under that mechanic's source
    expect(m.names.find((x) => x.name === 'railgun+arc.spine')?.source).toBe('secondary');
    for (let i = 1; i < m.names.length; i++) expect(m.names[i].total).toBeLessThanOrEqual(m.names[i - 1].total);
    expect(m.recent.all).toBeCloseTo(tot.all, 6);           // all of it within the last 10 s
    expect(m.window).toBeLessThanOrEqual(METER_WINDOW);
    expect(m.dps).toBeCloseTo(m.recent.all / m.window, 9);
    // saved and loaded (between waves the save is the board as it stands)
    f.run(2);
    const g = loadFight(f.save!(), { mechanics: [lent, burn] });
    const gm = g.meter!(id)!;
    expect(gm.total.all).toBeCloseTo(tot.all, 6);
    expect(gm.total.secondary).toBeCloseTo(tot.secondary, 6);
    expect(gm.recent.all).toBeCloseTo(m.recent.all, 6);
    expect(gm.names.map((x) => `${x.name}:${x.source}:${Math.round(x.total)}`)).toEqual(m.names.map((x) => `${x.name}:${x.source}:${Math.round(x.total)}`));
    // idle for longer than the window: recent falls to 0, the totals stay
    f.run(Math.ceil((METER_WINDOW + 1) * 60));
    expect(m.recent.all).toBe(0);
    expect(m.names.every((x) => x.recent === 0)).toBe(true);
    expect(m.total.all).toBeCloseTo(tot.all, 6);
    // more names than slots: the rest go under 'other'; the read side never grows
    expect(m.names.length).toBeLessThanOrEqual(6);
  });

  test('the meter tracks at most METER_SLOTS names and sums the rest under other', async () => {
    const { METER_SLOTS } = await import('../src/rpg/sim');
    const many = defineMechanic({ id: 'railgun.pierce', hooks: { hit(ctx, hit) { for (let k = 0; k < METER_SLOTS + 4; k++) ctx.damage(hit.enemy, 1 + k, { name: `n${k}` }); } } });
    const f = createTestFight({ seed: 11, mechanics: [many] });
    const [c, r] = tileNear(f, 12);
    const p = f.place('railgun', c, r);
    if (!p.ok) throw new Error(p.reason);
    f.setLevel(p.tower.id, 8);
    f.spawn('brute', { d: 12, hp: 1e9, speed: 0, armor: 0 });
    f.run(120);
    const m = p.tower.meter!;
    expect(m.total.all).toBeCloseTo(p.tower.dealt, 6);
    const sum = Object.values(p.tower.dealtBy!).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(p.tower.dealt, 6);
    // direct and n0..n9 fill the slots; n10..n15 (11 + 12 + ... + 16 per hit) are summed under 'other'
    const other = m.names.find((x) => x.name === 'other')!, n9 = m.names.find((x) => x.name === 'n9')!;
    expect(other.total / n9.total).toBeCloseTo(81 / 10, 6);
    expect(m.names.some((x) => x.name === 'n10')).toBe(false);
  });
});
