// The enemy framework (ENEMIES_BUILD.md): the damage pipeline, shields, repair, protection, cloak, targeting,
// spawning, status resistance, bosses, the campaign, saves. Tests prove that rules work, not how strong anything is.
import { describe, expect, test } from 'bun:test';
import { ARCHETYPE_IDS, BOSS_IDS, ENEMY_IDS, OFFSPRING_IDS } from '../src/rpg/contract';
import { BOSSES, ENEMIES } from '../src/rpg/data/enemies';
import { createFight, createTestFight, loadFight } from '../src/rpg/sim/fight';
import { ST_HIDDEN, ST_PROTECTED, type FightSave } from '../src/rpg/sim/contract';
import { ARMOR_FLOOR, OFFSPRING, REPAIR_CAP, SHIELD, TOUGH, speedScale } from '../src/rpg/sim/rules';
import { alive, enemy, enemyBench, ofType, run, strike, tower } from '../src/rpg/sim/enemies/core/testkit';
import { scoreFor } from '../src/rpg/sim/enemies/core/targeting';
import { clearComposeCache, compose } from '../src/rpg/sim/enemies/core/compose';
import { stubEnemy } from '../src/rpg/data/enemies/kit';
import { campaignWave } from '../src/rpg/sim/waves/index';
import { defineAbility } from '../src/rpg/sim/enemies/core/abilities';
import { defineMechanic } from '../src/rpg/sim/registry';
import { elementBench } from '../src/rpg/sim/elements/core/testkit';
import { ST_WARN, type EnemyView } from '../src/rpg/sim/contract';

const close = (a: number, b: number, rel = 1e-6) => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(b)));

describe('data', () => {
  test('every id of the contract has its data, ids match, offspring never spawn', () => {
    for (const id of ENEMY_IDS) expect(ENEMIES[id].id).toBe(id);
    expect(ARCHETYPE_IDS.length).toBe(13);
    expect(OFFSPRING_IDS.length).toBe(4);
    expect(BOSS_IDS.length).toBe(6);
    for (const id of OFFSPRING_IDS) {
      expect(ENEMIES[id].family).toBe('offspring');
      expect(ENEMIES[id].abilities.some((a) => a.id === 'onDeath' || a.id === 'lay')).toBe(false);
      expect(ENEMIES[id].speed).toBeLessThanOrEqual(1);
    }
    for (const id of BOSS_IDS) expect(BOSSES[id].phases[0].at).toBe(1);
  });
  test('a stub walks as a Grunt with its own name', () => {
    const d = stubEnemy('juggernaut', 'heavy', 'Test', 'Tests', 'brute');
    const c = compose(d, 'normal', 0);
    expect(d.stub).toBe(true);
    expect(c.abilities.length).toBe(0);
    expect(c.speed).toBe(1);
    expect(d.name).toBe('Test');
  });
});

describe('the damage pipeline', () => {
  test('armour on health: a hit loses the armour, keeps at least a quarter; penetration lowers it', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'bulwark', 7, { hp: 1e9 });
    expect(e.armourHits).toBe(8);
    const A = e.armor;
    close(strike(f, e, A * 3).dealt, A * 2);
    close(strike(f, e, A).dealt, A * ARMOR_FLOOR);
    close(strike(f, e, A * 3, { armorIgnore: 0.5 }).dealt, A * 2.5);
  });
  test('the shield takes the hit first, with the multiplier kept between 0.5 and 3, and armour never protects it', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'bulwark', 7, { hp: 1e9, shield: 1000 });
    close(strike(f, e, 100).dealt, 100);           // all on the shield: no armour
    close(strike(f, e, 100, { shieldMult: 2 }).dealt, 200);
    close(strike(f, e, 100, { shieldMult: 10 }).dealt, 300);   // capped at x3
    close(strike(f, e, 100, { shieldMult: 0.1 }).dealt, 50);   // at least x0.5
  });
  test('lasting damage ignores armour and does not reset the shield clock', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'bulwark', 7, { hp: 1e9 });
    close(strike(f, e, 10, { cause: 'dot' }).dealt, 10);
    const s = enemy(f, 'sentinel', 8, { hp: 1e9, shield: 1000 });
    strike(f, s, 500);
    run(f, SHIELD.delay - 0.2);
    strike(f, s, 10, { cause: 'dot' });   // a burn tick: the shield still comes back on time
    run(f, 0.5);
    expect(s.shield).toBeGreaterThan(490);
  });
  test('a shield comes back 1 s after the last hit at 50% a second', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'sentinel', 7, { hp: 1e9, shield: 1000 });
    strike(f, e, 1000);
    expect(e.shield).toBe(0);
    run(f, 0.9);
    expect(e.shield).toBe(0);
    run(f, 1.1);
    close(e.shield, 1000 * SHIELD.regen * 1, 0.05);
    const evs = run(f, 2);
    expect(e.shield).toBe(1000);
    void evs;
  });
  test('the beam meets armour once per quarter second: the same per second at any tick rate', () => {
    const { f } = enemyBench();
    const per = (ticks: number): number => {
      const e = enemy(f, 'bulwark', 7, { hp: 1e9 });
      let sum = 0;
      for (let k = 0; k < ticks; k++) sum += strike(f, e, (e.armor * 6) / ticks, { beamTicks: ticks }).dealt;
      return sum;
    };
    close(per(10), per(40), 1e-9);
    const e = enemy(f, 'bulwark', 7, { hp: 1e9 });
    close(per(10), e.armor * 6 - e.armor * 4, 1e-9);   // 6 armour of damage a second: four packets lose 4
  });
  test('protection: the strongest counts, at most 50%, never on the giver', () => {
    const { f } = enemyBench();
    const g1 = enemy(f, 'grunt', 7, { hp: 1e9, abilities: [{ id: 'protect', radius: 2, share: 0.3 }] });
    enemy(f, 'grunt', 7.2, { hp: 1e9, abilities: [{ id: 'protect', radius: 2, share: 0.2 }] });
    const e = enemy(f, 'grunt', 7.4, { hp: 1e9 });
    run(f, 0.1);
    expect(e.status & ST_PROTECTED).toBeTruthy();
    close(strike(f, e, 100).dealt, 70);                // 0.3 and 0.2: the strongest, not the sum
    close(strike(f, g1, 100).dealt, 80);               // the giver gets only the other's 20%
    enemy(f, 'grunt', 7.6, { hp: 1e9, abilities: [{ id: 'protect', radius: 2, share: 0.9 }] });
    run(f, 0.3);
    close(strike(f, e, 100).dealt, 50);                // capped at 50%
  });
});

describe('repair', () => {
  test('all repair an enemy receives is capped at 10% of its health a second; never above full; healers never heal themselves or a boss', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'grunt', 7, { hp: 1000 });
    for (let k = 0; k < 3; k++) enemy(f, 'medic', 7.2 + k * 0.1, { hp: 1e9 });
    strike(f, e, 900);
    run(f, 0.05);
    const h0 = e.hp;
    run(f, 2);
    expect(e.hp - h0).toBeLessThanOrEqual(REPAIR_CAP * 1000 * 2 + 1e-6);   // strict: any second at most 10%
    expect(e.hp - h0).toBeGreaterThan(REPAIR_CAP * 1000 * 1.5);
    run(f, 20);
    expect(e.hp).toBe(1000);
    const m = enemy(f, 'medic', 8, { hp: 1000 });
    strike(f, m, 500);
    const b = enemy(f, 'harvester', 7.5, { hp: 1000 });
    strike(f, b, 500);
    const hm = m.hp, hb = b.hp;
    run(f, 3);
    expect(b.hp).toBe(hb);                              // never a boss
    expect(m.hp).toBeGreaterThan(hm);                   // the other Medics heal it ...
    const lone = enemyBench().f;
    const solo = enemy(lone, 'medic', 7, { hp: 1000 });
    strike(lone, solo, 500);
    run(lone, 3);
    expect(solo.hp).toBe(500);                          // ... but never itself
  });
});

describe('cloak', () => {
  test('nothing aims at a hidden enemy; the rhythm is the wave\'s; hits still land', () => {
    const { f } = enemyBench();
    const t = tower(f, 'gunner');
    const e = enemy(f, 'grunt', 7, { hp: 1e12, abilities: [{ id: 'cloak', visible: 1, hidden: 2, warn: 0.3 }] });
    run(f, 0.5);
    expect(f.tower(t.id)!.target).toBe(e.id);
    const evs = run(f, 1);
    expect(ofType(evs, 'cloakIn').length).toBe(1);
    expect(e.status & ST_HIDDEN).toBeTruthy();
    expect(f.tower(t.id)!.target).toBe(-1);
    expect(scoreFor('first', e, t)).toBe(e.d);
    expect(strike(f, e, 10).dealt).toBe(10);            // geometry still hits it
    const back = run(f, 2);
    expect(ofType(back, 'cloakOut').length).toBe(1);
    run(f, 0.1);
    expect(f.tower(t.id)!.target).toBe(e.id);
  });
});

describe('targeting', () => {
  test('the nine modes; the specialised ones fall back to First; Near loads as First', () => {
    const { f } = enemyBench();
    const t = tower(f, 'gunner');
    const a = enemy(f, 'grunt', 6.6, { hp: 1e9 });
    const b = enemy(f, 'grunt', 7.4, { hp: 3e9 });
    const s = enemy(f, 'sentinel', 7, { hp: 2e9, shield: 5e8 });
    const pick = (m: Parameters<typeof f.setTargeting>[1]) => { expect(f.setTargeting(t.id, m).ok).toBe(true); run(f, 0.3); return f.tower(t.id)!.target; };
    expect(pick('first')).toBe(b.id);
    expect(pick('last')).toBe(a.id);
    expect(pick('strong')).toBe(b.id);
    expect(pick('weak')).toBe(a.id);
    expect(pick('shielded')).toBe(s.id);
    expect(pick('armoured')).toBe(b.id);               // nobody armoured: First
    expect(pick('support')).toBe(b.id);                // nobody supports: First
    expect(f.setTargeting(t.id, 'near').ok).toBe(true);
    expect(f.tower(t.id)!.targeting).toBe('first');
    expect(f.modes(t.id)).not.toContain('thickest');
  });
  test('each weapon starts on its default in a real fight', () => {
    const f = createFight({ seed: 1 });
    const tiles: [number, number][] = [];
    for (let c = 0; c < f.cols; c++) for (let r = 0; r < f.rows; r++) if (f.buildable(c, r)) tiles.push([c, r]);
    const g = createTestFight({ seed: 1, defaultTargeting: true });
    g.addGold(1e9);
    expect(g.place('cannon', tiles[0][0], tiles[0][1]).ok && g.towers[0].targeting).toBe('thickest');
    expect(g.place('railgun', tiles[1][0], tiles[1][1]).ok && g.towers[1].targeting).toBe('strong');
    expect(g.place('gunner', tiles[2][0], tiles[2][1]).ok && g.towers[2].targeting).toBe('first');
  });
});

describe('spawning', () => {
  test('a Splitter breaks into 3 Splitlings at or behind it, offspring never spawn, they ease in', () => {
    const { f } = enemyBench();
    const s = enemy(f, 'splitter', 7, { hp: 100, speed: 0.6 });
    run(f, 0.5);
    const d0 = s.d;
    expect(strike(f, s, 1e6).killed).toBe(true);
    expect(alive(f, 'splitling').length).toBe(0);       // not inside the hit: after the tick's actions
    const evs = run(f, 1 / 60);
    const kids = alive(f, 'splitling');
    expect(kids.length).toBe(3);
    expect(ofType(evs, 'offspring').length).toBe(3);
    for (const k of kids) {
      expect(k.d).toBeLessThanOrEqual(d0 + 1e-9);
      expect(k.child).toBe(true);
      close(k.maxHp, 0.3 * campaignWave(1).gruntHp);
    }
    // an offspring that dies releases nothing, even if given a spawning ability
    f.giveAbilities!(kids[0], [{ id: 'onDeath', of: 'splitling', count: 3, hp: 0.3 }]);
    expect(kids[0].offspringLeft ?? -1).toBeLessThanOrEqual(0);
    strike(f, kids[0], 1e9);
    run(f, 0.1);
    expect(alive(f, 'splitling').length).toBe(2);
  });
  test('the blast that kills a parent does not hit its offspring (released after the tick\'s actions)', () => {
    const { f } = enemyBench();
    const t = tower(f, 'cannon', { level: 10 });
    const s = enemy(f, 'splitter', 7, { hp: 1 });
    let killedAt = -1;
    for (let k = 0; k < 600 && killedAt < 0; k++) {
      f.step();
      for (const e of f.drainEvents()) if (e.type === 'kill' && e.enemy === s.id) killedAt = f.tick;
    }
    expect(killedAt).toBeGreaterThan(0);
    const kids = new Set(alive(f, 'splitling').map((e) => e.id));
    expect(kids.size).toBe(3);
    void t;
  });
  test('offspring wait for a place in the alive limit at most 2 s', () => {
    const { f, rt } = enemyBench();
    for (let k = 0; k < 449; k++) enemy(f, 'grunt', 1 + (k % 9) * 0.1, { hp: 1e9 });
    const s = enemy(f, 'splitter', 8, { hp: 10 });
    strike(f, s, 1e9);
    run(f, 0.5);
    expect(rt.waiting).toBe(2);                        // the parent's own place went to one of them
    run(f, OFFSPRING.wait);
    expect(rt.waiting).toBe(0);
    expect(f.stats.droppedBy?.offspring).toBe(2);
  });
});

describe('status resistance and speed', () => {
  test('status durations and slows never below half', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'grunt', 7, { hp: 1e9 }) as unknown as { statusTime: number; slowPower: number };
    expect(e.statusTime).toBe(1);
    const c = compose(ENEMIES.grunt, 'normal', 0);
    expect(c.statusTime).toBeGreaterThanOrEqual(0.5);
  });
  test('speed grows to x1.2 by wave 100', () => {
    close(speedScale(1), 1);
    close(speedScale(100), 1.2);
    close(speedScale(150), 1.2);   // the wave generator's curve (rules.speedScale reads it)
  });
});

describe('bosses', () => {
  test('phases by health: in order, never healed back above a passed line, a stagger without invulnerability, the bar', () => {
    const L = BOSSES.leviathan as unknown as { phases: unknown; stagger: number; stub?: boolean; abilities: unknown; cycle?: unknown; staggerSpeed?: number; shield: number };
    const keep = { phases: L.phases, stagger: L.stagger, abilities: L.abilities, cycle: L.cycle, staggerSpeed: L.staggerSpeed, shield: L.shield };
    L.abilities = []; L.cycle = undefined; L.staggerSpeed = undefined; L.shield = 0; clearComposeCache();
    L.phases = [{ at: 1, name: 'A', line: '', armour: 8 }, { at: 0.66, name: 'B', line: '', armour: 0, repair: 0.05 }, { at: 0.33, name: 'C', line: '', shield: 0.5 }];
    L.stagger = 1;
    try {
      const { f } = enemyBench();
      const b = enemy(f, 'leviathan', 7, { hp: 1000 });
      run(f, 0.05);
      expect(f.bossBar?.thresholds).toEqual([1, 0.66, 0.33]);
      expect(b.armourHits).toBe(8);
      strike(f, b, 400, { armorIgnore: 1 });        // 1000 -> 600: phase B
      expect(b.phase).toBe(1);
      expect(b.armourHits).toBe(0);
      expect(strike(f, b, 10).dealt).toBe(10);                    // staggered, still takes damage
      run(f, 30);
      expect(b.hp).toBeLessThanOrEqual(660 + 1e-6);               // repairs, but never above the line it passed
      strike(f, b, 500, { armorIgnore: 1 });                       // two lines at once: one event each
      expect(b.phase).toBe(2);
      expect(b.maxShield).toBe(500);
    } finally { Object.assign(L, keep); clearComposeCache(); }
  });
});

describe('the campaign and saves', () => {
  test('wave 100 cleared wins; the fight waits; endless goes on', () => {
    const base = createTestFight({ seed: 3 });
    const sv = (base as unknown as { save(): FightSave }).save();
    const f = loadFight({ ...sv, wave: 99, started: true }, { mechanics: [] }) as ReturnType<typeof createTestFight>;
    const evs: string[] = [];
    for (let k = 0; k < 60 * 600 && !f.campaign!.won; k++) {
      f.step();
      for (const e of f.enemies) if (e.alive) f.strike?.(e, 1e15);
      for (const e of f.drainEvents()) evs.push(e.type);
    }
    expect(f.campaign!.won).toBe(true);
    expect(evs).toContain('campaignWon');
    expect(f.wave).toBe(100);
    expect(f.callWave().ok).toBe(false);
    for (let k = 0; k < 600; k++) f.step();
    expect(f.wave).toBe(100);
    expect(f.continueEndless!().ok).toBe(true);
    for (let k = 0; k < 60 * 10 && f.wave === 100; k++) f.step();
    expect(f.wave).toBe(101);
    expect(f.save!().won).toBe(true);
  });
  test('an old save loads: Near becomes First, an unknown step is dropped and the rest kept', () => {
    const f = createTestFight({ seed: 2 });
    f.addGold(1e9);
    let tile: [number, number] = [0, 0];
    for (let c = 0; c < f.cols; c++) for (let r = 0; r < f.rows; r++) if (f.buildable(c, r)) tile = [c, r];
    const p = f.place('gunner', tile[0], tile[1]);
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    f.setLevel(p.tower.id, 10);
    const offer = Object.keys(f.tower(p.tower.id)!.build.ranks);
    const sv = f.save!();
    const ts = sv.towers[0];
    const lane = 'p:gunner/speed';
    const want = f.buy(p.tower.id, lane).ok;
    const sv2 = f.save!();
    const t2 = { ...sv2.towers[0], targeting: 'near' as const, ranks: { ...sv2.towers[0].ranks, 'p:gunner/gone-away': 1 } };
    const g = loadFight({ ...sv2, towers: [t2] });
    const lt = g.towers[0];
    expect(lt.targeting).toBe('first');
    if (want) expect(lt.build.ranks[lane]).toBe(1);
    expect(lt.build.ranks['p:gunner/gone-away']).toBeUndefined();
    void offer; void ts;
  });
});

describe('bosses, batch 1: still stagger, cycles by time, the module\'s damage-taken multiplier', () => {
  const patch = (id: 'leviathan' | 'aegis', o: Record<string, unknown>) => {
    const B = BOSSES[id] as unknown as Record<string, unknown>;
    const keep: Record<string, unknown> = {};
    for (const k of Object.keys(o)) { keep[k] = B[k]; B[k] = o[k]; }
    clearComposeCache();
    return () => { for (const k of Object.keys(o)) B[k] = keep[k]; clearComposeCache(); };
  };
  test('staggerSpeed 0: the boss stands still between phases, and takes damage', () => {
    const undo = patch('leviathan', { phases: [{ at: 1, name: 'A', line: '' }, { at: 0.5, name: 'B', line: '' }], stagger: 1, staggerSpeed: 0 });
    try {
      const { f } = enemyBench();
      const b = enemy(f, 'leviathan', 3, { hp: 1000, speed: 0.5 });
      run(f, 0.2);
      strike(f, b, 600, { armorIgnore: 1 });
      const d0 = b.d;
      run(f, 0.5);
      expect(b.d).toBe(d0);
      expect(strike(f, b, 10, { armorIgnore: 1 }).dealt).toBe(10);
      run(f, 1);
      expect(b.d).toBeGreaterThan(d0);
    } finally { undo(); }
  });
  test('a cycle by time: steps repeat, each with its own shield rule and extra damage taken; changeIn and the bar follow', () => {
    const undo = patch('aegis', {
      phases: [{ at: 1, name: 'Aegis', line: '' }], stagger: 0,
      cycle: { warn: 0.5, steps: [
        { name: 'Shielded', line: 'S', seconds: 2, shield: 0.6, shieldDelay: 2, shieldRegen: 0.15 },
        { name: 'Exposed', line: 'E', seconds: 1, shield: 0, takes: 0.25 },
      ] },
    });
    try {
      const { f } = enemyBench();
      const b = enemy(f, 'aegis', 7, { hp: 1000 });
      run(f, 0.1);
      expect(b.cycle).toBe(0);
      expect(b.maxShield).toBe(600);
      expect(f.bossBar?.phaseName).toBe('Shielded');
      close(b.changeIn ?? 0, 1.9, 0.02);
      strike(f, b, 300, { armorIgnore: 1 });                // the shield
      run(f, 1.5);
      expect(b.shield).toBe(300);                            // its own 2 s delay, not the ordinary 1 s
      expect(b.status & ST_WARN).toBeTruthy();
      const evs = run(f, 0.5);
      expect(ofType(evs, 'phase').map((e) => e.name)).toEqual(['Exposed']);
      close(b.changeIn ?? 0, 1 - (f.time - evs.find((e) => e.type === 'phase')!.time), 0.05);
      expect(b.cycle).toBe(1);
      expect(b.maxShield).toBe(0);
      close(strike(f, b, 100, { armorIgnore: 1 }).dealt, 125);  // +25% while exposed
      run(f, 1.1);
      expect(b.cycle).toBe(0);
      expect(b.shield).toBe(600);
      expect(f.bossBar?.cycle).toBe(0);
    } finally { undo(); }
  });
  test('ctx.takes: a boss module sets its damage-taken multiplier, kept between 0.5 and 2; never on an ordinary enemy', () => {
    const half = defineAbility({ id: 'test.half', every: () => 0.1, first: () => 0, pulse(x, e, p) { x.takes(e, (p.mult as number) ?? 1); } });
    const { f } = enemyBench({ abilities: [half] });
    const b = enemy(f, 'harvester', 7, { hp: 1e9, abilities: [{ id: 'test.half', mult: 0.1 }] });
    const g = enemy(f, 'grunt', 6, { hp: 1e9, abilities: [{ id: 'test.half', mult: 0.1 }] });
    run(f, 0.2);
    close(strike(f, b, 100, { armorIgnore: 1 }).dealt, 50);
    close(strike(f, g, 100).dealt, 100);
    f.giveAbilities!(b, [{ id: 'test.half', mult: 5 }]);
    run(f, 0.2);
    close(strike(f, b, 100, { armorIgnore: 1 }).dealt, 200);
  });
  test('the Hive\'s most Hatchlings: its lay data is the one source (WAVES\' maxOffspring must agree)', () => {
    const isLay = (a: { id: string }) => a.id === 'lay' || a.id === 'hive.lay';
    const lay = BOSSES.hive.abilities.find(isLay) ?? BOSSES.hive.phases.flatMap((p) => p.abilities ?? []).find(isLay);
    const w = campaignWave(60).boss;
    expect(lay).toBeDefined();
    expect(w?.id).toBe('hive');
    expect(lay!.max).toBe(w!.maxOffspring);
  });
});

describe('batch 2: tough, a test spawn keeps its speed through phases, changeIn on the tick of a change', () => {
  test('tough: a boss, or at least TOUGH x its wave\'s Grunt health', () => {
    const { f } = enemyBench();
    const g = campaignWave(1).gruntHp;
    expect(enemy(f, 'grunt', 7, { hp: g }).tough).toBe(false);
    expect(enemy(f, 'grunt', 7, { hp: g * TOUGH }).tough).toBe(true);
    expect(enemy(f, 'harvester', 7, { hp: 1 }).tough).toBe(true);
  });
  test('a test spawn standing still stays still through a phase change', () => {
    const { f } = enemyBench();
    const b = enemy(f, 'leviathan', 7, { hp: 1000 });
    run(f, 0.1);
    strike(f, b, 900, { armorIgnore: 1 });
    run(f, 3);
    expect(b.d).toBe(7);
  });
});

describe('batch 3: the repair a second on screen, the regeneration cut, a Phantom at spawn, protection that ends with its giver', () => {
  test('EnemyView.repair is what it really gets a second: its own regeneration, not counted twice', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'grunt', 7, { hp: 1000 });
    (e as unknown as { ownRepair: number }).ownRepair = 0.08;
    strike(f, e, 500);
    run(f, 1);
    close(e.repair ?? 0, 0.08, 1e-9);
  });
  test('a Phantom spawned while its group hides is hidden from its first tick', () => {
    const { f } = enemyBench();
    enemy(f, 'grunt', 6, { hp: 1e9, abilities: [{ id: 'cloak', visible: 1, hidden: 5, warn: 0.2 }] });
    run(f, 1.5);
    const late = enemy(f, 'grunt', 7, { hp: 1e9, abilities: [{ id: 'cloak', visible: 1, hidden: 5, warn: 0.2 }] });
    expect(late.hidden).toBe(1);
    expect(late.cloakIn ?? 0).toBeGreaterThan(0);
  });
  test('protection ends at once when its giver dies or the enemy is out of its reach; protectFrom names the giver', () => {
    const { f } = enemyBench();
    const g = enemy(f, 'grunt', 7, { hp: 1e9, abilities: [{ id: 'protect', radius: 1.5, share: 0.3 }] });
    const e = enemy(f, 'grunt', 7.5, { hp: 1e9 });
    run(f, 0.1);
    expect(e.protectFrom).toBe(g.id);
    strike(f, g, 1e12);
    run(f, 1 / 60);
    expect(e.protectGets).toBe(0);
    close(strike(f, e, 100).dealt, 100);
    const g2 = enemy(f, 'grunt', 7, { hp: 1e9, abilities: [{ id: 'protect', radius: 1.5, share: 0.3 }] });
    const w = enemy(f, 'grunt', 8, { hp: 1e9, speed: 2 });
    run(f, 0.1);
    expect(w.protectFrom).toBe(g2.id);
    run(f, 1.2);
    expect(w.protectGets).toBe(0);
  });
  test('one speed curve: rules.speedScale is the wave generator\'s', () => {
    for (const w of [1, 10, 40, 77, 100, 140]) close(speedScale(w), campaignWave(w).speedScale, 1e-9);
  });
});

describe('batches 4 to 6', () => {
  test('a boss keeps its tier; a test spawn with a tier or modifiers composes its health', () => {
    const { f } = enemyBench();
    const g = campaignWave(1).gruntHp;
    const c = enemy(f, 'grunt', 7, { tier: 'champion' });
    close(c.maxHp, 1.5 * g);
    const b = enemy(f, 'harvester', 6, { hp: 1000, tier: 'elite' });
    expect(b.tier).toBe('elite');
    expect(b.rank).toBe('boss');
  });
  test('offspring of a parent at the very start stand at or behind it', () => {
    const { f } = enemyBench();
    const s = enemy(f, 'splitter', 0.005, { hp: 10 });
    strike(f, s, 1e9);
    run(f, 1 / 60);
    const kids = alive(f, 'splitling');
    expect(kids.length).toBe(3);
    for (const k of kids) expect(k.d).toBeLessThanOrEqual(0.005 + 1e-12);
  });
  test('the hidden bit is set on the tick the cloak starts', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'grunt', 7, { hp: 1e9, abilities: [{ id: 'cloak', visible: 0.5, hidden: 2, warn: 0.1 }] });
    let seen = false;
    for (let k = 0; k < 60 && !seen; k++) {
      f.step();
      for (const ev of f.drainEvents()) if (ev.type === 'cloakIn' && ev.enemy === e.id) { seen = true; expect(e.status & ST_HIDDEN).toBeTruthy(); }
    }
    expect(seen).toBe(true);
  });
  test('protection never covers a boss', () => {
    const { f } = enemyBench();
    enemy(f, 'grunt', 7, { hp: 1e9, abilities: [{ id: 'protect', radius: 2, share: 0.3 }] });
    const b = enemy(f, 'harvester', 7.3, { hp: 1e9 });
    run(f, 0.3);
    close(strike(f, b, 100, { armorIgnore: 1 }).dealt, 100);
  });
  test('a boss\'s ability keeps its state through a phase change', () => {
    const count = defineAbility({ id: 'test.count', every: () => 0.1, first: () => 0, passive: true, pulse(_x, _e, _p, s) { s[0]++; } });
    const L = BOSSES.leviathan as unknown as Record<string, unknown>;
    const keep = { phases: L.phases, abilities: L.abilities, stagger: L.stagger };
    L.phases = [{ at: 1, name: 'A', line: '' }, { at: 0.5, name: 'B', line: '', armour: 0 }];
    L.abilities = [{ id: 'test.count' }]; L.stagger = 0;
    clearComposeCache();
    try {
      const { f, rt } = enemyBench({ abilities: [count] });
      const b = enemy(f, 'leviathan', 7, { hp: 1000 });
      run(f, 1);
      const st = (b as unknown as { abS: Float64Array }).abS;
      const before = st[0];
      expect(before).toBeGreaterThan(5);
      strike(f, b, 600, { armorIgnore: 1 });
      expect(b.phase).toBe(1);
      expect(st[0]).toBe(before);
      void rt;
    } finally { Object.assign(L, keep); clearComposeCache(); }
  });
  test('wave 80: the Overlord\'s guard walks with it, in a formation within about a tile', () => {
    const base = createTestFight({ seed: 5, mechanics: [] });
    const sv = base.save!();
    const f = loadFight({ ...sv, wave: 79, started: true }, { mechanics: [] }) as ReturnType<typeof createTestFight>;
    for (let k = 0; k < 60 * 60 && f.wave < 80; k++) f.step();
    expect(f.wave).toBe(80);
    let boss: EnemyView | undefined;
    for (let k = 0; k < 60 * 60 && !boss; k++) { f.step(); f.drainEvents(); boss = f.enemies.find((e) => e.alive && e.arch === 'overlord'); }
    expect(boss).toBeDefined();
    for (let k = 0; k < 60 * 17; k++) { f.step(); f.drainEvents(); }
    const guards = f.enemies.filter((e) => e.alive && e.guardOf === boss!.id);
    expect(guards.length).toBe(8);
    for (const g of guards) expect(Math.abs(g.d - boss!.d)).toBeLessThanOrEqual(1.05);
  });
});

describe('batch 7: a queued repeat never goes at a hidden enemy', () => {
  test('due at a hidden enemy it turns to the tower\'s own target', () => {
    let queued = false;
    const rep = defineMechanic({
      id: 'railgun.pierce', makes: 'repeat',
      hooks: { hit(ctx, hit) { if (!queued && hit.enemy.arch === 'sentinel') { queued = true; ctx.repeat({ target: hit.enemy, delay: 1 }); } } },
    });
    const { f } = enemyBench({ mechanics: [rep] });
    tower(f, 'railgun');
    const e = enemy(f, 'sentinel', 7, { hp: 1e12 });
    let fired = false;
    for (let k = 0; k < 600 && !queued; k++) { f.step(); f.drainEvents(); }
    expect(queued).toBe(true);
    (e as unknown as { hidden: number }).hidden = 1;          // it hides while the repeat waits
    const b = enemy(f, 'grunt', 3, { hp: 1e12 });
    const evs = run(f, 1.5);
    for (const ev of evs) if (ev.type === 'fire' && ev.cause === 'repeat') {
      fired = true;
      const toB = Math.atan2(b.y - ev.y, b.x - ev.x), aim = Math.atan2(ev.y1 - ev.y, ev.x1 - ev.x);
      expect(Math.abs(toB - aim)).toBeLessThan(0.05);
    }
    expect(fired).toBe(true);
  });
});

describe('batch 8: a saved element that no longer fits', () => {
  test('the tower keeps its weapon build; the element and its points are dropped and reported', () => {
    const { f, id } = elementBench({ weapon: 'gunner', element: 'fire' });
    const sv = f.save!();
    const ts = sv.towers.find((t) => t.id === id)!;
    expect(ts.element).toBe('fire');
    const weaponRanks = Object.entries(ts.ranks).filter(([k]) => !k.startsWith('e:'));
    const broken = { ...sv, towers: sv.towers.map((t) => (t.id === id ? { ...t, ranks: { ...t.ranks, 'e:fire/no-longer-there': 1 } } : t)) };
    const g = loadFight(broken);
    const t = g.tower(id)!;
    expect(t.build.element ?? null).toBe(null);
    for (const [k, v] of weaponRanks) expect(t.build.ranks[k] ?? 0).toBe(v);
    expect(Object.keys(t.build.ranks).some((k) => k.startsWith('e:'))).toBe(false);
    expect(g.restored?.elementDropped).toEqual([{ tower: id, element: 'fire' }]);
    expect(loadFight(sv).restored?.elementDropped.length).toBe(0);
  });
});
