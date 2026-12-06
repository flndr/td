// Cannon: primary tree, secondary tree and the five pairings in which it is the PRIMARY weapon.
//
// The Cannon fires heavy explosive shells, slowly. On one target it has less direct DPS than the Gunner
// (240 x 1.5/s = 360 against 480) and pays that back with a blast around every impact.
// Its three paths:
// - Heavy Shells -> Heavy Artillery: one huge, slow shell with a wide blast that staggers and knocks back.
// - Cluster -> Cluster Cannon: shells that break into bomblets over a crowd.
// - Siege -> Siege Cannon: long range, cracks armour, breaks bosses.
// As a secondary it lends IMPACT and DETONATION: hits explode, kills explode, build-ups detonate, blasts stagger.
//
// Caps the fight needs (no node here reaches them alone, but stacks of other trees could):
// - cannon.crack x cannon.crackStacks (damage taken by a cracked enemy) should be capped at +100%.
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
  requires: Req[], extra: Partial<Pick<NodeDef, 'grants' | 'exclusive' | 'tradeoff'>> = {},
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
  { id: 'cannon.stagger', label: 'Stagger', unit: 's', digits: 1, base: 0, conditional: true },
  { id: 'cannon.knock', label: 'Knockback', digits: 1, base: 0, conditional: true },
  { id: 'cannon.aftershock', label: 'Aftershock', unit: '%', base: 0, conditional: true },
  { id: 'cannon.bomblets', label: 'Bomblets', base: 0, conditional: true },
  { id: 'cannon.bombletDamage', label: 'Bomblet damage', unit: '%', base: 25, conditional: true },
  { id: 'cannon.bombletRadius', label: 'Bomblet blast radius', digits: 1, base: 2, conditional: true },
  { id: 'cannon.scatter', label: 'Bomblet scatter', digits: 1, base: 6, conditional: true },
  { id: 'cannon.resplit', label: 'Bomblets that split again', unit: '%', base: 0, conditional: true },
  { id: 'cannon.airburstReach', label: 'Airburst shift', digits: 1, base: 4, conditional: true },
  { id: 'cannon.crack', label: 'Armour crack per stack', unit: '%', base: 0, conditional: true },
  { id: 'cannon.crackStacks', label: 'Armour crack stacks', base: 5, conditional: true },
  { id: 'cannon.plunge', label: 'Long-range bonus per range unit', unit: '%', digits: 1, base: 0, conditional: true },
  { id: 'cannon.giant', label: 'Damage to elites and bosses', unit: '%', base: 0, conditional: true },
  { id: 'cannon.breachEvery', label: 'Breaching round every', base: 4, conditional: true },
  { id: 'cannon.breachMult', label: 'Breaching round damage', unit: 'x', digits: 1, base: 3, conditional: true },
];

const MECHANICS: MechanicDef[] = [
  { id: 'cannon.blast', name: 'Blast',
    text: 'Shells fly in an arc to where the target will be and explode on impact: every other enemy within {cannon.blastRadius} takes {cannon.blast} of the shell\'s damage. A target that turns or speeds up can slip out of the blast.',
    stats: ['cannon.blast', 'cannon.blastRadius'] },
  { id: 'cannon.shockwave', name: 'Shockwave', text: 'Enemies caught in a blast are stopped for {cannon.stagger}.', stats: ['cannon.stagger'] },
  { id: 'cannon.knockback', name: 'Knockback', text: 'The blast throws enemies {cannon.knock} back along their path.', stats: ['cannon.knock'] },
  { id: 'cannon.aftershock', name: 'Aftershock', text: '0.6 s after impact the ground blasts again, with the same radius, for {cannon.aftershock} of the blast.', stats: ['cannon.aftershock'] },
  { id: 'cannon.deadZone', name: 'Dead zone', text: 'The barrel cannot drop low enough to fire at enemies closer than {cannon.minRange}.', stats: ['cannon.minRange'] },
  { id: 'cannon.bomblets', name: 'Bomblets',
    text: 'On impact the shell throws {cannon.bomblets} bomblets up to {cannon.scatter} around it. Each explodes for {cannon.bombletDamage} of the shell\'s damage within {cannon.bombletRadius}.',
    stats: ['cannon.bomblets', 'cannon.bombletDamage', 'cannon.bombletRadius', 'cannon.scatter'] },
  { id: 'cannon.airburst', name: 'Airburst', text: 'The shell bursts over the thickest part of the group near its target, up to {cannon.airburstReach} away from it.', stats: ['cannon.airburstReach'] },
  { id: 'cannon.resplit', name: 'Second breakup', text: '{cannon.resplit} of bomblets split again into two bomblets of half damage before they land.', stats: ['cannon.resplit'] },
  { id: 'cannon.crack', name: 'Armour crack',
    text: 'Each shell cracks its target: it takes {cannon.crack} more damage from every tower per stack, up to {cannon.crackStacks} stacks. Stacks fade 4 s after the last hit.',
    stats: ['cannon.crack', 'cannon.crackStacks'] },
  { id: 'cannon.plunge', name: 'Plunging fire', text: 'Shells gain {cannon.plunge} damage for every range unit they fly beyond 8.', stats: ['cannon.plunge'] },
  { id: 'cannon.spotter', name: 'Spotter', text: 'Targets the enemy with the most health in range instead of the one furthest along the path.', stats: [] },
  { id: 'cannon.breach', name: 'Breaching round', text: 'Every {cannon.breachEvery}th shell at the same target deals {cannon.breachMult} damage.', stats: ['cannon.breachEvery', 'cannon.breachMult'] },
  { id: 'cannon.heavyArtillery', name: 'Heavy Artillery', text: 'One huge shell at a time: a crater-wide blast that stops everything it hits.', stats: ['cannon.blastRadius', 'cannon.stagger'] },
  { id: 'cannon.clusterCannon', name: 'Cluster Cannon', text: 'The shell breaks apart above its target and rains its bomblets on the whole group.', stats: ['cannon.bomblets', 'cannon.bombletDamage'] },
  { id: 'cannon.siegeCannon', name: 'Siege Cannon', text: 'A long siege barrel: dense shells that crack armour deep and reach far.', stats: ['cannon.crack', 'cannon.crackStacks'] },
];

/* ---------- primary tree p:cannon (61 points: root 1, paths 15 each, keystones 5 each) ---------- */

const SPEC = 'p:cannon/spec';
const keystoneReqs = (path: string): Req[] => [inPath(path, 8), { level: RULES.keystoneLevel }];

const PRIMARY: NodeDef[] = [
  node(ROOT, 'mechanic', 'Cannon', 'cannon', { col: 2.5, row: 0 },
    [{ text: 'Fires heavy shells that explode on impact: 50% of the damage to every other enemy within 1 tile.' }], [1], [],
    { grants: ['cannon.blast'] }),

  /* Heavy Shells: one huge slow shell, a wide blast, stagger and knockback. 15 points. */
  attr('p:cannon/heavy-charge', 'Heavy Charge', 'damage', { col: 0, row: 1, path: 'heavy' },
    'damage', 'pct', 12, 'Damage', '%', [{ node: ROOT }]),
  attr('p:cannon/wide-blast', 'Wide Blast', 'radius', { col: 1, row: 1, path: 'heavy' },
    'cannon.blastRadius', 'pct', 10, 'Blast radius', '%', [{ node: ROOT }]),
  node('p:cannon/shockwave', 'mechanic', 'Shockwave', 'stagger', { col: 0, row: 2, path: 'heavy' }, [
    { text: 'Enemies caught in the blast are stopped for 0.3 s', mods: [{ stat: 'cannon.stagger', op: 'add', value: 0.3 }] },
    { text: 'Enemies caught in the blast are stopped for 0.6 s', mods: [{ stat: 'cannon.stagger', op: 'add', value: 0.6 }] },
  ], [1, 1], [{ node: 'p:cannon/heavy-charge' }], { grants: ['cannon.shockwave'] }),
  attr('p:cannon/dense-filling', 'Dense Filling', 'blast', { col: 1, row: 3, path: 'heavy' },
    'cannon.blast', 'add', 10, 'Blast damage', ' points of the shell\'s damage', [{ node: 'p:cannon/wide-blast' }]),
  node('p:cannon/aftershock', 'mechanic', 'Aftershock', 'blast', { col: 0, row: 4, path: 'heavy' }, [
    { text: '0.6 s after impact the ground blasts again for 40% of the blast', mods: [{ stat: 'cannon.aftershock', op: 'add', value: 40 }] },
  ], [2], [{ node: 'p:cannon/shockwave' }], { grants: ['cannon.aftershock'] }),
  node('p:cannon/recoil-blast', 'mechanic', 'Recoil Blast', 'stagger', { col: 1, row: 5, path: 'heavy' }, [
    { text: 'The blast throws enemies 1.5 units back along their path', mods: [{ stat: 'cannon.knock', op: 'add', value: 1.5 }] },
    { text: 'The blast throws enemies 3 units back along their path', mods: [{ stat: 'cannon.knock', op: 'add', value: 3 }] },
  ], [1, 1], [{ node: 'p:cannon/dense-filling' }], { grants: ['cannon.knockback'] }),
  node('p:cannon/heavy-artillery', 'keystone', 'Heavy Artillery', 'blast', { col: 0.5, row: 6, path: 'heavy' }, [{
    text: 'One huge shell: damage x2.6, blast radius x1.5, blast damage +15 points, every blast stops enemies 0.4 s longer. Fire rate x0.5; cannot fire at enemies closer than 1.5 tiles.',
    mods: [
      { stat: 'damage', op: 'mul', value: 2.6 }, { stat: 'rate', op: 'mul', value: 0.5 },
      { stat: 'cannon.blastRadius', op: 'mul', value: 1.5 }, { stat: 'cannon.blast', op: 'add', value: 15 },
      { stat: 'cannon.stagger', op: 'add', value: 0.4 }, { stat: 'cannon.minRange', op: 'add', value: 6 },
    ],
  }], [5], keystoneReqs('heavy'), {
    exclusive: SPEC, grants: ['cannon.heavyArtillery', 'cannon.shockwave', 'cannon.deadZone'],
    tradeoff: 'Half as many shells: weak enemies soak a whole shell, and enemies right under the barrel (closer than 1.5 tiles) cannot be hit.',
  }),

  /* Cluster: shells that break into bomblets over a crowd. 15 points. */
  attr('p:cannon/quick-loader', 'Quick Loader', 'reload', { col: 2, row: 1, path: 'cluster' },
    'rate', 'pct', 12, 'Fire rate', '%', [{ node: ROOT }]),
  node('p:cannon/bomblets', 'mechanic', 'Bomblets', 'split', { col: 3, row: 1, path: 'cluster' }, [
    { text: 'On impact the shell throws 4 bomblets around it, each exploding for 25% of the shell\'s damage', mods: [{ stat: 'cannon.bomblets', op: 'add', value: 4 }] },
  ], [2], [{ node: ROOT }], { grants: ['cannon.bomblets'] }),
  node('p:cannon/airburst', 'mechanic', 'Airburst', 'target', { col: 2, row: 2, path: 'cluster' }, [
    { text: 'The shell bursts over the thickest part of the group near its target, up to 1 tile away from it' },
  ], [2], [{ node: 'p:cannon/quick-loader' }], { grants: ['cannon.airburst'] }),
  attr('p:cannon/extra-bomblets', 'Packed Casing', 'multi', { col: 3, row: 3, path: 'cluster' },
    'cannon.bomblets', 'add', 1, 'Bomblets', '', [{ node: 'p:cannon/bomblets' }]),
  attr('p:cannon/bomblet-charge', 'Bomblet Charge', 'blast', { col: 2, row: 4, path: 'cluster' },
    'cannon.bombletDamage', 'add', 5, 'Bomblet damage', ' points of the shell\'s damage', [{ node: 'p:cannon/airburst' }, { node: 'p:cannon/bomblets' }]),
  node('p:cannon/second-breakup', 'mechanic', 'Second Breakup', 'split', { col: 3, row: 5, path: 'cluster' }, [
    { text: '25% of bomblets split again into two bomblets of half damage', mods: [{ stat: 'cannon.resplit', op: 'add', value: 25 }] },
    { text: '50% of bomblets split again into two bomblets of half damage', mods: [{ stat: 'cannon.resplit', op: 'add', value: 50 }] },
  ], [1, 1], [{ node: 'p:cannon/extra-bomblets' }], { grants: ['cannon.resplit'] }),
  node('p:cannon/cluster-cannon', 'keystone', 'Cluster Cannon', 'split', { col: 2.5, row: 6, path: 'cluster' }, [{
    text: 'The shell breaks apart above its target: bomblets +4, bomblet damage +10 points, they scatter 50% wider, fire rate +25%. The shell itself deals x0.65 damage.',
    mods: [
      { stat: 'cannon.bomblets', op: 'add', value: 4 }, { stat: 'cannon.bombletDamage', op: 'add', value: 10 },
      { stat: 'cannon.scatter', op: 'mul', value: 1.5 }, { stat: 'rate', op: 'pct', value: 25 },
      { stat: 'damage', op: 'mul', value: 0.65 },
    ],
  }], [5], keystoneReqs('cluster'), {
    exclusive: SPEC, grants: ['cannon.clusterCannon', 'cannon.bomblets'],
    tradeoff: 'Most of the charge goes into the bomblets: the shell itself hits for 35% less, so a lone tough enemy takes less damage.',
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
    { text: 'Targets the enemy with the most health in range' },
  ], [1], [{ node: 'p:cannon/plunging-fire' }], { grants: ['cannon.spotter'] }),
  node('p:cannon/breaching-round', 'mechanic', 'Breaching Round', 'pierce', { col: 5, row: 5, path: 'siege' }, [
    { text: 'Every 4th shell at the same target deals 3x damage' },
  ], [3], [{ node: 'p:cannon/giant-killer' }], { grants: ['cannon.breach'] }),
  node('p:cannon/siege-cannon', 'keystone', 'Siege Cannon', 'armor', { col: 4.5, row: 6, path: 'siege' }, [{
    text: 'A long siege barrel: damage x1.8, range x1.4, each shell cracks armour +4% per stack and up to 3 more stacks. Fire rate x0.7; blast radius x0.5.',
    mods: [
      { stat: 'damage', op: 'mul', value: 1.8 }, { stat: 'range', op: 'mul', value: 1.4 },
      { stat: 'cannon.crack', op: 'add', value: 4 }, { stat: 'cannon.crackStacks', op: 'add', value: 3 },
      { stat: 'rate', op: 'mul', value: 0.7 }, { stat: 'cannon.blastRadius', op: 'mul', value: 0.5 },
    ],
  }], [5], keystoneReqs('siege'), {
    exclusive: SPEC, grants: ['cannon.siegeCannon', 'cannon.crack'],
    tradeoff: 'Dense shells punch instead of spraying: the blast covers half the radius and the cannon fires 30% slower.',
  }),
];

/* ---------- the Cannon as a secondary mastery: s:cannon (20 points besides the gateway) ---------- */
// Shared parameters every X+cannon pairing uses: an "explosion" deals cannon.payload % of the hit that set it
// off within cannon.radius; build-ups that end in a detonation need cannon.fuse % of their normal amount.

const SEC_STATS: StatDef[] = [
  { id: 'cannon.payload', label: 'Explosion damage', unit: '%', base: 30, conditional: true },
  { id: 'cannon.radius', label: 'Explosion radius', digits: 1, base: 4, conditional: true },
  { id: 'cannon.fuse', label: 'Build-up needed to detonate', unit: '%', base: 100, lowerIsBetter: true, conditional: true },
  { id: 'cannon.concussion', label: 'Explosion stagger', unit: 's', digits: 1, base: 0, conditional: true },
  { id: 'cannon.deathBlast', label: 'Death explosion', unit: '%', base: 0, conditional: true },
  { id: 'cannon.chainLinks', label: 'Chain reaction links', base: 0, conditional: true },
];

const SEC_MECHANICS: MechanicDef[] = [
  { id: 'cannon.explosion', name: 'Explosions', text: 'Explosions set off by this tower deal {cannon.payload} of the hit that set them off to every enemy within {cannon.radius}.', stats: ['cannon.payload', 'cannon.radius'] },
  { id: 'cannon.concussion', name: 'Concussion', text: 'Explosions stop the enemies they hit for {cannon.concussion}.', stats: ['cannon.concussion'] },
  { id: 'cannon.volatile', name: 'Volatile', text: 'Enemies this tower kills explode for {cannon.deathBlast} of their max health within {cannon.radius}.', stats: ['cannon.deathBlast', 'cannon.radius'] },
  { id: 'cannon.shortFuse', name: 'Short fuse', text: 'Build-ups that end in a detonation need {cannon.fuse} of their normal amount.', stats: ['cannon.fuse'] },
  { id: 'cannon.shapedCharge', name: 'Shaped charge', text: 'Explosions are smaller and harder, and also hit the enemy that set them off.', stats: ['cannon.payload', 'cannon.radius'] },
  { id: 'cannon.chainReaction', name: 'Chain reaction', text: 'An enemy killed by an explosion explodes too, up to {cannon.chainLinks} links in a row.', stats: ['cannon.chainLinks'] },
];

const SEC_SPEC = 's:cannon/spec';
const SECONDARY: NodeDef[] = [
  node('s:cannon/gateway', 'gateway', 'Cannon mastery', 'gateway', { col: 2.5, row: 0 },
    [{ text: 'Opens the Cannon mastery: impact and detonation. What it does at once depends on the tower\'s weapon.' }],
    [RULES.gateway.cost], [{ level: RULES.gateway.level }], { grants: ['cannon.explosion'] }),
  // Impact: bigger, harder explosions that stop enemies. 6 points.
  attr('s:cannon/payload', 'Payload', 'blast', { col: 1, row: 1, path: 'impact' },
    'cannon.payload', 'add', 10, 'Explosion damage', ' points of the hit', [{ node: 's:cannon/gateway' }]),
  attr('s:cannon/wide-charges', 'Wide Charges', 'radius', { col: 0.5, row: 2, path: 'impact' },
    'cannon.radius', 'pct', 15, 'Explosion radius', '%', [{ node: 's:cannon/payload' }], 2),
  node('s:cannon/concussion', 'mechanic', 'Concussion', 'stagger', { col: 1.5, row: 3, path: 'impact' }, [
    { text: 'Explosions stop the enemies they hit for 0.4 s', mods: [{ stat: 'cannon.concussion', op: 'add', value: 0.4 }] },
  ], [1], [{ node: 's:cannon/payload' }], { grants: ['cannon.concussion'] }),
  // Detonation: things blow up on death and after a build-up. 6 points.
  node('s:cannon/volatile', 'mechanic', 'Volatile', 'blast', { col: 4, row: 1, path: 'detonation' }, [
    { text: 'Enemies this tower kills explode for 10% of their max health around them', mods: [{ stat: 'cannon.deathBlast', op: 'add', value: 10 }] },
  ], [2], [{ node: 's:cannon/gateway' }], { grants: ['cannon.volatile'] }),
  attr('s:cannon/unstable', 'Unstable Mix', 'overload', { col: 4.5, row: 2, path: 'detonation' },
    'cannon.deathBlast', 'add', 5, 'Death explosions', ' points of max health', [{ node: 's:cannon/volatile' }], 2),
  node('s:cannon/short-fuse', 'mechanic', 'Short Fuse', 'cooldown', { col: 3.5, row: 3, path: 'detonation' }, [
    { text: 'Build-ups that end in a detonation need 15% less', mods: [{ stat: 'cannon.fuse', op: 'pct', value: -15 }] },
    { text: 'Build-ups that end in a detonation need 30% less', mods: [{ stat: 'cannon.fuse', op: 'pct', value: -30 }] },
  ], [1, 1], [{ node: 's:cannon/gateway' }], { grants: ['cannon.shortFuse'] }),
  // Keystones: 4 points each, one of the two.
  node('s:cannon/shaped-charge', 'keystone', 'Shaped Charge', 'focus', { col: 1, row: 4 }, [{
    text: 'Explosions deal x2 damage and also hit the enemy that set them off. Explosion radius x0.5.',
    mods: [{ stat: 'cannon.payload', op: 'mul', value: 2 }, { stat: 'cannon.radius', op: 'mul', value: 0.5 }],
  }], [4], [{ tree: S, points: 6 }, { level: RULES.keystoneLevel }], {
    exclusive: SEC_SPEC, grants: ['cannon.shapedCharge'],
    tradeoff: 'Explosions cover half the radius: fewer enemies around the target are caught.',
  }),
  node('s:cannon/chain-reaction', 'keystone', 'Chain Reaction', 'chain', { col: 4, row: 4 }, [{
    text: 'An enemy killed by an explosion explodes too, up to 3 links in a row. Explosion damage x0.75.',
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
  line: 'A heavy gun whose slow shells explode among the enemies.',
  delivery: 'shell',
  base: { damage: 240, rate: 1.5, range: 14, crit: 5, critMult: 2, 'cannon.blast': 50, 'cannon.blastRadius': 4 },
  stats: STATS,
  mechanics: MECHANICS,
  directDps: { formula: 'shots', note: 'Damage x fire rate on the target hit. The blast on other enemies is shown apart.' },
  primary: PRIMARY,
  secondary: {
    signature: 'Impact and detonation: hits, kills and build-ups explode',
    paths: [{ id: 'impact', name: 'Impact' }, { id: 'detonation', name: 'Detonation' }],
    stats: SEC_STATS,
    mechanics: SEC_MECHANICS,
    nodes: SECONDARY,
  },
};

/* ---------- pairings: the Cannon as PRIMARY ---------- */

const hkReqs = (pair: PairId): Req[] => [{ tree: `x:${pair}`, points: 4 }, { level: RULES.hybridKeystoneLevel }];

/* cannon+beam: Thermal Lance (owner's catalogue). Shells embed energy emitters that keep burning.
 * - Heavy Artillery: few huge shells leave big emitters that burn through the long reload; Meltdown turns its
 *   kills into a second blast.
 * - Cluster Cannon: the shell itself is weak, so emitters are small; Seeded Blast puts them on the whole crowd.
 * - Siege Cannon: the boss burner: Stacked Cores on one target, and armour crack multiplies every tick. */
const TL: PairId = 'cannon+beam';
const THERMAL_LANCE: PairDef = {
  id: TL, primary: 'cannon', secondary: 'beam',
  name: 'Thermal Lance',
  text: 'Each shell embeds an energy emitter in the enemy it hits. The emitter keeps burning it, and its burn grows the longer it focuses.',
  role: 'Damage that keeps going between slow shots; strong against tough enemies.',
  bullets: ['Shells leave burning emitters in enemies', 'Burn grows while it lasts', 'Turns the reload gap into damage'],
  gateway: {
    text: 'Each shell embeds an emitter in its target: it burns for 25% of the shell\'s damage per second for 3 s.',
    mods: [{ stat: 'cannon+beam.emitter', op: 'add', value: 25 }], grants: ['cannon+beam.emitter'],
  },
  stats: [
    { id: 'cannon+beam.emitter', label: 'Emitter burn per second', unit: '%', base: 0, conditional: true },
    { id: 'cannon+beam.emitterTime', label: 'Emitter time', unit: 's', digits: 1, base: 3, conditional: true },
    { id: 'cannon+beam.ramp', label: 'Burn growth per second', unit: '%', base: 0, conditional: true },
    { id: 'cannon+beam.emitters', label: 'Emitters per enemy', base: 1, conditional: true },
    { id: 'cannon+beam.seed', label: 'Blast emitter strength', unit: '%', base: 0, conditional: true },
    { id: 'cannon+beam.lanceReach', label: 'Lance reach', digits: 1, base: 0, conditional: true },
    { id: 'cannon+beam.meltdown', label: 'Meltdown burst', unit: '%', base: 0, conditional: true },
  ],
  mechanics: [
    { id: 'cannon+beam.emitter', name: 'Embedded emitter', text: 'Each shell leaves an emitter in the enemy it hits: it burns for {cannon+beam.emitter} of the shell\'s damage per second for {cannon+beam.emitterTime}. A new shell renews it.', stats: ['cannon+beam.emitter', 'cannon+beam.emitterTime'] },
    { id: 'cannon+beam.focus', name: 'Focused emitters', text: 'An emitter\'s burn grows by {cannon+beam.ramp} for every second it has burned.', stats: ['cannon+beam.ramp'] },
    { id: 'cannon+beam.cores', name: 'Stacked cores', text: 'An enemy can carry {cannon+beam.emitters} emitters at once; each burns on its own.', stats: ['cannon+beam.emitters'] },
    { id: 'cannon+beam.seeding', name: 'Seeded blast', text: 'Enemies caught in the blast also get an emitter at {cannon+beam.seed} strength.', stats: ['cannon+beam.seed'] },
    { id: 'cannon+beam.lance', name: 'Thermal lance', text: 'Each emitter also burns the nearest other enemy within {cannon+beam.lanceReach} at the same rate.', stats: ['cannon+beam.lanceReach'] },
    { id: 'cannon+beam.meltdown', name: 'Meltdown', text: 'When an enemy with emitters dies, they burst: {cannon+beam.meltdown} of the burn they had left hits every enemy in the blast radius.', stats: ['cannon+beam.meltdown'] },
  ],
  nodes: [
    node('x:cannon+beam/focused-emitters', 'hybrid', 'Focused Emitters', 'focus', { col: 1, row: 0 }, [
      { text: 'Emitter burn grows 20% for every second it burns', mods: [{ stat: 'cannon+beam.ramp', op: 'add', value: 20 }] },
      { text: 'Emitter burn grows 40% for every second it burns', mods: [{ stat: 'cannon+beam.ramp', op: 'add', value: 40 }] },
    ], [2, 2], [{ tree: P, points: 4 }, { tree: 's:beam', points: 3 }], { grants: ['cannon+beam.focus'] }),
    node('x:cannon+beam/stacked-cores', 'hybrid', 'Stacked Cores', 'charge', { col: 2.5, row: 0 }, [
      { text: 'An enemy can carry 3 emitters at once', mods: [{ stat: 'cannon+beam.emitters', op: 'add', value: 2 }] },
    ], [3], [inPath('siege', 4), { tree: 's:beam', points: 4 }], { grants: ['cannon+beam.cores'] }),
    node('x:cannon+beam/seeded-blast', 'hybrid', 'Seeded Blast', 'blast', { col: 4, row: 0 }, [
      { text: 'Enemies caught in the blast get an emitter at 30% strength', mods: [{ stat: 'cannon+beam.seed', op: 'add', value: 30 }] },
      { text: 'Enemies caught in the blast get an emitter at 60% strength', mods: [{ stat: 'cannon+beam.seed', op: 'add', value: 60 }] },
    ], [2, 2], [{ tree: P, points: 8 }, { tree: 's:beam', points: 5 }], { grants: ['cannon+beam.seeding'] }),
    node('x:cannon+beam/thermal-lance', 'hybridKeystone', 'Thermal Lance', 'focus', { col: 1.5, row: 2 }, [{
      text: 'Emitters become lances: burn x1.6, and each also burns the nearest other enemy within 1 tile. Blast damage x0.5.',
      mods: [{ stat: 'cannon+beam.emitter', op: 'mul', value: 1.6 }, { stat: 'cannon+beam.lanceReach', op: 'add', value: 4 }, { stat: 'cannon.blast', op: 'mul', value: 0.5 }],
    }], [5], hkReqs(TL), {
      exclusive: 'x:cannon+beam/keystone', grants: ['cannon+beam.lance'],
      tradeoff: 'The energy goes into the lances: the shell\'s blast deals half damage.',
    }),
    node('x:cannon+beam/meltdown', 'hybridKeystone', 'Meltdown', 'burn', { col: 3.5, row: 2 }, [{
      text: 'When an enemy with emitters dies, they burst for 150% of the burn they had left in the blast radius. Emitters last 2 s instead of 3.',
      mods: [{ stat: 'cannon+beam.meltdown', op: 'add', value: 150 }, { stat: 'cannon+beam.emitterTime', op: 'add', value: -1 }],
    }], [5], hkReqs(TL), {
      exclusive: 'x:cannon+beam/keystone', grants: ['cannon+beam.meltdown'],
      tradeoff: 'Emitters burn out a third sooner: less steady burn on a target that does not die.',
    }),
  ],
};

/* cannon+arc: Conductive Shrapnel (designed here). Chaining and propagation: the blast carries on as arcs.
 * - Heavy Artillery: huge shells make huge arcs; Grounding adds stagger to its stop-everything blast.
 * - Cluster Cannon: low shell damage makes weak arcs, but Relay Burst turns each arc into another small blast.
 * - Siege Cannon: its blast is small, so the arcs are what reach the crowd around a boss; Capacitor Shell suits
 *   its slow, aimed fire. */
const CS: PairId = 'cannon+arc';
const CONDUCTIVE_SHRAPNEL: PairDef = {
  id: CS, primary: 'cannon', secondary: 'arc',
  name: 'Conductive Shrapnel',
  text: 'The blast\'s shrapnel is charged: every explosion throws arcs at enemies outside it, so the blast reaches past its own edge.',
  role: 'Spreads each shell over a wider, looser crowd.',
  bullets: ['Every blast throws arcs beyond its edge', 'Arcs carry part of the shell\'s damage', 'Reaches enemies the blast misses'],
  gateway: {
    text: 'Every blast throws 2 arcs at enemies outside it, up to 2 tiles away; each deals 30% of the shell\'s damage.',
    mods: [{ stat: 'cannon+arc.arcs', op: 'add', value: 2 }, { stat: 'cannon+arc.arcDamage', op: 'add', value: 30 }],
    grants: ['cannon+arc.shrapnel'],
  },
  stats: [
    { id: 'cannon+arc.arcs', label: 'Arcs per blast', base: 0, conditional: true },
    { id: 'cannon+arc.arcDamage', label: 'Arc damage', unit: '%', base: 0, conditional: true },
    { id: 'cannon+arc.arcReach', label: 'Arc reach', digits: 1, base: 8, conditional: true },
    { id: 'cannon+arc.relay', label: 'Relay burst', unit: '%', base: 0, conditional: true },
    { id: 'cannon+arc.shock', label: 'Arc stagger', unit: 's', digits: 1, base: 0, conditional: true },
    { id: 'cannon+arc.jumps', label: 'Arc jumps', base: 0, conditional: true },
    { id: 'cannon+arc.capEvery', label: 'Capacitor shell every', base: 4, conditional: true },
    { id: 'cannon+arc.capArcs', label: 'Capacitor arcs', base: 0, conditional: true },
  ],
  mechanics: [
    { id: 'cannon+arc.shrapnel', name: 'Conductive shrapnel', text: 'Every blast throws {cannon+arc.arcs} arcs at enemies outside it, up to {cannon+arc.arcReach} away; each deals {cannon+arc.arcDamage} of the shell\'s damage.', stats: ['cannon+arc.arcs', 'cannon+arc.arcDamage', 'cannon+arc.arcReach'] },
    { id: 'cannon+arc.relay', name: 'Relay burst', text: 'An enemy struck by an arc bursts in a half-tile blast for {cannon+arc.relay} of the shell\'s damage.', stats: ['cannon+arc.relay'] },
    { id: 'cannon+arc.grounding', name: 'Grounding', text: 'Arcs stop the enemies they strike for {cannon+arc.shock}.', stats: ['cannon+arc.shock'] },
    { id: 'cannon+arc.stormFront', name: 'Storm front', text: 'Each arc jumps on {cannon+arc.jumps} more times to new enemies, losing 20% of its damage per jump.', stats: ['cannon+arc.jumps'] },
    { id: 'cannon+arc.capacitor', name: 'Capacitor shell', text: 'Every {cannon+arc.capEvery}th shell releases {cannon+arc.capArcs} arcs at full shell damage; the other shells throw none.', stats: ['cannon+arc.capEvery', 'cannon+arc.capArcs'] },
  ],
  nodes: [
    node('x:cannon+arc/live-shrapnel', 'hybrid', 'Live Shrapnel', 'chain', { col: 1, row: 0 }, [
      { text: 'Arcs per blast +1, arc damage +10 points', mods: [{ stat: 'cannon+arc.arcs', op: 'add', value: 1 }, { stat: 'cannon+arc.arcDamage', op: 'add', value: 10 }] },
      { text: 'Arcs per blast +2, arc damage +20 points', mods: [{ stat: 'cannon+arc.arcs', op: 'add', value: 2 }, { stat: 'cannon+arc.arcDamage', op: 'add', value: 20 }] },
    ], [2, 2], [{ tree: P, points: 4 }, { tree: 's:arc', points: 3 }]),
    node('x:cannon+arc/relay-burst', 'hybrid', 'Relay Burst', 'blast', { col: 2.5, row: 0 }, [
      { text: 'An enemy struck by an arc bursts in a small blast for 25% of the shell\'s damage', mods: [{ stat: 'cannon+arc.relay', op: 'add', value: 25 }] },
    ], [3], [inPath('cluster', 4), { tree: 's:arc', points: 4 }], { grants: ['cannon+arc.relay'] }),
    node('x:cannon+arc/grounding', 'hybrid', 'Grounding', 'stagger', { col: 4, row: 0 }, [
      { text: 'Arcs stop the enemies they strike for 0.3 s', mods: [{ stat: 'cannon+arc.shock', op: 'add', value: 0.3 }] },
      { text: 'Arcs stop the enemies they strike for 0.6 s', mods: [{ stat: 'cannon+arc.shock', op: 'add', value: 0.6 }] },
    ], [2, 2], [inPath('heavy', 4), { tree: 's:arc', points: 4 }], { grants: ['cannon+arc.grounding'] }),
    node('x:cannon+arc/storm-front', 'hybridKeystone', 'Storm Front', 'chain', { col: 1.5, row: 2 }, [{
      text: 'Each arc jumps on 3 more times to new enemies, losing 20% per jump. Blast radius x0.6.',
      mods: [{ stat: 'cannon+arc.jumps', op: 'add', value: 3 }, { stat: 'cannon.blastRadius', op: 'mul', value: 0.6 }],
    }], [5], hkReqs(CS), {
      exclusive: 'x:cannon+arc/keystone', grants: ['cannon+arc.stormFront'],
      tradeoff: 'The charge leaves the shell as lightning: its blast shrinks to 60% of its radius.',
    }),
    node('x:cannon+arc/capacitor-shell', 'hybridKeystone', 'Capacitor Shell', 'charge', { col: 3.5, row: 2 }, [{
      text: 'Every 4th shell releases 8 arcs at full shell damage; the other shells throw no arcs.',
      mods: [{ stat: 'cannon+arc.capArcs', op: 'add', value: 8 }],
    }], [5], hkReqs(CS), {
      exclusive: 'x:cannon+arc/keystone', grants: ['cannon+arc.capacitor'],
      tradeoff: 'Three shells in four throw no arcs at all: the damage comes in one burst, not steadily.',
    }),
  ],
};

/* cannon+gunner: Autoloader (designed here). Repetition and attack frequency: the cannon reloads faster the
 * longer it keeps firing, and repeated blasts rattle enemies.
 * - Heavy Artillery: halved fire rate makes the ramp precious; Hammer Cycle stacks on its huge shells.
 * - Cluster Cannon: already the fastest Cannon; Rolling Barrage turns it into a carpet of bomblets.
 * - Siege Cannon: more shells mean more armour-crack stacks and Breaching Rounds come sooner. */
const AL: PairId = 'cannon+gunner';
const AUTOLOADER: PairDef = {
  id: AL, primary: 'cannon', secondary: 'gunner',
  name: 'Autoloader',
  text: 'A belt-fed loader: every shell in a row makes the next reload faster, so a cannon that keeps firing ends up firing much faster.',
  role: 'More shells in long fights; rewards waves that keep coming.',
  bullets: ['Reloads faster with each shell in a row', 'Repeated blasts rattle enemies', 'Strong against long, steady waves'],
  gateway: {
    text: 'Each shell in a row makes reloading 6% faster, up to +30% fire rate after 5 shells; it resets after 2 s without firing.',
    mods: [{ stat: 'cannon+gunner.ramp', op: 'add', value: 6 }, { stat: 'cannon+gunner.rampMax', op: 'add', value: 30 }],
    grants: ['cannon+gunner.autoloader'],
  },
  stats: [
    { id: 'cannon+gunner.ramp', label: 'Fire rate per shell in a row', unit: '%', base: 0, conditional: true },
    { id: 'cannon+gunner.rampMax', label: 'Most fire rate from the loader', unit: '%', base: 0, conditional: true },
    { id: 'cannon+gunner.rattle', label: 'Rattle stop', unit: 's', digits: 1, base: 0, conditional: true },
    { id: 'cannon+gunner.doubleEvery', label: 'Double shot every', base: 0, conditional: true },
    { id: 'cannon+gunner.salvo', label: 'Shells per salvo', base: 1 },
    { id: 'cannon+gunner.hammerEvery', label: 'Hammer shell every', base: 5, conditional: true },
    { id: 'cannon+gunner.hammerMult', label: 'Hammer shell damage', unit: 'x', digits: 1, base: 0, conditional: true },
  ],
  mechanics: [
    { id: 'cannon+gunner.autoloader', name: 'Autoloader', text: 'Each shell in a row makes reloading {cannon+gunner.ramp} faster, up to +{cannon+gunner.rampMax}. It resets after 2 s without firing.', stats: ['cannon+gunner.ramp', 'cannon+gunner.rampMax'] },
    { id: 'cannon+gunner.rattle', name: 'Rattle', text: 'An enemy caught in 3 blasts within 2 s is stopped for {cannon+gunner.rattle}.', stats: ['cannon+gunner.rattle'] },
    { id: 'cannon+gunner.doubleShot', name: 'Double shot', text: 'Every {cannon+gunner.doubleEvery}th shell is fired twice.', stats: ['cannon+gunner.doubleEvery'] },
    { id: 'cannon+gunner.barrage', name: 'Rolling barrage', text: 'The cannon fires salvos of {cannon+gunner.salvo} shells at the same target.', stats: ['cannon+gunner.salvo'] },
    { id: 'cannon+gunner.hammer', name: 'Hammer cycle', text: 'Every {cannon+gunner.hammerEvery}th shell in a row is a hammer shell: {cannon+gunner.hammerMult} damage and twice the blast radius.', stats: ['cannon+gunner.hammerEvery', 'cannon+gunner.hammerMult'] },
  ],
  nodes: [
    node('x:cannon+gunner/drum-magazine', 'hybrid', 'Drum Magazine', 'ammo', { col: 1, row: 0 }, [
      { text: 'The loader can reach +45% fire rate', mods: [{ stat: 'cannon+gunner.rampMax', op: 'add', value: 15 }] },
      { text: 'The loader can reach +60% fire rate', mods: [{ stat: 'cannon+gunner.rampMax', op: 'add', value: 30 }] },
    ], [2, 2], [{ tree: P, points: 4 }, { tree: 's:gunner', points: 3 }]),
    node('x:cannon+gunner/rattle', 'hybrid', 'Rattle', 'stagger', { col: 2.5, row: 0 }, [
      { text: 'An enemy caught in 3 blasts within 2 s is stopped for 0.6 s', mods: [{ stat: 'cannon+gunner.rattle', op: 'add', value: 0.6 }] },
    ], [3], [inPath('heavy', 4), { tree: 's:gunner', points: 4 }], { grants: ['cannon+gunner.rattle'] }),
    node('x:cannon+gunner/double-shot', 'hybrid', 'Double Shot', 'multi', { col: 4, row: 0 }, [
      { text: 'Every 6th shell is fired twice', mods: [{ stat: 'cannon+gunner.doubleEvery', op: 'add', value: 6 }] },
    ], [3], [{ tree: P, points: 8 }, { tree: 's:gunner', points: 5 }], { grants: ['cannon+gunner.doubleShot'] }),
    node('x:cannon+gunner/rolling-barrage', 'hybridKeystone', 'Rolling Barrage', 'rate', { col: 1.5, row: 2 }, [{
      text: 'Fires salvos of 3 lighter shells: fire rate x2.2, damage x0.5, blast radius x0.8.',
      mods: [
        { stat: 'cannon+gunner.salvo', op: 'add', value: 2 }, { stat: 'rate', op: 'mul', value: 2.2 },
        { stat: 'damage', op: 'mul', value: 0.5 }, { stat: 'cannon.blastRadius', op: 'mul', value: 0.8 },
      ],
    }], [5], hkReqs(AL), {
      exclusive: 'x:cannon+gunner/keystone', grants: ['cannon+gunner.barrage'],
      tradeoff: 'Each shell carries half the charge and a smaller blast: weaker against armour, every shell counts less.',
    }),
    node('x:cannon+gunner/hammer-cycle', 'hybridKeystone', 'Hammer Cycle', 'damage', { col: 3.5, row: 2 }, [{
      text: 'Every 5th shell in a row is a hammer shell: 3x damage and twice the blast radius. The loader reaches only half its fire rate.',
      mods: [{ stat: 'cannon+gunner.hammerMult', op: 'add', value: 3 }, { stat: 'cannon+gunner.rampMax', op: 'mul', value: 0.5 }],
    }], [5], hkReqs(AL), {
      exclusive: 'x:cannon+gunner/keystone', grants: ['cannon+gunner.hammer'],
      tradeoff: 'The loader spends its effort on the hammer shell: its fire rate bonus is halved.',
    }),
  ],
};

/* cannon+missile: Guided Shells (designed here). Homing and pursuit: shells steer, fragments seek.
 * - Heavy Artillery: a huge shell that never misses; Stalker Shell makes each one hit two or three times.
 * - Cluster Cannon: Hunter Bomblets send every bomblet to a different enemy, so none land on empty ground.
 * - Siege Cannon: Second Pass and the extra range: a long-range gun that never wastes a slow shell. */
const GS: PairId = 'cannon+missile';
const GUIDED_SHELLS: PairDef = {
  id: GS, primary: 'cannon', secondary: 'missile',
  name: 'Guided Shells',
  text: 'Shells get fins and a seeker: they steer after their target in flight, so fast or turning enemies can no longer slip out of the blast.',
  role: 'Reliable hits on fast enemies; nothing explodes on empty ground.',
  bullets: ['Shells steer after their target', 'Never miss fast or turning enemies', 'Fragments seek out new targets'],
  gateway: {
    text: 'Shells steer after their target and always land on it. Range +10%.',
    mods: [{ stat: 'range', op: 'pct', value: 10 }], grants: ['cannon+missile.guided'],
  },
  stats: [
    { id: 'cannon+missile.fragments', label: 'Seeking fragments', base: 0, conditional: true },
    { id: 'cannon+missile.fragmentDamage', label: 'Fragment damage', unit: '%', base: 20, conditional: true },
    { id: 'cannon+missile.retargetReach', label: 'Second pass reach', digits: 1, base: 8, conditional: true },
    { id: 'cannon+missile.hunterBomblets', label: 'Hunter bomblet damage', unit: '%', base: 0, conditional: true },
    { id: 'cannon+missile.bounces', label: 'Stalker bounces', base: 0, conditional: true },
    { id: 'cannon+missile.bounceDamage', label: 'Stalker bounce damage', unit: '%', base: 60, conditional: true },
    { id: 'cannon+missile.split', label: 'Swarm shells', base: 1 },
  ],
  mechanics: [
    { id: 'cannon+missile.guided', name: 'Guided shells', text: 'Shells steer after their target in flight and always land on it, even when it turns or speeds up.', stats: [] },
    { id: 'cannon+missile.fragments', name: 'Seeking fragments', text: 'Every blast throws {cannon+missile.fragments} fragments that home on enemies outside it, each for {cannon+missile.fragmentDamage} of the shell\'s damage.', stats: ['cannon+missile.fragments', 'cannon+missile.fragmentDamage'] },
    { id: 'cannon+missile.secondPass', name: 'Second pass', text: 'A shell whose target dies in flight turns to the nearest enemy within {cannon+missile.retargetReach}.', stats: ['cannon+missile.retargetReach'] },
    { id: 'cannon+missile.hunterBomblets', name: 'Hunter bomblets', text: 'Bomblets home on separate enemies instead of scattering, with +{cannon+missile.hunterBomblets} points of damage.', stats: ['cannon+missile.hunterBomblets'] },
    { id: 'cannon+missile.stalker', name: 'Stalker shell', text: 'A shell that kills its target leaps to the nearest enemy and explodes again for {cannon+missile.bounceDamage} damage, up to {cannon+missile.bounces} times.', stats: ['cannon+missile.bounces', 'cannon+missile.bounceDamage'] },
    { id: 'cannon+missile.swarm', name: 'Shell swarm', text: 'Each shell splits in flight into {cannon+missile.split} guided shells that seek different enemies.', stats: ['cannon+missile.split'] },
  ],
  nodes: [
    node('x:cannon+missile/seeking-fragments', 'hybrid', 'Seeking Fragments', 'homing', { col: 1, row: 0 }, [
      { text: 'Every blast throws 2 fragments that home on enemies outside it, each for 20% of the shell\'s damage', mods: [{ stat: 'cannon+missile.fragments', op: 'add', value: 2 }] },
      { text: 'Every blast throws 4 fragments that home on enemies outside it, each for 20% of the shell\'s damage', mods: [{ stat: 'cannon+missile.fragments', op: 'add', value: 4 }] },
    ], [2, 2], [{ tree: P, points: 4 }, { tree: 's:missile', points: 3 }], { grants: ['cannon+missile.fragments'] }),
    node('x:cannon+missile/second-pass', 'hybrid', 'Second Pass', 'target', { col: 2.5, row: 0 }, [
      { text: 'A shell whose target dies in flight turns to the nearest enemy within 2 tiles. Range +8%', mods: [{ stat: 'range', op: 'pct', value: 8 }] },
    ], [2], [inPath('siege', 4), { tree: 's:missile', points: 3 }], { grants: ['cannon+missile.secondPass'] }),
    node('x:cannon+missile/hunter-bomblets', 'hybrid', 'Hunter Bomblets', 'split', { col: 4, row: 0 }, [
      { text: 'Bomblets home on separate enemies, bomblet damage +10 points', mods: [{ stat: 'cannon+missile.hunterBomblets', op: 'add', value: 10 }] },
      { text: 'Bomblets home on separate enemies, bomblet damage +20 points', mods: [{ stat: 'cannon+missile.hunterBomblets', op: 'add', value: 20 }] },
    ], [3, 3], [inPath('cluster', 4), { tree: 's:missile', points: 4 }], { grants: ['cannon+missile.hunterBomblets'] }),
    node('x:cannon+missile/stalker-shell', 'hybridKeystone', 'Stalker Shell', 'homing', { col: 1.5, row: 2 }, [{
      text: 'A shell that kills its target leaps to the nearest enemy and explodes again for 60% damage, up to 2 times. Fire rate x0.8.',
      mods: [{ stat: 'cannon+missile.bounces', op: 'add', value: 2 }, { stat: 'rate', op: 'mul', value: 0.8 }],
    }], [5], hkReqs(GS), {
      exclusive: 'x:cannon+missile/keystone', grants: ['cannon+missile.stalker'],
      tradeoff: 'The heavier guided shell takes longer to load: fire rate -20%. Against one tough enemy nothing leaps.',
    }),
    node('x:cannon+missile/shell-swarm', 'hybridKeystone', 'Shell Swarm', 'multi', { col: 3.5, row: 2 }, [{
      text: 'Each shell splits in flight into 3 guided shells that seek different enemies, each with 45% damage. Blast radius x0.6.',
      mods: [{ stat: 'cannon+missile.split', op: 'add', value: 2 }, { stat: 'damage', op: 'mul', value: 0.45 }, { stat: 'cannon.blastRadius', op: 'mul', value: 0.6 }],
    }], [5], hkReqs(GS), {
      exclusive: 'x:cannon+missile/keystone', grants: ['cannon+missile.swarm'],
      tradeoff: 'Three small shells instead of one: each hits for 45% with a smaller blast, so one target takes less.',
    }),
  ],
};

/* cannon+railgun: Penetrator Shells (designed here). Piercing and penetration: shells punch through enemies and
 * explode at the end of their path or inside the target.
 * - Heavy Artillery: Blast Channel puts a blast at every enemy the huge shell passes through.
 * - Cluster Cannon: pierced enemies count as impacts, so the bomblets fall at the end of a whole line.
 * - Siege Cannon: Kinetic Core and Breaching Charge: the deepest single-target breaker in the Cannon. */
const PS: PairId = 'cannon+railgun';
const PENETRATOR_SHELLS: PairDef = {
  id: PS, primary: 'cannon', secondary: 'railgun',
  name: 'Penetrator Shells',
  text: 'Shells get a hardened tip: they punch through the first enemy and fly on along the line, exploding at the last enemy they reach.',
  role: 'Hits enemies in a line; carries the blast deep into a column.',
  bullets: ['Shells punch through enemies', 'The blast lands deeper in the line', 'Strong against columns on straight paths'],
  gateway: {
    text: 'Shells punch through 1 enemy (full damage) and fly on to explode at the next one, which takes 60% of the damage.',
    mods: [{ stat: 'cannon+railgun.pierce', op: 'add', value: 1 }], grants: ['cannon+railgun.pierce'],
  },
  stats: [
    { id: 'cannon+railgun.pierce', label: 'Enemies pierced', base: 0, conditional: true },
    { id: 'cannon+railgun.pierceDamage', label: 'Damage after piercing', unit: '%', base: 60, conditional: true },
    { id: 'cannon+railgun.channel', label: 'Blast at each pierced enemy', unit: '%', base: 0, conditional: true },
    { id: 'cannon+railgun.kinetic', label: 'Blast damage per enemy pierced', unit: '%', base: 0, conditional: true },
    { id: 'cannon+railgun.innerBlast', label: 'Blast inside the target', unit: '%', base: 0, conditional: true },
  ],
  mechanics: [
    { id: 'cannon+railgun.pierce', name: 'Penetrator', text: 'Shells punch through {cannon+railgun.pierce} enemies: the first takes full damage, each after it {cannon+railgun.pierceDamage}. The shell explodes at the last enemy it reaches.', stats: ['cannon+railgun.pierce', 'cannon+railgun.pierceDamage'] },
    { id: 'cannon+railgun.channel', name: 'Blast channel', text: 'Every enemy the shell passes through bursts in a half-tile blast for {cannon+railgun.channel} of the shell\'s damage.', stats: ['cannon+railgun.channel'] },
    { id: 'cannon+railgun.kinetic', name: 'Kinetic core', text: 'The final blast gains {cannon+railgun.kinetic} damage for every enemy the shell pierced.', stats: ['cannon+railgun.kinetic'] },
    { id: 'cannon+railgun.tunnel', name: 'Tunnel shell', text: 'Shells never stop: they fly the whole range and pierce everything; each enemy they passed through explodes 0.4 s later with the full blast.', stats: [] },
    { id: 'cannon+railgun.breach', name: 'Breaching charge', text: 'Shells bury into the target and explode inside it: the target also takes {cannon+railgun.innerBlast} of the blast, and the blast throws forward behind it.', stats: ['cannon+railgun.innerBlast'] },
  ],
  nodes: [
    node('x:cannon+railgun/hardened-tip', 'hybrid', 'Hardened Tip', 'pierce', { col: 1, row: 0 }, [
      { text: 'Shells punch through 1 more enemy', mods: [{ stat: 'cannon+railgun.pierce', op: 'add', value: 1 }] },
      { text: 'Shells punch through 2 more enemies', mods: [{ stat: 'cannon+railgun.pierce', op: 'add', value: 2 }] },
    ], [2, 2], [{ tree: P, points: 4 }, { tree: 's:railgun', points: 3 }]),
    node('x:cannon+railgun/blast-channel', 'hybrid', 'Blast Channel', 'blast', { col: 2.5, row: 0 }, [
      { text: 'Every enemy the shell passes through bursts for 20% of its damage', mods: [{ stat: 'cannon+railgun.channel', op: 'add', value: 20 }] },
      { text: 'Every enemy the shell passes through bursts for 40% of its damage', mods: [{ stat: 'cannon+railgun.channel', op: 'add', value: 40 }] },
    ], [3, 3], [inPath('heavy', 4), { tree: 's:railgun', points: 4 }], { grants: ['cannon+railgun.channel'] }),
    node('x:cannon+railgun/kinetic-core', 'hybrid', 'Kinetic Core', 'speed', { col: 4, row: 0 }, [
      { text: 'The final blast gains 15% damage for every enemy the shell pierced', mods: [{ stat: 'cannon+railgun.kinetic', op: 'add', value: 15 }] },
    ], [2], [inPath('siege', 4), { tree: 's:railgun', points: 4 }], { grants: ['cannon+railgun.kinetic'] }),
    node('x:cannon+railgun/tunnel-shell', 'hybridKeystone', 'Tunnel Shell', 'trail', { col: 1.5, row: 2 }, [{
      text: 'Shells fly the whole range and pierce everything; each enemy they pass through explodes 0.4 s later with the full blast. Fire rate x0.6.',
      mods: [{ stat: 'rate', op: 'mul', value: 0.6 }],
    }], [5], hkReqs(PS), {
      exclusive: 'x:cannon+railgun/keystone', grants: ['cannon+railgun.tunnel'],
      tradeoff: 'A shell that crosses the whole range is slow to load: fire rate -40%. Poor where enemies do not line up.',
    }),
    node('x:cannon+railgun/breaching-charge', 'hybridKeystone', 'Breaching Charge', 'armor', { col: 3.5, row: 2 }, [{
      text: 'Shells bury into the target and explode inside it: the target also takes 100% of the blast. Blast radius x0.5; shells no longer pierce.',
      mods: [
        { stat: 'cannon+railgun.innerBlast', op: 'add', value: 100 },
        { stat: 'cannon.blastRadius', op: 'mul', value: 0.5 }, { stat: 'cannon+railgun.pierce', op: 'mul', value: 0 },
      ],
    }], [5], hkReqs(PS), {
      exclusive: 'x:cannon+railgun/keystone', grants: ['cannon+railgun.breach'],
      tradeoff: 'All the force goes into one enemy: no piercing, and the blast covers half the radius.',
    }),
  ],
};

export const PAIRS: PairDef[] = [THERMAL_LANCE, CONDUCTIVE_SHRAPNEL, AUTOLOADER, GUIDED_SHELLS, PENETRATOR_SHELLS];
