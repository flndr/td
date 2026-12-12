// The player policies of the balancing framework (src/rpg/balance/policy, concept/docs/balance/POLICIES.md):
// every policy plays a short game legally on the game's fight, the same seed plays the same game, a build sequence
// is followed exactly, and an impossible sequence is refused with a clear reason.
import { describe, expect, test } from 'bun:test';
import { createFight } from '../src/rpg/sim';
import { MAX_TOWERS } from '../src/rpg/sim/rules';
import { node } from '../src/rpg/model';
import { attachPolicy } from '../src/rpg/balance/policy/attach';
import { getPolicy, policyIds, STORED_SEQUENCES } from '../src/rpg/balance/policy/policies';
import { playGame } from '../src/rpg/balance/policy/play';
import { loadSequence, parseItem } from '../src/rpg/balance/policy/sequence';
import { DECISION_TICKS, POLICY_IDS, type GameSummary, type PlayerPolicy } from '../src/rpg/balance/policy/types';

const SHORT = 8;
const games = new Map<string, GameSummary>();
const game = (id: string, seed = 1) => {
  const k = `${id}/${seed}`;
  if (!games.has(k)) games.set(k, playGame(getPolicy(id), seed, { maxWave: SHORT, log: true }));
  return games.get(k)!;
};

describe('the policies', () => {
  test('the eight of the brief are there, and the stored sequences', () => {
    for (const id of POLICY_IDS) expect(policyIds()).toContain(id);
    expect(policyIds()).toContain('script:tall-railgun');
    expect(policyIds()).toContain('script:wide-gunners');
    for (const id of policyIds()) {
      const p = getPolicy(id);
      expect(p.description.length).toBeGreaterThan(20);
      expect(p.doesNot.length).toBeGreaterThan(20);
    }
    expect(() => getPolicy('nobody')).toThrow(/no policy 'nobody'/);
  });

  test('every policy plays a short game by the rules', () => {
    for (const id of policyIds()) {
      const s = game(id);
      expect(s.stuck).toEqual([]);
      expect(s.wave).toBeGreaterThanOrEqual(SHORT - 1);
      expect(s.towers.length).toBeGreaterThan(0);
      expect(s.towers.length).toBeLessThanOrEqual(MAX_TOWERS);
      // only the player's commands, and gold only from the game: what it spent is what the log says it paid
      for (const c of s.log) expect(['place', 'train', 'buy', 'pickSecondary', 'pickElement', 'setTargeting', 'callWave', 'respec']).toContain(c.cmd);
      expect(s.gold.placing + s.gold.training).toBeLessThanOrEqual(s.gold.start + s.gold.earned);
      expect(s.gold.left).toBeGreaterThanOrEqual(0);
      const towerGold = s.towers.reduce((a, t) => a + t.spent, 0);
      expect(Math.abs(towerGold - (s.gold.placing + s.gold.training))).toBeLessThanOrEqual(s.towers.length);
      // the rules of the build: an element only from level 14 on a tower with a form
      for (const t of s.towers) {
        expect(t.level).toBeLessThanOrEqual(40);
        if (t.element) { expect(t.form).not.toBeNull(); expect(t.level).toBeGreaterThanOrEqual(14); }
        if (t.secondary) expect(t.level).toBeGreaterThanOrEqual(8);
      }
    }
  });

  test('they differ from each other in what they build', () => {
    const weapons = (id: string) => new Set(game(id).towers.map((t) => t.weapon));
    for (const w of weapons('swarm')) expect(['cannon', 'arc', 'missile', 'gunner']).toContain(w);
    for (const t of game('heavy').towers) expect(['railgun', 'beam', 'gunner', 'missile', 'cannon']).toContain(t.weapon);
    expect(game('specialist').towers.length).toBeLessThanOrEqual(3);
    expect(game('generalist').towers.length).toBeGreaterThan(game('specialist').towers.length);
    expect(weapons('generalist').size).toBeGreaterThanOrEqual(4);
    expect(game('economy').gold.left).toBeGreaterThan(game('generalist').gold.left);
    expect(game('heavy').towers.find((t) => t.weapon === 'railgun')?.targeting).toBe('armoured');
  });

  test('the same seed plays the same game; the generalist draws its weapon order from the seed', () => {
    const a = playGame(getPolicy('generalist'), 3, { maxWave: 6, log: true });
    const b = playGame(getPolicy('generalist'), 3, { maxWave: 6, log: true });
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    const orders = new Set([1, 2, 3, 4].map((seed) => game('generalist', seed).towers.slice(0, 3).map((t) => t.weapon).join(',')));
    expect(orders.size).toBeGreaterThan(1);
  });

  test('a policy cannot reach the test controls or the loop', () => {
    const cheat: PlayerPolicy = {
      id: 'cheat', description: 'tries to add gold to itself', doesNot: 'play fair',
      start: () => ({ act: (f) => { (f as unknown as { addGold(g: number): void }).addGold(1e6); } }),
    };
    const f = createFight({ seed: 1 });
    expect(() => attachPolicy(cheat, f, { seed: 1 }).act()).toThrow(/may not use addGold/);
    const stepper: PlayerPolicy = { ...cheat, start: () => ({ act: (v) => { (v as unknown as { step(): void }).step(); } }) };
    expect(() => attachPolicy(stepper, createFight({ seed: 1 }), { seed: 1 }).act()).toThrow(/may not use step/);
    expect(f.gold).toBe(250);
    expect(DECISION_TICKS).toBe(30);
  });
});

describe('build sequences', () => {
  test('the stored sequences are valid', () => {
    for (const [id, json] of Object.entries(STORED_SEQUENCES)) {
      const r = loadSequence(json);
      if (!r.ok) throw new Error(`${id}: ${JSON.stringify(r.issues)}`);
    }
  });

  test('the reference follows its sequence exactly', () => {
    const s = game('reference');
    const r = loadSequence(STORED_SEQUENCES.reference);
    if (!r.ok) throw new Error('invalid');
    const seq = r.sequence;
    // the steps: the places in order on their tiles, nothing placed that the steps do not name
    const places = s.log.filter((c) => c.cmd === 'place' && c.ok);
    const want = seq.source.steps.filter((x) => 'place' in x) as { place: string; at: [number, number] }[];
    expect(places.length).toBeGreaterThan(1);
    places.forEach((c, i) => {
      expect(c.args[0]).toBe(seq.towers[want[i].place].weapon);
      expect([c.args[1], c.args[2]]).toEqual(want[i].at);
    });
    // a step waits for its wave: tower C is placed at wave 4 at the earliest
    const iC = want.findIndex((x) => x.place === 'C');
    if (places[iC]) expect(places[iC].wave).toBeGreaterThanOrEqual(4);
    // each tower's points: the buys are the start of its list, rank by rank, in order
    places.forEach((c, i) => {
      const name = want[i].place;
      const plan = seq.towers[name];
      const ranks: string[] = [];
      const have: Record<string, number> = {};
      for (const item of plan.points) {
        const it = parseItem(item);
        if (typeof it === 'string' || 'secondary' in it) continue;
        const to = it.rank ?? node(it.node)!.ranks.length;
        for (let r = have[it.node] ?? 0; r < to; r++) ranks.push(it.node);
        have[it.node] = Math.max(have[it.node] ?? 0, to);
      }
      const bought = s.log.filter((x) => x.cmd === 'buy' && x.ok && x.tower === c.tower && !String(x.args[1]).startsWith('e:')).map((x) => x.args[1]);
      expect(bought.length).toBeGreaterThan(0);
      expect(bought).toEqual(ranks.slice(0, bought.length));
    });
    // nothing it was not told to do: no respec, no second weapon it was not given, every command accepted
    expect(s.log.every((c) => c.ok)).toBe(true);
    expect(s.log.some((c) => c.cmd === 'respec')).toBe(false);
  });

  test('an impossible sequence is refused with the place and the reason', () => {
    const base = { format: 'bfg-build-sequence', version: 1, id: 'bad', description: 'a sequence that cannot be played' };
    const r = loadSequence({
      ...base,
      colour: 'red',
      towers: {
        A: { weapon: 'gunner', points: ['p:gunner/spin-up', 'p:gunner/gatling'] },
        B: { weapon: 'cannon', points: ['p:cannon/speed@11'] },
        C: { weapon: 'railgun', points: ['p:railgun/power@5'], element: 'frost' },
        D: { weapon: 'arc', points: ['secondary:gunner', 'secondary:cannon'] },
        E: { weapon: 'beam', points: ['p:beam/power', 'p:beam/speed', 'p:beam/reach', 'p:beam/spread', 'p:beam/focused-laser'] },
      },
      steps: [
        { place: 'A', at: [2, 2] },
        { train: 'B', to: 5 },
        { place: 'B', at: [6, 4] },
        { place: 'C', at: [6, 4] },
        { place: 'D', at: 'best', wave: -1 },
        { target: 'A', mode: 'thickest' },
        { place: 'Z', at: 'best' },
      ],
    });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    const by = (path: string) => r.issues.filter((i) => i.path === path).map((i) => i.reason).join(' | ');
    expect(by('colour')).toMatch(/unknown field/);
    expect(by('towers.A.points[0]')).toMatch(/cannot buy p:gunner\/spin-up.*Needs Gatling/);
    expect(by('towers.B.points[0]')).toMatch(/rank of p:cannon\/speed is 1 to 10/);
    expect(by('towers.C.element')).toMatch(/Needs a form first/);
    expect(by('towers.D.points[1]')).toMatch(/second weapon/);
    expect(by('towers.E.points[4]')).toMatch(/Costs 3 points \(you have 0\)/);
    expect(by('towers.E')).toMatch(/never placed/);
    expect(by('steps[0].at')).toMatch(/lane or scenery/);
    expect(by('steps[1].train')).toMatch(/not placed by an earlier step/);
    expect(by('steps[3].at')).toMatch(/taken by an earlier step/);
    expect(by('steps[4].wave')).toMatch(/wave number/);
    expect(by('steps[5].mode')).toMatch(/gunner aims with/);
    expect(by('steps[6].place')).toMatch(/no tower 'Z'/);
    // a wrong build key names the key
    const k = loadSequence({ ...base, towers: { A: { weapon: 'gunner', build: 'gunner/spec/nothing' } }, steps: [{ place: 'A', at: 'best' }] });
    expect(k.ok).toBe(false);
    if (!k.ok) expect(k.issues[0]).toEqual({ path: 'towers.A.build', reason: expect.stringMatching(/no form 'nothing'/) });
  });
});
