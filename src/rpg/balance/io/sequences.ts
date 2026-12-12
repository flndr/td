// The build sequences under balance/policies/*.json by id (for a game's `script:<id>` policy). POLICIES owns the
// format and bundles its stored ones; this only hands the files to the runner (RUNNER).
import { basename } from 'node:path';
import { listFiles, readJson } from './json';
import { DIRS } from './paths';

export function loadSequences(dir: string = DIRS.policies): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of listFiles(dir)) out[basename(f, '.json')] = readJson(f);
  return out;
}
