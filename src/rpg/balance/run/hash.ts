// Hashes of the framework (owner: RUNNER): canonical JSON (keys sorted, numbers written the same way everywhere)
// hashed with CONFIG's stableHash (16 hexadecimal digits, integer arithmetic only), and the runner's own hash of a
// fight's state for fights without FightTest.stateHash. Browser-safe.
import { byCodeUnit, numberText, stableHash } from '../config/hash';
import type { FightView } from '../../sim/contract';

export { stableHash };

/** JSON with object keys sorted by code unit at every depth (arrays keep their order); undefined fields left out;
 *  non-finite numbers written as null. The same value gives the same text on every machine. */
export function canonicalJson(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number') return Number.isFinite(value) ? numberText(value) : 'null';
  if (typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => (v === undefined ? 'null' : canonicalJson(v))).join(',')}]`;
  if (typeof value === 'object') {
    const o = value as Record<string, unknown>;
    const keys = Object.keys(o).filter((k) => o[k] !== undefined && typeof o[k] !== 'function').sort(byCodeUnit);
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(',')}}`;
  }
  return 'null';
}

/** The hash of a value's canonical JSON. */
export const hashOf = (value: unknown): string => stableHash(canonicalJson(value));

/** A fight's state as one hash: FightTest.stateHash() when the fight has it (ENGINE's, complete); otherwise the
 *  runner's own over the public view (time, wave, gold, gate, statistics, every tower's build, level, experience and
 *  totals, every enemy's id, place, health, shield and status, every projectile's place). */
export function fightHash(f: FightView): string {
  const own = (f as unknown as { stateHash?: () => string | number }).stateHash;
  if (typeof own === 'function') return String(own.call(f));
  return viewHash(f);
}

/** The runner's hash of a fight's public view (see fightHash). */
export function viewHash(f: FightView): string {
  const parts: (string | number)[] = [f.tick, f.time, f.wave, f.gold, f.gate, f.over ? 1 : 0, f.stats.kills, f.stats.leaked, f.stats.goldEarned, f.stats.dealt, f.stats.dropped];
  for (const t of f.towers) {
    parts.push('T', t.id, t.c, t.r, t.weapon, t.level, t.xp, t.dealt, t.kills, t.spent, t.targeting, t.target, t.shots, t.build.secondary ?? '', t.build.element ?? '');
    for (const k of Object.keys(t.build.ranks).sort(byCodeUnit)) parts.push(k, t.build.ranks[k]);
  }
  for (const e of f.enemies) {
    if (!e.alive) continue;
    parts.push('E', e.id, e.arch ?? e.kind, e.x, e.y, e.d, e.hp, e.shield, e.status);
  }
  for (const p of f.projectiles) parts.push('P', p.id, p.x, p.y);
  return stableHash(parts.map((x) => (typeof x === 'number' ? numberText(x) : x)).join('|'));
}
