// Frost: its tree e:frost. A STUB (ELEMENTS_BUILD.md, "How to build an element"): the specification's node names,
// kinds and branches only, so that the game can list all eight elements. Owner: the Frost owner, who replaces this
// file with the real data (stats, mechanics, texts) and keeps the node ids (they are the slugs of the names).
import { stubElement } from './kit';

export const ELEMENT = stubElement({
  id: 'frost', name: 'Frost', meter: 'Chill',
  line: 'Attacks build up chill, which slows; enough chill freezes an enemy for a moment.',
  role: 'Movement control', counters: ['Runners', 'Swarms', 'fast elites'], colour: 'cyan and blue',
  branches: [
    { id: 'shatter', name: 'Shatter', focus: 'Frozen enemies turned into burst damage', nodes: [['attribute', 'Brittle Ice'], ['enhancement', 'Ice Fracture'], ['mechanic', 'Death Shatter'], ['enhancement', 'Fragment Expansion'], ['keystone', 'Crystalline Rupture']] },
    { id: 'permafrost', name: 'Permafrost', focus: 'Frozen ground that stays', nodes: [['attribute', 'Persistent Chill'], ['mechanic', 'Frozen Residue'], ['enhancement', 'Frost Coverage'], ['enhancement', 'Glacial Persistence'], ['keystone', 'Permafrost']] },
    { id: 'deep-freeze', name: 'Deep Freeze', focus: 'The most movement control', nodes: [['attribute', 'Cooling Efficiency'], ['enhancement', 'Deep Chill'], ['enhancement', 'Cryogenic Threshold', 1], ['enhancement', 'Frozen Duration'], ['keystone', 'Absolute Zero']] },
  ],
});
