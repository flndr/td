// Mastery model: estimates what a machine build (a list of mastery-tree nodes) does in a lane and what it costs,
// using the OLD game's simulation as the measuring device (the lane harness scripts/lane.ts and its fixed
// calibration scripts/lane-cal.json). It never changes the game; the tree's numbers are read at run time from
// src/mastery/data/rules.ts and src/mastery/data/synergies.ts.
//
//   bun scripts/mastery-model.ts build <preset id | node list | build code> [--world W] [--seeds N]
//   bun scripts/mastery-model.ts presets [--seeds N]
//   bun scripts/mastery-model.ts lanes [--seeds N]
//   bun scripts/mastery-model.ts cap [--world W] [--seeds N]
//   bun scripts/mastery-model.ts --help
//
// The working assumption (a guess, stated everywhere it matters): the masteries a machine runs act independently
// and add up. Each installed mastery is measured as today's family tower at the matching power:
//   - core grade g (0..5) = the old tower of absolute age g, with the harness's standard track investment
//     (stdBuy: five upgrades per age, 3/1/1) and exactly the owned path tiers, picked in the order bought;
//   - a family whose old first age is later than g (Marksman and Rally from 1, Plague 2, Storm 3) is measured at
//     its first age and scaled by how much weaker the age-g Stone families (Shooter, Bombard, no tiers) are than
//     at that first age, against the same waves;
//   - damage masteries alone on the lane; Snare and Rally as what they add next to a standard Shooter of the
//     reference age; Treasury as its added stopping plus the gold it earns per wave (shown, not counted);
//   - every lane measured on the harness's straight and U lanes, against three regular (5th/15th/25th) and three
//     boss waves (10th/20th/30th) of an old world age that stands for the new world age the build is shown in
//     (default: the highest grade open in that world, from gradeAge);
//   - worth unit: 1.00 = what one standard old tower (the damage families' plan build of the reference age) stops;
//   - the level bonus (perLevel.damagePct per level, additive) multiplies the worth of every mastery but Treasury;
//   - synergy nodes cost points but are not simulated (worth 0, listed as unmeasured).
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { SimEnemy, SimTower, SimWaveRun } from '../src/abilities/api';
import type { AgeIx, PathIx, Tower, TowerId, WaveDef } from '../src/types';
import type { Grade, MasteryId, MasteryRules, NodeId, PresetBuild, SynergyDef } from '../src/mastery/contract';
import type { Shape, Stream } from './lane';

// The simulation (game, data, lab builder, lane harness and its calibration) is loaded from SIM_ROOT: the live
// tree by default, or a frozen copy (--sim-root DIR or MM_SIM_ROOT=DIR) while someone refactors src/game.ts.
// The mastery design data is always read from the live tree.
const argRoot = process.argv.indexOf('--sim-root');
const SIM_ROOT = resolve(argRoot >= 0 ? process.argv[argRoot + 1] : process.env.MM_SIM_ROOT ?? join(import.meta.dir, '..'));
const { Game } = (await import(join(SIM_ROOT, 'src/game.ts'))) as typeof import('../src/game');
const { FAMILIES, FAMILY_IDS } = (await import(join(SIM_ROOT, 'src/data/ages.ts'))) as typeof import('../src/data/ages');
const { FAMILY_ABILITIES } = (await import(join(SIM_ROOT, 'src/data/abilities.ts'))) as typeof import('../src/data/abilities');
const { buildTower, normalize } = (await import(join(SIM_ROOT, 'src/lab/sim.ts'))) as typeof import('../src/lab/sim');
const { DAMAGE_FAMILIES, SHAPES, makeStream, pathsFor, spendOf, stdBuy, typicalPerks } = (await import(join(SIM_ROOT, 'scripts/lane.ts'))) as typeof import('./lane');
type Game = InstanceType<typeof Game>;

// ------------------------------------------------------------------ the design's data (read at run time)

let RULES!: MasteryRules;
let PRESETS: readonly PresetBuild[] = [];
let SYNS: readonly SynergyDef[] = [];
async function loadDesign(): Promise<void> {
  const r = await import('../src/mastery/data/rules');
  RULES = r.MASTERY_RULES; PRESETS = r.PRESET_BUILDS ?? [];
  SYNS = (await import('../src/mastery/data/synergies')).SYNERGIES ?? [];
}
/** --set key.path=value (repeatable): try a change to the design's numbers without editing them, e.g.
 *  --set levelGold.growth=1.15 --set cost.core=[1,3,3,4,4,5] --set perLevel.compound=true --set overdrive.growth=1.1 */
function applySets(sets: string[]): void {
  RULES = JSON.parse(JSON.stringify(RULES)) as MasteryRules;
  for (const kv of sets) {
    const i = kv.indexOf('=');
    if (i < 0) throw new Error(`--set needs key=value: "${kv}"`);
    const path = kv.slice(0, i).split('.'), raw = kv.slice(i + 1);
    let v: unknown;
    try { v = JSON.parse(raw); } catch { v = raw; }
    let o = RULES as unknown as Record<string, unknown>;
    for (const k of path.slice(0, -1)) o = (o[k] ??= {}) as Record<string, unknown>;
    o[path[path.length - 1]] = v;
  }
}

// ------------------------------------------------------------------ nodes

type Node =
  | { kind: 'core'; id: NodeId; m: MasteryId; g: Grade }
  | { kind: 'tier'; id: NodeId; m: MasteryId; path: PathIx; k: number; tiers: number }
  | { kind: 'syn'; id: NodeId; a: MasteryId; b: MasteryId; rank: 1 | 2 | 3 };

function parseNode(id: string): Node {
  let mm: RegExpMatchArray | null;
  if ((mm = id.match(/^spine:([a-z]+):([0-5])$/))) {
    const m = mm[1] as MasteryId;
    if (!FAMILY_IDS.includes(m)) throw new Error(`unknown mastery in "${id}"`);
    return { kind: 'core', id: id as NodeId, m, g: Number(mm[2]) as Grade };
  }
  if ((mm = id.match(/^tier:([a-z]+)\.([a-z]+)\.([1-5])$/))) {
    const m = mm[1] as MasteryId;
    if (!FAMILY_IDS.includes(m)) throw new Error(`unknown mastery in "${id}"`);
    const path = FAMILY_ABILITIES[m].paths.findIndex((p) => p.id === `${m}.${mm![2]}`);
    if (path < 0) throw new Error(`unknown path in "${id}"`);
    const tiers = FAMILY_ABILITIES[m].paths[path].tiers.length, k = Number(mm[3]);
    if (k > tiers) throw new Error(`"${id}": the path has ${tiers} tiers`);
    return { kind: 'tier', id: id as NodeId, m, path: path as PathIx, k, tiers };
  }
  if ((mm = id.match(/^syn:([a-z]+)\+([a-z]+):([1-3])$/))) {
    return { kind: 'syn', id: id as NodeId, a: mm[1] as MasteryId, b: mm[2] as MasteryId, rank: Number(mm[3]) as 1 | 2 | 3 };
  }
  throw new Error(`not a node id: "${id}" (spine:<mastery>:<0-5>, tier:<family>.<path>.<k>, syn:<a>+<b>:<rank>)`);
}
/** Grade column of a tier (rule 3). */
const tierColumn = (n: { tiers: number; k: number }): number => 6 - n.tiers + n.k - 1;
/** Install price of the n-th lane (0-based: n lanes already run). Contract: cost.install[n]; data from before the
 *  install rule (no cost.install) falls back to cost.core[0] for every lane. */
const installCost = (n: number): number => {
  const ins = (RULES.cost as { install?: readonly number[] }).install;
  return ins ? ins[Math.min(n, ins.length - 1)] : RULES.cost.core[0];
};
/** Points of one node bought on its own (a grade-0 core node is priced as the machine's first install). */
function nodeCost(n: Node): number {
  if (n.kind === 'core') return n.g === 0 ? installCost(0) : RULES.cost.core[n.g];
  if (n.kind === 'tier') return RULES.cost.tier[tierColumn(n) - 1]; // by grade column (contract)
  return RULES.cost.synergy[n.rank - 1];
}
/** Points of a set of nodes. Order-free: the lanes run pay install[0] + ... + install[lanes - 1] whatever the order. */
function totalCost(nodes: readonly Node[]): number {
  let lanes = 0, sum = 0;
  for (const n of nodes) {
    if (n.kind === 'core' && n.g === 0) lanes++;
    else sum += nodeCost(n);
  }
  for (let i = 0; i < lanes; i++) sum += installCost(i);
  return sum;
}
/** Points that adding `add` to `owned` costs. */
const addCost = (owned: readonly Node[], add: readonly Node[]): number => totalCost([...owned, ...add]) - totalCost(owned);
function synColumn(n: Extract<Node, { kind: 'syn' }>): number | null {
  return SYNS.find((s) => s.id === n.id)?.column ?? null;
}
/** Why a node cannot be bought now (rules 2 to 4 and the world age), or '' when it can. */
function illegal(n: Node, owned: Set<string>, world: number): string {
  if (owned.has(n.id)) return 'already owned';
  if (n.kind === 'core') {
    if (n.g > 0 && !owned.has(`spine:${n.m}:${n.g - 1}`)) return `needs spine:${n.m}:${n.g - 1}`;
    if (RULES.gradeAge[n.g] > world) return `grade column ${n.g} opens in world age ${RULES.gradeAge[n.g]}`;
    return '';
  }
  if (n.kind === 'tier') {
    const col = tierColumn(n);
    if (!owned.has(`spine:${n.m}:${col}`)) return `needs spine:${n.m}:${col}`;
    if (n.k > 1 && !owned.has(n.id.replace(/\.\d$/, `.${n.k - 1}`))) return 'needs the tier below';
    return '';
  }
  const col = synColumn(n);
  if (col === null) return 'not in SYNERGIES';
  if (!owned.has(`spine:${n.a}:${col}`) || !owned.has(`spine:${n.b}:${col}`)) return `needs both core nodes of column ${col}`;
  if (n.rank > 1 && !owned.has(`syn:${n.a}+${n.b}:${n.rank - 1}`)) return 'needs the rank below';
  return '';
}

// ------------------------------------------------------------------ modules (one installed mastery)

/** What one installed mastery is, for the measurement: its core grade and its tiers in the order bought. */
interface Module { m: MasteryId; g: number; picks: PathIx[] }
/** The final state does not depend on the order the tiers were bought in (the tower keeps counts per path). */
const pathCounts = (picks: readonly PathIx[]): number[] => [0, 1, 2].map((p) => picks.filter((q) => q === p).length);
const modKey = (x: Module): string => `${x.m}/${x.g}/${pathCounts(x.picks).join('')}`;
/** Picks in a canonical order (path by path), so equal states share one measurement. */
const canon = (picks: readonly PathIx[]): PathIx[] => [...picks].sort((a, b) => a - b);

function modulesOf(nodes: Node[]): Module[] {
  const by = new Map<MasteryId, Module>();
  for (const n of nodes) {
    if (n.kind === 'core') { const x = by.get(n.m) ?? { m: n.m, g: -1, picks: [] }; x.g = Math.max(x.g, n.g); by.set(n.m, x); }
    else if (n.kind === 'tier') { const x = by.get(n.m) ?? { m: n.m, g: -1, picks: [] }; x.picks.push(n.path); by.set(n.m, x); }
  }
  return [...by.values()].filter((x) => x.g >= 0);
}

// ------------------------------------------------------------------ the lane (a copy of lane.ts runLane whose
// tower builder can grant more ability picks than the old game's ages earned: a mastery can own two full paths)

interface TowerReq { m: TowerId; age: number; picks: PathIx[]; at: [number, number]; stackOn?: [number, number] }
interface Run { stopped: number; spawnedHp: number; gold: number }
const DT = 1 / 60, MAX_TIME = 900;
type GameX = {
  started: boolean; nextWaveIn: number; perks: Map<string, number>; recompute(): void;
  wave: number; worldAge: AgeIx; lives: number; maxLives: number; gold: number; techLevel: number;
  runs: SimWaveRun[]; measureWave(def: WaveDef): void;
};
const X = (g: Game): GameX => g as unknown as GameX;

let CUR_WP: readonly (readonly [number, number])[] = [];
type StackApi = { machineAt?(c: number, r: number): unknown; stackModule?(m: unknown, t: Tower): boolean };
function placeTower(g: Game, r: TowerReq): Tower | string {
  const sg = g as unknown as StackApi;
  if (r.stackOn && typeof sg.stackModule === 'function' && typeof sg.machineAt === 'function') {
    // the simulation's own helper (stage 0 on): build the module on a scratch game, then stack it on the machine
    const scratch = new Game({ seed: 1, waypoints: CUR_WP });
    X(scratch).techLevel = 5; X(scratch).gold = 1e15;
    const t = placeTower(scratch, { ...r, at: r.stackOn, stackOn: undefined });
    if (typeof t === 'string') return t;
    const m = sg.machineAt(r.stackOn[0], r.stackOn[1]);
    if (!m || !sg.stackModule(m, t)) return 'stackModule refused';
    return t;
  }
  const age = Math.max(FAMILIES[r.m].firstAge, Math.min(5, r.age)) as AgeIx;
  const cfg = normalize({ family: r.m, c: r.at[0], r: r.at[1], age, buy: stdBuy(r.m, age), paths: [0, 0, 0], mode: 'first' });
  X(g).wave = 30 * age + 1; X(g).worldAge = age;
  const t = buildTower(g, cfg);
  if (typeof t === 'string') return t;
  (t as { pendingPicks: number }).pendingPicks = r.picks.length;
  for (const p of r.picks) if (!g.pick(t, p)) return `pick on path ${p} refused`;
  if (r.stackOn) {
    // before stage 0 (no stackModule): a second module on an occupied tile, built beside, then moved onto the
    // tile without the game's move action (which refuses occupied tiles)
    const st = t as unknown as SimTower & { c: number; r: number; x: number; y: number };
    const gx = g as unknown as { grid: (Tower | null)[]; recompute(): void };
    const cols = gx.grid.length / 14 | 0;
    if (gx.grid[st.r * cols + st.c] === t) gx.grid[st.r * cols + st.c] = null;
    st.c = r.stackOn[0]; st.r = r.stackOn[1]; st.x = st.c + 0.5; st.y = st.r + 0.5;
    gx.recompute();
  }
  return t;
}

function runLane(towers: TowerReq[], stream: Stream, shape: Shape, seed: number): Run {
  let leakedHp = 0;
  const noop = () => {};
  const g = new Game({
    seed: 4242 + seed, waypoints: shape.waypoints, meta: {},
    fx: { tracer: noop, beam: noop, bolt: noop, ring: noop, blast: noop, hit: noop, death: noop, spawn: noop, text: noop, shake: noop, towerEvent: noop, worldAge: noop, ability: noop,
      leak(e) { leakedHp += Math.max(0, e.hp) + Math.max(0, e.shield); } },
  });
  const x = X(g);
  x.techLevel = 5; x.gold = 1e15; x.lives = x.maxLives = 1e12;
  for (const [k, v] of Object.entries(typicalPerks(stream.defs[0].w))) if (v > 0) x.perks.set(k, v);
  x.recompute();
  CUR_WP = shape.waypoints;
  for (const t of towers) { const r = placeTower(g, t); if (typeof r === 'string') throw new Error(`${t.m} age ${t.age}: ${r}`); }
  x.wave = stream.defs[0].w; x.worldAge = stream.worldAge;
  x.measureWave(stream.defs[0]);
  x.started = true; x.nextWaveIn = Infinity;
  g.takeEvents();
  const runs: SimWaveRun[] = stream.defs.map((def) => ({ def, i: def.spawns.length, t: 0, left: 0, cleared: false }));
  const perSeg = stream.defs.map(() => 0);
  for (const s of stream.spawns) perSeg[s.seg]++;
  runs.forEach((r, i) => { r.left = perSeg[i]; x.runs.push(r); });
  const gold0 = g.stats.goldEarned;
  let k = 0, spawnedHp = 0;
  const sp = stream.spawns;
  while (g.time < MAX_TIME) {
    const due = g.time + DT + 1e-9;
    while (k < sp.length && sp[k].t <= due) {
      const s = sp[k++];
      const e = g.spawnAt(s.type, 0, s.off, stream.defs[s.seg].w) as SimEnemy;
      e.run = runs[s.seg];
      e.hp = e.maxHp = e.maxHp0 = s.hp; e.shield = e.maxShield = s.shield;
      e.armor = s.armor; e.speed = s.speed; e.gold = s.gold; e.xp = s.xp; e.healT = s.healT;
      e.age = s.age; e.ageBoss = s.ageBoss;
      spawnedHp += s.hp + s.shield;
    }
    g.step(DT);
    if (k >= sp.length && g.enemies.length === 0) break;
  }
  return { stopped: Math.max(0, spawnedHp - leakedHp), spawnedHp, gold: g.stats.goldEarned - gold0 };
}

// ------------------------------------------------------------------ measurements

type Kind = 'reg' | 'boss';
const KINDS: Kind[] = ['reg', 'boss'];
const SHAPE_NAMES = ['straight', 'u'] as const;
let SEEDS = 1;
/** Rows after the build's last level in the build table (spare levels, then overdrive). */
let EXTRA = 10;
let WALK = false;
let RUNS = 0;
/** Above this share of the wave stopped the result saturates: the load is raised x4 (up to 4 times) and the
 *  absolute health stopped at the higher load is used, so a strong module is not capped at "everything died". */
const SAT = 0.7;

/** Absolute health stopped per wave (mean over the three waves and the seeds) and gold earned per wave. */
const measCache = new Map<string, Run>();
function measure(towers: TowerReq[], oldWorld: number, kind: Kind, shape: Shape): Run {
  const key = `${JSON.stringify(towers)}|${oldWorld}|${kind}|${shape.name}|${SEEDS}`;
  const hit = measCache.get(key);
  if (hit) return hit;
  const offs = kind === 'boss' ? [10, 20, 30] : [5, 15, 25];
  const tot: Run = { stopped: 0, spawnedHp: 0, gold: 0 };
  for (let s = 1; s <= SEEDS; s++) for (const o of offs) {
    let load = 1, r: Run = { stopped: 0, spawnedHp: 1, gold: 0 };
    for (let i = 0; i < 5; i++) {
      r = runLane(towers, makeStream(30 * oldWorld + o, 1, { seed: s, load }), shape, s);
      RUNS++;
      if (r.stopped / Math.max(1, r.spawnedHp) <= SAT) break;
      load *= 4;
    }
    tot.stopped += r.stopped; tot.spawnedHp += r.spawnedHp; tot.gold += r.gold;
  }
  const n = SEEDS * offs.length;
  const out = { stopped: tot.stopped / n, spawnedHp: tot.spawnedHp / n, gold: tot.gold / n };
  measCache.set(key, out);
  return out;
}

/** The old world age that stands for new world age w: the highest grade column open in w (override --old-world). */
let OLD_WORLD: number[] | null = null;
/** Which half of a new world age the waves come from: a world age holds two grades and two 30-wave toughness eras
 *  (build plan 3.1). late = the era of its highest grade (default), early = the era of its lowest new grade. */
let HALF: 'late' | 'early' = 'late';
function oldWorldOf(w: number): number {
  if (OLD_WORLD) return OLD_WORLD[Math.min(w, OLD_WORLD.length - 1)];
  let best = 0, low = 99;
  RULES.gradeAge.forEach((a, g) => { if (a <= w) best = Math.max(best, g); if (a === w) low = Math.min(low, g); });
  return HALF === 'early' && low < 99 ? low : best;
}
function inHalf<T>(h: 'late' | 'early', f: () => T): T { const o = HALF; HALF = h; try { return f(); } finally { HALF = o; } }

const at = (shape: Shape, role: 'main' | 'support' | 'rally'): [number, number] =>
  role === 'main' ? shape.main : role === 'rally' ? shape.rally[0] : shape.support[0];

/** The worth unit: mean health stopped by the damage families' standard plan tower of age ow. */
const unitCache = new Map<string, number>();
function unit(ow: number, kind: Kind, shape: Shape): number {
  const key = `${ow}|${kind}|${shape.name}`;
  let v = unitCache.get(key);
  if (v === undefined) {
    const fams = DAMAGE_FAMILIES.filter((f) => FAMILIES[f].firstAge <= ow);
    v = fams.reduce((a, f) => a + measure([{ m: f, age: ow, picks: planPicks(f, ow), at: shape.main }], ow, kind, shape).stopped, 0) / fams.length;
    unitCache.set(key, v);
  }
  return v;
}
/** The harness's plan build (the bots' pick plan), as a pick order. */
function planPicks(f: TowerId, age: number): PathIx[] {
  const p = pathsFor(f, age, 'plan');
  const out: PathIx[] = [];
  const left = [...p];
  while (left[0] + left[1] + left[2] > 0) for (let i = 0; i < 3; i++) if (left[i] > 0) { left[i]--; out.push(i as PathIx); }
  return out;
}
/** A standard Shooter of age ow: the partner of Snare, Rally and Treasury. */
const partner = (ow: number, shape: Shape): TowerReq => ({ m: 'shooter', age: ow, picks: planPicks('shooter', ow), at: shape.main });

/** Stone families' tier-less tower at age a against world ow, in health stopped (for scaling late families down). */
function stoneNone(a: number, ow: number, kind: Kind, shape: Shape): number {
  return (['shooter', 'bombard'] as TowerId[]).reduce((s, f) => s + measure([{ m: f, age: a, picks: [], at: shape.main }], ow, kind, shape).stopped, 0);
}

interface Worth { reg: number; boss: number; income: number; guess: boolean }
const SUPPORT = new Set<TowerId>(['snare', 'rally', 'treasury']);
const modCache = new Map<string, Worth>();
/** Health stopped (damage masteries alone; supports: added next to a standard Shooter) and gold added per wave. */
function rawWorth(m: TowerId, age: number, picks: PathIx[], ow: number, kind: Kind, shape: Shape): { stopped: number; gold: number } {
  if (!SUPPORT.has(m)) return { stopped: measure([{ m, age, picks, at: shape.main }], ow, kind, shape).stopped, gold: 0 };
  const p = partner(ow, shape);
  const me: TowerReq = { m, age, picks, at: at(shape, m === 'rally' ? 'rally' : 'support') };
  const alone = measure([p], ow, kind, shape), pair = measure([p, me], ow, kind, shape);
  return { stopped: pair.stopped - alone.stopped, gold: pair.gold - alone.gold };
}
/** Worth of one installed mastery in units of the standard old tower, shown in new world age w. */
function moduleWorth(x: Module, w: number): Worth {
  const ow = oldWorldOf(w);
  const key = `${modKey(x)}|${ow}`;
  x = { ...x, picks: canon(x.picks) };
  const hit = modCache.get(key);
  if (hit) return hit;
  const first = FAMILIES[x.m].firstAge;
  const age = Math.max(first, x.g);
  const out: Worth = { reg: 0, boss: 0, income: 0, guess: x.g < first };
  for (const kind of KINDS) {
    let sum = 0;
    for (const sn of SHAPE_NAMES) {
      const shape = SHAPES[sn];
      let v: number;
      if (x.g >= first) {
        const r = rawWorth(x.m, age, x.picks, ow, kind, shape);
        v = r.stopped;
        if (kind === 'reg' && x.m === 'treasury') out.income += r.gold / SHAPE_NAMES.length;
      } else {
        // guess: as strong against the waves of its first age, relative to the Stone families' tier-less towers of
        // that age, as it will be at grade g relative to their age-g towers against the shown world's waves
        const own = rawWorth(x.m, first, x.picks, first, kind, shape).stopped;
        v = own / Math.max(1e-9, stoneNone(first, first, kind, shape)) * stoneNone(x.g, ow, kind, shape);
      }
      sum += v / unit(ow, kind, shape);
    }
    out[kind] = sum / SHAPE_NAMES.length;
  }
  if (x.m === 'treasury' && x.g < first) out.income = 0;
  modCache.set(key, out);
  return out;
}

// ------------------------------------------------------------------ machines

const levelGold = (n: number): number => Math.round(RULES.levelGold.base * Math.pow(RULES.levelGold.growth, n - 1));
const goldFor = (levels: number): number => { let s = 0; for (let n = 1; n <= levels; n++) s += levelGold(n); return s; };
/** Rule 6: past the level cap of the world age a machine buys overdrive levels (per-level power, no point, a rising
 *  price). If the design adds \`overdrive: { base?, growth?, damagePct? }\` to the rules it is used; otherwise an
 *  overdrive level is priced and powered like the next normal level would be. */
interface Overdrive { base?: number; growth?: number; damagePct?: number }
const odRules = (): Overdrive => (RULES as unknown as { overdrive?: Overdrive }).overdrive ?? {};
const levelCapOf = (w: number): number => RULES.levelCapByWorldAge[Math.min(w, RULES.levelCapByWorldAge.length - 1)] ?? RULES.pointCap;
function odGold(cap: number, j: number): number {
  const o = odRules();
  return (o.base ?? levelGold(cap + 1)) * Math.pow(o.growth ?? RULES.levelGold.growth, j - 1);
}
/** Damage multiplier of the levels: compounding ((1 + pct)^level), as rules.ts says in its comment, or additive
 *  (1 + pct x level) with --set perLevel.compound=false. Worth is taken as proportional to damage (a guess: it
 *  overstates the bonus where a lane already stops nearly everything). */
function levelMul(level: number, od = 0): number {
  const p = RULES.perLevel.damagePct / 100, q = (odRules().damagePct ?? RULES.perLevel.damagePct) / 100;
  if ((RULES.perLevel as { compound?: boolean }).compound !== false) return Math.pow(1 + p, level) * Math.pow(1 + q, od);
  return 1 + p * level + q * od;
}

interface MachineWorth { reg: number; boss: number; income: number; guesses: string[]; unmeasured: string[] }
function machineWorth(nodes: Node[], level: number, w: number, od = 0): MachineWorth {
  const o: MachineWorth = { reg: 0, boss: 0, income: 0, guesses: [], unmeasured: [] };
  const mul = levelMul(level, od);
  for (const x of modulesOf(nodes)) {
    const v = moduleWorth(x, w);
    const k = x.m === 'treasury' ? 1 : mul;
    o.reg += v.reg * k; o.boss += v.boss * k; o.income += v.income;
    if (v.guess) o.guesses.push(`${x.m} ${roman(x.g)}`);
  }
  for (const n of nodes) if (n.kind === 'syn') o.unmeasured.push(n.id);
  return o;
}
const roman = (g: number): string => ['I', 'II', 'III', 'IV', 'V', 'VI'][g] ?? String(g);
const both = (v: { reg: number; boss: number }): number => (v.reg + v.boss) / 2;

/** Levels in buying order: one point per level, the next node bought as soon as the banked points pay for it. */
interface Step { level: number; bought: Node[]; owned: Node[]; banked: number }
function stepsOf(nodes: Node[], levels: number, world: number): Step[] {
  const out: Step[] = [];
  let pts = 0, i = 0;
  const owned: Node[] = [];
  const cap = Math.min(levelCapOf(world), RULES.pointCap);
  for (let L = 1; L <= levels; L++) {
    if (L <= cap) pts++; // rule 1: points = min(level, level cap of the world age, pointCap)
    const bought: Node[] = [];
    for (let c = i < nodes.length ? addCost(owned, [nodes[i]]) : 0; i < nodes.length && c <= pts; c = i < nodes.length ? addCost(owned, [nodes[i]]) : 0) {
      pts -= c; owned.push(nodes[i]); bought.push(nodes[i]); i++;
    }
    out.push({ level: L, bought, owned: [...owned], banked: pts });
  }
  return out;
}
const short = (n: Node): string => n.kind === 'core' ? `${n.m} ${roman(n.g)}` : n.kind === 'tier' ? `${FAMILY_ABILITIES[n.m].paths[n.path].name} ${n.k}` : `syn ${n.a}+${n.b} ${n.rank}`;

function checkLegal(nodes: Node[], world: number): string[] {
  const owned = new Set<string>(), errs: string[] = [];
  for (const n of nodes) { const why = illegal(n, owned, world); if (why && why !== 'already owned') errs.push(`${n.id}: ${why}`); owned.add(n.id); }
  return errs;
}

// ------------------------------------------------------------------ output helpers

const f2 = (v: number): string => (v === 0 ? '0' : Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 0.01 ? v.toPrecision(3) : v.toExponential(1));
const gfmt = (v: number): string => (v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1e4 ? (v / 1e3).toFixed(1) + 'k' : v.toFixed(0));
const row = (cells: (string | number)[], widths: number[]): string => cells.map((c, i) => (i === 0 ? String(c).padEnd(widths[0]) : String(c).padStart(widths[i] ?? 9))).join(' ');

// ------------------------------------------------------------------ commands

async function resolveBuild(args: string[]): Promise<{ name: string; nodes: Node[]; level: number; world: number }> {
  const text = args.join(' ').trim();
  const preset = PRESETS.find((p) => p.id === text);
  if (preset) return { name: `${preset.id} (${preset.name})`, nodes: preset.nodes.map(parseNode), level: preset.level, world: preset.worldAge };
  const ids = text.split(/[\s,]+/).filter(Boolean);
  if (ids.length && ids.every((s) => /^(spine|tier|syn):/.test(s))) {
    const nodes = ids.map(parseNode);
    const pts = totalCost(nodes);
    // shown in the first world age where every core node is open
    const world = Math.max(0, ...nodes.map((n) => (n.kind === 'core' ? RULES.gradeAge[n.g] : n.kind === 'tier' ? RULES.gradeAge[tierColumn(n)] : 0)));
    return { name: 'node list', nodes, level: pts, world };
  }
  // a build code, if the preview's model offers a decoder
  const model = join(import.meta.dir, '../src/mastery/model.ts');
  if (existsSync(model)) {
    const mod = (await import(model)) as Record<string, unknown>;
    for (const [k, fn] of Object.entries(mod)) {
      if (typeof fn !== 'function' || !/decode/i.test(k)) continue;
      try {
        const r = (fn as (s: string) => unknown)(text);
        const rb = (r as { build?: unknown })?.build ?? r;
        const list = Array.isArray(rb) ? rb : (rb as { nodes?: unknown })?.nodes;
        if (Array.isArray(list) && list.length) {
          const nodes = (list as string[]).map(parseNode);
          const lv = (rb as { level?: number }).level ?? totalCost(nodes);
          const wa = (rb as { worldAge?: number }).worldAge ?? RULES.worldAges.length - 1;
          return { name: `code via model.${k}`, nodes, level: lv, world: wa };
        }
      } catch { /* not this decoder */ }
    }
  }
  throw new Error(`"${text}" is not a preset id (${PRESETS.map((p) => p.id).join(', ') || 'no presets yet'}), a node list or a decodable build code`);
}

async function cmdBuild(b: { name: string; nodes: Node[]; level: number; world: number }): Promise<void> {
  const ow = oldWorldOf(b.world);
  const pts = totalCost(b.nodes);
  console.log(`build ${b.name}: ${b.nodes.length} nodes, ${pts} points, shown at level ${b.level} in ${RULES.worldAges[b.world]?.name ?? 'world ' + b.world} (measured against old world age ${ow})`);
  const errs = checkLegal(b.nodes, b.world);
  if (errs.length) console.log('  NOT LEGAL: ' + errs.join('; '));
  await previewCheck(b.nodes, b.level, b.world);
  const cap = Math.min(levelCapOf(b.world), RULES.pointCap);
  if (pts > cap) console.log(`  needs ${pts} points; level cap of this world gives ${cap}: nodes past that are not bought`);
  // levels until the last node is bought (or the cap is reached), at least the build's shown level
  let need = 0;
  { const probe = stepsOf(b.nodes, Math.max(cap, b.level), b.world); const done = probe.find((s) => s.owned.length === b.nodes.length); need = done ? done.level : cap; }
  const levels = Math.max(b.level, need);
  const W = [5, 26, 4, 9, 8, 8, 8, 7, 7];
  console.log(row(['lvl', 'bought', 'bank', 'gold', 'w reg', 'w boss', 'w/kg', 'jump', 'flag'], W));
  let prev = 0, gold = 0;
  const dead: string[] = [], spikes: string[] = [];
  const show = (label: string, bought: string, bank: number | string, mw: MachineWorth, gold: number, extra: string): void => {
    const wv = both(mw);
    const jump = prev > 0 ? wv / prev : NaN;
    let flag = extra;
    if (prev > 0 && jump < 1.03) { flag ||= 'DEAD'; if (!extra) dead.push(label); }
    if (prev > 0 && jump > 1.5) { flag = 'SPIKE'; spikes.push(label); }
    console.log(row([label, bought, bank, gfmt(gold), f2(mw.reg), f2(mw.boss), f2(1000 * wv / gold), Number.isNaN(jump) ? '-' : 'x' + jump.toFixed(2), flag], W));
    prev = wv;
  };
  const steps = stepsOf(b.nodes, levels + EXTRA, b.world);
  // --walk: each level measured in the world age it is first reachable in (by levelCapByWorldAge), so worth is
  // in that age's unit; the jump into a new age is not comparable and is marked 'age'
  const worldAt = (L: number): number => {
    if (!WALK) return b.world;
    for (let w = 0; w <= b.world; w++) if (levelCapOf(w) >= L) return w;
    return b.world;
  };
  let wPrev = worldAt(1);
  for (const st of steps) {
    const L = st.level, od = Math.max(0, L - cap);
    const price = od > 0 ? odGold(cap, od) : levelGold(L);
    gold += price;
    const wL = worldAt(L);
    if (wL !== wPrev) { prev = 0; console.log(`  -- ${RULES.worldAges[wL]?.name}: waves of old world age ${oldWorldOf(wL)}, new unit --`); wPrev = wL; }
    const mw = machineWorth(st.owned, Math.min(L, cap), wL, od);
    if (L <= levels) show(String(L), st.bought.map(short).join(', ') || (od ? `overdrive (${gfmt(price)})` : '(bank)'), st.banked, mw, gold, od ? 'od' : '');
    else if (od === 0) show(String(L), '(spare point)', st.banked, mw, gold, 'spare');
    else show(`${L} OD${od}`, `overdrive (${gfmt(price)})`, st.banked, mw, gold, 'od');
  }
  const missing = b.nodes.length - (steps[steps.length - 1]?.owned.length ?? 0);
  if (missing > 0) console.log(`  ${missing} node(s) never bought: the build needs more points than the cap gives`);
  const last = machineWorth(b.nodes, Math.min(levels, cap), b.world);
  console.log(`level cap of this world: ${cap}; spare = a level whose point the build does not spend; OD = overdrive level (no point, same per-level power, price = levelGold of its level number unless the rules give overdrive {base, growth})`);
  console.log(`worth = health stopped per wave, 1.00 = one standard old tower of age ${ow}; w/kg = mean of reg and boss worth per 1000 gold; jump = worth / previous level's; DEAD = jump < x1.03; SPIKE = jump > x1.5`);
  console.log(`dead levels: ${dead.join(' ') || 'none'}; spikes: ${spikes.join(' ') || 'none'}`);
  if (last.income > 0) console.log(`Treasury: +${gfmt(last.income)} gold per wave (old-game gold; not in worth)`);
  if (last.guesses.length) console.log(`scaled from a later first age (guess): ${last.guesses.join(', ')}`);
  if (last.unmeasured.length) console.log(`unmeasured (worth 0): ${last.unmeasured.join(', ')}`);
}

/** The preview's own legality check (src/mastery/model.ts validate), when it exists, next to this tool's copy of the rules. */
async function previewCheck(nodes: Node[], level: number, world: number): Promise<void> {
  const model = join(import.meta.dir, '../src/mastery/model.ts');
  if (!existsSync(model)) return;
  try {
    const mod = (await import(model)) as { validate?: (b: { level: number; worldAge: number; nodes: readonly string[] }) => { ok: boolean; errors: readonly { text: string; node: string | null }[] } };
    if (!mod.validate) return;
    const v = mod.validate({ level, worldAge: world, nodes: nodes.map((n) => n.id) });
    if (!v.ok) console.log('  preview model (src/mastery/model.ts validate): ' + v.errors.map((e) => `${e.node ?? ''} ${e.text}`).join('; '));
  } catch (e) { console.log(`  preview model could not check the build: ${(e as Error).message}`); }
}

function cmdPresets(): void {
  if (!PRESETS.length) { console.log('PRESET_BUILDS is empty (the design has not landed yet).'); return; }
  const W = [22, 6, 6, 7, 9, 8, 8, 8, 8, 8, 6];
  console.log(row(['preset', 'world', 'level', 'points', 'gold', 'w reg', 'w boss', 'w/kg', 'early', 'income', 'synU'], W));
  for (const p of PRESETS) {
    const nodes = p.nodes.map(parseNode);
    const pts = totalCost(nodes);
    const cap = Math.min(levelCapOf(p.worldAge), RULES.pointCap);
    const lv = p.level;
    const mw = machineWorth(nodes, Math.min(lv, cap), p.worldAge, Math.max(0, lv - cap));
    const gold = goldFor(lv);
    if (pts > Math.min(lv, cap)) console.log(`   ${p.id}: needs ${pts} points, level ${lv} in this world gives ${Math.min(lv, cap)}`);
    const errs = checkLegal(nodes, p.worldAge);
    const early = inHalf('early', () => both(machineWorth(nodes, Math.min(lv, cap), p.worldAge, Math.max(0, lv - cap))));
    console.log(row([p.id + (errs.length ? ' !' : ''), p.worldAge, p.level, pts, gfmt(gold), f2(mw.reg), f2(mw.boss), f2(1000 * both(mw) / gold), f2(early), mw.income ? gfmt(mw.income) : '-', mw.unmeasured.length], W));
    if (errs.length) console.log('   not legal: ' + errs.join('; '));
  }
  console.log('worth in units of one standard old tower of the old world age standing for the preset\'s world (so compare worth only within one world); early = mean worth against the first half of that world (its lower toughness era, same unit as that era\'s standard tower); synU = synergy nodes owned (not simulated)');
  for (let w = 0; w < RULES.worldAges.length; w++) console.log(`  world ${w} ${RULES.worldAges[w].name} -> old world age ${oldWorldOf(w)} (early half ${inHalf('early', () => oldWorldOf(w))})`);
}

/** Cheapest points to own core 0..g of m. */
/** Points for core I..g of a lane installed as the machine's (lanesBefore + 1)-th lane. */
const corePts = (g: number, lanesBefore = 0): number => installCost(lanesBefore) + RULES.cost.core.slice(1, g + 1).reduce((a, b) => a + b, 0);
function pathTiersAt(m: MasteryId, path: number, g: number): number {
  const n = FAMILY_ABILITIES[m].paths[path].tiers.length;
  let k = 0;
  for (let t = 1; t <= n; t++) if (tierColumn({ tiers: n, k: t }) <= g) k = t;
  return k;
}
/** Points for tiers 1..k of path p of lane m (tiers cost by grade column). */
function tierPts(m: MasteryId, p: number, k: number): number {
  const n = FAMILY_ABILITIES[m].paths[p].tiers.length;
  let sum = 0;
  for (let t = 1; t <= k; t++) sum += RULES.cost.tier[tierColumn({ tiers: n, k: t }) - 1];
  return sum;
}

function cmdLanes(): void {
  const lanes = RULES.laneOrder;
  console.log('Each mastery alone, measured in the world age where its grade opens (gradeAge). cell = worth (mean of regular and boss, both lanes)');
  console.log('core = the core spine to that grade, no tiers; path = plus the best single path with every tier open by that grade.');
  console.log('Points and gold: the points of the nodes and the gold of that many levels. Worth unit: one standard old tower of the reference old age of that world.');
  for (let g = 0; g < 6; g++) {
    const w = RULES.gradeAge[g], ow = oldWorldOf(w);
    console.log(`\ngrade ${roman(g)} (world ${w} ${RULES.worldAges[w]?.name}, old world ${ow}): core ${corePts(g)} pts / ${gfmt(goldFor(corePts(g)))} gold`);
    const W = [10, 8, 8, 8, 14, 5, 8, 8, 8, 7, 7];
    console.log(row(['lane', 'core w', 'reg', 'boss', 'best path', 'pts', 'gold', 'path w', 'w/pt', 'x core', 'old$'], W));
    // what the old game charged for the tier-less tower of that age, as a multiple of the Stone families' mean
    const stoneGold = (spendOf({ family: 'shooter', age: g, build: 'none' }) + spendOf({ family: 'bombard', age: g, build: 'none' })) / 2;
    for (const m of lanes) {
      const c = moduleWorth({ m, g, picks: [] }, w);
      let best = { p: -1, k: 0, v: c };
      for (let p = 0; p < 3; p++) {
        const k = pathTiersAt(m, p, g);
        if (!k) continue;
        const v = moduleWorth({ m, g, picks: Array(k).fill(p) as PathIx[] }, w);
        if (best.p < 0 || both(v) > both(best.v)) best = { p, k, v };
      }
      const pts = corePts(g) + (best.p >= 0 ? tierPts(m, best.p, best.k) : 0);
      const pname = best.p >= 0 ? `${FAMILY_ABILITIES[m].paths[best.p].name} ${best.k}` : '-';
      console.log(row([m + (c.guess ? '*' : ''), f2(both(c)), f2(c.reg), f2(c.boss), pname, pts, gfmt(goldFor(pts)), f2(both(best.v)), f2(both(best.v) / pts), both(c) > 0 ? 'x' + (both(best.v) / both(c)).toFixed(1) : '-',
        FAMILIES[m].firstAge <= g ? 'x' + (spendOf({ family: m, age: g, build: 'none' }) / stoneGold).toFixed(2) : '-'], W));
    }
  }
  console.log('\n* scaled down from the family\'s later first age (guess). Snare, Rally and Treasury: what they add next to a standard Shooter; Treasury\'s gold not counted.\nold$ = the old game\'s gold for that tier-less tower at that age (standard upgrades), x the Shooter/Bombard mean: in the tree every lane costs the same points.');
}

/** The best machine within the point cap by a greedy search (single nodes or a node plus one follow-up in the same
 *  lane, best worth gained per point), against one full lane and all eight full lanes. */
function greedy(w: number, lanes: readonly MasteryId[], all: Node[], start: Node[] = []): { owned: Node[]; pts: number; log: string[] } {
  const cap = RULES.pointCap;
  const pool = all.filter((n) => n.kind !== 'syn' && lanes.includes(n.m));
  const value = (ns: Node[]): number => both(machineWorth(ns, 0, w));
  const owned: Node[] = [...start];
  let pts = totalCost(start), cur = value(owned);
  const log: string[] = start.length ? [`[start: ${[...new Set(start.map((n) => (n as { m: MasteryId }).m))].join(' + ')} full]`] : [];
  for (;;) {
    const set = new Set(owned.map((n) => n.id));
    let best: { add: Node[]; score: number; v: number } | null = null;
    const singles = pool.filter((n) => !illegal(n, set, w));
    for (const a of singles) {
      const cands: Node[][] = [[a]];
      const s2 = new Set(set); s2.add(a.id);
      for (const b of pool) if ((b as { m: MasteryId }).m === (a as { m: MasteryId }).m && !illegal(b, s2, w)) cands.push([a, b]);
      for (const add of cands) {
        const c = addCost(owned, add);
        if (pts + c > cap) continue;
        const v = value([...owned, ...add]);
        const score = (v - cur) / c;
        if (!best || score > best.score) best = { add, score, v };
      }
    }
    if (!best || best.score <= 0) break;
    const take = best.add[0];
    pts += addCost(owned, [take]); owned.push(take); cur = value(owned);
    log.push(short(take));
  }
  return { owned, pts, log };
}

function cmdCap(w: number): void {
  const cap = RULES.pointCap;
  const all: Node[] = [];
  for (const m of FAMILY_IDS) {
    for (let g = 0; g < 6; g++) all.push(parseNode(`spine:${m}:${g}`));
    FAMILY_ABILITIES[m].paths.forEach((p) => p.tiers.forEach((t) => all.push(parseNode(`tier:${t}`))));
  }
  const dmgLanes = RULES.laneOrder.filter((m) => !SUPPORT.has(m));
  const fullOf = (m: MasteryId): Node[] => all.filter((n) => (n.kind === 'core' || n.kind === 'tier') && n.m === m && !illegal(n, new Set(), w).startsWith('grade column'));
  const costOf = (ns: Node[]): number => totalCost(ns);
  // greedy from several starts (it is myopic: a lane's worth can come late, from two full paths together):
  // empty, every damage lane full, every pair of damage lanes full, whenever they fit in the cap
  const starts: Node[][] = [[]];
  for (const a of dmgLanes) {
    if (costOf(fullOf(a)) <= cap) starts.push(fullOf(a));
    for (const b of dmgLanes) if (a < b && costOf([...fullOf(a), ...fullOf(b)]) <= cap) starts.push([...fullOf(a), ...fullOf(b)]);
  }
  const tries = starts.map((st) => greedy(w, dmgLanes, all, st));
  const value = (ns: Node[]): number => both(machineWorth(ns, 0, w));
  tries.sort((x, y) => value(y.owned) - value(x.owned));
  console.log(`greedy over ${tries.length} starts, damage lanes only (Snare, Rally and Treasury only make sense next to damage they boost), cap ${cap} points, ${RULES.worldAges[w].name} (old world ${oldWorldOf(w)}); best three:`);
  const runs = tries.slice(0, 3).map((r) => ({ name: '', ...r }));
  for (const r of runs) {
    console.log(`  ${f2(value(r.owned))} (${r.pts} pts): ${modulesOf(r.owned).map((x) => `${x.m} ${roman(x.g)} [${pathCounts(x.picks).join('/')}]`).join('; ')}`);
    console.log('     order: ' + r.log.join(', '));
  }
  const owned = runs[0].owned, pts = runs[0].pts;
  void pts;
  const bestLegal = machineWorth(owned, cap, w);
  // full lanes
  const full = (m: MasteryId): Node[] => all.filter((n) => (n.kind === 'core' || n.kind === 'tier') && n.m === m);
  const W = [10, 6, 8, 8, 8];
  console.log('\n' + row(['full lane', 'pts', 'reg', 'boss', 'mean'], W));
  let everything = { reg: 0, boss: 0 }, everyPts = 0, bestLane = { m: '', v: 0, pts: 0 };
  for (const m of RULES.laneOrder) {
    const ns = full(m);
    const p = totalCost(ns);
    const v = machineWorth(ns, 0, w);
    everything = { reg: everything.reg + v.reg, boss: everything.boss + v.boss };
    everyPts += p;
    if (both(v) > bestLane.v) bestLane = { m, v: both(v), pts: p };
    console.log(row([m, p, f2(v.reg), f2(v.boss), f2(both(v))], W));
  }
  const synPts = SYNS.reduce((a, s) => a + RULES.cost.synergy[s.rank - 1], 0);
  const raw = machineWorth(owned, 0, w);
  console.log(row(['all eight', everyPts, f2(everything.reg), f2(everything.boss), f2(both(everything))], W) + `   (+${synPts} points of synergies, unmeasured)`);
  let dmgAll = 0, bestDmg = { m: '', v: 0, pts: 0 };
  for (const m of dmgLanes) {
    const ns = full(m), v = both(machineWorth(ns, 0, w));
    dmgAll += v;
    if (v > bestDmg.v) bestDmg = { m, v, pts: totalCost(ns) };
  }
  console.log(`\nno level bonus:`);
  console.log(`  best legal damage machine ${f2(both(raw))} = x${(both(raw) / bestDmg.v).toFixed(2)} one full ${bestDmg.m} lane (${bestDmg.pts} pts), ${(100 * both(raw) / dmgAll).toFixed(0)}% of all five damage lanes at once (${f2(dmgAll)})`);
  console.log(`  = ${(100 * both(raw) / both(everything)).toFixed(0)}% of all eight lanes (${f2(both(everything))}, ${everyPts} pts; Snare and Rally there as boosting a standard Shooter)`);
  console.log(`with the level bonus at level ${cap} (x${levelMul(cap).toFixed(2)}) the damage machine is ${f2(both(bestLegal))}; the cap is ${(100 * cap / (everyPts + synPts)).toFixed(0)}% of the tree's ${everyPts + synPts} points`);
}

/** Worth (both lanes, mean of regular and boss) of towers laid out by `place` for each lane shape. */
function layoutWorth(mods: { m: TowerId; age: number; picks: PathIx[] }[], ow: number, place: 'stack' | 'apart'): number {
  let sum = 0;
  for (const kind of KINDS) for (const sn of SHAPE_NAMES) {
    const shape = SHAPES[sn];
    let si = 0;
    const reqs: TowerReq[] = mods.map((x, i) => {
      if (i === 0) return { ...x, at: shape.main };
      const beside = x.m === 'rally' ? shape.rally[0] : shape.support[si++];
      return place === 'stack' ? { ...x, at: beside, stackOn: shape.main } : { ...x, at: beside };
    });
    sum += measure(reqs, ow, kind, shape).stopped / unit(ow, kind, shape);
  }
  return sum / (KINDS.length * SHAPE_NAMES.length);
}

/** Risk R1/R5 of the build plan: several modules on one tile against the same towers on separate tiles, against the
 *  model's sum of solo measurements, and against spending the install points on the first lane's tiers instead. */
function cmdStack(): void {
  const combos: TowerId[][] = [['shooter', 'bombard'], ['bombard', 'plague'], ['shooter', 'bombard', 'plague'], ['marksman', 'storm'], ['shooter', 'rally'], ['bombard', 'snare']];
  console.log('Modules at core grade = the reference old age, no tiers. worth = mean of regular and boss waves on both lanes (1.00 = a standard old tower).');
  console.log('sum = the model\'s assumption (each measured alone; supports next to a standard Shooter); apart = separate tiles; stack = all on the main tile;');
  console.log('deepen = the first module alone with the points of the other lanes (their installs at cost.install[1..] and core II..g) spent on its own best tiers instead.');
  const W = [26, 6, 4, 8, 8, 8, 8, 8, 8];
  for (let w = 0; w < RULES.worldAges.length; w++) {
    const ow = oldWorldOf(w);
    console.log(`\n${RULES.worldAges[w].name} (old world ${ow}, grade ${roman(ow)})`);
    console.log(row(['machine', 'pts', '', 'sum', 'apart', 'stack', 'st/sum', 'deepen', 'st/dp'], W));
    for (const combo of combos) {
      if (combo.some((m) => FAMILIES[m].firstAge > ow)) continue;
      const mods = combo.map((m) => ({ m, age: ow, picks: [] as PathIx[] }));
      const sum = combo.reduce((a, m) => a + both(moduleWorth({ m, g: ow, picks: [] }, w)), 0);
      const apart = layoutWorth(mods, ow, 'apart'), stack = layoutWorth(mods, ow, 'stack');
      let installPts = 0, allPts = corePts(ow, 0);
      for (let i = 1; i < combo.length; i++) { installPts += corePts(ow, i); allPts += corePts(ow, i); }
      // deepen: greedy tiers on the first module with the same points
      const first = combo[0];
      let picks: PathIx[] = [], left = installPts, cur = both(moduleWorth({ m: first, g: ow, picks }, w));
      for (;;) {
        let best: { p: PathIx; v: number; c: number } | null = null;
        for (let p = 0; p < 3; p++) {
          const k = picks.filter((q) => q === p).length + 1;
          if (k > pathTiersAt(first, p, ow)) continue;
          const c = RULES.cost.tier[k - 1];
          if (c > left) continue;
          const v = both(moduleWorth({ m: first, g: ow, picks: [...picks, p as PathIx] }, w));
          if (!best || (v - cur) / c > (best.v - cur) / best.c) best = { p: p as PathIx, v, c };
        }
        if (!best) break;
        picks = [...picks, best.p]; left -= best.c; cur = best.v;
      }
      const tiers = [0, 1, 2].map((p) => picks.filter((q) => q === p).length).join('/');
      console.log(row([combo.join('+'), allPts, '', f2(sum), f2(apart), f2(stack), (stack / sum).toFixed(2), `${f2(cur)} [${tiers}]`, (stack / cur).toFixed(2)], W));
    }
  }
}

// ------------------------------------------------------------------ CLI

function usage(): void {
  console.log(`Mastery model: worth and gold of a machine build, measured with the old game's lane harness.

  bun scripts/mastery-model.ts build <preset id | node ids | build code> [--world W]
      Level-by-level table along the build's buying order: node bought, points banked, gold so far, worth on
      regular and boss waves, worth per 1000 gold, the step's jump; DEAD (< x1.03) and SPIKE (> x1.5) flagged.
      Node ids: spine:shooter:0 tier:shooter.volley.1 syn:snare+storm:1 (comma or space separated).
  bun scripts/mastery-model.ts presets      every PRESET_BUILDS entry side by side
  bun scripts/mastery-model.ts lanes        each mastery alone at grades I-VI: core only and with one full path
  bun scripts/mastery-model.ts cap [--world W]   greedy best machine within the point cap vs one full lane and all eight
  bun scripts/mastery-model.ts stack        several modules on one tile vs separate tiles vs the model's sum vs deepening one lane

Options: --seeds N (default 1), --half late|early (which 30-wave era of a world age the waves come from; default late), --extra N (build: rows after the build: spare levels then overdrive; default 10), --walk (build: measure each
level in the world age it is first reachable in, by levelCapByWorldAge, instead of all in the build's world),
--set key.path=value (repeatable; try other design numbers, e.g. --set levelGold.growth=1.15 --set perLevel.compound=true),
--sim-root DIR or MM_SIM_ROOT=DIR (load the simulation from a frozen copy; the mastery data stays the live tree's), --old-world a,b,c (old world age standing for each new world age; default: the
highest grade open in that world by gradeAge), --world W (build: show in world W instead of the preset's).
See the header of this file for what is measured and what is a guess.`);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (!args.length || args.includes('--help') || args.includes('-h')) { usage(); return; }
  await loadDesign();
  const sets = args.flatMap((a, i) => (a === '--set' ? [args[i + 1]] : []));
  if (sets.length) { applySets(sets); console.log(`design numbers changed for this run: ${sets.join(' ')}`); }
  const opt = (n: string): string | undefined => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
  SEEDS = Number(opt('--seeds') ?? 1);
  EXTRA = Number(opt('--extra') ?? 10);
  WALK = args.includes('--walk');
  if (opt('--half') === 'early') HALF = 'early';
  const ow = opt('--old-world');
  if (ow) OLD_WORLD = ow.split(',').map(Number);
  const worldOpt = opt('--world');
  const VALUED = new Set(['--seeds', '--extra', '--set', '--sim-root', '--world', '--old-world', '--half']);
  const rest = args.slice(1).filter((a, i, l) => !a.startsWith('--') && !(i > 0 && VALUED.has(l[i - 1])));
  const t0 = performance.now();
  const cmd = args[0];
  if (cmd === 'build') {
    const b = await resolveBuild(rest);
    if (worldOpt !== undefined) b.world = Number(worldOpt);
    await cmdBuild(b);
  } else if (cmd === 'presets') cmdPresets();
  else if (cmd === 'lanes') cmdLanes();
  else if (cmd === 'stack') cmdStack();
  else if (cmd === 'cap') cmdCap(worldOpt !== undefined ? Number(worldOpt) : RULES.worldAges.length - 1);
  else { usage(); return; }
  console.log(`(${((performance.now() - t0) / 1000).toFixed(1)} s, ${RUNS} lane runs, ${SEEDS} seed(s); design data: ${PRESETS.length} presets, ${SYNS.length} synergies, cap ${RULES.pointCap})`);
}

if (import.meta.main) await main();
