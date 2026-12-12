// The balancing configuration: shapes (CONFIG; concept/docs/balance/CONFIG.md). Everyone codes against this file.
// Plain TypeScript: no `node:` or `Bun` imports, no file access (the Balance Lab runs it in a browser).
//
// A tunable is one number of the game's own data (src/rpg/data/**, src/rpg/sim/rules.ts, ELEMENT_RULES), reached
// by a stable path. A configuration is a list of `{ path, value }` changes over the game's data as it ships (the
// configuration `production` has none). Applying one validates everything first and changes nothing when any entry
// is wrong; it then changes the live data in place, refreshes every cache that depends on it, and returns a handle
// whose restore() puts every number back exactly.

/** Which part of the owner's brief (section 4) a tunable belongs to. 'limits' are the engine's hard limits (section
 *  14), 'progression' the levels and points of a tower (section 3.2 and 16). */
export type TunableSection = '4.1 towers' | '4.2 forms and upgrades' | '4.3 elements' | '4.4 enemies' | '4.5 waves and economy' | 'limits' | 'progression';

/** 'integer': only whole numbers are accepted (counts, levels, points, waves). */
export type TunableType = 'number' | 'integer';

/** One tunable number, as the registry describes it. */
export interface TunableDesc {
  /** Stable, unique: 'weapon.gunner.base.damage', 'node.p:gunner/fire-rate.r2.rate.pct', 'enemy.bulwark.armour',
   *  'rules.economy.startGold', 'waves.budget.knots.3.1'. Ids appear as they are (they may hold ':', '/', '+', '.'). */
  path: string;
  type: TunableType;
  /** The value now (the live data: production unless a configuration is applied). */
  value: number;
  /** The value the game ships with (production). */
  production: number;
  /** Sane bounds where known (inclusive). Absent: any finite number (an integer if type says so). */
  min?: number;
  max?: number;
  section: TunableSection;
  /** Plain words: what the number is. */
  label: string;
  /** Where it lives ('src/rpg/data/weapons/gunner.ts'). */
  source: string;
  /** A caution a person must read before changing it (what reads it, what it does not change). */
  note?: string;
}

/** One change of a configuration. */
export interface ConfigEntry {
  path: string;
  value: number;
}

/** A named, versioned set of changes (balance/configs/<id>.json). */
export interface BalanceConfig {
  /** File format version: 1. */
  schema: 1;
  /** Short id, letters, digits and '-': 'production', 'example-cheaper-towers'. */
  id: string;
  /** Raised by hand when the changes of a stored configuration change. */
  version: number;
  description: string;
  /** The hash of the production snapshot this configuration was written against (snapshot().hash). Optional; when
   *  given and the game's data has changed since, the configuration is refused (re-read it, then update basedOn). */
  basedOn?: string;
  /** True for a configuration that only shows the format: never applied by default. */
  example?: boolean;
  set: ConfigEntry[];
}

/** Every tunable's value at one moment, serialisable, with a stable hash (the same data gives the same hash on
 *  every machine). */
export interface ConfigSnapshot {
  schema: 1;
  /** 16 hexadecimal digits over the sorted paths and values. */
  hash: string;
  count: number;
  /** path -> value, in sorted path order. */
  values: Record<string, number>;
}

/** One difference between two snapshots or configurations. `a` or `b` undefined: the path is only on one side. */
export interface DiffEntry {
  path: string;
  a: number | undefined;
  b: number | undefined;
}

export interface ConfigDiff {
  same: boolean;
  changed: DiffEntry[];
}

/** Why an entry of a configuration was refused. `index` is the entry's place in `set` (absent for the whole file). */
export interface ValidationError {
  path: string;
  index?: number;
  reason: string;
}

export interface ValidationResult {
  ok: boolean;
  errors: ValidationError[];
}

/** What applyConfig returns. */
export interface AppliedConfig {
  readonly id: string;
  /** configHash() of what was applied (the snapshot hash of the data while it is applied). */
  readonly hash: string;
  /** Every number that changed, with its value before. */
  readonly changed: readonly { path: string; from: number; to: number }[];
  /** True until restore() is called. */
  readonly active: boolean;
  /** Puts every changed number back exactly and refreshes the caches again. Calling it twice does nothing. */
  restore(): void;
}

/** Thrown by applyConfig (and parseConfig) with every reason found; nothing was changed. */
export class ConfigError extends Error {
  constructor(readonly errors: ValidationError[]) {
    super(`configuration refused:\n${errors.map((e) => `  ${e.path || '(file)'}${e.index !== undefined ? ` [set ${e.index}]` : ''}: ${e.reason}`).join('\n')}`);
    this.name = 'ConfigError';
  }
}

/** A reference entity (the owner's brief section 5): an analytical baseline read from the game's data. */
export interface ReferenceEntity {
  id: 'standard-grunt' | 'unspecialised-gunner';
  label: string;
  /** The wave (Grunt) or level (Gunner) it was read at. */
  at: number;
  /** Its numbers at that wave or level, with their units in `units`. */
  values: Record<string, number>;
  units: Record<string, string>;
  source: string;
}
