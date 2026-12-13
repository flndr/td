// Scenario generators of the matrices (owner: MATRIX; concept/docs/balance/MATRIX.md). Pure functions that return
// BalanceScenario objects (RUNNER's format): one tower against a stream of one archetype, towers against a
// formation (the game's formations of src/rpg/data/waves and hand-made ones), and the variations of the owner's
// brief section 8.4 (lane shape and length, placement, spacing, density, speed; seeds are passed when running).
//
// Every number a generator puts into a scenario comes from the game's own data or functions (the pace, the wave
// budget, the expected towers, the wave duration, the threat costs, the formations' shapes), or is a named setting of
// the scenario (the density multiple, the spacing). Nothing here simulates or computes combat: speeds and good tiles
// are read from a throwaway test fight of the game.
//
// Browser-safe: no files, no processes.
import { ARCHETYPE_IDS, OFFSPRING_IDS, PATHS, WEAPON_IDS, type ArchetypeId, type EnemyId, type WeaponId } from '../../../contract';
import { WEAPONS } from '../../../data';
import { ARCHETYPES, FORMATIONS, LIMITS as WAVE_LIMITS, OFFSPRING, SCRIPT, SWARM_PACK, type WaveFormation } from '../../../data/waves';
import { createTestFight } from '../../../sim/fight';
import { PACE, expectedTowers } from '../../../sim/rules';
import { budget, waveDuration } from '../../../sim/waves/generate';
import { threatOfEnemy } from '../../run/tally';
import { laneCoverage } from '../../scenario/build';
import { boardWaypoints } from '../../scenario/lanes';
import type { BalanceScenario, EnemyGroupSpec, LaneShape, TowerSpec } from '../../scenario/types';
import type { Placement, Sizing, Variation, VariationPanel } from './types';

/* ---------------------------------------------------------------- the game's pace and pressure */

/** The campaign wave at which the game's pace (rules.ts PACE: level 10 by wave 8, 20 by 25, 30 by 45, 40 by 70)
 *  expects a tower of this level: PACE read backwards between its knots, rounded. Level 1 is wave 1. */
export function waveForLevel(level: number): number {
  const k = PACE as readonly (readonly [number, number])[];
  if (level <= k[0][1]) return k[0][0];
  for (let i = 1; i < k.length; i++) {
    const [w0, l0] = k[i - 1], [w1, l1] = k[i];
    if (level <= l1) return Math.round(w0 + ((level - l0) / (l1 - l0)) * (w1 - w0));
  }
  return k[k.length - 1][0];
}

/** One tower's share of a campaign wave at wave w, by the game's own numbers: the wave's threat budget over the
 *  towers the economy expects on the board then, and the wave's duration (src/rpg/sim/waves/generate.ts budget,
 *  waveDuration; rules.ts expectedTowers). A density of 1 sends this much in this many seconds. */
export function towerShare(wave: number): { threat: number; seconds: number } {
  return { threat: budget(wave) / expectedTowers(wave), seconds: waveDuration(wave) };
}

/** The threat one hand-made enemy carries (the runner's and ENGINE's testThreat; offspring 0). */
export const unitThreat = (enemy: string): number => threatOfEnemy(enemy);

/** Health as a share of a Grunt's (the waves data: archetypes and offspring). */
export function healthShare(enemy: string): number {
  const a = (ARCHETYPES as Record<string, { hp: number }>)[enemy];
  if (a) return a.hp;
  const o = (OFFSPRING as Record<string, { hp: number }>)[enemy];
  if (o) return o.hp;
  throw new Error(`no archetype or offspring '${enemy}'`);
}

export const isOffspring = (enemy: string): boolean => (OFFSPRING_IDS as readonly string[]).includes(enemy);

/* ---------------------------------------------------------------- builds */

/** The plain gun at a level: no form, its points spent evenly over its four lanes (speed, power, reach, spread, in
 *  that order) after the root. Level 1 has only the root. A sensible build for a tower that has not chosen a form. */
export function plainKey(weapon: WeaponId, level: number): string {
  const free = level - 1;
  if (free <= 0) return `${weapon}/ranks/root`;
  const lanes = ['speed', 'power', 'reach', 'spread'];
  const items = lanes.map((l, i) => {
    const n = Math.min(10, Math.floor(free / 4) + (i < free % 4 ? 1 : 0));
    return n ? `${l}@${n}` : '';
  }).filter(Boolean);
  return `${weapon}/ranks/root+${items.join('+')}`;
}

/** The lanes this benchmark pushes first for a form, by the purpose its keystone states (its node's `best`): a
 *  crowd form Speed and Spread first (as the bots), a single-target form (armour, bosses) Power and Speed first.
 *  This differs from the bots' default (scenario/wish.ts defaultLanes) for the boss forms, which there take Spread
 *  second (and the Focused Laser first): a choice of this benchmark, written into every key. */
export function formLanes(weapon: WeaponId, form: string): string {
  const p = PATHS[weapon].find((x) => x.id === form || x.keystone === form);
  const best = (WEAPONS[weapon].primary.find((n) => n.id === `p:${weapon}/${p?.keystone}`)?.best ?? '').toLowerCase();
  return /crowd|swarm|group/.test(best) ? 'speed+spread+power+reach' : 'power+speed+reach+spread';
}

/** A form as a build key with its lanes written out (`<weapon>/spec/<form>/<lanes>`, formLanes). */
export const formKey = (weapon: WeaponId, form: string): string => `${weapon}/spec/${form}/${formLanes(weapon, form)}`;

/** The three forms of a gun as build keys (formKey). */
export const formKeys = (weapon: WeaponId): string[] => PATHS[weapon].map((p) => formKey(weapon, p.id));

/** A readable name of a build key: 'Gunner plain', 'Gunner Gatling (rapid)', '... + Poison: Toxic Wasteland'. */
export function buildLabel(key: string): string {
  const parts = key.split('/');
  const w = parts[0] as WeaponId;
  const name = WEAPONS[w]?.name ?? w;
  const el = parts.find((p) => p.startsWith('el:'));
  const elText = el ? ` + ${el.slice(3).replace(':', ': ')}` : '';
  if (parts[1] === 'ranks' || parts[1] === 'base') return `${name} plain${elText}`;
  if (parts[1] === 'spec') {
    const p = PATHS[w].find((x) => x.id === parts[2] || x.keystone === parts[2]);
    return `${name} ${p ? p.keystoneName : parts[2]}${elText}`;
  }
  return key;
}

/* ---------------------------------------------------------------- the variations (8.4) */

/** Every combination of a panel, in a fixed order (lane, density, spacing, placement, speed). */
export function variations(panel: VariationPanel): Variation[] {
  const out: Variation[] = [];
  for (const lane of panel.lanes) for (const density of panel.densities) for (const spacing of panel.spacings)
    for (const placement of panel.placements) for (const speed of panel.speeds) out.push({ lane, density, spacing, placement, speed });
  return out;
}

/** A short text of a variation for ids and tables: 'straight-d4' (defaults left out). */
export function variationTag(v: Variation): string {
  return [v.lane, `d${num(v.density)}`, v.spacing !== 'stream' ? v.spacing : '', v.placement !== 'best' ? v.placement : '', v.speed !== 1 ? `v${num(v.speed)}` : '']
    .filter(Boolean).join('-');
}
const num = (x: number) => String(x).replace('.', 'p');

/** A scenario id from parts: lower-case letters, digits and '-'. */
export function scenarioId(...parts: (string | number)[]): string {
  return parts.map((p) => String(p).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')).filter(Boolean).join('-');
}

/* ---------------------------------------------------------------- probes of the game's fight */

const speedCache = new Map<string, number>();
/** The walking speed (tiles a second) the fight gives a hand-made enemy of `enemy` at `wave` (read from a throwaway
 *  test fight: never a formula of ours). */
export function fightSpeed(enemy: string, wave: number): number {
  const k = `${enemy}@${wave}`;
  let v = speedCache.get(k);
  if (v === undefined) {
    const f = createTestFight({ seed: 1 });
    const e = f.spawn(enemy as EnemyId, { d: 0, wave });
    v = e.speed ?? 0;
    speedCache.set(k, v);
  }
  return v;
}

const tileCache = new Map<string, [number, number] | null>();
/** The tile for a placement on a lane: 'best' is left to the runner (undefined: its bestTile); 'half' is the free
 *  tile whose lane coverage (the runner's laneCoverage at the weapon's base range) is nearest half the best tile's,
 *  ties to the first in reading order. Read from a throwaway test fight with that lane. */
export function placementTile(weapon: WeaponId, lane: LaneShape, placement: Placement): [number, number] | undefined {
  if (placement === 'best') return undefined;
  const k = `${weapon}@${lane}@${placement}`;
  if (!tileCache.has(k)) {
    const wp = boardWaypoints({ lane });
    const f = createTestFight({ seed: 1, ...(wp ? { waypoints: wp as [number, number][] } : {}) });
    const cov = laneCoverage(f, WEAPONS[weapon].base.range / 4);
    let best = 0;
    for (const x of cov) best = Math.max(best, x);
    let pick: [number, number] | null = null, gap = Infinity;
    for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) {
      const s = cov[r * f.cols + c];
      if (!f.buildable(c, r) || s <= 0) continue;
      const d = Math.abs(s - best / 2);
      if (d < gap) { gap = d; pick = [c, r]; }
    }
    tileCache.set(k, pick);
  }
  return tileCache.get(k) ?? undefined;
}

/* ---------------------------------------------------------------- one tower against a stream of one archetype */

export interface StreamSpec {
  id: string;
  description?: string;
  towers: TowerSpec[];
  enemy: string;
  /** The wave whose health, armour and speed the enemies take (default: the first tower's paced wave). */
  wave?: number;
  variation: Variation;
  sizing?: Sizing;
  config?: string;
  tags?: string[];
}

/** Single-target columns: the archetypes a single-target gun is meant for (the heavy Juggernaut, the Guardian).
 *  Their streams are spaced (streamScenario) so that they are not a dense column in disguise. */
export const SINGLE_TARGET: readonly string[] = ['juggernaut', 'guardian'];
/** Tiles between two bodies of a single-target column, and the most its stream is stretched (x the wave's duration). */
export const SINGLE_GAP = 1.5;
export const SINGLE_STRETCH = 3;

/** How many bodies a stream of `enemy` has at a density: equal threat (count = density x one tower's share of the
 *  wave's threat / the enemy's threat) or equal health (count = the same budget in Grunt health / its health share).
 *  Offspring carry no threat of their own when spawned by hand, so they are always sized by health. */
export function streamCount(enemy: string, wave: number, density: number, sizing: Sizing = 'threat'): { count: number; sizedBy: Sizing } {
  const B = density * towerShare(wave).threat;
  const th = unitThreat(enemy);
  const by: Sizing = sizing === 'threat' && th > 0 ? 'threat' : 'health';
  const per = by === 'threat' ? th : healthShare(enemy);
  return { count: Math.max(1, Math.round(B / per)), sizedBy: by };
}

/** A stream of one archetype against the towers: `count` bodies (streamCount) over one wave's duration at the
 *  paced wave, evenly or in packs of five, from the lane's start; the gate is held (stop.defeat false) so every
 *  body either dies or reaches the gate, and the run stops when none is left (or after the stream and 240 s more). */
export function streamScenario(spec: StreamSpec): BalanceScenario {
  const v = spec.variation;
  const wave = spec.wave ?? waveForLevel(spec.towers[0]?.level ?? 1);
  const sized = streamCount(spec.enemy, wave, v.density, spec.sizing);
  const { sizedBy } = sized;
  let count = sized.count;
  let T = towerShare(wave).seconds;
  // single-target columns: bodies at least SINGLE_GAP tiles apart (a single-target gun meets them one or two at a
  // time), the stream stretched to at most SINGLE_STRETCH x the wave's duration and the count cut to what fits
  let spaced = '';
  if (SINGLE_TARGET.includes(spec.enemy)) {
    const gap = SINGLE_GAP / Math.max(0.05, fightSpeed(spec.enemy, wave) * v.speed);
    const fit = Math.max(1, Math.floor((SINGLE_STRETCH * T) / gap) + 1);
    if (count > fit) { count = fit; }
    if ((count - 1) * gap > T) T = (count - 1) * gap;
    spaced = `, spaced at least ${SINGLE_GAP} tiles apart`;
  }
  const base: Partial<EnemyGroupSpec> = { enemy: spec.enemy, wave };
  if (v.speed !== 1) base.speed = round6(fightSpeed(spec.enemy, wave) * v.speed);
  const groups: EnemyGroupSpec[] = [];
  if (v.spacing === 'packs' && count >= 5 && !spaced) {
    const packs = Math.floor(count / 5), rest = count % 5;
    const period = round6(T / Math.ceil(count / 5));
    groups.push({ ...base, enemy: spec.enemy, count: 5, every: 0.05, spread: 0.3, repeat: packs, period });
    if (rest) groups.push({ ...base, enemy: spec.enemy, count: rest, every: 0.05, spread: 0.3, at: round6(packs * period) });
  } else {
    groups.push({ ...base, enemy: spec.enemy, count, every: round6(spaced ? T / Math.max(1, count - 1) : T / count) });
  }
  const towers = spec.towers.map((t) => {
    const at = t.at ?? placementTile(t.build.split('/')[0] as WeaponId, v.lane, v.placement);
    return at ? { ...t, at } : { ...t };
  });
  return {
    id: spec.id,
    description: spec.description ?? `Matrix: ${towers.map((t) => `${t.build} at level ${t.level ?? 1}`).join(', ')} against ${count} ${spec.enemy} of wave ${wave} (${sizedBy} at density ${v.density}, ${v.spacing}${spaced}), ${v.lane} lane.`,
    mode: towers.length > 1 ? 'formation' : 'micro',
    tags: spec.tags ?? ['matrix'],
    ...(spec.config && spec.config !== 'production' ? { config: spec.config } : {}),
    board: { lane: v.lane },
    wave,
    towers,
    enemies: groups,
    stop: { time: Math.ceil(T + 240), defeat: false },
  };
}

/* ---------------------------------------------------------------- formations */

/** Hand-made formations (beside the game's thirteen): what the owner's brief 6.2 names. Each part's `bodies` is a
 *  ratio of bodies inside one group (not a threat share). */
export interface HandFormation {
  id: string;
  name: string;
  question: string;
  parts: { archetype: ArchetypeId; bodies: number }[];
  groupSize: number;
  interval: number;
  /** Spawn time as a share of the wave's duration (as the game's formations). */
  length: number;
}
export const HAND_FORMATIONS: readonly HandFormation[] = [
  { id: 'dense-swarm', name: 'Dense swarm', question: 'Swarm packed tighter than the Flood: does area damage pay?', parts: [{ archetype: 'swarm', bodies: 1 }], groupSize: 24, interval: 0.02, length: 0.3 },
  { id: 'tanks-medics', name: 'Tanks with medics', question: 'Juggernauts healed by Medics walking among them.', parts: [{ archetype: 'juggernaut', bodies: 3 }, { archetype: 'medic', bodies: 1 }], groupSize: 4, interval: 0.6, length: 1.2 },
  { id: 'bulwarks-guardian', name: 'Bulwarks with a guardian', question: 'Armoured Bulwarks under one Guardian\'s protection.', parts: [{ archetype: 'bulwark', bodies: 4 }, { archetype: 'guardian', bodies: 1 }], groupSize: 5, interval: 0.4, length: 1.2 },
  { id: 'carriers', name: 'Carriers', question: 'Carriers that release ten Drones each where they die.', parts: [{ archetype: 'carrier', bodies: 1 }], groupSize: 3, interval: 1, length: 1 },
];
export const HAND_FORMATION_IDS = HAND_FORMATIONS.map((f) => f.id);

/** The archetypes that stand for a game formation's wildcard parts ('*'): the Column takes Swarm and Runners as
 *  scripted wave 9 does (src/rpg/data/waves SCRIPT); the Invasion four kinds of four families. A choice of this
 *  benchmark, said in its notes. */
export const WILDCARDS: Readonly<Record<string, readonly ArchetypeId[]>> = {
  column: (SCRIPT[9]?.with ?? ['swarm', 'runner']) as ArchetypeId[],
  invasion: ['runner', 'bulwark', 'sentinel', 'carrier'],
};

/** Every formation id the matrix knows: the game's (FORMATION ids) then the hand-made ones. */
export const FORMATION_KEYS: readonly string[] = [...Object.keys(FORMATIONS), ...HAND_FORMATION_IDS];

export const formationName = (id: string): string =>
  (FORMATIONS as Record<string, WaveFormation>)[id]?.name ?? HAND_FORMATIONS.find((f) => f.id === id)?.name ?? id;

/** One body to spawn: the archetype and seconds after the start. */
interface Body { enemy: ArchetypeId; t: number }

/** The bodies of a formation at a density: a threat budget of `density` x one tower's share of the wave's threat,
 *  divided by the formation's synergy (the wave generator buys fewer bodies for parts that help each other), split by
 *  the parts' threat shares (a game formation) or body ratios (a hand-made one). They are laid out by the wave
 *  generator's own rule (src/rpg/sim/waves/generate.ts): 'lead' and 'mixed' one part after the other, 'interleave'
 *  and 'escort' the parts merged in proportion; packs of the formation's group size (a Swarm body takes
 *  1/SWARM_PACK of a place); the whole fitted into `length` x the wave's duration x `spacing` seconds (the interval
 *  shortened if it must be, never below 1 / spawnsPerSecond; the pauses fill the rest, never below minPause), with
 *  its gapBefore. So a higher density sends more bodies in the same time, as a bigger wave does. */
export function formationBodies(id: string, wave: number, density: number, spacing = 1): Body[] {
  const B = density * towerShare(wave).threat;
  const game = (FORMATIONS as Record<string, WaveFormation>)[id];
  const hand = HAND_FORMATIONS.find((f) => f.id === id);
  if (!game && !hand) throw new Error(`no formation '${id}' (${FORMATION_KEYS.join(', ')})`);
  let parts: { enemy: ArchetypeId; n: number }[];
  let order: WaveFormation['order'];
  let groupSize: number, interval0: number, length: number;
  let gapBefore: Partial<Record<ArchetypeId, number>> = {};
  if (game) {
    const wild = [...(WILDCARDS[id] ?? ['grunt'])];
    let wi = 0;
    const budgetAll = B / game.synergy;
    parts = game.parts.map((p) => {
      const enemy = p.archetype === '*' ? wild[wi++ % wild.length] : p.archetype;
      return { enemy, n: Math.max(1, Math.round((budgetAll * p.share) / unitThreat(enemy))) };
    });
    order = game.order; groupSize = game.groupSize; interval0 = game.interval; length = game.length; gapBefore = game.gapBefore ?? {};
  } else {
    const h = hand!;
    const perUnit = h.parts.reduce((a, p) => a + p.bodies * unitThreat(p.archetype), 0);
    const units = Math.max(1, Math.round(B / perUnit));
    parts = h.parts.map((p) => ({ enemy: p.archetype, n: units * p.bodies }));
    order = 'escort'; groupSize = h.groupSize; interval0 = h.interval; length = h.length;
  }
  const place = (e: ArchetypeId) => (e === 'swarm' ? 1 / SWARM_PACK : 1);
  // the order of the bodies
  let seq: ArchetypeId[] = [];
  if (order === 'lead' || order === 'mixed') {
    parts.forEach((p) => { for (let i = 0; i < p.n; i++) seq.push(p.enemy); });
  } else {
    const L = parts.map((p) => p.n), tot = L.reduce((a, b) => a + b, 0), idx = L.map(() => 0), acc = L.map(() => 0);
    seq = [];
    for (let k = 0; k < tot; k++) {
      let best = -1, bv = -Infinity;
      L.forEach((n, j) => { if (idx[j] >= n) return; acc[j] += n; if (acc[j] > bv) { bv = acc[j]; best = j; } });
      acc[best] -= tot; idx[best]++; seq.push(parts[best].enemy);
    }
  }
  // packs, then the times
  const packs: ArchetypeId[][] = [];
  let cur: ArchetypeId[] = [], wt = 0;
  for (const e of seq) { cur.push(e); wt += place(e); if (wt >= groupSize - 1e-9) { packs.push(cur); cur = []; wt = 0; } }
  if (cur.length) packs.push(cur);
  const intra = packs.reduce((a, p) => a + p.length - 1, 0);
  const T = length * towerShare(wave).seconds * spacing;
  let gapExtra = 0;
  for (const [a, g] of Object.entries(gapBefore)) if (seq.includes(a as ArchetypeId)) gapExtra += g as number;
  let interval = interval0;
  if (intra * interval + (packs.length - 1) * WAVE_LIMITS.minPause + gapExtra > T) interval = Math.max(1 / WAVE_LIMITS.spawnsPerSecond, (T - (packs.length - 1) * WAVE_LIMITS.minPause - gapExtra) / Math.max(1, intra));
  const pause = packs.length > 1 ? Math.max(WAVE_LIMITS.minPause, (T - intra * interval - gapExtra) / (packs.length - 1)) : 0;
  const out: Body[] = [];
  let t = 0, last: ArchetypeId | null = null;
  packs.forEach((p, k) => {
    if (k > 0) t += pause;
    p.forEach((e, j) => {
      const gap = gapBefore[e];
      if (gap && last && last !== e && !(last in gapBefore)) t += gap;
      if (j > 0) t += interval;
      out.push({ enemy: e, t: Math.round(t * 1000) / 1000 });
      last = e;
    });
  });
  return out;
}

/** Bodies as the scenario's groups: runs of the same enemy at a constant interval joined into one group. */
export function bodiesToGroups(bodies: readonly Body[], wave: number): EnemyGroupSpec[] {
  const out: EnemyGroupSpec[] = [];
  let i = 0;
  while (i < bodies.length) {
    const a = bodies[i];
    let j = i + 1;
    const every = j < bodies.length && bodies[j].enemy === a.enemy ? round6(bodies[j].t - a.t) : 0;
    while (j < bodies.length && bodies[j].enemy === a.enemy && Math.abs(bodies[j].t - bodies[j - 1].t - every) < 1e-6) j++;
    const count = j - i;
    out.push({ enemy: a.enemy, count, ...(count > 1 ? { every } : {}), ...(a.t ? { at: a.t } : {}), wave, ...(a.enemy === 'swarm' ? { spread: 0.25 } : {}) });
    i = j;
  }
  return out;
}

export interface FormationScenarioSpec {
  id: string;
  towers: TowerSpec[];
  formation: string;
  wave?: number;
  variation: Variation;
  config?: string;
  tags?: string[];
}

/** Towers against a formation (game or hand-made) at the paced wave of the first tower's level. `spacing` of the
 *  variation: 'stream' is the formation's own timing, 'packs' fits it into half the time (denser). */
export function formationScenario(spec: FormationScenarioSpec): BalanceScenario {
  const v = spec.variation;
  const wave = spec.wave ?? waveForLevel(spec.towers[0]?.level ?? 1);
  const bodies = formationBodies(spec.formation, wave, v.density, v.spacing === 'packs' ? 0.5 : 1);
  let groups = bodiesToGroups(bodies, wave);
  if (v.speed !== 1) groups = groups.map((g) => ({ ...g, speed: round6(fightSpeed(g.enemy, wave) * v.speed) }));
  const last = bodies.length ? bodies[bodies.length - 1].t : 0;
  const towers = spec.towers.map((t) => {
    const at = t.at ?? placementTile(t.build.split('/')[0] as WeaponId, v.lane, v.placement);
    return at ? { ...t, at } : { ...t };
  });
  return {
    id: spec.id,
    description: `Matrix: ${towers.map((t) => `${t.build} at level ${t.level ?? 1}`).join(', ')} against the ${formationName(spec.formation)} formation (${bodies.length} bodies of wave ${wave}, density ${v.density}), ${v.lane} lane.`,
    mode: 'formation',
    tags: spec.tags ?? ['matrix'],
    ...(spec.config && spec.config !== 'production' ? { config: spec.config } : {}),
    board: { lane: v.lane },
    wave,
    towers,
    enemies: groups,
    stop: { time: Math.ceil(last + 240), defeat: false },
  };
}

/* ---------------------------------------------------------------- lists */

export const GUNS: readonly WeaponId[] = WEAPON_IDS;
export const ENEMIES_13: readonly ArchetypeId[] = ARCHETYPE_IDS;

function round6(x: number): number { return Math.round(x * 1e6) / 1e6; }
