// What lies over the board: the points counter at the top right (over scenery, never over the lane's entry; the
// boss's health is in the HUD and the message line in the dock), the pause card (over the stage); the tower
// screens, settings and the result card (over everything).
import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { IcSound, IcStar, big, clock, wname } from './common';
import { setUserPause } from './hud';
import { ScreensOverlay } from './screens';
import {
  bump, done, makeResult, newRun, records, result, rev, run, saveRun, screensOpen, waveOf, winSeen,
  selectTower, selected, settings, settingsOpen, setSettings, toTitle, userPaused, type RunResult,
} from './store';
import { RULES } from '../data';
import { muted, setMuted, ui } from './sound';

/* ---------------------------------------------------------------- a guard against the ghost click */

/** A sheet or card that appears under a finger must not take the click of the touch that opened it. Its buttons
 *  act only after a press that BEGAN on it (pointerdown inside); keyboard clicks (detail 0) always act. No timer:
 *  a deliberate tap is never swallowed. */
function useOwnTaps(): { arm: () => void; ok: (e: MouseEvent) => boolean } {
  const armed = useRef(false);
  return { arm: () => { armed.current = true; }, ok: (e) => armed.current || e.detail === 0 };
}

/* ---------------------------------------------------------------- over the stage */

/** The star with the points to spend, top right. It keeps its place and size (no shrinking under a thumb);
 *  tapping it shows the next tower with points after the selected one, in the order they were built, round
 *  and round (a tower that just spent its points drops out without skipping the one after it). */
let lastShown = -1;
function PointsChip(): JSX.Element | null {
  void rev.value;
  const r = run;
  if (!r || r.fight.over) return null;
  const withPts = r.fight.towers.filter((t) => t.pointsFree > 0);
  const n = withPts.length;
  if (n === 0) return null;
  const pts = withPts.reduce((a, t) => a + t.pointsFree, 0);
  return (
    <button type="button" class="rg-chip" aria-label={`${pts} points to spend on ${n} ${n === 1 ? 'tower' : 'towers'}: show the next`} onClick={() => {
      const all = r.fight.towers;
      const from = all.findIndex((t) => t.id === (selected.value ?? lastShown));
      for (let k = 1; k <= all.length; k++) {
        const t = all[(Math.max(-1, from) + k + all.length) % all.length];
        if (t.pointsFree > 0) { lastShown = t.id; selectTower(t.id); return; }
      }
    }}>
      <IcStar size={16} /><b class="rg-num">{pts}</b><span>{pts === 1 ? 'point' : 'points'}</span>
    </button>
  );
}

function Stage(): JSX.Element {
  void rev.value;
  const r = run;
  return (
    <>
      <div class="rg-top">
        <PointsChip />
      </div>
      {userPaused.value && r && !r.fight.over && !screensOpen.value && (
        <div class="rg-pause" role="dialog" aria-label="Paused">
          <div class="rg-card">
            <h2>Paused</h2>
            <p class="rg-fine">{waveOf(r.fight)} · {clock(r.played)} played</p>
            <button type="button" class="rg-btn rg-gold rg-wide" onClick={() => setUserPause(false)}>Resume</button>
            <EffectsSwitch />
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

function SettingsSheet(): JSX.Element | null {
  if (!settingsOpen.value) return null;
  const s = settings.value;
  return <SettingsCard s={s} onClose={() => { settingsOpen.value = false; bump(); }} />;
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
          <p class="rg-lbl">While choosing skills</p>
          <div class="rg-seg" role="radiogroup" aria-label="While choosing skills">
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

/** Wave 100 cleared (FightView.campaign.won; the fight waits for continueEndless): what the run was, and two choices,
 *  "Go on: endless" and "New run". */
function WinCard(): JSX.Element | null {
  void rev.value;
  const r = run;
  const c = r?.fight.campaign;
  if (!r || !c || !c.won || c.endless || winSeen.value || r.fight.over) return null;
  return <WinBody />;
}
function WinBody(): JSX.Element {
  const r = run!;
  const f = r.fight;
  const c = f.campaign!;
  const res = makeResult(f, r.played);
  const best = res.towers[0];
  const own = useOwnTaps();
  const shown = useRef(performance.now());
  const settled = (): boolean => performance.now() - shown.current > 900;
  useOpenSound();
  const endless = () => {
    const x = f.continueEndless?.();
    if (x && !x.ok) { done(x); return; }
    winSeen.value = true; saveRun(); bump();
  };
  return (
    <div class="rg-result is-win" role="dialog" aria-label="The campaign is won" onPointerDown={own.arm}>
      <div class="rg-result-card">
        <header class="rg-result-head">
          <p class="rg-lbl">The campaign is won</p>
          <h2>Wave <b class="rg-num">{c.last}</b> held</h2>
          <p class="rg-fine">Every designed wave is behind you. Endless waves go on from here for as long as the gate stands.</p>
        </header>
        <div class="rg-result-body">
          <div class="rg-result-nums">
            <span><em>Time</em><b class="rg-num">{clock(res.time)}</b></span>
            <span><em>Kills</em><b class="rg-num">{big(res.kills)}</b></span>
            <span><em>Towers</em><b class="rg-num">{res.towers.length}</b></span>
          </div>
          {best && <p class="rg-result-best">Best tower: <b>{wname(best.weapon)} Lv {best.level}</b>, {big(best.dealt)} damage</p>}
          <ul class="rg-result-list">
            {res.towers.slice(0, 4).map((t) => (
              <li key={t.id}><b>{wname(t.weapon)} <span class="rg-num">Lv {t.level}</span></b><span>{t.build}</span><em class="rg-num">{big(t.dealt)} dmg · {big(t.kills)} kills</em></li>
            ))}
          </ul>
        </div>
        <footer class="rg-result-foot">
          <button type="button" class="rg-btn rg-gold rg-grow" onClick={(e) => { if (own.ok(e) && settled()) endless(); }}>Go on: endless</button>
          <button type="button" class="rg-btn rg-grow" onClick={(e) => { if (own.ok(e) && settled()) { winSeen.value = true; newRun(); } }}>New run</button>
        </footer>
      </div>
    </div>
  );
}

function ResultCard(): JSX.Element | null {
  void rev.value;
  const res = result.value;
  if (!res) return null;
  return <ResultBody />;
}

/** What the player could do better next time, from what was left unused when the gate fell (at most two lines:
 *  the specialization first, it is worth the most). */
function advice(res: RunResult): string[] {
  const l = res.left;
  if (!l) return [];
  const out: string[] = [];
  if (l.unspecialized > 0) out.push(`${l.unspecialized} tower${l.unspecialized === 1 ? '' : 's'} never took a form. From level ${RULES.keystoneLevel} a form (3 points, on the Build screen) changes how a tower fights.`);
  if (l.points >= 3) out.push(`${l.points} skill points were never spent. The star at the top right jumps to the next tower with points.`);
  if (out.length < 2 && l.gold >= 500) out.push(`${big(l.gold)} gold was left. Train turns gold into tower levels.`);
  return out.slice(0, 2);
}

function ResultBody(): JSX.Element {
  const res = result.value!;
  const own = useOwnTaps();
  // the end comes in the middle of play: a tap aimed at the board or at "Call now" must not start a new run, so
  // the card's buttons act only once it has been on screen for a moment (playtest 2)
  const shown = useRef(performance.now());
  const settled = (): boolean => performance.now() - shown.current > 900;
  const best = res.towers[0];
  const rec = records.value.best;
  return (
    <div class="rg-result" role="dialog" aria-label="The gate has fallen" onPointerDown={own.arm}>
      <div class="rg-result-card">
        <header class="rg-result-head">
          <p class="rg-lbl">The gate has fallen</p>
          <h2>Wave <b class="rg-num">{res.wave}</b></h2>
          {res.newBest ? (
            <p class="rg-newbest"><IcStar size={15} /> New best!{res.prevBest != null ? ` Before: wave ${res.prevBest}` : ''}</p>
          ) : rec ? (
            <p class="rg-fine">Best: wave {rec.wave}</p>
          ) : null}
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
          {advice(res).map((x) => <p key={x} class="rg-result-tip">{x}</p>)}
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
          <button type="button" class="rg-btn rg-gold rg-grow" onClick={(e) => { if (own.ok(e) && settled()) newRun(); }}>Again</button>
          <button type="button" class="rg-btn rg-grow" onClick={(e) => { if (own.ok(e) && settled()) toTitle(); }}>Title</button>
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
      <SettingsSheet />
      <ResultCard />
      <WinCard />
    </>
  );
}

/** The element effects' quality on the board (remembered with the settings): Full, or Reduced when a phone
 *  struggles in big waves (fewer particles, plain zones, no travelling effects; meters and colours stay). */
function EffectsSwitch(): JSX.Element {
  const fx = settings.value.effects;
  return (
    <div class="rg-fx">
      <span class="rg-lbl">Effects</span>
      <div class="rg-seg" role="radiogroup" aria-label="Effects">
        {(['full', 'reduced'] as const).map((q) => (
          <button key={q} type="button" role="radio" aria-checked={fx === q} class={fx === q ? 'is-on' : ''}
            onClick={() => setSettings({ effects: q })}>{q === 'full' ? 'Full' : 'Reduced'}</button>
        ))}
      </div>
    </div>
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
