// The marks of the enemy system: one colour (currentColor), drawn on a 24 x 24 grid with a round 2.1 stroke, in the
// same form as src/rpg/art/element-marks.ts (each value is the INSIDE of an svg element with MARK_ATTRS; the screens
// put it into such an element, the board renderer draws it into an image once per colour with elementMarkSvg).
// Drawn by the screens designer (concept/docs/next/SCREENS.md): solid bodies for archetypes, open lines for
// defences, a solid up-triangle at the top right for "more of a defence", tiers counted (one diamond, two, a crown).
// The screens agent owns this file and adds what is missing (marks for the new targeting modes, the bosses, the
// offspring); the renderer reads it.
export { MARK_ATTRS, elementMarkSvg as markSvg } from './element-marks';

/** The 13 archetypes, by id. */
export const ARCHETYPE_MARKS: Record<string, string> = {
  grunt: '<g transform="translate(0 0) scale(1)"><circle fill="currentColor" stroke="none" cx="12" cy="6.5" r="3.7"/><path fill="currentColor" stroke="none" d="M5.2 21v-4.2c0-3.2 2.7-5.3 6.8-5.3s6.8 2.1 6.8 5.3V21z"/></g>',
  swarm: '<circle fill="currentColor" stroke="none" cx="12" cy="6.4" r="3.6"/><circle fill="currentColor" stroke="none" cx="5.6" cy="17" r="3.6"/><circle fill="currentColor" stroke="none" cx="18.4" cy="17" r="3.6"/>',
  runner: '<path fill="currentColor" stroke="none" d="M22.5 12 8.5 4.2l3.4 7.8-3.4 7.8z"/><path d="M1.8 8.4h4.4M1 12h6.4M1.8 15.6h4.4"/>',
  juggernaut: '<rect fill="currentColor" stroke="none" x="1.6" y="7.6" width="20.8" height="13.6" rx="3"/><rect fill="currentColor" stroke="none" x="7.2" y="2.4" width="9.6" height="6.6" rx="1.6"/>',
  bulwark: '<rect fill="currentColor" stroke="none" x="2.5" y="2.8" width="19" height="5" rx="1.2"/><rect fill="currentColor" stroke="none" x="2.5" y="9.5" width="19" height="5" rx="1.2"/><rect fill="currentColor" stroke="none" x="2.5" y="16.2" width="19" height="5" rx="1.2"/>',
  sentinel: '<path d="M2.4 20.4a9.6 9.6 0 0 1 19.2 0"/><path d="M1.2 21.6h21.6"/><g transform="translate(6.6 9.4) scale(0.45)"><circle fill="currentColor" stroke="none" cx="12" cy="6.5" r="3.7"/><path fill="currentColor" stroke="none" d="M5.2 21v-4.2c0-3.2 2.7-5.3 6.8-5.3s6.8 2.1 6.8 5.3V21z"/></g>',
  revenant: '<path fill="currentColor" stroke="none" d="M12 7.2 16.8 12 12 16.8 7.2 12z"/><path d="M20.2 9.6A8.6 8.6 0 1 1 15 3.9"/><path d="M14.4 1.4l2.2 2.8-3 2"/>',
  phantom: '<path fill="currentColor" fill-opacity="0.42" d="M4.4 21.5V10.6a7.6 7.6 0 0 1 15.2 0v10.9l-2.6-2-2.5 2-2.5-2-2.5 2-2.5-2z"/><circle fill="currentColor" stroke="none" cx="9.4" cy="10.6" r="1.5"/><circle fill="currentColor" stroke="none" cx="14.6" cy="10.6" r="1.5"/>',
  splitter: '<path fill="currentColor" stroke="none" d="M10.6 3.2a8.8 8.8 0 0 0 0 17.6z"/><path fill="currentColor" stroke="none" d="M13.4 3.2a8.8 8.8 0 0 1 0 17.6z"/>',
  carrier: '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M3.6 6.2h16.8a2 2 0 0 1 2 2v10.4a2 2 0 0 1-2 2H3.6a2 2 0 0 1-2-2V8.2a2 2 0 0 1 2-2zM7 11.2a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 1 0 0-4.4zM12 11.2a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 1 0 0-4.4zM17 11.2a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 1 0 0-4.4z"/><path d="M6 6.2V3.4h12v2.8"/>',
  broodmother: '<circle fill="currentColor" stroke="none" cx="9" cy="10.6" r="7.4"/><circle fill="currentColor" stroke="none" cx="19.4" cy="17.6" r="2.4"/><circle fill="currentColor" stroke="none" cx="13.6" cy="21.2" r="1.7"/>',
  medic: '<path fill="currentColor" stroke="none" d="M9.4 2.6h5.2v6.8h6.8v5.2h-6.8v6.8H9.4v-6.8H2.6V9.4h6.8z"/>',
  guardian: '<path d="M1.6 10.4 12 2.8l10.4 7.6"/><g transform="translate(6.9 7.2) scale(0.43)"><circle fill="currentColor" stroke="none" cx="12" cy="6.5" r="3.7"/><path fill="currentColor" stroke="none" d="M5.2 21v-4.2c0-3.2 2.7-5.3 6.8-5.3s6.8 2.1 6.8 5.3V21z"/></g><circle fill="currentColor" stroke="none" cx="4.2" cy="17.6" r="2.3"/><circle fill="currentColor" stroke="none" cx="19.8" cy="17.6" r="2.3"/>',
};

/** The eight modifiers, by id. */
export const MODIFIER_MARKS: Record<string, string> = {
  reinforced: '<g transform="translate(-1.4 1.6) scale(0.9)"><path fill="currentColor" d="M12 20.6S2.6 15.4 2.6 9.2A4.9 4.9 0 0 1 12 6.8a4.9 4.9 0 0 1 9.4 2.4c0 6.2-9.4 11.4-9.4 11.4z"/></g><path fill="currentColor" stroke="none" d="M19.6 0.8l3.6 5.4h-7.2z"/>',
  accelerated: '<g transform="translate(-1.2 1.4) scale(0.9)"><path d="M2.6 18.6a9.4 9.4 0 1 1 18.8 0"/><path d="M12 18.6l5.4-6.2"/><circle fill="currentColor" stroke="none" cx="12" cy="18.6" r="2"/><path d="M5.6 12.4l1.4.9M12 7.2v1.6"/></g><path fill="currentColor" stroke="none" d="M19.6 0.8l3.6 5.4h-7.2z"/>',
  hardened: '<g transform="translate(-1.4 1.6) scale(0.9)"><path d="M3.5 9.5 12 4.5l8.5 5v3.2L12 7.8l-8.5 4.9z"/><path d="M3.5 16.3 12 11.3l8.5 5v3.2L12 14.6l-8.5 4.9z"/></g><path fill="currentColor" stroke="none" d="M19.6 0.8l3.6 5.4h-7.2z"/>',
  energized: '<g transform="translate(-1.4 1.6) scale(0.9)"><path d="M12 2.6 20.2 7.3v9.4L12 21.4 3.8 16.7V7.3z"/><path d="M8 9.2 12 7l4 2.2"/></g><path fill="currentColor" stroke="none" d="M19.6 0.8l3.6 5.4h-7.2z"/>',
  regenerative: '<g transform="translate(0 1.8) scale(0.92)"><path d="M1.8 13.2h4.6l2.2-5.6 3.4 10.6 2.6-7.4 1.6 2.4h5.8"/></g><path fill="currentColor" stroke="none" d="M19.6 0.8l3.6 5.4h-7.2z"/>',
  resistant: '<g transform="translate(-1.6 1.4) scale(0.9)"><path d="M5.5 2.8h13M5.5 21.2h13"/><path d="M7 2.8c0 5 5 6.5 5 9.2s-5 4.2-5 9.2M17 2.8c0 5-5 6.5-5 9.2s5 4.2 5 9.2"/></g><path fill="currentColor" stroke="none" d="M16 1h7.2l-3.6 5.4z"/>',
  unstoppable: '<path d="M1.8 12h17"/><path d="M14.6 6.8 19.8 12l-5.2 5.2"/><path d="M10 2.6v5.2M10 16.2v5.2"/><path d="M7.4 9.2 12.6 14.8" stroke-width="1.6"/>',
  volatile: '<path d="M10.2 7.6a6.8 6.8 0 1 0 6.4 4.4"/><path d="M10.2 14.2l2.2-2.6-1.6-1.8"/><circle fill="currentColor" stroke="none" cx="17.6" cy="6.4" r="1.7"/><circle fill="currentColor" stroke="none" cx="21.4" cy="10.6" r="1.4"/><circle fill="currentColor" stroke="none" cx="14.2" cy="2.8" r="1.4"/>',
};

/** Tiers: enhanced, elite, champion, boss. */
export const TIER_MARKS: Record<string, string> = {
  enhanced: '<path fill="currentColor" stroke="none" d="M12 4.4 19.6 12 12 19.6 4.4 12z"/>',
  elite: '<path fill="currentColor" stroke="none" d="M7 5.6 13.2 12 7 18.4 0.8 12z"/><path fill="currentColor" stroke="none" d="M17 5.6 23.2 12 17 18.4 10.8 12z"/>',
  champion: '<path fill="currentColor" stroke="none" d="M2.4 17.2 1.6 6.4l5.6 4.4L12 3.2l4.8 7.6 5.6-4.4-.8 10.8z"/><rect fill="currentColor" stroke="none" x="2.6" y="18.6" width="18.8" height="2.8" rx="1"/>',
  boss: '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M1.6 2.4 7.4 8h9.2l5.8-5.6-1.2 10.2-3.2 3v5.8H6v-5.8l-3.2-3zM8.6 11.2l3 1.6-.4 2.4H8.2zM15.4 11.2l-3 1.6.4 2.4h3z"/>',
};

/** Defences: health, armour, shield, regeneration, cloak (the wave bar's key word carries one). */
export const DEFENCE_MARKS: Record<string, string> = {
  health: '<path fill="currentColor" d="M12 20.6S2.6 15.4 2.6 9.2A4.9 4.9 0 0 1 12 6.8a4.9 4.9 0 0 1 9.4 2.4c0 6.2-9.4 11.4-9.4 11.4z"/>',
  armour: '<path d="M3.5 9.5 12 4.5l8.5 5v3.2L12 7.8l-8.5 4.9z"/><path d="M3.5 16.3 12 11.3l8.5 5v3.2L12 14.6l-8.5 4.9z"/>',
  shield: '<path d="M12 2.6 20.2 7.3v9.4L12 21.4 3.8 16.7V7.3z"/><path d="M8 9.2 12 7l4 2.2"/>',
  regeneration: '<path d="M1.8 13.2h4.6l2.2-5.6 3.4 10.6 2.6-7.4 1.6 2.4h5.8"/>',
  cloak: '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/><path d="M4 20.5 20 3.5"/>',
};

/** Targeting modes drawn so far (the screens agent completes the nine). */
export const TARGET_MARKS: Record<string, string> = {
  first: '<circle fill="currentColor" stroke="none" cx="3.6" cy="12" r="1.9"/><circle fill="currentColor" stroke="none" cx="9.4" cy="12" r="1.9"/><circle cx="17.8" cy="12" r="4.6"/><circle fill="currentColor" stroke="none" cx="17.8" cy="12" r="1.9"/><path d="M17.8 2v3M17.8 19v3"/>',
  last: '<circle cx="6.2" cy="12" r="4.6"/><circle fill="currentColor" stroke="none" cx="6.2" cy="12" r="1.9"/><circle fill="currentColor" stroke="none" cx="14.6" cy="12" r="1.9"/><circle fill="currentColor" stroke="none" cx="20.4" cy="12" r="1.9"/><path d="M6.2 2v3M6.2 19v3"/>',
  near: '<rect fill="currentColor" stroke="none" x="9" y="9" width="6" height="6" rx="1.2"/><circle cx="12" cy="12" r="9.4" stroke-dasharray="2.6 2.4"/><circle fill="currentColor" stroke="none" cx="18.2" cy="7.4" r="2"/>',
  strongest: '<rect x="1.8" y="7.4" width="20.4" height="9.2" rx="2"/><rect fill="currentColor" stroke="none" x="4" y="9.6" width="16" height="4.8" rx="1"/>',
  weakest: '<rect x="1.8" y="7.4" width="20.4" height="9.2" rx="2"/><rect fill="currentColor" stroke="none" x="4" y="9.6" width="4.2" height="4.8" rx="1"/>',
};

/** Weapon statuses on an enemy: stunned, slowed, marked, exposed, shredded. */
export const STATUS_MARKS: Record<string, string> = {
  stunned: '<path d="M3.6 14.4a8.4 4.2 0 0 0 16.8 0"/><path fill="currentColor" stroke="none" d="M5 6.6l1 2 2.2.3-1.6 1.5.4 2.2L5 11.5l-2 1.1.4-2.2-1.6-1.5 2.2-.3zM12 2.4l1 2 2.2.3-1.6 1.5.4 2.2-2-1.1-2 1.1.4-2.2-1.6-1.5 2.2-.3zM19 6.6l1 2 2.2.3-1.6 1.5.4 2.2-2-1.1-2 1.1.4-2.2-1.6-1.5 2.2-.3z"/>',
  slowed: '<circle cx="12" cy="4.6" r="2.4"/><path d="M12 7v14.2M7.6 10.6h8.8M3.6 14.4c.6 4 4 6.8 8.4 6.8s7.8-2.8 8.4-6.8"/><path d="M2 16.4l1.6-2 2.2 1.4M22 16.4l-1.6-2-2.2 1.4"/>',
  marked: '<circle cx="12" cy="13" r="7.4"/><path d="M12 2.2v4M12 19.8v2.6M1.6 13h3.2M19.2 13h3.2"/><circle fill="currentColor" stroke="none" cx="12" cy="13" r="2.4"/>',
  exposed: '<path d="M12 2.6 20.2 7.3v9.4L12 21.4 3.8 16.7V7.3z" stroke-dasharray="3.2 2.6"/><path d="M12 7.4v6.2"/><path d="M12 17.4h.01" stroke-width="3"/>',
  shredded: '<g transform="translate(0 0)"><path d="M3.5 9.5 12 4.5l8.5 5v3.2L12 7.8l-8.5 4.9z"/><path d="M3.5 16.3 12 11.3l8.5 5v3.2L12 14.6l-8.5 4.9z"/></g><path d="M14.6 2.4 10.6 11l3 1.4-3.4 9.4" stroke-width="1.7"/>',
  // Disrupted (Plasma): the shield's hexagon broken into two halves along a crack; it cannot regrow for a while
  disrupted: '<path d="M10.4 2.9 3.6 6.8v9.4l6.8 3.9-1.2-4.7 2.2-4.2-2.4-2.8z"/><path d="M13.6 2.9l6.8 3.9v9.4l-6.8 3.9-1.2-4.7 2.2-4.2-2.4-2.8z"/>',
};


const F = 'fill="currentColor" stroke="none"';

// the nine targeting modes by their fight ids ('strong' Strongest, 'weak' Weakest, 'thickest' Crowd); the four kept
// from the design ('first', 'last', 'strongest', 'weakest') stay above under their first names
Object.assign(TARGET_MARKS, {
  strong: TARGET_MARKS.strongest,
  weak: TARGET_MARKS.weakest,
  fast: `<path ${F} d="M22.5 12 11 5.2l2.6 6.8-2.6 6.8z"/><path d="M1.8 8.2h6.4M1 12h8.6M1.8 15.8h6.4"/>`,
  support: `<path ${F} d="M9.6 3.4h4.8v6.2h6.2v4.8h-6.2v6.2H9.6v-6.2H3.4V9.6h6.2z"/><circle cx="12" cy="12" r="11" stroke-dasharray="2.4 2.6" stroke-width="1.6"/>`,
  shielded: DEFENCE_MARKS.shield,
  armoured: DEFENCE_MARKS.armour,
  thickest: ARCHETYPE_MARKS.swarm,
});

/** The six bosses, by id: big solid silhouettes, each its own outline. */
export const BOSS_MARKS: Record<string, string> = {
  // a body with a curved blade above
  harvester: `<path ${F} d="M3 4.2c5.4-3.4 13.6-2.6 18 2.4-4.6-1.8-10-1.6-14.2 1.2z"/><path ${F} d="M6.4 11.2h11.2l2 9.6H4.4z"/><path d="M12 7.6v3.6"/>`,
  // a long armoured back in layered plates
  leviathan: `<path ${F} d="M1.4 18.6c1.2-6.8 5.6-10.6 10.6-10.6s9.4 3.8 10.6 10.6z"/><path d="M5.6 14.8c3.8-2.6 9-2.6 12.8 0M8.4 11.2c2.4-1.4 4.8-1.4 7.2 0" stroke="#0b1018" stroke-width="1.6"/><path d="M1 21.4h22"/>`,
  // a great hexagon shield with its core
  aegis: `<path ${F} fill-rule="evenodd" d="M12 1.4 21.6 6.9v10.2L12 22.6 2.4 17.1V6.9zM12 7.6a4.4 4.4 0 1 0 0 8.8 4.4 4.4 0 1 0 0-8.8z"/><circle ${F} cx="12" cy="12" r="2"/>`,
  // three cells of a comb
  hive: `<path ${F} d="M7 2.4 11.2 4.8v4.8L7 12 2.8 9.6V4.8zM17 2.4l4.2 2.4v4.8L17 12l-4.2-2.4V4.8zM12 11.4l4.2 2.4v4.8L12 21.2l-4.2-2.4v-4.8z"/>`,
  // a tall figure inside a wide ring, two guards
  overlord: `<circle cx="12" cy="12" r="10.4" stroke-dasharray="3 2.4"/><circle ${F} cx="12" cy="7.4" r="2.8"/><path ${F} d="M7.6 19.6v-3.4c0-2.6 2-4.4 4.4-4.4s4.4 1.8 4.4 4.4v3.4z"/>`,
  // three stacked blocks, one per phase
  colossus: `<rect ${F} x="8" y="1.6" width="8" height="5.4" rx="1"/><rect ${F} x="5" y="8.2" width="14" height="5.8" rx="1"/><rect ${F} x="2" y="15.2" width="20" height="6.8" rx="1"/>`,
};

/** The four kinds of offspring (Splitlings, Drones, Hatchlings, Sparks): small marks with an open ring round them. */
export const OFFSPRING_MARKS: Record<string, string> = {
  splitling: `<path ${F} d="M11 6.4a5.6 5.6 0 0 0 0 11.2z"/><path d="M14 6.6a5.6 5.6 0 0 1 0 10.8" stroke-dasharray="2 2"/>`,
  drone: `<rect ${F} x="7" y="9.6" width="10" height="7.6" rx="1.6"/><path d="M4 6.4h7M13 6.4h7M12 6.4v3.2"/>`,
  hatchling: `<path ${F} d="M12 4.2c3.6 0 6 4.4 6 8.6a6 6 0 0 1-12 0c0-4.2 2.4-8.6 6-8.6z"/><path d="M8.4 12.6l2 1.4 1.6-1.6 1.6 1.6 2-1.4" stroke="#0b1018" stroke-width="1.6"/>`,
  spark: `<path ${F} d="M12 2.4 14 10l7.6 2-7.6 2L12 21.6 10 14l-7.6-2L10 10z"/>`,
};

/** The other things the card and the wave bar name: repair (an enemy mends itself or others), protection (an aura
 *  that cuts the damage of those near it), offspring (it releases others). */
Object.assign(DEFENCE_MARKS, {
  repair: `<path d="M20.4 12A8.4 8.4 0 1 1 16.6 5"/><path d="M14.6 2.4l2.6 2.8-3 2.2"/><path ${F} d="M10.6 8.2h2.8v2.4h2.4v2.8h-2.4v2.4h-2.8v-2.4H8.2v-2.8h2.4z"/>`,
  protection: `<path d="M2 11.6a10 10 0 0 1 20 0"/><circle ${F} cx="6.4" cy="17.4" r="2.4"/><circle ${F} cx="12" cy="15.6" r="2.4"/><circle ${F} cx="17.6" cy="17.4" r="2.4"/>`,
  spawn: OFFSPRING_MARKS.spark.replace('M12 2.4', 'M12 2.4'),
});

/** The wave bar's defence words (contract DefenceWord) by their mark. */
export const WORD_MARKS: Record<string, string> = {
  ARMOUR: DEFENCE_MARKS.armour,
  SHIELD: DEFENCE_MARKS.shield,
  REPAIR: DEFENCE_MARKS.repair,
  CROWD: ARCHETYPE_MARKS.swarm,
  SPEED: TARGET_MARKS.fast,
  HEALTH: DEFENCE_MARKS.health,
  HIDDEN: DEFENCE_MARKS.cloak,
  SPAWN: ARCHETYPE_MARKS.carrier,
  SUPPORT: ARCHETYPE_MARKS.medic,
  BOSS: TIER_MARKS.boss,
};
