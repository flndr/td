// The tower screens as one component for any host: the game (src/rpg/game/, for the tower the player tapped)
// or the prototype page (app.tsx). Tower page, trees with tabs, secondary mastery selection and synergy
// comparison, with the tree agent's TreeView and NodeSheet. It fills the box it is mounted in (give that box a
// size and position: relative, absolute or fixed) and brings its own styles. State lives per mounted host.
import type { JSX } from 'preact';
import { useEffect, useMemo } from 'preact/hooks';
import type { NodeId, TowerBuild, WeaponId } from '../contract';
import { NodeSheet } from './bridge';
import { UiCtx, createUi, useUi } from './ctx';
import { IcLock } from './icons';
import { Mastery } from './mastery';
import { Tower } from './tower';
import { Trees } from './trees';
import './screens.css';

export interface TowerHost {
  build: () => TowerBuild;
  xp: () => { now: number; next: number } | null;
  buy(id: NodeId): string | null;
  pickSecondary(s: WeaponId): string | null;
  reset: (() => string | null) | null;
  setLevel: ((level: number) => void) | null;
  name: () => string;
  onClose(): void;
}

export function TowerScreens(props: { host: TowerHost; start?: 'tower' | 'trees' }): JSX.Element {
  const { host, start = 'tower' } = props;
  // a new host (another tower) gets new state: nothing carries over
  const ui = useMemo(() => createUi(host, start), [host, start]);
  useEffect(() => () => ui.dispose(), [ui]);
  return (
    <UiCtx.Provider value={ui}>
      <Screens />
    </UiCtx.Provider>
  );
}

function Screens(): JSX.Element {
  const ui = useUi();
  const sc = ui.screen.value;
  const open = ui.inspect.value;
  const m = ui.msg.value;
  return (
    <div class="rp-root">
      <div class="rp-col">
        {sc === 'tower' && <Tower />}
        {sc === 'trees' && <Trees />}
        {sc === 'mastery' && <Mastery />}
        {open && <NodeSheet build={ui.build.value} nodeId={open} onBuy={(id) => ui.buy(id)} onClose={() => { ui.inspect.value = null; }} />}
        {m && (
          <div class={`rp-toast${m.bad ? ' is-bad' : ''}`} role={m.bad ? 'alert' : 'status'} key={m.key}>
            {m.bad && <IcLock size={16} />}<span>{m.text}</span>
          </div>
        )}
      </div>
    </div>
  );
}
