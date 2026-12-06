// Shared small pieces: age badge, portrait, tier numeral chip, long-press, gold price.
import type { ComponentChild } from 'preact';
import { useRef } from 'preact/hooks';
import { GoldI } from './glyphs';
import { AGE_NAMES, clampAge, fmt, readable } from './helpers';
import type { Portrait as PortraitT } from './types';

/**
 * Age badge: six pips, age 1 to 6, the filled ones up to this age.
 *  - xs: 3 px pips, no label (on the board, under a tower)
 *  - sm: 5 px pips, optional short label ("BRONZE")
 *  - md: 7 px pips with short label
 *  - lg: 10 px pips with "Bronze Age" and "Age 2 of 6"
 */
export function AgeBadge({ age, size = 'sm', colour, label, pips = true }: {
  age: number;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  /** Outline / pip colour; defaults to the neutral text colour. Role colours work well. */
  colour?: string;
  /** Show the age name (default: on for md and lg, off for xs and sm). */
  label?: boolean;
  /** Show the pips (default true). A chip with only the name: pips={false} label. */
  pips?: boolean;
}) {
  const a = clampAge(age);
  const showLabel = label ?? (size === 'md' || size === 'lg');
  const c = colour ? readable(colour, '#0E1420') : undefined;
  return (
    <span class={`ag-badge ag-badge-${size}`} style={c ? { '--bc': c } : undefined}
      role="img" aria-label={`${AGE_NAMES[a]} Age, age ${a + 1} of 6`}>
      {pips && (
        <span class="ag-badge-pips" aria-hidden="true">
          {AGE_NAMES.map((_, i) => <i key={i} class={i <= a ? 'on' : ''} />)}
        </span>
      )}
      {showLabel && size !== 'lg' && <span class="ag-badge-name" aria-hidden="true">{AGE_NAMES[a].toUpperCase()}</span>}
      {showLabel && size === 'lg' && (
        <span class="ag-badge-lg" aria-hidden="true">
          <span class="ag-badge-name">{AGE_NAMES[a]} Age</span>
          <span class="ag-badge-sub">Age {a + 1} of 6</span>
        </span>
      )}
    </span>
  );
}

/** Tower portrait on its role ring. */
export function Portrait({ src, colour, size = 44, alt = '' }: { src?: PortraitT; colour: string; size?: number; alt?: string }) {
  return (
    <span class="ag-portrait" style={{ '--rc': colour, width: `${size}px`, height: `${size}px` }}>
      {typeof src === 'string' ? <img src={src} alt={alt} draggable={false} /> : (src as ComponentChild) ?? null}
    </span>
  );
}

/** Roman tier numeral chip ("II"). */
export function Numeral({ n, tint }: { n: string; tint: string }) {
  return <span class="ag-num" style={{ '--pt': readable(tint) }}>{n}</span>;
}

export function Price({ v, poor }: { v: number; poor?: boolean }) {
  return <span class={'ag-price' + (poor ? ' poor' : '')}><GoldI size={11} />{fmt(v)}</span>;
}

/**
 * Long-press (0.5 s) as a shortcut; the normal tap still runs onClick. After a long press the click
 * that follows is swallowed so one gesture never does both.
 */
export function useLongPress(onLong: (() => void) | undefined, ms = 500) {
  const timer = useRef<number | null>(null);
  const fired = useRef(false);
  const start = useRef<[number, number]>([0, 0]);
  const clear = () => { if (timer.current !== null) { clearTimeout(timer.current); timer.current = null; } };
  if (!onLong) return {};
  return {
    onPointerDown: (e: PointerEvent) => {
      fired.current = false;
      start.current = [e.clientX, e.clientY];
      clear();
      timer.current = window.setTimeout(() => { fired.current = true; onLong(); }, ms);
    },
    onPointerMove: (e: PointerEvent) => {
      if (Math.hypot(e.clientX - start.current[0], e.clientY - start.current[1]) > 10) clear();
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onPointerLeave: clear,
    onContextMenu: (e: Event) => e.preventDefault(),
    onClickCapture: (e: Event) => { if (fired.current) { e.stopPropagation(); e.preventDefault(); fired.current = false; } },
  };
}
