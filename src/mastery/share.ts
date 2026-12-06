// Sharing a machine: the build as a short code (model.encode) in the page's hash, a text that names the lanes and
// their counts, copying with fallbacks for viewers that block the clipboard, loading a pasted code or link, and
// remembering the last machine on this device. Browser only.
import { effect } from '@preact/signals';
import { ITEMS } from './data/items';
import { PRESET_BUILDS } from './data/rules';
import { TREE, ageName, coreCount, decode, encode, lanesOf, levelCap, machineName, numeral, overdriveAt, pointsAt, pointsSpent, type MachineBuild } from './model';
import { build, firstPreset, playing, presetId, quickBuy, replaceBuild, say, showHintOnce, showPreset } from './store';

const STORE = 'aod-mastery-v1';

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

/** The page's own address with the code in the hash, or null where the page has no address worth sharing. */
export function linkFor(code: string): string | null {
  try {
    const { protocol, origin, pathname, search } = location;
    if (protocol !== 'http:' && protocol !== 'https:') return null;
    return origin + pathname + search + '#' + code;
  } catch { return null; }
}

/** The build in words: level, age, each lane with its grade and tier counts, the synergies, then code and link. */
export function buildText(b: MachineBuild): string {
  const own = new Set<string>(b.nodes);
  const sp = pointsSpent(b);
  const have = pointsAt(b.level, b.worldAge);
  const od = overdriveAt(b.level, b.worldAge);
  const preset = PRESET_BUILDS.find((p) => p.id === presetId.value && p.nodes.length === b.nodes.length);
  const lines: string[] = [];
  lines.push(`Age of Defense, machine: ${machineName(b)}${preset ? ` (preset "${preset.name}")` : ''}`);
  lines.push(`Level ${b.level} in the ${ageName(b.worldAge)}${od ? ` (${od} overdrive)` : ''}: ${sp.total} of ${have} points spent`);
  for (const m of lanesOf(b)) {
    const l = TREE.lane[m];
    const grade = coreCount(b, l.id);
    const paths = l.paths.map((p) => ({ name: p.name, n: p.tiers.filter((t) => own.has(t.id)).length })).filter((p) => p.n);
    const tiers = paths.reduce((s, p) => s + p.n, 0);
    lines.push(`${l.title}: Core ${numeral(grade - 1)}${tiers ? `, ${tiers} tier ${tiers === 1 ? 'node' : 'nodes'} (${paths.map((p) => `${p.name} ${p.n}`).join(', ')})` : ''}, ${sp.lanes[l.id]} points`);
  }
  const syn = TREE.synergies.filter((s) => own.has(s.id));
  if (syn.length) lines.push(`Combination (${sp.synergies} points): ${syn.map((s) => s.name).join(', ')}`);
  if (!b.nodes.length) lines.push('Nothing installed yet.');
  const items = (b.items ?? []).map((id) => ITEMS.find((it) => it.id === id)?.name).filter(Boolean);
  if (items.length) lines.push(`Items: ${items.join(', ')}`);
  const code = encode(b);
  lines.push(`Code: ${code}`);
  const link = linkFor(code);
  if (link) lines.push(`Link: ${link}`);
  return lines.join('\n');
}

/** Loads pasted text (a code, a link, a whole copied message). Returns a sentence for the player. */
export function loadText(text: string, undoable = true): { ok: boolean; text: string } {
  const d = decode(text);
  if (!d.ok) return { ok: false, text: d.error };
  replaceBuild(d.build, undoable);
  const note = d.notes.length ? ' ' + d.notes.join(' ')
    : d.dropped.length ? ` ${d.dropped.length} ${d.dropped.length === 1 ? 'node of the code does' : 'nodes of the code do'} not fit the current rules and ${d.dropped.length === 1 ? 'was' : 'were'} left out.` : '';
  return { ok: true, text: `Loaded ${machineName(d.build)}: level ${d.build.level}, ${d.build.nodes.length} nodes.${note}` };
}

/** On start: a code in the address wins, else the last machine of this device, else the first preset. Then keep
 *  the address and the device's memory in step with the machine. */
export function initShare(): void {
  let loaded = false;
  try {
    if (/AOM1\./i.test(location.hash)) {
      const r = loadText(location.hash, false);
      loaded = r.ok;
      if (!r.ok) say('The link could not be loaded. ' + r.text);
      else if (/left out/.test(r.text)) say(r.text);
    }
  } catch { /* no location */ }
  if (!loaded) {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null') as { code?: string; preset?: string | null; quick?: boolean } | null;
      if (saved && typeof saved.code === 'string') {
        const d = decode(saved.code);
        if (d.ok) {
          replaceBuild(d.build, false);
          const p = PRESET_BUILDS.find((q) => q.id === saved.preset);
          if (p && encode({ level: p.level, worldAge: p.worldAge, nodes: p.nodes }) === saved.code) showPreset(p, false);
          quickBuy.value = !!saved.quick;
          loaded = true;
        }
      }
    } catch { /* no storage, or an entry from another version */ }
  }
  if (!loaded) {
    const p = firstPreset();
    if (p) {
      showPreset(p, false);
      showHintOnce(`This is the preset "${p.name}". Tap any socket to see what it changes. Presets has ${PRESET_BUILDS.length} machines to watch being built.`);
    } else replaceBuild({ level: levelCap(0), worldAge: 0, nodes: [] }, false);
  }
  try { window.addEventListener('hashchange', () => { if (/AOM1\./i.test(location.hash) && location.hash.slice(1) !== encode(build.value)) { const r = loadText(location.hash); say(r.text); } }); } catch { /* viewer */ }
  effect(() => {
    const b = build.value;
    const quick = quickBuy.value;
    const preset = presetId.value;
    if (playing.value) return;
    const code = encode(b);
    try { localStorage.setItem(STORE, JSON.stringify({ code, preset, quick })); } catch { /* full or blocked */ }
    try { if (location.hash.slice(1) !== code) history.replaceState(null, '', location.pathname + location.search + '#' + code); } catch { /* viewer without history */ }
  });
}
