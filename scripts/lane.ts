// Straight-lane harness for balance work (headless Tower Lab). One tower (plus optional support towers) on a
// straight lane, built through the game's own API with unlimited gold, against real waves whose spawn schedule
// is recorded once by the game's own wave code (src/lab/sim.ts makeSchedule) and replayed identically for every
// configuration. Prices are those of the tower in its own world age (no "ahead" premium), whatever the waves.
//
//   bun run scripts/lane.ts run  --lane <towers> [--lane <towers> ...] [options]
//   bun run scripts/lane.ts sweep <family> [options]
//   bun run scripts/lane.ts worth [options]           (every family, standard tower, every age, own world)
//   bun run scripts/lane.ts --help
//
// See usage() below for the tower syntax and all options.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Game } from '../src/game';
import { START_GOLD, WAVE_GAP, makeWave } from '../src/config';
import { FAMILIES, FAMILY_IDS, worldAgeOfWave } from '../src/data/ages';
import {
  LANE_WAYPOINTS, buildTower, makeSchedule, normalize, picksEarned, defaultSource,
  type Schedule, type Spawn, type TowerConfig,
} from '../src/lab/sim';
import type { SimEnemy, SimWaveRun } from '../src/abilities/api';
import type { AgeIx, MetaLevels, TargetMode, Tower, TowerId, WaveDef } from '../src/types';
import { PLANS } from './bots';
import { DECENT } from './sim';

const DT = 1 / 60;
const MAX_TIME = 900;
export const DAMAGE_FAMILIES: TowerId[] = ['shooter', 'bombard', 'marksman', 'plague', 'storm'];
export const SUPPORT_FAMILIES: TowerId[] = ['snare', 'rally', 'treasury'];
/** Main tower and the default spots for support towers (the lane runs along row 6, x from -1 to 10). */
export const MAIN_AT: [number, number] = [4, 5];
export const SUPPORT_AT: [number, number][] = [[4, 7], [5, 5], [3, 5], [5, 7], [3, 7], [6, 5], [2, 5]];
/** Lane shapes: the lab's straight lane, and a U (two runs on rows 4 and 6, turning at column 8, the towers on
 *  row 5 between them) where a beam or a long range crosses the lane twice, as at the real map's bends. */
export interface Shape { name: string; waypoints: readonly (readonly [number, number])[]; main: [number, number]; support: [number, number][]; rally: [number, number][] }
export const SHAPES: Record<string, Shape> = {
  // a Rally's base reach is 1.8 tiles: on the straight lane it stands behind the main tower, touching it and its neighbours
  straight: { name: 'straight', waypoints: LANE_WAYPOINTS, main: MAIN_AT, support: SUPPORT_AT, rally: [[4, 4], [5, 4], [3, 4], [6, 4]] },
  u: { name: 'u', waypoints: [[-1, 4], [8, 4], [8, 6], [-1, 6]], main: [4, 5], support: [[5, 5], [3, 5], [6, 5], [2, 5], [4, 3], [4, 7], [5, 3]], rally: [[4, 3], [4, 7], [5, 3], [3, 3]] },
};
let SHAPE: Shape = SHAPES.straight;
/** Sets the lane shape for every following run ('straight' or 'u'). */
export function setShape(name: string): void {
  const sh = SHAPES[name];
  if (!sh) throw new Error(`unknown lane shape "${name}" (straight or u)`);
  SHAPE = sh;
}
const ALL_META: MetaLevels = { dmg: 30, heirloom: 12, gold: 20, start: 20, xp: 15, lives: 10, crit: 10 };

/** Generic level-up perks a run typically holds at wave w (fitted to the mixed bot at waves 45 and 75: Hollow
 *  Points, Overclock, Sharp Eyes, Lethality, Echo, Long Sight; no family perks, no Chain Reaction or Culling). */
export function typicalPerks(w: number): Record<string, number> {
  return {
    dmg: Math.round(w * 0.135), rate: Math.round(2 + w * 0.06), crit: Math.min(12, Math.round(w / 12)),
    critmul: Math.floor(w / 40), echo: Math.min(8, Math.round(w / 9)), range: Math.min(8, Math.floor(w / 45)),
  };
}

type GameX = {
  started: boolean; nextWaveIn: number;
  perks: Map<string, number>; recompute(): void;
  wave: number; worldAge: AgeIx; lives: number; maxLives: number; gold: number; techLevel: number;
  enemies: SimEnemy[]; runs: SimWaveRun[]; measureWave(def: WaveDef): void;
};
const X = (g: Game): GameX => g as unknown as GameX;

// ------------------------------------------------------------------ towers

export type Build = 'none' | 'A' | 'B' | 'C' | 'plan' | [number, number, number];
export interface TowerSpec { family: TowerId; age: number; build: Build; buy?: [number, number, number]; at?: [number, number]; mode?: TargetMode }

/** Standard investment: five upgrades per age passed and in the current age, 3 / 1 / 1 over the tracks. */
export function stdBuy(f: TowerId, age: number): [number, number, number] {
  const n = Math.max(1, age - FAMILIES[f].firstAge + 1);
  return [3 * n, n, n];
}

/** Ability tiers per path for a build at `age` (picks earned by then). */
export function pathsFor(f: TowerId, age: number, b: Build): [number, number, number] {
  const n = picksEarned(f, age), max = FAMILIES[f].picks;
  if (Array.isArray(b)) return b;
  if (b === 'none') return [0, 0, 0];
  if (b === 'A' || b === 'B' || b === 'C') { const p: [number, number, number] = [0, 0, 0]; p['ABC'.indexOf(b)] = Math.min(n, max); return p; }
  const p: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < n; i++) { const want = PLANS[f][i] ?? 0; if (p[want] < max) p[want]++; else { const o = [0, 1, 2].find((k) => p[k] < max); if (o !== undefined) p[o]++; } }
  return p;
}

export function toConfig(s: TowerSpec, at: [number, number]): TowerConfig {
  const age = Math.max(FAMILIES[s.family].firstAge, Math.min(5, s.age));
  // buy: the requested spread, topped up / trimmed by normalize() to what the game allows at that age
  return normalize({
    family: s.family, c: at[0], r: at[1], age: age as AgeIx,
    buy: s.buy ?? stdBuy(s.family, age), paths: pathsFor(s.family, age, s.build), mode: s.mode ?? 'first',
  });
}

export function specName(s: TowerSpec): string {
  const b = Array.isArray(s.build) ? s.build.join('-') : s.build;
  return `${s.family}/a${s.age}/${b}${s.buy ? '/u' + s.buy.join('.') : ''}`;
}

// ------------------------------------------------------------------ schedules

export interface Stream { spawns: (Spawn & { seg: number })[]; defs: WaveDef[]; worldAge: AgeIx; label: string; last: number }
const schedCache = new Map<string, Schedule>();
function sched(w: number, world: number, seed: number): Schedule {
  const k = `${w}/${world}/${seed}`;
  let s = schedCache.get(k);
  if (!s) { s = makeSchedule({ ...defaultSource(), mode: 'wave', wave: w, ageOverride: world, seed }); schedCache.set(k, s); }
  return s;
}

/** Gold a board has by wave w: the start gold plus every wave's kill gold so far (the mixed bot's board is about
 *  1.2 times this: clear bonuses and perks). */
const boardCache: number[] = [START_GOLD];
export function boardGold(w: number): number {
  for (let i = boardCache.length; i <= w; i++) boardCache[i] = boardCache[i - 1] + makeWave(i).gold;
  return boardCache[w];
}
/** Gold of the standard tower of an age: mean spend of the damage families' standard plan tower at that age. */
const stdCache = new Map<number, number>();
export function stdGold(age: number): number {
  let v = stdCache.get(age);
  if (v === undefined) {
    const fams = DAMAGE_FAMILIES.filter((d) => FAMILIES[d].firstAge <= age);
    v = fams.reduce((a, d) => a + spendOf({ family: d, age, build: 'plan' }), 0) / fams.length;
    stdCache.set(age, v);
  }
  return v;
}
/**
 * Calibrated load (scripts/lane-cal.json, made by `lane.ts calibrate` and then kept fixed so that before-and-after
 * comparisons meet the same enemies): per world age, the health factor at which the damage families' standard
 * plan towers of that age stop half of a regular wave on average, expressed relative to the share a standard
 * tower would carry on a board of the wave's gold (stdGold / boardGold). A single tower on a straight lane is far
 * weaker than a real board per gold (U-turns, Rallies, perks, towers ahead of the world), hence the calibration.
 */
const CAL_FILE = join(import.meta.dir, 'lane-cal.json');
let CAL: number[] | null = existsSync(CAL_FILE) ? (JSON.parse(readFileSync(CAL_FILE, 'utf8')).share as number[]) : null;
/** Health factor of wave w at load L (L = 1: the calibrated load; 2: twice as much health). 0 = the full wave. */
export function loadHp(w: number, load: number): number {
  if (!(load > 0)) return 1;
  const a = worldAgeOfWave(w);
  const share = stdGold(a) / boardGold(w);
  return load * share * (CAL ? CAL[a] : 1);
}

/** Waves w .. w+n-1 one after another (the game's gap between waves), each `dense` times overlapped, health x hp. */
export function makeStream(w: number, n: number, opt: { world?: number; seed?: number; dense?: number; hp?: number; load?: number } = {}): Stream {
  const seed = opt.seed ?? 1, dense = Math.max(1, opt.dense ?? 1), hp0 = opt.hp ?? 1, load = opt.load ?? 0;
  const spawns: Stream['spawns'] = [];
  const defs: WaveDef[] = [];
  let t0 = 0, worldAge = 0 as AgeIx;
  for (let i = 0; i < n; i++) {
    const s = sched(w + i, opt.world ?? -1, seed);
    if (i === 0) worldAge = s.worldAge;
    defs.push(s.def);
    const hp = hp0 * loadHp(w + i, load);
    for (let d = 0; d < dense; d++) for (const e of s.spawns) spawns.push({ ...e, t: t0 + e.t + d * 0.29, hp: e.hp * hp, shield: e.shield * hp, seg: i });
    t0 += s.last + (dense - 1) * 0.29 + WAVE_GAP;
  }
  spawns.sort((a, b) => a.t - b.t);
  const label = `wave ${w}${n > 1 ? '-' + (w + n - 1) : ''}${dense > 1 ? ' x' + dense : ''}${hp0 !== 1 ? ' hp x' + hp0 : ''}${load > 0 ? ` load ${load} (hp x${fmt(loadHp(w, load))})` : ' full wave'} (world ${worldAge})`;
  return { spawns, defs, worldAge, label, last: spawns.length ? spawns[spawns.length - 1].t : 0 };
}

// ------------------------------------------------------------------ one lane run

export interface LaneResult {
  dealt: number; kills: number; spawned: number; leaked: number; spawnedHp: number; leakedHp: number;
  stoppedHp: number; gate: number; time: number; spent: number; mainSpent: number; gold: number;
  /** Health kept from the gate per gold spent on all towers of the lane. */
  worth: number; err: string;
  /** Runs summed into this result (sumResults). */
  runs?: number;
}

export function runLane(towers: TowerSpec[], stream: Stream, opt: { seed?: number; meta?: MetaLevels; perks?: boolean } = {}): LaneResult {
  let leakedHp = 0;
  const g = new Game({
    seed: 4242 + (opt.seed ?? 1), waypoints: SHAPE.waypoints, meta: opt.meta ?? {},
    fx: { tracer() {}, beam() {}, bolt() {}, ring() {}, blast() {}, hit() {}, death() {}, spawn() {}, text() {}, shake() {}, towerEvent() {}, worldAge() {}, ability() {},
      leak(e) { leakedHp += Math.max(0, e.hp) + Math.max(0, e.shield); } },
  });
  const x = X(g);
  x.techLevel = 5; x.gold = 1e15; x.lives = x.maxLives = 1e12;
  if (opt.perks !== false) { for (const [k, v] of Object.entries(typicalPerks(stream.defs[0].w))) if (v > 0) x.perks.set(k, v); x.recompute(); }
  // build each tower priced in its own world age (no "ahead" premium); then move to the stream's wave and world
  const built: Tower[] = [];
  let err = '';
  let si = 0, ri = 0;
  towers.forEach((s, i) => {
    const at = s.at ?? (i === 0 ? SHAPE.main : s.family === 'rally' ? SHAPE.rally[ri++ % SHAPE.rally.length] : SHAPE.support[si++ % SHAPE.support.length]);
    const cfg = toConfig(s, at);
    x.wave = 30 * cfg.age + 1; x.worldAge = cfg.age;
    const r = buildTower(g, cfg);
    if (typeof r === 'string') err ||= `${specName(s)}: ${r}`; else built.push(r);
  });
  x.wave = stream.defs[0].w; x.worldAge = stream.worldAge;
  x.measureWave(stream.defs[0]);
  // the game clock runs (Treasury timers and other wave-clock mechanics need started), but the game never sends
  // a wave of its own: the stream is the only source of enemies
  x.started = true; x.nextWaveIn = Infinity;
  g.takeEvents();
  const runs: SimWaveRun[] = stream.defs.map((def) => ({ def, i: def.spawns.length, t: 0, left: 0, cleared: false }));
  const perSeg = stream.defs.map(() => 0);
  for (const s of stream.spawns) perSeg[s.seg]++;
  runs.forEach((r, i) => { r.left = perSeg[i]; x.runs.push(r); });
  const goldAt0 = g.stats.goldEarned;
  let k = 0, spawnedHp = 0, spawned = 0, seg = 0;
  const sp = stream.spawns;
  while (g.time < MAX_TIME) {
    const due = g.time + DT + 1e-9;
    while (k < sp.length && sp[k].t <= due) {
      const s = sp[k++];
      if (s.seg > seg) { seg = s.seg; x.wave = stream.defs[seg].w; x.measureWave(stream.defs[seg]); }
      const e = g.spawnAt(s.type, 0, s.off, stream.defs[s.seg].w) as SimEnemy;
      e.run = runs[s.seg];
      e.hp = e.maxHp = e.maxHp0 = s.hp;
      e.shield = e.maxShield = s.shield;
      e.armor = s.armor; e.speed = s.speed; e.gold = s.gold; e.xp = s.xp; e.healT = s.healT;
      e.age = s.age; e.ageBoss = s.ageBoss;
      spawned++; spawnedHp += s.hp + s.shield;
    }
    g.step(DT);
    if (k >= sp.length && g.enemies.length === 0) break;
  }
  let spent = 0;
  for (const t of built) spent += t.spent;
  const mainSpent = built[0]?.spent ?? 0;
  const stoppedHp = Math.max(0, spawnedHp - leakedHp);
  return {
    dealt: g.stats.dealt, kills: g.stats.kills, spawned, leaked: g.stats.leaked, spawnedHp, leakedHp, stoppedHp,
    gate: 1e12 - x.lives, time: g.time, spent, mainSpent, gold: g.stats.goldEarned - goldAt0,
    worth: spent > 0 ? stoppedHp / spent : 0, err,
  };
}

/** Gold a tower costs when built in its own world age (the same build as in runLane). */
export function spendOf(spec: TowerSpec): number {
  const g = new Game({ seed: 1, waypoints: LANE_WAYPOINTS });
  const x = X(g);
  x.techLevel = 5; x.gold = 1e15;
  const cfg = toConfig(spec, MAIN_AT);
  x.wave = 30 * cfg.age + 1; x.worldAge = cfg.age;
  const r = buildTower(g, cfg);
  return typeof r === 'string' ? NaN : r.spent;
}

/** Sums of several runs (different waves or seeds) into one result. */
export function sumResults(rs: LaneResult[]): LaneResult {
  const o: LaneResult = { dealt: 0, kills: 0, spawned: 0, leaked: 0, spawnedHp: 0, leakedHp: 0, stoppedHp: 0, gate: 0, time: 0, spent: 0, mainSpent: 0, gold: 0, worth: 0, err: '' };
  for (const r of rs) {
    for (const key of ['dealt', 'kills', 'spawned', 'leaked', 'spawnedHp', 'leakedHp', 'stoppedHp', 'gate', 'time', 'gold'] as const) o[key] += r[key];
    o.spent = r.spent; o.mainSpent = r.mainSpent; o.err ||= r.err;
  }
  o.worth = o.spent > 0 ? o.stoppedHp / o.spent / rs.length : 0;
  o.runs = rs.length;
  return o;
}

/** The standard measurement of a configuration against a world age: three regular waves of it (5th, 15th, 25th). */
export function againstWorld(towers: TowerSpec[], world: number, opt: { seeds?: number; meta?: MetaLevels; perks?: boolean; dense?: number; hp?: number; load?: number; boss?: boolean } = {}): LaneResult {
  const rs: LaneResult[] = [];
  const offs = opt.boss ? [10, 20, 30] : [5, 15, 25];
  for (let s = 1; s <= (opt.seeds ?? 1); s++) for (const o of offs) {
    rs.push(runLane(towers, makeStream(30 * world + o, 1, { seed: s, dense: opt.dense, hp: opt.hp, load: opt.load ?? 1 }), { seed: s, meta: opt.meta, perks: opt.perks }));
  }
  return sumResults(rs);
}

// ------------------------------------------------------------------ output helpers

export function fmt(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e6) return v.toExponential(2);
  if (a >= 100) return v.toFixed(0);
  if (a >= 1) return v.toFixed(2);
  return v.toFixed(3);
}
const pad = (s: string, n: number) => s.padStart(n);

// ------------------------------------------------------------------ CLI

function parseTower(spec: string): TowerSpec {
  const parts = spec.split(',').map((p) => p.trim()).filter(Boolean);
  const family = parts[0] as TowerId;
  if (!FAMILY_IDS.includes(family)) throw new Error(`unknown family "${parts[0]}" (one of ${FAMILY_IDS.join(' ')})`);
  const s: TowerSpec = { family, age: FAMILIES[family].firstAge, build: 'none' };
  for (const p of parts.slice(1)) {
    const [k, v] = p.split('=');
    if (k === 'age') s.age = Number(v);
    else if (k === 'build' || k === 'paths') s.build = (['none', 'A', 'B', 'C', 'plan'].includes(v) ? v : v.split(/[-.]/).map(Number)) as Build;
    else if (k === 'buy') s.buy = v.split(/[-.]/).map(Number) as [number, number, number];
    else if (k === 'at') s.at = v.split(/[:.]/).map(Number) as [number, number];
    else if (k === 'mode') s.mode = v as TargetMode;
    else throw new Error(`unknown tower key "${k}"`);
  }
  return s;
}

function usage(): void {
  console.log(`Straight-lane harness (headless Tower Lab). One tower and optional support towers on a straight lane against
real waves; every configuration meets exactly the same enemies (fixed spawn schedule per wave and seed).

  bun run scripts/lane.ts run --lane <towers> [--lane <towers> ...] [--wave W] [--waves N] [--world A] [options]
      One row per --lane. <towers> = tower specs joined by '+'; the first is the main tower at (4,5) above the
      lane, the others stand at (4,7) (5,5) (3,5) (5,7) ... (a Rally at (4,4) (5,4) ..., behind the main tower,
      where its base reach touches it) unless at= is given.
      Tower spec: family[,age=A][,build=none|A|B|C|plan|a-b-c][,buy=d.r.t][,at=c:r][,mode=first|strong|last]
        build: ability tiers per path; A/B/C = all picks earned at that age on one path; plan = the bots' plan.
        buy:   track levels bought (default the standard 3/1/1 per age, five upgrades per age).
      e.g. --lane shooter,age=2,build=plan --lane "shooter,age=2,build=plan + rally,age=2,build=plan"
  bun run scripts/lane.ts sweep <family> [--builds none,A,B,C,plan] [--ages 0,1,...] [--partner shooter] [options]
      Table for one family: each age it has x each build, against its own world age and one either side
      (three regular waves per world age: the 5th, 15th and 25th). Damage families alone; support families
      (snare, rally, treasury) next to a standard partner (same age, plan build), judged by what they add.
  bun run scripts/lane.ts worth [--build plan] [--ages ...] [options]
      Every family, standard investment, against its own world age; worth per gold and its ratio to the mean
      of the damage families (${DAMAGE_FAMILIES.join(', ')}) at that age.

Options:
  --wave W      first wave (run; default 45)        --waves N   consecutive waves (run; default 1)
  --world A     world age for the enemies' look and ctx.worldAge (default: the wave's own)
  --seeds N     seeds averaged (default 1)          --meta none|decent|all   permanent upgrades (default none)
  --dense K     each wave K times overlapped        --hp X      enemy health and shields x X
  --load L      enemy health x L times the calibrated load (scripts/lane-cal.json: per world age, the health at which
                the damage families' standard plan towers of that age stop half of a regular wave on average, as a
                multiple of a standard tower's gold share of the board). Default 1; 0 = the full wave.
  bun run scripts/lane.ts calibrate   rewrites lane-cal.json (only when the lead asks: it moves every baseline).
  --perks typical|none   generic level-up perks a run holds at that wave (default typical; see typicalPerks)
  --shape straight|u   the lab's straight lane (default) or a U: two runs on rows 4 and 6 turning at column 8,
                towers on row 5 between them (main at (4,5); supports (5,5) (3,5) (6,5) (2,5) (4,3) (4,7) ...);
                a beam or a long range crosses the lane twice there, as at the real map's bends
  --boss        sweep/worth use the boss waves (10th, 20th, 30th of the age) instead of 5th/15th/25th

Columns: dealt = damage dealt; kills; leak = enemies leaked; kept = health + shields they still had at the gate;
stop% = share of the wave's health that did not reach the gate; gate = gate strength they would cost; gold =
tower gold spent; worth = health stopped per gold (main tower plus supports); earned = gold earned on the lane
(kill gold and payouts); for a Treasury: waves until its extra gold pays back its price. Support rows in sweep/worth: add = health stopped beyond the partner alone, per
support gold, as a ratio to the partner's own worth.`);
}

function main(): void {
  const args = process.argv.slice(2);
  if (!args.length || args.includes('--help') || args.includes('-h')) { usage(); return; }
  const cmd = args[0];
  const opt = (n: string, d: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
  const all = (n: string) => args.flatMap((a, i) => (a === n ? [args[i + 1]] : []));
  const seeds = Number(opt('--seeds', '1'));
  const metaName = opt('--meta', 'none');
  const meta: MetaLevels = metaName === 'decent' ? DECENT : metaName === 'all' ? ALL_META : {};
  const dense = Number(opt('--dense', '1')), hp = Number(opt('--hp', '1')), load = Number(opt('--load', '1'));
  const boss = args.includes('--boss');
  const perks = opt('--perks', 'typical') !== 'none';
  const t0 = performance.now();
  setShape(opt('--shape', 'straight'));

  if (cmd === 'run') {
    const lanes = all('--lane').map((l) => l.split('+').map(parseTower));
    if (!lanes.length) throw new Error('run needs at least one --lane');
    const w = Number(opt('--wave', '45')), n = Number(opt('--waves', '1'));
    const world = args.includes('--world') ? Number(opt('--world', '0')) : undefined;
    const label = makeStream(w, n, { world, seed: 1, dense, hp, load }).label;
    console.log(`${label}, ${seeds} seed(s), meta ${metaName}, ${SHAPE.name} lane`);
    console.log(['lane'.padEnd(44), 'dealt', 'kills', 'leak', 'kept', 'stop%', 'gate', 'time', 'gold', 'worth', 'earned'].map((h, i) => (i ? pad(h, 10) : h)).join(''));
    for (const lane of lanes) {
      const rs: LaneResult[] = [];
      for (let s = 1; s <= seeds; s++) rs.push(runLane(lane, makeStream(w, n, { world, seed: s, dense, hp, load }), { seed: s, meta, perks }));
      const r = sumResults(rs);
      const name = lane.map(specName).join(' + ');
      console.log(name.padEnd(44) + [r.dealt / seeds, r.kills / seeds, r.leaked / seeds, r.leakedHp / seeds, 100 * r.stoppedHp / Math.max(1, r.spawnedHp), r.gate / seeds, r.time / seeds, r.spent, r.worth, r.gold / seeds].map((v) => pad(fmt(v), 10)).join('') + (r.err ? '  ! ' + r.err : ''));
    }
  } else if (cmd === 'sweep') {
    const f = args[1] as TowerId;
    if (!FAMILY_IDS.includes(f)) throw new Error(`sweep needs a family (${FAMILY_IDS.join(' ')})`);
    const builds = opt('--builds', 'none,A,B,C,plan').split(',') as Build[];
    const ages = args.includes('--ages') ? opt('--ages', '').split(',').map(Number) : [0, 1, 2, 3, 4, 5].filter((a) => a >= FAMILIES[f].firstAge);
    const partner = opt('--partner', 'shooter') as TowerId;
    const support = SUPPORT_FAMILIES.includes(f);
    console.log(`sweep ${f}${support ? ' next to a standard ' + partner : ''}: ${boss ? 'boss waves 10/20/30' : 'waves 5/15/25'} of each world age, ${seeds} seed(s), meta ${metaName}`);
    console.log(support
      ? 'cell = stop% of the pair / add (health stopped beyond the partner alone per support gold, x partner worth)'
      : 'cell = stop% / worth (health stopped per gold) / x damage-family mean at that tower age and world (std plan build)');
    const head = ['age', 'build', 'gold'].map((h, i) => (i ? pad(h, 10) : h.padEnd(4))).join('') + ['world -1', 'own world', 'world +1'].map((h) => pad(h, 28)).join('');
    console.log(head);
    const parCache = new Map<string, number>();
    const par = (age: number, world: number): number => {
      const key = `${age}/${world}`;
      if (!parCache.has(key)) {
        const ws = DAMAGE_FAMILIES.filter((d) => FAMILIES[d].firstAge <= age).map((d) => againstWorld([{ family: d, age, build: 'plan' }], world, { seeds, meta, dense, hp, load, boss, perks }).worth);
        parCache.set(key, ws.reduce((a, b) => a + b, 0) / ws.length);
      }
      return parCache.get(key)!;
    };
    for (const age of ages) {
      for (const b of builds) {
        const cells: string[] = [];
        let gold = 0;
        for (const dw of [-1, 0, 1]) {
          const world = age + dw;
          if (world < 0 || world > 5) { cells.push(pad('-', 28)); continue; }
          if (support) {
            const p: TowerSpec = { family: partner, age: Math.max(age, FAMILIES[partner].firstAge), build: 'plan' };
            const alone = againstWorld([p], world, { seeds, meta, dense, hp, load, boss, perks });
            const pair = againstWorld([p, { family: f, age, build: b }], world, { seeds, meta, dense, hp, load, boss, perks });
            const sg = pair.spent - alone.spent;
            gold = sg;
            const add = (pair.stoppedHp - alone.stoppedHp) / Math.max(1, sg) / (alone.stoppedHp / Math.max(1, alone.spent));
            const goldBack = f === 'treasury' ? ` payback ${fmt(Math.max(1, sg) * (pair.runs ?? 1) / Math.max(1e-9, pair.gold - alone.gold))}w` : '';
            cells.push(pad(`${(100 * pair.stoppedHp / Math.max(1, pair.spawnedHp)).toFixed(0)}% / x${add.toFixed(2)}${goldBack}`, 30));
          } else {
            const r = againstWorld([{ family: f, age, build: b }], world, { seeds, meta, dense, hp, load, boss, perks });
            gold = r.spent;
            cells.push(pad(`${(100 * r.stoppedHp / Math.max(1, r.spawnedHp)).toFixed(0)}% / ${fmt(r.worth)} / x${(r.worth / par(age, world)).toFixed(2)}`, 28));
          }
        }
        const bn = Array.isArray(b) ? b.join('-') : b;
        console.log(String(age).padEnd(4) + pad(bn, 10) + pad(fmt(gold), 10) + cells.join(''));
      }
    }
  } else if (cmd === 'worth') {
    const b = opt('--build', 'plan') as Build;
    const ages = args.includes('--ages') ? opt('--ages', '').split(',').map(Number) : [0, 1, 2, 3, 4, 5];
    const partner = opt('--partner', 'shooter') as TowerId;
    console.log(`worth per gold, standard investment, build ${b}, own world age, ${boss ? 'boss waves' : 'waves 5/15/25'}, ${seeds} seed(s), meta ${metaName}`);
    console.log('damage families: stop% / worth / x mean of damage families; support: stop% of pair / x (added worth per gold over partner worth)');
    console.log('family'.padEnd(10) + ages.map((a) => pad('age ' + a, 26)).join(''));
    const rows = new Map<TowerId, string[]>();
    for (const age of ages) {
      const dmg = new Map<TowerId, LaneResult>();
      for (const d of DAMAGE_FAMILIES) if (FAMILIES[d].firstAge <= age) dmg.set(d, againstWorld([{ family: d, age, build: b }], age, { seeds, meta, dense, hp, load, boss, perks }));
      const mean = [...dmg.values()].reduce((a, r) => a + r.worth, 0) / dmg.size;
      for (const f of FAMILY_IDS) {
        const row = rows.get(f) ?? []; rows.set(f, row);
        if (FAMILIES[f].firstAge > age) { row.push(pad('-', 26)); continue; }
        if (dmg.has(f)) { const r = dmg.get(f)!; row.push(pad(`${(100 * r.stoppedHp / Math.max(1, r.spawnedHp)).toFixed(0)}% / ${fmt(r.worth)} / x${(r.worth / mean).toFixed(2)}`, 26)); continue; }
        const p: TowerSpec = { family: partner, age: Math.max(age, FAMILIES[partner].firstAge), build: b };
        const alone = dmg.get(partner) ?? againstWorld([p], age, { seeds, meta, dense, hp, load, boss, perks });
        const pair = againstWorld([p, { family: f, age, build: b }], age, { seeds, meta, dense, hp, load, boss, perks });
        const sg = pair.spent - alone.spent;
        const add = (pair.stoppedHp - alone.stoppedHp) / Math.max(1, sg) / (alone.stoppedHp / Math.max(1, alone.spent));
        const goldBack = f === 'treasury' ? ` payback ${fmt(Math.max(1, sg) * (pair.runs ?? 1) / Math.max(1e-9, pair.gold - alone.gold))}w` : '';
        row.push(pad(`${(100 * pair.stoppedHp / Math.max(1, pair.spawnedHp)).toFixed(0)}% / x${add.toFixed(2)}${goldBack}`, 26));
      }
    }
    for (const f of FAMILY_IDS) console.log(f.padEnd(10) + rows.get(f)!.join(''));
  } else if (cmd === 'calibrate') {
    CAL = null;
    const share: number[] = [];
    for (let a = 0; a <= 5; a++) {
      const fams = DAMAGE_FAMILIES.filter((d) => FAMILIES[d].firstAge <= a);
      const stop = (c: number): number => {
        CAL = [0, 0, 0, 0, 0, 0]; CAL[a] = c;
        let m = 0;
        for (const d of fams) { const r = againstWorld([{ family: d, age: a, build: 'plan' }], a, { seeds: 2, load: 1 }); m += r.stoppedHp / r.spawnedHp; }
        return m / fams.length;
      };
      let lo = Math.log(1e-9), hi = Math.log(100);
      for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (stop(Math.exp(mid)) > 0.5) lo = mid; else hi = mid; }
      share.push(Number(Math.exp((lo + hi) / 2).toPrecision(4)));
      console.log(`world ${a}: x${share[a]} of a standard tower's share (mean stop ${(100 * stop(share[a])).toFixed(0)}%)`);
    }
    writeFileSync(CAL_FILE, JSON.stringify({ note: 'lane.ts calibrate: per world age, health factor relative to stdGold/boardGold at which damage families (plan, own age) stop half a regular wave', share }, null, 1) + '\n');
    CAL = share;
  } else { usage(); return; }
  console.log(`(${((performance.now() - t0) / 1000).toFixed(1)} s)`);
}

if (import.meta.main) main();
