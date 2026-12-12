// The campaign wave generator (WAVES; ported from the design prototype next/waves/gen.ts, not redesigned).
// Steps per wave (the specification, section 11): the budget; unlocked archetypes and modifiers; the formation
// (scripted: debuts, first combinations, modifier and tier debuts, bosses; otherwise a seeded pick); the budget
// spread over its parts and tiers; compatibility; the schedule; the limits (fewer and tougher over the body cap,
// stretched or thinned over the alive peak). Deterministic: every wave depends on the seed and on the waves before
// it only (a formation never repeats its predecessor), and the campaign is cached.
import {
  ACCELERATED_MAX_DURABILITY, ARCHETYPES, ARCHETYPE_IDS, BOSSES, BOSS_AT, BOSS_GOLD, BUDGET, CHAMPIONS, ELITE_FOLD, ENDLESS,
  ENDLESS_BOSSES, FIRST_SEEN, FORMATIONS, FORMATION_IDS, GRUNT_TILES, HIVE_LAY, HOME, LIMITS, MAX_BODIES, MODIFIERS, MODIFIER_DEBUT_SHARE,
  MODIFIER_IDS, OFFSPRING, PHASES, REINFORCED_HP, SCRIPT, SHIFT, SPEED_EXP, SPEED_SCALE, SWARM_PACK, TIERS, TIER_SHARES, VOLATILE_SPARKS,
  WAVE_MULT, WILDCARD_EXCLUDE, type Knots, type WaveFormation,
} from '../../data/waves';
import type { WaveLine } from '../contract';
import { MODIFIERS as MOD_DATA } from '../../data/enemies';
import { WAVE_DUR, waveBudget, waveGold, waveHp, waveXp } from '../rules';
import type {
  ArchetypeId, BossId, FormationId, KeyDefence, ModifierId, TierId, WaveBoss, WaveGroup, WaveGuard, WaveKind, WaveMark, WaveSpawn, WaveSpec,
} from './spec';

/* ---------------- curves ---------------- */

export function knot(k: Knots, x: number): number {
  if (x <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (x <= k[i][0]) { const a = k[i - 1], b = k[i]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); }
  return k[k.length - 1][1];
}
export function budget(w: number): number {
  if (w <= BUDGET.todayUntil) return waveBudget(w);
  if (w <= 100) return knot(BUDGET.knots, w);
  return knot(BUDGET.knots, 100) * Math.pow(BUDGET.endless, w - 100);
}
export const shift = (w: number) => knot(SHIFT, w);
export const gruntHp = (w: number) => (shift(w) * ELITE_FOLD * waveHp(w)) / budget(w);
export const speedScale = (w: number) => knot(SPEED_SCALE, w);
export const maxBodies = (w: number) => Math.round(knot(MAX_BODIES, w));
export const waveDuration = (w: number) => Math.min(WAVE_DUR.max, WAVE_DUR.base + w * WAVE_DUR.perWave);
export const phaseOf = (w: number) => PHASES.find((p) => w >= p.from && w <= p.to)!.name;

/* ---------------- threat ---------------- */

export const offspringThreat = (a: ArchetypeId) => {
  const o = ARCHETYPES[a].offspring;
  if (!o) return 0;
  const y = OFFSPRING[o.id];
  return o.max * y.hp * Math.pow(y.speed, SPEED_EXP);
};
const sparkThreat = () => VOLATILE_SPARKS * OFFSPRING.spark.hp * Math.pow(OFFSPRING.spark.speed, SPEED_EXP);
/** Threat of one enemy: the body part times its modifiers (and x1.5 a Champion), plus its offspring and Sparks. */
export function unitThreat(a: ArchetypeId, mods: readonly ModifierId[], tier: TierId): number {
  const off = offspringThreat(a);
  let body = ARCHETYPES[a].threat - off;
  let add = 0;
  for (const m of mods) { body *= MODIFIERS[m].threatMult; add += MODIFIERS[m].add; if (m === 'volatile') add += sparkThreat(); }
  body *= TIERS[tier].threatMult;
  return body + off + add;
}
/** The compatibility rules: no modifier where `notOn` forbids it, one mobility modifier at most, Accelerated with
 *  at most one durability modifier, no doubles. */
export function modsValid(a: ArchetypeId, mods: readonly ModifierId[]): boolean {
  if (new Set(mods).size !== mods.length) return false;
  for (const m of mods) if (MODIFIERS[m].notOn.includes(a)) return false;
  // the modifiers' own rules (src/rpg/data/enemies/modifiers.ts: notWith, withMost), the one source the fight uses too
  for (const m of mods) {
    const d = MOD_DATA[m];
    if (d.notWith?.some((o) => mods.includes(o))) return false;
    if (d.withMost && mods.filter((o) => o !== m && MOD_DATA[o].group === d.withMost!.group).length > d.withMost.most) return false;
  }
  if (mods.filter((m) => MODIFIERS[m].group === 'mobility').length > 1) return false;
  if (mods.includes('accelerated') && mods.filter((m) => MODIFIERS[m].group === 'durability').length > ACCELERATED_MAX_DURABILITY) return false;
  return true;
}
export const offspringOf = (a: ArchetypeId, mods: readonly ModifierId[]) => (ARCHETYPES[a].offspring?.max ?? 0) + (mods.includes('volatile') ? VOLATILE_SPARKS : 0);

/* ---------------- random ---------------- */

function rngFor(seed: number, w: number, salt = 0): () => number {
  let s = (seed ^ Math.imul(w + 1, 0x9e3779b1) ^ Math.imul(salt + 7, 0x85ebca6b)) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function pickW<T>(r: () => number, items: readonly T[], wt: (x: T) => number): T | undefined {
  const tot = items.reduce((s, x) => s + wt(x), 0);
  if (tot <= 0) return undefined;
  let u = r() * tot;
  for (const x of items) { u -= wt(x); if (u <= 0) return x; }
  return items[items.length - 1];
}

/* ---------------- the schedule of newcomers ---------------- */

/** May the generator combine it freely (its debut and its first combination are behind it)? */
export const usable = (a: ArchetypeId, w: number) => w >= FIRST_SEEN[a] + 2;
export const modifierUnlocked = (m: ModifierId, w: number) => w > MODIFIERS[m].debut;

export function bossAt(w: number): { id: BossId; rank: number } | null {
  if (w % 10 !== 0) return null;
  if (w <= 100) {
    for (const id of Object.keys(BOSSES) as BossId[]) if (BOSSES[id].waves[w] !== undefined) return { id, rank: 1 };
    return null;
  }
  const i = w / 10 - 11;
  return { id: ENDLESS_BOSSES[i % ENDLESS_BOSSES.length], rank: 2 + Math.floor(i / ENDLESS_BOSSES.length) };
}

/* ---------------- one wave ---------------- */

interface Group { archetype: ArchetypeId; count: number; tier: TierId; modifiers: ModifierId[]; unit: number; part: number; hp: number }
const GUARD = 99;
const sortMods = (m: ModifierId[]) => m.sort((a, b) => MODIFIER_IDS.indexOf(a) - MODIFIER_IDS.indexOf(b));

export interface GenState { prev: FormationId | null; prev2: FormationId | null }

export function makeWaveSpec(w: number, seed: number, st: GenState): WaveSpec {
  const r = rngFor(seed, w);
  const boss = bossAt(w);
  const bossDef = boss ? BOSSES[boss.id] : null;
  let B = budget(w);
  let kind: WaveKind = 'normal';
  let formation: FormationId;
  let parts: { archetype: ArchetypeId | '*'; share: number }[] = [];
  let onlyMod: ModifierId | null = null;
  let tierDebut: TierId | null = null;
  let newRule = '';
  const debutA = ARCHETYPE_IDS.find((a) => a !== 'grunt' && FIRST_SEEN[a] === w);
  const combineA = ARCHETYPE_IDS.find((a) => a !== 'grunt' && FIRST_SEEN[a] + 1 === w);
  const debutM = MODIFIER_IDS.find((m) => MODIFIERS[m].debut === w);
  const script = SCRIPT[w];
  const pick = <T,>(v: Readonly<Record<number, T>> | T): T => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<number, T>)[w] : (v as T));

  if (boss && bossDef) {
    kind = 'boss';
    formation = w <= 100 ? (pick(bossDef.escort) as FormationId) : typeof bossDef.escort === 'string' ? bossDef.escort : 'invasion';
  } else if (debutA) {
    kind = 'debut'; formation = HOME[debutA]; parts = [{ archetype: debutA, share: 1 }]; B *= WAVE_MULT.debut; newRule = ARCHETYPES[debutA].rule;
  } else if (debutM) {
    kind = 'modifier'; formation = 'assault'; onlyMod = debutM; B *= WAVE_MULT.modifierDebut; newRule = `${MODIFIERS[debutM].name}: ${MODIFIERS[debutM].effect}`;
  } else if (combineA && !script) {
    kind = 'combine'; formation = 'column'; parts = [{ archetype: 'grunt', share: 0.5 }, { archetype: combineA, share: 0.5 }];
  } else if (script) {
    formation = script.formation;
    if (script.with) {
      const each = script.with.length === 1 ? 0.5 : 0.3;
      parts = [{ archetype: 'grunt', share: 1 - each * script.with.length }, ...script.with.map((a) => ({ archetype: a, share: each }))];
    }
    if (script.tierDebut) { tierDebut = script.tierDebut; kind = 'tier'; newRule = `${TIERS[script.tierDebut].name}: ${TIERS[script.tierDebut].rule}`; }
  } else {
    const elig = FORMATION_IDS.map((id) => FORMATIONS[id]).filter((f) => f.from <= w && f.id !== st.prev && f.id !== st.prev2 && f.parts.every((p) => p.archetype === '*' || usable(p.archetype, w)));
    formation = pickW(r, elig, (f) => knot(f.weight, w) * (w - f.from < 8 ? 1.6 : 1))!.id;
  }
  if (w % 10 === 1 && w > 1) { B *= WAVE_MULT.afterBoss; if (kind === 'normal') kind = 'breather'; }
  const F: WaveFormation = FORMATIONS[formation];

  // the boss
  let bossThreat = 0;
  let bossHp = 0;
  let bossMods: ModifierId[] = [];
  if (boss && bossDef) {
    const share = w <= 100 ? bossDef.waves[w] : ENDLESS.bossShare;
    const escShare = w <= 100 ? (pick(bossDef.escortShare) as number) : ENDLESS.escortShare;
    bossThreat = share * budget(w);
    B = budget(w) * escShare;
    bossMods = w <= 100 && bossDef.modifiers ? [...(bossDef.modifiers[w] ?? [])] : [];
    let modMult = 1;
    for (const m of bossMods) modMult *= MODIFIERS[m].threatMult;
    const champ = bossMods.length >= 3 ? TIERS.champion.hpMult : 1;
    const guardThreat = bossDef.guard ? bossDef.guard.share * budget(w) : 0;
    const youngThreat = (bossDef.maxOffspring ?? 0) * OFFSPRING.hatchling.hp * Math.pow(OFFSPRING.hatchling.speed, SPEED_EXP);
    const hpMult = bossMods.includes('reinforced') ? REINFORCED_HP : 1;
    bossHp = ((bossThreat - guardThreat - youngThreat) / (bossDef.defence * (modMult / hpMult) * champ)) * gruntHp(w) * champ;
  }
  B /= F.synergy;

  // parts: fill wildcards
  if (!parts.length) {
    parts = F.parts.map((p) => ({ ...p }));
    if (formation === 'column' && w >= 51 && !boss) parts = [{ archetype: 'grunt', share: 0.5 }, { archetype: '*', share: 0.25 }, { archetype: '*', share: 0.25 }];
    const taken = new Set(parts.filter((p) => p.archetype !== '*').map((p) => p.archetype as ArchetypeId));
    const pool = ARCHETYPE_IDS.filter((a) => a !== 'grunt' && !WILDCARD_EXCLUDE.includes(a) && usable(a, w));
    for (const p of parts) if (p.archetype === '*') {
      const spawnerTaken = [...taken].some((a) => ARCHETYPES[a].family === 'spawner');
      const supportTaken = [...taken].some((a) => ARCHETYPES[a].family === 'support');
      const cand = pool.filter((a) => !taken.has(a) && !(spawnerTaken && ARCHETYPES[a].family === 'spawner') && !(supportTaken && ARCHETYPES[a].family === 'support'));
      const a = pickW(r, cand, (x) => 1 + (w - FIRST_SEEN[x] < 12 ? 1 : 0)) ?? 'grunt';
      p.archetype = a; taken.add(a);
    }
  }
  const fixedParts = parts as { archetype: ArchetypeId; share: number }[];

  // tiers and the modifier palette
  const row = TIER_SHARES.find((x) => w >= x.from && w <= x.to)!;
  let fe = row.enhanced, fl = row.elite;
  let nChamp = row.champions ? Math.min(CHAMPIONS.max, 1 + Math.floor((w - CHAMPIONS.from) / CHAMPIONS.every)) : 0;
  if (kind === 'debut' || (boss && w <= 10)) { fe = 0; fl = 0; nChamp = 0; }
  if (F.eliteBoost) { fl = Math.min(0.5, fl * F.eliteBoost); fe = 1 - fl; }
  const allowed = F.modifiers === 'any' ? MODIFIER_IDS : F.modifiers;
  const unlocked = MODIFIER_IDS.filter((m) => modifierUnlocked(m, w) && allowed.includes(m));
  let palette: ModifierId[] = [];
  if (onlyMod) { palette = [onlyMod]; fe = MODIFIER_DEBUT_SHARE; fl = 0; nChamp = 0; }
  else if (row.kinds > 0 && unlocked.length) {
    const pool = [...unlocked];
    for (let i = 0; i < Math.min(row.kinds, unlocked.length); i++) {
      const m = pickW(r, pool, (x) => (w - MODIFIERS[x].debut <= 6 ? 3 : 1))!;
      palette.push(m); pool.splice(pool.indexOf(m), 1);
    }
  }
  if (tierDebut === 'elite') { fl = 0.25; fe = 0.1; }
  if (tierDebut === 'champion') nChamp = CHAMPIONS.debut;

  // allocate
  const groups: Group[] = [];
  const bigPart = fixedParts.map((_, i) => i).filter((i) => fixedParts[i].archetype !== 'swarm').sort((a, b) => ARCHETYPES[fixedParts[b].archetype].threat - ARCHETYPES[fixedParts[a].archetype].threat)[0];
  const pickMods = (a: ArchetypeId, n: number, salt: number): ModifierId[] | null => {
    const rr = rngFor(seed, w, salt);
    const cand = palette.filter((m) => !MODIFIERS[m].notOn.includes(a));
    for (let tries = 0; tries < 20; tries++) {
      const pool = [...cand];
      const out: ModifierId[] = [];
      while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rr() * pool.length), 1)[0]);
      if (out.length === n && modsValid(a, out)) return sortMods(out);
    }
    return null;
  };
  fixedParts.forEach((p, pi) => {
    const a = p.archetype;
    let P = p.share * B;
    const t0 = ARCHETYPES[a].threat;
    const isSwarm = a === 'swarm';
    const enMods = palette.length ? pickMods(a, 1, 100 + pi) : null;
    const elMods = !isSwarm && fl > 0 ? pickMods(a, 2, 200 + pi) : null;
    const chMods = !isSwarm && pi === bigPart && nChamp > 0 ? pickMods(a, 3, 300 + pi) : null;
    const te = enMods ? unitThreat(a, enMods, 'enhanced') : t0;
    const tl = elMods ? unitThreat(a, elMods, 'elite') : t0;
    const tc = chMods ? unitThreat(a, chMods, 'champion') : t0;
    let nc = chMods ? nChamp : 0;
    while (nc > 0 && nc * tc > P * 0.5) nc--;
    P -= nc * tc;
    const shEn = enMods ? fe : 0, shEl = elMods ? fl : 0;
    const est = P / (t0 * (1 - shEn - shEl) + te * shEn + tl * shEl);
    const nl = Math.round(shEl * est);
    let ne = Math.round(shEn * est);
    if (onlyMod && enMods) ne = Math.max(1, ne);
    const rest = P - nl * tl - ne * te;
    let nn = Math.max(0, Math.floor(rest / t0 + 0.5));
    if (F.eliteBoost && enMods) { ne += Math.max(0, Math.floor(rest / te + 0.5)); nn = 0; }
    if (nn + ne + nl + nc === 0) nn = 1;
    const push = (count: number, tier: TierId, mods: ModifierId[] | null, unit: number) => { if (count > 0) groups.push({ archetype: a, count, tier, modifiers: mods ?? [], unit, part: pi, hp: 0 }); };
    push(nc, 'champion', chMods, tc);
    push(nl, 'elite', elMods, tl);
    push(ne, 'enhanced', enMods, te);
    push(nn, 'normal', null, t0);
  });
  // the Overlord's guard: elites with two modifiers that fit them
  if (boss && bossDef?.guard) {
    const rr = rngFor(seed, w, 900);
    for (const a of ['guardian', 'medic'] as const) {
      const cand = MODIFIER_IDS.filter((m) => modifierUnlocked(m, w) && !MODIFIERS[m].notOn.includes(a));
      let mods: ModifierId[] = [];
      for (let t = 0; t < 40 && mods.length < 2; t++) { const m = [cand[Math.floor(rr() * cand.length)], cand[Math.floor(rr() * cand.length)]]; if (modsValid(a, m)) mods = sortMods(m); }
      const tier: TierId = mods.length === 2 ? 'elite' : 'normal';
      groups.push({ archetype: a, count: bossDef.guard[a], tier, modifiers: mods, unit: unitThreat(a, mods, tier), part: GUARD, hp: 0 });
    }
  }

  // the body cap: fewer and tougher, threat kept
  const bossBodies = boss ? 1 + (bossDef?.maxOffspring ?? 0) : 0;
  const worstOf = () => groups.reduce((s, g) => s + g.count * (1 + offspringOf(g.archetype, g.modifiers)), 0) + bossBodies;
  const threatOf = () => groups.filter((g) => g.part !== GUARD).reduce((s, g) => s + g.count * g.unit, 0);
  const cap = maxBodies(w);
  let packScale = 1;
  const thBefore = threatOf();
  if (worstOf() > cap) {
    const k = (cap - bossBodies) / (worstOf() - bossBodies);
    for (const g of groups) if (g.part !== GUARD) g.count = Math.max(1, Math.floor(g.count * k));
    packScale = thBefore / threatOf();
  }

  // the schedule
  const seqByPart: number[][] = fixedParts.map((_, pi) => {
    const gi = groups.map((_, i) => i).filter((i) => groups[i].part === pi);
    const left = gi.map((i) => groups[i].count);
    const tot = left.reduce((s, x) => s + x, 0);
    const acc = gi.map(() => 0);
    const items: number[] = [];
    for (let k = 0; k < tot; k++) {
      let best = -1, bv = -Infinity;
      gi.forEach((_, j) => { if (left[j] <= 0) return; acc[j] += left[j]; if (acc[j] > bv) { bv = acc[j]; best = j; } });
      acc[best] -= tot; left[best]--; items.push(gi[best]);
    }
    return items;
  });
  const merge = (lists: number[][]): number[] => {
    if (F.order === 'lead' || F.order === 'mixed') return lists.flat();
    const L = lists.map((s) => s.length), tot = L.reduce((s, x) => s + x, 0), idx = L.map(() => 0), acc = L.map(() => 0);
    const out: number[] = [];
    for (let k = 0; k < tot; k++) {
      let best = -1, bv = -Infinity;
      L.forEach((n, j) => { if (idx[j] >= n) return; acc[j] += n; if (acc[j] > bv) { bv = acc[j]; best = j; } });
      acc[best] -= tot; out.push(lists[best][idx[best]++]);
    }
    return out;
  };
  let seq = merge(seqByPart);
  const target = F.length * waveDuration(w);
  let bodies: WaveSpawn[] = [];
  let interval = F.interval, pause = F.pause;
  const plan = (stretch: number) => {
    const packs: number[][] = [];
    let cur: number[] = [], wt = 0;
    for (const i of seq) { cur.push(i); wt += groups[i].archetype === 'swarm' ? 1 / SWARM_PACK : 1; if (wt >= F.groupSize - 1e-9) { packs.push(cur); cur = []; wt = 0; } }
    if (cur.length) packs.push(cur);
    const intra = packs.reduce((s, p) => s + p.length - 1, 0);
    const T = target * stretch;
    let gapExtra = 0;
    if (F.gapBefore) for (const [a, g] of Object.entries(F.gapBefore)) if (seq.some((i) => groups[i].archetype === a)) gapExtra += g as number;
    interval = F.interval;
    if (intra * interval + (packs.length - 1) * LIMITS.minPause + gapExtra > T) interval = Math.max(1 / LIMITS.spawnsPerSecond, (T - (packs.length - 1) * LIMITS.minPause - gapExtra) / Math.max(1, intra));
    pause = packs.length > 1 ? Math.max(LIMITS.minPause, (T - intra * interval - gapExtra) / (packs.length - 1)) : 0;
    bodies = [];
    let t = 0;
    let last: ArchetypeId | null = null;
    packs.forEach((p, k) => {
      if (k > 0) t += pause;
      p.forEach((i, j) => {
        const a = groups[i].archetype;
        const gap = F.gapBefore?.[a];
        if (gap && last && last !== a && !(last in F.gapBefore!)) t += gap;
        if (j > 0) t += interval;
        bodies.push({ group: i, t: Math.round(t * 1000) / 1000 });
        last = a;
      });
    });
  };

  // the worst-case alive peak: nothing dies before it leaves, and every living parent could die this instant
  const lane = LANE_TILES;
  const v0 = GRUNT_TILES * speedScale(w);
  let bossT = 0;
  const peakOf = (): { peak: number; dur: number } => {
    const dur = bodies.length ? bodies[bodies.length - 1].t : 0;
    bossT = Math.round(dur * BOSS_AT * 1000) / 1000;
    type Ev = { t0: number; t1: number; off: number; lay?: { every: number; per: number; max: number; v: number; vy: number } };
    const ev: Ev[] = [];
    for (const b of bodies) {
      const g = groups[b.group];
      const A = ARCHETYPES[g.archetype];
      const v = v0 * A.speed * (g.modifiers.includes('accelerated') ? 1.3 : 1);
      const o = A.offspring;
      const onDeath = (o && o.when === 'death' ? o.max : 0) + (g.modifiers.includes('volatile') ? VOLATILE_SPARKS : 0);
      ev.push({ t0: b.t, t1: b.t + lane / v, off: onDeath, lay: o && o.when === 'laid' ? { every: o.every!, per: o.per!, max: o.max, v, vy: v0 * OFFSPRING[o.id].speed } : undefined });
    }
    if (boss && bossDef) {
      const v = v0 * bossDef.speed;
      ev.push({ t0: bossT, t1: bossT + lane / v, off: 0, lay: bossDef.maxOffspring ? { every: HIVE_LAY.every, per: HIVE_LAY.per, max: bossDef.maxOffspring, v, vy: v0 * OFFSPRING.hatchling.speed } : undefined });
      for (const g of groups) if (g.part === GUARD) for (let n = 0; n < g.count; n++) ev.push({ t0: bossT, t1: bossT + lane / v, off: 0 });
    }
    const young: { t0: number; t1: number }[] = [];
    for (const e of ev) if (e.lay) {
      let made = 0;
      for (let t = e.t0 + e.lay.every; t < e.t1 && made < e.lay.max; t += e.lay.every) {
        const pos = (t - e.t0) * e.lay.v;
        const n = Math.min(e.lay.per, e.lay.max - made);
        made += n;
        for (let j = 0; j < n; j++) young.push({ t0: t, t1: t + Math.max(0, lane - pos) / e.lay.vy });
      }
    }
    let peak = 0;
    const end = Math.max(1, ...ev.map((e) => e.t1));
    for (let t = 0; t <= end; t += 0.5) {
      let n = 0;
      for (const e of ev) if (t >= e.t0 && t < e.t1) n += 1 + e.off;
      for (const y of young) if (t >= y.t0 && t < y.t1) n++;
      if (n > peak) peak = n;
    }
    return { peak, dur };
  };
  plan(1);
  let pk = peakOf();
  for (let s = 1.1; s <= LIMITS.maxStretch + 1e-9 && pk.peak > LIMITS.peak; s += 0.1) { plan(s); pk = peakOf(); }
  for (let tries = 0; tries < 12 && pk.peak > LIMITS.peak; tries++) {
    const thB = threatOf();
    for (const g of groups) if (g.part !== GUARD) g.count = Math.max(1, Math.floor(g.count * 0.9));
    packScale *= thB / threatOf();
    const used = groups.map(() => 0);
    seq = merge(seqByPart).filter((i) => used[i]++ < groups[i].count);
    plan(LIMITS.maxStretch); pk = peakOf();
  }

  // health, gold and experience
  const hG = gruntHp(w);
  for (const g of groups) {
    let hp = ARCHETYPES[g.archetype].hp * hG * (g.part === GUARD ? 1 : packScale);
    if (g.modifiers.includes('reinforced')) hp *= REINFORCED_HP;
    hp *= TIERS[g.tier].hpMult;
    g.hp = Math.round(hp);
  }
  const goldAll = waveGold(w), xpAll = waveXp(w);
  const bossPays = boss ? BOSS_GOLD : 0;
  const thEnemies = groups.filter((g) => g.part !== GUARD).reduce((s, g) => s + g.count * g.unit * packScale, 0);
  const unitGold = (u: number) => (goldAll * (1 - bossPays) * u * packScale) / Math.max(1e-9, thEnemies);
  const unitXp = (u: number) => (xpAll * (1 - bossPays) * u * packScale) / Math.max(1e-9, thEnemies);
  const out: WaveGroup[] = groups.filter((g) => g.part !== GUARD).map((g) => ({
    archetype: g.archetype, count: g.count, tier: g.tier, modifiers: g.modifiers, hp: g.hp,
    threat: Math.round(g.unit * packScale * 100) / 100, gold: unitGold(g.unit), xp: unitXp(g.unit), offspring: offspringOf(g.archetype, g.modifiers),
  }));
  // spawn indices point into `out` (the guard is not in it: it spawns with the boss)
  const remap = new Map<number, number>();
  groups.forEach((g, i) => { if (g.part !== GUARD) remap.set(i, remap.size); });
  const spawns: WaveSpawn[] = bodies.map((b) => ({ group: remap.get(b.group)!, t: b.t }));
  let bossOut: WaveBoss | null = null;
  if (boss && bossDef) {
    const guards: WaveGuard[] = groups.filter((g) => g.part === GUARD).map((g) => ({ archetype: g.archetype, count: g.count, tier: g.tier, modifiers: g.modifiers, hp: g.hp }));
    const tier: WaveBoss['tier'] = bossMods.length >= 3 ? 'champion' : bossMods.length === 2 ? 'elite' : bossMods.length === 1 ? 'enhanced' : 'boss';
    bossOut = { id: boss.id, rank: boss.rank, hp: Math.round(bossHp), tier, modifiers: bossMods, guards, maxOffspring: bossDef.maxOffspring ?? 0, at: bossT, gold: goldAll * bossPays, xp: xpAll * bossPays };
  }
  const total = out.reduce((s, g) => s + g.count, 0) + (bossOut ? 1 + bossOut.guards.reduce((s, g) => s + g.count, 0) : 0);
  const threat = threatOf() * packScale * F.synergy + bossThreat;
  const spec: WaveSpec = {
    wave: w, kind, phase: phaseOf(w), formation, groups: out, boss: bossOut,
    rhythm: { groupSize: F.groupSize, interval: Math.round(interval * 1000) / 1000, pause: Math.round(pause * 1000) / 1000, order: F.order },
    spawns, duration: Math.max(pk.dur, bossOut ? bossOut.at : 0), speedScale: speedScale(w), gold: goldAll, xp: xpAll,
    bodies: total, worstBodies: worstOf(), peak: pk.peak, threat: Math.round(threat), budget: Math.round(budget(w)), gruntHp: Math.round(hG),
    preview: null as unknown as WaveSpec['preview'],
  };
  (spec as { preview: WaveSpec['preview'] }).preview = previewOf(spec, F, kind, newRule, kind === 'debut' ? debutA ?? null : null);
  return spec;
}

/* ---------------- the preview ---------------- */

const rough = (n: number) => (n < 20 ? `${n}` : n < 100 ? `~${Math.round(n / 5) * 5}` : `~${Math.round(n / 10) * 10}`);

function previewOf(s: WaveSpec, F: WaveFormation, kind: WaveKind, newRule: string, newA: ArchetypeId | null): WaveSpec['preview'] {
  type Acc = { count: number; threat: number; enhanced: number; elite: number; champion: number; mods: Set<ModifierId> };
  const by = new Map<ArchetypeId, Acc>();
  const add = (a: ArchetypeId, count: number, threat: number, tier: TierId, mods: readonly ModifierId[]) => {
    let x = by.get(a);
    if (!x) { x = { count: 0, threat: 0, enhanced: 0, elite: 0, champion: 0, mods: new Set() }; by.set(a, x); }
    x.count += count; x.threat += count * threat;
    if (tier !== 'normal') x[tier] += count;
    for (const m of mods) x.mods.add(m);
  };
  for (const g of s.groups) add(g.archetype, g.count, g.threat, g.tier, g.modifiers);
  for (const g of s.boss?.guards ?? []) add(g.archetype, g.count, ARCHETYPES[g.archetype].threat, g.tier, g.modifiers);
  const top = [...by.entries()].sort((a, b) => b[1].threat - a[1].threat);
  const wordOf = (a: ArchetypeId, mods: Set<ModifierId>): KeyDefence => {
    const k = ARCHETYPES[a].key;
    if (k !== 'HEALTH') return k;
    for (const m of MODIFIER_IDS) if (mods.has(m) && MODIFIERS[m].key && MODIFIERS[m].key !== 'HEALTH') return MODIFIERS[m].key!;
    return k;
  };
  const lines: WaveLine[] = top.map(([id, x]) => ({ id, count: x.count, enhanced: x.enhanced, elite: x.elite, champion: x.champion, mods: MODIFIER_IDS.filter((m) => x.mods.has(m)), word: wordOf(id, x.mods) }));
  const marks: WaveMark[] = [...(s.boss ? [{ id: s.boss.id, count: 1 }] : []), ...top.map(([id, x]) => ({ id, count: x.count }))];
  const tiers = { enhanced: 0, elite: 0, champion: 0 };
  const modCount = new Map<ModifierId, number>();
  for (const g of [...s.groups, ...(s.boss?.guards ?? [])]) {
    if (g.tier !== 'normal') tiers[g.tier] += g.count;
    for (const m of g.modifiers) modCount.set(m, (modCount.get(m) ?? 0) + g.count);
  }
  const modifiers: WaveMark[] = MODIFIER_IDS.filter((m) => modCount.has(m)).map((m) => ({ id: m, count: modCount.get(m)! }));
  // the key defence: the boss's; else the word carrying the most threat, if it carries a quarter (plain health last)
  let word: KeyDefence = s.boss ? BOSSES[s.boss.id].key : 'HEALTH';
  if (!s.boss) {
    const wt = new Map<KeyDefence, number>();
    for (const g of s.groups) {
      const t = g.count * g.threat;
      const k = ARCHETYPES[g.archetype].key;
      wt.set(k, (wt.get(k) ?? 0) + t);
      for (const m of g.modifiers) { const mk = MODIFIERS[m].key; if (mk && mk !== 'HEALTH') wt.set(mk, (wt.get(mk) ?? 0) + t * 0.5); }
    }
    const all = [...wt.values()].reduce((x, y) => x + y, 0);
    const best = [...wt.entries()].filter(([k]) => k !== 'HEALTH').sort((a, b) => b[1] - a[1])[0];
    if (best && best[1] >= 0.25 * all) word = best[0];
  }
  if (kind === 'modifier') { const m = s.groups.find((g) => g.modifiers.length)?.modifiers[0]; if (m && MODIFIERS[m].key) word = MODIFIERS[m].key!; }
  const line1 = s.boss
    ? `Wave ${s.wave} · BOSS ${BOSSES[s.boss.id].name.replace('The ', '')}${s.boss.tier !== 'boss' ? ` (${TIERS[s.boss.tier].name})` : ''} · ${BOSSES[s.boss.id].tag}`
    : `Wave ${s.wave} · ${F.name} · ${rough(s.bodies)} enemies`;
  const tierWords: string[] = [];
  if (tiers.champion) tierWords.push(`${tiers.champion} Champion${tiers.champion > 1 ? 's' : ''}`);
  if (tiers.elite) tierWords.push(`${tiers.elite} Elite`);
  const enh = new Map<ModifierId, number>();
  for (const g of s.groups) if (g.tier === 'enhanced') enh.set(g.modifiers[0], (enh.get(g.modifiers[0]) ?? 0) + g.count);
  for (const [m, n] of enh) tierWords.push(`${n} ${MODIFIERS[m].name}`);
  const mk = (nk: number, withWord: boolean) => {
    const kinds = top.slice(0, nk).map(([a, x]) => `${rough(x.count)} ${x.count === 1 ? ARCHETYPES[a].name : ARCHETYPES[a].plural}`).join(', ') + (top.length > nk ? ' +' : '');
    return [kinds, tierWords.slice(0, 2).join(', '), withWord ? word.toLowerCase() : ''].filter(Boolean).join(' · ');
  };
  let line2 = mk(3, true);
  for (const [nk, ww] of [[3, false], [2, true], [2, false], [1, false]] as const) { if (line2.length <= 56) break; line2 = mk(nk, ww); }
  const newKind = kind === 'debut' ? 'archetype' : kind === 'modifier' ? 'modifier' : kind === 'tier' ? 'tier' : null;
  return {
    formation: F.name, question: F.question, formationId: F.id, word, lines, boss: s.boss?.id ?? null,
    isNew: newA, newRule, newKind, marks, tiers, modifiers, text: [line1, line2],
  };
}

/* ---------------- the lane ---------------- */

/** The default lane's length in tiles (board.ts buildLane().len), for the worst-case peak; a test pins it. */
export const LANE_TILES = 39.05;
