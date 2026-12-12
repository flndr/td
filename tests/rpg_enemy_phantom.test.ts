// The Phantom (src/rpg/data/enemies/phantom.ts): visible 3 s (the last 0.6 s is the warning), hidden 2 s, the whole
// group of a wave in one rhythm. The framework's cloak rule, tested from the Phantom's side with real weapons: nothing
// aims at it while hidden (no pick, no re-target, no chain jump); blasts, zones, burns and shots already flying still
// hit, so it is never immune. Tests prove rules, not strength.
import { describe, expect, test } from 'bun:test';
import { ENEMIES } from '../src/rpg/data/enemies';
import { ST_HIDDEN, ST_WARN, type EnemyView, type FightEvent, type FightSave, type FightTest } from '../src/rpg/sim/contract';
import { createTestFight, loadFight } from '../src/rpg/sim/fight';
import { ALL_MECHANICS } from '../src/rpg/sim/mechanics';
import { compose } from '../src/rpg/sim/enemies/core/compose';
import { enemy, enemyBench, ofType, run, tower } from '../src/rpg/sim/enemies/core/testkit';
import { campaignWave } from '../src/rpg/sim/waves/index';
import { elementBench, probe } from '../src/rpg/sim/elements/core/testkit';
import type { TowerView } from '../src/rpg/sim';

const DEF = ENEMIES.phantom;
const CL = DEF.abilities.find((a) => a.id === 'cloak')! as { id: string; visible: number; hidden: number; warn: number };
const VIS = CL.visible, HID = CL.hidden, WARN = CL.warn, CYCLE = VIS + HID;

/** One tick; events of the tick with whether the Phantom was hidden for the whole of it (before and after). */
interface Tick { t: number; hidden: boolean; target: number; evs: FightEvent[] }
/** `watch`: a tower whose target is recorded after each tick. */
function ticks(f: FightTest, e: EnemyView, seconds: number, watch?: TowerView): Tick[] {
  const out: Tick[] = [];
  for (let k = 0; k < Math.round(seconds * 60); k++) {
    const before = e.hidden === 1;
    f.step();
    const target = watch ? f.tower(watch.id)!.target : -1;
    out.push({ t: f.time, hidden: before && e.hidden === 1, target, evs: f.drainEvents().map((v) => ({ ...v })) });
  }
  return out;
}
const hitsOn = (ts: readonly Tick[], e: EnemyView, tower: number, hidden: boolean) =>
  ts.filter((k) => k.hidden === hidden).flatMap((k) => k.evs.filter((v) => (v.type === 'hit' || v.type === 'crit') && v.enemy === e.id && v.tower === tower && v.amount > 0));
const hold = (f: FightTest, t: TowerView) => { (f.tower(t.id) as unknown as { pausedUntil: number }).pausedUntil = 1e9; };

describe('Phantom: data', () => {
  test('the written numbers: a Grunt\'s health, 130% of its speed, visible 3 s (warning 0.6 s), hidden 2 s', () => {
    expect(DEF.stub).toBeFalsy();
    expect(DEF.family).toBe('energy');
    expect(DEF.hp).toBe(1);
    expect(DEF.speed).toBe(1.3);
    expect(DEF.armour).toBe(0);
    expect(DEF.shield).toBe(0);
    expect(DEF.repair).toBe(0);
    expect(DEF.word).toBe('HIDDEN');
    expect([VIS, HID, WARN]).toEqual([3, 2, 0.6]);
    const c = compose(DEF, 'normal', 0);
    expect(c.speed).toBe(1.3);
    expect(c.abilities.map((a) => a.id)).toContain('cloak');
  });
  test('player-facing: a name, a line and a one-line rule with its numbers, plain text', () => {
    expect(DEF.name).toBe('Phantom');
    expect(DEF.plural).toBe('Phantoms');
    for (const s of [DEF.line, DEF.rule]) { expect(s.length).toBeGreaterThan(10); expect(s).not.toMatch(/[—–]/); }
    for (const n of ['3 s', '0.6 s', '2 s']) expect(DEF.rule).toContain(n);
  });
});

describe('Phantom: the rhythm and the views', () => {
  test('visible 3 s with the warning in the last 0.6 s, hidden 2 s, again and again; the views say so', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'phantom', 7, { hp: 1e9 });
    const t0 = f.time;
    const ts = ticks(f, e, CYCLE * 2 + 0.5);
    // a second bench, sampled in the middle of each phase (away from tick edges)
    const fresh = enemyBench().f;
    const p = enemy(fresh, 'phantom', 7, { hp: 1e9 });
    const t1 = fresh.time;
    const look = (s: number) => { run(fresh, s - (fresh.time - t1)); return { hidden: p.hidden, warn: !!(p.status & ST_WARN), st: !!(p.status & ST_HIDDEN), cloakIn: p.cloakIn }; };
    const a = look(1);
    expect(a).toMatchObject({ hidden: 0, warn: false, st: false });
    expect(a.cloakIn).toBeCloseTo(VIS - 1, 1);
    const b = look(VIS - WARN / 2);
    expect(b).toMatchObject({ hidden: 0, warn: true, st: false });
    expect(b.cloakIn).toBeCloseTo(WARN / 2, 1);
    const c = look(VIS + 1);
    expect(c).toMatchObject({ hidden: 1, st: true });
    expect(c.cloakIn).toBeCloseTo(HID - 1, 1);
    const d = look(CYCLE + 1);
    expect(d).toMatchObject({ hidden: 0, warn: false, st: false });
    const g = look(CYCLE + VIS + 0.5);
    expect(g).toMatchObject({ hidden: 1, st: true });
    // the events: cloakIn at 3 s and 8 s with the seconds to the next change (2), cloakOut at 5 s and 10 s (3)
    const evs = ts.flatMap((k) => k.evs);
    const ins = ofType(evs, 'cloakIn').filter((v) => v.enemy === e.id);
    const outs = ofType(evs, 'cloakOut').filter((v) => v.enemy === e.id);
    expect(ins.length).toBe(2);
    expect(outs.length).toBe(2);
    for (const v of ins) { expect(v.amount).toBeCloseTo(HID, 1); expect(v.name).toBe('phantom'); }
    for (const v of outs) expect(v.amount).toBeCloseTo(VIS, 1);
    expect(ins[0].time - t0).toBeCloseTo(VIS, 1);
    expect(outs[0].time - t0).toBeCloseTo(CYCLE, 1);
    // hidden 40% of the time, never longer than 2 s at a stretch
    const hiddenTicks = ts.filter((k) => k.hidden).length;
    expect(hiddenTicks / 60).toBeGreaterThan(2 * HID - 0.1);
    expect(hiddenTicks / 60).toBeLessThan(2 * HID + 0.6);
    let run1 = 0, longest = 0;
    for (const k of ts) { run1 = k.hidden ? run1 + 1 : 0; longest = Math.max(longest, run1); }
    expect(longest / 60).toBeLessThanOrEqual(HID + 1e-9);
  });
  test('stunned, it keeps its rhythm (the cloak never pauses, so the player can count on it)', () => {
    const { f } = enemyBench();
    const e = enemy(f, 'phantom', 7, { hp: 1e9 });
    (e as unknown as { stunUntil: number }).stunUntil = 1e9;
    run(f, VIS + 0.5);
    expect(e.hidden).toBe(1);
  });
  test('the whole group in one rhythm: every Phantom of wave 46, spawned seconds apart, hides and shows together', () => {
    const base = createTestFight({ seed: 5 });
    const sv = (base as unknown as { save(): FightSave }).save();
    const f = loadFight({ ...sv, wave: 45, started: true }, { mechanics: [] }) as FightTest;
    expect(campaignWave(46).preview.lines.some((l) => l.id === 'phantom')).toBe(true);
    const born = new Map<number, number>();
    let checked = 0, mixed = 0, changes = 0, last = -1;
    for (let k = 0; k < 60 * 90 && !(born.size >= 4 && checked > 60 * 12); k++) {
      f.step();
      f.drainEvents();
      const all = f.enemies.filter((e) => e.alive && e.arch === 'phantom');
      for (const e of all) if (!born.has(e.id)) born.set(e.id, f.time);
      // a Phantom's cloak reads its phase from its first tick on (its spawn tick shows visible, cloakIn 0)
      const ph = all.filter((e) => born.get(e.id)! < f.time - 1e-9);
      if (ph.length >= 2) {
        checked++;
        const h = ph[0].hidden ?? 0;
        if (ph.some((e) => e.hidden !== h)) mixed++;
        if (last >= 0 && h !== last) changes++;
        last = h;
        for (const e of ph) expect(Math.abs((e.cloakIn ?? Infinity) - (ph[0].cloakIn ?? 0))).toBeLessThan(1e-6);
      }
    }
    const t = [...born.values()];
    expect(born.size).toBeGreaterThanOrEqual(4);
    expect(Math.max(...t) - Math.min(...t)).toBeGreaterThan(1);   // spawned well apart ...
    expect(checked).toBeGreaterThan(60 * 5);
    expect(changes).toBeGreaterThan(1);
    expect(mixed).toBe(0);                                         // ... yet one rhythm
  });
});

describe('Phantom: the cloak rule with real weapons', () => {
  test('a Gunner loses its target when the Phantom hides and picks it again when it shows', () => {
    const { f } = enemyBench({ mechanics: ALL_MECHANICS });
    const t = tower(f, 'gunner');
    const e = enemy(f, 'phantom', 7, { hp: 1e12 });
    run(f, 1);
    expect(f.tower(t.id)!.target).toBe(e.id);
    const ts = ticks(f, e, VIS - 1 + HID - 0.5, t);    // to 1.5 s into its hidden time
    // whenever it was hidden the whole tick, the Gunner held no target and nothing it fired hit it
    for (const k of ts) if (k.hidden) expect(k.target).toBe(-1);
    const hiddenTicks = ts.filter((k) => k.hidden);
    expect(hiddenTicks.length).toBeGreaterThan(60);
    expect(hitsOn(ts, e, t.id, true).length).toBe(0);
    expect(hitsOn(ts, e, t.id, false).length).toBeGreaterThan(0);
    expect(e.hidden).toBe(1);
    expect(f.tower(t.id)!.target).toBe(-1);
    run(f, 0.6);                                        // it shows again: picked again at once
    expect(e.hidden).toBe(0);
    expect(f.tower(t.id)!.target).toBe(e.id);
  });
  test('a Cannon\'s blast aimed at a Grunt beside it hits the Phantom while it is hidden', () => {
    const { f } = enemyBench({ mechanics: ALL_MECHANICS });
    const t = tower(f, 'cannon', { level: 5 });
    const g = enemy(f, 'grunt', 7.3, { hp: 1e12 });             // First: the Cannon aims at the Grunt
    const e = enemy(f, 'phantom', 7, { hp: 1e12 });
    const ts = ticks(f, e, CYCLE * 2, t);
    for (const k of ts) if (k.hidden) expect(k.target).not.toBe(e.id);
    expect(hitsOn(ts, e, t.id, true).length).toBeGreaterThan(0);
    const fires = ts.filter((k) => k.hidden).flatMap((k) => k.evs.filter((v) => v.type === 'fire' && v.tower === t.id));
    expect(fires.length).toBeGreaterThan(0);                      // it kept firing (at the Grunt) while the Phantom hid
    void g;
  });
  test('an Arc\'s jump never goes to a hidden Phantom, but does when it shows', () => {
    const { f } = enemyBench({ mechanics: ALL_MECHANICS });
    const t = tower(f, 'arc', { level: 5 });
    enemy(f, 'grunt', 7.3, { hp: 1e12 });                         // the Arc's target
    const e = enemy(f, 'phantom', 7, { hp: 1e12 });               // a jump away
    const ts = ticks(f, e, CYCLE * 2);
    expect(hitsOn(ts, e, t.id, false).length).toBeGreaterThan(0);
    expect(hitsOn(ts, e, t.id, true).length).toBe(0);
  });
  test('a Missile already flying still lands on it after it hides; no new missile is aimed at it', () => {
    // The tower is placed at different moments before the Phantom hides (its first missile leaves at once), so that
    // whatever the Missile's speed and rhythm, some launches are still in the air when it hides.
    let landedHidden = 0, firedHidden = 0, tries = 0;
    for (let lead = 0.1; lead <= 1.6 + 1e-9; lead += 0.1) {
      const { f } = enemyBench({ mechanics: ALL_MECHANICS });
      const e = enemy(f, 'phantom', 7, { hp: 1e12 });
      run(f, VIS - lead);
      expect(e.hidden).toBe(0);
      const t = tower(f, 'missile', { tile: [2, 4] });
      const ts = ticks(f, e, lead + HID - 0.1, t);
      tries++;
      landedHidden += hitsOn(ts, e, t.id, true).length;
      // it is the only enemy on the board: nothing is launched while it is hidden, and the tower holds no target
      firedHidden += ts.filter((k) => k.hidden).flatMap((k) => k.evs.filter((v) => v.type === 'fire' && v.tower === t.id)).length;
      for (const k of ts) if (k.hidden) expect(k.target).toBe(-1);
    }
    expect(tries).toBe(16);
    expect(landedHidden).toBeGreaterThan(0);
    expect(firedHidden).toBe(0);
  });
  test('an element still works on it hidden: a ground zone burns it, and a burn on it keeps burning', () => {
    const { f, t } = elementBench({ element: 'fire', weapon: 'gunner' });
    hold(f, t);
    const e = f.spawn('phantom', { d: 7, hp: 1e9, speed: 0 }) as EnemyView;
    run(f, VIS + 0.2);
    expect(e.hidden).toBe(1);
    const h0 = e.hp;
    probe(f, f.tower(t.id)! as unknown as TowerView, (ctx) => { ctx.zone({ x: e.x, y: e.y, r: 0.5, seconds: 1, dps: 1000, merge: false }); });
    run(f, 1);
    expect(e.hidden).toBe(1);
    expect(e.hp).toBeLessThan(h0 - 500);                          // about 1,000 a second for 1 s
    // a burn put on it just before it hides keeps hurting it after it hides
    run(f, CYCLE + VIS - 0.3 - (VIS + 1.2));            // to 0.3 s before its next hiding
    expect(e.hidden).toBe(0);
    probe(f, f.tower(t.id)! as unknown as TowerView, (ctx) => ctx.apply(e, 100));
    run(f, 0.4);
    expect(e.hidden).toBe(1);
    const h1 = e.hp;
    run(f, 0.5);
    expect(e.hidden).toBe(1);
    expect(e.hp).toBeLessThan(h1);
  });
});
