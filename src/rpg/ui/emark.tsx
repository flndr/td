// The element layer's small pieces shared by the tower screens and the game: the element's colour (the data says it
// in words, the screens need a colour: the element specification's section 25), its mark, its meter's mark, the
// marks of the kinds of tree step and the element point (src/rpg/art/element-marks.ts). Never colour alone: an
// element is always its mark and its colour.
import type { JSX } from 'preact';
import type { ElementId } from '../contract';
import { ELEMENT_MARKS, METER_MARKS, NODE_MARKS } from '../art/element-marks';

/** The screens' colour of each element (specification section 25; Void lightened to read on the dark game). */
export const ELEMENT_HEX: Record<ElementId, string> = {
  fire: '#ff5a2a', frost: '#5fd8ff', poison: '#5fe05a', corrosion: '#c8e02a',
  electricity: '#fff07a', gravity: '#a07bff', radiation: '#ffa12a', void: '#8a7bff',
};

/** `style` for an element-coloured part: sets --c. */
export const elStyle = (el: ElementId | null | undefined): Record<string, string> => ({ '--c': el ? ELEMENT_HEX[el] : '#d6dde8' });

type MarkKind = 'element' | 'meter';
function svg(inner: string, size: number, cls: string, label?: string): JSX.Element {
  return (
    <svg class={`rp-mk ${cls}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"
      stroke-linecap="round" stroke-linejoin="round" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}
      focusable="false" dangerouslySetInnerHTML={{ __html: inner }} />
  );
}

/** An element's mark (or its meter's), in currentColor. */
export function EMark({ el, size = 16, kind = 'element', cls = '', label }: { el: ElementId; size?: number; kind?: MarkKind; cls?: string; label?: string }): JSX.Element {
  return svg((kind === 'meter' ? METER_MARKS : ELEMENT_MARKS)[el], size, cls, label);
}

export type StepKind = 'attribute' | 'enhancement' | 'mechanic' | 'keystone' | 'root';
/** The mark of a kind of tree step (attribute and enhancement share one). */
export function StepMark({ kind, size = 16 }: { kind: StepKind; size?: number }): JSX.Element {
  const k = kind === 'enhancement' || kind === 'root' ? 'attribute' : kind;
  return svg(NODE_MARKS[k], size, 'rp-mk-step');
}

/** The element point: a gem, never the build point's star. */
export function Gem({ size = 14 }: { size?: number }): JSX.Element {
  return svg(NODE_MARKS.elementPoint, size, 'rp-mk-gem');
}
