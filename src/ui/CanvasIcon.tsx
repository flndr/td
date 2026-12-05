// Copies an icon canvas from the renderer into its own canvas, so the same source canvas can
// appear in several places (the renderer may cache and reuse its icon canvases).
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { EnemyId, TowerId } from '../types';
import { act, iconEpoch } from './store';

type Props =
  | { kind: 'tower'; type: TowerId; size: number; tier?: number; class?: string }
  | { kind: 'enemy'; type: EnemyId; size: number; class?: string };

export function CanvasIcon(p: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const epoch = iconEpoch.value;
  const tier = p.kind === 'tower' ? p.tier ?? 0 : 0;
  useLayoutEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = Math.round(p.size * dpr);
    if (c.width !== px) { c.width = px; c.height = px; }
    const g = c.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, px, px);
    let src: HTMLCanvasElement | null = null;
    try {
      src = p.kind === 'tower' ? act().towerIcon(p.type, p.size, tier) : act().enemyIcon(p.type, p.size);
    } catch { src = null; }
    if (src && src.width > 0 && src.height > 0) g.drawImage(src, 0, 0, px, px);
  }, [p.kind, p.type, p.size, tier, epoch]);
  return (
    <canvas
      ref={ref}
      class={'cicon ' + (p.class ?? '')}
      style={{ width: `${p.size}px`, height: `${p.size}px` }}
      aria-hidden="true"
    />
  );
}
