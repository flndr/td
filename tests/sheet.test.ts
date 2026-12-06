// The machine as a character (vision pillar 8): the character sheet, the offers (what a purchase would change)
// and the sandbox that answers them for a page without a running game.
// THE ACCEPTANCE TEST is the first block: for every node of the tree and every item of the catalogue, on a
// machine where it is legal, the offer's `after` differs visibly from `before`, and the purchase then does
// exactly what the offer showed. The tree and the items are read at run time: the design keeps growing.
import { describe, expect, test } from 'bun:test';
import { Game } from '../src/game';
import { CLOCK_MASTERY, ageDmgStep } from '../src/data/ages';
import { TOWERS } from '../src/config';
import { MASTERY_RULES, PRESET_BUILDS } from '../src/mastery/data/rules';
import { ITEMS, ITEM_RULES } from '../src/mastery/data/items';
import { PAIRS } from '../src/mastery/data/synergies';
import { TREE, canBuy, canRefund, cost as nodeCost, itemSlots, levelCap, numeral, routeTo, validate, type MachineBuild } from '../src/mastery/model';
import { changedOnly, diffSheets, type SheetDiff } from '../src/mastery/sheet';
import { sandbox } from '../src/mastery/sandbox';
import { spineId as S, tierNodeId as T, type MachineSheet, type NodeId, type SheetOffer } from '../src/mastery/contract';
import type { SimTower } from '../src/abilities/api';
import type { Machine, TowerId } from '../src/types';
import { spots } from '../scripts/bots';
import { dummy, run } from './helpers';

type Poke = { gold: number; lives: number; wave: number; worldAge: number; rs: number; time: number };
const poke = (g: Game) => g as unknown as Poke;

/** A rich game on the rework's clock in tree age `age` (0 Industrial, 1 Modern, 2 Future). */
function world(age = 2, seed = 11): Game {
  const g = new Game({ seed, clock: CLOCK_MASTERY });
  poke(g).gold = 1e15;
  poke(g).lives = 1e9;
  if (age > 0) { poke(g).worldAge = 3 + age; poke(g).wave = [0, 60, 120][age]; }
  return g;
}
/** A machine on the k-th best tile at `level` with these nodes and everything they need, bought through the game. */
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
const diff = (o: SheetOffer): SheetDiff => changedOnly(diffSheets(o.before, o.after));
const section = (s: MachineSheet, id: string) => s.sections.find((x) => x.id === id);
const line = (s: MachineSheet, sec: string, key: string) => section(s, sec)?.lines.find((l) => l.key === key);
/** What stays of a game when a screen only asks: nothing may move. */
const state = (g: Game) => JSON.stringify([g.snapshot(true), poke(g).rs, g.gold, g.stash, g.towers.map((t) => [t.s, t.paths, t.cd, t.ab])]);
const TOP = MASTERY_RULES.worldAges.length - 1;

// =====================================================================================================
// The acceptance test
// =====================================================================================================
describe('acceptance: every node and every item shows what it changes', () => {
  test('every node of the tree, on a machine where it is legal: the offer shows a change, and the purchase does what it showed', () => {
    const silent: string[] = [];
    let n = 0, numbered = 0;
    for (const node of TREE.list) {
      const g = world(TOP);
      const m = machine(g, 0, levelCap(TOP));
      const route = routeTo(m, node.id).nodes;
      for (const r of route.slice(0, -1)) expect(g.buyNode(m, r)).toBe(true);
      expect(canBuy(m, node.id)).toMatchObject({ ok: true }); // legal here
      const before = state(g);
      const offer = g.nodeSheetOffer(m, node.id)!;
      expect(offer).not.toBe(null);
      expect(state(g)).toBe(before);                           // asking changes nothing
      expect(offer.before).toBe(g.machineSheet(m));            // the machine as it is
      const d = diff(offer);
      if (d.changes === 0) silent.push(node.id);
      // what must be there for each kind of node
      const lane = d.sections.find((s) => s.id === node.lane);
      if (node.kind === 'core' && node.install) {
        expect(lane?.tone).toBe('new');                        // an install shows the new section
        expect(lane!.lines.length).toBeGreaterThan(2);
        expect(lane!.title).toBe(`${TREE.lane[node.lane].title} ${numeral(0)}`);
      } else if (node.kind === 'core') {
        expect(lane?.was).toBe(`${TREE.lane[node.lane].title} ${numeral(node.grade - 1)}`); // a grade shows the changed lines
        expect(lane!.title).toBe(`${TREE.lane[node.lane].title} ${numeral(node.grade)}`);
        expect(lane!.lines.some((l) => l.tone === 'better')).toBe(true);
        expect(lane!.effects.some((e) => e.effect.id === node.id && e.tone === 'new' && e.effect.source === 'core')).toBe(true);
      } else if (node.kind === 'tier') {
        const e = lane?.effects.find((x) => x.effect.id === node.id);
        expect(e?.tone).toBe('new');                           // a tier shows its effect entry
        expect(e!.effect).toMatchObject({ name: node.name, source: 'tier' });
        expect(e!.effect.text.startsWith(node.line)).toBe(true);
        expect(e!.effect.text).not.toContain('?');
        // and where its card has a number (bounces 3, pierces 2 ...), that number is a line of the sheet as well
        const nums = /\((.*\d.*)\)$/.exec(e!.effect.text.slice(node.line.length));
        const ln = lane!.lines.find((l) => l.key === node.id);
        if (nums) { expect(ln).toMatchObject({ tone: 'new', label: node.name }); expect(ln!.after!.text).toBe(nums[1]); numbered++; } else expect(ln).toBeUndefined();
      } else {
        const syn = d.sections.find((s) => s.id === 'synergies');
        const e = syn?.effects.find((x) => x.effect.id === node.id);
        expect(e?.tone).toBe('new');                           // a combination node shows its effect entry
        expect(e!.effect).toMatchObject({ name: node.name, text: node.line, source: 'synergy' });
      }
      // the offer told the truth: the real purchase leaves exactly the sheet it showed
      expect(g.buyNode(m, node.id)).toBe(true);
      expect(g.machineSheet(m)).toEqual(offer.after);
      // and once owned, the same call shows what the node gave: without it, then as the machine is
      const gave = g.nodeSheetOffer(m, node.id)!;
      expect(diff(gave).changes).toBeGreaterThan(0);
      expect(gave.after).toEqual(g.machineSheet(m));
      n++;
    }
    expect(n).toBe(TREE.list.length);
    expect(n).toBeGreaterThan(150);
    expect(numbered).toBeGreaterThan(80); // most of the 111 tiers carry a number of their own
    expect(silent).toEqual([]);
  });

  test('every node on a bare machine (nothing it needs is owned): the offer is there and shows the node\'s own change', () => {
    const g = world(0);
    const m = machine(g, 0, 3);
    const before = state(g);
    const silent: string[] = [];
    for (const node of TREE.list) {
      const offer = g.nodeSheetOffer(m, node.id)!;
      expect(offer).not.toBe(null);
      const route = routeTo(m, node.id).nodes;
      // a node that needs others is shown on the machine that has them; a first core node on the machine as it is
      if (route.length > 1) expect(offer.before).not.toBe(g.machineSheet(m)); else expect(offer.before).toBe(g.machineSheet(m));
      for (const r of route.slice(0, -1)) {
        const rn = TREE.nodes[r];
        if (rn.kind === 'core' && rn.install) expect(section(offer.before, rn.lane)).toBeDefined();
      }
      if (diff(offer).changes === 0) silent.push(node.id);
    }
    expect(silent).toEqual([]);
    expect(state(g)).toBe(before);
    expect(m.nodes.length).toBe(0);
  });

  test('every item, on a machine that can use it: the offer shows a change, and fitting does what it showed', () => {
    const silent: string[] = [], noNumber: string[] = [];
    for (const it of ITEMS) {
      const g = world(TOP);
      // a machine that runs the item's lane (a Gun for an item that works on the whole machine), a few grades in
      const lane: TowerId = it.mastery ?? 'shooter';
      const m = machine(g, 0, levelCap(TOP), [S(lane, 2)]);
      const before = state(g);
      const offer = g.itemSheetOffer(m, it.id)!;
      expect(offer).not.toBe(null);
      expect(state(g)).toBe(before);
      expect(offer.before).toBe(g.machineSheet(m));
      const d = diff(offer);
      if (d.changes === 0) { silent.push(it.id); continue; }
      expect(it.kind).toBe('fit');
      // its effect entry, the slot it takes, and at least one NUMBER of the machine besides the slot count
      const e = d.sections.find((s) => s.id === 'items')?.effects.find((x) => x.effect.id === 'item:' + it.id);
      expect(e?.tone).toBe('new');
      expect(e!.effect).toMatchObject({ name: it.name, text: it.line, source: 'item' });
      expect(d.slots).toEqual([{ slot: 0, before: null, after: it.id }]);
      const numbers = d.sections.flatMap((s) => s.lines.map((l) => `${s.id}/${l.key}`)).filter((k) => k !== 'machine/slotsFree');
      if (numbers.length === 0) noNumber.push(it.id);
      // the offer told the truth
      expect(g.giveItem(it.id)).toBe(true);
      expect(g.fitItem(m, it.id)).toBe(true);
      expect(g.machineSheet(m)).toEqual(offer.after);
      // and taking it off again is the way back
      const off = g.takeOffSheetOffer(m, 0)!;
      expect(off.before).toBe(g.machineSheet(m));
      expect(off.after).toEqual(offer.before);
    }
    // the only items without a change on a machine's sheet are those used on the gate, never fitted
    expect(silent).toEqual(ITEMS.filter((it) => it.kind === 'use').map((it) => it.id));
    expect(noNumber).toEqual([]);
  });
});

// =====================================================================================================
// The sheet
// =====================================================================================================
describe('the character sheet', () => {
  test('shape: headline of three to five figures, the sections in order, stable keys, no empty words', () => {
    const g = world(TOP);
    const builds: Machine[] = [
      machine(g, 0, 1),                                                             // bare
      machine(g, 1, 30, [T('shooter.volley.3'), T('shooter.longshot.2')]),         // one weapon
      machine(g, 2, 40, [S('rally', 2), S('treasury', 2)]),                         // two systems
      machine(g, 3, 60, [T('bombard.heavy.5'), T('snare.frost.2')]),                // two weapons
      machine(g, 4, 20, [S('treasury', 3)]),
      machine(g, 5, 20, [S('plague', 2), S('storm', 1)]),
      machine(g, 6, 20, [S('marksman', 2), S('rally', 1)]),
    ];
    for (const m of builds) {
      const sh = g.machineSheet(m);
      expect(sh.headline.length).toBeGreaterThanOrEqual(3);
      expect(sh.headline.length).toBeLessThanOrEqual(5);
      expect(sh.sections.map((s) => s.id)).toEqual(['machine', ...m.modules.map((t) => t.type), 'items', 'synergies']);
      expect(sh.items).toEqual([...m.items]);
      expect(sh.items.length).toBe(itemSlots(m.level));
      for (const sec of [{ id: 'headline', title: 'x', lines: sh.headline, effects: [] }, ...sh.sections]) {
        expect(sec.title.length).toBeGreaterThan(0);
        expect(new Set(sec.lines.map((l) => l.key)).size).toBe(sec.lines.length);
        expect(new Set(sec.effects.map((e) => e.id)).size).toBe(sec.effects.length);
        for (const l of sec.lines) {
          expect(l.label.length).toBeGreaterThan(0);
          expect(l.text.length).toBeGreaterThan(0);
          expect(Number.isFinite(l.value)).toBe(true);
          expect(l.text).not.toMatch(/NaN|undefined|\?/);
          expect(['higher', 'lower', 'none']).toContain(l.better);
        }
        for (const e of sec.effects) { expect(e.name.length).toBeGreaterThan(0); expect(e.text.length).toBeGreaterThan(0); expect(e.text).not.toMatch(/NaN|undefined|\?/); }
      }
      // a module's section is titled by its lane and grade
      for (const t of m.modules) expect(section(sh, t.type)).toMatchObject({ mastery: t.type, title: `${TREE.lane[t.type].title} ${numeral(t.grade ?? 0)}` });
      // cached until the board changes, and the same sheet every time it is made
      expect(g.machineSheet(m)).toBe(sh);
      expect((g as unknown as { buildSheet(m: Machine): MachineSheet }).buildSheet(m)).toEqual(sh);
    }
    // a bare machine: level, points and slots are its headline
    expect(g.machineSheet(builds[0]).headline.map((l) => l.key)).toEqual(['level', 'pointsLeft', 'slots']);
    expect(g.machineSheet(builds[1]).headline.map((l) => l.key)).toEqual(['level', 'dps', 'targets', 'range']);
    expect(g.machineSheet(builds[2]).headline.map((l) => l.key)).toEqual(['level', 'gold', 'boost']);
  });

  test('the numbers are the modules\' real stats, lane by lane', () => {
    const g = world(TOP);
    const num = (m: Machine, sec: string, key: string) => line(g.machineSheet(m), sec, key)!.value;
    const gunM = machine(g, 0, 30, [T('shooter.volley.2')]);
    const gun = mod(g, gunM, 'shooter');
    expect([num(gunM, 'shooter', 'damage'), num(gunM, 'shooter', 'rate'), num(gunM, 'shooter', 'range'), num(gunM, 'shooter', 'targets'), num(gunM, 'shooter', 'crit')])
      .toEqual([gun.s.dmg, gun.s.rate, gun.s.range, 1 + gun.s.multi, gun.s.crit]);
    expect(num(gunM, 'shooter', 'targets')).toBe(3);
    expect(num(gunM, 'shooter', 'critMul')).toBe(g.mods.critMul);
    expect(num(gunM, 'shooter', 'dps')).toBeCloseTo(g.dps(gun), 9);
    expect(line(g.machineSheet(gunM), 'shooter', 'dps')!.text).not.toBe('');
    // the machine section
    const view = g.machineView(gunM);
    expect([num(gunM, 'machine', 'level'), num(gunM, 'machine', 'points'), num(gunM, 'machine', 'pointsLeft'), num(gunM, 'machine', 'overdrive'), num(gunM, 'machine', 'gold'), num(gunM, 'machine', 'slots')])
      .toEqual([30, view.points, view.pointsLeft, 0, view.gold, itemSlots(30)]);
    expect(num(gunM, 'machine', 'levelMul')).toBeCloseTo(view.levelMul, 12);
    // Mortar, Lance, Arc, Cryo, Chem
    const mortarM = machine(g, 1, 30, [T('bombard.siege.1')]);
    const mortar = mod(g, mortarM, 'bombard');
    expect([num(mortarM, 'bombard', 'damage'), num(mortarM, 'bombard', 'radius'), num(mortarM, 'bombard', 'targets'), num(mortarM, 'bombard', 'minRange')])
      .toEqual([mortar.s.dmg, mortar.s.radius, g.hitsPerShot(mortar), mortar.s.minRange!]);
    expect(mortar.s.minRange).toBeGreaterThan(0);
    const lanceM = machine(g, 2, 30, [S('marksman', 1)]);
    const lance = mod(g, lanceM, 'marksman');
    expect([num(lanceM, 'marksman', 'damage'), num(lanceM, 'marksman', 'width'), num(lanceM, 'marksman', 'range')]).toEqual([lance.s.dmg, lance.s.width, lance.s.range]);
    const arcM = machine(g, 3, 30, [S('storm', 2)]);
    const arc = mod(g, arcM, 'storm');
    expect([num(arcM, 'storm', 'damage'), num(arcM, 'storm', 'jumps'), num(arcM, 'storm', 'jump'), num(arcM, 'storm', 'targets')]).toEqual([arc.s.dmg, arc.s.chain, arc.s.jump!, g.hitsPerShot(arc)]);
    const cryoM = machine(g, 4, 30, [S('snare', 2)]);
    const cryo = mod(g, cryoM, 'snare');
    expect([num(cryoM, 'snare', 'slow'), num(cryoM, 'snare', 'slowTime'), num(cryoM, 'snare', 'range'), num(cryoM, 'snare', 'damage')]).toEqual([cryo.s.slow, cryo.s.dur, cryo.s.range, cryo.s.dmg]);
    const chemM = machine(g, 5, 30, [T('plague.carrier.2')]);
    const chem = mod(g, chemM, 'plague');
    expect([num(chemM, 'plague', 'damage'), num(chemM, 'plague', 'radius'), num(chemM, 'plague', 'poolTime'), num(chemM, 'plague', 'linger')]).toEqual([chem.s.dmg, chem.s.radius, chem.s.dur, chem.s.linger!]);
    expect(num(chemM, 'plague', 'dps')).toBeCloseTo(g.dps(chem), 9);
    // Command and Salvage on one machine, next to the gun: the boost given and what it reaches, the payouts
    const near = spots(g, 2.5).findIndex((sp, i) => i > 5 && g.canBuild(sp.c, sp.r) && Math.hypot(sp.c + 0.5 - gunM.x, sp.r + 0.5 - gunM.y) <= 1.5);
    const sysM = machine(g, near, 30, [S('rally', 2), S('treasury', 3)]);
    const cmd = mod(g, sysM, 'rally'), rig = mod(g, sysM, 'treasury');
    expect([num(sysM, 'rally', 'boostDmg'), num(sysM, 'rally', 'boostRate'), num(sysM, 'rally', 'range')]).toEqual([cmd.s.buffDmg, cmd.s.buffRate, cmd.s.range]);
    expect(gun.boostSrc).toBe(cmd.id);
    expect(num(sysM, 'rally', 'boosted')).toBe(g.towers.filter((t) => t.boostSrc === cmd.id).length);
    expect(num(sysM, 'rally', 'boosted')).toBeGreaterThanOrEqual(1);
    expect([num(sysM, 'treasury', 'income'), num(sysM, 'treasury', 'bounty')]).toEqual([rig.s.income, rig.s.bounty]);
    expect(num(sysM, 'treasury', 'period')).toBeCloseTo(1 / rig.s.rate, 12);
    expect(num(sysM, 'treasury', 'gpm')).toBeCloseTo(rig.s.income * rig.s.rate * 60, 9);
    const head = g.machineSheet(sysM).headline;
    expect(head.find((l) => l.key === 'gold')!.value).toBeCloseTo(rig.s.income * rig.s.rate * 60, 9);
    expect(head.find((l) => l.key === 'boost')!.value).toBe(cmd.s.buffDmg);
    // the gun's sheet now carries the boost it receives: it is the real stat
    expect(num(gunM, 'shooter', 'damage')).toBe(gun.s.dmg);
    expect(gun.buffed).toBe(true);
    // a payout that is shared out says so; a rig without a timer has no "per minute"
    const split = machine(g, 20, 30, [T('treasury.mercenaries.1')]);
    expect(line(g.machineSheet(split), 'treasury', 'toVolley')!.value).toBeGreaterThan(0);
    expect(line(g.machineSheet(split), 'treasury', 'toGold')!.value).toBeLessThan(1);
    const harvest = machine(g, 21, 30, [T('treasury.patron.2')]);
    expect(line(g.machineSheet(harvest), 'treasury', 'gpm')).toBeUndefined();
    expect(g.machineSheet(harvest).headline.map((l) => l.key)).not.toContain('gold');
  });

  test('effects: one entry per owned core grade and tier, with this machine\'s numbers where the card has them', () => {
    const g = world(TOP);
    const m = machine(g, 0, 40, [T('shooter.volley.3'), T('shooter.longshot.2')]);
    const gun = mod(g, m, 'shooter');
    const sec = section(g.machineSheet(m), 'shooter')!;
    expect(sec.effects.filter((e) => e.source === 'core').map((e) => e.id)).toEqual(m.nodes.filter((id) => TREE.nodes[id].kind === 'core'));
    expect(sec.effects.filter((e) => e.source === 'tier').map((e) => e.id))
      .toEqual([T('shooter.volley.1'), T('shooter.volley.2'), T('shooter.volley.3'), T('shooter.longshot.1'), T('shooter.longshot.2')]);
    const text = (id: NodeId) => sec.effects.find((e) => e.id === id)!.text;
    // a standing statement: the value the tier gives, never "old → new"
    expect(text(T('shooter.volley.1'))).toBe(`${TREE.nodes[T('shooter.volley.1')].line} (Targets 2)`);
    expect(text(T('shooter.volley.2'))).toContain('(Targets 3; lone target hit x3)');
    expect(text(T('shooter.longshot.1'))).toContain(`Range ${String(Math.round(gun.s.range * 10) / 10)}`);
    for (const e of sec.effects) expect(e.text).not.toContain('→ 2');
    // a part whose arrow means "leads to" keeps it
    const k = machine(g, 1, 40, [T('shooter.volley.4')]);
    expect(section(g.machineSheet(k), 'shooter')!.effects.find((e) => e.id === T('shooter.volley.4'))!.text).toContain('Kill → ');
    // reading a sheet leaves the module as it was
    const before = JSON.stringify([gun.s, gun.paths]);
    const hk = gun.hk;
    (g as unknown as { buildSheet(m: Machine): MachineSheet }).buildSheet(m);
    expect(JSON.stringify([gun.s, gun.paths])).toBe(before);
    expect(gun.hk).toBe(hk);
  });

  test('the section of the combination nodes carries the pair\'s name', () => {
    const g = world(TOP);
    const syn = TREE.synergies[0];
    const m = machine(g, 0, 40, [syn.id]);
    const sec = section(g.machineSheet(m), 'synergies')!;
    const pair = PAIRS.find((p) => (p.a === syn.lane && p.b === syn.laneB) || (p.a === syn.laneB && p.b === syn.lane));
    expect(sec.title).toBe(pair ? pair.name : 'Couplings');
    expect(sec.effects).toEqual([{ id: syn.id, name: syn.name, text: syn.line, source: 'synergy' }]);
    expect(section(g.machineSheet(machine(g, 1, 5, [S('shooter', 0)])), 'synergies')).toMatchObject({ title: 'Couplings', effects: [] });
  });

  test('standing numbers: what builds up while it fights is not on the sheet', () => {
    const g = world(1);
    const m = machine(g, 0, 30, [T('shooter.hailstorm.2')]); // Wind-Up: the longer it fires, the faster
    const gun = mod(g, m, 'shooter');
    const calm = g.machineSheet(m);
    const e = dummy(g, 'brute', m.x, m.y, 0, 60);
    e.hp = e.maxHp = 1e15;
    g.start();
    run(g, 6);
    expect(gun.dynRate).toBeGreaterThan(1.2);
    expect(g.dps(gun)).toBeGreaterThan(line(calm, 'shooter', 'dps')!.value * 1.2); // the panel's live figure
    expect(line(g.machineSheet(m), 'shooter', 'dps')!.value).toBe(line(calm, 'shooter', 'dps')!.value);
    expect(g.machineSheet(m).sections.filter((s) => s.id !== 'machine')).toEqual(calm.sections.filter((s) => s.id !== 'machine'));
  });

  test('a legacy tower has a sheet too: its one section', () => {
    const g = new Game({ seed: 5 });
    poke(g).gold = 1e9;
    const sp = spots(g, 2.5)[0];
    const t = g.build('shooter', sp.c, sp.r)!;
    g.upgrade(t, 0, 3);
    const sh = g.machineSheet(t.host!);
    expect(sh.sections.map((s) => s.id)).toEqual(['machine', 'shooter']);
    expect(sh.sections[1].title).toBe(TOWERS.shooter.name);
    expect(line(sh, 'shooter', 'damage')!.value).toBe(t.s.dmg);
    expect(sh.items).toEqual([]);
    expect(g.nodeSheetOffer(t.host!, S('shooter', 1))).toBe(null);
    expect(g.levelSheetOffer(t.host!, 1)).toBe(null);
    expect(g.itemSheetOffer(t.host!, ITEMS[0].id)).toBe(null);
  });
});

// =====================================================================================================
// Focus (rules.focus): one mastery, +x% for every point not spent
// =====================================================================================================
describe('Focus', () => {
  const pct = () => (MASTERY_RULES.focus?.pctPerPoint ?? 0) / 100;

  test('a one-mastery machine gets it for its spare points, on damage and on payouts; the sheet shows it as one line', () => {
    expect(pct()).toBeGreaterThan(0);
    const g = world(0);
    const m = machine(g, 0, 20, [S('shooter', 1)]);
    const gun = mod(g, m, 'shooter');
    const spare = m.pointsLeft;
    expect(spare).toBeGreaterThan(5);
    const lvl = (1 + MASTERY_RULES.perLevel.damagePct / 100) ** 20;
    const grade = ageDmgStep('shooter') ** (MASTERY_RULES.gradeStepExp ?? 1);
    expect(gun.s.dmg).toBeCloseTo(TOWERS.shooter.base.dmg * grade * lvl * (1 + pct() * spare), 6);
    const f = line(g.machineSheet(m), 'machine', 'focus')!;
    expect(f).toMatchObject({ label: 'Focus', better: 'higher', text: `+${Math.round(pct() * spare * 100)}% (${spare} spare points)` });
    expect(f.value).toBeCloseTo(pct() * spare, 12);
    // it follows the points: a level gives one, a node takes its price
    g.buyLevel(m, 0); // nothing
    const d0 = gun.s.dmg;
    expect(g.buyNode(m, T('shooter.volley.1'))).toBe(true);
    const cost = nodeCost(m, T('shooter.volley.1'));
    expect(gun.s.dmg).toBeCloseTo(d0 * (1 + pct() * (spare - cost)) / (1 + pct() * spare), 9);
    expect(g.refundNode(m, T('shooter.volley.1'))).toBe(true);
    expect(gun.s.dmg).toBeCloseTo(d0, 9);
    // payouts of a rig that runs alone
    const r = machine(g, 1, 10, [S('treasury', 0)]);
    const rig = mod(g, r, 'treasury');
    const income = rig.s.income;
    expect(line(g.machineSheet(r), 'machine', 'focus')!.value).toBeCloseTo(pct() * r.pointsLeft, 12);
    g.buyNode(r, S('rally', 0)); // a second mastery: no Focus, and a Command's boost is not what Focus is on
    expect(rig.s.income).toBeCloseTo(income / (1 + pct() * (r.pointsLeft + nodeCost(r, S('rally', 0)))), 9);
    expect(line(g.machineSheet(r), 'machine', 'focus')).toBeUndefined();
    // a bare machine has no mastery: no Focus line
    expect(line(g.machineSheet(machine(g, 2, 8)), 'machine', 'focus')).toBeUndefined();
  });

  test('points gained by an age change count at once: the cap rises, overdrive levels become spare points', () => {
    const g = world(0);
    const cap = levelCap(0);
    const m = machine(g, 0, cap + 6, [S('shooter', 1)]);
    const gun = mod(g, m, 'shooter');
    expect(m.overdrive).toBe(6);
    const spare = m.pointsLeft, d0 = gun.s.dmg;
    poke(g).wave = 60;
    g.start(); // wave 61: the Modern Age
    expect(m.pointsLeft).toBe(spare + 6);
    expect(gun.s.dmg).toBeCloseTo(d0 * (1 + pct() * (spare + 6)) / (1 + pct() * spare), 6);
    expect(line(g.machineSheet(m), 'machine', 'focus')!.value).toBeCloseTo(pct() * (spare + 6), 12);
  });

  test('offers are honest about it: a node on a one-mastery machine lowers Focus by its price', () => {
    const g = world(0);
    const m = machine(g, 0, 20, [S('shooter', 1)]);
    const spare = m.pointsLeft;
    for (const id of [T('shooter.volley.1'), S('shooter', 2)]) {
      const o = g.nodeSheetOffer(m, id)!;
      const d = diff(o);
      const f = d.sections.find((s) => s.id === 'machine')!.lines.find((l) => l.key === 'focus')!;
      expect(f.tone).toBe('worse');
      expect(f.before!.value).toBeCloseTo(pct() * spare, 12);
      expect(f.after!.value).toBeCloseTo(pct() * (spare - nodeCost(m, id)), 12);
      // the lines the node adds stand next to it, already with the smaller Focus in them
      const lane = d.sections.find((s) => s.id === 'shooter')!;
      expect(lane.lines.length + lane.effects.length).toBeGreaterThan(0);
      const dmg = diffSheets(o.before, o.after).sections.find((s) => s.id === 'shooter')!.lines.find((l) => l.key === 'damage')!;
      if (id === T('shooter.volley.1')) {
        expect(dmg.tone).toBe('worse'); // the tier adds a target; each shot is a little weaker for the points spent
        expect(dmg.after!.value).toBeCloseTo(dmg.before!.value * (1 + pct() * (spare - nodeCost(m, id))) / (1 + pct() * spare), 9);
      } else expect(dmg.tone).toBe('better'); // a grade outweighs the points it costs
    }
    // a level below the cap adds a spare point
    const low = machine(g, 1, 10, [S('shooter', 1)]);
    const lv = diff(g.levelSheetOffer(low, 1)!);
    expect(lv.sections.find((s) => s.id === 'machine')!.lines.find((l) => l.key === 'focus')!.tone).toBe('better');
  });

  test('offers are honest about it: installing a second mastery takes the Focus line away', () => {
    const g = world(0);
    const m = machine(g, 0, 20, [S('shooter', 1)]);
    const gun = mod(g, m, 'shooter');
    const o = g.nodeSheetOffer(m, S('bombard', 0))!;
    const d = diff(o);
    const f = d.sections.find((s) => s.id === 'machine')!.lines.find((l) => l.key === 'focus')!;
    expect(f.tone).toBe('gone');
    expect(f.after).toBe(null);
    expect(d.sections.find((s) => s.id === 'bombard')!.tone).toBe('new');
    // the gun loses its Focus: the offer shows its damage going down next to the new mortar
    const dmg = d.sections.find((s) => s.id === 'shooter')!.lines.find((l) => l.key === 'damage')!;
    expect(dmg.tone).toBe('worse');
    expect(dmg.after!.value).toBeCloseTo(gun.s.dmg / (1 + pct() * m.pointsLeft), 9);
    expect(g.buyNode(m, S('bombard', 0))).toBe(true);
    expect(g.machineSheet(m)).toEqual(o.after);
    expect(gun.s.dmg).toBe(dmg.after!.value);
    // and taking the second mastery off again brings it back
    const back = diff(g.refundSheetOffer(m, S('bombard', 0))!);
    expect(back.sections.find((s) => s.id === 'machine')!.lines.find((l) => l.key === 'focus')!.tone).toBe('new');
    expect(back.sections.find((s) => s.id === 'bombard')!.tone).toBe('gone');
  });
});

// =====================================================================================================
// Offers
// =====================================================================================================
describe('offers', () => {
  test('levels: what buyLevel would buy now, and one level when the gold buys none; the purchase does what it showed', () => {
    const g = world(0);
    const m = machine(g, 0, 8, [S('shooter', 1)]);
    for (const count of [1, 5]) {
      const o = g.levelSheetOffer(m, count)!;
      expect(o.before).toBe(g.machineSheet(m));
      expect(line(o.after, 'machine', 'level')!.value).toBe(m.level + count);
      const d = diff(o);
      expect(d.sections.find((s) => s.id === 'machine')!.lines.find((l) => l.key === 'levelMul')!.tone).toBe('better');
      expect(d.sections.find((s) => s.id === 'shooter')!.lines.find((l) => l.key === 'damage')!.tone).toBe('better');
      expect(d.headline.find((l) => l.key === 'dps')!.tone).toBe('better');
      expect(g.buyLevel(m, count)).toBe(count);
      expect(g.machineSheet(m)).toEqual(o.after);
    }
    // a new slot shows as a slot
    const need = ITEM_RULES.slotsAtLevel.find((l) => l > m.level)!;
    const toSlot = g.levelSheetOffer(m, need - m.level)!;
    expect(toSlot.after.items.length).toBe(toSlot.before.items.length + 1);
    expect(diff(toSlot).slots.length).toBe(0); // an empty slot more: the slot lines say it
    expect(diff(toSlot).sections.find((s) => s.id === 'machine')!.lines.find((l) => l.key === 'slots')!.tone).toBe('better');
    // past the cap: overdrive levels, power without a point
    g.buyLevel(m, levelCap(0) - m.level);
    const od = diff(g.levelSheetOffer(m, 1)!);
    const ml = od.sections.find((s) => s.id === 'machine')!.lines;
    expect(ml.find((l) => l.key === 'overdrive')!.tone).toBe('better');
    expect(ml.find((l) => l.key === 'points')).toBeUndefined();
    // no gold: the offer still shows what the next level gives, and "max" means one level then
    poke(g).gold = 0;
    expect(g.levelQuote(m, 5).levels).toBe(0);
    for (const count of [1, 5, Infinity]) expect(line(g.levelSheetOffer(m, count)!.after, 'machine', 'level')!.value).toBe(m.level + 1);
    expect(g.gold).toBe(0);
  });

  test('refunds: what would go; null for a node that is not owned or that something hangs on', () => {
    const g = world(0);
    const m = machine(g, 0, 20, [T('shooter.volley.1'), S('rally', 0)]);
    expect(g.refundSheetOffer(m, T('shooter.volley.2'))).toBe(null);
    expect(canRefund(m, S('shooter', 1)).ok).toBe(false);
    expect(g.refundSheetOffer(m, S('shooter', 1))).toBe(null);
    for (const id of [T('shooter.volley.1'), S('rally', 0)]) {
      const o = g.refundSheetOffer(m, id)!;
      expect(o.before).toBe(g.machineSheet(m));
      expect(diff(o).changes).toBeGreaterThan(0);
      expect(g.refundNode(m, id)).toBe(true);
      expect(g.machineSheet(m)).toEqual(o.after);
    }
  });

  test('an owned node that others hang on: what it gave, shown without them', () => {
    const g = world(0);
    const m = machine(g, 0, 20, [T('shooter.volley.1'), T('shooter.longshot.1')]);
    const o = g.nodeSheetOffer(m, S('shooter', 1))!;
    // before: the gun at grade I without the tiers of column II; after: grade II, still without them
    expect(section(o.before, 'shooter')!.title).toBe(`${TREE.lane.shooter.title} I`);
    expect(section(o.after, 'shooter')!.title).toBe(`${TREE.lane.shooter.title} II`);
    for (const sh of [o.before, o.after]) expect(section(sh, 'shooter')!.effects.filter((e) => e.source === 'tier')).toEqual([]);
    expect(section(g.machineSheet(m), 'shooter')!.effects.filter((e) => e.source === 'tier').length).toBe(2);
  });

  test('cached until the board changes; a purchase, a level, an item or a new wave makes them new', () => {
    const g = world(0);
    const m = machine(g, 0, 12, [S('shooter', 1)]);
    const a = g.nodeSheetOffer(m, T('shooter.volley.1'))!;
    expect(g.nodeSheetOffer(m, T('shooter.volley.1'))).toBe(a);
    expect(g.levelSheetOffer(m, 1)).toBe(g.levelSheetOffer(m, 1));
    expect(g.itemSheetOffer(m, ITEMS[0].id)).toBe(g.itemSheetOffer(m, ITEMS[0].id));
    const sh = g.machineSheet(m);
    g.buyLevel(m, 1);
    expect(g.machineSheet(m)).not.toBe(sh);
    const b = g.nodeSheetOffer(m, T('shooter.volley.1'))!;
    expect(b).not.toBe(a);
    expect(line(b.before, 'machine', 'level')!.value).toBe(13);
    // another machine's purchase reaches this one's offers when it boosts it
    const sp = spots(g, 2.5).findIndex((p, i) => i > 0 && g.canBuild(p.c, p.r) && Math.hypot(p.c + 0.5 - m.x, p.r + 0.5 - m.y) <= 1.5);
    const cmd = machine(g, sp, 6, [S('rally', 0)]);
    const c = g.nodeSheetOffer(m, T('shooter.volley.1'))!;
    expect(c).not.toBe(b);
    expect(line(c.before, 'shooter', 'damage')!.value).toBeGreaterThan(line(b.before, 'shooter', 'damage')!.value);
    // ... and the hidden copy holds the whole board: the neighbour's boost is in `after` too
    expect(line(c.after, 'shooter', 'damage')!.value).toBeGreaterThan(line(b.after, 'shooter', 'damage')!.value);
    expect(mod(g, cmd, 'rally').s.buffDmg).toBeGreaterThan(0);
  });

  test('an offer costs about a millisecond on a full board, and nothing when asked again', () => {
    const g = world(1);
    const lanes: TowerId[] = ['shooter', 'bombard', 'snare', 'storm', 'marksman', 'plague', 'rally', 'treasury'];
    for (let k = 0; k < 24; k++) machine(g, k, 30, [S(lanes[k % 8], 3), S(lanes[(k + 3) % 8], 2)]);
    expect(g.towers.length).toBe(48);
    const m = g.machines[0];
    const bump = () => { (g as unknown as { rev: number }).rev++; };
    const time = (fn: () => unknown, n: number): number => { const t0 = performance.now(); for (let i = 0; i < n; i++) fn(); return (performance.now() - t0) / n; };
    time(() => { bump(); g.nodeSheetOffer(m, S('shooter', 4)); }, 20); // warm up
    const cold = time(() => { bump(); g.nodeSheetOffer(m, S('shooter', 4)); }, 40);
    const warm = time(() => g.nodeSheetOffer(m, S('shooter', 4)), 1000);
    expect(cold).toBeLessThan(25);   // measured about 1 ms on a desktop; the bound only catches a blow-up
    expect(warm).toBeLessThan(0.05);
  });
});

// =====================================================================================================
// The sandbox: sheets and offers for a page without a running game
// =====================================================================================================
describe('the sandbox', () => {
  test('builds a machine from a build and its items and answers the sheet and the offers; cached per build', () => {
    const fit = ITEMS.find((it) => it.kind === 'fit' && !it.mastery)!;
    const build: MachineBuild = { level: 24, worldAge: 1, nodes: [S('shooter', 0), S('shooter', 1), T('shooter.volley.1'), S('shooter', 2)] };
    const sb = sandbox(build, [fit.id]);
    expect(sandbox({ ...build, nodes: [...build.nodes] }, [fit.id])).toBe(sb); // the same build: the same sandbox
    expect(sandbox(build)).not.toBe(sb);
    expect(sb.machine).toMatchObject({ level: 24, worldAge: 1, legacy: false });
    expect([...sb.machine.nodes]).toEqual([...build.nodes]);
    expect(sb.machine.items[0]).toBe(fit.id);
    expect(sb.build).toMatchObject({ level: 24, worldAge: 1 });
    const sh = sb.sheet();
    expect(sh).toBe(sb.sheet());
    expect(sh.sections.map((s) => s.id)).toEqual(['machine', 'shooter', 'items', 'synergies']);
    expect(section(sh, 'items')!.effects.map((e) => e.id)).toEqual(['item:' + fit.id]);
    expect(line(sh, 'machine', 'level')!.value).toBe(24);
    // the same numbers as a machine built by hand in a game of that age
    const g = world(1);
    const m = machine(g, 0, 24, build.nodes);
    g.giveItem(fit.id); g.fitItem(m, fit.id);
    expect(g.machineSheet(m)).toEqual(sh);
    // offers: a node, a level, an item, a refund, taking the item off
    const o = sb.nodeOffer(T('shooter.volley.2'))!;
    expect(sb.nodeOffer(T('shooter.volley.2'))).toBe(o);
    expect(o.before).toBe(sh);
    expect(o).toEqual(g.nodeSheetOffer(m, T('shooter.volley.2'))!);
    expect(diff(sb.levelOffer(1)!).changes).toBeGreaterThan(0);
    expect(line(sb.levelOffer(5)!.after, 'machine', 'level')!.value).toBe(29);
    const other = ITEMS.find((it) => it.kind === 'fit' && !it.mastery && it.id !== fit.id)!;
    expect(diff(sb.itemOffer(other.id)!).changes).toBeGreaterThan(0);
    expect(diff(sb.refundOffer(T('shooter.volley.1'))!).changes).toBeGreaterThan(0);
    expect(diff(sb.takeOffOffer(0)!).changes).toBeGreaterThan(0);
    expect(sb.nodeOffer('tier:nothing' as NodeId)).toBe(null);
    // nothing of it moved the sandbox's machine
    expect(sb.sheet()).toBe(sh);
    expect([...sb.machine.nodes]).toEqual([...build.nodes]);
  });

  test('every example build of the design has a sheet, and every node an offer from it', () => {
    expect(PRESET_BUILDS.length).toBeGreaterThan(0);
    for (const p of PRESET_BUILDS) {
      expect(validate({ level: p.level, worldAge: p.worldAge, nodes: p.nodes }).ok).toBe(true);
      const sb = sandbox({ level: p.level, worldAge: p.worldAge, nodes: p.nodes });
      expect([...sb.machine.nodes]).toEqual([...p.nodes]);
      const sh = sb.sheet();
      expect(sh.headline.length).toBeGreaterThanOrEqual(3);
      const silent = TREE.list.filter((n) => { const o = sb.nodeOffer(n.id); return !o || diff(o).changes === 0; }).map((n) => n.id);
      expect(silent).toEqual([]);
    }
  });

  test('a build the rules do not allow is fitted first (the model\'s fit), never half-built', () => {
    const sb = sandbox({ level: 2, worldAge: 0, nodes: [S('shooter', 0), S('shooter', 1), S('shooter', 2), S('shooter', 3)] });
    expect(validate(sb.build).ok).toBe(true);
    expect([...sb.machine.nodes]).toEqual([...sb.build.nodes]);
    expect(sb.machine.nodes.length).toBeLessThan(4);
    expect(sb.sheet().sections.length).toBeGreaterThan(0);
  });
});

// =====================================================================================================
// In the middle of a fight
// =====================================================================================================
describe('offers during a wave', () => {
  test('with enemies on the board and weapons wound up, an offer still shows exactly what the purchase then does', () => {
    const g = world(1, 23);
    poke(g).lives = 1e9;
    const ms = [
      machine(g, 0, 30, [T('shooter.hailstorm.2'), S('rally', 1)]),          // Wind-Up beside its own Command
      machine(g, 1, 30, [T('rally.drums.3'), S('treasury', 2)]),             // Crescendo and a rig
      machine(g, 2, 30, [T('plague.flood.2'), S('snare', 1)]),               // pools on the lane, a cold field
      machine(g, 3, 30, [T('storm.static.2'), T('bombard.cluster.1')]),
    ];
    g.start();
    run(g, 8);
    expect(g.enemies.length).toBeGreaterThan(0);
    expect(g.towers.some((t) => (t as SimTower).dynRate > 1 || (t as SimTower).dynDmg > 1 || ((t as SimTower).dynDmgIn ?? 1) > 1)).toBe(true);
    const buys: [number, NodeId][] = [
      [0, T('shooter.hailstorm.3')], [0, S('rally', 2)], [1, T('rally.drums.4')], [1, T('treasury.mercenaries.1')],
      [2, T('plague.flood.3')], [2, T('snare.frost.1')], [3, T('bombard.cluster.2')], [3, T('bombard.cluster.3')],
    ];
    for (const [k, id] of buys) {
      const m = ms[k];
      for (const r of routeTo(m, id).nodes.slice(0, -1)) if (!g.buyNode(m, r)) throw new Error(`${r} refused: ${canBuy(m, r).reasons.map((x) => x.kind).join(', ')}`);
      run(g, 0.5);
      const before = state(g);
      const o = g.nodeSheetOffer(m, id)!;
      const lv = g.levelSheetOffer(m, 1)!;
      expect(state(g)).toBe(before);            // nothing moved: not the rng, not a cooldown, not a counter
      expect(o.before).toBe(g.machineSheet(m));
      expect(diff(o).changes).toBeGreaterThan(0);
      expect(g.buyNode(m, id)).toBe(true);
      expect(g.machineSheet(m)).toEqual(o.after);
      expect(line(lv.after, 'machine', 'level')!.value).toBe(m.level + 1);
    }
    // items and levels too
    const it = ITEMS.find((x) => x.kind === 'fit' && !x.mastery)!;
    const io = g.itemSheetOffer(ms[0], it.id)!;
    g.giveItem(it.id);
    expect(g.fitItem(ms[0], it.id)).toBe(true);
    expect(g.machineSheet(ms[0])).toEqual(io.after);
    const lo = g.levelSheetOffer(ms[2], 5)!;
    expect(g.buyLevel(ms[2], 5)).toBe(5);
    expect(g.machineSheet(ms[2])).toEqual(lo.after);
    run(g, 2);
    expect(g.over).toBe(false);
  });
});
