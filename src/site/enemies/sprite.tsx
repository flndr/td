// Unit sprites of the Enemies page: frames from each age's art manifest (src/art/ages/<age>.ts, loaded on demand
// as its own chunk), drawn from the game's atlases (units.webp, boss.webp) with a short walking loop.
import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import type { AgeArt, Frame, UnitKind } from '../../art/manifest';
import type { AgeId } from '../../types';
import { ART_BASE } from './config';
import type { KindId } from './data';

const LOADERS: Record<AgeId, () => Promise<AgeArt | null>> = {
  stone: () => import('../../art/ages/stone').then((m) => m.stone),
  bronze: () => import('../../art/ages/bronze').then((m) => m.bronze),
  medieval: () => import('../../art/ages/medieval').then((m) => m.medieval),
  industrial: () => import('../../art/ages/industrial').then((m) => m.industrial),
  modern: () => import('../../art/ages/modern').then((m) => m.modern),
  future: () => import('../../art/ages/future').then((m) => m.future),
};

/** Loaded art per age: undefined = not asked yet or loading, null = the age has no art. */
export const ART = signal<Partial<Record<AgeId, AgeArt | null>>>({});
const asked = new Set<AgeId>();
export function loadArt(age: AgeId): void {
  if (asked.has(age)) return;
  asked.add(age);
  LOADERS[age]().then(
    (a) => { ART.value = { ...ART.value, [age]: a }; },
    () => { ART.value = { ...ART.value, [age]: null }; },
  );
}

/** The age's sprite set for one of the nine kinds. */
export function unitOf(art: AgeArt | null | undefined, kind: KindId): UnitKind | null {
  if (!art) return null;
  if (kind === 'ageboss') return art.boss;
  return art.units.kinds[kind] ?? null;
}
/** The age's name for a kind (from the art). */
export function unitName(art: AgeArt | null | undefined, kind: KindId): string | null {
  return unitOf(art, kind)?.name ?? null;
}

/** "art/stone/units.webp" (relative to the game page) -> URL relative to this page. */
export function artUrl(image: string): string { return ART_BASE + image.replace(/^art\//, ''); }

const images = new Map<string, HTMLImageElement>();
function image(url: string, onload: () => void): HTMLImageElement {
  let img = images.get(url);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = url;
    images.set(url, img);
  }
  if (!img.complete) img.addEventListener('load', onload, { once: true });
  return img;
}

// ---------- one shared animation clock ----------

const FPS = 7;
const drawers = new Set<(frame: number) => void>();
let raf = 0;
function tick(t: number): void {
  const f = Math.floor((t / 1000) * FPS);
  for (const d of drawers) d(f);
  raf = drawers.size ? requestAnimationFrame(tick) : 0;
}
function addDrawer(d: (frame: number) => void): () => void {
  drawers.add(d);
  if (!raf) raf = requestAnimationFrame(tick);
  return () => { drawers.delete(d); };
}
const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Facing that looks towards the viewer, a little to the right (index 0 = east, clockwise). */
function viewFacing(n: number): number { return Math.round((n * 3) / 16) % n; }

/** Bounding box over the walk frames of one facing, relative to the anchor. */
function box(frames: readonly Frame[]): { l: number; t: number; r: number; b: number } {
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (const [, , w, h, ax, ay] of frames) {
    l = Math.min(l, -ax); t = Math.min(t, -ay); r = Math.max(r, w - ax); b = Math.max(b, h - ay);
  }
  return { l, t, r, b };
}

export interface SpriteProps {
  age: AgeId;
  kind: KindId;
  /** CSS pixels of the square box. */
  size: number;
  /** Walk in place (off for small icons). */
  walk?: boolean;
  /** Largest zoom: CSS px per sprite px (sprites are baked at 78 px a tile, 2x the phone board). */
  maxZoom?: number;
  label?: string;
}

export function Sprite({ age, kind, size, walk = true, maxZoom = 1, label }: SpriteProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const art = ART.value[age];
  useEffect(() => { loadArt(age); }, [age]);
  const unit = unitOf(art, kind);
  const sheet = art ? (kind === 'ageboss' ? art.boss.image : art.units.image) : null;

  useEffect(() => {
    const cv = ref.current;
    if (!cv || !unit || !sheet) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = Math.round(size * dpr);
    cv.height = Math.round(size * dpr);
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const facing = viewFacing(unit.facings);
    const frames = unit.sprites.slice(facing * unit.frames, facing * unit.frames + unit.frames);
    const bb = box(frames);
    const pad = 4;
    const zoom = Math.min(maxZoom, (size - pad * 2) / (bb.r - bb.l), (size - pad * 2) / (bb.b - bb.t));
    const k = zoom * dpr;
    // anchor so that the box is centred
    const gx = (cv.width - (bb.r - bb.l) * k) / 2 - bb.l * k;
    const gy = (cv.height - (bb.b - bb.t) * k) / 2 - bb.t * k;
    let last = -1;
    let img: HTMLImageElement;
    const draw = (f: number) => {
      const i = frames.length > 1 && walk && !reduced ? f % frames.length : 0;
      if (i === last || !img.complete || !img.naturalWidth) return;
      last = i;
      const [x, y, w, h, ax, ay] = frames[i];
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, x, y, w, h, gx - ax * k, gy - ay * k, w * k, h * k);
    };
    img = image(artUrl(sheet), () => { last = -1; draw(0); });
    draw(0);
    if (!walk || reduced || frames.length < 2) return;
    let stop: (() => void) | null = null;
    const io = new IntersectionObserver((es) => {
      const vis = es.some((e) => e.isIntersecting);
      if (vis && !stop) stop = addDrawer(draw);
      else if (!vis && stop) { stop(); stop = null; }
    });
    io.observe(cv);
    return () => { io.disconnect(); stop?.(); };
  }, [unit, sheet, size, walk, maxZoom]);

  return (
    <span class="en-sprite" style={{ width: size + 'px', height: size + 'px' }}>
      {unit ? <canvas ref={ref} role="img" aria-label={label ?? unit.name} style={{ width: size + 'px', height: size + 'px' }} />
        : <span class="en-sprite-wait" aria-hidden="true" />}
    </span>
  );
}
