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
  // The player's ruling: a machine runs at most two masteries, and every pair has its combination nodes.
  maxLanes: 2,
  // Two full lanes and their three combination nodes cost 82 to 91; one full lane costs 36 to 42.
  pointCap: 60,
  cost: {
    // First core node of a lane: 1 point for the first mastery, 2 for the second. With two masteries at most
    // only these two entries are ever used; the rest keep the list's shape (the n-th mastery costs n points).
    install: [1, 2, 3, 4, 5, 6, 7, 8],
    // Grades I to VI; the first entry is unused (install replaces it). A spine costs 14 plus its install.
    core: [1, 2, 2, 3, 3, 4],
    // By grade column II to VI: a five-tier path costs 9, a showpiece always 3.
    tier: [1, 1, 2, 2, 3],
    // Combination nodes, ranks 1 to 3: what a tier of the same column costs (they sit in columns II, IV, VI).
    // The real price of a combination is the second spine; the node itself is cheap, so that it is always the
    // first thing a pair buys in its column. A pair's three nodes cost 6.
    synergy: [1, 2, 3],
  },
  // Version 2 (machine balance, concept/docs/MACHINE_BALANCE.md), fitted to ages of 30 waves and machine mode's
  // own gold (config MACHINE.gold): level 1 (placing the machine) 100 gold, level 20: 1,423, level 40: 23,300,
  // level 60: 381,000. Sum to level 20: 10,200; to 40: 178,000; to 60: 2.92 million. A board of six to twelve
  // machines is near the caps at about waves 30, 60 and 95. Overdrive levels go on along the same curve.
  // (Version 1 was 100 x 1.17 for ages of 60 waves. Power grows as (gold spent)^0.68 now: ln 1.10 / ln 1.15.)
  levelGold: { base: 100, growth: 1.15 },
  // Compounding: 10 levels = x2.6, 20 levels = x6.7. Applies to every weapon's damage and to salvage payouts.
  // Power grows as (gold spent)^0.61 along the curve, as in version 0 (5% at x1.08): in overdrive, worth per gold
  // falls by a quarter for every doubling of the gold put in. It never rises (that takes 17% a level).
  perLevel: { damagePct: 10 },
  // A core grade carries the old age step to the power 0.4: +32% damage (Gun +36%, Lance +40%), where version 0
  // had double damage. With the level bought alongside, a new grade raises a one-weapon machine by x1.45 to x1.53.
  gradeStepExp: 0.4,
  // Focus: a machine that runs ONE mastery gets +2% damage (and Salvage payout) for every point it has not spent.
  // A finished lane leaves 18 to 24 points: +36% to +48%. Installing a second mastery ends it.
  focus: { pctPerPoint: 2 },
  // What the grades give besides the damage step (section 4.4 of MASTERY.md). The weapon lanes get damage only:
  // with the level bought alongside, a grade then raises a one-weapon machine by about x1.5 and no more.
  grades: {
    // 15% crit at every grade (no step between grades): its crit tiers (Ricochet) and the crit combination
    // (Hot Reload) did nothing on a gun that never crits
    shooter: { crit: [0.15, 0.15, 0.15, 0.15, 0.15, 0.15] },
    bombard: {},
    marksman: {},
    plague: {},
    // two jumps from grade I, one more at V. (Grade VI gave a fourth: on a Fork Arc that one grade was x2.37,
    // MASTERY_NUMBERS.md round 2; without it x1.6.)
    storm: { chain: [1, 1, 1, 1, 2, 2] },
    snare: { slow: [0.30, 0.36, 0.42, 0.48, 0.54, 0.60] },
    rally: { buffDmg: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6], buffRate: [0, 0.04, 0.08, 0.12, 0.16, 0.2], range: [1.8, 1.8, 2, 2, 2.2, 2.4] },
    treasury: { income: 4, period: [1, 1, 1, 0.9, 0.9, 0.8], bounty: [0, 0, 0.05, 0.05, 0.1, 0.1] },
  },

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
        { name: 'Gun Arm', line: 'Installs a fast gun: eight shots a second at one enemy, 15% of them critical.' },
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
        { name: 'Storm Lattice', line: '32% more damage.' },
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
    'snare.brittle.3': { name: 'Heat Sink', line: 'Weapons on it and next to it fire 20% faster. Adds to Command boosts.', rule: 'Every module within 1.5 tiles that is not a Cryo, its own machine\'s other weapon included, gets fire rate x1.2. Several Heat Sinks: the strongest counts; it multiplies with Command boosts.' },
    'snare.brittle.5': { line: 'Weapons within 2.5 tiles carry its cold: their hits slow and expose.', rule: 'Every weapon within 2.5 tiles that is not a Command or Salvage module, its own machine\'s other weapon included, applies this Cryo\'s slow (its current value, 1.0 s) and its Brittle Exposed on every direct hit, wherever that hit lands (secondary hits such as bounces, arcs and fragments do not carry it).', card: 'Weapons within {t_reach} tiles carry slow {slow} + exposed' },
    // ---- Salvage (treasury)
    'treasury.toll.1': { name: 'Scrap Magnet', rule: 'Kills within 2.0 tiles pay x2 kill gold (the strongest Scrap Magnet counts; salvage kill-gold bonuses on one enemy cap at x4).' },
    'treasury.toll.3': { name: 'Strip for Parts' },
    'treasury.toll.4': { name: 'Mother Lode', rule: '1 in 8 kills inside its Scrap Magnet zone pays the x4 cap, and sprays coins that Gild every enemy within 1 tile (+50%).' },
    'treasury.mercenaries.1': { name: 'Scrap Volley', line: 'Half of each payout is fired as a volley at the front of the swarm.' },
    'treasury.mercenaries.2': { name: 'Seeker Rounds' },
    'treasury.mercenaries.3': { name: 'Blast Rounds' },
    'treasury.mercenaries.4': { name: 'Spare Parts', line: 'Each payout sends spare parts round: weapons near it fire 20% faster.', rule: 'Every other module within 1.8 tiles, its own machine\'s included, gets fire rate x1.2. Not a Command boost: it multiplies with one; the strongest Spare Parts counts.' },
    'treasury.mercenaries.5': { name: 'Arsenal', line: 'The whole payout becomes ammunition: triple the volley, no gold kept.' },
    'treasury.patron.1': { name: 'Parts Depot', line: 'Levels for the machines around it cost 25% less.', rule: 'Other machines within 1.8 tiles pay x0.75 for their levels; its own machine pays full price. The strongest Parts Depot counts; it multiplies with the Supply Contract item.', tradeoff: 'No effect unless the machines around it buy levels.', card: 'Levels of machines within {t_reach} tiles: -{100-t_price_mul%}%' },
    'treasury.patron.3': { name: 'Training Data', rule: 'The converted share G becomes XP = 2 x G x (XP per gold this wave), so item picks come sooner.' },
    'treasury.patron.5': { name: 'Prototype', line: 'Stops paying gold to build a Prototype; each one finished gives a free epic item pick.', rule: 'All payout gold goes into Prototype progress 1:1. A Prototype costs 8x the wave gold of the wave it starts in; each next one on this machine costs 50% more. A finished Prototype grants an epic item pick (queued like the item picks of a level-up).', card: 'A Prototype: {t_cost_wave_gold}x a wave\'s gold of payouts, each next one x{t_growth}' },
    // ---- Lance (marksman)
    'marksman.executioner.1': { name: 'Heavy Slug' },
    'marksman.executioner.2': { name: 'Core Seeker' },

    // ---- Command (rally)
    'rally.drums.1': { name: 'Sync Fire', line: 'Every 4 s (sooner at higher grades), every weapon it boosts fires a free shot.', rule: 'A beat timer of 4 s divided by (1 + this uplink\'s fire-rate boost). On the beat every weapon it boosts that has a target fires once without touching its cooldown (the Echo Chamber item does not repeat it).' },
    'rally.drums.2': { line: 'Each beat also sends out a ring that hits for half its weapons\' average.', rule: 'On each beat: damage = 0.5 x the average per-shot damage (after boost) of the weapons it boosts, to every enemy within its reach + 0.5 tiles, with the usual crowd falloff.', card: 'Ring: {t_share_of_avg_hit%}% of its weapons\' average hit' },
    'rally.drums.3': { line: 'While its weapons keep firing, boost and beat climb to x1.5 over 8 s.', rule: 'A ramp from 0 to 1 rising 1/8 per second while any weapon it boosts fired in the last second, falling 0.33 per second otherwise. Boost x(1 + 0.5 x ramp), rate part capped at +200% per weapon; beat interval divided by (1 + 0.5 x ramp).' },
    'rally.drums.5': { line: 'Every 4th beat, every weapon it boosts fires 3 free shots in 1 s.', rule: 'Every 4th beat each weapon it boosts (the whole network with Relay) fires 3 free shots spread over 1 s, staggered per weapon (at most 20 free shots per frame).' },
    'rally.banner.1': { name: 'Prime Unit', line: 'All its boost goes to one other machine: x2 as strong there.', rule: 'It picks one prime machine in its reach: the one that has dealt the most damage, checked again between waves. Every weapon of the prime machine gets boost x2; other machines get nothing from this uplink. Rate part capped at +200%.', tradeoff: 'The other machines in its reach lose its boost.', card: 'Prime machine: +{buffDmg%}% -> +{champ_boost%}%' },
    'rally.banner.2': { name: 'Jump Start', line: 'Weapons it boosts get +50% more boost for each grade they are behind it.', rule: 'For a weapon it boosts whose grade is lower than this uplink\'s: boost x(1 + 0.5 x the grade gap). Applies to the prime machine too. Rate part capped at +200%.', tradeoff: 'Nothing for weapons of its own grade or higher.', card: 'Grade I weapon next to a grade VI uplink: x{1+5*t_per_age_gap} (damage at most x{boost_cap})' },
    'rally.banner.5': { line: 'Its prime machine fights with double power and wears a white halo.', rule: 'Every weapon of its prime machine deals x2 damage on top of the boost, and the machine wears a white halo.', card: 'Prime machine damage x{t_power_mul} (all boosts at most x{boost_cap})' },
    'rally.signal.2': { name: 'Shared Sensors', line: 'Weapons it boosts see 0.8 tiles farther.', rule: 'Weapons it boosts get +0.8 tiles of range, flat (strongest wins): a Cryo field goes 1.8 -> 2.6, a Lance 5.0 -> 5.8.' },
    'rally.signal.3': { line: 'Links to uplinks within 3 tiles; their machines get the best boost.', rule: 'Command uplinks within 3.0 tiles of a Relay uplink join its network (chaining through other Relays). Every weapon boosted by any member gets the strongest boost in the network; the network shares one beat if any member has Sync Fire.', card: 'Links uplinks within {t_link} tiles' },
    'rally.signal.4': { line: 'Weapons it boosts borrow a trick from each mastery fighting beside them.', rule: 'For each mastery among the weapons it boosts, every other weapon it boosts gains that mastery\'s trick on its hits: Cryo - Slow 15% for 0.8 s; Chem - Poison 15% of the hit per second; Lance - 25% of hits ignore armour; Mortar - Cracked 20%; Arc - Charged 2 s; Gun - every 4th shot +1 target; a Salvage rig in its reach - kills Gilded +20%. A weapon never borrows its own mastery\'s trick.', card: '' },
    'rally.signal.5': { name: 'Open Channel', line: 'Every machine on the board gets half its boost, wherever it stands.', rule: 'Weapons outside its reach (and network) get 0.5x its boost, wherever they stand; the strongest boost wins as always. Weapons in its reach get the full boost.', card: 'Every weapon on the board: at least +{t_board_share*buffDmg%}%' },
    'shooter.volley.3': { rule: 'When a hit from this gun crits, the shot bounces to the nearest enemy not yet hit by this shot within 1.6 tiles, full damage, fresh crit roll. The chain goes on while it crits, up to 3 bounces per shot. Bounces count toward the 48 hits-per-shot cap.' },
    'plague.corrosion.2': { rule: 'Each second an enemy stays poisoned by this sprayer its poison rises by +50% of the base, to x4 after 6 s; it resets when the poison ends.' },
    'bombard.heavy.1': { rule: 'Fire rate x0.5, damage x1.8, radius x1.35, and this mortar\'s crowd falloff starts at 16 targets instead of 8. Single target x0.9, thick crowd about x1.22.' },
    'marksman.painter.3': { rule: 'The lane part of each beam stays as a scar for 2 s; enemies on it are Burning at 15% of the shot\'s damage per second (shared Burning; crowd falloff past 8 enemies on a scar). At most 4 scars per lance, 24 on the board; ticks 4 times a second.' },
    // ---- Arc (storm)
    'storm.static.2': { line: 'Its hits Charge enemies: other weapons\' hits on them spark arcs.' },
  },
};

// Example builds: the nodes in buying order. Every order is also a build order a machine can follow while it
// levels: its first 20 points need only the Industrial columns, its first 40 only the Modern ones.
// Version 2 of the list, after the player's ruling (two masteries at most, combinations for every pair): two
// one-mastery machines, six pairs with their rank-three combination, a support pair, an early build and the
// near-miss. The combination nodes are the first design's until the catalogue replaces a pair. No build buys a
// tier that the balance model measures as making its weapon worse (Sweep, Creeping Slick, Corpse Bloom, Rapid
// Pulse); Horizon cannot be avoided on the way to the other Sightline tiers (MASTERY.md 3.7).
export const PRESET_BUILDS: readonly PresetBuild[] = [
  {
    id: 'signal-gun', name: 'Signal Gun', level: 12, worldAge: 0,
    story: 'A first machine for the first bend: a fast gun with a longer barrel that also boosts the weapons around it, sets a beat for them and lights up whatever it shoots. Twelve points already buy the first combination of Command and Gun.',
    nodes: [
      S('shooter', 0), S('shooter', 1), T('shooter.volley.1'), T('shooter.hailstorm.1'),
      S('rally', 0), S('rally', 1), Y('rally', 'shooter', 1),
      T('shooter.longshot.1'), T('rally.drums.1'),
    ],
  },
  {
    id: 'thousand-rounds', name: 'Thousand Rounds', level: 60, worldAge: 2,
    story: 'One mastery and all of it: every Gun node, three showpieces on one weapon. It runs nothing else, so its 18 spare points become Focus, and no combination will ever be its own.',
    nodes: [
      // Industrial
      S('shooter', 0), S('shooter', 1), T('shooter.volley.1'), T('shooter.hailstorm.1'), T('shooter.longshot.1'),
      S('shooter', 2), T('shooter.volley.2'), T('shooter.hailstorm.2'), T('shooter.longshot.2'),
      // Modern
      S('shooter', 3), T('shooter.volley.3'), T('shooter.hailstorm.3'), T('shooter.longshot.3'),
      S('shooter', 4), T('shooter.volley.4'), T('shooter.hailstorm.4'), T('shooter.longshot.4'),
      // Future
      S('shooter', 5), T('shooter.volley.5'), T('shooter.hailstorm.5'), T('shooter.longshot.5'),
    ],
  },
  {
    id: 'deadline', name: 'Deadline', level: 60, worldAge: 2,
    story: 'The Lance alone: shots that split in five and bounce off the map edge, a boss killer and a painter. It skips the one Lance node that does not pay, so 21 spare points feed its Focus instead.',
    nodes: [
      // Industrial
      S('marksman', 0), S('marksman', 1), T('marksman.executioner.1'), T('marksman.lance.1'), T('marksman.painter.1'),
      S('marksman', 2), T('marksman.lance.2'), T('marksman.executioner.2'), T('marksman.painter.2'),
      // Modern
      S('marksman', 3), T('marksman.lance.3'), T('marksman.executioner.3'), T('marksman.painter.3'),
      S('marksman', 4), T('marksman.lance.4'), T('marksman.executioner.4'), T('marksman.painter.4'),
      // Future
      S('marksman', 5), T('marksman.lance.5'), T('marksman.executioner.5'),
    ],
  },
  {
    id: 'whiteout', name: 'Whiteout', level: 60, worldAge: 2,
    story: 'A wide cold field with a live wire through it: every enemy it slows is a free jump, so one bolt runs through the whole crowd and freezes the one it strikes first. Arc and Cryo together: Superconductor is what their two full spines buy.',
    nodes: [
      // Industrial
      S('storm', 0), S('storm', 1), S('storm', 2), S('snare', 0), S('snare', 1), Y('storm', 'snare', 1),
      T('snare.brittle.1'), T('snare.frost.1'), S('snare', 2), T('snare.brittle.2'),
      // Modern
      S('storm', 3), S('snare', 3), Y('storm', 'snare', 2), T('storm.static.1'), T('storm.fork.1'),
      T('storm.thunder.1'), S('storm', 4), T('storm.static.2'), T('storm.fork.2'), T('storm.thunder.2'),
      S('snare', 4), T('snare.brittle.3'),
      // Future
      S('storm', 5), S('snare', 5), Y('storm', 'snare', 3), T('storm.static.3'), T('storm.fork.3'),
    ],
  },
  {
    id: 'quagmire', name: 'Quagmire', level: 60, worldAge: 2,
    story: 'Its poison strips armour, grows by the second and rides into the swarm on sick enemies; then the shells come, each one setting a pool off, and every poisoned enemy a shell kills bursts and poisons its neighbours. Chem and Mortar together: the cascade is their rank-three combination.',
    nodes: [
      // Industrial
      S('plague', 0), S('plague', 1), S('plague', 2), T('plague.carrier.1'), T('plague.corrosion.1'), T('plague.flood.1'),
      S('bombard', 0), S('bombard', 1), Y('plague', 'bombard', 1), T('bombard.cluster.1'), T('bombard.siege.1'),
      S('bombard', 2), T('bombard.cluster.2'), T('bombard.siege.2'),
      // Modern
      S('plague', 3), T('plague.carrier.2'), T('plague.corrosion.2'), S('bombard', 3), Y('plague', 'bombard', 2),
      T('bombard.cluster.3'), S('plague', 4), T('plague.carrier.3'), T('plague.corrosion.3'),
      // Future
      S('bombard', 4), S('plague', 5), S('bombard', 5), Y('plague', 'bombard', 3),
      T('plague.corrosion.4'), T('plague.carrier.4'),
    ],
  },
  {
    id: 'dynamo', name: 'Dynamo', level: 60, worldAge: 2,
    story: 'The gun never stops and the lightning never waits: every hit charges its target and every twelfth shot throws a free chain from wherever it lands. Gun and Arc together: two finished gun paths make the fastest generator an Arc can have.',
    nodes: [
      // Industrial
      S('shooter', 0), S('shooter', 1), T('shooter.hailstorm.1'), T('shooter.volley.1'),
      S('shooter', 2), T('shooter.hailstorm.2'), T('shooter.volley.2'), T('shooter.longshot.1'),
      S('storm', 0), S('storm', 1), Y('shooter', 'storm', 1), S('storm', 2),
      // Modern
      S('shooter', 3), S('storm', 3), Y('shooter', 'storm', 2), T('shooter.hailstorm.3'), T('shooter.volley.3'),
      S('shooter', 4), T('shooter.hailstorm.4'), T('shooter.volley.4'), T('storm.static.1'),
      // Future
      S('storm', 4), T('storm.static.2'), S('shooter', 5), S('storm', 5), Y('shooter', 'storm', 3),
      T('shooter.hailstorm.5'), T('shooter.volley.5'),
    ],
  },
  {
    id: 'permafrost', name: 'Permafrost', level: 60, worldAge: 2,
    story: 'A wide cold field over acid pools: the pools slow, every cold pulse makes the poison bite at once, and every six seconds the pools freeze whatever stands in them. Cryo and Chem together hold a bend and melt it.',
    nodes: [
      // Industrial
      S('plague', 0), S('plague', 1), S('plague', 2), T('plague.corrosion.1'), T('plague.carrier.1'),
      S('snare', 0), S('snare', 1), Y('snare', 'plague', 1), T('snare.brittle.1'), T('snare.frost.1'),
      S('snare', 2), T('snare.brittle.2'),
      // Modern
      S('plague', 3), T('plague.corrosion.2'), S('snare', 3), Y('snare', 'plague', 2), T('plague.carrier.2'),
      S('plague', 4), T('plague.corrosion.3'), T('plague.carrier.3'), S('snare', 4), T('snare.brittle.3'),
      T('snare.brittle.4'),
      // Future
      S('plague', 5), S('snare', 5), Y('snare', 'plague', 3), T('plague.corrosion.4'), T('plague.carrier.4'),
    ],
  },
  {
    id: 'switchboard', starter: true, name: 'Switchboard', level: 60, worldAge: 2,
    story: 'A many-barrelled gun that is also the cluster\'s commander: its boost reaches as far as its long barrel shoots, it lights up its target, and every twentieth shot calls a volley from every weapon it boosts. Command and Gun together, both spines complete.',
    nodes: [
      // Industrial
      S('shooter', 0), S('shooter', 1), T('shooter.volley.1'), T('shooter.hailstorm.1'), S('shooter', 2),
      T('shooter.volley.2'), T('shooter.hailstorm.2'), T('shooter.longshot.1'),
      S('rally', 0), S('rally', 1), Y('rally', 'shooter', 1), T('rally.drums.1'), S('rally', 2), T('rally.drums.2'),
      // Modern
      S('shooter', 3), S('rally', 3), Y('rally', 'shooter', 2), T('shooter.volley.3'), T('shooter.hailstorm.3'),
      S('shooter', 4), T('shooter.volley.4'), T('shooter.hailstorm.4'), T('rally.drums.3'),
      // Future
      S('rally', 4), S('shooter', 5), S('rally', 5), Y('rally', 'shooter', 3),
      T('shooter.volley.5'), T('shooter.hailstorm.5'),
    ],
  },
  {
    id: 'depot', name: 'The Depot', level: 40, worldAge: 1,
    story: 'It carries no gun: it pays gold, boosts every weapon around it and sets the beat they all fire on. Salvage and Command together: its cluster\'s kills pay more and the toughest enemy in reach is tagged for an instant payout.',
    nodes: [
      // Industrial
      S('treasury', 0), S('treasury', 1), T('treasury.toll.1'), S('rally', 0), S('rally', 1), Y('treasury', 'rally', 1),
      T('rally.drums.1'), S('treasury', 2), T('treasury.toll.2'), S('rally', 2), T('rally.drums.2'),
      T('treasury.patron.1'), T('treasury.mercenaries.1'),
      // Modern
      S('treasury', 3), S('rally', 3), Y('treasury', 'rally', 2), T('rally.drums.3'), T('treasury.toll.3'),
      S('treasury', 4), S('rally', 4), T('rally.drums.4'), T('treasury.toll.4'),
    ],
  },
  {
    id: 'four-short', name: 'Four Short', level: 60, worldAge: 2,
    story: 'What the cap forbids: a complete Mortar that also wanted Line Barrage, the rank-three combination with the Lance. That costs 64 points. At 60 it has every Mortar node and a Lance that ranges and reaches for it, and stops one grade short of the barrage.',
    nodes: [
      // Industrial
      S('bombard', 0), S('bombard', 1), T('bombard.cluster.1'), T('bombard.heavy.1'), T('bombard.siege.1'),
      S('bombard', 2), T('bombard.cluster.2'), T('bombard.heavy.2'), T('bombard.siege.2'),
      S('marksman', 0), S('marksman', 1), Y('bombard', 'marksman', 1), T('marksman.executioner.1'), T('marksman.painter.1'),
      S('marksman', 2), T('marksman.executioner.2'),
      // Modern
      S('bombard', 3), T('bombard.cluster.3'), T('bombard.heavy.3'), T('bombard.siege.3'),
      S('marksman', 3), Y('bombard', 'marksman', 2), S('bombard', 4), T('bombard.cluster.4'), T('bombard.heavy.4'),
      // Future
      T('bombard.siege.4'), S('marksman', 4), S('bombard', 5), T('bombard.cluster.5'), T('bombard.heavy.5'),
      T('bombard.siege.5'),
    ],
  },
];
