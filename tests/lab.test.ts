// Machine Lab (src/lab): the game's optional custom lane, the shared spawn schedule, setups on machines
// (AODLAB3 with items; AODLAB2 still read), editing a lane's machine with the game's own calls, the measured
// result, and the replay. Tests that need working machines run once the simulation's buildMachine lands.
import { describe, expect, test } from 'bun:test';
import { Game } from '../src/game';
import { buildPath } from '../src/path';
import { WAYPOINTS, COLS, ROWS, SCENERY_TILES } from '../src/config';
import { CLOCK_MASTERY } from '../src/data/ages';
import { PRESET_BUILDS } from '../src/mastery/data/rules';
import { TREE, validate } from '../src/mastery/model';
import {
  LANE_ROW, LANE_WAYPOINTS, Lane, NO_MACHINES, defaultMachine, defaultSource, fitMachine, machinesReady, makeSchedule,
  presetMachine, type MachineConfig,
} from '../src/lab/sim';
import { decodeSetup, encodeSetup, findCode, firstVisitSetup, resultOf, setupText, type Setup } from '../src/lab/setup';
import { ITEMS } from '../src/mastery/data/items';
import { replay, replaySetup } from '../src/lab/replay';
import * as E from '../src/lab/engine';
import { rich, run, dummy } from './helpers';

const READY = machinesReady();
const OLD_V1 = 'AODLAB1.WzEsIjkxMGI2Njg1NiIsIjUwY2NkOTc4IixbMCwyMCwtMSwiMCIsNDAsNDAsMCwwLDFdLFtdLFtbWzAsNCw1LDIsNiwyLDIsIjAwIiwwLC0xLC0xXSxbNyw2LDcsMSw1LDAsMCwiIiwwLC0xLC0xXV0sW1sxLDQsNSwzLDE1LDAsMCwiMTAwIiwwLC0xLC0xXV0sW1swLDQsNSwyLDYsMiwyLCIwMCIsMCwtMSwtMV0sWzYsNSw1LDIsNSwwLDAsIjEiLDAsNCw1XV1dLFtbMzc2NDUsMTMxOCw5MCw1OCw1MTA0OSwyODU3LDExMTQyLDFdLFs5OTk0OSw2OTA5LDE5MiwwLDAsMTQ0NywyNjI3NDUsMV0sWzk5OTQ5LDU3MDYsMTkyLDAsMCwxNzUyLDI2MzQzLDFdXV0'; // a family-tower code from round 2
function laneRun(l: Lane): void { let n = 0; while (!l.done && n++ < 60 * 900) l.step(); }
const sched = (o: Partial<ReturnType<typeof defaultSource>> = {}) => makeSchedule({ ...defaultSource(), ...o }, CLOCK_MASTERY);
const preset = (id: string, c = 4, r = LANE_ROW - 1): MachineConfig => presetMachine(id, c, r)!;

describe('custom lane (GameOptions.waypoints)', () => {
  test('the default lane is unchanged', () => {
    const a = buildPath();
    expect(buildPath(WAYPOINTS).len).toBe(a.len);
    const g = new Game({ seed: 42 });
    expect(Array.from(g.path.blocked)).toEqual(Array.from(a.blocked));
    for (const [c, r] of SCENERY_TILES) expect(g.canBuild(c, r)).toBe(false);
  });
  test('a straight lane along one row steps', () => {
    const g = rich({ waypoints: LANE_WAYPOINTS });
    let n = 0;
    for (let i = 0; i < COLS * ROWS; i++) if (g.path.blocked[i]) { n++; expect(Math.floor(i / COLS)).toBe(LANE_ROW); }
    expect(n).toBe(COLS);
    const t = g.build('shooter', 4, LANE_ROW - 1)!;
    expect(t).not.toBeNull();
    const e = dummy(g, 'brute', 4.5, LANE_ROW + 0.5, 0, 5);
    const hp = e.hp;
    run(g, 2);
    expect(e.hp).toBeLessThan(hp);
  });
});

describe('schedule on the mastery clock', () => {
  test('waves 1-30 are Industrial, 31-60 Modern, 61 on Future (the machine game\'s clock); enemies carry elites', () => {
    expect(sched({ wave: 20 }).worldAge).toBe(3);
    expect(sched({ wave: 31 }).worldAge).toBe(4);
    expect(sched({ wave: 60 }).worldAge).toBe(4);
    expect(sched({ wave: 61 }).worldAge).toBe(5);
    expect(sched({ wave: 130 }).worldAge).toBe(5);
    const s = sched({ wave: 40 });
    expect(s.spawns.length).toBeGreaterThan(10);
    expect(s.spawns.every((x) => typeof x.elite === 'boolean' && x.age >= 3)).toBe(true);
    expect(sched({ wave: 20, ageOverride: 5 }).worldAge).toBe(5);
  });
});

describe('machine configs', () => {
  test('presets are legal builds and fit their own age; going down an age drops nodes from the end', () => {
    for (const p of PRESET_BUILDS) expect(validate({ level: p.level, worldAge: p.worldAge, nodes: p.nodes }).ok).toBe(true);
    const deep = PRESET_BUILDS.find((p) => p.worldAge === 2)!;
    const f = fitMachine(preset(deep.id), 0);
    expect(f.dropped.length).toBeGreaterThan(0);
    expect(validate({ level: f.cfg.level, worldAge: 0, nodes: f.cfg.nodes }).ok).toBe(true);
    const low = fitMachine({ ...preset(deep.id), level: 5 }, 2);
    expect(low.cfg.level).toBe(5);
    expect(validate({ level: 5, worldAge: 2, nodes: low.cfg.nodes }).ok).toBe(true);
  });
  test('without working machines a lane says so instead of crashing', () => {
    const l = new Lane(0, [defaultMachine()], sched({ wave: 10 }), false);
    if (READY) expect(l.machines[0].err).toBe('');
    else { expect(l.machines[0].err).toBe(NO_MACHINES); laneRun(l); expect(l.stats().leaked).toBeGreaterThan(0); }
  });
});

function richSetup(): Setup {
  const deep = PRESET_BUILDS.filter((p) => p.worldAge === 2);
  const first = (deep[0].nodes.find((n) => /^spine:[a-z]+:0$/.test(n)) ?? 'spine:shooter:0').split(':')[1] as 'shooter';
  const a = { ...preset(deep[0].id), modes: { [first]: 'strong' as const } };
  const b = preset(deep[1 % deep.length].id, 6, LANE_ROW + 1);
  const support = preset(PRESET_BUILDS.find((p) => p.worldAge <= 1)!.id, 5, LANE_ROW - 1);
  return {
    source: { mode: 'custom', wave: 130, ageOverride: -1, kinds: ['brute', 'shield', 'champion'], count: 24, spacing: 0.35, even: true, repeat: false, seed: 5, shape: 'u' },
    lanes: [[{ ...a, r: 5 }, { ...support, r: 3 }], [{ ...a, r: 5 }], [{ ...b, r: 7 }, { ...support, r: 3 }], [{ ...a, c: 2, r: 5 }]],
    meta: { dmg: 3 },
    build: { commit: 'abc1234', sim: 'deadbeef' },
  };
}

describe('AODLAB3 setups', () => {
  test('round trip: four lanes, a custom stream, U-turn, preset machines with modes and a support machine, buy order kept', () => {
    const s = richSetup();
    const code = encodeSetup(s);
    expect(code).toMatch(/^AODLAB3\.[A-Za-z0-9_-]+$/);
    const d = decodeSetup('pasted: ' + code + ' (end)');
    if (!d.ok) throw new Error(d.error);
    expect(d.notes).toEqual([]);
    expect(d.setup.source).toEqual(s.source);
    expect(d.setup.meta).toEqual(s.meta);
    expect(d.setup.build).toEqual(s.build!);
    expect(d.setup.lanes.map((l) => l.map((m) => [m.c, m.r, m.level, m.nodes, m.modes, m.preset]))).toEqual(s.lanes.map((l) => l.map((m) => [m.c, m.r, m.level, m.nodes, m.modes, m.preset])));
    expect(decodeSetup('https://x.example/td/lab/lab.html#' + code).ok).toBe(true);
    expect(findCode(setupText({ ...s, results: [] }, 0))).not.toBeNull();
  });
  test('a v1 code is refused with one sentence; damaged and unknown codes never throw', () => {
    const v1 = decodeSetup(OLD_V1);
    expect(v1.ok).toBe(false);
    if (!v1.ok) expect(v1.error).toContain('old tower lab');
    const code = encodeSetup(richSetup());
    for (const b of ['', 'hello', code.slice(0, 30), code.replace('AODLAB3.', 'AODLAB9.'), 'AODLAB2.!!!!', 'AODLAB2.' + btoa('[2,1]'),
      'AODLAB2.' + btoa(JSON.stringify([2, '', '', [0, 20, -1, '0', 1, 1, 0, 0, 1], [], [[[4, 5, 1, 'AOM1.zz', '', '']]]])),
      'AODLAB2.' + btoa(JSON.stringify([2, '', '', [0, 20, 1, '0', 1, 1, 0, 0, 1], [], [[]]]))]) {
      const d = decodeSetup(b);
      expect(d.ok).toBe(false);
      if (!d.ok) expect(d.error.length).toBeGreaterThan(10);
    }
  });
  test('a build that does not fit the run is trimmed with a note', () => {
    const deep = PRESET_BUILDS.find((p) => p.worldAge === 2)!;
    const d = decodeSetup(encodeSetup({ source: { ...defaultSource(), wave: 10 }, lanes: [[preset(deep.id)]], meta: {} }));
    if (!d.ok) throw new Error(d.error);
    expect(d.notes.join(' ')).toContain('dropped');
    expect(validate({ level: d.setup.lanes[0][0].level, worldAge: 0, nodes: d.setup.lanes[0][0].nodes }).ok).toBe(true);
  });
  test('lanes: two by default, up to four, down to one', () => {
    E.applySetup({ source: defaultSource(), lanes: [[defaultMachine()], [defaultMachine()]], meta: {} });
    expect(E.lanes.length).toBe(2);
    E.addLane(); E.addLane(); E.addLane();
    expect(E.lanes.length).toBe(4);
    E.removeLane(0); E.removeLane(0); E.removeLane(0); E.removeLane(0);
    expect(E.lanes.length).toBe(1);
  });
});

describe.skipIf(!READY)('machines in the game (needs the simulation\'s buildMachine)', () => {
  test('a preset machine is built with the game\'s own calls: level, nodes, modules, gold', () => {
    const p = PRESET_BUILDS.find((x) => x.worldAge === 0)!;
    const l = new Lane(0, [preset(p.id)], sched({ wave: 20 }), false);
    const x = l.machines[0];
    expect(x.err).toBe('');
    expect(x.m!.level).toBe(p.level);
    expect([...x.m!.nodes]).toEqual([...p.nodes]);
    expect(x.m!.modules.length).toBeGreaterThan(0);
    laneRun(l);
    expect(l.stats().spent).toBeGreaterThan(0);
    expect(l.stats().dealt).toBeGreaterThan(0);
  });
  test('identical lanes give identical results; a different machine changes only its lane', () => {
    const p = PRESET_BUILDS.find((x) => x.worldAge === 0)!;
    const s = sched({ wave: 24 });
    const ls = [0, 1, 2].map((i) => new Lane(i, [i === 2 ? { ...preset(p.id), level: p.level + 4 } : preset(p.id)], s, false));
    for (const l of ls) laneRun(l);
    const st = ls.map((l) => l.stats());
    expect(st[1].dealt).toBe(st[0].dealt);
    expect(st[1].spent).toBe(st[0].spent);
    expect(st[2].spent).toBeGreaterThan(st[0].spent);
  });
  test('a replay equals the page\'s "Run to end" for the same code, and matches the stored results', async () => {
    const code = encodeSetup({ ...richSetup(), source: { ...defaultSource(), wave: 125, shape: 'u' } });
    const d = decodeSetup(code);
    if (!d.ok) throw new Error(d.error);
    E.applySetup(d.setup);
    await E.runToEnd();
    const page = E.laneStats().map((x) => [x.dealt, x.kills, x.leaked, x.leakedHp, x.clearAt, x.spent]);
    const r = replay(code);
    if (typeof r === 'string') throw new Error(r);
    expect(r.lanes.map((l) => [l.stats.dealt, l.stats.kills, l.stats.leaked, l.stats.leakedHp, l.stats.clearAt, l.stats.spent])).toEqual(page);
    const withRes = setupText({ ...d.setup, results: r.lanes.map((l) => l.result) }, 0);
    const again = replay(withRes);
    if (typeof again === 'string') throw new Error(again);
    again.lanes.forEach((l, i) => expect(l.result.dealt).toBe(r.lanes[i].result.dealt));
    expect(replaySetup(d.setup).lanes[0].machines[0].modules.length).toBeGreaterThan(0);
  });
});

describe('at most two masteries per machine', () => {
  const OLD_V2 = 'AODLAB2.WzIsImUzZmE0NDAyNSIsIjA3MzliMWU4IixbMCwyMCw0LCIwIiw0MCw0MCwwLDAsMV0sW10sW1tbNCw1LDQwLCJBT00xLjQwLmYucjVkNC50NXAxdDMucl90MiIsIjAwMDEwMjAzMDQwNjA3MDgwZzBsMG0wbjBvMHAwcjBzMHQwdTRmNGciLCIiXV0sW1s0LDUsNDEsIkFPTTEuNDEuZi5yNWQ0LnQ1cDF0My5yX3QyIiwiMDAwMTA2MGwwbTRmMHIwMjA3MG4wczBnMDMwbzRnMHQwODA0MHAwdSIsIiIsImRlcG90Il0sWzUsNSwxMiwiQU9NMS4xMi5mLnIyLnNoMmwxdjEucl9zaDEiLCIxNjE3MWMwbDBtNGkxbSIsIiIsInNpZ25hbC1ndW4iXV1dLFtbMCwwLDAsMTIwLDE0NzY1MCwyOTcyLDEyOTUzLDFdLFs1NzQ3NywxOTA3LDE1OCwxOCw5ODIxOSwzMDEzLDE1MDEzLDFdXV0'; // an AODLAB2 setup copied from the page before the two-mastery ruling
  test('an AODLAB2 setup made before still loads', () => {
    const d = decodeSetup(OLD_V2);
    if (!d.ok) throw new Error(d.error);
    expect(d.setup.lanes.length).toBe(2);
    for (const l of d.setup.lanes) for (const m of l) expect(validate({ level: m.level, worldAge: 1, nodes: m.nodes }).ok).toBe(true);
  });
  test('a three-mastery build is trimmed with a note, not refused', () => {
    const three = ['spine:shooter:0', 'spine:rally:0', 'spine:storm:0'] as const;
    const code = encodeSetup({ source: { ...defaultSource(), wave: 130 }, lanes: [[{ c: 4, r: LANE_ROW - 1, level: 60, nodes: [...three], modes: {} }]], meta: {} });
    const d = decodeSetup(code);
    if (!d.ok) throw new Error(d.error);
    const m = d.setup.lanes[0][0];
    expect(m.nodes.filter((n) => n.endsWith(':0')).length).toBe(2);
    expect(d.notes.join(' ')).toMatch(/left out|dropped/);
  });
});

describe('items, edits and the measured result', () => {
  const gunItem = ITEMS.find((it) => it.kind === 'fit' && it.mastery === 'shooter')!.id;
  const anyItem = ITEMS.find((it) => it.kind === 'fit' && !it.mastery)!.id;
  test('items travel in the code (AODLAB3) and are legal-made: unknown, duplicate and slot-less items go', () => {
    const p = PRESET_BUILDS.find((x) => x.worldAge === 2)!;
    const m: MachineConfig = { ...preset(p.id), items: [gunItem, null, anyItem] };
    const d = decodeSetup(encodeSetup({ source: { ...defaultSource(), wave: 80 }, lanes: [[m]], meta: {} }));
    if (!d.ok) throw new Error(d.error);
    expect(d.setup.lanes[0][0].items).toEqual([gunItem, null, anyItem]);
    expect(setupText(d.setup, 0)).toContain(ITEMS.find((it) => it.id === gunItem)!.name);
    expect(fitMachine({ ...m, items: [anyItem, anyItem, 'no-such-item'] }, 2).cfg.items).toEqual([anyItem]);
    expect(fitMachine({ ...m, level: 1, nodes: [], items: [null, anyItem] }, 2).cfg.items).toBeUndefined();
  });
  test('the first visit opens two lanes of legal presets in the last age', () => {
    const s = firstVisitSetup();
    expect(s.lanes.length).toBe(2);
    for (const l of s.lanes) for (const m of l) expect(validate({ level: m.level, worldAge: 2, nodes: m.nodes }).ok).toBe(true);
    expect(sched({ wave: s.source.wave }).worldAge).toBe(5);
  });
});

describe.skipIf(!READY)('editing a lane\'s machine and the measured whole run', () => {
  test('edits go through the game (buy, refund, level, fit, take off) and are read back into the config', () => {
    E.applySetup(firstVisitSetup());
    const before = E.configs.value[0][0];
    const L = E.lanes[0];
    const m = L.machines[0].m!;
    const add = TREE_buyable(L.game, m);
    expect(add).not.toBeNull();
    expect(E.editMachine(0, 0, (g, mm) => g.buyNode(mm, add!))).toBe(true);
    expect(E.configs.value[0][0].nodes).toEqual([...before.nodes, add!]);
    expect(E.lanes[0].machines[0].m!.nodes.includes(add!)).toBe(true);
    expect(E.editMachine(0, 0, (g, mm) => g.refundNode(mm, add!))).toBe(true);
    expect(E.configs.value[0][0].nodes).toEqual(before.nodes);
    const item = ITEMS.find((it) => it.kind === 'fit' && !it.mastery)!.id;
    expect(E.editMachine(0, 0, (g, mm) => { g.giveItem(item); g.fitItem(mm, item); })).toBe(true);
    expect(E.configs.value[0][0].items?.[0]).toBe(item);
    expect(E.lanes[0].machines[0].m!.items[0]).toBe(item);
    expect(E.editMachine(0, 0, (g, mm) => g.buyNode(mm, 'no-such-node' as never))).toBe(false);
    const n = E.duplicateLane(0);
    expect(n).toBe(2);
    expect(E.configs.value[2][0]).toEqual(E.configs.value[0][0]);
  });
  test('the page\'s measured result equals its animated run to the end and the replay of the copied text (items and all)', async () => {
    E.applySetup(firstVisitSetup());
    const item = ITEMS.find((it) => it.kind === 'fit' && !it.mastery)!.id;
    E.editMachine(1, 0, (g, mm) => { g.giveItem(item); g.fitItem(mm, item); });
    E.duplicateLane(0);
    E.setMachine(2, 0, { ...E.configs.value[2][0], level: E.configs.value[2][0].level - 3 });
    const ms = E.measureSync();
    await E.runToEnd();
    const page = E.laneStats();
    expect(ms.stats.map(resultOf)).toEqual(page.map(resultOf));
    const text = setupText({ ...E.currentSetup({ commit: 't', sim: 's' }), results: ms.stats.map(resultOf) }, 0);
    expect(text).toContain('AODLAB3.');
    const r = replay(text);
    if (typeof r === 'string') throw new Error(r);
    expect(r.lanes.map((l) => l.result)).toEqual(ms.stats.map(resultOf));
    expect(r.lanes[1].machines[0].items[0]).toBe(ITEMS.find((it) => it.id === item)!.name);
    const w = E.worthSync(1, 0);
    expect(w.some((x) => x.kind === 'item' && x.id === item)).toBe(true);
    expect(w.some((x) => x.kind === 'synergy')).toBe(true);
  });
});

/** A node the machine can buy now (any). */
function TREE_buyable(g: Game, m: import('../src/types').Machine): import('../src/mastery/contract').NodeId | null {
  for (const n of TREE.list) if (g.nodeQuote(m, n.id).ok) return n.id;
  return null;
}
