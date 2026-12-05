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
// The arp()/chord() helpers expand a note list into tone layers.

export type SoundName =
  | 'pulse' | 'kill' | 'crit' | 'hit'
  | 'nova_fire' | 'nova_hit' | 'cryo' | 'tesla' | 'lance' | 'venom' | 'mint'
  | 'kill_big' | 'boss_spawn' | 'boss_die' | 'leak' | 'wave' | 'bonus' | 'gameover'
  | 'place' | 'upgrade' | 'evolve' | 'sell' | 'error' | 'ui' | 'levelup' | 'perk';

export interface PlayOptions {
  vol?: number;
  pitch?: number;
}

const MASTER_VOL = 0.5;
const VOICE_CAP = 16;          // max simultaneously sounding sounds
const LOW_PRIO_HEADROOM = 4;   // low-priority sounds stop at VOICE_CAP - this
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

interface SoundDef {
  prio: Priority;
  gap: number;     // minimum ms between plays of this name
  vol: number;     // overall level
  jit: boolean;    // random pitch jitter
  layers: Layer[];
  len: number;     // total length seconds (computed)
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

const snd = (prio: Priority, gap: number, vol: number, jit: boolean, layers: Layer[]): SoundDef => ({
  prio, gap, vol, jit, layers,
  len: layers.reduce((m, l) => Math.max(m, (l.at ?? 0) + l.d), 0),
});

// ---------- sound table ----------
//                         prio  gap  vol   jitter
const SOUNDS: Record<SoundName, SoundDef> = {
  // --- high-frequency (quiet, tiny, rate-limited, droppable) ---
  pulse: snd(LOW, 50, 0.13, true, [
    tone('triangle', 1900, 750, 0.04, 1, { a: 0.002 }),
  ]),
  kill: snd(LOW, 55, 0.16, true, [
    tone('sine', 950, 280, 0.05, 1, { a: 0.002 }),
    noise('highpass', 2500, 2500, 0.03, 0.35),
  ]),
  crit: snd(LOW, 70, 0.12, true, [
    tone('sine', 2400, 2250, 0.08, 1, { a: 0.002 }),
    tone('triangle', 3600, 3500, 0.05, 0.3, { a: 0.002 }),
  ]),
  hit: snd(LOW, 80, 0.08, true, [
    noise('bandpass', 3200, 2600, 0.025, 1, { q: 1.2 }),
  ]),

  // --- towers ---
  nova_fire: snd(MID, 80, 0.35, true, [
    tone('sine', 170, 55, 0.18, 1, { a: 0.004 }),
    noise('lowpass', 900, 200, 0.12, 0.4),
  ]),
  nova_hit: snd(MID, 90, 0.4, true, [
    tone('sine', 130, 40, 0.3, 1, { a: 0.003 }),
    noise('lowpass', 2600, 250, 0.3, 0.8),
  ]),
  cryo: snd(MID, 120, 0.22, true, [
    noise('bandpass', 5500, 9000, 0.25, 0.9, { q: 4, a: 0.03 }),
    tone('sine', 2600, 3200, 0.2, 0.3, { a: 0.02 }),
    tone('sine', 3900, 4700, 0.2, 0.18, { a: 0.02, at: 0.03 }),
  ]),
  tesla: snd(MID, 70, 0.22, true, [
    noise('bandpass', 3500, 5000, 0.12, 1, { q: 2.5 }),
    tone('sawtooth', 90, 150, 0.1, 0.45, { lp: 2500, lin: true }),
    tone('square', 1300, 600, 0.05, 0.12, { lp: 3000, at: 0.03 }),
  ]),
  lance: snd(MID, 90, 0.26, true, [
    noise('highpass', 3000, 3000, 0.04, 0.6),
    tone('sawtooth', 2400, 120, 0.25, 0.7, { lp: 3500, a: 0.003 }),
    tone('sine', 1200, 180, 0.2, 0.6, { a: 0.003 }),
  ]),
  venom: snd(MID, 70, 0.25, true, [
    tone('sine', 520, 170, 0.09, 1, { a: 0.004 }),
    noise('bandpass', 1300, 600, 0.07, 0.6, { q: 3 }),
  ]),
  mint: snd(MID, 100, 0.22, false, [
    ...arp('sine', [1568, 2093], 0.07, 0.15, 1),
    ...arp('triangle', [3136, 4186], 0.07, 0.08, 0.15),
  ]),

  // --- enemy / game events ---
  kill_big: snd(MID, 80, 0.32, true, [
    noise('lowpass', 3200, 350, 0.18, 1),
    tone('square', 190, 55, 0.14, 0.5, { lp: 1200 }),
  ]),
  boss_spawn: snd(HIGH, 400, 0.55, false, [
    tone('sawtooth', 55, 49, 0.9, 1, { lp: 420, a: 0.15 }),
    tone('sawtooth', 82.8, 73.5, 0.9, 0.7, { lp: 420, a: 0.2 }),
    noise('lowpass', 220, 120, 0.9, 0.45, { a: 0.3 }),
  ]),
  boss_die: snd(HIGH, 300, 0.6, false, [
    noise('lowpass', 4000, 150, 0.9, 1),
    tone('sine', 150, 30, 0.6, 1, { a: 0.003 }),
    tone('sawtooth', 900, 60, 0.9, 0.3, { lp: 2000 }),
  ]),
  leak: snd(HIGH, 150, 0.35, false, [
    tone('square', 880, 880, 0.08, 0.6, { lp: 2500 }),
    tone('square', 660, 660, 0.1, 0.6, { lp: 2500, at: 0.1 }),
  ]),
  wave: snd(HIGH, 300, 0.38, false, [
    noise('bandpass', 400, 2400, 0.4, 0.8, { q: 1.5, a: 0.25 }),
    tone('sawtooth', 220, 330, 0.35, 0.35, { lp: 1500, a: 0.05 }),
  ]),
  bonus: snd(HIGH, 150, 0.3, false, [
    ...arp('triangle', [1046, 1318, 1568, 2093], 0.045, 0.12, 1),
  ]),
  gameover: snd(HIGH, 1000, 0.5, false, [
    ...arp('triangle', [523, 415, 349, 262], 0.25, 0.45, 0.8),
    tone('sawtooth', 262, 65, 1.0, 0.35, { lp: 900, at: 0.2, a: 0.05 }),
  ]),

  // --- player actions ---
  place: snd(HIGH, 60, 0.4, false, [
    tone('sine', 230, 85, 0.12, 1, { a: 0.003 }),
    noise('lowpass', 1200, 400, 0.06, 0.45),
  ]),
  upgrade: snd(HIGH, 60, 0.3, false, [
    tone('triangle', 600, 1200, 0.12, 1, { a: 0.005 }),
  ]),
  evolve: snd(HIGH, 150, 0.32, false, [
    ...arp('square', [523, 659, 784, 1046], 0.07, 0.18, 0.5, { lp: 3000 }),
    tone('triangle', 2093, 2093, 0.17, 0.8, { at: 0.28 }),
    tone('triangle', 1046, 1046, 0.17, 0.6, { at: 0.28 }),
  ]),
  sell: snd(HIGH, 80, 0.28, false, [
    ...arp('sine', [1318, 988], 0.06, 0.14, 1),
    tone('triangle', 2637, 2637, 0.05, 0.3),
  ]),
  error: snd(HIGH, 120, 0.28, false, [
    tone('square', 140, 140, 0.16, 0.6, { lp: 700 }),
    tone('square', 147, 147, 0.16, 0.6, { lp: 700 }),
  ]),
  ui: snd(HIGH, 40, 0.18, false, [
    tone('sine', 1200, 900, 0.03, 1, { a: 0.002 }),
  ]),
  levelup: snd(HIGH, 300, 0.38, false, [
    ...arp('triangle', [523, 659, 784, 1046, 1318], 0.07, 0.2, 1),
  ]),
  perk: snd(HIGH, 150, 0.3, false, [
    ...chord('sine', [523, 659, 784], 0.35, 0.6, { a: 0.01 }),
    tone('triangle', 1046, 1046, 0.3, 0.25, { a: 0.01, at: 0.04 }),
  ]),
};

// ---------- engine state ----------
interface Engine {
  ctx: AudioContext;
  master: GainNode;
  noiseBuf: AudioBuffer;
}

let eng: Engine | null = null;
let enabled = true;
let primed = false;                         // silent buffer played yet
const lastPlay = new Map<string, number>(); // name -> ctx time (s) of last play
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
  comp.threshold.value = -14;
  comp.knee.value = 12;
  comp.ratio.value = 6;
  comp.attack.value = 0.003;
  comp.release.value = 0.15;
  master.connect(comp);
  comp.connect(ctx.destination);

  // One shared second of white noise, reused by every noise layer.
  const len = Math.floor(ctx.sampleRate);
  const noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

  primed = false;
  lastPlay.clear();
  active = [];
  return { ctx, master, noiseBuf };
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

function voiceAllowed(prio: Priority, now: number): boolean {
  active = active.filter((v) => v.end > now);
  const n = active.length;
  if (prio === HIGH) return true;
  if (prio === MID) return n < VOICE_CAP;
  return n < VOICE_CAP - LOW_PRIO_HEADROOM;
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
  if (!voiceAllowed(def.prio, now)) return;

  const vol = Math.max(0, Math.min(finiteOr(opts?.vol, 1), 2));
  if (vol <= 0) return;
  let pitch = finiteOr(opts?.pitch, 1);
  if (pitch <= 0) pitch = 1;
  if (def.jit) pitch *= 1 + (Math.random() * 2 - 1) * JITTER;

  lastPlay.set(name, now);
  const t0 = now + 0.005;
  active.push({ end: t0 + def.len + 0.03, prio: def.prio });

  const out = e.ctx.createGain();
  out.gain.value = def.vol * vol;
  out.connect(e.master);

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
