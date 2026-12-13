// What a matrix keeps of one run (owner: MATRIX): a small extract of RUNNER's RunResult and ENGINE's telemetry,
// so a batch of thousands of runs never holds whole results. Every figure is copied, none is computed: the
// matrices' arithmetic is STATS' (./assemble.ts).
//
// Browser-safe.
import type { RunResult } from '../../run/types';
import type { DamageSummary, FightTelemetry } from '../../telemetry/types';
import type { RunSample } from './types';

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);

/** The extract of one run. Needs telemetry ('totals' or 'full'); throws when the run was made without it. */
export function sampleOf(r: RunResult): RunSample {
  const t = r.telemetry;
  if (!t) throw new Error(`run ${r.scenario.id} seed ${r.seed} has no telemetry (detail 'off'): the matrices need 'totals' or 'full'`);
  const towers = t.towers;
  const d = (f: (x: FightTelemetry['towers'][number]) => number) => sum(towers.map(f));
  const dmg = (f: (x: DamageSummary) => number) => d((x) => f(x.damage));
  const c = t.damage.categories;
  const elId = r.towers.length ? firstElement(t) : null;
  const el = elId ? t.elements[elId] : undefined;
  let slow = 0, stun = 0, healed = 0, regen = 0, shield = 0;
  for (const k of Object.keys(t.enemies).sort()) {
    const e = t.enemies[k];
    slow += e.movementLost.slow; stun += e.movementLost.stun;
    healed += e.repair.healed; regen += e.repair.regen; shield += e.repair.shield;
  }
  const o = r.outcome;
  return {
    resultHash: r.hash,
    scenarioHash: r.scenario.hash,
    seed: r.seed,
    stoppedBy: o.stoppedBy,
    time: o.time,
    threat: { ...o.threat },
    bodies: { introduced: o.enemies.introduced, eliminated: o.enemies.eliminated, escaped: o.enemies.escaped, remaining: o.enemies.remaining },
    gateLost: o.gate.lost,
    tower: {
      raw: dmg((x) => x.raw), effective: dmg((x) => x.effective), health: dmg((x) => x.health), shield: dmg((x) => x.shield),
      overkill: dmg((x) => x.overkill), armour: dmg((x) => x.armour), protected: dmg((x) => x.protected),
      kills: d((x) => x.kills), attacks: d((x) => x.attacks.performed), successful: d((x) => x.attacks.successful),
      acquired: d((x) => x.targets.acquired), switched: d((x) => x.targets.switched),
      firing: d((x) => x.time.firing), charging: d((x) => x.time.charging), noTarget: d((x) => x.time.noTarget), seconds: d((x) => x.seconds),
      missedDamage: d((x) => x.attacks.missedDamage), sheetDps: d((x) => x.sheetDps), threatEliminated: d((x) => x.threatEliminated),
      elementEffective: d((x) => x.bySource.element.effective),
    },
    categories: {
      direct: c.direct.effective, overTime: c.overTime.effective, area: c.area.effective, chain: c.chain.effective,
      triggered: c.triggeredElemental.effective, percentHealth: c.percentHealth.effective, secondary: c.secondary.effective,
      lasting: c.overTime.effective + (t.damage.byCause.zone?.effective ?? 0) + sum(Object.keys(t.elements).sort().map((k) => t.elements[k].damageBy.zone.effective)),
    },
    element: el && elId ? {
      id: elId, applications: el.applications, statusOn: el.status.on, statusSeconds: el.status.enemySeconds, thresholds: el.thresholds,
      explosions: el.explosions.count, explosionTargets: el.explosions.targets, spreads: el.spreads.count, spreadTargets: el.spreads.targets,
      chains: el.chains.count, chainJumps: el.chains.jumps, zones: el.zones.made, zoneSeconds: el.zones.seconds,
      freezes: el.freeze.count, freezeSeconds: el.freeze.seconds, pullTiles: el.pull.tiles,
      armourRemoved: el.armourRemoved, vulnerability: el.vulnerability, healingPrevented: el.healingPrevented,
      regenerationPrevented: el.regenerationPrevented, effective: el.damage.effective,
    } : null,
    enemies: { slowTiles: slow, stunTiles: stun, healed, regen, shieldRegained: shield },
    grouping: t.grouping ? t.grouping.mean : null,
  };
}

/** The element the run's telemetry reports (the matrices put at most one element on the board). */
function firstElement(t: FightTelemetry): string | null {
  const ids = Object.keys(t.elements).sort();
  return ids[0] ?? null;
}
