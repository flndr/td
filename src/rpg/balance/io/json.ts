// Reading and writing JSON files (owner: RUNNER): the helpers every command uses. Errors name the file and say
// what is wrong. Writing makes the folders it needs and ends the text with a newline.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, appendFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fromRoot } from './paths';

/** Parsed JSON of a file; throws "<file>: <why>" when it is missing or not JSON. */
export function readJson<T = unknown>(file: string): T {
  if (!existsSync(file)) throw new Error(`${fromRoot(file)}: no such file`);
  const text = readFileSync(file, 'utf8');
  try { return JSON.parse(text) as T; } catch (e) { throw new Error(`${fromRoot(file)}: not JSON (${(e as Error).message})`); }
}

/** Writes `value` as JSON (two-space indented unless `compact`), making the folders on the way. */
export function writeJson(file: string, value: unknown, compact = false): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${compact ? JSON.stringify(value) : JSON.stringify(value, null, 2)}\n`);
}

/** Appends one value as a line of JSON (a JSON-lines file: one result per line, for big batches). */
export function appendJsonLine(file: string, value: unknown): void {
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, `${JSON.stringify(value)}\n`);
}

/** Every line of a JSON-lines file, parsed. */
export function readJsonLines<T = unknown>(file: string): T[] {
  if (!existsSync(file)) throw new Error(`${fromRoot(file)}: no such file`);
  return readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).map((l, i) => {
    try { return JSON.parse(l) as T; } catch (e) { throw new Error(`${fromRoot(file)} line ${i + 1}: not JSON (${(e as Error).message})`); }
  });
}

/** Every file under `dir` (recursively) whose name ends with `ext`, sorted; [] when the folder does not exist. */
export function listFiles(dir: string, ext = '.json'): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d).sort()) {
      if (name.startsWith('.')) continue;
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p); else if (name.endsWith(ext)) out.push(p);
    }
  };
  walk(dir);
  return out;
}

export { existsSync };
