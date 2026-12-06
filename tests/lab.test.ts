// Tower Lab (src/lab): the optional custom lane of the game, the shared spawn schedule, identical lanes.
import { describe, expect, test } from 'bun:test';
import { Game } from '../src/game';
import { buildPath } from '../src/path';
import { WAYPOINTS, COLS, ROWS, SCENERY_TILES } from '../src/config';
import { LANE_ROW, LANE_WAYPOINTS, Lane, defaultSource, defaultTower, makeSchedule, newTower, normalize, buildTower, picksEarned } from '../src/lab/sim';
import { rich, run, dummy } from './helpers';

function laneRun(l: Lane): void { let n = 0; while (!l.done && n++ < 60 * 900) l.step(); }

describe('custom lane (GameOptions.waypoints)', () => {
  test('the default lane is unchanged', () => {
    const a = buildPath();
    const b = buildPath(WAYPOINTS);
    expect(a.len).toBe(b.len);
    expect(Array.from(a.blocked)).toEqual(Array.from(b.blocked));
    const g = new Game({ seed: 42 });
    expect(g.path.len).toBeCloseTo(a.len, 6);
    expect(Array.from(g.path.blocked)).toEqual(Array.from(a.blocked));
    // scenery plots stay unbuildable on the default lane
    for (const [c, r] of SCENERY_TILES) expect(g.canBuild(c, r)).toBe(false);
  });

  test('a straight lane along one row: blocks that row only, scenery plots free, enemies walk it', () => {
    const g = rich({ waypoints: LANE_WAYPOINTS });
    let n = 0;
    for (let i = 0; i < COLS * ROWS; i++) if (g.path.blocked[i]) { n++; expect(Math.floor(i / COLS)).toBe(LANE_ROW); }
    expect(n).toBe(COLS);
    expect(g.path.len).toBeCloseTo(11, 1);
    expect(g.canBuild(5, 0)).toBe(true); // a Greenwood scenery tile
    const t = g.build('shooter', 4, LANE_ROW - 1)!;
    expect(t).not.toBeNull();
    const e = dummy(g, 'brute', 4.5, LANE_ROW + 0.5, 0, 5);
    const hp = e.hp;
    run(g, 2);
    expect(e.hp).toBeLessThan(hp);
    const m = g.spawnAt('mite', 0, 0, 1);
    run(g, 1);
    expect(m.x).toBeGreaterThan(0);
    expect(Math.abs(m.y - (LANE_ROW + 0.5))).toBeLessThan(0.5);
  });
});

describe('lab lanes', () => {
  test('four lanes fed the same schedule with identical towers give identical results', () => {
    const sched = makeSchedule({ ...defaultSource(), wave: 24 });
    expect(sched.spawns.length).toBeGreaterThan(20);
    const cfg = [defaultTower(), newTower('bombard', 6, LANE_ROW + 1, 1)];
    const lanes = [0, 1, 2, 3].map((i) => new Lane(i, cfg, sched, false));
    for (const l of lanes) { expect(l.towers.every((t) => t.t && !t.err)).toBe(true); laneRun(l); }
    const s = lanes.map((l) => l.stats());
    expect(s[0].dealt).toBeGreaterThan(0);
    for (let i = 1; i < 4; i++) {
      expect(s[i].dealt).toBe(s[0].dealt);
      expect(s[i].kills).toBe(s[0].kills);
      expect(s[i].leaked).toBe(s[0].leaked);
      expect(s[i].leakedHp).toBe(s[0].leakedHp);
      expect(s[i].clearAt).toBe(s[0].clearAt);
      expect(s[i].spent).toBe(s[0].spent);
    }
  });

  test('a different tower changes only its own lane; lanes do not interact', () => {
    const sched = makeSchedule({ ...defaultSource(), wave: 24 });
    const base = defaultTower();
    const lanes = [0, 1, 2, 3].map((i) => new Lane(i, [i === 2 ? normalize({ ...base, age: 3 }) : base], sched, false));
    for (const l of lanes) laneRun(l);
    const s = lanes.map((l) => l.stats());
    expect(s[0].dealt).toBe(s[1].dealt);
    expect(s[0].dealt).toBe(s[3].dealt);
    expect(s[2].dealt).not.toBe(s[0].dealt);
    expect(s[2].spent).toBeGreaterThan(s[0].spent);
  });

  test('a custom stream and a late family at Future with a full path build and run', () => {
    const sched = makeSchedule({ ...defaultSource(), mode: 'custom', kinds: ['brute', 'champion'], count: 12, spacing: 0.5, wave: 160 });
    expect(sched.spawns.filter((s) => s.type === 'boss').length).toBe(6);
    const cfg = normalize({ family: 'storm', c: 4, r: LANE_ROW - 1, age: 5, buy: [20, 5, 5], paths: [3, 0, 0], mode: 'first' });
    expect(cfg.paths).toEqual([3, 0, 0]);
    expect(picksEarned('storm', 5)).toBe(3);
    const l = new Lane(0, [cfg], sched, false);
    expect(l.towers[0].err).toBe('');
    const t = l.towers[0].t!;
    expect(t.age).toBe(5);
    expect(t.paths).toEqual([3, 0, 0]);
    laneRun(l);
    expect(l.stats().dealt).toBeGreaterThan(0);
  });

  test('buildTower reproduces a tower the game can make (same cost as building it by hand)', () => {
    const g = rich({ waypoints: LANE_WAYPOINTS });
    const t = buildTower(g, normalize({ family: 'marksman', c: 3, r: LANE_ROW + 1, age: 4, buy: [12, 2, 1], paths: [1, 2, 1], mode: 'strong' }));
    if (typeof t === 'string') throw new Error(t);
    expect(t.age).toBe(4);
    expect(t.paths[0] + t.paths[1] + t.paths[2]).toBe(4);
    expect(t.mode).toBe('strong');
    expect(t.spent).toBeGreaterThan(0);
  });
});

// ---------- round 2: shared setups (src/lab/setup.ts) and the replay (src/lab/replay.ts) ----------
import { decodeSetup, encodeSetup, setupText, findCode, type Setup } from '../src/lab/setup';
import { replay, replaySetup } from '../src/lab/replay';
import * as E from '../src/lab/engine';

function richSetup(): Setup {
  const shooter = normalize({ family: 'shooter', c: 4, r: LANE_ROW - 1, age: 3, buy: [10, 3, 2], paths: [2, 1, 0], order: [1, 0, 0], mode: 'strong' });
  const rally = normalize({ family: 'rally', c: 5, r: LANE_ROW - 1, age: 2, buy: [6, 2, 2], paths: [0, 2, 0], mode: 'first', champion: [4, LANE_ROW - 1] });
  const bombard = normalize({ family: 'bombard', c: 6, r: LANE_ROW + 1, age: 2, buy: [8, 1, 1], paths: [1, 0, 1], order: [2, 0], mode: 'thickest' });
  return {
    source: { mode: 'custom', wave: 37, ageOverride: 3, kinds: ['brute', 'shield', 'champion'], count: 24, spacing: 0.35, even: true, repeat: false, seed: 5 },
    lanes: [[shooter, rally], [shooter], [bombard, rally], [{ ...shooter, c: 2 }]],
    meta: { dmg: 3, crit: 1 },
    build: { commit: 'abc1234', sim: 'deadbeef' },
  };
}

describe('lab setups', () => {
  test('round trip: four lanes, a custom stream, picks on several paths in order, a Rally with a hand-picked champion', () => {
    const s = richSetup();
    const code = encodeSetup(s);
    expect(code.startsWith('AODLAB1.')).toBe(true);
    expect(code).toMatch(/^AODLAB1\.[A-Za-z0-9_-]+$/);
    const d = decodeSetup('some words before ' + code + ' and after');
    if (!d.ok) throw new Error(d.error);
    expect(d.notes).toEqual([]);
    expect(d.setup.source).toEqual(s.source);
    expect(d.setup.meta).toEqual(s.meta);
    expect(d.setup.build).toEqual(s.build!);
    expect(d.setup.lanes).toEqual(s.lanes);
    expect(d.setup.lanes[0][0].order).toEqual([1, 0, 0]);
    expect(d.setup.lanes[0][1].champion).toEqual([4, LANE_ROW - 1]);
    // a link and the whole copied text load the same
    expect(decodeSetup('https://x.example/td/lab/lab.html#' + code).ok).toBe(true);
    const text = setupText({ ...s, results: [] }, 0);
    expect(findCode(text)).not.toBeNull();
  });

  test('damaged and unknown-version codes are refused with a plain reason, never a throw', () => {
    const code = encodeSetup(richSetup());
    const bad = ['', 'hello', code.slice(0, 30), code.replace('AODLAB1.', 'AODLAB9.'), 'AODLAB1.!!!!', 'AODLAB1.' + btoa('[1,2,3]'), 'AODLAB1.' + btoa('{"a":1}'),
      'AODLAB1.' + btoa(JSON.stringify([1, '', '', [0, 999, -1, '0', 1, 1, 0, 0, 1], [], [[]]])),
      'AODLAB1.' + btoa(JSON.stringify([1, '', '', [0, 20, -1, '0', 1, 1, 0, 0, 1], [], [[[42, 4, 5, 0, 0, 0, 0, '', 0]]]]))];
    for (const b of bad) {
      const d = decodeSetup(b);
      expect(d.ok).toBe(false);
      if (!d.ok) expect(d.error.length).toBeGreaterThan(10);
    }
    const v9 = decodeSetup(code.replace('AODLAB1.', 'AODLAB9.'));
    expect(!v9.ok && v9.error).toContain('version 9');
  });

  test('results ride along in "Copy setup" and a replay of the same code matches them', () => {
    const s = richSetup();
    s.lanes = s.lanes.slice(0, 2);
    s.source = { ...s.source, count: 10 };
    const first = replaySetup(s);
    const withRes = { ...s, results: first.lanes.map((l) => l.result) };
    const text = setupText(withRes, 0);
    const again = replay(text);
    if (typeof again === 'string') throw new Error(again);
    expect(again.setup.results!.length).toBe(2);
    again.lanes.forEach((l, i) => {
      expect(l.result.dealt).toBe(withRes.results[i].dealt);
      expect(l.result.kills).toBe(withRes.results[i].kills);
    });
  });

  test('a replay equals the page\'s "Run to end" for the same code', async () => {
    const code = encodeSetup({ ...richSetup(), source: { ...defaultSource(), wave: 22 } });
    const d = decodeSetup(code);
    if (!d.ok) throw new Error(d.error);
    E.applySetup(d.setup);
    await E.runToEnd();
    const page = E.laneStats().map((s) => [s.dealt, s.kills, s.leaked, s.leakedHp, s.clearAt, s.spent]);
    const r = replay(code);
    if (typeof r === 'string') throw new Error(r);
    expect(r.lanes.map((l) => [l.stats.dealt, l.stats.kills, l.stats.leaked, l.stats.leakedHp, l.stats.clearAt, l.stats.spent])).toEqual(page);
    expect(r.lanes.length).toBe(4);
  });

  test('lanes can be added up to four and removed down to one', () => {
    E.applySetup({ ...richSetup(), lanes: [[defaultTower()]] });
    E.removeLane(0);
    expect(E.lanes.length).toBe(1);
    E.addLane(); E.addLane(); E.addLane(); E.addLane();
    expect(E.lanes.length).toBe(4);
    expect(E.configs.value.length).toBe(4);
    E.removeLane(1);
    expect(E.lanes.length).toBe(3);
  });

  test('the schedule carries elites', () => {
    const s = makeSchedule({ ...defaultSource(), wave: 40 });
    expect(s.spawns.every((x) => typeof x.elite === 'boolean')).toBe(true);
  });
});

describe('lab lanes run the game clock', () => {
  test('a Treasury pays and a Rally with Drums beats during a lab run; the game sends no wave of its own', () => {
    const sched = makeSchedule({ ...defaultSource(), mode: 'custom', kinds: ['brute'], count: 30, spacing: 1, wave: 30 });
    const shooter = normalize({ family: 'shooter', c: 4, r: LANE_ROW - 1, age: 2, buy: [6, 2, 2], paths: [0, 0, 0], mode: 'first' });
    const rally = normalize({ family: 'rally', c: 5, r: LANE_ROW - 1, age: 2, buy: [6, 2, 2], paths: [2, 0, 0], mode: 'first' });
    const treasury = normalize({ family: 'treasury', c: 4, r: LANE_ROW + 1, age: 1, buy: [5, 0, 0], paths: [0, 0, 0], mode: 'first' });
    const l = new Lane(0, [shooter, rally, treasury], sched, false);
    expect(l.towers.every((t) => t.t && !t.err)).toBe(true);
    laneRun(l);
    const g = l.game;
    expect(g.wave).toBe(sched.def.w); // no wave of its own was sent
    expect(l.stats().spawned).toBe(sched.spawns.length);
    expect(l.stats().income).toBeGreaterThan(0);
    const R = l.towers[1].t as unknown as { ab: Float64Array };
    expect(R.ab[1]).toBeGreaterThan(0); // AB_BEATS in src/abilities/rally.ts: beats so far
  });
});

test('the reserved lane-shape field: absent or 0 loads, an unknown shape is refused plainly', () => {
  const code = encodeSetup(richSetup());
  const arr = JSON.parse(atob(code.slice(8).replace(/-/g, '+').replace(/_/g, '/')));
  const withShape = (v: number) => 'AODLAB1.' + btoa(JSON.stringify([...arr.slice(0, 3), [...arr[3], v], ...arr.slice(4)])).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  expect(decodeSetup(withShape(0)).ok).toBe(true);
  const d = decodeSetup(withShape(3));
  expect(d.ok).toBe(false);
  if (!d.ok) expect(d.error).toContain('lane shape 3');
});

describe('lane shapes', () => {
  test('the U-turn lane: two runs on rows 4 and 6, towers on rows 3, 5 and 7, the same for every lane', () => {
    const sched = makeSchedule({ ...defaultSource(), wave: 22, shape: 'u' });
    expect(sched.shape).toBe('u');
    const m = normalize({ family: 'marksman', c: 4, r: 5, age: 2, buy: [6, 2, 2], paths: [0, 0, 0], mode: 'first' });
    const lanes = [0, 1].map((i) => new Lane(i, [m], sched, false));
    const g = lanes[0].game;
    expect(g.path.blocked[4 * 10 + 3]).toBe(1);
    expect(g.path.blocked[6 * 10 + 3]).toBe(1);
    expect(g.path.blocked[5 * 10 + 8]).toBe(1); // the turn
    expect(g.canBuild(4, 3) && g.canBuild(4, 7) && g.canBuild(2, 5)).toBe(true);
    expect(g.path.len).toBeGreaterThan(18);
    for (const l of lanes) { expect(l.towers[0].err).toBe(''); laneRun(l); }
    expect(lanes[0].stats().dealt).toBeGreaterThan(0);
    expect(lanes[1].stats().dealt).toBe(lanes[0].stats().dealt);
  });

  test('the shape rides in the code; a code without it is straight; replay equals the page', async () => {
    const base = { ...richSetup(), lanes: [[normalize({ family: 'marksman', c: 4, r: 5, age: 2, buy: [6, 2, 2], paths: [1, 0, 0], mode: 'first' })]] };
    const straight = encodeSetup(base);
    const u = encodeSetup({ ...base, source: { ...base.source, shape: 'u' } });
    expect(u).not.toBe(straight);
    const ds = decodeSetup(straight), du = decodeSetup(u);
    if (!ds.ok || !du.ok) throw new Error('decode');
    expect(ds.setup.source.shape ?? 'straight').toBe('straight');
    expect(du.setup.source.shape).toBe('u');
    // a tower on row 3 only exists in the U-turn lane
    const row3 = encodeSetup({ ...base, lanes: [[{ ...base.lanes[0][0], r: 3 }]] });
    expect(decodeSetup(row3).ok).toBe(false);
    E.applySetup(du.setup);
    await E.runToEnd();
    const page = E.laneStats().map((s) => [s.dealt, s.kills, s.leaked, s.clearAt]);
    const r = replay(u);
    if (typeof r === 'string') throw new Error(r);
    expect(r.lanes.map((l) => [l.stats.dealt, l.stats.kills, l.stats.leaked, l.stats.clearAt])).toEqual(page);
  });
});

describe('overtime levels', () => {
  const OLD_CODE = 'AODLAB1.WzEsIjkxMGI2Njg1NiIsIjUwY2NkOTc4IixbMCwyMCwtMSwiMCIsNDAsNDAsMCwwLDFdLFtdLFtbWzAsNCw1LDIsNiwyLDIsIjAwIiwwLC0xLC0xXSxbNyw2LDcsMSw1LDAsMCwiIiwwLC0xLC0xXV0sW1sxLDQsNSwzLDE1LDAsMCwiMTAwIiwwLC0xLC0xXV0sW1swLDQsNSwyLDYsMiwyLCIwMCIsMCwtMSwtMV0sWzYsNSw1LDIsNSwwLDAsIjEiLDAsNCw1XV1dLFtbMzc2NDUsMTMxOCw5MCw1OCw1MTA0OSwyODU3LDExMTQyLDFdLFs5OTk0OSw2OTA5LDE5MiwwLDAsMTQ0NywyNjI3NDUsMV0sWzk5OTQ5LDU3MDYsMTkyLDAsMCwxNzUyLDI2MzQzLDFdXV0'; // copied from the page before overtime existed (round 2)

  test('a code from before overtime loads unchanged and re-encodes to the same setup part', () => {
    const d = decodeSetup(OLD_CODE);
    if (!d.ok) throw new Error(d.error);
    expect(d.setup.lanes.length).toBe(3);
    expect(d.setup.lanes.every((l) => l.every((t) => !t.ot))).toBe(true);
    // without results the old and the new encoder agree byte for byte
    const again = encodeSetup({ ...d.setup, results: undefined });
    expect(OLD_CODE.startsWith(again.slice(0, 40))).toBe(true);
    const back = decodeSetup(again);
    expect(back.ok && JSON.stringify(back.setup.lanes)).toBe(JSON.stringify(d.setup.lanes));
  });

  test('overtime is built with the game\'s upgrade(t, k, 1), costs the surcharge, round-trips and replays like the page', async () => {
    const base = normalize({ family: 'shooter', c: 4, r: LANE_ROW - 1, age: 2, buy: [9, 3, 3], paths: [1, 0, 0], mode: 'first' }); // all five of this age bought
    const ot = normalize({ ...base, ot: [[0, 0], [], [1]] }); // two Damage in the Stone overtime, one Speed in this (Medieval) age
    expect(ot.ot).toEqual([[0, 0], [], [1]]);
    const sched = makeSchedule({ ...defaultSource(), wave: 18 });
    const a = new Lane(0, [base], sched, false), b = new Lane(1, [ot], sched, false);
    expect(b.towers[0].err).toBe('');
    const ta = a.towers[0].t!, tb = b.towers[0].t!;
    expect(tb.lv[0]).toBe(ta.lv[0] + 2);
    expect(tb.lv[1]).toBe(ta.lv[1] + 1);
    expect(tb.ageUps).toBe(6); // the game counts past five
    expect(b.towers[0].otPaid).toBeGreaterThan(0);
    expect(tb.spent).toBeGreaterThan(ta.spent + b.towers[0].otPaid);
    // overtime only in completed ages, never past the cap, never in Future
    expect(normalize({ ...base, buy: [6, 2, 2], ot: [[], [], [0]] }).ot).toBeUndefined(); // this age's five not yet bought
    expect(normalize({ ...base, age: 5, ot: [[], [], [], [], [], [0]] as never }).ot).toBeUndefined();
    // round trip and replay
    const setup = { ...richSetup(), lanes: [[base], [ot]], source: { ...defaultSource(), wave: 18 } };
    const code = encodeSetup(setup);
    const d = decodeSetup(code);
    if (!d.ok) throw new Error(d.error);
    expect(d.notes).toEqual([]);
    expect(d.setup.lanes[1][0].ot).toEqual([[0, 0], [], [1]]);
    expect(setupText({ ...setup, results: [] }, 0)).toContain('overtime Stone DD, Medieval S');
    E.applySetup(d.setup);
    await E.runToEnd();
    const page = E.laneStats().map((s) => [s.dealt, s.kills, s.spent]);
    const r = replay(code);
    if (typeof r === 'string') throw new Error(r);
    expect(r.lanes.map((l) => [l.stats.dealt, l.stats.kills, l.stats.spent])).toEqual(page);
    expect(decodeSetup(code.slice(0, 8) + btoa('[1]')).ok).toBe(false);
  });
});
