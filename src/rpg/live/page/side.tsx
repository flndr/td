// Section 1, side by side: a picker of the 28 combinations; baked and device-made at board size exactly as the
// board draws them (the board's own reduction and blit), the same enlarged three times, every facing (turning on
// request), the two portraits, and one laid over the other. Owner: PAGE.
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import type { LiveBoardData, LivePortraitData } from '../render';
import type { KeptSet } from '../keep';
import { COMBOS, SECONDARIES, SEC_NAME, SPECS, SPEC_NAME, bakedPortrait, comboName, loadBaked, loadImage, type Combo, type Secondary, type Spec } from './combos';
import { boardTile, buildLook, deviceArt, devicePpt, diag, drawLook, keptBoard, keptPortrait, late, making, quality, settingsText, support, type Look } from './device';
import { ms } from './measure';
import { Busy, Err, Section, Seg, Tag, useJob } from './ui';
import { breakdown, breakdownLines, topLine } from './kinds';
import { record } from './results';

export const picked = signal<Combo>(COMBOS.find((c) => c.spec === 'rapid' && c.secondary === 'arc') ?? COMBOS[0]);

/* ---------------------------------------------------------------- drawing cells */

/** A cell of 2 x 2 tiles at tile size Se device px, the tower's anchor (its tile centre) at (1, 1.2) tiles. */
function cellSize(Se: number): { W: number; H: number; gx: number; gy: number } {
  return { W: Math.round(Se * 2), H: Math.round(Se * 2), gx: Math.round(Se), gy: Math.round(Se * 1.2) };
}

function ground(g: CanvasRenderingContext2D, x: number, y: number, W: number, H: number, Se: number, gx: number, gy: number): void {
  g.fillStyle = '#1c2434'; g.fillRect(x, y, W, H);
  g.strokeStyle = 'rgba(170,200,255,0.12)'; g.lineWidth = 1;
  g.strokeRect(Math.round(x + gx - Se / 2) + 0.5, Math.round(y + gy - Se / 2) + 0.5, Math.round(Se) - 1, Math.round(Se) - 1);
}

/** Draws one look into a canvas at 1:1 device pixels; the canvas's CSS size is device px / dpr x `zoom`. */
function paintCell(c: HTMLCanvasElement | null, L: Look | null, Se: number, dpr: number, f: number, zoom: number, over?: { L: Look | null; a: number }): void {
  if (!c) return;
  const { W, H, gx, gy } = cellSize(Se);
  if (c.width !== W) c.width = W;
  if (c.height !== H) c.height = H;
  c.style.width = `${(W / dpr) * zoom}px`; c.style.height = `${(H / dpr) * zoom}px`;
  const g = c.getContext('2d');
  if (!g) return;
  g.setTransform(1, 0, 0, 1, 0, 0);
  ground(g, 0, 0, W, H, Se, gx, gy);
  if (L) drawLook(g, L, gx, gy, f);
  if (over && over.L && over.a > 0) {
    // the other side over it: drawn into its own layer first, so that its shadow and body fade together
    const t = document.createElement('canvas'); t.width = W; t.height = H;
    const tg = t.getContext('2d')!;
    ground(tg, 0, 0, W, H, Se, gx, gy);
    drawLook(tg, over.L, gx, gy, f);
    g.globalAlpha = over.a; g.drawImage(t, 0, 0); g.globalAlpha = 1;
  }
}

/** All facings of a look in a grid of `cols` cells, each at board size; `shift` turns them all. */
function paintFacings(c: HTMLCanvasElement | null, L: Look | null, Se: number, dpr: number, shift: number, maxCss: number): void {
  if (!c || !L) return;
  const n = L.facings, cols = 4, rows = Math.ceil(n / cols);
  const cw = Math.round(Se * 1.5), ch = Math.round(Se * 1.6);
  const W = cw * cols, H = ch * rows;
  c.width = W; c.height = H;
  const zoom = Math.min(1, maxCss / (W / dpr));
  c.style.width = `${(W / dpr) * zoom}px`; c.style.height = `${(H / dpr) * zoom}px`;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1c2434'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < n; i++) {
    const x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
    g.save(); g.beginPath(); g.rect(x, y, cw, ch); g.clip();
    drawLook(g, L, x + cw / 2, y + ch * 0.62, (i + shift) % n);
    g.restore();
  }
}

/** Portrait layers drawn so that their box fills a square of `px` device px (never above 1:1). */
async function paintPortrait(c: HTMLCanvasElement | null, layers: CanvasImageSource[], size: number, box: { x: number; y: number; w: number; h: number } | undefined, cssPx: number, dpr: number): Promise<void> {
  if (!c) return;
  const px = Math.round(cssPx * dpr);
  c.width = px; c.height = px; c.style.width = `${cssPx}px`; c.style.height = `${cssPx}px`;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0f1729'; g.fillRect(0, 0, px, px);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  const b = box ?? { x: 0, y: 0, w: size, h: size };
  const s = Math.min(px * 0.92 / b.w, px * 0.92 / b.h);
  const ox = (px - b.w * s) / 2 - b.x * s, oy = (px - b.h * s) / 2 - b.y * s;
  for (const l of layers) g.drawImage(l, ox, oy, size * s, size * s);
}

/* ---------------------------------------------------------------- the section */

interface Pair { baked: Look | null; device: Look | null; deviceFrom: string; deviceMs: number | null; Se: number; dpr: number; ppt: number; where?: string }

export function SideBySide(): JSX.Element {
  const c = picked.value;
  const [pair, setPair] = useState<Pair | null>(null);
  const [facing, setFacing] = useState(2);
  const [over, setOver] = useState(50);
  const [flip, setFlip] = useState<'both' | 'baked' | 'device'>('both');
  const [turn, setTurn] = useState(false);
  const [shift, setShift] = useState(0);
  const [portraitNote, setPortraitNote] = useState('');
  const job = useJob();
  const s = support();
  const refs = { bS: useRef<HTMLCanvasElement>(null), dS: useRef<HTMLCanvasElement>(null), bL: useRef<HTMLCanvasElement>(null), dL: useRef<HTMLCanvasElement>(null), ov: useRef<HTMLCanvasElement>(null), bF: useRef<HTMLCanvasElement>(null), dF: useRef<HTMLCanvasElement>(null), bP: useRef<HTMLCanvasElement>(null), dP: useRef<HTMLCanvasElement>(null) };
  const col = Math.min(536, (window.innerWidth || 390) - 26);

  // load both sides whenever the combination, the size or the quality changes
  useEffect(() => {
    let gone = false;
    const stop = new AbortController();
    const t = boardTile();
    setPair(null);
    void job.run('Loading the baked pictures and making the device pictures…', async () => {
      const b = await loadBaked(c);
      const baked = b ? buildLook(b.art, b.images, t.Se) : null;
      const pBaked = bakedPortrait(c);
      if (pBaked && !gone) {
        const imgs = await Promise.all(pBaked.layers.map(loadImage));
        await paintPortrait(refs.bP.current, imgs, pBaked.w, pBaked.box, Math.min(170, col / 2 - 6), t.dpr);
      }
      if (gone) return;
      setPair({ baked, device: null, deviceFrom: '', deviceMs: null, Se: t.Se, dpr: t.dpr, ppt: devicePpt() });
      if (!s.ok) return;
      const t0 = performance.now();
      const set: KeptSet<LiveBoardData> = await keptBoard(c, 16, 'frame', undefined, stop.signal);
      const dt = performance.now() - t0;
      if (gone) return;
      const device = buildLook(deviceArt(set.data), set.images, t.Se);
      // where the time of a set made now went (a kept set's own count is of the visit that made it)
      const bd = set.from === 'made' ? breakdown([set.data.ms]) : null;
      setPair({ baked, device, deviceFrom: set.from, deviceMs: dt, Se: t.Se, dpr: t.dpr, ppt: set.data.ppt, where: bd ? topLine(bd) : undefined });
      if (bd) record('side', 'Side by side: the device set made now', settingsText(), [`${comboName(c)}, ${set.data.ppt} px a tile, 16 facings, made in ${ms(dt)} (made while the page is idle, slice by slice); where the time went:`, ...breakdownLines(bd)]);
      const p: KeptSet<LivePortraitData> = await keptPortrait(c, 'frame', undefined, stop.signal);
      if (gone) return;
      const layers = p.data.layers.map((n) => p.picture(n)).filter((x): x is CanvasImageSource => !!x);
      await paintPortrait(refs.dP.current, layers, p.data.size, p.data.box, Math.min(170, col / 2 - 6), t.dpr);
      setPortraitNote(`${p.data.size} x ${p.data.size} px (${p.from === 'made' ? 'made now' : p.from === 'memory' ? 'kept in this visit' : 'from the browser\'s store'})`);
    }, true);
    return () => { gone = true; stop.abort(); };
  }, [c.spec, c.secondary, late.value, quality.value]);

  // paint
  useEffect(() => {
    if (!pair) return;
    const { Se, dpr } = pair;
    paintCell(refs.bS.current, pair.baked, Se, dpr, facing, 1);
    paintCell(refs.dS.current, pair.device, Se, dpr, facing, 1);
    const big = Math.min(3, col / (cellSize(Se).W / dpr));
    paintCell(refs.bL.current, pair.baked, Se, dpr, facing, big);
    paintCell(refs.dL.current, pair.device, Se, dpr, facing, big);
    const under = flip === 'device' ? pair.device : pair.baked;
    paintCell(refs.ov.current, under, Se, dpr, facing, big, flip === 'both' ? { L: pair.device, a: over / 100 } : undefined);
    paintFacings(refs.bF.current, pair.baked, Se, dpr, shift, col);
    paintFacings(refs.dF.current, pair.device, Se, dpr, shift, col);
  }, [pair, facing, over, flip, shift]);

  const [, setTick] = useState(0);
  useEffect(() => {
    if (pair?.device) return;
    const id = setInterval(() => setTick((x) => x + 1), 500);
    return () => clearInterval(id);
  }, [pair?.device]);

  useEffect(() => {
    if (!turn) return;
    const id = setInterval(() => setShift((x) => (x + 1) % 16), 140);
    return () => clearInterval(id);
  }, [turn]);

  const big = pair ? Math.min(3, col / (cellSize(pair.Se).W / pair.dpr)) : 3;
  // said in every "Made here" place while it is empty, so an empty box always carries its reason
  const mk = making.value;
  const live = mk ? `${mk.what}: step ${mk.done} of ${mk.steps || '?'}, ${Math.round((performance.now() - mk.since) / 1000)} s, on the ${mk.thread === 'worker' ? 'worker' : 'page\'s own thread'}.` : 'Waiting for the renderer or the store.';
  const notMade = pair?.device ? null : !s.ok ? `Cannot be made on this device: ${s.why ?? 'no reason given'}.` : job.error ? `Not made: ${job.error}` : `Being made now. ${live}`;
  const Why = (): JSX.Element | null => (notMade ? <p class="lp-warn lp-fine" style={{ margin: '4px 0' }}>{notMade}</p> : null);
  // the last things that happened, under the first empty box: what to read out when a picture does not come
  const Log = (): JSX.Element | null => (notMade ? <div class="lp-tiny" style={{ margin: '4px 0' }}>{diag.value.slice(-7).map((l, i) => <div key={i}>{l}</div>)}</div> : null);
  return (
    <Section id="side" n={1} title="Side by side">
      <p class="lp-fine">Pick a combination. Left or top: the baked picture the game ships today. Right or below: the same tower made on this device. Both are reduced to the board's tile size by the board's own drawing code.</p>
      <h3>Form</h3>
      <Seg value={c.spec} options={SPECS} label={(v) => SPEC_NAME[v as Spec]} onChange={(v) => { picked.value = { spec: v as Spec, secondary: c.secondary }; }} />
      <h3>Second weapon</h3>
      <div class="lp-seg" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
        {([null, ...SECONDARIES] as (Secondary | null)[]).map((sec) => (
          <button type="button" key={sec ?? 'none'} class={`lp-btn${c.secondary === sec ? ' is-on' : ''}`} aria-pressed={c.secondary === sec} onClick={() => { picked.value = { spec: c.spec, secondary: sec }; }}>
            {sec ? SEC_NAME[sec] : 'None'}
          </button>
        ))}
      </div>
      <p><b>{comboName(c)}</b></p>
      <div class="lp-row">
        <span class="lp-fine">Tower size (late: 1.3 times, as the board grows it):</span>
        <Seg value={late.value ? 'late' : 'level 1'} options={['level 1', 'late'] as const} label={(v) => (v === 'late' ? 'Late' : 'Level 1')} onChange={(v) => { late.value = v === 'late'; }} />
      </div>
      <Busy text={job.busy} />
      <Err text={job.error} />
      {!s.ok && <p class="lp-warn">This device cannot make the pictures ({s.why ?? 'no reason given'}): only the baked side is shown.</p>}
      {pair && (
        <p class="lp-fine">
          Tile here: {pair.Se} device px ({(pair.Se / pair.dpr).toFixed(1)} CSS px at device pixel ratio {pair.dpr}). Baked pictures: 312 px a tile, reduced. Device pictures: made at {pair.ppt} px a tile (quality "{quality.value}"), reduced the same way.
          {pair.deviceMs !== null && <> Device set {pair.deviceFrom === 'made' ? 'made now' : pair.deviceFrom === 'memory' ? 'kept in this visit' : 'read from the browser\'s store'} in {ms(pair.deviceMs)} <Tag kind="measured" />.</>}
        </p>
      )}
      {pair?.where && <p class="lp-fine">Where the time went: {pair.where}.</p>}

      <h3>At board size</h3>
      <div class="lp-pair">
        <div><div class="lp-cap">Baked</div><canvas ref={refs.bS} class="lp-canvas" style={{ width: 'auto' }} /></div>
        <div><div class="lp-cap">Made here</div><Why /><Log /><canvas ref={refs.dS} class="lp-canvas" style={{ width: 'auto' }} /></div>
      </div>
      <div class="lp-row">
        <button type="button" class="lp-btn" aria-label="Turn left" onClick={() => setFacing((f) => (f + 15) % 16)}>Turn left</button>
        <span class="lp-num lp-fine">Facing {facing} of 16</span>
        <button type="button" class="lp-btn" aria-label="Turn right" onClick={() => setFacing((f) => (f + 1) % 16)}>Turn right</button>
      </div>

      <h3>Enlarged {big >= 2.99 ? 'three' : big.toFixed(1)} times</h3>
      <div class="lp-cap">Baked</div>
      <canvas ref={refs.bL} class="lp-canvas lp-px" />
      <div class="lp-cap" style={{ marginTop: '6px' }}>Made here</div>
      <Why />
      <canvas ref={refs.dL} class="lp-canvas lp-px" />

      <h3>One over the other</h3>
      <canvas ref={refs.ov} class="lp-canvas lp-px" />
      <Seg value={flip} options={['both', 'baked', 'device'] as const} label={(v) => (v === 'both' ? 'Blend' : v === 'baked' ? 'Baked only' : 'Made here only')} onChange={(v) => setFlip(v)} />
      {flip === 'both' && (
        <label class="lp-fine" style={{ display: 'block' }}>
          Made here over baked: {over}%
          <input class="lp-slider" type="range" min={0} max={100} step={1} value={over} onInput={(e) => setOver(Number((e.target as HTMLInputElement).value))} />
        </label>
      )}

      <h3>Every facing</h3>
      <button type="button" class={`lp-btn${turn ? ' is-on' : ''}`} aria-pressed={turn} onClick={() => setTurn(!turn)}>{turn ? 'Stop turning' : 'Turn them all'}</button>
      <div class="lp-cap" style={{ marginTop: '6px' }}>Baked, 16 facings</div>
      <canvas ref={refs.bF} class="lp-canvas" />
      <div class="lp-cap" style={{ marginTop: '6px' }}>Made here, 16 facings</div>
      <Why />
      <canvas ref={refs.dF} class="lp-canvas" />

      <h3>Portraits</h3>
      <div class="lp-pair">
        <div><div class="lp-cap">Baked, 1536 px</div><canvas ref={refs.bP} class="lp-canvas" /></div>
        <div><div class="lp-cap">Made here{portraitNote ? `, ${portraitNote}` : ''}</div>{!portraitNote && (!s.ok || job.error) && <Why />}<canvas ref={refs.dP} class="lp-canvas" /></div>
      </div>
    </Section>
  );
}
