// Railgun: primary tree, secondary tree and the five pairings in which it is the PRIMARY weapon.
//
// Identity: one hard-hitting slug per shot that goes THROUGH enemies along a straight line and ignores part of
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
  { id: 'railgun.armorPen', label: 'Armour ignored', unit: '%' },
  { id: 'railgun.pierce', label: 'Line hits', conditional: true },
  { id: 'railgun.falloff', label: 'Damage lost per enemy', unit: '%', lowerIsBetter: true, conditional: true },
  { id: 'railgun.lines', label: 'Parallel lines', conditional: true },
  { id: 'railgun.sideDamage', label: 'Side line damage', unit: '%', base: 60, conditional: true },
  { id: 'railgun.wakeSlow', label: 'Wake slow', unit: '%', base: 0, conditional: true },
  { id: 'railgun.wakeTime', label: 'Wake duration', unit: 's', digits: 1, base: 1, conditional: true },
  { id: 'railgun.knockback', label: 'Push back', digits: 1, base: 0, conditional: true },
  { id: 'railgun.shred', label: 'Armour stripped per hit', unit: '%', base: 0, conditional: true },
  { id: 'railgun.stagger', label: 'Stun on first hit', unit: 's', digits: 2, base: 0, conditional: true },
  { id: 'railgun.twinEvery', label: 'Extra line every', unit: ' shots', base: 0, lowerIsBetter: true, conditional: true },
  { id: 'railgun.splay', label: 'Side line splay', unit: '°', base: 0, conditional: true },
  { id: 'railgun.latticeBonus', label: 'Crossed-line bonus', unit: '%', base: 0, conditional: true },
  { id: 'railgun.momentum', label: 'Damage gained per enemy', unit: '%', base: 0, conditional: true },
];

/* ---------- the primary tree p:railgun (61 points in all) ---------- */

const KEYSTONE_REQ = (path: string): Req[] => [{ tree: P, path, points: 8 }, KEY_LEVEL];

const PRIMARY: NodeDef[] = [
  {
    id: ROOT, kind: 'mechanic', name: 'Rail Coil', glyph: 'railgun', col: 2.5, row: 0, cost: [1],
    ranks: [rk('Shots go through up to 3 enemies in a line, losing 20% damage per enemy, and ignore 30% of armour.')],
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
    ranks: [rk('The tower aims each shot along the line through the most enemies, not at the first enemy.')],
  },
  {
    id: `${P}/sonic-wake`, kind: 'mechanic', name: 'Sonic Wake', glyph: 'trail', path: 'velocity', col: 0, row: 4,
    cost: [1, 1], requires: [{ node: `${P}/overpenetration` }], grants: ['railgun.wake'],
    ranks: [
      rk('Enemies a shot passes through are slowed by 15% for 1 s', add('railgun.wakeSlow', 15)),
      rk('Enemies a shot passes through are slowed by 25% for 1 s', add('railgun.wakeSlow', 25)),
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
      'Shots arrive instantly, hit 10 more enemies on their line and lose no damage per enemy. Fire rate +30%, range +25%. Damage per shot -30%.',
      add('railgun.pierce', 10), mul('railgun.falloff', 0), pct('rate', 30), pct('range', 25), pct('damage', -30),
    )],
    tradeoff: 'Damage per shot -30%: less direct DPS on a lone target, and armour stops more of each lighter shot.',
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
    ranks: steps(3, 15, (v) => `Armour ignored +${v}%`, (v) => [add('railgun.armorPen', v)]),
  },
  {
    id: `${P}/momentum-transfer`, kind: 'mechanic', name: 'Momentum Transfer', glyph: 'pull', path: 'mass', col: 2, row: 2,
    cost: [1, 1], requires: [{ node: `${P}/dense-slugs` }], grants: ['railgun.knockback'],
    ranks: [
      rk('Enemies a shot passes through are pushed back a quarter tile', add('railgun.knockback', 1)),
      rk('Enemies a shot passes through are pushed back half a tile', add('railgun.knockback', 2)),
    ],
  },
  {
    id: `${P}/shatter`, kind: 'mechanic', name: 'Shatter', glyph: 'armor', path: 'mass', col: 3, row: 3,
    cost: [2], requires: [{ node: `${P}/tungsten-core` }], grants: ['railgun.shred'],
    ranks: [rk('Each hit strips 10% of the enemy\'s armour for 4 s, up to 3 times', add('railgun.shred', 10))],
  },
  {
    id: `${P}/shock-stop`, kind: 'mechanic', name: 'Shock Stop', glyph: 'stagger', path: 'mass', col: 2, row: 4,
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
      'Fires one enormous slug: damage x2.6, ignores all armour, and it gains 15% damage for each enemy it passes instead of losing any. Fire rate x0.45.',
      mul('damage', 2.6), add('railgun.armorPen', 100), mul('railgun.falloff', 0), add('railgun.momentum', 15), mul('rate', 0.45),
    )],
    tradeoff: 'Fire rate x0.45: less than half the shots. A shot that finds a lone small enemy wastes most of its power.',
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
    ranks: steps(3, 8, (v) => `Damage +${v}%`, (v) => [pct('damage', v)]),
  },
  {
    id: `${P}/twin-rail`, kind: 'mechanic', name: 'Twin Rail', glyph: 'multi', path: 'multi', col: 4, row: 2,
    cost: [1, 1], requires: [{ node: `${P}/split-capacitors` }], grants: ['railgun.twin'],
    ranks: [
      rk('Every 4th shot fires one more line beside the first', add('railgun.twinEvery', 4)),
      rk('Every 3rd shot fires one more line beside the first', add('railgun.twinEvery', 3)),
    ],
  },
  {
    id: `${P}/rail-sync`, kind: 'attribute', name: 'Rail Sync', glyph: 'multi', path: 'multi', col: 5, row: 3,
    cost: [1, 1, 1], requires: [{ node: `${P}/twin-rail` }],
    ranks: steps(3, 10, (v) => `Side lines deal +${v}% damage (of the main line)`, (v) => [add('railgun.sideDamage', v)]),
  },
  {
    id: `${P}/wide-gauge`, kind: 'mechanic', name: 'Wide Gauge', glyph: 'split', path: 'multi', col: 4, row: 4,
    cost: [1, 1], requires: [{ node: `${P}/twin-rail` }], grants: ['railgun.splay'],
    ranks: [
      rk('Side lines splay outward by 8°, covering a band that widens with distance', add('railgun.splay', 8)),
      rk('Side lines splay outward by 15°, covering a band that widens with distance', add('railgun.splay', 15)),
    ],
  },
  {
    id: `${P}/lattice-lines`, kind: 'mechanic', name: 'Lattice Lines', glyph: 'lock', path: 'multi', col: 4.5, row: 5,
    cost: [2], requires: [{ tree: P, path: 'multi', points: 5 }], grants: ['railgun.lattice'],
    ranks: [rk('An enemy hit by two or more lines of the same shot takes 30% more damage from each', add('railgun.latticeBonus', 30))],
  },
  {
    id: `${P}/multi-rail`, kind: 'keystone', name: 'Multi-Rail', glyph: 'multi', path: 'multi', col: 4.5, row: 6,
    cost: [5], requires: KEYSTONE_REQ('multi'), exclusive: `${P}/spec`, grants: ['railgun.multiRail'],
    ranks: [rk(
      'Every shot fires 3 parallel lines a third of a tile apart; side lines deal the side line share of damage. Damage per line -25%.',
      add('railgun.lines', 2), pct('damage', -25),
    )],
    tradeoff: 'Damage per line -25%: a small lone enemy on one line takes 25% less; the gain is only on wide or crowded paths.',
  },
];

/* ---------- the secondary tree s:railgun (gateway 2 + 12 ordinary + one 4-point keystone) ---------- */

const SECONDARY_STATS: StatDef[] = [
  { id: 'railgun.armorIgnore', label: 'Armour ignored', unit: '%', base: 20 },
  { id: 'railgun.passes', label: 'Enemies passed', base: 1, conditional: true },
  { id: 'railgun.passLoss', label: 'Damage lost per enemy', unit: '%', base: 30, lowerIsBetter: true, conditional: true },
  { id: 'railgun.exposed', label: 'Exit wound', unit: '%', base: 0, conditional: true },
  { id: 'railgun.spall', label: 'Spall damage', unit: '%', base: 0, conditional: true },
  { id: 'railgun.sunder', label: 'Armour sundered', unit: '%', base: 0, conditional: true },
];

const SECONDARY: NodeDef[] = [
  {
    id: `${S}/gateway`, kind: 'gateway', name: 'Railgun Mastery', glyph: 'gateway', col: 2.5, row: 0, cost: [2],
    requires: [{ level: RULES.gateway.level }], grants: ['railgun.passThrough', 'railgun.breach'],
    ranks: [rk('Attacks pass through 1 enemy and keep going (losing 30% damage) and ignore 20% of armour.')],
  },
  // Penetration: more enemies passed, less lost on the way.
  {
    id: `${S}/hardened-tips`, kind: 'attribute', name: 'Hardened Tips', glyph: 'pierce', path: 'through', col: 1, row: 1,
    cost: [1, 1, 1], requires: [{ node: `${S}/gateway` }],
    ranks: steps(3, 5, (v) => `Attacks lose ${v}% less damage per enemy passed`, (v) => [add('railgun.passLoss', -v)]),
  },
  {
    id: `${S}/deep-penetration`, kind: 'mechanic', name: 'Deep Penetration', glyph: 'pierce', path: 'through', col: 0.5, row: 2,
    cost: [1, 1], requires: [{ node: `${S}/hardened-tips` }],
    ranks: [
      rk('Attacks pass through 1 more enemy', add('railgun.passes', 1)),
      rk('Attacks pass through 2 more enemies', add('railgun.passes', 2)),
    ],
  },
  {
    id: `${S}/line-up`, kind: 'mechanic', name: 'Line Up', glyph: 'target', path: 'through', col: 1.5, row: 2,
    cost: [1], requires: [{ node: `${S}/hardened-tips` }], grants: ['railgun.alignShots'],
    ranks: [rk('The tower picks the target with the most enemies lined up behind it.')],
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
      rk('Enemies an attack passes through take 8% more damage from this tower for 2 s', add('railgun.exposed', 8)),
      rk('Enemies an attack passes through take 15% more damage from this tower for 2 s', add('railgun.exposed', 15)),
    ],
  },
  {
    id: `${S}/spall`, kind: 'mechanic', name: 'Spall', glyph: 'split', path: 'breach', col: 4.5, row: 2,
    cost: [1], requires: [{ node: `${S}/penetrator-core` }], grants: ['railgun.spall'],
    ranks: [rk('An attack that passes through an enemy throws fragments at 1 enemy beside it for 30% damage', add('railgun.spall', 30))],
  },
  // Keystones: specialise the lent mechanic. One of the two.
  {
    id: `${S}/lancing-line`, kind: 'keystone', name: 'Lancing Line', glyph: 'pierce', path: 'through', col: 1, row: 3,
    cost: [4], requires: [{ tree: S, path: 'through', points: 4 }, KEY_LEVEL], exclusive: `${S}/spec`, grants: ['railgun.lancing'],
    ranks: [rk('Attacks pass through 8 more enemies and lose no damage on the way. Damage -15%.',
      add('railgun.passes', 8), mul('railgun.passLoss', 0), pct('damage', -15))],
    tradeoff: 'Damage -15% on every attack, also against a lone target.',
  },
  {
    id: `${S}/armour-breaker`, kind: 'keystone', name: 'Armour Breaker', glyph: 'shield', path: 'breach', col: 4, row: 3,
    cost: [4], requires: [{ tree: S, path: 'breach', points: 4 }, KEY_LEVEL], exclusive: `${S}/spec`, grants: ['railgun.sunder'],
    ranks: [rk('Attacks ignore all armour, and enemies they pass through lose 20% of their armour for 4 s (for every tower). Fire rate -10%.',
      add('railgun.armorIgnore', 100), add('railgun.sunder', 20), pct('rate', -10))],
    tradeoff: 'Fire rate -10%.',
  },
];

/* ---------- the weapon ---------- */

export const WEAPON: WeaponDef = {
  id: 'railgun',
  name: 'Railgun',
  line: 'A rail tower whose slugs go through every enemy in a line and punch through armour.',
  delivery: 'pierce',
  // 160 x 2.5/s = 400 direct DPS on one target: below the Gunner's 480, paid back by every enemy behind it.
  base: { damage: 160, rate: 2.5, range: 16, crit: 5, critMult: 2, 'railgun.armorPen': 30, 'railgun.pierce': 3, 'railgun.falloff': 20, 'railgun.lines': 1 },
  stats: PRIMARY_STATS,
  mechanics: [
    { id: 'railgun.pierce', name: 'Piercing Slug', text: 'Each shot goes through up to {railgun.pierce} enemies in a line, losing {railgun.falloff}% damage per enemy passed, and ignores {railgun.armorPen}% of armour.', stats: ['railgun.pierce', 'railgun.falloff', 'railgun.armorPen'] },
    { id: 'railgun.lineAim', name: 'Lead Solution', text: 'Each shot is aimed along the line that passes through the most enemies in range.', stats: [] },
    { id: 'railgun.wake', name: 'Sonic Wake', text: 'Enemies a shot passes through are slowed by {railgun.wakeSlow}% for {railgun.wakeTime} s.', stats: ['railgun.wakeSlow', 'railgun.wakeTime'] },
    { id: 'railgun.knockback', name: 'Momentum Transfer', text: 'Enemies a shot passes through are pushed back {railgun.knockback} (4 is one tile).', stats: ['railgun.knockback'] },
    { id: 'railgun.shred', name: 'Shatter', text: 'Each hit strips {railgun.shred}% of the enemy\'s armour for 4 s, up to 3 times.', stats: ['railgun.shred'] },
    { id: 'railgun.stagger', name: 'Shock Stop', text: 'The first enemy each shot hits is stunned for {railgun.stagger} s.', stats: ['railgun.stagger'] },
    { id: 'railgun.twin', name: 'Twin Rail', text: 'Every {railgun.twinEvery} shots, one more line fires beside the first, dealing {railgun.sideDamage}% damage.', stats: ['railgun.twinEvery', 'railgun.sideDamage'] },
    { id: 'railgun.splay', name: 'Wide Gauge', text: 'Side lines splay outward by {railgun.splay}°, so they cover a band that widens with distance.', stats: ['railgun.splay'] },
    { id: 'railgun.lattice', name: 'Lattice Lines', text: 'An enemy hit by two or more lines of the same shot takes {railgun.latticeBonus}% more damage from each.', stats: ['railgun.latticeBonus'] },
    { id: 'railgun.hypervelocity', name: 'Hypervelocity', text: 'Shots arrive instantly and lose no damage along the line: up to {railgun.pierce} enemies take the full hit.', stats: ['railgun.pierce'] },
    { id: 'railgun.massDriver', name: 'Mass Driver', text: 'One enormous slug that ignores all armour and gains {railgun.momentum}% damage for each enemy it passes.', stats: ['railgun.momentum', 'railgun.pierce'] },
    { id: 'railgun.multiRail', name: 'Multi-Rail', text: 'Every shot fires {railgun.lines} parallel lines; side lines deal {railgun.sideDamage}% of the main line\'s damage.', stats: ['railgun.lines', 'railgun.sideDamage'] },
  ],
  primary: PRIMARY,
  secondary: {
    signature: 'Piercing: attacks pass through enemies and ignore armour',
    paths: [{ id: 'through', name: 'Penetration' }, { id: 'breach', name: 'Breach' }],
    stats: SECONDARY_STATS,
    mechanics: [
      { id: 'railgun.passThrough', name: 'Piercing', text: 'Attacks pass through up to {railgun.passes} more enemies, losing {railgun.passLoss}% damage per enemy passed.', stats: ['railgun.passes', 'railgun.passLoss'] },
      { id: 'railgun.breach', name: 'Breach', text: 'Attacks ignore {railgun.armorIgnore}% of armour.', stats: ['railgun.armorIgnore'] },
      { id: 'railgun.alignShots', name: 'Line Up', text: 'The tower picks the target with the most enemies lined up behind it.', stats: [] },
      { id: 'railgun.exitWound', name: 'Exit Wound', text: 'Enemies an attack passes through take {railgun.exposed}% more damage from this tower for 2 s.', stats: ['railgun.exposed'] },
      { id: 'railgun.spall', name: 'Spall', text: 'An attack that passes through an enemy throws fragments at 1 enemy beside it for {railgun.spall}% damage.', stats: ['railgun.spall'] },
      { id: 'railgun.lancing', name: 'Lancing Line', text: 'Attacks pass through up to {railgun.passes} enemies with no loss of damage.', stats: ['railgun.passes'] },
      { id: 'railgun.sunder', name: 'Armour Breaker', text: 'Attacks ignore all armour; enemies they pass through lose {railgun.sunder}% armour for 4 s, against every tower.', stats: ['railgun.sunder'] },
    ],
    nodes: SECONDARY,
  },
};

/* ---------- pairings: the Railgun as PRIMARY ---------- */

// Hybrid trees share a shape: three hybrid nodes (12 points) in rows 0-1, three exclusive keystones in row 2.
type Other = Exclude<WeaponId, 'railgun'>;
const pairReqs = (other: Other, p: number, s: number, path?: string): Req[] =>
  [path ? { tree: P, path, points: p } : { tree: P, points: p }, { tree: `s:${other}`, points: s }];
const hkReqs = (other: Other): Req[] =>
  [HYBRID_KEY_LEVEL, { tree: `x:railgun+${other}`, points: 4 }, { tree: P, points: 10 }, { tree: `s:${other}`, points: 6 }];

/* railgun+arc: Conductive Spine (the owner's name and effect).
 * Hypervelocity: lines of ten and more enemies, all at full damage; the spine is long and every link pays.
 * Mass Driver: few shots, but each enormous and growing along the line; each link carries a huge share.
 * Multi-Rail: each line forms its own spine; Closed Circuit and Branching cross between neighbouring lines. */
const ARC: PairDef = {
  id: 'railgun+arc', primary: 'railgun', secondary: 'arc',
  name: 'Conductive Spine',
  text: 'Lightning travels between the enemies pierced by the same shot: every slug leaves a live spine along its line.',
  role: 'Lane killer: the more enemies one shot passes, the harder the lightning hits all of them.',
  bullets: ['Pierced enemies are linked by lightning', 'Each link deals part of the shot again', 'Best on long, crowded lines'],
  gateway: {
    text: 'When a shot passes through two or more enemies, lightning runs between all of them: each takes 25% of the shot\'s damage again.',
    grants: ['railgun+arc.spine'],
  },
  stats: [
    { id: 'railgun+arc.spineDamage', label: 'Spine damage', unit: '%', base: 25, conditional: true },
    { id: 'railgun+arc.branch', label: 'Branch jumps', base: 0, conditional: true },
    { id: 'railgun+arc.linkBonus', label: 'Bonus per link', unit: '%', base: 0, conditional: true },
    { id: 'railgun+arc.liveTime', label: 'Live line', unit: 's', digits: 1, base: 0, conditional: true },
    { id: 'railgun+arc.strokes', label: 'Strokes', base: 1, conditional: true },
    { id: 'railgun+arc.groundBurst', label: 'Ground burst per link', unit: '%', base: 0, conditional: true },
  ],
  mechanics: [
    { id: 'railgun+arc.spine', name: 'Conductive Spine', text: 'When a shot has passed through two or more enemies, lightning runs between them: each takes {railgun+arc.spineDamage}% of the shot\'s damage again, {railgun+arc.strokes} time(s).', stats: ['railgun+arc.spineDamage', 'railgun+arc.strokes'] },
    { id: 'railgun+arc.branch', name: 'Branching Spine', text: 'The spine also jumps to {railgun+arc.branch} enemies next to the line.', stats: ['railgun+arc.branch'] },
    { id: 'railgun+arc.circuit', name: 'Closed Circuit', text: 'The spine deals {railgun+arc.linkBonus}% more for each enemy in it.', stats: ['railgun+arc.linkBonus'] },
    { id: 'railgun+arc.liveLine', name: 'Live Line', text: 'The line stays electrified for {railgun+arc.liveTime} s: an enemy that crosses it takes the spine damage once.', stats: ['railgun+arc.liveTime'] },
    { id: 'railgun+arc.returnStroke', name: 'Return Stroke', text: 'The lightning runs the spine out and back: each enemy in it takes the spine damage {railgun+arc.strokes} times.', stats: ['railgun+arc.strokes'] },
    { id: 'railgun+arc.groundFault', name: 'Ground Fault', text: 'The spine grounds through the last enemy hit: a burst of {railgun+arc.groundBurst}% of the shot\'s damage per linked enemy, one tile around it.', stats: ['railgun+arc.groundBurst'] },
  ],
  nodes: [
    {
      id: 'x:railgun+arc/live-wire', kind: 'hybrid', name: 'Live Wire', glyph: 'shock', col: 1, row: 0,
      cost: [2, 2, 2], requires: pairReqs('arc', 3, 3),
      ranks: steps(3, 10, (v) => `Spine damage +${v}% of the shot`, (v) => [add('railgun+arc.spineDamage', v)]),
    },
    {
      id: 'x:railgun+arc/branching-spine', kind: 'hybrid', name: 'Branching Spine', glyph: 'chain', col: 2.5, row: 1,
      cost: [2, 2], requires: [{ node: 'x:railgun+arc/live-wire' }, ...pairReqs('arc', 6, 5)], grants: ['railgun+arc.branch'],
      ranks: [
        rk('The spine also jumps to 1 enemy next to the line', add('railgun+arc.branch', 1)),
        rk('The spine also jumps to 2 enemies next to the line', add('railgun+arc.branch', 2)),
      ],
    },
    {
      id: 'x:railgun+arc/closed-circuit', kind: 'hybrid', name: 'Closed Circuit', glyph: 'charge', col: 4, row: 0,
      cost: [2], requires: pairReqs('arc', 4, 5, 'velocity'), grants: ['railgun+arc.circuit'],
      ranks: [rk('The spine deals 8% more for each enemy in it', add('railgun+arc.linkBonus', 8))],
    },
    {
      id: 'x:railgun+arc/live-line', kind: 'hybridKeystone', name: 'Live Line', glyph: 'trail', col: 0.5, row: 2,
      cost: [5], requires: hkReqs('arc'), exclusive: 'x:railgun+arc/keystone', grants: ['railgun+arc.liveLine'],
      ranks: [rk('Each line stays electrified for 2 s: an enemy that crosses it takes the spine damage once. Fire rate -20%.',
        add('railgun+arc.liveTime', 2), pct('rate', -20))],
      tradeoff: 'Fire rate -20%.',
    },
    {
      id: 'x:railgun+arc/return-stroke', kind: 'hybridKeystone', name: 'Return Stroke', glyph: 'overload', col: 2.5, row: 2,
      cost: [5], requires: hkReqs('arc'), exclusive: 'x:railgun+arc/keystone', grants: ['railgun+arc.returnStroke'],
      ranks: [rk('The lightning runs the spine out and back: each linked enemy takes the spine damage twice. Shots hit 1 enemy fewer.',
        add('railgun+arc.strokes', 1), add('railgun.pierce', -1))],
      tradeoff: 'Line hits -1.',
    },
    {
      id: 'x:railgun+arc/ground-fault', kind: 'hybridKeystone', name: 'Ground Fault', glyph: 'blast', col: 4.5, row: 2,
      cost: [5], requires: hkReqs('arc'), exclusive: 'x:railgun+arc/keystone', grants: ['railgun+arc.groundFault'],
      ranks: [rk('The spine grounds through the last enemy hit: a burst of 20% of the shot\'s damage per linked enemy, one tile around it. Spine damage on the line -50%.',
        add('railgun+arc.groundBurst', 20), pct('railgun+arc.spineDamage', -50))],
      tradeoff: 'Spine damage along the line -50%.',
    },
  ],
};

/* railgun+missile: Seeking Slug (catalogue: "piercing projectiles redirect toward their next target").
 * Hypervelocity: many line hits, so many turns: the slug zigzags through a whole crowd at full damage.
 * Mass Driver: the growing slug hunts down the next enemy and arrives stronger each time; Target Picking sends it to the toughest.
 * Multi-Rail: every line seeks on its own, spreading the shot over a crowd instead of a band. */
const MISSILE: PairDef = {
  id: 'railgun+missile', primary: 'railgun', secondary: 'missile',
  name: 'Seeking Slug',
  text: 'After passing through an enemy, the slug bends toward the next enemy instead of flying on straight: a line that finds its targets.',
  role: 'Line that does not need a line: pierces scattered enemies, not only enemies queued in a row.',
  bullets: ['Slugs turn toward the next enemy after each hit', 'Pierce works on scattered groups', 'Never hits the same enemy twice'],
  gateway: {
    text: 'After passing through an enemy, the slug turns once toward the nearest enemy it has not hit, within 1.5 tiles.',
    grants: ['railgun+missile.seek'],
  },
  stats: [
    { id: 'railgun+missile.turns', label: 'Turns', base: 1, conditional: true },
    { id: 'railgun+missile.seekRadius', label: 'Seek radius', digits: 1, base: 6, conditional: true },
    { id: 'railgun+missile.turnBonus', label: 'Damage after a turn', unit: '%', base: 0, conditional: true },
  ],
  mechanics: [
    { id: 'railgun+missile.seek', name: 'Seeking Slug', text: 'After passing through an enemy, the slug turns toward the nearest enemy it has not hit within {railgun+missile.seekRadius} (4 is one tile), up to {railgun+missile.turns} times.', stats: ['railgun+missile.turns', 'railgun+missile.seekRadius'] },
    { id: 'railgun+missile.picking', name: 'Target Picking', text: 'Turns go to the enemy with the most health in reach, and the slug deals {railgun+missile.turnBonus}% more after each turn.', stats: ['railgun+missile.turnBonus'] },
    { id: 'railgun+missile.hunt', name: 'Hunting Slug', text: 'The slug turns after every enemy it passes until its line hits run out.', stats: ['railgun.pierce'] },
    { id: 'railgun+missile.killChain', name: 'Kill Chain', text: 'When the slug kills, it gains 1 more line hit and gets back the damage it lost on the way.', stats: [] },
    { id: 'railgun+missile.returnRun', name: 'Return Run', text: 'At the end of its flight the slug turns around once and flies its whole path back, hitting everything on it again.', stats: [] },
  ],
  nodes: [
    {
      id: 'x:railgun+missile/wide-seeker', kind: 'hybrid', name: 'Wide Seeker', glyph: 'homing', col: 1, row: 0,
      cost: [2, 2, 2], requires: pairReqs('missile', 3, 3),
      ranks: steps(3, 2, (v) => `Seek radius +${v} (${(6 + v) / 4} tiles in all)`, (v) => [add('railgun+missile.seekRadius', v)]),
    },
    {
      id: 'x:railgun+missile/sharp-turns', kind: 'hybrid', name: 'Sharp Turns', glyph: 'homing', col: 2.5, row: 1,
      cost: [2, 2], requires: [{ node: 'x:railgun+missile/wide-seeker' }, ...pairReqs('missile', 6, 5)],
      ranks: [
        rk('The slug can turn 1 more time', add('railgun+missile.turns', 1)),
        rk('The slug can turn 2 more times', add('railgun+missile.turns', 2)),
      ],
    },
    {
      id: 'x:railgun+missile/target-picking', kind: 'hybrid', name: 'Target Picking', glyph: 'target', col: 4, row: 0,
      cost: [2], requires: pairReqs('missile', 4, 5, 'mass'), grants: ['railgun+missile.picking'],
      ranks: [rk('Turns go to the enemy with the most health in reach; the slug deals 15% more after each turn', add('railgun+missile.turnBonus', 15))],
    },
    {
      id: 'x:railgun+missile/hunting-slug', kind: 'hybridKeystone', name: 'Hunting Slug', glyph: 'homing', col: 0.5, row: 2,
      cost: [5], requires: hkReqs('missile'), exclusive: 'x:railgun+missile/keystone', grants: ['railgun+missile.hunt'],
      ranks: [rk('The slug turns after every enemy it passes until its line hits run out. Damage -15%.',
        add('railgun+missile.turns', 10), pct('damage', -15))],
      tradeoff: 'Damage -15%, also on the first enemy.',
    },
    {
      id: 'x:railgun+missile/kill-chain', kind: 'hybridKeystone', name: 'Kill Chain', glyph: 'chain', col: 2.5, row: 2,
      cost: [5], requires: hkReqs('missile'), exclusive: 'x:railgun+missile/keystone', grants: ['railgun+missile.killChain'],
      ranks: [rk('When the slug kills, it gains 1 more line hit and gets back the damage it lost on the way. Shots start with 1 line hit fewer.',
        add('railgun.pierce', -1))],
      tradeoff: 'Line hits -1 until the slug kills.',
    },
    {
      id: 'x:railgun+missile/return-run', kind: 'hybridKeystone', name: 'Return Run', glyph: 'reload', col: 4.5, row: 2,
      cost: [5], requires: hkReqs('missile'), exclusive: 'x:railgun+missile/keystone', grants: ['railgun+missile.returnRun'],
      ranks: [rk('At the end of its flight the slug turns around once and flies its whole path back, hitting everything on it again. Fire rate -30%.',
        pct('rate', -30))],
      tradeoff: 'Fire rate -30%.',
    },
  ],
};

/* railgun+gunner: Rail Burst (designed: repetition and attack frequency on a piercing line).
 * Hypervelocity: fast bursts that go through the whole line; the band of a lane is shredded slug after slug.
 * Mass Driver: the enormous slug is split into a burst of heavy slugs; Same Track rewards slugs that follow one another through a tank.
 * Multi-Rail: each line fires its own burst: the most slugs in the game, each light, so armour is its enemy. */
const GUNNER: PairDef = {
  id: 'railgun+gunner', primary: 'railgun', secondary: 'gunner',
  name: 'Rail Burst',
  text: 'The rails cycle like a rapid-fire gun: every shot becomes a quick burst of lighter slugs down the same line.',
  role: 'Steady line pressure: many light piercing hits instead of one heavy one.',
  bullets: ['Each shot is a burst of 3 slugs', 'Slugs following one another hit harder', 'Lighter slugs: armour matters more'],
  gateway: {
    text: 'Each shot becomes a burst of 3 slugs down one line: fire rate x3, damage per slug x0.35 (direct DPS +5%).',
    mods: [mul('rate', 3), mul('damage', 0.35)],
    grants: ['railgun+gunner.burst'],
  },
  stats: [
    { id: 'railgun+gunner.burst', label: 'Slugs per burst', base: 3 },
    { id: 'railgun+gunner.trackBonus', label: 'Same-track bonus', unit: '%', base: 0, conditional: true },
    { id: 'railgun+gunner.tracerEvery', label: 'Tracer every', unit: ' slugs', base: 0, lowerIsBetter: true, conditional: true },
    { id: 'railgun+gunner.spinMax', label: 'Spin-up', unit: '%', base: 0, conditional: true },
  ],
  mechanics: [
    { id: 'railgun+gunner.burst', name: 'Rail Burst', text: 'Each shot is a quick burst of {railgun+gunner.burst} lighter slugs down the same line.', stats: ['railgun+gunner.burst'] },
    { id: 'railgun+gunner.sameTrack', name: 'Same Track', text: 'Each slug of a burst that follows another through the same enemy deals {railgun+gunner.trackBonus}% more than the one before.', stats: ['railgun+gunner.trackBonus'] },
    { id: 'railgun+gunner.tracer', name: 'Tracer Slug', text: 'Every {railgun+gunner.tracerEvery}th slug goes through every enemy on its line and loses no damage.', stats: ['railgun+gunner.tracerEvery'] },
    { id: 'railgun+gunner.spin', name: 'Rail Gatling', text: 'Sustained fire raises fire rate by up to {railgun+gunner.spinMax}% over 4 s; it falls back after 1 s without a target.', stats: ['railgun+gunner.spinMax'] },
    { id: 'railgun+gunner.stitch', name: 'Stitch Line', text: 'The slugs of a burst step sideways, so one burst covers a band one tile wide.', stats: [] },
    { id: 'railgun+gunner.drumfire', name: 'Drumfire', text: 'Every 4th burst fires as one slug with the whole burst\'s damage, twice the line hits and no damage loss.', stats: [] },
  ],
  nodes: [
    {
      id: 'x:railgun+gunner/same-track', kind: 'hybrid', name: 'Same Track', glyph: 'ammo', col: 1, row: 0,
      cost: [2, 2], requires: pairReqs('gunner', 3, 3), grants: ['railgun+gunner.sameTrack'],
      ranks: [
        rk('Each slug that follows another through the same enemy deals 10% more than the one before', add('railgun+gunner.trackBonus', 10)),
        rk('Each slug that follows another through the same enemy deals 20% more than the one before', add('railgun+gunner.trackBonus', 20)),
      ],
    },
    {
      id: 'x:railgun+gunner/quick-coils', kind: 'hybrid', name: 'Quick Coils', glyph: 'rate', col: 2.5, row: 1,
      cost: [2, 2, 2], requires: pairReqs('gunner', 4, 4, 'velocity'),
      ranks: steps(3, 8, (v) => `Fire rate +${v}%`, (v) => [pct('rate', v)]),
    },
    {
      id: 'x:railgun+gunner/tracer-slug', kind: 'hybrid', name: 'Tracer Slug', glyph: 'pierce', col: 4, row: 0,
      cost: [2], requires: pairReqs('gunner', 4, 5, 'multi'), grants: ['railgun+gunner.tracer'],
      ranks: [rk('Every 10th slug goes through every enemy on its line and loses no damage', add('railgun+gunner.tracerEvery', 10))],
    },
    {
      id: 'x:railgun+gunner/rail-gatling', kind: 'hybridKeystone', name: 'Rail Gatling', glyph: 'spin', col: 0.5, row: 2,
      cost: [5], requires: hkReqs('gunner'), exclusive: 'x:railgun+gunner/keystone', grants: ['railgun+gunner.spin'],
      // Cap note: with every fire-rate node, Hypervelocity and the burst the sheet reads about 19/s; full spin-up
      // takes it to about 34/s even if the fight multiplies, under the 40/s ceiling.
      ranks: [rk('Sustained fire raises fire rate by up to 80% over 4 s. Shots hit 1 enemy fewer.',
        add('railgun+gunner.spinMax', 80), add('railgun.pierce', -1))],
      tradeoff: 'Line hits -1; the bonus needs 4 s of firing and is lost after 1 s without a target.',
    },
    {
      id: 'x:railgun+gunner/stitch-line', kind: 'hybridKeystone', name: 'Stitch Line', glyph: 'split', col: 2.5, row: 2,
      cost: [5], requires: hkReqs('gunner'), exclusive: 'x:railgun+gunner/keystone', grants: ['railgun+gunner.stitch'],
      ranks: [rk('The slugs of a burst step sideways, so one burst covers a band one tile wide. Damage -15%.', pct('damage', -15))],
      tradeoff: 'Damage -15%, and a lone enemy is hit by only one slug of each burst.',
    },
    {
      id: 'x:railgun+gunner/drumfire', kind: 'hybridKeystone', name: 'Drumfire', glyph: 'overload', col: 4.5, row: 2,
      cost: [5], requires: hkReqs('gunner'), exclusive: 'x:railgun+gunner/keystone', grants: ['railgun+gunner.drumfire'],
      ranks: [rk('Every 4th burst fires as one slug with the whole burst\'s damage, twice the line hits and no damage loss. Fire rate -15%.', pct('rate', -15))],
      tradeoff: 'Fire rate -15%.',
    },
  ],
};

/* railgun+cannon: Detonator Slug (designed: impact and detonation on a piercing line).
 * Hypervelocity: a long line of small blasts, one per enemy, all at full shot damage: a lane goes up in a row.
 * Mass Driver: huge shot damage means huge blasts, and the slug's growth along the line grows each blast too.
 * Multi-Rail: blasts from parallel lines overlap, so enemies between the lines are caught by several. */
const CANNON: PairDef = {
  id: 'railgun+cannon', primary: 'railgun', secondary: 'cannon',
  name: 'Detonator Slug',
  text: 'The slug carries a charge that goes off in every enemy it passes: the line becomes a row of blasts.',
  role: 'Turns a thin line into a wide strip: hits the enemies beside the line, not only on it.',
  bullets: ['Every enemy pierced bursts', 'Blasts hit enemies beside the line', 'Strongest on dense lanes'],
  gateway: {
    text: 'Every enemy a shot passes through bursts: a blast of half a tile deals 20% of the shot\'s damage around it.',
    grants: ['railgun+cannon.detonate'],
  },
  stats: [
    { id: 'railgun+cannon.blastDamage', label: 'Blast damage', unit: '%', base: 20, conditional: true },
    { id: 'railgun+cannon.blastRadius', label: 'Blast radius', digits: 1, base: 2, conditional: true },
    { id: 'railgun+cannon.terminal', label: 'Terminal blast', unit: '%', base: 0, conditional: true },
    { id: 'railgun+cannon.growth', label: 'Blast growth per enemy', unit: '%', base: 0, conditional: true },
    { id: 'railgun+cannon.stun', label: 'Blast stun', unit: 's', digits: 1, base: 0, conditional: true },
  ],
  mechanics: [
    { id: 'railgun+cannon.detonate', name: 'Detonator Slug', text: 'Every enemy the shot passes through bursts: a blast of radius {railgun+cannon.blastRadius} (4 is one tile) deals {railgun+cannon.blastDamage}% of the shot\'s damage around it.', stats: ['railgun+cannon.blastDamage', 'railgun+cannon.blastRadius'] },
    { id: 'railgun+cannon.sympathetic', name: 'Sympathetic Charge', text: 'An enemy killed by a blast bursts in turn, once per shot.', stats: [] },
    { id: 'railgun+cannon.terminal', name: 'Terminal Charge', text: 'No blasts along the line: the slug stops in the last enemy it hits and detonates for {railgun+cannon.terminal}% of its damage in one and a half tiles.', stats: ['railgun+cannon.terminal'] },
    { id: 'railgun+cannon.rolling', name: 'Rolling Charge', text: 'Each blast along the line is {railgun+cannon.growth}% bigger and stronger than the one before.', stats: ['railgun+cannon.growth'] },
    { id: 'railgun+cannon.concussion', name: 'Concussion Line', text: 'Every blast stuns the enemies in it for {railgun+cannon.stun} s.', stats: ['railgun+cannon.stun'] },
  ],
  nodes: [
    {
      id: 'x:railgun+cannon/heavier-charges', kind: 'hybrid', name: 'Heavier Charges', glyph: 'blast', col: 1, row: 0,
      cost: [2, 2, 2], requires: pairReqs('cannon', 3, 3),
      ranks: steps(3, 10, (v) => `Blast damage +${v}% of the shot`, (v) => [add('railgun+cannon.blastDamage', v)]),
    },
    {
      id: 'x:railgun+cannon/wider-charges', kind: 'hybrid', name: 'Wider Charges', glyph: 'radius', col: 2.5, row: 1,
      cost: [2, 2], requires: [{ node: 'x:railgun+cannon/heavier-charges' }, ...pairReqs('cannon', 6, 5)],
      ranks: [
        rk('Blast radius +1 (three quarters of a tile)', add('railgun+cannon.blastRadius', 1)),
        rk('Blast radius +2 (one tile)', add('railgun+cannon.blastRadius', 2)),
      ],
    },
    {
      id: 'x:railgun+cannon/sympathetic', kind: 'hybrid', name: 'Sympathetic Charge', glyph: 'chain', col: 4, row: 0,
      cost: [2], requires: pairReqs('cannon', 4, 5, 'mass'), grants: ['railgun+cannon.sympathetic'],
      ranks: [rk('An enemy killed by a blast bursts in turn, once per shot.')],
    },
    {
      id: 'x:railgun+cannon/terminal-charge', kind: 'hybridKeystone', name: 'Terminal Charge', glyph: 'blast', col: 0.5, row: 2,
      cost: [5], requires: hkReqs('cannon'), exclusive: 'x:railgun+cannon/keystone', grants: ['railgun+cannon.terminal'],
      ranks: [rk('No blasts along the line: the slug stops in the last enemy it hits and detonates for 150% of its damage in one and a half tiles.',
        add('railgun+cannon.terminal', 150), mul('railgun+cannon.blastDamage', 0))],
      tradeoff: 'The row of blasts along the line is gone.',
    },
    {
      id: 'x:railgun+cannon/rolling-charge', kind: 'hybridKeystone', name: 'Rolling Charge', glyph: 'radius', col: 2.5, row: 2,
      cost: [5], requires: hkReqs('cannon'), exclusive: 'x:railgun+cannon/keystone', grants: ['railgun+cannon.rolling'],
      ranks: [rk('Each blast along the line is 25% bigger and stronger than the one before. Fire rate -20%.',
        add('railgun+cannon.growth', 25), pct('rate', -20))],
      tradeoff: 'Fire rate -20%.',
    },
    {
      id: 'x:railgun+cannon/concussion-line', kind: 'hybridKeystone', name: 'Concussion Line', glyph: 'stagger', col: 4.5, row: 2,
      cost: [5], requires: hkReqs('cannon'), exclusive: 'x:railgun+cannon/keystone', grants: ['railgun+cannon.concussion'],
      ranks: [rk('Every blast stuns the enemies in it for 0.4 s. Blast damage -40%.',
        add('railgun+cannon.stun', 0.4), pct('railgun+cannon.blastDamage', -40))],
      tradeoff: 'Blast damage -40%.',
    },
  ],
};

/* railgun+beam: Focal Line (designed: focusing and accumulation on a piercing line).
 * Hypervelocity: fast shots stack marks on a whole lane at once; the lane gets weaker to every shot.
 * Mass Driver: few shots, so marks build slowly, but each mark multiplies an enormous hit; Focal Point suits it.
 * Multi-Rail: a big enemy on two or three lines takes marks from each line, so it is marked fastest. */
const BEAM: PairDef = {
  id: 'railgun+beam', primary: 'railgun', secondary: 'beam',
  name: 'Focal Line',
  text: 'The rails focus on what they have already hit: every enemy a shot passes through is marked, and marked enemies take more from the next shot.',
  role: 'Ramps up on enemies that stay in the line: long paths, slow tanks, packed waves.',
  bullets: ['Pierced enemies gain focus marks', 'Each mark adds damage from this tower', 'Rewards holding the same lane'],
  gateway: {
    text: 'Each enemy a shot passes through gains a focus mark for 3 s (up to 5). Each mark makes this tower\'s shots deal 6% more to it.',
    grants: ['railgun+beam.focus'],
  },
  stats: [
    { id: 'railgun+beam.markDamage', label: 'Damage per mark', unit: '%', base: 6, conditional: true },
    { id: 'railgun+beam.marksMax', label: 'Max marks', base: 5, conditional: true },
    { id: 'railgun+beam.markTime', label: 'Mark duration', unit: 's', digits: 1, base: 3, conditional: true },
    { id: 'railgun+beam.holdDamage', label: 'Held line damage', unit: '%/s', base: 0, conditional: true },
  ],
  mechanics: [
    { id: 'railgun+beam.focus', name: 'Focal Line', text: 'Each enemy a shot passes through gains a focus mark for {railgun+beam.markTime} s (up to {railgun+beam.marksMax}). Each mark makes this tower\'s shots deal {railgun+beam.markDamage}% more to it.', stats: ['railgun+beam.markDamage', 'railgun+beam.marksMax', 'railgun+beam.markTime'] },
    { id: 'railgun+beam.refraction', name: 'Refraction', text: 'A shot that hits an enemy with full marks also marks every enemy within half a tile of the line.', stats: [] },
    { id: 'railgun+beam.held', name: 'Held Line', text: 'After each shot the rails hold a beam on the same line for 0.6 s, dealing {railgun+beam.holdDamage}% of the shot\'s damage per second to everything on it and adding marks.', stats: ['railgun+beam.holdDamage'] },
    { id: 'railgun+beam.burnThrough', name: 'Burn-Through', text: 'An enemy with full marks no longer slows the shot: it costs no line hit and no damage, and its armour is ignored.', stats: [] },
    { id: 'railgun+beam.focalPoint', name: 'Focal Point', text: 'Every shot is aimed through the same lead enemy until it dies; marks on it go up to {railgun+beam.marksMax}.', stats: ['railgun+beam.marksMax'] },
  ],
  nodes: [
    {
      id: 'x:railgun+beam/deep-focus', kind: 'hybrid', name: 'Deep Focus', glyph: 'focus', col: 1, row: 0,
      cost: [2, 2, 2], requires: pairReqs('beam', 3, 3),
      ranks: steps(3, 2, (v) => `Each mark adds ${6 + v}% damage (+${v})`, (v) => [add('railgun+beam.markDamage', v)]),
    },
    {
      id: 'x:railgun+beam/long-exposure', kind: 'hybrid', name: 'Long Exposure', glyph: 'duration', col: 2.5, row: 1,
      cost: [2, 2], requires: [{ node: 'x:railgun+beam/deep-focus' }, ...pairReqs('beam', 6, 5)],
      ranks: [
        rk('Marks last 1.5 s longer and stack 1 higher', add('railgun+beam.markTime', 1.5), add('railgun+beam.marksMax', 1)),
        rk('Marks last 3 s longer and stack 2 higher', add('railgun+beam.markTime', 3), add('railgun+beam.marksMax', 2)),
      ],
    },
    {
      id: 'x:railgun+beam/refraction', kind: 'hybrid', name: 'Refraction', glyph: 'split', col: 4, row: 0,
      cost: [2], requires: pairReqs('beam', 4, 5, 'multi'), grants: ['railgun+beam.refraction'],
      ranks: [rk('A shot that hits an enemy with full marks also marks every enemy within half a tile of the line.')],
    },
    {
      id: 'x:railgun+beam/held-line', kind: 'hybridKeystone', name: 'Held Line', glyph: 'beam', col: 0.5, row: 2,
      cost: [5], requires: hkReqs('beam'), exclusive: 'x:railgun+beam/keystone', grants: ['railgun+beam.held'],
      ranks: [rk('After each shot the rails hold a beam on the same line for 0.6 s, dealing 100% of the shot\'s damage per second to everything on it and adding marks. Fire rate -30%.',
        add('railgun+beam.holdDamage', 100), pct('rate', -30))],
      tradeoff: 'Fire rate -30%.',
    },
    {
      id: 'x:railgun+beam/burn-through', kind: 'hybridKeystone', name: 'Burn-Through', glyph: 'burn', col: 2.5, row: 2,
      cost: [5], requires: hkReqs('beam'), exclusive: 'x:railgun+beam/keystone', grants: ['railgun+beam.burnThrough'],
      ranks: [rk('An enemy with full marks no longer slows the shot: it costs no line hit and no damage, and its armour is ignored. Damage -10%.',
        pct('damage', -10))],
      tradeoff: 'Damage -10% on every shot.',
    },
    {
      id: 'x:railgun+beam/focal-point', kind: 'hybridKeystone', name: 'Focal Point', glyph: 'lock', col: 4.5, row: 2,
      cost: [5], requires: hkReqs('beam'), exclusive: 'x:railgun+beam/keystone', grants: ['railgun+beam.focalPoint'],
      ranks: [rk('Every shot is aimed through the same lead enemy until it dies; marks on it stack 10 higher. Range -15%.',
        add('railgun+beam.marksMax', 10), pct('range', -15))],
      tradeoff: 'Range -15%, and the tower no longer picks the line through the most enemies.',
    },
  ],
};

export const PAIRS: PairDef[] = [ARC, MISSILE, GUNNER, CANNON, BEAM];
