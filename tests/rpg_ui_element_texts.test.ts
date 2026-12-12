// The element texts against the space the screens give them at 360 px (src/rpg/ui/element.tsx, element.css,
// src/rpg/game/enemy.tsx, dock.tsx). Long texts wrap on the screens (sheets, tracks, picker cards); these limits are
// where a text stops wrapping cleanly: the element tab's label (name over its points), a sheet's title at 22 px in
// 336 px, a track's next-step line in two lines of 11.5 px, a picker card's role in two lines.
import { describe, expect, test } from 'bun:test';
import { ELEMENT_IDS } from '../src/rpg/contract';
import { ELEMENTS } from '../src/rpg/data';

/** Characters, measured on the 360 x 520 screen with the game's font (Chakra Petch). */
export const ELEMENT_TEXT_LIMITS = {
  /** The third tab's label, the panel's button, the picker card title (14 px). */
  name: 12,
  /** The meter's name: the enemy card's chip ("Contamination 7%") and the details. */
  meter: 14,
  /** A picker card: two lines of 11.5 px in a card 150 px wide. */
  role: 28,
  /** The element page: three lines of 14 px. */
  line: 140,
  /** A track's head (12.5 px capitals, letter-spaced) and the page's branch list. */
  branch: 20,
  /** A step's name: the sheet's title at 22 px (one line in 336 px) and the track's next-step line. */
  step: 26,
  /** A rank's text: the track's next-step line, two lines of 11.5 px beside the step's name. */
  rank: 90,
  /** A mechanic's text: the Current / After boxes and the full sheet, at most about six lines. */
  mechanic: 320,
  /** One counter word in the picker card and the page. */
  counter: 16,
} as const;

interface Offender { element: string; what: string; text: string; length: number; limit: number }

function offenders(): Offender[] {
  const L = ELEMENT_TEXT_LIMITS;
  const out: Offender[] = [];
  const check = (element: string, what: string, text: string | undefined, limit: number) => {
    if (text && text.length > limit) out.push({ element, what, text, length: text.length, limit });
  };
  for (const id of ELEMENT_IDS) {
    const d = ELEMENTS[id];
    check(id, 'name', d.name, L.name);
    check(id, 'meter', d.meter, L.meter);
    check(id, 'role', d.role, L.role);
    check(id, 'line', d.line, L.line);
    for (const c of d.counters) check(id, 'counter', c, L.counter);
    for (const b of d.branches) check(id, `branch ${b.id}`, b.name, L.branch);
    for (const n of d.nodes) {
      if (n.kind !== 'root') check(id, `step ${n.id}`, n.name, L.step);
      n.ranks.forEach((r, i) => check(id, `rank ${n.id} #${i + 1}`, r.text, n.kind === 'root' ? L.line : L.rank));
    }
    for (const m of d.mechanics) {
      check(id, `mechanic name ${m.id}`, m.name, L.step);
      check(id, `mechanic text ${m.id}`, m.text, L.mechanic);
    }
  }
  return out;
}

/** Texts in a sheet that scrolls (the element page's line, a mechanic's text) still fit when longer: past their
 *  limit they are reported, not refused. Everything else breaks a one- or two-line place when too long. */
const SOFT = (_what: string): boolean => false;   // since the third element pass every limit is hard

describe('element texts fit the screens at 360 px', () => {
  test('names, steps, ranks, roles, meters, branches and counters are within the screens\' limits', () => {
    const all = offenders();
    const soft = all.filter((o) => SOFT(o.what));
    if (soft.length) console.log(['element texts longer than the screens like (they scroll):', ...soft.map((o) => `  ${o.element} ${o.what}: ${o.length} > ${o.limit}`)].join('\n'));
    const hard = all.filter((o) => !SOFT(o.what));
    if (hard.length) console.log(['element texts too long for the screens:', ...hard.map((o) => `  ${o.element} ${o.what}: ${o.length} > ${o.limit} "${o.text}"`)].join('\n'));
    expect(hard.map((o) => `${o.element} ${o.what} (${o.length} > ${o.limit})`)).toEqual([]);
  });
});
