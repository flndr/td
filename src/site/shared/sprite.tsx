// A tower form drawn from the game's own atlas (base plus one turret frame), with plain <img> crops:
// no canvas, native lazy loading, and the box keeps its size before the image arrives.
import { TOWER_ART, type SiteTowerArt } from 'virtual:site-art';

export function towerArt(age: string, family: string): SiteTowerArt | null {
  return TOWER_ART[age]?.[family] ?? null;
}

interface Props {
  root: string;
  age: string;
  family: string;
  /** Box size in CSS px (square). */
  size: number;
  lazy?: boolean;
  alt?: string;
}

type Fr = readonly [number, number, number, number, number, number];

export function TowerSprite({ root, age, family, size, lazy = true, alt = '' }: Props) {
  const a = towerArt(age, family);
  if (!a) return <span class="s-sprite" style={{ width: size + 'px', height: size + 'px' }} />;
  const parts: Fr[] = a.turret ? [a.base, a.turret] : [a.base];
  // bounding box around the anchor (0, 0)
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [, , w, h, ax, ay] of parts) {
    x0 = Math.min(x0, -ax); y0 = Math.min(y0, -ay); x1 = Math.max(x1, w - ax); y1 = Math.max(y1, h - ay);
  }
  const bw = x1 - x0, bh = y1 - y0;
  const k = Math.min(size / bw, size / bh, 1);
  const ox = (size - bw * k) / 2, oy = (size - bh * k) / 2;
  const src = `${root}play/${a.image}`;
  return (
    <span class="s-sprite" role={alt ? 'img' : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : 'true'}
      style={{ position: 'relative', display: 'block', width: size + 'px', height: size + 'px', flex: 'none' }}>
      {parts.map(([x, y, w, h, ax, ay], i) => (
        <span key={i} style={{
          position: 'absolute', overflow: 'hidden',
          left: ox + (-ax - x0) * k + 'px', top: oy + (-ay - y0) * k + 'px', width: w * k + 'px', height: h * k + 'px',
        }}>
          <img src={src} alt="" loading={lazy ? 'lazy' : 'eager'} decoding="async" draggable={false}
            style={{ position: 'absolute', left: -x * k + 'px', top: -y * k + 'px', maxWidth: 'none', width: 'auto', height: 'auto', transformOrigin: '0 0', transform: `scale(${k})` }} />
        </span>
      ))}
    </span>
  );
}
