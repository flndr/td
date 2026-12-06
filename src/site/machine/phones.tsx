// Screens of the machine game as phone-shaped pictures (src/site/assets/shots, read through shared/shots.ts).
// Lazy loaded, with the box sized from the picture's own aspect so nothing moves when it arrives. A screen that
// is not there is left out; with none, nothing is drawn. A tap opens the picture large in a small viewer
// (Escape, the close button or a tap outside the picture closes it; focus goes back to the picture).
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { shot, type Shot } from '../shared/shots';

export interface PhoneShot { file: string; caption: string }

export function Phones({ shots, label, row }: { shots: readonly PhoneShot[]; label: string; row?: boolean }): JSX.Element | null {
  const [open, setOpen] = useState<{ s: Shot; caption: string; from: HTMLElement } | null>(null);
  const found = shots.flatMap((p) => { const s = shot(p.file); return s ? [{ ...p, s }] : []; });
  if (!found.length) return null;
  return (
    <>
      <div class={'mc-phones' + (row ? ' is-row' : '') + ` n${found.length}`} role="group" aria-label={label}>
        {found.map(({ s, caption }) => (
          <figure key={s.file} class="mc-phone">
            <button type="button" class="mc-phone-f" style={{ aspectRatio: s.w && s.h ? `${s.w} / ${s.h}` : '780 / 1688' }}
              aria-label={`Open large: ${caption}`} onClick={(e) => setOpen({ s, caption, from: e.currentTarget as HTMLElement })}>
              <img src={s.url} alt={s.alt} width={s.w || undefined} height={s.h || undefined} loading="lazy" decoding="async" />
              <span class="mc-phone-zoom" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 20 20"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="8.5" cy="8.5" r="5.5" /><path d="M12.6 12.6L17 17M8.5 6V11M6 8.5H11" /></g></svg>
              </span>
            </button>
            <figcaption>{caption}</figcaption>
          </figure>
        ))}
      </div>
      {open && <Viewer s={open.s} caption={open.caption} onClose={() => { const f = open.from; setOpen(null); f.focus(); }} />}
    </>
  );
}

function Viewer({ s, caption, onClose }: { s: Shot; caption: string; onClose: () => void }): JSX.Element {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } else if (e.key === 'Tab') { e.preventDefault(); close.current?.focus(); } };
    const html = document.documentElement;
    const was = html.style.overflow;
    html.style.overflow = 'hidden';
    addEventListener('keydown', key);
    return () => { removeEventListener('keydown', key); html.style.overflow = was; };
  }, []);
  return (
    <div class="mc-view" role="dialog" aria-modal="true" aria-label={caption} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <figure class="mc-view-f" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <img src={s.url} alt={s.alt} width={s.w || undefined} height={s.h || undefined} decoding="async"
          style={{ aspectRatio: s.w && s.h ? `${s.w} / ${s.h}` : '780 / 1688' }} />
        <figcaption>{caption}</figcaption>
      </figure>
      <button ref={close} type="button" class="mc-view-x" onClick={onClose} aria-label="Close">×</button>
    </div>
  );
}
