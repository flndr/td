// Neutral values for the fields that ages and abilities added to Tower and Enemy, for code that builds these
// objects outside the simulation (dev fakes, showcase, the renderer's ghost, tests). Owner: simulation core.
import type { AgeIx, Enemy, Tower, TowerId } from '../types';
import { formId } from './ages';

type TowerAgeFields = Pick<Tower, 'age' | 'form' | 'ageUps' | 'paths' | 'pendingPicks' | 'lastPick' | 'lastPickWave' |
  'advancedAt' | 'meter' | 'pips' | 'pipsMax' | 'marks' | 'link'>;
export function towerAgeFields(type: TowerId, age: AgeIx = 0): TowerAgeFields {
  return {
    age, form: formId(type, age), ageUps: 0, paths: [0, 0, 0], pendingPicks: 0, lastPick: -1, lastPickWave: -1,
    advancedAt: -1, meter: -1, pips: 0, pipsMax: 0, marks: 0, link: -1,
  };
}

type EnemyAgeFields = Pick<Enemy, 'age' | 'walk' | 'ageBoss' | 'elite' | 'slowSrc' | 'poisonSince' | 'burn' | 'burnUntil' | 'exposed' |
  'exposedUntil' | 'cracked' | 'crackedUntil' | 'pushed' | 'pushAt' | 'gilded' | 'gildedUntil' | 'chargedUntil' |
  'chargeSrc' | 'maxHp0' | 'stumbleUntil' | 'shakePaid' | 'pinAt' | 'eflags' | 'marks'>;
export function enemyAgeFields(age: AgeIx, d: number, maxHp: number): EnemyAgeFields {
  return {
    age, walk: d, ageBoss: false, elite: false, slowSrc: 0, poisonSince: -1, burn: 0, burnUntil: 0, exposed: 0, exposedUntil: 0, cracked: 0,
    crackedUntil: 0, pushed: 0, pushAt: -99, gilded: 0, gildedUntil: 0, chargedUntil: 0, chargeSrc: 0, maxHp0: maxHp,
    stumbleUntil: 0, shakePaid: 0, pinAt: -99, eflags: 0, marks: 0,
  };
}
