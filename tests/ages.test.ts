// Ages through the real game: the five-per-age ladder, the age step, picks, tech level, the world clock,
// and the shared statuses as game.ts applies them.
import { describe, expect, test } from 'bun:test';
import { Game } from '../src/game';
import { META_STEP, OVERTIME_MUL, TOWERS, bossHpMul, makeWave, hpScale, MAX_ZONES, HARD_CAP, SCENERY_TILES } from '../src/config';
import { ADVANCE_BASE, ADVANCE_GROWTH, AHEAD_PRICE, AGE_STEP, AGE_BOSS, ageDmgStep, FAMILIES, TOUGH_STEP, WORLD_AGE_WAVES } from '../src/data/ages';
// the world clock as data (stage 0c)
import { ARMOR_GROWTH, armorScale, makeWaveFor } from '../src/config';
import { ENEMY_SPREAD, machineArmor, machineClock, machineGold, machineHp } from '../src/config'; // machine mode (machine balance)
import {
  AGES, CLOCK_CLASSIC, CLOCK_MASTERY, FIRST_WORLD_AGE, TOUGH_ERA_MAX, TOUGH_ERA_WAVES, WORLD_CLOCK, clockAgeOfWave, clockFirstWave,
  clockHasAgeBoss, clockIsAgeBossWave, clockLastWave, firstWaveOfAge, hasAgeBoss, isAgeBossWave, lastWaveOfAge, toughEra, worldAgeOfWave,
} from '../src/data/ages';
import { TM_PICK, TM_SHOWPIECE, EF_IN_SHATTER } from '../src/data/marks';
import * as St from '../src/abilities/statuses';
import { BOOST_CAP, BOOST_CAP_CHAMPION, F_DOT, F_NOHOOK, PCT_HIT_MUL, ownHit, type SimEnemy, type SimTower } from '../src/abilities/api';
import type { GameEvent, Tower } from '../src/types';
import { advanceTo, dummy, givePerk, recorder, rich, run, setGold } from './helpers';
import { MASS_KILL_MIN } from '../src/audio-map';

type Internals = { hurt(e: unknown, d: number, s: unknown, f: number): number; ctx: import('../src/abilities/api').AbilityCtx; full: boolean };
const inn = (g: Game) => g as unknown as Internals;

function fill5(g: Game, t: Tower): void { g.upgrade(t, 0, 5 - t.ageUps); }

describe('the five-upgrade ladder', () => {
  test('five upgrades per age, on any track; then only the age step', () => {
    const g = rich();
    const t = g.build('shooter', 4, 3)!;
    expect(t.age).toBe(0);
    expect(t.form).toBe('shooter.stone');
    g.upgrade(t, 0, 2); g.upgrade(t, 1, 1); g.upgrade(t, 2, 1);
    expect(t.ageUps).toBe(4);
    expect(g.upgradeQuote(t, 2, 1)).toMatchObject({ levels: 1, leftInAge: 1, needAdvance: false });
    g.upgrade(t, 2, 1);
    // at 5/5: x10 / Max buy nothing; a single level is overtime at OVERTIME_MUL x the normal price (fourth pass)
    for (const k of [0, 1, 2] as const) expect(g.upgradeQuote(t, k, 10)).toMatchObject({ levels: 0, cost: 0, needAdvance: true, leftInAge: 0 });
    for (const k of [0, 1, 2] as const) expect(g.upgradeQuote(t, k, 1)).toMatchObject({ needAdvance: true, leftInAge: 0, overtime: true, surcharge: OVERTIME_MUL });
    expect(g.upgrade(t, 0, 10)).toBe(0);
    expect(g.advanceQuote(t).ready).toBe(true);
  });

  test('overtime: single levels past the fifth at a compounding surcharge; ordinary levels; reset by the age step', () => {
    const g = rich();
    const t = g.build('shooter', 4, 3)!;
    fill5(g, t);
    const tr = TOWERS.shooter.tracks[0];
    const normal = (lv: number) => Math.round(tr.cost * Math.pow(tr.growth, lv));
    for (let k = 1; k <= 3; k++) {
      const lv = t.lv[0];
      const q = g.upgradeQuote(t, 0, 1);
      expect(q.overtime).toBe(true);
      expect(q.surcharge).toBe(Math.pow(OVERTIME_MUL, k));
      expect(q.cost).toBe(Math.round(normal(lv) * Math.pow(OVERTIME_MUL, k)));
      const gold = g.gold, spent = t.spent;
      expect(g.upgrade(t, 0, 1)).toBe(1);
      expect(t.lv[0]).toBe(lv + 1);
      expect(g.gold).toBe(gold - q.cost);
      expect(t.spent).toBe(spent + q.cost);
    }
    expect(t.ageUps).toBe(8);
    expect(g.advanceQuote(t).ready).toBe(true);
    const lv = t.lv[0];
    expect(g.advance(t, null)).toBe(true);
    expect(t.lv[0]).toBe(lv);            // overtime levels carry over
    expect(t.ageUps).toBe(0);
    const q = g.upgradeQuote(t, 0, 1);   // the next age's five are at normal price again
    expect(q.overtime).toBeFalsy();
    expect(q.cost).toBe(normal(lv));
    // not affordable: quoted, not bought
    fill5(g, t);
    setGold(g, 0);
    expect(g.upgradeQuote(t, 0, 1)).toMatchObject({ levels: 0, overtime: true });
    expect(g.upgrade(t, 0, 1)).toBe(0);
  });

  test('x10 and Max stop at the age step; bulk buying never advances', () => {
    const g = rich();
    const t = g.build('bombard', 4, 3)!;
    g.upgrade(t, 1, 3);
    expect(g.upgradeQuote(t, 0, 10).levels).toBe(2);
    expect(g.upgrade(t, 0, Infinity)).toBe(2);
    expect(t.age).toBe(0);
    expect(t.ageUps).toBe(5);
    // Max with gold for one of the two left
    const h = rich();
    const u = h.build('bombard', 4, 3)!;
    h.upgrade(u, 1, 3);
    const tr = TOWERS.bombard.tracks[0];
    setGold(h, Math.round(tr.cost) + 1);
    expect(h.upgrade(u, 0, Infinity)).toBe(1);
  });

  test('Future: no age limit, x10 buys ten', () => {
    const g = rich();
    const t = g.build('shooter', 4, 3)!;
    advanceTo(g, t);
    expect(t.age).toBe(5);
    expect(g.upgradeQuote(t, 0, 10)).toMatchObject({ levels: 10, needAdvance: false, leftInAge: Infinity });
    expect(g.advanceQuote(t)).toMatchObject({ ready: false, toAge: -1, toForm: null });
  });
});

describe('the age step', () => {
  test('price, power step x2, keeps levels, kills and mode; pays into spent; fx and sound', () => {
    const r = recorder();
    const g = rich({ fx: r.fx, sfx: r.sfx });
    const t = g.build('shooter', 4, 3)!;
    g.setMode(t, 'strong');
    t.kills = 7;
    fill5(g, t);
    const dmg = t.s.dmg;
    const lv: [number, number, number] = [t.lv[0], t.lv[1], t.lv[2]];
    const q = g.advanceQuote(t);
    expect(q).toMatchObject({ ready: true, toAge: 1, toForm: 'shooter.bronze', afford: true });
    expect(q.cost).toBe(Math.round(ADVANCE_BASE.shooter * ADVANCE_GROWTH ** 0));
    const spent = t.spent, gold = g.gold;
    g.time = 3;
    expect(g.advance(t, 0)).toBe(true);
    expect(t.age).toBe(1);
    expect(t.form).toBe('shooter.bronze');
    expect(t.ageUps).toBe(0);
    expect(t.advancedAt).toBe(3);
    expect(t.lv).toEqual(lv);
    expect(t.kills).toBe(7);
    expect(t.mode).toBe('strong');
    expect(t.spent).toBe(spent + q.cost);
    expect(g.gold).toBe(gold - q.cost);
    expect(t.s.dmg / dmg).toBeCloseTo(ageDmgStep('shooter'), 6);
    expect(r.calls.ev_advance).toBe(1);
    expect(r.calls.ev_pick).toBe(1);
    expect(r.sounds).not.toContain('advance_bronze'); // the shell owns the advance sound (a tap)
    // the next step costs more; one that would put the tower two ages ahead of the world costs AHEAD_PRICE more
    fill5(g, t);
    expect(g.worldAge).toBe(0);
    expect(g.advanceQuote(t).cost).toBe(Math.round(ADVANCE_BASE.shooter * ADVANCE_GROWTH * AHEAD_PRICE));
  });

  test('refused when not ready, not affordable, or after Future; nothing changes', () => {
    const g = rich();
    const t = g.build('snare', 4, 3)!;
    expect(g.advance(t, 0)).toBe(false);
    fill5(g, t);
    setGold(g, 1);
    expect(g.advance(t, 0)).toBe(false);
    expect(t.age).toBe(0);
    expect(g.advanceQuote(t).afford).toBe(false);
  });

  test('Treasury x1.6 income, Rally x1.5 boost per age step', () => {
    const g = rich();
    const m = g.build('treasury', 2, 13)!;
    const b = g.build('rally', 4, 3)!;
    const inc = m.s.income, bd = b.s.buffDmg;
    fill5(g, m); g.advance(m, null);
    fill5(g, b); g.advance(b, null);
    // the five levels changed income and boost too: compare with the same levels at the old age
    const h = rich();
    const m2 = h.build('treasury', 2, 13)!; const b2 = h.build('rally', 4, 3)!;
    fill5(h, m2); fill5(h, b2);
    expect(m.s.income / m2.s.income).toBeCloseTo(AGE_STEP.treasuryIncome, 6);
    expect(b.s.buffDmg / b2.s.buffDmg).toBeCloseTo(AGE_STEP.rallyBoost, 6);
    expect(inc).toBeGreaterThan(0); expect(bd).toBeGreaterThan(0);
  });

  test('Fire Sale lowers the price', () => {
    const g = rich();
    const t = g.build('shooter', 4, 3)!;
    fill5(g, t);
    const c0 = g.advanceQuote(t).cost;
    givePerk(g, 'cost', 2);
    expect(g.advanceQuote(t).cost).toBe(Math.round(Math.round(ADVANCE_BASE.shooter * 0.93 ** 2)));
    expect(g.advanceQuote(t).cost).toBeLessThan(c0);
  });
});

describe('picks', () => {
  test('advance with a path takes the tier at once; with null banks it', () => {
    const g = rich();
    const t = g.build('shooter', 4, 3)!;
    fill5(g, t);
    g.advance(t, 1);
    expect(t.paths).toEqual([0, 1, 0]);
    expect(t.pendingPicks).toBe(0);
    expect(t.lastPick).toBe(1);
    expect(t.lastPickWave).toBe(g.wave);
    fill5(g, t);
    g.advance(t, null);
    expect(t.paths).toEqual([0, 1, 0]);
    expect(t.pendingPicks).toBe(1);
    expect(t.lastPick).toBe(-1);
    expect(g.picksWaiting).toBe(1);
    expect(t.marks & TM_PICK).toBeTruthy();
    expect(g.canChangePick(t)).toBe(false);
    expect(g.pick(t, 0)).toBe(true);
    expect(t.paths).toEqual([1, 1, 0]);
    expect(t.pendingPicks).toBe(0);
    expect(t.marks & TM_PICK).toBe(0);
    expect(g.pick(t, 0)).toBe(false); // nothing banked
    const ev = g.takeEvents();
    expect(ev.some((e) => e.kind === 'pick' && e.reason === 'advance' && e.towerId === t.id)).toBe(true);
    expect(g.takeEvents()).toEqual([]);
  });

  test('the last pick can be changed for free until the next wave is sent', () => {
    const g = rich();
    const t = g.build('shooter', 4, 3)!;
    fill5(g, t);
    g.advance(t, 0);
    const gold = g.gold;
    const multi = t.s.multi;
    expect(g.canChangePick(t)).toBe(true);
    expect(g.changePick(t, 0)).toBe(false); // same path
    expect(g.changePick(t, 2)).toBe(true);
    expect(t.paths).toEqual([0, 0, 1]);
    expect(t.s.multi).toBeLessThan(multi + 1e-9);
    expect(g.changePick(t, 1)).toBe(true); // any number of times
    expect(t.paths).toEqual([0, 1, 0]);
    expect(g.gold).toBe(gold);
    g.start();
    expect(g.canChangePick(t)).toBe(false);
    expect(g.changePick(t, 0)).toBe(false);
  });

  test('build picks for the late families; pick event; early families get none', () => {
    const g = rich();
    const s = g.build('shooter', 4, 3)!;
    expect(s.pendingPicks).toBe(0);
    for (const f of ['marksman', 'rally', 'plague', 'storm'] as const) {
      const t = g.build(f, 2 + ['marksman', 'rally', 'plague', 'storm'].indexOf(f), 6)!;
      expect(t.age).toBe(FAMILIES[f].firstAge);
      expect(t.pendingPicks).toBe(1);
    }
    const ev = g.takeEvents().filter((e) => e.kind === 'pick');
    expect(ev.length).toBe(4);
    expect(ev.every((e) => e.kind === 'pick' && e.reason === 'build')).toBe(true);
  });

  test('a full path is the showpiece mark; a complete path is refused', () => {
    const g = rich();
    const t = g.build('storm', 4, 3)!;
    g.pick(t, 0);
    advanceTo(g, t, 5, () => 0);
    expect(t.paths).toEqual([3, 0, 0]);
    expect(t.marks & TM_SHOWPIECE).toBeTruthy();
  });

  test('pickOffer: next tier of each path with before/after of the real tower; nothing changes', () => {
    const g = rich();
    const t = g.build('shooter', 4, 3)!;
    fill5(g, t);
    const snap = JSON.stringify({ s: t.s, p: t.paths, a: t.age });
    const cards = g.pickOffer(t, true);
    expect(JSON.stringify({ s: t.s, p: t.paths, a: t.age })).toBe(snap);
    expect(cards.map((c) => c.tierId)).toEqual(['shooter.volley.1', 'shooter.hailstorm.1', 'shooter.longshot.1']);
    expect(cards[0].before.dmg).toBeCloseTo(t.s.dmg, 9);
    // the advance sheet includes the age step in "after"
    expect(cards[2].after.dmg / cards[2].before.dmg).toBeCloseTo(ageDmgStep('shooter'), 6);
    // Eagle Eye: range up, rate down
    expect(cards[2].after.range).toBeGreaterThan(cards[2].before.range);
    expect(cards[1].after.rate).toBeGreaterThan(cards[1].before.rate);
    expect(cards[0].numbers.length).toBeGreaterThan(0);
    const plain = g.pickOffer(t, false);
    expect(plain[2].after.dmg).toBeCloseTo(t.s.dmg, 6);
  });

  test('selling refunds 70% of everything (age steps too) and loses tiers and banked picks; tech stays', () => {
    const g = new Game({ seed: 2 });
    setGold(g, 1e9);
    const t = g.build('shooter', 4, 3)!;
    fill5(g, t);
    g.advance(t, null);
    expect(g.techLevel).toBe(1);
    const v = g.sellValue(t);
    expect(v).toBe(Math.floor(t.spent * 0.7));
    expect(g.sell(t)).toBe(v);
    expect(g.picksWaiting).toBe(0);
    expect(g.techLevel).toBe(1);
  });
});

describe('tech level and unlocks', () => {
  test('locked families cannot be built; the first Bronze tower unlocks Marksman and Rally and queues an epic', () => {
    const r = recorder();
    const g = new Game({ seed: 3, sfx: r.sfx });
    setGold(g, 1e9);
    expect(g.techLevel).toBe(0);
    expect(g.isUnlocked('shooter')).toBe(true);
    expect(g.isUnlocked('marksman')).toBe(false);
    expect(g.build('marksman', 4, 3)).toBeNull();
    const t = g.build('shooter', 4, 3)!;
    fill5(g, t);
    g.advance(t, 0);
    expect(g.techLevel).toBe(1);
    expect(g.pendingEpic).toBe(1);
    const ev = g.takeEvents();
    const tech = ev.find((e) => e.kind === 'tech') as Extract<GameEvent, { kind: 'tech' }>;
    expect(tech.age).toBe(1);
    expect(tech.unlocked.sort()).toEqual(['marksman', 'rally']);
    expect(ev.some((e) => e.kind === 'epic' && e.source === 'tech')).toBe(true);
    expect(r.sounds).toContain('tech_level');
    expect(g.build('marksman', 5, 3)).not.toBeNull();
    expect(g.isUnlocked('plague')).toBe(false);
    // a second Bronze tower raises nothing
    const u = g.build('shooter', 6, 3)!;
    fill5(g, u); g.advance(u, 0);
    expect(g.techLevel).toBe(1);
    expect(g.pendingEpic).toBe(1);
  });

  test('epic choices: three rarity-2 perks, stable until picked', () => {
    const g = new Game({ seed: 3 });
    setGold(g, 1e9);
    const t = g.build('shooter', 4, 3)!;
    fill5(g, t); g.advance(t, 0);
    const ch = g.epicChoices();
    expect(ch.length).toBe(3);
    expect(ch.every((p) => p.rarity === 2)).toBe(true);
    expect(g.epicChoices()).toBe(ch);
    g.pickEpic(ch[0].id);
    expect(g.pendingEpic).toBe(0);
    expect(g.perks.get(ch[0].id)).toBe(1);
    expect(g.epicChoices()).toEqual([]);
  });

  test('modes per family', () => {
    const g = rich();
    expect(g.modes(g.build('shooter', 4, 3)!)).toEqual(['first', 'strong', 'last']);
    expect(g.modes(g.build('bombard', 5, 3)!)).toContain('thickest');
    expect(g.modes(g.build('rally', 6, 3)!)).toEqual([]);
    const s = g.build('snare', 7, 3)!;
    expect(g.modes(s)).toEqual([]);
    fill5(g, s); g.advance(s, 2); fill5(g, s); g.advance(s, 2);
    expect(g.modes(s).length).toBe(4); // Long Throw
  });
});

describe('the world clock', () => {
  test('age-boss waves carry the age boss; toughness step in hpScale', () => {
    for (const w of [30, 60, 150, 180]) {
      const d = makeWave(w);
      expect(d.ageBoss).toBe(true);
      expect(d.spawns.filter((s) => s.ageBoss).length).toBe(1);
    }
    expect(makeWave(20).ageBoss).toBe(false);
    expect(hpScale(31) / hpScale(30)).toBeGreaterThan(TOUGH_STEP);
  });

  test('the world advances when the age-boss wave is resolved; the next wave waits for it', () => {
    const r = recorder();
    const g = new Game({ seed: 4, fx: r.fx, sfx: r.sfx });
    const w = g as unknown as { wave: number; lives: number };
    w.lives = 1e9;
    expect(g.wavesToAdvance).toBe(WORLD_AGE_WAVES);
    w.wave = WORLD_AGE_WAVES - 2;
    g.start(); // wave 29 out
    expect(g.wavesToAdvance).toBe(1);
    g.takeEvents();
    run(g, 0.1);
    g.callWave(); // wave 30: the age boss
    expect(g.wave).toBe(30);
    expect(g.wavesToAdvance).toBe(0);
    expect(g.takeEvents().some((e) => e.kind === 'ageBoss' && e.wave === 30 && e.age === 0)).toBe(true);
    // nothing kills: wave 30 walks out; until its last enemy is gone, wave 31 never comes
    let sawAgeBoss = false;
    for (let i = 0; i < 60 * 400 && g.worldAge === 0; i++) {
      g.step(1 / 60);
      for (const e of g.enemies) if (e.ageBoss) { sawAgeBoss = true; expect(e.maxHp).toBeGreaterThan(AGE_BOSS.hp * 0.99 * e.def.hp * hpScale(30) * bossHpMul(30)); }
      if (g.worldAge === 0) { expect(g.wave).toBe(30); expect(g.canCall).toBe(false); }
    }
    expect(sawAgeBoss).toBe(true);
    expect(g.worldAge).toBe(1);
    expect(g.worldAgeAt).toBeGreaterThan(0);
    expect(g.wavesToAdvance).toBe(30);
    expect(r.calls.worldAge).toBe(1);
    expect(r.sounds).toContain('world_age');
    expect(g.takeEvents().some((e) => e.kind === 'worldAge' && e.age === 1 && e.wave === 30)).toBe(true);
    run(g, 10);
    expect(g.wave).toBe(31);
    const e = g.enemies.find((x) => x.wave === 31)!;
    expect(e.age).toBe(1);
  });

  test('Future: wavesToAdvance is Infinity', () => {
    const g = new Game({ seed: 4 });
    (g as unknown as { wave: number }).wave = 160;
    g.start();
    expect(g.worldAge).toBe(5);
    expect(g.wavesToAdvance).toBe(Infinity);
  });

  // ---- stage 0c of the mastery rework: toughness has its own 30-wave era; the world clock is data ----

  test('toughness era: steps every 30 waves up to era 5, and hpScale and armorScale are what they were', () => {
    expect([TOUGH_ERA_WAVES, TOUGH_ERA_MAX]).toEqual([30, 5]);
    expect([0, 1, 30, 31, 60, 61, 90, 91, 120, 121, 150, 151, 180, 400].map(toughEra)).toEqual([0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 5]);
    // the difficulty curve of the game before the world clock became data, to the last digit
    const ws = [1, 15, 16, 29, 30, 31, 45, 60, 61, 90, 91, 120, 121, 150, 151, 180, 181, 250];
    expect(ws.map((w) => hpScale(w))).toEqual([5.3, 53.892077940807205, 64.13968541024202, 657.6248658519851, 797.8783881313483,
      1450.3833471491566, 16591.753561654186, 121266.32711358998, 201857.71208791956, 3531221.01382645, 6019782.339735918,
      459536166.1050445, 802911953.6986892, 65787206996.30884, 114808215367.6163, 9138130668787.4, 10622641268342.121,
      328533614693848000]);
    expect(ws.map((w) => armorScale(w))).toEqual([1, 8.420637178251125, 9.147821115049329, 26.851148722540003, 29.169942849668747,
      31.68898189963363, 101.0476461390135, 350.039314196025, 380.2677827956037, 4200.471770352299, 4563.213393547242,
      50405.661244227595, 54758.5607225669, 604867.9349307312, 657102.7286708028, 7258415.219168774, 7885232.744049634,
      2392937648.567526]);
    // the step sits at every era change (30|31 ... 150|151) and nowhere else; armour grows x ARMOR_GROWTH an era
    const stepAt = (w: number) => hpScale(w + 1) / hpScale(w);
    for (const w of [30, 60, 90, 120, 150]) expect(stepAt(w) / stepAt(w - 1)).toBeGreaterThan(TOUGH_STEP * 0.9);
    for (const w of [180, 210]) expect(stepAt(w) / stepAt(w - 1)).toBeLessThan(1.05);
    expect(armorScale(100 + TOUGH_ERA_WAVES) / armorScale(100)).toBeCloseTo(ARMOR_GROWTH, 9);
  });

  test("today's clock: the world starts in the Stone Age and an age lasts 30 waves", () => {
    expect(WORLD_CLOCK).toBe(CLOCK_CLASSIC); // the switch is not thrown
    expect(CLOCK_CLASSIC).toEqual({ firstAge: 0, ageWaves: 30 });
    expect([FIRST_WORLD_AGE, WORLD_AGE_WAVES]).toEqual([0, 30]);
    expect([1, 30, 31, 60, 61, 90, 91, 120, 121, 150, 151, 400].map(worldAgeOfWave)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
    expect([10, 30, 60, 90, 120, 150, 180].map(isAgeBossWave)).toEqual([false, true, true, true, true, true, false]);
    expect([10, 29, 30, 45, 60, 150, 180, 210].map(hasAgeBoss)).toEqual([false, false, true, false, true, true, true, true]);
    expect([0, 1, 2, 3, 4, 5].map(firstWaveOfAge)).toEqual([1, 31, 61, 91, 121, 151]);
    expect([0, 1, 2, 3, 4, 5].map(lastWaveOfAge)).toEqual([30, 60, 90, 120, 150, Infinity]);
    expect(AGES.map((a) => a.firstWave)).toEqual([1, 31, 61, 91, 121, 151]);
    // the one-argument helpers are the classic clock, and here the world age is the toughness era
    for (let w = 0; w <= 400; w++) {
      expect(worldAgeOfWave(w)).toBe(clockAgeOfWave(CLOCK_CLASSIC, w));
      expect(worldAgeOfWave(w)).toBe(toughEra(w) as typeof FIRST_WORLD_AGE);
      expect(isAgeBossWave(w)).toBe(clockIsAgeBossWave(CLOCK_CLASSIC, w));
      expect(hasAgeBoss(w)).toBe(clockHasAgeBoss(CLOCK_CLASSIC, w));
      if (w >= 1) expect(makeWave(w)).toEqual(makeWaveFor(w, CLOCK_CLASSIC));
    }
    // a game without a clock of its own runs on it
    const g = new Game({ seed: 4 });
    expect(g.worldAge).toBe(0);
    expect(g.wavesToAdvance).toBe(30);
    expect(g.nextWave()).toEqual(makeWave(1));
  });

  test("the machine game's clock (first age Industrial, 30 waves): ages, age bosses and waves", () => {
    // (60 waves an age until the first playtest of the machine game; the lead's ruling made it 30)
    const M = CLOCK_MASTERY;
    expect(M).toEqual({ firstAge: 3, ageWaves: 30 });
    const age = (w: number) => clockAgeOfWave(M, w);
    expect([0, 1, 30, 31, 60, 61, 90, 120, 121, 150, 151, 400].map(age)).toEqual([3, 3, 3, 4, 4, 5, 5, 5, 5, 5, 5, 5]);
    // age bosses: 30 and 60 end an age; the Harvester every 30 after
    const flags = (w: number) => [clockIsAgeBossWave(M, w), clockHasAgeBoss(M, w)];
    expect([20, 30, 60, 90, 120, 150, 180, 240].map(flags)).toEqual([[false, false], [true, true], [true, true], [false, true], [false, true], [false, true], [false, true], [false, true]]);
    expect([0, 1, 2, 3, 4, 5].map((a) => clockFirstWave(M, a))).toEqual([0, 0, 0, 1, 31, 61]); // 0: never reached
    expect([0, 1, 2, 3, 4, 5].map((a) => clockLastWave(M, a))).toEqual([0, 0, 0, 30, 60, Infinity]);
    for (let w = 1; w <= 300; w++) {
      const a = age(w);
      expect(w >= clockFirstWave(M, a) && w <= clockLastWave(M, a)).toBe(true);
      // on a clock that is not the machine game's, a wave is the same wave as on the classic clock except for
      // the age boss walking in behind the champions (X: the same ages, starting one age earlier)
      const X = { firstAge: 2, ageWaves: 60 } as const;
      const c = makeWave(w), x = makeWaveFor(w, X);
      expect(machineClock(X)).toBe(false);
      expect(x.ageBoss).toBe(w % 60 === 0);
      expect(x.spawns.filter((s) => s.ageBoss).length).toBe(w % 60 === 0 ? 1 : 0);
      expect(x.spawns.filter((s) => !s.ageBoss)).toEqual(c.spawns.filter((s) => !s.ageBoss));
      expect([x.theme, x.boss, x.dur, x.hpMul]).toEqual([c.theme, c.boss, c.dur, c.hpMul]);
      if (w % 60 === 0 || w % 30 !== 0) expect(x).toEqual(c); else expect(x.gold).toBeLessThan(c.gold);
      // the machine game's own clock (machine balance, config MACHINE): the same theme, kinds, timing and
      // champions; the wave's size, its cap and its kill gold are machine mode's own
      const m = makeWaveFor(w, M);
      expect(machineClock(M)).toBe(true);
      expect(m.ageBoss).toBe(w % 30 === 0);
      expect(m.spawns.filter((s) => s.ageBoss).length).toBe(w % 30 === 0 ? 1 : 0);
      expect([m.theme, m.boss, m.dur]).toEqual([c.theme, c.boss, c.dur]);
      expect(m.groups.map((g) => g.type)).toEqual(c.groups.map((g) => g.type));
      const champs = (d: typeof m): number => d.spawns.filter((s) => s.type === 'boss' && !s.ageBoss).length;
      expect(champs(m)).toBe(champs(c));
      expect(m.spawns.length).toBeLessThanOrEqual(c.spawns.length);
      expect(m.gold).toBeGreaterThan(0);
    }
    // toughness has no clock: the era of a wave, hpScale and armorScale are functions of the wave alone (tested
    // above); on this clock the world age and the toughness era step together (the machine game reads neither
    // for its enemies' health: config MACHINE)
    expect([age(30), age(31), toughEra(30), toughEra(31)]).toEqual([3, 4, 0, 1]);
    expect([age(60), age(61), toughEra(60), toughEra(61)]).toEqual([4, 5, 1, 2]);
  });

  test("a game on the machine game's clock: starts Industrial, its own enemies, advances after waves 30 and 60 only", () => {
    const A = CLOCK_MASTERY.ageWaves; // 30
    const r = recorder();
    const g = new Game({ seed: 4, fx: r.fx, sfx: r.sfx, clock: CLOCK_MASTERY });
    const classic = new Game({ seed: 4 });
    const w = g as unknown as { wave: number; lives: number; gold: number };
    w.lives = 1e9;
    expect(g.worldAge).toBe(3);
    expect(g.wavesToAdvance).toBe(A);
    expect(g.nextWave().theme).toBe(classic.nextWave().theme);
    // wave 1: Industrial units of the same kinds as today's wave 1, fewer of them (machine mode's first waves are
    // small), with machine mode's own health, armour and kill gold (config MACHINE; machine balance)
    (classic as unknown as { lives: number }).lives = 1e9;
    g.start(); classic.start();
    run(g, 12); run(classic, 12);
    expect(g.enemies.length).toBeGreaterThan(5);
    expect(g.enemies.length).toBeLessThan(classic.enemies.length);
    expect(new Set(g.enemies.map((e) => e.type))).toEqual(new Set(classic.enemies.map((e) => e.type)));
    for (const e of g.enemies) {
      const base = e.def.hp * machineHp(1) * (e.elite ? ENEMY_SPREAD.eliteHp : 1);
      expect(e.maxHp).toBeGreaterThanOrEqual(base * (1 - ENEMY_SPREAD.hp / 2) * 0.999);
      expect(e.maxHp).toBeLessThanOrEqual(base * (1 + ENEMY_SPREAD.hp / 2) * 1.001);
      expect(e.armor).toBeCloseTo(e.def.armor * machineArmor(1), 9);
      expect(e.gold).toBeCloseTo(e.def.gold * machineGold(1), 9);
    }
    expect(g.enemies.every((e) => e.age === 3)).toBe(true);
    expect(classic.enemies.every((e) => e.age === 0)).toBe(true);
    // wave 20 is an ordinary champion wave: no age boss, the world does not wait for it and stays Industrial
    const mid = new Game({ seed: 4, clock: CLOCK_MASTERY });
    const mw = mid as unknown as { wave: number; lives: number };
    mw.lives = 1e9; mw.wave = 19;
    mid.start();
    expect(mid.wave).toBe(20);
    expect(makeWaveFor(20, CLOCK_MASTERY).ageBoss).toBe(false);
    expect(mid.takeEvents().some((e) => e.kind === 'ageBoss')).toBe(false);
    expect(mid.wavesToAdvance).toBe(A - 20);
    let bosses = 0, champions = 0;
    for (let i = 0; i < 60 * 20; i++) { mid.step(1 / 60); for (const e of mid.enemies) { if (e.ageBoss) bosses++; else if (e.boss) champions++; } }
    expect(champions).toBeGreaterThan(0);
    expect(bosses).toBe(0);
    expect(mid.worldAge).toBe(3);
    expect(mid.wavesToAdvance).toBeGreaterThan(0); // no world advance is pending
    expect(mid.enemies.every((e) => e.age === 3)).toBe(true);
    // the age boss of the Industrial Age comes with wave 30; the world advances when that wave is resolved
    w.gold = 1e6;
    const t = g.build('shooter', 4, 3)!;
    expect(t.host!.frame).toBe(3); // a machine stands in the frame of the world age
    g.sell(t);
    const g2 = new Game({ seed: 4, fx: r.fx, sfx: r.sfx, clock: CLOCK_MASTERY });
    const w2 = g2 as unknown as { wave: number; lives: number; gold: number };
    w2.lives = 1e9; w2.wave = A - 2;
    g2.start(); // wave A - 1 out
    expect(g2.wavesToAdvance).toBe(1);
    g2.takeEvents();
    run(g2, 0.1);
    g2.callWave(); // wave A: the age boss
    expect(g2.wave).toBe(A);
    expect(g2.wavesToAdvance).toBe(0);
    expect(g2.takeEvents().some((e) => e.kind === 'ageBoss' && e.wave === A && e.age === 3)).toBe(true);
    let sawAgeBoss = false;
    for (let i = 0; i < 60 * 600 && g2.worldAge === 3; i++) {
      g2.step(1 / 60);
      for (const e of g2.enemies) if (e.ageBoss) { sawAgeBoss = true; expect(e.maxHp).toBeGreaterThan(AGE_BOSS.hp * 0.99 * e.def.hp * machineHp(A, true)); }
      if (g2.worldAge === 3) { expect(g2.wave).toBe(A); expect(g2.canCall).toBe(false); }
    }
    expect(sawAgeBoss).toBe(true);
    expect(g2.worldAge).toBe(4);
    expect(g2.wavesToAdvance).toBe(A);
    expect(r.calls.worldAge).toBe(1);
    expect(g2.takeEvents().some((e) => e.kind === 'worldAge' && e.age === 4 && e.wave === A)).toBe(true);
    w2.gold = 1e6;
    const t2 = g2.build('shooter', 4, 3)!;
    expect(t2.host!.frame).toBe(4);
    run(g2, 10);
    expect(g2.wave).toBe(A + 1);
    const e = g2.enemies.find((x) => x.wave === A + 1)!;
    expect(e.age).toBe(4);
    // Future from wave 2A + 1 (here: far past it): no further advance; machines follow into its frame
    w2.wave = 130;
    g2.callWave();
    run(g2, 0.1);
    expect(g2.wave).toBe(131);
    expect(g2.worldAge).toBe(5);
    expect(g2.wavesToAdvance).toBe(Infinity);
    expect(t2.host!.frame).toBe(5);
    // a run saved on this clock restores on it (the clock is the game's, not the save's)
    const h = Game.fromSave(JSON.parse(JSON.stringify(g2.snapshot())), { clock: CLOCK_MASTERY })!;
    expect(h).not.toBe(null);
    expect([h.wave, h.worldAge]).toEqual([130, 4]); // the snapshot is the run just before wave 131 was sent
    h.start();
    expect([h.wave, h.worldAge, h.wavesToAdvance]).toEqual([131, 5, Infinity]);
    expect(h.towerAt(4, 3)!.host!.frame).toBe(5);
    (h as unknown as { lives: number }).lives = 1e9;
    run(h, 8);
    expect(h.enemies.length).toBeGreaterThan(5);
    expect(h.enemies.every((x) => x.age === 5)).toBe(true);
  });
});

describe('shared statuses in the real game', () => {
  test('Exposed and Cracked change damage taken; F_DOT does not count against the hit cap', () => {
    const g = rich();
    const ctx = inn(g).ctx;
    const e = dummy(g, 'brute', 4.5, 2.5, 0, 30) as SimEnemy;
    e.armor = 10;
    e.hp = e.maxHp = 1e9;
    const hp = e.hp;
    inn(g).hurt(e, 100, null, 0);
    expect(hp - e.hp).toBeCloseTo(90, 6);
    St.crack(e, 1, 5, ctx);
    let h0 = e.hp;
    inn(g).hurt(e, 100, null, 0);
    expect(h0 - e.hp).toBeCloseTo(100, 6);
    St.expose(e, 0.3, 5, ctx);
    h0 = e.hp;
    inn(g).hurt(e, 100, null, 0);
    expect(h0 - e.hp).toBeCloseTo(130, 6);
    // Shatter: frozen and flagged takes x2
    St.freeze(e, ctx);
    e.boss = false;
    e.eflags |= EF_IN_SHATTER;
    h0 = e.hp;
    inn(g).hurt(e, 100, null, 0);
    expect(h0 - e.hp).toBeCloseTo(260, 6);
    ctx.beginShot(null as unknown as SimTower);
    for (let i = 0; i < 60; i++) inn(g).hurt(e, 1, null, F_DOT);
    expect(ctx.canHit()).toBe(true);
    for (let i = 0; i < 48; i++) inn(g).hurt(e, 1, null, 0);
    expect(ctx.canHit()).toBe(false);
  });

  test('burn ticks through armour; shields do not recharge while Cracked', () => {
    const g = rich();
    const ctx = inn(g).ctx;
    const e = dummy(g, 'brute', 4.5, 2.5, 0, 30) as SimEnemy;
    e.armor = 1e9;
    St.burn(e, 10, 10, null, ctx);
    const hp = e.hp;
    run(g, 1);
    expect(hp - e.hp).toBeCloseTo(10, 0);
    run(g, 2);
    expect(e.burn).toBe(0);
    const w = dummy(g, 'shield', 4.5, 2.5, 0, 30) as SimEnemy;
    w.shield = 0;
    St.crack(w, 0.5, 10, ctx);
    run(g, 5);
    expect(w.shield).toBe(0);
    run(g, 6);
    expect(w.shield).toBeGreaterThan(0);
  });

  test('shove respects the budget; Delirium walks back out of it; nothing at the live cap', () => {
    const g = rich();
    const ctx = inn(g).ctx;
    const e = dummy(g, 'mite', 4.5, 8.5, 0, 30) as SimEnemy;
    e.speed = 1;
    const d0 = e.d;
    expect(St.shove(e, 0.8, ctx)).toBeCloseTo(0.8, 6);
    expect(St.shove(e, 0.8, ctx)).toBe(0); // within 0.25 s
    e.stumbleUntil = g.time + 100;
    run(g, 5);
    expect(e.pushed).toBeCloseTo(St.PUSH_BUDGET_SMALL, 6);
    expect(e.d).toBeGreaterThan(d0 - St.PUSH_BUDGET_SMALL - 1e-6);
    expect(e.d).toBeGreaterThan(d0 - 2.01); // spent: walks on
    inn(g).full = true;
    const f = dummy(g, 'mite', 4.5, 8.5, 0, 30) as SimEnemy;
    expect(St.shove(f, 0.5, ctx)).toBe(0);
  });

  test('pool cap: never more than MAX_ZONES pools', () => {
    const g = rich();
    for (let c = 0; c < 10; c++) for (const r of [0, 3, 6, 9]) {
      const t = g.build('plague', c, r);
      if (t) g.upgrade(t, 1, 5);
    }
    givePerk(g, 'rate', 30);
    for (let i = 0; i < 300; i++) dummy(g, 'mite', 1 + (i % 8), 2.5, 0, 200).hp = 1e30;
    let max = 0;
    for (let i = 0; i < 600; i++) { g.step(1 / 60); max = Math.max(max, g.zones.filter((z) => z.kind === 'pool').length); }
    expect(max).toBeLessThanOrEqual(MAX_ZONES);
    expect(g.enemies.length).toBeLessThanOrEqual(HARD_CAP);
  });

  test('kill hooks still run for F_NOHOOK kills; toll map multiplies kill gold (cap x4)', () => {
    const g = rich({}, 1e6); // small enough that a few gold are exact in floating point
    const ctx = inn(g).ctx;
    const e = dummy(g, 'mite', 4.5, 2.5, 0, 1) as SimEnemy;
    const ti = Math.floor(e.y) * 10 + Math.floor(e.x);
    (ctx.toll as Float32Array)[ti] = 3;
    St.gild(e, 1, 10, ctx);
    const gold = g.gold;
    inn(g).hurt(e, 1e9, null, F_NOHOOK);
    expect(g.gold - gold).toBeCloseTo(e.gold * 4, 6);
  });
});

describe('thickest targeting', () => {
  test('aims at the tile with the most enemies', () => {
    const g = rich();
    const t = g.build('bombard', 4, 3)!;
    g.setMode(t, 'thickest');
    const lone = dummy(g, 'mite', 5.5, 2.5, 0, 30); // furthest along: 'first' would take it
    const pack = [0, 1, 2, 3].map(() => dummy(g, 'mite', 3.5, 2.5, 0, 30));
    g.step(1 / 60);
    const s = g.shells[0];
    expect(Math.floor(s.x1)).toBe(3);
    expect(lone.hp).toBe(lone.maxHp);
    void pack;
  });
});

describe('power bands (late families built with their skipped ages)', () => {
  test('a Storm is built in the Industrial Age with the levels and power of three age steps, priced to match', () => {
    const g = rich();
    const s = g.build('storm', 4, 3)!;
    expect(s.age).toBe(3);
    expect(s.lv).toEqual([9, 3, 3]);
    expect(s.spent).toBeGreaterThan(TOWERS.storm.cost * 20);
    // same age, same levels: a Storm and a Bombard differ only by base stats, not by age steps taken
    const b = g.build('bombard', 5, 3)!;
    for (;;) { g.upgrade(b, 0, 3); g.upgrade(b, 1, 1); g.upgrade(b, 2, 1); if (b.age >= 3) break; g.advance(b, null); }
    g.upgrade(s, 0, 3); g.upgrade(s, 1, 1); g.upgrade(s, 2, 1);
    expect(b.lv).toEqual([12, 4, 4]);
    expect(s.lv).toEqual([12, 4, 4]);
    const ratio = (x: Tower) => x.s.dmg / TOWERS[x.type].base.dmg;
    expect(ratio(s) / ratio(b)).toBeGreaterThan(0.5);
    expect(ratio(s) / ratio(b)).toBeLessThan(2);
  });
});

describe('permanent upgrades worth ages', () => {
  test('Heirloom: every age step costs 4% less per level; Overdrive compounds', () => {
    const a = new Game({ seed: 1 }), b = new Game({ seed: 1, meta: { heirloom: 5, dmg: 10 } });
    for (const g of [a, b]) setGold(g, 1e9);
    const ta = a.build('shooter', 4, 3)!, tb = b.build('shooter', 4, 3)!;
    for (const [g, t] of [[a, ta], [b, tb]] as const) { g.upgrade(t, 0, 5); }
    expect(b.advanceQuote(tb).cost).toBe(Math.round(Math.round(ADVANCE_BASE.shooter) * 0.96 ** 5));
    expect(tb.s.dmg / ta.s.dmg).toBeCloseTo(META_STEP.dmg ** 10, 6);
    a.advance(ta, 0); b.advance(tb, 0);
    a.upgrade(ta, 0, 5); b.upgrade(tb, 0, 5);
    expect(b.advanceQuote(tb).cost / a.advanceQuote(ta).cost).toBeCloseTo(0.96 ** 5, 2);
  });
});

describe('scenery plots', () => {
  test('the three Greenwood plots can never be built on; 88 tiles stay buildable (101 off the lane - 13)', () => {
    const g = rich();
    for (const [c, r] of SCENERY_TILES) {
      expect(g.canBuild(c, r)).toBe(false);
      expect(g.build('shooter', c, r)).toBeNull();
    }
    expect(SCENERY_TILES.length).toBe(13);
    let n = 0;
    for (let r = 0; r < 14; r++) for (let c = 0; c < 10; c++) if (g.canBuild(c, r)) n++;
    expect(n).toBe(88);
  });
});

describe('sounds of many deaths', () => {
  test('a step with many kills requests the mass-kill sound once; a step with few does not', () => {
    const r = recorder();
    const g = new Game({ seed: 3, fx: r.fx, sfx: r.sfx });
    const kill = (n: number) => {
      for (let i = 0; i < n; i++) { const e = dummy(g, 'mite', 3, 2) as SimEnemy; inn(g).hurt(e, 1e9, null, F_NOHOOK); }
      r.sounds.length = 0;
      g.step(1 / 60);
      return r.sounds.filter((s) => s.startsWith('mass_kill')).length;
    };
    expect(kill(MASS_KILL_MIN - 1)).toBe(0);
    expect(kill(MASS_KILL_MIN)).toBe(1);
    expect(kill(200)).toBe(1);
    expect(kill(0)).toBe(0);
  });
});

describe('caps of the second balance pass', () => {
  type PQ = { processQueue(): void; bucket(): void };
  test('no stack of received boosts multiplies a hit by more than BOOST_CAP, live boosts included', () => {
    const g = rich();
    const t = g.build('shooter', 4, 3)! as SimTower;
    const e = dummy(g, 'brute', 3, 2, 0, 1) as SimEnemy;
    e.hp = e.maxHp = 1e12; e.armor = 0;
    t.dynDmgIn = 50; // e.g. Crescendo or Hold the Line on top of a Champion
    const taken = inn(g).hurt(e, t.s.dmg, t, F_NOHOOK);
    expect(taken).toBeCloseTo(BOOST_CAP * t.s.dmg, 6);
    expect(ownHit(t)).toBeCloseTo(BOOST_CAP * t.s.dmg, 6);
  });
  test('Chain Reaction: an exploding enemy hits its neighbours for at most PCT_HIT_MUL x the killer\'s own hit', () => {
    const g = rich();
    givePerk(g, 'boom', 3);
    const t = g.build('shooter', 4, 3)! as SimTower;
    const a = dummy(g, 'mite', 3, 2, 0, 120) as SimEnemy, b = dummy(g, 'mite', 3, 2, 0, 120) as SimEnemy;
    b.armor = 0;
    const hp0 = b.hp;
    expect(0.24 * a.maxHp).toBeGreaterThan(PCT_HIT_MUL * ownHit(t)); // the cap is what binds here
    inn(g).hurt(a, a.hp * 2, t, F_NOHOOK);
    expect(a.alive).toBe(false);
    (g as unknown as PQ).bucket();
    (g as unknown as PQ).processQueue();
    const lost = hp0 - b.hp;
    expect(lost).toBeGreaterThan(0);
    expect(lost).toBeLessThanOrEqual(PCT_HIT_MUL * ownHit(t) * (1 + 1e-9));
  });
  test('Culling takes at most PCT_HIT_MUL x the hitting tower\'s own hit; weak enemies still die', () => {
    const g = rich();
    givePerk(g, 'execute', 5); // below 30% health
    const t = g.build('shooter', 4, 3)! as SimTower;
    const tough = dummy(g, 'mite', 3, 2, 0, 120) as SimEnemy;
    tough.armor = 0; tough.hp = tough.maxHp * 0.2;
    inn(g).hurt(tough, 1, t, F_NOHOOK);
    expect(tough.alive).toBe(true);
    const weak = dummy(g, 'mite', 3, 2, 0, 1) as SimEnemy;
    weak.hp = weak.maxHp * 0.2;
    inn(g).hurt(weak, 0.01, t, F_NOHOOK);
    expect(weak.alive).toBe(false);
  });
  test('ctx.pctHurt lands min(share x max health, PCT_HIT_MUL x own hit)', () => {
    const g = rich();
    const t = g.build('shooter', 4, 3)! as SimTower;
    const e = dummy(g, 'brute', 3, 2, 0, 120) as SimEnemy;
    e.armor = 0; e.shield = 0; e.maxShield = 0;
    t.dynDmg = 2; // a dynamic multiplier must not be applied twice
    const hp0 = e.hp;
    inn(g).ctx.pctHurt(e, 0.5, t, F_NOHOOK);
    expect(hp0 - e.hp).toBeCloseTo(Math.min(0.5 * e.maxHp, PCT_HIT_MUL * ownHit(t)), 3);
  });
});

describe('player-facing names', () => {
  test('no player-facing string names a tower of another game ("Tesla")', async () => {
    const { TIERS, FAMILY_ABILITIES } = await import('../src/data/abilities');
    const { FORMS } = await import('../src/data/ages');
    const { PERKS, META } = await import('../src/config');
    const texts: string[] = [];
    for (const t of Object.values(TIERS)) texts.push(t.name, t.line, t.rule, t.cardNumbers ?? '', t.tradeoff ?? '');
    for (const f of Object.values(FAMILY_ABILITIES)) texts.push(f.name, f.summary, ...f.pickPoints, ...f.dreamBuilds.map((d) => d.name + d.picture), ...f.paths.map((p) => p.name + p.identity));
    for (const f of Object.values(FORMS)) texts.push(f.name);
    for (const t of Object.values(TOWERS)) texts.push(t.name, t.blurb, t.role);
    for (const p of PERKS) texts.push(p.name, p.desc);
    for (const m of META) texts.push(m.name, m.desc);
    expect(texts.filter((s) => /tesla/i.test(s))).toEqual([]);
  });
});

describe('champion boost cap (third pass)', () => {
  test('a Rally champion may receive up to BOOST_CAP_CHAMPION, every other tower BOOST_CAP', () => {
    const g = rich();
    const r = g.build('rally', 4, 3)!;
    while (r.pendingPicks > 0) g.pick(r, 1);
    advanceTo(g, r, 5, () => 1); // Banner path: Champion, Mentor, Spotter, Hold the Line, Ascend
    g.upgrade(r, 0, 150); // enough Power that Champion x Mentor x Ascend passes the champion cap with any data
    const s = g.build('shooter', 5, 3)! as SimTower;
    const base = (() => { const x = rich(); return x.build('shooter', 5, 3)!.s.dmg; })();
    expect(g.makeChampion(r, s.id)).toBe(true);
    for (let i = 0; i < 30; i++) g.step(1 / 60);
    expect(s.s.dmg / base).toBeCloseTo(BOOST_CAP_CHAMPION, 6); // Champion x Mentor x Ascend is far above it
    expect(BOOST_CAP_CHAMPION).toBeGreaterThan(BOOST_CAP);
  });
});

describe('UI requests of the third pass', () => {
  test('changeOffer: exact cards for changing the last pick; the current path is kept', () => {
    const g = rich();
    const t = g.build('shooter', 4, 3)!;
    fill5(g, t);
    expect(g.advance(t, 0)).toBe(true);
    expect(g.canChangePick(t)).toBe(true);
    const snap = JSON.stringify({ s: t.s, p: t.paths });
    const cards = g.changeOffer(t);
    expect(JSON.stringify({ s: t.s, p: t.paths })).toBe(snap); // nothing changed
    expect(cards.map((c) => c.kept)).toEqual([true, false, false]);
    expect(cards[0].after.rate).toBeCloseTo(t.s.rate, 9);
    expect(cards[1].tierId).toBe('shooter.hailstorm.1');
    g.changePick(t, 1);
    expect(t.s.rate).toBeCloseTo(cards[1].after.rate, 9);
    expect(t.s.range).toBeCloseTo(cards[1].after.range, 9);
    const fresh = rich();
    const u = fresh.build('shooter', 4, 3)!;
    expect(fresh.changeOffer(u)).toEqual([]); // no pick to change
  });
  test('a Treasury without tiers records its payouts for the panel', () => {
    const g = rich();
    const t = g.build('treasury', 0, 6)!;
    g.start();
    for (let i = 0; i < 60 * 12; i++) g.step(1 / 60);
    const v = g.familyView(t).treasury!;
    expect(v.total.payouts).toBeGreaterThan(0);
    expect(v.last.gold).toBeGreaterThan(0);
    expect(v.total.gold).toBeGreaterThanOrEqual(v.last.gold);
  });
});
