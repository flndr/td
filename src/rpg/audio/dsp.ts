// Offline synthesis helpers: every sound of the game is rendered once into a Float32Array (mono) by these
// functions, then played from buffers. Pure code, no Web Audio, so the same recipes render in the browser, in
// the tests and in the measuring scripts. Nothing here runs per event.

/** xorshift32: small, fast, deterministic. */
export class Rng {
  private s: number;
  constructor(seed: number) { this.s = (seed >>> 0) || 0x9e3779b9; }
  /** 0..1 */
  next(): number {
    let x = this.s;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    this.s = x >>> 0;
    return this.s / 4294967296;
  }
  /** -1..1 */
  bi(): number { return this.next() * 2 - 1; }
  /** a..b */
  range(a: number, b: number): number { return a + (b - a) * this.next(); }
}

export type FType = 'lp' | 'hp' | 'bp' | 'peak' | 'hs' | 'ls';

/** RBJ biquad, direct form I. */
export class Biquad {
  private b0 = 1; private b1 = 0; private b2 = 0; private a1 = 0; private a2 = 0;
  private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0;
  set(type: FType, f: number, q: number, sr: number, gainDb = 0): this {
    const fc = Math.max(10, Math.min(f, sr * 0.45));
    const w = (2 * Math.PI * fc) / sr, cs = Math.cos(w), sn = Math.sin(w), alpha = sn / (2 * q);
    const A = Math.pow(10, gainDb / 40);
    let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;
    switch (type) {
      case 'lp': b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; a0 = 1 + alpha; a1 = -2 * cs; a2 = 1 - alpha; break;
      case 'hp': b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; a0 = 1 + alpha; a1 = -2 * cs; a2 = 1 - alpha; break;
      case 'bp': b0 = alpha; b1 = 0; b2 = -alpha; a0 = 1 + alpha; a1 = -2 * cs; a2 = 1 - alpha; break;
      case 'peak': b0 = 1 + alpha * A; b1 = -2 * cs; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a1 = -2 * cs; a2 = 1 - alpha / A; break;
      case 'hs': {
        const s = 2 * Math.sqrt(A) * alpha;
        b0 = A * ((A + 1) + (A - 1) * cs + s); b1 = -2 * A * ((A - 1) + (A + 1) * cs); b2 = A * ((A + 1) + (A - 1) * cs - s);
        a0 = (A + 1) - (A - 1) * cs + s; a1 = 2 * ((A - 1) - (A + 1) * cs); a2 = (A + 1) - (A - 1) * cs - s;
        break;
      }
      default: {
        const s = 2 * Math.sqrt(A) * alpha;
        b0 = A * ((A + 1) - (A - 1) * cs + s); b1 = 2 * A * ((A - 1) - (A + 1) * cs); b2 = A * ((A + 1) - (A - 1) * cs - s);
        a0 = (A + 1) + (A - 1) * cs + s; a1 = -2 * ((A - 1) + (A + 1) * cs); a2 = (A + 1) + (A - 1) * cs - s;
      }
    }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
    return this;
  }
  run(x: number): number {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

export function buffer(sr: number, seconds: number): Float32Array { return new Float32Array(Math.max(1, Math.ceil(sr * seconds))); }

/** Frequency at time t: an exponential drop/rise toward f1 with time constant `glide`, or (no glide) an
 *  exponential sweep from f0 to f1 over `dur`. */
function freqAt(t: number, f0: number, f1: number, glide: number | undefined, dur: number): number {
  if (f0 === f1) return f0;
  if (glide !== undefined) return f1 + (f0 - f1) * Math.exp(-t / glide);
  return f0 * Math.pow(f1 / f0, Math.min(1, t / dur));
}

function blep(t: number, dt: number): number {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}

export interface ToneOpts {
  /** Start in seconds. */
  at?: number;
  /** Own length in seconds (a 4 ms fade at its end); default: to the end of the buffer. */
  dur?: number;
  f0: number;
  f1?: number;
  glide?: number;
  wave?: 'sine' | 'tri' | 'saw' | 'square';
  amp: number;
  a?: number;
  tau?: number;
  /** Static low-pass on this tone (Hz), or a sweep lp -> lp1 over its length. */
  lp?: number;
  lp1?: number;
  /** Frequency modulation: modulator at f x ratio, index decaying with its own time constant. */
  fm?: { ratio: number; index: number; tau?: number };
  /** Amplitude tremolo (rate Hz, depth 0..1) and vibrato (rate Hz, depth as a share of the frequency). */
  trem?: { rate: number; depth: number };
  vib?: { rate: number; depth: number };
}

export function tone(out: Float32Array, sr: number, o: ToneOpts): void {
  const start = Math.floor((o.at ?? 0) * sr);
  let len = (o.dur !== undefined ? Math.min(out.length, start + Math.floor(o.dur * sr)) : out.length) - start;
  if (len <= 0) return;
  const full = len, dur = len / sr;
  const f1 = o.f1 ?? o.f0, wave = o.wave ?? 'sine', tau = o.tau ?? 0;
  const aN = Math.max(1, Math.floor((o.a ?? 0.002) * sr));
  // a decaying tone ends where it falls below -80 dB
  if (tau > 0) len = Math.min(len, aN + Math.ceil(tau * sr * 9.2));
  const fade = Math.min(len, Math.floor(0.004 * sr));
  const lp = o.lp !== undefined ? new Biquad().set('lp', o.lp, 0.707, sr) : null;
  const kd = tau > 0 ? Math.exp(-1 / (tau * sr)) : 1;
  // frequency: an exponential approach to f1 (glide) or an exponential sweep over the tone's own length
  const glide = o.glide !== undefined && f0ne(o.f0, f1);
  const kg = glide ? Math.exp(-1 / (o.glide! * sr)) : 1;
  const ks = !glide && f0ne(o.f0, f1) ? Math.pow(f1 / o.f0, 1 / Math.max(1, full)) : 1;
  let fd = o.f0 - f1, fs = o.f0;
  const fm = o.fm, kfm = fm && fm.tau ? Math.exp(-1 / (fm.tau * sr)) : 1;
  let idx = fm ? fm.index : 0;
  const twoPi = 2 * Math.PI;
  let ph = 0, mph = 0, e = 0;
  for (let i = 0; i < len; i++) {
    let f: number;
    if (glide) { f = f1 + fd; fd *= kg; } else { f = fs; fs *= ks; }
    if (o.vib) f *= 1 + o.vib.depth * Math.sin(twoPi * o.vib.rate * (i / sr));
    let phase = ph;
    if (fm) {
      mph += (f * fm.ratio) / sr; if (mph >= 1) mph -= Math.floor(mph);
      phase += (idx * Math.sin(twoPi * mph)) / twoPi;
      phase -= Math.floor(phase);
      idx *= kfm;
    }
    const dt = f / sr;
    let s: number;
    switch (wave) {
      case 'saw': s = 2 * phase - 1 - blep(phase, dt); break;
      case 'square': { let p2 = phase + 0.5; if (p2 >= 1) p2 -= 1; s = (phase < 0.5 ? 1 : -1) + blep(phase, dt) - blep(p2, dt); break; }
      case 'tri': s = 1 - 4 * Math.abs(phase - 0.5); break;
      default: s = Math.sin(twoPi * phase);
    }
    ph += dt; if (ph >= 1) ph -= Math.floor(ph);
    if (lp) {
      if (o.lp1 !== undefined && (i & 15) === 0) lp.set('lp', o.lp! * Math.pow(o.lp1 / o.lp!, i / sr / dur), 0.707, sr);
      s = lp.run(s);
    }
    if (i < aN) e = i / aN; else if (i === aN) e = 1; else e *= kd;
    let g = o.amp * e;
    if (o.trem) g *= 1 - o.trem.depth * 0.5 * (1 - Math.cos(twoPi * o.trem.rate * (i / sr)));
    if (i >= len - fade) g *= (len - i) / fade;
    out[start + i] += s * g;
  }
}

function f0ne(a: number, b: number): boolean { return Math.abs(a - b) > 1e-9; }

export interface NoiseOpts {
  at?: number;
  dur?: number;
  amp: number;
  a?: number;
  tau?: number;
  /** Filter: type, start frequency, end frequency (sweep as in ToneOpts), q. */
  type?: FType;
  f0?: number;
  f1?: number;
  glide?: number;
  q?: number;
  /** Crackle: the noise is cut into 0.4-2.5 ms grains, each sounding with this probability at a random level. */
  crackle?: number;
  /** Brown-ish noise (integrated) instead of white. */
  brown?: boolean;
}

export function noise(out: Float32Array, sr: number, rng: Rng, o: NoiseOpts): void {
  const start = Math.floor((o.at ?? 0) * sr);
  let len = (o.dur !== undefined ? Math.min(out.length, start + Math.floor(o.dur * sr)) : out.length) - start;
  if (len <= 0) return;
  const dur = len / sr, tau = o.tau ?? 0;
  const aN = Math.max(1, Math.floor((o.a ?? 0.001) * sr));
  if (tau > 0) len = Math.min(len, aN + Math.ceil(tau * sr * 9.2));
  const kd = tau > 0 ? Math.exp(-1 / (tau * sr)) : 1;
  const f0 = o.f0 ?? 1000, f1 = o.f1 ?? f0, q = o.q ?? 0.707;
  const filt = o.type ? new Biquad().set(o.type, f0, q, sr) : null;
  const sweep = filt && f1 !== f0;
  const fade = Math.min(len, Math.floor(0.004 * sr));
  let grainLeft = 0, grainGain = 1, br = 0, e = 0;
  for (let i = 0; i < len; i++) {
    let s = rng.bi();
    if (o.brown) { br = br * 0.985 + s * 0.15; s = br * 2.5; }
    if (o.crackle !== undefined) {
      if (grainLeft <= 0) {
        grainLeft = Math.floor(sr * rng.range(0.0004, 0.0025));
        grainGain = rng.next() < o.crackle ? 0.4 + rng.next() * 1.2 : 0;
      }
      grainLeft--;
      s *= grainGain;
    }
    if (filt) {
      if (sweep && (i & 15) === 0) filt.set(o.type!, freqAt(i / sr, f0, f1, o.glide, dur), q, sr);
      s = filt.run(s);
    }
    if (i < aN) e = i / aN; else if (i === aN) e = 1; else e *= kd;
    let g = o.amp * e;
    if (i >= len - fade) g *= (len - i) / fade;
    out[start + i] += s * g;
  }
}

/** tanh saturation, keeping small signals at about their level. */
export function drive(out: Float32Array, k: number): void {
  const n = 1 / Math.tanh(k);
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * k) * n;
}

/** A static filter over the whole buffer. */
export function filter(out: Float32Array, sr: number, type: FType, f: number, q = 0.707, gainDb = 0): void {
  const b = new Biquad().set(type, f, q, sr, gainDb);
  for (let i = 0; i < out.length; i++) out[i] = b.run(out[i]);
}

/** Short fades at both ends (no clicks), and the tail trimmed below -70 dBFS of the peak. */
export function finish(out: Float32Array, sr: number): Float32Array {
  filter(out, sr, 'hp', 22, 0.6); // no DC or inaudible sub left by saturated thumps
  let peak = 0;
  for (let i = 0; i < out.length; i++) { const v = Math.abs(out[i]); if (v > peak) peak = v; }
  const floor = peak * 3.2e-4;
  let last = out.length - 1;
  while (last > 0 && Math.abs(out[last]) < floor) last--;
  const len = Math.min(out.length, last + Math.floor(0.01 * sr));
  const res = len < out.length ? out.slice(0, len) : out;
  const fo = Math.min(res.length, Math.floor(0.006 * sr));
  for (let i = 0; i < fo; i++) res[res.length - 1 - i] *= i / fo;
  return res;
}
