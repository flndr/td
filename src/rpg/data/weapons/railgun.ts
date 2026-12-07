// Railgun: primary tree, secondary tree and the five pairings in which it is the PRIMARY weapon.
// Shape: concept/docs/TOWER_RPG_LANES.md (four lanes, three forms at level 12 with three upgrades each, a second
// weapon with one lane, two synergies with one bar each). Numbers of the lanes and bars are placeholders until the
// lead's balance pass; the forms and synergies keep their round-2 numbers.
//
// Identity: one hard-hitting slug per shot that PIERCES enemies along a straight line and ignores part of their
// armour. 160 damage x 2.5 shots per second = 400 direct DPS on one target (Gunner: 480), paid back by every enemy
// behind it. Spread on the Railgun: each slug pierces more enemies and loses less damage per enemy.
// The forms: Hypervelocity (a fast, instant line through a crowd), Mass Driver (one enormous slug that ignores all
// armour and grows along the line), Multi-Rail (three rails that cross at the target).
//
// Caps the fight needs: railgun.armorPen and railgun.armorIgnore at 100; the core caps the enemies one slug pierces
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

const PRIMARY_STATS: StatDef[] = [
  { id: 'railgun.armorPen', label: 'Armour ignored', unit: '%', min: 0, max: 100 },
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
    ranks: [rk('Piercing slugs: 160 damage, 2.5 shots per second, range 16; each hits 3 enemies in a line')],
    grants: ['railgun.pierce'],
  },

  /* ---------- lanes ---------- */
  lane('speed', 'Speed', 'rate', 1, (r) => rk(`Fire rate +${10 * r}%`, pct('rate', 10 * r))),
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
    id: HYPER, kind: 'keystone', name: 'Hypervelocity', glyph: 'speed', path: 'velocity', col: 1, row: 2,
    ranks: [rk('Instant slugs: fire rate +250%, range +25%, 10 more enemies hit, no loss per enemy',
      add('railgun.pierce', 10), mul('railgun.falloff', 0), pct('rate', 250), pct('range', 25), pct('damage', -50))],
    cost: [3], requires: [{ level: RULES.keystoneLevel }], exclusive: `${P}/spec`, best: 'Crowds',
    grants: ['railgun.hypervelocity'],
    tradeoff: 'Damage -50%',
  },
  {
    id: MASS, kind: 'keystone', name: 'Mass Driver', glyph: 'ammo', path: 'mass', col: 3, row: 2,
    ranks: [rk('One huge slug: damage x7, ignores all armour, +15% damage for each enemy it pierces',
      mul('damage', 7), add('railgun.armorPen', 100), mul('railgun.falloff', 0), add('railgun.momentum', 15), mul('rate', 0.45))],
    cost: [3], requires: [{ level: RULES.keystoneLevel }], exclusive: `${P}/spec`, best: 'Armour',
    grants: ['railgun.massDriver'],
    tradeoff: 'Fire rate -55%',
  },
  {
    id: MULTI, kind: 'keystone', name: 'Multi-Rail', glyph: 'multi', path: 'multi', col: 5, row: 2,
    ranks: [rk('3 rails cross at the target: it takes all 3, enemies before and behind it one each',
      add('railgun.lines', 2), add('railgun.volley', 3), add('railgun.pierce', -1))],
    cost: [3], requires: [{ level: RULES.keystoneLevel }], exclusive: `${P}/spec`, best: 'Bosses',
    grants: ['railgun.multiRail'],
    tradeoff: 'Each rail pierces 1 enemy fewer',
  },

  /* ---------- Hypervelocity upgrades ---------- */
  // Overpenetration: its old extra enemies and lower loss do nothing on Hypervelocity (at the core's pierce limit, no
  // loss): it now pierces armour, which the form's light slugs need most.
  upgrade('overpenetration', HYPER, 'velocity', 'Overpenetration', 'pierce', 0.5,
    (r) => rk(`Armour ignored +${15 * r}%`, add('railgun.armorPen', 15 * r))),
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
  line: 'Slugs that pierce a line of enemies. It grows into a crowd-clearing Hypervelocity, an armour-breaking Mass Driver or a boss-hunting Multi-Rail.',
  delivery: 'pierce',
  directDps: { formula: 'shots', times: ['railgun.volley'], note: 'Damage x fire rate on the target. With Multi-Rail all rails cross there, so it counts every rail ("All rails on the target"). Pierced enemies and the pairings are shown apart.' },
  // 160 x 2.5/s = 400 direct DPS on one target: below the Gunner's 480, paid back by every enemy behind it.
  base: { damage: 160, rate: 2.5, range: 16, crit: 5, critMult: 2, 'railgun.armorPen': 30, 'railgun.pierce': 3, 'railgun.falloff': 20, 'railgun.lines': 1 },
  stats: PRIMARY_STATS,
  mechanics: [
    { id: 'railgun.pierce', name: 'Piercing Slug', text: 'Shots hit up to {railgun.pierce} enemies in a line, losing {railgun.falloff}% and gaining {railgun.momentum} damage per enemy pierced, and ignore {railgun.armorPen}% of armour.', stats: ['railgun.pierce', 'railgun.falloff', 'railgun.momentum', 'railgun.armorPen'] },
    { id: 'railgun.lineAim', name: 'Lead Solution', text: 'Each shot is aimed along the line that crosses the most enemies in range.', stats: [] },
    { id: 'railgun.wake', name: 'Sonic Wake', text: 'Enemies a shot pierces are slowed by {railgun.wakeSlow}% for {railgun.wakeTime} s.', stats: ['railgun.wakeSlow', 'railgun.wakeTime'] },
    { id: 'railgun.knockback', name: 'Momentum', text: 'Enemies a shot pierces are pushed back {railgun.knockback}.', stats: ['railgun.knockback'] },
    { id: 'railgun.stagger', name: 'Impact Stun', text: 'The first enemy each shot hits is stunned for {railgun.stagger} s.', stats: ['railgun.stagger'] },
    { id: 'railgun.splay', name: 'Wide Gauge', text: 'Side rails hit {railgun.sidePierce} more enemies than the main rail.', stats: ['railgun.sidePierce'] },
    { id: 'railgun.lattice', name: 'Lattice', text: 'An enemy hit by two or more rails of the same shot (the target, where the rails cross) takes {railgun.latticeBonus}% more damage from each.', stats: ['railgun.latticeBonus'] },
    { id: 'railgun.hypervelocity', name: 'Hypervelocity', text: 'Shots arrive instantly and lose no damage along the line: up to {railgun.pierce} enemies take the full hit.', stats: ['railgun.pierce'] },
    { id: 'railgun.massDriver', name: 'Mass Driver', text: 'One enormous slug that ignores all armour and gains {railgun.momentum}% damage for each enemy it pierces.', stats: ['railgun.momentum', 'railgun.pierce'] },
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
  rk('At the end the slug flies its whole path back and hits everything on it again', pct('rate', -30)),
  ['railgun+missile.returnRun'], 'Fire rate -30%');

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

/* ---------- railgun+gunner: Rapid Slugs (the Gunner mastery's wind-up: gunner.windUp, gunner.windTime) ---------- */
const STITCH = synergy('railgun+gunner', 'stitch-line', 'Stitch Line', 'split', 1.5, 'Crowds',
  rk('Bursts of 3 slugs (fire rate x3) fan out across a band; each slug pierces 3 more enemies',
    mul('rate', 3), mul('damage', 0.3), add('railgun.pierce', 3)),
  ['railgun+gunner.burst', 'railgun+gunner.stitch'], 'Damage per slug x0.3');
const RAIL_GATLING = synergy('railgun+gunner', 'rail-gatling', 'Rail Gatling', 'spin', 3.5, 'One big enemy',
  rk('The wind-up climbs to +65% fire rate over 4 s of firing', add('gunner.windUp', 40), add('railgun.pierce', -1)),
  ['gunner.windUp'], 'Pierces 1 enemy fewer');

const GUNNER: PairDef = {
  id: 'railgun+gunner', primary: 'railgun', secondary: 'gunner',
  name: 'Rapid Slugs',
  text: 'The longer the rails fire without a pause, the faster they fire.',
  role: 'Steady pressure on long waves.',
  bullets: [],
  gateway: {
    text: 'The rails wind up: fire rate climbs to +25% over 4 s of firing without a pause',
    grants: ['gunner.windUp'],
  },
  stats: [
    { id: 'railgun+gunner.burst', label: 'Slugs per burst', base: 3, integer: true, min: 1, conditional: true },
    { id: 'railgun+gunner.stitchBand', label: 'Stitch band width', digits: 1, base: 2.4, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'railgun+gunner.burst', name: 'Rail Burst', text: 'Each shot is a burst of {railgun+gunner.burst} lighter slugs down the same line.', stats: ['railgun+gunner.burst'] },
    { id: 'railgun+gunner.stitch', name: 'Stitch Line', text: 'The slugs of a burst step sideways, so one burst covers a band {railgun+gunner.stitchBand} wide, and each slug hits up to {railgun.pierce} enemies.', stats: ['railgun+gunner.stitchBand', 'railgun.pierce'] },
  ],
  nodes: [
    pairLane('railgun+gunner', 'Rapid Slugs', 'rate', (r) => rk(`Full wind-up: fire rate +${25 + 6 * r}%`, add('gunner.windUp', 6 * r))),
    STITCH,
    RAIL_GATLING,
    bar(STITCH, 'deep-stitch', 'Deep Stitch', 'split', (r) => rk(`Slugs pierce +${enemies(r)}`, add('railgun.pierce', r))),
    bar(RAIL_GATLING, 'quick-wind-up', 'Quick Wind-Up', 'spin', (r) => rk(`Full wind-up ${r2(0.4 * r)} s sooner`, add('gunner.windTime', -r2(0.4 * r)))),
  ],
};

/* ---------- railgun+cannon: Explosive Slugs (the Cannon mastery's explosion: cannon.payload, cannon.radius) ---------- */
const ROLLING = synergy('railgun+cannon', 'rolling-charge', 'Rolling Charge', 'radius', 1.5, 'Crowds',
  rk('Each explosion along the line is 12% bigger and stronger than the one before', add('railgun+cannon.growth', 12), pct('rate', -20)),
  ['railgun+cannon.rolling'], 'Fire rate -20%');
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
  rk('Each rail holds a beam on its line for 0.6 s: 100% of the slug\'s damage per second', add('railgun+beam.holdDamage', 100), pct('rate', -30)),
  ['railgun+beam.held'], 'Fire rate -30%');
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

export const PAIRS: PairDef[] = [ARC, MISSILE, GUNNER, CANNON, BEAM];
