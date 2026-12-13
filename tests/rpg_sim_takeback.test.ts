// Taking back the last placing or move (FightCommands.takeBack) and training every tower (FightCommands.trainAll):
// concept/docs/next/TOWER_UI_BUILD.md, "The lead's rulings" and "What the others read: SIM".
import { describe, expect, test } from 'bun:test';
import { TICK, createTestFight, loadFight, type FightEvent, type FightTest, type TrainAllWay } from '../src/rpg/sim';
import { MOVE, PRICE, TAKE_BACK, trainRate, xpBetween } from '../src/rpg/sim/rules';
import { RULES } from '../src/rpg/data/rules';

/** Free buildable tiles, nearest to lane distance d first. */
function tiles(f: FightTest, d = 10): [number, number][] {
  const i = Math.min(f.lane.px.length - 1, Math.round(d / 0.05));
  const x = f.lane.px[i], y = f.lane.py[i];
  const out: [number, number][] = [];
  for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) if (f.buildable(c, r) && !f.towerAt(c, r)) out.push([c, r]);
  return out.sort((a, b) => Math.hypot(a[0] + 0.5 - x, a[1] + 0.5 - y) - Math.hypot(b[0] + 0.5 - x, b[1] + 0.5 - y));
}
function place(f: FightTest, weapon: Parameters<FightTest['place']>[0] = 'gunner', d = 10): number {
  const [c, r] = tiles(f, d)[0];
  const p = f.place(weapon, c, r);
  if (!p.ok) throw new Error(p.reason);
  return p.tower.id;
}
const ticksOf = (s: number) => Math.round(s / TICK);

describe('taking back a placing', () => {
  test('the tower goes, every gold piece comes back, the next price steps back; event sell/takeBack', () => {
    const f = createTestFight({ seed: 1, mechanics: [] });
    f.addGold(1000);
    place(f);
    const g0 = f.gold, price0 = f.placeQuote().cost;
    const id = place(f, 'cannon', 20);
    const paid = g0 - f.gold;
    expect(paid).toBe(price0);
    expect(f.placeQuote().cost).toBe(Math.round(PRICE.base * PRICE.growth ** 2));
    const q = f.takeBackQuote();
    expect(q).toMatchObject({ ok: true, kind: 'place', tower: id, refund: paid, from: null, reason: '' });
    expect(q.to).toEqual({ c: f.tower(id)!.c, r: f.tower(id)!.r });
    expect(q.left).toBeCloseTo(TAKE_BACK.seconds, 9);
    f.drainEvents();
    const r = f.takeBack();
    expect(r).toEqual({ ok: true, kind: 'place', tower: id, refund: paid });
    expect(f.gold).toBe(g0);
    expect(f.tower(id)).toBeNull();
    expect(f.towers.length).toBe(1);
    expect(f.placeQuote().cost).toBe(price0);
    const ev = f.drainEvents().filter((e) => e.type === 'sell');
    expect(ev.length).toBe(1);
    expect(ev[0]).toMatchObject({ tower: id, weapon: 'cannon', name: 'takeBack', amount: paid });
    // one step only: nothing left (the first tower's placing is not taken back after it)
    expect(f.takeBackQuote()).toMatchObject({ ok: false, kind: null, tower: -1 });
    const again = f.takeBack();
    expect(again.ok).toBe(false);
    if (!again.ok) expect(again.code).toBe('undo');
    // a plain sale says nothing in name
    f.drainEvents();
    f.sell(f.towers[0].id);
    expect(f.drainEvents().find((e) => e.type === 'sell')!.name).toBe('');
  });

  test('at most 15 seconds of fight time; the quote counts down', () => {
    const f = createTestFight({ seed: 2, mechanics: [] });
    const id = place(f);
    f.run(ticksOf(TAKE_BACK.seconds) - 60);
    expect(f.takeBackQuote().left).toBeCloseTo(1, 6);
    f.run(60);
    expect(f.takeBackQuote().ok).toBe(true);   // exactly 15 s: still allowed
    f.run(1);
    const q = f.takeBackQuote();
    expect(q).toMatchObject({ ok: false, kind: 'place', tower: id, left: 0 });
    expect(q.reason).toContain('15 seconds');
    const r = f.takeBack();
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('undo');
    expect(f.tower(id)).not.toBeNull();
  });

  test('paused, no fight time passes: still allowed', () => {
    const f = createTestFight({ seed: 2, mechanics: [] });
    place(f);
    f.setPaused(true);
    for (let i = 0; i < 100; i++) f.frame(1);
    expect(f.takeBackQuote().ok).toBe(true);
  });

  test('gold and kills its shots earned stay', () => {
    const f = createTestFight({ seed: 3, mechanics: [] });
    const g0 = f.gold;
    const id = place(f, 'gunner', 10);
    const price = g0 - f.gold;
    const dmg = f.tower(id)!.sheet.stats.damage;
    f.spawn('mite', { d: 10, hp: dmg * 0.5, speed: 0, armor: 0 });
    let kills = 0, killGold = 0;
    for (let i = 0; i < 300 && kills === 0; i++) {
      f.step();
      for (const e of f.drainEvents()) if (e.type === 'kill' && e.tower === id) { kills++; killGold += e.amount; }
    }
    expect(kills).toBe(1);
    expect(f.takeBackQuote().ok).toBe(true);
    const before = f.gold;
    expect(before).toBe(g0 - price + killGold);
    expect(f.takeBack().ok).toBe(true);
    expect(f.gold).toBe(g0 + killGold);
    expect(f.stats.kills).toBe(1);
  });

  test('what ends the right: another placing, a move, a sale, training, training every tower, a point spent on it', () => {
    const cases: [string, (f: FightTest, id: number, other: number) => unknown][] = [
      ['place', (f) => place(f, 'arc', 30)],
      ['move another', (f, _id, other) => { const [c, r] = tiles(f, 30)[0]; expect(f.move!(other, c, r).ok).toBe(true); }],
      ['sell another', (f, _id, other) => expect(f.sell(other).ok).toBe(true)],
      ['train another', (f, _id, other) => expect(f.train(other, 1).ok).toBe(true)],
      ['train it', (f, id) => expect(f.train(id, 1).ok).toBe(true)],
      ['train every tower', (f) => expect(f.trainAll('each').ok).toBe(true)],
      ['a point on it', (f, id) => {
        f.setLevel(id, 2);
        expect(f.buy(id, 'p:gunner/speed').ok).toBe(true);
      }],
      ['sell it', (f, id) => expect(f.sell(id).ok).toBe(true)],
    ];
    for (const [name, act] of cases) {
      const f = createTestFight({ seed: 4, mechanics: [] });
      f.addGold(100000);
      const other = place(f, 'railgun', 25);
      const id = place(f, 'gunner', 10);
      expect(f.takeBackQuote().ok).toBe(true);
      act(f, id, other);
      // the tower's placing can no longer be taken back (a new placing may be: the record is then the new tower)
      const q = f.takeBackQuote();
      expect([name, q.ok && q.tower === id]).toEqual([name, false]);
      // only a new placing or a move of the other tower is itself a record
      if (q.ok) expect([name, q.kind, q.tower]).toEqual(name === 'place' ? [name, 'place', q.tower] : [name, 'move', other]);
      else expect(f.takeBack().ok).toBe(false);
      if (q.ok) expect(['place', 'move another']).toContain(name);
    }
  });

  test('what does not end it: aiming, calling a wave, refused commands, a point on another tower, reading', () => {
    const f = createTestFight({ seed: 5, mechanics: [] });
    f.addGold(100000);
    const other = place(f, 'railgun', 25);
    f.setLevel(other, 5);
    const id = place(f, 'cannon', 10);
    expect(f.setTargeting(id, 'thickest').ok).toBe(true);
    expect(f.callWave().ok).toBe(true);
    expect(f.buy(other, 'p:railgun/speed').ok).toBe(true);
    expect(f.place('gunner', -1, -1).ok).toBe(false);
    expect(f.train(9999, 1).ok).toBe(false);
    f.trainAllQuote('gold'); f.placeQuote(); f.sellValue(id);
    f.run(30);
    expect(f.takeBackQuote()).toMatchObject({ ok: true, kind: 'place', tower: id });
    expect(f.takeBack().ok).toBe(true);
  });
});

describe('taking back a move', () => {
  test('the tower returns to its old pad, the fee comes back, its stand-still time is restored; event move/takeBack', () => {
    const f = createTestFight({ seed: 6, mechanics: [] });
    f.addGold(1000);
    const id = place(f, 'gunner', 10);
    f.run(ticksOf(TAKE_BACK.seconds) + 10);   // the placing can no longer be taken back
    const t = f.tower(id)!;
    const old = { c: t.c, r: t.r };
    const [c, r] = tiles(f, 30)[0];
    const g0 = f.gold;
    const m = f.move!(id, c, r);
    if (!m.ok) throw new Error(m.reason);
    expect(m.cost).toBe(Math.ceil(PRICE.base * MOVE.fee));
    expect(t.pausedUntil).toBeGreaterThan(f.time);
    const q = f.takeBackQuote();
    expect(q).toMatchObject({ ok: true, kind: 'move', tower: id, refund: m.cost, from: old, to: { c, r } });
    f.drainEvents();
    expect(f.takeBack()).toEqual({ ok: true, kind: 'move', tower: id, refund: m.cost });
    expect(f.gold).toBe(g0);
    expect({ c: t.c, r: t.r, x: t.x, y: t.y }).toEqual({ ...old, x: old.c + 0.5, y: old.r + 0.5 });
    expect(t.pausedUntil).toBe(0);
    expect(f.towerAt(c, r)).toBeNull();
    const ev = f.drainEvents().filter((e) => e.type === 'move');
    expect(ev.length).toBe(1);
    expect(ev[0]).toMatchObject({ tower: id, name: 'takeBack', x: c + 0.5, y: r + 0.5, x1: old.c + 0.5, y1: old.r + 0.5, amount: m.cost });
    expect(f.takeBackQuote().ok).toBe(false);
  });

  test('a move ends the placing\'s right; taking the move back does not bring it back', () => {
    const f = createTestFight({ seed: 7, mechanics: [] });
    f.addGold(1000);
    const id = place(f);
    const [c, r] = tiles(f, 30)[0];
    expect(f.move!(id, c, r).ok).toBe(true);
    expect(f.takeBackQuote().kind).toBe('move');
    expect(f.takeBack().ok).toBe(true);
    expect(f.takeBackQuote()).toMatchObject({ ok: false, kind: null });
    expect(f.tower(id)).not.toBeNull();
  });

  test('a move after 15 s of fight time is refused, and a plain move says nothing in name', () => {
    const f = createTestFight({ seed: 8, mechanics: [] });
    f.addGold(1000);
    const id = place(f);
    const [c, r] = tiles(f, 30)[0];
    f.drainEvents();
    f.move!(id, c, r);
    expect(f.drainEvents().find((e) => e.type === 'move')!.name).toBe('');
    f.run(ticksOf(TAKE_BACK.seconds) + 1);
    expect(f.takeBack().ok).toBe(false);
    expect(f.tower(id)!.c).toBe(c);
  });
});

describe('a restored fight', () => {
  test('has nothing to take back', () => {
    const f = createTestFight({ seed: 9, mechanics: [] });
    place(f);
    expect(f.takeBackQuote().ok).toBe(true);
    const g = loadFight(f.save!());
    expect(g.takeBackQuote()).toMatchObject({ ok: false, kind: null, tower: -1 });
    const r = g.takeBack();
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('undo');
    expect(g.towers.length).toBe(1);
  });
});

/** The reference loop of the brief, on the fight itself: train(id, 1) step by step (to compare with trainAll). */
function referenceTrain(f: FightTest, way: TrainAllWay): number[] {
  const order: number[] = [];
  const lower = (a: { id: number; level: number }, b: { id: number; level: number }) => a.level - b.level || a.id - b.id;
  if (way === 'each') {
    for (const t of [...f.towers].filter((t) => t.level < RULES.levelCap).sort(lower)) {
      if (!f.trainQuote(t.id, 1).afford) break;
      expect(f.train(t.id, 1).ok).toBe(true);
      order.push(t.id);
    }
  } else {
    for (;;) {
      const t = [...f.towers].filter((t) => t.level < RULES.levelCap).sort(lower)[0];
      if (!t || !f.trainQuote(t.id, 1).afford) break;
      expect(f.train(t.id, 1).ok).toBe(true);
      order.push(t.id);
    }
  }
  return order;
}

/** A board of towers with experience part way (from a real wave). */
function board(seed: number, gold: number): FightTest {
  const f = createTestFight({ seed, startGold: 5000 });
  const ws: Parameters<FightTest['place']>[0][] = ['gunner', 'cannon', 'railgun', 'arc', 'beam', 'missile'];
  ws.forEach((w, i) => place(f, w, 6 + i * 4));
  f.callWave();
  f.run(60 * 40);
  const id0 = f.towers[0].id;
  f.setLevel(id0, 6);
  f.setLevel(f.towers[2].id, 39);
  f.addGold(gold - f.gold);
  return f;
}

describe('training every tower', () => {
  test("'each': lowest level first, ties the older tower, one level each, the cap left out", () => {
    const f = createTestFight({ seed: 10, mechanics: [] });
    f.addGold(1e6);
    const a = place(f, 'gunner', 6), b = place(f, 'cannon', 12), c = place(f, 'arc', 18), d = place(f, 'beam', 24);
    f.setLevel(a, 5); f.setLevel(b, 3); f.setLevel(c, 3); f.setLevel(d, RULES.levelCap);
    const q = f.trainAllQuote('each');
    expect(q.steps.map((s) => s.tower)).toEqual([b, c, a]);
    expect(q).toMatchObject({ way: 'each', towers: 3, levels: 3, afford: true, next: 0, reason: '' });
    const g = f.gold;
    f.drainEvents();
    const r = f.trainAll('each');
    if (!r.ok) throw new Error(r.reason);
    expect([r.towers, r.levels, r.cost]).toEqual([q.towers, q.levels, q.cost]);
    expect(r.steps).toEqual(q.steps);
    expect(f.gold).toBe(g - q.cost);
    expect([a, b, c, d].map((id) => f.tower(id)!.level)).toEqual([6, 4, 4, RULES.levelCap]);
    const evs = f.drainEvents();
    expect(evs.filter((e) => e.type === 'train').map((e) => e.tower)).toEqual([b, c, a]);
    expect(evs.filter((e) => e.type === 'levelUp').length).toBe(3);
  });

  test("'each' stops at the first tower the gold cannot pay (no skipping)", () => {
    const f = createTestFight({ seed: 11, mechanics: [] });
    f.addGold(1e6);
    const a = place(f, 'gunner', 6), b = place(f, 'cannon', 12), c = place(f, 'arc', 18);
    f.setLevel(a, 3); f.setLevel(b, 10); f.setLevel(c, 4);
    const ca = f.trainQuote(a, 1).cost, cc = f.trainQuote(c, 1).cost, cb = f.trainQuote(b, 1).cost;
    expect(cb).toBeGreaterThan(cc);
    f.addGold(ca + cc + cb - 1 - f.gold);
    const q = f.trainAllQuote('each');
    expect(q.steps.map((s) => s.tower)).toEqual([a, c]);
    expect(q.cost).toBe(ca + cc);
    expect(q.next).toBe(cb);
    // with just under a's price nothing at all, though c alone could be paid? no: a comes first and stops it
    f.addGold(ca - 1 - f.gold);
    const q2 = f.trainAllQuote('each');
    expect(q2).toMatchObject({ levels: 0, towers: 0, cost: 0, afford: false, next: ca });
    expect(q2.reason).toContain(`Needs ${ca} gold`);
    const h = f.stateHash!();
    const r = f.trainAll('each');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('gold');
    expect(f.stateHash!()).toBe(h);   // a refused command changes nothing
  });

  test("'gold': again and again the lowest tower, until the next level cannot be paid; the cap stops it", () => {
    const f = createTestFight({ seed: 12, mechanics: [] });
    f.addGold(1e6);
    const a = place(f, 'gunner', 6), b = place(f, 'cannon', 12), c = place(f, 'arc', 18);
    f.setLevel(a, 7); f.setLevel(b, 3); f.setLevel(c, 3);
    f.addGold(5000 - f.gold);
    const q = f.trainAllQuote('gold');
    const r = f.trainAll('gold');
    if (!r.ok) throw new Error(r.reason);
    expect([r.towers, r.levels, r.cost]).toEqual([q.towers, q.levels, q.cost]);
    expect(r.steps).toEqual(q.steps);
    expect(f.gold).toBe(5000 - q.cost);
    // water-filled: no tower more than one level above the lowest, unless it started higher and was never trained
    const lv = [a, b, c].map((id) => f.tower(id)!.level);
    const low = Math.min(...lv);
    expect(Math.max(lv[1], lv[2]) - low).toBeLessThanOrEqual(1);
    const lowest = [b, c, a].find((id) => f.tower(id)!.level === low)!;
    expect(f.trainQuote(lowest, 1).cost).toBeGreaterThan(f.gold);
    expect(q.next).toBe(f.trainQuote(lowest, 1).cost);
    // with endless gold: every tower to the cap, then nothing more
    f.addGold(1e9);
    const all = f.trainAll('gold');
    expect(all.ok).toBe(true);
    expect([a, b, c].map((id) => f.tower(id)!.level)).toEqual([40, 40, 40]);
    const q3 = f.trainAllQuote('gold');
    expect(q3).toMatchObject({ afford: false, next: 0 });
    const r3 = f.trainAll('each');
    expect(r3.ok).toBe(false);
    if (!r3.ok) expect(r3.code).toBe('level');
  });

  test('no towers: refused with code tower', () => {
    const f = createTestFight({ seed: 13, mechanics: [] });
    const r = f.trainAll('gold');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('tower');
    expect(f.trainAllQuote('each')).toMatchObject({ towers: 0, levels: 0, cost: 0, afford: false });
  });

  test('the quotes are what then happens, and the same as train(id, 1) step by step, on boards with experience part way', () => {
    for (const way of ['each', 'gold'] as const) {
      for (const [seed, gold] of [[21, 300], [22, 2500], [23, 9000], [24, 40000]] as const) {
        const f = board(seed, gold), g = board(seed, gold);
        expect(f.stateHash!()).toBe(g.stateHash!());
        expect(f.towers.some((t) => t.xp > 0)).toBe(true);
        const q = f.trainAllQuote(way);
        const before = f.gold;
        const levels0 = new Map(f.towers.map((t) => [t.id, t.level]));
        const r = f.trainAll(way);
        if (q.levels === 0) { expect(r.ok).toBe(false); continue; }
        if (!r.ok) throw new Error(r.reason);
        expect(before - f.gold).toBe(q.cost);
        expect([r.towers, r.levels, r.cost, r.steps]).toEqual([q.towers, q.levels, q.cost, q.steps]);
        for (const s of q.steps) expect(f.tower(s.tower)!.level - levels0.get(s.tower)!).toBe(s.levels);
        // the reference loop of the brief gives the same state
        const order = referenceTrain(g, way);
        expect(order.length).toBe(q.levels);
        expect(g.gold).toBe(f.gold);
        expect(g.stateHash!()).toBe(f.stateHash!());
      }
    }
  });

  test('each step costs what trainQuote says for one level at this wave', () => {
    const f = createTestFight({ seed: 14, mechanics: [] });
    f.addGold(1e6);
    const a = place(f);
    f.setLevel(a, 9);
    const want = Math.ceil(xpBetween(9, 0, 10) * trainRate(f.wave));
    expect(f.trainAllQuote('each').cost).toBe(want);
    expect(f.trainQuote(a, 1).cost).toBe(want);
  });
});

describe('determinism and the state hash', () => {
  function play(seed: number): { hash: string; events: number } {
    const f = createTestFight({ seed, startGold: 3000 });
    let events = 0;
    const count = (evs: readonly FightEvent[]) => { events += evs.length; };
    const a = place(f, 'gunner', 8);
    f.callWave();
    f.run(120); count(f.drainEvents());
    const b = place(f, 'cannon', 16);
    f.run(200); count(f.drainEvents());
    expect(f.takeBack().ok).toBe(true);
    const [c, r] = tiles(f, 24)[0];
    expect(f.move!(a, c, r).ok).toBe(true);
    f.run(100);
    expect(f.takeBack().ok).toBe(true);
    f.run(300); count(f.drainEvents());
    f.trainAll('each');
    f.run(200);
    f.trainAll('gold');
    f.run(600); count(f.drainEvents());
    expect(f.tower(b)).toBeNull();
    return { hash: f.stateHash!(), events };
  }
  test('the same commands give the same state hash', () => {
    expect(play(31)).toEqual(play(31));
    expect(play(32)).toEqual(play(32));
  });
  test('the take-back record is not in the state hash; reading the quotes changes nothing', () => {
    const f = createTestFight({ seed: 33, startGold: 3000 });
    place(f);
    f.callWave(); f.run(90);
    place(f, 'arc', 20);
    const h = f.stateHash!();
    f.takeBackQuote(); f.trainAllQuote('each'); f.trainAllQuote('gold');
    expect(f.stateHash!()).toBe(h);
    (f as unknown as { undo: unknown }).undo = null;   // forget the record by hand
    expect(f.stateHash!()).toBe(h);
    expect(f.takeBackQuote().ok).toBe(false);
  });
});
