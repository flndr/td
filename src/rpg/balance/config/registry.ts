// The registry of tunables (CONFIG): every number of the owner's brief section 4 that exists in the game, found by
// walking the game's OWN data objects (never a copy of their values). Each tunable is a stable path to one property
// of one live object, so reading it gives the game's value and writing it (only apply.ts does) changes the game.
// Plain TypeScript: no `node:` or `Bun` imports (the Balance Lab runs it in a browser).
import { CORE_STATS, ELEMENT_IDS, ELEMENT_RULES, PIPELINE_STATS, WEAPON_IDS, type Mod, type NodeDef, type StatDef } from '../../contract';
import { ELEMENTS, PAIRS, RULES, WEAPONS } from '../../data';
import { XP_CURVE } from '../../data/rules';
import { ENEMIES, MODIFIERS as ENEMY_MODIFIERS, TIERS as ENEMY_TIERS } from '../../data/enemies';
import * as W from '../../data/waves';
import * as R from '../../sim/rules';
import { byCodeUnit } from './hash';
import type { TunableDesc, TunableSection, TunableType } from './types';

/** One registered number: its description and where it lives. */
export interface Tunable extends TunableDesc {
  /** The object and property that hold it (the game's own). */
  readonly obj: Record<string | number, unknown>;
  readonly key: string | number;
}

type Meta = { type?: TunableType; min?: number; max?: number; note?: string; label?: string; skip?: boolean };

/* ---------------- what each path is: type, bounds, notes (first the general rules, later ones win) ---------------- */

const INT = { type: 'integer' as const };
const SHARE = { min: 0, max: 1 };
const POSITIVE = { min: 1e-9 };
const NOT_READ = 'Not read by the campaign fight';

/** [pattern over the path, what it sets]. Every matching rule applies in order; a later one overrides. */
const RULES_BY_PATH: readonly (readonly [RegExp, Meta])[] = [
  // weapons, forms, upgrades, pairings, elements
  [/^node\..*\.cost\.r\d+$/, { ...INT, min: 0, max: 20, label: 'skill points for this rank' }],
  [/^node\..*\.requires\.\d+\.(level)$/, { ...INT, min: 1, max: 40, label: 'tower level required' }],
  [/^node\..*\.requires\.\d+\.(points|rank)$/, { ...INT, min: 0, max: 100, label: 'points or rank required' }],
  [/^node\..*\.r\d+\..*\.(add|pct)$/, { min: undefined, label: 'modifier at this rank' }],
  [/^node\..*\.r\d+\..*\.mul$/, { min: 0, label: 'multiplier at this rank' }],
  [/^node\..*\.band\.(min|max)$/, { ...POSITIVE, max: 40, label: "this form's shots a second (rhythm band)" }],
  [/^weapon\.[a-z]+\.band\.(min|max)$/, { ...POSITIVE, max: 40, label: "the gun's shots a second (rhythm band)" }],
  [/^weapon\.[a-z]+\.base\.rate$/, { min: 0.1, max: 40, label: 'fire rate at level 1 (shots a second)' }],
  [/^weapon\.[a-z]+\.base\.damage$/, { ...POSITIVE, label: 'damage at level 1' }],
  [/^weapon\.[a-z]+\.base\.range$/, { ...POSITIVE, max: 30, label: 'range at level 1 (range units, 4 a tile)' }],
  [/^weapon\.[a-z]+\.base\.crit$/, { min: 0, max: 100, label: 'critical hit chance at level 1 (%)' }],
  [/^weapon\.[a-z]+\.base\.critMult$/, { min: 1, max: 10, label: 'critical hit multiplier' }],
  [/^weapon\.[a-z]+\.base\.armourPen$/, { ...SHARE, label: 'share of armour a hit ignores' }],
  [/^weapon\.[a-z]+\.base\.shieldMult$/, { min: 0.5, max: 3, label: 'damage multiplier against shields' }],
  [/^weapon\.[a-z]+\.base\.windUp$/, { min: 0, max: 10, label: 'seconds before the first shot after a pause' }],
  [/\.stat\.[^]*\.(base|min|max)$/, { min: undefined }],
  [/^pair\..*\.gateway\..*\.(add|pct)$/, { min: undefined, label: "the second weapon's gateway modifier" }],
  [/^pair\..*\.gateway\..*\.mul$/, { min: 0 }],
  [/^rules\.(levelCap|pointsPerLevel|keystoneLevel|hybridKeystoneLevel)$/, { ...INT, min: 1, max: 100 }],
  [/^rules\.levelCap$/, { label: 'highest tower level', max: 40, note: 'Above 40 the curves of the economy and the element points (to 40) were never made for it.' }],
  [/^rules\.pointsPerLevel$/, { label: 'skill points a level' }],
  [/^rules\.keystoneLevel$/, { label: 'level of the forms', note: "The data's forms also require their own level (node.<form>.requires.0.level); the model takes the higher of the two, so lowering this alone changes nothing." }],
  [/^rules\.hybridKeystoneLevel$/, { label: 'level of the synergies', note: 'The synergies also require their own level in their data; the model takes the higher.' }],
  [/^rules\.gateway\.(cost|level)$/, { ...INT, min: 0, max: 40, label: 'the second weapon: points and level' }],
  [/^rules\.perLevel\./, { label: 'what every level gives by itself' }],
  [/^rules\.xp\.first$/, { ...POSITIVE, label: 'experience from level 1 to 2' }],
  [/^rules\.xp\.growth$/, { min: 1, max: 2, label: 'experience growth a level' }],
  [/^elementRules\.level$/, { ...INT, min: 1, max: 40, label: 'level an element may be taken' }],
  [/^elementRules\.points\.(from|to|every)$/, { ...INT, min: 1, max: 40, label: 'element points: one every `every` levels from `from` to `to`' }],
  [/^stat\.(core|pipeline)\./, { min: undefined, note: "A limit every weapon's stat is clamped to after all modifiers." }],
  // enemies
  [/^enemy\.[a-z]+\.hp$/, { ...POSITIVE, max: 100, label: "health against the Grunt of the same wave", note: 'Read by test spawns (FightTest.spawn: micro scenarios). Campaign waves take an archetype\'s health from waves.archetype.<id>.hp.' }],
  [/^enemy\.[a-z]+\.speed$/, { ...POSITIVE, max: 3, label: 'walking speed against a Grunt' }],
  [/^enemy\.[a-z]+\.armour$/, { min: 0, max: 10, label: 'armour in reference hits (None 0, Low 1, Medium 4, High 8)' }],
  [/^enemy\.[a-z]+\.shield$/, { min: 0, max: 3, label: 'shield as a share of its health' }],
  [/^enemy\.[a-z]+\.repair$/, { min: 0, max: 0.1, label: 'repair of its own health a second (share)' }],
  [/^enemy\.[a-z]+\.gate$/, { min: 0, label: 'gate strength lost when it leaks (leak damage)' }],
  [/^enemy\.[a-z]+\.(threat|gold)$/, { note: `${NOT_READ}: a wave buys and pays by waves.archetype.<id>.threat (two sources of one number).` }],
  [/^enemy\.[a-z]+\.pack$/, { ...INT, min: 1, note: `${NOT_READ}: the formation's groupSize decides.` }],
  [/^enemy\.[a-z]+\.hpShare$/, { note: `${NOT_READ}: the boss's health comes from waves.boss.<id>.waves and defence.` }],
  [/^enemy\.[a-z]+\.abilities\./, { label: 'enemy ability parameter' }],
  [/^(enemy|modifier)\.[a-z]+\.abilities\..*\.(count|max|per)$/, { ...INT, min: 0 }],
  [/^enemy\.[a-z]+\.phases\.\d+\.at$/, { ...SHARE, label: 'boss phase begins at this share of its health' }],
  [/^enemy\.[a-z]+\.phases\.\d+\.protect$/, { min: 0, max: 0.5 }],
  [/^enemy\.[a-z]+\.guard\.count$/, { ...INT, min: 0 }],
  [/^modifier\.[a-z]+\.hp$/, { min: 1, max: 10, label: 'modifier: health x' }],
  [/^modifier\.[a-z]+\.speed$/, { min: 1, max: 1.5, label: 'modifier: speed x' }],
  [/^modifier\.[a-z]+\.armour$/, { min: 0, max: 10, label: 'modifier: armour + (reference hits)' }],
  [/^modifier\.[a-z]+\.shield$/, { min: 0, max: 1, label: 'modifier: shield + (share of health)' }],
  [/^modifier\.[a-z]+\.repair$/, { min: 0, max: 0.1, label: 'modifier: repair + (share a second)' }],
  [/^modifier\.[a-z]+\.(statusTime|slowPower)$/, { min: 0.5, max: 1, label: 'modifier: status durations or slow strength x (crowd-control resistance)' }],
  [/^modifier\.[a-z]+\.(threat|from)$/, { note: `${NOT_READ}: the wave generator uses waves.modifier.<id>.threatMult and .debut.` }],
  [/^modifier\.[a-z]+\.from$/, { ...INT, min: 1 }],
  [/^modifier\.[a-z]+\.withMost\.most$/, { ...INT, min: 0 }],
  [/^tier\.[a-z]+\.hp$/, { min: 1, max: 10, label: 'tier: health x (fight side)' }],
  [/^tier\.[a-z]+\.size$/, { ...POSITIVE, max: 3, label: 'tier: body size x' }],
  [/^tier\.[a-z]+\.(mods|from)$/, { ...INT, min: 0, note: `${NOT_READ}: the waves data's tiers decide (waves.tier.<id>).` }],
  // waves
  [/^waves\.archetype\.[a-z]+\.hp$/, { ...POSITIVE, max: 100, label: "health against a Grunt's in campaign waves" }],
  [/^waves\.archetype\.[a-z]+\.speed$/, { ...POSITIVE, max: 3, label: 'speed against a Grunt (the wave planner: spawn pacing only; the fight walks enemy.<id>.speed)' }],
  [/^waves\.archetype\.[a-z]+\.threat$/, { ...POSITIVE, max: 100, label: 'threat cost (a Grunt is 1), offspring included' }],
  [/^waves\.archetype\.[a-z]+\.offspring\.(max|per)$/, { ...INT, min: 0, label: 'offspring (for threat and worst-case peak)' }],
  [/^waves\.modifier\.[a-z]+\.threatMult$/, { ...POSITIVE, max: 10, label: "modifier: the body's threat x" }],
  [/^waves\.modifier\.[a-z]+\.debut$/, { ...INT, min: 1, label: "modifier's debut wave" }],
  [/^waves\.tier\.[a-z]+\.(modifiers|from)$/, { ...INT, min: 0 }],
  [/^waves\.tierShares\.\d+\.(from|to|kinds)$/, { ...INT, min: 0 }],
  [/^waves\.tierShares\.\d+\.(enhanced|elite)$/, { ...SHARE, label: 'share of bodies of this tier (elite frequency)' }],
  [/^waves\.champions\./, { ...INT, min: 0 }],
  [/^waves\.formation\.[a-z]+\.(from|groupSize)$/, { ...INT, min: 1 }],
  [/^waves\.formation\.[a-z]+\.(interval|pause|length)$/, { ...POSITIVE, label: 'formation spawn pacing (seconds, or share of the wave)' }],
  [/^waves\.formation\.[a-z]+\.parts\.\d+\.share$/, { ...SHARE, label: 'formation: share of the budget for this part' }],
  [/^waves\.formation\.[a-z]+\.weight\.\d+\.0$/, { ...INT, min: 1, label: 'formation weight knot: wave' }],
  [/^waves\.firstSeen\./, { ...INT, min: 1, label: "archetype's debut wave (progression)" }],
  [/^waves\.waveMult\./, { ...POSITIVE, max: 3, label: 'budget x for debut waves and the wave after a boss (recovery)' }],
  [/^waves\.budget\.todayUntil$/, { ...INT, min: 1 }],
  [/^waves\.budget\.knots\.\d+\.0$/, { ...INT, min: 1, label: 'threat budget knot: wave' }],
  [/^waves\.budget\.knots\.\d+\.1$/, { ...POSITIVE, label: 'threat budget knot: budget' }],
  [/^waves\.(shift|speedScale|maxBodies)\.\d+\.0$/, { ...INT, min: 1, label: 'curve knot: wave' }],
  [/^waves\.limits\.(alive|offspringReserve|peak|spawnsPerSecond)$/, { ...INT, min: 1 }],
  [/^waves\.boss\.[a-z]+\.waves\.\d+$/, { ...POSITIVE, label: "boss: threat as a share of its wave's budget (boss strength)" }],
  [/^waves\.boss\.[a-z]+\.(defence|speed)$/, { ...POSITIVE }],
  [/^waves\.boss\.[a-z]+\.(maxOffspring|guard\.(guardian|medic))$/, { ...INT, min: 0 }],
  [/^waves\.numbers\.volatileSparks$/, { ...INT, min: 0, note: "The fight releases the Sparks of modifier.volatile.abilities.onDeath.count; this is the wave planner's copy (two sources)." }],
  [/^waves\.numbers\.reinforcedHp$/, { min: 1, note: "The generator's copy of modifier.reinforced.hp (two sources): change both together." }],
  [/^waves\.numbers\.(bossGold|bossAt|modifierDebutShare)$/, { ...SHARE }],
  [/^waves\.hiveLay\./, { ...POSITIVE, note: "The wave planner's worst-case peak only; the Hive's laying is enemy.hive.abilities." }],
  // the fight's rules (src/rpg/sim/rules.ts)
  [/^sim\.limits\./, { ...INT, min: 1, label: "the engine's loop guard" }],
  [/^sim\.elementLimits\./, { min: 0 }],
  [/^sim\.elementLimits\.(stacksMax|depth|spreadTargets|explosionTargets|chainJumps|actionsPerTower|actionsPerTick|triggersPerTick|eventsPerTick|zones\.(perTower|total|overlap|targets)|queue\.(enemy|deaths)|work\.units)$/, { ...INT, min: 1 }],
  [/^sim\.elementLimits\.(spreadShare|apply\.pierce|apply\.share\..*|healCut|regenCut|health\.share|zones\.merge|freeze\.immune)$/, { min: 0 }],
  [/^sim\.elementLimits\.(spreadShare|apply\.pierce|apply\.share\..*|healCut|regenCut|health\.share)$/, { max: 1 }],
  [/^sim\.caps\.(crit|armorIgnore|shred|slow)$/, { ...SHARE }],
  [/^sim\.statusRule\./, { min: 0, label: 'the boss rule by class (crowd-control and displacement resistance)' }],
  [/^sim\.enemyRules\.(repairCap|protectCap|armourFloor)$/, { ...SHARE }],
  [/^sim\.enemyRules\.statusFloor$/, { min: 0.01, max: 1 }],
  [/^sim\.economy\.startGold$/, { label: 'gold at the start of a run (START_GOLD)' }],
  [/^sim\.economy\.gate$/, { label: 'gate strength at the start (GATE)' }],
  [/^sim\.economy\.gateRegen$/, { label: 'gate won back by a wave cleared without a leak (GATE_REGEN)' }],
  [/^sim\.economy\.maxTowers$/, { label: 'most towers on the board (MAX_TOWERS)' }],
  [/^sim\.economy\.respecCost$/, { label: 'gold to reset a tower\'s points (RESPEC_COST)' }],
  [/^sim\.economy\.killXp$/, { label: "share of an enemy's experience paid on the kill (KILL_XP)" }],
  [/^sim\.economy\.shared$/, { label: "share of an enemy's experience pooled for the wave's towers (SHARED)" }],
  [/^sim\.economy\.callBonus$/, { label: "share of a wave's gold paid for calling it early (CALL_BONUS)" }],
  [/^sim\.economy\.trainRate$/, { label: 'gold per experience bought, against a wave of kill gold (TRAIN_RATE)' }],
  [/^sim\.enemyRules\.armourFloor$/, { label: 'share of a hit armour never takes (ARMOR_FLOOR)' }],
  [/^sim\.enemyRules\.gruntSpeed$/, { label: "a Grunt's walking speed at wave 1, tiles a second (GRUNT_SPEED)" }],
  [/^sim\.enemyRules\.repairCap$/, { label: 'all repair an enemy receives, share of health a second (REPAIR_CAP)' }],
  [/^sim\.enemyRules\.protectCap$/, { label: 'strongest protection an enemy may have (PROTECT_CAP)' }],
  [/^sim\.enemyRules\.statusFloor$/, { label: 'lowest status resistance multiplier (STATUS_FLOOR)' }],
  [/^sim\.enemyRules\.tough$/, { label: "'tough': health of this many wave Grunts (TOUGH)", note: "gunner.bigHp's text copies it at load; the fight reads this." }],
  [/^sim\.curves\.waveGold\./, { label: 'kill gold of a wave: base x growth^(wave-1) (waveGold)' }],
  [/^sim\.curves\.waveBudget\./, { label: 'enemies of a wave: base + perWave w + perWave2 w^2 (waveBudget; the threat budget to wave 20)' }],
  [/^sim\.curves\.refTowerDps\./, { label: 'the reference board: a tower\'s direct damage a second by level; refHit = that / hitDivisor' }],
  [/^sim\.curves\.expectedTowers\./, { label: 'towers expected at wave w: min(max, base + w / perWaves)' }],
  [/^sim\.curves\.towerXpLate$/, { label: 'experience a wave past the last knot: x this a wave' }],
  [/^sim\.curves\.hpSeconds$/, { label: "a wave's health in seconds of the expected board's damage (HP_SECONDS)" }],
  [/^sim\.curves\.late$/, { label: "health x this a wave past wave 100 (LATE)" }],
  [/^sim\.economy\.(startGold|gate|maxTowers)$/, { ...INT, min: 1 }],
  [/^sim\.economy\.(killXp|shared|callBonus)$/, { ...SHARE }],
  [/^sim\.economy\.respecCost$/, { ...INT, min: 0 }],
  [/^sim\.curves\.(waveGold\.growth|towerXpLate|refTowerDps\.growth|late)$/, { min: 0.5, max: 2 }],
  [/^sim\.curves\.(expectedTowers\.perWaves|refTowerDps\.hitDivisor)$/, { ...POSITIVE }],
  [/^sim\.(pace|towerXp|difficulty|maxCount)\.\d+\.0$/, { ...INT, min: 1, label: 'curve knot: wave' }],
  [/^sim\.(pace|towerXp|difficulty|maxCount)\.\d+\.1$/, { ...POSITIVE, label: 'curve knot: value' }],
  [/^sim\.price\.growth$/, { min: 1, max: 3 }],
  [/^sim\.(sell\.|leak\.floor|move\.fee)/, { ...SHARE }],
  [/^sim\.proc\./, { min: 0, max: 1 }],
  [/^sim\.projectiles\.bulletSpeed$/, { min: 1, max: 200, label: 'flying bullet speed, tiles a second (bulletSpeed)' }],
  [/^sim\.projectiles\.shellBase$/, { min: 0, max: 5, label: "a lobbed shell's flight: seconds before distance counts (shellBase)" }],
  [/^sim\.projectiles\.shellSpeed$/, { min: 0.5, max: 100, label: "a lobbed shell's flight: tiles a second (shellSpeed)" }],
  [/^sim\.projectiles\.missileTurn$/, { min: 0, max: 100, label: 'missile turn rate, radians a second (missileTurn)' }],
  [/^sim\.projectiles\.missileTurnGrowth$/, { min: 0, max: 200, label: 'missile turn rate gained per second of flight (missileTurnGrowth)' }],
  [/^sim\.spread\.(hp|speed)$/, { min: 0, max: 1.9, label: 'random spread of an ordinary enemy: health or speed x (1 - v/2 .. 1 + v/2)' }],
  [/^sim\.catchUp\.(free|max)$/, { min: 0 }],
];

function metaFor(path: string): Meta {
  const out: Meta = {};
  for (const [re, m] of RULES_BY_PATH) if (re.test(path)) Object.assign(out, m);
  return out;
}

/* ---------------- numbers deliberately left out (read once when a module loads, or not a balance number) ---------------- */

/** Properties never registered: layout and printing (col, row, digits), the body radius (the fight reads the
 *  largest radius once at load: fight.ts MAX_RADIUS), and the shape constants only the lint reads. */
const SKIP_KEYS = new Set(['col', 'row', 'digits', 'radius']);
/** Paths left out on purpose, with the reason (CONFIG.md lists them). */
export const LEFT_OUT: readonly { path: string; reason: string }[] = [
  { path: 'sim.limits.tagsPerEnemy', reason: 'read once when the fight module loads (fight.ts MAX_TAGS): a change would not reach the fight' },
  { path: 'sim.elementLimits.contributions', reason: 'read once when the element state module loads (state.ts NC sizes its arrays)' },
  { path: 'enemy.<id>.radius', reason: 'the fight reads the largest radius once at load (fight.ts MAX_RADIUS)' },
];
const SKIP_PATHS = new Set(['sim.limits.tagsPerEnemy', 'sim.elementLimits.contributions']);

/* ---------------- the walk ---------------- */

type Obj = Record<string | number, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null;

/** The path segment of element `i` of array `arr` found under `key`. */
function itemKey(key: string, arr: readonly unknown[], i: number): string {
  if (key === 'ranks' || key === 'cost') return `r${i + 1}`;
  const it = arr[i];
  if (isObj(it) && typeof it.id === 'string') {
    const id = it.id;
    const n = arr.filter((x) => isObj(x) && x.id === id).length;
    return n > 1 ? `${id}#${arr.slice(0, i).filter((x) => isObj(x) && x.id === id).length}` : id;
  }
  if (isObj(it) && typeof it.stat === 'string' && typeof it.op === 'string') {
    const k = `${it.stat}.${it.op}`;
    const n = arr.filter((x) => isObj(x) && `${x.stat}.${x.op}` === k).length;
    return n > 1 ? `${k}#${arr.slice(0, i).filter((x) => isObj(x) && `${x.stat}.${x.op}` === k).length}` : k;
  }
  return String(i);
}

interface Found { path: string; obj: Obj; key: string | number; section: TunableSection; source: string; bounds?: { min?: number; max?: number } }

/** Every finite number under `root`, depth first, objects' own keys in their order. A Mod ({ stat, op, value })
 *  registers its value at '<path>.<stat>.<op>' (the segment already names it). */
function walk(root: unknown, path: string, section: TunableSection, source: string, out: Found[], skip: ReadonlySet<string> = SKIP_KEYS): void {
  const visit = (v: unknown, p: string, parent: Obj, key: string | number) => {
    if (typeof v === 'number') { if (Number.isFinite(v)) out.push({ path: p, obj: parent, key, section, source }); return; }
    if (!isObj(v) || typeof v === 'function') return;
    if (Array.isArray(v)) {
      for (let i = 0; i < v.length; i++) visit(v[i], `${p}.${itemKey(String(key), v, i)}`, v as unknown as Obj, i);
      return;
    }
    if (typeof v.stat === 'string' && typeof v.op === 'string' && typeof v.value === 'number') { visit(v.value, p, v, 'value'); return; }
    for (const k of Object.keys(v)) {
      if (skip.has(k)) continue;
      visit(v[k], `${p}.${k}`, v, k);
    }
  };
  if (!isObj(root)) return;
  for (const k of Object.keys(root)) {
    if (skip.has(k)) continue;
    visit(root[k], `${path}.${k}`, root, k);
  }
}

/** A tree's nodes: 'node.<id>.cost.r<n>', 'node.<id>.r<n>.<stat>.<op>', 'node.<id>.requires.<i>.<field>', band. */
function walkNode(n: NodeDef, section: TunableSection, source: string, out: Found[]): void {
  const p = `node.${n.id}`;
  n.cost.forEach((_, i) => out.push({ path: `${p}.cost.r${i + 1}`, obj: n.cost as unknown as Obj, key: i, section, source }));
  n.ranks.forEach((r, i) => {
    const mods = r.mods ?? [];
    mods.forEach((m, j) => out.push({ path: `${p}.r${i + 1}.${itemKey('mods', mods, j)}`, obj: m as unknown as Obj, key: 'value', section, source }));
  });
  (n.requires ?? []).forEach((q, i) => walk(q, `${p}.requires.${i}`, section, source, out));
  if (n.band) walk(n.band, `${p}.band`, section, source, out);
}

function walkStats(stats: readonly StatDef[], path: string, section: TunableSection, source: string, out: Found[]): void {
  for (const s of stats) for (const k of ['base', 'min', 'max'] as const) {
    if (typeof s[k] !== 'number' || !Number.isFinite(s[k])) continue;
    // a stat's own limits (applied after all modifiers) bound its base value too
    const bounds = k === 'base' ? { min: s.min, max: s.max } : undefined;
    out.push({ path: `${path}.${s.id}.${k}`, obj: s as unknown as Obj, key: k, section, source, ...(bounds ? { bounds } : {}) });
  }
}

function collect(): Found[] {
  const out: Found[] = [];
  const T: TunableSection = '4.1 towers', F: TunableSection = '4.2 forms and upgrades', E: TunableSection = '4.3 elements';
  const EN: TunableSection = '4.4 enemies', WV: TunableSection = '4.5 waves and economy';
  walkStats(CORE_STATS, 'stat.core', T, 'src/rpg/contract.ts CORE_STATS', out);
  walkStats(PIPELINE_STATS, 'stat.pipeline', T, 'src/rpg/contract.ts PIPELINE_STATS', out);
  for (const w of WEAPON_IDS) {
    const d = WEAPONS[w], src = `src/rpg/data/weapons/${w}.ts`;
    walk(d.base, `weapon.${w}.base`, T, src, out);
    if (d.band) walk(d.band, `weapon.${w}.band`, T, src, out);
    walkStats(d.stats, `weapon.${w}.stat`, T, src, out);
    walkStats(d.secondary.stats, `weapon.${w}.secondary.stat`, F, src, out);
    for (const n of d.primary) walkNode(n, F, src, out);
    for (const n of d.secondary.nodes) walkNode(n, F, src, out);
  }
  for (const p of Object.values(PAIRS)) {
    if (!p) continue;
    const src = `src/rpg/data/weapons/${p.primary}.ts`;
    (p.gateway.mods ?? []).forEach((m: Mod, j, all) => out.push({ path: `pair.${p.id}.gateway.${itemKey('mods', all, j)}`, obj: m as unknown as Obj, key: 'value', section: F, source: src }));
    walkStats(p.stats, `pair.${p.id}.stat`, F, src, out);
    for (const n of p.nodes) walkNode(n, F, src, out);
  }
  for (const el of ELEMENT_IDS) {
    const d = ELEMENTS[el];
    if (!d) continue;
    const src = `src/rpg/data/elements/${el}.ts`;
    walkStats(d.stats, `element.${el}.stat`, E, src, out);
    for (const n of d.nodes) walkNode(n, E, src, out);
  }
  const ER = ELEMENT_RULES as unknown as Obj;
  out.push({ path: 'elementRules.level', obj: ER, key: 'level', section: 'progression', source: 'src/rpg/contract.ts ELEMENT_RULES' });
  walk(ELEMENT_RULES.points, 'elementRules.points', 'progression', 'src/rpg/contract.ts ELEMENT_RULES', out);
  walk(RULES, 'rules', 'progression', 'src/rpg/data/rules.ts RULES', out);
  walk(XP_CURVE, 'rules.xp', 'progression', 'src/rpg/data/rules.ts XP_CURVE', out);
  for (const [id, d] of Object.entries(ENEMIES)) walk(d, `enemy.${id}`, EN, `src/rpg/data/enemies/${d.family === 'boss' ? 'boss-' : ''}${id}.ts`, out);
  for (const [id, d] of Object.entries(ENEMY_MODIFIERS)) walk(d, `modifier.${id}`, EN, 'src/rpg/data/enemies/modifiers.ts MODIFIERS', out);
  for (const [id, d] of Object.entries(ENEMY_TIERS)) walk(d, `tier.${id}`, EN, 'src/rpg/data/enemies/modifiers.ts TIERS', out);
  const ws = 'src/rpg/data/waves/index.ts';
  const waves: [string, unknown][] = [
    ['archetype', W.ARCHETYPES], ['offspring', W.OFFSPRING], ['modifier', W.MODIFIERS], ['tier', W.TIERS], ['tierShares', W.TIER_SHARES],
    ['champions', W.CHAMPIONS], ['formation', W.FORMATIONS], ['firstSeen', W.FIRST_SEEN], ['waveMult', W.WAVE_MULT], ['budget', W.BUDGET],
    ['shift', W.SHIFT], ['speedScale', W.SPEED_SCALE], ['maxBodies', W.MAX_BODIES], ['limits', W.LIMITS], ['boss', W.BOSSES],
    ['endless', W.ENDLESS], ['hiveLay', W.HIVE_LAY], ['numbers', W.WAVE_NUMBERS],
  ];
  for (const [k, v] of waves) walk(v, `waves.${k}`, WV, ws, out);
  const rs = 'src/rpg/sim/rules.ts';
  const L: TunableSection = 'limits';
  const sim: [string, unknown, TunableSection][] = [
    ['proc', R.PROC, L], ['limits', R.LIMITS, L], ['caps', R.CAPS, L], ['elementLimits', R.ELEMENT_LIMITS, L], ['statusRule', R.STATUS_RULE, EN],
    ['enemyRules', R.ENEMY_RULES, EN], ['economy', R.ECONOMY, WV], ['curves', R.CURVES, WV], ['leak', R.LEAK, EN], ['price', R.PRICE, T],
    ['sell', R.SELL, WV], ['move', R.MOVE, WV], ['pace', R.PACE, WV], ['towerXp', R.TOWER_XP, WV], ['assist', R.ASSIST, WV],
    ['catchUp', R.CATCH_UP, WV], ['difficulty', R.DIFFICULTY, WV], ['maxCount', R.MAX_COUNT, WV], ['waveDur', R.WAVE_DUR, WV],
    ['road', R.ROAD, WV], ['spread', R.SPREAD, EN], ['projectiles', R.PROJECTILES, T], ['shield', R.SHIELD, EN], ['offspring', R.OFFSPRING, EN], ['shieldMult', R.SHIELD_MULT, L], ['heal', R.HEAL, EN],
  ];
  for (const [k, v, s] of sim) walk(v, `sim.${k}`, s, rs, out);
  return out.filter((f) => !SKIP_PATHS.has(f.path));
}

/* ---------------- the registry ---------------- */

const humanise = (path: string): string => path.split('.').slice(-2).join(' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();

interface Registry {
  readonly list: readonly Tunable[];
  readonly byPath: ReadonlyMap<string, Tunable>;
  /** A path that names the same number as another (the data shares the object): alias -> registered path. */
  readonly aliases: ReadonlyMap<string, string>;
}

let built: Registry | null = null;

/** Builds the registry once (the first call), from the data as it is then: call it before any configuration is
 *  applied (applyConfig does). The production value of every tunable is its value at that moment. */
export function registry(): Registry {
  if (built) return built;
  const seen = new Map<Obj, Map<string | number, string>>();
  const byPath = new Map<string, Tunable>();
  const aliases = new Map<string, string>();
  const list: Tunable[] = [];
  for (const f of collect()) {
    let keys = seen.get(f.obj);
    if (!keys) { keys = new Map(); seen.set(f.obj, keys); }
    const first = keys.get(f.key);
    if (first !== undefined) { if (first !== f.path) aliases.set(f.path, first); continue; }
    if (byPath.has(f.path)) throw new Error(`balance config: two numbers at one path '${f.path}'`);
    keys.set(f.key, f.path);
    const m = metaFor(f.path);
    const value = f.obj[f.key] as number;
    let min = f.bounds?.min ?? ('min' in m ? m.min : value >= 0 ? 0 : undefined);
    let max = f.bounds?.max ?? m.max;
    // bounds never exclude the game's own value
    if (min !== undefined && value < min) min = undefined;
    if (max !== undefined && value > max) max = undefined;
    const type: TunableType = m.type ?? 'number';
    const t: Tunable = {
      path: f.path, type: type === 'integer' && !Number.isInteger(value) ? 'number' : type, value, production: value,
      section: f.section, label: m.label ?? humanise(f.path), source: f.source, obj: f.obj, key: f.key,
      ...(min !== undefined ? { min } : {}), ...(max !== undefined ? { max } : {}), ...(m.note ? { note: m.note } : {}),
    };
    list.push(t);
    byPath.set(f.path, t);
  }
  list.sort((a, b) => byCodeUnit(a.path, b.path));
  built = { list, byPath, aliases };
  return built;
}

/** The tunable at `path` (an alias resolves to its registered path), or undefined. */
export function findTunable(path: string): Tunable | undefined {
  const r = registry();
  return r.byPath.get(r.aliases.get(path) ?? path);
}

/** The live value of a tunable (reads the game's object). */
export const liveValue = (t: Tunable): number => t.obj[t.key] as number;

/** Every tunable as a plain, serialisable description with its live value, in path order; `prefix` filters. */
export function tunables(prefix = ''): TunableDesc[] {
  return registry().list.filter((t) => t.path.startsWith(prefix)).map((t) => {
    const { obj: _o, key: _k, ...d } = t;
    return { ...d, value: liveValue(t) };
  });
}
