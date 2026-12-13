// FACES (concept/docs/next/LIVE3D_BUILD.md): the interface's tower stills made from the 3D models. The cache of a
// visit (one draw per tower and size bucket, kept, one at a time, failures fall back to the baked pictures) and the
// choice a Portrait makes (the still with "Live 3D" once it is there, framed as the baked portrait; the baked picture
// with "Pictures", before the still is ready, and when the stage cannot make one). No browser, no WebGL.
import { describe, expect, test } from 'bun:test';
import { signal } from '@preact/signals';
import {
  BUCKETS, StillCache, alphaBox, bucketFor, connectStills, stillFor, stillRev, stillsOn, stillKey,
  type Still, type StillKind, type StillMaker, type StillSource,
} from '../src/rpg/ui/stills';
import { stillArt } from '../src/rpg/ui/portrait';
import { towerPortrait, RPG_ART } from '../src/rpg/art';

const pic = (px: number): StillSource => ({ width: px, height: px } as unknown as StillSource);
const G: StillKind = { weapon: 'gunner', spec: 'plain', secondary: null };
const GA: StillKind = { weapon: 'gunner', spec: 'rapid', secondary: 'arc' };

/** A cache whose scheduled draws run only when `flush` is called, with a maker that records what it was asked. */
function rig(make?: StillMaker) {
  const asked: string[] = [];
  const jobs: (() => void)[] = [];
  let changed = 0;
  let maker: StillMaker | null = make ?? ((k, px) => { asked.push(`${stillKey(k)}@${px}`); return pic(px); });
  const c = new StillCache(() => maker,
    async (src, px) => ({ url: `still:${px}:${asked.length}`, px, box: { x: 1, y: 2, w: 3, h: 4 } }),
    (fn) => { jobs.push(fn); }, () => { changed++; });
  const flush = async () => { while (jobs.length) { jobs.shift()!(); for (let i = 0; i < 6; i++) await Promise.resolve(); } };
  return { c, asked, flush, changed: () => changed, setMaker: (m: StillMaker | null) => { maker = m; } };
}

describe('sizes', () => {
  test('a picture takes the smallest bucket at least its size, the largest above it', () => {
    expect(bucketFor(1)).toBe(256);
    expect(bucketFor(256)).toBe(256);
    expect(bucketFor(257)).toBe(512);
    expect(bucketFor(830)).toBe(1024);
    expect(bucketFor(5000)).toBe(1024);
    expect([...BUCKETS]).toEqual([256, 512, 1024]);
  });
  test('the drawn box leaves the soft ground shadow out', () => {
    const w = 8, h = 6, px = new Uint8ClampedArray(w * h * 4);
    const set = (x: number, y: number, a: number) => { px[(y * w + x) * 4 + 3] = a; };
    set(0, 5, 158); set(7, 5, 158);            // shadow at 0.62
    set(2, 1, 255); set(5, 3, 230);            // tower
    expect(alphaBox(px, w, h)).toEqual({ x: 2, y: 1, w: 4, h: 3 });
    expect(alphaBox(new Uint8ClampedArray(16), 2, 2)).toBeNull();
  });
});

describe('the cache of a visit', () => {
  test('the first ask queues one draw; asking again does not draw again; the still is kept', async () => {
    const r = rig();
    expect(r.c.get(G, 100)).toBeNull();
    expect(r.c.get(G, 100)).toBeNull();
    expect(r.c.state(G, 256)).toBe('queued');
    await r.flush();
    expect(r.asked).toEqual(['gunner/plain+-@256']);
    const s = r.c.get(G, 100);
    expect(s?.px).toBe(256);
    expect(r.changed()).toBe(1);
    for (let i = 0; i < 5; i++) r.c.get(G, 120);
    await r.flush();
    expect(r.asked.length).toBe(1);
    expect(r.c.counts.made).toBe(1);
  });

  test('a larger still serves a smaller picture; a smaller one never serves a larger picture', async () => {
    const r = rig();
    r.c.get(G, 600); await r.flush();
    expect(r.c.get(G, 90)?.px).toBe(1024);
    expect(r.asked).toEqual(['gunner/plain+-@1024']);
    const q = rig();
    q.c.get(G, 90); await q.flush();
    expect(q.c.get(G, 400)).toBeNull();        // baked meanwhile, never an enlarged still
    await q.flush();
    expect(q.asked).toEqual(['gunner/plain+-@256', 'gunner/plain+-@512']);
    expect(q.c.get(G, 400)?.px).toBe(512);
  });

  test('form and second weapon are part of the kind', async () => {
    const r = rig();
    r.c.get(G, 100); r.c.get(GA, 100); r.c.get({ ...GA, secondary: 'cannon' }, 100);
    await r.flush();
    expect(r.asked).toEqual(['gunner/plain+-@256', 'gunner/rapid+arc@256', 'gunner/rapid+cannon@256']);
  });

  test('one draw at a time, each on a turn of its own', async () => {
    let inside = 0, most = 0;
    const r = rig(async (_k, px) => { inside++; most = Math.max(most, inside); await Promise.resolve(); inside--; return pic(px); });
    for (const w of ['gunner', 'cannon', 'missile', 'railgun', 'arc', 'beam', 'plasma'] as const) r.c.get({ weapon: w, spec: 'plain', secondary: null }, 100);
    await r.flush();
    expect(most).toBe(1);
    expect(r.c.counts.made).toBe(7);
  });

  test('a still that cannot be made stays baked and is not asked again; three in a row stop the stills', async () => {
    const r = rig(() => { throw new Error('lost'); });
    r.c.get(G, 100); await r.flush();
    expect(r.c.state(G, 256)).toBe('failed');
    expect(r.c.get(G, 100)).toBeNull();
    await r.flush();
    expect(r.c.counts.failed).toBe(1);
    expect(r.c.stopped).toBe(false);
    r.c.get(GA, 100); r.c.get({ ...G, weapon: 'cannon' }, 100); await r.flush();
    expect(r.c.stopped).toBe(true);
    r.c.get({ ...G, weapon: 'beam' }, 100); await r.flush();
    expect(r.c.counts.asked).toBe(3);
  });

  test('a maker that gives nothing (null, or a picture of no size) counts as a failure', async () => {
    const r = rig(() => null);
    r.c.get(G, 100); await r.flush();
    expect(r.c.state(G, 256)).toBe('failed');
  });

  test('an empty still (nothing drawn in it) counts as a failure: never an empty frame', async () => {
    const jobs: (() => void)[] = [];
    const dropped: string[] = [];
    const c = new StillCache(() => (_k, px) => pic(px), async (_s, px) => ({ url: 'blob:empty', px, box: null }),
      (fn) => { jobs.push(fn); }, () => {}, (s) => { dropped.push(s.url); });
    c.get(G, 100);
    while (jobs.length) { jobs.shift()!(); for (let i = 0; i < 6; i++) await Promise.resolve(); }
    expect(c.state(G, 256)).toBe('failed');
    expect(c.get(G, 100)).toBeNull();
    expect(dropped).toEqual(['blob:empty']);
  });

  test('no stage at the moment of the draw: the ask is forgotten, a later ask tries again', async () => {
    const r = rig();
    r.setMaker(null);
    r.c.get(G, 100); await r.flush();
    expect(r.c.state(G, 256)).toBe('none');
    r.setMaker((k, px) => pic(px));
    r.c.get(G, 100); await r.flush();
    expect(r.c.state(G, 256)).toBe('ready');
  });
});

describe('the choice of a Portrait', () => {
  // one connection for the visit, as the game makes it: a switch and a maker the test controls
  const on = signal(false);
  const made: string[] = [];
  let fail = false;
  const jobs: (() => void)[] = [];
  connectStills({ on, maker: () => (k, px) => { if (fail) throw new Error('x'); made.push(`${stillKey(k)}@${px}`); return pic(px); } },
    async (_s, px): Promise<Still> => ({ url: `blob:still-${made.length}`, px, box: { x: 10, y: 20, w: 30, h: 40 } }),
    (fn) => { jobs.push(fn); });
  const flush = async () => { while (jobs.length) { jobs.shift()!(); for (let i = 0; i < 6; i++) await Promise.resolve(); } };

  test('"Pictures": no still is asked, the baked picture shows', async () => {
    on.value = false;
    const baked = towerPortrait('gunner', null, null);
    expect(stillsOn()).toBe(false);
    expect(stillArt('gunner', 'plain', null, baked, 300, 0.78)).toBeNull();
    expect(stillFor(G, 300)).toBeNull();
    await flush();
    expect(made).toEqual([]);
  });

  test('"Live 3D": baked until the still is there, then the still in the baked framing', async () => {
    const rev0 = stillRev.value;
    on.value = true;
    expect(stillRev.value).toBeGreaterThan(rev0);        // every Portrait draws again when the setting changes
    const baked = towerPortrait('gunner', null, null)!;
    expect(stillArt('gunner', 'plain', null, baked, 0, 0.78)).toBeNull();   // not measured yet: nothing asked
    expect(made).toEqual([]);
    expect(stillArt('gunner', 'plain', null, baked, 126, 0.78)).toBeNull();  // the tray at dpr 3: baked meanwhile
    await flush();
    expect(made).toEqual(['gunner/plain+-@256']);   // the tray, the card and the dragged tower share one: 256
    const a = stillArt('gunner', 'plain', null, baked, 126, 0.78)!;
    expect(a.layers).toEqual(['blob:still-1']);
    expect(a.w).toBe(256);
    // the baked boxes scaled to the still: the tower stands where the baked one stood
    const k = 256 / RPG_ART.portrait.size;
    expect(a.box!.x).toBeCloseTo(baked.box!.x * k, 6);
    expect(a.box!.w).toBeCloseTo(baked.box!.w * k, 6);
    expect(a.ring!.w).toBeCloseTo(RPG_ART.portrait.base!.box!.w * k, 6);
  });

  test('a combination the baked pictures lack in part takes the still\'s own box', async () => {
    on.value = true;
    // a second weapon whose hardware was never baked for this head, if any; else any secondary of a head
    const heads = Object.keys(RPG_ART.portrait.layers).filter((k) => !k.includes('+'));
    let pick: { w: string; s: string; sec: string } | null = null;
    for (const h of heads) {
      const [w, s] = h.split('/') as [string, string];
      for (const sec of ['gunner', 'cannon', 'missile', 'railgun', 'arc', 'beam', 'plasma']) {
        if (sec !== w && !RPG_ART.portrait.layers[`${h}+${sec}`]) { pick = { w, s, sec }; break; }
      }
      if (pick) break;
    }
    if (!pick) return;   // every hardware baked: nothing to test
    const baked = towerPortrait(pick.w as never, pick.s, pick.sec as never);
    stillArt(pick.w as never, pick.s, pick.sec as never, baked, 600, 0.78);
    await flush();
    const a = stillArt(pick.w as never, pick.s, pick.sec as never, baked, 600, 0.78)!;
    expect(a.box).toEqual({ x: 10, y: 20, w: 30, h: 40 });
  });

  test('back to "Pictures": the baked picture again at once, the stills kept for later', async () => {
    on.value = false;
    const baked = towerPortrait('gunner', null, null);
    expect(stillArt('gunner', 'plain', null, baked, 126, 0.78)).toBeNull();
    on.value = true;
    expect(stillArt('gunner', 'plain', null, baked, 126, 0.78)?.layers).toEqual(['blob:still-1']);
    await flush();
    expect(made.filter((m) => m === 'gunner/plain+-@256').length).toBe(1);
  });

  test('a second weapon equal to the weapon is no second weapon', async () => {
    on.value = true;
    const before = made.length;
    stillArt('cannon', 'plain', 'cannon', towerPortrait('cannon', null, 'cannon'), 100, 0.78);
    await flush();
    expect(made.slice(before)).toEqual(['cannon/plain+-@256']);
  });

  test('when the stage keeps failing, the stills stop and every Portrait is baked again', async () => {
    on.value = true;
    fail = true;
    for (const w of ['missile', 'railgun', 'arc'] as const) stillArt(w, 'plain', null, towerPortrait(w, null, null), 100, 0.78);
    await flush();
    expect(stillsOn()).toBe(false);
    expect(stillArt('gunner', 'plain', null, towerPortrait('gunner', null, null), 126, 0.78)).toBeNull();
  });
});
