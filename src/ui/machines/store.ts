// Machine mode: UI state as signals (the shell's machine controller writes them, the components read them),
// and the actions the components call. The tower game's signals stay in ../store.ts; both games share the HUD,
// the board, the wave row, perks' sheet layout and the overlays.
import { signal } from '@preact/signals';
import type { TargetMode, TowerId } from '../../types';
import type { ItemDef, ItemId, NodeId, StatLine } from '../../mastery/contract';
import type { Plan } from './logic';

/** True when the shell runs the machine game (set once at start; components branch on it). */
export const on = signal(false);

export type LevelMul = 1 | 5 | 10 | 0; // 0 = Max

// ---------- tray ----------
export interface TrayView {
  cost: number; afford: boolean; ok: boolean;
  /** Machines on the board that count for the price. */
  machines: number;
  /** The board holds as many machines as it may. */
  full: boolean;
  /** The build new machines follow ('' = none: machines are placed empty). */
  defaultName: string;
  defaultLanes: TowerId[];
  /** The player never chose: new machines follow the design's starter build (the preset marked `starter`). */
  starter: boolean;
  /** One round of "Level all": machines that would buy a level, and the gold together (0 = nothing affordable). */
  round: { buys: number; cost: number; machines: number };
}
export const tray = signal<TrayView>({ cost: 0, afford: false, ok: true, machines: 0, full: false, defaultName: '', defaultLanes: [], starter: false, round: { buys: 0, cost: 0, machines: 0 } });
export const armed = signal(false);
export const mul = signal<LevelMul>(1);

// ---------- the selected machine (compact panel over the board) ----------
export interface ModuleView {
  id: number; mastery: TowerId; title: string; colour: string;
  /** "III". */
  grade: string;
  main: boolean;
  /** "112/s, up to 3 targets" or what the system does. */
  line: string;
  modes: TargetMode[]; mode: TargetMode;
  /** Shown instead of chips when the weapon aims by itself ("Boss first") or needs no aim. */
  modeNote: string;
}
export interface NextView {
  node: NodeId; name: string; place: string; line: string; cost: number; colour: string;
  state: 'buy' | 'saving';
  kind: 'plan' | 'suggest';
  reason: string;
  /** Points the machine has for it now. */
  have: number;
}
export interface LevelView {
  /** Levels the button buys now (0: not enough gold for one). */
  levels: number; cost: number; fullCost: number; toLevel: number;
  /** Points those levels give at once, and how many of them are overdrive levels. */
  points: number; overdrive: number;
  shortBy: number;
  /** "+1 point", "overdrive: power only", "+3 points, 2 overdrive". */
  gives: string;
  /** What a followed build does with the points: "then Belt Feed", "saving for Storm Lattice, 2 of 4"; '' = none. */
  then: string;
}
export type InstallKind = 'weapon' | 'control' | 'support' | 'earner';
export interface SlotView { id: ItemId | null; name: string; rarity: string; line: string }
export interface PanelView {
  id: number;
  name: string;
  /** "Level 7 · Steam frame". */
  sub: string;
  follow: string | null;
  lanes: TowerId[];           // installed, strongest first (portrait, lane dots)
  frame: number;              // 0 Industrial .. 2 Future
  level: number; levelCap: number; overdrive: number;
  points: number; pointsLeft: number;
  /** It has points and something of its own to buy with them now (else they are spare points). */
  canSpend: boolean;
  headline: StatLine[];
  lv: LevelView;
  next: NextView | null;
  /** Following a build whose every node is bought (or none is open in this age). */
  planDone: boolean;
  /** A bare machine: the lanes it can install for its first point. */
  installs: { mastery: TowerId; title: string; colour: string; line: string; /** What kind of thing it installs: a weapon, crowd control, support for others, an earner. */ kind: InstallKind; node: NodeId; cost: number; ok: boolean }[];
  /** At most two (a machine runs two masteries). */
  modules: ModuleView[];
  /** With two masteries: the pair's name, what the two do together, and the combination nodes it owns. */
  pair: { name: string; line: string; combos: { name: string; line: string }[] } | null;
  modes: TargetMode[]; mode: TargetMode;
  slots: SlotView[];
  /** Items in the stash that fit this machine now. */
  fits: number;
  sell: number; sellConfirm: boolean; moveCost: number;
  notes: string[];
  /** Said plainly at the top of the panel: the machine has no mastery yet, or none that fights. */
  warn: string | null;
}
export const sel = signal<PanelView | null>(null);

// ---------- HUD ----------
/** Machines with unspent points (the chip cycles through them). */
export const pointsWaiting = signal(0);
/** Items in the stash; `fittable`: of which a machine on the board has a free slot for. */
export const stashCount = signal(0);
export const stashFittable = signal(0);
/** Machines on the board, and the level cap of the age (HUD and pause line). */
export const boardCount = signal(0);

// ---------- full-screen pages: the tree and the character page (hosted components of src/mastery) ----------
/** The views of the hosted machine screen (src/mastery/embed.tsx ScreenView): the tree, the character sheet
 *  ('machine'), the items, the combinations, all lanes. */
export type PageTab = 'tree' | 'machine' | 'items' | 'combos' | 'lanes';
export interface PageView { key: number; machineId: number; tab: PageTab }
export const page = signal<PageView | null>(null);
/** Bumped whenever the machine under the page may have changed (the simulation mutates machines in place). */
export const version = signal(0);

// ---------- sheets of the machine game (one at a time, like ../store sheet) ----------
export interface BuildRow extends Plan { lanes: TowerId[]; cost: number; left: number; kind: 'preset' | 'saved' | 'copied'; isDefault: boolean; following: boolean;
  /** The design's starter build: what new machines follow until the player chooses another. */
  starter: boolean }
export type MSheet =
  /** Follow a build: presets, saved builds, the copied one, a pasted code; `machineId` 0 = choosing the default
   *  for new machines from the tray. */
  | { kind: 'builds'; key: number; machineId: number; machineName: string; rows: BuildRow[]; following: string | null; canSave: boolean; note: string; error: string }
  /** The pick of one item out of three. */
  | { kind: 'items'; key: number; epic: boolean; level: number; cards: ItemDef[]; more: number; intro: boolean;
      /** The item taken a moment ago, while more picks wait: the next three cards are already up, and it can
       *  still be fitted from here (how many machines have a free slot for it). */
      last?: { item: ItemDef; canFit: number } }
  /** After a pick: fit it now, or keep it. */
  | { kind: 'picked'; key: number; item: ItemDef; more: number; canFit: number }
  /** The stash. */
  | { kind: 'stash'; key: number; rows: { item: ItemDef; count: number; fits: number }[]; forMachine: number; forName: string };
export const sheet = signal<MSheet | null>(null);

/** One changed line of a machine's sheet, compact (the fit confirmation in the fight). */
export interface SheetChange { label: string; before: string; after: string; tone: 'better' | 'worse' | 'changed' | 'new' | 'gone' }

/** Fitting an item in the fight: the board is tapped for a machine, then the change is confirmed. */
export interface FitView {
  key: number;
  item: ItemDef;
  /** Machines that can take it: id, tile (board px) for the marks. */
  marks: { id: number; x: number; y: number }[];
  tile: number;
  target: { id: number; name: string; ok: boolean; why: string; idle: boolean; changes: SheetChange[]; added: string[] } | null;
}
export const fit = signal<FitView | null>(null);

/** The world moved on: what opened, and what the machines got. */
export interface AgeBannerView {
  key: number; age: number;           // mastery age 0..2
  defeated: string | null; broke: boolean;
  lines: string[];
  /** Points waiting on machines that follow a build (one button spends them). */
  spendable: number;
}
export const ageBanner = signal<AgeBannerView | null>(null);

/** A short result line above the dock ("Bought Belt Feed", "Refunded: weapons pause 2 s"). */
export const flash = signal<{ key: number; text: string; tone?: 'gold' | 'warn'; /** Also shown inside the machine page. */ page?: boolean } | null>(null);

/** Machine figures of the run that just ended (game-over card). */
export interface OverMachines { built: number; onBoard: number; topLevel: number; lanes: TowerId[] }
export const over = signal<OverMachines | null>(null);

// ---------- actions (installed by the shell's machine controller) ----------
export interface MachineActions {
  trayDown(e: PointerEvent): void;
  trayKey(): void;
  disarm(): void;
  levelAll(): void;
  openDefaultBuild(): void;
  closePanel(): void;
  /** The open panel (or the fit bar) changed its height: keep the machine in view above it. */
  respot(): void;
  setMul(m: LevelMul): void;
  levelUp(): void;
  buyNext(): void;
  install(node: NodeId): void;
  setMode(m: TargetMode): void;
  cycleModuleMode(moduleId: number): void;
  openPage(tab: PageTab): void;
  closePage(): void;
  setPageTab(tab: PageTab): void;
  openBuilds(): void;
  followPlan(ref: string, index: number): void;
  stopFollowing(): void;
  setDefault(ref: string): void;
  pasteCode(text: string): void;
  saveBuild(name: string): void;
  deleteBuild(ref: string): void;
  copyBuild(): void;
  move(): void;
  sell(): void;
  nextWithPoints(): void;
  closeSheet(): void;
  // items
  openItems(): void;
  pickItem(id: ItemId): void;
  laterItems(): void;
  fitNow(id: ItemId, machineId?: number): void;
  keepItem(): void;
  openStash(machineId?: number): void;
  useItem(id: ItemId): void;
  takeOff(slot: number): void;
  fitConfirm(): void;
  fitCancel(): void;
  // age banner
  closeAgeBanner(spend: boolean): void;
  ageInfo(): void;
  setTreePause(on: boolean): void;
}
let actions: MachineActions | null = null;
export function setActions(a: MachineActions): void { actions = a; }
export function act(): MachineActions {
  if (!actions) throw new Error('machine actions not installed');
  return actions;
}
