// One word, one meaning: the words the seventh gun, the Plasma, brought or reuses (concept/docs/next/PLASMA_PREVIEW.md,
// "Words", and the lead's brief of 13 December 2026). What each word means is the book's sentence; where the word is
// used is read from the data (every name of a path, node, mechanic and pairing of the weapons and the elements), so
// the list follows the game.
import { ELEMENT_IDS, PATHS, WEAPON_IDS } from '../contract';
import { ELEMENTS, PAIRS, WEAPONS } from '../data';

/** Every name a player can read in the weapons', pairings' and elements' data, once each, in data order. */
export function gameNames(): string[] {
  const out = new Set<string>();
  const add = (s: string | undefined): void => { if (s) out.add(s); };
  for (const w of WEAPON_IDS) {
    const d = WEAPONS[w];
    if (!d) continue;
    for (const p of PATHS[w]) { add(p.name); add(p.keystoneName); }
    for (const n of [...(d.primary ?? []), ...(d.secondary?.nodes ?? [])]) add(n.name);
    for (const m of [...(d.mechanics ?? []), ...(d.secondary?.mechanics ?? [])]) add(m.name);
  }
  for (const p of Object.values(PAIRS)) {
    if (!p) continue;
    add(p.name);
    for (const n of p.nodes ?? []) add(n.name);
    for (const m of p.mechanics ?? []) add(m.name);
  }
  for (const e of ELEMENT_IDS) {
    const d = ELEMENTS[e];
    if (!d) continue;
    for (const n of d.nodes ?? []) add(n.name);
    for (const m of d.mechanics ?? []) add(m.name);
  }
  return [...out];
}

export interface Word {
  word: string;
  /** What it means, everywhere in the game. */
  means: string;
  /** Names that use it are found by this. */
  find: RegExp;
}

export const WORDS: Word[] = [
  { word: 'Shot', means: 'What the Plasma fires: a medium shot of energy that flies to where its target will be. "Bolt" stays the Arc\'s word.', find: /^Plasma (Shot|Fan)$/ },
  { word: 'Disrupted', means: 'New, and one meaning only: a shield that cannot regrow for a while. The synergies named Disruptor are built on it: each keeps a broken shield down longer.', find: /\bDisrupt/ },
  { word: 'Lance', means: 'A straight, concentrated strike. The Plasma Lance is its newest use, in the same meaning as the lances before it.', find: /\bLance\b/ },
  { word: 'Field', means: 'An area on the ground that keeps working for a while, as Electricity\'s fields do. Plasma fields lie under their target.', find: /\bField\b/ },
  { word: 'Storm', means: 'Many strikes at once. The Plasma Storm is a fan of small shots.', find: /storm\b/i },
  { word: 'Blast', means: 'Damage around an impact, as the Cannon\'s and the Missile Launcher\'s. The Storm\'s small blasts and the Shield Blast reuse it.', find: /\bBlasts?\b/ },
  { word: 'Heavy', means: 'Fewer, harder hits: Heavy Plasma, the path to the Lance, means what the other Heavy paths mean. The Lance fires a "heavy shot".', find: /^Heavy\b/ },
  { word: 'Overcharge', means: 'The Beam\'s alone. The Plasma never uses it.', find: /Overcharge/ },
];

/** The names in the game that use a word (at most `max`). */
export const usesOf = (w: Word, names: string[] = gameNames(), max = 12): string[] => names.filter((n) => w.find.test(n)).slice(0, max);
