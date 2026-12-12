// The Juggernaut (ENEMIES_BUILD.md; the owner's specification sections 3.2 and 4; plan-overrides.json): eight Grunts
// of health, 40% of a Grunt's speed, NO armour at all, a wall of plain health. Tests prove rules, not strength: its
// numbers reach the fight, every hit lands in full (unlike a Bulwark's), Strongest finds it, Armoured passes it by,
// and as a large enemy its push-back is shorter but never nothing (tough enemies: shorter effects, never immunity).
import { describe, expect, test } from 'bun:test';
import { MODIFIER_IDS } from '../src/rpg/contract';
import { ENEMIES } from '../src/rpg/data/enemies';
import { ARCHETYPES } from '../src/rpg/data/waves';
import { ABILITIES } from '../src/rpg/sim/enemies/juggernaut';
import { compose } from '../src/rpg/sim/enemies/core/compose';
import { createTestFight, loadFight } from '../src/rpg/sim/fight';
import type { EnemyView, FightSave, FightTest, TargetMode } from '../src/rpg/sim/contract';
import { ARMOR_FLOOR, GRUNT_SPEED, STATUS_RULE } from '../src/rpg/sim/rules';
import { enemy, enemyBench, run, strike, tower } from '../src/rpg/sim/enemies/core/testkit';
import { campaignWave } from '../src/rpg/sim/waves/index';

const close = (a: number, b: number, rel = 1e-9) => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(b)));
const D = ENEMIES.juggernaut;
type Cls = EnemyView & { statusClass(): string; pushed: number };
type Fx = { stunE(e: EnemyView, s: number, t: null): number; slowE(e: EnemyView, share: number, s: number, t: null): void; pushE(e: EnemyView, tiles: number, t: null): void };
const vNow = (e: EnemyView) => (e as unknown as { vNow: number }).vNow;
/** Its data health x 1e9: the towers of a targeting test never kill anyone, the order of health is the data's. */
const big = (id: keyof typeof ENEMIES) => ({ hp: ENEMIES[id].hp * 1e9 });

function pick(f: FightTest, id: number, mode: TargetMode): number {
  expect(f.setTargeting(id, mode).ok).toBe(true);
  run(f, 0.3);
  return f.tower(id)!.target;
}

/** Runs the campaign's wave w in a real fight (no tower) and returns every body of it as first seen. */
function realWave(w: number): { arch: string; kind: string; d: number; maxHp: number; armourHits: number; cls: string }[] {
  const sv = (createTestFight({ seed: 3 }) as unknown as { save(): FightSave }).save();
  const f = loadFight({ ...sv, wave: w - 1, started: true }, { mechanics: [] }) as FightTest;
  const seen = new Map<number, { arch: string; kind: string; d: number; maxHp: number; armourHits: number; cls: string }>();
  for (let k = 0; k < 60 * 120 && f.wave <= w; k++) {
    f.step();
    f.drainEvents();
    if (f.wave !== w) continue;
    for (const e of f.enemies) {
      if (!e.alive || seen.has(e.id)) continue;
      seen.set(e.id, { arch: e.arch ?? '', kind: e.kind ?? '', d: e.d, maxHp: e.maxHp, armourHits: e.armourHits ?? 0, cls: (e as Cls).statusClass() });
    }
  }
  return [...seen.values()];
}

describe('the Juggernaut: data', () => {
  test('the written numbers: eight Grunts, 40% speed, no armour (not Low), no shield, no repair, no ability', () => {
    expect(D.stub).toBeUndefined();
    expect(D.family).toBe('heavy');
    expect(D.hp).toBe(8);
    expect(D.speed).toBe(0.4);
    expect(D.armour).toBe(0);
    expect(D.shield).toBe(0);
    expect(D.repair).toBe(0);
    expect(D.abilities.length).toBe(0);
    expect(ABILITIES.length).toBe(0);
    expect(D.word).toBe('HEALTH');
    expect(D.threat).toBe(3.5);
    expect(D.radius).toBeGreaterThanOrEqual(0.2);              // large for the status rule
  });
  test('player-facing texts: a name, a line and a one-line rule with its numbers; plain, no em dash', () => {
    expect(D.name).toBe('Juggernaut');
    expect(D.plural).toBe('Juggernauts');
    for (const s of [D.name, D.plural, D.line, D.rule]) {
      expect(s).not.toMatch(/[—–]/);
      expect(s.length).toBeLessThan(130);
    }
    expect(D.rule).toMatch(/Eight Grunts of health and no armour at all/);
    expect(D.rule).toMatch(/40%/);
    expect(D.line).not.toMatch(/not built/);
  });
  test('the wave generator reads the same health and speed', () => {
    expect(ARCHETYPES.juggernaut.hp).toBe(D.hp);
    expect(ARCHETYPES.juggernaut.speed).toBe(D.speed);
    expect(ARCHETYPES.juggernaut.threat).toBe(D.threat);
  });
  test('its composition is no longer a stub: own speed and health, armour only from a modifier, at most the cap', () => {
    const c = compose(D, 'normal', 0);
    expect(c.speed).toBe(0.4);
    expect(c.armour).toBe(0);
    const all = (1 << MODIFIER_IDS.length) - 1;
    for (const tier of ['enhanced', 'elite', 'champion'] as const) expect(compose(D, tier, all).armour).toBeLessThanOrEqual(10);
  });
});

describe('the Juggernaut in the fight', () => {
  test('health eight Grunts of its wave; 0.32 tiles a second at wave 1, x1.2 by wave 100', () => {
    const { f } = enemyBench();
    for (const w of [1, 40, 100]) {
      const e = f.spawn('juggernaut', { d: 3, wave: w });
      close(e.maxHp, 8 * campaignWave(w).gruntHp);
      close(e.speed!, 0.4 * GRUNT_SPEED * campaignWave(w).speedScale);
    }
    const e = f.spawn('juggernaut', { d: 1, wave: 1 });
    const d0 = e.d;
    run(f, 1);
    close(e.d - d0, 0.32, 1e-6);
    expect(e.kind).toBe('brute');                              // today's heavy sprite until its own art
  });
  test('no armour: every hit lands in full, however small; the same hit on a Bulwark loses its plating', () => {
    const { f } = enemyBench();
    const j = enemy(f, 'juggernaut', 7, { hp: 1e12 });
    const b = enemy(f, 'bulwark', 6, { hp: 1e12 });
    expect(j.armourHits).toBe(0);
    expect(j.armor).toBe(0);
    expect(j.maxShield).toBe(0);
    const unit = b.armor / 8;                                  // one reference hit of the wave
    for (const k of [0.25, 1, 4, 8, 30]) close(strike(f, j, unit * k).dealt, unit * k);
    close(strike(f, b, unit).dealt, unit * ARMOR_FLOOR);       // the Bulwark keeps only a quarter of it
    close(strike(f, j, unit * 3, { armorIgnore: 1 }).dealt, unit * 3);   // penetration has nothing to take off
  });
  test('a beam loses nothing on it, whatever its tick rate; lasting and elemental damage land in full', () => {
    const { f } = enemyBench();
    const j = enemy(f, 'juggernaut', 7, { hp: 1e12 });
    for (const ticks of [10, 40]) {
      let sum = 0;
      for (let k = 0; k < ticks; k++) sum += strike(f, j, 250 / ticks, { beamTicks: ticks }).dealt;
      close(sum, 250);
    }
    close(strike(f, j, 10, { cause: 'dot' }).dealt, 10);
    close(strike(f, j, 10, { cause: 'element' }).dealt, 10);
  });
  test('it dies to damage like anything else and releases nothing', () => {
    const { f } = enemyBench();
    const j = enemy(f, 'juggernaut', 7);
    expect(j.offspringLeft ?? -1).toBeLessThanOrEqual(0);
    let hits = 0;
    while (j.alive && hits < 100) { strike(f, j, j.maxHp / 8); hits++; }
    expect(j.alive).toBe(false);
    expect(hits).toBe(8);                                      // eight Grunts' worth of plain hits
    run(f, 0.5);
    expect(f.enemies.filter((o) => o.alive).length).toBe(0);
  });
});

describe('the Juggernaut and the status rule: large, shorter, never immune', () => {
  test('classed large (like the Bulwark): stuns and slows take in full and last as long', () => {
    const { f } = enemyBench();
    const j = f.spawn('juggernaut', { d: 2 }) as Cls;
    expect(j.statusClass()).toBe('large');
    expect((f.spawn('bulwark', { d: 2 }) as Cls).statusClass()).toBe('large');
    expect((f.spawn('grunt', { d: 2 }) as Cls).statusClass()).toBe('normal');
    const fx = f as unknown as Fx;
    expect(fx.stunE(j, 1, null)).toBe(1);
    run(f, 1.5);
    fx.slowE(j, 0.5, 1, null);
    run(f, 0.1);
    close(vNow(j), j.speed! * 0.5);
  });
  test('push-back: a shorter lifetime budget than a Grunt\'s, but more than none', () => {
    const { f } = enemyBench();
    const fx = f as unknown as Fx;
    const j = f.spawn('juggernaut', { d: 8, speed: 0 }) as Cls;
    const g = f.spawn('grunt', { d: 8, speed: 0 }) as Cls;
    for (let k = 0; k < 20; k++) { fx.pushE(j, 0.5, null); fx.pushE(g, 0.5, null); }
    close(j.pushed, STATUS_RULE.large.push);
    close(g.pushed, STATUS_RULE.normal.push);
    expect(j.pushed).toBeGreaterThan(0);
    expect(j.pushed).toBeLessThan(g.pushed);
  });
  test('a Champion Juggernaut follows the champion rule: half-length stuns, still never zero', () => {
    const { f } = enemyBench();
    const j = f.spawn('juggernaut', { d: 2, tier: 'champion' }) as Cls;
    expect(j.statusClass()).toBe('champion');
    expect((f as unknown as Fx).stunE(j, 1, null)).toBe(STATUS_RULE.champion.stun);
    expect(STATUS_RULE.champion.stun).toBeGreaterThan(0);
  });
});

describe('the Juggernaut and the nine targeting modes', () => {
  test('Strongest picks the Juggernaut; Armoured passes it by for the Bulwark; with no plating at all, Armoured falls back to First', () => {
    const { f } = enemyBench();
    const t = tower(f, 'gunner');
    const j = enemy(f, 'juggernaut', 7.6, big('juggernaut'));
    const g = enemy(f, 'grunt', 6.0, big('grunt'));
    enemy(f, 'runner', 6.4, big('runner'));
    const s = enemy(f, 'swarm', 5.6, big('swarm'));
    expect(pick(f, t.id, 'strong')).toBe(j.id);
    expect(pick(f, t.id, 'first')).toBe(j.id);
    expect(pick(f, t.id, 'weak')).toBe(s.id);
    for (const m of ['support', 'shielded', 'armoured'] as const) expect(pick(f, t.id, m)).toBe(j.id);
    const b = enemy(f, 'bulwark', 5.8, big('bulwark'));
    expect(pick(f, t.id, 'armoured')).toBe(b.id);
    expect(pick(f, t.id, 'strong')).toBe(j.id);                // 8 Grunts against 2.5
    void g;
  });
  test('Strongest judges what is left: a Juggernaut worn below a Bulwark gives way to it', () => {
    const { f } = enemyBench();
    const t = tower(f, 'gunner');
    const j = enemy(f, 'juggernaut', 7.6, big('juggernaut'));
    const b = enemy(f, 'bulwark', 6.0, big('bulwark'));
    expect(pick(f, t.id, 'strong')).toBe(j.id);
    strike(f, j, j.maxHp - b.hp / 2);
    expect(pick(f, t.id, 'strong')).toBe(b.id);
  });
});

describe('the Juggernaut in the campaign', () => {
  test('wave 14 (its first) is Juggernauts: eight Grunts of health each, no armour, large, from the entrance', () => {
    const spec = campaignWave(14);
    expect(spec.preview.isNew).toBe('juggernaut');
    for (const g of spec.groups) if (g.archetype === 'juggernaut') close(g.hp / spec.gruntHp, 8, 1e-3);
    const bodies = realWave(14).filter((b) => b.arch === 'juggernaut');
    expect(bodies.length).toBeGreaterThan(0);
    for (const b of bodies) {
      expect(b.armourHits).toBe(0);
      expect(b.cls).toBe('large');
      expect(b.d).toBeLessThan(0.5);
    }
  });
});
