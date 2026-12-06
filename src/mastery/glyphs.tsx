// Glyphs of the mastery screens, all on a 20 x 20 grid with currentColor strokes: one per lane (drawn for the
// machine theme), the game's own path glyphs (src/ui/ages/glyphs.tsx, keyed by path id) with a few redrawn where
// the old picture was a pre-industrial object, and the interface icons. No text, no files.
import type { JSX } from 'preact';
import { PathGlyph as GamePathGlyph } from '../ui/ages/glyphs';

const S = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;
type G = { size?: number; class?: string };

function svg(body: JSX.Element, { size = 20, class: cls }: G): JSX.Element {
  return <svg class={'mt-mg' + (cls ? ' ' + cls : '')} width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" focusable="false">{body}</svg>;
}

/* ---------- lanes (by mastery id) ---------- */
const LANE: Record<string, JSX.Element> = {
  // a cog with a coin slot: the rig that turns wrecks into gold
  treasury: <g {...S}><circle cx="10" cy="10" r="4.6" /><path d="M10 2.2V5M10 15V17.8M2.2 10H5M15 10H17.8M4.5 4.5L6.4 6.4M13.6 13.6L15.5 15.5M15.5 4.5L13.6 6.4M6.4 13.6L4.5 15.5" /><path d="M10 7.8L12.2 10L10 12.2L7.8 10Z" fill="currentColor" stroke="none" /></g>,
  // a mast sending rings
  rally: <g {...S}><path d="M10 9.5V18M6.5 18H13.5" /><circle cx="10" cy="7.6" r="1.5" fill="currentColor" /><path d="M6.4 4.2A5.2 5.2 0 0 0 6.4 11M13.6 4.2A5.2 5.2 0 0 1 13.6 11M3.8 2.2A8.4 8.4 0 0 0 3.8 13M16.2 2.2A8.4 8.4 0 0 1 16.2 13" /></g>,
  // a three-barrel gun seen from the side
  shooter: <g {...S}><path d="M2.5 6.5H8.5V13.5H2.5Z" /><path d="M8.5 7.6H17.5M8.5 10H17.5M8.5 12.4H17.5" /><path d="M15 6.4V13.6" /></g>,
  // two prongs with an arc jumping between them
  storm: <g {...S}><path d="M4.5 18V8.5L7 3M15.5 18V8.5L13 3" /><path d="M5.2 11.5L8.3 9.6L10.4 12.6L12.4 9.8L14.8 11.6" /></g>,
  // a cold emitter: six-armed crystal
  snare: <g {...S}><path d="M10 2V18M3.1 6L16.9 14M16.9 6L3.1 14" /><path d="M8 3.6L10 5.6L12 3.6M8 16.4L10 14.4L12 16.4" /></g>,
  // a pressure canister with a drip
  plague: <g {...S}><path d="M6 7.5H14V15.5A2 2 0 0 1 12 17.5H8A2 2 0 0 1 6 15.5Z" /><path d="M8 7.5V4.8H12V7.5M10 4.8V2.5M7.5 2.5H12.5" /><path d="M10 10.2C10 10.2 8.4 12 8.4 13.1A1.6 1.6 0 0 0 11.6 13.1C11.6 12 10 10.2 10 10.2Z" fill="currentColor" stroke="none" /></g>,
  // a short tube lobbing a shell
  bombard: <g {...S}><path d="M3 17.5H12" /><path d="M5 15.5L9.2 8.2L12.6 10.2L8.4 17.4" /><path d="M11.5 6.5C13 4 15.5 3.4 17.5 4.6" stroke-dasharray="1.8 2.2" /><circle cx="16.6" cy="7.6" r="1.5" fill="currentColor" stroke="none" /></g>,
  // a long lance through a sight ring
  marksman: <g {...S}><path d="M1.5 10H18.5" /><circle cx="12.5" cy="10" r="4.2" /><path d="M12.5 4V6.4M12.5 13.6V16" /></g>,
};
function laneBody(id: string): JSX.Element { return LANE[id] ?? <circle cx="10" cy="10" r="6" {...S} />; }
export function LaneGlyph({ id, ...g }: G & { id: string }): JSX.Element { return svg(laneBody(id), g); }

/* ---------- paths: the game's glyphs, a few redrawn ---------- */
const PATH_OVERRIDE: Record<string, JSX.Element> = {
  // was a fan of three arrows: three tracers leaving one muzzle
  'shooter.volley': <g {...S}><path d="M4 16L8 12" stroke-width="3" /><path d="M9 11L16.5 3.5M9.6 11.8L17.5 9M8.2 10.4L11 2.5" /></g>,
  // was a drum: a pulse with its rings
  'rally.drums': <g {...S}><circle cx="10" cy="10" r="2" fill="currentColor" /><circle cx="10" cy="10" r="5" /><path d="M3.4 5.5A8.2 8.2 0 0 0 3.4 14.5M16.6 5.5A8.2 8.2 0 0 1 16.6 14.5" opacity="0.7" /></g>,
  // was a pennant: one machine singled out
  'rally.banner': <g {...S}><path d="M10 2.5L12 7.6L17.5 8L13.3 11.5L14.6 17L10 14L5.4 17L6.7 11.5L2.5 8L8 7.6Z" /></g>,
  // was a laurel: the long game, a rising graph
  'treasury.patron': <g {...S}><path d="M3 17H17" /><path d="M4 13.5L8 9.5L11 12L16 5.5" /><path d="M12.6 5.5H16V9" /></g>,
  // was a coin with crossed blades: a coin in a reticle
  'treasury.mercenaries': <g {...S}><circle cx="10" cy="10" r="3.6" /><path d="M10 1.8V5M10 15V18.2M1.8 10H5M15 10H18.2" /><path d="M10 8.6L11.4 10L10 11.4L8.6 10Z" fill="currentColor" stroke="none" /></g>,
};
/** A path's glyph as its own <svg> (works inside HTML and nested inside another SVG). */
export function PathGlyph({ id, size = 20 }: { id: string; size?: number }): JSX.Element {
  const own = PATH_OVERRIDE[id];
  return own ? svg(own, { size }) : <GamePathGlyph id={id} size={size} />;
}

/* ---------- interface icons ---------- */
const I = (body: JSX.Element) => (g: G): JSX.Element => svg(body, g);
export const PlusI = I(<path d="M10 4V16M4 10H16" {...S} stroke-width="2.4" />);
export const MinusI = I(<path d="M4 10H16" {...S} stroke-width="2.4" />);
export const CloseI = I(<path d="M5 5L15 15M15 5L5 15" {...S} stroke-width="2.2" />);
export const CheckI = I(<path d="M4 10.5L8.2 14.5L16 5.5" {...S} stroke-width="2.4" />);
export const LockI = I(<g {...S}><rect x="4.5" y="9" width="11" height="8.5" rx="2" /><path d="M7 9V6.4A3 3 0 0 1 13 6.4V9" /></g>);
export const UndoI = I(<g {...S} stroke-width="2"><path d="M4 8H12A4.5 4.5 0 0 1 12 17H8" /><path d="M7.5 4.5L4 8L7.5 11.5" /></g>);
export const ShareI = I(<g {...S} stroke-width="2"><path d="M10 12.5V3M6.5 6L10 2.6L13.5 6" /><path d="M5 9.5H4V17H16V9.5H15" /></g>);
export const ResetI = I(<g {...S} stroke-width="2"><path d="M4.5 6H15.5M8 6V3.5H12V6M6 6L6.8 17H13.2L14 6" /><path d="M8.8 9V14M11.2 9V14" stroke-width="1.5" /></g>);
export const PresetI = I(<g {...S} stroke-width="1.9"><rect x="3" y="3" width="6" height="6" rx="1.4" /><rect x="11" y="3" width="6" height="6" rx="1.4" /><rect x="3" y="11" width="6" height="6" rx="1.4" /><path d="M14 11.2V16.8M11.2 14H16.8" /></g>);
export const BoltI = I(<path d="M11.5 2L4.5 11H9.5L8 18L15.5 8.5H10.5Z" {...S} stroke-width="1.9" />);
export const CopyI = I(<g {...S} stroke-width="1.9"><rect x="7" y="7" width="10" height="10" rx="2" /><path d="M13 4H5A2 2 0 0 0 3 6V13" /></g>);
export const PlayI = I(<path d="M6 4L15.5 10L6 16Z" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />);
export const SkipI = I(<g {...S} stroke-width="2"><path d="M4 4.5L11 10L4 15.5Z" fill="currentColor" /><path d="M15 4.5V15.5" /></g>);
export const NextI = I(<path d="M5 4.5L10.5 10L5 15.5M10.5 4.5L16 10L10.5 15.5" {...S} stroke-width="2.2" />);
export const GoldI = I(<path d="M10 2.5L17.5 10L10 17.5L2.5 10Z" {...S} stroke-width="2.4" />);
export const LinkI = I(<g {...S} stroke-width="2"><path d="M8.5 11.5A3.5 3.5 0 0 0 13.4 11.6L16 9A3.5 3.5 0 0 0 11 4L9.8 5.2" /><path d="M11.5 8.5A3.5 3.5 0 0 0 6.6 8.4L4 11A3.5 3.5 0 0 0 9 16L10.2 14.8" /></g>);
export const ChevI = ({ open, ...g }: G & { open?: boolean }): JSX.Element =>
  svg(<path d={open ? 'M5 12.5L10 7.5L15 12.5' : 'M5 7.5L10 12.5L15 7.5'} {...S} stroke-width="2.2" />, g);
