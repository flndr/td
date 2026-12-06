// Sharing in the page: copy to the clipboard (with fallbacks for viewers that block it), links with the code in
// the hash, loading pasted text, and remembering the last setup on this device. Browser only.
import { effect, signal } from '@preact/signals';
import * as E from './engine';
import { buildNote, decodeSetup, encodeSetup, findCode, firstVisitSetup, type BuildId } from './setup';

declare const __LAB_BUILD__: { commit: string; sim: string; time: string };
export const BUILD: BuildId & { time: string } = typeof __LAB_BUILD__ !== 'undefined' ? __LAB_BUILD__ : { commit: 'dev', sim: 'dev', time: '' };

/** A note shown under the header after loading (another build, adjusted towers). Empty = none. */
export const loadNote = signal('');

const STORE = 'aod-lab-setup-v2'; // machines (a v1 entry, family towers, is not read); the entry holds an AODLAB2 or AODLAB3 code
const SEEN = 'aod-lab-hint-seen';
/** The first visit's one-sentence explanation is shown (until dismissed or the first edit). */
export const firstVisit = signal(false);
export function dismissHint(): void {
  firstVisit.value = false;
  try { localStorage.setItem(SEEN, '1'); } catch { /* no storage */ }
}

/** Copies text: the clipboard API, else a selected text field and execCommand. False when both are refused. */
export async function copyText(text: string, area: HTMLTextAreaElement | null): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* blocked (sandboxed viewer, no permission): fall back */ }
  try {
    if (area) {
      area.value = text;
      area.focus();
      area.select();
      area.setSelectionRange(0, text.length);
      if (document.execCommand('copy')) return true;
    }
  } catch { /* refused */ }
  return false;
}

/** The page's own address with the code in the hash (works under sub-paths and on a local server). */
export function linkFor(s: Parameters<typeof encodeSetup>[0]): { ok: true; link: string } | { ok: false; error: string } {
  const { protocol, origin, pathname, search } = location;
  if (protocol !== 'http:' && protocol !== 'https:') return { ok: false, error: 'This page has no address that can be shared here (it runs inside a viewer). Use "Copy setup" instead: its code loads the same.' };
  const q = search.replace(/[?&]lab=[^&]*/g, '').replace(/^&/, '?');
  return { ok: true, link: origin + pathname + q + '#' + encodeSetup(s) };
}

/** Loads pasted text (whole copied text, code or link). Returns a sentence for the player. */
export function loadText(text: string): string {
  const d = decodeSetup(text);
  if (!d.ok) return d.error;
  E.applySetup(d.setup);
  E.playing.value = true;
  const note = [buildNote(d.setup.build, BUILD), ...d.notes].filter(Boolean).join(' ');
  loadNote.value = note;
  return 'Loaded' + (note ? ': ' + note : '.');
}

export function resetToDefault(): void {
  E.applySetup(firstVisitSetup());
  loadNote.value = '';
  try { localStorage.removeItem(STORE); } catch { /* no storage */ }
}

/** On start: a code in the address (hash or ?lab=) wins, else the last setup of this device. Then keep saving. */
export function initShare(): void {
  let loaded = false;
  try {
    const href = decodeURIComponent(location.href);
    if (findCode(href)) {
      const r = loadText(href);
      loaded = r.startsWith('Loaded');
      if (!loaded) loadNote.value = 'The link could not be loaded: ' + r;
      try { history.replaceState(null, '', location.pathname + location.search.replace(/[?&]lab=[^&]*/g, '')); } catch { /* viewer */ }
    }
  } catch { /* no location */ }
  if (!loaded) {
    try {
      const saved = localStorage.getItem(STORE);
      if (saved) {
        const d = decodeSetup(saved);
        if (d.ok) { E.applySetup(d.setup); loaded = true; loadNote.value = buildNote(d.setup.build, BUILD) ? 'Restored your last setup. ' + buildNote(d.setup.build, BUILD) : ''; }
      }
    } catch { /* no storage or a bad entry: start with the default */ }
  }
  if (!loaded) {
    E.applySetup(firstVisitSetup());
    let seen = false;
    try { seen = !!localStorage.getItem(SEEN); } catch { /* no storage */ }
    firstVisit.value = !seen;
  }
  window.addEventListener('hashchange', () => { if (findCode(location.hash)) loadText(location.hash); });
  effect(() => {
    const code = encodeSetup({ source: E.source.value, lanes: E.configs.value, meta: E.meta.value, build: BUILD });
    try { localStorage.setItem(STORE, code); } catch { /* full or blocked */ }
  });
}
