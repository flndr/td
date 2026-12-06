// The Stone Age: tower forms, units, boss and the Greenwood board. Baked by `bun art/bake.ts stone`.
import board from './board.js';
import { TOWERS } from './towers.js';
import { UNITS, BOSS } from './units.js';
export default {
  age: 'stone',
  name: 'Stone Age',
  towers: TOWERS,
  units: UNITS,
  boss: BOSS,
  board,
};
