// Combination catalogue: the pure part. From the design data (MASTERY_RULES, SYNERGIES, PAIRS) it builds what the
// page shows: the eight lanes, the 28 pairs in lane order with whatever is written for each so far, the grouping
// by mastery, the word search and the plain text of the owner's picks. No DOM, no storage: tests/catalogue.test.ts
// runs it on fixed data and on the shipped data.
// The data is being written while the page exists, so nothing here trusts it: a pair may have a name and no nodes,
// nodes and no name, fewer than three nodes, or nothing at all.
import type { Grade, MasteryId, MasteryRules, PairDef, SynergyDef } from '../mastery/contract';

/** written = the pair has its PairDef (a name); draft = nodes only (the first design); empty = nothing yet. */
export type PairStatus = 'written' | 'draft' | 'empty';

export interface LaneView { id: MasteryId; index: number; title: string; installs: string; colour: string }
export interface NodeView {
  id: string; rank: number; column: Grade;
  grade: string;                // the column as shown: I..VI
  age: string;                  // the world age that column opens in
  name: string; line: string; rule: string;
  cost: number;                 // points, from cost.synergy by rank
}
export interface PairView {
  key: string;                  // `${a.id}+${b.id}`, a before b in lane order
  index: number;                // 0..27, lane order
  a: LaneView; b: LaneView;
  status: PairStatus;
  named: boolean;               // has a hybrid name of its own
  title: string;                // the hybrid's name, or the two lane names
  lanes: string;                // 'Cryo + Mortar'
  line: string; fantasy: string;
  nodes: readonly NodeView[];   // by rank
  points: number;               // what the nodes cost together
  ideas: readonly string[];
  favourite: boolean;
  /** Everything searchable, lower case. */
  hay: string;
}
export interface Catalogue {
  lanes: readonly LaneView[];
  pairs: readonly PairView[];
  byKey: ReadonlyMap<string, PairView>;
  total: number; written: number; drafts: number; empty: number;
  favourites: readonly PairView[];
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
export const roman = (n: number): string => ROMAN[n - 1] ?? String(n);

/** Every pair of the lane order, each once, first lane first: 8 lanes give 28. */
export function pairsOf<T>(order: readonly T[]): [T, T][] {
  const out: [T, T][] = [];
  for (let i = 0; i < order.length; i++) for (let j = i + 1; j < order.length; j++) out.push([order[i] as T, order[j] as T]);
  return out;
}

/** A pair's key with its two lanes in lane order, whichever way round they are given; null when it is no pair. */
export function pairKey(order: readonly string[], x: string, y: string): string | null {
  const i = order.indexOf(x), j = order.indexOf(y);
  if (i < 0 || j < 0 || i === j) return null;
  return i < j ? `${x}+${y}` : `${y}+${x}`;
}

const FALLBACK_COLOUR = '#a6b0c5';

export function buildCatalogue(
  rules: MasteryRules, synergies: readonly SynergyDef[], pairDefs: readonly PairDef[],
  colours: Readonly<Record<string, string | undefined>>,
): Catalogue {
  const order = rules.laneOrder;
  const lanes: LaneView[] = order.map((id, index) => ({
    id, index, title: rules.lanes[id]?.title ?? id, installs: rules.lanes[id]?.installs ?? '', colour: colours[id] ?? FALLBACK_COLOUR,
  }));
  const laneOf = new Map(lanes.map((l) => [l.id as string, l]));

  const defs = new Map<string, PairDef>();
  for (const d of pairDefs) {
    const k = pairKey(order, d.a, d.b);
    if (k && !defs.has(k)) defs.set(k, d);
  }
  const nodes = new Map<string, NodeView[]>();
  for (const s of synergies) {
    const k = pairKey(order, s.a, s.b);
    if (!k) continue;
    const list = nodes.get(k) ?? [];
    list.push({
      id: s.id, rank: s.rank, column: s.column, grade: roman(s.column + 1),
      age: rules.worldAges[rules.gradeAge[s.column] ?? 0]?.name ?? '',
      name: s.name, line: s.line, rule: s.rule, cost: rules.cost.synergy[s.rank - 1] ?? 0,
    });
    nodes.set(k, list);
  }

  const pairs: PairView[] = pairsOf(order).map(([x, y], index) => {
    const a = laneOf.get(x) as LaneView, b = laneOf.get(y) as LaneView;
    const key = `${a.id}+${b.id}`;
    const def = defs.get(key);
    const ns = (nodes.get(key) ?? []).slice().sort((p, q) => p.rank - q.rank || p.column - q.column);
    const lanesText = `${a.title} + ${b.title}`;
    const name = def?.name?.trim() ?? '';
    const ideas = (def?.ideas ?? []).map((t) => t.trim()).filter(Boolean);
    const line = def?.line?.trim() ?? '', fantasy = def?.fantasy?.trim() ?? '';
    return {
      key, index, a, b,
      status: def ? 'written' : ns.length ? 'draft' : 'empty',
      named: !!name, title: name || lanesText, lanes: lanesText, line, fantasy,
      nodes: ns, points: ns.reduce((n, v) => n + v.cost, 0), ideas, favourite: !!def?.favourite,
      hay: [name, lanesText, line, fantasy, ...ns.flatMap((n) => [n.name, n.line, n.rule]), ...ideas].join('\n').toLowerCase(),
    };
  });
  const count = (s: PairStatus): number => pairs.filter((p) => p.status === s).length;
  return {
    lanes, pairs, byKey: new Map(pairs.map((p) => [p.key, p])),
    total: pairs.length, written: count('written'), drafts: count('draft'), empty: count('empty'),
    favourites: pairs.filter((p) => p.favourite),
  };
}

/** The other lane of a pair. */
export const partnerIn = (p: PairView, m: string): LaneView => (p.a.id === m ? p.b : p.a);

/** A mastery's partners in lane order: seven for eight lanes. */
export function partnersOf(cat: Catalogue, m: string): PairView[] {
  return cat.pairs.filter((p) => p.a.id === m || p.b.id === m).sort((p, q) => partnerIn(p, m).index - partnerIn(q, m).index);
}

export interface MasteryGroup { lane: LaneView; pairs: readonly PairView[] }
/** The full list by mastery: every lane with all its partners, so each pair stands under both of its lanes. */
export function groupByMastery(cat: Catalogue): MasteryGroup[] {
  return cat.lanes.map((lane) => ({ lane, pairs: partnersOf(cat, lane.id) }));
}

/* ---------- search ---------- */
export const wordsOf = (query: string): string[] => query.toLowerCase().split(/\s+/).filter(Boolean);

export interface Hit { pair: PairView; where: string; text: string }
/** Pairs in which every word of the query occurs somewhere (names, lines, the fantasy, node rules, ideas).
 *  `where` and `text` name the first place a word was found outside what a list card shows anyway
 *  (its title, its lanes and its line); both are empty when the card itself shows the match. */
export function searchPairs(cat: Catalogue, query: string): Hit[] {
  const words = wordsOf(query);
  if (!words.length) return cat.pairs.map((pair) => ({ pair, where: '', text: '' }));
  const out: Hit[] = [];
  for (const pair of cat.pairs) {
    if (!words.every((w) => pair.hay.includes(w))) continue;
    const shown = `${pair.title}\n${pair.lanes}\n${pair.line}`.toLowerCase();
    const hidden = words.filter((w) => !shown.includes(w));
    let where = '', text = '';
    if (hidden.length) {
      const has = (t: string): boolean => hidden.some((w) => t.toLowerCase().includes(w));
      const places: [string, string][] = [
        ['', pair.fantasy],
        ...pair.nodes.flatMap((n): [string, string][] => [[`${roman(n.rank)} ${n.name}`, n.name], [`${roman(n.rank)} ${n.name}`, n.line], [`${roman(n.rank)} ${n.name}`, n.rule]]),
        ...pair.ideas.map((t): [string, string] => ['Idea', t]),
      ];
      const found = places.find(([, t]) => has(t));
      if (found) { where = found[0]; text = snippet(found[1], hidden, 96); }
    }
    out.push({ pair, where, text });
  }
  return out;
}

/** A piece of `text` about `width` characters long around the first of `words` found in it, cut at word ends. */
export function snippet(text: string, words: readonly string[], width: number): string {
  if (text.length <= width) return text;
  const low = text.toLowerCase();
  let at = -1;
  for (const w of words) { const i = low.indexOf(w); if (i >= 0 && (at < 0 || i < at)) at = i; }
  if (at < 0) at = 0;
  let from = Math.max(0, at - Math.floor(width / 3));
  let to = Math.min(text.length, from + width);
  from = Math.max(0, to - width);
  if (from > 0) { const sp = text.indexOf(' ', from); if (sp >= 0 && sp < at) from = sp + 1; }
  if (to < text.length) { const sp = text.lastIndexOf(' ', to); if (sp > at) to = sp; }
  return (from > 0 ? '… ' : '') + text.slice(from, to).trim() + (to < text.length ? ' …' : '');
}

/** `text` cut into pieces, the ones that are one of `words` flagged, for marking matches. */
export function markParts(text: string, words: readonly string[]): { text: string; hit: boolean }[] {
  const ws = words.filter(Boolean);
  if (!ws.length || !text) return [{ text, hit: false }];
  const low = text.toLowerCase();
  const parts: { text: string; hit: boolean }[] = [];
  let i = 0;
  while (i < text.length) {
    let at = -1, len = 0;
    for (const w of ws) { const j = low.indexOf(w, i); if (j >= 0 && (at < 0 || j < at || (j === at && w.length > len))) { at = j; len = w.length; } }
    if (at < 0) break;
    if (at > i) parts.push({ text: text.slice(i, at), hit: false });
    parts.push({ text: text.slice(at, at + len), hit: true });
    i = at + len;
  }
  if (i < text.length) parts.push({ text: text.slice(i), hit: false });
  return parts;
}

/* ---------- the owner's picks ---------- */
// A star is a string: 'p|<pair key>' for a pair, 'i|<pair key>|<the idea's text>' for an idea. Ideas are keyed by
// their text, not their place in the list, because the lists are still being written.
export const pairStar = (key: string): string => `p|${key}`;
export const ideaStar = (key: string, idea: string): string => `i|${key}|${idea.trim()}`;

export interface Picks { pairs: PairView[]; ideas: { pair: PairView; text: string }[] }
/** The stars that still mean something in this catalogue, in catalogue order. */
export function picksOf(cat: Catalogue, stars: Iterable<string>): Picks {
  const pairs: PairView[] = [];
  const ideas: { pair: PairView; text: string; at: number }[] = [];
  for (const s of new Set(stars)) {
    if (s.startsWith('p|')) {
      const p = cat.byKey.get(s.slice(2));
      if (p) pairs.push(p);
    } else if (s.startsWith('i|')) {
      const cut = s.indexOf('|', 2);
      if (cut < 0) continue;
      const p = cat.byKey.get(s.slice(2, cut));
      const text = s.slice(cut + 1);
      if (!p || !text) continue;
      const at = p.ideas.indexOf(text);
      ideas.push({ pair: p, text, at: at < 0 ? Number.MAX_SAFE_INTEGER : at }); // an idea reworded since keeps its old words
    }
  }
  pairs.sort((p, q) => p.index - q.index);
  ideas.sort((p, q) => p.pair.index - q.pair.index || p.at - q.at || p.text.localeCompare(q.text));
  return { pairs, ideas: ideas.map(({ pair, text }) => ({ pair, text })) };
}

const pairLabel = (p: PairView): string =>
  p.named ? `${p.lanes}: ${p.title}` : `${p.lanes} (${p.status === 'empty' ? 'being designed' : 'no name yet'})`;

/** The picks as a short plain text to paste into a chat. */
export function picksText(cat: Catalogue, stars: Iterable<string>): string {
  const { pairs, ideas } = picksOf(cat, stars);
  const out: string[] = ['Age of Defense, combinations: my picks'];
  if (!pairs.length && !ideas.length) { out.push('', 'Nothing starred yet.'); return out.join('\n'); }
  if (pairs.length) {
    out.push('', `Pairs I like (${pairs.length}):`);
    for (const p of pairs) out.push(`- ${pairLabel(p)}`);
  }
  if (ideas.length) {
    out.push('', `Ideas I like (${ideas.length}):`);
    let last = '';
    for (const { pair, text } of ideas) {
      if (pair.key !== last) { out.push(`${pair.named ? `${pair.lanes} (${pair.title})` : pair.lanes}:`); last = pair.key; }
      out.push(`- ${text}`);
    }
  }
  return out.join('\n');
}

/** '#rrggbb' as rgba(); anything else comes back as it is. */
export function tint(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1] as string, 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
