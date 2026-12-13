// Measuring on the device: times with performance.now(), repeated runs reduced to the first (which includes
// compiling shaders and warming up) apart from the later ones (their median and worst), and frame recordings
// (every frame's time, the longest, those over 33 and 50 ms). Owner: PAGE.

export interface Timing {
  /** Every run in order, ms. */
  runs: number[];
  /** The first run (cold: shaders compiled, code warmed). */
  first: number;
  /** Median and worst of the later runs (NaN with a single run). */
  median: number;
  worst: number;
}

export function median(xs: readonly number[]): number {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function timing(runs: number[]): Timing {
  const rest = runs.slice(1);
  return { runs, first: runs[0] ?? NaN, median: median(rest), worst: rest.length ? Math.max(...rest) : NaN };
}

export const ms = (x: number, d = 1): string => (!Number.isFinite(x) ? 'none' : x >= 10000 ? `${(x / 1000).toFixed(1)} s` : `${x.toFixed(x >= 100 ? 0 : d)} ms`);
export const sec = (x: number): string => `${(x / 1000).toFixed(x >= 10000 ? 1 : 2)} s`;
export function bytes(n: number): string {
  if (!Number.isFinite(n)) return 'none';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} kB`;
  return `${(n / 1048576).toFixed(n < 10485760 ? 2 : 1)} MB`;
}
export const exactBytes = (n: number): string => `${n.toLocaleString('en-GB')} bytes`;

/** Lets the page breathe between runs (the browser paints, the spinner turns). */
export function nextFrame(): Promise<number> { return new Promise((ok) => requestAnimationFrame(ok)); }
export async function settle(frames = 2): Promise<void> { for (let i = 0; i < frames; i++) await nextFrame(); }

/* ---------------------------------------------------------------- frames */

export interface FrameStats {
  frames: number;
  seconds: number;
  /** Every frame's time (between two animation frames), ms. */
  times: number[];
  longest: number;
  over33: number;
  over50: number;
  average: number;
  median: number;
  /** Work done inside the page's own frame callback (fight and drawing, or the turning towers), ms: median and worst. */
  workMedian: number;
  workWorst: number;
}

export function frameStats(times: number[], work: number[]): FrameStats {
  const total = times.reduce((a, b) => a + b, 0);
  return {
    frames: times.length, seconds: total / 1000, times,
    longest: times.length ? Math.max(...times) : NaN,
    over33: times.filter((t) => t > 33.4).length,
    over50: times.filter((t) => t > 50).length,
    average: times.length ? total / times.length : NaN,
    median: median(times),
    workMedian: median(work), workWorst: work.length ? Math.max(...work) : NaN,
  };
}

/** Runs `tick(dtSeconds)` on every animation frame for `seconds` and records every frame's time and the work
 *  inside tick. `stop()` (optional) ends early. */
export function recordFrames(seconds: number, tick: (dt: number) => void, stop?: () => boolean): Promise<FrameStats> {
  return new Promise((ok) => {
    const times: number[] = [], work: number[] = [];
    let last = -1, t0 = -1;
    const loop = (now: number) => {
      if (last >= 0) times.push(now - last); else t0 = now;
      const dt = last >= 0 ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
      last = now;
      const a = performance.now();
      tick(dt);
      work.push(performance.now() - a);
      if (now - t0 >= seconds * 1000 || stop?.()) { ok(frameStats(times, work)); return; }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
}

/** A small strip of frame times (one bar a frame, lines at 16.7, 33 and 50 ms) drawn into a canvas. */
export function drawFrameStrip(c: HTMLCanvasElement, times: readonly number[]): void {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const W = c.clientWidth || 300, H = c.clientHeight || 60;
  c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
  const g = c.getContext('2d');
  if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  const top = 80, y = (v: number) => H - (Math.min(top, v) / top) * H;
  for (const [v, col] of [[16.7, 'rgba(111,227,154,0.45)'], [33.4, 'rgba(255,201,64,0.55)'], [50, 'rgba(255,138,153,0.6)']] as const) {
    g.fillStyle = col; g.fillRect(0, Math.round(y(v)), W, 1);
  }
  const n = times.length;
  if (!n) return;
  const bw = W / n;
  for (let i = 0; i < n; i++) {
    const t = times[i];
    g.fillStyle = t > 50 ? '#ff8a99' : t > 33.4 ? '#ffc940' : '#2fe0ff';
    g.fillRect(i * bw, y(t), Math.max(0.6, bw - (bw > 2 ? 0.4 : 0)), H - y(t));
  }
}
