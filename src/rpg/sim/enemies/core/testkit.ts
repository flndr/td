// Helpers for enemy tests (tests/rpg_enemies_core.test.ts, tests/rpg_enemy_<archetype>.test.ts). Owner: ENGINE.
// A bench is a fight on a straight test lane with no tower (or the towers a test places), enemies where the test
// wants them, and a way to hit them without a tower (FightTest.strike).
import type { AbilitySpec, EnemyId, ModifierId, TierId, WeaponId } from '../../../contract';
import { createTestFight } from '../../fight';
import type { Cause, EnemyAbilityImpl, EnemyView, FightEvent, FightTest, MechanicImpl, TowerView } from '../../contract';
import type { EnemyRuntime } from './runtime';

/** A straight lane down column 4 (the weapons' and elements' benches use the same): an enemy at lane distance d
 *  stands at (4.5, d - 0.5). Beside it, (5, 6) is one tile from an enemy at d = 7. */
export const LANE: [number, number][] = [[4, -1], [4, 10]];
export const SIDE: [number, number] = [5, 6];

export interface EnemyBench { f: FightTest; rt: EnemyRuntime }

/** A fight on the test lane. `abilities`: extra ability modules (default: every module of the game). `mechanics`:
 *  the weapons' mechanics (default none: plain attacks). */
export function enemyBench(o: { seed?: number; abilities?: readonly EnemyAbilityImpl<any>[]; mechanics?: readonly MechanicImpl<any>[]; elements?: readonly unknown[] } = {}): EnemyBench {
  const f = createTestFight({ seed: o.seed ?? 7, waypoints: LANE, mechanics: o.mechanics ?? [], elements: o.elements ?? [], ...(o.abilities ? { abilities: o.abilities } : {}) });
  f.addGold(1e12);
  return { f, rt: (f as unknown as { enemyRuntime: EnemyRuntime }).enemyRuntime };
}

/** An enemy of `id` at lane distance d, standing still unless `speed` is given; its own data otherwise (health
 *  = its share of a Grunt of the wave unless `hp`). */
export function enemy(f: FightTest, id: EnemyId, d: number, o: { hp?: number; speed?: number; wave?: number; tier?: TierId; mods?: ModifierId[]; shield?: number; armourHits?: number; abilities?: AbilitySpec[] } = {}): EnemyView {
  const e = f.spawn(id, { d, speed: o.speed ?? 0, hp: o.hp, wave: o.wave, tier: o.tier, mods: o.mods, shield: o.shield, armourHits: o.armourHits });
  if (o.abilities) f.giveAbilities!(e, o.abilities);
  return e;
}

/** Hits e for `amount` (see FightTest.strike). */
export function strike(f: FightTest, e: EnemyView, amount: number, o: { tower?: number; cause?: Cause; armorIgnore?: number; shieldMult?: number; beamTicks?: number } = {}): { dealt: number; killed: boolean } {
  return f.strike!(e, amount, o);
}

/** A tower of `weapon` on `tile` (default SIDE) at `level` (default 1). */
export function tower(f: FightTest, weapon: WeaponId, o: { tile?: [number, number]; level?: number } = {}): TowerView {
  const [c, r] = o.tile ?? SIDE;
  const p = f.place(weapon, c, r);
  if (!p.ok) throw new Error(p.reason);
  if (o.level) f.setLevel(p.tower.id, o.level);
  return p.tower;
}

/** Runs `seconds` of fight time (whole ticks) and returns a copy of every event. */
export function run(f: FightTest, seconds: number): FightEvent[] {
  const out: FightEvent[] = [];
  const n = Math.round(seconds * 60);
  for (let i = 0; i < n; i++) { f.step(); for (const e of f.drainEvents()) out.push({ ...e }); }
  return out;
}
export const ofType = (evs: readonly FightEvent[], type: FightEvent['type']) => evs.filter((e) => e.type === type);
/** Alive enemies of `id`. */
export const alive = (f: FightTest, id: EnemyId): EnemyView[] => f.enemies.filter((e) => e.alive && e.arch === id);
