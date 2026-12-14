// The richer effects (src/rpg/view/rich.ts, richpics.ts): the parts that run without a canvas. The setting's three
// levels and what an old save means; the light strips' mask; the breathing (smooth, never a flicker); a dying
// enemy's fade; what the richer layer adds for the fight's events, and that it adds nothing unless the setting is
// "Richer" (Standard and Reduced draw as before).
import { describe, expect, test } from 'bun:test';
import { effectsFrom } from '../src/rpg/game/store';
import { Fx, FX_GLOW, FX_IMPACT, FX_RING, Particles, P_EMBER, P_SPARK } from '../src/rpg/view/fx';
import { TINTS } from '../src/rpg/view/palette';
import { breath, dyingLook, DYING_LIFE, MAX_DYING, RichLayer, type RichHost } from '../src/rpg/view/rich';
import { lightMask, softAcross } from '../src/rpg/view/richpics';
import type { EnemyView, FightEvent, TowerView } from '../src/rpg/sim';
import type { PF } from '../src/rpg/view/atlas';

describe('the effects setting', () => {
  test('Richer is the default, also for a save that wrote the old default', () => {
    expect(effectsFrom(null)).toBe('rich');
    expect(effectsFrom({})).toBe('rich');
    expect(effectsFrom({ effects: 'full' })).toBe('rich');
    expect(effectsFrom({ effects: 'nonsense' })).toBe('rich');
  });
  test('a level the player chose is kept', () => {
    expect(effectsFrom({ effects: 'reduced' })).toBe('reduced');
    expect(effectsFrom({ effects: 'full', effectsChosen: true })).toBe('full');
    expect(effectsFrom({ effects: 'rich', effectsChosen: true })).toBe('rich');
  });
});

describe('the pictures', () => {
  test('the light strips: only bright, strongly coloured pixels keep their alpha', () => {
    const px = [
      255, 150, 30, 255, // the orange strip: kept
      40, 220, 255, 255, // a cyan strip: kept
      200, 200, 200, 255, // bright grey metal: gone
      90, 40, 10, 255, // dark orange: gone
      255, 140, 0, 40, // nearly transparent: gone
    ];
    lightMask(px);
    expect(px[3]).toBeGreaterThan(200);
    expect(px[7]).toBeGreaterThan(200);
    expect(px[11]).toBe(0);
    expect(px[15]).toBe(0);
    expect(px[19]).toBe(0);
  });
  test('the soft halo falls off smoothly from its middle', () => {
    expect(softAcross(0)).toBe(1);
    expect(softAcross(0.5)).toBeLessThan(softAcross(0.25));
    expect(softAcross(1)).toBeLessThan(0.02);
  });
});

describe('the look over time', () => {
  test('the towers breathe slowly between 0.4 and 1, every 2 seconds: never a jump from one frame to the next', () => {
    let lo = 9, hi = -9, step = 0;
    for (let i = 0; i < 60 * 10; i++) {
      const a = breath(i / 60), b = breath((i + 1) / 60);
      lo = Math.min(lo, a); hi = Math.max(hi, a); step = Math.max(step, Math.abs(b - a));
    }
    expect(lo).toBeGreaterThanOrEqual(0.4 - 1e-9);
    expect(hi).toBeLessThanOrEqual(1 + 1e-9);
    expect(step).toBeLessThan(0.02);
  });
  test('a dying enemy fades through white, grows a little, lifts, and is gone', () => {
    const a = dyingLook(0), m = dyingLook(0.5), z = dyingLook(1);
    expect(a.body).toBe(1); expect(a.white).toBeCloseTo(0.9); expect(a.scale).toBe(1); expect(a.lift).toBe(0);
    expect(m.body).toBeLessThan(a.body); expect(m.white).toBeGreaterThan(m.body);
    expect(z.body).toBe(0); expect(z.white).toBe(0); expect(z.scale).toBeCloseTo(1.12); expect(z.lift).toBeCloseTo(0.15);
  });
});

/* ------------------------------------------------------------------ the layer on a stand-in view */

function pf(): PF { return { c: null as unknown as HTMLCanvasElement, x: 0, y: 0, w: 10, h: 10, ax: 5, ay: 9 }; }

function ev(p: Partial<FightEvent>): FightEvent {
  return { type: 'fire', time: 0, tower: -1, enemy: -1, weapon: null, x: 0, y: 0, x1: 0, y1: 0, r: 0, amount: 0, cause: null, name: '', ...p } as FightEvent;
}

function host(quality: 'rich' | 'full' | 'reduced', low = false) {
  const tower = { id: 1, x: 3.5, y: 4.5, weapon: 'gunner', shots: 1 } as unknown as TowerView;
  const enemy = { id: 7, x: 2, y: 2, hx: 1, hy: 0, walk: 0, r: 0.2, rank: 'normal', alive: true } as unknown as EnemyView;
  const boss = { ...enemy, id: 8, rank: 'boss' } as unknown as EnemyView;
  let rs = 1;
  const h = {
    S: 60, ox: 0, oy: 0, low, now: 1, frame: 1, crowd: 100,
    fight: { tower: (id: number) => (id === 1 ? tower : null), enemies: [] as EnemyView[] },
    fx: new Fx(), parts: new Particles(2400), sp: null,
    tvs: new Map([[1, { mx: 0.2, my: -0.1, look: null }]]),
    enemyById: new Map([[7, enemy], [8, boss]]),
    el: { quality },
    rnd: () => { rs = (rs * 16807) % 2147483647; return (rs - 1) / 2147483646; },
    glowCap: () => 1,
    unitOf: (e: EnemyView) => ({ u: { facings: 16, frames: 1, stride: 1 }, art: { id: 'grunt' }, spr: { frames: Array.from({ length: 16 }, pf), white: null }, k: 1, h: 0.3, ovs: e.rank === 'boss' ? [{}] : null, egg: null }),
  };
  return { h: h as unknown as RichHost & { now: number; fight: { enemies: EnemyView[] }; enemyById: Map<number, EnemyView> }, tower, enemy };
}

const count = (fx: Fx, type: number): number => fx.items.filter((i) => i.type === type).length;
const parts = (p: Particles, kind: number): number => { let n = 0; for (let i = 0; i < p.n; i++) if (p.kind[i] === kind) n++; return n; };

describe('the richer layer', () => {
  test('off unless the setting is Richer and the graphics are not low', () => {
    expect(new RichLayer(host('rich').h).begin()).toBe(true);
    expect(new RichLayer(host('full').h).begin()).toBe(false);
    expect(new RichLayer(host('reduced').h).begin()).toBe(false);
    expect(new RichLayer(host('rich', true).h).begin()).toBe(false);
  });

  test('a blast or a landing: a white flash, a shock ring, a light on the ground, six more sparks', () => {
    const { h } = host('rich');
    const r = new RichLayer(h);
    r.begin();
    r.event(ev({ type: 'explosion', x: 4, y: 4, r: 0.8, weapon: 'cannon' }));
    expect(count(h.fx, FX_IMPACT)).toBe(1);
    expect(h.fx.items.find((i) => i.type === FX_IMPACT)!.tint).toBe(TINTS.white);
    expect(count(h.fx, FX_RING)).toBe(1);
    expect(count(h.fx, FX_GLOW)).toBe(1);
    expect(parts(h.parts, P_SPARK)).toBe(6);
    r.event(ev({ type: 'land', x: 4, y: 4, r: 0 }));
    expect(count(h.fx, FX_RING)).toBe(2);
  });

  test('a shot from a tower throws light on the ground under its muzzle; at most 40 at once', () => {
    const { h, tower } = host('rich');
    const r = new RichLayer(h);
    r.begin();
    r.event(ev({ type: 'fire', tower: 1, x: tower.x, y: tower.y }));
    const it = h.fx.items.find((i) => i.type === FX_GLOW)!;
    expect(it.x).toBeCloseTo(3.7); expect(it.y).toBeCloseTo(4.4);
    // a shot that does not leave the tower itself (a ricochet): nothing
    r.event(ev({ type: 'fire', tower: 1, x: 9, y: 9 }));
    expect(count(h.fx, FX_GLOW)).toBe(1);
    for (let i = 0; i < 100; i++) r.event(ev({ type: 'fire', tower: 1, x: tower.x, y: tower.y }));
    expect(count(h.fx, FX_GLOW)).toBe(40);
  });

  test('a kill: the body fades (not a boss drawn with overlays) and leaves drifting motes', () => {
    const { h } = host('rich');
    const r = new RichLayer(h);
    r.begin();
    r.event(ev({ type: 'kill', enemy: 7, x: 2, y: 2 }));
    expect(parts(h.parts, P_EMBER)).toBe(6);
    const sorted: number[] = [];
    r.sortDying((_y, code) => sorted.push(code));
    expect(sorted).toEqual([3]);
    r.event(ev({ type: 'kill', enemy: 8, x: 2, y: 2 }));
    expect(parts(h.parts, P_EMBER)).toBe(6 + 16);
    sorted.length = 0; r.sortDying((_y, code) => sorted.push(code));
    expect(sorted.length).toBe(1);
    // no more than MAX_DYING at once, and each gone after its fade
    for (let i = 0; i < 100; i++) r.event(ev({ type: 'kill', enemy: 7 }));
    sorted.length = 0; r.sortDying((_y, code) => sorted.push(code));
    expect(sorted.length).toBe(MAX_DYING);
    h.now += DYING_LIFE + 0.01;
    r.begin();
    sorted.length = 0; r.sortDying((_y, code) => sorted.push(code));
    expect(sorted.length).toBe(0);
  });

  test('a kill read after the fight took the enemy off its list: it fades from where it was drawn last', () => {
    const t = host('rich'), r = new RichLayer(t.h);
    t.h.fight.enemies.push(t.enemy);
    t.h.enemyById.delete(7);
    r.begin();
    t.h.fight.enemies.length = 0;
    r.begin();
    r.event(ev({ type: 'kill', enemy: 7 }));
    const ys: number[] = [];
    r.sortDying((y) => ys.push(y));
    expect(ys).toEqual([2]);
    // an enemy never drawn: nothing
    r.event(ev({ type: 'kill', enemy: 99 }));
    r.sortDying((y) => ys.push(y));
    expect(ys.length).toBe(2);
  });

  test('switched to Standard, the fading bodies go at once', () => {
    const t = host('rich'), r = new RichLayer(t.h);
    r.begin();
    r.event(ev({ type: 'kill', enemy: 7 }));
    (t.h.el as { quality: string }).quality = 'full';
    expect(r.begin()).toBe(false);
    const sorted: number[] = [];
    r.sortDying((_y, code) => sorted.push(code));
    expect(sorted.length).toBe(0);
  });
});
