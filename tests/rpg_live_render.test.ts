// The device renderer (src/rpg/live/render): what can be tested without a browser. The data's shape and the
// frame packing, the muzzle and ground points against the baked ones (src/rpg/art/manifest.ts) for every Gunner
// head at every facing, the models against art/rpg/tower.js (same fingerprints), the constants against the art, and
// the budget and cancel logic with a fake clock.
import { describe, expect, test } from 'bun:test';
import { RPG_ART } from '../src/rpg/art/manifest';
import { LIVE_SCOPE, LIVE_QUALITY, liveCovers, liveQuality, liveQualityKey, liveBoardPpt, liveFacing, LiveRenderError } from '../src/rpg/live/render/common';
import { layoutShelves, layoutIsClean, pointPair, projectTiles, scalePoint } from '../src/rpg/live/render/packing';
import { runSteps, newProgress, makeJob, JobQueue, copyProgress, type Step } from '../src/rpg/live/render/schedule';
import { assembleTower, muzzlePoints, windowFor } from '../src/rpg/live/render/models';
import { yawForFacing, project, setLighting } from '../src/rpg/live/render/artlib';
// @ts-ignore: plain ES module of the art kit, no declarations
import { QUICK_SUN, QUICK_SKY } from '../art/kit/engine-quick.js';
import { PORTRAIT_WIN, PORTRAIT_AIM, PORTRAIT_SHADOW_K, PORTRAIT_BLUR_AT_1536, rimLook } from '../src/rpg/live/render/engine';
import * as entry from '../src/rpg/live/render/index';
// @ts-ignore: plain ES module of the tower art, no declarations
import { assemble } from '../art/rpg/tower.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import { fingerprintOf } from '../art/rpg/fingerprint.js';
// @ts-ignore: plain ES module of the tower art, no declarations
import { PORTRAIT } from '../art/rpg/portrait.js';

const GUNNER = LIVE_SCOPE.gunner;

describe('scope and options', () => {
  test('the Gunner, its four heads and six second weapons, in one list', () => {
    expect(Object.keys(LIVE_SCOPE)).toEqual(['gunner']);
    expect([...GUNNER.specs]).toEqual(['plain', 'rapid', 'heavy', 'precision']);
    expect([...GUNNER.secondaries].sort()).toEqual(['arc', 'beam', 'cannon', 'missile', 'plasma', 'railgun']);
    expect(liveCovers('gunner', 'heavy', 'arc')).toBe(true);
    expect(liveCovers('gunner', null, null)).toBe(true);
    expect(liveCovers('gunner', 'rapid', 'gunner')).toBe(true);
    expect(liveCovers('cannon', 'plain', null)).toBe(false);
    expect(liveCovers('gunner', 'gatling', null)).toBe(false);
  });
  test('quality presets and the key KEEP files them under', () => {
    expect(LIVE_QUALITY.bake).toEqual({ samples: 2, lights: 1, glow: true, layerShadows: true, rim: true, detail: true, shadowMap: 1024, lighting: 'passes' });
    expect(liveQuality()).toEqual(LIVE_QUALITY.phone);
    expect(liveQuality({ samples: 1 }).samples).toBe(1);
    expect(liveQuality({ samples: 1 }).lights).toBe(LIVE_QUALITY.phone.lights);
    const k = liveQualityKey(LIVE_QUALITY.fast);
    expect(Object.values(k).every((v) => ['string', 'number', 'boolean'].includes(typeof v))).toBe(true);
  });
  test('quick: the phone\'s options with every light in one render, kept apart from the other qualities', () => {
    const { lighting, ...rest } = LIVE_QUALITY.quick;
    expect(lighting).toBe('single');
    expect(rest).toEqual((({ lighting: _l, ...r }) => r)(LIVE_QUALITY.phone));
    for (const n of ['bake', 'phone', 'fast'] as const) expect(LIVE_QUALITY[n].lighting).toBe('passes');
    expect(liveQuality('quick')).toEqual(LIVE_QUALITY.quick);
    expect(liveQuality({ samples: 1 }).lighting).toBe('passes');
    // the other qualities' keys are as before quick existed (kept sets stay found); quick's differs from the phone's
    expect(Object.keys(liveQualityKey(LIVE_QUALITY.phone)).sort()).toEqual(['detail', 'glow', 'layerShadows', 'lights', 'rim', 'samples', 'shadowMap']);
    expect(JSON.stringify(liveQualityKey(LIVE_QUALITY.quick))).not.toBe(JSON.stringify(liveQualityKey(LIVE_QUALITY.phone)));
    expect(liveQualityKey(LIVE_QUALITY.quick).lighting).toBe('single');
  });
  test('the kit\'s lighting switch: the bake\'s way unless quick sets it, and put back', () => {
    expect(setLighting('passes')).toBe('passes');
    expect(setLighting('single')).toBe('passes');
    expect(setLighting('passes')).toBe('single');
    // an unknown value (an older kept quality without the field) is the bake's way
    expect(setLighting(undefined as unknown as 'passes')).toBe('passes');
    expect(setLighting('passes')).toBe('passes');
    // shadow-casting lights of the single render: within what a phone's 16 texture units allow with the environment
    expect(QUICK_SUN + QUICK_SKY).toBeLessThanOrEqual(8);
  });
  test('pixels a tile the game asks for', () => {
    expect(liveBoardPpt(39, 3)).toBe(120);
    expect(liveBoardPpt(26, 2)).toBe(60);
    expect(liveBoardPpt(30, 3)).toBe(96);
    expect(liveBoardPpt(39, 3, 2)).toBe(240);
    expect(liveBoardPpt(5, 1)).toBe(24);
  });
  test('facing of an angle for 16, 32 and 64 facings', () => {
    expect(liveFacing(0, 16)).toBe(0);
    expect(liveFacing(Math.PI / 2, 16)).toBe(4);
    expect(liveFacing(-Math.PI / 2, 32)).toBe(24);
    expect(liveFacing(Math.PI, 64)).toBe(32);
  });
  test('the entry has no renderer in it and answers without a page', () => {
    expect(entry.liveRenderSupport().ok).toBe(false);
    entry.setLivePretend('pretending');
    expect(entry.liveRenderSupport().why).toBe('pretending');
    entry.setLivePretend(null);
    expect(typeof entry.loadLiveRenderer).toBe('function');
  });
});

describe('frame packing', () => {
  const pieces = Array.from({ length: 64 }, (_, i) => ({ w: 60 + ((i * 37) % 50), h: 50 + ((i * 53) % 70), ax: 30.256 + i, ay: 40.5 }));
  test('frames in input order, inside the atlas, no overlap, anchors kept', () => {
    const l = layoutShelves(pieces);
    expect(l.frames.length).toBe(64);
    expect(layoutIsClean(l)).toBe(true);
    l.frames.forEach((f, i) => { expect(f[2]).toBe(pieces[i].w); expect(f[3]).toBe(pieces[i].h); expect(f[4]).toBe(Math.round(pieces[i].ax * 100) / 100); expect(f[5]).toBe(40.5); });
  });
  test('roughly square, and deterministic', () => {
    const l = layoutShelves(pieces);
    expect(l.width / l.height).toBeGreaterThan(0.5);
    expect(l.width / l.height).toBeLessThan(2);
    expect(layoutShelves(pieces)).toEqual(l);
  });
  test('a narrow maxW still holds the widest piece', () => {
    const l = layoutShelves([{ w: 300, h: 10, ax: 0, ay: 0 }, { w: 20, h: 10, ax: 0, ay: 0 }], 64);
    expect(l.width).toBeGreaterThanOrEqual(302);
    expect(layoutIsClean(l)).toBe(true);
  });
});

describe('projection and points', () => {
  test('the pure projection is the kit camera\'s', () => {
    for (const v of [[0.3, 0.5, -0.2], [-0.7, 0, 0.4], [0.1, 1.1, 0.9]] as const) {
      const a = projectTiles(v[0], v[1], v[2]), b = project(v[0], v[1], v[2]);
      expect(a[0]).toBeCloseTo(b.x, 10);
      expect(a[1]).toBeCloseTo(b.y, 10);
    }
  });
  test('scaling points between pixels a tile', () => {
    expect(scalePoint([24, -12], 96, 312)).toEqual([78, -39]);
    expect(pointPair(0, 0, 0, 96)).toEqual([[0, 0], [0, 0]]);
  });

  // every Gunner head, every facing: the device's muzzle and ground points, scaled to 312 px a tile, agree with
  // the baked ones (which are rounded to 0.1 px at 312)
  for (const spec of GUNNER.specs) {
    test(`muzzles and grounds of gunner/${spec} agree with the bake`, async () => {
      const baked = RPG_ART.board.heads[`gunner/${spec}`];
      expect(baked).toBeDefined();
      const t = await assembleTower({ weapon: 'gunner', spec, secondary: null });
      for (const ppt of [60, 96, 120]) {
        for (let f = 0; f < 16; f++) {
          t.turn.rotation.y = yawForFacing(f, 16);
          const { muzzles, grounds } = muzzlePoints(t, ppt);
          expect(muzzles.length).toBe(baked.muzzles[f].length);
          muzzles.forEach((m, b) => {
            const s = scalePoint(m, ppt, 312), g = scalePoint(grounds[b], ppt, 312);
            expect(Math.abs(s[0] - baked.muzzles[f][b][0])).toBeLessThan(0.12);
            expect(Math.abs(s[1] - baked.muzzles[f][b][1])).toBeLessThan(0.12);
            expect(Math.abs(g[0] - baked.grounds[f][b][0])).toBeLessThan(0.12);
            expect(Math.abs(g[1] - baked.grounds[f][b][1])).toBeLessThan(0.12);
          });
        }
      }
    });
  }
  test('a second weapon does not move the muzzles', async () => {
    const a = await assembleTower({ weapon: 'gunner', spec: 'heavy', secondary: 'railgun' });
    const b = await assembleTower({ weapon: 'gunner', spec: 'heavy', secondary: null });
    a.turn.rotation.y = b.turn.rotation.y = yawForFacing(5, 16);
    expect(muzzlePoints(a, 96)).toEqual(muzzlePoints(b, 96));
  });
});

describe('models', () => {
  test('every Gunner combination is the same model as art/rpg/tower.js builds (fingerprints)', async () => {
    for (const spec of GUNNER.specs) for (const sec of [null, ...GUNNER.secondaries]) {
      const mine = await assembleTower({ weapon: 'gunner', spec, secondary: sec });
      const theirs = await assemble('gunner', spec, sec);
      expect(`${spec}+${sec}:${fingerprintOf(mine.root)}`).toBe(`${spec}+${sec}:${fingerprintOf(theirs.root)}`);
    }
  }, 120000);
  test('the window holds the tower at every facing, whole pixels, sizes in steps of 8 px', async () => {
    const t = await assembleTower({ weapon: 'gunner', spec: 'precision', secondary: 'beam' });
    const w = windowFor(t.root, t.turn, 96, 16);
    expect(Math.abs(w.x0 * 96 - Math.round(w.x0 * 96))).toBeLessThan(1e-6);
    expect(Math.round(w.w * 96) % 8).toBe(0);
    expect(Math.round(w.h * 96) % 8).toBe(0);
    // the Sniper's barrel reaches about 0.9 tile: the window must hold it both ways
    expect(w.x0).toBeLessThan(-0.85);
    expect(w.x0 + w.w).toBeGreaterThan(0.85);
  });
});

describe('constants agree with the art', () => {
  test('portrait window, aim, shadow and blur', () => {
    expect(PORTRAIT_WIN).toEqual(PORTRAIT.win);
    expect(PORTRAIT_AIM).toEqual(PORTRAIT.aim);
    expect(PORTRAIT.size).toBe(1536);
    expect(PORTRAIT_SHADOW_K).toBe(0.62);
    expect(PORTRAIT_BLUR_AT_1536).toBe(18);
  });
  test('the rim keeps its strength at 312 and is scaled down at phone sizes', () => {
    const k96 = (rimLook(96).rim as { k: number }).k;
    expect(rimLook(312)).toEqual({});
    expect(rimLook(291)).toEqual({});
    expect(k96).toBeLessThan(0.25);
    expect(k96).toBeGreaterThan(0.15);
  });
});

describe('budget and cancelling (fake clock)', () => {
  const clock = () => {
    let t = 0;
    return { now: () => t, advance: (ms: number) => { t += ms; } };
  };
  const steps = (c: ReturnType<typeof clock>, ms: number[], kind = (i: number) => 'k' + (i % 2)): Step[] => ms.map((d, i) => ({ kind: kind(i), run: () => c.advance(d) }));

  test('steps are packed into slices within the budget', async () => {
    const c = clock();
    let waits = 0;
    const p = newProgress();
    await runSteps(steps(c, Array(12).fill(2), () => 'same'), { budgetMs: 8, now: c.now, wait: async () => { waits++; }, stop: () => null }, p, () => undefined);
    expect(p.done).toBe(12);
    // four steps of 2 ms a slice (the first step of a kind always runs; its cost is then known)
    expect(p.slices).toBe(3);
    expect(waits).toBe(3);
    expect(p.longestSliceMs).toBeLessThanOrEqual(8);
    expect(p.overBudget).toBe(0);
    expect(p.busyMs).toBe(24);
  });
  test('a step longer than the budget runs alone and is counted', async () => {
    const c = clock();
    const p = newProgress();
    await runSteps(steps(c, [3, 20, 3, 20, 3], (i) => (i % 2 ? 'big' : 'small')), { budgetMs: 8, now: c.now, wait: async () => undefined, stop: () => null }, p, () => undefined);
    expect(p.done).toBe(5);
    expect(p.longestSliceMs).toBe(20);
    expect(p.overBudget).toBe(2);
    expect(p.firstSliceMs).toBe(3);
  });
  test('the next step is not started when its last cost would overrun', async () => {
    const c = clock();
    const p = newProgress();
    const sizes: number[] = [];
    let slice = 0;
    await runSteps(steps(c, [5, 5, 5, 5, 5, 5], () => 'five'), { budgetMs: 12, now: c.now, wait: async () => { sizes.push(slice); slice = 0; }, stop: () => null }, p, () => { slice = p.done; });
    // 5 + 5 fits 12, a third 5 would not
    expect(p.longestSliceMs).toBe(10);
    expect(p.slices).toBe(3);
  });
  test('cancelling stops before the next step', async () => {
    const c = clock();
    let cancelled = false, ran = 0;
    const st: Step[] = Array.from({ length: 10 }, (_, i) => ({ kind: 'x', run: () => { ran++; c.advance(4); if (i === 2) cancelled = true; } }));
    const p = newProgress();
    const err = await runSteps(st, { budgetMs: 100, now: c.now, wait: async () => undefined, stop: () => (cancelled ? new LiveRenderError('cancelled', 'cancelled') : null) }, p, () => undefined).catch((e) => e);
    expect(err).toBeInstanceOf(LiveRenderError);
    expect((err as LiveRenderError).code).toBe('cancelled');
    expect(ran).toBe(3);
  });
  test('a failing step rejects with code failed', async () => {
    const c = clock();
    const err = await runSteps([{ kind: 'x', run: () => { throw new Error('boom'); } }], { budgetMs: 8, now: c.now, wait: async () => undefined, stop: () => null }, newProgress(), () => undefined).catch((e) => e);
    expect((err as LiveRenderError).code).toBe('failed');
    expect((err as LiveRenderError).message).toBe('boom');
  });
  test('the time is counted by kind of step: how many, summed and longest', async () => {
    const c = clock();
    const p = newProgress();
    expect(p.kinds).toEqual({});
    await runSteps(steps(c, [5, 30, 2, 40, 3, 10], (i) => ['build', 'A', 'C', 'A', 'C', 'pack'][i]), { budgetMs: 8, now: c.now, wait: async () => undefined, stop: () => null }, p, () => undefined);
    expect(p.kinds).toEqual({
      build: { n: 1, ms: 5, longest: 5 },
      A: { n: 2, ms: 70, longest: 40 },
      C: { n: 2, ms: 5, longest: 3 },
      pack: { n: 1, ms: 10, longest: 10 },
    });
    const sum = Object.values(p.kinds).reduce((s, k) => s + k.ms, 0);
    expect(sum).toBe(p.busyMs);
  });
  test('a step that fails or is cancelled is not counted; the kinds of one job are its own', async () => {
    const c = clock();
    const p = newProgress(), q = newProgress();
    let stop = false;
    const st: Step[] = [{ kind: 'A', run: () => { c.advance(4); stop = true; } }, { kind: 'A', run: () => c.advance(4) }];
    await runSteps(st, { budgetMs: 100, now: c.now, wait: async () => undefined, stop: () => (stop ? new LiveRenderError('cancelled', 'cancelled') : null) }, p, () => undefined).catch(() => undefined);
    expect(p.kinds).toEqual({ A: { n: 1, ms: 4, longest: 4 } });
    await runSteps([{ kind: 'x', run: () => { throw new Error('boom'); } }], { budgetMs: 8, now: c.now, wait: async () => undefined, stop: () => null }, q, () => undefined).catch(() => undefined);
    expect(q.kinds).toEqual({});
    expect(p.kinds).not.toBe(q.kinds);
  });
  test('the finer split inside steps is added to the kind of the step', async () => {
    const c = clock();
    const p = newProgress();
    let draw = 0, read = 0, calls = 0;
    const inner = () => { calls++; const r = { draw, wait: 1, read }; draw = 0; read = 0; return r; };
    const st: Step[] = [
      { kind: 'A', run: () => { c.advance(10); draw += 3; read += 2; } },
      { kind: 'A', run: () => { c.advance(12); draw += 4; read += 2; } },
      { kind: 'C', run: () => { c.advance(1); } },
    ];
    await runSteps(st, { budgetMs: 100, now: c.now, wait: async () => undefined, stop: () => null, inner }, p, () => undefined);
    expect(calls).toBe(6); // before and after each step
    expect(p.kinds.A).toEqual({ n: 2, ms: 22, longest: 12, parts: { draw: 7, wait: 2, read: 4 } });
    expect(p.kinds.C).toEqual({ n: 1, ms: 1, longest: 1, parts: { draw: 0, wait: 1, read: 0 } });
  });
  test('copying a progress copies its kinds, never shares them', () => {
    const a = newProgress(3);
    a.kinds.A = { n: 1, ms: 5, longest: 5, parts: { draw: 2 } };
    const b = copyProgress(newProgress(), a);
    expect(b.kinds).toEqual(a.kinds);
    expect(b.kinds).not.toBe(a.kinds);
    a.kinds.A.n = 9; a.kinds.A.parts!.draw = 9;
    expect(b.kinds.A.n).toBe(1);
    expect(b.kinds.A.parts!.draw).toBe(2);
    expect(b.steps).toBe(3);
    // an older kept set without kinds copies as none
    const old = { ...newProgress() } as Partial<ReturnType<typeof newProgress>>;
    delete old.kinds;
    expect(copyProgress(newProgress(), old as ReturnType<typeof newProgress>).kinds).toEqual({});
  });
  test('jobs run one at a time, in order; a job cancelled before it starts never runs', async () => {
    const q = new JobQueue();
    const order: string[] = [];
    const mk = (name: string, ms: number) => makeJob(q, async () => { order.push(name + '>'); await new Promise((r) => setTimeout(r, ms)); order.push('<' + name); return name; });
    const a = mk('a', 20), b = mk('b', 1), c = mk('c', 1);
    b.cancel();
    expect(await a.done).toBe('a');
    const eb = await b.done.catch((e) => e);
    expect((eb as LiveRenderError).code).toBe('cancelled');
    expect(await c.done).toBe('c');
    expect(order).toEqual(['a>', '<a', 'c>', '<c']);
  });
  test('an AbortSignal cancels a job', async () => {
    const q = new JobQueue();
    const ctl = new AbortController();
    ctl.abort();
    const j = makeJob(q, async () => 1, ctl.signal);
    expect(((await j.done.catch((e) => e)) as LiveRenderError).code).toBe('cancelled');
  });
});
