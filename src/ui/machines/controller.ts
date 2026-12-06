// Machine mode: the shell's controller for the one-machine game (the mastery rework, stage 2). It owns what the
// simulation does not: which machine is selected, which build each machine follows, the builds the player saved,
// the stash's flows, the tree and character pages, and the board input while machines are placed, moved and
// fitted. The shell (../shell.ts) creates it once when the machine switch is on and routes to it; the tower
// game's code paths are not touched when it is off.
import { batch } from '@preact/signals';
import { audio } from '../../audio';
import { abilitySound } from '../../audio-map';
import { COLS, MAX_MACHINES, MOVE_PAUSE, ROWS, SCENERY_TILES } from '../../config';
import { AGES, clockLastWave } from '../../data/ages';
import { TIERS, type TierId } from '../../data/abilities';
import type { GameApi, Machine, RendererApi, Tower, TowerId, ViewState, WorldClock } from '../../types';
import type { ItemDef, ItemId, NodeId } from '../../mastery/contract';
import { MASTERY_RULES } from '../../mastery/data/rules';
import { spineId } from '../../mastery/contract';
import { TREE, levelCap, numeral } from '../../mastery/model';
import { MAX_BUILD_NAME, MAX_SAVED_BUILDS, type SaveData, type SavedBuild } from '../../save';
import { fmt } from '../num';
import * as S from '../store';
import * as M from './store';
import {
  canSpend, cleanNodes, codeOf, emptyRunMachines, frameName, laneColour, laneTitle, lanesByPoints, levelRound, machineName, mainLanes,
  masteryAgeName, nodeName, nodePlace, noteBoard, planCost, planFromCode, planLanes, planLeft, planOfMachine, planRound, planStep,
  ownedCombos, pairLine, presetPlans, presetRef, readRunMachines, resolvePlan, savedPlans, savedRef, spendAlong, starterPreset, suggestStep,
  type MachineGame, type NextStep, type Plan, type RunMachines,
} from './logic';
import { changedOnly, diffOffer } from '../../mastery/sheet';
import { makePort, type MachinePort } from './port';

/** What a new player's machines follow until they choose another: the design's starter build, a full one
 *  (logic.ts, starterPreset; 'none' when the design has no preset). */
export const firstDefault = (): string => { const p = starterPreset(); return p ? presetRef(p.id) : 'none'; };
const DOUBLE_TAP_MS = 420;
const DOUBLE_TAP_PX = 30;
const MOVE_CONFIRM_MS = 350;
const FLASH_MS = 3200;
// A pick of one item out of three can open while the player is tapping something else (a level-up tap gives
// the level that brings it): its cards ignore taps this long after they appear, longer than a fast tapping
// rhythm, so a tap meant for the button underneath never takes an item nobody has read.
const ITEM_GUARD_MS = 700;

export interface DragLike { kind: 'board' | 'tray'; wasArmed: boolean; moved: boolean; reached: boolean }
type Tile = { c: number; r: number } | null;

/** What the controller needs from the shell. */
export interface ShellEnv {
  game(): GameApi;
  view: ViewState;
  renderer: RendererApi;
  canvas: HTMLCanvasElement;
  data: SaveData;
  clock(): WorldClock;
  persist(): void;
  persistRun(): void;
  sync(): void;
  refuse(c: number, r: number, text: string): void;
  canPlay(): boolean;
  /** A sheet, banner or reference page of the shared shell is open. */
  shellModal(): boolean;
  nextKey(): number;
  notice(text: string, ms?: number): void;
  /** Keeps a board tile visible above the dock panel (shifts the board up by whole rows when needed). */
  spot(x: number, y: number, alive: () => boolean): void;
  clearSpot(): void;
  dropDrag(): void;
  /** A choice sheet just appeared: taps on it are ignored for a moment. */
  markSheet(): void;
  sheetGuarded(): boolean;
  tileAt(x: number, y: number): Tile;
}

interface FollowSave { name: string; ref: string; nodes: string[] }
interface RunExtra { follow?: [number, FollowSave][]; run?: unknown; copied?: FollowSave | null }

const pts = (n: number): string => (n === 1 ? '1 point' : `${n} points`);
/** Headline figures of the sheet as the compact panel labels them (unknown keys keep the sheet's own label). */
const SHORT_LABEL: Record<string, string> = { dps: 'Damage/s', targets: 'Targets', range: 'Reach', gold: 'Gold/s', income: 'Gold/s', boost: 'Boost', slow: 'Slow' };
const isScenery = (c: number, r: number): boolean => SCENERY_TILES.some(([sc, sr]) => sc === c && sr === r);

export type MachineMode = ReturnType<typeof createMachineMode>;

export function createMachineMode(env: ShellEnv) {
  const view: ViewState = env.view;
  const data = env.data;
  const g = (): GameApi => env.game();
  const mg = (): MachineGame => env.game() as unknown as MachineGame;
  const machines = (): readonly Machine[] => g().machines ?? [];
  const byId = (id: number): Machine | null => machines().find((m) => m.id === id) ?? null;
  const ui = (): void => audio.play('ui');

  let port: MachinePort = makePort(g());
  let portGame: GameApi = g();
  const follow = new Map<number, Plan>();
  let copied: Plan | null = null;
  let run: RunMachines = emptyRunMachines();
  let selM: Machine | null = null;
  let selKey = '';
  let trayKey = '';
  const movedAt = new Map<number, number>();   // machine id -> game.time of its last move
  const pausedTo = new Map<number, number>();  // machine id -> game.time until which a refund holds its weapons
  let lastTap: { t: number; x: number; y: number; id: number } | null = null;
  let moveTargetAt = 0;
  let flashUntil = 0;
  let itemSnooze = -1;          // "Later" on an item pick: not again by itself until a wave after this one
  let epicAuto = false;
  let lastWarm = 0;
  let lastPageTick = 0;
  let cycleAt = -1;
  let itemSheetAt = 0;
  const spendCache = new Map<number, { key: string; v: boolean }>();
  /** canSpend, remembered per machine until its level, nodes or age change (it is asked ten times a second). */
  function spendable(m: Machine): boolean {
    if (m.legacy || m.pointsLeft <= 0) return false;
    const key = `${m.level}|${m.worldAge}|${m.nodes.length}|${m.pointsLeft}`;
    const c = spendCache.get(m.id);
    if (c && c.key === key) return c.v;
    const v = canSpend(m);
    spendCache.set(m.id, { key, v });
    return v;
  }
  const itemGuarded = (): boolean => performance.now() - itemSheetAt < ITEM_GUARD_MS;

  // ---------- small helpers ----------
  const tileSize = (): number => (env.renderer.tile > 0 ? env.renderer.tile : env.canvas.getBoundingClientRect().width / COLS);
  const topPx = (): number => env.renderer.top ?? 0;
  /** One result line; `page`: also inside the machine page (things the page does not say itself). */
  function flash(text: string, tone?: 'gold' | 'warn', page = false): void {
    M.flash.value = { key: env.nextKey(), text, tone, page: page && !!M.page.value };
    flashUntil = performance.now() + FLASH_MS;
  }
  const prefetch = (m: Machine): void => {
    try { (env.renderer as RendererApi & { prefetchMachine?(m: Machine): void }).prefetchMachine?.(m); } catch { /* optional */ }
  };
  const defaultRef = (): string => (data.defaultBuild === '' ? firstDefault() : data.defaultBuild);
  const defaultPlan = (): Plan | null => resolvePlan(defaultRef(), data.builds);
  const nameOf = (m: Machine): string => machineName(m);
  const stepOf = (m: Machine): NextStep | null => {
    const p = follow.get(m.id);
    return p ? planStep(p.nodes, m) : suggestStep(m);
  };
  function touched(m?: Machine | null): void {
    run = noteBoard(run, machines());
    M.version.value++;
    if (m) prefetch(m);
    env.persistRun();
    env.sync();
  }
  /** A machine's weapons stand still (refund, move): seconds left, 0 = firing. */
  function heldFor(m: Machine): number {
    const t = g().time;
    const a = (movedAt.get(m.id) ?? -1e9) + MOVE_PAUSE - t;
    const b = (pausedTo.get(m.id) ?? -1e9) - t;
    return Math.max(0, a, b);
  }

  // ---------- run lifecycle ----------
  /** A new game object is the game now (new run, or a restored one with the record's machine part). */
  function attach(extra?: unknown): void {
    portGame = g();
    port = makePort(portGame);
    follow.clear(); movedAt.clear(); pausedTo.clear(); spendCache.clear();
    copied = null;
    run = emptyRunMachines();
    selM = null; selKey = ''; trayKey = ''; lastTap = null;
    itemSnooze = -1; epicAuto = false;
    const x = extra && typeof extra === 'object' ? extra as RunExtra : null;
    if (x) {
      if (Array.isArray(x.follow)) {
        for (const e of x.follow) {
          if (!Array.isArray(e) || typeof e[0] !== 'number' || !e[1] || typeof e[1] !== 'object') continue;
          const f = e[1] as Partial<FollowSave>;
          const nodes = Array.isArray(f.nodes) ? cleanNodes(f.nodes.filter((n): n is string => typeof n === 'string')) : [];
          if (byId(e[0]) && nodes.length) follow.set(e[0], { ref: typeof f.ref === 'string' ? f.ref : '', name: String(f.name ?? 'Build').slice(0, MAX_BUILD_NAME + 6), nodes });
        }
      }
      run = readRunMachines(x.run);
      if (x.copied && Array.isArray(x.copied.nodes)) {
        const nodes = cleanNodes(x.copied.nodes);
        if (nodes.length) copied = { ref: '', name: String(x.copied.name ?? 'Copied build').slice(0, 30), nodes };
      }
    }
    run = noteBoard({ ...run, built: Math.max(run.built, machines().length) }, machines());
    view.selectedMachine = null;
    view.stashHasItem = false;
    batch(() => {
      M.armed.value = false; M.sel.value = null; M.page.value = null; M.sheet.value = null; M.fit.value = null;
      M.ageBanner.value = null; M.flash.value = null; M.over.value = null;
    });
  }
  /** The machine part of the run record (beside the simulation's snapshot). */
  function exportRun(): unknown {
    const f: [number, FollowSave][] = [];
    for (const [id, p] of follow) if (byId(id)) f.push([id, { name: p.name, ref: p.ref, nodes: [...p.nodes] }]);
    const x: RunExtra = { follow: f, run, copied: copied ? { name: copied.name, ref: '', nodes: [...copied.nodes] } : null };
    return x;
  }
  /** True when a snapshot does not hold the board as it is now (purchases made after it was taken). */
  function stale(snap: unknown): boolean {
    const s = snap as { machines?: { id: number; level: number; nodes: unknown[]; c: number; r: number; legacy?: boolean }[]; perks?: unknown[] } | null;
    if (!s || !Array.isArray(s.machines)) return true;
    const live = machines().filter((m) => !m.legacy);
    const saved = s.machines.filter((m) => m.legacy === false);
    if (saved.length !== live.length) return true;
    for (const m of live) {
      const o = saved.find((x) => x.id === m.id);
      if (!o || o.level !== m.level || o.nodes.length !== m.nodes.length || o.c !== m.c || o.r !== m.r) return true;
    }
    let perks = 0;
    for (const n of g().perks.values()) perks += n;
    let savedPerks = 0;
    if (Array.isArray(s.perks)) for (const e of s.perks) if (Array.isArray(e) && typeof e[1] === 'number') savedPerks += e[1];
    return perks !== savedPerks;
  }
  function figures(): M.OverMachines {
    run = noteBoard(run, machines());
    return { built: run.built, onBoard: machines().length, topLevel: run.topLevel, lanes: mainLanes(run) };
  }

  // ---------- views ----------
  function moduleLine(t: Tower): string {
    const s = t.s;
    if (t.type === 'treasury') {
      const every = s.rate > 0 ? 1 / s.rate : 0;
      return `Pays ${fmt(s.income)} gold every ${every.toFixed(1)} s`;
    }
    if (t.type === 'rally') return `Boosts weapons within ${s.range.toFixed(1)} tiles: +${Math.round(s.buffDmg * 100)}% damage${s.buffRate > 0.001 ? `, +${Math.round(s.buffRate * 100)}% speed` : ''}`;
    const game = g();
    const known = game.dpsKnown ? game.dpsKnown(t) : true;
    const n = game.hitsPerShot ? game.hitsPerShot(t) : 1;
    const reach = !(n > 1) ? '' : !isFinite(n) ? (t.type === 'plague' ? ', everything in its pools' : ', everything in its field') : `, up to ${fmt(Math.floor(n))} targets`;
    const head = known ? `${fmt(game.dps(t))}/s` : `${fmt(s.dmg)} a hit, ${s.rate.toFixed(1)}/s`;
    return `${head}${reach}${t.type === 'snare' ? ` · slows ${Math.round(s.slow * 100)}%` : ''}`;
  }

  function levelView(m: Machine): M.LevelView {
    const game = g();
    const count = M.mul.value === 0 ? Infinity : M.mul.value;
    const q = game.levelQuote!(m, count);
    const one = q.levels > 0 ? q : game.levelQuote!(m, 1);
    const levels = q.levels;
    const n = Math.max(1, levels);
    // what the levels would give, counted for at least one level so a poor player still reads the offer
    const cap = levelCap(m.worldAge);
    const toLevel = m.level + n;
    const od = Math.max(0, toLevel - Math.max(cap, m.level));
    const points = n - od;
    const gives = points > 0 && od > 0 ? `+${pts(points)}, ${od} overdrive` : points > 0 ? `+${pts(points)}` : 'overdrive: power only';
    let then = '';
    const p = follow.get(m.id);
    if (p) {
      // the build as it would stand with the new points
      const st = planStep(p.nodes, { ...m, level: toLevel, pointsLeft: m.pointsLeft + points } as Machine);
      if (st) then = st.state === 'buy' ? `buys ${nodeName(st.node)}` : `${nodeName(st.node)} ${Math.min(st.cost, m.pointsLeft + points)}/${st.cost}`;
    }
    return {
      levels, cost: one.cost, fullCost: one.fullCost, toLevel, points, overdrive: od,
      shortBy: levels > 0 ? 0 : Math.max(0, Math.ceil(one.cost - game.gold)), gives, then,
    };
  }

  function nextView(m: Machine): M.NextView | null {
    const st = stepOf(m);
    if (!st) return null;
    const n = TREE.nodes[st.node];
    if (!n) return null;
    return {
      node: st.node, name: n.name, place: nodePlace(st.node), line: n.line, cost: st.cost, colour: laneColour(n.lane),
      state: st.state, kind: st.kind, reason: st.reason, have: Math.max(0, m.pointsLeft),
    };
  }

  /** What a mastery puts on a machine, in a word: most are weapons; Cryo holds the crowd, Command helps other
   *  weapons, Salvage earns. */
  const KIND_ORDER: readonly M.InstallKind[] = ['weapon', 'control', 'support', 'earner'];
  function installKind(id: TowerId): M.InstallKind {
    return id === 'treasury' ? 'earner' : id === 'rally' ? 'support' : id === 'snare' ? 'control' : 'weapon';
  }
  function panelView(m: Machine): M.PanelView {
    const game = g();
    const mv = game.machineView!(m);
    const lanes = lanesByPoints(m);
    const sheet = port.sheet(m);
    const slots = port.slots(m).map((id): M.SlotView => {
      const d = id ? port.item(id) : null;
      return { id, name: d?.name ?? '', rarity: d?.rarity ?? '', line: d?.line ?? '' };
    });
    let fits = 0;
    const seen = new Set<string>();
    for (const id of port.stash()) { if (!seen.has(id) && port.canFit(m, id).ok) fits++; seen.add(id); }
    const modules = m.modules.map((t): M.ModuleView => {
      const modes = game.modes(t);
      return {
        id: t.id, mastery: t.type, title: laneTitle(t.type), colour: laneColour(t.type), grade: numeral(t.grade ?? 0),
        main: t === m.main, line: moduleLine(t), modes, mode: t.mode,
        modeNote: t.s.bigFirst ? 'Boss first' : modes.length ? '' : t.type === 'snare' ? 'All in range' : t.type === 'rally' ? 'Support' : t.type === 'treasury' ? 'Pays out' : '',
      };
    });
    const p = follow.get(m.id);
    const next = nextView(m);
    const notes: string[] = [];
    const held = heldFor(m);
    if (held > 0 && m.modules.some((t) => t.type !== 'rally' && t.type !== 'treasury')) notes.push(`Its weapons stand still: firing again in ${Math.ceil(held)} s`);
    if (mv.patron < 0.999) notes.push(`A Parts Depot nearby makes its levels ${Math.round((1 - mv.patron) * 100)}% cheaper`);
    // spare points of a one-mastery machine are its Focus (the sheet's own line says how much)
    const focus = sheet.sections.find((x) => x.id === 'machine')?.lines.find((l) => l.key === 'focus');
    if (focus && focus.value > 0 && m.pointsLeft > 0) notes.push(`Focus ${focus.text}: spare points of a one-mastery machine add to its damage`);
    const installs = m.modules.length ? [] : TREE.lanes.map((l) => {
      const node = spineId(l.id, 0);
      const q = game.nodeQuote!(m, node);
      return { mastery: l.id, title: l.title, colour: l.colour, line: l.installs, kind: installKind(l.id), node, cost: q.cost, ok: q.ok };
    }).sort((p, q) => KIND_ORDER.indexOf(p.kind) - KIND_ORDER.indexOf(q.kind)); // what fights comes first
    // a machine that cannot fight says so (a lone Salvage rig or Command uplink; a bare machine)
    const fights = m.modules.some((t) => t.type !== 'rally' && t.type !== 'treasury');
    const warn = !m.modules.length ? 'No mastery yet: it does nothing until you choose one.'
      : fights ? null
        : m.modules.length >= 2 ? 'No weapon: it earns and boosts, it does not fight. Keep fighting machines near it.'
          : m.modules[0].type === 'treasury' ? 'No weapon: it earns gold and does not fight. Add a weapon as its second mastery.'
            : 'No weapon: it boosts weapons near it and does not fight. Add a weapon as its second mastery.';
    return {
      id: m.id, name: nameOf(m),
      sub: `Level ${m.level}${m.overdrive > 0 ? ` (${m.overdrive} overdrive)` : ''} · ${frameName(m.worldAge)}`,
      follow: p ? p.name : null,
      lanes: lanes.map((l) => l.mastery), frame: m.worldAge,
      level: m.level, levelCap: mv.levelCap, overdrive: m.overdrive, points: m.points, pointsLeft: m.pointsLeft, canSpend: spendable(m),
      // the level is in the panel's title line; the rest of the headline, short enough for a thumb's glance
      headline: sheet.headline.filter((l) => l.key !== 'level' && l.key !== 'items').slice(0, 4).map((l) => ({ ...l, label: SHORT_LABEL[l.key] ?? l.label })),
      lv: levelView(m),
      next, planDone: !!p && !next,
      installs, modules,
      pair: m.modules.length >= 2
        ? { name: nameOf(m), line: pairLine(m.modules[0].type, m.modules[1].type), combos: ownedCombos(m).map((c) => ({ name: c.name, line: c.line })) }
        : null,
      modes: game.machineModes!(m), mode: m.mode,
      slots, fits,
      sell: Math.floor(mv.sellValue), sellConfirm: m.level > 1 || m.nodes.length > 0,
      moveCost: game.machineMoveQuote!(m, -1, -1).cost,
      notes, warn,
    };
  }

  function snapSelected(): void {
    if (selM && !machines().includes(selM)) selM = null;
    view.selectedMachine = selM;
    view.selected = selM ? selM.main ?? null : null;
    if (!selM) {
      if (M.sel.value) M.sel.value = null;
      selKey = '';
      return;
    }
    const v = panelView(selM);
    const key = JSON.stringify(v);
    if (key !== selKey) { selKey = key; M.sel.value = v; }
  }

  function snapTray(): void {
    const game = g();
    const q = game.machineQuote!();
    const dp = defaultPlan();
    const round = planRound(mg(), machines());
    const v: M.TrayView = {
      cost: q.cost, afford: q.afford, ok: q.ok, machines: q.machines, full: q.machines >= MAX_MACHINES,
      defaultName: dp ? dp.name : '', defaultLanes: dp ? planLanes(dp.nodes).slice(0, 3) : [],
      starter: !!dp && data.defaultBuild === '',
      round: { buys: round.buys.length, cost: round.cost, machines: round.machines },
    };
    const key = JSON.stringify(v);
    if (key !== trayKey) { trayKey = key; M.tray.value = v; }
  }

  /** Called from the shell's sync (about 10 Hz and after every action). */
  function sync(): void {
    if (g() !== portGame) attach();
    const ms = machines();
    snapTray();
    snapSelected();
    let waiting = 0;
    for (const m of ms) if (spendable(m)) waiting++;
    const stash = port.stash();
    let fittable = 0;
    if (stash.length) {
      const seen = new Set<string>();
      for (const id of stash) {
        if (seen.has(id)) continue;
        seen.add(id);
        if (ms.some((m) => port.canFit(m, id).ok)) fittable += stash.filter((x) => x === id).length;
      }
    }
    view.stashHasItem = fittable > 0;
    batch(() => {
      if (M.pointsWaiting.value !== waiting) M.pointsWaiting.value = waiting;
      if (M.stashCount.value !== stash.length) M.stashCount.value = stash.length;
      if (M.stashFittable.value !== fittable) M.stashFittable.value = fittable;
      if (M.boardCount.value !== ms.length) M.boardCount.value = ms.length;
      if (M.flash.value && performance.now() > flashUntil) M.flash.value = null;
    });
    const pg = M.page.value;
    if (pg && !byId(pg.machineId)) M.page.value = null;
    const ft = M.fit.value;
    if (ft && !port.stash().includes(ft.item.id)) M.fit.value = null;
    // keep the selected machine's art wanted (its modules' forms in its frame)
    const now = performance.now();
    // a page that lets the game run on behind it re-reads prices against the gold about once a second
    if (pg && !data.treePause && now - lastPageTick > 1000) { lastPageTick = now; M.version.value++; }
    if (selM && now - lastWarm > 1000) { lastWarm = now; prefetch(selM); }
  }

  // ---------- selection, arming ----------
  function select(m: Machine | null): void {
    selM = m;
    if (m) { M.armed.value = false; view.ghost = null; }
    snapSelected();
    env.clearSpot();
    if (m && !M.sheet.value) {
      const mm = m;
      requestAnimationFrame(() => requestAnimationFrame(() => env.spot(mm.x, mm.y, () => selM === mm && !M.sheet.value && !M.page.value)));
    }
  }
  function arm(onNow: boolean): void {
    M.armed.value = onNow;
    if (onNow) select(null);
    else view.ghost = null;
  }
  function ghostAt(c: number, r: number, ok: boolean): void {
    view.ghost = { type: 'shooter', c, r, ok, machine: true };
  }

  function whyNot(c: number, r: number): string | null {
    const game = g();
    if (isScenery(c, r)) return 'Scenery: nothing can be built here';
    if (game.machineAt!(c, r)) return 'A machine already stands there';
    if (!game.canBuild(c, r)) return 'That is the road: build beside it';
    const q = game.machineQuote!();
    if (!q.ok) return `The board holds ${MAX_MACHINES} machines: sell one first`;
    if (!q.afford) return `Not enough gold: ${fmt(q.cost)} needed`;
    return null;
  }

  function tryBuild(c: number, r: number): boolean {
    const why = whyNot(c, r);
    if (why) { env.refuse(c, r, why); return false; }
    const game = g();
    const m = game.buildMachine!(c, r);
    if (!m) { audio.play('error'); return false; }
    audio.play('place');
    run.built++;
    const plan = defaultPlan();
    if (plan) {
      follow.set(m.id, plan);
      spendAlong(mg(), m, plan.nodes);
    }
    if (!game.machineQuote!().afford) arm(false);
    // A machine placed empty has a point and nothing to do with it: its panel offers the eight masteries.
    if (m.modules.length === 0) { arm(false); select(m); }
    touched(m);
    return true;
  }

  // ---------- MOVE (a machine to a free tile, or two machines swap) ----------
  function freeTiles(): [number, number][] {
    const out: [number, number][] = [];
    const game = g();
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (game.canBuild(c, r)) out.push([c, r]);
    return out;
  }
  function moveStart(): void {
    const m = selM;
    const game = g();
    if (!m || !game.machineMoveQuote || env.shellModal() || blocking()) return;
    ui();
    let swapMin = Infinity, swapMax = 0;
    for (const o of machines()) if (o !== m) { const q = game.machineSwapQuote!(m, o); swapMin = Math.min(swapMin, q.cost); swapMax = Math.max(swapMax, q.cost); }
    env.clearSpot();
    M.armed.value = false;
    S.move.value = {
      towerId: m.id, name: nameOf(m), moveCost: game.machineMoveQuote(m, -1, -1).cost,
      swapMin: isFinite(swapMin) ? swapMin : 0, swapMax, free: freeTiles(), tile: tileSize(), top: topPx(), target: null,
    };
  }
  function moveEnd(): void { S.move.value = null; view.ghost = null; }
  function moveTap(at: Tile): void {
    const mv = S.move.value;
    const m = mv ? byId(mv.towerId) : null;
    const game = g();
    if (!mv || !m) { moveEnd(); return; }
    if (!at || (at.c === m.c && at.r === m.r)) return;
    const tg = mv.target;
    if (tg && tg.c === at.c && tg.r === at.r) { moveConfirm(); return; }
    const other = game.machineAt!(at.c, at.r);
    let target: NonNullable<S.MoveView['target']>;
    if (other) {
      const q = game.machineSwapQuote!(m, other);
      target = { kind: 'swap', c: at.c, r: at.r, cost: q.cost, afford: q.afford, other: nameOf(other), x: at.c * mv.tile, y: mv.top + at.r * mv.tile };
    } else if (game.canBuild(at.c, at.r)) {
      const q = game.machineMoveQuote!(m, at.c, at.r);
      target = { kind: 'move', c: at.c, r: at.r, cost: q.cost, afford: q.afford, other: null, x: at.c * mv.tile, y: mv.top + at.r * mv.tile };
    } else {
      env.refuse(at.c, at.r, isScenery(at.c, at.r) ? 'Scenery: nothing can be built here' : 'That is the road: move it beside it');
      return;
    }
    ui();
    moveTargetAt = performance.now();
    S.move.value = { ...mv, target };
    ghostAt(at.c, at.r, target.afford);
  }
  function moveConfirm(): void {
    const mv = S.move.value;
    const m = mv ? byId(mv.towerId) : null;
    const tg = mv?.target;
    const game = g();
    if (!mv || !m || !tg || performance.now() - moveTargetAt < MOVE_CONFIRM_MS) return;
    if (!tg.afford) { env.refuse(tg.c, tg.r, `Not enough gold: ${fmt(tg.cost)} needed`); return; }
    const other = tg.kind === 'swap' ? game.machineAt!(tg.c, tg.r) : null;
    const ok = tg.kind === 'swap' ? !!other && !!game.swapMachines!(m, other) : !!game.moveMachine!(m, tg.c, tg.r);
    if (!ok) { audio.play('error'); moveEnd(); env.sync(); return; }
    audio.play('place');
    movedAt.set(m.id, game.time);
    if (other) movedAt.set(other.id, game.time);
    moveEnd();
    select(m);
    touched(m);
  }

  // ---------- items: fitting in the fight ----------
  function fitMarks(item: ItemDef): M.FitView['marks'] {
    const t = tileSize(), top = topPx();
    return machines().filter((m) => port.canFit(m, item.id).ok).map((m) => ({ id: m.id, x: m.c * t, y: top + m.r * t }));
  }
  function fitTarget(item: ItemDef, m: Machine): NonNullable<M.FitView['target']> {
    const chk = port.canFit(m, item.id);
    const offer = chk.ok ? port.itemOffer(m, item.id) : null;
    const changes: M.SheetChange[] = [];
    const added: string[] = [];
    if (offer) {
      // what the item changes on this machine's sheet: its numbers first, then what it newly does
      const d = changedOnly(diffOffer(offer));
      const seen = new Set<string>();
      for (const sec of d.sections) {
        for (const l of sec.lines) {
          // the slot it takes and the gold in the machine are not what the item does
          if (l.tone === 'same' || seen.has(l.label) || (sec.id === 'machine' && /^(slots|slotsFree|gold|items)$/.test(l.key))) continue;
          seen.add(l.label);
          changes.push({ label: sec.mastery && d.sections.filter((x) => x.mastery).length > 1 ? `${laneTitle(sec.mastery)}: ${l.label}` : l.label, before: l.before?.text ?? '–', after: l.after?.text ?? '–', tone: l.tone });
        }
        for (const e of sec.effects) if (e.tone === 'new' && e.effect.source !== 'item') added.push(e.effect.text || e.effect.name);
      }
      for (const l of d.headline) {
        if (l.tone === 'same' || l.key === 'items' || seen.has(l.label) || changes.length >= 4) continue;
        changes.push({ label: l.label, before: l.before?.text ?? '–', after: l.after?.text ?? '–', tone: l.tone });
      }
    }
    return { id: m.id, name: nameOf(m), ok: chk.ok, why: chk.why, idle: chk.idle, changes: changes.slice(0, 4), added: added.slice(0, 2) };
  }
  function fitStart(id: ItemId, machineId?: number): void {
    const item = port.item(id);
    if (!item || !port.stash().includes(id)) return;
    env.dropDrag();
    M.sheet.value = null;
    M.armed.value = false;
    const m = machineId ? byId(machineId) : null;
    if (!m) { select(null); M.page.value = null; }
    M.fit.value = { key: env.nextKey(), item, marks: fitMarks(item), tile: tileSize(), target: m ? fitTarget(item, m) : null };
    moveTargetAt = performance.now();
  }
  function fitTap(at: Tile): void {
    const fv = M.fit.value;
    if (!fv) return;
    const m = at ? g().machineAt!(at.c, at.r) : null;
    if (!m) { if (at) env.refuse(at.c, at.r, 'Tap a machine to fit the item'); return; }
    if (fv.target && fv.target.id === m.id && fv.target.ok) { fitConfirm(); return; }
    ui();
    moveTargetAt = performance.now();
    M.fit.value = { ...fv, target: fitTarget(fv.item, m) };
  }
  function fitConfirm(): void {
    const fv = M.fit.value;
    const m = fv?.target ? byId(fv.target.id) : null;
    if (!fv || !m || !fv.target!.ok || performance.now() - moveTargetAt < MOVE_CONFIRM_MS) return;
    if (!port.fit(m, fv.item.id)) { audio.play('error'); return; }
    audio.play('upgrade');
    M.fit.value = null;
    flash(`${fv.item.name} fitted to ${nameOf(m)}`, 'gold');
    touched(m);
    pumpItems(true);
  }

  // ---------- items: the pick and the stash ----------
  function openItemSheet(epic: boolean, intro = false, last?: { item: ItemDef; canFit: number }): boolean {
    const cards = port.choices();
    if (!cards.length) return false;
    const game = g();
    view.ghost = null;
    env.dropDrag();
    if (intro && !data.perkIntro) { data.perkIntro = true; env.persist(); }
    const waiting = port.picksWaiting();
    M.sheet.value = { kind: 'items', key: env.nextKey(), epic, level: Math.max(1, game.level - game.pendingPerks + 1), cards, more: Math.max(0, waiting - 1), intro, last };
    env.markSheet();
    itemSheetAt = performance.now();
    return true;
  }
  /** Opens the next waiting pick when one should open by itself (or `force`: right after a pick was dealt with). */
  function pumpItems(force = false): boolean {
    if (M.sheet.value || M.fit.value || M.ageBanner.value || M.page.value) return false;
    const game = g();
    const waiting = port.picksWaiting();
    if (waiting <= 0) { epicAuto = false; return false; }
    const epic = port.epicWaiting() > 0; // epic picks come first
    if (force) return openItemSheet(epic);
    if (epic && epicAuto) return openItemSheet(true);
    // Nothing opens by itself while the player is busy with the tray or a machine's panel (a level-up tap may
    // be what earned the pick): the badge counts it and it opens when the panel is closed.
    if (M.armed.value || selM || S.move.value) return false;
    // The very first pick opens by itself (with a line about the badge); after that picks wait under the badge,
    // or open by themselves with the setting "Open perks automatically".
    if (!data.perkIntro) return openItemSheet(epic, true);
    if (data.autoPerks && game.wave !== itemSnooze) return openItemSheet(epic);
    return false;
  }
  function stashRows(forMachine: Machine | null): Extract<M.MSheet, { kind: 'stash' }>['rows'] {
    const rows: Extract<M.MSheet, { kind: 'stash' }>['rows'] = [];
    for (const id of port.stash()) {
      const row = rows.find((r) => r.item.id === id);
      if (row) { row.count++; continue; }
      const item = port.item(id);
      if (!item) continue;
      const fits = forMachine ? (port.canFit(forMachine, id).ok ? 1 : 0) : machines().filter((m) => port.canFit(m, id).ok).length;
      rows.push({ item, count: 1, fits });
    }
    return rows;
  }

  // ---------- builds ----------
  function buildRows(m: Machine | null): M.BuildRow[] {
    const cur = m ? follow.get(m.id) ?? null : null;
    const def = defaultRef();
    const row = (p: Plan, kind: M.BuildRow['kind']): M.BuildRow => ({
      ...p, lanes: planLanes(p.nodes), cost: planCost(p.nodes), left: m ? planLeft(p.nodes, m) : p.nodes.length, kind,
      isDefault: !!p.ref && p.ref === def, starter: kind === 'preset' && !!p.ref && p.ref === firstDefault(), following: !!cur && cur.name === p.name && cur.nodes.length === p.nodes.length,
    });
    const rows: M.BuildRow[] = [];
    if (copied) rows.push(row(copied, 'copied'));
    for (const p of savedPlans(data.builds)) rows.push(row(p, 'saved'));
    for (const p of presetPlans()) rows.push(row(p, 'preset'));
    return rows;
  }
  function openBuilds(m: Machine | null, note = '', error = ''): void {
    const cur = m ? follow.get(m.id) ?? null : null;
    M.sheet.value = {
      kind: 'builds', key: M.sheet.value?.kind === 'builds' ? M.sheet.value.key : env.nextKey(), machineId: m ? m.id : 0, machineName: m ? nameOf(m) : '',
      rows: buildRows(m), following: cur ? cur.name : null,
      canSave: !!m && m.nodes.length > 0 && data.builds.length < MAX_SAVED_BUILDS, note, error,
    };
  }
  function followOn(m: Machine, p: Plan): void {
    follow.set(m.id, p);
    const got = spendAlong(mg(), m, p.nodes);
    if (got.length) audio.play(abilitySound(false));
    flash(got.length ? `Follows ${p.name}: bought ${got.length === 1 ? nodeName(got[0]) : `${got.length} nodes`}` : `Follows ${p.name}`, 'gold');
    touched(m);
  }

  /** Copies a machine's build: for another machine of this run (its builds sheet lists it as "Copied"), and as
   *  a code on the clipboard where the browser allows it. Returns the sentence that says so. */
  function copyOf(m: Machine): string {
    if (!m.nodes.length) return 'Nothing to copy yet: this machine has bought no node';
    const cur = follow.get(m.id);
    copied = cur && planLeft(cur.nodes, m) > 0 ? { ref: '', name: cur.name, nodes: [...cur.nodes] } : planOfMachine(m, nameOf(m));
    try { void navigator.clipboard?.writeText(codeOf(m)).catch(() => { /* blocked: the in-game copy still works */ }); } catch { /* no clipboard */ }
    env.persistRun();
    return `Copied ${copied.name}. Open another machine, tap BUILD, and follow "Copied".`;
  }

  // ---------- the tree and the character page ----------
  function openPage(tab: M.PageTab, m: Machine | null = selM): void {
    if (!m || env.shellModal() || M.sheet.value || M.ageBanner.value) return;
    env.dropDrag();
    view.ghost = null;
    M.armed.value = false;
    if (selM !== m) select(m);
    env.clearSpot();
    M.page.value = { key: env.nextKey(), machineId: m.id, tab };
    env.markSheet();
  }
  const pageMachine = (): Machine | null => { const p = M.page.value; return p ? byId(p.machineId) : null; };

  /** Buys a node by hand (panel, page). `quiet`: no result line (the page says it itself, with its Undo). */
  function buyNode(m: Machine, node: NodeId, quiet = false): boolean {
    const n = TREE.nodes[node];
    if (!n || !g().buyNode!(m, node)) { audio.play('error'); return false; }
    const show = n.kind === 'tier' && !!TIERS[n.tierId as TierId]?.showpiece;
    audio.play(n.kind === 'core' && n.install ? 'place' : abilitySound(show));
    if (!quiet) flash(`${n.kind === 'core' && n.install ? 'Installed' : 'Bought'} ${n.name}: ${pts(g().nodeQuote!(m, node).cost)}`, 'gold');
    touched(m);
    return true;
  }
  function refundNode(m: Machine, node: NodeId): boolean {
    const game = g();
    const q = game.nodeQuote!(m, node);
    if (!q.refundable || !game.refundNode!(m, node)) { audio.play('error'); return false; }
    audio.play('sell');
    if (q.refundPause > 0) pausedTo.set(m.id, Math.min(game.time + 10, Math.max(game.time, pausedTo.get(m.id) ?? 0) + q.refundPause));
    flash(`Refunded ${nodeName(node)}: ${pts(q.cost)} back${q.refundPause > 0 ? ` · its weapons pause ${q.refundPause} s` : ''}`, q.refundPause > 0 ? 'warn' : undefined, true);
    touched(m);
    return true;
  }
  function buyLevels(m: Machine, count: number): number {
    const n = g().buyLevel!(m, count);
    if (n <= 0) { audio.play('error'); return 0; }
    audio.play('upgrade');
    const p = follow.get(m.id);
    const got = p ? spendAlong(mg(), m, p.nodes) : [];
    if (got.length) flash(`Level ${m.level}: ${got.map(nodeName).slice(0, 2).join(', ')}${got.length > 2 ? ` and ${got.length - 2} more` : ''}`, 'gold', true);
    touched(m);
    return n;
  }

  /** Takes the item of a slot off (panel's stash sheet, the page): back to the stash, with the pause it costs. */
  function takeOff(m: Machine, slot: number): boolean {
    const id = port.slots(m)[slot];
    const item = id ? port.item(id) : null;
    const pause = id ? port.takeOffPause(m, slot) : 0;
    if (!id || !port.takeOff(m, slot)) { audio.play('error'); return false; }
    audio.play('sell');
    if (pause > 0) pausedTo.set(m.id, Math.max(g().time, pausedTo.get(m.id) ?? 0) + pause);
    flash(`${item?.name ?? 'Item'} is back in the stash${pause > 0 ? ` · its weapons pause ${pause} s` : ''}`, pause > 0 ? 'warn' : undefined, pause > 0);
    touched(m);
    const sh = M.sheet.value;
    if (sh && sh.kind === 'stash') M.sheet.value = { ...sh, rows: stashRows(sh.forMachine ? byId(sh.forMachine) : null) };
    return true;
  }
  /** Fits an item straight from the page (its window showed the change and asked). */
  function fitItem(m: Machine, id: ItemId, slot?: number): boolean {
    if (!port.fit(m, id, slot)) { audio.play('error'); return false; }
    audio.play('upgrade');
    touched(m);
    return true;
  }

  // ---------- the world age ----------
  function onWorldAge(defeated: string | null, broke: boolean): void {
    const game = g();
    const age = game.masteryAge ?? 0;
    const rules = MASTERY_RULES;
    const cols: number[] = [];
    rules.gradeAge.forEach((a, i) => { if (a === age) cols.push(i); });
    const lines: string[] = [];
    if (cols.length) lines.push(`${cols.length === 1 ? 'Grade' : 'Grades'} ${cols.map((c) => numeral(c)).join(cols.length === 2 ? ' and ' : ', ')} of every mastery ${cols.length === 1 ? 'is' : 'are'} open.`);
    lines.push(`A machine can now hold ${levelCap(age)} points. Every machine wears the ${frameName(age)}.`);
    let points = 0, holders = 0, spendable = 0;
    for (const m of machines()) {
      if (m.legacy || m.pointsLeft <= 0) continue;
      points += m.pointsLeft; holders++;
      if (follow.has(m.id)) spendable += m.pointsLeft;
    }
    if (points > 0) lines.push(`${pts(points)} wait on ${holders} ${holders === 1 ? 'machine' : 'machines'}: overdrive levels became points.`);
    lines.push(`The swarm marches as ${masteryAgeName(age)} units, and it is tougher.`);
    const wa = game.worldAge;
    if (wa < 5) lines.push(`Next age boss: the ${AGES[wa].boss} on wave ${clockLastWave(env.clock(), wa)}.`);
    else lines.push(`From here it is endless: a Harvester every ${env.clock().ageWaves} waves.`);
    M.page.value = null;
    M.fit.value = null;
    M.ageBanner.value = { key: env.nextKey(), age, defeated, broke, lines, spendable };
    env.markSheet();
    itemSheetAt = performance.now(); // the banner too opens by itself, perhaps under a tapping finger
    M.version.value++;
  }

  // ---------- input ----------
  function track(d: DragLike, e: PointerEvent): void {
    const at = env.tileAt(e.clientX, e.clientY);
    const mv = S.move.value;
    if (mv && d.kind === 'board' && d.moved) {
      if (at) ghostAt(at.c, at.r, g().canBuild(at.c, at.r) || !!g().machineAt!(at.c, at.r));
      return;
    }
    if (!M.armed.value) return;
    if (at && (d.kind === 'board' || d.moved)) { d.reached = true; ghostAt(at.c, at.r, !whyNot(at.c, at.r)); }
    else view.ghost = null;
  }

  function pointerUp(d: DragLike, at: Tile, e: PointerEvent): void {
    const game = g();
    const mvNow = S.move.value;
    if (mvNow?.target) ghostAt(mvNow.target.c, mvNow.target.r, mvNow.target.afford);
    if (d.kind === 'tray') {
      if (M.armed.value && d.reached && at) tryBuild(at.c, at.r);
      else if (!d.moved && d.wasArmed) { arm(false); ui(); }
      return;
    }
    if (mvNow) { moveTap(at); return; }
    if (M.fit.value) { if (!d.moved) fitTap(at); return; }
    if (!at) return;
    const m = game.machineAt!(at.c, at.r);
    if (M.armed.value) {
      if (m && !d.moved) { select(m); ui(); return; }
      tryBuild(at.c, at.r);
      return;
    }
    if (d.moved) return;
    if (m !== selM) ui();
    lastTap = m ? { t: performance.now(), x: e.clientX, y: e.clientY, id: m.id } : null;
    select(m);
  }

  /** A second tap right where a machine was just tapped opens its tree, whatever slid under the finger in
   *  between (the panel, the shifted board). Called by the shell for every pointerdown, before its input guard;
   *  true = the tap is used up. */
  function doubleTap(e: PointerEvent): boolean {
    const lt = lastTap;
    if (!lt || !e.isPrimary) return false;
    lastTap = null;
    if (performance.now() - lt.t > DOUBLE_TAP_MS || Math.hypot(e.clientX - lt.x, e.clientY - lt.y) > DOUBLE_TAP_PX) return false;
    const m = byId(lt.id);
    if (!m || selM !== m || S.move.value || M.fit.value || M.sheet.value || M.page.value || env.shellModal()) return false;
    openPage('tree', m);
    return !!M.page.value;
  }

  function trayDown(e: PointerEvent): DragLike | null {
    if (!e.isPrimary || !env.canPlay()) return null;
    if (e.pointerType === 'mouse' && e.button !== 0) return null;
    if (S.move.value || M.fit.value) return null;
    const wasArmed = M.armed.value;
    if (!wasArmed) {
      const q = g().machineQuote!();
      if (!q.afford) {
        audio.play('error');
        S.refusal.value = { key: env.nextKey(), text: q.ok ? `Not enough gold: a machine costs ${fmt(q.cost)} now` : `The board holds ${MAX_MACHINES} machines: sell one first`, x: -99, y: -99, s: 0 };
        return null;
      }
      arm(true);
      ui();
    }
    const el = e.target as Element | null;
    try { if (el && el.hasPointerCapture?.(e.pointerId)) el.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    return { kind: 'tray', wasArmed, moved: false, reached: false };
  }

  /** Escape: closes the topmost thing of the machine game; false when there was nothing. */
  function escape(): boolean {
    if (S.move.value) { moveEnd(); return true; }
    if (M.fit.value) { M.fit.value = null; return true; }
    if (M.sheet.value) { actions.closeSheet(); return true; }
    if (M.ageBanner.value) { actions.closeAgeBanner(false); return true; }
    if (M.page.value) { actions.closePage(); return true; }
    if (M.armed.value) { arm(false); return true; }
    if (selM) { select(null); return true; }
    return false;
  }

  /** Board input is blocked and nothing else may open (a sheet, the age banner, a full page). */
  const blocking = (): boolean => !!(M.sheet.value || M.ageBanner.value || M.page.value);
  /** The simulation stands still: an item pick or the banner, choosing a machine for an item, and, while the
   *  setting says so (Panels PAUSE / LIVE), every machine sheet: its panel, its tree and character page, the
   *  builds and the stash. One setting for all of them: nothing is lost behind what the player reads. */
  const sheetPauses = (s: M.MSheet): boolean => s.kind === 'items' || s.kind === 'picked' || data.treePause;
  const pausing = (): boolean => !!((M.sheet.value && sheetPauses(M.sheet.value)) || M.ageBanner.value || M.fit.value || ((M.page.value || selM) && data.treePause));

  // ---------- actions for the components ----------
  const actions: M.MachineActions = {
    trayDown() { /* the shell installs the pointer handler: it owns the drag */ },
    trayKey() {
      if (!env.canPlay()) return;
      if (M.armed.value) { arm(false); ui(); return; }
      if (!g().machineQuote!().afford) { audio.play('error'); return; }
      arm(true); ui();
    },
    disarm() { ui(); arm(false); },
    levelAll() {
      if (!env.canPlay() || S.move.value || M.fit.value) return;
      const r = levelRound(mg(), machines(), (m) => follow.get(m.id)?.nodes ?? null);
      if (r.levels === 0 && r.nodes === 0) { audio.play('error'); flash('Not enough gold for any level', 'warn'); return; }
      audio.play('upgrade');
      flash(`${r.levels} ${r.levels === 1 ? 'level' : 'levels'} for ${fmt(r.gold)} gold${r.nodes ? ` · ${r.nodes} ${r.nodes === 1 ? 'node' : 'nodes'} bought along the builds` : ''}`, 'gold');
      touched(selM);
    },
    openDefaultBuild() {
      if (!env.canPlay()) return;
      ui();
      arm(false);
      openBuilds(null);
      env.markSheet();
    },
    closePanel() { ui(); select(null); },
    respot() {
      // marks drawn in px over the board (fit, move) follow a board that changed its size
      const size = tileSize();
      const f0 = M.fit.value;
      if (f0 && f0.tile !== size) M.fit.value = { ...f0, marks: fitMarks(f0.item), tile: size };
      const mv = S.move.value;
      if (mv && mv.tile !== size) S.move.value = { ...mv, tile: size, top: topPx(), target: null }; // the chosen tile is tapped again
      const fv = M.fit.value;
      const t = fv?.target ? byId(fv.target.id) : null;
      if (t) { env.spot(t.x, t.y, () => M.fit.value?.target?.id === t.id); return; }
      if (fv || S.move.value) { env.clearSpot(); return; }
      const mm = selM;
      if (!mm) { env.clearSpot(); return; } // nothing stands over the board any more: it slides back
      if (!M.sheet.value && !M.page.value) env.spot(mm.x, mm.y, () => selM === mm && !M.sheet.value && !M.page.value);
    },
    setMul(m) { ui(); M.mul.value = m; snapSelected(); },
    levelUp() {
      const m = selM;
      if (!m || env.shellModal() || M.sheet.value) return;
      buyLevels(m, M.mul.value === 0 ? Infinity : M.mul.value);
    },
    buyNext() {
      const m = selM;
      if (!m || env.shellModal() || M.sheet.value) return;
      const st = stepOf(m);
      if (!st || st.state !== 'buy') { audio.play('error'); return; }
      if (!buyNode(m, st.node)) return;
      // a followed build goes on for as long as the points last: one tap, not one per node
      const p = follow.get(m.id);
      if (p) { const more = spendAlong(mg(), m, p.nodes); if (more.length) touched(m); }
    },
    install(node) {
      const m = selM;
      if (!m || env.shellModal() || M.sheet.value) return;
      buyNode(m, node);
    },
    setMode(mode) {
      const m = selM;
      if (!m) return;
      g().setMachineMode!(m, mode);
      ui();
      touched(m);
    },
    cycleModuleMode(moduleId) {
      const m = selM;
      const t = m?.modules.find((x) => x.id === moduleId);
      if (!m || !t) return;
      const modes = g().modes(t);
      if (!modes.length) return;
      // a tap that lands within the guard time of the last one is the same tap (touch + compatibility click)
      const now = performance.now();
      if (now - cycleAt < 120) return;
      cycleAt = now;
      g().setMode(t, modes[(modes.indexOf(t.mode) + 1) % modes.length]);
      ui();
      touched(m);
    },
    openPage(tab) { ui(); openPage(tab); },
    closePage() {
      if (!M.page.value) return;
      ui();
      M.page.value = null;
      env.sync();
      if (selM) { const mm = selM; requestAnimationFrame(() => requestAnimationFrame(() => env.spot(mm.x, mm.y, () => selM === mm && !M.sheet.value && !M.page.value))); }
    },
    setPageTab(tab) { const p = M.page.value; if (p && p.tab !== tab) M.page.value = { ...p, tab }; },
    openBuilds() {
      const m = pageMachine() ?? selM;
      if (!m || env.shellModal()) return;
      ui();
      openBuilds(m);
      env.markSheet();
    },
    followPlan(ref, index) {
      const sh = M.sheet.value;
      if (!sh || sh.kind !== 'builds' || env.sheetGuarded()) return;
      const row = sh.rows[index];
      if (!row || row.ref !== ref) return;
      const p: Plan = { ref: row.ref, name: row.name, nodes: row.nodes, story: row.story };
      const m = sh.machineId ? byId(sh.machineId) : null;
      if (!m) {
        // from the tray: the build new machines follow
        if (!p.ref) return;
        data.defaultBuild = p.ref; env.persist(); ui();
        M.sheet.value = null;
        flash(`New machines follow ${p.name}`, 'gold');
        env.sync();
        return;
      }
      M.sheet.value = null;
      followOn(m, p);
    },
    stopFollowing() {
      const sh = M.sheet.value;
      const m = sh && sh.kind === 'builds' && sh.machineId ? byId(sh.machineId) : selM;
      if (!m) {
        if (sh && sh.kind === 'builds') { data.defaultBuild = 'none'; env.persist(); ui(); M.sheet.value = null; flash('New machines are placed empty'); env.sync(); }
        return;
      }
      if (!follow.has(m.id)) return;
      follow.delete(m.id);
      ui();
      M.sheet.value = null;
      flash(`${nameOf(m)} follows no build now`);
      touched(m);
    },
    setDefault(ref) {
      data.defaultBuild = defaultRef() === ref ? 'none' : ref;
      env.persist(); ui();
      const sh = M.sheet.value;
      if (sh && sh.kind === 'builds') openBuilds(sh.machineId ? byId(sh.machineId) : null);
      env.sync();
    },
    pasteCode(text) {
      const sh = M.sheet.value;
      if (!sh || sh.kind !== 'builds') return;
      const m = sh.machineId ? byId(sh.machineId) : null;
      const r = planFromCode(text);
      if (!r.ok) { audio.play('error'); openBuilds(m, '', r.error); return; }
      if (!m) {
        // a pasted build as the default has to be kept: save it under a name first
        copied = { ...r.plan, name: 'Pasted build' };
        ui();
        openBuilds(null, 'Pasted. Open a machine and follow it, or save it from there to make it the default.');
        return;
      }
      M.sheet.value = null;
      followOn(m, r.plan);
    },
    saveBuild(name) {
      const sh = M.sheet.value;
      const m = sh && sh.kind === 'builds' && sh.machineId ? byId(sh.machineId) : null;
      if (!m) return;
      const clean = name.replace(/[\u0000-\u001f]/g, '').trim().slice(0, MAX_BUILD_NAME);
      if (!clean) { audio.play('error'); openBuilds(m, '', 'Give the build a name first.'); return; }
      if (data.builds.length >= MAX_SAVED_BUILDS) { audio.play('error'); openBuilds(m, '', `You can keep ${MAX_SAVED_BUILDS} builds: delete one first.`); return; }
      // the build is what the machine follows when that is not yet a kept one, else what it has bought, in order
      const cur = follow.get(m.id);
      const nodes = cur && !cur.ref && planLeft(cur.nodes, m) > 0 ? [...cur.nodes] : [...m.nodes];
      if (!nodes.length) { audio.play('error'); openBuilds(m, '', 'This machine has bought nothing yet.'); return; }
      const b: SavedBuild = { id: `b${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, name: clean, nodes };
      data.builds = [b, ...data.builds.filter((x) => x.name !== clean)].slice(0, MAX_SAVED_BUILDS);
      env.persist();
      follow.set(m.id, { ref: savedRef(b.id), name: clean, nodes: cleanNodes(nodes) });
      audio.play('upgrade');
      openBuilds(m, `Saved as "${clean}". Tap the star to give it to every new machine.`);
      touched(m);
    },
    deleteBuild(ref) {
      const id = ref.replace(/^saved:/, '');
      if (!data.builds.some((b) => b.id === id)) return;
      data.builds = data.builds.filter((b) => b.id !== id);
      if (data.defaultBuild === ref) data.defaultBuild = 'none';
      env.persist(); ui();
      const sh = M.sheet.value;
      if (sh && sh.kind === 'builds') openBuilds(sh.machineId ? byId(sh.machineId) : null, 'Deleted. Machines that follow it keep following.');
      env.sync();
    },
    copyBuild() {
      const m = pageMachine() ?? selM;
      if (!m) return;
      if (!m.nodes.length) { audio.play('error'); flash('Nothing to copy yet: this machine has bought no node', 'warn'); return; }
      ui();
      flash(copyOf(m), 'gold');
    },
    move() { moveStart(); },
    sell() {
      const m = selM;
      if (!m || env.shellModal() || M.sheet.value) return;
      const v = g().sellMachine!(m);
      audio.play('sell');
      follow.delete(m.id);
      M.page.value = null;
      select(null);
      flash(`Sold for ${fmt(v)} gold`);
      touched(null);
    },
    nextWithPoints() {
      if (!env.canPlay() || S.move.value || M.fit.value) return;
      const list = machines().filter((m) => spendable(m));
      if (!list.length) return;
      const cur = selM ? list.indexOf(selM) : -1;
      ui();
      select(list[(cur + 1) % list.length]);
    },
    closeSheet() {
      const sh = M.sheet.value;
      if (!sh) return;
      if (sh.kind === 'items') { if (sh.epic) epicAuto = false; else itemSnooze = g().wave; }
      ui();
      M.sheet.value = null;
      env.sync();
    },
    openItems() {
      if (env.shellModal() || M.sheet.value || M.ageBanner.value || M.fit.value || g().over) return;
      ui();
      M.page.value = null;
      if (port.picksWaiting() > 0) openItemSheet(port.epicWaiting() > 0);
    },
    pickItem(id) {
      const sh = M.sheet.value;
      if (!sh || sh.kind !== 'items' || env.sheetGuarded() || itemGuarded()) return;
      const item = sh.cards.find((c) => c.id === id);
      if (!item || !port.pick(id)) { audio.play('error'); return; }
      audio.play('perk');
      const more = port.picksWaiting();
      if (item.kind === 'fit' && port.stash().includes(item.id)) {
        const canFit = machines().filter((m) => port.canFit(m, item.id).ok).length;
        // More picks wait: the next three cards come up at once (one tap a pick), and the item just taken can
        // still be fitted from there. The last pick of the queue asks "fit it now, or keep it" as before.
        M.sheet.value = null;
        if (!(more > 0 && openItemSheet(port.epicWaiting() > 0, false, { item, canFit }))) {
          M.sheet.value = { kind: 'picked', key: env.nextKey(), item, more, canFit };
          env.markSheet();
        }
      } else {
        flash(`${item.name}: ${item.line}`, 'gold');
        M.sheet.value = null;
        if (!pumpItems(true)) M.sheet.value = null;
      }
      env.persistRun();
      env.sync();
    },
    laterItems() {
      const sh = M.sheet.value;
      if (!sh || sh.kind !== 'items' || env.sheetGuarded() || itemGuarded()) return;
      if (sh.epic) epicAuto = false; else itemSnooze = g().wave;
      ui();
      M.sheet.value = null;
      env.sync();
    },
    fitNow(id, machineId) {
      if (env.sheetGuarded()) return;
      ui();
      fitStart(id, machineId);
    },
    keepItem() {
      const sh = M.sheet.value;
      if (!sh || sh.kind !== 'picked' || env.sheetGuarded()) return;
      ui();
      M.sheet.value = null;
      pumpItems(true);
      env.sync();
    },
    openStash(machineId) {
      if (env.shellModal() || M.ageBanner.value || M.fit.value || g().over) return;
      const m = machineId ? byId(machineId) : null;
      ui();
      M.sheet.value = { kind: 'stash', key: env.nextKey(), rows: stashRows(m), forMachine: m ? m.id : 0, forName: m ? nameOf(m) : '' };
      env.markSheet();
    },
    useItem(id) {
      if (env.sheetGuarded() || !port.use(id)) { audio.play('error'); return; }
      audio.play('perk');
      M.sheet.value = null;
      touched(selM);
    },
    takeOff(slot) {
      const m = pageMachine() ?? selM;
      if (m) takeOff(m, slot);
    },
    fitConfirm() { fitConfirm(); },
    fitCancel() {
      if (!M.fit.value) return;
      ui();
      M.fit.value = null;
      pumpItems(true);
      env.sync();
    },
    closeAgeBanner(spend) {
      const b = M.ageBanner.value;
      if (!b || env.sheetGuarded() || itemGuarded()) return;
      ui();
      M.ageBanner.value = null;
      if (spend) {
        let n = 0;
        for (const m of machines()) { const p = follow.get(m.id); if (p) n += spendAlong(mg(), m, p.nodes).length; }
        if (n) { audio.play(abilitySound(false)); flash(`${n} ${n === 1 ? 'node' : 'nodes'} bought along the builds`, 'gold'); }
        touched(selM);
      }
      env.sync();
    },
    ageInfo() {
      const age = g().masteryAge ?? 0;
      const rules = MASTERY_RULES;
      const open = rules.gradeAge.map((a, i) => (a <= age ? i : -1)).filter((i) => i >= 0);
      const nextAge = age + 1 < rules.worldAges.length ? age + 1 : -1;
      const nextCols = nextAge < 0 ? [] : rules.gradeAge.map((a, i) => (a === nextAge ? i : -1)).filter((i) => i >= 0);
      const wa = g().worldAge;
      ui();
      env.notice(`${rules.worldAges[age].name}: grades I to ${numeral(open[open.length - 1] ?? 0)} are open and a machine holds ${levelCap(age)} points.`
        + (nextAge < 0 ? ' This is the last age.' : ` After wave ${clockLastWave(env.clock(), wa)}: the ${rules.worldAges[nextAge].name}, grade${nextCols.length === 1 ? '' : 's'} ${nextCols.map((c) => numeral(c)).join(' and ')}, ${levelCap(nextAge)} points.`), 7000);
    },
    setTreePause(onNow) { data.treePause = onNow; env.persist(); ui(); },
  };
  M.setActions(actions);

  return {
    attach, exportRun, stale, figures, sync, select, track, pointerUp, doubleTap, trayDown, escape, blocking, pausing,
    onWorldAge, pumpItems, moveConfirm, moveEnd,
    /** The tree / page host buys, refunds and levels through these. */
    host: {
      machine: pageMachine,
      buyNode: (m: Machine, node: NodeId) => buyNode(m, node, true),
      refundNode, buyLevels, fitItem, takeOff,
      /** "Follow" in the page: the way to a node as a plan (Next buys it step by step), or stop (null). */
      follow: (m: Machine, nodes: readonly NodeId[] | null, name?: string) => {
        if (!nodes) { if (follow.delete(m.id)) touched(m); return; }
        const plan = cleanNodes([...nodes]);
        if (!plan.length) return;
        follow.set(m.id, { ref: '', name: (name ?? 'Route').slice(0, MAX_BUILD_NAME + 6), nodes: plan });
        touched(m);
      },
      copy: (m: Machine): string => copyOf(m),
      paste: (m: Machine, code: string): string => {
        const r = planFromCode(code);
        if (!r.ok) { audio.play('error'); return r.error; }
        follow.set(m.id, r.plan);
        const got = spendAlong(mg(), m, r.plan.nodes);
        if (got.length) audio.play(abilitySound(false));
        touched(m);
        return got.length ? `It follows the pasted build: bought ${got.length} ${got.length === 1 ? 'node' : 'nodes'}` : 'It follows the pasted build';
      },
      port: () => port, planOf: (m: Machine) => follow.get(m.id) ?? null, stepOf,
      nodeQuote: (m: Machine, node: NodeId) => g().nodeQuote!(m, node),
      levelQuote: (m: Machine, count: number) => g().levelQuote!(m, count),
      gold: () => Math.floor(g().gold),
    },
    /** An epic pick was queued. One that a level-up tap just earned (the first machine at level 10, 20 ...)
     *  waits under the badge with a line that says so: a sheet must not open under a tapping finger. Any other
     *  (a Prototype finished) opens by itself as before. */
    onEpic(source: string) {
      if (source === 'level') flash(M.page.value ? 'An epic item waits under the ✦ badge, back on the board' : 'An epic item waits: tap the ✦ badge to choose it', 'gold', true);
      else epicAuto = true;
    },
    selected: () => selM,
    armed: () => M.armed.value,
  };
}

export type { TowerId };
