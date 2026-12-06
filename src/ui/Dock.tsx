// Bottom dock: the build tray (always there, so the board never resizes) with the tower panel sliding
// up over the board when a tower is selected, and the result toast above them.
import { useEffect, useRef } from 'preact/hooks';
import { CanvasIcon } from './CanvasIcon';
import { fmt, towerOrder } from './data';
import { familyOf } from './abilityData';
import { BuildTray, ResultToast, TowerPanel, type TileState, type TrayTileProps } from './ages';
import {
  act, afford, armed, buyMul, champ, costs, fresh, lockedFocus, menu, move, over as gameOver, preview, refusal, screen, selected, sheet, toast, unlocked, type FamilyDetails,
} from './store';
import type { TowerId } from '../types';
import * as M from './machines/store';
import { FitBar, Flash, MachineMoveBar, MachinePanel, MachineTray } from './machines/MachineDock';

// Wording from the balance pass (SIM_REPORT, "UI for the wide lesson").
const ARMOUR_HINT = 'Armoured: Brutes and Wardens shrug off weak hits — upgrade damage or bring Bombards';
const HEAL_HINT = 'Menders heal the pack — focus them or burst the crowd';
// The machine game says the same in its own words (levels and the Mortar, not upgrades and Bombards).
const ARMOUR_HINT_M = 'Armoured: Brutes and Wardens shrug off weak hits — level up a hard hitter or bring a Mortar';
function waveHint(): string | null {
  const p = preview.value;
  if (!p || screen.value !== 'run') return null;
  const armour = M.on.value ? ARMOUR_HINT_M : ARMOUR_HINT;
  if (p.armoured && p.healers) return `${armour}. ${HEAL_HINT}.`;
  return p.armoured ? armour : p.healers ? HEAL_HINT : null;
}

function Tray() {
  const a = armed.value;
  const lf = lockedFocus.value;
  const run = screen.value === 'run';
  const tiles: TrayTileProps[] = towerOrder.map((t: TowerId) => {
    const state: TileState = !unlocked.value[t] ? 'locked' : a === t ? 'armed' : fresh.value[t] ? 'new' : afford.value[t] ? 'available' : 'poor';
    return {
      family: familyOf(t), state, price: costs.value[t],
      // Not on the title: tray icons would fetch every family's atlas ahead of the first board.
      icon: run ? <CanvasIcon kind="tower" type={t} size={22} /> : null,
      onPointerDown: (e: PointerEvent) => act().trayDown(t, e),
      onClick: () => { /* keyboard activation only: taps go through pointerdown */ },
    };
  });
  const focus = a ? { family: familyOf(a), locked: false } : lf ? { family: familyOf(lf), locked: true } : null;
  return (
    <div class="tray2" onClickCapture={(e) => {
      // Keyboard (Enter / Space) gives a click with detail 0; map it to the tile's family.
      if ((e as MouseEvent).detail !== 0) return;
      const i = [...(e.currentTarget as HTMLElement).querySelectorAll('.ag-tile-b')].indexOf((e.target as Element).closest('.ag-tile-b') as Element);
      if (i >= 0) act().trayKey(towerOrder[i]);
    }}>
      <BuildTray tiles={tiles} focus={focus} onCancel={() => act().disarm()} hint={waveHint()} alert={refusal.value?.text ?? null} />
    </div>
  );
}

function Details({ d }: { d: FamilyDetails }) {
  return (
    <div class="fam-details">
      {d.lines.map((l, i) => <span key={i} class={'fam-line' + (l.tone ? ' ' + l.tone : '')}>{l.text}</span>)}
      {d.champion && (
        <div class="fam-champ">
          <span class="fam-champ-t">
            <span class="ag-lbl">CHAMPION</span>
            <b>{d.champion.current ?? 'none chosen'}</b>
          </span>
          <button class="ag-btn ag-btn-ghost fam-champ-b" onClick={() => act().championStart()}>
            {d.champion.current ? 'Change champion' : 'Make champion'}
          </button>
        </div>
      )}
    </div>
  );
}

// "Make champion": the panel steps aside so the whole board can be tapped; this bar explains and confirms.
function ChampBar() {
  const c = champ.value;
  if (!c) return null;
  return (
    <div class="champ-bar" role="status">
      <span class="champ-txt">
        {c.targetId
          ? <>Make <b>{c.targetName}</b> the champion of {c.rallyName}?</>
          : <>Tap a tower inside the {c.rallyName}'s range to make it its champion.{c.refused && <span class="champ-no"> {c.refused}</span>}</>}
      </span>
      <span class="champ-btns">
        <button class="ag-btn ag-later champ-cancel" onClick={() => act().championCancel()}>Cancel</button>
        {c.targetId > 0 && <button class="ag-btn ag-primary champ-ok" onClick={() => act().championConfirm()}>Confirm</button>}
      </span>
    </div>
  );
}

// MOVE: the panel steps aside; this bar explains, shows the prices and cancels. The confirm chip sits on the board.
function MoveBar() {
  const m = move.value;
  if (!m) return null;
  const swap = m.swapMax > 0 ? (m.swapMin === m.swapMax ? fmt(m.swapMin) : `${fmt(m.swapMin)}–${fmt(m.swapMax)}`) : null;
  return (
    <div class="champ-bar move-bar" role="status">
      <span class="champ-txt">
        Tap a free tile to move <b>{m.name}</b> there (cost {fmt(m.moveCost)}){swap ? <>, or another tower to swap places (cost {swap})</> : null}.
      </span>
      <span class="champ-btns">
        <button class="ag-btn ag-later champ-cancel move-cancel" onClick={() => act().moveCancel()}>Cancel</button>
      </span>
    </div>
  );
}

function Panel() {
  const s = selected.value;
  if (move.value) return <MoveBar />;
  if (!s) return null;
  if (champ.value) return <ChampBar />;
  const v = s.view;
  const tower = { ...v, portrait: <CanvasIcon kind="tower" type={s.type} size={44} tier={v.age} /> };
  return (
    <div class="panel-wrap" key={s.id}>
      <TowerPanel
        tower={tower}
        buyMul={buyMul.value}
        onBuyMul={(m) => act().setMul(m)}
        onUpgrade={(k) => act().upgrade(k)}
        onAdvance={() => act().advance()}
        onAdvanceChoose={() => act().advanceChoose()}
        onOpenPick={() => act().openPick()}
        onMode={(m) => act().setMode(m)}
        onSell={() => act().sell()}
        onMove={() => act().moveStart()}
        onClose={() => act().closePanel()}
        onTierInfo={(id) => act().openRef({ family: s.type, tierId: id })}
        onChangeLast={() => act().changePick()}
        details={s.family ? <Details d={s.family} /> : undefined}
      />
    </div>
  );
}

function Toast() {
  const t = toast.value;
  if (!t || sheet.value) return null;
  return (
    <div class="toast-wrap" key={t.key}>
      <ResultToast family={familyOf(t.type)} age={t.age} tierId={t.tierId} canChange={t.canChange}
        onChange={() => act().changePick(t.towerId)}
        onChoose={t.tierId ? undefined : () => act().openPick(t.towerId)}
        onDismiss={() => act().dismissToast()} />
      {t.planned && t.tierId && <span class="toast-plan">From your plan</span>}
    </div>
  );
}

/** The machine game's dock: one Machine in the tray; over the board its panel, the result line, the bars. */
function MachineDock() {
  const bar = !!move.value || !!M.fit.value;
  // Whatever stands over the board from the bottom (panel, fit bar) keeps its machine in view above it, also
  // when it changes its height later (a second mastery, a note, a longer bar): the shell places the board again.
  const over = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = over.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let raf = 0;
    const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => M.act().respot()); });
    ro.observe(el);
    return () => { ro.disconnect(); cancelAnimationFrame(raf); };
  }, []);
  return (
    <footer class="dock mdock">
      {/* The wave hint speaks only to the bare board: while a sheet, the fit mode, a move, a machine's panel or
          page, the age banner, the pause menu or the result card is up, it would sit on (or under) what the player is reading, so it waits. */}
      <MachineTray hint={bar || M.sheet.value || M.sel.value || M.page.value || M.ageBanner.value || menu.value || gameOver.value ? null : waveHint()} />
      <div ref={over} class={'dock-over' + (M.sel.value || bar ? ' with-panel' : '')}>
        {!M.sheet.value && <Flash />}
        {move.value ? <MachineMoveBar /> : M.fit.value ? <FitBar /> : <MachinePanel />}
      </div>
    </footer>
  );
}

export function Dock() {
  if (M.on.value) return <MachineDock />;
  return (
    <footer class="dock">
      <Tray />
      <div class={'dock-over' + (selected.value ? ' with-panel' : '')}>
        <Toast />
        <Panel />
      </div>
    </footer>
  );
}
