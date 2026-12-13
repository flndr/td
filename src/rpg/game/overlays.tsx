// What lies over the board: the one message line just under the top bar and the pause card (over the stage); the
// gold sheet (over the dock); the tower screens, settings and the result card (over everything). No points button:
// every tower carries its own marks.
import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { IcSound, IcStar, big, clock, wname } from './common';
import { GoldSheet, setUserPause } from './hud';
import { MsgLine } from './msg';
import { ScreensOverlay } from './screens';
import {
  bump, done, makeResult, newRun, records, result, rev, run, saveRun, screensOpen, waveOf, winSeen,
  settings, settingsOpen, setSettings, setTowers3d, toTitle, towers3d, userPaused, type RunResult,
} from './store';
import { stage3 } from './stage3';
import { RULES } from '../data';
import { muted, setMuted, ui } from './sound';
import { liveOff, settingNote } from '../live';

/* ---------------------------------------------------------------- a guard against the ghost click */

/** A sheet or card that appears under a finger must not take the click of the touch that opened it. Its buttons
 *  act only after a press that BEGAN on it (pointerdown inside); keyboard clicks (detail 0) always act. No timer:
 *  a deliberate tap is never swallowed. */
function useOwnTaps(): { arm: () => void; ok: (e: MouseEvent) => boolean } {
  const armed = useRef(false);
  return { arm: () => { armed.current = true; }, ok: (e) => armed.current || e.detail === 0 };
}

/* ---------------------------------------------------------------- over the stage */

function Stage(): JSX.Element {
  void rev.value;
  const r = run;
  return (
    <>
      <MsgLine />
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

/* ---------------------------------------------------------------- the setting "Towers" */

/** "Towers": Live 3D (every tower drawn from its 3D model as it turns) or Pictures (made ahead of time). Reads its
 *  own signals (the setting and the stage's state), so it is drawn again when either changes. */
function TowersSwitch(): JSX.Element {
  const v = towers3d.value, st = stage3.value.state;
  const note = v === 'pictures' ? 'Towers are drawn from pictures made ahead of time.'
    : st === 'failed' ? 'Live 3D towers cannot be drawn on this device, so the towers are shown as pictures.'
    : st === 'loading' ? 'Loading the 3D towers.'
    : 'Every tower is drawn from its 3D model as it turns.';
  return (
    <>
      <p class="rg-lbl">Towers</p>
      <div class="rg-seg" role="radiogroup" aria-label="Towers">
        <button type="button" role="radio" aria-checked={v === 'live'} class={v === 'live' ? 'is-on' : ''} onClick={() => setTowers3d('live')}>Live 3D</button>
        <button type="button" role="radio" aria-checked={v === 'pictures'} class={v === 'pictures' ? 'is-on' : ''} onClick={() => setTowers3d('pictures')}>Pictures</button>
      </div>
      <p class="rg-fine rg-set-note">{note}</p>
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
          <p class="rg-lbl">While you spend points</p>
          <div class="rg-seg" role="radiogroup" aria-label="While you spend points">
            <button type="button" role="radio" aria-checked={s.liveScreens} class={s.liveScreens ? 'is-on' : ''} onClick={() => setSettings({ liveScreens: true })}>The fight goes on</button>
            <button type="button" role="radio" aria-checked={!s.liveScreens} class={!s.liveScreens ? 'is-on' : ''} onClick={() => setSettings({ liveScreens: false })}>The fight waits</button>
          </div>
          <p class="rg-fine rg-set-note">{s.liveScreens
            ? 'Enemies keep walking while a tower\'s skills are open.'
            : 'The fight stands still while a tower\'s skills are open.'}</p>
          <TowersSwitch />
          <p class="rg-lbl">Tower pictures</p>
          <div class="rg-seg" role="radiogroup" aria-label="Tower pictures">
            <button type="button" role="radio" aria-checked={s.towers === 'baked'} class={s.towers === 'baked' ? 'is-on' : ''} onClick={() => setSettings({ towers: 'baked' })}>Baked</button>
            <button type="button" role="radio" aria-checked={s.towers === 'device'} class={s.towers === 'device' ? 'is-on' : ''} onClick={() => setSettings({ towers: 'device' })}>Made on this device (trial: the Gunner)</button>
          </div>
          <p class="rg-fine rg-set-note">{settingNote(s.towers, liveOff.value)}</p>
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
  if (l.unspecialized > 0) out.push(`${l.unspecialized} tower${l.unspecialized === 1 ? '' : 's'} never took a form. From level ${RULES.keystoneLevel} a form (3 points: tap the tower, then Skills) changes how a tower fights.`);
  if (l.points >= 3) out.push(`${l.points} skill points were never spent. A gold tab on a tower shows its points; Next on the tower's card goes to the next one.`);
  if (out.length < 2 && l.gold >= 500) out.push(`${big(l.gold)} gold was left. Tap the gold at the top to train every tower at once.`);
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
      <GoldSheet />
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
