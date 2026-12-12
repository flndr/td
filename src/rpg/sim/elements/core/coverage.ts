// The coverage check of one element (CORE): every mechanic of its data has an ability (or is declared passive: read
// by another ability with ctx.has), no ability names a mechanic the data does not declare, and every stat of its data
// is read by its source as a quoted literal ('poison.spreadShare'), except the meter's own stats, which the core reads.
import type { ElementDef } from '../../../contract';
import type { ElementImpl } from './types';

export function elementCoverage(def: ElementDef, impl: ElementImpl | null, source: string): { missing: string[]; unknown: string[]; unread: string[] } {
  const declared = new Set(def.mechanics.map((m) => m.id));
  const done = new Set<string>([...(impl?.abilities.map((a) => a.mechanic) ?? []), ...(impl?.passive ?? [])]);
  const core = new Set([def.status.buildup, def.status.max, def.status.seconds, def.status.threshold, def.status.decay].filter(Boolean) as string[]);
  const esc = (id: string) => id.replace(/[.+]/g, (c) => '\\' + c);
  return {
    missing: [...declared].filter((id) => !done.has(id)),
    unknown: [...done].filter((id) => !declared.has(id)),
    unread: def.stats.map((s) => s.id).filter((id) => !core.has(id) && !new RegExp(`['"\`]${esc(id)}['"\`]`).test(source)),
  };
}
