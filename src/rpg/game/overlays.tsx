// What lies over the board: messages, announcements, the points counter, the pause card (over the stage); the
// quick-buy sheet, the tower screens, settings and the result card (over everything).
import type { JSX } from 'preact';
import { guardTaps, tapsGuarded } from './board';
import { IcStar, big, clock, wname } from './common';
import { setUserPause } from './hud';
import { OfferView } from './offer';
import { ScreensOverlay } from './screens';
import {
  banner, bump, done, newRun, quick, result, rev, run, say, screensOpen, selected, settings, settingsOpen,
  setSettings, toTitle, toasts, userPaused,
} from './store';
import { suggest } from './suggest';
import { offer } from '../model';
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
  const b = banner.value;
  const r = run;
  return (
    <>
      <PointsChip />
      {b && (
        <div class={`rg-banner is-${b.kind}`} role="status"><b>{b.text}</b><span>{b.sub}</span></div>
      )}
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

function QuickSheet(): JSX.Element | null {
  void rev.value;
  const qk = quick.value;
  const r = run;
  if (!qk || !r) return null;
  const t = r.fight.tower(qk.tower);
  if (!t) { quick.value = null; return null; }
  const o = offer(t.build, qk.node);
  const close = () => { quick.value = null; guardTaps(); bump(); };
  return (
    <div class="rg-scrim" onClick={(e) => { if (e.target === e.currentTarget && !tapsGuarded()) close(); }}>
      <div class="rg-sheet" role="dialog" aria-label={o.node.name}>
        <div class="rg-sheet-body">
          <p class="rg-lbl">{wname(t.weapon)} · Lv {t.level} · <IcStar size={12} /> {t.pointsFree}</p>
          <OfferView b={t.build} id={qk.node} />
        </div>
        <div class="rg-sheet-foot">
          <button type="button" class="rg-btn" onClick={() => { if (!tapsGuarded()) close(); }}>Not now</button>
          <button type="button" class="rg-btn rg-gold rg-grow" aria-disabled={!o.can} onClick={() => {
            if (tapsGuarded()) return;
            const x = r.fight.buy(t.id, qk.node);
            if (!done(x)) return;
            r.lastBought.set(t.id, qk.node);
            const after = r.fight.tower(t.id);
            say(`${o.node.name}: rank ${after?.build.ranks[qk.node] ?? 0}/${o.rankMax}`, 'info', -5, 1.8);
            const next = after && after.pointsFree > 0 ? suggest(after.build, qk.node, pathNameOf) : null;
            quick.value = next ? { tower: t.id, node: next.node.id } : null;
            if (!next) guardTaps();
          }}>
            <IcStar size={16} /> Buy · {o.cost} {o.cost === 1 ? 'point' : 'points'}
          </button>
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
          <p class="rg-fine">Comes later.</p>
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

export const Overlays = { Stage, Top };
