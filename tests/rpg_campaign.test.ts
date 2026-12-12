// The end of the campaign as a test of the whole: wave 100 sends the Colossus; killing it (and clearing the wave)
// wins the campaign (`campaignWon`, FightView.campaign); the fight waits until continueEndless(); endless goes on
// with wave 101 and a boss every tenth wave in the order Leviathan, Aegis, Hive, Overlord, Colossus, a rank stronger
// per round. A run that loses on wave 100 is lost, not won.
import { describe, expect, test } from 'bun:test';
import { BOSSES } from '../src/rpg/data/enemies';
import { createTestFight, loadFight } from '../src/rpg/sim/fight';
import type { EnemyView, FightEvent, FightSave, FightTest } from '../src/rpg/sim/contract';
import { CAMPAIGN } from '../src/rpg/sim/rules';
import { campaignWave, isEndless } from '../src/rpg/sim/waves/index';

const ORDER = ['leviathan', 'aegis', 'hive', 'overlord', 'colossus'] as const;

/** A fight loaded just before wave `w` (the save of a fresh fight, moved on). */
function before(w: number, o: Partial<FightSave> = {}): FightTest {
  const sv = (createTestFight({ seed: 11 }) as unknown as { save(): FightSave }).save();
  return loadFight({ ...sv, wave: w - 1, started: true, ...o }, { mechanics: [] }) as FightTest;
}
/** Steps until `until` holds; every enemy but the boss of the wave dies at once. Collects the events. */
function play(f: FightTest, evs: FightEvent[], until: () => boolean, boss: (e: EnemyView) => void, max = 60 * 400): void {
  for (let k = 0; k < max && !until(); k++) {
    f.step();
    for (const e of f.enemies) {
      if (!e.alive) continue;
      if (e.family === 'boss') boss(e); else f.strike!(e, 1e15);
    }
    for (const ev of f.drainEvents()) evs.push({ ...ev });
  }
}

describe('the campaign', () => {
  test('its length is 100, and the generator is endless after it', () => {
    expect(CAMPAIGN.last).toBe(100);
    expect(isEndless(100)).toBe(false);
    expect(isEndless(101)).toBe(true);
    expect(campaignWave(100).boss?.id).toBe('colossus');
  });

  test('killing the Colossus on wave 100 wins: its three phases, then campaignWon, the fight waits, endless goes on', () => {
    const f = before(100);
    expect(f.campaign!.last).toBe(100);
    expect(f.campaign!.won).toBe(false);
    const evs: FightEvent[] = [];
    let colossus: EnemyView | null = null;
    let id = -1;
    let hits = 0;
    play(f, evs, () => f.campaign!.won, (e) => {
      if (e.arch !== 'colossus') return;
      if (!colossus) { colossus = e; id = e.id; }
      // a third of its health every 3 s: the phases, their staggers, then death
      if (f.time % 3 < 1 / 60) { f.strike!(e, e.shield + 0.34 * e.maxHp, { armorIgnore: 1 }); hits++; }
      expect(f.campaign!.won).toBe(false);                 // never won while it lives
    });
    expect(colossus).not.toBeNull();
    expect(f.enemies.some((e) => e.alive && e.id === id)).toBe(false);   // (views are pooled: compare ids)
    expect(hits).toBe(3);
    const types = evs.map((e) => e.type);
    const phases = evs.filter((e) => e.type === 'phase' && e.enemy === id);
    expect(phases.map((p) => p.name)).toEqual(['Shielded', 'Regenerating']);
    expect(types.filter((t) => t === 'campaignWon').length).toBe(1);
    expect(evs.find((e) => e.type === 'campaignWon')!.amount).toBe(100);
    expect(types.indexOf('campaignWon')).toBeGreaterThan(types.lastIndexOf('phase'));
    expect(types).not.toContain('gameOver');
    expect(f.campaign!.won).toBe(true);
    expect(f.campaign!.endless).toBe(false);
    expect(f.bossBar).toBeNull();
    // the fight waits: no wave is sent, calling is refused
    expect(f.callWave().ok).toBe(false);
    for (let k = 0; k < 60 * 30; k++) f.step();
    expect(f.wave).toBe(100);
    expect(f.save!().won).toBe(true);
    // endless, by choice
    expect(f.continueEndless!().ok).toBe(true);
    expect(f.campaign!.endless).toBe(true);
    for (let k = 0; k < 60 * 30 && f.wave === 100; k++) f.step();
    expect(f.wave).toBe(101);
    expect(f.over).toBe(false);
    const sv = f.save!();
    expect(sv.won).toBe(true);
    expect(sv.endless).toBe(true);
  });

  test('continueEndless is refused before the win', () => {
    const f = before(100);
    expect(f.continueEndless!().ok).toBe(false);
    expect(f.campaign!.endless).toBe(false);
  });

  test('a run that loses on wave 100 is lost, not won', () => {
    const f = before(100, { gate: 1 });
    const evs: FightEvent[] = [];
    play(f, evs, () => f.over, () => { /* the Colossus walks to the gate untouched */ }, 60 * 900);
    const types = evs.map((e) => e.type);
    expect(f.over).toBe(true);
    expect(types).toContain('gameOver');
    expect(types).not.toContain('campaignWon');
    expect(f.campaign!.won).toBe(false);
    expect(f.wave).toBe(100);
    expect(f.continueEndless!().ok).toBe(false);
    expect(f.save!().won ?? false).toBe(false);
  });
});

describe('endless', () => {
  test('a boss every tenth wave past 100 in the order Leviathan, Aegis, Hive, Overlord, Colossus, a rank more per round', () => {
    for (let w = 101; w <= 200; w++) {
      const b = campaignWave(w).boss;
      if (w % 10 !== 0) { expect(b).toBeNull(); continue; }
      const i = w / 10 - 11;
      expect(b!.id).toBe(ORDER[i % 5]);
      expect(b!.rank).toBe(2 + Math.floor(i / 5));
      expect(b!.hp).toBeGreaterThan(0);
    }
    // the same boss a round later carries more health (stronger per round)
    for (let w = 110; w <= 150; w += 10) expect(campaignWave(w + 50).boss!.hp).toBeGreaterThan(campaignWave(w).boss!.hp);
    expect(campaignWave(150).boss!.hp).toBeGreaterThan(campaignWave(100).boss!.hp);
  });

  test('the Colossus of wave 150 walks in a real endless fight with its three phases and the bar', () => {
    const f = before(150, { won: true, endless: true });
    const evs: FightEvent[] = [];
    let c: EnemyView | null = null;
    play(f, evs, () => c !== null, (e) => { if (e.arch === 'colossus') c = e; });
    expect(c).not.toBeNull();
    const e = c!;
    expect(f.wave).toBe(150);
    expect(e.maxHp).toBeCloseTo(campaignWave(150).boss!.hp, 0);
    expect(e.armourHits).toBe(8);
    expect(f.bossBar!.id).toBe('colossus');
    expect(f.bossBar!.thresholds).toEqual(BOSSES.colossus.phases.map((p) => p.at));
    f.strike!(e, 0.5 * e.maxHp, { armorIgnore: 1 });
    expect(e.phase).toBe(1);
    f.step();                                              // the bar is refreshed every tick
    expect(f.bossBar!.phaseName).toBe('Shielded');
    f.strike!(e, e.shield + 0.3 * e.maxHp, { armorIgnore: 1 });
    expect(e.phase).toBe(2);
    f.step();
    expect(f.bossBar!.phaseName).toBe('Regenerating');
    expect(f.bossBar!.staggered).toBe(true);
  });
});
