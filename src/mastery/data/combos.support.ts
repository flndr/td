// Combination catalogue, part "support": the 13 pairs that involve Salvage or Command.
// Owner: the combination designer for this part. Three ranks per pair to start with; ids are
// `syn:<a>+<b>:<rank>` with a before b in MASTERY_RULES.laneOrder (treasury, rally, shooter, storm, snare,
// plague, bombard, marksman = Salvage, Command, Gun, Arc, Cryo, Chem, Mortar, Lance).
// The catalogue for the owner, with the reasons, the abuse checks and what each node shows on the character
// sheet, is concept/docs/COMBINATIONS_SUPPORT.md. Every number is a starting value for the balancer.
//
// Words used in every rule of this file:
// - "weapons it boosts" = every weapon that carries this machine's Command boost, its own weapon included.
// - "machines it boosts" = the machines those weapons stand on, its own included unless the rule says "other".
// - "on every payout" = each time its rig pays, whatever the payout is turned into (gold, volleys, XP, a
//   Prototype). A payout-triggered effect never reads the amount paid.
// - "kept" = a payout-triggered effect with no enemy to use it on waits (up to the number given) and is released
//   one per second when enemies are in range, so Harvest's payouts at the end of a wave are not lost.
// - Gold bonuses are salvage bonuses: they count as Gilded (strongest wins) and stay inside the cap of x4 kill
//   gold on one enemy. Freezes go through the one freeze gate (1.5 s, then 1.5 s immune, never bosses, off at
//   the live cap). Extra hits respect the 48 hits per shot. Nothing an effect causes can trigger that effect again.
import type { PairDef, SynergyDef } from '../contract';

export const PAIRS_SUPPORT: readonly PairDef[] = [
  // ---------------------------------------------------------------- Salvage + Command (treasury + rally)
  { a: 'treasury', b: 'rally', name: 'The Depot',
    line: 'It carries no weapon: it pays, it leads, and its cluster\'s kills end up in its press.',
    fantasy: 'Gold threads run from every kill its cluster makes back to the rig, one enemy at a time wears its claim tag, and every twenty seconds a gold ring opens over the cluster and everything fires double. It is fun because your best weapons become your earners without giving up a single shot.',
    ideas: [
      'Requisition: every payout orders one free shot from every weapon it boosts.',
      'Prize Machine: the machine in its reach with the most kills this wave is boosted twice over next wave.',
      'Supply Crate: every 5th payout drops a crate on a machine it boosts: its next level costs 10% less.',
      'Wreck Rights: a boss killed inside its reach leaves a wreck; the rig strips it for 5 payouts over 10 s.',
      'Piece Rate: every 25 kills made by the weapons it boosts, the rig pays out at once.',
      'Last Lot: the last enemy of every wave goes to auction: it pays triple to whoever kills it.',
      'Standing Contract: each wave it names one enemy kind; kills of that kind by its cluster pay +50%.',
    ] },

  // ---------------------------------------------------------------- Salvage + Gun (treasury + shooter)
  { a: 'treasury', b: 'shooter', name: 'Brass Mill',
    line: 'A gun that keeps count: every kill in a row pays more, and payouts come back as bullets.',
    fantasy: 'A tally wheel on its flank clicks up with every kill and the coins get bigger with it; when the press pays, the belt runs gold for a few seconds. It is fun because you watch a number climb and you know it is money: let the gun rest for two seconds and the count is gone.',
    ideas: [
      'Spent Brass: every 40 shots the press turns the casings into a quarter payout.',
      'Bullion Round: every 10th payout casts one round from the payout itself: 20x damage, a kill pays triple.',
      'Field Raise: every 100 kills of its gun give this machine one free level until the wave ends, up to 5.',
      'Chip Shots: crits of its gun knock scrap off big enemies: 1% of their kill gold a crit, up to 25% each.',
      'Hot Hand: while the tally is above 10, every shot of its gun hits one more enemy.',
      'Contract Kill: its gun always shoots the enemy worth the most gold in range; that kill pays +50%.',
      'Brass Rain: at a full tally every kill showers casings: enemies within 1 tile are Gilded +30% for 3 s.',
    ] },

  // ---------------------------------------------------------------- Salvage + Arc (treasury + storm)
  { a: 'treasury', b: 'storm', name: 'Arc Furnace',
    line: 'Lightning that plates what it strikes in gold, and then comes back for the gold.',
    fantasy: 'Every enemy its bolt touches walks on sparkling gold, a gilded enemy that dies throws a spark into its neighbour, and every so often one bolt forks to every gilded enemy on the board at once. It is fun because the gold shows you where the lightning will go next.',
    ideas: [
      'Tap the Furnace: each payout overcharges the next strike: it starts on two enemies at once.',
      'Chain Yield: the further down the chain an enemy dies, the more it pays: +15% per jump before it.',
      'Slag Puddles: enemies its lightning kills melt into a hot puddle for 3 s that burns what walks through.',
      'Scrap Rods: wrecks of its kills stand as lightning rods for 3 s: chains jump through them for free.',
      'Flash Smelt: a strike that kills 3 or more enemies at once makes the rig pay out on the spot.',
      'Hot Furnace: each kill stokes it: +2% lightning damage a kill, up to +50%, cooling 5% a second.',
      'Magnet Crane: its strikes magnetise wrecks: each kill within 3 tiles brings the next payout 0.2 s closer.',
    ] },

  // ---------------------------------------------------------------- Salvage + Cryo (treasury + snare)
  { a: 'treasury', b: 'snare', name: 'Cold Storage', favourite: true,
    line: 'It puts the richest enemy on ice, takes a toll at the door and liquidates the field.',
    fantasy: 'With every payout one enemy snaps into a block of gold ice and bursts into coins if your weapons break it in time; everything else pays a toll just for walking in. It is fun because the rig points at the best target on the lane and dares you to kill it before it thaws.',
    ideas: [
      'Deep Shelf: wrecks that fall in its field keep: each raises the next payout by 2%, up to double.',
      'Ice Block: a Frozen Asset that outlives its freeze drops its plating: Cracked 50% for 4 s.',
      'Brine Tap: each pulse that catches 5 or more enemies brings the next payout 0.3 s closer.',
      'Shard Dividend: an enemy that dies frozen shatters into coin shards that hit and gild 2 neighbours.',
      'Impound: every 3rd Frozen Asset is lifted by the claw and set down 1 tile back up the lane.',
      'Second Lot: the weapon that breaks a Frozen Asset gets a free shot at the next richest enemy.',
      'Winter Stock: every enemy frozen during a wave adds 1% to that wave\'s Harvest, up to +50%.',
    ] },

  // ---------------------------------------------------------------- Salvage + Chem (treasury + plague)
  { a: 'treasury', b: 'plague', name: 'Leach Works',
    line: 'Its acid leaches the gold out of enemies while they are still walking.',
    fantasy: 'Poisoned enemies trail gold drips all the way down the lane, the press tips its waste onto the road in a wide green pool, and every fourth pour is a golden lake that strips armour and doubles every bounty in it. It is fun because it earns from everything it touches, even what gets away, and the lane ends up painted in its colours.',
    ideas: [
      'Sump: its pools are basins: each enemy that dies in one adds to its haul, paid when the pool dries.',
      'Residue: an enemy that dies while it drips leaves a puddle of the poison where it fell, for 3 s.',
      'Rendered Down: an enemy killed by a poison tick dissolves whole: it pays +50%.',
      'Gold Fever: an enemy that has dripped its full share takes double poison from then on.',
      'Pickling Bath: armour is metal: every armoured enemy it poisons pays 5% of its kill gold, once.',
      'Assay: its pools show what an enemy is worth: the richest enemy in each pool is Exposed +25%.',
      'Distillate: for every 100 gold leached in a wave, its poison is 5% stronger until the wave ends.',
    ] },

  // ---------------------------------------------------------------- Salvage + Mortar (treasury + bombard)
  { a: 'treasury', b: 'bombard', name: 'Compactor', favourite: true,
    line: 'It presses the wrecks it makes into shells and fires them back.',
    fantasy: 'Every few seconds the press slams, a cube of scrap drops into the tube and a glowing shell flies out; the more it has just killed, the bigger the cube. It is fun because the mortar feeds itself: a good blast loads the next shell, a heap of kills pays by the heap, and in the end the shells land molten.',
    ideas: [
      'Vault Shell: every 10th payout is fired as one shell: 5x damage, and its kills pay triple.',
      'Crater Claim: the claw works each crater: a blast that kills 3 or more pays a quarter payout.',
      'Wrecking Ball: scrap shells roll on 2 tiles up the lane after landing, crushing what they pass.',
      'Coin Shrapnel: enemies killed by a blast burst into scrap that hits 3 neighbours and gilds them.',
      'Hopper Dump: every 5th payout empties the hopper: six scrap shells in two seconds.',
      'Magnet Shell: gold from kills within 3 tiles of a blast flies to this machine and counts 10% more.',
      'Buyback: 2% of the kill gold its shells earn is paid into this machine\'s own next level.',
    ] },

  // ---------------------------------------------------------------- Salvage + Lance (treasury + marksman)
  { a: 'treasury', b: 'marksman', name: 'Harpoon',
    line: 'One clean shot, one whole wreck: it spears the lane and winches the value home.',
    fantasy: 'A kill in one blow leaves a whole wreck, and a whole wreck pays more; every payout casts the next slug from scrap, and the great shot flies out to the edge of the map and tears back along its own line. It is fun because every shot is a small bet: did it kill clean?',
    ideas: [
      'Skewer: every extra enemy one shot kills raises the gold of all its kills by 20%, up to double.',
      'Tow Cable: the shot leaves a cable on the lane for 2 s; wrecks made on it are hauled in for +30%.',
      'Prize Shot: its lance always aims at the enemy worth the most gold in its range.',
      'Core Sample: the first big enemy on its line gives up 3% of its kill gold a hit, up to 30%.',
      'Salvage Tug: a big enemy it hits is hooked for 2 s: Slowed 30% while the claw strips its plating.',
      'Self-Made: half the extra gold from clean kills is paid into this machine\'s own next level.',
      'Long Haul: the further away a clean kill is made, the more it pays: +10% for each tile.',
    ] },

  // ---------------------------------------------------------------- Command + Gun (rally + shooter)
  { a: 'rally', b: 'shooter', name: 'Signal Gun',
    line: 'A gun that leads: it lights the target, widens the net and calls the volleys.',
    fantasy: 'White tracers pick out one enemy and every weapon near it hits that enemy harder; every few seconds the gun\'s count runs out and the whole cluster fires in the same frame. It is fun because the gun you wanted in the middle of the cluster anyway now runs the cluster.',
    ideas: [
      'Walk the Fire: weapons it boosts turn to the gun\'s target whenever they can reach it.',
      'Covering Fire: while a slow weapon it boosts is reloading, its gun fires 30% faster.',
      'Roll Call: every 2 s its gun puts one shot into the target of each weapon it boosts.',
      'Hot Barrels: each crit of its gun gives every weapon it boosts +10% crit chance for 2 s.',
      'Ammo Runner: every 10th shot of each weapon it boosts is fired twice.',
      'Last Round: when its gun kills, the slowest weapon it boosts reloads at once.',
    ] },

  // ---------------------------------------------------------------- Command + Arc (rally + storm)
  { a: 'rally', b: 'storm', name: 'Substation', favourite: true,
    line: 'Its uplink is a power line: arcs stand between its machines, and the whole grid strikes.',
    fantasy: 'Crackling arcs hang between this machine and its neighbours, right across the lane, and whatever walks under them is shocked; the more the cluster fires, the more often the lightning answers. It is fun because you build the fence yourself: where you place the next machine decides where the lightning stands.',
    ideas: [
      'Feeder Lines: every strike also leaps from each machine it boosts to the enemy nearest that machine.',
      'Step-Up: a machine at the end of a Live Link fires 15% faster while enemies are under that link.',
      'Lightning Rods: its chains may jump to a machine it boosts and leap on from there with fresh reach.',
      'Load Shedding: when a weapon it boosts has nothing to shoot, its fire rate is lent to the Arc.',
      'Flashover: an enemy killed under a Live Link bursts in a full chain.',
      'Peak Load: every 15 s all Live Links flare for 2 s: triple damage and twice as wide.',
      'Common Ground: enemies its lightning strikes cannot recharge shields for 4 s.',
    ] },

  // ---------------------------------------------------------------- Command + Cryo (rally + snare)
  { a: 'rally', b: 'snare', name: 'Cold Trap',
    line: 'Its cold field is a trap and the uplink springs it: caught, frozen, shot by everyone.',
    fantasy: 'The ring fills with slowed enemies, flashes white, and every weapon in the cluster fires into it in the same instant; later the cold reaches every machine it boosts and the whole trap freezes shut. It is fun because you can see it coming: the fuller the ring, the closer the snap.',
    ideas: [
      'Heat Exchange: each enemy in its cold makes the weapons it boosts fire 2% faster, up to +30%.',
      'Ice Wire: the links to the machines it boosts ice the lane: an enemy crossing one is Frozen once.',
      'Cold Finish: enemies below 20% health caught by a pulse are Frozen so the cluster can finish them.',
      'Held Breath: the Cryo waits for a crowd: a pulse held back for 3 s is twice as wide.',
      'Long Shadow: enemies that leave its field still Slowed stay Slowed for 3 s more.',
      'Bait: its field marks the slowest enemy in it; every weapon it boosts gets +25% crit against it.',
      'Winter Quarters: a weapon it boosts that fires 5 s without a pause gains +25% fire rate until it rests.',
    ] },

  // ---------------------------------------------------------------- Command + Chem (rally + plague)
  { a: 'rally', b: 'plague', name: 'Wildfire',
    line: 'Its chem is fuel: what it soaks, the cluster sets alight and finishes off.',
    fantasy: 'Green enemies burst into white flame the moment another weapon touches them, and the half-dead simply drop; in the end every machine in the cluster stands in its own toxic cloud and fires coated rounds. It is fun because one sprayer turns every plain weapon near it into a chemical one.',
    ideas: [
      'Burn Order: every 12 s the uplink lights every pool of its Chem at once: 3 s of fire on all inside.',
      'Gas Call: every 5 s its sprayer throws a free pool onto the target of the strongest weapon it boosts.',
      'Fever Pitch: each enemy that dies Poisoned in its reach speeds the cluster by 2% for 3 s, up to +30%.',
      'Marker Dye: Poisoned enemies are seen by the whole net: weapons it boosts reach them 1 tile farther.',
      'Backdraft: a Burning enemy that dies in one of its pools sets the whole pool alight for 2 s.',
      'Dosing Clock: on every beat, Poisoned enemies in its reach take 1 s of their poison at once.',
      'Sterile Field: enemies inside its reach that are Poisoned cannot be healed or recharge shields.',
    ] },

  // ---------------------------------------------------------------- Command + Mortar (rally + bombard)
  { a: 'rally', b: 'bombard', name: 'Firebase',
    line: 'Fire support on call: the cluster\'s kills, eyes and targets bring its shells down.',
    fantasy: 'Every kill its cluster makes is answered by a shell on the same spot, its mortar fires wherever one of its machines can see, and with every fifth shell all the cluster\'s targets go up at once. It is fun because the shells always land where the fight is.',
    ideas: [
      'Danger Close: shells that land within 1 tile of a machine it boosts deal +40%.',
      'Ranging Fire: a shell that kills nothing makes the next one home in on its target for +50%.',
      'Smoke Shells: every 4th shell is smoke: enemies in it are Slowed 30% and the cluster crits them more.',
      'Counter-Battery: when an enemy slips past the last machine it boosts, the mortar fires at it at once.',
      'Rolling Barrage: on every beat a line of 3 shells walks up the lane ahead of the cluster\'s first enemy.',
      'Fuse Caps: every 6th hit of each weapon it boosts bursts like a small shell: 25% of the mortar\'s blast.',
      'Last Protective Fire: when the gate is hit, every weapon it boosts and the mortar fire at once.',
    ] },

  // ---------------------------------------------------------------- Command + Lance (rally + marksman)
  { a: 'rally', b: 'marksman', name: 'Crossfire', favourite: true,
    line: 'One aims, all fire: beams from every machine in its net cross on the same enemy.',
    fantasy: 'Its lance fires and thin lines flick in from every machine around it, crossing on the target and raking whatever stands in their way; idle weapons far down the lane turn and shoot at what it has just hit. It is fun because one long shot becomes a star of beams, and the star grows with every machine you add.',
    ideas: [
      'Relay Shot: where its line ends, the nearest machine it boosts fires the shot on along its own best line.',
      'Kill Order: the first enemy its lance hits is under orders for 3 s: weapons it boosts always crit it.',
      'Sabot Issue: every 6th hit of each weapon it boosts flies on through its target for 2 tiles.',
      'Sight Line: its beam stays on the lane for 2 s; enemies on that line are Exposed to its cluster.',
      'Rangefinder: weapons it boosts gain half of the range its lance has over theirs.',
      'Lead by Example: each enemy one shot pierces raises its boost by 3% for 4 s, up to +30%.',
      'Last Word: an enemy that gets past every machine it boosts takes one free lance shot in the back.',
    ] },
];

export const SYNERGIES_SUPPORT: readonly SynergyDef[] = [
  // ---------------------------------------------------------------- Salvage + Command (treasury + rally)
  // First design's three nodes, kept. Changed: Salvage Orders reads the boost (it was a flat 15%) and has a
  // ceiling; its sentence about the machine's own weapons is gone (a Depot has none since the two-mastery rule).
  { id: 'syn:treasury+rally:1', a: 'treasury', b: 'rally', rank: 1, column: 1, name: 'Salvage Orders',
    line: 'Kills by weapons it boosts pay more gold: half the boost they carry, at least 15%.',
    rule: 'Every weapon that carries this machine\'s Command boost claims its kills for the rig: the enemy counts as Gilded when it dies. The value is half of the damage boost that weapon carries from this machine, never less than 15% and never more than 60%: 15% up to Command grade III, 20% at grade IV, 30% at grade VI, and twice that on its Prime Unit. Strongest gild wins and the cap on salvage bonuses holds (x4 kill gold on one enemy).',
    numbers: { gilded: 0.15, boost_share: 0.5, max: 0.6 },
    impl: 'kill and death (free): onDeath with listensDeaths on the Command module; the killer carries this module\'s boost; Gilded with value clamp(boost_share x the killer\'s received damage boost, gilded, max)' },
  { id: 'syn:treasury+rally:2', a: 'treasury', b: 'rally', rank: 2, column: 3, name: 'Claim Tag',
    line: 'Tags the toughest enemy in reach. If it dies tagged, the rig pays out at once.',
    rule: 'Every 3 s it tags the enemy with the most health and shield within its Command reach + 1 tile (bosses included) for 4 s: Exposed +15% and Gilded +50%. If that enemy dies while tagged, the Salvage rig makes one full payout at once, with everything its payouts do, at most one such payout every 3 s. With the Spotter tier the tag rides on the Spotter\'s mark and the stronger Exposed counts.',
    numbers: { every: 3, duration: 4, exposed: 0.15, gilded: 0.5, extra_reach: 1, payout_gap: 3 },
    impl: 'counter or timer + economy (free): step timer on the Command module, Exposed and Gilded statuses, onDeath -> payout() of the sibling Salvage module' },
  { id: 'syn:treasury+rally:3', a: 'treasury', b: 'rally', rank: 3, column: 5, name: 'Windfall',
    line: 'Every 20 s, a 5 s Windfall: weapons it boosts fire twice as fast, kills pay double.',
    rule: 'A 20 s timer that only runs while enemies are on the board. Then, for 5 s, every weapon that carries its Command boost fires x2 as fast (inside the usual +200% cap on boosted fire rate) and every enemy such a weapon kills is Gilded +100% (inside the x4 cap). A gold ring over the cluster shows it.',
    numbers: { every: 20, duration: 5, rate_mul: 2, gilded: 1 },
    impl: 'counter or timer + economy (free): step timer, boost/aura rate part, onDeath Gilded' },

  // ---------------------------------------------------------------- Salvage + Gun (treasury + shooter)
  { id: 'syn:treasury+shooter:1', a: 'treasury', b: 'shooter', rank: 1, column: 1, name: 'Running Tally',
    line: 'Each kill within 2 s of the last adds to its tally: +5% gold a step, up to +100%.',
    rule: 'Its gun keeps a tally. A kill by the gun within 2 s of its last kill raises the tally by 1, up to 20. Two seconds without a kill and the tally is back at 0. Every kill of the gun pays +5% gold for each step the tally shows at that moment, so from the 21st kill in a row every kill pays double. It is a salvage bonus: strongest wins against Gilded, inside the cap of x4 kill gold on one enemy; a boss pays half of it. The tally is a wheel of 20 pips on the machine.',
    numbers: { window: 2, per_step: 0.05, max_steps: 20, boss_share: 0.5 },
    impl: 'kill and death (free): kill hook on the Gun module with two slots (time of the last kill, tally); a step hook lets it lapse; extra gold through the Gilded cap' },
  { id: 'syn:treasury+shooter:2', a: 'treasury', b: 'shooter', rank: 2, column: 3, name: 'Scrap Belt',
    line: 'Each payout loads 3 s of scrap rounds: +60% damage, and their kills count double.',
    rule: 'On every payout the rig links scrap rounds into the gun\'s belt: enough for 3 seconds of firing, at most 18 seconds loaded. The belt only runs while the gun fires, so nothing is lost between waves. While it runs, every hit of the gun deals +60% damage and every kill of the gun raises the tally by 2 instead of 1. Free shots use the belt too.',
    numbers: { seconds: 3, max_loaded: 18, damage_bonus: 0.6, tally_steps: 2 },
    impl: 'economy + counter (free): payout hook on the Salvage module adds to a slot of the sibling Gun module; the Gun\'s shot hook spends 1 / fire rate; preHit multiplies; kill hook adds the tally' },
  { id: 'syn:treasury+shooter:3', a: 'treasury', b: 'shooter', rank: 3, column: 5, name: 'Full Tally',
    line: 'A full tally cashes in: an instant payout and 4 s of double fire rate. It restarts at 10.',
    rule: 'When the tally reaches 20 the machine cashes in: its rig makes one full payout at once, with everything its payouts do (so the Scrap Belt is loaded again), and its gun fires twice as fast for 4 s (inside the +200% cap on boosted fire rate). The tally then starts again from 10. At most one cash-in every 8 s; until then a full tally simply stays full.',
    numbers: { at: 20, restart: 10, rate_mul: 2, duration: 4, min_gap: 8 },
    impl: 'counter + economy (free): the kill hook on the Gun module, at a full tally, calls payout() of the sibling Salvage module and sets a timed dynRate on the Gun' },

  // ---------------------------------------------------------------- Salvage + Arc (treasury + storm)
  { id: 'syn:treasury+storm:1', a: 'treasury', b: 'storm', rank: 1, column: 1, name: 'Electroplate',
    line: 'Its lightning plates what it strikes: Gilded +25% for 4 s. Lightning seeks the gilded.',
    rule: 'Every enemy struck by its Arc (jumps included) is Gilded +25% for 4 s: it pays that much more gold, whoever kills it (shared Gilded: strongest wins, inside the x4 cap; a boss is plated +12%). And gold conducts: its lightning jumps to a Gilded enemy from 1.5 times its jump range, 3.5 tiles at most. That is the reach Charged gives; the two do not add. Gold from any source counts, Gold Dust and Golden Road included, so a gilded stretch of lane pulls its chains along.',
    numbers: { gilded: 0.25, boss_gilded: 0.12, duration: 4, jump_mul: 1.5, jump_cap: 3.5 },
    impl: 'on-hit status (free): hit hook on the Arc module, Gilded. The jump reach is inside fire code (small, storm.ts): the chain loop\'s reach test accepts Gilded as it accepts Charged, behind a stats flag set by this node' },
  { id: 'syn:treasury+storm:2', a: 'treasury', b: 'storm', rank: 2, column: 3, name: 'Ground Fault',
    line: 'A Gilded enemy that dies in its range throws a spark: half a strike, and it gilds too.',
    rule: 'When a Gilded enemy dies inside its Arc\'s range, killed by anything, a spark jumps from it to the nearest enemy within 1.6 tiles: 50% of the Arc\'s damage, credited to the Arc, and that enemy is Gilded +25% for 4 s. At most 8 sparks a second. A kill made by a spark throws no spark. Sparks deal the Arc\'s normal damage: Thunderclap\'s x4 does not apply.',
    numbers: { damage: 0.5, reach: 1.6, max_per_s: 8, gilded: 0.25, duration: 4 },
    impl: 'kill and death (free): onDeath with listensDeaths on the Arc module (victim Gilded and inside its range), death queue, token bucket, one F_NOHOOK hit, Gilded' },
  { id: 'syn:treasury+storm:3', a: 'treasury', b: 'storm', rank: 3, column: 5, name: 'Lodestrike',
    line: 'Every 4th payout, one bolt strikes every Gilded enemy on the board. Its kills pay double.',
    rule: 'On every 4th payout its Arc throws a Lodestrike without touching its cooldown: one bolt that hits every Gilded enemy on the whole board, 48 at most, for 150% of the Arc\'s damage. Enemies it kills pay double (Gilded +100%, bosses +50%, inside the x4 cap). It deals the Arc\'s normal damage: Thunderclap\'s x4 does not apply, and it does not jump on. With no Gilded enemy on the board it is kept, 2 at most, and thrown one second after its Arc next strikes.',
    numbers: { every_payouts: 4, damage: 1.5, max_hits: 48, gilded: 1, boss_gilded: 0.5, kept: 2 },
    impl: 'counter + economy (free): payout hook on the Salvage module counts; a step hook on the Arc module, only when a Lodestrike is due, passes once over the live enemies for Gilded and hurts each; Gilded' },

  // ---------------------------------------------------------------- Salvage + Cryo (treasury + snare)
  { id: 'syn:treasury+snare:1', a: 'treasury', b: 'snare', rank: 1, column: 1, name: 'Frozen Asset',
    line: 'Each payout freezes the richest enemy in its cold field. Killed frozen, it pays double.',
    rule: 'On every payout its Cryo picks the enemy worth the most gold inside its cold field and puts it on ice for 1.5 s: it is Frozen if it can be (shared Frozen rules: 1.5 s, then 1.5 s immune, never bosses, off at the live cap), and held at the Cryo\'s full slow if it cannot. For those 1.5 s it is Gilded +100% (a boss +50%; inside the x4 cap), whoever kills it. With no enemy in the field the freeze is kept, up to 6.',
    numbers: { gilded: 1, boss_gilded: 0.5, freeze_time: 1.5, kept: 6, release_gap: 1 },
    impl: 'economy (free): payout hook on the Salvage module; one pass over the enemies in the sibling Cryo module\'s field (own buffer) for the highest kill gold; freeze(e), Gilded' },
  { id: 'syn:treasury+snare:2', a: 'treasury', b: 'snare', rank: 2, column: 3, name: 'Weigh Station',
    line: 'Every enemy that enters its cold field pays 10% of its kill gold on the spot, once.',
    rule: 'The first time a pulse of its Cryo touches an enemy, that enemy pays a toll of 10% of its kill gold at once (a boss 5%). The toll is paid whether the enemy later dies or reaches the gate. An enemy pays it once in its life, whichever machine takes it. It counts toward the cap of x4 kill gold on one enemy. With Long Throw or Wide Field the station is wherever the field is.',
    numbers: { toll: 0.1, boss_toll: 0.05 },
    impl: 'on-hit status (free): pulse hook on the Cryo module, one enemy flag bit (tolled), the gold summed and paid once per pulse (ctx.addGold)' },
  { id: 'syn:treasury+snare:3', a: 'treasury', b: 'snare', rank: 3, column: 5, name: 'Liquidation',
    line: 'Every 4th payout freezes its whole field. What dies in the next 3 s pays double.',
    rule: 'On every 4th payout the Frozen Asset becomes a Liquidation: every enemy in its cold field is Frozen (shared Frozen rules; a boss takes the Cryo\'s full slow for 1.5 s instead) and Gilded +100% for 3 s (a boss +50%), inside the x4 cap, whoever kills it. With no enemy in the field it is kept, 2 at most.',
    numbers: { every_payouts: 4, gilded: 1, boss_gilded: 0.5, duration: 3, freeze_time: 1.5, kept: 2 },
    impl: 'counter + economy (free): payout counter on the Salvage module; one query of the sibling Cryo module\'s field (own buffer); freeze(e), Gilded' },

  // ---------------------------------------------------------------- Salvage + Chem (treasury + plague)
  { id: 'syn:treasury+plague:1', a: 'treasury', b: 'plague', rank: 1, column: 1, name: 'Leaching',
    line: 'Enemies it poisons drip gold: 2% of their kill gold each second, up to 30% each.',
    rule: 'While an enemy is Poisoned by its Chem it drips gold: 2% of its kill gold per second, paid once a second, up to 30% of its kill gold in its whole life (a boss: up to 10%). The drip is paid whether or not the enemy dies. One enemy never drips more than its limit in all, however many machines poison it. The drip counts toward the cap of x4 kill gold on one enemy. Long Rot and carriers keep enemies dripping after they have left the pools.',
    numbers: { per_second: 0.02, max_share: 0.3, boss_max_share: 0.1 },
    impl: 'on-hit status (free): hit hook on the Chem module for its own poison ticks (F_DOT) adds to the enemy\'s paid-fraction field (the one Strip for Parts uses) and to a sum on the module, paid once a second' },
  { id: 'syn:treasury+plague:2', a: 'treasury', b: 'plague', rank: 2, column: 3, name: 'Tailings',
    line: 'Each payout tips the press\'s waste onto the lane beside it: a wide pool of its poison.',
    rule: 'On every payout the press tips its tailings onto the lane point nearest to the machine: a pool of its Chem\'s poison at full strength, 1.5 times as wide as its normal pool, for 5 s. It is a pool of the Chem like any other: enemies in it drip, and every pool ability works in it. There is one tailings pool per machine, outside the pool cap; a new one replaces the old. With no enemy on the board the tailings are kept, up to 6 payouts of them, and poured one after another.',
    numbers: { radius_mul: 1.5, duration: 5, kept: 6 },
    impl: 'economy + zone (free): payout hook on the Salvage module adds one pool of the sibling Chem module at the lane point nearest the machine (ctx.near), the way Gold Dust places its zone' },
  { id: 'syn:treasury+plague:3', a: 'treasury', b: 'plague', rank: 3, column: 5, name: 'Aqua Regia',
    line: 'Every 4th payout pours a golden pool: fast drip, no armour, and deaths in it pay double.',
    rule: 'Every 4th tailings pool is Aqua Regia: a golden pool twice as wide as its normal pool, for 6 s. It poisons like any pool of the Chem. Enemies in it drip five times as fast (their limit stays), lose all armour (Cracked 100% while they stand in it) and are Gilded +100% while in it and for 1 s after (a boss +50%; inside the x4 cap), whoever kills them.',
    numbers: { every_payouts: 4, radius_mul: 2, duration: 6, drip_mul: 5, cracked: 1, gilded: 1, boss_gilded: 0.5, linger: 1 },
    impl: 'counter + zone (free): payout counter on the Salvage module flags every 4th tailings pool; zoneTick on the Chem module sets Cracked and Gilded and the faster drip for the flagged pool' },

  // ---------------------------------------------------------------- Salvage + Mortar (treasury + bombard)
  { id: 'syn:treasury+bombard:1', a: 'treasury', b: 'bombard', rank: 1, column: 1, name: 'Pressed Scrap',
    line: 'Each payout fires a free scrap shell: +10% damage for every kill since the last one.',
    rule: 'On every payout its mortar fires one free scrap shell at its own target, without touching its cooldown. The scrap shell deals +10% damage for each enemy its mortar has killed since the last scrap shell, up to +150% (15 kills), and carries every ability of the mortar. Kills made by a scrap shell count for the next one. With no enemy in range the shell is kept, up to 6 kept shells. It counts for the mortar\'s shot counters like any free shot.',
    numbers: { per_kill: 0.1, max_bonus: 1.5, kept: 6, release_gap: 1 },
    impl: 'economy + counter (free): payout hook on the Salvage module launches a tagged shell with the stats of the sibling Mortar module (ctx.lob / free shot); kill hook on the Mortar module counts kills; preHit on the Mortar module multiplies the tagged shell\'s hits' },
  { id: 'syn:treasury+bombard:2', a: 'treasury', b: 'bombard', rank: 2, column: 3, name: 'By the Heap',
    line: 'Kills that fall together pay more: +15% gold for each kill already in the heap.',
    rule: 'A heap is every kill its mortar makes within 0.8 s of the first one. The second kill of a heap pays +15% gold, the third +30%, and so on up to +90% from the seventh kill on. Bomblets, skips and aftershocks that land in that time join the heap; the next heap starts with the first kill after it. It is a salvage bonus: strongest wins against Gilded, and the cap of x4 kill gold on one enemy holds. A boss that dies in a heap pays half of the bonus.',
    numbers: { window: 0.8, per_kill: 0.15, max: 0.9, boss_share: 0.5 },
    impl: 'kill and death (free): kill hook on the Mortar module with two slots (time of the heap\'s first kill, kills in the heap); extra gold through the Gilded cap' },
  { id: 'syn:treasury+bombard:3', a: 'treasury', b: 'bombard', rank: 3, column: 5, name: 'Slag Pour',
    line: 'Scrap shells land molten: a slag pool that burns, and what dies in it pays double.',
    rule: 'Every scrap shell (Pressed Scrap) leaves a slag pool where it lands, as wide as its blast, for 4 s. Enemies in it are Burning at 50% of the mortar\'s hit per second (shared Burning) and are Gilded +100% while they stand in it and for 1 s after (bosses +50%; inside the x4 cap). At most 3 slag pools per machine at once; they are outside the pool cap. Slag is not poison: nothing sets it off.',
    numbers: { duration: 4, burn_share: 0.5, gilded: 1, boss_gilded: 0.5, linger: 1, max_pools: 3 },
    impl: 'zone and landing (free): land hook on the Mortar module for the tagged scrap shell adds an ability zone (ctx.zone); its zoneTick sets Burning and Gilded' },

  // ---------------------------------------------------------------- Salvage + Lance (treasury + marksman)
  { id: 'syn:treasury+marksman:1', a: 'treasury', b: 'marksman', rank: 1, column: 1, name: 'Clean Kill',
    line: 'An enemy its lance kills in one blow leaves a whole wreck: +50% gold.',
    rule: 'When a hit of its lance kills an enemy that still had more than half of its health before that hit, the kill is clean and pays +50% gold. Every beam of the lance counts: prongs, sweeps and bounces. It is a salvage bonus: strongest wins against Gilded, inside the cap of x4 kill gold on one enemy. A boss is far too big to die in one blow, so it does not pay it.',
    numbers: { health_above: 0.5, gold_bonus: 0.5 },
    impl: 'kill and death (free): preHit on the Lance module notes the enemy\'s health share before the hit, the kill hook pays through the Gilded cap' },
  { id: 'syn:treasury+marksman:2', a: 'treasury', b: 'marksman', rank: 2, column: 3, name: 'Scrap Slug',
    line: 'Each payout casts a scrap slug: the next lance shot hits twice as hard and kills clean.',
    rule: 'On every payout the rig casts one scrap slug, at most 6 waiting. The next shot of its lance fires it: every hit of that shot deals double damage, and every kill it makes counts as a Clean Kill whatever health the enemy had. One slug per shot; free shots use slugs too.',
    numbers: { damage_mul: 2, kept: 6 },
    impl: 'economy + counter (free): payout hook on the Salvage module adds to a slot of the sibling Lance module; its shot hook spends one; preHit multiplies; the kill hook of Clean Kill reads the flag' },
  { id: 'syn:treasury+marksman:3', a: 'treasury', b: 'marksman', rank: 3, column: 5, name: 'Reel-In',
    line: 'Every 3rd slug is a harpoon: it flies to the map edge, then tears back along its line.',
    rule: 'Every 3rd scrap slug is a harpoon. Its shot flies on to the edge of the map, and 0.4 s later it is winched back along the same line and hits everything on that line a second time at full slug damage. Kills on both passes are clean and pay +100% instead of +50% (inside the x4 cap). Only its main line comes back: prongs and bounces fly once. The way back has its own 48 hits, is not a shot for any counter, and never returns twice.',
    numbers: { every_slugs: 3, return_delay: 0.4, return_damage: 1, gold_bonus: 1 },
    impl: 'counter + inside fire code (small, marksman.ts): the Horizon ray for this one shot, and a delayed second line test over the same segment (the way Aftershock repeats a blast)' },

  // ---------------------------------------------------------------- Command + Gun (rally + shooter)
  // First design's three nodes, kept. Changed: Tracer Rounds reads the Command's boost (it was a flat 10%).
  { id: 'syn:rally+shooter:1', a: 'rally', b: 'shooter', rank: 1, column: 1, name: 'Tracer Rounds',
    line: 'Its gun lights up its target: Exposed by half its Command boost, at least 10%, for 2 s.',
    rule: 'Every hit of its gun on its main target sets Exposed for 2 s. The value is half of its Command\'s damage boost and never less than 10%: 10% at Command grade II, 20% at grade IV, 30% at grade VI. Shared Exposed: strongest wins, cap 50%. Extra targets, bounces and fragments do not carry it. So the gun carries the boost onto the enemy: every weapon on the board that hits the lit enemy gains, also one the uplink cannot reach.',
    numbers: { exposed: 0.1, duration: 2, boost_share: 0.5 },
    impl: 'on-hit status (free): hit hook on the Gun module (main target only), Exposed with value max(exposed, boost_share x buffDmg of the sibling Command module)' },
  { id: 'syn:rally+shooter:2', a: 'rally', b: 'shooter', rank: 2, column: 3, name: 'Line of Sight',
    line: 'Its Command reaches every machine its gun can reach.',
    rule: 'The Command\'s reach becomes the gun\'s range whenever that is longer; it is never shorter than its own reach. Both count with their own tiers: a Long Barrel gun (range x1.8) carries the full boost 4.3 tiles out, a Spray gun changes nothing. Boost strength is unchanged.',
    numbers: { reach_from_gun: 1 },
    impl: 'stats (free): range of the Command module = max(own range, range of the sibling Gun module)' },
  { id: 'syn:rally+shooter:3', a: 'rally', b: 'shooter', rank: 3, column: 5, name: 'Fire Order',
    line: 'Every 20th shot of its gun calls a volley: every weapon it boosts fires a free shot.',
    rule: 'A counter on its gun (free shots count). On the 20th shot, at most once every 3 s: the enemy that shot hits is Exposed +30% for 3 s, and every weapon that carries its Command boost fires one free shot at its own target without touching its cooldown (the Sync Fire rule; at most 20 free shots per frame). With Sync Fire owned it is a second beat that runs as fast as the gun fires.',
    numbers: { every: 20, min_gap: 3, exposed: 0.3, duration: 3, free_shots: 1 },
    impl: 'counter or timer (free): shot hook on the Gun module; calls the beat (free shots) of the sibling Command module; Exposed' },

  // ---------------------------------------------------------------- Command + Arc (rally + storm)
  { id: 'syn:rally+storm:1', a: 'rally', b: 'storm', rank: 1, column: 1, name: 'Live Links',
    line: 'A standing arc joins it to each machine it boosts. Enemies under an arc are shocked.',
    rule: 'A standing arc runs from this machine to each other machine inside its Command reach, to the 4 nearest at most. An enemy within 0.25 tiles of an arc takes 40% of its Arc\'s damage per second (4 ticks a second, armour applies, credited to the Arc) and is Charged for 2 s. The damage is counted from the Arc\'s plain strike: Thunderclap and Arc Welder do not change it. An enemy under several arcs is hurt by one of them. With no other machine in reach, one arc runs to the nearest point of the lane instead. Arcs burn only while enemies are on the board.',
    numbers: { links: 4, half_width: 0.25, damage_per_s: 0.4, charged: 2 },
    impl: 'zone and landing (free): up to 4 line zones (the Afterglow scar list) owned by the Arc module, rebuilt at recompute from the sibling Command module\'s list of machines in reach; their zoneTick hurts (F_AREA) and sets Charged' },
  { id: 'syn:rally+storm:2', a: 'rally', b: 'storm', rank: 2, column: 3, name: 'Induction',
    line: 'Every 40th hit landed by the weapons it boosts gives its Arc a free strike.',
    rule: 'The machine counts every hit landed by a weapon it boosts. Its own strikes count; free strikes, Live Links and damage over time do not. At 40 hits its Arc fires one free strike at its own target without touching its cooldown, at most one per second. A free strike deals the Arc\'s normal damage: Thunderclap\'s x4 does not apply to it. With nothing in the Arc\'s range the count waits at 40.',
    numbers: { every_hits: 40, max_per_s: 1 },
    impl: 'counter (free): the Combined Arms path (the aura sets a bit on each boosted weapon; the core\'s borrowed hit handler) adds to a counter on the Arc module; ctx.freeShot on the Arc module' },
  { id: 'syn:rally+storm:3', a: 'rally', b: 'storm', rank: 3, column: 5, name: 'Grid Strike',
    line: 'Every 3rd strike is also thrown from every machine it boosts: a full chain from each.',
    rule: 'A counter on its Arc (free strikes count). On every 3rd strike, besides its own chain, a chain with all its jumps and abilities starts from each other machine inside its Command reach, 6 machines at most, on the enemy nearest to that machine within the Arc\'s range of it. Each of those chains deals 60% damage. All chains of one grid strike share the 48 hits of that shot and no enemy is hit twice. They deal the Arc\'s normal damage: Thunderclap\'s x4 does not apply. Alone, with no other machine in reach, its own chain is thrown twice.',
    numbers: { every: 3, machines: 6, damage: 0.6 },
    impl: 'cross-module trigger (the entry point the new hook needs anyway, as Dynamo Barrel: a chain of the Arc module started on a given enemy): shot counter on the Arc module, one nearest-enemy query per machine in the sibling Command module\'s list' },

  // ---------------------------------------------------------------- Command + Cryo (rally + snare)
  { id: 'syn:rally+snare:1', a: 'rally', b: 'snare', rank: 1, column: 1, name: 'Sprung Trap',
    line: 'When a pulse catches 6 or more enemies, every weapon it boosts fires a free shot.',
    rule: 'When one pulse of its Cryo slows 6 or more enemies, the trap is sprung: every weapon it boosts fires one free shot at its own target without touching its cooldown (the Sync Fire rule; at most 20 free shots per frame), and its own Cryo pulses again at once. A boss in the pulse counts as 6. At most one sprung trap every 5 s.',
    numbers: { enemies: 6, boss_counts: 6, free_shots: 1, min_gap: 5 },
    impl: 'counter or timer (free): pulse hook on the Cryo module (the number of enemies hit) calls the beat (free shots) of the sibling Command module' },
  { id: 'syn:rally+snare:2', a: 'rally', b: 'snare', rank: 2, column: 3, name: 'Cold Chain',
    line: 'Its cold pulses also go out from every machine it boosts, at half size.',
    rule: 'Each pulse of its Cryo is repeated around every other machine inside its Command reach, 8 at most: half the field\'s radius, the full slow, half the pulse damage, and every on-pulse status of the Cryo (Brittle\'s Exposed; Undertow\'s shove, inside the shared budget). Relay pulses never Freeze by themselves. An enemy is hit by one pulse of a round only. Enemies caught by relay pulses count for the Sprung Trap: the trap is the whole cluster now.',
    numbers: { radius: 0.5, slow: 1, damage: 0.5, machines: 8 },
    impl: 'extra hits through the existing hooks (free): pulse hook on the Cryo module, one query per machine in the sibling Command module\'s list (own buffer), slow and F_AREA hits under one shot mark' },
  { id: 'syn:rally+snare:3', a: 'rally', b: 'snare', rank: 3, column: 5, name: 'Zero Hour',
    line: 'A trap sprung on 12 or more freezes them all; for 3 s its cluster hits Frozen for double.',
    rule: 'When the trap is sprung with 12 or more enemies caught (relay pulses count, a boss counts as 6), it is Zero Hour: every enemy caught is Frozen (shared Frozen rules; a boss takes the Cryo\'s full slow for 1.5 s instead), every weapon it boosts fires 2 free shots instead of 1, and for 3 s the weapons it boosts deal double damage to Frozen enemies. Shatter\'s double does not multiply with it: the stronger of the two counts. At most one Zero Hour every 12 s; a smaller catch still springs the plain trap.',
    numbers: { enemies: 12, free_shots: 2, frozen_mul: 2, duration: 3, min_gap: 12, freeze_time: 1.5 },
    impl: 'counter or timer (free): pulse hook on the Cryo module, freeze(e), the beat of the sibling Command module; the double damage is a timed bit on the Combined Arms path (preHit of boosted weapons, target Frozen)' },

  // ---------------------------------------------------------------- Command + Chem (rally + plague)
  { id: 'syn:rally+plague:1', a: 'rally', b: 'plague', rank: 1, column: 1, name: 'Accelerant',
    line: 'Poisoned enemies hit by a weapon it boosts catch fire: 30% of the hit a second, 2 s.',
    rule: 'Its poison soaks enemies. When a weapon it boosts hits an enemy that is Poisoned by its Chem, that enemy is Burning at 30% of the hit per second for 2 s (shared Burning: strongest wins; a weapon\'s burn is capped at 3 times its own hit per second). Fire and poison tick side by side. Its own pools smoulder too: enemies standing in them are Burning at 20% of its poison per second, so the node works with no other weapon near.',
    numbers: { burn_share: 0.3, burn_time: 2, own_pool_burn: 0.2 },
    impl: 'on-hit status (free): the Combined Arms path (the aura sets a bit on each boosted weapon; the core\'s borrowed hit handler) sets Burning when the target is poisoned by this Chem; zoneTick on the Chem module for its own pools' },
  { id: 'syn:rally+plague:2', a: 'rally', b: 'plague', rank: 2, column: 3, name: 'Mop-Up',
    line: 'A Poisoned enemy below 12% health dies at once when a weapon it boosts hits it.',
    rule: 'When a weapon it boosts hits an enemy that is Poisoned, by anything, and has less than 12% of its health left, the enemy dies at once; the kill belongs to that weapon. Never bosses. The poison ticks of its own Chem count as hits, so it mops up inside its own pools too.',
    numbers: { health_below: 0.12 },
    impl: 'on-hit status (free): the Combined Arms path (hit handler of boosted weapons) and the hit hook of the Chem module; the kill goes through the Culling perk\'s execute, which already spares bosses' },
  { id: 'syn:rally+plague:3', a: 'rally', b: 'plague', rank: 3, column: 5, name: 'Gas Mains',
    line: 'Every machine it boosts vents a toxic cloud and fires coated rounds that poison.',
    rule: 'The uplink pipes its chem to every machine inside its Command reach, 8 at most, its own included. Each stands in a permanent cloud of radius 1 tile that poisons at 60% of its Chem\'s poison per second (outside the pool cap; with Miasma its own machine keeps the stronger cloud). And every hit of a weapon it boosts Poisons its target at 50% of the Chem\'s poison per second for 3 s (shared Poisoned: strongest wins). Both are the Chem\'s own poison: Accelerant lights it, Mop-Up finishes it, and every tier that rides on its poison rides on these.',
    numbers: { machines: 8, cloud_radius: 1, cloud_share: 0.6, hit_share: 0.5, hit_time: 3 },
    impl: 'zone and landing (free): one permanent ability zone per machine in reach, owned by the Chem module, rebuilt at recompute; on-hit status through the Combined Arms path (Poisoned with the Chem module as its source)' },

  // ---------------------------------------------------------------- Command + Mortar (rally + bombard)
  { id: 'syn:rally+bombard:1', a: 'rally', b: 'bombard', rank: 1, column: 1, name: 'Follow-Up',
    line: 'When a weapon it boosts kills, its mortar drops a half shell on that spot. One a second.',
    rule: 'When a weapon that carries its Command boost kills an enemy inside its mortar\'s range, the mortar lobs one follow-up shell onto the spot where the enemy fell: 50% damage, full blast, every on-hit ability of the mortar, without touching its cooldown. At most one follow-up per second. Kills by its own mortar call one too; kills by a follow-up shell do not. Follow-ups are not shots for the mortar\'s counters.',
    numbers: { damage: 0.5, max_per_s: 1 },
    impl: 'kill and death (free): onDeath with listensDeaths on the Mortar module (the killer carries the sibling Command\'s boost), ctx.lob with the Mortar\'s stats at the place of death' },
  { id: 'syn:rally+bombard:2', a: 'rally', b: 'bombard', rank: 2, column: 3, name: 'Spotting Net',
    line: 'Its mortar can shell anything within 2 tiles of a machine it boosts.',
    rule: 'Every machine inside its Command reach spots for the mortar: the mortar may aim at any enemy within 2 tiles of one of them, as well as at anything in its own range. Follow-up shells reach as far: a kill a spotter saw calls one too. Machines boosted only through Relay or Open Channel do not spot. Artillery\'s minimum range still holds. The boost itself is unchanged.',
    numbers: { spot_radius: 2 },
    impl: 'stats (free, at recompute): the Mortar module\'s list of lane tiles gains the tiles within spot_radius of each machine in the sibling Command module\'s list; one line in the core\'s range test lets those tiles pass (small)' },
  { id: 'syn:rally+bombard:3', a: 'rally', b: 'bombard', rank: 3, column: 5, name: 'Time on Target',
    line: 'Every 5th shell, one more shell lands on the target of every weapon it boosts.',
    rule: 'A counter on its mortar (free shots count, follow-ups do not). With every 5th shell, one more full shell of its mortar lands at the same moment on the target of each other weapon it boosts, 6 shells at most, wherever those targets are. They carry every ability of the mortar, are not shots for its counters and call no follow-ups. Alone, with no other weapon in reach, the 5th shell lands twice.',
    numbers: { every: 5, shells: 6, damage: 1 },
    impl: 'counter (free): shot hook on the Mortar module; ctx.targets for each weapon in the sibling Command module\'s list (own buffer), ctx.lob with the Mortar\'s stats' },

  // ---------------------------------------------------------------- Command + Lance (rally + marksman)
  { id: 'syn:rally+marksman:1', a: 'rally', b: 'marksman', rank: 1, column: 1, name: 'Converge',
    line: 'When its lance fires, every machine it boosts fires a thin lance at the same enemy.',
    rule: 'With every shot of its lance, each other machine inside its Command reach, 6 at most, fires a thin beam from where it stands through the lance\'s target: 30% of the lance\'s damage, half its width, 4 tiles long, hitting everything on its line. The beams are the lance\'s own hits: they share the 48 hits of the shot, an enemy is hit once per shot (by the lance itself first), and they carry its on-hit abilities at their own damage. They are not shots for the lance\'s counters. Alone, with no other machine in reach, the lance fires one such beam itself 0.3 s after the shot.',
    numbers: { machines: 6, damage: 0.3, width: 0.5, length: 4 },
    impl: 'extra hits through the existing hooks (free): shot hook on the Lance module; its first target again (ctx.targets, own buffer), then one line query (ctx.line) per machine in the sibling Command module\'s list' },
  { id: 'syn:rally+marksman:2', a: 'rally', b: 'marksman', rank: 2, column: 3, name: 'Indirect Fire',
    line: 'Weapons it boosts with nothing in range fire at what its lance just hit, however far.',
    rule: 'Every enemy its lance hits is spotted for 3 s. A weapon it boosts that has no enemy in its own range may fire at a spotted enemy instead, however far away it is: guns, arcs, mortars, chem sprayers and other lances do; a Cryo does not. Such shots deal 75% damage. The lance itself gains nothing from it.',
    numbers: { spotted: 3, damage: 0.75 },
    impl: 'inside targeting code (small, core): when a boosted weapon finds no target on its own tiles, pickTargets falls back to the spotted list kept on the Lance module (the hits of its last shots, 48 at most) and skips the range test; the aura sets the flag. The list is the one Far Strike (Arc + Lance) keeps' },
  { id: 'syn:rally+marksman:3', a: 'rally', b: 'marksman', rank: 3, column: 5, name: 'Full Battery',
    line: 'Every 3rd shot, the beams from its machines are full lances with all its abilities.',
    rule: 'A counter on its lance (free shots count). On every 3rd shot the beams of Converge are full lances, from the 4 nearest machines at most: 100% damage, full width, the lance\'s own range from where each machine stands, with every ability of the lance (they split, pierce and paint as it does). Each such lance has its own 48 hits. They are not shots for the lance\'s counters and call no further beams. Kill Shot stays the lance\'s own: a copy never carries it.',
    numbers: { every: 3, machines: 4, damage: 1 },
    impl: 'cross-module trigger (the entry point the new hook needs anyway, as Line Barrage: the Lance module\'s fire function run from another origin toward a given enemy): shot counter on the Lance module' },
];
