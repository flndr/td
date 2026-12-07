// DEV ONLY (not shipped): a full Gunner primary tree (25 nodes, three paths, ranks, keystones), an Arc secondary
// tree and a Gunner + Arc hybrid tree, so the tree view and the node sheet can be built before the designers'
// data lands. Installed over the placeholder data by install.ts when the dev page runs with ?data=fixture.
import type { NodeDef, PairDef, Req, WeaponDef } from '../../../contract';

const P = 'p:gunner';
const r = (slug: string, rank?: number): Req => ({ node: `${P}/${slug}`, ...(rank ? { rank } : {}) });

function attr(slug: string, name: string, glyph: NodeDef['glyph'], path: string, col: number, row: number,
  stat: string, steps: number[], requires: Req[], unit = '%'): NodeDef {
  return {
    id: `${P}/${slug}`, kind: 'attribute', name, glyph, path, col, row, requires,
    ranks: steps.map((v) => ({ text: `${name} ${v > 0 ? '+' : ''}${v}${unit}`, mods: [{ stat, op: unit === '%' ? 'pct' : 'add', value: v }] })),
    cost: steps.map(() => 1),
  };
}

const primary: NodeDef[] = [
  { id: `${P}/root`, kind: 'attribute', name: 'Gunner', glyph: 'gunner', col: 2.5, row: 0, ranks: [{ text: 'Rapid ballistic fire. The start of every Gunner build.' }], cost: [1] },

  // Rapid Fire: columns 0-1
  attr('fire-rate', 'Fire rate', 'rate', 'rapid', 0.5, 1, 'rate', [15, 30, 45], [r('root')]),
  attr('heat-sink', 'Heat sinks', 'heat', 'rapid', 0, 2, 'rate', [5, 10, 15], [r('fire-rate')]),
  {
    id: `${P}/spin-up`, kind: 'mechanic', name: 'Spin-up', glyph: 'spin', path: 'rapid', col: 1, row: 2, requires: [r('fire-rate')],
    ranks: [
      { text: 'Fire rate builds up by up to +20% during sustained fire on any target.', mods: [{ stat: 'gunner.spinMax', op: 'add', value: 20 }] },
      { text: 'Fire rate builds up by up to +40% during sustained fire on any target.', mods: [{ stat: 'gunner.spinMax', op: 'add', value: 40 }] },
    ],
    cost: [2, 2], grants: ['gunner.spinUp'],
  },
  attr('belt-feed', 'Belt feed', 'ammo', 'rapid', 0, 3, 'damage', [4, 8, 12], [r('heat-sink')]),
  {
    id: `${P}/overdrive`, kind: 'mechanic', name: 'Overdrive', glyph: 'overload', path: 'rapid', col: 1, row: 3, requires: [r('spin-up', 2)],
    ranks: [{ text: 'At full spin every 10th shot fires twice.', mods: [{ stat: 'gunner.double', op: 'add', value: 10 }] }],
    cost: [2], grants: ['gunner.overdrive'],
  },
  attr('cooling', 'Barrel cooling', 'cooldown', 'rapid', 0.5, 4, 'rate', [3, 6, 9, 12, 15], [r('belt-feed'), r('overdrive')]),
  {
    id: `${P}/hot-barrels`, kind: 'mechanic', name: 'Hot barrels', glyph: 'burn', path: 'rapid', col: 0.5, row: 5, requires: [r('cooling')],
    ranks: [{ text: 'Shots set targets burning for 2 s. Damage -5%.', mods: [{ stat: 'gunner.burn', op: 'add', value: 6 }, { stat: 'damage', op: 'pct', value: -5 }] }],
    cost: [3], grants: ['gunner.burn'], tradeoff: 'Damage per shot -5%.',
  },
  {
    id: `${P}/gatling`, kind: 'keystone', name: 'Gatling', glyph: 'spin', path: 'rapid', col: 0.5, row: 6,
    requires: [r('hot-barrels'), { tree: P, path: 'rapid', points: 8 }, { level: 12 }], exclusive: `${P}/spec`,
    ranks: [{ text: 'Six rotating barrels: fire rate +60% and spin-up never resets on a new target. Damage per shot -25%.', mods: [{ stat: 'rate', op: 'pct', value: 60 }, { stat: 'damage', op: 'pct', value: -25 }] }],
    cost: [5], grants: ['gunner.gatling'], tradeoff: 'Damage per shot -25%: weak against heavy armour.',
  },

  // Heavy Fire: columns 2-3
  attr('caliber', 'Heavy caliber', 'damage', 'heavy', 2.5, 1, 'damage', [10, 20, 30], [r('root')]),
  attr('ap-rounds', 'AP rounds', 'pierce', 'heavy', 2, 2, 'gunner.ap', [10, 20, 30], [r('caliber')]),
  {
    id: `${P}/stagger`, kind: 'mechanic', name: 'Stagger', glyph: 'stagger', path: 'heavy', col: 3, row: 2, requires: [r('caliber')],
    ranks: [
      { text: 'Hits have a 5% chance to stagger the target for 0.4 s.', mods: [{ stat: 'gunner.stagger', op: 'add', value: 5 }] },
      { text: 'Hits have a 10% chance to stagger the target for 0.4 s.', mods: [{ stat: 'gunner.stagger', op: 'add', value: 10 }] },
      { text: 'Hits have a 15% chance to stagger the target for 0.4 s.', mods: [{ stat: 'gunner.stagger', op: 'add', value: 15 }] },
    ],
    cost: [1, 1, 2], grants: ['gunner.stagger'],
  },
  attr('powder', 'Hot powder', 'blast', 'heavy', 2, 3, 'damage', [5, 10, 15], [r('ap-rounds')]),
  attr('armor-break', 'Shred', 'armor', 'heavy', 3, 3, 'gunner.ap', [5, 10], [r('stagger')]),
  attr('slugs', 'Dense slugs', 'ammo', 'heavy', 2.5, 4, 'damage', [4, 8, 12, 16, 20], [r('powder'), r('armor-break')]),
  {
    id: `${P}/recoil`, kind: 'mechanic', name: 'Recoil dampers', glyph: 'shield', path: 'heavy', col: 2.5, row: 5, requires: [r('slugs')],
    ranks: [{ text: 'The first shot on a new target deals double damage.', mods: [{ stat: 'gunner.first', op: 'add', value: 100 }] }],
    cost: [2], grants: ['gunner.firstShot'],
  },
  {
    id: `${P}/autocannon`, kind: 'keystone', name: 'Autocannon', glyph: 'cannon', path: 'heavy', col: 2.5, row: 6,
    requires: [r('recoil'), { tree: P, path: 'heavy', points: 8 }, { level: 12 }], exclusive: `${P}/spec`,
    ranks: [{ text: 'Heavy-caliber rounds: damage +80%, armour piercing +25%. Fire rate -35%.', mods: [{ stat: 'damage', op: 'pct', value: 80 }, { stat: 'gunner.ap', op: 'add', value: 25 }, { stat: 'rate', op: 'pct', value: -35 }] }],
    cost: [5], grants: ['gunner.autocannon'], tradeoff: 'Fire rate -35%.',
  },

  // Precision: columns 4-5
  attr('optics', 'Optics', 'range', 'precision', 4.5, 1, 'range', [1, 2, 3], [r('root')], ''),
  attr('crit', 'Weak points', 'crit', 'precision', 4, 2, 'crit', [3, 6, 9], [r('optics')], ''),
  {
    id: `${P}/mark`, kind: 'mechanic', name: 'Spotter', glyph: 'mark', path: 'precision', col: 5, row: 2, requires: [r('optics')],
    ranks: [{ text: 'Marks the strongest enemy in range; marked enemies take +10% damage.', mods: [{ stat: 'gunner.mark', op: 'add', value: 10 }] }],
    cost: [2], grants: ['gunner.mark'],
  },
  attr('crit-dmg', 'Hollow points', 'critDamage', 'precision', 4, 3, 'critMult', [0.2, 0.4, 0.6], [r('crit')], 'x'),
  attr('stabilizer', 'Stabilizer', 'target', 'precision', 5, 3, 'crit', [2, 4], [r('mark')], ''),
  attr('scope', 'Long scope', 'range', 'precision', 4.5, 4, 'range', [1, 2, 3, 4, 5], [r('crit-dmg'), r('stabilizer')], ''),
  {
    id: `${P}/headshot`, kind: 'mechanic', name: 'Headshot', glyph: 'crit', path: 'precision', col: 4.5, row: 5, requires: [r('scope')],
    ranks: [{ text: 'Critical hits on marked enemies deal an extra 50% of their damage.', mods: [{ stat: 'gunner.headshot', op: 'add', value: 50 }] }],
    cost: [3], grants: ['gunner.headshot'],
  },
  {
    id: `${P}/sniper`, kind: 'keystone', name: 'Sniper', glyph: 'target', path: 'precision', col: 4.5, row: 6,
    requires: [r('headshot'), { tree: P, path: 'precision', points: 8 }, { level: 12 }], exclusive: `${P}/spec`,
    ranks: [{ text: 'Long barrel: range +50%, crit chance +20, crit damage +1.0x. Fire rate -60%.', mods: [{ stat: 'range', op: 'pct', value: 50 }, { stat: 'crit', op: 'add', value: 20 }, { stat: 'critMult', op: 'add', value: 1 }, { stat: 'rate', op: 'pct', value: -60 }] }],
    cost: [5], grants: ['gunner.sniper'], tradeoff: 'Fire rate -60%: poor against swarms.',
  },
];

export const FIXTURE_GUNNER: WeaponDef = {
  id: 'gunner', name: 'Gunner', line: 'A versatile ballistic tower with high sustained damage.', noun: 'Shots', delivery: 'projectile',
  base: { damage: 48, rate: 10, range: 12, crit: 5, critMult: 2 },
  stats: [
    { id: 'gunner.spinMax', label: 'Spin-up fire rate', unit: '%', base: 0, conditional: true },
    { id: 'gunner.double', label: 'Double shot every', unit: ' shots', base: 0, conditional: true },
    { id: 'gunner.burn', label: 'Burn damage', unit: '/s', base: 0, conditional: true },
    { id: 'gunner.ap', label: 'Armour piercing', unit: '%', base: 0 },
    { id: 'gunner.stagger', label: 'Stagger chance', unit: '%', base: 0, conditional: true },
    { id: 'gunner.first', label: 'First-shot bonus', unit: '%', base: 0, conditional: true },
    { id: 'gunner.mark', label: 'Marked damage taken', unit: '%', base: 0, conditional: true },
    { id: 'gunner.headshot', label: 'Headshot bonus', unit: '%', base: 0, conditional: true },
  ],
  mechanics: [
    { id: 'gunner.spinUp', name: 'Spin-up', text: 'Sustained fire raises the fire rate by up to {gunner.spinMax}.', stats: ['gunner.spinMax'] },
    { id: 'gunner.overdrive', name: 'Overdrive', text: 'At full spin, a shot fires twice every {gunner.double}.', stats: ['gunner.double'] },
    { id: 'gunner.burn', name: 'Burning', text: 'Hits set the target burning for {gunner.burn} over 2 s.', stats: ['gunner.burn'] },
    { id: 'gunner.stagger', name: 'Stagger', text: 'Hits can stagger the target ({gunner.stagger}).', stats: ['gunner.stagger'] },
    { id: 'gunner.firstShot', name: 'First shot', text: 'The first shot on a new target deals {gunner.first} more.', stats: ['gunner.first'] },
    { id: 'gunner.mark', name: 'Spotter', text: 'The strongest enemy in range is marked and takes {gunner.mark} more damage.', stats: ['gunner.mark'] },
    { id: 'gunner.headshot', name: 'Headshot', text: 'Crits on marked enemies deal {gunner.headshot} extra.', stats: ['gunner.headshot'] },
    { id: 'gunner.gatling', name: 'Gatling', text: 'Spin-up carries over between targets.', stats: [] },
    { id: 'gunner.autocannon', name: 'Autocannon', text: 'Heavy rounds pierce armour.', stats: ['gunner.ap'] },
    { id: 'gunner.sniper', name: 'Sniper', text: 'Extreme range and deadly crits.', stats: [] },
  ],
  primary,
  secondary: {
    adds: 'Extra', signature: 'Repetition: more attacks', paths: [{ id: 'rep', name: 'Repetition' }, { id: 'tempo', name: 'Tempo' }],
    stats: [], mechanics: [],
    nodes: [{ id: 's:gunner/gateway', kind: 'gateway', name: 'Gunner mastery', glyph: 'gateway', col: 2.5, row: 0, ranks: [{ text: 'Unlocks the Gunner mastery.' }], cost: [2], requires: [{ level: 8 }] }],
  },
};

/* ---------- the Arc as a secondary mastery ---------- */

const S = 's:arc';
const sr = (slug: string, rank?: number): Req => ({ node: `${S}/${slug}`, ...(rank ? { rank } : {}) });
const arcNodes: NodeDef[] = [
  { id: `${S}/gateway`, kind: 'gateway', name: 'Arc mastery', glyph: 'gateway', col: 2.5, row: 0, ranks: [{ text: 'Unlocks the Arc mastery: hits can jump to nearby enemies.' }], cost: [2], requires: [{ level: 8 }] },
  { id: `${S}/jumps`, kind: 'attribute', name: 'Extra jumps', glyph: 'chain', path: 'chain', col: 1, row: 1, requires: [sr('gateway')], ranks: [1, 2, 3].map((v) => ({ text: `Chains jump to ${v} more enem${v > 1 ? 'ies' : 'y'}.`, mods: [{ stat: 'arc.jumps', op: 'add' as const, value: v }] })), cost: [1, 1, 1] },
  { id: `${S}/reach`, kind: 'attribute', name: 'Reach', glyph: 'radius', path: 'chain', col: 1, row: 2, requires: [sr('jumps')], ranks: [{ text: 'Jump distance +1.', mods: [{ stat: 'arc.reach', op: 'add', value: 1 }] }, { text: 'Jump distance +2.', mods: [{ stat: 'arc.reach', op: 'add', value: 2 }] }], cost: [1, 1] },
  { id: `${S}/fork`, kind: 'mechanic', name: 'Fork', glyph: 'split', path: 'chain', col: 1, row: 3, requires: [sr('reach')], ranks: [{ text: 'The first jump forks into two.', mods: [{ stat: 'arc.fork', op: 'add', value: 1 }] }], cost: [2], grants: ['arc.fork'] },
  { id: `${S}/charge`, kind: 'attribute', name: 'Capacitors', glyph: 'charge', path: 'charge', col: 4, row: 1, requires: [sr('gateway')], ranks: [10, 20, 30].map((v) => ({ text: `Chain damage +${v}%.`, mods: [{ stat: 'arc.share', op: 'add' as const, value: v }] })), cost: [1, 1, 1] },
  { id: `${S}/shock`, kind: 'mechanic', name: 'Shock', glyph: 'shock', path: 'charge', col: 4, row: 2, requires: [sr('charge')], ranks: [{ text: 'Chained enemies are slowed by 15% for 1 s.', mods: [{ stat: 'arc.slow', op: 'add', value: 15 }] }], cost: [2], grants: ['arc.shock'] },
  { id: `${S}/overcharge`, kind: 'attribute', name: 'Overcharge', glyph: 'overload', path: 'charge', col: 4, row: 3, requires: [sr('shock')], ranks: [{ text: 'Chain damage +15%.', mods: [{ stat: 'arc.share', op: 'add', value: 15 }] }], cost: [2] },
  { id: `${S}/storm`, kind: 'keystone', name: 'Storm Front', glyph: 'arc', path: 'chain', col: 1, row: 4.4, requires: [sr('fork'), { tree: S, points: 6 }, { level: 12 }], exclusive: `${S}/spec`, ranks: [{ text: 'Chains jump to 3 more enemies, each jump deals 20% less.', mods: [{ stat: 'arc.jumps', op: 'add', value: 3 }, { stat: 'arc.share', op: 'add', value: -20 }] }], cost: [4], tradeoff: 'Each jump deals 20% less.' },
  { id: `${S}/conduit`, kind: 'keystone', name: 'Conduit', glyph: 'focus', path: 'charge', col: 4, row: 4.4, requires: [sr('overcharge'), { tree: S, points: 6 }, { level: 12 }], exclusive: `${S}/spec`, ranks: [{ text: 'Only one jump, but it deals full damage.', mods: [{ stat: 'arc.share', op: 'add', value: 60 }, { stat: 'arc.jumps', op: 'mul', value: 0 }] }], cost: [4], tradeoff: 'Chains stop after one jump.' },
];

export const FIXTURE_ARC: WeaponDef = {
  id: 'arc', name: 'Arc', line: 'Lightning that jumps between enemies.', noun: 'Shots', delivery: 'chain',
  base: { damage: 30, rate: 2, range: 10, crit: 5, critMult: 2 }, stats: [], mechanics: [],
  primary: [{ id: 'p:arc/root', kind: 'attribute', name: 'Arc', glyph: 'arc', col: 2.5, row: 0, ranks: [{ text: 'Arc.' }], cost: [1] }],
  secondary: {
    adds: 'Extra', signature: 'Chaining: hits spread to nearby enemies',
    paths: [{ id: 'chain', name: 'Chaining' }, { id: 'charge', name: 'Charge' }],
    stats: [
      { id: 'arc.jumps', label: 'Chain jumps', base: 1, conditional: true },
      { id: 'arc.reach', label: 'Jump distance', base: 3, digits: 1, conditional: true },
      { id: 'arc.share', label: 'Chain damage', unit: '%', base: 40, conditional: true },
      { id: 'arc.fork', label: 'Forks', base: 0, conditional: true },
      { id: 'arc.slow', label: 'Shock slow', unit: '%', base: 0, conditional: true },
    ],
    mechanics: [
      { id: 'arc.fork', name: 'Fork', text: 'The first jump splits into {arc.fork} extra arcs.', stats: ['arc.fork'] },
      { id: 'arc.shock', name: 'Shock', text: 'Chained enemies are slowed by {arc.slow}.', stats: ['arc.slow'] },
    ],
    nodes: arcNodes,
  },
};

/* ---------- Gunner + Arc ---------- */

const X = 'x:gunner+arc';
export const FIXTURE_PAIR: PairDef = {
  id: 'gunner+arc', primary: 'gunner', secondary: 'arc', name: 'Conductive Ammunition',
  text: 'Hits build electrical charge on the target; a charged enemy discharges into nearby enemies.',
  role: 'Crowd control against dense waves.', bullets: ['Chains damage to nearby enemies', 'Builds electrical charge'],
  gateway: { text: 'Every 8th hit on a target discharges a chain for 40% of the hit.', grants: ['gunner+arc.discharge'] },
  stats: [{ id: 'gunner+arc.chargePerHit', label: 'Charge per hit', base: 1, conditional: true }],
  mechanics: [
    { id: 'gunner+arc.discharge', name: 'Discharge', text: 'Charged enemies discharge into {arc.jumps} nearby enemies.', stats: ['arc.jumps', 'arc.share'] },
    { id: 'gunner+arc.thunderstorm', name: 'Thunderstorm', text: 'Every discharge chains again.', stats: [] },
  ],
  nodes: [
    { id: `${X}/conductive`, kind: 'hybrid', name: 'Conductive rounds', glyph: 'charge', col: 1, row: 0, requires: [{ tree: 'p:gunner', path: 'rapid', points: 4 }, { tree: S, points: 3 }], ranks: [{ text: 'Charge per hit +1.', mods: [{ stat: 'gunner+arc.chargePerHit', op: 'add', value: 1 }] }, { text: 'Charge per hit +2.', mods: [{ stat: 'gunner+arc.chargePerHit', op: 'add', value: 2 }] }], cost: [2, 2] },
    { id: `${X}/grounding`, kind: 'hybrid', name: 'Grounding', glyph: 'shock', col: 4, row: 0, requires: [{ tree: 'p:gunner', points: 6 }, { tree: S, points: 2 }], ranks: [{ text: 'Discharges stagger for 0.2 s.', mods: [{ stat: 'gunner.stagger', op: 'add', value: 5 }] }], cost: [3] },
    { id: `${X}/capacitor-belt`, kind: 'hybrid', name: 'Capacitor belt', glyph: 'ammo', col: 2.5, row: 1, requires: [{ node: `${X}/conductive` }, { tree: S, path: 'charge', points: 3 }], ranks: [{ text: 'Chain damage +20%.', mods: [{ stat: 'arc.share', op: 'add', value: 20 }] }], cost: [3] },
    { id: `${X}/thunderstorm`, kind: 'hybridKeystone', name: 'Thunderstorm', glyph: 'arc', col: 0.5, row: 2.4, requires: [{ node: `${X}/capacitor-belt` }, { level: 20 }], exclusive: `${X}/keystone`, ranks: [{ text: 'Rapid hits build charge twice as fast; every discharge chains again.', mods: [{ stat: 'gunner+arc.chargePerHit', op: 'mul', value: 2 }, { stat: 'damage', op: 'pct', value: -10 }] }], cost: [5], grants: ['gunner+arc.thunderstorm'], tradeoff: 'Damage per shot -10%.' },
    { id: `${X}/overload`, kind: 'hybridKeystone', name: 'Overload Rounds', glyph: 'overload', col: 2.5, row: 2.4, requires: [{ node: `${X}/capacitor-belt` }, { level: 20 }], exclusive: `${X}/keystone`, ranks: [{ text: 'Every 6th shot is an electrified round with +200% damage that chains to 3 enemies.', mods: [{ stat: 'rate', op: 'pct', value: -10 }] }], cost: [5], tradeoff: 'Fire rate -10%.' },
    { id: `${X}/field`, kind: 'hybridKeystone', name: 'Conductive Field', glyph: 'radius', col: 4.5, row: 2.4, requires: [{ node: `${X}/capacitor-belt` }, { level: 20 }], exclusive: `${X}/keystone`, ranks: [{ text: 'Continuous fire creates a field around the tower that shocks enemies inside it.', mods: [{ stat: 'range', op: 'pct', value: -15 }] }], cost: [5], tradeoff: 'Range -15%.' },
  ],
};
