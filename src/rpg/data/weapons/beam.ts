// Beam: primary tree, secondary tree and the five pairings in which it is the PRIMARY weapon.
// Designer: the Beam designer. Rules: src/rpg/data/README.md. Numbers are provisional.
//
// The Beam is a continuous focused attack on one target. Its numbers read differently from a gun's:
// - `damage` is damage PER SECOND of contact (directDps 'continuous'), so direct DPS = damage (x expected crit).
// - `rate` is the TICK rate: how many times a second that damage is applied (10 ticks of damage / 10 each). It
//   does not change direct DPS; it matters for anything that triggers on a hit (and for crits, rolled per tick).
// - It starts below the Gunner (400 against 480) and climbs above it through Focus: staying on one target raises
//   damage by 10% a second up to +60% (640). Switching target resets Focus.
//
// Paths: Focus (the ramp that keeps climbing: the boss killer), Sweep (spreads the beam across a crowd and trades
// ramp for width: the crowd clearer), Pulse (stored energy released in heavy single hits that crit hard and shrug off
// armour; Overcharge chains the overkill through a pack). Round 2 measured each best at its own column of the
// profile (crowd: Sweeping, armour: Pulsed, boss: Focused) at levels 20 and 40.
//
// As a secondary mastery it lends FOCUS LOCK: staying on one target fills a Lock meter, switching empties it.
// What a full Lock gives depends on the primary (attack speed on a Gunner, and so on: the pairing says).
import type { MechanicDef, NodeDef, PairDef, StatDef, WeaponDef } from '../../contract';

const LV_KEY = { level: 12 } as const;      // RULES.keystoneLevel
const LV_HYBRID = { level: 20 } as const;   // RULES.hybridKeystoneLevel

/* ====================================================================================================== */
/* Primary: stats and mechanics                                                                            */
/* ====================================================================================================== */

const stats: StatDef[] = [
  // Focus. Caps are the stats' min and max; the Focused Laser specialist reaches +580% of the +700% cap.
  { id: 'beam.focusRate', label: 'Focus build', unit: '%/s', min: 0, conditional: true },
  { id: 'beam.focusMax', label: 'Focus cap', unit: '%', max: 700, conditional: true },
  { id: 'beam.focusKeep', label: 'Focus kept on switch', unit: '%', base: 0, max: 100, conditional: true },
  { id: 'beam.exposeAmp', label: 'Exposed', unit: '%', base: 0, max: 50, conditional: true },
  { id: 'beam.focusCrit', label: 'Crit at full focus', unit: '%', base: 0, max: 100, conditional: true },
  // Sweep.
  { id: 'beam.spillShare', label: 'Spill damage', unit: '%', base: 0, max: 100, conditional: true },
  { id: 'beam.spillRadius', label: 'Spill radius', digits: 1, base: 3, max: 12, conditional: true },
  // CAP (ruling 5): Spill reaches only the nearest few around the target, so it cannot multiply with crowd size.
  { id: 'beam.spillTargets', label: 'Spill targets', base: 6, min: 0, max: 10, integer: true, conditional: true },
  { id: 'beam.burnShare', label: 'Scorch damage', unit: '%', base: 0, max: 100, conditional: true },
  { id: 'beam.burnTime', label: 'Scorch time', unit: 's', digits: 1, base: 2, conditional: true },
  { id: 'beam.sweepTargets', label: 'Extra targets', base: 0, min: 0, max: 6, integer: true, conditional: true },
  { id: 'beam.sweepRadius', label: 'Sweep radius', digits: 1, base: 0, max: 16, conditional: true },
  // Pulse.
  { id: 'beam.pulseShare', label: 'Pulse damage', unit: '%', base: 0, max: 300, conditional: true },
  { id: 'beam.pulseInterval', label: 'Pulse every', unit: 's', digits: 1, base: 2, lowerIsBetter: true, min: 0.5, conditional: true },
  { id: 'beam.staggerTime', label: 'Pulse stun', unit: 's', digits: 1, base: 0, min: 0, conditional: true },
  { id: 'beam.overchargeShare', label: 'Overkill passed on', unit: '%', base: 0, max: 100, conditional: true },
  // CAP: an Overcharge chain jumps at most this many times after the pulse's kill.
  { id: 'beam.overchargeJumps', label: 'Overcharge jumps', base: 0, min: 0, max: 6, integer: true, conditional: true },
];

const mechanics: MechanicDef[] = [
  { id: 'beam.focus', name: 'Focus',
    text: 'While the beam stays on one target its damage rises by {beam.focusRate}, up to +{beam.focusMax}. Switching target resets it.',
    stats: ['beam.focusRate', 'beam.focusMax'] },
  { id: 'beam.exposed', name: 'Exposed',
    text: 'At full focus the target is Exposed: it takes +{beam.exposeAmp} damage from every tower.',
    stats: ['beam.exposeAmp'] },
  { id: 'beam.hotSpot', name: 'Hot Spot',
    text: 'Crit chance rises with focus, up to +{beam.focusCrit} at full focus.',
    stats: ['beam.focusCrit'] },
  { id: 'beam.lockOn', name: 'Lock-On',
    text: 'The beam picks the enemy with the most health in range and stays on it until it dies or leaves range.',
    stats: [] },
  { id: 'beam.spill', name: 'Spill',
    text: 'The {beam.spillTargets} enemies nearest the target, within {beam.spillRadius} of it, take {beam.spillShare} of the beam\'s damage.',
    stats: ['beam.spillShare', 'beam.spillRadius', 'beam.spillTargets'] },
  { id: 'beam.afterglow', name: 'Afterglow',
    text: 'When the target dies or leaves range, the next target starts with {beam.focusKeep} of the focus.',
    stats: ['beam.focusKeep'] },
  { id: 'beam.scorch', name: 'Scorch',
    text: 'Every enemy the beam or its spill touches burns for {beam.burnShare} of the beam\'s damage per second for {beam.burnTime}.',
    stats: ['beam.burnShare', 'beam.burnTime'] },
  { id: 'beam.sweepingLaser', name: 'Sweeping Laser',
    text: 'The beam fans out: up to {beam.sweepTargets} more enemies within {beam.sweepRadius} of the target take its full damage, focus included.',
    stats: ['beam.sweepTargets', 'beam.sweepRadius'] },
  { id: 'beam.capacitor', name: 'Capacitor',
    text: 'Every {beam.pulseInterval} the beam releases a pulse: one hit worth {beam.pulseShare} of its damage per second. Pulses can crit.',
    stats: ['beam.pulseShare', 'beam.pulseInterval'] },
  { id: 'beam.shockPulse', name: 'Shock Pulse',
    text: 'Pulses stun their target for {beam.staggerTime}.',
    stats: ['beam.staggerTime'] },
  { id: 'beam.overcharge', name: 'Overcharge',
    text: 'When a pulse kills, {beam.overchargeShare} of the damage left over jumps to the nearest enemy within range; a jump that kills jumps on, up to {beam.overchargeJumps} jumps in all.',
    stats: ['beam.overchargeShare', 'beam.overchargeJumps'] },
  { id: 'beam.focusedLaser', name: 'Focused Laser',
    text: 'A narrow white-hot beam: focus builds at {beam.focusRate} up to +{beam.focusMax}, but a new target always starts from zero.',
    stats: ['beam.focusRate', 'beam.focusMax'] },
  { id: 'beam.pulsedLaser', name: 'Pulsed Laser',
    text: 'The beam stores its energy and fires it in {rate} heavy pulses, each one hit carrying everything stored since the last. Fire-rate bonuses add pulses, each one smaller: the damage per second stays.',
    stats: ['rate', 'damage'] },
];

/* ====================================================================================================== */
/* Primary tree p:beam (64 points: root free, 3 paths x 16, 3 keystones x 5)                              */
/* ====================================================================================================== */

const ROOT = 'p:beam/root';

const primary: NodeDef[] = [
  { id: ROOT, kind: 'mechanic', name: 'Beam Emitter', glyph: 'beam', col: 2.5, row: 0,
    ranks: [{ text: 'A continuous beam on one target: its Damage is per second, dealt in 10 ticks a second (fire rate adds ticks, not damage). Focus: damage +10% a second on the same target, up to +60%' }],
    cost: [1], grants: ['beam.focus'] },

  /* ---------- Focus: the ramp that keeps climbing (cols 0-1) ---------- */
  { id: 'p:beam/lens-power', kind: 'attribute', name: 'Lens Power', glyph: 'damage', path: 'focus', col: 0, row: 1,
    requires: [{ node: ROOT }], cost: [1, 1, 1],
    ranks: [
      { text: 'Damage +25%', mods: [{ stat: 'damage', op: 'pct', value: 25 }] },
      { text: 'Damage +50%', mods: [{ stat: 'damage', op: 'pct', value: 50 }] },
      { text: 'Damage +75%', mods: [{ stat: 'damage', op: 'pct', value: 75 }] },
    ] },
  { id: 'p:beam/fast-focus', kind: 'attribute', name: 'Fast Focus', glyph: 'speed', path: 'focus', col: 1, row: 1,
    requires: [{ node: ROOT }], cost: [1, 1, 1],
    ranks: [
      { text: 'Focus builds +4% a second faster', mods: [{ stat: 'beam.focusRate', op: 'add', value: 4 }] },
      { text: 'Focus builds +8% a second faster', mods: [{ stat: 'beam.focusRate', op: 'add', value: 8 }] },
      { text: 'Focus builds +12% a second faster', mods: [{ stat: 'beam.focusRate', op: 'add', value: 12 }] },
    ] },
  { id: 'p:beam/deep-focus', kind: 'attribute', name: 'Deep Focus', glyph: 'focus', path: 'focus', col: 0, row: 2,
    requires: [{ node: 'p:beam/lens-power' }], cost: [1, 1, 1],
    ranks: [
      { text: 'Focus cap +40%', mods: [{ stat: 'beam.focusMax', op: 'add', value: 40 }] },
      { text: 'Focus cap +80%', mods: [{ stat: 'beam.focusMax', op: 'add', value: 80 }] },
      { text: 'Focus cap +120%', mods: [{ stat: 'beam.focusMax', op: 'add', value: 120 }] },
    ] },
  { id: 'p:beam/exposed', kind: 'mechanic', name: 'Exposed', glyph: 'mark', path: 'focus', col: 1, row: 3,
    requires: [{ node: 'p:beam/fast-focus' }, { tree: 'p:beam', path: 'focus', points: 3 }], cost: [2, 2],
    grants: ['beam.exposed'],
    ranks: [
      { text: 'At full focus the target takes +10% damage from every tower', mods: [{ stat: 'beam.exposeAmp', op: 'add', value: 10 }] },
      { text: 'At full focus the target takes +20% damage from every tower', mods: [{ stat: 'beam.exposeAmp', op: 'add', value: 20 }] },
    ] },
  { id: 'p:beam/hot-spot', kind: 'mechanic', name: 'Hot Spot', glyph: 'crit', path: 'focus', col: 0, row: 4,
    requires: [{ node: 'p:beam/deep-focus' }], cost: [1, 1], grants: ['beam.hotSpot'],
    ranks: [
      { text: 'Crit chance rises with focus, up to +10% at full focus', mods: [{ stat: 'beam.focusCrit', op: 'add', value: 10 }] },
      { text: 'Crit chance rises with focus, up to +20% at full focus', mods: [{ stat: 'beam.focusCrit', op: 'add', value: 20 }] },
    ] },
  { id: 'p:beam/lock-on', kind: 'mechanic', name: 'Lock-On', glyph: 'lock', path: 'focus', col: 1, row: 5,
    requires: [{ node: 'p:beam/exposed' }], cost: [1], grants: ['beam.lockOn'],
    ranks: [{ text: 'Targets the enemy with the most health in range and stays on it until it dies or leaves range' }] },
  { id: 'p:beam/focused-laser', kind: 'keystone', name: 'Focused Laser', glyph: 'target', path: 'focus', col: 0.5, row: 6,
    requires: [{ tree: 'p:beam', path: 'focus', points: 7 }, LV_KEY], cost: [5], exclusive: 'p:beam/spec',
    grants: ['beam.focusedLaser'],
    ranks: [{
      text: 'Focus builds 150% faster and its cap rises by +400%. Damage x3.4; a new target always starts with no focus',
      mods: [
        { stat: 'beam.focusRate', op: 'pct', value: 150 },
        { stat: 'beam.focusMax', op: 'add', value: 400 },
        { stat: 'damage', op: 'mul', value: 3.4 },
      ],
    }],
    revokes: ['beam.afterglow'],
    tradeoff: 'Every new target starts at the bottom of the ramp: switching target always drops all focus and Afterglow keeps nothing, so a stream of weak enemies never sees the high end.' },

  /* ---------- Sweep: width across a crowd (cols 2-3) ---------- */
  { id: 'p:beam/wide-aperture', kind: 'attribute', name: 'Wide Aperture', glyph: 'range', path: 'sweep', col: 2, row: 1,
    requires: [{ node: ROOT }], cost: [1, 1, 1],
    ranks: [
      { text: 'Range +8%', mods: [{ stat: 'range', op: 'pct', value: 8 }] },
      { text: 'Range +16%', mods: [{ stat: 'range', op: 'pct', value: 16 }] },
      { text: 'Range +24%', mods: [{ stat: 'range', op: 'pct', value: 24 }] },
    ] },
  { id: 'p:beam/spill', kind: 'mechanic', name: 'Spill', glyph: 'radius', path: 'sweep', col: 3, row: 1,
    requires: [{ node: ROOT }], cost: [2, 2], grants: ['beam.spill'],
    ranks: [
      { text: 'The 6 enemies nearest the target, within 3 of it, take 25% of the beam\'s damage', mods: [{ stat: 'beam.spillShare', op: 'add', value: 25 }] },
      { text: 'The 6 enemies nearest the target, within 3 of it, take 40% of the beam\'s damage', mods: [{ stat: 'beam.spillShare', op: 'add', value: 40 }] },
    ] },
  { id: 'p:beam/heat-sinks', kind: 'attribute', name: 'Heat Sinks', glyph: 'heat', path: 'sweep', col: 2, row: 2,
    requires: [{ node: 'p:beam/wide-aperture' }], cost: [1, 1, 1],
    ranks: [
      { text: 'Damage +20%', mods: [{ stat: 'damage', op: 'pct', value: 20 }] },
      { text: 'Damage +40%', mods: [{ stat: 'damage', op: 'pct', value: 40 }] },
      { text: 'Damage +60%', mods: [{ stat: 'damage', op: 'pct', value: 60 }] },
    ] },
  { id: 'p:beam/broad-lens', kind: 'attribute', name: 'Broad Lens', glyph: 'blast', path: 'sweep', col: 3, row: 3,
    requires: [{ node: 'p:beam/spill' }], cost: [1, 1],
    ranks: [
      { text: 'Spill radius +1, spill damage +5%, spill targets +1', mods: [{ stat: 'beam.spillRadius', op: 'add', value: 1 }, { stat: 'beam.spillShare', op: 'add', value: 5 }, { stat: 'beam.spillTargets', op: 'add', value: 1 }] },
      { text: 'Spill radius +2, spill damage +10%, spill targets +2', mods: [{ stat: 'beam.spillRadius', op: 'add', value: 2 }, { stat: 'beam.spillShare', op: 'add', value: 10 }, { stat: 'beam.spillTargets', op: 'add', value: 2 }] },
    ] },
  { id: 'p:beam/afterglow', kind: 'mechanic', name: 'Afterglow', glyph: 'duration', path: 'sweep', col: 2, row: 4,
    requires: [{ node: 'p:beam/heat-sinks' }], cost: [1, 1], grants: ['beam.afterglow'],
    ranks: [
      { text: 'When the target dies or leaves range, the next target starts with 50% of the focus', mods: [{ stat: 'beam.focusKeep', op: 'add', value: 50 }] },
      { text: 'When the target dies or leaves range, the next target starts with all of the focus', mods: [{ stat: 'beam.focusKeep', op: 'add', value: 100 }] },
    ] },
  { id: 'p:beam/scorch', kind: 'mechanic', name: 'Scorch', glyph: 'burn', path: 'sweep', col: 3, row: 5,
    requires: [{ node: 'p:beam/broad-lens' }, { tree: 'p:beam', path: 'sweep', points: 6 }], cost: [2], grants: ['beam.scorch'],
    ranks: [{ text: 'Every enemy the beam or its spill touches burns for 40% of the beam\'s damage per second for 2 s',
      mods: [{ stat: 'beam.burnShare', op: 'add', value: 40 }] }] },
  { id: 'p:beam/sweeping-laser', kind: 'keystone', name: 'Sweeping Laser', glyph: 'multi', path: 'sweep', col: 2.5, row: 6,
    requires: [{ tree: 'p:beam', path: 'sweep', points: 7 }, LV_KEY], cost: [5], exclusive: 'p:beam/spec',
    grants: ['beam.sweepingLaser'],
    ranks: [{
      text: 'The beam fans out: 3 more enemies within 8 of the target take its full damage. Damage x2, focus cap halved',
      mods: [
        { stat: 'beam.sweepTargets', op: 'add', value: 3 },
        { stat: 'beam.sweepRadius', op: 'add', value: 8 },
        { stat: 'damage', op: 'mul', value: 2 },
        { stat: 'beam.focusMax', op: 'mul', value: 0.5 },
      ],
    }],
    tradeoff: 'Trades ramp for width: focus only climbs half as high, so on a lone tough target it falls behind a Focused Laser.' },

  /* ---------- Pulse: stored energy in heavy single hits (cols 4-5) ---------- */
  { id: 'p:beam/capacitor', kind: 'mechanic', name: 'Capacitor', glyph: 'charge', path: 'pulse', col: 4, row: 1,
    requires: [{ node: ROOT }], cost: [1, 1], grants: ['beam.capacitor'],
    ranks: [
      { text: 'Every 2 s the beam releases a pulse: one hit worth 60% of its damage per second', mods: [{ stat: 'beam.pulseShare', op: 'add', value: 60 }] },
      { text: 'Every 2 s the beam releases a pulse: one hit worth 100% of its damage per second', mods: [{ stat: 'beam.pulseShare', op: 'add', value: 100 }] },
    ] },
  { id: 'p:beam/focusing-optics', kind: 'attribute', name: 'Focusing Optics', glyph: 'crit', path: 'pulse', col: 5, row: 1,
    requires: [{ node: ROOT }], cost: [1, 1, 1],
    ranks: [
      { text: 'Crit chance +8%', mods: [{ stat: 'crit', op: 'add', value: 8 }] },
      { text: 'Crit chance +16%', mods: [{ stat: 'crit', op: 'add', value: 16 }] },
      { text: 'Crit chance +24%', mods: [{ stat: 'crit', op: 'add', value: 24 }] },
    ] },
  { id: 'p:beam/charge-coils', kind: 'attribute', name: 'Charge Coils', glyph: 'cooldown', path: 'pulse', col: 4, row: 2,
    requires: [{ node: 'p:beam/capacitor' }], cost: [1, 1, 1],
    ranks: [
      { text: 'Pulses come 0.2 s sooner', mods: [{ stat: 'beam.pulseInterval', op: 'add', value: -0.2 }] },
      { text: 'Pulses come 0.4 s sooner', mods: [{ stat: 'beam.pulseInterval', op: 'add', value: -0.4 }] },
      { text: 'Pulses come 0.6 s sooner', mods: [{ stat: 'beam.pulseInterval', op: 'add', value: -0.6 }] },
    ] },
  { id: 'p:beam/hard-light', kind: 'attribute', name: 'Hard Light', glyph: 'critDamage', path: 'pulse', col: 5, row: 3,
    requires: [{ node: 'p:beam/focusing-optics' }], cost: [1, 1, 1],
    ranks: [
      { text: 'Crit damage +0.5x', mods: [{ stat: 'critMult', op: 'add', value: 0.5 }] },
      { text: 'Crit damage +1x', mods: [{ stat: 'critMult', op: 'add', value: 1 }] },
      { text: 'Crit damage +1.5x', mods: [{ stat: 'critMult', op: 'add', value: 1.5 }] },
    ] },
  // Boss rule matters here: the fight shortens stuns on champions and bosses.
  { id: 'p:beam/shock-pulse', kind: 'mechanic', name: 'Shock Pulse', glyph: 'stagger', path: 'pulse', col: 4, row: 4,
    requires: [{ node: 'p:beam/charge-coils' }], cost: [2], grants: ['beam.shockPulse'],
    ranks: [{ text: 'Pulses stun their target for 0.3 s', mods: [{ stat: 'beam.staggerTime', op: 'add', value: 0.3 }] }] },
  { id: 'p:beam/overcharge', kind: 'mechanic', name: 'Overcharge', glyph: 'overload', path: 'pulse', col: 5, row: 5,
    requires: [{ node: 'p:beam/hard-light' }, { tree: 'p:beam', path: 'pulse', points: 6 }], cost: [3], grants: ['beam.overcharge'],
    ranks: [{ text: 'When a pulse kills, 100% of the damage left over jumps to the nearest enemy within range; a jump that kills jumps on, up to 4 jumps',
      mods: [{ stat: 'beam.overchargeShare', op: 'add', value: 100 }, { stat: 'beam.overchargeJumps', op: 'add', value: 4 }] }] },
  { id: 'p:beam/pulsed-laser', kind: 'keystone', name: 'Pulsed Laser', glyph: 'ammo', path: 'pulse', col: 4.5, row: 6,
    requires: [{ tree: 'p:beam', path: 'pulse', points: 7 }, LV_KEY], cost: [5], exclusive: 'p:beam/spec',
    grants: ['beam.pulsedLaser'],
    ranks: [{
      text: 'No steady beam: fire rate x0.1, so 1 heavy pulse a second instead of 10 ticks, each carrying all the energy since the last. Damage x6.5, crit damage +1.5x',
      mods: [
        { stat: 'rate', op: 'mul', value: 0.1 },
        { stat: 'damage', op: 'mul', value: 6.5 },
        { stat: 'critMult', op: 'add', value: 1.5 },
      ],
    }],
    tradeoff: 'One hit a second instead of ten: damage beyond what kills the target is lost (unless Overcharge passes it on), effects that trigger on a hit trigger ten times less often, and a pack of weak enemies is cut down one pulse at a time.' },
];

/* ====================================================================================================== */
/* Secondary: Focus Lock (tree s:beam: gateway, 12 points of nodes, two exclusive keystones of 4)                            */
/* ====================================================================================================== */

const S = 's:beam';
const GATEWAY = 's:beam/gateway';

const secStats: StatDef[] = [
  { id: 'beam.lockTime', label: 'Time to full Lock', unit: 's', digits: 1, base: 4, lowerIsBetter: true, min: 1, conditional: true },
  // Scales whatever a full Lock gives on the primary (the pairing reads it as a factor: 100% = as written).
  { id: 'beam.lockPower', label: 'Lock strength', unit: '%', base: 100, max: 250, conditional: true },
  { id: 'beam.lockKeep', label: 'Lock kept on switch', unit: '%', base: 0, max: 100, conditional: true },
  { id: 'beam.lockTargets', label: 'Locks held', base: 1, min: 1, max: 5, integer: true, conditional: true },
  { id: 'beam.overfocus', label: 'Damage at full Lock', unit: '%', base: 0, max: 100, conditional: true },
  { id: 'beam.markAmp', label: 'Lock mark', unit: '%', base: 0, max: 50, conditional: true },
  { id: 'beam.lockBurn', label: 'Lock burn', unit: '%', base: 0, max: 100, conditional: true },
  { id: 'beam.lockBurnTime', label: 'Lock burn duration', unit: 's', digits: 1, base: 2, min: 0, conditional: true },
];

const secMechanics: MechanicDef[] = [
  { id: 'beam.lock', name: 'Focus Lock',
    text: 'Staying on one target fills Lock over {beam.lockTime}; switching target empties it (keeps {beam.lockKeep}). A full Lock gives what the pairing says, at {beam.lockPower} strength.',
    stats: ['beam.lockTime', 'beam.lockPower', 'beam.lockKeep'] },
  { id: 'beam.overfocus', name: 'Overfocus',
    text: 'At full Lock, hits deal +{beam.overfocus} damage.', stats: ['beam.overfocus'] },
  { id: 'beam.lockMark', name: 'Lock Mark',
    text: 'At full Lock the target takes +{beam.markAmp} damage from every tower.', stats: ['beam.markAmp'] },
  { id: 'beam.lockHeat', name: 'Lock Heat',
    text: 'At full Lock, hits set the target burning for {beam.lockBurn} of the hit\'s damage over {beam.lockBurnTime}.', stats: ['beam.lockBurn', 'beam.lockBurnTime'] },
  { id: 'beam.singularity', name: 'Singularity Lens',
    text: 'Lock strength {beam.lockPower}, but a new target always starts from an empty Lock: a switch keeps nothing, and no other node gives the Lock back.', stats: ['beam.lockPower'] },
  { id: 'beam.splitFocus', name: 'Split Focus',
    text: 'Lock is held on up to {beam.lockTargets} enemies at once: coming back to one resumes its Lock.', stats: ['beam.lockTargets'] },
];

const secNodes: NodeDef[] = [
  { id: GATEWAY, kind: 'gateway', name: 'Beam Mastery', glyph: 'gateway', col: 2.5, row: 0,
    requires: [{ level: 8 }], cost: [2], grants: ['beam.lock'],
    ranks: [{ text: 'Focus Lock: staying on one target fills Lock in 4 s; switching target empties it. What a full Lock gives depends on the primary weapon' }] },

  /* ---------- Intensity: a stronger, faster Lock ---------- */
  { id: 's:beam/quick-lock', kind: 'attribute', name: 'Quick Lock', glyph: 'speed', path: 'intensity', col: 1, row: 1,
    requires: [{ node: GATEWAY }], cost: [1, 1],
    ranks: [
      { text: 'Lock fills 0.6 s sooner', mods: [{ stat: 'beam.lockTime', op: 'add', value: -0.6 }] },
      { text: 'Lock fills 1.2 s sooner', mods: [{ stat: 'beam.lockTime', op: 'add', value: -1.2 }] },
    ] },
  { id: 's:beam/concentrate', kind: 'attribute', name: 'Concentrate', glyph: 'focus', path: 'intensity', col: 1, row: 2,
    requires: [{ node: 's:beam/quick-lock' }], cost: [1, 1],
    ranks: [
      { text: 'Lock strength +20%', mods: [{ stat: 'beam.lockPower', op: 'add', value: 20 }] },
      { text: 'Lock strength +40%', mods: [{ stat: 'beam.lockPower', op: 'add', value: 40 }] },
    ] },
  { id: 's:beam/overfocus', kind: 'mechanic', name: 'Overfocus', glyph: 'damage', path: 'intensity', col: 1, row: 3,
    requires: [{ node: 's:beam/concentrate' }], cost: [2], grants: ['beam.overfocus'],
    ranks: [{ text: 'At full Lock, hits deal +15% damage', mods: [{ stat: 'beam.overfocus', op: 'add', value: 15 }] }] },

  /* ---------- Persistence: a Lock that lasts and spreads its effect ---------- */
  { id: 's:beam/residual-lock', kind: 'mechanic', name: 'Residual Lock', glyph: 'duration', path: 'persistence', col: 4, row: 1,
    requires: [{ node: GATEWAY }], cost: [1, 1],
    ranks: [
      { text: 'Switching target keeps 30% of the Lock', mods: [{ stat: 'beam.lockKeep', op: 'add', value: 30 }] },
      { text: 'Switching target keeps 60% of the Lock', mods: [{ stat: 'beam.lockKeep', op: 'add', value: 60 }] },
    ] },
  { id: 's:beam/lock-mark', kind: 'mechanic', name: 'Lock Mark', glyph: 'mark', path: 'persistence', col: 4, row: 2,
    requires: [{ node: 's:beam/residual-lock' }], cost: [2], grants: ['beam.lockMark'],
    ranks: [
      { text: 'At full Lock the target takes +10% damage from every tower', mods: [{ stat: 'beam.markAmp', op: 'add', value: 10 }] },
    ] },
  { id: 's:beam/lock-heat', kind: 'mechanic', name: 'Lock Heat', glyph: 'burn', path: 'persistence', col: 4, row: 3,
    requires: [{ node: 's:beam/lock-mark' }], cost: [2], grants: ['beam.lockHeat'],
    ranks: [{ text: 'At full Lock, hits set the target burning for 30% of the hit\'s damage over 2 s',
      mods: [{ stat: 'beam.lockBurn', op: 'add', value: 30 }] }] },

  /* ---------- Keystones: specialise the Lock ---------- */
  { id: 's:beam/singularity-lens', kind: 'keystone', name: 'Singularity Lens', glyph: 'target', col: 1.5, row: 4,
    requires: [{ tree: S, path: 'intensity', points: 4 }, LV_KEY], cost: [4], exclusive: 's:beam/spec', grants: ['beam.singularity'],
    ranks: [{ text: 'Lock strength +60%, but Lock takes 1 s longer to fill and a switch keeps no Lock',
      mods: [
        { stat: 'beam.lockPower', op: 'add', value: 60 },
        { stat: 'beam.lockTime', op: 'add', value: 1 },
        { stat: 'beam.lockKeep', op: 'mul', value: 0 },
      ] }],
    tradeoff: 'Slower to fill (+1 s), and a target switch keeps no Lock at all: Residual Lock keeps nothing and no other node gives the Lock back. Only for towers that stay on one enemy.' },
  { id: 's:beam/split-focus', kind: 'keystone', name: 'Split Focus', glyph: 'split', col: 3.5, row: 4,
    requires: [{ tree: S, path: 'persistence', points: 4 }, LV_KEY], cost: [4], exclusive: 's:beam/spec', grants: ['beam.splitFocus'],
    ranks: [{ text: 'Lock is held on up to 3 enemies at once; coming back to one resumes its Lock. Lock strength x0.75',
      mods: [
        { stat: 'beam.lockTargets', op: 'add', value: 2 },
        { stat: 'beam.lockPower', op: 'mul', value: 0.75 },
      ] }],
    tradeoff: 'A full Lock is a quarter weaker.' },
];

/* ====================================================================================================== */
/* The weapon                                                                                              */
/* ====================================================================================================== */

export const WEAPON: WeaponDef = {
  id: 'beam',
  name: 'Beam',
  noun: 'Beam',
  line: 'A steady beam on one enemy. It burns hotter the longer it stays on the same target.',
  delivery: 'beam',
  // damage = damage PER SECOND (not per tick); rate = ticks per second (10 ticks of 40 at level 1).
  base: { damage: 400, rate: 10, range: 14, crit: 5, critMult: 2, 'beam.focusRate': 10, 'beam.focusMax': 60 },
  stats,
  mechanics,
  directDps: {
    formula: 'continuous',
    note: 'Damage per second while the beam is on a target, with crits rolled on each tick. Fire rate is the tick rate: a higher one adds ticks, each smaller, so it does not change this number (against armour, smaller ticks lose more). Focus is shown apart.',
  },
  primary,
  secondary: {
    adds: 'Lock-on',
    signature: 'Focusing: staying on one target builds Lock; switching loses it',
    paths: [{ id: 'intensity', name: 'Intensity' }, { id: 'persistence', name: 'Persistence' }],
    stats: secStats,
    mechanics: secMechanics,
    nodes: secNodes,
  },
};

/* ====================================================================================================== */
/* Pairings with the Beam as PRIMARY. Each tree: hybrid nodes in row 0 (one per Beam path, and one that    */
/* needs 6 points in p:beam and 4 in the secondary tree), two exclusive keystones side by side in row 2,  */
/* each needing level 20, 8 points in p:beam, 4 in the secondary tree and 3 in the pairing tree (the data */
/* fix: a level 20 tower that took the gateway at level 8 can own one).                                  */
/* Every pairing reads or changes the secondary tree's shared numbers (cannon.payload, gunner.windUp ...). */
/* ====================================================================================================== */

type BeamOther = 'gunner' | 'cannon' | 'missile' | 'railgun' | 'arc';
const hyReqs = (other: BeamOther, path?: string): NodeDef['requires'] => path
  ? [{ tree: 'p:beam', path, points: 4 }, { tree: `s:${other}`, points: 3 }]
  : [{ tree: 'p:beam', points: 6 }, { tree: `s:${other}`, points: 4 }];
const hkReqs = (other: BeamOther): NodeDef['requires'] =>
  [LV_HYBRID, { tree: 'p:beam', points: 8 }, { tree: `s:${other}`, points: 4 }, { tree: `x:beam+${other}`, points: 3 }];

/* ---------- beam+cannon: Thermal Rupture (the owner's) ----------
 * A rupture is a Cannon mastery explosion: its damage is cannon.payload (x5 here: of the beam's damage per second,
 * not of one hit), its radius cannon.radius (x1.5), the build-up is shortened by cannon.fuse, and Concussion,
 * Volatile and Chain Reaction work on it. Hybrid texts state their change before that scaling.
 * Focused Laser: one big enemy holds the beam longest and every rupture carries the ramped damage; with Critical
 *   Pressure a boss ruptures again and again, each time harder. Pressure Valves shorten the build-up.
 * Sweeping Laser: every enemy in the fan builds its own pressure, so a packed wave ruptures together; Blast Front
 *   and Pressure Cascade turn that into chain reactions.
 * Pulsed Laser: one pulse a second still counts as a second of contact; Charged Pulses add pressure at once.
 * CAP: an enemy ruptures at most once every 0.5 s, so chain reactions cannot loop within one moment. */
const cannon: PairDef = {
  id: 'beam+cannon', primary: 'beam', secondary: 'cannon',
  name: 'Thermal Rupture',
  text: 'Sustained beam exposure builds pressure inside the enemy until it explodes. Strong enemies rupture again and again.',
  role: 'Turns long beam contact into explosions: tough enemies in packs.',
  bullets: ['The beam builds pressure in the enemy it burns', 'Full pressure: the enemy ruptures in an explosion', 'Survivors refill and rupture again'],
  gateway: {
    text: 'An enemy under the beam for 4 s ruptures: an explosion of 150% of the beam\'s damage per second hits it and every enemy within 6. Then it fills again',
    mods: [{ stat: 'cannon.payload', op: 'mul', value: 5 }, { stat: 'cannon.radius', op: 'mul', value: 1.5 }],
    grants: ['beam+cannon.rupture'],
  },
  stats: [
    { id: 'beam+cannon.ruptureTime', label: 'Time to rupture', unit: 's', digits: 1, base: 4, lowerIsBetter: true, min: 1, conditional: true },
    { id: 'beam+cannon.spreadPressure', label: 'Pressure passed on', unit: '%', base: 0, min: 0, max: 100, conditional: true },
    { id: 'beam+cannon.pulsePressure', label: 'Pressure per pulse', unit: '%', base: 0, min: 0, max: 100, conditional: true },
    { id: 'beam+cannon.residualPressure', label: 'Pressure kept', unit: '%', base: 0, min: 0, max: 90, conditional: true },
    // CAP: growth stops after beam+cannon.growthSteps steps: six steps of 25% make +150%.
    { id: 'beam+cannon.ruptureGrowth', label: 'Growth per rupture', unit: '%', base: 0, min: 0, max: 50, conditional: true },
    { id: 'beam+cannon.growthSteps', label: 'Rupture growth steps', base: 6, integer: true, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'beam+cannon.rupture', name: 'Thermal Rupture',
      text: 'A beam on an enemy (the target, an enemy it pierces, a Sweeping Laser beam; not Spill) fills its pressure in {beam+cannon.ruptureTime}, times the fuse ({cannon.fuse}). Then it ruptures: an explosion of {cannon.payload} of the beam\'s damage per second, focus included, to it and every enemy within {cannon.radius}.',
      stats: ['beam+cannon.ruptureTime', 'cannon.fuse', 'cannon.payload', 'cannon.radius'] },
    { id: 'beam+cannon.chainRupture', name: 'Chain Rupture',
      text: 'Enemies caught in a rupture gain {beam+cannon.spreadPressure} pressure.', stats: ['beam+cannon.spreadPressure'] },
    { id: 'beam+cannon.chargedPulses', name: 'Charged Pulses',
      text: 'Each pulse adds {beam+cannon.pulsePressure} pressure to its target at once.', stats: ['beam+cannon.pulsePressure'] },
    { id: 'beam+cannon.criticalPressure', name: 'Critical Pressure',
      text: 'After a rupture the enemy keeps {beam+cannon.residualPressure} pressure, and each rupture on it is {beam+cannon.ruptureGrowth} stronger than the last, up to {beam+cannon.growthSteps} times.',
      stats: ['beam+cannon.residualPressure', 'beam+cannon.ruptureGrowth', 'beam+cannon.growthSteps'] },
  ],
  nodes: [
    { id: 'x:beam+cannon/pressure-valves', kind: 'hybrid', name: 'Pressure Valves', glyph: 'cooldown', col: 0.5, row: 0,
      requires: hyReqs('cannon', 'focus'), cost: [2, 2],
      ranks: [
        { text: 'Enemies rupture sooner: build-up needed to detonate -12%', mods: [{ stat: 'cannon.fuse', op: 'pct', value: -12 }] },
        { text: 'Enemies rupture sooner: build-up needed to detonate -25%', mods: [{ stat: 'cannon.fuse', op: 'pct', value: -25 }] },
      ] },
    { id: 'x:beam+cannon/blast-front', kind: 'hybrid', name: 'Blast Front', glyph: 'radius', col: 2, row: 0,
      requires: hyReqs('cannon', 'sweep'), cost: [2, 2],
      ranks: [
        { text: 'Explosion radius +2 and explosion damage +5 points, before the rupture\'s scaling (x1.5 and x5)', mods: [{ stat: 'cannon.radius', op: 'add', value: 2 }, { stat: 'cannon.payload', op: 'add', value: 5 }] },
        { text: 'Explosion radius +4 and explosion damage +10 points, before the rupture\'s scaling (x1.5 and x5)', mods: [{ stat: 'cannon.radius', op: 'add', value: 4 }, { stat: 'cannon.payload', op: 'add', value: 10 }] },
      ] },
    { id: 'x:beam+cannon/charged-pulses', kind: 'hybrid', name: 'Charged Pulses', glyph: 'charge', col: 3.5, row: 0,
      requires: hyReqs('cannon', 'pulse'), cost: [2],
      grants: ['beam+cannon.chargedPulses'],
      ranks: [{ text: 'Each pulse adds 30% pressure to its target at once', mods: [{ stat: 'beam+cannon.pulsePressure', op: 'add', value: 30 }] }] },
    { id: 'x:beam+cannon/chain-rupture', kind: 'hybrid', name: 'Chain Rupture', glyph: 'blast', col: 5, row: 0,
      requires: hyReqs('cannon'), cost: [3],
      grants: ['beam+cannon.chainRupture'],
      ranks: [{ text: 'Enemies caught in a rupture gain 35% pressure', mods: [{ stat: 'beam+cannon.spreadPressure', op: 'add', value: 35 }] }] },
    { id: 'x:beam+cannon/critical-pressure', kind: 'hybridKeystone', name: 'Critical Pressure', glyph: 'overload', col: 1.5, row: 2,
      requires: hkReqs('cannon'), cost: [5],
      exclusive: 'x:beam+cannon/keystone', grants: ['beam+cannon.criticalPressure'],
      ranks: [{ text: 'A ruptured enemy keeps 50% pressure, and each rupture on it is 25% stronger than the last (up to +150%). Explosion radius halved',
        mods: [
          { stat: 'beam+cannon.residualPressure', op: 'add', value: 50 },
          { stat: 'beam+cannon.ruptureGrowth', op: 'add', value: 25 },
          { stat: 'cannon.radius', op: 'mul', value: 0.5 },
        ] }],
      tradeoff: 'Ruptures hit a much smaller area: a boss breaker, not a wave clearer.' },
    { id: 'x:beam+cannon/pressure-cascade', kind: 'hybridKeystone', name: 'Pressure Cascade', glyph: 'blast', col: 3.5, row: 2,
      requires: hkReqs('cannon'), cost: [5],
      exclusive: 'x:beam+cannon/keystone', grants: ['beam+cannon.chainRupture'],
      ranks: [{ text: 'Ruptures pass +50% pressure to every enemy they hit, setting off chain reactions. Explosion damage x0.6',
        mods: [
          { stat: 'beam+cannon.spreadPressure', op: 'add', value: 50 },
          { stat: 'cannon.payload', op: 'mul', value: 0.6 },
        ] }],
      tradeoff: 'Each rupture deals 40% less: it wins through numbers, and a lone tough enemy gains little.' },
  ],
};

/* ---------- beam+gunner: Rotary Lens ----------
 * The Gunner lends repetition: its wind-up (gunner.windUp, windTime, windHold) counts how long the beam has fired,
 * not on what, and raises DAMAGE here (fire rate is only the tick rate on a beam). Stray Bolts fire on the Gunner
 * mastery's hit counter (gunner.nth, counted in ticks). It is the opposite of Focus (which resets on a switch).
 * Focused Laser: two ramps stack on a boss; Overspin and Overdrive Lens are the greedy choice.
 * Sweeping Laser: wind-up makes up for the halved focus cap; Stray Bolts and Bolt Storm add hits outside the fan.
 * Pulsed Laser: Strobe Edge's crit lands on few, huge hits; a pulse counts as the ticks it replaces on the bolt
 *   counter, so Stray Bolts and Bolt Storm throw as many bolts a second (several at once) as on a steady beam. */
const gunner: PairDef = {
  id: 'beam+gunner', primary: 'beam', secondary: 'gunner',
  name: 'Rotary Lens',
  text: 'The beam fires through spinning lenses: the longer it fires without a break, the harder it burns, whatever it is aiming at.',
  role: 'A ramp that survives target switches: long, dense waves.',
  bullets: ['Damage winds up while the beam fires, on any target', 'The wind-up resets only after a pause', 'Full wind-up throws bolts at other enemies'],
  gateway: {
    text: 'Wind-up: while the beam fires without a break, damage rises over 4 s to +30%, even across target switches. A pause of more than 1 s resets it. Fire-rate bonuses add ticks, not damage: they speed up the hit counter (Stray Bolts)',
    mods: [{ stat: 'gunner.windUp', op: 'add', value: 5 }],
    grants: ['beam+gunner.spin'],
  },
  stats: [
    { id: 'beam+gunner.spinCrit', label: 'Crit at full wind-up', unit: '%', base: 0, min: 0, max: 100, conditional: true },
    { id: 'beam+gunner.boltShare', label: 'Bolt damage', unit: '%', base: 0, min: 0, max: 200, conditional: true },
  ],
  mechanics: [
    { id: 'beam+gunner.spin', name: 'Rotary Lens',
      text: 'While the beam fires without a break, its damage rises over {gunner.windTime} to +{gunner.windUp}, across target switches; a pause longer than {gunner.windHold} resets it.',
      stats: ['gunner.windUp', 'gunner.windTime', 'gunner.windHold'] },
    { id: 'beam+gunner.strobeEdge', name: 'Strobe Edge',
      text: 'At full wind-up, crit chance +{beam+gunner.spinCrit}.', stats: ['beam+gunner.spinCrit'] },
    { id: 'beam+gunner.bolts', name: 'Stray Bolts',
      text: 'At full wind-up, every {gunner.nth}th tick a bolt flies at another enemy in range for {beam+gunner.boltShare} of the beam\'s damage per second.',
      stats: ['gunner.nth', 'beam+gunner.boltShare'] },
  ],
  nodes: [
    { id: 'x:beam+gunner/overspin', kind: 'hybrid', name: 'Overspin', glyph: 'rate', col: 0.5, row: 0,
      requires: hyReqs('gunner', 'focus'), cost: [3],
      ranks: [{ text: 'Wind-up +25 points', mods: [{ stat: 'gunner.windUp', op: 'add', value: 25 }] }] },
    { id: 'x:beam+gunner/stray-bolts', kind: 'hybrid', name: 'Stray Bolts', glyph: 'ammo', col: 2, row: 0,
      requires: hyReqs('gunner', 'sweep'), cost: [2, 2],
      grants: ['beam+gunner.bolts'],
      ranks: [
        { text: 'At full wind-up, every 8th tick (the hit counter) a bolt flies at another enemy for 40% of the beam\'s damage per second', mods: [{ stat: 'beam+gunner.boltShare', op: 'add', value: 40 }] },
        { text: 'At full wind-up, every 8th tick (the hit counter) a bolt flies at another enemy for 70% of the beam\'s damage per second', mods: [{ stat: 'beam+gunner.boltShare', op: 'add', value: 70 }] },
      ] },
    { id: 'x:beam+gunner/strobe-edge', kind: 'hybrid', name: 'Strobe Edge', glyph: 'crit', col: 3.5, row: 0,
      requires: hyReqs('gunner', 'pulse'), cost: [2],
      grants: ['beam+gunner.strobeEdge'],
      ranks: [{ text: 'At full wind-up, crit chance +12%', mods: [{ stat: 'beam+gunner.spinCrit', op: 'add', value: 12 }] }] },
    { id: 'x:beam+gunner/bearings', kind: 'hybrid', name: 'Bearings', glyph: 'spin', col: 5, row: 0,
      requires: hyReqs('gunner'), cost: [2, 2],
      ranks: [
        { text: 'Time to full wind-up -1 s', mods: [{ stat: 'gunner.windTime', op: 'add', value: -1 }] },
        { text: 'Time to full wind-up -2 s', mods: [{ stat: 'gunner.windTime', op: 'add', value: -2 }] },
      ] },
    { id: 'x:beam+gunner/overdrive-lens', kind: 'hybridKeystone', name: 'Overdrive Lens', glyph: 'overload', col: 1.5, row: 2,
      requires: hkReqs('gunner'), cost: [5],
      exclusive: 'x:beam+gunner/keystone',
      ranks: [{ text: 'Wind-up +60 points. Range x0.85',
        mods: [{ stat: 'gunner.windUp', op: 'add', value: 60 }, { stat: 'range', op: 'mul', value: 0.85 }] }],
      tradeoff: 'The overdriven lenses shimmer: range x0.85.' },
    { id: 'x:beam+gunner/bolt-storm', kind: 'hybridKeystone', name: 'Bolt Storm', glyph: 'multi', col: 3.5, row: 2,
      requires: hkReqs('gunner'), cost: [5],
      exclusive: 'x:beam+gunner/keystone', grants: ['beam+gunner.bolts'],
      ranks: [{ text: 'At full wind-up, bolts fly 2.5 times as often (hit counter x0.4) and deal +30 points. Focus cap halved',
        mods: [
          { stat: 'gunner.nth', op: 'mul', value: 0.4 },
          { stat: 'beam+gunner.boltShare', op: 'add', value: 30 },
          { stat: 'beam.focusMax', op: 'mul', value: 0.5 },
        ] }],
      tradeoff: 'The beam never settles: focus climbs only half as high, and bolts only ever fly at OTHER enemies, so a lone boss gains nothing from them.' },
  ],
};

/* ---------- beam+missile: Hunter Beam ----------
 * The Missile lends homing and pursuit: the beam chases its prey beyond range (as far as the Missile mastery's
 * re-target reach, missile.seekReach), and a kill sends the stored heat on as homing sparks with the mastery's fly-on
 * damage (missile.carryDamage), so Long Pursuit and Relentless Pursuit's numbers work on the beam.
 * Focused Laser: Homing Spark and Tireless Chase plus Lock-On never let a boss go.
 * Sweeping Laser: Split Spark and Seeker Swarm spread hits through a crowd.
 * Pulsed Laser: Focus Relay and Overcharge both turn kills into damage on the next enemy. */
const missile: PairDef = {
  id: 'beam+missile', primary: 'beam', secondary: 'missile',
  name: 'Hunter Beam',
  text: 'The beam pursues its prey beyond its range, and when the prey dies the stored heat flies on as a homing spark.',
  role: 'Never loses a target: runners and bosses that walk out of range.',
  bullets: ['Holds its target beyond normal range', 'Keeps focus while chasing', 'Kills release homing sparks'],
  gateway: {
    text: 'The beam holds its target up to 8 beyond its own range, focus intact, until it dies',
    grants: ['beam+missile.pursuit'],
  },
  stats: [
    { id: 'beam+missile.sparkCount', label: 'Sparks per kill', base: 1, min: 1, max: 4, integer: true, conditional: true },
    { id: 'beam+missile.relayFocus', label: 'Focus passed by spark', unit: '%', base: 0, min: 0, max: 100, conditional: true },
    { id: 'beam+missile.shedRate', label: 'Seekers', unit: '/s', digits: 1, base: 0, min: 0, max: 4, conditional: true },
    { id: 'beam+missile.shedShare', label: 'Seeker damage', unit: '%', base: 0, min: 0, max: 100, conditional: true },
    { id: 'beam+missile.shedReach', label: 'Seeker reach (of range)', unit: 'x', digits: 1, base: 2, min: 0, conditional: true },
    { id: 'beam+missile.chaseFocus', label: 'Focus kept on a kill', unit: '%', base: 0, min: 0, max: 100, conditional: true },
  ],
  mechanics: [
    // CAP: missile.seekReach is capped at 24, so range plus pursuit stays near 30 or below.
    { id: 'beam+missile.pursuit', name: 'Hunter Beam',
      text: 'The beam holds its target up to {missile.seekReach} beyond its own range, focus intact.', stats: ['missile.seekReach'] },
    { id: 'beam+missile.spark', name: 'Homing Spark',
      text: 'When the beam\'s target dies, {beam+missile.sparkCount} homing spark(s) fly to the nearest enemies within {missile.seekReach} for {missile.carryDamage} of the beam\'s damage per second, focus included. A spark whose enemy dies first turns to another, up to {missile.redirects} times (+{missile.redirectBonus} damage after a turn).',
      stats: ['beam+missile.sparkCount', 'missile.carryDamage', 'missile.seekReach', 'missile.redirects', 'missile.redirectBonus'] },
    { id: 'beam+missile.relay', name: 'Focus Relay',
      text: 'The enemy a spark hits becomes the next target and starts with {beam+missile.relayFocus} of the focus.', stats: ['beam+missile.relayFocus'] },
    { id: 'beam+missile.chase', name: 'Tireless Chase',
      text: 'When the beam\'s prey dies, the beam swings to the next enemy with {beam+missile.chaseFocus} of the focus it had, even on a Focused Laser.',
      stats: ['beam+missile.chaseFocus'] },
    { id: 'beam+missile.seekers', name: 'Seeker Swarm',
      text: 'While firing, the beam sheds {beam+missile.shedRate} homing seekers at other enemies within {beam+missile.shedReach} its range, each for {beam+missile.shedShare} of its damage per second. They turn like sparks when their enemy dies first.',
      stats: ['beam+missile.shedRate', 'beam+missile.shedShare', 'beam+missile.shedReach'] },
  ],
  nodes: [
    { id: 'x:beam+missile/homing-spark', kind: 'hybrid', name: 'Homing Spark', glyph: 'homing', col: 0.5, row: 0,
      requires: hyReqs('missile', 'focus'), cost: [2, 2],
      grants: ['beam+missile.spark'],
      ranks: [
        { text: 'A kill sends a homing spark to the nearest enemy within 8 for 60% of the beam\'s damage per second, focus included' },
        { text: 'A kill sends a homing spark to the nearest enemy within 8 for 100% of the beam\'s damage per second, focus included', mods: [{ stat: 'missile.carryDamage', op: 'add', value: 40 }] },
      ] },
    { id: 'x:beam+missile/split-spark', kind: 'hybrid', name: 'Split Spark', glyph: 'split', col: 2, row: 0,
      requires: hyReqs('missile', 'sweep'), cost: [2],
      grants: ['beam+missile.spark'],
      ranks: [{ text: 'A kill sends 2 homing sparks to different enemies', mods: [{ stat: 'beam+missile.sparkCount', op: 'add', value: 1 }] }] },
    { id: 'x:beam+missile/focus-relay', kind: 'hybrid', name: 'Focus Relay', glyph: 'target', col: 3.5, row: 0,
      requires: hyReqs('missile', 'pulse'), cost: [3],
      grants: ['beam+missile.spark', 'beam+missile.relay'],
      ranks: [{ text: 'A kill sends a homing spark; the enemy it hits becomes the next target and starts with 50% of the focus', mods: [{ stat: 'beam+missile.relayFocus', op: 'add', value: 50 }] }] },
    { id: 'x:beam+missile/long-leash', kind: 'hybrid', name: 'Long Leash', glyph: 'range', col: 5, row: 0,
      requires: hyReqs('missile'), cost: [2, 2],
      ranks: [
        { text: 'Range +10% and re-target reach (pursuit range) +3', mods: [{ stat: 'range', op: 'pct', value: 10 }, { stat: 'missile.seekReach', op: 'add', value: 3 }] },
        { text: 'Range +20% and re-target reach (pursuit range) +6', mods: [{ stat: 'range', op: 'pct', value: 20 }, { stat: 'missile.seekReach', op: 'add', value: 6 }] },
      ] },
    { id: 'x:beam+missile/tireless-chase', kind: 'hybridKeystone', name: 'Tireless Chase', glyph: 'lock', col: 1.5, row: 2,
      requires: hkReqs('missile'), cost: [5],
      exclusive: 'x:beam+missile/keystone', grants: ['beam+missile.chase'],
      // The hold until the prey dies is Hunter Beam's own (the gateway); this keystone carries the heat from prey to
      // prey: the focus survives a kill, even on a Focused Laser (whose own rule resets it), and the hold reaches further.
      ranks: [{ text: 'When the prey dies, the beam swings to the next enemy with 50% of its focus, even on a Focused Laser. Re-target reach (pursuit range) +8. Range x0.85',
        mods: [
          { stat: 'beam+missile.chaseFocus', op: 'add', value: 50 },
          { stat: 'missile.seekReach', op: 'add', value: 8 },
          { stat: 'range', op: 'mul', value: 0.85 },
        ] }],
      tradeoff: 'It picks new targets from a shorter range (x0.85), and only a kill carries the focus: a prey that escapes still takes it all.' },
    { id: 'x:beam+missile/seeker-swarm', kind: 'hybridKeystone', name: 'Seeker Swarm', glyph: 'homing', col: 3.5, row: 2,
      requires: hkReqs('missile'), cost: [5],
      exclusive: 'x:beam+missile/keystone', grants: ['beam+missile.seekers'],
      ranks: [{ text: 'While firing, the beam sheds 3 homing seekers a second at other enemies in twice its range, each for 40% of its damage per second. Focus cap x0.75',
        mods: [
          { stat: 'beam+missile.shedRate', op: 'add', value: 3 },
          { stat: 'beam+missile.shedShare', op: 'add', value: 40 },
          { stat: 'beam.focusMax', op: 'mul', value: 0.75 },
        ] }],
      tradeoff: 'The seekers feed on the ramp: the focus cap falls by a quarter, and seekers only ever fly at OTHER enemies, so a lone boss loses damage.' },
  ],
};

/* ---------- beam+railgun: Lancing Beam ----------
 * The Railgun lends piercing: the beam pierces its target and burns on along the line behind it. How many enemies
 * and what they lose is the Railgun mastery's (railgun.passes: 2 after the gateway; railgun.passLoss: 60%), and
 * its Breach ignores armour on the whole line.
 * Focused Laser: Carried Heat passes the ramp down the line; Core Drill breaks a boss open for everyone.
 * Sweeping Laser: the extra fan targets do not pierce (only the main target does), so Sweep takes Longer Line.
 * Pulsed Laser: Penetrator Pulse sends each heavy pulse through the whole line at full damage. */
const railgun: PairDef = {
  id: 'beam+railgun', primary: 'beam', secondary: 'railgun',
  name: 'Lancing Beam',
  text: 'The beam pierces its target and burns on behind it: enemies on the same line take a share of its damage.',
  role: 'Line damage down a corridor; best where the path runs straight at the tower.',
  bullets: ['Pierces its target', 'Hits enemies behind it on the same line', 'Can carry focus down the line'],
  gateway: {
    text: 'Through-beam: the beam also pierces the next 2 enemies behind its target on the same line, for 40% of its damage (60% lost)',
    mods: [{ stat: 'railgun.passes', op: 'add', value: 1 }, { stat: 'railgun.passLoss', op: 'add', value: 30 }],
    grants: ['beam+railgun.pierce'],
  },
  stats: [
    { id: 'beam+railgun.carryFocus', label: 'Focus carried', unit: '%', base: 0, min: 0, max: 100, conditional: true },
    { id: 'beam+railgun.pulsePierce', label: 'Pulse pierce damage', unit: '%', base: 0, min: 0, max: 100, conditional: true },
    { id: 'beam+railgun.breachPerSec', label: 'Breach build', unit: '%/s', base: 0, min: 0, max: 20, conditional: true },
    { id: 'beam+railgun.breachMax', label: 'Breach cap', unit: '%', base: 0, min: 0, max: 60, conditional: true },
  ],
  mechanics: [
    { id: 'beam+railgun.pierce', name: 'Through-Beam',
      text: 'The beam also pierces the next {railgun.passes} enemies behind its target on the same line, each taking its damage less {railgun.passLoss}.',
      stats: ['railgun.passes', 'railgun.passLoss'] },
    { id: 'beam+railgun.carriedHeat', name: 'Carried Heat',
      text: 'Pierced enemies get {beam+railgun.carryFocus} of the target\'s focus bonus.', stats: ['beam+railgun.carryFocus'] },
    { id: 'beam+railgun.penetratorPulse', name: 'Penetrator Pulse',
      text: 'Pulses pierce every enemy on the line for {beam+railgun.pulsePierce} of their damage.', stats: ['beam+railgun.pulsePierce'] },
    { id: 'beam+railgun.breach', name: 'Core Drill',
      text: 'Each second at full focus breaches the target: it takes +{beam+railgun.breachPerSec} damage from every source, up to +{beam+railgun.breachMax}, while the beam stays on it.',
      stats: ['beam+railgun.breachPerSec', 'beam+railgun.breachMax'] },
  ],
  nodes: [
    { id: 'x:beam+railgun/carried-heat', kind: 'hybrid', name: 'Carried Heat', glyph: 'focus', col: 0.5, row: 0,
      requires: hyReqs('railgun', 'focus'), cost: [3],
      grants: ['beam+railgun.carriedHeat'],
      ranks: [{ text: 'Pierced enemies get 50% of the target\'s focus bonus', mods: [{ stat: 'beam+railgun.carryFocus', op: 'add', value: 50 }] }] },
    { id: 'x:beam+railgun/longer-line', kind: 'hybrid', name: 'Longer Line', glyph: 'multi', col: 2, row: 0,
      requires: hyReqs('railgun', 'sweep'), cost: [2, 2],
      ranks: [
        { text: 'Pierces 2 more enemies', mods: [{ stat: 'railgun.passes', op: 'add', value: 2 }] },
        { text: 'Pierces 4 more enemies', mods: [{ stat: 'railgun.passes', op: 'add', value: 4 }] },
      ] },
    { id: 'x:beam+railgun/penetrator-pulse', kind: 'hybrid', name: 'Penetrator Pulse', glyph: 'speed', col: 3.5, row: 0,
      requires: hyReqs('railgun', 'pulse'), cost: [2],
      grants: ['beam+railgun.penetratorPulse'],
      ranks: [{ text: 'Pulses pierce every enemy on the line for 100% of their damage', mods: [{ stat: 'beam+railgun.pulsePierce', op: 'add', value: 100 }] }] },
    { id: 'x:beam+railgun/back-burn', kind: 'hybrid', name: 'Back Burn', glyph: 'pierce', col: 5, row: 0,
      requires: hyReqs('railgun'), cost: [2, 2],
      ranks: [
        { text: 'Pierced enemies lose 15 points less damage', mods: [{ stat: 'railgun.passLoss', op: 'add', value: -15 }] },
        { text: 'Pierced enemies lose 30 points less damage', mods: [{ stat: 'railgun.passLoss', op: 'add', value: -30 }] },
      ] },
    { id: 'x:beam+railgun/endless-line', kind: 'hybridKeystone', name: 'Endless Line', glyph: 'pierce', col: 1.5, row: 2,
      requires: hkReqs('railgun'), cost: [5],
      exclusive: 'x:beam+railgun/keystone',
      ranks: [{ text: 'The beam pierces 6 more enemies, down the whole line. Focus cap halved',
        mods: [{ stat: 'railgun.passes', op: 'add', value: 6 }, { stat: 'beam.focusMax', op: 'mul', value: 0.5 }] }],
      tradeoff: 'A lance down the whole line, but the ramp climbs only half as high: weaker against a lone boss.' },
    { id: 'x:beam+railgun/core-drill', kind: 'hybridKeystone', name: 'Core Drill', glyph: 'armor', col: 3.5, row: 2,
      requires: hkReqs('railgun'), cost: [5],
      exclusive: 'x:beam+railgun/keystone', grants: ['beam+railgun.breach'],
      ranks: [{ text: 'Each second at full focus the target takes +8% damage from every source, up to +40%. Pierced enemies lose 20 points more damage',
        mods: [
          { stat: 'beam+railgun.breachPerSec', op: 'add', value: 8 },
          { stat: 'beam+railgun.breachMax', op: 'add', value: 40 },
          { stat: 'railgun.passLoss', op: 'add', value: 20 },
        ] }],
      tradeoff: 'The beam drills in instead of through: pierced enemies take much less.' },
  ],
};

/* ---------- beam+arc: Ion Channel ----------
 * The Arc lends chaining: the beam ionises its target, and current leaps from it to nearby enemies. The arcs are the
 * Arc mastery's jumps (arc.jumps, arc.jumpRange: 6 here, arc.jumpShare: 30% here) and Overload Discharge is its
 * discharge (arc.discharge), so Strong Current, Long Jump and Heavy Discharge all work on the beam.
 * Focused Laser: Carried Focus makes every arc ramp with the beam; Overload Discharge turns full focus into a huge
 *   chain, again and again.
 * Sweeping Laser: Conductive Haze, then Ion Web makes every enemy in the fan an arc source.
 * Pulsed Laser: Pulse Arcs send each heavy pulse down the chain.
 * CAP: an enemy is hit by at most one arc per tick; arcs never start new arcs. */
const arc: PairDef = {
  id: 'beam+arc', primary: 'beam', secondary: 'arc',
  name: 'Ion Channel',
  text: 'The beam ionises the air around its target: current leaps from it to nearby enemies, carrying part of the heat.',
  role: 'Spreads a focused beam into the crowd around its target.',
  bullets: ['Arcs leap from the target to nearby enemies', 'Arcs can carry the focus', 'Full focus can discharge a big chain'],
  gateway: {
    // arc.charge (the data fix): every tick charges the target, so the Arc mastery's Charge path and Conduction work
    // on the Beam. A tick is a tenth of the beam's Damage (which is per second) and comes 10 times a second, while a
    // discharge is a share of the whole Damage: x0.1 charge (1 a tick) makes the target discharge every 10 s, worth
    // 15% of the beam's damage, what a discharge is worth on a Gunner.
    text: 'The beam\'s target arcs to 2 nearby enemies within 6, each taking 30% of the beam\'s damage. Every tick adds 1 charge to its enemy',
    mods: [{ stat: 'arc.jumpShare', op: 'add', value: -20 }, { stat: 'arc.jumpRange', op: 'add', value: -2 }, { stat: 'arc.chargePerHit', op: 'mul', value: 0.1 }],
    grants: ['beam+arc.ion', 'arc.charge'],
  },
  stats: [
    { id: 'beam+arc.carryFocus', label: 'Focus in arcs', unit: '%', base: 0, min: 0, max: 100, conditional: true },
    { id: 'beam+arc.pulseArc', label: 'Pulse arc damage', unit: '%', base: 0, min: 0, max: 100, conditional: true },
    { id: 'beam+arc.dischargeFocus', label: 'Focus left after a discharge', unit: '%', base: 75, min: 0, max: 100, conditional: true },
  ],
  mechanics: [
    { id: 'beam+arc.ion', name: 'Ion Channel',
      text: 'The beam\'s target arcs to {arc.jumps} nearby enemies within {arc.jumpRange}, each taking {arc.jumpShare} of the beam\'s damage.',
      stats: ['arc.jumps', 'arc.jumpRange', 'arc.jumpShare'] },
    { id: 'beam+arc.carriedFocus', name: 'Carried Focus',
      text: 'Arcs carry {beam+arc.carryFocus} of the focus bonus.', stats: ['beam+arc.carryFocus'] },
    { id: 'beam+arc.pulseArcs', name: 'Pulse Arcs',
      text: 'Each pulse also arcs down the chain for {beam+arc.pulseArc} of its damage.', stats: ['beam+arc.pulseArc'] },
    { id: 'beam+arc.discharge', name: 'Overload Discharge',
      text: 'When focus fills, the target discharges: it takes {arc.discharge} of the beam\'s damage per second (focus included), and {arc.jumps} jumps to the enemies around it each carry {arc.jumpShare} of that. Focus then falls to {beam+arc.dischargeFocus} of its cap.',
      stats: ['arc.jumps', 'arc.discharge', 'arc.jumpShare', 'beam+arc.dischargeFocus'] },
    { id: 'beam+arc.web', name: 'Ion Web',
      text: 'Every enemy the beam touches (spill and sweep included) starts its own arcs.', stats: [] },
  ],
  nodes: [
    { id: 'x:beam+arc/carried-focus', kind: 'hybrid', name: 'Carried Focus', glyph: 'focus', col: 0.5, row: 0,
      requires: hyReqs('arc', 'focus'), cost: [3],
      grants: ['beam+arc.carriedFocus'],
      ranks: [{ text: 'Arcs carry all of the focus bonus. With Overload Discharge, a discharge leaves 85% of the focus instead of 75%', mods: [{ stat: 'beam+arc.carryFocus', op: 'add', value: 100 }, { stat: 'beam+arc.dischargeFocus', op: 'add', value: 10 }] }] },
    { id: 'x:beam+arc/conductive-haze', kind: 'hybrid', name: 'Conductive Haze', glyph: 'chain', col: 2, row: 0,
      requires: hyReqs('arc', 'sweep'), cost: [2, 2],
      ranks: [
        { text: 'Jumps +1, jump range +1', mods: [{ stat: 'arc.jumps', op: 'add', value: 1 }, { stat: 'arc.jumpRange', op: 'add', value: 1 }] },
        { text: 'Jumps +2, jump range +2', mods: [{ stat: 'arc.jumps', op: 'add', value: 2 }, { stat: 'arc.jumpRange', op: 'add', value: 2 }] },
      ] },
    { id: 'x:beam+arc/pulse-arcs', kind: 'hybrid', name: 'Pulse Arcs', glyph: 'overload', col: 3.5, row: 0,
      requires: hyReqs('arc', 'pulse'), cost: [2],
      grants: ['beam+arc.pulseArcs'],
      ranks: [{ text: 'Each pulse also arcs down the chain for 60% of its damage', mods: [{ stat: 'beam+arc.pulseArc', op: 'add', value: 60 }] }] },
    { id: 'x:beam+arc/hot-current', kind: 'hybrid', name: 'Hot Current', glyph: 'shock', col: 5, row: 0,
      requires: hyReqs('arc'), cost: [2, 2],
      ranks: [
        { text: 'Jump damage +10 points', mods: [{ stat: 'arc.jumpShare', op: 'add', value: 10 }] },
        { text: 'Jump damage +20 points', mods: [{ stat: 'arc.jumpShare', op: 'add', value: 20 }] },
      ] },
    { id: 'x:beam+arc/overload-discharge', kind: 'hybridKeystone', name: 'Overload Discharge', glyph: 'shock', col: 1.5, row: 2,
      requires: hkReqs('arc'), cost: [5],
      exclusive: 'x:beam+arc/keystone', grants: ['beam+arc.discharge'], revokes: ['beam+arc.ion'],
      ranks: [{ text: 'When focus fills, the target discharges: it takes 200% of the beam\'s damage per second, focus included, and 6 jumps around it each carry the jump damage share of that; focus falls to 75%. No more steady arcs',
        mods: [
          { stat: 'arc.jumps', op: 'add', value: 4 },
          { stat: 'arc.discharge', op: 'add', value: 50 },
        ] }],
      tradeoff: 'No more steady arcs: the crowd is hit only in bursts, each time focus fills again (rarely in a fast crowd, where focus seldom fills), and every burst drops the focus to 75% of its cap (85% with Carried Focus).' },
    { id: 'x:beam+arc/ion-web', kind: 'hybridKeystone', name: 'Ion Web', glyph: 'chain', col: 3.5, row: 2,
      requires: hkReqs('arc'), cost: [5],
      exclusive: 'x:beam+arc/keystone', grants: ['beam+arc.web'],
      ranks: [{ text: 'Every enemy the beam touches (spill and sweep included) starts its own arcs. Jump damage x0.8',
        mods: [{ stat: 'arc.jumpShare', op: 'mul', value: 0.8 }] }],
      tradeoff: 'Many more arcs, each 20% weaker (the target\'s own arcs too); an enemy still takes at most one arc per tick.' },
  ],
};

export const PAIRS: PairDef[] = [cannon, gunner, missile, railgun, arc];
