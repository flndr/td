// The tower screens as one component for any host: the game (src/rpg/game/, for the tower the player tapped)
// or the prototype page (app.tsx). Tower page, trees with tabs, secondary mastery selection and synergy
// comparison, with the tree agent's TreeView and NodeSheet. It fills the box it is mounted in (give that box a
// size and position: relative, absolute or fixed) and brings its own styles. State lives per mounted host.
import type { JSX } from 'preact';
import { useEffect, useMemo } from 'preact/hooks';
import type { NodeId, TowerBuild, WeaponId } from '../contract';
import { NodeSheet } from './bridge';
import { UiCtx, createUi, useUi } from './ctx';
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
  /** Optional: buy `ranks` ranks of one node in one go (null on success, else why). Absent: `buy` is called once
   *  per rank, stopping at the first refusal. */
  buyMany?(id: NodeId, ranks: number): string | null;
  /** Optional: gold buys levels. Read during render like `xp`, so return fresh values (from signals). Return null
   *  when training is not possible at all (highest level). Absent: nothing about training is shown. */
  train?: () => TrainOffer | null;
}

/** What training costs now. Levels give RULES.pointsPerLevel points each; the screens print that. */
export interface TrainOffer {
  /** Gold the player has. */
  gold: number;
  /** Gold for the next level (shown even when it cannot be paid). */
  cost: number;
  /** How many levels the gold buys now, up to the level cap (0: not even one). */
  levels: number;
  /** Gold for those `levels` levels. */
  costAll: number;
  /** Buy one level / buy `levels` levels: null on success, else why in plain words. */
  one(): string | null;
  all(): string | null;
}

export function TowerScreens(props: { host: TowerHost; start?: 'tower' | 'trees' }): JSX.Element {
  const { host, start = 'tower' } = props;
  // a new host (another tower) gets new state: nothing carries over
  const ui = useMemo(() => createUi(host, start === 'trees' ? 'primary' : 'tower'), [host, start]);
  useEffect(() => () => ui.dispose(), [ui]);
  return (
    <UiCtx.Provider value={ui}>
      <Screens />
    </UiCtx.Provider>
  );
}

function Screens(): JSX.Element {
  const ui = useUi();
  const t = ui.tab.value;
  const b = ui.build.value;
  const open = ui.inspect.value;
  const m = ui.msg.value;
  return (
    <div class="rp-root">
      <div class="rp-col">
        {t === 'tower' && <Tower />}
        {(t === 'primary' || t === 'synergy' || (t === 'secondary' && b.secondary)) && <Trees />}
        {t === 'secondary' && !b.secondary && <Mastery />}
        {open && (
          <NodeSheet build={ui.build.value} nodeId={open} onBuy={(id) => ui.buyMany(id, 1)} onBuyMany={(id, n) => ui.buyMany(id, n)}
            note={m ? { text: m.text, bad: m.bad } : null} onClose={() => { ui.inspect.value = null; }} />
        )}
      </div>
    </div>
  );
}
