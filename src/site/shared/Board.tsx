// The leaderboard panel: the player's name on this device, this device's record, and the board.
// Used by the landing page (compact) and ./leaderboard/ (with the list of finished runs).
import { useEffect, useMemo, useState } from 'preact/hooks';
import { ageName } from './game-save';
import { MAX_NAME, cleanName, deviceRecord, leaderboardStore, readName, writeName, type LeaderEntry } from './leaderboard';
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

interface Props {
  /** Relative path to the site root ("./" or "../"). */
  root: string;
  /** Landing page: board limited to the top ten, no run list. */
  compact?: boolean;
}

export function LeaderboardPanel({ root, compact = false }: Props) {
  const store = useMemo(() => leaderboardStore(), []);
  const rec = useMemo(() => deviceRecord(), []);
  const [saved, setSaved] = useState(() => readName());
  const [draft, setDraft] = useState(saved);
  const [rows, setRows] = useState<LeaderEntry[] | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState(false);

  const refresh = () => store.list().then(setRows, () => setRows([]));

  // Keeps this name's entry at the device's best (the game raises the best; the board follows on the next visit).
  useEffect(() => {
    const go = async () => {
      if (saved && rec.best > 0) {
        try { await store.submit({ name: saved, wave: rec.best, age: rec.bestAge, date: Date.now() }); } catch { /* shown on submit */ }
      }
      await refresh();
    };
    void go();
  }, []);

  const onSubmit = async (e: Event) => {
    e.preventDefault();
    const name = cleanName(draft);
    if (!name) { setErr(true); setMsg('Type a name first.'); return; }
    if (!writeName(name)) { setErr(true); setMsg('This browser does not let the page store anything, so the name cannot be kept.'); return; }
    setSaved(name);
    setDraft(name);
    if (rec.best <= 0) {
      setErr(false);
      setMsg(`Saved, ${name}. Play a run and your best wave goes on the board next time you open this page.`);
      return;
    }
    try {
      const kept = await store.submit({ name, wave: rec.best, age: rec.bestAge, date: Date.now() });
      setErr(false);
      setMsg(`${kept.name} is on the board with wave ${fmtN(kept.wave)}.`);
    } catch (x) {
      setErr(true);
      setMsg(x instanceof Error ? x.message : 'Could not put it on the board.');
    }
    await refresh();
  };

  const shown = rows ? (compact ? rows.slice(0, 10) : rows) : null;
  const me = saved.toLocaleLowerCase();

  return (
    <div class={'lb' + (compact ? ' compact' : '')}>
      <div class="lb-side">
        <form class="lb-form s-plate" onSubmit={onSubmit}>
          <label class="s-lbl" for={compact ? 'lb-name-c' : 'lb-name'}>Your name</label>
          <div class="lb-row">
            <input id={compact ? 'lb-name-c' : 'lb-name'} class="lb-in" type="text" inputMode="text" autoComplete="nickname" autoCapitalize="words"
              spellcheck={false} maxLength={MAX_NAME} placeholder="Name on the board" value={draft}
              onInput={(e) => setDraft((e.currentTarget as HTMLInputElement).value)} />
            <button class="s-btn primary lb-go" type="submit">{saved ? 'Update' : 'Add'}</button>
          </div>
          <p class={'lb-msg' + (err ? ' err' : '')} role="status" aria-live="polite">{msg || (saved ? `Playing as ${saved}. Your best run stays on the board.` : 'Add your name to put your best run on the board.')}</p>
        </form>

        <div class="lb-mine s-plate" aria-label="This device">
          <div class="lb-stat"><span class="s-lbl">Best wave</span><b class="s-num">{rec.best > 0 ? fmtN(rec.best) : '-'}</b></div>
          <div class="lb-stat"><span class="s-lbl">Furthest age</span><b>{rec.best > 0 ? ageName(rec.bestAge) : '-'}</b></div>
          <div class="lb-stat"><span class="s-lbl">Runs</span><b class="s-num">{fmtN(rec.runsPlayed)}</b></div>
        </div>
        {rec.best <= 0 && <a class="s-btn lb-play" href={root + 'play/'}>Play your first run</a>}
      </div>

      <div class="lb-board s-plate">
        <table class="lb-t">
          <caption class="s-sr">Leaderboard on this device</caption>
          <thead><tr><th scope="col" class="r">#</th><th scope="col">Name</th><th scope="col" class="r">Wave</th><th scope="col">Age</th><th scope="col" class="d">Date</th></tr></thead>
          <tbody>
            {shown === null ? (
              <tr><td colSpan={5} class="lb-empty">&nbsp;</td></tr>
            ) : shown.length === 0 ? (
              <tr><td colSpan={5} class="lb-empty">Nobody on the board yet. Add your name, then play.</td></tr>
            ) : shown.map((r, i) => (
              <tr key={r.name} class={r.name.toLocaleLowerCase() === me ? 'me' : ''}>
                <td class="r s-num">{i + 1}</td>
                <td class="n">{r.name}</td>
                <td class="r s-num w">{fmtN(r.wave)}</td>
                <td>{ageName(r.age)}</td>
                <td class="d">{fmtDate(r.date)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p class="lb-note">Kept on this device for now: only people who play in this browser show up here. A shared board for everyone comes later.</p>
      </div>

      {!compact && (
        <div class="lb-runs">
          <h2 class="lb-h">Finished runs on this device</h2>
          {rec.runs.length === 0 ? (
            <p class="lb-note">{rec.runsPlayed > 0
              ? `The game has counted ${fmtN(rec.runsPlayed)} finished ${rec.runsPlayed === 1 ? 'run' : 'runs'} here but does not list them one by one yet; that list appears here once it does.`
              : 'No finished runs yet.'}</p>
          ) : (
            <ul class="lb-list">
              {rec.runs.slice(0, 30).map((r, i) => (
                <li key={i} class="s-plate">
                  <b class="s-num">Wave {fmtN(r.wave)}</b>
                  <span>{ageName(r.world)} world</span>
                  <span class="lb-dim">{r.end === 'lost' ? 'Gate fell' : r.end === 'quit' ? 'Quit' : 'Given up'} · {fmtTime(r.playTime)} · {fmtDate(r.endedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
