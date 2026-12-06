// Items: what the old perk picks became. Owner: the mastery design (concept/docs/MASTERY.md, section "Items").
// Each of the old game's 21 perks (PERKS in src/config.ts) is one item here. An item works for the ONE machine it
// is fitted to, so its numbers are larger than the old perk's, which worked for every tower on the board.
// `perk` names the old perk whose effect the simulation can carry over, scoped to the machine. One item has no
// `perk`: the Dividend Unit replaces Interest with a new effect (the old one paid for gold held back).
// All numbers are starting values to tune.
import type { ItemDef, ItemRules } from '../contract';

export const ITEM_RULES: ItemRules = {
  // One slot from the start, five on a machine of level 60. A run hands out about one item every two waves, so
  // with these levels a board has a few more items than good slots early (a choice) and about as many late.
  slotsAtLevel: [1, 10, 25, 40, 60],
  // Taking an item off stops the machine's weapons for 5 seconds: moving items is allowed, shuffling one item
  // between machines for every purchase or every wave is not worth it. Fitting is free.
  unfitPause: 5,
  // One of each on a machine. Five damage items on the best machine would be the same answer every time and
  // would pile the run's power onto one tile; a second copy goes to the next machine instead.
  stackOnOneMachine: false,
};

export const ITEMS: readonly ItemDef[] = [
  // ---------------------------------------------------------------- common: one figure of the machine
  { id: 'amplifier', name: 'Power Amplifier', rarity: 'common', kind: 'fit', perk: 'dmg',
    line: 'This machine deals 20% more damage.',
    rule: 'Every weapon on this machine deals 20% more damage: shots, blasts, pulses, lightning and poison. It multiplies with the level bonus and with boosts. Salvage payouts and Command boosts are not damage and do not change.',
    numbers: { damage_mul: 1.2 } },
  { id: 'cycler', name: 'Rapid Cycler', rarity: 'common', kind: 'fit', perk: 'rate',
    line: 'This machine\'s weapons fire 15% faster.',
    rule: 'Every weapon on this machine fires 15% faster: shots, shells, pulses, strikes and pool throws. Salvage payouts and the Command beat keep their own pace.',
    numbers: { rate_mul: 1.15 } },
  { id: 'long-lens', name: 'Long Lens', rarity: 'common', kind: 'fit', perk: 'range',
    line: 'This machine\'s weapons reach 12% farther.',
    rule: 'The range of every weapon on this machine is 12% longer, the Command\'s reach and the Cryo\'s field included. Blast, pool and shot width do not change.',
    numbers: { range_mul: 1.12 } },
  { id: 'scrap-scoop', name: 'Scrap Scoop', rarity: 'common', kind: 'fit', perk: 'gold',
    line: 'Enemies this machine kills pay 50% more gold.',
    rule: 'Kill gold of every enemy killed by a weapon of this machine x1.5. Poison and fire count for the machine that set them. It multiplies with Gilded and stands outside the x4 cap on salvage bonuses, as the old kill-gold perk did.',
    numbers: { gold_mul: 1.5 } },
  { id: 'recorder', name: 'Field Recorder', rarity: 'common', kind: 'fit', perk: 'xp',
    line: 'Enemies this machine kills give 50% more experience.',
    rule: 'Experience of every enemy killed by a weapon of this machine x1.5. Poison and fire count for the machine that set them.',
    numbers: { xp_mul: 1.5 } },
  { id: 'gyro', name: 'Precision Gyro', rarity: 'common', kind: 'fit', perk: 'crit',
    line: 'This machine\'s hits crit 10% more often.',
    rule: '+10 points of crit chance for every hit of this machine that can crit. Crit chance never passes 100%.',
    numbers: { crit_add: 0.1 } },
  { id: 'weak-point', name: 'Weak-Point Scanner', rarity: 'common', kind: 'fit', perk: 'critmul',
    line: 'This machine\'s crits hit for x3.5 instead of x2.5.',
    rule: 'Crits of this machine deal +1.0 more of the hit: x3.5 with the standard x2.5. It is worth as much as the machine crits: fit it where the crit chance is.',
    numbers: { crit_mul_add: 1 } },

  // ---------------------------------------------------------------- rare: one lane of the machine
  { id: 'twin-feed', name: 'Twin Feed', rarity: 'rare', kind: 'fit', perk: 'shooter', mastery: 'shooter',
    line: 'Its Gun hits one more enemy with every shot and deals 15% more damage.',
    rule: 'The Gun on this machine hits 1 more target per shot (the limit of 8 targets holds; a spare shot goes into the main target with Triple Shot) and deals x1.15 damage. It needs the Gun lane.',
    numbers: { extra_targets: 1, damage_mul: 1.15 } },
  { id: 'blast-powder', name: 'Blast Powder', rarity: 'rare', kind: 'fit', perk: 'bombard', mastery: 'bombard',
    line: 'Its Mortar deals 25% more damage in a 10% wider blast.',
    rule: 'Blasts of the Mortar on this machine deal x1.25 damage and are x1.1 as wide, bomblets and sky shells included. It needs the Mortar lane.',
    numbers: { damage_mul: 1.25, radius_mul: 1.1 } },
  { id: 'freeze-valve', name: 'Deep-Freeze Valve', rarity: 'rare', kind: 'fit', perk: 'snare', mastery: 'snare',
    line: 'Its Cryo pulses deal 40% more and freeze one enemy in ten that they hit.',
    rule: 'Pulses of the Cryo on this machine deal x1.4 damage, and each enemy a pulse hits has a 10% chance to be Frozen (shared Frozen rules: 1.5 s, then 1.5 s immune, never bosses, off at the live cap). It needs the Cryo lane.',
    numbers: { damage_mul: 1.4, freeze_chance: 0.1 } },
  { id: 'forked-electrode', name: 'Forked Electrode', rarity: 'rare', kind: 'fit', perk: 'storm', mastery: 'storm',
    line: 'Its Arc jumps two more times and deals 15% more damage.',
    rule: 'Lightning of the Arc on this machine makes 2 more jumps per strike and deals x1.15 damage. It needs the Arc lane.',
    numbers: { extra_jumps: 2, damage_mul: 1.15 } },
  { id: 'bore-kit', name: 'Heavy Bore Kit', rarity: 'rare', kind: 'fit', perk: 'marksman', mastery: 'marksman',
    line: 'Its Lance deals 35% more damage and its shot is 12% wider.',
    rule: 'Shots of the Lance on this machine deal x1.35 damage and are x1.12 as wide, split shots included. It needs the Lance lane.',
    numbers: { damage_mul: 1.35, width_mul: 1.12 } },
  { id: 'carrier-agent', name: 'Carrier Agent', rarity: 'rare', kind: 'fit', perk: 'plague', mastery: 'plague',
    line: 'Its poison is 30% stronger and spreads from enemies that die poisoned.',
    rule: 'Poison of the Chem on this machine x1.3. When an enemy poisoned by this machine dies, its poison passes on to the enemies beside it (the spreading rule of the old game, once per death). It needs the Chem lane.',
    numbers: { poison_mul: 1.3, spread: 1 } },
  { id: 'resonator', name: 'Signal Resonator', rarity: 'rare', kind: 'fit', perk: 'rally', mastery: 'rally',
    line: 'Its Command boost is 25% stronger.',
    rule: 'The damage and fire-rate boost of the Command on this machine x1.25: 40% and 12% become 50% and 15%. The caps on boosts hold. It needs the Command lane.',
    numbers: { boost_mul: 1.25 } },
  { id: 'compactor', name: 'Compactor', rarity: 'rare', kind: 'fit', perk: 'treasury', mastery: 'treasury',
    line: 'Its Salvage rig pays 35% more gold with every payout.',
    rule: 'Every payout of the Salvage rig on this machine x1.35, before its tiers share it out (volleys, experience and Prototypes grow with it). It needs the Salvage lane.',
    numbers: { payout_mul: 1.35 } },
  { id: 'gate-plating', name: 'Gate Plating', rarity: 'rare', kind: 'use', perk: 'lives',
    line: 'Use it: the gate gains 25 strength at once.',
    rule: 'Used from the stash, it adds 25 to the gate\'s strength at once (it can go above the starting strength) and is gone. It is not fitted to a machine.',
    numbers: { gate_strength: 25 } },

  // ---------------------------------------------------------------- epic: a new behaviour for the machine
  { id: 'detonator-caps', name: 'Detonator Caps', rarity: 'epic', kind: 'fit', perk: 'boom',
    line: 'Enemies this machine kills explode for 15% of their health.',
    rule: 'An enemy killed by a weapon of this machine explodes: the enemies beside it take 15% of its max health (the explosion rule of the old game, at most 3x this machine\'s strongest hit). Enemies killed by an explosion explode too, through the death queue.',
    numbers: { max_hp_share: 0.15 } },
  { id: 'cull-circuit', name: 'Cull Circuit', rarity: 'epic', kind: 'fit', perk: 'execute',
    line: 'Its hits kill any enemy below 10% health at once. Never bosses.',
    rule: 'When a hit of this machine leaves an enemy below 10% of its max health, the enemy dies at once. Bosses are never culled. Poison and fire of this machine count as its hits.',
    numbers: { health_share: 0.1 } },
  { id: 'echo-chamber', name: 'Echo Chamber', rarity: 'epic', kind: 'fit', perk: 'echo',
    line: 'Every shot of this machine has a 20% chance to fire twice.',
    rule: 'Each shot of each weapon on this machine has a 20% chance to fire a second time at once (shells, strikes, pulses and pool throws too). Echoed shots count for every "every Nth shot" tier and synergy, as before.',
    numbers: { chance: 0.2 } },
  // New effect (the old Interest paid 3% of the gold HELD after each wave: a reward for not spending, against the
  // first pillar). No `perk`: the simulation has to build this one.
  { id: 'dividend-unit', name: 'Dividend Unit', rarity: 'epic', kind: 'fit',
    line: 'After each cleared wave it pays 1% of the gold spent on this machine.',
    rule: 'When a wave is cleared, this machine pays gold equal to 1% of all the gold spent on it: placing, levels and overdrive levels. It replaces the old Interest perk, which paid for gold held back; this one pays for gold put to work. Fit it to the dearest machine.',
    numbers: { share_of_spent: 0.01 } },
  { id: 'supply-contract', name: 'Supply Contract', rarity: 'epic', kind: 'fit', perk: 'cost',
    line: 'Levels of this machine cost 10% less.',
    rule: 'Every level this machine buys while the contract is fitted costs 10% less, overdrive levels included (the old Fire Sale perk for one machine). It multiplies with Parts Depot. Selling refunds the gold really paid.',
    numbers: { level_price_mul: 0.9 } },
];
