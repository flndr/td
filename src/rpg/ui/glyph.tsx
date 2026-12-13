// Line icons for every GlyphId in the contract. One family: a 24 x 24 grid, 1.8 px round strokes in
// currentColor, small solid accents only where a shape needs weight. Drawn for this game; no borrowed set.
import type { JSX } from 'preact';
import type { GlyphId } from '../contract';

type Part = string | { d: string; fill?: boolean; w?: number; dash?: string };

/** Each glyph: SVG path data. A string is a stroked outline; `fill` marks a small solid part. */
const P: Record<GlyphId, Part[]> = {
  // weapons
  gunner: [
    'M4 20V10.5c0-2.6 1-4.4 2-5.5 1 1.1 2 2.9 2 5.5V20z',
    'M10 20V10.5c0-2.6 1-4.4 2-5.5 1 1.1 2 2.9 2 5.5V20z',
    'M16 20V10.5c0-2.6 1-4.4 2-5.5 1 1.1 2 2.9 2 5.5V20z',
    'M4 16.5h4M10 16.5h4M16 16.5h4',
  ],
  cannon: ['M4.5 14.5 16.8 7.4l2.3 4-12.3 7.1z', 'M18.6 5.6l2.6 4.5', { d: 'M8.6 20.6a3.2 3.2 0 1 0 0-.01z' }, 'M3 21h11'],
  missile: [
    'M20 4l-1.2 5.2-7.6 7.6-4-4 7.6-7.6z',
    'M7.2 12.8 4 13.4l-.6 3.2 3.4-1.4M11.2 16.8l-.6 3.2-3.2.6 1.4-3.4',
    { d: 'M5.6 18.4 3 21', w: 2.4 },
    'M14.5 7.2l2.3 2.3',
  ],
  railgun: ['M3 7.5h18M3 16.5h18', 'M6 5v5M10 5v5M6 14v5M10 14v5', { d: 'M13 12l2.5-2 5 2-5 2z', fill: true }, 'M3 12h7'],
  arc: ['M13.5 2.5 5.5 13.5h5.5l-1.5 8 8-11h-5.5z'],
  beam: [{ d: 'M3.5 8h5v8h-5z' }, 'M8.5 10l2 1v2l-2 1', { d: 'M10.5 12H21', w: 3 }, 'M17 8.5l2-1.5M17 15.5l2 1.5'],
  // a round shot in its glow, flying up and to the right with a short tail
  plasma: [
    { d: 'M15 5.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 1 0 0-6.4z', fill: true }, 'M15 2.8a6.2 6.2 0 1 0 0 12.4 6.2 6.2 0 1 0 0-12.4z',
    'M3.5 20.5l5.2-5.2', 'M3 15.2l3-3', 'M8.8 21l3-3',
  ],

  // attributes
  damage: ['M12 2.5l2.6 10.5L12 16l-2.6-3z', 'M6.5 16h11', 'M12 16v5.5', 'M10 21.5h4'],
  rate: ['M3.5 6.5 9 12l-5.5 5.5', 'M9.5 6.5 15 12l-5.5 5.5', 'M15.5 6.5 21 12l-5.5 5.5'],
  range: [{ d: 'M5 19h.01', w: 4 }, 'M11 19a6 6 0 0 0-6-6', 'M16 19A11 11 0 0 0 5 8', 'M21 19A16 16 0 0 0 5 3'],
  crit: ['M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16z', 'M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4', { d: 'M12 9.5l2.5 2.5-2.5 2.5-2.5-2.5z', fill: true }],
  critDamage: ['M12 2.5l8.5 9.5-8.5 9.5L3.5 12z', 'M12 2.5l-1.5 6 3 2.5-2.5 4 1 6.5'],
  speed: [{ d: 'M17 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 1 0 0-7.6z', fill: true }, 'M3 8.5h9M5 12h7M3 15.5h9'],
  pierce: ['M2.5 12h17', 'M15.5 7.5 20.5 12l-5 4.5', 'M9 4v5.5M9 14.5V20'],
  armor: ['M4 7.5 12 4l8 3.5v4L12 8l-8 3.5z', 'M4 14 12 10.5l8 3.5v4L12 14.5 4 18z'],
  blast: ['M12 2.5l2 5.5 5.5-2-2.5 5 5 2-5 2 2.5 5-5.5-2-2 5.5-2-5.5-5.5 2 2.5-5-5-2 5-2-2.5-5 5.5 2z'],
  radius: [{ d: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7z', dash: '2 2' }, 'M4 4l3.5 3.5M20 4l-3.5 3.5M4 20l3.5-3.5M20 20l-3.5-3.5', 'M4 7.5V4h3.5M20 7.5V4h-3.5M4 16.5V20h3.5M20 16.5V20h-3.5'],
  split: ['M2.5 12H10', 'M10 12l8.5-6.5M10 12h8.5M10 12l8.5 6.5', { d: 'M19.5 5.5h.01M19.5 12h.01M19.5 18.5h.01', w: 3.4 }],

  // mechanics
  multi: ['M3 6h11M3 12h11M3 18h11', { d: 'M17.5 6h.01M17.5 12h.01M17.5 18h.01', w: 4.4 }],
  homing: ['M3.5 20C4.5 11 10 6.5 16 7.5', 'M13.5 4.5 17 7.6l-3.2 3.2', 'M19 13.5a2.5 2.5 0 1 0 .01 0z', 'M19 11v-1M19 18v1M16.5 16h-1M22.5 16h-1'],
  chain: [
    { d: 'M5 18.5h.01M12 6h.01M19 15h.01', w: 4.6 },
    'M6 16.5l1.8-3.5 1 1.5L11 8',
    'M13.5 7.5l1.7 3.8 1.3-1.1 1.6 3.3',
  ],
  charge: ['M3.5 7.5h14a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-14a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1z', 'M18.5 10.5h2v3h-2', { d: 'M11.5 8.8 7.5 12.6h3l-1 2.6 4-3.8h-3z', fill: true }],
  focus: ['M2.5 5 12 12 2.5 19', 'M2.5 12H12', { d: 'M15 12h6.5', w: 3 }, 'M12 9.5v5'],
  heat: [
    'M7 21c-2-2.5 2-4.5 0-7s2-4.5 0-7',
    'M12 21c-2-2.5 2-4.5 0-7s2-4.5 0-7s2-3 0-4.5',
    'M17 21c-2-2.5 2-4.5 0-7s2-4.5 0-7',
  ],
  spin: [
    { d: 'M12 10a2 2 0 1 0 0 4 2 2 0 1 0 0-4z', fill: true },
    { d: 'M12 5.2h.01M17.9 8.6h.01M17.9 15.4h.01M12 18.8h.01M6.1 15.4h.01M6.1 8.6h.01', w: 3.6 },
    'M20.5 5.5A10.5 10.5 0 0 0 7 2.6',
    'M3.5 18.5A10.5 10.5 0 0 0 17 21.4',
  ],
  ammo: ['M4 11h16v9.5H4z', 'M6.5 11V7.2c0-1.4.6-2.4 1.25-3 .65.6 1.25 1.6 1.25 3V11', 'M10.75 11V7.2c0-1.4.6-2.4 1.25-3 .65.6 1.25 1.6 1.25 3V11', 'M15 11V7.2c0-1.4.6-2.4 1.25-3 .65.6 1.25 1.6 1.25 3V11', 'M4 15.5h16'],
  reload: ['M19.5 12A7.5 7.5 0 1 1 15.8 5.5', 'M15 2.5l1.2 3.4-3.4 1.2', 'M11 16.5v-4.3c0-1.4.5-2.2 1-2.7.5.5 1 1.3 1 2.7v4.3z'],
  target: ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 1 0 0-17z', 'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 1 0 0-9z', 'M12 1v5M12 18v5M1 12h5M18 12h5', { d: 'M12 12h.01', w: 3 }],
  mark: [{ d: 'M8 2.5h8L12 7.5z', fill: true }, 'M12 10a5.5 5.5 0 1 0 0 11 5.5 5.5 0 1 0 0-11z', { d: 'M12 15.5h.01', w: 3.4 }, 'M4 15.5h2M18 15.5h2'],
  stagger: ['M8.4 10.2l6.8-1.6 1.6 6.8-6.8 1.6z', 'M4.5 8.5c-1.6 2.4-1.6 5.6 0 8', 'M20.5 8.5c1.6 2.4 1.6 5.6 0 8', 'M8.5 4.5l1.75 1.5L12 4.5l1.75 1.5 1.75-1.5'],
  knockback: ['M14 5.5h6.5v13H14z', 'M11 12H2.5', 'M6 8.5 2.5 12 6 15.5', 'M11 7.5v9'],
  burn: ['M12 2.8c2.6 3.6 6.5 6 6.5 11a6.5 6.5 0 0 1-13 0c0-3.2 1.8-4.8 3-6.2.3 2.2 1.2 3.4 2.4 4 .2-3.3.5-5.8 1.1-8.8z', 'M12 21c-1.8 0-3-1.3-3-3 0-1.6 1.5-2.6 2.2-4 1.4 1.4 3.8 2.3 3.8 4 0 1.7-1.2 3-3 3z'],
  shock: ['M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7z', 'M12 1.5l1 2.5-2 1.2 1 2', 'M12 22.5l-1-2.5 2-1.2-1-2', 'M2 9l2.7.4.5 2.3 2 .3', 'M22 15l-2.7-.4-.5-2.3-2-.3'],
  pull: ['M3 3l6 6M21 3l-6 6M3 21l6-6M21 21l-6-6', 'M9 5.5V9H5.5M15 5.5V9h3.5M9 18.5V15H5.5M15 18.5V15h3.5', { d: 'M12 12h.01', w: 4 }],
  trail: [{ d: 'M18 3.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5z', fill: true }, { d: 'M3 21c3-1 3.5-5 7-6.5s4.5-3.5 6-6', dash: '2.5 3' }, { d: 'M10.5 14.5h.01', w: 3.5 }, { d: 'M5.5 19h.01', w: 2.6 }],
  lock: ['M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z', 'M8 11V8a4 4 0 0 1 8 0v3', 'M12 14.5v2.5'],
  overload: ['M3.5 17.5a8.5 8.5 0 1 1 17 0', 'M12 17.5l5.5-6.5', 'M5.5 11.5l1.2.8M12 6.5V8M18.5 11.5l-1.2.8', { d: 'M12 17.5h.01', w: 3.6 }, 'M3.5 21h17'],
  shield: ['M12 2.5l8 3v6c0 5-3.5 8.6-8 10-4.5-1.4-8-5-8-10v-6z', 'M12 6.5v11M8 10.5h8'],
  duration: ['M6 3h12M6 21h12', 'M7.5 3c0 5 4.5 6.5 4.5 9s-4.5 4-4.5 9', 'M16.5 3c0 5-4.5 6.5-4.5 9s4.5 4 4.5 9', { d: 'M9.5 19.5 12 16.5l2.5 3z', fill: true }],
  cooldown: ['M12 5.5a7.75 7.75 0 1 0 0 15.5 7.75 7.75 0 1 0 0-15.5z', 'M10 2.5h4M12 2.5v3', 'M12 13.25l3.2-3.2', 'M18.5 5.5l1.5 1.5'],
  gateway: ['M5 21V10a7 7 0 0 1 14 0v11', 'M8.5 21v-9.5a3.5 3.5 0 0 1 7 0V21', 'M3 21h18', { d: 'M12 6.2l1 1-1 1-1-1z', fill: true }],
  star: ['M12 2.8l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.6 6.4 19.8l1.3-6.2L3 9.3l6.3-.7z'],
};

export function Glyph(props: { id: GlyphId; size?: number; class?: string }): JSX.Element {
  const size = props.size ?? 24;
  const parts = P[props.id] ?? P.star;
  return (
    <svg class={props.class} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
      {parts.map((p, i) => typeof p === 'string'
        ? <path key={i} d={p} />
        : <path key={i} d={p.d} fill={p.fill ? 'currentColor' : 'none'} stroke-width={p.w} stroke-dasharray={p.dash} />)}
    </svg>
  );
}

/** Every glyph id, for the dev page's icon sheet. */
export const GLYPH_IDS = Object.keys(P) as GlyphId[];
