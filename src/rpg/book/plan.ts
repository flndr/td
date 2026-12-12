// The plan for the next update, read from the lead's data at build time (concept/docs/next/data): plan.json (the
// lead's words and the owner's decisions), plan-overrides.json (settled texts that replace report values),
// combat.json (enemies and guns), waves.json (phases, formations, modifiers, tiers, bosses, the 100 waves) and
// art-c.json (the bosses' pictures and states). One source: the same files the lead's plan page is made from
// (concept/docs/next/preview-build.ts.txt). Pictures are the concept art in src/rpg/book/public/img/, served beside
// the book as img/<name>.webp. Nothing here is in the game yet.
import * as planJson from '../../../concept/docs/next/data/plan.json';
import * as overJson from '../../../concept/docs/next/data/plan-overrides.json';
import { archetypes as rawArchetypes, matrix as rawMatrix, weapons as rawGuns } from '../../../concept/docs/next/data/combat.json';
import { bosses as rawBosses, firstSeen, formations as rawFormations, modifiers as rawModifiers, phases as rawPhases, tiers as rawTiers, waves as rawWaves } from '../../../concept/docs/next/data/waves.json';
import { bosses as artBosses, harvester as harvesterArt } from '../../../concept/docs/next/data/art-c.json';
import { currentName } from './renames';

type Any = any;
const arr = <T,>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : []);
const plan: Any = planJson;
const over: Any = overJson;

/** The plan's texts speak to the owner ("your table", "as you decided", "I"); the book speaks about the owner and
 *  the lead. These phrases are turned, in this order; a phrase that is gone from the data simply does not match.
 *  The test checks that no owner-facing "you" or "I" is left. "Your towers" and "your defence" are the player's and
 *  stay. */
const VOICE: [string | RegExp, string][] = [
  ['Your enemy specification and your element specification', "The owner's enemy specification and element specification"],
  ['against your rules', "against the owner's rules"],
  ['this page shows the settled version', 'the book shows the settled version'],
  ['Everything else on this page', 'Everything else in this chapter'],
  ['and the page is updated to them', 'and the plan follows them'],
  ['every settled number of this page', 'every settled number of the plan'],
  [' (the bars are drawn on a log scale so that 12 a second and one every two seconds fit on one line)', ''],
  ['Your table is the target, as you decided', "The owner's table is the target, as the owner decided"],
  ['your "Arc / Beam" column', 'the owner\'s "Arc / Beam" column'],
  ['your footnote', "the owner's footnote"],
  ['your value', "the owner's value"],
  ['I come back to you with that field', 'the lead takes that field back to the owner'],
  ['You answered these on 12 December. Your choice is marked; where it is not the one I recommended, the plan above follows yours.', "The owner answered these on 12 December. Where the owner's choice is not the one the lead recommended, the plan follows the owner's."],
  ['You answered', 'The owner answered'],
  ['You approved', 'The owner approved'],
  ['You asked', 'The owner asked'],
  ['You picked', 'The owner picked'],
  ['do you accept?', 'does the owner accept?'],
  [/\bas you decided\b/g, 'as the owner decided'],
  [/\bAs you decided\b/g, 'As the owner decided'],
  ['(you kept', '(the owner kept'],
  ['invisible to you', 'invisible to players'],
  ['matches yours', "matches the owner's"],
  ['Your table is the target', "The owner's table is the target"],
  [/\byour gun table\b/g, "the owner's gun table"],
  [/\byour table\b/g, "the owner's table"],
];
export function voice(t: string): string {
  let s = t;
  for (const [a, b] of VOICE) s = typeof a === 'string' ? s.split(a).join(b) : s.replace(a, b);
  return s;
}
/** voice() through strings, arrays and plain objects. */
function voiced<T>(x: T): T {
  if (typeof x === 'string') return voice(x) as T;
  if (Array.isArray(x)) return x.map(voiced) as T;
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, voiced(v)])) as T;
  return x;
}

export const PLAN = voiced({
  title: String(plan.title ?? ''),
  intro: String(plan.intro ?? ''),
  state: String(plan.state ?? ''),
  lines: arr<{ head: string; text: string }>(plan.lines),
  enemiesLead: String(plan.enemiesLead ?? ''),
  defences: arr<{ id: string; name: string; text: string }>(plan.defences),
  fairness: String(plan.fairness ?? ''),
  tableLead: String(plan.tableLead ?? ''),
  weaponsLead: String(plan.weaponsLead ?? ''),
  wavesLead: String(plan.wavesLead ?? ''),
  formationsLead: String(plan.formationsLead ?? ''),
  bossesLead: String(plan.bossesLead ?? ''),
  orderLead: String(plan.orderLead ?? ''),
  order: arr<{ name: string; does: string[] | string; size?: string }>(plan.order),
  risks: arr<string>(plan.risks),
  decideLead: String(plan.decideLead ?? ''),
  decisions: arr<{ q: string; why?: string; options: { name: string; what?: string; chosen?: boolean; recommended?: boolean }[] }>(plan.decisions),
});
/** The owner's table (ids, not words: not voiced). */
export const TARGET = (plan.target ?? {}) as Record<string, string[]>;

/* ---------- enemies ---------- */

export interface Family { id: string; name: string; does: string }
/** The five families, in the plan page's order and words. */
export const FAMILIES: Family[] = [
  { id: 'standard', name: 'Standard', does: 'the basic tests of a defence' },
  { id: 'heavy', name: 'Heavy', does: 'take a lot of damage, or shrug small hits off' },
  { id: 'energy', name: 'Energy', does: 'defend themselves in other ways: shield, repair, cloak' },
  { id: 'spawner', name: 'Spawner', does: 'become more enemies' },
  { id: 'support', name: 'Support', does: 'make the enemies around them stronger' },
];

export interface Enemy {
  id: string; name: string; family: string; was: string | null; hp: number; speed: number;
  armour: string; shield: string; special: string; counters: string[]; struggles: string[]; first: number | null; pic: string;
}
export const ENEMIES: Enemy[] = arr<Any>(rawArchetypes).map((a) => {
  const o = over.archetypes?.[a.id] ?? {};
  const m = { ...a, ...o };
  return {
    id: m.id, name: m.name, family: m.family, was: m.was ?? null, hp: Number(m.hp), speed: Number(m.speed),
    armour: String(m.armourWord ?? 'None'), shield: String(m.shieldWord ?? 'None'), special: String(m.special ?? ''),
    counters: arr<string>(m.counters).map(currentName), struggles: arr<string>(m.struggles).map(currentName),
    first: (firstSeen as Record<string, number>)[m.id] ?? null, pic: `img/${m.id}.webp`,
  };
});
export const enemyName = (id: string): string => ENEMIES.find((e) => e.id === id)?.name ?? id;

/* ---------- guns ---------- */

export interface GunPlan {
  id: string; identity: string; rateLabel: string; damageLabel: string;
  now: { rate: number; damage: number; range: number }; next: { rate: number; damage: number; range: number; delivery: string };
  feel: string[]; strong: string[]; weak: string[]; cost: string;
}
export const GUNS: GunPlan[] = arr<Any>(rawGuns).map((w) => {
  const m = { ...w, ...(over.weapons?.[w.id] ?? {}) };
  return {
    id: m.id, identity: String(m.identity ?? ''), rateLabel: String(m.rateLabel ?? 'Shots a second'), damageLabel: String(m.damageLabel ?? 'Damage a hit'),
    now: { rate: Number(m.now?.rate ?? 0), damage: Number(m.now?.damage ?? 0), range: Number(m.now?.range ?? 0) },
    next: { rate: Number(m.next?.rate ?? 0), damage: Number(m.next?.damage ?? 0), range: Number(m.next?.range ?? 0), delivery: String(m.next?.delivery ?? '') },
    feel: arr<string>(m.feel), strong: arr<string>(m.strong), weak: arr<string>(m.weak), cost: String(m.cost ?? ''),
  };
});

/** The owner's table: the columns as plan.json's `target` holds them (the sixth value says which of Arc and Beam
 *  the "Arc / Beam" column means where the owner's footnote names one). */
export const TABLE_COLS: { id: string; weapons: string[] }[] = [
  { id: 'gunner', weapons: ['gunner'] }, { id: 'cannon', weapons: ['cannon'] }, { id: 'missile', weapons: ['missile'] },
  { id: 'railgun', weapons: ['railgun'] }, { id: 'ab', weapons: ['arc', 'beam'] },
];
export const SIGNS: Record<string, { cls: string; word: string; show: string }> = {
  '++': { cls: 'pp', word: 'strong answer', show: '++' },
  '+': { cls: 'p', word: 'works', show: '+' },
  '~': { cls: 't', word: 'depends on the build', show: '~' },
  '-': { cls: 'm', word: 'weak', show: '−' },
};

/** The first computation of the guns against the enemies with the planned numbers (combat.json `matrix`): a field
 *  of the owner's table it does not reach is framed. */
export const combatMatrix = rawMatrix as unknown as Record<string, Record<string, string>>;

/* ---------- waves ---------- */

export interface Phase { from: number; to: number | null; name: string; news: string[]; note: string }
export const PHASES: Phase[] = arr<Any>(rawPhases).map((p) => ({ from: p.from, to: p.to ?? null, name: p.name, news: arr<string>(p.new), note: String(p.note ?? '') }));

export interface Formation { id: string; name: string; from: number; question: string; parts: string[]; rhythm: string }
export const FORMATIONS: Formation[] = arr<Any>(rawFormations).map((f) => ({ id: f.id, name: f.name, from: f.from, question: f.question, parts: arr<Any>(f.parts).map((p) => String(p.archetype)), rhythm: String(f.rhythm ?? '') }));
export const formationName = (id: string): string => FORMATIONS.find((f) => f.id === id)?.name ?? id;

export interface Modifier { id: string; name: string; effect: string; look: string; from: number }
export const MODIFIERS: Modifier[] = arr<Any>(rawModifiers).map((m) => ({ id: m.id, name: m.name, effect: String(over.modifiers?.[m.id] ?? m.effect ?? ''), look: String(m.look ?? ''), from: m.from }));
export const TIERS: { id: string; name: string; text: string; from: number }[] = arr<Any>(rawTiers).filter((t) => t.id !== 'normal').map((t) => ({ id: t.id, name: t.name, text: String(over.tiers?.[t.id] ?? t.look ?? ''), from: t.from }));

export interface Wave { n: number; phase: string; formation: string; boss: string | null; total: number; lines: string[] }
/** The 100 waves of the campaign (waves.json goes further, into the endless part: not shown). */
export const WAVES: Wave[] = arr<Any>(rawWaves).filter((w) => w.wave <= 100).map((w) => ({
  n: w.wave, phase: String(w.phase ?? ''), formation: String(w.formation ?? ''), boss: w.boss?.id ?? null, total: Number(w.total ?? 0), lines: arr<string>(w.preview),
}));

/* ---------- bosses ---------- */

export interface Boss { id: string; name: string; waves: number[]; fight: string; asks: string; phases: string[]; pic: string; states: { pic: string; means: string }[]; art: string }
const webp = (png: string | undefined): string => (png ? `img/${png.replace(/\.png$/, '.webp')}` : '');
export const BOSSES: Boss[] = arr<Any>(rawBosses).map((b0) => {
  const b = { ...b0, ...(over.bosses?.[b0.id] ?? {}) };
  const a = arr<Any>(artBosses).find((x) => x.id === b.id) ?? {};
  return {
    id: b.id, name: b.name, waves: Array.isArray(b.wave) ? b.wave : [b.wave], fight: String(b.fight ?? ''), asks: String(b.asks ?? ''), phases: arr<string>(b.phases),
    pic: webp(a.still ?? `boss-${b.id}.png`),
    states: arr<Any>(a.states).map((s) => ({ pic: webp(s.still), means: String(s.means ?? '').replace(' and a healing pulse (both drawn by the renderer)', ' (drawn by the renderer)') })),
    art: b.id === 'harvester' ? String(harvesterArt ?? '') : String(a.idea ?? ''),
  };
}).sort((x, y) => (x.id === 'harvester' ? 1 : 0) - (y.id === 'harvester' ? 1 : 0) || x.waves[0] - y.waves[0]);

/** Every picture the chapter loads (the test checks each file is in src/rpg/book/public/img/). */
export const PICTURES: string[] = [...ENEMIES.map((e) => e.pic), ...BOSSES.flatMap((b) => [b.pic, ...b.states.map((s) => s.pic)])].filter(Boolean);
