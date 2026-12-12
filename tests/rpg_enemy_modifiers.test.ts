// The eight modifiers, the tiers and the Spark (ENEMIES_BUILD.md, "How to write a modifier"). Tests prove that rules
// work, not how strong anything is: the written numbers are in the data, the core composes them, no combination the
// wave generator can make is invulnerable, immortal, too fast or immune to status effects.
import { describe, expect, test } from 'bun:test';
import { ARCHETYPE_IDS, ENEMY_IDS, MODIFIER_IDS, OFFSPRING_IDS, TIER_IDS, type ArchetypeId, type EnemyId, type ModifierId, type TierId } from '../src/rpg/contract';
import { ENEMIES } from '../src/rpg/data/enemies';
import { MODIFIERS, TIERS, defineModifier, modifierMarks } from '../src/rpg/data/enemies/modifiers';
import { MODIFIERS as WAVE_MODS, REINFORCED_HP, TIERS as WAVE_TIERS, VOLATILE_SPARKS, BOSSES as WAVE_BOSSES } from '../src/rpg/data/waves/index';
import { modsValid } from '../src/rpg/sim/waves/generate';
import { campaignWave } from '../src/rpg/sim/waves/index';
import { compose, modMask } from '../src/rpg/sim/enemies/core/compose';
import { alive, enemy, enemyBench, ofType, run, strike, tower } from '../src/rpg/sim/enemies/core/testkit';
import { ARMOR_FLOOR, GRUNT_SPEED, REPAIR_CAP, SHIELD, STATUS_FLOOR, STATUS_RULE, speedScale } from '../src/rpg/sim/rules';
import { ARMOUR_CAP } from '../src/rpg/data/enemies/kit';
import type { EnemyView, FightTest } from '../src/rpg/sim/contract';

const close = (a: number, b: number, rel = 1e-6) => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(b)));
const TIER_OF: readonly TierId[] = ['normal', 'enhanced', 'elite', 'champion'];
/** The least share of a hit that any defence leaves (the brief: 12.5%; protection at most 50% times the armour floor). */
const HIT_FLOOR = 0.125;

/** The fight's status hooks (public on the fight object; FightTest has no wrapper for them). */
interface StatusHooks {
  stunE(e: EnemyView, seconds: number, t: null): number;
  slowE(e: EnemyView, share: number, seconds: number, t: null): void;
  burnE(e: EnemyView, t: unknown, name: string, dps: number, seconds: number, src: 'primary'): void;
  tw(id: number): unknown;
  time: number;
}
interface StatusFields { statusTime: number; slowPower: number; stunUntil: number; slowUntil: number; slow: number; burns: { until: number }[]; speed: number; vNow: number }
const hooks = (f: FightTest) => f as unknown as StatusHooks;
const fields = (e: EnemyView) => e as unknown as StatusFields;

/** Every set of modifiers the generator may put on archetype a: singles, pairs and triples that modsValid accepts. */
function combos(a: ArchetypeId): ModifierId[][] {
  const can = MODIFIER_IDS.filter((m) => !WAVE_MODS[m].notOn.includes(a));
  const out: ModifierId[][] = [];
  for (let i = 0; i < can.length; i++) {
    out.push([can[i]]);
    for (let j = i + 1; j < can.length; j++) {
      out.push([can[i], can[j]]);
      for (let k = j + 1; k < can.length; k++) out.push([can[i], can[j], can[k]]);
    }
  }
  return out.filter((m) => modsValid(a, m));
}

describe('the data', () => {
  test('eight modifiers, none a stub, each with a name, a mark and one plain line', () => {
    expect(MODIFIER_IDS.length).toBe(8);
    for (const id of MODIFIER_IDS) {
      const m = MODIFIERS[id];
      expect(m.id).toBe(id);
      expect(m.stub).toBeFalsy();
      expect(m.name.length).toBeGreaterThan(0);
      expect(m.mark.length).toBeGreaterThan(0);
      expect(m.line.length).toBeGreaterThan(5);
      expect(m.line).not.toMatch(/—|not built/);
      expect(m.line).not.toMatch(/armor|color|center/);   // British spelling
    }
    // Resistant and Unstoppable stay two (the owner)
    expect(MODIFIERS.resistant.slowPower ?? 1).toBe(1);
    expect(MODIFIERS.unstoppable.statusTime ?? 1).toBe(1);
  });
  test('the written numbers', () => {
    expect(MODIFIERS.reinforced.hp).toBe(1.6);
    expect(MODIFIERS.reinforced.hp).toBe(REINFORCED_HP);   // the generator sizes health by the same number
    expect(MODIFIERS.hardened.armour).toBe(2);
    expect(MODIFIERS.energized.shield).toBe(0.5);
    expect(MODIFIERS.regenerative.repair).toBe(0.015);
    expect(MODIFIERS.accelerated.speed).toBe(1.3);
    expect(MODIFIERS.resistant.statusTime).toBe(0.5);
    expect(MODIFIERS.unstoppable.slowPower).toBe(0.5);
    const v = MODIFIERS.volatile.abilities!;
    expect(v.length).toBe(1);
    expect(v[0]).toMatchObject({ id: 'onDeath', of: 'spark', count: VOLATILE_SPARKS, hp: 0.2 });
    expect(VOLATILE_SPARKS).toBe(3);
  });
  test('debut waves and threat agree with the wave generator; Reinforced from 19, the rest from 52 to 66', () => {
    expect(MODIFIERS.reinforced.from).toBe(19);
    for (const id of MODIFIER_IDS) {
      expect(MODIFIERS[id].from).toBe(WAVE_MODS[id].debut);
      expect(MODIFIERS[id].threat).toBe(WAVE_MODS[id].threatMult);
      if (id !== 'reinforced') { expect(MODIFIERS[id].from).toBeGreaterThanOrEqual(52); expect(MODIFIERS[id].from).toBeLessThanOrEqual(66); }
    }
  });
  test('the fight refuses exactly where the generator never offers (notOn), and never on offspring', () => {
    for (const a of ARCHETYPE_IDS) for (const m of MODIFIER_IDS) {
      const used = compose(ENEMIES[a], 'enhanced', modMask([m])).mods !== 0;
      expect([a, m, used]).toEqual([a, m, !WAVE_MODS[m].notOn.includes(a)]);
    }
    for (const o of OFFSPRING_IDS) for (const m of MODIFIER_IDS) expect(compose(ENEMIES[o], 'champion', modMask([m])).mods).toBe(0);
  });
  test('Accelerated never on offspring, Runners, Phantoms, spawners or supports: the code refuses it', () => {
    const never: EnemyId[] = ['runner', 'phantom', 'swarm', 'splitter', 'carrier', 'broodmother', 'medic', 'guardian', ...OFFSPRING_IDS];
    for (const id of never) {
      const def = ENEMIES[id];
      const c = compose(def, 'enhanced', modMask(['accelerated']));
      expect([id, c.mods]).toEqual([id, 0]);
      expect(c.speed).toBe(def.speed);
    }
    for (const id of ENEMY_IDS) {
      const f = ENEMIES[id].family;
      if (f === 'offspring' || f === 'spawner' || f === 'support') expect(compose(ENEMIES[id], 'enhanced', modMask(['accelerated'])).mods).toBe(0);
    }
    // the checker refuses a faster modifier that forgets a family
    expect(() => defineModifier({ ...MODIFIERS.accelerated, notFamilies: ['offspring'] })).toThrow();
    expect(() => defineModifier({ ...MODIFIERS.volatile, notFamilies: ['offspring'] })).toThrow();
  });
  test('Volatile never on spawners, offspring or bosses (no spawning from a spawner\'s own kind of death)', () => {
    for (const id of ENEMY_IDS) {
      const f = ENEMIES[id].family;
      const used = compose(ENEMIES[id], 'enhanced', modMask(['volatile'])).mods !== 0;
      if (f === 'spawner' || f === 'offspring' || f === 'boss') expect([id, used]).toEqual([id, false]);
    }
  });
  test('the tiers: modifiers, health, size, first wave, names and looks; they agree with the generator', () => {
    expect(TIER_IDS.length).toBe(4);
    const want = { normal: [0, 1, 1, 1], enhanced: [1, 1, 1, 19], elite: [2, 1, 1.2, 71], champion: [3, 1.5, 1.35, 90] } as const;
    for (const t of TIER_IDS) {
      const d = TIERS[t];
      expect([d.mods, d.hp, d.size, d.from]).toEqual([...want[t]]);
      expect(d.mods).toBe(WAVE_TIERS[t].modifiers);
      expect(d.hp).toBe(WAVE_TIERS[t].hpMult);
      expect(d.from).toBe(WAVE_TIERS[t].from);
      expect(d.name).toBe(WAVE_TIERS[t].name);
      if (t !== 'normal') expect(d.line.length).toBeGreaterThan(5);
      expect(d.line).not.toMatch(/—/);
    }
    expect([TIERS.enhanced.outline, TIERS.elite.outline, TIERS.champion.outline]).toEqual(['thin', 'double', 'double']);
    expect(TIER_IDS.filter((t) => TIERS[t].crown)).toEqual(['champion']);
    expect(TIER_IDS.filter((t) => TIERS[t].ownBar)).toEqual(['champion']);
    // the core reads them: a Champion has x1.5 health in composition and is drawn 35% larger
    close(compose(ENEMIES.grunt, 'champion', 0).hp, 1.5);
    const { f } = enemyBench();
    const n = enemy(f, 'grunt', 6, { hp: 100 });
    const c = enemy(f, 'grunt', 7, { hp: 100, tier: 'champion', mods: ['reinforced', 'hardened', 'resistant'] });
    close(c.r, n.r * 1.35);
    expect(c.tier).toBe('champion');
    expect(c.rank).toBe('champion');
    const out: string[] = [];
    expect(modifierMarks(c.mods ?? 0, out)).toBe(3);
    expect(out.slice(0, 3)).toEqual(['reinforced', 'hardened', 'resistant']);
  });
  test('every group of the 100 campaign waves composes whole: the fight uses every modifier the generator gave', () => {
    let seen = 0;
    const kinds = new Set<ModifierId>();
    for (let w = 1; w <= 100; w++) {
      const s = campaignWave(w);
      const groups = [...s.groups, ...(s.boss?.guards ?? [])];
      for (const g of groups) {
        if (g.tier !== 'normal') expect(g.modifiers.length).toBe(TIERS[g.tier].mods);
        const mask = modMask(g.modifiers);
        expect([w, g.archetype, compose(ENEMIES[g.archetype], g.tier, mask).mods]).toEqual([w, g.archetype, mask]);
        for (const m of g.modifiers) { kinds.add(m); expect(w).toBeGreaterThanOrEqual(MODIFIERS[m].from); }
        seen += g.modifiers.length ? 1 : 0;
      }
      if (s.boss) {
        const mask = modMask(s.boss.modifiers);
        expect(compose(ENEMIES[s.boss.id], s.boss.tier === 'boss' ? 'normal' : s.boss.tier, mask).mods).toBe(mask);
      }
    }
    expect(seen).toBeGreaterThan(0);
    expect(kinds.size).toBe(8);
    for (const w of Object.keys(WAVE_BOSSES.harvester.modifiers ?? {})) {
      const mods = WAVE_BOSSES.harvester.modifiers![Number(w)];
      expect(compose(ENEMIES.harvester, 'normal', modMask(mods)).mods).toBe(modMask(mods));
    }
  });
});

describe('what each modifier does in the fight', () => {
  test('Reinforced: health x1.6 in composition (the generator sizes the wave\'s health with it)', () => {
    close(compose(ENEMIES.grunt, 'enhanced', modMask(['reinforced'])).hp, 1.6);
    close(compose(ENEMIES.grunt, 'champion', modMask(['reinforced', 'hardened', 'resistant'])).hp, 2.4);
  });
  test('Hardened: +2 reference hits; the quarter still gets through; the cap of 10 holds', () => {
    const { f } = enemyBench();
    const g = enemy(f, 'grunt', 7, { hp: 1e12, tier: 'enhanced', mods: ['hardened'], wave: 60 });
    expect(g.armourHits).toBe(ENEMIES.grunt.armour + 2);
    const unit = g.armor / g.armourHits!;
    close(strike(f, g, unit * 5).dealt, unit * 3);
    close(strike(f, g, unit).dealt, unit * ARMOR_FLOOR);
    const b = enemy(f, 'bulwark', 8, { hp: 1e12, tier: 'enhanced', mods: ['hardened'], wave: 60 });
    expect(b.armourHits).toBe(Math.min(ARMOUR_CAP, ENEMIES.bulwark.armour + 2));
    expect(compose({ ...ENEMIES.bulwark, armour: 9 }, 'enhanced', modMask(['hardened'])).armour).toBe(ARMOUR_CAP);
  });
  test('Energized: a shield of half its health, back 1 s after the last hit at 50% a second', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'grunt', 7, { hp: 1000, tier: 'enhanced', mods: ['energized'] });
    close(e.maxShield, (ENEMIES.grunt.shield + 0.5) * 1000);
    const full = e.maxShield;
    strike(f, e, full);
    expect(e.shield).toBe(0);
    expect(e.hp).toBe(1000);                      // the shield took the hit
    run(f, SHIELD.delay - 0.1);
    expect(e.shield).toBe(0);
    run(f, 1.1);
    close(e.shield, full * SHIELD.regen * 1, 0.06);
    run(f, 2);
    expect(e.shield).toBe(full);
    // composition adds shares: on a shielded body it adds to the shield (the generator never offers that pair)
    // (an id and tier nothing else composes: the core caches by id, tier and modifiers)
    close(compose({ ...ENEMIES.grunt, id: 'colossus', family: 'energy', shield: 1 }, 'elite', modMask(['energized'])).shield, 1.5);
  });
  test('Regenerative: 1.5% of its health a second, never above full, under the one repair cap', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'grunt', 7, { hp: 1000, tier: 'enhanced', mods: ['regenerative'] });
    strike(f, e, 500);
    run(f, 0.25);
    const h0 = e.hp;
    run(f, 2);
    close(e.hp - h0, 1000 * 0.015 * 2, 0.15);
    run(f, 60);
    expect(e.hp).toBe(1000);
    // with three Medics beside it: still under 10% a second together (the cap is a bucket that holds one second)
    const { f: g } = enemyBench();
    const r = enemy(g, 'grunt', 7, { hp: 10000, tier: 'enhanced', mods: ['regenerative'] });
    for (let k = 0; k < 3; k++) enemy(g, 'medic', 7.2 + k * 0.1, { hp: 1e9 });
    strike(g, r, 9000);
    const r0 = r.hp;
    run(g, 5);
    expect(r.hp - r0).toBeLessThanOrEqual(REPAIR_CAP * 10000 * (5 + 1) + 1e-6);
    expect(r.hp - r0).toBeGreaterThan(REPAIR_CAP * 10000 * 3);
  });
  test('Accelerated: 30% faster than the same enemy without it', () => {
    const { f } = enemyBench();
    const plain = f.spawn('grunt', { d: 6, hp: 100, wave: 60 });
    const fast = f.spawn('grunt', { d: 7, hp: 100, wave: 60, tier: 'enhanced', mods: ['accelerated'] });
    close(fast.speed!, plain.speed! * 1.3);
    const runner = f.spawn('runner', { d: 8, hp: 100, wave: 60, tier: 'enhanced', mods: ['accelerated'] });
    expect(runner.mods).toBe(0);
    close(runner.speed!, f.spawn('runner', { d: 8, hp: 100, wave: 60 }).speed!);
  });
  test('Resistant: stuns, slows and burning last half as long, never zero; Unstoppable: slows half as strong', () => {
    const { f } = enemyBench();
    const t = tower(f, 'gunner');
    const tw = hooks(f).tw(t.id);
    const plain = enemy(f, 'grunt', 6, { hp: 1e9 });
    const res = enemy(f, 'grunt', 7, { hp: 1e9, tier: 'enhanced', mods: ['resistant'] });
    const uns = enemy(f, 'grunt', 8, { hp: 1e9, tier: 'enhanced', mods: ['unstoppable'] });
    const both = enemy(f, 'grunt', 9, { hp: 1e9, tier: 'elite', mods: ['resistant', 'unstoppable'] });
    const H = hooks(f);
    close(H.stunE(res, 1, null), 0.5);
    close(H.stunE(plain, 1, null), 1);
    close(H.stunE(uns, 1, null), 1);
    for (const e of [plain, res, uns, both]) H.slowE(e, 0.4, 2, null);
    const now = H.time;
    close(fields(plain).slow, 0.4); close(fields(plain).slowUntil - now, 2);
    close(fields(res).slow, 0.4); close(fields(res).slowUntil - now, 1);
    close(fields(uns).slow, 0.2); close(fields(uns).slowUntil - now, 2);
    close(fields(both).slow, 0.2); close(fields(both).slowUntil - now, 1);
    for (const e of [plain, res]) H.burnE(e, tw, 'test', 10, 4, 'primary');
    close(fields(plain).burns[0].until - now, 4);
    close(fields(res).burns[0].until - now, 2);
  });
  test('Volatile: 3 Sparks at or behind it, after the killing blow, 20% of a Grunt, slow, no gold, never spawning', () => {
    const { f } = enemyBench();
    const v = enemy(f, 'grunt', 7, { hp: 100, speed: 0.6, tier: 'enhanced', mods: ['volatile'] });
    expect(v.offspringLeft).toBe(3);
    run(f, 0.5);
    const d0 = v.d;
    const gold0 = f.gold;
    expect(strike(f, v, 1e6).killed).toBe(true);
    expect(alive(f, 'spark').length).toBe(0);     // not inside the hit
    const evs = run(f, 1 / 60);
    const kids = alive(f, 'spark');
    expect(kids.length).toBe(3);
    expect(ofType(evs, 'offspring').length).toBe(3);
    for (const k of kids) {
      expect(k.d).toBeLessThanOrEqual(d0 + 1e-9);
      expect(k.child).toBe(true);
      expect(k.mods).toBe(0);
      close(k.maxHp, 0.2 * campaignWave(1).gruntHp);
      expect(k.speed!).toBeLessThanOrEqual(GRUNT_SPEED * speedScale(1) * 0.8 + 1e-9);
    }
    // a Spark pays no gold and releases nothing
    const g1 = f.gold;
    for (const k of kids) strike(f, k, 1e9);
    run(f, 0.2);
    expect(f.gold).toBe(g1);
    expect(alive(f, 'spark').length).toBe(0);
    void gold0;
    // the blast that kills a Volatile enemy never hits its Sparks
    const b = enemyBench().f;
    tower(b, 'cannon', { level: 10 });
    const p = enemy(b, 'grunt', 7, { hp: 1, tier: 'enhanced', mods: ['volatile'] });
    let killed = false;
    for (let k = 0; k < 600 && !killed; k++) { b.step(); for (const e of b.drainEvents()) if (e.type === 'kill' && e.enemy === p.id) killed = true; }
    expect(killed).toBe(true);
    expect(alive(b, 'spark').length).toBe(3);
  });
  test('the Spark: offspring, 80% of a Grunt\'s speed, 20% of its health, no gold, no modifier, no ability', () => {
    const s = ENEMIES.spark;
    expect(s.stub).toBeFalsy();
    expect(s.family).toBe('offspring');
    expect([s.hp, s.speed, s.gold, s.threat, s.abilities.length]).toEqual([0.2, 0.8, 0, 0, 0]);
    expect(s.name).toBe('Spark');
    expect(s.plural).toBe('Sparks');
    const c = compose(s, 'champion', modMask([...MODIFIER_IDS]));
    expect([c.mods, c.hp, c.speed, c.abilities.length]).toEqual([0, 1, 0.8, 0]);
  });
});

describe('compositions: no combination the generator can make is invulnerable, immortal, too fast or immune', () => {
  const W = 95;   // late enough for every modifier and the Champion
  test('every archetype with every allowed single, pair and triple', () => {
    let n = 0;
    for (const a of ARCHETYPE_IDS) {
      const def = ENEMIES[a];
      for (const mods of combos(a)) {
        n++;
        const tier = TIER_OF[mods.length];
        const mask = modMask(mods);
        const c = compose(def, tier, mask);
        const tag = `${a} ${mods.join('+')}`;
        // composition: every modifier used, the caps hold
        expect([tag, c.mods]).toEqual([tag, mask]);
        expect(c.armour).toBeLessThanOrEqual(ARMOUR_CAP);
        expect(c.shield).toBeLessThanOrEqual(3);
        expect(c.speed).toBeLessThanOrEqual(3);
        if (def.family === 'spawner' || def.family === 'support') expect([tag, c.speed]).toEqual([tag, def.speed]);
        expect(c.statusTime).toBeGreaterThanOrEqual(STATUS_FLOOR);
        expect(c.slowPower).toBeGreaterThanOrEqual(STATUS_FLOOR);
        expect(c.statusTime).toBe(mods.includes('resistant') ? 0.5 : 1);
        expect(c.slowPower).toBe(mods.includes('unstoppable') ? 0.5 : 1);

        // the fight: a standard hit (one reference hit of the wave) always does at least the floor
        const { f } = enemyBench();
        const e = enemy(f, a, 7, { hp: 1e6, wave: W, tier, mods });
        enemy(f, 'grunt', 7.3, { hp: 1e9, wave: W, abilities: [{ id: 'protect', radius: 2, share: 0.9 }] });   // the most protection there is
        run(f, 0.1);
        const unit = (e as unknown as { armorUnit: number }).armorUnit;
        expect(unit).toBeGreaterThan(0);
        const took = (): number => { const h = e.hp + e.shield; strike(f, e, unit); return h - (e.hp + e.shield); };
        expect([tag, took() >= unit * HIT_FLOOR - 1e-9]).toEqual([tag, true]);
        for (let k = 0; k < 6 && e.shield > 0; k++) strike(f, e, e.shield * 2);   // the shield gone (through protection): the hit on health
        expect(e.shield).toBe(0);
        expect([tag, took() >= unit * HIT_FLOOR - 1e-9]).toEqual([tag, true]);

        // repair stays under its cap, with three Medics beside it
        for (let k = 0; k < 3; k++) enemy(f, 'medic', 6.6 + k * 0.1, { hp: 1e9, wave: W });
        strike(f, e, e.hp, { cause: 'dot' });          // half its health (through the protection)
        const h0 = e.hp;
        run(f, 3);
        expect([tag, e.hp - h0 <= REPAIR_CAP * e.maxHp * (3 + 1) + 1e-6]).toEqual([tag, true]);

        // speed: within 3 Grunts; status effects shortened by Resistant, never zero
        expect(fields(e).speed).toBeLessThanOrEqual(3 * GRUNT_SPEED * speedScale(W) + 1e-9);
        const rule = STATUS_RULE[e.rank === 'champion' ? 'champion' : e.r >= 0.2 ? 'large' : 'normal'];
        const H = hooks(f);
        const s = H.stunE(e, 1, null);
        expect([tag, s]).toEqual([tag, rule.stun * c.statusTime]);
        expect(s).toBeGreaterThan(0);
        H.slowE(e, 0.4, 2, null);
        expect(fields(e).slow).toBeGreaterThan(0);
        expect(fields(e).slowUntil - H.time).toBeGreaterThan(0);
        close(fields(e).slowUntil - H.time, 2 * c.statusTime);

        // Volatile: the Sparks it releases are slow offspring without modifiers
        if (mods.includes('volatile')) {
          strike(f, e, 1e12);
          run(f, 1 / 60);
          const kids = alive(f, 'spark');
          expect([tag, kids.length]).toEqual([tag, 3]);
          for (const k of kids) {
            expect(k.mods).toBe(0);
            expect(k.speed!).toBeLessThanOrEqual(GRUNT_SPEED * speedScale(W) + 1e-9);
            expect(k.offspringLeft ?? -1).toBeLessThanOrEqual(0);
          }
        }
      }
    }
    expect(n).toBeGreaterThan(300);
  });
});
