// Tower Mastery rules and numbers. Owner: the mastery design. PLACEHOLDER values until the design lands.
import type { MasteryRules, PresetBuild } from '../contract';

export const MASTERY_RULES: MasteryRules = {
  laneOrder: ['treasury', 'rally', 'shooter', 'marksman', 'bombard', 'plague', 'snare', 'storm'],
  pointCap: 60,
  levelCapByWorldAge: [10, 20, 30, 40, 50, 60],
  aheadAges: 1,
  cost: { spine: [1, 2, 2, 2, 3, 3], tier: [1, 1, 2, 2, 3], synergy: [2, 3, 4] },
  levelGold: { base: 40, growth: 1.22 },
  perLevel: { damagePct: 4 },
  lanes: {
    shooter: { title: 'Shooter', installs: 'A fast single-target weapon.' },
    bombard: { title: 'Bombard', installs: 'A shell that bursts on impact.' },
    snare: { title: 'Snare', installs: 'A field that slows what walks through.' },
    treasury: { title: 'Treasury', installs: 'A workshop that earns gold.' },
    marksman: { title: 'Marksman', installs: 'A slow, heavy shot at long range.' },
    rally: { title: 'Rally', installs: 'A signal that strengthens towers nearby.' },
    plague: { title: 'Plague', installs: 'Clouds that poison over time.' },
    storm: { title: 'Storm', installs: 'Lightning that jumps between enemies.' },
  },
};

export const PRESET_BUILDS: readonly PresetBuild[] = [];
