// Section 2, measured on this device: one combination (board set, portrait, both), a full late board of 24 cold and
// again from the kept pictures, the memory held by the kept pictures (counted exactly by KEEP) and the browser's
// own figure where it gives one, and the stutter test (stutter.tsx). Owner: PAGE.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { LIVE_QUALITY, liveQuality } from '../render';
import { COMBOS, comboName } from './combos';
import { picked } from './side';
import {
  QUALITIES, browserMemory, budget, chunkMs, devicePpt, freshKeep, keep, keptBoard, makeBoard, makePortrait,
  quality, repeats, runsOn, settingsText, thread, support, boardKey, portraitSize,
} from './device';
import { bytes, exactBytes, ms, settle, timing, type Timing } from './measure';
import { lateBoardCombos } from './late';
import { record, results } from './results';
import { Busy, Err, Section, Seg, Tag, useJob } from './ui';
import { StutterTest } from './stutter';
import { KindTable, PartTable, breakdown, breakdownLines, partLines, type Breakdown } from './kinds';
import type { LiveProgress } from '../render';

function TimingRows({ name, t }: { name: string; t: Timing }): JSX.Element {
  return (
    <>
      <span>{name}: first (with shaders)</span><span>{ms(t.first)}</span>
      <span>{name}: median of the next {t.runs.length - 1}</span><span>{ms(t.median)}</span>
      <span>{name}: worst of the next {t.runs.length - 1}</span><span>{ms(t.worst)}</span>
    </>
  );
}
const tLine = (name: string, t: Timing) => `${name}: first ${ms(t.first)} (with shaders and warming up), then median ${ms(t.median)}, worst ${ms(t.worst)} over ${t.runs.length - 1} runs; all runs ${t.runs.map((x) => x.toFixed(1)).join(', ')} ms`;

export function Settings(): JSX.Element {
  return (
    <div class="lp-note">
      <div class="lp-cap"><b>Settings for every measurement</b></div>
      <div class="lp-fine">Quality of the device pictures</div>
      <Seg value={quality.value} options={QUALITIES} label={(v) => (v === 'phone' ? 'Phone' : v === 'fast' ? 'Fast' : 'As baked')} onChange={(v) => { quality.value = v; }} />
      <QualityLine />
      <div class="lp-fine" style={{ marginTop: '6px' }}>Where the renderer runs</div>
      <Seg value={thread.value} options={['auto', 'main', 'worker'] as const} label={(v) => (v === 'auto' ? 'Its choice' : v === 'main' ? 'Page thread' : 'Worker')} onChange={(v) => { thread.value = v; runsOn.value = null; }} />
      <p class="lp-tiny">{runsOn.value ? `Now on the ${runsOn.value === 'worker' ? 'worker thread: the page\'s own thread only receives the pictures' : 'page\'s own thread: every render holds the page'}.` : 'Not loaded yet: it loads with the first picture made.'} A worker is used where the browser can render there; a frame without its own origin may not allow one.</p>
      <div class="lp-fine" style={{ marginTop: '6px' }}>Time the renderer may hold its thread a slice, while the fight runs</div>
      <Seg value={budget.value} options={[4, 8, 12, 16]} label={(v) => `${v} ms`} onChange={(v) => { budget.value = v; }} />
      <div class="lp-fine" style={{ marginTop: '6px' }}>Runs of each timed measurement</div>
      <Seg value={repeats.value} options={[3, 5, 9]} label={(v) => `${v} runs`} onChange={(v) => { repeats.value = v; }} />
    </div>
  );
}

function QualityLine(): JSX.Element {
  const q = liveQuality(quality.value);
  const bake = LIVE_QUALITY.bake;
  const diff = (Object.keys(q) as (keyof typeof q)[]).filter((k) => q[k] !== bake[k]).map((k) => `${k} ${String(q[k])} (baked: ${String(bake[k])})`);
  return <p class="lp-tiny">{diff.length ? `Differs from the bake in: ${diff.join('; ')}.` : 'The same options as the bake.'}</p>;
}

export function Measured(): JSX.Element {
  const s = support();
  const job = useJob();
  const [one, setOne] = useState<{ board: Timing; portrait: Timing; both: Timing; slices: string; name: string; warm: Breakdown | null; split: Breakdown | null; splitMs: number } | null>(null);
  const [board, setBoard] = useState<{ cold: number; coldEach: number[]; memory: number; store: number | null; storeWhy: string; sets: number; bytes: number; busy: number; longest: number; overBudget: number; inMemory: number; inStore: number; memLimit: number; thread: 'main' | 'worker' | null } | null>(null);
  const [mem, setMem] = useState(0);
  void results.value;
  const c = picked.value;

  const runOne = () => job.run('Measuring one combination…', async () => {
    const n = repeats.value, b: number[] = [], p: number[] = [], both: number[] = [];
    let longest = 0, over = 0, slices = 0;
    const bp: LiveProgress[] = [], pp: LiveProgress[] = [];
    for (let i = 0; i < n; i++) {
      const r = await makeBoard(c, 16, 'now'); b.push(r.ms); bp.push(r.set.data.ms);
      longest = Math.max(longest, r.set.data.ms.longestSliceMs); over += r.set.data.ms.overBudget; slices += r.set.data.ms.slices;
      await settle();
      const q = await makePortrait(c, 'now'); p.push(q.ms); pp.push(q.set.data.ms);
      await settle();
      const t0 = performance.now();
      await makeBoard(c, 16, 'now'); await makePortrait(c, 'now');
      both.push(performance.now() - t0);
      await settle();
    }
    // one more board set with the finer split inside the steps: not in the timings above (the split costs a little)
    const sp = await makeBoard(c, 16, 'now', undefined, undefined, true);
    await settle();
    const warm = breakdown(bp.slice(1)), first = breakdown(bp.slice(0, 1)), portraitWarm = breakdown(pp.slice(1)), split = breakdown([sp.set.data.ms]);
    const res = { board: timing(b), portrait: timing(p), both: timing(both), slices: `${slices} slices in all, the longest ${ms(longest)}, ${over} over the budget`, name: comboName(c), warm, split, splitMs: sp.ms };
    setOne(res);
    const later = `runs 2 to ${n}`;
    const kindsText = [
      ...(warm ? [`Where the time of a board set went (average of ${later}, ${(warm.elapsed / 1000).toFixed(2)} s a set; step kind, words, steps, total, share of the whole, longest step):`, ...breakdownLines(warm)] : ['Where the time of a board set went: not counted by this renderer']),
      ...(first ? ['The first board set (with compiling the shaders):', ...breakdownLines(first)] : []),
      ...(portraitWarm ? [`Where the time of a portrait went (average of ${later}):`, ...breakdownLines(portraitWarm)] : []),
      ...(split && Object.keys(split.parts).length ? [`Inside the steps, from one more board set made with the finer split on (it took ${ms(sp.ms)}; the median without the split ${ms(res.board.median)}: the difference is the split's own cost and chance):`, ...partLines(split)] : ['Inside the steps: the finer split gave nothing on this renderer']),
    ];
    record('one', 'Measured: one combination', settingsText(), [
      `Combination: ${res.name}, board set at ${devicePpt()} px a tile, 16 facings; portrait ${portraitSize()} px`,
      `Renderer chunk loaded and started in ${ms(chunkMs.value ?? NaN)} (once a visit)`,
      tLine('Board set', res.board), tLine('Portrait', res.portrait), tLine('Both', res.both), `Board sets (made without a fight running, slice after slice): ${res.slices}`,
      ...kindsText,
    ]);
  });

  const runBoard = () => job.run('Measuring a full late board of 24…', async () => {
    const k = await keep();
    await k.clear();
    const combos = lateBoardCombos(COMBOS);
    const ppt = devicePpt();
    // cold: every set made now (one after another, as fast as the renderer goes)
    const each: number[] = [];
    let busy = 0, longest = 0, overBudget = 0;
    const t0 = performance.now();
    for (const cb of combos) {
      const a = performance.now();
      const set = await keptBoard(cb, 16, 'now', ppt);
      // the renderer's own start to end (a wait in its queue behind section 1's pictures left out)
      each.push(set.from === 'made' && Number.isFinite(set.data.ms.elapsedMs) ? set.data.ms.elapsedMs : performance.now() - a);
      busy += set.data.ms.busyMs; longest = Math.max(longest, set.data.ms.longestSliceMs); overBudget += set.data.ms.overBudget;
    }
    const cold = performance.now() - t0;
    await settle();
    // again, from this visit's memory
    const t1 = performance.now();
    let sum = 0;
    let inMemory = 0, inStore = 0;
    for (const cb of combos) {
      const set = await k.get(boardKey(cb, ppt, 16));
      sum += set ? set.bytes : 0;
      if (set?.from === 'memory') inMemory++; else if (set?.from === 'store') inStore++;
    }
    const memLimit = k.summary().memory.limit;
    const memory = performance.now() - t1;
    // again, from the browser's store: a second store on the same database, with nothing in memory
    let store: number | null = null, storeWhy = '';
    if (k.mode === 'store') {
      await k.flushed();
      const k2 = await freshKeep();
      if (k2.mode === 'store') {
        const t2 = performance.now();
        let found = 0;
        for (const cb of combos) { const set = await k2.get(boardKey(cb, ppt, 16)); if (set && set.from === 'store') found++; }
        store = performance.now() - t2;
        if (found < combos.length) storeWhy = `${combos.length - found} of ${combos.length} sets were not in the browser's store.`;
      } else storeWhy = k2.why ?? 'The second store opened without the browser\'s store.';
      k2.close();
    } else storeWhy = k.why ?? 'This browser gives the page no store.';
    const r = { cold, coldEach: each, memory, store, storeWhy, sets: combos.length, bytes: sum, busy, longest, overBudget, inMemory, inStore, memLimit, thread: runsOn.value };
    setBoard(r);
    setMem((x) => x + 1);
    record('board', 'Measured: a full late board of 24', settingsText(), [
      `24 Gunner combinations (every head with every second weapon but four), ${ppt} px a tile, 16 facings`,
      `Cold, every set made now: ${ms(cold)} in all; each set median ${ms(timing([0, ...each]).median)}, worst ${ms(Math.max(...each))}; renderer's thread (${runsOn.value ?? '?'}) busy ${ms(busy)}, longest hold ${ms(longest)}, ${overBudget} slices over the budget`,
      `Again from the kept pictures: ${ms(memory)} for all 24 (${inMemory} from this visit's memory, ${inStore} from the browser's store: the memory limit is ${bytes(memLimit)})`,
      store !== null ? `Again from the browser's store (as after a reload): ${ms(store)} for all 24${storeWhy ? ` (${storeWhy})` : ''}` : `From the browser's store: not measured: ${storeWhy}`,
      `Pictures held for the 24 sets: ${exactBytes(sum)} (decoded, width x height x 4, counted by the store)`,
    ]);
  });

  return (
    <Section id="measured" n={2} title="Measured on this device">
      <p class="lp-fine">Every number here is measured on this device when you press its button, with performance.now(). Each timed measurement runs several times: the first run includes compiling the shaders and is shown apart.</p>
      <Settings />
      {!s.ok && <p class="lp-warn">This device cannot make the pictures ({s.why ?? 'no reason given'}): nothing here can be measured.</p>}
      <Busy text={job.busy} />
      <Err text={job.error} />

      <h3>One combination</h3>
      <p class="lp-fine">{comboName(c)} (pick another in section 1): the board set (16 facings with shadows), the portrait ({portraitSize()} px), and both. Made slice after slice with no fight running.</p>
      <button type="button" class="lp-btn lp-gold" style={{ width: '100%' }} disabled={!s.ok || !!job.busy} onClick={runOne}>Measure one combination</button>
      {one && (
        <div class="lp-kv" style={{ marginTop: '8px' }}>
          <span>Renderer chunk, load and start (once)</span><span>{ms(chunkMs.value ?? NaN)}</span>
          <TimingRows name="Board set" t={one.board} />
          <TimingRows name="Portrait" t={one.portrait} />
          <TimingRows name="Both" t={one.both} />
        </div>
      )}
      {one && <p class="lp-tiny">Board sets: {one.slices}.</p>}
      {one?.warm && <KindTable b={one.warm} caption={`Where the time of one board set went: the average of runs 2 to ${one.board.runs.length} (the first run, with the shaders, is in the copied text). Times on the ${runsOn.value === 'worker' ? 'worker thread' : 'page\'s own thread'}.`} />}
      {one?.split && (
        <PartTable b={one.split} kind="A" caption={`Inside the lit pictures of a layer, from one more set made with the finer split on. It took ${ms(one.splitMs)}, against a median of ${ms(one.board.median)} without it: the difference is what the split itself costs, give or take chance.`} />
      )}
      {one?.split && <p class="lp-tiny">Waiting for the graphics chip is the drawing the chip still had to finish before a picture could be read; handing the draws over is the browser taking them. The other kinds are in the copied text.</p>}
      {one && <p class="lp-tiny"><Tag kind="measured" /></p>}

      <h3>A full late board of 24</h3>
      <p class="lp-fine">24 Gunner combinations at board size: all made now (the kept pictures cleared first), then the same 24 again from the kept pictures, first from this visit's memory and then from the browser's store, as after a reload.</p>
      <button type="button" class="lp-btn lp-gold" style={{ width: '100%' }} disabled={!s.ok || !!job.busy} onClick={runBoard}>Measure a late board</button>
      {board && (
        <div class="lp-kv" style={{ marginTop: '8px' }}>
          <span>Cold, all 24 made</span><span>{ms(board.cold)}</span>
          <span>Each set, median</span><span>{ms(timing([0, ...board.coldEach]).median)}</span>
          <span>Each set, worst</span><span>{ms(Math.max(...board.coldEach))}</span>
          <span>Renderer's thread ({board.thread === 'worker' ? 'worker' : 'page'}) busy</span><span>{ms(board.busy)}</span>
          <span>Its longest hold</span><span>{ms(board.longest)}</span>
          <span>Again, from the kept pictures</span><span>{ms(board.memory)}</span>
          <span>of them from memory, from the store</span><span>{board.inMemory}, {board.inStore}</span>
          <span>From the browser's store</span><span>{board.store !== null ? ms(board.store) : 'not measured'}</span>
          <span>Pictures held for 24 sets</span><span>{bytes(board.bytes)}</span>
        </div>
      )}
      {board && board.inStore > 0 && <p class="lp-tiny">The kept pictures in memory have a limit of {bytes(board.memLimit)}: the 24 sets do not all fit, so the oldest left memory and came back from the browser's store.</p>}
      {board?.storeWhy && <p class="lp-tiny">{board.storeWhy}</p>}

      <h3>Memory</h3>
      <MemoryBox key={mem} />

      <h3>The stutter test</h3>
      <StutterTest />
    </Section>
  );
}

function MemoryBox(): JSX.Element {
  const [, setN] = useState(0);
  const [sum, setSum] = useState<Awaited<ReturnType<typeof keep>>['summary'] extends () => infer R ? R : never>();
  const bm = browserMemory();
  const refresh = async () => {
    const k = await keep();
    const s = k.summary();
    setSum(s);
    setN((x) => x + 1);
    record('memory', 'Memory', settingsText(), [
      `Kept pictures in memory: ${s.memory.sets} sets, ${s.memory.pictures} pictures, ${exactBytes(s.memory.bytes)} (decoded, counted exactly by the store; limit ${bytes(s.memory.limit)})`,
      s.store ? `In the browser's store: ${s.store.sets} sets, ${exactBytes(s.store.blobBytes)} of pictures and ${exactBytes(s.store.dataBytes)} of data` : `The browser's store: none (${s.why ?? 'not given'})`,
      bm ? `The browser's own figure (performance.memory, JavaScript heap): used ${bytes(bm.used)}, total ${bytes(bm.total)}, limit ${bytes(bm.limit)}` : 'The browser\'s own figure: not given by this browser (performance.memory exists in Chrome only; Safari on an iPhone gives a page no memory figure)',
    ]);
  };
  return (
    <div>
      <button type="button" class="lp-btn" style={{ width: '100%' }} onClick={() => void refresh()}>Count the memory now</button>
      {sum && (
        <div class="lp-kv" style={{ marginTop: '8px' }}>
          <span>Kept sets in memory</span><span>{sum.memory.sets}</span>
          <span>Their pictures, decoded <Tag kind="measured" /></span><span>{bytes(sum.memory.bytes)}</span>
          <span>Exactly</span><span class="lp-tiny">{exactBytes(sum.memory.bytes)}</span>
          <span>In the browser's store</span><span>{sum.store ? `${sum.store.sets} sets, ${bytes(sum.store.blobBytes + sum.store.dataBytes)}` : 'no store'}</span>
          <span>Made, from memory, from the store</span><span>{sum.counts.made}, {sum.counts.fromMemory}, {sum.counts.fromStore}</span>
        </div>
      )}
      <p class="lp-tiny">
        {bm ? `The browser's own figure (Chrome's performance.memory, the JavaScript heap only, not the pictures on the graphics side): ${bytes(bm.used)} used of ${bytes(bm.limit)}.`
          : 'The browser\'s own memory figure cannot be measured here: performance.memory exists only in Chrome, and Safari on an iPhone gives a page no memory figure at all. The kept pictures are counted exactly instead (width x height x 4 bytes each, as they are held decoded).'}
      </p>
      {sum?.why && <p class="lp-tiny">The store: {sum.why}</p>}
    </div>
  );
}

