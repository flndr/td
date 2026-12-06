// Bottom dock: the build tray (always there, so the board never resizes) with the tower panel sliding
// up over the board when a tower is selected, and the result toast above them.
import { CanvasIcon } from './CanvasIcon';
import { towerOrder } from './data';
import { familyOf } from './abilityData';
import { BuildTray, ResultToast, TowerPanel, type TileState, type TrayTileProps } from './ages';
import {
  act, afford, armed, buyMul, costs, fresh, lockedFocus, selected, sheet, toast, unlocked,
} from './store';
import type { TowerId } from '../types';

function Tray() {
  const a = armed.value;
  const lf = lockedFocus.value;
  const tiles: TrayTileProps[] = towerOrder.map((t: TowerId) => {
    const state: TileState = !unlocked.value[t] ? 'locked' : a === t ? 'armed' : fresh.value[t] ? 'new' : afford.value[t] ? 'available' : 'poor';
    return {
      family: familyOf(t), state, price: costs.value[t],
      icon: <CanvasIcon kind="tower" type={t} size={26} />,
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
      <BuildTray tiles={tiles} focus={focus} onCancel={() => act().disarm()} />
    </div>
  );
}

function Panel() {
  const s = selected.value;
  if (!s) return null;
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
        onClose={() => act().closePanel()}
        onTierInfo={(id) => act().openRef({ family: s.type, tierId: id })}
        onChangeLast={() => act().changePick()}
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

export function Dock() {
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
