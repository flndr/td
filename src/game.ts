// The simulation. Pure logic: no DOM, no canvas, no timers, no Math.random.
// Everything visible or audible goes out through opts.fx and opts.sfx.
import {
  COLS, ROWS, COPY_COST_GROWTH, HARD_CAP, SPLASH_SOFTCAP, FREEZE_TIME, FREEZE_IMMUNE, MAX_SLOW, MAX_ZONES, ENEMIES, MAX_LIVE, PERKS, RARITY, SELL_REFUND, START_GOLD, START_LIVES,
  TIER_AT, TIER_BONUS, TIER_NAMES, TOWERS, TOWER_ORDER, TRACK_STEP, WAVE_GAP, CALL_BONUS, CLEAR_BONUS,
  MAX_SPAWNING, applyMeta, baseMods, fmt, goldScale, hpScale, makeWave, mulberry32, speedScale, xpNeed, xpScale,
} from './config';
import { buildPath } from './path';
import type {
  AdvanceQuote, AgeIx, BoostInfo, Enemy, EnemyId, FxSink, GameApi, GameEvent, GameOptions, MetaLevels, Mods, Path,
  PathIx, PathPoint, PerkDef, PickCard, RunStats, SfxSink, TargetMode, Tower, TowerId, TowerStats, Track,
  UpgradeQuote, WaveDef,
} from './types';
import { AB_SLOTS, EMPTY_HOOKS, type SimEnemy, type SimShell, type SimTower, type SimWaveRun, type SimZone, type TowerHooks } from './abilities/api';
import { resetStatuses } from './abilities/statuses';
import { cardLine } from './abilities/cards';
import { formId } from './data/ages';
import { tierAt } from './data/abilities';

// ---------- internal entity shapes: defined in src/abilities/api.ts so ability modules share them ----------
type TowerX = SimTower;
type EnemyX = SimEnemy;
type ShellX = SimShell;
type ZoneX = SimZone;
type WaveRun = SimWaveRun;

const NOOP_FX: FxSink = {
  tracer() {}, beam() {}, bolt() {}, ring() {}, blast() {}, hit() {}, death() {}, spawn() {}, leak() {},
  text() {}, shake() {}, towerEvent() {}, worldAge() {}, ability() {},
};
const NOOP_SFX: SfxSink = () => {};

const NT = COLS * ROWS;
const SHELL_FLIGHT = 0.45;
const TESLA_JUMP = 1.6;
const BOOM_R = 0.9;
const HEAL_R = 1.3;
const SHIELD_DELAY = 3;
const SHIELD_REGEN = 0.25;   // fraction of max shield per second once regenerating
const ARMOR_FLOOR = 0.3;     // a hit always does at least 30% of its damage
const POISON_LINGER = 2;
const QUEUE_CAP = 120;       // death effects (explosions, splits, contagion) processed per step
const MAX_MULTI = 8;
const BIG_R = 0.2;           // enemies at least this large count as "large" (gold texts, kill_big)
const TINY_R = 0.1;          // no damage numbers on enemies smaller than this

// Hurt flags
const F_CRIT = 1;    // may crit
const F_PIERCE = 2;  // ignores armour (poison)
const F_QUIET = 4;   // no damage number / spark

export class Game implements GameApi {
  // ---- RenderState ----
  time = 0;
  towers: TowerX[] = [];
  enemies: EnemyX[] = [];
  shells: ShellX[] = [];
  zones: ZoneX[] = [];
  readonly path: Path;
  lives: number;
  maxLives: number;
  wave = 0;
  over = false;
  // STUB(sim-core): world ages are not simulated yet; the world stays in the Stone Age.
  worldAge: AgeIx = 0;
  worldAgeAt = -1;

  // ---- GameApi ----
  gold: number;
  level = 1;
  xp = 0;
  xpNext = xpNeed(1);
  pendingPerks = 0;
  started = false;
  nextWaveIn = Infinity;
  mods: Mods;
  perks = new Map<string, number>();
  stats: RunStats;
  /** Extra: false while too many waves are still spawning or the board is overfull. */
  canCall = false;
  /** Extra: total Treasury bounty (fraction of kill gold added). */
  bounty = 0;

  // ---- ages and abilities: STUB(sim-core). Contract in types.ts, semantics in concept/docs/BUILD_PLAN.md.
  // Until the simulation-core agent implements them, the game plays exactly as before: every family is
  // unlocked, there is no five-per-age rule, no advancing, no picks.
  wavesToAdvance = Infinity;
  techLevel: AgeIx = 0;
  pendingEpic = 0;
  picksWaiting = 0;
  private events: GameEvent[] = [];

  private fx: FxSink;
  private sfx: SfxSink;
  private meta: MetaLevels;
  private seed: number;
  private rnd: () => number;
  private grid: (TowerX | null)[] = new Array(NT).fill(null);
  private runs: WaveRun[] = [];
  private waveCache = new Map<number, WaveDef>();
  private countdownFull = 1;
  private nextId = 1;
  private choices: PerkDef[] | null = null;
  private picks = 0;
  private shotMark = 0;
  private full = false;
  private textTokens = 4;
  private hitTokens = 10;
  private owned: Record<TowerId, number>;

  // spatial buckets
  private bStart = new Int32Array(NT + 1);
  private bPos = new Int32Array(NT);
  private bItems: EnemyX[] = [];
  private qb: EnemyX[] = [];
  private candE: EnemyX[] = [];
  private candS = new Float64Array(MAX_MULTI + 1);
  private dq: EnemyX[] = [];
  private dqHead = 0;
  private shellPool: ShellX[] = [];
  private zonePool: ZoneX[] = [];
  private pt: PathPoint = { x: 0, y: 0, hx: 0, hy: 1 };

  constructor(opts: GameOptions = {}) {
    this.fx = opts.fx ?? NOOP_FX;
    this.sfx = opts.sfx ?? NOOP_SFX;
    this.meta = opts.meta ?? {};
    this.seed = (opts.seed ?? 1337) >>> 0;
    this.rnd = mulberry32(this.seed);
    this.path = buildPath();
    this.gold = START_GOLD + 60 * (this.meta.start || 0);
    this.lives = this.maxLives = START_LIVES + 2 * (this.meta.lives || 0);
    this.mods = baseMods();
    const byTower = {} as RunStats['byTower'];
    const owned = {} as Record<TowerId, number>;
    for (const id of TOWER_ORDER) { byTower[id] = { dealt: 0, kills: 0, built: 0 }; owned[id] = 0; }
    this.owned = owned;
    this.stats = { kills: 0, leaked: 0, goldEarned: 0, dealt: 0, bestHit: 0, byTower };
    this.recompute();
  }

  // =====================================================================================
  // Economy and building
  // =====================================================================================

  canBuild(c: number, r: number): boolean {
    if (this.over || c < 0 || r < 0 || c >= COLS || r >= ROWS || (c | 0) !== c || (r | 0) !== r) return false;
    const i = r * COLS + c;
    return !this.path.blocked[i] && !this.grid[i];
  }

  towerAt(c: number, r: number): Tower | null {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return null;
    return this.grid[(r | 0) * COLS + (c | 0)] ?? null;
  }

  cost(type: TowerId): number {
    return Math.round(TOWERS[type].cost * Math.pow(COPY_COST_GROWTH, this.owned[type]) * this.mods.cost);
  }

  build(type: TowerId, c: number, r: number): Tower | null {
    if (!this.canBuild(c, r)) return null;
    const price = this.cost(type);
    if (this.gold < price) return null;
    this.gold -= price;
    const def = TOWERS[type];
    const t: TowerX = {
      id: this.nextId++, type, def, c, r, x: c + 0.5, y: r + 0.5, lv: [0, 0, 0], tier: 0, spent: price,
      mode: 'first', s: emptyStats(), angle: -Math.PI / 2, cd: 0, charge: 1, recoil: 0, buffed: false,
      kills: 0, dealt: 0, born: this.time, tierAt: -1, tiles: new Int32Array(0), aim: null, bd: 0, br: 0,
      // ages and abilities (STUB(sim-core): built in the family's first age once ages are simulated)
      age: 0, form: formId(type, 0), ageUps: 0, paths: [0, 0, 0], pendingPicks: 0, lastPick: -1, lastPickWave: -1,
      advancedAt: -1, meter: -1, pips: 0, pipsMax: 0, marks: 0, link: -1,
      boostSrc: 0, coolRate: 1, payRate: 1, rangeAdd: 0, ascend: 1, patron: 1, chillSrc: null, borrow: 0,
      dynDmg: 1, dynRate: 1, ab: new Float64Array(AB_SLOTS), hk: EMPTY_HOOKS as TowerHooks,
    };
    this.towers.push(t);
    this.grid[r * COLS + c] = t;
    this.owned[type]++;
    this.stats.byTower[type].built++;
    this.recompute();
    if (type === 'treasury') { t.cd = 1 / t.s.rate; t.charge = 0; } // first payout after one full period
    this.fx.towerEvent(t, 'place');
    return t;
  }

  private levelCost(t: Tower, track: Track, lv: number): number {
    const tr = t.def.tracks[track];
    return Math.round(tr.cost * Math.pow(tr.growth, lv) * this.mods.cost);
  }

  upgradeQuote(t: Tower, track: Track, count: number): UpgradeQuote {
    const tr = t.def.tracks[track];
    const lv = t.lv[track];
    // STUB(sim-core): the five-per-age rule (needAdvance, leftInAge, clamping count) is not applied yet.
    if (lv >= tr.max) return { levels: 0, cost: 0, maxed: true, needAdvance: false, leftInAge: Infinity };
    const n = Math.min(Math.max(1, count), tr.max - lv);
    let levels = 0;
    let total = 0;
    for (let i = 0; i < n; i++) {
      const c = this.levelCost(t, track, lv + i);
      if (total + c > this.gold) break;
      total += c;
      levels++;
    }
    if (levels === 0) return { levels: 0, cost: this.levelCost(t, track, lv), maxed: false, needAdvance: false, leftInAge: Infinity };
    return { levels, cost: total, maxed: false, needAdvance: false, leftInAge: Infinity };
  }

  upgrade(t: Tower, track: Track, count: number): number {
    if (this.over || this.towers.indexOf(t as TowerX) < 0) return 0;
    const q = this.upgradeQuote(t, track, count);
    if (q.levels === 0) return 0;
    this.gold -= q.cost;
    t.spent += q.cost;
    t.lv[track] += q.levels;
    const before = t.tier;
    t.tier = tierOf(t.lv[0] + t.lv[1] + t.lv[2]);
    this.recompute();
    this.fx.towerEvent(t, 'upgrade');
    if (t.tier > before) {
      t.tierAt = this.time;
      this.fx.towerEvent(t, 'tier');
      this.sfx('evolve');
      this.fx.text(t.x, t.y - 0.5, 'MK ' + TIER_NAMES[Math.min(t.tier, TIER_NAMES.length - 1)], 'info');
    }
    return q.levels;
  }

  sellValue(t: Tower): number { return Math.floor(t.spent * SELL_REFUND); }

  sell(t: Tower): number {
    const i = this.towers.indexOf(t as TowerX);
    if (i < 0 || this.over) return 0;
    const v = this.sellValue(t);
    this.gold += v;
    this.towers.splice(i, 1);
    this.grid[t.r * COLS + t.c] = null;
    this.owned[t.type]--;
    this.recompute();
    this.fx.towerEvent(t, 'sell');
    return v;
  }

  setMode(t: Tower, mode: TargetMode): void { t.mode = mode; }

  dps(t: Tower): number {
    const s = t.s;
    const m = this.mods;
    const critF = 1 + Math.min(1, s.crit) * (m.critMul - 1);
    const echo = 1 + m.echo;
    switch (t.type) {
      case 'shooter': return s.dmg * s.rate * (1 + s.multi) * critF * echo;
      case 'bombard': case 'snare': case 'marksman': return s.dmg * s.rate * critF * echo;
      case 'storm': {
        let sum = 0; let f = 1;
        for (let i = 0; i <= s.chain; i++) { sum += f; f = Math.max(0.3, f * 0.85); }
        return s.dmg * s.rate * critF * echo * sum;
      }
      case 'plague': return s.dmg * 2;
      default: return 0;
    }
  }

  // =====================================================================================
  // Ages and abilities: STUB(sim-core). Safe defaults so the UI can be built against the contract.
  // =====================================================================================

  isUnlocked(_type: TowerId): boolean { return true; }

  modes(t: Tower): TargetMode[] {
    if (t.type === 'snare' || t.type === 'rally' || t.type === 'treasury') return [];
    return ['first', 'strong', 'last'];
  }

  advanceQuote(_t: Tower): AdvanceQuote {
    return { ready: false, toAge: -1, toForm: null, cost: 0, fullCost: 0, afford: false };
  }

  advance(_t: Tower, _path: PathIx | null): boolean { return false; }
  pick(_t: Tower, _path: PathIx): boolean { return false; }
  canChangePick(t: Tower): boolean { return t.lastPick >= 0 && this.wave === t.lastPickWave; }
  changePick(_t: Tower, _path: PathIx): boolean { return false; }

  /** STUB(sim-core): offers the right tiers, but before/after are both the current stats (no hooks applied yet). */
  pickOffer(t: Tower, _forAdvance: boolean): PickCard[] {
    const out: PickCard[] = [];
    const dps = this.dps(t);
    for (let p = 0 as PathIx; p < 3; p = (p + 1) as PathIx) {
      const owned = t.paths[p];
      const id = tierAt(t.type, p, owned + 1);
      const before = { ...t.s, dps };
      const vars: Record<string, number> = { ...(t.s as unknown as Record<string, number>), dps, wave: this.wave };
      out.push({ path: p, owned, tierId: id, numbers: id ? cardLine(id, vars) : '', before, after: { ...before } });
    }
    return out;
  }

  boostInfo(t: Tower): BoostInfo {
    const x = t as TowerX;
    return { rallyId: x.boostSrc, dmg: x.bd, rate: x.br, rangeAdd: x.rangeAdd, cool: x.coolRate, pay: x.payRate, notes: [] };
  }

  epicChoices(): PerkDef[] { return []; }
  pickEpic(_id: string): void {}

  takeEvents(): GameEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  // =====================================================================================
  // Mods, derived stats, Rally boosts
  // =====================================================================================

  private recompute(): void {
    const m = applyMeta(baseMods(), this.meta);
    for (const p of PERKS) {
      const n = this.perks.get(p.id);
      if (n && !p.instant) p.apply(m, n);
    }
    this.mods = m;
    let bounty = 0;
    for (const t of this.towers) {
      this.computeStats(t);
      if (t.type === 'treasury') bounty += t.s.bounty;
    }
    this.bounty = bounty;
    // Rally boosts: strongest wins, they do not add up.
    for (const t of this.towers) {
      t.bd = 0; t.br = 0;
      if (t.type === 'rally' || t.type === 'treasury') { t.buffed = false; continue; }
      for (const b of this.towers) {
        if (b.type !== 'rally') continue;
        const dx = b.x - t.x, dy = b.y - t.y;
        if (dx * dx + dy * dy > b.s.range * b.s.range + 1e-6) continue;
        if (b.s.buffDmg > t.bd) t.bd = b.s.buffDmg;
        if (b.s.buffRate > t.br) t.br = b.s.buffRate;
      }
      t.buffed = t.bd > 0 || t.br > 0;
      t.s.dmg *= 1 + t.bd;
      t.s.rate *= 1 + t.br;
    }
    for (const t of this.towers) this.computeTiles(t);
  }

  private computeStats(t: TowerX): void {
    const b = t.def.base;
    const st = TRACK_STEP[t.type];
    const m = this.mods;
    const tm = m.t[t.type];
    const v = (i: 0 | 1 | 2) => (st[i].mode === 'mul' ? Math.pow(1 + st[i].step, t.lv[i]) : st[i].step * t.lv[i]);
    const tierMul = 1 + TIER_BONUS * t.tier;
    const s = t.s;
    s.dmg = b.dmg * tierMul * m.dmg * tm.dmg;
    s.rate = b.rate * m.rate;
    s.range = b.range * m.range;
    s.crit = m.crit;
    s.radius = b.radius * tm.radius;
    s.slow = b.slow + tm.slow;
    s.dur = b.dur;
    s.chain = b.chain + tm.chain;
    s.width = b.width * tm.width;
    s.multi = 0;
    s.buffDmg = 0; s.buffRate = 0; s.income = 0; s.bounty = 0;
    switch (t.type) {
      case 'shooter': s.dmg *= v(0); s.rate *= v(1); s.crit += v(2); s.multi = Math.min(MAX_MULTI, tm.multi); break;
      case 'bombard': s.dmg *= v(0); s.rate *= v(1); s.radius *= v(2); break;
      case 'snare': s.dmg *= v(0); s.rate *= v(1); s.slow += v(2); break;
      case 'storm': s.dmg *= v(0); s.rate *= v(1); s.chain += v(2); break;
      case 'marksman': s.dmg *= v(0); s.rate *= v(1); s.width *= v(2); break;
      case 'plague': s.dmg *= v(0); s.rate *= v(1); s.radius *= v(2); break;
      case 'rally':
        s.dmg = 0; s.rate = 0; s.crit = 0;
        s.buffDmg = (b.buffDmg + v(0)) * tierMul * tm.power;
        s.buffRate = (b.buffRate + v(1)) * tierMul * tm.power;
        s.range *= v(2);
        break;
      case 'treasury':
        s.dmg = 0; s.crit = 0; s.range = 0;
        s.income = b.income * v(0) * tierMul * tm.income;
        s.rate = b.rate * v(1);
        s.bounty = v(2);
        break;
    }
    s.crit = Math.min(1, s.crit);
    s.slow = Math.min(MAX_SLOW, s.slow);
    s.chain = Math.round(s.chain);
  }

  private computeTiles(t: TowerX): void {
    const r = t.s.range;
    if (r <= 0) { t.tiles = new Int32Array(0); return; }
    const out: number[] = [];
    const blocked = this.path.blocked;
    for (let i = 0; i < NT; i++) {
      if (!blocked[i]) continue;
      const c = i % COLS, rr = (i / COLS) | 0;
      const nx = Math.max(c, Math.min(t.x, c + 1)) - t.x;
      const ny = Math.max(rr, Math.min(t.y, rr + 1)) - t.y;
      if (nx * nx + ny * ny <= r * r) out.push(i);
    }
    t.tiles = Int32Array.from(out);
  }

  // =====================================================================================
  // Waves
  // =====================================================================================

  private waveDef(w: number): WaveDef {
    let d = this.waveCache.get(w);
    if (!d) {
      d = makeWave(w);
      this.waveCache.set(w, d);
      if (this.waveCache.size > 8) this.waveCache.delete(this.waveCache.keys().next().value as number);
    }
    return d;
  }

  nextWave(): WaveDef { return this.waveDef(this.wave + 1); }

  start(): void {
    if (this.started || this.over) return;
    this.started = true;
    this.sendWave();
  }

  callBonus(): number {
    if (!this.started || this.over || !this.canCall) return 0;
    const frac = Math.max(0, Math.min(1, this.nextWaveIn / this.countdownFull));
    return Math.round(this.nextWave().gold * this.mods.gold * CALL_BONUS * frac);
  }

  callWave(): number {
    if (this.over) return 0;
    if (!this.started) { this.start(); return 0; }
    if (!this.canCall) return 0;
    const bonus = this.callBonus();
    if (bonus > 0) {
      this.addGold(bonus);
      this.sfx('bonus');
      this.fx.text(COLS / 2, 0.8, '+' + fmt(bonus) + ' early', 'gold');
    }
    this.sendWave();
    return bonus;
  }

  private sendWave(): void {
    this.wave++;
    const def = this.waveDef(this.wave);
    this.runs.push({ def, i: 0, t: 0, left: def.spawns.length, cleared: false });
    const last = def.spawns.length ? def.spawns[def.spawns.length - 1].t : 0;
    this.nextWaveIn = this.countdownFull = last + WAVE_GAP;
    this.sfx('wave');
    this.updateCanCall();
  }

  private updateCanCall(): void {
    let spawning = 0;
    for (const r of this.runs) if (r.i < r.def.spawns.length) spawning++;
    this.canCall = this.started && !this.over && spawning < MAX_SPAWNING && this.enemies.length < MAX_LIVE;
  }

  private runDone(run: WaveRun): void {
    if (run.cleared || run.left > 0 || run.i < run.def.spawns.length) return;
    run.cleared = true;
    const base = run.def.gold * this.mods.gold * CLEAR_BONUS;
    // Interest on gold held, capped at twice the wave's kill gold (at least 100) so hoarding cannot snowball.
    const interest = Math.min(this.gold * this.mods.interest, Math.max(100, 2 * run.def.gold * this.mods.gold));
    const bonus = Math.round(base + interest);
    if (bonus > 0) {
      this.addGold(bonus);
      this.fx.text(COLS / 2, 1.4, 'WAVE ' + run.def.w + ' CLEAR +' + fmt(bonus), 'gold');
    }
  }

  // =====================================================================================
  // Perks and levels
  // =====================================================================================

  perkChoices(): PerkDef[] {
    if (this.pendingPerks <= 0) return [];
    if (this.choices) return this.choices;
    const rnd = mulberry32((this.seed ^ 0x5bd1e995) + 7919 * (this.picks + 1));
    const pool = PERKS.filter((p) => {
      if (p.needs && this.owned[p.needs] <= 0) return false;
      if (p.max !== undefined && (this.perks.get(p.id) ?? 0) >= p.max) return false;
      return true;
    });
    const out: PerkDef[] = [];
    while (out.length < 3 && pool.length) {
      let sum = 0;
      for (const p of pool) sum += RARITY[p.rarity].weight;
      let x = rnd() * sum;
      let k = 0;
      for (; k < pool.length - 1; k++) { x -= RARITY[pool[k].rarity].weight; if (x < 0) break; }
      out.push(pool[k]);
      pool.splice(k, 1);
    }
    this.choices = out;
    return out;
  }

  pickPerk(id: string): void {
    if (this.pendingPerks <= 0) return;
    const choices = this.perkChoices();
    const p = choices.find((c) => c.id === id);
    if (!p) return;
    this.perks.set(id, (this.perks.get(id) ?? 0) + 1);
    if (p.instant === 'lives') { this.lives += 5; this.maxLives += 5; }
    this.pendingPerks--;
    this.picks++;
    this.choices = null;
    this.recompute();
  }

  private addXp(v: number): void {
    this.xp += v;
    while (this.xp >= this.xpNext) {
      this.xp -= this.xpNext;
      this.level++;
      this.xpNext = xpNeed(this.level);
      this.pendingPerks++;
      this.sfx('levelup');
    }
  }

  private addGold(v: number): void {
    this.gold += v;
    this.stats.goldEarned += v;
  }

  /**
   * Test / sandbox helper (not part of GameApi): puts one enemy of `type` on the lane at distance d with
   * lateral offset off, scaled as if it belonged to `wave`. It does not count towards any wave's clear bonus.
   */
  spawnAt(type: EnemyId, d: number, off = 0, wave = 1): Enemy {
    const def: WaveDef = { w: wave, theme: 'mixed', boss: false, groups: [], spawns: [], dur: 0, hpMul: 1, gold: 0 };
    const run: WaveRun = { def, i: 0, t: 0, left: 1, cleared: true };
    return this.spawnEnemy(type, run, d, off);
  }

  // =====================================================================================
  // Simulation step
  // =====================================================================================

  step(dt: number): void {
    if (this.over || !(dt > 0)) return;
    this.time += dt;
    this.textTokens = Math.min(4, this.textTokens + 12 * dt);
    this.hitTokens = Math.min(10, this.hitTokens + 40 * dt);

    // Performance safety: with HARD_CAP enemies alive, spawning and the wave timer hold until some die.
    // While it holds, the swarm shrugs off slows and freezes (see speedOf), so the pile either dies or
    // walks to the exit and costs lives: the run always moves towards an end.
    const full = this.enemies.length >= HARD_CAP;
    this.full = full;
    if (this.started && !full) {
      this.nextWaveIn -= dt;
      if (this.nextWaveIn <= 0) this.sendWave();
    }
    if (!full) this.spawnStep(dt);
    this.moveEnemies(dt);
    if (this.over) return;
    this.bucket();
    this.healers(dt);
    this.towerStep(dt);
    this.shellStep();
    this.zoneStep();
    this.processQueue();
    this.sweep();
    this.updateCanCall();
  }

  private spawnStep(dt: number): void {
    for (let k = 0; k < this.runs.length; k++) {
      const run = this.runs[k];
      const sp = run.def.spawns;
      if (run.i >= sp.length) continue;
      run.t += dt;
      while (run.i < sp.length && sp[run.i].t <= run.t && this.enemies.length < HARD_CAP) {
        this.spawnEnemy(sp[run.i].type, run, 0, NaN);
        run.i++;
      }
    }
  }

  private spawnEnemy(type: EnemyId, run: WaveRun, d: number, off: number): EnemyX {
    const def = ENEMIES[type];
    const w = run.def.w;
    const hp = def.hp * hpScale(w) * run.def.hpMul;
    const lane = Math.max(0, 0.4 - def.r);
    if (off !== off) off = (this.rnd() * 2 - 1) * lane;
    else off = Math.max(-lane, Math.min(lane, off));
    const e: EnemyX = {
      id: this.nextId++, type, def, wave: w, d, off, x: 0, y: 0, hx: 0, hy: 1, r: def.r,
      hp, maxHp: hp, shield: def.shield * hp, maxShield: def.shield * hp,
      armor: def.armor * hpScale(w) * run.def.hpMul,
      speed: def.speed * speedScale(w), slow: 0, slowUntil: 0, frozenUntil: 0, poison: 0, poisonUntil: 0,
      flash: 0, alive: true, boss: def.boss, gold: def.gold * goldScale(w), xp: def.xp * xpScale(w),
      run, shieldAt: -99, healT: this.rnd() * 0.5, healN: 0, poisonSrc: null, lastSrc: null, mark: 0, ti: -1,
      age: this.worldAge, walk: d,
      // status and ability fields: set by resetStatuses() below
      slowSrc: 0, poisonSince: -1, burn: 0, burnUntil: 0, exposed: 0, exposedUntil: 0, cracked: 0, crackedUntil: 0,
      pushed: 0, pushAt: -99, gilded: 0, gildedUntil: 0, chargedUntil: 0, chargeSrc: 0, maxHp0: hp, stumbleUntil: 0,
      shakePaid: 0, pinAt: -99, eflags: 0, marks: 0, burnSrc: null,
    };
    resetStatuses(e);
    const p = this.path.at(d, off, this.pt);
    e.x = p.x; e.y = p.y; e.hx = p.hx; e.hy = p.hy;
    this.enemies.push(e);
    if (e.boss) {
      this.fx.spawn(e);
      this.sfx('boss_spawn');
      this.fx.shake(0.4);
    }
    return e;
  }

  private speedOf(e: EnemyX): number {
    if (this.full) return e.speed; // the capped swarm pushes through crowd control
    if (this.time < e.frozenUntil) return 0;
    return e.speed * (this.time < e.slowUntil ? 1 - Math.min(e.slow, MAX_SLOW) : 1);
  }

  private moveEnemies(dt: number): void {
    const path = this.path;
    const pt = this.pt;
    const time = this.time;
    const list = this.enemies;
    const fdec = dt / 0.12;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive) continue;
      if (e.flash > 0) e.flash = Math.max(0, e.flash - fdec);
      if (e.maxShield > 0 && e.shield < e.maxShield && time - e.shieldAt > SHIELD_DELAY) {
        e.shield = Math.min(e.maxShield, e.shield + e.maxShield * SHIELD_REGEN * dt);
      }
      if (e.poison > 0) {
        if (time < e.poisonUntil) {
          this.hurt(e, e.poison * dt, e.poisonSrc, F_PIERCE | F_QUIET);
          if (!e.alive) continue;
        } else e.poison = 0;
      }
      const step = this.speedOf(e) * dt;
      e.d += step;
      e.walk += step;
      if (e.d >= path.len) { this.leak(e); if (this.over) return; continue; }
      path.at(e.d, e.off, pt);
      e.x = pt.x; e.y = pt.y; e.hx = pt.hx; e.hy = pt.hy;
    }
  }

  private leak(e: EnemyX): void {
    e.alive = false;
    e.run.left--;
    this.stats.leaked++;
    this.lives = Math.max(0, this.lives - e.def.lives);
    this.fx.leak(e);
    this.sfx('leak');
    this.fx.shake(e.boss ? 0.6 : 0.15);
    this.runDone(e.run);
    if (this.lives <= 0) {
      this.over = true;
      this.canCall = false;
      this.nextWaveIn = Infinity;
      this.sfx('gameover');
    }
  }

  private bucket(): void {
    const start = this.bStart;
    const pos = this.bPos;
    start.fill(0);
    const list = this.enemies;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      let ti = -1;
      if (e.alive && e.x >= 0 && e.y >= 0 && e.x < COLS && e.y < ROWS) {
        ti = ((e.y | 0) * COLS + (e.x | 0));
        start[ti + 1]++;
      }
      e.ti = ti;
    }
    for (let i = 0; i < NT; i++) { start[i + 1] += start[i]; pos[i] = start[i]; }
    const items = this.bItems;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.ti >= 0) items[pos[e.ti]++] = e;
    }
  }

  /** Fills this.qb with alive enemies within r of (x, y) (plus their radius if pad); returns the count. */
  private query(x: number, y: number, r: number, pad: boolean): number {
    const ext = r + (pad ? 0.45 : 0);
    let c0 = Math.floor(x - ext), c1 = Math.floor(x + ext);
    let r0 = Math.floor(y - ext), r1 = Math.floor(y + ext);
    if (c0 < 0) c0 = 0; if (r0 < 0) r0 = 0;
    if (c1 >= COLS) c1 = COLS - 1; if (r1 >= ROWS) r1 = ROWS - 1;
    const start = this.bStart, items = this.bItems, qb = this.qb, blocked = this.path.blocked;
    let n = 0;
    for (let rr = r0; rr <= r1; rr++) {
      for (let c = c0; c <= c1; c++) {
        const ti = rr * COLS + c;
        if (!blocked[ti]) continue;
        for (let k = start[ti], end = start[ti + 1]; k < end; k++) {
          const e = items[k];
          if (!e.alive) continue;
          const dx = e.x - x, dy = e.y - y;
          const rad = pad ? r + e.r : r;
          if (dx * dx + dy * dy <= rad * rad) qb[n++] = e;
        }
      }
    }
    return n;
  }

  private healers(dt: number): void {
    const list = this.enemies;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive || e.def.heal <= 0) continue;
      e.healT -= dt;
      if (e.healT > 0) continue;
      e.healT += 0.5;
      const n = this.query(e.x, e.y, HEAL_R, false);
      let healed = false;
      for (let k = 0; k < n; k++) {
        const o = this.qb[k];
        if (o === e || o.hp >= o.maxHp) continue;
        o.hp = Math.min(o.maxHp, o.hp + o.maxHp * e.def.heal * 0.5);
        healed = true;
      }
      if (healed && (e.healN++ & 1) === 0 && this.hitTokens >= 1) {
        this.hitTokens--;
        this.fx.ring(e.x, e.y, HEAL_R, e.def.color);
      }
    }
  }

  // =====================================================================================
  // Damage
  // =====================================================================================

  /** Applies one hit. Returns the damage actually taken (shield + hp). */
  private hurt(e: EnemyX, dmg: number, src: TowerX | null, flags: number): number {
    if (!e.alive || !(dmg > 0)) return 0;
    let crit = false;
    if (flags & F_CRIT && src && src.s.crit > 0 && this.rnd() < src.s.crit) {
      dmg *= this.mods.critMul;
      crit = true;
    }
    if (!(flags & F_PIERCE) && e.armor > 0) dmg = Math.max(dmg - e.armor, dmg * ARMOR_FLOOR);
    let taken = 0;
    if (e.shield > 0) {
      const a = Math.min(e.shield, dmg);
      e.shield -= a; dmg -= a; taken += a;
    }
    e.shieldAt = this.time;
    const h = Math.min(e.hp, dmg);
    e.hp -= dmg;
    taken += h;
    if (!(flags & F_QUIET)) e.flash = 1;
    if (src) {
      src.dealt += taken;
      this.stats.byTower[src.type].dealt += taken;
      e.lastSrc = src;
    }
    this.stats.dealt += taken;
    if (taken > this.stats.bestHit) this.stats.bestHit = taken;
    if (e.hp > 0 && !e.boss && this.mods.execute > 0 && e.hp < e.maxHp * this.mods.execute) e.hp = 0;
    if (!(flags & F_QUIET)) {
      if (crit && this.textTokens >= 1) {
        this.textTokens--;
        this.fx.text(e.x, e.y - e.r, fmt(taken) + '!', 'crit');
        this.sfx('crit');
      } else if (e.r >= TINY_R && taken >= 0.15 * (e.maxHp + e.maxShield) && this.textTokens >= 2) {
        this.textTokens--;
        this.fx.text(e.x, e.y - e.r, fmt(taken), 'dmg');
      }
      if (this.hitTokens >= 1) { this.hitTokens--; this.fx.hit(e.x, e.y, src ? src.def.color : '#ffffff'); }
    }
    if (e.hp <= 0) this.kill(e, src);
    return taken;
  }

  private kill(e: EnemyX, src: TowerX | null): void {
    e.alive = false;
    e.hp = 0;
    e.run.left--;
    const g = e.gold * this.mods.gold * (1 + this.bounty);
    this.addGold(g);
    this.addXp(e.xp * this.mods.xp);
    this.stats.kills++;
    if (src) { src.kills++; this.stats.byTower[src.type].kills++; }
    this.fx.death(e);
    const big = e.r >= BIG_R;
    if (e.boss) {
      this.fx.blast(e.x, e.y, 2.2, e.def.color);
      this.fx.shake(0.8);
      this.sfx('boss_die');
    } else this.sfx(big ? 'kill_big' : 'kill');
    if (big) this.fx.text(e.x, e.y - e.r - 0.2, '+' + fmt(g), 'gold');
    if (e.def.split > 0 || this.mods.boom > 0 || (this.mods.t.plague.spread > 0 && e.poison > 0 && this.time < e.poisonUntil)) {
      this.dq.push(e);
    }
    this.runDone(e.run);
  }

  private processQueue(): void {
    const q = this.dq;
    let n = 0;
    while (this.dqHead < q.length && n < QUEUE_CAP) {
      const e = q[this.dqHead++];
      n++;
      if (e.def.split > 0) {
        // at the hard cap the extra mites are simply not released (performance guard)
        for (let k = 0; k < e.def.split && this.enemies.length < HARD_CAP; k++) {
          e.run.left++;
          this.spawnEnemy('mite', e.run, Math.max(0, e.d + (this.rnd() - 0.5) * 0.4), NaN);
        }
      }
      if (this.mods.t.plague.spread > 0 && e.poison > 0 && this.time < e.poisonUntil) {
        const m = this.query(e.x, e.y, BOOM_R, true);
        for (let k = 0; k < m; k++) {
          const o = this.qb[k];
          if (o.poison < e.poison) { o.poison = e.poison; o.poisonSrc = e.poisonSrc; }
          o.poisonUntil = Math.max(o.poisonUntil, this.time + POISON_LINGER);
        }
      }
      if (this.mods.boom > 0) {
        const dmg = e.maxHp * this.mods.boom;
        if (this.hitTokens >= 2) { this.hitTokens -= 2; this.fx.blast(e.x, e.y, BOOM_R, '#FF7A1A'); }
        const m = this.query(e.x, e.y, BOOM_R, true);
        // copy out: hurt() can kill and queue, but never queries, so qb stays valid here
        const f = splashScale(m);
        for (let k = 0; k < m; k++) this.hurt(this.qb[k], dmg * f, e.lastSrc, F_QUIET);
      }
    }
    if (this.dqHead >= q.length) { q.length = 0; this.dqHead = 0; }
    else if (this.dqHead > 512) { q.splice(0, this.dqHead); this.dqHead = 0; }
  }

  private sweep(): void {
    const list = this.enemies;
    let i = 0;
    while (i < list.length) {
      if (list[i].alive) { i++; continue; }
      list[i] = list[list.length - 1];
      list.pop();
    }
    for (let k = this.runs.length - 1; k >= 0; k--) {
      const r = this.runs[k];
      if (r.i >= r.def.spawns.length && r.left <= 0) { this.runDone(r); this.runs.splice(k, 1); }
    }
  }

  private slowE(e: EnemyX, slow: number, dur: number): void {
    if (e.boss) slow *= 0.5;
    const t = this.time;
    if (t >= e.slowUntil || slow > e.slow) { e.slow = slow; e.slowUntil = t + dur; }
    else if (slow === e.slow) e.slowUntil = Math.max(e.slowUntil, t + dur);
  }

  // =====================================================================================
  // Towers
  // =====================================================================================

  private towerStep(dt: number): void {
    const rdec = dt / 0.15;
    for (let i = 0; i < this.towers.length; i++) {
      const t = this.towers[i];
      if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - rdec);
      if (t.type === 'rally') continue;
      if (t.type === 'treasury') { this.treasuryStep(t, dt); continue; }
      // turn the head toward the current target
      const a = t.aim;
      if (a && a.alive) {
        const want = Math.atan2(a.y - t.y, a.x - t.x);
        let d = want - t.angle;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        const turn = 14 * dt;
        t.angle += d > turn ? turn : d < -turn ? -turn : d;
      }
      t.cd -= dt;
      let shots = 0;
      while (t.cd <= 0 && shots < 4) {
        if (!this.fire(t)) { t.cd = 0; break; }
        if (this.mods.echo > 0 && this.rnd() < this.mods.echo) this.fire(t);
        t.cd += 1 / t.s.rate;
        shots++;
      }
      if (t.cd < 0) t.cd = 0;
      t.charge = Math.max(0, Math.min(1, 1 - t.cd * t.s.rate));
    }
  }

  private treasuryStep(t: TowerX, dt: number): void {
    if (!this.started) return;
    t.cd -= dt;
    if (t.cd <= 0) {
      t.cd += 1 / t.s.rate;
      if (t.cd < 0) t.cd = 1 / t.s.rate;
      const g = t.s.income;
      this.addGold(g);
      this.fx.text(t.x, t.y - 0.4, '+' + fmt(g), 'gold');
      this.fx.towerEvent(t, 'fire');
      this.sfx('mint');
      t.recoil = 1;
    }
    t.charge = Math.max(0, Math.min(1, 1 - t.cd * t.s.rate));
  }

  /** Picks up to k targets in range by the tower's mode into candE; returns the count. */
  private targets(t: TowerX, k: number): number {
    const tiles = t.tiles, start = this.bStart, items = this.bItems;
    const r2 = t.s.range * t.s.range;
    const ce = this.candE, cs = this.candS;
    const mode = t.mode;
    let n = 0;
    for (let ii = 0; ii < tiles.length; ii++) {
      const ti = tiles[ii];
      for (let p = start[ti], end = start[ti + 1]; p < end; p++) {
        const e = items[p];
        if (!e.alive) continue;
        const dx = e.x - t.x, dy = e.y - t.y;
        if (dx * dx + dy * dy > r2) continue;
        const score = mode === 'first' ? e.d : mode === 'last' ? -e.d : e.hp + e.shield;
        if (n < k) {
          let j = n++;
          while (j > 0 && cs[j - 1] < score) { cs[j] = cs[j - 1]; ce[j] = ce[j - 1]; j--; }
          cs[j] = score; ce[j] = e;
        } else if (score > cs[n - 1]) {
          let j = n - 1;
          while (j > 0 && cs[j - 1] < score) { cs[j] = cs[j - 1]; ce[j] = ce[j - 1]; j--; }
          cs[j] = score; ce[j] = e;
        }
      }
    }
    return n;
  }

  /** Fires once if there is a target. Returns false when nothing is in range. */
  private fire(t: TowerX): boolean {
    switch (t.type) {
      case 'shooter': return this.firePulse(t);
      case 'bombard': return this.fireLob(t, 'bombard');
      case 'plague': return this.fireLob(t, 'plague');
      case 'snare': return this.fireCryo(t);
      case 'storm': return this.fireTesla(t);
      case 'marksman': return this.fireLance(t);
      default: return false;
    }
  }

  private fired(t: TowerX, e: EnemyX): void {
    t.aim = e;
    t.angle = Math.atan2(e.y - t.y, e.x - t.x);
    t.recoil = 1;
    this.fx.towerEvent(t, 'fire');
  }

  private firePulse(t: TowerX): boolean {
    const n = this.targets(t, 1 + t.s.multi);
    if (n === 0) return false;
    this.fired(t, this.candE[0]);
    const color = t.def.color;
    for (let k = 0; k < n; k++) {
      const e = this.candE[k];
      this.fx.tracer(t.x, t.y, e.x, e.y, color);
      this.hurt(e, t.s.dmg, t, F_CRIT);
    }
    this.sfx('pulse');
    return true;
  }

  private fireLob(t: TowerX, kind: 'bombard' | 'plague'): boolean {
    const n = this.targets(t, 1);
    if (n === 0) return false;
    const e = this.candE[0];
    this.fired(t, e);
    // lead the target so the shell lands where it will be
    const p = this.path.at(Math.min(this.path.len, e.d + this.speedOf(e) * SHELL_FLIGHT), e.off, this.pt);
    const s = this.shellPool.pop() ?? ({} as ShellX);
    s.kind = kind; s.x0 = t.x; s.y0 = t.y; s.x1 = p.x; s.y1 = p.y;
    s.t0 = this.time; s.dur = SHELL_FLIGHT; s.radius = t.s.radius;
    s.src = t; s.dmg = t.s.dmg; s.dur2 = t.s.dur;
    s.look = kind === 'plague' ? 'glob' : 'shell'; s.age = t.age; s.size = 1; s.high = 1; // STUB(sim-core): SHOT_LOOK by form
    s.gen = 0; s.aim = null; s.tag = 0; s.sub = 12;
    this.shells.push(s);
    this.sfx(kind === 'bombard' ? 'nova_fire' : 'venom');
    return true;
  }

  private shellStep(): void {
    const list = this.shells;
    let i = 0;
    while (i < list.length) {
      const s = list[i];
      if (this.time < s.t0 + s.dur) { i++; continue; }
      if (s.kind === 'bombard') {
        const n = this.query(s.x1, s.y1, s.radius, true);
        const f = splashScale(n);
        for (let k = 0; k < n; k++) this.hurt(this.qb[k], s.dmg * f, s.src, F_CRIT);
        this.fx.blast(s.x1, s.y1, s.radius, s.src.def.color);
        this.sfx('nova_hit');
      } else {
        this.landPool(s);
      }
      list[i] = list[list.length - 1];
      list.pop();
      this.shellPool.push(s);
    }
  }

  /**
   * A Plague glob landing on (most of) an existing pool refreshes and tops up that pool instead of adding
   * another; past MAX_ZONES the pool closest to drying up is recycled. Same damage on the lane, far fewer zones.
   */
  private landPool(s: ShellX): void {
    const until = this.time + s.dur2;
    let soonest: ZoneX | null = null;
    for (const o of this.zones) {
      const dx = o.x - s.x1, dy = o.y - s.y1;
      const near = Math.min(o.r, s.radius) * 0.6;
      if (dx * dx + dy * dy <= near * near) {
        // stack like separate overlapping pools would: the old pool's share decays with its remaining time
        const left = Math.max(0, o.until - this.time) / Math.max(0.01, s.dur2);
        o.dps = s.dmg + o.dps * Math.min(1, left);
        if (s.dmg >= o.base) { o.base = s.dmg; o.src = s.src; }
        if (s.radius > o.r) o.r = s.radius;
        if (until > o.until) o.until = until;
        return;
      }
      if (!soonest || o.until < soonest.until) soonest = o;
    }
    let z: ZoneX;
    if (this.zones.length >= MAX_ZONES && soonest) z = soonest;
    else { z = this.zonePool.pop() ?? ({} as ZoneX); this.zones.push(z); }
    z.x = s.x1; z.y = s.y1; z.r = s.radius; z.born = this.time; z.until = until;
    z.src = s.src; z.dps = s.dmg; z.base = s.dmg; z.tick = 0;
    z.kind = 'pool'; z.x1 = s.x1; z.y1 = s.y1; z.fam = s.src.type; z.d = -1; z.r0 = s.radius; z.follow = null; z.inside = 0;
  }

  private zoneStep(): void {
    const list = this.zones;
    let i = 0;
    while (i < list.length) {
      const z = list[i];
      if (this.time >= z.until) {
        list[i] = list[list.length - 1];
        list.pop();
        this.zonePool.push(z);
        continue;
      }
      i++;
      if (this.time < z.born + z.tick * 0.25) continue;
      z.tick++;
      const n = this.query(z.x, z.y, z.r, true);
      const until = this.time + POISON_LINGER;
      const f = splashScale(n);
      for (let k = 0; k < n; k++) {
        const e = this.qb[k];
        if (e.poison <= z.base) { e.poison = z.base; e.poisonSrc = z.src; }
        if (e.poisonUntil < until) e.poisonUntil = until;
        this.hurt(e, z.dps * 0.25 * f, z.src, F_PIERCE | (k < 3 ? 0 : F_QUIET));
      }
    }
  }

  private fireCryo(t: TowerX): boolean {
    const n = this.inRange(t);
    if (n === 0) return false;
    const s = t.s;
    const freeze = this.mods.t.snare.freeze;
    const f = splashScale(n);
    this.fired(t, this.qb[0]);
    // copy hits into candE-free iteration: hurt never queries, so qb stays valid
    for (let k = 0; k < n; k++) {
      const e = this.qb[k];
      this.slowE(e, s.slow, s.dur);
      // a thawed enemy cannot be frozen again for FREEZE_IMMUNE seconds, so it is never held still for good
      if (freeze > 0 && !e.boss && this.time >= e.frozenUntil + FREEZE_IMMUNE && this.rnd() < freeze) e.frozenUntil = this.time + FREEZE_TIME;
      this.hurt(e, s.dmg * f, t, F_CRIT | (k < 4 ? 0 : F_QUIET));
    }
    this.fx.ring(t.x, t.y, s.range, t.def.color);
    this.sfx('cryo');
    return true;
  }

  /** All alive enemies in a tower's range into qb. */
  private inRange(t: TowerX): number {
    const tiles = t.tiles, start = this.bStart, items = this.bItems, qb = this.qb;
    const r2 = t.s.range * t.s.range;
    let n = 0;
    for (let ii = 0; ii < tiles.length; ii++) {
      const ti = tiles[ii];
      for (let p = start[ti], end = start[ti + 1]; p < end; p++) {
        const e = items[p];
        if (!e.alive) continue;
        const dx = e.x - t.x, dy = e.y - t.y;
        if (dx * dx + dy * dy <= r2) qb[n++] = e;
      }
    }
    return n;
  }

  private fireTesla(t: TowerX): boolean {
    const n = this.targets(t, 1);
    if (n === 0) return false;
    let cur = this.candE[0];
    this.fired(t, cur);
    const mark = ++this.shotMark;
    const pts: number[] = [t.x, t.y, cur.x, cur.y];
    let dmg = t.s.dmg;
    let f = 1;
    cur.mark = mark;
    // collect the chain first (queries), then apply damage
    const chain = this.candE;
    chain[0] = cur;
    let len = 1;
    for (let j = 0; j < t.s.chain; j++) {
      const m = this.query(cur.x, cur.y, TESLA_JUMP, false);
      let best: EnemyX | null = null;
      let bd = Infinity;
      for (let k = 0; k < m; k++) {
        const o = this.qb[k];
        if (o.mark === mark) continue;
        const dx = o.x - cur.x, dy = o.y - cur.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bd) { bd = d2; best = o; }
      }
      if (!best) break;
      best.mark = mark;
      chain[len++] = best;
      pts.push(best.x, best.y);
      cur = best;
    }
    for (let k = 0; k < len; k++) {
      this.hurt(chain[k], dmg * f, t, F_CRIT);
      f = Math.max(0.3, f * 0.85);
    }
    this.fx.bolt(pts, t.def.color);
    this.sfx('tesla');
    return true;
  }

  private fireLance(t: TowerX): boolean {
    const n = this.targets(t, 1);
    if (n === 0) return false;
    const e = this.candE[0];
    this.fired(t, e);
    let dx = e.x - t.x, dy = e.y - t.y;
    const l = Math.hypot(dx, dy) || 1;
    dx /= l; dy /= l;
    const range = t.s.range;
    const x1 = t.x + dx * range, y1 = t.y + dy * range;
    const half = t.s.width / 2;
    const tiles = t.tiles, start = this.bStart, items = this.bItems;
    let m = 0;
    for (let ii = 0; ii < tiles.length; ii++) {
      const ti = tiles[ii];
      for (let p = start[ti], end = start[ti + 1]; p < end; p++) {
        const o = items[p];
        if (!o.alive) continue;
        const ox = o.x - t.x, oy = o.y - t.y;
        const along = ox * dx + oy * dy;
        if (along < 0 || along > range + o.r) continue;
        const perp = Math.abs(ox * dy - oy * dx);
        if (perp <= half + o.r) this.qb[m++] = o;
      }
    }
    const f = splashScale(m);
    for (let k = 0; k < m; k++) this.hurt(this.qb[k], t.s.dmg * f, t, F_CRIT | (k < 4 ? 0 : F_QUIET));
    this.fx.beam(t.x, t.y, x1, y1, t.s.width, t.def.color);
    this.sfx('lance');
    return true;
  }
}

/**
 * Area hits (Bombard, Snare, Marksman, Plague pools, Chain Reaction) do full damage to up to SPLASH_SOFTCAP enemies;
 * past that each target takes sqrt(SPLASH_SOFTCAP / n) of it, so the total keeps growing (with sqrt n)
 * but a dense swarm does not multiply area damage without limit.
 */
function splashScale(n: number): number { return n <= SPLASH_SOFTCAP ? 1 : Math.sqrt(SPLASH_SOFTCAP / n); }

/** Mk tier (0 = Mk I) for a tower whose three track levels add up to `levels`. */
export function tierOf(levels: number): number {
  let n = 0;
  for (const a of TIER_AT) if (levels >= a) n++;
  return n;
}

function emptyStats(): TowerStats {
  return {
    dmg: 0, rate: 0, range: 0, crit: 0, radius: 0, slow: 0, dur: 0, chain: 0, width: 0, multi: 0,
    buffDmg: 0, buffRate: 0, income: 0, bounty: 0,
    minRange: 0, bigFirst: 0, falloff: SPLASH_SOFTCAP, linger: POISON_LINGER, jump: TESLA_JUMP,
  };
}

