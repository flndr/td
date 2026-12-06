// Data layer of the Enemies page. Every number is produced by the game at run time, never copied:
// - one enemy of each kind is spawned by the game's own spawnEnemy (through a cast, the way tests/helpers.ts
//   and the Tower Lab reach internals) with the wave's real WaveDef, at the lane entrance with a fixed lateral
//   offset, which is the game's "no spread" path; its health, shield, armour, speed, gold come straight from it;
// - the spread inside a wave (health range, elites, speed range) is applied with ENEMY_SPREAD, the same
//   constants spawnEnemy uses; leak cost is the kind's `lives` x AGE_BOSS.lives for the age boss (game.leak);
// - what a wave contains is makeWaveFor(w, CLOCK), the function the game sends waves with.
// The page shows the MACHINE game's world: every age, wave boundary, health and gold figure is on the clock
// the machine game runs (CLOCK_MASTERY: the world starts in the Industrial Age; the age length is read from it),
// and the calculator Game is made with that clock, so machine mode's own enemy curves apply.
// Pure: no DOM. tests/site_enemies.test.ts checks it against a real machine-clock Game sending real waves.
import { Game } from '../../game';
import { ENEMIES, ENEMY_SPREAD, PACK, UNLOCK_AT, WAVE_GAP, makeWaveFor } from '../../config';
import {
  AGES, AGE_BOSS, AGE_IDS, CLOCK_MASTERY, FUTURE, clockAgeOfWave, clockFirstWave, clockHasAgeBoss, clockIsAgeBossWave, clockLastWave,
} from '../../data/ages';
import type { AgeId, AgeIx, Enemy, EnemyId, WaveDef, WorldClock } from '../../types';

/** The world clock the page shows: the machine game's. */
export const CLOCK: WorldClock = CLOCK_MASTERY;
/** The world age of wave 1 on the page's clock (the Industrial Age). */
export const FIRST_AGE: AgeIx = CLOCK.firstAge as AgeIx;
export const ageOfWave = (w: number): AgeIx => clockAgeOfWave(CLOCK, w);
export const hasAgeBoss = (w: number): boolean => clockHasAgeBoss(CLOCK, w);
export const isAgeBossWave = (w: number): boolean => clockIsAgeBossWave(CLOCK, w);
export const firstWaveOfAge = (ix: number): number => clockFirstWave(CLOCK, ix);
export const lastWaveOfAge = (ix: number): number => clockLastWave(CLOCK, ix);

/** Waves the page covers: the ages before the Future and as many Future waves again as there were before it
 *  (two ages of 30 waves: waves 1-150), so the endless last age is shown well past its start. */
export const MAX_WAVE = CLOCK.ageWaves * (FUTURE - CLOCK.firstAge) * 2 + CLOCK.ageWaves;

/** The nine kinds of every world age: seven ordinary kinds, the 10-wave champion and the age boss. */
export type KindId = Exclude<EnemyId, 'boss'> | 'champion' | 'ageboss';
export const KIND_IDS: readonly KindId[] = ['mite', 'runner', 'swarmling', 'brute', 'shield', 'splitter', 'healer', 'champion', 'ageboss'];
export const ORDINARY: readonly KindId[] = KIND_IDS.slice(0, 7);

export function enemyIdOf(k: KindId): EnemyId { return k === 'champion' || k === 'ageboss' ? 'boss' : k; }
export function kindOfSpawn(type: EnemyId, ageBoss: boolean | undefined): KindId {
  return type === 'boss' ? (ageBoss ? 'ageboss' : 'champion') : type;
}
export function isKindId(s: string): s is KindId { return (KIND_IDS as readonly string[]).includes(s); }
export function isAgeId(s: string): s is AgeId { return (AGE_IDS as readonly string[]).includes(s); }

export const clampWave = (w: number): number => Math.max(1, Math.min(MAX_WAVE, Math.round(Number.isFinite(w) ? w : 1)));

// ---------- the game, used as a calculator ----------

interface WaveRunLike { def: WaveDef; i: number; t: number; left: number; cleared: boolean }
interface Internals {
  enemies: Enemy[];
  spawnEnemy(type: EnemyId, run: WaveRunLike, d: number, off: number, ageBoss: boolean): Enemy;
  slowE(e: Enemy, slow: number, dur: number): void;
}

let game: Game | null = null;
function G(): Game { return (game ??= new Game({ seed: 1, clock: CLOCK })); }
function X(): Internals {
  const x = G() as unknown as Internals;
  if (typeof x.spawnEnemy !== 'function') throw new Error('Game.spawnEnemy is gone: the Enemies page needs updating');
  return x;
}

const waveCache = new Map<number, WaveDef>();
function waveDefAny(w: number): WaveDef {
  let d = waveCache.get(w);
  if (!d) { d = makeWaveFor(w, CLOCK); waveCache.set(w, d); }
  return d;
}
/** The game's own wave recipe on the machine clock (makeWaveFor), cached. */
export function waveDef(w: number): WaveDef {
  return waveDefAny(clampWave(w));
}

interface Plain { hp: number; shield: number; armor: number; speed: number; gold: number }
const plainCache = new Map<string, Plain>();
/** One enemy as the game spawns it in wave w without the spread inside a wave. */
function plain(type: EnemyId, ageBoss: boolean, w: number): Plain {
  const key = type + (ageBoss ? '*' : '') + w;
  let p = plainCache.get(key);
  if (p) return p;
  const x = X();
  const run: WaveRunLike = { def: waveDefAny(w), i: 0, t: 0, left: 1, cleared: true };
  // d = 0 with a finite lateral offset: spawnEnemy's no-spread path
  const e = x.spawnEnemy(type, run, 0, 0, ageBoss);
  x.enemies.length = 0;
  p = { hp: e.maxHp, shield: e.maxShield, armor: e.armor, speed: e.speed, gold: e.gold };
  plainCache.set(key, p);
  return p;
}

/** Lane length in tiles (the game's own lane). */
export function laneLength(): number { return G().path.len; }

let bossSlow: number | null = null;
/** Share of a slow that works on champions and age bosses, measured on a game-spawned champion. */
export function bossSlowShare(): number {
  if (bossSlow !== null) return bossSlow;
  const g = G();
  const e = g.spawnAt('boss', 0, 0, 1);
  const v = 0.4;
  X().slowE(e, v, 1);
  bossSlow = e.slow / v;
  X().enemies.length = 0;
  return bossSlow;
}

// ---------- one kind at one wave ----------

export interface KindStats {
  kind: KindId;
  type: EnemyId;
  /** Wave the numbers are for: the chosen wave, or for champions and the age boss the next wave that has one. */
  wave: number;
  age: AgeIx;
  /** Health without the spread (the middle of the range); for bosses the exact health. */
  hp: number;
  hpLo: number; hpHi: number;
  /** Chance that an ordinary enemy is an elite, and its health range. 0 for bosses. */
  eliteChance: number;
  eliteLo: number; eliteHi: number;
  /** Average health over the spread and elites. */
  hpMean: number;
  /** Shield on top of health (scales with the enemy's own health, so an elite's is larger too). */
  shield: number;
  shieldShare: number;
  armor: number;
  speed: number; speedLo: number; speedHi: number;
  /** Seconds to walk the whole lane at the middle speed, with nothing slowing it. */
  crossSec: number;
  /** Kill gold before the player's bonuses (perks, upgrades). */
  gold: number;
  /** Gate strength a leak costs. */
  lives: number;
  /** Basic enemies released on death, and the health of each. */
  split: number; splitHp: number;
  /** Share of max health healed per second to hurt enemies nearby. */
  heal: number;
  /** First wave the kind can be in. */
  firstWave: number;
  /** Arrives in packs of this many. */
  pack: number;
  /** True when the kind can be in the wave the numbers are for. */
  possible: boolean;
}

/** Next wave >= w that carries a champion (read from the waves themselves; past MAX_WAVE if needed). */
export function nextChampionWave(w: number): number {
  let v = clampWave(w);
  while (v < MAX_WAVE * 2 && championsIn(v) === 0) v++;
  return v;
}
/** Next wave >= w that carries an age boss. */
export function nextAgeBossWave(w: number): number {
  let v = clampWave(w);
  while (!hasAgeBoss(v)) v++;
  return v;
}
/** Champions in wave w (0 on waves without). */
export function championsIn(w: number): number {
  return waveDefAny(w).spawns.filter((s) => s.type === 'boss' && !s.ageBoss).length;
}

export function kindStats(kind: KindId, w: number): KindStats {
  w = clampWave(w);
  const type = enemyIdOf(kind);
  const def = ENEMIES[type];
  const ageBoss = kind === 'ageboss';
  const at = kind === 'champion' ? nextChampionWave(w) : ageBoss ? nextAgeBossWave(w) : w;
  const p = plain(type, ageBoss, at);
  const sp = ENEMY_SPREAD;
  const spread = !def.boss;
  const lo = spread ? 1 - sp.hp / 2 : 1, hi = spread ? 1 + sp.hp / 2 : 1;
  const eliteChance = spread ? sp.elite : 0;
  const hpMean = p.hp * (1 + eliteChance * (sp.eliteHp - 1));
  const slo = spread ? 1 - sp.speed / 2 : 1, shi = spread ? 1 + sp.speed / 2 : 1;
  const mite = def.split > 0 ? plain('mite', false, at) : null;
  const first = kind === 'champion' ? nextChampionWave(1) : ageBoss ? nextAgeBossWave(1) : UNLOCK_AT[type] ?? 1;
  return {
    kind, type, wave: at, age: ageOfWave(at),
    hp: p.hp, hpLo: p.hp * lo, hpHi: p.hp * hi,
    eliteChance, eliteLo: spread ? p.hp * lo * sp.eliteHp : 0, eliteHi: spread ? p.hp * hi * sp.eliteHp : 0,
    hpMean,
    shield: p.shield, shieldShare: p.hp > 0 ? p.shield / p.hp : 0,
    armor: p.armor,
    speed: p.speed, speedLo: p.speed * slo, speedHi: p.speed * shi,
    crossSec: laneLength() / p.speed,
    gold: p.gold,
    lives: def.lives * (ageBoss ? AGE_BOSS.lives : 1),
    split: def.split, splitHp: mite ? mite.hp : 0,
    heal: def.heal,
    firstWave: first,
    pack: def.boss ? 1 : PACK[type] ?? 1,
    possible: at >= first,
  };
}

// ---------- one wave ----------

/** Spawns closer than this (s) count as one burst; the game puts the members of a pack a few hundredths apart. */
const PACK_GAP = 0.06;

export interface WaveGroup {
  kind: KindId;
  count: number;
  /** Size of every burst seen in the schedule, in spawn order (packs that come back to back merge into one). */
  packs: number[];
  /** The kind's pack size (config PACK; 1 for bosses). */
  pack: number;
  /** True when its packs follow so closely that they form one continuous stream. */
  stream: boolean;
  /** Seconds after the wave starts that the first and last of this kind come in. */
  from: number; to: number;
  /** Health of the group (average over spread and elites), shields included, released basics included. */
  hp: number;
}

export interface WaveInfo {
  w: number;
  age: AgeIx;
  theme: WaveDef['theme'];
  count: number;
  groups: WaveGroup[];
  champions: number;
  ageBoss: boolean;
  /** Health of the whole wave on average (spread and elites), shields and the basics splitters release included. */
  totalHp: number;
  /** Seconds over which the wave comes in (last spawn). */
  spawnSec: number;
  /** Seconds from the wave's start until the first enemy reaches the gate and until the last one does,
   *  at middle speed with nothing slowing them. */
  firstAtGate: number;
  lastAtGate: number;
  /** Seconds until the next wave is sent if the player does not call it early. */
  nextIn: number;
  /** Kill gold of the whole wave before the player's bonuses. */
  gold: number;
  /** Health multiplier when the wave would pass the on-screen cap (1 normally). */
  hpMul: number;
  /** Gate strength lost if everything leaked. */
  leakAll: number;
  /** World age changes after this wave (once its age boss is resolved). */
  advancesWorld: boolean;
}

/** Average health (with shield) of one spawn of a kind in wave w, and of what it releases. */
function spawnHp(kind: KindId, w: number): number {
  const s = kindStats(kind, w);
  return s.hpMean * (1 + s.shieldShare) + s.split * s.splitHp;
}

export function waveInfo(w: number): WaveInfo {
  w = clampWave(w);
  const def = waveDef(w);
  const len = laneLength();
  const by = new Map<KindId, number[]>();
  for (const s of def.spawns) {
    const k = kindOfSpawn(s.type, s.ageBoss);
    let a = by.get(k);
    if (!a) by.set(k, (a = []));
    a.push(s.t);
  }
  const groups: WaveGroup[] = [];
  let total = 0, first = Infinity, last = 0, leakAll = 0;
  for (const k of KIND_IDS) {
    const ts = by.get(k);
    if (!ts) continue;
    ts.sort((a, b) => a - b);
    const packs: number[] = [];
    for (let i = 0; i < ts.length; i++) {
      // a pack is spawned as one burst (game: 0.04 s apart); bosses come one by one
      if (i > 0 && ts[i] - ts[i - 1] < PACK_GAP && enemyIdOf(k) !== 'boss') packs[packs.length - 1]++;
      else packs.push(1);
    }
    const st = kindStats(k, w);
    const hp = spawnHp(k, w) * ts.length;
    total += hp;
    leakAll += st.lives * ts.length;
    first = Math.min(first, ts[0] + len / st.speed);
    last = Math.max(last, ts[ts.length - 1] + len / st.speed);
    const stream = st.pack > 1 && packs.length < Math.ceil(ts.length / st.pack) * 0.5;
    groups.push({ kind: k, count: ts.length, packs, pack: st.pack, stream, from: ts[0], to: ts[ts.length - 1], hp });
  }
  const lastSpawn = def.spawns.length ? def.spawns[def.spawns.length - 1].t : 0;
  return {
    w, age: ageOfWave(w), theme: def.theme, count: def.spawns.length, groups,
    champions: by.get('champion')?.length ?? 0,
    ageBoss: !!def.ageBoss,
    totalHp: total,
    spawnSec: lastSpawn,
    firstAtGate: Number.isFinite(first) ? first : 0,
    lastAtGate: last,
    nextIn: lastSpawn + WAVE_GAP,
    gold: def.gold,
    hpMul: def.hpMul,
    leakAll,
    advancesWorld: !!def.ageBoss && isAgeBossWave(w) && ageOfWave(w + 1) > ageOfWave(w),
  };
}

// ---------- the curve ----------

export interface CurvePoint { w: number; total: number; basic: number; age: AgeIx; champion: boolean; ageBoss: boolean }
let curveCache: CurvePoint[] | null = null;
/** Total wave health and one basic enemy's health for waves 1..MAX_WAVE. */
export function curve(): CurvePoint[] {
  if (curveCache) return curveCache;
  const out: CurvePoint[] = [];
  for (let w = 1; w <= MAX_WAVE; w++) {
    const info = waveInfo(w);
    out.push({ w, total: info.totalHp, basic: kindStats('mite', w).hp, age: info.age, champion: info.champions > 0, ageBoss: info.ageBoss });
  }
  return (curveCache = out);
}

// ---------- ages ----------

/** A world age the run reaches within waves 1..MAX_WAVE. `final`: the last age (it never ends; Future). */
export interface AgeSpan { ix: AgeIx; id: AgeId; name: string; first: number; last: number; final: boolean }
let spanCache: AgeSpan[] | null = null;
/** The world ages a run passes through within 1..MAX_WAVE, in order, on the game's world clock (ages before the
 *  clock's first age, or past wave MAX_WAVE, are left out). */
export function ageSpans(): AgeSpan[] {
  if (spanCache) return spanCache;
  const out: AgeSpan[] = [];
  for (let ix = FIRST_AGE; ix <= FUTURE; ix++) {
    const first = firstWaveOfAge(ix);
    if (!(first >= 1) || first > MAX_WAVE) continue;
    const last = lastWaveOfAge(ix);
    out.push({ ix: ix as AgeIx, id: AGE_IDS[ix], name: AGES[ix].name, first, last: Math.min(MAX_WAVE, last), final: !Number.isFinite(last) });
  }
  return (spanCache = out);
}
/** The span of world age ix; an age the run never reaches maps to the nearest one it does. */
export function spanOf(ix: number): AgeSpan {
  const spans = ageSpans();
  return spans.find((s) => s.ix === ix) ?? (ix < spans[0].ix ? spans[0] : spans[spans.length - 1]);
}
/** Waves in an age (for "wave 12 of 30"); null for the final age, which never ends. */
export function ageLength(ix: number): number | null {
  const s = spanOf(ix);
  return s.final ? null : s.last - s.first + 1;
}
/** Waves that carry an age boss within 1..MAX_WAVE. */
export function ageBossWaves(): number[] {
  const out: number[] = [];
  for (let w = 1; w <= MAX_WAVE; w++) if (hasAgeBoss(w)) out.push(w);
  return out;
}
/** A wave in age `ix` at the same place inside the age as wave w (for switching ages without losing the spot). */
export function waveInAge(ix: AgeIx, w: number): number {
  const span = spanOf(ix);
  w = clampWave(w);
  if (w >= span.first && w <= span.last) return w;
  const off = w - spanOf(ageOfWave(w)).first;
  return Math.min(span.last, span.first + off);
}

// ---------- deep links ----------

/** The age the page shows for an age id: itself when the machine game reaches it, else the nearest one it does
 *  (an old link to #stone or #medieval opens the Industrial Age). */
export function shownAge(id: AgeId): AgeId { return AGE_IDS[spanOf(AGE_IDS.indexOf(id)).ix]; }

export interface LinkState { wave?: number; age?: AgeId; kind?: KindId; section?: 'waves' | 'curve' }
/** Parses "#wave=60", "#modern", "#modern/brute", "#modern/brute&wave=45", "#waves&wave=12". Every age id of the
 *  game is accepted, so old links to an age the machine game never reaches still parse (the page then opens
 *  the nearest age it shows: spanOf). */
export function parseHash(h: string): LinkState {
  const out: LinkState = {};
  for (const raw of h.replace(/^#/, '').split(/[/&,;]/)) {
    const t = decodeURIComponent(raw).trim().toLowerCase();
    if (!t) continue;
    const m = /^w(?:ave)?=?(\d+)$/.exec(t);
    if (m) out.wave = clampWave(Number(m[1]));
    else if (isAgeId(t)) out.age = shownAge(t);
    else if (t === 'boss') out.kind = 'ageboss';
    else if (isKindId(t)) out.kind = t;
    else if (t === 'waves' || t === 'curve') out.section = t;
  }
  return out;
}
export function makeHash(s: LinkState): string {
  const parts: string[] = [];
  if (s.age) parts.push(s.kind ? `${s.age}/${s.kind}` : s.age);
  else if (s.section) parts.push(s.section);
  if (s.wave) parts.push(`wave=${s.wave}`);
  return '#' + parts.join('&');
}
