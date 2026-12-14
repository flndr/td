// Frame records for the read-out and the measured runs: per frame the time since the last frame, the milliseconds of
// JavaScript in the fight's step and in the drawing, sprites and draw calls.
export interface FrameRec { t: number; gap: number; fight: number; draw: number; sprites: number; calls: number; /** pictures drawn additively (Today) */ adds: number }

export class Frames {
  private recs: FrameRec[] = [];
  push(r: FrameRec): void {
    this.recs.push(r);
    const cut = r.t - 6000;
    let i = 0;
    while (i < this.recs.length && this.recs[i].t < cut) i++;
    if (i) this.recs.splice(0, i);
  }
  clear(): void { this.recs.length = 0; }
  /** Frames a second (mean of the last second), the slowest frame of the last five seconds, mean ms over the last second. */
  now(t: number): { fps: number; slowest: number; fight: number; draw: number; sprites: number; calls: number; adds: number } {
    let n = 0, fight = 0, draw = 0, sprites = 0, calls = 0, adds = 0, slowest = 0;
    for (const r of this.recs) {
      if (r.t >= t - 5000 && r.gap > slowest) slowest = r.gap;
      if (r.t < t - 1000) continue;
      n++; fight += r.fight; draw += r.draw; sprites += r.sprites; calls += r.calls; adds += r.adds;
    }
    const d = Math.max(1, n);
    return { fps: n, slowest, fight: fight / d, draw: draw / d, sprites: sprites / d, calls: calls / d, adds: adds / d };
  }
}

export interface RunStats { frames: number; fps: number; p50: number; p95: number; slowest: number; fight: number; draw: number; draw95: number; sprites: number; calls: number; adds: number }

export function summarise(recs: FrameRec[]): RunStats {
  const n = Math.max(1, recs.length);
  const gaps = recs.map((r) => r.gap).sort((a, b) => a - b);
  const draws = recs.map((r) => r.draw).sort((a, b) => a - b);
  const q = (a: number[], p: number): number => (a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : 0);
  const span = recs.length > 1 ? (recs[recs.length - 1].t - recs[0].t) / 1000 : 1;
  const sum = (k: keyof FrameRec): number => recs.reduce((s, r) => s + r[k], 0);
  return {
    frames: recs.length, fps: span > 0 ? (recs.length - 1) / span : 0, p50: q(gaps, 0.5), p95: q(gaps, 0.95), slowest: gaps[gaps.length - 1] ?? 0,
    fight: sum('fight') / n, draw: sum('draw') / n, draw95: q(draws, 0.95), sprites: sum('sprites') / n, calls: sum('calls') / n, adds: sum('adds') / n,
  };
}

export const ms = (x: number): string => (x >= 10 ? x.toFixed(0) : x.toFixed(1));
