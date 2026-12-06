// audio.ts — synthesized sound effects (Web Audio API only, no files, no deps).
//
// Safe to import outside a browser (Node/Bun): nothing touches window/AudioContext
// until unlock().
//
// Signal chain:  layer voices -> per-sound gain -> master gain -> compressor -> destination
//
// Sounds are described declaratively in SOUNDS below as a list of "layers".
// A layer is either a tone (oscillator with a pitch sweep and optional lowpass)
// or a noise burst (shared white-noise buffer through a swept biquad filter).
// The arp()/chord()/rep()/bell() helpers expand patterns into layers.
//
// Age-specific sounds are named `<family>_<age>`, `bombard_hit_<age>`, `death_<age>`, etc.
// The game should normally pick them through src/audio-map.ts rather than by name.

// Age spellings used in sound names (src/audio-map.ts declares the public Age type).
type AllAges = 'stone' | 'bronze' | 'medieval' | 'industrial' | 'modern' | 'future';
type FromBronze = Exclude<AllAges, 'stone'>;
type FromMedieval = Exclude<FromBronze, 'bronze'>;
type FromIndustrial = Exclude<FromMedieval, 'medieval'>;

/** The original neon-era sounds (still supported). */
type ClassicSoundName =
  | 'pulse' | 'kill' | 'crit' | 'hit'
  | 'nova_fire' | 'nova_hit' | 'cryo' | 'tesla' | 'lance' | 'venom' | 'mint'
  | 'kill_big' | 'boss_spawn' | 'boss_die' | 'leak' | 'wave' | 'bonus' | 'gameover'
  | 'place' | 'upgrade' | 'evolve' | 'sell' | 'error' | 'ui' | 'levelup' | 'perk';

/** Sounds that differ by technology age. */
type AgeSoundName =
  | `shooter_${AllAges}` | `bombard_${AllAges}` | `bombard_hit_${AllAges}`
  | `snare_${AllAges}` | `treasury_${AllAges}`
  | `marksman_${FromBronze}` | `rally_${FromBronze}`
  | `plague_${FromMedieval}` | `plague_hit_${FromMedieval}`
  | `storm_${FromIndustrial}`
  | `death_${AllAges}` | `death_big_${AllAges}` | `boss_${AllAges}`
  | `advance_${FromBronze}`
  | 'hit_dry' | 'hit_energy'
  | 'ability' | 'ability_big' | 'tech_level' | 'world_age' | 'pick_ready'
  | 'proc' | 'proc_big'
  | 'mass_kill_small' | 'mass_kill_mid' | 'mass_kill_big' | `boss_die_${AllAges}` | 'epic_queued';

export type SoundName = ClassicSoundName | AgeSoundName;

export interface PlayOptions {
  vol?: number;
  pitch?: number;
}

const MASTER_VOL = 0.42;
const VOICE_CAP = 16;          // max simultaneously sounding LOW + MID sounds
const LOW_VOICES = 6;          // budget for frequent sounds (shots, small deaths, hits)
const MID_VOICES = 10;         // budget for tower and impact sounds
// HIGH (event) sounds ignore the cap and duck the LOW/MID "bed" so they stand out.
const DUCK_GAIN = 0.4;         // bed level while a long event sound plays
const DUCK_MIN_LEN = 0.3;      // events at least this long (s) duck the bed
// Several ability modules also play 'ability_big' for in-combat triggers (until they move to
// 'proc_big'), so it must not pump the mix; its 1.5 s gap limits the repeats.
// Mass kills are HIGH so the cap never drops them, but they are frequent enough that they
// must not pump the mix either.
const NO_DUCK: ReadonlySet<SoundName> = new Set<SoundName>(['ability_big', 'mass_kill_small', 'mass_kill_mid', 'mass_kill_big']);
const JITTER = 0.04;           // +/- random pitch variation for frequent sounds
const SILENT = 0.0001;         // exponential ramps cannot reach 0

// Priority: LOW = frequent/droppable, MID = normal, HIGH = never dropped by the voice cap.
const LOW = 0, MID = 1, HIGH = 2;
type Priority = typeof LOW | typeof MID | typeof HIGH;

// ---------- layer specs ----------
interface LayerTiming {
  a?: number;   // attack seconds
  at?: number;  // start delay seconds
  lin?: boolean; // linear (instead of exponential) frequency sweep
}
interface ToneExtra extends LayerTiming {
  lp?: number;  // lowpass cutoff Hz
  vib?: [number, number]; // vibrato: [rate Hz, depth Hz]
}
interface NoiseExtra extends LayerTiming {
  q?: number;   // filter Q
}
interface ToneLayer extends ToneExtra {
  k: 'tone';
  w: OscillatorType;
  f: [number, number]; // frequency from -> to
  d: number;           // duration seconds
  v: number;           // level
}
interface NoiseLayer extends NoiseExtra {
  k: 'noise';
  ft: BiquadFilterType;
  f: [number, number]; // filter frequency from -> to
  d: number;
  v: number;
}
type Layer = ToneLayer | NoiseLayer;

// Rate-limit groups: sounds sharing a group also respect a shared minimum gap,
// so e.g. six shooter forms on the board cannot together fire 6x as often.
type Group = 'shot' | 'death' | 'hit' | 'big' | 'boom' | 'mass';
const GROUP_GAP: Record<Group, number> = { shot: 30, death: 35, hit: 50, big: 90, boom: 100, mass: 250 };

interface SoundDef {
  prio: Priority;
  gap: number;     // minimum ms between plays of this name
  vol: number;     // overall level
  jit: boolean;    // random pitch jitter
  layers: Layer[];
  len: number;     // total length seconds (computed)
  grp?: Group;     // shared rate-limit group
}

const tone = (w: OscillatorType, f0: number, f1: number, d: number, v: number, extra: ToneExtra = {}): ToneLayer =>
  ({ k: 'tone', w, f: [f0, f1], d, v, ...extra });
const noise = (ft: BiquadFilterType, f0: number, f1: number, d: number, v: number, extra: NoiseExtra = {}): NoiseLayer =>
  ({ k: 'noise', ft, f: [f0, f1], d, v, ...extra });
// Sequential notes (arpeggio), each a short tone `step` seconds after the previous.
const arp = (w: OscillatorType, notes: number[], step: number, d: number, v: number, extra: ToneExtra = {}): ToneLayer[] =>
  notes.map((n, i) => tone(w, n, n, d, v, { ...extra, at: (extra.at ?? 0) + i * step }));
// Simultaneous notes.
const chord = (w: OscillatorType, notes: number[], d: number, v: number, extra: ToneExtra = {}): ToneLayer[] =>
  arp(w, notes, 0, d, v, extra);

// Repeat a pattern n times, `step` seconds apart (drum hits, gun bursts, bubbles).
const rep = (n: number, step: number, f: (i: number) => Layer[], start = 0): Layer[] => {
  const out: Layer[] = [];
  for (let i = 0; i < n; i++) {
    for (const l of f(i)) out.push({ ...l, at: start + (l.at ?? 0) + i * step });
  }
  return out;
};
// Struck metal: inharmonic sine partials, higher ones quieter and shorter.
const bell = (f: number, d: number, v: number, extra: ToneExtra = {},
  ratios: number[] = [1, 2, 2.4, 3, 4.2]): ToneLayer[] =>
  ratios.map((r, i) => tone('sine', f * r, f * r, d / (1 + i * 0.6), v / (1 + i * 0.9), { a: 0.002, ...extra }));

// Low thump that still reads on a phone speaker (which gives little below ~300 Hz):
// a sine body plus a lowpassed square whose odd harmonics carry the pitch into the
// 300-1000 Hz range (the ear fills in the missing fundamental).
const thump = (f0: number, f1: number, d: number, v: number, extra: ToneExtra = {}): ToneLayer[] => [
  tone('sine', f0, f1, d, v * 0.25, extra),
  tone('square', f0, f1, d * 0.8, v * 0.3, { ...extra, lp: 1200 }),
  tone('triangle', f0 * 2, f1 * 2, d * 0.7, v * 0.35, extra),
  tone('triangle', f0 * 3, f1 * 3, d * 0.6, v * 0.25, extra),
];

const snd = (prio: Priority, gap: number, vol: number, jit: boolean, layers: Layer[], grp?: Group): SoundDef => ({
  prio, gap, vol, jit, layers, grp,
  len: layers.reduce((m, l) => Math.max(m, (l.at ?? 0) + l.d), 0),
});

// Template for "tower advances to <age>": a weighty thump plus a rising fanfare
// whose register and timbre climb with the age.
const advance = (w: OscillatorType, notes: number[], extra: ToneExtra = {}): Layer[] => [
  ...thump(150, 75, 0.14, 0.8, { a: 0.003 }),
  ...arp(w, notes.slice(0, -1), 0.07, 0.16, 0.6, { a: 0.004, ...extra }),
  ...chord(w, [notes[notes.length - 1], notes[notes.length - 1] * 1.5], 0.24, 0.5,
    { a: 0.01, ...extra, at: (notes.length - 1) * 0.07 }),
];

// Template for an age boss dying: a heavy blast, a long falling sweep and a noise tail,
// plus `extra` layers that give each age its material. Rooted at `base` Hz.
const bossDeath = (base: number, extra: Layer[]): Layer[] => [
  ...thump(base, base / 3, 0.6, 1, { a: 0.003 }),
  noise('lowpass', 5000, 500, 1.1, 0.9, { a: 0.003 }),
  noise('bandpass', 1500, 400, 0.5, 0.5, { q: 0.8, at: 0.05 }),
  tone('sawtooth', base * 10, base, 1.1, 0.35, { lp: 2500, at: 0.05 }),
  ...extra,
];

// Template for many enemies dying in one step: a cluster of pops over a crunch, sweeping down.
const massKill = (pops: number, len: number, v: number): Layer[] => [
  noise('bandpass', 3000, 700, len, v, { q: 0.9, a: 0.004 }),
  ...rep(pops, len / (pops + 2), (i) => [tone('sine', 1100 - i * 60, 380 - i * 15, 0.04, 0.5, { a: 0.002 })]),
  tone('triangle', 1400, 350, len, 0.35, { a: 0.004 }),
];

// ---------- sound table ----------
//                         prio  gap  vol   jitter
const SOUNDS: Record<SoundName, SoundDef> = {
  // --- high-frequency (quiet, tiny, rate-limited, droppable) ---
  pulse: snd(LOW, 50, 0.191, true, [
    tone('triangle', 1900, 750, 0.04, 1, { a: 0.002 }),
  ], 'shot'),
  kill: snd(LOW, 55, 0.197, true, [
    tone('sine', 950, 280, 0.05, 1, { a: 0.002 }),
    noise('highpass', 2500, 2500, 0.03, 0.35),
  ], 'death'),
  crit: snd(LOW, 90, 0.132, true, [
    tone('sine', 2400, 2250, 0.08, 1, { a: 0.002 }),
    tone('triangle', 3600, 3500, 0.05, 0.3, { a: 0.002 }),
  ]),
  hit: snd(LOW, 80, 0.295, true, [
    noise('bandpass', 3200, 2600, 0.025, 1, { q: 1.2 }),
  ], 'hit'),

  // --- towers ---
  nova_fire: snd(MID, 80, 0.792, true, [
    ...thump(170, 80, 0.18, 1, { a: 0.004 }),
    noise('lowpass', 900, 500, 0.12, 0.4),
  ]),
  nova_hit: snd(MID, 150, 0.575, true, [
    ...thump(130, 40, 0.3, 1, { a: 0.003 }),
    noise('lowpass', 2600, 500, 0.3, 0.8),
  ], 'boom'),
  cryo: snd(MID, 120, 0.193, true, [
    noise('bandpass', 5500, 9000, 0.25, 0.9, { q: 4, a: 0.03 }),
    tone('sine', 1800, 2200, 0.2, 0.3, { a: 0.02 }),
    tone('sine', 2700, 3300, 0.2, 0.1, { a: 0.02, at: 0.03 }),
  ]),
  tesla: snd(MID, 70, 0.532, true, [
    noise('bandpass', 3500, 5000, 0.12, 1, { q: 2.5 }),
    tone('sawtooth', 90, 150, 0.1, 0.45, { lp: 2500, lin: true }),
    tone('square', 1300, 600, 0.05, 0.12, { lp: 3000, at: 0.03 }),
  ]),
  lance: snd(MID, 90, 0.157, true, [
    noise('highpass', 3000, 3000, 0.04, 0.6),
    tone('sawtooth', 2400, 120, 0.25, 0.7, { lp: 3500, a: 0.003 }),
    tone('sine', 1200, 180, 0.2, 0.6, { a: 0.003 }),
  ]),
  venom: snd(MID, 70, 0.266, true, [
    tone('sine', 520, 170, 0.09, 1, { a: 0.004 }),
    noise('bandpass', 1300, 600, 0.07, 0.6, { q: 3 }),
  ]),
  mint: snd(MID, 100, 0.119, false, [
    ...arp('sine', [1568, 2093], 0.07, 0.15, 1),
    ...arp('triangle', [3136, 4186], 0.07, 0.08, 0.15),
  ]),

  // --- enemy / game events ---
  kill_big: snd(MID, 120, 0.577, true, [
    noise('lowpass', 3200, 500, 0.18, 1),
    tone('square', 190, 55, 0.14, 0.5, { lp: 1200 }),
  ], 'big'),
  boss_spawn: snd(HIGH, 400, 1.002, false, [
    tone('sawtooth', 55, 49, 0.9, 0.5, { lp: 1000, a: 0.15 }),
    tone('sawtooth', 110, 98, 0.9, 0.6, { lp: 1400, a: 0.15 }),
    tone('sawtooth', 82.8, 73.5, 0.9, 0.7, { lp: 1000, a: 0.2 }),
    noise('lowpass', 440, 240, 0.9, 0.27, { a: 0.3 }),
  ]),
  boss_die: snd(HIGH, 300, 1.5, false, [
    noise('lowpass', 4000, 500, 0.9, 1),
    ...thump(150, 30, 0.6, 1, { a: 0.003 }),
    tone('sawtooth', 900, 60, 0.9, 0.3, { lp: 2000 }),
  ]),
  leak: snd(HIGH, 400, 0.392, false, [
    tone('square', 880, 880, 0.08, 0.6, { lp: 2500 }),
    tone('square', 660, 660, 0.1, 0.6, { lp: 2500, at: 0.1 }),
  ]),
  wave: snd(HIGH, 300, 0.6, false, [
    noise('bandpass', 400, 2400, 0.4, 0.8, { q: 1.5, a: 0.25 }),
    tone('sawtooth', 220, 330, 0.35, 0.35, { lp: 1500, a: 0.05 }),
  ]),
  bonus: snd(HIGH, 150, 0.298, false, [
    ...arp('triangle', [1046, 1318, 1568, 2093], 0.045, 0.12, 1),
  ]),
  gameover: snd(HIGH, 1000, 0.564, false, [
    ...arp('triangle', [523, 415, 349, 262], 0.25, 0.45, 0.8),
    tone('sawtooth', 262, 65, 1.0, 0.35, { lp: 1800, at: 0.2, a: 0.05 }),
  ]),

  // --- player actions ---
  place: snd(HIGH, 60, 1.5, false, [
    ...thump(260, 120, 0.12, 1, { a: 0.003 }),
    noise('lowpass', 1200, 500, 0.06, 0.45),
  ]),
  upgrade: snd(HIGH, 60, 0.59, false, [
    tone('triangle', 600, 1200, 0.12, 1, { a: 0.005 }),
  ]),
  evolve: snd(HIGH, 150, 0.32, false, [
    ...arp('square', [523, 659, 784, 1046], 0.07, 0.18, 0.5, { lp: 3000 }),
    tone('triangle', 2093, 2093, 0.17, 0.8, { at: 0.28 }),
    tone('triangle', 1046, 1046, 0.17, 0.6, { at: 0.28 }),
  ]),
  sell: snd(HIGH, 80, 0.236, false, [
    ...arp('sine', [1318, 988], 0.06, 0.14, 1),
    tone('triangle', 2637, 2637, 0.05, 0.3),
  ]),
  error: snd(HIGH, 120, 0.726, false, [
    tone('square', 233, 233, 0.16, 0.6, { lp: 1400 }),
    tone('square', 247, 247, 0.16, 0.6, { lp: 1400 }),
  ]),
  ui: snd(HIGH, 40, 0.356, false, [
    tone('sine', 1200, 900, 0.03, 1, { a: 0.002 }),
  ]),
  levelup: snd(HIGH, 300, 0.38, false, [
    ...arp('triangle', [523, 659, 784, 1046, 1318], 0.07, 0.2, 1),
  ]),
  perk: snd(HIGH, 150, 0.417, false, [
    ...chord('sine', [523, 659, 784], 0.35, 0.6, { a: 0.01 }),
    tone('triangle', 1046, 1046, 0.3, 0.25, { a: 0.01, at: 0.04 }),
  ]),

  // =====================================================================
  // Age sounds. Early ages: dry and physical (wood, string, stone).
  // Industrial/modern: mechanical. Future: electronic.
  // =====================================================================

  // --- shooter: fast single target (frequent: tiny, quiet, droppable) ---
  shooter_stone: snd(LOW, 60, 0.192, true, [          // sling: whirl + release
    noise('bandpass', 600, 1400, 0.06, 1, { q: 2, a: 0.03 }),
    tone('sine', 300, 180, 0.03, 0.4, { at: 0.05 }),
  ], 'shot'),
  shooter_bronze: snd(LOW, 55, 0.221, true, [         // bow: string twang
    tone('triangle', 330, 260, 0.07, 1, { a: 0.002, lp: 2400 }),
    noise('highpass', 4000, 4000, 0.02, 0.3),
  ], 'shot'),
  shooter_medieval: snd(LOW, 55, 0.388, true, [       // repeating crossbow: click + thwack
    noise('bandpass', 2500, 2500, 0.015, 0.8, { q: 3 }),
    tone('square', 220, 150, 0.05, 0.6, { a: 0.001, lp: 1200 }),
  ], 'shot'),
  shooter_industrial: snd(LOW, 60, 0.231, true, [     // gatling: three quick cranked shots
    ...rep(3, 0.025, () => [
      noise('bandpass', 1800, 1800, 0.02, 1, { q: 1.5, a: 0.001 }),
      tone('square', 120, 70, 0.02, 0.3, { a: 0.001, lp: 1800 }),
    ]),
  ], 'shot'),
  shooter_modern: snd(LOW, 60, 0.16, true, [         // machine gun: two-round burst
    ...rep(2, 0.035, () => [
      noise('lowpass', 3500, 1200, 0.03, 1, { a: 0.001 }),
      ...thump(140, 60, 0.03, 0.6, { a: 0.001 }),
    ]),
  ], 'shot'),
  shooter_future: snd(LOW, 50, 0.144, true, [          // pulse laser
    tone('sine', 2200, 900, 0.045, 1, { a: 0.002 }),
    tone('triangle', 3300, 1400, 0.035, 0.3, { a: 0.002 }),
  ], 'shot'),

  // --- bombard: area damage, launch ---
  bombard_stone: snd(MID, 90, 0.788, true, [           // thrown rock: lever whoosh + knock
    noise('bandpass', 500, 900, 0.15, 0.7, { q: 1.5, a: 0.05 }),
    ...thump(120, 90, 0.06, 0.5, { a: 0.003 }),
  ]),
  bombard_bronze: snd(MID, 90, 1.104, true, [         // catapult: arm thunk
    ...thump(140, 80, 0.12, 1, { a: 0.003 }),
    noise('lowpass', 900, 500, 0.08, 0.5),
    tone('triangle', 300, 260, 0.05, 0.3, { lp: 1800 }),
  ]),
  bombard_medieval: snd(MID, 100, 0.391, true, [      // trebuchet: creak, swing, release
    tone('sawtooth', 70, 90, 0.15, 0.4, { lp: 1000, a: 0.02, lin: true }),
    ...thump(90, 50, 0.12, 0.7, { at: 0.05 }),
    noise('bandpass', 300, 1200, 0.25, 0.6, { q: 1.2, a: 0.12, at: 0.08 }),
  ]),
  bombard_industrial: snd(MID, 90, 0.404, true, [      // field cannon: boom
    ...thump(140, 45, 0.25, 1, { a: 0.002 }),
    noise('lowpass', 3000, 500, 0.25, 0.9),
  ]),
  bombard_modern: snd(MID, 100, 0.387, true, [        // howitzer: crack + deep boom
    noise('highpass', 2500, 2500, 0.03, 0.6),
    ...thump(110, 35, 0.35, 1, { a: 0.002 }),
    noise('lowpass', 2000, 500, 0.35, 0.9),
  ]),
  bombard_future: snd(MID, 180, 0.216, true, [        // heavy beam cannon: charge, then beam
    tone('sawtooth', 200, 900, 0.1, 0.4, { lp: 2500, a: 0.08 }),
    ...thump(150, 90, 0.2, 0.8, { at: 0.08 }),
    noise('bandpass', 1500, 1500, 0.14, 0.4, { q: 1, at: 0.08 }),
    tone('sawtooth', 240, 200, 0.16, 0.45, { lp: 2200, at: 0.08, vib: [30, 10] }), // the beam's hum
  ]),

  // --- bombard impacts: stone thud -> explosions ---
  bombard_hit_stone: snd(MID, 150, 1.5, true, [
    ...thump(130, 70, 0.14, 1, { a: 0.003 }),
    noise('lowpass', 1400, 600, 0.1, 0.6),
  ], 'boom'),
  bombard_hit_bronze: snd(MID, 150, 1.305, true, [
    ...thump(120, 60, 0.16, 1, { a: 0.003 }),
    noise('lowpass', 1200, 500, 0.2, 0.7),
    noise('bandpass', 2000, 1500, 0.05, 0.3, { q: 2, at: 0.06 }),
  ], 'boom'),
  bombard_hit_medieval: snd(MID, 150, 0.788, true, [
    ...thump(80, 40, 0.2, 1, { a: 0.003 }),
    noise('lowpass', 1800, 500, 0.3, 0.8),
  ], 'boom'),
  bombard_hit_industrial: snd(MID, 150, 0.488, true, [
    ...thump(120, 38, 0.3, 1, { a: 0.003 }),
    noise('lowpass', 3000, 500, 0.35, 0.9),
  ], 'boom'),
  bombard_hit_modern: snd(MID, 150, 0.343, true, [
    noise('highpass', 3000, 3000, 0.03, 0.5),
    ...thump(100, 32, 0.4, 1, { a: 0.003 }),
    noise('lowpass', 3500, 500, 0.45, 1),
  ], 'boom'),
  bombard_hit_future: snd(MID, 150, 0.331, true, [
    tone('sine', 300, 40, 0.35, 1, { a: 0.003 }),
    noise('bandpass', 3000, 300, 0.4, 0.8, { q: 0.8 }),
    tone('triangle', 1800, 600, 0.15, 0.2),
  ], 'boom'),

  // --- snare: slows an area ---
  snare_stone: snd(MID, 120, 0.157, true, [           // tar pit: gloop
    ...thump(240, 130, 0.12, 1, { a: 0.01 }),
    tone('sine', 360, 200, 0.08, 0.6, { at: 0.1 }),
    noise('lowpass', 500, 500, 0.15, 0.3),
  ]),
  snare_bronze: snd(MID, 120, 0.262, true, [          // thrown net: whoosh + weights
    noise('bandpass', 800, 1600, 0.18, 0.9, { q: 1.5, a: 0.06 }),
    ...rep(3, 0.04, () => [tone('triangle', 400, 350, 0.02, 0.2, { lp: 1200 })], 0.12),
  ]),
  snare_medieval: snd(MID, 120, 0.252, true, [        // caltrops: metal scatter
    ...rep(4, 0.03, (i) => [
      tone('triangle', 1500 + i * 230, 1400 + i * 200, 0.035, 0.35, { a: 0.001 }),
      noise('bandpass', 2200 + i * 300, 2200 + i * 300, 0.03, 0.5, { q: 3 }),
    ]),
  ]),
  snare_industrial: snd(MID, 120, 0.203, true, [       // barbed wire: winch ratchet + wire hum
    ...rep(3, 0.03, () => [noise('bandpass', 2500, 2500, 0.015, 0.8, { q: 4, a: 0.001 })]),
    tone('triangle', 900, 850, 0.12, 0.3, { at: 0.1, vib: [30, 8] }),
  ]),
  snare_modern: snd(MID, 120, 0.267, true, [           // nitrogen spray: cold hiss
    noise('bandpass', 3000, 4000, 0.16, 1, { q: 0.7, a: 0.02 }),
    noise('bandpass', 1200, 1200, 0.14, 0.4, { q: 1 }),
  ]),
  snare_future: snd(MID, 120, 0.114, true, [           // stasis field: warbling hum
    tone('sine', 600, 420, 0.16, 0.6, { a: 0.03, vib: [9, 20] }),
    tone('sine', 900, 630, 0.16, 0.3, { a: 0.03, vib: [7, 25] }),
    noise('bandpass', 2400, 2400, 0.14, 0.3, { q: 4, a: 0.05 }),
  ]),

  // --- treasury payouts ---
  treasury_stone: snd(MID, 100, 0.295, false, [       // forage basket: rustle + wood tocks
    noise('bandpass', 1800, 1200, 0.1, 0.6, { q: 1, a: 0.02 }),
    tone('triangle', 660, 660, 0.08, 0.6, { at: 0.05 }),
    tone('triangle', 880, 880, 0.1, 0.5, { at: 0.11 }),
  ]),
  treasury_bronze: snd(MID, 100, 0.242, false, [      // traders' coins
    ...bell(1320, 0.1, 0.7, {}, [1, 2.76]),
    ...bell(1660, 0.1, 0.6, { at: 0.06 }, [1, 2.76]),
    noise('bandpass', 4000, 4000, 0.03, 0.3, { q: 1 }),
  ]),
  treasury_medieval: snd(MID, 100, 0.139, false, [    // coin press: thunk, then coins
    ...thump(160, 80, 0.08, 0.7, { a: 0.002 }),
    ...arp('sine', [1760, 2349], 0.07, 0.12, 0.7, { at: 0.08 }),
  ]),
  treasury_industrial: snd(MID, 150, 0.254, false, [   // factory whistle and coins
    noise('bandpass', 1100, 1100, 0.3, 0.8, { q: 18, a: 0.03 }),
    tone('sine', 1100, 1100, 0.3, 0.25, { a: 0.03 }),
    ...arp('triangle', [1397, 1760], 0.06, 0.1, 0.5, { at: 0.28 }),
  ]),
  treasury_modern: snd(MID, 100, 0.128, false, [      // cash register: keys, ding, drawer
    ...rep(2, 0.03, () => [tone('square', 900, 900, 0.015, 0.2, { lp: 2000, a: 0.001 })]),
    ...bell(1760, 0.25, 0.7, { at: 0.06 }, [1, 2.76, 5.4]),
    noise('lowpass', 1500, 1500, 0.08, 0.5, { at: 0.12 }),
  ]),
  treasury_future: snd(MID, 100, 0.14, false, [       // synthetic chime
    ...arp('sine', [1175, 1568, 2349], 0.05, 0.2, 0.6, { a: 0.004 }),
    ...arp('triangle', [587, 784, 1175], 0.05, 0.15, 0.3, { a: 0.004 }),
  ]),

  // --- marksman: long-range pierce ---
  marksman_bronze: snd(MID, 90, 0.423, true, [        // ballista: heavy twang + bolt
    tone('sawtooth', 165, 130, 0.15, 0.8, { a: 0.002, lp: 1600 }),
    tone('square', 165, 130, 0.08, 0.25, { a: 0.002, lp: 1400 }),
    noise('bandpass', 1200, 600, 0.15, 0.4, { q: 1.2, at: 0.03 }),
  ]),
  marksman_medieval: snd(MID, 90, 0.387, true, [      // arbalest: latch click + snap
    noise('bandpass', 3000, 3000, 0.01, 0.8, { q: 4, a: 0.001 }),
    tone('square', 260, 160, 0.1, 0.7, { lp: 1500, at: 0.01, a: 0.001 }),
    noise('highpass', 3000, 3000, 0.05, 0.3, { at: 0.01 }),
  ]),
  marksman_industrial: snd(MID, 90, 0.46, true, [    // rifle shot: crack + short echo
    noise('highpass', 2000, 1500, 0.04, 1, { a: 0.001 }),
    ...thump(200, 90, 0.08, 0.5, { a: 0.001 }),
    noise('lowpass', 2500, 500, 0.25, 0.4, { at: 0.02 }),
  ]),
  marksman_modern: snd(MID, 100, 0.369, true, [        // heavy sniper: boom + long tail
    noise('highpass', 1500, 1500, 0.05, 1, { a: 0.001 }),
    ...thump(120, 40, 0.25, 1, { a: 0.001 }),
    noise('lowpass', 1500, 500, 0.5, 0.5, { at: 0.03 }),
  ]),
  marksman_future: snd(MID, 150, 0.135, true, [       // rail shot: charge whine, snap, sweep
    tone('sine', 500, 1800, 0.06, 0.4, { a: 0.05 }),
    noise('bandpass', 3000, 3000, 0.04, 0.7, { q: 0.8, at: 0.06 }),
    tone('sawtooth', 2000, 160, 0.14, 0.6, { lp: 3000, at: 0.06, a: 0.002 }),
  ]),

  // --- rally: boosts nearby towers ---
  rally_bronze: snd(MID, 200, 0.273, false, [         // war drums: two beats
    ...rep(2, 0.14, () => [
      ...thump(140, 80, 0.18, 1, { a: 0.003 }),
      noise('lowpass', 900, 600, 0.06, 0.4),
    ]),
  ]),
  rally_medieval: snd(MID, 300, 0.086, false, [       // bell
    ...bell(660, 0.7, 1),
  ]),
  rally_industrial: snd(MID, 300, 0.291, false, [     // steam whistle, then telegraph clicks
    noise('bandpass', 900, 900, 0.25, 0.8, { q: 20, a: 0.03 }),
    tone('sine', 900, 900, 0.25, 0.3, { a: 0.03 }),
    ...rep(3, 0.06, () => [tone('square', 1000, 1000, 0.04, 0.3, { lp: 2500, a: 0.002 })], 0.28),
  ]),
  rally_modern: snd(MID, 300, 0.116, false, [         // radar ping
    tone('sine', 1400, 1380, 0.5, 1, { a: 0.002 }),
    tone('sine', 2800, 2800, 0.15, 0.2, { a: 0.002 }),
  ]),
  rally_future: snd(MID, 200, 0.166, false, [          // uplink chirp
    tone('sine', 900, 1900, 0.08, 0.8, { a: 0.004 }),
    tone('sine', 1300, 2400, 0.08, 0.6, { a: 0.004, at: 0.09 }),
    tone('triangle', 1900, 1900, 0.1, 0.3, { at: 0.18 }),
  ]),

  // --- plague: poison pools (launch, then hit/splash) ---
  plague_medieval: snd(MID, 120, 0.107, true, [       // bubbling cauldron
    ...rep(4, 0.05, (i) => [tone('sine', 300 + i * 60, 600 + i * 80, 0.04, 0.7, { a: 0.004 })]),
    noise('lowpass', 800, 800, 0.2, 0.25),
  ]),
  plague_industrial: snd(MID, 100, 0.405, true, [     // chemical launcher: tube pop
    tone('sine', 420, 180, 0.07, 1, { a: 0.002 }),
    noise('bandpass', 1500, 700, 0.08, 0.4, { q: 2 }),
  ]),
  plague_modern: snd(MID, 120, 0.243, true, [          // sprayer: pump + hiss
    noise('bandpass', 3000, 2000, 0.22, 1, { q: 0.8, a: 0.02 }),
    tone('sawtooth', 120, 120, 0.2, 0.2, { lp: 1000 }),
  ]),
  plague_future: snd(MID, 180, 0.308, true, [         // nanite buzz
    tone('sawtooth', 180, 220, 0.16, 0.5, { lp: 1800, a: 0.03, vib: [40, 15] }),
    tone('square', 361, 361, 0.16, 0.2, { lp: 1200, vib: [33, 20] }),
    noise('bandpass', 4000, 4000, 0.12, 0.15, { q: 1 }),
  ]),
  plague_hit_medieval: snd(MID, 120, 0.436, true, [   // splash
    noise('bandpass', 1200, 400, 0.15, 1, { q: 1, a: 0.003 }),
    tone('sine', 400, 150, 0.08, 0.5),
  ]),
  plague_hit_industrial: snd(MID, 120, 0.645, true, [  // vial shatters + splash
    ...rep(3, 0.02, (i) => [noise('bandpass', 2800 - i * 300, 2600 - i * 300, 0.03, 0.6, { q: 4 })]),
    noise('bandpass', 1500, 500, 0.15, 0.7, { q: 1 }),
  ]),
  plague_hit_modern: snd(MID, 180, 0.384, true, [      // hissing pool
    noise('bandpass', 2500, 1800, 0.16, 0.6, { q: 0.8, a: 0.02 }),
    noise('bandpass', 900, 900, 0.1, 0.5, { q: 1 }),
  ]),
  plague_hit_future: snd(MID, 180, 0.288, true, [     // nanite cloud settles
    tone('sawtooth', 240, 240, 0.2, 0.4, { lp: 1500, a: 0.03, vib: [45, 20] }),
    noise('bandpass', 4000, 4000, 0.2, 0.3, { q: 2 }),
  ]),

  // --- storm: chain lightning ---
  storm_industrial: snd(MID, 70, 0.691, true, [       // tesla zap with mains hum
    noise('bandpass', 3500, 5000, 0.12, 1, { q: 2.5 }),
    tone('sawtooth', 90, 150, 0.1, 0.45, { lp: 2500, lin: true }),
    tone('sawtooth', 100, 100, 0.12, 0.3, { lp: 1200 }),
  ]),
  storm_modern: snd(MID, 70, 0.502, true, [           // arc discharge: capacitor thump + arc
    ...thump(80, 50, 0.08, 0.7, { a: 0.002 }),
    noise('bandpass', 2500, 2500, 0.15, 0.9, { q: 1.5, at: 0.01 }),
    tone('sawtooth', 120, 120, 0.14, 0.3, { lp: 3000, at: 0.01, vib: [60, 30] }),
  ]),
  storm_future: snd(MID, 70, 0.423, true, [           // crystal lightning: glassy zap
    noise('bandpass', 3500, 3500, 0.1, 0.7, { q: 1 }),
    tone('sine', 2200, 1100, 0.12, 0.35, { a: 0.002 }),
    tone('triangle', 3000, 1600, 0.1, 0.12, { a: 0.002 }),
    tone('sawtooth', 200, 120, 0.1, 0.3, { lp: 2500 }),
  ]),

  // --- impacts for single-target shots (frequent) ---
  hit_dry: snd(LOW, 80, 0.3, true, [                // stone/arrow/bolt: soft thock
    noise('bandpass', 1500, 1000, 0.03, 1, { q: 1.5 }),
    tone('sine', 300, 200, 0.02, 0.4, { a: 0.001 }),
  ], 'hit'),
  hit_energy: snd(LOW, 80, 0.147, true, [             // laser: tiny sizzle
    tone('sine', 2000, 1200, 0.03, 0.6, { a: 0.001 }),
    noise('highpass', 5000, 5000, 0.02, 0.4),
  ], 'hit'),

  // --- enemy deaths: foot soldiers (frequent) ---
  death_stone: snd(LOW, 55, 0.287, true, [
    tone('sine', 400, 150, 0.05, 1, { a: 0.002 }),
    noise('lowpass', 1500, 1500, 0.03, 0.3),
  ], 'death'),
  death_bronze: snd(LOW, 55, 0.242, true, [
    tone('triangle', 650, 240, 0.05, 1, { a: 0.002 }),      // a slap of hide and wood
    noise('bandpass', 1400, 900, 0.03, 0.5, { q: 2 }),
  ], 'death'),
  death_medieval: snd(LOW, 55, 0.21, true, [         // pop with a little armour clink
    tone('triangle', 1400, 900, 0.03, 0.7, { a: 0.001 }),
    noise('bandpass', 3200, 3200, 0.02, 0.4, { q: 4 }),
    tone('sine', 600, 200, 0.05, 1, { a: 0.002 }),
  ], 'death'),
  death_industrial: snd(LOW, 55, 0.235, true, [
    tone('square', 700, 250, 0.05, 0.7, { lp: 1500, a: 0.002 }),
    noise('highpass', 3000, 3000, 0.03, 0.3),
  ], 'death'),
  death_modern: snd(LOW, 55, 0.268, true, [
    tone('sine', 1000, 350, 0.04, 0.8, { a: 0.002 }),       // sharper crack than industrial
    noise('bandpass', 3000, 2000, 0.03, 0.7, { q: 0.8 }),
  ], 'death'),
  death_future: snd(LOW, 55, 0.234, true, [
    tone('sine', 1600, 400, 0.05, 0.8, { a: 0.002 }),
    tone('triangle', 2400, 800, 0.04, 0.3, { a: 0.002 }),
  ], 'death'),

  // --- enemy deaths: large units and vehicles ---
  death_big_stone: snd(MID, 120, 0.748, true, [
    ...thump(200, 80, 0.2, 1, { a: 0.003 }),
    noise('lowpass', 900, 500, 0.2, 0.7),
  ], 'big'),
  death_big_bronze: snd(MID, 120, 0.68, true, [
    ...thump(180, 70, 0.2, 1, { a: 0.003 }),
    noise('lowpass', 1400, 500, 0.2, 0.8),
    tone('triangle', 300, 200, 0.06, 0.3, { lp: 1800 }),
    noise('bandpass', 1600, 1200, 0.05, 0.5, { q: 2, at: 0.02 }),  // splintering wood
  ], 'big'),
  death_big_medieval: snd(MID, 120, 0.532, true, [      // crash + armour clatter
    ...thump(130, 45, 0.2, 0.8, { a: 0.003 }),
    noise('lowpass', 2500, 500, 0.22, 0.9),
    ...rep(3, 0.03, (i) => [tone('triangle', 2000 + i * 350, 1900 + i * 350, 0.05, 0.25, { a: 0.001 })]),
  ], 'big'),
  death_big_industrial: snd(MID, 120, 0.428, true, [   // iron crunch with ring
    noise('lowpass', 3000, 500, 0.25, 1),
    tone('square', 190, 55, 0.18, 0.5, { lp: 1200 }),
    tone('triangle', 1800, 1700, 0.15, 0.15),
  ], 'big'),
  death_big_modern: snd(MID, 120, 0.391, true, [       // vehicle explosion
    noise('highpass', 2500, 2500, 0.03, 0.5),
    ...thump(120, 35, 0.28, 1, { a: 0.003 }),
    noise('lowpass', 3500, 500, 0.3, 1),
  ], 'big'),
  death_big_future: snd(MID, 120, 0.305, true, [        // energy burst
    tone('sine', 400, 60, 0.25, 0.8, { a: 0.003 }),
    noise('bandpass', 2500, 400, 0.3, 0.8, { q: 0.8 }),
    tone('triangle', 2000, 500, 0.2, 0.2),
  ], 'big'),

  // --- age boss spawns ---
  boss_stone: snd(HIGH, 400, 1.408, false, [          // mammoth: rising-falling bellow, heavy steps
    tone('sawtooth', 70, 110, 0.5, 0.8, { lp: 1400, a: 0.1 }),
    tone('sawtooth', 110, 60, 0.5, 0.8, { lp: 1200, at: 0.45 }),
    noise('lowpass', 300, 300, 1.0, 0.3, { a: 0.3 }),
    ...rep(3, 0.3, () => [...thump(60, 35, 0.2, 0.7, { a: 0.003 })]),
  ]),
  boss_bronze: snd(HIGH, 400, 1.065, false, [         // war elephant: war horn fifth + drums
    tone('sawtooth', 98, 98, 0.8, 0.7, { lp: 1800, a: 0.15 }),
    tone('sawtooth', 147, 147, 0.8, 0.45, { lp: 1800, a: 0.2 }),
    ...rep(4, 0.2, () => [...thump(100, 50, 0.15, 0.7, { a: 0.003 })]),
  ]),
  boss_medieval: snd(HIGH, 400, 1.5, false, [       // siege tower: timber groan, wheel clanks
    tone('sawtooth', 60, 75, 0.9, 0.6, { lp: 1000, a: 0.2, lin: true }),
    ...rep(4, 0.22, () => [
      tone('triangle', 400, 350, 0.08, 0.3, { lp: 1200 }),
      noise('bandpass', 1500, 1500, 0.05, 0.3, { q: 3 }),
    ]),
    noise('lowpass', 400, 400, 1.0, 0.24, { a: 0.3 }),
  ]),
  boss_industrial: snd(HIGH, 400, 0.644, false, [     // ironclad locomotive: chuffs + chord whistle
    ...rep(4, 0.18, () => [noise('bandpass', 600, 300, 0.14, 0.8, { q: 1, a: 0.01 })]),
    noise('bandpass', 520, 520, 0.7, 0.6, { q: 15, a: 0.05, at: 0.3 }),
    tone('sine', 520, 520, 0.7, 0.3, { a: 0.05, at: 0.3 }),
    tone('sine', 620, 620, 0.7, 0.25, { a: 0.05, at: 0.3 }),
  ]),
  boss_modern: snd(HIGH, 400, 1.5, false, [         // tank: engine growl + tread clank
    tone('sawtooth', 45, 55, 1.0, 0.5, { lp: 1000, a: 0.2, vib: [8, 4] }),
    tone('sawtooth', 90, 110, 1.0, 0.5, { lp: 1400, a: 0.2, vib: [8, 8] }),
    ...rep(6, 0.15, () => [noise('bandpass', 2500, 2500, 0.04, 0.4, { q: 4 })]),
    noise('lowpass', 360, 360, 1.0, 0.24, { a: 0.3 }),
  ]),
  boss_future: snd(HIGH, 400, 1.5, false, [         // alien walker: throbbing drone + steps
    ...thump(110, 87, 1.1, 0.9, { a: 0.2, vib: [3, 3] }),
    tone('sawtooth', 220, 110, 0.9, 0.3, { lp: 1800, a: 0.2, vib: [5, 8] }),
    tone('sine', 1760, 880, 0.6, 0.12, { at: 0.3, a: 0.05 }),
    ...rep(3, 0.3, () => [...thump(110, 60, 0.2, 0.6, { a: 0.003 })]),
  ]),

  // --- tower advances to its next age (named by the age reached) ---
  advance_bronze: snd(HIGH, 150, 0.34, false, advance('triangle', [392, 494, 587, 784], { lp: 2000 })),
  advance_medieval: snd(HIGH, 150, 0.398, false, advance('triangle', [440, 554, 659, 880])),
  advance_industrial: snd(HIGH, 150, 0.271, false, advance('square', [494, 622, 740, 988], { lp: 2200 })),
  advance_modern: snd(HIGH, 150, 0.552, false, advance('sawtooth', [523, 659, 784, 1046], { lp: 3000 })),
  advance_future: snd(HIGH, 150, 0.38, false, [
    ...advance('sine', [587, 740, 880, 1175, 1760]),
    tone('triangle', 2349, 2349, 0.2, 0.12, { at: 0.3, a: 0.02 }),
  ]),

  // --- abilities, tech level, world age, pending pick ---
  ability: snd(HIGH, 500, 0.343, false, [
    ...arp('triangle', [784, 1175], 0.06, 0.2, 0.8),
    tone('sine', 1568, 1568, 0.25, 0.5, { at: 0.12, a: 0.005 }),
  ]),
  ability_big: snd(HIGH, 1500, 0.248, false, [         // showpiece ability
    ...thump(130, 65, 0.25, 0.8, { a: 0.003 }),
    ...arp('triangle', [523, 784, 1046, 1568], 0.06, 0.3, 0.7),
    ...chord('sine', [1046, 1318, 1568], 0.5, 0.5, { at: 0.24, a: 0.02 }),
    noise('bandpass', 3000, 6000, 0.4, 0.2, { q: 1, a: 0.2, at: 0.2 }),
  ]),
  tech_level: snd(HIGH, 300, 0.38, false, [
    ...arp('sawtooth', [392, 523, 659, 784], 0.08, 0.25, 0.5, { lp: 2500 }),
    ...chord('triangle', [784, 988, 1175], 0.5, 0.5, { at: 0.32, a: 0.02 }),
  ]),
  world_age: snd(HIGH, 1500, 1.179, false, [          // the world enters a new age
    ...thump(60, 40, 0.5, 1, { a: 0.005 }),
    tone('sawtooth', 65, 65, 1.6, 0.8, { lp: 1000, a: 0.4 }),
    ...chord('sawtooth', [131, 196, 262], 1.4, 0.4, { lp: 1500, a: 0.25, at: 0.2 }),
    noise('bandpass', 2000, 6000, 1.4, 0.35, { q: 0.7, a: 0.5 }),
    ...arp('triangle', [523, 659, 784, 1046], 0.1, 0.5, 0.5, { at: 0.3, a: 0.01 }),
  ]),
  // In-combat ability triggers (a tower's ability going off). Short and mid-level,
  // because they repeat during waves; 'ability'/'ability_big' are for taking a pick.
  proc: snd(MID, 150, 0.194, true, [
    ...arp('triangle', [880, 1320], 0.04, 0.07, 0.8, { a: 0.003 }),
    noise('bandpass', 2500, 2500, 0.04, 0.3, { q: 1.5 }),
  ]),
  proc_big: snd(MID, 400, 0.186, false, [
    ...thump(150, 80, 0.12, 0.7, { a: 0.003 }),
    noise('bandpass', 800, 2400, 0.18, 0.5, { q: 1, a: 0.06 }),
    ...arp('triangle', [659, 880, 1175], 0.04, 0.12, 0.6, { a: 0.003, at: 0.04 }),
  ]),
  // --- many deaths in one simulation step (one set for all ages; see massKillSound) ---
  mass_kill_small: snd(HIGH, 250, 0.304, true, [          // about a dozen
    ...massKill(3, 0.12, 0.8),
  ], 'mass'),
  mass_kill_mid: snd(HIGH, 350, 0.313, true, [           // several dozen
    ...massKill(5, 0.2, 0.9),
    ...thump(200, 110, 0.12, 0.5, { a: 0.003 }),
  ], 'mass'),
  mass_kill_big: snd(HIGH, 500, 0.439, true, [           // hundreds
    ...massKill(8, 0.32, 1),
    ...thump(170, 80, 0.2, 0.8, { a: 0.003 }),
    tone('sawtooth', 1800, 220, 0.3, 0.25, { lp: 3000, at: 0.02 }),
  ], 'mass'),

  // --- age boss deaths (bigger than boss_die; world_age usually follows) ---
  boss_die_stone: snd(HIGH, 500, 1.22, false, bossDeath(140, [          // mammoth falls: rock and earth
    ...rep(4, 0.12, () => [noise('lowpass', 1200, 500, 0.12, 0.6, { a: 0.003 })], 0.25),
  ])),
  boss_die_bronze: snd(HIGH, 500, 1.226, false, bossDeath(150, [         // war elephant: crash and splintering howdah
    ...rep(3, 0.1, () => [noise('bandpass', 1800, 1100, 0.08, 0.6, { q: 2 })], 0.2),
    tone('sawtooth', 98, 70, 0.7, 0.3, { lp: 1200, at: 0.15 }),
  ])),
  boss_die_medieval: snd(HIGH, 500, 1.222, false, bossDeath(130, [       // siege tower collapses: timber crash
    ...rep(5, 0.09, (i) => [tone('triangle', 420 - i * 30, 300 - i * 20, 0.09, 0.35, { lp: 1500 })], 0.2),
    noise('bandpass', 900, 500, 0.6, 0.5, { q: 1.2, at: 0.25 }),
  ])),
  boss_die_industrial: snd(HIGH, 500, 0.871, false, bossDeath(140, [     // locomotive bursts: iron clang and steam
    ...bell(330, 0.9, 0.5, { at: 0.05 }, [1, 2.2, 3.1]),
    noise('bandpass', 3000, 2000, 0.8, 0.4, { q: 0.8, a: 0.1, at: 0.2 }),
  ])),
  boss_die_modern: snd(HIGH, 500, 1.15, false, bossDeath(150, [         // tank: secondary explosions
    ...rep(3, 0.2, () => [...thump(160, 60, 0.2, 0.6, { a: 0.003 }), noise('lowpass', 3000, 600, 0.2, 0.5)], 0.25),
  ])),
  boss_die_future: snd(HIGH, 500, 1.029, false, bossDeath(160, [         // alien walker: collapsing energy, shimmer
    tone('sine', 1760, 110, 1.1, 0.3, { a: 0.01, vib: [6, 20] }),
    tone('triangle', 2349, 1175, 0.5, 0.12, { at: 0.3, a: 0.05 }),
  ])),

  epic_queued: snd(HIGH, 1000, 0.154, false, [          // an epic perk pick is waiting
    ...arp('sine', [1175, 1568, 1976], 0.07, 0.2, 0.7, { a: 0.008 }),
    ...arp('triangle', [587, 784, 988], 0.07, 0.16, 0.3, { a: 0.008 }),
  ]),

  pick_ready: snd(MID, 1000, 0.146, false, [          // soft reminder
    ...arp('sine', [988, 1318], 0.09, 0.18, 0.7, { a: 0.01 }),
  ]),
};

// ---------- engine state ----------
interface Engine {
  ctx: AudioContext;
  master: GainNode;
  bed: GainNode;     // LOW and MID sounds pass through here (ducked under events)
  noiseBuf: AudioBuffer;
}

let eng: Engine | null = null;
let enabled = true;
let primed = false;                         // silent buffer played yet
const lastPlay = new Map<string, number>(); // name -> ctx time (s) of last play
const lastGroup = new Map<Group, number>(); // group -> ctx time (s) of last play
let active: { end: number; prio: Priority }[] = []; // sounds still sounding

const swallow = (p: unknown): void => {
  if (p && typeof (p as Promise<unknown>).catch === 'function') (p as Promise<unknown>).catch(() => {});
};

function getCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

// AudioContextState in lib.dom does not include iOS Safari's "interrupted"; compare as string.
const stateOf = (ctx: AudioContext): string => ctx.state as string;

function safeResume(): void {
  try {
    if (eng) {
      const s = stateOf(eng.ctx);
      if (s !== 'running' && s !== 'closed') swallow(eng.ctx.resume());
    }
  } catch { /* ignore */ }
}

function createEngine(): Engine | null {
  const Ctor = getCtor();
  if (!Ctor) return null;
  const ctx = new Ctor();
  const master = ctx.createGain();
  master.gain.value = MASTER_VOL;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -12;
  comp.knee.value = 12;
  comp.ratio.value = 12;
  comp.attack.value = 0.002;
  comp.release.value = 0.2;
  master.connect(comp);
  const bed = ctx.createGain();
  bed.connect(master);
  comp.connect(ctx.destination);

  // One shared second of white noise, reused by every noise layer.
  const len = Math.floor(ctx.sampleRate);
  const noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

  primed = false;
  lastPlay.clear();
  lastGroup.clear();
  active = [];
  return { ctx, master, bed, noiseBuf };
}

// Older iOS needs a buffer actually started inside the gesture to unlock output.
// The shell calls unlock() from pointerdown (not a user activation for audio on iOS) and again
// from touchend (which is), so keep priming on every gesture until the context actually runs.
function primeSilent(ctx: AudioContext): void {
  if (primed) return;
  if (stateOf(ctx) === 'running') primed = true;
  const src = ctx.createBufferSource();
  src.buffer = ctx.createBuffer(1, 1, 22050);
  src.connect(ctx.destination);
  src.onended = () => { try { src.disconnect(); } catch { /* ignore */ } };
  src.start(0);
}

// ---------- voice builders ----------
// Attack/decay envelope: silent -> peak at t+a -> silent at t+d.
function envelope(param: AudioParam, t: number, a: number, d: number, peak: number): void {
  const atk = Math.min(a, d * 0.5);
  param.setValueAtTime(SILENT, t);
  param.linearRampToValueAtTime(peak, t + atk);
  param.exponentialRampToValueAtTime(SILENT, t + d);
}

function sweep(ctx: AudioContext, param: AudioParam, f0: number, f1: number, t: number, d: number, linear?: boolean): void {
  const nyq = ctx.sampleRate / 2 - 100;
  const a = Math.max(20, Math.min(nyq, f0));
  const b = Math.max(20, Math.min(nyq, f1));
  param.setValueAtTime(a, t);
  if (b !== a) {
    if (linear) param.linearRampToValueAtTime(b, t + d);
    else param.exponentialRampToValueAtTime(b, t + d);
  }
}

// Builds one layer into `out`. Returns its source and all nodes for cleanup.
function buildLayer(e: Engine, l: Layer, t0: number, pitch: number, out: AudioNode):
  { src: AudioScheduledSourceNode; nodes: AudioNode[] } {
  const { ctx } = e;
  const t = t0 + (l.at ?? 0);
  const d = l.d;
  const nodes: AudioNode[] = [];
  const g = ctx.createGain();
  envelope(g.gain, t, l.a ?? 0.004, d, l.v);
  g.connect(out);
  nodes.push(g);

  let src: AudioScheduledSourceNode;
  if (l.k === 'tone') {
    const osc = ctx.createOscillator();
    osc.type = l.w;
    sweep(ctx, osc.frequency, l.f[0] * pitch, l.f[1] * pitch, t, d, l.lin);
    if (l.lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = Math.min(l.lp * pitch, ctx.sampleRate / 2 - 100);
      f.Q.value = 0.7;
      osc.connect(f);
      f.connect(g);
      nodes.push(f);
    } else {
      osc.connect(g);
    }
    if (l.vib) {
      // Vibrato: a low-frequency oscillator modulating the pitch.
      const lfo = ctx.createOscillator();
      lfo.frequency.value = l.vib[0];
      const depth = ctx.createGain();
      depth.gain.value = l.vib[1] * pitch;
      lfo.connect(depth);
      depth.connect(osc.frequency);
      lfo.start(t);
      lfo.stop(t + d + 0.03);
      nodes.push(lfo, depth);
    }
    osc.start(t);
    src = osc;
  } else {
    const buf = ctx.createBufferSource();
    buf.buffer = e.noiseBuf;
    buf.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = l.ft;
    f.Q.value = l.q ?? 0.8;
    sweep(ctx, f.frequency, l.f[0] * pitch, l.f[1] * pitch, t, d, l.lin);
    buf.connect(f);
    f.connect(g);
    nodes.push(f);
    // Random offset into the buffer so consecutive bursts differ.
    buf.start(t, Math.random() * 0.5);
    src = buf;
  }
  src.stop(t + d + 0.03);
  nodes.push(src);
  return { src, nodes };
}

// Separate budgets, so a wall of tower sounds cannot silence every kill and vice versa.
function voiceAllowed(prio: Priority, now: number): boolean {
  active = active.filter((v) => v.end > now);
  if (prio === HIGH) return true;
  let low = 0, mid = 0;
  for (const v of active) { if (v.prio === LOW) low++; else if (v.prio === MID) mid++; }
  if (low + mid >= VOICE_CAP) return false;
  return prio === MID ? mid < MID_VOICES : low < LOW_VOICES;
}

// Dips the bed (LOW/MID sounds) under a long event sound, then brings it back.
function duck(e: Engine, t: number, len: number): void {
  const g = e.bed.gain;
  g.cancelScheduledValues(t);
  g.setValueAtTime(g.value, t);
  g.linearRampToValueAtTime(DUCK_GAIN, t + 0.04);
  g.setValueAtTime(DUCK_GAIN, t + len * 0.7);
  g.linearRampToValueAtTime(1, t + len + 0.25);
}

const finiteOr = (x: unknown, dflt: number): number =>
  typeof x === 'number' && Number.isFinite(x) ? x : dflt;

function playInternal(e: Engine, name: string, opts?: PlayOptions): void {
  // Runtime guard: callers may still pass unknown strings from untyped code.
  if (!Object.prototype.hasOwnProperty.call(SOUNDS, name)) return;
  const def = SOUNDS[name as SoundName];
  const now = e.ctx.currentTime;

  const last = lastPlay.get(name);
  if (last !== undefined && (now - last) * 1000 < def.gap) return;
  if (def.grp) {
    const lg = lastGroup.get(def.grp);
    if (lg !== undefined && (now - lg) * 1000 < GROUP_GAP[def.grp]) return;
  }
  if (!voiceAllowed(def.prio, now)) return;

  const vol = Math.max(0, Math.min(finiteOr(opts?.vol, 1), 2));
  if (vol <= 0) return;
  let pitch = finiteOr(opts?.pitch, 1);
  if (pitch <= 0) pitch = 1;
  if (def.jit) pitch *= 1 + (Math.random() * 2 - 1) * JITTER;

  lastPlay.set(name, now);
  if (def.grp) lastGroup.set(def.grp, now);
  const t0 = now + 0.005;
  active.push({ end: t0 + def.len + 0.03, prio: def.prio });

  const out = e.ctx.createGain();
  out.gain.value = def.vol * vol;
  if (def.prio === HIGH) {
    out.connect(e.master);
    if (def.len >= DUCK_MIN_LEN && !NO_DUCK.has(name as SoundName)) duck(e, t0, def.len);
  } else {
    out.connect(e.bed);
  }

  let remaining = def.layers.length;
  for (const l of def.layers) {
    const { src, nodes } = buildLayer(e, l, t0, pitch, out);
    src.onended = () => {
      for (const n of nodes) { try { n.disconnect(); } catch { /* ignore */ } }
      if (--remaining === 0) { try { out.disconnect(); } catch { /* ignore */ } }
    };
  }
}

// ---------- public interface ----------
export const audio = {
  /** Call from inside a user gesture. Creates/resumes the context. Never throws. */
  unlock(): void {
    try {
      if (eng && stateOf(eng.ctx) === 'closed') eng = null;
      if (!eng) eng = createEngine();
      if (!eng) return;
      safeResume();
      primeSilent(eng.ctx);
    } catch { /* never throw */ }
  },

  /** Master on/off. When off, play() is a no-op. */
  setEnabled(on: boolean): void {
    enabled = !!on;
  },

  get enabled(): boolean {
    return enabled;
  },

  /** Play a sound. Locked/disabled/unknown/error => silent no-op. Never throws. */
  play(name: SoundName, opts?: PlayOptions): void {
    try {
      if (!enabled || !eng || stateOf(eng.ctx) !== 'running') return;
      playInternal(eng, name, opts);
    } catch { /* silent no-op */ }
  },

  /** Page hidden: suspend the context if it exists. */
  suspend(): void {
    try {
      if (eng && stateOf(eng.ctx) === 'running') swallow(eng.ctx.suspend());
    } catch { /* ignore */ }
  },

  /** Page visible again: try to resume (iOS may require unlock() from a gesture). */
  resume(): void {
    safeResume();
  },
};
