// Where the framework's files live (owner: RUNNER). Everything on disk is under the repository's `balance/` folder:
// configs/, scenarios/, policies/, baselines/, history/ (kept), out/ and .cache/ (made, ignored by git).
import { join, relative, resolve } from 'node:path';

/** The repository root (this file is src/rpg/balance/io/paths.ts). */
export const ROOT = resolve(import.meta.dir, '../../../..');
/** The balance folder and its parts. */
export const BALANCE = join(ROOT, 'balance');
export const DIRS = {
  configs: join(BALANCE, 'configs'),
  scenarios: join(BALANCE, 'scenarios'),
  policies: join(BALANCE, 'policies'),
  baselines: join(BALANCE, 'baselines'),
  history: join(BALANCE, 'history'),
  out: join(BALANCE, 'out'),
  cache: join(BALANCE, '.cache'),
} as const;

/** A path as typed by a person: absolute, or relative to the current folder; `balance/...` also from the root. */
export function userPath(p: string): string {
  return resolve(process.cwd(), p);
}

/** A path relative to the repository root, for messages and results. */
export const fromRoot = (p: string): string => relative(ROOT, p) || '.';
