// Machine bots: they play the machine game (one tower, a mastery tree; the mastery clock) headless and only
// through the game's own calls: machineQuote / buildMachine, levelQuote / buyLevel, buyNode along a build
// (the model's nextNode with the design's PRESET_BUILDS, as the "Level all" button does it), itemChoices /
// takeItem / fitItem / useItem, callWave. Used to balance a first run (concept/docs/MACHINE_BALANCE.md) and by
// tests/machine_balance.test.ts.
//
//   bun run scripts/mbots.ts [bot ...] [--seeds N] [--waves N] [--rows] [--json FILE] [--par N]
//
// Bots: idle, passive, casual, careful, greedy (default: all five), and variants for questions:
//   casual-stuck      the default build as the game ships it today: it ends after 12 points and "Level all" then
//                     buys bare levels
//   casual:<build>    casual with another default build for every machine, e.g. casual:dynamo
//   careful:<builds>  careful with its own build rotation, e.g. careful:dynamo,whiteout
//   greedy:<build>    greedy on another build, e.g. greedy:thousand-rounds
// Seeds are fixed: seed i is i * 1000 + 7 (1007, 2007, ...), the same list scripts/sim.ts uses.
import { Game } from '../src/game';
import { TOWERS, mulberry32 } from '../src/config';
import { CLOCK_MASTERY } from '../src/data/ages';
import { PRESET_BUILDS } from '../src/mastery/data/rules';
import { ITEMS } from '../src/mastery/data/items';
import { TREE, lanesOf } from '../src/mastery/model';
import type { ItemDef, ItemId, NodeId } from '../src/mastery/contract';
import type { Enemy, FxSink, Machine, MetaLevels, TowerId } from '../src/types';
import { levelRound, spendAlong, starterPreset } from '../src/ui/machines/logic';
import { EARLY, spots } from './bots';

// =====================================================================================
// What the bots know
// =====================================================================================

/** The builds the tables of MACHINE_BALANCE.md were made with. Chem (Quagmire, Permafrost) and Salvage's
 *  Ordnance path (The Depot) were left out while the masteries pass rebalanced them; since it landed they can be
 *  used again (careful:quagmire,permafrost, casual:quagmire, greedy:quagmire). */
export const SAFE_BUILDS: readonly string[] = ['switchboard', 'dynamo', 'whiteout', 'four-short', 'thousand-rounds', 'deadline', 'signal-gun'];
const PRESET = new Map(PRESET_BUILDS.map((p) => [p.id, p]));
export function planOf(id: string): readonly NodeId[] {
  const p = PRESET.get(id);
  if (!p) throw new Error(`no preset build "${id}" (have: ${[...PRESET.keys()].join(', ')})`);
  return p.nodes;
}
/** The build a new player's machines follow: the design's smallest example (the game's first default). */
export const STARTER: string = starterPreset()?.id ?? 'signal-gun';
/** The starter build, going on into the full build of the same pair once its own nodes are bought (following is
 *  forgiving: nextNode takes the first node of the list that can be bought). */
export const STARTER_ON: readonly NodeId[] = [...planOf(STARTER), ...planOf('switchboard')];

const ITEM = new Map<string, ItemDef>(ITEMS.map((it) => [it.id, it]));
/** Items a careful player takes first (lane items of a lane it runs come before all of them). */
const ITEM_PREF: readonly string[] = [
  'echo-chamber', 'amplifier', 'cycler', 'detonator-caps', 'cull-circuit', 'gyro', 'weak-point', 'supply-contract',
  'dividend-unit', 'scrap-scoop', 'long-lens', 'gate-plating', 'recorder',
];
/** Items that are damage for the machine that carries them (fitted to the dearest machine first). */
const DAMAGE_ITEM = new Set(['amplifier', 'cycler', 'echo-chamber', 'detonator-caps', 'cull-circuit', 'gyro', 'weak-point', 'long-lens']);

const WEAPON: Partial<Record<TowerId, boolean>> = { shooter: true, bombard: true, marksman: true, plague: true, storm: true, snare: true };
const THICK: Partial<Record<TowerId, boolean>> = { plague: true, bombard: true, storm: true };

export interface MBot {
  name: string;
  /** Called once before the run starts (it must call g.start()), then every half second of game time and
   *  whenever an item pick is waiting. */
  act(g: Game): void;
  /** Things bought so far (machines, levels): the runner reads it for the "gold has a use" figures. */
  bought: number;
}

/** What every bot keeps about its machines: the build each follows. */
class Hands {
  follow = new Map<number, readonly NodeId[]>();
  bought = 0;
  constructor(readonly g: Game) {}

  /** Places a machine that follows `plan` on the `rank`-th best free tile for its first weapon. */
  place(plan: readonly NodeId[], rank = 0): Machine | null {
    const g = this.g;
    if (!g.machineQuote().afford) return null;
    const first = TREE.nodes[plan[0]];
    const lane: TowerId = first ? first.lane : 'shooter';
    const range = TOWERS[lane].base.range > 0 ? TOWERS[lane].base.range : 2.2;
    const list = spots(g, Math.min(range, 3.2), EARLY[lane]);
    if (!list.length) return null;
    const s = list[Math.min(rank, list.length - 1)];
    const m = g.buildMachine(s.c, s.r);
    if (!m) return null;
    this.bought++;
    this.follow.set(m.id, plan);
    this.nodes(m);
    return m;
  }
  /** Spends a machine's points along its build; area weapons aim at the thickest part of the swarm. */
  nodes(m: Machine): void {
    const plan = this.follow.get(m.id);
    if (!plan) return;
    const had = m.modules.length;
    spendAlong(this.g, m, plan);
    if (m.modules.length !== had && m.main && THICK[m.main.type] && this.g.machineModes(m).includes('thickest')) this.g.setMachineMode(m, 'thickest');
  }
  /** One level for machine m and its points along the build. */
  level(m: Machine, count = 1): number {
    const n = this.g.buyLevel(m, count);
    if (n > 0) { this.bought += n; this.nodes(m); }
    return n;
  }
  /** "Level all" until the gold buys no further level: the HUD button, tapped until it refuses. */
  levelAll(): void {
    const g = this.g;
    for (let guard = 0; guard < 400; guard++) {
      const r = levelRound(g, g.machines, (m) => this.follow.get(m.id) ?? null);
      this.bought += r.levels;
      if (r.levels === 0) break;
    }
  }
  /** The machine whose next level is cheapest (ties: the oldest). */
  cheapest(): { m: Machine; cost: number } | null {
    let best: { m: Machine; cost: number } | null = null;
    for (const m of this.g.machines) {
      if (m.legacy) continue;
      const cost = this.g.levelQuote(m, 0).cost;
      if (!best || cost < best.cost) best = { m, cost };
    }
    return best;
  }

  // ---- items ----
  /** Takes every waiting pick: `pick` chooses one of the three. */
  take(pick: (ch: readonly ItemDef[]) => ItemDef): void {
    const g = this.g;
    for (let guard = 0; guard < 50 && g.itemPicks > 0; guard++) {
      const ch = g.itemChoices();
      if (!ch.length || !g.takeItem(pick(ch).id)) break;
    }
  }
  /** A careful pick: the gate first when it is low, then an item for a lane a machine runs, then by ITEM_PREF. */
  sensible = (ch: readonly ItemDef[]): ItemDef => {
    const g = this.g;
    const rank = (it: ItemDef): number => {
      if (it.id === 'gate-plating' && g.lives < g.maxLives * 0.6) return -2;
      if (it.mastery) return g.machines.some((m) => m.modules.some((t) => t.type === it.mastery) && !m.items.includes(it.id)) ? -1 : 99;
      const i = ITEM_PREF.indexOf(it.id);
      return i < 0 ? 50 : i;
    };
    return [...ch].sort((a, b) => rank(a) - rank(b))[0];
  };
  /** Naive fitting: every item of the stash into the first free slot on the board; "use" items are used. */
  fitFirst(): void {
    const g = this.g;
    for (const id of [...g.stash]) {
      if (ITEM.get(id)?.kind === 'use') { g.useItem(id); continue; }
      for (const m of g.machines) if (g.fitItem(m, id)) break;
    }
  }
  /** Sensible fitting: lane items to a machine that runs the lane, damage items to the dearest weapon machine
   *  that does not carry one yet, gold and experience items to the machine with the most kills. */
  fitWell(): void {
    const g = this.g;
    const order = [...g.stash].sort((a, b) => this.itemRank(a) - this.itemRank(b));
    for (const id of order) {
      const def = ITEM.get(id);
      if (!def) continue;
      if (def.kind === 'use') { g.useItem(id); continue; }
      const cand = g.machines.filter((m) => {
        if (m.legacy || m.items.indexOf(null) < 0 || m.items.includes(id)) return false;
        if (def.mastery) return m.modules.some((t) => t.type === def.mastery);
        if (DAMAGE_ITEM.has(id)) return m.modules.some((t) => WEAPON[t.type]);
        return true;
      });
      if (!cand.length) continue;
      const kills = (m: Machine): number => m.modules.reduce((a, t) => a + t.kills, 0);
      const worth = id === 'scrap-scoop' || id === 'recorder' ? kills : (m: Machine): number => m.spent;
      cand.sort((a, b) => worth(b) - worth(a) || a.id - b.id);
      g.fitItem(cand[0], id);
    }
  }
  private itemRank(id: ItemId): number {
    const def = ITEM.get(id);
    if (def?.mastery) return -1;
    const i = ITEM_PREF.indexOf(id);
    return i < 0 ? 50 : i;
  }
}

// =====================================================================================
// The bots
// =====================================================================================

/** Builds nothing, takes nothing: the gate alone. */
export function idleBot(): MBot {
  return { name: 'idle', bought: 0, act(g) { if (!g.started) g.start(); } };
}

/** The opening every placing bot shares: `machines` machines on good tiles (as many as the gold allows), the
 *  rest of the starting gold into levels by "Level all". */
function opening(h: Hands, plan: readonly NodeId[], machines: number, rank: (i: number) => number = () => 0): void {
  for (let i = 0; i < machines; i++) if (!h.place(plan, rank(i))) break;
  h.levelAll();
}

/** Places what the starting gold buys (two machines on the default build, the rest into levels) and never
 *  spends again. The item picks the game forces on it are taken (the first card) and left in the stash. */
export function passiveBot(): MBot {
  let h: Hands | null = null;
  const bot: MBot = {
    name: 'passive', bought: 0,
    act(g) {
      if (!h) { h = new Hands(g); opening(h, planOf(STARTER), 2); bot.bought = h.bought; g.start(); }
      h.take((ch) => ch[0]);
    },
  };
  return bot;
}

/** Spends when it thinks of it: every two to four waves it places a machine if that is cheap next to its gold,
 *  then taps "Level all" until the gold is gone. Its machines follow the default build (and the full build of
 *  the same pair after it; `stuck`: only the default build, as the game ships it). It takes a random card of
 *  every item pick at once and, when it thinks of it, fits what is in the stash to the first free slot. It never
 *  calls a wave early. Tiles: one of the six best, by its seed. */
export function casualBot(seed = 1, stuck = false, build?: string): MBot {
  const rnd = mulberry32(seed * 7919 + 31);
  const plan = build ? planOf(build) : stuck ? planOf(STARTER) : STARTER_ON;
  let h: Hands | null = null;
  let nextAt = 0;
  const bot: MBot = {
    name: stuck ? 'casual-stuck' : 'casual', bought: 0,
    act(g) {
      if (!h) {
        h = new Hands(g);
        opening(h, plan, 2, () => Math.floor(rnd() * 4));
        nextAt = 2 + Math.floor(rnd() * 3);
        g.start();
      }
      h.take((ch) => ch[Math.floor(rnd() * ch.length)]);
      if (g.wave >= nextAt && g.nextWaveIn < 4) {
        nextAt = g.wave + 2 + Math.floor(rnd() * 3);
        // a new machine when it costs less than half the gold in hand, at most one more per eight waves
        const mq = g.machineQuote();
        if (mq.afford && mq.cost <= g.gold * 0.5 && g.machines.length < 2 + g.wave / 8) h.place(plan, Math.floor(rnd() * 6));
        h.levelAll();
        h.fitFirst();
      }
      bot.bought = h.bought;
    },
  };
  return bot;
}

/** Switches for measuring (the fit in MACHINE_BALANCE.md): callEarly off = no bot calls a wave early. */
export const MBOT_OPTS = { callEarly: true };

/** How the careful and the greedy bot treat a wave that is nearly dead: they call the next one early (the call
 *  bonus), but only while the gate has lost nothing in the last three waves and nothing alive is past the
 *  first third of the lane. */
function callEarly(g: Game, s: { lives: number; hurtAt: number }): void {
  if (g.lives < s.lives) { s.hurtAt = g.wave; s.lives = g.lives; }
  if (!MBOT_OPTS.callEarly || !g.canCall || g.enemies.length >= 10 || g.wave - s.hurtAt < 3) return;
  const third = g.path.len / 3;
  for (const e of g.enemies) if (e.d > third) return;
  g.callWave();
}

/** Spends every wave (every half second, in fact): a new machine when its price is fair next to the next
 *  level (at most FAIR times the cheapest level on the board), else the cheapest level; machines follow good
 *  builds in rotation; items are taken by preference and fitted where they work. */
export function carefulBot(builds: readonly string[] = ['switchboard', 'dynamo', 'four-short', 'whiteout'], fair = 1.5): MBot {
  let h: Hands | null = null;
  let built = 0;
  const call = { lives: 0, hurtAt: -9 };
  const bot: MBot = {
    name: 'careful', bought: 0,
    act(g) {
      if (!h) { h = new Hands(g); call.lives = g.lives; }
      h.take(h.sensible);
      for (let guard = 0; guard < 200; guard++) {
        const low = h.cheapest();
        const mq = g.machineQuote();
        if (mq.ok && (!low || mq.cost <= fair * low.cost)) {
          if (mq.afford && h.place(planOf(builds[built % builds.length]))) { built++; continue; }
          if (!low) break;
        }
        if (!low || low.cost > g.gold || h.level(low.m) === 0) break;
      }
      h.fitWell();
      if (!g.started) g.start();
      callEarly(g, call);
      bot.bought = h.bought;
    },
  };
  return bot;
}

/** One machine, everything into it: every coin buys levels ("Max"), its points go along one build, the best
 *  items go into its slots. */
export function greedyBot(build = 'switchboard'): MBot {
  let h: Hands | null = null;
  let m: Machine | null = null;
  const call = { lives: 0, hurtAt: -9 };
  const bot: MBot = {
    name: 'greedy', bought: 0,
    act(g) {
      if (!h) { h = new Hands(g); call.lives = g.lives; m = h.place(planOf(build)); }
      h.take(h.sensible);
      if (m) { h.level(m, Infinity); h.nodes(m); }
      h.fitWell();
      if (!g.started) g.start();
      callEarly(g, call);
      bot.bought = h.bought;
    },
  };
  return bot;
}

export const MBOTS: Record<string, (seed: number, arg?: string) => MBot> = {
  idle: () => idleBot(),
  passive: () => passiveBot(),
  casual: (s, arg) => casualBot(s, false, arg || undefined),
  'casual-stuck': (s) => casualBot(s, true),
  careful: (_s, arg) => (arg ? carefulBot(arg.split(',')) : carefulBot()),
  greedy: (_s, arg) => greedyBot(arg || undefined),
};
export const MAIN_BOTS: readonly string[] = ['idle', 'passive', 'casual', 'careful', 'greedy'];
export function makeBot(spec: string, seed: number): MBot {
  const [name, arg] = spec.split(':');
  const mk = MBOTS[name];
  if (!mk) throw new Error(`no bot "${name}" (have: ${Object.keys(MBOTS).join(', ')})`);
  const b = mk(seed, arg);
  b.name = spec;
  return b;
}

// =====================================================================================
// The runner
// =====================================================================================

/** Who took the gate's strength: the unarmoured swarm (Mites, Runners, Swarmlings, Splitters, Menders), the
 *  armoured kinds (Brutes, Wardens), champions (every tenth wave), the age boss. */
export type Killer = 'swarm' | 'armour' | 'champion' | 'boss';
const KILLERS: readonly Killer[] = ['swarm', 'armour', 'champion', 'boss'];
function killerOf(e: Enemy): Killer {
  if (e.boss) return e.ageBoss ? 'boss' : 'champion';
  return e.type === 'brute' || e.type === 'shield' ? 'armour' : 'swarm';
}

/** The board when wave w was sent. */
export interface WaveRow {
  w: number;
  /** Game seconds (1x) when the wave was sent. */
  t: number;
  gate: number;
  gold: number;
  /** Gold earned in the run so far. */
  earned: number;
  machines: number;
  /** Machine levels, highest first. */
  levels: number[];
  /** Mastery points spent on the board. */
  nodes: number;
  /** Player level (item picks so far = level - 1), items fitted, items in the stash. */
  plevel: number; fitted: number; stash: number;
  /** Purchases (machines, levels) so far. */
  bought: number;
  /** Gate strength the enemies OF this wave took, and how far down the lane its deepest enemy came (0..1). */
  lost: number; reach: number;
  /** Enemies of this wave seen on the lane, and how many of them came past half and past three quarters of it
   *  (sampled twice a second: the pressure a board is under before anything leaks). */
  seen: number; deep: number; far: number;
}

export const CHECK_WAVES: readonly number[] = [10, 20, 30, 45, 60, 90, 120];

export interface MRun {
  bot: string; seed: number;
  /** Wave reached: the wave that was out when the gate fell (or the run was stopped at maxWave). */
  wave: number;
  over: boolean;
  /** Game seconds at 1x. */
  time: number;
  gate: number;
  rows: WaveRow[];
  /** Wave of the first leak (0 = none), and waves from there to the fall. */
  firstLeak: number; fallSpan: number;
  /** Gate strength lost in the whole run and in its last five waves, by who took it; `killer` = the largest of the last five. */
  lostBy: Record<Killer, number>; lastBy: Record<Killer, number>; killer: Killer | '-';
  /** Wave in which the first item pick arrived, a machine first ran a second mastery, the first combination node was bought (0 = never). */
  firstItem: number; firstSecond: number; firstCombo: number;
  /** Wave in which the first combination node of rank II and of rank III was bought (0 = never). */
  firstRank2: number; firstRank3: number;
  /** Levels and machines bought while waves 1 to 10 were out (the opening purchases before wave 1 not counted). */
  bought10: number;
  /** Longest stretch of waves in which no enemy reached the second half of the lane, from wave `quietFrom` (T3). */
  quiet: number; quietFrom: number;
  /** Longest stretch of waves without any purchase, and where it started (T4). */
  dry: number; dryFrom: number;
  /** Real seconds the run took to simulate. */
  secs: number;
}

const NOOP = (): void => {};

export interface RunOpts { meta?: MetaLevels; maxWave?: number; dt?: number }

export function runMachine(bot: MBot, seed: number, opts: RunOpts = {}): MRun {
  const maxWave = opts.maxWave ?? 200;
  const dt = opts.dt ?? 1 / 60;
  const t0 = performance.now();
  const lostBy = { swarm: 0, armour: 0, champion: 0, boss: 0 } as Record<Killer, number>;
  const leaks: { w: number; k: Killer; n: number }[] = [];
  const rows: WaveRow[] = [];
  let game: Game | null = null;
  let firstLeak = 0;
  const fx: FxSink = {
    tracer: NOOP, beam: NOOP, bolt: NOOP, ring: NOOP, blast: NOOP, hit: NOOP, death: NOOP, spawn: NOOP, text: NOOP, shake: NOOP,
    towerEvent: NOOP, worldAge: NOOP, ability: NOOP,
    leak(e: Enemy) {
      const g = game as Game;
      const n = e.def.lives * (e.ageBoss ? 2 : 1);
      const k = killerOf(e);
      lostBy[k] += n;
      leaks.push({ w: g.wave, k, n });
      if (!firstLeak) firstLeak = g.wave;
      const row = rows[e.wave - 1];
      if (row) { row.lost += n; row.reach = 1; }
    },
  } as unknown as FxSink;
  const g = game = new Game({ seed, clock: CLOCK_MASTERY, fx, meta: opts.meta ?? {} });
  const len = g.path.len;
  let firstItem = 0, firstSecond = 0, firstCombo = 0, firstRank2 = 0, firstRank3 = 0;
  const note = (): void => {
    if (!firstItem && g.itemPicks > 0) firstItem = Math.max(1, g.wave);
    if (firstSecond && firstRank3) return;
    for (const m of g.machines) {
      if (!firstSecond && lanesOf(m).length >= 2) firstSecond = Math.max(1, g.wave);
      if (m.modules.length < 2) continue;
      for (const id of m.nodes) {
        const n = TREE.nodes[id];
        if (!n || n.kind !== 'synergy') continue;
        if (!firstCombo) firstCombo = Math.max(1, g.wave);
        if (n.rank >= 2 && !firstRank2) firstRank2 = g.wave;
        if (n.rank >= 3 && !firstRank3) firstRank3 = g.wave;
      }
    }
  };
  const row = (): void => {
    let nodes = 0, fitted = 0;
    for (const m of g.machines) { nodes += m.points - m.pointsLeft; for (const it of m.items) if (it) fitted++; }
    rows.push({
      w: g.wave, t: g.time, gate: g.lives, gold: g.gold, earned: g.stats.goldEarned, machines: g.machines.length,
      levels: g.machines.map((m) => m.level).sort((a, b) => b - a), nodes, plevel: g.level, fitted, stash: g.stash.length,
      bought: bot.bought, lost: 0, reach: 0, seen: 0, deep: 0, far: 0,
    });
  };
  // per enemy: 1 = seen, 2 = past half the lane, 3 = past three quarters
  const mark = new Map<number, number>();
  const maxTime = maxWave * 45 + 120;
  let nextAct = 0, lastWave = 0;
  bot.act(g);
  if (!g.started) g.start();
  while (!g.over && g.wave <= maxWave && g.time < maxTime) {
    if (g.wave !== lastWave) { lastWave = g.wave; if (g.wave > maxWave) break; row(); }
    if (g.time >= nextAct || g.itemPicks > 0) {
      note();
      // how deep each wave's enemies are (sampled twice a second)
      const es = g.enemies;
      for (let i = 0; i < es.length; i++) {
        const e = es[i];
        const r = rows[e.wave - 1];
        if (!r || !e.alive) continue;
        const f = e.d / len;
        if (f > r.reach) r.reach = f;
        const was = mark.get(e.id) ?? 0, now = f > 0.75 ? 3 : f > 0.5 ? 2 : 1;
        if (now > was) {
          mark.set(e.id, now);
          if (was < 1) r.seen++;
          if (was < 2 && now >= 2) r.deep++;
          if (now === 3) r.far++;
        }
      }
      if (mark.size > 4000) for (const id of mark.keys()) { if (mark.size <= 2000) break; mark.delete(id); }
      bot.act(g);
      note();
      nextAct = g.time + 0.5;
    }
    g.takeEvents();
    g.step(dt);
  }
  const wave = Math.min(g.wave, maxWave);
  const lastBy = { swarm: 0, armour: 0, champion: 0, boss: 0 } as Record<Killer, number>;
  for (const l of leaks) if (l.w > wave - 5) lastBy[l.k] += l.n;
  let killer: Killer | '-' = '-';
  if (g.over) for (const k of KILLERS) if (killer === '-' || lastBy[k] > lastBy[killer]) killer = k;
  // the longest stretch of waves nothing of which reached the second half of the lane (the last three waves of a
  // stopped run are still walking and are left out)
  const done = g.over ? rows.length : Math.max(0, rows.length - 3);
  let quiet = 0, quietFrom = 0, dry = 0, dryFrom = 0;
  for (let i = 0, run = 0; i < done; i++) {
    run = rows[i].reach < 0.5 ? run + 1 : 0;
    if (run > quiet) { quiet = run; quietFrom = rows[i].w - run + 1; }
  }
  for (let i = 0, run = 0; i + 1 < rows.length; i++) {
    run = rows[i + 1].bought === rows[i].bought ? run + 1 : 0;
    if (run > dry) { dry = run; dryFrom = rows[i].w - run + 1; }
  }
  const at = (w: number): WaveRow | undefined => rows[w - 1];
  return {
    bot: bot.name, seed, wave, over: g.over, time: g.time, gate: g.lives, rows,
    firstLeak, fallSpan: firstLeak && g.over ? wave - firstLeak : 0, lostBy, lastBy, killer,
    firstItem, firstSecond, firstCombo, firstRank2, firstRank3,
    bought10: (at(11)?.bought ?? bot.bought) - (at(1)?.bought ?? 0),
    quiet, quietFrom, dry, dryFrom, secs: (performance.now() - t0) / 1000,
  };
}

// =====================================================================================
// Tables
// =====================================================================================

const pad = (s: string | number, n: number): string => String(s).padStart(n);
const kf = (v: number): string => (v >= 1e9 ? (v / 1e9).toFixed(1) + 'B' : v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e4 ? (v / 1e3).toFixed(0) + 'K' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : v.toFixed(0));
const mmss = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Levels as "3x20 2x14 7": machines by level, highest first. */
export function levelText(levels: readonly number[]): string {
  const out: string[] = [];
  for (let i = 0; i < levels.length;) {
    let j = i;
    while (j < levels.length && levels[j] === levels[i]) j++;
    out.push(j - i > 1 ? `${j - i}x${levels[i]}` : String(levels[i]));
    i = j;
  }
  return out.join(' ') || '-';
}

export const HEAD = 'bot              seed wave  time  1stLeak span killer    (last 5 waves: swarm/armour/champ/boss)  item 2nd combo  II III buy10 quiet dry   | gate@10 20 30 45 60 90 120 | sim s';
export function summary(r: MRun): string {
  const gates = CHECK_WAVES.map((w) => (r.rows[w - 1] ? pad(r.rows[w - 1].gate, 3) : '  .')).join(' ');
  const last = KILLERS.map((k) => r.lastBy[k]).join('/');
  return `${r.bot.padEnd(16)} ${pad(r.seed, 4)} ${pad(r.wave + (r.over ? '' : '+'), 4)} ${pad(mmss(r.time), 6)} ${pad(r.firstLeak || '-', 6)} ${pad(r.over && r.firstLeak ? r.fallSpan : '-', 4)} ${String(r.killer).padEnd(9)} ${last.padEnd(40)} `
    + `${pad(r.firstItem || '-', 4)} ${pad(r.firstSecond || '-', 3)} ${pad(r.firstCombo || '-', 5)} ${pad(r.firstRank2 || '-', 3)} ${pad(r.firstRank3 || '-', 3)} ${pad(r.bought10, 5)} ${pad(r.quiet ? `${r.quiet}@${r.quietFrom}` : '0', 5)} ${pad(r.dry ? `${r.dry}@${r.dryFrom}` : '0', 5)} | ${gates} | ${r.secs.toFixed(1)}`;
}
/** The board at the checkpoint waves: gate, gold in hand, gold earned, machines and their levels, points spent, items. */
export function checkpoints(r: MRun, waves: readonly number[] = CHECK_WAVES): string[] {
  const out: string[] = [];
  for (const w of waves) {
    const x = r.rows[w - 1];
    if (!x) continue;
    out.push(`    wave ${pad(w, 3)}  t ${pad(mmss(x.t), 6)}  gate ${pad(x.gate, 3)}  gold ${pad(kf(x.gold), 6)}  earned ${pad(kf(x.earned), 6)}  machines ${pad(x.machines, 2)}  levels ${levelText(x.levels).padEnd(24)} points ${pad(x.nodes, 3)}  items ${x.fitted}+${x.stash}  you ${x.plevel}`);
  }
  return out;
}
/** Gate strength and gold over time: one line per wave. */
export function waveRows(r: MRun): string[] {
  return r.rows.map((x, i) => {
    const nx = r.rows[i + 1];
    return `    w${pad(x.w, 3)} t ${pad(mmss(x.t), 6)} gate ${pad(x.gate, 3)} gold ${pad(kf(x.gold), 6)} +${pad(nx ? kf(nx.earned - x.earned) : '?', 6)} lost ${pad(x.lost, 3)} reach ${x.reach.toFixed(2)} m ${pad(x.machines, 2)} [${levelText(x.levels)}] pts ${x.nodes} items ${x.fitted}+${x.stash} bought ${nx ? nx.bought - x.bought : '?'}`;
  });
}

export const seedOf = (i: number): number => i * 1000 + 7;

if (import.meta.main) {
  const args = process.argv.slice(2);
  const opt = (name: string, d: number): number => { const i = args.indexOf(name); return i >= 0 ? Number(args[i + 1]) : d; };
  const str = (name: string): string | null => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
  const seeds = opt('--seeds', 3);
  const maxWave = opt('--waves', 200);
  const par = opt('--par', 1);
  const one = str('--one'); // internal: "bot seed", prints one JSON line (the parallel workers)
  const names = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && args[i - 1] !== '--rows'));
  if (one) {
    const [spec, seed] = one.split('@');
    process.stdout.write(JSON.stringify(runMachine(makeBot(spec, Number(seed)), Number(seed), { maxWave })) + '\n');
  } else {
    const which = names.length ? names : [...MAIN_BOTS];
    const jobs: { spec: string; seed: number }[] = [];
    for (const spec of which) for (let s = 1; s <= seeds; s++) jobs.push({ spec, seed: seedOf(s) });
    const t0 = performance.now();
    const results: MRun[] = new Array(jobs.length);
    if (par > 1) {
      // one process per run, `par` at a time
      let next = 0;
      const worker = async (): Promise<void> => {
        while (next < jobs.length) {
          const i = next++;
          const p = Bun.spawn(['bun', import.meta.path, '--one', `${jobs[i].spec}@${jobs[i].seed}`, '--waves', String(maxWave)], { stdout: 'pipe', stderr: 'inherit' });
          const text = await new Response(p.stdout).text();
          await p.exited;
          results[i] = JSON.parse(text) as MRun;
        }
      };
      await Promise.all(Array.from({ length: par }, worker));
    } else {
      for (let i = 0; i < jobs.length; i++) results[i] = runMachine(makeBot(jobs[i].spec, jobs[i].seed), jobs[i].seed, { maxWave });
    }
    console.log(`machine bots: seeds=${seeds} maxWave=${maxWave} (mastery clock, no permanent upgrades)`);
    console.log(HEAD);
    for (const r of results) {
      console.log(summary(r));
      for (const l of checkpoints(r)) console.log(l);
      if (args.includes('--rows')) for (const l of waveRows(r)) console.log(l);
    }
    console.log('');
    for (const spec of which) {
      const rs = results.filter((r) => r.bot === spec);
      const waves = rs.map((r) => r.wave).sort((a, b) => a - b);
      console.log(`  -> ${spec.padEnd(14)} waves ${waves.join(' ')} (median ${waves[waves.length >> 1]}); time ${rs.map((r) => mmss(r.time)).join(' ')}; first leak ${rs.map((r) => r.firstLeak || '-').join(' ')}; killer ${rs.map((r) => r.killer).join(' ')}`);
    }
    console.log(`  ${jobs.length} runs in ${((performance.now() - t0) / 1000).toFixed(1)} s (sum of single runs ${results.reduce((a, r) => a + r.secs, 0).toFixed(1)} s)`);
    const json = str('--json');
    if (json) await Bun.write(json, JSON.stringify(results));
  }
}
