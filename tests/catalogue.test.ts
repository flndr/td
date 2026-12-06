// Combination catalogue (src/catalogue/model.ts): the 28 pairs from the lane order, what a pair shows while the
// data is still being written (a name and no nodes, nodes and no name, nothing), the grouping by mastery, the word
// search and the plain text of the owner's picks. The rule tests run on fixed data; the last block runs on the
// shipped data, whatever state the designers have left it in.
import { describe, expect, test } from 'bun:test';
import { FAMILY_ABILITIES } from '../src/data/abilities';
import { synergyId, type Grade, type MasteryId, type PairDef, type SynergyDef } from '../src/mastery/contract';
import { MASTERY_RULES } from '../src/mastery/data/rules';
import { PAIRS, SYNERGIES } from '../src/mastery/data/synergies';
import {
  buildCatalogue, groupByMastery, ideaStar, markParts, pairKey, pairStar, pairsOf, partnerIn, partnersOf, picksOf, picksText,
  roman, searchPairs, snippet, tint, wordsOf,
} from '../src/catalogue/model';

const ORDER = MASTERY_RULES.laneOrder;
const syn = (a: MasteryId, b: MasteryId, rank: 1 | 2 | 3, column: Grade, name: string, rule = 'A rule.'): SynergyDef => ({
  id: synergyId(a, b, rank), a, b, rank, column, name, line: `${name} line.`, rule, numbers: {},
});
const SYN: SynergyDef[] = [
  // written out of order on purpose
  syn('snare', 'bombard', 3, 5, 'Glacier Shell', 'Every 5th shell freezes everything in its blast for 2 s.'),
  syn('snare', 'bombard', 1, 1, 'Rime Shells'),
  syn('snare', 'bombard', 2, 3, 'Cold Front'),
  syn('shooter', 'storm', 1, 1, 'Live Rounds', 'Hits charge enemies so lightning jumps to them.'),
  syn('shooter', 'storm', 2, 3, 'Charge Feed'),
  syn('rally', 'marksman', 1, 1, 'Spotter Link'),
];
const DEFS: PairDef[] = [
  { a: 'snare', b: 'bombard', name: 'Permafrost Battery', line: 'Shells that freeze where they land.', fantasy: 'White craters. Everything in them stands still.',
    ideas: ['Shells leave an ice field for 3 s.', '  Frozen enemies shatter for area damage. ', ''], favourite: true },
  { a: 'treasury', b: 'snare', name: 'Cold Storage', line: 'Frozen enemies pay more.', fantasy: 'A. B.' },   // a name, no nodes yet
  { a: 'marksman', b: 'rally', name: 'Overwatch', line: 'One shot, called in.', fantasy: 'A. B.', ideas: ['The lance marks its target for everyone.'] }, // wrong way round
];
const COLOURS: Record<string, string> = {};
for (const m of ORDER) COLOURS[m] = FAMILY_ABILITIES[m].roleColour;
const CAT = buildCatalogue(MASTERY_RULES, SYN, DEFS, COLOURS);
const title = (m: MasteryId): string => MASTERY_RULES.lanes[m].title;

describe('pairs from the lane order', () => {
  test('eight lanes give 28 pairs, each once, first lane first', () => {
    const pairs = pairsOf(ORDER);
    expect(pairs.length).toBe(28);
    expect(new Set(pairs.map(([a, b]) => `${a}+${b}`)).size).toBe(28);
    for (const [a, b] of pairs) expect(ORDER.indexOf(a)).toBeLessThan(ORDER.indexOf(b));
    expect(pairs[0]).toEqual([ORDER[0] as MasteryId, ORDER[1] as MasteryId]);
    expect(pairs[27]).toEqual([ORDER[6] as MasteryId, ORDER[7] as MasteryId]);
    expect(pairsOf(['x']).length).toBe(0);
    expect(pairsOf(['x', 'y', 'z']).length).toBe(3);
  });
  test('a key puts the two lanes in lane order, whichever way they are given', () => {
    expect(pairKey(ORDER, 'bombard', 'snare')).toBe('snare+bombard');
    expect(pairKey(ORDER, 'snare', 'bombard')).toBe('snare+bombard');
    expect(pairKey(ORDER, 'snare', 'snare')).toBeNull();
    expect(pairKey(ORDER, 'snare', 'nothing')).toBeNull();
  });
  test('the catalogue has all 28, keyed and indexed in lane order', () => {
    expect(CAT.total).toBe(28);
    expect(CAT.pairs.map((p) => p.key)).toEqual(pairsOf(ORDER).map(([a, b]) => `${a}+${b}`));
    CAT.pairs.forEach((p, i) => { expect(p.index).toBe(i); expect(CAT.byKey.get(p.key)).toBe(p); expect(p.a.index).toBeLessThan(p.b.index); });
    expect(CAT.lanes.map((l) => l.id)).toEqual([...ORDER]);
    expect(CAT.lanes.map((l) => l.title)).toEqual(ORDER.map(title));
    for (const l of CAT.lanes) expect(l.colour).toBe(FAMILY_ABILITIES[l.id].roleColour);
  });
});

describe('what a pair shows while the catalogue is being written', () => {
  test('a written pair: its name, its texts, its nodes by rank with grade, age and cost', () => {
    const p = CAT.byKey.get('snare+bombard')!;
    expect(p.status).toBe('written');
    expect(p.named).toBe(true);
    expect(p.title).toBe('Permafrost Battery');
    expect(p.lanes).toBe(`${title('snare')} + ${title('bombard')}`);
    expect(p.favourite).toBe(true);
    expect(p.nodes.map((n) => n.rank)).toEqual([1, 2, 3]);
    expect(p.nodes.map((n) => n.name)).toEqual(['Rime Shells', 'Cold Front', 'Glacier Shell']);
    expect(p.nodes.map((n) => n.grade)).toEqual(['II', 'IV', 'VI']);
    expect(p.nodes.map((n) => n.cost)).toEqual([...MASTERY_RULES.cost.synergy]);
    expect(p.points).toBe(MASTERY_RULES.cost.synergy.reduce((a, b) => a + b, 0));
    expect(p.nodes.map((n) => n.age)).toEqual([1, 3, 5].map((c) => MASTERY_RULES.worldAges[MASTERY_RULES.gradeAge[c] as number]!.name));
    expect(p.ideas).toEqual(['Shells leave an ice field for 3 s.', 'Frozen enemies shatter for area damage.']); // trimmed, blanks dropped
  });
  test('nodes without a PairDef: a first draft, titled with the two lane names', () => {
    const p = CAT.byKey.get('shooter+storm')!;
    expect(p.status).toBe('draft');
    expect(p.named).toBe(false);
    expect(p.title).toBe(`${title('shooter')} + ${title('storm')}`);
    expect(p.nodes.length).toBe(2);
    expect(p.line).toBe('');
    expect(p.ideas).toEqual([]);
  });
  test('a PairDef without nodes is written, with no nodes; one given the wrong way round still lands on its pair', () => {
    const cold = CAT.byKey.get('treasury+snare')!;
    expect(cold.status).toBe('written');
    expect(cold.nodes).toEqual([]);
    expect(cold.points).toBe(0);
    const watch = CAT.byKey.get('rally+marksman')!;
    expect(watch.title).toBe('Overwatch');
    expect(watch.a.id).toBe('rally');
    expect(watch.nodes.length).toBe(1);
  });
  test('a pair with nothing is being designed', () => {
    const p = CAT.byKey.get('plague+marksman')!;
    expect(p.status).toBe('empty');
    expect(p.title).toBe(`${title('plague')} + ${title('marksman')}`);
    expect(p.nodes).toEqual([]);
  });
  test('counts and favourites', () => {
    expect(CAT.written).toBe(3);
    expect(CAT.drafts).toBe(1);
    expect(CAT.empty).toBe(24);
    expect(CAT.written + CAT.drafts + CAT.empty).toBe(CAT.total);
    expect(CAT.favourites.map((p) => p.key)).toEqual(['snare+bombard']);
  });
  test('data that names no pair is left out, and an empty catalogue still has its 28 cells', () => {
    const odd = buildCatalogue(MASTERY_RULES, [{ ...syn('snare', 'bombard', 1, 1, 'X'), a: 'snare', b: 'snare' }], [{ a: 'bombard', b: 'bombard', name: 'Y', line: '', fantasy: '' }], {});
    expect(odd.total).toBe(28);
    expect(odd.empty).toBe(28);
    expect(odd.written).toBe(0);
    expect(odd.favourites).toEqual([]);
    expect(odd.lanes.every((l) => /^#/.test(l.colour))).toBe(true); // a lane without a colour gets the neutral one
  });
});

describe('grouping by mastery', () => {
  test('every mastery has its seven partners in lane order, so each pair stands under both its lanes', () => {
    const groups = groupByMastery(CAT);
    expect(groups.map((g) => g.lane.id)).toEqual([...ORDER]);
    const seen = new Map<string, number>();
    for (const g of groups) {
      expect(g.pairs.length).toBe(7);
      expect(g.pairs.map((p) => partnerIn(p, g.lane.id).id)).toEqual(ORDER.filter((m) => m !== g.lane.id));
      for (const p of g.pairs) seen.set(p.key, (seen.get(p.key) ?? 0) + 1);
    }
    expect(seen.size).toBe(28);
    expect([...seen.values()].every((n) => n === 2)).toBe(true);
  });
  test('what can I do with Cryo', () => {
    const cryo = partnersOf(CAT, 'snare');
    expect(cryo.length).toBe(7);
    expect(cryo.every((p) => p.a.id === 'snare' || p.b.id === 'snare')).toBe(true);
    expect(cryo.map((p) => partnerIn(p, 'snare').title)).toEqual(ORDER.filter((m) => m !== 'snare').map(title));
    expect(partnersOf(CAT, 'nothing')).toEqual([]);
  });
});

describe('search', () => {
  test('no word: everything', () => {
    expect(searchPairs(CAT, '   ').length).toBe(28);
    expect(wordsOf('  Freeze   GOLD ')).toEqual(['freeze', 'gold']);
  });
  test('names, lines, lanes, rules and ideas are searched, case does not matter', () => {
    expect(searchPairs(CAT, 'PERMAFROST').map((h) => h.pair.key)).toEqual(['snare+bombard']);
    expect(searchPairs(CAT, 'pay more').map((h) => h.pair.key)).toEqual(['treasury+snare']);
    expect(searchPairs(CAT, 'lightning').map((h) => h.pair.key)).toEqual(['shooter+storm']);       // a node's rule
    expect(searchPairs(CAT, 'shatter').map((h) => h.pair.key)).toEqual(['snare+bombard']);         // an idea
    expect(searchPairs(CAT, title('snare')).length).toBe(7);                                      // a lane's name: its seven pairs
    expect(searchPairs(CAT, 'zzzz')).toEqual([]);
  });
  test('every word must occur, anywhere in the pair', () => {
    expect(searchPairs(CAT, 'permafrost shatter').map((h) => h.pair.key)).toEqual(['snare+bombard']);
    expect(searchPairs(CAT, 'permafrost lightning')).toEqual([]);
  });
  test('a match the card does not show comes with the place and the words around it', () => {
    const rule = searchPairs(CAT, 'freezes')[0]!;
    expect(rule.where).toBe('III Glacier Shell');
    expect(rule.text).toContain('freezes');
    const idea = searchPairs(CAT, 'shatter')[0]!;
    expect(idea.where).toBe('Idea');
    expect(idea.text).toBe('Frozen enemies shatter for area damage.');
    const shown = searchPairs(CAT, 'permafrost')[0]!;
    expect(shown.where).toBe('');
    expect(shown.text).toBe('');
  });
  test('snippet and marking', () => {
    const long = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen';
    const s = snippet(long, ['twelve'], 40);
    expect(s).toContain('twelve');
    expect(s.length).toBeLessThan(50);
    expect(s.startsWith('… ')).toBe(true);
    expect(snippet('short text', ['text'], 40)).toBe('short text');
    expect(markParts('Cold Front', ['front'])).toEqual([{ text: 'Cold ', hit: false }, { text: 'Front', hit: true }]);
    expect(markParts('Cold Front', [])).toEqual([{ text: 'Cold Front', hit: false }]);
    expect(markParts('aXbXc', ['x']).map((p) => p.text).join('')).toBe('aXbXc');
  });
});

describe('the picks text', () => {
  const stars = [
    ideaStar('snare+bombard', 'Frozen enemies shatter for area damage.'),
    pairStar('shooter+storm'),
    pairStar('snare+bombard'),
    pairStar('plague+marksman'),
    ideaStar('rally+marksman', 'The lance marks its target for everyone.'),
    ideaStar('snare+bombard', 'Shells leave an ice field for 3 s.'),
    ideaStar('snare+bombard', 'An idea that was reworded since.'),
    pairStar('no+pair'), 'junk', 'i|broken',
  ];
  test('pairs and ideas in catalogue order, stars that mean nothing dropped', () => {
    const picks = picksOf(CAT, stars);
    expect(picks.pairs.map((p) => p.key)).toEqual(['shooter+storm', 'snare+bombard', 'plague+marksman']);
    expect(picks.ideas.map((i) => `${i.pair.key}: ${i.text}`)).toEqual([
      'rally+marksman: The lance marks its target for everyone.',
      'snare+bombard: Shells leave an ice field for 3 s.',
      'snare+bombard: Frozen enemies shatter for area damage.',
      'snare+bombard: An idea that was reworded since.',
    ]);
    expect(picksOf(CAT, [...stars, ...stars]).pairs.length).toBe(3);
  });
  test('a short plain text: pair names first, then the starred ideas under their pair', () => {
    const G = title('shooter'), A = title('storm'), C = title('snare'), M = title('bombard'), Ch = title('plague'), L = title('marksman'), Co = title('rally');
    expect(picksText(CAT, stars)).toBe([
      'Age of Defense, combinations: my picks',
      '',
      'Pairs I like (3):',
      `- ${G} + ${A} (no name yet)`,
      `- ${C} + ${M}: Permafrost Battery`,
      `- ${Ch} + ${L} (being designed)`,
      '',
      'Ideas I like (4):',
      `${Co} + ${L} (Overwatch):`,
      '- The lance marks its target for everyone.',
      `${C} + ${M} (Permafrost Battery):`,
      '- Shells leave an ice field for 3 s.',
      '- Frozen enemies shatter for area damage.',
      '- An idea that was reworded since.',
    ].join('\n'));
  });
  test('only pairs, only ideas, nothing', () => {
    expect(picksText(CAT, [pairStar('snare+bombard')])).toBe(`Age of Defense, combinations: my picks\n\nPairs I like (1):\n- ${title('snare')} + ${title('bombard')}: Permafrost Battery`);
    expect(picksText(CAT, [ideaStar('snare+bombard', 'X')])).toBe(`Age of Defense, combinations: my picks\n\nIdeas I like (1):\n${title('snare')} + ${title('bombard')} (Permafrost Battery):\n- X`);
    expect(picksText(CAT, [])).toBe('Age of Defense, combinations: my picks\n\nNothing starred yet.');
    expect(picksText(CAT, []).includes('—')).toBe(false);
  });
  test('an idea with a bar in it keeps its text', () => {
    const picks = picksOf(CAT, [ideaStar('snare+bombard', 'slow | freeze | shatter')]);
    expect(picks.ideas[0]!.text).toBe('slow | freeze | shatter');
  });
});

describe('small helpers', () => {
  test('roman numerals for ranks and grades', () => {
    expect([1, 2, 3, 4, 5, 6].map(roman)).toEqual(['I', 'II', 'III', 'IV', 'V', 'VI']);
    expect(roman(42)).toBe('42');
  });
  test('tint', () => {
    expect(tint('#FFD23F', 0.5)).toBe('rgba(255, 210, 63, 0.5)');
    expect(tint('red', 0.5)).toBe('red');
  });
});

describe('the shipped data, whatever state it is in', () => {
  const colours: Record<string, string> = {};
  for (const m of ORDER) colours[m] = FAMILY_ABILITIES[m].roleColour;
  const live = buildCatalogue(MASTERY_RULES, SYNERGIES, PAIRS, colours);
  test('28 pairs, every one written, a draft or empty; nothing in the data falls outside them', () => {
    expect(live.total).toBe(28);
    expect(live.written + live.drafts + live.empty).toBe(28);
    expect(live.pairs.reduce((n, p) => n + p.nodes.length, 0)).toBe(SYNERGIES.filter((s) => pairKey(ORDER, s.a, s.b)).length);
    expect(live.written).toBe(new Set(PAIRS.map((d) => pairKey(ORDER, d.a, d.b)).filter(Boolean)).size);
    for (const p of live.pairs) {
      expect(p.title.length).toBeGreaterThan(0);
      for (const n of p.nodes) { expect(n.cost).toBeGreaterThan(0); expect(n.grade.length).toBeGreaterThan(0); }
    }
  });
  test('the picks text of everything starred names every pair once', () => {
    const all = live.pairs.flatMap((p) => [pairStar(p.key), ...p.ideas.map((t) => ideaStar(p.key, t))]);
    const text = picksText(live, all);
    expect(text.split('\n').filter((l) => l.startsWith('- ')).length).toBe(28 + live.pairs.reduce((n, p) => n + new Set(p.ideas).size, 0));
    expect(picksOf(live, all).pairs.length).toBe(28);
  });
});

describe('the site build: a pair opens in the tree', () => {
  test('every pair of the catalogue has a tree link with a code the tree loads', async () => {
    const { CAT } = await import('../src/catalogue/store');
    const { TREE, decode } = await import('../src/mastery/model');
    for (const p of CAT.pairs) {
      const info = TREE.pair[p.key];
      expect(info).toBeDefined();
      const { pairTrial, encode } = await import('../src/mastery/model');
      const href = `../tree/#${encode(pairTrial(info!))}`;
      expect(decode(href.split('#')[1]!).ok).toBe(true);
    }
  });
});
