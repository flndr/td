// Machine mode: small shared pieces (the machine's portrait, lane marks, prices, item chips).
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { TowerId } from '../../types';
import { MACHINE_ART } from '../../mastery/art';
import { LaneGlyph } from '../../mastery/glyphs';
import { fmt } from '../num';
import { laneColour, laneTitle } from './logic';

export function Gold({ v, poor }: { v: number; poor?: boolean }): JSX.Element {
  return (
    <span class={'mm-gold' + (poor ? ' poor' : '')}>
      <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1L11 6L6 11L1 6Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" /></svg>
      {fmt(v)}
    </span>
  );
}

/** A lane's glyph in its colour (the tree's own glyph set, so panel and tree read the same). */
export function Lane({ id, size = 18 }: { id: TowerId; size?: number }): JSX.Element {
  return <span class="mm-lane" style={{ color: laneColour(id) }} title={laneTitle(id)}><LaneGlyph id={id} size={size} /></span>;
}

/** The machine's picture: the layered portraits of the machine art (chassis of its frame, then the module of
 *  each mastery it runs), cropped to the machine. Falls back to its lanes' glyphs when a picture is missing. */
export function MachinePortrait({ frame, lanes, size = 48 }: { frame: number; lanes: readonly TowerId[]; size?: number }): JSX.Element {
  const [broken, setBroken] = useState(false);
  const colour = lanes.length ? laneColour(lanes[0]) : '#c9d2e6';
  const f = MACHINE_ART.frames[Math.max(0, Math.min(MACHINE_ART.frames.length - 1, frame))];
  const dir = `${MACHINE_ART.base}/${f}`;
  const layers = MACHINE_ART.order.filter((m) => lanes.includes(m));
  return (
    <span class="mm-por" style={{ '--rc': colour, width: `${size}px`, height: `${size}px` }} aria-hidden="true">
      {MACHINE_ART.available && !broken ? (
        <span class="mm-por-in">
          <img src={`${dir}/chassis.webp`} alt="" draggable={false} decoding="async" onError={() => setBroken(true)} />
          {layers.map((m) => <img key={f + m} src={`${dir}/${m}.webp`} alt="" draggable={false} decoding="async" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />)}
        </span>
      ) : lanes.length ? <Lane id={lanes[0]} size={Math.round(size * 0.5)} /> : <span class="mm-por-plus">+</span>}
    </span>
  );
}

/** A two-step button without a dialog: the first tap arms it for a few seconds, the second (not sooner than
 *  350 ms: a double tap must not confirm) runs it. */
export function useConfirm(ms = 3000): [boolean, boolean, (run: () => void, needed: boolean) => void] {
  const [asking, setAsking] = useState(false);
  const [live, setLive] = useState(true);
  const at = useRef(0);
  useEffect(() => {
    if (!asking) { setLive(true); return; }
    setLive(false);
    const a = setTimeout(() => setLive(true), 350);
    const b = setTimeout(() => setAsking(false), ms);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [asking]);
  return [asking, live, (run, needed) => {
    if (!needed) { run(); return; }
    if (!asking) { at.current = performance.now(); setAsking(true); return; }
    if (performance.now() - at.current >= 350) { setAsking(false); run(); }
  }];
}

export const RARITY_COLOUR: Record<string, string> = { common: '#29E0FF', rare: '#B38CFF', epic: '#FFD23F' };
export const RARITY_WORD: Record<string, string> = { common: 'Common', rare: 'Rare', epic: 'Epic' };

/** An item's mark: a socket in its rarity's colour. */
export function ItemMark({ rarity, size = 18, empty }: { rarity?: string; size?: number; empty?: boolean }): JSX.Element {
  const c = empty ? 'currentColor' : RARITY_COLOUR[rarity ?? 'common'] ?? RARITY_COLOUR.common;
  return (
    <svg class="mm-item-mark" width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" style={{ color: c }}>
      <path d="M10 2L17 6V14L10 18L3 14V6Z" fill={empty ? 'none' : 'currentColor'} fill-opacity={empty ? 0 : 0.22} stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-dasharray={empty ? '2.4 2.4' : undefined} />
      {!empty && <path d="M10 6.5L13 10L10 13.5L7 10Z" fill="currentColor" />}
    </svg>
  );
}
