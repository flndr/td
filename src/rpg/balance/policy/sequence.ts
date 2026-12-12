// Stored build sequences (balance/policies/<id>.json, format in ./types.ts BuildSequence): reading, checking and
// expanding them. loadSequence takes the parsed JSON (this module never reads files: a command reads the file and
// passes what it parsed) and either refuses it with every problem (JSON path and reason) or returns it ready to play.
//
// What is checked before a single tick: the shape (unknown fields, wrong types), every id (weapons, elements, nodes,
// targeting modes, towers named by steps), the tiles (on the board, buildable, not taken twice), the order of the
// steps (a tower is placed before it is trained or aimed, and only once), and each tower's build: its points are
// bought in order on the game's model at level 40, so a node bought before its requirement, a second second
// weapon, more points than a tower ever has, or an element without a form is refused with the model's own reason.
// What cannot be checked is only what time decides (gold, levels): the sequence then waits.
import { ELEMENT_IDS, WEAPON_IDS, type ElementId, type TowerBuild, type WeaponId } from '../../contract';
import { elementOptions, newBuild, node, offer, pickElement, pickSecondary, secondaryOptions, buy as modelBuy } from '../../model';
import { MAX_TOWERS } from '../../sim/rules';
import { TARGET_MODES, type TargetMode } from '../../sim/contract';
import { createFight } from '../../sim';
import { AREA_WEAPONS } from '../../sim/rules';
import { parseBuildKey } from '../scenario/build';
import { buildWish } from '../scenario/wish';
import type { BoardView } from './place';
import type { BuildSequence, LoadedSequence, SequenceIssue } from './types';

const LEVEL_CAP = 40;

let defaultBoard: BoardView | null = null;
/** The game's board (an empty fight's), for checking tiles. */
function gameBoard(): BoardView {
  defaultBoard ??= createFight({ seed: 1 });
  return defaultBoard;
}

/** The modes a weapon may aim with (the fight's rule: Crowd only for area weapons; 'near' is gone). */
export function modesOf(weapon: WeaponId): readonly TargetMode[] {
  return TARGET_MODES.filter((m) => m !== 'thickest' || AREA_WEAPONS.includes(weapon));
}

/** One item of a points list: the second weapon, or a node to a rank (null rank: its last). */
export type PointItem = { secondary: WeaponId } | { node: string; rank: number | null };

export function parseItem(item: string): PointItem | string {
  if (typeof item !== 'string' || !item) return 'must be a non-empty string';
  if (item.startsWith('secondary:')) {
    const w = item.slice(10);
    if (!(WEAPON_IDS as readonly string[]).includes(w)) return `no weapon '${w}' (${WEAPON_IDS.join(', ')})`;
    return { secondary: w as WeaponId };
  }
  const [id, rk, extra] = item.split('@');
  if (extra !== undefined) return `'${item}': at most one '@'`;
  const n = node(id);
  if (!n) return `no node '${id}'`;
  if (rk === undefined) return { node: id, rank: null };
  const rank = Number(rk);
  if (!Number.isInteger(rank) || rank < 1 || rank > n.ranks.length) return `'${item}': the rank of ${id} is 1 to ${n.ranks.length}`;
  return { node: id, rank };
}

/** Buys a list in order on the model (level 40). `trim`: stop quietly where the points run out (a build key's
 *  expansion) instead of refusing. Returns the items kept, and the problems. */
function dryRun(b0: TowerBuild, items: string[], pool: 'build' | 'element', path: string, trim: boolean, issues: SequenceIssue[]): { build: TowerBuild; kept: string[] } {
  let b = b0;
  const kept: string[] = [];
  for (let i = 0; i < items.length; i++) {
    const at = `${path}[${i}]`;
    const it = parseItem(items[i]);
    if (typeof it === 'string') { issues.push({ path: at, reason: it }); return { build: b, kept }; }
    if ('secondary' in it) {
      if (pool === 'element') { issues.push({ path: at, reason: 'a second weapon is taken in `points`, not in `elementPoints`' }); return { build: b, kept }; }
      const opt = secondaryOptions(b).find((o) => o.weapon === it.secondary);
      const nb = opt?.can ? pickSecondary(b, it.secondary) : null;
      if (!nb) {
        const why = opt?.blockers.join(' ') || `${it.secondary} cannot be this tower's second weapon.`;
        if (trim && /^Costs /.test(why)) break;
        issues.push({ path: at, reason: `cannot take ${it.secondary} as the second weapon: ${why}` });
        return { build: b, kept };
      }
      b = nb;
      kept.push(items[i]);
      continue;
    }
    const isEl = it.node.startsWith('e:');
    if (isEl !== (pool === 'element')) {
      issues.push({ path: at, reason: isEl ? `${it.node} is an element node: it goes in \`elementPoints\`` : `${it.node} is not an element node: it goes in \`points\`` });
      return { build: b, kept };
    }
    const max = node(it.node)!.ranks.length;
    const want = it.rank ?? max;
    const have = b.ranks[it.node] ?? 0;
    if (have >= want) {
      if (trim) continue;                     // a build key's expansion names a lane again in its greedy part
      issues.push({ path: at, reason: `does nothing: ${it.node} is already at rank ${have} here` });
      return { build: b, kept };
    }
    let short = false;
    for (let r = have; r < want; r++) {
      const nb = modelBuy(b, it.node);
      if (!nb) {
        const blockers = offer(b, it.node).blockers;
        if (trim && blockers.length && blockers.every((x) => /^Costs /.test(x))) { short = true; break; }
        issues.push({ path: at, reason: `cannot buy ${it.node} (rank ${r + 1}): ${blockers.join(' ') || 'refused by the game'}` });
        return { build: b, kept };
      }
      b = nb;
    }
    if (short) {
      if ((b.ranks[it.node] ?? 0) > have) kept.push(`${it.node}@${b.ranks[it.node]}`);
      break;
    }
    kept.push(items[i]);
  }
  return { build: b, kept };
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isStrList = (x: unknown): x is string[] => Array.isArray(x) && x.every((s) => typeof s === 'string');

/** Checks a parsed sequence and expands its towers' builds. `board`: the board to check tiles on (default the
 *  game's). Never throws: every problem comes back with its path. */
export function loadSequence(json: unknown, board: BoardView = gameBoard()): { ok: true; sequence: LoadedSequence } | { ok: false; issues: SequenceIssue[] } {
  const issues: SequenceIssue[] = [];
  const bad = (path: string, reason: string) => { issues.push({ path, reason }); };
  if (!isObj(json)) return { ok: false, issues: [{ path: '', reason: 'a build sequence is a JSON object' }] };
  const known = ['format', 'version', 'id', 'description', 'calls', 'then', 'towers', 'steps'];
  for (const k of Object.keys(json)) if (!known.includes(k)) bad(k, `unknown field (fields: ${known.join(', ')})`);
  if (json.format !== 'bfg-build-sequence') bad('format', "must be 'bfg-build-sequence'");
  if (json.version !== 1) bad('version', 'must be 1');
  if (typeof json.id !== 'string' || !/^[a-z0-9-]+$/.test(json.id)) bad('id', "lower-case letters, digits and '-'");
  if (typeof json.description !== 'string' || !json.description.trim()) bad('description', 'a sentence saying what this defence is');
  if (json.calls !== undefined && json.calls !== 'timer' && json.calls !== 'clear') bad('calls', "'timer' or 'clear'");
  if (json.then !== undefined && json.then !== 'save' && json.then !== 'train-lowest') bad('then', "'save' or 'train-lowest'");

  const towers: LoadedSequence['towers'] = {};
  if (!isObj(json.towers) || !Object.keys(json.towers).length) bad('towers', 'an object of towers by name, at least one');
  else for (const [name, raw] of Object.entries(json.towers)) {
    const p = `towers.${name}`;
    if (!isObj(raw)) { bad(p, 'a tower is an object'); continue; }
    const tk = ['weapon', 'build', 'points', 'element', 'elementPoints', 'targeting'];
    for (const k of Object.keys(raw)) if (!tk.includes(k)) bad(`${p}.${k}`, `unknown field (fields: ${tk.join(', ')})`);
    const weapon = raw.weapon as WeaponId;
    if (!(WEAPON_IDS as readonly string[]).includes(weapon)) { bad(`${p}.weapon`, `one of ${WEAPON_IDS.join(', ')}`); continue; }
    let targeting: TargetMode | null = null;
    if (raw.targeting !== undefined) {
      if (!modesOf(weapon).includes(raw.targeting as TargetMode)) bad(`${p}.targeting`, `a ${weapon} aims with ${modesOf(weapon).join(', ')}`);
      else targeting = raw.targeting as TargetMode;
    }
    let points: string[] = [], elementPts: string[] = [], element: ElementId | null = null, fromKey = false;
    if (raw.element !== undefined) {
      if (!(ELEMENT_IDS as readonly string[]).includes(raw.element as string)) bad(`${p}.element`, `one of ${ELEMENT_IDS.join(', ')}`);
      else element = raw.element as ElementId;
    }
    if (raw.points !== undefined && !isStrList(raw.points)) bad(`${p}.points`, 'a list of strings');
    if (raw.elementPoints !== undefined && !isStrList(raw.elementPoints)) bad(`${p}.elementPoints`, 'a list of strings');
    if (raw.build !== undefined) {
      if (raw.points !== undefined || raw.elementPoints !== undefined || raw.element !== undefined) bad(`${p}.build`, 'a build key, or points / element / elementPoints: not both');
      else if (typeof raw.build !== 'string') bad(`${p}.build`, 'a build key (a string)');
      else {
        try {
          const k = parseBuildKey(raw.build);
          if (k.weapon !== weapon) bad(`${p}.build`, `the key is a ${k.weapon} build, the tower a ${weapon}`);
          fromKey = true;
          element = k.element?.id ?? null;
          targeting ??= k.targeting;
          if (k.targeting && !modesOf(weapon).includes(k.targeting)) bad(`${p}.build`, `a ${weapon} cannot aim with '${k.targeting}'`);
          if (k.spec) {
            const wish = buildWish(k.spec);
            points = [...wish.strict, ...wish.greedy];
            elementPts = wish.element?.nodes ?? [];
          } else if (k.ranks) {
            for (const it of k.ranks) {
              if ('secondary' in it) points.push(`secondary:${it.secondary}`);
              else if (it.node.startsWith('e:')) elementPts.push(`${it.node}@${it.rank}`);
              else points.push(`${it.node}@${it.rank}`);
            }
          }
        } catch (e) {
          bad(`${p}.build`, (e as Error).message);
        }
      }
    } else {
      points = isStrList(raw.points) ? raw.points : [];
      elementPts = isStrList(raw.elementPoints) ? raw.elementPoints : [];
      if (elementPts.length && !element) bad(`${p}.elementPoints`, 'element points need an `element`');
    }
    // the build in order on the model, at the level cap
    const before = issues.length;
    const main = dryRun(newBuild(weapon, LEVEL_CAP), points, 'build', `${p}.points`, fromKey, issues);
    let elKept: string[] = [];
    if (element && issues.length === before) {
      const opt = elementOptions(main.build).find((o) => o.element === element);
      const nb = opt?.can ? pickElement(main.build, element) : null;
      if (!nb) bad(`${p}.element`, `cannot take ${element}: ${opt?.blockers.join(' ') || 'refused by the game'}`);
      else elKept = dryRun(nb, elementPts, 'element', `${p}.elementPoints`, fromKey, issues).kept;
    }
    towers[name] = { weapon, points: main.kept, element, elementPoints: elKept, targeting };
  }

  const placed = new Set<string>();
  const tiles = new Set<string>();
  if (!Array.isArray(json.steps) || !json.steps.length) bad('steps', 'a list of steps, at least one');
  else json.steps.forEach((raw: unknown, i: number) => {
    const p = `steps[${i}]`;
    if (!isObj(raw)) { bad(p, 'a step is an object'); return; }
    const kinds = ['place', 'train', 'target'].filter((k) => k in raw);
    if (kinds.length !== 1) { bad(p, 'exactly one of place, train, target'); return; }
    const kind = kinds[0];
    const allowed = { place: ['place', 'at', 'wave'], train: ['train', 'to', 'wave'], target: ['target', 'mode', 'wave'] }[kind]!;
    for (const k of Object.keys(raw)) if (!allowed.includes(k)) bad(`${p}.${k}`, `unknown field for a ${kind} step (fields: ${allowed.join(', ')})`);
    if (raw.wave !== undefined && !(Number.isInteger(raw.wave) && (raw.wave as number) >= 0)) bad(`${p}.wave`, 'a wave number, 0 or more');
    const name = raw[kind];
    if (typeof name !== 'string' || !isObj(json.towers) || !(name in json.towers)) { bad(`${p}.${kind}`, `no tower '${String(name)}' in towers`); return; }
    const tw = towers[name];
    if (kind === 'place') {
      if (placed.has(name)) bad(`${p}.place`, `tower ${name} is already placed (steps place each tower once)`);
      placed.add(name);
      if (placed.size > MAX_TOWERS) bad(p, `more than ${MAX_TOWERS} towers (the game's most)`);
      const at = raw.at;
      if (at === 'best') return;
      if (!Array.isArray(at) || at.length !== 2 || !at.every((x) => Number.isInteger(x))) { bad(`${p}.at`, "a tile [column, row] or 'best'"); return; }
      const [c, r] = at as [number, number];
      if (c < 0 || r < 0 || c >= board.cols || r >= board.rows) bad(`${p}.at`, `tile [${c}, ${r}] is off the board (${board.cols} columns, ${board.rows} rows)`);
      else if (!board.buildable(c, r)) bad(`${p}.at`, `tile [${c}, ${r}] is lane or scenery: no tower can stand there`);
      else if (tiles.has(`${c},${r}`)) bad(`${p}.at`, `tile [${c}, ${r}] is taken by an earlier step`);
      tiles.add(`${c},${r}`);
      return;
    }
    if (!placed.has(name)) bad(`${p}.${kind}`, `tower ${name} is not placed by an earlier step`);
    if (kind === 'train') {
      if (!(Number.isInteger(raw.to) && (raw.to as number) >= 2 && (raw.to as number) <= LEVEL_CAP)) bad(`${p}.to`, `a level from 2 to ${LEVEL_CAP}`);
    } else if (tw && !modesOf(tw.weapon).includes(raw.mode as TargetMode)) bad(`${p}.mode`, `a ${tw.weapon} aims with ${modesOf(tw.weapon).join(', ')}`);
  });
  if (isObj(json.towers)) for (const name of Object.keys(json.towers)) if (Array.isArray(json.steps) && !placed.has(name) && towers[name]) bad(`towers.${name}`, 'is never placed by a step');

  if (issues.length) return { ok: false, issues };
  return { ok: true, sequence: { source: json as unknown as BuildSequence, towers } };
}
