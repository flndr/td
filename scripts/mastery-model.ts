// Mastery model, version 2: real machines. A build (levels, mastery nodes, items) is built through the game's own
// API (buildMachine, buyLevel, buyNode, giveItem/fitItem) on the rework's clock (CLOCK_MASTERY: 60-wave ages from
// the Industrial Age) and fights alone on the lane harness's straight and U lanes against regular and boss waves of
// its world age. Grades, the level bonus, Focus, tiers, combination nodes and items are all simulated, none
// estimated. It never changes the game; the tree's numbers are read at run time (and can be overridden with --set).
//
//   bun scripts/mastery-model.ts build <preset id | node ids | AOM1 code> [--level L] [--world W] [--items a,b] [--walk] [--extra N]
//   bun scripts/mastery-model.ts walk [preset ...]     every preset level by level: jumps > x1.5, purchases that lose
//   bun scripts/mastery-model.ts presets               every preset at its level: points, gold, worth, worth per gold
//   bun scripts/mastery-model.ts lanes                 each mastery alone per age: spine, best path, all tiers
//   bun scripts/mastery-model.ts pairs                 all 28 pairs per age against the two one-mastery machines
//   bun scripts/mastery-model.ts combos                every built combination node: worth with and without it
//   bun scripts/mastery-model.ts items                 every item on a standard specialist and a standard pair
//   bun scripts/mastery-model.ts suspects              the combinations the catalogue named, in their contexts
//   bun scripts/mastery-model.ts spines                each mastery's bare spine per age, regular and boss worth (round 3)
//   bun scripts/mastery-model.ts tiers [--world W]     tier ladders: every tier's step on the bare spine and in the whole lane (round 3)
//   bun scripts/mastery-model.ts partner               what each second mastery adds to a bare weapon (how Cryo is valued; round 3)
//   bun scripts/mastery-model.ts --help
// Options of round 3: --only gun,arc (lanes of spines/lanes/tiers; in combos: the pairs with that lane), --pair a,b
// (combos: one pair), --base family.stat=value (a family base stat for one run), --cluster N (N plain weapon
// machines beside the measured one: for Command and the nodes that work through neighbours), --reg 15,35,55 and
// --cal stopped (the regular waves and the unit of round 2, see REG and CAL below).
//
// Worth: health stopped per wave (mean of three regular waves and three boss waves of the age: with 30-wave ages
// waves 13/15/22 and 10/20/30 of the age, with 60-wave ages 15/33/52 and 20/40/60; round 2 used 15/35/55, three
// hordes), each on the straight and the U lane. Enemy health is scaled per (age, wave, lane) so that the age's REFERENCE
// machine (the mean of Gun, Arc, Mortar and Lance alone: level = the age's cap, spine to the age's top grade, no tiers,
// so with Focus) would stop half of the wave if nothing died; 1.00 = that reference's health stopped. A build
// that stops more than 75% is re-run with the health x4 (up to nine times) and its absolute health stopped is
// used, so strong builds are not capped at "everything died". Gold per wave (kill gold and Salvage payouts, at the calibrated
// health) is shown beside worth, never added to it.
// Two things to know when reading a table (MASTERY_NUMBERS.md, round 3): (1) at the calibrated health most enemies
// die to one hit of a bare weapon, so for weak builds worth counts enemies touched more than damage; (2) worth is
// not continuous at the 75% line: a purchase that carries a build across it on some waves shows as a larger step
// than it is.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Game } from '../src/game';
import { CLOCK_MASTERY } from '../src/data/ages';
import { defaultSource, makeSchedule, type Schedule } from '../src/lab/sim';
import type { SimEnemy, SimWaveRun } from '../src/abilities/api';
import type { Machine } from '../src/types';
import type { ItemId, MasteryId, NodeId } from '../src/mastery/contract';
import { MASTERY_RULES, PRESET_BUILDS } from '../src/mastery/data/rules';
import { SYNERGIES } from '../src/mastery/data/synergies';
import { ITEMS, ITEM_RULES } from '../src/mastery/data/items';
import { TREE, buildTree, fit, levelCap } from '../src/mastery/model';
import { synergyCoverage } from '../src/abilities/synergies';
import { SHAPES, type Shape } from './lane';
import { TOWERS } from '../src/config';

// ------------------------------------------------------------------ design numbers (--set)

/** --set key.path=value (repeatable): change a number of MASTERY_RULES for this run, in place (the game reads the
 *  rules live), then rebuild the tree's node costs. E.g. --set gradeStepExp=0.5 --set focus.pctPerPoint=3
 *  --set grades.storm.chain=[1,1,1,2,2,3] --set levelGold.growth=1.15 --set cost.synergy=[1,1,2] */
function applySets(sets: string[]): void {
  for (const kv of sets) {
    const i = kv.indexOf('=');
    if (i < 0) throw new Error(`--set needs key=value: "${kv}"`);
    const path = kv.slice(0, i).split('.'), raw = kv.slice(i + 1);
    let v: unknown;
    try { v = JSON.parse(raw); } catch { v = raw; }
    let o = MASTERY_RULES as unknown as Record<string, unknown>;
    for (const k of path.slice(0, -1)) o = (o[k] ??= {}) as Record<string, unknown>;
    o[path[path.length - 1]] = v;
  }
  Object.assign(TREE, buildTree(MASTERY_RULES, SYNERGIES));
}

/** --base family.stat=value (repeatable): change a base stat of a family's module for this run (config.ts SPEC). */
function applyBases(sets: string[]): void {
  for (const kv of sets) {
    const m = /^([a-z]+)\.([A-Za-z]+)=(.+)$/.exec(kv);
    if (!m || !(m[1] in TOWERS)) throw new Error(`--base needs family.stat=value: "${kv}"`);
    (TOWERS[m[1] as MasteryId].base as unknown as Record<string, number>)[m[2]] = Number(m[3]);
  }
}

// ------------------------------------------------------------------ builds

interface Build { level: number; world: number; nodes: NodeId[]; items: ItemId[] }
const AGES = (): number => MASTERY_RULES.worldAges.length;
const capOf = (w: number): number => levelCap(w);
/** Highest grade open in tree age w. */
const topGrade = (w: number): number => { let g = 0; MASTERY_RULES.gradeAge.forEach((a, i) => { if (a <= w) g = Math.max(g, i); }); return g; };
const spine = (m: MasteryId, g: number): NodeId[] => Array.from({ length: g + 1 }, (_, i) => `spine:${m}:${i}` as NodeId);
const nodeName = (id: string): string => TREE.nodes[id]?.name ?? id;
const nodeCostOf = (id: string): number => TREE.nodes[id]?.baseCost ?? 0;
const laneTitle = (m: string): string => TREE.lane[m as MasteryId]?.title ?? m;
const BUILT = new Set(synergyCoverage().built);
/** The reference lanes. Not Chem: its poison is a share of the enemy's health, so with the huge health used to
 *  calibrate (nothing may die) its damage grows with the health and would set the scale. */
const DAMAGE_REF: MasteryId[] = ['shooter', 'storm', 'bombard', 'marksman'];

/** Combination nodes of a pair in rank order (either id order). */
function combosOf(a: MasteryId, b: MasteryId): NodeId[] {
  return SYNERGIES.filter((s) => (s.a === a && s.b === b) || (s.a === b && s.b === a)).sort((x, y) => x.rank - y.rank).map((s) => s.id as NodeId);
}
/** Tier nodes of a lane open by grade g, path by path or interleaved. */
function tiersOf(m: MasteryId, g: number, path?: number): NodeId[] {
  const out: NodeId[] = [];
  const lane = TREE.lane[m];
  const paths = path === undefined ? lane.paths : [lane.paths[path]];
  const cols = [1, 2, 3, 4, 5];
  for (const c of cols) for (const p of paths) for (const t of p.tiers) if (t.column === c && c <= g) out.push(t.id as NodeId);
  return out;
}

// ------------------------------------------------------------------ the lane

const DT = 1 / 60, MAX_TIME = 900;
// Regular waves of an age (offsets from its first wave). Round 2 used 15/35/55: every wave whose number divides by
// 5 is a horde (swarmlings), so "regular" meant three hordes. Round 3: one horde (15), one mixed wave (33) and one
// mixed or heavy wave with armour and shields (52) in every age. --reg 15,35,55 gives the old set back.
// The waves follow the mastery clock (CLOCK_MASTERY.ageWaves): with 30-wave ages the regular waves are 13 (a heavy,
// mixed or rush wave), 15 (the horde) and 22 (mixed) and the boss waves 10, 20 and 30 of each age.
const AGE_WAVES = CLOCK_MASTERY.ageWaves;
let REG = AGE_WAVES >= 60 ? [15, 33, 52] : [13, 15, 22].map((o) => Math.round(o * AGE_WAVES / 30));
const BOSS = [1, 2, 3].map((k) => Math.round(k * AGE_WAVES / 3));
/** How the unit is measured (--cal): 'dealt' = the damage the reference machines deal into a wave of huge health;
 *  'stopped' = round 2: the health they take off it for good. On a wave with Menders (wave 140) or Wardens the
 *  second is far smaller (healing and shields give it back at huge health): that one cell's unit was 60 to 100
 *  times smaller than its neighbours', and every strong build's boss worth was mostly that cell. */
let CAL: 'dealt' | 'stopped' = 'dealt';
type Kind = 'reg' | 'boss';
const SHAPE_LIST: Shape[] = [SHAPES.straight, SHAPES.u];
let SEEDS = 1;
let RUNS = 0;
type GameX = { wave: number; lives: number; maxLives: number; started: boolean; nextWaveIn: number; runs: SimWaveRun[]; measureWave(d: unknown): void; stash: ItemId[] };
const X = (g: Game): GameX => g as unknown as GameX;

const schedCache = new Map<string, Schedule>();
function sched(w: number, seed: number): Schedule {
  const k = `${w}/${seed}`;
  let s = schedCache.get(k);
  if (!s) { s = makeSchedule({ ...defaultSource(), mode: 'wave', wave: w, ageOverride: -1, seed }, CLOCK_MASTERY); schedCache.set(k, s); }
  return s;
}

interface Placed { g: Game; m: Machine; gold: number; err: string }
function place(b: Build, shape: Shape, seed: number, onLeak: (hp: number) => void): Placed {
  const noop = (): void => {};
  const fx = new Proxy({}, { get: (_t, k) => (k === 'leak' ? (e: SimEnemy) => onLeak(Math.max(0, e.hp) + Math.max(0, e.shield)) : noop) });
  const g = new Game({ seed: 4242 + seed, clock: CLOCK_MASTERY, waypoints: shape.waypoints, fx: fx as never });
  g.stage(b.world);
  const x = X(g);
  x.lives = x.maxLives = 1e12;
  const m = g.buildMachine(shape.main[0], shape.main[1]);
  if (!m) return { g, m: null as unknown as Machine, gold: 0, err: 'no machine' };
  let err = '';
  if (b.level > m.level) { while (m.level < b.level && g.buyLevel(m, b.level - m.level) > 0) { /* at most 1000 a call */ } }
  for (const id of b.nodes) if (!g.buyNode(m, id)) { err ||= `refused ${id}`; }
  for (const it of b.items) { if (!(g.giveItem(it) && g.fitItem(m, it))) err ||= `item ${it} not fitted`; }
  // --cluster N: N plain weapon machines beside it (Gun, Mortar, Lance, Arc in turn: level and spine as the
  // age's reference machine), so that a Command's boost and the nodes that work through neighbours have something
  // to work on. Their gold is not counted; the worth is the whole cluster's.
  for (let k = 0; k < CLUSTER && k < shape.support.length; k++) {
    (g as unknown as { gold: number }).gold = 1e15;
    const n = g.buildMachine(shape.support[k][0], shape.support[k][1]);
    if (!n) { err ||= 'no room for a neighbour'; continue; }
    while (n.level < capOf(b.world) && g.buyLevel(n, capOf(b.world) - n.level) > 0) { /* at most 1000 a call */ }
    for (const id of spine(CLUSTER_LANES[k % CLUSTER_LANES.length], topGrade(b.world))) g.buyNode(n, id);
  }
  return { g, m, gold: g.machineGold(m), err };
}

interface Run { stopped: number; total: number; gold: number; dealt: number }
/** One wave against the build; health and shields x hp. */
function runOnce(b: Build, w: number, shape: Shape, seed: number, hp: number): Run & { machineGold: number; err: string } {
  let leaked = 0;
  const p = place(b, shape, seed, (h) => { leaked += h; });
  if (!p.m) return { stopped: 0, total: 1, gold: 0, dealt: 0, machineGold: 0, err: p.err };
  const { g } = p, x = X(g);
  const s = sched(w, seed);
  x.wave = w; x.measureWave(s.def); x.started = true; x.nextWaveIn = Infinity;
  g.takeEvents();
  const run: SimWaveRun = { def: s.def, i: s.def.spawns.length, t: 0, left: s.spawns.length, cleared: false };
  x.runs.push(run);
  const gold0 = g.stats.goldEarned;
  let k = 0, total = 0;
  const sp = s.spawns;
  while (g.time < MAX_TIME) {
    const due = g.time + DT + 1e-9;
    while (k < sp.length && sp[k].t <= due) {
      const q = sp[k++];
      const e = g.spawnAt(q.type, 0, q.off, w) as SimEnemy;
      e.run = run;
      e.hp = e.maxHp = e.maxHp0 = q.hp * hp; e.shield = e.maxShield = q.shield * hp;
      e.armor = q.armor; e.speed = q.speed; e.gold = q.gold; e.xp = q.xp; e.healT = q.healT; e.age = q.age; e.ageBoss = q.ageBoss;
      total += (q.hp + q.shield) * hp;
    }
    g.step(DT);
    if (k >= sp.length && g.enemies.length === 0) break;
  }
  RUNS++;
  // enemies still on the lane when the clock runs out count as leaked (a slow walker is not a kill)
  let alive = 0, aliveHp = 0;
  for (const e of g.enemies) { alive++; aliveHp += Math.max(0, e.hp) + Math.max(0, e.shield); }
  if (process.env.MM_DEBUG2) console.log(`    run w${w} ${shape.name} hp x${hp.toExponential(1)}: spawned ${k}, total ${total.toExponential(2)}, leakedHp ${leaked.toExponential(2)}, alive ${alive} (${aliveHp.toExponential(2)}), dealt ${g.stats.dealt.toExponential(2)}, kills ${g.stats.kills}, leaks ${g.stats.leaked}, time ${g.time.toFixed(0)}`);
  leaked += aliveHp;
  return { stopped: Math.max(0, total - leaked), total, gold: g.stats.goldEarned - gold0, dealt: g.stats.dealt, machineGold: p.gold, err: p.err };
}

/** Reference machines of tree age w: each weapon lane alone, level = cap, spine to the top grade, no tiers. */
const refBuilds = (w: number): Build[] => DAMAGE_REF.map((m) => ({ level: capOf(w), world: w, nodes: spine(m, topGrade(w)), items: [] }));

/** Per (age, wave, lane, seed): the health factor and the unit (the reference's mean health stopped). */
const calCache = new Map<string, { hp: number; unit: number }>();
function cal(w: number, wave: number, shape: Shape, seed: number): { hp: number; unit: number } {
  const key = `${w}/${wave}/${shape.name}/${seed}`;
  let c = calCache.get(key);
  if (!c) {
    // huge health: nothing dies, so health stopped = damage put into the lane; then scale so that is half the wave
    let big = 1e3, ds = refBuilds(w).map((b) => runOnce(b, wave, shape, seed, big));
    while (ds.some((r) => r.stopped / r.total > 0.02) && big < 1e15) { big *= 1e3; ds = refBuilds(w).map((b) => runOnce(b, wave, shape, seed, big)); }
    if (process.env.MM_CAL) console.log(`  cal w${wave} ${shape.name}: big ${big.toExponential(0)}, refs stopped ${ds.map((r) => r.stopped.toExponential(2)).join(' ')}, total ${ds[0].total.toExponential(2)}`);
    const total1 = ds[0].total / big;
    const dmg = ds.reduce((a, r) => a + (CAL === 'dealt' ? r.dealt : r.stopped), 0) / ds.length; // absolute damage, independent of the health
    const hp = Math.max(1e-30, dmg / (0.5 * total1));
    c = { hp, unit: 0.5 * total1 * hp };
    calCache.set(key, c);
  }
  return c;
}

export interface Worth { reg: number; boss: number; goldWave: number; machineGold: number; err: string; points: number; left: number;
  /** Some wave stopped the same share at any enemy health: measured at the calibrated health only. */
  hpScaled?: boolean }
const worthCache = new Map<string, Worth>();
/** --cluster N: neighbours beside the measured machine (see place()). */
let CLUSTER = 0;
const CLUSTER_LANES: MasteryId[] = ['shooter', 'bombard', 'marksman', 'storm'];
let KEY_TAG = ''; // set while a design number is changed inside one command (partner: Focus off), so the cache keeps both
const bkey = (b: Build): string => `${KEY_TAG}${b.level}|${b.world}|${b.nodes.join(',')}|${b.items.join(',')}`;

function worth(b: Build): Worth {
  const key = bkey(b);
  const hit = worthCache.get(key);
  if (hit) return hit;
  const out: Worth = { reg: 0, boss: 0, goldWave: 0, machineGold: 0, err: '', points: 0, left: 0 };
  for (const kind of ['reg', 'boss'] as Kind[]) {
    let sum = 0, n = 0;
    for (const off of kind === 'reg' ? REG : BOSS) for (const shape of SHAPE_LIST) for (let s = 1; s <= SEEDS; s++) {
      const wave = AGE_WAVES * b.world + off;
      const c = cal(b.world, wave, shape, s);
      let hp = c.hp, r = runOnce(b, wave, shape, s, hp);
      const first = r;
      const trace = [`${(100 * r.stopped / r.total).toFixed(0)}%`];
      let flat = 0;
      for (let i = 0; i < 9 && r.stopped / r.total > 0.75; i++) {
        hp *= 4;
        const prevF = r.stopped / r.total;
        r = runOnce(b, wave, shape, s, hp);
        trace.push(`${(100 * r.stopped / r.total).toFixed(0)}%`);
        // stopping the same share whatever the health: an effect that scales with enemy health (or kills outright)
        if (r.stopped / r.total > 0.9 * prevF && prevF < 0.999) flat++; else flat = 0;
        if (flat >= 2) { out.hpScaled = true; r = first; break; }
      }
      if (process.env.MM_DEBUG) console.log(`  wave ${wave} ${shape.name}: ${trace.join(' ')} -> ${f2(r.stopped / c.unit)}`);
      sum += r.stopped / c.unit; n++;
      if (kind === 'reg') out.goldWave += first.gold; // at the calibrated health, so builds compare at the same enemies
      out.machineGold = r.machineGold; out.err ||= r.err;
    }
    out[kind] = sum / n;
  }
  out.goldWave /= REG.length * SHAPE_LIST.length * SEEDS;
  const p = place(b, SHAPES.straight, 1, () => {});
  out.points = p.m ? p.m.points : 0; out.left = p.m ? p.m.pointsLeft : 0;
  worthCache.set(key, out);
  return out;
}
const mean = (v: { reg: number; boss: number }): number => (v.reg + v.boss) / 2;

// ------------------------------------------------------------------ output helpers

const f2 = (v: number): string => (Math.abs(v) < 1e-9 ? '0' : Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 0.01 ? v.toPrecision(3) : v.toExponential(1));
const gfmt = (v: number): string => (v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1e4 ? (v / 1e3).toFixed(1) + 'k' : v.toFixed(0));
const pct = (v: number): string => `${v >= 0 ? '+' : ''}${(100 * v).toFixed(0)}%`;
const row = (cells: (string | number)[], widths: number[]): string => cells.map((c, i) => (i === 0 ? String(c).padEnd(widths[0]) : String(c).padStart(widths[i] ?? 9))).join(' ');

// ------------------------------------------------------------------ build input

async function resolveBuild(args: string[], opt: (n: string) => string | undefined): Promise<Build & { name: string }> {
  const text = args.join(' ').trim();
  let b: (Build & { name: string }) | null = null;
  const preset = PRESET_BUILDS.find((p) => p.id === text);
  if (preset) b = { name: `${preset.id} (${preset.name})`, level: preset.level, world: preset.worldAge, nodes: [...preset.nodes], items: [] };
  const ids = text.split(/[\s,]+/).filter(Boolean);
  if (!b && ids.length && ids.every((s) => /^(spine|tier|syn):/.test(s))) {
    const world = Math.max(0, ...ids.map((id) => TREE.nodes[id]?.age ?? 0));
    b = { name: 'node list', level: capOf(world), world, nodes: ids as NodeId[], items: [] };
  }
  if (!b) {
    const model = join(import.meta.dir, '../src/mastery/model.ts');
    if (existsSync(model)) {
      const mod = (await import(model)) as { decode?: (s: string) => { ok: boolean; build?: { level: number; worldAge: number; nodes: readonly NodeId[]; items?: readonly (ItemId | null)[] } } };
      const d = mod.decode?.(text);
      if (d?.ok && d.build) b = { name: 'code', level: d.build.level, world: d.build.worldAge, nodes: [...d.build.nodes], items: (d.build.items ?? []).filter((x): x is ItemId => !!x) };
    }
  }
  if (!b) throw new Error(`"${text}" is not a preset id (${PRESET_BUILDS.map((p) => p.id).join(', ')}), a node list or a machine code`);
  if (opt('--level')) b.level = Number(opt('--level'));
  if (opt('--world')) b.world = Number(opt('--world'));
  if (opt('--items')) b.items = opt('--items')!.split(',') as ItemId[];
  return b;
}

// ------------------------------------------------------------------ build / walk

interface WalkResult { spikes: string[]; losses: string[]; largest: number }
/** Level by level along the build's buying order: at level L the machine owns what fit() allows (points and the age). */
function walkBuild(b: Build & { name: string }, opts: { walk: boolean; extra: number; quiet?: boolean }): WalkResult {
  const ageAt = (L: number): number => { if (!opts.walk) return b.world; for (let w = 0; w <= b.world; w++) if (capOf(w) >= L) return w; return b.world; };
  const W = [7, 34, 5, 9, 8, 8, 8, 7, 6];
  if (!opts.quiet) {
    console.log(`build ${b.name}: level ${b.level}, ${MASTERY_RULES.worldAges[b.world]?.name}${b.items.length ? ', items ' + b.items.join(' ') : ''}${opts.walk ? ' (walk: each level in the age it is first reachable in)' : ''}`);
    console.log(row(['lvl', 'bought', 'left', 'gold', 'w reg', 'w boss', 'w/kg', 'jump', 'flag'], W));
  }
  const res: WalkResult = { spikes: [], losses: [], largest: 1 };
  let prev = 0, prevNodes: string[] = [], prevAge = -1;
  for (let L = 1; L <= b.level + opts.extra; L++) {
    const w = ageAt(L);
    const nodes = [...fit({ level: L, worldAge: w, nodes: b.nodes }).build.nodes];
    const items = b.items.slice(0, Math.max(0, slotsAt(L)));
    const bl: Build = { level: L, world: w, nodes, items };
    const v = worth(bl);
    const wv = mean(v);
    if (w !== prevAge) { if (!opts.quiet && prevAge >= 0) console.log(`  -- ${MASTERY_RULES.worldAges[w].name}: new waves, new unit --`); prev = 0; prevAge = w; }
    const bought = nodes.filter((n) => !prevNodes.includes(n)).map(nodeName);
    const jump = prev > 0 ? wv / prev : NaN;
    let flag = L > capOf(b.world) ? 'od' : L > b.level ? 'extra' : '';
    if (prev > 0.01 && jump > 1.5) { flag = 'JUMP'; res.spikes.push(`${L} ${bought.join('+') || 'level'} x${jump.toFixed(2)}`); }
    if (prev > 0 && jump < 0.995) { flag = 'LOSS'; res.losses.push(`${L} ${bought.join('+') || 'level'} x${jump.toFixed(2)}`); }
    if (prev > 0.01 && jump > res.largest) res.largest = jump;
    if (v.hpScaled) flag += ' HP%';
    if (!opts.quiet) console.log(row([L, bought.join(', ').slice(0, 34) || (L > capOf(w) ? '(overdrive)' : '(bank)'), v.left, gfmt(v.machineGold), f2(v.reg), f2(v.boss), f2(1000 * wv / Math.max(1, v.machineGold)), Number.isNaN(jump) ? '-' : 'x' + jump.toFixed(2), flag], W) + (v.err ? '  ! ' + v.err : ''));
    prev = wv; prevNodes = nodes;
  }
  if (!opts.quiet) {
    console.log(`worth 1.00 = the age's reference machine (a weapon lane alone at the cap, spine to the top grade, no tiers); w/kg = worth per 1000 gold put into the machine; JUMP > x1.5, LOSS < x1.00`);
    console.log(`jumps: ${res.spikes.join('; ') || 'none'}`);
    console.log(`losses: ${res.losses.join('; ') || 'none'}`);
  }
  return res;
}
const slotsAt = (L: number): number => ITEM_RULES.slotsAtLevel.filter((l) => L >= l).length;

// ------------------------------------------------------------------ presets

function cmdPresets(): void {
  const W = [16, 4, 5, 6, 9, 8, 8, 8, 8, 6, 6];
  console.log(row(['preset', 'age', 'lvl', 'lanes', 'gold', 'w reg', 'w boss', 'w/kg', 'gold/w', 'left', 'syn'], W));
  for (const p of PRESET_BUILDS) {
    const b: Build = { level: p.level, world: p.worldAge, nodes: [...p.nodes], items: [] };
    const v = worth(b);
    const lanes = p.nodes.filter((n) => /:0$/.test(n) && n.startsWith('spine:')).map((n) => laneTitle(n.split(':')[1])).join('+');
    const syn = p.nodes.filter((n) => n.startsWith('syn:'));
    const synTxt = `${syn.filter((n) => BUILT.has(n)).length}/${syn.length}`;
    console.log(row([p.id, p.worldAge, p.level, lanes, gfmt(v.machineGold), f2(v.reg), f2(v.boss), f2(1000 * mean(v) / v.machineGold), gfmt(v.goldWave), v.left, synTxt], W) + (v.err ? '  ! ' + v.err : ''));
  }
  console.log('worth: 1.00 = the age\'s reference machine; compare only inside one age. left = points not spent (Focus on one-mastery machines). syn = combination nodes built/owned.');
}

function cmdWalk(ids: string[]): void {
  const list = ids.length ? PRESET_BUILDS.filter((p) => ids.includes(p.id)) : PRESET_BUILDS;
  const W = [16, 6, 7, 8];
  const rows: string[] = [];
  for (const p of list) {
    const b = { name: p.id, level: p.level, world: p.worldAge, nodes: [...p.nodes], items: [] as ItemId[] };
    console.log('');
    const r = walkBuild(b, { walk: true, extra: 0 });
    rows.push(row([p.id, r.spikes.length, r.losses.length, 'x' + r.largest.toFixed(2)], W));
  }
  console.log('\n' + row(['preset', 'jumps', 'losses', 'largest'], W));
  for (const r of rows) console.log(r);
}

// ------------------------------------------------------------------ lanes

let ONLY: Set<string> | null = null;
let PAIR: Set<string> | null = null;
const onlyLane = (m: MasteryId): boolean => !ONLY || ONLY.has(m) || ONLY.has(laneTitle(m).toLowerCase());

/** Bare spines only, per age: regular and boss worth, their mean, and each lane against the Mortar's. */
function cmdSpines(): void {
  console.log('Each mastery alone at the age\'s level cap, spine to the top grade, no tiers (Focus on): worth on regular and boss waves.');
  const W = [9, 8, 8, 8, 8, 8];
  for (let w = 0; w < AGES(); w++) {
    const G = topGrade(w), L = capOf(w);
    console.log(`\n${MASTERY_RULES.worldAges[w].name}: level ${L}, grade ${G + 1}`);
    console.log(row(['lane', 'reg', 'boss', 'mean', 'gold/w'], W));
    for (const m of MASTERY_RULES.laneOrder) {
      if (!onlyLane(m)) continue;
      const v = worth({ level: L, world: w, nodes: spine(m, G), items: [] });
      console.log(row([laneTitle(m), f2(v.reg), f2(v.boss), f2(mean(v)), gfmt(v.goldWave)], W));
    }
  }
}

/** Tier ladders of one lane (or all): each path tier by tier on the bare spine and on top of the other two paths,
 *  at the level cap of the age (default: the last), with the step of every tier and its step per point. */
function cmdTiers(worldArg?: string): void {
  const w = worldArg !== undefined ? Number(worldArg) : AGES() - 1;
  const G = topGrade(w), L = capOf(w);
  console.log(`Tier ladders, ${MASTERY_RULES.worldAges[w].name}: level ${L}, spine to grade ${G + 1}. alone = the path on the bare spine; full = on top of the lane's other two paths. step = worth with the tier / without; /pt = step per point of its cost.`);
  const W = [34, 4, 8, 7, 7, 7, 7, 8, 7, 7, 7, 7];
  for (const m of MASTERY_RULES.laneOrder) {
    if (!onlyLane(m)) continue;
    const lane = TREE.lane[m];
    const sp = spine(m, G);
    const base = worth({ level: L, world: w, nodes: sp, items: [] });
    const allT = lane.paths.flatMap((q) => q.tiers.filter((t) => t.column <= G).map((t) => t.id as NodeId));
    const fullV = worth({ level: L, world: w, nodes: [...sp, ...allT], items: [] });
    console.log(`\n${laneTitle(m)}: spine ${f2(mean(base))} (reg ${f2(base.reg)}, boss ${f2(base.boss)}); every tier ${f2(mean(fullV))} (reg ${f2(fullV.reg)}, boss ${f2(fullV.boss)}) = x${(mean(fullV) / Math.max(1e-12, mean(base))).toFixed(1)}`);
    console.log(row(['tier', 'pts', 'alone', 'step', '/pt', 'reg', 'boss', 'full', 'step', '/pt', 'reg', 'boss'], W));
    for (let p = 0; p < lane.paths.length; p++) {
      const own = lane.paths[p].tiers.filter((t) => t.column <= G).map((t) => t.id as NodeId);
      const others = lane.paths.flatMap((q, qi) => (qi === p ? [] : q.tiers.filter((t) => t.column <= G).map((t) => t.id as NodeId)));
      let pa = base, pf = worth({ level: L, world: w, nodes: [...sp, ...others], items: [] });
      for (let k = 0; k < own.length; k++) {
        const c = nodeCostOf(own[k]);
        const a = worth({ level: L, world: w, nodes: [...sp, ...own.slice(0, k + 1)], items: [] });
        const f = worth({ level: L, world: w, nodes: [...sp, ...others, ...own.slice(0, k + 1)], items: [] });
        const sa = mean(a) / Math.max(1e-12, mean(pa)), sf = mean(f) / Math.max(1e-12, mean(pf));
        const x = (v: number): string => 'x' + v.toFixed(2);
        console.log(row([`${lane.paths[p].name} ${k + 1} ${nodeName(own[k])}`.slice(0, 34), c, f2(mean(a)), x(sa), x(Math.pow(sa, 1 / c)), x(a.reg / Math.max(1e-12, pa.reg)), x(a.boss / Math.max(1e-12, pa.boss)),
          f2(mean(f)), x(sf), x(Math.pow(sf, 1 / c)), x(f.reg / Math.max(1e-12, pf.reg)), x(f.boss / Math.max(1e-12, pf.boss))], W) + (a.err || f.err ? '  ! ' + (a.err || f.err) : '') + (a.hpScaled || f.hpScaled ? ' HP%' : ''));
        pa = a; pf = f;
      }
    }
  }
}

/** What a second mastery adds to a bare weapon: worth of the bare pair (both spines, no combination node, no tier)
 *  minus the worth of the first weapon alone at the same level WITHOUT Focus (so the difference is the second
 *  mastery and nothing else). This is how Cryo is valued: its pulse stops little health by itself, its slow gives
 *  the partner more time on every enemy. */
function cmdPartner(): void {
  console.log('What a second mastery adds to a bare weapon, per age (level cap, both spines to the top grade, no combination node, no tier):');
  console.log('added = worth(first + second) - worth(first alone, Focus switched off). Rows: the first weapon; columns: the second mastery.');
  const weapons = MASTERY_RULES.laneOrder.filter((m) => m !== 'treasury' && m !== 'rally');
  const seconds = MASTERY_RULES.laneOrder.filter((m) => m !== 'treasury');
  for (let w = 0; w < AGES(); w++) {
    const G = topGrade(w), L = capOf(w);
    const W = [9, 8, ...seconds.map(() => 8)];
    console.log(`\n${MASTERY_RULES.worldAges[w].name}: level ${L}, grade ${G + 1}`);
    console.log(row(['first', 'alone', ...seconds.map((x) => '+' + laneTitle(x))], W));
    const pairW = new Map<string, number>();
    for (const p of weapons) for (const x of seconds) if (x !== p) {
      const nodes = [...fit({ level: L, worldAge: w, nodes: [...spine(p, G), ...spine(x, G)] }).build.nodes];
      pairW.set(p + '+' + x, mean(worth({ level: L, world: w, nodes, items: [] })));
    }
    const fr = MASTERY_RULES.focus as { pctPerPoint: number } | undefined;
    const keep = fr ? fr.pctPerPoint : 0;
    const solo = new Map<MasteryId, number>();
    try {
      if (fr) fr.pctPerPoint = 0;
      KEY_TAG = 'nofocus|';
      for (const p of weapons) solo.set(p, mean(worth({ level: L, world: w, nodes: spine(p, G), items: [] })));
    } finally { if (fr) fr.pctPerPoint = keep; KEY_TAG = ''; }
    const sum = new Map<MasteryId, number[]>();
    for (const p of weapons) {
      const cells: (string | number)[] = [laneTitle(p), f2(solo.get(p)!)];
      for (const x of seconds) {
        if (x === p) { cells.push('-'); continue; }
        const add = pairW.get(p + '+' + x)! - solo.get(p)!;
        cells.push((add >= 0 ? '+' : '') + f2(add));
        if (!sum.has(x)) sum.set(x, []);
        sum.get(x)!.push(add);
      }
      console.log(row(cells, W));
    }
    console.log(row(['mean', '', ...seconds.map((x) => { const v = sum.get(x) ?? []; return '+' + f2(v.reduce((a, c) => a + c, 0) / Math.max(1, v.length)); })], W));
    console.log(row(['own', '', ...seconds.map((x) => (solo.has(x) ? f2(solo.get(x)!) : '0'))], W) + '   (the second mastery alone, no Focus)');
  }
}

function cmdLanes(): void {
  console.log('Each mastery alone at the age\'s level cap: spine to the top grade; with its best single path; with every tier open (points allowing, path by path interleaved). Unspent points feed Focus.');
  for (let w = 0; w < AGES(); w++) {
    const G = topGrade(w), L = capOf(w);
    console.log(`\n${MASTERY_RULES.worldAges[w].name}: level ${L}, grade ${G + 1}`);
    const W = [9, 7, 7, 16, 7, 7, 9, 7];
    console.log(row(['lane', 'spine', 'gold/w', 'best path', 'worth', 'x', 'all tiers', 'left'], W));
    for (const m of MASTERY_RULES.laneOrder) {
      if (!onlyLane(m)) continue;
      const base = worth({ level: L, world: w, nodes: spine(m, G), items: [] });
      let best = { name: '-', v: base };
      for (let p = 0; p < 3; p++) {
        const t = tiersOf(m, G, p);
        if (!t.length) continue;
        const v = worth({ level: L, world: w, nodes: [...spine(m, G), ...t], items: [] });
        if (mean(v) > mean(best.v)) best = { name: `${TREE.lane[m].paths[p].name} ${t.length}`, v };
      }
      const allNodes = [...fit({ level: L, worldAge: w, nodes: [...spine(m, G), ...tiersOf(m, G)] }).build.nodes];
      const all = worth({ level: L, world: w, nodes: allNodes, items: [] });
      console.log(row([laneTitle(m), f2(mean(base)), gfmt(base.goldWave), best.name, f2(mean(best.v)), mean(base) > 1e-6 ? 'x' + (mean(best.v) / mean(base)).toFixed(1) : '-', f2(mean(all)), all.left], W));
    }
  }
}

// ------------------------------------------------------------------ pairs

function pairBuild(a: MasteryId, b: MasteryId, w: number, builtOnly = true): Build {
  const G = topGrade(w);
  const nodes: NodeId[] = [];
  const sa = spine(a, G), sb = spine(b, G);
  const combos = combosOf(a, b);
  for (let g = 0; g <= G; g++) {
    nodes.push(sa[g], sb[g]);
    for (const c of combos) {
      const d = TREE.nodes[c];
      if (d && d.column === g) {
        // a rank needs the rank below: an unbuilt lower rank is bought too when a higher one is built
        const higherBuilt = combos.some((o) => (TREE.nodes[o]?.column ?? 9) >= g && BUILT.has(o));
        if (!builtOnly || BUILT.has(c) || higherBuilt) nodes.push(c);
      }
    }
  }
  return { level: capOf(w), world: w, nodes: [...fit({ level: capOf(w), worldAge: w, nodes }).build.nodes], items: [] };
}

function cmdPairs(): void {
  console.log('Every pair at the age\'s level cap: both spines to the top grade and the pair\'s BUILT combination nodes (a lower rank bought when needed), no tiers.');
  console.log('Against the two one-mastery machines at the same level and gold (spine to the top grade, the rest Focus). x best = pair / the better of the two; combos = share of the pair\'s worth from its nodes.');
  for (let w = 0; w < AGES(); w++) {
    const L = capOf(w), G = topGrade(w);
    console.log(`\n${MASTERY_RULES.worldAges[w].name}: level ${L}, grade ${G + 1}`);
    const W = [18, 6, 7, 7, 7, 7, 7, 8, 9];
    console.log(row(['pair', 'combo', 'pair', 'no cmb', 'solo a', 'solo b', 'x best', 'combos', 'gold/w'], W));
    const solo = new Map<MasteryId, number>();
    for (const m of MASTERY_RULES.laneOrder) solo.set(m, mean(worth({ level: L, world: w, nodes: spine(m, G), items: [] })));
    const lanes = MASTERY_RULES.laneOrder;
    const out: [string, number][] = [];
    for (let i = 0; i < lanes.length; i++) for (let j = i + 1; j < lanes.length; j++) {
      const a = lanes[i], b = lanes[j];
      const pb = pairBuild(a, b, w);
      const nc = pairBuild(a, b, w, false);
      const bare: Build = { ...pb, nodes: pb.nodes.filter((n) => !n.startsWith('syn:')) };
      const v = worth(pb), v0 = worth(bare);
      const owned = pb.nodes.filter((n) => n.startsWith('syn:'));
      const builtN = owned.filter((n) => BUILT.has(n)).length;
      void nc;
      const sa = solo.get(a)!, sb = solo.get(b)!, best = Math.max(sa, sb);
      const ratio = best > 0 ? mean(v) / best : Infinity;
      out.push([`${laneTitle(a)}+${laneTitle(b)}`, ratio]);
      console.log(row([`${laneTitle(a)}+${laneTitle(b)}`, `${builtN}/${owned.length}`, f2(mean(v)), f2(mean(v0)), f2(sa), f2(sb), Number.isFinite(ratio) ? 'x' + ratio.toFixed(2) : '-', mean(v) > 0 ? pct(1 - mean(v0) / mean(v)) : '-', gfmt(v.goldWave)], W));
    }
    const fin = out.filter((o) => Number.isFinite(o[1])).sort((x, y) => y[1] - x[1]);
    console.log(`  ahead: ${fin.slice(0, 3).map((o) => `${o[0]} x${o[1].toFixed(2)}`).join(', ')}; behind: ${fin.slice(-3).map((o) => `${o[0]} x${o[1].toFixed(2)}`).join(', ')}`);
  }
}

// ------------------------------------------------------------------ combos

/** Worth with and without one node in a build (the node and whatever needs it are left out). */
function withWithout(b: Build, node: NodeId): { on: Worth; off: Worth; dropped: string[] } {
  const on = worth(b);
  const keep = b.nodes.filter((n) => n !== node);
  const f = fit({ level: b.level, worldAge: b.world, nodes: keep });
  const off = worth({ ...b, nodes: [...f.build.nodes] });
  return { on, off, dropped: [...f.dropped].map(nodeName) };
}

function comboLine(label: string, b: Build, node: NodeId, W: number[]): string {
  const r = withWithout(b, node);
  const gain = mean(r.off) > 0 ? mean(r.on) / mean(r.off) - 1 : 0;
  const c = nodeCostOf(node);
  const goldGain = r.off.goldWave > 0 ? r.on.goldWave / r.off.goldWave - 1 : 0;
  const flag = gain < 0.05 && Math.abs(goldGain) < 0.05 ? 'LOW' : gain > 0.6 ? 'HIGH' : '';
  return row([label, c, f2(mean(r.off)), f2(mean(r.on)), pct(gain), pct(gain / Math.max(1, c)), pct(r.on.reg / Math.max(1e-12, r.off.reg) - 1), pct(r.on.boss / Math.max(1e-12, r.off.boss) - 1), pct(goldGain), flag], W) + (r.dropped.length ? `  (also drops ${r.dropped.join(', ')})` : '');
}

function cmdCombos(): void {
  console.log(`Every BUILT combination node (${BUILT.size} of ${SYNERGIES.length}), in the bare pair of the age its column opens in (level cap, both spines to the top grade, the ranks below owned):`);
  console.log('worth without and with it, gain, gain per point of its cost, on regular and boss waves, and gold per wave; LOW < 5% (and no gold), HIGH > 60%.');
  const W = [42, 4, 8, 8, 7, 7, 7, 7, 7, 5];
  console.log(row(['node (pair, rank)', 'pts', 'without', 'with', 'gain', '/pt', 'reg', 'boss', 'gold', 'flag'], W));
  const ids = SYNERGIES.filter((s) => BUILT.has(s.id)).sort((x, y) => x.rank - y.rank || x.id.localeCompare(y.id));
  for (const s of ids) {
    const n = TREE.nodes[s.id];
    if (!n) continue;
    if (!onlyLane(s.a) && !onlyLane(s.b)) continue; // --only <lane>: the pairs with that lane
    if (PAIR && !(PAIR.has(s.a) && PAIR.has(s.b))) continue; // --pair a,b: one pair
    const w = MASTERY_RULES.gradeAge[n.column];
    const b = pairBuild(s.a, s.b, w, false); // every rank of the pair up to this column (built or not), so the chain is legal
    const upTo: Build = { ...b, nodes: b.nodes.filter((x) => !x.startsWith('syn:') || (TREE.nodes[x]?.column ?? 9) <= n.column) };
    console.log(comboLine(`${s.name} (${laneTitle(s.a)}+${laneTitle(s.b)} ${s.rank})`, upTo, s.id as NodeId, W));
  }
  // in the presets that own them
  console.log('\nIn the presets that own them (the preset at its level; the node and what needs it left out):');
  console.log(row(['node in preset', 'pts', 'without', 'with', 'gain', '/pt', 'reg', 'boss', 'gold', 'flag'], W));
  for (const p of PRESET_BUILDS) for (const id of p.nodes) {
    if (!id.startsWith('syn:') || !BUILT.has(id) || ONLY || PAIR) continue;
    console.log(comboLine(`${nodeName(id)} in ${p.id}`, { level: p.level, world: p.worldAge, nodes: [...p.nodes], items: [] }, id, W));
  }
  const miss = synergyCoverage().missing;
  console.log(`\nnot built yet (${miss.length}): ${miss.map(nodeName).join(', ')}`);
}

// ------------------------------------------------------------------ suspects

const byName = (name: string): NodeId => {
  const n = TREE.list.find((x) => x.name.toLowerCase() === name.toLowerCase());
  if (!n) throw new Error(`no node named "${name}"`);
  return n.id as NodeId;
};
interface Suspect { node: string; a: MasteryId; b: MasteryId; age: number; tiers?: string[]; note: string }
const SUSPECTS: Suspect[] = [
  { node: 'Leaching', a: 'treasury', b: 'plague', age: 0, note: 'gold' },
  { node: 'Weigh Station', a: 'treasury', b: 'snare', age: 1, note: 'gold' },
  { node: 'Superconductor', a: 'storm', b: 'snare', age: 2, note: 'with Rime Charge (owned below it)' },
  { node: 'Superconductor', a: 'storm', b: 'snare', age: 2, tiers: ['tier:storm.fork.1', 'tier:storm.fork.2', 'tier:storm.fork.3'], note: 'with Rime Charge, on a Fork Arc' },
  { node: 'Line Barrage', a: 'bombard', b: 'marksman', age: 2, tiers: ['tier:bombard.heavy.1', 'tier:bombard.heavy.2'], note: 'with Heavy Payload' },
  { node: 'Dynamo Barrel', a: 'shooter', b: 'storm', age: 2, note: 'on a base gun' },
  { node: 'Dynamo Barrel', a: 'shooter', b: 'storm', age: 2, tiers: ['tier:shooter.hailstorm.1', 'tier:shooter.hailstorm.2', 'tier:shooter.hailstorm.3', 'tier:shooter.hailstorm.4', 'tier:shooter.hailstorm.5'], note: 'on a Hailstorm gun' },
  { node: 'Icebreaker', a: 'snare', b: 'bombard', age: 2, note: 'with Icefall / Frost Shells' },
  { node: 'Icefall', a: 'snare', b: 'bombard', age: 2, note: 'on Frost Shells' },
  { node: 'Slipstream', a: 'shooter', b: 'marksman', age: 0, note: 'Gun+Lance rank 1' },
  { node: 'Slipstream', a: 'shooter', b: 'marksman', age: 2, note: 'Gun+Lance, late' },
  { node: 'Canister Shells', a: 'shooter', b: 'bombard', age: 2, note: '' },
  // Lancet is the Chem + Lance pair: its three nodes with Catalyst (Painter 4) and Build-up (Corrosion 2)
  ...['Venom Slug', 'Vial Round', 'Outbreak Shot'].map((node): Suspect => ({ node, a: 'plague', b: 'marksman', age: 2, tiers: ['tier:marksman.painter.1', 'tier:marksman.painter.2', 'tier:marksman.painter.3', 'tier:marksman.painter.4', 'tier:plague.corrosion.1', 'tier:plague.corrosion.2'], note: 'Lancet, with Catalyst and Build-up' })),
  { node: 'Fire Order', a: 'rally', b: 'shooter', age: 2, tiers: ['tier:rally.drums.1', 'tier:rally.drums.2', 'tier:rally.drums.3'], note: 'with Sync Fire' },
  { node: 'Sync Fire', a: 'rally', b: 'marksman', age: 2, note: 'free shots on a heavy Lance' },
  { node: 'Sprung Trap', a: 'rally', b: 'snare', age: 0, note: '' },
  { node: 'Tracer Rounds', a: 'rally', b: 'shooter', age: 0, note: 'low grade' },
  { node: 'Charge Feed', a: 'shooter', b: 'storm', age: 1, note: 'on a base gun' },
  { node: 'Clean Kill', a: 'treasury', b: 'marksman', age: 2, note: 'late' },
  { node: 'Ice Rounds', a: 'shooter', b: 'snare', age: 0, note: 'swarms' },
  { node: 'Dirty Shells', a: 'plague', b: 'bombard', age: 0, note: '' },
];
function cmdSuspects(): void {
  console.log('The combinations the catalogue designers and the first implementer named, in the pair (level cap, both spines to the top grade, every combination rank up to the node, plus the tiers named):');
  const W = [44, 4, 8, 8, 7, 7, 7, 7, 7, 5];
  console.log(row(['node, context', 'pts', 'without', 'with', 'gain', '/pt', 'reg', 'boss', 'gold', 'flag'], W));
  for (const s of SUSPECTS) {
    let id: NodeId;
    try { id = byName(s.node); } catch (e) { console.log(`${s.node}: ${(e as Error).message}`); continue; }
    const n = TREE.nodes[id];
    const built = !id.startsWith('syn:') || BUILT.has(id);
    const pb = pairBuild(s.a, s.b, s.age, false);
    let nodes = pb.nodes.filter((x) => !x.startsWith('syn:') || (TREE.nodes[x]?.column ?? 9) <= (n.kind === 'synergy' ? n.column : 9));
    if (n.kind !== 'synergy' && !nodes.includes(id)) nodes.push(id);
    if (s.tiers) nodes = [...nodes, ...(s.tiers as NodeId[])];
    const b: Build = { level: capOf(s.age), world: s.age, nodes: [...fit({ level: capOf(s.age), worldAge: s.age, nodes }).build.nodes], items: [] };
    if (!b.nodes.includes(id)) { console.log(`${s.node}: not legal in this context`); continue; }
    console.log(comboLine(`${s.node}${built ? '' : ' (NOT BUILT)'}, ${s.note || laneTitle(s.a) + '+' + laneTitle(s.b)} ${MASTERY_RULES.worldAges[s.age].id}`, b, id, W));
  }
}

// ------------------------------------------------------------------ items

function cmdItems(): void {
  const w = AGES() - 1, G = topGrade(w), L = capOf(w);
  const fullLane = (m: MasteryId): Build => ({ level: L, world: w, nodes: [...fit({ level: L, worldAge: w, nodes: [...spine(m, G), ...tiersOf(m, G)] }).build.nodes], items: [] });
  const preset = (id: string): Build => { const p = PRESET_BUILDS.find((x) => x.id === id)!; return { level: p.level, world: p.worldAge, nodes: [...p.nodes], items: [] }; };
  const SUPPORTS = new Set<MasteryId>(['rally', 'treasury']);
  /** Standard specialist: the lane alone with every tier open (Command and Salvage have no weapon of their own:
   *  their pair with a whole Mortar lane instead). Standard pair: a Future preset with the mastery, else Quagmire. */
  const specFor = (m: MasteryId): { name: string; b: Build } => SUPPORTS.has(m)
    ? { name: `${laneTitle(m)}+Mortar`, b: { level: L, world: w, nodes: [...fit({ level: L, worldAge: w, nodes: [...pairBuild(m, 'bombard', w, false).nodes, ...tiersOf('bombard', G)] }).build.nodes], items: [] } }
    : { name: laneTitle(m), b: fullLane(m) };
  const pairFor = (m?: MasteryId): { name: string; b: Build } => {
    const p = PRESET_BUILDS.find((x) => x.worldAge === w && m && x.nodes.includes(`spine:${m}:0` as NodeId) && x.nodes.filter((n) => /^spine:[a-z]+:0$/.test(n)).length === 2 && x.id !== 'depot')
      ?? PRESET_BUILDS.find((x) => x.id === 'quagmire')!;
    return { name: p.id, b: preset(p.id) };
  };
  /** The machine's own price of a tree point: the geometric mean gain per point over everything it bought beyond
   *  its bare spines (the same level, so the bare machine has those points as Focus if it runs one mastery). */
  const rateCache = new Map<string, number>();
  const pointRate = (b: Build): number => {
    const k = bkey(b);
    if (!rateCache.has(k)) {
      const bare = b.nodes.filter((n) => n.startsWith('spine:'));
      const extra = b.nodes.filter((n) => !n.startsWith('spine:')).reduce((a, n) => a + nodeCostOf(n), 0);
      const ratio = mean(worth(b)) / Math.max(1e-12, mean(worth({ ...b, nodes: bare })));
      rateCache.set(k, extra > 0 && ratio > 0 ? Math.pow(ratio, 1 / extra) - 1 : 0);
    }
    return rateCache.get(k)!;
  };
  const focusRate = (MASTERY_RULES.focus?.pctPerPoint ?? 2) / 100;
  console.log('Each item on a standard specialist (the lane alone, every tier open, Future, level 60; the Gun for items of no mastery; Command and Salvage with a whole Mortar lane) and on a standard pair (a Future preset with that mastery, else Quagmire).');
  console.log(`gain = worth with / without - 1; pts = the gain in tree points at that machine's own rate (its tiers and combinations, geometric mean per point); at the Focus rate (${(100 * focusRate).toFixed(0)}% a point) the gain is gain/${(100 * focusRate).toFixed(0)}% points. BIG > 3 points, NIL < 2% and no gold.`);
  const W = [18, 14, 7, 7, 6, 5, 6, 13, 7, 7, 6, 5, 6];
  console.log(row(['item', 'specialist', 'gain', 'gold', 'rate', 'pts', 'flag', 'pair', 'gain', 'gold', 'rate', 'pts', 'flag'], W));
  for (const it of ITEMS) {
    if (it.kind !== 'fit') { console.log(row([it.id, '(use item: not a machine effect)'], [18, 40])); continue; }
    const m = (it.mastery ?? 'shooter') as MasteryId;
    const cells: (string | number)[] = [it.id];
    for (const ctx of [specFor(m), pairFor(it.mastery as MasteryId | undefined)]) {
      const off = worth(ctx.b), on = worth({ ...ctx.b, items: [it.id as ItemId] });
      const gain = mean(on) / Math.max(1e-12, mean(off)) - 1;
      const gold = off.goldWave > 0 ? on.goldWave / off.goldWave - 1 : 0;
      const r = pointRate(ctx.b);
      const pts = r > 0 && gain > -0.99 ? Math.log(1 + gain) / Math.log(1 + r) : 0;
      const flag = pts > 3 ? 'BIG' : gain < 0.02 && Math.abs(gold) < 0.02 ? 'NIL' : '';
      cells.push(ctx.name, pct(gain), pct(gold), pct(r), pts.toFixed(1), flag + (on.hpScaled || off.hpScaled ? ' HP%' : ''));
    }
    console.log(row(cells, W));
  }
}

// ------------------------------------------------------------------ CLI

function usage(): void {
  console.log(`Mastery model (real machines on the lane harness; see the header of this file).

  bun scripts/mastery-model.ts build <preset id | node ids | AOM1 code> [--level L] [--world W] [--items a,b] [--walk] [--extra N]
  bun scripts/mastery-model.ts walk [preset ...]    presets level by level, each level in the age it is reached in
  bun scripts/mastery-model.ts presets | lanes | pairs | combos | suspects | items | spines | tiers | partner
Options: --only lanes, --pair a,b, --base family.stat=value, --cluster N, --reg 15,35,55, --cal stopped (see the header);
--seeds N (default 1); --set key.path=value (repeatable; any MASTERY_RULES number, e.g. --set gradeStepExp=0.5
--set focus.pctPerPoint=3 --set grades.snare.slow=[0.3,0.35,0.4,0.45,0.5,0.55] --set cost.synergy=[1,1,2]).`);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (!args.length || args.includes('--help') || args.includes('-h')) { usage(); return; }
  const opt = (n: string): string | undefined => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
  SEEDS = Number(opt('--seeds') ?? 1);
  const sets = args.flatMap((a, i) => (a === '--set' ? [args[i + 1]] : []));
  if (sets.length) { applySets(sets); console.log(`design numbers changed for this run: ${sets.join(' ')}`); }
  const bases = args.flatMap((a, i) => (a === '--base' ? [args[i + 1]] : []));
  if (bases.length) { applyBases(bases); console.log(`base stats changed for this run: ${bases.join(' ')}`); }
  const VALUED = new Set(['--seeds', '--extra', '--set', '--base', '--level', '--world', '--items', '--only', '--reg', '--cal', '--cluster', '--pair']);
  const rest = args.slice(1).filter((a, i, l) => !a.startsWith('--') && !(i > 0 && VALUED.has(l[i - 1])));
  if (opt('--only')) ONLY = new Set(opt('--only')!.toLowerCase().split(','));
  if (opt('--pair')) PAIR = new Set(opt('--pair')!.toLowerCase().split(',').map((x) => MASTERY_RULES.laneOrder.find((m) => m === x || laneTitle(m).toLowerCase() === x) ?? x));
  if (opt('--reg')) REG = opt('--reg')!.split(',').map(Number);
  if (opt('--cluster')) { CLUSTER = Number(opt('--cluster')); KEY_TAG = `cluster${CLUSTER}|`; console.log(`cluster: ${CLUSTER} plain weapon machines beside the measured one (Gun, Mortar, Lance, Arc in turn); worth is the whole cluster's`); }
  if (opt('--cal')) CAL = opt('--cal') === 'stopped' ? 'stopped' : 'dealt';
  const t0 = performance.now();
  const cmd = args[0];
  if (cmd === 'build') walkBuild(await resolveBuild(rest, opt), { walk: args.includes('--walk'), extra: Number(opt('--extra') ?? 0) });
  else if (cmd === 'walk') cmdWalk(rest);
  else if (cmd === 'presets') cmdPresets();
  else if (cmd === 'lanes') cmdLanes();
  else if (cmd === 'spines') cmdSpines();
  else if (cmd === 'partner') cmdPartner();
  else if (cmd === 'tiers') cmdTiers(opt('--world'));
  else if (cmd === 'pairs') cmdPairs();
  else if (cmd === 'combos') cmdCombos();
  else if (cmd === 'suspects') cmdSuspects();
  else if (cmd === 'items') cmdItems();
  else { usage(); return; }
  console.log(`(${((performance.now() - t0) / 1000).toFixed(1)} s, ${RUNS} lane runs, ${SEEDS} seed(s); ${PRESET_BUILDS.length} presets, ${BUILT.size}/${SYNERGIES.length} combination nodes built, ${ITEMS.length} items)`);
}

if (import.meta.main) await main();
