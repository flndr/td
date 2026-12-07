// The state of ONE mounted TowerScreens: which screen and tab, the open node, the previewed secondary, the
// message line. Made fresh for every host (host.tsx), so two towers opened one after the other share nothing.
// Every rule question goes to the host (the game or the prototype), never to a global store.
import { computed, signal, type ReadonlySignal, type Signal } from '@preact/signals';
import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { NodeId, Sheet, TowerBuild, WeaponId } from '../contract';
import { RULES } from '../data';
import { node, sheet } from '../model';
import type { TowerHost } from './host';

/** The tower screen's tabs. 'secondary' shows the mastery selection while the tower has none. */
export type Tab = 'tower' | 'primary' | 'secondary' | 'synergy';
/** A tree view's camera, kept per tree while the screens are open. */
export interface TreeCam { s: number; tx: number; ty: number; w: number; h: number }
export interface Msg { key: number; text: string; bad: boolean }

export interface Ui {
  host: TowerHost;
  /** The tower's build and sheet, read through the host so that the host's signals update the screens live. */
  build: ReadonlySignal<TowerBuild>;
  sheet: ReadonlySignal<Sheet>;
  tab: Signal<Tab>;
  /** The last camera of each tree (TreeView restores it when the tab is shown again). */
  cams: Map<string, TreeCam>;
  inspect: Signal<NodeId | null>;
  candidate: Signal<WeaponId | null>;
  msg: Signal<Msg | null>;
  /** The synergy tab's view (Compare or Tree), kept while the screens are open. */
  synMode: Signal<'cards' | 'tree'>;
  go(t: Tab): void;
  close(): void;
  say(text: string, bad?: boolean): void;
  buyMany(id: NodeId, ranks: number): void;
  train(all: boolean): void;
  pick(w: WeaponId): boolean;
  reset(): void;
  level(n: number): void;
  dispose(): void;
}

export function createUi(host: TowerHost, start: Tab): Ui {
  const build = computed(() => host.build());
  const sh = computed(() => sheet(build.value));
  const tab = signal<Tab>(start);
  const cams = new Map<string, TreeCam>();
  const inspect = signal<NodeId | null>(null);
  const candidate = signal<WeaponId | null>(null);
  const msg = signal<Msg | null>(null);
  const synMode = signal<'cards' | 'tree'>('cards');
  let key = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const ui: Ui = {
    host, build, sheet: sh, tab, cams, inspect, candidate, msg, synMode,
    go(t) {
      inspect.value = null;
      tab.value = t;
    },
    close() {
      inspect.value = null;
      host.onClose();
    },
    say(text, bad = false) {
      msg.value = { key: ++key, text, bad };
      clearTimeout(timer);
      timer = setTimeout(() => { msg.value = null; }, bad ? 4500 : 2600);
    },
    buyMany(id, ranks) {
      const n = node(id);
      let bought = 0;
      let why: string | null = null;
      if (host.buyMany) {
        const r0 = build.value.ranks[id] ?? 0;
        why = host.buyMany(id, ranks);
        bought = (build.value.ranks[id] ?? 0) - r0;
      } else {
        for (let i = 0; i < ranks; i++) { why = host.buy(id); if (why) break; bought++; }
      }
      if (!bought) { ui.say(why ?? 'Not possible right now.', true); return; }
      const rank = build.value.ranks[id] ?? 0;
      const max = n?.ranks.length ?? rank;
      if (why) ui.say(`Bought ${bought} of ${ranks}: ${why}`, true);
      else ui.say(`${n?.name ?? 'Node'}: rank ${rank}/${max}`);
      // the sheet stays on the node while it has ranks left
      if (rank >= max) inspect.value = null;
    },
    train(all) {
      const t = host.train?.();
      if (!t) return;
      const was = build.value.level;
      const why = all ? t.all() : t.one();
      if (why) { ui.say(why, true); return; }
      const now = build.value.level;
      ui.say(now > was ? `Trained to level ${now}: +${(now - was) * RULES.pointsPerLevel} points.` : 'Trained.');
    },
    pick(w) {
      const why = host.pickSecondary(w);
      if (why) { ui.say(why, true); return false; }
      candidate.value = null;
      return true;
    },
    reset() {
      if (!host.reset) return;
      const why = host.reset();
      if (why) ui.say(why, true); else ui.say('All points returned.');
    },
    level(n) {
      if (!host.setLevel) return;
      const was = build.value.level;
      if (n === was) return;
      host.setLevel(n);
      // the host keeps the level when the points already spent (or an owned keystone) need it
      if (build.value.level === was && n < was) ui.say('Lower not possible: the points spent need this level. Reset first.', true);
    },
    dispose() { clearTimeout(timer); },
  };
  return ui;
}

export const UiCtx = createContext<Ui | null>(null);
export function useUi(): Ui {
  const ui = useContext(UiCtx);
  if (!ui) throw new Error('TowerScreens: screen used outside its host');
  return ui;
}
