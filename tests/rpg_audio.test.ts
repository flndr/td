// The game's sound (src/rpg/audio): everything that can be checked without hearing it. The director runs over a
// recording backend with a hand-driven clock; the fight is the real one (createTestFight). The rendered buffers
// are measured (loudness, peak) so that the balance between the sounds is held by numbers.
import { beforeEach, describe, expect, test } from 'bun:test';
import { WEAPON_IDS, type WeaponId } from '../src/rpg/contract';
import { createSound } from '../src/rpg/audio';
import { BED_FIELD, BED_GATLING, BED_HUM, Director, GLOBAL_VOICES, type Backend } from '../src/rpg/audio/director';
import { loudness, peakOf, dB } from '../src/rpg/audio/measure';
import { PREFS_KEY } from '../src/rpg/audio/prefs';
import { ID, RAIL_WHINE_SECONDS, renderSound, SHARES, SOUND_NAMES, SOUNDS, type SoundName } from '../src/rpg/audio/recipes';
import { createTestFight, type EventReader, type FightApi, type FightEvent, type FightTest, type FightView } from '../src/rpg/sim';
import { examples } from '../src/rpg/ui/examples';

/* ---------------------------------------------------------------- helpers */

interface Play { id: number; name: SoundName; when: number; gain: number; rate: number; pan: number; offset: number; at: number }

class Rec implements Backend {
  t = 10;
  plays: Play[] = [];
  beds = [{ level: 0, rate: 1 }, { level: 0, rate: 1 }, { level: 0, rate: 1 }];
  ducks = 0;
  /** Seconds each voice sounds (default: the sound's real length). */
  len: (id: number) => number = (id) => LEN[id];
  notReady = new Set<number>();
  now(): number { return this.t; }
  ready(id: number): boolean { return !this.notReady.has(id); }
  play(id: number, _v: number, when: number, gain: number, rate: number, pan: number, offset: number): number {
    this.plays.push({ id, name: SOUNDS[id].name as SoundName, when, gain, rate, pan, offset, at: this.t });
    return (this.len(id) - offset) / rate;
  }
  bed(which: number, level: number, rate: number): void { this.beds[which] = { level, rate }; }
  duck(): void { this.ducks++; }
  count(name: SoundName): number { return this.plays.filter((p) => p.name === name).length; }
}

const LEN = SOUNDS.map((_, id) => renderSound(id, 0, 8000).length / 8000);

function ev(type: FightEvent['type'], o: Partial<FightEvent> = {}): FightEvent {
  return { type, time: 0, tower: 1, enemy: -1, weapon: null, x: 5, y: 5, x1: 5, y1: 5, r: 0, amount: 0, cause: null, name: '', source: null, ...o };
}
const fire = (weapon: WeaponId, o: Partial<FightEvent> = {}) => ev('fire', { weapon, cause: 'attack', ...o });

const VIEW = { cols: 10, links: [], enemy: () => null } as unknown as FightView;

/** Runs `frames` frames of 1/60 s, each with the events `per(i)`. */
function run(d: Director, be: Rec, frames: number, per: (i: number) => FightEvent[], view: FightView = VIEW): void {
  for (let i = 0; i < frames; i++) { be.t += 1 / 60; d.frame(per(i), view); }
}

function fullBoard(): FightTest {
  const f = createTestFight({ seed: 7, startGold: 1e12 });
  const EX = examples();
  let n = 0;
  for (let c = 0; c < f.cols && n < 30; c++) for (let r = 0; r < f.rows && n < 30; r++) {
    if (!f.buildable(c, r)) continue;
    const w = WEAPON_IDS[n % 6];
    const res = f.place(w, c, r);
    if (!res.ok) continue;
    const ex = EX.find((e) => e.build.weapon === w);
    f.setLevel(res.tower.id, 40);
    if (ex) f.setBuild(res.tower.id, { ...ex.build, level: 40, xp: 0 });
    n++;
  }
  return f;
}
function crowd(f: FightTest, want = 70): void {
  let alive = 0;
  for (const e of f.enemies) if (e.alive) alive++;
  for (let i = alive; i < want; i++) f.spawn((['mite', 'brute', 'runner', 'shield'] as const)[i % 4], { d: 1 + (i % 20), hp: 20000 });
}

/** A minimal localStorage for the prefs. */
class MemStore {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}
const g = globalThis as unknown as { localStorage?: MemStore };
beforeEach(() => { g.localStorage = new MemStore(); });

/* ---------------------------------------------------------------- event to sound */

describe('event to sound', () => {
  test('each weapon has its own voice; the Beam is a held hum, not voices', () => {
    const be = new Rec(), d = new Director(be);
    const want: Record<WeaponId, SoundName | null> = { gunner: 'gun', cannon: 'cannon', missile: 'missile', railgun: 'rail', arc: 'arc', beam: null, plasma: 'plasma' };
    for (const w of WEAPON_IDS) {
      be.plays = [];
      be.t += 5;
      run(d, be, 1, () => [fire(w)]);
      expect(be.plays.map((p) => p.name)).toEqual(want[w] ? [want[w]!] : []);
    }
    // a beam on the board: the hum follows it, and stops when it is gone
    const beamView = { cols: 10, links: [{ kind: 'beam', power: 0.5, x0: 3 }], enemy: () => null } as unknown as FightView;
    run(d, be, 3, () => [fire('beam')], beamView);
    expect(be.beds[BED_HUM].level).toBeGreaterThan(0.5);
    expect(be.count('beamOn')).toBe(1);
    run(d, be, 1, () => [], VIEW);
    expect(be.beds[BED_HUM].level).toBe(0);
  });

  test('Plasma: the plain shot and each form have their own voice; a fan of five is one voice; a field hums', () => {
    const be = new Rec(), d = new Director(be);
    const looks: [string, SoundName][] = [['plasma.shot', 'plasma'], ['plasma.lance', 'plasmaLance'], ['plasma.orb', 'plasmaOrb'], ['plasma.fanShot', 'plasmaFan']];
    for (const [name, want] of looks) {
      be.plays = []; be.t += 5;
      run(d, be, 1, () => [fire('plasma', { name })]);
      expect(be.plays.map((p) => p.name)).toEqual([want]);
    }
    // a Storm's fan: five shots of one tower in one frame are one voice, at the level of one
    be.plays = []; be.t += 5;
    run(d, be, 1, () => [0, 1, 2, 3, 4].map(() => fire('plasma', { name: 'plasma.fanShot', tower: 3 })));
    expect(be.plays.map((p) => p.name)).toEqual(['plasmaFan']);
    expect(be.plays[0].gain).toBeLessThan(1.2);
    // a gun with Plasma as its second weapon: its plasma launch sounds like Plasma
    be.plays = []; be.t += 5;
    run(d, be, 1, () => [fire('gunner', { name: 'gunner+plasma.round', cause: 'projectile' })]);
    expect(be.plays.map((p) => p.name)).toEqual(['plasma']);
    // the Storm's small blasts are pops, not a shell's bang; a shield broken by a plasma shot: the Disrupted cue
    be.plays = []; be.t += 5;
    run(d, be, 1, () => [ev('explosion', { r: 0.4, name: 'plasma.fanShot', weapon: 'plasma' }), ev('effect', { name: 'plasma.lance', enemy: 4, weapon: 'plasma' })]);
    expect(be.plays.map((p) => p.name).sort()).toEqual(['disrupt', 'plasmaPop']);
    // plasma fields on the board: one held hum, louder with more fields (never a wall), silent when they are gone
    const fields = (n: number) => ({ cols: 10, links: [], fields: Array.from({ length: n }, (_, i) => ({ look: i % 2 ? 'plasma.field' : 'plasma.lend', x: i })), enemy: () => null }) as unknown as FightView;
    run(d, be, 60, () => [], fields(1));
    const one = be.beds[BED_FIELD].level;
    expect(one).toBeGreaterThan(0.5);
    run(d, be, 60, () => [], fields(30));
    expect(be.beds[BED_FIELD].level).toBeGreaterThan(one);
    expect(be.beds[BED_FIELD].level).toBeLessThanOrEqual(1.3);
    run(d, be, 120, () => [], { cols: 10, links: [], fields: [{ look: 'cannon.crater', x: 2 }], enemy: () => null } as unknown as FightView);
    expect(be.beds[BED_FIELD].level).toBe(0);
  });

  test('Plasma: twelve towers of mixed forms do not make a wall of noise', () => {
    const be = new Rec(), d = new Director(be);
    const looks = ['plasma.shot', 'plasma.lance', 'plasma.orb', 'plasma.fanShot'];
    // 12 towers, each firing about twice a second for 10 s (the Storms' fans with their five blasts each)
    run(d, be, 600, (i) => {
      const out: FightEvent[] = [];
      for (let t = 0; t < 12; t++) {
        if ((i + t * 5) % 30 !== 0) continue;
        const name = looks[t % 4];
        if (name === 'plasma.fanShot') for (let k = 0; k < 5; k++) { out.push(fire('plasma', { name, tower: t, x: t })); out.push(ev('explosion', { r: 0.4, name, weapon: 'plasma', tower: t })); }
        else out.push(fire('plasma', { name, tower: t, x: t }));
      }
      return out;
    });
    const plasma = be.plays.filter((p) => p.name.startsWith('plasma'));
    const shots = plasma.filter((p) => p.name !== 'plasmaPop');
    // 240 shots and 150 blasts asked for: the four shots share one bucket (SHARES: 9 a second), the pops are a detail
    expect(shots.length).toBeLessThanOrEqual(Math.ceil(SHARES[0].rate * 10 + SHARES[0].burst));
    expect(plasma.length).toBeLessThan(150);
    for (const name of ['plasma', 'plasmaLance', 'plasmaOrb', 'plasmaFan', 'plasmaPop'] as SoundName[]) {
      const def = SOUNDS[ID[name]];
      expect(be.count(name)).toBeGreaterThan(0);
      expect(be.count(name)).toBeLessThanOrEqual(Math.ceil(def.rate * 10 + def.burst));
    }
  });

  test('explosions are sized by radius; missiles have their own rounder blast', () => {
    const be = new Rec(), d = new Director(be);
    run(d, be, 1, () => [ev('explosion', { r: 0.5, name: 'cannon.blast' })]);
    be.t += 1; run(d, be, 1, () => [ev('explosion', { r: 1.2, name: 'cannon.blast' })]);
    be.t += 1; run(d, be, 1, () => [ev('explosion', { r: 2.5, name: 'cannon.blast' })]);
    be.t += 1; run(d, be, 1, () => [ev('explosion', { r: 1, name: 'missile.warhead' })]);
    expect(be.plays.map((p) => p.name)).toEqual(['blastS', 'blastM', 'blastL', 'missileBlast']);
  });

  test('a chain is a run of ticks rising in pitch', () => {
    const be = new Rec(), d = new Director(be);
    run(d, be, 1, () => [0, 1, 2, 3].map((i) => ev('chain', { tower: 4, x: 2 + i, weapon: 'arc', name: 'arc.chain' })));
    const ticks = be.plays.filter((p) => p.name === 'chainTick');
    expect(ticks.length).toBe(4);
    for (let i = 1; i < ticks.length; i++) {
      expect(ticks[i].rate).toBeGreaterThan(ticks[i - 1].rate);
      expect(ticks[i].when).toBeGreaterThan(ticks[i - 1].when);
    }
  });

  test('the run: crit, kill, champion and its death, level up, train, gold, waves, leak, game over', () => {
    const be = new Rec(), d = new Director(be);
    const view = { cols: 10, links: [], enemy: (id: number) => (id === 77 ? { rank: 'boss' } : id === 78 ? { rank: 'champion' } : null) } as unknown as FightView;
    const step = (e: FightEvent[]) => { be.t += 3; run(d, be, 1, () => e, view); };
    step([ev('crit')]); step([ev('kill', { enemy: 5 })]);
    step([ev('bossSpawn', { enemy: 77 })]); step([ev('bossSpawn', { enemy: 78 })]);
    step([ev('kill', { enemy: 78 })]);
    step([ev('levelUp')]); step([ev('train'), ev('levelUp')]); step([ev('gold', { amount: 50 })]);
    step([ev('waveStart', { amount: 3 })]); step([ev('waveClear', { amount: 3 })]);
    step([ev('leak', { amount: 2 })]);
    step([ev('gameOver')]);
    expect(be.plays.map((p) => p.name)).toEqual([
      'crit', 'kill', 'boss', 'champion', 'bigKill', 'levelUp', 'train', 'gold', 'waveStart', 'waveClear', 'leak', 'gameOver',
    ]);
    expect(be.ducks).toBe(1); // the leak pulls the fight down so the alarm is heard
  });

  test('hits, statuses and tower bookkeeping make no sound', () => {
    const be = new Rec(), d = new Director(be);
    run(d, be, 10, () => [ev('hit', { amount: 5 }), ev('stun'), ev('slow'), ev('push'), ev('mark'), ev('pierce'), ev('xp'), ev('place'), ev('sell'), ev('build'), ev('land')]);
    expect(be.plays.length).toBe(0);
  });

  test('stereo position follows x across the board width', () => {
    const be = new Rec(), d = new Director(be);
    run(d, be, 1, () => [fire('cannon', { x: 0.5 })]);
    be.t += 2; run(d, be, 1, () => [fire('cannon', { x: 9.5 })]);
    expect(be.plays[0].pan).toBeLessThan(-0.4);
    expect(be.plays[1].pan).toBeGreaterThan(0.4);
  });

  test('a keystone shot is a touch lower and heavier', () => {
    const be = new Rec(), d = new Director(be);
    const rates: number[][] = [[], []];
    for (let i = 0; i < 40; i++) {
      be.t += 2; run(d, be, 1, () => [fire('cannon', { source: i % 2 ? 'keystone' : 'primary' })]);
      rates[i % 2].push(be.plays[be.plays.length - 1].rate);
    }
    const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
    expect(mean(rates[1])).toBeLessThan(mean(rates[0]) * 0.97);
  });

  test('every shot varies in pitch and level (never a loop)', () => {
    const be = new Rec(), d = new Director(be);
    for (let i = 0; i < 20; i++) { be.t += 1; run(d, be, 1, () => [fire('gunner')]); }
    const rates = new Set(be.plays.map((p) => p.rate.toFixed(4)));
    const gains = new Set(be.plays.map((p) => p.gain.toFixed(4)));
    expect(rates.size).toBeGreaterThan(15);
    expect(gains.size).toBeGreaterThan(15);
  });
});

/* ---------------------------------------------------------------- rate limits, voices, beds */

describe('rate limits and voice budget', () => {
  test('a flood of one sound is held to its rate and gap', () => {
    const be = new Rec(), d = new Director(be);
    const gun = SOUNDS[ID.gun];
    run(d, be, 600, () => Array.from({ length: 50 }, () => fire('gunner'))); // 3,000 shots a second for 10 s
    const n = be.count('gun');
    expect(n).toBeLessThanOrEqual(Math.ceil(gun.rate * 10 + gun.burst));
    expect(n).toBeGreaterThan(gun.rate * 10 * 0.5);
    const starts = be.plays.filter((p) => p.name === 'gun').map((p) => p.when);
    for (let i = 1; i < starts.length; i++) expect(starts[i] - starts[i - 1]).toBeGreaterThanOrEqual(gun.gap - 1e-9);
    expect(d.stats.limited[ID.gun]).toBeGreaterThan(20000);
  });

  test('every sound kind is limited the same way', () => {
    for (const name of ['crit', 'kill', 'blastS', 'discharge', 'levelUp'] as SoundName[]) {
      const be = new Rec(), d = new Director(be);
      const def = SOUNDS[ID[name]];
      const make = (): FightEvent => name === 'crit' ? ev('crit') : name === 'kill' ? ev('kill') : name === 'blastS' ? ev('explosion', { r: 0.4 }) : name === 'discharge' ? ev('discharge') : ev('levelUp');
      run(d, be, 300, () => [make(), make(), make()]);
      expect(be.count(name)).toBeLessThanOrEqual(Math.ceil(def.rate * 5 + def.burst));
    }
  });

  test('voices: never more than the global budget, nor more than a sound allows', () => {
    const be = new Rec(), d = new Director(be);
    be.len = () => 30; // every voice holds on
    const kinds = ['gunner', 'cannon', 'missile', 'railgun', 'arc'] as const;
    run(d, be, 600, (i) => [
      fire(kinds[i % 5]), ev('explosion', { r: 0.5 + (i % 3) }), ev('crit'), ev('kill'), ev('discharge'),
      ev('chain', { tower: i }), ev('effect', { name: 'gunner+arc.thunderstrike' }),
    ]);
    const normal = be.plays.filter((p) => !SOUNDS[p.id].priority && SOUNDS[p.id].bus !== 'ui');
    // a voice counts for its loud part (VOICE_BUSY): with endless voices, the budget fills and then waits
    expect(normal.length).toBeLessThanOrEqual(GLOBAL_VOICES * 13);
    for (let id = 0; id < SOUNDS.length; id++) expect(be.plays.filter((p) => p.id === id).length).toBeLessThanOrEqual(SOUNDS[id].voices * 13);
    expect(d.voices()).toBeLessThanOrEqual(GLOBAL_VOICES);
    let refused = 0;
    for (let id = 0; id < SOUNDS.length; id++) refused += d.stats.budget[id];
    expect(refused).toBeGreaterThan(0);
  });

  test('priority sounds (the gate alarm, a boss) play even when the budget is full', () => {
    const be = new Rec(), d = new Director(be);
    be.len = () => 30;
    run(d, be, 300, (i) => [
      fire((['gunner', 'cannon', 'missile', 'railgun', 'arc'] as const)[i % 5]), ev('explosion', { r: 0.5 + (i % 3) }), ev('crit'), ev('kill'),
      ev('discharge'), ev('chain', { tower: i }), ev('effect', { name: 'gunner+arc.thunderstrike' }), ev('effect', { name: 'cannon.shockwave' }),
    ]);
    expect(d.voices()).toBe(GLOBAL_VOICES);
    run(d, be, 1, () => [ev('leak', { amount: 3 })]);
    expect(be.count('leak')).toBe(1);
    d.ui('tap');
    expect(be.count('tap')).toBe(1);
  });

  test('a spun-up Gatling becomes a buzz; a few shots stay cracks', () => {
    const be = new Rec(), d = new Director(be);
    run(d, be, 120, (i) => (i % 12 === 0 ? [fire('gunner')] : []));  // 5 shots a second
    expect(be.beds[BED_GATLING].level).toBe(0);
    run(d, be, 120, () => [fire('gunner'), fire('gunner')]);          // 120 shots a second
    expect(be.beds[BED_GATLING].level).toBeGreaterThan(0.8);
    run(d, be, 120, () => []);
    expect(be.beds[BED_GATLING].level).toBeLessThan(0.05);
  });

  test('the railgun charge whine is timed to end on the next shot', () => {
    const be = new Rec(), d = new Director(be);
    // a shot every 1.2 s for 6 s
    run(d, be, 360, (i) => (i % 72 === 0 ? [fire('railgun', { tower: 9 })] : []));
    const whines = be.plays.filter((p) => p.name === 'railWhine');
    const shots = be.plays.filter((p) => p.name === 'rail');
    expect(shots.length).toBe(5);
    expect(whines.length).toBeGreaterThanOrEqual(3);
    for (const w of whines) {
      const end = w.when + (RAIL_WHINE_SECONDS - w.offset) / w.rate;
      const next = shots.find((s) => s.when > w.when);
      if (next) expect(Math.abs(end - next.when)).toBeLessThan(0.08);
    }
  });

  test('sounds whose buffers are still rendering are skipped, not queued', () => {
    const be = new Rec(), d = new Director(be);
    be.notReady.add(ID.cannon);
    run(d, be, 10, () => [fire('cannon')]);
    expect(be.count('cannon')).toBe(0);
    be.notReady.clear(); be.t += 1;
    run(d, be, 1, () => [fire('cannon')]);
    expect(be.count('cannon')).toBe(1);
  });
});

/* ---------------------------------------------------------------- the Sound object and the fight */

describe('createSound with a fight', () => {
  test('attach opens one reader; detach and a new fight close it; muted means no reader at all', () => {
    const f = createTestFight({ seed: 1 });
    let opened = 0, closed = 0;
    const spy = new Proxy(f, {
      get(t, p) {
        if (p === 'subscribe') return () => { opened++; const r = t.subscribe(); return { drain: () => r.drain(), close: () => { closed++; r.close(); } } satisfies EventReader; };
        const v = Reflect.get(t, p, t);
        return typeof v === 'function' ? v.bind(t) : v;
      },
    }) as FightApi;
    const be = new Rec();
    const s = createSound({ backend: be });
    s.unlock();
    s.attach(spy);
    expect(opened).toBe(1);
    expect(s.reading()).toBe(true);
    s.setMuted(true);
    expect(closed).toBe(1);
    expect(s.reading()).toBe(false);
    s.frame(); s.ui('tap');
    expect(be.plays.length).toBe(0);
    s.setMuted(false);
    expect(opened).toBe(2);
    s.attach(null);
    expect(closed).toBe(2);
    s.attach(spy); s.attach(createTestFight({ seed: 2 }));
    expect(closed).toBe(3);
    s.destroy();
    expect(s.reading()).toBe(false);
  });

  test('not unlocked yet: nothing is read', () => {
    const s = createSound({ backend: new Rec() });
    s.attach(createTestFight({ seed: 1 }));
    expect(s.reading()).toBe(false);
    s.unlock();
    expect(s.reading()).toBe(true);
  });

  test('no events lost for the other readers; nothing held back after detach', () => {
    const f = fullBoard();
    const view = f.subscribe();
    const ref = f.subscribe();
    const be = new Rec();
    const s = createSound({ backend: be });
    s.unlock();
    s.attach(f);
    let seenView = 0, seenRef = 0;
    for (let i = 0; i < 600; i++) {
      crowd(f);
      f.step();
      be.t += 1 / 60;
      if (i % 2) s.frame();             // the sound reads every other tick (two ticks a frame)
      f.drainEvents();                  // the game's default reader
      seenView += view.drain().length;
      seenRef += ref.drain().length;
    }
    expect(seenView).toBeGreaterThan(1000);
    expect(seenView).toBe(seenRef);
    expect(s.timing.events).toBeGreaterThan(seenView * 0.9);
    s.attach(null);
    for (let i = 0; i < 600; i++) { crowd(f); f.step(); f.drainEvents(); view.drain(); ref.drain(); }
    expect(f.stats.droppedBy?.events ?? 0).toBe(0);
    expect(be.plays.length).toBeGreaterThan(50);
  });

  test('frame() at full load costs far less than half a millisecond', () => {
    const f = fullBoard();
    const s = createSound({ backend: new Rec() });
    s.unlock();
    s.attach(f);
    for (let i = 0; i < 1200; i++) { crowd(f); f.step(); f.step(); f.drainEvents(); s.frame(); }
    expect(s.timing.frames).toBe(1200);
    expect(s.timing.total / s.timing.frames).toBeLessThan(0.1);
  });

  test('mute and volume are kept in localStorage and read on creation', () => {
    const a = createSound({ backend: new Rec() });
    expect(a.isMuted()).toBe(false);
    a.setVolume(0.33);
    a.setMuted(true);
    expect(JSON.parse(g.localStorage!.getItem(PREFS_KEY)!)).toEqual({ muted: true, volume: 0.33 });
    const b = createSound({ backend: new Rec() });
    expect(b.isMuted()).toBe(true);
    expect(b.volume()).toBeCloseTo(0.33);
    b.setVolume(7);
    expect(b.volume()).toBe(1);
    g.localStorage!.setItem(PREFS_KEY, 'not json');
    expect(createSound({ backend: new Rec() }).volume()).toBe(0.7);
  });

  test('muted: unlock does nothing and the game shell can call everything safely', () => {
    const be = new Rec();
    const s = createSound({ backend: be });
    s.setMuted(true);
    s.unlock();
    s.attach(createTestFight({ seed: 3 }));
    s.frame(); s.ui('deny');
    expect(s.reading()).toBe(false);
    expect(be.plays.length).toBe(0);
  });

  test('without Web Audio (no window) createSound is silent and never throws', () => {
    const s = createSound();
    s.unlock(); s.attach(createTestFight({ seed: 1 })); s.frame(); s.ui('tap'); s.setVolume(0.5); s.setMuted(false); s.destroy();
    expect(s.reading()).toBe(false);
  });
});

/* ---------------------------------------------------------------- levels by measurement */

describe('levels (rendered buffers, measured)', () => {
  const sr = 32000;
  const L: Record<string, number> = {};
  const P: Record<string, number> = {};
  for (const name of SOUND_NAMES) {
    const x = renderSound(ID[name], 0, sr);
    L[name] = loudness(x, sr, SOUNDS[ID[name]].loop ? 0.4 : 0.1);
    P[name] = dB(peakOf(x));
  }

  test('each sound sits at its target loudness and never clips', () => {
    for (const name of SOUND_NAMES) {
      expect(Math.abs(L[name] - SOUNDS[ID[name]].target)).toBeLessThan(1);
      expect(P[name]).toBeLessThanOrEqual(-0.9);
    }
  });

  test('weapons within 3 dB of each other; explosions above them; the interface below', () => {
    const shots = ['gun', 'cannon', 'missile', 'rail', 'arc', 'discharge', 'plasma', 'plasmaLance', 'plasmaOrb', 'plasmaFan'].map((n) => L[n]);
    expect(Math.max(...shots) - Math.min(...shots)).toBeLessThan(3);
    for (const n of ['blastS', 'blastM', 'blastL', 'missileBlast', 'bigKill', 'leak', 'boss', 'champion']) expect(L[n]).toBeGreaterThan(Math.max(...shots) + 2);
    for (const n of ['tap', 'open', 'close', 'place', 'sell', 'buy', 'keystone', 'secondary', 'deny']) expect(L[n]).toBeLessThan(Math.min(...shots) - 3);
    expect(L.blastL).toBeGreaterThan(L.blastS);
  });

  test('buffers are short where they should be (interface taps, cracks)', () => {
    for (const name of ['tap', 'gun', 'chainTick'] as SoundName[]) expect(renderSound(ID[name], 0, sr).length / sr).toBeLessThan(0.13);
  });
});
