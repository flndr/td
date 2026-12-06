// A small line chart over waves 1..N on a log scale (one series, plain SVG, no library). Shaded bands mark the
// world ages, dots the champion and age-boss waves; a crosshair follows the mouse; a tap picks the wave.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { AgeSpan } from './data';
import { num } from './text';

export interface CurvePt { w: number; v: number; mark: 0 | 1 | 2 }

interface Props {
  title: string;
  color: string;
  points: CurvePt[];
  wave: number;
  spans: AgeSpan[];
  onPick: (w: number) => void;
}

const H = 230;
const PAD = { l: 46, r: 12, t: 22, b: 24 };
const SHORT = ['St', 'Br', 'Me', 'In', 'Mo', 'Fu'];
/** Axis label for 10^p (p a multiple of 3), with the game's suffixes. */
const SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi'];
function tickLabel(p: number): string { const i = p / 3; return i >= 0 && i < SUFFIX.length ? '1' + SUFFIX[i] : '1e' + p; }

export function Curve({ title, color, points, wave, spans, onPick }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(340);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(260, Math.round(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = points.length;
  const vals = points.map((p) => Math.log10(Math.max(1e-9, p.v)));
  const lo = Math.floor(Math.min(...vals) / 3) * 3;
  const hi = Math.ceil(Math.max(...vals) / 3) * 3 || lo + 3;
  const x = (w: number) => PAD.l + ((w - 1) / Math.max(1, n - 1)) * (W - PAD.l - PAD.r);
  const y = (lv: number) => PAD.t + (1 - (lv - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
  const d = points.map((p, i) => (i ? 'L' : 'M') + x(p.w).toFixed(1) + ' ' + y(vals[i]).toFixed(1)).join('');
  const ticks: number[] = [];
  for (let t = lo; t <= hi; t += 3) ticks.push(t);
  const short = W < 460;

  const waveAt = (clientX: number): number => {
    const r = host.current!.getBoundingClientRect();
    const f = (clientX - r.left - PAD.l) / (W - PAD.l - PAD.r);
    return Math.max(1, Math.min(n, Math.round(1 + f * (n - 1))));
  };
  const cur = points[Math.max(0, Math.min(n - 1, wave - 1))];
  const hv = hover !== null ? points[hover - 1] : null;

  return (
    <figure class="en-chart">
      <figcaption>
        <span>{title}</span>
        <span class="en-chart-val s-num">Wave {(hv ?? cur).w}: <b>{num((hv ?? cur).v)}</b></span>
      </figcaption>
      <div ref={host} class="en-chart-box"
        onPointerMove={(e) => { if (e.pointerType === 'mouse') setHover(waveAt(e.clientX)); }}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => onPick(waveAt(e.clientX))}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}, waves 1 to ${n}; wave ${wave}: ${num(cur.v)}`}>
          {spans.map((s, i) => (
            <g key={s.id}>
              {i % 2 === 1 && <rect x={x(s.first) - 0.5} y={PAD.t} width={x(Math.min(n, s.last)) - x(s.first) + 1} height={H - PAD.t - PAD.b} class="en-band" />}
              <text x={(x(s.first) + x(Math.min(n, s.last))) / 2} y={PAD.t - 8} class="en-ax" text-anchor="middle">{short ? SHORT[s.ix] : s.name.replace(' Age', '')}</text>
            </g>
          ))}
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} class="en-grid" />
              <text x={PAD.l - 6} y={y(t) + 4} class="en-ax" text-anchor="end">{tickLabel(t)}</text>
            </g>
          ))}
          {[1, 50, 100, 150, n].map((w) => (
            <text key={w} x={x(w)} y={H - 6} class="en-ax" text-anchor={w === 1 ? 'start' : w === n ? 'end' : 'middle'}>{w}</text>
          ))}
          <path d={d} fill="none" stroke={color} stroke-width="2" stroke-linejoin="round" />
          {points.map((p, i) => p.mark === 2 ? <circle key={p.w} cx={x(p.w)} cy={y(vals[i])} r="4" fill={color} class="en-dot" /> : null)}
          <line x1={x(cur.w)} x2={x(cur.w)} y1={PAD.t} y2={H - PAD.b} class="en-cur" />
          <circle cx={x(cur.w)} cy={y(vals[cur.w - 1])} r="5" fill={color} class="en-dot" />
          {hv && <line x1={x(hv.w)} x2={x(hv.w)} y1={PAD.t} y2={H - PAD.b} class="en-hov" />}
        </svg>
      </div>
    </figure>
  );
}
