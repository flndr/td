// Screens of the machine game as phone-shaped pictures (src/site/assets/shots, read through shared/shots.ts).
// Lazy loaded, with the box sized from the picture's own aspect so nothing moves when it arrives. A screen that
// is not there is left out; with none, nothing is drawn.
import type { JSX } from 'preact';
import { shot } from '../shared/shots';

export interface PhoneShot { file: string; caption: string }

export function Phones({ shots, label, row }: { shots: readonly PhoneShot[]; label: string; row?: boolean }): JSX.Element | null {
  const found = shots.flatMap((p) => { const s = shot(p.file); return s ? [{ ...p, s }] : []; });
  if (!found.length) return null;
  return (
    <div class={'mc-phones' + (row ? ' is-row' : '') + ` n${found.length}`} role="group" aria-label={label}>
      {found.map(({ s, caption }) => (
        <figure key={s.file} class="mc-phone">
          <div class="mc-phone-f" style={{ aspectRatio: s.w && s.h ? `${s.w} / ${s.h}` : '780 / 1688' }}>
            <img src={s.url} alt={s.alt} width={s.w || undefined} height={s.h || undefined} loading="lazy" decoding="async" />
          </div>
          <figcaption>{caption}</figcaption>
        </figure>
      ))}
    </div>
  );
}
