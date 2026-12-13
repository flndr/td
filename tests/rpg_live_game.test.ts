// The trial of tower pictures made on the device, as the game decides it (GAME, concept/docs/next/LIVE_TOWERS_BUILD.md):
// which towers take part, baked or device-made, the fallback rules, the sizes, the words, and old stored settings.
// No browser: the decisions are pure (src/rpg/live/game.ts) and art.ts reads them.
import { describe, expect, test, afterEach } from 'bun:test';
import {
  LIVE_SECONDARIES, LIVE_SPECS, LiveTrial, SET_LIMIT_MS, boardPpt, choose, clearDevice, comboKey, deviceBoard,
  devicePortrait, failureText, inTrial, portraitPx, pptServes, putBoard, putPortrait, setShowDevice, settingNote,
  type LiveFailure,
} from '../src/rpg/live/game';
import { towerBoardArt, towerBoardArtBaked, towerPortrait, drawTower, RPG_ART, type TowerBoardArt } from '../src/rpg/art';
import { parseSettings } from '../src/rpg/game/store';

const FAILURES: LiveFailure[] = ['unsupported', 'lost', 'error', 'chunk', 'slow'];
const WEAPONS = ['gunner', 'cannon', 'missile', 'railgun', 'arc', 'beam', 'plasma'] as const;

afterEach(() => { setShowDevice(false); clearDevice(); });

/** A device-made set as the live module files it (pictures are stand-ins: only identity matters here). */
function fakeDeviceArt(ppt = 120): TowerBoardArt {
  const baked = towerBoardArtBaked('gunner', 'plain', null)!;
  const pic = { width: 1, height: 1 } as unknown as CanvasImageSource;
  const sources: Record<string, CanvasImageSource> = {};
  for (const u of baked.images) sources['live:' + u] = pic;
  return {
    ...baked, ppt, images: baked.images.map((u) => 'live:' + u), sources,
    base: { ...baked.base, image: 'live:' + baked.base.image },
    head: { ...baked.head, image: 'live:' + baked.head.image, shadowImage: 'live:' + baked.head.shadowImage },
  };
}

describe('which towers take part', () => {
  test('the Gunner: four heads alone and with each of six second weapons, 28 combinations', () => {
    let n = 0;
    for (const spec of LIVE_SPECS) {
      expect(inTrial({ weapon: 'gunner', spec, secondary: null })).toBe(true); n++;
      for (const sec of LIVE_SECONDARIES) { expect(inTrial({ weapon: 'gunner', spec, secondary: sec })).toBe(true); n++; }
    }
    expect(n).toBe(28);
  });
  test('every other gun stays baked, and so does an unknown head', () => {
    for (const w of WEAPONS.filter((x) => x !== 'gunner')) for (const spec of ['plain', 'rapid', 'heavy', 'precision'])
      expect(inTrial({ weapon: w, spec, secondary: null })).toBe(false);
    expect(inTrial({ weapon: 'gunner', spec: 'chain', secondary: null })).toBe(false);
    expect(inTrial({ weapon: 'gunner', spec: 'plain', secondary: 'nothing' })).toBe(false);
  });
  test('a second weapon equal to the gun itself counts as none', () => {
    expect(inTrial({ weapon: 'gunner', spec: 'plain', secondary: 'gunner' })).toBe(true);
    expect(comboKey({ weapon: 'gunner', spec: 'plain', secondary: 'gunner' })).toBe(comboKey({ weapon: 'gunner', spec: 'plain', secondary: null }));
  });
});

describe('baked or device-made', () => {
  test('choose: device-made only when shown and ready', () => {
    expect(choose('baked', 'device', true)).toBe('device');
    expect(choose('baked', 'device', false)).toBe('baked');
    expect(choose('baked', null, true)).toBe('baked');
    expect(choose(null, null, true)).toBe(null);
  });
  test('the board: baked while the switch is off, device-made once on and ready, baked again when off', () => {
    const dev = fakeDeviceArt();
    const baked = towerBoardArt('gunner', 'plain', null);
    putBoard(comboKey({ weapon: 'gunner', spec: 'plain', secondary: null }), dev);
    expect(towerBoardArt('gunner', 'plain', null)).toEqual(baked);
    setShowDevice(true);
    expect(towerBoardArt('gunner', 'plain', null)).toBe(dev);
    expect(towerBoardArt('gunner', null, null)).toBe(dev);
    // not ready for another combination: baked
    expect(towerBoardArt('gunner', 'rapid', null)).toEqual(towerBoardArtBaked('gunner', 'rapid', null));
    setShowDevice(false);
    expect(towerBoardArt('gunner', 'plain', null)).toEqual(baked);
  });
  test('another gun never takes a device-made set, even one filed under its name', () => {
    setShowDevice(true);
    putBoard(comboKey({ weapon: 'cannon', spec: 'plain', secondary: null }), fakeDeviceArt());
    expect(deviceBoard({ weapon: 'cannon', spec: 'plain', secondary: null })).toBe(null);
    expect(towerBoardArt('cannon', null, null)).toEqual(towerBoardArtBaked('cannon', null, null));
  });
  test('the portrait: device-made once ready, with its own ring for the framing', () => {
    const p = { layers: ['blob:a', 'blob:b'], w: 896, h: 896, box: { x: 1, y: 2, w: 3, h: 4 }, ring: { x: 5, y: 6, w: 7, h: 8 } };
    putPortrait(comboKey({ weapon: 'gunner', spec: 'heavy', secondary: 'arc' }), p);
    const baked = towerPortrait('gunner', 'heavy', 'arc');
    expect(baked?.layers.every((u) => u.startsWith('art/'))).toBe(true);
    setShowDevice(true);
    expect(towerPortrait('gunner', 'heavy', 'arc')).toBe(p);
    expect(devicePortrait({ weapon: 'gunner', spec: 'heavy', secondary: null })).toBe(null);
    clearDevice();
    expect(towerPortrait('gunner', 'heavy', 'arc')).toEqual(baked);
  });
  test('drawing takes a device-made set\'s pictures from the set, not from the loaded images', () => {
    const dev = fakeDeviceArt();
    const drawn: unknown[] = [];
    const ctx = { drawImage: (img: unknown) => drawn.push(img), imageSmoothingEnabled: true, imageSmoothingQuality: 'low' } as unknown as CanvasRenderingContext2D;
    drawTower(ctx, dev, {}, 0, 0, 120, 0);
    expect(drawn.length).toBe(2);
    expect(drawn.every((d) => d === dev.sources![dev.base.image])).toBe(true);
  });
  test('a second weapon without baked hardware gives the tower without it, as before', () => {
    const B = RPG_ART.board;
    for (const spec of LIVE_SPECS) for (const sec of LIVE_SECONDARIES) {
      const a = towerBoardArt('gunner', spec, sec);
      if (!B.heads[`gunner/${spec}`]) { expect(a).toBe(null); continue; }
      expect(a).not.toBe(null);
      expect(a!.hardware === null).toBe(!B.hardware[`gunner/${spec}+${sec}`]);
    }
  });
});

describe('the fallback', () => {
  test('the trial is off with the setting on Baked, and asks nothing', () => {
    const t = new LiveTrial();
    expect(t.on).toBe(false);
    expect(t.ask({ weapon: 'gunner', spec: 'plain', secondary: null }, 'a')).toBe(false);
  });
  test('on: a set is asked for once, never twice', () => {
    const t = new LiveTrial();
    t.setting = 'device';
    const c = { weapon: 'gunner', spec: 'plain', secondary: null };
    expect(t.ask(c, 'board:x@120')).toBe(true);
    expect(t.ask(c, 'board:x@120')).toBe(false);
    t.making('board:x@120'); t.ready('board:x@120');
    expect(t.state('board:x@120')).toBe('ready');
    expect(t.ask(c, 'board:x@120')).toBe(false);
    expect(t.ask({ weapon: 'cannon', spec: 'plain', secondary: null }, 'board:y@120')).toBe(false);
  });
  test('the first failure ends the trial for the visit and is told once', () => {
    for (const f of FAILURES) {
      const t = new LiveTrial();
      t.setting = 'device';
      t.ask({ weapon: 'gunner', spec: 'plain', secondary: null }, 'a');
      const text = t.fail(f);
      expect(text).toBe(failureText(f));
      expect(t.on).toBe(false);
      expect(t.state('a')).toBe(undefined);
      expect(t.fail('error')).toBe(null);
      expect(t.failed).toBe(f);
      // turning the setting off and on again does not bring the trial back in this visit
      t.setting = 'baked'; t.setting = 'device';
      expect(t.on).toBe(false);
      expect(t.ask({ weapon: 'gunner', spec: 'rapid', secondary: null }, 'b')).toBe(false);
    }
  });
  test('a set that takes longer than the limit counts as too slow', () => {
    expect(SET_LIMIT_MS).toBe(20_000);
    expect(LiveTrial.late(0, SET_LIMIT_MS)).toBe(false);
    expect(LiveTrial.late(0, SET_LIMIT_MS + 1)).toBe(true);
  });
  test('the words are plain: no dashes as punctuation, one sentence each', () => {
    const texts = [...FAILURES.map(failureText), settingNote('baked', null), settingNote('device', null), ...FAILURES.map((f) => settingNote('device', f))];
    for (const s of texts) {
      expect(s).not.toMatch(/ - |[–—]/);
      expect(s.endsWith('.')).toBe(true);
      expect(s).not.toMatch(/WebGL|chunk|three/i);
    }
  });
});

describe('sizes', () => {
  test('a board set is made at 1.3 times the tile asked for, in steps of 12, at most the bake\'s 312', () => {
    expect(boardPpt(117)).toBe(156);
    expect(boardPpt(78)).toBe(108);
    expect(boardPpt(400)).toBe(312);
    expect(boardPpt(117) % 12).toBe(0);
  });
  test('a set serves a tile by reduction only, and not from far too large', () => {
    expect(pptServes(156, 117)).toBe(true);
    expect(pptServes(156, 152)).toBe(true);
    expect(pptServes(120, 152)).toBe(false);
    expect(pptServes(312, 60)).toBe(false);
  });
  test('a portrait fits the largest one on the screen, at most the bake\'s 1536', () => {
    expect(portraitPx(390, 3)).toBe(896);
    expect(portraitPx(390, 2)).toBe(640);
    expect(portraitPx(1200, 3)).toBe(896);
    expect(portraitPx(390, 3) % 64).toBe(0);
  });
});

describe('the setting', () => {
  test('nothing stored: Baked', () => { expect(parseSettings(null).towers).toBe('baked'); });
  test('settings stored before the setting existed load with Baked and keep the rest', () => {
    const old = JSON.stringify({ graphics: 'low', liveScreens: false, effects: 'reduced', liveChosen: true });
    const s = parseSettings(old);
    expect(s).toEqual({ graphics: 'low', liveScreens: false, effects: 'reduced', towers: 'baked' });
  });
  test('the trial chosen is kept; anything else is Baked', () => {
    expect(parseSettings(JSON.stringify({ towers: 'device' })).towers).toBe('device');
    expect(parseSettings(JSON.stringify({ towers: 'live' })).towers).toBe('baked');
    expect(parseSettings('{not json').towers).toBe('baked');
  });
});
