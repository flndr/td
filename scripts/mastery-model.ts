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
import { join } from 'node:path';
import { Game } from '../src/game';
import { FAMILIES, FAMILY_IDS } from '../src/data/ages';
import { FAMILY_ABILITIES } from '../src/data/abilities';
import { buildTower, normalize } from '../src/lab/sim';
import type { SimEnemy, SimWaveRun } from '../src/abilities/api';
import type { AgeIx, PathIx, Tower, TowerId, WaveDef } from '../src/types';
import type { Grade, MasteryId, MasteryRules, NodeId, PresetBuild, SynergyDef } from '../src/mastery/contract';
import { DAMAGE_FAMILIES, SHAPES, makeStream, pathsFor, stdBuy, typicalPerks, type Shape, type Stream } from './lane';

// ------------------------------------------------------------------ the design's data (read at run time)

let RULES!: MasteryRules;
let PRESETS: readonly PresetBuild[] = [];
let SYNS: readonly SynergyDef[] = [];
async function loadDesign(): Promise<void> {
  const r = await import('../src/mastery/data/rules');
  RULES = r.MASTERY_RULES; PRESETS = r.PRESET_BUILDS ?? [];
  SYNS = (await import('../src/mastery/data/synergies')).SYNERGIES ?? [];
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
function nodeCost(n: Node): number {
  if (n.kind === 'core') return RULES.cost.core[n.g];
  if (n.kind === 'tier') return RULES.cost.tier[n.k - 1];
  return RULES.cost.synergy[n.rank - 1];
}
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
const modKey = (x: Module): string => `${x.m}/${x.g}/${x.picks.join('')}`;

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

interface TowerReq { m: TowerId; age: number; picks: PathIx[]; at: [number, number] }
interface Run { stopped: number; spawnedHp: number; gold: number }
const DT = 1 / 60, MAX_TIME = 900;
type GameX = {
  started: boolean; nextWaveIn: number; perks: Map<string, number>; recompute(): void;
  wave: number; worldAge: AgeIx; lives: number; maxLives: number; gold: number; techLevel: number;
  runs: SimWaveRun[]; measureWave(def: WaveDef): void;
};
const X = (g: Game): GameX => g as unknown as GameX;

function placeTower(g: Game, r: TowerReq): Tower | string {
  const age = Math.max(FAMILIES[r.m].firstAge, Math.min(5, r.age)) as AgeIx;
  const cfg = normalize({ family: r.m, c: r.at[0], r: r.at[1], age, buy: stdBuy(r.m, age), paths: [0, 0, 0], mode: 'first' });
  X(g).wave = 30 * age + 1; X(g).worldAge = age;
  const t = buildTower(g, cfg);
  if (typeof t === 'string') return t;
  (t as { pendingPicks: number }).pendingPicks = r.picks.length;
  for (const p of r.picks) if (!g.pick(t, p)) return `pick on path ${p} refused`;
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
function oldWorldOf(w: number): number {
  if (OLD_WORLD) return OLD_WORLD[Math.min(w, OLD_WORLD.length - 1)];
  let best = 0;
  RULES.gradeAge.forEach((a, g) => { if (a <= w) best = Math.max(best, g); });
  return best;
}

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
/** Worth of one installed mastery in units of the standard old tower, shown in new world age w. */
function moduleWorth(x: Module, w: number): Worth {
  const ow = oldWorldOf(w);
  const key = `${modKey(x)}|${ow}`;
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
      if (SUPPORT.has(x.m)) {
        const p = partner(ow, shape);
        const me: TowerReq = { m: x.m, age, picks: x.picks, at: at(shape, x.m === 'rally' ? 'rally' : 'support') };
        const alone = measure([p], ow, kind, shape), pair = measure([p, me], ow, kind, shape);
        v = pair.stopped - alone.stopped;
        if (kind === 'reg') out.income += (pair.gold - alone.gold) / SHAPE_NAMES.length;
      } else {
        v = measure([{ m: x.m, age, picks: x.picks, at: shape.main }], ow, kind, shape).stopped;
      }
      if (x.g < first) v *= stoneNone(x.g, ow, kind, shape) / Math.max(1e-9, stoneNone(first, ow, kind, shape));
      sum += v / unit(ow, kind, shape);
    }
    out[kind] = sum / SHAPE_NAMES.length;
  }
  if (x.m === 'treasury' && x.g < first) out.income = 0;
  modCache.set(key, out);
  return out;
}

// ------------------------------------------------------------------ machines

const levelGold = (n: number): number => RULES.levelGold.base * Math.pow(RULES.levelGold.growth, n - 1);
const goldFor = (levels: number): number => { let s = 0; for (let n = 1; n <= levels; n++) s += levelGold(n); return s; };
const levelMul = (level: number): number => 1 + (RULES.perLevel.damagePct / 100) * level;

interface MachineWorth { reg: number; boss: number; income: number; guesses: string[]; unmeasured: string[] }
function machineWorth(nodes: Node[], level: number, w: number): MachineWorth {
  const o: MachineWorth = { reg: 0, boss: 0, income: 0, guesses: [], unmeasured: [] };
  const mul = levelMul(level);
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
function stepsOf(nodes: Node[], levels: number): Step[] {
  const out: Step[] = [];
  let pts = 0, i = 0;
  const owned: Node[] = [];
  for (let L = 1; L <= levels; L++) {
    pts++;
    const bought: Node[] = [];
    while (i < nodes.length && nodeCost(nodes[i]) <= pts) { pts -= nodeCost(nodes[i]); owned.push(nodes[i]); bought.push(nodes[i]); i++; }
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
    const pts = nodes.reduce((a, n) => a + nodeCost(n), 0);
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
        const list = Array.isArray(r) ? r : (r as { nodes?: unknown })?.nodes;
        if (Array.isArray(list) && list.length) {
          const nodes = (list as string[]).map(parseNode);
          const lv = (r as { level?: number }).level ?? nodes.reduce((a, n) => a + nodeCost(n), 0);
          const wa = (r as { worldAge?: number }).worldAge ?? RULES.worldAges.length - 1;
          return { name: `code via model.${k}`, nodes, level: lv, world: wa };
        }
      } catch { /* not this decoder */ }
    }
  }
  throw new Error(`"${text}" is not a preset id (${PRESETS.map((p) => p.id).join(', ') || 'no presets yet'}), a node list or a decodable build code`);
}

function cmdBuild(b: { name: string; nodes: Node[]; level: number; world: number }): void {
  const ow = oldWorldOf(b.world);
  const pts = b.nodes.reduce((a, n) => a + nodeCost(n), 0);
  console.log(`build ${b.name}: ${b.nodes.length} nodes, ${pts} points, shown at level ${b.level} in ${RULES.worldAges[b.world]?.name ?? 'world ' + b.world} (measured against old world age ${ow})`);
  const errs = checkLegal(b.nodes, b.world);
  if (errs.length) console.log('  NOT LEGAL: ' + errs.join('; '));
  if (pts > b.level) console.log(`  needs ${pts} points but is shown at level ${b.level}: the table runs to level ${pts}`);
  if (pts > RULES.pointCap) console.log(`  over the point cap (${RULES.pointCap})`);
  const levels = Math.max(b.level, pts);
  const W = [4, 26, 4, 9, 8, 8, 8, 7, 7];
  console.log(row(['lvl', 'bought', 'bank', 'gold', 'w reg', 'w boss', 'w/kg', 'jump', 'flag'], W));
  let prev = 0, prevStep: Step | null = null;
  const dead: number[] = [], spikes: number[] = [];
  for (const s of stepsOf(b.nodes, levels)) {
    const mw = machineWorth(s.owned, s.level, b.world);
    const wv = both(mw), gold = goldFor(s.level);
    const jump = prev > 0 ? wv / prev : NaN;
    let flag = '';
    if (prev > 0 && jump < 1.03) { flag = 'DEAD'; dead.push(s.level); }
    if (prev > 0 && jump > 1.5) { flag = 'SPIKE'; spikes.push(s.level); }
    if (prev === 0 && wv === 0 && prevStep) { flag = 'DEAD'; dead.push(s.level); }
    console.log(row([s.level, s.bought.map(short).join(', ') || '(bank)', s.banked, gfmt(gold), f2(mw.reg), f2(mw.boss), f2(1000 * wv / gold), Number.isNaN(jump) ? '-' : 'x' + jump.toFixed(2), flag], W));
    prev = wv; prevStep = s;
  }
  const last = machineWorth(b.nodes, levels, b.world);
  console.log(`worth = health stopped per wave, 1.00 = one standard old tower of age ${ow}; w/kg = mean of reg and boss worth per 1000 gold; jump = worth / previous level's; DEAD = jump < x1.03; SPIKE = jump > x1.5`);
  console.log(`dead levels: ${dead.join(' ') || 'none'}; spikes: ${spikes.join(' ') || 'none'}`);
  if (last.income > 0) console.log(`Treasury: +${gfmt(last.income)} gold per wave (old-game gold; not in worth)`);
  if (last.guesses.length) console.log(`scaled from a later first age (guess): ${last.guesses.join(', ')}`);
  if (last.unmeasured.length) console.log(`unmeasured (worth 0): ${last.unmeasured.join(', ')}`);
}

function cmdPresets(): void {
  if (!PRESETS.length) { console.log('PRESET_BUILDS is empty (the design has not landed yet).'); return; }
  const W = [22, 6, 6, 7, 9, 8, 8, 8, 8, 6];
  console.log(row(['preset', 'world', 'level', 'points', 'gold', 'w reg', 'w boss', 'w/kg', 'income', 'synU'], W));
  for (const p of PRESETS) {
    const nodes = p.nodes.map(parseNode);
    const pts = nodes.reduce((a, n) => a + nodeCost(n), 0);
    const lv = Math.max(p.level, pts);
    const mw = machineWorth(nodes, lv, p.worldAge);
    const gold = goldFor(lv);
    const errs = checkLegal(nodes, p.worldAge);
    console.log(row([p.id + (errs.length ? ' !' : ''), p.worldAge, p.level, pts, gfmt(gold), f2(mw.reg), f2(mw.boss), f2(1000 * both(mw) / gold), mw.income ? gfmt(mw.income) : '-', mw.unmeasured.length], W));
    if (errs.length) console.log('   not legal: ' + errs.join('; '));
  }
  console.log('worth in units of one standard old tower of the old world age standing for the preset\'s world (so compare worth only within one world); synU = synergy nodes owned (not simulated)');
  for (let w = 0; w < RULES.worldAges.length; w++) console.log(`  world ${w} ${RULES.worldAges[w].name} -> old world age ${oldWorldOf(w)}`);
}

/** Cheapest points to own core 0..g of m. */
const corePts = (g: number): number => RULES.cost.core.slice(0, g + 1).reduce((a, b) => a + b, 0);
function pathTiersAt(m: MasteryId, path: number, g: number): number {
  const n = FAMILY_ABILITIES[m].paths[path].tiers.length;
  let k = 0;
  for (let t = 1; t <= n; t++) if (tierColumn({ tiers: n, k: t }) <= g) k = t;
  return k;
}
const tierPts = (k: number): number => RULES.cost.tier.slice(0, k).reduce((a, b) => a + b, 0);

function cmdLanes(): void {
  const lanes = RULES.laneOrder;
  console.log('Each mastery alone, measured in the world age where its grade opens (gradeAge). cell = worth (mean of regular and boss, both lanes)');
  console.log('core = the core spine to that grade, no tiers; path = plus the best single path with every tier open by that grade.');
  console.log('Points and gold: the points of the nodes and the gold of that many levels. Worth unit: one standard old tower of the reference old age of that world.');
  for (let g = 0; g < 6; g++) {
    const w = RULES.gradeAge[g], ow = oldWorldOf(w);
    console.log(`\ngrade ${roman(g)} (world ${w} ${RULES.worldAges[w]?.name}, old world ${ow}): core ${corePts(g)} pts / ${gfmt(goldFor(corePts(g)))} gold`);
    const W = [10, 8, 8, 8, 11, 6, 9, 8, 8, 8];
    console.log(row(['lane', 'core w', 'reg', 'boss', 'best path', 'pts', 'gold', 'path w', 'w/pt', 'x core'], W));
    for (const m of lanes) {
      const c = moduleWorth({ m, g, picks: [] }, w);
      let best = { p: -1, k: 0, v: c };
      for (let p = 0; p < 3; p++) {
        const k = pathTiersAt(m, p, g);
        if (!k) continue;
        const v = moduleWorth({ m, g, picks: Array(k).fill(p) as PathIx[] }, w);
        if (best.p < 0 || both(v) > both(best.v)) best = { p, k, v };
      }
      const pts = corePts(g) + tierPts(best.k);
      const pname = best.p >= 0 ? `${FAMILY_ABILITIES[m].paths[best.p].name} ${best.k}` : '-';
      console.log(row([m + (c.guess ? '*' : ''), f2(both(c)), f2(c.reg), f2(c.boss), pname, pts, gfmt(goldFor(pts)), f2(both(best.v)), f2(both(best.v) / pts), both(c) > 0 ? 'x' + (both(best.v) / both(c)).toFixed(1) : '-'], W));
    }
  }
  console.log('\n* scaled down from the family\'s later first age (guess). Snare, Rally and Treasury: what they add next to a standard Shooter; Treasury\'s gold not counted.');
}

/** The best machine within the point cap by a greedy search (single nodes or a node plus one follow-up in the same
 *  lane, best worth gained per point), against one full lane and all eight full lanes. */
function cmdCap(w: number): void {
  const cap = RULES.pointCap;
  const all: Node[] = [];
  for (const m of FAMILY_IDS) {
    for (let g = 0; g < 6; g++) all.push(parseNode(`spine:${m}:${g}`));
    FAMILY_ABILITIES[m].paths.forEach((p) => p.tiers.forEach((t) => all.push(parseNode(`tier:${t}`))));
  }
  const value = (ns: Node[]): number => both(machineWorth(ns, 0, w));
  const owned: Node[] = [];
  let pts = 0, cur = 0;
  const log: string[] = [];
  for (;;) {
    const set = new Set(owned.map((n) => n.id));
    let best: { add: Node[]; score: number; v: number } | null = null;
    const singles = all.filter((n) => !illegal(n, set, w));
    for (const a of singles) {
      const cands: Node[][] = [[a]];
      const s2 = new Set(set); s2.add(a.id);
      for (const b of all) if ((b.kind === 'core' || b.kind === 'tier') && b.m === (a as { m: MasteryId }).m && !illegal(b, s2, w)) cands.push([a, b]);
      for (const add of cands) {
        const c = add.reduce((s, n) => s + nodeCost(n), 0);
        if (pts + c > cap) continue;
        const v = value([...owned, ...add]);
        const score = (v - cur) / c;
        if (!best || score > best.score) best = { add, score, v };
      }
    }
    if (!best || best.score <= 0) break;
    const take = best.add[0];
    owned.push(take); pts += nodeCost(take); cur = value(owned);
    log.push(short(take));
  }
  const bestLegal = machineWorth(owned, cap, w);
  console.log(`greedy best machine within the cap of ${cap} points in ${RULES.worldAges[w].name} (old world ${oldWorldOf(w)}): ${pts} points`);
  console.log('  order: ' + log.join(', '));
  const mods = modulesOf(owned).map((x) => `${x.m} ${roman(x.g)} [${[0, 1, 2].map((p) => x.picks.filter((q) => q === p).length).join('/')}]`);
  console.log('  machine: ' + mods.join('; '));
  // full lanes
  const full = (m: MasteryId): Node[] => all.filter((n) => (n.kind === 'core' || n.kind === 'tier') && n.m === m);
  const W = [10, 6, 8, 8, 8];
  console.log('\n' + row(['full lane', 'pts', 'reg', 'boss', 'mean'], W));
  let everything = { reg: 0, boss: 0 }, everyPts = 0, bestLane = { m: '', v: 0, pts: 0 };
  for (const m of RULES.laneOrder) {
    const ns = full(m);
    const p = ns.reduce((a, n) => a + nodeCost(n), 0);
    const v = machineWorth(ns, 0, w);
    everything = { reg: everything.reg + v.reg, boss: everything.boss + v.boss };
    everyPts += p;
    if (both(v) > bestLane.v) bestLane = { m, v: both(v), pts: p };
    console.log(row([m, p, f2(v.reg), f2(v.boss), f2(both(v))], W));
  }
  const synPts = SYNS.reduce((a, s) => a + RULES.cost.synergy[s.rank - 1], 0);
  const raw = machineWorth(owned, 0, w);
  console.log(row(['all eight', everyPts, f2(everything.reg), f2(everything.boss), f2(both(everything))], W) + `   (+${synPts} points of synergies, unmeasured)`);
  console.log(`\nbest legal machine (no level bonus): ${f2(both(raw))} = x${(both(raw) / bestLane.v).toFixed(2)} one full ${bestLane.m} lane (${bestLane.pts} pts), ${(100 * both(raw) / both(everything)).toFixed(0)}% of all eight lanes (${everyPts} pts)`);
  console.log(`with the level bonus at level ${cap} (x${levelMul(cap).toFixed(2)}): ${f2(both(bestLegal))}; the cap is ${(100 * cap / (everyPts + synPts)).toFixed(0)}% of the tree's ${everyPts + synPts} points`);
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

Options: --seeds N (default 1), --old-world a,b,c (old world age standing for each new world age; default: the
highest grade open in that world by gradeAge), --world W (build: show in world W instead of the preset's).
See the header of this file for what is measured and what is a guess.`);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (!args.length || args.includes('--help') || args.includes('-h')) { usage(); return; }
  await loadDesign();
  const opt = (n: string): string | undefined => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
  SEEDS = Number(opt('--seeds') ?? 1);
  const ow = opt('--old-world');
  if (ow) OLD_WORLD = ow.split(',').map(Number);
  const worldOpt = opt('--world');
  const rest = args.slice(1).filter((a, i, l) => !a.startsWith('--') && !(i > 0 && l[i - 1].startsWith('--')));
  const t0 = performance.now();
  const cmd = args[0];
  if (cmd === 'build') {
    const b = await resolveBuild(rest);
    if (worldOpt !== undefined) b.world = Number(worldOpt);
    cmdBuild(b);
  } else if (cmd === 'presets') cmdPresets();
  else if (cmd === 'lanes') cmdLanes();
  else if (cmd === 'cap') cmdCap(worldOpt !== undefined ? Number(worldOpt) : RULES.worldAges.length - 1);
  else { usage(); return; }
  console.log(`(${((performance.now() - t0) / 1000).toFixed(1)} s, ${RUNS} lane runs, ${SEEDS} seed(s); design data: ${PRESETS.length} presets, ${SYNS.length} synergies, cap ${RULES.pointCap})`);
}

if (import.meta.main) await main();
