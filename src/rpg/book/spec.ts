// The owner's enemy specification read as text at build time (concept/docs/BFG_ENEMY_SYSTEM_OWNER_SPEC.md): its table
// of guns against enemies (section 6.1), from which the book takes the Plasma column (plan.ts reads it).
import spec from '../../../concept/docs/BFG_ENEMY_SYSTEM_OWNER_SPEC.md?raw';
import { plasmaColumn, specTable, tableCols } from './plan';

export const SPEC_TABLE = specTable(spec);
export const PLASMA_TARGET = plasmaColumn(SPEC_TABLE);
/** The columns of the owner's table as the book shows them. */
export const TABLE_COLS = tableCols(PLASMA_TARGET);
