// The Carrier and its Drones (ENEMIES_BUILD.md; the owner's specification, sections 3.4 and 8). Tests prove rules,
// not strength: the numbers are read from the data, the ten spawning rules hold with real towers, nothing spawns
// from a Drone, the alive limit is kept, rewards cannot be farmed. Owner: the owner of Carrier and Broodmother.
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { EnemyView, FightEvent, FightTest } from '../src/rpg/sim/contract';
import { ENEMIES } from '../src/rpg/data/enemies';
import { ARMOUR, defineEnemy } from '../src/rpg/data/enemies/kit';
import { CARRIER_DRONES } from '../src/rpg/data/enemies/carrier';
import { ARCHETYPES, OFFSPRING as WAVE_OFFSPRING } from '../src/rpg/data/waves';
import { createTestFight } from '../src/rpg/sim/fight';
import { ALL_MECHANICS } from '../src/rpg/sim/mechanics';
import { compose, modMask } from '../src/rpg/sim/enemies/core/compose';
import { scoreFor } from '../src/rpg/sim/enemies/core/targeting';
import { alive, enemy, enemyBench, ofType, run, strike, tower } from '../src/rpg/sim/enemies/core/testkit';
import { GRUNT_SPEED, OFFSPRING, speedScale } from '../src/rpg/sim/rules';
import { campaignWave } from '../src/rpg/sim/waves/index';
import { offspringThreat, unitThreat } from '../src/rpg/sim/waves/generate';

const CARRIER = ENEMIES.carrier, DRONE = ENEMIES.drone;
const ON_DEATH = CARRIER.abilities.find((a) => a.id === 'onDeath')!;
const TICK = 1 / 60;
const close = (a: number | undefined, b: number | undefined, rel = 1e-6) => expect(Math.abs((a ?? NaN) - (b ?? NaN))).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(b ?? NaN)));
/** Fight fields the views do not carry (experience worth, live speed). */
const raw = (e: EnemyView) => e as unknown as { xpWorth: number; vNow: number; gold: number; immuneUntil: number };
/** A Grunt's health in this fight (wave 1): the yardstick of every share. */
const gruntHp = (f: FightTest) => { const g = enemy(f, 'grunt', 1); const hp = g.maxHp; strike(f, g, 1e12); run(f, TICK); return hp; };
const offspringOf = (evs: readonly FightEvent[], parent: number) => evs.filter((e) => e.type === 'offspring' && e.amount === parent);

/** A lane with a bend: down column 4, then right along row 5. The corner is at lane distance 6. */
const BEND: [number, number][] = [[4, -1], [4, 5], [9, 5]];

/** Steps until `c` dies; returns where it died (its lane distance after the step's movement) and the tick's events. */
function untilDead(f: FightTest, c: EnemyView, maxSeconds = 30): { d: number; x: number; y: number; evs: FightEvent[] } {
  for (let k = 0; k < maxSeconds * 60; k++) {
    f.step();
    const evs = f.drainEvents().map((e) => ({ ...e }));
    if (evs.some((e) => e.type === 'kill' && e.enemy === c.id)) return { d: c.d, x: c.x, y: c.y, evs };
  }
  throw new Error('the Carrier never died');
}

describe('Carrier: data', () => {
  test('the written numbers, names and texts', () => {
    expect(CARRIER.family).toBe('spawner');
    expect(CARRIER.stub).toBeUndefined();
    expect(CARRIER.hp).toBe(3);
    expect(CARRIER.speed).toBe(0.7);
    expect(CARRIER.armour).toBe(ARMOUR.low);
    expect(CARRIER.shield).toBe(0);
    expect(CARRIER.repair).toBe(0);
    expect(ON_DEATH).toMatchObject({ of: 'drone', count: 10, hp: 0.1 });
    expect(CARRIER_DRONES).toBe(10);
    expect(DRONE.family).toBe('offspring');
    expect(DRONE.stub).toBeUndefined();
    expect(DRONE.hp).toBe(0.1);
    expect(DRONE.speed).toBe(0.8);
    expect(DRONE.abilities.length).toBe(0);
    expect(DRONE.threat).toBe(0);
    expect(DRONE.gold).toBe(0);
    for (const d of [CARRIER, DRONE]) {
      for (const s of [d.name, d.plural, d.line, d.rule]) { expect(s.length).toBeGreaterThan(0); expect(s).not.toMatch(/—/); }
    }
    expect([CARRIER.name, CARRIER.plural, DRONE.name, DRONE.plural]).toEqual(['Carrier', 'Carriers', 'Drone', 'Drones']);
    // the settled text of plan-overrides.json is the rule
    const over = JSON.parse(readFileSync(join(import.meta.dir, '../concept/docs/next/data/plan-overrides.json'), 'utf8'));
    expect(CARRIER.rule).toBe(over.archetypes.carrier.special);
  });
  test('WAVES counts the same Carrier: health, speed, 10 Drones of the same health and speed', () => {
    const a = ARCHETYPES.carrier;
    expect(a.hp).toBe(CARRIER.hp);
    expect(a.speed).toBe(CARRIER.speed);
    expect(a.threat).toBe(CARRIER.threat);
    expect(a.offspring).toMatchObject({ id: 'drone', max: ON_DEATH.count, when: 'death' });
    expect(WAVE_OFFSPRING.drone.hp).toBe(DRONE.hp);
    expect(WAVE_OFFSPRING.drone.speed).toBe(DRONE.speed);
  });
  test('in a fight: three Grunts of health, 70% of their speed, every hit loses 1 reference hit', () => {
    const { f } = enemyBench();
    const g = gruntHp(f);
    const c = f.spawn('carrier', { d: 3 });
    close(c.maxHp, 3 * g);
    close(c.speed, 0.7 * GRUNT_SPEED * speedScale(1));
    expect(c.armourHits).toBe(1);
    expect(c.offspringLeft).toBe(10);
    const unit = c.armor;                                   // 1 reference hit of the wave, in damage
    expect(unit).toBeGreaterThan(0);
    close(strike(f, c, 10 * unit).dealt, 9 * unit);         // a hit loses the armour
    close(strike(f, c, unit).dealt, unit / 4);              // ... and keeps at least a quarter
  });
});

describe('Carrier: the ten spawning rules (specification section 8)', () => {
  test('1 and 2: Drones are never fast: their own speed is 80% of a Grunt\'s, and no modifier makes them faster', () => {
    const { f } = enemyBench();
    const c = f.spawn('carrier', { d: 5 });
    run(f, 0.5);
    strike(f, c, 1e12);
    run(f, TICK);
    const kids = alive(f, 'drone');
    expect(kids.length).toBe(10);
    const grunt = GRUNT_SPEED * speedScale(1);
    for (const k of kids) close(k.speed, 0.8 * grunt);
    for (let i = 0; i < 180; i++) { run(f, TICK); for (const k of alive(f, 'drone')) expect(raw(k).vNow).toBeLessThanOrEqual(grunt + 1e-9); }
    // an offspring never carries a modifier; Accelerated and Volatile never go on a Carrier
    expect(compose(DRONE, 'champion', modMask(['accelerated', 'reinforced', 'volatile'])).mods).toBe(0);
    expect(compose(DRONE, 'champion', modMask(['accelerated'])).speed).toBe(DRONE.speed);
    expect(CARRIER.noModifiers).toEqual(expect.arrayContaining(['volatile', 'accelerated']));
    const cm = compose(CARRIER, 'enhanced', modMask(['accelerated']));
    expect(cm.speed).toBe(CARRIER.speed);
    expect(compose(CARRIER, 'enhanced', modMask(['volatile'])).abilities.filter((a) => a.id === 'onDeath').length).toBe(1);
  });

  test('3: a Drone starts at the Carrier\'s speed and eases to its own over 1 s, never a jump', () => {
    const { f } = enemyBench();
    const c = f.spawn('carrier', { d: 2 });
    run(f, 1);
    const parentV = raw(c).vNow;
    close(parentV, c.speed);
    strike(f, c, 1e12);
    run(f, TICK);
    const k = alive(f, 'drone')[0];
    const own = k.speed!;
    expect(own).toBeGreaterThan(parentV);                    // the Drone is a little faster than its Carrier ...
    close(raw(k).vNow, parentV, 0.02);                       // ... but starts at the Carrier's speed
    let last = raw(k).vNow;
    const most = ((own - parentV) / OFFSPRING.ease) * TICK * 1.0001;
    for (let i = 0; i < 90; i++) {
      run(f, TICK);
      const v = raw(k).vNow;
      expect(v - last).toBeLessThanOrEqual(most);           // a steady ease, never a jump
      last = v;
      if (i === 25) { expect(v).toBeGreaterThan(parentV); expect(v).toBeLessThan(own); }
    }
    close(raw(k).vNow, own);                                 // after 1 s: its own speed
  });

  test('4: Drones appear at or behind the place the Carrier died, killed by a real tower on a straight lane', () => {
    const { f } = enemyBench({ mechanics: ALL_MECHANICS });
    const c = f.spawn('carrier', { d: 3, hp: 1 });
    tower(f, 'gunner', { level: 10 });
    const at = untilDead(f, c);
    const kids = alive(f, 'drone');
    expect(kids.length).toBe(10);
    for (const k of kids) { expect(k.d).toBeLessThanOrEqual(at.d + 1e-9); expect(k.d).toBeGreaterThanOrEqual(at.d - 1 - 1e-9); }
    // a file 0.1 tile apart behind the wreck
    const ds = kids.map((k) => k.d).sort((a, b) => b - a);
    close(ds[0], at.d);
    for (let i = 1; i < ds.length; i++) close(ds[i - 1] - ds[i], ON_DEATH.spacing as number);
  });

  test('4: ... at a bend of the lane (killed before, at and after the corner, and by a real Cannon walking round it)', () => {
    for (const d of [5.85, 6, 6.05, 6.3, 6.95]) {
      const f = createTestFight({ seed: 3, waypoints: BEND, mechanics: [] });
      const c = enemy(f, 'carrier', d, { hp: 10 });
      const cx = c.x, cy = c.y;
      strike(f, c, 1e12);
      run(f, TICK);
      const kids = alive(f, 'drone');
      expect(kids.length).toBe(10);
      for (const k of kids) {
        expect(k.d).toBeLessThanOrEqual(d + 1e-9);
        // on the lane behind it: never farther from the wreck than the lane between them (no cut across the bend)
        expect(Math.hypot(k.x - cx, k.y - cy)).toBeLessThanOrEqual(d - k.d + 1e-6);
      }
    }
    const f = createTestFight({ seed: 3, waypoints: BEND, mechanics: ALL_MECHANICS });
    f.addGold(1e12);
    const c = f.spawn('carrier', { d: 4.5, hp: 1, armourHits: 0 });
    let n = 0;
    // walk it into the bend first, then let the Cannon fire
    while (c.d < 5.6 && n++ < 600) { f.step(); f.drainEvents(); }
    tower(f, 'cannon', { tile: [6, 3], level: 1 });
    const at = untilDead(f, c);
    expect(at.d).toBeGreaterThan(5.6);
    expect(at.d).toBeLessThan(7);
    const kids = alive(f, 'drone');
    expect(kids.length).toBe(10);
    for (const k of kids) expect(k.d).toBeLessThanOrEqual(at.d + 1e-9);
  });

  test('4: ... at the very start of the lane (nothing is placed ahead of the Carrier)', () => {
    for (const d of [0.4, 0.15, 0.05]) {
      const { f } = enemyBench();
      const c = enemy(f, 'carrier', d, { hp: 10 });
      strike(f, c, 1e12);
      run(f, TICK);
      const kids = alive(f, 'drone');
      expect(kids.length).toBe(10);
      for (const k of kids) { expect(k.d).toBeLessThanOrEqual(d + 1e-9); expect(k.d).toBeGreaterThan(0); }
    }
  });

  test('5: no invulnerability: a Drone takes a whole hit in the tick it appears', () => {
    const { f } = enemyBench();
    const c = enemy(f, 'carrier', 7, { hp: 10 });
    strike(f, c, 1e12);
    run(f, TICK);
    for (const k of alive(f, 'drone')) {
      expect(raw(k).immuneUntil).toBeLessThanOrEqual(f.time);
      expect(k.armourHits).toBe(0);
      expect(k.maxShield).toBe(0);
      close(strike(f, k, k.maxHp / 2).dealt, k.maxHp / 2);
    }
  });

  test('6: nothing spawns from a Drone: not by data, not by an ability given later, not when real towers kill them', () => {
    expect(() => defineEnemy({ ...DRONE, abilities: [{ id: 'onDeath', of: 'drone', count: 3, hp: 0.1 }] })).toThrow();
    const { f, rt } = enemyBench({ mechanics: ALL_MECHANICS });
    const c = enemy(f, 'carrier', 7, { hp: 10 });
    strike(f, c, 1e12);
    run(f, TICK);
    const kids = alive(f, 'drone');
    expect(kids.length).toBe(10);
    for (const k of kids) expect(k.offspringLeft).toBe(-1);
    const refused = rt.counts.refused;
    f.giveAbilities!(kids[0], [{ id: 'onDeath', of: 'drone', count: 10, hp: 0.1 }, { id: 'lay', of: 'hatchling', every: 0.5, count: 2, max: 12 }]);
    expect(rt.counts.refused).toBe(refused + 2);
    // real towers kill every Drone: not one more enemy appears
    tower(f, 'arc', { level: 10 });
    tower(f, 'cannon', { tile: [3, 6], level: 10 });
    const evs = run(f, 15);
    expect(alive(f, 'drone').length).toBe(0);
    expect(ofType(evs, 'offspring').length).toBe(0);
    expect(rt.waiting).toBe(0);
  });

  test('7: the number of Drones is data (the count of its onDeath)', () => {
    const { f } = enemyBench();
    const c = enemy(f, 'carrier', 7, { hp: 10, abilities: [{ ...ON_DEATH, count: 6 }] });
    expect(c.offspringLeft).toBe(6);
    strike(f, c, 1e12);
    run(f, TICK);
    expect(alive(f, 'drone').length).toBe(6);
  });

  test('8: the Drones are in the Carrier\'s threat (WAVES\' budget and its wave groups)', () => {
    const young = offspringThreat('carrier');
    expect(young).toBeGreaterThan(0);
    close(young, ON_DEATH.count as number * DRONE.hp * Math.pow(DRONE.speed, 0.7));
    expect(unitThreat('carrier', [], 'normal')).toBe(ARCHETYPES.carrier.threat);
    let seen = 0;
    for (let w = 28; w <= 40; w++) {
      for (const g of campaignWave(w).groups) if (g.archetype === 'carrier') { seen++; expect(g.offspring).toBeGreaterThanOrEqual(10); expect(g.threat).toBeGreaterThanOrEqual(young); }
    }
    expect(seen).toBeGreaterThan(0);
  });

  test('9: a Drone can be targeted at once: a tower picks it the tick it appears and hits it', () => {
    const { f } = enemyBench();
    const c = enemy(f, 'carrier', 7, { hp: 10 });
    const t = tower(f, 'gunner', { level: 5 });
    strike(f, c, 1e12);
    run(f, TICK);
    const kids = alive(f, 'drone');
    expect(kids.length).toBe(10);
    for (const k of kids) expect(Number.isFinite(scoreFor('first', k, { x: 5.5, y: 6.5 }))).toBe(true);
    const evs = run(f, 0.25);
    const ids = new Set(kids.map((k) => k.id));
    expect(evs.some((e) => e.type === 'hit' && ids.has(e.enemy))).toBe(true);
    void t;
  });

  test('10: every Drone comes with an offspring event at the Carrier\'s place; the Carrier shows its load', () => {
    const { f } = enemyBench();
    const c = enemy(f, 'carrier', 7, { hp: 10 });
    run(f, TICK);
    expect(c.offspringLeft).toBe(10);
    const id = c.id, x = c.x, y = c.y;
    strike(f, c, 1e12);
    const evs = run(f, TICK);
    const off = offspringOf(evs, id);
    expect(off.length).toBe(10);
    for (const e of off) { expect(e.name).toBe('drone'); close(e.x1, x); close(e.y1, y); }
    for (const k of alive(f, 'drone')) { expect(k.child).toBe(true); expect(k.arch).toBe('drone'); expect(k.family).toBe('offspring'); }
  });
});

describe('Carrier: deaths in a crowd, the alive limit, rewards', () => {
  test('a Cannon\'s blast kills a Carrier in a crowd: none of its Drones is hurt by that blast', () => {
    const { f } = enemyBench({ mechanics: ALL_MECHANICS });
    for (const d of [6.4, 6.7, 7.3, 7.6]) enemy(f, 'grunt', d, { hp: 1e12 });
    const c = enemy(f, 'carrier', 7, { hp: 1 });
    const t = tower(f, 'cannon', { level: 10 });
    const at = untilDead(f, c);
    const kill = at.evs.find((e) => e.type === 'kill' && e.enemy === c.id)!;
    expect(kill.tower).toBe(t.id);
    // the shell burst among several enemies (a blast, not a single hit)
    const struck = new Set(at.evs.filter((e) => e.type === 'hit' || e.type === 'crit').map((e) => e.enemy));
    expect(struck.size).toBeGreaterThan(1);
    const kids = alive(f, 'drone');
    expect(kids.length).toBe(10);
    const ids = new Set(kids.map((k) => k.id));
    expect(at.evs.some((e) => (e.type === 'hit' || e.type === 'crit') && ids.has(e.enemy))).toBe(false);
    for (const k of kids) expect(k.hp).toBe(k.maxHp);
  });

  test('with the alive limit nearly reached, Drones wait up to 2 s for a place, then appear or are dropped; never a crash', () => {
    const { f, rt } = enemyBench();
    const fill: EnemyView[] = [];
    for (let k = 0; k < 446; k++) fill.push(enemy(f, 'grunt', 1 + (k % 9) * 0.1, { hp: 1e9 }));
    const c = enemy(f, 'carrier', 8, { hp: 10 });
    strike(f, c, 1e12);
    run(f, TICK);
    const first = alive(f, 'drone').length;
    expect(first).toBeLessThan(10);
    expect(first + rt.waiting).toBe(10);
    // three places free up within the wait: three more Drones appear
    for (let k = 0; k < 3; k++) strike(f, fill[k], 1e12);
    run(f, 0.5);
    expect(alive(f, 'drone').length).toBeGreaterThanOrEqual(first + 3);
    expect(f.enemies.filter((e) => e.alive).length).toBeLessThanOrEqual(450);
    run(f, OFFSPRING.wait + 0.1);
    expect(rt.waiting).toBe(0);
    const dropped = f.stats.droppedBy?.offspring ?? 0;
    expect(alive(f, 'drone').length + dropped).toBe(10);
    expect(f.enemies.filter((e) => e.alive).length).toBeLessThanOrEqual(450);
  });

  test('rewards cannot be farmed: the Carrier pays its gold once, Drones none; its experience and theirs add up to its worth', () => {
    const { f } = enemyBench();
    const c = enemy(f, 'carrier', 7, { hp: 10 });
    const worth = raw(c).xpWorth / (1 - OFFSPRING.xpShare);
    const gold = raw(c).gold;
    expect(gold).toBeGreaterThan(0);
    close(raw(c).xpWorth, worth * (2 / 3));
    const g0 = f.stats.goldEarned;
    strike(f, c, 1e12);
    run(f, TICK);
    const kids = alive(f, 'drone');
    let xp = raw(c).xpWorth;
    for (const k of kids) { expect(raw(k).gold).toBe(0); xp += raw(k).xpWorth; }
    close(kids.reduce((s, k) => s + raw(k).xpWorth, 0), worth / 3);
    close(xp, worth);
    for (const k of kids) strike(f, k, 1e12);
    run(f, 0.1);
    close(f.stats.goldEarned - g0, gold);
  });
});
