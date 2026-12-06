// Replays a lab setup headless with the lab's own controller (engine.ts) and simulation (sim.ts): the same calls
// the page's "Run to end" makes. Used by scripts/lab-replay.ts and tests/lab.test.ts. No DOM.
import { fmt, TOWERS } from '../config';
import { formName } from '../data/ages';
import * as E from './engine';
import { STREAM_KINDS, streamKindName, type LaneStats } from './sim';
import { decodeSetup, resultLine, resultOf, sourceLine, towerLine, type BuildId, type LaneResult, type Setup } from './setup';

export interface ReplayLane {
  stats: LaneStats;
  result: LaneResult;
  kindKills: Record<string, number>;
  kindLeaks: Record<string, number>;
  timeline: number[];
  towers: { title: string; dealt: number; kills: number; spent: number; stats: Record<string, number>; err: string }[];
}

export interface Replay { setup: Setup; notes: string[]; lanes: ReplayLane[] }

/** Loads `text` (whole copied text, code or link) and runs it to the end. Returns an error text when it cannot. */
export function replay(text: string): Replay | string {
  const d = decodeSetup(text);
  if (!d.ok) return d.error;
  return replaySetup(d.setup, d.notes);
}

export function replaySetup(setup: Setup, notes: string[] = []): Replay {
  E.applySetup(setup);
  E.runToEndSync();
  const lanes = E.lanes.map((l): ReplayLane => {
    const stats = l.stats();
    return {
      stats, result: resultOf(stats), kindKills: { ...l.kindKills }, kindLeaks: { ...l.kindLeaks }, timeline: [...l.timeline],
      towers: l.towers.map((t) => ({
        title: formName(t.cfg.family, t.cfg.age), dealt: t.t?.dealt ?? 0, kills: t.t?.kills ?? 0, spent: t.t?.spent ?? 0, err: t.err,
        stats: t.t ? Object.fromEntries(Object.entries(t.t.s).filter(([, v]) => typeof v === 'number' && v !== 0)) as Record<string, number> : {},
      })),
    };
  });
  return { setup, notes, lanes };
}

/** True when a replayed number equals what the player saw (the code stores rounded values). */
function same(a: number, b: number): boolean { return Math.abs(a - b) <= Math.max(0.01, Math.abs(b) * 1e-6); }

export function compareResult(seen: LaneResult, got: LaneResult): string[] {
  const diff: string[] = [];
  const keys: (keyof LaneResult)[] = ['dealt', 'kills', 'leaked', 'leakedHp', 'clearAt', 'spent'];
  for (const k of keys) {
    const a = seen[k] as number, b = got[k] as number;
    if (!same(b, a)) diff.push(`${k} ${typeof a === 'number' && Math.abs(a) >= 1000 ? fmt(a) : a} -> ${Math.abs(b) >= 1000 ? fmt(b) : b}`);
  }
  return diff;
}

export interface ReportOpts { kinds?: boolean; timeline?: boolean; towers?: boolean }

/** The replay as text: setup, builds, readouts per lane, comparison, match against the player's results, diagnosis. */
export function report(r: Replay, now: BuildId, o: ReportOpts = {}): string {
  const s = r.setup;
  const out: string[] = [];
  out.push(`Made on:     build ${s.build?.commit || '?'} · sim ${s.build?.sim || '?'}`);
  out.push(`Replayed on: build ${now.commit} · sim ${now.sim}${s.build?.sim && s.build.sim !== now.sim ? '  (DIFFERENT simulation: numbers may differ)' : s.build?.sim ? '  (same simulation)' : ''}`);
  out.push(sourceLine(s.source));
  const meta = Object.entries(s.meta).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(', ');
  if (meta) out.push('Modifiers: ' + meta);
  for (const n of r.notes) out.push('Note: ' + n);
  out.push('');
  r.lanes.forEach((l, i) => {
    out.push(`Lane ${i + 1}: ${s.lanes[i].length ? s.lanes[i].map(towerLine).join(' + ') : 'no tower'}`);
    out.push('  ' + resultLine(l.result) + `${l.stats.income > 0 ? ` · treasury income ${fmt(l.stats.income)}` : ''}${l.stats.done ? '' : ' (time limit)'}`);
    for (const t of l.towers) if (t.err) out.push('  ERROR ' + t.title + ': ' + t.err);
  });
  // comparison
  const best = Math.max(...r.lanes.map((l) => l.stats.dealt));
  out.push('');
  out.push('Damage compared with the best lane:');
  r.lanes.forEach((l, i) => {
    const f = best > 0 ? l.stats.dealt / best : 0;
    const bar = '#'.repeat(Math.round(f * 30)).padEnd(30, '.');
    out.push(`  ${i + 1} ${bar} ${fmt(l.stats.dealt).padStart(7)}  ${f >= 0.9999 ? 'best' : `${((f - 1) * 100).toFixed(0)}%`}`);
  });
  // match against what the player saw
  if (s.results) {
    out.push('');
    out.push('Against the results in the pasted setup:');
    r.lanes.forEach((l, i) => {
      const seen = s.results![i];
      if (!seen) return;
      const d = compareResult(seen, l.result);
      const unfinished = seen.finished ? '' : ' (the player\'s run was not finished: only a finished run can match)';
      out.push(`  Lane ${i + 1}: ${d.length ? 'DIFFERS ' + d.join(', ') : 'matches'}${d.length ? unfinished : ''}`);
    });
  }
  if (o.kinds) {
    out.push('');
    out.push('Kills / leaks per enemy kind:');
    r.lanes.forEach((l, i) => {
      const parts = STREAM_KINDS.filter((k) => l.kindKills[k] || l.kindLeaks[k]).map((k) => `${streamKindName(k)} ${l.kindKills[k] ?? 0}/${l.kindLeaks[k] ?? 0}`);
      out.push(`  Lane ${i + 1}: ${parts.join(' · ') || 'none'}`);
    });
  }
  if (o.timeline) {
    out.push('');
    out.push('Damage over time (per bucket of the run):');
    r.lanes.forEach((l, i) => {
      const tl = l.timeline, n = tl.length;
      const k = Math.max(1, Math.ceil(n / 6));
      const parts: string[] = [];
      for (let a = 0; a < n; a += k) {
        const b = Math.min(n, a + k);
        parts.push(`${a}-${b}s ${fmt(tl[b - 1] - (a > 0 ? tl[a - 1] : 0))}`);
      }
      out.push(`  Lane ${i + 1}: ${parts.join(' · ')}`);
    });
  }
  if (o.towers) {
    out.push('');
    out.push('Towers as built:');
    r.lanes.forEach((l, i) => l.towers.forEach((t, j) => {
      const cfg = s.lanes[i][j];
      out.push(`  Lane ${i + 1} ${t.title} (${TOWERS[cfg.family].name}): dealt ${fmt(t.dealt)}, kills ${t.kills}, gold ${fmt(t.spent)}`);
      out.push('    ' + Object.entries(t.stats).map(([k, v]) => `${k} ${Math.abs(v) >= 1000 ? fmt(v) : +v.toFixed(3)}`).join(', '));
    }));
  }
  return out.join('\n');
}
