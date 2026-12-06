// Landing page text. Facts checked against the game: src/data/ages.ts (ages, waves, bosses, forms, unlocks),
// src/config.ts (families, roles, gate strength 100, enemy kinds) and concept/docs/BUILD.md (rulings).

export interface AgeInfo { id: string; name: string; waves: string; boss: string; line: string }

export const AGES: AgeInfo[] = [
  { id: 'stone', name: 'Stone Age', waves: 'Waves 1 to 30', boss: 'Boss at wave 30: the Mammoth', line: 'A dirt track through wild grass, tents by the gate.' },
  { id: 'bronze', name: 'Bronze Age', waves: 'Waves 31 to 60', boss: 'Boss at wave 60: the War Elephant', line: 'Sand, palms and the first walled fields.' },
  { id: 'medieval', name: 'Medieval Age', waves: 'Waves 61 to 90', boss: 'Boss at wave 90: the Siege Tower', line: 'A cobbled road between striped farmland and a windmill.' },
  { id: 'industrial', name: 'Industrial Age', waves: 'Waves 91 to 120', boss: 'Boss at wave 120: the Ironclad Locomotive', line: 'Soot, rails and a gasworks on the hill.' },
  { id: 'modern', name: 'Modern Age', waves: 'Waves 121 to 150', boss: 'Boss at wave 150: the Tank', line: 'Asphalt, a river, silos and a water tower.' },
  { id: 'future', name: 'Future Age', waves: 'Wave 151 and on', boss: 'A Harvester every 30 waves, with no end', line: 'White ceramic and glass in daylight. The last world never runs out.' },
];

export interface FamilyInfo { id: string; name: string; role: string; line: string; from: string; to: string; unlock: string; age: string }

/** `age`: which form the card shows (the Medieval form; Storm starts in the Industrial Age). */
export const FAMILIES: FamilyInfo[] = [
  { id: 'shooter', name: 'Shooter', role: 'Rapid fire', line: 'A fast gun that shreds single targets and lands critical hits often.', from: 'Sling Thrower', to: 'Pulse Laser', unlock: 'Open from the start', age: 'medieval' },
  { id: 'bombard', name: 'Bombard', role: 'Splash', line: 'Lobs shells that blast everything in an area.', from: 'Rock Thrower', to: 'Nova Cannon', unlock: 'Open from the start', age: 'medieval' },
  { id: 'snare', name: 'Snare', role: 'Slow', line: 'Slows and chips every enemy near it, so the others get more shots in.', from: 'Tar Pit', to: 'Stasis Emitter', unlock: 'Open from the start', age: 'medieval' },
  { id: 'treasury', name: 'Treasury', role: 'Gold', line: 'Makes gold on a timer and pays for everything else.', from: "Forager's Hut", to: 'Matter Forge', unlock: 'Open from the start', age: 'medieval' },
  { id: 'marksman', name: 'Marksman', role: 'Pierce', line: 'Long shots that punch through everything in a line.', from: 'Ballista', to: 'Rail Lance', unlock: 'Unlocks when a tower reaches the Bronze Age', age: 'medieval' },
  { id: 'rally', name: 'Rally', role: 'Boost', line: 'Makes every tower in its range hit harder and faster.', from: 'War Drums', to: 'Uplink Spire', unlock: 'Unlocks when a tower reaches the Bronze Age', age: 'medieval' },
  { id: 'plague', name: 'Plague', role: 'Poison', line: 'Leaves toxic pools that melt whatever walks through.', from: "Alchemist's Cauldron", to: 'Nanite Hive', unlock: 'Unlocks when a tower reaches the Medieval Age', age: 'medieval' },
  { id: 'storm', name: 'Storm', role: 'Chain', line: 'Lightning that jumps from enemy to enemy.', from: 'Lightning Cage', to: 'Storm Lattice', unlock: 'Unlocks when a tower reaches the Industrial Age', age: 'industrial' },
];

export interface Step { h: string; p: string }

export const STEPS: Step[] = [
  { h: 'Build beside the road', p: 'Enemies walk one winding road to your gate. Put towers on the grass next to it. Shooter, Bombard, Snare and Treasury are open from the first wave.' },
  { h: 'Upgrade five times', p: 'Each tower has three upgrade tracks. In every age it takes five upgrades, in any mix; then its next purchase is Advance.' },
  { h: 'Advance and pick an ability', p: 'Advancing turns the tower into its next age\'s form with a big jump in power, and you pick one ability from three paths. Every tower climbs the ages on its own.' },
  { h: 'The world moves on every 30 waves', p: 'Wave 30, 60, 90, 120 and 150 bring the age\'s boss. When that wave is over, the board and the enemies jump to the next age; your towers stay as they are. A champion comes every 10 waves.' },
  { h: 'Hold the gate', p: 'The gate starts with 100 strength. Every enemy that gets through takes some of it. At zero the run ends and pays shards for permanent upgrades, so the next run goes further.' },
];

export interface EnemyInfo { name: string; line: string }

export const ENEMIES: EnemyInfo[] = [
  { name: 'Mite', line: 'The plain foot soldier.' },
  { name: 'Runner', line: 'Three times as fast.' },
  { name: 'Swarmling', line: 'Weak, but comes in crowds.' },
  { name: 'Brute', line: 'Big and armoured.' },
  { name: 'Warden', line: 'Carries a shield.' },
  { name: 'Splitter', line: 'Breaks into four Mites.' },
  { name: 'Mender', line: 'Heals the enemies around it.' },
  { name: 'Champion', line: 'Every 10th wave.' },
  { name: 'Age boss', line: 'Ends each age.' },
];
