// A tower form drawn from the game's baked atlas: the base, then the turning part at one facing (or the first
// idle frame), scaled to fit a square canvas. The frames come from the site build's virtual:site-art (taken from
// src/art/manifest.ts at build time, so the 200 KB manifest is not shipped). Images load only when the sprite
// comes near the screen, each atlas once. Pixels are never read back.
import { useEffect, useRef } from 'preact/hooks';
import { TOWER_ART, type SiteTowerArt } from 'virtual:site-art';
import { AGE_IDS } from '../../data/ages';
import { TOWERS } from '../../config';
import type { AgeIx, TowerId } from '../../types';
import { ART_BASE } from './config';

type Fr = SiteTowerArt['base'];

export function formArt(f: TowerId, age: AgeIx): SiteTowerArt | null {
  return TOWER_ART[AGE_IDS[age]]?.[f] ?? null;
}

/** URL of an atlas: the manifest's 'art/<age>/<file>' under ART_BASE. */
export function artUrl(image: string): string { return ART_BASE + image.replace(/^art\//, ''); }

const images = new Map<string, Promise<HTMLImageElement>>();
function load(url: string): Promise<HTMLImageElement> {
  let p = images.get(url);
  if (!p) {
    p = new Promise((res, rej) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => res(img);
      img.onerror = () => { images.delete(url); rej(new Error('art ' + url)); };
      img.src = url;
    });
    images.set(url, p);
  }
  return p;
}

function draw(cv: HTMLCanvasElement, img: HTMLImageElement, art: SiteTowerArt, size: number): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const px = Math.round(size * dpr);
  if (cv.width !== px) { cv.width = px; cv.height = px; }
  const g = cv.getContext('2d');
  if (!g) return;
  const fs: Fr[] = art.turret ? [art.base, art.turret] : [art.base];
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (const f of fs) { l = Math.min(l, -f[4]); t = Math.min(t, -f[5]); r = Math.max(r, f[2] - f[4]); b = Math.max(b, f[3] - f[5]); }
  const w = r - l, h = b - t;
  // fit the box, but never more than 1.15x the board scale (sprites are baked at 78 px per tile)
  const k = Math.min(px * 0.94 / w, px * 0.94 / h, (px / 78) * 1.15);
  const ox = (px - w * k) / 2 - l * k, oy = (px - h * k) / 2 - t * k;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, px, px);
  g.imageSmoothingQuality = 'high';
  for (const f of fs) g.drawImage(img, f[0], f[1], f[2], f[3], ox - f[4] * k, oy - f[5] * k, f[2] * k, f[3] * k);
}

let io: IntersectionObserver | null = null;
const waiting = new Map<Element, () => void>();
function watch(el: Element, go: () => void): () => void {
  if (typeof IntersectionObserver === 'undefined') { go(); return () => {}; }
  if (!io) {
    io = new IntersectionObserver((list) => {
      for (const e of list) {
        if (!e.isIntersecting) continue;
        const fn = waiting.get(e.target);
        waiting.delete(e.target);
        io!.unobserve(e.target);
        fn?.();
      }
    }, { rootMargin: '400px 400px' });
  }
  waiting.set(el, go);
  io.observe(el);
  return () => { waiting.delete(el); io?.unobserve(el); };
}

/** The sprite of a tower form, `size` CSS px square; a role-coloured disc shows until the art is drawn. */
export function Sprite({ family, age, size, label }: { family: TowerId; age: AgeIx; size: number; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const art = formArt(family, age);
  useEffect(() => {
    const cv = ref.current;
    if (!cv || !art) return;
    cv.dataset.state = 'wait';
    let live = true;
    const stop = watch(cv, () => {
      load(artUrl(art.image)).then((img) => {
        if (!live) return;
        draw(cv, img, art, size);
        cv.dataset.state = 'drawn';
      }).catch(() => { if (live) cv.dataset.state = 'failed'; });
    });
    return () => { live = false; stop(); };
  }, [family, age, size]);
  const name = label ?? art?.name ?? family;
  return (
    <span class="tw-sprite" style={{ width: size + 'px', height: size + 'px', '--rc': TOWERS[family].color }}>
      <canvas ref={ref} width={size} height={size} role="img" aria-label={name} data-form={`${family}.${AGE_IDS[age]}`}
        style={{ width: size + 'px', height: size + 'px' }} />
    </span>
  );
}
