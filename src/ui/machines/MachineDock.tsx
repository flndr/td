// Machine mode: the dock. The tray offers one thing, the Machine, with its price (it rises with every machine
// on the board), the build new machines follow, and "Level all". Over the board, from the bottom: the compact
// machine panel (what a thumb needs in a fight: level up, the next node, the headline figures, each weapon's
// targeting; it opens the tree, the character page and the builds), the result line, and the bars for moving
// a machine and fitting an item.
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { fmt } from '../num';
import * as S from '../store';
import * as M from './store';
import { MAX_MACHINES, MACHINE_PRICE_GROWTH } from '../../config';
import type { TargetMode } from '../../types';
import { Gold, ItemMark, Lane, MachinePortrait, useConfirm } from './parts';
import { laneTitle } from './logic';
import { MASTERY_RULES } from '../../mastery/data/rules';

const MODE: Record<TargetMode, string> = { first: 'First', strong: 'Strong', last: 'Last', thickest: 'Thickest' };
const MULS: { id: M.LevelMul; label: string }[] = [{ id: 1, label: 'x1' }, { id: 5, label: 'x5' }, { id: 10, label: 'x10' }, { id: 0, label: 'Max' }];
const ordinal = (n: number): string => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th');
const pct = Math.round((MACHINE_PRICE_GROWTH - 1) * 100);
const PER_LEVEL = MASTERY_RULES.perLevel.damagePct;
/** What a mastery installs, in a word (on the install choices of a bare machine). */
const KIND: Record<M.InstallKind, { tag: string; say: string }> = {
  weapon: { tag: 'weapon', say: 'a weapon' },
  control: { tag: 'slows · light weapon', say: 'slows the crowd, a light weapon' },
  support: { tag: 'support · no weapon', say: 'support, no weapon of its own' },
  earner: { tag: 'earns gold · no weapon', say: 'earns gold, no weapon of its own' },
};

/** A button that repeats while it is held (Level all: one round of levels after another, no tap for each). The
 *  first round is the tap's own; `took()` tells the click that follows a hold that the hold did the work. */
function useHold(run: () => void): { down: () => void; up: () => void; took: () => boolean } {
  const t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const fired = useRef(false);
  const fn = useRef(run);
  fn.current = run;
  const up = (): void => { clearTimeout(t.current); t.current = undefined; };
  useEffect(() => up, []);
  return {
    down: () => {
      up();
      fired.current = false;
      const tick = (): void => { fired.current = true; fn.current(); t.current = setTimeout(tick, 260); };
      t.current = setTimeout(tick, 480);
    },
    up,
    took: () => { const f = fired.current; fired.current = false; return f; },
  };
}

// ---------- tray ----------
export function MachineTray({ hint }: { hint: string | null }): JSX.Element {
  const t = M.tray.value;
  const a = M.armed.value;
  const alert = S.refusal.value?.text ?? null;
  const state = a ? 'armed' : t.full ? 'full' : t.afford ? 'available' : 'poor';
  const r = t.round;
  // what the info line says now: very short screens show it only when it has something to say (machines.css)
  const says = alert ? 'alert' : a ? 'armed' : hint ? 'hint' : t.machines === 0 ? 'start' : 'idle';
  const hold = useHold(() => M.act().levelAll());
  return (
    <div class={'mtr-tray says-' + says + (a ? ' is-armed' : '')}>
      <div class="mtr-info">
        {alert ? <span class="mtr-txt alert" role="alert">{alert}</span> : a ? (
          <>
            <span class="mtr-txt"><b>MACHINE</b> Tap or drag onto a free tile. The {ordinal(t.machines + 1)} costs {fmt(t.cost)}; each one makes the next {pct}% dearer.</span>
            <button class="ag-btn mtr-cancel" onClick={() => M.act().disarm()}>CANCEL</button>
          </>
        ) : hint ? <span class="mtr-txt hint" role="status">{hint}</span>
          : <span class="mtr-txt mut">{t.machines === 0
            ? (t.starter ? `Tap Machine, then a tile. New machines follow the starter build, ${t.defaultName}, until you choose another.` : 'Tap Machine, then a tile. Each machine on the board makes the next one dearer.')
            : `${t.machines} of ${MAX_MACHINES} machines on the board. The next costs ${fmt(t.cost)}: ${pct}% more for each one standing.`}</span>}
      </div>
      <div class="mtr-row">
        <button class={'mtr-tile ' + state} aria-pressed={a}
          aria-label={`Machine, costs ${fmt(t.cost)} gold, ${t.machines} on the board${a ? ', armed' : ''}${state === 'poor' ? ', not enough gold' : ''}${t.full ? ', the board is full' : ''}`}
          onPointerDown={(e) => M.act().trayDown(e as unknown as PointerEvent)}
          onClick={(e) => { if ((e as MouseEvent).detail === 0) M.act().trayKey(); }}>
          <MachinePortrait frame={frameNow()} lanes={t.defaultLanes} size={40} />
          <span class="mtr-tile-t">
            <span class="mtr-tile-n">MACHINE</span>
            <span class="mtr-tile-p">{t.full ? <span class="mut">board full</span> : <Gold v={t.cost} poor={!t.afford} />}<span class="mtr-tile-c">{t.machines} on the board</span></span>
          </span>
        </button>
        {/* Very short screens: while the Machine is armed, how to place it and CANCEL stand here, in the row. */}
        {a && (
          <span class="mtr-arm">
            <span class="mtr-arm-t">Tap a free tile, or drag it there. The {ordinal(t.machines + 1)} costs {fmt(t.cost)}.</span>
            <button class="ag-btn mtr-cancel" onClick={() => M.act().disarm()}>CANCEL</button>
          </span>
        )}
        <button class="mtr-build" aria-label={t.defaultName ? `New machines follow the ${t.starter ? 'starter ' : ''}build ${t.defaultName}${t.starter ? ' until you choose another' : ''}. Tap to change` : 'New machines are placed empty. Tap to choose a build'}
          onClick={() => M.act().openDefaultBuild()}>
          <span class="ag-lbl">NEW MACHINES</span>
          <span class="mtr-build-n">{t.defaultName || 'Empty'}</span>
          <span class="mtr-build-l">{t.defaultLanes.length ? t.defaultLanes.map((l) => <Lane key={l} id={l} size={13} />) : <span class="mut">no build</span>}<span class={'mtr-build-c' + (t.starter ? ' starter' : '')}>{t.starter ? 'starter' : 'change'}</span></span>
        </button>
        <button class={'mtr-all' + (r.buys > 0 ? '' : ' poor')} disabled={r.machines === 0}
          aria-label={r.buys > 0 ? `Level all: ${r.buys} ${r.buys === 1 ? 'machine gains' : 'machines gain'} a level for ${fmt(r.cost)} gold, builds are followed. Hold to repeat` : 'Level all: not enough gold for any machine'}
          onPointerDown={hold.down} onPointerUp={hold.up} onPointerLeave={hold.up} onPointerCancel={hold.up} onContextMenu={(e) => e.preventDefault()}
          onClick={() => { if (hold.took()) return; M.act().levelAll(); }}>
          <span class="mtr-all-n">LEVEL ALL</span>
          {r.buys > 0 ? <span class="mtr-all-p"><b>{r.buys} {r.buys === 1 ? 'machine' : 'machines'} +1</b><Gold v={r.cost} /></span>
            : <span class="mtr-all-p mut">{r.machines === 0 ? 'no machines' : 'need gold'}</span>}
        </button>
      </div>
    </div>
  );
}
/** The frame machines wear now: the world age counted from the clock's first age. */
const frameNow = (): number => Math.max(0, S.worldAge.value - S.clock.value.firstAge);

// ---------- the compact machine panel ----------
function LevelButton({ v }: { v: M.PanelView }): JSX.Element {
  const lv = v.lv;
  const poor = lv.levels === 0;
  const n = Math.max(1, lv.levels);
  return (
    <div class="mp-lv">
      <button class={'mp-lvb' + (poor ? ' poor' : '')}
        aria-label={poor ? `Level up costs ${fmt(lv.cost)} gold, need ${fmt(lv.shortBy)} more` : `Level up ${n === 1 ? '' : n + ' levels '}to level ${lv.toLevel} for ${fmt(lv.cost)} gold: ${lv.gives}${lv.then ? ', ' + lv.then : ''}`}
        onClick={() => M.act().levelUp()}>
        <span class="mp-lvb-top">
          <span class="mp-lvb-t">LEVEL UP{n > 1 ? ` ×${n}` : ''}<span class="mp-lvb-to"> → {lv.toLevel}</span></span>
          <span class="mp-lvb-p">{poor ? <>Need <Gold v={lv.shortBy} poor /> more</> : <>{lv.fullCost > lv.cost && <s class="mp-was">{fmt(lv.fullCost)}</s>}<Gold v={lv.cost} /></>}</span>
        </span>
        <span class="mp-lvb-sub"><b class={lv.points > 0 ? 'pt' : 'od'}>{lv.gives}</b> · +{Math.round((Math.pow(1 + PER_LEVEL / 100, n) - 1) * 100)}% damage{lv.then ? <> · {lv.then}</> : null}</span>
      </button>
      <button class="mp-mul" aria-label={`Levels per tap: ${MULS.find((m) => m.id === M.mul.value)?.label}. Tap to change (x1, x5, x10, Max)`}
        onClick={() => M.act().setMul(MULS[(MULS.findIndex((m) => m.id === M.mul.value) + 1) % MULS.length].id)}>
        <span class="ag-lbl">BUY</span>
        <b>{MULS.find((m) => m.id === M.mul.value)?.label}</b>
        <span class="mp-mul-d" aria-hidden="true">{MULS.map((m) => <i key={m.id} class={M.mul.value === m.id ? 'on' : ''} />)}</span>
      </button>
    </div>
  );
}

function NextRow({ v }: { v: M.PanelView }): JSX.Element | null {
  const n = v.next;
  if (v.modules.length === 0) return null; // a bare machine shows the masteries to install instead
  if (!n) {
    if (v.pointsLeft <= 0) return v.planDone ? <div class="mp-next done">Its build is complete for this age. Levels now add power.</div> : null;
    if (!v.canSpend) return <div class="mp-next done">{v.pointsLeft} spare {v.pointsLeft === 1 ? 'point' : 'points'}: nothing in its lanes can be bought with {v.pointsLeft === 1 ? 'it' : 'them'} now.</div>;
    return (
      <button class="mp-next cta" onClick={() => M.act().openPage('tree')}>
        <span class="mp-next-k"><b>{v.pointsLeft}</b> {v.pointsLeft === 1 ? 'POINT' : 'POINTS'} TO SPEND</span>
        <span class="mp-next-go">Open tree</span>
      </button>
    );
  }
  const saving = n.state === 'saving';
  return (
    <button class={'mp-next' + (saving ? ' saving' : ' buy')} style={{ '--lc': n.colour }} disabled={saving}
      aria-label={saving ? `Saving for ${n.name}: ${n.have} of ${n.cost} points` : `${n.kind === 'plan' ? 'Next in its build' : `Suggested (${n.reason})`}: ${n.name}, ${n.cost} points. ${n.line}`}
      onClick={() => M.act().buyNext()}>
      <span class="mp-next-k">{saving ? 'SAVING FOR' : n.kind === 'plan' ? 'NEXT' : 'SUGGESTED'}<span class="mp-next-pl"> · {n.place}</span></span>
      <span class="mp-next-n">{n.name}</span>
      <span class="mp-next-l">{n.line}</span>
      <span class={'mp-next-c' + (saving ? ' wait' : '')}>{saving ? `${n.have} of ${n.cost}` : n.cost}<small>{saving ? 'points' : n.cost === 1 ? 'point' : 'points'}</small></span>
    </button>
  );
}

function Modules({ v }: { v: M.PanelView }): JSX.Element {
  if (v.modules.length === 0) {
    return (
      <div class="mp-inst" role="group" aria-label="Install its first mastery">
        <span class="ag-lbl">ITS FIRST MASTERY · 1 POINT · {v.installs.length} TO CHOOSE FROM</span>
        <div class="mp-inst-grid">
          {v.installs.map((i) => (
            <button key={i.mastery} class={'mp-inst-b is-' + i.kind} style={{ '--lc': i.colour }} disabled={!i.ok} aria-label={`Install ${i.title}, ${KIND[i.kind].say}: ${i.line}`}
              onClick={() => M.act().install(i.node)}>
              <Lane id={i.mastery} size={22} />
              <span class="mp-inst-t">
                <span class="mp-inst-n"><b>{i.title}</b><i class="mp-inst-k">{KIND[i.kind].tag}</i></span>
                <span class="mp-inst-l">{i.line}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div class="mp-mods">
      {v.modules.map((m) => (
        <div class="mp-mod" key={m.id} style={{ '--lc': m.colour }}>
          <Lane id={m.mastery} size={20} />
          <span class="mp-mod-t">
            <span class="mp-mod-n">{m.title} <b>{m.grade}</b>{m.main && v.modules.length > 1 && <i class="mp-main">main</i>}</span>
            <span class="mp-mod-l">{m.line}</span>
          </span>
          {m.modes.length > 0 && !m.modeNote ? (
            <button class="mp-mode" aria-label={`${m.title} targets ${MODE[m.mode]}. Tap for the next mode`} onClick={() => M.act().cycleModuleMode(m.id)}>
              <span class="ag-lbl">AIM</span><b>{MODE[m.mode]}</b>
            </button>
          ) : <span class="mp-mode note">{m.modeNote}</span>}
        </div>
      ))}
      {v.pair && (
        <div class="mp-pair">
          <span class="mp-pair-n"><b>{v.pair.name}</b>{v.pair.combos.length ? <> · {v.pair.combos.map((c) => c.name).join(', ')}</> : <span class="mut"> · no combination node yet</span>}</span>
          {v.pair.line && <span class="mp-pair-l">{v.pair.line}</span>}
        </div>
      )}
      {v.modes.length > 0 && v.modules.filter((m) => m.modes.length > 0).length > 1 && (
        <div class={'ag-seg mp-all' + (v.modes.length > 3 ? ' m4' : '')} role="group" aria-label="Targeting of all its weapons" style={{ '--rc': '#e8ecff' }}>
          <span class="mp-all-l">ALL</span>
          {v.modes.map((m) => (
            <button key={m} class={'ag-seg-b' + (v.modules.every((x) => !x.modes.length || x.mode === m) ? ' on' : '')} onClick={() => M.act().setMode(m)}>{MODE[m]}</button>
          ))}
        </div>
      )}
    </div>
  );
}

export function MachinePanel(): JSX.Element | null {
  const v = M.sel.value;
  const [asking, live, confirm] = useConfirm();
  // more below in the scrolling part: its bottom edge fades (the tower panel's cue)
  const body = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const check = (): void => { const b = body.current; const m = !!b && b.scrollTop + b.clientHeight < b.scrollHeight - 4; if (m !== more) setMore(m); };
  useEffect(() => {
    check();
    const b = body.current;
    if (!b || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(check);
    ro.observe(b);
    for (const c of Array.from(b.children)) ro.observe(c);
    return () => ro.disconnect();
  }, [v?.id, v?.modules.length, v?.notes.length, !!v?.pair]);
  // another machine, or its first mastery just installed: the scrolling part starts at its top again (its note first)
  useEffect(() => { if (body.current) body.current.scrollTop = 0; }, [v?.id, v?.modules.length]);
  if (!v) return null;
  const freeSlots = v.slots.filter((s) => !s.id).length;
  return (
    <div class="panel-wrap" key={v.id}>
      <section class="mp" aria-label={`${v.name} panel`}>
        <header class="mp-head">
          <MachinePortrait frame={v.frame} lanes={v.lanes} size={48} />
          <span class="mp-id">
            <span class="mp-name">{v.name}</span>
            <span class="mp-sub">{v.sub}</span>
          </span>
          <button class="mp-slots" aria-label={`Items: ${v.slots.length - freeSlots} of ${v.slots.length} slots used${v.fits ? `, ${v.fits} in the stash fit` : ''}. Open the stash`}
            onClick={() => M.act().openStash(v.id)}>
            {v.slots.map((s, i) => <ItemMark key={i} rarity={s.rarity} empty={!s.id} size={17} />)}
            {v.fits > 0 && freeSlots > 0 && <i class="mp-slots-dot" />}
          </button>
          <button class="ag-btn ag-sq" aria-label="Close machine panel" onClick={() => M.act().closePanel()}>
            <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5L15 15M15 5L5 15" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
          </button>
        </header>
        {/* a bare machine has no figures worth a row: the room goes to its choices */}
        <div class="mp-figs" role="group" aria-label="Headline figures" hidden={v.modules.length === 0}>
          {v.headline.map((l) => (
            <span class="mp-fig" key={l.key} title={l.note}><span class="mp-fig-l">{l.label}</span><b>{l.text}</b></span>
          ))}
          {!v.headline.some((l) => /^points/i.test(l.key)) && (
            <span class={'mp-fig pts' + (v.canSpend ? ' has' : '')}><span class="mp-fig-l">Points</span><b>{v.pointsLeft} free</b></span>
          )}
        </div>
        {/* Level up and the next node never scroll away; the weapons, their targeting and the notes scroll
            between them and the actions when the panel has reached its height (short screens). */}
        {v.modules.length > 0 && <LevelButton v={v} />}
        <NextRow v={v} />
        <div ref={body} class={'mp-body sheet-scroll' + (more ? ' more' : '')} onScroll={check}>
          {/* first in the scrolling part, so it is read first and never pushes the actions out of the panel */}
          {v.warn && <p class="mp-warn" role="note">{v.warn}</p>}
          <Modules v={v} />
          {v.notes.map((n, i) => <span class="mp-note" key={i}>{n}</span>)}
        </div>
        <div class="mp-acts">
          <button class={'mp-act tree' + (v.canSpend ? ' has' : '')} onClick={() => M.act().openPage('tree')}>
            <b>TREE</b><small>{v.pointsLeft > 0 ? `${v.pointsLeft} pt${v.pointsLeft === 1 ? '' : 's'}` : 'open'}</small>
          </button>
          <button class="mp-act" onClick={() => M.act().openPage('machine')}><b>SHEET</b><small>stats</small></button>
          <button class={'mp-act' + (v.follow ? ' following' : '')} aria-label={v.follow ? `It follows the build ${v.follow}. Open builds` : 'Follow a build'} onClick={() => M.act().openBuilds()}><b>BUILD</b><small>{v.follow ?? 'follow'}</small></button>
          <button class="mp-act" onClick={() => M.act().copyBuild()}><b>COPY</b><small>build</small></button>
          <button class="mp-act" aria-label={`Move or swap this machine, from ${fmt(v.moveCost)} gold`} onClick={() => M.act().move()}><b>MOVE</b><Gold v={v.moveCost} /></button>
          <button class={'mp-act sell' + (asking ? ' asking' : '') + (live ? '' : ' arming')}
            aria-label={asking ? `Confirm: sell for ${fmt(v.sell)} gold` : `Sell for ${fmt(v.sell)} gold`}
            onClick={() => confirm(() => M.act().sell(), v.sellConfirm)}>
            <b>{asking ? 'CONFIRM' : 'SELL'}</b><Gold v={v.sell} />
          </button>
        </div>
      </section>
    </div>
  );
}

// ---------- bars over the board ----------
/** MOVE: the panel steps aside; this bar explains, shows the prices and cancels. */
export function MachineMoveBar(): JSX.Element | null {
  const m = S.move.value;
  if (!m) return null;
  const swap = m.swapMax > 0 ? (m.swapMin === m.swapMax ? fmt(m.swapMin) : `${fmt(m.swapMin)}–${fmt(m.swapMax)}`) : null;
  return (
    <div class="champ-bar move-bar" role="status">
      <span class="champ-txt">
        Tap a free tile to move <b>{m.name}</b> there (cost {fmt(m.moveCost)}){swap ? <>, or another machine to swap places (cost {swap})</> : null}. Its weapons stand still for 2 s after.
      </span>
      <span class="champ-btns">
        <button class="ag-btn ag-later champ-cancel move-cancel" onClick={() => S.act().moveCancel()}>Cancel</button>
      </span>
    </div>
  );
}

/** Fitting an item in the fight: tap a machine, read what changes for it, confirm. The game stands still. */
export function FitBar(): JSX.Element | null {
  const f = M.fit.value;
  if (!f) return null;
  const t = f.target;
  return (
    <div class={'champ-bar fit-bar ' + (t ? 'has-target' : 'no-target')} role="status" key={f.key}>
      <span class="fit-head">
        <ItemMark rarity={f.item.rarity} size={22} />
        <span class="fit-t"><b>{f.item.name}</b><span class="fit-l">{f.item.line}</span></span>
      </span>
      {!t ? (
        <span class="champ-txt">{f.marks.length ? 'Tap a machine to fit it. Marked machines have a free slot.' : 'No machine has a free slot for it now. It stays in the stash.'}</span>
      ) : (
        <div class="fit-target">
          <span class="fit-on">On <b>{t.name}</b>{!t.ok && <span class="champ-no"> · {t.why}</span>}{t.ok && t.idle && <span class="champ-no"> · does nothing until it runs {f.item.mastery ? laneTitle(f.item.mastery) : 'that mastery'}</span>}</span>
          {t.ok && t.changes.map((c, i) => (
            <span class={'fit-ch ' + c.tone} key={i}><span>{c.label}</span><span class="fit-was">{c.before}</span><b>→ {c.after}</b></span>
          ))}
          {t.ok && t.added.map((a, i) => <span class="fit-add" key={'a' + i}>+ {a}</span>)}
          {t.ok && !t.changes.length && !t.added.length && !t.idle && <span class="fit-add">{f.item.line}</span>}
        </div>
      )}
      <span class="champ-btns">
        <button class="ag-btn ag-later champ-cancel" onClick={() => M.act().fitCancel()}>{t ? 'Keep in stash' : 'Cancel'}</button>
        {t && t.ok && <button class="ag-btn ag-primary champ-ok" onClick={() => M.act().fitConfirm()}>Fit to {t.name}</button>}
      </span>
    </div>
  );
}

/** One short line about what just happened (bought, refunded, levelled), above the panel or the tray. */
export function Flash(): JSX.Element | null {
  const f = M.flash.value;
  if (!f) return null;
  return <div class="mm-flash-wrap"><div class={'mm-flash' + (f.tone ? ' ' + f.tone : '')} key={f.key} role="status">{f.text}</div></div>;
}
