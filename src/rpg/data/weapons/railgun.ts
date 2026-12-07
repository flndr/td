// Railgun: primary tree, secondary tree and the five pairings in which it is the PRIMARY weapon.
//
// Identity: one hard-hitting slug per shot that PIERCES enemies along a straight line and ignores part of
// their armour. It pays for that with a slow fire rate and 400 direct DPS on one target (Gunner: 480). Its
// strength is everything behind the first enemy. It has no critical-hit path: precision and crits belong to the
// Gunner's Sniper; the Railgun is about how many enemies one shot passes through and how hard it hits them.
//
// The three paths:
// - Velocity -> Hypervelocity: a faster, longer line that goes through everything on it. Packed lanes of many enemies.
// - Mass -> Mass Driver: one enormous slug, slow, ignores all armour, GAINS damage per enemy it passes.
//   Armoured and big enemies, especially behind a screen of small ones.
// - Rails -> Multi-Rail: several parallel lines per shot, a band instead of a line. Wide paths and big enemies
//   (an enemy wide enough to stand on two lines takes both).
//
// Caps the fight needs: railgun.armorPen and railgun.armorIgnore at 100 (Mass Driver and Armour Breaker add 100);
// railgun.pierce and railgun.passes are counts of enemies and need no cap beyond the line's length.
import type { Mod, NodeDef, PairDef, RankDef, Req, StatDef, WeaponDef, WeaponId } from '../../contract';
import { RULES } from '../rules';

/* ---------- small helpers (local to this file) ---------- */

const add = (stat: string, value: number): Mod => ({ stat, op: 'add', value });
const pct = (stat: string, value: number): Mod => ({ stat, op: 'pct', value });
const mul = (stat: string, value: number): Mod => ({ stat, op: 'mul', value });
const rk = (text: string, ...mods: Mod[]): RankDef => (mods.length ? { text, mods } : { text });
/** Ranks of a node whose effect grows by the same step each rank: text(total) and mods(total) per rank. */
const steps = (n: number, step: number, text: (v: number) => string, mods: (v: number) => Mod[]): RankDef[] =>
  Array.from({ length: n }, (_, i) => rk(text(step * (i + 1)), ...mods(step * (i + 1))));

const P = 'p:railgun';
const S = 's:railgun';
const ROOT = `${P}/root`;
const KEY_LEVEL: Req = { level: RULES.keystoneLevel };
const HYBRID_KEY_LEVEL: Req = { level: RULES.hybridKeystoneLevel };

/* ---------- primary stats ---------- */

const PRIMARY_STATS: StatDef[] = [
  { id: 'railgun.armorPen', label: 'Armour ignored', unit: '%', min: 0, max: 100 },
  // The TOTAL number of enemies one slug hits (its target included). The lent railgun.passes counts EXTRA enemies.
  { id: 'railgun.pierce', label: 'Enemies hit per shot', integer: true, min: 1, conditional: true },
  { id: 'railgun.falloff', label: 'Damage lost per enemy', unit: '%', lowerIsBetter: true, min: 0, max: 100, conditional: true },
  { id: 'railgun.lines', label: 'Rails per shot', integer: true, min: 1, conditional: true },
  { id: 'railgun.sideDamage', label: 'Side rail damage (of the main rail)', unit: '%', base: 100, conditional: true },
  // Multi-Rail: what the target takes where every rail crosses it, in main-rail hits: 1 + the side rails' shares
  // (the keystone adds 3 for its 3 rails at 100%; Rail Sync's +15 points per side rail is +10% of that).
  // Direct DPS (damage x rate) is ONE rail: this row is the total across the rails.
  { id: 'railgun.volley', label: 'All rails on the target', unit: 'x', digits: 1, base: 0, min: 0, conditional: true },
  { id: 'railgun.sidePierce', label: 'Extra enemies per side rail', base: 0, integer: true, min: 0, conditional: true },
  { id: 'railgun.wakeSlow', label: 'Wake slow', unit: '%', base: 0, min: 0, max: 60, conditional: true },
  { id: 'railgun.wakeTime', label: 'Wake duration', unit: 's', digits: 1, base: 1, conditional: true },
  { id: 'railgun.knockback', label: 'Push-back', digits: 1, base: 0, min: 0, conditional: true },
  { id: 'railgun.shred', label: 'Armour stripped per hit', unit: '%', base: 0, min: 0, max: 100, conditional: true },
  { id: 'railgun.stagger', label: 'Stun on first hit', unit: 's', digits: 2, base: 0, conditional: true },
  { id: 'railgun.twinEvery', label: 'Shots per extra rail', base: 0, lowerIsBetter: true, integer: true, min: 0, conditional: true },
  { id: 'railgun.latticeBonus', label: 'Crossed-line bonus', unit: '%', base: 0, conditional: true },
  { id: 'railgun.momentum', label: 'Damage gained per enemy', unit: '%', base: 0, conditional: true },
  { id: 'railgun.shredTime', label: 'Shatter duration', unit: 's', digits: 1, base: 4, min: 0, conditional: true },
  { id: 'railgun.shredStacks', label: 'Shatter stacks', base: 3, integer: true, min: 0, conditional: true },
  { id: 'railgun.shatterAmp', label: 'Damage taken per Shatter stack', unit: '%', base: 0, min: 0, conditional: true },
  // Range units (4 to a tile): where the side rails start beside the main one (Twin Rail, Multi-Rail); they all cross at the target.
  { id: 'railgun.railGap', label: 'Gap between rails at the tower', digits: 1, base: 1.2, min: 0, conditional: true },
];

/* ---------- the primary tree p:railgun (61 points in all) ---------- */

// 7 points in the path + 5 for the keystone: a level 12 tower can own it (the data fix).
const KEYSTONE_REQ = (path: string): Req[] => [{ tree: P, path, points: 7 }, KEY_LEVEL];

const PRIMARY: NodeDef[] = [
  {
    id: ROOT, kind: 'mechanic', name: 'Rail Coil', glyph: 'railgun', col: 2.5, row: 0, cost: [1],
    ranks: [rk('Shots hit up to 3 enemies in a line, losing 20% damage per enemy, and ignore 30% of armour')],
    grants: ['railgun.pierce'],
  },

  // Velocity (columns 0-1): fire rate, range, a longer and smarter line. 15 points.
  {
    id: `${P}/coil-cycling`, kind: 'attribute', name: 'Coil Cycling', glyph: 'rate', path: 'velocity', col: 0, row: 1,
    cost: [1, 1, 1], requires: [{ node: ROOT }],
    ranks: steps(3, 12, (v) => `Fire rate +${v}%`, (v) => [pct('rate', v)]),
  },
  {
    id: `${P}/long-rails`, kind: 'attribute', name: 'Long Rails', glyph: 'range', path: 'velocity', col: 1, row: 2,
    cost: [1, 1, 1], requires: [{ node: `${P}/coil-cycling` }],
    ranks: steps(3, 8, (v) => `Range +${v}%`, (v) => [pct('range', v)]),
  },
  {
    id: `${P}/overpenetration`, kind: 'mechanic', name: 'Overpenetration', glyph: 'pierce', path: 'velocity', col: 0, row: 2,
    cost: [1, 1], requires: [{ node: `${P}/coil-cycling` }],
    ranks: [
      rk('Shots hit 1 more enemy in a line and lose 5% less damage per enemy', add('railgun.pierce', 1), add('railgun.falloff', -5)),
      rk('Shots hit 2 more enemies in a line and lose 10% less damage per enemy', add('railgun.pierce', 2), add('railgun.falloff', -10)),
    ],
  },
  {
    id: `${P}/lead-solution`, kind: 'mechanic', name: 'Lead Solution', glyph: 'target', path: 'velocity', col: 1, row: 3,
    cost: [2], requires: [{ node: `${P}/long-rails` }], grants: ['railgun.lineAim'],
    ranks: [rk('The tower aims each shot along the line through the most enemies, not at the first enemy')],
  },
  {
    id: `${P}/sonic-wake`, kind: 'mechanic', name: 'Sonic Wake', glyph: 'trail', path: 'velocity', col: 0, row: 4,
    cost: [1, 1], requires: [{ node: `${P}/overpenetration` }], grants: ['railgun.wake'],
    ranks: [
      rk('Enemies a shot pierces are slowed by 15% for 1 s', add('railgun.wakeSlow', 15)),
      rk('Enemies a shot pierces are slowed by 25% for 1 s', add('railgun.wakeSlow', 25)),
    ],
  },
  {
    id: `${P}/flash-capacitors`, kind: 'attribute', name: 'Flash Capacitors', glyph: 'charge', path: 'velocity', col: 0.5, row: 5,
    cost: [1, 1, 1], requires: [{ tree: P, path: 'velocity', points: 5 }],
    ranks: steps(3, 10, (v) => `Fire rate +${v}%`, (v) => [pct('rate', v)]),
  },
  {
    id: `${P}/hypervelocity`, kind: 'keystone', name: 'Hypervelocity', glyph: 'speed', path: 'velocity', col: 0.5, row: 6,
    cost: [5], requires: KEYSTONE_REQ('velocity'), exclusive: `${P}/spec`, grants: ['railgun.hypervelocity'],
    ranks: [rk(
      'Shots arrive instantly, hit 10 more enemies on their line and lose no damage per enemy. Fire rate +250%, range +25%. Damage per shot -50%',
      add('railgun.pierce', 10), mul('railgun.falloff', 0), pct('rate', 250), pct('range', 25), pct('damage', -50),
    )],
    tradeoff: 'Damage per shot -50%: armour takes twice the share of each light shot, and against one boss it is the weakest of the three.',
  },

  // Mass (columns 2-3): damage, armour, control of what the slug hits. 15 points.
  {
    id: `${P}/dense-slugs`, kind: 'attribute', name: 'Dense Slugs', glyph: 'damage', path: 'mass', col: 2, row: 1,
    cost: [1, 1, 1], requires: [{ node: ROOT }],
    ranks: steps(3, 12, (v) => `Damage +${v}%`, (v) => [pct('damage', v)]),
  },
  {
    id: `${P}/tungsten-core`, kind: 'attribute', name: 'Tungsten Core', glyph: 'armor', path: 'mass', col: 3, row: 2,
    cost: [1, 1, 1], requires: [{ node: `${P}/dense-slugs` }],
    // Second effect for the Mass Driver, which ignores all armour already (ruling 3): its slug gains more per enemy.
    ranks: steps(3, 15, (v) => `Armour ignored +${v}%; a Mass Driver slug gains ${v / 3}% more damage per enemy it passes`,
      (v) => [add('railgun.armorPen', v), add('railgun.momentum', v / 3)]),
  },
  {
    id: `${P}/momentum-transfer`, kind: 'mechanic', name: 'Momentum Transfer', glyph: 'pull', path: 'mass', col: 2, row: 2,
    cost: [1, 1], requires: [{ node: `${P}/dense-slugs` }], grants: ['railgun.knockback'],
    ranks: [
      rk('Enemies a shot pierces are pushed back 1', add('railgun.knockback', 1)),
      rk('Enemies a shot pierces are pushed back 2', add('railgun.knockback', 2)),
    ],
  },
  {
    id: `${P}/shatter`, kind: 'mechanic', name: 'Shatter', glyph: 'armor', path: 'mass', col: 3, row: 3,
    cost: [2], requires: [{ node: `${P}/tungsten-core` }], grants: ['railgun.shred'],
    // Second effect, which also works where armour is already ignored (Mass Driver, ruling 3): each stack is a mark.
    ranks: [rk('Each hit strips 10% of the enemy\'s armour (for every tower) and makes it take 5% more damage from this tower, for 4 s, up to 3 stacks',
      add('railgun.shred', 10), add('railgun.shatterAmp', 5))],
  },
  {
    id: `${P}/shock-stop`, kind: 'mechanic', name: 'Impact Stun', glyph: 'stagger', path: 'mass', col: 2, row: 4,
    cost: [2], requires: [{ node: `${P}/momentum-transfer` }], grants: ['railgun.stagger'],
    ranks: [rk('The first enemy each shot hits is stunned for 0.3 s', add('railgun.stagger', 0.3))],
  },
  {
    id: `${P}/heavy-capacitors`, kind: 'attribute', name: 'Heavy Capacitors', glyph: 'damage', path: 'mass', col: 2.5, row: 5,
    cost: [1, 1, 1], requires: [{ tree: P, path: 'mass', points: 5 }],
    ranks: steps(3, 10, (v) => `Damage +${v}%`, (v) => [pct('damage', v)]),
  },
  {
    id: `${P}/mass-driver`, kind: 'keystone', name: 'Mass Driver', glyph: 'ammo', path: 'mass', col: 2.5, row: 6,
    cost: [5], requires: KEYSTONE_REQ('mass'), exclusive: `${P}/spec`, grants: ['railgun.massDriver'],
    ranks: [rk(
      'Fires one enormous slug: damage x7, ignores all armour, and it gains 15% damage for each enemy it passes instead of losing any. Fire rate x0.45',
      mul('damage', 7), add('railgun.armorPen', 100), mul('railgun.falloff', 0), add('railgun.momentum', 15), mul('rate', 0.45),
    )],
    tradeoff: 'Fire rate x0.45: less than half the shots, so a crowd walks on between them, and a shot that finds a lone small enemy wastes most of its power.',
  },

  // Rails (columns 4-5): more lines per shot, a band instead of a line. 15 points.
  {
    id: `${P}/split-capacitors`, kind: 'attribute', name: 'Split Capacitors', glyph: 'rate', path: 'multi', col: 4, row: 1,
    cost: [1, 1, 1], requires: [{ node: ROOT }],
    ranks: steps(3, 10, (v) => `Fire rate +${v}%`, (v) => [pct('rate', v)]),
  },
  {
    id: `${P}/charged-rails`, kind: 'attribute', name: 'Charged Rails', glyph: 'damage', path: 'multi', col: 5, row: 2,
    cost: [1, 1, 1], requires: [{ node: `${P}/split-capacitors` }],
    ranks: steps(3, 25, (v) => `Damage +${v}%`, (v) => [pct('damage', v)]),
  },
  {
    id: `${P}/twin-rail`, kind: 'mechanic', name: 'Twin Rail', glyph: 'multi', path: 'multi', col: 4, row: 2,
    cost: [1, 1], requires: [{ node: `${P}/split-capacitors` }], grants: ['railgun.twin'],
    ranks: [
      rk('Every 4th shot fires one more rail from beside the tower that crosses the main rail at the target', add('railgun.twinEvery', 4)),
      rk('Every 3rd shot fires one more rail from beside the tower that crosses the main rail at the target', add('railgun.twinEvery', 3)),
    ],
  },
  {
    id: `${P}/rail-sync`, kind: 'attribute', name: 'Rail Sync', glyph: 'multi', path: 'multi', col: 5, row: 3,
    cost: [1, 1, 1], requires: [{ node: `${P}/twin-rail` }],
    // +15 points per side rail = +10% of Multi-Rail's 3 rails on the target (railgun.volley: 3.0 -> 3.3 -> 3.6 -> 3.9).
    ranks: steps(3, 15, (v) => `Side rails deal +${v}% damage (of the main rail); with Multi-Rail, all rails on the target +${(v * 2) / 3}%`,
      (v) => [add('railgun.sideDamage', v), pct('railgun.volley', (v * 2) / 3)]),
  },
  {
    id: `${P}/wide-gauge`, kind: 'mechanic', name: 'Wide Gauge', glyph: 'split', path: 'multi', col: 4, row: 4,
    cost: [1, 1], requires: [{ node: `${P}/twin-rail` }], grants: ['railgun.splay'],
    ranks: [
      rk('Side rails are heavier: each hits 1 more enemy than the main rail', add('railgun.sidePierce', 1)),
      rk('Side rails are heavier: each hits 2 more enemies than the main rail', add('railgun.sidePierce', 2)),
    ],
  },
  {
    id: `${P}/lattice-lines`, kind: 'mechanic', name: 'Lattice Lines', glyph: 'lock', path: 'multi', col: 4.5, row: 5,
    cost: [2], requires: [{ tree: P, path: 'multi', points: 5 }], grants: ['railgun.lattice'],
    ranks: [rk('An enemy hit by two or more rails of the same shot (the target, where they cross) takes 100% more damage from each', add('railgun.latticeBonus', 100))],
  },
  {
    id: `${P}/multi-rail`, kind: 'keystone', name: 'Multi-Rail', glyph: 'multi', path: 'multi', col: 4.5, row: 6,
    cost: [5], requires: KEYSTONE_REQ('multi'), exclusive: `${P}/spec`, grants: ['railgun.multiRail'],
    ranks: [rk(
      'Every shot fires 3 rails at full damage from beside the tower; they all cross at the target, so it is hit 3 times, and the enemies before and behind it once each. Each rail hits 1 enemy fewer',
      add('railgun.lines', 2), add('railgun.volley', 3), add('railgun.pierce', -1),
    )],
    tradeoff: 'Each rail hits 1 enemy fewer: a long column is cut shorter. Three lighter rails, so armour takes its share from every one of them.',
  },
];

/* ---------- the secondary tree s:railgun (gateway 2 + 12 ordinary + one 4-point keystone) ---------- */

const SECONDARY_STATS: StatDef[] = [
  { id: 'railgun.armorIgnore', label: 'Breach: armour ignored', unit: '%', base: 20, min: 0, max: 100 },
  { id: 'railgun.passes', label: 'Extra enemies pierced', base: 1, integer: true, min: 0, conditional: true },
  { id: 'railgun.passLoss', label: 'Damage lost per enemy', unit: '%', base: 30, lowerIsBetter: true, min: 0, max: 100, conditional: true },
  { id: 'railgun.exposed', label: 'Exit wound', unit: '%', base: 0, conditional: true },
  { id: 'railgun.spall', label: 'Spall damage', unit: '%', base: 0, conditional: true },
  { id: 'railgun.sunder', label: 'Armour sundered', unit: '%', base: 0, min: 0, max: 100, conditional: true },
  { id: 'railgun.exposedTime', label: 'Exit wound duration', unit: 's', digits: 1, base: 2, min: 0, conditional: true },
  { id: 'railgun.sunderTime', label: 'Armour sundered duration', unit: 's', digits: 1, base: 4, min: 0, conditional: true },
  { id: 'railgun.spallReach', label: 'Spall reach', digits: 1, base: 4, min: 0, conditional: true },
  // Hardened Tips and Deep Penetration on an attack whose piercing loses nothing (a keystone set the loss to 0) or
  // that cannot pierce (a keystone took the piercing away): their worth goes into the attack's damage instead.
  { id: 'railgun.tipBonus', label: 'Damage when piercing costs nothing', unit: '%', base: 0, min: 0, conditional: true },
];

const SECONDARY: NodeDef[] = [
  {
    id: `${S}/gateway`, kind: 'gateway', name: 'Railgun Mastery', glyph: 'gateway', col: 2.5, row: 0, cost: [2],
    requires: [{ level: RULES.gateway.level }], grants: ['railgun.passThrough', 'railgun.breach'],
    ranks: [rk('Attacks pierce their target and hit 1 more enemy behind it (losing 30% damage) and ignore 20% of armour')],
  },
  // Penetration: more enemies passed, less lost on the way.
  {
    id: `${S}/hardened-tips`, kind: 'attribute', name: 'Hardened Tips', glyph: 'pierce', path: 'through', col: 1, row: 1,
    cost: [1, 1, 1], requires: [{ node: `${S}/gateway` }], grants: ['railgun.hardTips'],
    ranks: steps(3, 5, (v) => `Attacks lose ${v}% less damage per enemy pierced; where piercing already costs nothing (or is gone), +${v}% damage instead`,
      (v) => [add('railgun.passLoss', -v), add('railgun.tipBonus', v)]),
  },
  {
    id: `${S}/deep-penetration`, kind: 'mechanic', name: 'Deep Penetration', glyph: 'pierce', path: 'through', col: 0.5, row: 2,
    cost: [1, 1], requires: [{ node: `${S}/hardened-tips` }],
    ranks: [
      rk('Attacks pierce 1 more enemy; where piercing costs nothing (or is gone), +5% damage', add('railgun.passes', 1), add('railgun.tipBonus', 5)),
      rk('Attacks pierce 2 more enemies; where piercing costs nothing (or is gone), +10% damage', add('railgun.passes', 2), add('railgun.tipBonus', 10)),
    ],
  },
  {
    id: `${S}/line-up`, kind: 'mechanic', name: 'Line Up', glyph: 'target', path: 'through', col: 1.5, row: 2,
    cost: [1], requires: [{ node: `${S}/hardened-tips` }], grants: ['railgun.alignShots'],
    ranks: [rk('The tower picks the target with the most enemies lined up behind it')],
  },
  // Breach: armour and what happens to an enemy that was pierced.
  {
    id: `${S}/penetrator-core`, kind: 'attribute', name: 'Penetrator Core', glyph: 'armor', path: 'breach', col: 4, row: 1,
    cost: [1, 1, 1], requires: [{ node: `${S}/gateway` }],
    ranks: steps(3, 10, (v) => `Armour ignored +${v}%`, (v) => [add('railgun.armorIgnore', v)]),
  },
  {
    id: `${S}/exit-wound`, kind: 'mechanic', name: 'Exit Wound', glyph: 'mark', path: 'breach', col: 3.5, row: 2,
    cost: [1, 1], requires: [{ node: `${S}/penetrator-core` }], grants: ['railgun.exitWound'],
    ranks: [
      rk('Enemies an attack pierces take 8% more damage from this tower for 2 s', add('railgun.exposed', 8)),
      rk('Enemies an attack pierces take 15% more damage from this tower for 2 s', add('railgun.exposed', 15)),
    ],
  },
  {
    id: `${S}/spall`, kind: 'mechanic', name: 'Spall', glyph: 'split', path: 'breach', col: 4.5, row: 2,
    cost: [1], requires: [{ node: `${S}/penetrator-core` }], grants: ['railgun.spall'],
    ranks: [rk('An attack that pierces an enemy throws fragments at the nearest enemy within 4 of it for 30% damage', add('railgun.spall', 30))],
  },
  // Keystones: specialise the lent mechanic. One of the two.
  {
    id: `${S}/lancing-line`, kind: 'keystone', name: 'Lancing Line', glyph: 'pierce', path: 'through', col: 1, row: 3,
    cost: [4], requires: [{ tree: S, path: 'through', points: 4 }, KEY_LEVEL], exclusive: `${S}/spec`, grants: ['railgun.lancing'],
    ranks: [rk('Attacks pierce 8 more enemies and lose no damage on the way. Damage -15%',
      add('railgun.passes', 8), mul('railgun.passLoss', 0), pct('damage', -15))],
    tradeoff: 'Damage -15% on every attack, also against a lone target.',
  },
  {
    id: `${S}/armour-breaker`, kind: 'keystone', name: 'Armour Breaker', glyph: 'shield', path: 'breach', col: 4, row: 3,
    cost: [4], requires: [{ tree: S, path: 'breach', points: 4 }, KEY_LEVEL], exclusive: `${S}/spec`, grants: ['railgun.sunder'],
    ranks: [rk('Attacks ignore all armour, and enemies they pierce lose 20% of their armour for 4 s (for every tower). Fire rate -10%',
      add('railgun.armorIgnore', 100), add('railgun.sunder', 20), pct('rate', -10))],
    tradeoff: 'Fire rate -10%.',
  },
];

/* ---------- the weapon ---------- */

export const WEAPON: WeaponDef = {
  id: 'railgun',
  name: 'Railgun',
  noun: 'Slugs',
  line: 'Slugs that pierce a line of enemies. They hit hard and ignore part of every enemy\'s armour.',
  delivery: 'pierce',
  directDps: { formula: 'shots', times: ['railgun.volley'], note: 'Damage x fire rate on the target. With Multi-Rail all rails cross there, so it counts every rail ("All rails on the target"). Pierced enemies, Twin Rail and the pairings are shown apart.' },
  // 160 x 2.5/s = 400 direct DPS on one target: below the Gunner's 480, paid back by every enemy behind it.
  base: { damage: 160, rate: 2.5, range: 16, crit: 5, critMult: 2, 'railgun.armorPen': 30, 'railgun.pierce': 3, 'railgun.falloff': 20, 'railgun.lines': 1 },
  stats: PRIMARY_STATS,
  mechanics: [
    { id: 'railgun.pierce', name: 'Piercing Slug', text: 'Shots hit up to {railgun.pierce} enemies in a line, losing {railgun.falloff}% damage per enemy pierced, and ignore {railgun.armorPen}% of armour.', stats: ['railgun.pierce', 'railgun.falloff', 'railgun.armorPen'] },
    { id: 'railgun.lineAim', name: 'Lead Solution', text: 'Each shot is aimed along the line that crosses the most enemies in range.', stats: [] },
    { id: 'railgun.wake', name: 'Sonic Wake', text: 'Enemies a shot pierces are slowed by {railgun.wakeSlow}% for {railgun.wakeTime} s.', stats: ['railgun.wakeSlow', 'railgun.wakeTime'] },
    { id: 'railgun.knockback', name: 'Momentum Transfer', text: 'Enemies a shot pierces are pushed back {railgun.knockback}.', stats: ['railgun.knockback'] },
    { id: 'railgun.shred', name: 'Shatter', text: 'Each hit strips {railgun.shred}% of the enemy\'s armour (for every tower) and makes it take {railgun.shatterAmp}% more damage from this tower, for {railgun.shredTime}, up to {railgun.shredStacks} stacks.', stats: ['railgun.shred', 'railgun.shatterAmp', 'railgun.shredTime', 'railgun.shredStacks'] },
    { id: 'railgun.stagger', name: 'Impact Stun', text: 'The first enemy each shot hits is stunned for {railgun.stagger} s.', stats: ['railgun.stagger'] },
    { id: 'railgun.twin', name: 'Twin Rail', text: 'Every {railgun.twinEvery}th shot, one more rail fires from {railgun.railGap} beside the tower and crosses the main rail at the target, dealing {railgun.sideDamage}% damage.', stats: ['railgun.twinEvery', 'railgun.sideDamage', 'railgun.railGap'] },
    { id: 'railgun.splay', name: 'Wide Gauge', text: 'Side rails are heavier: each hits {railgun.sidePierce} more enemies than the main rail.', stats: ['railgun.sidePierce'] },
    { id: 'railgun.lattice', name: 'Lattice Lines', text: 'An enemy hit by two or more rails of the same shot (the target, where the rails cross) takes {railgun.latticeBonus}% more damage from each.', stats: ['railgun.latticeBonus'] },
    { id: 'railgun.hypervelocity', name: 'Hypervelocity', text: 'Shots arrive instantly and lose no damage along the line: up to {railgun.pierce} enemies take the full hit.', stats: ['railgun.pierce'] },
    { id: 'railgun.massDriver', name: 'Mass Driver', text: 'One enormous slug that ignores all armour and gains {railgun.momentum}% damage for each enemy it passes.', stats: ['railgun.momentum', 'railgun.pierce'] },
    { id: 'railgun.multiRail', name: 'Multi-Rail', text: 'Every shot fires {railgun.lines} rails, starting {railgun.railGap} apart beside the tower and all crossing at the target: the target takes {railgun.volley} one rail\'s damage (side rails deal {railgun.sideDamage}% each), the enemies before and behind it one rail each.', stats: ['railgun.lines', 'railgun.volley', 'railgun.sideDamage', 'railgun.railGap'] },
  ],
  primary: PRIMARY,
  secondary: {
    adds: 'Piercing',
    signature: 'Piercing: attacks pierce enemies and ignore armour',
    paths: [{ id: 'through', name: 'Penetration' }, { id: 'breach', name: 'Breach' }],
    stats: SECONDARY_STATS,
    mechanics: [
      { id: 'railgun.passThrough', name: 'Piercing', text: 'Attacks pierce up to {railgun.passes} more enemies, losing {railgun.passLoss}% damage per enemy pierced.', stats: ['railgun.passes', 'railgun.passLoss'] },
      { id: 'railgun.breach', name: 'Breach', text: 'Attacks ignore {railgun.armorIgnore}% of armour.', stats: ['railgun.armorIgnore'] },
      { id: 'railgun.hardTips', name: 'Hardened Tips', text: 'Where an attack\'s piercing costs it nothing (no damage lost per enemy) or it cannot pierce at all, it deals {railgun.tipBonus}% more damage instead.', stats: ['railgun.tipBonus'] },
      { id: 'railgun.alignShots', name: 'Line Up', text: 'The tower picks the target with the most enemies lined up behind it.', stats: [] },
      { id: 'railgun.exitWound', name: 'Exit Wound', text: 'Enemies an attack pierces take {railgun.exposed}% more damage from this tower for {railgun.exposedTime}.', stats: ['railgun.exposed', 'railgun.exposedTime'] },
      { id: 'railgun.spall', name: 'Spall', text: 'An attack that pierces an enemy throws fragments at the nearest enemy within {railgun.spallReach} of it for {railgun.spall}% damage.', stats: ['railgun.spall', 'railgun.spallReach'] },
      { id: 'railgun.lancing', name: 'Lancing Line', text: 'Attacks pierce up to {railgun.passes} more enemies with no loss of damage.', stats: ['railgun.passes'] },
      { id: 'railgun.sunder', name: 'Armour Breaker', text: 'Attacks ignore all armour; enemies they pierce lose {railgun.sunder}% armour for {railgun.sunderTime}, against every tower.', stats: ['railgun.sunder', 'railgun.sunderTime'] },
    ],
    nodes: SECONDARY,
  },
};

/* ---------- pairings: the Railgun as PRIMARY ---------- */

// Every pairing tree has the game's shape: three hybrid nodes in row 0 (13 points), one per Railgun path, each
// needing 4 points in that path and 3 in the secondary tree; three exclusive keystones side by side in row 2, each
// needing level 20, 8 points in p:railgun, 4 in the secondary tree and 3 in the pairing tree. The data fix: a level
// 20 tower that took the gateway at level 8 owns a keystone at once, which needs one hybrid node whose first rank
// costs 3 (8 + 4 + 3 + 5 = 20): the single-rank node of each pairing costs 3 (it cost 2).
// Every pairing builds on its secondary tree's shared numbers (arc.jumps, missile.redirects, gunner.windUp,
// cannon.payload, beam.lockTime ...): points spent in s:<other> always make the pairing stronger.
type Other = Exclude<WeaponId, 'railgun'>;
const pairReqs = (other: Other, path: string): Req[] => [{ tree: P, path, points: 4 }, { tree: `s:${other}`, points: 3 }];
const hkReqs = (other: Other): Req[] =>
  [HYBRID_KEY_LEVEL, { tree: P, points: 8 }, { tree: `s:${other}`, points: 4 }, { tree: `x:railgun+${other}`, points: 3 }];

/* railgun+arc: Conductive Spine (the owner's name and effect).
 * The spine is Arc lightning: its share is the Arc mastery's jump damage (arc.jumpShare, set to 25% by the gateway
 * because every pierced enemy takes it), and from the last enemy it jumps on with arc.jumps and arc.jumpRange.
 * Every enemy pierced also gains Arc charge (arc.chargePerHit x3: a slow rail hits few times a second).
 * Hypervelocity: lines of ten and more enemies, all at full damage; the spine is long and Closed Circuit pays most.
 * Mass Driver: few shots, but each enormous and growing along the line; Live Wire makes each link carry more.
 * Multi-Rail: each line forms its own spine; Branching Spine sends more jumps off every line. */
const ARC: PairDef = {
  id: 'railgun+arc', primary: 'railgun', secondary: 'arc',
  name: 'Conductive Spine',
  text: 'Lightning travels between the enemies pierced by the same shot: every slug leaves a live spine along its line.',
  role: 'Lane killer: the more enemies one shot pierces, the harder the lightning hits all of them.',
  bullets: ['Pierced enemies are linked by lightning', 'Each link deals part of the shot again', 'Best on long, crowded lines'],
  gateway: {
    text: 'When a shot pierces two or more enemies, lightning runs between them: each takes 25% of the shot\'s damage again, and from the last one it jumps on 2 times within 8. Every enemy pierced gains 20 charge',
    mods: [add('arc.jumpShare', -25), mul('arc.chargePerHit', 2)],
    grants: ['railgun+arc.spine', 'arc.charge'],
  },
  stats: [
    { id: 'railgun+arc.linkBonus', label: 'Spine bonus per link', unit: '%', base: 0, min: 0, conditional: true },
    { id: 'railgun+arc.liveTime', label: 'Live line', unit: 's', digits: 1, base: 0, min: 0, conditional: true },
    { id: 'railgun+arc.strokes', label: 'Strokes', base: 1, integer: true, min: 1, conditional: true },
    { id: 'railgun+arc.groundBurst', label: 'Ground discharge per link', unit: '%', base: 0, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'railgun+arc.spine', name: 'Conductive Spine', text: 'When a shot has pierced two or more enemies, lightning runs between them: each takes {arc.jumpShare} of the shot\'s damage again, {railgun+arc.strokes} time(s). From the last enemy it jumps on {arc.jumps} times to enemies within {arc.jumpRange}.', stats: ['arc.jumpShare', 'arc.jumps', 'arc.jumpRange', 'railgun+arc.strokes'] },
    { id: 'railgun+arc.circuit', name: 'Closed Circuit', text: 'The spine deals {railgun+arc.linkBonus} more for each enemy in it.', stats: ['railgun+arc.linkBonus'] },
    { id: 'railgun+arc.liveLine', name: 'Live Line', text: 'The line stays electrified for {railgun+arc.liveTime}: an enemy that crosses it takes {arc.jumpShare} of the shot\'s damage once.', stats: ['railgun+arc.liveTime', 'arc.jumpShare'] },
    { id: 'railgun+arc.returnStroke', name: 'Return Stroke', text: 'The lightning runs the spine out and back: each enemy in it takes the spine damage {railgun+arc.strokes} times.', stats: ['railgun+arc.strokes'] },
    { id: 'railgun+arc.groundFault', name: 'Ground Fault', text: 'The spine discharges into the ground at the last enemy pierced: {railgun+arc.groundBurst} of the shot\'s damage per linked enemy, to every enemy within {arc.jumpRange}.', stats: ['railgun+arc.groundBurst', 'arc.jumpRange'] },
  ],
  nodes: [
    {
      id: 'x:railgun+arc/closed-circuit', kind: 'hybrid', name: 'Closed Circuit', glyph: 'charge', col: 0.5, row: 0,
      cost: [3], requires: pairReqs('arc', 'velocity'), grants: ['railgun+arc.circuit'],
      ranks: [rk('The spine deals 8% more for each enemy in it', add('railgun+arc.linkBonus', 8))],
    },
    {
      id: 'x:railgun+arc/live-wire', kind: 'hybrid', name: 'Live Wire', glyph: 'shock', col: 2.5, row: 0,
      cost: [2, 2, 2], requires: pairReqs('arc', 'mass'),
      ranks: steps(3, 10, (v) => `Jump damage (the spine's share) +${v} points`, (v) => [add('arc.jumpShare', v)]),
    },
    {
      id: 'x:railgun+arc/branching-spine', kind: 'hybrid', name: 'Branching Spine', glyph: 'chain', col: 4.5, row: 0,
      cost: [2, 2], requires: pairReqs('arc', 'multi'),
      ranks: [
        rk('The spine jumps on 1 more time from the last enemy', add('arc.jumps', 1)),
        rk('The spine jumps on 2 more times from the last enemy', add('arc.jumps', 2)),
      ],
    },
    {
      id: 'x:railgun+arc/live-line', kind: 'hybridKeystone', name: 'Live Line', glyph: 'trail', col: 0.5, row: 2,
      cost: [5], requires: hkReqs('arc'), exclusive: 'x:railgun+arc/keystone', grants: ['railgun+arc.liveLine'],
      ranks: [rk('Each line stays electrified for 2 s: an enemy that crosses it takes the spine damage once. Fire rate -20%',
        add('railgun+arc.liveTime', 2), pct('rate', -20))],
      tradeoff: 'Fire rate -20%.',
    },
    {
      id: 'x:railgun+arc/return-stroke', kind: 'hybridKeystone', name: 'Return Stroke', glyph: 'overload', col: 2.5, row: 2,
      cost: [5], requires: hkReqs('arc'), exclusive: 'x:railgun+arc/keystone', grants: ['railgun+arc.returnStroke'],
      ranks: [rk('The lightning runs the spine out and back: each linked enemy takes the spine damage twice. Shots hit 1 enemy fewer',
        add('railgun+arc.strokes', 1), add('railgun.pierce', -1))],
      tradeoff: 'Each shot hits 1 enemy fewer.',
    },
    {
      id: 'x:railgun+arc/ground-fault', kind: 'hybridKeystone', name: 'Ground Fault', glyph: 'blast', col: 4.5, row: 2,
      cost: [5], requires: hkReqs('arc'), exclusive: 'x:railgun+arc/keystone', grants: ['railgun+arc.groundFault'],
      ranks: [rk('The spine discharges into the ground at the last enemy pierced: 10% of the shot\'s damage per linked enemy, to every enemy within the jump range. Jump damage -50%',
        add('railgun+arc.groundBurst', 10), pct('arc.jumpShare', -50))],
      tradeoff: 'The spine along the line deals half as much.',
    },
  ],
};

/* railgun+missile: Seeking Slug (catalogue: "piercing projectiles redirect toward their next target").
 * The turns are the Missile mastery's re-targeting: how many (missile.redirects), how far (missile.seekReach) and
 * the damage after a turn (missile.redirectBonus, Second Wind), so the whole Pursuit path works on the slug.
 * Hypervelocity: many pierces, so many turns: Sharp Turns zigzags the slug through a whole crowd at full damage.
 * Mass Driver: the growing slug hunts down the next enemy and arrives stronger; Target Picking sends it to the toughest.
 * Multi-Rail: every line seeks on its own; Wide Seeker spreads the shot over a crowd instead of a band. */
const MISSILE: PairDef = {
  id: 'railgun+missile', primary: 'railgun', secondary: 'missile',
  name: 'Seeking Slug',
  text: 'After piercing an enemy, the slug bends toward the next enemy instead of flying on straight: a line that finds its targets.',
  role: 'A line that does not need a line: pierces scattered enemies, not only enemies queued in a row.',
  bullets: ['Slugs turn toward the next enemy after each pierce', 'Piercing works on scattered groups', 'Never hits the same enemy twice'],
  gateway: {
    text: 'After piercing an enemy, the slug turns once toward the nearest enemy it has not hit, within 8',
    grants: ['railgun+missile.seek'],
  },
  stats: [
    { id: 'railgun+missile.killPierce', label: 'Enemies added by a kill', base: 0, integer: true, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'railgun+missile.seek', name: 'Seeking Slug', text: 'After piercing an enemy, the slug turns toward the nearest enemy it has not hit within {missile.seekReach}, up to {missile.redirects} times.', stats: ['missile.redirects', 'missile.seekReach'] },
    { id: 'railgun+missile.picking', name: 'Target Picking', text: 'Turns go to the enemy with the most health in reach, and the slug deals +{missile.redirectBonus} damage after it has turned.', stats: ['missile.redirectBonus'] },
    // Hunting Slug adds no rule of its own: it is Seeking Slug with five more enemies and ten more turns (its mods), said plainly.
    { id: 'railgun+missile.hunt', name: 'Hunting Slug', text: 'The slug hits up to {railgun.pierce} enemies and turns toward the next one after each, up to {missile.redirects} times in all.', stats: ['railgun.pierce', 'missile.redirects'] },
    { id: 'railgun+missile.killChain', name: 'Kill Chain', text: 'When the slug kills, it hits {railgun+missile.killPierce} more enemies and gets back the damage it lost on the way.', stats: ['railgun+missile.killPierce'] },
    { id: 'railgun+missile.returnRun', name: 'Return Run', text: 'At the end of its flight the slug turns around once and flies its whole path back, hitting everything on it again.', stats: [] },
  ],
  nodes: [
    {
      id: 'x:railgun+missile/sharp-turns', kind: 'hybrid', name: 'Sharp Turns', glyph: 'homing', col: 0.5, row: 0,
      cost: [2, 2], requires: pairReqs('missile', 'velocity'),
      ranks: [
        rk('The slug can turn 1 more time', add('missile.redirects', 1)),
        rk('The slug can turn 2 more times', add('missile.redirects', 2)),
      ],
    },
    {
      id: 'x:railgun+missile/target-picking', kind: 'hybrid', name: 'Target Picking', glyph: 'target', col: 2.5, row: 0,
      cost: [3], requires: pairReqs('missile', 'mass'), grants: ['railgun+missile.picking', 'missile.secondWind'],
      ranks: [rk('Turns go to the enemy with the most health in reach; the slug deals +15% damage after it has turned', add('missile.redirectBonus', 15))],
    },
    {
      id: 'x:railgun+missile/wide-seeker', kind: 'hybrid', name: 'Wide Seeker', glyph: 'homing', col: 4.5, row: 0,
      cost: [2, 2, 2], requires: pairReqs('missile', 'multi'),
      ranks: steps(3, 2, (v) => `Re-target reach +${v}`, (v) => [add('missile.seekReach', v)]),
    },
    {
      id: 'x:railgun+missile/hunting-slug', kind: 'hybridKeystone', name: 'Hunting Slug', glyph: 'homing', col: 0.5, row: 2,
      cost: [5], requires: hkReqs('missile'), exclusive: 'x:railgun+missile/keystone', grants: ['railgun+missile.hunt'],
      ranks: [rk('The slug hits 5 more enemies and can turn after every enemy it pierces (re-targets +10), hunting through a scattered crowd. Damage -15%',
        add('railgun.pierce', 5), add('missile.redirects', 10), pct('damage', -15))],
      tradeoff: 'Damage -15%, also on the first enemy.',
    },
    {
      id: 'x:railgun+missile/kill-chain', kind: 'hybridKeystone', name: 'Kill Chain', glyph: 'chain', col: 2.5, row: 2,
      cost: [5], requires: hkReqs('missile'), exclusive: 'x:railgun+missile/keystone', grants: ['railgun+missile.killChain'],
      ranks: [rk('When the slug kills, it hits 3 more enemies and gets back the damage it lost on the way. Fire rate -15%',
        add('railgun+missile.killPierce', 3), pct('rate', -15))],
      tradeoff: 'Fire rate -15%: against tough enemies it does not kill, the chain never starts.',
    },
    {
      id: 'x:railgun+missile/return-run', kind: 'hybridKeystone', name: 'Return Run', glyph: 'reload', col: 4.5, row: 2,
      cost: [5], requires: hkReqs('missile'), exclusive: 'x:railgun+missile/keystone', grants: ['railgun+missile.returnRun'],
      ranks: [rk('At the end of its flight the slug turns around once and flies its whole path back, hitting everything on it again. Fire rate -30%',
        pct('rate', -30))],
      tradeoff: 'Fire rate -30%.',
    },
  ],
};

/* railgun+gunner: Rail Burst (designed: repetition and attack frequency on a piercing line).
 * The burst feeds the Gunner mastery: every slug counts for the hit counter (gunner.nth), Tracer Slug and Drumfire
 * count with it, and Quick Coils and Rail Gatling use the mastery's wind-up (gunner.windUp, gunner.windTime).
 * Hypervelocity: fast bursts that pierce the whole line; Quick Coils winds the rails up further.
 * Mass Driver: the enormous slug becomes a burst of heavy slugs; Same Track rewards slugs that follow one another
 *   through a tank.
 * Multi-Rail: each line fires its own burst: the most slugs in the game, each light, so Tracer Slug suits it. */
const GUNNER: PairDef = {
  id: 'railgun+gunner', primary: 'railgun', secondary: 'gunner',
  name: 'Rail Burst',
  text: 'The rails cycle like a rapid-fire gun: every shot becomes a burst of lighter slugs down the same line.',
  role: 'Steady line pressure: many light piercing hits instead of one heavy one.',
  bullets: ['Each shot is a burst of 3 slugs', 'Every slug counts for the hit counter', 'Lighter slugs: armour matters more'],
  gateway: {
    text: 'Each shot becomes a burst of 3 slugs down one line: fire rate x3, damage per slug x0.35 (direct DPS +5%). Every slug counts as a hit',
    mods: [mul('rate', 3), mul('damage', 0.35)],
    grants: ['railgun+gunner.burst'],
  },
  stats: [
    { id: 'railgun+gunner.burst', label: 'Slugs per burst', base: 3, integer: true, min: 1 },
    { id: 'railgun+gunner.trackBonus', label: 'Same-track bonus', unit: '%', base: 0, min: 0, conditional: true },
    { id: 'railgun+gunner.stitchBand', label: 'Stitch band width', digits: 1, base: 2.4, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'railgun+gunner.burst', name: 'Rail Burst', text: 'Each shot is a burst of {railgun+gunner.burst} lighter slugs down the same line; every slug counts as a hit for the Gunner mastery (every {gunner.nth} hits).', stats: ['railgun+gunner.burst', 'gunner.nth'] },
    { id: 'railgun+gunner.sameTrack', name: 'Same Track', text: 'Each slug of a burst that follows another through the same enemy deals {railgun+gunner.trackBonus} more than the one before.', stats: ['railgun+gunner.trackBonus'] },
    { id: 'railgun+gunner.tracer', name: 'Tracer Slug', text: 'Every {gunner.nth}th slug (its own count, at the hit counter\'s number) pierces every enemy on its line and loses no damage.', stats: ['gunner.nth'] },
    { id: 'railgun+gunner.stitch', name: 'Stitch Line', text: 'The slugs of a burst step sideways, so one burst covers a band {railgun+gunner.stitchBand} wide, and each slug hits up to {railgun.pierce} enemies.', stats: ['railgun+gunner.stitchBand', 'railgun.pierce'] },
    { id: 'railgun+gunner.drumfire', name: 'Drumfire', text: 'Every {gunner.nth} slugs (its own count, at the hit counter\'s number), the next burst fires as one slug with the whole burst\'s damage, hitting twice as many enemies with no damage loss.', stats: ['gunner.nth'] },
  ],
  nodes: [
    {
      id: 'x:railgun+gunner/quick-coils', kind: 'hybrid', name: 'Quick Coils', glyph: 'rate', col: 0.5, row: 0,
      cost: [2, 2], requires: pairReqs('gunner', 'velocity'), grants: ['gunner.windUp'],
      ranks: [
        rk('The rails wind up: while firing without a pause, fire rate climbs over 4 s to +35%', add('gunner.windUp', 10)),
        rk('The rails wind up: while firing without a pause, fire rate climbs over 4 s to +45%', add('gunner.windUp', 20)),
      ],
    },
    {
      id: 'x:railgun+gunner/same-track', kind: 'hybrid', name: 'Same Track', glyph: 'ammo', col: 2.5, row: 0,
      cost: [2, 2], requires: pairReqs('gunner', 'mass'), grants: ['railgun+gunner.sameTrack'],
      ranks: [
        rk('Each slug that follows another through the same enemy deals 10% more than the one before', add('railgun+gunner.trackBonus', 10)),
        rk('Each slug that follows another through the same enemy deals 20% more than the one before', add('railgun+gunner.trackBonus', 20)),
      ],
    },
    {
      id: 'x:railgun+gunner/tracer-slug', kind: 'hybrid', name: 'Tracer Slug', glyph: 'pierce', col: 4.5, row: 0,
      cost: [3], requires: pairReqs('gunner', 'multi'), grants: ['railgun+gunner.tracer'],
      ranks: [rk('Every 8th slug (its own count, at the hit counter\'s number) pierces every enemy on its line and loses no damage')],
    },
    {
      id: 'x:railgun+gunner/rail-gatling', kind: 'hybridKeystone', name: 'Rail Gatling', glyph: 'spin', col: 0.5, row: 2,
      cost: [5], requires: hkReqs('gunner'), exclusive: 'x:railgun+gunner/keystone', grants: ['gunner.windUp'],
      // Cap note: with every fire-rate node, Hypervelocity and the burst the sheet reads about 19/s; full wind-up
      // takes it to about 34/s, under the 40/s ceiling.
      ranks: [rk('Wind-up: while firing without a pause, fire rate climbs over 4 s to +80%. Shots hit 1 enemy fewer',
        add('gunner.windUp', 55), add('railgun.pierce', -1))],
      tradeoff: 'One enemy fewer per shot; the bonus needs 4 s of firing and is lost after a pause.',
    },
    {
      id: 'x:railgun+gunner/stitch-line', kind: 'hybridKeystone', name: 'Stitch Line', glyph: 'split', col: 2.5, row: 2,
      cost: [5], requires: hkReqs('gunner'), exclusive: 'x:railgun+gunner/keystone', grants: ['railgun+gunner.stitch'],
      ranks: [rk('The slugs of a burst step sideways across a band 2.4 wide and each hits 3 more enemies: a burst sweeps a crowd. Damage -15%',
        add('railgun.pierce', 3), pct('damage', -15))],
      tradeoff: 'Damage -15%, and a lone small enemy is hit by only one slug of each burst.',
    },
    {
      id: 'x:railgun+gunner/drumfire', kind: 'hybridKeystone', name: 'Drumfire', glyph: 'overload', col: 4.5, row: 2,
      cost: [5], requires: hkReqs('gunner'), exclusive: 'x:railgun+gunner/keystone', grants: ['railgun+gunner.drumfire'],
      ranks: [rk('Every 8 slugs (its own count, at the hit counter\'s number), the next burst fires as one slug with the whole burst\'s damage, hitting twice as many enemies with no damage loss. Fire rate -15%', pct('rate', -15))],
      tradeoff: 'Fire rate -15%.',
    },
  ],
};

/* railgun+cannon: Detonator Slug (designed: impact and detonation on a piercing line).
 * The explosions are the Cannon mastery's: their damage (cannon.payload, set to 20% by the gateway because every
 * pierced enemy explodes) and radius (cannon.radius, set to 2), its stun (cannon.concussion) and its Chain Reaction.
 * Hypervelocity: a long line of small explosions; Sympathetic Charge sets the line off enemy after enemy.
 * Mass Driver: huge shot damage means huge explosions; Heavier Charges add to every one of them.
 * Multi-Rail: explosions from parallel lines overlap; Wider Charges close the gaps between the lines. */
const CANNON: PairDef = {
  id: 'railgun+cannon', primary: 'railgun', secondary: 'cannon',
  name: 'Detonator Slug',
  text: 'The slug carries a charge that goes off in every enemy it pierces: the line becomes a row of explosions.',
  role: 'Turns a thin line into a wide strip: hits the enemies beside the line, not only on it.',
  bullets: ['Every enemy pierced explodes', 'Explosions hit enemies beside the line', 'Strongest on dense lanes'],
  gateway: {
    text: 'Every enemy a shot pierces explodes: 20% of the shot\'s damage to every enemy within 2',
    mods: [add('cannon.payload', -10), add('cannon.radius', -2)],
    grants: ['railgun+cannon.detonate'],
  },
  stats: [
    { id: 'railgun+cannon.terminal', label: 'Terminal explosion', unit: '%', base: 0, min: 0, conditional: true },
    { id: 'railgun+cannon.growth', label: 'Explosion growth per enemy', unit: '%', base: 0, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'railgun+cannon.detonate', name: 'Detonator Slug', text: 'Every enemy the shot pierces explodes: {cannon.payload} of the shot\'s damage to every enemy within {cannon.radius}.', stats: ['cannon.payload', 'cannon.radius'] },
    { id: 'railgun+cannon.terminal', name: 'Terminal Charge', text: 'No explosions along the line: the slug comes to rest in the last enemy it pierces and explodes for {railgun+cannon.terminal} of its damage within {cannon.radius}.', stats: ['railgun+cannon.terminal', 'cannon.radius'] },
    { id: 'railgun+cannon.rolling', name: 'Rolling Charge', text: 'Each explosion along the line is {railgun+cannon.growth} bigger and stronger than the one before.', stats: ['railgun+cannon.growth'] },
  ],
  nodes: [
    {
      id: 'x:railgun+cannon/sympathetic', kind: 'hybrid', name: 'Sympathetic Charge', glyph: 'chain', col: 0.5, row: 0,
      cost: [3], requires: pairReqs('cannon', 'velocity'), grants: ['cannon.chainReaction'],
      ranks: [rk('An enemy killed by an explosion explodes in turn, 1 link in a row', add('cannon.chainLinks', 1))],
    },
    {
      id: 'x:railgun+cannon/heavier-charges', kind: 'hybrid', name: 'Heavier Charges', glyph: 'blast', col: 2.5, row: 0,
      cost: [2, 2, 2], requires: pairReqs('cannon', 'mass'),
      ranks: steps(3, 10, (v) => `Explosion damage +${v} points of the shot`, (v) => [add('cannon.payload', v)]),
    },
    {
      id: 'x:railgun+cannon/wider-charges', kind: 'hybrid', name: 'Wider Charges', glyph: 'radius', col: 4.5, row: 0,
      cost: [2, 2], requires: pairReqs('cannon', 'multi'),
      ranks: [
        rk('Explosion radius +1', add('cannon.radius', 1)),
        rk('Explosion radius +2', add('cannon.radius', 2)),
      ],
    },
    {
      id: 'x:railgun+cannon/terminal-charge', kind: 'hybridKeystone', name: 'Terminal Charge', glyph: 'blast', col: 0.5, row: 2,
      cost: [5], requires: hkReqs('cannon'), exclusive: 'x:railgun+cannon/keystone',
      grants: ['railgun+cannon.terminal'], revokes: ['railgun+cannon.detonate'],
      ranks: [rk('No explosions along the line: the slug comes to rest in the last enemy it pierces and explodes for 150% of its damage. Explosion radius +4',
        add('railgun+cannon.terminal', 150), add('cannon.radius', 4))],
      tradeoff: 'The row of explosions along the line is gone.',
    },
    {
      id: 'x:railgun+cannon/rolling-charge', kind: 'hybridKeystone', name: 'Rolling Charge', glyph: 'radius', col: 2.5, row: 2,
      cost: [5], requires: hkReqs('cannon'), exclusive: 'x:railgun+cannon/keystone', grants: ['railgun+cannon.rolling'],
      ranks: [rk('Each explosion along the line is 12% bigger and stronger than the one before. Fire rate -20%',
        add('railgun+cannon.growth', 12), pct('rate', -20))],
      tradeoff: 'Fire rate -20%.',
    },
    {
      id: 'x:railgun+cannon/concussion-line', kind: 'hybridKeystone', name: 'Concussion Line', glyph: 'stagger', col: 4.5, row: 2,
      cost: [5], requires: hkReqs('cannon'), exclusive: 'x:railgun+cannon/keystone', grants: ['cannon.concussion'],
      ranks: [rk('Every explosion stuns the enemies in it for 0.5 s, so a crowd on the line is held in place. Explosion damage -20%',
        add('cannon.concussion', 0.5), pct('cannon.payload', -20))],
      tradeoff: 'Explosion damage -20%.',
    },
  ],
};

/* railgun+beam: Focal Line (designed: focusing and accumulation on a piercing line).
 * The rails hold the Beam mastery's Lock on everything they pierce: each pierce is a second of Lock, so the Lock
 * time (beam.lockTime), its strength (beam.lockPower) and the Intensity path all work on the line.
 * Hypervelocity: fast shots fill the Lock on a whole lane at once; Long Exposure keeps it from fading.
 * Mass Driver: few shots, so Lock builds slowly, but a full Lock multiplies an enormous hit; Focal Depth suits it.
 * Multi-Rail: a big enemy on two or three lines gains Lock from each line; Refraction spreads it beside the lines. */
const BEAM: PairDef = {
  id: 'railgun+beam', primary: 'railgun', secondary: 'beam',
  name: 'Focal Line',
  text: 'The rails focus on what they have already hit: every enemy a shot pierces gains Lock, and a fully Locked enemy takes more from the next shot.',
  role: 'Ramps up on enemies that stay in the line: long paths, slow tanks, packed waves.',
  bullets: ['Every pierce adds Lock to the enemy', 'Full Lock: +30% damage from this tower', 'Rewards holding the same lane'],
  gateway: {
    text: 'Each enemy a shot pierces gains 1 s of Lock (full at 4 s); a fully Locked enemy takes +30% damage from this tower. Lock fades 3 s after the last pierce',
    grants: ['railgun+beam.focus'],
  },
  stats: [
    { id: 'railgun+beam.lockDamage', label: 'Damage taken at full Lock', unit: '%', base: 30, min: 0, conditional: true },
    { id: 'railgun+beam.lockFade', label: 'Lock fades after', unit: 's', digits: 1, base: 3, min: 0, conditional: true },
    { id: 'railgun+beam.holdDamage', label: 'Held line damage', unit: '%', base: 0, min: 0, conditional: true },
    { id: 'railgun+beam.lockPerPierce', label: 'Lock per pierce', unit: 's', digits: 1, base: 1, min: 0, conditional: true },
    { id: 'railgun+beam.refractLock', label: 'Refraction Lock', unit: 's', digits: 1, base: 1, min: 0, conditional: true },
    { id: 'railgun+beam.refractReach', label: 'Refraction reach', digits: 1, base: 2, min: 0, conditional: true },
    { id: 'railgun+beam.holdTime', label: 'Held line duration', unit: 's', digits: 1, base: 0.6, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'railgun+beam.focus', name: 'Focal Line', text: 'Each enemy a shot pierces gains {railgun+beam.lockPerPierce} of Lock; at {beam.lockTime} it is fully Locked and takes +{railgun+beam.lockDamage} damage from this tower, scaled by Lock strength ({beam.lockPower}). Lock fades {railgun+beam.lockFade} after the last pierce.', stats: ['railgun+beam.lockPerPierce', 'railgun+beam.lockDamage', 'railgun+beam.lockFade', 'beam.lockTime', 'beam.lockPower'] },
    { id: 'railgun+beam.refraction', name: 'Refraction', text: 'A shot that pierces a fully Locked enemy also gives {railgun+beam.refractLock} of Lock to every enemy within {railgun+beam.refractReach} of the line.', stats: ['railgun+beam.refractLock', 'railgun+beam.refractReach'] },
    { id: 'railgun+beam.held', name: 'Held Line', text: 'After each shot the rails hold a beam on the same line for {railgun+beam.holdTime}, dealing {railgun+beam.holdDamage} of the shot\'s damage per second to everything on it and adding Lock (full at {beam.lockTime}).', stats: ['railgun+beam.holdDamage', 'railgun+beam.holdTime', 'beam.lockTime'] },
    { id: 'railgun+beam.burnThrough', name: 'Burn-Through', text: 'An enemy at full Lock ({beam.lockTime} of pierces) no longer slows the shot: it costs no pierce and no damage, and its armour is ignored.', stats: ['beam.lockTime'] },
    { id: 'railgun+beam.focalPoint', name: 'Focal Point', text: 'Every shot is aimed through the same lead enemy until it dies.', stats: [] },
  ],
  nodes: [
    {
      id: 'x:railgun+beam/long-exposure', kind: 'hybrid', name: 'Long Exposure', glyph: 'duration', col: 0.5, row: 0,
      cost: [2, 2], requires: pairReqs('beam', 'velocity'),
      ranks: [
        rk('Lock fills 0.5 s sooner and fades 1.5 s later', add('beam.lockTime', -0.5), add('railgun+beam.lockFade', 1.5)),
        rk('Lock fills 1 s sooner and fades 3 s later', add('beam.lockTime', -1), add('railgun+beam.lockFade', 3)),
      ],
    },
    {
      id: 'x:railgun+beam/focal-depth', kind: 'hybrid', name: 'Focal Depth', glyph: 'focus', col: 2.5, row: 0,
      cost: [2, 2, 2], requires: pairReqs('beam', 'mass'),
      ranks: steps(3, 10, (v) => `Damage taken at full Lock +${v} points`, (v) => [add('railgun+beam.lockDamage', v)]),
    },
    {
      id: 'x:railgun+beam/refraction', kind: 'hybrid', name: 'Refraction', glyph: 'split', col: 4.5, row: 0,
      cost: [3], requires: pairReqs('beam', 'multi'), grants: ['railgun+beam.refraction'],
      ranks: [rk('A shot that pierces a fully Locked enemy also gives 1 s of Lock to every enemy within 2 of the line')],
    },
    {
      id: 'x:railgun+beam/held-line', kind: 'hybridKeystone', name: 'Held Line', glyph: 'beam', col: 0.5, row: 2,
      cost: [5], requires: hkReqs('beam'), exclusive: 'x:railgun+beam/keystone', grants: ['railgun+beam.held'],
      ranks: [rk('After each shot the rails hold a beam on the same line for 0.6 s, dealing 100% of the shot\'s damage per second to everything on it and adding Lock. Fire rate -30%',
        add('railgun+beam.holdDamage', 100), pct('rate', -30))],
      tradeoff: 'Fire rate -30%.',
    },
    {
      id: 'x:railgun+beam/burn-through', kind: 'hybridKeystone', name: 'Burn-Through', glyph: 'burn', col: 2.5, row: 2,
      cost: [5], requires: hkReqs('beam'), exclusive: 'x:railgun+beam/keystone', grants: ['railgun+beam.burnThrough'],
      ranks: [rk('A fully Locked enemy no longer slows the shot: it costs no pierce and no damage, and its armour is ignored. Damage -10%',
        pct('damage', -10))],
      tradeoff: 'Damage -10% on every shot.',
    },
    {
      id: 'x:railgun+beam/focal-point', kind: 'hybridKeystone', name: 'Focal Point', glyph: 'lock', col: 4.5, row: 2,
      cost: [5], requires: hkReqs('beam'), exclusive: 'x:railgun+beam/keystone', grants: ['railgun+beam.focalPoint'],
      ranks: [rk('Every shot is aimed through the same lead enemy until it dies; Lock strength +60%. Range -15%',
        add('beam.lockPower', 60), pct('range', -15))],
      tradeoff: 'Range -15%, and the tower no longer picks the line through the most enemies.',
    },
  ],
};

export const PAIRS: PairDef[] = [ARC, MISSILE, GUNNER, CANNON, BEAM];
