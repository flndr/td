// Radiation: its tree e:radiation. A STUB (ELEMENTS_BUILD.md, "How to build an element"): the specification's node names,
// kinds and branches only, so that the game can list all eight elements. Owner: the Radiation owner, who replaces this
// file with the real data (stats, mechanics, texts) and keeps the node ids (they are the slugs of the names).
import { stubElement } from './kit';

export const ELEMENT = stubElement({
  id: 'radiation', name: 'Radiation', meter: 'Contamination',
  line: 'Attacks contaminate enemies: they take more damage and heal less.',
  role: 'Vulnerability, healing cut', counters: ['Medics', 'Revenants', 'Guardians', 'regenerating elites'], colour: 'amber',
  branches: [
    { id: 'contagion', name: 'Contagion', focus: 'Vulnerability that spreads', nodes: [['attribute', 'Radiation Exposure'], ['mechanic', 'Contamination Transfer'], ['mechanic', 'Death Contamination', 3], ['enhancement', 'Exposure Radius'], ['keystone', 'Contagion']] },
    { id: 'critical-mass', name: 'Critical Mass', focus: 'Radioactive explosions', nodes: [['attribute', 'Radiation Intensity'], ['enhancement', 'Exposure Capacity'], ['mechanic', 'Critical Exposure'], ['enhancement', 'Radioactive Burst'], ['keystone', 'Critical Mass']] },
    { id: 'fallout', name: 'Fallout', focus: 'Radioactive areas that stay', nodes: [['attribute', 'Persistent Radiation'], ['mechanic', 'Radioactive Residue'], ['enhancement', 'Fallout Expansion'], ['enhancement', 'Persistent Fallout'], ['keystone', 'Nuclear Fallout']] },
  ],
});
