// Pieces used in several chapters: chips, a weapon's name, the "not there yet" note.
import type { ComponentChildren, JSX } from 'preact';
import type { WeaponId } from '../../contract';
import { wname } from '../derive';

export const Chip = ({ tone, children }: { tone: 'p' | 's' | 'x' | 'muted' | 'warn' | 'ok' | 'owner' | 'new'; children: ComponentChildren }): JSX.Element => (
  <span class={`bk-chip c-${tone}`}>{children}</span>
);

export const Weapon = ({ id, tone }: { id: WeaponId; tone: 'p' | 's' }): JSX.Element => <span class={`bk-wn t-${tone}`}>{wname(id)}</span>;

export function Pending({ children }: { children: ComponentChildren }): JSX.Element {
  return <div class="bk-pending" role="note"><span class="bk-pending-dot" aria-hidden="true" />{children}</div>;
}

/** Requirements of a node, grouped by the tree they speak of, in plain words. */
