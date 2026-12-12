// Corrosion: its tree e:corrosion. A STUB (ELEMENTS_BUILD.md, "How to build an element"): the specification's node names,
// kinds and branches only, so that the game can list all eight elements. Owner: the Corrosion owner, who replaces this
// file with the real data (stats, mechanics, texts) and keeps the node ids (they are the slugs of the names).
import { stubElement } from './kit';

export const ELEMENT = stubElement({
  id: 'corrosion', name: 'Corrosion', meter: 'Corrosion',
  line: 'Attacks wear down an enemy\'s armour, more with every hit.',
  role: 'Anti-armour, support', counters: ['Bulwarks', 'armoured elites', 'Guardians', 'armoured bosses'], colour: 'yellow-green',
  branches: [
    { id: 'armour-dissolution', name: 'Armour Dissolution', focus: 'The most armour taken away', nodes: [['attribute', 'Corrosive Potency'], ['enhancement', 'Material Penetration'], ['enhancement', 'Persistent Erosion'], ['mechanic', 'Exposed Structure'], ['keystone', 'Armour Dissolution']] },
    { id: 'acid-pools', name: 'Acid Pools', focus: 'Acid on the ground that wears armour down', nodes: [['attribute', 'Acid Potency'], ['mechanic', 'Corrosive Residue'], ['enhancement', 'Pool Expansion'], ['enhancement', 'Persistent Acid'], ['keystone', 'Acid Wasteland']] },
    { id: 'structural-failure', name: 'Structural Failure', focus: 'Corrosion turned into explosions', nodes: [['attribute', 'Structural Weakness'], ['mechanic', 'Material Fatigue', 3], ['mechanic', 'Critical Degradation'], ['enhancement', 'Fragmentation'], ['keystone', 'Structural Collapse']] },
  ],
});
