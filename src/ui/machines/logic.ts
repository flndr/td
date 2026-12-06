// Machine mode, the pure part: what a machine is called, which node comes next (a followed build, or the
// design's suggestion), the builds a machine can follow (presets, saved builds, a pasted code), one round of
// "Level all", and the run's machine figures. No DOM, no signals, no storage: tested in tests/ui_machines.test.ts.
// Every question of legality goes to the one tree model (src/mastery/model.ts); nothing here re-implements a rule.
import type { GameApi, Machine, TowerId } from '../../types';
import type { NodeId, PresetBuild } from '../../mastery/contract';
import { MASTERY_RULES, PRESET_BUILDS } from '../../mastery/data/rules';
import {
  TREE, buyable, canonicalOrder, cost, decode, encode, lanesOf, machineName as modelMachineName, nextNode, numeral, pairOf, pointsSpent, unlocked,
  type TreeNode,
} from '../../mastery/model';

// ---------- names ----------

/** Lane title of a mastery ("Gun" for shooter). */
export const laneTitle = (m: TowerId): string => TREE.lane[m]?.title ?? m;
export const laneColour = (m: TowerId): string => TREE.lane[m]?.colour ?? '#e8ecff';
/** Frame name of a mastery age (0 Industrial .. 2 Future): "Steam frame". */
export const frameName = (age: number): string => MASTERY_RULES.worldAges[Math.max(0, Math.min(MASTERY_RULES.worldAges.length - 1, age))]?.frame ?? 'Frame';
export const masteryAgeName = (age: number): string =>
  (MASTERY_RULES.worldAges[Math.max(0, Math.min(MASTERY_RULES.worldAges.length - 1, age))]?.name ?? '').replace(/ Age$/, '');

/** A machine's lanes, strongest first (points in the lane; install order breaks ties). */
export function lanesByPoints(m: Pick<Machine, 'level' | 'worldAge' | 'nodes' | 'modules'>): { mastery: TowerId; points: number; grade: number }[] {
  const ps = pointsSpent(m);
  return m.modules
    .map((t, i) => ({ mastery: t.type, points: ps.lanes[t.type] ?? 0, grade: t.grade ?? 0, i }))
    .sort((a, b) => b.points - a.points || a.i - b.i)
    .map(({ mastery, points, grade }) => ({ mastery, points, grade }));
}

/** What a machine running both masteries is called: the pair's name from the design's catalogue (it fills up),
 *  else the two lane names. One naming for the whole game: the tree model's. */
export function pairName(x: TowerId, y: TowerId): string {
  return pairOf(x, y)?.name ?? `${laneTitle(x)} + ${laneTitle(y)}`;
}
/** One sentence about the pair, '' while the catalogue has none. */
export function pairLine(x: TowerId, y: TowerId): string {
  return pairOf(x, y)?.line ?? '';
}

/** The machine's name (owner's ruling): its pair's name once it runs two masteries, its lane's name with one,
 *  "Machine" when it runs none (the tree model's machineName, so panel, page and board agree). */
export function machineName(m: Pick<Machine, 'level' | 'worldAge' | 'nodes'>): string {
  return modelMachineName(m);
}
/** The combination nodes a machine owns, in buying order. */
export function ownedCombos(m: Pick<Machine, 'nodes'>): { id: NodeId; name: string; line: string }[] {
  const out: { id: NodeId; name: string; line: string }[] = [];
  for (const id of m.nodes) {
    const n = TREE.nodes[id];
    if (n && n.kind === 'synergy') out.push({ id, name: n.name, line: n.line });
  }
  return out;
}

/** What it runs, in one line: "Gun III · Command II" (strongest first); "Nothing installed yet" when bare. */
export function runsLine(m: Pick<Machine, 'level' | 'worldAge' | 'nodes' | 'modules'>): string {
  const l = lanesByPoints(m);
  if (!l.length) return 'Nothing installed yet';
  return l.map((x) => `${laneTitle(x.mastery)} ${numeral(x.grade)}`).join(' · ');
}

/** How a node is called on a button: a core node by its part name ("Belt Feed"), others by their own. */
export function nodeName(id: NodeId): string { return TREE.nodes[id]?.name ?? id; }
/** "Gun II", "Gun · Volley", "Gun + Arc": where a node sits. */
export function nodePlace(id: NodeId): string {
  const n = TREE.nodes[id];
  if (!n) return '';
  if (n.kind === 'core') return `${laneTitle(n.lane)} ${numeral(n.grade)}`;
  if (n.kind === 'synergy') return `${laneTitle(n.lane)} + ${laneTitle(n.laneB)}`;
  const path = TREE.lane[n.lane]?.paths[n.path];
  return `${laneTitle(n.lane)} · ${path?.name ?? ''} ${numeral(n.tier - 1)}`;
}

// ---------- builds a machine can follow ----------

/** A build order a machine can follow, from wherever it came. `ref` is what the save stores as the default
 *  ('preset:<id>', 'saved:<id>'); a pasted or copied build has none. */
export interface Plan { ref: string; name: string; nodes: readonly NodeId[]; story?: string }

export const presetRef = (id: string): string => `preset:${id}`;
export const savedRef = (id: string): string => `saved:${id}`;

/** Keeps the known nodes of a list, once each, in the order given. */
export function cleanNodes(nodes: readonly string[]): NodeId[] {
  const out: NodeId[] = [];
  for (const id of nodes) if (TREE.nodes[id] && !out.includes(id as NodeId)) out.push(id as NodeId);
  return out;
}

export function presetPlans(presets: readonly PresetBuild[] = PRESET_BUILDS): Plan[] {
  return presets.map((p) => ({ ref: presetRef(p.id), name: p.name, nodes: p.nodes, story: p.story }));
}
export function savedPlans(builds: readonly { id: string; name: string; nodes: readonly string[] }[]): Plan[] {
  return builds.map((b) => ({ ref: savedRef(b.id), name: b.name, nodes: cleanNodes(b.nodes) })).filter((p) => p.nodes.length > 0);
}
/** The plan a default-build reference names, or null ('none', unknown, deleted). */
export function resolvePlan(ref: string, builds: readonly { id: string; name: string; nodes: readonly string[] }[]): Plan | null {
  if (!ref || ref === 'none') return null;
  return [...presetPlans(), ...savedPlans(builds)].find((p) => p.ref === ref) ?? null;
}
/** A pasted code (or any text holding one) as a plan: its nodes in the tree's fixed order, which is a legal
 *  buying order; following is forgiving (nextNode takes the first that can be bought). */
export function planFromCode(text: string, name = 'Pasted build'): { ok: true; plan: Plan } | { ok: false; error: string } {
  const d = decode(text);
  if (!d.ok) return { ok: false, error: d.error };
  // the code carries a level and an age; a build to FOLLOW wants every node it names, whatever fits today
  const want = allNodesOfCode(text);
  const nodes = want.length ? want : [...d.build.nodes];
  if (!nodes.length) return { ok: false, error: 'This code is an empty machine: there is nothing to follow.' };
  return { ok: true, plan: { ref: '', name, nodes } };
}
/** Every node a code names, read at the last age and the point cap (so nothing is dropped for today's age). */
function allNodesOfCode(text: string): NodeId[] {
  const m = /AOM1\.\d{1,4}\.[a-z]+((?:\.[a-z0-9_]+)*)/i.exec(text);
  if (!m) return [];
  const last = MASTERY_RULES.worldAges[MASTERY_RULES.worldAges.length - 1].id;
  const d = decode(`AOM1.${MASTERY_RULES.pointCap}.${last}${m[1]}`);
  return d.ok ? [...d.build.nodes] : [];
}
/** The code of what a machine owns (for copying). */
export function codeOf(m: Pick<Machine, 'level' | 'worldAge' | 'nodes'>): string { return encode(m); }
/** A machine's own nodes as a plan another machine can follow (its buying order). */
export function planOfMachine(m: Pick<Machine, 'level' | 'worldAge' | 'nodes' | 'modules'>, name: string): Plan {
  return { ref: '', name, nodes: [...m.nodes] };
}
/** Lanes a plan installs, in the order it installs them. */
export function planLanes(nodes: readonly NodeId[]): TowerId[] {
  const out: TowerId[] = [];
  for (const id of nodes) {
    const n = TREE.nodes[id];
    if (n && n.kind === 'core' && n.install && !out.includes(n.lane)) out.push(n.lane);
  }
  return out;
}
/** Points a plan costs in all (installs at the price of the order they come in). */
export function planCost(nodes: readonly NodeId[]): number {
  return pointsSpent({ level: 0, worldAge: 0, nodes }).total;
}

// ---------- the next node ----------

export interface NextStep {
  node: NodeId;
  /** Points it costs this machine. */
  cost: number;
  /** 'buy': it can be bought now. 'saving': everything but the points is there. */
  state: 'buy' | 'saving';
  /** 'plan': the followed build's next node. 'suggest': the design's recommendation (MASTERY.md 7.1). */
  kind: 'plan' | 'suggest';
  /** Why it is suggested, one short line ('' for a plan). */
  reason: string;
}

type BuildLike = Pick<Machine, 'level' | 'worldAge' | 'nodes' | 'modules' | 'pointsLeft' | 'main'>;

/** The followed build's next node: the first it can buy now, else the first it is saving up for. Null when the
 *  build is finished or nothing of it is open in this age. */
export function planStep(plan: readonly NodeId[], m: BuildLike): NextStep | null {
  const now = nextNode(plan, m);
  if (now) return { node: now, cost: cost(m, now), state: 'buy', kind: 'plan', reason: '' };
  const later = nextNode(plan, m, true);
  if (later) return { node: later, cost: cost(m, later), state: 'saving', kind: 'plan', reason: '' };
  return null;
}
/** Nodes of a plan the machine does not own yet. */
export function planLeft(plan: readonly NodeId[], m: Pick<Machine, 'nodes'>): number {
  let n = 0;
  for (const id of plan) if (TREE.nodes[id] && !m.nodes.includes(id)) n++;
  return n;
}

/** The recommended next node of a machine that follows no build (MASTERY.md 7.1): (1) the next core grade of
 *  its main lane if that column is open; (2) else the next tier of the path it has the most tiers in; (3) else
 *  a synergy whose two core nodes it owns; (4) else the cheapest node it can reach in its main lane. A node the
 *  machine cannot pay yet is still named ('saving'). Null for a machine without a mastery, or with nothing left. */
export function suggestStep(m: BuildLike): NextStep | null {
  const main = m.main?.type;
  if (!main) return null;
  const lane = TREE.lane[main];
  const step = (n: TreeNode, reason: string): NextStep => {
    const c = cost(m, n.id);
    return { node: n.id, cost: c, state: c <= m.pointsLeft ? 'buy' : 'saving', kind: 'suggest', reason };
  };
  const open = (n: TreeNode): boolean => !m.nodes.includes(n.id) && unlocked(m, n.id);
  // (1) the next core grade of the main lane
  const core = lane.core.find((c) => !m.nodes.includes(c.id));
  if (core && open(core)) return step(core, `Next grade of its main lane, ${lane.title}`);
  // (2) the next tier of the path it has the most tiers in (the first path when it has none)
  const paths = lane.paths.map((p) => ({ p, owned: p.tiers.filter((t) => m.nodes.includes(t.id)).length })).sort((a, b) => b.owned - a.owned);
  for (const { p, owned } of paths) {
    const t = p.tiers[owned];
    if (t && open(t)) return step(t, owned ? `Next on its ${p.name} path` : `Opens the ${p.name} path`);
  }
  // (3) a synergy whose core nodes it owns
  const syn = TREE.synergies.find((s) => open(s));
  if (syn) return step(syn, `Couples ${laneTitle(syn.lane)} and ${laneTitle(syn.laneB)}`);
  // (4) the cheapest node it can reach in any lane it runs
  let best: TreeNode | null = null;
  for (const t of m.modules) {
    const l = TREE.lane[t.type];
    for (const n of [...l.core, ...l.paths.flatMap((p) => p.tiers)]) if (open(n) && (!best || cost(m, n.id) < cost(m, best.id))) best = n;
  }
  if (best) return step(best, `Cheapest open node in ${laneTitle(best.lane)}`);
  // nothing open in the lanes it runs: a second mastery is the player's decision (the tree), never a suggestion
  return null;
}

/** The first-run default for new machines: the design's STARTER build, the one preset marked `starter`. It is a
 *  full build (its level is the point cap), so a machine that follows it never runs out of nodes and "Level
 *  all" never buys bare levels. Read at run time by the mark, never by an id (the presets are the design's and
 *  change). When no preset carries the mark: the first whose level is the point cap, else the fullest there is.
 *  Null when the design has none. */
export function starterPreset(presets: readonly PresetBuild[] = PRESET_BUILDS, pointCap: number = MASTERY_RULES.pointCap): PresetBuild | null {
  const usable = presets.filter((p) => p.nodes.length > 0);
  let fullest: PresetBuild | null = null;
  for (const p of usable) if (!fullest || p.level > fullest.level) fullest = p;
  return usable.find((p) => p.starter) ?? usable.find((p) => p.level === pointCap) ?? fullest;
}

/** True when the machine has points AND something of its own to buy with them now: a node of a lane it runs,
 *  a combination node of its pair, or its first mastery. Points that can buy nothing of these are spare points
 *  (on a one-mastery machine they are its Focus), not a call to action. */
export function canSpend(m: Pick<Machine, 'level' | 'worldAge' | 'nodes' | 'pointsLeft'>): boolean {
  if (m.pointsLeft <= 0) return false;
  const run = lanesOf(m);
  for (const n of TREE.list) {
    if (m.nodes.includes(n.id)) continue;
    const own = run.length === 0 ? n.kind === 'core' && n.install
      : n.kind === 'synergy' ? run.includes(n.lane) && run.includes(n.laneB) : run.includes(n.lane);
    if (own && buyable(m, n.id)) return true;
  }
  return false;
}

// ---------- buying along a build ----------

/** The calls of the game the helpers below use (a Game satisfies it; tests pass a real one). */
export type MachineGame = Pick<GameApi, 'gold'> & Required<Pick<GameApi, 'buyNode' | 'buyLevel' | 'levelQuote'>>;

/** Buys the plan's nodes for as long as the machine can pay for the next one. Returns the nodes bought. */
export function spendAlong(game: Pick<MachineGame, 'buyNode'>, m: Machine, plan: readonly NodeId[], max = 64): NodeId[] {
  const out: NodeId[] = [];
  for (let i = 0; i < max; i++) {
    const id = nextNode(plan, m);
    if (!id || !buyable(m, id) || !game.buyNode(m, id)) break;
    out.push(id);
  }
  return out;
}

export interface RoundPlan {
  /** Machines that would buy a level this round, cheapest first, and what each pays. */
  buys: { m: Machine; cost: number }[];
  cost: number;
  /** Machines on the board the round looks at. */
  machines: number;
}
/** One round of "Level all" as it would go with the gold at hand: every machine buys ONE level, cheapest
 *  first, until the gold runs out (MASTERY.md 7.1). */
export function planRound(game: Pick<MachineGame, 'gold' | 'levelQuote'>, machines: readonly Machine[]): RoundPlan {
  const list = machines.filter((m) => !m.legacy).map((m) => ({ m, cost: game.levelQuote(m, 0).cost })).sort((a, b) => a.cost - b.cost || a.m.id - b.m.id);
  const buys: RoundPlan['buys'] = [];
  let left = Math.floor(game.gold), total = 0;
  for (const x of list) {
    if (x.cost <= 0 || x.cost > left) continue;
    left -= x.cost; total += x.cost;
    buys.push(x);
  }
  return { buys, cost: total, machines: list.length };
}
export interface RoundResult { levels: number; nodes: number; gold: number; machines: number }
/** Plays one round of "Level all": the levels of planRound, then every machine that follows a build spends its
 *  points along it. `planOf` gives a machine's followed build (null = none: it only gets the level). */
export function levelRound(game: MachineGame, machines: readonly Machine[], planOf: (m: Machine) => readonly NodeId[] | null): RoundResult {
  const round = planRound(game, machines);
  let levels = 0, nodes = 0, gold = 0;
  for (const { m } of round.buys) {
    const before = game.gold;
    const n = game.buyLevel(m, 1);
    if (n > 0) { levels += n; gold += before - game.gold; }
  }
  for (const m of machines) {
    if (m.legacy) continue;
    const plan = planOf(m);
    if (plan) nodes += spendAlong(game, m, plan).length;
  }
  return { levels, nodes, gold, machines: round.buys.length };
}

// ---------- the run's machine figures (run record, game-over card) ----------

export interface RunMachines {
  /** Machines placed in the run (sold ones count). */
  built: number;
  /** Highest machine level reached. */
  topLevel: number;
  /** How often each mastery was a machine's main lane when the figures were taken (seen at least once). */
  lanes: Partial<Record<TowerId, number>>;
}
export const emptyRunMachines = (): RunMachines => ({ built: 0, topLevel: 0, lanes: {} });

/** Folds the board as it is into the run's figures: the top level only rises, and a lane counts by the most
 *  machines that had it as their main lane at one time. */
export function noteBoard(r: RunMachines, machines: readonly Machine[]): RunMachines {
  const now: Partial<Record<TowerId, number>> = {};
  let top = r.topLevel;
  for (const m of machines) {
    if (m.legacy) continue;
    if (m.level > top) top = m.level;
    const main = m.main?.type;
    if (main) now[main] = (now[main] ?? 0) + 1;
  }
  const lanes = { ...r.lanes };
  for (const k of Object.keys(now) as TowerId[]) lanes[k] = Math.max(lanes[k] ?? 0, now[k] ?? 0);
  return { built: r.built, topLevel: top, lanes };
}
/** The main lanes used, most used first (ties in lane order). */
export function mainLanes(r: RunMachines): TowerId[] {
  const order = MASTERY_RULES.laneOrder;
  return (Object.keys(r.lanes) as TowerId[]).filter((k) => (r.lanes[k] ?? 0) > 0)
    .sort((a, b) => (r.lanes[b] ?? 0) - (r.lanes[a] ?? 0) || order.indexOf(a) - order.indexOf(b));
}
/** RunMachines from untrusted storage. */
export function readRunMachines(v: unknown): RunMachines {
  const out = emptyRunMachines();
  if (!v || typeof v !== 'object') return out;
  const o = v as Record<string, unknown>;
  const int = (x: unknown): number => (typeof x === 'number' && isFinite(x) && x > 0 ? Math.floor(x) : 0);
  out.built = int(o.built);
  out.topLevel = int(o.topLevel);
  if (o.lanes && typeof o.lanes === 'object') {
    for (const k of MASTERY_RULES.laneOrder) { const n = int((o.lanes as Record<string, unknown>)[k]); if (n) out.lanes[k] = n; }
  }
  return out;
}

/** The same nodes in a legal buying order (a saved build keeps its own order; this is for display only). */
export const inTreeOrder = (nodes: readonly NodeId[]): NodeId[] => canonicalOrder(nodes);
