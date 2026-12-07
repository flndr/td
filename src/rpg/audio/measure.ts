// Measuring rendered sounds: since nobody here can listen, levels are set by numbers. Loudness is a K-weighted
// RMS (the weighting of loudness meters: a high-pass near 38 Hz and a +4 dB shelf above 1.7 kHz) over the loudest
// 100 ms window, in dB relative to full scale: about the "momentary loudness" of a meter. Used when the buffers
// are made (to normalise each sound to its target) and by the dev page and the tests to report.
import { Biquad } from './dsp';

export interface Measure {
  /** Seconds until the sound falls below -60 dB of its peak for good. */
  length: number;
  /** Sample peak, dBFS. */
  peak: number;
  /** Loudest 100 ms, K-weighted, dB (LUFS-like). */
  loudness: number;
  /** Spectral centroid, Hz. */
  centroid: number;
}

export function dB(x: number): number { return x > 0 ? 20 * Math.log10(x) : -200; }
export function fromDb(d: number): number { return Math.pow(10, d / 20); }

export function peakOf(x: Float32Array): number {
  let p = 0;
  for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > p) p = v; }
  return p;
}

/** Momentary loudness: K-weighted RMS of the loudest `win`-second window (10 ms hop), dB. */
export function loudness(x: Float32Array, sr: number, win = 0.1): number {
  const hs = new Biquad().set('hs', 1681.97, 0.7072, sr, 4.0);
  const hp = new Biquad().set('hp', 38.14, 0.5003, sr);
  const n = x.length, w = Math.max(1, Math.floor(win * sr)), hop = Math.max(1, Math.floor(0.01 * sr));
  const sq = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) { const y = hp.run(hs.run(x[i])); sq[i + 1] = sq[i] + y * y; }
  let best = 0;
  if (n <= w) best = sq[n] / w;
  else for (let i = 0; i + w <= n; i += hop) { const m = (sq[i + w] - sq[i]) / w; if (m > best) best = m; }
  return best > 0 ? 10 * Math.log10(best) - 0.691 : -200;
}

/** Spectral centroid from 2048-point frames (Hann), weighted by power (the dominant part of the sound). */
export function centroid(x: Float32Array, sr: number): number {
  const N = 2048, re = new Float64Array(N), im = new Float64Array(N);
  let num = 0, den = 0;
  const hop = N / 2;
  for (let s = 0; s < Math.max(1, x.length - N / 4); s += hop) {
    for (let i = 0; i < N; i++) {
      const v = s + i < x.length ? x[s + i] : 0;
      re[i] = v * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1))); im[i] = 0;
    }
    fft(re, im);
    for (let k = 1; k < N / 2; k++) {
      const m = re[k] * re[k] + im[k] * im[k];
      num += m * (k * sr) / N; den += m;
    }
  }
  return den > 0 ? num / den : 0;
}

function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ar = re[i + k], ai = im[i + k];
        const br = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
        const bi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ar + br; im[i + k] = ai + bi;
        re[i + k + len / 2] = ar - br; im[i + k + len / 2] = ai - bi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

export function lengthOf(x: Float32Array, sr: number): number {
  const floor = peakOf(x) * 1e-3;
  let last = x.length - 1;
  while (last > 0 && Math.abs(x[last]) < floor) last--;
  return (last + 1) / sr;
}

export function measure(x: Float32Array, sr: number): Measure {
  return { length: lengthOf(x, sr), peak: dB(peakOf(x)), loudness: loudness(x, sr), centroid: centroid(x, sr) };
}
