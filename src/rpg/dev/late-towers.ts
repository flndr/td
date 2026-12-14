// The late board's towers as plain data (no imports: the build config reads it to ship exactly the pictures these
// towers use). 12 Gunners in as many combinations, and two towers of every other gun in two of their forms
// (without a second weapon). Owner: PAGE.

export interface LateTower { weapon: 'gunner' | 'cannon' | 'missile' | 'railgun' | 'arc' | 'beam' | 'plasma'; spec: string; secondary: 'cannon' | 'missile' | 'railgun' | 'arc' | 'beam' | 'plasma' | null }

export const LATE_TOWERS: LateTower[] = [
  { weapon: 'gunner', spec: 'rapid', secondary: 'arc' },
  { weapon: 'gunner', spec: 'heavy', secondary: 'cannon' },
  { weapon: 'gunner', spec: 'precision', secondary: 'railgun' },
  { weapon: 'gunner', spec: 'rapid', secondary: 'plasma' },
  { weapon: 'gunner', spec: 'heavy', secondary: 'missile' },
  { weapon: 'gunner', spec: 'precision', secondary: 'beam' },
  { weapon: 'gunner', spec: 'rapid', secondary: null },
  { weapon: 'gunner', spec: 'heavy', secondary: 'arc' },
  { weapon: 'gunner', spec: 'precision', secondary: 'plasma' },
  { weapon: 'gunner', spec: 'rapid', secondary: 'cannon' },
  { weapon: 'gunner', spec: 'heavy', secondary: null },
  { weapon: 'gunner', spec: 'precision', secondary: 'missile' },
  { weapon: 'cannon', spec: 'heavy', secondary: null },
  { weapon: 'cannon', spec: 'cluster', secondary: null },
  { weapon: 'missile', spec: 'swarm', secondary: null },
  { weapon: 'missile', spec: 'cruise', secondary: null },
  { weapon: 'railgun', spec: 'velocity', secondary: null },
  { weapon: 'railgun', spec: 'mass', secondary: null },
  { weapon: 'arc', spec: 'chain', secondary: null },
  { weapon: 'arc', spec: 'voltage', secondary: null },
  { weapon: 'beam', spec: 'focus', secondary: null },
  { weapon: 'beam', spec: 'sweep', secondary: null },
  { weapon: 'plasma', spec: 'heavy', secondary: null },
  { weapon: 'plasma', spec: 'containment', secondary: null },
];
