// The engine's hash (owner: RUNNER): one hash over every source file under src/rpg/sim, src/rpg/data and
// src/rpg/model (their paths and bytes, in sorted order). Any change there changes it, which invalidates every
// cached result. Computed once per process.
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { stableHash } from '../run/hash';
import { listFiles } from './json';
import { ROOT } from './paths';

/** The folders whose sources make the engine. */
export const ENGINE_DIRS = ['src/rpg/sim', 'src/rpg/data', 'src/rpg/model'] as const;

let cached = '';
/** 16 hexadecimal digits over the engine's sources (`fresh`: read the files again; `root`: another checkout). */
export function engineHash(fresh = false, root: string = ROOT): string {
  if (cached && !fresh && root === ROOT) return cached;
  const parts: string[] = [];
  for (const d of ENGINE_DIRS) {
    for (const ext of ['.ts', '.tsx', '.json']) {
      for (const file of listFiles(join(root, d), ext)) parts.push(`${relative(root, file)}\n${readFileSync(file, 'utf8')}`);
    }
  }
  parts.sort();
  const h = stableHash(parts.join('\n\u0000\n'));
  if (root === ROOT) cached = h;
  return h;
}
