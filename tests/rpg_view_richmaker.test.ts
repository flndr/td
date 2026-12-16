// The making of the richer pictures (src/rpg/view/richpics.ts Maker), on stand-in canvases that count what is done
// to them: an art's facings are drawn from its images onto a processor side canvas (never from a sheet on the
// graphics chip) and read a small number of times however many facings it has; nothing is made when the board asks
// in the middle of a frame; what was asked for is made first at the next frame's start; a frame's making is
// bounded; scratch canvases are reused; a stand-in gets no pictures.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { Maker, Pages, type LookArt } from '../src/rpg/view/richpics';
import type { Images, PF } from '../src/rpg/view/atlas';
import { TowerArt } from '../src/rpg/view/towers';

let made = 0;
/** The sheets' pages (on the graphics chip). A page drawn onto a processor side canvas, or read, is the slow
 *  crossing that must not happen. */
const pages = new Set<unknown>();
let crossings = 0, fromImages = 0, reads = 0;
function fakeCanvas(): HTMLCanvasElement {
  const c = { width: 1, height: 1 } as unknown as HTMLCanvasElement;
  let cpu = false;
  const g = {
    canvas: c, globalAlpha: 1, globalCompositeOperation: 'source-over', imageSmoothingEnabled: true, imageSmoothingQuality: 'low',
    drawImage(src: unknown) { if (pages.has(src) && cpu) crossings++; else if ((src as { art?: boolean }).art) fromImages++; },
    putImageData() {}, clearRect() {}, setTransform() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
    // a light strip all over: every pixel bright orange and opaque
    getImageData(_x: number, _y: number, w: number, h: number) {
      reads++;
      if (pages.has(c) || !cpu) crossings++;
      const data = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < data.length; i += 4) { data[i] = 255; data[i + 1] = 150; data[i + 2] = 40; data[i + 3] = 255; }
      return { data, width: w, height: h };
    },
  };
  (c as unknown as { getContext: (t: string, o?: { willReadFrequently?: boolean }) => unknown }).getContext = (_t, o) => { if (o?.willReadFrequently) cpu = true; return g; };
  made++;
  return c;
}

const g0 = globalThis as unknown as { document?: unknown };
let keep: unknown;
beforeAll(() => { keep = g0.document; g0.document = { createElement: () => fakeCanvas() }; });
afterAll(() => { g0.document = keep; });

/** A look of n facings: its sheets' pages (the graphics chip's) and the images they were reduced from. */
function art(n: number, size = 40): LookArt & { heads: PF[]; hw: PF[]; shadows: PF[]; base: PF } {
  const hp = fakeCanvas(), wp = fakeCanvas(), sp = fakeCanvas(), bp = fakeCanvas();
  for (const c of [hp, wp, sp, bp]) pages.add(c);
  hp.width = n * size; hp.height = size; wp.width = n * size; wp.height = size; sp.width = n * size; sp.height = size;
  const at = (c: HTMLCanvasElement, i: number): PF => ({ c, x: i * size, y: 0, w: size, h: size, ax: size / 2, ay: size * 0.7 });
  const img = { art: true, width: n * 100, height: 100 } as unknown as CanvasImageSource;
  const from = (i: number) => ({ img, fr: [i * 100, 0, 100, 100, 50, 70] as const, k: size / 100 });
  const ix = Array.from({ length: n }, (_, i) => i);
  return {
    heads: ix.map((i) => at(hp, i)), hw: ix.map((i) => at(wp, i)), shadows: ix.map((i) => at(sp, i)), base: at(bp, 0),
    src: { head: ix.map(from), hw: ix.map(from), base: from(0), shadow: ix.map(from) },
  };
}
/** Frames until nothing waits (each: the maker's step at the frame's start). */
function run(m: Maker, from: number): number { let f = from; for (; f < from + 400 && m.waiting; f++) m.step(f); return f; }

describe('the richer pictures, made art by art', () => {
  test('nothing crosses back from the graphics chip: lights from the art\'s images, shadows without a read', () => {
    crossings = 0; fromImages = 0; reads = 0;
    const m = new Maker(new Pages(1024), 60);
    const a = art(16);
    m.look(a);
    expect(m.waiting).toBe(3);
    // nothing yet: the making is the frames' work
    expect(fromImages).toBe(0);
    run(m, 1);
    expect(m.waiting).toBe(0);
    // each light art's image drawn once (reduced onto a processor side canvas; the facings are drawn from that):
    // the head's (its hardware is on the same image here) and the base's
    expect(fromImages).toBe(2);
    expect(crossings).toBe(0);
    expect(m.n.copies).toBe(0);
    // the head art: read once as drawn and once when all its facings are made; the base the same; the shadows never
    expect(m.n.reads).toBe(4);
    expect(reads).toBe(4);
    expect(m.n.made).toBe(33);
    // every picture ready, made no more
    for (let i = 0; i < 16; i++) { expect(m.lightOf(a.heads[i])).toBeTruthy(); expect(m.shadowOf(a.shadows[i])).toBeTruthy(); }
    expect(m.lightOf(a.base)).toBeTruthy();
    expect(m.n.reads).toBe(4);
    expect(m.n.made).toBe(33);
  });

  test('nothing is made when the board asks in the middle of a frame; what it asked for goes first', () => {
    const keepMs = Maker.STEP_MS;
    Maker.STEP_MS = 0; // one piece of work a frame
    try {
      const m = new Maker(new Pages(1024), 60);
      const a = art(16), b = art(16);
      m.look(a); m.look(b);
      m.step(1); // a's image reduced
      const before = { ...m.n };
      fromImages = 0; crossings = 0;
      // the board draws: b's head facing 7 and its shadow are not there
      expect(m.lightOf(b.heads[7])).toBeUndefined();
      expect(m.shadowOf(b.shadows[7])).toBeUndefined();
      expect(m.n.made).toBe(before.made);
      expect(m.n.reads).toBe(before.reads);
      expect(fromImages).toBe(0);
      // the next frames' starts: b's image reduced, that facing drawn, masked, cut: four pieces
      let f = 2;
      for (; f < 2 + 4; f++) m.step(f);
      expect(m.lightOf(b.heads[7])).toBeTruthy();
      // then the rest of b's head drawn (15 facings), and its shadow (one piece)
      for (; f < 2 + 4 + 15 + 1; f++) m.step(f);
      expect(m.shadowOf(b.shadows[7])).toBeTruthy();
      expect(m.n.now).toBe(2);
      // ahead of a's art, which came first in the queue
      expect(m.n.ahead).toBe(0);
      expect(m.lightOf(a.heads[1])).toBeUndefined();
      Maker.STEP_MS = 1e9;
      m.step(f);
      expect(m.waiting).toBe(0);
      expect(m.n.made).toBe(66);
      expect(m.lightOf(a.heads[1])).toBeTruthy();
      expect(m.lightOf(b.heads[3])).toBeTruthy();
    } finally { Maker.STEP_MS = keepMs; }
  });

  test('a frame does at least one piece of the making and stops at its budget', () => {
    const keepMs = Maker.STEP_MS;
    try {
      const a = art(16);
      Maker.STEP_MS = 0;
      const slow = new Maker(new Pages(1024), 60);
      slow.look({ ...a, base: null, shadows: [] });
      // one piece a frame: the image reduced, 16 facings drawn, the art read, then a facing made in each
      for (let f = 1; f <= 17; f++) slow.step(f);
      expect(slow.n.reads).toBe(0);
      expect(slow.started.px).toBeGreaterThan(0);
      slow.step(18);
      expect(slow.n.reads).toBe(1);
      expect(slow.n.ahead).toBe(0);
      slow.step(19);
      expect(slow.n.ahead).toBe(1);
      slow.step(20);
      expect(slow.n.ahead).toBe(2);
      expect(slow.n.busyFrames).toBe(20);
      Maker.STEP_MS = 1e9;
      const fast = new Maker(new Pages(1024), 60);
      fast.look(art(16));
      fast.step(1);
      expect(fast.waiting).toBe(0);
      expect(fast.n.made).toBe(33);
      expect(fast.n.busyFrames).toBe(1);
    } finally { Maker.STEP_MS = keepMs; }
  });

  test('scratch canvases are reused: a few for any number of arts', () => {
    const m = new Maker(new Pages(1024), 60);
    for (let k = 0; k < 6; k++) m.look(art(16));
    run(m, 1);
    expect(m.waiting).toBe(0);
    expect(m.n.made).toBe(6 * 33);
    // an art's two canvases while it is made, three for a facing, one for packing
    expect(m.n.canvases).toBeLessThanOrEqual(10);
    const before = m.n.canvases;
    m.look(art(16));
    run(m, 500);
    expect(m.n.canvases).toBe(before);
    expect(m.started.px).toBe(0);
  });

  test('a stand-in (no images) gets no pictures: no glow, the plain shadow', () => {
    const m = new Maker(new Pages(1024), 60);
    const a = art(16);
    m.look({ heads: a.heads, hw: a.hw, base: a.base, shadows: a.shadows, src: null });
    expect(m.waiting).toBe(0);
    expect(m.lightOf(a.heads[5])).toBeNull();
    expect(m.shadowOf(a.shadows[5])).toBeUndefined();
    m.step(1);
    expect(m.n.made).toBe(0);
  });

  test('a look given up half made is made again when it comes back', () => {
    const keepMs = Maker.STEP_MS;
    Maker.STEP_MS = 0;
    try {
      const m = new Maker(new Pages(1024), 60);
      const a = art(16);
      m.look(a);
      m.step(1); m.step(2); m.step(3); // the head's image reduced, two facings drawn
      m.drop(a.heads, a.shadows);
      expect(m.waiting).toBe(1); // the base stays
      expect(m.started.px).toBe(0);
      expect(m.lightOf(a.heads[0])).toBeNull();
      m.look(a);
      expect(m.waiting).toBe(3);
      Maker.STEP_MS = 1e9;
      m.step(4);
      expect(m.waiting).toBe(0);
      expect(m.lightOf(a.heads[0])).toBeTruthy();
    } finally { Maker.STEP_MS = keepMs; }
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
