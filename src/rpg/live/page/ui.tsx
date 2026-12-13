// Small pieces every section uses. Owner: PAGE.
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { drawFrameStrip, ms, type FrameStats } from './measure';

/** Where a number comes from: measured here and now, or counted when the page was built. */
export function Tag({ kind }: { kind: 'measured' | 'counted' | 'estimated' }): JSX.Element {
  return <span class={`lp-tag ${kind === 'measured' ? 'm' : kind === 'counted' ? 'c' : ''}`}>{kind === 'measured' ? 'measured here' : kind === 'counted' ? 'counted at build' : 'estimated'}</span>;
}

export function Seg<T extends string | number>({ value, options, label, onChange, disabled }: { value: T; options: readonly T[]; label?: (v: T) => string; onChange: (v: T) => void; disabled?: boolean }): JSX.Element {
  return (
    <div class="lp-seg" role="group">
      {options.map((o) => (
        <button type="button" key={String(o)} class={`lp-btn${o === value ? ' is-on' : ''}`} aria-pressed={o === value} disabled={disabled} onClick={() => onChange(o)}>
          {label ? label(o) : String(o)}
        </button>
      ))}
    </div>
  );
}

/** An async job with a busy line and its error in plain words. A second call while one runs is ignored, unless
 *  `latest` is set: then it runs too, and only the latest call's end clears the busy line (a newer choice wins). */
export function useJob(): { busy: string | null; error: string | null; run: (label: string, f: () => Promise<void>, latest?: boolean) => Promise<void> } {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  const running = useRef(0);
  const last = useRef(0);
  useEffect(() => () => { alive.current = false; }, []);
  const run = async (label: string, f: () => Promise<void>, latest = false) => {
    if (running.current > 0 && !latest) return;
    const id = ++last.current;
    running.current++;
    setBusy(label); setError(null);
    try { await f(); } catch (e) { if (alive.current && id === last.current) setError(plainError(e)); }
    running.current--;
    if (alive.current && id === last.current) setBusy(null);
  };
  return { busy, error, run };
}

export function plainError(e: unknown): string {
  const code = (e as { code?: string })?.code;
  const m = e instanceof Error ? e.message : String(e);
  return code ? `${m} (${code})` : m;
}

export function Busy({ text }: { text: string | null }): JSX.Element | null {
  return text ? <p class="lp-busy" role="status">{text}</p> : null;
}
export function Err({ text }: { text: string | null }): JSX.Element | null {
  return text ? <p class="lp-warn" role="alert">{text}</p> : null;
}

export function Section({ id, n, title, children }: { id: string; n: number; title: string; children: ComponentChildren }): JSX.Element {
  return (
    <section class="lp-sec" id={id} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>{n}. {title}</h2>
      {children}
    </section>
  );
}

/** One frame recording: the numbers and a strip of every frame's time. */
export function FrameBox({ title, f }: { title: string; f: FrameStats }): JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (ref.current) drawFrameStrip(ref.current, f.times); }, [f]);
  return (
    <div>
      <div class="lp-cap"><b>{title}</b></div>
      <div class="lp-kv">
        <span>Frames</span><span>{f.frames} in {f.seconds.toFixed(1)} s</span>
        <span>Longest frame</span><span>{ms(f.longest)}</span>
        <span>Over 33 ms</span><span>{f.over33}</span>
        <span>Over 50 ms</span><span>{f.over50}</span>
        <span>Average</span><span>{ms(f.average)}</span>
        <span>Median</span><span>{ms(f.median)}</span>
        <span>Page's own work, median</span><span>{ms(f.workMedian)}</span>
        <span>Page's own work, worst</span><span>{ms(f.workWorst)}</span>
      </div>
      <canvas ref={ref} class="lp-strip" aria-label="Every frame's time as a bar; lines at 16.7, 33 and 50 ms" />
    </div>
  );
}

export function frameLines(name: string, f: FrameStats): string[] {
  return [`${name}: ${f.frames} frames in ${f.seconds.toFixed(1)} s; longest ${ms(f.longest)}; over 33 ms ${f.over33}; over 50 ms ${f.over50}; average ${ms(f.average)}; median ${ms(f.median)}; page work median ${ms(f.workMedian)}, worst ${ms(f.workWorst)}`];
}
