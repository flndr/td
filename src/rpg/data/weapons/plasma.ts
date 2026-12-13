// Plasma: primary tree, secondary tree and the six pairings in which it is the PRIMARY weapon.
// The design: concept/docs/next/PLASMA_PREVIEW.md and its data concept/docs/next/data/plasma.json (the owner's yes of
// 13 December 2026, concept/docs/next/PLASMA_BUILD.md). The numbers go in as the proposal writes them; nobody tunes.
// Shape: concept/docs/TOWER_RPG_LANES.md (four lanes, three forms at level 12 with three upgrades each, a second
// weapon with one lane, two synergies with one bar each).
//
// Plasma fires medium shots of energy that fly straight to where the target will be (the core's 'projectile'
// delivery leads its target; plasma.shot sets the flight speed): 240 damage, 1.6 a second, range 3.5 tiles, the
// Cannon's 384 a second on one target. Shields take x2.5 (shieldMult; a tower's total stays between 0.5 and 3), and
// a shot that breaks a shield leaves the enemy Disrupted: its shield cannot regrow for plasma.disrupt seconds,
// whoever hits it next (the core's shield rule reads EnemyView.disrupted). Its rhythm band is 1.6 to 2.4 shots a
// second (the gap between the Cannon and the Arc); its Speed lane is half fire rate, half damage (a slow gun).
// Spread on Plasma: each attack leaves a plasma field under its target (a zone, cause 'zone': it ignores armour like
// all lasting damage). A tower's fields do not add up on one enemy: the strongest counts, from at most two towers
// at once (the limit the elements' ground zones use).
// Its three forms:
// - Plasma Lance: SHIELDS AND BOSSES. One heavy, slow shot (x4.6, 0.9 a second), shields x3, kept down 4 s.
// - Plasma Field: CROWDS AND HIDDEN ENEMIES. A lobbed orb that splashes into a field of 0.75 tile radius for 3 s.
// - Plasma Storm: CROWDS AT CLOSE RANGE. A fan of five small shots, each with a small blast.
// As a second weapon it adds "Plasma": hits leave small fields of plasma that hurt shields hardest.
import type { MechanicDef, NodeDef, PairDef, RankDef, StatDef, WeaponDef } from '../../contract';
import { paid } from '../pairstep';
import { RULES } from '../rules';

const FORM_LEVEL = RULES.keystoneLevel;
const SYNERGY_LEVEL = RULES.hybridKeystoneLevel;

/** Ranks 1..n, each with its whole effect. */
const ranks = (n: number, f: (r: number) => RankDef): RankDef[] => Array.from({ length: n }, (_, i) => f(i + 1));
const ones = (n: number): number[] => Array.from({ length: n }, () => 1);
/** Rounds away float noise (0.1 x 3). */
const r2 = (v: number): number => Math.round(v * 100) / 100;

/* =====================================================================================================
 * The weapon's own stats and mechanics (tree p:plasma)
 * ===================================================================================================== */

const STATS: StatDef[] = [
  // Range units a second, like Range (4 to a tile) and the Missile's own speed (no unit printed, as missile.speed):
  // 28 is 7 tiles a second (a missile flies 4, a bullet 30 tiles a second).
  { id: 'plasma.speed', label: 'Shot speed', min: 1 },
  { id: 'plasma.disrupt', label: 'Shield kept down', unit: 's', digits: 1, min: 0, conditional: true },
  // Spread: a field under the target, its damage a second as a share of the shot that made it.
  { id: 'plasma.fieldDamage', label: 'Field damage a second', unit: '%', base: 0, min: 0, conditional: true },
  { id: 'plasma.fieldRadius', label: 'Field radius', digits: 1, base: 2, min: 0, conditional: true },
  { id: 'plasma.fieldTime', label: 'Field duration', unit: 's', digits: 1, base: 1.5, min: 0, conditional: true },
  // Plasma Storm.
  { id: 'plasma.fan', label: 'Shots per fan', base: 1, integer: true, min: 1, conditional: true },
  { id: 'plasma.fanAngle', label: 'Fan width', unit: 'degrees', base: 0, min: 0, conditional: true },
  { id: 'plasma.blast', label: 'Blast damage', unit: '%', base: 0, min: 0, conditional: true },
  { id: 'plasma.blastRadius', label: 'Blast radius', digits: 1, base: 0, min: 0, conditional: true },
  // Plasma Lance upgrades.
  { id: 'plasma.melt', label: 'Armour stripped', unit: '%', base: 0, min: 0, max: 100, conditional: true },
  { id: 'plasma.meltTime', label: 'Armour strip time', unit: 's', digits: 1, base: 4, min: 0, conditional: true },
  { id: 'plasma.shieldBlast', label: 'Shield blast', unit: '%', base: 0, min: 0, conditional: true },
  // 1 tile.
  { id: 'plasma.shieldBlastRadius', label: 'Shield blast radius', digits: 1, base: 4, min: 0, conditional: true },
  // Plasma Field upgrade.
  { id: 'plasma.cling', label: 'Plasma clinging after a field', unit: 's', digits: 1, base: 0, min: 0, conditional: true },
];

const MECHANICS: MechanicDef[] = [
  { id: 'plasma.shot', name: 'Plasma Shot',
    text: 'Shots fly at a shot speed of {plasma.speed} to where the target will be and strike only it; shields take {shieldMult} damage from them. A shot that breaks a shield leaves the enemy Disrupted: its shield cannot regrow for {plasma.disrupt}, whoever hits it next.',
    stats: ['plasma.speed', 'shieldMult', 'plasma.disrupt'] },
  { id: 'plasma.field', name: 'Plasma Field',
    text: 'Each attack leaves a field of plasma of radius {plasma.fieldRadius} under its target for {plasma.fieldTime}: every enemy in it takes {plasma.fieldDamage} of the shot\'s damage a second. A tower\'s fields do not add up on one enemy: the strongest counts, from at most two towers at once.',
    stats: ['plasma.fieldDamage', 'plasma.fieldRadius', 'plasma.fieldTime'] },
  { id: 'plasma.lance', name: 'Plasma Lance',
    text: 'One heavy shot at a time, slower in flight (shot speed {plasma.speed}); shields take {shieldMult}, and a shield it breaks stays down {plasma.disrupt}.',
    stats: ['plasma.speed', 'shieldMult', 'plasma.disrupt'] },
  { id: 'plasma.orb', name: 'Plasma Orb',
    text: 'The gun lobs a slow orb (shot speed {plasma.speed}) to where the target will be; it hits the enemy it lands on and splashes into a field where it lands, even if its target has hidden or died.',
    stats: ['plasma.speed'] },
  { id: 'plasma.fanShot', name: 'Plasma Fan',
    text: 'Every attack is a fan of {plasma.fan} shots spread over {plasma.fanAngle}; each strikes the first enemy in its way and blasts the enemies within {plasma.blastRadius} of it for {plasma.blast} of its damage.',
    stats: ['plasma.fan', 'plasma.fanAngle', 'plasma.blast', 'plasma.blastRadius'] },
  { id: 'plasma.melt', name: 'Melting Point',
    text: 'Lance shots strip {plasma.melt} of their target\'s armour for {plasma.meltTime}, against every tower.',
    stats: ['plasma.melt', 'plasma.meltTime'] },
  { id: 'plasma.shieldBlast', name: 'Shield Blast',
    text: 'A shield the lance breaks blasts: {plasma.shieldBlast} of the full shield\'s size to every other enemy within {plasma.shieldBlastRadius}.',
    stats: ['plasma.shieldBlast', 'plasma.shieldBlastRadius'] },
  { id: 'plasma.cling', name: 'Clinging Plasma',
    text: 'Enemies that leave a field keep taking its damage for {plasma.cling}.',
    stats: ['plasma.cling'] },
];

/* =====================================================================================================
 * Primary tree p:plasma: root, four lanes (row 1), three forms (row 2), three upgrades per form (row 3).
 * ===================================================================================================== */

const ROOT = 'p:plasma/root';
const LANCE = 'p:plasma/lance';
const FIELD = 'p:plasma/field';
const STORM = 'p:plasma/storm';

/** A lane: 10 steps of 1 point, open from the start. */
const lane = (l: NonNullable<NodeDef['lane']>, name: string, glyph: NodeDef['glyph'], col: number, step: (r: number) => RankDef): NodeDef => ({
  id: `p:plasma/${l}`, kind: 'attribute', role: 'lane', lane: l, name, glyph, col, row: 1,
  ranks: ranks(10, step), cost: ones(10), requires: [{ node: ROOT }],
});
/** An upgrade of a form: 3 ranks of 1 point, open once the form is owned. */
const upgrade = (id: string, form: string, path: string, name: string, glyph: NodeDef['glyph'], col: number, step: (r: number) => RankDef, grants?: string[]): NodeDef => ({
  id: `p:plasma/${id}`, kind: grants ? 'mechanic' : 'attribute', role: 'upgrade', path, name, glyph, col, row: 3,
  ranks: ranks(3, step), cost: ones(3), requires: [{ node: form }], ...(grants ? { grants } : {}),
});

const PRIMARY: NodeDef[] = [
  {
    id: ROOT, kind: 'mechanic', name: 'Plasma Projector', glyph: 'plasma', col: 2.5, row: 0,
    ranks: [{ text: 'Plasma shots: 240 damage, 1.6 a second, range 14; shields take x2.5, and a shield they break stays down 2 s' }],
    cost: [1], grants: ['plasma.shot'],
  },

  /* ---------- lanes ---------- */
  // A slow gun: half fire rate, half damage per shot; full Speed takes 1.6 to 2.4, the band's top.
  lane('speed', 'Speed', 'rate', 1, (r) => ({ text: `Fire rate +${5 * r}%, damage +${5 * r}%`, mods: [{ stat: 'rate', op: 'pct', value: 5 * r }, { stat: 'damage', op: 'pct', value: 5 * r }] })),
  lane('power', 'Power', 'damage', 2, (r) => ({ text: `Damage +${14 * r}%`, mods: [{ stat: 'damage', op: 'pct', value: 14 * r }] })),
  lane('reach', 'Reach', 'range', 3, (r) => ({ text: `Range +${4 * r}%`, mods: [{ stat: 'range', op: 'pct', value: 4 * r }] })),
  // Spread: each attack leaves a plasma field under its target; the first step switches it on. On the Plasma Field
  // form the same steps make the big fields hotter (the form adds 80 to the same stat).
  { ...lane('spread', 'Spread', 'radius', 4, (r) => ({
    text: r === 1 ? 'Shots leave a plasma field: 5% of the shot a second' : `Plasma field: ${5 * r}% of the shot a second`,
    mods: [{ stat: 'plasma.fieldDamage', op: 'add', value: 5 * r }],
  })), grants: ['plasma.field'] },

  /* ---------- forms: cost 3, level 12, nothing else; each works on a tower that bought nothing else ---------- */
  {
    // 0.9 shots a second (x0.5625), 1,104 a shot (x4.6), 994 a second on one target; range 4.4 tiles; shields x3
    // (2.5 + 0.5, the cap) and Disrupted 4 s; shot speed 5 tiles a second (x0.71). Its own band 0.9 to 1.35.
    id: LANCE, kind: 'keystone', name: 'Plasma Lance', glyph: 'focus', path: 'heavy', col: 1, row: 2,
    ranks: [{
      text: 'One heavy shot: damage x4.6, 0.9 shots a second, range +25%; shields take x3 and stay down 4 s',
      mods: [
        { stat: 'damage', op: 'mul', value: 4.6 }, { stat: 'rate', op: 'mul', value: 0.5625 },
        { stat: 'range', op: 'pct', value: 25 }, { stat: 'shieldMult', op: 'add', value: 0.5 },
        { stat: 'plasma.disrupt', op: 'add', value: 2 }, { stat: 'plasma.speed', op: 'mul', value: 0.71 },
      ],
    }],
    band: { min: 0.9, max: 1.35 },
    cost: [3], requires: [{ level: FORM_LEVEL }], exclusive: 'p:plasma/spec', best: 'Shields, bosses',
    grants: ['plasma.lance'],
    tradeoff: '0.9 shots a second; shot speed -29%',
  },
  {
    // 0.6 orbs a second (x0.375), 360 on the enemy the orb lands on (x1.5); a field of 0.75 tile radius (x1.5) for
    // 3 s (+1.5 s) at 80% of the shot a second (288 a second); orb 3 tiles a second (x0.43), lobbed; range 4 tiles
    // (+15%). Its own band 0.6 to 0.9.
    id: FIELD, kind: 'keystone', name: 'Plasma Field', glyph: 'radius', path: 'containment', col: 3, row: 2,
    ranks: [{
      text: 'Lobs a slow orb that splashes into a field of radius 3 for 3 s: 80% of the shot a second to all in it; damage x1.5',
      mods: [
        { stat: 'rate', op: 'mul', value: 0.375 }, { stat: 'damage', op: 'mul', value: 1.5 },
        { stat: 'plasma.fieldDamage', op: 'add', value: 80 }, { stat: 'plasma.fieldRadius', op: 'mul', value: 1.5 },
        { stat: 'plasma.fieldTime', op: 'add', value: 1.5 }, { stat: 'plasma.speed', op: 'mul', value: 0.43 },
        { stat: 'range', op: 'pct', value: 15 },
      ],
    }],
    band: { min: 0.6, max: 0.9 },
    cost: [3], requires: [{ level: FORM_LEVEL }], exclusive: 'p:plasma/spec', best: 'Crowds, hidden enemies',
    grants: ['plasma.orb', 'plasma.field'],
    tradeoff: '0.6 orbs a second, 57% slower in flight; range +15%',
  },
  {
    // 1.6 fans a second (the gun's band): 5 shots (+4), 40 degrees wide, 108 a shot (x0.45), each blasting 40%
    // within 1.6 (0.4 tile); range 2.6 tiles (x0.75); shot speed 9 tiles a second (x1.3). No band of its own.
    id: STORM, kind: 'keystone', name: 'Plasma Storm', glyph: 'multi', path: 'flurry', col: 5, row: 2,
    ranks: [{
      text: 'A fan of 5 small shots, 40 degrees wide: each 108 damage, blasting 40% within 1.6; shot speed +30%',
      mods: [
        { stat: 'plasma.fan', op: 'add', value: 4 }, { stat: 'plasma.fanAngle', op: 'add', value: 40 },
        { stat: 'damage', op: 'mul', value: 0.45 }, { stat: 'plasma.blast', op: 'add', value: 40 },
        { stat: 'plasma.blastRadius', op: 'add', value: 1.6 }, { stat: 'range', op: 'mul', value: 0.75 },
        { stat: 'plasma.speed', op: 'mul', value: 1.3 },
      ],
    }],
    cost: [3], requires: [{ level: FORM_LEVEL }], exclusive: 'p:plasma/spec', best: 'Crowds',
    grants: ['plasma.fanShot'],
    tradeoff: 'Range -25%; damage per shot -55%',
  },

  /* ---------- Plasma Lance upgrades ---------- */
  upgrade('long-disruption', LANCE, 'heavy', 'Long Disruption', 'duration', 0.5,
    (r) => ({ text: `Shields stay down +${r} s`, mods: [{ stat: 'plasma.disrupt', op: 'add', value: r }] })),
  upgrade('melting-point', LANCE, 'heavy', 'Melting Point', 'armor', 1,
    (r) => ({ text: `Strips ${10 * r}% armour for 4 s`, mods: [{ stat: 'plasma.melt', op: 'add', value: 10 * r }] }), ['plasma.melt']),
  upgrade('shield-blast', LANCE, 'heavy', 'Shield Blast', 'blast', 1.5,
    (r) => ({ text: `Shield blast ${25 * r}% of the shield`, mods: [{ stat: 'plasma.shieldBlast', op: 'add', value: 25 * r }] }), ['plasma.shieldBlast']),

  /* ---------- Plasma Field upgrades ---------- */
  upgrade('wide-field', FIELD, 'containment', 'Wide Field', 'radius', 2.5,
    (r) => ({ text: `Field radius +${10 * r}%`, mods: [{ stat: 'plasma.fieldRadius', op: 'pct', value: 10 * r }] })),
  upgrade('long-field', FIELD, 'containment', 'Long Field', 'duration', 3,
    (r) => ({ text: `Fields last +${r2(0.5 * r)} s`, mods: [{ stat: 'plasma.fieldTime', op: 'add', value: r2(0.5 * r) }] })),
  upgrade('clinging-plasma', FIELD, 'containment', 'Clinging Plasma', 'burn', 3.5,
    (r) => ({ text: `Clings ${r2(0.5 * r)} s`, mods: [{ stat: 'plasma.cling', op: 'add', value: r2(0.5 * r) }] }), ['plasma.cling']),

  /* ---------- Plasma Storm upgrades ---------- */
  upgrade('wider-fan', STORM, 'flurry', 'Wider Fan', 'multi', 4.5,
    (r) => ({ text: `Fan +${r} ${r > 1 ? 'shots' : 'shot'} (${5 + r})`, mods: [{ stat: 'plasma.fan', op: 'add', value: r }] })),
  upgrade('wide-blasts', STORM, 'flurry', 'Wide Blasts', 'blast', 5,
    (r) => ({ text: `Blast radius +${20 * r}%`, mods: [{ stat: 'plasma.blastRadius', op: 'pct', value: 20 * r }] })),
  upgrade('tight-fan', STORM, 'flurry', 'Tight Fan', 'target', 5.5,
    (r) => ({ text: `Fan -${10 * r} degrees, to ${40 - 10 * r}`, mods: [{ stat: 'plasma.fanAngle', op: 'add', value: -10 * r }] })),
];

/* =====================================================================================================
 * Secondary tree s:plasma: the gateway only. As a second weapon Plasma adds "Plasma".
 * A lent field: radius 2 (half a tile), 1.5 s, 30% of the hit that made it a second, x2.5 to shields whatever the
 * tower's own multiplier; one tower makes at most one every 0.5 s. The gateway grants plasma.lend, which lays nothing
 * by itself (the lead's ruling): each X+plasma pairing's gateway mechanic says which hits leave a field and calls
 * lendField (src/rpg/sim/mechanics/plasma/shared.ts); its lane strengthens that (the general lane:
 * plasma.lendShare +6 a step, 36 to 60%).
 * ===================================================================================================== */

const SEC_STATS: StatDef[] = [
  { id: 'plasma.lendShare', label: 'Plasma field damage a second', unit: '%', base: 30, min: 0, conditional: true },
  { id: 'plasma.lendRadius', label: 'Plasma field radius', digits: 1, base: 2, min: 0, conditional: true },
  { id: 'plasma.lendTime', label: 'Plasma field duration', unit: 's', digits: 1, base: 1.5, min: 0, conditional: true },
  { id: 'plasma.lendShield', label: 'Plasma field against shields', unit: 'x', digits: 1, base: 2.5, min: 0.5, max: 3, conditional: true },
  { id: 'plasma.lendGuard', label: 'One plasma field every', unit: 's', digits: 1, base: 0.5, min: 0, lowerIsBetter: true, conditional: true },
];

const SEC_MECHANICS: MechanicDef[] = [
  { id: 'plasma.lend', name: 'Plasma Mastery',
    text: 'Plasma fields this tower leaves (its pairing says which hits leave one): radius {plasma.lendRadius}, {plasma.lendTime}, {plasma.lendShare} of the hit a second to every enemy in it, {plasma.lendShield} against shields whatever the tower\'s own. At most one field every {plasma.lendGuard} unless the pairing says otherwise.',
    stats: ['plasma.lendShare', 'plasma.lendRadius', 'plasma.lendTime', 'plasma.lendShield', 'plasma.lendGuard'] },
];

const SEC_NODES: NodeDef[] = [
  {
    id: 's:plasma/gateway', kind: 'gateway', name: 'Plasma Mastery', glyph: 'gateway', col: 2.5, row: 0,
    ranks: [{ text: 'Plasma: small plasma fields that hurt shields hardest, where the pairing says' }],
    cost: [RULES.gateway.cost], requires: [{ level: RULES.gateway.level }], grants: ['plasma.lend'],
  },
];

/* =====================================================================================================
 * The weapon
 * ===================================================================================================== */

export const WEAPON: WeaponDef = {
  id: 'plasma',
  name: 'Plasma',
  noun: 'Plasma',
  line: 'Medium shots of energy that break shields and keep them down, and leave plasma on the lane. It grows into a shield-breaking Plasma Lance, a lane-covering Plasma Field or a close-range Plasma Storm.',
  delivery: 'projectile',
  // Only what every Plasma tower uses is in the base; the stats of the Spread lane and the forms carry their base in
  // their StatDef, so the plain gun's sheet does not list them.
  base: { damage: 240, rate: 1.6, range: 14, crit: 5, critMult: 2, shieldMult: 2.5, 'plasma.speed': 28, 'plasma.disrupt': 2 },
  // 1.6 to 2.4 shots a second, whatever is bought (src/rpg/model/band.ts): the gap between the Cannon and the Arc.
  band: { min: 1.6, max: 2.4 },
  stats: STATS,
  mechanics: MECHANICS,
  directDps: { formula: 'shots', note: 'Damage x fire rate on one target. Fields, the Storm\'s other shots and their blasts are shown apart.' },
  primary: PRIMARY,
  secondary: {
    adds: 'Plasma',
    signature: 'Hits leave small fields of plasma under their target that hit shields hardest.',
    paths: [],
    stats: SEC_STATS,
    mechanics: SEC_MECHANICS,
    nodes: SEC_NODES,
  },
};

/* =====================================================================================================
 * Pairings with Plasma as PRIMARY: x:plasma+<s>/lane (5 steps), two synergies (level 20, 3 points, one exclusive
 * group) and a bar of 5 steps for each. The lanes, gateways and synergies are the proposal's; the bars are not in the
 * proposal and are written here in the style of the other guns' bars (marked "bar:" in the comments).
 * They read these stats of the other weapons' secondary trees (their owners keep them): gunner.windUp,
 * gunner.windTime, gunner.windHold; cannon.payload, cannon.radius; missile.seekReach, missile.redirects,
 * missile.carryOn, missile.carryDamage; railgun.passes, railgun.passLoss; arc.chargePerHit, arc.chargeMax,
 * arc.discharge, arc.jumps, arc.jumpRange, arc.jumpShare; beam.lockTime, beam.lockPower (and the mechanics arc.charge,
 * beam.lock).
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

/* ---------- plasma+gunner: Rapid Plasma (the Gunner's wind-up: gunner.windUp, gunner.windTime, gunner.windHold) ----------
 * The Gunner on a slow gun adds salvos, not a faster stream: every attack is a salvo of 2 shots at half damage each,
 * and the wind-up makes the shots grow (+25% over 4 s of firing). Lance: two heavy shots; Field: two orbs; Storm: two
 * fans. Hammer Shot (one big enemy) and Split Salvo (crowds). */
const HAMMER = synergy('plasma+gunner', 'hammer-shot', 'Hammer Shot', 'damage', 1.5, 'One big enemy', {
  text: 'Every 5th shot in a row is a hammer: x3 damage, and a shield it breaks stays down 2 s longer',
  mods: [{ stat: 'plasma+gunner.hammerMult', op: 'add', value: 3 }],
}, ['plasma+gunner.hammer'], 'Salvos keep 2 shots');
const SPLIT = synergy('plasma+gunner', 'split-salvo', 'Split Salvo', 'multi', 3.5, 'Crowds', {
  text: 'Salvos +1 shot (3), each at a different enemy in range',
  mods: [{ stat: 'plasma+gunner.salvo', op: 'add', value: 1 }],
}, ['plasma+gunner.split'], 'Shots spread over the group');

const PLASMA_GUNNER: PairDef = {
  id: 'plasma+gunner', primary: 'plasma', secondary: 'gunner',
  name: 'Rapid Plasma',
  text: 'The gun fires salvos of plasma shots that grow while it keeps firing.',
  role: 'More shots at once, harder in long fights.',
  bullets: [],
  gateway: {
    text: 'Salvos of 2 shots at 50%; over 4 s of firing, shots grow +25%; a pause resets it',
    mods: [{ stat: 'plasma+gunner.salvo', op: 'add', value: 1 }, { stat: 'plasma+gunner.salvoDamage', op: 'mul', value: 0.5 }],
    grants: ['plasma+gunner.salvos'],
  },
  stats: [
    { id: 'plasma+gunner.salvo', label: 'Shots per salvo', base: 1, integer: true, min: 1 },
    { id: 'plasma+gunner.salvoDamage', label: 'Salvo shot damage', unit: '%', base: 100, min: 0 },
    { id: 'plasma+gunner.hammerEvery', label: 'Shots per hammer', base: 5, integer: true, min: 2, lowerIsBetter: true, conditional: true },
    { id: 'plasma+gunner.hammerMult', label: 'Hammer damage', unit: 'x', digits: 1, base: 0, min: 0, conditional: true },
    { id: 'plasma+gunner.hammerDisrupt', label: 'Hammer: shield kept down longer', unit: 's', digits: 1, base: 2, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'plasma+gunner.salvos', name: 'Rapid Plasma', text: 'Every attack is a salvo of {plasma+gunner.salvo} shots, each with {plasma+gunner.salvoDamage} of the damage. While the gun keeps firing, its shots grow over {gunner.windTime} by up to +{gunner.windUp}; a pause longer than {gunner.windHold} resets it.', stats: ['plasma+gunner.salvo', 'plasma+gunner.salvoDamage', 'gunner.windUp', 'gunner.windTime', 'gunner.windHold'] },
    { id: 'plasma+gunner.hammer', name: 'Hammer Shot', text: 'Every {plasma+gunner.hammerEvery}th shot in a row on the same enemy is a hammer: {plasma+gunner.hammerMult} damage, and a shield it breaks stays down {plasma+gunner.hammerDisrupt} longer.', stats: ['plasma+gunner.hammerEvery', 'plasma+gunner.hammerMult', 'plasma+gunner.hammerDisrupt'] },
    { id: 'plasma+gunner.split', name: 'Split Salvo', text: 'The shots of a salvo go to different enemies in range, the target first; with fewer enemies the rest go to the target.', stats: ['plasma+gunner.salvo'] },
  ],
  nodes: [
    pairLane('plasma+gunner', 'Rapid Plasma', 'rate', (r) => ({ text: `Shot growth at full wind-up +${5 * r}%`, mods: [{ stat: 'gunner.windUp', op: 'add', value: 5 * r }] })),
    HAMMER,
    SPLIT,
    // bar: not in the proposal
    bar(HAMMER, 'heavier-hammer', 'Heavier Plasma Hammer', 'damage', (r) => ({ text: `Hammer damage +${r2(0.1 * r)}x`, mods: [{ stat: 'plasma+gunner.hammerMult', op: 'add', value: r2(0.1 * r) }] })),
    bar(SPLIT, 'salvo-power', 'Plasma Salvo Power', 'multi', (r) => ({ text: `Salvo shot damage +${6 * r}%`, mods: [{ stat: 'plasma+gunner.salvoDamage', op: 'add', value: 6 * r }] })),
  ],
};

/* ---------- plasma+cannon: Explosive Plasma (the Cannon mastery's explosion: cannon.payload, cannon.radius) ----------
 * Hits explode for 30% on the 4 nearest within 4 (1 tile); every field of the tower ends in one last explosion as it
 * fades. Field Detonation (crowds) and Shaped Plasma (one big enemy). */
const DETONATION = synergy('plasma+cannon', 'field-detonation', 'Field Detonation', 'blast', 1.5, 'Crowds', {
  text: 'A fading field explodes for 250% of its damage a second on up to 8 enemies in it',
  mods: [{ stat: 'plasma+cannon.fade', op: 'add', value: 150 }, { stat: 'plasma+cannon.fadeTargets', op: 'add', value: 4 }],
}, ['plasma+cannon.detonation'], 'Only fading fields grow');
const SHAPED = synergy('plasma+cannon', 'shaped-plasma', 'Shaped Plasma', 'armor', 3.5, 'One big enemy', {
  text: 'Explosions are smaller and harder and also hit the shot\'s own target: +60% of the hit',
  mods: [{ stat: 'plasma+cannon.shaped', op: 'add', value: 60 }],
}, ['plasma+cannon.shaped'], 'Explosions reach half as far');

const PLASMA_CANNON: PairDef = {
  id: 'plasma+cannon', primary: 'plasma', secondary: 'cannon',
  name: 'Explosive Plasma',
  text: 'Shots explode around their target, and every field ends in one last explosion as it fades.',
  role: 'Area damage around every shot and every field.',
  bullets: [],
  gateway: {
    text: 'Hits explode for 30% on the 4 nearest within 4; a fading field explodes for 100% of its damage a second',
    grants: ['plasma+cannon.explode'],
  },
  stats: [
    { id: 'plasma+cannon.targets', label: 'Enemies an explosion hits', base: 4, integer: true, min: 1, conditional: true },
    { id: 'plasma+cannon.fade', label: 'Fading field explosion', unit: '%', base: 100, min: 0, conditional: true },
    { id: 'plasma+cannon.fadeTargets', label: 'Enemies a fading field hits', base: 4, integer: true, min: 1, conditional: true },
    { id: 'plasma+cannon.shaped', label: 'Explosion on the shot\'s own target', unit: '%', base: 0, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'plasma+cannon.explode', name: 'Explosive Plasma', text: 'Every hit of a shot explodes: the {plasma+cannon.targets} nearest other enemies within {cannon.radius} take {cannon.payload} of the hit. Every field of the tower ends in one last explosion as it fades: {plasma+cannon.fade} of its damage a second to the {plasma+cannon.fadeTargets} nearest enemies in it.', stats: ['plasma+cannon.targets', 'cannon.radius', 'cannon.payload', 'plasma+cannon.fade', 'plasma+cannon.fadeTargets'] },
    { id: 'plasma+cannon.detonation', name: 'Field Detonation', text: 'A fading field explodes for {plasma+cannon.fade} of its damage a second on up to {plasma+cannon.fadeTargets} enemies in it.', stats: ['plasma+cannon.fade', 'plasma+cannon.fadeTargets'] },
    { id: 'plasma+cannon.shaped', name: 'Shaped Plasma', text: 'Explosions reach half as far, and the shot\'s own target also takes {plasma+cannon.shaped} of the hit.', stats: ['plasma+cannon.shaped'] },
  ],
  nodes: [
    pairLane('plasma+cannon', 'Explosive Plasma', 'blast', (r) => ({ text: `Explosion damage +${4 * r}% of the hit`, mods: [{ stat: 'cannon.payload', op: 'add', value: 4 * r }] })),
    DETONATION,
    SHAPED,
    // bars: not in the proposal
    bar(DETONATION, 'hot-detonation', 'Hot Detonation', 'blast', (r) => ({ text: `Fading field explosion +${15 * r}%`, mods: [{ stat: 'plasma+cannon.fade', op: 'add', value: 15 * r }] })),
    bar(SHAPED, 'deep-shaping', 'Deep Shaping', 'armor', (r) => ({ text: `Explosion on the target +${8 * r}% of the hit`, mods: [{ stat: 'plasma+cannon.shaped', op: 'add', value: 8 * r }] })),
  ],
};

/* ---------- plasma+missile: Homing Plasma (the Missile's pursuit: missile.seekReach, missile.redirects,
 * missile.carryOn, missile.carryDamage) ----------
 * Shots and orbs steer onto their target and turn to another within 8 (2 tiles) when it dies or hides. Creeping
 * Field (crowds) and Pursuit Shot (one big enemy). */
const CREEPING = synergy('plasma+missile', 'creeping-field', 'Creeping Field', 'homing', 1.5, 'Crowds', {
  text: 'Fields drift along the lane toward the nearest enemy, 2 a second',
  mods: [{ stat: 'plasma+missile.creep', op: 'add', value: 2 }],
}, ['plasma+missile.creep'], 'Fields leave the spot they fell on');
const PURSUIT = synergy('plasma+missile', 'pursuit-shot', 'Pursuit Shot', 'target', 3.5, 'One big enemy', {
  text: 'A shot that kills flies on to the toughest enemy within 12 with 60% of its damage, twice at most',
  mods: [{ stat: 'missile.carryOn', op: 'add', value: 2 }, { stat: 'plasma+missile.pursuitReach', op: 'add', value: 12 }],
}, ['plasma+missile.pursuit'], 'Only a kill flies on');

const PLASMA_MISSILE: PairDef = {
  id: 'plasma+missile', primary: 'plasma', secondary: 'missile',
  name: 'Homing Plasma',
  text: 'Shots and orbs steer onto their target and turn to a new one when it dies, so fast enemies cannot step out of the way.',
  role: 'No shot is wasted on a target that turns.',
  bullets: [],
  gateway: {
    text: 'Shots steer; a shot whose target dies or hides turns to another within 8',
    grants: ['plasma+missile.guided'],
  },
  stats: [
    { id: 'plasma+missile.creep', label: 'Field drift', unit: '/s', digits: 1, base: 0, min: 0, conditional: true },
    { id: 'plasma+missile.pursuitReach', label: 'Pursuit reach', digits: 1, base: 0, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'plasma+missile.guided', name: 'Homing Plasma', text: 'Shots and orbs steer after their target and land on it even when it turns or speeds up. A shot whose target dies or hides turns to another enemy within {missile.seekReach}, up to {missile.redirects} times.', stats: ['missile.seekReach', 'missile.redirects'] },
    { id: 'plasma+missile.creep', name: 'Creeping Field', text: 'The tower\'s fields drift toward the nearest enemy at {plasma+missile.creep}.', stats: ['plasma+missile.creep'] },
    { id: 'plasma+missile.pursuit', name: 'Pursuit Shot', text: 'A shot that kills flies on to the toughest enemy within {plasma+missile.pursuitReach} with {missile.carryDamage} of its damage, up to {missile.carryOn} times.', stats: ['plasma+missile.pursuitReach', 'missile.carryDamage', 'missile.carryOn'] },
  ],
  nodes: [
    pairLane('plasma+missile', 'Homing Plasma', 'homing', (r) => ({ text: `Turn reach +${10 * r}%`, mods: [{ stat: 'missile.seekReach', op: 'pct', value: 10 * r }] })),
    CREEPING,
    PURSUIT,
    // bars: not in the proposal
    bar(CREEPING, 'quick-creep', 'Quick Creep', 'homing', (r) => ({ text: `Field drift +${r2(0.2 * r)} a second`, mods: [{ stat: 'plasma+missile.creep', op: 'add', value: r2(0.2 * r) }] })),
    bar(PURSUIT, 'hard-plasma-pursuit', 'Hard Plasma Pursuit', 'target', (r) => ({ text: `Fly-on damage +${6 * r}%`, mods: [{ stat: 'missile.carryDamage', op: 'add', value: 6 * r }] })),
  ],
};

/* ---------- plasma+railgun: Piercing Plasma (the Railgun's pierce: railgun.passes, railgun.passLoss) ----------
 * Shots pierce 1 more enemy at -40%; the line between the enemies it hit holds a thin field for 1 s (at the lent
 * field's share of the shot). Plasma Line (crowds) and Breach Shot (one big enemy). */
const LINE = synergy('plasma+railgun', 'plasma-line', 'Plasma Line', 'pierce', 1.5, 'Crowds', {
  text: 'Shots pierce 4 more enemies with no loss, and their line stays lit 2 s',
  mods: [{ stat: 'railgun.passes', op: 'add', value: 4 }, { stat: 'railgun.passLoss', op: 'mul', value: 0 }, { stat: 'plasma+railgun.lineTime', op: 'add', value: 1 }],
}, ['plasma+railgun.line'], 'The shot keeps no extra damage');
const BREACH = synergy('plasma+railgun', 'breach-shot', 'Breach Shot', 'armor', 3.5, 'One big enemy', {
  text: 'The shot stays inside its target: +50% damage, and its field rides on the target for 2 s',
  mods: [{ stat: 'plasma+railgun.breach', op: 'add', value: 50 }, { stat: 'plasma+railgun.rideTime', op: 'add', value: 2 }],
}, ['plasma+railgun.breach'], 'No piercing', ['railgun.passThrough', 'plasma+railgun.pierce']);

const PLASMA_RAILGUN: PairDef = {
  id: 'plasma+railgun', primary: 'plasma', secondary: 'railgun',
  name: 'Piercing Plasma',
  text: 'Shots pierce their target and leave a line of plasma through the enemies behind it.',
  role: 'Strong where enemies queue up.',
  bullets: [],
  gateway: {
    text: 'Shots pierce 1 more enemy at -40%; the line between them holds a thin field for 1 s',
    mods: [{ stat: 'railgun.passLoss', op: 'add', value: 10 }],
    grants: ['plasma+railgun.pierce'],
  },
  stats: [
    { id: 'plasma+railgun.lineTime', label: 'Plasma line duration', unit: 's', digits: 1, base: 1, min: 0, conditional: true },
    { id: 'plasma+railgun.lineShare', label: 'Plasma line damage a second', unit: '%', base: 30, min: 0, conditional: true },
    { id: 'plasma+railgun.breach', label: 'Breach damage', unit: '%', base: 0, min: 0, conditional: true },
    { id: 'plasma+railgun.rideTime', label: 'Riding field duration', unit: 's', digits: 1, base: 0, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'plasma+railgun.pierce', name: 'Piercing Plasma', text: 'Shots pierce up to {railgun.passes} more enemies, each after the first taking {railgun.passLoss} less. The line from the first enemy to the last holds a thin field for {plasma+railgun.lineTime}: {plasma+railgun.lineShare} of the shot a second.', stats: ['railgun.passes', 'railgun.passLoss', 'plasma+railgun.lineTime', 'plasma+railgun.lineShare'] },
    { id: 'plasma+railgun.line', name: 'Plasma Line', text: 'The line stays lit for {plasma+railgun.lineTime}, and the shot pierces with no loss.', stats: ['plasma+railgun.lineTime'] },
    { id: 'plasma+railgun.breach', name: 'Breach Shot', text: 'The shot stays inside its target: +{plasma+railgun.breach} damage, and a field rides on the target for {plasma+railgun.rideTime}, hurting it and the enemies beside it.', stats: ['plasma+railgun.breach', 'plasma+railgun.rideTime'] },
  ],
  nodes: [
    pairLane('plasma+railgun', 'Piercing Plasma', 'pierce', (r) => ({ text: `Damage lost per enemy pierced -${6 * r}%`, mods: [{ stat: 'railgun.passLoss', op: 'add', value: -6 * r }] })),
    LINE,
    BREACH,
    // bars: not in the proposal
    bar(LINE, 'bright-line', 'Bright Line', 'trail', (r) => ({ text: `Plasma line damage +${6 * r}%`, mods: [{ stat: 'plasma+railgun.lineShare', op: 'add', value: 6 * r }] })),
    bar(BREACH, 'deep-breach', 'Deep Breach', 'armor', (r) => ({ text: `Breach damage +${10 * r}%`, mods: [{ stat: 'plasma+railgun.breach', op: 'add', value: 10 * r }] })),
  ],
};

/* ---------- plasma+arc: Charged Plasma (the Arc's charge: arc.chargePerHit, arc.chargeMax, arc.discharge, arc.jumps) ----------
 * Hits add charge (x2.5 on this slower gun); the tower's fields add 10 charge a second to each enemy in them; a full
 * enemy discharges 150% and jumps twice (the Arc mastery's discharge). Live Field (crowds) and Capacitor Shot (one big
 * enemy). The proposal's highlight: a field becomes a crackling trap. */
const LIVE = synergy('plasma+arc', 'live-field', 'Live Field', 'chain', 1.5, 'Crowds', {
  text: 'Fields charge 3 times as fast; a discharge inside a field jumps 2 more times, only to enemies in it',
  mods: [{ stat: 'plasma+arc.fieldCharge', op: 'mul', value: 3 }, { stat: 'plasma+arc.liveJumps', op: 'add', value: 2 }],
}, ['plasma+arc.live'], 'Jumps stay inside the field');
const CAPACITOR = synergy('plasma+arc', 'capacitor-shot', 'Capacitor Shot', 'charge', 3.5, 'One big enemy', {
  text: 'Every 4th shot fills its target\'s charge at once; its discharges stun 0.3 s',
  mods: [{ stat: 'plasma+arc.capStun', op: 'add', value: 0.3 }],
}, ['plasma+arc.capacitor'], 'Fields charge as before');

const PLASMA_ARC: PairDef = {
  id: 'plasma+arc', primary: 'plasma', secondary: 'arc',
  name: 'Charged Plasma',
  text: 'Hits charge enemies, and fields charge every enemy standing in them, so a field full of enemies goes off as jumping lightning.',
  role: 'Turns fields into traps that crackle.',
  bullets: [],
  gateway: {
    text: 'Hits add charge x2.5; fields add 10 charge a second to each enemy in them',
    mods: [{ stat: 'arc.chargePerHit', op: 'mul', value: 2.5 }],
    grants: ['plasma+arc.field', 'arc.charge'],
  },
  stats: [
    { id: 'plasma+arc.fieldCharge', label: 'Charge from fields a second', digits: 1, base: 10, min: 0, conditional: true },
    { id: 'plasma+arc.liveJumps', label: 'Jumps inside a field', base: 0, integer: true, min: 0, conditional: true },
    { id: 'plasma+arc.capEvery', label: 'Shots per capacitor shot', base: 4, integer: true, min: 2, lowerIsBetter: true, conditional: true },
    { id: 'plasma+arc.capStun', label: 'Capacitor discharge stun', unit: 's', digits: 1, base: 0, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'plasma+arc.field', name: 'Charged Plasma', text: 'The tower\'s fields add {plasma+arc.fieldCharge} charge a second to every enemy in them; hits add {arc.chargePerHit}. A full enemy ({arc.chargeMax}) discharges {arc.discharge} and jumps {arc.jumps} times.', stats: ['plasma+arc.fieldCharge', 'arc.chargePerHit', 'arc.chargeMax', 'arc.discharge', 'arc.jumps'] },
    { id: 'plasma+arc.live', name: 'Live Field', text: 'A discharge of an enemy inside one of the tower\'s fields jumps {plasma+arc.liveJumps} more times, only to enemies in that field.', stats: ['plasma+arc.liveJumps'] },
    { id: 'plasma+arc.capacitor', name: 'Capacitor Shot', text: 'Every {plasma+arc.capEvery}th shot fills its target\'s charge at once; the discharges it sets off stun for {plasma+arc.capStun}.', stats: ['plasma+arc.capEvery', 'plasma+arc.capStun'] },
  ],
  nodes: [
    pairLane('plasma+arc', 'Charged Plasma', 'charge', (r) => ({ text: `Charge from fields +${10 * r}%`, mods: [{ stat: 'plasma+arc.fieldCharge', op: 'pct', value: 10 * r }] })),
    LIVE,
    CAPACITOR,
    // bars: not in the proposal
    bar(LIVE, 'live-current', 'Live Current', 'chain', (r) => ({ text: `Jump damage +${5 * r}%`, mods: [{ stat: 'arc.jumpShare', op: 'add', value: 5 * r }] })),
    bar(CAPACITOR, 'capacitor-power', 'Capacitor Power', 'charge', (r) => ({ text: `Discharge damage +${12 * r}%`, mods: [{ stat: 'arc.discharge', op: 'add', value: 12 * r }] })),
  ],
};

/* ---------- plasma+beam: Lock-on Plasma (the Beam's Lock: beam.lockTime, beam.lockPower) ----------
 * Lock fills over 3 s on one target (x0.75 of the Lock's 4 s); at full Lock shots deal +30% and shields stay down
 * 1 s longer. Deep Plasma Lock (one big enemy; the proposal's "Deep Lock", renamed: the Gunner + Beam pairing has a
 * Deep Lock already) and Passed Lock (crowds). */
const DEEP = synergy('plasma+beam', 'deep-plasma-lock', 'Deep Plasma Lock', 'lock', 1.5, 'One big enemy', {
  text: 'Lock fills twice as fast; at full Lock +60% damage, and the Locked enemy\'s shield cannot come back',
  mods: [{ stat: 'beam.lockTime', op: 'mul', value: 0.5 }, { stat: 'plasma+beam.lockDamage', op: 'add', value: 30 }],
}, ['plasma+beam.deep'], 'All on one enemy');
const PASSED = synergy('plasma+beam', 'passed-lock', 'Passed Lock', 'trail', 3.5, 'Crowds', {
  text: 'A kill passes 70% of the Lock to the nearest enemy and leaves a field where it fell',
  mods: [{ stat: 'plasma+beam.pass', op: 'add', value: 70 }],
}, ['plasma+beam.passed'], 'Lock still resets on a switch');

const PLASMA_BEAM: PairDef = {
  id: 'plasma+beam', primary: 'plasma', secondary: 'beam',
  name: 'Lock-on Plasma',
  text: 'The longer the gun stays on one enemy, the harder every shot hits it and the longer its shield stays down.',
  role: 'Shields kept down on one big enemy.',
  bullets: [],
  gateway: {
    text: 'Lock fills over 3 s on one target; at full Lock shots deal +30% and shields stay down 1 s longer',
    mods: [{ stat: 'beam.lockTime', op: 'mul', value: 0.75 }],
    grants: ['plasma+beam.lock', 'beam.lock'],
  },
  stats: [
    { id: 'plasma+beam.lockDamage', label: 'Shot damage at full Lock', unit: '%', base: 30, min: 0, conditional: true },
    { id: 'plasma+beam.lockDisrupt', label: 'Full Lock: shield kept down longer', unit: 's', digits: 1, base: 1, min: 0, conditional: true },
    { id: 'plasma+beam.pass', label: 'Lock passed on a kill', unit: '%', base: 0, min: 0, max: 100, conditional: true },
  ],
  mechanics: [
    { id: 'plasma+beam.lock', name: 'Lock-on Plasma', text: 'At full Lock ({beam.lockTime} on one target) shots deal +{plasma+beam.lockDamage}, scaled by Lock strength ({beam.lockPower}), and a shield they break stays down {plasma+beam.lockDisrupt} longer.', stats: ['beam.lockTime', 'beam.lockPower', 'plasma+beam.lockDamage', 'plasma+beam.lockDisrupt'] },
    { id: 'plasma+beam.deep', name: 'Deep Plasma Lock', text: 'While the Lock is full, the Locked enemy\'s shield cannot come back.', stats: [] },
    { id: 'plasma+beam.passed', name: 'Passed Lock', text: 'A kill passes {plasma+beam.pass} of the Lock to the nearest enemy and leaves a field where it fell.', stats: ['plasma+beam.pass'] },
  ],
  nodes: [
    pairLane('plasma+beam', 'Lock-on Plasma', 'lock', (r) => ({ text: `Lock fills ${8 * r}% sooner`, mods: [{ stat: 'beam.lockTime', op: 'pct', value: -8 * r }] })),
    DEEP,
    PASSED,
    // bars: not in the proposal
    bar(DEEP, 'deeper-lock', 'Deeper Lock', 'lock', (r) => ({ text: `Damage at full Lock +${6 * r}%`, mods: [{ stat: 'plasma+beam.lockDamage', op: 'add', value: 6 * r }] })),
    bar(PASSED, 'kept-lock', 'Kept Lock', 'trail', (r) => ({ text: `Lock passed on a kill +${6 * r}%`, mods: [{ stat: 'plasma+beam.pass', op: 'add', value: 6 * r }] })),
  ],
};

export const PAIRS: PairDef[] = [PLASMA_GUNNER, PLASMA_CANNON, PLASMA_MISSILE, PLASMA_RAILGUN, PLASMA_ARC, PLASMA_BEAM];
