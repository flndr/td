// The stutter test: the game's real fight (src/rpg/sim) and its real board view (src/rpg/view, createBoardView, the
// same renderer the game uses through src/rpg/game/view.ts) on a late board: 24 towers of mixed guns, a late wave
// running at speed 2. Stepped and drawn every animation frame as the game's board loop does (fight.frame(dt), then
// view.draw(dt)). First a few seconds with nothing being made, then the same board again (same seed, same towers,
// same moment of the wave) while new Gunner combinations are made with the renderer's time budget. Owner: PAGE.
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { createBoardView, type BoardView } from '../../view/index';
import { COMBOS, comboName, type Combo } from './combos';
import { budget, devicePpt, makeBoard, settingsText, support } from './device';
import { LATE_SPEED, LATE_TOWERS, LATE_WARMUP, LATE_WAVE, buildLateBoard, type LateBoard } from './late';
import { ms, recordFrames, settle, type FrameStats } from './measure';
import { record } from './results';
import { Busy, Err, FrameBox, Tag, frameLines, useJob } from './ui';

/** Combinations not on the late board, made during the second run (a new one each time the last is done). */
function newCombos(): Combo[] {
  const on = new Set(LATE_TOWERS.filter((t) => t.weapon === 'gunner').map((t) => `${t.spec}+${t.secondary ?? ''}`));
  return COMBOS.filter((c) => !on.has(`${c.spec}+${c.secondary ?? ''}`));
}

/** Waits until the view has every picture it asked for (or `maxMs`), drawing frames meanwhile. */
async function warm(view: BoardView, board: LateBoard, maxMs: number): Promise<void> {
  const v = view.raw() as { images?: { pending?: number } };
  const t0 = performance.now();
  for (let i = 0; ; i++) {
    view.draw(1 / 60);
    await settle(1);
    const pending = v.images?.pending ?? 0;
    if ((pending === 0 && i > 20) || performance.now() - t0 > maxMs) break;
  }
  void board;
}

export function StutterTest(): JSX.Element {
  const s = support();
  const ref = useRef<HTMLCanvasElement>(null);
  const job = useJob();
  const [secs, setSecs] = useState(8);
  const [res, setRes] = useState<{ quiet: FrameStats; busy: FrameStats; made: string[]; partial: string; board: string } | null>(null);
  const live = useRef<{ view: BoardView | null; stop: boolean }>({ view: null, stop: false });
  useEffect(() => () => { live.current.stop = true; live.current.view?.destroy(); }, []);

  const runOnce = async (making: boolean): Promise<{ f: FrameStats; made: string[]; partial: string; board: string }> => {
    const canvas = ref.current!;
    const lb = buildLateBoard();
    live.current.view?.destroy();
    const view = createBoardView(canvas, lb.fight);
    live.current.view = view;
    view.resize();
    await warm(view, lb, 15000);
    const made: string[] = [];
    let partial = '';
    let cancel: (() => void) | null = null;
    let ended = false;
    if (making) {
      const list = newCombos();
      const ppt = devicePpt();
      void (async () => {
        for (let i = 0; !ended; i++) {
          const c = list[i % list.length];
          try {
            const r = await makeBoard(c, 16, 'frame', ppt);
            if (ended) break;
            made.push(`${comboName(c)} in ${ms(r.ms)} (main thread busy ${ms(r.set.data.ms.busyMs)}, ${r.set.data.ms.slices} slices, longest ${ms(r.set.data.ms.longestSliceMs)}, ${r.set.data.ms.overBudget} over the budget)`);
          } catch (e) { if (!ended) partial = `Making stopped: ${String(e)}`; break; }
        }
      })();
      cancel = () => { ended = true; };
    }
    const fight = lb.fight;
    const f = await recordFrames(secs, (dt) => { fight.frame(dt); view.draw(dt); }, () => live.current.stop);
    ended = true;
    cancel?.();
    if (making && !made.length) partial = partial || 'No combination was finished within the run: the one being made was still going when it ended.';
    const board = `${lb.placed} towers placed (${lb.formed} in their form, ${lb.paired} with a second weapon), wave ${LATE_WAVE}, speed ${LATE_SPEED}, ${fight.enemies.filter((e) => e.alive).length} enemies alive at the end${lb.problems.length ? `; ${lb.problems.join(' ')}` : ''}`;
    return { f, made, partial, board };
  };

  const run = () => job.run('Running the fight with nothing being made…', async () => {
    live.current.stop = false;
    await settle(2); // the canvas shows once the page knows it is busy
    const a = await runOnce(false);
    if (live.current.stop) return;
    await settle(10);
    const b = await runOnce(true);
    // a running fight left after the test would hold the phone busy for nothing
    live.current.view?.destroy(); live.current.view = null;
    const out = { quiet: a.f, busy: b.f, made: b.made, partial: b.partial, board: a.board };
    setRes(out);
    record('stutter', 'The stutter test', `${settingsText()}; ${secs} s each run`, [
      `Board: ${out.board}; warmed up ${LATE_WARMUP} fight seconds before each run`,
      ...frameLines('Nothing being made', out.quiet),
      ...frameLines(`While new combinations are made (budget ${budget.value} ms a slice)`, out.busy),
      `Made during the second run: ${out.made.length ? out.made.join('; ') : 'none finished'}${out.partial ? ` (${out.partial})` : ''}`,
    ]);
  });

  return (
    <div>
      <p class="lp-fine">The game's own fight and board view, with 24 towers of mixed guns ({LATE_TOWERS.filter((t) => t.weapon === 'gunner').length} Gunners, two of every other gun) and wave {LATE_WAVE} running at speed {LATE_SPEED}. First {secs} s with nothing being made, then the same board from the same moment while new Gunner combinations are made with the time budget above. Every frame's time is recorded.</p>
      <div class="lp-row">
        <span class="lp-fine">Each run:</span>
        {[5, 8, 15].map((n) => <button type="button" key={n} class={`lp-btn${secs === n ? ' is-on' : ''}`} aria-pressed={secs === n} onClick={() => setSecs(n)}>{n} s</button>)}
      </div>
      <button type="button" class="lp-btn lp-gold" style={{ width: '100%' }} disabled={!!job.busy} onClick={() => void run()}>Run the stutter test</button>
      {!s.ok && <p class="lp-tiny">This device cannot make pictures: the second run then makes nothing and only shows its reason.</p>}
      <Busy text={job.busy ? 'Running: the board below plays the fight. Keep the page in front.' : null} />
      <Err text={job.error} />
      <canvas ref={ref} class="lp-canvas" style={{ aspectRatio: '390 / 590', marginTop: '8px', display: job.busy ? 'block' : 'none' }} />
      {res && (
        <>
          <div class="lp-pair" style={{ marginTop: '8px' }}>
            <FrameBox title="Nothing being made" f={res.quiet} />
            <FrameBox title="While making" f={res.busy} />
          </div>
          <p class="lp-tiny">{res.board}. Measured here <Tag kind="measured" /></p>
          <p class="lp-fine">Made during the second run: {res.made.length ? res.made.length : 'none finished'}.{res.partial ? ` ${res.partial}` : ''}</p>
          {res.made.length > 0 && <ul class="lp-tiny">{res.made.map((m) => <li key={m}>{m}</li>)}</ul>}
        </>
      )}
    </div>
  );
}
