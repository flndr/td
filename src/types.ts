// Shared contract between the simulation (game.ts), the visuals (fx.ts, render.ts, sprites.ts)
// and the app shell + UI (main.ts, ui/). Units: distances in tiles, time in seconds, angles in radians.
// Add fields if you need them; do not rename or remove existing ones without telling the lead.
import type { SoundName, PlayOptions } from './audio';

export type TowerId = 'shooter' | 'bombard' | 'snare' | 'storm' | 'marksman' | 'plague' | 'rally' | 'treasury';
export type EnemyId = 'mite' | 'runner' | 'swarmling' | 'brute' | 'shield' | 'splitter' | 'healer' | 'boss';
export type TargetMode = 'first' | 'strong' | 'last';
export type Quality = 'high' | 'low';
export type Track = 0 | 1 | 2;

// ---------- static data (config.ts) ----------

export interface TrackDef { name: string; tip: string; max: number; cost: number; growth: number }

export interface TowerBase {
  dmg: number; rate: number; range: number;
  radius: number; slow: number; dur: number; chain: number; width: number;
  buffDmg: number; buffRate: number; income: number;
}

export interface TowerDef {
  id: TowerId; name: string; role: string; color: string; cost: number; blurb: string;
  base: TowerBase;
  tracks: [TrackDef, TrackDef, TrackDef]; // track 0 is the unlimited one
}

export interface EnemyDef {
  id: EnemyId; name: string; color: string;
  hp: number; speed: number; r: number; gold: number; xp: number;
  w: number;      // wave-budget weight
  armor: number;  // flat damage reduction per hit at wave 1 (scales with the wave); 0 = none
  shield: number; // regenerating shield as a fraction of max hp; 0 = none
  split: number;  // mites spawned on death; 0 = none
  heal: number;   // fraction of max hp healed per second to nearby enemies; 0 = none
  lives: number;  // lives lost when it leaks
  boss: boolean;
}

export interface TowerMods {
  dmg: number; multi: number; radius: number; chain: number; width: number;
  slow: number; freeze: number; spread: number; power: number; income: number;
}

// Global multipliers built from permanent upgrades + picked perks.
export interface Mods {
  dmg: number; rate: number; range: number; gold: number; xp: number;
  crit: number; critMul: number; cost: number;
  execute: number; boom: number; echo: number; interest: number;
  t: Record<TowerId, TowerMods>;
}

export interface PerkDef {
  id: string; name: string; desc: string;
  rarity: 0 | 1 | 2;   // common, rare, epic
  needs?: TowerId;      // only offered once the player owns this tower type
  max?: number;         // stack limit; unlimited if absent
  instant?: 'lives';    // applied once when picked instead of through Mods
  apply(m: Mods, n: number): void; // n = how many times this perk was picked
}

export interface WaveSpawn { t: number; type: EnemyId }
export interface WaveDef {
  w: number;
  theme: 'mixed' | 'rush' | 'horde' | 'heavy' | 'boss';
  boss: boolean;
  groups: { type: EnemyId; count: number }[]; // for the "next wave" preview
  spawns: WaveSpawn[];                         // sorted by t (seconds from wave start)
  dur: number; hpMul: number; gold: number;
}

export type MetaId = 'dmg' | 'gold' | 'start' | 'xp' | 'lives' | 'crit';
export type MetaLevels = Partial<Record<MetaId, number>>;
export interface MetaDef { id: MetaId; name: string; desc: string; max: number }

// ---------- lane (path.ts) ----------

export interface PathPoint { x: number; y: number; hx: number; hy: number }
export interface Path {
  len: number; n: number;
  px: Float32Array; py: Float32Array; tx: Float32Array; ty: Float32Array; // samples every 0.05 tiles
  blocked: Uint8Array;          // COLS*ROWS, 1 where the lane runs (not buildable)
  pts: [number, number][];      // corner points (tile centres)
  at(d: number, off: number, out: PathPoint): PathPoint;
}

// ---------- live entities (owned and mutated by the simulation, read by the renderer) ----------

// Derived stats after levels, tier, perks, meta and Rally boosts.
export interface TowerStats {
  dmg: number; rate: number; range: number; crit: number;
  radius: number; slow: number; dur: number; chain: number; width: number; multi: number;
  buffDmg: number; buffRate: number; income: number; bounty: number;
}

export interface Tower {
  id: number; type: TowerId; def: TowerDef;
  c: number; r: number;          // tile column / row
  x: number; y: number;          // centre in tiles (c + 0.5, r + 0.5)
  lv: [number, number, number];  // levels of the three tracks
  tier: number;                  // 0 = Mk I, 1 = Mk II, ...
  spent: number;                 // total gold put in (purchase + upgrades)
  mode: TargetMode;
  s: TowerStats;
  angle: number;                 // where the head points
  cd: number;                    // seconds until it can fire again
  charge: number;                // 0..1 progress towards the next shot (for charge-up visuals)
  recoil: number;                // set to 1 on firing, decays to 0 (the simulation decays it)
  buffed: boolean;               // currently boosted by a Rally
  kills: number; dealt: number;
  born: number;                  // game.time when built
  tierAt: number;                // game.time of the last tier-up (-1 if never)
}

export interface Enemy {
  id: number; type: EnemyId; def: EnemyDef; wave: number;
  d: number; off: number;                         // distance along the lane, lateral offset
  x: number; y: number; hx: number; hy: number;   // position and unit heading
  r: number;
  hp: number; maxHp: number; shield: number; maxShield: number; armor: number;
  speed: number;                                  // current base speed (before slows)
  slow: number; slowUntil: number; frozenUntil: number;
  poison: number; poisonUntil: number;            // lingering poison damage per second
  flash: number;                                  // set to 1 when hit, decays to 0
  alive: boolean; boss: boolean;
  gold: number; xp: number;
}

// Lobbed projectile in flight: a Bombard shell or a Plague glob.
export interface Shell {
  kind: 'bombard' | 'plague';
  x0: number; y0: number; x1: number; y1: number;
  t0: number; dur: number; // launched at game.time t0, lands at t0 + dur
  radius: number;
}

// Plague pool lying on the lane.
export interface Zone { x: number; y: number; r: number; born: number; until: number }

export interface RunStats {
  kills: number; leaked: number; goldEarned: number; dealt: number; bestHit: number;
  byTower: Record<TowerId, { dealt: number; kills: number; built: number }>;
}

// ---------- simulation -> visuals / sound ----------

export type TextKind = 'dmg' | 'crit' | 'gold' | 'info';
export type TowerEvent = 'fire' | 'place' | 'upgrade' | 'tier' | 'sell';

// The simulation only calls these; it never touches the canvas. All coordinates in tiles.
export interface FxSink {
  tracer(x0: number, y0: number, x1: number, y1: number, color: string): void; // Shooter shot
  beam(x0: number, y0: number, x1: number, y1: number, width: number, color: string): void; // Marksman
  bolt(points: number[], color: string): void; // Storm chain, flat [x0, y0, x1, y1, ...]
  ring(x: number, y: number, r: number, color: string): void;  // Snare shooter, shock rings
  blast(x: number, y: number, r: number, color: string): void; // Bombard impact, chain-reaction pops
  hit(x: number, y: number, color: string): void;              // small impact spark
  death(e: Enemy): void;
  spawn(e: Enemy): void;   // called for bosses only
  leak(e: Enemy): void;    // an enemy reached the exit
  text(x: number, y: number, str: string, kind: TextKind, color?: string): void; // color: optional tint for info texts (e.g. the tower colour)
  shake(amount: number): void; // 0..1
  towerEvent(t: Tower, kind: TowerEvent): void;
}

export type SfxSink = (name: SoundName, opts?: PlayOptions) => void;

// What the renderer reads every frame.
export interface RenderState {
  readonly time: number;
  readonly towers: readonly Tower[];
  readonly enemies: readonly Enemy[];
  readonly shells: readonly Shell[];
  readonly zones: readonly Zone[];
  readonly path: Path;
  readonly lives: number;
  readonly maxLives: number;
  readonly wave: number;
  readonly over: boolean;
}

export interface GameOptions { fx?: FxSink; sfx?: SfxSink; meta?: MetaLevels; seed?: number }

// Implemented by `class Game` in game.ts: `new Game(opts: GameOptions)`.
export interface GameApi extends RenderState {
  readonly gold: number;
  readonly level: number; readonly xp: number; readonly xpNext: number;
  readonly pendingPerks: number;       // level-ups waiting for a pick; the shell pauses while > 0
  readonly started: boolean;           // false until start() sends wave 1
  readonly nextWaveIn: number;         // seconds until the next wave goes out by itself (Infinity before start)
  readonly mods: Mods;
  readonly perks: ReadonlyMap<string, number>;
  readonly stats: RunStats;

  step(dt: number): void;              // advance the simulation; the shell calls it with a fixed 1/60

  canBuild(c: number, r: number): boolean;
  towerAt(c: number, r: number): Tower | null;
  cost(type: TowerId): number;         // current price of one more tower of this type
  build(type: TowerId, c: number, r: number): Tower | null; // null if blocked or too expensive
  // count is 1, 10 or Infinity ("max"). levels = how many levels current gold buys (0 if none);
  // cost = total price of those levels, or the price of ONE level when levels is 0.
  upgradeQuote(t: Tower, track: Track, count: number): { levels: number; cost: number; maxed: boolean };
  upgrade(t: Tower, track: Track, count: number): number; // returns levels bought
  sellValue(t: Tower): number;
  sell(t: Tower): number;
  setMode(t: Tower, mode: TargetMode): void;
  dps(t: Tower): number;               // rough damage per second for display; 0 for Rally and Treasury

  start(): void;                       // sends wave 1
  nextWave(): WaveDef;                 // recipe of the wave that goes out next
  callBonus(): number;                 // gold paid if the next wave is called right now
  callWave(): number;                  // send the next wave now; returns the bonus paid
  // Added by sim: false while 2 waves are still spawning or 300+ enemies are alive; callWave()
  // then does nothing and callBonus() is 0 (keeps spam-calling from flooding a phone). Grey out the button.
  readonly canCall?: boolean;
  perkChoices(): PerkDef[];            // three options while pendingPerks > 0 (stable until picked)
  pickPerk(id: string): void;
}

// ---------- visuals ----------

// Owned by the app shell, read by the renderer each frame.
export interface ViewState {
  selected: Tower | null;
  ghost: { type: TowerId; c: number; r: number; ok: boolean } | null; // tower being placed
  quality: Quality;
}

// Implemented by `class Fx` in fx.ts: `new Fx()`.
export interface FxApi extends FxSink {
  update(dt: number): void; // once per frame with game-time seconds (0 while paused)
  clear(): void;
}

// Implemented by `class Renderer` in render.ts: `new Renderer(canvas, fx, view)`.
export interface RendererApi {
  readonly tile: number;                     // CSS px per tile after the last resize
  setState(state: RenderState): void;        // call at the start of every run
  resize(cssW: number, cssH: number, dpr: number): void; // field size in CSS px, always COLS:ROWS
  draw(nowMs: number): void;
  towerIcon(type: TowerId, cssSize: number, tier?: number): HTMLCanvasElement; // for build buttons
  enemyIcon(type: EnemyId, cssSize: number): HTMLCanvasElement;                // for the wave preview
}
