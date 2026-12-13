// The eight players of the owner's brief (section 17). Seven follow rules (./adaptive.ts); the eighth, the
// reference, follows a stored build sequence exactly (./scripted.ts, balance/policies/reference.json). They are
// plausible players for measuring, not players that try to win: none is tuned, and each one's description says
// what it does and what it deliberately does not do (concept/docs/balance/POLICIES.md says the same at length).
import { PAIRS } from '../../data';
import { PATHS, WEAPON_IDS, type ElementId, type WeaponId } from '../../contract';
import { READY_ELEMENTS } from '../scenario/wish';
import { adaptivePolicy, type AdaptiveDef, type TowerPlan } from './adaptive';
import { shuffled } from './rng';
import { loadSequence } from './sequence';
import { scriptedPolicy } from './scripted';
import type { PlayerPolicy, PolicyFight } from './types';
import REFERENCE from '../../../../balance/policies/reference.json';
import TALL_RAILGUN from '../../../../balance/policies/tall-railgun.json';
import WIDE_GUNNERS from '../../../../balance/policies/wide-gunners.json';

/** A roster that repeats a fixed list. */
const cycle = (list: readonly TowerPlan[]) => () => (k: number) => list[k % list.length];
const el = (element: ElementId, branch?: string) => ({ element, branches: branch ? [branch] : undefined });

/** Generalist: every weapon (in an order drawn from the seed), the three forms in turn, the first two lanes sharing
 *  the points before the form, every other tower a second weapon, every third an element spread over its branches. */
const generalist: AdaptiveDef = {
  id: 'generalist',
  description: 'Every weapon in turn (order from the seed), forms in turn, points shared between two lanes, a second weapon on every other tower, an element on every third spread over its branches, 30% of the gold into training the lowest tower.',
  doesNot: 'Never pushes one lane to the end before the form, never completes an element branch (no element keystone), never favours one weapon.',
  roster(rng) {
    const order = shuffled(WEAPON_IDS, rng);
    return (k) => {
      // every gun of the game in turn (seven since Plasma, 13 December 2026: the list is WEAPON_IDS)
      const w = order[k % order.length];
      const round = Math.floor(k / order.length);
      const others = WEAPON_IDS.filter((o) => o !== w && PAIRS[`${w}+${o}`]);
      const second: WeaponId | null = k % 2 === 1 ? others[(k >> 1) % others.length] : null;
      const element = k % 3 === 2 ? READY_ELEMENTS[Math.floor(k / 3) % READY_ELEMENTS.length] : null;
      return {
        spec: { weapon: w, form: PATHS[w][(round + k) % 3].id, secondary: second, synergy: (k >> 1) % 2, element },
        split: true,
        spreadElement: true,
      };
    };
  },
  cap: () => 30,
  trainShare: 0.3,
  trainWhenCapped: true,
  calls: 'timer',
};

/** Specialist: few towers, each a form with its first lane pushed (the bots' specialist build), an element with one
 *  branch to its keystone first; once the board is full every coin trains them. */
const specialist: AdaptiveDef = {
  id: 'specialist',
  description: 'Two towers, three from wave 8, four from 20, five from 40; each takes its form at 12 after 9 points in one lane, an element at 14 with one branch first toward its keystone; once the board is at its size all spare gold trains the lowest tower.',
  doesNot: 'Never takes a second weapon, never spreads points over lanes or branches, never builds wide.',
  roster: cycle([
    { spec: { weapon: 'cannon', form: 'cluster', ...el('fire', 'combustion') } },
    { spec: { weapon: 'railgun', form: 'mass', ...el('corrosion', 'armour-dissolution') } },
    { spec: { weapon: 'gunner', form: 'rapid', ...el('poison', 'infection') } },
    { spec: { weapon: 'beam', form: 'focus', ...el('void', 'consumption') } },
    { spec: { weapon: 'arc', form: 'chain', ...el('electricity', 'chain-reaction') } },
  ]),
  cap: (w) => (w < 8 ? 2 : w < 20 ? 3 : w < 40 ? 4 : 5),
  trainShare: 0.3,
  trainWhenCapped: true,
  calls: 'timer',
};

/** Swarm defence: area damage and chains. */
const swarm: AdaptiveDef = {
  id: 'swarm',
  description: 'Area and chain weapons only (Cluster Cannon, Swarm Launcher, Chain Lightning, Arc Network, Gatling as the cheap filler), Speed and Spread lanes first, Fire, Electricity and Poison on the spreading branches, area weapons on Crowd.',
  doesNot: 'No Railgun, no Beam, no anti-armour or anti-boss form, no Strongest targeting: it has nothing aimed at one big enemy.',
  roster: cycle([
    { spec: { weapon: 'cannon', form: 'cluster', lanes: ['speed', 'spread'], ...el('fire', 'combustion') }, targeting: 'thickest' },
    { spec: { weapon: 'arc', form: 'chain', lanes: ['speed', 'spread'], ...el('electricity', 'chain-reaction') }, targeting: 'thickest' },
    { spec: { weapon: 'missile', form: 'swarm', lanes: ['speed', 'spread'], ...el('poison', 'infection') }, targeting: 'thickest' },
    { spec: { weapon: 'gunner', form: 'rapid', lanes: ['speed', 'spread'] }, targeting: 'first' },
    { spec: { weapon: 'arc', form: 'network', lanes: ['speed', 'spread'], ...el('fire', 'wildfire') }, targeting: 'thickest' },
    { spec: { weapon: 'cannon', form: 'cluster', lanes: ['speed', 'spread'], ...el('electricity', 'chain-reaction') }, targeting: 'thickest' },
  ]),
  cap: () => 30,
  trainShare: 0.3,
  trainWhenCapped: true,
  calls: 'timer',
};

/** Heavy-enemy defence: single-target damage and armour penetration. */
const heavy: AdaptiveDef = {
  id: 'heavy',
  description: 'Single-target and anti-armour forms (Mass Driver, Focused Laser, Autocannon, Multi-Rail, Cruise Missile, Heavy Artillery), Power lane first, Corrosion and Void, targeting Armoured or Strongest.',
  doesNot: 'No crowd form, no Spread lane first, no spreading element branch: crowds and swarms are left to whatever its shots happen to hit.',
  roster: cycle([
    { spec: { weapon: 'railgun', form: 'mass', lanes: ['power'], ...el('corrosion', 'armour-dissolution') }, targeting: 'armoured' },
    { spec: { weapon: 'beam', form: 'focus', lanes: ['power'], ...el('void', 'consumption') }, targeting: 'strong' },
    { spec: { weapon: 'gunner', form: 'heavy', lanes: ['power'] }, targeting: 'armoured' },
    { spec: { weapon: 'railgun', form: 'multi', lanes: ['power'], ...el('void', 'collapse') }, targeting: 'strong' },
    { spec: { weapon: 'missile', form: 'cruise', lanes: ['power'], ...el('corrosion', 'structural-failure') }, targeting: 'armoured' },
    { spec: { weapon: 'cannon', form: 'heavy', lanes: ['power'] }, targeting: 'armoured' },
  ]),
  cap: () => 30,
  trainShare: 0.3,
  trainWhenCapped: true,
  calls: 'timer',
};

/** Crowd-control defence: Frost and Gravity to keep enemies longer under fire. */
const control: AdaptiveDef = {
  id: 'control',
  description: 'Every other tower carries Frost (on Fastest) or Gravity (on Crowd where offered) from level 14, on fast-hitting carriers (Gatling, Chain Lightning, Swarm Launcher); the towers between are plain damage (Cluster Cannon, Hypervelocity).',
  doesNot: 'Takes no damage element at all (no Fire, Poison, Void ...), and before level 14 it is a plain board with no control of its own.',
  roster: cycle([
    { spec: { weapon: 'gunner', form: 'rapid', ...el('frost', 'deep-freeze') }, targeting: 'fast' },
    { spec: { weapon: 'cannon', form: 'cluster' } },
    { spec: { weapon: 'arc', form: 'chain', ...el('gravity', 'attraction') }, targeting: 'thickest' },
    { spec: { weapon: 'railgun', form: 'velocity' } },
    { spec: { weapon: 'gunner', form: 'rapid', ...el('frost', 'permafrost') }, targeting: 'fast' },
    { spec: { weapon: 'missile', form: 'swarm', ...el('gravity', 'compression') }, targeting: 'thickest' },
  ]),
  cap: () => 30,
  trainShare: 0.3,
  trainWhenCapped: true,
  calls: 'timer',
};

/** Synergy defence: complementary elements on towers that stand together, and the pairings' synergies. */
const SYNERGY_PAIRS: readonly TowerPlan[] = [
  { spec: { weapon: 'arc', form: 'chain', ...el('gravity', 'attraction') }, targeting: 'thickest' },
  { spec: { weapon: 'cannon', form: 'cluster', ...el('fire', 'combustion') }, targeting: 'thickest', near: -1 },
  { spec: { weapon: 'gunner', form: 'rapid', secondary: 'arc', synergy: 0, ...el('corrosion', 'armour-dissolution') } },
  { spec: { weapon: 'railgun', form: 'mass', secondary: 'gunner', synergy: 0, ...el('radiation', 'critical-mass') }, near: -1 },
  { spec: { weapon: 'beam', form: 'focus', secondary: 'arc', synergy: 0, ...el('radiation', 'contagion') } },
  { spec: { weapon: 'missile', form: 'swarm', ...el('electricity', 'chain-reaction') }, targeting: 'thickest', near: -1 },
];
const synergy: AdaptiveDef = {
  id: 'synergy',
  description: 'Towers in pairs placed side by side: a Gravity Arc (pulls) beside a Fire Cluster Cannon (blasts), a Corrosion Gunner with Arc (strips armour) beside a Radiation Railgun with Gunner (vulnerability), a Radiation Beam with Arc beside an Electricity Swarm Launcher; second weapons and their synergies at 20.',
  doesNot: 'Never places the second tower of a pair for coverage alone while a tile within 2.5 tiles of its partner is free; never takes an element that does not serve its partner.',
  // `near: -1` in the list means "beside the tower placed just before"
  roster: () => (k) => { const p = SYNERGY_PAIRS[k % SYNERGY_PAIRS.length]; return p.near === -1 ? { ...p, near: k - 1 } : p; },
  cap: () => 30,
  trainShare: 0.3,
  trainWhenCapped: true,
  calls: 'timer',
};

/** Economy-focused: keeps gold back, builds only under pressure or when rich, trains late, calls waves early for
 *  the call bonus. */
const economy: AdaptiveDef = {
  id: 'economy',
  description: 'Starts with two towers and adds one only after a leak, or when it holds twice the price (at most 2 + 1 every 6 waves); from wave 10 keeps half the next tower\'s price back; trains nothing before wave 20 and then at most a quarter of its spending; calls each wave as soon as the lane is clear (the call bonus).',
  doesNot: 'Never spends its reserve, never trains early, never builds ahead of the pressure it has seen.',
  roster: cycle([
    { spec: { weapon: 'gunner', form: 'rapid', ...el('poison') } },
    { spec: { weapon: 'cannon', form: 'cluster' } },
    { spec: { weapon: 'railgun', form: 'mass', ...el('corrosion') } },
    { spec: { weapon: 'arc', form: 'chain' } },
    { spec: { weapon: 'beam', form: 'focus', ...el('void') } },
    { spec: { weapon: 'missile', form: 'swarm' } },
  ]),
  cap: (w) => Math.min(30, 2 + Math.floor(w / 6)),
  trainShare: 0.25,
  trainWhenCapped: false,
  trainFrom: 20,
  reserve: (f: PolicyFight) => (f.wave < 10 ? 0 : 0.5 * f.placeQuote().cost),
  placeIf: (f, s) => f.towers.length < 2 || (s.leakWave > 0 && s.leakWave >= s.placedWave) || f.gold >= 2 * f.placeQuote().cost,
  calls: 'clear',
};

/* ---------------------------------------------------------------- the registry */

/** The stored build sequences shipped with the framework (balance/policies/*.json), validated when first used. */
export const STORED_SEQUENCES: Readonly<Record<string, unknown>> = {
  reference: REFERENCE,
  'tall-railgun': TALL_RAILGUN,
  'wide-gunners': WIDE_GUNNERS,
};

const ADAPTIVE: readonly AdaptiveDef[] = [generalist, specialist, swarm, heavy, control, synergy, economy];

/** A stored sequence played as a policy (`reference`, or `script:<id>` for the others). */
export function sequencePolicy(id: string, json: unknown, policyId = `script:${id}`): PlayerPolicy {
  const res = loadSequence(json);
  if (!res.ok) throw new Error(`build sequence '${id}' is not valid:\n${res.issues.map((i) => `  ${i.path}: ${i.reason}`).join('\n')}`);
  return scriptedPolicy(res.sequence, policyId);
}

const cache = new Map<string, PlayerPolicy>();

/** Every policy id this module knows: the eight, then `script:<id>` for every stored sequence but the reference. */
export function policyIds(): string[] {
  return [...ADAPTIVE.map((d) => d.id), 'reference', ...Object.keys(STORED_SEQUENCES).filter((k) => k !== 'reference').map((k) => `script:${k}`)];
}

/** The policy of an id: 'generalist' ... 'reference', or 'script:<id>' of a stored sequence. `sequences` adds
 *  sequences read elsewhere (a command reads a file and passes its parsed JSON here under its id). Throws with the
 *  list of ids for an unknown one, and with every problem for an invalid sequence. */
export function getPolicy(id: string, sequences: Readonly<Record<string, unknown>> = {}): PlayerPolicy {
  const hit = cache.get(id);
  if (hit && !Object.keys(sequences).length) return hit;
  let p: PlayerPolicy | null = null;
  const def = ADAPTIVE.find((d) => d.id === id);
  if (def) p = adaptivePolicy(def);
  else if (id === 'reference') p = sequencePolicy('reference', STORED_SEQUENCES.reference, 'reference');
  else if (id.startsWith('script:')) {
    const name = id.slice(7);
    const json = sequences[name] ?? STORED_SEQUENCES[name];
    if (json === undefined) throw new Error(`no build sequence '${name}' (stored: ${Object.keys(STORED_SEQUENCES).join(', ')})`);
    p = sequencePolicy(name, json, id);
  }
  if (!p) throw new Error(`no policy '${id}' (policies: ${policyIds().join(', ')})`);
  if (!Object.keys(sequences).length) cache.set(id, p);
  return p;
}
