// Ability one-shot visuals: a small vocabulary of verbs and a table mapping the 111 tier ids to them.
// FxSink.ability(tierId, x, y, x1, y1, r, src) looks the id up here; an id that is not in the table gets
// the family's default verb, so no ability is ever invisible. Persistent looks (meters, pips, tethers,
// statuses, received boosts) come from Tower.marks / Enemy.marks and are drawn by the renderer, not here.

export const V_RING = 0;      // ring rolling out in the role colour (or white)
export const V_CONTRACT = 1;  // ring closing inward (Undertow, Gather)
export const V_BURST = 2;     // family-flavoured particle burst
export const V_FAN = 3;       // radial burst of tracers + a muzzle-flash ring (Barrage)
export const V_STRIKE = 4;    // pillar from the sky + blast (Skyfall, Thunderhead)
export const V_CLOUD = 5;     // drifting gas / frost / dust cloud
export const V_SHOVE = 6;     // dust trail from (x, y) to (x1, y1): something pushed back
export const V_LINE = 7;      // a coloured line (x, y)-(x1, y1) (tethers flashing, threads, aiming lines)
export const V_CHAIN = 8;     // a lightning arc (x, y)-(x1, y1)
export const V_RIPPLE = 9;    // a run of explosions from (x, y) to (x1, y1) (Carpet, Cluster)
export const V_COINS = 10;    // coin fountain
export const V_RETICLE = 11;  // a reticle closing on (x, y)
export const V_FREEZE = 12;   // hard white ring + ice shards
export const V_WAVE = 13;     // a wave front rolling along (x, y)-(x1, y1) (Riptide)
export const V_STAR = 14;     // starburst of lines from (x, y) (Starburst, Shrapnel)
export const V_FLARE = 15;    // the tower flares white (Hold the Line, Grand Volley, Call to Arms)
export const V_DART = 16;     // a dart line (x, y)-(x1, y1) and a cloud bursting at (x1, y1) (Patient Zero, Pandemic leap)
export const V_GOLD = 17;     // thick white-gold line (x, y)-(x1, y1), width r, with a flash (Golden Shot)
export const V_JOLT = 18;     // a short white flash and a screen shake 0.25 (Thunderclap shot)
export const V_CRACK = 20;    // ground cracks and glows (Aftershock scheduled)
export const V_CARPET = 21;   // a scorched run along (x, y)-(x1, y1) (Carpet)
export const V_CRATER = 22;   // crater decal, dust ring, shake 0.25 (Heavy Payload)
export const V_IMPACT = 23;   // a heavier hit: white flash and sparks (Direct Hit)
export const V_BIGRING = 24;  // flash ring rolling out, shake 0.5 (The Big One)
export const V_TOXFLASH = 25; // green-white flash (poison set off: Incendiary, Catalyst)
export const V_GLOW = 26;     // lingering white glow of radius r (Flare, Tuition)
export const V_THROW = 27;    // something thrown in an arc from (x, y) to (x1, y1) (Long Throw)
export const V_SPLIT = 28;    // a beam splitting at (x, y) (Trident, Starburst)
export const V_THICK = 29;    // a thick lingering beam (x, y)-(x1, y1) in the role colour (Momentum, Heavy Draw)
export const V_SWEEP = 30;    // a fan sweeping from the line (x, y)-(x1, y1) through r radians (Sweep)
export const V_DUSTRING = 31; // dust kicked out round a ring of radius r (Rout)
export const V_COINFLY = 32;  // coins flying in an arc from (x, y) to (x1, y1) (Toll, Shakedown, Paymaster)
export const V_SIGHT = 33;    // a thin sight line (x, y)-(x1, y1) and a reticle closing on (x1, y1) (Spotter)
export const V_KILLSHOT = 34; // a screen-wide mint-white crack from (x, y) through (x1, y1), a flash on the target (Kill Shot)
export const V_POP = 35;      // a small gold burst where a hired shot lands (Siege Crew)
export const V_THREADS = 36;  // white threads flicker from every tower on the board to (x, y) (Call to Arms)
export const V_THUNDERHEAD = 19; // point: cloud shadow + reticle (the warning); line (x, y)-(x1, y1): a vertical bolt from the sky onto (x1, y1)

/** [verb, white?] per tier id. white = 1 draws rings and lines white instead of the role colour. */
export const ABILITY_LOOK: Record<string, readonly [number, number]> = {
  'shooter.volley.1': [V_BURST, 0], 'shooter.volley.2': [V_BURST, 0], 'shooter.volley.3': [V_CHAIN, 1],
  'shooter.volley.4': [V_STAR, 0], 'shooter.volley.5': [V_FAN, 0],
  'shooter.hailstorm.1': [V_BURST, 0], 'shooter.hailstorm.2': [V_FLARE, 0], 'shooter.hailstorm.3': [V_BURST, 0],
  'shooter.hailstorm.4': [V_RETICLE, 1], 'shooter.hailstorm.5': [V_FLARE, 1],
  'shooter.longshot.1': [V_RING, 0], 'shooter.longshot.2': [V_LINE, 1], 'shooter.longshot.3': [V_BURST, 0],
  'shooter.longshot.4': [V_LINE, 1], 'shooter.longshot.5': [V_GOLD, 1],
  'bombard.cluster.1': [V_BURST, 0], 'bombard.cluster.2': [V_SHOVE, 0], 'bombard.cluster.3': [V_CRACK, 0],
  'bombard.cluster.4': [V_BURST, 0], 'bombard.cluster.5': [V_CARPET, 0],
  'bombard.heavy.1': [V_CRATER, 0], 'bombard.heavy.2': [V_RING, 1], 'bombard.heavy.3': [V_BURST, 1],
  'bombard.heavy.4': [V_IMPACT, 1], 'bombard.heavy.5': [V_BIGRING, 1],
  'bombard.siege.1': [V_BURST, 0], 'bombard.siege.2': [V_TOXFLASH, 0], 'bombard.siege.3': [V_BURST, 0],
  'bombard.siege.4': [V_GLOW, 1], 'bombard.siege.5': [V_STRIKE, 0],
  'snare.frost.1': [V_FREEZE, 1], 'snare.frost.2': [V_RING, 0], 'snare.frost.3': [V_BURST, 1],
  'snare.frost.4': [V_RING, 1], 'snare.frost.5': [V_FREEZE, 1],
  'snare.brittle.1': [V_BURST, 1], 'snare.brittle.2': [V_RING, 0], 'snare.brittle.3': [V_LINE, 0],
  'snare.brittle.4': [V_LINE, 0], 'snare.brittle.5': [V_LINE, 0],
  'snare.tide.1': [V_CONTRACT, 0], 'snare.tide.2': [V_THROW, 0], 'snare.tide.3': [V_CONTRACT, 1],
  'snare.tide.4': [V_CLOUD, 0], 'snare.tide.5': [V_WAVE, 0],
  'treasury.toll.1': [V_COINFLY, 0], 'treasury.toll.2': [V_COINS, 0], 'treasury.toll.3': [V_COINFLY, 0],
  'treasury.toll.4': [V_COINS, 0], 'treasury.toll.5': [V_LINE, 0],
  'treasury.mercenaries.1': [V_BURST, 0], 'treasury.mercenaries.2': [V_RETICLE, 0], 'treasury.mercenaries.3': [V_POP, 0],
  'treasury.mercenaries.4': [V_COINFLY, 0], 'treasury.mercenaries.5': [V_FLARE, 0],
  'treasury.patron.1': [V_COINS, 0], 'treasury.patron.2': [V_COINS, 0], 'treasury.patron.3': [V_GLOW, 0],
  'treasury.patron.4': [V_COINS, 0], 'treasury.patron.5': [V_FLARE, 0],
  'marksman.lance.1': [V_LINE, 0], 'marksman.lance.2': [V_SPLIT, 0], 'marksman.lance.3': [V_THICK, 0],
  'marksman.lance.4': [V_LINE, 0], 'marksman.lance.5': [V_SPLIT, 0],
  'marksman.executioner.1': [V_THICK, 1], 'marksman.executioner.2': [V_RETICLE, 1], 'marksman.executioner.3': [V_SHOVE, 0],
  'marksman.executioner.4': [V_BURST, 1], 'marksman.executioner.5': [V_KILLSHOT, 1],
  'marksman.painter.1': [V_RETICLE, 0], 'marksman.painter.2': [V_RING, 0], 'marksman.painter.3': [V_LINE, 0],
  'marksman.painter.4': [V_TOXFLASH, 0], 'marksman.painter.5': [V_SWEEP, 0],
  'rally.drums.1': [V_RING, 1], 'rally.drums.2': [V_RING, 1], 'rally.drums.3': [V_RING, 0],
  'rally.drums.4': [V_DUSTRING, 0], 'rally.drums.5': [V_FLARE, 1],
  'rally.banner.1': [V_LINE, 1], 'rally.banner.2': [V_BURST, 1], 'rally.banner.3': [V_SIGHT, 1],
  'rally.banner.4': [V_FLARE, 1], 'rally.banner.5': [V_FLARE, 1],
  'rally.signal.1': [V_RING, 1], 'rally.signal.2': [V_BURST, 1], 'rally.signal.3': [V_LINE, 1],
  'rally.signal.4': [V_BURST, 0], 'rally.signal.5': [V_THREADS, 1],
  'plague.carrier.1': [V_DART, 0], 'plague.carrier.2': [V_BURST, 0], 'plague.carrier.3': [V_BURST, 0], 'plague.carrier.4': [V_DART, 0],
  'plague.flood.1': [V_CLOUD, 0], 'plague.flood.2': [V_CLOUD, 0], 'plague.flood.3': [V_CLOUD, 0], 'plague.flood.4': [V_CLOUD, 0],
  'plague.corrosion.1': [V_BURST, 0], 'plague.corrosion.2': [V_BURST, 0], 'plague.corrosion.3': [V_BURST, 0], 'plague.corrosion.4': [V_CLOUD, 0],
  'storm.fork.1': [V_CHAIN, 0], 'storm.fork.2': [V_STAR, 0], 'storm.fork.3': [V_STAR, 0],
  'storm.thunder.1': [V_JOLT, 0], 'storm.thunder.2': [V_CHAIN, 1], 'storm.thunder.3': [V_THUNDERHEAD, 0],
  'storm.static.1': [V_CHAIN, 0], 'storm.static.2': [V_BURST, 0], 'storm.static.3': [V_RING, 0],
};

/** Default verb per family for tier ids not in the table. */
export const FAMILY_DEFAULT: Record<string, number> = {
  shooter: V_BURST, bombard: V_BURST, snare: V_RING, treasury: V_COINS,
  marksman: V_BURST, rally: V_RING, plague: V_CLOUD, storm: V_CHAIN,
};
