// The machine's two pictures on this page:
// - Layers: the layered portrait of src/mastery/art.ts (chassis, then one layer per mounted mastery in
//   MACHINE_ART.order), with the image base this page needs (the shared Portrait builds its paths from
//   MACHINE_ART.base, which is relative to the game's page, not to a site page);
// - BoardMachine: the same machine as it stands on the board, from MACHINE_BOARD (src/art/machine.ts), drawn
//   the way src/view/machine.ts draws it: shadows, chassis, the paint band of its first mastery, then each
//   module (idle loop or base) with its turret turned to one of 16 facings.
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { MACHINE_ART } from '../../mastery/art';
import type { MasteryId } from '../../mastery/contract';
import { MASTERY_RULES } from '../../mastery/data/rules';
import { TREE } from '../../mastery/model';
import { MACHINE_BOARD, type MachineFrameId } from '../../art/machine';
import type { Frame } from '../../art/manifest';
import { FRAMES, gameArt, machineArtBase } from './data';

export function Layers({ mount, frame, root }: { mount: readonly MasteryId[]; frame: number; root: string }): JSX.Element {
  const id = FRAMES[frame]?.id ?? MACHINE_ART.frames[0];
  const dir = `${machineArtBase(root)}/${id}`;
  const runs = MACHINE_ART.order.filter((m) => mount.includes(m));
  const label = `${MASTERY_RULES.machine.name}, ${FRAMES[frame]?.frame ?? ''}: ${runs.map((m) => TREE.lane[m]?.title ?? m).join(' and ') || 'no mastery mounted'}`;
  return (
    <div class="mc-layers" role="img" aria-label={label}>
      <img src={`${dir}/chassis.webp`} alt="" draggable={false} decoding="async" width={MACHINE_ART.size} height={MACHINE_ART.size} />
      {runs.map((m) => (
        <img key={id + m} class="mc-layer" src={`${dir}/${m}.webp`} alt="" draggable={false} decoding="async" width={MACHINE_ART.size} height={MACHINE_ART.size}
          onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
      ))}
    </div>
  );
}

/** Preload the other frames' chassis once the page is idle, so switching frames does not flash. */
export function preloadFrames(root: string): void {
  for (const f of FRAMES) { const i = new Image(); i.decoding = 'async'; i.src = `${machineArtBase(root)}/${f.id}/chassis.webp`; }
}

const IMAGES = new Map<string, HTMLImageElement>();
function atlas(src: string, onLoad: () => void): HTMLImageElement | null {
  let img = IMAGES.get(src);
  if (!img) { img = new Image(); img.decoding = 'async'; img.src = src; IMAGES.set(src, img); }
  if (img.complete && img.naturalWidth > 0) return img;
  img.addEventListener('load', onLoad, { once: true });
  return null;
}

function draw(ctx: CanvasRenderingContext2D, img: CanvasImageSource, f: Frame, gx: number, gy: number, k: number): void {
  if (f[2] <= 1 && f[3] <= 1) return;
  ctx.drawImage(img, f[0], f[1], f[2], f[3], gx - f[4] * k, gy - f[5] * k, f[2] * k, f[3] * k);
}

/** Facing of the turrets at time t (ms): a slow sweep round the compass, pausing on each facing. */
export function sweepFacing(t: number, n = 16, msPerFacing = 420): number {
  return ((Math.floor(t / msPerFacing) % n) + n) % n;
}

export function BoardMachine({ mount, frame, root, size = 140 }: { mount: readonly MasteryId[]; frame: number; root: string; size?: number }): JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null);
  const [tick, setTick] = useState(0);
  const id = (FRAMES[frame]?.id ?? 'industrial') as MachineFrameId;
  const data = MACHINE_BOARD[id];
  useEffect(() => {
    const c = ref.current;
    if (!c || !data) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const img = atlas(gameArt(data.image, root), () => setTick((x) => x + 1));
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(3, (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1);
    c.width = Math.round(size * dpr); c.height = Math.round(size * dpr);
    // one tile and a little: the sprite's highest point (data.top) above the anchor, its feet below it
    const k = (size * dpr) / (data.ppt * 1.5);
    const gx = c.width / 2, gy = c.height * 0.7;
    const order = data.order.filter((m) => mount.includes(m));
    let raf = 0, visible = true, last = -1;
    const paint = (now: number): void => {
      ctx.clearRect(0, 0, c.width, c.height);
      // the pad's tile
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.strokeStyle = 'rgba(217,195,138,0.35)';
      ctx.lineWidth = dpr;
      const t = data.ppt * k;
      ctx.beginPath(); ctx.roundRect?.(gx - t / 2, gy - t * 0.5, t, t * 0.78, 6 * dpr); ctx.fill(); ctx.stroke();
      if (!img) return;
      const s = data.shadowScale;
      draw(ctx, img, data.chassis.shadow, gx, gy, k * s);
      for (const m of order) { const sh = data.modules[m]?.shadow; if (sh) draw(ctx, img, sh, gx, gy, k * s); }
      draw(ctx, img, data.chassis.base, gx, gy, k);
      const band = mount[0] ? data.chassis.bands[mount[0]] : undefined;
      if (band) draw(ctx, img, band, gx, gy, k);
      const facing = still ? 3 : sweepFacing(now);
      for (const m of order) {
        const mod = data.modules[m];
        if (!mod) continue;
        if (mod.idle && mod.idle.frames.length && !still) draw(ctx, img, mod.idle.frames[Math.floor((now / 1000) * mod.idle.fps) % mod.idle.frames.length], gx, gy, k);
        else draw(ctx, img, mod.base, gx, gy, k);
        if (mod.turret && mod.turret.frames.length) draw(ctx, img, mod.turret.frames[facing % mod.turret.frames.length], gx, gy, k);
      }
    };
    const loop = (now: number): void => {
      raf = 0;
      if (!visible || document.hidden) return;
      // 12 pictures a second is all the loops and the sweep need
      if (now - last >= 80) { last = now; paint(now); }
      raf = requestAnimationFrame(loop);
    };
    paint(typeof performance !== 'undefined' ? performance.now() : 0);
    if (!still && img) raf = requestAnimationFrame(loop);
    const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver((es) => {
      visible = es.some((e) => e.isIntersecting);
      if (visible && !raf && !still && img) raf = requestAnimationFrame(loop);
    }) : null;
    io?.observe(c);
    const vis = (): void => { if (!document.hidden && visible && !raf && !still && img) raf = requestAnimationFrame(loop); };
    document.addEventListener('visibilitychange', vis);
    return () => { if (raf) cancelAnimationFrame(raf); io?.disconnect(); document.removeEventListener('visibilitychange', vis); };
  }, [id, mount.join(','), root, size, tick]);
  const label = `${MASTERY_RULES.machine.name} on the board, ${FRAMES[frame]?.frame ?? ''}`;
  return <canvas ref={ref} class="mc-board-cv" style={{ width: size + 'px', height: size + 'px' }} role="img" aria-label={label} />;
}
