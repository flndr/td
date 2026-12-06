// Synergy nodes between neighbouring lanes. Owner: the mastery design. PLACEHOLDER until the design lands.
import type { SynergyDef } from '../contract';

export const SYNERGIES: readonly SynergyDef[] = [
  { id: 'syn:snare+storm:1', a: 'snare', b: 'storm', rank: 1, column: 3, name: 'Conductive Frost',
    line: 'Lightning jumps one enemy further through slowed enemies.',
    rule: 'While an enemy is Slowed, a lightning jump that hits it may jump 1 more time.', numbers: { extra_jumps: 1 } },
];
