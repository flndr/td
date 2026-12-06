// UI, machine mode: the pure part of the shell's machine controller (src/ui/machines/logic.ts), its port to the
// simulation's sheets and items (port.ts), the machine fields of the permanent save and of the run record.
// Played against a real Game on the mastery clock: nothing here re-implements a rule of the tree.
import { afterEach, describe, expect, test } from 'bun:test';
import { Game } from '../src/game';
import { CLOCK_MASTERY } from '../src/data/ages';
import type { Machine, TowerId } from '../src/types';
import type { NodeId } from '../src/mastery/contract';
import { spineId } from '../src/mastery/contract';
import { MASTERY_RULES, PRESET_BUILDS } from '../src/mastery/data/rules';
import { TREE, buyable, validate } from '../src/mastery/model';
import {
  cleanNodes, codeOf, emptyRunMachines, laneTitle, levelRound, machineName, mainLanes, noteBoard, pairName, planFromCode, planLanes, planLeft,
  planRound, planStep, presetPlans, presetRef, readRunMachines, resolvePlan, runsLine, savedPlans, savedRef, spendAlong, starterPreset, suggestStep,
  type MachineGame,
} from '../src/ui/machines/logic';
import { makePort } from '../src/ui/machines/port';
import { load, loadRun, saveRun, clearRun, MAX_SAVED_BUILDS } from '../src/save';
import { endedRunEntry, abandonedRunEntry } from '../src/ui/runRecord';
import { appendRun, readRuns } from '../src/site/shared/runs';

class MemStorage {
  m = new Map<string, string>();
  getItem(k: string): string | null { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string): void { this.m.set(k, String(v)); }
  removeItem(k: string): void { this.m.delete(k); }
}
const G = globalThis as unknown as { window?: { localStorage: MemStorage }; localStorage?: MemStorage };
afterEach(() => { delete G.window; delete G.localStorage; });

function game(gold = 1e7): Game {
  const g = new Game({ seed: 7, clock: CLOCK_MASTERY });
  (g as unknown as { gold: number }).gold = gold;
  return g;
}
const mg = (g: Game): MachineGame => g as unknown as MachineGame;
/** Free building tiles of a board. */
function free(g: Game, n: number): [number, number][] {
  const out: [number, number][] = [];
  for (let r = 0; r < 14 && out.length < n; r++) for (let c = 0; c < 10 && out.length < n; c++) if (g.canBuild(c, r)) out.push([c, r]);
  return out;
}
function place(g: Game, i = 0): Machine {
  const [c, r] = free(g, i + 1)[i];
  return g.buildMachine(c, r)!;
}
const buy = (g: Game, m: Machine, ...nodes: NodeId[]): void => { for (const n of nodes) expect(g.buyNode(m, n)).toBe(true); };

describe('names', () => {
  test('a machine is called Machine when empty, by its lane with one mastery, by its pair with two', () => {
    const g = game();
    const m = place(g);
    expect(machineName(m)).toBe(MASTERY_RULES.machine.name);
    expect(runsLine(m)).toBe('Nothing installed yet');
    g.buyLevel(m, 9);
    buy(g, m, spineId('shooter', 0));
    expect(machineName(m)).toBe('Gun');
    buy(g, m, spineId('storm', 0));
    expect(machineName(m)).toBe(pairName('shooter', 'storm'));
    expect(pairName('storm', 'shooter')).toBe(pairName('shooter', 'storm')); // order does not matter
    expect(pairName('shooter', 'storm').length).toBeGreaterThan(0);
    expect(runsLine(m)).toContain('Gun I');
  });
  test('lane titles are the tree\'s', () => {
    for (const l of TREE.lanes) expect(laneTitle(l.id)).toBe(l.title);
  });
});

describe('builds to follow', () => {
  test('the presets are read from the design at run time; the starter is the smallest of them', () => {
    const plans = presetPlans();
    expect(plans.length).toBe(PRESET_BUILDS.length);
    const s = starterPreset();
    expect(s).not.toBeNull();
    for (const p of PRESET_BUILDS) expect(s!.level).toBeLessThanOrEqual(p.level);
    expect(resolvePlan(presetRef(s!.id), [])!.nodes).toEqual([...s!.nodes]);
    expect(resolvePlan('none', [])).toBeNull();
    expect(resolvePlan('preset:no-such-build', [])).toBeNull();
    expect(resolvePlan('', [])).toBeNull();
  });
  test('saved builds are checked against the tree: unknown nodes and repeats are dropped', () => {
    const nodes = ['spine:shooter:0', 'spine:shooter:0', 'spine:nonsense:0', 'tier:shooter.volley.1'];
    expect(cleanNodes(nodes)).toEqual(['spine:shooter:0', 'tier:shooter.volley.1'] as NodeId[]);
    const plans = savedPlans([{ id: 'a', name: 'Mine', nodes }, { id: 'b', name: 'Broken', nodes: ['x'] }]);
    expect(plans.length).toBe(1);
    expect(plans[0].ref).toBe(savedRef('a'));
    expect(resolvePlan(savedRef('a'), [{ id: 'a', name: 'Mine', nodes }])!.name).toBe('Mine');
  });
  test('a copied code is a plan with every node the machine owns, whatever today\'s age and level', () => {
    const g = game();
    const m = place(g);
    g.buyLevel(m, 11);
    const p = starterPreset()!;
    const got = spendAlong(mg(g), m, p.nodes);
    expect(got.length).toBeGreaterThan(2);
    const r = planFromCode('look at this: ' + codeOf(m));
    expect(r.ok).toBe(true);
    if (r.ok) expect([...r.plan.nodes].sort()).toEqual([...m.nodes].sort());
    // a code written at level 60 in the last age keeps every node when it is read in the first age
    const big = PRESET_BUILDS.reduce((a, b) => (b.nodes.length > a.nodes.length ? b : a));
    const code = codeOf({ level: big.level, worldAge: big.worldAge, nodes: big.nodes });
    const r2 = planFromCode(code);
    expect(r2.ok).toBe(true);
    if (r2.ok) expect(r2.plan.nodes.length).toBe(big.nodes.length);
    expect(planFromCode('no code here').ok).toBe(false);
    expect(planLanes(big.nodes).length).toBeGreaterThan(0);
  });
});

describe('the next node', () => {
  test('a followed build: the first node it can buy now, else the one it saves up for; none when done', () => {
    const g = game();
    const m = place(g);
    const p = starterPreset()!;
    let st = planStep(p.nodes, m);
    expect(st && st.state).toBe('buy');
    expect(buyable(m, st!.node)).toBe(true);
    buy(g, m, st!.node);
    st = planStep(p.nodes, m);
    expect(st && st.state).toBe('saving'); // level 1: its one point is spent
    expect(st!.cost).toBeGreaterThan(m.pointsLeft);
    g.buyLevel(m, 30);
    const got = spendAlong(mg(g), m, p.nodes);
    expect(got.length).toBeGreaterThan(0);
    expect(validate(m).ok).toBe(true);
    // everything of the plan that the Industrial Age opens is bought: what is left needs a later age or nothing
    const left = planStep(p.nodes, m);
    if (planLeft(p.nodes, m) === 0) expect(left).toBeNull();
    else expect(left === null || left.state === 'saving' || left.state === 'buy').toBe(true);
  });
  test('without a build: the next core grade of the main lane, then its tiers; nothing for an empty machine', () => {
    const g = game();
    const m = place(g);
    expect(suggestStep(m)).toBeNull();
    g.buyLevel(m, 5);
    buy(g, m, spineId('bombard', 0));
    const s1 = suggestStep(m)!;
    expect(s1.node).toBe(spineId('bombard', 1));
    expect(s1.kind).toBe('suggest');
    expect(s1.reason).toContain('Mortar');
    buy(g, m, spineId('bombard', 1), spineId('bombard', 2));
    const s2 = suggestStep(m)!;
    expect(TREE.nodes[s2.node].kind).toBe('tier'); // grade IV is the Modern Age's: a tier comes next
    expect(TREE.nodes[s2.node].lane).toBe('bombard');
    // it never suggests a second mastery: that is the player's decision
    for (let i = 0; i < 40; i++) {
      const s = suggestStep(m);
      if (!s) break;
      expect(TREE.nodes[s.node].lane).toBe('bombard');
      if (s.state !== 'buy') { g.buyLevel(m, 1); continue; }
      buy(g, m, s.node);
    }
    expect(m.modules.length).toBe(1);
  });
});

describe('Level all', () => {
  test('one round: every machine buys one level, cheapest first, until the gold runs out; builds are followed', () => {
    const g = game(1e6);
    const a = place(g, 0), b = place(g, 1), c = place(g, 2);
    g.buyLevel(a, 6); g.buyLevel(b, 2);
    const p = starterPreset()!;
    const plan = (m: Machine): readonly NodeId[] | null => (m === c ? null : p.nodes);
    const before = [a.level, b.level, c.level];
    const r = levelRound(mg(g), g.machines, plan);
    expect(r.levels).toBe(3);
    expect([a.level, b.level, c.level]).toEqual(before.map((l) => l + 1));
    expect(a.nodes.length).toBeGreaterThan(0);  // followed its build
    expect(c.nodes.length).toBe(0);             // no build: it keeps its points
    expect(c.pointsLeft).toBe(c.level);
    // with gold for one level only, the cheapest machine gets it
    const cheapest = [a, b, c].map((m) => ({ m, cost: g.levelQuote(m, 0).cost })).sort((x, y) => x.cost - y.cost)[0];
    (g as unknown as { gold: number }).gold = cheapest.cost;
    const round = planRound(mg(g), g.machines);
    expect(round.buys.length).toBe(1);
    expect(round.buys[0].m).toBe(cheapest.m);
    expect(round.cost).toBe(cheapest.cost);
    const lv = cheapest.m.level;
    expect(levelRound(mg(g), g.machines, plan).levels).toBe(1);
    expect(cheapest.m.level).toBe(lv + 1);
    expect(levelRound(mg(g), g.machines, plan).levels).toBe(0); // no gold left: nothing happens
  });
});

describe('the run\'s machine figures', () => {
  test('machines built are counted by the caller; the top level only rises; main lanes by the most machines at once', () => {
    const g = game();
    const a = place(g, 0), b = place(g, 1);
    g.buyLevel(a, 4); g.buyLevel(b, 9);
    buy(g, a, spineId('shooter', 0)); buy(g, b, spineId('shooter', 0));
    let r = noteBoard({ ...emptyRunMachines(), built: 2 }, g.machines);
    expect(r.topLevel).toBe(10);
    expect(r.lanes.shooter).toBe(2);
    g.sellMachine(b);
    const c = place(g, 1);
    buy(g, c, spineId('marksman', 0));
    r = noteBoard({ ...r, built: 3 }, g.machines);
    expect(r.topLevel).toBe(10);             // the sold machine's level stays the run's top
    expect(r.lanes.shooter).toBe(2);         // two at once, earlier
    expect(mainLanes(r)).toEqual(['shooter', 'marksman'] as TowerId[]);
    expect(readRunMachines(JSON.parse(JSON.stringify(r)))).toEqual(r);
    expect(readRunMachines({ built: -3, topLevel: 'x', lanes: { nope: 4, shooter: 2.9 } })).toEqual({ built: 0, topLevel: 0, lanes: { shooter: 2 } });
  });
  test('the run record carries machines built, the highest level and the main lanes to the leaderboard\'s list', () => {
    const s = new MemStorage(); G.window = { localStorage: s }; G.localStorage = s;
    expect(appendRun(endedRunEntry({ wave: 64, world: 4, tech: 0, kills: 4000, playTime: 900, shards: 77, lost: true, machines: 9, topLevel: 31, lanes: ['storm', 'snare'] }))).toBe(true);
    expect(appendRun(abandonedRunEntry({ wave: 12, maxWorld: 3, playTime: 100, machines: 3, topLevel: 8, lanes: ['shooter'] }, 5))).toBe(true);
    expect(appendRun(endedRunEntry({ wave: 5, world: 0, tech: 1, kills: 10, playTime: 30, shards: 0, lost: false }))).toBe(true); // the tower game: no machine fields
    const runs = readRuns();
    expect(runs[0]).toMatchObject({ wave: 64, world: 4, machines: 9, topLevel: 31, lanes: ['storm', 'snare'], end: 'lost' });
    expect(runs[1]).toMatchObject({ wave: 12, machines: 3, topLevel: 8, lanes: ['shooter'], end: 'abandoned' });
    expect(runs[2].machines).toBeUndefined();
    expect(runs[2].lanes).toBeUndefined();
  });
});

describe('the port to the simulation\'s sheets and items', () => {
  test('it serves the simulation\'s own sheet and item calls when the game has them', () => {
    const g = game();
    const m = place(g);
    g.buyLevel(m, 9);
    buy(g, m, spineId('shooter', 0));
    const port = makePort(g);
    expect(port.realSheets).toBe(typeof g.machineSheet === 'function');
    const sheet = port.sheet(m);
    expect(sheet.headline.length).toBeGreaterThan(0);
    expect(sheet.sections.some((s) => s.mastery === 'shooter')).toBe(true);
    expect(port.slots(m).length).toBe(sheet.items.length);
    const offer = port.nodeOffer(m, spineId('shooter', 1));
    expect(offer).not.toBeNull();
    expect(port.levelOffer(m, 1)).not.toBeNull();
    // the first machine at level 10 brings an epic pick: three items, one is taken into the stash and fitted
    if (port.picksWaiting() > 0) {
      const cards = port.choices();
      expect(cards.length).toBe(3);
      expect(port.pick(cards[0].id)).toBe(true);
      if (cards[0].kind === 'fit') {
        expect(port.stash()).toContain(cards[0].id);
        const chk = port.canFit(m, cards[0].id);
        expect(chk.ok).toBe(true);
        expect(port.itemOffer(m, cards[0].id)).not.toBeNull();
        expect(port.fit(m, cards[0].id)).toBe(true);
        expect(port.slots(m)).toContain(cards[0].id);
        expect(port.stash()).not.toContain(cards[0].id);
        const slot = port.slots(m).indexOf(cards[0].id);
        expect(port.takeOff(m, slot)).toBe(true);
        expect(port.stash()).toContain(cards[0].id);
      }
    }
  });
  test('without the simulation\'s calls the stand-in keeps the flows going: perks as items, a stash, slots', () => {
    const g = game();
    const m = place(g);
    g.buyLevel(m, 3);
    buy(g, m, spineId('shooter', 0));
    // a game without the sheet and item members (an older simulation)
    const old = new Proxy(g, { get: (t, k) => (['machineSheet', 'nodeSheetOffer', 'refundSheetOffer', 'levelSheetOffer', 'itemSheetOffer', 'takeOffSheetOffer', 'itemChoices', 'takeItem', 'fitItem', 'fitQuote', 'takeOffItem', 'takeOffQuote', 'useItem', 'stash', 'itemPicks'].includes(String(k)) ? undefined : Reflect.get(t, k, t)), has: (t, k) => Reflect.has(t, k) }) as unknown as Game;
    const port = makePort(old);
    expect(port.realSheets).toBe(false);
    expect(port.realItems).toBe(false);
    const sheet = port.sheet(m);
    expect(sheet.sections.some((s) => s.mastery === 'shooter' && s.lines.some((l) => l.key === 'damage'))).toBe(true);
    const o = port.nodeOffer(m, spineId('shooter', 1))!;
    const dmg = (sh: typeof sheet): number => sh.sections.find((s) => s.mastery === 'shooter')!.lines.find((l) => l.key === 'damage')!.value;
    expect(dmg(o.after)).toBeGreaterThan(dmg(o.before));
    expect(port.slots(m).length).toBeGreaterThanOrEqual(1);
    expect(port.stash().length).toBe(0);
    const state = port.exportState();
    port.importState(JSON.parse(JSON.stringify(state)), g.machines);
    expect(port.stash().length).toBe(0);
  });
});

describe('the permanent save: machine fields', () => {
  test('saved builds, the default build and the tree setting load; junk is dropped', () => {
    const s = new MemStorage(); G.window = { localStorage: s };
    const builds = [
      { id: 'b1', name: '  Thumper  ', nodes: ['spine:bombard:0', 'spine:bombard:1', '<script>'] },
      { id: 'b1', name: 'Twin', nodes: ['spine:shooter:0'] },                 // the same id again
      { id: 'b2', name: '', nodes: ['spine:shooter:0'] },                     // no name
      { id: 'b3', name: 'Empty', nodes: [] },
      'nonsense',
      ...Array.from({ length: 30 }, (_, i) => ({ id: 'x' + i, name: 'B' + i, nodes: ['spine:shooter:0'] })),
    ];
    s.setItem('age-of-defense.save.v1', JSON.stringify({ best: 3, shards: 9, builds, defaultBuild: 'saved:b1', treePause: false, bestM: 44, bestAgeM: 9 }));
    const d = load();
    expect(d.builds.length).toBe(MAX_SAVED_BUILDS);
    expect(d.builds[0]).toEqual({ id: 'b1', name: 'Thumper', nodes: ['spine:bombard:0', 'spine:bombard:1'] });
    expect(d.defaultBuild).toBe('saved:b1');
    expect(d.treePause).toBe(false);
    expect(d.bestM).toBe(44);
    expect(d.bestAgeM).toBe(5);
    expect(d.best).toBe(3); // the tower game's record stays its own
    s.setItem('age-of-defense.save.v1', JSON.stringify({ defaultBuild: 'javascript:alert(1)' }));
    const e = load();
    expect(e.defaultBuild).toBe('');
    expect(e.treePause).toBe(true);
    expect(e.builds).toEqual([]);
  });
  test('the two games keep their run in progress under their own keys', () => {
    const s = new MemStorage(); G.window = { localStorage: s };
    expect(saveRun({ snap: { v: 2 }, wave: 7, playTime: 60, maxWorld: 1, savedAt: 1 })).toBe(true);
    expect(saveRun({ snap: { v: 2, machines: [] }, wave: 12, playTime: 90, maxWorld: 3, savedAt: 2, m: { follow: [] }, stale: true }, 'machines')).toBe(true);
    expect(loadRun()!.wave).toBe(7);
    expect(loadRun()!.m).toBeUndefined();
    const m = loadRun('machines')!;
    expect(m.wave).toBe(12);
    expect(m.stale).toBe(true);
    expect(m.m).toEqual({ follow: [] });
    clearRun('machines');
    expect(loadRun('machines')).toBeNull();
    expect(loadRun()!.wave).toBe(7);
  });
});
