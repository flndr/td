// Words and figures the player reads: the permanent upgrades in the machine game's words, and a combination
// node's own numbers with the units its rule gives them.
import { describe, expect, test } from 'bun:test';
import { metaDefs, metaEffect, metaName } from '../src/ui/data';
import { comboFigure } from '../src/mastery/windows';
import { SYNERGIES } from '../src/mastery/data/synergies';

describe('permanent upgrades in the machine game', () => {
  test('no towers and no age steps in its words; the tower game keeps its own', () => {
    for (const d of metaDefs) {
      for (const lv of [1, 5]) {
        const m = metaEffect(d.id, lv, true);
        expect(/tower|age step/i.test(m)).toBe(false);
      }
    }
    expect(metaEffect('dmg', 1)).toContain('tower damage');
    expect(metaEffect('dmg', 1, true)).toContain('machine damage');
    expect(metaEffect('heirloom', 1)).toContain('age steps');
    expect(metaEffect('heirloom', 1, true)).toContain('machine levels');
    // XP: what it does for the player in the machine game (levels sooner, each an item pick); the tower game's line stays
    expect(metaEffect('xp', 1, true)).toMatch(/levels come sooner.*item pick/);
    expect(metaEffect('xp', 1)).toBe('x1.08 XP');
  });
  test('Salvage and Overdrive are renamed for the player there; ids and the tower game\'s names stay', () => {
    const byId = (id: string) => metaDefs.find((d) => d.id === id)!;
    expect(metaName(byId('gold'), true)).toBe('Scrap Value');
    expect(metaName(byId('dmg'), true)).toBe('Tuning');
    expect(metaName(byId('gold'))).toBe(byId('gold').name);
    expect(metaName(byId('dmg'))).toBe(byId('dmg').name);
    for (const d of metaDefs) expect(/^(Salvage|Overdrive)$/.test(metaName(d, true))).toBe(false);
  });
});

describe('a combination node\'s numbers', () => {
  test('units come from the key and from the rule\'s own words', () => {
    const rule = 'Every 3 s it tags the enemy within its Command reach + 1 tile for 4 s: Exposed +15% and Gilded +50%. Fires x2 as fast.';
    expect(comboFigure('every', 3, rule)).toBe('3 s');
    expect(comboFigure('duration', 4, rule)).toBe('4 s');
    expect(comboFigure('exposed', 0.15, rule)).toBe('15%');
    expect(comboFigure('gilded', 0.5, rule)).toBe('50%');
    expect(comboFigure('extra_reach', 1, rule)).toBe('1 tile');
    expect(comboFigure('rate_mul', 2, rule)).toBe('x2');
    expect(comboFigure('max_steps', 20, 'up to 20 steps')).toBe('20');
    expect(comboFigure('gilded', 1, 'is Gilded +100% (inside the x4 cap)')).toBe('100%');
  });
  test('every node of the data yields a figure for each of its numbers, never an empty or broken one', () => {
    let n = 0;
    for (const s of SYNERGIES) {
      for (const [k, v] of Object.entries(s.numbers)) {
        const f = comboFigure(k, v, s.rule);
        expect(f.length).toBeGreaterThan(0);
        expect(/NaN|undefined|Infinity/.test(f)).toBe(false);
        n++;
      }
    }
    expect(n).toBeGreaterThan(50);
  });
});
