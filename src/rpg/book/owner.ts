// What the book quotes from the two documents: the owner's design document (concept/docs/TOWER_RPG_DESIGN.md:
// the roster table of section 3 and the synergy catalogue of section 6) and the lead's provisional rulings
// (concept/docs/VISION.md). Both are read as text at build time, so the book follows when they change.
import design from '../../../concept/docs/TOWER_RPG_DESIGN.md?raw';
import vision from '../../../concept/docs/VISION.md?raw';
import { LATER_WEAPONS, PATHS, WEAPON_IDS, type PairId, type WeaponId } from '../contract';

function section(md: string, head: RegExp): string {
  const lines = md.split('\n');
  const i = lines.findIndex((l) => head.test(l));
  if (i < 0) return '';
  const level = (lines[i].match(/^#+/) ?? ['##'])[0].length;
  let j = i + 1;
  while (j < lines.length && !(new RegExp(`^#{1,${level}} `).test(lines[j]))) j++;
  return lines.slice(i + 1, j).join('\n');
}

function tableRows(text: string): string[][] {
  const rows = text.split('\n').filter((l) => /^\s*\|/.test(l)).map((l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim()));
  return rows.filter((r) => !r.every((c) => /^:?-+:?$/.test(c))).slice(1); // without the header and its rule
}

const clean = (s: string): string => s.replace(/\*\*/g, '').replace(/`/g, '').trim();

/** "Missile Launcher" -> missile, "Gatling" -> gunner (through a keystone name). */
export function weaponFromWord(word: string): WeaponId | null {
  const w = word.trim().toLowerCase();
  for (const id of WEAPON_IDS) if (w === id || w.split(/\s+/)[0] === id) return id;
  for (const id of WEAPON_IDS) if (PATHS[id].some((p) => p.keystoneName.toLowerCase() === w)) return id;
  return null;
}
const laterFromWord = (word: string): string | null => {
  const w = word.trim().toLowerCase().split(/\s+/)[0];
  return LATER_WEAPONS.find((l) => l.id === w)?.id ?? null;
};

/* ---------- section 3: the roster as the owner wrote it ---------- */

export interface OwnerWeapon { name: string; attack: string; signature: string; paths: string }
export const OWNER_ROSTER: Record<string, OwnerWeapon> = {};
for (const r of tableRows(section(design, /^## 3\./))) {
  if (r.length < 4) continue;
  const id = weaponFromWord(r[0]) ?? laterFromWord(r[0]);
  if (id) OWNER_ROSTER[id] = { name: clean(r[0]), attack: clean(r[1]), signature: clean(r[2]), paths: clean(r[3]) };
}

/* ---------- section 6: the owner's synergy catalogue ---------- */

export interface OwnerSynergy { left: string; right: string; pair: PairId | null; name: string | null; effect: string; source: string }
export const OWNER_SYNERGIES: OwnerSynergy[] = [];

const sec6 = section(design, /^## 6\./);
const pairFrom = (a: string, b: string): PairId | null => {
  const x = weaponFromWord(a), y = weaponFromWord(b);
  return x && y && x !== y ? (`${x}+${y}` as PairId) : null;
};
for (const r of tableRows(sec6)) {
  if (r.length < 3) continue;
  const m = /^(.+?)\s*\+\s*(.+)$/.exec(clean(r[0]));
  if (!m) continue;
  const names = clean(r[1]).split('/').map((s) => s.trim()).filter((s) => s && s !== '—' && s !== '-');
  const pair = pairFrom(m[1], m[2]);
  if (!names.length) OWNER_SYNERGIES.push({ left: m[1], right: m[2], pair, name: null, effect: clean(r[2]), source: 'catalogue' });
  for (const n of names) OWNER_SYNERGIES.push({ left: m[1], right: m[2], pair, name: n, effect: clean(r[2]), source: 'catalogue' });
}
{
  const lines = sec6.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const head = /^\*\*(.+?)\s*\+\s*(.+?)\*\*\s+could offer(.*)$/.exec(lines[i].trim());
    if (!head) continue;
    const [, a, b, rest] = head;
    const pair = pairFrom(a, b);
    const inline = [...rest.matchAll(/([A-Z][A-Za-z' -]+?)\s*\(([^)]*)\)/g)];
    if (inline.length) {
      for (const m of inline) OWNER_SYNERGIES.push({ left: a, right: b, pair, name: m[1].replace(/^and\s+/, '').trim(), effect: m[2].trim(), source: 'alternative keystones' });
      continue;
    }
    for (let j = i + 1; j < lines.length; j++) {
      const t = lines[j].trim();
      if (!t) { if (j > i + 1) break; continue; }
      const b2 = /^-\s+\*\*(.+?):?\*\*:?\s*(.*)$/.exec(t);
      if (!b2) break;
      OWNER_SYNERGIES.push({ left: a, right: b, pair, name: b2[1].replace(/:$/, ''), effect: b2[2], source: 'alternative keystones' });
    }
  }
  // "Gatling + Arc: rapid charge accumulation ... (Thunderstorm)."
  for (const l of lines) {
    const m = /^-\s+(\w+)\s*\+\s*(\w+):\s*(.+?)\s*\(([^)]+)\)\.?$/.exec(l.trim());
    if (!m) continue;
    const pair = pairFrom(m[1], m[2]);
    OWNER_SYNERGIES.push({ left: m[1], right: m[2], pair, name: m[4].trim(), effect: `${m[1]} + ${m[2]}: ${m[3]}`, source: 'specialization example' });
  }
}

export const ownerFor = (pair: PairId): OwnerSynergy[] => OWNER_SYNERGIES.filter((s) => s.pair === pair);
const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** The owner's name a given name matches for this pairing, if any. */
export function ownerName(pair: PairId, name: string | undefined): OwnerSynergy | null {
  if (!name) return null;
  const n = norm(name);
  return ownerFor(pair).find((s) => s.name && norm(s.name) === n) ?? null;
}
/** The same name in the owner's catalogue, but for a different pairing (worth a note). */
export function ownerNameElsewhere(pair: PairId, name: string | undefined): OwnerSynergy | null {
  if (!name) return null;
  const n = norm(name);
  return OWNER_SYNERGIES.find((s) => s.pair !== pair && s.name && norm(s.name) === n) ?? null;
}

/* ---------- VISION.md: the lead's provisional rulings ---------- */

export interface Ruling { topic: string; ruling: string }
export const RULINGS: Ruling[] = tableRows(section(vision, /^## Lead's rulings/)).filter((r) => r.length >= 2).map((r) => ({ topic: clean(r[0]), ruling: clean(r[1]) }));
export const ruling = (topic: string): string | null => RULINGS.find((r) => r.topic.toLowerCase() === topic.toLowerCase())?.ruling ?? null;

/* ---------- VISION.md: the idea ---------- */

export const VISION_LINE = section(vision, /^## The game in one sentence/).trim().replace(/\s+/g, ' ');
/** The pillars: bold title and the rest of the paragraph. */
export const PILLARS: { title: string; text: string }[] = section(vision, /^## Pillars/)
  .split(/\n(?=\d+\.\s)/).map((p) => p.trim()).filter((p) => /^\d+\./.test(p))
  .map((p) => {
    const m = /^\d+\.\s+\*\*(.+?)\*\*\s*([\s\S]*)$/.exec(p.replace(/\s+/g, ' '));
    return m ? { title: m[1], text: m[2] } : { title: '', text: p };
  });
