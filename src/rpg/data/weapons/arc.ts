// Arc: primary tree, secondary tree and the five pairings in which it is the PRIMARY weapon.
// Shape: concept/docs/TOWER_RPG_LANES.md (four lanes, three forms at level 12 with three upgrades each, a second
// weapon with one lane, two synergies with one bar each). Numbers of the lanes and bars are placeholders until the
// lead's balance pass; the forms and synergies keep their round-2 numbers.
//
// The Arc fires electrical bolts: a bolt strikes its target, then jumps on to nearby enemies. Short-range lightning
// that needs neighbours (COMBAT.md 2.1 and 2.2, the gun ladders of 12 December 2026): 130 damage, 2.5 bolts a second,
// range 2.75 tiles (the shortest of all), 5 jumps at 50% within 1.5 tiles, shields take double (shieldMult 2). Alone
// it is the weakest gun (130 x 2.5/s = 325 against the Gunner's 480); in a crowd it lights up five more. Its rhythm
// band is 2.5 to 4 bolts a second (Heavy Arc 1.75 to 2.8, Arc Network 1.9 to 3): fire rate bought beyond it becomes
// damage per bolt (src/rpg/model/band.ts). Its Speed lane is half fire rate, half damage. Its forms (COMBAT.md 2.3):
// - Chain Lightning: CROWDS. 8 jumps that grow along the chain, a longer jump.
// - Heavy Arc: ARMOUR. Fewer, heavier bolts (1.75 a second of 600), 2 jumps at 80%, stuns.
// - Arc Network: SWARMS. Jumps leave links that keep hurting both ends.
// The Gunner as second weapon adds salvos of bolts (several at once, then the normal pause), not a faster stream.
//
// ---- For the other designers: what `s:arc` gives your pairings (all ids have the prefix `arc.`) ----
// Stats (every one is conditional; the base value applies from the gateway on):
//   arc.chargePerHit  10    charge one hit adds to the enemy it hits. Scale it to your hit rate in your gateway
//                           (a slow, heavy primary wants `mul` 3 to 5; the Gunner at 10 hits/s is the yardstick).
//   arc.chargeMax     100   charge an enemy holds before it discharges (lower is better).
//   arc.discharge     150   damage of a discharge, in % of the tower's Damage, dealt to the charged enemy.
//   arc.jumps         2     enemies a discharge (or a jumping hit) jumps on to, one after another.
//   arc.jumpRange     8     how far one jump reaches (range units, 4 per tile: 2 tiles).
//   arc.jumpShare     50    damage each jump carries, in % of the discharge or hit it comes from.
//   arc.shockTime     0     stun a discharge puts on the charged enemy, in seconds (arc.shock).
//   arc.conductShare  0     % of a hit's charge that each jump also leaves on the enemy it reaches.
//   arc.cascadeDepth  0     how many MORE discharges may follow the first in a row (Runaway Current, Thunderstorm).
//   arc.dischargeGuard 1    seconds before the same enemy can discharge again (per tower).
//   arc.areaCharge    3     enemies one blast or one piercing shot charges.
// On a Beam a hit is a tick (10 a second, each a tenth of its Damage, which is per second): beam+arc scales the
// charge per hit x0.1 so that a discharge (a share of the whole Damage) is worth what it is on a Gunner.
// Mechanics (grant them from your gateway or nodes; the gateway s:arc itself grants none):
//   arc.charge        hits build charge; a full enemy discharges and the discharge jumps. EVERY pairing's gateway
//                     grants it: the Arc adds "Charged".
//   arc.shock         discharges stun.
//   arc.conduction    jumps spread charge, so charge propagates through a crowd.
//   arc.chainReaction a jump that fills an enemy's charge makes it discharge too.
//   arc.capacitor     the tower shows the charge stored on its target.
// The secondary stats and mechanics stay whole in this round (the lead's rule for the five conversions).
import type { MechanicDef, NodeDef, PairDef, RankDef, StatDef, WeaponDef } from '../../contract';
import { paid } from '../pairstep';

const FORM_LEVEL = 12;          // RULES.keystoneLevel
const SYNERGY_LEVEL = 20;       // RULES.hybridKeystoneLevel

/** Ranks 1..n, each with its whole effect. */
const ranks = (n: number, f: (r: number) => RankDef): RankDef[] => Array.from({ length: n }, (_, i) => f(i + 1));
const ones = (n: number): number[] => Array.from({ length: n }, () => 1);
/** Rounds away float noise (0.1 x 3). */
const r2 = (v: number): number => Math.round(v * 100) / 100;

/* =====================================================================================================
 * The weapon's own stats and mechanics (tree p:arc)
 * ===================================================================================================== */

const PRIMARY_STATS: StatDef[] = [
  { id: 'arc.chainJumps', label: 'Jumps', integer: true, min: 0, conditional: true },
  { id: 'arc.chainRange', label: 'Jump range', digits: 1, conditional: true },
  { id: 'arc.chainShare', label: 'Jump damage', unit: '%', min: 0, conditional: true },
  { id: 'arc.chainGrowth', label: 'Growth per jump', unit: '%', conditional: true },
  { id: 'arc.forkChance', label: 'Fork chance', unit: '%', min: 0, max: 100, conditional: true },
  { id: 'arc.reboundShare', label: 'Rebound damage', unit: '%', conditional: true },
  // Stun chance is capped at 100%. Stuns are weaker on champions and bosses (the core's rule).
  { id: 'arc.stunChance', label: 'Stun chance', unit: '%', min: 0, max: 100, conditional: true },
  { id: 'arc.stunTime', label: 'Stun', unit: 's', digits: 1, conditional: true },
  { id: 'arc.overloadEvery', label: 'Bolts per boost', lowerIsBetter: true, integer: true, min: 0, conditional: true },
  { id: 'arc.overloadMult', label: 'Boost damage', unit: 'x', digits: 1, conditional: true },
  { id: 'arc.ionize', label: 'Ionized: damage taken', unit: '%', conditional: true },
  { id: 'arc.hvStunned', label: 'Damage to stunned', unit: '%', conditional: true },
  { id: 'arc.linkTime', label: 'Link duration', unit: 's', digits: 1, conditional: true },
  { id: 'arc.linkDamage', label: 'Link damage per second', unit: '%', conditional: true },
  { id: 'arc.linkMax', label: 'Links at once', integer: true, min: 0, conditional: true },
  { id: 'arc.sparkShare', label: 'Death spark damage', unit: '%', conditional: true },
  { id: 'arc.ionizeTime', label: 'Ionized duration', unit: 's', digits: 1, base: 3, min: 0, conditional: true },
];

const PRIMARY_MECHANICS: MechanicDef[] = [
  {
    id: 'arc.chain', name: 'Jumping Bolt',
    text: 'Each bolt strikes its target, then jumps up to {arc.chainJumps} times to the nearest enemy not yet hit within {arc.chainRange}. Each jump deals {arc.chainShare} of the hit.',
    stats: ['arc.chainJumps', 'arc.chainRange', 'arc.chainShare'],
  },
  {
    id: 'arc.fork', name: 'Forking',
    text: 'At each jump the bolt has a {arc.forkChance} chance to fork: a second jump leaves the same enemy for another one. Forks do not fork again.',
    stats: ['arc.forkChance'],
  },
  {
    id: 'arc.rebound', name: 'Rebound',
    text: 'When no new enemy is within jump range, the jump returns to an enemy already hit, with {arc.reboundShare} of its damage; an enemy alone in reach takes the jump itself.',
    stats: ['arc.reboundShare'],
  },
  {
    id: 'arc.chainLightning', name: 'Chain Lightning',
    text: 'Jumps grow along the chain: each jump deals {arc.chainGrowth} of the hit more than the jump before it.',
    stats: ['arc.chainGrowth', 'arc.chainJumps', 'arc.chainShare'],
  },
  {
    id: 'arc.stun', name: 'Stunning Shock',
    text: 'A hit has a {arc.stunChance} chance to stun its enemy for {arc.stunTime}.',
    stats: ['arc.stunChance', 'arc.stunTime'],
  },
  {
    id: 'arc.overload', name: 'Boosted Bolt',
    text: 'Every {arc.overloadEvery}th bolt is boosted: {arc.overloadMult} damage on its target and its jumps, and it always stuns.',
    stats: ['arc.overloadEvery', 'arc.overloadMult'],
  },
  {
    id: 'arc.ionizeMark', name: 'Ionized',
    text: "A bolt's first target takes +{arc.ionize} damage from this tower for {arc.ionizeTime}.",
    stats: ['arc.ionize', 'arc.ionizeTime'],
  },
  {
    id: 'arc.highVoltage', name: 'Heavy Arc',
    text: 'Fewer, heavier bolts. Hits on a stunned enemy deal +{arc.hvStunned} damage.',
    stats: ['arc.hvStunned', 'arc.stunChance', 'arc.stunTime'],
  },
  {
    id: 'arc.link', name: 'Arc Link',
    text: 'Enemies joined by a jump stay linked for {arc.linkTime}. A link deals {arc.linkDamage} of the tower\'s damage per second to the enemy at each end. At most {arc.linkMax} links at once.',
    stats: ['arc.linkTime', 'arc.linkDamage', 'arc.linkMax'],
  },
  {
    id: 'arc.deathSpark', name: 'Death Spark',
    text: 'When a linked enemy dies, its links pass to the nearest enemy within jump range, and a spark of {arc.sparkShare} of the tower\'s damage strikes it.',
    stats: ['arc.sparkShare'],
  },
  {
    id: 'arc.teslaNetwork', name: 'Arc Network',
    text: 'Links no longer fade while both ends are in the tower\'s range. Each bolt joins its targets to the network, up to {arc.linkMax} links.',
    stats: ['arc.linkMax', 'arc.linkDamage'],
  },
];

/* =====================================================================================================
 * Primary tree p:arc: root, four lanes (row 1), three forms (row 2), three upgrades per form (row 3).
 * ===================================================================================================== */

const ROOT = 'p:arc/root';
const CHAIN = 'p:arc/chain-lightning';
const VOLTAGE = 'p:arc/high-voltage';    // the Heavy Arc (its id is older than its name)
const NETWORK = 'p:arc/tesla-network';      // the Arc Network (its id is older than its name)

/** A lane: 10 steps of 1 point, open from the start. */
const lane = (l: NonNullable<NodeDef['lane']>, name: string, glyph: NodeDef['glyph'], col: number, step: (r: number) => RankDef): NodeDef => ({
  id: `p:arc/${l}`, kind: 'attribute', role: 'lane', lane: l, name, glyph, col, row: 1,
  ranks: ranks(10, step), cost: ones(10), requires: [{ node: ROOT }],
});
/** An upgrade of a form: 3 ranks of 1 point, open once the form is owned. */
const upgrade = (id: string, form: string, path: string, name: string, glyph: NodeDef['glyph'], col: number, step: (r: number) => RankDef, grants?: string[]): NodeDef => ({
  id: `p:arc/${id}`, kind: grants ? 'mechanic' : 'attribute', role: 'upgrade', path, name, glyph, col, row: 3,
  ranks: ranks(3, step), cost: ones(3), requires: [{ node: form }], ...(grants ? { grants } : {}),
});

/** Spread: one more jump at steps 1, 4, 7 and 10; every step also +3 points of jump damage, so each step is felt. */
const spreadJumps = (r: number): number => Math.ceil(r / 3);

const PRIMARY: NodeDef[] = [
  {
    id: ROOT, kind: 'mechanic', name: 'Arc Emitter', glyph: 'arc', col: 2.5, row: 0,
    ranks: [{ text: 'Lightning bolts: 130 damage, 2.5 a second, range 11; each jumps to 5 more enemies within 6 at 50%; shields take double' }],
    cost: [1], grants: ['arc.chain'],
  },

  /* ---------- lanes ---------- */
  // Speed on a slow gun: half fire rate, half damage per bolt (ENEMIES_BUILD.md "The six guns"); full, 2.5 -> 3.75.
  lane('speed', 'Speed', 'rate', 1, (r) => ({ text: `Fire rate +${5 * r}%, damage +${5 * r}%`, mods: [{ stat: 'rate', op: 'pct', value: 5 * r }, { stat: 'damage', op: 'pct', value: 5 * r }] })),
  lane('power', 'Power', 'damage', 2, (r) => ({ text: `Damage +${14 * r}%`, mods: [{ stat: 'damage', op: 'pct', value: 14 * r }] })),
  lane('reach', 'Reach', 'range', 3, (r) => ({ text: `Range +${4 * r}%`, mods: [{ stat: 'range', op: 'pct', value: 4 * r }] })),
  lane('spread', 'Spread', 'chain', 4, (r) => ({
    text: `Jumps +${spreadJumps(r)}, jump damage +${3 * r}%`,
    mods: [{ stat: 'arc.chainJumps', op: 'add', value: spreadJumps(r) }, { stat: 'arc.chainShare', op: 'add', value: 3 * r }],
  })),

  /* ---------- forms: cost 3, level 12, nothing else; each works on a tower that bought nothing else ---------- */
  {
    // COMBAT 2.3: 2.5 bolts a second of 105, 8 jumps at 50% within 1.9 tiles, each +90% of the hit; the gun's band.
    id: CHAIN, kind: 'keystone', name: 'Chain Lightning', glyph: 'chain', path: 'chain', col: 1, row: 2,
    ranks: [{
      text: '8 jumps, jump range +27%; each jump deals 90% of the hit more than the one before',
      mods: [
        { stat: 'arc.chainJumps', op: 'add', value: 3 },
        { stat: 'arc.chainRange', op: 'pct', value: 27 },
        { stat: 'arc.chainGrowth', op: 'add', value: 90 },
        { stat: 'damage', op: 'mul', value: 0.81 },
      ],
    }],
    cost: [3], requires: [{ level: FORM_LEVEL }], exclusive: 'p:arc/spec', best: 'Crowds',
    grants: ['arc.chainLightning'],
    tradeoff: 'Damage -19%',
  },
  {
    // COMBAT 2.3: 1.75 bolts a second of 600, 2 jumps at 80%; its own band, slower than the gun's (1.75 to 2.8).
    id: VOLTAGE, kind: 'keystone', name: 'Heavy Arc', glyph: 'overload', path: 'voltage', col: 3, row: 2,
    ranks: [{
      text: 'Heavy bolts: damage x4.6, 2 jumps at 80%; 20% of hits stun 0.3 s, stunned enemies take +100%',
      mods: [
        { stat: 'damage', op: 'mul', value: 4.6 },
        { stat: 'arc.chainShare', op: 'add', value: 30 },
        { stat: 'arc.stunChance', op: 'add', value: 20 },
        { stat: 'arc.stunTime', op: 'add', value: 0.3 },
        { stat: 'arc.hvStunned', op: 'add', value: 100 },
        { stat: 'rate', op: 'mul', value: 0.7 },
        { stat: 'arc.chainJumps', op: 'mul', value: 0.4 },
      ],
    }],
    band: { min: 1.75, max: 2.8 },
    cost: [3], requires: [{ level: FORM_LEVEL }], exclusive: 'p:arc/spec', best: 'Armour, bosses',
    grants: ['arc.stun', 'arc.highVoltage'],
    tradeoff: '1.75 bolts a second, jumps -60%',
  },
  {
    // The Arc Network grants its links itself (2 s, 120% + 400% a second, 4 + 4 links of round 2).
    // COMBAT 2.3: 1.9 bolts a second of 107, 5 jumps; its own band, slower than the gun's (1.9 to 3).
    id: NETWORK, kind: 'keystone', name: 'Arc Network', glyph: 'lock', path: 'network', col: 5, row: 2,
    ranks: [{
      text: 'Jumps link enemies for 2 s, held while in range: 520% damage a second to both ends, 8 links',
      mods: [
        { stat: 'arc.linkTime', op: 'add', value: 2 },
        { stat: 'arc.linkDamage', op: 'add', value: 520 },
        { stat: 'arc.linkMax', op: 'add', value: 8 },
        { stat: 'rate', op: 'mul', value: 0.76 },
        { stat: 'damage', op: 'mul', value: 0.82 },
      ],
    }],
    band: { min: 1.9, max: 3 },
    cost: [3], requires: [{ level: FORM_LEVEL }], exclusive: 'p:arc/spec', best: 'Swarms',
    grants: ['arc.link', 'arc.teslaNetwork'],
    tradeoff: '1.9 bolts a second, damage -18%',
  },

  /* ---------- Chain Lightning upgrades ---------- */
  upgrade('forking-bolt', CHAIN, 'chain', 'Forking Bolt', 'split', 0.5,
    (r) => ({ text: `${15 * r}% chance a jump forks in two`, mods: [{ stat: 'arc.forkChance', op: 'add', value: 15 * r }] }), ['arc.fork']),
  upgrade('rebound', CHAIN, 'chain', 'Rebound', 'multi', 1, (r) => ({
    text: `Spare jumps strike back with ${[20, 35, 50][r - 1]}% damage`,
    mods: [{ stat: 'arc.reboundShare', op: 'add', value: [20, 35, 50][r - 1] }],
  }), ['arc.rebound']),
  upgrade('sustained-current', CHAIN, 'chain', 'Sustained Current', 'charge', 1.5,
    (r) => ({ text: `Jump damage +${12 * r}%`, mods: [{ stat: 'arc.chainShare', op: 'add', value: 12 * r }] })),

  /* ---------- Heavy Arc upgrades ---------- */
  upgrade('stunning-shock', VOLTAGE, 'voltage', 'Stunning Shock', 'shock', 2.5, (r) => ({
    text: `Stun chance +${10 * r}%, stun +${r2(0.1 * r)} s`,
    mods: [{ stat: 'arc.stunChance', op: 'add', value: 10 * r }, { stat: 'arc.stunTime', op: 'add', value: r2(0.1 * r) }],
  }), ['arc.stun']),
  upgrade('overload', VOLTAGE, 'voltage', 'Boosted Bolt', 'overload', 3, (r) => ({
    text: `Every 5th bolt: x${3 + r} damage, and it stuns`,
    mods: [{ stat: 'arc.overloadEvery', op: 'add', value: 5 }, { stat: 'arc.overloadMult', op: 'add', value: 3 + r }],
  }), ['arc.overload']),
  upgrade('ionize', VOLTAGE, 'voltage', 'Ionize', 'mark', 3.5,
    (r) => ({ text: `First target takes +${10 * r}% damage for 3 s`, mods: [{ stat: 'arc.ionize', op: 'add', value: 10 * r }] }), ['arc.ionizeMark']),

  /* ---------- Arc Network upgrades ---------- */
  upgrade('lingering-charge', NETWORK, 'network', 'Lingering Charge', 'duration', 4.5, (r) => ({
    text: `Link duration +${r} s, link damage +${20 * r}%`,
    mods: [{ stat: 'arc.linkTime', op: 'add', value: r }, { stat: 'arc.linkDamage', op: 'add', value: 20 * r }],
  })),
  upgrade('death-spark', NETWORK, 'network', 'Death Spark', 'shock', 5, (r) => ({
    text: `Dying linked enemies pass links on: ${[150, 225, 300][r - 1]}% spark`,
    mods: [{ stat: 'arc.sparkShare', op: 'add', value: [150, 225, 300][r - 1] }],
  }), ['arc.deathSpark']),
  upgrade('more-links', NETWORK, 'network', 'More Links', 'chain', 5.5,
    (r) => ({ text: `Links at once +${2 * r}`, mods: [{ stat: 'arc.linkMax', op: 'add', value: 2 * r }] })),
];

/* =====================================================================================================
 * Secondary tree s:arc: the gateway only. As a second weapon the Arc adds "Charged". Its stats and mechanics stay
 * whole: the other weapons' pairings x:<other>+arc read them.
 * ===================================================================================================== */

const SECONDARY_STATS: StatDef[] = [
  { id: 'arc.chargePerHit', label: 'Charge per hit', base: 10, min: 0, conditional: true },
  { id: 'arc.chargeMax', label: 'Charge to discharge', base: 100, lowerIsBetter: true, min: 1, conditional: true },
  { id: 'arc.discharge', label: 'Discharge damage', unit: '%', base: 150, conditional: true },
  { id: 'arc.jumps', label: 'Jumps', base: 2, integer: true, min: 0, conditional: true },
  { id: 'arc.jumpRange', label: 'Jump range', digits: 1, base: 8, conditional: true },
  { id: 'arc.jumpShare', label: 'Jump damage', unit: '%', base: 50, min: 0, conditional: true },
  { id: 'arc.shockTime', label: 'Discharge stun', unit: 's', digits: 1, base: 0, conditional: true },
  { id: 'arc.conductShare', label: 'Charge passed by jumps', unit: '%', base: 0, min: 0, max: 100, conditional: true },
  // Capped at 5, or one discharge could clear a screen by itself.
  { id: 'arc.cascadeDepth', label: 'Discharges in a row after the first', base: 0, integer: true, min: 0, max: 5, conditional: true },
  // Loop guard of every discharge, whoever sets it off (the Arc implementer's DISCHARGE_GUARD).
  { id: 'arc.dischargeGuard', label: 'Discharge guard per enemy', unit: 's', digits: 1, base: 1, min: 0, conditional: true },
  // Round 2, ruling 5: charge from a blast or a pierce reaches only the first few enemies, or it multiplies with crowds.
  { id: 'arc.areaCharge', label: 'Enemies one blast or pierce charges', base: 3, integer: true, min: 1, conditional: true },
];

const SECONDARY_MECHANICS: MechanicDef[] = [
  {
    id: 'arc.charge', name: 'Charge and Discharge',
    text: "Each hit adds {arc.chargePerHit} charge to the enemy. At {arc.chargeMax} it discharges: {arc.discharge} of the tower's damage to it, then {arc.jumps} jumps to enemies within {arc.jumpRange}, each with {arc.jumpShare} of the discharge. An enemy discharges at most once every {arc.dischargeGuard}. One blast or one piercing shot charges at most {arc.areaCharge} enemies.",
    stats: ['arc.chargePerHit', 'arc.chargeMax', 'arc.discharge', 'arc.jumps', 'arc.jumpRange', 'arc.jumpShare', 'arc.dischargeGuard', 'arc.areaCharge'],
  },
  {
    id: 'arc.shock', name: 'Shock',
    text: 'A discharge stuns the charged enemy for {arc.shockTime}.',
    stats: ['arc.shockTime'],
  },
  {
    id: 'arc.conduction', name: 'Conduction',
    text: 'Each jump also leaves {arc.conductShare} of a hit\'s charge on the enemy it reaches, so charge spreads through the crowd.',
    stats: ['arc.conductShare', 'arc.chargePerHit'],
  },
  {
    id: 'arc.chainReaction', name: 'Runaway Current',
    text: 'An enemy whose charge a jump fills discharges at once: after the first discharge, up to {arc.cascadeDepth} more can follow in a row.',
    stats: ['arc.cascadeDepth', 'arc.conductShare'],
  },
  {
    id: 'arc.capacitor', name: 'Capacitor Burst',
    text: 'The tower shows the charge stored on its target: discharges of {arc.discharge} at {arc.chargeMax} charge, {arc.jumps} jumps, a stun of {arc.shockTime}.',
    stats: ['arc.chargeMax', 'arc.discharge', 'arc.jumps', 'arc.shockTime'],
  },
];

const SECONDARY_NODES: NodeDef[] = [
  {
    id: 's:arc/gateway', kind: 'gateway', name: 'Arc Mastery', glyph: 'gateway', col: 2.5, row: 0,
    ranks: [{ text: 'Charged: hits charge enemies; a full charge discharges as jumping lightning' }],
    cost: [2], requires: [{ level: 8 }],
  },
];

/* =====================================================================================================
 * The weapon
 * ===================================================================================================== */

export const WEAPON: WeaponDef = {
  id: 'arc',
  name: 'Arc',
  noun: 'Bolts',
  line: 'Short-range lightning that jumps from enemy to enemy: weak alone, strong in a crowd, double damage to shields. It grows into crowd-sweeping Chain Lightning, armour-cracking Heavy Arc or a swarm-holding Arc Network.',
  delivery: 'chain',
  directDps: {
    formula: 'shots',
    note: "Damage x fire rate on the bolt's first target only. Jumps, links and explosions strike other enemies and are shown apart (Jumps, Jump damage, Growth per jump, Link damage): on a crowd they are most of the damage.",
  },
  base: {
    damage: 130, rate: 2.5, range: 11, crit: 5, critMult: 2, shieldMult: 2,
    'arc.chainJumps': 5, 'arc.chainRange': 6, 'arc.chainShare': 50, 'arc.chainGrowth': 0,
    'arc.forkChance': 0, 'arc.reboundShare': 0, 'arc.stunChance': 0, 'arc.stunTime': 0,
    'arc.overloadEvery': 0, 'arc.overloadMult': 0, 'arc.ionize': 0, 'arc.hvStunned': 0,
    'arc.linkTime': 0, 'arc.linkDamage': 0, 'arc.linkMax': 0, 'arc.sparkShare': 0,
  },
  // ENEMIES_BUILD.md "The six guns": 2.5 to 4 bolts a second, whatever is bought (src/rpg/model/band.ts).
  band: { min: 2.5, max: 4 },
  stats: PRIMARY_STATS,
  mechanics: PRIMARY_MECHANICS,
  primary: PRIMARY,
  secondary: {
    adds: 'Charged',
    signature: 'Hits charge enemies; a full charge discharges as lightning that jumps on.',
    paths: [],
    stats: SECONDARY_STATS,
    mechanics: SECONDARY_MECHANICS,
    nodes: SECONDARY_NODES,
  },
};

/* =====================================================================================================
 * Pairings with the Arc as PRIMARY: x:arc+<s>/lane (5 steps), two synergies (level 20, 3 points, one exclusive
 * group) and a bar of 5 steps for each. Kept of round 2's two or three keystones: one for crowds and one for a
 * single big enemy where the pairing has both.
 * They read these stats of the other weapons' secondary trees (their owners keep them): cannon.payload,
 * cannon.radius, cannon.targets; beam.lockTime, beam.lockPower; gunner.windUp, gunner.windTime, gunner.nth,
 * gunner.countPower; missile.seekReach, missile.carryDamage; railgun.passes, railgun.passLoss.
 * ===================================================================================================== */

/** The pairing's lane: 5 steps of 1 point that strengthen what the gateway added. */
const pairLane = (pair: string, name: string, glyph: NodeDef['glyph'], step: (r: number) => RankDef): NodeDef => ({
  id: `x:${pair}/lane`, kind: 'hybrid', role: 'lane', name, glyph, col: 2.5, row: 1, ranks: ranks(5, paid(step)), cost: ones(5),
});
/** A synergy: level 20, 3 points, one of the pairing's exclusive group. */
const synergy = (pair: string, slug: string, name: string, glyph: NodeDef['glyph'], col: number, best: string, rank: RankDef, grants: string[], tradeoff: string, revokes?: string[]): NodeDef => ({
  id: `x:${pair}/${slug}`, kind: 'hybridKeystone', name, glyph, col, row: 2, ranks: [rank], cost: [3],
  requires: [{ level: SYNERGY_LEVEL }], exclusive: `x:${pair}/keystone`, best, grants, tradeoff, ...(revokes ? { revokes } : {}),
});
/** A synergy's bar: 5 steps of 1 point, open once the synergy is owned. */
const bar = (syn: NodeDef, slug: string, name: string, glyph: NodeDef['glyph'], step: (r: number) => RankDef): NodeDef => ({
  id: `${syn.id.slice(0, syn.id.indexOf('/'))}/${slug}`, kind: 'hybrid', role: 'bar', name, glyph, col: syn.col, row: 3,
  ranks: ranks(5, paid(step)), cost: ones(5), requires: [{ node: syn.id }],
});

/* ---------- arc+cannon: Explosive Bolts (Cannon mastery's explosion: cannon.payload, cannon.radius, cannon.targets) ----------
 * The final explosion is a Cannon mastery explosion: cannon.payload (raised to 40% by the gateway) plus a share per
 * jump, within cannon.radius, on the cannon.targets nearest (round 2, ruling 5). Kept: Chain Demolition (crowds,
 * 165 in round 2) and Final Charge (168, the best of the pairing). Gone: Detonation Loop (under 1% in the profile)
 * and the three row-0 hybrids. */
const DEMOLITION = synergy('arc+cannon', 'chain-demolition', 'Chain Demolition', 'blast', 1.5, 'Crowds', {
  text: 'Every enemy on the chain explodes as the bolt leaves it, not only the last one',
  mods: [{ stat: 'cannon.payload', op: 'mul', value: 0.75 }, { stat: 'arc+cannon.perJump', op: 'mul', value: 0.75 }],
}, ['arc+cannon.demolition'], 'Explosion damage -25%');
const FINAL = synergy('arc+cannon', 'final-charge', 'Final Charge', 'overload', 3.5, 'Tough groups', {
  text: 'Jumps store their power: the last explosion gets x3 per jump and +50% radius',
  mods: [
    { stat: 'arc+cannon.perJump', op: 'mul', value: 3 },
    { stat: 'cannon.radius', op: 'pct', value: 50 },
    { stat: 'arc.chainShare', op: 'mul', value: 0.5 },
  ],
}, ['arc+cannon.finalCharge'], 'Jump damage -50%');

const ARC_CANNON: PairDef = {
  id: 'arc+cannon', primary: 'arc', secondary: 'cannon',
  name: 'Explosive Bolts',
  text: 'The last enemy each bolt jumps to explodes; longer chains, bigger explosions.',
  role: 'Clears crowds, hardest at the far end of the chain.',
  bullets: [],
  gateway: {
    text: 'The last enemy of each chain explodes for 40% of the hit, +6% per jump, on the 4 nearest',
    mods: [{ stat: 'cannon.payload', op: 'add', value: 10 }],
    grants: ['arc+cannon.cascade'],
  },
  stats: [
    { id: 'arc+cannon.perJump', label: 'Explosion damage per jump', unit: '%', base: 6, min: 0, conditional: true },
  ],
  mechanics: [
    {
      id: 'arc+cannon.cascade', name: 'Explosive Bolts',
      text: "The last enemy of a chain explodes for {cannon.payload} of the hit's damage plus {arc+cannon.perJump} per jump made, on the {cannon.targets} nearest enemies within {cannon.radius}. One explosion per bolt.",
      stats: ['cannon.payload', 'arc+cannon.perJump', 'cannon.radius', 'cannon.targets'],
    },
    {
      id: 'arc+cannon.demolition', name: 'Chain Demolition',
      text: 'Every enemy on the chain explodes as the bolt leaves it, not only the last one.',
      stats: ['cannon.payload', 'arc+cannon.perJump', 'cannon.radius'],
    },
    {
      id: 'arc+cannon.finalCharge', name: 'Final Charge',
      text: 'Jumps deal {arc.chainShare} of the hit; the final explosion carries {arc+cannon.perJump} per jump.',
      stats: ['arc.chainShare', 'arc+cannon.perJump', 'cannon.radius'],
    },
  ],
  nodes: [
    pairLane('arc+cannon', 'Explosive Bolts', 'blast', (r) => ({ text: `Explosion +${2 * r}% of the hit per jump`, mods: [{ stat: 'arc+cannon.perJump', op: 'add', value: 2 * r }] })),
    DEMOLITION,
    FINAL,
    bar(DEMOLITION, 'bigger-blasts', 'Bigger Blasts', 'blast', (r) => ({ text: `Explosion damage +${4 * r}% of the hit`, mods: [{ stat: 'cannon.payload', op: 'add', value: 4 * r }] })),
    bar(FINAL, 'stored-charge', 'Stored Charge', 'overload', (r) => ({ text: `Final explosion +${2 * r}% per jump`, mods: [{ stat: 'arc+cannon.perJump', op: 'add', value: 2 * r }] })),
  ],
};

/* ---------- arc+beam: Lock-on Bolts (Beam mastery's Lock: beam.lockTime, beam.lockPower) ----------
 * Jumps leave tethers that fill Lock (in half the mastery's Lock time) and grow with it. Kept: Tether Web (crowds)
 * and Focal Tether (one big enemy). Gone: Snap Line, Focused Links, Steady Current, Accumulator. */
const WEB = synergy('arc+beam', 'tether-web', 'Tether Web', 'chain', 1.5, 'Crowds', {
  text: 'Tethers hold while both ends are in range; tether damage +200%',
  // Fire rate -15% until the guns of 12 December: now damage, at the same worth (the band holds the rhythm).
  mods: [{ stat: 'arc+beam.tetherDamage', op: 'add', value: 200 }, { stat: 'damage', op: 'mul', value: 0.85 }],
}, ['arc+beam.web'], 'Damage -15%');
const FOCAL = synergy('arc+beam', 'focal-tether', 'Focal Tether', 'focus', 3.5, 'One big enemy', {
  text: "All tethers pour their damage into the bolt's first target; full-Lock bonus +200%",
  mods: [{ stat: 'arc+beam.lockDamage', op: 'add', value: 200 }],
}, ['arc+beam.focal'], 'Tethers spare the crowd');

const ARC_BEAM: PairDef = {
  id: 'arc+beam', primary: 'arc', secondary: 'beam',
  name: 'Lock-on Bolts',
  text: 'Enemies a bolt joins stay tethered, and the tether grows stronger as it locks on.',
  role: 'Damage between bolts, best on dense, slow waves.',
  bullets: [],
  gateway: {
    text: 'Jumps leave 2 s tethers: 40% of the damage a second to both ends, +100% at full Lock (2 s)',
    mods: [{ stat: 'beam.lockTime', op: 'mul', value: 0.5 }],
    grants: ['arc+beam.tether'],
  },
  stats: [
    { id: 'arc+beam.tetherTime', label: 'Tether duration', unit: 's', digits: 1, base: 2, min: 0, conditional: true },
    { id: 'arc+beam.tetherDamage', label: 'Tether damage per second', unit: '%', base: 40, min: 0, conditional: true },
    { id: 'arc+beam.lockDamage', label: 'Tether bonus at full Lock', unit: '%', base: 100, min: 0, conditional: true },
  ],
  mechanics: [
    {
      id: 'arc+beam.tether', name: 'Lock-on Bolts',
      text: "Enemies joined by a jump stay tethered for {arc+beam.tetherTime}. A tether deals {arc+beam.tetherDamage} of the tower's damage per second to both ends; it fills Lock over {beam.lockTime} and at full Lock deals +{arc+beam.lockDamage} more, scaled by Lock strength ({beam.lockPower}).",
      stats: ['arc+beam.tetherTime', 'arc+beam.tetherDamage', 'arc+beam.lockDamage', 'beam.lockTime', 'beam.lockPower'],
    },
    {
      id: 'arc+beam.web', name: 'Tether Web',
      text: 'Tethers no longer fade while both ends are in the tower\'s range.',
      stats: ['arc+beam.tetherDamage'],
    },
    {
      id: 'arc+beam.focal', name: 'Focal Tether',
      text: "Every tether pours its damage into the bolt's first target instead of its two ends, full-Lock bonus ({beam.lockPower} strength) included.",
      stats: ['arc+beam.tetherDamage', 'arc+beam.lockDamage', 'beam.lockPower'],
    },
  ],
  nodes: [
    pairLane('arc+beam', 'Lock-on Bolts', 'lock', (r) => ({ text: `Tethers lock on ${8 * r}% sooner`, mods: [{ stat: 'beam.lockTime', op: 'pct', value: -8 * r }] })),
    WEB,
    FOCAL,
    bar(WEB, 'dense-web', 'Dense Web', 'chain', (r) => ({ text: `Tether damage +${30 * r}%`, mods: [{ stat: 'arc+beam.tetherDamage', op: 'add', value: 30 * r }] })),
    bar(FOCAL, 'focal-lock', 'Focal Lock', 'focus', (r) => ({ text: `Tether bonus at full Lock +${30 * r}%`, mods: [{ stat: 'arc+beam.lockDamage', op: 'add', value: 30 * r }] })),
  ],
};

/* ---------- arc+gunner: Rapid Bolts (Gunner mastery's wind-up: gunner.windUp, gunner.windTime, gunner.windHold; hit counter gunner.nth) ----------
 * The Gunner on a slow gun adds salvos, not a faster stream (ENEMIES_BUILD.md "The six guns"): every attack is a
 * salvo of 2 bolts at half damage each, each with its own jumps, then the Arc's normal pause; the wind-up makes the
 * bolts grow (it was fire rate, +25% at full wind-up: the same worth, rate x damage). Kept: Hammer Bolt (one big
 * enemy, 149 in round 2, the best of the pairing) and Scatter Volley (crowds); their fire rate trade-offs are now the
 * same trade-off on damage. Gone: Storm Gatling (the wind-up is now the gateway and the lane), the Storm Volley
 * stacks, Spark Spray, Rolling Thunder, Held Charge. */
const HAMMER = synergy('arc+gunner', 'hammer-bolt', 'Hammer Bolt', 'overload', 1.5, 'One big enemy', {
  text: 'Every 6th bolt is a hammer: x3 damage and 1 more jump',
  // Fire rate -20% until the guns of 12 December: now damage, at the same worth.
  mods: [{ stat: 'gunner.nth', op: 'add', value: -2 }, { stat: 'damage', op: 'mul', value: 0.8 }],
}, ['arc+gunner.hammer'], 'Damage -20%');
const SCATTER = synergy('arc+gunner', 'scatter-volley', 'Scatter Volley', 'target', 3.5, 'Crowds', {
  text: 'Each shot fires 2 more bolts at other enemies, each with 50% damage and its own chain',
  // Fire rate -25% until the guns of 12 December: now damage, at the same worth.
  mods: [{ stat: 'arc+gunner.scatter', op: 'add', value: 2 }, { stat: 'damage', op: 'mul', value: 0.75 }],
}, ['arc+gunner.scatter'], 'Damage -25%');

const ARC_GUNNER: PairDef = {
  id: 'arc+gunner', primary: 'arc', secondary: 'gunner',
  name: 'Rapid Bolts',
  text: 'The Arc fires salvos of bolts that grow while it keeps firing.',
  role: 'More bolts at once, harder in long fights; the growth is lost when the tower pauses.',
  bullets: [],
  gateway: {
    text: 'Salvos of 2 bolts at 50%; over 4 s of firing, bolts grow +25%; a pause resets it',
    mods: [{ stat: 'arc+gunner.salvo', op: 'add', value: 1 }, { stat: 'arc+gunner.salvoDamage', op: 'mul', value: 0.5 }],
    grants: ['arc+gunner.salvo'],
  },
  stats: [
    { id: 'arc+gunner.salvo', label: 'Bolts per salvo', base: 1, integer: true, min: 1 },
    { id: 'arc+gunner.salvoDamage', label: 'Salvo bolt damage', unit: '%', base: 100, min: 0 },
    { id: 'arc+gunner.hammerMult', label: 'Hammer bolt damage', unit: 'x', digits: 1, base: 3, min: 0, conditional: true },
    { id: 'arc+gunner.hammerJumps', label: 'Hammer bolt extra jumps', base: 1, integer: true, min: 0, conditional: true },
    { id: 'arc+gunner.scatter', label: 'Extra bolts per shot', base: 0, integer: true, min: 0, conditional: true },
    { id: 'arc+gunner.scatterShare', label: 'Extra bolt damage', unit: '%', base: 50, min: 0, conditional: true },
  ],
  mechanics: [
    {
      id: 'arc+gunner.salvo', name: 'Rapid Bolts',
      text: "Every attack is a salvo of {arc+gunner.salvo} bolts at the target, each with {arc+gunner.salvoDamage} of the damage and its own jumps, then the Arc's normal pause. While the Arc keeps firing, its bolts grow over {gunner.windTime} by up to +{gunner.windUp}; a pause longer than {gunner.windHold} resets it.",
      stats: ['arc+gunner.salvo', 'arc+gunner.salvoDamage', 'gunner.windUp', 'gunner.windTime', 'gunner.windHold'],
    },
    {
      id: 'arc+gunner.hammer', name: 'Hammer Bolt',
      text: 'Every {gunner.nth}th bolt is a hammer: {arc+gunner.hammerMult} damage, scaled by the repeat damage ({gunner.countPower}), and {arc+gunner.hammerJumps} more jumps.',
      stats: ['gunner.nth', 'arc+gunner.hammerMult', 'arc+gunner.hammerJumps', 'gunner.countPower'],
    },
    {
      id: 'arc+gunner.scatter', name: 'Scatter Volley',
      text: 'Each shot is a volley: besides the bolt at the target, {arc+gunner.scatter} more bolts strike other enemies in range, each with {arc+gunner.scatterShare} of the damage and its own chain.',
      stats: ['arc+gunner.scatter', 'arc+gunner.scatterShare'],
    },
  ],
  nodes: [
    pairLane('arc+gunner', 'Rapid Bolts', 'spin', (r) => ({ text: `Bolt growth at full wind-up +${5 * r}%`, mods: [{ stat: 'gunner.windUp', op: 'add', value: 5 * r }] })),
    HAMMER,
    SCATTER,
    bar(HAMMER, 'heavy-hammer', 'Heavy Hammer', 'overload', (r) => ({ text: `Hammer bolt damage +${r2(0.4 * r)}x`, mods: [{ stat: 'arc+gunner.hammerMult', op: 'add', value: r2(0.4 * r) }] })),
    bar(SCATTER, 'strong-scatter', 'Strong Scatter', 'target', (r) => ({ text: `Extra bolt damage +${8 * r}%`, mods: [{ stat: 'arc+gunner.scatterShare', op: 'add', value: 8 * r }] })),
  ],
};

/* ---------- arc+missile: Homing Bolts (Missile mastery's pursuit: missile.seekReach, missile.carryDamage) ----------
 * Jumps that find nothing near fly on as homing sparks. Kept: Hunter Swarm (crowds) and Pursuit Lock (one big
 * enemy). Gone: Relentless Bolt (under 1% in the profile), Warhead Sparks, Target Priority, Far Sparks. */
const SWARM = synergy('arc+missile', 'hunter-swarm', 'Hunter Swarm', 'multi', 1.5, 'Crowds', {
  text: 'Every bolt also sends 3 homing sparks at other enemies; each jumps on once',
  mods: [{ stat: 'arc+missile.swarm', op: 'add', value: 3 }, { stat: 'damage', op: 'mul', value: 0.85 }],
}, ['arc+missile.hunterSwarm'], 'Damage -15%');
const PURSUIT = synergy('arc+missile', 'pursuit-lock', 'Pursuit Lock', 'lock', 3.5, 'One big enemy', {
  text: "Spare jumps turn back and strike the bolt's first target at full jump damage",
  mods: [{ stat: 'arc.chainShare', op: 'add', value: -10 }],
}, ['arc+missile.lock'], 'Jump damage -10%', ['arc.rebound']);

const ARC_MISSILE: PairDef = {
  id: 'arc+missile', primary: 'arc', secondary: 'missile',
  name: 'Homing Bolts',
  text: 'Jumps with no enemy near fly on as homing sparks to enemies further away.',
  role: 'Chains that still pay off on thin, spread-out waves.',
  bullets: [],
  gateway: {
    text: 'Jumps with no enemy near fly on as homing sparks up to 16 away, with 60% of a jump',
    mods: [{ stat: 'missile.seekReach', op: 'mul', value: 2 }],
    grants: ['arc+missile.seek'],
  },
  stats: [
    { id: 'arc+missile.swarm', label: 'Sparks per bolt', base: 0, integer: true, min: 0, conditional: true },
    { id: 'arc+missile.swarmJumps', label: 'Jumps per swarm spark', base: 1, integer: true, min: 0, conditional: true },
    { id: 'arc+missile.lockShare', label: 'Turned-back jump damage', unit: '%', base: 100, min: 0, conditional: true },
  ],
  mechanics: [
    {
      id: 'arc+missile.seek', name: 'Homing Bolts',
      text: "Jumps that find no enemy within jump range become homing sparks that reach {missile.seekReach}, each with {missile.carryDamage} of a jump's damage.",
      stats: ['missile.seekReach', 'missile.carryDamage'],
    },
    {
      id: 'arc+missile.hunterSwarm', name: 'Hunter Swarm',
      text: 'Every bolt also launches {arc+missile.swarm} homing sparks at other enemies within {missile.seekReach}, each with {missile.carryDamage} of the hit; each starts its own chain of {arc+missile.swarmJumps} jump(s).',
      stats: ['arc+missile.swarm', 'arc+missile.swarmJumps', 'missile.seekReach', 'missile.carryDamage'],
    },
    {
      id: 'arc+missile.lock', name: 'Pursuit Lock',
      text: "Jumps with no new enemy to reach turn back and strike the bolt's first target with {arc+missile.lockShare} of the jump damage.",
      stats: ['arc+missile.lockShare'],
    },
  ],
  nodes: [
    pairLane('arc+missile', 'Homing Bolts', 'homing', (r) => ({ text: `Spark reach +${10 * r}%`, mods: [{ stat: 'missile.seekReach', op: 'pct', value: 10 * r }] })),
    SWARM,
    PURSUIT,
    bar(SWARM, 'hunter-sparks', 'Hunter Sparks', 'multi', (r) => ({ text: `Spark damage +${12 * r}%`, mods: [{ stat: 'missile.carryDamage', op: 'add', value: 12 * r }] })),
    bar(PURSUIT, 'hard-pursuit', 'Hard Pursuit', 'lock', (r) => ({ text: `Turned-back jumps deal +${10 * r}%`, mods: [{ stat: 'arc+missile.lockShare', op: 'add', value: 10 * r }] })),
  ],
};

/* ---------- arc+railgun: Piercing Bolts (Railgun mastery's pierce: railgun.passes, railgun.passLoss) ----------
 * Every jump is a lance that pierces the enemies on its line. The pairing had two keystones; both stay: Lance
 * Chain (crowds) and Breach Bolt (one big enemy, 142 in round 2). Gone: Overshoot, Focused Lance, Breaching
 * Current. */
const LANCE = synergy('arc+railgun', 'lance-chain', 'Lance Chain', 'chain', 1.5, 'Crowds', {
  text: 'Jumps reach twice as far and lances lose no damage',
  mods: [
    { stat: 'arc.chainRange', op: 'mul', value: 2 },
    { stat: 'railgun.passLoss', op: 'mul', value: 0 },
    { stat: 'arc.chainShare', op: 'add', value: -10 },
  ],
}, ['arc+railgun.lanceChain'], 'Jump damage -10%');
const BREACH = synergy('arc+railgun', 'breach-bolt', 'Breach Bolt', 'pierce', 3.5, 'One big enemy', {
  text: 'The bolt pierces its whole line at full damage; the chain starts from the last enemy',
  mods: [{ stat: 'arc.chainShare', op: 'add', value: -10 }],
}, ['arc+railgun.breachBolt'], 'Jump damage -10%');

const ARC_RAILGUN: PairDef = {
  id: 'arc+railgun', primary: 'arc', secondary: 'railgun',
  name: 'Piercing Bolts',
  text: 'Every jump is a straight lance that also strikes the enemies on its line.',
  role: 'Chains that rake a packed lane.',
  bullets: [],
  gateway: {
    text: 'Every jump also pierces 2 enemies on its line, each taking the jump less 60%',
    mods: [{ stat: 'railgun.passes', op: 'add', value: 1 }, { stat: 'railgun.passLoss', op: 'add', value: 30 }],
    grants: ['arc+railgun.lance'],
  },
  stats: [],
  mechanics: [
    {
      id: 'arc+railgun.lance', name: 'Piercing Bolts',
      text: "Every jump is a lance: it also strikes up to {railgun.passes} enemies standing on the line between its two ends, each taking the jump's damage less {railgun.passLoss}.",
      stats: ['railgun.passes', 'railgun.passLoss'],
    },
    {
      id: 'arc+railgun.lanceChain', name: 'Lance Chain',
      text: 'Jumps reach twice as far, and lances lose no damage.',
      stats: ['arc.chainRange', 'railgun.passLoss'],
    },
    {
      id: 'arc+railgun.breachBolt', name: 'Breach Bolt',
      text: 'The bolt pierces every enemy in a line up to the tower\'s range; the chain starts from the last enemy pierced.',
      stats: [],
    },
  ],
  nodes: [
    pairLane('arc+railgun', 'Piercing Bolts', 'pierce', (r) => ({ text: `Lance damage lost per enemy -${6 * r}%`, mods: [{ stat: 'railgun.passLoss', op: 'add', value: -6 * r }] })),
    LANCE,
    BREACH,
    bar(LANCE, 'long-lances', 'Long Lances', 'chain', (r) => ({ text: `Jump range +${10 * r}%`, mods: [{ stat: 'arc.chainRange', op: 'pct', value: 10 * r }] })),
    bar(BREACH, 'breach-current', 'Breach Current', 'pierce', (r) => ({ text: `Jump damage +${10 * r}%`, mods: [{ stat: 'arc.chainShare', op: 'add', value: 10 * r }] })),
  ],
};


/* ---------- arc+plasma: Plasma Bolts (Plasma's lent field: plasma.lendShare, plasma.lendTime, plasma.lendShield,
 * plasma.lendGuard) ----------
 * concept/docs/next/PLASMA_PREVIEW.md section 4: "The last enemy of each chain is left standing in a field of plasma;
 * longer chains, wider fields." The gateway, the lane and both synergies carry the proposal's numbers: a field at
 * the chain's end of 30% of the bolt a second for 1.5 s (the lent field: x2.5 against shields, at most one every
 * 0.5 s), radius 0.4 tile (1.6) +0.05 tile (0.2) per jump; the lane is Plasma's general lane (+6% a step); Field
 * Chain puts a field at half strength under every other enemy of the chain; Disruptor Bolt sends the spare jumps
 * back to the first target, each keeping its shield down 1 s longer.
 * DERIVED, NOT MEASURED (the proposal names no trade-off and no bar): Disruptor Bolt's trade-off, jump damage -10,
 * and its revoking Rebound are Pursuit Lock's (arc+missile: the other synergy that turns the spare jumps back);
 * Field Chain's trade-off is its own half strength. The bars add a tenth of the synergy's number a step, as Bigger
 * Blasts (+4 on 40) and Hard Pursuit (+10 on 100): chain fields +5% a step on 50, +0.1 s a step on 1 s per
 * returned jump. */
const FIELD_CHAIN = synergy('arc+plasma', 'field-chain', 'Field Chain', 'radius', 1.5, 'Crowds', {
  text: 'Every enemy on the chain gets a small field too, each at 50% strength',
  mods: [{ stat: 'arc+plasma.chainShare', op: 'add', value: 50 }],
}, ['arc+plasma.fieldChain'], 'Chain fields at half strength');
const DISRUPTOR_BOLT = synergy('arc+plasma', 'disruptor-bolt', 'Disruptor Bolt', 'shield', 3.5, 'One big enemy', {
  text: 'Spare jumps return to the first target, each keeping its shield down 1 s longer',
  mods: [{ stat: 'arc+plasma.returnDisrupt', op: 'add', value: 1 }, { stat: 'arc.chainShare', op: 'add', value: -10 }],
}, ['arc+plasma.disruptor'], 'Jump damage -10%', ['arc.rebound']);

const PLASMA_BOLTS: PairDef = {
  id: 'arc+plasma', primary: 'arc', secondary: 'plasma',
  name: 'Plasma Bolts',
  text: 'The last enemy of each chain is left standing in a field of plasma; longer chains, wider fields.',
  role: 'Leaves plasma where the chain ends, on the far side of a crowd.',
  bullets: [],
  gateway: {
    text: 'A field at the chain\'s end: 30% of the bolt a second for 1.5 s, radius 1.6, +0.2 per jump',
    grants: ['arc+plasma.end'],
  },
  stats: [
    { id: 'arc+plasma.radius', label: 'End field radius', digits: 1, base: 1.6, min: 0, conditional: true },
    { id: 'arc+plasma.radiusPerJump', label: 'End field radius per jump', digits: 2, base: 0.2, min: 0, conditional: true },
    { id: 'arc+plasma.chainShare', label: 'Chain field strength', unit: '%', base: 0, min: 0, max: 100, conditional: true },
    { id: 'arc+plasma.returnDisrupt', label: 'Shield kept down per returned jump', unit: 's', digits: 1, base: 0, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'arc+plasma.end', name: 'Plasma Bolts', text: 'The last enemy of each chain is left standing in a plasma field of radius {arc+plasma.radius}, {arc+plasma.radiusPerJump} wider per jump made, for {plasma.lendTime}: every enemy in it takes {plasma.lendShare} of the bolt a second, {plasma.lendShield} against shields whatever the tower\'s own. At most one field every {plasma.lendGuard}.', stats: ['arc+plasma.radius', 'arc+plasma.radiusPerJump', 'plasma.lendTime', 'plasma.lendShare', 'plasma.lendShield', 'plasma.lendGuard'] },
    { id: 'arc+plasma.fieldChain', name: 'Field Chain', text: 'With each end field, every other enemy on the chain is left standing in a field of radius {arc+plasma.radius} at {arc+plasma.chainShare} of its strength.', stats: ['arc+plasma.radius', 'arc+plasma.chainShare'] },
    { id: 'arc+plasma.disruptor', name: 'Disruptor Bolt', text: 'Jumps with no new enemy to reach return to the bolt\'s first target with {arc.chainShare} of the hit each, and each keeps its shield down {arc+plasma.returnDisrupt} longer: it is Disrupted and cannot regrow, whoever hits it next.', stats: ['arc.chainShare', 'arc+plasma.returnDisrupt'] },
  ],
  nodes: [
    pairLane('arc+plasma', 'Plasma Bolts', 'radius', (r) => ({ text: `End field +${6 * r}% of the bolt`, mods: [{ stat: 'plasma.lendShare', op: 'add', value: 6 * r }] })),
    FIELD_CHAIN,
    DISRUPTOR_BOLT,
    bar(FIELD_CHAIN, 'strong-chain-fields', 'Strong Chain Fields', 'radius', (r) => ({ text: `Chain field strength +${5 * r}%`, mods: [{ stat: 'arc+plasma.chainShare', op: 'add', value: 5 * r }] })),
    bar(DISRUPTOR_BOLT, 'held-disruption', 'Held Disruption', 'shield', (r) => ({ text: `Shield down +${r2(0.1 * r)} s more per returned jump`, mods: [{ stat: 'arc+plasma.returnDisrupt', op: 'add', value: r2(0.1 * r) }] })),
  ],
};

export const PAIRS: PairDef[] = [ARC_CANNON, ARC_BEAM, ARC_GUNNER, ARC_MISSILE, ARC_RAILGUN, PLASMA_BOLTS];
