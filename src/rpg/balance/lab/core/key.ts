// The scenario editor's tower pickers and the build key they write (owner: LAB). The key's syntax is RUNNER's
// (src/rpg/balance/scenario/build.ts); a key the pickers write is always checked with RUNNER's own parser
// (parseBuildKey), and a key read back into the pickers is read by that parser too. The choices offered come from
// the game's data (WEAPONS, PATHS, PAIRS, ELEMENTS). Browser-safe.
import { ELEMENT_IDS, LANES, PATHS, WEAPON_IDS, type ElementId, type LaneId, type WeaponId } from '../../../contract';
import { ELEMENTS, PAIRS, WEAPONS } from '../../../data';
import { TARGET_MODES, type TargetMode } from '../../../sim/contract';
import { parseBuildKey } from '../../scenario/build';

/** What the pickers hold. `ranks` keeps the explicit items as typed (`power@9+velocity`). */
export interface KeyParts {
  weapon: WeaponId;
  kind: 'base' | 'spec' | 'hyb' | 'ranks';
  form: string;
  lanes: LaneId[];
  second: WeaponId | '';
  synergy: string;
  ranks: string;
  element: ElementId | '';
  /** Branch ids in order; empty: the element with its form (RUNNER's default); ['root']: the root only. */
  branches: string[];
  targeting: TargetMode | '';
}

export const DEFAULT_PARTS: KeyParts = { weapon: 'gunner', kind: 'base', form: '', lanes: [], second: '', synergy: '', ranks: '', element: '', branches: [], targeting: '' };

/** The key the pickers stand for (not yet checked: see checkKey). */
export function writeKey(p: KeyParts): string {
  const parts: string[] = [p.weapon];
  if (p.kind === 'base') parts.push('base');
  else if (p.kind === 'ranks') parts.push('ranks', p.ranks.trim());
  else if (p.kind === 'spec') {
    parts.push('spec', p.form || PATHS[p.weapon][0].id);
    if (p.lanes.length) parts.push(p.lanes.join('+'));
  } else {
    const second = p.second || secondsOf(p.weapon)[0];
    parts.push('hyb', second, p.synergy || synergiesOf(p.weapon, second)[0]?.slug || '0');
    if (p.form) parts.push(p.form);
    if (p.lanes.length) parts.push(p.lanes.join('+'));
  }
  if (p.element) parts.push(`el:${p.element}${p.branches.length ? `:${p.branches.join('+')}` : ''}`);
  if (p.targeting) parts.push(`t:${p.targeting}`);
  return parts.join('/');
}

/** RUNNER's parser on a key: null when it reads, else its reason. */
export function checkKey(key: string): string | null {
  try { parseBuildKey(key); return null; } catch (e) { return e instanceof Error ? e.message : String(e); }
}

/** The pickers for a key, read by RUNNER's parser (throws its error for a key it refuses). */
export function readKey(key: string): KeyParts {
  const k = parseBuildKey(key);
  const p: KeyParts = { ...DEFAULT_PARTS, weapon: k.weapon, kind: k.kind, targeting: k.targeting ?? '' };
  if (k.element) { p.element = k.element.id; p.branches = k.element.branches ?? []; }
  if (k.kind === 'ranks') p.ranks = key.split('/')[2] ?? '';
  if (k.spec) {
    p.form = k.spec.form ?? '';
    p.lanes = (k.spec.lanes ?? []) as LaneId[];
    if (k.kind === 'hyb') {
      p.second = (k.spec.secondary ?? '') as WeaponId;
      const syn = k.spec.synergy;
      const list = synergiesOf(k.weapon, p.second as WeaponId);
      p.synergy = typeof syn === 'number' ? list[syn]?.slug ?? String(syn) : String(syn ?? '');
      // a hyb key without a form part lets RUNNER choose; keep that choice open in the pickers
      const after = key.split('/').filter((x) => !x.startsWith('el:') && !x.startsWith('t:')).slice(4);
      const isLanes = (x: string) => x.split('+').every((l) => (LANES as readonly string[]).includes(l));
      if (!after.length || isLanes(after[0])) p.form = '';
    }
  }
  return p;
}

/* ---- the choices, from the game's data ---- */

export const weaponName = (w: WeaponId): string => WEAPONS[w].name;
export const WEAPONS_LIST: readonly WeaponId[] = WEAPON_IDS;
export const ELEMENTS_LIST: readonly ElementId[] = ELEMENT_IDS;
export const LANES_LIST: readonly LaneId[] = LANES;
export const TARGETING_LIST: readonly TargetMode[] = TARGET_MODES;

export function formsOf(w: WeaponId): { id: string; label: string }[] {
  return PATHS[w].map((p) => ({ id: p.id, label: `${p.name} (${p.keystoneName})` }));
}

export function secondsOf(w: WeaponId): WeaponId[] {
  return WEAPON_IDS.filter((s) => s !== w && PAIRS[`${w}+${s}` as keyof typeof PAIRS]);
}

export function synergiesOf(w: WeaponId, s: WeaponId | ''): { slug: string; label: string }[] {
  const pair = s ? PAIRS[`${w}+${s}` as keyof typeof PAIRS] : undefined;
  if (!pair) return [];
  return pair.nodes.filter((n) => n.kind === 'hybridKeystone').map((n) => ({ slug: n.id.slice(n.id.lastIndexOf('/') + 1), label: n.name }));
}

export function branchesOf(e: ElementId | ''): { id: string; label: string }[] {
  if (!e) return [];
  return ELEMENTS[e].branches.map((b) => ({ id: b.id, label: b.name }));
}

export const elementName = (e: ElementId): string => ELEMENTS[e].name;

/** Mechanic ids a tower of these parts can have muted (ENGINE's muting): its weapon's, its second weapon's and
 *  pairing's, its element's. */
export function mechanicsOf(p: Pick<KeyParts, 'weapon' | 'second' | 'element'>): { id: string; label: string }[] {
  const out: { id: string; label: string }[] = [];
  const add = (list: readonly { id: string; name: string }[] | undefined) => { for (const m of list ?? []) if (!out.some((x) => x.id === m.id)) out.push({ id: m.id, label: m.name }); };
  add(WEAPONS[p.weapon].mechanics);
  if (p.second) {
    add(WEAPONS[p.second].secondary?.mechanics);
    add(PAIRS[`${p.weapon}+${p.second}` as keyof typeof PAIRS]?.mechanics);
  }
  if (p.element) add(ELEMENTS[p.element].mechanics);
  return out;
}
