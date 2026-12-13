// Where the time of a job went: the renderer counts every step by its kind (LiveProgress.kinds); here they get
// plain words, a small table and lines for "Copy my results". Owner: PAGE (TIMES).
import type { JSX } from 'preact';
import type { LiveKindTime, LiveProgress } from '../render';
import { ms } from './measure';

/** The kinds of step of the board job (render/engine.ts) and of the portrait job, in plain words. A kind not
 *  listed here is shown by its own name. */
export const KIND_WORDS: Record<string, string> = {
  build: 'putting the tower model together',
  window: 'finding the frame of each layer',
  base: 'the lit picture of the base (once a size)',
  S: 'the layer below, for shadow and rim',
  A: 'the lit picture of a layer',
  B: 'the shadow a layer casts on the one below',
  C: 'cutting and composing in JavaScript',
  pack: 'packing the atlas',
  pbase: 'portrait: the lit base, softened',
  pS: 'portrait: the layer below, for shadow',
  pA: 'portrait: the lit picture of a layer',
  pB: 'portrait: the shadow on the layer below',
  pC: 'portrait: composing a layer',
  ppack: 'portrait: making the pictures',
};
export const BETWEEN = 'between steps (waiting for the next slice)';
export const kindWords = (k: string): string => (k === '' ? BETWEEN : KIND_WORDS[k] ?? k);

/** The finer split inside a step, in plain words (the rest of the step is JavaScript). */
export const PART_WORDS: Record<string, string> = {
  draw: 'handing the draws to the graphics chip',
  wait: 'waiting for the graphics chip to finish drawing',
  read: 'reading pictures back from the chip',
  js: 'JavaScript pixel work',
};

export interface KindRow { kind: string; words: string; n: number; ms: number; share: number; longest: number }
export interface Breakdown {
  /** How many jobs were added up; every figure below is per job (their average). */
  jobs: number;
  /** The whole: from the job's start to its end, ms. */
  elapsed: number;
  /** Largest first; the time between steps (kind '') last. */
  rows: KindRow[];
  /** The finer split by kind, when measured: ms per job of each part, 'js' the rest. */
  parts: Record<string, Record<string, number>>;
}

/** Adds up the kinds of several jobs (for instance the runs after the first) into one breakdown per job. */
export function breakdown(progs: readonly Pick<LiveProgress, 'elapsedMs' | 'kinds'>[]): Breakdown | null {
  const withKinds = progs.filter((p) => p.kinds && Object.keys(p.kinds).length);
  const n = withKinds.length;
  if (!n) return null;
  const sum: Record<string, LiveKindTime> = {};
  let elapsed = 0;
  for (const p of withKinds) {
    elapsed += Number.isFinite(p.elapsedMs) ? p.elapsedMs : 0;
    for (const [k, v] of Object.entries(p.kinds)) {
      const s = (sum[k] ??= { n: 0, ms: 0, longest: 0 });
      s.n += v.n; s.ms += v.ms; s.longest = Math.max(s.longest, v.longest);
      if (v.parts) { const into = (s.parts ??= {}); for (const [part, x] of Object.entries(v.parts)) into[part] = (into[part] ?? 0) + x; }
    }
  }
  elapsed /= n;
  const steps = Object.values(sum).reduce((a, v) => a + v.ms, 0) / n;
  const whole = Math.max(elapsed, steps);
  const rows: KindRow[] = Object.entries(sum).map(([k, v]) => ({ kind: k, words: kindWords(k), n: v.n / n, ms: v.ms / n, share: whole > 0 ? v.ms / n / whole : 0, longest: v.longest }));
  rows.sort((a, b) => b.ms - a.ms);
  if (whole - steps > 0.5) rows.push({ kind: '', words: BETWEEN, n: 0, ms: whole - steps, share: (whole - steps) / whole, longest: NaN });
  const parts: Breakdown['parts'] = {};
  for (const [k, v] of Object.entries(sum)) {
    if (!v.parts) continue;
    const p: Record<string, number> = {};
    let inside = 0;
    for (const [part, x] of Object.entries(v.parts)) { p[part] = x / n; inside += x / n; }
    p.js = Math.max(0, v.ms / n - inside);
    parts[k] = p;
  }
  return { jobs: n, elapsed: whole, rows, parts };
}

const s2 = (x: number): string => `${(x / 1000).toFixed(2)} s`;
const pct = (x: number): string => `${Math.round(x * 100)}%`;
const count = (x: number): string => (Number.isInteger(x) ? String(x) : x.toFixed(1));

/** The three largest kinds, in one line (section 1). */
export function topLine(b: Breakdown, top = 3): string {
  return b.rows.filter((r) => r.kind !== '').slice(0, top).map((r) => `${r.words} ${s2(r.ms)} (${pct(r.share)})`).join('; ');
}

/** One line a kind, for "Copy my results". */
export function breakdownLines(b: Breakdown): string[] {
  const out = b.rows.map((r) => r.kind === ''
    ? `  ${r.words}: ${s2(r.ms)}, ${pct(r.share)}`
    : `  ${r.kind}, ${r.words}: ${count(r.n)} steps, ${s2(r.ms)}, ${pct(r.share)}, longest step ${ms(r.longest)}`);
  return out;
}
/** The finer split of each kind that has one, one line a kind. */
export function partLines(b: Breakdown): string[] {
  return Object.entries(b.parts).sort((x, y) => sumOf(y[1]) - sumOf(x[1])).map(([k, p]) => {
    const all = sumOf(p);
    const bits = ['draw', 'wait', 'read', 'js'].filter((n) => n in p).map((n) => `${PART_WORDS[n]} ${s2(p[n])} (${pct(all > 0 ? p[n] / all : 0)})`);
    return `  ${k}, ${kindWords(k)}: ${bits.join('; ')}`;
  });
}
const sumOf = (p: Record<string, number>): number => Object.values(p).reduce((a, b) => a + b, 0);

/** The breakdown as a small table: kind in plain words, how many, total seconds, share of the whole, longest. */
export function KindTable({ b, caption }: { b: Breakdown; caption: string }): JSX.Element {
  return (
    <table class="lp-table" style={{ marginTop: '8px' }}>
      <caption class="lp-tiny" style={{ textAlign: 'left', captionSide: 'top', paddingBottom: '4px' }}>{caption}</caption>
      <colgroup><col style={{ width: '43%' }} /><col style={{ width: '12%' }} /><col style={{ width: '16%' }} /><col style={{ width: '12%' }} /><col style={{ width: '17%' }} /></colgroup>
      <thead><tr><th>Step</th><th>How many</th><th>Total</th><th>Share</th><th>Longest</th></tr></thead>
      <tbody>
        {b.rows.map((r) => (
          <tr key={r.kind}>
            <td>{r.words}</td>
            <td>{r.kind === '' ? '' : count(r.n)}</td>
            <td>{s2(r.ms)}</td>
            <td>{pct(r.share)}</td>
            <td>{r.kind === '' ? '' : ms(r.longest)}</td>
          </tr>
        ))}
        <tr><td><b>The whole set</b></td><td></td><td><b>{s2(b.elapsed)}</b></td><td>100%</td><td></td></tr>
      </tbody>
    </table>
  );
}

/** The finer split inside one kind (for the lit pictures, A) as a small table. */
export function PartTable({ b, kind, caption }: { b: Breakdown; kind: string; caption: string }): JSX.Element | null {
  const p = b.parts[kind];
  if (!p) return null;
  const all = sumOf(p);
  return (
    <table class="lp-table" style={{ marginTop: '8px' }}>
      <caption class="lp-tiny" style={{ textAlign: 'left', captionSide: 'top', paddingBottom: '4px' }}>{caption}</caption>
      <colgroup><col style={{ width: '62%' }} /><col style={{ width: '20%' }} /><col style={{ width: '18%' }} /></colgroup>
      <thead><tr><th>Inside these steps</th><th>Total</th><th>Share</th></tr></thead>
      <tbody>
        {['draw', 'wait', 'read', 'js'].filter((n) => n in p).map((n) => (
          <tr key={n}><td>{PART_WORDS[n]}</td><td>{s2(p[n])}</td><td>{pct(all > 0 ? p[n] / all : 0)}</td></tr>
        ))}
      </tbody>
    </table>
  );
}
