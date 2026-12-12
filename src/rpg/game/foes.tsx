// The enemy system as the screens read it: the enemies' data (src/rpg/data/enemies, picked up the moment it lands,
// like the renderer in view.ts), their marks (src/rpg/art/enemy-marks.ts), and what the screens say about the
// defence words. Everything is guarded: a field or a file that is not there yet gives a plain fallback, never an
// error, so the game runs at every moment of the build.
import type { JSX } from 'preact';
import type { BossDef, DefenceWord, EnemyDef, EnemyId, ModifierDef, TierId } from '../contract';
import { MODIFIER_IDS } from '../contract';
import type { EnemyView } from '../sim';
import {
  ARCHETYPE_MARKS, BOSS_MARKS, DEFENCE_MARKS, MODIFIER_MARKS, OFFSPRING_MARKS, STATUS_MARKS, TARGET_MARKS, TIER_MARKS, WORD_MARKS,
} from '../art/enemy-marks';
import { WORLD_ART } from '../art/world';

/* ---------------------------------------------------------------- the data, when it is there */

interface EnemyData {
  ENEMIES?: Partial<Record<string, EnemyDef>>;
  BOSSES?: Partial<Record<string, BossDef>>;
  MODIFIERS?: Partial<Record<string, ModifierDef>>;
  TIERS?: Partial<Record<string, { id: TierId; mods: number; hp: number; size: number; from: number }>>;
  [k: string]: unknown;
}
const mods = import.meta.glob('../data/enemies/index.ts', { eager: true }) as Record<string, EnemyData>;
const DATA: EnemyData = Object.values(mods)[0] ?? {};

/** Player names until the data says them (ENEMIES_BUILD.md ids). */
const NAMES: Record<string, [string, string]> = {
  grunt: ['Grunt', 'Grunts'], swarm: ['Swarm', 'Swarm'], runner: ['Runner', 'Runners'], juggernaut: ['Juggernaut', 'Juggernauts'],
  bulwark: ['Bulwark', 'Bulwarks'], sentinel: ['Sentinel', 'Sentinels'], revenant: ['Revenant', 'Revenants'], phantom: ['Phantom', 'Phantoms'],
  splitter: ['Splitter', 'Splitters'], carrier: ['Carrier', 'Carriers'], broodmother: ['Broodmother', 'Broodmothers'], medic: ['Medic', 'Medics'],
  guardian: ['Guardian', 'Guardians'], splitling: ['Splitling', 'Splitlings'], drone: ['Drone', 'Drones'], hatchling: ['Hatchling', 'Hatchlings'],
  spark: ['Spark', 'Sparks'], harvester: ['Harvester', 'Harvesters'], leviathan: ['Leviathan', 'Leviathans'], aegis: ['Aegis', 'Aegis'],
  hive: ['Hive', 'Hives'], overlord: ['Overlord', 'Overlords'], colossus: ['Colossus', 'Colossi'],
};
const FAMILY: Record<string, string> = {
  grunt: 'standard', swarm: 'standard', runner: 'standard', juggernaut: 'heavy', bulwark: 'heavy', sentinel: 'energy', revenant: 'energy',
  phantom: 'energy', splitter: 'spawner', carrier: 'spawner', broodmother: 'spawner', medic: 'support', guardian: 'support',
  splitling: 'offspring', drone: 'offspring', hatchling: 'offspring', spark: 'offspring',
};
/** Today's enemy kinds (EnemyView.kind) by the new ids, for a fight that does not say `arch` yet. */
const KIND_ARCH: Record<string, EnemyId> = {
  mite: 'grunt', swarmling: 'swarm', runner: 'runner', brute: 'bulwark', shield: 'sentinel', splitter: 'splitter', healer: 'medic',
  champion: 'grunt', boss: 'harvester',
};

export function enemyDef(id: string): EnemyDef | BossDef | null { return DATA.ENEMIES?.[id] ?? DATA.BOSSES?.[id] ?? null; }
export function modifierDef(id: string): ModifierDef | null { return DATA.MODIFIERS?.[id] ?? null; }
export const isBossId = (id: string): boolean => id in BOSS_MARKS;

export function archOf(e: EnemyView): EnemyId { return e.arch ?? KIND_ARCH[e.kind] ?? 'grunt'; }
export function archOfKind(kind: string): EnemyId { return (KIND_ARCH[kind] ?? (kind in NAMES ? kind : 'grunt')) as EnemyId; }
export function foeName(id: string, plural = false): string {
  const d = enemyDef(id);
  if (d) return plural ? d.plural : d.name;
  const n = NAMES[id];
  return n ? n[plural ? 1 : 0] : id[0].toUpperCase() + id.slice(1);
}
/** The name on the card: the data's, else the art's for today's kinds. */
export function enemyName(e: EnemyView): string {
  if (e.arch) return foeName(e.arch);
  const art = WORLD_ART;
  const n = e.kind === 'boss' ? art?.boss?.name : (art?.units as Record<string, { name?: string }> | undefined)?.[e.kind]?.name;
  return n ?? foeName(archOf(e));
}
export function familyOf(e: EnemyView): string { return e.family ?? enemyDef(archOf(e))?.family ?? FAMILY[archOf(e)] ?? (e.rank === 'boss' ? 'boss' : 'standard'); }
export const cap = (s: string): string => (s ? s[0].toUpperCase() + s.slice(1) : s);
export function modName(id: string): string { return modifierDef(id)?.name ?? cap(id); }
export function modLine(id: string): string { return modifierDef(id)?.line ?? MOD_LINES[id] ?? ''; }
const MOD_LINES: Record<string, string> = {
  reinforced: 'More health.', hardened: 'More armour.', energized: 'Carries an energy shield.', regenerative: 'Repairs itself a little every second.',
  accelerated: 'Walks faster.', resistant: 'Effects on it last half as long.', unstoppable: 'Slows hold it half as much.', volatile: 'Releases Sparks when it dies.',
};
/** Modifier ids of a bit set (bit i = MODIFIER_IDS[i]). */
export function modsOf(bits: number | undefined): string[] {
  const out: string[] = [];
  if (!bits) return out;
  MODIFIER_IDS.forEach((id, i) => { if (bits & (1 << i)) out.push(id); });
  return out;
}
export const TIER_WORD: Record<string, string> = { enhanced: 'Enhanced', elite: 'Elite', champion: 'Champion' };

/** The tier of an enemy: the fight's, else today's rank. */
export function tierOf(e: EnemyView): TierId {
  if (e.tier) return e.tier;
  return e.rank === 'elite' ? 'elite' : e.rank === 'champion' ? 'champion' : 'normal';
}

/** Armour in words: None 0, Low 1, Medium 4, High 8 reference hits (ENEMIES_BUILD.md). */
export function armourWord(hits: number): string {
  if (hits <= 0.05) return 'None';
  if (hits < 2.5) return 'Low';
  if (hits < 6) return 'Medium';
  return 'High';
}

/* ---------------------------------------------------------------- the defence words of the wave bar */

export const WORD_LABEL: Record<DefenceWord, string> = {
  ARMOUR: 'Armour', SHIELD: 'Shield', REPAIR: 'Repair', CROWD: 'Crowd', SPEED: 'Speed', HEALTH: 'Health', HIDDEN: 'Hidden',
  SPAWN: 'Offspring', SUPPORT: 'Support', BOSS: 'Boss',
};
/** What the defence means for the player, in one line (the wave panel). */
export const WORD_MEANS: Record<DefenceWord, string> = {
  ARMOUR: 'Every hit loses a fixed amount, but keeps at least a quarter: big hits go through.',
  SHIELD: 'A shield takes the hits first and comes back 1 s after the last one: keep firing.',
  REPAIR: 'They mend themselves: steady fire, or one tower that hits hard.',
  CROWD: 'Many at once: blasts, chains and fast fire.',
  SPEED: 'Fast walkers: long reach and slows.',
  HEALTH: 'A lot of health: towers that hit hard.',
  HIDDEN: 'Some hide for a while: nothing can aim at them then, but blasts still hit.',
  SPAWN: 'They release others when they die or as they walk: blasts for the young.',
  SUPPORT: 'Medics heal, Guardians protect: take them first (targeting: Support).',
  BOSS: 'A boss: its bar is at the top; it changes its defence at the marks.',
};
export const WORD_CLASS: Record<DefenceWord, string> = {
  ARMOUR: 'armour', SHIELD: 'shield', REPAIR: 'regen', CROWD: 'crowd', SPEED: 'fast', HEALTH: 'heavy', HIDDEN: 'cloak', SPAWN: 'spawn',
  SUPPORT: 'heal', BOSS: 'boss',
};

/* ---------------------------------------------------------------- marks */

export type MarkSet = 'arch' | 'boss' | 'young' | 'mod' | 'tier' | 'def' | 'word' | 'target' | 'status';
const SETS: Record<MarkSet, Record<string, string>> = {
  arch: ARCHETYPE_MARKS, boss: BOSS_MARKS, young: OFFSPRING_MARKS, mod: MODIFIER_MARKS, tier: TIER_MARKS, def: DEFENCE_MARKS,
  word: WORD_MARKS, target: TARGET_MARKS, status: STATUS_MARKS,
};

/** A mark of the enemy system in currentColor (unknown ids draw nothing, never an error). */
export function FMark({ set, id, size = 14, cls = '', label }: { set: MarkSet; id: string; size?: number; cls?: string; label?: string }): JSX.Element | null {
  const inner = SETS[set][id];
  if (!inner) return null;
  return (
    <svg class={`rp-mk ${cls}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"
      stroke-linecap="round" stroke-linejoin="round" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}
      focusable="false" dangerouslySetInnerHTML={{ __html: inner }} />
  );
}

/** The mark of any enemy id: an archetype, a boss or an offspring. */
export function EnemyMark({ id, size = 14, cls = '' }: { id: string; size?: number; cls?: string }): JSX.Element | null {
  const set: MarkSet = id in BOSS_MARKS ? 'boss' : id in OFFSPRING_MARKS ? 'young' : 'arch';
  return <FMark set={set} id={id} size={size} cls={cls} />;
}
