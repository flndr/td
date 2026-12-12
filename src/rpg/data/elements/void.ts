// Void: its tree e:void. A STUB (ELEMENTS_BUILD.md, "How to build an element"): the specification's node names,
// kinds and branches only, so that the game can list all eight elements. Owner: the Void owner, who replaces this
// file with the real data (stats, mechanics, texts) and keeps the node ids (they are the slugs of the names).
import { stubElement } from './kit';

export const ELEMENT = stubElement({
  id: 'void', name: 'Void', meter: 'Decay',
  line: 'Attacks apply decay, which deals damage partly by the enemy\'s maximum health.',
  role: 'Heavy enemies and bosses', counters: ['Juggernauts', 'Broodmothers', 'high-health elites', 'bosses'], colour: 'indigo and black',
  branches: [
    { id: 'consumption', name: 'Consumption', focus: 'Lasting health decay', nodes: [['attribute', 'Decay Potency'], ['enhancement', 'Persistent Decay'], ['mechanic', 'Accelerated Consumption'], ['enhancement', 'Deep Consumption'], ['keystone', 'Oblivion']] },
    { id: 'collapse', name: 'Collapse', focus: 'Void implosions', nodes: [['attribute', 'Void Accumulation'], ['mechanic', 'Destabilization', 3], ['mechanic', 'Critical Instability'], ['enhancement', 'Collapse Expansion'], ['keystone', 'Void Collapse']] },
    { id: 'rift', name: 'Rift', focus: 'Decay zones that stay', nodes: [['attribute', 'Void Persistence'], ['mechanic', 'Death Rift'], ['enhancement', 'Rift Expansion'], ['enhancement', 'Rift Stability'], ['keystone', 'Endless Rift']] },
  ],
});
