// Inline SVG glyphs for the ages interface: path glyphs (from each path's icon_hint), family glyphs,
// status icons and a few interface icons. All drawn on a 20 x 20 grid with currentColor strokes.
import type { JSX } from 'preact';

type G = { size?: number; color?: string; title?: string };

const S = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;

function wrap(body: JSX.Element, { size = 20, color, title }: G) {
  return (
    <svg class="ag-glyph" width={size} height={size} viewBox="0 0 20 20" style={color ? { color } : undefined}
      aria-hidden={title ? undefined : 'true'} role={title ? 'img' : undefined} focusable="false">
      {title && <title>{title}</title>}
      {body}
    </svg>
  );
}

/* ---------- path glyphs, keyed by path id ---------- */
const PATH: Record<string, JSX.Element> = {
  // Shooter
  'shooter.volley': <g {...S}><path d="M10 17V4M10 17L4.5 6M10 17L15.5 6" /><path d="M8 5.5L10 3L12 5.5M3 7.5L4.2 5L6.6 6M17 7.5L15.8 5L13.4 6" /></g>,
  'shooter.hailstorm': <g {...S}><path d="M5 3L3 9M10 3L8 9M15 3L13 9M7.5 11L5.5 17M12.5 11L10.5 17" /></g>,
  'shooter.longshot': <g {...S}><circle cx="11" cy="10" r="4.5" /><path d="M1.5 10H18.5M15.5 7.5L18.5 10L15.5 12.5" /></g>,
  // Bombard
  'bombard.cluster': <g fill="currentColor"><circle cx="10" cy="10" r="2.6" /><circle cx="10" cy="3.4" r="1.8" /><circle cx="16.3" cy="8" r="1.8" /><circle cx="13.9" cy="15.4" r="1.8" /><circle cx="6.1" cy="15.4" r="1.8" /><circle cx="3.7" cy="8" r="1.8" /></g>,
  'bombard.heavy': <g {...S}><circle cx="10" cy="11" r="6.5" /><path d="M10 4.5V2M8 2H12" /><path d="M7 9.5A3.2 3.2 0 0 1 9.5 7.6" /></g>,
  'bombard.siege': <g {...S}><path d="M2 17C4 6 16 6 18 17" stroke-dasharray="2.2 2.4" /><circle cx="10" cy="8.6" r="2" fill="currentColor" /></g>,
  // Snare
  'snare.frost': <g {...S}><path d="M10 2L14 10L10 18L6 10Z" /><path d="M6 10H14M10 2V18" stroke-width="1.2" /></g>,
  'snare.brittle': <g {...S}><path d="M10 2L16.5 4.5V10C16.5 14 13.5 16.5 10 18C6.5 16.5 3.5 14 3.5 10V4.5Z" /><path d="M10 4L8.5 8.5L11.5 10.5L9.5 15" /></g>,
  'snare.tide': <g {...S}><path d="M18 13C15.5 13 15.5 10 13 10S10.5 13 8 13" /><path d="M8 13H3M6 10L3 13L6 16" /><path d="M18 7C15.5 7 15.5 4 13 4S10.5 7 8 7" opacity="0.6" /></g>,
  // Marksman
  'marksman.lance': <g {...S}><path d="M2 10H11M11 10L18 4.5M11 10L18 15.5M11 10H18" /></g>,
  'marksman.executioner': <g {...S}><circle cx="10" cy="10" r="6.5" /><path d="M10 1.5V6M10 14V18.5M1.5 10H6M14 10H18.5" /><circle cx="10" cy="10" r="1.2" fill="currentColor" /></g>,
  'marksman.painter': <g {...S}><circle cx="5" cy="14" r="2.6" fill="currentColor" /><path d="M8.5 12C11 11 12 8 14 6S17.5 3 18 3.5S17 7 15 9S10 12 8.5 12Z" /></g>,
  // Rally
  'rally.drums': <g {...S}><ellipse cx="10" cy="7.5" rx="4.5" ry="1.8" /><path d="M5.5 7.5V13C5.5 14 7.5 14.8 10 14.8S14.5 14 14.5 13V7.5" /><path d="M2 5A9 9 0 0 0 2 15M18 5A9 9 0 0 1 18 15" opacity="0.7" /></g>,
  'rally.banner': <g {...S}><path d="M5 18V2" /><path d="M5 3H16L13 7L16 11H5" /></g>,
  'rally.signal': <g {...S}><path d="M10 9V18M7 18H13M10 9L7 18M10 9L13 18" /><circle cx="10" cy="7.5" r="1.4" fill="currentColor" /><path d="M6.5 4.5A5 5 0 0 0 6.5 10.5M13.5 4.5A5 5 0 0 1 13.5 10.5M4 2.5A8 8 0 0 0 4 12.5M16 2.5A8 8 0 0 1 16 12.5" /></g>,
  // Plague
  'plague.carrier': <g {...S}><circle cx="10" cy="10" r="3" fill="currentColor" /><circle cx="10" cy="10" r="7" stroke-dasharray="2.4 2.2" /></g>,
  'plague.flood': <g {...S}><path d="M3 12C3 9.5 6 8.5 9 9.5S14.5 8 16.5 10S17 15 13 15.5S5 16 3.5 14.2" /><path d="M10 2.5C10 2.5 7.8 5 7.8 6.3A2.2 2.2 0 0 0 12.2 6.3C12.2 5 10 2.5 10 2.5Z" /></g>,
  'plague.corrosion': <g {...S}><path d="M10 2C10 2 4.5 8.5 4.5 12A5.5 5.5 0 0 0 15.5 12C15.5 8.5 10 2 10 2Z" /><path d="M8 13.5L12 10.5" /><path d="M10 18.5V19" stroke-width="2.4" /></g>,
  // Storm
  'storm.fork': <g {...S}><path d="M11 1.5L6 9.5H10.5L6.5 18.5" /><path d="M8.5 13.8L14 15M10.2 9.5L15.5 6.5" /></g>,
  'storm.thunder': <g {...S}><path d="M5 10.5H14.5A3.3 3.3 0 0 0 14 4A4.6 4.6 0 0 0 5.4 5.3A2.7 2.7 0 0 0 5 10.5Z" /><path d="M10.5 10.5L8 14.5H11L9 18.5" /></g>,
  'storm.static': <g {...S}><circle cx="10" cy="10" r="8" /><path d="M4.5 10.5L7 7.5L9 12.5L11 7.5L13 12.5L15.5 9.5" /></g>,
  // Treasury
  'treasury.toll': <g {...S}><circle cx="10" cy="6.5" r="4" /><path d="M10 4.8V8.2" /><path d="M2 18L6.5 12.5M18 18L13.5 12.5M10 13.5V14.5M10 16.5V18" /></g>,
  'treasury.mercenaries': <g {...S}><circle cx="10" cy="10" r="4" /><path d="M2.5 2.5L6.8 6.8M17.5 2.5L13.2 6.8M13.2 13.2L17.5 17.5M6.8 13.2L2.5 17.5" /></g>,
  'treasury.patron': <g {...S}><path d="M10 18C5 16 3 12 3.5 6M10 18C15 16 17 12 16.5 6" /><path d="M3.8 9.5L6 8.5M4.8 13L7.3 12.5M16.2 9.5L14 8.5M15.2 13L12.7 12.5M3.5 6L5 4.2M16.5 6L15 4.2" /></g>,
};

export function PathGlyph({ id, ...g }: G & { id: string }) {
  return wrap(PATH[id] ?? <circle cx="10" cy="10" r="6" {...S} />, g);
}

/* ---------- family glyphs ---------- */
const FAMILY: Record<string, JSX.Element> = {
  shooter: <g {...S}><path d="M3 17L16 4M11 4H16V9" /><path d="M3 13L7 17" /></g>,
  bombard: <g {...S}><circle cx="10" cy="11" r="5.5" /><path d="M13.5 6.5L16 4M15 2.5L17.5 5" /></g>,
  snare: <g {...S}><path d="M10 2V18M3 6L17 14M17 6L3 14" /><path d="M8 3.5L10 5.5L12 3.5M8 16.5L10 14.5L12 16.5" /></g>,
  treasury: <g {...S}><path d="M10 2L18 10L10 18L2 10Z" /><path d="M10 6L14 10L10 14L6 10Z" /></g>,
  marksman: <g {...S}><circle cx="13" cy="10" r="4.5" /><path d="M1.5 10H18.5M13 4V16" /></g>,
  rally: <g {...S}><path d="M6 18V2M6 3H16L13 7L16 11H6" /></g>,
  plague: <g {...S}><path d="M10 2C10 2 4.5 8.5 4.5 12A5.5 5.5 0 0 0 15.5 12C15.5 8.5 10 2 10 2Z" /><circle cx="10" cy="12.5" r="1.6" fill="currentColor" /></g>,
  storm: <g {...S}><path d="M12 1.5L5 11H10L8 18.5L15 9H10Z" /></g>,
};
export function FamilyGlyph({ id, ...g }: G & { id: string }) {
  return wrap(FAMILY[id] ?? <circle cx="10" cy="10" r="6" {...S} />, g);
}

/* ---------- status icons ---------- */
const STATUS: Record<string, JSX.Element> = {
  slowed: <g {...S}><path d="M4 6L10 12L16 6M4 10L10 16L16 10" /></g>,
  frozen: <g {...S}><path d="M10 2V18M3.1 6L16.9 14M16.9 6L3.1 14" /><path d="M8 3.5L10 5.5L12 3.5M8 16.5L10 14.5L12 16.5" /></g>,
  poisoned: <g {...S}><path d="M10 2.5C10 2.5 4.5 9 4.5 12.5A5.5 5.5 0 0 0 15.5 12.5C15.5 9 10 2.5 10 2.5Z" fill="currentColor" fill-opacity="0.25" /></g>,
  burning: <g {...S}><path d="M10 18C6.5 18 4.5 15.5 4.5 12.5C4.5 9 8 7.5 8 3C11 4.5 15.5 8 15.5 12.5C15.5 15.5 13.5 18 10 18Z" /><path d="M10 18C8.6 18 7.8 17 7.8 15.7C7.8 14 10 13 10 11C11.5 12 12.2 13.5 12.2 15.5C12.2 17 11.4 18 10 18Z" /></g>,
  exposed: <g {...S}><path d="M10 2L17 10L10 18L3 10Z" /><path d="M10 2L9 7.5L11.5 10.5L9.5 18" /></g>,
  cracked: <g {...S}><path d="M3 4H17V16H3Z" /><path d="M9 4L11 8.5L8 11L10.5 16" /></g>,
  shoved: <g {...S}><path d="M17 10H4M9 4.5L3.5 10L9 15.5" /></g>,
  gilded: <g {...S}><circle cx="10" cy="10" r="7" /><path d="M10 6.5L13.5 10L10 13.5L6.5 10Z" fill="currentColor" /></g>,
  charged: <g {...S}><path d="M11.5 2L5.5 11H10L8.5 18L14.5 9H10Z" fill="currentColor" fill-opacity="0.25" /></g>,
};
/** Status colours: cool, never warm (the swarm is warm). Gilded uses gold like prices do. */
export const STATUS_COLOURS: Record<string, string> = {
  slowed: '#A8E6FF', frozen: '#CFF1FF', poisoned: '#9BFF3D', burning: '#F4F7FF', exposed: '#FF9BE0',
  cracked: '#C9D2E8', shoved: '#7EACBF', gilded: '#FFD23F', charged: '#B38CFF',
};
export function StatusIcon({ id, ...g }: G & { id: string }) {
  return wrap(STATUS[id] ?? <circle cx="10" cy="10" r="6" {...S} />, { color: STATUS_COLOURS[id], ...g });
}

/* ---------- interface icons ---------- */
export const CloseI = (g: G) => wrap(<path d="M5 5L15 15M15 5L5 15" {...S} stroke-width="2.2" />, g);
export const InfoI = (g: G) => wrap(<g {...S}><circle cx="10" cy="10" r="8" /><path d="M10 9V14.5" stroke-width="2.2" /><circle cx="10" cy="5.8" r="0.6" fill="currentColor" stroke-width="1.6" /></g>, g);
export const HelpI = (g: G) => wrap(<g {...S}><circle cx="10" cy="10" r="8" /><path d="M7.6 7.6A2.5 2.5 0 1 1 10 10.6V11.8" /><circle cx="10" cy="14.6" r="0.5" fill="currentColor" /></g>, g);
export const StarI = (g: G) => wrap(<path d="M10 2L12.3 7.2L18 7.6L13.7 11.3L15 17L10 14L5 17L6.3 11.3L2 7.6L7.7 7.2Z" fill="currentColor" />, g);
export const CheckI = (g: G) => wrap(<path d="M4 10.5L8.2 14.5L16 5.5" {...S} stroke-width="2.4" />, g);
export const LockI = (g: G) => wrap(<g {...S}><rect x="4" y="9" width="12" height="9" rx="2" /><path d="M6.8 9V6.2A3.2 3.2 0 0 1 13.2 6.2V9" /></g>, g);
export const GoldI = (g: G) => wrap(<path d="M10 2.5L17.5 10L10 17.5L2.5 10Z" {...S} stroke-width="2.6" />, g);
export const ChevronI = ({ open, ...g }: G & { open?: boolean }) =>
  wrap(<path d={open ? 'M5 12.5L10 7.5L15 12.5' : 'M5 7.5L10 12.5L15 7.5'} {...S} stroke-width="2" />, g);
export const BackI = (g: G) => wrap(<path d="M12.5 4L6.5 10L12.5 16" {...S} stroke-width="2.2" />, g);
export const UpI = (g: G) => wrap(<path d="M10 17V4M4.5 9.5L10 4L15.5 9.5" {...S} stroke-width="2.2" />, g);
export const PerkI = (g: G) => wrap(<g {...S}><path d="M10 2L12 8L18 10L12 12L10 18L8 12L2 10L8 8Z" fill="currentColor" fill-opacity="0.25" /></g>, g);
export const PickI = (g: G) => wrap(<g {...S}><circle cx="10" cy="10" r="8" /><path d="M10 5.5V11" stroke-width="2.4" /><circle cx="10" cy="14.3" r="0.6" fill="currentColor" stroke-width="2" /></g>, g);
export const WaveI = (g: G) => wrap(<path d="M2 12C4.5 12 4.5 8 7 8S9.5 12 12 12S14.5 8 18 8" {...S} />, g);
export const SparkI = (g: G) => wrap(<g {...S}><path d="M10 2V6M10 14V18M2 10H6M14 10H18M4.3 4.3L7 7M13 13L15.7 15.7M15.7 4.3L13 7M7 13L4.3 15.7" /></g>, g);
/** Small down triangle for losses on cards (decorative; the text says what is lost). */
export const TriDown = () => (
  <svg class="ag-tri" width="8" height="8" viewBox="0 0 8 8" aria-hidden="true" focusable="false"><path d="M0.5 1.5H7.5L4 7Z" fill="currentColor" /></svg>
);
export const SkullI = (g: G) => wrap(<g {...S}><path d="M10 2.5C5.5 2.5 3 5.5 3 9C3 11.5 4.5 13 6 13.7V17H14V13.7C15.5 13 17 11.5 17 9C17 5.5 14.5 2.5 10 2.5Z" /><circle cx="7.2" cy="9.2" r="1.5" fill="currentColor" /><circle cx="12.8" cy="9.2" r="1.5" fill="currentColor" /></g>, g);
