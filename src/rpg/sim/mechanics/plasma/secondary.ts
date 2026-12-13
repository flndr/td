// Plasma as another gun's second weapon (s:plasma). The gateway grants plasma.lend, which lays no field by itself
// (the lead's ruling, 13 December 2026): each X+plasma pairing's gateway mechanic decides which hits leave a field
// and calls lendField (./shared.ts). plasma.lend pays the tower's fields under the stacking rule, so their damage
// carries its build source (the second weapon).
import { defineMechanic } from '../../registry';
import { payFields } from './shared';

/** plasma.lend: "Plasma fields this tower leaves (its pairing says which hits leave one) ..." */
export const lend = defineMechanic({
  id: 'plasma.lend',
  hooks: { tick(ctx) { payFields(ctx); } },
});

export const SECONDARY = [lend];
