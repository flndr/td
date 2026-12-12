// Fire: its tree e:fire. A STUB (ELEMENTS_BUILD.md, "How to build an element"): the specification's node names,
// kinds and branches only, so that the game can list all eight elements. Owner: the Fire owner, who replaces this
// file with the real data (stats, mechanics, texts) and keeps the node ids (they are the slugs of the names).
import { stubElement } from './kit';

export const ELEMENT = stubElement({
  id: 'fire', name: 'Fire', meter: 'Heat',
  line: 'Attacks build up heat; enough heat sets an enemy burning.',
  role: 'Burst damage, explosions', counters: ['Juggernauts', 'Swarms', 'Splitters', 'Carriers', 'dense groups'], colour: 'orange and red',
  branches: [
    { id: 'combustion', name: 'Combustion', focus: 'Accumulated heat turned into explosions', nodes: [['attribute', 'Thermal Potency'], ['mechanic', 'Critical Temperature'], ['enhancement', 'Volatile Heat'], ['enhancement', 'Blast Expansion'], ['keystone', 'Chain Combustion']] },
    { id: 'scorched-earth', name: 'Scorched Earth', focus: 'Burning areas that stay', nodes: [['attribute', 'Persistent Flame'], ['mechanic', 'Burning Residue'], ['enhancement', 'Expanding Flames'], ['enhancement', 'Sustained Inferno'], ['keystone', 'Scorched Earth']] },
    { id: 'wildfire', name: 'Wildfire', focus: 'Burning that spreads', nodes: [['attribute', 'Flame Intensity'], ['mechanic', 'Flame Transmission'], ['mechanic', 'Death Ignition', 3], ['enhancement', 'Expanding Wildfire'], ['keystone', 'Firestorm']] },
  ],
});
