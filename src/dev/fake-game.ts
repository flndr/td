// DEV ONLY: a small stand-in for `Game` so the UI can be run and screenshotted before (or
// independently of) the real simulation. Loaded by main.ts only with `?fake=1` in dev builds.
// It implements the ages contract with simple rules (five upgrades per age, advance, picks, change,
// tech level and unlocks, epic perks, world age every 30 waves) so every UI state can be reached.
// `&scene=mid|perk|over|boss|ages|late|world` jumps straight into a prepared state for screenshots:
//   ages:  Stone tech, a Shooter at 5/5, a Bombard at 3/5, locked families, two level-ups waiting
//   late:  Industrial tech, every family on the board, banked picks, a showpiece, a Rally boosting
//   world: wave 30 out, the world changes age in a few seconds
import { ENEMIES, PERKS, TOWERS, TOWER_ORDER, makeWave } from '../config';
import { buildPath } from '../path';
import { enemyAgeFields, towerAgeFields } from '../data/entity';
import { FAMILIES, UPGRADES_PER_AGE, WORLD_CLOCK, clockAgeOfWave, clockIsAgeBossWave, clockLastWave, formId } from '../data/ages';
import { FAMILY_ABILITIES, tierAt } from '../data/abilities';
import { TM_PICK, TM_SHOWPIECE } from '../data/marks';
import { cardLine } from '../abilities/cards';
import type { MoveQuote, WorldClock,
  AdvanceQuote, AgeIx, BoostInfo, Enemy, EnemyDef, FxSink, GameApi, GameEvent, GameOptions, Mods, Path, PathIx, PathPoint,
  PerkDef, PickCard, RunStats, Shell, SfxSink, StatView, TargetMode, Tower, TowerDef, TowerId, TowerStats, Track, UpgradeQuote,
  WaveDef, Zone,
} from '../types';
import { COLS, ROWS, SCENERY_TILES } from '../config';

const SCENERY = new Set(SCENERY_TILES.map(([c, r]) => r * COLS + c));

const DEFS = TOWERS as unknown as Record<TowerId, TowerDef>;
const EDEFS = ENEMIES as unknown as Record<string, EnemyDef>;
const ORDER = TOWER_ORDER as TowerId[];
const PERK_LIST = PERKS as unknown as PerkDef[];
const makeWaveT = makeWave as unknown as (w: number) => WaveDef;

function pathLen(type: TowerId, p: number): number { return FAMILY_ABILITIES[type].paths[p].tiers.length; }

function stats(t: Pick<Tower, 'def' | 'type' | 'lv' | 'age' | 'paths'>, ageOverride?: number): TowerStats {
  const def = t.def; const lv = t.lv;
  const steps = (ageOverride ?? t.age) - FAMILIES[t.type].firstAge;
  const tiers = t.paths[0] + t.paths[1] + t.paths[2];
  const b = def.base as Partial<TowerStats>;
  const k = Math.pow(2, steps) * (1 + 0.15 * tiers);
  return {
    dmg: (b.dmg ?? 0) * Math.pow(1.22, lv[0]) * k, rate: (b.rate ?? 1) * Math.pow(1.09, lv[1]),
    range: b.range ?? 2, crit: 0.05 * lv[2], radius: b.radius ?? 0, slow: b.slow ?? 0, dur: b.dur ?? 0,
    chain: b.chain ?? 0, width: b.width ?? 0, multi: t.type === 'shooter' ? t.paths[0] : 0,
    buffDmg: (b.buffDmg ?? 0) * (1 + 0.3 * lv[0]) * Math.pow(1.5, steps), buffRate: (b.buffRate ?? 0) * (1 + 0.3 * lv[1]),
    income: (b.income ?? 0) * Math.pow(1.2, lv[0]) * Math.pow(1.6, steps), bounty: 0,
    minRange: 0, bigFirst: t.type === 'marksman' && t.paths[1] >= 2 ? 1 : 0, falloff: 8, linger: 2, jump: 1.6,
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
  /** The world clock, as the real game takes it from GameOptions.clock. */
  private clock: WorldClock = WORLD_CLOCK;
  worldAgeAt = -1;
  techLevel: AgeIx = 0;
  pendingEpic = 0;
  gold = 250;
  level = 1;
  xp = 0;
  xpNext = 16;
  pendingPerks = 0;
  started = false;
  nextWaveIn = Infinity;
  canCall = true;
  mods = {} as Mods;
  perks = new Map<string, number>();
  stats: RunStats;

  private fx?: FxSink;
  private sfx?: SfxSink;
  private nid = 1;
  private queue: { t: number; type: string }[] = [];
  private waveT = 0;
  private choices: PerkDef[] = [];
  private epics: PerkDef[] = [];
  private events: GameEvent[] = [];
  private pt: PathPoint = { x: 0, y: 0, hx: 0, hy: 0 };

  constructor(opts: GameOptions = {}) {
    this.clock = opts.clock ?? WORLD_CLOCK;
    this.worldAge = this.clock.firstAge;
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

  get wavesToAdvance(): number {
    if (this.worldAge >= 5) return Infinity;
    return Math.max(0, clockLastWave(this.clock, this.worldAge) - this.wave);
  }
  get picksWaiting(): number { let n = 0; for (const t of this.towers) n += t.pendingPicks; return n; }
  get inGap(): boolean { return this.queue.length === 0 && !this.enemies.some((e) => e.alive); }

  private place(type: TowerId, c: number, r: number, o: { age?: number; lv?: [number, number, number]; ageUps?: number; paths?: [number, number, number]; pending?: number } = {}): Tower {
    const t = this.build(type, c, r, true)!;
    t.age = (o.age ?? t.age) as AgeIx;
    t.form = formId(type, t.age);
    if (o.lv) t.lv = o.lv;
    t.ageUps = o.ageUps ?? 0;
    if (o.paths) t.paths = o.paths;
    t.pendingPicks = o.pending ?? 0;
    this.refresh(t);
    return t;
  }

  private scene(s: string): void {
    this.gold = 5400;
    if (s === 'ages' || s === 'late' || s === 'world') { this.agesScene(s); return; }
    const place: [TowerId, number, number][] = [
      ['shooter', 2, 3], ['bombard', 4, 3], ['snare', 6, 4], ['storm', 2, 6], ['marksman', 5, 6], ['plague', 7, 7],
      ['rally', 3, 9], ['treasury', 2, 12], ['shooter', 6, 9],
    ];
    this.techLevel = 3;
    for (const [t, c, r] of place) this.place(t, c, r);
    this.towers[0].lv = [7, 4, 2]; this.towers[0].kills = 412; this.towers[0].ageUps = 5;
    this.refresh(this.towers[0]);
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
    this.events = [];
  }

  private agesScene(s: string): void {
    if (s === 'ages') {
      this.place('shooter', 2, 3, { lv: [3, 2, 0], ageUps: 5 });
      this.place('bombard', 4, 3, { lv: [2, 1, 0], ageUps: 3 });
      this.place('snare', 6, 4, { lv: [1, 0, 0], ageUps: 1 });
      this.place('treasury', 2, 12);
      this.wave = 12; this.level = 6; this.xp = 20; this.xpNext = 60;
      this.pendingPerks = 2;
    } else if (s === 'late') {
      this.techLevel = 3;
      this.place('shooter', 2, 3, { age: 3, lv: [14, 6, 3], ageUps: 5, paths: [2, 0, 1] });
      this.place('bombard', 4, 3, { age: 2, lv: [9, 3, 2], ageUps: 2, paths: [1, 1, 0], pending: 1 });
      this.place('snare', 6, 4, { age: 2, lv: [6, 2, 1], ageUps: 4, paths: [0, 0, 2] });
      this.place('storm', 2, 6, { age: 3, lv: [2, 0, 0], ageUps: 2, pending: 1 });
      this.place('marksman', 5, 6, { age: 3, lv: [8, 4, 1], ageUps: 5, paths: [0, 3, 0] });
      this.place('plague', 7, 7, { age: 2, lv: [1, 0, 0], ageUps: 1, paths: [1, 0, 0] });
      this.place('rally', 3, 9, { age: 2, lv: [4, 2, 0], ageUps: 3, paths: [1, 1, 0] });
      this.place('treasury', 2, 12, { age: 3, lv: [10, 5, 3], ageUps: 1, paths: [0, 0, 3] });
      this.place('shooter', 6, 9, { age: 5, lv: [40, 12, 15], ageUps: 9, paths: [5, 0, 0] });
      this.wave = 88; this.worldAge = 2; this.level = 31; this.xp = 200; this.xpNext = 900;
      this.pendingPerks = 1;
    } else {
      this.place('shooter', 2, 3, { lv: [6, 2, 2], ageUps: 5 });
      this.place('bombard', 4, 3, { lv: [5, 1, 0], ageUps: 5 });
      this.wave = 29; this.level = 14; this.xp = 20; this.xpNext = 140;
    }
    for (const t of this.towers) { t.dealt = 500 + t.id * 3000; t.kills = 20 * t.id; this.stats.byTower[t.type].dealt += t.dealt; }
    this.started = true;
    this.lives = 17;
    this.sendWave();
    this.nextWaveIn = 99;
    for (let i = 0; i < 300; i++) this.step(1 / 60);
    this.nextWaveIn = s === 'world' ? 4 : 20;
    this.events = [];
  }

  private refresh(t: Tower): void {
    t.s = stats(t);
    let m = 0;
    if (t.pendingPicks > 0) m |= TM_PICK;
    for (let p = 0; p < 3; p++) if (t.paths[p] >= pathLen(t.type, p)) m |= TM_SHOWPIECE;
    t.marks = m;
    t.buffed = false;
  }

  step(dt: number): void {
    if (this.over) return;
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
      e.walk = e.d;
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
    const age = clockAgeOfWave(this.clock, this.wave);
    const e: Enemy = {
      id: this.nid++, type: def.id ?? (type as Enemy['type']), def, wave: this.wave, d: 0, off: (Math.random() - 0.5) * 0.5,
      x: 0, y: 0, hx: 0, hy: 1, r: def.r, hp, maxHp: hp, shield: 0, maxShield: 0, armor: 0,
      speed: def.speed, slow: 0, slowUntil: 0, frozenUntil: 0, poison: 0, poisonUntil: 0, flash: 0,
      alive: true, boss: !!def.boss, gold: def.gold * 2, xp: def.xp, ...enemyAgeFields(age, 0, hp),
    };
    e.type = type as Enemy['type'];
    this.path.at(0, e.off, this.pt);
    e.x = this.pt.x; e.y = this.pt.y;
    this.enemies.push(e);
  }

  private sendWave(): void {
    this.wave++;
    // Simplified world advance: the first wave of a new age moves the world (the real game advances when
    // the age-boss wave is resolved and holds the next wave until then).
    const age = clockAgeOfWave(this.clock, this.wave);
    if (age > this.worldAge) {
      this.worldAge = age;
      this.worldAgeAt = this.time;
      this.fx?.worldAge(age, this.wave - 1);
      this.events.push({ kind: 'worldAge', age, wave: this.wave - 1 });
    }
    if (clockIsAgeBossWave(this.clock, this.wave)) {
      this.events.push({ kind: 'ageBoss', age: this.worldAge, wave: this.wave });
    }
    const w = makeWaveT(this.wave);
    this.queue = w.spawns.map((s) => ({ t: s.t, type: s.type }));
    this.waveT = 0;
    this.nextWaveIn = w.dur + 7;
    this.gold += Math.round(w.gold * 0.3);
    this.sfx?.('wave');
  }

  canBuild(c: number, r: number): boolean {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return false;
    return !this.path.blocked[r * COLS + c] && !SCENERY.has(r * COLS + c) && !this.towerAt(c, r);
  }
  towerAt(c: number, r: number): Tower | null {
    return this.towers.find((t) => t.c === c && t.r === r) ?? null;
  }
  cost(type: TowerId): number {
    const n = this.towers.filter((t) => t.type === type).length;
    return Math.round(DEFS[type].cost * Math.pow(1.12, n));
  }
  build(type: TowerId, c: number, r: number, free = false): Tower | null {
    const price = free ? 0 : this.cost(type);
    if (!this.canBuild(c, r) || this.gold < price || (!free && !this.isUnlocked(type))) return null;
    this.gold -= price;
    const def = DEFS[type];
    const fam = FAMILIES[type];
    const t: Tower = {
      id: this.nid++, type, def, c, r, x: c + 0.5, y: r + 0.5, lv: [0, 0, 0], tier: 0, spent: price || def.cost,
      mode: 'first', s: undefined as unknown as TowerStats, angle: -Math.PI / 2, cd: 0, charge: 0, recoil: 0,
      buffed: false, kills: 0, dealt: 0, born: this.time, tierAt: -1, ...towerAgeFields(type, fam.firstAge),
    };
    if (fam.buildPick) {
      t.pendingPicks = 1;
      this.events.push({ kind: 'pick', towerId: t.id, reason: 'build' });
    }
    this.refresh(t);
    this.towers.push(t);
    this.stats.byTower[type].built++;
    this.fx?.towerEvent(t, 'place');
    return t;
  }
  private levelCost(t: Tower, k: Track, lv: number): number {
    const tr = t.def.tracks[k];
    return Math.round(tr.cost * Math.pow(tr.growth, lv));
  }

  // ---- ages and abilities (simple rules; see BUILD_PLAN.md section 4 for the real ones) ----
  isUnlocked(type: TowerId): boolean { return this.techLevel >= FAMILIES[type].unlockTech; }
  modes(t: Tower): TargetMode[] {
    switch (t.type) {
      case 'shooter': case 'marksman': return ['first', 'strong', 'last'];
      case 'bombard': case 'plague': case 'storm': return ['first', 'strong', 'last', 'thickest'];
      case 'snare': return t.paths[2] >= 2 ? ['first', 'strong', 'last', 'thickest'] : [];
      default: return [];
    }
  }
  private advanceCost(t: Tower): number {
    return Math.round(t.def.cost * 6 * Math.pow(2.4, t.age - FAMILIES[t.type].firstAge));
  }
  advanceQuote(t: Tower): AdvanceQuote {
    const ready = t.ageUps >= UPGRADES_PER_AGE && t.age < 5;
    if (!ready) return { ready: false, toAge: t.age < 5 ? ((t.age + 1) as AgeIx) : -1, toForm: null, cost: 0, fullCost: 0, afford: false };
    const cost = this.advanceCost(t);
    const toAge = (t.age + 1) as AgeIx;
    return { ready, toAge, toForm: formId(t.type, toAge), cost, fullCost: cost, afford: this.gold >= cost };
  }
  advance(t: Tower, path: PathIx | null): boolean {
    const q = this.advanceQuote(t);
    if (!q.ready || !q.afford) return false;
    if (path !== null && t.paths[path] >= pathLen(t.type, path)) return false;
    this.gold -= q.cost;
    t.spent += q.cost;
    t.age = (t.age + 1) as AgeIx;
    t.form = formId(t.type, t.age);
    t.ageUps = 0;
    t.advancedAt = this.time;
    if (path !== null) { t.paths[path]++; t.lastPick = path; t.lastPickWave = this.wave; }
    else { t.pendingPicks++; t.lastPick = -1; this.events.push({ kind: 'pick', towerId: t.id, reason: 'advance' }); }
    this.refresh(t);
    this.fx?.towerEvent(t, 'advance');
    if (t.age > this.techLevel) {
      this.techLevel = t.age;
      const unlocked = ORDER.filter((f) => FAMILIES[f].unlockTech === t.age);
      this.pendingEpic++;
      this.events.push({ kind: 'tech', age: t.age, unlocked }, { kind: 'epic', source: 'tech' });
    }
    return true;
  }
  pick(t: Tower, path: PathIx): boolean {
    if (t.pendingPicks <= 0 || t.paths[path] >= pathLen(t.type, path)) return false;
    t.pendingPicks--;
    t.paths[path]++;
    t.lastPick = path;
    t.lastPickWave = this.wave;
    this.refresh(t);
    this.fx?.towerEvent(t, 'pick');
    return true;
  }
  canChangePick(t: Tower): boolean { return t.lastPick >= 0 && this.wave === t.lastPickWave; }
  changePick(t: Tower, path: PathIx): boolean {
    if (!this.canChangePick(t) || path === t.lastPick || t.paths[path] >= pathLen(t.type, path)) return false;
    t.paths[t.lastPick as PathIx]--;
    t.paths[path]++;
    t.lastPick = path;
    this.refresh(t);
    this.fx?.towerEvent(t, 'pick');
    return true;
  }
  private view(t: Tower, s: TowerStats): StatView {
    const dps = t.type === 'rally' || t.type === 'treasury' ? 0 : s.dmg * s.rate * (1 + s.multi);
    return { ...s, dps };
  }
  pickOffer(t: Tower, forAdvance: boolean): PickCard[] {
    const before = this.view(t, t.s);
    const out: PickCard[] = [];
    for (let p = 0 as PathIx; p < 3; p = (p + 1) as PathIx) {
      const owned = t.paths[p];
      const id = tierAt(t.type, p, owned + 1);
      const paths = [t.paths[0], t.paths[1], t.paths[2]] as [number, number, number];
      if (id) paths[p]++;
      const after = this.view(t, stats({ ...t, paths }, forAdvance ? t.age + 1 : t.age));
      const vars: Record<string, number> = { ...(before as unknown as Record<string, number>), wave: this.wave, n_in_range: 6, n_towers: this.towers.length };
      out.push({ path: p, owned, tierId: id, numbers: id ? cardLine(id, vars) : '', before, after });
    }
    return out;
  }
  boostInfo(t: Tower): BoostInfo {
    let best: Tower | null = null;
    for (const o of this.towers) {
      if (o.type !== 'rally' || o === t) continue;
      if ((o.x - t.x) ** 2 + (o.y - t.y) ** 2 > o.s.range ** 2) continue;
      if (!best || o.s.buffDmg > best.s.buffDmg) best = o;
    }
    if (!best || t.type === 'rally') return { rallyId: 0, dmg: 0, rate: 0, rangeAdd: 0, cool: 1, pay: 1, notes: [] };
    return { rallyId: best.id, dmg: best.s.buffDmg, rate: best.s.buffRate, rangeAdd: best.paths[2] > 0 ? 0.5 : 0, cool: 1, pay: 1,
      notes: best.paths[0] > 0 ? ['Mentor x2'] : [] };
  }
  epicChoices(): PerkDef[] {
    if (this.pendingEpic <= 0) return [];
    if (!this.epics.length) {
      const pool = PERK_LIST.filter((p) => p.rarity === 2 && (p.max == null || (this.perks.get(p.id) ?? 0) < p.max));
      while (this.epics.length < 3 && pool.length) this.epics.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    }
    return this.epics;
  }
  pickEpic(id: string): void {
    if (this.pendingEpic <= 0) return;
    this.perks.set(id, (this.perks.get(id) ?? 0) + 1);
    this.pendingEpic--;
    this.epics = [];
  }
  takeEvents(): GameEvent[] { const e = this.events; this.events = []; return e; }

  upgradeQuote(t: Tower, k: Track, count: number): UpgradeQuote {
    const tr = t.def.tracks[k];
    const future = t.age >= 5;
    const left = future ? Infinity : UPGRADES_PER_AGE - t.ageUps;
    if (t.lv[k] >= tr.max) return { levels: 0, cost: 0, maxed: true, needAdvance: false, leftInAge: left };
    if (left <= 0) return { levels: 0, cost: 0, maxed: false, needAdvance: true, leftInAge: 0 };
    const want = Math.min(count, left);
    let levels = 0, cost = 0, g = this.gold;
    for (let lv = t.lv[k]; lv < tr.max && levels < want; lv++) {
      const c = this.levelCost(t, k, lv);
      if (c > g) break;
      g -= c; cost += c; levels++;
    }
    if (levels === 0) cost = this.levelCost(t, k, t.lv[k]);
    return { levels, cost, maxed: false, needAdvance: false, leftInAge: left };
  }
  upgrade(t: Tower, k: Track, count: number): number {
    const q = this.upgradeQuote(t, k, count);
    if (q.levels === 0) return 0;
    this.gold -= q.cost;
    t.spent += q.cost;
    t.lv[k] += q.levels;
    t.ageUps += q.levels;
    this.fx?.towerEvent(t, 'upgrade');
    this.refresh(t);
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
  // Move and swap, as in the real game: 10% of the gold spent (a swap: of the cheaper tower), rounded up.
  moveQuote(t: Tower, c: number, r: number): MoveQuote {
    const ok = !this.over && this.towers.includes(t) && (c !== t.c || r !== t.r) && this.canBuild(c, r);
    const cost = Math.ceil(t.spent * 0.1);
    return { ok, cost, afford: this.gold >= cost };
  }
  moveTower(t: Tower, c: number, r: number): boolean {
    const q = this.moveQuote(t, c, r);
    if (!q.ok || !q.afford) return false;
    this.gold -= q.cost;
    t.c = c; t.r = r; t.x = c + 0.5; t.y = r + 0.5; t.cd = Math.max(t.cd, 2);
    this.fx?.towerEvent(t, 'place');
    return true;
  }
  swapQuote(a: Tower, b: Tower): MoveQuote {
    const ok = !this.over && a !== b && this.towers.includes(a) && this.towers.includes(b);
    const cost = Math.ceil(Math.min(a.spent, b.spent) * 0.1);
    return { ok, cost, afford: this.gold >= cost };
  }
  swapTowers(a: Tower, b: Tower): boolean {
    const q = this.swapQuote(a, b);
    if (!q.ok || !q.afford) return false;
    this.gold -= q.cost;
    const { c, r } = a;
    a.c = b.c; a.r = b.r; a.x = a.c + 0.5; a.y = a.r + 0.5;
    b.c = c; b.r = r; b.x = c + 0.5; b.y = r + 0.5;
    a.cd = Math.max(a.cd, 2); b.cd = Math.max(b.cd, 2);
    this.fx?.towerEvent(a, 'place'); this.fx?.towerEvent(b, 'place');
    return true;
  }
  setMode(t: Tower, mode: TargetMode): void { t.mode = mode; }
  dps(t: Tower): number { return t.type === 'rally' || t.type === 'treasury' ? 0 : t.s.dmg * t.s.rate * (1 + t.s.multi); }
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
      const pool = PERK_LIST.filter((p) => p.rarity < 2 && (p.max == null || (this.perks.get(p.id) ?? 0) < p.max));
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
