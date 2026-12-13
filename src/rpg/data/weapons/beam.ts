// Beam: primary tree, secondary tree and the five pairings in which it is the PRIMARY weapon.
// Shape: concept/docs/TOWER_RPG_LANES.md (four lanes, three forms at level 12 with three upgrades each, a second
// weapon with one lane, two synergies with one bar each). Numbers of the lanes and bars are placeholders until the
// lead's balance pass; the forms and synergies keep their round-2 numbers.
//
// The Beam is a continuous attack on one target. Its numbers read differently from a gun's:
// - `damage` is damage PER SECOND of contact (directDps 'continuous'), so direct DPS = damage (x expected crit).
// - `rate` is the TICK rate: how many times a second that damage is applied (10 ticks of damage / 10 each). It
//   does not change direct DPS; it matters for anything that triggers on a hit (and for crits, rolled per tick).
// - Focus (the stats beam.focus*; called Heat until 12 December 2026, Fire's meter now): staying on one target
//   raises damage by 50% a second up to +150%. When the target dies, hides or leaves range, the next one starts with
//   half of it (Afterglow, on from the root). So the Beam's Speed lane is how fast it builds focus, not its tick rate.
//
// The gun ladders of 12 December 2026 (COMBAT.md 2.1, ENEMIES_BUILD.md "How to convert a gun"): 250 damage a second
// cold, 625 at full focus after 3 s, range 3.5 tiles (14), double damage to shields (shieldMult 2). The Beam is
// continuous and has NO rhythm band. Armour meets it once per quarter second on that quarter second's damage (the
// fight's core; `rate` stays the tick rate, 10). The Speed lane stays as it was (no half fire rate, half damage).
//
// Forms: Sweeping Laser (fans the beam over a crowd: 540 a second, the target and 3 more), Pulsed Laser (a stutter of
// 2 heavy pulses a second, 960 each, and a bonus pulse: 2880 a second, that crit hard), Focused Laser (760 a second, focus +125% a second to +460%:
// the boss killer). Spread = Spill: enemies next to the target take a share of the beam.
//
// As a second weapon the Beam adds "Lock-on": staying on one target fills a Lock meter, switching empties it. What a
// full Lock gives depends on the primary (the pairing says).
import type { MechanicDef, NodeDef, PairDef, RankDef, StatDef, WeaponDef } from '../../contract';
import { paid } from '../pairstep';

const FORM_LEVEL = 12;          // RULES.keystoneLevel
const SYNERGY_LEVEL = 20;       // RULES.hybridKeystoneLevel

/** Ranks 1..n, each with its whole effect. */
const ranks = (n: number, f: (r: number) => RankDef): RankDef[] => Array.from({ length: n }, (_, i) => f(i + 1));
const ones = (n: number): number[] => Array.from({ length: n }, () => 1);
/** Rounds away float noise (0.1 x 3). */
const r2 = (v: number): number => Math.round(v * 100) / 100;

/* ====================================================================================================== */
/* Primary: stats and mechanics                                                                            */
/* ====================================================================================================== */

const stats: StatDef[] = [
  // Focus. Caps are the stats' min and max.
  { id: 'beam.focusRate', label: 'Focus build', unit: '%/s', min: 0, conditional: true },
  { id: 'beam.focusMax', label: 'Focus cap', unit: '%', max: 700, conditional: true },
  { id: 'beam.focusKeep', label: 'Focus kept on a new target', unit: '%', base: 0, max: 100, conditional: true },
  { id: 'beam.exposeAmp', label: 'Exposed', unit: '%', base: 0, max: 50, conditional: true },
  { id: 'beam.focusCrit', label: 'Crit at full focus', unit: '%', base: 0, max: 100, conditional: true },
  // Spread (Spill).
  { id: 'beam.spillShare', label: 'Spread damage', unit: '%', base: 0, max: 100, conditional: true },
  { id: 'beam.spillRadius', label: 'Spread radius', digits: 1, base: 3, max: 12, conditional: true },
  // CAP (ruling 5): Spill reaches only the nearest few around the target, so it cannot multiply with crowd size.
  { id: 'beam.spillTargets', label: 'Spread enemies', base: 6, min: 0, max: 10, integer: true, conditional: true },
  // Sweeping Laser.
  { id: 'beam.burnShare', label: 'Scorch damage', unit: '%', base: 0, max: 100, conditional: true },
  { id: 'beam.burnTime', label: 'Scorch time', unit: 's', digits: 1, base: 2, conditional: true },
  { id: 'beam.sweepTargets', label: 'Fan enemies', base: 0, min: 0, max: 6, integer: true, conditional: true },
  { id: 'beam.sweepRadius', label: 'Fan radius', digits: 1, base: 0, max: 16, conditional: true },
  // Pulsed Laser.
  { id: 'beam.pulseShare', label: 'Bonus pulse damage', unit: '%', base: 0, max: 300, conditional: true },
  { id: 'beam.pulseInterval', label: 'Bonus pulse every', unit: 's', digits: 1, base: 2, lowerIsBetter: true, min: 0.5, conditional: true },
  { id: 'beam.staggerTime', label: 'Pulse stun', unit: 's', digits: 1, base: 0, min: 0, conditional: true },
  { id: 'beam.overchargeShare', label: 'Overkill passed on', unit: '%', base: 0, max: 100, conditional: true },
  // CAP: an Overcharge chain jumps at most this many times after the pulse's kill.
  { id: 'beam.overchargeJumps', label: 'Overcharge jumps', base: 0, min: 0, max: 6, integer: true, conditional: true },
];

const mechanics: MechanicDef[] = [
  { id: 'beam.focus', name: 'Focus',
    text: 'While the beam stays on one target its damage rises by {beam.focusRate}, up to +{beam.focusMax}. Switching target resets it, unless Afterglow keeps some.',
    stats: ['beam.focusRate', 'beam.focusMax'] },
  { id: 'beam.exposed', name: 'Exposed',
    text: 'At full focus the target is Exposed: it takes +{beam.exposeAmp} damage from every tower.',
    stats: ['beam.exposeAmp'] },
  { id: 'beam.hotSpot', name: 'Hot Spot',
    text: 'Crit chance rises with focus, up to +{beam.focusCrit} at full focus.',
    stats: ['beam.focusCrit'] },
  { id: 'beam.spill', name: 'Spread',
    text: 'The {beam.spillTargets} enemies nearest the target, within {beam.spillRadius} of it, take {beam.spillShare} of the beam\'s damage.',
    stats: ['beam.spillShare', 'beam.spillRadius', 'beam.spillTargets'] },
  { id: 'beam.afterglow', name: 'Afterglow',
    text: 'When the target dies, hides or leaves range, the next target starts with {beam.focusKeep} of the focus.',
    stats: ['beam.focusKeep'] },
  { id: 'beam.scorch', name: 'Scorch',
    text: 'Every enemy the beam, its fan or its spread touches burns for {beam.burnShare} of the beam\'s damage per second for {beam.burnTime}.',
    stats: ['beam.burnShare', 'beam.burnTime'] },
  { id: 'beam.sweepingLaser', name: 'Sweeping Laser',
    text: 'The beam fans out: up to {beam.sweepTargets} more enemies within {beam.sweepRadius} of the target take its full damage, focus included.',
    stats: ['beam.sweepTargets', 'beam.sweepRadius'] },
  { id: 'beam.capacitor', name: 'Bonus Pulse',
    text: 'Every {beam.pulseInterval} the beam releases a bonus pulse: one hit worth {beam.pulseShare} of its damage per second. Pulses can crit.',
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
/* Primary tree p:beam: root, four lanes (row 1), three forms (row 2), three upgrades per form (row 3).    */
/* ====================================================================================================== */

const ROOT = 'p:beam/root';
const SWEEPING = 'p:beam/sweeping-laser';
const PULSED = 'p:beam/pulsed-laser';
const FOCUSED = 'p:beam/focused-laser';

/** A lane: 10 steps of 1 point, open from the start. */
const lane = (l: NonNullable<NodeDef['lane']>, name: string, glyph: NodeDef['glyph'], col: number, step: (r: number) => RankDef): NodeDef => ({
  id: `p:beam/${l}`, kind: 'attribute', role: 'lane', lane: l, name, glyph, col, row: 1,
  ranks: ranks(10, step), cost: ones(10), requires: [{ node: ROOT }],
});
/** An upgrade of a form: 3 ranks of 1 point, open once the form is owned. */
const upgrade = (id: string, form: string, path: string, name: string, glyph: NodeDef['glyph'], col: number, step: (r: number) => RankDef, grants?: string[]): NodeDef => ({
  id: `p:beam/${id}`, kind: grants ? 'mechanic' : 'attribute', role: 'upgrade', path, name, glyph, col, row: 3,
  ranks: ranks(3, step), cost: ones(3), requires: [{ node: form }], ...(grants ? { grants } : {}),
});

// The Sweeping Laser's Afterglow upgrade: focus kept on a new target, on top of the root's half. It took 0 to 35, 70,
// 100% before 12 December 2026; now the root keeps 50% and the ranks close the same shares of the rest (65, 80, 100%).
const AFTERGLOW = [15, 30, 50];

const primary: NodeDef[] = [
  { id: ROOT, kind: 'mechanic', name: 'Beam Emitter', glyph: 'beam', col: 2.5, row: 0,
    // COMBAT 2.1: 250 a second cold, 625 after 3 s on one target; a new target keeps half (Afterglow, beam.focusKeep 50)
    ranks: [{ text: 'A steady beam, 250 damage a second; focus adds +50% a second on one target, up to +150%; a new target keeps half; double damage to shields' }],
    cost: [1], grants: ['beam.focus', 'beam.afterglow'] },

  /* ---------- lanes ---------- */
  // Speed: fire rate adds no damage to a beam (its damage is per second), so the Speed lane is how fast it builds focus.
  // On a beam, fire rate adds no damage (its damage is per second), so Speed is the beam's own speed: it burns
  // faster (damage, multiplied with the Power lane's as fire rate is on the other weapons), builds focus faster and
  // keeps part of its focus on a new target. (The lead's balance pass: a lane of focus alone added nothing against
  // short-lived enemies, and a board that pushed it first fell at wave 15.) The gun ladders of 12 December leave it
  // as it is (no rhythm band on a beam), except its focus kept: halved to +2.5% a step (the lead, 12 December), so a
  // full lane keeps 75% with the root's half and a plain Beam still loses some focus on a new target.
  { ...lane('speed', 'Speed', 'speed', 1, (r) => ({ text: `Damage +${8 * r}%; focus builds ${20 * r}% faster, keeps ${2.5 * r}% more`, mods: [{ stat: 'damage', op: 'mul', value: 1 + 0.08 * r }, { stat: 'beam.focusRate', op: 'pct', value: 20 * r }, { stat: 'beam.focusKeep', op: 'add', value: 2.5 * r }] })), grants: ['beam.afterglow'] },
  lane('power', 'Power', 'damage', 2, (r) => ({ text: `Damage +${14 * r}%`, mods: [{ stat: 'damage', op: 'pct', value: 14 * r }] })),
  lane('reach', 'Reach', 'range', 3, (r) => ({ text: `Range +${4 * r}%`, mods: [{ stat: 'range', op: 'pct', value: 4 * r }] })),
  // Spread: today's Spill (25% / 40% for 4 points); the first step switches it on, every step is 5% more.
  { ...lane('spread', 'Spread', 'radius', 4, (r) => ({ text: `Enemies next to the target take ${5 * r}% of the beam`, mods: [{ stat: 'beam.spillShare', op: 'add', value: 5 * r }] })), grants: ['beam.spill'] },

  /* ---------- forms: cost 3, level 12, nothing else; each works on a tower that bought nothing else ---------- */
  { id: SWEEPING, kind: 'keystone', name: 'Sweeping Laser', glyph: 'multi', path: 'sweep', col: 1, row: 2,
    ranks: [{
      text: 'The beam fans out: 3 more enemies within 8 of the target take its full damage; 540 damage a second',
      mods: [
        { stat: 'beam.sweepTargets', op: 'add', value: 3 },
        { stat: 'beam.sweepRadius', op: 'add', value: 8 },
        // COMBAT 2.3: 540 a second (250 x 2.16), focus to +75%, keeps half
        { stat: 'damage', op: 'mul', value: 2.16 },
        { stat: 'beam.focusMax', op: 'mul', value: 0.5 },
      ],
    }],
    cost: [3], requires: [{ level: FORM_LEVEL }], exclusive: 'p:beam/spec', best: 'Crowds',
    grants: ['beam.sweepingLaser'],
    tradeoff: 'Focus cap -50%, to +75%' },
  // The Pulsed Laser grants its bonus pulse itself (today's Capacitor at full rank: 100% every 2 s).
  // COMBAT 2.3: a stutter of 2 pulses a second (rate x0.2 of the 10 ticks), crit damage x3.5, 2880 a second in all
  // with its bonus pulse (the lead, 12 December): pulses of 960 (250 x 7.68 = 1920 a second; damage stays a second's
  // worth) plus a bonus pulse of one second's damage (1920) every 2 s. No band of its own (the guide: none).
  { id: PULSED, kind: 'keystone', name: 'Pulsed Laser', glyph: 'ammo', path: 'pulse', col: 3, row: 2,
    ranks: [{
      text: '2 heavy pulses a second of 960 each, 1920 damage a second; crit damage x3.5; a 100% bonus pulse every 2 s, 2880 a second in all',
      mods: [
        { stat: 'rate', op: 'mul', value: 0.2 },
        { stat: 'damage', op: 'mul', value: 7.68 },
        { stat: 'critMult', op: 'add', value: 1.5 },
        { stat: 'beam.pulseShare', op: 'add', value: 100 },
      ],
    }],
    cost: [3], requires: [{ level: FORM_LEVEL }], exclusive: 'p:beam/spec', best: 'Armour',
    grants: ['beam.pulsedLaser', 'beam.capacitor'],
    tradeoff: 'Hits per second -80%' },
  // COMBAT 2.3: 760 a second (250 x 3.04), focus +125% a second (50 x 2.5) to +460% (150 + 310): full in 3.7 s.
  { id: FOCUSED, kind: 'keystone', name: 'Focused Laser', glyph: 'target', path: 'focus', col: 5, row: 2,
    ranks: [{
      text: 'A narrow white-hot beam: 760 damage a second; focus builds 150% faster, 125% a second, up to +460%',
      mods: [
        { stat: 'beam.focusRate', op: 'pct', value: 150 },
        { stat: 'beam.focusMax', op: 'add', value: 310 },
        { stat: 'damage', op: 'mul', value: 3.04 },
      ],
    }],
    cost: [3], requires: [{ level: FORM_LEVEL }], exclusive: 'p:beam/spec', best: 'Bosses',
    // its price: no focus is carried to a new target, whatever the Speed lane holds (the lane's Afterglow goes off)
    grants: ['beam.focusedLaser'], revokes: ['beam.afterglow'],
    tradeoff: 'Every new target starts at 0 focus' },

  /* ---------- Sweeping Laser upgrades ---------- */
  upgrade('broad-lens', SWEEPING, 'sweep', 'Broad Lens', 'blast', 0.5,
    (r) => ({ text: `The fan reaches ${r} more ${r > 1 ? 'enemies' : 'enemy'}`, mods: [{ stat: 'beam.sweepTargets', op: 'add', value: r }] })),
  upgrade('afterglow', SWEEPING, 'sweep', 'Afterglow', 'duration', 1, (r) => ({
    text: `Focus kept on a new target +${AFTERGLOW[r - 1]}%`, mods: [{ stat: 'beam.focusKeep', op: 'add', value: AFTERGLOW[r - 1] }],
  }), ['beam.afterglow']),
  upgrade('scorch', SWEEPING, 'sweep', 'Scorch', 'burn', 1.5, (r) => ({
    text: `Enemies hit burn for ${20 * r}% of the beam for 2 s`, mods: [{ stat: 'beam.burnShare', op: 'add', value: 20 * r }],
  }), ['beam.scorch']),

  /* ---------- Pulsed Laser upgrades ---------- */
  upgrade('charge-coils', PULSED, 'pulse', 'Charge Coils', 'cooldown', 2.5, (r) => ({
    text: `Bonus pulse every ${r2(2 - 0.2 * r)} s`, mods: [{ stat: 'beam.pulseInterval', op: 'add', value: r2(-0.2 * r) }],
  })),
  upgrade('shock-pulse', PULSED, 'pulse', 'Shock Pulse', 'stagger', 3, (r) => ({
    text: `Pulses stun their target for ${r2(0.1 + 0.1 * r)} s`, mods: [{ stat: 'beam.staggerTime', op: 'add', value: r2(0.1 + 0.1 * r) }],
  }), ['beam.shockPulse']),
  upgrade('overcharge', PULSED, 'pulse', 'Overcharge', 'overload', 3.5, (r) => ({
    text: `Overkill jumps on at 100%, up to ${r + 1} times`,
    mods: [{ stat: 'beam.overchargeShare', op: 'add', value: 100 }, { stat: 'beam.overchargeJumps', op: 'add', value: r + 1 }],
  }), ['beam.overcharge']),

  /* ---------- Focused Laser upgrades ---------- */
  upgrade('deep-focus', FOCUSED, 'focus', 'Deep Focus', 'focus', 4.5,
    (r) => ({ text: `Focus cap +${60 * r}%`, mods: [{ stat: 'beam.focusMax', op: 'add', value: 60 * r }] })),
  upgrade('exposed', FOCUSED, 'focus', 'Exposed', 'mark', 5, (r) => ({
    text: `Full focus: the target takes +${8 * r}% from all towers`, mods: [{ stat: 'beam.exposeAmp', op: 'add', value: 8 * r }],
  }), ['beam.exposed']),
  upgrade('hot-spot', FOCUSED, 'focus', 'Hot Spot', 'crit', 5.5, (r) => ({
    text: `Crit chance up to +${10 * r}%, rising with focus`, mods: [{ stat: 'beam.focusCrit', op: 'add', value: 10 * r }],
  }), ['beam.hotSpot']),
];

/* ====================================================================================================== */
/* Secondary tree s:beam: the gateway only. As a second weapon the Beam adds "Lock-on".                   */
/*                                                                                                        */
/* Kept for the other owners' pairings x:<other>+beam (do not delete in this round): the Lock (beam.lock: */
/* beam.lockTime, beam.lockPower, beam.lockKeep) and the stats and mechanics of the old nodes, which no   */
/* node of this file grants any more (beam.overfocus, lockMark, lockHeat, splitFocus). Singularity Lens */
/* (beam.singularity) was removed on 12 December 2026: nothing granted it and Singularity is Gravity's.  */
/* ====================================================================================================== */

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
  { id: 'beam.lock', name: 'Lock-on',
    text: 'Staying on one target fills Lock over {beam.lockTime}; switching target empties it (keeps {beam.lockKeep}). A full Lock gives what the pairing says, at {beam.lockPower} strength.',
    stats: ['beam.lockTime', 'beam.lockPower', 'beam.lockKeep'] },
  { id: 'beam.overfocus', name: 'Hard Lock',
    text: 'At full Lock, hits deal +{beam.overfocus} damage.', stats: ['beam.overfocus'] },
  { id: 'beam.lockMark', name: 'Lock Mark',
    text: 'At full Lock the target takes +{beam.markAmp} damage from every tower.', stats: ['beam.markAmp'] },
  { id: 'beam.lockHeat', name: 'Lock Burn',
    text: 'At full Lock, hits set the target burning for {beam.lockBurn} of the hit\'s damage over {beam.lockBurnTime}.', stats: ['beam.lockBurn', 'beam.lockBurnTime'] },
  { id: 'beam.splitFocus', name: 'Split Lock',
    text: 'Lock is held on up to {beam.lockTargets} enemies at once: coming back to one resumes its Lock.', stats: ['beam.lockTargets'] },
];

const secNodes: NodeDef[] = [
  { id: GATEWAY, kind: 'gateway', name: 'Beam Mastery', glyph: 'gateway', col: 2.5, row: 0,
    requires: [{ level: 8 }], cost: [2], grants: ['beam.lock'],
    ranks: [{ text: 'Lock-on: staying on one enemy fills Lock in 4 s; a full Lock makes the tower stronger' }] },
];

/* ====================================================================================================== */
/* The weapon                                                                                              */
/* ====================================================================================================== */

export const WEAPON: WeaponDef = {
  id: 'beam',
  name: 'Beam',
  noun: 'Beam',
  line: 'A steady beam that builds focus on one enemy. It grows into a crowd-sweeping, an armour-cracking pulsed or a boss-melting focused laser.',
  delivery: 'beam',
  // damage = damage PER SECOND (not per tick); rate = ticks per second (10 ticks of 25 at level 1).
  // COMBAT 2.1: 250 a second, focus +50% a second to +150% (625 after 3 s), keeps half, range 3.5 tiles, shields x2.
  base: { damage: 250, rate: 10, range: 14, crit: 5, critMult: 2, 'beam.focusRate': 50, 'beam.focusMax': 150, 'beam.focusKeep': 50, shieldMult: 2 },
  stats,
  mechanics,
  directDps: {
    formula: 'continuous',
    note: 'Damage per second while the beam is on a target, with crits rolled on each tick. Fire rate is the tick rate: a higher one adds ticks, each smaller, so it does not change this number (against armour, smaller ticks lose more). Focus is shown apart.',
  },
  primary,
  secondary: {
    adds: 'Lock-on',
    signature: 'Damage climbs the longer the tower stays on one enemy.',
    paths: [],
    stats: secStats,
    mechanics: secMechanics,
    nodes: secNodes,
  },
};

/* ====================================================================================================== */
/* Pairings with the Beam as PRIMARY: x:beam+<s>/lane (5 steps), two synergies (level 20, 3 points, one     */
/* exclusive group) and a bar of 5 steps for each. Each pairing had exactly two keystones in round 2: both  */
/* are kept, one for crowds and one for a single big enemy.                                               */
/* They read these stats of the other weapons' secondary trees (their owners keep them): gunner.windUp,     */
/* gunner.windTime, gunner.windHold, gunner.nth; cannon.payload, cannon.radius, cannon.fuse;               */
/* missile.seekReach, missile.redirects, missile.redirectBonus; railgun.passes, railgun.passLoss;          */
/* arc.jumps, arc.jumpRange, arc.jumpShare, arc.chargePerHit, arc.discharge (and the mechanic arc.charge). */
/* ====================================================================================================== */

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

/* ---------- beam+gunner: Rapid Beam ----------
 * The Gunner adds its wind-up (gunner.windUp, windTime, windHold): it counts how long the beam has fired, not on
 * what, and raises DAMAGE here (fire rate is only the tick rate on a beam). It survives target switches, unlike focus.
 * Bolt Storm fires on the Gunner mastery's hit counter number (gunner.nth, counted in ticks). */
const OVERDRIVE = synergy('beam+gunner', 'overdrive-lens', 'Overdrive Lens', 'overload', 1.5, 'One big enemy', {
  text: 'Overdriven lenses: full wind-up adds +40% damage more',
  mods: [{ stat: 'gunner.windUp', op: 'add', value: 40 }, { stat: 'range', op: 'mul', value: 0.85 }],
}, [], 'Range -15%');
// Round 2 ran Bolt Storm on top of Stray Bolts (bolts at 40% to 70%); the synergy now carries a bolt share of its own.
const BOLT_STORM = synergy('beam+gunner', 'bolt-storm', 'Bolt Storm', 'multi', 3.5, 'Crowds', {
  text: 'At full wind-up, bolts 2.5x as often hit other enemies for 60% of the beam',
  mods: [
    { stat: 'gunner.nth', op: 'mul', value: 0.4 },
    { stat: 'beam+gunner.boltShare', op: 'add', value: 60 },
    { stat: 'beam.focusMax', op: 'mul', value: 0.5 },
  ],
}, ['beam+gunner.bolts'], 'Focus cap -50%');

const gunner: PairDef = {
  id: 'beam+gunner', primary: 'beam', secondary: 'gunner',
  name: 'Rapid Beam',
  text: 'The longer the beam fires without a break, the harder it burns, on any target.',
  role: 'A ramp that survives target switches: long, dense waves.',
  bullets: [],
  gateway: {
    text: 'While the beam fires without a break, damage climbs over 4 s to +30%, kept on a new target',
    mods: [{ stat: 'gunner.windUp', op: 'add', value: 5 }],
    grants: ['beam+gunner.spin'],
  },
  stats: [
    { id: 'beam+gunner.boltShare', label: 'Bolt damage', unit: '%', base: 0, min: 0, max: 200, conditional: true },
  ],
  mechanics: [
    { id: 'beam+gunner.spin', name: 'Rapid Beam',
      text: 'While the beam fires without a break, its damage rises over {gunner.windTime} to +{gunner.windUp}, across target switches; a pause longer than {gunner.windHold} resets it.',
      stats: ['gunner.windUp', 'gunner.windTime', 'gunner.windHold'] },
    { id: 'beam+gunner.bolts', name: 'Bolt Storm',
      text: 'At full wind-up, every {gunner.nth}th tick a bolt flies at another enemy in range for {beam+gunner.boltShare} of the beam\'s damage per second.',
      stats: ['gunner.nth', 'beam+gunner.boltShare'] },
  ],
  nodes: [
    pairLane('beam+gunner', 'Rapid Beam', 'spin', (r) => ({ text: `Full wind-up: damage +${4 * r}% more`, mods: [{ stat: 'gunner.windUp', op: 'add', value: 4 * r }] })),
    OVERDRIVE,
    BOLT_STORM,
    bar(OVERDRIVE, 'overdrive-power', 'Overdrive Power', 'overload', (r) => ({ text: `Full wind-up: damage +${4 * r}% more`, mods: [{ stat: 'gunner.windUp', op: 'add', value: 4 * r }] })),
    bar(BOLT_STORM, 'heavy-bolts', 'Heavy Bolts', 'multi', (r) => ({ text: `Bolt damage +${8 * r}%`, mods: [{ stat: 'beam+gunner.boltShare', op: 'add', value: 8 * r }] })),
  ],
};

/* ---------- beam+cannon: Explosive Beam ----------
 * Its explosion is a Cannon mastery explosion (the ids still say "rupture"; Rupture is Poison's word): its damage is cannon.payload (x5 here: of the beam's damage per second,
 * not of one hit), its radius cannon.radius (x1.5), the build-up is shortened by cannon.fuse.
 * CAP: an enemy explodes at most once every 0.5 s, so explosions cannot loop within one moment.
 * Critical Strain, Strain Cascade, Rising Strain and Spreading Strain were Critical Pressure, Pressure Cascade,
 * Rising Pressure and Chain Pressure until 12 December 2026 (Pressure is Gravity's meter). */
const CRITICAL = synergy('beam+cannon', 'critical-pressure', 'Critical Strain', 'overload', 1.5, 'One big enemy', {
  text: 'An exploded enemy keeps 30% strain; each explosion on it is 10% stronger, up to 6 times',
  mods: [
    { stat: 'beam+cannon.residualPressure', op: 'add', value: 30 },
    { stat: 'beam+cannon.ruptureGrowth', op: 'add', value: 10 },
    { stat: 'cannon.radius', op: 'mul', value: 0.5 },
  ],
}, ['beam+cannon.criticalPressure'], 'Explosion radius -50%');
const CASCADE = synergy('beam+cannon', 'pressure-cascade', 'Strain Cascade', 'blast', 3.5, 'Crowds', {
  text: 'Explosions add 50% strain to every enemy they hit, setting off more',
  mods: [
    { stat: 'beam+cannon.spreadPressure', op: 'add', value: 50 },
    { stat: 'cannon.payload', op: 'mul', value: 0.6 },
  ],
}, ['beam+cannon.chainRupture'], 'Explosion damage -40%');

const cannon: PairDef = {
  id: 'beam+cannon', primary: 'beam', secondary: 'cannon',
  name: 'Explosive Beam',
  text: 'The beam builds strain in the enemy it burns until it explodes, again and again.',
  role: 'Turns long beam contact into explosions: tough enemies in packs.',
  bullets: [],
  gateway: {
    text: 'An enemy under the beam for 4 s explodes for 150% of the beam\'s damage within 6',
    mods: [{ stat: 'cannon.payload', op: 'mul', value: 5 }, { stat: 'cannon.radius', op: 'mul', value: 1.5 }],
    grants: ['beam+cannon.rupture'],
  },
  stats: [
    { id: 'beam+cannon.ruptureTime', label: 'Time to explode', unit: 's', digits: 1, base: 4, lowerIsBetter: true, min: 1, conditional: true },
    { id: 'beam+cannon.spreadPressure', label: 'Strain passed on', unit: '%', base: 0, min: 0, max: 100, conditional: true },
    { id: 'beam+cannon.residualPressure', label: 'Strain kept', unit: '%', base: 0, min: 0, max: 90, conditional: true },
    // CAP: growth stops after beam+cannon.growthSteps steps: six steps of 25% make +150%.
    { id: 'beam+cannon.ruptureGrowth', label: 'Growth per explosion', unit: '%', base: 0, min: 0, max: 50, conditional: true },
    { id: 'beam+cannon.growthSteps', label: 'Explosion growth steps', base: 6, integer: true, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'beam+cannon.rupture', name: 'Explosive Beam',
      text: 'A beam on an enemy (the target, an enemy it pierces, a Sweeping Laser beam; not Spread) fills its strain in {beam+cannon.ruptureTime}, times the fuse ({cannon.fuse}). Then it explodes: {cannon.payload} of the beam\'s damage per second, focus included, to it and every enemy within {cannon.radius}.',
      stats: ['beam+cannon.ruptureTime', 'cannon.fuse', 'cannon.payload', 'cannon.radius'] },
    { id: 'beam+cannon.chainRupture', name: 'Strain Cascade',
      text: 'Enemies caught in an explosion gain {beam+cannon.spreadPressure} strain.', stats: ['beam+cannon.spreadPressure'] },
    { id: 'beam+cannon.criticalPressure', name: 'Critical Strain',
      text: 'After an explosion the enemy keeps {beam+cannon.residualPressure} strain, and each explosion on it is {beam+cannon.ruptureGrowth} stronger than the last, up to {beam+cannon.growthSteps} times.',
      stats: ['beam+cannon.residualPressure', 'beam+cannon.ruptureGrowth', 'beam+cannon.growthSteps'] },
  ],
  nodes: [
    pairLane('beam+cannon', 'Explosive Beam', 'blast', (r) => ({ text: `Explodes after ${r2(4 - 0.3 * r)} s of beam`, mods: [{ stat: 'beam+cannon.ruptureTime', op: 'add', value: r2(-0.3 * r) }] })),
    CRITICAL,
    CASCADE,
    bar(CRITICAL, 'rising-pressure', 'Rising Strain', 'overload', (r) => ({ text: `Growth per explosion +${3 * r}%`, mods: [{ stat: 'beam+cannon.ruptureGrowth', op: 'add', value: 3 * r }] })),
    bar(CASCADE, 'chain-pressure', 'Spreading Strain', 'blast', (r) => ({ text: `Strain passed on +${6 * r}%`, mods: [{ stat: 'beam+cannon.spreadPressure', op: 'add', value: 6 * r }] })),
  ],
};

/* ---------- beam+missile: Homing Beam ----------
 * The Missile adds pursuit: the beam chases its prey beyond range (as far as the Missile mastery's re-target reach,
 * missile.seekReach). Seekers turn like the Missile's own (missile.redirects, missile.redirectBonus). */
const CHASE = synergy('beam+missile', 'tireless-chase', 'Tireless Chase', 'lock', 1.5, 'Tough enemies in a row', {
  // A kill kept 50% (of the rest: the plain beam kept nothing then); since 12 December the root keeps half, so the
  // synergy keeps 75%, the same half of what is left, and its bar closes the rest (+5% a step).
  text: 'A kill keeps 75% of the focus for the next target; holds prey 8 further',
  mods: [
    { stat: 'beam+missile.chaseFocus', op: 'add', value: 75 },
    { stat: 'missile.seekReach', op: 'add', value: 8 },
    { stat: 'range', op: 'mul', value: 0.85 },
  ],
}, ['beam+missile.chase'], 'Range -15%');
const SEEKERS = synergy('beam+missile', 'seeker-swarm', 'Seeker Swarm', 'homing', 3.5, 'Crowds', {
  text: 'Sheds 3 homing seekers a second at other enemies, each 40% of the beam',
  mods: [
    { stat: 'beam+missile.shedRate', op: 'add', value: 3 },
    { stat: 'beam+missile.shedShare', op: 'add', value: 40 },
    { stat: 'beam.focusMax', op: 'mul', value: 0.75 },
  ],
}, ['beam+missile.seekers'], 'Focus cap -25%');

const missile: PairDef = {
  id: 'beam+missile', primary: 'beam', secondary: 'missile',
  name: 'Homing Beam',
  text: 'The beam pursues its prey beyond its range, focus intact.',
  role: 'Never loses a target: runners and bosses that walk out of range.',
  bullets: [],
  gateway: {
    text: 'The beam holds its target up to 8 beyond its range, focus intact, until it dies',
    grants: ['beam+missile.pursuit'],
  },
  stats: [
    { id: 'beam+missile.shedRate', label: 'Seekers', unit: '/s', digits: 1, base: 0, min: 0, max: 4, conditional: true },
    { id: 'beam+missile.shedShare', label: 'Seeker damage', unit: '%', base: 0, min: 0, max: 100, conditional: true },
    { id: 'beam+missile.shedReach', label: 'Seeker reach (of range)', unit: 'x', digits: 1, base: 2, min: 0, conditional: true },
    { id: 'beam+missile.chaseFocus', label: 'Focus kept on a kill', unit: '%', base: 0, min: 0, max: 100, conditional: true },
  ],
  mechanics: [
    // CAP: missile.seekReach is capped at 24, so range plus pursuit stays near 30 or below.
    { id: 'beam+missile.pursuit', name: 'Homing Beam',
      text: 'The beam holds its target up to {missile.seekReach} beyond its own range, focus intact.', stats: ['missile.seekReach'] },
    { id: 'beam+missile.chase', name: 'Tireless Chase',
      text: 'When the beam\'s prey dies, the beam swings to the next enemy with {beam+missile.chaseFocus} of the focus it had, even on a Focused Laser.',
      stats: ['beam+missile.chaseFocus'] },
    { id: 'beam+missile.seekers', name: 'Seeker Swarm',
      text: 'While firing, the beam sheds {beam+missile.shedRate} homing seekers at other enemies within {beam+missile.shedReach} its range, each for {beam+missile.shedShare} of its damage per second. A seeker whose enemy dies first turns to another within {missile.seekReach}, up to {missile.redirects} times (+{missile.redirectBonus} damage after a turn).',
      stats: ['beam+missile.shedRate', 'beam+missile.shedShare', 'beam+missile.shedReach', 'missile.seekReach', 'missile.redirects', 'missile.redirectBonus'] },
  ],
  nodes: [
    pairLane('beam+missile', 'Homing Beam', 'homing', (r) => ({
      text: `Range +${3 * r}%; holds prey ${8 + r} beyond it`,
      mods: [{ stat: 'range', op: 'pct', value: 3 * r }, { stat: 'missile.seekReach', op: 'add', value: r }],
    })),
    CHASE,
    SEEKERS,
    bar(CHASE, 'kept-heat', 'Kept Focus', 'lock', (r) => ({ text: `Focus kept on a kill +${5 * r}%`, mods: [{ stat: 'beam+missile.chaseFocus', op: 'add', value: 5 * r }] })),
    bar(SEEKERS, 'sharp-seekers', 'Sharp Seekers', 'homing', (r) => ({ text: `Seeker damage +${8 * r}%`, mods: [{ stat: 'beam+missile.shedShare', op: 'add', value: 8 * r }] })),
  ],
};

/* ---------- beam+railgun: Piercing Beam ----------
 * The Railgun adds piercing: the beam pierces its target and burns on along the line behind it. How many enemies
 * and what they lose is the Railgun mastery's (railgun.passes: 2 after the gateway; railgun.passLoss: 60%). */
const ENDLESS = synergy('beam+railgun', 'endless-line', 'Endless Line', 'pierce', 1.5, 'Crowds', {
  text: 'The beam pierces 6 more enemies, down the whole line',
  mods: [{ stat: 'railgun.passes', op: 'add', value: 6 }, { stat: 'beam.focusMax', op: 'mul', value: 0.75 }],
}, [], 'Focus cap -25%');
const DRILL = synergy('beam+railgun', 'core-drill', 'Core Drill', 'armor', 3.5, 'One big enemy', {
  text: 'Each second at full focus the target takes +8% from all, up to +40%',
  mods: [
    { stat: 'beam+railgun.breachPerSec', op: 'add', value: 8 },
    { stat: 'beam+railgun.breachMax', op: 'add', value: 40 },
    { stat: 'railgun.passLoss', op: 'add', value: 20 },
  ],
}, ['beam+railgun.breach'], 'Pierced enemies lose 20% more');

const railgun: PairDef = {
  id: 'beam+railgun', primary: 'beam', secondary: 'railgun',
  name: 'Piercing Beam',
  text: 'The beam pierces its target and burns the enemies behind it on the same line.',
  role: 'Line damage down a corridor; best where the path runs straight at the tower.',
  bullets: [],
  gateway: {
    text: 'The beam pierces the 2 enemies behind its target; they lose 60% of its damage',
    mods: [{ stat: 'railgun.passes', op: 'add', value: 1 }, { stat: 'railgun.passLoss', op: 'add', value: 30 }],
    grants: ['beam+railgun.pierce'],
  },
  stats: [
    { id: 'beam+railgun.breachPerSec', label: 'Drill build', unit: '%/s', base: 0, min: 0, max: 20, conditional: true },
    { id: 'beam+railgun.breachMax', label: 'Drill cap', unit: '%', base: 0, min: 0, max: 60, conditional: true },
  ],
  mechanics: [
    { id: 'beam+railgun.pierce', name: 'Piercing Beam',
      text: 'The beam also pierces the next {railgun.passes} enemies behind its target on the same line, each taking its damage less {railgun.passLoss}.',
      stats: ['railgun.passes', 'railgun.passLoss'] },
    { id: 'beam+railgun.breach', name: 'Core Drill',
      text: 'Each second at full focus drills the target: it takes +{beam+railgun.breachPerSec} damage from every source, up to +{beam+railgun.breachMax}, while the beam stays on it.',
      stats: ['beam+railgun.breachPerSec', 'beam+railgun.breachMax'] },
  ],
  nodes: [
    pairLane('beam+railgun', 'Piercing Beam', 'pierce', (r) => ({ text: `Pierced enemies lose ${5 * r}% less`, mods: [{ stat: 'railgun.passLoss', op: 'add', value: -5 * r }] })),
    ENDLESS,
    DRILL,
    bar(ENDLESS, 'longer-line', 'Longer Line', 'pierce', (r) => ({ text: `Pierces ${r} more ${r > 1 ? 'enemies' : 'enemy'}`, mods: [{ stat: 'railgun.passes', op: 'add', value: r }] })),
    bar(DRILL, 'deep-drill', 'Deep Drill', 'armor', (r) => ({ text: `Drill cap +${4 * r}%`, mods: [{ stat: 'beam+railgun.breachMax', op: 'add', value: 4 * r }] })),
  ],
};

/* ---------- beam+arc: Charged Beam ----------
 * The Arc adds chaining: current leaps from the beam's target to nearby enemies. The arcs are the Arc mastery's
 * jumps (arc.jumps, arc.jumpRange: 6 here, arc.jumpShare: 30% here) and Boosted Discharge (Overload Discharge until
 * 12 December 2026) is its discharge
 * (arc.discharge). Every tick also charges its enemy (arc.charge, x0.1 since a tick is a tenth of the damage).
 * CAP: an enemy is hit by at most one arc per tick; arcs never start new arcs. */
const OVERLOAD = synergy('beam+arc', 'overload-discharge', 'Boosted Discharge', 'shock', 1.5, 'One big enemy', {
  text: 'At full focus the target discharges 150% of the beam into 6 arcs; no steady arcs',
  mods: [{ stat: 'arc.jumps', op: 'add', value: 4 }],
}, ['beam+arc.discharge'], 'Focus drops to 50% after each discharge', ['beam+arc.ion']);
const WEB = synergy('beam+arc', 'ion-web', 'Ion Web', 'chain', 3.5, 'Crowds', {
  text: 'Every enemy the beam touches, spread and fan included, starts its own arcs',
  mods: [{ stat: 'arc.jumpShare', op: 'mul', value: 0.9 }],
}, ['beam+arc.web'], 'Arc damage -10%');

const arc: PairDef = {
  id: 'beam+arc', primary: 'beam', secondary: 'arc',
  name: 'Charged Beam',
  text: 'Current leaps from the beam\'s target to the enemies around it.',
  role: 'Spreads a focused beam into the crowd around its target.',
  bullets: [],
  gateway: {
    text: 'The target arcs to 2 enemies within 6 for 30% of the beam; each tick adds 1 charge',
    mods: [{ stat: 'arc.jumpShare', op: 'add', value: -20 }, { stat: 'arc.jumpRange', op: 'add', value: -2 }, { stat: 'arc.chargePerHit', op: 'mul', value: 0.1 }],
    grants: ['beam+arc.ion', 'arc.charge'],
  },
  stats: [
    // 75% until 12 December 2026 (a refill of 15 focus at 10 a second: 1.5 s between discharges); with focus +50% a
    // second to +150%, 50% keeps the 1.5 s (75 at 50 a second), so discharges come as often as before.
    { id: 'beam+arc.dischargeFocus', label: 'Focus left after a discharge', unit: '%', base: 50, min: 0, max: 100, conditional: true },
  ],
  mechanics: [
    { id: 'beam+arc.ion', name: 'Charged Beam',
      text: 'The beam\'s target arcs to {arc.jumps} nearby enemies within {arc.jumpRange}, each taking {arc.jumpShare} of the beam\'s damage.',
      stats: ['arc.jumps', 'arc.jumpRange', 'arc.jumpShare'] },
    { id: 'beam+arc.discharge', name: 'Boosted Discharge',
      text: 'When focus fills, the target discharges: it takes {arc.discharge} of the beam\'s damage per second (focus included), and {arc.jumps} jumps to the enemies around it each carry {arc.jumpShare} of that. Focus then falls to {beam+arc.dischargeFocus} of its cap.',
      stats: ['arc.jumps', 'arc.discharge', 'arc.jumpShare', 'beam+arc.dischargeFocus'] },
    { id: 'beam+arc.web', name: 'Ion Web',
      text: 'Every enemy the beam touches (spread, fan and pierce included) starts its own arcs.', stats: [] },
  ],
  nodes: [
    pairLane('beam+arc', 'Charged Beam', 'charge', (r) => ({ text: `Arc damage +${4 * r}%`, mods: [{ stat: 'arc.jumpShare', op: 'add', value: 4 * r }] })),
    OVERLOAD,
    WEB,
    bar(OVERLOAD, 'discharge-power', 'Discharge Power', 'shock', (r) => ({ text: `Discharge damage +${12 * r}%`, mods: [{ stat: 'arc.discharge', op: 'add', value: 12 * r }] })),
    bar(WEB, 'web-current', 'Web Current', 'chain', (r) => ({ text: `Arc damage +${5 * r}%`, mods: [{ stat: 'arc.jumpShare', op: 'add', value: 5 * r }] })),
  ],
};


/* ---------- beam+plasma: Plasma Beam (Plasma's lent field: plasma.lendShare, plasma.lendRadius, plasma.lendTime,
 * plasma.lendShield) ----------
 * concept/docs/next/PLASMA_PREVIEW.md section 4: "The enemy the beam burns drips plasma: a field travels with it and
 * hurts the enemies walking beside it." The gateway, the lane and both synergies carry the proposal's numbers: a
 * field rides on the beam's target at 25% of the beam's damage a second (the lent field: radius 2, half a tile; x2.5
 * against shields; plasma.lendShare 30 -> 25) and lies 1.5 s where the target dies; the lane +5% a step; Plasma
 * Trail drops a field every 0.5 s, each lying 2 s; Disruptor Beam keeps the shield down at full focus while the beam
 * holds the target. "The beam's damage" is its damage a second without focus, as Charged Beam and Piercing Beam
 * read it (a field's damage is set when it is laid).
 * DERIVED, NOT MEASURED (the proposal names no trade-off and no bar): Plasma Trail's trade-off, focus cap -25%, is
 * Seeker Swarm's and Endless Line's (this gun's crowd synergies); Disruptor Beam's, range -15%, is Overdrive Lens's
 * and Tireless Chase's (its one-big-enemy synergies). The bars: trail fields lie +0.2 s a step (a tenth of the
 * synergy's 2 s, as Kept Focus +5 on 75 and Sharp Seekers +8 on 40 lie near it; 3 s at most keeps a target's trail
 * within the fight's zones per tower); the shield stays down +0.4 s a step after the beam lets go (2 s full, Plasma's
 * own Disrupted). */
const PLASMA_TRAIL = synergy('beam+plasma', 'plasma-trail', 'Plasma Trail', 'radius', 1.5, 'Crowds', {
  text: 'The target drops a field behind it every 0.5 s, each lying 2 s',
  mods: [{ stat: 'beam.focusMax', op: 'mul', value: 0.75 }],
}, ['beam+plasma.trail'], 'Focus cap -25%');
const DISRUPTOR_BEAM = synergy('beam+plasma', 'disruptor-beam', 'Disruptor Beam', 'shield', 3.5, 'One big enemy', {
  text: 'At full focus the target\'s shield cannot come back while the beam holds it',
  mods: [{ stat: 'range', op: 'mul', value: 0.85 }],
}, ['beam+plasma.disruptor'], 'Range -15%');

const PLASMA_BEAM_PAIR: PairDef = {
  id: 'beam+plasma', primary: 'beam', secondary: 'plasma',
  name: 'Plasma Beam',
  text: 'The enemy the beam burns drips plasma: a field travels with it and hurts the enemies walking beside it.',
  role: 'Turns the beam\'s target into a torch that burns its escort.',
  bullets: [],
  gateway: {
    text: 'A field of radius 2 rides on the target: 25% of the beam a second; 1.5 s where it dies',
    mods: [{ stat: 'plasma.lendShare', op: 'add', value: -5 }],
    grants: ['beam+plasma.drip'],
  },
  stats: [
    { id: 'beam+plasma.trailEvery', label: 'Trail field every', unit: 's', digits: 1, base: 0.5, min: 0.1, lowerIsBetter: true, conditional: true },
    { id: 'beam+plasma.trailTime', label: 'Trail field duration', unit: 's', digits: 1, base: 2, min: 0, conditional: true },
    { id: 'beam+plasma.disrupt', label: 'Shield kept down after the beam', unit: 's', digits: 1, base: 0, min: 0, conditional: true },
  ],
  mechanics: [
    { id: 'beam+plasma.drip', name: 'Plasma Beam', text: 'A plasma field of radius {plasma.lendRadius} rides on the beam\'s target: every enemy in it takes {plasma.lendShare} of the beam\'s damage a second (without focus), {plasma.lendShield} against shields whatever the tower\'s own. Where the target dies the field lies {plasma.lendTime}.', stats: ['plasma.lendRadius', 'plasma.lendShare', 'plasma.lendShield', 'plasma.lendTime'] },
    { id: 'beam+plasma.trail', name: 'Plasma Trail', text: 'The beam\'s target drops a field like the one it carries every {beam+plasma.trailEvery}, each lying {beam+plasma.trailTime} where it fell.', stats: ['beam+plasma.trailEvery', 'beam+plasma.trailTime'] },
    { id: 'beam+plasma.disruptor', name: 'Disruptor Beam', text: 'At full focus the beam\'s target is Disrupted while the beam holds it: its shield cannot regrow, and it stays down {beam+plasma.disrupt} after the beam leaves it.', stats: ['beam+plasma.disrupt'] },
  ],
  nodes: [
    pairLane('beam+plasma', 'Plasma Beam', 'radius', (r) => ({ text: `Riding field +${5 * r}% of the beam`, mods: [{ stat: 'plasma.lendShare', op: 'add', value: 5 * r }] })),
    PLASMA_TRAIL,
    DISRUPTOR_BEAM,
    bar(PLASMA_TRAIL, 'long-trail', 'Long Trail', 'radius', (r) => ({ text: `Trail fields lie +${r2(0.2 * r)} s`, mods: [{ stat: 'beam+plasma.trailTime', op: 'add', value: r2(0.2 * r) }] })),
    bar(DISRUPTOR_BEAM, 'lingering-disruption', 'Lingering Disruption', 'shield', (r) => ({ text: `Shield down +${r2(0.4 * r)} s after the beam`, mods: [{ stat: 'beam+plasma.disrupt', op: 'add', value: r2(0.4 * r) }] })),
  ],
};

export const PAIRS: PairDef[] = [cannon, gunner, missile, railgun, arc, PLASMA_BEAM_PAIR];
