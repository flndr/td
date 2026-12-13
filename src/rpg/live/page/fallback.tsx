// Section 5, when the device cannot render: this device's true state from RENDER (its check, and the renderer's
// state once loaded), and a button that pretends it cannot, showing what the player then sees: the baked picture
// and the game's one-line message (GAME's words, src/rpg/live/game.ts). Owner: PAGE.
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { failureText, type LiveFailure } from '../game';
import { loadLiveRenderer, setLivePretend } from '../render';
import { bakedPortrait, comboName, loadBaked, loadImage } from './combos';
import { picked } from './side';
import { boardTile, buildLook, drawLook, lost, renderer, support } from './device';
import { record } from './results';
import { Section, Seg } from './ui';

const REASONS: LiveFailure[] = ['unsupported', 'lost', 'error', 'slow', 'chunk'];
const REASON_NAME: Record<LiveFailure, string> = { unsupported: 'No WebGL', lost: 'Context lost', error: 'An error', slow: 'Too slow', chunk: 'Code not loaded' };

export function Fallback(): JSX.Element {
  const s = support();
  const [pretend, setPretend] = useState(false);
  const [why, setWhy] = useState<LiveFailure>('unsupported');
  const [state, setState] = useState<string>('not loaded yet in this visit');
  const board = useRef<HTMLCanvasElement>(null);
  const port = useRef<HTMLCanvasElement>(null);
  const c = picked.value;

  useEffect(() => {
    if (!s.ok) { setState('not loaded: the device cannot render'); return; }
    let gone = false;
    void renderer().then((r) => { if (!gone) setState(lost.value ? `lost: ${lost.value}` : r.state); }, (e) => { if (!gone) setState(`failed to load: ${String(e)}`); });
    return () => { gone = true; };
  }, [lost.value]);

  const [answer, setAnswer] = useState('');
  // pretending goes through RENDER's own switch: while it is on, the renderer answers "cannot" to every caller
  useEffect(() => {
    if (!pretend) { setLivePretend(null); setAnswer(''); return; }
    setLivePretend(`pretending: ${failureText(why)}`);
    void loadLiveRenderer().then(() => setAnswer('The renderer still answered: it was already loaded before.'), (e: unknown) => setAnswer(`The renderer now answers: ${e instanceof Error ? e.message : String(e)}`));
    return () => { setLivePretend(null); };
  }, [pretend, why]);

  useEffect(() => {
    if (!pretend) return;
    let gone = false;
    void (async () => {
      const t = boardTile();
      const b = await loadBaked(c);
      const L = b ? buildLook(b.art, b.images, t.Se) : null;
      const cv = board.current;
      if (gone || !cv || !L) return;
      const W = Math.round(t.Se * 2), H = Math.round(t.Se * 2);
      cv.width = W; cv.height = H; cv.style.width = `${W / t.dpr}px`; cv.style.height = `${H / t.dpr}px`;
      const g = cv.getContext('2d')!;
      g.fillStyle = '#1c2434'; g.fillRect(0, 0, W, H);
      drawLook(g, L, W / 2, Math.round(H * 0.6), 2);
      const p = bakedPortrait(c), pc = port.current;
      if (p && pc) {
        const imgs = await Promise.all(p.layers.map(loadImage));
        const px = Math.round(150 * t.dpr);
        pc.width = px; pc.height = px; pc.style.width = '150px'; pc.style.height = '150px';
        const pg = pc.getContext('2d')!;
        pg.fillStyle = '#0f1729'; pg.fillRect(0, 0, px, px);
        pg.imageSmoothingQuality = 'high';
        const bx = p.box ?? { x: 0, y: 0, w: p.w, h: p.h }, k = Math.min(px * 0.92 / bx.w, px * 0.92 / bx.h);
        for (const im of imgs) pg.drawImage(im, (px - bx.w * k) / 2 - bx.x * k, (px - bx.h * k) / 2 - bx.y * k, p.w * k, p.h * k);
      }
    })();
    return () => { gone = true; };
  }, [pretend, why, c.spec, c.secondary]);

  useEffect(() => {
    record('fallback', 'When the device cannot render', '', [
      `RENDER's check on this device: ${s.ok ? 'can render' : `cannot render: ${s.why ?? ''}`} (WebGL2 ${s.webgl2 ? 'yes' : 'no'}, float pictures ${s.floatTargets ? '32-bit' : s.ok ? '16-bit (as on iPhones)' : 'none'}, largest texture ${s.maxTexture} px)`,
      `The renderer in this visit: ${state}`,
    ]);
  }, [state]);

  return (
    <Section id="fallback" n={5} title="When the device cannot render">
      <h3>This device, truly</h3>
      <div class="lp-kv">
        <span>Can it render (RENDER's check)</span><span>{s.ok ? 'yes' : 'no'}</span>
        <span>WebGL2</span><span>{s.webgl2 ? 'yes' : 'no'}</span>
        <span>Float pictures to draw into</span><span>{s.floatTargets ? '32-bit' : s.ok ? '16-bit (as on iPhones)' : 'none'}</span>
        <span>Largest texture</span><span>{s.maxTexture} px</span>
        <span>The renderer in this visit</span><span>{state}</span>
      </div>
      {!s.ok && <p class="lp-warn">{s.why}</p>}
      <h3>Pretend it cannot</h3>
      <p class="lp-fine">The game then shows every tower with its baked picture, as today, and says so once on its message line. A tower is never missing and never blank. Pick the reason the game would give:</p>
      <Seg value={why} options={REASONS} label={(v) => REASON_NAME[v]} onChange={(v) => setWhy(v)} />
      <button type="button" class={`lp-btn${pretend ? ' is-on' : ' lp-gold'}`} style={{ width: '100%', marginTop: '8px' }} aria-pressed={pretend} onClick={() => setPretend(!pretend)}>
        {pretend ? 'Stop pretending' : 'Pretend this device cannot render'}
      </button>
      {pretend && (
        <div style={{ marginTop: '8px' }}>
          <div class="lp-msg" role="status"><i />{failureText(why)}</div>
          <p class="lp-tiny">The game's own words for this reason, shown once on its message line. {answer}</p>
          <div class="lp-pair" style={{ marginTop: '8px' }}>
            <div><div class="lp-cap">On the board, baked</div><canvas ref={board} class="lp-canvas" style={{ width: 'auto' }} /></div>
            <div><div class="lp-cap">On its page, baked</div><canvas ref={port} class="lp-canvas" style={{ width: 'auto' }} /></div>
          </div>
          <p class="lp-tiny">{comboName(c)}: the same picture as with the switch off.</p>
        </div>
      )}
    </Section>
  );
}
