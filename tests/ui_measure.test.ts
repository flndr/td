// The layout follows the measured size of the app's root (src/ui/measure.ts): the classes that replace the height
// media queries switch at 700 px (short) and 620 px (very short: the page viewer inside a phone browser).
import { describe, expect, test } from 'bun:test';
import { SHORT_H, VERY_SHORT_H, sizeOf } from '../src/ui/measure';

const el = (w: number, h: number) => ({ clientWidth: w, clientHeight: h }) as unknown as HTMLElement;

describe('root size classes', () => {
  test('a phone screen is neither short nor very short', () => {
    expect(sizeOf(el(390, 844))).toEqual({ w: 390, h: 844, short: false, veryShort: false });
  });
  test('a small phone (375 x 667) is short, not very short', () => {
    const s = sizeOf(el(375, 667));
    expect(s.short).toBe(true);
    expect(s.veryShort).toBe(false);
  });
  test('the page viewer inside a phone browser (390 x 590, 375 x 550, 360 x 520) is very short', () => {
    for (const [w, h] of [[390, 590], [375, 550], [360, 520]]) {
      const s = sizeOf(el(w, h));
      expect(s.short && s.veryShort).toBe(true);
    }
  });
  test('the thresholds are inclusive, and a root without a size yet is neither', () => {
    expect(sizeOf(el(390, SHORT_H)).short).toBe(true);
    expect(sizeOf(el(390, SHORT_H + 1)).short).toBe(false);
    expect(sizeOf(el(390, VERY_SHORT_H)).veryShort).toBe(true);
    expect(sizeOf(el(390, VERY_SHORT_H + 1)).veryShort).toBe(false);
    expect(sizeOf(el(0, 0))).toEqual({ w: 0, h: 0, short: false, veryShort: false });
  });
});
