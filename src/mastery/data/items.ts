// Items: what the old perk picks became. Owner: the mastery design. PLACEHOLDER until the design lands.
import type { ItemDef, ItemRules } from '../contract';

export const ITEM_RULES: ItemRules = { slotsAtLevel: [1, 10, 20, 40, 60], unfitPause: 2, stackOnOneMachine: true };

export const ITEMS: readonly ItemDef[] = [
  { id: 'dmg', name: 'Hollow Points', rarity: 'common', kind: 'fit', perk: 'dmg',
    line: 'This machine deals 15% more damage.', rule: 'All weapons of this machine deal 15% more damage.', numbers: { damage_mul: 1.15 } },
];
