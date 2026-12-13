// Section 3, 16 facings or more: the same Gunner turning slowly and tracking a moving point with 16, 32 and 64 kept
// facings, and at any angle (rendered again whenever it turns), each with its preparation time, its memory and its
// frame times with 24 towers turning at once. Owner: PAGE.
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { LiveFrame, LiveRenderer } from '../render';
import { comboName, type Combo } from './combos';
import { picked } from './side';
import { boardTile, buildLook, deviceArt, devicePpt, drawLook, facingOf, liveCombo, makeBoard, renderer, setBytes, settingsText, support, type Look } from './device';
import { bytes, ms, recordFrames, settle, type FrameStats } from './measure';
import { record } from './results';
import { Busy, Err, FrameBox, Seg, Tag, frameLines, useJob } from './ui';

type Mode = 16 | 32 | 64 | 'any';
const MODES: Mode[] = [16, 32, 64, 'any'];
const modeName = (m: Mode) => (m === 'any' ? 'Any angle' : `${m} facings`);
/** A tower at any angle is made again once it has turned this far since its last picture. */
const ANY_STEP = (0.5 / 180) * Math.PI;

interface Prepared { mode: Mode; look: Look | null; prepMs: number; memBytes: number; note: string }
interface Row { mode: Mode; prepMs: number; memBytes: number; frames: FrameStats; renders: number; note: string }

/** Where the moving point is at time t (s): a slow loop round the middle of the grid. */
function target(t: number, W: number, H: number): { x: number; y: number } {
  return { x: W / 2 + Math.cos(t * 0.55) * W * 0.42, y: H / 2 + Math.sin(t * 0.9) * H * 0.4 };
}

/** One tower at any angle: its last picture, copied out of the renderer (the renderer may reuse its canvas). */
interface AnyTower { angle: number; pic: HTMLCanvasElement | null; sh: HTMLCanvasElement | null; fr: LiveFrame | null; pending: boolean }
function copyOut(src: CanvasImageSource, w: number, h: number, into: HTMLCanvasElement | null): HTMLCanvasElement {
  const c = into && into.width === w && into.height === h ? into : document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, w, h); g.drawImage(src, 0, 0);
  return c;
}

/** Runs the grid of `n` towers turning for `secs` (or forever while `alive()`), drawing into `canvas`. */
async function runGrid(canvas: HTMLCanvasElement, n: number, prep: Prepared, r: LiveRenderer | null, c: Combo, secs: number, alive: () => boolean): Promise<{ frames: FrameStats; renders: number; memBytes: number }> {
  const t = boardTile();
  const Se = t.Se, cols = n === 1 ? 1 : 4, rows = Math.ceil(n / cols);
  const cw = Math.round(Se * 1.6), ch = Math.round(Se * 1.6);
  const W = cw * cols, H = ch * rows;
  canvas.width = W; canvas.height = H;
  canvas.style.width = `${W / t.dpr}px`; canvas.style.height = `${H / t.dpr}px`;
  const g = canvas.getContext('2d')!;
  const any: AnyTower[] = Array.from({ length: n }, () => ({ angle: NaN, pic: null, sh: null, fr: null, pending: false }));
  const ppt = devicePpt();
  let renders = 0, time = 0;
  const frames = await recordFrames(secs, (dt) => {
    time += dt;
    g.fillStyle = '#1c2434'; g.fillRect(0, 0, W, H);
    const p = target(time, W, H);
    for (let i = 0; i < n; i++) {
      const gx = (i % cols) * cw + cw / 2, gy = Math.floor(i / cols) * ch + ch * 0.62;
      const a = Math.atan2(p.y - gy, p.x - gx);
      if (prep.mode !== 'any') {
        if (prep.look) drawLook(g, prep.look, gx, gy, facingOf(a, prep.look.facings));
        continue;
      }
      const T = any[i];
      let d = a - T.angle; d = ((d + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      if (r && !T.pending && (!T.fr || !(Math.abs(d) < ANY_STEP))) {
        // on the page's thread frame() is one render done in the call; in a worker the picture comes back later.
        // One request a tower at a time: a tower waits for its picture before it asks again.
        T.pending = true;
        void r.frame(liveCombo(c), { ppt, angle: a, quality: 'fast' }).then((fr) => {
          T.pic = copyOut(fr.picture.image, fr.picture.width, fr.picture.height, T.pic);
          T.sh = copyOut(fr.shadow.image, fr.shadow.width, fr.shadow.height, T.sh);
          T.fr = fr;
        }).catch(() => { /* counted below as no picture */ }).finally(() => { T.pending = false; });
        T.angle = a;
        renders++;
      }
      if (T.fr && T.pic && T.sh) {
        const k = Se / T.fr.ppt, f = T.fr.frame, s = T.fr.shadowFrame, ks = k * T.fr.shadowScale;
        g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
        g.drawImage(T.sh, s[0], s[1], s[2], s[3], gx - s[4] * ks, gy - s[5] * ks, s[2] * ks, s[3] * ks);
        g.drawImage(T.pic, f[0], f[1], f[2], f[3], gx - f[4] * k, gy - f[5] * k, f[2] * k, f[3] * k);
      }
    }
    g.fillStyle = '#ffc940'; g.beginPath(); g.arc(p.x, p.y, Math.max(4, Se * 0.08), 0, Math.PI * 2); g.fill();
  }, () => !alive());
  const memBytes = prep.mode === 'any' ? any.reduce((m, T) => m + (T.pic ? T.pic.width * T.pic.height * 4 : 0) + (T.sh ? T.sh.width * T.sh.height * 4 : 0), 0) : prep.memBytes;
  return { frames, renders, memBytes };
}

async function prepare(mode: Mode, c: Combo): Promise<Prepared> {
  if (mode === 'any') {
    const r = await renderer();
    // one picture made ahead, so that the first frame's shader compiling is not counted as a turn
    const t0 = performance.now();
    await r.frame(liveCombo(c), { ppt: devicePpt(), angle: 0, quality: 'fast' });
    return { mode, look: null, prepMs: performance.now() - t0, memBytes: 0, note: 'Nothing kept ahead: one picture a tower, made again whenever it has turned half a degree (quality "fast").' };
  }
  const { set, ms: t } = await makeBoard(c, mode, 'now');
  const look = buildLook(deviceArt(set.data), set.images, boardTile().Se);
  return { mode, look, prepMs: t, memBytes: setBytes(set.pictures), note: `${mode} facings made ahead at ${set.data.ppt} px a tile.` };
}

export function Facings(): JSX.Element {
  const s = support();
  const c = picked.value;
  const [mode, setMode] = useState<Mode>(16);
  const [rows, setRows] = useState<Row[]>([]);
  const [last, setLast] = useState<Row | null>(null);
  const one = useRef<HTMLCanvasElement>(null);
  const grid = useRef<HTMLCanvasElement>(null);
  const job = useJob();
  const showing = useRef(0);
  const [prep, setPrep] = useState<Prepared | null>(null);
  const [demo, setDemo] = useState(0);

  // the single tower, turning slowly and tracking the moving point, for as long as this mode is shown
  useEffect(() => {
    if (!s.ok) return;
    const id = ++showing.current;
    let alive = true;
    void (async () => {
      try {
        const p = await prepare(mode, c);
        if (!alive) return;
        setPrep(p);
        const r = mode === 'any' ? await renderer() : null;
        while (alive && id === showing.current && one.current) {
          await runGrid(one.current, 1, p, r, c, 3600, () => alive && id === showing.current);
        }
      } catch { /* shown by the measure buttons */ }
    })();
    return () => { alive = false; };
  }, [mode, c.spec, c.secondary, demo]);

  const measure = (list: Mode[]) => job.run('Measuring: 24 towers turning…', async () => {
    showing.current++;
    await settle(4);
    const out: Row[] = [];
    for (const m of list) {
      const p = await prepare(m, c);
      const r = m === 'any' ? await renderer() : null;
      await settle(4);
      const res = await runGrid(grid.current!, 24, p, r, c, 5, () => true);
      const row: Row = { mode: m, prepMs: p.prepMs, memBytes: res.memBytes, frames: res.frames, renders: res.renders, note: p.note };
      out.push(row);
      setLast(row);
      record(`facings-${m}`, `16 facings or more: ${modeName(m)}`, settingsText(), [
        `${comboName(c)}: ${p.note}`,
        m === 'any' ? `Preparation: none; the first picture took ${ms(p.prepMs)} (with shaders)` : `Preparation (making the set): ${ms(p.prepMs)}`,
        `Memory: ${bytes(res.memBytes)} (${m === 'any' ? 'one picture and one shadow a tower, 24 towers' : 'the set\'s pictures, decoded, shared by all 24 towers'})`,
        ...frameLines('24 towers turning, 5 s', res.frames),
        ...(m === 'any' ? [`Pictures made during the 5 s: ${res.renders}`] : []),
      ]);
    }
    setRows((old) => [...old.filter((o) => !list.includes(o.mode)), ...out].sort((a, b) => MODES.indexOf(a.mode) - MODES.indexOf(b.mode)));
    setDemo((x) => x + 1);
  });

  return (
    <div>
      <p class="lp-fine">The same Gunner ({comboName(c)}) turning slowly to follow the gold point. With 16 facings a tower jumps 22.5 degrees at a time; with 32 and 64 the steps are smaller and the set is larger; at any angle the tower is made again whenever it has turned half a degree.</p>
      {!s.ok && <p class="lp-warn">This device cannot make the pictures ({s.why ?? 'no reason given'}): nothing here can be shown or measured.</p>}
      <Seg value={mode} options={MODES} label={(m) => (m === 'any' ? 'Any' : String(m))} onChange={(m) => setMode(m)} />
      <canvas ref={one} class="lp-canvas" style={{ width: 'auto', margin: '8px auto' }} />
      {prep && prep.mode === mode && (
        <p class="lp-tiny">{prep.note} {prep.mode === 'any' ? `First picture: ${ms(prep.prepMs)}.` : `Made in ${ms(prep.prepMs)}, pictures ${bytes(prep.memBytes)}.`} <Tag kind="measured" /></p>
      )}
      <div class="lp-row">
        <button type="button" class="lp-btn" disabled={!s.ok || !!job.busy} onClick={() => void measure([mode])}>Measure {modeName(mode)} with 24</button>
        <button type="button" class="lp-btn lp-gold" disabled={!s.ok || !!job.busy} onClick={() => void measure(MODES)}>Measure all four</button>
      </div>
      <Busy text={job.busy} />
      <Err text={job.error} />
      <canvas ref={grid} class="lp-canvas" style={{ width: 'auto', margin: '0 auto', display: job.busy ? 'block' : 'none' }} />
      {rows.length > 0 && (
        <table class="lp-table" style={{ marginTop: '8px' }}>
          <thead><tr><th>Way</th><th>Made ahead</th><th>Memory</th><th>Longest frame</th><th>Over 33 ms</th><th>Average</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={String(r.mode)}>
                <td>{modeName(r.mode)}</td>
                <td>{r.mode === 'any' ? 'none' : ms(r.prepMs)}</td>
                <td>{bytes(r.memBytes)}</td>
                <td>{ms(r.frames.longest)}</td>
                <td>{r.frames.over33}</td>
                <td>{ms(r.frames.average)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {rows.length > 0 && <p class="lp-tiny">24 towers turning at once for 5 s each, measured here <Tag kind="measured" />. Memory for 16, 32 and 64 is the one set all 24 share; at any angle it is one picture and its shadow for each of the 24.</p>}
      {last && <details><summary>Last run in detail</summary><FrameBox title={modeName(last.mode)} f={last.frames} />{last.mode === 'any' && <p class="lp-tiny">Pictures made during the run: {last.renders}</p>}</details>}
    </div>
  );
}
