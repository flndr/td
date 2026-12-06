// Bit flags shared by the simulation, ability modules and the renderer. Owner: simulation core.
// Append only: never renumber a bit another file may use.

// ---- Enemy.marks: status marks for drawing (SM_*), refreshed by the simulation once per step ----
export const SM_SLOWED = 1 << 0;
export const SM_FROZEN = 1 << 1;
export const SM_POISONED = 1 << 2;
export const SM_BURNING = 1 << 3;
export const SM_EXPOSED = 1 << 4;
export const SM_CRACKED = 1 << 5;
export const SM_SHOVED = 1 << 6;    // jolted this step (short-lived)
export const SM_SLIPPED = 1 << 7;   // push budget spent: faint "slipped free" tint
export const SM_GILDED = 1 << 8;
export const SM_CHARGED = 1 << 9;
export const SM_CARRIER = 1 << 10;  // Patient Zero carrier (haze)
export const SM_MARKED = 1 << 11;   // Spotter / Heartseeker / Direct Hit reticle
export const SM_WITHERED = 1 << 12; // drawn a little smaller and paler

// ---- Enemy.eflags: per-enemy ability state (EF_*) ----
export const EF_CARRIER = 1 << 0;   // is a carrier (plague.carrier.1); shared because the renderer and statusMarks read it
export const EF_IN_SHATTER = 1 << 1; // frozen inside a Shatter field this step (snare.frost.3)
export const EF_MARKED = 1 << 2;    // marked by Spotter / Hold the Line

// ---- Tower.marks: ability marks for drawing (TM_*) ----
export const TM_SHOWPIECE = 1 << 0; // owns a showpiece tier: second thin role ring
export const TM_PICK = 1 << 1;      // pendingPicks > 0: pulsing "!"
export const TM_CHAMPION = 1 << 2;  // is a Rally's champion (pennant); the Rally has link = its id
export const TM_ASCENDED = 1 << 3;  // Ascend: ghost of the next form / white halo
export const TM_COOLED = 1 << 4;    // receives Cool Heads (frost on barrels)
export const TM_PATRON = 1 << 5;    // receives Patron (laurel)
export const TM_CHILLED = 1 << 6;   // receives Shared Chill (ice-blue shots)
export const TM_PAID = 1 << 7;      // receives Paymaster
export const TM_LOOKOUT = 1 << 8;   // receives Lookout (white outer range band)
export const TM_CHARGING = 1 << 9;  // charging a big shot (Kill Shot, Thunderclap): meter shows progress
export const TM_SPUN = 1 << 10;     // Wind-Up full (Firestorm white-hot stream)

// ---- bits reserved per family for its own per-enemy flags in Enemy.eflags, so the eight ability agents never
// need to edit this file: family f owns bits EF_FAMILY[f] .. EF_FAMILY[f] << 2 (three bits each). ----
export const EF_FAMILY = {
  shooter: 1 << 8, bombard: 1 << 11, snare: 1 << 14, treasury: 1 << 17,
  marksman: 1 << 20, rally: 1 << 23, plague: 1 << 26, storm: 1 << 29,
} as const;
