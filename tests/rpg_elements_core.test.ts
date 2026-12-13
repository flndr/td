// The element layer's foundation (CORE): the specification's section 28 lists "Progression", "Status effects",
// "Triggered effects" and "Gravity" at the level of the primitives, and a stress test. An element's own behaviour is
// tested by its owner (tests/rpg_element_<element>.test.ts). The core is tested with PROBE: an element
// implementation on Poison's data (its mechanic ids and nodes) whose abilities log what the core hands them.
import { beforeEach, describe, expect, test } from 'bun:test';
import { ELEMENT_IDS, ELEMENT_RULES, elementPointsAt, type TowerBuild } from '../src/rpg/contract';
import { ELEMENTS, PAIRS, RULES, WEAPONS } from '../src/rpg/data';
import * as M from '../src/rpg/model';
import { bandOfStats } from '../src/rpg/model/band';
import { createTestFight, loadFight, type EnemyView, type FightTest, type TowerView } from '../src/rpg/sim';
import { CAPS, ELEMENT_LIMITS as LIM, STATUS_RULE } from '../src/rpg/sim/rules';
import { defineElement, ELEMENT_WORK, type ElementImpl } from '../src/rpg/sim/elements/core';
import {
  ALL_ELEMENTS, ALL_MECHANICS, FORM, addTower, collect, contributionsOf, coreOf, elementBench, foe, meterOf, probe, skip, stateOf,
} from '../src/rpg/sim/elements/core/testkit';
import { ST_ELEMENT, ST_FROZEN, ST_PULLED } from '../src/rpg/sim/contract';

/* ------------------------------------------------------------------ the probe */

const log: string[] = [];
let applied = 0;
/** What the probe's abilities do, switchable per test. */
const P = { consumeOnApply: false, thresholdConsume: 50, dot: true, deathSpread: 0, deathRadius: 1.5, deathDepth: 9 };
const PROBE: ElementImpl = defineElement({
  id: 'poison',
  potency: () => 10,                       // 10 damage a second per point of meter
  abilities: [
    { mechanic: 'poison.toxicity', on: 'tick', run(ctx, e, dt) { if (P.dot) ctx.dot(e, dt); } },
    { mechanic: 'poison.toxicity', on: 'expire', run(_ctx, e) { log.push(`expire ${e.id}`); } },
    { mechanic: 'poison.toxicity', on: 'statusApplied', run(_ctx, e) { log.push(`on ${e.id}`); } },
    { mechanic: 'poison.toxicity', on: 'apply', run(ctx, e, amount) { applied += amount; if (P.consumeOnApply) ctx.consume(e, amount); } },
    {
      mechanic: 'poison.transmission', on: 'death',
      run(ctx, e) {
        log.push(`death ${e.id} t${ctx.tower.id} d${ctx.depth} k${ctx.killer} m${Math.round(ctx.meter(e))}`);
        if (P.deathSpread > 0 && ctx.depth < P.deathDepth) ctx.spread(e.x, e.y, P.deathRadius, P.deathSpread, { exclude: e });
      },
    },
    { mechanic: 'poison.rupture', on: 'threshold', run(ctx, e) { log.push(`threshold ${e.id} ${Math.round(ctx.meter(e))}`); ctx.consume(e, P.thresholdConsume); } },
  ],
});
beforeEach(() => {
  log.length = 0; applied = 0;
  Object.assign(P, { consumeOnApply: false, thresholdConsume: 50, dot: true, deathSpread: 0, deathRadius: 1.5, deathDepth: 9 });
});
const bench = (o: Parameters<typeof elementBench>[0] = {}) => elementBench({ elements: [PROBE], element: 'poison', ...o });
const tw = (f: FightTest, t: TowerView) => f.tower(t.id)!;
const near = (a: number, b: number, rel: number) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(b));
const TRANSMISSION: [string, number][] = [['e:poison/infectious-toxicity', 1], ['e:poison/death-transmission', 1]];
const RUPTURE: [string, number][] = [['e:poison/toxic-potency', 1], ['e:poison/toxic-capacity', 1], ['e:poison/chemical-instability', 1]];

/* ================================================================== Progression (the model) */

describe('progression', () => {
  const formed = (level = 40): TowerBuild => M.buy(M.newBuild('gunner', level), 'p:gunner/gatling')!;

  test('an element cannot be chosen before a form and level 14', () => {
    expect(M.pickElement(M.newBuild('gunner', 40), 'poison')).toBeNull();
    const b13 = M.buy(M.newBuild('gunner', 13), 'p:gunner/gatling')!;
    expect(M.pickElement(b13, 'poison')).toBeNull();
    expect(M.elementOptions(b13).find((o) => o.element === 'poison')!.blockers.join(' ')).toContain('level 14');
    const b14 = M.setLevel(b13, ELEMENT_RULES.level);
    expect(M.pickElement(b14, 'poison')?.element).toBe('poison');
    // stubs are listed, never chosen
    expect(M.elementOptions(b14).map((o) => o.element)).toEqual([...ELEMENT_IDS]);
    for (const o of M.elementOptions(b14)) expect(o.can).toBe(!ELEMENTS[o.element].stub);
  });

  test('a tower carries at most one element: changing replaces it and gives its points back; removing is free', () => {
    let b = M.pickElement(formed(), 'poison')!;
    b = M.buy(b, 'e:poison/infectious-toxicity')!;
    expect(M.elementPoints(b).spent).toBe(1);
    // another element's node is refused while poison is the element
    expect(M.buy(b, 'e:fire/thermal-potency')).toBeNull();
    // the root is owned with the element and cannot be bought
    expect(M.buy(b, 'e:poison/root')).toBeNull();
    const cleared = M.clearElement(b);
    expect(cleared.element).toBeUndefined();
    expect(Object.keys(cleared.ranks).some((id) => id.startsWith('e:'))).toBe(false);
    expect(M.elementPoints(cleared).spent).toBe(0);
    const again = M.resetElement(b);
    expect(again.element).toBe('poison');
    expect(M.elementPoints(again).spent).toBe(0);
    expect(again.ranks['e:poison/root']).toBe(1);
    // reset removes the element with the form
    expect(M.reset(b).element).toBeUndefined();
  });

  test('element points are a pool of their own: one at every even level from 14 to 40', () => {
    expect([13, 14, 15, 16, 30, 39, 40].map(elementPointsAt)).toEqual([0, 1, 1, 2, 9, 13, 14]);
    let b = M.pickElement(formed(), 'poison')!;
    const free = M.pointsFree(b);
    b = M.buy(b, 'e:poison/infectious-toxicity')!;
    expect(M.pointsFree(b)).toBe(free);           // the build points are untouched
    expect(M.sheet(b).pointsFree).toBe(free);
    expect(M.sheet(b).element!.pointsFree).toBe(13);
    // at level 14 one point: a second rank is refused for points
    const b14 = M.pickElement(M.buy(M.newBuild('gunner', 14), 'p:gunner/gatling')!, 'poison')!;
    const one = M.buy(b14, 'e:poison/infectious-toxicity')!;
    expect(M.buy(one, 'e:poison/infectious-toxicity')).toBeNull();
    expect(M.offer(one, 'e:poison/infectious-toxicity').blockers.join(' ')).toContain('element point');
    // a level-down that the element's points or level do not allow is refused
    expect(M.setLevel(one, 13)).toBe(one);
  });

  test('prerequisites are enforced in order within a branch; costs by kind', () => {
    let b = M.pickElement(formed(), 'poison')!;
    expect(M.buy(b, 'e:poison/death-transmission')).toBeNull();
    expect(M.offer(b, 'e:poison/death-transmission').blockers.join(' ')).toContain('Infectious Toxicity');
    expect(M.buy(b, 'e:poison/pandemic')).toBeNull();
    b = M.buy(b, 'e:poison/infectious-toxicity')!;
    b = M.buy(b, 'e:poison/death-transmission')!;
    expect(M.offer(b, 'e:poison/death-transmission').state).toBe('maxed');
    b = M.buy(b, 'e:poison/transmission-radius')!;
    b = M.buy(b, 'e:poison/potent-infection')!;
    const o = M.offer(b, 'e:poison/pandemic');
    expect(o.cost).toBe(ELEMENT_RULES.cost.keystone);
    expect(o.pool).toBe('element');
    const before = M.elementPoints(b).spent;
    b = M.buy(b, 'e:poison/pandemic')!;
    expect(M.elementPoints(b).spent - before).toBe(3);
  });

  test('several branches fit the budget, three keystones never do', () => {
    // a full branch is 13 points, the shortest way to a keystone 7: two keystones (14) fit, three (21) do not
    const shortest = (br: string) => ELEMENTS.poison.nodes.filter((n) => n.branch === br);
    let b = M.pickElement(formed(), 'poison')!;
    for (const br of ['infection', 'toxic-rupture']) for (const n of shortest(br)) b = M.buy(b, n.id) ?? b;
    expect(M.sheet(b).element!.branches.filter((x) => x.keystone).length).toBe(2);
    expect(M.elementPoints(b).free).toBe(0);
    for (const n of shortest('toxic-wasteland')) expect(M.buy(b, n.id)).toBeNull();
    // a full branch and one more point
    let c = M.pickElement(formed(), 'poison')!;
    for (const n of shortest('toxic-wasteland')) while (M.buy(c, n.id)) c = M.buy(c, n.id)!;
    expect(M.elementPoints(c).spent).toBe(13);
    c = M.buy(c, 'e:poison/infectious-toxicity')!;
    expect(M.elementPoints(c).free).toBe(0);
  });

  test('the weapon layers are untouched: an element changes no weapon number and no weapon mechanic', () => {
    let b = M.buy(M.newBuild('gunner', 40), 'p:gunner/gatling')!;
    b = M.pickSecondary(b, 'arc')!;
    for (let i = 0; i < 5; i++) b = M.buy(b, 'p:gunner/speed') ?? b;
    const plain = M.sheet(b);
    let e = M.pickElement(b, 'poison')!;
    for (const n of ELEMENTS.poison.nodes.slice(1)) while (M.buy(e, n.id)) e = M.buy(e, n.id)!;
    const el = M.sheet(e);
    for (const [id, v] of Object.entries(plain.stats)) expect(el.stats[id]).toBe(v);
    expect(el.lines).toEqual(plain.lines);
    expect(el.mechanics.map((m) => m.def.id)).toEqual(plain.mechanics.map((m) => m.def.id));
    expect(el.pointsFree).toBe(plain.pointsFree);
    expect(plain.element).toBeNull();
  });

  test('a build without an element is what it was: the same sheet with or without the element catalogue', () => {
    const old = M.createModel({ weapons: WEAPONS, pairs: PAIRS, rules: RULES });
    for (const w of ['gunner', 'cannon', 'beam'] as const) {
      let b = M.newBuild(w, 30);
      b = M.buy(b, `p:${w}/power`) ?? b;
      const a = M.sheet(b), z = old.sheet(b);
      expect({ ...a, element: undefined }).toEqual({ ...z, element: undefined });
      expect(a.element).toBeNull();
      expect(M.treesOf(b)).toEqual(old.treesOf(b));
    }
  });

  test('the offer: before and after numbers for an enhancement, the new behaviour for a mechanic and a keystone', () => {
    let b = M.pickElement(formed(), 'poison')!;
    const o1 = M.offer(b, 'e:poison/infectious-toxicity');
    expect(o1.lines.map((l) => [l.id, l.before, l.after, l.delta])).toEqual([['poison.buildup', '25', '30', '+20%']]);
    b = M.buy(b, 'e:poison/infectious-toxicity')!;
    const o2 = M.offer(b, 'e:poison/death-transmission');
    expect(o2.changes!.map((c) => c.id)).toEqual(['poison.transmission']);
    expect(o2.changes![0].before).toBe('');
    expect(o2.changes![0].after).toContain(`${ELEMENTS.poison.stats.find((x) => x.id === 'poison.spreadShare')!.base}%`);
    for (const id of ['e:poison/death-transmission', 'e:poison/transmission-radius', 'e:poison/potent-infection']) b = M.buy(b, id)!;
    const o3 = M.offer(b, 'e:poison/pandemic');
    expect(o3.changes![0].before).toContain('passes to each');            // Death Transmission, as it is now
    expect(o3.changes![0].after).toContain('generations');
    // the root's offer is the choice itself
    const r = M.offer(formed(), 'e:poison/root');
    expect(r.can).toBe(true);
    expect(r.gains.map((m) => m.id)).toEqual(['poison.toxicity']);
  });
});

/* ================================================================== Status effects */

describe('status effects', () => {
  test('the application resolver: every weapon fills its main target at about the same pace', () => {
    // a probe ability consumes what each application adds, so the meter never caps; 10 s of fire at one enemy
    const pace: Record<string, number> = {};
    for (const w of ['gunner', 'cannon', 'missile', 'railgun', 'arc', 'beam', 'plasma'] as const) {
      P.consumeOnApply = true; applied = 0;
      const { f } = bench({ weapon: w, nodes: [] });
      foe(f, 7);
      skip(f, 600);
      pace[w] = applied / 10;
    }
    const buildup = ELEMENTS.poison.stats.find((s) => s.id === 'poison.buildup')!.base!;
    for (const [w, v] of Object.entries(pace)) expect([w, near(v, buildup, 0.2)]).toEqual([w, true]);
  });

  test('a gun firing at its rhythm band still fills at the stated pace: build-up follows the rate it really fires at', () => {
    // a Gatling with the Speed lane buys far more fire rate than its band lets it fire; the surplus is damage per
    // shot. Build-up was divided by the rate BOUGHT, so such a gun filled a quarter slower than every text says.
    // The Gatling's sheet already sits at the top of its band; its spin-up then multiplies the live rate past it.
    P.consumeOnApply = true; applied = 0;
    const { f, t, id } = bench({ weapon: 'gunner', nodes: [], mechanics: ALL_MECHANICS.filter((m) => m.id.startsWith('gunner.')) });
    for (let k = 0; k < 10; k++) { const b = f.buy(id, 'p:gunner/speed'); if (!b.ok) throw new Error(b.reason); }
    const s = tw(f, t).sheet.stats, band = bandOfStats(s)!;
    expect(s.rate).toBeGreaterThanOrEqual(band.max - 1e-6);
    foe(f, 7);
    skip(f, 300);                       // spun up
    expect(tw(f, t).spin).toBeGreaterThan(0.9);
    const shots0 = tw(f, t).shots; applied = 0;
    skip(f, 600);
    expect(near((tw(f, t).shots - shots0) / 10, band.max, 0.05)).toBe(true);   // it fires at its band, not faster
    const buildup = ELEMENTS.poison.stats.find((x) => x.id === 'poison.buildup')!.base!;
    expect(near(applied / 10, buildup, 0.1)).toBe(true);
  });

  test('pierced enemies and enemies an area reaches take their stated smaller share', () => {
    // the railgun's slug pierces: the enemy behind the target takes `pierce` of the first one's build-up
    const { f } = bench({ weapon: 'railgun', tile: [4, 12], nodes: [], mechanics: ALL_MECHANICS.filter((m) => m.id.startsWith('railgun.')) });
    const a = foe(f, 9), b = foe(f, 8);
    skip(f, 2);
    const ma = meterOf(a, 'poison'), mb = meterOf(b, 'poison');
    expect(ma).toBeGreaterThan(0);
    expect(near(mb / ma, LIM.apply.pierce, 0.05)).toBe(true);
  });

  test('one attack applies once per enemy (a shell and its blast are not added)', () => {
    const { f, t } = bench({ weapon: 'cannon', mechanics: ALL_MECHANICS.filter((m) => m.id === 'cannon.blast'), nodes: [] });
    const target = foe(f, 7.4, { off: 0.2 }), side = foe(f, 7);   // 'first': the shell's target is the one further on
    let first = 0;
    for (let i = 0; i < 120 && !first; i++) { f.step(); first = meterOf(target, 'poison'); }
    skip(f, 2);
    const s = f.tower(1)!.sheet.stats;
    const perShot = 25 / Math.min(40, s.rate);
    expect(near(meterOf(target, 'poison'), perShot, 0.02)).toBe(true);
    // the enemy beside it took the blast's share of a shot of (blast %) of the shell
    expect(meterOf(side, 'poison')).toBeGreaterThan(0);
    expect(meterOf(side, 'poison')).toBeLessThan(meterOf(target, 'poison'));
    // the rule itself: a second hit of the same attack (root) on the same enemy adds only what it adds above the first
    const c = coreOf(f), T1 = f.tower(t.id)!, e = foe(f, 3);
    const dmg = T1.sheet.stats.damage;
    c.applyHit(T1 as never, e as never, 'attack', 0, dmg, dmg, 987654, 0, false, false);
    const m1 = meterOf(e, 'poison');
    c.applyHit(T1 as never, e as never, 'explosion', 0, 0, dmg * 0.5, 987654, 0, false, false);
    expect(meterOf(e, 'poison')).toBe(m1);
    c.applyHit(T1 as never, e as never, 'attack', 0, dmg, dmg, 987655, 0, false, false);
    expect(meterOf(e, 'poison')).toBeCloseTo(2 * m1, 9);
  });

  test('duration and expiry: the status ends its last contribution\'s seconds after the last build-up', () => {
    const { f, t } = bench({ nodes: [] });
    const e = foe(f, 7);
    skip(f, 60);
    expect(stateOf(e)!.mask & 4).toBe(4);
    expect(e.status & ST_ELEMENT).toBe(ST_ELEMENT);
    f.sell(t.id);   // its contribution goes with it: nobody owns the status, it ends at the next status tick
    skip(f, 20);
    expect(meterOf(e, 'poison')).toBe(0);
    expect(e.elements).toBe(0);
    // a tower that stops firing: the status lasts `seconds` more, then ends
    const b2 = bench({ nodes: [] });
    const e2 = foe(b2.f, 7);
    skip(b2.f, 30);
    const secs = b2.f.tower(b2.id)!.sheet.stats['poison.seconds'];
    (e2 as { d: number }).d = 0.2;   // out of range: no more build-up
    skip(b2.f, Math.round(secs * 60) - 30);
    expect(meterOf(e2, 'poison')).toBeGreaterThan(0);
    skip(b2.f, 60);
    expect(meterOf(e2, 'poison')).toBe(0);
    expect(log.filter((x) => x.startsWith(`expire ${e2.id}`)).length).toBe(1);
  });

  test('stacking, refresh and ownership with several towers of the same element', () => {
    const { f } = bench({ nodes: TRANSMISSION });
    const t2 = addTower(f, { tile: [3, 6], element: 'poison' });
    const e = foe(f, 7);
    skip(f, 60);
    const cs = contributionsOf(e, 'poison');
    expect(cs.map((c) => c.tower).sort()).toEqual([1, t2.id].sort());
    // one meter, shared; parts per tower
    expect(near(cs.reduce((a, c) => a + c.amount, 0), meterOf(e, 'poison'), 1e-9)).toBe(true);
    // the cap is the highest max of the towers that applied it
    expect(stateOf(e)!.cap[2]).toBe(100);
    // the mechanics a contribution carries are its own tower's: only tower 1 has Death Transmission
    const bitT = 1 << ELEMENTS.poison.mechanics.findIndex((m) => m.id === 'poison.transmission');
    expect(cs.find((c) => c.tower === 1)!.mask & bitT).toBe(bitT);
    expect(cs.find((c) => c.tower === t2.id)!.mask & bitT).toBe(0);
  });

  test('a fifth tower replaces the weakest contribution only if it is stronger', () => {
    const { f, t } = bench({ nodes: [] });
    const e = foe(f, 7);
    const c = coreOf(f);
    const towers = [tw(f, t)];
    for (const tile of [[3, 6], [3, 7], [5, 7], [3, 5]] as [number, number][]) towers.push(addTower(f, { tile, element: 'poison' }) as never);
    // apply by hand with chosen potencies: towers 0..3 with 10, 20, 30, 40; the fifth with 5, then with 50
    towers.slice(0, 4).forEach((x, i) => c.applyCore(e as never, 2, f.tower(x.id) as never, 10, 0, 1, 10 * (i + 1)));
    c.applyCore(e as never, 2, f.tower(towers[4].id) as never, 10, 0, 1, 5);
    expect(contributionsOf(e, 'poison').map((x) => x.potency).sort((a, b) => a - b)).toEqual([10, 20, 30, 40]);
    c.applyCore(e as never, 2, f.tower(towers[4].id) as never, 10, 0, 1, 50);
    expect(contributionsOf(e, 'poison').map((x) => x.potency).sort((a, b) => a - b)).toEqual([20, 30, 40, 50]);
    expect(meterOf(e, 'poison')).toBe(60);    // every build-up filled the one meter
  });

  test('damage over time: split by the parts of the meter, each part at its own potency, credited to its tower', () => {
    const { f, t } = bench({ nodes: [] });
    const t2 = addTower(f, { tile: [3, 6], element: 'poison' });
    const e = foe(f, 7);
    const c = coreOf(f);
    // no weapon fire: put the meter on by hand, 30 from tower 1 and 10 from tower 2
    f.setTargeting(t.id, 'first'); (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 1e9; (f.tower(t2.id) as { pausedUntil: number }).pausedUntil = 1e9;
    c.applyCore(e as never, 2, f.tower(t.id) as never, 30, 0, 1, 10);
    c.applyCore(e as never, 2, f.tower(t2.id) as never, 10, 0, 1, 10);
    skip(f, 60);
    const d1 = f.tower(t.id)!.dealtBy!['poison.toxicity'] ?? 0, d2 = f.tower(t2.id)!.dealtBy!['poison.toxicity'] ?? 0;
    // 40 meter x 10 a second x 1 s, three to one
    expect(near(d1 + d2, 400, 0.05)).toBe(true);
    expect(near(d1 / d2, 3, 0.01)).toBe(true);
    // the damage meter books it under 'element'
    expect(f.tower(t.id)!.meter!.total.element).toBeCloseTo(d1, 6);
  });

  test('armour and shields: elemental damage is not cut by armour again (it is sized by what landed); shields take it first', () => {
    const { f, t } = bench({ nodes: [] });
    (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 1e9;
    const armoured = foe(f, 7, { armor: 1e6 });
    const shielded = foe(f, 6, { shield: 1000 });
    const c = coreOf(f);
    c.applyCore(armoured as never, 2, f.tower(t.id) as never, 50, 0, 1, 10);
    const hp0 = armoured.hp;
    skip(f, 60);
    expect(near(hp0 - armoured.hp, 500, 0.05)).toBe(true);    // 50 x 10 x 1 s, armour or not
    const before = armoured.hp;
    probe(f, t, (ctx) => { ctx.explode(armoured.x, armoured.y, 0.3, 100); });
    expect(before - armoured.hp).toBeCloseTo(100, 6);              // through armour by default
    const b2 = armoured.hp;
    probe(f, t, (ctx) => { ctx.explode(armoured.x, armoured.y, 0.3, 100, { armorIgnore: 0 }); });
    expect(b2 - armoured.hp).toBeCloseTo(100 * 0.25, 6);           // an element may ask for armour: its floor
    probe(f, t, (ctx) => { ctx.damage(shielded, 100, { shieldMult: 2 }); });
    expect(shielded.shield).toBeCloseTo(800, 6);
    expect(shielded.hp).toBe(1e12);
    probe(f, t, (ctx) => { ctx.damage(shielded, 100, { shieldMult: 99 }); });
    expect(shielded.shield).toBeCloseTo(800 - 100 * LIM.shieldMult.max, 6);
  });

  test('classes resist build-up: champions and bosses take less', () => {
    const { f, t } = bench({ nodes: [] });
    (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 1e9;
    const boss = foe(f, 7, { kind: 'boss' }), mite = foe(f, 6);
    probe(f, t, (ctx) => { ctx.apply(boss, 50); ctx.apply(mite, 50); });
    expect(meterOf(boss, 'poison')).toBeCloseTo(50 * LIM.resist.boss, 9);
    expect(meterOf(mite, 'poison')).toBe(50);
  });

  test('vulnerability, armour shred and healing cuts sit under the game\'s caps', () => {
    const { f, t } = bench({ nodes: [] });
    (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 1e9;
    const e = foe(f, 7, { armor: 100 });
    probe(f, t, (ctx) => { ctx.expose(e, 5, 2); ctx.shred(e, 5, 2); ctx.healCut(e, 5, 2); ctx.regenCut(e, 0.3, 2); });
    const hp = e.hp;
    probe(f, t, (ctx) => ctx.damage(e, 100, { armorIgnore: 1 }));
    expect(hp - e.hp).toBeCloseTo(100 * (1 + CAPS.damageTaken), 6);
    expect(coreOf(f).healMul(e as never)).toBeCloseTo(1 - LIM.healCut, 9);
    expect(coreOf(f).regenMul(e as never)).toBeCloseTo(0.7, 9);
    // the shred: armour x (1 - 0.75) at most
    const hp2 = e.hp;
    probe(f, t, (ctx) => ctx.damage(e, 1000, { armorIgnore: 0 }));
    // (extra damage taken comes before armour in the pipeline)
    expect(hp2 - e.hp).toBeCloseTo(1000 * (1 + CAPS.damageTaken) - 100 * (1 - CAPS.shred), 6);
  });

  test('health-based damage is capped: a share, the class, and an absolute cap by the wave\'s reference hit', () => {
    const { f, t } = bench({ nodes: [] });
    (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 1e9;
    const big = foe(f, 7, { hp: 1e12 }), small = foe(f, 6, { hp: 1000 }), boss = foe(f, 5, { kind: 'boss', hp: 1000 });
    probe(f, t, (ctx) => { ctx.healthDamage(big, 0.5); ctx.healthDamage(small, 0.5); ctx.healthDamage(boss, 0.05); });
    expect(1e12 - big.hp).toBeCloseTo(LIM.health.capHits * coreOf(f).refHit(1), 3);
    expect(1000 - small.hp).toBeCloseTo(1000 * LIM.health.share, 6);
    expect(1000 - boss.hp).toBeCloseTo(1000 * 0.05 * LIM.health.resist.boss, 6);
  });
});

/* ================================================================== Triggered effects */

describe('triggered effects', () => {
  test('on-death effects run exactly once per qualifying death, after the attack, whoever killed it', () => {
    P.dot = false;                                        // the plain tower's bullet must be what kills it
    const { f, t } = bench({ nodes: TRANSMISSION });
    const plain = addTower(f, { tile: [3, 6] });          // a tower without an element
    const e = foe(f, 7, { hp: 1e12 });
    skip(f, 30);
    expect(meterOf(e, 'poison')).toBeGreaterThan(0);
    (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 1e9;
    skip(f, 30);                                          // its bullets in flight land first
    (e as { hp: number }).hp = 1;                         // the plain tower's next bullet kills it
    skip(f, 30);
    expect(e.alive).toBe(false);
    const deaths = log.filter((x) => x.startsWith('death'));
    expect(deaths.length).toBe(1);
    expect(deaths[0]).toContain(`t${t.id}`);              // the contribution's tower acts
    expect(deaths[0]).toContain(`k${plain.id}`);          // the killer was the other tower
  });

  test('a lethal hit still qualifies its enemy: the first and killing hit applies before the death is processed', () => {
    const { f, t } = bench({ nodes: TRANSMISSION });
    const e = foe(f, 7, { hp: 1 });
    skip(f, 10);
    expect(e.alive).toBe(false);
    expect(log.filter((x) => x.startsWith(`death ${e.id} t${t.id}`)).length).toBe(1);
  });

  test('threshold effects consume the configured build-up, at most once per guard', () => {
    const { f, t } = bench({ nodes: RUPTURE });
    (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 1e9;
    const e = foe(f, 7);
    probe(f, t, (ctx) => { ctx.apply(e, 99); ctx.apply(e, 30); ctx.apply(e, 1); });
    expect(meterOf(e, 'poison')).toBe(125);               // capped at the tower's max (100 + Toxic Capacity 25)
    skip(f, 1);
    expect(log.filter((x) => x.startsWith('threshold')).length).toBe(1);
    expect(meterOf(e, 'poison')).toBe(75);
    probe(f, t, (ctx) => ctx.apply(e, 50));                // reached again within the guard: waits
    skip(f, 1);
    expect(log.filter((x) => x.startsWith('threshold')).length).toBe(1);
    skip(f, Math.ceil(LIM.thresholdGuard * 60));
    probe(f, t, (ctx) => ctx.apply(e, 1));
    skip(f, 1);
    expect(log.filter((x) => x.startsWith('threshold')).length).toBe(2);
  });

  test('explosions respect their target limit; abilities their cooldown', () => {
    const { f, t } = bench({ nodes: [] });
    (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 1e9;
    const es: EnemyView[] = [];
    for (let i = 0; i < 40; i++) es.push(foe(f, 6 + i * 0.02, { off: ((i % 5) - 2) * 0.05 }));
    let n = 0;
    probe(f, t, (ctx) => { n = ctx.explode(4.5, 6.3, 3, 10, { targets: 99 }); });
    expect(n).toBe(LIM.explosionTargets);
    expect(es.filter((e) => e.hp < 1e12).length).toBe(LIM.explosionTargets);
    // ability cooldown: a 'tick' ability with a cooldown of 1 s runs once a second, not every status tick
    let runs = 0;
    const CD = defineElement({ id: 'poison', potency: () => 1, abilities: [{ mechanic: 'poison.toxicity', on: 'tick', cooldown: 1, run() { runs++; } }] });
    const b = elementBench({ elements: [CD], element: 'poison' });
    foe(b.f, 7);
    skip(b.f, 30);
    const r0 = runs;
    skip(b.f, 120);
    expect(runs - r0).toBeGreaterThanOrEqual(1);
    expect(runs - r0).toBeLessThanOrEqual(3);
  });

  test('propagation respects the maximum depth', () => {
    P.deathSpread = 40; P.deathRadius = 0.35;   // reaches the next enemy (0.3 away, its radius counts), not the one after
    const { f, t } = bench({ nodes: TRANSMISSION });
    (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 1e9;
    // a column of enemies 0.3 tiles apart: each death spreads to the next, each a depth deeper
    const es: EnemyView[] = [];
    for (let i = 0; i < 10; i++) es.push(foe(f, 2 + i * 0.3, { hp: 1 }));
    probe(f, t, (ctx) => ctx.apply(es[0], 50));
    // kill them one by one: each death spreads to its neighbours (depth +1); nothing applies past LIM.depth
    for (const e of es) { probe(f, t, (ctx) => { if (e.alive) ctx.damage(e, 10); }); skip(f, 2); }
    const depths = log.filter((x) => x.startsWith('death')).map((x) => Number(/ d(\d+)/.exec(x)![1]));
    expect(Math.max(...depths)).toBe(LIM.depth);
    expect(log.filter((x) => x.startsWith('death')).length).toBe(LIM.depth + 1);
  });

  test('persistent areas expire; overlapping ones are capped; allowances per tower and in all', () => {
    const { f, t } = bench({ nodes: [] });
    (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 1e9;
    const e = foe(f, 7);
    // five zones on one enemy, 100 a second each: at most `overlap` count
    probe(f, t, (ctx) => { for (let i = 0; i < 5; i++) ctx.zone({ x: e.x + i * 0.01, y: e.y, r: 0.5, seconds: 2, dps: 100, merge: false }); });
    expect(f.elementZones!.length).toBe(5);
    const hp = e.hp;
    skip(f, 60);
    expect(near(hp - e.hp, 100 * LIM.zones.overlap, 0.15)).toBe(true);
    skip(f, 70);
    expect(f.elementZones!.length).toBe(0);
    // allowances: a tower keeps at most perTower; the oldest gives way
    probe(f, t, (ctx) => { for (let i = 0; i < LIM.zones.perTower + 3; i++) ctx.zone({ x: 1 + i * 0.5, y: 1, r: 0.2, seconds: 5, merge: false }); });
    skip(f, 1);
    expect(f.elementZones!.filter((z) => z.tower === t.id).length).toBe(LIM.zones.perTower);
    // merging: the same mechanic close by renews the old zone
    probe(f, t, (ctx) => { ctx.zone({ x: 8, y: 8, r: 0.5, seconds: 2 }); ctx.zone({ x: 8.1, y: 8, r: 0.6, seconds: 4 }); });
    const z = f.elementZones!.filter((x) => Math.abs(x.x - 8) < 0.01);
    expect(z.length).toBe(1);
    expect(z[0].r).toBeCloseTo(0.6, 9);
  });

  test('a spread carries its contribution\'s mechanics, one depth deeper, and attenuates', () => {
    const { f, t } = bench({ nodes: TRANSMISSION });
    (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 1e9;
    const a = foe(f, 7), b = foe(f, 7.3);
    probe(f, t, (ctx) => { ctx.apply(a, 60); }, 1);
    probe(f, t, (ctx) => { ctx.spread(a.x, a.y, 1, 30, { exclude: a }); }, 1);
    const cb = contributionsOf(b, 'poison');
    expect(cb.length).toBe(1);
    expect(cb[0].depth).toBe(2);
    expect(cb[0].mask).toBe(contributionsOf(a, 'poison')[0].mask);
    expect(meterOf(b, 'poison')).toBe(30);
    // the same enemy takes one spread per guard
    probe(f, t, (ctx) => { ctx.spread(a.x, a.y, 1, 30, { exclude: a }); });
    expect(meterOf(b, 'poison')).toBe(30);
  });
});

/* ================================================================== Gravity */

describe('gravity and freezing', () => {
  const still = (f: FightTest) => { for (const t of f.towers) (t as { pausedUntil: number }).pausedUntil = 1e9; };
  test('a pull moves enemies back along the lane towards the anchor, never past it, never forward, on the lane', () => {
    const { f, t } = bench({ nodes: [] });
    still(f);
    const anchor = foe(f, 5), a = foe(f, 6), b = foe(f, 5.5), behind = foe(f, 4.2);
    const d0 = [a.d, b.d, behind.d];
    let moved = 0;
    probe(f, t, (ctx) => { moved = ctx.pull(anchor, 2, 3); });
    expect(moved).toBe(2);
    f.step();
    expect(behind.status & 2).toBe(2);                // slowed, not moved
    expect(a.status & ST_PULLED).toBe(ST_PULLED);
    const track: number[][] = [[a.d, b.d]];
    for (let i = 0; i < 60; i++) { f.step(); track.push([a.d, b.d]); }
    expect(a.d).toBeLessThan(d0[0]);
    expect(a.d).toBeGreaterThanOrEqual(anchor.d - 1e-9);
    expect(b.d).toBeGreaterThanOrEqual(anchor.d - 1e-9);
    // never forward, never more than the per-tick limit (no skipped segment)
    for (let i = 1; i < track.length; i++) for (let j = 0; j < 2; j++) {
      expect(track[i][j]).toBeLessThanOrEqual(track[i - 1][j] + 1e-12);
      expect(track[i - 1][j] - track[i][j]).toBeLessThanOrEqual(LIM.pull.perTick + 1e-9);
    }
    // on the lane: the straight test lane is x = 4.5, y = d - 0.5
    expect(a.x).toBeCloseTo(4.5, 6);
    expect(a.y).toBeCloseTo(a.d - 0.5, 6);
    expect(behind.d).toBe(d0[2]);
  });

  test('overlapping pulls are capped, heavy enemies resist, and a life budget prevents a permanent hold', () => {
    const { f, t } = bench({ nodes: [] });
    still(f);
    const mite = foe(f, 9), boss = foe(f, 9, { kind: 'boss', off: 0.1 });
    for (let k = 0; k < 4; k++) probe(f, t, (ctx) => ctx.pull({ x: 4.5, y: 2.5 }, 8, 3));
    const m0 = mite.d, b0 = boss.d;
    skip(f, 120);
    // the four orders did not add up: one order of 3 tiles, boss x resist
    expect(m0 - mite.d).toBeCloseTo(3, 6);
    expect(b0 - boss.d).toBeCloseTo(3 * LIM.pull.resist.boss, 6);
    // budget: pulls again and again never move it more than its life budget
    for (let k = 0; k < 20; k++) { probe(f, t, (ctx) => ctx.pull({ x: 4.5, y: 0.5 }, 12, 3)); skip(f, 30); }
    expect(9 - mite.d).toBeLessThanOrEqual(LIM.pull.budget.normal + 1e-9);
    expect(9 - boss.d).toBeLessThanOrEqual(LIM.pull.budget.boss + 1e-9);
  });

  test('normal movement resumes when the effect ends', () => {
    const { f, t } = bench({ nodes: [] });
    still(f);
    const e = foe(f, 8, { speed: 1 });
    probe(f, t, (ctx) => ctx.pull({ x: 4.5, y: 5.5 }, 4, 1));
    skip(f, 60);
    const d1 = e.d;
    skip(f, 60);
    expect(e.d - d1).toBeCloseTo(1, 1);               // a second of walking at speed 1
  });

  test('a gravity zone pulls every tick of it, within the same limits; enemies keep to the lane', () => {
    const { f, t } = bench({ nodes: [] });
    still(f);
    const es = [foe(f, 6.5), foe(f, 7), foe(f, 7.5)];
    probe(f, t, (ctx) => ctx.zone({ x: 4.5, y: 5.5, r: 2.5, seconds: 2, pull: 1, every: 0.1 }));
    const d0 = es.map((e) => e.d);
    skip(f, 150);
    es.forEach((e, i) => { expect(e.d).toBeLessThan(d0[i]); expect(e.d).toBeGreaterThanOrEqual(6 - 1e-6); expect(e.y).toBeCloseTo(e.d - 0.5, 6); });
  });

  test('freezing is a stun under the boss rule, then an immunity window', () => {
    const { f, t } = bench({ nodes: [] });
    still(f);
    const e = foe(f, 7, { speed: 1 }), boss = foe(f, 6, { kind: 'boss', speed: 1 });
    let a = 0, b = 0, c = 0, fr = false;
    probe(f, t, (ctx) => { a = ctx.freeze(e, 2); b = ctx.freeze(boss, 2); fr = ctx.frozen(e); });
    // it returns the seconds it really holds: the boss rule shortens the boss's
    expect(a).toBeCloseTo(2 * STATUS_RULE.normal.stun, 9);
    expect(b).toBeCloseTo(2 * STATUS_RULE.boss.stun, 9);
    expect(fr).toBe(true);
    skip(f, 1);
    expect(e.status & ST_FROZEN).toBe(ST_FROZEN);
    const d = e.d;
    skip(f, 60);
    expect(e.d).toBe(d);
    skip(f, Math.ceil((2 * STATUS_RULE.boss.stun) * 60));
    expect(boss.status & ST_FROZEN).toBe(0);           // the boss's freeze was a quarter as long
    skip(f, 70);
    probe(f, t, (ctx) => { c = ctx.freeze(e, 2); });
    expect(c).toBe(0);                                 // immune for a while after
    skip(f, Math.ceil(LIM.freeze.immune * 60) + 10);
    probe(f, t, (ctx) => { c = ctx.freeze(e, 2); });
    expect(c).toBeGreaterThan(0);
  });
});

/* ================================================================== saves */

describe('saves', () => {
  test('a run with an element saves and loads; a save from before the elements still loads', () => {
    const { f, t } = elementBench({ element: 'poison', nodes: [['e:poison/toxic-persistence', 3], 'e:poison/death-residue'] });
    void t;
    const sv = f.save!();
    expect(sv.towers[0].element).toBe('poison');
    const g = loadFight(sv) as FightTest;
    const t2 = g.towers[0];
    expect(t2.element).toBe('poison');
    expect(t2.build.ranks['e:poison/death-residue']).toBe(1);
    expect(t2.elementMechanics).toEqual(['poison.toxicity', 'poison.residue']);
    // an old save: no element field, a meter of three sources
    const old = JSON.parse(JSON.stringify(sv));
    delete old.towers[0].element;
    for (const k of Object.keys(old.towers[0].ranks)) if (k.startsWith('e:')) delete old.towers[0].ranks[k];
    old.towers[0].meter = { src: [10, 0, 0], names: [['direct', 'primary', 10]], win: [] };
    const h = loadFight(old);
    expect(h.towers[0].element).toBeNull();
    expect(h.towers[0].meter!.total.all).toBe(10);
    expect(JSON.stringify(createTestFight({ seed: 1 }).save!())).not.toContain('element');
  });
});

/* ================================================================== stress */

describe('stress', () => {
  /** 400 enemies poisoned, 40 overlapping zones, gravity anchors, 200 simultaneous deaths with spreading. */
  function stress(seed: number): { sum: number; deaths: number; dropped: number; ms: number; zones: number; maxActions: number } {
    P.deathSpread = 30; P.deathRadius = 1; P.deathDepth = 9;
    const f = createTestFight({ seed, mechanics: ALL_MECHANICS, elements: [PROBE] });
    f.addGold(1e12);
    const ids: number[] = [];
    for (let r = 0; r < f.rows && ids.length < 6; r += 2) for (let c = 0; c < f.cols && ids.length < 6; c += 3) {
      if (!f.buildable(c, r)) continue;
      const p = f.place('cannon', c, r);
      if (!p.ok) continue;
      f.setLevel(p.tower.id, 40); f.buy(p.tower.id, 'p:cannon/heavy-artillery'); f.pickElement!(p.tower.id, 'poison');
      f.buy(p.tower.id, 'e:poison/infectious-toxicity'); f.buy(p.tower.id, 'e:poison/death-transmission');
      ids.push(p.tower.id);
    }
    const len = f.lane.len;
    const es: EnemyView[] = [];
    for (let k = 0; k < 400; k++) es.push(f.spawn('mite', { d: 1 + (k / 400) * len * 0.85, off: ((k % 7) - 3) * 0.08, hp: 1e9, speed: 0.2 }));
    const c = coreOf(f);
    const t0 = f.tower(ids[0])!;
    probe(f, t0, (ctx) => { for (const e of es) ctx.apply(e, 40); });
    // every tower its full allowance of overlapping zones along the lane; three of them gravity wells
    ids.forEach((id, i) => probe(f, f.tower(id)!, (ctx) => {
      for (let k = 0; k < LIM.zones.perTower; k++) {
        const e = es[(i * 7 + k * 50) % es.length];
        ctx.zone(i < 3 ? { x: e.x, y: e.y, r: 1.5, seconds: 8, dps: 50, apply: 5, merge: false } : { x: e.x, y: e.y, r: 2, seconds: 6, pull: 1.5, every: 0.1, merge: false });
      }
    }));
    skip(f, 30);
    // a wave of simultaneous deaths with spreading effects
    for (let k = 0; k < 200; k++) (es[k * 2] as { hp: number }).hp = 1;
    const times: number[] = [];
    let maxActions = 0;
    for (let k = 0; k < 600; k++) {
      const a = performance.now(); f.step(); times.push(performance.now() - a); f.drainEvents();
      maxActions = Math.max(maxActions, f.elementZones!.length);
    }
    expect(c.counts.pulls).toBeGreaterThan(0);
    times.sort((x, y) => x - y);
    const sum = es.reduce((a, e) => a + (e.alive ? Math.round(e.hp) : 0), 0);
    return { sum, deaths: c.counts.deaths, dropped: f.stats.dropped, ms: times.reduce((a, b) => a + b, 0) / times.length, zones: f.elementZones!.length, maxActions };
  }

  test('hundreds of enemies with statuses, many zones, simultaneous deaths, gravity: bounded, deterministic, in budget', () => {
    const a = stress(11), b = stress(11);
    expect(a.sum).toBe(b.sum);
    expect(a.deaths).toBe(b.deaths);
    expect(a.dropped).toBe(b.dropped);
    expect(a.deaths).toBeGreaterThanOrEqual(200);
    expect(a.maxActions).toBeLessThanOrEqual(LIM.zones.total);
    console.log(`element stress: ${a.deaths} deaths with effects, ${a.dropped} dropped by the budgets, ${a.ms.toFixed(3)} ms a tick (budget 2)`);
    expect(a.ms).toBeLessThan(2);
  });
});

/* ================================================================== the other triggers */

describe('the other triggers', () => {
  test('tower triggers (attack, hit, impact, apply), status applied, shield broken, zone enter / tick / expire', () => {
    const seen: Record<string, number> = {};
    const note = (k: string) => { seen[k] = (seen[k] ?? 0) + 1; };
    const TRIG = defineElement({
      id: 'poison', potency: () => 1,
      abilities: [
        { mechanic: 'poison.toxicity', on: 'attack', run(_c, a) { if (a.target) note('attack'); } },
        { mechanic: 'poison.toxicity', on: 'hit', run(_c, h) { note(h.crit ? 'crit' : 'hit'); if (h.dealt > 0) note('dealt'); } },
        { mechanic: 'poison.toxicity', on: 'impact', run() { note('impact'); } },
        { mechanic: 'poison.toxicity', on: 'apply', run() { note('apply'); } },
        { mechanic: 'poison.toxicity', on: 'statusApplied', run() { note('statusApplied'); } },
        { mechanic: 'poison.toxicity', on: 'shieldBroken', run() { note('shieldBroken'); } },
        { mechanic: 'poison.toxicity', on: 'zoneEnter', run() { note('zoneEnter'); } },
        { mechanic: 'poison.toxicity', on: 'zoneTick', run() { note('zoneTick'); } },
        { mechanic: 'poison.toxicity', on: 'zoneExpire', run() { note('zoneExpire'); } },
        // a mechanic this tower has not unlocked never runs
        { mechanic: 'poison.pandemic', on: 'hit', run() { note('locked'); } },
      ],
    });
    const { f, t } = elementBench({ elements: [TRIG], element: 'poison' });
    const e = foe(f, 7, { shield: 50 });
    skip(f, 30);
    expect(seen.attack).toBeGreaterThan(0);
    expect(seen.hit).toBeGreaterThan(0);
    expect(seen.dealt).toBeGreaterThan(0);
    expect(seen.impact).toBeGreaterThan(0);
    expect(seen.apply).toBeGreaterThan(0);
    expect(seen.statusApplied).toBe(1);
    expect(seen.shieldBroken).toBe(1);
    expect(seen.locked).toBeUndefined();
    (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 1e9;
    probe(f, t, (ctx) => ctx.zone({ x: e.x, y: e.y, r: 0.5, seconds: 1.2 }));
    skip(f, 90);
    expect(seen.zoneEnter).toBe(1);
    expect(seen.zoneTick).toBeGreaterThanOrEqual(2);
    expect(seen.zoneExpire).toBe(1);
  });

  test('several elements coexist on one enemy, each with its own state', () => {
    const { f, t } = bench({ nodes: [] });
    (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 1e9;
    const e = foe(f, 7);
    const c = coreOf(f);
    c.applyCore(e as never, 2, f.tower(t.id) as never, 40, 0, 1, 10);     // poison
    c.applyCore(e as never, 0, f.tower(t.id) as never, 30, 0, 1, 10);     // fire (its meter only: fire is a stub)
    expect(e.elements).toBe(0b101);
    expect(Array.from(e.elementFill!).slice(0, 3).map((x) => Math.round(x * 100))).toEqual([30, 0, 40]);
    skip(f, 1);
    expect(e.status & ST_ELEMENT).toBe(ST_ELEMENT);
  });
});

/* ================================================================== the owner's rule: change between waves only */

describe('changing an element between waves only', () => {
  test('while a wave runs: the first element and element points yes; change, removal, emptying, start-over no', () => {
    const { f, t } = elementBench({ element: 'poison', nodes: [['e:poison/infectious-toxicity', 1]] });
    const fresh = addTower(f, { tile: [3, 6] });
    const e = foe(f, 7);
    expect(f.waveRunning).toBe(true);
    const r1 = f.pickElement!(t.id, null);
    expect(r1.ok).toBe(false);
    if (!r1.ok) { expect(r1.code).toBe('wave'); expect(r1.reason).toBe('Change between waves.'); }
    expect(f.resetElement!(t.id).ok).toBe(false);
    expect(f.respec(t.id).ok).toBe(false);                       // would take the element away
    expect(f.tower(t.id)!.element).toBe('poison');
    expect(f.buy(t.id, 'e:poison/infectious-toxicity').ok).toBe(true);   // spending points: allowed
    expect(f.pickElement!(fresh.id, 'poison').ok).toBe(true);           // the first element: allowed
    // the model says the same when the game passes waveRunning
    const b = f.tower(t.id)!.build;
    expect(M.elementChangeBlocked(b, true)).toBe('Change between waves.');
    expect(M.elementChangeBlocked(b, false)).toBeNull();
    expect(M.elementOptions(M.clearElement(b), { waveRunning: true }).find((o) => o.element === 'poison')!.can).toBe(true);
    // between waves: allowed again
    (e as { hp: number }).hp = 0; (e as { alive: boolean }).alive = false;
    skip(f, 1);
    expect(f.waveRunning).toBe(false);
    expect(f.resetElement!(t.id).ok).toBe(true);
    expect(f.pickElement!(t.id, null).ok).toBe(true);
    expect(f.tower(t.id)!.element).toBeNull();
  });

  test('the fullest meter of an enemy, for the picture', () => {
    const { f, t } = bench({ nodes: [] });
    (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 1e9;
    const e = foe(f, 7);
    expect(e.elementTop).toBe(-1);
    const c = coreOf(f);
    c.applyCore(e as never, 2, f.tower(t.id) as never, 40, 0, 1, 10);
    c.applyCore(e as never, 0, f.tower(t.id) as never, 70, 0, 1, 10);
    expect(e.elementTop).toBe(0);
    expect(e.elementTopFill).toBeCloseTo(0.7, 6);
  });
});

/* ================================================================== rule B: elemental damage by what landed */

describe('elemental damage is sized by what the applying hits landed; build-up by the raw share', () => {
  test('the same tower on an armoured and an unarmoured enemy: equal meters, damage in the landed share', () => {
    const run = (armor: number) => {
      const { f, t } = elementBench({ elements: [PROBE], element: 'poison', nodes: [] });
      const e = foe(f, 7, { armor });
      skip(f, 150);
      const T = f.tower(t.id)!;
      return { meter: meterOf(e, 'poison'), dot: T.dealtBy!['poison.toxicity'] ?? 0, direct: T.dealtBy!.direct ?? 0, land: contributionsOf(e, 'poison')[0].land };
    };
    const plain = run(0);
    const { f } = elementBench({ element: 'poison' });
    const hit = f.tower(1)!.sheet.stats.damage;
    const plated = run(hit * 0.5);                   // half of a plain bullet lands
    expect(plated.meter).toBeCloseTo(plain.meter, 6);
    expect(plain.land).toBeCloseTo(1, 9);
    const share = plated.direct / plain.direct;      // what the bullets landed, on average
    expect(share).toBeLessThan(0.8);
    expect(near(plated.dot / plain.dot, share, 0.12)).toBe(true);
    console.log(`rule B: bullets landed ${(share * 100).toFixed(0)}%, elemental damage ${(plated.dot / plain.dot * 100).toFixed(0)}%, meters ${plain.meter.toFixed(1)} / ${plated.meter.toFixed(1)}`);
  });
});

/* ================================================================== second pass: the options the owners asked for */

describe('second pass: core options', () => {
  const hold = (f: FightTest, t: TowerView) => { (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 1e9; };

  test('spread: clean, below and filter choose the nearest ALLOWED enemies, with spread lines', () => {
    const { f, t } = bench({ nodes: [] });
    hold(f, t);
    const src = foe(f, 7), a = foe(f, 7.2), b = foe(f, 7.4), c = foe(f, 7.6);
    probe(f, t, (ctx) => { ctx.apply(src, 50); ctx.apply(a, 60); ctx.apply(b, 10); });
    f.drainEvents();
    let n = 0;
    probe(f, t, (ctx) => { n = ctx.spread(src.x, src.y, 2, 5, { targets: 1, exclude: src, clean: true }); });
    expect(n).toBe(1);
    expect(meterOf(c, 'poison')).toBe(5);                     // a and b carry poison: the nearest clean one is c
    expect(f.drainEvents().filter((e) => e.type === 'elementSpread' && e.enemy === c.id).length).toBe(1);
    skip(f, 30);
    probe(f, t, (ctx) => { ctx.spread(src.x, src.y, 2, 5, { targets: 1, exclude: src, below: 20 }); });
    expect(meterOf(b, 'poison')).toBeCloseTo(15, 6);           // a is at 60: b (10) is the nearest below 20
    skip(f, 30);
    probe(f, t, (ctx) => { ctx.spread(src.x, src.y, 2, 5, { targets: 2, exclude: src, filter: (e) => e.id === a.id }); });
    expect(meterOf(a, 'poison')).toBeCloseTo(65, 6);
  });

  test('a zone builds up to applyMax at most, and hits shields at its shieldMult', () => {
    const { f, t } = bench({ nodes: [] });
    hold(f, t);
    const e = foe(f, 7), s = foe(f, 9, { shield: 1000 });
    probe(f, t, (ctx) => { ctx.zone({ x: e.x, y: e.y, r: 0.4, seconds: 5, apply: 100, applyMax: 30 }); ctx.zone({ x: s.x, y: s.y, r: 0.4, seconds: 0.6, dps: 100, shieldMult: 2 }); });
    skip(f, 40);                                               // two zone ticks (before any shield recharge)
    expect(1000 - s.shield).toBeCloseTo(100 * 0.5 * 2 * 2, 3);   // two ticks of 50, x2 on the shield
    skip(f, 80);
    expect(meterOf(e, 'poison')).toBeCloseTo(30, 6);
  });

  test('set: a tower\'s expose, shred and cut follow its value down; another tower\'s stronger cut is not lowered', () => {
    const { f, t } = bench({ nodes: [] });
    const t2 = addTower(f, { tile: [3, 6], element: 'poison' });
    hold(f, t); hold(f, t2);
    const e = foe(f, 7, { armor: 100 });
    probe(f, t, (ctx) => { ctx.expose(e, 0.5, 2); ctx.expose(e, 0.2, 2); });
    const hp = e.hp; probe(f, t, (ctx) => ctx.damage(e, 100)); expect(hp - e.hp).toBeCloseTo(150, 6);   // the larger held
    probe(f, t, (ctx) => ctx.expose(e, 0.2, 2, { set: true }));
    const hp2 = e.hp; probe(f, t, (ctx) => ctx.damage(e, 100)); expect(hp2 - e.hp).toBeCloseTo(120, 6);
    probe(f, f.tower(t2.id)!, (ctx) => ctx.healCut(e, 0.6, 2));
    probe(f, t, (ctx) => ctx.healCut(e, 0.3, 2, { set: true }));   // not its own cut: the 0.6 stays
    expect(coreOf(f).healMul(e as never)).toBeCloseTo(0.4, 9);
    probe(f, f.tower(t2.id)!, (ctx) => ctx.healCut(e, 0.1, 2, { set: true }));
    expect(coreOf(f).healMul(e as never)).toBeCloseTo(0.9, 9);
  });

  test('renewing a slow or a mark every status tick makes an event when it starts or changes, not each time', () => {
    const REN = defineElement({ id: 'poison', potency: () => 1, abilities: [{ mechanic: 'poison.toxicity', on: 'tick', run(ctx, e) { ctx.slow(e, 0.3, 0.5); ctx.expose(e, 0.2, 0.5); } }] });
    const { f, t } = elementBench({ elements: [REN], element: 'poison' });
    hold(f, t);
    const e = foe(f, 7);
    probe(f, t, (ctx) => ctx.apply(e, 50));
    const evs = collect(f, 120);
    expect(evs.filter((x) => x.type === 'slow').length).toBe(1);
    expect(evs.filter((x) => x.type === 'mark').length).toBe(1);
  });

  test('tally, left, own and per-tower ready', () => {
    const { f, t } = bench({ nodes: [] });
    const t2 = addTower(f, { tile: [3, 6], element: 'poison' });
    hold(f, t); hold(f, t2);
    const e = foe(f, 7);
    probe(f, t, (ctx) => { ctx.apply(e, 10); ctx.addStacks(e, 3, 10); ctx.addTally(e, 5, 10); ctx.consumeStacks(e, 3); ctx.addOwn(e, 2); });
    probe(f, f.tower(t2.id)!, (ctx) => { ctx.apply(e, 10); ctx.addOwn(e, 7); });
    let r: number[] = [];
    probe(f, t, (ctx) => { r = [ctx.stacks(e), ctx.tally(e), ctx.left(e), ctx.own(e), ctx.takeOwn(e), ctx.own(e)]; });
    expect(r.slice(0, 2)).toEqual([0, 5]);
    expect(r[2]).toBeCloseTo(f.tower(t.id)!.sheet.stats['poison.seconds'], 6);
    expect(r.slice(3)).toEqual([2, 2, 0]);
    probe(f, f.tower(t2.id)!, (ctx) => { r = [ctx.own(e)]; });
    expect(r).toEqual([7]);                                     // the other tower's own value is untouched
    let a = false, b = false, c = false;
    probe(f, t, (ctx) => { a = ctx.ready(0, 1); b = ctx.ready(0, 1); });
    probe(f, f.tower(t2.id)!, (ctx) => { c = ctx.ready(0, 1); });
    expect([a, b, c]).toEqual([true, false, true]);
  });

  test('best: the strongest value of a stat among the contributions', () => {
    const { f, t } = bench({ nodes: [['e:poison/infectious-toxicity', 3]] });
    const t2 = addTower(f, { tile: [3, 6], element: 'poison' });
    hold(f, t); hold(f, t2);
    const e = foe(f, 7);
    probe(f, f.tower(t2.id)!, (ctx) => ctx.apply(e, 10));
    let v = 0;
    probe(f, f.tower(t2.id)!, (ctx) => { v = ctx.best(e, 'poison.buildup'); });
    expect(v).toBe(25);
    probe(f, t, (ctx) => ctx.apply(e, 10));
    probe(f, f.tower(t2.id)!, (ctx) => { v = ctx.best(e, 'poison.buildup'); });
    expect(v).toBe(f.tower(t.id)!.sheet.stats['poison.buildup']);
  });

  test('health damage and damage in status ticks are not dropped by the per-tower effect budget', () => {
    const HD = defineElement({ id: 'poison', potency: () => 1, abilities: [{ mechanic: 'poison.toxicity', on: 'tick', run(ctx, e) { ctx.healthDamage(e, 0.01); ctx.damage(e, 1); } }] });
    const { f, t } = elementBench({ elements: [HD], element: 'poison' });
    hold(f, t);
    const es: EnemyView[] = [];
    for (let i = 0; i < 200; i++) es.push(foe(f, 1 + (i % 9), { hp: 1e6, off: ((i % 7) - 3) * 0.05 }));
    probe(f, t, (ctx) => { for (const e of es) ctx.apply(e, 10); });
    skip(f, 15);
    expect(es.every((e) => e.hp < 1e6)).toBe(true);
    expect(f.stats.droppedBy?.['element effects'] ?? 0).toBe(0);
  });

  test('chain: build-up before damage (a killed enemy carries it into its death), the reached list', () => {
    const { f, t } = bench({ nodes: TRANSMISSION });
    hold(f, t);
    const a = foe(f, 7), b = foe(f, 7.3, { hp: 1 }), c = foe(f, 7.6);
    let reached: number[] = [];
    probe(f, t, (ctx) => { ctx.chain(a, { jumps: 2, range: 1, amount: 10, apply: 20 }); reached = ctx.reached.map((x) => x.id); });
    expect(reached).toEqual([b.id, c.id]);
    skip(f, 1);
    expect(b.alive).toBe(false);
    expect(log.filter((x) => x.startsWith(`death ${b.id}`) && x.endsWith('m20')).length).toBe(1);
  });

  test('the hit trigger gives the share and the build-up; views give stacks and time left; a level brings an element point', () => {
    const got: number[][] = [];
    const H = defineElement({ id: 'poison', potency: () => 1, abilities: [{ mechanic: 'poison.toxicity', on: 'hit', run(_c, h) { got.push([h.share, h.applied]); } }] });
    const { f } = elementBench({ elements: [H], element: 'poison' });
    const e = foe(f, 7);
    skip(f, 10);
    expect(got.length).toBeGreaterThan(0);
    expect(got[0][0]).toBe(1);
    expect(got[0][1]).toBeGreaterThan(0);
    expect(e.elementStacks![2]).toBe(0);
    expect(e.elementUntil![2]).toBeGreaterThan(f.time);
    const g = createTestFight({ seed: 1 });
    g.addGold(1e9);
    const p = g.place('gunner', 5, 6);
    if (!p.ok) throw new Error(p.reason);
    g.setLevel(p.tower.id, 13);
    g.drainEvents();
    g.train(p.tower.id, 2);
    const ups = g.drainEvents().filter((x) => x.type === 'levelUp').map((x) => [x.amount, x.name]);
    expect(ups).toEqual([[14, 'elementPoint'], [15, '']]);
  });
});

/* ================================================================== third pass: the work of a tick */

describe('third pass: the work of a tick (review findings 4 and 5)', () => {
  const CHAIN_NODES: [string, number][] = [...TRANSMISSION, ...RUPTURE];
  /** The review's synthetic chain: a death sets off the next enemy's threshold, which kills it. */
  const CHAIN = defineElement({
    id: 'poison', potency: () => 1,
    abilities: [
      { mechanic: 'poison.toxicity', on: 'tick', run() {} },
      {
        mechanic: 'poison.transmission', on: 'death',
        run(ctx, e) { let m: EnemyView | null = null; for (const n of ctx.near(e.x, e.y, 0.45, e)) if (n.d > e.d && (!m || n.d < m.d)) m = n; if (m) ctx.apply(m, 200); },
      },
      { mechanic: 'poison.rupture', on: 'threshold', run(ctx, e) { ctx.damage(e, 1e9); } },
    ],
  });
  type Inner = { etrigs: { e: EnemyView | null; kind: number }[]; etrigHead: number; units: number };
  const queuedOn = (c: object, e: EnemyView) => { const q = c as unknown as Inner; return q.etrigs.slice(q.etrigHead).some((x) => x.e === e); };
  function chain() {
    const { f, t } = elementBench({ elements: [CHAIN], element: 'poison', nodes: CHAIN_NODES as never, waypoints: [[4, -1], [4, 13]] });
    (f.tower(t.id) as unknown as { pausedUntil: number }).pausedUntil = 1e9;
    const es: EnemyView[] = [];
    for (let i = 0; i < 150; i++) es.push(foe(f, 0.3 + i * 0.08, { hp: 1e6, speed: 0 }));
    probe(f, t, (ctx) => { for (const e of es) ctx.apply(e, 10); });
    probe(f, t, (ctx) => ctx.damage(es[0], 1e9));
    const c = coreOf(f);
    let stuck = 0, maxUnits = 0, ticks = 0;
    const deadBy: number[] = [];
    for (; ticks < 600 && es.some((e) => e.alive); ticks++) {
      f.step(); f.drainEvents();
      maxUnits = Math.max(maxUnits, (c as unknown as Inner).units);
      deadBy.push(es.filter((e) => !e.alive).length);
      // a pending threshold bit always has its trigger waiting (never stuck)
      for (const e of es) { const st = stateOf(e); if (e.alive && st && st.pending && !queuedOn(c, e)) stuck++; }
    }
    skip(f, 5);
    return { f, c, es, stuck, maxUnits, ticks, deadBy };
  }

  test('a chain of deaths and thresholds runs to its end over several ticks: nothing stuck, nothing dropped, deterministic', () => {
    const a = chain(), b = chain();
    // the chain runs to the end of the line (each death sets off one enemy further along, up to 0.45 away)
    expect(a.es[a.es.length - 1].alive).toBe(false);
    expect(a.c.counts.thresholds).toBe(149);
    expect(a.c.counts.deaths).toBe(a.c.counts.thresholds + 1);
    expect(a.stuck).toBe(0);
    expect(Object.keys(a.f.stats.droppedBy ?? {}).filter((k) => k.startsWith("element"))).toEqual([]);
    expect(a.c.waiting).toEqual({ enemy: 0, tower: 0, deaths: 0 });
    expect(a.deadBy).toEqual(b.deadBy);
    // spread over ticks: no tick does much more than its work units (one item may finish past them)
    expect(a.maxUnits).toBeLessThanOrEqual(ELEMENT_WORK.work.units + 10);
  });

  test('with little work a tick, the chain still ends; it only takes more ticks', () => {
    const was = ELEMENT_WORK.work.units;
    ELEMENT_WORK.work.units = 5;
    try {
      const a = chain();
      ELEMENT_WORK.work.units = was;
      const b = chain();
      // the same enemies die, only later
      expect(a.es.map((e) => e.alive)).toEqual(b.es.map((e) => e.alive));
      expect(a.c.counts.deaths).toBe(b.c.counts.deaths);
      expect(a.stuck).toBe(0);
      expect(a.ticks).toBeGreaterThan(5);
      expect(a.c.counts.carried).toBeGreaterThan(0);
    } finally { ELEMENT_WORK.work.units = was; }
  });

  test('a full queue drops and counts; the dropped threshold leaves no pending bit, so it can fire again', () => {
    const was = ELEMENT_WORK.queue.enemy;
    ELEMENT_WORK.queue.enemy = 5;
    try {
      P.thresholdConsume = 0;
      const { f, t } = bench({ nodes: RUPTURE as never });
      (f.tower(t.id) as unknown as { pausedUntil: number }).pausedUntil = 1e9;
      P.dot = false;
      const es: EnemyView[] = [];
      for (let i = 0; i < 20; i++) es.push(foe(f, 2 + i * 0.1, { hp: 1e9, speed: 0 }));
      probe(f, t, (ctx) => { for (const e of es) ctx.apply(e, 1); });     // the statuses start (their triggers queue too)
      skip(f, 2);
      const before = f.stats.droppedBy?.['element enemy triggers'] ?? 0;
      probe(f, t, (ctx) => { for (const e of es) ctx.apply(e, 200); });
      const pend = es.filter((e) => stateOf(e)!.pending).length;
      expect(pend).toBe(5);
      expect((f.stats.droppedBy?.['element enemy triggers'] ?? 0) - before).toBe(15);
      skip(f, 2);
      expect(log.filter((x) => x.startsWith('threshold')).length).toBe(5);
      expect(es.filter((e) => stateOf(e)!.pending).length).toBe(0);
    } finally { ELEMENT_WORK.queue.enemy = was; }
  });

  test('a threshold carried past its tick still runs when its enemy dies while it waits (on the enemy as it died)', () => {
    const was = ELEMENT_WORK.work.units;
    ELEMENT_WORK.work.units = 1;
    try {
      P.thresholdConsume = 0;
      const { f, t } = bench({ nodes: RUPTURE as never });
      (f.tower(t.id) as unknown as { pausedUntil: number }).pausedUntil = 1e9;
      P.dot = false;
      const es: EnemyView[] = [];
      for (let i = 0; i < 6; i++) es.push(foe(f, 2 + i * 0.1, { hp: 1e9, speed: 0 }));
      probe(f, t, (ctx) => { for (const e of es) ctx.apply(e, 1); });
      skip(f, 10);
      probe(f, t, (ctx) => { for (const e of es) ctx.apply(e, 200); });
      skip(f, 1);                                   // one threshold ran, five wait
      expect(coreOf(f).waiting.enemy).toBe(5);
      for (const e of es.slice(3)) (e as unknown as { hp: number }).hp = 0.5;
      probe(f, t, (ctx) => { for (const e of es.slice(3)) ctx.damage(e, 10); });
      skip(f, 10);
      expect(log.filter((x) => x.startsWith('threshold')).length).toBe(6);
    } finally { ELEMENT_WORK.work.units = was; }
  });

  /** The review's spike: eight towers, one per element (two branches to the keystones), 400 packed enemies all near
   *  every threshold at once. */
  function spike() {
    const f = createTestFight({ seed: 1, mechanics: ALL_MECHANICS, elements: ALL_ELEMENTS });
    f.addGold(1e13);
    const PICK: Record<string, number[]> = { fire: [0, 2], frost: [0, 1], poison: [0, 2], corrosion: [1, 2], electricity: [0, 2], gravity: [0, 1], radiation: [0, 2], void: [1, 2] };
    const W = ['cannon', 'missile', 'arc', 'gunner', 'railgun', 'beam'] as const;
    const tiles: [number, number, number][] = [];
    for (let c = 0; c < f.cols; c++) for (let r = 0; r < f.rows; r++) if (f.buildable(c, r)) tiles.push([c, r, Math.hypot(c + 0.5 - 4.5, r + 0.5 - 5.5)]);
    tiles.sort((a, b) => a[2] - b[2]);
    const ids = ELEMENT_IDS.map((el, i) => {
      const w = W[i % 6];
      const p = f.place(w, tiles[i][0], tiles[i][1]);
      if (!p.ok) throw new Error(p.reason);
      f.setLevel(p.tower.id, 40); f.buy(p.tower.id, `p:${w}/${FORM[w]}`); f.pickElement!(p.tower.id, el);
      for (const bi of PICK[el]) for (const n of ELEMENTS[el].nodes.filter((x) => x.branch === ELEMENTS[el].branches[bi].id)) f.buy(p.tower.id, n.id);
      return p.tower.id;
    });
    const es: EnemyView[] = [];
    for (let k = 0; k < 400; k++) es.push(f.spawn('mite', { d: 14 + (k / 400) * 4, off: ((k % 9) - 4) * 0.07, hp: 3000, speed: 0.05, wave: 40 }));
    for (const id of ids) probe(f, f.tower(id)!, (ctx) => { for (const e of es) if (e.alive) ctx.apply(e, ctx.stat(ELEMENTS[ctx.element].status.max) * 0.95); });
    const times: number[] = [];
    for (let k = 0; k < 120; k++) { const a = performance.now(); f.step(); times.push(performance.now() - a); f.drainEvents(); }
    return { f, es, times, counts: { ...coreOf(f).counts }, waiting: coreOf(f).waiting };
  }

  test('the review\'s spike: no long tick, every death and threshold handled, deterministic', () => {
    spike();                                       // warms the code up (the first run of a scene is slower)
    const a = spike(), b = spike();
    expect(a.counts).toEqual(b.counts);
    expect(a.es.every((e) => !e.alive)).toBe(true);
    expect(a.counts.deaths).toBe(400);
    expect(a.waiting).toEqual({ enemy: 0, tower: 0, deaths: 0 });
    const worst = Math.max(...a.times.slice(1)), first = a.times[0];
    console.log(`element spike: worst tick ${worst.toFixed(1)} ms (first ${first.toFixed(1)} ms), ${a.counts.thresholds} thresholds, ${a.counts.carried} carried`);
    expect(worst).toBeLessThan(25);                // loose: the aim is under 4 ms on a quiet machine
  });
});
