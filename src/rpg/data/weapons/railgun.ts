// Railgun: primary tree, secondary tree and the five pairings in which it is the PRIMARY weapon.
// Shape: concept/docs/TOWER_RPG_LANES.md (four lanes, three forms at level 12 with three upgrades each, a second
// weapon with one lane, two synergies with one bar each). Numbers of the lanes and bars are placeholders until the
// lead's balance pass; the forms and synergies keep their round-2 numbers.
//
// Identity (COMBAT.md 2.1 and 2.2, the gun ladders of 12 December 2026): one enormous slug every two seconds through
// a line of enemies, from the longest range in the game. 1,430 damage, 0.5 a second, range 5.5 tiles; it pierces 3
// enemies (-20% each), ignores 40% of armour (armourPen 0.4), deals half damage to shields (shieldMult 0.5), and
// after a pause its rails glow for 0.5 s before the first shot (windUp; a Railgun that keeps finding targets fires on
// its rhythm). Its rhythm band is 0.5 to 0.75 slugs a second (src/rpg/model/band.ts): fire rate bought beyond it
// becomes damage per slug. Its Speed lane is half fire rate, half damage. Spread on the Railgun: each slug pierces
// more enemies and gains damage per enemy pierced.
// The forms (COMBAT.md 2.3): Hypervelocity (one line a second through the whole lane: 1 a second, band 1 to 1.5),
// Mass Driver (the slowest and hardest: one slug in two seconds that ignores all armour and grows along the line,
// 0.8 s glow), Multi-Rail (three rails that cross at the target, 0.8 a second, band 0.8 to 1.2).
// The Gunner as second weapon adds salvos of slugs, never a faster stream.
//
// Caps the fight needs: armourPen at 1 and railgun.armorIgnore at 100; the core caps the enemies one slug pierces
// (LIMITS.pierce: Hypervelocity is at it already, so Spread's extra enemies count on the other two forms).
import type { Mod, NodeDef, PairDef, RankDef, StatDef, WeaponDef } from '../../contract';
import { paid } from '../pairstep';
import { RULES } from '../rules';

/* ---------- small helpers (local to this file) ---------- */

const add = (stat: string, value: number): Mod => ({ stat, op: 'add', value });
const pct = (stat: string, value: number): Mod => ({ stat, op: 'pct', value });
const mul = (stat: string, value: number): Mod => ({ stat, op: 'mul', value });
const rk = (text: string, ...mods: Mod[]): RankDef => (mods.length ? { text, mods } : { text });
/** Ranks 1..n, each with its whole effect. */
const ranks = (n: number, f: (r: number) => RankDef): RankDef[] => Array.from({ length: n }, (_, i) => f(i + 1));
const ones = (n: number): number[] => Array.from({ length: n }, () => 1);
/** Rounds away float noise (0.1 x 3). */
const r2 = (v: number): number => Math.round(v * 100) / 100;
const enemies = (n: number): string => `${n} ${n === 1 ? 'enemy' : 'enemies'}`;

const P = 'p:railgun';
const ROOT = `${P}/root`;
const HYPER = `${P}/hypervelocity`;
const MASS = `${P}/mass-driver`;
const MULTI = `${P}/multi-rail`;

/* ---------- primary stats ---------- */

// Armour ignored is the damage pipeline's armourPen (src/rpg/contract.ts PIPELINE_STATS; it was railgun.armorPen in %
// until the guns of 12 December 2026).
const PRIMARY_STATS: StatDef[] = [
  // The TOTAL number of enemies one slug hits (its target included). The lent railgun.passes counts EXTRA enemies.
  { id: 'railgun.pierce', label: 'Enemies hit per shot', integer: true, min: 1, conditional: true },
  { id: 'railgun.falloff', label: 'Damage lost per enemy', unit: '%', lowerIsBetter: true, min: 0, max: 100, conditional: true },
  { id: 'railgun.lines', label: 'Rails per shot', integer: true, min: 1, conditional: true },
  { id: 'railgun.sideDamage', label: 'Side rail damage (of the main rail)', unit: '%', base: 100, conditional: true },
  // Multi-Rail: what the target takes where every rail crosses it, in main-rail hits: 1 + the side rails' shares
  // (the form adds 3 for its 3 rails at 100%; Rail Sync's +15 points per side rail is +10% of that).
  // Direct DPS (damage x rate) counts it: directDps.times.
  { id: 'railgun.volley', label: 'All rails on the target', unit: 'x', digits: 1, base: 0, min: 0, conditional: true },
  { id: 'railgun.sidePierce', label: 'Extra enemies per side rail', base: 0, integer: true, min: 0, conditional: true },
  { id: 'railgun.wakeSlow', label: 'Wake slow', unit: '%', base: 0, min: 0, max: 60, conditional: true },
  { id: 'railgun.wakeTime', label: 'Wake duration', unit: 's', digits: 1, base: 1, conditional: true },
  { id: 'railgun.knockback', label: 'Push-back', digits: 1, base: 0, min: 0, conditional: true },
  { id: 'railgun.stagger', label: 'Stun on first hit', unit: 's', digits: 2, base: 0, conditional: true },
  { id: 'railgun.latticeBonus', label: 'Crossed-line bonus', unit: '%', base: 0, conditional: true },
  { id: 'railgun.momentum', label: 'Damage gained per enemy', unit: '%', base: 0, conditional: true },
  // Range units (4 to a tile): where the side rails start beside the main one (Multi-Rail); they all cross at the target.
  { id: 'railgun.railGap', label: 'Gap between rails at the tower', digits: 1, base: 1.2, min: 0, conditional: true },
];

/* ---------- the primary tree p:railgun: root, four lanes (row 1), three forms (row 2), three upgrades each (row 3) ---------- */

/** A lane: 10 steps of 1 point, open from the start. */
const lane = (l: NonNullable<NodeDef['lane']>, name: string, glyph: NodeDef['glyph'], col: number, step: (r: number) => RankDef): NodeDef => ({
  id: `${P}/${l}`, kind: 'attribute', role: 'lane', lane: l, name, glyph, col, row: 1,
  ranks: ranks(10, step), cost: ones(10), requires: [{ node: ROOT }],
});
/** An upgrade of a form: 3 ranks of 1 point, open once the form is owned. */
const upgrade = (id: string, form: string, path: string, name: string, glyph: NodeDef['glyph'], col: number, step: (r: number) => RankDef, grants?: string[]): NodeDef => ({
  id: `${P}/${id}`, kind: grants ? 'mechanic' : 'attribute', role: 'upgrade', path, name, glyph, col, row: 3,
  ranks: ranks(3, step), cost: ones(3), requires: [{ node: form }], ...(grants ? { grants } : {}),
});

const PRIMARY: NodeDef[] = [
  {
    id: ROOT, kind: 'mechanic', name: 'Railgun', glyph: 'railgun', col: 2.5, row: 0, cost: [1],
    ranks: [rk('Piercing slugs: 1430 damage, one every 2 s, range 22; each hits 3 enemies in a line, ignores 40% of armour, half damage to shields; after a pause the rails glow 0.5 s before the first slug')],
    grants: ['railgun.pierce'],
  },

  /* ---------- lanes ---------- */
  // Speed on a slow gun: half fire rate, half damage per slug (ENEMIES_BUILD.md "The six guns"); full, 0.5 -> 0.75.
  lane('speed', 'Speed', 'rate', 1, (r) => rk(`Fire rate +${5 * r}%, damage +${5 * r}%`, pct('rate', 5 * r), pct('damage', 5 * r))),
  lane('power', 'Power', 'damage', 2, (r) => rk(`Damage +${14 * r}%`, pct('damage', 14 * r))),
  lane('reach', 'Reach', 'range', 3, (r) => rk(`Range +${4 * r}%`, pct('range', 4 * r))),
  // Spread: odd steps add an enemy, and every step makes the slug gain 1% damage for each enemy it pierces (it
  // compounds along the line). (The lead's balance pass: the first version cut the loss per enemy instead, which
  // did nothing on the two forms that lose nothing. A gain works on every form.)
  lane('spread', 'Spread', 'pierce', 4, (r) => {
    const n = Math.ceil(r / 2);
    return rk(`Pierces +${enemies(n)}; +${r}% damage per enemy pierced`, add('railgun.pierce', n), add('railgun.momentum', r));
  }),

  /* ---------- forms: cost 3, level 12, nothing else; each works on a tower that bought nothing else ---------- */
  {
    // COMBAT 2.3: one line a second through the whole lane (1 a second of 530, 6.9 tiles, 13 enemies at full
    // damage), not machine-gun fire; its own band, faster than the gun's (1 to 1.5 a second).
    id: HYPER, kind: 'keystone', name: 'Hypervelocity', glyph: 'speed', path: 'velocity', col: 1, row: 2,
    ranks: [rk('One instant line through the whole lane: 1 a second, range +25%, hits 10 more enemies, no loss per enemy',
      add('railgun.pierce', 10), mul('railgun.falloff', 0), mul('rate', 2), pct('range', 25), mul('damage', 0.37))],
    band: { min: 1, max: 1.5 },
    cost: [3], requires: [{ level: RULES.keystoneLevel }], exclusive: `${P}/spec`, best: 'Crowds',
    grants: ['railgun.hypervelocity'],
    tradeoff: 'Damage per slug x0.37',
  },
  {
    // COMBAT 2.3: the slow end, one slug in two seconds of 3,600 (x2.52), ignores all armour, a 0.8 s glow; the
    // gun's band.
    id: MASS, kind: 'keystone', name: 'Mass Driver', glyph: 'ammo', path: 'mass', col: 3, row: 2,
    ranks: [rk('One huge slug: damage x2.52, ignores all armour, +15% damage for each enemy it pierces',
      mul('damage', 2.52), add('armourPen', 0.6), mul('railgun.falloff', 0), add('railgun.momentum', 15), add('windUp', 0.3))],
    cost: [3], requires: [{ level: RULES.keystoneLevel }], exclusive: `${P}/spec`, best: 'Armour',
    grants: ['railgun.massDriver'],
    tradeoff: 'After a pause the rails glow 0.8 s before the first slug',
  },
  {
    // COMBAT 2.3: three rails cross at the target, 0.8 a second of 530 a rail; its own band (0.8 to 1.2 a second).
    id: MULTI, kind: 'keystone', name: 'Multi-Rail', glyph: 'multi', path: 'multi', col: 5, row: 2,
    ranks: [rk('0.8 shots a second of 3 rails that cross at the target: it takes all 3, the others one each',
      add('railgun.lines', 2), add('railgun.volley', 3), add('railgun.pierce', -1), mul('rate', 1.6), mul('damage', 0.37))],
    band: { min: 0.8, max: 1.2 },
    cost: [3], requires: [{ level: RULES.keystoneLevel }], exclusive: `${P}/spec`, best: 'Bosses',
    grants: ['railgun.multiRail'],
    tradeoff: 'Damage per rail x0.37; each rail pierces 1 enemy fewer',
  },

  /* ---------- Hypervelocity upgrades ---------- */
  // Overpenetration: its old extra enemies and lower loss do nothing on Hypervelocity (at the core's pierce limit, no
  // loss): it now pierces armour, which the form's light slugs need most (armourPen is a share: +0.15 is 15% more).
  upgrade('overpenetration', HYPER, 'velocity', 'Overpenetration', 'pierce', 0.5,
    (r) => rk(`Armour ignored +${r2(0.15 * r)}`, add('armourPen', r2(0.15 * r)))),
  upgrade('sonic-wake', HYPER, 'velocity', 'Sonic Wake', 'trail', 1,
    (r) => rk(`Pierced enemies slowed ${10 * r}% for 1 s`, add('railgun.wakeSlow', 10 * r)), ['railgun.wake']),
  upgrade('lead-solution', HYPER, 'velocity', 'Lead Solution', 'target', 1.5, (r) => (r === 1
    ? rk('Aims along the line through the most enemies')
    : rk(`Aims through the most enemies; range +${5 * (r - 1)}%`, pct('range', 5 * (r - 1)))),
  ['railgun.lineAim']),

  /* ---------- Mass Driver upgrades ---------- */
  // Tungsten Core: its old armour ignored did nothing on the Mass Driver (all armour ignored): the gain per enemy stays.
  upgrade('tungsten-core', MASS, 'mass', 'Tungsten Core', 'armor', 2.5,
    (r) => rk(`Damage gained per enemy pierced +${5 * r}%`, add('railgun.momentum', 5 * r))),
  upgrade('momentum-transfer', MASS, 'mass', 'Momentum', 'pull', 3,
    (r) => rk(`Pierced enemies pushed back ${r}`, add('railgun.knockback', r)), ['railgun.knockback']),
  upgrade('shock-stop', MASS, 'mass', 'Impact Stun', 'stagger', 3.5,
    (r) => rk(`First enemy hit is stunned ${r2(0.2 + 0.1 * r)} s`, add('railgun.stagger', r2(0.2 + 0.1 * r))), ['railgun.stagger']),

  /* ---------- Multi-Rail upgrades ---------- */
  // +15 points per side rail = +10% of the 3 rails on the target (railgun.volley: 3.0 -> 3.3 -> 3.6 -> 3.9).
  upgrade('rail-sync', MULTI, 'multi', 'Rail Sync', 'multi', 4.5,
    (r) => rk(`Side rails +${15 * r}% damage; target +${10 * r}%`, add('railgun.sideDamage', 15 * r), pct('railgun.volley', 10 * r))),
  upgrade('wide-gauge', MULTI, 'multi', 'Wide Gauge', 'split', 5,
    (r) => rk(`Side rails pierce ${enemies(r)} more`, add('railgun.sidePierce', r)), ['railgun.splay']),
  upgrade('lattice-lines', MULTI, 'multi', 'Lattice', 'lock', 5.5,
    (r) => rk(`Where rails cross: +${50 * r}% damage per rail`, add('railgun.latticeBonus', 50 * r)), ['railgun.lattice']),
];

/* ---------- the secondary tree s:railgun: the gateway only. As a second weapon the Railgun adds "Piercing".
 * Its stats and mechanics stay whole in this round (other owners' pairings x:<other>+railgun read them): the lead
 * removes what nobody reads when all five conversions are in. ---------- */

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
  // Where an attack's piercing loses nothing or it cannot pierce: the worth goes into the attack's damage instead.
  { id: 'railgun.tipBonus', label: 'Damage when piercing costs nothing', unit: '%', base: 0, min: 0, conditional: true },
];

const SECONDARY: NodeDef[] = [
  {
    id: 's:railgun/gateway', kind: 'gateway', name: 'Railgun Mastery', glyph: 'gateway', col: 2.5, row: 0, cost: [2],
    requires: [{ level: RULES.gateway.level }], grants: ['railgun.passThrough', 'railgun.breach'],
    ranks: [rk('Piercing: attacks pierce 1 more enemy (losing 30%) and ignore 20% of armour')],
  },
];

/* ---------- the weapon ---------- */

export const WEAPON: WeaponDef = {
  id: 'railgun',
  name: 'Railgun',
  noun: 'Slugs',
  line: 'One enormous slug every two seconds through a line of enemies, from the longest range. It grows into a lane-clearing Hypervelocity, an armour-breaking Mass Driver or a boss-hunting Multi-Rail.',
  delivery: 'pierce',
  directDps: { formula: 'shots', times: ['railgun.volley'], note: 'Damage x fire rate on the target. With Multi-Rail all rails cross there, so it counts every rail ("All rails on the target"). Pierced enemies and the pairings are shown apart.' },
  // COMBAT.md 2.1: 1,430 x 0.5/s = 715 direct DPS on one target, range 5.5 tiles (22), 40% of armour ignored,
  // half damage to shields, a 0.5 s glow after a pause.
  base: { damage: 1430, rate: 0.5, range: 22, crit: 5, critMult: 2, armourPen: 0.4, shieldMult: 0.5, windUp: 0.5, 'railgun.pierce': 3, 'railgun.falloff': 20, 'railgun.lines': 1 },
  // ENEMIES_BUILD.md "The six guns": 0.5 to 0.75 slugs a second, whatever is bought (src/rpg/model/band.ts).
  band: { min: 0.5, max: 0.75 },
  stats: PRIMARY_STATS,
  mechanics: [
    { id: 'railgun.pierce', name: 'Piercing Slug', text: 'Shots hit up to {railgun.pierce} enemies in a line, losing {railgun.falloff}% and gaining {railgun.momentum} damage per enemy pierced. They ignore a share of armour ({armourPen}) and deal {shieldMult} damage to shields. After a pause the rails glow for {windUp} before the first shot; while they keep finding targets they fire on their rhythm.', stats: ['railgun.pierce', 'railgun.falloff', 'railgun.momentum', 'armourPen', 'shieldMult', 'windUp'] },
    { id: 'railgun.lineAim', name: 'Lead Solution', text: 'Each shot is aimed along the line that crosses the most enemies in range.', stats: [] },
    { id: 'railgun.wake', name: 'Sonic Wake', text: 'Enemies a shot pierces are slowed by {railgun.wakeSlow}% for {railgun.wakeTime} s.', stats: ['railgun.wakeSlow', 'railgun.wakeTime'] },
    { id: 'railgun.knockback', name: 'Momentum', text: 'Enemies a shot pierces are pushed back {railgun.knockback}.', stats: ['railgun.knockback'] },
    { id: 'railgun.stagger', name: 'Impact Stun', text: 'The first enemy each shot hits is stunned for {railgun.stagger} s.', stats: ['railgun.stagger'] },
    { id: 'railgun.splay', name: 'Wide Gauge', text: 'Side rails hit {railgun.sidePierce} more enemies than the main rail.', stats: ['railgun.sidePierce'] },
    { id: 'railgun.lattice', name: 'Lattice', text: 'An enemy hit by two or more rails of the same shot (the target, where the rails cross) takes {railgun.latticeBonus}% more damage from each.', stats: ['railgun.latticeBonus'] },
    { id: 'railgun.hypervelocity', name: 'Hypervelocity', text: 'One instant line at a time through the whole lane: no damage is lost along it, up to {railgun.pierce} enemies take the full hit.', stats: ['railgun.pierce'] },
    { id: 'railgun.massDriver', name: 'Mass Driver', text: 'One enormous slug that ignores all armour and gains {railgun.momentum}% damage for each enemy it pierces. After a pause its rails glow for {windUp} before the first slug.', stats: ['railgun.momentum', 'railgun.pierce', 'windUp'] },
    { id: 'railgun.multiRail', name: 'Multi-Rail', text: 'Every shot fires {railgun.lines} rails, starting {railgun.railGap} apart beside the tower and all crossing at the target: the target takes {railgun.volley} one rail\'s damage (side rails deal {railgun.sideDamage}% each), the enemies before and behind it one rail each.', stats: ['railgun.lines', 'railgun.volley', 'railgun.sideDamage', 'railgun.railGap'] },
  ],
  primary: PRIMARY,
  secondary: {
    adds: 'Piercing',
    signature: 'Shots pierce their target and hit the enemies behind it.',
    paths: [],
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

/* ---------- pairings: the Railgun as PRIMARY ----------
 * x:railgun+<s>/lane (5 steps), two synergies (level 20, 3 points, one exclusive group) and a bar of 5 steps for
 * each. Kept of round 2's three keystones: one for crowds and one for a single big enemy where the pairing has both.
 * They read these stats of the other weapons' secondary trees: arc.jumpShare, arc.jumps, arc.jumpRange,
 * arc.chargePerHit; missile.redirects, missile.seekReach; gunner.windUp, gunner.windTime; cannon.payload,
 * cannon.radius; beam.lockTime, beam.lockPower. */

/** The pairing's lane: 5 steps of 1 point that strengthen what the gateway added. */
const pairLane = (pair: string, name: string, glyph: NodeDef['glyph'], step: (r: number) => RankDef): NodeDef => ({
  id: `x:${pair}/lane`, kind: 'hybrid', role: 'lane', name, glyph, col: 2.5, row: 1, ranks: ranks(5, paid(step)), cost: ones(5),
});
/** A synergy: level 20, 3 points, one of the pairing's exclusive group. */
const synergy = (pair: string, slug: string, name: string, glyph: NodeDef['glyph'], col: number, best: string, rank: RankDef, grants: string[], tradeoff: string, revokes?: string[]): NodeDef => ({
  id: `x:${pair}/${slug}`, kind: 'hybridKeystone', name, glyph, col, row: 2, ranks: [rank], cost: [3],
  requires: [{ level: RULES.hybridKeystoneLevel }], exclusive: `x:${pair}/keystone`, best, grants, tradeoff, ...(revokes ? { revokes } : {}),
});
/** A synergy's bar: 5 steps of 1 point, open once the synergy is owned. */
const bar = (syn: NodeDef, slug: string, name: string, glyph: NodeDef['glyph'], step: (r: number) => RankDef): NodeDef => ({
  id: `${syn.id.slice(0, syn.id.indexOf('/'))}/${slug}`, kind: 'hybrid', role: 'bar', name, glyph, col: syn.col, row: 3,
  ranks: ranks(5, paid(step)), cost: ones(5), requires: [{ node: syn.id }],
});

/* ---------- railgun+arc: Charged Slugs (the Arc mastery's lightning and charge along the line) ---------- */
const GROUND_FAULT = synergy('railgun+arc', 'ground-fault', 'Ground Fault', 'blast', 1.5, 'Crowds',
  rk('The line discharges at its last enemy: 10% of the slug per linked enemy, all around',
    add('railgun+arc.groundBurst', 10), pct('arc.jumpShare', -50)),
  ['railgun+arc.groundFault'], 'Lightning along the line -50%');
const RETURN_STROKE = synergy('railgun+arc', 'return-stroke', 'Return Stroke', 'overload', 3.5, 'Tough groups',
  rk('The lightning runs the line out and back: every linked enemy takes it twice', add('railgun+arc.strokes', 1), add('railgun.pierce', -1)),
  ['railgun+arc.returnStroke'], 'Pierces 1 enemy fewer');

const ARC: PairDef = {
  id: 'railgun+arc', primary: 'railgun', secondary: 'arc',
  name: 'Charged Slugs',
  text: 'Lightning runs between the enemies one slug pierces.',
  role: 'Strong on long, crowded lines.',
  bullets: [],
  gateway: {
    text: 'Lightning links the enemies a slug pierces (25% of its damage each); each gains 20 charge',
    mods: [add('arc.jumpShare', -25), mul('arc.chargePerHit', 2)],
    grants: ['railgun+arc.spine', 'arc.charge'],
  },
  stats: [
    { id: 'railgun+arc.strokes', label: 'Strokes', base: 1, integer: true, min: 1, conditional: true },
    { id: 'railgun+arc.groundBurst', label: 'Ground discharge per link', unit: '%', base: 0, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'railgun+arc.spine', name: 'Charged Slugs', text: 'When a shot has pierced two or more enemies, lightning runs between them: each takes {arc.jumpShare} of the shot\'s damage again, {railgun+arc.strokes} time(s). From the last enemy it jumps on {arc.jumps} times to enemies within {arc.jumpRange}.', stats: ['arc.jumpShare', 'arc.jumps', 'arc.jumpRange', 'railgun+arc.strokes'] },
    { id: 'railgun+arc.returnStroke', name: 'Return Stroke', text: 'The lightning runs the line out and back: each enemy in it takes the lightning {railgun+arc.strokes} times.', stats: ['railgun+arc.strokes'] },
    { id: 'railgun+arc.groundFault', name: 'Ground Fault', text: 'The lightning discharges into the ground at the last enemy pierced: {railgun+arc.groundBurst} of the shot\'s damage per linked enemy, to every enemy within {arc.jumpRange}.', stats: ['railgun+arc.groundBurst', 'arc.jumpRange'] },
  ],
  nodes: [
    pairLane('railgun+arc', 'Charged Slugs', 'charge', (r) => rk(`Charge per pierced enemy +${15 * r}%`, pct('arc.chargePerHit', 15 * r))),
    GROUND_FAULT,
    RETURN_STROKE,
    bar(GROUND_FAULT, 'ground-power', 'Ground Power', 'blast', (r) => rk(`Discharge +${2 * r}% per linked enemy`, add('railgun+arc.groundBurst', 2 * r))),
    bar(RETURN_STROKE, 'strong-current', 'Strong Current', 'overload', (r) => rk(`Linked enemies take +${8 * r}% of the slug`, add('arc.jumpShare', 8 * r))),
  ],
};

/* ---------- railgun+missile: Homing Slugs (the Missile mastery's re-targets: missile.redirects, missile.seekReach) ---------- */
const HUNTING = synergy('railgun+missile', 'hunting-slug', 'Hunting Slug', 'homing', 1.5, 'Crowds',
  rk('The slug pierces 5 more enemies and turns 10 more times, hunting through a crowd',
    add('railgun.pierce', 5), add('missile.redirects', 10), pct('damage', -15)),
  ['railgun+missile.hunt'], 'Damage -15%');
const RETURN_RUN = synergy('railgun+missile', 'return-run', 'Return Run', 'reload', 3.5, 'One big enemy',
  // Fire rate -30% until the guns of 12 December 2026: now damage, at the same worth (the band holds the rhythm).
  rk('At the end the slug flies its whole path back and hits everything on it again', mul('damage', 0.7)),
  ['railgun+missile.returnRun'], 'Damage -30%');

const MISSILE: PairDef = {
  id: 'railgun+missile', primary: 'railgun', secondary: 'missile',
  name: 'Homing Slugs',
  text: 'After each enemy it pierces, the slug turns toward the next one.',
  role: 'Pierces scattered enemies, not only enemies in a row.',
  bullets: [],
  gateway: {
    text: 'After each enemy it pierces, the slug turns once to the nearest enemy within 8',
    grants: ['railgun+missile.seek'],
  },
  stats: [
    { id: 'railgun+missile.returnDamage', label: 'Damage on the way back', unit: '%', base: 100, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'railgun+missile.seek', name: 'Homing Slugs', text: 'After piercing an enemy, the slug turns toward the nearest enemy it has not hit within {missile.seekReach}, up to {missile.redirects} times.', stats: ['missile.redirects', 'missile.seekReach'] },
    { id: 'railgun+missile.hunt', name: 'Hunting Slug', text: 'The slug hits up to {railgun.pierce} enemies and turns toward the next one after each, up to {missile.redirects} times in all.', stats: ['railgun.pierce', 'missile.redirects'] },
    { id: 'railgun+missile.returnRun', name: 'Return Run', text: 'At the end of its flight the slug turns around once and flies its whole path back, hitting everything on it again with {railgun+missile.returnDamage} of its damage.', stats: ['railgun+missile.returnDamage'] },
  ],
  nodes: [
    pairLane('railgun+missile', 'Homing Slugs', 'homing', (r) => rk(`The slug turns ${1 + r} times`, add('missile.redirects', r))),
    HUNTING,
    RETURN_RUN,
    bar(HUNTING, 'longer-hunt', 'Longer Hunt', 'homing', (r) => rk(`Hunting slug pierces +${enemies(r)}`, add('railgun.pierce', r))),
    bar(RETURN_RUN, 'heavy-return', 'Heavy Return', 'reload', (r) => rk(`Damage on the way back +${10 * r}%`, add('railgun+missile.returnDamage', 10 * r))),
  ],
};

/* ---------- railgun+gunner: Rapid Slugs (the Gunner mastery's wind-up: gunner.windUp, gunner.windTime, gunner.windHold) ----------
 * The Gunner on a slow gun adds salvos, not a faster stream (ENEMIES_BUILD.md "The six guns"): every attack is a
 * salvo of 2 slugs at half damage each down the same line, then the rails' normal pause; the wind-up makes the slugs
 * grow (it was fire rate, +25% at full wind-up: the same worth, rate x damage). Stitch Line keeps its bursts of 3
 * (a salvo of 3 at 30% each: it was fire rate x3 with slugs of x0.3, bursts of 3); Rail Gatling's +65% fire rate at
 * full wind-up is +65% slug damage at full wind-up. */
const STITCH = synergy('railgun+gunner', 'stitch-line', 'Stitch Line', 'split', 1.5, 'Crowds',
  // the guns of 12 December 2026: 3 slugs x 30% at the band's rate = the old fire rate x3 with slugs of x0.3
  rk('Salvos of 3 slugs (+1, x0.6: 30% each) fan out across a band; slugs pierce 3 more',
    add('railgun+gunner.burst', 1), mul('railgun+gunner.slugDamage', 0.6), add('railgun.pierce', 3)),
  ['railgun+gunner.stitch'], 'A lone enemy takes one slug of each salvo');
const RAIL_GATLING = synergy('railgun+gunner', 'rail-gatling', 'Rail Gatling', 'spin', 3.5, 'One big enemy',
  rk('The slugs grow to +65% damage over 4 s of firing', add('gunner.windUp', 40), add('railgun.pierce', -1)),
  [], 'Pierces 1 enemy fewer');

const GUNNER: PairDef = {
  id: 'railgun+gunner', primary: 'railgun', secondary: 'gunner',
  name: 'Rapid Slugs',
  text: 'The rails fire salvos of slugs that grow while they keep firing.',
  role: 'More slugs at once, harder on long waves.',
  bullets: [],
  gateway: {
    text: 'Salvos of 2 slugs at 50%; over 4 s of firing slugs grow +25%; a pause of over 1 s resets it',
    mods: [add('railgun+gunner.burst', 1), mul('railgun+gunner.slugDamage', 0.5)],
    grants: ['railgun+gunner.burst'],
  },
  stats: [
    // Ids kept from the bursts of before the guns of 12 December 2026 (a burst was 3 slugs from fire rate x3).
    { id: 'railgun+gunner.burst', label: 'Slugs per salvo', base: 1, integer: true, min: 1 },
    { id: 'railgun+gunner.slugDamage', label: 'Salvo slug damage', unit: '%', base: 100, min: 0 },
    { id: 'railgun+gunner.stitchBand', label: 'Stitch band width', digits: 1, base: 2.4, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'railgun+gunner.burst', name: 'Rapid Slugs', text: 'Every attack is a salvo of {railgun+gunner.burst} slugs down the same line, each with {railgun+gunner.slugDamage} of the damage, then the rails\' normal pause. While the rails keep firing, their slugs grow over {gunner.windTime} by up to +{gunner.windUp}; a pause longer than {gunner.windHold} resets it.', stats: ['railgun+gunner.burst', 'railgun+gunner.slugDamage', 'gunner.windUp', 'gunner.windTime', 'gunner.windHold'] },
    { id: 'railgun+gunner.stitch', name: 'Stitch Line', text: 'The slugs of a salvo step sideways, so one salvo covers a band {railgun+gunner.stitchBand} wide, and each slug hits up to {railgun.pierce} enemies.', stats: ['railgun+gunner.stitchBand', 'railgun.pierce'] },
  ],
  nodes: [
    pairLane('railgun+gunner', 'Rapid Slugs', 'rate', (r) => rk(`Slug growth at full wind-up +${6 * r}%`, add('gunner.windUp', 6 * r))),
    STITCH,
    RAIL_GATLING,
    bar(STITCH, 'deep-stitch', 'Deep Stitch', 'split', (r) => rk(`Slugs pierce +${enemies(r)}`, add('railgun.pierce', r))),
    bar(RAIL_GATLING, 'quick-wind-up', 'Quick Wind-Up', 'spin', (r) => rk(`Full wind-up ${r2(0.4 * r)} s sooner`, add('gunner.windTime', -r2(0.4 * r)))),
  ],
};

/* ---------- railgun+cannon: Explosive Slugs (the Cannon mastery's explosion: cannon.payload, cannon.radius) ---------- */
const ROLLING = synergy('railgun+cannon', 'rolling-charge', 'Rolling Charge', 'radius', 1.5, 'Crowds',
  // Fire rate -20% until the guns of 12 December 2026: now damage, at the same worth.
  rk('Each explosion along the line is 12% bigger and stronger than the one before', add('railgun+cannon.growth', 12), mul('damage', 0.8)),
  ['railgun+cannon.rolling'], 'Damage -20%');
const TERMINAL = synergy('railgun+cannon', 'terminal-charge', 'Terminal Charge', 'blast', 3.5, 'One big enemy',
  rk('One explosion in the last enemy hit: 100% of the slug, radius +4', add('railgun+cannon.terminal', 100), add('cannon.radius', 4)),
  ['railgun+cannon.terminal'], 'No explosions along the line', ['railgun+cannon.detonate']);

const CANNON: PairDef = {
  id: 'railgun+cannon', primary: 'railgun', secondary: 'cannon',
  name: 'Explosive Slugs',
  text: 'Every enemy a slug pierces explodes: the line becomes a row of explosions.',
  role: 'Hits the enemies beside the line, not only on it.',
  bullets: [],
  gateway: {
    text: 'Every enemy a slug pierces explodes: 20% of the slug\'s damage to enemies within 2',
    mods: [add('cannon.payload', -10), add('cannon.radius', -2)],
    grants: ['railgun+cannon.detonate'],
  },
  stats: [
    { id: 'railgun+cannon.terminal', label: 'Terminal explosion', unit: '%', base: 0, min: 0, conditional: true },
    { id: 'railgun+cannon.growth', label: 'Explosion growth per enemy', unit: '%', base: 0, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'railgun+cannon.detonate', name: 'Explosive Slugs', text: 'Every enemy the shot pierces explodes: {cannon.payload} of the shot\'s damage to every enemy within {cannon.radius}.', stats: ['cannon.payload', 'cannon.radius'] },
    { id: 'railgun+cannon.terminal', name: 'Terminal Charge', text: 'No explosions along the line: the slug comes to rest in the last enemy it pierces and explodes for {railgun+cannon.terminal} of its damage within {cannon.radius}.', stats: ['railgun+cannon.terminal', 'cannon.radius'] },
    { id: 'railgun+cannon.rolling', name: 'Rolling Charge', text: 'Each explosion along the line is {railgun+cannon.growth} bigger and stronger than the one before.', stats: ['railgun+cannon.growth'] },
  ],
  nodes: [
    pairLane('railgun+cannon', 'Explosive Slugs', 'blast', (r) => rk(`Explosion damage +${3 * r}% of the slug`, add('cannon.payload', 3 * r))),
    ROLLING,
    TERMINAL,
    bar(ROLLING, 'growing-blasts', 'Growing Blasts', 'radius', (r) => rk(`Each explosion +${2 * r}% on the last`, add('railgun+cannon.growth', 2 * r))),
    bar(TERMINAL, 'bigger-charge', 'Bigger Charge', 'blast', (r) => rk(`Last explosion +${12 * r}% of the slug`, add('railgun+cannon.terminal', 12 * r))),
  ],
};

/* ---------- railgun+beam: Lock-on Slugs (the Beam mastery's Lock: beam.lockTime, beam.lockPower) ---------- */
const HELD = synergy('railgun+beam', 'held-line', 'Held Line', 'beam', 1.5, 'Crowds',
  // Fire rate -30% until the guns of 12 December 2026: now damage, at the same worth.
  rk('Each rail holds a beam on its line for 0.6 s: 100% of the slug\'s damage per second', add('railgun+beam.holdDamage', 100), mul('damage', 0.7)),
  ['railgun+beam.held'], 'Damage -30%');
const FOCAL_POINT = synergy('railgun+beam', 'focal-point', 'Focal Point', 'lock', 3.5, 'One big enemy',
  rk('Every slug aims through the same lead enemy until it dies; Lock strength +60%', add('beam.lockPower', 60), pct('range', -15)),
  ['railgun+beam.focalPoint'], 'Range -15%');

const BEAM: PairDef = {
  id: 'railgun+beam', primary: 'railgun', secondary: 'beam',
  name: 'Lock-on Slugs',
  text: 'Every enemy a slug pierces gains Lock; a fully Locked enemy takes more from this tower.',
  role: 'Ramps up on enemies that stay in the line.',
  bullets: [],
  gateway: {
    text: 'Each pierce adds 1 s of Lock (full at 4 s); a fully Locked enemy takes +30% from this tower',
    grants: ['railgun+beam.focus'],
  },
  stats: [
    { id: 'railgun+beam.lockDamage', label: 'Damage taken at full Lock', unit: '%', base: 30, min: 0, conditional: true },
    { id: 'railgun+beam.lockFade', label: 'Lock fades after', unit: 's', digits: 1, base: 3, min: 0, conditional: true },
    { id: 'railgun+beam.holdDamage', label: 'Held line damage', unit: '%', base: 0, min: 0, conditional: true },
    { id: 'railgun+beam.lockPerPierce', label: 'Lock per pierce', unit: 's', digits: 1, base: 1, min: 0, conditional: true },
    { id: 'railgun+beam.holdTime', label: 'Held line duration', unit: 's', digits: 1, base: 0.6, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'railgun+beam.focus', name: 'Lock-on Slugs', text: 'Each enemy a shot pierces gains {railgun+beam.lockPerPierce} of Lock; at {beam.lockTime} it is fully Locked and takes +{railgun+beam.lockDamage} damage from this tower, scaled by Lock strength ({beam.lockPower}). Lock fades {railgun+beam.lockFade} after the last pierce.', stats: ['railgun+beam.lockPerPierce', 'railgun+beam.lockDamage', 'railgun+beam.lockFade', 'beam.lockTime', 'beam.lockPower'] },
    { id: 'railgun+beam.held', name: 'Held Line', text: 'After each shot the rails hold a beam on the same line for {railgun+beam.holdTime}, dealing {railgun+beam.holdDamage} of the shot\'s damage per second to everything on it and adding Lock (full at {beam.lockTime}).', stats: ['railgun+beam.holdDamage', 'railgun+beam.holdTime', 'beam.lockTime'] },
    { id: 'railgun+beam.focalPoint', name: 'Focal Point', text: 'Every shot is aimed through the same lead enemy until it dies.', stats: [] },
  ],
  nodes: [
    pairLane('railgun+beam', 'Lock-on Slugs', 'lock', (r) => rk(`Full Lock: +${30 + 6 * r}% damage taken`, add('railgun+beam.lockDamage', 6 * r))),
    HELD,
    FOCAL_POINT,
    bar(HELD, 'hotter-line', 'Hotter Line', 'beam', (r) => rk(`Held beam +${20 * r}% of the slug a second`, add('railgun+beam.holdDamage', 20 * r))),
    bar(FOCAL_POINT, 'strong-lock', 'Strong Lock', 'lock', (r) => rk(`Lock strength +${10 * r}%`, add('beam.lockPower', 10 * r))),
  ],
};


/* ---------- railgun+plasma: Plasma Slugs (Plasma's lent field: plasma.lendShare, plasma.lendRadius, plasma.lendTime,
 * plasma.lendShield) ----------
 * concept/docs/next/PLASMA_PREVIEW.md section 4: "The slug is sheathed in plasma: it hits shields at full damage
 * instead of half, and every enemy it pierces is left standing in a small field." The gateway, the lane and both
 * synergies carry the proposal's numbers: shields x1 instead of x0.5, a field of 20% of the slug a second for 1.5 s
 * at every enemy pierced (the lent field: radius 2, x2.5 against shields; plasma.lendShare 30 -> 20), the lane +4% a
 * step; Plasma Wake 40% a second along the whole line for 2 s; Disruptor Slug shields x2 and a broken shield down 4 s.
 * The fields are lent fields (mechanics/plasma/shared.ts lendField): the stacking rule, the second weapon's damage.
 * DERIVED, NOT MEASURED (the proposal names no trade-off and no bar): Plasma Wake's trade-off, damage x0.7, is Held
 * Line's (the other line kept lit after the slug: 100% a second for 0.6 s, damage x0.7; the wake is 40% a second for
 * 2 s); Disruptor Slug's, one pierce fewer, is Return Stroke's and Rail Gatling's (the one-big-enemy synergies of
 * this gun). The bars add a fifth of the synergy's number a step, as Hotter Line (+20 on 100) and Ground Power (+2
 * on 10): the wake +8% a step on 40, the shield kept down +0.8 s a step on 4 s. */
const PLASMA_WAKE = synergy('railgun+plasma', 'plasma-wake', 'Plasma Wake', 'radius', 1.5, 'Crowds',
  rk('The slug\'s whole line stays filled with plasma for 2 s: 40% of the slug a second to all on it',
    add('railgun+plasma.wake', 40), mul('damage', 0.7)),
  ['railgun+plasma.wake'], 'Damage -30%');
const DISRUPTOR_SLUG = synergy('railgun+plasma', 'disruptor-slug', 'Disruptor Slug', 'shield', 3.5, 'One big enemy',
  rk('Shields take x2 from slugs, and a shield a slug breaks stays down 4 s',
    mul('shieldMult', 2), add('railgun+plasma.disrupt', 4), add('railgun.pierce', -1)),
  ['railgun+plasma.disruptor'], 'Pierces 1 enemy fewer');

const PLASMA_SLUGS: PairDef = {
  id: 'railgun+plasma', primary: 'railgun', secondary: 'plasma',
  name: 'Plasma Slugs',
  text: 'The slug is sheathed in plasma: it hits shields at full damage instead of half, and every enemy it pierces is left standing in a small field.',
  role: 'Mends the half damage to shields; leaves plasma along the line.',
  bullets: [],
  gateway: {
    text: 'Shields x1, not x0.5; pierced enemies stand in fields: 20% of the slug a second, 1.5 s',
    mods: [add('shieldMult', 0.5), add('plasma.lendShare', -10)],
    grants: ['railgun+plasma.sheath'],
  },
  stats: [
    { id: 'railgun+plasma.wake', label: 'Plasma wake damage a second', unit: '%', base: 0, min: 0, conditional: true },
    { id: 'railgun+plasma.wakeTime', label: 'Plasma wake duration', unit: 's', digits: 1, base: 2, min: 0, conditional: true },
    { id: 'railgun+plasma.disrupt', label: 'Broken shield kept down', unit: 's', digits: 1, base: 0, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'railgun+plasma.sheath', name: 'Plasma Slugs', text: 'Slugs deal {shieldMult} damage to shields. Every enemy a slug pierces is left standing in a plasma field of radius {plasma.lendRadius} for {plasma.lendTime}: every enemy in it takes {plasma.lendShare} of the slug a second, {plasma.lendShield} against shields whatever the tower\'s own.', stats: ['shieldMult', 'plasma.lendRadius', 'plasma.lendTime', 'plasma.lendShare', 'plasma.lendShield'] },
    { id: 'railgun+plasma.wake', name: 'Plasma Wake', text: 'The slug\'s whole line, from the tower to the end of its range, stays filled with plasma for {railgun+plasma.wakeTime}: every enemy on it takes {railgun+plasma.wake} of the slug a second, {plasma.lendShield} against shields.', stats: ['railgun+plasma.wake', 'railgun+plasma.wakeTime', 'plasma.lendShield'] },
    { id: 'railgun+plasma.disruptor', name: 'Disruptor Slug', text: 'Slugs deal {shieldMult} damage to shields, and a shield a slug breaks stays down {railgun+plasma.disrupt}: it is Disrupted and cannot regrow, whoever hits it next.', stats: ['shieldMult', 'railgun+plasma.disrupt'] },
  ],
  nodes: [
    pairLane('railgun+plasma', 'Plasma Slugs', 'radius', (r) => rk(`Pierced fields +${4 * r}% of the slug`, add('plasma.lendShare', 4 * r))),
    PLASMA_WAKE,
    DISRUPTOR_SLUG,
    bar(PLASMA_WAKE, 'hot-wake', 'Hot Wake', 'radius', (r) => rk(`Plasma wake +${8 * r}% of the slug`, add('railgun+plasma.wake', 8 * r))),
    bar(DISRUPTOR_SLUG, 'deep-disruption', 'Deep Disruption', 'shield', (r) => rk(`Broken shields stay down +${r2(0.8 * r)} s`, add('railgun+plasma.disrupt', r2(0.8 * r)))),
  ],
};

export const PAIRS: PairDef[] = [ARC, MISSILE, GUNNER, CANNON, BEAM, PLASMA_SLUGS];
