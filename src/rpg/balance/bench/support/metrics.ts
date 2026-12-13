// What the support benchmarks read from one run (owner: SUPPORT). Every figure here is MEASURED in the game's fight:
// it is read from RUNNER's result and ENGINE's telemetry, never computed from a formula of ours. Differences between
// two arms (with and without, A against C) are DERIVED and are made with STATS' functions by the benchmarks.
//
// Browser-safe.
import type { ElementId } from '../../../contract';
import type { RunResult } from '../../run/types';
import type { DamageSummary, FightTelemetry, TowerTelemetry } from '../../telemetry/types';
import type { MetricDef, MetricId } from './types';

/** The defensive performance figures of 11 ("the difference in defensive performance"). */
export const METRICS: Readonly<Record<MetricId, MetricDef>> = {
  threat: { id: 'threat', label: 'threat eliminated', unit: '%', higherIsBetter: true, description: 'Threat eliminated as a share of the threat introduced (ENGINE\'s threat accounting; offspring inside their parent).' },
  escaped: { id: 'escaped', label: 'escaped', unit: 'enemies', higherIsBetter: false, description: 'Enemies that reached the gate (bodies, offspring included).' },
  gate: { id: 'gate', label: 'gate lost', unit: 'gate', higherIsBetter: false, description: 'Gate strength lost to leaks (the gate is held at full so the run goes on, the loss is still counted).' },
  time: { id: 'time', label: 'time', unit: 's', higherIsBetter: false, description: 'Fight seconds until no enemy was left (or the time limit).' },
  walked: { id: 'walked', label: 'walked', unit: 'tiles', higherIsBetter: false, description: 'Tiles each enemy walked along the lane, on average (pushes and pulls do not count as walking).' },
  damage: { id: 'damage', label: 'damage dealt', unit: 'damage', higherIsBetter: true, description: 'All effective damage of the defence (shield and health removed, no overkill).' },
};

export const METRIC_IDS = Object.keys(METRICS) as MetricId[];

export function isMetric(x: string): x is MetricId {
  return (METRIC_IDS as string[]).includes(x);
}

function tel(r: RunResult): FightTelemetry {
  if (!r.telemetry) throw new Error(`run ${r.scenario.id} seed ${r.seed} has no telemetry (the support benchmarks need detail 'full')`);
  return r.telemetry;
}

/** Bodies spawned over all enemy kinds, and a per-body average of `pick` weighted by bodies. */
function perBody(t: FightTelemetry, pick: (k: FightTelemetry['enemies'][string]) => number | null): number | null {
  let n = 0, sum = 0;
  for (const k of Object.values(t.enemies)) {
    const v = pick(k);
    if (v === null) return null;
    n += k.spawned;
    sum += v * k.spawned;
  }
  return n > 0 ? sum / n : 0;
}

export function metricOf(r: RunResult, id: MetricId): number {
  const o = r.outcome;
  switch (id) {
    case 'threat': return o.threat.introduced > 0 ? (100 * o.threat.eliminated) / o.threat.introduced : 100;
    case 'escaped': return o.enemies.escaped;
    case 'gate': return o.gate.lost;
    case 'time': return o.time;
    case 'walked': return perBody(tel(r), (k) => k.distance) ?? 0;
    case 'damage': return o.dealt;
  }
}

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
const zero = (d: DamageSummary | undefined, f: keyof DamageSummary): number => (d ? (d[f] as number | null) ?? 0 : 0);

/** The telemetry rows of every tower except the scenario's tower `subject` (index in the scenario's towers; -1: all). */
export function othersOf(r: RunResult, subject: number): TowerTelemetry[] {
  const t = tel(r);
  const skip = subject >= 0 ? r.towers.find((x) => x.index === subject)?.id : undefined;
  return t.towers.filter((x) => x.id !== skip);
}

export function towerOf(r: RunResult, index: number): TowerTelemetry | null {
  const id = r.towers.find((x) => x.index === index)?.id;
  return id === undefined ? null : tel(r).towers.find((x) => x.id === id) ?? null;
}

/** A figure of one run: its id, label, unit and how it is read (all measured). */
export interface FigureDef {
  id: string;
  label: string;
  unit: string;
  description: string;
  /** null when the run does not have it (a FULL-only figure at 'totals'). */
  read(r: RunResult, subject: number, element: ElementId | null): number | null;
}

const el = (r: RunResult, e: ElementId | null) => (e ? tel(r).elements[e] ?? null : null);
const enemySeconds = (r: RunResult) => sum(Object.values(tel(r).enemies).map((k) => k.secondsAlive * k.spawned));

/** Every figure the support measurements use (owner's brief 11.1 to 11.4), each read from one run. */
export const FIGURES: Readonly<Record<string, FigureDef>> = {
  inRange: { id: 'inRange', label: 'time under fire', unit: 's', description: 'Seconds an enemy spends inside at least one tower\'s range, on average (telemetry FULL, sampled every 0.1 s).', read: (r) => perBody(tel(r), (k) => k.inRange) },
  alive: { id: 'alive', label: 'time alive', unit: 's', description: 'Seconds an enemy lived on the board, on average.', read: (r) => perBody(tel(r), (k) => k.secondsAlive) },
  othersAttacks: { id: 'othersAttacks', label: 'attacks by the others', unit: 'attacks', description: 'Attacks performed by the surrounding towers (their own attacks and repeats).', read: (r, s) => sum(othersOf(r, s).map((x) => x.attacks.performed)) },
  othersFiring: { id: 'othersFiring', label: 'firing time of the others', unit: 's', description: 'Seconds the surrounding towers spent with a target and shooting, summed.', read: (r, s) => sum(othersOf(r, s).map((x) => x.time.firing)) },
  othersIdle: { id: 'othersIdle', label: 'time without a target, others', unit: 's', description: 'Seconds the surrounding towers stood without a target, summed.', read: (r, s) => sum(othersOf(r, s).map((x) => x.time.noTarget)) },
  othersDamage: { id: 'othersDamage', label: 'damage by the others', unit: 'damage', description: 'Effective damage of the surrounding towers (shield and health removed, no overkill).', read: (r, s) => sum(othersOf(r, s).map((x) => x.damage.effective)) },
  subjectDamage: { id: 'subjectDamage', label: 'damage by the subject', unit: 'damage', description: 'Effective damage of the support tower itself (its element\'s damage included).', read: (r, s) => towerOf(r, s)?.damage.effective ?? 0 },
  escaped: { id: 'escaped', label: 'escaped', unit: 'enemies', description: 'Enemies that reached the gate.', read: (r) => r.outcome.enemies.escaped },
  movementLost: { id: 'movementLost', label: 'movement lost', unit: 'tiles', description: 'Tiles of walking all enemies lost to slows, stuns and freezes (own speed x slow x time; own speed x time).', read: (r) => sum(Object.values(tel(r).enemies).map((k) => k.movementLost.slow + k.movementLost.stun)) },
  movementLostSlow: { id: 'movementLostSlow', label: 'movement lost to slows', unit: 'tiles', description: 'Tiles of walking lost to slows only.', read: (r) => sum(Object.values(tel(r).enemies).map((k) => k.movementLost.slow)) },
  walked: { id: 'walked', label: 'walked', unit: 'tiles', description: 'Tiles each enemy walked along the lane, on average.', read: (r) => perBody(tel(r), (k) => k.distance) },
  enemySeconds: { id: 'enemySeconds', label: 'enemy-seconds', unit: 's', description: 'Seconds alive summed over every enemy.', read: (r) => enemySeconds(r) },
  // Frost
  freezes: { id: 'freezes', label: 'freezes', unit: 'freezes', description: 'Freezes of the element that took (after the boss rule).', read: (r, _s, e) => el(r, e)?.freeze.count ?? 0 },
  freezeSeconds: { id: 'freezeSeconds', label: 'frozen', unit: 'enemy-s', description: 'Enemy-seconds frozen by the element.', read: (r, _s, e) => el(r, e)?.freeze.seconds ?? 0 },
  freezeUptime: { id: 'freezeUptime', label: 'freeze uptime', unit: '%', description: 'Enemy-seconds frozen over enemy-seconds alive.', read: (r, _s, e) => { const a = enemySeconds(r); return a > 0 ? (100 * (el(r, e)?.freeze.seconds ?? 0)) / a : 0; } },
  statusUptime: { id: 'statusUptime', label: 'status uptime', unit: '%', description: 'Enemy-seconds under the element\'s status over enemy-seconds alive (status ticks of 0.25 s).', read: (r, _s, e) => { const a = enemySeconds(r); return a > 0 ? (100 * (el(r, e)?.status.enemySeconds ?? 0)) / a : 0; } },
  // Gravity
  grouping: { id: 'grouping', label: 'density', unit: 'enemies', description: 'Other enemies within 1 tile of an enemy, on average (telemetry FULL, sampled every 0.5 s).', read: (r) => tel(r).grouping?.mean ?? null },
  othersAreaHits: { id: 'othersAreaHits', label: 'area hits by the others', unit: 'hits', description: 'Hits of the surrounding towers\' explosions and zones (causes explosion and zone): enemies reached by area attacks.', read: (r, s) => sum(othersOf(r, s).map((x) => zero(x.byCause.explosion, 'hits') + zero(x.byCause.zone, 'hits'))) },
  othersAreaPerShot: { id: 'othersAreaPerShot', label: 'explosion hits per attack, others', unit: 'hits', description: 'Explosion hits of the surrounding towers over the attacks they performed (cause explosion hits / attacks performed).', read: (r, s) => { const o = othersOf(r, s); const a = sum(o.map((x) => x.attacks.performed)); return a > 0 ? sum(o.map((x) => zero(x.byCause.explosion, 'hits'))) / a : 0; } },
  zoneExposure: { id: 'zoneExposure', label: 'element zone exposure', unit: 'enemy-ticks', description: 'Enemy-ticks inside element zones of every tower (one per enemy per zone pulse).', read: (r) => sum(Object.values(tel(r).elements).map((x) => x.zones.enemyTicks)) },
  zoneHits: { id: 'zoneHits', label: 'zone hits', unit: 'hits', description: 'Hits of ground zones and weapon fields of every tower (cause zone).', read: (r) => zero(tel(r).damage.byCause.zone, 'hits') },
  othersChainHits: { id: 'othersChainHits', label: 'chain hits by the others', unit: 'hits', description: 'Hits of the surrounding towers\' chains (cause chain).', read: (r, s) => sum(othersOf(r, s).map((x) => zero(x.byCause.chain, 'hits'))) },
  pullTiles: { id: 'pullTiles', label: 'displacement', unit: 'tiles', description: 'Tiles the element pulled enemies back along the lane.', read: (r, _s, e) => el(r, e)?.pull.tiles ?? 0 },
  // Corrosion
  armourRemoved: { id: 'armourRemoved', label: 'armour removed', unit: 'damage', description: 'Damage regained through the element\'s armour shred (its share of all shred gain).', read: (r, _s, e) => el(r, e)?.armourRemoved ?? 0 },
  armourPrevented: { id: 'armourPrevented', label: 'damage stopped by armour', unit: 'damage', description: 'Damage armour took away from every hit of the defence.', read: (r) => tel(r).damage.prevented.armour },
  othersArmour: { id: 'othersArmour', label: 'armour against the others', unit: 'damage', description: 'Damage armour took away from the surrounding towers\' hits.', read: (r, s) => sum(othersOf(r, s).map((x) => x.damage.armour)) },
  // Radiation
  healingPrevented: { id: 'healingPrevented', label: 'healing prevented', unit: 'health', description: 'Healing by others (Medics) the element\'s cut held back.', read: (r, _s, e) => el(r, e)?.healingPrevented ?? 0 },
  regenerationPrevented: { id: 'regenerationPrevented', label: 'regeneration prevented', unit: 'health', description: 'Own regeneration (and shield recharge) the element\'s cut held back.', read: (r, _s, e) => el(r, e)?.regenerationPrevented ?? 0 },
  repairReceived: { id: 'repairReceived', label: 'repair received', unit: 'health', description: 'Healing, regeneration and shield regained by all enemies.', read: (r) => sum(Object.values(tel(r).enemies).map((k) => k.repair.healed + k.repair.regen + k.repair.shield)) },
  vulnerability: { id: 'vulnerability', label: 'extra incoming damage', unit: 'damage', description: 'Damage added through the element\'s exposed (its share of all extra damage taken), every tower\'s hits.', read: (r, _s, e) => el(r, e)?.vulnerability ?? 0 },
  othersVuln: { id: 'othersVuln', label: 'extra damage taken, others\' hits', unit: 'damage', description: 'Extra damage taken added to the surrounding towers\' hits (marks, exposed of every source).', read: (r, s) => sum(othersOf(r, s).map((x) => x.damage.vulnExtra)) },
  elementDamage: { id: 'elementDamage', label: 'element\'s own damage', unit: 'damage', description: 'Effective damage dealt by the element itself (its dots, blasts, zones).', read: (r, _s, e) => el(r, e)?.damage.effective ?? 0 },
};

/** Which figures each support element's table shows (11.1 to 11.4). `delta` figures are shown as with minus
 *  without (derived, paired over seeds); the others are the whole defence's value (measured). */
export const ELEMENT_FIGURES: Readonly<Partial<Record<ElementId, { delta: string[]; whole: string[] }>>> = {
  frost: { delta: ['inRange', 'alive', 'othersAttacks', 'othersFiring', 'escaped', 'movementLost'], whole: ['freezes', 'freezeSeconds', 'freezeUptime', 'statusUptime'] },
  gravity: { delta: ['othersAreaHits', 'othersAreaPerShot', 'grouping', 'zoneExposure', 'zoneHits', 'othersChainHits', 'othersDamage', 'escaped'], whole: ['pullTiles', 'statusUptime'] },
  corrosion: { delta: ['othersDamage', 'armourPrevented', 'othersArmour', 'escaped'], whole: ['armourRemoved', 'statusUptime'] },
  radiation: { delta: ['repairReceived', 'othersDamage', 'othersVuln', 'escaped'], whole: ['healingPrevented', 'regenerationPrevented', 'vulnerability', 'statusUptime'] },
};

/** Figures shown for a case with no stored element table (electricity, fire, a weapon mechanic ...). */
export const GENERIC_FIGURES = { delta: ['inRange', 'othersAttacks', 'othersDamage', 'movementLost', 'escaped'], whole: ['statusUptime', 'elementDamage'] };
