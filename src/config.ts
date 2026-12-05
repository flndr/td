// All tunable game data lives here: map, towers, enemies, perks, waves, meta upgrades.
// Distances are in tiles, times in seconds.

export const COLS = 10;
export const ROWS = 14;

// Lane the enemies follow, as tile coordinates (tile centres). Enters top-left, exits at the bottom.
export const WAYPOINTS = [
  [1, -1.3], [1, 2], [8, 2], [8, 5], [1, 5], [1, 8], [8, 8], [8, 11], [4, 11], [4, 14.3],
];

export const START_GOLD = 200;
export const START_LIVES = 20;
export const SELL_REFUND = 0.7;
export const COPY_COST_GROWTH = 1.12; // each extra tower of the same type costs 12% more
export const TIER_AT = [6, 15, 28, 45, 70, 100]; // total upgrade levels needed for Mk II, III, ...
export const TIER_NAMES = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
export const TIER_BONUS = 0.25; // +25% damage per Mk tier
export const WAVE_GAP = 7; // seconds between the last spawn of a wave and the next wave

export const TOWER_ORDER = ['pulse', 'nova', 'cryo', 'tesla', 'lance', 'venom', 'beacon', 'mint'];

// Each tower has three upgrade tracks. Track 0 is always the unlimited one.
export const TOWERS = {
  pulse: {
    name: 'Pulse', role: 'Rapid fire', color: '#29E0FF', cost: 50,
    blurb: 'Fast gun. Shreds single targets and crits often.',
    base: { dmg: 4, rate: 5, range: 2.4 },
    tracks: [
      { name: 'Damage', tip: '+22% damage', max: 999, cost: 30, growth: 1.3 },
      { name: 'Speed', tip: '+9% fire rate', max: 12, cost: 40, growth: 1.36 },
      { name: 'Crit', tip: '+5% crit chance', max: 15, cost: 50, growth: 1.4 },
    ],
  },
  nova: {
    name: 'Nova', role: 'Splash', color: '#5B8CFF', cost: 110,
    blurb: 'Lobs shells that blast everything in an area.',
    base: { dmg: 14, rate: 0.8, range: 3.0, radius: 0.95 },
    tracks: [
      { name: 'Damage', tip: '+22% damage', max: 999, cost: 60, growth: 1.3 },
      { name: 'Speed', tip: '+9% fire rate', max: 12, cost: 70, growth: 1.36 },
      { name: 'Blast', tip: '+7% blast radius', max: 10, cost: 80, growth: 1.42 },
    ],
  },
  cryo: {
    name: 'Cryo', role: 'Slow', color: '#A8E6FF', cost: 90,
    blurb: 'Pulses frost that slows and chips every enemy nearby.',
    base: { dmg: 3, rate: 0.85, range: 1.8, slow: 0.35, dur: 1.6 },
    tracks: [
      { name: 'Damage', tip: '+22% damage', max: 999, cost: 45, growth: 1.3 },
      { name: 'Speed', tip: '+9% pulse rate', max: 12, cost: 55, growth: 1.36 },
      { name: 'Chill', tip: '+4% slow', max: 10, cost: 70, growth: 1.42 },
    ],
  },
  tesla: {
    name: 'Tesla', role: 'Chain', color: '#B38CFF', cost: 160,
    blurb: 'Lightning jumps from enemy to enemy.',
    base: { dmg: 12, rate: 1.2, range: 2.3, chain: 3 },
    tracks: [
      { name: 'Damage', tip: '+22% damage', max: 999, cost: 85, growth: 1.3 },
      { name: 'Speed', tip: '+9% fire rate', max: 12, cost: 95, growth: 1.36 },
      { name: 'Chain', tip: '+1 jump', max: 12, cost: 110, growth: 1.4 },
    ],
  },
  lance: {
    name: 'Lance', role: 'Pierce', color: '#3DFFC8', cost: 220,
    blurb: 'Long-range beam that punches through the whole lane.',
    base: { dmg: 80, rate: 0.4, range: 5.0, width: 0.4 },
    tracks: [
      { name: 'Damage', tip: '+22% damage', max: 999, cost: 110, growth: 1.3 },
      { name: 'Speed', tip: '+9% fire rate', max: 12, cost: 130, growth: 1.36 },
      { name: 'Bore', tip: '+10% beam width', max: 8, cost: 140, growth: 1.42 },
    ],
  },
  venom: {
    name: 'Venom', role: 'Poison', color: '#9BFF3D', cost: 130,
    blurb: 'Leaves toxic pools that melt whatever walks through.',
    base: { dmg: 9, rate: 0.7, range: 2.6, radius: 0.8, dur: 3 },
    tracks: [
      { name: 'Toxin', tip: '+22% poison', max: 999, cost: 70, growth: 1.3 },
      { name: 'Speed', tip: '+9% fire rate', max: 12, cost: 80, growth: 1.36 },
      { name: 'Pool', tip: '+8% pool size', max: 10, cost: 90, growth: 1.42 },
    ],
  },
  beacon: {
    name: 'Beacon', role: 'Boost', color: '#E8F0FF', cost: 250,
    blurb: 'Makes every tower in range hit harder and faster.',
    base: { range: 1.8, buffDmg: 0.2, buffRate: 0.1 },
    tracks: [
      { name: 'Power', tip: '+6% damage boost', max: 999, cost: 120, growth: 1.34 },
      { name: 'Tempo', tip: '+3% speed boost', max: 12, cost: 140, growth: 1.4 },
      { name: 'Reach', tip: '+8% range', max: 8, cost: 150, growth: 1.42 },
    ],
  },
  mint: {
    name: 'Mint', role: 'Gold', color: '#FFD23F', cost: 180,
    blurb: 'Prints gold on a timer. Pays for everything else.',
    base: { income: 10, rate: 0.2, range: 0 },
    tracks: [
      { name: 'Yield', tip: '+20% gold', max: 999, cost: 110, growth: 1.34 },
      { name: 'Speed', tip: '+8% faster', max: 10, cost: 130, growth: 1.4 },
      { name: 'Bounty', tip: '+2% kill gold', max: 15, cost: 150, growth: 1.42 },
    ],
  },
};

// Enemies are warm-coloured; towers are cool. hp/gold are wave-1 values and scale with the wave.
export const ENEMIES = {
  mite:      { name: 'Mite',      hp: 10,  speed: 1.0,  r: 0.13,  gold: 1,   xp: 1,   color: '#FF7A1A', w: 1 },
  runner:    { name: 'Runner',    hp: 6,   speed: 1.9,  r: 0.12,  gold: 1,   xp: 1,   color: '#FFC233', w: 0.8 },
  swarmling: { name: 'Swarmling', hp: 3.2, speed: 1.25, r: 0.085, gold: 0.4, xp: 0.4, color: '#FF9A5C', w: 0.3 },
  brute:     { name: 'Brute',     hp: 60,  speed: 0.6,  r: 0.24,  gold: 6,   xp: 5,   color: '#FF4D4D', w: 5, armor: 1.2 },
  shield:    { name: 'Warden',    hp: 22,  speed: 0.9,  r: 0.18,  gold: 3.5, xp: 3,   color: '#FF8A3D', w: 2.5, shield: 0.8 },
  splitter:  { name: 'Splitter',  hp: 38,  speed: 0.8,  r: 0.22,  gold: 3,   xp: 3,   color: '#FF5E9E', w: 4, split: 4 },
  healer:    { name: 'Mender',    hp: 30,  speed: 0.85, r: 0.17,  gold: 5,   xp: 4,   color: '#FFE08A', w: 4, heal: 0.05 },
  boss:      { name: 'Titan',     hp: 700, speed: 0.42, r: 0.42,  gold: 120, xp: 50,  color: '#FF2E63', w: 0, armor: 1.5, lives: 10, boss: true },
};
export const UNLOCK_AT = { mite: 1, runner: 3, swarmling: 5, brute: 7, shield: 11, splitter: 14, healer: 17 };

export function hpScale(w) { return Math.pow(1.1, w - 1) * (1 + 0.04 * (w - 1)); }
export function goldScale(w) { return Math.pow(1.045, w - 1); }
export function xpNeed(level) { return Math.round(10 + 6 * level + 0.6 * level * level); }

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MAX_PER_WAVE = 170;

// Deterministic wave recipe so the "next wave" preview always matches what arrives.
export function makeWave(w) {
  const rnd = mulberry32(w * 7919 + 13);
  const open = Object.keys(UNLOCK_AT).filter((k) => UNLOCK_AT[k] <= w);
  const boss = w % 10 === 0;
  let budget = 9 + 2.6 * w + 0.02 * w * w;
  const parts = {}; // type -> share of budget
  let theme = 'mixed';
  if (boss) {
    theme = 'boss';
    const pick = open[Math.floor(rnd() * open.length)];
    parts.mite = 0.3; parts[pick] = (parts[pick] || 0) + 0.3;
    budget *= 0.6;
  } else if (w <= 2) {
    parts.mite = 1;
  } else if (w % 5 === 0 && open.includes('swarmling')) {
    theme = 'horde'; parts.swarmling = 0.85; parts.mite = 0.15;
  } else {
    const roll = rnd();
    if (roll < 0.2 && open.includes('runner')) { theme = 'rush'; parts.runner = 0.7; parts.mite = 0.3; }
    else if (roll < 0.4 && open.includes('brute')) {
      theme = 'heavy'; parts.brute = 0.45; parts.mite = 0.3;
      if (open.includes('shield')) parts.shield = 0.25; else parts.mite += 0.25;
    } else {
      const extra = open.filter((k) => k !== 'mite');
      parts.mite = 0.5;
      const a = extra[Math.floor(rnd() * extra.length)];
      const b = extra[Math.floor(rnd() * extra.length)];
      parts[a] = (parts[a] || 0) + 0.3;
      parts[b] = (parts[b] || 0) + 0.2;
    }
  }
  let groups = [];
  let total = 0;
  for (const type in parts) {
    const count = Math.max(1, Math.round((budget * parts[type]) / ENEMIES[type].w));
    groups.push({ type, count });
    total += count;
  }
  // Past the on-screen cap, extra difficulty turns into tougher enemies instead of more of them.
  let hpMul = 1;
  if (total > MAX_PER_WAVE) {
    const k = MAX_PER_WAVE / total;
    hpMul = 1 / k;
    groups = groups.map((g) => ({ type: g.type, count: Math.max(1, Math.round(g.count * k)) }));
  }
  const dur = Math.min(15, 8 + w * 0.12);
  const spawns = [];
  for (const g of groups) {
    const burst = g.type === 'swarmling' ? 5 : g.type === 'mite' && g.count > 40 ? 2 : 1;
    const steps = Math.ceil(g.count / burst);
    const phase = rnd() * (dur / steps);
    let left = g.count;
    for (let i = 0; i < steps; i++) {
      const t = phase + (i * dur) / steps;
      for (let j = 0; j < burst && left > 0; j++, left--) spawns.push({ t: t + j * 0.04, type: g.type });
    }
  }
  if (boss) {
    const n = 1 + Math.floor(w / 40);
    for (let i = 0; i < n; i++) spawns.push({ t: dur * 0.35 + i * 2.5, type: 'boss' });
    groups.unshift({ type: 'boss', count: n });
  }
  spawns.sort((a, b) => a.t - b.t);
  let gold = 0;
  for (const s of spawns) gold += ENEMIES[s.type].gold;
  gold *= goldScale(w);
  return { w, theme, boss, groups, spawns, dur, hpMul, gold };
}

// ---- Perks: picked one of three at each level-up; all stack without limit unless max is set. ----
export function baseMods() {
  const t = {};
  for (const k of TOWER_ORDER) t[k] = { dmg: 1 };
  t.pulse.multi = 0; t.nova.radius = 1; t.tesla.chain = 0; t.lance.width = 1;
  t.cryo.slow = 0; t.cryo.freeze = 0; t.venom.spread = 0; t.beacon.power = 1; t.mint.income = 1;
  return {
    dmg: 1, rate: 1, range: 1, gold: 1, xp: 1, crit: 0, critMul: 2.5, cost: 1,
    execute: 0, boom: 0, echo: 0, interest: 0, lives: 0, t,
  };
}

export const PERKS = [
  { id: 'dmg', name: 'Hollow Points', desc: 'All towers +15% damage', rarity: 0, apply: (m, n) => { m.dmg *= Math.pow(1.15, n); } },
  { id: 'rate', name: 'Overclock', desc: 'All towers +10% fire rate', rarity: 0, apply: (m, n) => { m.rate *= Math.pow(1.1, n); } },
  { id: 'range', name: 'Long Sight', desc: 'All towers +6% range', rarity: 0, max: 8, apply: (m, n) => { m.range *= Math.pow(1.06, n); } },
  { id: 'gold', name: 'Bounty', desc: '+15% gold from kills', rarity: 0, apply: (m, n) => { m.gold *= Math.pow(1.15, n); } },
  { id: 'xp', name: 'Scholar', desc: '+15% XP', rarity: 0, max: 10, apply: (m, n) => { m.xp *= Math.pow(1.15, n); } },
  { id: 'crit', name: 'Sharp Eyes', desc: 'All towers +5% crit chance', rarity: 0, max: 12, apply: (m, n) => { m.crit += 0.05 * n; } },
  { id: 'critmul', name: 'Lethality', desc: 'Crits deal +50% more', rarity: 0, apply: (m, n) => { m.critMul += 0.5 * n; } },
  { id: 'pulse', name: 'Twin-Link', desc: 'Pulse hits +1 extra target, +15% damage', rarity: 1, needs: 'pulse', apply: (m, n) => { m.t.pulse.multi += n; m.t.pulse.dmg *= Math.pow(1.15, n); } },
  { id: 'nova', name: 'Cluster Shells', desc: 'Nova +25% damage, +10% blast radius', rarity: 1, needs: 'nova', apply: (m, n) => { m.t.nova.dmg *= Math.pow(1.25, n); m.t.nova.radius *= Math.pow(1.1, Math.min(n, 6)); } },
  { id: 'cryo', name: 'Deep Freeze', desc: 'Cryo +40% damage, 6% chance to freeze solid', rarity: 1, needs: 'cryo', apply: (m, n) => { m.t.cryo.dmg *= Math.pow(1.4, n); m.t.cryo.freeze = Math.min(0.5, 0.06 * n); } },
  { id: 'tesla', name: 'Arc Storm', desc: 'Tesla +2 jumps, +15% damage', rarity: 1, needs: 'tesla', apply: (m, n) => { m.t.tesla.chain += 2 * n; m.t.tesla.dmg *= Math.pow(1.15, n); } },
  { id: 'lance', name: 'Railgun', desc: 'Lance +35% damage, wider beam', rarity: 1, needs: 'lance', apply: (m, n) => { m.t.lance.dmg *= Math.pow(1.35, n); m.t.lance.width *= Math.pow(1.12, Math.min(n, 6)); } },
  { id: 'venom', name: 'Contagion', desc: 'Venom +30% poison; poisoned kills spread it', rarity: 1, needs: 'venom', apply: (m, n) => { m.t.venom.dmg *= Math.pow(1.3, n); m.t.venom.spread = n; } },
  { id: 'beacon', name: 'Resonance', desc: 'Beacon boosts are 25% stronger', rarity: 1, needs: 'beacon', apply: (m, n) => { m.t.beacon.power *= Math.pow(1.25, n); } },
  { id: 'mint', name: 'Compound', desc: 'Mints print +35% gold', rarity: 1, needs: 'mint', apply: (m, n) => { m.t.mint.income *= Math.pow(1.35, n); } },
  { id: 'boom', name: 'Chain Reaction', desc: 'Dying enemies explode for 20% of their health', rarity: 2, apply: (m, n) => { m.boom = 0.2 * n; } },
  { id: 'execute', name: 'Culling', desc: 'Enemies below 6% health die instantly', rarity: 2, max: 5, apply: (m, n) => { m.execute = 0.06 * n; } },
  { id: 'echo', name: 'Echo', desc: '12% chance every shot fires twice', rarity: 2, max: 8, apply: (m, n) => { m.echo = 0.12 * n; } },
  { id: 'interest', name: 'Interest', desc: 'Earn 3% of your gold each wave', rarity: 2, max: 5, apply: (m, n) => { m.interest = 0.03 * n; } },
  { id: 'cost', name: 'Fire Sale', desc: 'Everything costs 7% less', rarity: 2, max: 8, apply: (m, n) => { m.cost *= Math.pow(0.93, n); } },
  { id: 'lives', name: 'Reinforce', desc: '+5 lives right now', rarity: 1, instant: 'lives', apply: () => {} },
];
export const RARITY = [
  { name: 'Common', color: '#29E0FF', weight: 10 },
  { name: 'Rare', color: '#B38CFF', weight: 6 },
  { name: 'Epic', color: '#FFD23F', weight: 2.5 },
];

// ---- Permanent upgrades bought with shards between runs. ----
export const META = [
  { id: 'dmg', name: 'Overdrive', desc: '+8% tower damage', max: 30 },
  { id: 'gold', name: 'Salvage', desc: '+6% gold from kills', max: 20 },
  { id: 'start', name: 'Head Start', desc: '+60 starting gold', max: 20 },
  { id: 'xp', name: 'Fast Learner', desc: '+8% XP', max: 15 },
  { id: 'lives', name: 'Hull Plating', desc: '+2 lives', max: 10 },
  { id: 'crit', name: 'Precision', desc: '+2% crit chance', max: 10 },
];
export function metaCost(n) { return Math.round(4 * Math.pow(1.32, n)); }
export function shardsFor(wave) { return Math.floor(Math.pow(Math.max(0, wave - 1), 1.6) / 5); }
export function applyMeta(m, meta) {
  m.dmg *= 1 + 0.08 * (meta.dmg || 0);
  m.gold *= 1 + 0.06 * (meta.gold || 0);
  m.xp *= 1 + 0.08 * (meta.xp || 0);
  m.crit += 0.02 * (meta.crit || 0);
  return m;
}

export function fmt(n) {
  n = Math.floor(n);
  if (n < 10000) return n.toLocaleString('en-US');
  const units = ['K', 'M', 'B', 'T', 'Qa', 'Qi'];
  let u = -1;
  let v = n;
  while (v >= 1000 && u < units.length - 1) { v /= 1000; u++; }
  return (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + units[u];
}
