// Cannon: primary tree, secondary tree and the five pairings in which it is the PRIMARY weapon.
//
// The Cannon fires heavy explosive shells, slowly. On one target it has less direct DPS than the Gunner
// (240 x 1.5/s = 360 against 480) and pays that back with a blast around every impact.
// Its three paths, each best at one thing (round 2, measured with scripts/rpg-balance.ts and the round's
// scratch profile):
// - Heavy Shells -> Heavy Artillery: BOSSES AND ARMOUR. One huge, slow shell: a ten times harder impact that
//   ignores armour, and a wide blast that stuns.
// - Cluster -> Cluster Cannon: CROWDS. The shell breaks into bomblets, one on each enemy of the group.
// - Siege -> Siege Cannon: RANGE. The longest reach, and shells that hit harder the further they fly.
// As a secondary it lends IMPACT and DETONATION: hits explode, kills explode, build-ups detonate, explosions stun.
//
// Caps the fight needs (no node here reaches them alone, but stacks of other trees could):
// - cannon.crack x cannon.crackStacks (damage taken by a cracked enemy): crack is capped at 20% per stack (StatDef.max);
//   the fight should still cap the product at +100%.
// - range at 30, fire rate at 40/s (the Cannon stays far below: about 5/s with Rolling Barrage).
import type { MechanicDef, Mod, NodeDef, NodeKind, PairDef, PairId, RankDef, Req, StatDef, TreeId, WeaponDef, GlyphId } from '../../contract';
import { RULES } from '../rules';

/* ---------- small helpers (local to this file) ---------- */

const r2 = (v: number) => Math.round(v * 100) / 100;
const signed = (v: number) => (v >= 0 ? `+${r2(v)}` : `-${r2(-v)}`);

interface Place { col: number; row: number; path?: string }

/** An attribute node: `ranks` ranks at 1 point, each rank adding `step` to one stat. */
function attr(
  id: string, name: string, glyph: GlyphId, at: Place, stat: string, op: Mod['op'], step: number,
  label: string, unit: string, requires: Req[], ranks = 3,
): NodeDef {
  const rs: RankDef[] = [];
  for (let i = 1; i <= ranks; i++) {
    rs.push({ text: `${label} ${signed(step * i)}${unit}`, mods: [{ stat, op, value: r2(step * i) }] });
  }
  return { id, kind: 'attribute', name, glyph, ...at, ranks: rs, cost: rs.map(() => 1), requires };
}

/** Any other node, written out. */
function node(
  id: string, kind: NodeKind, name: string, glyph: GlyphId, at: Place, ranks: RankDef[], cost: number[],
  requires: Req[], extra: Partial<Pick<NodeDef, 'grants' | 'revokes' | 'exclusive' | 'tradeoff'>> = {},
): NodeDef {
  return { id, kind, name, glyph, ...at, ranks, cost, requires, ...extra };
}

const P: TreeId = 'p:cannon';
const S: TreeId = 's:cannon';
const ROOT = 'p:cannon/root';
const inPath = (path: string, points: number): Req => ({ tree: P, path, points });

/* ---------- the Cannon's own stats and mechanics ---------- */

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
  { id: 'cannon.airburstReach', label: 'Airburst reach', digits: 1, base: 4, conditional: true },
  { id: 'cannon.crack', label: 'Armour crack per stack', unit: '%', base: 0, min: 0, max: 20, conditional: true },
  { id: 'cannon.crackStacks', label: 'Armour crack stacks', base: 5, integer: true, min: 0, conditional: true },
  { id: 'cannon.plunge', label: 'Long-range bonus per range unit', unit: '%', digits: 1, base: 0, conditional: true },
  { id: 'cannon.giant', label: 'Damage to elites and bosses', unit: '%', base: 0, conditional: true },
  { id: 'cannon.breachEvery', label: 'Shells per breaching round', base: 4, integer: true, min: 2, lowerIsBetter: true, conditional: true },
  { id: 'cannon.breachMult', label: 'Breaching round damage', unit: 'x', digits: 1, base: 3, conditional: true },
  { id: 'cannon.aftershockDelay', label: 'Aftershock delay', unit: 's', digits: 1, base: 0.6, min: 0, lowerIsBetter: true, conditional: true },
  { id: 'cannon.crackTime', label: 'Armour crack fades after', unit: 's', digits: 1, base: 4, min: 0, conditional: true },
  { id: 'cannon.plungeFree', label: 'Plunging Fire starts beyond', digits: 1, base: 8, min: 0, lowerIsBetter: true, conditional: true },
  // The impact of the shell on the enemy it lands on, as a share of Damage: Heavy Artillery x10 (one huge impact),
  // Cluster Cannon x0.65 (the charge goes into the bomblets). Not a mod of Damage, so everything that is a share of
  // "the shell's damage" (blast, bomblets, arcs, emitters, fragments ...) keeps its size and only the impact
  // changes. (The model's direct DPS reads Damage x fire rate: it does not show this stat; see the report.)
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
  { id: 'cannon.airburst', name: 'Airburst', text: 'The shell explodes over the thickest part of the group near its target, up to {cannon.airburstReach} away from it.', stats: ['cannon.airburstReach'] },
  { id: 'cannon.resplit', name: 'Second Breakup', text: '{cannon.resplit} of bomblets split again into two bomblets of half damage before they land.', stats: ['cannon.resplit'] },
  { id: 'cannon.crack', name: 'Armour Crack',
    text: 'Each shell cracks its target: it takes {cannon.crack} more damage from every tower per stack, up to {cannon.crackStacks} stacks. Stacks fade {cannon.crackTime} after the last hit.',
    stats: ['cannon.crack', 'cannon.crackStacks', 'cannon.crackTime'] },
  { id: 'cannon.plunge', name: 'Plunging Fire', text: 'Shells gain {cannon.plunge} damage for every range unit they fly beyond {cannon.plungeFree}.', stats: ['cannon.plunge', 'cannon.plungeFree'] },
  { id: 'cannon.spotter', name: 'Spotter', text: 'Targets the enemy with the most health in range instead of the one furthest along the path, and corrects the fall of the shell: Plunging Fire counts from {cannon.plungeFree}.', stats: ['cannon.plungeFree'] },
  { id: 'cannon.breach', name: 'Breaching Round', text: 'Every {cannon.breachEvery}th shell at the same target deals {cannon.breachMult} damage.', stats: ['cannon.breachEvery', 'cannon.breachMult'] },
  { id: 'cannon.heavyArtillery', name: 'Heavy Artillery', text: 'One huge shell at a time: its impact deals {cannon.shellHit} of the damage to the enemy it lands on, and a crater-wide blast stuns everything it hits for {cannon.stagger}. Its shells and their blasts ignore armour.', stats: ['cannon.shellHit', 'cannon.blastRadius', 'cannon.stagger'] },
  { id: 'cannon.clusterCannon', name: 'Cluster Cannon',
    text: 'The shell breaks apart above its target and rains its {cannon.bomblets} bomblets on the group: one on each enemy within {cannon.scatter}, the rest on the ground around them. The shell\'s impact deals {cannon.shellHit} of the damage.',
    stats: ['cannon.bomblets', 'cannon.bombletDamage', 'cannon.scatter', 'cannon.shellHit'] },
  { id: 'cannon.siegeCannon', name: 'Siege Cannon', text: 'A long siege barrel: shells reach far and hit harder the further they fly, {cannon.plunge} damage for every range unit beyond {cannon.plungeFree}. Its dense shells throw no bomblets.', stats: ['range', 'cannon.plunge', 'cannon.plungeFree'] },
];

/* ---------- primary tree p:cannon (61 points: root 1, paths 15 each, keystones 5 each) ---------- */

const SPEC = 'p:cannon/spec';
// 7 points in the path + 5 for the keystone: a level 12 tower can own it (the data fix).
const keystoneReqs = (path: string): Req[] => [inPath(path, 7), { level: RULES.keystoneLevel }];

const PRIMARY: NodeDef[] = [
  node(ROOT, 'mechanic', 'Cannon', 'cannon', { col: 2.5, row: 0 },
    [{ text: 'Fires heavy shells that explode on impact: 50% of the damage to every other enemy within 4' }], [1], [],
    { grants: ['cannon.blast'] }),

  /* Heavy Shells: one huge slow shell, a wide blast, stun and push-back. 15 points. */
  attr('p:cannon/heavy-charge', 'Heavy Charge', 'damage', { col: 0, row: 1, path: 'heavy' },
    'damage', 'pct', 12, 'Damage', '%', [{ node: ROOT }]),
  attr('p:cannon/wide-blast', 'Wide Blast', 'radius', { col: 1, row: 1, path: 'heavy' },
    'cannon.blastRadius', 'pct', 10, 'Blast radius', '%', [{ node: ROOT }]),
  node('p:cannon/shockwave', 'mechanic', 'Shockwave', 'stagger', { col: 0, row: 2, path: 'heavy' }, [
    { text: 'Enemies caught in the blast are stunned for 0.3 s', mods: [{ stat: 'cannon.stagger', op: 'add', value: 0.3 }] },
    { text: 'Enemies caught in the blast are stunned for 0.6 s', mods: [{ stat: 'cannon.stagger', op: 'add', value: 0.6 }] },
  ], [1, 1], [{ node: 'p:cannon/heavy-charge' }], { grants: ['cannon.shockwave'] }),
  attr('p:cannon/dense-filling', 'Dense Filling', 'blast', { col: 1, row: 3, path: 'heavy' },
    'cannon.blast', 'add', 10, 'Blast damage', ' points of the shell\'s damage', [{ node: 'p:cannon/wide-blast' }]),
  node('p:cannon/aftershock', 'mechanic', 'Aftershock', 'blast', { col: 0, row: 4, path: 'heavy' }, [
    { text: '0.6 s after impact the ground blasts again for 40% of the blast', mods: [{ stat: 'cannon.aftershock', op: 'add', value: 40 }] },
  ], [2], [{ node: 'p:cannon/shockwave' }], { grants: ['cannon.aftershock'] }),
  node('p:cannon/recoil-blast', 'mechanic', 'Recoil Blast', 'stagger', { col: 1, row: 5, path: 'heavy' }, [
    { text: 'The blast pushes enemies 1.5 back along their path', mods: [{ stat: 'cannon.knock', op: 'add', value: 1.5 }] },
    { text: 'The blast pushes enemies 3 back along their path', mods: [{ stat: 'cannon.knock', op: 'add', value: 3 }] },
  ], [1, 1], [{ node: 'p:cannon/dense-filling' }], { grants: ['cannon.knockback'] }),
  node('p:cannon/heavy-artillery', 'keystone', 'Heavy Artillery', 'blast', { col: 0.5, row: 6, path: 'heavy' }, [{
    // Round 2: the boss and armour specialist. Its numbers are the old keystone's (damage x2.6, half the rate, a
    // wider blast) plus a ten times harder impact on the enemy it lands on (cannon.shellHit, not Damage: the
    // blast and every pairing's share of the shell keep their size) and armour ignored.
    text: 'One huge shell: damage x2.6, its impact on the enemy it lands on x10, blast radius x1.5, blast damage +15 points, every blast stuns enemies 0.2 s longer, its shells and their blasts ignore armour. Fire rate x0.5; cannot fire at enemies closer than 6',
    mods: [
      { stat: 'damage', op: 'mul', value: 2.6 }, { stat: 'rate', op: 'mul', value: 0.5 },
      { stat: 'cannon.shellHit', op: 'mul', value: 10 },
      { stat: 'cannon.blastRadius', op: 'mul', value: 1.5 }, { stat: 'cannon.blast', op: 'add', value: 15 },
      { stat: 'cannon.stagger', op: 'add', value: 0.2 }, { stat: 'cannon.minRange', op: 'add', value: 6 },
    ],
  }], [5], keystoneReqs('heavy'), {
    exclusive: SPEC, grants: ['cannon.heavyArtillery', 'cannon.shockwave', 'cannon.deadZone'],
    tradeoff: 'Half as many shells: a crowd of weak enemies takes less than from a Cluster Cannon, and enemies right under the barrel (closer than 6) cannot be hit. Its shells already ignore all armour, so a mastery\'s armour-ignoring nodes add nothing to it.',
  }),

  /* Cluster: shells that break into bomblets over a crowd. 15 points. */
  attr('p:cannon/quick-loader', 'Quick Loader', 'reload', { col: 2, row: 1, path: 'cluster' },
    'rate', 'pct', 12, 'Fire rate', '%', [{ node: ROOT }]),
  node('p:cannon/bomblets', 'mechanic', 'Bomblets', 'split', { col: 3, row: 1, path: 'cluster' }, [
    { text: 'On impact the shell throws 4 bomblets around it, each exploding for 25% of the shell\'s damage', mods: [{ stat: 'cannon.bomblets', op: 'add', value: 4 }] },
  ], [2], [{ node: ROOT }], { grants: ['cannon.bomblets'] }),
  node('p:cannon/airburst', 'mechanic', 'Airburst', 'target', { col: 2, row: 2, path: 'cluster' }, [
    { text: 'The shell explodes over the thickest part of the group near its target, up to 4 away from it' },
  ], [2], [{ node: 'p:cannon/quick-loader' }], { grants: ['cannon.airburst'] }),
  attr('p:cannon/extra-bomblets', 'Packed Casing', 'multi', { col: 3, row: 3, path: 'cluster' },
    'cannon.bomblets', 'add', 1, 'Bomblets', '', [{ node: 'p:cannon/bomblets' }]),
  attr('p:cannon/bomblet-charge', 'Bomblet Charge', 'blast', { col: 2, row: 4, path: 'cluster' },
    'cannon.bombletDamage', 'add', 7, 'Bomblet damage', ' points of the shell\'s damage', [{ node: 'p:cannon/airburst' }, { node: 'p:cannon/bomblets' }]),
  node('p:cannon/second-breakup', 'mechanic', 'Second Breakup', 'split', { col: 3, row: 5, path: 'cluster' }, [
    { text: '25% of bomblets split again into two bomblets of half damage', mods: [{ stat: 'cannon.resplit', op: 'add', value: 25 }] },
    { text: '50% of bomblets split again into two bomblets of half damage', mods: [{ stat: 'cannon.resplit', op: 'add', value: 50 }] },
  ], [1, 1], [{ node: 'p:cannon/extra-bomblets' }], { grants: ['cannon.resplit'] }),
  node('p:cannon/cluster-cannon', 'keystone', 'Cluster Cannon', 'split', { col: 2.5, row: 6, path: 'cluster' }, [{
    // Bomblets are a share of Damage; the shell's own hit is cannon.shellHit of it (not a mod of Damage: the
    // sheet's direct DPS must not read as a loss on the crowd keystone, ruling 7).
    text: 'The shell breaks apart above its target: bomblets +4, bomblet damage +10 points, they scatter 50% wider, one bomblet on each enemy around it and the rest on the ground, fire rate +25%. The shell\'s impact and its blast deal 65%',
    mods: [
      { stat: 'cannon.bomblets', op: 'add', value: 4 }, { stat: 'cannon.bombletDamage', op: 'add', value: 10 },
      { stat: 'cannon.scatter', op: 'mul', value: 1.5 }, { stat: 'rate', op: 'pct', value: 25 },
      { stat: 'cannon.shellHit', op: 'mul', value: 0.65 }, { stat: 'cannon.blast', op: 'mul', value: 0.65 },
    ],
  }], [5], keystoneReqs('cluster'), {
    exclusive: SPEC, grants: ['cannon.clusterCannon', 'cannon.bomblets'],
    tradeoff: 'Made for crowds: an enemy is hit by at most one bomblet, and the shell itself hits for 35% less, so a lone boss takes the shell and a single bomblet.',
  }),

  /* Siege: long range, armour crack, boss breaking. 15 points. */
  attr('p:cannon/long-barrel', 'Long Barrel', 'range', { col: 4, row: 1, path: 'siege' },
    'range', 'pct', 8, 'Range', '%', [{ node: ROOT }]),
  node('p:cannon/armour-crack', 'mechanic', 'Armour Crack', 'armor', { col: 5, row: 1, path: 'siege' }, [
    { text: 'Each shell cracks its target: +2% damage taken from every tower per stack, up to 5 stacks', mods: [{ stat: 'cannon.crack', op: 'add', value: 2 }] },
    { text: 'Each shell cracks its target: +4% damage taken from every tower per stack, up to 5 stacks', mods: [{ stat: 'cannon.crack', op: 'add', value: 4 }] },
    { text: 'Each shell cracks its target: +6% damage taken from every tower per stack, up to 5 stacks', mods: [{ stat: 'cannon.crack', op: 'add', value: 6 }] },
  ], [1, 1, 1], [{ node: ROOT }], { grants: ['cannon.crack'] }),
  node('p:cannon/plunging-fire', 'mechanic', 'Plunging Fire', 'range', { col: 4, row: 2, path: 'siege' }, [
    { text: 'Shells gain 1.5% damage for every range unit they fly beyond 8 (+15% at 18)', mods: [{ stat: 'cannon.plunge', op: 'add', value: 1.5 }] },
  ], [2], [{ node: 'p:cannon/long-barrel' }], { grants: ['cannon.plunge'] }),
  attr('p:cannon/giant-killer', 'Giant Killer', 'damage', { col: 5, row: 3, path: 'siege' },
    'cannon.giant', 'add', 15, 'Damage to elites and bosses', '%', [{ node: 'p:cannon/armour-crack' }]),
  node('p:cannon/spotter', 'mechanic', 'Spotter', 'target', { col: 4, row: 4, path: 'siege' }, [
    // Round 2: the targeting alone was worth nothing measurable (a dead node); the spotter also corrects the fall
    // of the shell, so Plunging Fire pays from 4 range units instead of 8 (a Siege Cannon gains about 18 points).
    { text: 'Targets the enemy with the most health in range; Plunging Fire starts at 4 instead of 8', mods: [{ stat: 'cannon.plungeFree', op: 'add', value: -4 }] },
  ], [1], [{ node: 'p:cannon/plunging-fire' }], { grants: ['cannon.spotter'] }),
  node('p:cannon/breaching-round', 'mechanic', 'Breaching Round', 'pierce', { col: 5, row: 5, path: 'siege' }, [
    { text: 'Every 4th shell at the same target deals 3x damage' },
  ], [3], [{ node: 'p:cannon/giant-killer' }], { grants: ['cannon.breach'] }),
  node('p:cannon/siege-cannon', 'keystone', 'Siege Cannon', 'armor', { col: 4.5, row: 6, path: 'siege' }, [{
    // Round 2: the range specialist. It reaches furthest and hits hardest far away (Plunging Fire +3 points per
    // range unit, granted with it). Its dense shells throw no bomblets (revoked: the Cluster path's bomblet nodes
    // do nothing on it, and its text says so); the crack bonus went (Armour Crack stays the path's own node).
    text: 'A long siege barrel: damage x6.5, range x1.6, shells gain 3% more damage for every range unit they fly beyond 8 (Plunging Fire). Fire rate x0.7; blast radius x0.75; its dense shells throw no bomblets',
    mods: [
      { stat: 'damage', op: 'mul', value: 6.5 }, { stat: 'range', op: 'mul', value: 1.6 },
      { stat: 'cannon.plunge', op: 'add', value: 3 },
      { stat: 'rate', op: 'mul', value: 0.7 }, { stat: 'cannon.blastRadius', op: 'mul', value: 0.75 },
    ],
  }], [5], keystoneReqs('siege'), {
    exclusive: SPEC, grants: ['cannon.siegeCannon', 'cannon.plunge'], revokes: ['cannon.bomblets', 'cannon.resplit'],
    tradeoff: 'Built for distance: the blast covers a quarter less radius, it fires 30% slower, against enemies closer than 8 its shells get no Plunging Fire bonus, and its dense shells throw no bomblets (Bomblets, Packed Casing, Bomblet Charge and Second Breakup do nothing on it).',
  }),
];

/* ---------- the Cannon as a secondary mastery: s:cannon (20 points besides the gateway) ---------- */
// Shared parameters every X+cannon pairing uses: an "explosion" deals cannon.payload % of the hit that set it
// off within cannon.radius; build-ups that end in a detonation need cannon.fuse % of their normal amount.

const SEC_STATS: StatDef[] = [
  { id: 'cannon.payload', label: 'Explosion damage', unit: '%', base: 30, min: 0, conditional: true },
  { id: 'cannon.radius', label: 'Explosion radius', digits: 1, base: 4, min: 0, conditional: true },
  { id: 'cannon.fuse', label: 'Build-up needed to detonate', unit: '%', base: 100, lowerIsBetter: true, min: 20, conditional: true },
  { id: 'cannon.concussion', label: 'Explosion stun', unit: 's', digits: 1, base: 0, min: 0, conditional: true },
  // A share of the KILLING HIT (round 2: no longer of the dead enemy's max health, which grew with the waves by
  // itself), to the nearest cannon.targets enemies.
  { id: 'cannon.deathBlast', label: 'Death explosion', unit: '%', base: 0, min: 0, conditional: true },
  { id: 'cannon.chainLinks', label: 'Chain reaction links', base: 0, integer: true, min: 0, conditional: true },
  // Ruling 5. A death explosion (Volatile, a Chain Reaction link) comes from every kill, and a crowd gives many kills
  // at once: each hits at most this many enemies, the nearest first.
  { id: 'cannon.targets', label: 'Death explosion targets', base: 4, integer: true, min: 1, conditional: true },
  // Ruling 5. An area or piercing primary sets off one explosion per enemy it hits (a Railgun's pierced enemies, an
  // Arc's chain, a missile's warhead): one attack sets off at most this many of the explosions this mastery adds,
  // so they grow with the crowd once (as the primary's own hits do), not with its square.
  { id: 'cannon.perAttack', label: 'Explosions per attack', base: 6, integer: true, min: 1, conditional: true },
];

const SEC_MECHANICS: MechanicDef[] = [
  // The mastery acts on the explosions it ADDS (what its pairing sets off), never on a weapon's own blast (a shell's,
  // a missile's); Volatile acts on every enemy the tower kills.
  { id: 'cannon.explosion', name: 'Explosions', text: 'Explosions this mastery adds (the ones its pairing sets off, never the weapon\'s own blast) deal {cannon.payload} of the hit that set them off to every enemy within {cannon.radius}. One attack sets off at most {cannon.perAttack} of them.', stats: ['cannon.payload', 'cannon.radius', 'cannon.perAttack'] },
  { id: 'cannon.concussion', name: 'Concussion', text: 'Explosions this mastery adds stun the enemies they hit for {cannon.concussion}.', stats: ['cannon.concussion'] },
  { id: 'cannon.volatile', name: 'Volatile', text: 'Every enemy this tower kills, by any of its attacks or explosions, explodes for {cannon.deathBlast} of the killing hit on the {cannon.targets} nearest enemies within {cannon.radius}.', stats: ['cannon.deathBlast', 'cannon.targets', 'cannon.radius'] },
  { id: 'cannon.shortFuse', name: 'Short Fuse', text: 'Build-ups that end in a detonation need {cannon.fuse} of their normal amount: a Gunner\'s count to the next explosive round, a Beam\'s pressure before a rupture. A Missile Launcher, a Railgun and an Arc build up nothing, so it does nothing there.', stats: ['cannon.fuse'] },
  { id: 'cannon.shapedCharge', name: 'Shaped Charge', text: 'Explosions this mastery adds are smaller and harder, and also hit the enemy that set them off.', stats: ['cannon.payload', 'cannon.radius'] },
  { id: 'cannon.chainReaction', name: 'Chain Reaction', text: 'An enemy killed by one of this mastery\'s explosions (an added explosion, a death explosion or a link) explodes too, like the explosion that killed it, on the {cannon.targets} nearest enemies; up to {cannon.chainLinks} links per attack.', stats: ['cannon.chainLinks', 'cannon.targets'] },
];

const SEC_SPEC = 's:cannon/spec';
const SECONDARY: NodeDef[] = [
  node('s:cannon/gateway', 'gateway', 'Cannon Mastery', 'gateway', { col: 2.5, row: 0 },
    [{ text: 'Opens the Cannon mastery: impact and detonation. What it does at once depends on the tower\'s weapon; its nodes act on the explosions it adds, not on the weapon\'s own blast' }],
    [RULES.gateway.cost], [{ level: RULES.gateway.level }], { grants: ['cannon.explosion'] }),
  // Impact: bigger, harder explosions that stun enemies. 6 points.
  attr('s:cannon/payload', 'Payload', 'blast', { col: 1, row: 1, path: 'impact' },
    'cannon.payload', 'add', 10, 'Explosion damage', ' points of the hit (explosions this mastery adds)', [{ node: 's:cannon/gateway' }]),
  attr('s:cannon/wide-charges', 'Wide Charges', 'radius', { col: 0.5, row: 2, path: 'impact' },
    'cannon.radius', 'pct', 15, 'Explosion radius', '% (explosions this mastery adds)', [{ node: 's:cannon/payload' }], 2),
  node('s:cannon/concussion', 'mechanic', 'Concussion', 'stagger', { col: 1.5, row: 3, path: 'impact' }, [
    { text: 'Explosions this mastery adds stun the enemies they hit for 0.4 s', mods: [{ stat: 'cannon.concussion', op: 'add', value: 0.4 }] },
  ], [1], [{ node: 's:cannon/payload' }], { grants: ['cannon.concussion'] }),
  // Detonation: things blow up on death and after a build-up. 6 points.
  node('s:cannon/volatile', 'mechanic', 'Volatile', 'blast', { col: 4, row: 1, path: 'detonation' }, [
    { text: 'Every enemy this tower kills explodes for 40% of the killing hit on the 4 nearest enemies around it', mods: [{ stat: 'cannon.deathBlast', op: 'add', value: 40 }] },
  ], [2], [{ node: 's:cannon/gateway' }], { grants: ['cannon.volatile'] }),
  attr('s:cannon/unstable', 'Unstable Mix', 'overload', { col: 4.5, row: 2, path: 'detonation' },
    'cannon.deathBlast', 'add', 15, 'Death explosions', ' points of the killing hit', [{ node: 's:cannon/volatile' }], 2),
  node('s:cannon/short-fuse', 'mechanic', 'Short Fuse', 'cooldown', { col: 3.5, row: 3, path: 'detonation' }, [
    { text: 'Build-ups that end in a detonation need 15% less (nothing on a Missile Launcher, a Railgun or an Arc)', mods: [{ stat: 'cannon.fuse', op: 'pct', value: -15 }] },
    { text: 'Build-ups that end in a detonation need 30% less (nothing on a Missile Launcher, a Railgun or an Arc)', mods: [{ stat: 'cannon.fuse', op: 'pct', value: -30 }] },
  ], [1, 1], [{ node: 's:cannon/gateway' }], { grants: ['cannon.shortFuse'] }),
  // Keystones: 4 points each, one of the two.
  node('s:cannon/shaped-charge', 'keystone', 'Shaped Charge', 'focus', { col: 1, row: 4 }, [{
    text: 'Explosions this mastery adds deal x2 damage and also hit the enemy that set them off. Explosion radius x0.5',
    mods: [{ stat: 'cannon.payload', op: 'mul', value: 2 }, { stat: 'cannon.radius', op: 'mul', value: 0.5 }],
  }], [4], [{ tree: S, points: 6 }, { level: RULES.keystoneLevel }], {
    exclusive: SEC_SPEC, grants: ['cannon.shapedCharge'],
    tradeoff: 'Explosions cover half the radius: fewer enemies around the target are caught.',
  }),
  node('s:cannon/chain-reaction', 'keystone', 'Chain Reaction', 'chain', { col: 4, row: 4 }, [{
    text: 'An enemy killed by one of this mastery\'s explosions explodes too, up to 3 links in a row. Explosion damage x0.75',
    mods: [{ stat: 'cannon.chainLinks', op: 'add', value: 3 }, { stat: 'cannon.payload', op: 'mul', value: 0.75 }],
  }], [4], [{ tree: S, points: 6 }, { level: RULES.keystoneLevel }], {
    exclusive: SEC_SPEC, grants: ['cannon.chainReaction'],
    tradeoff: 'Each explosion hits 25% softer; it pays off only where kills follow each other.',
  }),
];

/* ---------- weapon ---------- */

export const WEAPON: WeaponDef = {
  id: 'cannon',
  name: 'Cannon',
  noun: 'Shells',
  line: 'Slow, heavy shells that explode on impact. Every shell hits the enemies around its target too.',
  delivery: 'shell',
  base: { damage: 240, rate: 1.5, range: 14, crit: 5, critMult: 2, 'cannon.blast': 50, 'cannon.blastRadius': 4 },
  stats: STATS,
  mechanics: MECHANICS,
  directDps: { formula: 'shots', times: ['cannon.shellHit'], note: 'The shell\'s impact on the enemy it lands on (Damage x "Impact on the target") x fire rate. The blast on other enemies and bomblets are shown apart.' },
  primary: PRIMARY,
  secondary: {
    adds: 'Explosive',
    signature: 'Impact and detonation: hits, kills and build-ups explode',
    paths: [{ id: 'impact', name: 'Impact' }, { id: 'detonation', name: 'Detonation' }],
    stats: SEC_STATS,
    mechanics: SEC_MECHANICS,
    nodes: SECONDARY,
  },
};

/* ---------- pairings: the Cannon as PRIMARY ---------- */
// Every pairing tree has the game's shape: three hybrid nodes in row 0, one per Cannon path, each needing 4 points
// in that path and 3 in the secondary tree; two exclusive keystones side by side in row 2, each needing level 20,
// 8 points in p:cannon, 4 in the secondary tree and 3 in the pairing tree (the data fix: a level 20 tower can own one). Every pairing reads or changes the
// secondary tree's shared numbers (beam.lockTime, arc.jumps, gunner.windUp, missile.seekReach, railgun.passes ...).

const hyReqs = (path: string, secondary: TreeId): Req[] => [inPath(path, 4), { tree: secondary, points: 3 }];
const hkReqs = (pair: PairId): Req[] => [
  { level: RULES.hybridKeystoneLevel }, { tree: P, points: 8 },
  { tree: `s:${pair.split('+')[1]}` as TreeId, points: 4 }, { tree: `x:${pair}`, points: 3 },
];

/* cannon+beam: Thermal Lance (owner's catalogue). Shells embed energy emitters that keep burning. An emitter holds
 * the Beam mastery's Lock on its enemy: it fills over beam.lockTime (x0.75 here, so it fills within the emitter's
 * 3 s) and a full Lock adds its bonus scaled by beam.lockPower, so Quick Lock and Concentrate feed the burn.
 * - Heavy Artillery: few huge shells leave big emitters that burn through the long reload; Focused Emitters and
 *   Meltdown suit it.
 * - Cluster Cannon: the shell itself is weak, so emitters are small; Seeded Blast puts them on the whole crowd.
 * - Siege Cannon: the boss burner: Stacked Cores on one target, and armour crack multiplies every tick. */
const TL: PairId = 'cannon+beam';
const THERMAL_LANCE: PairDef = {
  id: TL, primary: 'cannon', secondary: 'beam',
  name: 'Thermal Lance',
  text: 'Each shell embeds an energy emitter in the enemy it hits. The emitter keeps burning it, and its burn grows as it holds Lock on that enemy.',
  role: 'Damage that keeps going between slow shots; strong against tough enemies.',
  bullets: ['Shells leave burning emitters in enemies', 'Emitters fill Lock and burn harder', 'Turns the reload gap into damage'],
  gateway: {
    text: 'Each shell embeds an emitter in its target: it burns for 25% of the shell\'s damage per second for 3 s and fills Lock in 3 s; at full Lock it burns +100%',
    mods: [{ stat: 'cannon+beam.emitter', op: 'add', value: 25 }, { stat: 'beam.lockTime', op: 'mul', value: 0.75 }],
    grants: ['cannon+beam.emitter'],
  },
  stats: [
    { id: 'cannon+beam.emitter', label: 'Emitter burn per second', unit: '%', base: 0, min: 0, conditional: true },
    { id: 'cannon+beam.emitterTime', label: 'Emitter time', unit: 's', digits: 1, base: 3, min: 0, conditional: true },
    { id: 'cannon+beam.lockBurn', label: 'Emitter burn at full Lock', unit: '%', base: 100, min: 0, conditional: true },
    { id: 'cannon+beam.emitters', label: 'Emitters per enemy', base: 1, integer: true, min: 1, conditional: true },
    { id: 'cannon+beam.seed', label: 'Blast emitter strength', unit: '%', base: 0, min: 0, max: 100, conditional: true },
    { id: 'cannon+beam.lanceReach', label: 'Lance reach', digits: 1, base: 0, min: 0, conditional: true },
    { id: 'cannon+beam.meltdown', label: 'Meltdown explosion', unit: '%', base: 0, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'cannon+beam.emitter', name: 'Embedded Emitter', text: 'Each shell leaves an emitter in the enemy it hits: it burns for {cannon+beam.emitter} of the shell\'s damage per second for {cannon+beam.emitterTime}. It fills Lock over {beam.lockTime}; at full Lock it burns +{cannon+beam.lockBurn} more, scaled by Lock strength ({beam.lockPower}). A new shell renews it.', stats: ['cannon+beam.emitter', 'cannon+beam.emitterTime', 'cannon+beam.lockBurn', 'beam.lockTime', 'beam.lockPower'] },
    { id: 'cannon+beam.cores', name: 'Stacked Cores', text: 'An enemy can carry {cannon+beam.emitters} emitters at once; each burns and fills its own Lock over {beam.lockTime}.', stats: ['cannon+beam.emitters', 'beam.lockTime'] },
    { id: 'cannon+beam.seeding', name: 'Seeded Blast', text: 'Enemies caught in the blast also get an emitter at {cannon+beam.seed} strength.', stats: ['cannon+beam.seed'] },
    { id: 'cannon+beam.lance', name: 'Lance Emitters', text: 'Each emitter also burns the nearest other enemy within {cannon+beam.lanceReach} at the same rate, full-Lock bonus ({beam.lockPower} strength) included.', stats: ['cannon+beam.lanceReach', 'beam.lockPower'] },
    { id: 'cannon+beam.meltdown', name: 'Meltdown', text: 'When an enemy with emitters dies, or a new shell replaces one of its emitters, the emitter explodes: {cannon+beam.meltdown} of the burn it had left hits its enemy and every enemy within the blast radius ({cannon.blastRadius}).', stats: ['cannon+beam.meltdown', 'cannon.blastRadius'] },
  ],
  nodes: [
    node('x:cannon+beam/focused-emitters', 'hybrid', 'Focused Emitters', 'focus', { col: 0.5, row: 0 }, [
      { text: 'Time to full Lock -15%; emitter burn at full Lock +25 points', mods: [{ stat: 'beam.lockTime', op: 'pct', value: -15 }, { stat: 'cannon+beam.lockBurn', op: 'add', value: 25 }] },
      { text: 'Time to full Lock -30%; emitter burn at full Lock +50 points', mods: [{ stat: 'beam.lockTime', op: 'pct', value: -30 }, { stat: 'cannon+beam.lockBurn', op: 'add', value: 50 }] },
    ], [2, 2], hyReqs('heavy', 's:beam')),
    node('x:cannon+beam/seeded-blast', 'hybrid', 'Seeded Blast', 'blast', { col: 2.5, row: 0 }, [
      { text: 'Enemies caught in the blast get an emitter at 30% strength', mods: [{ stat: 'cannon+beam.seed', op: 'add', value: 30 }] },
      { text: 'Enemies caught in the blast get an emitter at 60% strength', mods: [{ stat: 'cannon+beam.seed', op: 'add', value: 60 }] },
    ], [2, 2], hyReqs('cluster', 's:beam'), { grants: ['cannon+beam.seeding'] }),
    node('x:cannon+beam/stacked-cores', 'hybrid', 'Stacked Cores', 'charge', { col: 4.5, row: 0 }, [
      { text: 'An enemy can carry 3 emitters at once, each holding its own Lock', mods: [{ stat: 'cannon+beam.emitters', op: 'add', value: 2 }] },
    ], [3], hyReqs('siege', 's:beam'), { grants: ['cannon+beam.cores'] }),
    node('x:cannon+beam/lance-emitters', 'hybridKeystone', 'Lance Emitters', 'focus', { col: 1.5, row: 2 }, [{
      // Round 2: blast x0.5 -> x0.8. On the Siege path (its own: Stacked Cores) the board fell to 76 once the Siege
      // Cannon lost its bomblets; the lances do not hold a crowd on their own.
      text: 'Emitters become lances: burn x1.6, and each also burns the nearest other enemy within 4. Blast damage x0.8',
      mods: [{ stat: 'cannon+beam.emitter', op: 'mul', value: 1.6 }, { stat: 'cannon+beam.lanceReach', op: 'add', value: 4 }, { stat: 'cannon.blast', op: 'mul', value: 0.8 }],
    }], [5], hkReqs(TL), {
      exclusive: 'x:cannon+beam/keystone', grants: ['cannon+beam.lance'],
      tradeoff: 'The energy goes into the lances: the shell\'s blast deals 20% less.',
    }),
    node('x:cannon+beam/meltdown', 'hybridKeystone', 'Meltdown', 'burn', { col: 3.5, row: 2 }, [{
      // Round 2: an emitter also melts down when a new shell replaces it, so Meltdown works on an enemy that does
      // not die (a boss); before, it only paid on deaths and its shorter emitters made it a loss (-8 to -35%).
      text: 'Emitters melt down: when their enemy dies, or a new shell replaces one, it explodes for 150% of the burn it had left, on its enemy and in the blast radius. Emitter burn x0.9',
      mods: [{ stat: 'cannon+beam.meltdown', op: 'add', value: 150 }, { stat: 'cannon+beam.emitter', op: 'mul', value: 0.9 }],
    }], [5], hkReqs(TL), {
      exclusive: 'x:cannon+beam/keystone', grants: ['cannon+beam.meltdown'],
      tradeoff: 'The emitters spend their energy in bursts: they burn 10% less while they last.',
    }),
  ],
};

/* cannon+arc: Conductive Shrapnel (designed here). Chaining and propagation: the blast carries on as arcs. The arcs
 * are the Arc mastery's jumps: how many (arc.jumps), how far (arc.jumpRange), how hard (arc.jumpShare, set to 30%
 * by the gateway), and their stun is arc.shockTime. The shell's target and the nearest cannon+arc.chargeTargets
 * enemies in its blast also gain Arc charge (x2 per hit; round 2: not every enemy in the blast, which multiplied
 * with the crowd), so the Charge path's discharges work too.
 * - Heavy Artillery: huge shells make huge arcs; Grounding adds a stun to its stun-everything blast.
 * - Cluster Cannon: low shell damage makes weak arcs, but Relay Explosion turns each arc into another explosion.
 * - Siege Cannon: its blast is small, so the arcs are what reach the crowd around a boss; Live Shrapnel adds arcs. */
const CS: PairId = 'cannon+arc';
const CONDUCTIVE_SHRAPNEL: PairDef = {
  id: CS, primary: 'cannon', secondary: 'arc',
  name: 'Conductive Shrapnel',
  text: 'The blast\'s shrapnel is charged: every blast throws arcs at enemies outside it and charges its target and the enemies nearest to it.',
  role: 'Spreads each shell over a wider, looser crowd.',
  bullets: ['Every blast throws arcs beyond its edge', 'Its target and the nearest enemies gain charge', 'Reaches enemies the blast misses'],
  gateway: {
    text: 'Every blast throws arcs at 2 enemies outside it, up to 8 away; each takes 30% of the shell\'s damage. The shell\'s target and the 3 nearest enemies in its blast gain 20 charge (charge per hit x2)',
    mods: [{ stat: 'arc.jumpShare', op: 'add', value: -20 }, { stat: 'arc.chargePerHit', op: 'mul', value: 2 }],
    grants: ['cannon+arc.shrapnel', 'arc.charge'],
  },
  stats: [
    // Ruling 5: a blast charges its target and this many of the nearest enemies in it, not every enemy in it.
    { id: 'cannon+arc.chargeTargets', label: 'Enemies a blast charges', base: 3, integer: true, min: 0, conditional: true },
    { id: 'cannon+arc.relay', label: 'Relay explosion', unit: '%', base: 0, min: 0, conditional: true },
    { id: 'cannon+arc.stormJumps', label: 'Storm Front jumps', base: 0, integer: true, min: 0, conditional: true },
    { id: 'cannon+arc.capEvery', label: 'Shells per capacitor shell', base: 4, integer: true, min: 2, lowerIsBetter: true, conditional: true },
    { id: 'cannon+arc.relayRadius', label: 'Relay explosion radius', digits: 1, base: 2, min: 0, conditional: true },
    // Linear: the k-th jump of an arc deals (1 - k x loss) of the arc's damage.
    { id: 'cannon+arc.stormLoss', label: 'Storm Front loss per jump', unit: '%', base: 20, min: 0, max: 100, lowerIsBetter: true, conditional: true },
  ],
  mechanics: [
    { id: 'cannon+arc.shrapnel', name: 'Conductive Shrapnel', text: 'Every blast throws arcs at {arc.jumps} enemies outside it, up to {arc.jumpRange} away; each takes {arc.jumpShare} of the shell\'s damage. The shell\'s target and the {cannon+arc.chargeTargets} nearest enemies in the blast gain {arc.chargePerHit} charge; the other enemies in it gain none.', stats: ['arc.jumps', 'arc.jumpRange', 'arc.jumpShare', 'cannon+arc.chargeTargets', 'arc.chargePerHit'] },
    { id: 'cannon+arc.relay', name: 'Relay Explosion', text: 'An enemy struck by an arc explodes for {cannon+arc.relay} of the shell\'s damage within {cannon+arc.relayRadius}.', stats: ['cannon+arc.relay', 'cannon+arc.relayRadius'] },
    { id: 'cannon+arc.grounding', name: 'Grounding', text: 'Arcs stun the enemies they strike for {arc.shockTime}, as discharges do.', stats: ['arc.shockTime'] },
    { id: 'cannon+arc.stormFront', name: 'Storm Front', text: 'Each arc jumps on {cannon+arc.stormJumps} more times to new enemies within {arc.jumpRange}; each jump deals {cannon+arc.stormLoss} of the arc\'s damage less than the one before.', stats: ['cannon+arc.stormJumps', 'arc.jumpRange', 'cannon+arc.stormLoss'] },
    { id: 'cannon+arc.capacitor', name: 'Capacitor Shell', text: 'Every {cannon+arc.capEvery}th shell throws its arcs; the other shells throw none.', stats: ['cannon+arc.capEvery'] },
  ],
  nodes: [
    node('x:cannon+arc/grounding', 'hybrid', 'Grounding', 'stagger', { col: 0.5, row: 0 }, [
      { text: 'Arcs and discharges stun for 0.3 s', mods: [{ stat: 'arc.shockTime', op: 'add', value: 0.3 }] },
      { text: 'Arcs and discharges stun for 0.6 s', mods: [{ stat: 'arc.shockTime', op: 'add', value: 0.6 }] },
    ], [2, 2], hyReqs('heavy', 's:arc'), { grants: ['cannon+arc.grounding', 'arc.shock'] }),
    node('x:cannon+arc/relay-explosion', 'hybrid', 'Relay Explosion', 'blast', { col: 2.5, row: 0 }, [
      { text: 'An enemy struck by an arc explodes for 25% of the shell\'s damage within 2', mods: [{ stat: 'cannon+arc.relay', op: 'add', value: 25 }] },
    ], [3], hyReqs('cluster', 's:arc'), { grants: ['cannon+arc.relay'] }),
    node('x:cannon+arc/live-shrapnel', 'hybrid', 'Live Shrapnel', 'chain', { col: 4.5, row: 0 }, [
      { text: 'Arcs per blast +1, jump damage +10 points', mods: [{ stat: 'arc.jumps', op: 'add', value: 1 }, { stat: 'arc.jumpShare', op: 'add', value: 10 }] },
      { text: 'Arcs per blast +2, jump damage +20 points', mods: [{ stat: 'arc.jumps', op: 'add', value: 2 }, { stat: 'arc.jumpShare', op: 'add', value: 20 }] },
    ], [2, 2], hyReqs('siege', 's:arc')),
    node('x:cannon+arc/storm-front', 'hybridKeystone', 'Storm Front', 'chain', { col: 1.5, row: 2 }, [{
      text: 'Each arc jumps on 3 more times to new enemies, each jump dealing 20% of the arc\'s damage less than the one before. Blast radius x0.6',
      mods: [{ stat: 'cannon+arc.stormJumps', op: 'add', value: 3 }, { stat: 'cannon.blastRadius', op: 'mul', value: 0.6 }],
    }], [5], hkReqs(CS), {
      exclusive: 'x:cannon+arc/keystone', grants: ['cannon+arc.stormFront'],
      tradeoff: 'The charge leaves the shell as lightning: its blast shrinks to 60% of its radius.',
    }),
    node('x:cannon+arc/capacitor-shell', 'hybridKeystone', 'Capacitor Shell', 'charge', { col: 3.5, row: 2 }, [{
      text: 'Only every 4th shell throws arcs, but to 4 times as many enemies (jumps x4) and harder (jump damage +70 points)',
      mods: [{ stat: 'arc.jumps', op: 'mul', value: 4 }, { stat: 'arc.jumpShare', op: 'add', value: 70 }],
    }], [5], hkReqs(CS), {
      exclusive: 'x:cannon+arc/keystone', grants: ['cannon+arc.capacitor'],
      tradeoff: 'Three shells in four throw no arcs at all: the damage comes in one burst of lightning, not steadily.',
    }),
  ],
};

/* cannon+gunner: Autoloader (designed here). Repetition and attack frequency: the loader winds up like a gun (the
 * Gunner mastery's wind-up: gunner.windUp, gunner.windTime, gunner.windHold) and the mastery's hit counter
 * (gunner.nth, halved by the gateway: a cannon fires few shells) sets the beat of Rattle, Double Shot and Hammer Cycle.
 * - Heavy Artillery: halved fire rate makes the wind-up precious; Rattle and Hammer Cycle suit its huge shells.
 * - Cluster Cannon: already the fastest Cannon; Drum Magazine and Rolling Barrage turn it into a carpet of bomblets.
 * - Siege Cannon: more shells mean more armour-crack stacks; Double Shot brings Breaching Rounds sooner. */
const AL: PairId = 'cannon+gunner';
const AUTOLOADER: PairDef = {
  id: AL, primary: 'cannon', secondary: 'gunner',
  name: 'Autoloader',
  text: 'A belt-fed loader: the cannon winds up like a gun, so a cannon that keeps firing ends up firing much faster, and its hit counter beats every 4 shells.',
  role: 'More shells in long fights; rewards waves that keep coming.',
  bullets: ['Fire rate winds up while it keeps firing', 'The hit counter counts every 4 shells', 'Strong against long, steady waves'],
  gateway: {
    text: 'Wind-up: while the cannon keeps firing, fire rate climbs over 4 s to +30%; it resets after 2 s without firing. The hit counter counts every 4 shells instead of 8',
    mods: [
      { stat: 'gunner.windUp', op: 'add', value: 5 }, { stat: 'gunner.windHold', op: 'add', value: 1 },
      { stat: 'gunner.nth', op: 'mul', value: 0.5 },
    ],
    grants: ['gunner.windUp'],
  },
  stats: [
    { id: 'cannon+gunner.rattle', label: 'Rattle stun', unit: 's', digits: 1, base: 0, min: 0, conditional: true },
    { id: 'cannon+gunner.salvo', label: 'Shells per salvo', base: 1, integer: true, min: 1 },
    { id: 'cannon+gunner.hammerMult', label: 'Hammer shell damage', unit: 'x', digits: 1, base: 0, min: 0, conditional: true },
    { id: 'cannon+gunner.hammerRadius', label: 'Hammer shell blast radius', unit: 'x', digits: 1, base: 2, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'cannon+gunner.rattle', name: 'Rattle', text: 'Every {gunner.nth}th blast on the same enemy stuns it for {cannon+gunner.rattle}.', stats: ['gunner.nth', 'cannon+gunner.rattle'] },
    { id: 'cannon+gunner.barrage', name: 'Rolling Barrage', text: 'The cannon fires its shells in salvos of {cannon+gunner.salvo} that roll back along the path: the first lands on the target, each next one on the next enemy behind it within twice the blast radius ({cannon.blastRadius}), or on the target again if there is none.', stats: ['cannon+gunner.salvo', 'cannon.blastRadius'] },
    { id: 'cannon+gunner.hammer', name: 'Hammer Cycle', text: 'Every {gunner.nth}th shell in a row is a hammer shell: {cannon+gunner.hammerMult} damage, scaled by the repeat damage ({gunner.countPower}), and {cannon+gunner.hammerRadius} the blast radius.', stats: ['gunner.nth', 'cannon+gunner.hammerMult', 'cannon+gunner.hammerRadius', 'gunner.countPower'] },
  ],
  nodes: [
    node('x:cannon+gunner/rattle', 'hybrid', 'Rattle', 'stagger', { col: 0.5, row: 0 }, [
      { text: 'Every 4th blast on the same enemy (the hit counter) stuns it for 0.6 s', mods: [{ stat: 'cannon+gunner.rattle', op: 'add', value: 0.6 }] },
    ], [3], hyReqs('heavy', 's:gunner'), { grants: ['cannon+gunner.rattle'] }),
    node('x:cannon+gunner/drum-magazine', 'hybrid', 'Drum Magazine', 'ammo', { col: 2.5, row: 0 }, [
      { text: 'Wind-up +15 points (+45% fire rate at full)', mods: [{ stat: 'gunner.windUp', op: 'add', value: 15 }] },
      { text: 'Wind-up +30 points (+60% fire rate at full)', mods: [{ stat: 'gunner.windUp', op: 'add', value: 30 }] },
    ], [2, 2], hyReqs('cluster', 's:gunner')),
    node('x:cannon+gunner/double-shot', 'hybrid', 'Double Shot', 'multi', { col: 4.5, row: 0 }, [
      { text: 'Every 4th shell (the hit counter) is fired twice' },
    ], [3], hyReqs('siege', 's:gunner'), { grants: ['gunner.count'] }),
    node('x:cannon+gunner/rolling-barrage', 'hybridKeystone', 'Rolling Barrage', 'rate', { col: 1.5, row: 2 }, [{
      // Round 2: the salvo rolls back along the path (each shell on the next enemy behind the target), so the blasts
      // cover a column instead of piling on one enemy; the blast radius penalty is gone.
      text: 'Fires its shells in salvos of 3 that roll back along the path, each on the next enemy behind the one before: fire rate x2.6, damage x0.5',
      mods: [
        { stat: 'cannon+gunner.salvo', op: 'add', value: 2 }, { stat: 'rate', op: 'mul', value: 2.6 },
        { stat: 'damage', op: 'mul', value: 0.5 },
      ],
    }], [5], hkReqs(AL), {
      exclusive: 'x:cannon+gunner/keystone', grants: ['cannon+gunner.barrage'],
      tradeoff: 'Each shell carries half the charge, and so do its blast and bomblets: a lone enemy takes only 30% more (2.6 x 0.5), and a Cluster Cannon loses about a third against one tough enemy.',
    }),
    node('x:cannon+gunner/hammer-cycle', 'hybridKeystone', 'Hammer Cycle', 'damage', { col: 3.5, row: 2 }, [{
      // Round 2: 3x -> 2.5x. With Heavy Artillery's harder impact its board reached 171, 11% above the best specialist.
      text: 'Every 4th shell in a row (the hit counter) is a hammer shell: 2.5x damage and twice the blast radius. Wind-up halved',
      mods: [{ stat: 'cannon+gunner.hammerMult', op: 'add', value: 2.5 }, { stat: 'gunner.windUp', op: 'mul', value: 0.5 }],
    }], [5], hkReqs(AL), {
      exclusive: 'x:cannon+gunner/keystone', grants: ['cannon+gunner.hammer'],
      tradeoff: 'The loader spends its effort on the hammer shell: its wind-up is halved.',
    }),
  ],
};

/* cannon+missile: Guided Shells (designed here). Homing and pursuit: shells steer, re-target and fly on. Re-targets
 * and their reach are the Missile mastery's (missile.redirects, missile.seekReach); Stalker Shell is its Relentless
 * Pursuit (missile.carryOn, missile.carryDamage) on a shell.
 * - Heavy Artillery: a huge shell that never misses; Seeking Fragments and Stalker Shell make each one hit again.
 * - Cluster Cannon: Hunter Bomblets send every bomblet to a different enemy, so none land on empty ground.
 * - Siege Cannon: Second Pass and the extra range: a long-range gun that never wastes a slow shell. */
const GS: PairId = 'cannon+missile';
const GUIDED_SHELLS: PairDef = {
  id: GS, primary: 'cannon', secondary: 'missile',
  name: 'Guided Shells',
  text: 'Shells get fins and a seeker: they steer after their target in flight, so fast or turning enemies can no longer slip out of the blast.',
  role: 'Reliable hits on fast enemies; nothing explodes on empty ground.',
  bullets: ['Shells steer after their target', 'A shell whose target dies turns to another', 'Fragments seek out new targets'],
  gateway: {
    text: 'Shells steer after their target and always land on it; a shell whose target dies first turns to another enemy within 8. Range +10%',
    mods: [{ stat: 'range', op: 'pct', value: 10 }], grants: ['cannon+missile.guided'],
  },
  stats: [
    { id: 'cannon+missile.fragments', label: 'Seeking fragments', base: 0, integer: true, min: 0, conditional: true },
    { id: 'cannon+missile.fragmentDamage', label: 'Fragment damage', unit: '%', base: 20, min: 0, conditional: true },
    { id: 'cannon+missile.hunterBomblets', label: 'Hunter bomblet damage', unit: '%', base: 0, min: 0, conditional: true },
    { id: 'cannon+missile.split', label: 'Swarm shells', base: 1, integer: true, min: 1 },
    // Shell Swarm: each of the shells carries this share of Damage (not a mod of Damage: three shells of 45% are 135%,
    // and the sheet's direct DPS must not read -55%, ruling 7).
    { id: 'cannon+missile.swarmDamage', label: 'Damage per swarm shell', unit: '%', base: 100, min: 0 },
  ],
  mechanics: [
    { id: 'cannon+missile.guided', name: 'Guided Shells', text: 'Shells steer after their target in flight and always land on it, even when it turns or speeds up. A shell whose target dies first turns to another enemy within {missile.seekReach}, up to {missile.redirects} times.', stats: ['missile.redirects', 'missile.seekReach'] },
    { id: 'cannon+missile.fragments', name: 'Seeking Fragments', text: 'Every blast throws {cannon+missile.fragments} fragments that home on enemies outside it, within {missile.seekReach}, each for {cannon+missile.fragmentDamage} of the shell\'s damage.', stats: ['cannon+missile.fragments', 'cannon+missile.fragmentDamage', 'missile.seekReach'] },
    { id: 'cannon+missile.hunterBomblets', name: 'Hunter Bomblets', text: 'Bomblets home on separate enemies instead of scattering, with +{cannon+missile.hunterBomblets} points of damage.', stats: ['cannon+missile.hunterBomblets'] },
    { id: 'cannon+missile.stalker', name: 'Stalker Shell', text: 'Every shell that lands on its target bounces on to the nearest enemy it has not hit within {missile.seekReach} and lands again, blast and all, with {missile.carryDamage} of its damage, up to {missile.carryOn} times.', stats: ['missile.carryOn', 'missile.carryDamage', 'missile.seekReach'] },
    { id: 'cannon+missile.swarm', name: 'Shell Swarm', text: 'Each shell splits in flight into {cannon+missile.split} guided shells that seek different enemies, each with {cannon+missile.swarmDamage} of the damage.', stats: ['cannon+missile.split', 'cannon+missile.swarmDamage'] },
  ],
  nodes: [
    node('x:cannon+missile/seeking-fragments', 'hybrid', 'Seeking Fragments', 'homing', { col: 0.5, row: 0 }, [
      { text: 'Every blast throws 2 fragments that home on enemies outside it, each for 20% of the shell\'s damage', mods: [{ stat: 'cannon+missile.fragments', op: 'add', value: 2 }] },
      { text: 'Every blast throws 4 fragments that home on enemies outside it, each for 20% of the shell\'s damage', mods: [{ stat: 'cannon+missile.fragments', op: 'add', value: 4 }] },
    ], [2, 2], hyReqs('heavy', 's:missile'), { grants: ['cannon+missile.fragments'] }),
    node('x:cannon+missile/hunter-bomblets', 'hybrid', 'Hunter Bomblets', 'split', { col: 2.5, row: 0 }, [
      { text: 'Bomblets home on separate enemies, bomblet damage +10 points', mods: [{ stat: 'cannon+missile.hunterBomblets', op: 'add', value: 10 }] },
      { text: 'Bomblets home on separate enemies, bomblet damage +20 points', mods: [{ stat: 'cannon+missile.hunterBomblets', op: 'add', value: 20 }] },
    ], [3, 3], hyReqs('cluster', 's:missile'), { grants: ['cannon+missile.hunterBomblets'] }),
    node('x:cannon+missile/second-pass', 'hybrid', 'Second Pass', 'target', { col: 4.5, row: 0 }, [
      { text: 'Shells re-target 1 more time; range +8%', mods: [{ stat: 'missile.redirects', op: 'add', value: 1 }, { stat: 'range', op: 'pct', value: 8 }] },
    ], [2], hyReqs('siege', 's:missile')),
    node('x:cannon+missile/stalker-shell', 'hybridKeystone', 'Stalker Shell', 'homing', { col: 1.5, row: 2 }, [{
      // Round 2: kill-only fly-ons almost never happened on a Cannon (its blast and bomblets kill, rarely the shell
      // itself): a loss of 11 to 21% in the profile. Now every shell that lands on its target bounces on.
      text: 'Every shell that lands on its target bounces on to the nearest enemy it has not hit and lands again with 60% of its damage, up to 2 times. Fire rate x0.8',
      mods: [{ stat: 'missile.carryOn', op: 'add', value: 2 }, { stat: 'rate', op: 'mul', value: 0.8 }],
    }], [5], hkReqs(GS), {
      exclusive: 'x:cannon+missile/keystone', grants: ['cannon+missile.stalker'],
      tradeoff: 'The heavier guided shell takes longer to load: fire rate -20%, and a lone enemy, a boss, has nobody to bounce on to: it takes 20% less.',
    }),
    node('x:cannon+missile/shell-swarm', 'hybridKeystone', 'Shell Swarm', 'multi', { col: 3.5, row: 2 }, [{
      text: 'Each shell splits in flight into 3 guided shells that seek different enemies, each with 45% of the damage (135% in all). Blast radius x0.6',
      mods: [{ stat: 'cannon+missile.split', op: 'add', value: 2 }, { stat: 'cannon+missile.swarmDamage', op: 'mul', value: 0.45 }, { stat: 'cannon.blastRadius', op: 'mul', value: 0.6 }],
    }], [5], hkReqs(GS), {
      exclusive: 'x:cannon+missile/keystone', grants: ['cannon+missile.swarm'],
      tradeoff: 'Three small shells instead of one: each hits for 45% with a smaller blast, so one target takes less.',
    }),
  ],
};

/* cannon+railgun: Penetrator Shells (designed here). Piercing and penetration: shells pierce enemies and explode at
 * the end of their path or inside the target. How many they pierce and what they lose is the Railgun mastery's
 * (railgun.passes, railgun.passLoss: 40% after the gateway), and its Breach ignores armour on every shell.
 * - Heavy Artillery: Blast Channel puts an explosion at every enemy the huge shell pierces.
 * - Cluster Cannon: Hardened Tip carries the shell deeper, so the bomblets fall at the end of a whole line.
 * - Siege Cannon: Kinetic Core and Breaching Charge: the deepest single-target breaker in the Cannon. */
const PS: PairId = 'cannon+railgun';
const PENETRATOR_SHELLS: PairDef = {
  id: PS, primary: 'cannon', secondary: 'railgun',
  name: 'Penetrator Shells',
  text: 'Shells get a hardened tip: they pierce the first enemy and fly on along the line, exploding at the last enemy they reach.',
  role: 'Hits enemies in a line; carries the blast deep into a column.',
  bullets: ['Shells pierce enemies', 'The blast lands deeper in the line', 'Strong against columns on straight paths'],
  gateway: {
    text: 'Shells pierce 1 enemy (full damage) and fly on to explode at the next one, which takes 60% of the damage (40% lost)',
    mods: [{ stat: 'railgun.passLoss', op: 'add', value: 10 }], grants: ['cannon+railgun.pierce'],
  },
  stats: [
    { id: 'cannon+railgun.channel', label: 'Explosion at each pierced enemy', unit: '%', base: 0, min: 0, conditional: true },
    { id: 'cannon+railgun.kinetic', label: 'Blast damage per enemy pierced', unit: '%', base: 0, min: 0, conditional: true },
    { id: 'cannon+railgun.innerBlast', label: 'Blast inside the target', unit: '%', base: 0, min: 0, conditional: true },
    { id: 'cannon+railgun.channelRadius', label: 'Blast Channel radius', digits: 1, base: 2, min: 0, conditional: true },
    { id: 'cannon+railgun.tunnelDelay', label: 'Tunnel explosion delay', unit: 's', digits: 1, base: 0.4, min: 0, lowerIsBetter: true, conditional: true },
  ],
  mechanics: [
    { id: 'cannon+railgun.pierce', name: 'Penetrator Shells', text: 'Shells pierce up to {railgun.passes} enemies and fly on to explode at the next one they reach: the first enemy takes full damage, each after it {railgun.passLoss} less.', stats: ['railgun.passes', 'railgun.passLoss'] },
    { id: 'cannon+railgun.channel', name: 'Blast Channel', text: 'Every enemy the shell pierces explodes for {cannon+railgun.channel} of the shell\'s damage within {cannon+railgun.channelRadius}.', stats: ['cannon+railgun.channel', 'cannon+railgun.channelRadius'] },
    { id: 'cannon+railgun.kinetic', name: 'Kinetic Core', text: 'The final blast gains {cannon+railgun.kinetic} damage for every enemy the shell pierced.', stats: ['cannon+railgun.kinetic'] },
    { id: 'cannon+railgun.tunnel', name: 'Tunnel Shell', text: 'Shells fly the whole range and pierce everything; each enemy they pierced explodes {cannon+railgun.tunnelDelay} later with the full blast.', stats: ['cannon+railgun.tunnelDelay'] },
    { id: 'cannon+railgun.breach', name: 'Breaching Charge', text: 'Shells bury into the target and explode inside it: the target also takes {cannon+railgun.innerBlast} of the blast, and the blast is thrown forward behind it. The shell stays inside its target, so it pierces nothing: Railgun nodes that add pierced enemies give only their damage bonus here.', stats: ['cannon+railgun.innerBlast'] },
  ],
  nodes: [
    node('x:cannon+railgun/blast-channel', 'hybrid', 'Blast Channel', 'blast', { col: 0.5, row: 0 }, [
      { text: 'Every enemy the shell pierces explodes for 20% of its damage within 2', mods: [{ stat: 'cannon+railgun.channel', op: 'add', value: 20 }] },
      { text: 'Every enemy the shell pierces explodes for 40% of its damage within 2', mods: [{ stat: 'cannon+railgun.channel', op: 'add', value: 40 }] },
    ], [3, 3], hyReqs('heavy', 's:railgun'), { grants: ['cannon+railgun.channel'] }),
    node('x:cannon+railgun/hardened-tip', 'hybrid', 'Hardened Tip', 'pierce', { col: 2.5, row: 0 }, [
      { text: 'Shells pierce 1 more enemy', mods: [{ stat: 'railgun.passes', op: 'add', value: 1 }] },
      { text: 'Shells pierce 2 more enemies', mods: [{ stat: 'railgun.passes', op: 'add', value: 2 }] },
    ], [2, 2], hyReqs('cluster', 's:railgun')),
    node('x:cannon+railgun/kinetic-core', 'hybrid', 'Kinetic Core', 'speed', { col: 4.5, row: 0 }, [
      { text: 'The final blast gains 15% damage for every enemy the shell pierced', mods: [{ stat: 'cannon+railgun.kinetic', op: 'add', value: 15 }] },
    ], [2], hyReqs('siege', 's:railgun'), { grants: ['cannon+railgun.kinetic'] }),
    node('x:cannon+railgun/tunnel-shell', 'hybridKeystone', 'Tunnel Shell', 'trail', { col: 1.5, row: 2 }, [{
      text: 'Shells fly the whole range, pierce 10 more enemies and lose no damage; each enemy they pierce explodes 0.4 s later with the full blast. Fire rate x0.6',
      mods: [{ stat: 'railgun.passes', op: 'add', value: 10 }, { stat: 'railgun.passLoss', op: 'mul', value: 0 }, { stat: 'rate', op: 'mul', value: 0.6 }],
    }], [5], hkReqs(PS), {
      exclusive: 'x:cannon+railgun/keystone', grants: ['cannon+railgun.tunnel'],
      tradeoff: 'A shell that crosses the whole range is slow to load: fire rate -40%. Poor where enemies do not line up.',
    }),
    node('x:cannon+railgun/breaching-charge', 'hybridKeystone', 'Breaching Charge', 'armor', { col: 3.5, row: 2 }, [{
      text: 'Shells bury into the target and explode inside it: the target also takes 100% of the blast. Blast radius x0.5; shells no longer pierce',
      mods: [{ stat: 'cannon+railgun.innerBlast', op: 'add', value: 100 }, { stat: 'cannon.blastRadius', op: 'mul', value: 0.5 }],
    }], [5], hkReqs(PS), {
      exclusive: 'x:cannon+railgun/keystone', grants: ['cannon+railgun.breach'],
      revokes: ['railgun.passThrough', 'cannon+railgun.pierce'],
      tradeoff: 'All the force goes into one enemy: no piercing, and the blast covers half the radius.',
    }),
  ],
};

export const PAIRS: PairDef[] = [THERMAL_LANCE, CONDUCTIVE_SHRAPNEL, AUTOLOADER, GUIDED_SHELLS, PENETRATOR_SHELLS];
