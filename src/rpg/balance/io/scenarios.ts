// Stored scenarios (owner: RUNNER): balance/scenarios/**.json, one scenario per file or a file holding a list
// (a JSON array, or { "scenarios": [...] }). Every scenario is validated as it is read; an error names the file, the
// scenario's place in it and every issue.
import { existsSync, statSync } from 'node:fs';
import { basename, dirname, relative } from 'node:path';
import { ScenarioError, parseScenario, serialiseScenario } from '../scenario/validate';
import type { BalanceScenario, StoredScenario } from '../scenario/types';
import { listFiles, readJson } from './json';
import { DIRS, fromRoot, userPath } from './paths';
import { writeFileSync, mkdirSync } from 'node:fs';

/** The scenarios of one file (validated). */
export function loadScenarioFile(file: string): StoredScenario[] {
  const v = readJson(file);
  const list = Array.isArray(v) ? v : v && typeof v === 'object' && Array.isArray((v as { scenarios?: unknown }).scenarios) ? (v as { scenarios: unknown[] }).scenarios : [v];
  const many = list.length > 1 || Array.isArray(v) || (v as { scenarios?: unknown }).scenarios !== undefined;
  return list.map((x, i) => {
    try { return { scenario: parseScenario(x), file: fromRoot(file) }; } catch (e) {
      if (e instanceof ScenarioError) throw new ScenarioError(e.issues, `in ${fromRoot(file)}${many ? ` [${i}]` : ''}`);
      throw e;
    }
  });
}

/** Every stored scenario under a folder (default balance/scenarios), sorted by file; duplicate ids refused. */
export function loadScenarios(dir: string = DIRS.scenarios): StoredScenario[] {
  const out: StoredScenario[] = [];
  const seen = new Map<string, string>();
  for (const f of listFiles(dir)) for (const s of loadScenarioFile(f)) {
    const had = seen.get(s.scenario.id);
    if (had) throw new Error(`scenario id '${s.scenario.id}' is in ${had} and in ${s.file}: ids must be unique`);
    seen.set(s.scenario.id, s.file);
    out.push(s);
  }
  return out;
}

/** One scenario by id (searched under balance/scenarios) or by file (a file of one scenario, or `file#id`). */
export function findScenario(ref: string): StoredScenario {
  const [path, id] = ref.split('#');
  const p = userPath(path);
  if (path.endsWith('.json') || (existsSync(p) && statSync(p).isFile())) {
    const all = loadScenarioFile(p);
    if (id) { const s = all.find((x) => x.scenario.id === id); if (!s) throw new Error(`${fromRoot(p)} has no scenario '${id}' (it has ${all.map((x) => x.scenario.id).join(', ')})`); return s; }
    if (all.length !== 1) throw new Error(`${fromRoot(p)} holds ${all.length} scenarios: name one as ${path}#<id> (${all.map((x) => x.scenario.id).join(', ')})`);
    return all[0];
  }
  const all = loadScenarios();
  const s = all.find((x) => x.scenario.id === ref);
  if (!s) throw new Error(`no scenario '${ref}' under balance/scenarios (there are ${all.length}; \`bun scripts/balance.ts run --list\` lists them)`);
  return s;
}

/** A group of scenarios: 'all', a tag ('micro', 'examples'), a mode, a folder under balance/scenarios
 *  ('examples'), any folder or file path, or ids joined by ','. */
export function selectScenarios(group: string): StoredScenario[] {
  if (group.includes(',')) return group.split(',').filter(Boolean).flatMap((g) => selectScenarios(g));
  const p = userPath(group);
  if (existsSync(p) && statSync(p).isDirectory()) return loadScenarios(p);
  if (existsSync(p) && statSync(p).isFile()) return loadScenarioFile(p);
  const all = loadScenarios();
  if (group === 'all') return all;
  const sub = all.filter((s) => relative(fromRoot(DIRS.scenarios), dirname(s.file)).split('/')[0] === group);
  if (sub.length) return sub;
  const tagged = all.filter((s) => s.scenario.tags?.includes(group) || s.scenario.mode === group || s.scenario.id === group);
  if (tagged.length) return tagged;
  throw new Error(`no scenarios for '${group}': not a tag, mode, id, folder of balance/scenarios or path`);
}

/** Writes a scenario to balance/scenarios/<folder>/<id>.json (validated first). Returns the file. */
export function saveScenario(s: BalanceScenario, folder = ''): string {
  parseScenario(s);
  const dir = folder ? `${DIRS.scenarios}/${folder}` : DIRS.scenarios;
  mkdirSync(dir, { recursive: true });
  const file = `${dir}/${basename(s.id)}.json`;
  writeFileSync(file, serialiseScenario(s));
  return file;
}
