// State of the mastery PREVIEW page: one machine's build (with its items), undo, preset playback, messages.
// The machine screen itself (embed.tsx) has no store; this is the preview's own, as the game has its own.
// Signals only; every rule question goes to model.ts.
import { computed, signal } from '@preact/signals';
import type { ItemId, NodeId, PresetBuild } from './contract';
import { ITEMS, ITEM_RULES } from './data/items';
import { MASTERY_RULES, PRESET_BUILDS } from './data/rules';
import type { ScreenMessage, ScreenView } from './embed';
import {
  TREE, buy, cost, fit, itemSlots, levelCap, levelGold, nodeLabel, pairTrial, pointsLeft, refund, spent, type MachineBuild, type PairInfo,
} from './model';

/** The stepper's upper end. Not a rule: overdrive levels have no end, three digits are what the display holds. */
export const MAX_LEVEL = 999;

export const build = signal<MachineBuild>({ level: levelCap(0), worldAge: 0, nodes: [] });
export const view = signal<ScreenView>('tree');
export const quickBuy = signal(false);
/** The preset this build came from, until the build is changed by hand. */
export const presetId = signal<string | null>(null);
/** A saved order the machine follows: "Next" buys its next node (model.nextNode). */
export const plan = signal<readonly NodeId[] | null>(null);
export const planName = signal<string>('');
export const playing = signal<{ preset: PresetBuild; done: number } | null>(null);
/** The preset whose story card is open. */
export const story = signal<PresetBuild | null>(null);
export const sheet = signal<'presets' | 'share' | null>(null);
/** What the page tells the player, shown by the machine screen. */
export const message = signal<ScreenMessage | null>(null);

interface Snapshot { build: MachineBuild; presetId: string | null; plan: readonly NodeId[] | null; planName: string; kind: string }
const undoStack = signal<readonly Snapshot[]>([]);
export const canUndo = computed(() => undoStack.value.length > 0);
export const pts = (n: number): string => (n === 1 ? '1 point' : `${n} points`);

// ---------- the first visit's hint: shown once on this device, in a place that covers nothing (embed.tsx `hint`) ----------
const HINT_SEEN = 'aod-mastery-hint-v1';
export const hint = signal<string | null>(null);
let hintTimer: ReturnType<typeof setTimeout> | undefined;
export function dismissHint(): void {
  clearTimeout(hintTimer);
  hint.value = null;
}
/** Shows the hint unless this device has seen it; it closes on a tap or after a while by itself. */
export function showHintOnce(text: string): void {
  try { if (localStorage.getItem(HINT_SEEN)) return; localStorage.setItem(HINT_SEEN, '1'); } catch { /* no storage: shown this visit */ }
  hint.value = text;
  clearTimeout(hintTimer);
  hintTimer = setTimeout(dismissHint, 15000);
}

// ---------- messages ----------
let msgKey = 0;
export function say(text: string, undoable = false): void {
  message.value = { key: ++msgKey, text, action: undoable ? { label: 'Undo', run: undo } : undefined };
}

function push(kind: string): void {
  const top = undoStack.value[undoStack.value.length - 1];
  if (kind === 'level' && top?.kind === 'level') return; // a run of level steps is one undo
  undoStack.value = [...undoStack.value.slice(-59), { build: build.value, presetId: presetId.value, plan: plan.value, planName: planName.value, kind }];
}
/** A change made by hand ends "this is the preset X" unless the build still follows that preset's plan. */
function touched(): void {
  const p = plan.value;
  if (p && build.value.nodes.every((id) => p.includes(id))) return;
  presetId.value = null;
  plan.value = null;
  planName.value = '';
}
/** The item slots a build shows: what it has, in as many slots as its level gives. */
export function slotsOf(b: MachineBuild): (ItemId | null)[] {
  return Array.from({ length: itemSlots(b.level) }, (_, i) => b.items?.[i] ?? null);
}
/** Keeps a build's items inside the slots its level has. */
function withSlots(b: MachineBuild): MachineBuild {
  if (!b.items) return b;
  const items = slotsOf(b);
  return items.some(Boolean) ? { ...b, items } : { level: b.level, worldAge: b.worldAge, nodes: b.nodes };
}

// ---------- the tree ----------
export function buyNode(id: NodeId): boolean {
  const next = buy(build.value, id);
  if (!next) return false;
  push('buy');
  build.value = next;
  touched();
  return true;
}
export function refundNode(id: NodeId): boolean {
  const price = cost(build.value, id);
  const next = refund(build.value, id);
  if (!next) return false;
  push('refund');
  build.value = next;
  touched();
  say(`Refunded ${nodeLabel(id)}: ${pts(price)} back`, true);
  return true;
}
/** Lowest level the stepper goes down to: a placed machine has level 1, and its spent points must stay covered. */
export function minLevel(): number { return Math.max(1, spent(build.value)); }
export function setLevel(level: number): void {
  const b = build.value;
  const next = Math.max(minLevel(), Math.min(MAX_LEVEL, Math.round(level)));
  if (next === b.level) return;
  push('level');
  build.value = withSlots({ ...b, level: next });
}
/** The level steps of the screen's level window: 1, 5, or Infinity = up to the cap of the age (then ten more). */
export function levelStep(count: number): number {
  const b = build.value, capNow = levelCap(b.worldAge);
  return isFinite(count) ? count : b.level < capNow ? capNow - b.level : 10;
}
/** Gold those levels cost (shown, not charged: the preview has no purse). */
export function levelStepGold(count: number): number {
  const b = build.value;
  let sum = 0;
  for (let n = b.level + 1; n <= b.level + levelStep(count); n++) sum += levelGold(n);
  return sum;
}
export function setAge(worldAge: number): void {
  const b = build.value;
  const age = Math.max(0, Math.min(MASTERY_RULES.worldAges.length - 1, worldAge));
  if (age === b.worldAge) return;
  const gained = Math.min(b.level, levelCap(age)) - Math.min(b.level, levelCap(b.worldAge));
  push('age');
  const { build: fitted, dropped } = fit({ ...b, worldAge: age });
  build.value = fitted;
  const name = MASTERY_RULES.worldAges[age].name;
  if (dropped.length) {
    touched();
    say(`Back in the ${name}: ${dropped.length} ${dropped.length === 1 ? 'node does' : 'nodes do'} not fit there and ${dropped.length === 1 ? 'was' : 'were'} removed`, true);
  } else if (gained > 0 && age > b.worldAge) {
    say(`The ${name} raises the cap to ${levelCap(age)}: ${gained} overdrive ${gained === 1 ? 'level becomes a point' : 'levels become points'}`, true);
  }
}
export function reset(): void {
  if (!build.value.nodes.length && !build.value.items?.some(Boolean)) { say('The machine is already empty'); return; }
  push('reset');
  const n = build.value.nodes.length;
  build.value = { level: build.value.level, worldAge: build.value.worldAge, nodes: [] };
  presetId.value = null;
  plan.value = null;
  planName.value = '';
  say(`Removed all ${n} nodes and every item: the points are back`, true);
}
export function undo(): void {
  stopPlay(false);
  const top = undoStack.value[undoStack.value.length - 1];
  if (!top) return;
  undoStack.value = undoStack.value.slice(0, -1);
  build.value = top.build;
  presetId.value = top.presetId;
  plan.value = top.plan;
  planName.value = top.planName;
  message.value = null;
}
/** Replaces the machine (a loaded code, a restored session). */
export function replaceBuild(b: MachineBuild, undoable = true): void {
  stopPlay(false);
  if (undoable) push('load');
  build.value = withSlots(b);
  presetId.value = null;
  plan.value = null;
  planName.value = '';
}
export function follow(p: readonly NodeId[] | null, name = ''): void {
  plan.value = p;
  planName.value = p ? name : '';
  if (!p) presetId.value = null;
}

// ---------- items ----------
export function fitItem(item: ItemId, slot?: number): boolean {
  const b = build.value;
  const def = ITEMS.find((it) => it.id === item);
  const items = slotsOf(b);
  const at = slot ?? items.indexOf(null);
  if (!def || def.kind !== 'fit' || at < 0 || at >= items.length) return false;
  if (!ITEM_RULES.stackOnOneMachine && items.some((id, i) => id === item && i !== at)) return false;
  push('item');
  items[at] = item;
  build.value = { ...b, items };
  return true;
}
export function takeOff(slot: number): boolean {
  const b = build.value;
  const items = slotsOf(b);
  if (!items[slot]) return false;
  push('item');
  items[slot] = null;
  build.value = withSlots({ ...b, items });
  return true;
}

// ---------- the catalogue's "Try it" ----------
/** A machine with the two masteries of a pair, at a level that shows what they do together: the cap of the
 *  second age (or of the only one), both lanes up to the pair's highest rank that age allows, the rest unspent. */
export function tryPair(p: PairInfo): void {
  stopPlay(false);
  push('try');
  const b = pairTrial(p);
  build.value = b;
  presetId.value = null;
  plan.value = null;
  planName.value = '';
  say(`${p.name}: ${TREE.lane[p.a].title} and ${TREE.lane[p.b].title} at level ${b.level}, ${pointsLeft(b)} points left to spend`, true);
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
  planName.value = p.name;
}
/** Starts an empty machine at a preset's level and world age that follows the preset: "Next" builds it by hand. */
export function followPreset(p: PresetBuild): void {
  stopPlay(false);
  push('preset');
  sheet.value = null;
  story.value = null;
  build.value = { level: p.level, worldAge: p.worldAge, nodes: [] };
  presetId.value = p.id;
  plan.value = p.nodes;
  planName.value = p.name;
  view.value = 'tree';
  message.value = null;
}
/** Plays a preset: the machine is built node by node in the preset's order, then its story is shown. */
export function playPreset(p: PresetBuild, reducedMotion: boolean): void {
  stopPlay(false);
  push('preset');
  sheet.value = null;
  story.value = null;
  message.value = null;
  presetId.value = p.id;
  plan.value = p.nodes;
  planName.value = p.name;
  view.value = 'tree';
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
    if (next) build.value = next;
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
