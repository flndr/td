// The real numbers of the Masteries page: the game's sandbox (src/mastery/sandbox.ts) builds each machine for
// real in a hidden game and answers its character sheet and the before and after of a tier, as the game shows
// them. This module pulls the simulation in, so the page loads it after the first paint (import()).
// Everything is cached: a lane's ladder and its offers are computed once per page.
import type { MasteryId, MachineSheet, NodeId, SheetOffer, StatLine } from '../../mastery/contract';
import { sandbox } from '../../mastery/sandbox';
import { ladderBuild, tierBuild, type PageData } from './data';

/** One machine of the ladder: its level and age, and its sheet. */
export interface Rung { grade: number; level: number; worldAge: number; sheet: MachineSheet }

const LADDERS = new Map<string, Rung[]>();
const OFFERS = new Map<string, SheetOffer | null>();

/** The one-mastery machine at every grade of the lane (ladderBuild), with its sheet. */
export function ladder(d: PageData, lane: MasteryId): Rung[] {
  const hit = LADDERS.get(lane);
  if (hit) return hit;
  const out: Rung[] = [];
  const l = d.lane[lane];
  for (const g of l?.grades ?? []) {
    const b = ladderBuild(d, lane, g.grade);
    if (!b) continue;
    const sb = sandbox(b);
    out.push({ grade: g.grade, level: sb.build.level, worldAge: sb.build.worldAge, sheet: sb.sheet() });
  }
  LADDERS.set(lane, out);
  return out;
}

/** The sheet of the ladder machine of a lane at one grade. */
export function rung(d: PageData, lane: MasteryId, grade: number): Rung | null {
  return ladder(d, lane).find((r) => r.grade === grade) ?? null;
}

/** What a tier changes on the machine at its grade: the game's own offer (earlier tiers of its path are bought first). */
export function tierOffer(d: PageData, lane: MasteryId, path: number, tier: number): SheetOffer | null {
  const node = d.lane[lane]?.paths[path]?.tiers[tier]?.node;
  if (!node) return null;
  const key = node;
  if (OFFERS.has(key)) return OFFERS.get(key) ?? null;
  const b = tierBuild(d, lane, path, tier);
  const offer = b ? sandbox(b).nodeOffer(node as NodeId) : null;
  OFFERS.set(key, offer);
  return offer;
}

/** One changed line of an offer. */
export interface Change { section: string; key: string; label: string; before: string | null; after: string | null; dir: 'up' | 'down' | 'none' }
export interface Diff { changes: Change[]; effects: { name: string; text: string }[] }

/** Bookkeeping lines a tier always moves (they are about points, not about what the machine does). */
const QUIET = new Set(['points', 'pointsLeft', 'level', 'gold', 'slots', 'slotsFree']);

/** The lines an offer changes and the effects it adds, as the game's offer window compares them. */
export function diff(o: SheetOffer): Diff {
  const changes: Change[] = [];
  const seen = new Set<string>();
  const beforeSec = new Map(o.before.sections.map((s) => [s.id, s]));
  for (const s of o.after.sections) {
    const b = beforeSec.get(s.id);
    const bl = new Map((b?.lines ?? []).map((l) => [l.key, l]));
    for (const l of s.lines) {
      if (s.id === 'machine' && QUIET.has(l.key)) continue;
      const was = bl.get(l.key);
      const id = s.id + '/' + l.key;
      seen.add(id);
      if (was && was.text === l.text) continue;
      changes.push({ section: s.title, key: l.key, label: l.label, before: was?.text ?? null, after: l.text, dir: direction(was, l) });
    }
    for (const l of b?.lines ?? []) {
      if ((s.id === 'machine' && QUIET.has(l.key)) || seen.has(s.id + '/' + l.key)) continue;
      changes.push({ section: s.title, key: l.key, label: l.label, before: l.text, after: null, dir: 'none' });
    }
  }
  const had = new Set(o.before.sections.flatMap((s) => s.effects.map((e) => e.id + '|' + e.text)));
  const effects = o.after.sections.flatMap((s) => s.effects).filter((e) => !had.has(e.id + '|' + e.text)).map((e) => ({ name: e.name, text: e.text }));
  return { changes, effects };
}
function direction(was: StatLine | undefined, now: StatLine): 'up' | 'down' | 'none' {
  if (!was || now.better === 'none' || was.value === now.value) return 'none';
  const up = now.value > was.value;
  return (now.better === 'higher') === up ? 'up' : 'down';
}

/** The section of a sheet that belongs to a lane (its mastery), if it has one. */
export function laneSection(s: MachineSheet, lane: MasteryId) {
  return s.sections.find((x) => x.mastery === lane || x.id === lane) ?? null;
}

/** A figure of the ladder: one sheet line followed through every grade. */
export interface Figure { key: string; label: string; better: 'higher' | 'lower' | 'none'; texts: (string | null)[]; values: (number | null)[]; note?: string }

/** The lines of a lane's ladder worth showing: the headline figures and the lane's own lines that move from
 *  one grade to the next (in that order, one per label). The first is the lane's main figure. */
export function figures(rungs: readonly Rung[], lane: MasteryId): Figure[] {
  const out: Figure[] = [];
  const byLabel = new Map<string, Figure>();
  const take = (pick: (r: Rung) => readonly StatLine[]): void => {
    rungs.forEach((r, i) => {
      for (const l of pick(r)) {
        if (l.key === 'level' || l.key === 'pointsLeft' || l.key === 'overdrive') continue;
        let f = byLabel.get(l.label);
        if (!f) {
          f = { key: l.key, label: l.label, better: l.better, texts: rungs.map(() => null), values: rungs.map(() => null), note: l.note };
          byLabel.set(l.label, f);
          out.push(f);
        }
        if (f.texts[i] === null) { f.texts[i] = l.text; f.values[i] = l.value; }
      }
    });
  };
  take((r) => r.sheet.headline);
  take((r) => laneSection(r.sheet, lane)?.lines ?? []);
  // only lines with a number that moves, or that every grade shows (the lane's constant traits)
  return out.filter((f) => new Set(f.texts.filter((t) => t !== null)).size > 1 || f.texts.every((t) => t !== null));
}
