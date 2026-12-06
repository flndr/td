// The leaderboard panel: the player's name in this browser, this device's record, the board (one entry for the
// player, following the device's best machine run) and the device's best finished runs (rows of their own, no
// names). Runs of the machine game show the wave, the age reached, machines built, the highest machine level and
// the main lanes (glyph, colour and name from the mastery data; the pair's name when the first two lanes form a
// pair the data names). Runs of the classic tower game (no machine figures) are listed apart and marked.
// Used by the landing page (compact) and ./leaderboard/ (with the recent runs and "Clear the board").
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ageName } from './game-save';
import {
  bestRuns, cleanName, deviceId, deviceRecord, entryFor, isMachineEntry, leaderboardStore, readName, writeName, type LeaderEntry,
} from './leaderboard';
import { isMachineRun, type FinishedRun, type RunLane } from './runs';
import { MASTERY_RULES } from '../../mastery/data/rules';
import { PAIRS } from '../../mastery/data/synergies';
import { FAMILY_ABILITIES } from '../../data/abilities';
import { LaneGlyph } from '../../mastery/glyphs';
import './board.css';

const fmtDate = (t: number): string => {
  if (!t) return '-';
  try { return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return '-'; }
};
const fmtTime = (s: number): string => {
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};
const fmtN = (n: number): string => n.toLocaleString('en-US');
const endText = (r: FinishedRun): string => (r.end === 'lost' ? 'Gate fell' : r.end === 'quit' ? 'Quit' : 'Given up');

// ---------- lanes, from the mastery data ----------

/** A lane's name and colour as the mastery data has them (falls back to the id when a lane is gone). */
export function laneInfo(id: RunLane): { name: string; colour: string } {
  const l = (MASTERY_RULES.lanes as Partial<Record<RunLane, { title: string }>>)[id];
  const f = (FAMILY_ABILITIES as Partial<Record<RunLane, { roleColour: string }>>)[id];
  return { name: l?.title ?? id, colour: f?.roleColour ?? 'currentColor' };
}
/** The name the data gives the pair of the first two lanes, or null. */
export function pairName(lanes: readonly RunLane[] | undefined): string | null {
  if (!lanes || lanes.length < 2) return null;
  const [a, b] = lanes;
  return PAIRS.find((p) => (p.a === a && p.b === b) || (p.a === b && p.b === a))?.name ?? null;
}

/** Most lanes shown in one row; the rest are counted. */
const SHOW_LANES = 3;

function Lanes({ lanes }: { lanes: readonly RunLane[] | undefined }) {
  if (!lanes || lanes.length === 0) return null;
  const pair = pairName(lanes);
  const shown = lanes.slice(0, SHOW_LANES);
  return (
    <span class="lb-lanes">
      {pair && <span class="lb-pair" title="The pair its first two lanes form">{pair}</span>}
      {shown.map((l) => {
        const { name, colour } = laneInfo(l);
        return (
          <span key={l} class="lb-lane" style={{ '--lb-lc': colour }} data-lane={l}>
            <LaneGlyph id={l} size={16} />{name}
          </span>
        );
      })}
      {lanes.length > SHOW_LANES && <span class="lb-lane more">+{lanes.length - SHOW_LANES}</span>}
    </span>
  );
}

/** "3 machines · top level 14", from what the run recorded. */
function machineLine(m: { machines?: number; topLevel?: number }): string {
  const parts: string[] = [];
  if (m.machines !== undefined) parts.push(`${fmtN(m.machines)} ${m.machines === 1 ? 'machine' : 'machines'}`);
  if (m.topLevel !== undefined && m.topLevel > 0) parts.push(`top level ${fmtN(m.topLevel)}`);
  return parts.join(' · ');
}

/** The build of a machine run: machines, top level, lanes. */
function Build({ m }: { m: { machines?: number; topLevel?: number; lanes?: readonly RunLane[] } }) {
  const line = machineLine(m);
  if (!line && !m.lanes?.length) return null;
  return (
    <span class="lb-build">
      {line && <span class="lb-mach s-num">{line}</span>}
      <Lanes lanes={m.lanes} />
    </span>
  );
}

const Classic = () => <span class="lb-classic">Classic</span>;

/** One finished run as a row: rank, wave, age, how it ended, and the build (machine runs). */
function RunRow({ r, n }: { r: FinishedRun; n?: number }) {
  const machine = isMachineRun(r);
  return (
    <li class={'lb-run' + (machine ? '' : ' classic')}>
      {n !== undefined && <span class="lb-rk s-num">{n}</span>}
      <span class="lb-run-in">
        <span class="lb-run-top">
          <b class="s-num">Wave {fmtN(r.wave)}</b>
          <span class="lb-age">{ageName(r.world)}</span>
          {!machine && <Classic />}
          <span class="lb-when">{endText(r)} · {fmtTime(r.playTime)} · {fmtDate(r.endedAt)}</span>
        </span>
        {machine && <Build m={r} />}
      </span>
    </li>
  );
}

interface Props {
  /** Relative path to the site root ("./" or "../"). */
  root: string;
  /** Landing page: five best runs, no recent runs, no "Clear the board". */
  compact?: boolean;
}

/** Two-tap confirm: the first tap arms the button for a few seconds, the second does it. */
function useConfirm(): [string | null, (key: string, fn: () => void) => void] {
  const [armed, setArmed] = useState<string | null>(null);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (t.current) clearTimeout(t.current); }, []);
  const go = (key: string, fn: () => void) => {
    if (t.current) clearTimeout(t.current);
    if (armed === key) { setArmed(null); fn(); return; }
    setArmed(key);
    t.current = setTimeout(() => setArmed(null), 4000);
  };
  return [armed, go];
}

export function LeaderboardPanel({ root, compact = false }: Props) {
  const store = useMemo(() => leaderboardStore(), []);
  const rec = useMemo(() => deviceRecord(), []);
  const id = useMemo(() => deviceId(), []);
  const [saved, setSaved] = useState(() => readName());
  const [draft, setDraft] = useState(saved);
  const [rows, setRows] = useState<LeaderEntry[] | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState(false);
  const [armed, confirm] = useConfirm();
  const sfx = compact ? '-c' : '';
  const M = rec.machine, C = rec.classic;
  const played = M.best > 0 || C.best > 0;

  const refresh = () => store.list().then(setRows, () => setRows([]));

  // The player's entry follows the device's best machine run (the game raises the best; the board follows on the next visit).
  useEffect(() => {
    const go = async () => {
      const e = saved && id ? entryFor(rec, id, saved) : null;
      if (e) { try { await store.submit(e); } catch { /* shown on submit */ } }
      await refresh();
    };
    void go();
  }, []);

  const onSubmit = async (e: Event) => {
    e.preventDefault();
    const name = cleanName(draft);
    if (!name) { setErr(true); setMsg('Type a name first.'); return; }
    if (!id || !writeName(name)) { setErr(true); setMsg('This browser does not let the page store anything, so the name cannot be kept.'); return; }
    const renamed = !!saved && saved !== name;
    setSaved(name);
    setDraft(name);
    const entry = entryFor(rec, id, name);
    if (!entry) {
      setErr(false);
      setMsg(`Saved, ${name}. Play a run and your best wave goes on the board next time you open this page.`);
      return;
    }
    try {
      const kept = await store.submit(entry);
      setErr(false);
      setMsg(renamed ? `Renamed: your entry is now ${kept.name}, wave ${fmtN(kept.wave)}.` : `${kept.name} is on the board with wave ${fmtN(kept.wave)}.`);
    } catch (x) {
      setErr(true);
      setMsg(x instanceof Error ? x.message : 'Could not put it on the board.');
    }
    await refresh();
  };

  const removeMine = async () => {
    try { await store.remove(id); } catch { /* storage refused: the board stays as it was */ }
    writeName('');
    setSaved('');
    setDraft('');
    setErr(false);
    setMsg('Your entry and name are removed from this browser. Add a name again any time.');
    await refresh();
  };

  const clearAll = async () => {
    try { await store.clear(); } catch { /* as above */ }
    writeName('');
    setSaved('');
    setDraft('');
    setErr(false);
    setMsg('The board is cleared. Your runs stay: they belong to the game.');
    await refresh();
  };

  const mine = rows?.find((r) => r.id === id) ?? null;
  const top = bestRuns(M.runs).slice(0, compact ? 5 : 10);
  const topClassic = bestRuns(C.runs).slice(0, compact ? 0 : 5);
  const label = saved && draft.trim() && cleanName(draft) !== saved ? 'Rename' : saved ? 'Save' : 'Add';

  return (
    <div class={'lb' + (compact ? ' compact' : '')}>
      <div class="lb-side">
        <form class="lb-form s-plate" onSubmit={onSubmit}>
          <label class="s-lbl" for={'lb-name' + sfx}>{saved ? 'Your name on the board' : 'Your name'}</label>
          <div class="lb-row">
            <input id={'lb-name' + sfx} class="lb-in" type="text" inputMode="text" autoComplete="nickname" autoCapitalize="words"
              spellcheck={false} placeholder="Name on the board" value={draft}
              onInput={(e) => setDraft((e.currentTarget as HTMLInputElement).value)} />
            <button class="s-btn primary lb-go" type="submit">{label}</button>
          </div>
          <p class={'lb-msg' + (err ? ' err' : '')} role="status" aria-live="polite">
            {msg || (saved ? `Playing as ${saved}. Type a new name to rename your entry.` : 'One entry per browser: add your name and your best run goes on the board.')}
          </p>
        </form>

        <div class="lb-mine s-plate" aria-label="This device, machine game">
          <div class="lb-stat"><span class="s-lbl">Best wave</span><b class="s-num">{M.best > 0 ? fmtN(M.best) : '-'}</b></div>
          <div class="lb-stat"><span class="s-lbl">Furthest age</span><b>{M.best > 0 ? ageName(M.bestAge) : '-'}</b></div>
          <div class="lb-stat"><span class="s-lbl">Top level</span><b class="s-num">{M.runs.some((r) => r.topLevel !== undefined) ? fmtN(M.runs.reduce((a, r) => Math.max(a, r.topLevel ?? 0), 0)) : '-'}</b></div>
        </div>
        {C.best > 0 && (
          <p class="lb-classic-line"><Classic /> Tower game on this device: best wave <b class="s-num">{fmtN(C.best)}</b>, {ageName(C.bestAge)} Age.</p>
        )}
        {!played && <a class="s-btn lb-play" href={root + 'play/'}>Play your first run</a>}
      </div>

      <div class="lb-board s-plate">
        <h3 class="lb-sub">Board</h3>
        {rows === null ? <p class="lb-empty">&nbsp;</p> : rows.length === 0 ? (
          <p class="lb-empty">{saved ? 'Your entry appears here after your first run.' : 'Nobody on the board yet. Add your name and your best run goes here.'}</p>
        ) : (
          <ol class="lb-entries">
            {rows.map((r, i) => (
              <li key={r.id} class={'lb-entry' + (r.id === id ? ' me' : '')}>
                <span class="lb-rk s-num">{i + 1}</span>
                <span class="lb-who">
                  <span class="lb-who-top"><span class="lb-nm">{r.name}</span>{r.id === id && <span class="lb-you">you</span>}{!isMachineEntry(r) && <Classic />}</span>
                  {isMachineEntry(r) && <Build m={r} />}
                </span>
                <span class="lb-wv"><b class="s-num">{fmtN(r.wave)}</b><small>{ageName(r.age)}</small></span>
              </li>
            ))}
          </ol>
        )}
        {mine && (
          <button type="button" class={'lb-rm' + (armed === 'rm' ? ' warn' : '')} onClick={() => confirm('rm', () => void removeMine())}>
            {armed === 'rm' ? 'Tap again to remove your entry' : 'Remove my entry'}
          </button>
        )}

        <h3 class="lb-sub runs">Best machine runs on this device</h3>
        {top.length === 0 ? (
          <p class="lb-empty">{M.best > 0 ? 'Runs played before the game kept a list are counted above, but not listed.' : 'No finished machine runs yet.'}</p>
        ) : (
          <ol class="lb-runlist" aria-label="Best finished machine runs on this device, one row per run">
            {top.map((r, i) => <RunRow key={r.endedAt + ':' + i} r={r} n={i + 1} />)}
          </ol>
        )}
        {topClassic.length > 0 && (
          <>
            <h3 class="lb-sub runs">Classic tower game</h3>
            <ol class="lb-runlist" aria-label="Best finished runs of the classic tower game on this device">
              {topClassic.map((r, i) => <RunRow key={r.endedAt + ':' + i} r={r} n={i + 1} />)}
            </ol>
          </>
        )}
        <p class="lb-note">Kept in this browser for now: one entry for you, plus this device's own runs. A shared board for everyone comes later.</p>
        {!compact && (rows?.length ?? 0) > 0 && (
          <button type="button" class={'lb-rm' + (armed === 'clear' ? ' warn' : '')} onClick={() => confirm('clear', () => void clearAll())}>
            {armed === 'clear' ? 'Tap again to clear the board' : 'Clear the board'}
          </button>
        )}
      </div>

      {!compact && (
        <div class="lb-runs">
          <h2 class="lb-h">Recent runs on this device</h2>
          {rec.runs.length === 0 ? (
            <p class="lb-note">{rec.runsPlayed > 0
              ? `The game has counted ${fmtN(rec.runsPlayed)} finished ${rec.runsPlayed === 1 ? 'run' : 'runs'} here; runs from now on are listed one by one.`
              : 'No finished runs yet.'}</p>
          ) : (
            <ul class="lb-list">
              {rec.runs.slice(0, 30).map((r, i) => <RunRow key={i} r={r} />)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
