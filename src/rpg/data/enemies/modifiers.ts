// The eight modifiers and the four tiers: STUBS (ENEMIES_BUILD.md, "How to write a modifier"). Owner: the modifier
// owner. Listed, typed and safe: a stub modifier changes nothing until its owner writes its numbers and removes
// `stub`. The tiers are written (the brief's numbers): how many modifiers, health x, drawn size x, from which wave.
import type { ModifierDef, ModifierId, TierDef, TierId } from '../../contract';

const stub = (id: ModifierId, name: string, mark: string, from: number): ModifierDef =>
  ({ id, name, mark, line: `${name}: not built yet.`, threat: 1, from, stub: true });

export const MODIFIERS: Readonly<Record<ModifierId, ModifierDef>> = {
  reinforced: stub('reinforced', 'Reinforced', 'reinforced', 19),
  hardened: stub('hardened', 'Hardened', 'hardened', 52),
  energized: stub('energized', 'Energized', 'energized', 52),
  regenerative: stub('regenerative', 'Regenerative', 'regenerative', 52),
  accelerated: stub('accelerated', 'Accelerated', 'accelerated', 52),
  resistant: stub('resistant', 'Resistant', 'resistant', 52),
  unstoppable: stub('unstoppable', 'Unstoppable', 'unstoppable', 52),
  volatile: stub('volatile', 'Volatile', 'volatile', 52),
};

export const TIERS: Readonly<Record<TierId, TierDef>> = {
  normal: { id: 'normal', mods: 0, hp: 1, size: 1, from: 1 },
  enhanced: { id: 'enhanced', mods: 1, hp: 1, size: 1, from: 19 },
  elite: { id: 'elite', mods: 2, hp: 1, size: 1.2, from: 71 },
  champion: { id: 'champion', mods: 3, hp: 1.5, size: 1.35, from: 90 },
};
