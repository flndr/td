// The lab's own small charts (owner: LAB): horizontal bars (stacked by part) and line curves. They draw numbers of
// a RunResult exactly as they are; no figure is computed here. Colours by series in a fixed order (validated for the
// dark surface), a legend for two or more series, values in text colours, a tooltip on every mark.
import { useEffect, useRef, useState } from 'preact/hooks';
import { fmt } from './bits';

export interface Series { name: string; slot: number }

function Legend({ series }: { series: Series[] }) {
  if (series.length < 2) return null;
  return (
    <div class="legend">
      {series.map((s) => <span key={s.name}><i class={`sw s${s.slot}`} aria-hidden="true" />{s.name}</span>)}
    </div>
  );
}

/** One bar per row, each split into its parts; the total at the bar's end. */
export function StackBars({ rows, series, unit = '', caption }: { rows: { label: string; parts: number[]; tip?: string }[]; series: Series[]; unit?: string; caption?: string }) {
  const max = Math.max(1e-9, ...rows.map((r) => r.parts.reduce((a, b) => a + Math.max(0, b), 0)));
  return (
    <figure class="chart">
      {caption ? <figcaption>{caption}</figcaption> : null}
      <Legend series={series} />
      <div class="bars">
        {rows.map((r, i) => {
          const total = r.parts.reduce((a, b) => a + Math.max(0, b), 0);
          const tip = [r.label, ...series.map((s, k) => `${s.name}: ${fmt(r.parts[k], unit)}`), ...(series.length > 1 ? [`total: ${fmt(total, unit)}`] : []), ...(r.tip ? [r.tip] : [])].join('\n');
          return (
            <div class="brow" key={i}>
              <div class="bl" title={r.label}>{r.label}</div>
              <div class="bt" data-tip={tip} tabIndex={0} aria-label={tip.replace(/\n/g, '; ')}>
                <div class="bf" style={{ width: `${(100 * total) / max}%` }}>
                  {r.parts.map((v, k) => (v > 0 ? <span key={k} class={`seg s${series[k].slot}`} style={{ flexGrow: v }} /> : null))}
                </div>
                <span class="bv">{fmt(total, unit)}</span>
              </div>
            </div>
          );
        })}
      </div>
    </figure>
  );
}

/** Lines over a shared x (waves), one axis; a crosshair shows every line's value. */
export function Lines({ x, series, values, unit = '', xLabel, caption }: { x: number[]; series: Series[]; values: (number | null)[][]; unit?: string; xLabel: string; caption?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(260, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const phone = w < 520;
  const H = phone ? 200 : 240, ml = phone ? 46 : 58, mr = 14, mt = 10, mb = 34;
  const pw = w - ml - mr, ph = H - mt - mb;
  const all = values.flat().filter((v): v is number => v !== null);
  let lo = Math.min(0, ...all), hi = Math.max(1, ...all);
  const ticks = niceTicks(lo, hi, phone ? 4 : 5);
  lo = ticks[0]; hi = ticks[ticks.length - 1];
  const n = x.length;
  const X = (i: number) => ml + (n <= 1 ? pw / 2 : (i * pw) / (n - 1));
  const Y = (v: number) => mt + ph - ((v - lo) / (hi - lo || 1)) * ph;
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(pw / 34))));
  const move = (e: PointerEvent) => {
    const svg = e.currentTarget as SVGElement;
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) * w) / r.width;
    setAt(Math.max(0, Math.min(n - 1, Math.round((px - ml) / (n <= 1 ? 1 : pw / (n - 1))))));
  };
  return (
    <figure class="chart">
      {caption ? <figcaption>{caption}</figcaption> : null}
      <Legend series={series} />
      <div ref={box} class="plot">
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={caption ?? xLabel} onPointerMove={move} onPointerLeave={() => setAt(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={ml} x2={w - mr} y1={Y(t)} y2={Y(t)} class="grid" />
              <text x={ml - 6} y={Y(t) + 4} text-anchor="end" class="ax">{fmt(t, unit)}</text>
            </g>
          ))}
          {x.map((v, i) => (i % every === 0 ? <text key={i} x={X(i)} y={mt + ph + 16} text-anchor="middle" class="ax">{v}</text> : null))}
          <text x={ml + pw / 2} y={H - 3} text-anchor="middle" class="ax">{xLabel}</text>
          {series.map((s, k) => {
            const pts = values[k].map((v, i) => (v === null ? null : `${X(i)},${Y(v)}`)).filter(Boolean).join(' ');
            return <polyline key={s.name} points={pts} class={`ln s${s.slot}`} />;
          })}
          {at !== null ? <line x1={X(at)} x2={X(at)} y1={mt} y2={mt + ph} class="xh" /> : null}
          {at !== null ? series.map((s, k) => (values[k][at] !== null ? <circle key={s.name} cx={X(at)} cy={Y(values[k][at]!)} r={4} class={`dot s${s.slot}`} /> : null)) : null}
        </svg>
        {at !== null ? (
          <div class="ctip" style={{ left: `${Math.min(w - 170, X(at) + 10)}px` }}>
            <div class="r">{xLabel} {x[at]}</div>
            {series.map((s, k) => <div key={s.name}><i class={`sw s${s.slot}`} aria-hidden="true" /><b>{fmt(values[k][at], unit)}</b> {s.name}</div>)}
          </div>
        ) : null}
      </div>
    </figure>
  );
}

function niceTicks(lo: number, hi: number, n: number): number[] {
  if (lo === hi) { lo -= 1; hi += 1; }
  const span = hi - lo;
  let step = Math.pow(10, Math.floor(Math.log10(span / n)));
  const err = span / n / step;
  if (err >= 7.5) step *= 10; else if (err >= 3.5) step *= 5; else if (err >= 1.5) step *= 2;
  const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step;
  const out: number[] = [];
  for (let v = a; v <= b + step / 2; v += step) out.push(+v.toPrecision(12));
  return out;
}
