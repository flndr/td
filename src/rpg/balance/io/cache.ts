// The result cache (owner: RUNNER): balance/.cache/<2 digits>/<key>.json. The key is a hash of everything a result
// depends on: the engine's hash (any change of src/rpg/{sim,data,model} makes a new one), the configuration's hash,
// the scenario's hash, the seed and the settings (telemetry detail, tick cap) and the result format's version.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hashOf } from '../run/hash';
import { RESULT_SCHEMA, type RunResult, type TelemetryDetail } from '../run/types';
import { writeJson } from './json';
import { DIRS } from './paths';

export interface CacheKeyParts {
  engine: string; config: string; scenario: string; seed: number; detail: TelemetryDetail; maxTicks: number;
}

/** The runner's own revision: raised when the runner changes what a result says for the same inputs. */
export const RUNNER_REVISION = 1;

export const cacheKey = (k: CacheKeyParts): string => hashOf({ ...k, schema: RESULT_SCHEMA, runner: RUNNER_REVISION });

const fileOf = (key: string, dir: string) => join(dir, key.slice(0, 2), `${key}.json`);

/** A cached result, or null. */
export function cacheGet(key: string, dir: string = DIRS.cache): RunResult | null {
  const f = fileOf(key, dir);
  if (!existsSync(f)) return null;
  try { return JSON.parse(readFileSync(f, 'utf8')) as RunResult; } catch { return null; }
}

export function cachePut(key: string, r: RunResult, dir: string = DIRS.cache): void {
  writeJson(fileOf(key, dir), r, true);
}
