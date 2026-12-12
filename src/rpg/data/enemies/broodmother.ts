// The Broodmother, spawner family. Owner: the owner of Carrier and Broodmother (ENEMIES_BUILD.md).
// Numbers (the brief's settled table, row "Offspring"; plan-overrides.json; COMBAT.md section 3): four Grunts of
// health, half a Grunt's speed, Low armour (1 reference hit), no shield, no repair. It lays 2 Hatchlings (10% of a
// Grunt's health each) behind itself every 4 s, 12 at most in its life, through the core 'lay' ability: laying pauses
// while it is stunned or frozen and stops the moment it dies (what it did not lay is never laid); the 12 count every
// Hatchling it laid, also one the alive limit later dropped. EnemyView.offspringLeft is what it can still lay
// (12, 10, ... 0): the renderer's six cradles of two.
// `back` 0.45 tile: a Hatchling appears at the end of the chute (ART_B), the second 0.12 tile behind the first.
// The first laying comes 2 to 4 s after it appears (the core's random first phase), then every 4 s.
// Threat 5 is COMBAT's and WAVES' (offspring included); gold, gate, radius and pack as ENGINE's stub set them.
// Volatile and Accelerated never go on a spawner (the specification's section 9; WAVES' `notOn` says the same).
import type { EnemyDef } from '../../contract';
import { ARMOUR, defineEnemy } from './kit';

export const BROOD = { every: 4, count: 2, max: 12 } as const;

export const ENEMY: EnemyDef = defineEnemy({
  id: 'broodmother', family: 'spawner', name: 'Broodmother', plural: 'Broodmothers',
  line: 'A slow hauler that lays eggs from the cradles on its back.',
  rule: 'Lays 2 Hatchlings behind itself every 4 s, 12 at most; stops when it dies.',
  word: 'SPAWN',
  hp: 4, speed: 0.5, armour: ARMOUR.low, shield: 0, repair: 0,
  abilities: [{ id: 'lay', of: 'hatchling', every: BROOD.every, count: BROOD.count, max: BROOD.max, hp: 0.1, spacing: 0.12, back: 0.45 }],
  noModifiers: ['volatile', 'accelerated'],
  threat: 5, gold: 5, gate: 4, radius: 0.26, pack: 1, art: 'brute',
});
