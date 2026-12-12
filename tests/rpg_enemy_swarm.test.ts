// The Swarm (ENEMIES_BUILD.md; the owner's specification sections 3.1 and 4): a tenth of a Grunt's health, 1.2 times
// its speed, no defence, in packs of 30 to 60. Tests prove rules, not strength: its numbers reach the fight, every hit
// lands in full, Weakest and Crowd find it, Strongest and Armoured do not, it carries no ability and spawns nothing.
import { describe, expect, test } from 'bun:test';
import { ENEMIES } from '../src/rpg/data/enemies';
import { ARCHETYPES } from '../src/rpg/data/waves';
import { ABILITIES } from '../src/rpg/sim/enemies/swarm';
import { createTestFight, loadFight } from '../src/rpg/sim/fight';
import type { EnemyView, FightSave, FightTest, TargetMode } from '../src/rpg/sim/contract';
import { GRUNT_SPEED, speedScale } from '../src/rpg/sim/rules';
import { alive, enemy, enemyBench, run, strike, tower } from '../src/rpg/sim/enemies/core/testkit';
import { scoreFor } from '../src/rpg/sim/enemies/core/targeting';
import { campaignWave } from '../src/rpg/sim/waves/index';

const close = (a: number, b: number, rel = 1e-9) => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(b)));
const D = ENEMIES.swarm;
/** Its data health x 1e9: the towers of a targeting test never kill anyone, the order of health is the data's. */
const big = (id: keyof typeof ENEMIES) => ({ hp: ENEMIES[id].hp * 1e9 });

/** The tower's pick in `mode` after a short run. */
function pick(f: FightTest, id: number, mode: TargetMode): number {
  expect(f.setTargeting(id, mode).ok).toBe(true);
  run(f, 0.3);
  return f.tower(id)!.target;
}

/** Runs the campaign's wave w in a real fight (no tower) and returns every body of it as first seen. */
function realWave(w: number): { arch: string; kind: string; d: number; hp: number; maxHp: number; cls: string }[] {
  const sv = (createTestFight({ seed: 3 }) as unknown as { save(): FightSave }).save();
  const f = loadFight({ ...sv, wave: w - 1, started: true }, { mechanics: [] }) as FightTest;
  const seen = new Map<number, { arch: string; kind: string; d: number; hp: number; maxHp: number; cls: string }>();
  for (let k = 0; k < 60 * 120 && f.wave <= w; k++) {
    f.step();
    f.drainEvents();
    if (f.wave !== w) continue;
    for (const e of f.enemies) {
      if (!e.alive || seen.has(e.id)) continue;
      seen.set(e.id, { arch: e.arch ?? '', kind: e.kind ?? '', d: e.d, hp: e.hp, maxHp: e.maxHp, cls: (e as unknown as { statusClass(): string }).statusClass() });
    }
  }
  return [...seen.values()];
}

describe('the Swarm: data', () => {
  test('the written numbers: a tenth of a Grunt, 1.2 times its speed, no armour, shield or repair, no ability', () => {
    expect(D.stub).toBeUndefined();
    expect(D.family).toBe('standard');
    expect(D.hp).toBe(0.1);
    expect(D.speed).toBe(1.2);
    expect(D.armour).toBe(0);
    expect(D.shield).toBe(0);
    expect(D.repair).toBe(0);
    expect(D.abilities.length).toBe(0);
    expect(ABILITIES.length).toBe(0);
    expect(D.support).toBeFalsy();
    expect(D.word).toBe('CROWD');
    expect(D.threat).toBe(0.3);
    expect(D.pack).toBeGreaterThanOrEqual(30);
    expect(D.pack).toBeLessThanOrEqual(60);
  });
  test('player-facing texts: a name, a line and a one-line rule with its numbers; plain, no em dash', () => {
    expect(D.name).toBe('Swarm');
    expect(D.plural.length).toBeGreaterThan(0);
    for (const s of [D.name, D.plural, D.line, D.rule]) {
      expect(s).not.toMatch(/[—–]/);
      expect(s.length).toBeLessThan(110);
    }
    expect(D.rule).toMatch(/tenth/);
    expect(D.rule).toMatch(/1\.2/);
    expect(D.line).toMatch(/30 to 60/);
  });
  test('the wave generator reads the same health and speed', () => {
    expect(ARCHETYPES.swarm.hp).toBe(D.hp);
    expect(ARCHETYPES.swarm.speed).toBe(D.speed);
    expect(ARCHETYPES.swarm.threat).toBe(D.threat);
  });
});

describe('the Swarm in the fight', () => {
  test('health a tenth of a Grunt of its wave; speed 1.2 Grunts, growing to x1.2 by wave 100', () => {
    const { f } = enemyBench();
    for (const w of [1, 40, 100]) {
      const e = f.spawn('swarm', { d: 5, wave: w });
      close(e.maxHp, 0.1 * campaignWave(w).gruntHp);
      close(e.speed!, 1.2 * GRUNT_SPEED * campaignWave(w).speedScale);
    }
    close(campaignWave(100).speedScale, speedScale(100));
    const e = f.spawn('swarm', { d: 2, wave: 1 });
    const d0 = e.d;
    run(f, 1);
    close(e.d - d0, 1.2 * GRUNT_SPEED, 1e-6);                  // 0.96 tiles in a second
    expect(e.kind).toBe('swarmling');                          // today's sprite until its own art
    expect(e.armourHits).toBe(0);
    expect(e.armor).toBe(0);
    expect(e.maxShield).toBe(0);
  });
  test('no defence: every hit lands in full, small or big, lasting, elemental or a beam', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'swarm', 7, { hp: 1e9 });
    for (const a of [0.5, 1, 40, 480]) close(strike(f, e, a).dealt, a);
    close(strike(f, e, 10, { cause: 'dot' }).dealt, 10);
    close(strike(f, e, 10, { cause: 'element' }).dealt, 10);
    let sum = 0;
    for (let k = 0; k < 10; k++) sum += strike(f, e, 25, { beamTicks: 10 }).dealt;
    close(sum, 250);
    close(strike(f, e, 100, { shieldMult: 2 }).dealt, 100);    // no shield: a shield multiplier changes nothing
  });
  test('a hit of its own health kills it; it releases nothing', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'swarm', 7);
    expect(strike(f, e, e.maxHp).killed).toBe(true);
    run(f, 0.5);
    expect(f.enemies.filter((o) => o.alive).length).toBe(0);
    expect(e.offspringLeft ?? -1).toBeLessThanOrEqual(0);
  });
  test('an ordinary enemy for the status rule: a stun and a slow take in full', () => {
    const { f } = enemyBench();
    const e = f.spawn('swarm', { d: 3 }) as EnemyView & { statusClass(): string };
    expect(e.statusClass()).toBe('normal');
    const fx = f as unknown as { stunE(e: EnemyView, s: number, t: null): number; slowE(e: EnemyView, share: number, s: number, t: null): void };
    expect(fx.stunE(e, 1, null)).toBe(1);
    run(f, 1.5);
    fx.slowE(e, 0.5, 2, null);
    run(f, 0.1);
    close(e.speed! * 0.5, (e as unknown as { vNow: number }).vNow, 1e-9);
  });
});

describe('the Swarm and the nine targeting modes', () => {
  test('Weakest picks the Swarm; Strongest never does; the specialised modes fall back to First', () => {
    const { f } = enemyBench();
    const t = tower(f, 'gunner');
    const s = enemy(f, 'swarm', 6.2, big('swarm'));
    const g = enemy(f, 'grunt', 7.6, big('grunt'));
    const r = enemy(f, 'runner', 6.8, big('runner'));
    const j = enemy(f, 'juggernaut', 7.0, big('juggernaut'));
    expect(pick(f, t.id, 'weak')).toBe(s.id);
    expect(pick(f, t.id, 'strong')).toBe(j.id);
    expect(pick(f, t.id, 'last')).toBe(s.id);
    expect(pick(f, t.id, 'first')).toBe(g.id);
    for (const m of ['support', 'shielded', 'armoured'] as const) expect(pick(f, t.id, m)).toBe(g.id);
    expect(scoreFor('weak', s, t)).toBeGreaterThan(scoreFor('weak', r, t));
  });
  test('Weakest judges what is left: a Grunt hurt below a Swarm\'s health is weaker', () => {
    const { f } = enemyBench();
    const t = tower(f, 'gunner');
    const s = enemy(f, 'swarm', 6.2, big('swarm'));
    const g = enemy(f, 'grunt', 7.6, big('grunt'));
    expect(pick(f, t.id, 'weak')).toBe(s.id);
    strike(f, g, g.maxHp - s.hp / 2);
    expect(pick(f, t.id, 'weak')).toBe(g.id);
  });
  test('Crowd (an area weapon) aims into a pack of Swarm, First at the lone Grunt ahead of it', () => {
    const { f } = enemyBench();
    const t = tower(f, 'cannon');
    const pack: EnemyView[] = [];
    for (let k = 0; k < 12; k++) pack.push(f.spawn('swarm', { d: 4.6 + k * 0.05, speed: 0, off: ((k % 3) - 1) * 0.12, hp: 1e9 }));
    const g = enemy(f, 'grunt', 8, { hp: 1e9 });
    expect(f.modes(t.id)).toContain('thickest');
    expect(pick(f, t.id, 'first')).toBe(g.id);
    const ids = new Set(pack.map((e) => e.id));
    expect(ids.has(pick(f, t.id, 'thickest'))).toBe(true);
  });
});

describe('the Swarm in the campaign', () => {
  test('wave 2 (its first) is Swarm only, each a tenth of a Grunt, all from the entrance', () => {
    const spec = campaignWave(2);
    expect(spec.preview.isNew).toBe('swarm');
    for (const g of spec.groups) { expect(g.archetype).toBe('swarm'); close(g.hp / spec.gruntHp, 0.1, 1e-3); }
    const bodies = realWave(2);
    expect(bodies.length).toBeGreaterThanOrEqual(30);
    for (const b of bodies) {
      expect(b.arch).toBe('swarm');
      expect(b.kind).toBe('swarmling');
      expect(b.d).toBeLessThan(0.5);
    }
    void alive;
  });
});
