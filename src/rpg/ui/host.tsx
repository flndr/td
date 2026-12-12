// The tower screens as one component for any host: the game (src/rpg/game/, for the tower the player tapped)
// or the prototype page (app.tsx). Two tabs: the tower page and the Build screen (build.tsx: lanes, forms, second
// weapon, synergy). It fills the box it is mounted in (give that box a
// size and position: relative, absolute or fixed) and brings its own styles. State lives per mounted host.
import type { JSX } from 'preact';
import { useEffect, useMemo } from 'preact/hooks';
import type { ElementId, NodeId, TowerBuild, WeaponId } from '../contract';
import { Build } from './build';
import { ElementTab } from './element';
import { UiCtx, createUi, useUi, type Tab } from './ctx';
import { Tower } from './tower';
import './screens.css';
import './build.css';
import './element.css';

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
  /** Optional: the player's other towers with the same weapon, to copy a build from (read fresh each call).
   *  Absent or empty: no "Copy build" on the tower page. */
  copySources?: () => readonly CopySource[];
  /** Optional: told after a copy from source `key` (the game offers that source again in one tap). */
  copied?(key: number): void;
  /** Optional: what this tower has really dealt in the fight, split by where in the build it comes from (the
   *  fight's damage meter; read fresh each call). Absent or null: the tower page shows no meter. */
  meter?: () => MeterView | null;
  /** Optional: the element layer. Absent: the element tab says elements are not available here. */
  element?: ElementHost;
}

/** The tower's element through the host (the game: the fight's commands; the prototype: the model). */
export interface ElementHost {
  /** Takes, changes to (`el`) or removes (null) the element: null on success, else why in plain words. */
  pick(el: ElementId | null): string | null;
  /** Why the element cannot be changed or removed now ("Change between waves."), or null. Read during render. */
  changeBlocked(): string | null;
  /** True while a wave is running (read during render); the model's options take it. */
  waveRunning(): boolean;
}

/** Damage by its place in the build. */
export interface MeterSplitView { readonly primary: number; readonly secondary: number; readonly keystone: number; readonly all: number }
/** The fight's damage meter as the tower page reads it (the shape of the fight's DamageMeter). */
export interface MeterView {
  /** Since the tower was placed. */
  readonly total: MeterSplitView;
  /** About the last `window` seconds of fighting. */
  readonly recent: MeterSplitView;
  readonly window: number;
  /** recent.all / window. */
  readonly dps: number;
  /** The biggest contributors, largest first: 'direct' (the plain attack), a mechanic id, an effect's name, or 'other'. */
  readonly names: readonly { readonly name: string; readonly source: 'primary' | 'secondary' | 'keystone' | 'element'; readonly total: number }[];
}

/** Another tower of the same weapon whose build can be copied. */
export interface CopySource {
  key: number;
  /** Where it is, in a few words ("Gunner 3"), shown with its level, second weapon and specialization. */
  label: string;
  build: TowerBuild;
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

export function TowerScreens(props: { host: TowerHost; start?: Tab }): JSX.Element {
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
  return (
    <div class="rp-root">
      <div class="rp-col">
        {ui.tab.value === 'tower' ? <Tower /> : ui.tab.value === 'element' ? <ElementTab /> : <Build />}
      </div>
    </div>
  );
}
