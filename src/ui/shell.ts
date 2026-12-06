// App shell: game loop, canvas sizing, board input, pause/visibility, saving, and the wiring of
// Game + Fx + Renderer + audio + the Preact UI. Entry point is src/main.ts.
//
// Ages and abilities (BUILD.md, BUILD_PLAN.md sections 3-4, FINAL.md sections 4-5) live here as
// controller actions: the Advance button (with the remembered plan as a one-tap), the pick sheet
// (advance, build pick, banked pick, change of the last pick), the order of sheets (ability pick, then
// the epic perk of a new tech level, then waiting level-up perks in the gap between waves), the world-age
// and tech-level moments, and the reference page. The game is paused while a sheet, banner or the
// reference page is open; the simulation never pauses itself.
import { h, render } from 'preact';
import { batch, effect } from '@preact/signals';
import './style.css';
import './ages/ages.css';
import { App } from './App';
import * as S from './store';
import type { BuyMul, PerkCard, SelView, ShareRow, SheetView } from './store';
import { shardsFor, metaCost, metaDefs, towerOrder, fmt, tdef, waveTraits } from './data';
import { ABILITY_DATA, familyOf, SLOT_OF, slotIx } from './abilityData';
import { cardSegments, fillCardNumbers } from './ages/cardNumbers';
import type { CardNumberSeg, PathSlot, PickOffer, TowerView, TrackView, AdvanceView } from './ages/types';
import { clearRun, load, loadRun, save, saveRun, type PlanSlot, type RunRecord, type RunSlot, type Speed } from '../save';
import './machines/machines.css';
import * as M from './machines/store';
import { machineModeWanted } from './machines/mode';
import { createMachineMode, type MachineMode } from './machines/controller';
import { mainLanes, readRunMachines } from './machines/logic';
import { setPageHost } from './machines/MachinePages';
import { sizeOf, watchSize } from './measure';
import { hasMachineApi } from './machines/port';
import { audio } from '../audio';
import { appendRun } from '../site/shared/runs';
import { abandonedRunEntry, endedRunEntry } from './runRecord';
// world_age and tech_level are played by the game itself; the shell plays Advance and the ability pick.
import { abilitySound, advanceSound, pickReadySound } from '../audio-map';
import { COLS, MOVE_PAUSE, OVERTIME_MUL, ROWS, SCENERY_TILES } from '../config';
import { AGES, AGE_IDS, CLOCK_MASTERY, FAMILIES, UPGRADES_PER_AGE, WORLD_CLOCK, clockLastWave, formName } from '../data/ages';
import { FAMILY_ABILITIES, TIERS, tierAt, type TierId } from '../data/abilities';
import { cardLine } from '../abilities/cards';
import type {
  AgeIx, FxApi, GameApi, GameEvent, GameOptions, MetaId, PathIx, PickCard, RendererApi, TargetMode, Tower, TowerId, Track,
  ViewState,
} from '../types';

export interface Impl {
  /** `fromSave` (static, added with run saves): a validated restore, null for a bad, old or foreign save. */
  Game: (new (opts: GameOptions) => GameApi) & { fromSave?(save: unknown, opts?: GameOptions): GameApi | null };
  Fx: new () => FxApi;
  Renderer: new (canvas: HTMLCanvasElement, fx: FxApi, view: ViewState) => RendererApi;
}

const STEP = 1 / 60;
const MAX_DPR = 2;
const MIN_TILE = 18; // CSS px per tile below which a sideways phone is asked to rotate
// What may scroll under a finger (everything else is pinned: no rubber band, no page drag).
const SCROLLERS = '.scroll, .ag-pn-body, .ag-ref-body, .ag-detail-body, .ag-tabs, .ag-cards, .sheet-scroll, .ov-scroll, .ov-over, .ov-pause, .ov-perk, .ov-title, .ov-banner > *, .menu, .mp';
const SPOT_FLASH_ROOM = 40; // CSS px above an open machine panel where its result line appears: the selected machine stays clear of it
const SIDE_BAND = 48; // CSS px kept free on each side of the board for the badges of a very short screen (machine game)
// When a choice sheet (re)appears, ignore taps on it for a moment: a double tap (or a tap meant for
// the button underneath) would otherwise take a card nobody has read.
const SHEET_GUARD_MS = 250;
// Input guard (one tap never acts on two things): whenever a panel, sheet, banner, menu or bar appears, every
// click, and every pointerdown off the board, is swallowed until the touches down at that moment have lifted
// and this long has passed. The browser's compatibility click after a tap is the usual victim.
const INPUT_GUARD_MS = 250; // equal to the appear animations (style.css): a control is live when it is fully shown
const TOAST_MS = 4000;
// PLAY tapped while the first board is still on its way: wait at most this long for it, then start with
// the stand-in board (a connection that slow would otherwise keep the player on the title forever).
const START_WAIT_MS = 12000;

const sum3 = (p: readonly number[]): number => p[0] + p[1] + p[2];
const pathLen = (type: TowerId, p: number): number => FAMILY_ABILITIES[type].paths[p].tiers.length;
const ageName = (a: number): string => AGES[Math.max(0, Math.min(5, a))].name.replace(/ Age$/, '');

/** Beside a DPS figure (single target), how many enemies one shot reaches now; never multiplied with it. */
function withReach(segs: CardNumberSeg[], reach: string): CardNumberSeg[] {
  if (!reach || !segs.some((sg) => sg.kind === 'change' && /^dps$/i.test(sg.label.trim()))) return segs;
  return [...segs, { kind: 'text', text: `DPS is per target; now ${reach}` }];
}

/** withDps: the sheet shows DPS figures at all (false on every card as soon as one card's figure is unknown). */
function segsOf(card: PickCard | null, withDps: boolean): CardNumberSeg[] {
  if (!card || !card.tierId) return [];
  const segs = cardSegments(card.numbers);
  const b = card.before.dps; const a = card.after.dps;
  const known = withDps && card.before.dpsKnown !== false && card.after.dpsKnown !== false;
  // dpsKnown false: the build's damage per second is not an honest sum (bounces, volleys...): no DPS figure,
  // not even the one a card template prints.
  // Targets per shot (StatView.hits) beside the DPS, never multiplied into it: only where the tier changes it.
  const tail: CardNumberSeg[] = [];
  const hb = card.before.hits, ha = card.after.hits;
  if (hb !== undefined && ha !== undefined && hb !== ha && (hb > 1 || ha > 1) && !/target/i.test(card.numbers)) {
    const n = (v: number) => (isFinite(v) ? fmt(Math.floor(v)) : 'all');
    tail.push({ kind: 'change', label: 'Up to', before: n(hb), after: `${n(ha)} targets`, dir: ha < hb ? 'loss' : 'gain' });
  }
  if (!known) return [...segs.filter((sg) => !(sg.kind === 'change' && /^dps$/i.test(sg.label.trim()))), ...tail];
  if (known && b > 0 && a > 0 && Math.abs(a - b) / b > 0.005 && !/dps/i.test(card.numbers)) {
    segs.push({ kind: 'change', label: 'DPS', before: fmt(b), after: fmt(a), dir: a < b ? 'loss' : 'gain' });
  }
  return [...segs, ...tail];
}

export function startApp(impl: Impl): void {
  const data = load();
  audio.setEnabled(data.sound);
  S.saveData.value = { ...data };
  S.speed.value = data.speed;

  // Inside the website the machine game is served at .../play/ and the classic tower game at .../classic/, beside
  // the landing page; the standalone page (the artifact) never is, so nothing is fetched or shown there. Confirmed
  // by the site's leaderboard page existing. Both then offer the way back (Website) on title, pause and game over.
  try {
    if (/\/(play|classic)\/(index\.html)?$/.test(location.pathname) && typeof fetch === 'function') {
      fetch('../leaderboard/', { method: 'HEAD' }).then((r) => { if (r.ok) S.inSite.value = true; }, () => { /* standalone */ });
    }
  } catch { /* no location: standalone */ }

  const root = document.getElementById('app')!;
  // The root's real size drives the layout (classes hs / hv, --app-h): set before the first render.
  watchSize(root);
  render(h(App, null), root);

  const canvas = document.getElementById('board-canvas') as HTMLCanvasElement;
  const boardEl = document.getElementById('board') as HTMLElement;
  const view: ViewState = { selected: null, ghost: null, quality: data.quality };
  const fx = new impl.Fx();
  const renderer = new impl.Renderer(canvas, fx, view);
  // The sprite renderer draws half a tile of margin above and below the 10 x 14 grid (BUILD.md 13).
  const margin = 'top' in renderer;
  const viewRows = ROWS + (margin ? 1 : 0);
  const sfx = (name: Parameters<typeof audio.play>[0], opts?: Parameters<typeof audio.play>[1]) => audio.play(name, opts);
  const sound = (name: string) => audio.play(name as Parameters<typeof audio.play>[0]);

  // The world clock of new runs: the game's (WORLD_CLOCK). Dev and QA builds can try the rework's clock with
  // ?clock=mastery. The HUD counts every age with S.clock, never with fixed numbers.
  let runClock = WORLD_CLOCK;
  try {
    if ((import.meta.env.DEV || import.meta.env.VITE_QA) && new URLSearchParams(location.search).get('clock') === 'mastery') runClock = CLOCK_MASTERY;
  } catch { /* no location */ }
  // THE SWITCH (src/ui/machines/mode.ts): the machine game, on the mastery clock. It needs a simulation with the
  // machine, sheet and item calls (the dev fake has none: the tower game then).
  const MM = machineModeWanted() && hasMachineApi((impl.Game as unknown as { prototype?: Partial<GameApi> }).prototype);
  if (MM) runClock = CLOCK_MASTERY;
  M.on.value = MM;
  /** The two games keep their run in progress apart. */
  const slot: RunSlot | undefined = MM ? 'machines' : undefined;
  S.clock.value = runClock;
  let game: GameApi;
  let runEnded = false;
  let playTime = 0; // wall-clock seconds spent in the current run
  let prevGold = 0;
  let prevLives = 0;
  let previewWave = -1;
  let selKey = '';
  let costKey = '';
  let seq = 0;
  let sheetAt = 0;
  let toastUntil = 0;
  // Sheet order (BUILD_PLAN.md 4.3): banners and build/banked picks queued by events, then epic, then level-ups.
  let bannerQ: S.BannerView[] = [];
  let pickQ: number[] = [];
  let epicAuto = false;      // an epic perk was queued by a tech level: offer it as the next sheet
  let perkSnooze = -1;       // "Later" on a level-up sheet: not again until a wave after this one
  let iconUntil = 0;         // keep redrawing tray icons until then (art arriving)
  let lastIconBump = 0;
  let wasLoading = false;
  let loadingSince = -1;
  let maxWorld: AgeIx = 0;
  let bestAgeAtStart = data.bestAge;
  let startAskAt = -1;       // PLAY tapped while the first board was loading (ms), -1 = not waiting
  const warmed = new Set<string>(); // tower forms whose art was requested ahead of an Advance
  let savedWave = -1;        // wave whose start was last written to the run save
  let bossId = 0, bossName = '', prevLeaked = 0, lossAt = 0;
  let restoredWave = 0;
  let overtimeShownFor = 0; // a tower whose panel showed the age-limit line (it is shown until the player acts)      // the wave a continued run starts over (0: not a restored run)
  let ageBossRef: GameApi['enemies'][number] | null = null; // the age boss last seen (did it die or get through?)
  let noticeUntil = 0;
  let noticeOnStart = false; // the notice goes when the wave starts ("Run restored")
  game = makeGame();
  // The machine game's controller (null in the tower game): selection, builds, items, pages, its board input.
  const mm: MachineMode | null = MM ? createMachineMode({
    game: () => game, view, renderer, canvas, data,
    clock: () => runClock,
    persist: () => persist(), persistRun: () => persistRun(), sync: () => sync(),
    refuse: (c, r, text) => refuse(c, r, text),
    canPlay: () => canPlay(),
    shellModal: () => !!(S.sheet.value || S.banner.value || S.ref.value),
    nextKey: () => ++seq,
    notice: (text, ms = 6000) => { S.notice.value = text; noticeUntil = performance.now() + ms; noticeOnStart = false; },
    spot: (x, y, alive) => placeSpotAt(x, y, alive),
    clearSpot: () => { if (!S.sheet.value) S.spot.value = null; },
    dropDrag: () => { drag = null; view.ghost = null; },
    markSheet: () => { sheetAt = performance.now(); },
    sheetGuarded: () => guarded(),
    tileAt: (x, y) => tileAt(x, y),
  }) : null;
  if (mm) setPageHost(mm.host);
  // A run in progress from an earlier visit (reload, discarded tab): restored now, offered on the title.
  let resumeRec: RunRecord | null = loadRun(slot);
  if (resumeRec && impl.Game.fromSave) {
    let g: GameApi | null = null;
    try { g = impl.Game.fromSave(resumeRec.snap, { fx, sfx, clock: runClock }); } catch { g = null; }
    if (g) { game = g; renderer.setState(g); fx.clear(); S.resume.value = { wave: resumeRec.wave }; mm?.attach(resumeRec.m); }
    else { clearRun(slot); resumeRec = null; } // bad, old or foreign: a clean new run
  } else resumeRec = null; // a build that cannot restore yet keeps the record for one that can

  function persist(): void {
    S.saveData.value = { ...data, meta: { ...data.meta }, plans: { ...data.plans }, lastPicks: { ...data.lastPicks } };
    save(data);
  }

  function makeGame(): GameApi {
    // The machine game: every new run has its own seed (item picks, the health spread of the waves), else every
    // run offers the same three items first. A run in progress keeps its seed (it is in the run save).
    const seed = MM ? ((Date.now() ^ Math.floor(Math.random() * 0x100000000)) >>> 0) : undefined;
    const g = new impl.Game({ fx, sfx, meta: { ...data.meta }, clock: runClock, ...(seed === undefined ? {} : { seed }) });
    renderer.setState(g);
    fx.clear();
    iconUntil = performance.now() + 20000;
    return g;
  }

  const towerById = (id: number): Tower | null => game.towers.find((t) => t.id === id) ?? null;

  // ---------- run lifecycle ----------
  function resetRunUi(): void {
    restoredWave = 0;
    ageBossRef = null;
    movedAt.clear();
    view.selected = null;
    view.ghost = null;
    drag = null;
    runEnded = false;
    playTime = 0;
    previewWave = -1;
    selKey = '';
    costKey = '';
    bannerQ = [];
    pickQ = [];
    epicAuto = false;
    perkSnooze = -1;
    maxWorld = game.worldAge;
    bestAgeAtStart = MM ? Math.max(runClock.firstAge, data.bestAgeM) : data.bestAge; // the first age is no record
    warmed.clear();
    game.takeEvents();
    batch(() => {
      S.armed.value = null;
      S.lockedFocus.value = null;
      S.selected.value = null;
      S.over.value = null;
      S.sheet.value = null;
      S.toast.value = null;
      S.banner.value = null;
      S.ref.value = null;
      S.spot.value = null;
      S.champ.value = null;
      S.move.value = null;
      S.bossBar.value = null;
      S.lifeLoss.value = null;
      S.fresh.value = {};
      S.paused.value = false;
      S.menu.value = false;
    });
    prevGold = game.gold;
    prevLives = game.lives;
    sync();
  }

  /** The saved run is given up (New run on the title): it pays exactly what losing at its wave pays. */
  function abandonSaved(): void {
    const r = resumeRec;
    resumeRec = null;
    S.resume.value = null;
    clearRun(slot);
    if (!r || r.wave <= 0) return;
    if (MM) { data.bestM = Math.max(data.bestM, r.wave); data.bestAgeM = Math.max(data.bestAgeM, r.maxWorld); }
    else { data.best = Math.max(data.best, r.wave); data.bestAge = Math.max(data.bestAge, r.maxWorld); }
    data.shards += shardsFor(r.wave);
    data.runs += 1;
    persist();
    // the machine figures of a run given up from the title come from its record (the board is not loaded)
    const rf = MM ? readRunMachines((r.m as { run?: unknown } | undefined)?.run) : null;
    appendRun(abandonedRunEntry(rf ? { ...r, machines: rf.built, topLevel: rf.topLevel, lanes: mainLanes(rf) } : r, shardsFor(r.wave)));
  }

  /** Writes the run (never throws; storage may refuse). The tower game: as it stood at the start of the current
   *  wave. The machine game: as it is NOW, on every purchase (the tester's finding M2): it asks the simulation
   *  for a snapshot of this moment with `snapshot(true)`; a simulation that does not know the argument returns
   *  its wave-start save, and the record is then marked stale when the board has moved on since. */
  function persistRun(): void {
    if (runEnded || game.over || resumeRec || S.screen.value !== 'run') return;
    if (!game.started && !(mm && (game.machines?.length ?? 0) > 0)) return;
    let snap: unknown = null;
    try {
      snap = mm ? (game.snapshot as unknown as ((now?: boolean) => unknown) | undefined)?.call(game, true) ?? null : game.snapshot?.() ?? null;
    } catch { snap = null; }
    if (!snap) return;
    const wave = (snap as { wave?: number }).wave ?? game.wave;
    const rec: RunRecord = { snap, wave, playTime, maxWorld, savedAt: Date.now() };
    if (mm) { rec.m = mm.exportRun(); if (mm.stale(snap)) rec.stale = true; }
    saveRun(rec, slot);
  }

  function continueRun(): void {
    const r = resumeRec;
    if (!r) { newRun(); return; }
    resumeRec = null;
    S.resume.value = null;
    resetRunUi();
    restoredWave = r.wave;
    playTime = r.playTime;
    maxWorld = Math.max(maxWorld, r.maxWorld) as AgeIx;
    savedWave = game.wave;
    S.screen.value = 'run';
    S.notice.value = `Run restored: wave ${fmt(r.wave)} starts over.${r.stale ? ' What was bought after that wave began could not be saved.' : ''} Tap START when you are ready.`;
    noticeOnStart = true;
    noticeUntil = performance.now() + 9000;
  }

  function newRun(): void {
    if (resumeRec) abandonSaved();
    game = makeGame();
    resetRunUi();
    S.screen.value = 'run';
  }

  function noteWorld(): void {
    if (game.worldAge > maxWorld) maxWorld = game.worldAge;
    if (MM) { if (maxWorld > data.bestAgeM) { data.bestAgeM = maxWorld; persist(); } }
    else if (maxWorld > data.bestAge) { data.bestAge = maxWorld; persist(); }
  }

  // Awards shards and records the best wave once per run.
  function endRun(): { shards: number; best: boolean } {
    // A restored run counts as started even before START: quitting it pays like losing at its wave.
    if (runEnded || (!game.started && restoredWave <= 0)) { if (!runEnded) clearRun(slot); return { shards: 0, best: false }; }
    runEnded = true;
    clearRun(slot);
    const w = Math.max(game.wave, restoredWave);
    const shards = shardsFor(w);
    const best = w > (MM ? data.bestM : data.best);
    if (MM) { data.bestM = Math.max(data.bestM, w); data.bestAgeM = Math.max(data.bestAgeM, maxWorld); }
    else { data.best = Math.max(data.best, w); data.bestAge = Math.max(data.bestAge, maxWorld); }
    data.shards += shards;
    data.runs += 1;
    persist();
    // The leaderboard's local run list: once per run, on the same path that pays the shards once. `w` is the
    // wave paid for (a continued run quit before START counts its saved wave, like the shards).
    const mf = mm ? mm.figures() : null;
    appendRun(endedRunEntry({
      wave: w, world: maxWorld, tech: game.techLevel, kills: game.stats.kills, playTime, shards, lost: game.over,
      ...(mf ? { machines: mf.built, topLevel: mf.topLevel, lanes: mf.lanes } : {}),
    }));
    return { shards, best };
  }

  function toTitle(): void {
    endRun();
    game = makeGame();
    resetRunUi();
    S.screen.value = 'title';
  }

  function checkOver(): void {
    if (!game.over || S.over.value || S.screen.value !== 'run') return;
    noteWorld();
    const r = endRun();
    view.ghost = null;
    drag = null;
    batch(() => {
      S.sheet.value = null;
      S.banner.value = null;
      S.ref.value = null;
      S.toast.value = null;
      S.spot.value = null;
      S.move.value = null;
      if (mm) {
        M.sheet.value = null; M.page.value = null; M.fit.value = null; M.ageBanner.value = null; M.armed.value = false;
        M.over.value = mm.figures();
        mm.select(null);
      }
      S.shares.value = computeShares();
      S.over.value = {
        wave: game.wave, best: r.best, kills: game.stats.kills, time: playTime, shards: r.shards, level: game.level,
        age: game.worldAge, tech: game.techLevel, bestAge: r.shards >= 0 && maxWorld > bestAgeAtStart,
      };
    });
  }

  // ---------- plans (remembered path per family and pick number) ----------
  function planSlot(type: TowerId, pick: number): PlanSlot | null { return data.plans[type]?.[pick] ?? null; }
  function lastSlot(type: TowerId, pick: number): PlanSlot | null { return data.lastPicks[type]?.[pick] ?? null; }
  function setSlot(which: 'plans' | 'lastPicks', type: TowerId, pick: number, slot: PlanSlot): void {
    const cur = [...(data[which][type] ?? [])];
    while (cur.length < pick) cur.push(null);
    cur[pick] = slot;
    data[which] = { ...data[which], [type]: cur };
  }
  /** Pick number of the pick an advance would grant (0-based): tiers owned + banked picks. */
  const advancePick = (t: Tower): number => sum3(t.paths) + t.pendingPicks;
  /** A plan path usable for this tower's pick `n` (never a complete path). */
  function usablePlan(t: Tower, n: number): PlanSlot | null {
    const s = planSlot(t.type, n);
    if (!s) return null;
    return t.paths[slotIx(s)] < pathLen(t.type, slotIx(s)) ? s : null;
  }

  // ---------- UI sync (about 10 Hz, and after every player action) ----------
  function statLine(t: Tower): string {
    const s = t.s;
    if (t.type === 'treasury') {
      const every = s.rate > 0 ? 1 / s.rate : 0;
      return `Pays ${fmt(s.income)} every ${every.toFixed(1)} s${s.range > 0.05 ? ` · ${s.range.toFixed(1)} tiles` : ''}${t.kills > 0 ? ` · ${fmt(t.kills)} kills` : ''}`;
    }
    if (t.type === 'rally') {
      let n = 0;
      const r2 = s.range * s.range;
      for (const o of game.towers) if (o !== t && (o.x - t.x) ** 2 + (o.y - t.y) ** 2 <= r2) n++;
      return `Boost +${Math.round(s.buffDmg * 100)}% dmg · +${Math.round(s.buffRate * 100)}% speed · ${s.range.toFixed(1)} tiles · ${n} tower${n === 1 ? '' : 's'}`;
    }
    const dps = game.dps(t);
    const head = t.type === 'snare' ? `Slow ${Math.round(s.slow * 100)}% · Dmg ${fmt(s.dmg)}` : `Dmg ${fmt(s.dmg)}`;
    // dpsKnown false: the build's damage per second cannot be summed honestly (statuses, bounces): hide it.
    const known = game.dpsKnown ? game.dpsKnown(t) : true;
    return `${head} · ${s.rate.toFixed(1)}/s · ${s.range.toFixed(1)} tiles${known ? ` · DPS ${fmt(dps)}` : ''}${reachNote(t, ' · ')}`;
  }

  /** "up to N targets" beside the single-target DPS (never multiplied with it); the family's words when one shot
   *  reaches everything inside (Snare pulse, Plague pools); nothing for one target or without hitsPerShot. */
  function reachNote(t: Tower, sep: string): string {
    const n = game.hitsPerShot?.(t) ?? 1;
    if (!(n > 1)) return '';
    if (!isFinite(n)) return sep + (t.type === 'plague' ? 'everything in its pools' : t.type === 'snare' ? 'everything in its field' : 'everything in reach');
    return `${sep}up to ${fmt(Math.floor(n))} targets`;
  }

  // "Boosted by Bell Tower +34% (Mentor x2) · Cool Heads x1.2"; on a Rally or Treasury: what it does for its neighbours.
  function boostLine(t: Tower): string | undefined {
    const parts: string[] = [];
    if (t.type === 'rally' || t.type === 'treasury') {
      const r2 = t.s.range * t.s.range;
      let n = 0, other = 0, paid = 0;
      for (const o of game.towers) {
        if (o === t || (o.x - t.x) ** 2 + (o.y - t.y) ** 2 > r2) continue;
        n++;
        const b = game.boostInfo(o);
        if (t.type === 'rally' && b.rallyId !== 0 && b.rallyId !== t.id) other++;
        if (t.type === 'treasury' && b.pay > 1.0001) paid++;
      }
      if (t.type === 'rally' && other > 0) parts.push(`${other} of ${n} towers take a stronger boost from another Rally`);
      if (t.type === 'treasury' && paid > 0) parts.push(`Paymaster speeds ${paid} of ${n} towers nearby`);
    }
    const b = game.boostInfo(t);
    if (b.rallyId) {
      const r = towerById(b.rallyId);
      const name = r ? formName(r.type, r.age) : 'a Rally';
      let s = `Boosted by ${name} +${Math.round(b.dmg * 100)}%`;
      if (b.rate > 0.0001) s += ` dmg, +${Math.round(b.rate * 100)}% speed`;
      if (b.notes.length) s += ` (${b.notes.join(', ')})`;
      parts.push(s);
    } else if (b.notes.length) parts.push(b.notes.join(', '));
    if (b.rangeAdd > 0.001) parts.push(`Lookout +${b.rangeAdd.toFixed(1)} tiles`);
    if (Math.abs(b.cool - 1) > 0.001) parts.push(`Cool Heads x${b.cool.toFixed(2).replace(/0$/, '')}`);
    if (Math.abs(b.pay - 1) > 0.001) parts.push(`Paymaster x${b.pay.toFixed(2).replace(/0$/, '')}`);
    return parts.length ? parts.join(' · ') : undefined;
  }

  function towerView(t: Tower): TowerView {
    const fam = familyOf(t.type);
    const mul = S.buyMul.value === 0 ? Infinity : S.buyMul.value;
    const d = tdef(t.type);
    const gold = Math.floor(game.gold);
    // At 5 of 5 (before Future) the tracks quote one overtime level whatever x1/x10/Max says: x10 and Max stop at
    // the fifth, so the buttons switch themselves to single overtime levels, marked with their surcharge.
    const atLimit = t.age < 5 && t.ageUps >= UPGRADES_PER_AGE;
    const tracks = [0, 1, 2].map((k): TrackView => {
      const q = game.upgradeQuote(t, k as Track, atLimit ? 1 : mul);
      const tr = d.tracks[k];
      return {
        name: tr.name, tip: tr.tip, level: t.lv[k], cap: tr.max < 999 ? tr.max : undefined,
        cost: q.cost, levels: q.levels, afford: q.levels > 0, maxed: q.maxed,
        overtime: q.overtime ? q.surcharge ?? OVERTIME_MUL : undefined,
      };
    }) as [TrackView, TrackView, TrackView];
    const aq = game.advanceQuote(t);
    const n = advancePick(t);
    const plan = usablePlan(t, n);
    const pIx = plan ? slotIx(plan) : 0;
    const planTier = plan ? tierAt(t.type, pIx, t.paths[pIx] + 1) : null;
    const advance: AdvanceView = {
      state: t.age >= 5 ? 'future' : aq.ready ? (aq.afford ? 'ready' : 'poor') : 'progress',
      bought: Math.max(0, Math.min(UPGRADES_PER_AGE, t.ageUps)), per: UPGRADES_PER_AGE,
      cost: aq.cost, shortBy: Math.max(0, Math.ceil(aq.cost - gold)),
      plan: plan && planTier ? { slot: plan, tierId: planTier } : null,
      overtime: atLimit ? Math.max(0, t.ageUps - UPGRADES_PER_AGE) : 0,
      hint: atLimit && !data.overtimeHint && tracks.some((x) => x.overtime) ? 'Age limit reached: Advance, or keep upgrading at a surcharge.' : undefined,
    };
    if (atLimit && tracks.some((x) => x.overtime)) overtimeShownFor = t.id;
    const modes = game.modes(t);
    return {
      family: fam, age: t.age, stats: statLine(t), boost: boostLine(t),
      split: [t.paths[0], t.paths[1], t.paths[2]], pending: t.pendingPicks, advance, tracks,
      modes, mode: t.mode,
      modeLocked: t.s.bigFirst ? 'Boss first' : undefined,
      modeNote: modes.length ? undefined
        : t.type === 'snare' ? 'Hits everything in range' : t.type === 'rally' ? 'Boosts towers in range' : t.type === 'treasury' ? 'Pays out on a timer' : undefined,
      sell: Math.floor(game.sellValue(t)),
      sellConfirm: t.lv[0] + t.lv[1] + t.lv[2] > 0 || t.age > FAMILIES[t.type].firstAge,
      moveCost: game.moveQuote ? game.moveQuote(t, -1, -1).cost : undefined,
      canChangeLast: game.canChangePick(t) && t.lastPick >= 0,
      lastSlot: t.lastPick >= 0 ? SLOT_OF[t.lastPick] : null,
    };
  }

  const frac = (x: number): string => {
    for (const [v, t] of [[1, 'all'], [0.5, '½'], [1 / 3, '⅓'], [2 / 3, '⅔'], [0.25, '¼'], [0.75, '¾']] as const) if (Math.abs(x - v) < 0.01) return t;
    return `${Math.round(x * 100)}%`;
  };
  const championOf = (t: Tower): Tower | null =>
    game.towers.find((r) => r.type === 'rally' && r !== t && r.link === t.id) ?? null;
  const champEligible = (r: Tower, x: Tower): boolean =>
    x !== r && x.type !== 'rally' && x.type !== 'treasury' && (x.x - r.x) ** 2 + (x.y - r.y) ** 2 <= r.s.range * r.s.range + 1e-6;

  // Family-specific panel lines from GameApi.familyView (Rally live boost and champion, Treasury payouts).
  function familyDetails(t: Tower): S.FamilyDetails | null {
    const lines: S.FamilyLine[] = [];
    let champion: S.FamilyDetails['champion'] = null;
    const fv = game.familyView?.(t);
    const mAt = movedAt.get(t.id);
    if (mAt !== undefined && t.type !== 'rally' && t.type !== 'treasury') {
      const left = MOVE_PAUSE - (game.time - mAt);
      if (left > 0) lines.push({ text: `Settling in at its new spot: fires again in ${Math.ceil(left)} s`, tone: 'muted' });
    }
    const boss = championOf(t);
    if (boss) lines.push({ text: `★ Champion of ${formName(boss.type, boss.age)}: takes its strongest boost`, tone: 'champ' });
    if (t.type === 'rally') {
      const mul = fv?.liveMul ?? 1;
      if (mul > 1.001) lines.push({ text: `Live boost x${mul.toFixed(2)} now: +${Math.round(t.s.buffDmg * mul * 100)}% dmg · +${Math.round(t.s.buffRate * mul * 100)}% speed` });
      if (game.makeChampion && t.paths[1] >= 1) {
        const c = t.link >= 0 ? towerById(t.link) : null;
        champion = { current: c ? formName(c.type, c.age) : null };
      }
    }
    const tv = fv?.treasury;
    if (t.type === 'treasury' && tv) {
      const sp = tv.split;
      const parts: string[] = [];
      if (sp.gold > 0) parts.push(`${frac(sp.gold)} gold`);
      if (sp.mercenaries > 0) parts.push(`${frac(sp.mercenaries)} Mercenaries`);
      if (sp.xp > 0) parts.push(`${frac(sp.xp)} XP`);
      if (sp.wonder > 0) parts.push(`${frac(sp.wonder)} Wonder`);
      if (sp.gold < 0.999 || sp.harvest || sp.jackpot) {
        lines.push({ text: `Payout: ${parts.join(' · ')}${sp.harvest ? ' · Harvest' : ''}${sp.jackpot ? ' · Jackpot' : ''}` });
      }
      if (fv?.timerStopped) lines.push({ text: 'Payout timer stopped: Harvest pays on kills instead', tone: 'warn' });
      const L = tv.last;
      if (L.amount > 0) {
        const got: string[] = [];
        if (L.gold > 0) got.push(`${fmt(L.gold)} gold`);
        if (L.hired > 0) got.push(L.volleyDmg > 0 ? `${fmt(L.hired)} hired → volley ${fmt(L.volleyDmg)} dmg` : `${fmt(L.hired)} hired`);
        if (L.xp > 0) got.push(`${fmt(L.xp)} XP`);
        if (L.wonder > 0) got.push(`${fmt(L.wonder)} to the Wonder`);
        lines.push({ text: `Last payout ${fmt(L.amount)}${L.jackpot > 1.001 ? ` (Jackpot x${Math.round(L.jackpot * 10) / 10})` : ''}: ${got.join(' · ') || 'nothing yet'}`, tone: 'gold' });
      }
      if (tv.banked > 0) lines.push({ text: `${fmt(tv.banked)} hired gold waiting for enemies (fires as one volley)` });
      if (tv.wonder) lines.push({ text: `Wonder ${Math.floor((tv.wonder.progress / Math.max(1, tv.wonder.cost)) * 100)}% of ${fmt(tv.wonder.cost)} · ${tv.wonder.built} built` });
      const T = tv.total;
      if (T.payouts > 0) {
        const tot: string[] = [];
        if (T.gold > 0) tot.push(`${fmt(T.gold)} gold`);
        if (T.hired > 0) tot.push(`${fmt(T.hired)} hired`);
        if (T.volleyDmg > 0) tot.push(`${fmt(T.volleyDmg)} volley dmg`);
        if (T.xp > 0) tot.push(`${fmt(T.xp)} XP`);
        if (T.killBonus + T.shakedown > 0) tot.push(`${fmt(T.killBonus + T.shakedown)} from kills`);
        if (T.wonder > 0) tot.push(`${fmt(T.wonder)} Wonder`);
        lines.push({ text: `${fmt(T.payouts)} payouts so far: ${tot.join(' · ')}`, tone: 'muted' });
      }
    }
    return lines.length || champion ? { lines, champion } : null;
  }

  function snapSelected(): void {
    if (mm) { if (S.selected.value) S.selected.value = null; return; } // the machine controller owns the selection
    const t = view.selected;
    if (t && !game.towers.includes(t)) view.selected = null;
    const s = view.selected;
    if (!s) {
      if (S.selected.value) S.selected.value = null;
      selKey = '';
      return;
    }
    const v: SelView = { id: s.id, type: s.type, view: towerView(s), family: familyDetails(s) };
    const key = JSON.stringify(v);
    if (key !== selKey) { selKey = key; S.selected.value = v; }
  }


  function sync(): void {
    const g = game;
    handleEvents();
    if (g.started && g.wave !== savedWave && S.screen.value === 'run') { savedWave = g.wave; persistRun(); }
    if (S.notice.value && (performance.now() > noticeUntil || (noticeOnStart && g.started))) S.notice.value = null;
    if (S.refusal.value && performance.now() > refusalUntil) S.refusal.value = null;
    batch(() => {
      const gd = Math.floor(g.gold);
      if (gd - prevGold >= Math.max(20, prevGold * 0.08) && S.screen.value === 'run') S.goldBump.value++;
      if (g.lives < prevLives && S.screen.value === 'run') {
        S.lifeHit.value++;
        // What got through: a boss that was on the board last time and is gone now leaked (it was not killed).
        const lostBoss = bossId && !g.enemies.some((e) => e.id === bossId && e.alive) && g.stats.leaked > prevLeaked ? bossName : null;
        const prev = S.lifeLoss.value;
        const recent = prev && performance.now() - lossAt < 1500;
        S.lifeLoss.value = { n: (recent ? prev!.n : 0) + (prevLives - g.lives), key: recent ? prev!.key : ++seq, who: lostBoss ?? (recent ? prev!.who : null) };
        lossAt = performance.now();
      }
      if (S.lifeLoss.value && performance.now() - lossAt > 2600) S.lifeLoss.value = null;
      prevLeaked = g.stats.leaked;
      // Boss bar: the age boss first, else a champion (the boss of every 10th wave).
      let boss: (typeof g.enemies)[number] | null = null;
      for (const e of g.enemies) if (e.alive && e.boss && (!boss || (e.ageBoss && !boss.ageBoss) || (e.ageBoss === boss.ageBoss && e.maxHp > boss.maxHp))) boss = e;
      if (boss) {
        bossId = boss.id;
        if (boss.ageBoss) ageBossRef = boss;
        bossName = boss.ageBoss ? AGES[boss.age].boss : `${ageName(boss.age)} champion`;
        const max = boss.maxHp + boss.maxShield, left = Math.max(0, boss.hp) + Math.max(0, boss.shield);
        const bb = S.bossBar.value;
        const frac = max > 0 ? left / max : 0;
        if (!bb || bb.name !== bossName || Math.abs(bb.frac - frac) > 0.002) S.bossBar.value = { name: bossName, frac, left, max, age: boss.ageBoss };
      } else {
        bossId = 0;
        if (S.bossBar.value) S.bossBar.value = null;
      }
      prevGold = gd;
      prevLives = g.lives;
      S.gold.value = gd;
      S.lives.value = g.lives;
      S.maxLives.value = g.maxLives;
      S.wave.value = g.wave;
      S.level.value = g.level;
      S.xpFrac.value = g.xpNext > 0 ? g.xp / g.xpNext : 0;
      S.started.value = g.started;
      S.countdown.value = g.nextWaveIn;
      S.bonus.value = g.started ? Math.floor(g.callBonus()) : 0;
      S.canCall.value = g.canCall !== false;
      S.worldAge.value = g.worldAge;
      S.wavesToAdvance.value = g.wavesToAdvance;
      S.techLevel.value = g.techLevel;
      S.picksWaiting.value = g.picksWaiting;
      S.perksWaiting.value = g.pendingPerks + g.pendingEpic;
      S.epicWaiting.value = g.pendingEpic;

      if (previewWave !== g.wave) {
        previewWave = g.wave;
        const nw = g.nextWave();
        const groups = nw.groups.map((x) => ({ type: x.type, count: x.count }));
        S.preview.value = { wave: nw.w, boss: nw.boss, groups, ...waveTraits(groups) };
      }

      const costs = {} as Record<TowerId, number>;
      const aff = {} as Record<TowerId, boolean>;
      const unl = {} as Record<TowerId, boolean>;
      let key = '';
      for (const t of towerOrder) {
        const c = Math.ceil(g.cost(t));
        costs[t] = c;
        aff[t] = gd >= c;
        unl[t] = g.isUnlocked(t);
        key += c + (aff[t] ? '+' : '-') + (unl[t] ? 'u' : 'l');
      }
      if (key !== costKey) { costKey = key; S.costs.value = costs; S.afford.value = aff; S.unlocked.value = unl; }

      snapSelected();
      if (mm) mm.sync(); else warmForms();

      const ts = S.toast.value;
      if (ts) {
        const t = towerById(ts.towerId);
        const can = !!t && !!ts.tierId && game.canChangePick(t) && t.lastPick >= 0 && TIERS[ts.tierId as TierId]?.path === t.lastPick;
        if (!t || performance.now() > toastUntil) S.toast.value = null;
        else if (can !== ts.canChange) S.toast.value = { ...ts, canChange: can };
      }
    });
    pump();
    checkOver();
  }

  // A tower one upgrade from its age step (or with an Advance sheet open): keep its next form's art loaded, so
  // the Advance morphs into the real sprite instead of the nearest stand-in. The renderer's prefetchTower keeps
  // an atlas wanted while it is asked about once a second; without it (older renderer, fake) towerIcon()
  // starts the fetch once per form.
  let lastWarm = 0;
  function warmForms(): void {
    const now = performance.now();
    if (now - lastWarm < 1000) return;
    lastWarm = now;
    const sh = S.sheet.value;
    const sheetT = sh && sh.kind === 'pick' && sh.offer.reason === 'advance' ? towerById(sh.towerId) : null;
    const seen = new Set<string>();
    for (const t of game.towers) {
      if (t.age >= 5 || (t.ageUps < UPGRADES_PER_AGE - 1 && t !== sheetT)) continue;
      const to = (t.age + 1) as AgeIx;
      const k = t.type + to;
      if (seen.has(k)) continue;
      seen.add(k);
      if (renderer.prefetchTower) { try { renderer.prefetchTower(t.type, to); } catch { /* optional */ } continue; }
      if (warmed.has(k)) continue;
      warmed.add(k);
      try { renderer.towerIcon(t.type, 16, to); } catch { /* icons are optional */ }
    }
  }

  function computeShares(): ShareRow[] {
    const by = game.stats.byTower;
    let total = 0;
    for (const t of towerOrder) total += by[t]?.dealt ?? 0;
    return towerOrder
      .filter((t) => (by[t]?.dealt ?? 0) > 0 || (by[t]?.built ?? 0) > 0)
      .map((t) => ({ type: t, dealt: by[t].dealt, kills: by[t].kills, built: by[t].built, share: total > 0 ? by[t].dealt / total : 0 }))
      .sort((a, b) => b.dealt - a.dealt);
  }

  // ---------- game events ----------
  const handledBuild = new Set<number>();
  let techFrom: { towerId: number; tierId: string | null; advanced: boolean } | null = null;

  function worldChanges(age: AgeIx): string[] {
    const a = AGES[age];
    const out = [`Greenwood is now drawn in the ${a.name}.`, `The swarm marches as ${ageName(age)} units, and it is tougher.`];
    if (age < 5) out.push(`Next age boss: the ${a.boss} on wave ${clockLastWave(S.clock.value, age)}.`);
    else out.push(`From here it is endless: a Harvester every ${S.clock.value.ageWaves} waves.`);
    out.push('Your towers keep their forms. Advance them to reach new ones.');
    return out;
  }

  function handleEvents(): void {
    const evs: GameEvent[] = game.takeEvents();
    for (const ev of evs) {
      if (ev.kind === 'worldAge') {
        noteWorld();
        // What the age boss did: a leaked enemy is removed alive with health left; a killed one has none.
        const broke = !!ageBossRef && !ageBossRef.alive && ageBossRef.hp > 0;
        if (mm) {
          // the machine game's own banner: what opened in the tree, what the machines got
          const first = runClock.firstAge;
          mm.onWorldAge(ev.age > first ? AGES[ev.age - 1].boss : null, broke);
          ageBossRef = null;
          iconUntil = performance.now() + 15000;
          continue;
        }
        bannerQ.push({ kind: 'world', key: ++seq, age: ev.age, defeated: ev.age > 0 ? AGES[ev.age - 1].boss : null, broke, changes: worldChanges(ev.age) });
        ageBossRef = null;
        iconUntil = performance.now() + 15000;
      } else if (ev.kind === 'tech') {
        const fresh = { ...S.fresh.value };
        for (const f of ev.unlocked) fresh[f] = true;
        S.fresh.value = fresh;
        const src = techFrom ?? { towerId: view.selected?.id ?? 0, tierId: null, advanced: true };
        const t = towerById(src.towerId);
        bannerQ.push({
          kind: 'tech', key: ++seq, tech: ev.age, towerId: src.towerId, type: t?.type ?? 'shooter', age: t?.age ?? ev.age,
          tierId: src.tierId, unlocked: ev.unlocked, epic: true, advanced: src.advanced,
        });
        epicAuto = true;
        // Once ever: a new family on a crowded board. Say that towers can be moved or swapped.
        if (ev.unlocked.length && !data.moveHint && game.moveQuote && freeNearLane() < 6) {
          data.moveHint = true;
          persist();
          S.notice.value = 'New tower? You can move or swap towers: open a tower and tap Move.';
          noticeUntil = performance.now() + 9000;
          noticeOnStart = false;
        }
      } else if (ev.kind === 'epic') {
        epicAuto = true;
        mm?.onEpic(ev.source);
      } else if (ev.kind === 'pick') {
        if (ev.reason === 'build' && !handledBuild.has(ev.towerId)) pickQ.push(ev.towerId);
        handledBuild.delete(ev.towerId);
      }
    }
  }

  // Opens the next sheet or banner when nothing is open (one at a time, in the order of BUILD_PLAN.md 4.3).
  function pump(): void {
    if (S.screen.value !== 'run' || game.over || S.rotate.value) return;
    if (S.sheet.value || S.banner.value || S.ref.value || (S.paused.value && S.menu.value)) return;
    if (mm) {
      // items take the perks' place: the pick of one out of three, by the same badge and settings
      if (!mm.blocking() && !drag && !S.move.value) mm.pumpItems();
      return;
    }
    if (bannerQ.length) {
      const b = bannerQ.shift()!;
      if (b.kind === 'tech') S.toast.value = null;
      S.banner.value = b;
      sheetAt = performance.now();
      return;
    }
    while (pickQ.length) {
      const t = towerById(pickQ.shift()!);
      if (t && t.pendingPicks > 0) { openPickSheet(t, 'build', null); return; }
    }
    if (game.pendingEpic > 0 && epicAuto) { openPerkSheet(true); return; }
    if (game.pendingEpic === 0) epicAuto = false;
    // Level-up perks wait under the badge. The very first one opens by itself (with a line about the badge);
    // with the setting "Open perks automatically" they open in the gap between waves.
    if (game.pendingPerks > 0 && !drag && !S.armed.value) {
      if (!data.perkIntro) openPerkSheet(false, true);
      // AUTO: at the level-up itself (the sheet pauses the game; the rest follow in a row from pickPerk).
      else if (data.autoPerks && game.wave !== perkSnooze) openPerkSheet(false);
    }
  }

  function openPerkSheet(epic: boolean, intro = false): boolean {
    const defs = epic ? game.epicChoices() : game.perkChoices();
    if (!defs.length) return false;
    const cards: PerkCard[] = defs.map((def) => ({ def, owned: game.perks.get(def.id) ?? 0 }));
    view.ghost = null;
    drag = null;
    const more = (epic ? game.pendingEpic - 1 + game.pendingPerks : game.pendingPerks - 1);
    if (intro && !data.perkIntro) { data.perkIntro = true; persist(); }
    S.sheet.value = { kind: 'perk', key: ++seq, epic, level: Math.max(1, game.level - game.pendingPerks + 1), cards, more: Math.max(0, more), intro };
    sheetAt = performance.now();
    return true;
  }

  function openPickSheet(t: Tower, reason: PickOffer['reason'], preselect: PlanSlot | null): void {
    const forAdvance = reason === 'advance';
    // A change: exact cards from changeOffer when the simulation has it (the last pick undone), else pickOffer.
    const exact = reason === 'change' && game.changeOffer ? game.changeOffer(t) : null;
    const exactChange = !!exact && exact.length === 3;
    const cards: PickCard[] = exactChange ? exact! : game.pickOffer(t, forAdvance);
    const split: [number, number, number] = [t.paths[0], t.paths[1], t.paths[2]];
    let pickIndex = sum3(t.paths);
    let current: PathSlot | null = null;
    if (reason === 'advance') pickIndex = advancePick(t);
    if (reason === 'change' && t.lastPick >= 0) {
      split[t.lastPick as PathIx]--;
      pickIndex = sum3(split);
      current = SLOT_OF[t.lastPick as PathIx];
    }
    // One rule for the whole sheet: if any card's DPS is unknown (before or after), no card shows a DPS figure.
    const sheetDps = cards.every((c) => !c.tierId || (c.before.dpsKnown !== false && c.after.dpsKnown !== false));
    const reach = cards.some((c) => c.before.hits !== undefined) ? '' : reachNote(t, ''); // cards with hits say it themselves
    const numbers = [0, 1, 2].map((p) => (current && slotIx(current) === p ? [] : withReach(segsOf(cards[p] ?? null, sheetDps), reach))) as PickOffer['numbers'];
    // An Advance sheet: every card's "after" includes the age step, so each card also says what its tier adds
    // compared with the lowest card on the sheet (the closest thing to a plain Advance), so the jump is not read
    // as the tier's own effect.
    if (forAdvance && sheetDps) {
      const dpsOf = (c: PickCard | undefined) => (c && c.tierId && c.after.dps > 0 ? c.after.dps : 0);
      const all = cards.map(dpsOf).filter((v) => v > 0);
      const low = all.length > 1 ? Math.min(...all) : 0;
      if (low > 0) for (let p = 0; p < 3; p++) {
        const v = dpsOf(cards[p]);
        if (!v || numbers[p].length === 0) continue;
        const r = v / low;
        if (r > 1.04) numbers[p] = [...numbers[p], { kind: 'text', text: `Against the lowest card: x${(Math.round(r * 10) / 10).toFixed(1)} DPS` }];
      }
    }
    const aq = forAdvance ? game.advanceQuote(t) : null;
    const age = (forAdvance ? Math.min(5, t.age + 1) : t.age) as AgeIx;
    const moreAfter = reason === 'change' ? 0 : (forAdvance && age > game.techLevel ? 1 : 0) + game.pendingEpic;
    const offer: PickOffer = {
      family: familyOf(t.type), age, pickIndex, reason, split, numbers,
      plan: planSlot(t.type, pickIndex), last: lastSlot(t.type, pickIndex), current,
      price: aq ? aq.cost : undefined, gold: Math.floor(game.gold), moreAfter,
    };
    // pickOffer cannot yet show the cards "as if the last pick were undone" (needed call: see the report);
    // its numbers still count the current pick, so the sheet says so instead of implying an exact swap.
    if (forAdvance && t.age < 5) offer.numbersNote = `Numbers include the Advance to ${formName(t.type, (t.age + 1) as AgeIx)}: compare the cards with each other.`;
    if (current && !exactChange) {
      const cur = tierAt(t.type, slotIx(current), t.paths[slotIx(current)]);
      offer.numbersNote = `The numbers below still include ${cur ? TIERS[cur as TierId].name : 'your last pick'}, which this change removes: a guide, not the exact result.`;
    }
    view.ghost = null;
    drag = null;
    S.armed.value = null;
    S.toast.value = null;
    S.sheet.value = { kind: 'pick', key: ++seq, towerId: t.id, offer, preselect };
    sheetAt = performance.now();
    if (reason === 'build' || reason === 'banked') sound(pickReadySound());
    requestAnimationFrame(() => requestAnimationFrame(() => placeSpot(t)));
  }

  // Keeps the picking tower visible above the sheet: shift the board up by whole rows and spotlight it.
  function placeSpot(t: Tower, panel = false): void {
    const sh = S.sheet.value;
    if (panel ? (sh || view.selected !== t) : (!sh || sh.kind !== 'pick' || sh.towerId !== t.id)) return;
    const el = document.querySelector(panel ? '.panel-wrap' : '.ag-sheet');
    const r0 = canvas.getBoundingClientRect();
    // Measure without the shift currently applied (it may still be animating).
    let cur = 0;
    try {
      const inner = canvas.parentElement;
      const tf = inner ? getComputedStyle(inner).transform : 'none';
      if (tf && tf !== 'none' && typeof DOMMatrix !== 'undefined') cur = new DOMMatrix(tf).m42;
    } catch { cur = 0; }
    const rect = { top: r0.top - cur, width: r0.width };
    const tile = renderer.tile > 0 ? renderer.tile : rect.width / COLS;
    const top = renderer.top ?? 0;
    const x = t.x * tile;
    const y = top + t.y * tile;
    let shift = 0;
    if (el) {
      const sheetTop = el.getBoundingClientRect().top;
      const screenY = rect.top + y;
      if (screenY + tile * 0.8 > sheetTop - 8) {
        const want = (sheetTop + Math.max(0, rect.top)) / 2;
        shift = -Math.ceil((screenY - want) / tile) * tile;
      }
    }
    S.spot.value = panel && !shift ? null : { shift, x, y, r: tile * 0.95, dim: !panel };
  }

  /** Machine game: keeps the tile at (x, y) (tile units, a machine's centre) visible above the dock panel, or
   *  above the bar for fitting an item: in the middle of what the panel leaves of the board, under the rows
   *  that stay in view (the HUD; on tall screens the age row too) and clear of the result line that appears
   *  above the panel. Runs again whenever the panel changes its height (M.act().respot()). */
  function placeSpotAt(x: number, y: number, alive: () => boolean): void {
    if (S.sheet.value || !alive()) return;
    const el = document.querySelector('.dock-over .panel-wrap, .dock-over .fit-bar');
    const r0 = canvas.getBoundingClientRect();
    let cur = 0;
    try {
      const inner = canvas.parentElement;
      const tf = inner ? getComputedStyle(inner).transform : 'none';
      if (tf && tf !== 'none' && typeof DOMMatrix !== 'undefined') cur = new DOMMatrix(tf).m42;
    } catch { cur = 0; }
    const top0 = r0.top - cur;
    const tile = renderer.tile > 0 ? renderer.tile : r0.width / COLS;
    const py = (renderer.top ?? 0) + y * tile;
    let shift = 0;
    if (el) {
      const sheetTop = el.getBoundingClientRect().top - SPOT_FLASH_ROOM;
      const screenY = top0 + py;
      if (screenY + tile * 0.8 > sheetTop - 8) {
        // the rows the board slides under fade out (style.css, .shifted): the band starts under the row that stays
        const keep = document.querySelector(sizeOf(root).short ? '.play > .hud' : '.play > .agesrow') ?? document.querySelector('.play > .hud');
        const bandTop = Math.max(0, keep ? keep.getBoundingClientRect().bottom : top0);
        const want = (sheetTop + bandTop) / 2;
        shift = -Math.ceil((screenY - want) / tile) * tile;
        // never further than it takes to bring the board's bottom edge up to the panel: no empty band under it
        const bottom0 = r0.bottom - cur;
        shift = Math.min(0, Math.max(shift, -Math.ceil(Math.max(0, bottom0 - sheetTop) / tile) * tile));
      }
    }
    const was = S.spot.value;
    if (!shift) { if (was) S.spot.value = null; return; }
    if (was && was.shift === shift && was.x === x * tile && was.y === py) return;
    S.spot.value = { shift, x: x * tile, y: py, r: tile * 0.95, dim: false };
  }

  function closeSheet(): void {
    batch(() => { S.sheet.value = null; S.spot.value = null; });
    const t = view.selected;
    if (t) requestAnimationFrame(() => requestAnimationFrame(() => placeSpot(t, true)));
  }

  function showToast(t: Tower, tierId: string | null, planned: boolean): void {
    toastUntil = performance.now() + TOAST_MS;
    S.toast.value = {
      key: ++seq, towerId: t.id, type: t.type, age: t.age, tierId, planned,
      canChange: !!tierId && game.canChangePick(t),
    };
  }

  /** After a pick was taken: plan and "last" bookkeeping, sounds, result. */
  function afterPick(t: Tower, slot: PlanSlot | null, pick: number, remember: boolean, advanced: boolean, planned: boolean): void {
    const tierId = slot ? tierAt(t.type, slotIx(slot), t.paths[slotIx(slot)]) : null;
    if (slot) {
      setSlot('lastPicks', t.type, pick, slot);
      if (remember) setSlot('plans', t.type, pick, slot);
      persist();
      sound(abilitySound(!!tierId && TIERS[tierId as TierId]?.showpiece));
    }
    if (advanced) { sound(advanceSound(AGE_IDS[t.age])); iconUntil = performance.now() + 12000; }
    // A Snare that just got Long Throw: "Thickest" is the useful default (Gather does little on "First").
    if (tierId === 'snare.tide.2' && t.mode === 'first' && game.modes(t).includes('thickest')) game.setMode(t, 'thickest');
    techFrom = { towerId: t.id, tierId, advanced };
    handleEvents();
    techFrom = null;
    if (!bannerQ.some((b) => b.kind === 'tech')) showToast(t, tierId, planned);
    sync();
  }

  // ---------- selection / arming ----------
  function overtimeSeen(): void {
    if (overtimeShownFor && !data.overtimeHint) { data.overtimeHint = true; persist(); }
    overtimeShownFor = 0;
  }
  function select(t: Tower | null): void {
    if (overtimeShownFor && (!t || t.id !== overtimeShownFor)) overtimeSeen();
    if (S.champ.value && (!t || t.id !== S.champ.value.rallyId)) S.champ.value = null;
    view.selected = t;
    if (t) { S.armed.value = null; S.lockedFocus.value = null; }
    snapSelected();
    // Keep the selected tower visible above the panel (it slides up over the board).
    if (!S.sheet.value) {
      S.spot.value = null;
      if (t) requestAnimationFrame(() => requestAnimationFrame(() => placeSpot(t, true)));
    }
  }

  function arm(type: TowerId | null): void {
    S.armed.value = type;
    S.lockedFocus.value = null;
    if (type) {
      select(null);
      if (S.fresh.value[type]) { const f = { ...S.fresh.value }; delete f[type]; S.fresh.value = f; }
    }
    if (!type) view.ghost = null;
  }

  /** Something modal is open: board input is blocked and nothing else may open. */
  const modal = (): boolean => !!(S.sheet.value || S.banner.value || S.ref.value) || (!!mm && mm.blocking());
  /** The simulation stands still for what is open (the machine game may run on behind its tree: a setting). */
  const frozen = (): boolean => !!(S.sheet.value || S.banner.value || S.ref.value) || (!!mm && mm.pausing());
  function canPlay(): boolean {
    return S.screen.value === 'run' && !game.over && !modal() && !S.rotate.value && !(S.paused.value && S.menu.value);
  }

  function ghostAt(type: TowerId, c: number, r: number): void {
    const ok = game.canBuild(c, r) && game.gold >= game.cost(type);
    const gh = view.ghost;
    if (gh && gh.type === type) { gh.c = c; gh.r = r; gh.ok = ok; }
    else view.ghost = { type, c, r, ok };
  }

  // A refused build is visible, not only audible (a muted phone): the tile flashes red, the tray line says why.
  let refusalUntil = 0;
  function refuse(c: number, r: number, text: string): void {
    audio.play('error');
    const tile = renderer.tile > 0 ? renderer.tile : canvas.getBoundingClientRect().width / COLS;
    S.refusal.value = { key: ++seq, text, x: c * tile, y: (renderer.top ?? 0) + r * tile, s: tile };
    refusalUntil = performance.now() + 2500;
  }
  function whyNot(type: TowerId, c: number, r: number): string | null {
    if (!game.isUnlocked(type)) return 'Locked: advance a tower to unlock it';
    if (SCENERY_TILES.some(([sc, sr]) => sc === c && sr === r)) return 'Scenery: nothing can be built here';
    if (game.towerAt(c, r)) return 'A tower already stands there';
    if (!game.canBuild(c, r)) return 'That is the road: build beside it';
    if (game.gold < game.cost(type)) return `Not enough gold: ${fmt(Math.ceil(game.cost(type)))} needed`;
    return null;
  }

  function tryBuild(type: TowerId, c: number, r: number): boolean {
    const why = whyNot(type, c, r);
    if (why) { refuse(c, r, why); return false; }
    const t = game.build(type, c, r);
    if (!t) { audio.play('error'); return false; }
    audio.play('place');
    if (S.fresh.value[type]) { const f = { ...S.fresh.value }; delete f[type]; S.fresh.value = f; }
    if (game.gold < game.cost(type)) arm(null);
    // Build pick of a late family (FINAL.md 4.1.4): the plan's slot 1 at once, else the sheet.
    if (FAMILIES[type].buildPick && t.pendingPicks > 0) {
      handledBuild.add(t.id);
      const plan = usablePlan(t, 0);
      if (plan && game.pick(t, slotIx(plan))) afterPick(t, plan, 0, false, false, true);
      else { arm(null); sync(); openPickSheet(t, 'build', null); return true; }
    }
    sync();
    return true;
  }

  // ---------- "Make champion" (Rally Champion): choose a tower on the board, then confirm ----------
  function champTap(at: { c: number; r: number } | null): void {
    const cv = S.champ.value;
    const r = cv ? towerById(cv.rallyId) : null;
    if (!cv || !r) { S.champ.value = null; return; }
    const x = at ? game.towerAt(at.c, at.r) : null;
    if (!x || x === r) { audio.play('error'); S.champ.value = { ...cv, targetId: 0, targetName: '', refused: 'Tap a tower inside its range.' }; return; }
    if (!champEligible(r, x)) {
      audio.play('error');
      const why = x.type === 'rally' || x.type === 'treasury' ? 'Rallies and Treasuries cannot be champions.' : 'That tower is outside its range.';
      S.champ.value = { ...cv, targetId: 0, targetName: '', refused: why };
      return;
    }
    uiTap();
    S.champ.value = { ...cv, targetId: x.id, targetName: formName(x.type, x.age), refused: '' };
  }

  // ---------- MOVE: a tower to a free tile, or two towers swap places ----------
  const movedAt = new Map<number, number>(); // tower id -> game.time of its last move (the 2 s it does not fire)
  let moveTargetAt = 0;
  const MOVE_CONFIRM_MS = 350; // the confirm chip appears under the finger: ignores taps this long
  function freeTiles(): [number, number][] {
    const out: [number, number][] = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (game.canBuild(c, r)) out.push([c, r]);
    return out;
  }
  /** Free buildable tiles next to the lane (a crowded board has few). */
  function freeNearLane(): number {
    let n = 0;
    for (const [c, r] of freeTiles()) {
      let near = false;
      for (let dr = -1; dr <= 1 && !near; dr++) for (let dc = -1; dc <= 1 && !near; dc++) {
        const cc = c + dc, rr = r + dr;
        if ((dc || dr) && cc >= 0 && rr >= 0 && cc < COLS && rr < ROWS && !game.canBuild(cc, rr) && !game.towerAt(cc, rr)
          && !SCENERY_TILES.some(([sc, sr]) => sc === cc && sr === rr)) near = true;
      }
      if (near) n++;
    }
    return n;
  }
  function moveStart(): void {
    const t = view.selected;
    if (!t || !game.moveQuote || modal() || S.screen.value !== 'run' || game.over) return;
    uiTap();
    let swapMin = Infinity, swapMax = 0;
    for (const o of game.towers) if (o !== t && game.swapQuote) { const q = game.swapQuote(t, o); swapMin = Math.min(swapMin, q.cost); swapMax = Math.max(swapMax, q.cost); }
    const tile = renderer.tile > 0 ? renderer.tile : canvas.getBoundingClientRect().width / COLS;
    S.toast.value = null;
    S.spot.value = null;
    S.armed.value = null;
    S.move.value = {
      towerId: t.id, name: formName(t.type, t.age), moveCost: game.moveQuote(t, -1, -1).cost,
      swapMin: isFinite(swapMin) ? swapMin : 0, swapMax, free: freeTiles(), tile, top: renderer.top ?? 0, target: null,
    };
  }
  function moveEnd(): void {
    S.move.value = null;
    view.ghost = null;
  }
  function moveTap(at: { c: number; r: number } | null): void {
    const mv = S.move.value;
    const t = mv ? towerById(mv.towerId) : null;
    if (!mv || !t) { moveEnd(); return; }
    if (!at || (at.c === t.c && at.r === t.r)) return;
    const tg = mv.target;
    if (tg && tg.c === at.c && tg.r === at.r) { moveConfirm(); return; } // second tap on the same spot
    const other = game.towerAt(at.c, at.r);
    let target: NonNullable<S.MoveView['target']>;
    if (other && game.swapQuote) {
      const q = game.swapQuote(t, other);
      target = { kind: 'swap', c: at.c, r: at.r, cost: q.cost, afford: q.afford, other: formName(other.type, other.age), x: at.c * mv.tile, y: mv.top + at.r * mv.tile };
    } else if (game.canBuild(at.c, at.r) && game.moveQuote) {
      const q = game.moveQuote(t, at.c, at.r);
      target = { kind: 'move', c: at.c, r: at.r, cost: q.cost, afford: q.afford, other: null, x: at.c * mv.tile, y: mv.top + at.r * mv.tile };
    } else {
      refuse(at.c, at.r, SCENERY_TILES.some(([sc, sr]) => sc === at.c && sr === at.r) ? 'Scenery: nothing can be built here' : 'That is the road: move it beside it');
      return;
    }
    uiTap();
    moveTargetAt = performance.now();
    S.move.value = { ...mv, target };
    view.ghost = { type: t.type, c: at.c, r: at.r, ok: target.afford };
  }
  function moveConfirm(): void {
    const mv = S.move.value;
    const t = mv ? towerById(mv.towerId) : null;
    const tg = mv?.target;
    if (!mv || !t || !tg || performance.now() - moveTargetAt < MOVE_CONFIRM_MS) return;
    if (!tg.afford) { refuse(tg.c, tg.r, `Not enough gold: ${fmt(tg.cost)} needed`); return; }
    const other = tg.kind === 'swap' ? game.towerAt(tg.c, tg.r) : null;
    const ok = tg.kind === 'swap' ? !!other && !!game.swapTowers?.(t, other) : !!game.moveTower?.(t, tg.c, tg.r);
    if (!ok) { audio.play('error'); moveEnd(); sync(); return; }
    audio.play('place');
    movedAt.set(t.id, game.time);
    if (other) movedAt.set(other.id, game.time);
    moveEnd();
    select(t);
    sync();
  }

  // ---------- board input ----------
  interface Drag {
    id: number; kind: 'board' | 'tray'; type: TowerId | null; wasArmed: boolean;
    x0: number; y0: number; moved: boolean; reached: boolean;
  }
  let drag: Drag | null = null;

  // Taps always map to ground tiles (BUILD.md 14), below the scenery margin (renderer.top).
  function tileAt(x: number, y: number): { c: number; r: number } | null {
    const rect = canvas.getBoundingClientRect();
    const tile = renderer.tile > 0 ? renderer.tile : rect.width / COLS;
    if (tile <= 0) return null;
    const top = renderer.top ?? 0;
    const c = Math.floor((x - rect.left) / tile);
    const r = Math.floor((y - rect.top - top) / tile);
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return null;
    return { c, r };
  }

  function track(e: PointerEvent): void {
    const d = drag;
    if (!d || e.pointerId !== d.id) return;
    if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 10) d.moved = true;
    if (mm) { mm.track(d, e); return; }
    const mv = S.move.value;
    if (mv && d.kind === 'board' && d.moved) {
      const t = towerById(mv.towerId); const at = tileAt(e.clientX, e.clientY);
      if (t && at) view.ghost = { type: t.type, c: at.c, r: at.r, ok: game.canBuild(at.c, at.r) || !!game.towerAt(at.c, at.r) };
      return;
    }
    const type = S.armed.value;
    if (!type) return;
    const at = tileAt(e.clientX, e.clientY);
    if (at && (d.kind === 'board' || d.moved)) { d.reached = true; ghostAt(type, at.c, at.r); }
    else view.ghost = null;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || !canPlay()) return; // a new primary pointer replaces a drag whose pointerup was lost
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    drag = { id: e.pointerId, kind: 'board', type: S.armed.value, wasArmed: mm ? mm.armed() : !!S.armed.value, x0: e.clientX, y0: e.clientY, moved: false, reached: false };
    track(e);
  });

  window.addEventListener('pointermove', (e) => { if (drag) track(e); });

  window.addEventListener('pointerup', (e) => {
    const d = drag;
    if (!d || e.pointerId !== d.id) return;
    drag = null;
    track(e);
    view.ghost = null;
    if (!canPlay()) return;
    if (mm) { mm.pointerUp(d, tileAt(e.clientX, e.clientY), e); return; }
    if (S.move.value?.target) { const tg = S.move.value.target; const t = towerById(S.move.value.towerId); if (t) view.ghost = { type: t.type, c: tg.c, r: tg.r, ok: tg.afford }; }
    const at = tileAt(e.clientX, e.clientY);
    const type = S.armed.value;
    if (d.kind === 'tray') {
      if (type && d.reached && at) tryBuild(type, at.c, at.r);
      else if (!d.moved && d.wasArmed) { arm(null); audio.play('ui'); }
      return;
    }
    if (S.move.value) { moveTap(at); return; }
    if (S.champ.value) { if (!d.moved) champTap(at); return; }
    if (!at) return;
    if (type) {
      const existing = game.towerAt(at.c, at.r);
      if (existing && !d.moved) { select(existing); audio.play('ui'); return; }
      tryBuild(type, at.c, at.r);
      return;
    }
    if (d.moved) return;
    const t = game.towerAt(at.c, at.r);
    if (t !== view.selected) audio.play('ui');
    select(t);
  });

  window.addEventListener('pointercancel', (e) => {
    if (drag && e.pointerId === drag.id) { drag = null; view.ghost = null; }
  });
  window.addEventListener('blur', () => { drag = null; view.ghost = null; });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  // A tap on the board selects on pointerup, and the tower panel slides up under the finger at once; the
  // compatibility click the browser sends after touchend would then land on whatever button is there now
  // (on a 320 x 568 screen: the panel's SELL button). Cancelling touchend on the board drops that click.
  canvas.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });

  // ---------- canvas sizing ----------
  let fitW = 0, fitH = 0, fitDpr = 0;
  const touchFirst = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  function fit(): void {
    const w = boardEl.clientWidth;
    const hh = boardEl.clientHeight;
    if (w <= 0 || hh <= 0) return;
    const size = sizeOf(root);
    // Very short screens, machine game: the badges (item picks, stash, points) stand beside the board, in the
    // band its height leaves free anyway (style.css, .side-badges): the board keeps that band clear.
    const side = MM && size.veryShort ? SIDE_BAND : 0;
    const tile = Math.max(4, Math.floor(Math.min((w - 2 * side) / COLS, hh / viewRows)));
    // Keyed on the resulting tile size, not orientation alone: a wide desktop window still gets a
    // playable board and never sees the hint.
    // Touch devices only: a small desktop window cannot be "rotated" and keeps its (small) board.
    // The root's own size, not the window's: inside a page viewer the two can differ.
    const sideways = touchFirst && size.w > size.h && tile < MIN_TILE;
    if (S.rotate.value !== sideways) {
      S.rotate.value = sideways;
      if (sideways) { drag = null; view.ghost = null; }
    }
    const cw = tile * COLS;
    const ch = tile * viewRows;
    const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1, view.quality === 'low' ? 1.5 : MAX_DPR);
    if (cw === fitW && ch === fitH && dpr === fitDpr) return;
    fitW = cw; fitH = ch; fitDpr = dpr;
    canvas.style.width = `${cw}px`;
    canvas.style.height = `${ch}px`;
    renderer.resize(cw, ch, dpr);
    // the board changed its size under an open panel (the browser's bars moved, the viewer's area changed): the
    // machine game places the board again for the new tiles
    if (MM) requestAnimationFrame(() => { try { M.act().respot(); } catch { /* actions not installed yet */ } });
  }
  fit();
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => fit()).observe(boardEl);
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', () => setTimeout(fit, 250));
  window.visualViewport?.addEventListener('resize', fit);

  // ---------- controller ----------
  const uiTap = () => audio.play('ui');
  function pause(): void {
    if (S.screen.value !== 'run' || game.over) return;
    drag = null;
    view.ghost = null;
    batch(() => {
      S.shares.value = computeShares();
      S.paused.value = true;
      S.menu.value = true;
    });
  }
  function resume(): void {
    batch(() => { S.paused.value = false; S.menu.value = false; });
    pump();
  }
  const guarded = (): boolean => performance.now() - sheetAt < SHEET_GUARD_MS;
  const sheetTower = (): Tower | null => {
    const sh = S.sheet.value;
    return sh && sh.kind === 'pick' ? towerById(sh.towerId) : null;
  };
  const pickSheet = (): Extract<SheetView, { kind: 'pick' }> | null => {
    const sh = S.sheet.value;
    return sh && sh.kind === 'pick' ? sh : null;
  };

  S.setController({
    continueRun() {
      uiTap();
      if (startAskAt >= 0 || !resumeRec) return;
      continueRun();
    },
    play() {
      uiTap();
      if (startAskAt >= 0) return;
      // The first board still on its way: stay on the title (PLAY says LOADING) until it is drawn for real.
      if ((renderer.loading ?? 0) > 0 && S.screen.value !== 'run') { startAskAt = performance.now(); S.starting.value = true; return; }
      newRun();
    },
    openLab(from) { uiTap(); S.labFrom.value = from; S.screen.value = 'lab'; },
    closeLab() {
      uiTap();
      if (S.labFrom.value === 'over') toTitle();
      S.screen.value = 'title';
    },
    toTitle() { uiTap(); toTitle(); },
    restart() { uiTap(); endRun(); newRun(); },
    pause() { uiTap(); pause(); },
    resume() { uiTap(); resume(); },
    plan() { uiTap(); S.menu.value = false; },
    togglePause() { uiTap(); if (S.paused.value) resume(); else pause(); },
    cycleSpeed() {
      uiTap();
      const sp = ((S.speed.value % 3) + 1) as Speed;
      S.speed.value = sp;
      data.speed = sp;
      persist();
    },
    setSound(on) {
      data.sound = on;
      audio.setEnabled(on);
      // A running AudioContext keeps the audio hardware awake; park it while sound is off.
      if (on) audio.unlock(); else audio.suspend();
      persist();
      uiTap();
    },
    setAutoPerks(on) {
      uiTap();
      data.autoPerks = on;
      persist();
    },
    setQuality(high) {
      uiTap();
      data.quality = high ? 'high' : 'low';
      view.quality = data.quality;
      persist();
      fit();
      S.iconEpoch.value++;
    },
    sendWave() {
      if (S.screen.value !== 'run' || game.over || modal()) return;
      if (!game.started) { game.start(); uiTap(); }
      else if (!S.canCall.value) { audio.play('error'); return; }
      else game.callWave();
      previewWave = -1;
      sync();
    },
    trayDown(type, e) {
      if (!e.isPrimary || !canPlay()) return; // a new primary pointer replaces a drag whose pointerup was lost
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (!game.isUnlocked(type)) { S.armed.value = null; S.lockedFocus.value = type; audio.play('error'); return; }
      const wasArmed = S.armed.value === type;
      if (!wasArmed) {
        if (game.gold < game.cost(type)) { audio.play('error'); return; }
        arm(type);
        uiTap();
      }
      // Release the implicit touch capture so the drag can be followed onto the board.
      const el = e.target as Element | null;
      try { if (el && el.hasPointerCapture?.(e.pointerId)) el.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
      drag = { id: e.pointerId, kind: 'tray', type, wasArmed, x0: e.clientX, y0: e.clientY, moved: false, reached: false };
    },
    trayKey(type) {
      if (!canPlay()) return;
      if (!game.isUnlocked(type)) { S.armed.value = null; S.lockedFocus.value = type; audio.play('error'); return; }
      if (S.armed.value === type) { arm(null); uiTap(); return; }
      if (game.gold < game.cost(type)) { audio.play('error'); return; }
      arm(type);
      uiTap();
    },
    disarm() { uiTap(); arm(null); },
    closePanel() { uiTap(); select(null); },
    sell() {
      const t = view.selected;
      if (!t || modal()) return;
      game.sell(t);
      audio.play('sell');
      if (S.toast.value?.towerId === t.id) S.toast.value = null;
      select(null);
      sync();
    },
    setMode(m: TargetMode) {
      const t = view.selected;
      if (!t) return;
      game.setMode(t, m);
      uiTap();
      snapSelected();
    },
    setMul(m: BuyMul) { uiTap(); S.buyMul.value = m; snapSelected(); },
    upgrade(track: Track) {
      const t = view.selected;
      if (!t || modal()) return;
      const mul = S.buyMul.value === 0 ? Infinity : S.buyMul.value;
      const atLimit = t.age < 5 && t.ageUps >= UPGRADES_PER_AGE;
      const n = game.upgrade(t, track, atLimit ? 1 : mul);
      if (atLimit && n > 0) overtimeSeen();
      audio.play(n > 0 ? 'upgrade' : 'error');
      sync();
    },

    // ---- ages and abilities ----
    advance() {
      const t = view.selected;
      if (!t || modal() || S.screen.value !== 'run' || game.over) return;
      const aq = game.advanceQuote(t);
      if (!aq.ready || !aq.afford) { audio.play('error'); return; }
      overtimeSeen();
      const n = advancePick(t);
      const plan = usablePlan(t, n);
      if (plan) {
        if (game.advance(t, slotIx(plan))) afterPick(t, plan, n, false, true, true);
        else { audio.play('error'); sync(); }
        return;
      }
      uiTap();
      openPickSheet(t, 'advance', null);
    },
    advanceChoose() {
      const t = view.selected;
      if (!t || modal()) return;
      const aq = game.advanceQuote(t);
      if (!aq.ready || !aq.afford) { audio.play('error'); return; }
      uiTap();
      openPickSheet(t, 'advance', usablePlan(t, advancePick(t)));
    },
    openPick(towerId) {
      const t = towerId != null ? towerById(towerId) : view.selected;
      if (!t || t.pendingPicks <= 0 || S.sheet.value || S.banner.value) return;
      uiTap();
      S.ref.value = null;
      openPickSheet(t, 'banked', usablePlan(t, sum3(t.paths)));
    },
    changePick(towerId) {
      const t = towerId != null ? towerById(towerId) : view.selected;
      if (!t || S.sheet.value || S.banner.value || !game.canChangePick(t) || t.lastPick < 0) return;
      uiTap();
      openPickSheet(t, 'change', null);
    },
    takePick(slot, remember) {
      const sh = pickSheet();
      const t = sheetTower();
      if (!sh || !t || guarded()) return;
      const p = slotIx(slot) as PathIx;
      const reason = sh.offer.reason;
      const n = sh.offer.pickIndex;
      let ok = false;
      if (reason === 'advance') ok = game.advance(t, p);
      else if (reason === 'change') ok = game.changePick(t, p);
      else ok = game.pick(t, p);
      if (!ok) { audio.play('error'); closeSheet(); sync(); return; }
      closeSheet();
      if (S.selected.value || reason === 'advance') select(t);
      afterPick(t, slot, n, remember, reason === 'advance', false);
    },
    laterPick() {
      const sh = pickSheet();
      const t = sheetTower();
      if (!sh || !t || guarded()) return;
      if (sh.offer.reason === 'advance') {
        if (!game.advance(t, null)) { audio.play('error'); closeSheet(); sync(); return; }
        closeSheet();
        select(t);
        afterPick(t, null, sh.offer.pickIndex, false, true, false);
        return;
      }
      uiTap();
      closeSheet();
      sync();
    },
    closeSheet() {
      if (!S.sheet.value) return;
      const sh = S.sheet.value;
      if (sh.kind === 'perk') { if (sh.epic) epicAuto = false; else perkSnooze = game.wave; }
      uiTap();
      closeSheet();
      sync();
    },
    pickPerk(id) {
      const sh = S.sheet.value;
      if (!sh || sh.kind !== 'perk' || guarded()) return;
      if (sh.epic) game.pickEpic(id); else game.pickPerk(id);
      audio.play('perk');
      // Everything waiting in a row: the next perk sheet follows at once (the game stays paused).
      if (game.pendingEpic > 0 ? openPerkSheet(true) : game.pendingPerks > 0 ? openPerkSheet(false) : false) { sync(); return; }
      closeSheet();
      sync();
    },
    laterPerk() {
      const sh = S.sheet.value;
      if (!sh || sh.kind !== 'perk' || guarded()) return;
      if (sh.epic) epicAuto = false; else perkSnooze = game.wave;
      uiTap();
      closeSheet();
      sync();
    },
    openPerks() {
      if (S.screen.value !== 'run' || game.over || S.sheet.value || S.banner.value) return;
      uiTap();
      S.ref.value = null;
      if (game.pendingEpic > 0) openPerkSheet(true);
      else if (game.pendingPerks > 0) openPerkSheet(false);
    },
    nextPickTower() {
      if (!canPlay()) return;
      const list = game.towers.filter((t) => t.pendingPicks > 0);
      if (!list.length) return;
      const cur = view.selected ? list.indexOf(view.selected) : -1;
      uiTap();
      select(list[(cur + 1) % list.length]);
    },
    dismissToast() { S.toast.value = null; },
    closeBanner(next) {
      const b = S.banner.value;
      if (!b || guarded()) return;
      uiTap();
      S.banner.value = null;
      if (b.kind === 'tech') {
        epicAuto = true; // sheet order (b): the epic perk of the new tech level comes next
        const t = towerById(b.towerId);
        if (t && next === 'change' && game.canChangePick(t) && t.lastPick >= 0) openPickSheet(t, 'change', null);
        else if (t && next === 'pick' && t.pendingPicks > 0) openPickSheet(t, 'banked', usablePlan(t, sum3(t.paths)));
      }
      sync();
    },
    openRef(o = {}) {
      if (S.screen.value === 'title') return;
      const t = (o.fromTower !== false ? sheetTower() ?? view.selected : null);
      const family = o.family ?? t?.type ?? 'shooter';
      uiTap();
      S.ref.value = { key: ++seq, family, tierId: o.tierId ?? null, statuses: !!o.statuses, towerId: t && t.type === family ? t.id : 0 };
    },
    closeRef() { uiTap(); S.ref.value = null; sync(); },
    championStart() {
      const r = view.selected;
      if (!r || r.type !== 'rally' || !game.makeChampion || modal()) return;
      uiTap();
      S.toast.value = null;
      S.spot.value = null;
      S.champ.value = { rallyId: r.id, rallyName: formName(r.type, r.age), targetId: 0, targetName: '', refused: '' };
    },
    championConfirm() {
      const cv = S.champ.value;
      const r = cv ? towerById(cv.rallyId) : null;
      if (!cv || !r || !cv.targetId) return;
      const ok = game.makeChampion?.(r, cv.targetId) ?? false;
      audio.play(ok ? 'upgrade' : 'error');
      S.champ.value = null;
      select(r);
      sync();
    },
    championCancel() {
      if (!S.champ.value) return;
      uiTap();
      S.champ.value = null;
    },
    moveStart() { moveStart(); },
    moveConfirm() { if (mm) mm.moveConfirm(); else moveConfirm(); },
    moveCancel() { if (S.move.value) { uiTap(); if (mm) mm.moveEnd(); else moveEnd(); } },
    setPlan(family, plan) {
      data.plans = { ...data.plans, [family]: plan.slice(0, 5) };
      if (!plan.length) { const p = { ...data.plans }; delete p[family]; data.plans = p; }
      persist();
      uiTap();
      snapSelected();
    },
    buyMeta(id: MetaId) {
      const def = metaDefs.find((m) => m.id === id);
      if (!def) return;
      const lv = data.meta[id] ?? 0;
      const price = metaCost(lv);
      if (lv >= def.max || data.shards < price) { audio.play('error'); return; }
      data.shards -= price;
      data.meta[id] = lv + 1;
      persist();
      audio.play('upgrade');
    },
    towerIcon: (type, size, tier) => renderer.towerIcon(type, size, tier),
    enemyIcon: (type, size) => renderer.enemyIcon(type, size),
    ui: uiTap,
  });
  S.iconEpoch.value++;
  if (mm) {
    // the machine tray's pointerdown starts a drag the shell owns (tap to arm, or drag straight onto the board)
    M.act().trayDown = (e: PointerEvent) => {
      const d = mm.trayDown(e);
      if (d) drag = { id: e.pointerId, kind: 'tray', type: null, wasArmed: d.wasArmed, x0: e.clientX, y0: e.clientY, moved: false, reached: false };
    };
    // A second tap where a machine was just tapped opens its tree. Registered before the input guard below, so
    // it sees the tap whatever slid under the finger (the panel, the shifted board).
    window.addEventListener('pointerdown', (e) => {
      if (S.screen.value !== 'run' || game.over || S.rotate.value || (S.paused.value && S.menu.value)) return;
      if (mm.doubleTap(e)) { e.stopPropagation(); if (e.cancelable) e.preventDefault(); }
    }, true);
  }

  // Dev / QA helpers on the handle: the tower view and card numbers for the reference page.
  const numbersFor = (towerId: number, tierId: string): CardNumberSeg[] => {
    const t = towerById(towerId);
    if (!t || !TIERS[tierId as TierId]) return [];
    const vars: Record<string, number> = { ...(t.s as unknown as Record<string, number>), dps: game.dps(t), wave: game.wave };
    const segs = fillCardNumbers(cardLine(tierId as TierId, vars).replace(/→/g, '->').replace(/ · /g, ';'), {});
    const out = game.dpsKnown?.(t) === false ? segs.filter((sg) => !(sg.kind === 'change' && /^dps$/i.test(sg.label.trim()))) : segs;
    return withReach(out, reachNote(t, ''));
  };
  S.refHelpers.numbers = numbersFor;
  S.refHelpers.tower = (id: number) => {
    const t = towerById(id);
    return t ? { family: t.type, split: [t.paths[0], t.paths[1], t.paths[2]] as [number, number, number], age: t.age } : null;
  };

  // ---------- input guard: whatever appears under a finger ignores that finger ----------
  {
    let guardUntil = 0;
    let held = false;              // the guard waits for the pointers that were down when it started
    const downs = new Set<number>();
    const guardOn = (): boolean => held || performance.now() < guardUntil;
    const arm = (): void => { guardUntil = performance.now() + INPUT_GUARD_MS; if (downs.size) held = true; };
    const onBoard = (t: EventTarget | null): boolean => t === canvas;
    window.addEventListener('pointerdown', (e) => {
      downs.add(e.pointerId);
      if (guardOn() && !onBoard(e.target)) { e.stopPropagation(); if (e.cancelable) e.preventDefault(); }
    }, true);
    const lift = (e: PointerEvent): void => {
      downs.delete(e.pointerId);
      if (held && downs.size === 0) { held = false; guardUntil = performance.now() + INPUT_GUARD_MS; }
    };
    window.addEventListener('pointerup', lift, true);
    window.addEventListener('pointercancel', lift, true);
    // Keyboard activation (detail 0) is never a ghost; everything else inside the guard is.
    window.addEventListener('click', (e) => {
      if (guardOn() && e.detail !== 0) { e.stopPropagation(); e.preventDefault(); }
    }, true);
    // Arm on every appearance, wherever it came from (board tap, button, event, timer). Values that merely
    // refresh (the selected tower's view ten times a second) do not count: only a new id or key.
    // Something closing (a field going back to 0) does not arm: the next tap after closing a panel is free.
    const keys = (): (string | number)[] => [
      S.screen.value, S.selected.value?.id ?? 0, S.sheet.value?.key ?? 0, S.banner.value?.key ?? 0, S.ref.value?.key ?? 0,
      S.menu.value ? 1 : 0, S.over.value ? 1 : 0, S.champ.value?.rallyId ?? 0, // the bar appearing; its Confirm (after a board tap) sits away from the finger
      S.toast.value?.key ?? 0,
      // the machine game: its panel, its sheets, its full pages, the age banner, the fit bar
      M.sel.value?.id ?? 0, M.sheet.value?.key ?? 0, M.page.value?.key ?? 0, M.ageBanner.value?.key ?? 0, M.fit.value?.key ?? 0,
    ]; // arming the tray opens nothing under the finger (the cancel button sits in the info line): not guarded
    let last = keys();
    effect(() => {
      const k = keys();
      if (k.some((v, i) => v !== last[i] && v !== 0)) arm();
      last = k;
    });
  }

  // ---------- global input hygiene ----------
  // Unlock/resume audio on every gesture (iOS: 'interrupted' after calls/Siri/backgrounding needs a tap).
  const unlockAudio = () => { if (data.sound) audio.unlock(); };
  document.addEventListener('pointerdown', unlockAudio, true);
  document.addEventListener('touchstart', () => {}, { passive: true }); // enables :active on iOS
  document.addEventListener('touchend', unlockAudio, true);
  const block = (e: Event) => e.preventDefault();
  document.addEventListener('gesturestart', block as EventListener, { passive: false } as AddEventListenerOptions);
  document.addEventListener('gesturechange', block as EventListener, { passive: false } as AddEventListenerOptions);
  document.addEventListener('dblclick', block, { passive: false });
  let lastTouchEnd = 0;
  document.addEventListener('touchend', (e) => {
    const now = e.timeStamp;
    // The hosted machine screen (.mt-root) and text fields look after themselves (touch-action: manipulation):
    // its nodes are not all buttons, and a fast second tap there must stay a tap.
    if (now - lastTouchEnd < 320 && !(e.target as Element | null)?.closest?.('button, .mt-root, input, textarea')) e.preventDefault();
    lastTouchEnd = now;
  }, { passive: false });
  document.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1) { e.preventDefault(); return; }
    const el = e.target as Element | null;
    if (el?.closest?.('.mt-root')) return; // the hosted machine screen scrolls inside itself
    // Overlays and menu cards that are taller than a short screen scroll inside themselves (style.css): the
    // nearest of these that really has something to scroll takes the gesture; otherwise nothing moves.
    let scroller: Element | null = el?.closest?.(SCROLLERS) ?? null;
    while (scroller && scroller.scrollHeight <= scroller.clientHeight + 1 && scroller.scrollWidth <= scroller.clientWidth + 1) scroller = scroller.parentElement?.closest(SCROLLERS) ?? null;
    if (!scroller) e.preventDefault();
  }, { passive: false });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      audio.suspend();
      if (S.screen.value === 'run' && !game.over && !S.paused.value && !modal()) pause();
      save(data);
      persistRun();
    } else if (data.sound) {
      audio.resume();
    }
  });
  window.addEventListener('pagehide', () => { save(data); persistRun(); });

  // Desktop keyboard shortcuts.
  window.addEventListener('keydown', (e) => {
    if (S.screen.value !== 'run' || e.metaKey || e.ctrlKey || e.altKey) return;
    // typing (a build's name, a pasted code) is not a shortcut
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
    if (typing && e.key !== 'Escape') return;
    if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      if (modal()) return;
      if (S.paused.value) resume(); else pause();
    } else if (e.key === 'Escape' && mm) {
      if (S.ref.value) { S.ref.value = null; sync(); }
      else if (!mm.escape() && S.paused.value) resume();
    } else if ((e.key === '1' || e.key === 'm') && mm) {
      if (canPlay()) M.act().trayKey();
    } else if (e.key === 'Escape') {
      if (S.move.value) moveEnd();
      else if (S.champ.value) S.champ.value = null;
      else if (S.ref.value) { S.ref.value = null; sync(); }
      else if (S.sheet.value) S.act().closeSheet();
      else if (S.banner.value) S.act().closeBanner();
      else if (S.armed.value) arm(null);
      else if (view.selected) select(null);
      else if (S.paused.value) resume();
    } else if (/^[1-8]$/.test(e.key) && canPlay() && !mm) {
      const t = towerOrder[Number(e.key) - 1];
      if (!game.isUnlocked(t)) { S.lockedFocus.value = t; audio.play('error'); }
      else if (S.armed.value === t) arm(null);
      else if (game.gold >= game.cost(t)) arm(t);
      else audio.play('error');
    }
  });

  // ---------- loop ----------
  let acc = 0;
  let last = performance.now();
  let lastSync = 0;
  function frame(now: number): void {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.25) dt = 0.25;
    const running = S.screen.value === 'run' && !S.paused.value && !frozen() && !S.rotate.value && !game.over;
    // Only time actually played counts: not paused, in menus or sheets, sideways or hidden
    // (rAF stops while hidden and dt is clamped on return).
    if (running && !document.hidden) playTime += dt;
    let gdt = 0;
    if (running) {
      const sp = S.speed.value;
      acc += dt * sp;
      const maxSteps = 6 * sp;
      let n = 0;
      const age0 = game.worldAge;
      while (acc >= STEP && n < maxSteps) {
        game.step(STEP);
        acc -= STEP;
        n++;
        if (game.over || game.worldAge !== age0) { acc = 0; break; }
      }
      if (acc >= STEP) acc = 0; // stalled: drop the backlog instead of spiralling
      gdt = n * STEP;
    } else {
      acc = 0;
    }
    try {
      fx.update(gdt);
      renderer.draw(now);
    } catch (err) {
      console.error(err);
    }
    // Art still arriving: say so on the board and keep the tray icons fresh until it has.
    const loading = (renderer.loading ?? 0) > 0;
    // The note only appears for a wait the player would notice (0.7 s), so a quick fetch never flashes it.
    if (loading) { if (loadingSince < 0) loadingSince = now; } else loadingSince = -1;
    const showLoading = loading && now - loadingSince > 700 && S.screen.value === 'run';
    if (S.artLoading.value !== showLoading) S.artLoading.value = showLoading;
    if (loading !== wasLoading) {
      wasLoading = loading;
      if (!loading) S.iconEpoch.value++;
    }
    if ((loading || now < iconUntil) && now - lastIconBump > 1500) { lastIconBump = now; S.iconEpoch.value++; }
    if (S.screen.value !== 'run') {
      const ta = loading ? 'loading' : 'ready';
      if (S.titleArt.value !== ta) S.titleArt.value = ta;
      if (startAskAt >= 0 && (!loading || now - startAskAt > START_WAIT_MS)) { startAskAt = -1; S.starting.value = false; newRun(); }
    } else if (startAskAt >= 0) { startAskAt = -1; S.starting.value = false; }
    if (now - lastSync >= 100 || (game.over && !S.over.value)) {
      lastSync = now;
      sync();
    }
  }
  resetRunUi();
  requestAnimationFrame(frame);

  // Handle for automated playtests: only in dev or in builds made with VITE_QA=1 (absent from normal builds).
  if (import.meta.env.DEV || import.meta.env.VITE_QA) {
    (window as unknown as Record<string, unknown>).__td = { get game() { return game; }, view, fx, renderer, S, M, mm, data, ABILITY_DATA };
  }
}
