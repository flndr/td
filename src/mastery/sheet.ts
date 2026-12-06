// The machine as a character: reading a MachineSheet and comparing two of them. Pure, no DOM.
// A SheetOffer is the sheet before and after a purchase or a fitting; diffSheets says, section by section and
// line by line (by section id and line key, as the contract asks), what is new, gone, better or worse.
import type { MachineSheet, MasteryId, SheetEffect, SheetOffer, SheetSection, StatLine } from './contract';
import { TREE, coreCount, pointsSpent, type MachineBuild, type Tree } from './model';

/** How a line, an effect or a section differs between two sheets. `changed` = different, neither better nor worse. */
export type Tone = 'better' | 'worse' | 'changed' | 'new' | 'gone' | 'same';

export interface LineChange { key: string; label: string; before: StatLine | null; after: StatLine | null; tone: Tone }
export interface EffectChange { effect: SheetEffect; tone: 'new' | 'gone' | 'changed' | 'same' }
export interface SectionChange {
  id: string;
  /** The section's title after the change (before it, when the section is gone). */
  title: string;
  /** Its title before, when the change renames it ("Gun II" becomes "Gun III"). */
  was: string | null;
  mastery?: MasteryId;
  tone: 'new' | 'gone' | 'changed' | 'same';
  lines: LineChange[];
  effects: EffectChange[];
}
export interface SheetDiff {
  headline: LineChange[];
  sections: SectionChange[];
  /** Item slots that differ: what was in the slot and what is in it now (null = empty). */
  slots: { slot: number; before: string | null; after: string | null }[];
  /** Lines, effects and slots that differ, in all. 0 = the two sheets read the same. */
  changes: number;
}

/** Better, worse or merely different, by the line's own `better`. */
export function lineTone(before: StatLine | null, after: StatLine | null): Tone {
  if (!before && !after) return 'same';
  if (!before) return 'new';
  if (!after) return 'gone';
  if (before.value === after.value && before.text === after.text) return 'same';
  if (after.better === 'none' || before.value === after.value) return 'changed';
  const up = after.value > before.value;
  return (after.better === 'higher') === up ? 'better' : 'worse';
}

function diffLines(before: readonly StatLine[], after: readonly StatLine[]): LineChange[] {
  const out: LineChange[] = [];
  const seen = new Set<string>();
  for (const a of after) {
    seen.add(a.key);
    const b = before.find((l) => l.key === a.key) ?? null;
    out.push({ key: a.key, label: a.label, before: b, after: a, tone: lineTone(b, a) });
  }
  for (const b of before) if (!seen.has(b.key)) out.push({ key: b.key, label: b.label, before: b, after: null, tone: 'gone' });
  return out;
}
function diffEffects(before: readonly SheetEffect[], after: readonly SheetEffect[]): EffectChange[] {
  const out: EffectChange[] = [];
  const seen = new Set<string>();
  for (const a of after) {
    seen.add(a.id);
    const b = before.find((e) => e.id === a.id);
    out.push({ effect: a, tone: !b ? 'new' : b.text !== a.text || b.name !== a.name ? 'changed' : 'same' });
  }
  for (const b of before) if (!seen.has(b.id)) out.push({ effect: b, tone: 'gone' });
  return out;
}

/** Everything of both sheets, each piece with how it differs. Order: the sheet after, then what is gone. */
export function diffSheets(before: MachineSheet, after: MachineSheet): SheetDiff {
  const headline = diffLines(before.headline, after.headline);
  const sections: SectionChange[] = [];
  const seen = new Set<string>();
  const one = (b: SheetSection | null, a: SheetSection | null): void => {
    const s = (a ?? b)!;
    const lines = diffLines(b?.lines ?? [], a?.lines ?? []);
    const effects = diffEffects(b?.effects ?? [], a?.effects ?? []);
    const differs = lines.some((l) => l.tone !== 'same') || effects.some((e) => e.tone !== 'same');
    sections.push({
      id: s.id, title: s.title, was: a && b && a.title !== b.title ? b.title : null, mastery: s.mastery,
      tone: !b ? 'new' : !a ? 'gone' : differs || a.title !== b.title ? 'changed' : 'same',
      lines, effects,
    });
  };
  for (const a of after.sections) { seen.add(a.id); one(before.sections.find((s) => s.id === a.id) ?? null, a); }
  for (const b of before.sections) if (!seen.has(b.id)) one(b, null);
  const slots: SheetDiff['slots'] = [];
  const n = Math.max(before.items.length, after.items.length);
  for (let i = 0; i < n; i++) {
    const x = before.items[i] ?? null, y = after.items[i] ?? null;
    if (x !== y) slots.push({ slot: i, before: x, after: y });
  }
  let changes = slots.length + headline.filter((l) => l.tone !== 'same').length;
  for (const s of sections) changes += s.lines.filter((l) => l.tone !== 'same').length + s.effects.filter((e) => e.tone !== 'same').length;
  return { headline, sections, slots, changes };
}
export const diffOffer = (o: SheetOffer): SheetDiff => diffSheets(o.before, o.after);

/** Only what differs: sections that changed, each with its changed lines and effects (a new section keeps all). */
export function changedOnly(d: SheetDiff): SheetDiff {
  return {
    headline: d.headline.filter((l) => l.tone !== 'same'),
    sections: d.sections.filter((s) => s.tone !== 'same').map((s) => ({
      ...s,
      lines: s.tone === 'new' || s.tone === 'gone' ? s.lines : s.lines.filter((l) => l.tone !== 'same'),
      effects: s.tone === 'new' || s.tone === 'gone' ? s.effects : s.effects.filter((e) => e.tone !== 'same'),
    })),
    slots: d.slots,
    changes: d.changes,
  };
}

/** Keys of the lines and effects that differ, as `${section id}/${line key}` and `${section id}#${effect id}`
 *  ('headline/...' for the headline): what a sheet highlights after a purchase. */
export function changedKeys(before: MachineSheet, after: MachineSheet): Map<string, Tone> {
  const out = new Map<string, Tone>();
  const d = diffSheets(before, after);
  for (const l of d.headline) if (l.tone !== 'same') out.set(`headline/${l.key}`, l.tone);
  for (const s of d.sections) {
    if (s.tone === 'new') out.set(s.id, 'new');
    for (const l of s.lines) if (l.tone !== 'same') out.set(`${s.id}/${l.key}`, l.tone);
    for (const e of s.effects) if (e.tone !== 'same') out.set(`${s.id}#${e.effect.id}`, e.tone);
  }
  for (const sl of d.slots) out.set(`slot/${sl.slot}`, sl.after ? 'new' : 'gone');
  return out;
}

/** A cheap signature of a sheet's contents, to tell whether two sheets read the same. */
export function sheetKey(s: MachineSheet | null | undefined): string {
  if (!s) return '';
  let k = s.items.join(',') + '|';
  for (const l of s.headline) k += l.key + '=' + l.text + ';';
  for (const sec of s.sections) {
    k += '[' + sec.id + ':' + sec.title;
    for (const l of sec.lines) k += l.key + '=' + l.text + ';';
    for (const e of sec.effects) k += '#' + e.id + '=' + e.text.length;
    k += ']';
  }
  return k;
}

/** A machine's name by its build: its lanes by points, the heaviest first ("Gun and Arc machine"). */
export function buildName(b: MachineBuild, tree: Tree = TREE): string {
  const sp = pointsSpent(b, tree).lanes;
  const run = tree.lanes.filter((l) => coreCount(b, l.id) > 0).sort((x, y) => sp[y.id] - sp[x.id] || x.index - y.index);
  const base = tree.rules.machine.name;
  if (!run.length) return `Bare ${base.toLowerCase()}`;
  if (run.length === 1) return `${run[0].title} ${base.toLowerCase()}`;
  if (run.length === 2) return `${run[0].title} and ${run[1].title} ${base.toLowerCase()}`;
  return `${run[0].title}, ${run[1].title} and ${run.length - 2} more`;
}
