// Build tray tiles in their states, and a tray that lays eight of them out with an info line.
import type { ComponentChild } from 'preact';
import { Price } from './common';
import { CloseI, FamilyGlyph, LockI } from './glyphs';
import { ageName, firstAge, onColour, readable, roleColour } from './helpers';
import type { FamilyDef, Portrait } from './types';

/**
 *  - available: can be bought
 *  - armed:     selected for placing
 *  - poor:      not enough gold
 *  - locked:    tech level too low ("unlocks at Bronze tech")
 *  - new:       just unlocked (until first built or tapped)
 */
export type TileState = 'available' | 'armed' | 'poor' | 'locked' | 'new';

export interface TrayTileProps {
  family: FamilyDef;
  state: TileState;
  price: number;
  /** Icon of the family's first form; defaults to the family glyph. */
  icon?: Portrait;
  /** The game's tray uses pointerdown (drag to place); onClick covers keyboard and simple taps. */
  onPointerDown?: (e: PointerEvent) => void;
  onClick?: () => void;
}

export function TrayTile(p: TrayTileProps) {
  const f = p.family;
  const rc = roleColour(f);
  const locked = p.state === 'locked';
  const unlockAt = ageName(firstAge(f));
  const label = locked ? `${f.name}, unlocks at ${unlockAt} tech`
    : `${f.forms[0]}, ${f.name}, costs ${p.price} gold${p.state === 'armed' ? ', armed' : ''}${p.state === 'poor' ? ', not enough gold' : ''}${p.state === 'new' ? ', new' : ''}`;
  const icon: ComponentChild = typeof p.icon === 'string'
    ? <img src={p.icon} alt="" draggable={false} />
    : p.icon ?? <FamilyGlyph id={f.id} size={24} color={readable(rc, '#0D1124')} />;
  return (
    <button class={'ag-tile-b ' + p.state} style={{ '--tc': rc, '--tct': readable(rc, '#0D1124'), '--tcon': onColour(rc) }}
      aria-label={label} aria-pressed={p.state === 'armed'}
      onPointerDown={p.onPointerDown as never} onClick={p.onClick}>
      {p.state === 'new' && <span class="ag-tile-new">NEW</span>}
      <span class="ag-tile-ico">{icon}{locked && <span class="ag-tile-lock"><LockI size={14} /></span>}</span>
      <span class="ag-tile-name">{f.name}</span>
      {locked
        ? <span class="ag-tile-un">{unlockAt}<span class="ag-tile-un-t"> tech</span></span>
        : <Price v={p.price} poor={p.state === 'poor'} />}
    </button>
  );
}

export interface BuildTrayProps {
  tiles: TrayTileProps[];
  /** Armed family (for the info line), or a locked family the player just tapped. */
  focus?: { family: FamilyDef; locked: boolean } | null;
  onCancel?: () => void;
  /** A warning about the coming wave (armour, Menders), shown instead of the usage line when nothing is armed. */
  hint?: string | null;
  /** Why the last build was refused (scenery, road, gold): shown above everything else for a moment. */
  alert?: string | null;
}

export function BuildTray({ tiles, focus, onCancel, hint, alert }: BuildTrayProps) {
  const f = focus?.family;
  return (
    <div class="ag-tray">
      <div class="ag-tray-info">
        {alert ? <span class="ag-tray-txt ag-tray-alert" role="alert">{alert}</span> : f && focus!.locked ? (
          <span class="ag-tray-txt"><LockI size={12} /> <b style={{ color: readable(roleColour(f), '#0B0E1C') }}>{f.name.toUpperCase()}</b> unlocks at {ageName(firstAge(f))} tech: advance any tower to the {ageName(firstAge(f))} Age.</span>
        ) : f ? (
          <>
            <span class="ag-tray-txt"><b style={{ color: readable(roleColour(f), '#0B0E1C') }}>{f.forms[0].toUpperCase()}</b> <span class="mut">{f.summary.split('.')[0]}.</span></span>
            {onCancel && <button class="ag-btn ag-tray-cancel" onClick={onCancel}><CloseI size={12} />CANCEL</button>}
          </>
        ) : hint ? <span class="ag-tray-txt ag-tray-hint" role="status">{hint}</span>
          : <span class="ag-tray-txt mut">Tap a tower, then tap the board. Or drag it straight on.</span>}
      </div>
      <div class="ag-tray-grid">
        {tiles.map((t) => <TrayTile key={t.family.id} {...t} />)}
      </div>
    </div>
  );
}
