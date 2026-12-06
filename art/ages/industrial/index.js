// The Industrial Age (around 1880): tower forms, units, boss and the Greenwood board.
// Baked by `bun art/bake.ts industrial`.
import board from './board.js';
import { TOWERS } from './towers.js';
import { UNITS, BOSS } from './units.js';
export default {
  age: 'industrial',
  name: 'Industrial Age',
  towers: TOWERS,
  units: UNITS,
  boss: BOSS,
  board,
};
