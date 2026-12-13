// A tower's picture. The artist's layered images when src/rpg/art.ts has them (stacked, back to front); else our
// own stand-in: a gunmetal turret on an armoured plinth, one silhouette per weapon, varied by specialization
// (the index of its PATHS entry), with purple-lit hardware once a secondary mastery is fitted.
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { RPG_ART, headSpec, towerPortrait, type PortraitLayers } from '../art';
import { PATHS, type WeaponId } from '../contract';
import { askPortrait, liveRev } from '../live';
import { stillFor, stillRev, stillsOn, type Box as StillBox } from './stills';

interface Props {
  weapon: WeaponId; spec: string | null; secondary: WeaponId | null; class?: string; label?: string;
  /** The frame's height / width. The picture is laid out in a box of that shape (its width comes from CSS). */
  frame?: number;
}
type Box = { x: number; y: number; w: number; h: number };

/** Share of the frame's width the base ring takes when the art says where it is: the same for every weapon. */
const RING = 0.56;
/** Margin around the drawn part when the picture is fitted by its box alone. */
const MARGIN = 0.05;

/** QA only: boxes measured by hand (VITE_RPG_FAKEBOX = JSON {image url: box}), for testing the framing before
 *  the art kit's own boxes land. Empty in every normal build. */
const FAKE: Record<string, Box> = (() => {
  try { const j = import.meta.env.VITE_RPG_FAKEBOX as string | undefined; return j ? JSON.parse(j) as Record<string, Box> : {}; } catch { return {}; }
})();
function union(bs: Box[]): Box {
  const x0 = Math.min(...bs.map((b) => b.x)), y0 = Math.min(...bs.map((b) => b.y));
  const x1 = Math.max(...bs.map((b) => b.x + b.w)), y1 = Math.max(...bs.map((b) => b.y + b.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Where the layer canvas goes inside the frame (as shares of the frame), from the drawn box and the base ring. */
function place(w: number, h: number, box: Box, ring: Box | undefined, R: number): { left: number; top: number; width: number } {
  // scale s: frame widths per canvas pixel. With the ring known, the ring has the same size for every weapon
  // and a long barrel may reach out of the frame (up to a quarter of it) rather than shrink the tower;
  // the height must fit.
  let s = ring ? RING / ring.w : Math.min((1 - 2 * MARGIN) / box.w, (R * (1 - 2 * MARGIN)) / box.h);
  if (ring) s = Math.min(s, 1.25 / box.w, (R * (1 - MARGIN)) / box.h);
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  return { left: 0.5 - cx * s, top: (R / 2 - cy * s) / R, width: w * s, };
}

/** The baked portraits' canvas size: their boxes are in these pixels. */
const BAKED_PX = RPG_ART.portrait.size || 1536;
const scaleBox = (b: StillBox, k: number): StillBox => ({ x: b.x * k, y: b.y * k, w: b.w * k, h: b.h * k });

/** "Towers: Live 3D": the still of this tower made from its 3D model (src/rpg/ui/stills.ts), framed exactly as its
 *  baked portrait is (the same window, so the baked boxes scaled to the still's size), or null while there is none
 *  (the baked picture shows meanwhile). `wide`: the frame's width in device px, 0 before it is measured. */
export function stillArt(weapon: WeaponId, s: string | null, secondary: WeaponId | null, baked: PortraitLayers | null, wide: number, frame: number): PortraitLayers | null {
  if (!s || !wide || !stillsOn()) return null;
  // the canvas is wider than the frame by the framing's own factor (about 1.03 for the base ring at 0.56)
  const ring0 = RPG_ART.portrait.base?.box;
  const fit = baked?.box && ring0 ? place(BAKED_PX, BAKED_PX, baked.box, ring0, frame).width : 1.05;
  const st = stillFor({ weapon, spec: s, secondary: secondary && secondary !== weapon ? secondary : null }, wide * fit);
  if (!st) return null;
  const k = st.px / BAKED_PX;
  // the baked box when the baked picture has every part of this tower (head, and hardware when there is a second
  // weapon), so that the tower does not move when the setting changes; else the still's own box
  const whole = !!baked?.box && !baked.ring && baked.layers.length === (secondary && secondary !== weapon ? 3 : 2);
  const box = whole ? scaleBox(baked!.box!, k) : st.box ?? undefined;
  const ring = ring0 ? scaleBox(ring0, k) : undefined;
  return { layers: [st.url], w: st.px, h: st.px, ...(box ? { box } : {}), ...(ring ? { ring } : {}) };
}

/** The frame's width in device px (at most 3 device px a CSS px), measured before the first paint and again when
 *  it changes. */
function useWide(): [{ current: HTMLDivElement | null }, number] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [wide, setWide] = useState(0);
  const on = stillsOn();
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !on) return;
    const dpr = Math.min(3, Math.max(1, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1));
    const read = () => { const w = Math.round(el.getBoundingClientRect().width * dpr); setWide((p) => (p === w ? p : w)); };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [on]);
  return [ref, wide];
}

export function Portrait({ weapon, spec, secondary, class: cls = '', label, frame = 0.78 }: Props): JSX.Element {
  const [broken, setBroken] = useState(false);
  // the trial of pictures made on the device (src/rpg/live/): read here, so that this portrait is drawn again when
  // its device-made picture is ready (or the trial ends), whatever its parent does; and asked for when it shows
  void liveRev.value;
  // the stills of "Towers: Live 3D": read here for the same reason (a still ready, the setting changed)
  void stillRev.value;
  const [ref, wide] = useWide();
  useEffect(() => {
    const s = headSpec(weapon, spec);
    if (s) askPortrait(weapon, s, secondary);
  }, [weapon, spec, secondary]);
  let art: ReturnType<typeof towerPortrait> = null;
  try { art = towerPortrait(weapon, spec, secondary); } catch { art = null; }
  const still = stillArt(weapon, headSpec(weapon, spec), secondary, art, wide, frame);
  if (still) art = still;
  if (art && art.layers.length && (!broken || still)) {
    const fake = art.layers.every((l) => FAKE[l]) ? union(art.layers.map((l) => FAKE[l]!)) : undefined;
    const box = art.box ?? fake;
    const baseImg = RPG_ART.portrait.base;
    const ring = art.ring ?? baseImg?.box ?? (baseImg ? FAKE[baseImg.image] : undefined);
    // device-made layers (blob: URLs) were decoded before they were offered: drawn in the same frame, no blank one
    const imgs = art.layers.map((src) => {
      const dev = src.startsWith('blob:');
      return <img key={src} src={src} alt="" draggable={false} decoding={dev ? 'sync' : 'async'} onError={dev ? undefined : () => setBroken(true)} />;
    });
    if (box) {
      const p = place(art.w, art.h, box, ring, frame);
      return (
        <div ref={ref} class={`rp-portrait rp-art rp-framed ${cls}`} role="img" aria-label={label ?? weapon} style={{ aspectRatio: `1 / ${frame}` }}>
          <div class="rp-canvas" style={{ left: p.left * 100 + '%', top: p.top * 100 + '%', width: p.width * 100 + '%', aspectRatio: `${art.w} / ${art.h}` }}>{imgs}</div>
        </div>
      );
    }
    return (
      <div ref={ref} class={`rp-portrait rp-art ${cls}`} role="img" aria-label={label ?? weapon} style={{ aspectRatio: `1 / ${frame}` }}>
        {/* no box: the whole canvas, contained in the frame */}
        {imgs}
      </div>
    );
  }
  const v = Math.max(0, PATHS[weapon].findIndex((p) => p.id === spec)); // 0 also when not specialized
  return (
    <div ref={ref} class={`rp-portrait ${cls}`} role="img" aria-label={label ?? weapon} style={{ aspectRatio: `1 / ${frame}` }}>
      <svg viewBox="-4 6 214 154" aria-hidden="true">
        <Defs />
        <ellipse cx="100" cy="152" rx="78" ry="6" fill="#000" opacity="0.45" />
        <Base />
        <g transform="translate(96 104) scale(1.15) translate(-96 -104)">
          {HEADS[weapon](spec ? v : -1)}
          {secondary && <Secondary w={secondary} />}
        </g>
      </svg>
    </div>
  );
}

function Defs(): JSX.Element {
  return (
    <defs>
      <linearGradient id="rpM" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6d778a" /><stop offset="0.45" stop-color="#3a4252" /><stop offset="1" stop-color="#1d222c" /></linearGradient>
      <linearGradient id="rpM2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b5465" /><stop offset="1" stop-color="#171b23" /></linearGradient>
      <linearGradient id="rpB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c313b" /><stop offset="0.5" stop-color="#5d6474" /><stop offset="1" stop-color="#1b1f27" /></linearGradient>
      <filter id="rpGlow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
    </defs>
  );
}

const S = { stroke: '#0a0d13', 'stroke-width': 1.4, 'stroke-linejoin': 'round' } as const;
const Or = (x: number, y: number, w: number, h: number): JSX.Element => <rect x={x} y={y} width={w} height={h} rx="1" fill="#ff9a2e" filter="url(#rpGlow)" />;
const Cy = (x: number, y: number, w: number, h: number): JSX.Element => <rect x={x} y={y} width={w} height={h} rx="1" fill="#3ee6ff" filter="url(#rpGlow)" />;

function Base(): JSX.Element {
  return (
    <g>
      <path {...S} fill="url(#rpM2)" d="M26 150L44 128H156L174 150Z" />
      <path {...S} fill="url(#rpM)" d="M44 128L52 120H148L156 128Z" />
      <path {...S} fill="url(#rpM2)" d="M60 120L70 106H130L140 120Z" />
      <path fill="none" stroke="#7d879b" stroke-width="0.8" opacity="0.6" d="M48 131H152M66 109H134" />
      <path {...S} fill="#232934" d="M76 136H124L120 146H80Z" />
      {Cy(88, 139, 24, 4)}
      {Or(36, 140, 10, 3)}{Or(154, 140, 10, 3)}
      {Or(64, 124, 12, 2.5)}{Or(124, 124, 12, 2.5)}
      <rect {...S} x="84" y="98" width="32" height="10" rx="2" fill="url(#rpB)" />
    </g>
  );
}

/** The housing every head sits in; `w` widens it. */
function Body({ x = 62, w = 56, y = 54, h = 46 }: { x?: number; w?: number; y?: number; h?: number }): JSX.Element {
  return (
    <g>
      <path {...S} fill="url(#rpM)" d={`M${x + 8} ${y}H${x + w - 6}L${x + w} ${y + 8}V${y + h - 8}L${x + w - 8} ${y + h}H${x + 6}L${x} ${y + h - 10}V${y + 10}Z`} />
      <path {...S} fill="url(#rpM2)" d={`M${x + 4} ${y + 18}H${x + w * 0.55}L${x + w * 0.62} ${y + h - 6}H${x + 6}Z`} />
      <path fill="none" stroke="#8d97ab" stroke-width="0.8" opacity="0.55" d={`M${x + 9} ${y + 3}H${x + w - 8}`} />
      {Or(x + w * 0.35, y + 4, 12, 3)}
      {Cy(x + 10, y + h - 14, 10, 3)}
      <rect x={x + 10} y={y + 24} width="2" height="8" fill="#3ee6ff" opacity="0.9" /><rect x={x + 14} y={y + 24} width="2" height="8" fill="#3ee6ff" opacity="0.9" />
    </g>
  );
}

type Head = (v: number) => JSX.Element;

const gunner: Head = (v) => {
  const n = v === 1 ? 2 : v === 2 ? 1 : 3;
  const len = v === 2 ? 190 : v === 0 ? 178 : 170;
  const th = v === 1 ? 11 : v === 2 ? 7 : 6;
  const ys = n === 3 ? [70, 78, 86] : n === 2 ? [70, 84] : [79];
  return (
    <g>
      <Body />
      <rect {...S} x="114" y="62" width="14" height="38" rx="3" fill="url(#rpB)" />
      {ys.map((y) => <rect key={y} {...S} x="126" y={y} width={len - 126} height={th} rx="2" fill="url(#rpB)" />)}
      <rect {...S} x="138" y="64" width="6" height="34" rx="2" fill="#2a303b" />
      {v !== 2 && <rect {...S} x={len - 16} y="64" width="7" height="34" rx="2" fill="#2a303b" />}
      {ys.map((y) => <circle key={'m' + y} cx={len} cy={y + th / 2} r={th / 2 - 1} fill="#0a0d13" />)}
      {v === 2 && <g><rect {...S} x="128" y="62" width="34" height="9" rx="3" fill="url(#rpM)" /><circle cx="162" cy="66.5" r="3" fill="#3ee6ff" filter="url(#rpGlow)" /></g>}
    </g>
  );
};

const cannon: Head = (v) => {
  const end = v === 2 ? 186 : 176;
  const r = v === 0 ? 15 : 12;
  return (
    <g>
      <Body w={60} />
      <path {...S} fill="url(#rpB)" d={`M118 ${80 - r - 2}L${end - 10} ${80 - r + 3}V${80 + r - 3}L118 ${80 + r + 2}Z`} />
      <rect {...S} x="130" y={80 - r - 1} width="10" height={2 * r + 2} rx="2" fill="#2a303b" />
      {Or(132, 80 - r + 2, 6, 2)}
      <rect {...S} x={end - 12} y={80 - r - 3} width="14" height={2 * r + 6} rx="3" fill="url(#rpM)" />
      {v === 1
        ? [72, 80, 88].map((y) => <circle key={y} cx={end + 1} cy={y} r="3" fill="#0a0d13" />)
        : <ellipse cx={end + 1} cy="80" rx="3" ry={r - 3} fill="#0a0d13" />}
      {v === 2 && <rect {...S} x="150" y={80 - r - 6} width="18" height="5" rx="2" fill="url(#rpM2)" />}
    </g>
  );
};

const missile: Head = (v) => {
  // swarm: many small tubes; cruise: one big; guidance: two, with a sensor dish
  const rows = v === 0 ? 3 : v === 1 ? 1 : 2;
  const cellH = 48 / rows;
  return (
    <g>
      <Body x={58} w={44} />
      <path {...S} fill="url(#rpM)" d="M96 50H146L150 56V102L146 108H96Z" />
      {Array.from({ length: rows }, (_, r) => {
        const y = 56 + cellH * r + cellH / 2, rr = cellH * 0.3;
        return (
          <g key={r}>
            <rect x="100" y={y - cellH / 2 + 2} width="46" height={cellH - 4} rx="2" fill="#141820" />
            <rect {...S} x="128" y={y - rr} width="20" height={rr * 2} fill="#cfd5df" />
            <path {...S} fill="#ff9a2e" d={`M148 ${y - rr}L${148 + rr * 2.2} ${y}L148 ${y + rr}Z`} />
          </g>
        );
      })}
      {Or(102, 104, 14, 2.5)}
      {v === 2 && <g><path {...S} fill="none" d="M112 50V42" /><path {...S} fill="url(#rpM2)" d="M100 42Q114 28 128 42Z" /><circle cx="114" cy="39" r="2.5" fill="#3ee6ff" filter="url(#rpGlow)" /></g>}
    </g>
  );
};

const railgun: Head = (v) => {
  const end = v === 0 ? 192 : 182;
  const rails = v === 2 ? [62, 77, 92] : [64, 90];
  const th = v === 1 ? 9 : 6;
  return (
    <g>
      <Body x={56} w={52} />
      {v === 1 && [118, 140, 162].map((x) => <rect key={x} {...S} x={x} y="58" width="9" height="46" rx="2" fill="url(#rpM)" />)}
      {rails.map((y) => <path key={y} {...S} fill="url(#rpB)" d={`M104 ${y}H${end}L${end - 4} ${y + th}H104Z`} />)}
      {Cy(108, (rails[0]! + rails[rails.length - 1]!) / 2 + th / 2 - 2, end - 116, 3)}
      {rails.slice(1).map((y, i) => <rect key={'g' + y} x="108" y={(rails[i]! + th + y) / 2 - 1} width={end - 120} height="2" fill="#3ee6ff" opacity="0.5" />)}
    </g>
  );
};

const arc: Head = (v) => {
  // an emitter block wound with ring coils, two forward electrodes with the discharge between them.
  // chaining: more coils; voltage: heavier electrodes; network: two relay masts on the plinth
  const coils = v === 0 ? [118, 127, 136, 145] : [121, 133, 145];
  const gap = v === 1 ? 15 : 11;
  return (
    <g>
      <Body />
      <rect {...S} x="112" y="64" width="42" height="32" rx="4" fill="url(#rpM2)" />
      {coils.map((x) => <g key={x}><rect {...S} x={x - 3} y="60" width="6" height="40" rx="2.5" fill="#2a303b" /><rect x={x - 1} y="62" width="2" height="36" fill="#3ee6ff" opacity="0.85" filter="url(#rpGlow)" /></g>)}
      {[-1, 1].map((s) => (
        <path key={s} {...S} fill="url(#rpB)" d={`M152 ${80 + s * 4}L178 ${80 + s * gap}V${80 + s * (gap + (v === 1 ? 8 : 6))}L150 ${80 + s * 14}Z`} />
      ))}
      <path fill="none" stroke="#d8fbff" stroke-width="1.7" filter="url(#rpGlow)" d={`M178 ${80 - gap}L171 ${80 - 3}L180 ${80 + 2}L172 ${80 + gap}`} />
      {v === 2 && [-1, 1].map((s) => (
        <g key={'p' + s}>
          <rect {...S} x={s < 0 ? 44 : 142} y="110" width="16" height="10" fill="url(#rpM)" />
          <path {...S} fill="url(#rpB)" d={s < 0 ? 'M49 110L51 92H55L57 110Z' : 'M147 110L149 92H153L155 110Z'} />
          <rect x={s < 0 ? 47 : 145} y="96" width="12" height="2" fill="#3ee6ff" filter="url(#rpGlow)" />
        </g>
      ))}
    </g>
  );
};

const beam: Head = (v) => {
  const end = v === 0 ? 182 : 168;
  const lensR = v === 1 ? 17 : 11;
  return (
    <g>
      <Body />
      <path {...S} fill="url(#rpB)" d={`M116 70H${end - 8}L${end} 74V86L${end - 8} 90H116Z`} />
      {(v === 2 ? [130, 142, 154] : [134, 152]).map((x) => <rect key={x} {...S} x={x} y="66" width="6" height="28" rx="2" fill="url(#rpM)" />)}
      {v === 2 && [130, 142, 154].map((x) => <rect key={'c' + x} x={x + 1.5} y="68" width="3" height="3" fill="#3ee6ff" />)}
      <ellipse {...S} cx={end + 2} cy="80" rx={v === 1 ? 6 : 4} ry={lensR} fill="url(#rpM)" />
      <ellipse cx={end + 4} cy="80" rx={v === 1 ? 3.5 : 2.5} ry={lensR - 4} fill="#3ee6ff" filter="url(#rpGlow)" />
    </g>
  );
};

/** Plasma's hot rose-pink glow (the artist's) and its white-hot core. */
const PK = '#ff3a8c', PK_CORE = '#ffe3f0';
const orb = (cx: number, cy: number, rx: number, ry = rx): JSX.Element => (
  <g filter="url(#rpGlow)"><ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={PK} /><ellipse cx={cx} cy={cy} rx={rx * 0.45} ry={ry * 0.45} fill={PK_CORE} /></g>
);

const plasma: Head = (v) => {
  // plain: a short barrel in two containment rings with a shot at the muzzle; lance: long and narrow, three rings,
  // a stretched heavy shot; field: wide, a big orb held in two prongs; storm: three short nozzles in a fan
  if (v === 2) {
    return (
      <g>
        <Body w={58} />
        <rect {...S} x="114" y="62" width="14" height="36" rx="3" fill="url(#rpM)" />
        {[[-9, 66], [0, 80], [9, 94]].map(([d, y]) => (
          <g key={y}>
            <path {...S} fill="url(#rpB)" d={`M126 ${y - 5}L160 ${y - 5 + d}V${y + 5 + d}L126 ${y + 5}Z`} />
            <rect {...S} x="140" y={y - 7 + d * 0.4} width="6" height="14" rx="2" fill="#2a303b" />
            {orb(163, y + d, 3.6)}
          </g>
        ))}
      </g>
    );
  }
  const end = v === 0 ? 186 : v === 1 ? 160 : 170;
  const r = v === 0 ? 7 : v === 1 ? 14 : 10;
  const rings = v === 0 ? [134, 150, 166] : v === 1 ? [132] : [134, 152];
  return (
    <g>
      <Body w={v === 1 ? 62 : 58} />
      <path {...S} fill="url(#rpB)" d={`M116 ${80 - r - 3}L${end - 6} ${80 - r}V${80 + r}L116 ${80 + r + 3}Z`} />
      {rings.map((x) => (
        <g key={x}>
          <rect {...S} x={x} y={80 - r - 4} width="7" height={2 * r + 8} rx="2" fill="#2a303b" />
          <rect x={x + 2.5} y={80 - r - 1} width="2" height={2 * r + 2} fill={PK} opacity="0.9" filter="url(#rpGlow)" />
        </g>
      ))}
      {v === 1
        ? <g>
          <path {...S} fill="url(#rpM)" d={`M${end - 8} ${80 - r - 2}L${end + 10} ${80 - r - 8}V${80 - r - 2}L${end} ${80 - r + 4}Z`} />
          <path {...S} fill="url(#rpM)" d={`M${end - 8} ${80 + r + 2}L${end + 10} ${80 + r + 8}V${80 + r + 2}L${end} ${80 + r - 4}Z`} />
          {orb(end + 6, 80, 10)}
        </g>
        : <g>
          <ellipse {...S} cx={end - 2} cy="80" rx="5" ry={r + 3} fill="url(#rpM)" />
          {v === 0 ? orb(end + 6, 80, 8, 4) : orb(end + 4, 80, 6)}
        </g>}
    </g>
  );
};

const HEADS: Record<WeaponId, Head> = { gunner, cannon, missile, railgun, arc, beam, plasma };

/** The secondary mastery's hardware: a purple-lit module on the back of the housing, shaped by the lending weapon. */
function Secondary({ w }: { w: WeaponId }): JSX.Element {
  const P = '#b26bff';
  const glow = (el: JSX.Element): JSX.Element => <g filter="url(#rpGlow)">{el}</g>;
  const accent: Record<WeaponId, JSX.Element> = {
    gunner: <g><circle {...S} cx="58" cy="66" r="10" fill="url(#rpM)" />{glow(<circle cx="58" cy="66" r="4" fill={P} />)}</g>,
    cannon: <g><rect {...S} x="44" y="58" width="20" height="10" rx="3" fill="url(#rpB)" />{glow(<rect x="46" y="61" width="6" height="4" fill={P} />)}</g>,
    missile: <g><path {...S} fill="url(#rpM)" d="M44 52H64V70H44Z" />{glow(<path fill={P} d="M48 56L58 61L48 66Z" />)}</g>,
    railgun: <g>{[48, 56].map((x) => <rect key={x} {...S} x={x} y="46" width="5" height="26" fill="url(#rpB)" />)}{glow(<rect x="53" y="48" width="3" height="22" fill={P} />)}</g>,
    arc: <g>{[50, 60].map((x) => <g key={x}><rect {...S} x={x - 3} y="44" width="6" height="22" fill="#2a303b" />{[48, 54, 60].map((y) => <ellipse key={y} cx={x} cy={y} rx="5" ry="1.8" fill="none" stroke={P} stroke-width="1.3" />)}</g>)}{glow(<path fill="none" stroke={P} stroke-width="1.3" d="M50 42L55 38L60 42" />)}</g>,
    beam: <g><rect {...S} x="44" y="56" width="18" height="14" rx="3" fill="url(#rpM)" />{glow(<circle cx="53" cy="63" r="4.5" fill={P} />)}</g>,
    plasma: <g><circle {...S} cx="54" cy="62" r="9" fill="url(#rpM)" /><circle cx="54" cy="62" r="6.5" fill="none" stroke="#2a303b" stroke-width="2" />{glow(<circle cx="54" cy="62" r="4" fill={P} />)}{glow(<path fill="none" stroke={P} stroke-width="1.2" d="M45 52l3 3M63 52l-3 3" />)}</g>,
  };
  return (
    <g>
      <path {...S} fill="url(#rpM2)" d="M50 70H66V98H54L50 92Z" />
      {glow(<rect x="54" y="76" width="3" height="16" rx="1" fill={P} />)}
      {glow(<rect x="60" y="76" width="3" height="16" rx="1" fill={P} />)}
      {accent[w]}
      {glow(<rect x="86" y="101" width="28" height="2.5" rx="1" fill={P} />)}
    </g>
  );
}
