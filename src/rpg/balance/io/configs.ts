// Configurations from balance/configs/<id>.json (CONFIG's format; read with CONFIG's parseConfig). 'production'
// needs no file: the game's own numbers. Owner of the format: CONFIG; this is only the reading (RUNNER).
import { existsSync } from 'node:fs';
import { parseConfig, productionConfig } from '../config/apply';
import type { BalanceConfig } from '../config/types';
import { readJson } from './json';
import { DIRS, fromRoot, userPath } from './paths';

/** A configuration by id (balance/configs/<id>.json) or by file path; 'production' is built in. */
export function loadConfig(ref: string): BalanceConfig {
  if (ref === 'production') return productionConfig();
  const file = ref.endsWith('.json') ? userPath(ref) : `${DIRS.configs}/${ref}.json`;
  if (!existsSync(file)) throw new Error(`no configuration '${ref}' (looked for ${fromRoot(file)})`);
  try { return parseConfig(readJson(file)); } catch (e) { throw new Error(`${fromRoot(file)}: ${(e as Error).message}`); }
}
