// The leaderboard panel: the player's name in this browser, this device's record, the board (one entry for the
// player, following the device's best run) and the device's best finished runs (rows of their own, no names).
// Used by the landing page (compact) and ./leaderboard/ (with the recent runs and "Clear the board").
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ageName } from './game-save';
import {
  bestRuns, cleanName, deviceId, deviceRecord, leaderboardStore, readName, writeName, type LeaderEntry,
} from './leaderboard';
import type { FinishedRun } from './runs';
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

  const refresh = () => store.list().then(setRows, () => setRows([]));

  // The player's entry follows the device's best run (the game raises the best; the board follows on the next visit).
  useEffect(() => {
    const go = async () => {
      if (saved && id && rec.best > 0) {
        try { await store.submit({ id, name: saved, wave: rec.best, age: rec.bestAge, date: Date.now() }); } catch { /* shown on submit */ }
      }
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
    if (rec.best <= 0) {
      setErr(false);
      setMsg(`Saved, ${name}. Play a run and your best wave goes on the board next time you open this page.`);
      return;
    }
    try {
      const kept = await store.submit({ id, name, wave: rec.best, age: rec.bestAge, date: Date.now() });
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
  const top = bestRuns(rec.runs).slice(0, compact ? 5 : 10);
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

        <div class="lb-mine s-plate" aria-label="This device">
          <div class="lb-stat"><span class="s-lbl">Best wave</span><b class="s-num">{rec.best > 0 ? fmtN(rec.best) : '-'}</b></div>
          <div class="lb-stat"><span class="s-lbl">Furthest age</span><b>{rec.best > 0 ? ageName(rec.bestAge) : '-'}</b></div>
          <div class="lb-stat"><span class="s-lbl">Runs</span><b class="s-num">{fmtN(rec.runsPlayed)}</b></div>
        </div>
        {rec.best <= 0 && <a class="s-btn lb-play" href={root + 'play/'}>Play your first run</a>}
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
                <span class="lb-who"><span class="lb-nm">{r.name}</span>{r.id === id && <span class="lb-you">you</span>}</span>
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

        <h3 class="lb-sub runs">Best runs on this device</h3>
        {top.length === 0 ? (
          <p class="lb-empty">{rec.runsPlayed > 0 ? 'Runs played before the game kept a list are counted above, but not listed.' : 'No finished runs yet.'}</p>
        ) : (
          <table class="lb-t">
            <caption class="s-sr">Best finished runs on this device, one row per run</caption>
            <thead><tr><th scope="col" class="r">#</th><th scope="col" class="r">Wave</th><th scope="col">Age</th><th scope="col">Ended</th></tr></thead>
            <tbody>
              {top.map((r, i) => (
                <tr key={r.endedAt + ':' + i}>
                  <td class="r s-num lb-dim2">{i + 1}</td>
                  <td class="r s-num w">{fmtN(r.wave)}</td>
                  <td>{ageName(r.world)}</td>
                  <td class="d">{endText(r)} · {fmtDate(r.endedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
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
              {rec.runs.slice(0, 30).map((r, i) => (
                <li key={i} class="s-plate">
                  <b class="s-num">Wave {fmtN(r.wave)}</b>
                  <span>{ageName(r.world)} world</span>
                  <span class="lb-dim">{endText(r)} · {fmtTime(r.playTime)} · {fmtDate(r.endedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
