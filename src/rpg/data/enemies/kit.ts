// Helpers for writing an enemy as data (ENEMIES_BUILD.md, "How to build an enemy"). Owner: ENGINE.
// An enemy file exports ENEMY (an EnemyDef) or BOSS (a BossDef); src/rpg/data/enemies/index.ts collects them.
import type { AbilitySpec, BossDef, BossId, DefenceWord, EnemyDef, EnemyId, FamilyId } from '../../contract';

/** Armour in reference hits (a standard Gunner bullet of the wave): the four words the player reads. */
export const ARMOUR = { none: 0, low: 1, medium: 4, high: 8 } as const;
/** The most armour any composition may reach (an archetype plus Hardened plus a boss phase). */
export const ARMOUR_CAP = 10;

/** Checks the numbers that must hold for every enemy (the fairness rules), then returns the definition. */
export function defineEnemy<T extends EnemyDef>(def: T): T {
  const bad = (why: string): never => { throw new Error(`enemy '${def.id}': ${why}`); };
  if (!(def.hp > 0)) bad('health must be above 0');
  if (!(def.speed > 0) || def.speed > 3) bad('speed must be above 0 and at most 3 Grunts');
  if (def.armour < 0 || def.armour > ARMOUR_CAP) bad(`armour must be 0 to ${ARMOUR_CAP} reference hits`);
  if (def.shield < 0 || def.shield > 3) bad('shield must be 0 to 3 times its health');
  if (def.repair < 0 || def.repair > 0.1) bad('repair must be 0 to 10% a second');
  if (def.family === 'offspring' && def.speed > 1) bad('offspring never walk faster than a Grunt');
  if (def.family === 'offspring' && def.abilities.some((a) => a.id === 'onDeath' || a.id === 'lay')) bad('offspring never spawn');
  if (/—/.test(def.name + def.line + def.rule)) bad('no em dashes in player-facing text');
  return def;
}

export function defineBoss(def: BossDef): BossDef {
  defineEnemy(def);
  if (!def.phases.length || def.phases[0].at !== 1) throw new Error(`boss '${def.id}': its first phase starts at 1`);
  for (let i = 1; i < def.phases.length; i++) {
    if (!(def.phases[i].at < def.phases[i - 1].at)) throw new Error(`boss '${def.id}': phases must go down in health`);
  }
  for (const p of def.phases) if ((p.protect ?? 0) > 0.5) throw new Error(`boss '${def.id}': protection above 50%`);
  return def;
}

/** A stub: listed, typed and safe. It walks as a Grunt with its own name until its owner writes it. */
export function stubEnemy(id: EnemyId, family: FamilyId, name: string, plural: string, art: string, word: DefenceWord = 'HEALTH', o: Partial<EnemyDef> = {}): EnemyDef {
  return defineEnemy({
    id, family, name, plural, line: `${name}: not built yet, walks as a Grunt.`, rule: 'Walks the lane like a Grunt.', word,
    hp: 1, speed: family === 'offspring' ? 0.8 : 1, armour: 0, shield: 0, repair: 0, abilities: [] as AbilitySpec[],
    threat: family === 'offspring' ? 0 : 1, gold: family === 'offspring' ? 0 : 1, gate: 1, radius: 0.13, art, stub: true, ...o,
  });
}

export function stubBoss(id: BossId, name: string, o: Partial<BossDef> = {}): BossDef {
  return defineBoss({
    ...stubEnemy(id, 'boss', name, `${name}s`, 'boss', 'BOSS'),
    id, family: 'boss', hp: 1, speed: 0.45, radius: 0.42, gate: 25, threat: 0, gold: 0, armour: 1,
    phases: [{ at: 1, name, line: 'Not built yet: walks as the Harvester walks.' }], stagger: 0, stub: true, ...o,
  });
}
