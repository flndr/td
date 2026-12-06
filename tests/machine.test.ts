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
