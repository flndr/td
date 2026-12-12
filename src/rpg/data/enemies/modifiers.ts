// The eight modifiers and the four tiers (ENEMIES_BUILD.md, "How to write a modifier"; the brief's rows "Modifiers and
// tiers", "Shields", "Repair", "Status resistance", "Offspring"). Owner: the modifier owner.
//
// A modifier is numbers only: the core (src/rpg/sim/enemies/core/compose.ts) multiplies health and speed, adds armour
// (reference hits), shield (a share of health) and repair (a share a second), multiplies status durations and slow
// strength, and appends abilities (Volatile's Sparks). It then clamps the result: armour at most ARMOUR_CAP, shield at
// most 3x health, speed at most 3 Grunts, status multipliers never below 0.5, and all repair an enemy receives stays
// under the one cap of 10% of its health a second (rules.ts REPAIR_CAP). Offspring never carry a modifier.
//
// Where each modifier may go mirrors the wave generator's rules (src/rpg/data/waves/index.ts MODIFIERS.notOn), so the
// fight refuses what the generator never offers. Shields add up (Sentinel 1 + Energized 0.5 would be 1.5), but the
// generator never puts Energized on the two shielded archetypes and neither does this data.
//
// Debut waves are the generator's (Reinforced 19, then one every two to four waves from 52 to 66).
import { MODIFIER_IDS, type FamilyId, type ModifierDef, type ModifierId, type TierDef, type TierId } from '../../contract';
import { ARMOUR_CAP } from './kit';

/** Families that never walk faster (the brief: never on offspring, Runners, Phantoms, spawners or supports). */
const NEVER_FAST: readonly FamilyId[] = ['offspring', 'spawner', 'support'];

/** Checks the fairness numbers of a modifier, then returns it. */
export function defineModifier(m: ModifierDef): ModifierDef {
  const bad = (why: string): never => { throw new Error(`modifier '${m.id}': ${why}`); };
  if ((m.hp ?? 1) < 1) bad('health may only grow');
  if ((m.speed ?? 1) < 1 || (m.speed ?? 1) > 1.5) bad('speed between x1 and x1.5');
  if ((m.armour ?? 0) < 0 || (m.armour ?? 0) > ARMOUR_CAP) bad(`armour 0 to ${ARMOUR_CAP} reference hits`);
  if ((m.shield ?? 0) < 0 || (m.shield ?? 0) > 1) bad('shield 0 to 1 times its health');
  if ((m.repair ?? 0) < 0 || (m.repair ?? 0) > 0.1) bad('repair 0 to 10% a second');
  if ((m.statusTime ?? 1) < 0.5 || (m.statusTime ?? 1) > 1) bad('status durations x0.5 to x1');
  if ((m.slowPower ?? 1) < 0.5 || (m.slowPower ?? 1) > 1) bad('slow strength x0.5 to x1');
  if ((m.speed ?? 1) > 1) for (const f of NEVER_FAST) if (!m.notFamilies?.includes(f)) bad(`a faster modifier must refuse the family '${f}'`);
  if (m.abilities?.some((a) => a.id === 'onDeath' || a.id === 'lay') && !m.notFamilies?.includes('spawner')) bad('a spawning modifier never goes on a spawner');
  if (/—/.test(m.name + m.line)) bad('no em dashes in player-facing text');
  return m;
}

export const MODIFIERS: Readonly<Record<ModifierId, ModifierDef>> = {
  reinforced: defineModifier({
    id: 'reinforced', name: 'Reinforced', mark: 'reinforced', from: 19, threat: 1.5,
    line: '60% more health.',
    hp: 1.6,
    group: 'durability',
  }),
  hardened: defineModifier({
    id: 'hardened', name: 'Hardened', mark: 'hardened', from: 52, threat: 1.5,
    line: "Armour one step up: every hit loses 2 standard bullets' worth more, but still keeps at least a quarter.",
    armour: 2,
    group: 'durability',
    notEnemies: ['swarm'],
  }),
  energized: defineModifier({
    id: 'energized', name: 'Energized', mark: 'energized', from: 54, threat: 1.5,
    line: 'An energy shield of half its health. It comes back 1 s after the last hit, half of it a second.',
    shield: 0.5,
    group: 'durability',
    notEnemies: ['sentinel', 'guardian'],
  }),
  regenerative: defineModifier({
    id: 'regenerative', name: 'Regenerative', mark: 'regenerative', from: 56, threat: 1.35,
    line: 'Repairs 1.5% of its health a second, never above full.',
    repair: 0.015,
    group: 'durability',
    notEnemies: ['revenant', 'swarm'],
  }),
  accelerated: defineModifier({
    id: 'accelerated', name: 'Accelerated', mark: 'accelerated', from: 58, threat: 1.2,
    line: 'Walks 30% faster.',
    speed: 1.3,
    group: 'mobility',
    // never fast and doubly tough; never with Unstoppable (waves.json): the one source, the generator reads it
    withMost: { group: 'durability', most: 1 },
    notWith: ['unstoppable'],
    notFamilies: NEVER_FAST,
    notEnemies: ['runner', 'phantom', 'swarm'],
  }),
  resistant: defineModifier({
    id: 'resistant', name: 'Resistant', mark: 'resistant', from: 62, threat: 1.15,
    line: 'Stuns, slows and burning on it last half as long.',
    statusTime: 0.5,
    group: 'control',
  }),
  unstoppable: defineModifier({
    id: 'unstoppable', name: 'Unstoppable', mark: 'unstoppable', from: 64, threat: 1.15,
    line: 'Slows on it are half as strong: a 40% slow becomes 20%.',
    slowPower: 0.5,
    group: 'control',
    notWith: ['accelerated'],
    notEnemies: ['runner', 'phantom'],
  }),
  volatile: defineModifier({
    id: 'volatile', name: 'Volatile', mark: 'volatile', from: 66, threat: 1,
    line: "When it dies, 3 Sparks (20% of a Grunt's health each, slower than a Grunt) break out at and behind it.",
    abilities: [{ id: 'onDeath', of: 'spark', count: 3, hp: 0.2, spacing: 0.17, back: 0 }],
    group: 'spawn',
    notFamilies: ['offspring', 'spawner', 'boss'],
    notEnemies: ['swarm'],
  }),
};

/** How a tier is drawn: its outline, whether it wears the crown mark, whether it gets its own health bar at the top
 *  of the screen (the renderer and the screens read these; the fight already sizes `EnemyView.r` by `size`). */
export type TierOutline = 'none' | 'thin' | 'double';
export interface TierCard extends TierDef {
  /** Player-facing name and the one line of the enemy card. */
  readonly name: string;
  readonly line: string;
  readonly outline: TierOutline;
  readonly crown: boolean;
  readonly ownBar: boolean;
}

export const TIERS: Readonly<Record<TierId, TierCard>> = {
  normal: { id: 'normal', mods: 0, hp: 1, size: 1, from: 1, name: 'Normal', line: '', outline: 'none', crown: false, ownBar: false },
  enhanced: {
    id: 'enhanced', mods: 1, hp: 1, size: 1, from: 19, name: 'Enhanced',
    line: 'Carries one modifier: a thin light outline and its mark.', outline: 'thin', crown: false, ownBar: false,
  },
  elite: {
    id: 'elite', mods: 2, hp: 1, size: 1.2, from: 71, name: 'Elite',
    line: 'Carries two modifiers: 20% larger, a bright double outline.', outline: 'double', crown: false, ownBar: false,
  },
  champion: {
    id: 'champion', mods: 3, hp: 1.5, size: 1.35, from: 90, name: 'Champion',
    line: 'Carries three modifiers and half as much health again: 35% larger, a crown, its own health bar.', outline: 'double', crown: true, ownBar: true,
  },
};

/** The marks of an enemy's modifiers (EnemyView.mods, bit i = MODIFIER_IDS[i]) in order, for the board and the card.
 *  Returns how many it wrote into `out` (no allocation per frame). */
export function modifierMarks(mask: number, out: string[]): number {
  let n = 0;
  for (let i = 0; i < MODIFIER_IDS.length; i++) if (mask & (1 << i)) out[n++] = MODIFIERS[MODIFIER_IDS[i]].mark;
  return n;
}
