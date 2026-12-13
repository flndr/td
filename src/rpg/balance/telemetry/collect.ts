// The collector (owner: ENGINE): the fight's raw counts (src/rpg/sim/telemetry.ts RawTelemetry) as one structured,
// serialisable object (./types.ts FightTelemetry), sections 9.1 to 9.6 of the owner's brief. Pure: no fight, no file.
// Numbers are rounded to 6 decimals; keys are written in a fixed order, so JSON.stringify of equal inputs is equal.
//
// Browser-safe: no `node:` or `Bun` imports.
import { ELEMENTS, PAIRS, WEAPONS } from '../../data';
import { RULES } from '../../data/rules';
import type { NodeDef } from '../../contract';
import type { Cause } from '../../sim/contract';
import {
  DAMAGE_FIELDS, ELEMENT_DAMAGE_KINDS, GOLD_SOURCES, GOLD_SPENDS, NF, STATUS_KINDS, TM_CAUSES, TM_ELEMENTS, TM_ENEMIES, TM_SOURCES, WAVE_FIELDS, XP_SOURCES,
  type RawTelemetry, type RawTower,
} from '../../sim/telemetry';
import { TELEMETRY_SCHEMA, TELEMETRY_SCHEMA_VERSION, type DamageSummary, type ElementTelemetry, type EnemyKindTelemetry, type FightTelemetry, type TowerTelemetry } from './types';

const r6 = (x: number): number => (Number.isFinite(x) ? Math.round(x * 1e6) / 1e6 : 0);
const ratio = (a: number, b: number): number | null => (b > 0 ? r6(a / b) : null);
const TICK = 1 / 60;

/** Every node of the data by id (weapon trees, lent masteries, pairings, element trees): kinds and costs. */
const NODES = new Map<string, NodeDef>();
for (const w of Object.values(WEAPONS)) { for (const n of w.primary) NODES.set(n.id, n); for (const n of w.secondary.nodes) NODES.set(n.id, n); }
for (const p of Object.values(PAIRS)) if (p) for (const n of p.nodes) NODES.set(n.id, n);
for (const e of Object.values(ELEMENTS)) if (e) for (const n of e.nodes) NODES.set(n.id, n);

/** One damage row (DAMAGE_FIELDS order, at `o` in `a`) as a DamageSummary; several rows summed with `rows`. */
function summary(a: readonly number[], o = 0): DamageSummary { return summaryOf(rowAt(a, o)); }
function rowAt(a: readonly number[], o: number): number[] { return a.slice(o, o + NF); }
function sumRows(rows: number[][]): number[] {
  const out = new Array<number>(NF).fill(0);
  for (const r of rows) for (let i = 0; i < NF; i++) out[i] += r[i] ?? 0;
  return out;
}
function summaryOf(v: readonly number[]): DamageSummary {
  const f = (k: (typeof DAMAGE_FIELDS)[number]): number => v[DAMAGE_FIELDS.indexOf(k)] ?? 0;
  const effective = f('shield') + f('health');
  return {
    hits: r6(f('hits')), raw: r6(f('raw')), critExtra: r6(f('critExtra')), crits: r6(f('crits')), vulnExtra: r6(f('vulnExtra')),
    protected: r6(f('protected')), shield: r6(f('shield')), shieldRaw: r6(f('shieldRaw')), armour: r6(f('armour')), health: r6(f('health')),
    overkill: r6(f('overkill')), kills: r6(f('kills')), effective: r6(effective), efficiency: ratio(effective, f('raw')),
    shredGain: r6(f('shredGain')), elementShred: r6(f('elementShred')), elementVuln: r6(f('elementVuln')),
  };
}
const causeRow = (a: readonly number[], c: Cause): number[] => rowAt(a, TM_CAUSES.indexOf(c) * NF);
const named = (names: readonly string[], v: readonly number[]): Record<string, number> => {
  const o: Record<string, number> = {};
  names.forEach((n, i) => { o[n] = r6(v[i] ?? 0); });
  return o;
};

/** Weapon points by tree (p primary, s the lent mastery, x the pairing; keystones apart) and element points of a
 *  build's ranks, from the data's node costs. */
function pointsOf(ranks: Readonly<Record<string, number>>): { primary: number; secondary: number; pairing: number; keystones: number; element: number } {
  const out = { primary: 0, secondary: 0, pairing: 0, keystones: 0, element: 0 };
  for (const id of Object.keys(ranks).sort()) {
    const n = NODES.get(id), rk = ranks[id] ?? 0;
    // the model's rule (the sheet's pointsSpent): a tree's free root costs nothing (the weapon root p:<w>/root has kind
    // 'attribute'), the second weapon's gateway the rule's price
    if (!n || rk <= 0 || n.kind === 'root' || id.endsWith('/root')) continue;
    let cost = 0;
    for (let k = 1; k <= rk; k++) cost += n.kind === 'gateway' ? RULES.gateway.cost : n.cost[k - 1] ?? n.cost[n.cost.length - 1] ?? 0;
    const tree = id[0];
    if (tree === 'e') out.element += cost;
    else if (n.kind === 'keystone' || n.kind === 'hybridKeystone') out.keystones += cost;
    else if (tree === 's') out.secondary += cost;
    else if (tree === 'x') out.pairing += cost;
    else out.primary += cost;
  }
  return out;
}
function unlockKind(what: string): string {
  if (what.startsWith('secondary:')) return 'secondary';
  if (what.startsWith('element:')) return 'element';
  const n = NODES.get(what);
  if (!n) return 'node';
  if (n.kind === 'keystone') return n.id.startsWith('p:') ? 'form' : 'keystone';
  if (n.kind === 'hybridKeystone') return 'synergy';
  return n.kind;
}

function tower(t: RawTower, end: number, full: boolean): TowerTelemetry {
  const stood = Math.max(TICK, (t.sold ? t.sold.time : end) - t.born);
  const total = summaryOf(sumRows(TM_CAUSES.map((c) => causeRow(t.damage, c))));
  const byCause: Partial<Record<Cause, DamageSummary>> = {};
  const shots: Partial<Record<Cause, { shots: number; hit: number }>> = {};
  TM_CAUSES.forEach((c, i) => {
    const row = rowAt(t.damage, i * NF);
    if (row[0] > 0) byCause[c] = summaryOf(row);
    if ((t.shots[i] ?? 0) > 0) shots[c] = { shots: t.shots[i], hit: t.shotsHit[i] ?? 0 };
  });
  const iA = TM_CAUSES.indexOf('attack'), iR = TM_CAUSES.indexOf('repeat');
  const pts = pointsOf(t.ranks);
  const gold = t.price + t.training;
  const threat = t.threatKilled + t.threatUnborn;
  const xp = named(XP_SOURCES, t.xpBy);
  let byEnemy: Record<string, DamageSummary> | null = null;
  if (full && t.byEnemy) {
    byEnemy = {};
    TM_ENEMIES.forEach((id, i) => { const row = rowAt(t.byEnemy!, i * NF); if (row[0] > 0) byEnemy![id] = summaryOf(row); });
  }
  let byMechanic: Record<string, DamageSummary> | null = null;
  if (full && t.byName) { byMechanic = {}; for (const k of Object.keys(t.byName).sort()) byMechanic[k] = summaryOf(t.byName[k]); }
  return {
    id: t.id, weapon: t.weapon, tile: [t.c, t.r], born: r6(t.born), bornWave: t.bornWave, sold: t.sold ? { time: r6(t.sold.time), wave: t.sold.wave, refund: r6(t.sold.refund) } : null,
    seconds: r6(stood),
    attacks: {
      performed: (t.shots[iA] ?? 0) + (t.shots[iR] ?? 0), successful: (t.shotsHit[iA] ?? 0) + (t.shotsHit[iR] ?? 0), byCause: shots,
      cancelled: t.fireCancelled, missed: t.missed, missedDamage: r6(t.missedDamage),
    },
    targets: { acquired: t.acquired, switched: t.switched, lost: t.lost },
    time: { firing: r6(t.ticksFiring * TICK), charging: r6(t.ticksCharging * TICK), noTarget: r6(t.ticksNoTarget * TICK), paused: r6(t.ticksPaused * TICK) },
    damage: total,
    byCause,
    bySource: {
      primary: summary(t.bySource, 0), secondary: summary(t.bySource, NF), keystone: summary(t.bySource, 2 * NF), element: summary(t.bySource, 3 * NF),
    },
    byEnemy, byMechanic,
    effectiveDps: r6(total.effective / stood),
    sheetDps: r6(t.sheetDps), sheetDamage: r6(t.sheetDamage),
    kills: t.kills, threatEliminated: r6(threat), threatUnborn: r6(t.threatUnborn),
    investment: {
      gold: r6(gold), price: r6(t.price), training: r6(t.training), moves: r6(t.moves), level: t.level,
      points: { primary: pts.primary, secondary: pts.secondary, pairing: pts.pairing, keystones: pts.keystones, weapon: pts.primary + pts.secondary + pts.pairing + pts.keystones, element: pts.element },
      xp: { settled: r6(t.xpSettled), damage: xp.damage, kill: xp.kill, assist: xp.assist, pool: xp.pool, training: xp.training },
    },
    efficiency: {
      damagePerGold: ratio(total.effective, gold), threatPerGold: ratio(threat, gold),
      threatPerPoint: ratio(threat, pts.primary + pts.secondary + pts.pairing + pts.keystones + pts.element),
    },
    statuses: named(STATUS_KINDS, t.statuses),
    blasts: { count: t.blasts ?? 0, enemies: t.blastHits ?? 0, perBlast: ratio(t.blastHits ?? 0, t.blasts ?? 0) },
    fields: { count: t.fields ?? 0, enemyTicks: t.fieldEnemyTicks ?? 0 },
    pushTiles: r6(t.pushTiles ?? 0),
    coverage: full ? { seconds: r6(t.inRangeSeconds ?? 0), enemySeconds: r6(t.enemySecondsInRange ?? 0) } : null,
    progress: {
      levels: t.levels.map(([level, time, wave]) => ({ level, time: r6(time), wave })),
      unlocks: t.unlocks.map(([what, time, wave]) => ({ what, kind: unlockKind(what), time: r6(time), wave })),
    },
  };
}

/** The structured telemetry of a run from the recorder's raw counts (TelemetryRecorder.close(fight) first). */
export function collectTelemetry(raw: RawTelemetry): FightTelemetry {
  if (raw.v !== 1) throw new Error(`telemetry: raw version ${String(raw.v)} is not known`);
  const full = raw.detail === 'full';
  const D = raw.damage;
  const byCause = {} as Record<Cause, DamageSummary>;
  for (const c of TM_CAUSES) byCause[c] = summaryOf(causeRow(D, c));
  const elRows = (kinds: readonly (typeof ELEMENT_DAMAGE_KINDS)[number][]): number[] =>
    sumRows(raw.elements.flatMap((e) => kinds.map((k) => rowAt(e.damage, ELEMENT_DAMAGE_KINDS.indexOf(k) * NF))));
  const C = (...cs: Cause[]): number[] => sumRows(cs.map((c) => causeRow(D, c)));
  const total = summaryOf(C(...TM_CAUSES));

  const towers = raw.towers.map((t) => tower(t, raw.end, full));

  const enemies: Record<string, EnemyKindTelemetry> = {};
  for (const k of raw.enemies) {
    if (!(k.spawned > 0) && !((k.damage[0] ?? 0) > 0)) continue;
    const ended = k.killed + k.leaked;
    const n = Math.max(1, k.spawned);
    enemies[k.id] = {
      spawned: k.spawned, offspring: k.offspring, killed: k.killed, escaped: k.leaked,
      atGate: { health: r6(k.leakHp), shield: r6(k.leakShield), gateLost: r6(k.leakGate) },
      secondsAlive: r6(k.aliveSeconds / n), distance: r6(k.distance / n),
      inRange: full ? r6(k.inRange / n) : null,
      received: summaryOf(k.damage),
      repair: { healed: r6(k.healed), healPrevented: r6(k.healPrevented), regen: r6(k.regen), regenPrevented: r6(k.regenPrevented), shield: r6(k.shieldRegen), shieldPrevented: r6(k.shieldRegenPrevented) },
      statuses: named(STATUS_KINDS, k.statuses),
      released: k.released,
      movementLost: { slow: r6(k.slowLoss), stun: r6(k.stunLoss) },
      threat: { introduced: r6(k.threatIn), killed: r6(k.threatKilled), escaped: r6(k.threatEscaped) },
    };
    void ended;
  }

  const elements: Record<string, ElementTelemetry> = {};
  for (const e of raw.elements) {
    if (!(e.applications > 0) && !e.damage.some((x) => x > 0)) continue;
    const kind = (k: (typeof ELEMENT_DAMAGE_KINDS)[number]): DamageSummary => summary(e.damage, ELEMENT_DAMAGE_KINDS.indexOf(k) * NF);
    elements[e.id] = {
      applications: e.applications,
      buildup: { asked: r6(e.buildupAsked), added: r6(e.buildup), resisted: r6(e.resisted), overflow: r6(e.overflow) },
      status: { on: e.statusOn, enemySeconds: r6(e.statusSeconds), maxMeter: r6(e.maxMeter), maxStacks: r6(e.maxStacks) },
      thresholds: e.thresholds, deaths: e.deaths,
      explosions: { count: e.explosions, targets: e.explosionTargets },
      spreads: { count: e.spreads, targets: e.spreadTargets, byDepth: [...e.spreadDepth], maxDepth: e.spreadDepth.length ? e.spreadDepth.length - 1 : 0 },
      chains: { count: e.chains, jumps: e.chainJumps },
      zones: { made: e.zones, renewed: e.zoneMerges, seconds: r6(e.zoneSeconds), enemyTicks: e.zoneHits, enemies: e.zoneEnemies, damage: kind('zone') },
      freeze: { count: e.freezes, seconds: r6(e.freezeSeconds) },
      pull: { orders: e.pulls, tiles: r6(e.pulledTiles) },
      armourRemoved: r6(e.shredGain), vulnerability: r6(e.vulnGain), healingPrevented: r6(e.healPrevented), regenerationPrevented: r6(e.regenPrevented),
      damage: summaryOf(sumRows(ELEMENT_DAMAGE_KINDS.map((k) => rowAt(e.damage, ELEMENT_DAMAGE_KINDS.indexOf(k) * NF)))),
      damageBy: { dot: kind('dot'), direct: kind('direct'), explosion: kind('explosion'), chain: kind('chain'), health: kind('health'), zone: kind('zone') },
    };
  }

  const T = raw.threat;
  const eliminated = T.killed + T.unborn + T.dropped;
  const ec = raw.economy;
  const earned = named(GOLD_SOURCES, ec.earned), spent = named(GOLD_SPENDS, ec.spent);
  const pts = { primary: 0, secondary: 0, pairing: 0, keystones: 0, weapon: 0, element: 0 };
  for (const t of towers) {
    const p = t.investment.points;
    pts.primary += p.primary; pts.secondary += p.secondary; pts.pairing += p.pairing; pts.keystones += p.keystones; pts.weapon += p.weapon; pts.element += p.element;
  }
  const xpBy: Record<string, number> = {};
  let xpAll = 0;
  for (const t of towers) { xpBy[String(t.id)] = t.investment.xp.settled; xpAll += t.investment.xp.settled; }
  // first time any tower reached a level mark or an unlock of each kind
  const firsts = new Map<string, { what: string; time: number; wave: number; tower: number }>();
  const note = (what: string, time: number, wave: number, tower: number) => { const o = firsts.get(what); if (!o || time < o.time) firsts.set(what, { what, time, wave, tower }); };
  for (const t of towers) {
    for (const l of t.progress.levels) for (const mark of [5, 8, 10, 12, 14, 20, 30, 40]) if (l.level >= mark) note(`level ${mark}`, l.time, l.wave, t.id);
    for (const u of t.progress.unlocks) if (u.kind === 'secondary' || u.kind === 'form' || u.kind === 'element' || u.kind === 'synergy' || u.kind === 'keystone') note(u.kind, u.time, u.wave, t.id);
  }
  const P = raw.perf;
  const wi = (k: (typeof WAVE_FIELDS)[number]) => 1 + WAVE_FIELDS.indexOf(k);
  return {
    schema: TELEMETRY_SCHEMA, version: TELEMETRY_SCHEMA_VERSION, detail: raw.detail,
    span: { start: r6(raw.start), end: r6(raw.end), seconds: r6(raw.end - raw.start) },
    damage: {
      total, byCause,
      categories: {
        direct: summaryOf(C('attack', 'repeat')),
        overTime: summaryOf(sumRows([C('dot', 'link'), elRows(['dot'])])),
        area: summaryOf(sumRows([C('explosion', 'zone'), elRows(['explosion', 'zone'])])),
        chain: summaryOf(sumRows([C('chain'), elRows(['chain'])])),
        triggeredElemental: summaryOf(elRows(['direct', 'explosion', 'chain', 'health'])),
        percentHealth: summaryOf(elRows(['health'])),
        secondary: summaryOf(C('projectile', 'discharge')),
        other: summaryOf(C('effect')),
      },
      critical: { hits: total.crits, extra: total.critExtra },
      prevented: { armour: total.armour, protection: total.protected, shieldRaw: total.shieldRaw },
      lost: {
        missedShots: raw.towers.reduce((s, t) => s + t.missed, 0), missedDamage: r6(raw.towers.reduce((s, t) => s + t.missedDamage, 0)),
        deadTargetEffects: raw.deadTarget.count, deadTargetDamage: r6(raw.deadTarget.damage),
        dropped: Object.fromEntries(Object.keys(raw.dropped).sort().map((k) => [k, raw.dropped[k]])),
      },
    },
    towers,
    enemies,
    elements,
    threat: {
      introduced: r6(T.introduced), eliminated: r6(eliminated), killed: r6(T.killed), unborn: r6(T.unborn), dropped: r6(T.dropped), escaped: r6(T.escaped),
      remaining: r6(T.remaining), imbalance: r6(T.introduced - eliminated - T.escaped - T.remaining), extraOffspring: T.extraOffspring,
    },
    economy: {
      initial: r6(ec.startGold),
      earned: { total: r6(ec.earned.reduce((a, b) => a + b, 0)), kill: earned.kill, call: earned.call, sell: earned.sell, test: earned.test },
      spent: { total: r6(ec.spent.reduce((a, b) => a + b, 0)), towers: spent.tower, training: spent.training, moves: spent.move, respec: spent.respec },
      remaining: r6(ec.endGold),
      points: pts,
      experience: { total: r6(xpAll), byTower: xpBy },
      unlocks: [...firsts.values()].sort((a, b) => a.time - b.time || a.what.localeCompare(b.what)),
    },
    performance: {
      ticks: P.ticks, simSeconds: r6(P.simSeconds), wallMs: r6(P.wallMs), msPerTick: P.ticks ? r6(P.wallMs / P.ticks) : 0, maxTickMs: r6(P.maxTickMs),
      peakEnemies: P.peakEnemies, peakProjectiles: P.peakProjectiles, peakFields: P.peakFields, peakElementZones: P.peakElementZones,
      peakStatuses: full ? P.peakStatuses : null, peakQueue: P.peakQueue, peakDelayed: P.peakDelayed, peakElementQueue: P.peakElementQueue,
      peakOffspringWaiting: P.peakOffspringWaiting, memory: null,
    },
    waves: raw.waves.map((w) => ({
      wave: w[0], sentAt: w[wi('sentAt')] >= 0 ? r6(w[wi('sentAt')]) : null, clearedAt: w[wi('clearedAt')] >= 0 ? r6(w[wi('clearedAt')]) : null,
      spawned: w[wi('spawned')], offspring: w[wi('offspring')], killed: w[wi('killed')], escaped: w[wi('leaked')],
      threatIn: r6(w[wi('threatIn')]), threatEliminated: r6(w[wi('threatKilled')] + w[wi('threatUnborn')] + w[wi('threatDropped')]),
      threatEscaped: r6(w[wi('threatEscaped')]), gateLost: r6(w[wi('gateLost')]), killGold: r6(w[wi('killGold')]),
    })),
    grouping: raw.grouping ? { samples: raw.grouping.samples, mean: r6(raw.grouping.mean), max: raw.grouping.max } : null,
    fight: { ...raw.fight, gold: r6(raw.fight.gold), dealt: r6(raw.fight.dealt) },
  };
}

/** Tools: the element ids, sources and statuses the telemetry is indexed by. */
export const TELEMETRY_INDEX = { causes: TM_CAUSES, sources: TM_SOURCES, enemies: TM_ENEMIES, elements: TM_ELEMENTS, statuses: STATUS_KINDS } as const;
