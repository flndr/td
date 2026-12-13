// The tower RPG's data contract. Owner: the lead. Read concept/docs/VISION.md and TOWER_RPG_DESIGN.md first.
// Everyone codes against this file; ask the lead before changing it (additions as optional fields are fine).
//
// The shape in short:
// - A tower has ONE weapon (its primary mastery) and its tree `p:<weapon>`.
// - It may unlock ONE secondary mastery S (another weapon). That opens the tree `s:<S>` (the same for every
//   primary: it grows S's signature mechanic) and the pairing's hybrid tree `x:<P>+<S>`.
// - What S's mechanic does on THIS primary attack is the pairing's business (PairDef): its gateway effect and
//   its hybrid nodes. Pairings are directional: gunner+arc is not arc+gunner.
// - All numbers are stats. A node's rank carries modifiers (Mod) on stats; mechanics are switched on by nodes
//   and their parameters are stats too. One evaluator (src/rpg/model.ts) derives a tower's sheet from its build;
//   the screens and the fight both use it.

/* ---------- weapons ---------- */

export const WEAPON_IDS = ['gunner', 'cannon', 'missile', 'railgun', 'arc', 'beam', 'plasma'] as const;
export type WeaponId = (typeof WEAPON_IDS)[number];

/** Candidates for later. They appear in the roster as "later" and have no data. */
export const LATER_WEAPONS = [
  { id: 'mortar', name: 'Mortar' }, { id: 'scattergun', name: 'Scattergun' },
  { id: 'pulse', name: 'Pulse' }, { id: 'stream', name: 'Stream' }, { id: 'drone', name: 'Drone' },
  { id: 'barrier', name: 'Barrier' }, { id: 'mine', name: 'Mine' },
] as const;

export type PairId = `${WeaponId}+${WeaponId}`;
export type TreeId = `p:${WeaponId}` | `s:${WeaponId}` | `x:${PairId}` | `e:${ElementId}`;
/** `<tree>/<slug>`, for example 'p:gunner/fire-rate', 's:arc/gateway', 'x:gunner+arc/thunderstorm'. Unique. */
export type NodeId = string;

/** The primary paths and their keystones are fixed here so that pairings can refer to them.
 *  Path ids are used in NodeDef.path; the keystone of path P in weapon W is the node `p:<W>/<keystone>`. */
export const PATHS: Record<WeaponId, readonly { id: string; name: string; keystone: string; keystoneName: string }[]> = {
  gunner: [
    { id: 'rapid', name: 'Rapid Fire', keystone: 'gatling', keystoneName: 'Gatling' },
    { id: 'heavy', name: 'Heavy Fire', keystone: 'autocannon', keystoneName: 'Autocannon' },
    { id: 'precision', name: 'Precision', keystone: 'sniper', keystoneName: 'Sniper' },
  ],
  cannon: [
    { id: 'heavy', name: 'Heavy Shells', keystone: 'heavy-artillery', keystoneName: 'Heavy Artillery' },
    { id: 'cluster', name: 'Cluster', keystone: 'cluster-cannon', keystoneName: 'Cluster Cannon' },
    { id: 'siege', name: 'Siege', keystone: 'siege-cannon', keystoneName: 'Siege Cannon' },
  ],
  missile: [
    { id: 'swarm', name: 'Swarm', keystone: 'swarm-launcher', keystoneName: 'Swarm Launcher' },
    { id: 'cruise', name: 'Warhead', keystone: 'cruise-missile', keystoneName: 'Cruise Missile' },
    { id: 'seeker', name: 'Guidance', keystone: 'seeker-battery', keystoneName: 'Seeker Battery' },
  ],
  railgun: [
    { id: 'velocity', name: 'Velocity', keystone: 'hypervelocity', keystoneName: 'Hypervelocity' },
    { id: 'mass', name: 'Mass', keystone: 'mass-driver', keystoneName: 'Mass Driver' },
    { id: 'multi', name: 'Rails', keystone: 'multi-rail', keystoneName: 'Multi-Rail' },
  ],
  arc: [
    { id: 'chain', name: 'Chaining', keystone: 'chain-lightning', keystoneName: 'Chain Lightning' },
    { id: 'voltage', name: 'Heavy Current', keystone: 'high-voltage', keystoneName: 'Heavy Arc' },
    { id: 'network', name: 'Network', keystone: 'tesla-network', keystoneName: 'Arc Network' },
  ],
  beam: [
    { id: 'focus', name: 'Focus', keystone: 'focused-laser', keystoneName: 'Focused Laser' },
    { id: 'sweep', name: 'Sweep', keystone: 'sweeping-laser', keystoneName: 'Sweeping Laser' },
    { id: 'pulse', name: 'Pulse', keystone: 'pulsed-laser', keystoneName: 'Pulsed Laser' },
  ],
  plasma: [
    { id: 'heavy', name: 'Heavy Plasma', keystone: 'lance', keystoneName: 'Plasma Lance' },
    { id: 'containment', name: 'Containment', keystone: 'field', keystoneName: 'Plasma Field' },
    { id: 'flurry', name: 'Flurry', keystone: 'storm', keystoneName: 'Plasma Storm' },
  ],
};

/* ---------- stats ---------- */

/** A stat id. Core stats (below) exist on every weapon. Others are declared by the weapon, secondary tree or
 *  pairing that owns them, with the owner as prefix: 'gunner.spinMax', 'arc.jumps', 'gunner+arc.chargePerHit'. */
export type StatId = string;

export interface StatDef {
  id: StatId;
  label: string;
  /** Printed after the number: '/s', '%', 'x', 's', '' ... Range is in range units (RANGE_UNITS_PER_TILE). */
  unit?: string;
  /** Decimals when printed. Default 0. */
  digits?: number;
  /** Value before any modifier, for stats that are not in WeaponDef.base (mechanic parameters). */
  base?: number;
  lowerIsBetter?: boolean;
  /** Limits applied after all modifiers (crit and stun chances at 100, counts at 0 or more ...). */
  min?: number;
  max?: number;
  /** A count: rounded down after all modifiers. */
  integer?: boolean;
  /** True for anything that is not guaranteed on every attack (chains, areas, stacks, procs). Such stats are
   *  shown apart from the direct numbers and never enter direct DPS. */
  conditional?: boolean;
}

/** On every weapon. `dps` is derived by the model: damage x rate for weapons that fire shots; a weapon whose
 *  direct damage works differently (a continuous beam) says how in WeaponDef.directDps. */
export const CORE_STATS: readonly StatDef[] = [
  { id: 'damage', label: 'Damage' },
  { id: 'rate', label: 'Fire rate', unit: '/s', digits: 1, min: 0.1, max: 40 },
  { id: 'range', label: 'Range', digits: 1 },
  { id: 'crit', label: 'Crit chance', unit: '%', min: 0, max: 100 },
  { id: 'critMult', label: 'Crit damage', unit: 'x', digits: 1 },
];
export const RANGE_UNITS_PER_TILE = 4;

/** value of a stat = (base + sum of 'add') x (1 + sum of 'pct' / 100) x product of 'mul'. */
export interface Mod { stat: StatId; op: 'add' | 'pct' | 'mul'; value: number }

/* ---------- mechanics ---------- */

/** A named behaviour of the attack that a node switches on (spin-up, piercing, charge and discharge ...).
 *  The fight implements it by id; its numbers are stats, so screens can show and compare them. */
export interface MechanicDef {
  id: string;        // same prefix rule as stats: 'gunner.spinUp', 'arc.chain', 'gunner+arc.thunderstorm'
  name: string;
  /** One or two plain sentences: what it does. Use {stat.id} to print a stat's current value. */
  text: string;
  /** Its parameters, in the order to show them. */
  stats: StatId[];
  /** Element mechanics: the mechanic this one improves (a keystone over its branch's mechanic). The offer shows the
   *  older one's text as "Current" and this one's as "After upgrade". */
  upgrades?: string;
}

/* ---------- nodes ---------- */

export type NodeKind =
  | 'root'             // an element tree's root: the element's base effect, owned with the element (free)
  | 'enhancement'      // an element tree: improves a mechanic the branch unlocked (numbers): 1 point per rank
  | 'attribute'        // a number goes up: 1 point per rank
  | 'mechanic'         // adds or changes a behaviour: 1 to 3 points per rank
  | 'gateway'          // first node of a secondary tree: 2 points
  | 'keystone'         // specialization: transforms the weapon (primary) or the lent mechanic (secondary): 4 to 5
  | 'hybrid'           // in a pairing's tree: ties both trees together: 2 to 5
  | 'hybridKeystone';  // in a pairing's tree: the big transformation: 4 to 5, exclusive within the pairing

/** Icon names the tree view can draw. Use the closest; ask the lead for a new one rather than inventing. */
export type GlyphId =
  | WeaponId
  | 'damage' | 'rate' | 'range' | 'crit' | 'critDamage' | 'speed' | 'pierce' | 'armor' | 'blast' | 'radius'
  | 'split' | 'multi' | 'homing' | 'chain' | 'charge' | 'focus' | 'heat' | 'spin' | 'ammo' | 'reload'
  | 'target' | 'mark' | 'stagger' | 'burn' | 'shock' | 'pull' | 'trail' | 'lock' | 'overload' | 'shield'
  | 'duration' | 'cooldown' | 'gateway' | 'star' | 'knockback';

export type Req =
  | { node: NodeId; rank?: number }                       // that node at that rank (default 1)
  | { tree: TreeId; path?: string; points: number }       // points spent in a tree, or in one path of it
  | { level: number };                                    // tower level

/** The four lanes of every primary tree, in the order the tower's screen shows them (TOWER_RPG_LANES.md). */
export const LANES = ['speed', 'power', 'reach', 'spread'] as const;
export type LaneId = (typeof LANES)[number];
/** The shape of every tree since the lanes redesign: what the lint checks and the tower's screen relies on. */
export const SHAPE = {
  /** Steps of each primary lane, one point each. */
  laneSteps: 10,
  /** Points a form (specialization keystone) costs; forms are a free choice from RULES.keystoneLevel. */
  formCost: 3,
  /** Upgrades per form, and their ranks (one point each). */
  upgrades: 3, upgradeRanks: 3,
  /** Steps of the second weapon's lane in a pairing tree. */
  secondLaneSteps: 5,
  /** Synergies per pairing (one may be owned), their cost, and the steps of the bar each one has. */
  synergies: 2, synergyCost: 3, barSteps: 5,
} as const;

export interface RankDef {
  /** The node's WHOLE effect at this rank, in plain words with its numbers ("Fire rate +30%"). */
  text: string;
  /** The node's WHOLE modifiers at this rank (not the step from the rank before). */
  mods?: Mod[];
}

export interface NodeDef {
  id: NodeId;
  kind: NodeKind;
  name: string;
  glyph: GlyphId;
  /** Primary and secondary trees: the path this node belongs to (a PATHS id, or the secondary tree's own path
   *  ids). Root and shared nodes have none. */
  path?: string;
  /** Place in its tree's grid for the tree view. Columns 0..5 (halves allowed), rows from 0 at the top.
   *  Primary trees: root in row 0, the three paths side by side two columns each, keystones in the last row. */
  col: number;
  row: number;
  /** One entry per rank, 1 to 10 ranks (SHAPE says how many each kind of node has). */
  ranks: RankDef[];
  /** Skill points for each rank; same length as `ranks`. */
  cost: number[];
  /** All must hold. A link drawn in the tree comes from each `node` requirement. */
  requires?: Req[];
  /** Exclusivity group: a tower owns at most one node of a group ('p:gunner/spec', 'x:gunner+arc/keystone'). */
  exclusive?: string;
  /** Mechanics this node switches on (from its first rank). */
  grants?: string[];
  /** Mechanics this node switches OFF (a keystone that removes the blast, the focus ...). They leave the sheet. */
  revokes?: string[];
  /** What the tower gives up, in plain words, when the node has a price beyond points. The numbers of the
   *  trade-off are ordinary mods in `ranks`. */
  tradeoff?: string;
  /** What the node is on the tower's screen, beyond its kind:
   *  'lane': a bar of steps (a primary lane, with `lane`; or the second weapon's lane in a pairing tree);
   *  'upgrade': one of the three upgrades of a form (it requires that form's keystone);
   *  'bar': the bar that strengthens one synergy (it requires that hybrid keystone). */
  role?: 'lane' | 'upgrade' | 'bar';
  /** Primary lanes only: which of LANES this is. */
  lane?: LaneId;
  /** Forms and synergies: what it is best against, in one or two words for a chip ("Crowds", "Armour",
   *  "Bosses", "One big enemy"). */
  best?: string;
  /** Element trees: the branch the node belongs to (an ElementDef.branches id; the root has 'root'). */
  branch?: string;
  /** Forms only: this form's own rhythm band (shots a second), where the form is meant to be slower or faster than
   *  its gun (RhythmBand; src/rpg/model/band.ts). Absent: the gun's band. */
  band?: RhythmBand;
}

/** A gun's rhythm band (concept/docs/next/ENEMIES_BUILD.md, "The six guns"): the final shots a second of the main
 *  weapon stay between min and max, whatever is bought or active; fire rate beyond it becomes damage per shot at
 *  the same worth (rate x damage kept). Applied by src/rpg/model/band.ts, on the sheet and in the fight. */
export interface RhythmBand { min: number; max: number }

/* ---------- weapons and pairings ---------- */

export interface WeaponDef {
  id: WeaponId;
  name: string;
  /** One line under the name ("A versatile ballistic tower with high sustained damage."). */
  line: string;
  /** What it fires, as the second half of a pairing's name ("Rounds", "Shells", "Beam"): a pairing is called
   *  '<the second weapon's adds> <this noun>' ("Homing Rounds"). */
  noun: string;
  /** How the attack reaches the enemy, in the fight's terms. */
  delivery: 'projectile' | 'shell' | 'homing' | 'pierce' | 'chain' | 'beam';
  /** Base values of the core stats and of its own stats at level 1, before any node. */
  base: Record<StatId, number>;
  /** Its own stats beyond the core ones. */
  stats: StatDef[];
  mechanics: MechanicDef[];
  /** How direct DPS is computed if not damage x rate (plain words for the sheet, and a formula id the model knows). */
  directDps?: {
    formula: 'shots' | 'continuous';
    note: string;
    /** Own stats the direct DPS is multiplied by, for a weapon whose attack lands more than `damage` on its
     *  target (several rails crossing there, a shell whose impact is a share of its damage). A '%' stat counts as
     *  its share (100% = x1), any other stat as itself; a value of 0 means the stat is off and counts as x1. */
    times?: StatId[];
  };
  /** The tree p:<id>. */
  primary: NodeDef[];
  /** This weapon AS A SECONDARY mastery: what it lends, and the tree s:<id>. `nodes[0]` is the gateway. */
  secondary: {
    /** The ONE thing this weapon adds as a second weapon, as one word ("Homing", "Explosive"). */
    adds: string;
    /** What that does, in one plain sentence ("Shots steer onto their target and pick a new one when it dies."). */
    signature: string;
    /** Two short paths of the secondary tree. */
    paths: { id: string; name: string }[];
    stats: StatDef[];
    mechanics: MechanicDef[];
    nodes: NodeDef[];
  };
  /** The gun's rhythm band (RhythmBand). Absent: no band (the Beam, and a gun not yet converted). */
  band?: RhythmBand;
  /** True while a file is only a placeholder. */
  stub?: boolean;
}

export interface PairDef {
  id: PairId;
  primary: WeaponId;
  secondary: WeaponId;
  /** The combination's name in mastery selection ("Conductive Ammunition"). */
  name: string;
  /** What the secondary's mechanic does on THIS primary attack, in one or two sentences. */
  text: string;
  /** Its tactical role in one line. */
  role: string;
  /** Two or three short preview lines ("Chains damage to nearby enemies"). */
  bullets: string[];
  /** What the gateway gives at once on this primary. */
  gateway: { text: string; mods?: Mod[]; grants?: string[] };
  stats: StatDef[];
  mechanics: MechanicDef[];
  /** The tree x:<id>: hybrid nodes, and one to three hybridKeystones that share one exclusive group. */
  nodes: NodeDef[];
}

/* ---------- rules ---------- */

export interface RpgRules {
  levelCap: number;                 // 40
  pointsPerLevel: number;           // 1; a new tower is level 1 with 1 point
  /** Experience to go from `level` to the next. */
  xpToNext(level: number): number;
  /** What every level gives by itself, on every weapon. */
  perLevel: Mod[];
  gateway: { cost: number; level: number };       // 2 points, from level 8
  keystoneLevel: number;                          // primary and secondary keystones: 12
  hybridKeystoneLevel: number;                    // 20
}

/* ---------- a tower's build ---------- */

export interface TowerBuild {
  weapon: WeaponId;
  level: number;
  xp: number;
  /** Rank owned per node; absent means 0. Element nodes (`e:<element>/...`) are here too; they are paid from the
   *  element points, never from the build points. */
  ranks: Record<NodeId, number>;
  secondary: WeaponId | null;
  /** The tower's element (the third layer: ELEMENTS_BUILD.md), absent or null for none. Optional: every build
   *  and save made before the elements has none and behaves exactly as before. */
  element?: ElementId | null;
}

/* ---------- what the model gives the screens and the fight (src/rpg/model.ts) ---------- */

export interface StatLine {
  id: StatId;
  label: string;
  value: number;
  /** Printed with unit and digits ("11.5/s"). */
  text: string;
  conditional: boolean;
}

export interface Sheet {
  build: TowerBuild;
  weapon: WeaponDef;
  /** The primary specialization it owns (a PATHS entry), or null. */
  spec: { id: string; name: string; keystoneName: string } | null;
  pair: PairDef | null;
  /** The hybrid keystone it owns, or null. */
  synergy: NodeDef | null;
  pointsTotal: number;
  pointsSpent: number;
  pointsFree: number;
  /** Direct numbers: dps first, then the core stats, then the weapon's own unconditional stats. */
  lines: StatLine[];
  /** Mechanics that are switched on, each with its parameters. */
  mechanics: { def: MechanicDef; text: string; lines: StatLine[] }[];
  /** Raw values for the fight (the element's stats are here too, under their '<element>.' ids). */
  stats: Record<StatId, number>;
  /** Every mechanic that is on, the element's included. */
  has: Record<string, boolean>;
  /** The element layer, null when the tower has no element. */
  element: ElementSheet | null;
}

/** The element part of a tower's sheet (Sheet.element). */
export interface ElementSheet {
  def: ElementDef;
  /** Element points (ELEMENT_RULES): a pool of their own, one at every even level from 14 to 40. */
  pointsTotal: number;
  pointsSpent: number;
  pointsFree: number;
  /** The meter's name ("Toxicity") and the numbers of the element, in the data's order (conditional ones too:
   *  everything an element does is conditional), without the parameters of mechanics that are not unlocked. */
  meter: string;
  lines: StatLine[];
  /** The element's mechanics that are unlocked (the root's base effect first), each with its parameters. */
  mechanics: { def: MechanicDef; text: string; lines: StatLine[] }[];
  /** The branches with the points spent in each. */
  branches: { id: string; name: string; points: number; keystone: boolean }[];
}

export type NodeState =
  | 'maxed' | 'owned'          // owned and more ranks to buy = 'owned'
  | 'available'                // can be bought now
  | 'unaffordable'             // requirements met, not enough points
  | 'locked'                   // a requirement is missing
  | 'excluded';                // another node of its exclusive group is owned

export interface OfferLine {
  id: StatId;
  label: string;
  before: string;
  after: string;
  /** "+15%", "-0.5 s", "" when unchanged. */
  delta: string;
  /** For the tower: better, worse or the same (respects lowerIsBetter). */
  dir: 'up' | 'down' | 'same';
  conditional: boolean;
}

export interface Offer {
  node: NodeDef;
  state: NodeState;
  rankNow: number;
  rankMax: number;
  /** Cost of the next rank, or 0 when maxed. */
  cost: number;
  can: boolean;
  /** Plain sentences, one per thing in the way ("Needs 8 points in Rapid Fire (you have 5)"). */
  blockers: string[];
  /** The next rank's effect; when maxed, the current one. */
  text: string;
  /** Every rank with its text, for "next level" and "max level". */
  ranks: { rank: number; text: string; cost: number; owned: boolean }[];
  /** dps and all core stats (changed or not), then every other stat that changes. */
  lines: OfferLine[];
  /** Mechanics this rank switches on. */
  gains: MechanicDef[];
  /** Mechanics this rank switches off (NodeDef.revokes, or anything else the purchase turns off). */
  loses?: MechanicDef[];
  tradeoff: string;
  pointsFree: number;
  pointsAfter: number;
  /** Which pool the node is paid from: 'build' (the tower's points) or 'element' (element points; then pointsFree
   *  and pointsAfter count element points). Absent = 'build'. */
  pool?: 'build' | 'element';
  /** For every mechanic the purchase switches on: what the tower did before (the text of the mechanic it builds on,
   *  or '' when it is new) and what it does after, with the numbers after the purchase ("Current / After upgrade"). */
  changes?: { id: string; name: string; before: string; after: string }[];
}

/* ---------- elements (concept/docs/next/ELEMENTS_BUILD.md, concept/docs/BFG_ELEMENTS_OWNER_SPEC.md) ---------- */

export const ELEMENT_IDS = ['fire', 'frost', 'poison', 'corrosion', 'electricity', 'gravity', 'radiation', 'void'] as const;
export type ElementId = (typeof ELEMENT_IDS)[number];

/** The rules of the element layer (the lead's decisions 1 to 3). */
export const ELEMENT_RULES = {
  /** A tower may take an element once it owns a form and has reached this level. */
  level: 14,
  /** Element points: one at every `every`-th level from `from` to `to` (14 in all at 40). */
  points: { from: 14, to: 40, every: 2 },
  /** Ranks of each kind of element node by default (a mechanic step may also have 3 ranks: it unlocks at rank 1 and
   *  grows; an enhancement step may have 1: a fixed change), and points per rank. */
  ranks: { attribute: 3, enhancement: 3, mechanic: 1, keystone: 1 },
  cost: { attribute: 1, enhancement: 1, mechanic: 1, keystone: 3 },
  /** Branches per tree and nodes per branch: 1 an attribute (3 ranks), 2 to 4 mechanics and enhancements of which
   *  EXACTLY ONE has 1 rank and the other two 3, 5 the keystone (1 rank of 3 points). So every branch costs exactly
   *  `branchCost` in full and `keystonePath` by the shortest way to its keystone (the owner: 14 points = one whole
   *  branch or two keystones, never three). */
  branches: 3,
  branchNodes: 5,
  branchCost: 13,
  keystonePath: 7,
} as const;

/** Element points a tower of this level has. */
export function elementPointsAt(level: number): number {
  const P = ELEMENT_RULES.points;
  if (level < P.from) return 0;
  return Math.floor((Math.min(level, P.to) - P.from) / P.every) + 1;
}

/** One element: its tree `e:<id>` and everything the screens show before a player commits. */
export interface ElementDef {
  id: ElementId;
  name: string;
  /** The name of its one meter (decision 4): "Heat", "Chill", "Toxicity" ... */
  meter: string;
  /** Its base effect in one plain sentence (the root's text says it with numbers). */
  line: string;
  /** Its tactical role in a few words, one line of the picker (at most ROLE_MAX characters: "Anti-armour, support"). */
  role: string;
  /** What it is good against: two or three words of one fixed vocabulary (COUNTERS in data/elements/kit.ts). */
  counters: string[];
  /** The colour of its visual identity, '#rrggbb': the one source for the screens and the renderer (readable on the
   *  game's dark blue). */
  colour: string;
  /** The three branches in the specification's order. */
  branches: { id: string; name: string; focus: string }[];
  /** The stats the core reads for the meter: build-up one second of the tower's fire applies to its target, the
   *  meter's most, the seconds the status lasts after the last build-up, and optionally the threshold at which
   *  'threshold' abilities run (0 or absent = none) and the decay: the share of the meter's most lost a second, a
   *  stat in % ("10%"). */
  status: { buildup: StatId; max: StatId; seconds: StatId; threshold?: StatId; decay?: StatId };
  stats: StatDef[];
  /** At most 31. The root grants the first (the base effect). */
  mechanics: MechanicDef[];
  /** The tree: the root `e:<id>/root` first, then each branch's five nodes in order. */
  nodes: NodeDef[];
  /** True while only the shape exists (names, kinds, branches); a stub cannot be chosen. */
  stub?: boolean;
}

/* ---------- enemies (ENEMIES_BUILD.md; the framework's owner: ENGINE) ----------
 * The data of an enemy is in src/rpg/data/enemies/<id>.ts (one EnemyDef or BossDef each), its behaviour in small
 * ability modules (src/rpg/sim/enemies/**). Numbers are relative to the Grunt of the same wave (health, speed) or in
 * reference hits (armour: a standard Gunner bullet of the wave). */

export const ARCHETYPE_IDS = [
  'grunt', 'swarm', 'runner', 'juggernaut', 'bulwark', 'sentinel', 'revenant', 'phantom',
  'splitter', 'carrier', 'broodmother', 'medic', 'guardian',
] as const;
export type ArchetypeId = (typeof ARCHETYPE_IDS)[number];
/** Offspring: never placed by a wave, only released by a parent; they never spawn anything themselves. */
export const OFFSPRING_IDS = ['splitling', 'drone', 'hatchling', 'spark'] as const;
export type OffspringId = (typeof OFFSPRING_IDS)[number];
export const BOSS_IDS = ['harvester', 'leviathan', 'aegis', 'hive', 'overlord', 'colossus'] as const;
export type BossId = (typeof BOSS_IDS)[number];
/** Every enemy there is. */
export type EnemyId = ArchetypeId | OffspringId | BossId;
export const ENEMY_IDS: readonly EnemyId[] = [...ARCHETYPE_IDS, ...OFFSPRING_IDS, ...BOSS_IDS];

export const FAMILY_IDS = ['standard', 'heavy', 'energy', 'spawner', 'support', 'offspring', 'boss'] as const;
export type FamilyId = (typeof FAMILY_IDS)[number];

export const MODIFIER_IDS = ['reinforced', 'hardened', 'energized', 'regenerative', 'accelerated', 'resistant', 'unstoppable', 'volatile'] as const;
export type ModifierId = (typeof MODIFIER_IDS)[number];

/** normal: no modifier; enhanced: 1; elite: 2; champion: 3 (and health x1.5). */
export const TIER_IDS = ['normal', 'enhanced', 'elite', 'champion'] as const;
export type TierId = (typeof TIER_IDS)[number];

/** The one defence word of the wave bar (decision: "the wave bar names the defence"). */
export type DefenceWord = 'ARMOUR' | 'SHIELD' | 'REPAIR' | 'CROWD' | 'SPEED' | 'HEALTH' | 'HIDDEN' | 'SPAWN' | 'SUPPORT' | 'BOSS';

/** One ability an enemy uses, with its parameters (numbers, ids or words). `id` names an ability module registered
 *  in src/rpg/sim/enemies/ (core abilities: 'shield', 'repair', 'heal', 'protect', 'cloak', 'onDeath', 'lay';
 *  family owners add their own). Units: seconds, tiles, shares (0.3 = 30%), counts. */
export interface AbilitySpec {
  id: string;
  [param: string]: string | number | boolean | undefined;
}

/** An enemy as data. */
export interface EnemyDef {
  id: EnemyId;
  family: FamilyId;
  /** Player-facing: "Bulwark", "Bulwarks" (British spelling, plain words). */
  name: string;
  plural: string;
  /** One line about it for the card and the book ("A slow walker under heavy plating."). */
  line: string;
  /** Its one rule with numbers, as the preview's newcomer line says it ("Every hit loses 8 standard bullets' worth,
   *  but keeps at least a quarter."). */
  rule: string;
  /** The defence word the wave bar shows for a group of it. */
  word: DefenceWord;
  /** Health and walking speed against the Grunt of the same wave (1 = a Grunt). */
  hp: number;
  speed: number;
  /** Armour in reference hits: None 0, Low 1, Medium 4, High 8 (a hit loses that much, keeps at least a quarter). */
  armour: number;
  /** Energy shield as a share of its health (Sentinel 1, Guardian 0.5); it comes back 1 s after the last hit at 50%
   *  a second (rules.ts SHIELD). */
  shield: number;
  /** Repair of its own health a second, a share (Revenant 0.08). All repair an enemy receives is capped together
   *  (rules.ts REPAIR_CAP). */
  repair: number;
  /** Abilities with their parameters (beyond shield and repair, which the core runs from the numbers above). */
  abilities: readonly AbilitySpec[];
  /** Threat cost (the generator spends its budget by it; a Grunt is 1). Offspring: 0 (their parent pays). */
  threat: number;
  /** Gold weight in its wave (a Grunt is 1); offspring pay none. */
  gold: number;
  /** Gate strength lost when it leaks (a Grunt 1). */
  gate: number;
  /** Body radius in tiles (hit tests and drawing size); 0.2 and more counts as large for the status rule. */
  radius: number;
  /** Picked by the Support targeting mode (Medic, Guardian). */
  support?: boolean;
  /** Groups come in packs of this many (the generator's default group size). */
  pack?: number;
  /** Modifiers it may never carry (beyond the modifier's own rules). */
  noModifiers?: readonly ModifierId[];
  /** The art it is drawn with until its own exists: today's sprite kinds ('mite', 'brute' ...). */
  art: string;
  /** True while only the shape exists: it walks as a Grunt with its own name (abilities off). */
  stub?: boolean;
}

/** A modifier as data: what it changes and where it may not go. */
export interface ModifierDef {
  id: ModifierId;
  name: string;
  /** Its mark on the board and the card (a glyph id the renderer knows). */
  mark: string;
  line: string;
  /** Changes: health x, speed x, armour + (reference hits), shield + (share of health), repair + (share a second),
   *  status durations x (Resistant 0.5), slow strength x (Unstoppable 0.5). */
  hp?: number;
  speed?: number;
  armour?: number;
  shield?: number;
  repair?: number;
  statusTime?: number;
  slowPower?: number;
  /** Abilities it adds (Volatile: onDeath Sparks). */
  abilities?: readonly AbilitySpec[];
  /** Threat x this. */
  threat: number;
  /** First wave it may appear in. */
  from: number;
  /** Never on these families or enemies, never with these modifiers. Offspring never carry a modifier. */
  notFamilies?: readonly FamilyId[];
  notEnemies?: readonly EnemyId[];
  notWith?: readonly ModifierId[];
  /** Its group, and "at most `most` modifiers of `group` together with it" (Accelerated: at most one durability
   *  modifier). The one source of these rules: the wave generator reads them from here too. */
  group?: 'durability' | 'mobility' | 'control' | 'spawn';
  withMost?: { group: 'durability' | 'mobility' | 'control' | 'spawn'; most: number };
  stub?: boolean;
}

/** A tier: how many modifiers, health x, drawn size x, from which wave. */
export interface TierDef { id: TierId; mods: number; hp: number; size: number; from: number }

/** One phase of a boss: it begins when the boss's health falls to `at` (a share: 1 for the first). Phases never heal
 *  back: once a phase began, health cannot be repaired above its threshold. Values replace the boss's own. */
export interface BossPhase {
  at: number;
  name: string;
  line: string;
  armour?: number;
  shield?: number;
  repair?: number;
  /** Damage it takes x (1 - protect), at most 0.5 (Overlord's guard: 0.5 while 3 or more guards live). */
  protect?: number;
  speed?: number;
  /** Its own shield rule while this phase lasts (a boss keeps its own numbers, not the ordinary 1 s and 50%):
   *  seconds without a hit before the shield regrows, and the share of the full shield it regrows a second. */
  shieldDelay?: number;
  shieldRegen?: number;
  /** Extra damage taken in this phase (0.25 = +25%), counted under the one cap on extra damage taken. */
  takes?: number;
  abilities?: readonly AbilitySpec[];
}

/** One step of a boss's cycle by time (BossDef.cycle): the same numbers as a health phase, for `seconds`. */
export interface BossCycleStep extends Omit<BossPhase, 'at'> {
  seconds: number;
}

/** A boss: an enemy with phases, a bar, and optionally a guard that walks with it. */
export interface BossDef extends EnemyDef {
  id: BossId;
  family: 'boss';
  phases: readonly BossPhase[];
  /** Seconds of stagger at each health phase change (it walks at `staggerSpeed`, takes damage as ever: never
   *  invulnerable). */
  stagger: number;
  /** Its speed during a stagger, a share of its own: 0 stands still; default 0.5. */
  staggerSpeed?: number;
  /** Phases by time (the Aegis): the steps repeat in order from its spawn, each for its `seconds`; `warn` seconds
   *  before each change the warning bit is set. Its numbers apply on top of the current health phase's (a step's
   *  field, where given, wins). EnemyView.cycle / BossBarView show the step; changeIn the seconds to the next. */
  cycle?: { steps: readonly BossCycleStep[]; warn: number };
  /** Enemies released with it and tied to it (the Overlord's guard): count, health against a Grunt. */
  guard?: { id: EnemyId; count: number; hp: number };
  /** Its health as a share of its wave's health (rules.ts bossShare by default). */
  hpShare?: number;
}

/** The three weapon-side stats the damage pipeline reads (GUNS sets them in the weapons' data; absent = the
 *  default): armourPen, share of the target's armour a hit ignores, 0..1 (default 0); shieldMult, damage x this
 *  against a shield (default 1; a tower's total is kept between 0.5 and 3); windUp, seconds before the first shot
 *  after a pause (default 0). */
export const PIPELINE_STATS: readonly StatDef[] = [
  { id: 'armourPen', label: 'Armour ignored', digits: 2, base: 0, min: 0, max: 1 },
  { id: 'shieldMult', label: 'Against shields', unit: 'x', digits: 1, base: 1, min: 0.5, max: 3 },
  { id: 'windUp', label: 'Wind-up', unit: 's', digits: 1, base: 0, min: 0, lowerIsBetter: true },
];
