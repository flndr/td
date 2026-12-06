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
// ramp for width), Pulse (stored energy released in heavy single hits that crit hard).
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
  // Focus. Caps are the stats' min and max; the Focused Laser specialist reaches +270% of the +300% cap.
  { id: 'beam.focusRate', label: 'Focus build', unit: '%/s', conditional: true },
  { id: 'beam.focusMax', label: 'Focus cap', unit: '%', max: 300, conditional: true },
  { id: 'beam.focusKeep', label: 'Focus kept on switch', unit: '%', base: 0, max: 100, conditional: true },
  { id: 'beam.exposeAmp', label: 'Exposed', unit: '%', base: 0, max: 50, conditional: true },
  { id: 'beam.focusCrit', label: 'Crit at full focus', unit: '%', base: 0, max: 100, conditional: true },
  // Sweep.
  { id: 'beam.spillShare', label: 'Spill damage', unit: '%', base: 0, max: 100, conditional: true },
  { id: 'beam.spillRadius', label: 'Spill radius', digits: 1, base: 3, max: 12, conditional: true },
  { id: 'beam.burnShare', label: 'Scorch damage', unit: '%', base: 0, max: 100, conditional: true },
  { id: 'beam.burnTime', label: 'Scorch time', unit: 's', digits: 1, base: 2, conditional: true },
  { id: 'beam.sweepTargets', label: 'Extra targets', base: 0, min: 0, max: 6, integer: true, conditional: true },
  { id: 'beam.sweepRadius', label: 'Sweep radius', digits: 1, base: 0, max: 16, conditional: true },
  // Pulse.
  { id: 'beam.pulseShare', label: 'Pulse damage', unit: '%', base: 0, max: 300, conditional: true },
  { id: 'beam.pulseInterval', label: 'Pulse every', unit: 's', digits: 1, base: 2, lowerIsBetter: true, min: 0.5, conditional: true },
  { id: 'beam.staggerTime', label: 'Stagger', unit: 's', digits: 1, base: 0, conditional: true },
  { id: 'beam.overchargeShare', label: 'Overkill passed on', unit: '%', base: 0, max: 100, conditional: true },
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
    text: 'Enemies within {beam.spillRadius} range of the target take {beam.spillShare} of the beam\'s damage.',
    stats: ['beam.spillShare', 'beam.spillRadius'] },
  { id: 'beam.afterglow', name: 'Afterglow',
    text: 'When the target dies or leaves range, the next target starts with {beam.focusKeep} of the focus.',
    stats: ['beam.focusKeep'] },
  { id: 'beam.scorch', name: 'Scorch',
    text: 'Every enemy the beam or its spill touches burns for {beam.burnShare} of the beam\'s damage per second for {beam.burnTime}.',
    stats: ['beam.burnShare', 'beam.burnTime'] },
  { id: 'beam.sweepingLaser', name: 'Sweeping Laser',
    text: 'The beam fans out: up to {beam.sweepTargets} more enemies within {beam.sweepRadius} range of the target take its full damage, focus included.',
    stats: ['beam.sweepTargets', 'beam.sweepRadius'] },
  { id: 'beam.capacitor', name: 'Capacitor',
    text: 'Every {beam.pulseInterval} the beam releases a pulse: one hit worth {beam.pulseShare} of its damage per second. Pulses can crit.',
    stats: ['beam.pulseShare', 'beam.pulseInterval'] },
  { id: 'beam.shockPulse', name: 'Shock Pulse',
    text: 'Pulses stagger their target for {beam.staggerTime}.',
    stats: ['beam.staggerTime'] },
  { id: 'beam.overcharge', name: 'Overcharge',
    text: 'When a pulse kills, {beam.overchargeShare} of the damage left over jumps to the nearest enemy.',
    stats: ['beam.overchargeShare'] },
  { id: 'beam.focusedLaser', name: 'Focused Laser',
    text: 'A narrow white-hot beam: focus builds at {beam.focusRate} up to +{beam.focusMax}, but a new target always starts from zero.',
    stats: ['beam.focusRate', 'beam.focusMax'] },
  { id: 'beam.pulsedLaser', name: 'Pulsed Laser',
    text: 'The beam stores its energy and fires it in heavy pulses ({rate}), each one hit carrying everything stored since the last.',
    stats: ['rate', 'damage'] },
];

/* ====================================================================================================== */
/* Primary tree p:beam (64 points: root free, 3 paths x 16, 3 keystones x 5)                              */
/* ====================================================================================================== */

const ROOT = 'p:beam/root';

const primary: NodeDef[] = [
  { id: ROOT, kind: 'mechanic', name: 'Beam Emitter', glyph: 'beam', col: 2.5, row: 0,
    ranks: [{ text: 'A continuous beam on one target. Focus: damage +10% a second on the same target, up to +60%.' }],
    cost: [1], grants: ['beam.focus'] },

  /* ---------- Focus: the ramp that keeps climbing (cols 0-1) ---------- */
  { id: 'p:beam/lens-power', kind: 'attribute', name: 'Lens Power', glyph: 'damage', path: 'focus', col: 0, row: 1,
    requires: [{ node: ROOT }], cost: [1, 1, 1],
    ranks: [
      { text: 'Damage +10%', mods: [{ stat: 'damage', op: 'pct', value: 10 }] },
      { text: 'Damage +20%', mods: [{ stat: 'damage', op: 'pct', value: 20 }] },
      { text: 'Damage +30%', mods: [{ stat: 'damage', op: 'pct', value: 30 }] },
    ] },
  { id: 'p:beam/fast-focus', kind: 'attribute', name: 'Fast Focus', glyph: 'speed', path: 'focus', col: 1, row: 1,
    requires: [{ node: ROOT }], cost: [1, 1, 1],
    ranks: [
      { text: 'Focus builds +2% a second faster', mods: [{ stat: 'beam.focusRate', op: 'add', value: 2 }] },
      { text: 'Focus builds +4% a second faster', mods: [{ stat: 'beam.focusRate', op: 'add', value: 4 }] },
      { text: 'Focus builds +6% a second faster', mods: [{ stat: 'beam.focusRate', op: 'add', value: 6 }] },
    ] },
  { id: 'p:beam/deep-focus', kind: 'attribute', name: 'Deep Focus', glyph: 'focus', path: 'focus', col: 0, row: 2,
    requires: [{ node: 'p:beam/lens-power' }], cost: [1, 1, 1],
    ranks: [
      { text: 'Focus cap +20%', mods: [{ stat: 'beam.focusMax', op: 'add', value: 20 }] },
      { text: 'Focus cap +40%', mods: [{ stat: 'beam.focusMax', op: 'add', value: 40 }] },
      { text: 'Focus cap +60%', mods: [{ stat: 'beam.focusMax', op: 'add', value: 60 }] },
    ] },
  { id: 'p:beam/exposed', kind: 'mechanic', name: 'Burn-Through', glyph: 'mark', path: 'focus', col: 1, row: 3,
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
    requires: [{ tree: 'p:beam', path: 'focus', points: 8 }, LV_KEY], cost: [5], exclusive: 'p:beam/spec',
    grants: ['beam.focusedLaser'],
    ranks: [{
      text: 'Focus builds 50% faster and its cap rises by +150%. Damage x0.8; a new target always starts with no focus.',
      mods: [
        { stat: 'beam.focusRate', op: 'pct', value: 50 },
        { stat: 'beam.focusMax', op: 'add', value: 150 },
        { stat: 'damage', op: 'mul', value: 0.8 },
        { stat: 'beam.focusKeep', op: 'mul', value: 0 },
      ],
    }],
    tradeoff: 'Weaker for the first seconds on every target (damage x0.8), and switching target always drops all focus: Afterglow keeps nothing.' },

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
      { text: 'Enemies within 3 range of the target take 25% of the beam\'s damage', mods: [{ stat: 'beam.spillShare', op: 'add', value: 25 }] },
      { text: 'Enemies within 3 range of the target take 40% of the beam\'s damage', mods: [{ stat: 'beam.spillShare', op: 'add', value: 40 }] },
    ] },
  { id: 'p:beam/heat-sinks', kind: 'attribute', name: 'Heat Sinks', glyph: 'heat', path: 'sweep', col: 2, row: 2,
    requires: [{ node: 'p:beam/wide-aperture' }], cost: [1, 1, 1],
    ranks: [
      { text: 'Damage +8%', mods: [{ stat: 'damage', op: 'pct', value: 8 }] },
      { text: 'Damage +16%', mods: [{ stat: 'damage', op: 'pct', value: 16 }] },
      { text: 'Damage +24%', mods: [{ stat: 'damage', op: 'pct', value: 24 }] },
    ] },
  { id: 'p:beam/broad-lens', kind: 'attribute', name: 'Broad Lens', glyph: 'blast', path: 'sweep', col: 3, row: 3,
    requires: [{ node: 'p:beam/spill' }], cost: [1, 1],
    ranks: [
      { text: 'Spill radius +2, spill damage +5%', mods: [{ stat: 'beam.spillRadius', op: 'add', value: 2 }, { stat: 'beam.spillShare', op: 'add', value: 5 }] },
      { text: 'Spill radius +4, spill damage +10%', mods: [{ stat: 'beam.spillRadius', op: 'add', value: 4 }, { stat: 'beam.spillShare', op: 'add', value: 10 }] },
    ] },
  { id: 'p:beam/afterglow', kind: 'mechanic', name: 'Afterglow', glyph: 'duration', path: 'sweep', col: 2, row: 4,
    requires: [{ node: 'p:beam/heat-sinks' }], cost: [1, 1], grants: ['beam.afterglow'],
    ranks: [
      { text: 'When the target dies or leaves range, the next target starts with 50% of the focus', mods: [{ stat: 'beam.focusKeep', op: 'add', value: 50 }] },
      { text: 'When the target dies or leaves range, the next target starts with all of the focus', mods: [{ stat: 'beam.focusKeep', op: 'add', value: 100 }] },
    ] },
  { id: 'p:beam/scorch', kind: 'mechanic', name: 'Scorch', glyph: 'burn', path: 'sweep', col: 3, row: 5,
    requires: [{ node: 'p:beam/broad-lens' }, { tree: 'p:beam', path: 'sweep', points: 6 }], cost: [2], grants: ['beam.scorch'],
    ranks: [{ text: 'Every enemy the beam or its spill touches burns for 20% of the beam\'s damage per second for 2 s',
      mods: [{ stat: 'beam.burnShare', op: 'add', value: 20 }] }] },
  { id: 'p:beam/sweeping-laser', kind: 'keystone', name: 'Sweeping Laser', glyph: 'multi', path: 'sweep', col: 2.5, row: 6,
    requires: [{ tree: 'p:beam', path: 'sweep', points: 8 }, LV_KEY], cost: [5], exclusive: 'p:beam/spec',
    grants: ['beam.sweepingLaser'],
    ranks: [{
      text: 'The beam fans out: 3 more enemies within 8 range of the target take its full damage. Damage x0.75, focus cap halved.',
      mods: [
        { stat: 'beam.sweepTargets', op: 'add', value: 3 },
        { stat: 'beam.sweepRadius', op: 'add', value: 8 },
        { stat: 'damage', op: 'mul', value: 0.75 },
        { stat: 'beam.focusMax', op: 'mul', value: 0.5 },
      ],
    }],
    tradeoff: 'Trades ramp for width: on a lone target it deals x0.75 damage and focus only climbs half as high.' },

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
      { text: 'Crit chance +4%', mods: [{ stat: 'crit', op: 'add', value: 4 }] },
      { text: 'Crit chance +8%', mods: [{ stat: 'crit', op: 'add', value: 8 }] },
      { text: 'Crit chance +12%', mods: [{ stat: 'crit', op: 'add', value: 12 }] },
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
      { text: 'Crit damage +0.3x', mods: [{ stat: 'critMult', op: 'add', value: 0.3 }] },
      { text: 'Crit damage +0.6x', mods: [{ stat: 'critMult', op: 'add', value: 0.6 }] },
      { text: 'Crit damage +0.9x', mods: [{ stat: 'critMult', op: 'add', value: 0.9 }] },
    ] },
  // Boss rule matters here: the fight shortens stagger on champions and bosses.
  { id: 'p:beam/shock-pulse', kind: 'mechanic', name: 'Shock Pulse', glyph: 'stagger', path: 'pulse', col: 4, row: 4,
    requires: [{ node: 'p:beam/charge-coils' }], cost: [2], grants: ['beam.shockPulse'],
    ranks: [{ text: 'Pulses stagger their target for 0.3 s', mods: [{ stat: 'beam.staggerTime', op: 'add', value: 0.3 }] }] },
  { id: 'p:beam/overcharge', kind: 'mechanic', name: 'Overcharge', glyph: 'overload', path: 'pulse', col: 5, row: 5,
    requires: [{ node: 'p:beam/hard-light' }, { tree: 'p:beam', path: 'pulse', points: 6 }], cost: [3], grants: ['beam.overcharge'],
    ranks: [{ text: 'When a pulse kills, 80% of the damage left over jumps to the nearest enemy',
      mods: [{ stat: 'beam.overchargeShare', op: 'add', value: 80 }] }] },
  { id: 'p:beam/pulsed-laser', kind: 'keystone', name: 'Pulsed Laser', glyph: 'ammo', path: 'pulse', col: 4.5, row: 6,
    requires: [{ tree: 'p:beam', path: 'pulse', points: 8 }, LV_KEY], cost: [5], exclusive: 'p:beam/spec',
    grants: ['beam.pulsedLaser'],
    ranks: [{
      text: 'No steady beam: 1 heavy pulse a second carrying all its energy. Damage x1.2, crit damage +0.5x; 1 hit a second instead of 10.',
      mods: [
        { stat: 'rate', op: 'mul', value: 0.1 },
        { stat: 'damage', op: 'mul', value: 1.2 },
        { stat: 'critMult', op: 'add', value: 0.5 },
      ],
    }],
    tradeoff: 'One hit a second instead of ten: damage beyond what kills the target is lost (unless Overcharge passes it on), and effects that trigger on a hit trigger ten times less often.' },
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
    text: 'At full Lock, hits set the target burning for {beam.lockBurn} of the hit\'s damage over 2 s.', stats: ['beam.lockBurn'] },
  { id: 'beam.singularity', name: 'Singularity Lens',
    text: 'Lock strength {beam.lockPower}, but a new target always starts from an empty Lock.', stats: ['beam.lockPower'] },
  { id: 'beam.splitFocus', name: 'Split Focus',
    text: 'Lock is held on up to {beam.lockTargets} enemies at once: coming back to one resumes its Lock.', stats: ['beam.lockTargets'] },
];

const secNodes: NodeDef[] = [
  { id: GATEWAY, kind: 'gateway', name: 'Beam Mastery', glyph: 'gateway', col: 2.5, row: 0,
    requires: [{ level: 8 }], cost: [2], grants: ['beam.lock'],
    ranks: [{ text: 'Focus Lock: staying on one target fills Lock in 4 s; switching target empties it. What a full Lock gives depends on the primary weapon.' }] },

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
    ranks: [{ text: 'Lock strength +60%, but Lock takes 1 s longer to fill and switching target always empties it.',
      mods: [
        { stat: 'beam.lockPower', op: 'add', value: 60 },
        { stat: 'beam.lockTime', op: 'add', value: 1 },
        { stat: 'beam.lockKeep', op: 'mul', value: 0 },
      ] }],
    tradeoff: 'Slower to fill (+1 s) and nothing is kept on a switch: only for towers that stay on one enemy.' },
  { id: 's:beam/split-focus', kind: 'keystone', name: 'Split Focus', glyph: 'split', col: 3.5, row: 4,
    requires: [{ tree: S, path: 'persistence', points: 4 }, LV_KEY], cost: [4], exclusive: 's:beam/spec', grants: ['beam.splitFocus'],
    ranks: [{ text: 'Lock is held on up to 3 enemies at once; coming back to one resumes its Lock. Lock strength x0.75.',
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
  line: 'A continuous beam that burns hotter the longer it stays on one target.',
  delivery: 'beam',
  // damage = damage PER SECOND (not per tick); rate = ticks per second (10 ticks of 40 at level 1).
  base: { damage: 400, rate: 10, range: 14, crit: 5, critMult: 2, 'beam.focusRate': 10, 'beam.focusMax': 60 },
  stats,
  mechanics,
  directDps: {
    formula: 'continuous',
    note: 'Damage per second while the beam is on a target, with crits rolled on each tick. Fire rate is the tick rate and does not change it. Focus is shown apart.',
  },
  primary,
  secondary: {
    signature: 'Focusing: staying on one target builds Lock; switching loses it',
    paths: [{ id: 'intensity', name: 'Intensity' }, { id: 'persistence', name: 'Persistence' }],
    stats: secStats,
    mechanics: secMechanics,
    nodes: secNodes,
  },
};

/* ====================================================================================================== */
/* Pairings with the Beam as PRIMARY. Each tree: 13 points of hybrid nodes + one hybrid keystone of 5.    */
/* Hybrid nodes need points in a Beam path and in the secondary tree (the gateway counts its 2 there).     */
/* ====================================================================================================== */

/* ---------- beam+cannon: Thermal Rupture (the owner's) ----------
 * Focused Laser: one big enemy holds the beam longest and every rupture carries the ramped damage; with Critical
 *   Pressure a boss ruptures again and again, each time harder.
 * Sweeping Laser: every enemy in the fan builds its own pressure, so a packed wave ruptures together; Meltdown
 *   Chain turns that into chain reactions.
 * Pulsed Laser: one pulse a second still counts as a second of contact; Charged Pulses add pressure at once.
 * CAP: an enemy ruptures at most once every 0.5 s, so chain reactions cannot loop within one moment. */
const cannon: PairDef = {
  id: 'beam+cannon', primary: 'beam', secondary: 'cannon',
  name: 'Thermal Rupture',
  text: 'Sustained beam exposure builds pressure inside the enemy until it explodes. Strong enemies rupture again and again.',
  role: 'Turns long beam contact into explosions: tough enemies in packs.',
  bullets: ['Beam contact builds pressure in each enemy', 'Full pressure: the enemy ruptures in a blast', 'Survivors refill and rupture again'],
  gateway: {
    text: 'An enemy under the beam for 4 s ruptures: a blast of 150% of the beam\'s damage per second hits it and every enemy within 6 range. Then it fills again.',
    grants: ['beam+cannon.rupture'],
  },
  stats: [
    { id: 'beam+cannon.ruptureTime', label: 'Time to rupture', unit: 's', digits: 1, base: 4, lowerIsBetter: true, min: 1, conditional: true },
    { id: 'beam+cannon.ruptureShare', label: 'Rupture damage', unit: '%', base: 150, max: 500, conditional: true },
    { id: 'beam+cannon.ruptureRadius', label: 'Rupture radius', digits: 1, base: 6, conditional: true },
    { id: 'beam+cannon.spreadPressure', label: 'Pressure passed on', unit: '%', base: 0, max: 100, conditional: true },
    { id: 'beam+cannon.pulsePressure', label: 'Pressure per pulse', unit: '%', base: 0, max: 100, conditional: true },
    { id: 'beam+cannon.residualPressure', label: 'Pressure kept', unit: '%', base: 0, max: 90, conditional: true },
    // CAP: a sixth rupture on the same enemy is the strongest (+150% at 25 per step).
    { id: 'beam+cannon.ruptureGrowth', label: 'Growth per rupture', unit: '%', base: 0, max: 50, conditional: true },
  ],
  mechanics: [
    { id: 'beam+cannon.rupture', name: 'Thermal Rupture',
      text: 'Beam contact (spill and sweep included) fills an enemy\'s pressure in {beam+cannon.ruptureTime}. Then it ruptures: {beam+cannon.ruptureShare} of the beam\'s damage per second, focus included, to it and every enemy within {beam+cannon.ruptureRadius} range.',
      stats: ['beam+cannon.ruptureTime', 'beam+cannon.ruptureShare', 'beam+cannon.ruptureRadius'] },
    { id: 'beam+cannon.chainRupture', name: 'Chain Rupture',
      text: 'Enemies caught in a rupture gain {beam+cannon.spreadPressure} pressure.', stats: ['beam+cannon.spreadPressure'] },
    { id: 'beam+cannon.chargedPulses', name: 'Charged Pulses',
      text: 'Each pulse adds {beam+cannon.pulsePressure} pressure to its target at once.', stats: ['beam+cannon.pulsePressure'] },
    { id: 'beam+cannon.criticalPressure', name: 'Critical Pressure',
      text: 'After a rupture the enemy keeps {beam+cannon.residualPressure} pressure, and each rupture on it is {beam+cannon.ruptureGrowth} stronger than the last, up to six times.',
      stats: ['beam+cannon.residualPressure', 'beam+cannon.ruptureGrowth'] },
  ],
  nodes: [
    { id: 'x:beam+cannon/pressure-valves', kind: 'hybrid', name: 'Pressure Valves', glyph: 'cooldown', col: 0.5, row: 0,
      requires: [{ tree: 'p:beam', path: 'focus', points: 4 }, { tree: 's:cannon', points: 3 }], cost: [2, 2],
      ranks: [
        { text: 'Enemies rupture 0.5 s sooner', mods: [{ stat: 'beam+cannon.ruptureTime', op: 'add', value: -0.5 }] },
        { text: 'Enemies rupture 1 s sooner', mods: [{ stat: 'beam+cannon.ruptureTime', op: 'add', value: -1 }] },
      ] },
    { id: 'x:beam+cannon/blast-front', kind: 'hybrid', name: 'Blast Front', glyph: 'radius', col: 2.5, row: 0,
      requires: [{ tree: 'p:beam', path: 'sweep', points: 4 }, { tree: 's:cannon', points: 3 }], cost: [2, 2],
      ranks: [
        { text: 'Rupture radius +2, rupture damage +25%', mods: [{ stat: 'beam+cannon.ruptureRadius', op: 'add', value: 2 }, { stat: 'beam+cannon.ruptureShare', op: 'add', value: 25 }] },
        { text: 'Rupture radius +4, rupture damage +50%', mods: [{ stat: 'beam+cannon.ruptureRadius', op: 'add', value: 4 }, { stat: 'beam+cannon.ruptureShare', op: 'add', value: 50 }] },
      ] },
    { id: 'x:beam+cannon/charged-pulses', kind: 'hybrid', name: 'Charged Pulses', glyph: 'charge', col: 4.5, row: 0,
      requires: [{ tree: 'p:beam', path: 'pulse', points: 4 }, { tree: 's:cannon', points: 3 }], cost: [2],
      grants: ['beam+cannon.chargedPulses'],
      ranks: [{ text: 'Each pulse adds 30% pressure to its target at once', mods: [{ stat: 'beam+cannon.pulsePressure', op: 'add', value: 30 }] }] },
    { id: 'x:beam+cannon/chain-rupture', kind: 'hybrid', name: 'Chain Rupture', glyph: 'blast', col: 2.5, row: 1,
      requires: [{ node: 'x:beam+cannon/blast-front' }, { tree: 'p:beam', path: 'sweep', points: 6 }, { tree: 's:cannon', points: 5 }], cost: [3],
      grants: ['beam+cannon.chainRupture'],
      ranks: [{ text: 'Enemies caught in a rupture gain 35% pressure', mods: [{ stat: 'beam+cannon.spreadPressure', op: 'add', value: 35 }] }] },
    { id: 'x:beam+cannon/critical-pressure', kind: 'hybridKeystone', name: 'Critical Pressure', glyph: 'overload', col: 1.5, row: 2,
      requires: [LV_HYBRID, { tree: 'p:beam', points: 8 }, { tree: 's:cannon', points: 4 }, { tree: 'x:beam+cannon', points: 4 }], cost: [5],
      exclusive: 'x:beam+cannon/keystone', grants: ['beam+cannon.criticalPressure'],
      ranks: [{ text: 'A ruptured enemy keeps 50% pressure, and each rupture on it is 25% stronger than the last (up to +150%). Rupture radius halved.',
        mods: [
          { stat: 'beam+cannon.residualPressure', op: 'add', value: 50 },
          { stat: 'beam+cannon.ruptureGrowth', op: 'add', value: 25 },
          { stat: 'beam+cannon.ruptureRadius', op: 'mul', value: 0.5 },
        ] }],
      tradeoff: 'Ruptures hit a much smaller area: a boss breaker, not a wave clearer.' },
    { id: 'x:beam+cannon/meltdown-chain', kind: 'hybridKeystone', name: 'Meltdown Chain', glyph: 'blast', col: 3.5, row: 2,
      requires: [LV_HYBRID, { tree: 'p:beam', points: 8 }, { tree: 's:cannon', points: 4 }, { tree: 'x:beam+cannon', points: 4 }], cost: [5],
      exclusive: 'x:beam+cannon/keystone', grants: ['beam+cannon.chainRupture'],
      ranks: [{ text: 'Ruptures pass +50% pressure to every enemy they hit, setting off chain reactions. Rupture damage x0.6.',
        mods: [
          { stat: 'beam+cannon.spreadPressure', op: 'add', value: 50 },
          { stat: 'beam+cannon.ruptureShare', op: 'mul', value: 0.6 },
        ] }],
      tradeoff: 'Each rupture deals 40% less: it wins through numbers, and a lone tough enemy gains little.' },
  ],
};

/* ---------- beam+gunner: Rotary Lens ----------
 * The Gunner lends repetition: a ramp that counts how long the beam has fired, not on what. It is the opposite of
 * Focus (which resets on a switch), so it fills the Beam's gap in long waves.
 * Focused Laser: two ramps stack on a boss (Overdrive Lens is the greedy choice).
 * Sweeping Laser: spin makes up for the halved focus cap; Bolt Storm adds hits on enemies outside the fan.
 * Pulsed Laser: Strobe Edge's crit lands on few, huge hits; bolts are timed, so one pulse a second loses nothing. */
const gunner: PairDef = {
  id: 'beam+gunner', primary: 'beam', secondary: 'gunner',
  name: 'Rotary Lens',
  text: 'The beam fires through spinning lenses: the longer it fires without a break, the harder it burns, whatever it is aiming at.',
  role: 'A ramp that survives target switches: long, dense waves.',
  bullets: ['Spin builds while the beam fires, on any target', 'Spin drains only when the beam has nothing to shoot', 'Full spin throws bolts at other enemies'],
  gateway: {
    text: 'While the beam fires without a break, damage rises over 5 s to +30%, even across target switches. Spin drains when there is nothing to shoot.',
    grants: ['beam+gunner.spin'],
  },
  stats: [
    { id: 'beam+gunner.spinTime', label: 'Time to full spin', unit: 's', digits: 1, base: 5, lowerIsBetter: true, min: 1, conditional: true },
    { id: 'beam+gunner.spinMax', label: 'Spin damage', unit: '%', base: 30, max: 150, conditional: true },
    { id: 'beam+gunner.spinCrit', label: 'Crit at full spin', unit: '%', base: 0, max: 100, conditional: true },
    { id: 'beam+gunner.boltShare', label: 'Bolt damage', unit: '%', base: 0, max: 200, conditional: true },
    { id: 'beam+gunner.boltInterval', label: 'Bolt every', unit: 's', digits: 1, base: 1, lowerIsBetter: true, min: 0.25, conditional: true },
  ],
  mechanics: [
    { id: 'beam+gunner.spin', name: 'Rotary Lens',
      text: 'While the beam fires without a break, damage rises over {beam+gunner.spinTime} to +{beam+gunner.spinMax}, across target switches.',
      stats: ['beam+gunner.spinTime', 'beam+gunner.spinMax'] },
    { id: 'beam+gunner.strobeEdge', name: 'Strobe Edge',
      text: 'At full spin, crit chance +{beam+gunner.spinCrit}.', stats: ['beam+gunner.spinCrit'] },
    { id: 'beam+gunner.bolts', name: 'Stray Bolts',
      text: 'At full spin, every {beam+gunner.boltInterval} a bolt flies at another enemy in range for {beam+gunner.boltShare} of the beam\'s damage per second.',
      stats: ['beam+gunner.boltInterval', 'beam+gunner.boltShare'] },
  ],
  nodes: [
    { id: 'x:beam+gunner/bearings', kind: 'hybrid', name: 'Bearings', glyph: 'spin', col: 0.5, row: 0,
      requires: [{ tree: 'p:beam', points: 4 }, { tree: 's:gunner', points: 3 }], cost: [2, 2],
      ranks: [
        { text: 'Full spin 1 s sooner', mods: [{ stat: 'beam+gunner.spinTime', op: 'add', value: -1 }] },
        { text: 'Full spin 2 s sooner', mods: [{ stat: 'beam+gunner.spinTime', op: 'add', value: -2 }] },
      ] },
    { id: 'x:beam+gunner/stray-bolts', kind: 'hybrid', name: 'Stray Bolts', glyph: 'ammo', col: 2.5, row: 0,
      requires: [{ tree: 'p:beam', path: 'sweep', points: 4 }, { tree: 's:gunner', points: 3 }], cost: [2, 2],
      grants: ['beam+gunner.bolts'],
      ranks: [
        { text: 'At full spin, a bolt a second flies at another enemy for 40% of the beam\'s damage per second', mods: [{ stat: 'beam+gunner.boltShare', op: 'add', value: 40 }] },
        { text: 'At full spin, a bolt a second flies at another enemy for 70% of the beam\'s damage per second', mods: [{ stat: 'beam+gunner.boltShare', op: 'add', value: 70 }] },
      ] },
    { id: 'x:beam+gunner/strobe-edge', kind: 'hybrid', name: 'Strobe Edge', glyph: 'crit', col: 4.5, row: 0,
      requires: [{ tree: 'p:beam', path: 'pulse', points: 4 }, { tree: 's:gunner', points: 3 }], cost: [2],
      grants: ['beam+gunner.strobeEdge'],
      ranks: [{ text: 'At full spin, crit chance +12%', mods: [{ stat: 'beam+gunner.spinCrit', op: 'add', value: 12 }] }] },
    { id: 'x:beam+gunner/overspin', kind: 'hybrid', name: 'Overspin', glyph: 'rate', col: 0.5, row: 1,
      requires: [{ tree: 'p:beam', path: 'focus', points: 4 }, { tree: 's:gunner', points: 5 }], cost: [3],
      ranks: [{ text: 'Spin damage +25%', mods: [{ stat: 'beam+gunner.spinMax', op: 'add', value: 25 }] }] },
    { id: 'x:beam+gunner/overdrive-lens', kind: 'hybridKeystone', name: 'Overdrive Lens', glyph: 'overload', col: 1.5, row: 2,
      requires: [LV_HYBRID, { tree: 'p:beam', points: 8 }, { tree: 's:gunner', points: 4 }, { tree: 'x:beam+gunner', points: 4 }], cost: [5],
      exclusive: 'x:beam+gunner/keystone',
      ranks: [{ text: 'Spin damage +60%. Range x0.85.',
        mods: [{ stat: 'beam+gunner.spinMax', op: 'add', value: 60 }, { stat: 'range', op: 'mul', value: 0.85 }] }],
      tradeoff: 'The overdriven lenses shimmer: range x0.85.' },
    { id: 'x:beam+gunner/bolt-storm', kind: 'hybridKeystone', name: 'Bolt Storm', glyph: 'multi', col: 3.5, row: 2,
      requires: [LV_HYBRID, { tree: 'p:beam', points: 8 }, { tree: 's:gunner', points: 4 }, { tree: 'x:beam+gunner', points: 4 }], cost: [5],
      exclusive: 'x:beam+gunner/keystone', grants: ['beam+gunner.bolts'],
      ranks: [{ text: 'At full spin, bolts fly 2.5 times as often and deal +30%. Focus no longer builds.',
        mods: [
          { stat: 'beam+gunner.boltInterval', op: 'mul', value: 0.4 },
          { stat: 'beam+gunner.boltShare', op: 'add', value: 30 },
          { stat: 'beam.focusMax', op: 'mul', value: 0 },
        ] }],
      tradeoff: 'The beam never settles: no focus at all.' },
  ],
};

/* ---------- beam+missile: Hunter Beam ----------
 * The Missile lends homing and pursuit: the beam chases its prey beyond range, and a kill sends the stored focus on
 * as a homing spark.
 * Focused Laser: Relentless Pursuit plus Lock-On never lets a boss go.
 * Sweeping Laser: Split Spark and Seeker Swarm spread hits through a crowd.
 * Pulsed Laser: Overcharge and sparks both turn kills into more damage on the next enemy. */
const missile: PairDef = {
  id: 'beam+missile', primary: 'beam', secondary: 'missile',
  name: 'Hunter Beam',
  text: 'The beam pursues its prey beyond its range, and when the prey dies the stored heat flies on as a homing spark.',
  role: 'Never loses a target: runners and bosses that walk out of range.',
  bullets: ['Holds its target beyond normal range', 'Keeps focus while chasing', 'Kills release homing sparks'],
  gateway: {
    text: 'Pursuit: the beam holds its target up to 4 range beyond its own range, focus intact, until it dies.',
    grants: ['beam+missile.pursuit'],
  },
  stats: [
    // CAP: range plus leash at most 30.
    { id: 'beam+missile.leash', label: 'Pursuit range', digits: 1, base: 4, max: 16, conditional: true },
    { id: 'beam+missile.sparkShare', label: 'Spark damage', unit: '%', base: 0, max: 300, conditional: true },
    { id: 'beam+missile.sparkCount', label: 'Sparks per kill', base: 1, min: 1, max: 4, integer: true, conditional: true },
    { id: 'beam+missile.relayFocus', label: 'Focus passed by spark', unit: '%', base: 0, max: 100, conditional: true },
    { id: 'beam+missile.shedRate', label: 'Seekers', unit: '/s', digits: 1, base: 0, max: 4, conditional: true },
    { id: 'beam+missile.shedShare', label: 'Seeker damage', unit: '%', base: 0, max: 100, conditional: true },
  ],
  mechanics: [
    { id: 'beam+missile.pursuit', name: 'Pursuit',
      text: 'The beam holds its target up to {beam+missile.leash} range beyond its own range, focus intact.', stats: ['beam+missile.leash'] },
    { id: 'beam+missile.spark', name: 'Homing Spark',
      text: 'When the beam\'s target dies, {beam+missile.sparkCount} homing spark flies to the nearest enemy for {beam+missile.sparkShare} of the beam\'s damage per second, focus included.',
      stats: ['beam+missile.sparkCount', 'beam+missile.sparkShare'] },
    { id: 'beam+missile.relay', name: 'Focus Relay',
      text: 'The enemy a spark hits becomes the next target and starts with {beam+missile.relayFocus} of the focus.', stats: ['beam+missile.relayFocus'] },
    { id: 'beam+missile.seekers', name: 'Seeker Swarm',
      text: 'While firing, the beam sheds {beam+missile.shedRate} homing seekers at other enemies in twice its range, each for {beam+missile.shedShare} of its damage per second.',
      stats: ['beam+missile.shedRate', 'beam+missile.shedShare'] },
  ],
  nodes: [
    { id: 'x:beam+missile/long-leash', kind: 'hybrid', name: 'Long Leash', glyph: 'range', col: 0.5, row: 0,
      requires: [{ tree: 'p:beam', points: 4 }, { tree: 's:missile', points: 3 }], cost: [2, 2],
      ranks: [
        { text: 'Pursuit range +3', mods: [{ stat: 'beam+missile.leash', op: 'add', value: 3 }] },
        { text: 'Pursuit range +6', mods: [{ stat: 'beam+missile.leash', op: 'add', value: 6 }] },
      ] },
    { id: 'x:beam+missile/homing-spark', kind: 'hybrid', name: 'Homing Spark', glyph: 'homing', col: 2.5, row: 0,
      requires: [{ tree: 'p:beam', path: 'focus', points: 4 }, { tree: 's:missile', points: 3 }], cost: [2, 2],
      grants: ['beam+missile.spark'],
      ranks: [
        { text: 'A kill sends a homing spark to the nearest enemy for 60% of the beam\'s damage per second, focus included', mods: [{ stat: 'beam+missile.sparkShare', op: 'add', value: 60 }] },
        { text: 'A kill sends a homing spark to the nearest enemy for 100% of the beam\'s damage per second, focus included', mods: [{ stat: 'beam+missile.sparkShare', op: 'add', value: 100 }] },
      ] },
    { id: 'x:beam+missile/split-spark', kind: 'hybrid', name: 'Split Spark', glyph: 'split', col: 4.5, row: 0,
      requires: [{ node: 'x:beam+missile/homing-spark' }, { tree: 'p:beam', path: 'sweep', points: 4 }, { tree: 's:missile', points: 3 }], cost: [2],
      ranks: [{ text: 'Each kill sends one more spark, to a different enemy', mods: [{ stat: 'beam+missile.sparkCount', op: 'add', value: 1 }] }] },
    { id: 'x:beam+missile/focus-relay', kind: 'hybrid', name: 'Focus Relay', glyph: 'target', col: 2.5, row: 1,
      requires: [{ node: 'x:beam+missile/homing-spark' }, { tree: 'p:beam', path: 'focus', points: 6 }, { tree: 's:missile', points: 5 }], cost: [3],
      grants: ['beam+missile.relay'],
      ranks: [{ text: 'The enemy a spark hits becomes the next target and starts with 50% of the focus', mods: [{ stat: 'beam+missile.relayFocus', op: 'add', value: 50 }] }] },
    { id: 'x:beam+missile/relentless-pursuit', kind: 'hybridKeystone', name: 'Relentless Pursuit', glyph: 'lock', col: 1.5, row: 2,
      requires: [LV_HYBRID, { tree: 'p:beam', points: 8 }, { tree: 's:missile', points: 4 }, { tree: 'x:beam+missile', points: 4 }], cost: [5],
      exclusive: 'x:beam+missile/keystone',
      ranks: [{ text: 'Pursuit range +8 and focus builds 30% faster. The beam never changes target before its prey dies; range x0.85.',
        mods: [
          { stat: 'beam+missile.leash', op: 'add', value: 8 },
          { stat: 'beam.focusRate', op: 'pct', value: 30 },
          { stat: 'range', op: 'mul', value: 0.85 },
        ] }],
      tradeoff: 'It picks new targets from a shorter range (x0.85) and will not let go of a prey to help elsewhere.' },
    { id: 'x:beam+missile/seeker-swarm', kind: 'hybridKeystone', name: 'Seeker Swarm', glyph: 'homing', col: 3.5, row: 2,
      requires: [LV_HYBRID, { tree: 'p:beam', points: 8 }, { tree: 's:missile', points: 4 }, { tree: 'x:beam+missile', points: 4 }], cost: [5],
      exclusive: 'x:beam+missile/keystone', grants: ['beam+missile.seekers'],
      ranks: [{ text: 'While firing, the beam sheds 2 homing seekers a second at other enemies in twice its range, each for 30% of its damage per second. Damage x0.85.',
        mods: [
          { stat: 'beam+missile.shedRate', op: 'add', value: 2 },
          { stat: 'beam+missile.shedShare', op: 'add', value: 30 },
          { stat: 'damage', op: 'mul', value: 0.85 },
        ] }],
      tradeoff: 'The main beam loses 15% of its damage to feed the seekers.' },
  ],
};

/* ---------- beam+railgun: Lancing Beam ----------
 * The Railgun lends piercing: the beam goes through its target and burns on along the line behind it.
 * Focused Laser: Carried Heat passes the ramp down the line; Core Drill breaks a boss open for everyone.
 * Sweeping Laser: the extra fan targets do not pierce (only the main target does), so Sweep takes Longer Line.
 * Pulsed Laser: Penetrator Pulse sends each heavy pulse through the whole line at full damage. */
const railgun: PairDef = {
  id: 'beam+railgun', primary: 'beam', secondary: 'railgun',
  name: 'Lancing Beam',
  text: 'The beam punches through its target and burns on behind it: enemies on the same line take a share of its damage.',
  role: 'Line damage down a corridor; best where the path runs straight at the tower.',
  bullets: ['Passes through its target', 'Hits enemies behind it on the same line', 'Can carry focus down the line'],
  gateway: {
    text: 'Through-beam: the beam also hits the next 2 enemies behind its target on the same line, for 40% of its damage.',
    grants: ['beam+railgun.pierce'],
  },
  stats: [
    { id: 'beam+railgun.pierceCount', label: 'Enemies pierced', base: 2, min: 0, max: 12, integer: true, conditional: true },
    { id: 'beam+railgun.pierceShare', label: 'Pierce damage', unit: '%', base: 40, max: 100, conditional: true },
    { id: 'beam+railgun.carryFocus', label: 'Focus carried', unit: '%', base: 0, max: 100, conditional: true },
    { id: 'beam+railgun.pulsePierce', label: 'Pulse pierce damage', unit: '%', base: 0, max: 100, conditional: true },
    { id: 'beam+railgun.breachPerSec', label: 'Breach build', unit: '%/s', base: 0, max: 20, conditional: true },
    { id: 'beam+railgun.breachMax', label: 'Breach cap', unit: '%', base: 0, max: 60, conditional: true },
  ],
  mechanics: [
    { id: 'beam+railgun.pierce', name: 'Through-Beam',
      text: 'The beam also hits the next {beam+railgun.pierceCount} enemies behind its target on the same line, for {beam+railgun.pierceShare} of its damage.',
      stats: ['beam+railgun.pierceCount', 'beam+railgun.pierceShare'] },
    { id: 'beam+railgun.carriedHeat', name: 'Carried Heat',
      text: 'Pierced enemies get {beam+railgun.carryFocus} of the target\'s focus bonus.', stats: ['beam+railgun.carryFocus'] },
    { id: 'beam+railgun.penetratorPulse', name: 'Penetrator Pulse',
      text: 'Pulses pierce every enemy on the line for {beam+railgun.pulsePierce} of their damage.', stats: ['beam+railgun.pulsePierce'] },
    { id: 'beam+railgun.breach', name: 'Core Drill',
      text: 'Each second at full focus breaches the target: it takes +{beam+railgun.breachPerSec} damage from every source, up to +{beam+railgun.breachMax}, while the beam stays on it.',
      stats: ['beam+railgun.breachPerSec', 'beam+railgun.breachMax'] },
  ],
  nodes: [
    { id: 'x:beam+railgun/exit-wound', kind: 'hybrid', name: 'Exit Wound', glyph: 'pierce', col: 0.5, row: 0,
      requires: [{ tree: 'p:beam', points: 4 }, { tree: 's:railgun', points: 3 }], cost: [2, 2],
      ranks: [
        { text: 'Pierce damage +15%', mods: [{ stat: 'beam+railgun.pierceShare', op: 'add', value: 15 }] },
        { text: 'Pierce damage +30%', mods: [{ stat: 'beam+railgun.pierceShare', op: 'add', value: 30 }] },
      ] },
    { id: 'x:beam+railgun/longer-line', kind: 'hybrid', name: 'Longer Line', glyph: 'multi', col: 2.5, row: 0,
      requires: [{ tree: 'p:beam', path: 'sweep', points: 4 }, { tree: 's:railgun', points: 3 }], cost: [2, 2],
      ranks: [
        { text: 'Pierces 1 more enemy', mods: [{ stat: 'beam+railgun.pierceCount', op: 'add', value: 1 }] },
        { text: 'Pierces 2 more enemies', mods: [{ stat: 'beam+railgun.pierceCount', op: 'add', value: 2 }] },
      ] },
    { id: 'x:beam+railgun/penetrator-pulse', kind: 'hybrid', name: 'Penetrator Pulse', glyph: 'speed', col: 4.5, row: 0,
      requires: [{ tree: 'p:beam', path: 'pulse', points: 4 }, { tree: 's:railgun', points: 3 }], cost: [2],
      grants: ['beam+railgun.penetratorPulse'],
      ranks: [{ text: 'Pulses pierce every enemy on the line for 100% of their damage', mods: [{ stat: 'beam+railgun.pulsePierce', op: 'add', value: 100 }] }] },
    { id: 'x:beam+railgun/carried-heat', kind: 'hybrid', name: 'Carried Heat', glyph: 'focus', col: 0.5, row: 1,
      requires: [{ tree: 'p:beam', path: 'focus', points: 4 }, { tree: 's:railgun', points: 5 }], cost: [3],
      grants: ['beam+railgun.carriedHeat'],
      ranks: [{ text: 'Pierced enemies get 50% of the target\'s focus bonus', mods: [{ stat: 'beam+railgun.carryFocus', op: 'add', value: 50 }] }] },
    { id: 'x:beam+railgun/endless-line', kind: 'hybridKeystone', name: 'Endless Line', glyph: 'pierce', col: 1.5, row: 2,
      requires: [LV_HYBRID, { tree: 'p:beam', points: 8 }, { tree: 's:railgun', points: 4 }, { tree: 'x:beam+railgun', points: 4 }], cost: [5],
      exclusive: 'x:beam+railgun/keystone',
      ranks: [{ text: 'The beam pierces 6 more enemies, down the whole line. Focus no longer builds.',
        mods: [
          { stat: 'beam+railgun.pierceCount', op: 'add', value: 6 },
          { stat: 'beam.focusMax', op: 'mul', value: 0 },
        ] }],
      tradeoff: 'A lance down the whole line, but no ramp at all: weak against a lone boss.' },
    { id: 'x:beam+railgun/core-drill', kind: 'hybridKeystone', name: 'Core Drill', glyph: 'armor', col: 3.5, row: 2,
      requires: [LV_HYBRID, { tree: 'p:beam', points: 8 }, { tree: 's:railgun', points: 4 }, { tree: 'x:beam+railgun', points: 4 }], cost: [5],
      exclusive: 'x:beam+railgun/keystone', grants: ['beam+railgun.breach'],
      ranks: [{ text: 'Each second at full focus the target takes +8% damage from every source, up to +40%. Pierce damage x0.5.',
        mods: [
          { stat: 'beam+railgun.breachPerSec', op: 'add', value: 8 },
          { stat: 'beam+railgun.breachMax', op: 'add', value: 40 },
          { stat: 'beam+railgun.pierceShare', op: 'mul', value: 0.5 },
        ] }],
      tradeoff: 'The beam drills in instead of through: pierced enemies take half as much.' },
  ],
};

/* ---------- beam+arc: Ion Channel ----------
 * The Arc lends chaining: the beam ionises its target, and current leaps from it to nearby enemies.
 * Focused Laser: Carried Focus makes every arc ramp with the beam; Overload Discharge turns full focus into a
 *   huge chain, again and again.
 * Sweeping Laser: Ion Web makes every enemy in the fan an arc source.
 * Pulsed Laser: Pulse Arcs send each heavy pulse down the chain.
 * CAP: an enemy is hit by at most one arc per tick; arcs never start new arcs. */
const arc: PairDef = {
  id: 'beam+arc', primary: 'beam', secondary: 'arc',
  name: 'Ion Channel',
  text: 'The beam ionises the air around its target: current leaps from it to nearby enemies, carrying part of the heat.',
  role: 'Spreads a focused beam into the crowd around its target.',
  bullets: ['Arcs leap from the target to nearby enemies', 'Arcs can carry the focus', 'Full focus can discharge a big chain'],
  gateway: {
    text: 'The beam\'s target arcs to 2 nearby enemies within 6 range, each taking 30% of the beam\'s damage.',
    grants: ['beam+arc.ion'],
  },
  stats: [
    { id: 'beam+arc.jumps', label: 'Arc jumps', base: 2, min: 0, max: 8, integer: true, conditional: true },
    { id: 'beam+arc.jumpShare', label: 'Arc damage', unit: '%', base: 30, max: 100, conditional: true },
    { id: 'beam+arc.jumpRange', label: 'Arc range', digits: 1, base: 6, max: 14, conditional: true },
    { id: 'beam+arc.carryFocus', label: 'Focus in arcs', unit: '%', base: 0, max: 100, conditional: true },
    { id: 'beam+arc.pulseArc', label: 'Pulse arc damage', unit: '%', base: 0, max: 100, conditional: true },
    { id: 'beam+arc.dischargeJumps', label: 'Discharge jumps', base: 0, min: 0, max: 10, integer: true, conditional: true },
    { id: 'beam+arc.dischargeShare', label: 'Discharge damage', unit: '%', base: 0, max: 400, conditional: true },
  ],
  mechanics: [
    { id: 'beam+arc.ion', name: 'Ion Channel',
      text: 'The beam\'s target arcs to {beam+arc.jumps} nearby enemies within {beam+arc.jumpRange} range, each taking {beam+arc.jumpShare} of the beam\'s damage.',
      stats: ['beam+arc.jumps', 'beam+arc.jumpShare', 'beam+arc.jumpRange'] },
    { id: 'beam+arc.carriedFocus', name: 'Carried Focus',
      text: 'Arcs carry {beam+arc.carryFocus} of the focus bonus.', stats: ['beam+arc.carryFocus'] },
    { id: 'beam+arc.pulseArcs', name: 'Pulse Arcs',
      text: 'Each pulse also arcs down the chain for {beam+arc.pulseArc} of its damage.', stats: ['beam+arc.pulseArc'] },
    { id: 'beam+arc.discharge', name: 'Overload Discharge',
      text: 'When focus fills, the target discharges {beam+arc.dischargeJumps} jumps for {beam+arc.dischargeShare} of the beam\'s damage per second each; focus then falls to half.',
      stats: ['beam+arc.dischargeJumps', 'beam+arc.dischargeShare'] },
    { id: 'beam+arc.web', name: 'Ion Web',
      text: 'Every enemy the beam touches (spill and sweep included) starts its own arcs.', stats: [] },
  ],
  nodes: [
    { id: 'x:beam+arc/hot-current', kind: 'hybrid', name: 'Hot Current', glyph: 'shock', col: 0.5, row: 0,
      requires: [{ tree: 'p:beam', points: 4 }, { tree: 's:arc', points: 3 }], cost: [2, 2],
      ranks: [
        { text: 'Arc damage +10%', mods: [{ stat: 'beam+arc.jumpShare', op: 'add', value: 10 }] },
        { text: 'Arc damage +20%', mods: [{ stat: 'beam+arc.jumpShare', op: 'add', value: 20 }] },
      ] },
    { id: 'x:beam+arc/conductive-haze', kind: 'hybrid', name: 'Conductive Haze', glyph: 'chain', col: 2.5, row: 0,
      requires: [{ tree: 'p:beam', path: 'sweep', points: 4 }, { tree: 's:arc', points: 3 }], cost: [2, 2],
      ranks: [
        { text: 'Arcs jump to 1 more enemy, arc range +1', mods: [{ stat: 'beam+arc.jumps', op: 'add', value: 1 }, { stat: 'beam+arc.jumpRange', op: 'add', value: 1 }] },
        { text: 'Arcs jump to 2 more enemies, arc range +2', mods: [{ stat: 'beam+arc.jumps', op: 'add', value: 2 }, { stat: 'beam+arc.jumpRange', op: 'add', value: 2 }] },
      ] },
    { id: 'x:beam+arc/pulse-arcs', kind: 'hybrid', name: 'Pulse Arcs', glyph: 'overload', col: 4.5, row: 0,
      requires: [{ tree: 'p:beam', path: 'pulse', points: 4 }, { tree: 's:arc', points: 3 }], cost: [2],
      grants: ['beam+arc.pulseArcs'],
      ranks: [{ text: 'Each pulse also arcs down the chain for 60% of its damage', mods: [{ stat: 'beam+arc.pulseArc', op: 'add', value: 60 }] }] },
    { id: 'x:beam+arc/carried-focus', kind: 'hybrid', name: 'Carried Focus', glyph: 'focus', col: 0.5, row: 1,
      requires: [{ tree: 'p:beam', path: 'focus', points: 4 }, { tree: 's:arc', points: 5 }], cost: [3],
      grants: ['beam+arc.carriedFocus'],
      ranks: [{ text: 'Arcs carry all of the focus bonus', mods: [{ stat: 'beam+arc.carryFocus', op: 'add', value: 100 }] }] },
    { id: 'x:beam+arc/overload-discharge', kind: 'hybridKeystone', name: 'Overload Discharge', glyph: 'shock', col: 1.5, row: 2,
      requires: [LV_HYBRID, { tree: 'p:beam', points: 8 }, { tree: 's:arc', points: 4 }, { tree: 'x:beam+arc', points: 4 }], cost: [5],
      exclusive: 'x:beam+arc/keystone', grants: ['beam+arc.discharge'],
      ranks: [{ text: 'When focus fills, the target discharges 6 jumps for 200% of the beam\'s damage per second each; focus falls to half. The steady arcs stop.',
        mods: [
          { stat: 'beam+arc.dischargeJumps', op: 'add', value: 6 },
          { stat: 'beam+arc.dischargeShare', op: 'add', value: 200 },
          { stat: 'beam+arc.jumpShare', op: 'mul', value: 0 },
        ] }],
      tradeoff: 'No more steady arcs: the crowd is hit only in bursts, each time focus fills again.' },
    { id: 'x:beam+arc/ion-web', kind: 'hybridKeystone', name: 'Ion Web', glyph: 'chain', col: 3.5, row: 2,
      requires: [LV_HYBRID, { tree: 'p:beam', points: 8 }, { tree: 's:arc', points: 4 }, { tree: 'x:beam+arc', points: 4 }], cost: [5],
      exclusive: 'x:beam+arc/keystone', grants: ['beam+arc.web'],
      ranks: [{ text: 'Every enemy the beam touches (spill and sweep included) starts its own arcs. Arc damage x0.6.',
        mods: [{ stat: 'beam+arc.jumpShare', op: 'mul', value: 0.6 }] }],
      tradeoff: 'Many more arcs, each 40% weaker.' },
  ],
};

export const PAIRS: PairDef[] = [cannon, gunner, missile, railgun, arc];
