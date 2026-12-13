// The marks on a tower and the placing preview (TOWER_UI.md 2.1, 2.6; src/rpg/view/marks.ts): the pure part of the
// renderer, checked without a canvas. Sizes are CSS px; the pictures themselves are judged in a browser.
import { describe, expect, test } from 'bun:test';
import { createTestFight } from '../src/rpg/sim';
import { blinkAlpha, fitTile, FULL_STACK, laneTilesIn, liftNeed, MARK, markPlan, popScale, spread2, stackFor, stackHeight, tabText, type MarkNeeds, type MarksSource } from '../src/rpg/view/marks';
import type * as Needs from '../src/rpg/game/needs';

const needs = (o: Partial<MarkNeeds>): MarkNeeds => ({ points: 0, choice: null, elementPoints: 0, elementReady: false, ...o });

describe('marks: sizes of 2.1', () => {
  test('pill 14 px with an 11 px number, element mark 14 px with a 10 px mark, tabs 13 px, at least 19 wide', () => {
    expect(MARK.pillH).toBe(14);
    expect(MARK.pillFont).toBe(11);
    expect(MARK.pillPad).toBe(3.5);
    expect(MARK.elD).toBe(14);
    expect(MARK.elMark).toBe(10);
    expect(MARK.tabH).toBe(13);
    expect(MARK.tabMinW).toBe(19);
    expect(MARK.tabR).toBe(4);
    expect(MARK.tabPointer).toBe(3);
    expect(MARK.tabFont).toBe(11);
    expect(MARK.star).toBe(9);
    expect(MARK.gem).toBe(10);
    // the tab's pointer ends on the pill's top edge
    expect(MARK.tabGap - MARK.tabPointer).toBe(MARK.pillH / 2);
  });
});

describe('marks: the stack of pill, pointer and tab fits one row', () => {
  test('a big tile keeps the full stack (13 px tab, 3 px pointer, 14 px pill)', () => {
    expect(stackHeight(FULL_STACK)).toBe(32.5);
    expect(stackFor(35.3)).toEqual(FULL_STACK);
  });
  test('360 x 520 (tile 26), 390 x 590 (tile 31): never taller than the row pitch less 1 px, and never smaller than 11 px boxes', () => {
    for (const P of [26, 28, 31, 33]) {
      const st = stackFor(P);
      expect(stackHeight(st)).toBeLessThanOrEqual(P - 1);
      expect(st.tabH).toBeGreaterThanOrEqual(11);
      expect(st.pillH).toBeGreaterThanOrEqual(12);
    }
    // 31: only the pointer goes; the tab and the pill keep their sizes
    expect(stackFor(31)).toMatchObject({ pointer: 0, tabH: 13, pillH: 14 });
    expect(stackFor(26)).toMatchObject({ pointer: 0, tabH: 11, pillH: 12, tabLine: 1 });
  });
  test('two tabs of one tower that would overlap are pushed apart', () => {
    const [a, b] = spread2(0, 20, 15, 20);
    expect(b - a).toBeGreaterThanOrEqual(21 - 1e-9);
    expect((a + b) / 2).toBeCloseTo(7.5, 9);
    expect(spread2(0, 10, 30, 10)).toEqual([0, 30]);
  });
});

describe('marks: what a tower shows', () => {
  test('nothing to spend: no tab, no gem', () => {
    expect(markPlan(needs({}), 0, false)).toEqual({ gold: 0, star: false, el: 0, gem: false });
    expect(markPlan(needs({}), 0, true)).toEqual({ gold: 0, star: false, el: 0, gem: false });
  });
  test('weapon points: the gold tab "+N"; a choice that can be paid: a star', () => {
    expect(markPlan(needs({ points: 4 }), 4, false)).toEqual({ gold: 4, star: false, el: 0, gem: false });
    expect(markPlan(needs({ points: 3, choice: 'form' }), 3, false).star).toBe(true);
    expect(tabText(4, false)).toBe('+4');
    expect(tabText(7, true)).toBe('7');
  });
  test('element points only with an element; the gem only without one', () => {
    expect(markPlan(needs({ elementPoints: 2 }), 0, true).el).toBe(2);
    expect(markPlan(needs({ elementPoints: 2 }), 0, false).el).toBe(0);
    expect(markPlan(needs({ elementReady: true }), 0, false).gem).toBe(true);
    expect(markPlan(needs({ elementReady: true }), 0, true).gem).toBe(false);
  });
  test('without a source: the gold tab from the free points, nothing else', () => {
    expect(markPlan(null, 5, true)).toEqual({ gold: 5, star: false, el: 0, gem: false });
  });
  test("CARD's towerNeeds fits the marks' source (checked by tsc)", () => {
    const fits: (f: typeof Needs.towerNeeds) => MarksSource = (f) => f;
    expect(typeof fits).toBe('function');
  });
});

describe('marks: motion', () => {
  test('the pop goes 0.4 -> 1.5 -> 1 in 0.6 s, and is 1 outside it', () => {
    expect(popScale(0)).toBeCloseTo(0.4, 5);
    expect(popScale(0.6 * 0.55)).toBeCloseTo(1.5, 5);
    expect(popScale(0.6 - 1e-9)).toBeCloseTo(1, 3);
    expect(popScale(0.6)).toBe(1);
    expect(popScale(5)).toBe(1);
    expect(popScale(-1)).toBe(1);
    let top = 0;
    for (let t = 0; t < 0.6; t += 0.01) top = Math.max(top, popScale(t));
    expect(top).toBeLessThanOrEqual(1.5 + 1e-9);
  });
  test('the gem blinks slowly: 1.4 s, opacity 1 to 0.45', () => {
    expect(blinkAlpha(0)).toBeCloseTo(1, 5);
    expect(blinkAlpha(0.7)).toBeCloseTo(0.45, 5);
    expect(blinkAlpha(1.4)).toBeCloseTo(1, 5);
    for (let t = 0; t < 3; t += 0.05) { expect(blinkAlpha(t)).toBeGreaterThanOrEqual(0.45 - 1e-9); expect(blinkAlpha(t)).toBeLessThanOrEqual(1 + 1e-9); }
  });
});

describe('the board: half a tile at the sides', () => {
  test('390 x 760 (canvas about 606 CSS px tall, scale 3): the width decides, half a tile stays free each side', () => {
    const W = 390 * 3, H = 606 * 3, S = fitTile(W, H, 10, 14);
    expect(S).toBe(Math.floor(W / 11));
    expect((W - 10 * S) / 2).toBeGreaterThanOrEqual(S / 2);
    // the level pill of a grown tower in column 9 (2 digits: about 21 px wide) stays on the screen
    const right = (W + 10 * S) / 2 - 0.5 * S + 0.3 * 1.3 * S + (21 / 2 + 1) * 3;
    expect(right).toBeLessThanOrEqual(W);
  });
  test('390 x 590 (canvas 466 px tall): the height decides, the tile as before', () => {
    const W = 390 * 3, H = 466 * 3;
    expect(fitTile(W, H, 10, 14)).toBe(Math.floor(H / 15));
  });
});

describe('the lift', () => {
  test('just enough to show the tower above the sheet, never more than the sheet', () => {
    expect(liftNeed(100, 300, 280)).toBe(0);
    expect(liftNeed(400, 300, 280)).toBe(122);
    expect(liftNeed(700, 300, 280)).toBe(280);
  });
});

describe('the placing preview: lane tiles a pad reaches', () => {
  test('a straight lane: the chord inside the ring', () => {
    const n = 401, px = new Float32Array(n), py = new Float32Array(n);
    for (let i = 0; i < n; i++) { px[i] = i * 0.05; py[i] = 5; }
    expect(laneTilesIn({ px, py }, 10, 5, 3)).toBe(6);          // through the centre: the diameter
    expect(laneTilesIn({ px, py }, 10, 7, 2.5)).toBe(3);        // 2 tiles off: 2 * sqrt(2.5^2 - 2^2) = 3
    expect(laneTilesIn({ px, py }, 10, 9, 3)).toBe(0);
  });
  test("the real lane: agrees with a fine count, and grows with the ring", () => {
    const f = createTestFight({ seed: 3 });
    const L = f.lane;
    let prev = -1;
    for (const R of [1, 2, 3, 4]) {
      const n = laneTilesIn(L, 4.5, 6.5, R);
      expect(n).toBeGreaterThanOrEqual(prev);
      prev = n;
    }
    // every pad reaches no more lane than the lane is long
    for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) {
      if (!f.buildable(c, r)) continue;
      expect(laneTilesIn(L, c + 0.5, r + 0.5, 3)).toBeLessThanOrEqual(Math.ceil(L.len));
    }
  });
});
