// Composition: an enemy's numbers from its data, its tier and its modifiers (ENEMIES_BUILD.md). Owner: ENGINE.
// Pure and cached per (enemy, tier, modifiers): no allocation per spawn. The caps live here, so no combination of
// modifiers can make an enemy invulnerable or too fast: armour at most ARMOUR_CAP reference hits, status
// resistance never below STATUS_FLOOR, offspring never carry a modifier.
import { MODIFIER_IDS, type AbilitySpec, type EnemyDef, type ModifierId, type TierId } from '../../../contract';
import { ARMOUR_CAP, MODIFIERS, TIERS } from '../../../data/enemies';
import { STATUS_FLOOR } from '../../rules';

export interface Composed {
  /** Health x (tier and modifiers; the wave's own health comes from the generator, which already counts them:
   *  `hpFromSpec` false means multiply). */
  readonly hp: number;
  /** Speed against a Grunt. */
  readonly speed: number;
  readonly armour: number;
  readonly shield: number;
  readonly repair: number;
  readonly statusTime: number;
  readonly slowPower: number;
  readonly abilities: readonly AbilitySpec[];
  readonly mods: number;
}

/** Modifier ids as a bit mask (bit i = MODIFIER_IDS[i]). */
export function modMask(mods: readonly ModifierId[] | undefined): number {
  let m = 0;
  if (mods) for (const id of mods) { const i = MODIFIER_IDS.indexOf(id); if (i >= 0) m |= 1 << i; }
  return m;
}

let cache = new WeakMap<EnemyDef, Map<string, Composed>>();
/** Forgets every composition (tests that change an enemy's data in place call it). */
export function clearComposeCache(): void { cache = new WeakMap(); }

/** The numbers of `def` with tier and modifiers. A stub enemy walks as a Grunt (no abilities); a stub modifier
 *  changes nothing; modifiers that may not go on this enemy are left out. */
export function compose(def: EnemyDef, tier: TierId, mask: number): Composed {
  const child = def.family === 'offspring';
  if (child) { tier = 'normal'; mask = 0; }
  const key = `${tier}|${mask}`;
  let byDef = cache.get(def);
  if (!byDef) { byDef = new Map(); cache.set(def, byDef); }
  const had = byDef.get(key);
  if (had) return had;
  let hp = TIERS[tier]?.hp ?? 1, speed = def.speed, armour = def.armour, shield = def.shield, repair = def.repair;
  let statusTime = 1, slowPower = 1, used = 0;
  const abilities: AbilitySpec[] = def.stub ? [] : [...def.abilities];
  for (let i = 0; i < MODIFIER_IDS.length; i++) {
    if (!(mask & (1 << i))) continue;
    const m = MODIFIERS[MODIFIER_IDS[i]];
    if (!m || m.stub) continue;
    if (m.notFamilies?.includes(def.family) || m.notEnemies?.includes(def.id) || def.noModifiers?.includes(m.id)) continue;
    if (m.notWith?.some((o) => mask & (1 << MODIFIER_IDS.indexOf(o)))) continue;
    if (m.withMost) {
      let n = 0;
      for (let j = 0; j < MODIFIER_IDS.length; j++) if (j !== i && mask & (1 << j) && MODIFIERS[MODIFIER_IDS[j]].group === m.withMost.group) n++;
      if (n > m.withMost.most) continue;
    }
    used |= 1 << i;
    hp *= m.hp ?? 1; speed *= m.speed ?? 1; armour += m.armour ?? 0; shield += m.shield ?? 0; repair += m.repair ?? 0;
    statusTime *= m.statusTime ?? 1; slowPower *= m.slowPower ?? 1;
    if (m.abilities) abilities.push(...m.abilities);
  }
  const c: Composed = {
    hp, speed: Math.min(speed, 3), armour: Math.max(0, Math.min(ARMOUR_CAP, armour)), shield: Math.max(0, Math.min(3, shield)),
    repair: Math.max(0, repair), statusTime: Math.max(STATUS_FLOOR, Math.min(1, statusTime)),
    slowPower: Math.max(STATUS_FLOOR, Math.min(1, slowPower)), abilities, mods: used,
  };
  byDef.set(key, c);
  return c;
}
