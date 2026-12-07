// A tower's portrait on the landing page: the game's own layers (base, head, hardware), loaded from the game's
// folder and framed by the drawn box, so every tower's base ring has the same size (the game's own rule,
// src/rpg/ui/portrait.tsx). Styles: .tw in home.css.
import { RPG } from 'virtual:site-rpg';

/** The game's folder, relative to the landing page. */
export const GAME = './rpg/';

export function Tower({ k, label, frame = 0.8 }: { k: string; label: string; frame?: number }) {
  const a = RPG.portraits[k];
  if (!a) return <div class="tw" role="img" aria-label={label} style={{ aspectRatio: `1 / ${frame}` }} />;
  const ring = RPG.ring;
  let s = ring ? 0.56 / ring.w : Math.min(0.9 / a.box.w, (frame * 0.9) / a.box.h);
  if (ring) s = Math.min(s, 1.25 / a.box.w, (frame * 0.95) / a.box.h);
  const cx = a.box.x + a.box.w / 2, cy = a.box.y + a.box.h / 2;
  return (
    <div class="tw" role="img" aria-label={label} style={{ aspectRatio: `1 / ${frame}` }}>
      <div class="tw-c" style={{ left: (0.5 - cx * s) * 100 + '%', top: ((frame / 2 - cy * s) / frame) * 100 + '%', width: a.w * s * 100 + '%', aspectRatio: `${a.w} / ${a.h}` }}>
        {a.layers.map((src) => <img key={src} src={GAME + src} alt="" loading="lazy" decoding="async" draggable={false} />)}
      </div>
    </div>
  );
}
