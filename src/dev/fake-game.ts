// DEV ONLY: a small stand-in for `Game` so the UI can be run and screenshotted before (or
// independently of) the real simulation. Loaded by main.ts only with `?fake=1` in dev builds.
// `&scene=mid|perk|over|boss` jumps straight into a prepared state for screenshots.
import { ENEMIES, PERKS, TOWERS, TOWER_ORDER, makeWave } from '../config';
import { buildPath } from '../path';
import { enemyAgeFields, towerAgeFields } from '../data/entity';
import type {
  AdvanceQuote, AgeIx, BoostInfo, Enemy, EnemyDef, FxSink, GameApi, GameEvent, GameOptions, Mods, Path, PathIx, PathPoint,
  PerkDef, PickCard, RunStats, Shell, SfxSink, TargetMode, Tower, TowerDef, TowerId, TowerStats, Track, UpgradeQuote, WaveDef, Zone,
} from '../types';
import { COLS, ROWS } from '../config';

const DEFS = TOWERS as unknown as Record<TowerId, TowerDef>;
const EDEFS = ENEMIES as unknown as Record<string, EnemyDef>;
const ORDER = TOWER_ORDER as TowerId[];
const PERK_LIST = PERKS as unknown as PerkDef[];
const makeWaveT = makeWave as unknown as (w: number) => WaveDef;

function stats(def: TowerDef, lv: [number, number, number], tier: number): TowerStats {
  const b = def.base as Partial<TowerStats>;
  return {
    dmg: (b.dmg ?? 0) * Math.pow(1.22, lv[0]) * (1 + 0.25 * tier), rate: (b.rate ?? 1) * Math.pow(1.09, lv[1]),
    range: b.range ?? 2, crit: 0.05 * lv[2], radius: b.radius ?? 0, slow: b.slow ?? 0, dur: b.dur ?? 0,
    chain: b.chain ?? 0, width: b.width ?? 0, multi: 0, buffDmg: (b.buffDmg ?? 0) * (1 + 0.3 * lv[0]),
    buffRate: (b.buffRate ?? 0) * (1 + 0.3 * lv[1]), income: (b.income ?? 0) * Math.pow(1.2, lv[0]), bounty: 0,
  };
}

export class FakeGame implements GameApi {
  time = 0;
  towers: Tower[] = [];
  enemies: Enemy[] = [];
  shells: Shell[] = [];
  zones: Zone[] = [];
  path: Path;
  lives = 20;
  maxLives = 20;
  wave = 0;
  over = false;
  worldAge: AgeIx = 0;
  worldAgeAt = -1;
  wavesToAdvance = Infinity;
  techLevel: AgeIx = 0;
  pendingEpic = 0;
  picksWaiting = 0;
  gold = 250;
  level = 1;
  xp = 0;
  xpNext = 16;
  pendingPerks = 0;
  started = false;
  nextWaveIn = Infinity;
  mods = {} as Mods;
  perks = new Map<string, number>();
  stats: RunStats;

  private fx?: FxSink;
  private sfx?: SfxSink;
  private nid = 1;
  private queue: { t: number; type: string }[] = [];
  private waveT = 0;
  private choices: PerkDef[] = [];
  private pt: PathPoint = { x: 0, y: 0, hx: 0, hy: 0 };

  constructor(opts: GameOptions = {}) {
    this.fx = opts.fx;
    this.sfx = opts.sfx;
    this.path = buildPath() as unknown as Path;
    const by = {} as RunStats['byTower'];
    for (const t of ORDER) by[t] = { dealt: 0, kills: 0, built: 0 };
    this.stats = { kills: 0, leaked: 0, goldEarned: 0, dealt: 0, bestHit: 0, byTower: by };
    this.gold += 60 * (opts.meta?.start ?? 0);
    const scene = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('scene') : null;
    if (scene) this.scene(scene);
  }

  private scene(s: string): void {
    this.gold = 5400;
    const place: [TowerId, number, number][] = [
      ['shooter', 2, 3], ['bombard', 4, 3], ['snare', 6, 4], ['storm', 2, 6], ['marksman', 5, 6], ['plague', 7, 7],
      ['rally', 3, 9], ['treasury', 0, 12], ['shooter', 6, 9],
    ];
    for (const [t, c, r] of place) { this.gold += this.cost(t); this.build(t, c, r); }
    this.towers[0].lv = [7, 4, 2]; this.towers[0].tier = 1; this.towers[0].kills = 412;
    this.towers[0].s = stats(this.towers[0].def, this.towers[0].lv, 1);
    for (const t of this.towers) { t.dealt = 500 + t.id * 3000; this.stats.byTower[t.type].dealt += t.dealt; }
    this.started = true;
    this.wave = s === 'boss' ? 19 : 12;
    this.level = 9; this.xp = 40; this.xpNext = 70;
    this.lives = 17;
    this.sendWave();
    this.nextWaveIn = 14;
    for (let i = 0; i < 400; i++) this.step(1 / 60);
    if (s === 'perk') { this.pendingPerks = 1; this.choices = []; }
    if (s === 'over') { this.lives = 0; this.over = true; this.stats.kills = 3812; this.time = 754; }
  }

  step(dt: number): void {
    if (this.over || this.pendingPerks > 0) return;
    this.time += dt;
    if (this.started) {
      this.nextWaveIn -= dt;
      if (this.nextWaveIn <= 0) this.sendWave();
    }
    this.waveT += dt;
    while (this.queue.length && this.queue[0].t <= this.waveT) this.spawn(this.queue.shift()!.type);
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const slowed = this.time < e.slowUntil ? 1 - e.slow : 1;
      e.d += e.speed * slowed * dt;
      e.flash = Math.max(0, e.flash - dt * 6);
      if (e.d >= this.path.len) {
        e.alive = false;
        this.lives -= e.def.lives || 1;
        this.stats.leaked++;
        this.fx?.leak(e);
        this.sfx?.('leak');
        if (this.lives <= 0) { this.lives = 0; this.over = true; this.sfx?.('gameover'); }
        continue;
      }
      this.path.at(e.d, e.off, this.pt);
      e.x = this.pt.x; e.y = this.pt.y; e.hx = this.pt.hx; e.hy = this.pt.hy;
    }
    for (const t of this.towers) {
      t.recoil = Math.max(0, t.recoil - dt * 5);
      t.cd -= dt;
      if (t.type === 'treasury') {
        if (t.cd <= 0) { t.cd = 1 / t.s.rate; this.gold += t.s.income; this.fx?.text(t.x, t.y - 0.4, `+${Math.round(t.s.income)}`, 'gold'); }
        continue;
      }
      if (t.type === 'rally' || t.cd > 0) continue;
      let best: Enemy | null = null;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        if ((e.x - t.x) ** 2 + (e.y - t.y) ** 2 > t.s.range ** 2) continue;
        if (!best || e.d > best.d) best = e;
      }
      if (!best) continue;
      t.cd = 1 / t.s.rate;
      t.recoil = 1;
      t.angle = Math.atan2(best.y - t.y, best.x - t.x);
      this.fx?.tracer(t.x, t.y, best.x, best.y, t.def.color);
      if (t.type === 'snare') { best.slow = 0.4; best.slowUntil = this.time + 1.5; }
      this.hurt(best, t.s.dmg, t);
    }
    if (this.enemies.length > 64) this.enemies = this.enemies.filter((e) => e.alive);
  }

  private hurt(e: Enemy, dmg: number, t: Tower): void {
    e.hp -= dmg; e.flash = 1;
    t.dealt += dmg; this.stats.dealt += dmg; this.stats.byTower[t.type].dealt += dmg;
    if (e.hp > 0) return;
    e.alive = false;
    t.kills++; this.stats.kills++; this.stats.byTower[t.type].kills++;
    this.gold += e.gold; this.stats.goldEarned += e.gold;
    this.fx?.death(e);
    this.sfx?.('kill');
    this.xp += e.xp;
    while (this.xp >= this.xpNext) {
      this.xp -= this.xpNext; this.level++; this.xpNext = Math.round(this.xpNext * 1.25); this.pendingPerks++;
      this.sfx?.('levelup');
    }
  }

  private spawn(type: string): void {
    const def = EDEFS[type];
    const hp = def.hp * Math.pow(1.12, this.wave - 1);
    const e: Enemy = {
      id: this.nid++, type: def.id ?? (type as Enemy['type']), def, wave: this.wave, d: 0, off: (Math.random() - 0.5) * 0.5,
      x: 0, y: 0, hx: 0, hy: 1, r: def.r, hp, maxHp: hp, shield: 0, maxShield: 0, armor: 0,
      speed: def.speed, slow: 0, slowUntil: 0, frozenUntil: 0, poison: 0, poisonUntil: 0, flash: 0,
      alive: true, boss: !!def.boss, gold: def.gold * 2, xp: def.xp, ...enemyAgeFields(0, 0, hp),
    };
    e.type = type as Enemy['type'];
    this.path.at(0, e.off, this.pt);
    e.x = this.pt.x; e.y = this.pt.y;
    this.enemies.push(e);
  }

  private sendWave(): void {
    this.wave++;
    const w = makeWaveT(this.wave);
    this.queue = w.spawns.map((s) => ({ t: s.t, type: s.type }));
    this.waveT = 0;
    this.nextWaveIn = w.dur + 7;
    this.gold += Math.round(w.gold * 0.3);
    this.sfx?.('wave');
  }

  canBuild(c: number, r: number): boolean {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return false;
    return !this.path.blocked[r * COLS + c] && !this.towerAt(c, r);
  }
  towerAt(c: number, r: number): Tower | null {
    return this.towers.find((t) => t.c === c && t.r === r) ?? null;
  }
  cost(type: TowerId): number {
    const n = this.towers.filter((t) => t.type === type).length;
    return Math.round(DEFS[type].cost * Math.pow(1.12, n));
  }
  build(type: TowerId, c: number, r: number): Tower | null {
    const price = this.cost(type);
    if (!this.canBuild(c, r) || this.gold < price) return null;
    this.gold -= price;
    const def = DEFS[type];
    const t: Tower = {
      id: this.nid++, type, def, c, r, x: c + 0.5, y: r + 0.5, lv: [0, 0, 0], tier: 0, spent: price,
      mode: 'first', s: stats(def, [0, 0, 0], 0), angle: -Math.PI / 2, cd: 0, charge: 0, recoil: 0,
      buffed: false, kills: 0, dealt: 0, born: this.time, tierAt: -1, ...towerAgeFields(type),
    };
    this.towers.push(t);
    this.stats.byTower[type].built++;
    this.fx?.towerEvent(t, 'place');
    return t;
  }
  private levelCost(t: Tower, k: Track, lv: number): number {
    const tr = t.def.tracks[k];
    return Math.round(tr.cost * Math.pow(tr.growth, lv));
  }
  // ---- ages and abilities: inert stubs (the fake game does not simulate them) ----
  isUnlocked(): boolean { return true; }
  modes(t: Tower): TargetMode[] { return t.type === 'snare' || t.type === 'rally' || t.type === 'treasury' ? [] : ['first', 'strong', 'last']; }
  advanceQuote(): AdvanceQuote { return { ready: false, toAge: -1, toForm: null, cost: 0, fullCost: 0, afford: false }; }
  advance(_t: Tower, _p: PathIx | null): boolean { return false; }
  pick(): boolean { return false; }
  canChangePick(): boolean { return false; }
  changePick(): boolean { return false; }
  pickOffer(): PickCard[] { return []; }
  boostInfo(): BoostInfo { return { rallyId: 0, dmg: 0, rate: 0, rangeAdd: 0, cool: 1, pay: 1, notes: [] }; }
  epicChoices(): PerkDef[] { return []; }
  pickEpic(): void {}
  takeEvents(): GameEvent[] { return []; }

  upgradeQuote(t: Tower, k: Track, count: number): UpgradeQuote {
    const tr = t.def.tracks[k];
    if (t.lv[k] >= tr.max) return { levels: 0, cost: 0, maxed: true, needAdvance: false, leftInAge: Infinity };
    let levels = 0, cost = 0, g = this.gold;
    for (let lv = t.lv[k]; lv < tr.max && levels < count; lv++) {
      const c = this.levelCost(t, k, lv);
      if (c > g) break;
      g -= c; cost += c; levels++;
    }
    if (levels === 0) cost = this.levelCost(t, k, t.lv[k]);
    return { levels, cost, maxed: false, needAdvance: false, leftInAge: Infinity };
  }
  upgrade(t: Tower, k: Track, count: number): number {
    const q = this.upgradeQuote(t, k, count);
    if (q.levels === 0) return 0;
    this.gold -= q.cost;
    t.spent += q.cost;
    t.lv[k] += q.levels;
    const total = t.lv[0] + t.lv[1] + t.lv[2];
    const tier = [6, 15, 28, 45, 70, 100].filter((n) => total >= n).length;
    if (tier > t.tier) { t.tier = tier; t.tierAt = this.time; this.sfx?.('evolve'); this.fx?.towerEvent(t, 'tier'); }
    else this.fx?.towerEvent(t, 'upgrade');
    t.s = stats(t.def, t.lv, t.tier);
    return q.levels;
  }
  sellValue(t: Tower): number { return Math.floor(t.spent * 0.7); }
  sell(t: Tower): number {
    const v = this.sellValue(t);
    this.gold += v;
    this.towers = this.towers.filter((x) => x !== t);
    this.fx?.towerEvent(t, 'sell');
    return v;
  }
  setMode(t: Tower, mode: TargetMode): void { t.mode = mode; }
  dps(t: Tower): number { return t.type === 'rally' || t.type === 'treasury' ? 0 : t.s.dmg * t.s.rate; }
  start(): void { if (!this.started) { this.started = true; this.sendWave(); } }
  nextWave(): WaveDef { return makeWaveT(this.wave + 1); }
  callBonus(): number { return this.started ? Math.round(Math.max(0, this.nextWaveIn) * (2 + this.wave)) : 0; }
  callWave(): number {
    const b = this.callBonus();
    this.gold += b;
    this.sendWave();
    if (b > 0) this.sfx?.('bonus');
    return b;
  }
  perkChoices(): PerkDef[] {
    if (this.pendingPerks <= 0) return [];
    if (!this.choices.length) {
      const pool = PERK_LIST.filter((p) => (p.max == null || (this.perks.get(p.id) ?? 0) < p.max));
      const out: PerkDef[] = [];
      while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
      this.choices = out;
    }
    return this.choices;
  }
  pickPerk(id: string): void {
    if (this.pendingPerks <= 0) return;
    this.perks.set(id, (this.perks.get(id) ?? 0) + 1);
    if (id === 'lives') this.lives += 5;
    this.pendingPerks--;
    this.choices = [];
  }
}
