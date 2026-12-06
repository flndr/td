// The machine container (mastery rework, stage 0b; concept/docs/MASTERY_BUILD_PLAN.md 2.0, 2.1): what stands on a
// tile is a machine, its modules are the towers. Every tower the old API builds is a machine with exactly one
// module; the grid (machines) and the flat tower list (modules) stay consistent through build, upgrade, sell,
// move, swap, save and load; saves from before machines (version 1) still load.
import { describe, expect, test } from 'bun:test';
import { Game, RUN_SAVE_V1, RUN_SAVE_VERSION } from '../src/game';
import { COLS, MOVE_PRICE, ROWS, SELL_REFUND } from '../src/config';
import { FAMILY_IDS } from '../src/data/ages';
import type { Machine, MachineSave, RunSave, Tower } from '../src/types';
import type { SimTower } from '../src/abilities/api';
import { mixedBot, spots } from '../scripts/bots';
import { advanceTo, dummy, recorder, rich, run, setGold } from './helpers';

const DT = 1 / 60;

function free(g: Game): [number, number][] {
  const out: [number, number][] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (g.canBuild(c, r)) out.push([c, r]);
  return out;
}

/** The same objects in the same order. */
function same(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

/** The invariants of the container: grid, machine list and flat module list describe the same board. */
function consistent(g: Game): void {
  const machines: readonly Machine[] = g.machines, towers: readonly Tower[] = g.towers;
  // every tower is a module of exactly one machine of this board, on its machine's tile
  const mods: Tower[] = [];
  for (const m of machines) {
    expect(g.machineAt(m.c, m.r)).toBe(m);
    expect(g.canBuild(m.c, m.r)).toBe(false);
    expect(g.towerAt(m.c, m.r)).toBe(m.main);
    expect([m.x, m.y]).toEqual([m.c + 0.5, m.r + 0.5]);
    if (m.modules.length) expect(m.modules).toContain(m.main!); else expect(m.main).toBe(null);
    for (const t of m.modules) {
      expect(t.host).toBe(m);
      expect([t.c, t.r, t.x, t.y]).toEqual([m.c, m.r, m.x, m.y]);
      mods.push(t);
    }
  }
  expect(mods.length).toBe(towers.length);
  expect(new Set(mods).size).toBe(mods.length);
  for (const t of towers) expect(mods).toContain(t);
  expect(new Set(towers.map((t) => t.id)).size).toBe(towers.length);
  expect(new Set(machines.map((m) => m.id)).size).toBe(machines.length);
  // the grid holds these machines and nothing else
  let held = 0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const m = g.machineAt(c, r);
    if (!m) { expect(g.towerAt(c, r)).toBe(null); continue; }
    held++;
    expect(machines).toContain(m);
    expect([m.c, m.r]).toEqual([c, r]);
  }
  expect(held).toBe(machines.length);
}

/** Every machine is a legacy machine: one module, the tree's fields neutral. */
function legacy(g: Game): void {
  expect(g.machines.length).toBe(g.towers.length);
  for (const t of g.towers) {
    const m = t.host!;
    expect(same(m.modules, [t])).toBe(true);
    expect(m.main).toBe(t);
    expect(m.id).toBe(t.id);
    expect([m.legacy, m.level, m.spent, m.nodes.length]).toEqual([true, 0, 0, 0]);
    expect([m.points, m.pointsLeft, m.overdrive]).toEqual([0, 0, 0]);
    expect(t.grade).toBe(undefined);
    expect(m.frame).toBe(g.worldAge);
    expect(g.machineGold(m)).toBe(t.spent);
  }
}

function playTo(g: Game, w: number): void {
  const bot = mixedBot(false);
  let next = 0;
  while (!g.over && g.wave < w) {
    if (g.pendingPerks > 0 || g.time >= next) { bot.act(g); next = g.time + 0.5; }
    g.step(DT);
  }
}

describe('the machine container', () => {
  test('every built tower is a machine with one module; the old API sees the tower', () => {
    const g = rich();
    const sp = spots(g, 2.5);
    expect(g.machines.length).toBe(0);
    FAMILY_IDS.forEach((f, i) => {
      const id0 = (g as unknown as { nextId: number }).nextId;
      const t = g.build(f, sp[i].c, sp[i].r)!;
      expect(t.id).toBe(id0);                                             // a machine takes no id of its own
      expect((g as unknown as { nextId: number }).nextId).toBe(id0 + 1);
      const m = g.machineAt(sp[i].c, sp[i].r)!;
      expect(m).toBe(t.host!);
      expect(g.towerAt(sp[i].c, sp[i].r)).toBe(t);
      expect(g.machines[g.machines.length - 1] as Machine).toBe(m);
      expect(g.towers[g.towers.length - 1] as Tower).toBe(t);
    });
    expect(g.machines.length).toBe(FAMILY_IDS.length);
    consistent(g); legacy(g);
    // upgrades, age steps and picks are the module's: the machine layer does not move
    for (const t of [...g.towers]) { while (t.pendingPicks > 0) g.pick(t, 0); advanceTo(g, t, 5); }
    consistent(g); legacy(g);
    expect(g.machineAt(-1, 0)).toBe(null);
    expect(g.machineAt(0, ROWS)).toBe(null);
  });

  test('a refused build leaves no machine behind', () => {
    const g = new Game({ seed: 3 });
    const [a] = free(g);
    setGold(g, 0);
    expect(g.build('shooter', a[0], a[1])).toBe(null);
    expect(g.build('storm', a[0], a[1])).toBe(null); // locked
    expect(g.machines.length).toBe(0);
    expect(g.machineAt(a[0], a[1])).toBe(null);
    expect(g.canBuild(a[0], a[1])).toBe(true);
  });

  test('sell goes through the machine: same refund, tile free, lists in step', () => {
    const g = rich();
    const [a, b, c] = free(g);
    const s = g.build('shooter', a[0], a[1])!;
    const o = g.build('bombard', b[0], b[1])!;
    const u = g.build('snare', c[0], c[1])!;
    g.upgrade(s, 0, 4); advanceTo(g, o, 2);
    const m = o.host!;
    const want = Math.floor(o.spent * SELL_REFUND);
    expect(g.sellValue(o)).toBe(want);
    expect(g.machineSellValue(m)).toBe(want);
    const gold = g.gold;
    expect(g.sell(o)).toBe(want);
    expect(g.gold).toBe(gold + want);
    expect(same(g.towers, [s, u])).toBe(true);
    expect(same(g.machines, [s.host!, u.host!])).toBe(true);
    expect(g.machineAt(b[0], b[1])).toBe(null);
    expect(g.canBuild(b[0], b[1])).toBe(true);
    consistent(g); legacy(g);
    // sold twice, or a machine that is not on the board: nothing
    expect(g.sell(o)).toBe(0);
    expect(g.sellMachine(m)).toBe(0);
    expect(g.gold).toBe(gold + want);
    // the machine call is the same sale
    const want2 = g.sellValue(s);
    expect(g.sellMachine(s.host!)).toBe(want2);
    expect(same(g.towers, [u])).toBe(true);
    consistent(g); legacy(g);
    // the tile can be built on again
    expect(g.build('shooter', b[0], b[1])).not.toBe(null);
    consistent(g); legacy(g);
  });

  test('move and swap go through the machine: same prices, the machine and its module change tiles together', () => {
    const g = rich();
    const [a, b, c] = free(g);
    const s = g.build('shooter', a[0], a[1])!;
    const o = g.build('bombard', b[0], b[1])!;
    g.upgrade(s, 0, 3);
    const ms = s.host!, mo = o.host!;
    // move
    const q = g.moveQuote(s, c[0], c[1]);
    expect(q).toEqual({ ok: true, cost: Math.ceil(s.spent * MOVE_PRICE), afford: true });
    expect(g.machineMoveQuote(ms, c[0], c[1])).toEqual(q);
    expect(g.machineMoveQuote(ms, b[0], b[1]).ok).toBe(false); // taken
    expect(g.machineMoveQuote(ms, a[0], a[1]).ok).toBe(false); // same tile
    let gold = g.gold;
    expect(g.moveTower(s, c[0], c[1])).toBe(true);
    expect(g.gold).toBe(gold - q.cost);
    expect(s.host).toBe(ms);
    expect([ms.c, ms.r]).toEqual(c);
    expect(g.machineAt(a[0], a[1])).toBe(null);
    consistent(g); legacy(g);
    // the machine call moves it back
    expect(g.moveMachine(ms, a[0], a[1])).toBe(true);
    expect([s.c, s.r]).toEqual(a);
    consistent(g);
    // swap
    const sq = g.swapQuote(s, o);
    expect(sq).toEqual({ ok: true, cost: Math.ceil(Math.min(s.spent, o.spent) * MOVE_PRICE), afford: true });
    expect(g.machineSwapQuote(ms, mo)).toEqual(sq);
    expect(g.machineSwapQuote(ms, ms).ok).toBe(false);
    gold = g.gold;
    expect(g.swapTowers(s, o)).toBe(true);
    expect(g.gold).toBe(gold - sq.cost);
    expect([s.c, s.r, o.c, o.r]).toEqual([...b, ...a]);
    expect(g.machineAt(a[0], a[1])).toBe(mo);
    expect(g.machineAt(b[0], b[1])).toBe(ms);
    consistent(g); legacy(g);
    expect(g.swapMachines(ms, mo)).toBe(true);
    expect(g.towerAt(a[0], a[1])).toBe(s);
    consistent(g); legacy(g);
    // a sold machine can neither move nor swap
    g.sell(o);
    expect(g.moveQuote(o, c[0], c[1]).ok).toBe(false);
    expect(g.moveTower(o, c[0], c[1])).toBe(false);
    expect(g.swapQuote(s, o).ok).toBe(false);
    expect(g.swapTowers(s, o)).toBe(false);
    expect(g.machineMoveQuote(mo, c[0], c[1]).ok).toBe(false);
    expect(g.machineSwapQuote(ms, mo).ok).toBe(false);
    consistent(g); legacy(g);
  });

  test('a played run stays consistent; the snapshot carries the machine layer and restores it', () => {
    const g = new Game({ seed: 77 });
    playTo(g, 14);
    consistent(g); legacy(g);
    // some selling, moving and swapping in the middle of the run
    const [x, y] = [g.towers[0], g.towers[g.towers.length - 1]];
    setGold(g, 1e9);
    expect(g.swapTowers(x, y)).toBe(true);
    const spot = free(g)[0];
    expect(g.moveTower(x, spot[0], spot[1])).toBe(true);
    g.sell(g.towers[1]);
    consistent(g); legacy(g);
    playTo(g, 16); // the next wave start takes the snapshot
    const s = JSON.parse(JSON.stringify(g.snapshot())) as RunSave;
    expect(s.v).toBe(RUN_SAVE_VERSION);
    expect(s.v).toBe(2);
    expect(s.machines!.length).toBe(s.towers.length);
    for (const ms of s.machines!) {
      const ts = s.towers.find((t) => t.id === ms.id)!;
      expect(ms).toEqual({ id: ts.id, c: ts.c, r: ts.r, level: 0, spent: 0, frame: s.worldAge, nodes: [], modules: [ts.id], main: ts.id });
    }
    const r = Game.fromSave(s)!;
    expect(r).not.toBe(null);
    consistent(r); legacy(r);
    expect(r.machines.map((m) => [m.id, m.c, m.r, m.main!.id])).toEqual(s.machines!.map((m) => [m.id, m.c, m.r, m.main]));
    expect(r.towers.map((t) => [t.id, t.type, t.c, t.r])).toEqual(s.towers.map((t) => [t.id, t.type, t.c, t.r]));
    // the restored board sells, moves and saves like any other
    const t = r.towers[0];
    const want = Math.floor(t.spent * SELL_REFUND);
    expect(r.sell(t)).toBe(want);
    consistent(r); legacy(r);
  });

  test('a save from before machines (version 1) loads as legacy machines and plays the same', () => {
    const g = new Game({ seed: 21 });
    playTo(g, 12);
    const v2 = JSON.parse(JSON.stringify(g.snapshot())) as RunSave;
    const v1 = JSON.parse(JSON.stringify(v2)) as RunSave;
    v1.v = RUN_SAVE_V1;
    delete v1.machines;
    const a = Game.fromSave(v1)!, b = Game.fromSave(v2)!;
    expect(a).not.toBe(null);
    expect(b).not.toBe(null);
    consistent(a); legacy(a);
    expect(a.machines.map((m) => [m.id, m.c, m.r, m.frame])).toEqual(b.machines.map((m) => [m.id, m.c, m.r, m.frame]));
    a.start(); b.start();
    for (let i = 0; i < 60 * 45; i++) { a.step(DT); b.step(DT); }
    expect([a.wave, a.lives, a.gold, a.stats.kills, a.stats.dealt]).toEqual([b.wave, b.lives, b.gold, b.stats.kills, b.stats.dealt]);
    // what it saves next is version 2
    expect(a.snapshot()!.v).toBe(2);
    expect(a.snapshot()!.machines!.length).toBe(a.towers.length);
  });

  test('a broken machine layer is refused, never half-loaded', () => {
    const g = rich();
    const [p, q] = free(g);
    g.build('shooter', p[0], p[1]);
    g.build('bombard', q[0], q[1]);
    g.start();
    const ok = JSON.parse(JSON.stringify(g.snapshot())) as RunSave;
    expect(Game.fromSave(ok)).not.toBe(null);
    const [m0, m1] = ok.machines as [MachineSave, MachineSave];
    const lane = (() => { for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (g.path.blocked[r * COLS + c]) return [c, r]; return [0, 0]; })();
    const bad: unknown[] = [
      { ...ok, machines: undefined },                                         // version 2 without the layer
      { ...ok, machines: 'none' },
      { ...ok, machines: [m0] },                                              // a tower without a machine
      { ...ok, machines: [m0, { ...m1, modules: [] , main: 0 }] },
      { ...ok, machines: [m0, m1, { ...m1 }] },                               // the same machine twice
      { ...ok, machines: [m0, { ...m1, id: m0.id }] },                        // two machines, one id
      { ...ok, machines: [{ ...m0, modules: [m0.main, m1.main] }, { ...m1, modules: [], main: 0 }] }, // a module off its machine's tile
      { ...ok, machines: [m0, { ...m1, c: m0.c, r: m0.r }] },                 // two machines on one tile
      { ...ok, machines: [m0, { ...m1, c: lane[0], r: lane[1] }] },           // on the lane
      { ...ok, machines: [m0, { ...m1, modules: [9999], main: 9999 }] },      // a module that is no tower
      { ...ok, machines: [m0, { ...m1, main: m0.main }] },                    // main is not one of its modules
      { ...ok, machines: [m0, { ...m1, main: 0 }] },                          // modules but no main
      { ...ok, machines: [m0, { ...m1, level: -1 }] }, { ...ok, machines: [m0, { ...m1, level: 1.5 }] },
      { ...ok, machines: [m0, { ...m1, spent: NaN }] }, { ...ok, machines: [m0, { ...m1, frame: 6 }] },
      { ...ok, machines: [m0, { ...m1, nodes: [7] }] }, { ...ok, machines: [m0, { ...m1, nodes: 'x' }] },
      { ...ok, machines: [m0, null] },
      { ...ok, v: 3 }, { ...ok, v: 0 },
    ];
    for (const b of bad) expect(Game.fromSave(b)).toBe(null);
    // a legacy machine has none of the tree (stage 1): a level or nodes on one are refused
    expect(Game.fromSave({ ...ok, machines: [m0, { ...m1, level: 7 }] })).toBe(null);
    expect(Game.fromSave({ ...ok, machines: [m0, { ...m1, nodes: ['spine:bombard:0'] }] })).toBe(null);
    expect(Game.fromSave({ ...ok, machines: [m0, { ...m1, legacy: 'no' }] })).toBe(null);
    expect(Game.fromSave({ ...ok, machines: [m0, { ...m1, mode: 'nearest' }] })).toBe(null);
    // its gold and its frame are the save's
    const h = Game.fromSave({ ...ok, machines: [m0, { ...m1, spent: 120, frame: 3, legacy: true }] })!;
    const hm = h.machines[1];
    expect([hm.legacy, hm.level, hm.spent, hm.frame, hm.nodes.length]).toEqual([true, 0, 120, 3, 0]);
    expect(h.machineGold(hm)).toBe(120 + hm.main!.spent);
    consistent(h);
  });

  test('frames follow the world age', () => {
    const r = recorder();
    const g = new Game({ seed: 4, fx: r.fx, sfx: r.sfx });
    const w = g as unknown as { wave: number; lives: number; gold: number };
    w.lives = 1e9; w.gold = 1e9;
    const [a, b] = free(g);
    const t = g.build('shooter', a[0], a[1])!;
    expect(t.host!.frame).toBe(0);
    w.wave = 29;
    g.start(); // wave 30: the age boss
    for (let i = 0; i < 60 * 400 && g.worldAge === 0; i++) g.step(DT);
    expect(g.worldAge).toBe(1);
    expect(t.host!.frame).toBe(1);
    const u = g.build('bombard', b[0], b[1])!;
    expect(u.host!.frame).toBe(1);
    w.wave = 100; // a tool that jumps ahead: the next wave sent brings the world along, and the frames with it
    g.callWave();
    run(g, 0.1);
    for (const m of g.machines) expect(m.frame).toBe(g.worldAge);
  });
});

describe('a machine with several modules (what stage 1 builds on)', () => {
  /** A tower of `family` at `age` from a scratch game, installed on machine m of g (Game.stackModule). */
  function stack(g: Game, m: Machine, family: (typeof FAMILY_IDS)[number], age = 0): Tower {
    const h = rich({ seed: 7 });
    const [a] = free(h);
    const t = h.build(family, a[0], a[1])!;
    while (t.pendingPicks > 0) h.pick(t, 0);
    advanceTo(h, t, Math.max(age, t.age));
    expect(g.stackModule(m, t)).toBe(true);
    return t;
  }

  test('modules share the tile, the host and the sale; the flat list holds them all', () => {
    const g = rich();
    // the first three free tiles of the best spot's neighbourhood: a Rally next to the machine reaches it
    const sp = spots(g, 2.5);
    const near = free(g).filter(([c, r]) => Math.abs(c - sp[0].c) + Math.abs(r - sp[0].r) > 0)
      .sort((p, q) => Math.hypot(p[0] - sp[0].c, p[1] - sp[0].r) - Math.hypot(q[0] - sp[0].c, q[1] - sp[0].r));
    const a: [number, number] = [sp[0].c, sp[0].r], b = near[0], c = near[1];
    const s = g.build('shooter', a[0], a[1])!;
    const o = g.build('rally', b[0], b[1])!;
    const m = s.host!;
    const x = stack(g, m, 'bombard', 2), y = stack(g, m, 'snare', 1);
    expect(same(m.modules, [s, x, y])).toBe(true);
    expect(m.main).toBe(s);
    expect(g.towerAt(a[0], a[1])).toBe(s);
    expect(same(g.towers, [s, o, x, y])).toBe(true);
    expect(g.machines.length).toBe(2);
    expect(new Set(g.towers.map((t) => t.id)).size).toBe(4);
    expect(g.stackModule(m, x)).toBe(false); // already on the board
    consistent(g);
    // prices come from the machine's whole gold
    const gold = s.spent + x.spent + y.spent;
    expect(g.machineGold(m)).toBe(gold);
    expect(g.sellValue(x)).toBe(Math.floor(gold * SELL_REFUND));
    expect(g.moveQuote(y, c[0], c[1]).cost).toBe(Math.ceil(gold * MOVE_PRICE));
    expect(g.swapQuote(s, x).ok).toBe(false); // two modules of one machine
    // every weapon module fires on its own at a target next to the machine; the Rally boosts each of them
    (g as unknown as { lives: number }).lives = 1e9;
    const e = dummy(g, 'brute', m.x, m.y, 0, 60);
    e.hp = e.maxHp = 1e15;
    expect(Math.hypot(e.x - m.x, e.y - m.y)).toBeLessThan(1.5);
    g.start();
    run(g, 30);
    for (const t of [s, x, y]) { expect(t.dealt).toBeGreaterThan(0); expect(t.buffed).toBe(true); }
    expect(same([s, x, y].map((t) => t.host), [m, m, m])).toBe(true);
    // move and swap carry all modules
    expect(g.moveTower(x, c[0], c[1])).toBe(true);
    for (const t of m.modules) expect([t.c, t.r]).toEqual(c);
    expect(g.swapTowers(y, o)).toBe(true);
    expect([o.c, o.r]).toEqual(c);
    for (const t of m.modules) expect([t.c, t.r]).toEqual(b);
    consistent(g);
    // the snapshot names the modules under one machine and restores them
    run(g, 60);
    const sv = JSON.parse(JSON.stringify(g.snapshot())) as RunSave;
    const ms = sv.machines!.find((k) => k.id === m.id)!;
    expect(ms.modules).toEqual([s.id, x.id, y.id]);
    expect(ms.main).toBe(s.id);
    const h = Game.fromSave(sv)!;
    expect(h).not.toBe(null);
    consistent(h);
    const hm = h.machineAt(m.c, m.r)!;
    expect(hm.modules.map((t) => [t.id, t.type])).toEqual([[s.id, 'shooter'], [x.id, 'bombard'], [y.id, 'snare']]);
    expect(h.towers.length).toBe(4);
    // selling any module sells the machine: one refund, every module gone, sell events for each
    const rec = recorder();
    const k = rich({ fx: rec.fx, sfx: rec.sfx });
    const kt = k.build('shooter', a[0], a[1])!;
    const kx = stack(k, kt.host!, 'plague', 3);
    const before = k.gold, want = Math.floor((kt.spent + kx.spent) * SELL_REFUND);
    expect(k.sell(kx)).toBe(want);
    expect(k.gold).toBe(before + want);
    expect(k.towers.length).toBe(0);
    expect(k.machines.length).toBe(0);
    expect(same(rec.events.filter((e) => e.kind === 'sell').map((e) => e.t), [kt, kx])).toBe(true);
    expect(k.zones.every((z) => (z as unknown as { src: SimTower }).src !== kx || z.kind === 'pool' || z.until <= k.time)).toBe(true);
    consistent(k);
  });
});

// =====================================================================================================
// Stage 1: machines with a mastery tree (buildMachine, levels, nodes, refunds, grades, saves).
// The tree's rules and prices come from src/mastery/model.ts; these tests name nodes by id and read prices from
// the model and the rules, so the design's numbers can move without breaking them.
// =====================================================================================================
import { CLOCK_MASTERY, AGE_STEP, ageDmgStep, formId as formOf } from '../src/data/ages';
import { MACHINE_PRICE_GROWTH, MASTERY_GRADES, MAX_MACHINES, REFUND_PAUSE, REFUND_PAUSE_MAX, TOWERS, UNDO_WINDOW } from '../src/config';
import { MASTERY_RULES, PRESET_BUILDS } from '../src/mastery/data/rules';
import { TREE, canBuy, cost as nodeCost, levelCap, levelGold, levelGoldSum, nextNode, pointsLeft, validate } from '../src/mastery/model';
import { spineId as S, synergyId as Y, tierNodeId as T, type NodeId } from '../src/mastery/contract';
import { registerSynergies } from '../src/abilities/registry';
import { TM_CHAMPION, TM_PATRON } from '../src/data/marks';
import { TIERS } from '../src/data/abilities';
import { givePerk } from './helpers';
import type { TargetMode, TowerId } from '../src/types';

type Poke = { gold: number; lives: number; wave: number; worldAge: number; nextId: number; time: number; recompute(): void };
const poke = (g: Game) => g as unknown as Poke;
const LVL = () => 1 + MASTERY_RULES.perLevel.damagePct / 100;
/** A number of a tier's rule (src/data/abilities.ts). */
const tierNum = (id: keyof typeof TIERS, key: string): number => (TIERS[id].numbers as unknown as Record<string, number>)[key];
const EXP = () => MASTERY_RULES.gradeStepExp ?? 1;
/** Focus (rules.focus): what a machine with ONE mastery gets on damage and payouts for its spare points; else 1. */
const FOCUS = (m: Machine): number =>
  (m.modules.length === 1 && m.pointsLeft > 0 ? 1 + (MASTERY_RULES.focus?.pctPerPoint ?? 0) / 100 * m.pointsLeft : 1);
/** What a lane's core grades give besides the power step, at grade g (1 / 0 when the rules give nothing there). */
const GRADE = (f: TowerId, key: 'rate' | 'radius' | 'width' | 'crit' | 'chain', g: number): number =>
  MASTERY_GRADES[f][key]?.[g] ?? (key === 'crit' || key === 'chain' ? 0 : 1);

/** A game on the rework's clock (the world starts Industrial), rich unless told otherwise; `age` = tree age 0..2. */
function world(age = 0, gold = 1e12, seed = 11): Game {
  const g = new Game({ seed, clock: CLOCK_MASTERY });
  poke(g).gold = gold;
  poke(g).lives = 1e9;
  if (age > 0) { poke(g).worldAge = 3 + age; poke(g).wave = [0, 60, 120][age]; }
  return g;
}
/** A machine on the k-th best tile with `level` levels and these nodes bought in order. */
function machine(g: Game, k: number, level: number, nodes: readonly NodeId[] = []): Machine {
  const sp = spots(g, 2.5)[k];
  const m = g.buildMachine(sp.c, sp.r)!;
  expect(m).not.toBe(null);
  g.buyLevel(m, level - m.level);
  expect(m.level).toBe(level);
  for (const id of nodes) {
    if (!g.buyNode(m, id)) throw new Error(`${id} refused: ${canBuy(m, id).reasons.map((r) => r.kind).join(', ')}`);
  }
  return m;
}
const mod = (g: Game, m: Machine, f: TowerId) => g.moduleOf(m, f) as SimTower;

describe('machines: placing, levels, points, the cap and overdrive', () => {
  test('a machine is placed empty at level 1 with one point; each machine on the board makes the next dearer', () => {
    const g = new Game({ seed: 3, clock: CLOCK_MASTERY });
    const gold0 = g.gold;
    expect(g.masteryAge).toBe(0);
    expect(g.machineQuote()).toEqual({ ok: true, cost: levelGold(1), afford: true, machines: 0 });
    const [a, b, c] = free(g);
    const id0 = poke(g).nextId;
    const m = g.buildMachine(a[0], a[1])!;
    expect(m.id).toBe(id0);
    expect(g.gold).toBe(gold0 - levelGold(1));
    expect([m.legacy, m.level, m.points, m.pointsLeft, m.overdrive, m.spent, m.worldAge, m.frame, m.mode]).toEqual([false, 1, 1, 1, 0, levelGold(1), 0, 3, 'first']);
    expect([m.nodes.length, m.modules.length, m.main]).toEqual([0, 0, null]);
    expect(g.machineAt(a[0], a[1])).toBe(m);
    expect(g.towerAt(a[0], a[1])).toBe(null); // no module yet
    expect(g.canBuild(a[0], a[1])).toBe(false);
    expect(g.towers.length).toBe(0);
    consistent(g);
    // the price rises with every machine and falls again when one is sold
    expect(g.machineQuote().cost).toBe(Math.round(levelGold(1) * MACHINE_PRICE_GROWTH));
    const m2 = g.buildMachine(b[0], b[1])!;
    expect(m2.spent).toBe(Math.round(levelGold(1) * MACHINE_PRICE_GROWTH));
    expect(g.machineQuote()).toMatchObject({ cost: Math.round(levelGold(1) * MACHINE_PRICE_GROWTH ** 2), machines: 2 });
    expect(g.buildMachine(a[0], a[1])).toBe(null);           // taken
    expect(g.buildMachine(1, 2)).toBe(null);                 // the lane
    const want = Math.floor(m2.spent * SELL_REFUND);
    expect(g.machineSellValue(m2)).toBe(want);
    expect(g.sellMachine(m2)).toBe(want);
    expect(g.machineQuote().machines).toBe(1);
    // legacy towers do not count, and their price does not move
    const shooter = g.cost('shooter');
    g.build('shooter', b[0], b[1]);
    expect(g.machineQuote().machines).toBe(1);
    expect(shooter).toBe(TOWERS.shooter.cost);
    // not without the gold; Fire Sale covers placing
    setGold(g, g.machineQuote().cost - 1);
    expect(g.machineQuote().afford).toBe(false);
    expect(g.buildMachine(c[0], c[1])).toBe(null);
    setGold(g, 1e6);
    givePerk(g, 'cost', 2);
    expect(g.machineQuote().cost).toBe(Math.round(levelGold(1) * MACHINE_PRICE_GROWTH * g.mods.cost));
    consistent(g);
  });

  test('the board holds MAX_MACHINES machines at most', () => {
    const g = world(0, 1e30);
    const tiles = free(g);
    for (let i = 0; i < MAX_MACHINES; i++) expect(g.buildMachine(tiles[i][0], tiles[i][1])).not.toBe(null);
    expect(g.machineQuote()).toMatchObject({ ok: false, afford: false, machines: MAX_MACHINES });
    expect(g.buildMachine(tiles[MAX_MACHINES][0], tiles[MAX_MACHINES][1])).toBe(null);
    expect(g.build('shooter', tiles[MAX_MACHINES][0], tiles[MAX_MACHINES][1])).not.toBe(null); // the old game is not limited
    consistent(g);
  });

  test('levels cost the rules\' gold, give a point each up to the cap of the age, and go on as overdrive', () => {
    const g = world(0, 0);
    setGold(g, levelGold(1));
    const m = machine(g, 0, 1);
    expect(g.levelQuote(m, 1)).toEqual({ levels: 0, cost: levelGold(2), fullCost: levelGold(2), toLevel: 1, points: 0, overdrive: 0 });
    expect(g.buyLevel(m, 1)).toBe(0);
    setGold(g, levelGoldSum(1, 6) + 3);
    expect(g.levelQuote(m, 0)).toMatchObject({ levels: 0, cost: levelGold(2) });
    expect(g.buyLevel(m, 0)).toBe(0);
    expect(g.levelQuote(m, 10)).toEqual({ levels: 5, cost: levelGoldSum(1, 6), fullCost: levelGoldSum(1, 6), toLevel: 6, points: 5, overdrive: 0 });
    expect(g.buyLevel(m, Infinity)).toBe(5);
    expect(g.gold).toBe(3);
    expect([m.level, m.points, m.pointsLeft, m.spent]).toEqual([6, 6, 6, levelGoldSum(0, 6)]);
    // up to the cap and past it
    const cap = levelCap(0);
    setGold(g, 1e9);
    expect(g.levelQuote(m, cap - 6 + 3)).toMatchObject({ levels: cap - 6 + 3, toLevel: cap + 3, points: cap - 6, overdrive: 3 });
    g.buyLevel(m, cap - 6);
    expect([m.level, m.points, m.overdrive]).toEqual([cap, cap, 0]);
    expect(g.levelQuote(m, 1)).toMatchObject({ levels: 1, cost: levelGold(cap + 1), points: 0, overdrive: 1 });
    expect(g.buyLevel(m, 3)).toBe(3);
    expect([m.level, m.points, m.pointsLeft, m.overdrive]).toEqual([cap + 3, cap, cap, 3]);
    expect(g.machineView(m)).toMatchObject({ level: cap + 3, levelCap: cap, pointCap: MASTERY_RULES.pointCap, points: cap, pointsSpent: 0, pointsLeft: cap, overdrive: 3, nextLevel: levelGold(cap + 4), patron: 1 });
    expect(g.machineView(m).levelMul).toBeCloseTo(LVL() ** (cap + 3), 9);
    // the world advances (the first wave of the second age on this clock): the overdrive levels hand over their points
    poke(g).wave = CLOCK_MASTERY.ageWaves;
    g.start();
    expect([g.wave, g.worldAge, g.masteryAge]).toEqual([CLOCK_MASTERY.ageWaves + 1, 4, 1]);
    expect([m.worldAge, m.frame, m.points, m.pointsLeft, m.overdrive]).toEqual([1, 4, cap + 3, cap + 3, 0]);
    // above the last cap levels stay overdrive for ever
    poke(g).worldAge = 5;
    g.buyLevel(m, MASTERY_RULES.pointCap + 5 - m.level);
    expect([m.worldAge, m.level, m.points, m.overdrive]).toEqual([2, MASTERY_RULES.pointCap + 5, MASTERY_RULES.pointCap, 5]);
  });

  test('Heirloom and Fire Sale make levels cheaper', () => {
    const g = new Game({ seed: 3, clock: CLOCK_MASTERY, meta: { heirloom: 5 } });
    poke(g).gold = 1e9;
    const m = machine(g, 0, 1);
    const q = g.levelQuote(m, 1);
    expect(q.cost).toBeLessThan(levelGold(2));
    givePerk(g, 'cost', 3);
    expect(g.levelQuote(m, 1).cost).toBeLessThan(q.cost);
    expect(g.levelQuote(m, 1).cost).toBe(g.machineView(m).nextLevel);
  });
});

describe('machines: nodes', () => {
  test('a lane\'s first core node installs its mastery as a module; further core nodes are its grades', () => {
    const g = world();
    const m = machine(g, 0, 12);
    const id0 = poke(g).nextId;
    expect(g.nodeQuote(m, S('shooter', 0))).toEqual({ known: true, owned: false, ok: true, cost: MASTERY_RULES.cost.install[0], pointsLeft: 12, refundable: false, refundPause: 0 });
    expect(g.buyNode(m, S('shooter', 0))).toBe(true);
    const t = mod(g, m, 'shooter');
    expect(t.id).toBe(id0);
    expect(t.host as Machine).toBe(m);
    expect([t.type, t.grade, t.c, t.r, t.lv, t.paths, t.ageUps, t.pendingPicks] as unknown[]).toEqual(['shooter', 0, m.c, m.r, [0, 0, 0], [0, 0, 0], 0, 0]);
    expect([t.age, t.form]).toEqual([3, formOf('shooter', 3)]); // it looks like the machine's frame
    expect(same(g.towers, [t])).toBe(true);
    expect(same(m.modules, [t])).toBe(true);
    expect(m.main).toBe(t);
    expect(g.towerAt(m.c, m.r)).toBe(t);
    expect(m.pointsLeft).toBe(12 - MASTERY_RULES.cost.install[0]);
    expect(g.nodeQuote(m, S('shooter', 0))).toMatchObject({ owned: true, ok: false, refundable: true });
    consistent(g);
    // grade 0 is the family's plain tower, times the level bonus (and Focus for its spare points: one mastery)
    expect(t.s.dmg).toBeCloseTo(TOWERS.shooter.base.dmg * LVL() ** 12 * FOCUS(m), 9);
    expect([t.s.rate, t.s.range, t.s.crit]).toEqual([TOWERS.shooter.base.rate * GRADE('shooter', 'rate', 0), TOWERS.shooter.base.range, GRADE('shooter', 'crit', 0)]);
    // grade II: the old age step (to the rules' exponent) and what the rules' grade table gives besides
    expect(g.buyNode(m, S('shooter', 1))).toBe(true);
    expect(t.grade).toBe(1);
    expect(t.s.dmg).toBeCloseTo(TOWERS.shooter.base.dmg * ageDmgStep('shooter') ** EXP() * LVL() ** 12 * FOCUS(m), 9);
    expect(t.s.rate).toBeCloseTo(TOWERS.shooter.base.rate * GRADE('shooter', 'rate', 1), 9);
    expect(g.buyNode(m, S('shooter', 2))).toBe(true);
    expect(t.s.crit).toBeCloseTo(GRADE('shooter', 'crit', 2), 9);
    expect(m.pointsLeft).toBe(pointsLeft(m));
    expect(m.pointsLeft).toBe(12 - MASTERY_RULES.cost.install[0] - MASTERY_RULES.cost.core[1] - MASTERY_RULES.cost.core[2]);
    // a second lane costs the second install price and is a second module on the same tile
    expect(g.nodeQuote(m, S('bombard', 0)).cost).toBe(MASTERY_RULES.cost.install[1]);
    expect(g.buyNode(m, S('bombard', 0))).toBe(true);
    const b = mod(g, m, 'bombard');
    expect(same(m.modules, [t, b])).toBe(true);
    expect(same(g.towers, [t, b])).toBe(true);
    expect([b.grade, b.x, b.y]).toEqual([0, t.x, t.y]);
    expect(m.main).toBe(t); // the lane with the most points
    expect(validate(m).ok).toBe(true);
    consistent(g);
  });

  test('tier nodes are the module\'s ability tiers; synergy nodes are owned; the model refuses what the rules forbid', () => {
    const g = world();
    const m = machine(g, 0, 16, [S('shooter', 0), S('shooter', 1)]);
    const t = mod(g, m, 'shooter');
    expect(t.hk.shot ?? t.hk.fire ?? null).toBe(null);
    expect(g.buyNode(m, T('shooter.volley.1'))).toBe(true);
    expect(t.paths).toEqual([1, 0, 0]);
    expect(t.hk.fire).not.toBe(null); // the family's fire function runs for a tiered module
    expect(g.buyNode(m, T('shooter.longshot.1'))).toBe(true);
    expect(t.paths[TIERS['shooter.longshot.1'].path]).toBe(1);
    // refused: twice, a tier whose core column is missing, a tier out of order, an unknown node
    expect(g.buyNode(m, T('shooter.volley.1'))).toBe(false);
    expect(g.buyNode(m, T('shooter.volley.2'))).toBe(false); // column III: needs Core III
    expect(g.nodeQuote(m, T('shooter.volley.2'))).toMatchObject({ known: true, owned: false, ok: false });
    expect(g.buyNode(m, T('shooter.volley.3'))).toBe(false);
    expect(g.buyNode(m, 'spine:shooter:9' as NodeId)).toBe(false);
    expect(g.nodeQuote(m, 'tier:nothing' as NodeId)).toMatchObject({ known: false, ok: false });
    // refused: a lane's later grade before the one below it, and a column the world age has not opened
    expect(g.buyNode(m, S('rally', 1))).toBe(false);
    expect(g.buyNode(m, S('shooter', 2))).toBe(true);
    expect(MASTERY_RULES.gradeAge[3]).toBeGreaterThan(0);
    expect(g.buyNode(m, S('shooter', 3))).toBe(false);
    expect(canBuy(m, S('shooter', 3)).reasons.some((r) => r.kind === 'age')).toBe(true);
    // a combination node needs both lanes' core nodes of its column
    expect(g.buyNode(m, Y('rally', 'shooter', 1))).toBe(false);
    expect(g.buyNode(m, S('rally', 0))).toBe(true);
    expect(g.buyNode(m, S('rally', 1))).toBe(true);
    expect(g.buyNode(m, Y('rally', 'shooter', 1))).toBe(true);
    expect(m.nodes[m.nodes.length - 1]).toBe(Y('rally', 'shooter', 1));
    expect(g.machineView(m).synergies).toEqual([Y('rally', 'shooter', 1)]);
    // refused: a third mastery (rule 4a: the rules' maxLanes)
    if ((MASTERY_RULES.maxLanes ?? 2) <= 2) {
      expect(g.buyNode(m, S('bombard', 0))).toBe(false);
      expect(canBuy(m, S('bombard', 0)).reasons.some((r) => r.kind === 'lanes')).toBe(true);
    }
    // refused: more than the points allow
    expect(m.pointsLeft).toBe(pointsLeft(m));
    const dear = TREE.list.find((n) => !m.nodes.includes(n.id) && canBuy(m, n.id).reasons.length === 1 && canBuy(m, n.id).reasons[0].kind === 'points');
    if (dear) expect(g.buyNode(m, dear.id)).toBe(false);
    expect(validate(m).ok).toBe(true);
    consistent(g);
  });

  test('the old ladder refuses a module, and the tree refuses a legacy tower', () => {
    const g = world();
    const m = machine(g, 0, 8, [S('shooter', 0), S('shooter', 1), T('shooter.volley.1')]);
    const t = mod(g, m, 'shooter');
    const gold = g.gold;
    expect(g.upgradeQuote(t, 0, 1)).toEqual({ levels: 0, cost: 0, maxed: true, needAdvance: false, leftInAge: 0 });
    expect(g.upgrade(t, 0, 1)).toBe(0);
    expect(g.advanceQuote(t).ready).toBe(false);
    expect(g.advance(t, 0)).toBe(false);
    expect(g.pick(t, 1)).toBe(false);
    expect(g.changePick(t, 1)).toBe(false);
    expect(g.gold).toBe(gold);
    expect([t.lv, t.paths, t.age, t.grade]).toEqual([[0, 0, 0], [1, 0, 0], 3, 1]);
    // a legacy tower beside it
    const sp = spots(g, 2.5)[1];
    const old = g.build('shooter', sp.c, sp.r)!;
    const lm = old.host!;
    expect(g.levelQuote(lm, 1)).toEqual({ levels: 0, cost: 0, fullCost: 0, toLevel: 0, points: 0, overdrive: 0 });
    expect(g.buyLevel(lm, 1)).toBe(0);
    expect(g.buyNode(lm, S('bombard', 0))).toBe(false);
    expect(g.refundNode(lm, S('shooter', 0))).toBe(false);
    expect(g.nodeQuote(lm, S('bombard', 0))).toMatchObject({ known: true, ok: false, refundable: false });
    expect(g.machineView(lm)).toMatchObject({ level: 0, points: 0, lanes: [], gold: old.spent });
    expect(g.upgrade(old, 0, 2)).toBe(2); // and it still climbs its own ladder
    expect(g.gold).toBeLessThan(gold);
    consistent(g);
  });

  test('refunds: nothing owned may depend on the node; points return; a refunded install takes the module off', () => {
    const g = world();
    const m = machine(g, 0, 20, [S('shooter', 0), S('shooter', 1), T('shooter.volley.1'), S('rally', 0), S('rally', 1), Y('rally', 'shooter', 1)]);
    const t = mod(g, m, 'shooter'), b = mod(g, m, 'rally');
    const left = m.pointsLeft;
    // blocked: the tier hangs on Core II, the synergy on both Core IIs, grade II on grade I
    expect(g.refundNode(m, S('shooter', 1))).toBe(false);
    expect(g.refundNode(m, S('rally', 1))).toBe(false);
    expect(g.refundNode(m, S('rally', 0))).toBe(false);
    expect(g.nodeQuote(m, S('shooter', 1))).toMatchObject({ owned: true, refundable: false });
    expect(g.refundNode(m, T('shooter.volley.2'))).toBe(false); // not owned
    // a tier
    expect(g.nodeQuote(m, T('shooter.volley.1'))).toMatchObject({ owned: true, refundable: true, cost: nodeCost(m, T('shooter.volley.1')) });
    expect(g.refundNode(m, T('shooter.volley.1'))).toBe(true);
    expect(t.paths).toEqual([0, 0, 0]);
    expect(t.hk.fire).toBe(null);
    expect(m.pointsLeft).toBe(left + MASTERY_RULES.cost.tier[0]);
    // the synergy, then a grade
    expect(g.refundNode(m, Y('rally', 'shooter', 1))).toBe(true);
    const dmg = t.s.dmg;
    expect(g.refundNode(m, S('shooter', 1))).toBe(true);
    expect(t.grade).toBe(0);
    expect(t.s.dmg).toBeCloseTo(dmg / ageDmgStep('shooter') ** EXP(), 9);
    // an install: the module goes, for no gold; installs are counted, so the refund returns the LAST install price
    const gold = g.gold;
    expect(g.refundNode(m, S('rally', 1))).toBe(true);
    const back = nodeCost(m, S('rally', 0));
    expect(back).toBe(MASTERY_RULES.cost.install[1]); // two lanes run: the second install's price comes back
    const before = m.pointsLeft;
    expect(g.refundNode(m, S('rally', 0))).toBe(true);
    expect(m.pointsLeft).toBe(before + back);
    expect(g.gold).toBe(gold);
    expect(g.moduleOf(m, 'rally')).toBe(null);
    expect(g.towers.indexOf(b)).toBe(-1);
    expect(same(m.modules, [t])).toBe(true);
    expect(validate(m).ok).toBe(true);
    expect(m.pointsLeft).toBe(pointsLeft(m));
    consistent(g);
    // everything back: an empty machine again, all its points unspent
    for (const id of [S('shooter', 0)]) expect(g.refundNode(m, id)).toBe(true);
    expect([m.nodes.length, m.modules.length, m.main, m.pointsLeft, g.towers.length]).toEqual([0, 0, null, 20, 0]);
    expect(g.towerAt(m.c, m.r)).toBe(null);
    consistent(g);
  });

  test('a refund makes the machine\'s weapons stand still, unless the node was bought a moment ago (undo)', () => {
    const g = world();
    const m = machine(g, 0, 20, [S('shooter', 0), S('shooter', 1), T('shooter.volley.1'), S('rally', 0)]);
    const t = mod(g, m, 'shooter'), r = mod(g, m, 'rally');
    const e = dummy(g, 'brute', m.x, m.y, 0, 60);
    e.hp = e.maxHp = 1e15;
    g.start();
    run(g, 1);
    // undo: bought within the window, taken back at once, no pause
    expect(g.buyNode(m, T('shooter.longshot.1'))).toBe(true);
    expect(g.nodeQuote(m, T('shooter.longshot.1')).refundPause).toBe(0);
    expect(g.refundNode(m, T('shooter.longshot.1'))).toBe(true);
    expect(t.cd).toBeLessThan(1);
    let d0 = t.dealt;
    run(g, 1);
    expect(t.dealt).toBeGreaterThan(d0);
    // later: REFUND_PAUSE per node
    run(g, UNDO_WINDOW + 0.5);
    expect(g.nodeQuote(m, T('shooter.volley.1')).refundPause).toBe(REFUND_PAUSE);
    expect(g.refundNode(m, T('shooter.volley.1'))).toBe(true);
    expect(t.cd).toBeGreaterThanOrEqual(REFUND_PAUSE);
    expect(t.cd).toBeLessThanOrEqual(REFUND_PAUSE + 1);
    expect(r.cd).toBe(0); // a system has nothing to pause
    d0 = t.dealt;
    run(g, REFUND_PAUSE - 0.2);
    expect(t.dealt).toBe(d0);
    run(g, 2);
    expect(t.dealt).toBeGreaterThan(d0);
    // several refunds add up, to REFUND_PAUSE_MAX at most
    const more = [S('shooter', 2), S('rally', 1), T('shooter.longshot.1')];
    for (const id of more) expect(g.buyNode(m, id)).toBe(true);
    run(g, UNDO_WINDOW + 0.5);
    for (const id of [T('shooter.longshot.1'), S('rally', 1), S('shooter', 2)]) expect(g.refundNode(m, id)).toBe(true);
    expect(t.cd).toBeGreaterThan(3 * REFUND_PAUSE - 0.01);
    expect(t.cd).toBeLessThanOrEqual(3 * REFUND_PAUSE + 1);
    for (let k = 0; k < 4; k++) { expect(g.buyNode(m, S('rally', 1))).toBe(true); poke(g).time += UNDO_WINDOW + 1; expect(g.refundNode(m, S('rally', 1))).toBe(true); }
    expect(t.cd).toBe(REFUND_PAUSE_MAX);
  });
});

describe('machines: several masteries on one tile', () => {
  test('every weapon fires by itself with its own range and cooldown; the machine\'s own Command boosts them', () => {
    const g = world();
    const m = machine(g, 0, 20, [S('shooter', 0), S('bombard', 0)]);
    const [gun, mortar] = (['shooter', 'bombard'] as const).map((f) => mod(g, m, f));
    expect([gun.s.range, mortar.s.range]).toEqual([TOWERS.shooter.base.range, TOWERS.bombard.base.range]);
    expect(gun.id).not.toBe(mortar.id);
    expect(gun.buffed).toBe(false);
    const e = dummy(g, 'brute', m.x, m.y, 0, 90);
    e.hp = e.maxHp = 1e15;
    g.start();
    run(g, 6);
    for (const t of [gun, mortar]) expect(t.dealt).toBeGreaterThan(0);
    expect(Math.round(gun.dealt)).not.toBe(Math.round(mortar.dealt));
    // decision (a) of the design: a machine's own support works on its own weapons
    g.refundNode(m, S('bombard', 0));
    expect(g.buyNode(m, S('rally', 0))).toBe(true);
    const cmd = mod(g, m, 'rally');
    expect(cmd.s.buffDmg).toBeCloseTo(MASTERY_GRADES.rally.buffDmg![0], 9);
    expect(cmd.s.range).toBeCloseTo(MASTERY_GRADES.rally.range![0], 9);
    for (const t of [gun]) { expect(t.buffed).toBe(true); expect(t.bd).toBeCloseTo(cmd.s.buffDmg, 9); expect(t.boostSrc).toBe(cmd.id); }
    expect(cmd.buffed).toBe(false);
    expect(gun.s.dmg).toBeCloseTo(TOWERS.shooter.base.dmg * LVL() ** 20 * (1 + cmd.s.buffDmg), 6);
    // and a machine next to it gets the same boost on every weapon
    const n = machine(g, 1, 6, [S('marksman', 0), S('plague', 0)]);
    if (Math.hypot(n.x - m.x, n.y - m.y) <= cmd.s.range) for (const t of n.modules) expect((t as SimTower).bd).toBeCloseTo(cmd.s.buffDmg, 9);
    consistent(g);
  });

  test('targeting: one control for the machine, and each weapon can keep its own mode', () => {
    const g = world();
    const m = machine(g, 0, 20, [S('shooter', 0), S('bombard', 0)]);
    const gun = mod(g, m, 'shooter'), mortar = mod(g, m, 'bombard');
    expect(g.machineModes(m)).toEqual(['first', 'strong', 'last', 'thickest']);
    g.setMachineMode(m, 'strong');
    expect([m.mode, gun.mode, mortar.mode]).toEqual(['strong', 'strong', 'strong']);
    g.setMachineMode(m, 'thickest'); // the gun does not offer it: it keeps what it had
    expect([m.mode, gun.mode, mortar.mode]).toEqual(['thickest', 'strong', 'thickest']);
    g.setMode(gun, 'last');
    expect([gun.mode, mortar.mode]).toEqual(['last', 'thickest']);
    g.setMachineMode(m, 'nearest' as TargetMode);
    expect(m.mode).toBe('thickest');
    // a Cryo has no aim of its own; a weapon installed later takes the machine's mode when it offers it
    const c = machine(g, 3, 6, [S('snare', 0)]);
    g.setMachineMode(c, 'thickest');
    expect([c.mode, mod(g, c, 'snare').mode]).toEqual(['thickest', 'first']);
    expect(g.buyNode(c, S('storm', 0))).toBe(true);
    expect(mod(g, c, 'storm').mode).toBe('thickest');
    const k = machine(g, 2, 4);
    g.setMachineMode(k, 'thickest');
    expect(g.buyNode(k, S('marksman', 0))).toBe(true);
    expect(mod(g, k, 'marksman').mode).toBe('first');
    expect(g.buyNode(k, S('bombard', 0))).toBe(true);
    expect(mod(g, k, 'bombard').mode).toBe('thickest');
    const sys = machine(g, 1, 4, [S('treasury', 0), S('rally', 0)]);
    expect(g.machineModes(sys)).toEqual([]);
  });

  test('the main module is the lane with the most points, and the modules share the machine\'s gold by their points', () => {
    const g = world();
    const m = machine(g, 0, 20, [S('rally', 0), S('shooter', 0)]);
    const cmd = mod(g, m, 'rally'), gun = mod(g, m, 'shooter');
    expect(m.main).toBe(gun); // the second install is dearer: the second lane already holds more points
    expect(g.towerAt(m.c, m.r)).toBe(gun);
    const view = () => g.machineView(m).lanes.map((l) => [l.mastery, l.grade, l.points, l.main]);
    expect(view()).toEqual([['rally', 0, MASTERY_RULES.cost.install[0], false], ['shooter', 0, MASTERY_RULES.cost.install[1], true]]);
    g.buyNode(m, S('rally', 1)); g.buyNode(m, S('rally', 2));
    expect(m.main).toBe(cmd);
    // gold: all of it is the machine's; a module's `spent` is its share
    expect(g.machineGold(m)).toBe(m.spent);
    expect(m.spent).toBe(levelGoldSum(0, 20));
    expect(cmd.spent + gun.spent).toBeCloseTo(m.spent, 6);
    const pts = g.machineView(m).lanes.map((l) => l.points);
    expect(cmd.spent / gun.spent).toBeCloseTo(pts[0] / pts[1], 9);
    expect(g.sellValue(gun)).toBe(Math.floor(m.spent * SELL_REFUND));
    g.buyLevel(m, 1);
    expect(cmd.spent + gun.spent).toBeCloseTo(m.spent, 6);
    // the Treasury peg reads the shares: gold in weapons against gold in rigs
    const k = machine(g, 1, 8, [S('treasury', 0), S('bombard', 0)]);
    const x = g as unknown as { combatSpent: number; treSecs: number };
    const rig = mod(g, k, 'treasury');
    expect(rig.spent).toBeGreaterThan(0);
    expect(x.combatSpent).toBeCloseTo(m.spent + k.spent - rig.spent, 6);
    expect(x.treSecs).toBeCloseTo(rig.spent / (rig.s.income * rig.s.rate), 6);
  });

  test('sale, move and swap carry the whole machine', () => {
    const rec = recorder();
    const g = new Game({ seed: 11, clock: CLOCK_MASTERY, fx: rec.fx, sfx: rec.sfx });
    poke(g).gold = 1e9;
    const m = machine(g, 0, 10, [S('shooter', 0), S('plague', 0)]);
    const n = machine(g, 1, 4, [S('bombard', 0)]);
    const spot = free(g)[5];
    const [a, b] = [[m.c, m.r], [n.c, n.r]];
    const q = g.machineMoveQuote(m, spot[0], spot[1]);
    expect(q).toEqual({ ok: true, cost: Math.ceil(m.spent * MOVE_PRICE), afford: true });
    expect(g.moveQuote(mod(g, m, 'plague'), spot[0], spot[1])).toEqual(q);
    expect(g.moveMachine(m, spot[0], spot[1])).toBe(true);
    for (const t of m.modules) expect([t.c, t.r]).toEqual(spot);
    expect(g.machineAt(a[0], a[1])).toBe(null);
    expect(g.machineSwapQuote(m, n).cost).toBe(Math.ceil(Math.min(m.spent, n.spent) * MOVE_PRICE));
    expect(g.swapMachines(m, n)).toBe(true);
    expect([m.c, m.r, n.c, n.r]).toEqual([...b, ...spot]);
    consistent(g);
    // an empty machine moves and sells too
    const empty = machine(g, 3, 2);
    expect(g.moveMachine(empty, a[0], a[1])).toBe(true);
    expect(g.sellMachine(empty)).toBe(Math.floor(empty.spent * SELL_REFUND));
    const gold = g.gold;
    const want = Math.floor(m.spent * SELL_REFUND);
    expect(g.sell(mod(g, m, 'shooter'))).toBe(want);
    expect(g.gold).toBe(gold + want);
    expect(same(g.machines, [n])).toBe(true);
    expect(same(g.towers, [mod(g, n, 'bombard')])).toBe(true);
    consistent(g);
    expect(rec.calls.ev_sell).toBe(2);
  });

  test('looks: a module wears the machine\'s frame, whatever its grade', () => {
    const g = world(0);
    const m = machine(g, 0, 20, [S('storm', 0), S('storm', 1), S('storm', 2)]);
    const t = mod(g, m, 'storm');
    expect([m.frame, t.age, t.form, t.grade]).toEqual([3, 3, 'storm.industrial', 2]);
    poke(g).wave = CLOCK_MASTERY.ageWaves; // the last wave of the first age
    g.start();
    expect([m.frame, t.age, t.form, t.grade]).toEqual([4, 4, 'storm.modern', 2]);
    const fresh = machine(g, 1, 2, [S('shooter', 0)]);
    expect(mod(g, fresh, 'shooter').form).toBe('shooter.modern');
  });
});

describe('machines: where the power comes from', () => {
  const dmgOf = (f: TowerId, grade: number, level: number) => TOWERS[f].base.dmg * ageDmgStep(f) ** (grade * EXP()) * LVL() ** level;

  test('grade g is the old age step to the rules\' exponent on what age steps multiply; a level is the rules\' percent', () => {
    const g = world(2);
    const all: TowerId[] = ['shooter', 'storm', 'snare'];
    // one machine per mastery, each to grade VI at level 60 (its spare points give it Focus)
    const ms = {} as Record<TowerId, Machine>;
    all.forEach((f, i) => { ms[f] = machine(g, i, 60, [0, 1, 2, 3, 4, 5].map((k) => S(f, k as 0))); });
    for (const f of all) expect(mod(g, ms[f], f).s.dmg / FOCUS(ms[f])).toBeCloseTo(dmgOf(f, 5, 60), 3);
    const gun = mod(g, ms.shooter, 'shooter'), arc = mod(g, ms.storm, 'storm'), cryo = mod(g, ms.snare, 'snare');
    // what the grades give besides, from the rules' grade table
    expect(gun.s.rate).toBeCloseTo(TOWERS.shooter.base.rate * GRADE('shooter', 'rate', 5), 9);
    expect(gun.s.crit).toBeCloseTo(GRADE('shooter', 'crit', 5), 9);
    expect(arc.s.chain).toBe(TOWERS.storm.base.chain + GRADE('storm', 'chain', 5));
    expect(cryo.s.slow).toBeCloseTo(MASTERY_GRADES.snare.slow![5], 9);
    // the knobs are read when stats are made: other rules, other machine (the balance tools turn them)
    const rules = MASTERY_RULES as { gradeStepExp?: number; perLevel: { damagePct: number } };
    const keep = { exp: rules.gradeStepExp, pct: rules.perLevel.damagePct };
    try {
      rules.gradeStepExp = 0.5;
      rules.perLevel.damagePct = 8;
      poke(g).recompute();
      for (const f of all) expect(mod(g, ms[f], f).s.dmg / FOCUS(ms[f])).toBeCloseTo(TOWERS[f].base.dmg * ageDmgStep(f) ** 2.5 * 1.08 ** 60, 3);
      expect(g.machineView(ms.shooter).levelMul).toBeCloseTo(1.08 ** 60, 6);
      rules.gradeStepExp = 0;
      poke(g).recompute();
      expect(gun.s.dmg / FOCUS(ms.shooter)).toBeCloseTo(TOWERS.shooter.base.dmg * 1.08 ** 60, 6); // grades give no power, levels all of it
      expect(gun.s.rate).toBeCloseTo(TOWERS.shooter.base.rate * GRADE('shooter', 'rate', 5), 9);
    } finally {
      rules.gradeStepExp = keep.exp;
      rules.perLevel.damagePct = keep.pct;
      poke(g).recompute();
    }
    expect(gun.s.dmg / FOCUS(ms.shooter)).toBeCloseTo(dmgOf('shooter', 5, 60), 3);
  });

  test('the grade table is the rules\' own wherever they ship one, read when stats are made', () => {
    type Loose = { grades?: Partial<Record<TowerId, { chain?: number[]; rate?: number[] }>> };
    const rules = MASTERY_RULES as unknown as Loose;
    const keep = rules.grades;
    try {
      // the design's table for a lane is the table
      if (keep?.storm) expect(MASTERY_GRADES.storm).toBe(keep.storm as typeof MASTERY_GRADES.storm);
      const g = world();
      const m = machine(g, 0, 12, [S('storm', 0), S('storm', 1)]);
      const arc = mod(g, m, 'storm');
      rules.grades = { ...(keep ?? {}), storm: { chain: [3, 5, 5, 5, 5, 5] }, shooter: { rate: [2, 2, 2, 2, 2, 2] } };
      poke(g).recompute();
      expect(arc.s.chain).toBe(TOWERS.storm.base.chain + 5); // a tool that turns the rules is seen at the next stats
      const k = machine(g, 1, 3, [S('shooter', 0)]);
      expect(mod(g, k, 'shooter').s.rate).toBeCloseTo(TOWERS.shooter.base.rate * 2, 9);
      // a lane the rules do not list falls back to the simulation's own table
      rules.grades = { storm: { chain: [0, 0, 0, 0, 0, 0] } };
      expect(MASTERY_GRADES.rally.buffDmg!.length).toBe(6);
      expect(MASTERY_GRADES.snare.slow!.length).toBe(6);
      rules.grades = undefined;
      expect(MASTERY_GRADES.treasury.income).toBeGreaterThan(0);
    } finally {
      rules.grades = keep;
    }
  });

  test('grade 0 of every mastery is the family\'s plain base: no skipped age, no track level', () => {
    const g = world(0, 1e12);
    const fams: TowerId[] = ['shooter', 'bombard', 'snare', 'storm', 'marksman', 'plague'];
    fams.forEach((f, i) => {
      const m = machine(g, i, 1, [S(f, 0)]);
      const t = mod(g, m, f);
      expect(t.s.dmg).toBeCloseTo(TOWERS[f].base.dmg * LVL(), 9);
      expect(t.s.rate).toBeCloseTo(TOWERS[f].base.rate, 9);
      expect(t.s.range).toBeCloseTo(TOWERS[f].base.range, 9);
      expect([t.lv, t.pendingPicks]).toEqual([[0, 0, 0], 0]); // a late family brings no skipped levels and no build pick
    });
    // the old game builds the same late family with the steps and levels of the ages it skipped: a far stronger tower
    const o = rich();
    const old = o.build('storm', 4, 3)!;
    expect(old.lv[0]).toBeGreaterThan(0);
    expect(old.grade).toBe(undefined);
    expect(old.s.dmg).toBeGreaterThan(TOWERS.storm.base.dmg * 8);
  });

  test('Command and Salvage: grade numbers of their own; a level raises payouts, never a boost or a slow', () => {
    const g = world(2);
    const m = machine(g, 0, 30, [S('rally', 0), S('treasury', 0)]);
    const cm = machine(g, 1, 30, [S('snare', 0), S('bombard', 0)]);
    const cmd = mod(g, m, 'rally'), rig = mod(g, m, 'treasury'), cryo = mod(g, cm, 'snare');
    const G = MASTERY_GRADES;
    expect([cmd.s.buffDmg, cmd.s.buffRate, cmd.s.range]).toEqual([G.rally.buffDmg![0], G.rally.buffRate![0], G.rally.range![0]]);
    expect(rig.s.income).toBeCloseTo(G.treasury.income! * LVL() ** 30, 9);
    expect(rig.s.rate).toBeCloseTo(TOWERS.treasury.base.rate, 9);
    expect(cryo.s.slow).toBeCloseTo(G.snare.slow![0], 9);
    const boost = cmd.s.buffDmg, slow = cryo.s.slow, income = rig.s.income;
    g.buyLevel(m, 10); g.buyLevel(cm, 10);
    expect([cmd.s.buffDmg, cryo.s.slow]).toEqual([boost, slow]);
    expect(rig.s.income).toBeCloseTo(income * LVL() ** 10, 9);
    for (let k = 1; k <= 5; k++) { g.buyNode(m, S('rally', k as 1)); g.buyNode(m, S('treasury', k as 1)); }
    expect([cmd.grade, rig.grade]).toEqual([5, 5]);
    expect(cmd.s.buffDmg).toBeCloseTo(G.rally.buffDmg![5] * AGE_STEP.rallyBoost ** (5 * EXP()), 9);
    expect(cmd.s.buffRate).toBeCloseTo(G.rally.buffRate![5] * AGE_STEP.rallyBoost ** (5 * EXP()), 9);
    expect(cmd.s.range).toBeCloseTo(G.rally.range![5], 9);
    expect(rig.s.income).toBeCloseTo(G.treasury.income! * AGE_STEP.treasuryIncome ** (5 * EXP()) * LVL() ** 40, 6);
    expect(rig.s.rate).toBeCloseTo(TOWERS.treasury.base.rate / G.treasury.period![5], 9);
    expect(rig.s.bounty).toBeCloseTo(G.treasury.bounty![5], 9);
    expect(g.bounty).toBeCloseTo(G.treasury.bounty![5], 9);
    // the rig pays on its timer
    const earned = g.stats.goldEarned;
    g.start();
    run(g, 1 / TOWERS.treasury.base.rate + 0.5); // its first payout comes one full period after it was installed
    expect(g.stats.goldEarned - earned).toBeGreaterThanOrEqual(rig.s.income * 0.99);
  });

  test('perks and permanent upgrades reach modules as they reach towers', () => {
    const plain = world();
    const d = mod(plain, machine(plain, 0, 5, [S('shooter', 0)]), 'shooter').s.dmg;
    const g = new Game({ seed: 11, clock: CLOCK_MASTERY, meta: { dmg: 5 } });
    poke(g).gold = 1e9;
    const m = machine(g, 0, 5, [S('shooter', 0)]);
    expect(g.mods.dmg).toBeGreaterThan(1);
    expect(mod(g, m, 'shooter').s.dmg).toBeCloseTo(d * g.mods.dmg, 6);
    const multi = mod(g, m, 'shooter').s.multi;
    givePerk(g, 'shooter', 1); // Twin-Link: one more target for every Gun
    expect(mod(g, m, 'shooter').s.multi).toBe(multi + 1);
  });
});

describe('machines: the families that name other towers', () => {
  test('Prime Unit (Champion): the champion is a machine, all its weapons carry the boost', () => {
    const g = world();
    const cmdM = machine(g, 0, 20, [S('rally', 0), S('rally', 1), T('rally.banner.1')]);
    const cmd = mod(g, cmdM, 'rally');
    const near = free(g).filter(([c, r]) => Math.hypot(c + 0.5 - cmdM.x, r + 0.5 - cmdM.y) <= cmd.s.range).slice(0, 2);
    expect(near.length).toBe(2);
    const build = (at: [number, number], nodes: NodeId[]) => {
      const mm = g.buildMachine(at[0], at[1])!;
      g.buyLevel(mm, 9);
      for (const id of nodes) expect(g.buyNode(mm, id)).toBe(true);
      return mm;
    };
    const a = build(near[0], [S('shooter', 0), S('bombard', 0)]);
    const b = build(near[1], [S('marksman', 0)]);
    const champs = () => g.machines.filter((mm) => mm.modules.some((t) => (t.marks & TM_CHAMPION) !== 0));
    // it picks one machine by itself; the player can name another, by the machine's id or by one of its weapons
    expect(champs().length).toBe(1);
    expect(g.makeChampion(cmd, a.id)).toBe(true);
    run(g, 0.05);
    expect(same(champs(), [a])).toBe(true);
    const [gun, mortar] = [mod(g, a, 'shooter'), mod(g, a, 'bombard')];
    for (const t of [gun, mortar]) {
      expect(t.marks & TM_CHAMPION).toBe(TM_CHAMPION);
      expect(t.bd).toBeCloseTo(cmd.s.buffDmg * tierNum('rally.banner.1', 'boost_mul'), 9);
    }
    expect(mod(g, b, 'marksman').bd).toBe(0); // the others lose its boost
    expect(a.modules.map((t) => t.id)).toContain(cmd.link);
    expect(g.makeChampion(cmd, mod(g, b, 'marksman').id)).toBe(true);
    run(g, 0.05);
    expect(same(champs(), [b])).toBe(true);
    expect(gun.bd).toBe(0);
    expect(g.makeChampion(cmd, 987654)).toBe(false);
    // a machine never crowns itself (the design's ruling): with nothing else in reach its Prime Unit has no one
    const self = machine(g, 40, 20, [S('rally', 0), S('rally', 1), T('rally.banner.1'), S('storm', 0)]);
    const sc = mod(g, self, 'rally'), own = mod(g, self, 'storm');
    expect(g.makeChampion(sc, self.id)).toBe(false);
    expect(g.makeChampion(sc, own.id)).toBe(false);
    run(g, 0.05);
    expect(own.marks & TM_CHAMPION).toBe(0);
    if (!g.towers.some((t) => t.host !== self && t.type !== 'rally' && t.type !== 'treasury' && Math.hypot(t.x - self.x, t.y - self.y) <= sc.s.range)) {
      expect(sc.link).toBe(-1);
      expect(own.bd).toBe(0); // all of a Prime Unit's boost goes to its prime machine: none to its own weapon
    }
    // while a Command without Prime Unit boosts the weapon on its own machine
    const plain = machine(g, 41, 10, [S('rally', 0), S('storm', 0)]);
    expect(mod(g, plain, 'storm').bd).toBeGreaterThanOrEqual(mod(g, plain, 'rally').s.buffDmg);
  });

  test('Jump Start (Mentor) counts core grades', () => {
    const g = world();
    const cmdM = machine(g, 0, 20, [S('rally', 0), S('rally', 1), S('rally', 2), T('rally.banner.1'), T('rally.banner.2')]);
    const cmd = mod(g, cmdM, 'rally');
    // a gun on the machine next to it, two grades behind the Command
    const at = free(g).find(([c, r]) => Math.hypot(c + 0.5 - cmdM.x, r + 0.5 - cmdM.y) <= cmd.s.range)!;
    const gm = g.buildMachine(at[0], at[1])!;
    g.buyLevel(gm, 9);
    expect(g.buyNode(gm, S('shooter', 0))).toBe(true);
    const gun = mod(g, gm, 'shooter');
    expect(g.makeChampion(cmd, gm.id)).toBe(true);
    run(g, 0.05);
    const per = tierNum('rally.banner.2', 'per_age_gap'), champ = tierNum('rally.banner.1', 'boost_mul');
    expect(gun.bd).toBeCloseTo(cmd.s.buffDmg * champ * (1 + per * 2), 9);
    g.buyNode(gm, S('shooter', 1));
    expect(gun.bd).toBeCloseTo(cmd.s.buffDmg * champ * (1 + per * 1), 9);
    g.buyNode(gm, S('shooter', 2));
    expect(gun.bd).toBeCloseTo(cmd.s.buffDmg * champ, 9);
  });

  test('Parts Depot (Sponsor): levels cost less for the machines around it, never for its own', () => {
    const g = world();
    const depot = machine(g, 0, 12, [S('treasury', 0), S('treasury', 1), T('treasury.patron.1'), S('shooter', 0)]);
    const mul = tierNum('treasury.patron.1', 'price_mul'), reach = tierNum('treasury.patron.1', 'reach');
    const near = free(g).find(([c, r]) => Math.hypot(c + 0.5 - depot.x, r + 0.5 - depot.y) <= reach)!;
    const far = free(g).find(([c, r]) => Math.hypot(c + 0.5 - depot.x, r + 0.5 - depot.y) > reach + 1)!;
    const n = g.buildMachine(near[0], near[1])!, f = g.buildMachine(far[0], far[1])!;
    g.buyNode(n, S('bombard', 0)); g.buyNode(f, S('bombard', 0));
    expect(g.machineView(depot).patron).toBe(1);
    expect(mod(g, depot, 'shooter').marks & TM_PATRON).toBe(0);
    expect(g.levelQuote(depot, 1).cost).toBe(levelGold(13));
    expect(g.machineView(n).patron).toBe(mul);
    expect(mod(g, n, 'bombard').marks & TM_PATRON).toBe(TM_PATRON);
    expect(g.levelQuote(n, 1)).toMatchObject({ levels: 1, cost: Math.round(levelGold(2) * mul), fullCost: levelGold(2) });
    expect(g.levelQuote(f, 1).cost).toBe(levelGold(2));
    const gold = g.gold;
    g.buyLevel(n, 3);
    expect(gold - g.gold).toBe([2, 3, 4].reduce((a, k) => a + Math.round(levelGold(k) * mul), 0));
    expect(n.spent).toBe(g.machineGold(n));
  });
});

describe('machines: events for visuals and sound', () => {
  test('machineEvent tells what a machine did; modules still speak through towerEvent', () => {
    const rec = recorder();
    const seen: string[] = [];
    const fx = { ...rec.fx, machineEvent: (m: Machine, kind: string, node?: NodeId) => { seen.push(`${kind}${node ? ' ' + node : ''} @${m.c},${m.r}`); } };
    const g = new Game({ seed: 2, clock: CLOCK_MASTERY, fx, sfx: rec.sfx });
    poke(g).gold = 1e9;
    const [a, b] = free(g);
    const m = g.buildMachine(a[0], a[1])!;
    const at = `@${a[0]},${a[1]}`;
    g.buyLevel(m, 5);
    g.buyNode(m, S('shooter', 0)); g.buyNode(m, S('shooter', 1)); g.buyNode(m, T('shooter.volley.1'));
    g.refundNode(m, T('shooter.volley.1'));
    expect(seen).toEqual([`place ${at}`, `level ${at}`, `node spine:shooter:0 ${at}`, `node spine:shooter:1 ${at}`, `node tier:shooter.volley.1 ${at}`, `refund tier:shooter.volley.1 ${at}`]);
    expect([rec.calls.ev_place, rec.calls.ev_upgrade, rec.calls.ev_pick]).toEqual([1, 1, 1]);
    g.moveMachine(m, b[0], b[1]);
    g.sellMachine(m);
    expect(seen.slice(-2)).toEqual([`move @${b[0]},${b[1]}`, `sell @${b[0]},${b[1]}`]);
    expect(rec.calls.ev_sell).toBe(1);
    // the old game sends none
    const n = seen.length;
    const t = g.build('shooter', a[0], a[1])!;
    g.upgrade(t, 0, 1); g.moveTower(t, b[0], b[1]); g.sell(t);
    expect(seen.length).toBe(n);
  });
});

describe('machines: design decisions about siblings', () => {
  test('Static Charge counts the machine\'s other weapons: a Gun and Arc machine sparks by itself', () => {
    const arcs = (withGun: boolean): number => {
      const rec = recorder();
      const g = new Game({ seed: 8, clock: CLOCK_MASTERY, fx: rec.fx, sfx: rec.sfx });
      poke(g).gold = 1e12; poke(g).lives = 1e9; poke(g).worldAge = 4; poke(g).wave = 60;
      const nodes: NodeId[] = [S('storm', 0), S('storm', 1), S('storm', 2), S('storm', 3), S('storm', 4), T('storm.static.1'), T('storm.static.2')];
      const m = machine(g, 0, 40, withGun ? [...nodes, S('shooter', 0)] : nodes);
      for (const off of [-0.2, 0.2]) { const e = dummy(g, 'brute', m.x, m.y, off, 60); e.hp = e.maxHp = 1e15; }
      g.start();
      run(g, 4);
      // a spark runs from one enemy to another; a strike starts at the machine
      return rec.bolts.filter((b) => Math.hypot(b[0] - m.x, b[1] - m.y) > 1e-9).length;
    };
    expect(arcs(false)).toBe(0); // its own hits do not spark
    expect(arcs(true)).toBeGreaterThan(3);
  });
});

describe('machines: synergies have their merge point', () => {
  test('a registered synergy effect joins the hooks of the module it names while the machine owns the node', () => {
    const id = Y('rally', 'shooter', 1);
    const off = registerSynergies([
      { id, on: 'shooter', hooks: { stats: (_t, s) => { s.range += 1; } } },
      { id, on: 'rally', hooks: { stats: (_t, s) => { s.buffDmg += 0.07; } } },
    ]);
    try {
      const g = world();
      const m = machine(g, 0, 20, [S('shooter', 0), S('shooter', 1), S('rally', 0), S('rally', 1)]);
      const other = machine(g, 1, 20, [S('shooter', 0), S('shooter', 1), S('rally', 0), S('rally', 1)]);
      const gun = mod(g, m, 'shooter'), cmd = mod(g, m, 'rally');
      const [range, boost] = [gun.s.range, cmd.s.buffDmg];
      expect(gun.hk.stats).toBe(null);
      expect(g.buyNode(m, id)).toBe(true);
      expect(gun.s.range).toBeCloseTo(range + 1, 9);
      expect(cmd.s.buffDmg).toBeCloseTo(boost + 0.07, 9);
      expect(gun.hk.fire).toBe(null); // a synergy alone does not switch the family's fire function on
      expect(mod(g, other, 'shooter').s.range).toBeCloseTo(range, 9); // only the machine that owns it
      // tiers bought after it keep it; a save carries it
      expect(g.buyNode(m, T('shooter.volley.1'))).toBe(true);
      expect(gun.hk.stats!.length).toBeGreaterThanOrEqual(1);
      expect(gun.s.range).toBeCloseTo(range + 1, 9);
      g.start();
      const h = Game.fromSave(JSON.parse(JSON.stringify(g.snapshot())), { clock: CLOCK_MASTERY })!;
      expect(mod(h, h.machineAt(m.c, m.r)!, 'shooter').s.range).toBeCloseTo(range + 1, 9);
      expect(g.refundNode(m, T('shooter.volley.1'))).toBe(true);
      expect(g.refundNode(m, id)).toBe(true);
      expect(gun.s.range).toBeCloseTo(range, 9);
      expect(cmd.s.buffDmg).toBeCloseTo(boost, 9);
      expect(gun.hk.stats).toBe(null);
    } finally { off(); }
    // unregistered again: owning the node is free
    const g = world();
    const m = machine(g, 0, 20, [S('shooter', 0), S('shooter', 1), S('rally', 0), S('rally', 1), id]);
    expect(mod(g, m, 'shooter').hk.stats).toBe(null);
  });
});

describe('machines: cards', () => {
  test('nodeOffer: what a node would change, in this machine\'s numbers, without changing anything', () => {
    const g = world();
    const m = machine(g, 0, 12, [S('shooter', 0), S('shooter', 1)]);
    const t = mod(g, m, 'shooter');
    const snap = () => JSON.stringify({ s: t.s, p: t.paths, g: t.grade, n: m.nodes, left: m.pointsLeft });
    const before = snap();
    const tier = g.nodeOffer(m, T('shooter.volley.1'))!;
    expect(tier).toMatchObject({ kind: 'tier', mastery: 'shooter', module: t, tierId: 'shooter.volley.1' });
    expect(tier.numbers.length).toBeGreaterThan(0);
    expect(tier.before!.dmg).toBe(t.s.dmg);
    expect(tier.after!.multi).toBeGreaterThan(tier.before!.multi);
    const core = g.nodeOffer(m, S('shooter', 2))!;
    expect(core).toMatchObject({ kind: 'core', module: t, tierId: null, numbers: '' });
    // the grade's step, and Focus falls by the points the grade costs
    const pct = (MASTERY_RULES.focus?.pctPerPoint ?? 0) / 100;
    const focusAfter = 1 + pct * (m.pointsLeft - nodeCost(m, S('shooter', 2)));
    expect(core.after!.dmg).toBeCloseTo(core.before!.dmg * ageDmgStep('shooter') ** EXP() * focusAfter / FOCUS(m), 6);
    const install = g.nodeOffer(m, S('bombard', 0))!;
    expect(install.module).toBe(null);
    expect(install.before).toBe(null);
    expect(install.after!.dmg).toBeCloseTo(TOWERS.bombard.base.dmg * LVL() ** 12, 9);
    expect(install.after!.radius).toBe(TOWERS.bombard.base.radius);
    expect(g.nodeOffer(m, Y('rally', 'shooter', 1))).toMatchObject({ kind: 'synergy', before: null, after: null });
    expect(g.nodeOffer(m, T('bombard.cluster.1'))).toMatchObject({ kind: 'tier', module: null, before: null, after: null, numbers: '' });
    expect(g.nodeOffer(m, 'tier:nothing' as NodeId)).toBe(null);
    expect(snap()).toBe(before);
    expect(same(g.towers, [t])).toBe(true);
    // the card told the truth
    expect(g.buyNode(m, T('shooter.volley.1'))).toBe(true);
    expect(t.s.multi).toBe(tier.after!.multi);
    expect(g.dps(t)).toBeCloseTo(tier.after!.dps, 9);
  });
});

describe('machines: save and load', () => {
  function board(g: Game): Machine[] {
    const a = machine(g, 0, 20, [S('shooter', 0), S('shooter', 1), T('shooter.volley.1'), S('rally', 0), S('rally', 1), Y('rally', 'shooter', 1), T('rally.drums.1')]);
    const b = machine(g, 1, 14, [S('plague', 0), S('bombard', 0), S('bombard', 1), T('bombard.cluster.1')]);
    const c = machine(g, 2, 3);
    g.setMachineMode(b, 'strong');
    g.setMode(mod(g, a, 'shooter'), 'last');
    return [a, b, c];
  }
  const shape = (g: Game) => g.machines.map((m) => [m.id, m.c, m.r, m.legacy, m.level, m.points, m.pointsLeft, m.overdrive, m.spent, m.mode, m.frame, [...m.nodes],
    m.main ? m.main.id : 0, m.modules.map((t) => [t.id, t.type, t.grade, [...t.paths], t.mode, t.age, t.spent, t.s.dmg, t.s.rate, t.s.range, t.s.buffDmg, t.s.income, t.hk.fire !== null])]);

  test('the snapshot carries level, nodes and modules; the restored board is the same board and plays the same', () => {
    const g = world(0, 1e7, 31);
    board(g);
    const old = g.build('shooter', free(g)[9][0], free(g)[9][1])!; // a legacy tower on the same board
    g.upgrade(old, 0, 3);
    g.start();
    const sv = JSON.parse(JSON.stringify(g.snapshot())) as RunSave;
    expect(sv.v).toBe(RUN_SAVE_VERSION);
    const [sa, , sc] = sv.machines!;
    expect(sa).toMatchObject({ legacy: false, level: 20, mode: 'first' });
    expect(sa.nodes.length).toBe(7);
    expect(sc.modules).toEqual([]);
    expect(sv.machines![3].legacy).toBe(undefined);
    expect(sv.towers.filter((t) => t.grade !== undefined).length).toBe(sv.towers.length - 1);
    const a = Game.fromSave(sv, { clock: CLOCK_MASTERY })!, b = Game.fromSave(JSON.parse(JSON.stringify(sv)), { clock: CLOCK_MASTERY })!;
    expect(a).not.toBe(null);
    consistent(a);
    expect(shape(a)).toEqual(shape(b));
    // the same board as the one that was saved (it was saved before wave 1 went out)
    const fresh = world(0, 1e7, 31);
    board(fresh);
    const o2 = fresh.build('shooter', free(fresh)[9][0], free(fresh)[9][1])!;
    fresh.upgrade(o2, 0, 3);
    expect(shape(a)).toEqual(shape(fresh));
    for (const m of a.machines) if (!m.legacy) { expect(validate(m).ok).toBe(true); expect(m.pointsLeft).toBe(pointsLeft(m)); }
    // both restores play alike, and the tree goes on working
    a.start(); b.start();
    for (let i = 0; i < 60 * 40; i++) { a.step(DT); b.step(DT); }
    expect([a.wave, a.lives, a.gold, a.stats.kills, a.stats.dealt]).toEqual([b.wave, b.lives, b.gold, b.stats.kills, b.stats.dealt]);
    expect(a.stats.kills).toBeGreaterThan(0);
    const am = a.machines[0];
    expect(a.buyLevel(am, 1)).toBe(1);
    expect(a.nodeQuote(am, T('shooter.volley.1'))).toMatchObject({ owned: true, refundPause: REFUND_PAUSE }); // bought before the save
    expect(a.refundNode(am, T('shooter.volley.1'))).toBe(true);
    expect(a.buyNode(a.machines[2], S('snare', 0))).toBe(true);
    consistent(a);
  });

  test('a saved machine that its nodes do not explain is refused', () => {
    const g = world(0, 1e7, 31);
    const [a] = board(g);
    g.start();
    const ok = JSON.parse(JSON.stringify(g.snapshot())) as RunSave;
    expect(Game.fromSave(ok, { clock: CLOCK_MASTERY })).not.toBe(null);
    const ms = ok.machines![0];
    const gun = ok.towers.find((t) => t.id === mod(g, a, 'shooter').id)!;
    const withM = (m: Partial<MachineSave>) => ({ ...ok, machines: [{ ...ms, ...m }, ...ok.machines!.slice(1)] });
    const withT = (t: object) => ({ ...ok, towers: ok.towers.map((x) => (x.id === gun.id ? { ...x, ...t } : x)) });
    const bad: unknown[] = [
      withM({ level: 5 }),                                             // more nodes than points
      withM({ level: 0 }),
      withM({ nodes: [...ms.nodes].reverse() }),                       // not a buying order
      withM({ nodes: [...ms.nodes, 'spine:nothing:0'] }),
      withM({ nodes: [...ms.nodes, ms.nodes[0]] }),                    // twice
      withM({ nodes: ms.nodes.slice(0, 2) }),                          // modules and tiers the nodes do not give
      withM({ nodes: [...ms.nodes, S('shooter', 2), S('shooter', 3)] }), // a column the Industrial Age has not opened
      withM({ legacy: true }),                                         // a legacy machine with a level and nodes
      withM({ modules: [...ms.modules].reverse() }),                   // not the install order
      withT({ grade: 0 }), withT({ grade: undefined }), withT({ grade: 6 }), withT({ grade: 1.5 }),
      withT({ paths: [0, 0, 0] }), withT({ paths: [1, 1, 0] }),
      withT({ lv: [1, 0, 0] }), withT({ pendingPicks: 1 }), withT({ ageUps: 2 }),
      withT({ type: 'bombard' }),
      { ...ok, v: 1 },                                                  // version 1 knows no modules
    ];
    for (const b of bad) expect(Game.fromSave(b, { clock: CLOCK_MASTERY })).toBe(null);
    // the grade of a legacy tower is refused too
    const og = rich();
    og.build('shooter', 4, 3);
    og.start();
    const os = JSON.parse(JSON.stringify(og.snapshot())) as RunSave;
    expect(Game.fromSave(os)).not.toBe(null);
    expect(Game.fromSave({ ...os, towers: [{ ...os.towers[0], grade: 0 }] })).toBe(null);
  });
});

describe('machines: the design\'s example builds through the real game', () => {
  /** Levels the machine one at a time and buys the next node of the preset whenever one can be bought. */
  function follow(g: Game, m: Machine, p: (typeof PRESET_BUILDS)[number]): void {
    for (let guard = 0; guard < 500; guard++) {
      const id = nextNode(p.nodes, m);
      if (id) { expect(g.buyNode(m, id)).toBe(true); continue; }
      if (m.level >= p.level) break;
      expect(g.buyLevel(m, 1)).toBe(1);
    }
  }
  for (const p of PRESET_BUILDS) {
    test(`${p.name}: every node bought in order by level ${p.level}; it fights, saves and restores`, () => {
      const g = world(p.worldAge, 1e12, 5);
      const sp = spots(g, 2.5)[0];
      const m = g.buildMachine(sp.c, sp.r)!;
      follow(g, m, p);
      expect(m.level).toBe(p.level);
      expect([...m.nodes].sort()).toEqual([...p.nodes].sort());
      expect(m.pointsLeft).toBeGreaterThanOrEqual(0);
      expect(m.spent).toBe(levelGoldSum(0, p.level));
      const lanes = new Set(p.nodes.map((id) => TREE.nodes[id]).filter((n) => n.kind !== 'synergy').map((n) => n.lane));
      expect(new Set(m.modules.map((t) => t.type))).toEqual(lanes);
      for (const t of m.modules) {
        const n = TREE.lane[t.type];
        expect(t.grade).toBe(n.core.filter((c) => m.nodes.includes(c.id)).length - 1);
        expect(t.paths).toEqual(n.paths.map((q) => q.tiers.filter((k) => m.nodes.includes(k.id)).length) as [number, number, number]);
      }
      consistent(g);
      // a few waves of its own age: nothing throws, weapons deal damage, systems do their work
      g.start();
      for (let i = 0; i < 60 * 45; i++) { g.step(DT); if (g.canCall && g.enemies.length < 120) g.callWave(); }
      expect(g.over).toBe(false);
      for (const t of m.modules) {
        if (t.type === 'treasury') expect(g.stats.goldEarned).toBeGreaterThan(0);
        else if (t.type !== 'rally') expect(Number.isFinite(t.dealt) && t.dealt > 0).toBe(true);
      }
      expect(Number.isFinite(g.gold) && Number.isFinite(g.stats.dealt)).toBe(true);
      const h = Game.fromSave(JSON.parse(JSON.stringify(g.snapshot())), { clock: CLOCK_MASTERY })!;
      expect(h).not.toBe(null);
      const hm = h.machines[0];
      expect([hm.level, [...hm.nodes], hm.modules.map((t) => [t.type, t.grade, [...t.paths]])]).toEqual([m.level, [...m.nodes], m.modules.map((t) => [t.type, t.grade, [...t.paths]])]);
      h.start();
      run(h, 5);
      consistent(h);
    });
  }
});

describe('machines: determinism', () => {
  /** A scripted player: places machines on the best tiles as gold allows, each following one of the design's
   *  builds one level and one node at a time, and refunds and rebuys now and then. */
  function play(seed: number, waves: number): string {
    const g = new Game({ seed, clock: CLOCK_MASTERY });
    poke(g).lives = 1e6;
    const plans = PRESET_BUILDS.map((p) => p.nodes);
    const tiles = spots(g, 2.5);
    let next = 0, n = 0;
    const act = () => {
      if (g.pendingPerks > 0) { const ch = g.perkChoices(); if (ch.length) g.pickPerk(ch[0].id); }
      if (g.machines.length < 6 && g.machineQuote().afford && g.gold > g.machineQuote().cost * 2) g.buildMachine(tiles[g.machines.length].c, tiles[g.machines.length].r);
      for (const m of g.machines) {
        const plan = plans[(m.id + seed) % plans.length];
        for (let k = 0; k < 4; k++) {
          const id = nextNode(plan, m);
          if (id) { g.buyNode(m, id); continue; }
          if (g.buyLevel(m, 1) === 0) break;
        }
        if (++n % 37 === 0 && m.nodes.length) { const last = m.nodes[m.nodes.length - 1]; if (g.refundNode(m, last)) g.buyNode(m, last); }
      }
    };
    g.start();
    while (!g.over && g.wave < waves && g.time < waves * 45) {
      if (g.time >= next || g.pendingPerks > 0) { act(); next = g.time + 0.5; }
      g.step(DT);
    }
    return JSON.stringify([g.wave, g.lives, g.gold, g.stats.kills, g.stats.dealt, g.stats.goldEarned, g.time,
      g.machines.map((m) => [m.id, m.level, m.spent, m.nodes.join(' '), m.modules.map((t) => [t.id, t.type, t.grade, t.kills, t.dealt, t.cd, t.s.dmg])])]);
  }

  test('a fixed-seed run with machines is the same run every time', () => {
    const a = play(4242, 22), b = play(4242, 22);
    expect(a).toBe(b);
    const first = JSON.parse(a) as [number, number, number, number];
    expect(first[0]).toBeGreaterThanOrEqual(10);
    expect(first[3]).toBeGreaterThan(200);
    expect(play(4243, 12)).not.toBe(play(4242, 12));
  });
});
