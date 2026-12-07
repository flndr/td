// The dock under the board: the tray (next wave, the six weapons) or, with a tower selected, its panel.
import type { JSX } from 'preact';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { WEAPON_IDS, type WeaponId } from '../contract';
import type { TargetMode, TowerView } from '../sim';
import { RULES } from '../data';
import { Portrait } from '../ui/portrait';
import { confirmGhost } from './board';
import { IcCoin, IcCross, IcMove, IcNext, IcStar, IcTarget, IcTree, big, gold, pathNameOf, short, wname } from './common';
import { openScreens } from './screens';
import {
  boardFull, bump, done, ghostTile, mode, moveCommand, moveQuote, quick, rev, run, say, selected,
} from './store';
import { suggest } from './suggest';

export function Dock(): JSX.Element | null {
  void rev.value;
  const r = run;
  if (!r) return null;
  const sel = selected.value;
  const t = sel !== null ? r.fight.tower(sel) : null;
  if (mode.value.kind === 'move') return <div class="rg-dock"><MoveBar /></div>;
  if (t) return <div class="rg-dock"><TowerPanel t={t} /></div>;
  return <div class="rg-dock"><Tray /></div>;
}

/* ---------------------------------------------------------------- the tray */

const MODE_NAME: Record<string, string> = { first: 'First', last: 'Last', strong: 'Strong', near: 'Near', thickest: 'Crowd' };

function Tray(): JSX.Element {
  void rev.value;
  const r = run!;
  const f = r.fight;
  const m = mode.value;
  const q = f.placeQuote();
  return (
    <>
      {m.kind === 'place' ? <PlaceBar weapon={m.weapon} /> : <WaveBar />}
      <div class="rg-tray" role="toolbar" aria-label="Place a tower">
        {WEAPON_IDS.map((w) => {
          const on = m.kind === 'place' && m.weapon === w;
          return (
            <button key={w} type="button" class={`rg-wpn${on ? ' is-on' : ''}${q.afford ? '' : ' is-poor'}`} aria-pressed={on}
              aria-label={`${wname(w)}, ${q.cost} gold`}
              onClick={() => {
                if (on) { mode.value = { kind: 'none' }; ghostTile.value = null; }
                else { mode.value = { kind: 'place', weapon: w }; selected.value = null; if (!q.ok || !q.afford) say(q.reason, 'bad'); }
                bump();
              }}>
              <Portrait weapon={w} spec={null} secondary={null} class="rg-wpn-pic" label={wname(w)} />
              <span class="rg-wpn-n">{wname(w)}</span>
              <span class="rg-wpn-c rg-num">{q.ok ? gold(q.cost) : 'Full'}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

function WaveBar(): JSX.Element {
  void rev.value;
  const f = run!.fight;
  const p = f.nextWave();
  if (!f.started) {
    // the first tower placed sends wave 1 (board.tsx confirmGhost)
    return (
      <div class="rg-bar">
        <p class="rg-bar-t">You have <b>{gold(f.gold)} gold</b>. Tap a weapon, then a tile beside the lane: wave 1 comes when your first tower stands.</p>
      </div>
    );
  }
  const cb = f.callBonus;
  const groups = p.groups.slice(0, 3).map((g) => `${g.count} ${g.kind}`).join(' · ');
  return (
    <div class={`rg-bar is-${p.kind}`}>
      <div class="rg-bar-t">
        <b>Next: wave {p.wave}{p.kind !== 'normal' ? ` · ${p.kind}` : ''}{Number.isFinite(f.nextWaveIn) ? ` · ${Math.ceil(f.nextWaveIn)}s` : ''}</b>
        <span>{groups}</span>
      </div>
      <button type="button" class="rg-btn rg-bar-go" aria-disabled={!cb.ok}
        aria-label={cb.ok ? `Call wave ${p.wave} now for ${Math.floor(cb.gold)} gold` : 'Call now: not possible yet'}
        onClick={() => { done(f.callWave()); }}>
        <span class="rg-2l"><b>Call now</b><em>{cb.ok ? `+${Math.floor(cb.gold)} gold` : 'not yet'}</em></span>
      </button>
    </div>
  );
}

function PlaceBar({ weapon }: { weapon: WeaponId }): JSX.Element {
  void rev.value;
  const f = run!.fight;
  const g = ghostTile.value;
  const q = f.placeQuote();
  let line: string;
  let ok = false;
  if (!q.ok || !q.afford) line = q.reason;
  else if (!g) line = 'Tap a tile beside the lane.';
  else if (!f.buildable(g.c, g.r)) line = 'Not on the lane or the scenery.';
  else if (f.towerAt(g.c, g.r)) line = 'A tower already stands there.';
  else { ok = true; line = 'Tap the tile again, or Place.'; }
  return (
    <div class="rg-bar is-place">
      <div class="rg-bar-t"><b>{wname(weapon)} · {gold(q.cost)} gold</b><span class={ok ? '' : 'is-bad'}>{line}</span></div>
      <button type="button" class="rg-btn rg-gold rg-bar-go" aria-disabled={!ok} onClick={() => { if (ok) confirmGhost(); else say(line, 'bad'); }}>Place</button>
      <button type="button" class="rg-btn rg-bar-x" onClick={() => { mode.value = { kind: 'none' }; ghostTile.value = null; bump(); }}>Done</button>
    </div>
  );
}

function MoveBar(): JSX.Element {
  void rev.value;
  const r = run!;
  const m = mode.value;
  const f = r.fight;
  const id = m.kind === 'move' ? m.tower : -1;
  const t = f.tower(id);
  const g = ghostTile.value;
  const q = t && g ? moveQuote(f, id, g.c, g.r) : null;
  const ok = !!q && q.ok && q.afford;
  const line = !t ? 'The tower is gone.' : !g ? 'Tap the tile to move it to.' : q ? (ok ? `Moving costs ${q.cost} gold. Tap again, or Move.` : q.reason) : '';
  const cancel = () => { mode.value = { kind: 'none' }; ghostTile.value = null; if (t) selected.value = id; bump(); };
  return (
    <div class="rg-bar is-place">
      <div class="rg-bar-t"><b>Move {t ? wname(t.weapon) : ''}</b><span class={ok || !g ? '' : 'is-bad'}>{line}</span></div>
      <button type="button" class="rg-btn rg-gold rg-bar-go" aria-disabled={!ok} onClick={() => { if (ok) confirmGhost(); else say(line, 'bad'); }}>Move</button>
      <button type="button" class="rg-btn rg-bar-x" onClick={cancel}>Cancel</button>
    </div>
  );
}

/* ---------------------------------------------------------------- the tower panel */

function TowerPanel({ t }: { t: TowerView }): JSX.Element {
  void rev.value;
  const r = run!;
  const f = r.fight;
  const s = t.sheet;
  const [sellArm, setSellArm] = useState<{ id: number; until: number } | null>(null);
  const byId = new Map(s.lines.map((l) => [l.id, l]));
  const top = t.level >= RULES.levelCap;
  const full = boardFull(f);
  const xpPct = t.xpNext > 0 ? Math.min(100, (t.xp / t.xpNext) * 100) : 100;
  const q1 = f.trainQuote(t.id, 1);
  const qm = f.trainQuote(t.id, 'max');
  const modes = f.modes(t.id);
  const sug = t.pointsFree > 0 ? suggest(t.build, r.lastBought.get(t.id), pathNameOf) : null;
  const sell = f.sellValue(t.id);
  const armed = sellArm && sellArm.id === t.id && sellArm.until > performance.now();
  const canMove = moveCommand(f) !== null;
  const moveFee = canMove ? moveQuote(f, t.id, t.c, t.r)?.cost ?? null : null;
  const sub = [s.spec ? s.spec.keystoneName : null, t.build.secondary ? `+ ${wname(t.build.secondary)}` : null, s.synergy?.name ?? null].filter(Boolean).join(' · ');
  const nextMode = (): TargetMode => modes[(modes.indexOf(t.targeting) + 1) % modes.length] ?? 'first';
  const num = (id: string) => byId.get(id);
  const dps = num('dps');
  return (
    <section class="rg-panel" aria-label={`${wname(t.weapon)} tower`}>
      <div class="rg-p-head">
        <Portrait weapon={t.weapon} spec={s.spec?.id ?? null} secondary={t.build.secondary} class="rg-p-pic" label={wname(t.weapon)} />
        <div class="rg-p-name">
          <b>{wname(t.weapon)}</b>
          <span>{sub || 'Not specialized'}</span>
          <em class="rg-p-nums rg-num">DPS <b>{dps ? big(dps.value) : '—'}</b> · {num('damage')?.text ?? '—'} dmg · {num('rate')?.text ?? '—'} · range {num('range')?.text ?? '—'}</em>
        </div>
        <div class="rg-p-lv" aria-label={top ? `Level ${t.level}, the highest` : `Level ${t.level}, ${Math.floor(t.xp)} of ${t.xpNext} experience`}>
          <span>Lv <b class="rg-num">{t.level}</b></span>
          <i class={`rg-xp${top ? ' is-top' : ''}`}><i style={{ width: `${xpPct}%` }} /></i>
          {top && <em class="rg-p-top">highest</em>}
        </div>
        <button type="button" class="rg-icon" aria-label="Close" onClick={() => { selected.value = null; bump(); }}><IcCross /></button>
      </div>
      <div class="rg-p-stats">
        {(['dps', 'damage', 'rate', 'range'] as const).map((id) => {
          const l = byId.get(id);
          return <span key={id}><em>{id === 'dps' ? 'DPS' : l?.label ?? id}</em><b class="rg-num">{id === 'dps' && l ? big(l.value) : l?.text ?? '—'}</b></span>;
        })}
      </div>
      <ScrollRow>
        {t.pointsFree > 0 ? (
          <button type="button" class="rg-btn rg-gold rg-p-pts" onClick={() => openScreens(t.id, 'trees')}>
            <IcStar size={18} /><span>{t.pointsFree} {t.pointsFree === 1 ? 'point' : 'points'}<span class="rg-p-long"> to spend</span></span>
          </button>
        ) : (
          <button type="button" class="rg-btn rg-cyan rg-p-pts" onClick={() => openScreens(t.id, 'tower')}>
            <IcTree /><span>Build</span><IcNext />
          </button>
        )}
        {sug && (
          <button type="button" class="rg-btn rg-p-sug" onClick={() => { quick.value = { tower: t.id, node: sug.node.id }; bump(); }}>
            <span class="rg-2l"><em>{sug.why === 'repeat' ? 'Again' : sug.pathName ? `Next in ${sug.pathName}` : 'Next'}</em><b>{sug.node.name}</b></span><IcNext />
          </button>
        )}
        <i class="rg-p-br" aria-hidden="true" />
        <button type="button" class="rg-btn rg-act" aria-label={`Targeting: ${MODE_NAME[t.targeting] ?? t.targeting}. Tap to change.`}
          onClick={() => { done(f.setTargeting(t.id, nextMode())); }}>
          <IcTarget size={16} /><span class="rg-2l"><em>Target</em><b>{MODE_NAME[t.targeting] ?? t.targeting}</b></span>
        </button>
        {top ? (
          <button type="button" class="rg-btn rg-act rg-act-wide" aria-disabled="true" onClick={() => say(q1.reason, 'info')}>
            <span class="rg-2l"><em>Train</em><b>Highest level</b></span>
          </button>
        ) : (
          <>
            <button type="button" class={`rg-btn rg-act rg-act-train${full && q1.afford ? ' rg-gold' : ''}`} aria-disabled={!q1.afford}
              aria-label={`Train to level ${t.level + 1} for ${q1.cost} gold: one more point`} onClick={() => { done(f.train(t.id, 1)); }}>
              <span class="rg-2l"><em>Train → Lv {t.level + 1}</em><b>{q1.cost ? <><IcCoin size={12} />{short(q1.cost)} · +1★</> : '—'}</b></span>
            </button>
            <button type="button" class="rg-btn rg-act" aria-disabled={qm.levels < 2}
              onClick={() => { if (qm.levels < 2) { say(qm.levels === 1 ? 'Gold for one level only: use Train +1.' : qm.reason, 'bad'); return; } done(f.train(t.id, 'max')); }}>
              <span class="rg-2l"><em>Train max</em><b>{qm.levels >= 2 ? <>+{qm.levels}★ · <IcCoin size={12} />{short(qm.cost)}</> : '—'}</b></span>
            </button>
          </>
        )}
        {canMove && (
          <button type="button" class="rg-btn rg-act" onClick={() => { mode.value = { kind: 'move', tower: t.id }; ghostTile.value = null; bump(); }}>
            <IcMove size={16} /><span class="rg-2l"><em>Move</em><b>{moveFee !== null ? <><IcCoin size={12} />{short(moveFee)}</> : ''}</b></span>
          </button>
        )}
        <button type="button" class={`rg-btn rg-act${armed ? ' is-armed' : ''}`}
          onClick={() => {
            if (!armed) { setSellArm({ id: t.id, until: performance.now() + 3000 }); return; }
            const x = f.sell(t.id);
            if (done(x) && x.ok) { say(`Sold for ${x.refund} gold`, 'info'); selected.value = null; r.lastBought.delete(t.id); }
            setSellArm(null);
          }}>
          <span class="rg-2l"><em>{armed ? 'Sure? Sell' : 'Sell'}</em><b>+<IcCoin size={12} />{short(sell)}</b></span>
        </button>
      </ScrollRow>
    </section>
  );
}

/** The action row. On short screens it scrolls sideways inside itself; a fade and a chevron mark each side
 *  that has more (shape, not colour alone). */
function ScrollRow({ children }: { children: ComponentChildren }): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ l: false, r: false });
  const read = () => {
    const el = ref.current;
    if (!el) return;
    const l = el.scrollLeft > 2, r = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setEdge((e) => (e.l === l && e.r === r ? e : { l, r }));
  };
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.addEventListener('scroll', read, { passive: true });
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => { el.removeEventListener('scroll', read); ro.disconnect(); };
  }, []);
  useEffect(read);
  return (
    <div class={`rg-p-wrap${edge.l ? ' more-l' : ''}${edge.r ? ' more-r' : ''}`}>
      <div class="rg-p-row" ref={ref}>{children}</div>
      <span class="rg-p-more is-l" aria-hidden="true"><IcNext size={18} /></span>
      <span class="rg-p-more is-r" aria-hidden="true"><IcNext size={18} /></span>
    </div>
  );
}
