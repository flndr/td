// The Enemies page's data layer (src/site/enemies/data.ts) against the real game: a Game on the machine game's
// clock (CLOCK_MASTERY) sends real waves and every enemy it spawns must match what the page says. No number of
// the balance and no age length is written here.
import { describe, expect, test } from 'bun:test';
import { Game } from '../src/game';
import { ENEMIES, UNLOCK_AT } from '../src/config';
import { AGE_BOSS, AGE_IDS, CLOCK_MASTERY, FUTURE, clockAgeOfWave, clockFirstWave } from '../src/data/ages';
import type { Enemy, WaveDef } from '../src/types';
import {
  CLOCK, FIRST_AGE, KIND_IDS, MAX_WAVE, ORDINARY, ageOfWave, firstWaveOfAge, lastWaveOfAge, shownAge, ageBossWaves, ageLength, ageSpans, spanOf, bossSlowShare, championsIn, curve, kindOfSpawn, kindStats,
  makeHash, nextAgeBossWave, nextChampionWave, parseHash, waveInAge, waveInfo, type KindId,
} from '../src/site/enemies/data';

type Internals = { wave: number; lives: number; maxLives: number; enemies: Enemy[]; runs: { i: number; def: WaveDef }[] };
const X = (g: Game) => g as unknown as Internals;

/** Every enemy a real Game spawns when it sends wave w (taken off the board as it appears). */
function sendWave(w: number, seed = 7): Enemy[] {
  const g = new Game({ seed, clock: CLOCK });
  const x = X(g);
  x.lives = x.maxLives = 1e12;
  x.wave = w - 1;
  g.start();
  const run = x.runs[0];
  const out: Enemy[] = [];
  for (let steps = 0; run.i < run.def.spawns.length && steps < 60 * 600; steps++) {
    g.step(1 / 60);
    out.push(...x.enemies);
    x.enemies.length = 0;
  }
  return out;
}

const close = (a: number, b: number, rel = 1e-9) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(a), Math.abs(b));

/** Three waves chosen from the data, not from numbers: the most varied ordinary wave of the first age, the
 *  first age-boss wave, and a late wave in the Future age. */
function pickWaves(): number[] {
  const firstBoss = nextAgeBossWave(1);
  let varied = 1, best = -1;
  for (let w = 1; w < firstBoss; w++) {
    const n = waveInfo(w).groups.length;
    if (championsIn(w) === 0 && n >= best) { best = n; varied = w; }
  }
  const future = firstWaveOfAge(FUTURE);
  const late = Math.min(MAX_WAVE, future + 7);
  return [varied, firstBoss, late];
}

describe('enemies page: numbers match what the game spawns', () => {
  for (const w of pickWaves()) {
    test(`wave ${w}`, () => {
      const spawned = sendWave(w);
      const info = waveInfo(w);
      expect(spawned.length).toBe(info.count);
      // counts per kind
      const counts = new Map<KindId, number>();
      for (const e of spawned) {
        const k = kindOfSpawn(e.type, e.ageBoss);
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
      expect(Object.fromEntries(counts)).toEqual(Object.fromEntries(info.groups.map((g) => [g.kind, g.count])));
      expect(counts.get('champion') ?? 0).toBe(info.champions);
      expect(counts.has('ageboss')).toBe(info.ageBoss);
      for (const g of info.groups) expect(g.packs.reduce((a, b) => a + b, 0)).toBe(g.count);
      // every enemy inside the ranges the page shows
      let hpSum = 0;
      for (const e of spawned) {
        const k = kindOfSpawn(e.type, e.ageBoss);
        const s = kindStats(k, w);
        expect(s.wave).toBe(w);
        expect(e.age).toBe(s.age);
        if (e.boss) {
          expect(close(e.maxHp, s.hp)).toBe(true);
          expect(close(e.speed, s.speed)).toBe(true);
        } else {
          const plain = e.maxHp >= s.hpLo * (1 - 1e-9) && e.maxHp <= s.hpHi * (1 + 1e-9);
          const elite = e.maxHp >= s.eliteLo * (1 - 1e-9) && e.maxHp <= s.eliteHi * (1 + 1e-9);
          expect(plain || elite).toBe(true);
          expect(e.speed).toBeGreaterThanOrEqual(s.speedLo * (1 - 1e-9));
          expect(e.speed).toBeLessThanOrEqual(s.speedHi * (1 + 1e-9));
        }
        expect(close(e.maxShield / e.maxHp, s.shieldShare)).toBe(true);
        expect(close(e.armor, s.armor)).toBe(true);
        expect(close(e.gold, s.gold)).toBe(true);
        hpSum += e.maxHp + e.maxShield;
      }
      // total health: the page's average, without the basics splitters release (they come only on death)
      const released = info.groups.reduce((a, g) => { const s = kindStats(g.kind, w); return a + g.count * s.split * s.splitHp; }, 0);
      const expected = info.totalHp - released;
      expect(Math.abs(hpSum - expected) / expected).toBeLessThan(0.25);
      // kill gold of the wave is the game's own figure
      expect(close(info.gold, spawned.reduce((a, e) => a + e.gold + e.def.split * kindStats('mite', w).gold, 0), 1e-6)).toBe(true);
    });
  }
});

describe('enemies page: leak costs', () => {
  const w = nextAgeBossWave(1);
  for (const k of KIND_IDS) {
    test(k, () => {
      const g = new Game({ seed: 3, clock: CLOCK });
      const x = X(g);
      x.lives = x.maxLives = 1e6;
      const e = g.spawnAt(ENEMIES[k === 'champion' || k === 'ageboss' ? 'boss' : k].id, g.path.len - 0.05, 0, w);
      if (k === 'ageboss') (e as unknown as { ageBoss: boolean }).ageBoss = true;
      for (let i = 0; i < 600 && e.alive; i++) g.step(1 / 60);
      expect(e.alive).toBe(false);
      expect(1e6 - x.lives).toBe(kindStats(k, w).lives);
    });
  }
  test('age boss costs AGE_BOSS.lives times a champion', () => {
    expect(kindStats('ageboss', 1).lives).toBe(kindStats('champion', 1).lives * AGE_BOSS.lives);
  });
});

describe('enemies page: kinds', () => {
  test('nine kinds; champion and age boss numbers are for the next wave that has one', () => {
    expect(KIND_IDS.length).toBe(9);
    for (const w of [1, 17, 61, 150, MAX_WAVE]) {
      const c = kindStats('champion', w);
      expect(c.wave).toBeGreaterThanOrEqual(w);
      expect(championsIn(c.wave)).toBeGreaterThan(0);
      const b = kindStats('ageboss', w);
      expect(b.wave).toBeGreaterThanOrEqual(w);
      expect(ageOfWave(b.wave)).toBe(ageOfWave(w));
      expect(waveInfo(Math.min(MAX_WAVE, b.wave)).ageBoss || b.wave > MAX_WAVE).toBe(true);
    }
    expect(nextChampionWave(1)).toBe(waveInfo(nextChampionWave(1)).w);
  });
  test('ordinary kinds unlock as the game says and carry a spread; bosses do not', () => {
    for (const k of ORDINARY) {
      const t = k as keyof typeof UNLOCK_AT;
      const s = kindStats(k, 1);
      expect(s.firstWave).toBe(UNLOCK_AT[t] ?? 1);
      expect(s.possible).toBe((UNLOCK_AT[t] ?? 1) <= 1);
      expect(s.hpLo).toBeLessThan(s.hpHi);
      expect(s.eliteLo).toBeGreaterThan(s.hpLo);
      expect(s.eliteChance).toBeGreaterThan(0);
    }
    for (const k of ['champion', 'ageboss'] as KindId[]) {
      const s = kindStats(k, 1);
      expect(s.hpLo).toBe(s.hpHi);
      expect(s.eliteChance).toBe(0);
    }
  });
  test('a slow on a boss works at a share between 0 and 1', () => {
    const v = bossSlowShare();
    expect(v).toBeGreaterThan(0);
    expect(v).toBeLessThanOrEqual(1);
  });
});

describe('enemies page: the machine game\'s clock', () => {
  test('the page runs on CLOCK_MASTERY: its first age, its age length, three ages, Future last', () => {
    expect(CLOCK).toBe(CLOCK_MASTERY);
    const spans = ageSpans();
    expect(spans.map((s): number => s.ix)).toEqual(Array.from({ length: FUTURE - CLOCK_MASTERY.firstAge + 1 }, (_, i) => CLOCK_MASTERY.firstAge + i));
    expect(spans[spans.length - 1].final).toBe(true);
    for (const s of spans) {
      expect(s.first).toBe(clockFirstWave(CLOCK_MASTERY, s.ix));
      if (!s.final) expect(s.last - s.first + 1).toBe(CLOCK_MASTERY.ageWaves);
      for (const w of [s.first, s.last]) expect(clockAgeOfWave(CLOCK_MASTERY, w)).toBe(s.ix);
    }
    // the age bosses: the last wave of each age, then every ageWaves in the Future
    expect(ageBossWaves()[0]).toBe(CLOCK_MASTERY.ageWaves);
    expect(MAX_WAVE).toBeGreaterThan(firstWaveOfAge(FUTURE));
  });
  test('a machine-clock game spawns what the page says on an age-boss wave of the second age', () => {
    const w = ageBossWaves()[1];
    const spawned = sendWave(w);
    expect(spawned.length).toBe(waveInfo(w).count);
    const boss = spawned.find((e) => e.ageBoss);
    expect(boss).toBeDefined();
    expect(close(boss!.maxHp, kindStats('ageboss', w).hp)).toBe(true);
    expect(boss!.age).toBe(ageOfWave(w));
  });
});

describe('enemies page: waves, curve, ages, links', () => {
  test('curve covers every wave with finite positive values', () => {
    const c = curve();
    expect(c.length).toBe(MAX_WAVE);
    for (const p of c) {
      expect(Number.isFinite(p.total) && p.total > 0).toBe(true);
      expect(Number.isFinite(p.basic) && p.basic > 0).toBe(true);
      expect(p.age).toBe(ageOfWave(p.w));
    }
  });
  test('age spans and boss waves', () => {
    const spans = ageSpans();
    expect(spans[0].first).toBe(1);
    expect(spans[spans.length - 1].last).toBe(MAX_WAVE);
    for (const s of spans) for (const w of [s.first, s.last]) expect(ageOfWave(w)).toBe(s.ix);
    for (const w of ageBossWaves()) expect(waveInfo(w).ageBoss).toBe(true);
    expect(spans[0].ix).toBe(FIRST_AGE);
    for (let i = 1; i < spans.length; i++) { expect(spans[i].ix - spans[i - 1].ix).toBe(1); expect(spans[i].first).toBe(spans[i - 1].last + 1); }
    for (const s of spans) {
      expect(s.first).toBe(firstWaveOfAge(s.ix));
      expect(s.final).toBe(!Number.isFinite(lastWaveOfAge(s.ix)));
      expect(ageLength(s.ix)).toBe(s.final ? null : lastWaveOfAge(s.ix) - firstWaveOfAge(s.ix) + 1);
      expect(spanOf(s.ix)).toBe(s);
    }
    // switching ages keeps the place inside the age
    const a = spans[0], b = spans[Math.min(1, spans.length - 1)];
    expect(waveInAge(b.ix, a.first + 4)).toBe(Math.min(b.last, b.first + 4));
    expect(waveInAge(a.ix, a.first + 4)).toBe(a.first + 4);
    // an age the clock never reaches maps to the nearest one it does
    if (FIRST_AGE > 0) expect(spanOf(0)).toBe(spans[0]);
  });
  test('the age boss of a world-advancing wave advances the world', () => {
    const w = nextAgeBossWave(1);
    expect(waveInfo(w).advancesWorld).toBe(ageOfWave(w + 1) > ageOfWave(w));
  });
  test('deep links', () => {
    expect(parseHash('#wave=60')).toEqual({ wave: 60 });
    expect(parseHash('#modern/brute')).toEqual({ age: 'modern', kind: 'brute' });
    expect(parseHash('#modern/brute&wave=45')).toEqual({ age: 'modern', kind: 'brute', wave: 45 });
    expect(parseHash('#future/boss')).toEqual({ age: 'future', kind: 'ageboss' });
    expect(parseHash('#waves&wave=999')).toEqual({ section: 'waves', wave: MAX_WAVE });
    expect(parseHash('#nonsense')).toEqual({});
    const h = makeHash({ age: 'modern', kind: 'healer', wave: 44 });
    expect(parseHash(h)).toEqual({ age: 'modern', kind: 'healer', wave: 44 });
    expect(parseHash(makeHash({ wave: 12 }))).toEqual({ wave: 12 });
  });
  test('old links to ages the machine game never reaches open the nearest age it shows', () => {
    const first = AGE_IDS[FIRST_AGE];
    for (const old of AGE_IDS.slice(0, FIRST_AGE)) {
      expect(shownAge(old)).toBe(first);
      expect(parseHash(`#${old}/brute&wave=75`)).toEqual({ age: first, kind: 'brute', wave: 75 });
      expect(parseHash(`#${old}`)).toEqual({ age: first });
    }
    for (const s of ageSpans()) expect(shownAge(s.id)).toBe(s.id);
  });
});
