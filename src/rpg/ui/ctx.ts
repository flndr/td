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

export type Screen = 'tower' | 'trees' | 'mastery';
export type Tab = 'primary' | 'secondary' | 'synergy' | 'overview';
export interface Msg { key: number; text: string; bad: boolean }

export interface Ui {
  host: TowerHost;
  /** The tower's build and sheet, read through the host so that the host's signals update the screens live. */
  build: ReadonlySignal<TowerBuild>;
  sheet: ReadonlySignal<Sheet>;
  stack: Signal<Screen[]>;
  screen: ReadonlySignal<Screen>;
  tab: Signal<Tab>;
  inspect: Signal<NodeId | null>;
  candidate: Signal<WeaponId | null>;
  msg: Signal<Msg | null>;
  go(s: Screen, t?: Tab): void;
  back(): void;
  say(text: string, bad?: boolean): void;
  buyMany(id: NodeId, ranks: number): void;
  train(all: boolean): void;
  pick(w: WeaponId): boolean;
  reset(): void;
  level(n: number): void;
  dispose(): void;
}

export function createUi(host: TowerHost, start: Screen): Ui {
  const build = computed(() => host.build());
  const sh = computed(() => sheet(build.value));
  const stack = signal<Screen[]>([start]);
  const screen = computed(() => stack.value[stack.value.length - 1] ?? start);
  const tab = signal<Tab>('primary');
  const inspect = signal<NodeId | null>(null);
  const candidate = signal<WeaponId | null>(null);
  const msg = signal<Msg | null>(null);
  let key = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const ui: Ui = {
    host, build, sheet: sh, stack, screen, tab, inspect, candidate, msg,
    go(s, t) {
      inspect.value = null;
      if (t) tab.value = t;
      if (screen.value === s) return;
      // one level deep per kind of screen: going to a screen already in the stack goes back to it
      const i = stack.value.indexOf(s);
      stack.value = i >= 0 ? stack.value.slice(0, i + 1) : [...stack.value, s];
    },
    back() {
      inspect.value = null;
      if (stack.value.length <= 1) { host.onClose(); return; }
      stack.value = stack.value.slice(0, -1);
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
