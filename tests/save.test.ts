// Run save and restore (GameApi.snapshot, Game.fromSave): a snapshot at the start of a wave, no enemies.
import { describe, expect, test } from 'bun:test';
import { Game, RUN_SAVE_VERSION } from '../src/game';
import { FAMILY_IDS, FAMILIES } from '../src/data/ages';
import type { RunSave } from '../src/types';
import { mixedBot } from '../scripts/bots';
import { spots } from '../scripts/bots';
import { advanceTo, rich } from './helpers';

const DT = 1 / 60;

/** Plays with the mixed bot without early calls until the snapshot of wave `w` exists. */
function playTo(g: Game, w: number): void {
  const bot = mixedBot(false);
  let next = 0;
  while (!g.over && g.wave < w) {
    if (g.pendingPerks > 0 || g.time >= next) { bot.act(g); next = g.time + 0.5; }
    g.step(DT);
  }
}

describe('run save and restore', () => {
  test('a snapshot is plain JSON of the run at the start of the current wave; restore rebuilds the board', () => {
    const g = new Game({ seed: 77 });
    expect(g.snapshot()).toBeNull();
    playTo(g, 25);
    const s = g.snapshot()!;
    expect(s.v).toBe(RUN_SAVE_VERSION);
    expect(s.wave).toBe(g.wave);
    const json = JSON.stringify(s);
    const r = Game.fromSave(JSON.parse(json))!;
    expect(r).not.toBeNull();
    expect(r.wave).toBe(s.wave - 1);
    expect(r.started).toBe(false);
    expect(r.enemies.length).toBe(0);
    expect(r.gold).toBe(s.gold);
    expect(r.lives).toBe(s.lives);
    expect(r.towers.map((t) => [t.id, t.type, t.c, t.r, t.age, t.paths.join(''), t.lv.join(','), t.mode]))
      .toEqual(s.towers.map((t) => [t.id, t.type, t.c, t.r, t.age, t.paths.join(''), t.lv.join(','), t.mode]));
    r.start();
    expect(r.wave).toBe(s.wave);
  });

  test('a restored run continues like the run that was never interrupted (from a wave start on an empty board)', () => {
    const g = new Game({ seed: 5 });
    playTo(g, 18);
    // wait for a wave sent onto an empty board, so the snapshot is the whole state
    let snap: RunSave | null = null;
    const bot = mixedBot(false);
    let next = 0;
    while (!snap && !g.over) {
      const before = g.wave;
      const empty = g.enemies.length === 0;
      if (g.pendingPerks > 0 || g.time >= next) { bot.act(g); next = g.time + 0.5; }
      g.step(DT);
      if (g.wave > before && empty) snap = g.snapshot();
    }
    expect(snap).not.toBeNull();
    const r = Game.fromSave(JSON.parse(JSON.stringify(snap)))!;
    r.start();
    const until = snap!.wave + 6;
    const go = (x: Game) => { while (!x.over && x.wave < until) x.step(DT); };
    go(g); go(r);
    expect(r.wave).toBe(g.wave);
    expect(r.lives).toBe(g.lives);
    expect(Math.abs(r.stats.kills - g.stats.kills) / g.stats.kills).toBeLessThan(0.05); // one step apart: spawn jitter differs
    expect(Math.abs(r.gold - g.gold) / g.gold).toBeLessThan(0.05);
  });

  test('every family works after a restore (Future towers with tiers on all paths)', () => {
    const g = rich();
    const sp = spots(g, 2.5);
    FAMILY_IDS.forEach((f, i) => {
      const t = g.build(f, sp[i].c, sp[i].r)!;
      const fam = FAMILIES[f];
      let k = i;
      while (t.pendingPicks > 0) g.pick(t, (k++ % 3) as 0 | 1 | 2);
      advanceTo(g, t, 5, () => (k++ % 3) as 0 | 1 | 2);
      expect(t.paths[0] + t.paths[1] + t.paths[2]).toBe(fam.picks);
    });
    (g as unknown as { lives: number }).lives = 1e9;
    g.start();
    const r = Game.fromSave(JSON.parse(JSON.stringify(g.snapshot())))!;
    expect(r).not.toBeNull();
    (r as unknown as { lives: number }).lives = 1e9;
    const gold0 = r.gold;
    r.start();
    const play = (x: Game) => { for (let i = 0; i < 60 * 40; i++) { if (x.canCall && x.enemies.length < 80) x.callWave(); x.step(DT); } };
    play(r); play(g);
    for (const t of r.towers) {
      const o = g.towers.find((x) => x.id === t.id)!;
      expect(t.paths.join('')).toBe(o.paths.join(''));
      if (t.type === 'rally' || t.type === 'treasury') continue;
      // whatever a tower does in the uninterrupted game it also does after a restore
      expect(`${t.type} ${t.dealt > 0}`).toBe(`${t.type} ${o.dealt > 0}`);
    }
    const ab = (x: Game) => x.towers.map((t) => `${t.type}:${Array.from(t.ab).some((v) => v !== 0)}`).join(' ');
    expect(ab(r)).toBe(ab(g)); // family counters and timers run again
    expect(r.gold).toBeGreaterThan(gold0); // kill gold and Treasury payouts
  });

  test('bad, old or foreign snapshots are refused (a clean new run, never a crash)', () => {
    const g = new Game({ seed: 9 });
    playTo(g, 12);
    const ok = JSON.parse(JSON.stringify(g.snapshot())) as RunSave;
    expect(Game.fromSave(ok)).not.toBeNull();
    const bad: unknown[] = [
      null, undefined, 42, 'save', [], {}, { ...ok, v: RUN_SAVE_VERSION + 1 }, { ...ok, gold: -1 }, { ...ok, gold: NaN },
      { ...ok, towers: [{ ...ok.towers[0], c: 1, r: 2 }] },                         // on the lane
      { ...ok, towers: [...ok.towers, { ...ok.towers[0] }] },                       // the same tower twice
      { ...ok, towers: [{ ...ok.towers[0], type: 'laser' }] },
      { ...ok, towers: [{ ...ok.towers[0], ab: [1, 2] }] },
      { ...ok, perks: [['nope', 1]] }, { ...ok, meta: { dmg: -3 } }, { ...ok, stats: null },
    ];
    for (const b of bad) expect(Game.fromSave(b)).toBeNull();
  });
});
