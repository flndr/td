// The element core's public entry (CORE). Element owners import from here: defineElement, the types, units.
export { defineElement } from './types';
export type {
  ApplyOpts, ChainOpts, CoreTower, ElementAbility, ElementAttack, ElementCtx, ElementDamageOpts, ElementHit, ElementImpl,
  ElementTrigger, ElementZone, ElementZoneSpec, ExplodeOpts, SetOpts, SpreadOpts, TowerElement,
} from './types';
export { ELEMENT_WORK, ElementCore, TRIGGER_BITS, type CoreEnemy, type ElementHost, type EnemyClass } from './engine';
export { ElemState } from './state';
export { units } from '../../registry';
export { elementCoverage } from './coverage';
