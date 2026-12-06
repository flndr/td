// Tower Mastery rules and numbers. Owner: the mastery design (concept/docs/MASTERY.md explains every number).
// All numbers are starting values to tune; the document says what each one is aimed at, so it can be moved.
import { spineId as S, synergyId as Y, tierNodeId as T } from '../contract';
import type { MasteryRules, PresetBuild } from '../contract';

export const MASTERY_RULES: MasteryRules = {
  machine: { name: 'Machine', line: 'One learning machine. Every augment you bolt on decides what it becomes.' },

  // Three ages, as the kept art has them. More ages only change gradeAge and levelCapByWorldAge (MASTERY.md 3.5).
  worldAges: [
    { id: 'industrial', name: 'Industrial Age', frame: 'Steam frame' },
    { id: 'modern', name: 'Modern Age', frame: 'Servo frame' },
    { id: 'future', name: 'Future Age', frame: 'Neural frame' },
  ],
  // Grades I to III open in the Industrial Age, IV and V in the Modern Age, VI (every showpiece) in the Future.
  gradeAge: [0, 0, 0, 1, 1, 2],
  // 20 new points per age: a little under twice what one lane offers in the columns open so far (11, 29, 42).
  levelCapByWorldAge: [20, 40, 60],
  // Shown as: Salvage, Command, Gun, Arc, Cryo, Chem, Mortar, Lance.
  laneOrder: ['treasury', 'rally', 'shooter', 'storm', 'snare', 'plague', 'bombard', 'marksman'],
  pointCap: 60,
  cost: {
    // First core node of a lane, by lanes the machine already runs: the n-th mastery costs n points.
    // (Version 0 had 1, 3, 5, 7: with the smaller grade step a low-grade second lane is worth having, and the
    // balance model showed the dear installs only added to a penalty that going wide already paid.)
    install: [1, 2, 3, 4, 5, 6, 7, 8],
    // Grades I to VI; the first entry is unused (install replaces it). A spine costs 14 plus its install.
    core: [1, 2, 2, 3, 3, 4],
    // By grade column II to VI: a five-tier path costs 9, a showpiece always 3.
    tier: [1, 1, 2, 2, 3],
    // Ranks 1 to 3: a pair's three synergies cost 9.
    synergy: [2, 3, 4],
  },
  // Version 1, fitted to ages of 60 waves and today's gold: level 1 (placing the machine) 100 gold, level 20:
  // 1,975, level 40: 45,600, level 60: 1.05 million. Sum to level 20: 13,000; to 40: 313,000; to 60: 7.25 million.
  // If all the gold of a run went into one machine it would reach the caps at about waves 25, 75 and 150.
  // Overdrive levels go on along the same curve.
  levelGold: { base: 100, growth: 1.17 },
  // Compounding: 10 levels = x2.6, 20 levels = x6.7. Applies to every weapon's damage and to salvage payouts.
  // Power grows as (gold spent)^0.61 along the curve, as in version 0 (5% at x1.08): in overdrive, worth per gold
  // falls by a quarter for every doubling of the gold put in. It never rises (that takes 17% a level).
  perLevel: { damagePct: 10 },
  // A core grade carries the old age step to the power 0.4: +32% damage (Gun +36%, Lance +40%), where version 0
  // had double damage. With the level bought alongside, a new grade raises a one-weapon machine by x1.45 to x1.53.
  gradeStepExp: 0.4,

  lanes: {
    treasury: {
      title: 'Salvage',
      installs: 'A salvage rig: it turns wrecks into gold on a timer.',
      core: [
        { name: 'Scrap Press', line: 'Installs a salvage rig: it pays 4 gold every 5 seconds.' },
        { name: 'Smelter', line: 'Payouts are 20% bigger.' },
        { name: 'Sorting Line', line: 'Payouts are 20% bigger. Every kill on the board pays 5% more gold.' },
        { name: 'Foundry Line', line: 'Payouts are 20% bigger and come 10% sooner.' },
        { name: 'Refinery', line: 'Payouts are 20% bigger. Every kill on the board pays 10% more gold.' },
        { name: 'Matter Forge', line: 'Payouts are 20% bigger and come 20% sooner.' },
      ],
    },
    rally: {
      title: 'Command',
      installs: 'A command uplink: weapons near it, its own included, hit harder and fire faster.',
      core: [
        { name: 'Signal Mast', line: 'Installs a command uplink: weapons within 1.8 tiles deal 10% more damage.' },
        { name: 'Telegraph Key', line: 'The boost rises to 20% damage and 4% fire rate.' },
        { name: 'Field Radio', line: 'The boost rises to 30% damage and 8% fire rate. It reaches 2 tiles.' },
        { name: 'Radar Dish', line: 'The boost rises to 40% damage and 12% fire rate.' },
        { name: 'Data Link', line: 'The boost rises to 50% damage and 16% fire rate. It reaches 2.2 tiles.' },
        { name: 'Uplink Spire', line: 'The boost rises to 60% damage and 20% fire rate. It reaches 2.4 tiles.' },
      ],
    },
    shooter: {
      title: 'Gun',
      installs: 'A gun arm: fast shots at one enemy.',
      core: [
        { name: 'Gun Arm', line: 'Installs a fast gun: four shots a second at one enemy.' },
        { name: 'Belt Feed', line: '36% more damage.' },
        { name: 'Rifled Barrels', line: '36% more damage.' },
        { name: 'Servo Mount', line: '36% more damage.' },
        { name: 'Smart Sight', line: '36% more damage.' },
        { name: 'Pulse Core', line: '36% more damage.' },
      ],
    },
    storm: {
      title: 'Arc',
      installs: 'An arc projector: lightning that jumps from enemy to enemy.',
      core: [
        { name: 'Spark Gap', line: 'Installs an arc projector: lightning hits one enemy and jumps to two more.' },
        { name: 'Capacitor Jars', line: '32% more damage.' },
        { name: 'Carbon Rods', line: '32% more damage.' },
        { name: 'Arc Projector', line: '32% more damage.' },
        { name: 'Plasma Channel', line: '32% more damage. One more jump.' },
        { name: 'Storm Lattice', line: '32% more damage. One more jump.' },
      ],
    },
    snare: {
      title: 'Cryo',
      installs: 'A cryo unit: cold pulses that slow every enemy near the machine.',
      core: [
        { name: 'Brine Chiller', line: 'Installs a cryo unit: pulses slow every enemy within 1.8 tiles by 30%.' },
        { name: 'Frost Vents', line: '32% more pulse damage. Slows by 36%.' },
        { name: 'Ammonia Pump', line: '32% more pulse damage. Slows by 42%.' },
        { name: 'Compressor', line: '32% more pulse damage. Slows by 48%.' },
        { name: 'Nitrogen Feed', line: '32% more pulse damage. Slows by 54%.' },
        { name: 'Stasis Core', line: '32% more pulse damage. Slows by 60%.' },
      ],
    },
    plague: {
      title: 'Chem',
      installs: 'A chem sprayer: toxic pools that poison whatever walks through.',
      core: [
        { name: 'Chem Sprayer', line: 'Installs a chem sprayer: it throws toxic pools that poison enemies in them.' },
        { name: 'Pressure Tank', line: '32% more poison.' },
        { name: 'Acid Still', line: '32% more poison.' },
        { name: 'Metering Pump', line: '32% more poison.' },
        { name: 'Aerosol Head', line: '32% more poison.' },
        { name: 'Nanite Hive', line: '32% more poison.' },
      ],
    },
    bombard: {
      title: 'Mortar',
      installs: 'A mortar: shells that blast everything where they land.',
      core: [
        { name: 'Mortar Tube', line: 'Installs a mortar: its shells blast everything where they land.' },
        { name: 'Heavy Tube', line: '32% more damage.' },
        { name: 'Breech Loader', line: '32% more damage.' },
        { name: 'Autoloader', line: '32% more damage.' },
        { name: 'Shaped Charge', line: '32% more damage.' },
        { name: 'Nova Shell', line: '32% more damage.' },
      ],
    },
    marksman: {
      title: 'Lance',
      installs: 'A long lance: one slow, heavy shot that goes through everything on its line.',
      core: [
        { name: 'Lance Barrel', line: 'Installs a lance: one heavy shot every 2.5 s through everything on its line.' },
        { name: 'Wide Bore', line: '40% more damage.' },
        { name: 'Recoil Sled', line: '40% more damage.' },
        { name: 'Gas Breech', line: '40% more damage.' },
        { name: 'Sabot Round', line: '40% more damage.' },
        { name: 'Rail Lance', line: '40% more damage.' },
      ],
    },
  },

  // New names and card lines where the old ones belonged to the dropped ages, to people, or said "tower".
  // 12 paths and 29 tiers are touched; everything else keeps the game data's text (MASTERY.md 4.5 lists them).
  text: {
    // ---- paths (line = the path's one-line identity)
    'bombard.siege': { name: 'Fire Support' },
    'treasury.toll': { name: 'Reclaim', line: 'The lane pays: kills, big enemies and gold dust near it pay more.' },
    'treasury.mercenaries': { name: 'Ordnance', line: 'Gold that fights: payouts are fired as volleys that strike the swarm.' },
    'treasury.patron': { name: 'Reinvest', line: 'The long game: cheaper levels nearby, wave harvests, XP and Prototypes.' },
    'marksman.lance': { name: 'Sightline' },
    'marksman.executioner': { name: 'Breaker' },
    'marksman.painter': { line: 'Support lance: paints enemies for every weapon, from anywhere on the map.' },
    'rally.drums': { name: 'Cadence' },
    'rally.banner': { name: 'Prime', line: 'One prime machine: pours everything into it and hunts bosses.' },
    'rally.signal': { line: 'Reach and network: wider boosts, longer range, linked uplinks.' },
    'plague.corrosion': { line: 'The melt: strips armour, grows on bosses, and wraps the machine in fog.' },
    'storm.static': { line: 'The hum: a constant arc that charges enemies for every other weapon.' },

    // ---- Gun (shooter)
    'shooter.longshot.1': { name: 'Long Barrel' },

    // ---- Mortar (bombard)
    'bombard.heavy.3': { name: 'Breaching Charge' },

    // ---- Cryo (snare)
    'snare.brittle.3': { name: 'Heat Sink', line: 'Weapons on it and next to it fire 20% faster. Adds to Command boosts.' },
    'snare.brittle.5': { line: 'Weapons within 2.5 tiles carry its cold: their hits slow and expose.' },

    // ---- Salvage (treasury)
    'treasury.toll.1': { name: 'Scrap Magnet' },
    'treasury.toll.3': { name: 'Strip for Parts' },
    'treasury.toll.4': { name: 'Mother Lode' },
    'treasury.mercenaries.1': { name: 'Scrap Volley', line: 'Half of each payout is fired as a volley at the front of the swarm.' },
    'treasury.mercenaries.2': { name: 'Seeker Rounds' },
    'treasury.mercenaries.3': { name: 'Blast Rounds' },
    'treasury.mercenaries.4': { name: 'Spare Parts', line: 'Each payout sends spare parts round: weapons near it fire 20% faster.' },
    'treasury.mercenaries.5': { name: 'Arsenal', line: 'The whole payout becomes ammunition: triple the volley, no gold kept.' },
    'treasury.patron.1': { name: 'Parts Depot', line: 'Levels for the machines around it cost 25% less.' },
    'treasury.patron.3': { name: 'Training Data' },
    'treasury.patron.5': { name: 'Prototype', line: 'Stops paying gold to build a Prototype; each one gives a free epic perk.' },

    // ---- Lance (marksman)
    'marksman.executioner.1': { name: 'Heavy Slug' },
    'marksman.executioner.2': { name: 'Core Seeker' },

    // ---- Command (rally)
    'rally.drums.1': { name: 'Sync Fire', line: 'Every 4 s (sooner at higher grades), every weapon it boosts fires a free shot.' },
    'rally.drums.2': { line: 'Each beat also sends out a ring that hits for half its weapons\' average.' },
    'rally.drums.3': { line: 'While its weapons keep firing, boost and beat climb to x1.5 over 8 s.' },
    'rally.drums.5': { line: 'Every 4th beat, every weapon it boosts fires 3 free shots in 1 s.' },
    'rally.banner.1': { name: 'Prime Unit', line: 'All its boost goes to one other machine: x2 as strong there.' },
    'rally.banner.2': { name: 'Jump Start', line: 'Weapons it boosts get +50% more boost for each grade they are behind it.' },
    'rally.banner.5': { line: 'Its prime machine fights with double power and wears a white halo.' },
    'rally.signal.2': { name: 'Shared Sensors', line: 'Weapons it boosts see 0.8 tiles farther.' },
    'rally.signal.3': { line: 'Links to uplinks within 3 tiles; their machines get the best boost.' },
    'rally.signal.4': { line: 'Weapons it boosts borrow a trick from each mastery fighting beside them.' },
    'rally.signal.5': { name: 'Open Channel', line: 'Every machine on the board gets half its boost, wherever it stands.' },

    // ---- Arc (storm)
    'storm.static.2': { line: 'Its hits Charge enemies: other weapons\' hits on them spark arcs.' },
  },
};

// Example builds: the nodes in buying order. Every order is also a build order a machine can follow while it
// levels: its first 20 points need only the Industrial columns, its first 40 only the Modern ones.
// Version 1: rebuilt for the new install prices, and no build buys a tier that the balance model measures as
// making its weapon worse (Sweep, Creeping Slick, Corpse Bloom, Rapid Pulse); Horizon cannot be avoided on the
// way to the Sightline tiers (MASTERY.md 3.7 lists them for the balance stage).
export const PRESET_BUILDS: readonly PresetBuild[] = [
  {
    id: 'signal-gun', name: 'Signal Gun', level: 12, worldAge: 0,
    story: 'A first machine for the first bend: a gun with a longer barrel that also boosts the weapons around it, sets a beat for them and lights up whatever it shoots. Gun and Command are neighbours, so twelve points already buy their first synergy.',
    nodes: [
      S('shooter', 0), S('shooter', 1), T('shooter.volley.1'),
      S('rally', 0), S('rally', 1), Y('rally', 'shooter', 1),
      T('shooter.longshot.1'), T('rally.drums.1'),
    ],
  },
  {
    id: 'deadline', name: 'Deadline', level: 60, worldAge: 2,
    story: 'A pure specialist: every Lance node but one, with shots that split in five and bounce off the map edge, a boss killer and a painter. The Mortar beside it has its full spine only to range and to reach; there was no room for one Mortar tier or for the third synergy.',
    nodes: [
      // Industrial
      S('marksman', 0), S('marksman', 1), T('marksman.lance.1'), S('marksman', 2), T('marksman.lance.2'),
      T('marksman.executioner.1'), T('marksman.executioner.2'), T('marksman.painter.1'), T('marksman.painter.2'),
      S('bombard', 0), S('bombard', 1), Y('bombard', 'marksman', 1), S('bombard', 2),
      // Modern
      S('marksman', 3), T('marksman.lance.3'), T('marksman.executioner.3'), T('marksman.painter.3'),
      S('marksman', 4), T('marksman.lance.4'), S('bombard', 3), Y('bombard', 'marksman', 2),
      // Future
      T('marksman.executioner.4'), T('marksman.painter.4'), S('marksman', 5), T('marksman.lance.5'),
      T('marksman.executioner.5'), S('bombard', 4), S('bombard', 5),
    ],
  },
  {
    id: 'whiteout', name: 'Whiteout', level: 60, worldAge: 2,
    story: 'A wide cold field with a live wire through it: every enemy it slows is a free jump, so one bolt runs through the whole crowd and freezes the one it strikes first. Arc and Cryo are neighbours, and Superconductor is what their two full spines buy.',
    nodes: [
      // Industrial
      S('storm', 0), S('snare', 0), S('storm', 1), S('snare', 1), Y('storm', 'snare', 1),
      T('snare.brittle.1'), T('snare.frost.1'), T('snare.tide.1'), S('storm', 2), S('snare', 2), T('snare.brittle.2'),
      // Modern
      S('storm', 3), S('snare', 3), Y('storm', 'snare', 2), T('storm.static.1'), T('storm.fork.1'),
      S('storm', 4), T('storm.static.2'), T('storm.fork.2'), S('snare', 4),
      // Future
      T('snare.brittle.3'), S('storm', 5), S('snare', 5), Y('storm', 'snare', 3), T('storm.static.3'), T('storm.fork.3'),
    ],
  },
  {
    id: 'quagmire', name: 'Quagmire', level: 60, worldAge: 2,
    story: 'Its poison strips armour, grows by the second and rides into the swarm on sick enemies; then the shells come, each one setting a pool off, and every poisoned enemy a shell kills bursts and poisons its neighbours. Chem and Mortar are neighbours; the cascade is their rank-three synergy.',
    nodes: [
      // Industrial
      S('plague', 0), S('plague', 1), S('bombard', 0), S('bombard', 1), Y('plague', 'bombard', 1),
      T('bombard.cluster.1'), T('bombard.siege.1'), S('plague', 2), T('plague.carrier.1'), T('plague.corrosion.1'),
      T('plague.flood.1'), S('bombard', 2), T('bombard.siege.2'),
      // Modern
      S('plague', 3), T('plague.carrier.2'), T('plague.corrosion.2'), S('bombard', 3), Y('plague', 'bombard', 2),
      S('plague', 4), T('plague.carrier.3'), T('plague.corrosion.3'),
      // Future
      S('bombard', 4), S('plague', 5), S('bombard', 5), Y('plague', 'bombard', 3),
      T('plague.corrosion.4'), T('plague.carrier.4'),
    ],
  },
  {
    id: 'depot', name: 'The Depot', level: 40, worldAge: 1,
    story: 'It carries no gun: it pays gold, boosts every weapon around it and sets the beat they all fire on. Salvage and Command are neighbours, so its cluster\'s kills pay more and the toughest enemy in reach is tagged for an instant payout.',
    nodes: [
      // Industrial
      S('treasury', 0), S('treasury', 1), T('treasury.toll.1'), S('rally', 0), S('rally', 1), Y('treasury', 'rally', 1),
      T('rally.drums.1'), S('treasury', 2), T('treasury.toll.2'), S('rally', 2), T('rally.drums.2'),
      T('treasury.patron.1'), T('treasury.mercenaries.1'),
      // Modern
      S('treasury', 3), S('rally', 3), Y('treasury', 'rally', 2), T('rally.drums.3'), T('treasury.toll.3'),
      S('treasury', 4), S('rally', 4), T('rally.drums.4'),
    ],
  },
  {
    id: 'switchboard', name: 'Switchboard', level: 60, worldAge: 2,
    story: 'A many-barrelled gun in the middle of a cluster: it lights up its target, charges everything it hits and feeds each hit into the next lightning strike, while its Command reaches as far as the gun does. Three neighbouring lanes and two rank-two synergies, but no rank three and no finished side lane: that is the price of breadth.',
    nodes: [
      // Industrial
      S('shooter', 0), S('shooter', 1), T('shooter.volley.1'), T('shooter.hailstorm.1'), S('shooter', 2),
      T('shooter.volley.2'), T('shooter.hailstorm.2'),
      S('rally', 0), S('rally', 1), Y('rally', 'shooter', 1), T('rally.drums.1'), S('rally', 2),
      // Modern
      S('storm', 0), S('storm', 1), Y('shooter', 'storm', 1), S('shooter', 3), T('shooter.volley.3'),
      T('shooter.hailstorm.3'), S('rally', 3), Y('rally', 'shooter', 2), S('storm', 2),
      // Future
      S('shooter', 4), T('shooter.volley.4'), T('shooter.hailstorm.4'), S('storm', 3), Y('shooter', 'storm', 2),
      S('shooter', 5), T('shooter.volley.5'),
    ],
  },
  {
    id: 'dynamo', name: 'Dynamo', level: 60, worldAge: 2,
    story: 'The gun never stops and the lightning never waits: every hit charges its target and every twelfth shot throws a free chain from wherever it lands. Gun and Arc are neighbours; two finished gun paths make the fastest generator an Arc can have.',
    nodes: [
      // Industrial
      S('shooter', 0), S('shooter', 1), T('shooter.hailstorm.1'), T('shooter.volley.1'),
      S('shooter', 2), T('shooter.hailstorm.2'), T('shooter.volley.2'), T('shooter.longshot.1'), T('shooter.longshot.2'),
      S('storm', 0), S('storm', 1), Y('shooter', 'storm', 1), S('storm', 2),
      // Modern
      S('shooter', 3), S('storm', 3), Y('shooter', 'storm', 2), T('shooter.hailstorm.3'), T('shooter.volley.3'),
      S('shooter', 4), T('shooter.hailstorm.4'), T('shooter.volley.4'),
      // Future
      S('storm', 4), S('shooter', 5), S('storm', 5), Y('shooter', 'storm', 3),
      T('shooter.hailstorm.5'), T('shooter.volley.5'),
    ],
  },
  {
    id: 'six-short', name: 'Six Short', level: 60, worldAge: 2,
    story: 'What the cap forbids: it wanted both of Cryo\'s great synergies, Superconductor with the Arc and Black Ice with the Chem, and that costs 66 points. At 60 it has the first, stops one grade before the second, and owns just two small tiers besides.',
    nodes: [
      // Industrial
      S('storm', 0), S('storm', 1), S('storm', 2), S('snare', 0), S('snare', 1), Y('storm', 'snare', 1),
      T('snare.frost.1'), T('snare.brittle.1'), S('snare', 2), S('plague', 0), S('plague', 1),
      // Modern
      Y('snare', 'plague', 1), S('plague', 2), S('snare', 3), S('storm', 3), Y('storm', 'snare', 2), S('plague', 3),
      Y('snare', 'plague', 2),
      // Future
      S('snare', 4), S('storm', 4), S('plague', 4), S('snare', 5), S('storm', 5), Y('storm', 'snare', 3),
    ],
  },
];
