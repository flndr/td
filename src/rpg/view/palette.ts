// Colours of everything the weapons do, and which family a mechanic's effect belongs to:
// the primary mastery in the weapon's own colours, a SECONDARY mastery in purple, a hybrid keystone in gold.
import type { WeaponId } from '../contract';
import { PAIRS } from '../data';

/** One effect colour: a white-hot core, the main colour, and a deep edge for glows. */
export interface Tint { core: string; main: string; deep: string; /** index into the baked glow sprites */ g: number }

export const TINTS = {
  bullet: { core: '#FFF8E6', main: '#FFC46B', deep: '#FF7A1A', g: 0 },
  shell: { core: '#FFF2D0', main: '#FFA640', deep: '#E8501A', g: 1 },
  missile: { core: '#FFF4E0', main: '#FFB45C', deep: '#FF5A24', g: 2 },
  rail: { core: '#F2FFFF', main: '#5CE8FF', deep: '#0F8CFF', g: 3 },
  arc: { core: '#F6FFFF', main: '#8CEBFF', deep: '#3D8BFF', g: 4 },
  beam: { core: '#FFF9EC', main: '#FFB253', deep: '#FF6A12', g: 5 },
  purple: { core: '#F7EBFF', main: '#C27CFF', deep: '#7A2CFF', g: 6 },
  gold: { core: '#FFFBE8', main: '#FFD45A', deep: '#FF9F1A', g: 7 },
  red: { core: '#FFE8E0', main: '#FF5A4A', deep: '#C0101A', g: 8 },
  white: { core: '#FFFFFF', main: '#E6F0FF', deep: '#8AA4C8', g: 9 },
  frost: { core: '#F0FBFF', main: '#8FD8FF', deep: '#3C8DE0', g: 10 },
} satisfies Record<string, Tint>;
export type TintId = keyof typeof TINTS;
export const TINT_LIST: Tint[] = Object.values(TINTS);

export const WEAPON_TINT: Record<WeaponId, Tint> = {
  gunner: TINTS.bullet, cannon: TINTS.shell, missile: TINTS.missile, railgun: TINTS.rail, arc: TINTS.arc, beam: TINTS.beam,
};

/** Family of a mechanic's effect: 'p' primary, 's' a secondary mastery, 'h' a hybrid keystone. */
export type Fam = 'p' | 's' | 'h';

const HYBRID = new Set<string>();
for (const p of Object.values(PAIRS)) {
  if (!p) continue;
  for (const n of p.nodes) if (n.kind === 'hybridKeystone') for (const g of n.grants ?? []) HYBRID.add(g);
}

const WEAPONS: readonly string[] = ['gunner', 'cannon', 'missile', 'railgun', 'arc', 'beam'];

export interface Style {
  fam: Fam;
  /** The weapon whose kind of effect it is (a pairing 'a+b.x' looks like b's mechanic). */
  w: WeaponId;
  tint: Tint;
  /** For hybrid keystones: the second colour mixed in. */
  tint2: Tint;
}

const cache = new Map<string, Style>();

/** Style of a mechanic id or look ('' = the plain attack of `weapon`). */
export function styleOf(name: string, weapon: WeaponId | null): Style {
  const key = name + '|' + (weapon ?? '');
  let s = cache.get(key);
  if (s) return s;
  const dot = name.indexOf('.');
  const head = dot > 0 ? name.slice(0, dot) : name;
  const plus = head.indexOf('+');
  if (plus > 0) {
    const b = head.slice(plus + 1);
    const w = (WEAPONS.includes(b) ? b : weapon ?? 'gunner') as WeaponId;
    s = HYBRID.has(name)
      ? { fam: 'h', w, tint: TINTS.gold, tint2: TINTS.purple }
      : { fam: 's', w, tint: TINTS.purple, tint2: WEAPON_TINT[w] };
  } else {
    const w = (WEAPONS.includes(head) ? head : weapon ?? 'gunner') as WeaponId;
    s = { fam: 'p', w, tint: WEAPON_TINT[w], tint2: WEAPON_TINT[w] };
  }
  cache.set(key, s);
  return s;
}

/** rgba() from '#RRGGBB'. Cached: no allocation after the first call for a pair. */
const rgbaCache = new Map<string, string>();
export function rgba(hex: string, a: number): string {
  const q = Math.round(Math.max(0, Math.min(1, a)) * 50);
  const key = hex + q;
  let s = rgbaCache.get(key);
  if (!s) {
    const n = parseInt(hex.slice(1), 16);
    s = `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${q / 50})`;
    rgbaCache.set(key, s);
  }
  return s;
}
