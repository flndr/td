// Electricity: its tree e:electricity. A STUB (ELEMENTS_BUILD.md, "How to build an element"): the specification's node names,
// kinds and branches only, so that the game can list all eight elements. Owner: the Electricity owner, who replaces this
// file with the real data (stats, mechanics, texts) and keeps the node ids (they are the slugs of the names).
import { stubElement } from './kit';

export const ELEMENT = stubElement({
  id: 'electricity', name: 'Electricity', meter: 'Voltage',
  line: 'Attacks build up voltage and deal more damage to energy shields.',
  role: 'Anti-shield, chain damage', counters: ['Sentinels', 'shielded elites', 'Swarms', 'tight groups'], colour: 'yellow and white',
  branches: [
    { id: 'chain-reaction', name: 'Chain Reaction', focus: 'Electricity that jumps between enemies', nodes: [['attribute', 'Conductivity'], ['mechanic', 'Electrical Transmission'], ['enhancement', 'Extended Conductivity'], ['mechanic', 'Death Discharge', 3], ['keystone', 'Supercharge']] },
    { id: 'overload', name: 'Overload', focus: 'Voltage stored until it explodes', nodes: [['attribute', 'Charge Capacity'], ['mechanic', 'Critical Voltage'], ['enhancement', 'Shield Overload'], ['enhancement', 'Discharge Expansion'], ['keystone', 'Critical Overload']] },
    { id: 'static-field', name: 'Static Field', focus: 'Electrical fields that stay', nodes: [['attribute', 'Residual Charge'], ['mechanic', 'Ground Discharge'], ['enhancement', 'Field Expansion'], ['enhancement', 'Persistent Voltage'], ['keystone', 'Lightning Field']] },
  ],
});
