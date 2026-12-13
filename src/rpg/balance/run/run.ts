// runScenario: one scenario, once, with one seed and one configuration, on the game's own fight (owner: RUNNER).
// Accelerated: fixed ticks one after the other (step()), no waiting. The fight is createTestFight with the game's
// default targeting; towers are placed and built by the game's commands (./../scenario/build.ts placeBuild); a game
// is played by a POLICIES player through the player's commands only. Nothing here re-implements a rule.
//
// Browser-safe: no files, no processes (the engine hash is computed in io/ and passed in).
import { DECISION_TICKS, type PolicyFight } from '../policy/types';
import { getPolicy } from '../policy/policies';
import { attachPolicy } from '../policy/attach';
import { applyConfig, configHash, productionConfig } from '../config/apply';
import type { AppliedConfig } from '../config/types';
import type { ModifierId, TierId } from '../../contract';
import { createTestFight, loadFight } from '../../sim/fight';
import { TICK, type EnemyKind, type FightTest, type SpawnOpts } from '../../sim/contract';
import { GATE, START_GOLD } from '../../sim/rules';
import { createTelemetry } from '../../sim/telemetry';
import { collectTelemetry } from '../telemetry/collect';
import { placeBuild, pointsSpent, type Placed } from '../scenario/build';
import { boardWaypoints } from '../scenario/lanes';
import type { BalanceScenario, EnemyGroupSpec } from '../scenario/types';
import { parseScenario, scenarioHash } from '../scenario/validate';
import { canonicalJson, fightHash, stableHash } from './hash';
import { Tally, threatOfEnemy } from './tally';
import { RESULT_SCHEMA, type RunOptions, type RunOutcome, type RunResult, type TowerResult } from './types';

/** Default stop times by mode (seconds of fight time); wave and game modes stop when their waves are done. */
export const DEFAULT_TIME: Readonly<Record<BalanceScenario['mode'], number | undefined>> = {
  micro: 60, formation: 60, invest: 60, stress: 120, wave: undefined, game: undefined,
};
/** The hard cap on ticks (two hours of fight time). */
export const MAX_TICKS = 60 * 60 * 120;

/** One spawn of the hand-made schedule. */
export interface ScheduledSpawn {
  /** Seconds after the start. */
  t: number;
  group: number;
  enemy: string;
  opts: SpawnOpts;
  threat: number;
}

/** The hand-made groups as one schedule, sorted by time (ties: group order, then order within the group). */
export function expandSchedule(groups: readonly EnemyGroupSpec[], wave = 1): ScheduledSpawn[] {
  const out: ScheduledSpawn[] = [];
  groups.forEach((g, gi) => {
    const count = g.count ?? 1, every = g.every ?? 1, repeat = g.repeat ?? 1;
    const period = g.period ?? (count * every > 0 ? count * every : 1);
    const w = g.wave ?? wave;
    const slots = Math.min(count, 5);
    const threat = threatOfEnemy(g.enemy, g.tier ?? 'normal', (g.modifiers ?? []) as ModifierId[], w);
    for (let r = 0; r < repeat; r++) for (let i = 0; i < count; i++) {
      const off = g.spread !== undefined && slots > 1 ? -g.spread + (2 * g.spread * (i % slots)) / (slots - 1) : g.off ?? 0;
      const opts: SpawnOpts = { d: g.d ?? 0, off, wave: w };
      if (g.tier) opts.tier = g.tier as TierId;
      if (g.modifiers) opts.mods = g.modifiers as ModifierId[];
      if (g.hp !== undefined) opts.hp = g.hp;
      if (g.shield !== undefined) opts.shield = g.shield;
      if (g.armour !== undefined) opts.armor = g.armour;
      if (g.speed !== undefined) opts.speed = g.speed;
      if (g.noAbilities) opts.noAbilities = true;
      out.push({ t: (g.at ?? 0) + r * period + i * every, group: gi, enemy: g.enemy, opts, threat });
    }
  });
  return out.map((x, i) => ({ x, i })).sort((a, b) => a.x.t - b.x.t || a.i - b.i).map((y) => y.x);
}

/** Wall-clock fields: they differ from machine to machine, so no hash reads them. */
const WALL_CLOCK = new Set(['wallMs', 'maxTickMs', 'msPerTick']);
/** The hash of a result: everything but `hash` and `perf`, and without wall-clock fields anywhere (WALL_CLOCK). */
export function resultHash(r: Omit<RunResult, 'hash'> | RunResult): string {
  const strip = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(strip);
    if (v && typeof v === 'object') {
      const o: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) if (!WALL_CLOCK.has(k)) o[k] = strip(x);
      return o;
    }
    return v;
  };
  const { hash: _h, perf: _p, ...rest } = r as RunResult;
  return stableHash(canonicalJson(strip(rest)));
}

let PRODUCTION_HASH = '';
/** The hash of the production configuration (the game's numbers as they ship). */
export function productionHash(): string { return (PRODUCTION_HASH ||= configHash(productionConfig())); }

/** Runs one scenario on the game's fight. Validates it first (throws ScenarioError), applies the configuration and
 *  restores it afterwards whatever happens, and returns the result (plain JSON). The same scenario, configuration,
 *  seed and settings give the same result, bit for bit. */
export function runScenario(scenario: BalanceScenario, options: RunOptions = {}): RunResult {
  const s = parseScenario(scenario, scenario && typeof scenario === 'object' ? `'${String((scenario as { id?: unknown }).id)}'` : '');
  const cfg = options.config ?? null;
  if (!cfg && s.config && s.config !== 'production') {
    throw new Error(`scenario '${s.id}' names the configuration '${s.config}': load it (balance/configs/${s.config}.json) and pass it as RunOptions.config`);
  }
  let handle: AppliedConfig | null = null;
  try {
    if (cfg && cfg.set.length) handle = applyConfig(cfg);
    return runApplied(s, options, cfg ? (handle?.hash ?? configHash(cfg)) : productionHash(), cfg?.id ?? 'production');
  } finally {
    handle?.restore();
  }
}

function runApplied(s: BalanceScenario, options: RunOptions, cfgHash: string, cfgId: string): RunResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const seed = options.seed ?? s.seed ?? 1;
  const detail = options.detail ?? 'totals';
  const maxTicks = options.maxTicks ?? MAX_TICKS;
  const tm = createTelemetry(detail);
  const startGold = s.gold ?? START_GOLD;
  const fopts = { seed, startGold, difficulty: s.difficulty, defaultTargeting: true, waypoints: boardWaypoints(s.board), telemetry: tm };
  let f: FightTest = createTestFight(fopts);
  const waves = s.waves ?? null;
  if (waves && waves.from > 1) {
    if (f.setWave) {
      const r = f.setWave(waves.from);
      if (!r.ok) throw new Error(`scenario '${s.id}': starting at wave ${waves.from}: ${r.reason}`);
    } else {
      // an engine without setWave: the same fight from a save whose last wave is from - 1
      f = loadFight({ v: 1, seed, rng: seed | 0, time: 0, tick: 0, wave: waves.from - 1, started: false, gold: startGold, gate: GATE, nextId: 1,
        stats: { kills: 0, leaked: 0, goldEarned: 0, dealt: 0, dropped: 0 }, towers: [] }, fopts) as FightTest;
    }
  }
  const gold0 = f.gold;

  // the defence
  const placed: { p: Placed; index: number }[] = [];
  (s.towers ?? []).forEach((t, index) => {
    const p = placeBuild(f, { build: t.build, level: t.level, at: t.at, targeting: t.targeting, pay: t.pay, train: t.train, wave: Math.max(1, s.wave ?? waves?.from ?? 1) });
    if (t.mute?.length) {
      if (!f.mute) throw new Error(`scenario '${s.id}': towers[${index}].mute: this engine cannot mute a tower`);
      const r = f.mute(p.tower.id, t.mute);
      if (!r.ok) throw new Error(`scenario '${s.id}': towers[${index}].mute: ${r.reason}`);
    }
    placed.push({ p, index });
  });

  // the player of a game
  const toWave = waves ? waves.to : Infinity;
  const player = s.mode === 'game' ? attachPolicy(getPolicy(s.policy!, options.sequences ?? {}), limitCalls(f, toWave), { seed }) : null;

  const sched = expandSchedule(s.enemies ?? [], s.wave ?? 1);
  const tally = new Tally();
  const reader = f.subscribe();
  const stop = s.stop ?? {};
  const time = stop.time ?? DEFAULT_TIME[s.mode];
  const defeat = stop.defeat ?? true;
  const wantClear = stop.cleared ?? true;
  const waveTarget = stop.waves ?? (waves ? waves.to - waves.from + 1 : Infinity);
  const firstWave = waves?.from ?? 1;
  const every = options.everyTicks ?? 60;
  let next = 0, stoppedBy: RunOutcome['stoppedBy'] = 'ticks', held = false;
  const cleared = () => tally.wavesCleared.filter((w) => w >= firstWave && w <= toWave).length;
  const holdWaves = () => { if (!held && f.wave >= toWave) { held = true; (f as unknown as { nextWaveIn: number }).nextWaveIn = Infinity; } };

  if (waves && !player) { const r = f.callWave(); if (!r.ok) throw new Error(`scenario '${s.id}': first wave: ${r.reason}`); holdWaves(); }
  for (let k = 0; ; k++) {
    if (player && k % DECISION_TICKS === 0) { player.act(); holdWaves(); }
    const now = k * TICK + 1e-9;
    while (next < sched.length && sched[next].t <= now) {
      const x = sched[next++];
      tally.spawned(f.spawn(x.enemy as EnemyKind, x.opts), x.threat);
    }
    if (k >= maxTicks) { stoppedBy = 'ticks'; break; }
    f.step();
    tally.events(reader.drain());
    tally.scan(f.enemies);
    holdWaves();
    if (!defeat && f.gate < f.gateMax && !f.over) (f as unknown as { gate: number }).gate = f.gateMax;
    if (options.observe && (k + 1) % every === 0) options.observe(f, k + 1);
    if (f.over) { stoppedBy = 'defeat'; break; }
    if (waves && cleared() >= waveTarget) { stoppedBy = f.campaign?.won ? 'won' : 'waves'; break; }
    if (wantClear && next >= sched.length && (sched.length > 0 || waves) && f.enemies.length === 0 && (!waves || cleared() >= waveTarget)) { stoppedBy = 'cleared'; break; }
    if (time !== undefined && f.time >= time - 1e-9) { stoppedBy = 'time'; break; }
    if (!waves && s.mode === 'game' && stop.waves !== undefined && cleared() >= stop.waves) { stoppedBy = 'waves'; break; }
    if (waves && !player && waves.callEarly && f.enemies.length === 0 && f.canCall && f.wave < toWave) { f.callWave(); holdWaves(); }
  }
  reader.close();
  const tel = tm ? collectTelemetry(tm.close(f)) : null;

  // the towers at the end
  const byId = new Map(placed.map((x) => [x.p.tower.id, x]));
  const towers: TowerResult[] = f.towers.map((t) => {
    const x = byId.get(t.id);
    const pts = pointsSpent(t.build.ranks);
    const m = t.meter?.total;
    const stood = Math.max(TICK, f.time - t.born);
    return {
      id: t.id, index: x ? x.index : -1, key: x ? x.p.key.key : `${t.weapon}/policy`, weapon: t.weapon, c: t.c, r: t.r, level: t.level, targeting: t.targeting,
      dealt: t.dealt, kills: t.kills, spent: t.spent, dealtBy: { ...(t.dealtBy ?? {}) },
      bySource: { primary: m?.primary ?? 0, secondary: m?.secondary ?? 0, keystone: m?.keystone ?? 0, element: m?.element ?? 0 },
      sheetDps: t.sheet.stats.dps ?? 0, dps: t.dealt / stood,
      investment: x
        ? { ...x.p.investment, weaponPoints: pts.weapon, elementPoints: pts.element, level: t.level }
        : { gold: t.spent, price: t.spent, training: 0, trainingPaid: true, weaponPoints: pts.weapon, elementPoints: pts.element, level: t.level, pads: 1 },
    };
  });

  const alive = f.enemies.filter((e) => e.alive).length;
  const th = tel?.threat;
  const outcome: RunOutcome = {
    stoppedBy,
    cleared: !f.over && next >= sched.length && alive === 0 && (!waves || cleared() >= waveTarget),
    defeated: f.over,
    wavesSent: waves ? Math.max(0, f.wave - firstWave + 1) : f.wave,
    wavesCleared: cleared(),
    time: f.time, ticks: f.tick,
    enemies: { introduced: tally.introduced, eliminated: tally.eliminated, escaped: tally.escaped, remaining: tally.introduced - tally.eliminated - tally.escaped, offspring: tally.offspring },
    threat: th
      ? { introduced: th.introduced, eliminated: th.eliminated, escaped: th.escaped, remaining: th.remaining }
      : { introduced: tally.threatIn, eliminated: tally.threatOut, escaped: tally.threatEscaped, remaining: tally.threatIn - tally.threatOut - tally.threatEscaped },
    gate: { start: f.gateMax, end: f.gate, lost: Math.round(tally.gateLost * 10) / 10 },
    gold: { start: gold0, earned: f.stats.goldEarned, end: f.gold },
    dealt: f.stats.dealt, kills: f.stats.kills, dropped: f.stats.dropped,
  };
  const ms = typeof performance !== 'undefined' ? performance.now() - t0 : 0;
  const body: Omit<RunResult, 'hash'> = {
    schema: RESULT_SCHEMA,
    scenario: { id: s.id, hash: scenarioHash(s), mode: s.mode },
    config: { id: cfgId, hash: cfgHash },
    engine: options.engine ?? '',
    seed, detail, outcome, towers,
    byEnemy: tally.byEnemy,
    telemetry: tel,
    stateHash: fightHash(f),
    perf: { ms, msPerTick: ms / Math.max(1, f.tick), peakEnemies: tally.peak },
  };
  return { ...body, hash: resultHash(body) };
}

/** The fight as a game's player sees it: callWave refused once wave `to` has been sent (the scenario's last). */
function limitCalls(f: FightTest, to: number): PolicyFight {
  if (!Number.isFinite(to)) return f;
  const call = () => (f.wave >= to ? { ok: false as const, code: 'wave' as const, reason: `Wave ${to} is the scenario's last.` } : f.callWave());
  return new Proxy(f, {
    get: (target, key) => {
      if (key === 'callWave') return call;
      const v = Reflect.get(target, key, target);
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(target) : v;
    },
  }) as PolicyFight;
}
