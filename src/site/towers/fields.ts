// What each figure of a tower's stats is called on the page and how it is printed. Which figures a family shows
// follows what its StatView carries: the family's own figures always, any other figure as soon as it is set
// (an ability pick can give a Bombard a dead zone or a Marksman extra targets).
import { num, fillCardNumbers } from '../../ui/ages/cardNumbers';
import { fmt } from '../../config';
import type { CardNumberSeg } from '../../ui/ages/types';
import type { PickCard, StatView, TowerId } from '../../types';

export interface Field {
  key: string;
  label: string;
  /** null: not shown for this stat view. */
  value(s: StatView): number | null;
  show(v: number): string;
  /** Larger is better (for the compare view's highlight); false: smaller is better. */
  up: boolean;
  /** A short note shown beside the value ("up to 8 targets"). */
  extra?(s: StatView): string | null;
}

/** "up to N targets" beside a one-target figure; nothing when a shot hurts one enemy. Never multiplied in. */
export function hitsNote(s: StatView): string | null {
  const h = (s as StatView & { hits?: number }).hits;
  if (h === undefined || !(h > 1)) return null;
  if (!Number.isFinite(h)) return 'everything in its field';
  return `up to ${num(h)} targets`;
}

const pct = (v: number) => Math.round(v * 100) + '%';
const plusPct = (v: number) => '+' + Math.round(v * 100) + '%';
const tiles = (v: number) => num(v) + ' tiles';
const secs = (v: number) => num(v) + ' s';
const perSec = (v: number) => num(v) + '/s';

const isCombat = (f: TowerId) => f !== 'rally' && f !== 'treasury';

function dmgLabel(f: TowerId): string {
  switch (f) {
    case 'plague': return 'Poison per second';
    case 'snare': return 'Damage per pulse';
    case 'bombard': return 'Damage per blast';
    default: return 'Damage per hit';
  }
}
function rateLabel(f: TowerId): string {
  switch (f) {
    case 'snare': return 'Pulses per second';
    case 'plague': return 'Globs per second';
    case 'bombard': return 'Shells per second';
    case 'storm': return 'Bolts per second';
    default: return 'Shots per second';
  }
}

/** The family's own figures, in the order the page lists them. */
function own(f: TowerId): Field[] {
  const out: Field[] = [];
  if (isCombat(f)) {
    out.push({ key: 'dmg', label: dmgLabel(f), value: (s) => s.dmg, show: num, up: true });
    out.push({ key: 'rate', label: rateLabel(f), value: (s) => s.rate, show: perSec, up: true });
    out.push({ key: 'range', label: 'Range', value: (s) => s.range, show: tiles, up: true });
    out.push({ key: 'dps', label: 'Damage per second to one target', value: (s) => (s.dpsKnown === false || !(s.dps > 0) ? null : s.dps), show: num, up: true, extra: hitsNote });
  }
  switch (f) {
    case 'shooter':
      out.push({ key: 'targets', label: 'Targets per shot', value: (s) => 1 + s.multi, show: num, up: true });
      out.push({ key: 'crit', label: 'Crit chance', value: (s) => s.crit, show: pct, up: true });
      break;
    case 'bombard':
      out.push({ key: 'radius', label: 'Blast radius', value: (s) => s.radius, show: tiles, up: true });
      break;
    case 'snare':
      out.push({ key: 'slow', label: 'Slow', value: (s) => s.slow, show: pct, up: true });
      out.push({ key: 'dur', label: 'Slow lasts', value: (s) => s.dur, show: secs, up: true });
      break;
    case 'marksman':
      out.push({ key: 'width', label: 'Beam width', value: (s) => s.width, show: tiles, up: true });
      break;
    case 'plague':
      out.push({ key: 'radius', label: 'Pool radius', value: (s) => s.radius, show: tiles, up: true });
      out.push({ key: 'dur', label: 'Pool lasts', value: (s) => s.dur, show: secs, up: true });
      out.push({ key: 'linger', label: 'Poison lingers', value: (s) => s.linger ?? null, show: secs, up: true });
      break;
    case 'storm':
      out.push({ key: 'chain', label: 'Jumps', value: (s) => s.chain, show: num, up: true });
      out.push({ key: 'jump', label: 'Jump range', value: (s) => s.jump ?? null, show: tiles, up: true });
      break;
    case 'rally':
      out.push({ key: 'buffDmg', label: 'Damage boost', value: (s) => s.buffDmg, show: plusPct, up: true });
      out.push({ key: 'buffRate', label: 'Speed boost', value: (s) => s.buffRate, show: plusPct, up: true });
      out.push({ key: 'range', label: 'Boost range', value: (s) => s.range, show: tiles, up: true });
      break;
    case 'treasury':
      out.push({ key: 'income', label: 'Gold per payout', value: (s) => s.income, show: fmt, up: true });
      out.push({ key: 'every', label: 'Pays every', value: (s) => (s.rate > 0 ? 1 / s.rate : null), show: secs, up: false });
      out.push({ key: 'bounty', label: 'Extra kill gold', value: (s) => s.bounty, show: plusPct, up: true });
      break;
  }
  return out;
}

/** Figures any family may gain from a pick: shown when set. */
const OTHERS: Field[] = [
  { key: 'crit', label: 'Crit chance', value: (s) => (s.crit > 0 ? s.crit : null), show: pct, up: true },
  { key: 'targets', label: 'Targets per shot', value: (s) => (s.multi > 0 ? 1 + s.multi : null), show: num, up: true },
  { key: 'radius', label: 'Area radius', value: (s) => (s.radius > 0 ? s.radius : null), show: tiles, up: true },
  { key: 'slow', label: 'Slow', value: (s) => (s.slow > 0 ? s.slow : null), show: pct, up: true },
  { key: 'chain', label: 'Jumps', value: (s) => (s.chain > 0 ? s.chain : null), show: num, up: true },
  { key: 'width', label: 'Beam width', value: (s) => (s.width > 0 ? s.width : null), show: tiles, up: true },
  { key: 'buffDmg', label: 'Damage boost', value: (s) => (s.buffDmg > 0 ? s.buffDmg : null), show: plusPct, up: true },
  { key: 'buffRate', label: 'Speed boost', value: (s) => (s.buffRate > 0 ? s.buffRate : null), show: plusPct, up: true },
  { key: 'income', label: 'Gold per payout', value: (s) => (s.income > 0 ? s.income : null), show: fmt, up: true },
  { key: 'bounty', label: 'Extra kill gold', value: (s) => (s.bounty > 0 ? s.bounty : null), show: plusPct, up: true },
  { key: 'minRange', label: 'Dead zone', value: (s) => (s.minRange && s.minRange > 0 ? s.minRange : null), show: tiles, up: false },
  { key: 'bigFirst', label: 'Aims at the biggest first', value: (s) => (s.bigFirst && s.bigFirst > 0 ? 1 : null), show: () => 'yes', up: true },
];

/** The rows to show for a family over a set of stat views (a row appears if any view has a value). */
export function fieldsFor(f: TowerId, views: readonly StatView[]): Field[] {
  const list = own(f);
  const seen = new Set(list.map((x) => x.key));
  for (const o of OTHERS) if (!seen.has(o.key) && views.some((v) => o.value(v) !== null)) { list.push(o); seen.add(o.key); }
  return list.filter((x) => x.key !== 'dps' || views.some((v) => x.value(v) !== null));
}

/** The one headline figure of a family for the at-a-glance table and the overview. */
export function headline(f: TowerId): Field {
  const o = own(f);
  if (f === 'treasury') return o.find((x) => x.key === 'income')!;
  if (f === 'rally') return o.find((x) => x.key === 'buffDmg')!;
  return o.find((x) => x.key === 'dps')!;
}

// ---- card number lines: the same segments the game's pick sheet draws (src/ui/shell.ts segsOf) ----

const refmt = (str: string): string =>
  str.replace(/\d[\d,]*(?:\.\d+)?/g, (m, at: number, all: string) => {
    if (/[x×]/i.test(all[at - 1] ?? '') || /[KMBTQe]/.test(all[at + m.length] ?? '')) return m;
    const v = parseFloat(m.replace(/,/g, ''));
    return v >= 10000 ? fmt(v) : m;
  });
const withUnit = (label: string, after: string): string => (/\brate\b/i.test(label) && !/\/\s*s\b|%|x\d|\bs\b/i.test(after) ? after + '/s' : after);

/** The segments of a card's number line, with the DPS change added or removed as the game's pick sheet does. */
export function cardSegs(card: Pick<PickCard, 'numbers' | 'before' | 'after'>): CardNumberSeg[] {
  const segs = fillCardNumbers(card.numbers.replace(/→/g, '->').replace(/ · /g, ';'), {})
    .map((sg): CardNumberSeg => (sg.kind === 'change' ? { ...sg, before: refmt(sg.before), after: withUnit(sg.label, refmt(sg.after)) } : { kind: 'text', text: refmt(sg.text) }));
  const b = card.before.dps, a = card.after.dps;
  const known = card.before.dpsKnown !== false && card.after.dpsKnown !== false;
  if (!known) return segs.filter((sg) => !(sg.kind === 'change' && /^dps$/i.test(sg.label.trim())));
  if (b > 0 && a > 0 && Math.abs(a - b) / b > 0.005 && !/dps/i.test(card.numbers)) {
    segs.push({ kind: 'change', label: 'DPS', before: fmt(b), after: fmt(a), dir: a < b ? 'loss' : 'gain' });
  }
  return segs;
}

export { num, fmt };
