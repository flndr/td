// Combination catalogue: the page's state. The catalogue itself is built once from the design data; what the
// owner does (which pair is open, which mastery is picked, the search word, the machine's frame, the stars)
// lives in signals. Stars are kept in localStorage when the viewer has one; without it they last for the visit.
import { computed, signal } from '@preact/signals';
import { FAMILY_ABILITIES } from '../data/abilities';
import { MACHINE_ART } from '../mastery/art';
import { MASTERY_RULES } from '../mastery/data/rules';
import { PAIRS, SYNERGIES } from '../mastery/data/synergies';
import { buildCatalogue, picksOf, picksText, searchPairs, wordsOf, type Catalogue, type PairView } from './model';

const colours: Record<string, string | undefined> = {};
for (const m of MASTERY_RULES.laneOrder) colours[m] = FAMILY_ABILITIES[m]?.roleColour;

export const CAT: Catalogue = buildCatalogue(MASTERY_RULES, SYNERGIES, PAIRS, colours);

/** The machine's frames, as the art has them, with the name of the age each belongs to ('Industrial'). */
export const FRAMES: readonly { id: string; label: string; frame: string }[] = MACHINE_ART.frames.map((id, i) => {
  const age = MASTERY_RULES.worldAges.find((a) => a.id === id) ?? MASTERY_RULES.worldAges[i];
  return { id, label: (age?.name ?? id).replace(/\s+Age$/i, ''), frame: age?.frame ?? '' };
});

export const wide = signal(false);
/** The open pair (its key), or null. */
export const openKey = signal<string | null>(null);
/** The mastery picked on the rail or the diagonal, or null for all. */
export const lane = signal<string | null>(null);
export const query = signal('');
export const frame = signal(0);
export const toast = signal<{ text: string; n: number } | null>(null);
/** The picks text shown for copying by hand when the clipboard is not allowed. */
export const manualCopy = signal<string | null>(null);

const STORE = 'aod-combinations-v1';
function loadStars(): ReadonlySet<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? 'null') as unknown;
    if (Array.isArray(raw)) return new Set(raw.filter((s): s is string => typeof s === 'string'));
  } catch { /* no storage in this viewer, or not ours */ }
  return new Set();
}
export const stars = signal<ReadonlySet<string>>(loadStars());
export function toggleStar(id: string): void {
  const next = new Set(stars.value);
  if (!next.delete(id)) next.add(id);
  stars.value = next;
  try { localStorage.setItem(STORE, JSON.stringify([...next])); } catch { /* blocked or full: the stars last for this visit */ }
}

export const openPair = computed<PairView | null>(() => (openKey.value ? CAT.byKey.get(openKey.value) ?? null : null));
export const words = computed(() => wordsOf(query.value));
export const hits = computed(() => searchPairs(CAT, query.value));
export const hitKeys = computed(() => new Set(hits.value.map((h) => h.pair.key)));
export const picks = computed(() => picksOf(CAT, stars.value));
export const pickCount = computed(() => picks.value.pairs.length + picks.value.ideas.length);

let toastN = 0;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function say(text: string): void {
  toast.value = { text, n: ++toastN };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.value = null; }, 2600);
}

function legacyCopy(text: string): boolean {
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;font-size:16px';
    document.body.appendChild(ta);
    ta.focus(); ta.select(); ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch { return false; }
}

/** Puts the picks on the clipboard; where the viewer does not allow that, shows the text to copy by hand. */
export async function copyPicks(): Promise<void> {
  const { pairs, ideas } = picks.value;
  if (!pairs.length && !ideas.length) { say('Nothing starred yet: tap a star on a pair or an idea'); return; }
  const text = picksText(CAT, stars.value);
  let ok = false;
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); ok = true; }
  } catch { ok = false; }
  if (!ok) ok = legacyCopy(text);
  if (ok) {
    const parts = [pairs.length ? `${pairs.length} ${pairs.length === 1 ? 'pair' : 'pairs'}` : '', ideas.length ? `${ideas.length} ${ideas.length === 1 ? 'idea' : 'ideas'}` : ''].filter(Boolean);
    say(`Copied ${parts.join(' and ')}: paste it into the chat`);
  } else manualCopy.value = text;
}
