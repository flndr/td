// Gravity: its tree e:gravity. A STUB (ELEMENTS_BUILD.md, "How to build an element"): the specification's node names,
// kinds and branches only, so that the game can list all eight elements. Owner: the Gravity owner, who replaces this
// file with the real data (stats, mechanics, texts) and keeps the node ids (they are the slugs of the names).
import { stubElement } from './kit';

export const ELEMENT = stubElement({
  id: 'gravity', name: 'Gravity', meter: 'Pressure',
  line: 'Attacks build up pressure, which slows enemies down.',
  role: 'Positioning and grouping', counters: ['Runners', 'Swarms', 'mixed groups', 'spawning enemies'], colour: 'purple',
  branches: [
    { id: 'attraction', name: 'Attraction', focus: 'Pulling enemies together', nodes: [['attribute', 'Gravitational Force'], ['mechanic', 'Attraction Pulse'], ['enhancement', 'Attraction Radius'], ['enhancement', 'Sustained Attraction'], ['keystone', 'Singularity']] },
    { id: 'compression', name: 'Compression', focus: 'Pressure turned into implosions', nodes: [['attribute', 'Gravitational Pressure'], ['mechanic', 'Compression', 3], ['mechanic', 'Critical Mass'], ['enhancement', 'Implosion Expansion'], ['keystone', 'Gravitational Collapse']] },
    { id: 'displacement', name: 'Displacement', focus: 'Lasting movement control', nodes: [['attribute', 'Gravitational Resistance'], ['mechanic', 'Reverse Pull'], ['enhancement', 'Displacement Strength'], ['enhancement', 'Persistent Well'], ['keystone', 'Temporal Well']] },
  ],
});
