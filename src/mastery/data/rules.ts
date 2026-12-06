// Tower Mastery rules and numbers. Owner: the mastery design. PLACEHOLDER values until the design lands.
import type { CoreText, MasteryRules, PresetBuild } from '../contract';

const core = (what: string): [CoreText, CoreText, CoreText, CoreText, CoreText, CoreText] => [
  { name: `${what} I`, line: 'Installs it.' }, { name: `${what} II`, line: 'Stronger.' }, { name: `${what} III`, line: 'Stronger.' },
  { name: `${what} IV`, line: 'Stronger.' }, { name: `${what} V`, line: 'Stronger.' }, { name: `${what} VI`, line: 'Stronger.' },
];

export const MASTERY_RULES: MasteryRules = {
  machine: { name: 'Machine', line: 'One machine. What it becomes is up to you.' },
  worldAges: [
    { id: 'industrial', name: 'Industrial Age', frame: 'Steam frame' },
    { id: 'modern', name: 'Modern Age', frame: 'Servo frame' },
    { id: 'future', name: 'Future', frame: 'Neural frame' },
  ],
  gradeAge: [0, 0, 1, 1, 2, 2],
  levelCapByWorldAge: [20, 40, 60],
  laneOrder: ['treasury', 'rally', 'shooter', 'marksman', 'bombard', 'plague', 'snare', 'storm'],
  pointCap: 60,
  cost: { core: [1, 2, 2, 2, 3, 3], tier: [1, 1, 2, 2, 3], synergy: [2, 3, 4] },
  levelGold: { base: 40, growth: 1.22 },
  perLevel: { damagePct: 4 },
  lanes: {
    shooter: { title: 'Shooter', installs: 'A fast single-target weapon.', core: core('Shooter') },
    bombard: { title: 'Bombard', installs: 'A shell that bursts on impact.', core: core('Bombard') },
    snare: { title: 'Snare', installs: 'A field that slows what walks through.', core: core('Snare') },
    treasury: { title: 'Treasury', installs: 'A workshop that earns gold.', core: core('Treasury') },
    marksman: { title: 'Marksman', installs: 'A slow, heavy shot at long range.', core: core('Marksman') },
    rally: { title: 'Rally', installs: 'A signal that strengthens machines nearby.', core: core('Rally') },
    plague: { title: 'Plague', installs: 'Clouds that poison over time.', core: core('Plague') },
    storm: { title: 'Storm', installs: 'Lightning that jumps between enemies.', core: core('Storm') },
  },
  text: {},
};

export const PRESET_BUILDS: readonly PresetBuild[] = [];
