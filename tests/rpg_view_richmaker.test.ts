// The making of the richer pictures (src/rpg/view/richpics.ts Maker), on stand-in canvases that count what is done
// to them: an art is copied from its pages once and read back a small number of times however many facings it
// has; the facing the board needs is made at once, the rest ahead; what is made on demand in one frame is bounded,
// and so is the memory of the arts being made at once; scratch canvases are reused.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { Maker, Pages } from '../src/rpg/view/richpics';
import type { Images, PF } from '../src/rpg/view/atlas';
import { TowerArt } from '../src/rpg/view/towers';

let made = 0;
function fakeCanvas(): HTMLCanvasElement {
  const c = { width: 1, height: 1 } as unknown as HTMLCanvasElement;
  const g = {
    canvas: c, globalAlpha: 1, globalCompositeOperation: 'source-over', imageSmoothingEnabled: true, imageSmoothingQuality: 'low',
    drawImage() {}, putImageData() {}, clearRect() {}, setTransform() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
    // a light strip all over: every pixel bright orange and opaque
    getImageData(_x: number, _y: number, w: number, h: number) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < data.length; i += 4) { data[i] = 255; data[i + 1] = 150; data[i + 2] = 40; data[i + 3] = 255; }
      return { data, width: w, height: h };
    },
  };
  (c as unknown as { getContext: () => unknown }).getContext = () => g;
  made++;
  return c;
}

const g0 = globalThis as unknown as { document?: unknown };
let keep: unknown;
beforeAll(() => { keep = g0.document; g0.document = { createElement: () => fakeCanvas() }; });
afterAll(() => { g0.document = keep; });

/** An art of n facings on one page (and its hardware on another). */
function art(n: number, size = 40): { heads: PF[]; hw: PF[]; shadows: PF[]; base: PF } {
  const hp = fakeCanvas(), wp = fakeCanvas(), sp = fakeCanvas(), bp = fakeCanvas();
  hp.width = n * size; hp.height = size; wp.width = n * size; wp.height = size; sp.width = n * size; sp.height = size;
  const at = (c: HTMLCanvasElement, i: number): PF => ({ c, x: i * size, y: 0, w: size, h: size, ax: size / 2, ay: size * 0.7 });
  return {
    heads: Array.from({ length: n }, (_, i) => at(hp, i)), hw: Array.from({ length: n }, (_, i) => at(wp, i)),
    shadows: Array.from({ length: n }, (_, i) => at(sp, i)), base: at(bp, 0),
  };
}

describe('the richer pictures, made art by art', () => {
  test('an art of 16 facings: copied once per page, read back a few times, every facing made', () => {
    const m = new Maker(new Pages(1024), 60);
    const a = art(16);
    m.look(a.heads, a.hw, a.base, a.shadows);
    expect(m.waiting).toBe(3);
    m.frameStart(1);
    // the facing needed now: made at once
    const p = m.lightOf(a.heads[3], a.hw[3]);
    expect(p).toBeTruthy();
    expect(m.n.copies).toBe(2); // the head's page and the hardware's
    for (let f = 2; f < 400 && m.waiting; f++) { m.frameStart(f); m.step(); }
    expect(m.waiting).toBe(0);
    // every facing ready, made no more
    const reads = m.n.reads, copies = m.n.copies;
    for (let i = 0; i < 16; i++) { expect(m.lightOf(a.heads[i], a.hw[i])).toBeTruthy(); expect(m.shadowOf(a.shadows[i])).toBeTruthy(); }
    expect(m.lightOf(a.base, null)).toBeTruthy();
    expect(m.n.reads).toBe(reads);
    expect(m.n.copies).toBe(copies);
    expect(m.n.made).toBe(16 + 16 + 1);
    // three arts (head with hardware, base, shadow): four pages copied, at most three reads an art
    expect(m.n.copies).toBe(4);
    expect(m.n.reads).toBeLessThanOrEqual(9);
    expect(m.n.canvases).toBeLessThanOrEqual(8);
  });

  test('what is made on demand in one frame is bounded; the rest comes a frame later', () => {
    const keepMs = Maker.NOW_MS;
    Maker.NOW_MS = 0; // one picture a frame
    try {
      const m = new Maker(new Pages(1024), 60);
      const a = art(16);
      m.look(a.heads, a.hw, null, []);
      m.frameStart(1);
      expect(m.lightOf(a.heads[0], a.hw[0])).toBeTruthy();
      expect(m.lightOf(a.heads[8], a.hw[8])).toBeUndefined();
      expect(m.n.late).toBe(1);
      m.frameStart(2);
      expect(m.lightOf(a.heads[8], a.hw[8])).toBeTruthy();
    } finally { Maker.NOW_MS = keepMs; }
  });

  test('the arts being made at once hold a bounded memory: another waits its turn', () => {
    const keepPx = Maker.HELD_PX;
    Maker.HELD_PX = 1;
    try {
      const m = new Maker(new Pages(1024), 60);
      const a = art(16), b = art(16);
      m.look(a.heads, a.hw, null, []);
      m.look(b.heads, b.hw, null, []);
      m.frameStart(1);
      expect(m.lightOf(a.heads[0], a.hw[0])).toBeTruthy();
      m.frameStart(2);
      expect(m.lightOf(b.heads[0], b.hw[0])).toBeUndefined();
      expect(m.started.arts).toBe(1);
      for (let f = 3; f < 400 && m.lightOf(b.heads[0], b.hw[0]) === undefined; f++) { m.frameStart(f); m.step(); }
      expect(m.lightOf(b.heads[0], b.hw[0])).toBeTruthy();
    } finally { Maker.HELD_PX = keepPx; }
  });

  test('a stand-in drawn while the art loads is made only once asked for', () => {
    const m = new Maker(new Pages(1024), 60);
    const a = art(16);
    m.look(a.heads, a.hw, a.base, a.shadows, true);
    expect(m.waiting).toBe(0);
    m.frameStart(1);
    expect(m.shadowOf(a.shadows[5])).toBeTruthy();
    expect(m.waiting).toBe(1);
    expect(m.n.copies).toBe(1);
  });
});

describe('the tower looks, kept per size', () => {
  const img = { width: 4096, height: 4096, naturalWidth: 4096, naturalHeight: 4096 };
  const images = { get: () => img } as unknown as Images;

  test('towers of one build at two sizes keep a look each, shared by the towers of that size', () => {
    const ta = new TowerArt(images);
    const a = ta.get('gunner', null, null, 100);
    expect(a.art).toBe(true);
    const b = ta.get('gunner', null, null, 105);
    expect(b).not.toBe(a);
    // the other size's look did not take its place: no sheets made again
    expect(ta.get('gunner', null, null, 100)).toBe(a);
    expect(ta.get('gunner', null, null, 105)).toBe(b);
    expect(ta.kept).toBe(2);
    // the base, the same art under both guns of one size: one picture
    expect(ta.get('cannon', null, null, 100).base).toBe(a.base);
  });

  test('a look no tower draws any more is forgotten (a growing tower leaves one behind at each size)', () => {
    const ta = new TowerArt(images);
    const looks = [100, 105, 110, 115, 120, 125, 130].map((S) => ta.get('gunner', null, null, S));
    expect(ta.kept).toBe(7);
    const last = looks[6];
    // asked for since the last call: all stay once
    ta.prune(new Set([last]));
    expect(ta.kept).toBe(7);
    // neither drawn nor asked for: gone; the one a tower draws stays, as itself
    ta.prune(new Set([last]));
    expect(ta.kept).toBe(1);
    expect(ta.get('gunner', null, null, 130)).toBe(last);
    // a look asked for every frame without a tower (the placing ghost) stays
    const ghost = ta.get('cannon', null, null, 100);
    for (let i = 0; i < 4; i++) { expect(ta.get('cannon', null, null, 100)).toBe(ghost); ta.prune(new Set([last])); }
    expect(ta.kept).toBe(2);
    // and goes once the placing is over
    ta.prune(new Set([last]));
    expect(ta.kept).toBe(1);
  });
});
