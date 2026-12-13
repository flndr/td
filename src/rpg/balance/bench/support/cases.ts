// The stored cases of the support benchmarks (owner: SUPPORT): enemy compositions, the four support cases of the
// owner's brief 11.1 to 11.4, and the pairs worth watching for 11.5. These are scenario choices, not game numbers:
// the builds are the game's own build keys and the enemies the game's archetypes at a wave's scale.
//
// How the waves were chosen: high enough that the stored defences (towers at level 24) let some enemies through in
// production, so that a support's effect shows in threat eliminated and escapes rather than vanishing in a defence
// that kills everything long before the gate. They say nothing about the campaign's difficulty.
//
// Browser-safe.
import type { Composition, CompositionRef, SupportCase, SynergyPair, DefenceTower } from './types';

/** The level of every stored tower: at 24 a support tower has six element points, enough for its branch's first
 *  mechanic (Attraction Wave, Contamination Transfer ...) with the attributes before it, not for a keystone (the
 *  build key buys a branch in order; a keystone needs about level 38). */
export const LEVEL = 24;

const T = (build: string, level = LEVEL): DefenceTower => ({ build, level });

export const COMPOSITIONS: readonly Composition[] = [
  {
    id: 'crowd', label: 'Crowd: Swarm packs and Grunts', wave: 100,
    groups: [
      { enemy: 'swarm', count: 100, every: 0.04, spread: 0.3, repeat: 3, period: 5 },
      { enemy: 'grunt', count: 200, every: 0.06, at: 1 },
    ],
  },
  {
    id: 'fast', label: 'Fast: Runners and Grunts', wave: 100,
    groups: [
      { enemy: 'runner', count: 100, every: 0.1 },
      { enemy: 'grunt', count: 100, every: 0.12, at: 2 },
    ],
  },
  {
    id: 'armoured', label: 'Armoured: Bulwarks and Grunts', wave: 100,
    groups: [
      { enemy: 'bulwark', count: 80, every: 0.2 },
      { enemy: 'grunt', count: 80, every: 0.15, at: 1 },
    ],
  },
  {
    id: 'support', label: 'Support: Medics, Revenants and Grunts', wave: 100,
    groups: [
      { enemy: 'grunt', count: 80, every: 0.15 },
      { enemy: 'revenant', count: 40, every: 0.3, at: 1 },
      { enemy: 'medic', count: 20, every: 0.6, at: 2 },
    ],
  },
  {
    id: 'shielded', label: 'Shielded: Sentinels and Grunts', wave: 100,
    groups: [
      { enemy: 'sentinel', count: 80, every: 0.2 },
      { enemy: 'grunt', count: 40, every: 0.3, at: 1 },
    ],
  },
  {
    id: 'mixed', label: 'Mixed: a bit of everything', wave: 100,
    groups: [
      { enemy: 'grunt', count: 80, every: 0.15 },
      { enemy: 'runner', count: 40, every: 0.3, at: 1 },
      { enemy: 'bulwark', count: 20, every: 0.6, at: 2 },
      { enemy: 'sentinel', count: 20, every: 0.6, at: 3 },
      { enemy: 'medic', count: 10, every: 1.2, at: 4 },
    ],
  },
];

/** A stored composition at another wave (id `<id>-w<wave>`). */
function atWave(id: string, wave: number): Composition {
  const c = COMPOSITIONS.find((x) => x.id === id)!;
  return { ...c, id: `${id}-w${wave}`, label: `${c.label}, wave ${wave}`, wave };
}

/** The id of a composition reference. */
export const compId = (ref: CompositionRef): string => (typeof ref === 'string' ? ref : ref.id);

export function composition(ref: CompositionRef): Composition {
  if (typeof ref !== 'string') return ref;
  const id = ref;
  const c = COMPOSITIONS.find((x) => x.id === id);
  if (!c) throw new Error(`no enemy composition '${id}' (${COMPOSITIONS.map((x) => x.id).join(', ')})`);
  return c;
}

/** The surrounding damage towers of every stored support case: a piercing gun and an area gun (the same for all four,
 *  so the cases differ by the element only). */
export const PARTNERS: readonly DefenceTower[] = [T('railgun/spec/velocity'), T('cannon/spec/heavy')];

/** The four support elements of 11.1 to 11.4 (and Plasma's Disrupted, a weapon mechanic), each on the same carrier (a Chain Lightning Arc: its bolts jump to
 *  several enemies, so its element reaches a group, and it fills meters to full before its targets die) so that the
 *  cases differ by the element only. */
export const SUPPORT_CASES: readonly SupportCase[] = [
  { id: 'frost', label: 'Frost (Deep Freeze)', element: 'frost', support: T('arc/spec/chain/el:frost:deep-freeze'), mute: ['element'], partners: [...PARTNERS], compositions: ['fast', 'mixed'] },
  { id: 'gravity', label: 'Gravity (Attraction)', element: 'gravity', support: T('arc/spec/chain/el:gravity:attraction'), mute: ['element'], partners: [...PARTNERS], compositions: ['crowd', 'mixed'] },
  { id: 'corrosion', label: 'Corrosion (Armour Dissolution)', element: 'corrosion', support: T('arc/spec/chain/el:corrosion:armour-dissolution'), mute: ['element'], partners: [...PARTNERS], compositions: ['armoured', 'mixed'] },
  { id: 'radiation', label: 'Radiation (Contagion)', element: 'radiation', support: T('arc/spec/chain/el:radiation:contagion'), mute: ['element'], partners: [...PARTNERS], compositions: ['support', 'mixed'] },
  // Plasma (13 December 2026): not an element but the gun's own Disrupted (a shield its shot breaks cannot regrow
  // for plasma.disrupt seconds, whoever hits it next). A plain Plasma with no Spread (so it lays no field) among the
  // same partners against shields. The mute switches off the whole plasma.shot mechanic: Disrupted, and with it the
  // shot's own speed (the muted shot flies at the core's projectile speed) and its look. A case about a weapon
  // mechanic: no element.
  // Its enemies are the stored Sentinels-and-Grunts and mixed compositions at wave 55 instead of 100 (the defence still under pressure: about half the shielded threat eliminated): at wave 100 a Sentinel's shield
  // (32081) takes a level-24 Plasma about 16 hits, the partners break it first, and the Plasma breaks none (the
  // same runs with plasma.disrupt 0 gave identical end states). Measured 2026-12-13.
  { id: 'plasma-disrupted', label: 'Plasma (Disrupted keeps shields down)', element: null, support: T('plasma/ranks/root+speed@8+power@8+reach@7'), mute: ['plasma.shot'], partners: [...PARTNERS], compositions: [atWave('shielded', 55), atWave('mixed', 55)] },
];

export function supportCase(id: string): SupportCase {
  const c = SUPPORT_CASES.find((x) => x.id === id);
  if (!c) throw new Error(`no support case '${id}' (${SUPPORT_CASES.map((x) => x.id).join(', ')})`);
  return c;
}

/** The fixed baseline defence of the watched pairs. */
export const SYNERGY_BASE: readonly DefenceTower[] = [T('railgun/spec/velocity'), T('gunner/spec/precision')];

const tower = (build: string) => ({ kind: 'tower' as const, tower: T(build) });

/** Pairs worth watching (11.5). */
export const WATCHED_PAIRS: readonly SynergyPair[] = [
  { id: 'gravity-area', label: 'Gravity with an area gun', base: [...SYNERGY_BASE], a: tower('arc/spec/chain/el:gravity:attraction'), c: tower('cannon/spec/cluster'), compositions: ['crowd', 'mixed'] },
  { id: 'gravity-missiles', label: 'Gravity with swarm missiles', base: [...SYNERGY_BASE], a: tower('arc/spec/chain/el:gravity:attraction'), c: tower('missile/spec/swarm'), compositions: ['crowd', 'mixed'] },
  { id: 'frost-zones', label: 'Frost with burning ground', base: [...SYNERGY_BASE], a: tower('arc/spec/chain/el:frost:deep-freeze'), c: tower('cannon/spec/cluster/el:fire:scorched-earth'), compositions: ['fast', 'crowd'] },
  { id: 'corrosion-manyhit', label: 'Corrosion with a many-hit gun', base: [...SYNERGY_BASE], a: tower('arc/spec/chain/el:corrosion:armour-dissolution'), c: tower('gunner/spec/rapid'), compositions: ['armoured', 'mixed'] },
  { id: 'radiation-railgun', label: 'Radiation with a piercing gun', base: [...SYNERGY_BASE], a: tower('arc/spec/chain/el:radiation:contagion'), c: tower('railgun/spec/velocity'), compositions: ['support', 'mixed'] },
  { id: 'radiation-cannon', label: 'Radiation with an area gun', base: [...SYNERGY_BASE], a: tower('arc/spec/chain/el:radiation:contagion'), c: tower('cannon/spec/heavy'), compositions: ['support', 'crowd'] },
  { id: 'electricity-beam', label: 'Electricity with a beam, against shields and crowds', base: [...SYNERGY_BASE], a: tower('arc/spec/chain/el:electricity:chain-reaction'), c: tower('beam/spec/focus'), compositions: ['shielded', 'crowd'] },
  { id: 'frost-frost', label: 'Two Frost towers (slows do not add up)', base: [...SYNERGY_BASE], a: tower('arc/spec/chain/el:frost:deep-freeze'), c: tower('arc/spec/chain/el:frost:deep-freeze'), compositions: ['fast', 'mixed'] },
  {
    id: 'gravity-fire-elements', label: 'The Gravity and Fire elements on towers that stand either way',
    base: [...SYNERGY_BASE, T('arc/spec/chain/el:gravity:attraction'), T('cannon/spec/cluster/el:fire:combustion')],
    a: { kind: 'unmute', index: 2 }, c: { kind: 'unmute', index: 3 }, compositions: ['crowd', 'mixed'],
  },
];

export function watchedPair(id: string): SynergyPair {
  const p = WATCHED_PAIRS.find((x) => x.id === id);
  if (!p) throw new Error(`no watched pair '${id}' (${WATCHED_PAIRS.map((x) => x.id).join(', ')})`);
  return p;
}

/** The supports whose copies curve and control check are measured by default (18.1). */
export const LIMIT_CASES: readonly string[] = ['frost', 'gravity', 'corrosion', 'radiation'];
