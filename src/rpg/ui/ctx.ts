// The state of ONE mounted TowerScreens: which tab, the open choice sheet (a form, a second weapon, a synergy),
// the message line. Made fresh for every host (host.tsx), so two towers opened one after the other share nothing.
// Every rule question goes to the host (the game or the prototype), never to a global store.
import { computed, signal, type ReadonlySignal, type Signal } from '@preact/signals';
import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { ElementId, NodeId, Sheet, TowerBuild, WeaponId } from '../contract';
import { RULES } from '../data';
import { sheet } from '../model';
import type { TowerHost } from './host';

/** The tower screen's tabs: the tower page, the Build screen (lanes, form, second weapon, synergy) and the element
 *  (the eight to choose from, or the chosen element's tree: element.tsx). */
export type Tab = 'tower' | 'build' | 'element';
export interface Msg { key: number; text: string; bad: boolean }
/** A choice sheet on the Build screen: a form (node id), a second weapon (weapon id) or a synergy (node id); on the
 *  element tab: one element's page, one step of its tree, or the question before changing or removing it. */
export type Choice =
  | { kind: 'form' | 'synergy'; id: NodeId } | { kind: 'second'; id: WeaponId }
  | { kind: 'element'; id: ElementId } | { kind: 'step'; id: NodeId } | { kind: 'elchange' | 'elremove' | 'eroot' };

export interface Ui {
  host: TowerHost;
  /** The tower's build and sheet, read through the host so that the host's signals update the screens live. */
  build: ReadonlySignal<TowerBuild>;
  sheet: ReadonlySignal<Sheet>;
  tab: Signal<Tab>;
  /** The open choice sheet, or null. */
  choice: Signal<Choice | null>;
  msg: Signal<Msg | null>;
  /** The element tab shows the eight to change to (the tower keeps its element until another is taken). */
  changing: Signal<boolean>;
  go(t: Tab): void;
  close(): void;
  say(text: string, bad?: boolean): void;
  /** One rank of a node through the host: true when bought; a refusal is said on the message line. */
  buyOne(id: NodeId): boolean;
  train(all: boolean): void;
  pick(w: WeaponId): boolean;
  /** Takes an element (or changes to it): true when done; a refusal is said on the message line. */
  pickElement(el: ElementId): boolean;
  /** Removes the element: true when done. */
  removeElement(): boolean;
  /** Why the element cannot be changed or removed now ("Change between waves."), or null. */
  elementLocked(): string | null;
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
  const changing = signal(false);
  let key = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const ui: Ui = {
    host, build, sheet: sh, tab, choice, msg, changing,
    go(t) {
      choice.value = null;
      changing.value = false;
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
    pickElement(el) {
      if (!host.element) { ui.say('Elements are not available here.', true); return false; }
      const had = build.value.element ?? null;
      const why = host.element.pick(el);
      if (why) { ui.say(why, true); return false; }
      choice.value = null;
      changing.value = false;
      const name = sh.value.element?.def.name ?? el;
      ui.say(had ? `Changed to ${name}: its points are back to spend.` : `${name} taken.`);
      return true;
    },
    removeElement() {
      if (!host.element) return false;
      const name = sh.value.element?.def.name ?? 'The element';
      const why = host.element.pick(null);
      if (why) { ui.say(why, true); return false; }
      choice.value = null;
      changing.value = false;
      ui.say(`${name} removed: its points wait for the next element.`);
      return true;
    },
    elementLocked() {
      return host.element?.changeBlocked() ?? null;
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
