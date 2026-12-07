// What lies over the board: the message line at the top (with the boss's health while one lives), the points
// counter, the pause card (over the stage); the quick-buy sheet, the tower screens, settings and the result card
// (over everything but the HUD for the sheet; over everything for the rest).
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { IcCheck, IcPause, IcSound, IcStar, big, clock, short, wname } from './common';
import { boardView } from './board';
import { setUserPause } from './hud';
import { OfferView } from './offer';
import { ScreensOverlay } from './screens';
import {
  bump, choosingHolds, closeQuick, done, hintOnce, markSpent, newRun, openQuick, quick, records, result, rev, run, say, screensOpen,
  selectTower, selected, settings, settingsOpen, setSettings, toTitle, toasts, userPaused,
} from './store';
import { suggest } from './suggest';
import { buy as modelBuy, offer, sheet, statDef } from '../model';
import type { NodeId, TowerBuild } from '../contract';
import type { TowerView } from '../sim';
import { isKeystone } from './screens';
import { muted, setMuted, ui } from './sound';
import { pathNameOf } from './common';

/* ---------------------------------------------------------------- a guard against the ghost click */

/** A sheet or card that appears under a finger must not take the click of the touch that opened it. Its buttons
 *  act only after a press that BEGAN on it (pointerdown inside); keyboard clicks (detail 0) always act. No timer:
 *  a deliberate tap is never swallowed. */
function useOwnTaps(): { arm: () => void; ok: (e: MouseEvent) => boolean } {
  const armed = useRef(false);
  return { arm: () => { armed.current = true; }, ok: (e) => armed.current || e.detail === 0 };
}

/* ---------------------------------------------------------------- over the stage */

let cycle = 0;
/** The star with the points to spend, top right. It keeps its place and size (no shrinking under a thumb);
 *  tapping it shows the next tower with points. */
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
      const sel = selected.value;
      const i = withPts.findIndex((t) => t.id === sel);
      cycle = i >= 0 ? (i + 1) % n : cycle % n;
      selectTower(withPts[cycle].id);
      cycle++;
    }}>
      <IcStar size={16} /><b class="rg-num">{pts}</b><span>{pts === 1 ? 'point' : 'points'}</span>
    </button>
  );
}

/** The champion or boss on the lane, for the bar in the message line: the renderer's own query (`boss()` on the
 *  board view: the boss, else the strongest champion, with its name); with a renderer that lacks it, the same is
 *  read from the fight's enemies. */
interface BossNow { name: string; health: number; max: number; boss: boolean }
type BossQuery = () => { name: string; rank: 'boss' | 'champion'; health: number; max: number; shield?: number; maxShield?: number } | null;
function bossNow(): BossNow | null {
  const q = (boardView as unknown as { boss?: BossQuery } | null)?.boss;
  if (typeof q === 'function') {
    const b = q.call(boardView);
    return b ? { name: b.name, health: b.health + (b.shield ?? 0), max: b.max + (b.maxShield ?? 0), boss: b.rank === 'boss' } : null;
  }
  const f = run?.fight;
  if (!f) return null;
  let best: { hp: number; max: number; boss: boolean } | null = null;
  for (const e of f.enemies) {
    if (!e.alive || (e.rank !== 'boss' && e.rank !== 'champion')) continue;
    const boss = e.rank === 'boss';
    if (!best || (boss && !best.boss) || (boss === best.boss && e.hp > best.hp)) best = { hp: e.hp + e.shield, max: e.maxHp + e.maxShield, boss };
  }
  return best ? { name: best.boss ? 'Boss' : 'Champion', health: best.hp, max: best.max, boss: best.boss } : null;
}

function BossBar(): JSX.Element | null {
  const b = bossNow();
  if (!b) return null;
  const pct = Math.max(0, Math.min(1, b.health / Math.max(1, b.max)));
  const rank = b.boss ? 'Boss' : 'Champion';
  const named = b.name.toLowerCase() !== rank.toLowerCase();
  return (
    <div class={`rg-boss${b.boss ? ' is-boss' : ''}`} role="status" aria-label={`${rank} ${named ? b.name : ''}: ${Math.round(pct * 100)}% health`}>
      <span class="rg-boss-name"><b>{b.name}</b>{named && <em>{rank}</em>}</span>
      <i class="rg-boss-bar"><i style={{ width: `${pct * 100}%` }} /></i>
      <span class="rg-num">{short(Math.ceil(b.health))}</span>
    </div>
  );
}

/** The one message line, at the top of the board (never over the gate or the lane's end): the newest message, or
 *  while placing, what the chosen weapon does. */
function Messages(): JSX.Element {
  void rev.value;
  const t = toasts.value[0];
  return (
    <div class="rg-msgs" aria-live="polite">
      <BossBar />
      {t ? (
        t.kind === 'level' && t.tower !== undefined && t.tower >= 0
          ? <button key={t.id} type="button" class="rg-toast is-level" onClick={() => selectTower(t.tower!)}>{t.text}</button>
          : <div key={t.id} class={`rg-toast is-${t.kind}`}>{t.text}</div>
      ) : null}
    </div>
  );
}

function Stage(): JSX.Element {
  void rev.value;
  const r = run;
  return (
    <>
      <div class="rg-top">
        <Messages />
        <PointsChip />
      </div>
      {userPaused.value && r && !r.fight.over && !screensOpen.value && (
        <div class="rg-pause" role="dialog" aria-label="Paused">
          <div class="rg-card">
            <h2>Paused</h2>
            <p class="rg-fine">Wave {r.fight.wave} · {clock(r.played)} played</p>
            <button type="button" class="rg-btn rg-gold rg-wide" onClick={() => setUserPause(false)}>Resume</button>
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
  if (!t) { closeQuick(); return null; }
  return <QuickBody key={t.id} t={t} id={qk.node} />;
}

interface Bought { name: string; rank: number; max: number; moved: boolean; n: number }

function QuickBody({ t, id }: { t: TowerView; id: NodeId }): JSX.Element {
  useOpenSound();
  const r = run!;
  const own = useOwnTaps();
  const [bought, setBought] = useState<Bought | null>(null);
  const o = offer(t.build, id);
  const all = chain(t.build, id);
  // after the first tower's first node: one line on why towers grow and what comes next
  const growHint = () => {
    if (r.fight.towers.length !== 1) return;
    hintOnce('grow', `Your ${wname(t.weapon)} levels up by fighting: each level is one more point.`, 'info', undefined, 5);
  };
  const close = () => { closeQuick(); growHint(); };
  const buyN = (n: number) => {
    let got = 0;
    for (let i = 0; i < n; i++) {
      const x = r.fight.buy(t.id, id);
      if (!x.ok) { if (got === 0) done(x); break; }
      got++;
    }
    bump();
    if (!got) return;
    markSpent();
    ui(isKeystone(id) ? 'keystone' : 'buy');
    r.lastBought.set(t.id, id);
    const after = r.fight.tower(t.id);
    const rank = after?.build.ranks[id] ?? 0;
    if (!after || after.pointsFree <= 0) { say(`${o.node.name}: rank ${rank} of ${o.rankMax}`, 'info', -5, 1.8); close(); return; }
    // the sheet stays on this node while it has ranks to buy, then moves to the next suggestion; either way the
    // top of the sheet says what was just bought, and the body is redrawn so the change is seen
    if (offer(after.build, id).can) { setBought({ name: o.node.name, rank, max: o.rankMax, moved: false, n: got }); return; }
    const next = suggest(after.build, id, pathNameOf);
    if (!next) { say(`${o.node.name}: rank ${rank} of ${o.rankMax}`, 'info', -5, 1.8); close(); return; }
    setBought({ name: o.node.name, rank, max: o.rankMax, moved: true, n: got });
    openQuick(t.id, next.node.id);
  };
  const held = choosingHolds();
  return (
    <div class="rg-scrim is-under-hud" onPointerDown={own.arm} onClick={(e) => { if (e.target === e.currentTarget && own.ok(e)) close(); }}>
      <div class="rg-sheet" role="dialog" aria-label={o.node.name}>
        <div class="rg-sheet-body">
          <p class="rg-lbl">{wname(t.weapon)} · Lv {t.level} · <IcStar size={12} /> {t.pointsFree} left
            {held && <span class="rg-held"><IcPause size={12} /> Fight paused</span>}</p>
          {bought && (
            <p key={`${bought.name}-${bought.rank}`} class="rg-bought" role="status">
              <IcCheck size={16} /><span>Bought <b>{bought.name}</b> · rank {bought.rank} of {bought.max}.{bought.moved ? ' Next suggestion:' : ''}</span>
            </p>
          )}
          <div key={`${id}-${t.build.ranks[id] ?? 0}`} class="rg-sheet-node">
            <OfferView b={t.build} id={id} />
            {all.n >= 2 && <ChainView before={t.build} after={all.after} n={all.n} cost={all.cost} rankTo={(t.build.ranks[id] ?? 0) + all.n} rankMax={o.rankMax} />}
          </div>
        </div>
        <div class="rg-sheet-foot">
          <button type="button" class="rg-btn rg-sheet-done" onClick={(e) => { if (own.ok(e)) close(); }}>Done</button>
          <button type="button" class={`rg-btn rg-grow${all.n >= 2 ? '' : ' rg-gold'}`} data-snd="own" aria-disabled={!o.can}
            onClick={(e) => { if (!own.ok(e)) return; if (o.can) buyN(1); else { ui('deny'); say(o.blockers[0] ?? 'Not possible now.', 'bad'); } }}>
            Buy 1 · {o.cost}<IcStar size={14} />
          </button>
          {all.n >= 2 && (
            <button type="button" class="rg-btn rg-gold rg-grow" data-snd="own" onClick={(e) => { if (own.ok(e)) buyN(all.n); }}>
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

function ResultCard(): JSX.Element | null {
  void rev.value;
  const res = result.value;
  if (!res) return null;
  return <ResultBody />;
}

function ResultBody(): JSX.Element {
  const res = result.value!;
  const own = useOwnTaps();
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
          <button type="button" class="rg-btn rg-gold rg-grow" onClick={(e) => { if (own.ok(e)) newRun(); }}>Again</button>
          <button type="button" class="rg-btn rg-grow" onClick={(e) => { if (own.ok(e)) toTitle(); }}>Title</button>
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
