// What lies over the board: messages, announcements, the points counter, the pause card (over the stage); the
// quick-buy sheet, the tower screens, settings and the result card (over everything).
import type { JSX } from 'preact';
import { guardTaps, tapsGuarded } from './board';
import { IcSound, IcStar, big, clock, wname } from './common';
import { setUserPause } from './hud';
import { OfferView } from './offer';
import { ScreensOverlay } from './screens';
import {
  bump, done, hintOnce, newRun, quick, result, rev, run, say, screensOpen, selected, settings, settingsOpen,
  setSettings, toTitle, toasts, userPaused,
} from './store';
import { suggest } from './suggest';
import { buy as modelBuy, offer, sheet, statDef } from '../model';
import type { NodeId, TowerBuild } from '../contract';
import type { TowerView } from '../sim';
import { useEffect } from 'preact/hooks';
import { isKeystone } from './screens';
import { muted, setMuted, ui } from './sound';
import { pathNameOf } from './common';

/* ---------------------------------------------------------------- over the stage */

let cycle = 0, lastN = 0, wideUntil = 0;
/** "2 towers have points": tapping cycles through them. Spelled out for a few seconds when the count grows,
 *  then a small star with the count, so that it does not hide the board. */
function PointsChip(): JSX.Element | null {
  void rev.value;
  const r = run;
  if (!r || r.fight.over) return null;
  const withPts = r.fight.towers.filter((t) => t.pointsFree > 0);
  const n = withPts.length;
  const now = performance.now();
  if (n > lastN) wideUntil = now + 4000;
  lastN = n;
  if (n === 0) return null;
  const text = n === 1 ? '1 tower has points' : `${n} towers have points`;
  const wide = now < wideUntil;
  return (
    <button type="button" class={`rg-chip${wide ? '' : ' is-small'}`} aria-label={`${text}: show the next`} onClick={() => {
      const sel = selected.value;
      const i = withPts.findIndex((t) => t.id === sel);
      cycle = i >= 0 ? (i + 1) % n : cycle % n;
      selected.value = withPts[cycle].id;
      cycle++;
      bump();
    }}>
      <IcStar size={15} /><span>{wide ? text : n}</span>
    </button>
  );
}

function Stage(): JSX.Element {
  void rev.value;
  const r = run;
  return (
    <>
      <PointsChip />
      <div class="rg-toasts" aria-live="polite">
        {toasts.value.map((t) => (
          t.kind === 'level' && t.tower !== undefined && t.tower >= 0
            ? <button key={t.id} type="button" class="rg-toast is-level" onClick={() => { selected.value = t.tower!; bump(); }}>{t.text}</button>
            : <div key={t.id} class={`rg-toast is-${t.kind}`}>{t.text}</div>
        ))}
      </div>
      {userPaused.value && r && !r.fight.over && !screensOpen.value && (
        <div class="rg-pause" role="dialog" aria-label="Paused">
          <div class="rg-card">
            <h2>Paused</h2>
            <p class="rg-fine">Wave {r.fight.wave} · {clock(r.played)} played</p>
            <button type="button" class="rg-btn rg-gold rg-wide" onClick={() => { setUserPause(false); guardTaps(); }}>Resume</button>
            <div class="rg-row">
              <SoundSwitch />
              <button type="button" class="rg-btn rg-grow" onClick={() => { settingsOpen.value = true; }}>Settings</button>
              <button type="button" class="rg-btn rg-grow" onClick={() => toTitle()}>Title</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ---------------------------------------------------------------- over everything */

/** Plays open when it appears and close when it goes (sheets and cards). */
function useOpenSound(): void { useEffect(() => { ui('open'); return () => ui('close'); }, []); }

function QuickSheet(): JSX.Element | null {
  void rev.value;
  const qk = quick.value;
  const r = run;
  if (!qk || !r) return null;
  const t = r.fight.tower(qk.tower);
  if (!t) { quick.value = null; return null; }
  return <QuickBody t={t} id={qk.node} />;
}

function QuickBody({ t, id }: { t: TowerView; id: NodeId }): JSX.Element {
  useOpenSound();
  const r = run!;
  const o = offer(t.build, id);
  const all = chain(t.build, id);
  // after the first tower's first node: one line on why towers grow and what comes next
  const growHint = () => {
    if (r.fight.towers.length !== 1) return;
    hintOnce('grow', `Your ${wname(t.weapon)} levels up by fighting: each level is one more point. Next tower: ${r.fight.placeQuote().cost} gold.`, 'info', undefined, 6);
  };
  const close = () => { quick.value = null; guardTaps(); bump(); growHint(); };
  const buyN = (n: number) => {
    if (tapsGuarded()) return;
    let bought = 0;
    for (let i = 0; i < n; i++) {
      const x = r.fight.buy(t.id, id);
      if (!x.ok) { if (bought === 0) done(x); break; }
      bought++;
    }
    bump();
    if (!bought) return;
    ui(isKeystone(id) ? 'keystone' : 'buy');
    r.lastBought.set(t.id, id);
    const after = r.fight.tower(t.id);
    say(`${o.node.name}: rank ${after?.build.ranks[id] ?? 0}/${o.rankMax}`, 'info', -5, 1.6);
    if (!after || after.pointsFree <= 0) { quick.value = null; guardTaps(); growHint(); return; }
    // the sheet stays on this node while it has ranks to buy, then moves to the next suggestion
    if (offer(after.build, id).can) return;
    const next = suggest(after.build, id, pathNameOf);
    quick.value = next ? { tower: t.id, node: next.node.id } : null;
    if (!next) guardTaps();
  };
  return (
    <div class="rg-scrim" onClick={(e) => { if (e.target === e.currentTarget && !tapsGuarded()) close(); }}>
      <div class="rg-sheet" role="dialog" aria-label={o.node.name}>
        <div class="rg-sheet-body">
          <p class="rg-lbl">{wname(t.weapon)} · Lv {t.level} · <IcStar size={12} /> {t.pointsFree}</p>
          <OfferView b={t.build} id={id} />
          {all.n >= 2 && <ChainView before={t.build} after={all.after} n={all.n} cost={all.cost} rankTo={(t.build.ranks[id] ?? 0) + all.n} rankMax={o.rankMax} />}
        </div>
        <div class="rg-sheet-foot">
          <button type="button" class="rg-btn" onClick={() => { if (!tapsGuarded()) close(); }}>Not now</button>
          <button type="button" class={`rg-btn rg-grow${all.n >= 2 ? '' : ' rg-gold'}`} data-snd="own" aria-disabled={!o.can}
            onClick={() => (o.can ? buyN(1) : (ui('deny'), say(o.blockers[0] ?? 'Not possible now.', 'bad')))}>
            Buy 1 · {o.cost}<IcStar size={14} />
          </button>
          {all.n >= 2 && (
            <button type="button" class="rg-btn rg-gold rg-grow" data-snd="own" onClick={() => buyN(all.n)}>
              Buy all {all.n} · {all.cost}<IcStar size={14} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function SettingsSheet(): JSX.Element | null {
  if (!settingsOpen.value) return null;
  const s = settings.value;
  return <SettingsCard s={s} onClose={() => { settingsOpen.value = false; guardTaps(); }} />;
}

export function SettingsCard({ s, onClose }: { s: typeof settings.value; onClose: () => void }): JSX.Element {
  useOpenSound();
  return (
    <div class="rg-scrim" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div class="rg-sheet" role="dialog" aria-label="Settings">
        <div class="rg-sheet-body">
          <h2 class="rg-h2">Settings</h2>
          <p class="rg-lbl">Graphics</p>
          <div class="rg-seg" role="radiogroup" aria-label="Graphics">
            {(['high', 'low'] as const).map((g) => (
              <button key={g} type="button" role="radio" aria-checked={s.graphics === g} class={s.graphics === g ? 'is-on' : ''}
                onClick={() => setSettings({ graphics: g })}>{g === 'high' ? 'High' : 'Low'}</button>
            ))}
          </div>
          <p class="rg-lbl">While building a tower</p>
          <div class="rg-seg" role="radiogroup" aria-label="While building">
            <button type="button" role="radio" aria-checked={!s.liveScreens} class={!s.liveScreens ? 'is-on' : ''} onClick={() => setSettings({ liveScreens: false })}>Pause the fight</button>
            <button type="button" role="radio" aria-checked={s.liveScreens} class={s.liveScreens ? 'is-on' : ''} onClick={() => setSettings({ liveScreens: true })}>Keep it running</button>
          </div>
          <p class="rg-lbl">Sound</p>
          <SoundSwitch wide />
        </div>
        <div class="rg-sheet-foot"><button type="button" class="rg-btn rg-cyan rg-grow" onClick={onClose}>Done</button></div>
      </div>
    </div>
  );
}

function ResultCard(): JSX.Element | null {
  void rev.value;
  const res = result.value;
  if (!res) return null;
  const best = res.towers[0];
  return (
    <div class="rg-result" role="dialog" aria-label="The gate has fallen">
      <div class="rg-result-card">
        <header class="rg-result-head">
          <p class="rg-lbl">The gate has fallen</p>
          <h2>Wave <b class="rg-num">{res.wave}</b></h2>
        </header>
        <div class="rg-result-body">
          <div class="rg-result-nums">
            <span><em>Time</em><b class="rg-num">{clock(res.time)}</b></span>
            <span><em>Kills</em><b class="rg-num">{big(res.kills)}</b></span>
            <span><em>Towers</em><b class="rg-num">{res.towers.length}</b></span>
          </div>
          {best && (
            <p class="rg-result-best">Best tower: <b>{wname(best.weapon)} Lv {best.level}</b>, {big(best.dealt)} damage</p>
          )}
          <ul class="rg-result-list">
            {res.towers.map((t) => (
              <li key={t.id}>
                <b>{wname(t.weapon)} <span class="rg-num">Lv {t.level}</span></b>
                <span>{t.build}</span>
                <em class="rg-num">{big(t.dealt)} dmg · {big(t.kills)} kills</em>
              </li>
            ))}
          </ul>
        </div>
        <footer class="rg-result-foot">
          <button type="button" class="rg-btn rg-gold rg-grow" onClick={() => newRun()}>Again</button>
          <button type="button" class="rg-btn rg-grow" onClick={() => toTitle()}>Title</button>
        </footer>
      </div>
    </div>
  );
}

function Top(): JSX.Element {
  void rev.value;
  return (
    <>
      <ScreensOverlay />
      <QuickSheet />
      <SettingsSheet />
      <ResultCard />
    </>
  );
}

/** The sound on/off switch (title, pause card, settings): an icon and a word, 44 px. */
export function SoundSwitch({ wide = false }: { wide?: boolean }): JSX.Element {
  const off = muted.value;
  return (
    <button type="button" class={`rg-btn rg-snd${wide ? ' rg-wide' : ''}${off ? ' is-off' : ''}`} role="switch" aria-checked={!off}
      aria-label={off ? 'Sound is off: turn it on' : 'Sound is on: turn it off'} onClick={() => setMuted(!off)}>
      <IcSound off={off} /><span>{off ? 'Sound off' : 'Sound on'}</span>
    </button>
  );
}

export const Overlays = { Stage, Top };

/* ---------------------------------------------------------------- several ranks at once */

/** The ranks of one node buyable now in a row: the model's buy chained on a copy of the build, one rank at a
 *  time with its offer's checks (never around the model). */
function chain(b: TowerBuild, id: NodeId): { n: number; after: TowerBuild; cost: number } {
  let x = b, n = 0, cost = 0;
  for (let guard = 0; guard < 10; guard++) {
    const o = offer(x, id);
    if (!o.can) break;
    const y = modelBuy(x, id);
    if (!y) break;
    cost += o.cost; x = y; n++;
  }
  return { n, after: x, cost };
}

/** Before and after of the whole purchase, from the model's sheets. */
function ChainView({ before, after, n, cost, rankTo, rankMax }: { before: TowerBuild; after: TowerBuild; n: number; cost: number; rankTo: number; rankMax: number }): JSX.Element {
  const a = sheet(before), z = sheet(after);
  const lines = (s: typeof a) => [...s.lines, ...s.mechanics.flatMap((m) => m.lines)];
  const was = new Map(lines(a).map((l) => [l.id, l]));
  const rows = lines(z).filter((l, i, all) => all.findIndex((m) => m.id === l.id) === i)
    .filter((l) => l.id === 'dps' || was.get(l.id)?.text !== l.text);
  const gains = z.mechanics.filter((m) => !a.mechanics.some((k) => k.def.id === m.def.id));
  return (
    <div class="rg-chain">
      <p class="rg-h3">All {n} ranks <span>to rank {rankTo} of {rankMax} · {cost} points</span></p>
      {gains.map((m) => <p key={m.def.id} class="rg-offer-gain">New: <b>{m.def.name}</b></p>)}
      <table class="rg-cmp">
        <tbody>
          {rows.map((l) => {
            const b0 = was.get(l.id);
            const low = statDef(l.id, after)?.lowerIsBetter;
            const dir = !b0 ? (low ? 'down' : 'up') : b0.value === l.value ? 'same' : (l.value > b0.value) !== !!low ? 'up' : 'down';
            return (
              <tr key={l.id} class={`is-${dir}`}>
                <th>{l.label}{l.conditional ? ' *' : ''}</th>
                <td>{b0?.text ?? '—'}</td>
                <td>{l.text}</td>
                <td class="rg-cmp-d">{dir === 'up' ? '▲' : dir === 'down' ? '▼' : '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
