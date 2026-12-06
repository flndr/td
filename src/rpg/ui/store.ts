// The app's state: one tower build, the screen, the open node. Signals only; every rule question goes to model.ts.
// Storage only through try/catch (the viewer may forbid it).
import { computed, signal } from '@preact/signals';
import { WEAPON_IDS, type NodeId, type TowerBuild, type WeaponId } from '../contract';
import { RULES } from '../data';
import { buy, newBuild, node, pickSecondary, reset, setLevel, sheet } from '../model';

export type Screen = 'roster' | 'tower' | 'trees' | 'mastery';
export type Tab = 'primary' | 'secondary' | 'synergy' | 'overview';

export const build = signal<TowerBuild | null>(null);
export const screen = signal<Screen>('roster');
export const tab = signal<Tab>('primary');
/** The node whose details are open (NodeSheet). */
export const inspect = signal<NodeId | null>(null);
/** The candidate previewed on the mastery selection screen. */
export const candidate = signal<WeaponId | null>(null);
/** The example tower this build came from, until it is changed by hand. */
export const exampleName = signal<string | null>(null);
export const toast = signal<{ key: number; text: string; undo?: TowerBuild } | null>(null);

export const theSheet = computed(() => (build.value ? sheet(build.value) : null));

const KEY = 'td-rpg-proto-v1';
let toastKey = 0;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function say(text: string, undo?: TowerBuild): void {
  toast.value = { key: ++toastKey, text, undo };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.value = null; }, undo ? 6000 : 3200);
}
export function undo(): void {
  const t = toast.value;
  if (t?.undo) { build.value = t.undo; toast.value = null; save(); }
}

export function go(s: Screen, t?: Tab): void {
  inspect.value = null;
  if (t) tab.value = t;
  screen.value = s;
  save();
}

export function openTower(b: TowerBuild, name: string | null = null): void {
  build.value = b;
  exampleName.value = name;
  go('tower');
}
export function newTower(w: WeaponId): void { openTower(newBuild(w, 1)); }

function change(b: TowerBuild): void { build.value = b; exampleName.value = null; save(); }

export function changeLevel(level: number): void {
  const b = build.value;
  if (!b) return;
  const l = Math.max(1, Math.min(RULES.levelCap, Math.round(level)));
  if (l === b.level) return;
  const next = setLevel(b, l);
  if (next.level === b.level) {
    // the model keeps the level when the points already spent (or an owned keystone) need it
    if (toast.value?.text !== LOWER_REFUSED) say(LOWER_REFUSED);
    return;
  }
  change(next);
}
const LOWER_REFUSED = 'Lower not possible: the points spent need this level. Reset first.';

export function buyNode(id: NodeId): void {
  const b = build.value;
  if (!b) return;
  const next = buy(b, id);
  if (!next) { say('Not possible right now.'); return; }
  change(next);
  const n = node(id);
  if (n) say(`${n.name}: rank ${next.ranks[id] ?? 0}/${n.ranks.length}`, b);
}

export function confirmSecondary(w: WeaponId): boolean {
  const b = build.value;
  if (!b) return false;
  const next = pickSecondary(b, w);
  if (!next) { say('Not possible right now.'); return false; }
  change(next);
  candidate.value = null;
  return true;
}

export function resetBuild(): void {
  const b = build.value;
  if (!b) return;
  change(reset(b));
  say('All points returned.', b);
}

// ---------- storage ----------
export function save(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ build: build.value, screen: screen.value, tab: tab.value, example: exampleName.value }));
  } catch { /* no storage: this visit only */ }
}
export function load(): void {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const s = JSON.parse(raw) as { build?: TowerBuild | null; screen?: Screen; tab?: Tab; example?: string | null };
    const b = s.build;
    if (!b || !(WEAPON_IDS as readonly string[]).includes(b.weapon) || typeof b.level !== 'number' || typeof b.ranks !== 'object') return;
    sheet(b); // throws if the stored build no longer fits the data
    build.value = b;
    exampleName.value = s.example ?? null;
    if (s.screen && s.screen !== 'roster') screen.value = s.screen;
    if (s.tab) tab.value = s.tab;
  } catch { /* nothing stored, or out of date */ }
}
