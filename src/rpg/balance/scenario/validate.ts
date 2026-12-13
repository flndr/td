// Reading a scenario (owner: RUNNER): every field checked, unknown fields and impossible values refused with the
// JSON path and the reason; serialising one; its hash. Browser-safe.
import { ENEMY_IDS, MODIFIER_IDS, TIER_IDS, type ArchetypeId, type ModifierId } from '../../contract';
import { ARCHETYPE_IDS } from '../../data/waves';
import { BOARD_COLS, BOARD_ROWS } from '../../sim/board';
import { KIND_TO_ENEMY, TARGET_MODES } from '../../sim/contract';
import { modsValid } from '../../sim/waves/generate';
import { canonicalJson, hashOf } from '../run/hash';
import { parseBuildKey } from './build';
import { LANE_SHAPES, SCENARIO_MODES, SCENARIO_SCHEMA, type BalanceScenario, type ScenarioIssue } from './types';

/** Thrown by parseScenario with every issue found. */
export class ScenarioError extends Error {
  constructor(readonly issues: ScenarioIssue[], readonly where = '') {
    super(`scenario${where ? ` ${where}` : ''} refused:\n${issues.map((i) => `  ${i.path || '(scenario)'}: ${i.reason}`).join('\n')}`);
    this.name = 'ScenarioError';
  }
}

const ID = /^[a-z0-9][a-z0-9-]*$/;
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isInt = (v: unknown): v is number => isNum(v) && Number.isInteger(v);

/** Every issue of a value that should be a scenario (empty: it is one). */
export function validateScenario(value: unknown): ScenarioIssue[] {
  const out: ScenarioIssue[] = [];
  const bad = (path: string, reason: string) => { out.push({ path, reason }); };
  if (!isObj(value)) { bad('', 'a scenario is a JSON object'); return out; }
  const s = value;
  const known = (o: Obj, path: string, keys: readonly string[]) => {
    for (const k of Object.keys(o)) if (!keys.includes(k)) bad(path ? `${path}.${k}` : k, `unknown field (known: ${keys.join(', ')})`);
  };
  known(s, '', ['schema', 'id', 'description', 'mode', 'tags', 'config', 'seed', 'board', 'towers', 'enemies', 'wave', 'waves', 'gold', 'policy', 'difficulty', 'stop']);
  const num = (o: Obj, path: string, k: string, test: (v: number) => boolean, what: string, int = false) => {
    if (o[k] === undefined) return;
    const v = o[k];
    if (!(int ? isInt(v) : isNum(v)) || !test(v as number)) bad(path ? `${path}.${k}` : k, `${int ? 'a whole number' : 'a number'} ${what} (got ${JSON.stringify(v)})`);
  };
  const bool = (o: Obj, path: string, k: string) => { if (o[k] !== undefined && typeof o[k] !== 'boolean') bad(path ? `${path}.${k}` : k, 'true or false'); };
  const oneOf = (o: Obj, path: string, k: string, list: readonly string[]) => {
    if (o[k] !== undefined && !list.includes(o[k] as string)) bad(path ? `${path}.${k}` : k, `one of ${list.join(', ')} (got ${JSON.stringify(o[k])})`);
  };
  const tile = (v: unknown, path: string, lo: number, hiC: number, hiR: number, int: boolean) => {
    if (!Array.isArray(v) || v.length !== 2 || !v.every((x) => (int ? isInt(x) : isNum(x)))) { bad(path, `a pair [column, row] of ${int ? 'whole numbers' : 'numbers'}`); return; }
    if (v[0] < lo || v[0] > hiC || v[1] < lo - (int ? 0 : 1) || v[1] > hiR) bad(path, `outside the board (columns ${lo} to ${hiC}, rows ${lo} to ${hiR})`);
  };

  if (s.schema !== undefined && s.schema !== SCENARIO_SCHEMA) bad('schema', `this runner reads scenario format ${SCENARIO_SCHEMA} (got ${JSON.stringify(s.schema)})`);
  if (typeof s.id !== 'string' || !ID.test(s.id)) bad('id', "required: lower-case letters, digits and '-', starting with a letter or digit");
  if (typeof s.description !== 'string' || !s.description.trim()) bad('description', 'required: a sentence saying what the scenario shows');
  if (!SCENARIO_MODES.includes(s.mode as never)) bad('mode', `required: one of ${SCENARIO_MODES.join(', ')}`);
  if (s.tags !== undefined && (!Array.isArray(s.tags) || !s.tags.every((t) => typeof t === 'string' && ID.test(t)))) bad('tags', "a list of ids (lower-case letters, digits and '-')");
  if (s.config !== undefined && (typeof s.config !== 'string' || !ID.test(s.config))) bad('config', "a configuration id (lower-case letters, digits and '-')");
  num(s, '', 'seed', (v) => v >= -0x80000000 && v <= 0x7fffffff, 'that fits 32 bits', true);
  num(s, '', 'wave', (v) => v >= 1 && v <= 1000, 'from 1 to 1000', true);
  num(s, '', 'gold', (v) => v >= 0, 'at least 0');
  num(s, '', 'difficulty', (v) => v > 0 && v <= 100, 'above 0 and at most 100');
  if (s.policy !== undefined && (typeof s.policy !== 'string' || !s.policy)) bad('policy', "a policy id ('generalist' ... or 'script:<id>')");
  if (s.mode === 'game' && s.policy === undefined) bad('policy', 'a game scenario needs a policy (who plays)');
  if (s.mode !== 'game' && s.policy !== undefined) bad('policy', 'only a game scenario has a policy');

  // board
  let custom = false;
  if (s.board !== undefined) {
    if (!isObj(s.board)) bad('board', 'an object { lane } or { waypoints }');
    else {
      known(s.board, 'board', ['lane', 'waypoints']);
      oneOf(s.board, 'board', 'lane', LANE_SHAPES);
      custom = (s.board.lane !== undefined && s.board.lane !== 'game') || s.board.waypoints !== undefined;
      if (s.board.waypoints !== undefined) {
        const w = s.board.waypoints;
        if (!Array.isArray(w) || w.length < 2) bad('board.waypoints', 'at least two points [column, row]');
        else w.forEach((p, i) => tile(p, `board.waypoints[${i}]`, -2, BOARD_COLS + 1, BOARD_ROWS + 1, false));
      }
    }
  }

  // towers
  const tiles = new Set<string>();
  if (s.towers !== undefined) {
    if (!Array.isArray(s.towers)) bad('towers', 'a list of towers');
    else s.towers.forEach((t, i) => {
      const p = `towers[${i}]`;
      if (!isObj(t)) { bad(p, 'an object { build, level, at ... }'); return; }
      known(t, p, ['build', 'level', 'at', 'targeting', 'mute', 'pay', 'train']);
      if (typeof t.build !== 'string') bad(`${p}.build`, 'required: a build key');
      else {
        try {
          const k = parseBuildKey(t.build);
          if (k.kind === 'base' && k.element) bad(`${p}.build`, 'an element needs a form: a base tower cannot have one');
          if (k.element && isInt(t.level) && t.level < 14) bad(`${p}.level`, `an element needs level 14 (got ${t.level})`);
        } catch (e) { bad(`${p}.build`, (e as Error).message); }
      }
      num(t, p, 'level', (v) => v >= 1 && v <= 40, 'from 1 to 40', true);
      if (t.at !== undefined) {
        tile(t.at, `${p}.at`, 0, BOARD_COLS - 1, BOARD_ROWS - 1, true);
        const k = JSON.stringify(t.at);
        if (tiles.has(k)) bad(`${p}.at`, `another tower already stands on ${k}`);
        tiles.add(k);
      }
      oneOf(t, p, 'targeting', TARGET_MODES);
      if (t.mute !== undefined && (!Array.isArray(t.mute) || !t.mute.every((x) => typeof x === 'string' && x))) bad(`${p}.mute`, "a list: 'element' or mechanic ids");
      bool(t, p, 'pay'); bool(t, p, 'train');
    });
  }

  // enemies
  if (s.enemies !== undefined) {
    if (!Array.isArray(s.enemies)) bad('enemies', 'a list of groups');
    else s.enemies.forEach((g, i) => {
      const p = `enemies[${i}]`;
      if (!isObj(g)) { bad(p, 'an object { enemy, count, at, every ... }'); return; }
      known(g, p, ['enemy', 'count', 'tier', 'modifiers', 'at', 'every', 'repeat', 'period', 'wave', 'd', 'off', 'spread', 'hp', 'shield', 'armour', 'speed', 'noAbilities']);
      const ids = [...ENEMY_IDS, ...Object.keys(KIND_TO_ENEMY)] as string[];
      if (typeof g.enemy !== 'string' || !ids.includes(g.enemy)) bad(`${p}.enemy`, `required: an enemy id (${ENEMY_IDS.join(', ')})`);
      num(g, p, 'count', (v) => v >= 1 && v <= 10000, 'from 1 to 10000', true);
      oneOf(g, p, 'tier', TIER_IDS);
      if (g.modifiers !== undefined) {
        if (!Array.isArray(g.modifiers) || !g.modifiers.every((m) => (MODIFIER_IDS as readonly string[]).includes(m as string))) bad(`${p}.modifiers`, `a list of ${MODIFIER_IDS.join(', ')}`);
        else if (typeof g.enemy === 'string' && (ARCHETYPE_IDS as readonly string[]).includes(g.enemy) && !modsValid(g.enemy as ArchetypeId, g.modifiers as ModifierId[])) {
          bad(`${p}.modifiers`, `the game does not allow ${g.modifiers.join(' + ')} on ${g.enemy} (doubles, a modifier's own exclusions, or two of one group)`);
        }
      }
      num(g, p, 'at', (v) => v >= 0, 'at least 0 (seconds)');
      num(g, p, 'every', (v) => v >= 0, 'at least 0 (seconds)');
      num(g, p, 'repeat', (v) => v >= 1 && v <= 10000, 'from 1 to 10000', true);
      num(g, p, 'period', (v) => v > 0, 'above 0 (seconds)');
      num(g, p, 'wave', (v) => v >= 1 && v <= 1000, 'from 1 to 1000', true);
      num(g, p, 'd', (v) => v >= 0, 'at least 0 (tiles along the lane)');
      num(g, p, 'off', (v) => Math.abs(v) <= 0.5, 'from -0.5 to 0.5 (tiles sideways)');
      num(g, p, 'spread', (v) => v >= 0 && v <= 0.5, 'from 0 to 0.5 (tiles sideways)');
      num(g, p, 'hp', (v) => v > 0, 'above 0');
      num(g, p, 'shield', (v) => v >= 0, 'at least 0');
      num(g, p, 'armour', (v) => v >= 0, 'at least 0');
      num(g, p, 'speed', (v) => v >= 0 && v <= 50, 'from 0 to 50 (tiles a second)');
      bool(g, p, 'noAbilities');
      const n = (isInt(g.count) ? g.count : 1) * (isInt(g.repeat) ? g.repeat : 1);
      if (n > 100000) bad(p, `${n} enemies in one group: at most 100000`);
    });
  }

  // waves
  if (s.waves !== undefined) {
    if (!isObj(s.waves)) bad('waves', 'an object { from, to }');
    else {
      known(s.waves, 'waves', ['from', 'to', 'callEarly']);
      if (!isInt(s.waves.from) || s.waves.from < 1) bad('waves.from', 'required: a wave number, at least 1');
      if (!isInt(s.waves.to) || s.waves.to < 1) bad('waves.to', 'required: a wave number, at least 1');
      else if (isInt(s.waves.from) && s.waves.to < s.waves.from) bad('waves.to', `at least waves.from (${s.waves.from})`);
      else if (isInt(s.waves.from) && s.waves.to - s.waves.from >= 500) bad('waves.to', 'at most 500 waves in one scenario');
      bool(s.waves, 'waves', 'callEarly');
      if (custom) bad('waves', "campaign waves run on the game's board only (board.lane 'game'): their schedule is made for its lane");
    }
  }

  // stop
  if (s.stop !== undefined) {
    if (!isObj(s.stop)) bad('stop', 'an object { time, waves, defeat, cleared }');
    else {
      known(s.stop, 'stop', ['time', 'waves', 'defeat', 'cleared']);
      num(s.stop, 'stop', 'time', (v) => v > 0 && v <= 36000, 'above 0, at most 36000 (seconds)');
      num(s.stop, 'stop', 'waves', (v) => v >= 1, 'at least 1', true);
      bool(s.stop, 'stop', 'defeat'); bool(s.stop, 'stop', 'cleared');
      if (s.stop.waves !== undefined && s.waves === undefined && s.mode !== 'game') bad('stop.waves', 'needs campaign waves (waves.from, waves.to)');
    }
  }

  // difficulty is the fight's option: it scales the campaign waves' health; a hand-made enemy takes its health from its
  // `wave` (or `hp`) whatever the difficulty (the test spawn), so on hand-made enemies alone it would do nothing
  if (s.difficulty !== undefined && Array.isArray(s.enemies) && s.enemies.length > 0 && s.waves === undefined && s.mode !== 'game') {
    bad('difficulty', "scales campaign waves only: hand-made enemies take their health from their 'wave' and 'hp' (raise those instead)");
  }

  // what the mode needs
  const hasTowers = Array.isArray(s.towers) && s.towers.length > 0;
  const hasEnemies = Array.isArray(s.enemies) && s.enemies.length > 0;
  if (s.mode === 'game' && s.waves === undefined && !(isObj(s.stop) && (s.stop.waves !== undefined || s.stop.time !== undefined))) bad('waves', 'a game needs campaign waves { from, to } or stop.waves or stop.time');
  if (s.mode !== 'game' && SCENARIO_MODES.includes(s.mode as never)) {
    if (!hasTowers) bad('towers', `a ${String(s.mode)} scenario needs at least one tower`);
    if (!hasEnemies && s.waves === undefined) bad('enemies', `a ${String(s.mode)} scenario needs enemies or campaign waves`);
  }
  return out;
}

/** A scenario from a value (parsed JSON); throws ScenarioError with every issue. `where` names the source. */
export function parseScenario(value: unknown, where = ''): BalanceScenario {
  const issues = validateScenario(value);
  if (issues.length) throw new ScenarioError(issues, where);
  return value as BalanceScenario;
}

/** The order fields are written in (anything else after, sorted). */
const ORDER = ['schema', 'id', 'description', 'mode', 'tags', 'config', 'seed', 'board', 'towers', 'enemies', 'wave', 'waves', 'gold', 'policy', 'difficulty', 'stop'];

/** A scenario as stored text: two-space JSON, fields in a fixed order, a newline at the end. */
export function serialiseScenario(s: BalanceScenario): string {
  const o = s as unknown as Record<string, unknown>;
  const keys = [...ORDER.filter((k) => o[k] !== undefined), ...Object.keys(o).filter((k) => !ORDER.includes(k)).sort()];
  const ordered: Record<string, unknown> = {};
  for (const k of keys) ordered[k] = o[k];
  return `${JSON.stringify(ordered, null, 2)}\n`;
}

/** What a scenario simulates as one hash: everything but its description, tags, schema and seed (the seed is a
 *  key of its own in results and the cache). Equal scenarios have equal hashes whatever their key order. */
export function scenarioHash(s: BalanceScenario): string {
  const { description: _d, tags: _t, schema: _s, seed: _seed, ...rest } = s;
  return hashOf(rest);
}

/** The canonical text scenarioHash hashes (for tools that compare scenarios). */
export function scenarioCanonical(s: BalanceScenario): string {
  const { description: _d, tags: _t, schema: _s, seed: _seed, ...rest } = s;
  return canonicalJson(rest);
}
