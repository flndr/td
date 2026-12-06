// State of the mastery preview: one machine's build, what is selected, undo, preset playback, messages.
// Signals only; every rule question goes to model.ts.
import { computed, signal } from '@preact/signals';
import type { NodeId, PresetBuild } from './contract';
import { MASTERY_RULES, PRESET_BUILDS } from './data/rules';
import {
  TREE, buy, canBuy, canRefund, cost, fit, levelCap, nextNode, nodeLabel, pointsAt, pointsLeft, pointsSpent, refund, routeTo, spent,
  type BuyCheck, type MachineBuild, type Route,
} from './model';

/** The stepper's upper end. Not a rule: overdrive levels have no end, three digits are what the display holds. */
export const MAX_LEVEL = 999;

export const build = signal<MachineBuild>({ level: levelCap(0), worldAge: 0, nodes: [] });
export const selected = signal<NodeId | null>(null);
export const quickBuy = signal(false);
/** The preset this build came from, until the build is changed by hand. */
export const presetId = signal<string | null>(null);
/** A saved order the machine follows: "Next" buys its next node (model.nextNode). */
export const plan = signal<readonly NodeId[] | null>(null);
export const playing = signal<{ preset: PresetBuild; done: number } | null>(null);
/** The preset whose story card is open. */
export const story = signal<PresetBuild | null>(null);
export const sheet = signal<'presets' | 'share' | null>(null);
export interface Toast { text: string; undo: boolean; key: number }
export const toast = signal<Toast | null>(null);
/** Nodes bought a moment ago (their socket, links and module play their short motion). */
export const fresh = signal<ReadonlySet<NodeId>>(new Set());
/** True on wide screens: the tree is drawn as columns side by side. */
export const wide = signal(false);
/** The node under the mouse (wide screens). */
export const hovered = signal<NodeId | null>(null);

interface Snapshot { build: MachineBuild; presetId: string | null; plan: readonly NodeId[] | null; kind: string }
const undoStack = signal<readonly Snapshot[]>([]);
export const canUndo = computed(() => undoStack.value.length > 0);

// ---------- derived ----------
export const owned = computed(() => new Set<string>(build.value.nodes));
export const left = computed(() => pointsLeft(build.value));
export const spentBy = computed(() => pointsSpent(build.value));
export const cap = computed(() => levelCap(build.value.worldAge));
export const points = computed(() => pointsAt(build.value.level, build.value.worldAge));
export const overdrive = computed(() => Math.max(0, build.value.level - cap.value));

export type NodeState = 'owned' | 'buy' | 'locked';
export interface NodeStatus {
  state: NodeState;
  /** Locked only for lack of points: everything it needs is there. */
  near: boolean;
  /** Its column belongs to a world age that is not reached. */
  aged: boolean;
  check: BuyCheck;
}
export const statuses = computed(() => {
  const b = build.value;
  const out = new Map<string, NodeStatus>();
  for (const n of TREE.list) {
    const check = canBuy(b, n.id);
    const isOwned = owned.value.has(n.id);
    const state: NodeState = isOwned ? 'owned' : check.ok ? 'buy' : 'locked';
    const near = state === 'locked' && check.reasons.every((r) => r.kind === 'points');
    out.set(n.id, { state, near, aged: n.age > b.worldAge, check });
  }
  return out;
});
/** What still has to be bought for the selected node (empty when it is owned). */
export const selRoute = computed<Route | null>(() => {
  const id = selected.value;
  return id && !owned.value.has(id) ? routeTo(build.value, id) : null;
});
export const routeSet = computed(() => new Set<string>(selRoute.value && selRoute.value.nodes.length > 1 ? selRoute.value.nodes : []));
/** The next node of the followed plan this machine can buy now, and the next one it is saving up for. */
export const planNext = computed(() => {
  const p = plan.value;
  if (!p || playing.value) return null;
  const now = nextNode(p, build.value);
  const later = now ?? nextNode(p, build.value, true);
  const leftCount = p.filter((id) => !owned.value.has(id)).length;
  return leftCount ? { now, later, left: leftCount } : null;
});

// ---------- actions ----------
export const pts = (n: number): string => (n === 1 ? '1 point' : `${n} points`);
let toastKey = 0;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function say(text: string, undo = false, ms = 4200): void {
  toast.value = { text, undo, key: ++toastKey };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.value = null; }, ms);
}

function push(kind: string): void {
  const top = undoStack.value[undoStack.value.length - 1];
  if (kind === 'level' && top?.kind === 'level') return; // a run of level steps is one undo
  undoStack.value = [...undoStack.value.slice(-59), { build: build.value, presetId: presetId.value, plan: plan.value, kind }];
}
function markFresh(ids: readonly NodeId[]): void {
  const next = new Set(fresh.value);
  for (const id of ids) next.add(id);
  fresh.value = next;
  setTimeout(() => {
    const rest = new Set(fresh.value);
    for (const id of ids) rest.delete(id);
    fresh.value = rest;
  }, 900);
}
/** A change made by hand ends "this is the preset X" unless the build still follows that preset's plan. */
function touched(): void {
  const p = plan.value;
  if (p && build.value.nodes.every((id) => p.includes(id))) return;
  presetId.value = null;
  plan.value = null;
}

export function buyNode(id: NodeId, quiet = false): boolean {
  const price = cost(build.value, id);
  const next = buy(build.value, id);
  if (!next) return false;
  push('buy');
  build.value = next;
  markFresh([id]);
  touched();
  if (!quiet) say(`Installed ${nodeLabel(id)}: ${pts(price)}`, true, 3200);
  return true;
}
/** Buys everything the node still needs, then the node. */
export function buyRoute(id: NodeId): boolean {
  const r = routeTo(build.value, id);
  if (!r.nodes.length || r.cost > left.value || r.age > build.value.worldAge) return false;
  let cur = build.value;
  for (const n of r.nodes) { const next = buy(cur, n); if (!next) return false; cur = next; }
  push('buy');
  build.value = cur;
  markFresh(r.nodes);
  touched();
  say(`Installed ${r.nodes.length} nodes: ${r.cost} points`, true, 3200);
  return true;
}
export function refundNode(id: NodeId): boolean {
  const price = cost(build.value, id);
  const next = refund(build.value, id);
  if (!next) return false;
  push('refund');
  build.value = next;
  touched();
  say(`Refunded ${nodeLabel(id)}: ${pts(price)} back`, true, 3200);
  return true;
}
/** Buys the next node of the followed plan. */
export function buyNext(): void {
  const n = planNext.value?.now;
  if (n) { buyNode(n, true); selected.value = null; }
}
/** Lowest level the stepper goes down to: a placed machine has level 1, and its spent points must stay covered. */
export function minLevel(): number { return Math.max(1, spent(build.value)); }
export function setLevel(level: number): void {
  const b = build.value;
  const next = Math.max(minLevel(), Math.min(MAX_LEVEL, Math.round(level)));
  if (next === b.level) return;
  push('level');
  build.value = { ...b, level: next };
}
export function setAge(worldAge: number): void {
  const b = build.value;
  const age = Math.max(0, Math.min(MASTERY_RULES.worldAges.length - 1, worldAge));
  if (age === b.worldAge) return;
  push('age');
  const { build: fitted, dropped } = fit({ ...b, worldAge: age });
  build.value = fitted;
  const name = MASTERY_RULES.worldAges[age].name;
  if (dropped.length) {
    touched();
    say(`Back in the ${name}: ${dropped.length} ${dropped.length === 1 ? 'node does' : 'nodes do'} not fit there and ${dropped.length === 1 ? 'was' : 'were'} removed`, true, 6000);
    if (selected.value && dropped.includes(selected.value)) selected.value = null;
  }
}
export function reset(): void {
  if (!build.value.nodes.length) { say('The machine is already empty'); return; }
  push('reset');
  const n = build.value.nodes.length;
  build.value = { ...build.value, nodes: [] };
  presetId.value = null;
  plan.value = null;
  selected.value = null;
  say(`Removed all ${n} nodes: every point is back`, true, 6000);
}
export function undo(): void {
  stopPlay(false);
  const top = undoStack.value[undoStack.value.length - 1];
  if (!top) return;
  undoStack.value = undoStack.value.slice(0, -1);
  build.value = top.build;
  presetId.value = top.presetId;
  plan.value = top.plan;
  toast.value = null;
  if (selected.value && !TREE.nodes[selected.value]) selected.value = null;
}
/** Replaces the machine (a loaded code, a restored session). */
export function replaceBuild(b: MachineBuild, undoable = true): void {
  stopPlay(false);
  if (undoable) push('load');
  build.value = b;
  presetId.value = null;
  plan.value = null;
  selected.value = null;
}

// ---------- presets ----------
let playTimer: ReturnType<typeof setTimeout> | undefined;
/** Time per node of a playback: brisk, and no build takes much longer than five seconds. */
const stepMs = (nodes: number): number => Math.max(60, Math.min(150, 5200 / Math.max(1, nodes)));

export function presetBuild(p: PresetBuild): MachineBuild { return { level: p.level, worldAge: p.worldAge, nodes: [...p.nodes] }; }

/** Shows a preset at once, without the build-up. */
export function showPreset(p: PresetBuild, undoable = true): void {
  stopPlay(false);
  if (undoable) push('preset');
  build.value = fit(presetBuild(p)).build;
  presetId.value = p.id;
  plan.value = p.nodes;
  selected.value = null;
}
/** Starts an empty machine at a preset's level and world age that follows the preset: "Next" builds it by hand. */
export function followPreset(p: PresetBuild): void {
  stopPlay(false);
  push('preset');
  sheet.value = null;
  selected.value = null;
  story.value = null;
  build.value = { level: p.level, worldAge: p.worldAge, nodes: [] };
  presetId.value = p.id;
  plan.value = p.nodes;
  toast.value = null;
}
/** Plays a preset: the machine is built node by node in the preset's order, then its story is shown. */
export function playPreset(p: PresetBuild, reducedMotion: boolean): void {
  stopPlay(false);
  push('preset');
  sheet.value = null;
  selected.value = null;
  story.value = null;
  toast.value = null;
  presetId.value = p.id;
  plan.value = p.nodes;
  if (reducedMotion || !p.nodes.length) {
    build.value = fit(presetBuild(p)).build;
    story.value = p;
    return;
  }
  build.value = { level: p.level, worldAge: p.worldAge, nodes: [] };
  playing.value = { preset: p, done: 0 };
  const step = (): void => {
    const st = playing.value;
    if (!st) return;
    const id = st.preset.nodes[st.done];
    if (id === undefined) { stopPlay(true); return; }
    const next = buy(build.value, id);
    if (next) { build.value = next; markFresh([id]); }
    playing.value = { preset: st.preset, done: st.done + 1 };
    playTimer = setTimeout(step, stepMs(st.preset.nodes.length));
  };
  playTimer = setTimeout(step, 420);
}
/** Ends a running playback; `finish` jumps to the finished machine and shows its story. */
export function stopPlay(finish: boolean): void {
  clearTimeout(playTimer);
  const st = playing.value;
  if (!st) return;
  playing.value = null;
  if (finish) {
    build.value = fit(presetBuild(st.preset)).build;
    story.value = st.preset;
  }
}
/** The preset the page opens with on a first visit (none while the design has delivered no presets). */
export const firstPreset = (): PresetBuild | null => PRESET_BUILDS[0] ?? null;

/** Why a refund is not possible, in words; '' when it is. */
export function refundBlock(id: NodeId): string {
  const r = canRefund(build.value, id);
  if (r.ok || !r.owned) return '';
  const names = r.blockedBy.map((d) => nodeLabel(d));
  const shown = names.slice(0, 3).join(', ');
  return `${shown}${names.length > 3 ? ` and ${names.length - 3} more` : ''} ${names.length === 1 ? 'depends' : 'depend'} on it. Refund ${names.length === 1 ? 'that' : 'those'} first.`;
}
