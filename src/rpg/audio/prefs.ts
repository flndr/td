// Mute and volume, kept between visits (localStorage 'td.rpg.sound'). Read once on creation.
export const PREFS_KEY = 'td.rpg.sound';

export interface Prefs { muted: boolean; volume: number }
const DEFAULT: Prefs = { muted: false, volume: 0.7 };

function store(): Storage | null {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
}

export function loadPrefs(): Prefs {
  const s = store();
  if (!s) return { ...DEFAULT };
  try {
    const raw = s.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT };
    const o = JSON.parse(raw) as Partial<Prefs>;
    const v = typeof o.volume === 'number' && Number.isFinite(o.volume) ? Math.max(0, Math.min(1, o.volume)) : DEFAULT.volume;
    return { muted: o.muted === true, volume: v };
  } catch { return { ...DEFAULT }; }
}

export function savePrefs(p: Prefs): void {
  const s = store();
  if (!s) return;
  try { s.setItem(PREFS_KEY, JSON.stringify({ muted: p.muted, volume: Math.round(p.volume * 1000) / 1000 })); } catch { /* this visit only */ }
}
