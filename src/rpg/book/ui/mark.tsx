// A mark of the enemy system (src/rpg/art/enemy-marks.ts): the inside of a 24 x 24 svg in currentColor.
import type { JSX } from 'preact';
import { MARK_ATTRS } from '../../art/enemy-marks';

const ATTRS = Object.fromEntries([...MARK_ATTRS.matchAll(/([a-z-]+)="([^"]*)"/g)].filter((m) => m[1] !== 'xmlns').map((m) => [m[1], m[2]]));

export function Mark({ svg, size = 18, label, cls = '' }: { svg: string | undefined; size?: number; label?: string; cls?: string }): JSX.Element | null {
  if (!svg) return null;
  return (
    <svg class={`bk-mk ${cls}`} width={size} height={size} {...ATTRS} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}
      focusable="false" dangerouslySetInnerHTML={{ __html: svg }} />
  );
}
