// The state of ONE mounted TowerScreens: which tab, the open choice sheet (a form, a second weapon, a synergy),
// the message line. Made fresh for every host (host.tsx), so two towers opened one after the other share nothing.
// Every rule question goes to the host (the game or the prototype), never to a global store.
import { computed, signal, type ReadonlySignal, type Signal } from '@preact/signals';
import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { NodeId, Sheet, TowerBuild, WeaponId } from '../contract';
import { RULES } from '../data';
import { sheet } from '../model';
import type { TowerHost } from './host';

/** The tower screen's tabs: the tower page, and the Build screen (lanes, form, second weapon, synergy). */
export type Tab = 'tower' | 'build';
export interface Msg { key: number; text: string; bad: boolean }
/** A choice sheet on the Build screen: a form (node id), a second weapon (weapon id) or a synergy (node id). */
export type Choice = { kind: 'form' | 'synergy'; id: NodeId } | { kind: 'second'; id: WeaponId };

export interface Ui {
  host: TowerHost;
  /** The tower's build and sheet, read through the host so that the host's signals update the screens live. */
  build: ReadonlySignal<TowerBuild>;
  sheet: ReadonlySignal<Sheet>;
  tab: Signal<Tab>;
  /** The open choice sheet, or null. */
  choice: Signal<Choice | null>;
  msg: Signal<Msg | null>;
  go(t: Tab): void;
  close(): void;
  say(text: string, bad?: boolean): void;
  /** One rank of a node through the host: true when bought; a refusal is said on the message line. */
  buyOne(id: NodeId): boolean;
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
  const choice = signal<Choice | null>(null);
  const msg = signal<Msg | null>(null);
  let key = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const ui: Ui = {
    host, build, sheet: sh, tab, choice, msg,
    go(t) {
      choice.value = null;
      tab.value = t;
    },
    close() {
      choice.value = null;
      host.onClose();
    },
    say(text, bad = false) {
      msg.value = { key: ++key, text, bad };
      clearTimeout(timer);
      timer = setTimeout(() => { msg.value = null; }, bad ? 4500 : 2600);
    },
    buyOne(id) {
      const r0 = build.value.ranks[id] ?? 0;
      const why = host.buy(id);
      if ((build.value.ranks[id] ?? 0) > r0) return true;
      ui.say(why ?? 'Not possible right now.', true);
      return false;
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
      choice.value = null;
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
