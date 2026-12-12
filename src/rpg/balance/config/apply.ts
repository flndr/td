// Snapshots, hashes, differences, validation and applying a configuration (CONFIG). Plain TypeScript: no `node:` or
// `Bun` imports, no file access.
//
// applyConfig changes the game's live data IN PLACE (the objects the registry walked), then refreshes every cache
// that holds something computed from that data:
//   - the copies of the tunable objects in src/rpg/sim/rules.ts and src/rpg/data/waves (syncRules, syncWaveNumbers);
//   - composed enemies (src/rpg/sim/enemies/core/compose.ts, per enemy, tier and modifiers): clearComposeCache;
//   - the campaign's made waves (src/rpg/sim/waves/index.ts, per seed): clearCampaignCache.
// Sheets are not cached: the model (src/rpg/model) reads the data objects each time, and a fight computes a tower's
// sheet when the tower is placed or its build changes. A fight's own wave cache lives and dies with the fight.
// So: apply a configuration BEFORE creating the fight it is for, and restore it after the fight is done.
import { clearComposeCache } from '../../sim/enemies/core/compose';
import { syncRules } from '../../sim/rules';
import { syncWaveNumbers } from '../../data/waves';
import { clearCampaignCache } from '../../sim/waves/index';
import { canonicalValues, stableHash, byCodeUnit } from './hash';
import { findTunable, liveValue, registry, type Tunable } from './registry';
import { ConfigError, type AppliedConfig, type BalanceConfig, type ConfigDiff, type ConfigEntry, type ConfigSnapshot, type DiffEntry, type ValidationError, type ValidationResult } from './types';

/* ---------------- snapshots and hashes ---------------- */

function snap(values: Record<string, number>): ConfigSnapshot {
  const sorted: Record<string, number> = {};
  for (const p of Object.keys(values).sort(byCodeUnit)) sorted[p] = values[p];
  return { schema: 1, hash: stableHash(canonicalValues(sorted)), count: Object.keys(sorted).length, values: sorted };
}

/** Every tunable's live value now, with its stable hash. */
export function snapshot(): ConfigSnapshot {
  const values: Record<string, number> = {};
  for (const t of registry().list) values[t.path] = liveValue(t);
  return snap(values);
}

let production: ConfigSnapshot | null = null;
/** The game's data as it ships (the configuration 'production'): the values the registry found when it was built. */
export function productionSnapshot(): ConfigSnapshot {
  if (production) return production;
  const values: Record<string, number> = {};
  for (const t of registry().list) values[t.path] = t.production;
  production = snap(values);
  return production;
}

/** The hash of the data a configuration gives (production with its changes), without applying it. The hash of the
 *  configuration 'production' (no changes) is productionSnapshot().hash. Refuses an invalid configuration. */
export function configHash(config: BalanceConfig): string {
  return configSnapshot(config).hash;
}

/** The snapshot a configuration gives (production with its changes), without applying it. */
export function configSnapshot(config: BalanceConfig): ConfigSnapshot {
  const v = validateConfig(config);
  if (!v.ok) throw new ConfigError(v.errors);
  const values = { ...productionSnapshot().values };
  for (const e of config.set) values[findTunable(e.path)!.path] = e.value;
  return snap(values);
}

/** The differences between two snapshots (path order). */
export function diffSnapshots(a: ConfigSnapshot, b: ConfigSnapshot): ConfigDiff {
  const paths = [...new Set([...Object.keys(a.values), ...Object.keys(b.values)])].sort(byCodeUnit);
  const changed: DiffEntry[] = [];
  for (const p of paths) {
    const x = a.values[p], y = b.values[p];
    if (x !== y && !(Number.isNaN(x) && Number.isNaN(y))) changed.push({ path: p, a: x, b: y });
  }
  return { same: changed.length === 0, changed };
}

/** The differences between what two configurations give (each over production). */
export function diffConfigs(a: BalanceConfig, b: BalanceConfig): ConfigDiff {
  return diffSnapshots(configSnapshot(a), configSnapshot(b));
}

/* ---------------- parsing and validation ---------------- */

const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const FIELDS = new Set(['schema', 'id', 'version', 'description', 'basedOn', 'example', 'set']);

/** The configuration 'production': no changes. */
export function productionConfig(): BalanceConfig {
  return { schema: 1, id: 'production', version: 1, description: "The game's own data, unchanged.", basedOn: productionSnapshot().hash, set: [] };
}

/** Checks the shape of a parsed JSON value and returns it as a configuration, or throws ConfigError with every
 *  reason found. Then checks it fully (validateConfig). */
export function parseConfig(json: unknown): BalanceConfig {
  const errors: ValidationError[] = [];
  const bad = (path: string, reason: string, index?: number) => errors.push(index === undefined ? { path, reason } : { path, index, reason });
  if (typeof json !== 'object' || json === null || Array.isArray(json)) throw new ConfigError([{ path: '', reason: 'a configuration is a JSON object' }]);
  const o = json as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!FIELDS.has(k)) bad(k, `unknown field (known: ${[...FIELDS].join(', ')})`);
  if (o.schema !== 1) bad('schema', 'must be 1');
  if (typeof o.id !== 'string' || !ID.test(o.id)) bad('id', 'must be lower-case letters, digits and "-", at most 64');
  if (typeof o.version !== 'number' || !Number.isInteger(o.version) || o.version < 1) bad('version', 'must be a whole number from 1');
  if (typeof o.description !== 'string') bad('description', 'must be text');
  if (o.basedOn !== undefined && (typeof o.basedOn !== 'string' || !/^[0-9a-f]{16}$/.test(o.basedOn))) bad('basedOn', 'must be a snapshot hash (16 hexadecimal digits)');
  if (o.example !== undefined && typeof o.example !== 'boolean') bad('example', 'must be true or false');
  if (!Array.isArray(o.set)) bad('set', 'must be a list of { path, value }');
  else o.set.forEach((e, i) => {
    if (typeof e !== 'object' || e === null || Array.isArray(e)) { bad('', 'each change is an object { path, value }', i); return; }
    const x = e as Record<string, unknown>;
    for (const k of Object.keys(x)) if (k !== 'path' && k !== 'value') bad(String(x.path ?? ''), `unknown field '${k}' in a change`, i);
    if (typeof x.path !== 'string') bad('', 'path must be text', i);
    if (typeof x.value !== 'number') bad(String(x.path ?? ''), `value must be a number (got ${JSON.stringify(x.value)})`, i);
  });
  if (errors.length) throw new ConfigError(errors);
  const cfg = o as unknown as BalanceConfig;
  const v = validateConfig(cfg);
  if (!v.ok) throw new ConfigError(v.errors);
  return cfg;
}

/** Is `value` allowed at tunable `t`? The reason when not. */
export function checkValue(t: Tunable, value: number): string | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return `value must be a finite number (got ${String(value)})`;
  if (t.type === 'integer' && !Number.isInteger(value)) return `must be a whole number (got ${value})`;
  if (t.min !== undefined && value < t.min) return `${value} is below the lowest allowed value ${t.min}`;
  if (t.max !== undefined && value > t.max) return `${value} is above the highest allowed value ${t.max}`;
  return null;
}

/** Every reason a configuration cannot be applied: unknown path, a path given twice, wrong type, out of bounds,
 *  a `basedOn` that no longer matches the game's data. */
export function validateConfig(config: BalanceConfig): ValidationResult {
  const errors: ValidationError[] = [];
  if (config.basedOn !== undefined && config.basedOn !== productionSnapshot().hash) {
    errors.push({ path: 'basedOn', reason: `written against data ${config.basedOn}, but the game's data is now ${productionSnapshot().hash}: check its changes against the new data, then update basedOn` });
  }
  if (!Array.isArray(config.set)) return { ok: false, errors: [...errors, { path: 'set', reason: 'must be a list of { path, value }' }] };
  const seen = new Map<string, number>();
  config.set.forEach((e: ConfigEntry, i) => {
    const t = findTunable(e.path);
    if (!t) { errors.push({ path: e.path, index: i, reason: `no such tunable (see: config show ${e.path.split('.').slice(0, 2).join('.')})` }); return; }
    const before = seen.get(t.path);
    if (before !== undefined) errors.push({ path: e.path, index: i, reason: `the same number is already set by change ${before}${t.path !== e.path ? ` (as '${t.path}')` : ''}` });
    seen.set(t.path, i);
    const why = checkValue(t, e.value);
    if (why) errors.push({ path: e.path, index: i, reason: why });
  });
  return { ok: errors.length === 0, errors };
}

/* ---------------- applying ---------------- */

let active: { id: string } | null = null;

/** Refreshes every cache computed from the data (see the top of this file). Safe to call at any time. */
export function refreshCaches(): void {
  syncRules();
  syncWaveNumbers();
  clearComposeCache();
  clearCampaignCache();
}

/** Validates everything, then changes the live data in place and refreshes the caches. Throws ConfigError (and
 *  changes nothing) when any entry is wrong or another configuration is still applied. The handle's restore()
 *  puts every number back exactly. */
export function applyConfig(config: BalanceConfig): AppliedConfig {
  productionSnapshot();
  if (active) throw new ConfigError([{ path: '', reason: `the configuration '${active.id}' is still applied: restore it first` }]);
  const v = validateConfig(config);
  if (!v.ok) throw new ConfigError(v.errors);
  const hash = configHash(config);
  const changes: { t: Tunable; from: number; to: number }[] = [];
  for (const e of config.set) {
    const t = findTunable(e.path)!;
    const from = liveValue(t);
    if (!Object.is(from, e.value)) changes.push({ t, from, to: e.value });
  }
  for (const c of changes) c.t.obj[c.t.key] = c.to;
  refreshCaches();
  const me = { id: config.id };
  active = me;
  let on = true;
  return {
    id: config.id,
    hash,
    changed: changes.map((c) => ({ path: c.t.path, from: c.from, to: c.to })),
    get active() { return on; },
    restore() {
      if (!on) return;
      on = false;
      for (let i = changes.length - 1; i >= 0; i--) changes[i].t.obj[changes[i].t.key] = changes[i].from;
      refreshCaches();
      if (active === me) active = null;
    },
  };
}

/** Runs `fn` with `config` applied and restores it afterwards, also when `fn` throws. Synchronous `fn` only (an
 *  asynchronous one would let other work see the changed data). */
export function withConfig<T>(config: BalanceConfig, fn: () => T): T {
  const h = applyConfig(config);
  try { return fn(); } finally { h.restore(); }
}

/** The id of the configuration applied now, or null (production). */
export const activeConfig = (): string | null => active?.id ?? null;
