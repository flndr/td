// Cannon: primary tree, secondary tree and the five pairings in which it is the PRIMARY weapon.
// Shape: concept/docs/TOWER_RPG_LANES.md (four lanes, three forms at level 12 with three upgrades each, a second
// weapon with one lane, two synergies with one bar each). Numbers of the lanes and bars are placeholders until the
// lead's balance pass; the forms and synergies keep their round-2 numbers.
//
// The Cannon fires heavy explosive shells, slowly: 480 damage, 0.8 a second, range 4 tiles (COMBAT.md 2.1, the gun
// ladders of 12 December 2026). Its rhythm band is 0.8 to 1.2 shells a second (Heavy Artillery 0.5 to 0.75): fire
// rate bought beyond it becomes damage per shell (src/rpg/model/band.ts). Its Speed lane is half fire rate, half
// damage. On one target it has less direct DPS than the Gunner (480 x 0.8/s = 384 against 480) and pays that back
// with a blast around every impact. Spread on the Cannon is a bigger blast. Its three forms (COMBAT.md 2.3):
// - Heavy Artillery: ARMOUR. One huge, slow shell: a ten times harder impact that ignores armour, a wide blast that
//   stuns.
// - Cluster Cannon: CROWDS. The shell breaks into bomblets, one on each enemy of the group.
// - Siege Cannon: BOSSES AND DISTANCE. The longest reach, and shells that hit harder the further they fly.
// As a second weapon it adds "Explosive".
//
// Caps the fight needs (no node here reaches them alone, but stacks of other trees could):
// - cannon.crack x cannon.crackStacks (damage taken by a cracked enemy): crack is capped at 20% per stack (StatDef.max);
//   the fight should still cap the product at +100%.
// - range at 30. Fire rate never leaves the band: the Gunner as second weapon adds salvos, not a faster stream.
import type { MechanicDef, NodeDef, PairDef, RankDef, StatDef, WeaponDef } from '../../contract';
import { paid } from '../pairstep';
import { RULES } from '../rules';
import { TOUGH } from '../../sim/rules';

const FORM_LEVEL = RULES.keystoneLevel;
const SYNERGY_LEVEL = RULES.hybridKeystoneLevel;

/** Ranks 1..n, each with its whole effect. */
const ranks = (n: number, f: (r: number) => RankDef): RankDef[] => Array.from({ length: n }, (_, i) => f(i + 1));
const ones = (n: number): number[] => Array.from({ length: n }, () => 1);
/** Rounds away float noise (0.1 x 3). */
const r2 = (v: number): number => Math.round(v * 100) / 100;

/* =====================================================================================================
 * The weapon's own stats and mechanics (tree p:cannon)
 * ===================================================================================================== */

const STATS: StatDef[] = [
  { id: 'cannon.blast', label: 'Blast damage', unit: '%', conditional: true },
  { id: 'cannon.blastRadius', label: 'Blast radius', digits: 1 },
  { id: 'cannon.minRange', label: 'Minimum range', digits: 1, base: 0, lowerIsBetter: true },
  { id: 'cannon.stagger', label: 'Stun', unit: 's', digits: 1, base: 0, min: 0, conditional: true },
  { id: 'cannon.knock', label: 'Push-back', digits: 1, base: 0, min: 0, conditional: true },
  { id: 'cannon.aftershock', label: 'Aftershock', unit: '%', base: 0, conditional: true },
  { id: 'cannon.bomblets', label: 'Bomblets', base: 0, integer: true, min: 0, conditional: true },
  { id: 'cannon.bombletDamage', label: 'Bomblet damage', unit: '%', base: 25, conditional: true },
  { id: 'cannon.bombletRadius', label: 'Bomblet blast radius', digits: 1, base: 2, conditional: true },
  { id: 'cannon.scatter', label: 'Bomblet scatter', digits: 1, base: 6, conditional: true },
  { id: 'cannon.resplit', label: 'Bomblets that split again', unit: '%', base: 0, min: 0, max: 100, conditional: true },
  { id: 'cannon.crack', label: 'Armour crack per stack', unit: '%', base: 0, min: 0, max: 20, conditional: true },
  { id: 'cannon.crackStacks', label: 'Armour crack stacks', base: 5, integer: true, min: 0, conditional: true },
  { id: 'cannon.plunge', label: 'Long-range bonus per range unit', unit: '%', digits: 1, base: 0, conditional: true },
  // "An enemy with a lot of health" (EnemyView.tough): a boss, or at least TOUGH x its wave's Grunt health.
  { id: 'cannon.giant', label: 'Damage to enemies with a lot of health', unit: '%', base: 0, conditional: true },
  { id: 'cannon.aftershockDelay', label: 'Aftershock delay', unit: 's', digits: 1, base: 0.6, min: 0, lowerIsBetter: true, conditional: true },
  { id: 'cannon.crackTime', label: 'Armour crack fades after', unit: 's', digits: 1, base: 4, min: 0, conditional: true },
  { id: 'cannon.plungeFree', label: 'Plunging Fire starts beyond', digits: 1, base: 8, min: 0, lowerIsBetter: true, conditional: true },
  // The impact of the shell on the enemy it lands on, as a share of Damage: Heavy Artillery x10 (one huge impact),
  // Cluster Cannon x0.65 (the charge goes into the bomblets). Not a mod of Damage, so everything that is a share of
  // "the shell's damage" (blast, bomblets, arcs, emitters ...) keeps its size and only the impact changes.
  { id: 'cannon.shellHit', label: 'Impact on the target', unit: '%', base: 100, min: 0 },
];

const MECHANICS: MechanicDef[] = [
  { id: 'cannon.blast', name: 'Blast',
    text: 'Shells fly in an arc to where the target will be and explode on impact: every other enemy within {cannon.blastRadius} takes {cannon.blast} of the shell\'s damage. A target that turns or speeds up can slip out of the blast.',
    stats: ['cannon.blast', 'cannon.blastRadius'] },
  { id: 'cannon.shockwave', name: 'Shockwave', text: 'Enemies caught in a blast are stunned for {cannon.stagger}.', stats: ['cannon.stagger'] },
  { id: 'cannon.knockback', name: 'Knockback', text: 'The blast pushes enemies {cannon.knock} back along their path.', stats: ['cannon.knock'] },
  { id: 'cannon.aftershock', name: 'Aftershock', text: '{cannon.aftershockDelay} after impact the ground blasts again, with the same radius, for {cannon.aftershock} of the blast.', stats: ['cannon.aftershock', 'cannon.aftershockDelay'] },
  { id: 'cannon.deadZone', name: 'Dead Zone', text: 'The barrel cannot drop low enough to fire at enemies closer than {cannon.minRange}.', stats: ['cannon.minRange'] },
  { id: 'cannon.bomblets', name: 'Bomblets',
    text: 'On impact the shell throws {cannon.bomblets} bomblets up to {cannon.scatter} around it. Each explodes for {cannon.bombletDamage} of the shell\'s damage within {cannon.bombletRadius}.',
    stats: ['cannon.bomblets', 'cannon.bombletDamage', 'cannon.bombletRadius', 'cannon.scatter'] },
  { id: 'cannon.resplit', name: 'Second Breakup', text: '{cannon.resplit} of bomblets split again into two bomblets of half damage before they land.', stats: ['cannon.resplit'] },
  { id: 'cannon.crack', name: 'Armour Crack',
    text: 'Each shell cracks its target: it takes {cannon.crack} more damage from every tower per stack, up to {cannon.crackStacks} stacks. Stacks fade {cannon.crackTime} after the last hit.',
    stats: ['cannon.crack', 'cannon.crackStacks', 'cannon.crackTime'] },
  { id: 'cannon.plunge', name: 'Plunging Fire', text: 'Shells gain {cannon.plunge} damage for every range unit they fly beyond {cannon.plungeFree}.', stats: ['cannon.plunge', 'cannon.plungeFree'] },
  { id: 'cannon.heavyArtillery', name: 'Heavy Artillery', text: 'One huge shell at a time: its impact deals {cannon.shellHit} of the damage to the enemy it lands on, and a crater-wide blast stuns everything it hits for {cannon.stagger}. Its shells and their blasts ignore armour.', stats: ['cannon.shellHit', 'cannon.blastRadius', 'cannon.stagger'] },
  { id: 'cannon.clusterCannon', name: 'Cluster Cannon',
    text: 'The shell breaks apart above its target and rains its {cannon.bomblets} bomblets on the group: one on each enemy within {cannon.scatter}, the rest on the ground around them. The shell\'s impact deals {cannon.shellHit} of the damage.',
    stats: ['cannon.bomblets', 'cannon.bombletDamage', 'cannon.scatter', 'cannon.shellHit'] },
  { id: 'cannon.siegeCannon', name: 'Siege Cannon', text: 'A long siege barrel: shells reach far and hit harder the further they fly, {cannon.plunge} damage for every range unit beyond {cannon.plungeFree}.', stats: ['range', 'cannon.plunge', 'cannon.plungeFree'] },
];

/* =====================================================================================================
 * Primary tree p:cannon: root, four lanes (row 1), three forms (row 2), three upgrades per form (row 3).
 * ===================================================================================================== */

const ROOT = 'p:cannon/root';
const HEAVY = 'p:cannon/heavy-artillery';
const CLUSTER = 'p:cannon/cluster-cannon';
const SIEGE = 'p:cannon/siege-cannon';

/** A lane: 10 steps of 1 point, open from the start. */
const lane = (l: NonNullable<NodeDef['lane']>, name: string, glyph: NodeDef['glyph'], col: number, step: (r: number) => RankDef): NodeDef => ({
  id: `p:cannon/${l}`, kind: 'attribute', role: 'lane', lane: l, name, glyph, col, row: 1,
  ranks: ranks(10, step), cost: ones(10), requires: [{ node: ROOT }],
});
/** An upgrade of a form: 3 ranks of 1 point, open once the form is owned. */
const upgrade = (id: string, form: string, path: string, name: string, glyph: NodeDef['glyph'], col: number, step: (r: number) => RankDef, grants?: string[]): NodeDef => ({
  id: `p:cannon/${id}`, kind: grants ? 'mechanic' : 'attribute', role: 'upgrade', path, name, glyph, col, row: 3,
  ranks: ranks(3, step), cost: ones(3), requires: [{ node: form }], ...(grants ? { grants } : {}),
});

const PRIMARY: NodeDef[] = [
  {
    id: ROOT, kind: 'mechanic', name: 'Cannon', glyph: 'cannon', col: 2.5, row: 0,
    ranks: [{ text: 'Heavy shells: 480 damage, 0.8 a second, range 16; each blast hits others within 4 for 40%' }],
    cost: [1], grants: ['cannon.blast'],
  },

  /* ---------- lanes ---------- */
  // Speed on a slow gun: half fire rate, half damage per shell (ENEMIES_BUILD.md "The six guns"); full, 0.8 -> 1.2.
  lane('speed', 'Speed', 'rate', 1, (r) => ({ text: `Fire rate +${5 * r}%, damage +${5 * r}%`, mods: [{ stat: 'rate', op: 'pct', value: 5 * r }, { stat: 'damage', op: 'pct', value: 5 * r }] })),
  lane('power', 'Power', 'damage', 2, (r) => ({ text: `Damage +${14 * r}%`, mods: [{ stat: 'damage', op: 'pct', value: 14 * r }] })),
  lane('reach', 'Reach', 'range', 3, (r) => ({ text: `Range +${4 * r}%`, mods: [{ stat: 'range', op: 'pct', value: 4 * r }] })),
  // Spread: a bigger blast (today's Wide Blast, +10% a rank for 3 ranks, now +5% a step for 10).
  lane('spread', 'Spread', 'radius', 4, (r) => ({ text: `Blast radius +${5 * r}%`, mods: [{ stat: 'cannon.blastRadius', op: 'pct', value: 5 * r }] })),

  /* ---------- forms: cost 3, level 12, nothing else; each works on a tower that bought nothing else ---------- */
  {
    // Round 2: the armour specialist. Damage x2.6, half the rate, a wider blast, a ten times harder impact on the
    // enemy it lands on (cannon.shellHit, not Damage: the blast and every pairing's share of the shell keep their
    // size), armour ignored. It grants its stun (Shockwave, 0.2 s on its own) and its minimum range.
    id: HEAVY, kind: 'keystone', name: 'Heavy Artillery', glyph: 'blast', path: 'heavy', col: 1, row: 2,
    ranks: [{
      text: 'One huge shell: damage x3.7, impact x10, blast radius x1.5, blast +15; stuns 0.4 s, ignores armour',
      mods: [
        { stat: 'damage', op: 'mul', value: 3.7 }, { stat: 'rate', op: 'mul', value: 0.625 },
        { stat: 'cannon.shellHit', op: 'mul', value: 10 },
        { stat: 'cannon.blastRadius', op: 'mul', value: 1.5 }, { stat: 'cannon.blast', op: 'add', value: 15 },
        { stat: 'cannon.stagger', op: 'add', value: 0.4 }, { stat: 'cannon.minRange', op: 'add', value: 6 },
        { stat: 'armourPen', op: 'add', value: 1 },
      ],
    }],
    // COMBAT 2.3: one shell in two seconds; its own band, slower than the gun's (0.5 to 0.75 a second).
    band: { min: 0.5, max: 0.75 },
    cost: [3], requires: [{ level: FORM_LEVEL }], exclusive: 'p:cannon/spec', best: 'Armour',
    grants: ['cannon.heavyArtillery', 'cannon.shockwave', 'cannon.deadZone'],
    tradeoff: '0.5 shells a second; no shots closer than 6',
  },
  {
    // Round 2: the crowd specialist. It grants its bomblets itself: the 4 of the old Bomblets node and the old
    // keystone's 4 more. Bomblets are a share of Damage; the shell's own hit is cannon.shellHit of it (not a mod of
    // Damage: the sheet's direct DPS must not read as a loss on the crowd form).
    id: CLUSTER, kind: 'keystone', name: 'Cluster Cannon', glyph: 'split', path: 'cluster', col: 3, row: 2,
    ranks: [{
      text: 'The shell breaks over the group into 8 bomblets of 35%, one per enemy, scatter x1.5; fire rate +25%, damage -10%',
      mods: [
        { stat: 'cannon.bomblets', op: 'add', value: 8 }, { stat: 'cannon.bombletDamage', op: 'add', value: 10 },
        { stat: 'cannon.scatter', op: 'mul', value: 1.5 }, { stat: 'rate', op: 'pct', value: 25 }, { stat: 'damage', op: 'mul', value: 0.9 },
        { stat: 'cannon.shellHit', op: 'mul', value: 0.65 }, { stat: 'cannon.blast', op: 'mul', value: 0.65 },
      ],
    }],
    cost: [3], requires: [{ level: FORM_LEVEL }], exclusive: 'p:cannon/spec', best: 'Crowds',
    grants: ['cannon.clusterCannon', 'cannon.bomblets'],
    tradeoff: 'Shell impact and blast -35%',
  },
  {
    // Round 2: the range specialist. It reaches furthest and hits hardest far away (Plunging Fire, granted with it).
    id: SIEGE, kind: 'keystone', name: 'Siege Cannon', glyph: 'armor', path: 'siege', col: 5, row: 2,
    ranks: [{
      text: 'Long siege barrel: damage x5.1, range x1.5, 0.9 shells a second; +3% per range unit flown beyond 8',
      mods: [
        { stat: 'damage', op: 'mul', value: 5.1 }, { stat: 'range', op: 'mul', value: 1.5 },
        { stat: 'cannon.plunge', op: 'add', value: 3 },
        { stat: 'rate', op: 'mul', value: 1.125 }, { stat: 'cannon.blastRadius', op: 'mul', value: 0.75 },
      ],
    }],
    cost: [3], requires: [{ level: FORM_LEVEL }], exclusive: 'p:cannon/spec', best: 'Bosses',
    grants: ['cannon.siegeCannon', 'cannon.plunge'],
    tradeoff: 'Blast radius -25%',
  },

  /* ---------- Heavy Artillery upgrades ---------- */
  upgrade('shockwave', HEAVY, 'heavy', 'Shockwave', 'stagger', 0.5,
    (r) => ({ text: `Blast stun +${r2(0.2 * r)} s`, mods: [{ stat: 'cannon.stagger', op: 'add', value: r2(0.2 * r) }] }), ['cannon.shockwave']),
  upgrade('aftershock', HEAVY, 'heavy', 'Aftershock', 'blast', 1,
    (r) => ({ text: `The ground blasts again for ${20 * r}% after 0.6 s`, mods: [{ stat: 'cannon.aftershock', op: 'add', value: 20 * r }] }), ['cannon.aftershock']),
  upgrade('recoil-blast', HEAVY, 'heavy', 'Recoil Blast', 'stagger', 1.5,
    (r) => ({ text: `Blasts push enemies back by ${r}`, mods: [{ stat: 'cannon.knock', op: 'add', value: r }] }), ['cannon.knockback']),

  /* ---------- Cluster Cannon upgrades ---------- */
  upgrade('extra-bomblets', CLUSTER, 'cluster', 'Packed Casing', 'multi', 2.5,
    (r) => ({ text: `Bomblets +${r}`, mods: [{ stat: 'cannon.bomblets', op: 'add', value: r }] })),
  upgrade('bomblet-charge', CLUSTER, 'cluster', 'Bomblet Charge', 'blast', 3,
    (r) => ({ text: `Bomblet damage +${7 * r} points`, mods: [{ stat: 'cannon.bombletDamage', op: 'add', value: 7 * r }] })),
  upgrade('second-breakup', CLUSTER, 'cluster', 'Second Breakup', 'split', 3.5,
    (r) => ({ text: `${25 * r}% of bomblets split into two halves`, mods: [{ stat: 'cannon.resplit', op: 'add', value: 25 * r }] }), ['cannon.resplit']),

  /* ---------- Siege Cannon upgrades ---------- */
  upgrade('plunging-fire', SIEGE, 'siege', 'Plunging Fire', 'range', 4.5,
    (r) => ({ text: `Plunging Fire +${r2(0.5 * r)}% per range unit`, mods: [{ stat: 'cannon.plunge', op: 'add', value: r2(0.5 * r) }] }), ['cannon.plunge']),
  upgrade('giant-killer', SIEGE, 'siege', 'Giant Killer', 'damage', 5,
    (r) => ({ text: `Damage to bosses and enemies of ${TOUGH}x a Grunt's health +${15 * r}%`, mods: [{ stat: 'cannon.giant', op: 'add', value: 15 * r }] })),
  upgrade('armour-crack', SIEGE, 'siege', 'Armour Crack', 'armor', 5.5,
    (r) => ({ text: `Shells crack: +${2 * r}% damage taken a stack, up to 5`, mods: [{ stat: 'cannon.crack', op: 'add', value: 2 * r }] }), ['cannon.crack']),
];

/* =====================================================================================================
 * Secondary tree s:cannon: the gateway only. As a second weapon the Cannon adds "Explosive".
 * Shared parameters every X+cannon pairing uses (kept in this round: the other owners' pairings read them): an
 * "explosion" deals cannon.payload % of the hit that set it off within cannon.radius; build-ups that end in a
 * detonation need cannon.fuse % of their normal amount; Concussion, Death Explosion, Short Fuse, Shaped Charge and
 * Domino Blasts are switched on by those pairings. (Death Explosion was Volatile and Domino Blasts was Chain Reaction
 * until 12 December 2026: "Volatile" is an enemy modifier, "Chain Reaction" an Electricity branch.)
 * ===================================================================================================== */

const SEC_STATS: StatDef[] = [
  { id: 'cannon.payload', label: 'Explosion damage', unit: '%', base: 30, min: 0, conditional: true },
  { id: 'cannon.radius', label: 'Explosion radius', digits: 1, base: 4, min: 0, conditional: true },
  { id: 'cannon.fuse', label: 'Build-up needed to detonate', unit: '%', base: 100, lowerIsBetter: true, min: 20, conditional: true },
  { id: 'cannon.concussion', label: 'Explosion stun', unit: 's', digits: 1, base: 0, min: 0, conditional: true },
  // A share of the KILLING HIT (round 2), to the nearest cannon.targets enemies.
  { id: 'cannon.deathBlast', label: 'Death explosion', unit: '%', base: 0, min: 0, conditional: true },
  { id: 'cannon.chainLinks', label: 'Domino blasts per attack', base: 0, integer: true, min: 0, conditional: true },
  // Ruling 5. A death explosion comes from every kill, and a crowd gives many kills at once: each hits at most this
  // many enemies, the nearest first.
  { id: 'cannon.targets', label: 'Death explosion targets', base: 4, integer: true, min: 1, conditional: true },
  // Ruling 5. One attack sets off at most this many of the explosions this weapon adds, so they grow with the
  // crowd once, not with its square.
  { id: 'cannon.perAttack', label: 'Explosions per attack', base: 6, integer: true, min: 1, conditional: true },
];

const SEC_MECHANICS: MechanicDef[] = [
  // They act on the explosions the Cannon ADDS as a second weapon (what its pairing sets off), never on a weapon's
  // own blast (a shell's, a missile's); Death Explosion acts on every enemy the tower kills.
  { id: 'cannon.explosion', name: 'Explosions', text: 'Explosions the Cannon adds as a second weapon deal {cannon.payload} of the hit that set them off to every enemy within {cannon.radius}. One attack sets off at most {cannon.perAttack} of them.', stats: ['cannon.payload', 'cannon.radius', 'cannon.perAttack'] },
  { id: 'cannon.concussion', name: 'Concussion', text: 'Explosions the Cannon adds stun the enemies they hit for {cannon.concussion}.', stats: ['cannon.concussion'] },
  { id: 'cannon.volatile', name: 'Death Explosion', text: 'Every enemy this tower kills, by any of its attacks or explosions, explodes for {cannon.deathBlast} of the killing hit on the {cannon.targets} nearest enemies within {cannon.radius}.', stats: ['cannon.deathBlast', 'cannon.targets', 'cannon.radius'] },
  { id: 'cannon.shortFuse', name: 'Short Fuse', text: 'Build-ups that end in a detonation need {cannon.fuse} of their normal amount: a Gunner\'s count to the next explosive round, a Beam\'s strain before it explodes.', stats: ['cannon.fuse'] },
  { id: 'cannon.shapedCharge', name: 'Shaped Charge', text: 'Explosions the Cannon adds are smaller and harder, and also hit the enemy that set them off.', stats: ['cannon.payload', 'cannon.radius'] },
  { id: 'cannon.chainReaction', name: 'Domino Blasts', text: 'An enemy killed by one of the Cannon\'s added explosions (an added explosion, a death explosion or a domino blast) explodes too, like the explosion that killed it, on the {cannon.targets} nearest enemies; up to {cannon.chainLinks} domino blasts per attack.', stats: ['cannon.chainLinks', 'cannon.targets'] },
];

const SEC_NODES: NodeDef[] = [
  {
    id: 's:cannon/gateway', kind: 'gateway', name: 'Cannon Mastery', glyph: 'gateway', col: 2.5, row: 0,
    ranks: [{ text: 'Explosive: the tower\'s hits set off explosions around their target' }],
    cost: [RULES.gateway.cost], requires: [{ level: RULES.gateway.level }], grants: ['cannon.explosion'],
  },
];

/* =====================================================================================================
 * The weapon
 * ===================================================================================================== */

export const WEAPON: WeaponDef = {
  id: 'cannon',
  name: 'Cannon',
  noun: 'Shells',
  line: 'Slow, heavy shells that explode on impact. It grows into a crowd-clearing Cluster Cannon, an armour-breaking Heavy Artillery or a long-range Siege Cannon.',
  delivery: 'shell',
  base: { damage: 480, rate: 0.8, range: 16, crit: 5, critMult: 2, 'cannon.blast': 40, 'cannon.blastRadius': 4 },
  // ENEMIES_BUILD.md "The six guns": 0.8 to 1.2 shells a second, whatever is bought (src/rpg/model/band.ts).
  band: { min: 0.8, max: 1.2 },
  stats: STATS,
  mechanics: MECHANICS,
  directDps: { formula: 'shots', times: ['cannon.shellHit'], note: 'The shell\'s impact on the enemy it lands on (Damage x "Impact on the target") x fire rate. The blast on other enemies and bomblets are shown apart.' },
  primary: PRIMARY,
  secondary: {
    adds: 'Explosive',
    signature: 'Hits explode and hurt the enemies around them.',
    paths: [],
    stats: SEC_STATS,
    mechanics: SEC_MECHANICS,
    nodes: SEC_NODES,
  },
};

/* =====================================================================================================
 * Pairings with the Cannon as PRIMARY: x:cannon+<s>/lane (5 steps), two synergies (level 20, 3 points, one
 * exclusive group) and a bar of 5 steps for each. Kept of round 2's keystones: the two best, one for crowds and one
 * for a single big enemy where the pairing has both.
 * They read these stats of the other weapons' secondary trees (their owners keep them): arc.jumps, arc.jumpRange,
 * arc.jumpShare, arc.chargePerHit, arc.chargeMax; beam.lockTime, beam.lockPower; gunner.windUp, gunner.windTime,
 * gunner.windHold, gunner.nth, gunner.countPower; missile.redirects, missile.seekReach, missile.carryOn,
 * missile.carryDamage; railgun.passes, railgun.passLoss (and the mechanics arc.charge, gunner.windUp,
 * railgun.passThrough).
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

/* ---------- cannon+arc: Charged Shells (the Arc's jumps: arc.jumps, arc.jumpRange, arc.jumpShare; its charge) ----------
 * Every blast throws arcs at enemies outside it; the shell's target and the nearest enemies in the blast gain Arc
 * charge (round 2: not every enemy in the blast, which multiplied with the crowd). Kept: Storm Front (crowds) and
 * Capacitor Shell (the best board of round 2, 174). Gone: Grounding, Relay Explosion, Live Shrapnel. */
const STORM_FRONT = synergy('cannon+arc', 'storm-front', 'Storm Front', 'chain', 1.5, 'Crowds', {
  text: 'Each arc jumps on to 3 more enemies, losing 20% of its damage a jump',
  mods: [{ stat: 'cannon+arc.stormJumps', op: 'add', value: 3 }, { stat: 'cannon.blastRadius', op: 'mul', value: 0.6 }],
}, ['cannon+arc.stormFront'], 'Blast radius -40%');
const CAPACITOR = synergy('cannon+arc', 'capacitor-shell', 'Capacitor Shell', 'charge', 3.5, 'Tough groups', {
  text: 'Every 4th shell throws 4 times the arcs, 70 points harder; the others throw none',
  mods: [{ stat: 'arc.jumps', op: 'mul', value: 4 }, { stat: 'arc.jumpShare', op: 'add', value: 70 }],
}, ['cannon+arc.capacitor'], '3 shells in 4 throw no arcs');

const CANNON_ARC: PairDef = {
  id: 'cannon+arc', primary: 'cannon', secondary: 'arc',
  name: 'Charged Shells',
  text: 'Every blast throws arcs of lightning at enemies just outside it.',
  role: 'Reaches the loose edge of a crowd.',
  bullets: [],
  gateway: {
    text: 'Blasts throw arcs at 2 enemies outside them for 30% of the shell; charge per hit x2',
    mods: [{ stat: 'arc.jumpShare', op: 'add', value: -20 }, { stat: 'arc.chargePerHit', op: 'mul', value: 2 }],
    grants: ['cannon+arc.shrapnel', 'arc.charge'],
  },
  stats: [
    // Ruling 5: a blast charges its target and this many of the nearest enemies in it, not every enemy in it.
    { id: 'cannon+arc.chargeTargets', label: 'Enemies a blast charges', base: 3, integer: true, min: 0, conditional: true },
    { id: 'cannon+arc.stormJumps', label: 'Storm Front jumps', base: 0, integer: true, min: 0, conditional: true },
    { id: 'cannon+arc.capEvery', label: 'Shells per capacitor shell', base: 4, integer: true, min: 2, lowerIsBetter: true, conditional: true },
    // Linear: the k-th jump of an arc deals (1 - k x loss) of the arc's damage.
    { id: 'cannon+arc.stormLoss', label: 'Storm Front loss per jump', unit: '%', base: 20, min: 0, max: 100, lowerIsBetter: true, conditional: true },
  ],
  mechanics: [
    { id: 'cannon+arc.shrapnel', name: 'Charged Shells', text: 'Every blast throws arcs at {arc.jumps} enemies outside it, up to {arc.jumpRange} away; each takes {arc.jumpShare} of the shell\'s damage. The shell\'s target and the {cannon+arc.chargeTargets} nearest enemies in the blast gain {arc.chargePerHit} charge; the other enemies in it gain none.', stats: ['arc.jumps', 'arc.jumpRange', 'arc.jumpShare', 'cannon+arc.chargeTargets', 'arc.chargePerHit'] },
    { id: 'cannon+arc.stormFront', name: 'Storm Front', text: 'Each arc jumps on {cannon+arc.stormJumps} more times to new enemies within {arc.jumpRange}; each jump deals {cannon+arc.stormLoss} of the arc\'s damage less than the one before.', stats: ['cannon+arc.stormJumps', 'arc.jumpRange', 'cannon+arc.stormLoss'] },
    { id: 'cannon+arc.capacitor', name: 'Capacitor Shell', text: 'Every {cannon+arc.capEvery}th shell throws its arcs; the other shells throw none.', stats: ['cannon+arc.capEvery'] },
  ],
  nodes: [
    pairLane('cannon+arc', 'Charged Shells', 'charge', (r) => ({ text: `Arc damage +${5 * r} points`, mods: [{ stat: 'arc.jumpShare', op: 'add', value: 5 * r }] })),
    STORM_FRONT,
    CAPACITOR,
    bar(STORM_FRONT, 'steady-storm', 'Steady Storm', 'chain', (r) => ({ text: `Storm Front loss per jump -${3 * r}%`, mods: [{ stat: 'cannon+arc.stormLoss', op: 'add', value: -3 * r }] })),
    bar(CAPACITOR, 'capacitor-charge', 'Capacitor Charge', 'charge', (r) => ({ text: `Capacitor arc damage +${10 * r} points`, mods: [{ stat: 'arc.jumpShare', op: 'add', value: 10 * r }] })),
  ],
};

/* ---------- cannon+beam: Lock-on Shells (the Beam's Lock: beam.lockTime, beam.lockPower) ----------
 * Each shell embeds an emitter that burns its enemy and holds its own Lock on it (x0.75 lock time here, so it
 * fills within the emitter's 3 s). Kept: Lance Emitters (crowds) and Meltdown (one big enemy: an emitter also melts
 * down when a new shell replaces it). Gone: Focused Emitters, Seeded Blast, Stacked Cores. */
const LANCE = synergy('cannon+beam', 'lance-emitters', 'Lance Emitters', 'focus', 1.5, 'Crowds', {
  // Round 2: blast x0.5 -> x0.8.
  text: 'Emitters burn x2 and also burn the nearest other enemy within 4',
  mods: [{ stat: 'cannon+beam.emitter', op: 'mul', value: 2 }, { stat: 'cannon+beam.lanceReach', op: 'add', value: 4 }, { stat: 'cannon.blast', op: 'mul', value: 0.8 }],
}, ['cannon+beam.lance'], 'Blast damage -20%');
const MELTDOWN = synergy('cannon+beam', 'meltdown', 'Meltdown', 'burn', 3.5, 'One big enemy', {
  text: 'Emitters explode for 100% of their burn left when renewed or when their enemy dies',
  mods: [{ stat: 'cannon+beam.meltdown', op: 'add', value: 100 }, { stat: 'cannon+beam.emitter', op: 'mul', value: 0.9 }],
}, ['cannon+beam.meltdown'], 'Emitter burn -10%');

const CANNON_BEAM: PairDef = {
  id: 'cannon+beam', primary: 'cannon', secondary: 'beam',
  name: 'Lock-on Shells',
  text: 'Each shell leaves an emitter that keeps burning its enemy, hotter once it holds Lock.',
  role: 'Damage between slow shots; good on tough enemies.',
  bullets: [],
  gateway: {
    text: 'Shells leave an emitter: 25% of the shell a second, Lock in 3 s, +100% at full Lock',
    mods: [{ stat: 'cannon+beam.emitter', op: 'add', value: 25 }, { stat: 'beam.lockTime', op: 'mul', value: 0.75 }],
    grants: ['cannon+beam.emitter'],
  },
  stats: [
    { id: 'cannon+beam.emitter', label: 'Emitter burn per second', unit: '%', base: 0, min: 0, conditional: true },
    { id: 'cannon+beam.emitterTime', label: 'Emitter time', unit: 's', digits: 1, base: 3, min: 0, conditional: true },
    { id: 'cannon+beam.lockBurn', label: 'Emitter burn at full Lock', unit: '%', base: 100, min: 0, conditional: true },
    { id: 'cannon+beam.lanceReach', label: 'Lance reach', digits: 1, base: 0, min: 0, conditional: true },
    { id: 'cannon+beam.meltdown', label: 'Meltdown explosion', unit: '%', base: 0, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'cannon+beam.emitter', name: 'Lock-on Shells', text: 'Each shell leaves an emitter in the enemy it hits: it burns for {cannon+beam.emitter} of the shell\'s damage per second for {cannon+beam.emitterTime}. It fills Lock over {beam.lockTime}; at full Lock it burns +{cannon+beam.lockBurn} more, scaled by Lock strength ({beam.lockPower}). A new shell renews it.', stats: ['cannon+beam.emitter', 'cannon+beam.emitterTime', 'cannon+beam.lockBurn', 'beam.lockTime', 'beam.lockPower'] },
    { id: 'cannon+beam.lance', name: 'Lance Emitters', text: 'Each emitter also burns the nearest other enemy within {cannon+beam.lanceReach} at the same rate, full-Lock bonus ({beam.lockPower} strength) included.', stats: ['cannon+beam.lanceReach', 'beam.lockPower'] },
    { id: 'cannon+beam.meltdown', name: 'Meltdown', text: 'When an enemy with an emitter dies, or a new shell renews its emitter, the emitter explodes: {cannon+beam.meltdown} of the burn it had left hits its enemy and every enemy within the blast radius ({cannon.blastRadius}).', stats: ['cannon+beam.meltdown', 'cannon.blastRadius'] },
  ],
  nodes: [
    pairLane('cannon+beam', 'Lock-on Shells', 'lock', (r) => ({ text: `Emitter burn at full Lock +${15 * r}%`, mods: [{ stat: 'cannon+beam.lockBurn', op: 'add', value: 15 * r }] })),
    LANCE,
    MELTDOWN,
    bar(LANCE, 'lance-heat', 'Lance Burn', 'focus', (r) => ({ text: `Emitter burn +${5 * r}%`, mods: [{ stat: 'cannon+beam.emitter', op: 'pct', value: 5 * r }] })),
    bar(MELTDOWN, 'hot-meltdown', 'Hot Meltdown', 'burn', (r) => ({ text: `Meltdown explosion +${12 * r}%`, mods: [{ stat: 'cannon+beam.meltdown', op: 'add', value: 12 * r }] })),
  ],
};

/* ---------- cannon+gunner: Rapid Shells (the Gunner's wind-up: gunner.windUp, gunner.windTime, gunner.windHold) ----------
 * The Gunner on a slow gun adds salvos, not a faster stream (ENEMIES_BUILD.md "The six guns"): every attack is a
 * salvo of 2 shells at half damage each, then the cannon's normal pause; the wind-up makes the shells grow (it was
 * fire rate, +30% at full wind-up: the same worth, rate x damage). Kept: Rolling Barrage (crowds: a third shell, the
 * salvo rolls back along the path; it was fire rate x2.6 with half-damage shells, now x2.6 shell damage at the same
 * worth) and Hammer Cycle (one big enemy; it reads the hit counter's gunner.nth, halved by it, and
 * gunner.countPower). Gone: Rattle, Drum Magazine, Double Shot. */
const ROLLING = synergy('cannon+gunner', 'rolling-barrage', 'Rolling Barrage', 'rate', 1.5, 'Crowds', {
  // Round 2 and the guns of 12 December: 3 shells x 2.6 rate x 50% = 3 shells x 130% at the band's rate.
  text: 'Salvos roll back along the path: +1 shell (3), shell damage x2.6',
  mods: [{ stat: 'cannon+gunner.salvo', op: 'add', value: 1 }, { stat: 'cannon+gunner.salvoDamage', op: 'mul', value: 2.6 }],
}, ['cannon+gunner.barrage'], 'Later shells land behind the target');
const HAMMER = synergy('cannon+gunner', 'hammer-cycle', 'Hammer Cycle', 'damage', 3.5, 'One big enemy', {
  // Round 2: 3x -> 2.5x; the lanes pass: 2x (every step of the pairing also raises the tower's damage now).
  text: 'Every 4th shell in a row is a hammer shell: 2x damage, blast radius doubled',
  mods: [{ stat: 'cannon+gunner.hammerMult', op: 'add', value: 2 }, { stat: 'gunner.nth', op: 'mul', value: 0.5 }, { stat: 'gunner.windUp', op: 'mul', value: 0.5 }],
}, ['cannon+gunner.hammer'], 'Wind-up halved');

const CANNON_GUNNER: PairDef = {
  id: 'cannon+gunner', primary: 'cannon', secondary: 'gunner',
  name: 'Rapid Shells',
  text: 'The cannon fires salvos of shells that grow while it keeps firing.',
  role: 'More shells at once, harder in long fights.',
  bullets: [],
  gateway: {
    text: 'Salvos of 2 shells at 50%; over 4 s of firing shells grow +30%; a 2 s pause resets it',
    mods: [
      { stat: 'cannon+gunner.salvo', op: 'add', value: 1 }, { stat: 'cannon+gunner.salvoDamage', op: 'mul', value: 0.5 },
      { stat: 'gunner.windUp', op: 'add', value: 5 }, { stat: 'gunner.windHold', op: 'add', value: 1 },
    ],
    grants: ['cannon+gunner.loader'],
  },
  stats: [
    { id: 'cannon+gunner.salvo', label: 'Shells per salvo', base: 1, integer: true, min: 1 },
    { id: 'cannon+gunner.salvoDamage', label: 'Salvo shell damage', unit: '%', base: 100, min: 0 },
    { id: 'cannon+gunner.hammerMult', label: 'Hammer shell damage', unit: 'x', digits: 1, base: 0, min: 0, conditional: true },
    { id: 'cannon+gunner.hammerRadius', label: 'Hammer shell blast radius', unit: 'x', digits: 1, base: 2, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'cannon+gunner.loader', name: 'Rapid Shells', text: 'Every attack is a salvo of {cannon+gunner.salvo} shells, each with {cannon+gunner.salvoDamage} of the damage, then the cannon\'s normal pause. While the cannon keeps firing, its shells grow over {gunner.windTime} by up to +{gunner.windUp}; a pause longer than {gunner.windHold} resets it.', stats: ['cannon+gunner.salvo', 'cannon+gunner.salvoDamage', 'gunner.windUp', 'gunner.windTime', 'gunner.windHold'] },
    { id: 'cannon+gunner.barrage', name: 'Rolling Barrage', text: 'The salvo rolls back along the path: its first shell lands on the target, each next one on the next enemy behind it within twice the blast radius ({cannon.blastRadius}), or on the target again if there is none.', stats: ['cannon+gunner.salvo', 'cannon.blastRadius'] },
    { id: 'cannon+gunner.hammer', name: 'Hammer Cycle', text: 'Every {gunner.nth}th shell in a row is a hammer shell: {cannon+gunner.hammerMult} damage, scaled by the repeat damage ({gunner.countPower}), and {cannon+gunner.hammerRadius} the blast radius.', stats: ['gunner.nth', 'cannon+gunner.hammerMult', 'cannon+gunner.hammerRadius', 'gunner.countPower'] },
  ],
  nodes: [
    pairLane('cannon+gunner', 'Rapid Shells', 'rate', (r) => ({ text: `Shell growth at full wind-up +${6 * r}%`, mods: [{ stat: 'gunner.windUp', op: 'add', value: 6 * r }] })),
    ROLLING,
    HAMMER,
    bar(ROLLING, 'salvo-power', 'Salvo Power', 'rate', (r) => ({ text: `Salvo shell damage +${6 * r}%`, mods: [{ stat: 'cannon+gunner.salvoDamage', op: 'add', value: 6 * r }] })),
    bar(HAMMER, 'heavier-hammer', 'Heavier Hammer', 'damage', (r) => ({ text: `Hammer shell damage +${r2(0.1 * r)}x`, mods: [{ stat: 'cannon+gunner.hammerMult', op: 'add', value: r2(0.1 * r) }] })),
  ],
};

/* ---------- cannon+missile: Homing Shells (the Missile's pursuit: missile.redirects, missile.seekReach) ----------
 * Shells steer after their target and turn to another when it dies. Kept: Shell Swarm (crowds) and Stalker Shell
 * (enemies spread along the path; neither keystone is for one big enemy). Gone: Seeking Fragments, Hunter Bomblets,
 * Second Pass. */
const STALKER = synergy('cannon+missile', 'stalker-shell', 'Stalker Shell', 'homing', 1.5, 'Spread-out enemies', {
  // Round 2: every shell that lands on its target bounces on (not only after a kill).
  // Fire rate -20% until the guns of 12 December: now damage, at the same worth (the band holds the rhythm).
  text: 'Each shell bounces on to 2 more enemies, landing again with 60% of its damage',
  mods: [{ stat: 'missile.carryOn', op: 'add', value: 2 }, { stat: 'damage', op: 'mul', value: 0.8 }],
}, ['cannon+missile.stalker'], 'Damage -20%');
const SWARM = synergy('cannon+missile', 'shell-swarm', 'Shell Swarm', 'multi', 3.5, 'Crowds', {
  text: 'Each shell splits into 3 guided shells at different enemies, 45% damage each',
  mods: [{ stat: 'cannon+missile.split', op: 'add', value: 2 }, { stat: 'cannon+missile.swarmDamage', op: 'mul', value: 0.45 }, { stat: 'cannon.blastRadius', op: 'mul', value: 0.6 }],
}, ['cannon+missile.swarm'], 'Blast radius -40%');

const CANNON_MISSILE: PairDef = {
  id: 'cannon+missile', primary: 'cannon', secondary: 'missile',
  name: 'Homing Shells',
  text: 'Shells steer onto their target and turn to another if it dies.',
  role: 'No shell lands on empty ground.',
  bullets: [],
  gateway: {
    text: 'Shells steer onto their target and turn to another if it dies; range +10%',
    mods: [{ stat: 'range', op: 'pct', value: 10 }], grants: ['cannon+missile.guided'],
  },
  stats: [
    { id: 'cannon+missile.split', label: 'Swarm shells', base: 1, integer: true, min: 1 },
    // Shell Swarm: each of the shells carries this share of Damage (not a mod of Damage: three shells of 45% are 135%).
    { id: 'cannon+missile.swarmDamage', label: 'Damage per swarm shell', unit: '%', base: 100, min: 0 },
  ],
  mechanics: [
    { id: 'cannon+missile.guided', name: 'Homing Shells', text: 'Shells steer after their target in flight and always land on it, even when it turns or speeds up. A shell whose target dies first turns to another enemy within {missile.seekReach}, up to {missile.redirects} times.', stats: ['missile.redirects', 'missile.seekReach'] },
    { id: 'cannon+missile.stalker', name: 'Stalker Shell', text: 'Every shell that lands on its target bounces on to the nearest enemy it has not hit within {missile.seekReach} and lands again, blast and all, with {missile.carryDamage} of its damage, up to {missile.carryOn} times.', stats: ['missile.carryOn', 'missile.carryDamage', 'missile.seekReach'] },
    { id: 'cannon+missile.swarm', name: 'Shell Swarm', text: 'Each shell splits in flight into {cannon+missile.split} guided shells that seek different enemies, each with {cannon+missile.swarmDamage} of the damage.', stats: ['cannon+missile.split', 'cannon+missile.swarmDamage'] },
  ],
  nodes: [
    pairLane('cannon+missile', 'Homing Shells', 'homing', (r) => ({
      text: `Range +${2 * r}%; re-aims ${1 + r} times`,
      mods: [{ stat: 'range', op: 'pct', value: 2 * r }, { stat: 'missile.redirects', op: 'add', value: r }],
    })),
    STALKER,
    SWARM,
    bar(STALKER, 'hard-bounce', 'Hard Bounce', 'homing', (r) => ({ text: `Bounce damage +${6 * r}%`, mods: [{ stat: 'missile.carryDamage', op: 'add', value: 6 * r }] })),
    bar(SWARM, 'swarm-charge', 'Swarm Charge', 'multi', (r) => ({ text: `Swarm shell damage +${5 * r}%`, mods: [{ stat: 'cannon+missile.swarmDamage', op: 'pct', value: 5 * r }] })),
  ],
};

/* ---------- cannon+railgun: Piercing Shells (the Railgun's pierce: railgun.passes, railgun.passLoss) ----------
 * Shells pierce enemies and explode at the end of their path or inside the target. Kept: Tunnel Shell (crowds in a
 * line) and Breaching Charge (one big enemy). Gone: Blast Channel, Hardened Tip, Kinetic Core. */
const TUNNEL = synergy('cannon+railgun', 'tunnel-shell', 'Tunnel Shell', 'trail', 1.5, 'Lines', {
  text: 'Shells pierce 10 more enemies with no loss; each one explodes 0.4 s later',
  // Fire rate -40% until the guns of 12 December: now damage, at the same worth.
  mods: [{ stat: 'railgun.passes', op: 'add', value: 10 }, { stat: 'railgun.passLoss', op: 'mul', value: 0 }, { stat: 'damage', op: 'mul', value: 0.6 }],
}, ['cannon+railgun.tunnel'], 'Damage -40%');
const BREACHING = synergy('cannon+railgun', 'breaching-charge', 'Breaching Charge', 'armor', 3.5, 'One big enemy', {
  text: 'Shells explode inside the target: it also takes 100% of the blast',
  mods: [{ stat: 'cannon+railgun.innerBlast', op: 'add', value: 100 }, { stat: 'cannon.blastRadius', op: 'mul', value: 0.5 }],
}, ['cannon+railgun.breach'], 'Blast radius halved, no piercing', ['railgun.passThrough', 'cannon+railgun.pierce']);

const CANNON_RAILGUN: PairDef = {
  id: 'cannon+railgun', primary: 'cannon', secondary: 'railgun',
  name: 'Piercing Shells',
  text: 'Shells pierce the first enemy and explode deeper in the line.',
  role: 'Strong where enemies queue up.',
  bullets: [],
  gateway: {
    text: 'Shells pierce 1 enemy and explode at the next, which takes 40% less',
    mods: [{ stat: 'railgun.passLoss', op: 'add', value: 10 }], grants: ['cannon+railgun.pierce'],
  },
  stats: [
    { id: 'cannon+railgun.innerBlast', label: 'Blast inside the target', unit: '%', base: 0, min: 0, conditional: true },
    { id: 'cannon+railgun.tunnelDelay', label: 'Tunnel explosion delay', unit: 's', digits: 1, base: 0.4, min: 0, lowerIsBetter: true, conditional: true },
    { id: 'cannon+railgun.tunnelBlast', label: 'Tunnel explosion', unit: '%', base: 100, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'cannon+railgun.pierce', name: 'Piercing Shells', text: 'Shells pierce up to {railgun.passes} enemies and fly on to explode at the next one they reach: the first enemy takes full damage, each after it {railgun.passLoss} less.', stats: ['railgun.passes', 'railgun.passLoss'] },
    { id: 'cannon+railgun.tunnel', name: 'Tunnel Shell', text: 'Shells fly the whole range and pierce everything; each enemy they pierced explodes {cannon+railgun.tunnelDelay} later with {cannon+railgun.tunnelBlast} of the blast.', stats: ['cannon+railgun.tunnelDelay', 'cannon+railgun.tunnelBlast'] },
    { id: 'cannon+railgun.breach', name: 'Breaching Charge', text: 'Shells bury into the target and explode inside it: the target also takes {cannon+railgun.innerBlast} of the blast, and the blast is thrown forward behind it. The shell stays inside its target, so it pierces nothing.', stats: ['cannon+railgun.innerBlast'] },
  ],
  nodes: [
    pairLane('cannon+railgun', 'Piercing Shells', 'pierce', (r) => ({ text: `Damage lost per enemy pierced -${4 * r}%`, mods: [{ stat: 'railgun.passLoss', op: 'add', value: -4 * r }] })),
    TUNNEL,
    BREACHING,
    bar(TUNNEL, 'tunnel-charge', 'Tunnel Charge', 'trail', (r) => ({ text: `Tunnel explosions +${10 * r}% of the blast`, mods: [{ stat: 'cannon+railgun.tunnelBlast', op: 'add', value: 10 * r }] })),
    bar(BREACHING, 'deep-charge', 'Deep Charge', 'armor', (r) => ({ text: `Blast inside the target +${15 * r}%`, mods: [{ stat: 'cannon+railgun.innerBlast', op: 'add', value: 15 * r }] })),
  ],
};


/* ---------- cannon+plasma: Plasma Shells (Plasma mastery's lent field: plasma.lendShare, lendTime, lendShield) ----------
 * Every blast leaves its crater full of plasma for a moment: a lent field as wide as the blast (mechanics/plasma/
 * shared.ts lendField: x2.5 against shields, the stacking rule). Numbers of the gateway, the lane and the two
 * synergies are the proposal's (PLASMA_PREVIEW.md section 4). DERIVED, not measured (named without a number; nobody
 * tunes them):
 * - the synergies' tradeoffs: Crater Field "Blast damage -20%" as Lance Emitters (the other Cannon crowd synergy that
 *   lays lasting damage pays with its blast); Molten Core "Blast radius halved" as Breaching Charge (the Cannon's
 *   other single-target synergy that puts the shell's effect into its target);
 * - the bars: Deep Craters +4 points of crater field a step (two thirds of the lane's +6); Molten Heat +0.2x
 *   strength a step (+1x at full, half the synergy's own x2). */
const CRATER_FIELD = synergy('cannon+plasma', 'crater-field', 'Crater Field', 'radius', 1.5, 'Crowds', {
  text: 'Crater fields last 3 s and are 50% wider',
  mods: [
    { stat: 'plasma.lendTime', op: 'add', value: 1.5 },
    { stat: 'cannon+plasma.width', op: 'pct', value: 50 },
    { stat: 'cannon.blast', op: 'mul', value: 0.8 },
  ],
}, [], 'Blast damage -20%');
const MOLTEN_CORE = synergy('cannon+plasma', 'molten-core', 'Molten Core', 'burn', 3.5, 'One big enemy', {
  text: 'The shell\'s plasma sticks to its target: the field rides on it for 3 s at double strength',
  mods: [{ stat: 'cannon.blastRadius', op: 'mul', value: 0.5 }],
}, ['cannon+plasma.molten'], 'Blast radius halved');

const PLASMA_SHELLS: PairDef = {
  id: 'cannon+plasma', primary: 'cannon', secondary: 'plasma',
  name: 'Plasma Shells',
  text: 'Every shell leaves its crater full of plasma for a moment.',
  role: 'Lasting damage where the shells land; hurts shields hardest.',
  bullets: [],
  gateway: {
    text: 'The blast leaves a field as wide as itself for 1.5 s: 30% of the shell a second',
    grants: ['cannon+plasma.crater'],
  },
  stats: [
    { id: 'cannon+plasma.width', label: 'Crater field width', unit: '%', base: 100, min: 0, conditional: true },
    { id: 'cannon+plasma.coreTime', label: 'Molten Core duration', unit: 's', digits: 1, base: 3, min: 0, conditional: true },
    { id: 'cannon+plasma.coreStrength', label: 'Molten Core strength', unit: 'x', digits: 1, base: 2, min: 0, conditional: true },
  ],
  mechanics: [
    {
      id: 'cannon+plasma.crater', name: 'Plasma Shells',
      text: 'Every blast leaves a plasma field in its crater for {plasma.lendTime}, {cannon+plasma.width} as wide as the blast ({cannon.blastRadius}): every enemy in it takes {plasma.lendShare} of the shell a second, {plasma.lendShield} against shields.',
      stats: ['plasma.lendTime', 'cannon+plasma.width', 'cannon.blastRadius', 'plasma.lendShare', 'plasma.lendShield'],
    },
    {
      id: 'cannon+plasma.molten', name: 'Molten Core',
      text: 'A shell that lands on an enemy leaves its plasma on it instead of in the crater: the field rides on that enemy for {cannon+plasma.coreTime} at {cannon+plasma.coreStrength} strength. A shell that lands on empty ground leaves its crater field.',
      stats: ['cannon+plasma.coreTime', 'cannon+plasma.coreStrength'],
    },
  ],
  nodes: [
    pairLane('cannon+plasma', 'Plasma Shells', 'radius', (r) => ({ text: `Crater field +${6 * r}% a second`, mods: [{ stat: 'plasma.lendShare', op: 'add', value: 6 * r }] })),
    CRATER_FIELD,
    MOLTEN_CORE,
    bar(CRATER_FIELD, 'deep-craters', 'Deep Craters', 'radius', (r) => ({ text: `Crater field +${4 * r}% a second`, mods: [{ stat: 'plasma.lendShare', op: 'add', value: 4 * r }] })),
    bar(MOLTEN_CORE, 'molten-heat', 'Molten Heat', 'burn', (r) => ({ text: `Molten Core strength +${r2(0.2 * r)}x`, mods: [{ stat: 'cannon+plasma.coreStrength', op: 'add', value: r2(0.2 * r) }] })),
  ],
};

export const PAIRS: PairDef[] = [CANNON_BEAM, CANNON_ARC, CANNON_GUNNER, CANNON_MISSILE, CANNON_RAILGUN, PLASMA_SHELLS];
