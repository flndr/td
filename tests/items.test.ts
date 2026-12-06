// Items (vision pillar 9): the pick of one out of three gives an item, the item goes into the stash, and fitted
// to a machine it works for THAT machine only. Also here: the epic picks at machine levels, the save of this
// moment (snapshot(true)) with its no-farming rule, and the old tower game's perks, which stay as they were.
import { describe, expect, test } from 'bun:test';
import { Game } from '../src/game';
import { CLOCK_MASTERY } from '../src/data/ages';
import { EPIC_ITEM_LEVELS, ITEM_EFFECTS, PERKS, UNDO_WINDOW, baseMods, itemEffect, itemGate } from '../src/config';
import { MASTERY_RULES } from '../src/mastery/data/rules';
import { ITEMS, ITEM_RULES } from '../src/mastery/data/items';
import { canBuy, itemSlots, levelGold, maxLanes, routeTo } from '../src/mastery/model';
import { spineId as S, tierNodeId as T, type ItemDef, type NodeId } from '../src/mastery/contract';
import type { SimEnemy, SimTower } from '../src/abilities/api';
import type { GameEvent, Machine, MachineSave, RunSave, TowerId, TowerSave } from '../src/types';
import { spots } from '../scripts/bots';
import { dummy, givePerk, recorder, run } from './helpers';

type Poke = {
  gold: number; lives: number; wave: number; worldAge: number; time: number; xpTotal: number; goldDebt: number; xpDebt: number;
  pendingPerks: number; addXp(v: number): void; addGold(v: number): void;
};
const poke = (g: Game) => g as unknown as Poke;
const DT = 1 / 60;

function world(age = 0, seed = 11, gold = 1e15): Game {
  const g = new Game({ seed, clock: CLOCK_MASTERY });
  poke(g).gold = gold;
  poke(g).lives = 1e9;
  if (age > 0) { poke(g).worldAge = 3 + age; poke(g).wave = [0, 60, 120][age]; }
  return g;
}
function machine(g: Game, k: number, level: number, want: readonly NodeId[] = []): Machine {
  const sp = spots(g, 2.5)[k];
  const m = g.buildMachine(sp.c, sp.r)!;
  g.buyLevel(m, level - m.level);
  for (const id of want) {
    for (const r of routeTo(m, id).nodes) if (!g.buyNode(m, r)) throw new Error(`${r} refused: ${canBuy(m, r).reasons.map((x) => x.kind).join(', ')}`);
  }
  return m;
}
const mod = (g: Game, m: Machine, f: TowerId) => g.moduleOf(m, f) as SimTower;
const item = (id: string): ItemDef => { const it = ITEMS.find((x) => x.id === id || x.perk === id); if (!it) throw new Error('no item ' + id); return it; };
/** Puts an item into the stash and fits it. */
const fit = (g: Game, m: Machine, id: string, slot?: number): boolean => g.giveItem(id) && g.fitItem(m, id, slot);
/** Two tiles far from each other (no weapon of one reaches what stands at the other). */
function apart(g: Game): [number, number] {
  const sp = spots(g, 2.5);
  for (let j = 1; j < sp.length; j++) if (Math.hypot(sp[j].c - sp[0].c, sp[j].r - sp[0].r) > 7) return [0, j];
  throw new Error('no two tiles far apart');
}
const lineOf = (g: Game, m: Machine, sec: string, key: string) => g.machineSheet(m).sections.find((s) => s.id === sec)?.lines.find((l) => l.key === key);

// =====================================================================================================
describe('items: the catalogue and what the simulation does with it', () => {
  test('every item has an effect the simulation knows, and the effect reads exactly the numbers the item declares', () => {
    expect(ITEMS.length).toBeGreaterThan(15);
    expect(new Set(ITEMS.map((it) => it.id)).size).toBe(ITEMS.length);
    for (const it of ITEMS) {
      if (it.perk !== undefined) expect(PERKS.some((p) => p.id === it.perk)).toBe(true); // the old perk it names exists
      if (it.kind === 'use') {
        expect(itemEffect(it)).toBe(null);
        expect(itemGate(it)).toBe(it.numbers.gate_strength);
        continue;
      }
      expect(itemGate(it)).toBe(0);
      const fx = itemEffect(it)!;
      expect(fx).not.toBe(null);
      const read = new Set<string>();
      const numbers = new Proxy(it.numbers, { get: (o, k) => { read.add(String(k)); return (o as Record<string, number>)[String(k)]; } });
      const one = baseMods(), two = baseMods();
      fx(one, numbers, 1);
      fx(two, it.numbers, 2);
      expect([...read].sort()).toEqual(Object.keys(it.numbers).sort()); // no number of the design ignored, none invented
      expect(JSON.stringify(one)).not.toBe(JSON.stringify(baseMods()));  // it does something
      expect(JSON.stringify(two)).not.toBe(JSON.stringify(one));          // and a second copy adds to it
      expect(JSON.stringify(one)).not.toContain('null');                  // never NaN
      if (it.mastery) expect(it.perk).toBe(it.mastery); // a lane's item carries that lane's perk
    }
    // every kind of effect of the old perks that an item names is in the table
    for (const it of ITEMS) if (it.kind === 'fit' && it.perk) expect(typeof ITEM_EFFECTS[it.perk]).toBe('function');
  });

  test('an item\'s own numbers count, not the old perk\'s', () => {
    const g = world();
    const [a, b] = apart(g);
    const A = machine(g, a, 10, [S('shooter', 0)]), B = machine(g, b, 10, [S('shooter', 0)]);
    const amp = item('dmg');
    expect(fit(g, A, amp.id)).toBe(true);
    expect(mod(g, A, 'shooter').s.dmg / mod(g, B, 'shooter').s.dmg).toBeCloseTo(amp.numbers.damage_mul, 9);
  });
});

// =====================================================================================================
describe('items: the pick', () => {
  test('a level-up of the player gives a pick of three items; the one taken goes into the stash', () => {
    const g = world(0, 77);
    machine(g, 0, 5, [S('shooter', 0)]);
    expect(g.itemChoices()).toEqual([]);
    expect(g.itemPicks).toBe(0);
    expect(g.takeItem(ITEMS[0].id)).toBe(false);
    poke(g).addXp(g.xpNext); // one level of the player
    expect([g.level, g.pendingPerks, g.itemPicks]).toEqual([2, 1, 1]);
    const three = g.itemChoices();
    expect(three.length).toBe(3);
    expect(new Set(three.map((it) => it.id)).size).toBe(3);
    for (const it of three) {
      expect(ITEMS).toContain(it);
      if (it.mastery) expect(it.mastery).toBe('shooter'); // a lane's item only while a machine runs that lane
    }
    expect(g.itemChoices()).toBe(three); // stable until one is taken
    expect(g.takeItem('nothing')).toBe(false);
    const other = ITEMS.find((it) => !three.includes(it))!;
    expect(g.takeItem(other.id)).toBe(false); // not among the three
    expect(g.takeItem(three[1].id)).toBe(true);
    expect(g.stash).toEqual([three[1].id]);
    expect([g.pendingPerks, g.itemPicks, g.itemChoices().length]).toEqual([0, 0, 0]);
    // the same seed offers the same three; the next pick is rolled anew
    const h = world(0, 77);
    machine(h, 0, 5, [S('shooter', 0)]);
    poke(h).addXp(h.xpNext);
    expect(h.itemChoices().map((it) => it.id)).toEqual(three.map((it) => it.id));
    poke(g).addXp(g.xpNext);
    const next = g.itemChoices();
    expect(next.length).toBe(3);
    expect(next).not.toBe(three);
    // lanes that no machine runs are never offered, however often the pick is rolled
    for (let k = 0; k < 40; k++) {
      for (const it of g.itemChoices()) if (it.mastery) expect(it.mastery).toBe('shooter');
      expect(g.takeItem(g.itemChoices()[0].id)).toBe(true);
      poke(g).addXp(g.xpNext);
    }
    expect(g.stash.length).toBe(41);
    // rarer items come up less often: the weights are the old perks'
    const seen = { common: 0, rare: 0, epic: 0 };
    const big = world(0, 5);
    for (const f of ['shooter', 'bombard', 'snare', 'storm', 'marksman', 'plague', 'rally', 'treasury'] as const) machine(big, 8 + ['shooter', 'bombard', 'snare', 'storm', 'marksman', 'plague', 'rally', 'treasury'].indexOf(f), 2, [S(f, 0)]);
    for (let k = 0; k < 300; k++) { poke(big).addXp(big.xpNext); const c = big.itemChoices(); for (const it of c) seen[it.rarity]++; big.takeItem(c[0].id); }
    const per = (r: 'common' | 'rare' | 'epic') => seen[r] / ITEMS.filter((it) => it.rarity === r).length;
    expect(per('common')).toBeGreaterThan(per('rare'));
    expect(per('rare')).toBeGreaterThan(per('epic'));
    expect(seen.epic).toBeGreaterThan(0);
  });

  test('the old perk flow spends the same picks and is untouched by items', () => {
    const g = world(0, 3);
    machine(g, 0, 5, [S('shooter', 0)]);
    poke(g).addXp(g.xpNext);
    poke(g).addXp(g.xpNext);
    expect(g.pendingPerks).toBe(2);
    expect(g.perkChoices().length).toBe(3);
    expect(g.itemChoices().length).toBe(3);
    g.pickPerk(g.perkChoices()[0].id); // one pick as a perk of the old game
    expect([g.pendingPerks, g.perks.size, g.stash.length]).toEqual([1, 1, 0]);
    expect(g.takeItem(g.itemChoices()[0].id)).toBe(true); // the other as an item
    expect([g.pendingPerks, g.perks.size, g.stash.length]).toEqual([0, 1, 1]);
    expect(g.perkChoices()).toEqual([]);
    expect(g.itemChoices()).toEqual([]);
  });

  test('an epic item pick the first time any machine of the run reaches level 10, 20 ... 60: six in a run', () => {
    expect(EPIC_ITEM_LEVELS).toEqual([10, 20, 30, 40, 50, 60]);
    const g = world(0, 9);
    const events: GameEvent[] = [];
    const take = () => { events.push(...g.takeEvents()); };
    const m = machine(g, 0, 9, [S('shooter', 0)]);
    expect(g.pendingEpic).toBe(0);
    g.buyLevel(m, 1);
    take();
    expect(g.pendingEpic).toBe(1);
    expect(events.filter((e) => e.kind === 'epic')).toEqual([{ kind: 'epic', source: 'level' }]);
    // the pick: three epic items, before any level-up pick
    poke(g).addXp(g.xpNext);
    expect(g.itemPicks).toBe(2);
    const epic = g.itemChoices();
    expect(epic.length).toBe(3);
    for (const it of epic) expect(it.rarity).toBe('epic');
    expect(g.takeItem(epic[0].id)).toBe(true);
    expect([g.pendingEpic, g.pendingPerks]).toEqual([0, 1]);
    expect(g.itemChoices().some((it) => it.rarity !== 'epic')).toBe(true); // the level-up pick comes next, by rarity
    // several at once; only the first machine to get there counts
    g.buyLevel(m, 25); // level 35
    expect(g.pendingEpic).toBe(2);
    const n = machine(g, 1, 30, [S('bombard', 0)]);
    expect(g.pendingEpic).toBe(2);
    g.sellMachine(m);
    const again = machine(g, 2, 30);
    expect(again.level).toBe(30);
    expect(g.pendingEpic).toBe(2);
    g.buyLevel(n, 45); // level 75: 40, 50 and 60
    expect(g.pendingEpic).toBe(5);
    g.buyLevel(n, 30);
    expect(g.pendingEpic).toBe(5); // six in a run, one taken
    // a save carries how many were given
    const h = Game.fromSave(JSON.parse(JSON.stringify(g.snapshot(true))), { clock: CLOCK_MASTERY })!;
    expect(h.pendingEpic).toBe(5);
    h.buyLevel(h.machines[1], 5);
    expect(h.pendingEpic).toBe(5);
    const fresh = Game.fromSave(JSON.parse(JSON.stringify(world(0, 9).snapshot(true))), { clock: CLOCK_MASTERY })!;
    poke(fresh).gold = 1e12;
    expect(machine(fresh, 0, 10).level).toBe(10);
    expect(fresh.pendingEpic).toBe(1);
    // the old tower game has none of it
    const old = new Game({ seed: 4 });
    poke(old).gold = 1e9;
    const t = old.build('shooter', spots(old, 2.5)[0].c, spots(old, 2.5)[0].r)!;
    old.upgrade(t, 0, 5);
    expect(old.pendingEpic).toBe(0);
  });
});

// =====================================================================================================
describe('items: fitting', () => {
  test('slots come with the machine\'s level; an item is fitted from the stash into a free slot, free and at once', () => {
    const rec = recorder();
    const seen: string[] = [];
    const g = new Game({ seed: 11, clock: CLOCK_MASTERY, fx: { ...rec.fx, machineEvent: (_m, kind) => { seen.push(kind); } } });
    poke(g).gold = 1e15;
    const lv = ITEM_RULES.slotsAtLevel;
    const m = machine(g, 0, 1);
    expect([m.itemSlots, m.items]).toEqual([itemSlots(1), new Array(itemSlots(1)).fill(null)]);
    for (let k = 0; k < lv.length; k++) {
      if (lv[k] > m.level) { g.buyLevel(m, lv[k] - 1 - m.level); expect(m.itemSlots).toBe(k); g.buyLevel(m, 1); }
      expect(m.itemSlots).toBe(k + 1);
      expect(m.items.length).toBe(m.itemSlots);
    }
    expect(m.itemSlots).toBe(lv.length);
    g.buyNode(m, S('shooter', 0));
    const gun = mod(g, m, 'shooter');
    const amp = item('dmg'), cyc = item('rate');
    // quotes say why not
    expect(g.fitQuote(m, 'nothing')).toEqual({ ok: false, reason: 'unknown', slot: -1, idle: false });
    expect(g.fitQuote(m, amp.id)).toEqual({ ok: false, reason: 'stash', slot: 0, idle: false });
    expect(g.fitItem(m, amp.id)).toBe(false);
    expect(g.giveItem('nothing')).toBe(false);
    g.giveItem(amp.id); g.giveItem(cyc.id);
    expect(g.fitQuote(m, amp.id)).toEqual({ ok: true, reason: null, slot: 0, idle: false });
    expect(g.fitQuote(m, amp.id, 2)).toEqual({ ok: true, reason: null, slot: 2, idle: false });
    expect(g.fitQuote(m, amp.id, m.itemSlots)).toMatchObject({ ok: false, reason: 'slot', slot: -1 });
    expect(g.fitQuote(m, amp.id, -1)).toMatchObject({ ok: false, reason: 'slot' });
    expect(g.fitQuote(m, amp.id, 0.5)).toMatchObject({ ok: false, reason: 'slot' });
    const d0 = gun.s.dmg, gold = g.gold, cd = gun.cd;
    seen.length = 0;
    expect(g.fitItem(m, amp.id, 2)).toBe(true);
    expect(m.items).toEqual([null, null, amp.id, null, null].slice(0, m.itemSlots));
    expect(g.stash).toEqual([cyc.id]);
    expect(gun.s.dmg).toBeCloseTo(d0 * amp.numbers.damage_mul, 9);
    expect([g.gold, gun.cd]).toEqual([gold, cd]); // free and at once
    expect(seen).toEqual(['item']);
    expect(g.fitQuote(m, cyc.id, 2)).toMatchObject({ ok: false, reason: 'slot' }); // taken
    expect(g.fitItem(m, cyc.id)).toBe(true); // the first free slot
    expect(m.items[0]).toBe(cyc.id);
    // the same item twice on one machine: as the rules say
    g.giveItem(amp.id);
    if (ITEM_RULES.stackOnOneMachine) {
      expect(g.fitItem(m, amp.id)).toBe(true);
      expect(gun.s.dmg).toBeCloseTo(d0 * amp.numbers.damage_mul ** 2, 6);
    } else {
      expect(g.fitQuote(m, amp.id)).toMatchObject({ ok: false, reason: 'duplicate' });
      expect(g.fitItem(m, amp.id)).toBe(false);
      expect(g.itemSheetOffer(m, amp.id)).toBe(null);
      const second = machine(g, 1, 3, [S('shooter', 0)]);
      expect(g.fitItem(second, amp.id)).toBe(true); // the copy goes to another machine
    }
    // full
    const small = machine(g, 2, 1);
    g.giveItem(cyc.id); g.giveItem(amp.id);
    expect(g.fitItem(small, cyc.id)).toBe(true);
    expect(g.fitQuote(small, amp.id)).toMatchObject({ ok: false, reason: 'full', slot: -1 });
    expect(g.itemSheetOffer(small, amp.id)).toBe(null);
    expect(g.itemSheetOffer(small, amp.id, 0)).not.toBe(null); // naming the taken slot shows the swap
    // a lane's item on a machine without that lane: allowed, marked as doing nothing, until the lane is there
    const twin = item('shooter');
    const bare = machine(g, 3, 12);
    g.giveItem(twin.id);
    expect(g.fitQuote(bare, twin.id)).toEqual({ ok: true, reason: null, slot: 0, idle: true });
    expect(g.fitItem(bare, twin.id)).toBe(true);
    expect(g.machineSheet(bare).sections.find((s) => s.id === 'items')!.effects[0].text).toContain('Does nothing yet');
    g.buyNode(bare, S('bombard', 0));
    expect(mod(g, bare, 'bombard').s.multi).toBe(0);
    g.buyNode(bare, S('shooter', 0));
    expect(mod(g, bare, 'shooter').s.multi).toBe(twin.numbers.extra_targets);
    expect(g.machineSheet(bare).sections.find((s) => s.id === 'items')!.effects[0].text).toBe(twin.line);
    // a legacy tower takes no items
    const sp = spots(g, 2.5)[9];
    (g as unknown as { techLevel: number }).techLevel = 5;
    const old = g.build('shooter', sp.c, sp.r)!;
    expect(old.host!.items).toEqual([]);
    expect(old.host!.itemSlots).toBe(0);
    g.giveItem(cyc.id);
    expect(g.fitQuote(old.host!, cyc.id)).toMatchObject({ ok: false, reason: 'machine' });
    expect(g.fitItem(old.host!, cyc.id)).toBe(false);
  });

  test('taking an item off: back into the stash, the weapons stand still, unless it was fitted a moment ago', () => {
    const g = world();
    const m = machine(g, 0, 12, [S('shooter', 0), S('rally', 0)]);
    const gun = mod(g, m, 'shooter'), cmd = mod(g, m, 'rally');
    const amp = item('dmg');
    const d0 = gun.s.dmg;
    expect(g.takeOffQuote(m, 0)).toEqual({ ok: false, item: null, pause: 0 });
    expect(g.takeOffItem(m, 0)).toBe(false);
    expect(g.takeOffSheetOffer(m, 0)).toBe(null);
    const e = dummy(g, 'brute', m.x, m.y, 0, 60);
    e.hp = e.maxHp = 1e15;
    g.start();
    run(g, 1);
    // undo: fitted within the window, taken off at once, no pause
    fit(g, m, amp.id);
    expect(g.takeOffQuote(m, 0)).toEqual({ ok: true, item: amp.id, pause: 0 });
    expect(g.takeOffItem(m, 0)).toBe(true);
    expect([m.items[0], g.stash]).toEqual([null, [amp.id]]);
    expect(gun.s.dmg).toBe(d0);
    expect(gun.cd).toBeLessThan(1);
    // later: ITEM_RULES.unfitPause
    expect(g.fitItem(m, amp.id)).toBe(true);
    run(g, UNDO_WINDOW + 0.5);
    expect(g.takeOffQuote(m, 0)).toEqual({ ok: true, item: amp.id, pause: ITEM_RULES.unfitPause });
    expect(g.takeOffQuote(m, 7)).toMatchObject({ ok: false });
    expect(g.takeOffItem(m, 0)).toBe(true);
    expect(g.stash).toEqual([amp.id]);
    if (ITEM_RULES.unfitPause > 0) {
      expect(gun.cd).toBeGreaterThanOrEqual(ITEM_RULES.unfitPause);
      expect(cmd.cd).toBe(0); // a system has nothing to pause
      const dealt = gun.dealt;
      run(g, ITEM_RULES.unfitPause - 0.2);
      expect(gun.dealt).toBe(dealt);
      run(g, 1);
      expect(gun.dealt).toBeGreaterThan(dealt);
    }
    // and it can go onto another machine
    const other = machine(g, 1, 3, [S('bombard', 0)]);
    expect(g.fitItem(other, amp.id)).toBe(true);
    expect(other.items[0]).toBe(amp.id);
  });

  test('a sold machine gives its items back', () => {
    const g = world();
    const m = machine(g, 0, 12, [S('shooter', 0)]);
    fit(g, m, item('dmg').id); fit(g, m, item('rate').id);
    expect(g.stash).toEqual([]);
    g.sellMachine(m);
    expect(g.stash.sort()).toEqual([item('dmg').id, item('rate').id].sort());
  });

  test('a use item is used from the stash and is gone', () => {
    const plate = ITEMS.find((it) => it.kind === 'use')!;
    const g = world();
    const m = machine(g, 0, 3, [S('shooter', 0)]);
    poke(g).lives = 60;
    const max = g.maxLives;
    expect(g.useItem(plate.id)).toBe(false); // not in the stash
    g.giveItem(plate.id);
    expect(g.fitQuote(m, plate.id)).toMatchObject({ ok: false, reason: 'use' });
    expect(g.fitItem(m, plate.id)).toBe(false);
    expect(g.useItem(plate.id)).toBe(true);
    expect([g.lives, g.maxLives, g.stash]).toEqual([60 + plate.numbers.gate_strength, max + plate.numbers.gate_strength, []]);
    g.giveItem(item('dmg').id);
    expect(g.useItem(item('dmg').id)).toBe(false); // a fit item is not used
    expect(g.stash).toEqual([item('dmg').id]);
    for (const it of ITEMS) if (it.kind === 'use') { g.giveItem(it.id); expect(g.useItem(it.id)).toBe(true); } // every use item of the catalogue works
  });
});

// =====================================================================================================
describe('items: an item works for the machine that carries it, and for that machine only', () => {
  /** Two machines of the same build far apart; `id` fitted to the first. */
  function pair(g: Game, lane: TowerId, id: string, level = 12, grade = 0): { A: Machine; B: Machine; a: SimTower; b: SimTower } {
    const [i, j] = apart(g);
    const A = machine(g, i, level, [S(lane, grade as 0)]), B = machine(g, j, level, [S(lane, grade as 0)]);
    expect(fit(g, A, id)).toBe(true);
    return { A, B, a: mod(g, A, lane), b: mod(g, B, lane) };
  }

  test('what an item does to stats: its own machine, the lane it names, nothing else', () => {
    const base = baseMods();
    {
      const g = world();
      const { A, a, b } = pair(g, 'shooter', item('rate').id);
      expect(a.s.rate / b.s.rate).toBeCloseTo(item('rate').numbers.rate_mul, 9);
      fit(g, A, item('range').id); fit(g, A, item('crit').id);
      // (slots: the machine is level 12)
      expect(A.items.filter((x) => x !== null).length).toBe(Math.min(3, A.itemSlots));
      if (A.itemSlots >= 2) expect(a.s.range / b.s.range).toBeCloseTo(item('range').numbers.range_mul, 9);
      // the board's own set is what it was: permanent upgrades and old perks only
      expect(JSON.stringify(g.mods)).toBe(JSON.stringify(base));
    }
    const stat: [string, TowerId, (a: SimTower, b: SimTower, n: Readonly<Record<string, number>>) => void][] = [
      ['crit', 'shooter', (a, b, n) => expect(a.s.crit - b.s.crit).toBeCloseTo(n.crit_add, 9)],
      ['shooter', 'shooter', (a, b, n) => { expect(a.s.multi - b.s.multi).toBe(n.extra_targets); expect(a.s.dmg / b.s.dmg).toBeCloseTo(n.damage_mul, 9); }],
      ['bombard', 'bombard', (a, b, n) => { expect(a.s.dmg / b.s.dmg).toBeCloseTo(n.damage_mul, 9); expect(a.s.radius / b.s.radius).toBeCloseTo(n.radius_mul, 9); }],
      ['snare', 'snare', (a, b, n) => expect(a.s.dmg / b.s.dmg).toBeCloseTo(n.damage_mul, 9)],
      ['storm', 'storm', (a, b, n) => { expect(a.s.chain - b.s.chain).toBe(n.extra_jumps); expect(a.s.dmg / b.s.dmg).toBeCloseTo(n.damage_mul, 9); }],
      ['marksman', 'marksman', (a, b, n) => { expect(a.s.dmg / b.s.dmg).toBeCloseTo(n.damage_mul, 9); expect(a.s.width / b.s.width).toBeCloseTo(n.width_mul, 9); }],
      ['plague', 'plague', (a, b, n) => expect(a.s.dmg / b.s.dmg).toBeCloseTo(n.poison_mul, 9)],
      ['rally', 'rally', (a, b, n) => { expect(a.s.buffDmg / b.s.buffDmg).toBeCloseTo(n.boost_mul, 9); }],
      ['treasury', 'treasury', (a, b, n) => expect(a.s.income / b.s.income).toBeCloseTo(n.payout_mul, 9)],
    ];
    for (const [perk, lane, check] of stat) {
      const g = world();
      const it = item(perk);
      const { a, b } = pair(g, lane, it.id);
      check(a, b, it.numbers);
      expect(JSON.stringify(g.mods)).toBe(JSON.stringify(base));
    }
    // a lane's item leaves the machine's other lane alone; a whole-machine item reaches both
    const g = world();
    const m = machine(g, 0, 12, [S('shooter', 0), S('bombard', 0)]);
    const [gun, mortar] = [mod(g, m, 'shooter'), mod(g, m, 'bombard')];
    const [d1, d2] = [gun.s.dmg, mortar.s.dmg];
    fit(g, m, item('bombard').id);
    expect([gun.s.dmg, mortar.s.dmg / d2]).toEqual([d1, item('bombard').numbers.damage_mul]);
    g.takeOffItem(m, 0);
    fit(g, m, item('dmg').id);
    expect(gun.s.dmg / d1).toBeCloseTo(item('dmg').numbers.damage_mul, 9);
    expect(mortar.s.dmg / d2).toBeCloseTo(item('dmg').numbers.damage_mul, 9);
    // crit damage is the machine's own: the sheet shows it, the board's stays
    const k = machine(g, 1, 12, [S('shooter', 0)]);
    fit(g, k, item('critmul').id);
    expect(lineOf(g, k, 'shooter', 'critMul')!.value).toBeCloseTo(base.critMul + item('critmul').numbers.crit_mul_add, 9);
    expect(lineOf(g, m, 'shooter', 'critMul')!.value).toBe(base.critMul);
    expect(g.mods.critMul).toBe(base.critMul);
  });

  test('kill gold and experience: only for what its own weapons kill', () => {
    for (const perk of ['gold', 'xp'] as const) {
      const g = world();
      const it = item(perk);
      const { A, B } = pair(g, 'shooter', it.id);
      const gain = (m: Machine): number => {
        const e = dummy(g, 'runner', m.x, m.y, 0, 1);
        e.hp = 1;
        const before = perk === 'gold' ? g.stats.goldEarned : poke(g).xpTotal;
        for (let i = 0; i < 600 && e.alive; i++) g.step(DT);
        expect(e.alive).toBe(false);
        return (perk === 'gold' ? g.stats.goldEarned : poke(g).xpTotal) - before;
      };
      const [ga, gb] = [gain(A), gain(B)];
      expect(gb).toBeGreaterThan(0);
      expect(ga / gb).toBeCloseTo(perk === 'gold' ? it.numbers.gold_mul : it.numbers.xp_mul, 9);
      expect(lineOf(g, A, 'machine', perk === 'gold' ? 'killGold' : 'killXp')!.value).toBeCloseTo(ga / gb, 9);
      expect(lineOf(g, B, 'machine', perk === 'gold' ? 'killGold' : 'killXp')).toBeUndefined();
    }
  });

  test('the explosion on death and the cull: only kills and hits of its own weapons', () => {
    // Detonator Caps: an enemy killed by this machine explodes
    {
      const rec = recorder();
      const g = new Game({ seed: 11, clock: CLOCK_MASTERY, fx: rec.fx });
      poke(g).gold = 1e15;
      const { A, B } = pair(g, 'shooter', item('boom').id);
      const kill = (m: Machine): { blasts: number; hurt: number } => {
        const weak = dummy(g, 'runner', m.x, m.y, 0, 1), tough = dummy(g, 'brute', m.x, m.y, 0.1, 1) as SimEnemy;
        weak.hp = 1; weak.maxHp = 1e9;
        tough.hp = tough.maxHp = 1e15;
        const blasts = rec.calls.blast ?? 0;
        // the gun aims at the enemy further along; make the weak one that: it stands a hair ahead
        weak.d = tough.d + 0.01;
        for (let i = 0; i < 600 && weak.alive; i++) g.step(DT);
        expect(weak.alive).toBe(false);
        const before = tough.hp;
        g.step(DT); // the death queue runs with the step that killed it or the next
        tough.alive = false;
        return { blasts: (rec.calls.blast ?? 0) - blasts, hurt: 1e15 - Math.min(before, tough.hp) };
      };
      const a = kill(A);
      run(g, 0.5);
      const b = kill(B);
      expect(a.blasts).toBe(1);
      expect(b.blasts).toBe(0);
      // the neighbour took the explosion (at most 3 of the killer's own hits) on top of at most a few shots
      expect(a.hurt).toBeGreaterThan(b.hurt + mod(g, A, 'shooter').s.dmg);
      expect(lineOf(g, A, 'machine', 'boom')!.value).toBe(item('boom').numbers.max_hp_share);
    }
    // Cull Circuit: a hit that leaves an enemy under the mark kills it
    {
      const g = world();
      const it = item('execute');
      const { A, B, a } = pair(g, 'shooter', it.id);
      const hits = (m: Machine): number => {
        const e = dummy(g, 'brute', m.x, m.y, 0, 1) as SimEnemy;
        e.armor = 0; e.shield = e.maxShield = 0;
        e.maxHp = 25 * a.s.dmg;      // the mark is 10% of this: 2.5 hits
        e.hp = 2.4 * a.s.dmg;        // one hit leaves 1.4: under the mark, and within 3 of its own hits
        const t = mod(g, m, 'shooter');
        const dealt = t.dealt;
        for (let i = 0; i < 600 && e.alive; i++) g.step(DT);
        expect(e.alive).toBe(false);
        return Math.round((t.dealt - dealt) / a.s.dmg * 10) / 10;
      };
      expect(it.numbers.health_share).toBeCloseTo(0.1, 9);
      expect(hits(A)).toBe(1);   // one hit, then culled
      run(g, 0.5);
      expect(hits(B)).toBe(2.4); // every point of health shot off
    }
  });

  test('the double shot: its own weapons fire twice now and then; the neighbour never', () => {
    const g = world();
    const it = item('echo');
    const { A, B, a, b } = pair(g, 'shooter', it.id);
    for (const m of [A, B]) { const e = dummy(g, 'brute', m.x, m.y, 0, 1); e.hp = e.maxHp = 1e15; (e as SimEnemy).armor = 0; }
    run(g, 60);
    const shots = (t: SimTower) => t.dealt / t.s.dmg;
    expect(shots(b)).toBeGreaterThan(200);
    expect(Math.abs(shots(b) - Math.round(shots(b)))).toBeLessThan(1e-6);
    expect(shots(a) / shots(b)).toBeGreaterThan(1 + it.numbers.chance * 0.6);
    expect(shots(a) / shots(b)).toBeLessThan(1 + it.numbers.chance * 1.4);
    expect(lineOf(g, A, 'machine', 'echo')!.value).toBe(it.numbers.chance);
    expect(g.mods.echo).toBe(0);
  });

  test('the freeze of a Cryo\'s item works on its pulses, with and without tiers (the family\'s own fire reads its machine\'s set)', () => {
    const it = item('snare');
    for (const tiers of [false, true]) {
      const g = world(0, 21);
      const [i, j] = apart(g);
      const want: NodeId[] = tiers ? [T('snare.brittle.1')] : [S('snare', 0)];
      const A = machine(g, i, 12, want), B = machine(g, j, 12, want);
      fit(g, A, it.id);
      expect(mod(g, A, 'snare').hk.fire !== null).toBe(tiers);
      const frozen = (m: Machine): number => {
        const es: SimEnemy[] = [];
        for (let k = 0; k < 12; k++) { const e = dummy(g, 'brute', m.x, m.y, -0.3 + 0.05 * k, 1) as SimEnemy; e.hp = e.maxHp = 1e15; es.push(e); }
        let n = 0;
        for (let s = 0; s < 600; s++) { g.step(DT); for (const e of es) if (g.time < e.frozenUntil) { n++; e.frozenUntil = 0; } }
        for (const e of es) e.alive = false;
        return n;
      };
      expect(frozen(A)).toBeGreaterThan(3);
      expect(frozen(B)).toBe(0);
    }
  });

  test('cheaper levels for the machine that carries the contract; the Dividend Unit pays for the gold spent on its machine', () => {
    {
      const g = world();
      const it = item('cost');
      const { A, B } = pair(g, 'shooter', it.id);
      expect(g.levelQuote(B, 1).cost).toBe(levelGold(13));
      expect(g.levelQuote(A, 1)).toMatchObject({ cost: Math.round(levelGold(13) * it.numbers.level_price_mul), fullCost: Math.round(levelGold(13) * it.numbers.level_price_mul) });
      const gold = g.gold;
      g.buyLevel(A, 2);
      expect(gold - g.gold).toBe(Math.round(levelGold(13) * it.numbers.level_price_mul) + Math.round(levelGold(14) * it.numbers.level_price_mul));
      expect(g.machineQuote().cost).toBe(Math.round(levelGold(1) * 1.5 ** 2)); // placing a machine is the board's price
      expect(lineOf(g, A, 'machine', 'levelCost')!.value).toBeCloseTo(it.numbers.level_price_mul, 9);
    }
    // the same run with and without the Dividend Unit: after the first wave is cleared the difference is its payout
    const div = ITEMS.find((x) => x.id === 'dividend-unit' || x.numbers.share_of_spent !== undefined)!;
    const play = (withItem: boolean): { earned: number; spent: number; steps: number } => {
      const g = world(0, 5);
      const m = machine(g, 0, 20, [S('shooter', 2)]);
      machine(g, 1, 20, [S('bombard', 2)]);
      if (withItem) expect(fit(g, m, div.id)).toBe(true);
      g.start();
      // until wave 1 is cleared (later waves may be out by then: both runs are the same run up to that step)
      const x = g as unknown as { runs: { def: { w: number } }[] };
      let steps = 0;
      for (; steps < 60 * 200 && x.runs.some((r) => r.def.w === 1); steps++) g.step(DT);
      expect(x.runs.some((r) => r.def.w === 1)).toBe(false);
      return { earned: g.stats.goldEarned, spent: m.spent, steps };
    };
    const [a, b] = [play(true), play(false)];
    expect(a.steps).toBe(b.steps);
    expect(a.earned - b.earned).toBeCloseTo(Math.round(a.spent * div.numbers.share_of_spent), 6);
    expect(Math.round(a.spent * div.numbers.share_of_spent)).toBeGreaterThan(0);
  });

  test('a legacy tower on the same board never feels an item, and the old perks reach machines as before', () => {
    const g = world();
    (g as unknown as { techLevel: number }).techLevel = 5;
    const sp = spots(g, 2.5)[5];
    const old = g.build('shooter', sp.c, sp.r)!;
    const d0 = old.s.dmg;
    const m = machine(g, 0, 12, [S('shooter', 0)]);
    const gun = mod(g, m, 'shooter');
    const g0 = gun.s.dmg;
    fit(g, m, item('dmg').id);
    expect(old.s.dmg).toBe(d0);
    // an old perk is the board's: both get it, and the machine's item multiplies on top
    givePerk(g, 'dmg', 2);
    expect(old.s.dmg).toBeCloseTo(d0 * 1.15 ** 2, 9);
    expect(gun.s.dmg).toBeCloseTo(g0 * 1.15 ** 2 * item('dmg').numbers.damage_mul, 6);
    // effects that add up compose with a perk of the same kind: the old Echo and the item's
    givePerk(g, 'echo', 1);
    fit(g, m, item('echo').id);
    expect(lineOf(g, m, 'machine', 'echo')!.value).toBeCloseTo(0.12 + item('echo').numbers.chance, 9);
    expect(g.mods.echo).toBeCloseTo(0.12, 9);
  });
});

// =====================================================================================================
describe('items: saves', () => {
  test('a save carries fitted items, the stash and the epic picks given; the restored machines are the same', () => {
    const g = world(0, 31, 1e9);
    const a = machine(g, 0, 12, [S('shooter', 1), S('rally', 0)]);
    const b = machine(g, 1, 3, [S('bombard', 0)]);
    fit(g, a, item('dmg').id, 1); fit(g, a, item('echo').id, 0); fit(g, b, item('bombard').id);
    g.giveItem(item('rate').id); g.giveItem(item('rate').id);
    g.start(); // the classic snapshot is taken as the wave goes out
    for (const sv of [g.snapshot()!, g.snapshot(true)!]) {
      const js = JSON.parse(JSON.stringify(sv)) as RunSave;
      expect(js.machines![0].items).toEqual([item('echo').id, item('dmg').id]);
      expect(js.machines![1].items).toEqual([item('bombard').id]);
      expect(js.stash).toEqual([item('rate').id, item('rate').id]);
      expect(js.epicLevels).toBe(1);
      const h = Game.fromSave(js, { clock: CLOCK_MASTERY })!;
      expect(h).not.toBe(null);
      expect(h.machines.map((m) => [...m.items])).toEqual([[...a.items], [...b.items]]);
      expect(h.stash).toEqual(g.stash);
      expect(h.machineSheet(h.machines[0])).toEqual(g.machineSheet(a));
      expect(h.machineSheet(h.machines[1])).toEqual(g.machineSheet(b));
      // fitted before the save: outside the undo window
      expect(h.takeOffQuote(h.machines[0], 0).pause).toBe(ITEM_RULES.unfitPause);
      // an item this version does not know is dropped, never a reason to refuse the run
      const odd = JSON.parse(JSON.stringify(js)) as RunSave;
      odd.machines![0].items = ['from-another-version', item('dmg').id];
      odd.stash = ['from-another-version', item('rate').id];
      const k = Game.fromSave(odd, { clock: CLOCK_MASTERY })!;
      expect([...k.machines[0].items]).toEqual([null, item('dmg').id]);
      expect(k.stash).toEqual([item('rate').id]);
      // more items than the machine has slots (the rules changed): the rest goes into the stash
      const many = JSON.parse(JSON.stringify(js)) as RunSave;
      many.machines![1].items = [item('bombard').id, item('crit').id, item('range').id, item('xp').id, item('gold').id, item('dmg').id];
      const q = Game.fromSave(many, { clock: CLOCK_MASTERY })!;
      expect([...q.machines[1].items]).toEqual([item('bombard').id]);
      expect(q.stash.length).toBe(g.stash.length + 5);
      // what is not a list of items is refused
      const bad: unknown[] = [
        { ...js, stash: 'amplifier' }, { ...js, stash: [1] }, { ...js, epicLevels: -1 }, { ...js, epicLevels: 1.5 },
        { ...js, machines: [{ ...js.machines![0], items: 'x' }, js.machines![1]] },
        { ...js, machines: [{ ...js.machines![0], items: [3] }, js.machines![1]] },
        { ...js, owed: { gold: -1, xp: 0 } }, { ...js, owed: 5 },
      ];
      for (const x of bad) expect(Game.fromSave(x, { clock: CLOCK_MASTERY })).toBe(null);
    }
    // a board without items saves as it always did, and a legacy machine carries none
    const o = new Game({ seed: 5 });
    poke(o).gold = 1e6;
    o.build('shooter', spots(o, 2.5)[0].c, spots(o, 2.5)[0].r);
    o.start();
    const os = JSON.parse(JSON.stringify(o.snapshot())) as RunSave;
    expect(['stash' in os, 'epicLevels' in os, 'owed' in os, 'items' in os.machines![0]]).toEqual([false, false, false, false]);
    expect(Game.fromSave({ ...os, machines: [{ ...os.machines![0], items: [item('dmg').id] }] })).toBe(null);
  });

  test('a save with more masteries on one machine than the rules allow is refused cleanly', () => {
    const g = world(0, 31, 1e9);
    const a = machine(g, 0, 20, [S('shooter', 0), S('rally', 0)]);
    const js = JSON.parse(JSON.stringify(g.snapshot(true))) as RunSave;
    expect(Game.fromSave(js, { clock: CLOCK_MASTERY })).not.toBe(null);
    // a third module, written as an older build would have saved it
    const gun = js.towers.find((t) => t.type === 'shooter')!;
    const third: TowerSave = { ...gun, id: js.nextId, type: 'bombard', ab: [...gun.ab] };
    const ms: MachineSave = { ...js.machines![0], nodes: [...js.machines![0].nodes, S('bombard', 0)], modules: [...js.machines![0].modules, third.id] };
    const three = { ...js, nextId: js.nextId + 1, towers: [...js.towers, third], machines: [ms] };
    let h: Game | null = null;
    expect(() => { h = Game.fromSave(three, { clock: CLOCK_MASTERY }); }).not.toThrow();
    if (maxLanes() <= 2) expect(h).toBe(null);
    else expect((h as Game | null)!.machines[0].modules.length).toBe(3);
    expect(a.modules.length).toBe(2);
    expect(MASTERY_RULES.maxLanes ?? 2).toBe(maxLanes());
  });
});

// =====================================================================================================
// snapshot(true): the save of this moment (the rule is written out at Game.snapshot)
// =====================================================================================================
describe('snapshot(true): the run as it stands now', () => {
  const invested = (g: Game) => g.machines.reduce((a, m) => a + g.machineGold(m), 0);
  /** What the run is worth: gold held, gold in machines, less what it owes. */
  const worth = (g: Game) => g.gold + invested(g) - poke(g).goldDebt;
  const worthOf = (sv: RunSave) => sv.gold + sv.machines!.reduce((a, m) => a + m.spent, 0) - (sv.owed?.gold ?? 0);
  const restore = (sv: RunSave | null) => Game.fromSave(JSON.parse(JSON.stringify(sv)), { clock: CLOCK_MASTERY })!;
  /** A small board that fights wave after wave. */
  function board(seed = 13, gold = 5000): Game {
    const g = new Game({ seed, clock: CLOCK_MASTERY });
    poke(g).gold = 1e12;
    machine(g, 0, 8, [S('shooter', 1)]);
    machine(g, 1, 6, [S('bombard', 0)]);
    poke(g).gold = gold; // what the player holds once the board stands
    return g;
  }
  /** A board that kills a wave at the entrance, long before the next one goes out. */
  function gatekeepers(seed = 13, gold = 5000): Game {
    const g = new Game({ seed, clock: CLOCK_MASTERY });
    poke(g).gold = 1e12;
    const p = g.path.at(1.2, 0, { x: 0, y: 0, hx: 0, hy: 1 });
    const tiles: [number, number][] = [];
    for (let r = 0; r < 14; r++) for (let c = 0; c < 10; c++) if (g.canBuild(c, r)) tiles.push([c, r]);
    tiles.sort((a, b) => Math.hypot(a[0] + 0.5 - p.x, a[1] + 0.5 - p.y) - Math.hypot(b[0] + 0.5 - p.x, b[1] + 0.5 - p.y));
    for (const [c, r] of tiles.slice(0, 2)) {
      const m = g.buildMachine(c, r)!;
      g.buyLevel(m, 39);
      for (const id of routeTo(m, T('shooter.longshot.1')).nodes) g.buyNode(m, id);
    }
    poke(g).gold = gold;
    return g;
  }

  test('before the first wave and between waves it is simply this moment; it takes the clock as fromSave did', () => {
    const g = board();
    expect(g.snapshot()).toBe(null);
    const sv = g.snapshot(true)!;
    expect(sv).toMatchObject({ wave: 1, gold: g.gold, time: 0 });
    expect(sv.owed).toBeUndefined();
    const h = restore(sv);
    expect(h).not.toBe(null);
    expect([h.wave, h.gold, h.started, h.worldAge, h.masteryAge]).toEqual([0, g.gold, false, 3, 0]);
    expect(h.machines.map((m) => [m.level, [...m.nodes]])).toEqual(g.machines.map((m) => [m.level, [...m.nodes]]));
    expect(h.machineSheet(h.machines[0])).toEqual(g.machineSheet(g.machines[0]));
    h.start();
    expect(h.wave).toBe(1);
    // between waves (a board that clears the first wave before the second goes out): nothing is taken back
    const s2 = gatekeepers();
    s2.start();
    const x = s2 as unknown as { runs: unknown[] };
    for (let i = 0; i < 60 * 200 && x.runs.length > 0; i++) s2.step(DT);
    expect([x.runs.length, s2.wave]).toEqual([0, 1]);
    expect(s2.stats.kills).toBeGreaterThan(0);
    poke(s2).gold = 1e9;
    s2.buyLevel(s2.machines[0], 1);
    const mid = s2.snapshot(true)!;
    expect(mid).toMatchObject({ wave: 2, gold: s2.gold, lives: s2.lives, xp: s2.xp });
    expect(mid.stats.kills).toBe(s2.stats.kills);
    expect(mid.owed).toBeUndefined();
    expect(mid.machines![0].level).toBe(41);
    expect(s2.snapshot()!.wave).toBe(1);       // the classic snapshot is still the start of the wave that was sent
    expect(s2.snapshot()!.machines![0].level).toBe(40);
    expect(s2.snapshot(false)).toBe(s2.snapshot());
    // the clock option: the same save on the old clock would be another world
    expect(restore(mid).masteryAge).toBe(0);
  });

  test('a wave in progress starts over, and what it paid is taken back; purchases stay', () => {
    const g = board();
    g.start();
    const atSend = { gold: g.gold, xp: g.xp, level: g.level, kills: g.stats.kills, earned: g.stats.goldEarned, worth: worth(g), lives: g.lives };
    const x = g as unknown as { runs: { def: { w: number } }[] };
    for (let i = 0; i < 60 * 60 && g.stats.kills < 6; i++) g.step(DT);
    expect(g.stats.kills).toBeGreaterThanOrEqual(6);
    expect(x.runs.length).toBe(1);
    const earned = g.stats.goldEarned - atSend.earned;
    expect(earned).toBeGreaterThan(0);
    // a purchase in the middle of the wave, and a leak
    const cost = g.levelQuote(g.machines[1], 1).cost;
    expect(g.buyLevel(g.machines[1], 1)).toBe(1);
    const leak = g.spawnAt('mite', g.path.len - 0.01);
    g.step(DT);
    expect(leak.alive).toBe(false);
    expect(g.lives).toBeLessThan(atSend.lives);
    const sv = g.snapshot(true)!;
    expect(sv.wave).toBe(1);                                      // the wave on the board is sent again
    expect(sv.gold).toBeCloseTo(atSend.gold - cost, 6);           // its gold is taken back, the purchase stays paid
    expect(sv.gold).toBeCloseTo(g.gold - earned, 6);
    expect(sv.machines![1].level).toBe(7);
    expect(sv.owed).toBeUndefined();
    expect(sv.xp).toBeCloseTo(atSend.xp, 6);
    expect(sv.level).toBe(g.level);
    expect([sv.stats.kills, sv.stats.goldEarned, sv.stats.leaked]).toEqual([atSend.kills, atSend.earned, 0]);
    expect(sv.stats.byTower.shooter.built).toBe(g.stats.byTower.shooter.built); // what was built stays counted
    expect(sv.lives).toBe(atSend.lives);                          // the gate as the wave found it
    expect(worthOf(sv)).toBeCloseTo(atSend.worth, 6);
    expect(sv.time).toBe(g.time);
    // asking does not change the game, and the classic snapshot is what it was
    const again = g.snapshot(true)!;
    expect(again).toEqual(sv);
    expect(g.snapshot()!.gold).toBe(atSend.gold);
    // Continue: the board as it stands, the wave from its start
    const h = restore(sv);
    expect([h.wave, h.gold, h.lives, h.started, h.enemies.length]).toEqual([0, sv.gold, atSend.lives, false, 0]);
    expect(h.machines[1].level).toBe(7);
    h.start();
    expect(h.wave).toBe(1);
    const y = h as unknown as { runs: unknown[] };
    for (let i = 0; i < 60 * 200 && y.runs.length > 0; i++) h.step(DT);
    expect(h.stats.kills).toBeGreaterThanOrEqual(6);
  });

  test('never below zero: gold that is spent and xp that became a level are owed and paid back first', () => {
    const g = board(13, 0);
    // a kill and a half short of the next level (at least one coin): the debt then outlasts the first kill after
    // Continue, whatever a kill of wave 1 pays (machine mode has its own kill gold: config MACHINE)
    const short = Math.max(1, Math.ceil(1.5 * g.nextWave().gold / g.nextWave().spawns.length));
    poke(g).gold = g.levelQuote(g.machines[0], 1).cost - short;
    g.start();
    const atSend = { worth: worth(g), earned: g.stats.goldEarned, xpTotal: poke(g).xpTotal, level: g.level };
    // earn, then put every coin into levels; enough xp for a level of the player and its pick
    for (let i = 0; i < 60 * 60 && g.stats.kills < 6; i++) g.step(DT);
    poke(g).addXp(g.xpNext * 1.5);
    expect(g.level).toBe(atSend.level + 1);
    expect(g.takeItem(g.itemChoices()[0].id)).toBe(true);
    expect(g.buyLevel(g.machines[0], 1)).toBe(1); // bought with what the wave paid so far
    const earned = g.stats.goldEarned - atSend.earned, xpEarned = poke(g).xpTotal - atSend.xpTotal;
    expect(earned).toBeGreaterThan(1);
    expect(g.gold).toBeLessThan(earned);
    const sv = g.snapshot(true)!;
    expect(sv.gold).toBe(0);
    expect(sv.xp).toBe(0);
    expect(sv.owed!.gold).toBeCloseTo(earned - g.gold, 6);
    expect(sv.owed!.xp).toBeCloseTo(xpEarned - g.xp, 6);
    expect(sv.level).toBe(atSend.level + 1);                      // the level and its item stay
    expect(sv.stash).toEqual(g.stash);
    expect(sv.machines![0].level).toBe(g.machines[0].level);      // and so does everything bought
    expect(worthOf(sv)).toBeCloseTo(atSend.worth, 6);
    // after Continue the wave pays the debt before the run sees a coin or a point of xp
    const h = restore(sv);
    expect([h.gold, h.xp]).toEqual([0, 0]);
    h.start();
    let sawDebt = false;
    for (let i = 0; i < 60 * 60 && h.stats.kills < 3; i++) { h.step(DT); if (poke(h).goldDebt > 0 && h.stats.goldEarned > sv.stats.goldEarned) { sawDebt = true; expect(h.gold).toBe(0); } }
    expect(sawDebt).toBe(true);
    expect(poke(h).goldDebt).toBeCloseTo(Math.max(0, sv.owed!.gold - (h.stats.goldEarned - sv.stats.goldEarned)), 6);
    expect(h.gold).toBeCloseTo(Math.max(0, (h.stats.goldEarned - sv.stats.goldEarned) - sv.owed!.gold), 6);
    expect(worth(h)).toBeCloseTo(atSend.worth + (h.stats.goldEarned - sv.stats.goldEarned), 6);
    // xp: the level of the player is not earned twice
    const left = poke(h).xpDebt; // the kills of the replay have paid a little of it already
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThan(sv.owed!.xp);
    poke(h).addXp(left * 0.5);
    expect([h.xp, h.level]).toEqual([0, sv.level]);
    poke(h).addXp(left * 0.5 + 3);
    expect(h.xp).toBeCloseTo(3, 6);
    // a debt is saved again as it stands
    const sv2 = restore(sv).snapshot(true)!;
    expect(sv2.owed).toEqual(sv.owed!);
  });

  test('reloading cannot farm: however often a wave is played in part and reloaded, the run is worth what it was when the wave was sent', () => {
    let g = board(17, 0);
    poke(g).gold = g.levelQuote(g.machines[0], 1).cost - 1;
    g.start();
    const w0 = worth(g);
    let levels = 0;
    for (let round = 0; round < 5; round++) {
      const kills = g.stats.kills;
      for (let i = 0; i < 60 * 40 && g.stats.kills < kills + 4 + round; i++) g.step(DT);
      expect(worth(g)).toBeGreaterThan(w0);          // the wave paid something
      levels += g.buyLevel(g.machines[0], 1);       // and it is spent at once when it buys something
      const sv = g.snapshot(true)!;
      expect(worthOf(sv)).toBeCloseTo(w0, 6);        // reloading gives it all back
      expect(sv.gold).toBeGreaterThanOrEqual(0);
      g = restore(sv);
      expect(worth(g)).toBeCloseTo(w0, 6);
      g.start();
      expect(g.wave).toBe(1);
    }
    expect(levels).toBeGreaterThan(0);
    // played on without a reload, the run is worth what it was plus what it earns from here: nothing came from the reloads
    const before = g.stats.goldEarned;
    run(g, 30);
    expect(g.stats.goldEarned).toBeGreaterThan(before);
    expect(worth(g)).toBeCloseTo(w0 + (g.stats.goldEarned - before), 6);
  });

  test('two waves on the board: the save starts with the older one, and the early-call bonus is taken back too', () => {
    const g = board(19, 3000);
    g.start();
    const atSend = { gold: g.gold, earned: g.stats.goldEarned };
    run(g, 3);
    expect(g.canCall).toBe(true);
    const bonus = g.callWave();
    expect(bonus).toBeGreaterThan(0);
    expect(g.wave).toBe(2);
    run(g, 2);
    const sv = g.snapshot(true)!;
    expect(sv.wave).toBe(1);
    expect(sv.gold).toBeCloseTo(atSend.gold, 6);
    expect(g.gold - sv.gold).toBeCloseTo(g.stats.goldEarned - atSend.earned, 6);
    expect(g.stats.goldEarned - atSend.earned).toBeGreaterThanOrEqual(bonus);
  });

  test('a run that is over has no save of this moment; the old tower game gets one like any other', () => {
    const g = board();
    g.start();
    poke(g).lives = 1;
    g.spawnAt('mite', g.path.len - 0.01);
    for (let i = 0; i < 30 && !g.over; i++) g.step(DT);
    expect(g.over).toBe(true);
    expect(g.snapshot(true)).toBe(null);
    const o = new Game({ seed: 5 });
    poke(o).gold = 1e5;
    const t = o.build('shooter', spots(o, 2.5)[0].c, spots(o, 2.5)[0].r)!;
    o.upgrade(t, 0, 4);
    o.start();
    for (let i = 0; i < 60 * 30 && o.stats.kills < 3; i++) o.step(DT);
    o.upgrade(t, 1, 1);
    const sv = JSON.parse(JSON.stringify(o.snapshot(true))) as RunSave;
    const h = Game.fromSave(sv)!;
    expect(h).not.toBe(null);
    expect([h.wave, h.towers[0].lv]).toEqual([0, [4, 1, 0]]);
    expect(h.gold).toBeCloseTo(o.gold - (o.stats.goldEarned - sv.stats.goldEarned), 6);
  });
});
