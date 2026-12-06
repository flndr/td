// Data layer of the Towers page: every number is read from the game itself. Towers are built in a fresh
// `Game` with unlimited gold and every family unlocked (the same internals tests/helpers.ts pokes), upgraded
// and advanced through the public API, and their stats, prices and pick cards read back. Nothing here copies a
// number from the rules, so the page follows every balance change.
// Pure: no DOM. Results are cached in memory per family and settings.
import { Game } from '../../game';
import { TOWERS } from '../../config';
import { FAMILIES, FAMILY_IDS, FUTURE, UPGRADES_PER_AGE } from '../../data/ages';
import { FAMILY_ABILITIES, TIERS, type TierId } from '../../data/abilities';
import type { AgeIx, PathIx, StatView, Tower, TowerId, Track } from '../../types';

/** Where the five upgrades of every age go: all on one track, or 3-1-1 (the split the game credits for skipped ages). */
export type UpgradePlan = 0 | 1 | 2 | 'mix';
export const PLANS: readonly UpgradePlan[] = [0, 1, 2, 'mix'];
const MIX: readonly Track[] = [0, 0, 0, 1, 2];

/** Fields of the game internals the page sets, exactly as tests/helpers.ts does (gold, tech level), plus the
 *  world age, so that Advance prices are the normal ones (no surcharge for a tower ahead of the world). */
interface Internals { gold: number; techLevel: number; worldAge: number }

const GOLD = 1e15;

function newGame(): Game {
  const g = new Game({ seed: 42 });
  const x = g as unknown as Internals;
  x.gold = GOLD;
  x.techLevel = FUTURE;
  return g;
}

/** Keeps gold unlimited (prices are read from `spent`, never from the purse). */
function refill(g: Game): void { (g as unknown as Internals).gold = GOLD; }

/** The world caught up with the tower: its Advance is priced as for a tower at most one age ahead. */
function worldAt(g: Game, age: AgeIx): void { (g as unknown as Internals).worldAge = age; }

/** A tower's stats with dps and dpsKnown, as the game's pick cards build them, plus `hits`: up to how many enemies
 *  one shot hurts (GameApi.hitsPerShot; Infinity for a field; 1 when the game does not say). */
export type Stats = StatView & { hits: number };

export interface FormState {
  stats: Stats;
  spent: number;             // gold put into the tower so far (build, upgrades, Advances)
  lv: [number, number, number];
  /** Price of the next level of each track (NaN when the track is at its cap). After an age's five upgrades
   *  this is the first overtime level, surcharge included. */
  next: [number, number, number];
  /** Surcharge factor in `next` (1 for a normal level; the game's UpgradeQuote.surcharge for overtime). */
  surcharge: number;
}

export interface FormRow {
  family: TowerId;
  age: AgeIx;
  name: string;
  /** Right after it was built or advanced into this age. */
  start: FormState;
  /** With this age's five upgrades taken. */
  full: FormState;
  /** Gold of the five upgrades of this age. */
  upgrades: number;
  /** Price of the Advance into the next age (null in the Future Age). */
  advance: number | null;
  /** Levels that went to the first track because the planned track was at its cap. */
  spill: number;
  /** Ability tiers owned on paths A, B, C in this age. */
  paths: [number, number, number];
}

export interface FamilyForms {
  family: TowerId;
  build: number;             // build price of the first tower of the family
  rows: FormRow[];
}

function view(g: Game, t: Tower): Stats {
  const api = g as { hitsPerShot?(t: Tower): number };
  return { ...t.s, dps: g.dps(t), dpsKnown: g.dpsKnown(t), hits: api.hitsPerShot ? api.hitsPerShot(t) : 1 };
}

function state(g: Game, t: Tower): FormState {
  let surcharge = 1;
  const next = [0, 1, 2].map((k) => {
    const q = g.upgradeQuote(t, k as Track, 1);
    if (q.overtime && q.surcharge) surcharge = q.surcharge;
    return q.maxed ? NaN : q.cost;
  }) as [number, number, number];
  return { stats: view(g, t), spent: t.spent, lv: [t.lv[0], t.lv[1], t.lv[2]], next, surcharge };
}

/** Next-level prices read at the start of an age with the five-per-age rule still open (a full tower quotes 0). */
function upgradeFive(g: Game, t: Tower, plan: UpgradePlan): number {
  let spill = 0;
  for (let i = 0; i < UPGRADES_PER_AGE; i++) {
    const want: Track = plan === 'mix' ? MIX[i] : plan;
    if (g.upgrade(t, want, 1) === 1) continue;
    spill++;
    if (g.upgrade(t, 0, 1) !== 1) throw new Error(`cannot upgrade ${t.type} in age ${t.age}`);
  }
  return spill;
}

function place(g: Game, f: TowerId): Tower {
  const t = g.build(f, 0, 0);
  if (!t) throw new Error('cannot build ' + f);
  return t;
}

const formCache = new Map<string, FamilyForms>();

/**
 * Every form of a family: stats at the start of each age and with its five upgrades, prices and gold spent.
 * `picks[i]` is the path taken at pick i (null: no pick; the game banks it). Pick 0 of a family that starts
 * after the Stone Age is taken when it is built; every other pick at an Advance.
 */
export function familyForms(f: TowerId, plan: UpgradePlan = 0, picks: readonly (PathIx | null)[] = []): FamilyForms {
  const key = `${f}|${plan}|${picks.join(',')}`;
  const hit = formCache.get(key);
  if (hit) return hit;
  const g = newGame();
  const build = g.cost(f);
  const t = place(g, f);
  const fam = FAMILIES[f];
  let pickNo = 0;
  const takePick = (): void => {
    const p = picks[pickNo++];
    if (p !== null && p !== undefined && t.pendingPicks > 0) g.pick(t, p);
  };
  if (fam.buildPick) takePick();
  const rows: FormRow[] = [];
  for (;;) {
    refill(g);
    const start = state(g, t);
    const spill = upgradeFive(g, t, plan);
    const full = state(g, t);
    let advance: number | null = null;
    if (t.age < FUTURE) {
      worldAt(g, t.age);
      advance = g.advanceQuote(t).cost;
    }
    rows.push({
      family: f, age: t.age, name: fam.forms[t.age - fam.firstAge].name, start, full,
      upgrades: full.spent - start.spent, advance, spill, paths: [t.paths[0], t.paths[1], t.paths[2]],
    });
    if (t.age >= FUTURE) break;
    if (!g.advance(t, null)) throw new Error(`advance refused: ${f} age ${t.age}`);
    takePick();
  }
  const out = { family: f, build, rows };
  formCache.set(key, out);
  return out;
}

export interface TierCard {
  id: TierId;
  path: PathIx;
  tier: number;
  /** The card's number line exactly as the game's pick card gets it (GameApi.pickOffer). */
  numbers: string;
  before: StatView;
  after: StatView;
  /** Age of the tower when the card is offered: its first age for a build pick, else the age it advances into. */
  age: AgeIx;
  atBuild: boolean;
}

const cardCache = new Map<string, TierCard[][]>();

/**
 * Every tier of every path as the game's pick sheet offers it, on a tower that takes only that path: tier k
 * at pick k, with the upgrades of `plan` bought in every age (the Advance sheet's numbers include the age step).
 */
export function familyCards(f: TowerId, plan: UpgradePlan = 0): TierCard[][] {
  const key = `${f}|${plan}`;
  const hit = cardCache.get(key);
  if (hit) return hit;
  const fam = FAMILIES[f];
  const out: TierCard[][] = [];
  for (let p = 0 as PathIx; p < 3; p = (p + 1) as PathIx) {
    const list: TierCard[] = [];
    const g = newGame();
    const t = place(g, f);
    const take = (atBuild: boolean, age: AgeIx): void => {
      const c = g.pickOffer(t, !atBuild)[p];
      if (c && c.tierId) list.push({ id: c.tierId as TierId, path: p, tier: c.owned + 1, numbers: c.numbers, before: c.before, after: c.after, age, atBuild });
    };
    if (fam.buildPick) { take(true, t.age); g.pick(t, p); }
    while (t.age < FUTURE) {
      refill(g);
      upgradeFive(g, t, plan);
      worldAt(g, t.age);
      const next = (t.age + 1) as AgeIx;
      const open = t.paths[p] < fam.picks;
      if (open) take(false, next);
      if (!g.advance(t, open ? p : null)) throw new Error(`advance refused: ${f} age ${t.age}`);
    }
    out.push(list);
  }
  cardCache.set(key, out);
  return out;
}

/** Display list of the families in the game's order (Stone families first). */
export const FAMILY_ORDER: readonly TowerId[] = FAMILY_IDS;
export { FAMILIES, FAMILY_ABILITIES, TIERS, TOWERS, UPGRADES_PER_AGE, FUTURE };
