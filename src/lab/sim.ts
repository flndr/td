// Machine Lab simulation: four independent lanes, each its own real `Game` with a straight lane, fed one spawn
// schedule that is made ONCE by the game's own wave code. No DOM here (tests import it).
//
// How the schedule is made: a reference Game (same straight lane, no towers) sends the wave with its own
// sendWave/spawnEnemy, so kinds, timing, health spread, elites, speed, lateral offset, world age, champions
// and the age boss are exactly the game's. Every enemy it spawns is recorded and taken off its board. Each lane
// then puts the same enemies on its lane at the same game time through `spawnAt` and copies the recorded values
// onto them (the same casts tests/helpers.ts uses). Differences between lanes come only from the towers.
// What is still per lane: the mites a Splitter releases (their spot on the lane is rolled by that lane's game).
import { Game } from '../game';
import { ENEMIES, TOWERS, WAYPOINTS, goldScale, makeWaveFor } from '../config';
import { AGE_BOSS, CLOCK_MASTERY, FAMILIES, UPGRADES_PER_AGE, WORLD_CLOCK, clockAgeOfWave } from '../data/ages';
import { MASTERY_RULES, PRESET_BUILDS } from '../mastery/data/rules';
import { TREE, coreCount, fit, itemSlots, levelCap, nodeLabel, numeral } from '../mastery/model';
import { ITEMS, ITEM_RULES } from '../mastery/data/items';
import type { ItemId, NodeId } from '../mastery/contract';
import type { SimEnemy, SimWaveRun } from '../abilities/api';
import type { AgeIx, Enemy, EnemyId, FxSink, Machine, MetaLevels, PathIx, TargetMode, Tower, TowerId, WaveDef, WaveSpawn, WorldClock } from '../types';

// ---------- lane geometry ----------

/** Row the straight lane runs along (any row of the standard 10 x 14 grid works). */
export const LANE_ROW = 6;
/** Tile-centre waypoints: from half a tile left of the board to half a tile right of it. */
export const LANE_WAYPOINTS: readonly (readonly [number, number])[] = [[-1, LANE_ROW], [10, LANE_ROW]];
/** Rows beside the lane where towers can stand (one above, one below). */
export const SLOT_ROWS: readonly number[] = [LANE_ROW - 1, LANE_ROW + 1];
export const LANES = 4;

/** Lane shapes (one for all lanes of a run). Straight: one run along LANE_ROW. U-turn: two runs on rows 4 and 6
 *  joined at the right (the balance harness's U lane), so beams and splashes cross the lane twice. */
export type LaneShape = 'straight' | 'u';
export const SHAPES: readonly LaneShape[] = ['straight', 'u'];
export interface ShapeDef {
  name: string;
  waypoints: readonly (readonly [number, number])[];
  /** Rows shown (first, last) and the rows towers may stand on (tiles the lane does not use). */
  rows: readonly [number, number];
  slotRows: readonly number[];
}
export const SHAPE: Record<LaneShape, ShapeDef> = {
  straight: { name: 'Straight', waypoints: [[-1, LANE_ROW], [10, LANE_ROW]], rows: [LANE_ROW - 1, LANE_ROW + 1], slotRows: [LANE_ROW - 1, LANE_ROW + 1] },
  u: { name: 'U-turn', waypoints: [[-1, 4], [8, 4], [8, 6], [-1, 6]], rows: [3, 7], slotRows: [3, 5, 7] },
};
export function shapeOf(src: { shape?: LaneShape }): ShapeDef { return SHAPE[src.shape ?? 'straight'] ?? SHAPE.straight; }
/** Default slot: next to the middle of the lane, above it. */
export const DEFAULT_SLOT: readonly [number, number] = [4, LANE_ROW - 1];
export const DT = 1 / 60;
/** Gap between passes when the stream repeats (the game's own gap between waves). */
export const REPEAT_GAP = 4;
/** "Run to the end" stops here at the latest (game seconds), and a repeating stream runs this long. */
export const MAX_RUN = 900;
export const REPEAT_RUN = 120;

export { WAYPOINTS };

// ---------- the enemy source ----------

/** Custom-stream kinds: the seven ordinary kinds, the 10-wave champion and the age boss. */
export type StreamKind = Exclude<EnemyId, 'boss'> | 'champion' | 'ageboss';
export const STREAM_KINDS: readonly StreamKind[] = ['mite', 'runner', 'swarmling', 'brute', 'shield', 'splitter', 'healer', 'champion', 'ageboss'];
export function streamKindName(k: StreamKind): string {
  return k === 'champion' ? 'Champion' : k === 'ageboss' ? 'Age boss' : ENEMIES[k].name;
}

export interface SourceConfig {
  mode: 'wave' | 'custom';
  /** Real wave: wave number 1..200. Custom: "as tough as in wave N". */
  wave: number;
  /** World age shown and used by the lanes (enemy look, ctx.worldAge, Advance prices); -1 = the wave's own. */
  ageOverride: number;
  kinds: StreamKind[];
  count: number;
  /** Seconds between two enemies of the custom stream. */
  spacing: number;
  /** Custom stream: every enemy with the wave's plain health (no spread and no elites). */
  even: boolean;
  repeat: boolean;
  seed: number;
  /** Lane shape of every lane; absent = straight. */
  shape?: LaneShape;
}

export function defaultSource(): SourceConfig {
  return { mode: 'wave', wave: 20, ageOverride: -1, kinds: ['mite'], count: 40, spacing: 0.4, even: false, repeat: false, seed: 1 };
}

/** One enemy of the schedule, as the game spawned it. */
export interface Spawn {
  t: number; type: EnemyId; ageBoss: boolean;
  hp: number; shield: number; armor: number; speed: number; off: number;
  gold: number; xp: number; healT: number; age: AgeIx;
  elite: boolean;
}

export interface Schedule {
  def: WaveDef;        // the wave the lanes treat as the current one (its number, gold, hpMul)
  worldAge: AgeIx;
  spawns: Spawn[];     // sorted by t
  /** Last spawn time; a repeating stream starts again at last + REPEAT_GAP. */
  last: number;
  totalHp: number;     // health + shields of the schedule (Splitter mites not counted)
  label: string;
  shape: LaneShape;
}

type GameInternals = {
  wave: number; worldAge: AgeIx; worldAgeAt: number; lives: number; maxLives: number; gold: number; techLevel: number;
  enemies: SimEnemy[]; runs: SimWaveRun[]; waveCache: Map<number, WaveDef>;
  measureWave(def: WaveDef): void;
};
const X = (g: Game): GameInternals => g as unknown as GameInternals;

function customDef(src: SourceConfig): WaveDef {
  const w = src.wave;
  const spawns: WaveSpawn[] = [];
  const kinds = src.kinds.length ? src.kinds : (['mite'] as StreamKind[]);
  const n = Math.max(1, Math.min(2000, Math.round(src.count)));
  const groups = new Map<EnemyId, number>();
  for (let i = 0; i < n; i++) {
    const k = kinds[i % kinds.length];
    const type: EnemyId = k === 'champion' || k === 'ageboss' ? 'boss' : k;
    spawns.push({ t: 0.05 + i * Math.max(0.02, src.spacing), type, ageBoss: k === 'ageboss' || undefined });
    groups.set(type, (groups.get(type) ?? 0) + 1);
  }
  let gold = 0;
  for (const s of spawns) gold += (ENEMIES[s.type].gold + ENEMIES[s.type].split * ENEMIES.mite.gold) * (s.ageBoss ? AGE_BOSS.gold : 1);
  gold *= goldScale(w);
  const last = spawns[spawns.length - 1].t;
  return {
    w, theme: 'mixed', boss: kinds.includes('champion') || kinds.includes('ageboss'),
    groups: [...groups].map(([type, count]) => ({ type, count })), spawns, dur: last, hpMul: 1, gold,
    ageBoss: kinds.includes('ageboss'),
  };
}

/** Makes the schedule with the game's own wave code (see the file header). */
export function makeSchedule(src: SourceConfig, clock: WorldClock = WORLD_CLOCK): Schedule {
  const w = Math.max(1, Math.min(200, Math.round(src.wave)));
  const s = { ...src, wave: w };
  const def = s.mode === 'wave' ? makeWaveFor(w, clock) : customDef(s);
  const ref = new Game({ seed: s.seed, waypoints: shapeOf(s).waypoints, clock });
  const r = X(ref);
  r.lives = r.maxLives = 1e12;
  r.wave = w - 1;
  if (s.mode === 'custom') r.waveCache.set(w, def);
  ref.start();
  const out: Spawn[] = [];
  const plain = new Map<EnemyId, Enemy>();
  let steps = 0;
  const run = r.runs[0];
  while (run && run.i < run.def.spawns.length && steps < 60 * 3600) {
    ref.step(DT);
    steps++;
    const list = r.enemies;
    for (const e of list) {
      let hp = e.maxHp, shield = e.maxShield, speed = e.speed;
      if (s.mode === 'custom' && s.even) {
        let p = plain.get(e.type);
        if (!p) { p = ref.spawnAt(e.type, 0, 0, w); plain.set(e.type, p); }
        hp = p.maxHp * (e.ageBoss ? AGE_BOSS.hp : 1); shield = p.maxShield * (e.ageBoss ? AGE_BOSS.hp : 1); speed = p.speed;
      }
      out.push({
        t: ref.time, type: e.type, ageBoss: e.ageBoss, hp, shield, armor: e.armor, speed, off: e.off,
        gold: e.gold, xp: e.xp, healT: e.healT, elite: e.elite, age: s.ageOverride >= clock.firstAge ? (s.ageOverride as AgeIx) : e.age,
      });
    }
    list.length = 0;
  }
  out.sort((a, b) => a.t - b.t);
  let totalHp = 0;
  for (const e of out) totalHp += e.hp + e.shield;
  const worldAge = (s.ageOverride >= clock.firstAge ? s.ageOverride : clockAgeOfWave(clock, w)) as AgeIx;
  const label = s.mode === 'wave' ? `Wave ${w}` : `${out.length} x ${s.kinds.map(streamKindName).join(' + ')} (wave ${w})`;
  return { def, worldAge, spawns: out, last: out.length ? out[out.length - 1].t : 0, totalHp, label, shape: s.shape ?? 'straight' };
}

// ---------- machines ----------
// A lane's defenders are machines (the mastery rework: one tower, an AI machine with a mastery tree; the eight
// families are its modules). A machine is built by replaying its config through the game's own buildMachine,
// buyLevel and buyNode, so prices, caps and legality are the game's; the tree model (src/mastery/model.ts) is
// only used to keep a config legal before it is built (fit) and to describe it.

export interface MachineConfig {
  c: number; r: number;
  /** Levels bought, overdrive levels included (a new machine has 1). */
  level: number;
  /** Mastery nodes in the order they are bought. */
  nodes: NodeId[];
  /** Targeting per module (by mastery); absent = the machine's default ('first', or what the game gives). */
  modes: Partial<Record<TowerId, TargetMode>>;
  /** Item slots in order (null = empty); absent = none fitted. In the lab every item is at hand (no stash). */
  items?: (ItemId | null)[];
  /** Preset the build came from (shown only; the nodes are what counts). */
  preset?: string;
}

/** The items a config carries, made legal: only fit items the catalogue knows, no more than the level's slots,
 *  no item twice when the rules forbid it. Trailing empty slots are dropped; absent when nothing is fitted. */
export function fitItems(items: readonly (ItemId | null)[] | undefined, level: number): (ItemId | null)[] | undefined {
  if (!items || !items.length) return undefined;
  const n = itemSlots(level);
  const seen = new Set<string>();
  const out: (ItemId | null)[] = [];
  for (let i = 0; i < Math.min(n, items.length); i++) {
    const id = items[i];
    const ok = !!id && ITEMS.some((it) => it.id === id && it.kind === 'fit') && (ITEM_RULES.stackOnOneMachine || !seen.has(id));
    if (ok) seen.add(id!);
    out.push(ok ? id : null);
  }
  while (out.length && out[out.length - 1] === null) out.pop();
  return out.length ? out : undefined;
}
/** World age the tree sees for a schedule: its world age counted from the Industrial Age (0 Industrial, 1 Modern, 2 Future). */
export function treeAge(worldAge: number): number { return Math.max(0, Math.min(MASTERY_RULES.worldAges.length - 1, worldAge - CLOCK_MASTERY.firstAge)); }

/** The config made legal for a tree world age: nodes that no longer fit (level or age went down) are dropped, in order. */
export function fitMachine(cfg: MachineConfig, tAge: number): { cfg: MachineConfig; dropped: NodeId[] } {
  const level = Math.max(1, Math.min(MAX_LEVEL, Math.round(cfg.level) || 1));
  const f = fit({ level, worldAge: tAge, nodes: cfg.nodes });
  const modes: Partial<Record<TowerId, TargetMode>> = {};
  for (const [k, v] of Object.entries(cfg.modes)) if (f.build.nodes.some((n) => n === `spine:${k}:0`)) modes[k as TowerId] = v;
  const out: MachineConfig = { ...cfg, level, nodes: [...f.build.nodes], modes };
  const items = fitItems(cfg.items, level);
  if (items) out.items = items; else delete out.items;
  return { cfg: out, dropped: [...f.dropped] };
}
/** Highest level the lab lets a machine have (past the point cap every level is overdrive). */
export const MAX_LEVEL = 120;

export function presetMachine(id: string, c: number, r: number): MachineConfig | null {
  const p = PRESET_BUILDS.find((x) => x.id === id);
  return p ? { c, r, level: p.level, nodes: [...p.nodes], modes: {}, preset: p.id } : null;
}
/** The default lab machine: the first preset that fits the Industrial Age, on the default slot. */
export function defaultMachine(c = DEFAULT_SLOT[0], r = DEFAULT_SLOT[1]): MachineConfig {
  const p = PRESET_BUILDS.find((x) => x.worldAge === 0) ?? PRESET_BUILDS[0];
  return p ? { c, r, level: p.level, nodes: [...p.nodes], modes: {}, preset: p.id } : { c, r, level: 1, nodes: [], modes: {} };
}
export function emptyMachine(c: number, r: number, tAge: number): MachineConfig {
  return { c, r, level: levelCap(tAge), nodes: [], modes: {} };
}

/** Text shown when the game has no working machines yet (the simulation's stubs refuse everything). */
export const NO_MACHINES = 'Machines are not in this build of the game yet.';

/** True when this build's Game can place machines (the simulation's implementation has landed). */
export function machinesReady(): boolean {
  const g = new Game({ seed: 1, clock: CLOCK_MASTERY, waypoints: LANE_WAYPOINTS });
  X(g).gold = 1e15;
  return !!(g.buildMachine && g.buildMachine(DEFAULT_SLOT[0], DEFAULT_SLOT[1]));
}

/**
 * Builds a configured machine in `g` with the game's own calls: buildMachine, buyLevel, buyNode, setMode. Returns
 * the machine, or a sentence saying what the game refused.
 */
export function buildMachine(g: Game, cfg: MachineConfig): Machine | string {
  if (!g.buildMachine || !g.buyNode || !g.buyLevel) return NO_MACHINES;
  const m = g.buildMachine(cfg.c, cfg.r);
  if (!m) return g.canBuild(cfg.c, cfg.r) ? NO_MACHINES : 'The game refused to place a machine on this tile.';
  const want = Math.max(1, Math.round(cfg.level));
  if (want > m.level) {
    const got = g.buyLevel(m, want - m.level);
    if (m.level !== want) return `The game sold ${got} of ${want - 1} levels.`;
  }
  for (const id of cfg.nodes) if (!g.buyNode(m, id)) return `The game refused ${nodeLabel(id)}.`;
  // items: every one is at hand in the lab (put into the stash, then fitted with the game's own fitItem)
  const items = cfg.items ?? [];
  for (let i = 0; i < items.length; i++) {
    const id = items[i];
    if (!id) continue;
    if (!g.giveItem(id)) return `The game does not know the item ${id}.`;
    if (!g.fitItem(m, id, i)) { g.stash.pop(); return `The game refused to fit ${ITEMS.find((it) => it.id === id)?.name ?? id}.`; }
  }
  for (const t of m.modules) {
    const mode = cfg.modes[t.type];
    if (mode && g.modes(t).includes(mode)) g.setMode(t, mode);
  }
  return m;
}

/** Gold put into a machine (the game's machineGold, else its own spent plus its modules'). */
export function machineGold(g: Game, m: Machine): number {
  if (g.machineGold) return g.machineGold(m);
  let s = m.spent;
  for (const t of m.modules) s += t.spent;
  return s;
}

/** The modules a config installs, in install order (from its nodes). */
export function configLanes(cfg: MachineConfig): TowerId[] {
  const out: TowerId[] = [];
  for (const id of cfg.nodes) { const m = /^spine:([a-z]+):0$/.exec(id); if (m) out.push(m[1] as TowerId); }
  return out;
}

/** Short words for a machine: "Signal Gun L12: Gun II, Command I" (lane titles and core grades). */
export function machineTitle(cfg: MachineConfig): string {
  const b = { level: cfg.level, worldAge: 2, nodes: cfg.nodes };
  const lanes = configLanes(cfg).map((m) => `${TREE.lane[m].title} ${numeral(coreCount(b, m) - 1)}`);
  const preset = PRESET_BUILDS.find((p) => p.id === cfg.preset);
  const same = preset && preset.nodes.length === cfg.nodes.length && preset.nodes.every((n, i) => n === cfg.nodes[i]) && preset.level === cfg.level;
  return `${same ? preset!.name + ' ' : ''}L${cfg.level}${lanes.length ? ': ' + lanes.join(', ') : ': empty'}`;
}

// ---------- towers (the old family towers; kept for the balance harness, scripts/lane.ts) ----------

export interface TowerConfig {
  family: TowerId;
  c: number; r: number;
  age: AgeIx;
  /** Track levels bought (on top of the levels a late family is built with). */
  buy: [number, number, number];
  /** Ability tiers owned on paths A, B, C. */
  paths: [number, number, number];
  mode: TargetMode;
  /** Order the picks are taken in (path per pick, oldest first); its counts always equal `paths` (normalize). */
  order?: PathIx[];
  /** Rally only: tile of the tower this Rally makes its champion by hand (Make champion); absent = the game's own choice. */
  champion?: [number, number] | null;
  /** Overtime levels per absolute age (0..4): the tracks bought past that age's five, in order. Absent = none. */
  ot?: (0 | 1 | 2)[][];
}

/** `order` brought in line with `paths`: picks kept in their order while counts allow, missing ones added round robin. */
export function fixOrder(paths: readonly number[], order: readonly number[] | undefined): PathIx[] {
  const left = [...paths];
  const out: PathIx[] = [];
  for (const p of order ?? []) if (p >= 0 && p <= 2 && left[p] > 0) { left[p]--; out.push(p as PathIx); }
  return out.concat(pickOrder(left));
}
export function otCount(c: TowerConfig): [number, number, number] {
  const n: [number, number, number] = [0, 0, 0];
  for (const a of c.ot ?? []) for (const k of a ?? []) n[k]++;
  return n;
}
export function hasOvertime(c: TowerConfig): boolean { return (c.ot ?? []).some((a) => a && a.length > 0); }
export function firstAgeOf(f: TowerId): AgeIx { return FAMILIES[f].firstAge; }
/** Picks a tower has earned at `age`: one per Advance, plus one at build for late families. */
export function picksEarned(f: TowerId, age: number): number {
  const fam = FAMILIES[f];
  return Math.max(0, age - fam.firstAge) + (fam.buildPick ? 1 : 0);
}
/** Track levels a family is built with (late families get the levels of the ages they skipped). */
export function freeLevels(f: TowerId): [number, number, number] {
  const g = new Game({ seed: 1, waypoints: LANE_WAYPOINTS });
  X(g).techLevel = 5; X(g).gold = 1e15;
  const t = g.build(f, DEFAULT_SLOT[0], DEFAULT_SLOT[1]);
  return t ? [t.lv[0], t.lv[1], t.lv[2]] : [0, 0, 0];
}
const FREE = {} as Record<TowerId, [number, number, number]>;
export function free(f: TowerId): [number, number, number] { return (FREE[f] ??= freeLevels(f)); }
export function minBuy(f: TowerId, age: number): number { return UPGRADES_PER_AGE * Math.max(0, age - firstAgeOf(f)); }
export function maxBuy(f: TowerId, age: number): number {
  const fr = free(f);
  const caps = TOWERS[f].tracks.map((t, i) => t.max - fr[i]);
  const capSum = caps[0] + caps[1] + caps[2];
  return age >= 5 ? Math.min(capSum, 200) : Math.min(capSum, minBuy(f, age) + UPGRADES_PER_AGE);
}
export function trackCap(f: TowerId, i: number): number { return TOWERS[f].tracks[i].max - free(f)[i]; }

/** Brings a config inside the rules (after a family or age change). */
export function normalize(c: TowerConfig): TowerConfig {
  const f = c.family;
  const age = Math.max(firstAgeOf(f), Math.min(5, c.age)) as AgeIx;
  const buy = c.buy.map((v, i) => Math.max(0, Math.min(trackCap(f, i), Math.round(v)))) as [number, number, number];
  const lo = minBuy(f, age), hi = maxBuy(f, age);
  let sum = buy[0] + buy[1] + buy[2];
  for (let i = 0; i < 3 && sum < lo; i++) { const add = Math.min(lo - sum, trackCap(f, i) - buy[i]); buy[i] += add; sum += add; }
  for (const i of [2, 1, 0]) { if (sum <= hi) break; const cut = Math.min(sum - hi, buy[i]); buy[i] -= cut; sum -= cut; }
  const picks = FAMILIES[f].picks;
  const paths = c.paths.map((v) => Math.max(0, Math.min(picks, Math.round(v)))) as [number, number, number];
  const earned = picksEarned(f, age);
  for (const i of [2, 1, 0]) { const over = paths[0] + paths[1] + paths[2] - earned; if (over <= 0) break; paths[i] -= Math.min(over, paths[i]); }
  const out: TowerConfig = { ...c, age, buy, paths, order: fixOrder(paths, c.order) };
  if (f !== 'rally') delete out.champion;
  const first = firstAgeOf(f);
  const fullNow = age < 5 && sum >= hi;
  const ot: (0 | 1 | 2)[][] = [];
  const room = [0, 1, 2].map((i) => trackCap(f, i) - buy[i]);
  for (let a = 0; a < 5; a++) {
    const ok = a >= first && (a < age || (a === age && fullNow));
    ot.push(ok ? (c.ot?.[a] ?? []).filter((k) => k >= 0 && k <= 2 && room[k]-- > 0) : []);
  }
  while (ot.length && !ot[ot.length - 1].length) ot.pop();
  if (ot.length) out.ot = ot; else delete out.ot;
  return out;
}

export function newTower(family: TowerId, c: number, r: number, age?: number): TowerConfig {
  const a = age ?? firstAgeOf(family);
  return normalize({ family, c, r, age: a as AgeIx, buy: [0, 0, 0], paths: [0, 0, 0], mode: 'first' });
}
export function defaultTower(): TowerConfig {
  return normalize({ family: 'shooter', c: DEFAULT_SLOT[0], r: DEFAULT_SLOT[1], age: 2, buy: [6, 2, 2], paths: [2, 0, 0], mode: 'first' });
}
/** Order the picks are taken in: round robin over the paths (as tests/helpers.ts advanceTo does). */
export function pickOrder(paths: readonly number[]): PathIx[] {
  const left = [...paths];
  const out: PathIx[] = [];
  while (left[0] + left[1] + left[2] > 0) for (let p = 0; p < 3; p++) if (left[p] > 0) { left[p]--; out.push(p as PathIx); }
  return out;
}

/** Builds a configured old family tower with the game's own build, upgrade, advance, pick and setMode. */
export function buildTower(g: Game, cfg: TowerConfig, info?: { otPaid: number }): Tower | string {
  const c = normalize(cfg);
  const t = g.build(c.family, c.c, c.r);
  if (!t) return 'The game refused to build here';
  const seq = c.order ?? pickOrder(c.paths);
  let pi = 0;
  const left = [...c.buy];
  const buy = (n: number): boolean => {
    while (n > 0) {
      const tr = left.findIndex((v) => v > 0);
      if (tr < 0) return false;
      const k = g.upgrade(t, tr as 0 | 1 | 2, Math.min(n, left[tr]));
      if (k <= 0) return false;
      left[tr] -= k; n -= k;
    }
    return true;
  };
  const overtime = (): string => {
    for (const k of c.ot?.[t.age] ?? []) {
      const q = g.upgradeQuote(t, k, 1);
      if (g.upgrade(t, k, 1) !== 1) return 'An overtime level was refused';
      if (info && q.overtime && q.surcharge) info.otPaid += q.cost - q.cost / q.surcharge;
    }
    return '';
  };
  if (FAMILIES[c.family].buildPick && pi < seq.length && t.pendingPicks > 0) g.pick(t, seq[pi++]);
  while (t.age < c.age) {
    if (!buy(UPGRADES_PER_AGE - t.ageUps)) return 'Not enough upgrades for this age';
    const e = overtime();
    if (e) return e;
    if (!g.advance(t, pi < seq.length ? seq[pi++] : null)) return 'The game refused the Advance';
  }
  for (let tr = 0; tr < 3; tr++) if (left[tr] > 0 && g.upgrade(t, tr as 0 | 1 | 2, left[tr]) !== left[tr]) return 'An upgrade was refused';
  if (c.age < 5) { const e = overtime(); if (e) return e; }
  while (pi < seq.length && t.pendingPicks > 0) g.pick(t, seq[pi++]);
  const modes = g.modes(t);
  if (modes.includes(c.mode)) g.setMode(t, c.mode);
  return t;
}

// ---------- one lane ----------

/** Visual events of a lane (only collected while drawn). Coordinates in tiles, time = lane game time. */
export interface Shot { kind: 'line' | 'beam' | 'bolt' | 'ring' | 'blast' | 'hit'; t: number; pts: number[]; r: number; color: string }
export interface FloatText { t: number; x: number; y: number; str: string; crit: boolean }

export interface LaneStats {
  dealt: number; kills: number; leaked: number; leakedHp: number;
  spawned: number; spawnedHp: number;
  spent: number; time: number; active: number;
  clearAt: number;      // seconds from the stream start until the first pass was cleared; -1 while not
  passes: number;       // passes fully cleared (repeat)
  dps: number; recent: number; perGold: number; stopped: number;
  /** Gold paid out by the lane's Treasuries (their own payouts, not kill gold). */
  income: number;
  done: boolean;
}

/** Enemy kind for per-kind counts: the seven kinds, 'champion' and 'ageboss'. */
export function kindOf(e: Enemy): StreamKind { return e.type === 'boss' ? (e.ageBoss ? 'ageboss' : 'champion') : e.type; }

export class Lane {
  game!: Game;
  machines: { cfg: MachineConfig; m: Machine | null; err: string }[] = [];
  shots: Shot[] = [];
  texts: FloatText[] = [];
  drawFx = false;
  private sched: Schedule;
  private repeat: boolean;
  private k = 0;              // next spawn of the current pass
  private passStart = 0;      // lane time the current pass started
  private passRuns: SimWaveRun[] = [];
  private leakedHp = 0;
  private spawned = 0;
  private spawnedHp = 0;
  private clearAt = -1;
  private passes = 0;
  private samples: number[] = []; // dealt at each quarter second (recent dps)
  private sampleT = 0;
  private lastActive = 0;
  private meta: MetaLevels;
  /** Kills and leaks per enemy kind (diagnosis). */
  kindKills: Partial<Record<StreamKind, number>> = {};
  kindLeaks: Partial<Record<StreamKind, number>> = {};
  /** Damage dealt at the end of every game second (diagnosis: damage over time). */
  timeline: number[] = [];

  constructor(public ix: number, cfgs: MachineConfig[], sched: Schedule, repeat: boolean, meta: MetaLevels = {}) {
    this.sched = sched;
    this.repeat = repeat;
    this.meta = meta;
    this.reset(cfgs);
  }

  private fx(): FxSink {
    const L = this;
    const push = (kind: Shot['kind'], pts: number[], r: number, color: string) => {
      if (!L.drawFx) return;
      if (L.shots.length > 160) L.shots.splice(0, L.shots.length - 120);
      L.shots.push({ kind, t: L.game.time, pts, r, color });
    };
    return {
      tracer(x0, y0, x1, y1, color) { push('line', [x0, y0, x1, y1], 0, color); },
      beam(x0, y0, x1, y1, width, color) { push('beam', [x0, y0, x1, y1], width, color); },
      bolt(points, color) { push('bolt', points.slice(), 0, color); },
      ring(x, y, r, color) { push('ring', [x, y], r, color); },
      blast(x, y, r, color) { push('blast', [x, y], r, color); },
      hit(x, y, color) { push('hit', [x, y], 0.12, color); },
      death(e) { const k = kindOf(e); L.kindKills[k] = (L.kindKills[k] ?? 0) + 1; },
      spawn() {},
      leak(e) { L.leakedHp += Math.max(0, e.hp) + Math.max(0, e.shield); const k = kindOf(e); L.kindLeaks[k] = (L.kindLeaks[k] ?? 0) + 1; },
      text(x, y, str, kind) {
        if (!L.drawFx || (kind !== 'dmg' && kind !== 'crit')) return;
        if (L.texts.length >= 10) L.texts.shift();
        L.texts.push({ t: L.game.time, x, y, str, crit: kind === 'crit' });
      },
      shake() {}, towerEvent() {}, worldAge() {}, ability(_tier, x, y, x1, y1, r, src) { push('ring', [x, y, x1, y1], Math.max(0.2, r), src?.def.color ?? '#fff'); },
    };
  }

  /** New game, machines rebuilt from their configs, stream back at its start. */
  reset(cfgs: MachineConfig[], sched = this.sched, repeat = this.repeat, meta = this.meta): void {
    this.sched = sched; this.repeat = repeat; this.meta = meta;
    const g = new Game({ seed: 4242, waypoints: SHAPE[sched.shape].waypoints, fx: this.fx(), meta, clock: CLOCK_MASTERY });
    this.game = g;
    const x = X(g);
    x.techLevel = 5;
    x.gold = 1e15;
    x.lives = x.maxLives = 1e12;
    // the lanes live in the schedule's wave and world (ability numbers per wave, the tree's world age)
    x.wave = sched.def.w;
    x.worldAge = sched.worldAge;
    x.measureWave(sched.def);
    this.machines = cfgs.map((cfg) => {
      const r = buildMachine(g, cfg);
      return typeof r === 'string' ? { cfg, m: null, err: r } : { cfg, m: r, err: '' };
    });
    // the wave clock runs (Treasury payouts, Mercenaries, Rally beats and other timers need a started game), but
    // the game never sends a wave of its own: the lab places the schedule itself
    (g as unknown as { started: boolean; nextWaveIn: number }).started = true;
    (g as unknown as { started: boolean; nextWaveIn: number }).nextWaveIn = Infinity;
    g.takeEvents();
    this.shots.length = 0; this.texts.length = 0;
    this.k = 0; this.passStart = 0; this.passRuns = []; this.leakedHp = 0; this.spawned = 0; this.spawnedHp = 0;
    this.kindKills = {}; this.kindLeaks = {}; this.timeline = [];
    this.clearAt = -1; this.passes = 0; this.samples = [0]; this.sampleT = 0; this.lastActive = 0;
    this.startPass();
  }

  private startPass(): void {
    const def = this.sched.def;
    const run: SimWaveRun = { def, i: def.spawns.length, t: 0, left: this.sched.spawns.length, cleared: false };
    X(this.game).runs.push(run);
    this.passRuns.push(run);
    this.k = 0;
  }

  /** All of the stream spawned and nothing left alive (non-repeating), or the time limit. */
  get done(): boolean {
    const g = this.game;
    if (g.time >= (this.repeat ? REPEAT_RUN : MAX_RUN)) return true;
    return !this.repeat && this.k >= this.sched.spawns.length && g.enemies.length === 0;
  }

  step(): void {
    const g = this.game;
    const sp = this.sched.spawns;
    const due = g.time + DT + 1e-9 - this.passStart;
    const run = this.passRuns[this.passRuns.length - 1];
    while (this.k < sp.length && sp[this.k].t <= due) {
      const s = sp[this.k++];
      const e = g.spawnAt(s.type, 0, s.off, this.sched.def.w) as SimEnemy;
      e.run = run;
      e.hp = e.maxHp = e.maxHp0 = s.hp;
      e.shield = e.maxShield = s.shield;
      e.armor = s.armor; e.speed = s.speed; e.gold = s.gold; e.xp = s.xp; e.healT = s.healT;
      e.age = s.age; e.ageBoss = s.ageBoss; e.elite = s.elite;
      this.spawned++;
      this.spawnedHp += s.hp + s.shield;
    }
    if (this.repeat && this.k >= sp.length && g.time + DT >= this.passStart + this.sched.last + REPEAT_GAP) {
      this.passStart = g.time + DT;
      this.startPass();
    }
    g.step(DT);
    // passes cleared
    for (const r of this.passRuns) if (r.left <= 0 && !(r as { counted?: boolean }).counted) {
      (r as { counted?: boolean }).counted = true;
      this.passes++;
      if (this.clearAt < 0) this.clearAt = g.time;
    }
    if (g.enemies.length > 0 || this.k < sp.length) this.lastActive = g.time;
    this.sampleT += DT;
    if (Math.floor(g.time + 1e-9) > this.timeline.length) this.timeline.push(g.stats.dealt);
    if (this.sampleT >= 0.25 - 1e-9) {
      this.sampleT = 0;
      this.samples.push(g.stats.dealt);
      if (this.samples.length > 13) this.samples.shift();
    }
    if (this.drawFx) {
      const tt = g.time;
      while (this.shots.length && tt - this.shots[0].t > 0.5) this.shots.shift();
      while (this.texts.length && tt - this.texts[0].t > 0.8) this.texts.shift();
    }
  }

  stats(): LaneStats {
    const g = this.game;
    const dealt = g.stats.dealt;
    let spent = 0, income = 0;
    for (const x of this.machines) if (x.m) {
      spent += machineGold(g, x.m);
      for (const t of x.m.modules) if (t.type === 'treasury') income += g.familyView(t).treasury?.total.gold ?? 0;
    }
    const active = Math.max(DT, this.clearAt >= 0 && !this.repeat ? this.clearAt : this.lastActive);
    const s = this.samples;
    const recent = s.length > 1 ? (s[s.length - 1] - s[0]) / ((s.length - 1) * 0.25) : 0;
    return {
      dealt, kills: g.stats.kills, leaked: g.stats.leaked, leakedHp: this.leakedHp,
      spawned: this.spawned, spawnedHp: this.spawnedHp, spent, time: g.time, active,
      clearAt: this.clearAt, passes: this.passes,
      dps: dealt / active, recent, perGold: spent > 0 ? dealt / spent : 0,
      stopped: this.spawnedHp > 0 ? Math.max(0, 1 - this.leakedHp / this.spawnedHp) : 1,
      income, done: this.done,
    };
  }

  get shapeDef(): ShapeDef { return SHAPE[this.sched.shape]; }

  machineAt(c: number, r: number): number { return this.machines.findIndex((t) => t.cfg.c === c && t.cfg.r === r); }
}

