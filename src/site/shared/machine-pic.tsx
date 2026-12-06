// The machine's layered portrait for site pages: chassis of a frame, then the modules of the masteries it runs,
// back to front in the art's order (src/mastery/art.ts via virtual:site-machine). The pictures come from the
// game build: <root>play/art/machine/<frame>/<layer>.webp, so every site page reaches them the same way.
//
//   <MachinePic root="../" frame="modern" mods={['shooter', 'storm']} size={220} />
//
// A change of frame or modules cross-fades: every layer once shown stays mounted and only its opacity changes,
// so nothing reloads. `lazy` holds the pictures back until the portrait is near the screen.
import { useEffect, useRef, useState } from 'preact/hooks';
import { MACHINE } from 'virtual:site-machine';
import './machine-pic.css';

export interface MachinePicProps {
  /** Relative path from the page to the site root, ending in "/". */
  root: string;
  /** A frame id of the art (industrial, modern, future) or an index into them. */
  frame: string | number;
  /** Mastery ids whose modules are bolted on. */
  mods: readonly string[];
  /** Width and height in CSS pixels; omitted, the portrait fills its box (square). */
  size?: number;
  lazy?: boolean;
  /** Accessible description; omitted, the portrait is decorative. */
  label?: string;
  class?: string;
  /** Scale the pictures inside the box (the machine fills about half of its canvas): 1.4 fills a hero. The
   *  pictures may then reach outside the box, so give its container room or overflow: hidden. */
  zoom?: number;
}

export function machineLayer(root: string, frame: string, layer: string): string {
  const r = root.endsWith('/') ? root : root + '/';
  return `${r}play/${MACHINE.art.base}/${frame}/${layer}.webp`;
}

export function MachinePic({ root, frame, mods, size, lazy, label, class: cls, zoom }: MachinePicProps) {
  const frames = MACHINE.art.frames;
  const f = typeof frame === 'number' ? frames[Math.max(0, Math.min(frames.length - 1, frame))] : frames.includes(frame) ? frame : frames[0];
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(!lazy);
  const seen = useRef(new Set<string>());
  const loaded = useRef(new Set<string>());
  const [, bump] = useState(0);
  useEffect(() => {
    if (near) return;
    const el = box.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setNear(true); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: '400px 200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);

  const on = new Set<string>([`${f}/chassis`, ...mods.map((m) => `${f}/${m}`)]);
  if (near) for (const k of on) seen.current.add(k);
  const order = (k: string): number => {
    const [fr, layer] = k.split('/');
    return (fr === f ? 1000 : frames.indexOf(fr) * 100) + (layer === 'chassis' ? 0 : 1 + MACHINE.art.order.indexOf(layer));
  };
  const layers = [...seen.current].sort((a, b) => order(a) - order(b));
  return (
    <div ref={box} class={'mpic' + (cls ? ' ' + cls : '')} style={{ ...(size ? { width: size + 'px', height: size + 'px' } : null), ...(zoom ? { '--z': String(zoom) } : null) }}
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : 'true'}>
      {layers.map((k) => {
        const [fr, layer] = k.split('/');
        return <img key={k} class={(on.has(k) ? 'on' : '') + (loaded.current.has(k) ? ' ld' : '')} src={machineLayer(root, fr, layer)} alt="" width={MACHINE.art.size} height={MACHINE.art.size}
          draggable={false} decoding="async" onLoad={() => { loaded.current.add(k); bump((n) => n + 1); }} />;
      })}
    </div>
  );
}

/** Lane colour and title by mastery id. */
export function laneOf(id: string) {
  return MACHINE.lanes.find((l) => l.id === id);
}
