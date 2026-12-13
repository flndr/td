// Every sound of the game: how it is synthesised (rendered once into a buffer), how loud it is meant to be
// (a measured target, see ./measure.ts), and how often it may sound (rate, gap, voices). Dark science fiction:
// heavy low ends, saturated transients, metallic rings, electric crackle; the interface stays small and soft.
import { buffer, drive, filter, finish, noise, Rng, tone } from './dsp';
import { fromDb, loudness, peakOf } from './measure';

export type Bus = 'weapon' | 'event' | 'ui';

export interface SoundDef {
  readonly name: string;
  readonly bus: Bus;
  /** Rendered variants (picked at random, never the same twice in a row). */
  readonly variants: number;
  /** Momentary loudness of one sound at gain 1, dB (K-weighted, loudest 100 ms). */
  readonly target: number;
  /** Token bucket: plays per second on average, and how many may come at once after a quiet spell. */
  readonly rate: number;
  readonly burst: number;
  /** Shortest time between two starts, seconds. */
  readonly gap: number;
  /** Most voices of this sound at once. */
  readonly voices: number;
  /** A family of sounds sharing one more token bucket (an index into SHARES): the family together sounds no more
   *  often than its own rate, so a board full of one gun's forms is not a wall of noise. */
  readonly share?: number;
  /** Plays even when the global voice budget is full (rare, important sounds). */
  readonly priority?: boolean;
  /** Detail that gives way first: plays only while the global budget is less than MINOR_SHARE full. */
  readonly minor?: boolean;
  /** Random pitch per play, +- semitones, and level, +- dB. */
  readonly pitch: number;
  readonly level: number;
  /** A seamless loop (beds): played by the engine as a held sound, not as voices. */
  readonly loop?: boolean;
  /** Only low content: rendered at a lower sample rate (cheaper to make). */
  readonly low?: boolean;
  readonly render: (sr: number, rng: Rng, v: number) => Float32Array;
}

type Def = Omit<SoundDef, 'pitch' | 'level' | 'burst' | 'variants'> & Partial<Pick<SoundDef, 'pitch' | 'level' | 'burst' | 'variants'>>;

/* ---------------------------------------------------------------- weapon voices */

function gun(sr: number, r: Rng, v: number): Float32Array {
  const o = buffer(sr, 0.12);
  const k = 1 + (v - 1.5) * 0.08;
  noise(o, sr, r, { type: 'bp', f0: 2400 * k, q: 0.9, a: 0.0004, tau: 0.009, amp: 1.1 });
  noise(o, sr, r, { type: 'hp', f0: 5200, a: 0.0002, tau: 0.003, amp: 0.6 });
  noise(o, sr, r, { type: 'lp', f0: 900, a: 0.0008, tau: 0.018, amp: 0.55 });
  tone(o, sr, { f0: 170 * k, f1: 70, glide: 0.014, a: 0.0006, tau: 0.015, amp: 0.6 });
  drive(o, 2.6);
  return o;
}

/** One second of a spun-up Gatling: 38 short cracks, wrapped so the loop is seamless, over a motor drone. */
function gatling(sr: number, r: Rng): Float32Array {
  const len = Math.round(sr * 1.0), o = new Float32Array(len), tmp = buffer(sr, 0.025);
  const n = 38;
  for (let k = 0; k < n; k++) {
    tmp.fill(0);
    noise(tmp, sr, r, { type: 'bp', f0: r.range(1900, 2700), q: 0.8, a: 0.0003, tau: 0.004, amp: r.range(0.75, 1.05) });
    tone(tmp, sr, { f0: 140, f1: 80, glide: 0.006, a: 0.0005, tau: 0.007, amp: 0.55 });
    const at = Math.floor(((k + r.range(-0.12, 0.12)) / n) * len);
    for (let i = 0; i < tmp.length; i++) o[(at + i + len) % len] += tmp[i];
  }
  // motor: whole multiples of 1 Hz, so the drone loops too
  const m = new Float32Array(len);
  tone(m, sr, { f0: 76, wave: 'saw', amp: 0.12, a: 0 });
  tone(m, sr, { f0: 38, amp: 0.1, a: 0 });
  filter(m, sr, 'lp', 400);
  for (let i = 0; i < len; i++) o[i] += m[i];
  drive(o, 1.8);
  return o;
}

function cannon(sr: number, r: Rng, v: number): Float32Array {
  const o = buffer(sr, 1.5);
  const k = 1 + (v - 1) * 0.06;
  tone(o, sr, { f0: 115 * k, f1: 36, glide: 0.09, a: 0.0015, tau: 0.36, amp: 1.0 });
  tone(o, sr, { f0: 58 * k, f1: 31, glide: 0.3, a: 0.012, tau: 0.6, amp: 0.5 });
  noise(o, sr, r, { type: 'lp', f0: 2800, f1: 240, glide: 0.08, q: 0.7, a: 0.0008, tau: 0.18, amp: 1.3 });
  noise(o, sr, r, { type: 'hp', f0: 1800, a: 0.0003, tau: 0.012, amp: 0.8 });
  noise(o, sr, r, { type: 'bp', f0: 110, q: 1.0, a: 0.01, tau: 0.5, amp: 0.7, brown: true });
  drive(o, 2.3);
  return o;
}

function missile(sr: number, r: Rng, v: number): Float32Array {
  const o = buffer(sr, 0.75);
  const k = 1 + (v - 1) * 0.07;
  noise(o, sr, r, { type: 'lp', f0: 420, a: 0.002, tau: 0.05, amp: 0.8 });             // launch chuff
  noise(o, sr, r, { type: 'bp', f0: 520 * k, f1: 2900 * k, q: 1.3, a: 0.06, tau: 0.26, amp: 1.4 }); // motor hiss rising away
  noise(o, sr, r, { type: 'bp', f0: 260, f1: 900, q: 0.8, a: 0.03, tau: 0.2, amp: 0.5 });
  tone(o, sr, { f0: 95, f1: 150, wave: 'saw', lp: 700, a: 0.02, tau: 0.2, amp: 0.2 });
  drive(o, 1.6);
  return o;
}

function rail(sr: number, r: Rng, v: number): Float32Array {
  const o = buffer(sr, 0.9);
  const k = 1 + (v - 1) * 0.05;
  noise(o, sr, r, { type: 'hp', f0: 3500, a: 0.0001, tau: 0.004, amp: 1.3 });
  tone(o, sr, { f0: 3400 * k, f1: 280, glide: 0.012, a: 0.0002, tau: 0.05, amp: 0.8 });          // the zap
  tone(o, sr, { f0: 1700 * k, f1: 190, glide: 0.02, wave: 'square', lp: 5000, a: 0.0002, tau: 0.03, amp: 0.22 });
  tone(o, sr, { f0: 1187 * k, a: 0.001, tau: 0.2, amp: 0.13 });                                  // metallic ring
  tone(o, sr, { f0: 1743 * k, a: 0.001, tau: 0.15, amp: 0.1 });
  tone(o, sr, { f0: 2651 * k, a: 0.001, tau: 0.1, amp: 0.08 });
  tone(o, sr, { f0: 80, f1: 44, glide: 0.05, a: 0.0006, tau: 0.13, amp: 0.95 });                // the kick
  noise(o, sr, r, { type: 'lp', f0: 1200, a: 0.0005, tau: 0.05, amp: 0.5 });
  drive(o, 3);
  return o;
}

/** Length of the rail charge whine (the director starts it so that its end meets the next shot). */
export const RAIL_WHINE_SECONDS = 0.6;

/** The charge before a rail shot: rises for its whole length; played so that its end meets the crack. */
function railWhine(sr: number): Float32Array {
  const o = buffer(sr, RAIL_WHINE_SECONDS);
  tone(o, sr, { f0: 320, f1: 2900, a: 0.58, amp: 0.55, vib: { rate: 31, depth: 0.012 } });
  tone(o, sr, { f0: 160, f1: 1450, wave: 'saw', lp: 2600, a: 0.58, amp: 0.1 });
  tone(o, sr, { f0: 960, f1: 8700, a: 0.58, amp: 0.05 });
  return o;
}

function arc(sr: number, r: Rng, v: number): Float32Array {
  const o = buffer(sr, 0.32);
  const k = 1 + (v - 1.5) * 0.07;
  noise(o, sr, r, { type: 'bp', f0: 3800 * k, q: 0.7, crackle: 0.55, a: 0.0002, tau: 0.07, amp: 1.5 });
  noise(o, sr, r, { type: 'hp', f0: 6000, a: 0.0001, tau: 0.008, amp: 0.6 });
  tone(o, sr, { f0: 140 * k, wave: 'saw', lp: 2500, a: 0.001, tau: 0.06, amp: 0.4, vib: { rate: 47, depth: 0.15 } });
  tone(o, sr, { f0: 2500 * k, f1: 600, glide: 0.03, a: 0.0003, tau: 0.04, amp: 0.3 });
  drive(o, 2);
  return o;
}

function chainTick(sr: number, r: Rng): Float32Array {
  const o = buffer(sr, 0.08);
  tone(o, sr, { f0: 1500, a: 0.0004, tau: 0.014, amp: 0.8 });
  tone(o, sr, { f0: 3010, a: 0.0004, tau: 0.008, amp: 0.3 });
  noise(o, sr, r, { type: 'hp', f0: 4000, a: 0.0001, tau: 0.003, amp: 0.5, crackle: 0.7 });
  return o;
}

function discharge(sr: number, r: Rng, v: number): Float32Array {
  const o = buffer(sr, 0.55);
  const k = 1 + (v - 0.5) * 0.08;
  noise(o, sr, r, { type: 'bp', f0: 2500 * k, q: 0.6, crackle: 0.6, a: 0.0003, tau: 0.12, amp: 1.3 });
  tone(o, sr, { f0: 230 * k, f1: 55, glide: 0.08, wave: 'saw', lp: 2000, a: 0.001, tau: 0.15, amp: 0.4 });
  tone(o, sr, { f0: 1900 * k, f1: 300, glide: 0.05, a: 0.0005, tau: 0.08, amp: 0.4 });
  noise(o, sr, r, { type: 'lp', f0: 600, a: 0.001, tau: 0.1, amp: 0.5 });
  drive(o, 2);
  return o;
}

/** Two seconds of the Beam's held hum. Every partial is a whole multiple of 0.5 Hz (the loop is seamless); the
 *  sizzle noise is cross-faded over its ends. */
function beamHum(sr: number, r: Rng): Float32Array {
  const L = Math.round(sr * 2), pre = Math.round(sr * 0.25), X = Math.round(sr * 0.25);
  const o = new Float32Array(L + pre);
  tone(o, sr, { f0: 110, wave: 'saw', lp: 1100, amp: 0.25, a: 0, trem: { rate: 6, depth: 0.25 } });
  tone(o, sr, { f0: 55, amp: 0.4, a: 0 });
  tone(o, sr, { f0: 220.5, amp: 0.09, a: 0 });
  tone(o, sr, { f0: 330, amp: 0.05, a: 0, trem: { rate: 1.5, depth: 0.6 } });
  const out = o.slice(pre); // the filter is settled: a periodic signal stays periodic
  const nz = new Float32Array(L + X);
  noise(nz, sr, r, { type: 'bp', f0: 4200, q: 1.1, amp: 0.13, a: 0 });
  for (let i = 0; i < L; i++) {
    let s = nz[i];
    if (i < X) { const w = i / X; s = nz[i] * Math.sqrt(w) + nz[L + i] * Math.sqrt(1 - w); }
    out[i] += s * (0.6 + 0.4 * Math.sin(2 * Math.PI * 7.5 * (i / sr)));
  }
  drive(out, 1.3);
  return out;
}

function beamOn(sr: number, r: Rng): Float32Array {
  const o = buffer(sr, 0.4);
  tone(o, sr, { f0: 200, f1: 950, a: 0.01, tau: 0.12, amp: 0.5, dur: 0.3 });
  noise(o, sr, r, { type: 'bp', f0: 1500, f1: 4200, q: 1.2, a: 0.004, tau: 0.1, amp: 0.6 });
  tone(o, sr, { f0: 95, f1: 60, glide: 0.04, a: 0.001, tau: 0.06, amp: 0.6 });
  drive(o, 1.5);
  return o;
}

/* ---------------------------------------------------------------- Plasma */

/** The plain plasma shot: a round, wet "thoom-zip" (a sine falling through the middle, an FM sizzle round it), softer
 *  at the front than a bullet and longer in the body: a medium shot of energy, about two a second. */
function plasmaShot(sr: number, r: Rng, v: number): Float32Array {
  const o = buffer(sr, 0.45);
  const k = 1 + (v - 1) * 0.06;
  tone(o, sr, { f0: 720 * k, f1: 150, glide: 0.035, fm: { ratio: 1.5, index: 2.2, tau: 0.05 }, a: 0.002, tau: 0.08, amp: 0.8 });
  tone(o, sr, { f0: 96 * k, f1: 60, glide: 0.05, a: 0.002, tau: 0.08, amp: 0.7 });
  noise(o, sr, r, { type: 'bp', f0: 2100 * k, f1: 900, glide: 0.06, q: 1.4, a: 0.001, tau: 0.05, amp: 0.7 });
  noise(o, sr, r, { type: 'hp', f0: 4200, crackle: 0.35, a: 0.004, tau: 0.09, amp: 0.22 });
  drive(o, 1.8);
  return o;
}

/** The Lance's heavy shot: a short rising gather swallowed by a deep, saturated discharge and a long sizzling tail. */
function plasmaLance(sr: number, r: Rng, v: number): Float32Array {
  const o = buffer(sr, 1.1);
  const k = 1 + (v - 1) * 0.05;
  tone(o, sr, { f0: 300 * k, f1: 1300 * k, a: 0.05, tau: 0.02, dur: 0.06, amp: 0.25 });
  tone(o, sr, { at: 0.03, f0: 1500 * k, f1: 170, glide: 0.05, fm: { ratio: 1.41, index: 3, tau: 0.08 }, a: 0.002, tau: 0.14, amp: 0.85 });
  tone(o, sr, { at: 0.03, f0: 78 * k, f1: 36, glide: 0.08, a: 0.002, tau: 0.22, amp: 1.0 });
  tone(o, sr, { at: 0.03, f0: 156 * k, f1: 70, glide: 0.08, wave: 'saw', lp: 1200, lp1: 300, a: 0.003, tau: 0.2, amp: 0.3 });
  noise(o, sr, r, { at: 0.03, type: 'bp', f0: 2600, f1: 700, glide: 0.12, q: 1.0, a: 0.001, tau: 0.12, amp: 0.9 });
  noise(o, sr, r, { at: 0.05, type: 'hp', f0: 3800, crackle: 0.5, a: 0.02, tau: 0.3, amp: 0.25 });
  drive(o, 2.4);
  return o;
}

/** The Field's orb: a soft upward "bloop" as it is lobbed, a little sizzle on it. */
function plasmaOrb(sr: number, r: Rng, v: number): Float32Array {
  const o = buffer(sr, 0.6);
  const k = 1 + (v - 1) * 0.07;
  tone(o, sr, { f0: 170 * k, f1: 520 * k, glide: 0.07, fm: { ratio: 2, index: 1.4, tau: 0.12 }, a: 0.006, tau: 0.13, amp: 0.85 });
  tone(o, sr, { f0: 70 * k, f1: 48, glide: 0.04, a: 0.002, tau: 0.07, amp: 0.7 });
  noise(o, sr, r, { type: 'lp', f0: 900, a: 0.002, tau: 0.04, amp: 0.5 });
  noise(o, sr, r, { at: 0.04, type: 'bp', f0: 3000, q: 1.2, crackle: 0.4, a: 0.02, tau: 0.12, amp: 0.25 });
  drive(o, 1.6);
  return o;
}

/** The Storm's fan: five small zips a few milliseconds apart, a quick crackle rather than one shot. */
function plasmaFan(sr: number, r: Rng, v: number): Float32Array {
  const o = buffer(sr, 0.3);
  const k = 1 + (v - 1.5) * 0.06;
  for (let i = 0; i < 5; i++) {
    const at = i * 0.011 + r.range(0, 0.004), f = (1300 + i * 140) * k;
    tone(o, sr, { at, f0: f, f1: f * 0.3, glide: 0.02, fm: { ratio: 1.5, index: 1.2, tau: 0.02 }, a: 0.0008, tau: 0.03, amp: 0.45 });
    noise(o, sr, r, { at, type: 'bp', f0: 2600 * k, q: 1.1, a: 0.0004, tau: 0.012, amp: 0.45 });
  }
  tone(o, sr, { f0: 120 * k, f1: 70, glide: 0.03, a: 0.002, tau: 0.05, amp: 0.55 });
  noise(o, sr, r, { type: 'hp', f0: 4500, crackle: 0.6, a: 0.002, tau: 0.06, amp: 0.25 });
  drive(o, 1.9);
  return o;
}

/** A Storm shot's small blast: a soft wet pop (detail: it gives way first when the board is loud). */
function plasmaPop(sr: number, r: Rng, v: number): Float32Array {
  const o = buffer(sr, 0.2);
  tone(o, sr, { f0: 420 + v * 40, f1: 120, glide: 0.015, a: 0.001, tau: 0.03, amp: 0.7 });
  noise(o, sr, r, { type: 'bp', f0: 1500, q: 0.9, a: 0.0006, tau: 0.02, amp: 0.6 });
  drive(o, 1.4);
  return o;
}

/** Disrupted: a shield cracking open under a plasma shot: a glassy break and a falling zip. */
function disrupt(sr: number, r: Rng, v: number): Float32Array {
  const o = buffer(sr, 0.45);
  const k = 1 + (v - 0.5) * 0.04;
  for (const [f, a] of [[2960, 0.35], [4180, 0.25], [5530, 0.15], [1870, 0.25]] as const) tone(o, sr, { f0: f * k, a: 0.0005, tau: 0.07, amp: a });
  noise(o, sr, r, { type: 'hp', f0: 5000, crackle: 0.7, a: 0.0002, tau: 0.03, amp: 0.6 });
  tone(o, sr, { at: 0.02, f0: 1100 * k, f1: 240, glide: 0.06, wave: 'saw', lp: 3000, a: 0.001, tau: 0.09, amp: 0.25 });
  drive(o, 1.4);
  return o;
}

/** Two seconds of the plasma fields' held hum: a low pulsing throb (2 Hz, a field breathing) with a fizz over it.
 *  Every partial and the tremolo are whole multiples of 0.5 Hz (the loop is seamless); the fizz is cross-faded. */
function plasmaHum(sr: number, r: Rng): Float32Array {
  const L = Math.round(sr * 2), pre = Math.round(sr * 0.25), X = Math.round(sr * 0.25);
  const o = new Float32Array(L + pre);
  tone(o, sr, { f0: 73.5, wave: 'saw', lp: 700, amp: 0.25, a: 0, trem: { rate: 2, depth: 0.5 } });
  tone(o, sr, { f0: 147, amp: 0.22, a: 0, trem: { rate: 2, depth: 0.35 } });
  tone(o, sr, { f0: 220.5, amp: 0.06, a: 0, trem: { rate: 1, depth: 0.6 } });
  const out = o.slice(pre);
  const nz = new Float32Array(L + X);
  noise(nz, sr, r, { type: 'bp', f0: 2800, q: 1.4, amp: 0.1, crackle: 0.35, a: 0 });
  for (let i = 0; i < L; i++) {
    let s = nz[i];
    if (i < X) { const w = i / X; s = nz[i] * Math.sqrt(w) + nz[L + i] * Math.sqrt(1 - w); }
    out[i] += s * (0.55 + 0.45 * Math.sin(2 * Math.PI * 2 * (i / sr)));
  }
  drive(out, 1.3);
  return out;
}

/* ---------------------------------------------------------------- the run */

/** size 0 small, 1 medium, 2 large. */
function explosion(size: number) {
  return (sr: number, r: Rng, v: number): Float32Array => {
    const k = [1, 1.45, 2.1][size];
    const o = buffer(sr, [0.75, 1.2, 1.9][size]);
    const j = 1 + (v - 0.5) * 0.06;
    tone(o, sr, { f0: (150 - 30 * size) * j, f1: 40 - 6 * size, glide: 0.06 * k, a: 0.001, tau: 0.18 * k, amp: 1 });
    noise(o, sr, r, { type: 'lp', f0: 3600, f1: 200, glide: 0.07 * k, q: 0.7, a: 0.0008, tau: 0.14 * k, amp: 1.3 });
    noise(o, sr, r, { type: 'hp', f0: 2500, a: 0.0002, tau: 0.01, amp: 0.65 });
    noise(o, sr, r, { type: 'hp', f0: 1500, at: 0.03, crackle: 0.35, a: 0.01, tau: 0.22 * k, amp: 0.28 });
    if (size > 0) noise(o, sr, r, { type: 'bp', f0: 70, q: 0.7, a: 0.02, tau: 0.4 * k, amp: 0.6, brown: true });
    drive(o, 2.4);
    return o;
  };
}

/** Rounder than the shells: a softer front, more low middle, no sharp crack. */
function missileBlast(sr: number, r: Rng, v: number): Float32Array {
  const o = buffer(sr, 1.3);
  const j = 1 + (v - 0.5) * 0.07;
  tone(o, sr, { f0: 92 * j, f1: 42, glide: 0.12, a: 0.004, tau: 0.3, amp: 1 });
  noise(o, sr, r, { type: 'lp', f0: 1900, f1: 170, glide: 0.15, q: 0.9, a: 0.003, tau: 0.26, amp: 1.4 });
  noise(o, sr, r, { type: 'bp', f0: 320, q: 0.8, a: 0.004, tau: 0.4, amp: 0.45 });
  noise(o, sr, r, { type: 'hp', f0: 1200, at: 0.02, crackle: 0.3, a: 0.01, tau: 0.25, amp: 0.2 });
  drive(o, 1.7);
  return o;
}

function crit(sr: number, r: Rng, v: number): Float32Array {
  const o = buffer(sr, 0.3);
  const k = 1 + (v - 0.5) * 0.05;
  noise(o, sr, r, { type: 'hp', f0: 4000, a: 0.0001, tau: 0.004, amp: 1 });
  tone(o, sr, { f0: 3150 * k, a: 0.0005, tau: 0.06, amp: 0.5 });
  tone(o, sr, { f0: 4730 * k, a: 0.0005, tau: 0.04, amp: 0.35 });
  tone(o, sr, { f0: 2110 * k, a: 0.0005, tau: 0.09, amp: 0.3 });
  tone(o, sr, { f0: 520, f1: 200, glide: 0.01, a: 0.0005, tau: 0.02, amp: 0.45 });
  drive(o, 1.5);
  return o;
}

function kill(sr: number, r: Rng, v: number): Float32Array {
  const o = buffer(sr, 0.22);
  noise(o, sr, r, { type: 'lp', f0: 1400 + v * 150, a: 0.001, tau: 0.03, amp: 0.9 });
  tone(o, sr, { f0: 180 + v * 12, f1: 80, glide: 0.02, a: 0.001, tau: 0.04, amp: 0.7 });
  noise(o, sr, r, { type: 'hp', f0: 2500, crackle: 0.5, a: 0.001, tau: 0.05, amp: 0.3 });
  drive(o, 1.4);
  return o;
}

function bigKill(sr: number, r: Rng): Float32Array {
  const o = explosion(2)(sr, r, 0);
  tone(o, sr, { f0: 70, f1: 34, glide: 0.5, wave: 'saw', lp: 500, a: 0.05, tau: 0.6, amp: 0.35 });
  tone(o, sr, { f0: 620, f1: 410, glide: 0.4, a: 0.02, tau: 0.5, amp: 0.08, vib: { rate: 5, depth: 0.02 } });
  return o;
}

function chime(notes: readonly number[], step: number, last: number, extra: (o: Float32Array, sr: number, r: Rng) => void) {
  return (sr: number, r: Rng): Float32Array => {
    const o = buffer(sr, step * notes.length + last + 0.1);
    notes.forEach((f, i) => tone(o, sr, { at: i * step, f0: f, fm: { ratio: 2, index: 1.2, tau: 0.08 }, a: 0.003, tau: i === notes.length - 1 ? last * 0.45 : 0.12, amp: 0.45 }));
    extra(o, sr, r);
    return o;
  };
}

const levelUp = chime([587.3, 880, 1174.7], 0.065, 0.45, (o, sr, r) => noise(o, sr, r, { type: 'hp', f0: 7000, at: 0.12, a: 0.02, tau: 0.12, amp: 0.05 }));
const train = chime([293.7, 440, 587.3, 880], 0.06, 0.55, (o, sr) => tone(o, sr, { f0: 73.4, a: 0.05, tau: 0.3, amp: 0.35 }));

function gold(sr: number, r: Rng): Float32Array {
  const o = buffer(sr, 0.5);
  [[0, 2637], [0.05, 3136], [0.11, 3520]].forEach(([at, f]) =>
    tone(o, sr, { at, f0: f * r.range(0.99, 1.01), fm: { ratio: 3.5, index: 0.6, tau: 0.05 }, a: 0.001, tau: 0.07, amp: 0.4 }));
  return o;
}

function waveStart(sr: number, r: Rng): Float32Array {
  const o = buffer(sr, 1.5);
  tone(o, sr, { f0: 55, wave: 'saw', lp: 520, a: 0.12, tau: 0.5, amp: 0.35 });
  tone(o, sr, { f0: 82.5, wave: 'saw', lp: 520, a: 0.12, tau: 0.5, amp: 0.3 });
  tone(o, sr, { f0: 100, f1: 45, glide: 0.05, a: 0.001, tau: 0.2, amp: 0.9 });
  noise(o, sr, r, { type: 'lp', f0: 400, a: 0.001, tau: 0.12, amp: 0.55 });
  drive(o, 1.6);
  return o;
}

function waveClear(sr: number): Float32Array {
  const o = buffer(sr, 1.7);
  [146.8, 185, 220, 293.7].forEach((f, i) => tone(o, sr, { at: i * 0.018, f0: f, wave: 'tri', a: 0.02, tau: 0.6, amp: 0.22 }));
  tone(o, sr, { at: 0.08, f0: 1174.7, a: 0.01, tau: 0.4, amp: 0.07 });
  tone(o, sr, { at: 0.08, f0: 1761, a: 0.01, tau: 0.3, amp: 0.04 });
  return o;
}

function champion(sr: number, r: Rng): Float32Array {
  const o = buffer(sr, 1.9);
  tone(o, sr, { f0: 49, wave: 'saw', lp: 360, a: 0.08, tau: 1.0, amp: 0.45, trem: { rate: 3, depth: 0.55 } });
  tone(o, sr, { f0: 69.3, wave: 'saw', lp: 360, a: 0.08, tau: 1.0, amp: 0.35, trem: { rate: 3, depth: 0.55 } });
  tone(o, sr, { f0: 41, a: 0.1, tau: 1.0, amp: 0.5 });
  noise(o, sr, r, { type: 'lp', f0: 300, a: 0.3, tau: 0.6, amp: 0.35, brown: true });
  drive(o, 1.8);
  return o;
}

function boss(sr: number, r: Rng): Float32Array {
  const o = buffer(sr, 3.0);
  tone(o, sr, { f0: 82, f1: 30, glide: 0.15, a: 0.001, tau: 0.5, amp: 1 });
  noise(o, sr, r, { type: 'lp', f0: 1500, f1: 150, glide: 0.1, a: 0.001, tau: 0.3, amp: 1 });
  tone(o, sr, { f0: 36.7, wave: 'saw', lp: 300, a: 0.4, tau: 1.6, amp: 0.45, trem: { rate: 2, depth: 0.4 } });
  tone(o, sr, { f0: 51.9, wave: 'saw', lp: 300, a: 0.4, tau: 1.6, amp: 0.35, trem: { rate: 2, depth: 0.4 } });
  tone(o, sr, { f0: 77.8, wave: 'saw', lp: 400, a: 0.6, tau: 1.2, amp: 0.15 });
  noise(o, sr, r, { type: 'bp', f0: 200, f1: 1200, q: 1.0, a: 1.6, tau: 0.5, amp: 0.3 });
  drive(o, 2);
  return o;
}

function leak(sr: number, r: Rng): Float32Array {
  const o = buffer(sr, 0.85);
  tone(o, sr, { f0: 72, f1: 38, glide: 0.06, a: 0.0015, tau: 0.22, amp: 1.1 });
  noise(o, sr, r, { type: 'lp', f0: 700, a: 0.001, tau: 0.08, amp: 0.8 });
  tone(o, sr, { at: 0.03, dur: 0.12, f0: 740, wave: 'square', lp: 2600, a: 0.004, amp: 0.24 });
  tone(o, sr, { at: 0.18, dur: 0.15, f0: 523, wave: 'square', lp: 2600, a: 0.004, amp: 0.24 });
  drive(o, 2);
  return o;
}

function gameOver(sr: number, r: Rng): Float32Array {
  const o = buffer(sr, 3.6);
  tone(o, sr, { f0: 90, f1: 35, glide: 0.1, a: 0.001, tau: 0.4, amp: 0.9 });
  tone(o, sr, { f0: 110, f1: 36, wave: 'saw', lp: 1000, lp1: 200, a: 0.02, tau: 1.6, amp: 0.35 });
  tone(o, sr, { f0: 116.5, f1: 38, wave: 'saw', lp: 1000, lp1: 200, a: 0.02, tau: 1.6, amp: 0.3 });
  tone(o, sr, { f0: 55, f1: 27, a: 0.05, tau: 1.8, amp: 0.5 });
  noise(o, sr, r, { type: 'lp', f0: 800, f1: 150, a: 0.5, tau: 1.2, amp: 0.35 });
  drive(o, 1.7);
  return o;
}

function thunder(sr: number, r: Rng, v: number): Float32Array {
  const o = buffer(sr, 1.1);
  noise(o, sr, r, { type: 'bp', f0: 3000 + v * 300, q: 0.6, crackle: 0.6, a: 0.0002, tau: 0.06, amp: 1.2 });
  noise(o, sr, r, { type: 'lp', f0: 320, a: 0.02, tau: 0.4, amp: 1.0, brown: true });
  tone(o, sr, { f0: 62, f1: 45, glide: 0.2, a: 0.005, tau: 0.3, amp: 0.45 });
  drive(o, 2);
  return o;
}

function thump(sr: number, r: Rng, v: number): Float32Array {
  const o = buffer(sr, 0.55);
  tone(o, sr, { f0: 95 + v * 8, f1: 42, glide: 0.04, a: 0.001, tau: 0.12, amp: 1 });
  noise(o, sr, r, { type: 'lp', f0: 500, a: 0.001, tau: 0.06, amp: 0.6 });
  noise(o, sr, r, { type: 'bp', f0: 1200, q: 0.5, a: 0.0005, tau: 0.02, amp: 0.3 });
  drive(o, 1.8);
  return o;
}

/* ---------------------------------------------------------------- interface */

function uiTap(sr: number, r: Rng): Float32Array {
  const o = buffer(sr, 0.05);
  tone(o, sr, { f0: 1250, a: 0.0005, tau: 0.006, amp: 0.6 });
  noise(o, sr, r, { type: 'hp', f0: 3000, a: 0.0001, tau: 0.002, amp: 0.2 });
  return o;
}
function uiSwish(up: boolean) {
  return (sr: number, r: Rng): Float32Array => {
    const o = buffer(sr, 0.18);
    const a = 900, b = 2600, c = 620, d = 930;
    noise(o, sr, r, { type: 'bp', f0: up ? a : b, f1: up ? b : a, q: 1.5, a: 0.03, tau: 0.05, amp: 0.5, dur: 0.16 });
    tone(o, sr, { f0: up ? c : d, f1: up ? d : c, a: 0.005, tau: 0.05, amp: 0.3, dur: 0.15 });
    return o;
  };
}
function uiPlace(sr: number, r: Rng): Float32Array {
  const o = buffer(sr, 0.3);
  tone(o, sr, { f0: 130, f1: 70, glide: 0.03, a: 0.001, tau: 0.06, amp: 0.9 });
  noise(o, sr, r, { type: 'lp', f0: 900, a: 0.001, tau: 0.03, amp: 0.5 });
  tone(o, sr, { at: 0.04, f0: 2200, a: 0.0005, tau: 0.02, amp: 0.15 });
  noise(o, sr, r, { at: 0.045, type: 'hp', f0: 3000, a: 0.0002, tau: 0.004, amp: 0.3 });
  drive(o, 1.5);
  return o;
}
function uiSell(sr: number): Float32Array {
  const o = buffer(sr, 0.3);
  tone(o, sr, { f0: 1760, fm: { ratio: 3, index: 0.4, tau: 0.04 }, a: 0.001, tau: 0.05, amp: 0.35 });
  tone(o, sr, { at: 0.07, f0: 1318.5, fm: { ratio: 3, index: 0.4, tau: 0.04 }, a: 0.001, tau: 0.07, amp: 0.35 });
  return o;
}
function uiBuy(sr: number): Float32Array {
  const o = buffer(sr, 0.25);
  tone(o, sr, { f0: 660, wave: 'tri', a: 0.002, tau: 0.05, amp: 0.4 });
  tone(o, sr, { at: 0.06, f0: 990, wave: 'tri', a: 0.002, tau: 0.08, amp: 0.4 });
  return o;
}
function uiKeystone(sr: number, r: Rng): Float32Array {
  const o = buffer(sr, 1.0);
  [293.7, 440, 587.3].forEach((f, i) => tone(o, sr, { at: i * 0.05, f0: f, fm: { ratio: 2, index: 1.4, tau: 0.12 }, a: 0.004, tau: 0.35, amp: 0.35 }));
  tone(o, sr, { f0: 73.4, a: 0.02, tau: 0.4, amp: 0.4 });
  noise(o, sr, r, { type: 'hp', f0: 6000, a: 0.1, tau: 0.25, amp: 0.06 });
  return o;
}
function uiSecondary(sr: number): Float32Array {
  const o = buffer(sr, 0.7);
  tone(o, sr, { f0: 415.3, fm: { ratio: 1.5, index: 2, tau: 0.15 }, a: 0.003, tau: 0.2, amp: 0.4 });
  tone(o, sr, { at: 0.07, f0: 622.3, fm: { ratio: 1.5, index: 1.5, tau: 0.15 }, a: 0.003, tau: 0.25, amp: 0.35 });
  return o;
}
function uiDeny(sr: number): Float32Array {
  const o = buffer(sr, 0.2);
  tone(o, sr, { f0: 150, dur: 0.07, wave: 'square', lp: 900, a: 0.003, tau: 0.05, amp: 0.35 });
  tone(o, sr, { at: 0.09, f0: 142, dur: 0.07, wave: 'square', lp: 900, a: 0.003, tau: 0.05, amp: 0.35 });
  return o;
}

/* ---------------------------------------------------------------- the table */

/** Shared token buckets of sound families (SoundDef.share): plays per second and burst, over all its sounds. */
export const SHARES: readonly { readonly name: string; readonly rate: number; readonly burst: number }[] = [
  { name: 'plasma', rate: 9, burst: 4 },   // Plasma's four shots: twelve towers of mixed forms stay about nine voices a second
];
const PLASMA_SHARE = 0;

const W = (d: Omit<Def, 'bus'>): Def => ({ ...d, bus: 'weapon' });
const E = (d: Omit<Def, 'bus'>): Def => ({ ...d, bus: 'event' });
const U = (d: Omit<Def, 'bus' | 'rate' | 'voices'> & Partial<Pick<Def, 'rate' | 'voices'>>): Def => ({ rate: 12, voices: 3, ...d, bus: 'ui' });

const DEFS = {
  // weapons: one shot a second of each sits at about the same loudness (-20)
  gun: W({ name: 'gun', variants: 4, target: -20, rate: 14, burst: 3, gap: 0.045, voices: 5, pitch: 1.2, level: 1.5, render: gun }),
  gatling: W({ name: 'gatling', variants: 1, target: -21, rate: 0, gap: 0, voices: 1, loop: true, render: (sr, r) => gatling(sr, r) }),
  cannon: W({ name: 'cannon', variants: 3, target: -20, rate: 5, burst: 2, gap: 0.09, voices: 3, pitch: 1.0, level: 1.0, render: cannon }),
  missile: W({ name: 'missile', variants: 3, target: -20, rate: 6, burst: 3, gap: 0.07, voices: 4, pitch: 1.0, level: 1.0, render: missile }),
  rail: W({ name: 'rail', variants: 3, target: -20, rate: 5, burst: 2, gap: 0.08, voices: 3, pitch: 0.8, level: 1.0, render: rail }),
  railWhine: W({ name: 'railWhine', variants: 1, target: -27, rate: 4, burst: 2, gap: 0.12, voices: 2, pitch: 0.3, level: 0.5, render: (sr) => railWhine(sr) }),
  arc: W({ name: 'arc', variants: 4, target: -20, rate: 9, burst: 3, gap: 0.05, voices: 4, pitch: 1.5, level: 1.5, render: arc }),
  chainTick: W({ name: 'chainTick', minor: true, variants: 1, target: -26, rate: 14, burst: 6, gap: 0.022, voices: 6, pitch: 0.4, level: 1.0, render: (sr, r) => chainTick(sr, r) }),
  discharge: W({ name: 'discharge', variants: 2, target: -20, rate: 5, burst: 2, gap: 0.08, voices: 3, pitch: 1.5, level: 1.0, render: discharge }),
  beamHum: W({ name: 'beamHum', variants: 1, target: -24, rate: 0, gap: 0, voices: 1, loop: true, render: (sr, r) => beamHum(sr, r) }),
  // Plasma: four shots in the family of the weapons (about -20 each), the fields' hum under the Beam's, two details
  plasma: W({ name: 'plasma', share: PLASMA_SHARE, variants: 3, target: -20, rate: 6, burst: 3, gap: 0.06, voices: 4, pitch: 1.0, level: 1.0, render: plasmaShot }),
  plasmaLance: W({ name: 'plasmaLance', share: PLASMA_SHARE, variants: 3, target: -20, rate: 3, burst: 2, gap: 0.1, voices: 3, pitch: 0.8, level: 1.0, render: plasmaLance }),
  plasmaOrb: W({ name: 'plasmaOrb', share: PLASMA_SHARE, variants: 3, target: -20, rate: 3, burst: 2, gap: 0.1, voices: 3, pitch: 1.0, level: 1.0, render: plasmaOrb }),
  plasmaFan: W({ name: 'plasmaFan', share: PLASMA_SHARE, variants: 4, target: -20, rate: 6, burst: 3, gap: 0.06, voices: 4, pitch: 1.2, level: 1.0, render: plasmaFan }),
  plasmaPop: W({ name: 'plasmaPop', minor: true, variants: 2, target: -27, rate: 4, burst: 2, gap: 0.05, voices: 3, pitch: 1.5, level: 1.5, render: plasmaPop }),
  plasmaHum: W({ name: 'plasmaHum', variants: 1, target: -26, rate: 0, gap: 0, voices: 1, loop: true, render: (sr, r) => plasmaHum(sr, r) }),
  disrupt: E({ name: 'disrupt', minor: true, variants: 2, target: -23, rate: 3, burst: 2, gap: 0.12, voices: 2, pitch: 0.8, level: 1.0, render: disrupt }),
  beamOn: W({ name: 'beamOn', minor: true, variants: 1, target: -24, rate: 3, burst: 2, gap: 0.15, voices: 2, pitch: 1.0, level: 1.0, render: (sr, r) => beamOn(sr, r) }),
  // the run: explosions above the shots, alarms above everything
  blastS: E({ name: 'blastS', variants: 2, target: -17, rate: 7, burst: 3, gap: 0.06, voices: 4, pitch: 1.2, level: 1.0, render: explosion(0) }),
  blastM: E({ name: 'blastM', variants: 2, target: -15, rate: 5, burst: 2, gap: 0.08, voices: 3, pitch: 1.0, level: 1.0, render: explosion(1) }),
  blastL: E({ name: 'blastL', variants: 2, target: -13, rate: 3, burst: 2, gap: 0.12, voices: 2, pitch: 0.8, level: 1.0, render: explosion(2) }),
  missileBlast: E({ name: 'missileBlast', variants: 2, target: -16, rate: 6, burst: 3, gap: 0.07, voices: 4, pitch: 1.0, level: 1.0, render: missileBlast }),
  thunder: E({ name: 'thunder', variants: 2, target: -17, rate: 3, burst: 2, gap: 0.12, voices: 2, pitch: 1.0, level: 1.0, render: thunder }),
  thump: E({ name: 'thump', low: true, variants: 2, target: -19, rate: 4, burst: 2, gap: 0.1, voices: 2, pitch: 1.0, level: 1.0, render: thump }),
  crit: E({ name: 'crit', minor: true, variants: 2, target: -22, rate: 3, burst: 2, gap: 0.14, voices: 2, pitch: 1.0, level: 1.0, render: crit }),
  kill: E({ name: 'kill', minor: true, variants: 3, target: -26, rate: 4, burst: 3, gap: 0.06, voices: 3, pitch: 1.5, level: 2.0, render: kill }),
  bigKill: E({ name: 'bigKill', variants: 1, target: -13, rate: 2, burst: 2, gap: 0.2, voices: 2, priority: true, pitch: 0.5, level: 0.5, render: (sr, r) => bigKill(sr, r) }),
  levelUp: E({ name: 'levelUp', variants: 1, target: -22, rate: 3, burst: 2, gap: 0.14, voices: 2, pitch: 0, level: 0.5, render: (sr, r) => levelUp(sr, r) }),
  train: E({ name: 'train', variants: 1, target: -21, rate: 3, burst: 1, gap: 0.2, voices: 1, priority: true, pitch: 0, level: 0, render: (sr, r) => train(sr, r) }),
  gold: E({ name: 'gold', variants: 1, target: -23, rate: 2, burst: 1, gap: 0.2, voices: 1, pitch: 0.5, level: 0.5, render: (sr, r) => gold(sr, r) }),
  waveStart: E({ name: 'waveStart', low: true, variants: 1, target: -17, rate: 1, burst: 1, gap: 0.5, voices: 1, priority: true, pitch: 0, level: 0, render: (sr, r) => waveStart(sr, r) }),
  waveClear: E({ name: 'waveClear', low: true, variants: 1, target: -20, rate: 1, burst: 1, gap: 0.5, voices: 1, priority: true, pitch: 0, level: 0, render: (sr) => waveClear(sr) }),
  champion: E({ name: 'champion', low: true, variants: 1, target: -15, rate: 1, burst: 1, gap: 0.8, voices: 1, priority: true, pitch: 0, level: 0, render: (sr, r) => champion(sr, r) }),
  boss: E({ name: 'boss', low: true, variants: 1, target: -13, rate: 1, burst: 1, gap: 1.5, voices: 1, priority: true, pitch: 0, level: 0, render: (sr, r) => boss(sr, r) }),
  leak: E({ name: 'leak', variants: 1, target: -12, rate: 3, burst: 2, gap: 0.25, voices: 2, priority: true, pitch: 0.3, level: 0, render: (sr, r) => leak(sr, r) }),
  gameOver: E({ name: 'gameOver', low: true, variants: 1, target: -13, rate: 1, burst: 1, gap: 2, voices: 1, priority: true, pitch: 0, level: 0, render: (sr, r) => gameOver(sr, r) }),
  // the interface: below everything, never tiring
  tap: U({ name: 'tap', variants: 1, target: -32, rate: 20, gap: 0.035, pitch: 0.6, level: 1, render: (sr, r) => uiTap(sr, r) }),
  open: U({ name: 'open', variants: 1, target: -30, gap: 0.06, pitch: 0.4, level: 0.5, render: uiSwish(true) }),
  close: U({ name: 'close', variants: 1, target: -31, gap: 0.06, pitch: 0.4, level: 0.5, render: uiSwish(false) }),
  place: U({ name: 'place', variants: 1, target: -25, gap: 0.08, pitch: 0.5, level: 0.5, render: (sr, r) => uiPlace(sr, r) }),
  sell: U({ name: 'sell', variants: 1, target: -27, gap: 0.08, pitch: 0.3, level: 0.5, render: (sr) => uiSell(sr) }),
  buy: U({ name: 'buy', variants: 1, target: -27, gap: 0.05, pitch: 0.3, level: 0.5, render: (sr) => uiBuy(sr) }),
  keystone: U({ name: 'keystone', variants: 1, target: -24, gap: 0.2, pitch: 0, level: 0, render: (sr, r) => uiKeystone(sr, r) }),
  secondary: U({ name: 'secondary', variants: 1, target: -25, gap: 0.2, pitch: 0, level: 0, render: (sr) => uiSecondary(sr) }),
  deny: U({ name: 'deny', variants: 1, target: -28, gap: 0.12, pitch: 0.3, level: 0.5, render: (sr) => uiDeny(sr) }),
} satisfies Record<string, Def>;

export type SoundName = keyof typeof DEFS;
export const SOUND_NAMES = Object.keys(DEFS) as SoundName[];
export const SOUNDS: readonly SoundDef[] = SOUND_NAMES.map((n) => {
  const d = DEFS[n] as Def;
  return { variants: 1, pitch: 0, level: 0, burst: 1, ...d };
});
/** Numeric id of each sound (its index in SOUNDS). */
export const ID = Object.fromEntries(SOUND_NAMES.map((n, i) => [n, i])) as Record<SoundName, number>;

/** Highest peak a rendered buffer may have (-1 dBFS): normalising up never clips. */
const PEAK_MAX = 0.89;

/** The sample rate a sound is rendered at, for a context at `sr` (high content needs no more than 16 kHz on a
 *  phone; the low sounds need far less). The browser resamples on playback. */
export function renderRate(id: number, sr: number): number {
  return Math.min(sr, SOUNDS[id].low ? 22050 : 32000);
}

/** Renders one variant of a sound, normalised to its target loudness. */
export function renderSound(id: number, variant: number, sr: number): Float32Array {
  const def = SOUNDS[id];
  const rng = new Rng(0x51ed + id * 7919 + variant * 104729);
  let x = def.render(sr, rng, variant);
  if (!def.loop) x = finish(x, sr);
  const L = loudness(x, sr, def.loop ? 0.4 : 0.1);
  let g = fromDb(def.target - L);
  const p = peakOf(x) * g;
  if (p > PEAK_MAX) {
    // soft-limit the peaks instead of losing loudness: tanh knee above -6 dB of the ceiling
    for (let i = 0; i < x.length; i++) {
      const v = x[i] * g / PEAK_MAX;
      x[i] = PEAK_MAX * Math.tanh(v);
    }
    g = 1;
  } else if (g !== 1) for (let i = 0; i < x.length; i++) x[i] *= g;
  return x;
}
