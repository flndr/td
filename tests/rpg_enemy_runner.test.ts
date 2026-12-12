// The Runner (ENEMIES_BUILD.md; the owner's specification sections 3.1 and 4): half a Grunt's health, 2.5 times its
// speed, no armour and no shield. Tests prove rules, not strength: its numbers reach the fight, every hit lands in
// full, Fastest finds it (by the speed it has now), slows and stuns take on it in full, and nothing fast is ever
// released: Runners only come from the entrance, nothing spawns one, it spawns nothing.
import { describe, expect, test } from 'bun:test';
import { MODIFIER_IDS } from '../src/rpg/contract';
import { ENEMIES } from '../src/rpg/data/enemies';
import { ARCHETYPES } from '../src/rpg/data/waves';
import { ABILITIES } from '../src/rpg/sim/enemies/runner';
import { compose } from '../src/rpg/sim/enemies/core/compose';
import { createTestFight, loadFight } from '../src/rpg/sim/fight';
import type { EnemyView, FightSave, FightTest, TargetMode } from '../src/rpg/sim/contract';
import { CAPS, GRUNT_SPEED } from '../src/rpg/sim/rules';
import { alive, enemy, enemyBench, run, strike, tower } from '../src/rpg/sim/enemies/core/testkit';
import { campaignWave } from '../src/rpg/sim/waves/index';

const close = (a: number, b: number, rel = 1e-9) => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(b)));
const D = ENEMIES.runner;
type Fx = { stunE(e: EnemyView, s: number, t: null): number; slowE(e: EnemyView, share: number, s: number, t: null): void };
const vNow = (e: EnemyView) => (e as unknown as { vNow: number }).vNow;

function pick(f: FightTest, id: number, mode: TargetMode): number {
  expect(f.setTargeting(id, mode).ok).toBe(true);
  run(f, 0.3);
  return f.tower(id)!.target;
}

/** Runs the campaign's wave w in a real fight (no tower) and returns every body of it as first seen. */
function realWave(w: number): { arch: string; d: number; speed: number }[] {
  const sv = (createTestFight({ seed: 3 }) as unknown as { save(): FightSave }).save();
  const f = loadFight({ ...sv, wave: w - 1, started: true }, { mechanics: [] }) as FightTest;
  const seen = new Map<number, { arch: string; d: number; speed: number }>();
  for (let k = 0; k < 60 * 120 && f.wave <= w; k++) {
    f.step();
    f.drainEvents();
    if (f.wave !== w) continue;
    for (const e of f.enemies) if (e.alive && !seen.has(e.id)) seen.set(e.id, { arch: e.arch ?? '', d: e.d, speed: e.speed ?? 0 });
  }
  return [...seen.values()];
}

describe('the Runner: data', () => {
  test('the written numbers: half a Grunt, 2.5 times its speed, no armour, shield or repair, no ability', () => {
    expect(D.stub).toBeUndefined();
    expect(D.family).toBe('standard');
    expect(D.hp).toBe(0.5);
    expect(D.speed).toBe(2.5);
    expect(D.armour).toBe(0);
    expect(D.shield).toBe(0);
    expect(D.repair).toBe(0);
    expect(D.abilities.length).toBe(0);
    expect(ABILITIES.length).toBe(0);
    expect(D.word).toBe('SPEED');
    expect(D.threat).toBe(2);
  });
  test('player-facing texts: a name, a line and a one-line rule with its numbers; plain, no em dash', () => {
    expect(D.name).toBe('Runner');
    expect(D.plural).toBe('Runners');
    for (const s of [D.name, D.plural, D.line, D.rule]) {
      expect(s).not.toMatch(/[—–]/);
      expect(s.length).toBeLessThan(110);
    }
    expect(D.rule).toMatch(/Half a Grunt/);
    expect(D.rule).toMatch(/two and a half times/);
  });
  test('the wave generator reads the same health and speed', () => {
    expect(ARCHETYPES.runner.hp).toBe(D.hp);
    expect(ARCHETYPES.runner.speed).toBe(D.speed);
    expect(ARCHETYPES.runner.threat).toBe(D.threat);
  });
  test('no tier or modifier takes it past 3 Grunts of speed', () => {
    const all = (1 << MODIFIER_IDS.length) - 1;
    for (const tier of ['normal', 'enhanced', 'elite', 'champion'] as const) {
      expect(compose(D, tier, all).speed).toBeLessThanOrEqual(3);
      expect(compose(D, tier, 0).speed).toBe(2.5);
    }
  });
});

describe('the Runner in the fight', () => {
  test('health half a Grunt of its wave; 2 tiles a second at wave 1, x1.2 by wave 100', () => {
    const { f } = enemyBench();
    for (const w of [1, 40, 100]) {
      const e = f.spawn('runner', { d: 3, wave: w });
      close(e.maxHp, 0.5 * campaignWave(w).gruntHp);
      close(e.speed!, 2.5 * GRUNT_SPEED * campaignWave(w).speedScale);
    }
    close(campaignWave(100).speedScale, 1.2);
    const e = f.spawn('runner', { d: 1, wave: 1 });
    const d0 = e.d;
    run(f, 1);
    close(e.d - d0, 2, 1e-6);
    expect(e.kind).toBe('runner');
  });
  test('no defence: every hit lands in full, small or big, lasting, elemental or a beam', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'runner', 7, { hp: 1e9 });
    expect(e.armourHits).toBe(0);
    expect(e.maxShield).toBe(0);
    for (const a of [0.5, 1, 40, 1430]) close(strike(f, e, a).dealt, a);
    close(strike(f, e, 10, { cause: 'dot' }).dealt, 10);
    let sum = 0;
    for (let k = 0; k < 10; k++) sum += strike(f, e, 25, { beamTicks: 10 }).dealt;
    close(sum, 250);
  });
  test('slows and stuns take in full: an ordinary enemy for the status rule', () => {
    const { f } = enemyBench();
    const e = f.spawn('runner', { d: 1 }) as EnemyView & { statusClass(): string };
    expect(e.statusClass()).toBe('normal');
    const fx = f as unknown as Fx;
    fx.slowE(e, 0.5, 1, null);
    run(f, 0.1);
    close(vNow(e), e.speed! * 0.5);
    run(f, 1);
    close(vNow(e), e.speed!);
    expect(fx.stunE(e, 0.5, null)).toBe(0.5);
    const d0 = e.d;
    run(f, 0.4);
    expect(e.d).toBe(d0);
  });
});

describe('the Runner and the nine targeting modes', () => {
  test('Fastest picks the Runner behind a Grunt that First picks; the specialised modes fall back to First', () => {
    const { f } = enemyBench();
    const t = tower(f, 'gunner');
    const r = f.spawn('runner', { d: 4.6, hp: 1e9 });
    const g = f.spawn('grunt', { d: 7.6, hp: 1e9 });
    f.spawn('swarm', { d: 6, hp: 1e9 });
    f.spawn('juggernaut', { d: 6.5, hp: 1e9 });
    expect(pick(f, t.id, 'fast')).toBe(r.id);
    expect(pick(f, t.id, 'first')).toBe(g.id);
    for (const m of ['support', 'shielded', 'armoured'] as const) expect(pick(f, t.id, m)).toBe(g.id);
  });
  test('Fastest judges the speed it has now: a slowed Runner gives way to a Swarm', () => {
    const { f } = enemyBench();
    const t = tower(f, 'gunner');
    const r = f.spawn('runner', { d: 4.2, hp: 1e9 });
    const s = f.spawn('swarm', { d: 6, hp: 1e9 });
    expect(pick(f, t.id, 'fast')).toBe(r.id);
    (f as unknown as Fx).slowE(r, CAPS.slow, 5, null);
    expect(r.speed! * (1 - CAPS.slow)).toBeLessThan(s.speed!);   // the strongest slow brings it under a Swarm
    expect(pick(f, t.id, 'fast')).toBe(s.id);
  });
});

describe('nothing fast is released near the base', () => {
  test('nothing can release a Runner: a spawning ability that names one releases nothing', () => {
    const { f, rt } = enemyBench();
    const g = enemy(f, 'grunt', 9, { hp: 10, abilities: [{ id: 'onDeath', of: 'runner', count: 3, hp: 0.5 }] });
    strike(f, g, 1e9);
    run(f, 1);
    expect(alive(f, 'runner').length).toBe(0);
    expect(rt.waiting).toBe(0);
  });
  test('a Runner that dies releases nothing', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'runner', 9);
    expect(e.offspringLeft ?? -1).toBeLessThanOrEqual(0);
    strike(f, e, 1e12);
    run(f, 0.5);
    expect(f.enemies.filter((o) => o.alive).length).toBe(0);
  });
  test('wave 5 (its first) is a Blitz: every Runner enters at the start of the lane', () => {
    const spec = campaignWave(5);
    expect(spec.preview.isNew).toBe('runner');
    const bodies = realWave(5).filter((b) => b.arch === 'runner');
    expect(bodies.length).toBeGreaterThan(0);
    for (const b of bodies) {
      expect(b.d).toBeLessThan(0.5);
      expect(b.speed).toBeLessThanOrEqual(3 * GRUNT_SPEED * spec.speedScale + 1e-9);
    }
  });
});
