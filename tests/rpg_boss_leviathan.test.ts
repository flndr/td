// The Leviathan, the boss of wave 20 (src/rpg/data/enemies/boss-leviathan.ts). Rules, not strength: three plates
// of 12% of its health break in order; the armour follows the plates left (8, 4, 1, 0 reference hits); a breaking
// plate stalls it for 1 s without making it invulnerable; phases never come back; Medics never heal it; status
// effects follow the boss rule; it never touches a tower; the boss bar is right at every moment.
import { describe, expect, test } from 'bun:test';
import { BOSSES } from '../src/rpg/data/enemies';
import { LEVIATHAN } from '../src/rpg/data/enemies/boss-leviathan';
import { ABILITIES } from '../src/rpg/sim/enemies/boss-leviathan';
import { ST_STAGGERED, ST_WARN, type EnemyView, type FightEvent, type FightTest } from '../src/rpg/sim/contract';
import { ARMOR_FLOOR, refHit } from '../src/rpg/sim/rules';
import { enemy, enemyBench, ofType, run, strike, tower } from '../src/rpg/sim/enemies/core/testkit';
import { ALL_MECHANICS } from '../src/rpg/sim/mechanics';

const DEF = BOSSES.leviathan;
const close = (a: number, b: number, rel = 1e-6) => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(b)));
/** Plain hits (not crits) a tower landed on e. */
const hitsOn = (evs: readonly FightEvent[], e: EnemyView, tw?: number) => evs.filter((v) => v.type === 'hit' && v.enemy === e.id && v.cause === 'attack' && (tw === undefined || v.tower === tw));
/** Moves e's health to just below a share of its maximum with lasting damage (no armour, no tower). */
const downTo = (f: FightTest, e: EnemyView, share: number) => strike(f, e, e.hp - share * e.maxHp + 1e-6 * e.maxHp, { cause: 'dot' });
/** Runs tick by tick, calling `each` after every tick with that tick's events. */
function watch(f: FightTest, seconds: number, each: (evs: FightEvent[]) => void): FightEvent[] {
  const all: FightEvent[] = [];
  for (let i = 0; i < Math.round(seconds * 60); i++) { f.step(); const evs = f.drainEvents().map((v) => ({ ...v })); all.push(...evs); each(evs); }
  return all;
}

describe('the Leviathan: data', () => {
  test('the written numbers: three plates of 12%, armour High, Medium, Low, none, a 1 s stagger standing still', () => {
    expect(DEF.family).toBe('boss');
    expect(DEF.stub).toBeUndefined();
    expect(DEF.phases.map((p) => p.at)).toEqual([1, 0.88, 0.76, 0.64]);
    expect(DEF.phases.map((p) => p.armour)).toEqual([8, 4, 1, 0]);
    expect(LEVIATHAN.plate * LEVIATHAN.plates).toBeCloseTo(0.36, 9);   // the bare hull is the other 64%
    expect(DEF.stagger).toBe(1);
    expect(DEF.staggerSpeed).toBe(0);
    expect(DEF.speed).toBe(0.45);
    expect(DEF.word).toBe('ARMOUR');
  });
  test('player-facing: a name, a line, a rule and the one-line rule of each phase, plain and British', () => {
    for (const s of [DEF.name, DEF.plural, DEF.line, DEF.rule, ...DEF.phases.flatMap((p) => [p.name, p.line])]) {
      expect(s.length).toBeGreaterThan(3);
      expect(s).not.toMatch(/—|armor|Tesla/);
    }
    expect(DEF.phases.map((p) => p.name)).toEqual(['Three plates', 'Two plates', 'One plate', 'Bare hull']);
  });
  test('no abilities of its own: nothing that could reach a tower', () => {
    expect(ABILITIES.length).toBe(0);
    expect(DEF.abilities.length).toBe(0);
  });
});

describe('the Leviathan: plates', () => {
  test('real towers break the plates in order, one event each, at 88%, 76% and 64% of its health', () => {
    const { f } = enemyBench({ mechanics: ALL_MECHANICS });
    const b = enemy(f, 'leviathan', 7, { hp: 60000 });
    tower(f, 'cannon', { tile: [6, 6], level: 40 });
    tower(f, 'gunner', { tile: [5, 7], level: 40 });
    tower(f, 'railgun', { tile: [3, 6], level: 40 });
    const seen: { k: number; name: string; share: number }[] = [];
    let last = 0;
    watch(f, 40, (evs) => {
      for (const v of ofType(evs, 'phase')) if (v.enemy === b.id) seen.push({ k: v.amount, name: v.name ?? '', share: b.hp / b.maxHp });
      expect(b.phase!).toBeGreaterThanOrEqual(last);   // never back
      last = b.phase!;
    });
    expect(seen.map((s) => s.k)).toEqual([1, 2, 3]);
    expect(seen.map((s) => s.name)).toEqual(['Two plates', 'One plate', 'Bare hull']);
    // each event comes on the hit that took health to (or past) its line, never before
    seen.forEach((s, i) => expect(s.share).toBeLessThanOrEqual(DEF.phases[i + 1].at + 1e-9));
    expect(b.alive).toBe(false);
  });
  test('the armour follows the plates left: a real Cannon shell loses 8, 4, 1, then 0 reference hits, keeps at least a quarter', () => {
    const { f } = enemyBench({ mechanics: ALL_MECHANICS });
    const b = enemy(f, 'leviathan', 7, { hp: 1e7, wave: 1 });
    const t = tower(f, 'cannon');
    const D = f.tower(t.id)!.sheet.stats.damage;
    const R = refHit(1);
    for (let k = 0; k < 4; k++) {
      if (k > 0) downTo(f, b, DEF.phases[k].at);
      expect(b.phase!).toBe(k);
      expect(b.armourHits).toBe(LEVIATHAN.armour[k]);
      close(b.armor, LEVIATHAN.armour[k] * R);
      const hits = hitsOn(run(f, 4), b, t.id);
      expect(hits.length).toBeGreaterThan(0);
      const want = Math.max(D - LEVIATHAN.armour[k] * R, D * ARMOR_FLOOR);
      for (const h of hits) close(h.amount, want);
    }
  });
  test('the fight goes from "hit hard" to "hit often": a small bullet keeps only a quarter under three plates, all of itself on the bare hull', () => {
    const { f } = enemyBench();
    const b = enemy(f, 'leviathan', 7, { hp: 1e9, wave: 20 });
    const t = tower(f, 'gunner');
    const D = f.tower(t.id)!.sheet.stats.damage;
    expect(D).toBeLessThan(8 * refHit(20));
    for (const h of hitsOn(run(f, 1), b, t.id)) close(h.amount, D * ARMOR_FLOOR);
    downTo(f, b, 0.64);
    expect(b.phase!).toBe(3);
    for (const h of hitsOn(run(f, 1.5), b, t.id)) close(h.amount, D);
  });
  test('one hit across two lines runs both changes in order, one event each', () => {
    const { f } = enemyBench();
    const b = enemy(f, 'leviathan', 7, { hp: 1000 });
    run(f, 0.1);
    strike(f, b, 300, { cause: 'dot' });   // 1000 -> 700: past 0.88 and 0.76
    const ph = ofType(f.drainEvents().map((v) => ({ ...v })), 'phase');
    expect(ph.map((v) => [v.amount, v.name])).toEqual([[1, 'Two plates'], [2, 'One plate']]);
    expect(b.phase!).toBe(2);
    expect(b.armourHits).toBe(1);
  });
});

describe('the Leviathan: the stagger', () => {
  test('a breaking plate stalls it 1 s: it stands still, the bar says so, and real hits land the whole time', () => {
    const { f } = enemyBench();
    const b = enemy(f, 'leviathan', 4, { hp: 1e6, wave: 20, speed: 0.3 });
    const t = tower(f, 'gunner', { tile: [5, 4] });
    run(f, 0.5);
    expect(b.d).toBeGreaterThan(4);                       // it walks before
    downTo(f, b, 0.88);
    expect(b.phase!).toBe(1);
    const d0 = b.d, h0 = b.hp;
    let ticks = 0;
    const evs = watch(f, 0.95, () => {
      ticks++;
      expect(b.status & ST_STAGGERED).toBeTruthy();
      expect(b.status & ST_WARN).toBeTruthy();
      expect(f.bossBar!.staggered).toBe(true);
      expect(b.d).toBe(d0);                              // stands still
    });
    expect(ticks).toBeGreaterThan(50);
    const hits = hitsOn(evs, b, t.id);
    expect(hits.length).toBeGreaterThan(5);               // never invulnerable
    for (const h of hits) expect(h.amount).toBeGreaterThan(0);
    expect(b.hp).toBeLessThan(h0);
    run(f, 0.2);
    expect(b.status & ST_STAGGERED).toBeFalsy();
    expect(f.bossBar!.staggered).toBe(false);
    run(f, 1);
    expect(b.d).toBeGreaterThan(d0);                      // then it walks on at its own speed
  });
  test('no complete immunity at any moment: under every plate, in every stagger, a hit keeps at least a quarter', () => {
    const { f } = enemyBench();
    const b = enemy(f, 'leviathan', 7, { hp: 1e6, wave: 20 });
    for (let k = 0; k < 4; k++) {
      if (k > 0) downTo(f, b, DEF.phases[k].at);
      const A = b.armor;
      for (const amt of [1, A / 2, A, 3 * A + 1]) {
        if (!(amt > 0)) continue;
        expect(strike(f, b, amt).dealt).toBeGreaterThanOrEqual(amt * ARMOR_FLOOR - 1e-9);
      }
      run(f, 0.3);
    }
  });
});

describe('the Leviathan: one-way, Medics, status, towers', () => {
  test('phases never come back: Medics around it heal nothing, health never climbs back over a passed line', () => {
    const { f } = enemyBench();
    const b = enemy(f, 'leviathan', 7, { hp: 1000 });
    for (let k = 0; k < 4; k++) enemy(f, 'medic', 7.2 + k * 0.1, { hp: 1e9 });
    downTo(f, b, 0.8);
    expect(b.phase!).toBe(1);
    const h = b.hp;
    const evs = run(f, 6);
    expect(b.hp).toBe(h);
    expect(b.phase!).toBe(1);
    expect(b.armourHits).toBe(4);
    expect(ofType(evs, 'heal').filter((v) => v.enemy === b.id).length).toBe(0);
  });
  test('status effects follow the boss rule: a Heavy Artillery stun lasts a quarter of a Grunt\'s', () => {
    const stunOf = (id: 'grunt' | 'leviathan') => {
      const { f } = enemyBench({ mechanics: ALL_MECHANICS });
      const e = enemy(f, id, 7, { hp: 1e9 });
      const t = tower(f, 'cannon', { tile: [6, 6], level: 40 });
      expect(f.buy(t.id, 'p:cannon/heavy-artillery').ok).toBe(true);
      const s = ofType(run(f, 6), 'stun').filter((v) => v.enemy === e.id);
      expect(s.length).toBeGreaterThan(0);
      return { e, s: s[0].amount };
    };
    const g = stunOf('grunt'), l = stunOf('leviathan');
    expect(l.e.rank).toBe('boss');
    close(l.s, g.s * 0.25);
  });
  test('it never touches a tower: sheets, levels and aim are the same before and after a whole fight', () => {
    const { f } = enemyBench({ mechanics: ALL_MECHANICS });
    const b = enemy(f, 'leviathan', 7, { hp: 40000 });
    const ts = [tower(f, 'cannon', { tile: [6, 6], level: 20 }), tower(f, 'gunner', { tile: [5, 7], level: 20 })];
    const before = ts.map((t) => JSON.stringify(f.tower(t.id)!.sheet.stats));
    watch(f, 30, () => { for (const t of ts) { const tv = f.tower(t.id)!; if (tv.target >= 0) expect(tv.target).toBe(b.id); } });
    expect(ts.map((t) => JSON.stringify(f.tower(t.id)!.sheet.stats))).toEqual(before);
    expect(ts.map((t) => f.tower(t.id)!.level)).toEqual([20, 20]);
  });
});

describe('the Leviathan: the boss bar', () => {
  test('name, phase, its line, the thresholds, the armour and the stagger are right at every moment of a real fight', () => {
    const { f } = enemyBench({ mechanics: ALL_MECHANICS });
    const b = enemy(f, 'leviathan', 7, { hp: 60000 });
    tower(f, 'cannon', { tile: [6, 6], level: 40 });
    tower(f, 'gunner', { tile: [5, 7], level: 40 });
    tower(f, 'railgun', { tile: [3, 6], level: 40 });
    let n = 0;
    watch(f, 40, (evs) => {
      if (!b.alive) { expect(f.bossBar).toBeNull(); return; }
      const changed = ofType(evs, 'phase').length > 0;   // the enemy's status bits follow one tick after a change
      const B = f.bossBar!;
      n++;
      expect(B.enemy).toBe(b.id);
      expect(B.id).toBe('leviathan');
      expect(B.name).toBe('Leviathan');
      expect(B.thresholds).toEqual([1, 0.88, 0.76, 0.64]);
      expect(B.phase).toBe(b.phase!);
      expect(B.phaseName).toBe(DEF.phases[b.phase!].name);
      expect(B.phaseLine).toBe(DEF.phases[b.phase!].line);
      expect(b.armourHits).toBe(LEVIATHAN.armour[b.phase!]);
      expect(b.nextPhaseAt).toBe(DEF.phases[b.phase! + 1]?.at ?? 0);
      expect(B.hp).toBe(b.hp);
      expect(B.maxShield).toBe(0);
      if (!changed) expect(B.staggered).toBe((b.status & ST_STAGGERED) !== 0);
      expect(B.changeIn).toBe(Infinity);   // no cycle by time
      // the phase matches the health: never ahead of the line, never behind it
      expect(b.hp / b.maxHp).toBeLessThanOrEqual(DEF.phases[b.phase!].at + 1e-9);
      if (b.phase! < 3) expect(b.hp / b.maxHp).toBeGreaterThan(DEF.phases[b.phase! + 1].at);
    });
    expect(n).toBeGreaterThan(60);
  });
});
