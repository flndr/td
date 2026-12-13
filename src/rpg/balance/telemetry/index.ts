// The telemetry of the balancing framework (owner: ENGINE; concept/docs/balance/TELEMETRY.md).
//   const tm = createTelemetry('totals');                 // src/rpg/sim/telemetry.ts
//   const f = createTestFight({ seed, telemetry: tm });   // ... play the fight ...
//   const t = finishTelemetry(tm, f);                     // FightTelemetry: plain JSON, sections 9.1 to 9.6
// Browser-safe: no `node:` or `Bun` imports.
import type { FightView } from '../../sim/contract';
import type { TelemetryRecorder } from '../../sim/telemetry';
import { collectTelemetry } from './collect';
import type { FightTelemetry } from './types';

export * from './types';
export { collectTelemetry, TELEMETRY_INDEX } from './collect';
export { createTelemetry, TelemetryRecorder, type RawTelemetry, type TelemetryDetail } from '../../sim/telemetry';

/** Closes the recorder on the fight's end state and returns the structured telemetry. */
export function finishTelemetry(tm: TelemetryRecorder, f: FightView): FightTelemetry { return collectTelemetry(tm.close(f)); }
