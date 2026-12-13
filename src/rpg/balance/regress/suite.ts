// The regression suite (owner: REGRESS): which stored scenarios are guarded, what each covers of the owner's brief
// section 23, the figures read on top of the standard ones, and the relations between scenarios (natural counters,
// equal investment). The scenarios themselves are JSON under balance/scenarios/regress/ and stress/.
//
// Browser-safe: data only.
import type { FigureDef, RelationDef, SuiteEntry } from './types';

const el = (element: string, field: string, label: string, unit = 'count'): FigureDef =>
  ({ key: `${element}.${field}`, label: `${element}: ${label}`, path: `telemetry.elements.${element}.${field}`, unit });
const en = (enemy: string, field: string, label: string, unit = 'count'): FigureDef =>
  ({ key: `${enemy}.${field}`, label: `${enemy}: ${label}`, path: `telemetry.enemies.${enemy}.${field}`, unit });
const tw = (i: number, field: string, label: string, unit = 'count'): FigureDef =>
  ({ key: `t${i}.${field}`, label: `tower ${i}: ${label}`, path: `telemetry.towers.${i}.${field}`, unit });
const fig = (key: string, path: string, label: string, unit = 'count'): FigureDef => ({ key, label, path, unit });

const ATTACKS = tw(0, 'attacks.performed', 'attacks');
const EDPS = tw(0, 'effectiveDps', 'effective damage a second', 'damage');

/** Every scenario of the regression suite, by section. */
const CORE: readonly SuiteEntry[] = [
  // base combat
  { scenario: 'rg-base-direct', section: 'base', covers: 'direct damage', quick: true, extra: [ATTACKS, fig('crits', 'telemetry.damage.critical.hits', 'critical hits')] },
  { scenario: 'rg-base-rate', section: 'base', covers: 'attack frequency', extra: [ATTACKS, tw(0, 'time.firing', 'seconds firing', 's')] },
  { scenario: 'rg-base-targeting', section: 'base', covers: 'target selection', extra: [tw(0, 'targets.switched', 'target switches'), tw(1, 'targets.acquired', 'targets acquired'), en('juggernaut', 'received.effective', 'damage taken', 'damage')] },
  { scenario: 'rg-base-projectiles', section: 'base', covers: 'projectile flight and misses', extra: [fig('missed', 'telemetry.damage.lost.missedShots', 'shots that missed'), fig('missedDamage', 'telemetry.damage.lost.missedDamage', 'damage of missed shots', 'damage')] },
  { scenario: 'rg-base-armour', section: 'base', covers: 'armour', quick: true, extra: [fig('armourPrevented', 'telemetry.damage.prevented.armour', 'damage armour took', 'damage')] },
  { scenario: 'rg-base-shields', section: 'base', covers: 'shields and their return', extra: [fig('shieldDamage', 'telemetry.damage.total.shield', 'shield removed', 'damage'), en('sentinel', 'repair.shield', 'shield regained', 'damage')] },
  { scenario: 'rg-base-movement', section: 'base', covers: 'enemy movement', extra: [en('runner', 'secondsAlive', 'seconds to the gate', 's'), en('juggernaut', 'secondsAlive', 'seconds to the gate', 's'), en('swarm', 'secondsAlive', 'seconds to the gate', 's'), en('grunt', 'distance', 'tiles walked', 'tiles')] },

  // weapon forms and synergies: every form of every gun, and three pairings
  ...['gunner/rapid', 'gunner/heavy', 'gunner/precision', 'cannon/heavy', 'cannon/cluster', 'cannon/siege', 'missile/swarm', 'missile/cruise', 'missile/seeker',
    'railgun/velocity', 'railgun/mass', 'railgun/multi', 'arc/chain', 'arc/voltage', 'arc/network', 'beam/focus', 'beam/sweep', 'beam/pulse'].map((f): SuiteEntry => ({
    scenario: `rg-form-${f.replace('/', '-')}`, section: 'forms', covers: `form ${f}`, extra: [ATTACKS, EDPS, tw(0, 'kills', 'kills', 'enemies')],
  })),
  ...['gunner-arc', 'railgun-arc'].map((p): SuiteEntry => ({
    scenario: `rg-syn-${p}`, section: 'forms', covers: `synergy ${p.replace('-', ' with ')}`, extra: [ATTACKS, EDPS, tw(0, 'bySource.secondary.effective', 'damage of the second weapon', 'damage'), tw(0, 'bySource.keystone.effective', 'damage of keystones', 'damage')],
  })),
  // the Cannon's pairing with the Missile changes its shells (Stalker Shell): no damage of its own to read
  { scenario: 'rg-syn-cannon-missile', section: 'forms', covers: 'synergy cannon with missile', extra: [ATTACKS, EDPS, tw(0, 'byCause.explosion.effective', 'blast damage', 'damage')] },

  // elemental mechanics
  { scenario: 'rg-el-buildup-frost', section: 'elements', covers: 'build-up, freeze', extra: [el('frost', 'buildup.added', 'build-up added'), el('frost', 'thresholds', 'thresholds'), el('frost', 'freeze.count', 'freezes'), el('frost', 'freeze.seconds', 'seconds frozen', 's'), en('runner', 'movementLost.slow', 'tiles lost to slows', 'tiles')] },
  { scenario: 'rg-el-stacks-poison', section: 'elements', covers: 'stacking, damage over time', extra: [el('poison', 'buildup.added', 'build-up added'), el('poison', 'status.enemySeconds', 'enemy-seconds poisoned', 's'), el('poison', 'damageBy.dot.effective', 'damage over time', 'damage'), el('poison', 'spreads.count', 'spreads')] },
  { scenario: 'rg-el-duration-fire', section: 'elements', covers: 'status duration, threshold explosions', extra: [el('fire', 'status.enemySeconds', 'enemy-seconds burning', 's'), el('fire', 'thresholds', 'thresholds'), el('fire', 'explosions.count', 'explosions'), el('fire', 'explosions.targets', 'enemies the explosions hit'), el('fire', 'damage.effective', 'fire damage', 'damage')] },
  { scenario: 'rg-el-ondeath-poison', section: 'elements', covers: 'on-death effects', extra: [el('poison', 'deaths', 'deaths while poisoned'), el('poison', 'spreads.count', 'spreads'), el('poison', 'spreads.targets', 'enemies reached by spreads')] },
  { scenario: 'rg-el-threshold-electricity', section: 'elements', covers: 'threshold blasts', extra: [el('electricity', 'thresholds', 'thresholds'), el('electricity', 'explosions.count', 'blasts'), el('electricity', 'damage.effective', 'electricity damage', 'damage')] },
  { scenario: 'rg-el-spread-fire', section: 'elements', covers: 'spreading', extra: [el('fire', 'spreads.count', 'spreads'), el('fire', 'spreads.targets', 'enemies reached'), el('fire', 'applications', 'applications')] },
  { scenario: 'rg-el-spread-radiation', section: 'elements', covers: 'spreading over generations', extra: [el('radiation', 'spreads.count', 'spreads'), el('radiation', 'spreads.maxDepth', 'deepest generation'), el('radiation', 'status.on', 'statuses put on')] },
  { scenario: 'rg-el-zones-poison', section: 'elements', covers: 'ground zones', quick: true, extra: [el('poison', 'zones.made', 'zones made'), el('poison', 'zones.seconds', 'zone-seconds', 's'), el('poison', 'zones.enemyTicks', 'enemy ticks inside zones')] },
  { scenario: 'rg-el-zones-corrosion', section: 'elements', covers: 'acid pools', extra: [el('corrosion', 'zones.made', 'zones made'), el('corrosion', 'zones.seconds', 'zone-seconds', 's'), el('corrosion', 'buildup.added', 'build-up added')] },
  { scenario: 'rg-el-gravity-pull', section: 'elements', covers: "Gravity's pull", extra: [el('gravity', 'pull.orders', 'pull orders'), el('gravity', 'pull.tiles', 'tiles pulled back', 'tiles'), el('gravity', 'zones.made', 'fields made')] },
  { scenario: 'rg-el-armour-corrosion', section: 'elements', covers: 'armour removal', extra: [el('corrosion', 'armourRemoved', 'damage regained through shred', 'damage'), fig('armourPrevented', 'telemetry.damage.prevented.armour', 'damage armour took', 'damage')] },
  { scenario: 'rg-el-healcut-radiation', section: 'elements', covers: 'healing suppression', extra: [el('radiation', 'healingPrevented', 'healing prevented', 'damage'), en('grunt', 'repair.healed', 'healing received', 'damage')] },
  { scenario: 'rg-el-percent-void', section: 'elements', covers: 'percentage-health damage', extra: [el('void', 'damageBy.health.effective', 'percentage-health damage', 'damage'), el('void', 'thresholds', 'thresholds')] },

  // enemy mechanics
  { scenario: 'rg-en-healing', section: 'enemies', covers: 'healing', quick: true, extra: [en('grunt', 'repair.healed', 'healing received', 'damage')] },
  { scenario: 'rg-en-regeneration', section: 'enemies', covers: 'regeneration, shield return', extra: [en('revenant', 'repair.regen', 'health regenerated', 'damage'), en('sentinel', 'repair.shield', 'shield regained', 'damage')] },
  { scenario: 'rg-en-protection', section: 'enemies', covers: 'protection', extra: [fig('protected', 'telemetry.damage.prevented.protection', 'damage protection took', 'damage')] },
  { scenario: 'rg-en-cloaking', section: 'enemies', covers: 'cloaking', extra: [tw(0, 'targets.lost', 'targets lost'), tw(0, 'time.noTarget', 'seconds without a target', 's')] },
  { scenario: 'rg-en-spawning', section: 'enemies', covers: 'spawning', extra: [en('splitter', 'released', 'offspring released'), en('carrier', 'released', 'offspring released'), en('broodmother', 'released', 'offspring released')] },
  { scenario: 'rg-en-modifiers', section: 'enemies', covers: 'modifiers and tiers', extra: [en('grunt', 'repair.regen', 'health regenerated', 'damage'), en('grunt', 'repair.shield', 'shield regained', 'damage'), en('spark', 'spawned', 'Volatile sparks'), en('bulwark', 'received.effective', 'damage taken', 'damage')] },
  { scenario: 'rg-en-boss-harvester', section: 'enemies', covers: 'boss', extra: [en('harvester', 'secondsAlive', 'seconds alive', 's'), en('harvester', 'received.effective', 'damage taken', 'damage')] },
  { scenario: 'rg-en-boss-colossus', section: 'enemies', covers: 'boss phases', extra: [en('colossus', 'secondsAlive', 'seconds alive', 's'), en('colossus', 'received.effective', 'damage taken', 'damage'), en('colossus', 'repair.regen', 'health regenerated', 'damage')] },
  { scenario: 'rg-en-boss-hive', section: 'enemies', covers: 'boss with offspring', extra: [en('hive', 'secondsAlive', 'seconds alive', 's'), en('hatchling', 'spawned', 'hatchlings')] },

  // balance: natural counters, equal investment, wave difficulty, gold over a short game
  ...['swarm-cluster', 'swarm-railgun', 'jugg-mass', 'jugg-gatling', 'bulwark-railgun', 'bulwark-gatling'].map((c): SuiteEntry => ({ scenario: `rg-ctr-${c}`, section: 'balance', covers: `counter ${c}` })),
  ...['gunners-wide', 'gunner-tall', 'cannons-wide', 'cannon-tall'].map((c): SuiteEntry => ({ scenario: `rg-inv-${c}`, section: 'balance', covers: `equal investment ${c}` })),
  ...['05', '15', '25', '35'].map((w): SuiteEntry => ({ scenario: `rg-wave-${w}`, section: 'balance', covers: `wave ${Number(w)} difficulty` })),
  ...['generalist', 'economy'].map((p): SuiteEntry => ({
    scenario: `rg-game-${p}`, section: 'balance', covers: `gold over waves 1 to 8 (${p})`, noDrops: false,
    extra: [fig('goldEnd', 'outcome.gold.end', 'gold at the end', 'gold'), fig('spentTowers', 'telemetry.economy.spent.towers', 'gold spent on towers', 'gold'),
      // the economy policy trains nothing before wave 20
      ...(p === 'economy' ? [] : [fig('spentTraining', 'telemetry.economy.spent.training', 'gold spent on training', 'gold')]), fig('towers', 'telemetry.towers.length', 'towers built', 'count')],
  })),
];

/** Plasma, the seventh gun (13 December 2026): the shot, the shield multiplier, Disrupted keeping a shield down for
 *  another tower, each form, the Lance on shields, the lane Plasma lends as a second weapon, two pairings and an
 *  element on Plasma (balance/scenarios/regress/plasma.json). In the suite with their baselines since the owner's
 *  word of 13 December 2026 to remake the references. */
const PLASMA: readonly SuiteEntry[] = [
  { scenario: 'rg-base-plasma-shot', section: 'base', covers: 'Plasma: the shot', extra: [ATTACKS, fig('missed', 'telemetry.damage.lost.missedShots', 'shots that missed')] },
  { scenario: 'rg-base-plasma-shields', section: 'base', covers: 'Plasma: shields at x2.5', extra: [ATTACKS, fig('shieldDamage', 'telemetry.damage.total.shield', 'shield removed', 'damage'), en('sentinel', 'repair.shield', 'shield regained', 'damage')] },
  { scenario: 'rg-base-plasma-disrupted', section: 'base', covers: 'Plasma: Disrupted keeps a shield down for another tower', extra: [tw(1, 'damage.shield', 'shield the Gunner removed', 'damage'), tw(1, 'damage.health', 'health the Gunner removed', 'damage'), en('sentinel', 'repair.shield', 'shield regained', 'damage')] },
  ...['plasma/lance', 'plasma/field', 'plasma/storm'].map((f): SuiteEntry => ({
    scenario: `rg-form-${f.replace('/', '-')}`, section: 'forms', covers: `form ${f}`, extra: [ATTACKS, EDPS, tw(0, 'kills', 'kills', 'enemies')],
  })),
  { scenario: 'rg-form-plasma-lance-shields', section: 'forms', covers: 'form plasma/lance against shields', extra: [ATTACKS, EDPS, fig('shieldDamage', 'telemetry.damage.total.shield', 'shield removed', 'damage'), en('sentinel', 'repair.shield', 'shield regained', 'damage')] },
  { scenario: 'rg-lend-plasma', section: 'forms', covers: 'Plasma as a second weapon: its lane', extra: [ATTACKS, EDPS, tw(0, 'bySource.secondary.effective', 'damage of the second weapon', 'damage')] },
  ...['plasma-arc', 'railgun-plasma'].map((p): SuiteEntry => ({
    // Plasma Slugs leaves a field at every enemy its slug passes: the limit of eight zones a tower drops six of them
    // in this scenario (telemetry: damage.lost.dropped.zones). The count is guarded as a figure instead of refused.
    ...(p === 'railgun-plasma' ? { noDrops: false } : {}),
    scenario: `rg-syn-${p}`, section: 'forms', covers: `synergy ${p.replace('-', ' with ')}`, extra: [ATTACKS, EDPS, tw(0, 'bySource.secondary.effective', 'damage of the second weapon', 'damage'), tw(0, 'bySource.keystone.effective', 'damage of keystones', 'damage')],
  })),
  { scenario: 'rg-el-plasma-frost-field', section: 'elements', covers: 'an element on Plasma (Frost on the Plasma Field)', extra: [el('frost', 'buildup.added', 'build-up added'), el('frost', 'freeze.count', 'freezes'), el('frost', 'zones.made', 'zones made'), el('frost', 'damage.effective', 'frost damage', 'damage')] },
];

/** The regression suite: the 66 scenarios of the six older guns, then Plasma's eleven. */
export const SUITE: readonly SuiteEntry[] = [...CORE, ...PLASMA];

/** Relations guarded on top of the single figures: the counter must stay the counter, and the equal-investment
 *  pairs keep their order (the ratio a / b of the means, against the same ratio of the baselines). */
export const RELATIONS: readonly RelationDef[] = [
  { id: 'counter-swarm', label: 'Swarm: Cluster Cannon against Hypervelocity Railgun, time to clear', a: 'rg-ctr-swarm-cluster', b: 'rg-ctr-swarm-railgun', figure: 'time', better: 'lower' },
  { id: 'counter-juggernaut', label: 'Juggernauts: Mass Driver against Gatling, time to clear', a: 'rg-ctr-jugg-mass', b: 'rg-ctr-jugg-gatling', figure: 'time', better: 'lower' },
  { id: 'counter-bulwark', label: 'Bulwarks: Hypervelocity Railgun against Gatling, time to clear', a: 'rg-ctr-bulwark-railgun', b: 'rg-ctr-bulwark-gatling', figure: 'time', better: 'lower' },
  { id: 'invest-gunners', label: '1500 gold: four plain Gunners against one trained Gatling, time to clear', a: 'rg-inv-gunners-wide', b: 'rg-inv-gunner-tall', figure: 'time', better: 'lower' },
  { id: 'invest-cannons', label: '2500 gold: three plain Cannons against one trained Heavy Cannon, time to clear', a: 'rg-inv-cannons-wide', b: 'rg-inv-cannon-tall', figure: 'time', better: 'lower' },
  { id: 'waves-gate', label: 'Wave 35 against wave 25 (each against its own defence), threat eliminated', a: 'rg-wave-35', b: 'rg-wave-25', figure: 'threatEliminated', better: 'higher' },
];

/** The stress scenarios (balance/scenarios/stress/): the calibration first. */
export const STRESS_CALIBRATION = 'st-calibration';
export const STRESS: readonly SuiteEntry[] = [
  { scenario: 'st-swarm-cap', section: 'stress', covers: 'a swarm at the 450 cap', quick: true, noDrops: false },
  { scenario: 'st-late-waves', section: 'stress', covers: 'late campaign waves filling the board', noDrops: false },
  { scenario: 'st-zones', section: 'stress', covers: 'many overlapping element zones', quick: true, noDrops: false },
  { scenario: 'st-chains', section: 'stress', covers: 'chain reactions', quick: true, noDrops: false },
  { scenario: 'st-mass-deaths', section: 'stress', covers: 'many deaths at once', noDrops: false },
  { scenario: 'st-support', section: 'stress', covers: 'several support enemies', noDrops: false },
  { scenario: 'st-gravity', section: 'stress', covers: 'overlapping Gravity fields', noDrops: false },
  { scenario: 'st-elites', section: 'stress', covers: 'elite formations', noDrops: false },
  { scenario: 'st-bosses', section: 'stress', covers: 'late bosses', noDrops: false },
  { scenario: 'st-long-game', section: 'stress', covers: 'a long full game', quick: true, noDrops: false },
];

/** Seeds of an entry (default 1, 2 and 3; games 1 and 2). */
export function seedsOfEntry(e: SuiteEntry, mode?: string): number[] {
  return e.seeds ?? (mode === 'game' ? [1, 2] : [1, 2, 3]);
}
