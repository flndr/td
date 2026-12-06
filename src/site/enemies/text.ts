// The words of the Enemies page: what each kind is and how to deal with it. Every number in them is passed in
// from the data layer (computed from the game); the words only describe rules the game code applies.
// Weapons are named by their mastery lane as the mastery data calls them (MASTERY_RULES.lanes), so the words
// follow when the lanes are renamed.
import { fmt } from '../../config';
import { MASTERY_RULES } from '../../mastery/data/rules';
import type { MasteryId } from '../../mastery/contract';
import type { KindId, KindStats } from './data';

/** A lane's name from the mastery data ("Mortar" for bombard), or null when the lane is gone. */
function lane(id: string): string | null {
  return (MASTERY_RULES.lanes as Partial<Record<MasteryId, { title: string }>>)[id as MasteryId]?.title ?? null;
}
/** "Mortar, Arc and Chem" from the lanes that exist. */
function lanes(...ids: string[]): string {
  const t = ids.map(lane).filter((x): x is string => !!x);
  return t.length <= 1 ? t.join('') : t.slice(0, -1).join(', ') + ' and ' + t[t.length - 1];
}
const withLanes = (words: string, ...ids: string[]): string => {
  const l = lanes(...ids);
  return l ? `${words} (${l})` : words;
};

/** Numbers as the game shows them (fmt), with one decimal below 10 so small gold and armour values show. */
export function num(n: number): string {
  if (!Number.isFinite(n)) return fmt(n);
  if (Math.abs(n) < 10) {
    const r = Math.round(n * 10) / 10;
    return r === 0 && n > 0 ? '<0.1' : String(r);
  }
  return fmt(n);
}
export function pct(x: number): string { return Math.round(x * 100) + '%'; }
export function times(x: number): string {
  const r = x >= 10 ? Math.round(x) : Math.round(x * 10) / 10;
  return '×' + r;
}
export function secs(s: number): string { return s >= 100 ? Math.round(s) + ' s' : (Math.round(s * 10) / 10) + ' s'; }
export function speed(v: number): string { return (Math.round(v * 100) / 100).toFixed(2); }

export interface KindCtx {
  s: KindStats;
  /** The basic kind at the same wave, for comparisons. */
  basic: KindStats;
  /** The champion at the same wave as `s` (for the age boss). */
  champion: KindStats;
  /** Champions on the wave the numbers are for. */
  championsThere: number;
  /** Waves between two champion waves and between two age-boss waves. */
  championGap: number;
  bossGap: number;
  /** Share of a slow that works on bosses. */
  bossSlow: number;
  ageName: string;
  nextAgeName: string | null;
}

export interface KindText { role: string; danger: string; answer: string }

export function kindText(kind: KindId, c: KindCtx): KindText {
  const { s, basic } = c;
  const vsBasic = (v: number) => (v / basic.hp >= 1.5 ? `${times(v / basic.hp)} a basic's health` : `${pct(v / basic.hp)} of a basic's health`);
  switch (kind) {
    case 'mite': return {
      role: 'Basic foot soldier',
      danger: `The bulk of almost every wave, in packs of ${s.pack}. One is nothing; hundreds walking the lane together are the wave.`,
      answer: `Anything kills it. ${withLanes('Blast and splash', 'bombard')} pays off where the packs bunch up in the bends.`,
    };
    case 'runner': return {
      role: 'Fast',
      danger: `Runs ${times(s.speed / basic.speed)} as fast as a basic and crosses the whole lane in ${secs(s.crossSec)}. A slow, heavy weapon gets one shot at it; later some waves are mostly runners.`,
      answer: `It has ${vsBasic(s.hp)}. Slow it early ${lanes('snare') ? `(${lanes('snare')}) ` : ''}and put fast single-target fire ${lanes('shooter') ? `(${lanes('shooter')}) ` : ''}behind the slow.`,
    };
    case 'swarmling': return {
      role: 'Tiny and numerous',
      danger: `${vsBasic(s.hp)}, but in packs of ${s.pack}, and some waves are a horde of almost nothing else. Far more targets than a weapon that shoots one at a time can handle.`,
      answer: `${withLanes('Blasts, chains and pools', 'bombard', 'storm', 'plague')}. A leak costs only ${s.lives}.`,
    };
    case 'brute': return {
      role: 'Armoured',
      danger: `${vsBasic(s.hp)}, and armour ${num(s.armor)}: every hit loses that much, though a hit always keeps part of its damage. Small fast hits barely scratch it.`,
      answer: `${withLanes('Few heavy hits', 'marksman', 'bombard')} or masteries that crack or pierce armour. A leak costs ${s.lives}.`,
    };
    case 'shield': return {
      role: 'Shield bearer',
      danger: `Carries a shield worth ${pct(s.shieldShare)} of its own health on top, which comes back if nothing hits it for a few seconds.`,
      answer: `Keep it under steady fire until it drops; ${withLanes('damage spread over time', 'plague')} keeps the shield from returning.`,
    };
    case 'splitter': return {
      role: 'Carrier that splits',
      danger: `When it dies, ${s.split} basics jump off where it fell, each with ${num(s.splitHp)} health. Killed near the gate, they are through before anyone shoots.`,
      answer: 'Kill it early on the lane, so its riders still walk past all your machines; splash cleans them up.',
    };
    case 'healer': return {
      role: 'Healer',
      danger: `Heals every hurt enemy near it by ${pct(s.heal)} of that enemy's max health per second. Several healers together do not heal more.`,
      answer: `Kill it first: ${withLanes('long-range single-target fire', 'marksman')} picks it out of the pack before the pack reaches your splash.`,
    };
    case 'champion': return {
      role: `Champion, every ${c.championGap} waves`,
      danger: `One big, armoured unit (armour ${num(s.armor)}); wave ${s.wave} brings ${c.championsThere}. Slows work at ${pct(c.bossSlow)} strength on it and it cannot be frozen. A leak costs ${s.lives}.`,
      answer: 'Damage that adds up over its long walk: several machines on one stretch of lane, and slows to keep it there.',
    };
    case 'ageboss': return {
      role: 'Age boss',
      danger: c.nextAgeName
        ? `Ends the ${c.ageName}: walks in on wave ${s.wave} behind the champions with ${times(s.hp / c.champion.hp)} a champion's health and armour ${num(s.armor)}. The world moves to the ${c.nextAgeName} only once it is dead or through; through the gate costs ${s.lives}.`
        : `Comes every ${c.bossGap} waves in the ${c.ageName}, behind the champions, with ${times(s.hp / c.champion.hp)} a champion's health and armour ${num(s.armor)}. Through the gate costs ${s.lives}.`,
      answer: `Slows work at ${pct(c.bossSlow)} strength and it cannot be frozen. Have your strongest machines grown before wave ${s.wave}.`,
    };
  }
}

export const THEME_NAME: Record<string, string> = {
  mixed: 'Mixed', rush: 'Rush', horde: 'Horde', heavy: 'Heavy', boss: 'Boss wave',
};
