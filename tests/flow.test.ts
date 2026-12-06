import { describe, expect, test } from 'bun:test';
import { Game } from '../src/game';
import { CALL_BONUS, CLEAR_BONUS, PERKS, RARITY, WAVE_GAP, makeWave, xpNeed } from '../src/config';
import type { GameApi } from '../src/types';
import { mixedBot, shooterOnlyBot, rusherBot, type Bot } from '../scripts/bots';
import { givePerk, recorder, rich, run, setGold } from './helpers';

function play(g: GameApi, bot: Bot, maxWave: number, check?: () => void): void {
  let next = 0;
  bot.act(g);
  while (!g.over && g.wave < maxWave && g.time < maxWave * 40) {
    if (g.pendingPerks > 0 || g.time >= next) { bot.act(g); next = g.time + 0.5; check?.(); }
    g.step(1 / 60);
  }
}

describe('wave timer', () => {
  test('start sends wave 1 and sets the countdown to last spawn + gap', () => {
    const r = recorder();
    const g = new Game({ seed: 3, sfx: r.sfx });
    expect(g.nextWave().w).toBe(1);
    g.start();
    expect(g.started).toBe(true);
    expect(g.wave).toBe(1);
    expect(r.sounds).toContain('wave');
    const w1 = makeWave(1);
    expect(g.nextWaveIn).toBeCloseTo(w1.spawns[w1.spawns.length - 1].t + WAVE_GAP, 6);
    expect(g.nextWave().w).toBe(2);
  });

  test('the next wave goes out by itself when the countdown ends, board cleared or not', () => {
    const g = new Game({ seed: 3 });
    g.start();
    const t = g.nextWaveIn;
    run(g, t - 0.1);
    expect(g.wave).toBe(1);
    expect(g.enemies.length).toBeGreaterThan(0);
    run(g, 0.2);
    expect(g.wave).toBe(2);
  });

  test('early call pays ~35% of the wave gold at full countdown, shrinking to nothing', () => {
    const r = recorder();
    const g = new Game({ seed: 3, fx: r.fx, sfx: r.sfx });
    expect(g.callBonus()).toBe(0); // not started
    g.start();
    const full = g.callBonus();
    expect(full).toBe(Math.round(makeWave(2).gold * CALL_BONUS));
    const t = g.nextWaveIn;
    run(g, t / 2);
    const half = g.callBonus();
    expect(half).toBeLessThan(full);
    expect(half).toBeGreaterThanOrEqual(Math.floor(full / 2) - 1);
    const gold = g.gold;
    const paid = g.callWave();
    expect(paid).toBe(half);
    expect(g.gold).toBeCloseTo(gold + paid, 6);
    expect(g.wave).toBe(2);
    expect(r.sounds).toContain('bonus');
    expect(r.texts.some((x) => x.kind === 'gold')).toBe(true);
    run(g, g.nextWaveIn - 1 / 60);
    expect(g.callBonus()).toBeLessThanOrEqual(1);
  });

  test('calling early is refused while two waves are still spawning', () => {
    const g = new Game({ seed: 3 });
    g.start();
    expect(g.canCall).toBe(true);
    g.callWave();
    expect(g.wave).toBe(2);
    expect(g.canCall).toBe(false);
    expect(g.callBonus()).toBe(0);
    expect(g.callWave()).toBe(0);
    expect(g.wave).toBe(2);
  });

  test('a cleared wave pays a small bonus plus Interest', () => {
    for (const interest of [0, 2]) {
      const g = rich({}, 0);
      if (interest) givePerk(g, 'interest', interest);
      // a wall of Marksmen so wave 1 dies quickly
      for (const [c, r] of [[0, 3], [3, 3], [6, 3], [0, 6], [3, 6], [6, 6]]) {
        setGold(g, 1e6);
        g.build('marksman', c, r);
      }
      setGold(g, 1000);
      g.start();
      const w1 = makeWave(1);
      let killGold = 0;
      const fx = g as unknown as { fx: { death(e: { gold: number }): void } };
      const old = fx.fx.death;
      fx.fx.death = (e) => { killGold += e.gold; old(e); };
      (g as unknown as { nextWaveIn: number }).nextWaveIn = 1e9; // keep wave 2 away
      run(g, w1.spawns[w1.spawns.length - 1].t + 12);
      expect(g.stats.kills).toBe(w1.spawns.length);
      const bonus = g.gold - 1000 - killGold;
      const base = w1.gold * CLEAR_BONUS;
      const want = Math.round(base + (interest ? Math.min(0.03 * interest * (1000 + killGold), Math.max(100, 2 * w1.gold)) : 0));
      // interest is computed on the gold held at the moment of the clear (all kill gold already in)
      expect(Math.abs(bonus - want)).toBeLessThanOrEqual(1);
    }
  });
});

describe('levels and perks', () => {
  test('xp levels you up, queues a perk pick and plays a sound', () => {
    const r = recorder();
    const g = rich({ sfx: r.sfx });
    expect(g.level).toBe(1);
    expect(g.xpNext).toBe(xpNeed(1));
    (g as unknown as { addXp(v: number): void }).addXp(xpNeed(1) + xpNeed(2) + 1);
    expect(g.level).toBe(3);
    expect(g.pendingPerks).toBe(2);
    expect(g.xpNext).toBe(xpNeed(3));
    expect(g.xp).toBeCloseTo(1, 6);
    expect(r.sounds.filter((s) => s === 'levelup').length).toBe(2);
  });

  test('three distinct choices, stable until picked, respecting needs and max', () => {
    const g = rich();
    (g as unknown as { addXp(v: number): void }).addXp(xpNeed(1));
    const a = g.perkChoices();
    expect(a.length).toBe(3);
    expect(new Set(a.map((p) => p.id)).size).toBe(3);
    expect(g.perkChoices()).toBe(a);
    run(g, 1);
    expect(g.perkChoices().map((p) => p.id)).toEqual(a.map((p) => p.id));
    for (const p of a) expect(p.needs).toBeUndefined(); // no towers owned
    g.pickPerk('not-offered');
    expect(g.pendingPerks).toBe(1);
    g.pickPerk(a[1].id);
    expect(g.pendingPerks).toBe(0);
    expect(g.perks.get(a[1].id)).toBe(1);
    expect(g.perkChoices()).toEqual([]);
  });

  test('perks at max are no longer offered; tower perks appear once the tower is owned', () => {
    const g = rich();
    for (const p of PERKS) if (p.max) givePerk(g, p.id, p.max);
    g.build('shooter', 4, 3);
    const seen = new Set<string>();
    const x = g as unknown as { addXp(v: number): void };
    for (let i = 0; i < 40; i++) {
      x.addXp(g.xpNext);
      for (const p of g.perkChoices()) seen.add(p.id);
      g.pickPerk(g.perkChoices()[0].id);
    }
    for (const p of PERKS) if (p.max && p.id !== 'shooter') expect(seen.has(p.id)).toBe(false);
    expect([...seen].some((id) => PERKS.find((p) => p.id === id)!.needs === 'bombard')).toBe(false);
    expect(RARITY.length).toBe(3);
  });

  test('the first level-up comes during the first three waves', () => {
    const g = new Game({ seed: 11 });
    play(g, mixedBot(), 3);
    let lvWave = 0;
    const h = new Game({ seed: 11 });
    const bot = mixedBot();
    let next = 0;
    bot.act(h);
    while (!lvWave && h.time < 120) {
      if (h.pendingPerks > 0 || h.time >= next) { bot.act(h); next = h.time + 0.5; }
      h.step(1 / 60);
      if (h.level > 1) lvWave = h.wave;
    }
    expect(lvWave).toBeGreaterThanOrEqual(1);
    expect(lvWave).toBeLessThanOrEqual(3);
  });
});

describe('game over', () => {
  test('leaks cost lives; at 0 the game ends and step does nothing', () => {
    const r = recorder();
    const g = new Game({ seed: 5, fx: r.fx, sfx: r.sfx });
    g.start();
    let guard = 0;
    while (!g.over && guard++ < 60 * 600) g.step(1 / 60);
    expect(g.over).toBe(true);
    expect(g.lives).toBe(0);
    expect(r.calls.leak).toBeGreaterThan(0);
    expect(r.sounds).toContain('leak');
    expect(r.sounds.filter((s) => s === 'gameover').length).toBe(1);
    expect(g.stats.leaked).toBeGreaterThan(0);
    const snap = JSON.stringify({ t: g.time, e: g.enemies.length, w: g.wave, gold: g.gold });
    run(g, 5);
    expect(JSON.stringify({ t: g.time, e: g.enemies.length, w: g.wave, gold: g.gold })).toBe(snap);
    expect(g.canCall).toBe(false);
  });
});

describe('determinism and long runs', () => {
  test('the same seed gives the same run; another seed differs', () => {
    const sig = (seed: number) => {
      const g = new Game({ seed });
      play(g, mixedBot(), 25);
      return JSON.stringify({ w: g.wave, k: g.stats.kills, gold: g.gold, xp: g.xp, lv: g.level, perks: [...g.perks], dealt: g.stats.dealt });
    };
    expect(sig(77)).toBe(sig(77));
    expect(sig(77)).not.toBe(sig(78));
  });

  test('long bot runs never produce NaN or negative gold', () => {
    for (const [bot, seed] of [[mixedBot(), 1], [shooterOnlyBot(2), 2], [rusherBot(), 3]] as const) {
      const g = new Game({ seed, meta: seed === 1 ? { dmg: 30, gold: 20, start: 20, xp: 15, lives: 10, crit: 10 } : {} });
      let bad = '';
      play(g, bot, 90, () => {
        if (!(g.gold >= 0) || !Number.isFinite(g.gold)) bad = 'gold ' + g.gold;
        if (!Number.isFinite(g.xp) || !Number.isFinite(g.stats.dealt)) bad = 'xp/dealt';
        for (const e of g.enemies) if (!Number.isFinite(e.hp) || !Number.isFinite(e.x) || !Number.isFinite(e.y)) bad = 'enemy ' + e.type;
        for (const t of g.towers) if (!Number.isFinite(t.s.dmg) || !Number.isFinite(t.angle)) bad = 'tower ' + t.type;
      });
      expect(bad).toBe('');
      expect(g.wave).toBeGreaterThan(10); // nobody sensible loses before wave 10 (a board left alone falls at 10-14)
      expect(g.enemies.length).toBeLessThanOrEqual(460);
    }
  }, 120000);
});
