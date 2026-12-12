// The marks of the eight elements, of their meters and of the kinds of tree step: one colour (currentColor), drawn
// on a 24 x 24 grid with a round 2.1 stroke. Each value is the INSIDE of an svg element with the attributes of
// MARK_ATTRS: the screens put it into such an element, the board renderer draws it into an image once per colour
// (elementMarkSvg gives the whole string). Drawn by the screens designer (concept/docs/next/SCREENS_ELEMENTS.md).
// Never colour alone: an element is always its mark and its colour (the colour is the element data's own).
import type { ElementId } from '../contract';

export const MARK_ATTRS = 'xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"';

/** The element itself: on the tower, in the picker, on the tree tab, over an elite enemy. */
export const ELEMENT_MARKS: Record<ElementId, string> = {
  fire: '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M12 1.8c2.8 3.8 7.4 6.6 7.4 12.2a7.4 7.4 0 0 1-14.8 0c0-3.6 2-5.4 3.4-7 .3 2.4 1.3 3.8 2.6 4.4.2-3.6.6-6.4 1.4-9.6zM12 21c1.9 0 3.2-1.4 3.2-3.2 0-1.9-2.6-2.9-4.1-4.4-.8 1.5-2.3 2.6-2.3 4.4 0 1.8 1.3 3.2 3.2 3.2z"/>',
  frost: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7"/><path d="M9.4 3.4 12 5.6l2.6-2.2M9.4 20.6 12 18.4l2.6 2.2M3.4 10.4l3.2-1-.6-3.4M20.6 13.6l-3.2 1 .6 3.4M3.4 13.6l3.2 1-.6 3.4M20.6 10.4l-3.2-1 .6-3.4"/>',
  poison: '<path d="M9 2.6h6M10.2 2.6v6.2L4.6 18.4a2 2 0 0 0 1.8 3h11.2a2 2 0 0 0 1.8-3l-5.6-9.6V2.6"/><path fill="currentColor" stroke="none" d="M7.4 15h9.2l2.4 4.2a1.2 1.2 0 0 1-1 1.8H6a1.2 1.2 0 0 1-1-1.8z"/>',
  corrosion: '<path fill="currentColor" stroke="none" d="M12 1.6c3 3.8 4.8 6.2 4.8 8.6a4.8 4.8 0 0 1-9.6 0c0-2.4 1.8-4.8 4.8-8.6z"/><path d="M1.6 19.8h5.2M10 19.8h4M17.2 19.8h5.2"/><path d="M8.4 22.4h.01M15.6 22.4h.01" stroke-width="2.6"/>',
  electricity: '<path d="M15 1.6 7 12h7l-5.4 10.4" stroke-width="2.5"/><path d="M18.4 6.6l3-1.4M4.2 17.6l-2.6 1.6M19.6 12.4h2.6M1.8 11.6h2.6"/>',
  gravity: '<circle fill="currentColor" stroke="none" cx="12" cy="12" r="2.6"/><path d="M12 1.6v5.2M12 22.4v-5.2M1.6 12h5.2M22.4 12h-5.2"/><path d="M9.6 4.6 12 7l2.4-2.4M9.6 19.4 12 17l2.4 2.4M4.6 9.6 7 12l-2.4 2.4M19.4 9.6 17 12l2.4 2.4"/>',
  radiation: '<circle fill="currentColor" stroke="none" cx="12" cy="12" r="2.2"/><path fill="currentColor" stroke="none" d="M12 9.2 8.6 3.4a9.4 9.4 0 0 1 6.8 0zM14.4 13.4l6.8-.2a9.4 9.4 0 0 1-3.4 5.9zM9.6 13.4l-3.4 5.7a9.4 9.4 0 0 1-3.4-5.9z"/>',
  void: '<circle cx="12" cy="12" r="9.6"/><path fill="currentColor" stroke="none" fill-rule="evenodd" d="M12 5.4a6.6 6.6 0 1 0 0 13.2 6.6 6.6 0 1 0 0-13.2zM14.4 8a3.4 3.4 0 1 1 0 6.8 3.4 3.4 0 1 1 0-6.8z"/>',
};

/** The element's meter (Heat, Chill, Toxicity, Corrosion, Voltage, Pressure, Contamination, Decay): chips, details. */
export const METER_MARKS: Record<ElementId, string> = {
  fire: '<path d="M12 2.6a2.6 2.6 0 0 1 2.6 2.6v8.6a4.6 4.6 0 1 1-5.2 0V5.2A2.6 2.6 0 0 1 12 2.6z"/><circle fill="currentColor" stroke="none" cx="12" cy="17.6" r="2.4"/><path d="M12 15.4V8.6" stroke-width="2.6"/><path d="M18 5.4h3M18 9h3"/>',
  frost: '<path d="M2 3.4h20"/><path d="M5 3.4 7 13l2-9.6M10 3.4l2 15.4 2-15.4M15 3.4l2 9.6 2-9.6"/>',
  poison: '<path fill="currentColor" stroke="none" d="M6.6 9.6c1.8 2.2 2.8 3.6 2.8 5a2.8 2.8 0 0 1-5.6 0c0-1.4 1-2.8 2.8-5zM17.4 9.6c1.8 2.2 2.8 3.6 2.8 5a2.8 2.8 0 0 1-5.6 0c0-1.4 1-2.8 2.8-5zM12 1.8c1.8 2.2 2.8 3.6 2.8 5a2.8 2.8 0 0 1-5.6 0c0-1.4 1-2.8 2.8-5z"/><path d="M3 21.6h18"/>',
  corrosion: '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M3 3h18v18H3zM8 7.4a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 1 0 0-3.6zM15.6 12a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 1 0 0-5.2zM8.6 15.4a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 1 0 0-2.4z"/>',
  electricity: '<rect x="2.4" y="6.4" width="17.2" height="11.2" rx="2"/><path d="M21.6 10v4"/><path fill="currentColor" stroke="none" d="M12.2 7.8 7.6 12.6h3.2l-1 3.6 4.6-4.8h-3.2z"/>',
  gravity: '<path d="M2.6 12h18.8"/><path d="M12 2v6.4M8.8 5.4 12 8.6l3.2-3.2M12 22v-6.4M8.8 18.6 12 15.4l3.2 3.2"/>',
  radiation: '<circle cx="12" cy="12" r="9.4" stroke-dasharray="2.4 2.8"/><circle fill="currentColor" stroke="none" cx="12" cy="12" r="3"/><circle fill="currentColor" stroke="none" cx="17.4" cy="7.6" r="1.3"/><circle fill="currentColor" stroke="none" cx="7" cy="16.4" r="1.3"/>',
  void: '<path fill="currentColor" stroke="none" d="M3 4h10.6v6.4H3zM3 12.4h7.2v7.6H3z"/><path fill="currentColor" stroke="none" d="M12.6 13.6h3.4v3.4h-3.4zM17.6 9h2.6v2.6h-2.6zM18.4 17.4h2v2h-2z"/>',
};

/** The kinds of tree step, and the element point (a gem, apart from the build point's star). */
export const NODE_MARKS = {
  attribute: '<rect x="3.4" y="3.4" width="17.2" height="17.2" rx="3"/><path d="M8 15.6h8M8 12h8M8 8.4h8"/>',
  mechanic: '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M10.4 1.8h3.2l.6 2.8 2 .9 2.4-1.6 2.3 2.3-1.6 2.4.9 2 2.8.6v3.2l-2.8.6-.9 2 1.6 2.4-2.3 2.3-2.4-1.6-2 .9-.6 2.8h-3.2l-.6-2.8-2-.9-2.4 1.6-2.3-2.3 1.6-2.4-.9-2-2.8-.6v-3.2l2.8-.6.9-2L4.5 6.1l2.3-2.3 2.4 1.6 2-.9zM12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 1 0 0-6.8z"/>',
  keystone: '<path fill="currentColor" stroke="none" d="M2 3h20l-4.6 18.4H6.6z"/><path d="M8.6 8.4h6.8" stroke="#0b1018" stroke-width="2"/>',
  elementPoint: '<path fill="currentColor" stroke="none" d="M12 1.8 21 7v10l-9 5.2L3 17V7z"/><path d="M12 6.6v10.8M7.2 9.4 12 12l4.8-2.6" stroke="#0b1018" stroke-width="1.8"/>',
} as const;

/** A whole SVG string of a mark in one colour (an image source for a canvas, or markup). */
export const elementMarkSvg = (mark: string, colour: string, size = 24): string =>
  `<svg ${MARK_ATTRS.replace(/currentColor/g, colour)} width="${size}" height="${size}">${mark.replace(/currentColor/g, colour)}</svg>`;
