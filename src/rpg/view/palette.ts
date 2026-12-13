// Colours of everything the weapons do, and which family a mechanic's effect belongs to:
// the primary mastery in the weapon's own colours, a SECONDARY mastery in purple, a hybrid keystone in gold.
import { WEAPON_IDS, type WeaponId } from '../contract';
import type { BuildSource } from '../sim';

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
  // keystone variants of the primary colours: hotter, whiter, heavier
  mass: { core: '#FFFFFF', main: '#8ADFFF', deep: '#4B4BFF', g: 11 },
  hyper: { core: '#FFFFFF', main: '#E2FCFF', deep: '#3FC4FF', g: 12 },
  volt: { core: '#FFFFFF', main: '#CFF6FF', deep: '#6E8CFF', g: 13 },
  focus: { core: '#FFFFFF', main: '#FFE6B0', deep: '#FF7A1A', g: 14 },
  // the eight elements (ELEMENT_IDS order; main = the element's colour, SCREENS_ELEMENTS.md section 6)
  elFire: { core: '#FFF3D6', main: '#FF5A2A', deep: '#C8200A', g: 15 },
  elFrost: { core: '#FFFFFF', main: '#5FD8FF', deep: '#2A7FD0', g: 16 },
  elPoison: { core: '#EFFFE0', main: '#5FE05A', deep: '#1F8A2A', g: 17 },
  elCorrosion: { core: '#FBFFD8', main: '#C8E02A', deep: '#6E8A0A', g: 18 },
  elElectricity: { core: '#FFFFFF', main: '#FFF07A', deep: '#E0A820', g: 19 },
  elGravity: { core: '#F2EAFF', main: '#A07BFF', deep: '#5A2AD0', g: 20 },
  elRadiation: { core: '#FFF4D8', main: '#FFA12A', deep: '#C85A0A', g: 21 },
  elVoid: { core: '#E8E4FF', main: '#8A7BFF', deep: '#2A1A80', g: 22 },
  // Plasma (the artist's hot rose-pink #FF3A8C): a white-hot core, the rose edge, a deeper halo; the Storm's small
  // shots a lighter pink of the same family
  plasma: { core: '#FFF1F7', main: '#FF3A8C', deep: '#B3105A', g: 23 },
  plasmaLight: { core: '#FFFFFF', main: '#FF8CC0', deep: '#E0287A', g: 24 },
} satisfies Record<string, Tint>;
export type TintId = keyof typeof TINTS;
export const TINT_LIST: Tint[] = Object.values(TINTS);

/** The element tints by ELEMENT_IDS index (fire, frost, poison, corrosion, electricity, gravity, radiation, void). */
export const ELEMENT_TINT: readonly Tint[] = [
  TINTS.elFire, TINTS.elFrost, TINTS.elPoison, TINTS.elCorrosion, TINTS.elElectricity, TINTS.elGravity, TINTS.elRadiation, TINTS.elVoid,
];

export const WEAPON_TINT: Record<WeaponId, Tint> = {
  gunner: TINTS.bullet, cannon: TINTS.shell, missile: TINTS.missile, railgun: TINTS.rail, arc: TINTS.arc, beam: TINTS.beam,
  plasma: TINTS.plasma,
};

/** Family of an effect: 'p' the primary mastery, 's' a secondary mastery, 'h' a hybrid keystone. */
export type Fam = 'p' | 's' | 'h';

const WEAPONS: readonly string[] = WEAPON_IDS;

export interface Style {
  fam: Fam;
  /** The weapon whose KIND of effect it is (its shape): a pairing 'a+b.x' or a lent 'b.x' looks like b's mechanic. */
  w: WeaponId;
  tint: Tint;
  /** A second colour mixed in: the lending weapon's own colour for secondary effects, purple for keystones. */
  tint2: Tint;
}

const caches = new Map<string, Map<string, Style>>();

/** Style of an effect. The colour family comes ONLY from the fight's `source` (absent = primary); the name (a
 *  mechanic id or look, '' = the plain attack) only says what kind of effect it is. */
export function styleOf(name: string, weapon: WeaponId | null, source?: BuildSource | null): Style {
  const ck = (weapon ?? '') + (source === 'secondary' ? '/s' : source === 'keystone' ? '/k' : '/p');
  let cache = caches.get(ck);
  if (!cache) { cache = new Map(); caches.set(ck, cache); }
  let s = cache.get(name);
  if (s) return s;
  const dot = name.indexOf('.');
  const head = dot > 0 ? name.slice(0, dot) : name;
  const plus = head.indexOf('+');
  const kind = plus > 0 ? head.slice(plus + 1) : head;
  const w = (WEAPONS.includes(kind) ? kind : weapon ?? 'gunner') as WeaponId;
  const own = WEAPON_TINT[weapon ?? w];
  if (source === 'keystone') s = { fam: 'h', w, tint: TINTS.gold, tint2: TINTS.purple };
  else if (source === 'secondary') s = { fam: 's', w, tint: TINTS.purple, tint2: WEAPON_TINT[w] };
  else s = { fam: 'p', w: weapon ?? w, tint: own, tint2: own };
  cache.set(name, s);
  return s;
}
