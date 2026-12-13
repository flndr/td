// The Beam's mechanics (src/rpg/sim/mechanics/beam): the primary tree p:beam (lanes, three forms, their upgrades),
// the Beam mastery s:beam (the shared Lock, on all six attacks) and the five pairings beam+gunner, beam+cannon,
// beam+missile, beam+railgun, beam+arc. Builds use the lanes shape (concept/docs/TOWER_RPG_LANES.md): a form at
// level 12 alone, its upgrades, a second weapon, a synergy at level 20 alone and its bar. Every tower is built
// through the model (buy, pickSecondary); every number is read from its sheet or from the data.
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  coverage, createTestFight, defineMechanic, units, type FightEvent, type FightTest, type MechanicImpl, type TowerView,
} from '../src/rpg/sim';
import type { NodeDef, PairDef, TowerBuild, WeaponId } from '../src/rpg/contract';
import { buy as mBuy, newBuild, pickSecondary as mPick } from '../src/rpg/model';
import { PAIRS, WEAPONS } from '../src/rpg/data';
import { ALL_MECHANICS } from '../src/rpg/sim/mechanics';
import { MECHANICS as BEAM } from '../src/rpg/sim/mechanics/beam';
import { LOCK, isLock, lockBefore, pushLock, setLock } from '../src/rpg/sim/mechanics/beam/lock';
import { BASE_TICKS } from '../src/rpg/sim/mechanics/beam/shared';
import { MECHANICS as PLASMA_MECHS } from '../src/rpg/sim/mechanics/plasma';
import { FIELD_TICK } from '../src/rpg/sim/mechanics/plasma/shared';

/* ---------------------------------------------------------------- helpers */

function tileNear(f: FightTest, d: number): [number, number] {
  const i = Math.min(f.lane.px.length - 1, Math.round(d / 0.05));
  const x = f.lane.px[i], y = f.lane.py[i];
  let best: [number, number] = [0, 0], bd = Infinity;
  for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) {
    if (!f.buildable(c, r) || f.towerAt(c, r)) continue;
    const dd = Math.hypot(c + 0.5 - x, r + 0.5 - y);
    if (dd < bd) { bd = dd; best = [c, r]; }
  }
  return best;
}

/** Runs n ticks and returns their events (what earlier f.run calls left in the buffer is dropped first). */
function collect(f: FightTest, ticks: number, out: FightEvent[] = []): FightEvent[] {
  f.drainEvents();
  for (let i = 0; i < ticks; i++) { f.step(); for (const e of f.drainEvents()) out.push({ ...e }); }
  return out;
}

interface Setup { f: FightTest; t: TowerView }
/** A tower of `weapon` near lane distance d, at `level`, with a secondary (no other nodes). */
function build(weapon: WeaponId, opts: { level?: number; secondary?: WeaponId; d?: number; seed?: number; extra?: MechanicImpl<any>[] } = {}): Setup {
  const f = createTestFight({ seed: opts.seed ?? 7, mechanics: [...BEAM, ...(opts.extra ?? [])], startGold: 100000 });
  const [c, r] = tileNear(f, opts.d ?? 12);
  const p = f.place(weapon, c, r);
  if (!p.ok) throw new Error(p.reason);
  f.setLevel(p.tower.id, opts.level ?? 1);
  if (opts.secondary) { const s = f.pickSecondary(p.tower.id, opts.secondary); if (!s.ok) throw new Error(s.reason); }
  return { f, t: p.tower };
}
const S = (t: TowerView, id: string) => t.sheet.stats[id] ?? 0;
const hitsOn = (evs: FightEvent[], enemy: number, pred: (e: FightEvent) => boolean = () => true) =>
  evs.filter((x) => (x.type === 'hit' || x.type === 'crit') && x.enemy === enemy && pred(x));
const sum = (evs: FightEvent[]) => evs.reduce((a, x) => a + x.amount, 0);

/** The mechanic each other weapon's x:<w>+beam gateway grants (the other owners' ids, read from their data): a
 *  stand-in with that id counts the Lock's `full` signal and records the fill each tick. */
const pairOf = (id: string): PairDef => (PAIRS as Record<string, PairDef | undefined>)[id]!;
const probeId = (w: Exclude<WeaponId, 'beam'>) => (pairOf(`${w}+beam`).gateway.grants ?? []).find((g) => !g.startsWith('beam.'))!;
function lockProbe(id: string, log: { fulls: number; fill: number[] }) {
  return defineMechanic({
    id,
    hooks: {
      tick(ctx) { log.fill.push(ctx.tower.lock); },
      full(_ctx, _e, tag) { if (isLock(tag)) log.fulls++; },
    },
  });
}

/* ---------------------------------------------------------------- the Beam mastery: Lock (the gateway) */

describe('Beam mastery: the shared Lock', () => {
  for (const w of ['gunner', 'cannon', 'missile', 'railgun', 'arc'] as const) {
    test(`Lock fills over beam.lockTime on one target and signals full once (${w})`, () => {
      const log = { fulls: 0, fill: [] as number[] };
      const { f, t } = build(w, { level: 8, secondary: 'beam', extra: [lockProbe(probeId(w), log)] });
      expect(t.sheet.has['beam.lock']).toBe(true);
      const lt = S(t, 'beam.lockTime');
      const e = f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0 });
      f.run(Math.round(60 * lt * 0.5));
      expect(t.target).toBe(e.id);
      expect(t.lock).toBeGreaterThan(0.4);
      expect(t.lock).toBeLessThan(0.6);
      expect(e.lock).toBeCloseTo(t.lock, 1);
      f.run(Math.round(60 * lt * 0.5) + 5);
      expect(t.lock).toBe(1);
      f.run(60 * 2);
      expect(t.lock).toBe(1);
      expect(log.fulls).toBe(1);             // one signal per fill, not one per tick at full
    });
  }

  test('a switch empties the Lock', () => {
    const { f, t } = build('railgun', { level: 8, secondary: 'beam' });
    f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0 });
    f.run(60 * 3);
    expect(t.lock).toBeGreaterThan(0.5);
    f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    f.run(1);
    expect(t.lock).toBeLessThan(0.02);
  });

  test('a pairing can push the Lock and pass it on (pushLock, setLock, lockBefore)', () => {
    const pusher = defineMechanic({
      id: probeId('gunner'),
      hooks: { retarget(ctx, _from, to, why) { if (to && why === 'switched') { setLock(ctx, lockBefore(ctx)); pushLock(ctx, 0.1); } } },
    });
    const { f, t } = build('gunner', { level: 8, secondary: 'beam', extra: [pusher] });
    f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0 });
    f.run(60 * 2);
    const was = t.lock;
    f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    f.run(1);
    expect(t.lock).toBeGreaterThan(was + 0.09);   // kept in full plus 0.1, and the owner carries on from there
    f.run(30);
    expect(t.lock).toBeGreaterThan(was + 0.1);
  });

  test('the Lock mark is per tower and shown on the enemy', () => {
    const { f, t } = build('arc', { level: 8, secondary: 'beam' });
    const e = f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0 });
    f.run(60);
    expect(e.status & 128).toBe(128);        // ST_LOCKED
    expect(e.lock).toBeCloseTo(t.lock, 1);
    void LOCK;
  });
});

/* ---------------------------------------------------------------- builds through the model */

/** A node id (one rank) or [id, ranks]. */
type Buy = string | [string, number];
function plan(weapon: WeaponId, level: number, secondary: WeaponId | null, buys: Buy[]): TowerBuild {
  let b = newBuild(weapon, level);
  if (secondary) { const s = mPick(b, secondary); if (!s) throw new Error(`cannot pick ${secondary}`); b = s; }
  for (const x of buys) {
    const [id, n] = Array.isArray(x) ? x : [x, 1];
    for (let k = 0; k < n; k++) { const nb = mBuy(b, id); if (!nb) throw new Error(`cannot buy ${id} (rank ${k + 1})`); b = nb; }
  }
  return b;
}
/** A tower whose build is `plan(...)`, at that level, in a fight running the Beam's mechanics (+ extra). */
function tower(weapon: WeaponId, level: number, secondary: WeaponId | null, buys: Buy[], o: { extra?: MechanicImpl<any>[]; d?: number; seed?: number; at?: [number, number]; waypoints?: [number, number][] } = {}): Setup {
  const f = createTestFight({ seed: o.seed ?? 11, mechanics: [...BEAM, ...(o.extra ?? [])], startGold: 100000, waypoints: o.waypoints });
  const [c, r] = o.at ?? tileNear(f, o.d ?? 12);
  const p = f.place(weapon, c, r);
  if (!p.ok) throw new Error(p.reason);
  f.setLevel(p.tower.id, level);
  const res = f.setBuild(p.tower.id, plan(weapon, level, secondary, buys));
  if (!res.ok) throw new Error(res.reason);
  return { f, t: p.tower };
}
const tick = (t: TowerView) => S(t, 'damage') / S(t, 'rate');
const ALL_NODES: NodeDef[] = [...Object.values(WEAPONS).flatMap((w) => [...w.primary, ...w.secondary.nodes]), ...Object.values(PAIRS).flatMap((p) => p?.nodes ?? [])];
const nodeOf = (id: string) => { const n = ALL_NODES.find((x) => x.id === id); if (!n) throw new Error(`no node ${id}`); return n; };
/** A stat right after a pairing's gateway: the secondary tree's base plus the gateway's 'add' mods (from the data). */
const afterGateway = (pair: string, stat: string) => {
  const p = pairOf(pair);
  const def = [...WEAPONS[p.secondary].secondary.stats, ...p.stats].find((x) => x.id === stat)!;
  return (def.base ?? 0) + (p.gateway.mods ?? []).filter((m) => m.stat === stat && m.op === 'add').reduce((a, m) => a + m.value, 0);
};
/** A node's mod on a stat at a rank (default its last), read from the data (so no test pins a balance number). */
const modOf = (node: string, stat: string, op: 'add' | 'pct' | 'mul' = 'add', rank?: number) => {
  const n = nodeOf(node);
  const m = n.ranks[(rank ?? n.ranks.length) - 1].mods?.find((x) => x.stat === stat && x.op === op);
  if (!m) throw new Error(`${node}: no ${op} mod on ${stat}`);
  return m.value;
};
/** All ranks of a node. */
const full = (id: string): Buy => [id, nodeOf(id).ranks.length];
const still = (f: FightTest, d: number, o: { hp?: number; kind?: 'brute' | 'mite' | 'boss'; off?: number } = {}) =>
  f.spawn(o.kind ?? 'brute', { d, hp: o.hp ?? 1e12, speed: 0, armor: 0, off: o.off ?? 0 });
const plain = (evs: FightEvent[], enemy: number, cause = 'attack') => hitsOn(evs, enemy, (x) => x.type === 'hit' && x.cause === cause);
const close = (got: number, want: number, rel = 0.03) => expect(Math.abs(got - want)).toBeLessThanOrEqual(Math.abs(want) * rel + 1e-9);

const SPEED = 'p:beam/speed', POWER = 'p:beam/power', REACH = 'p:beam/reach', SPREAD = 'p:beam/spread';
const SWEEPING = 'p:beam/sweeping-laser', PULSED = 'p:beam/pulsed-laser', FOCUSED = 'p:beam/focused-laser';

/* ---------------------------------------------------------------- the primary tree: heat and the lanes */

describe('Beam primary: focus and the lanes', () => {
  test('Focus climbs beam.focusRate a second to +beam.focusMax, resets on a switch, survives a level-up', () => {
    const { f, t } = tower('beam', 1, null, []);
    const a = still(f, 12);
    const first = plain(collect(f, 12), a.id)[0];
    expect(first.amount).toBeCloseTo(tick(t), 0);
    const ramp = S(t, 'beam.focusMax') / S(t, 'beam.focusRate');
    collect(f, Math.round(60 * ramp));
    f.setLevel(t.id, 2);
    const late = plain(collect(f, 30), a.id);
    expect(t.focus).toBe(1);
    expect(late[late.length - 1].amount).toBeCloseTo(tick(t) * (1 + S(t, 'beam.focusMax') / 100), 4);
    const b = still(f, 12.6);
    const after = plain(collect(f, 12), b.id);
    expect(t.target).toBe(b.id);
    expect(after[0].amount).toBeLessThan(tick(t) * 1.03);
  });

  test('on Strongest a Beam is not driven off its target by its own damage; an enemy stronger than the target at full strength takes over', () => {
    // the owner's enemy specification, section 7: "Target switching should account for ... sustained-focus mechanics".
    // Before the fix a Beam on Strongest left its target at every re-judgement (4 a second) for the equal enemy beside
    // it, because its own damage had made the target the weaker of the two, and it never built focus.
    const { f, t } = tower('beam', 1, null, []);
    expect(f.setTargeting(t.id, 'strong').ok).toBe(true);
    const a = still(f, 12, { hp: 1e9 }), b = still(f, 12.3, { hp: 1e9 });
    collect(f, 12);
    const first = t.target;
    expect([a.id, b.id]).toContain(first);
    const ramp = S(t, 'beam.focusMax') / S(t, 'beam.focusRate');
    let switches = 0, last = first;
    for (let i = 0; i < Math.round(60 * ramp) + 60; i++) { f.step(); if (t.target !== last) { switches++; last = t.target; } }
    expect(switches).toBe(0);
    expect(t.focus).toBe(1);
    // a genuinely stronger enemy (more than the target had when whole) is taken at the next re-judgement
    const big = still(f, 12.1, { hp: 5e9 });
    collect(f, 30);
    expect(t.target).toBe(big.id);
    // on First nothing changed: the front enemy is the target whatever its health
    const g = tower('beam', 1, null, []);
    const front = still(g.f, 12.4, { hp: 1e9 }); still(g.f, 12, { hp: 5e9 });
    collect(g.f, 30);
    expect(g.t.target).toBe(front.id);
  });

  test('Speed makes the beam burn and build focus faster (damage and beam.focusRate), not tick faster; Power and Reach are damage and range', () => {
    const z = tower('beam', 30, null, []).t;       // the same level without lanes (levels add their own growth)
    const { f, t } = tower('beam', 30, null, [full(SPEED), full(POWER), full(REACH)]);
    close(S(t, 'beam.focusRate'), S(z, 'beam.focusRate') * (1 + modOf(SPEED, 'beam.focusRate', 'pct') / 100), 1e-6);
    close(S(t, 'rate'), S(z, 'rate'), 1e-6);
    // percentages add up: the level's own growth (a pct) and the lane's
    const pctOn = (stat: 'damage' | 'range', lane: string) => WEAPONS.beam.base[stat] * (S(z, stat) / WEAPONS.beam.base[stat] + modOf(lane, stat, 'pct') / 100);
    // the Speed lane's own damage multiplies with that (as fire rate does on the other weapons)
    close(S(t, 'damage'), pctOn('damage', POWER) * modOf(SPEED, 'damage', 'mul'), 1e-6);
    close(S(t, 'range'), pctOn('range', REACH), 1e-6);
    still(f, 12);
    f.run(60);
    close(t.focus, S(t, 'beam.focusRate') / S(t, 'beam.focusMax'), 0.06);   // one second on target
  });

  test('Spread: from its first step the enemies next to the target take beam.spillShare of each tick, within beam.spillRadius', () => {
    for (const rank of [1, nodeOf(SPREAD).ranks.length]) {
      const { f, t } = tower('beam', 12, null, [[SPREAD, rank]]);
      expect(S(t, 'beam.spillShare')).toBe(modOf(SPREAD, 'beam.spillShare', 'add', rank));
      const a = still(f, 12);
      const b = still(f, 11.9);
      const far = still(f, 11.9 - units(S(t, 'beam.spillRadius')) - 0.5);
      const evs = collect(f, 60);
      const main = plain(evs, a.id);
      const sp = hitsOn(evs, b.id, (x) => x.name === 'beam.spill');
      expect(sp.length).toBe(main.length);
      expect(sp[0].amount).toBeCloseTo(main[0].amount * S(t, 'beam.spillShare') / 100, 6);
      expect(hitsOn(evs, far.id).length).toBe(0);
    }
  });

  test('Spread reaches at most beam.spillTargets enemies, the nearest to the target (the cap)', () => {
    const { f, t } = tower('beam', 2, null, [SPREAD]);
    const cap = S(t, 'beam.spillTargets');
    expect(cap).toBeGreaterThan(0);
    const a = still(f, 12);
    const ring = Array.from({ length: cap + 3 }, (_, k) => still(f, 12 - 0.02 * (k + 1), { off: (k % 2 ? 1 : -1) * 0.02 * k }));
    const evs = collect(f, 30);
    const touched = ring.filter((e) => hitsOn(evs, e.id, (x) => x.name === 'beam.spill').length > 0);
    expect(touched.length).toBe(cap);
    expect(plain(evs, a.id).length).toBeGreaterThan(0);
    for (const e of ring.slice(-3)) expect(touched.includes(e)).toBe(false);
  });
});

/* ---------------------------------------------------------------- the gun ladders of 12 December 2026 */

// ENEMIES_BUILD.md "How to convert a gun", the numbers table (COMBAT.md 2.1 and 2.3): the Beam is continuous and has
// no rhythm band; 250 a second cold, +50% a second to +150% (625 after 3 s), keeps half on a new target, 3.5 tiles,
// double damage to shields; armour meets it once per quarter second (the fight's core).
describe('p:beam: the gun ladders (continuous, no band)', () => {
  const ratio = (t: TowerView, z: TowerView, stat: string) => S(t, stat) / S(z, stat);

  test('level 1: 250 a second cold, 625 at full focus after 3 s, keeps half, range 3.5 tiles, shields x2, no band', () => {
    const { f, t } = tower('beam', 1, null, []);
    expect(S(t, 'damage')).toBeCloseTo(250, 9);
    expect(S(t, 'rate')).toBe(BASE_TICKS);                   // the tick rate, not a fire rate
    expect(units(S(t, 'range'))).toBeCloseTo(3.5, 9);
    expect(S(t, 'beam.focusRate')).toBeCloseTo(50, 9);
    expect(S(t, 'beam.focusMax')).toBeCloseTo(150, 9);
    expect(S(t, 'beam.focusKeep')).toBeCloseTo(50, 9);
    expect(S(t, 'shieldMult')).toBe(2);
    expect(t.sheet.has['beam.afterglow']).toBe(true);
    expect(WEAPONS.beam.band).toBeUndefined();
    for (const id of [SWEEPING, PULSED, FOCUSED]) expect(nodeOf(id).band).toBeUndefined();
    const a = still(f, 12);
    const cold = plain(collect(f, 60), a.id);
    expect(sum(cold.slice(0, 1)) * S(t, 'rate')).toBeLessThan(250 * 1.06);
    collect(f, 60 * 2 + 5);                                   // three seconds on one target in all
    expect(t.focus).toBe(1);
    const hot = plain(collect(f, 60), a.id);
    close(sum(hot), 625, 0.01);                               // one second at full focus (crits are their own events)
  });

  test('the forms (level-1 equivalents): Sweeping 540 a second, focus to +75%; Pulsed 2 pulses of 960 and a bonus pulse, 2880 a second in all, crit x3.5; Focused 760, +125% a second to +460%', () => {
    const z = tower('beam', 12, null, []).t;
    const sw = tower('beam', 12, null, [SWEEPING]).t;
    close(250 * ratio(sw, z, 'damage'), 540, 1e-6);
    close(S(sw, 'beam.focusMax'), 75, 1e-6);
    close(S(sw, 'beam.focusKeep'), 50, 1e-6);
    expect(S(sw, 'beam.sweepTargets')).toBe(3);
    expect(units(S(sw, 'beam.sweepRadius'))).toBeCloseTo(2, 9);
    const pu = tower('beam', 12, null, [PULSED]).t;
    close(S(pu, 'rate'), 2, 1e-9);
    close(250 * ratio(pu, z, 'damage') / S(pu, 'rate'), 960, 1e-6);
    // the whole form, bonus pulse included: pulses a second plus one second's damage every beam.pulseInterval
    const pulsedDps = 250 * ratio(pu, z, 'damage');
    close(pulsedDps * (1 + S(pu, 'beam.pulseShare') / 100 / S(pu, 'beam.pulseInterval')), 2880, 1e-6);
    close(S(pu, 'critMult'), 3.5, 1e-9);
    const fo = tower('beam', 12, null, [FOCUSED]).t;
    close(250 * ratio(fo, z, 'damage'), 760, 1e-6);
    close(S(fo, 'beam.focusRate'), 125, 1e-6);
    close(S(fo, 'beam.focusMax'), 460, 1e-6);
    expect(fo.sheet.has['beam.afterglow']).toBeUndefined();   // a new target starts from zero
    for (const t of [sw, pu, fo]) { expect(S(t, 'shieldMult')).toBe(2); expect(units(S(t, 'range'))).toBeCloseTo(units(S(z, 'range')), 9); }
  });

  test('the Pulsed Laser stutters: 2 pulses a second, each carrying half a second of the beam', () => {
    const { f, t } = tower('beam', 12, null, [PULSED], { seed: 4 });
    const a = still(f, 12);
    const evs = collect(f, 60 * 4);
    const pulses = hitsOn(evs, a.id, (x) => x.cause === 'attack');
    expect(pulses.length).toBeGreaterThanOrEqual(7);
    expect(pulses.length).toBeLessThanOrEqual(9);
    const gaps = pulses.slice(1).map((x, k) => x.time - pulses[k].time);
    for (const g of gaps) expect(g).toBeCloseTo(1 / S(t, 'rate'), 1);
    const first = plain(evs, a.id)[0];
    expect(first.amount).toBeGreaterThan(S(t, 'damage') / S(t, 'rate') * 0.999);   // half a second's worth, focus near 0
    expect(first.amount).toBeLessThan(S(t, 'damage') / S(t, 'rate') * 1.1);
  });

  test('the Speed lane: damage, focus build and focus kept (+2.5% a step, 75% at full), never the tick rate', () => {
    const z = tower('beam', 20, null, []).t;
    const t = tower('beam', 20, null, [full(SPEED)]).t;
    expect(S(t, 'rate')).toBe(S(z, 'rate'));
    expect(nodeOf(SPEED).ranks.every((r) => !(r.mods ?? []).some((m) => m.stat === 'rate'))).toBe(true);
    close(S(t, 'beam.focusKeep'), S(z, 'beam.focusKeep') + modOf(SPEED, 'beam.focusKeep'), 1e-9);
    close(S(t, 'beam.focusKeep'), 75, 1e-9);                 // a full lane keeps 75% with the gun's own half: never all
  });

  test('shields take double: a shielded enemy loses twice the tick to its shield', () => {
    const { f, t } = tower('beam', 1, null, []);
    const a = f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0, shield: 1e9 });
    const first = plain(collect(f, 12), a.id)[0];
    close(first.amount, tick(t) * 2, 0.02);
  });

  test('armour meets the beam once per quarter second, on that quarter second\'s damage (not on each tick)', () => {
    const armour = 10;
    const twin = (armor: number) => {
      const { f, t } = tower('beam', 1, null, [], { seed: 9 });
      const a = f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor });
      return { t, evs: plain(collect(f, 60 * 2), a.id) };
    };
    const bare = twin(0), plated = twin(armour);
    expect(plated.evs.length).toBe(bare.evs.length);
    const packet = 0.25 * S(bare.t, 'rate');                 // ticks in a quarter second
    plated.evs.forEach((x, k) => {
      const raw = bare.evs[k].amount;
      close(x.amount, raw * Math.max(0.25, 1 - armour / (raw * packet)), 1e-6);
    });
    // per tick it would have lost the whole armour each time: the packet rule keeps more
    expect(plated.evs[0].amount).toBeGreaterThan(bare.evs[0].amount - armour + 1);
  });

  test('a beam cannot hold an enemy that hides: it loses it, keeps half its focus and takes another', () => {
    const { f, t } = tower('beam', 1, null, []);
    const a = f.spawn('brute', { d: 12, hp: 2e12, speed: 0, armor: 0 });   // ahead and stronger: First and Strongest pick it
    f.giveAbilities!(a, [{ id: 'cloak', visible: 5, hidden: 2, warn: 0.3 }]);
    const b = still(f, 11.5);
    f.drainEvents();
    let hidAt = -1;
    const before: number[] = [];
    let held = -1;
    for (let i = 0; i < 60 * 8 && hidAt < 0; i++) {
      before.push(t.focus);
      held = t.target;
      f.step();
      if (f.drainEvents().some((x) => x.type === 'cloakIn' && x.enemy === a.id)) hidAt = i;
    }
    expect(hidAt).toBeGreaterThan(60 * 3.2);                  // it hid after focus had filled on it
    expect(before[before.length - 1]).toBe(1);
    expect(held).toBe(a.id);
    const evs = collect(f, 3);
    expect(t.target).toBe(b.id);
    expect(t.focus).toBeGreaterThan(S(t, 'beam.focusKeep') / 100 - 0.01);
    expect(t.focus).toBeLessThan(S(t, 'beam.focusKeep') / 100 + 0.03);
    const hidden = collect(f, 60);
    expect(plain([...evs, ...hidden], a.id).length).toBe(0);  // nothing aims at it while it hides
    expect(plain(hidden, b.id).length).toBeGreaterThan(5);
  });

  test('the Focused Laser loses everything to a hiding enemy (a new target starts from zero)', () => {
    const { f, t } = tower('beam', 12, null, [FOCUSED]);
    const a = f.spawn('brute', { d: 12, hp: 2e12, speed: 0, armor: 0 });
    f.giveAbilities!(a, [{ id: 'cloak', visible: 5, hidden: 2, warn: 0.3 }]);
    const b = still(f, 11.5);
    f.drainEvents();
    let hid = false;
    for (let i = 0; i < 60 * 8 && !hid; i++) { f.step(); hid = f.drainEvents().some((x) => x.type === 'cloakIn' && x.enemy === a.id); }
    expect(hid).toBe(true);
    f.run(2);
    expect(t.target).toBe(b.id);
    expect(t.focus).toBeLessThan(0.02);
  });
});

/* ---------------------------------------------------------------- Sweeping Laser */

describe('Beam primary: Sweeping Laser', () => {
  test('the form alone: beam.sweepTargets more enemies within beam.sweepRadius take the full tick; Broad Lens adds more', () => {
    for (const lens of [0, 2]) {
      const { f, t } = tower('beam', 40, null, [SWEEPING, ...(lens ? [['p:beam/broad-lens', lens] as Buy] : [])], { seed: 5 });
      expect(S(t, 'beam.sweepTargets')).toBe(modOf(SWEEPING, 'beam.sweepTargets') + (lens ? modOf('p:beam/broad-lens', 'beam.sweepTargets', 'add', lens) : 0));
      const a = still(f, 12);
      const near = [11.6, 11.3, 11.0, 10.8, 10.6, 10.4, 10.2].map((d, k) => still(f, d, { off: k % 2 ? 0.1 : -0.1 }));
      const evs = collect(f, 60 * 2);
      const main = plain(evs, a.id);
      const hit = near.filter((e) => hitsOn(evs, e.id, (x) => x.name === 'beam.sweepingLaser').length > 0);
      expect(hit.length).toBe(Math.min(near.length, S(t, 'beam.sweepTargets')));
      const sw = hitsOn(evs, hit[0].id, (x) => x.type === 'hit' && x.name === 'beam.sweepingLaser');
      expect(sw[0].amount).toBeCloseTo(main[0].amount, 6);
      expect(f.links.filter((l) => l.kind === 'beam').length).toBe(1 + hit.length);
    }
  });

  test('armour meets a fan tick as it meets the main beam: once per quarter second (DamageOpts.beamTicks)', () => {
    const armour = 10;
    const { f, t } = tower('beam', 12, null, [SWEEPING], { seed: 6 });
    const a = f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: armour });
    const b = f.spawn('brute', { d: 11.6, hp: 1e12, speed: 0, armor: armour });
    const evs = collect(f, 60 * 2);
    const main = plain(evs, a.id);
    const fan = hitsOn(evs, b.id, (x) => x.type === 'hit' && x.name === 'beam.sweepingLaser');
    let pairs = 0;
    for (const x of fan) {
      const m = main.find((y) => y.time === x.time);
      if (!m) continue;
      close(x.amount, m.amount, 1e-6);                         // the same tick lands the same through the same armour
      pairs++;
    }
    expect(pairs).toBeGreaterThan(10);
    const raw = tick(t);                                       // cold, the first tick
    expect(fan[0].amount).toBeGreaterThan(Math.max(raw - armour, raw * 0.25) + 0.5);   // not armour on every tick
  });

  test('Afterglow: when the target dies the next starts with beam.focusKeep of the focus; not on a plain switch', () => {
    const { f, t } = tower('beam', 40, null, [SWEEPING, 'p:beam/afterglow']);
    // the root keeps its half (WEAPONS.beam.base), the upgrade adds to it
    expect(S(t, 'beam.focusKeep')).toBe(WEAPONS.beam.base['beam.focusKeep'] + modOf('p:beam/afterglow', 'beam.focusKeep', 'add', 1));
    const a = still(f, 12.6);
    still(f, 12);
    f.run(60 * Math.ceil(S(t, 'beam.focusMax') / S(t, 'beam.focusRate') + 1));
    expect(t.target).toBe(a.id);
    expect(t.focus).toBe(1);
    (a as { hp: number }).hp = 1;
    f.run(3);
    expect(t.target).not.toBe(a.id);
    expect(t.focus).toBeGreaterThan(S(t, 'beam.focusKeep') / 100 - 0.01);
    expect(t.focus).toBeLessThan(S(t, 'beam.focusKeep') / 100 + 0.03);
    f.run(60 * 6);
    still(f, 12.9);                        // a plain switch: 'first' prefers it
    f.run(2);
    expect(t.focus).toBeLessThan(0.02);
  });

  test('Scorch: every enemy the beam or its spread touches burns for beam.burnShare of the beam per second', () => {
    const { f, t } = tower('beam', 40, null, [SWEEPING, full('p:beam/scorch'), SPREAD]);
    const a = still(f, 12);
    const b = still(f, 11.9);
    collect(f, 60 * 8);                  // full heat: the beam's damage per second is steady
    const evs = collect(f, 60 * 4);
    const dps = plain(evs, a.id).slice(-1)[0].amount * S(t, 'rate');
    for (const e of [a, b]) {
      const burn = hitsOn(evs, e.id, (x) => x.cause === 'dot' && x.name === 'beam.scorch');
      expect(sum(burn)).toBeCloseTo(dps * S(t, 'beam.burnShare') / 100 * 4, -1);
    }
  });
});

/* ---------------------------------------------------------------- Pulsed Laser */

describe('Beam primary: Pulsed Laser', () => {
  test('the form alone: heavy pulses at the sheet\'s rate, each carrying a whole share of the damage per second, and its bonus pulse', () => {
    const { f, t } = tower('beam', 12, null, [PULSED], { seed: 2 });
    expect(t.sheet.has['beam.capacitor']).toBe(true);
    const rate = S(t, 'rate');
    expect(rate).toBeCloseTo(WEAPONS.beam.base.rate * modOf(PULSED, 'rate', 'mul'), 6);
    const big = still(f, 12);
    const secs = 5;
    const evs = collect(f, 60 * secs + 2);
    const ticks = hitsOn(evs, big.id, (x) => x.cause === 'attack').length;
    expect(ticks).toBeGreaterThanOrEqual(Math.floor(secs * rate) - 1);
    expect(ticks).toBeLessThanOrEqual(Math.ceil(secs * rate) + 1);
    expect(plain(evs, big.id)[0].amount).toBeCloseTo(S(t, 'damage') / rate, 0);   // heat near 0 on the first pulse
    expect(evs.some((x) => x.type === 'fire' && x.name === 'beam.pulsedLaser')).toBe(true);
    const bonus = hitsOn(evs, big.id, (x) => x.cause === 'discharge' && x.name === 'beam.capacitor');
    expect(bonus.length).toBe(Math.floor(secs / S(t, 'beam.pulseInterval')));
  });

  test('bonus pulse: every beam.pulseInterval (Charge Coils) a hit of beam.pulseShare of the beam per second', () => {
    const { f, t } = tower('beam', 40, null, [PULSED, full('p:beam/charge-coils')], { seed: 2 });
    const every = WEAPONS.beam.stats.find((x) => x.id === 'beam.pulseInterval')!.base!;
    close(S(t, 'beam.pulseInterval'), every + modOf('p:beam/charge-coils', 'beam.pulseInterval'), 1e-6);
    const a = still(f, 12);
    const evs = collect(f, 60 * 10 + 2);
    const pulses = hitsOn(evs, a.id, (x) => x.cause === 'discharge' && x.name === 'beam.capacitor');
    expect(pulses.length).toBe(Math.floor(10 / S(t, 'beam.pulseInterval')));
    const p0 = pulses.find((x) => x.type === 'hit')!;
    const heat = Math.min(S(t, 'beam.focusMax'), S(t, 'beam.focusRate') * p0.time);
    close(p0.amount, S(t, 'damage') * (1 + heat / 100) * S(t, 'beam.pulseShare') / 100, 0.06);
  });

  test('Shock Pulse: pulses stun their target for beam.staggerTime', () => {
    const { f, t } = tower('beam', 40, null, [PULSED, full('p:beam/shock-pulse')]);
    const a = still(f, 12, { kind: 'mite' });
    const evs = collect(f, 60 * 5);
    const stuns = evs.filter((x) => x.type === 'stun' && x.enemy === a.id);
    expect(stuns.length).toBeGreaterThan(1);
    expect(stuns[0].amount).toBeCloseTo(S(t, 'beam.staggerTime'), 6);
  });

  test('Overcharge: a pulse\'s overkill (x beam.overchargeShare) jumps to the nearest enemy, and on from a jump that kills, up to beam.overchargeJumps', () => {
    const buys: Buy[] = [PULSED, full('p:beam/overcharge')];
    const g = tower('beam', 40, null, buys, { seed: 2 });
    const jumps = S(g.t, 'beam.overchargeJumps');
    expect(jumps).toBe(modOf('p:beam/overcharge', 'beam.overchargeJumps'));
    const weak = Array.from({ length: jumps + 2 }, (_, k) => still(g.f, 12.6 - 0.25 * k, { hp: 100, kind: 'mite' }));
    const e2 = collect(g.f, 90);
    const over = e2.filter((x) => (x.type === 'hit' || x.type === 'crit') && x.name === 'beam.overcharge');
    expect(over.length).toBe(jumps);                               // the cap: no more jumps than beam.overchargeJumps
    expect(new Set(over.map((x) => x.enemy)).size).toBe(jumps);
    expect(over.every((x) => weak.some((e) => e.id === x.enemy))).toBe(true);
    // the amount: the same row, but the last enemy the chain reaches is tough, so it shows what arrives
    const h = tower('beam', 40, null, buys, { seed: 2 });
    for (let k = 0; k < jumps; k++) still(h.f, 12.6 - 0.25 * k, { hp: 100, kind: 'mite' });
    const tough = still(h.f, 12.6 - 0.25 * jumps);
    const e3 = collect(h.f, 30);
    const first = e3.find((x) => (x.type === 'hit' || x.type === 'crit') && x.cause === 'attack')!;
    const last = hitsOn(e3, tough.id, (x) => x.name === 'beam.overcharge');
    expect(last.length).toBe(1);
    const share = S(h.t, 'beam.overchargeShare') / 100;
    let carried = (first.type === 'crit' ? S(h.t, 'critMult') : 1) * S(h.t, 'damage') / S(h.t, 'rate');
    for (let k = 0; k < jumps; k++) carried = (carried - 100) * share;   // each kill keeps what is left over
    close(last[0].amount, carried, 0.06);
  });
});

/* ---------------------------------------------------------------- Focused Laser */

describe('Beam primary: Focused Laser', () => {
  test('the form alone: faster, higher focus, more damage, a new target always starts from zero; Deep Focus raises the cap', () => {
    const { f, t } = tower('beam', 12, null, [FOCUSED]);
    expect(t.sheet.has['beam.focusedLaser']).toBe(true);
    const base = WEAPONS.beam.base;
    close(S(t, 'beam.focusMax'), base['beam.focusMax'] + modOf(FOCUSED, 'beam.focusMax'), 1e-6);
    const a = still(f, 12.6);
    still(f, 12);
    const evs = collect(f, 60 * Math.ceil(S(t, 'beam.focusMax') / S(t, 'beam.focusRate') + 1));
    expect(evs.some((x) => x.type === 'fire' && x.name === 'beam.focusedLaser')).toBe(true);
    expect(t.focus).toBe(1);
    const top = plain(evs, a.id);
    expect(top[top.length - 1].amount).toBeCloseTo(tick(t) * (1 + S(t, 'beam.focusMax') / 100), 3);
    (a as { hp: number }).hp = 1;
    f.run(3);
    expect(t.focus).toBeLessThan(0.02);
    const deep = tower('beam', 40, null, [FOCUSED, full('p:beam/deep-focus')]).t;
    close(S(deep, 'beam.focusMax'), S(t, 'beam.focusMax') + modOf('p:beam/deep-focus', 'beam.focusMax'), 1e-6);
  });

  test('Exposed: at full focus the target takes +beam.exposeAmp from every tower', () => {
    const { f, t } = tower('beam', 40, null, [FOCUSED, full('p:beam/exposed'), full(SPEED)]);
    const e = still(f, 12);
    const [c, r] = tileNear(f, 13);
    const o = f.place('railgun', c, r);
    if (!o.ok) throw new Error(o.reason);
    const early = plain(collect(f, 30), e.id).filter((x) => x.tower === o.tower.id);
    collect(f, 60 * Math.ceil(S(t, 'beam.focusMax') / S(t, 'beam.focusRate')));
    const late = plain(collect(f, 60), e.id).filter((x) => x.tower === o.tower.id);
    expect(early[0].amount).toBeCloseTo(o.tower.sheet.stats.damage, 6);
    expect(late[0].amount).toBeCloseTo(o.tower.sheet.stats.damage * (1 + S(t, 'beam.exposeAmp') / 100), 6);
  });

  test('Hot Spot: crit chance rises with focus to +beam.focusCrit', () => {
    const { f, t } = tower('beam', 40, null, [FOCUSED, full('p:beam/hot-spot'), full(SPEED)], { seed: 3 });
    const e = still(f, 12);
    collect(f, 60 * Math.ceil(S(t, 'beam.focusMax') / S(t, 'beam.focusRate')));
    const evs = hitsOn(collect(f, 60 * 40), e.id, (x) => x.cause === 'attack');
    const share = evs.filter((x) => x.type === 'crit').length / evs.length;
    const want = S(t, 'crit') / 100 + S(t, 'beam.focusCrit') / 100;
    expect(share).toBeGreaterThan(want - 0.06);
    expect(share).toBeLessThan(want + 0.06);
  });
});

/* ---------------------------------------------------------------- the pairings */

const syn = (pair: string) => pairOf(pair).nodes.filter((n) => n.kind === 'hybridKeystone');

describe('pairings: lanes and bars', () => {
  for (const w of ['gunner', 'cannon', 'missile', 'railgun', 'arc'] as const) {
    const pair = `beam+${w}`;
    for (const n of pairOf(pair).nodes.filter((x) => x.role === 'lane' || x.role === 'bar')) {
      test(`${n.id} moves its numbers by the data's mods`, () => {
        const before: Buy[] = n.role === 'bar' ? [(n.requires![0] as { node: string }).node] : [];
        const a = tower('beam', 40, w, before).t;
        const b = tower('beam', 40, w, [...before, full(n.id)]).t;
        const owner = n.role === 'bar' ? nodeOf((n.requires![0] as { node: string }).node) : null;
        for (const m of n.ranks[n.ranks.length - 1].mods ?? []) {
          if (m.op === 'add') {
            // (base + adds) x (1 + pct) x mul: a synergy's 'mul' on the same stat scales the bar's steps
            const k = (owner?.ranks[0].mods ?? []).filter((x) => x.stat === m.stat && x.op === 'mul').reduce((p, x) => p * x.value, 1);
            close(S(b, m.stat) - S(a, m.stat), m.value * k, 1e-6);
          } else if (m.op === 'pct') close(S(b, m.stat) / S(a, m.stat), 1 + m.value / 100, 1e-6);
        }
      });
    }
  }
});

/** The first tick on a new target after a plain switch: full wind-up, focus from zero (it grows +beam.focusRate a
 *  second, so up to the first tick's 0.1 s of it may be in). */
function windUpHit(t: TowerView, amount: number): void {
  const want = tick(t) * (1 + S(t, 'gunner.windUp') / 100);
  expect(amount).toBeGreaterThan(want * 0.999);
  expect(amount).toBeLessThan(want * (1 + S(t, 'beam.focusRate') / 100 * 0.12));
}

describe('beam+gunner: Rapid Beam', () => {
  test('wind-up: damage climbs over gunner.windTime to +gunner.windUp and survives a switch (focus does not)', () => {
    const { f, t } = tower('beam', 8, 'gunner', []);
    expect(t.sheet.has['beam+gunner.spin']).toBe(true);
    still(f, 12);
    f.run(60 * (S(t, 'gunner.windTime') + 0.5));
    expect(t.spin).toBe(1);
    const b = still(f, 12.6);
    const evs = collect(f, 13);
    expect(t.target).toBe(b.id);
    windUpHit(t, plain(evs, b.id)[0].amount);
    f.spawn('mite', { d: 50, speed: 0 });
    (b as { hp: number }).hp = 0.5;
    f.run(3);
    for (const e of f.enemies) if (e.id !== b.id) (e as { hp: number }).hp = 0.5;
    f.run(60 * (S(t, 'gunner.windHold') + 0.5));
    expect(t.spin).toBe(0);                // a pause longer than gunner.windHold resets it
  });

  test('Overdrive Lens (synergy): full wind-up adds its points of damage', () => {
    const { f, t } = tower('beam', 30, 'gunner', ['x:beam+gunner/overdrive-lens']);
    close(S(t, 'gunner.windUp'), afterGateway('beam+gunner', 'gunner.windUp') + modOf('x:beam+gunner/overdrive-lens', 'gunner.windUp'), 1e-6);
    still(f, 12);
    f.run(60 * (S(t, 'gunner.windTime') + 0.5));
    const b = still(f, 12.6);
    const evs = collect(f, 13);
    windUpHit(t, plain(evs, b.id)[0].amount);
  });

  test('Bolt Storm (synergy): at full wind-up every gunner.nth tick a bolt hits another enemy for beam+gunner.boltShare of the beam; the focus cap is halved, focus still builds', () => {
    const plainCap = tower('beam', 30, 'gunner', ['x:beam+gunner/overdrive-lens']).t.sheet.stats['beam.focusMax'];
    const { f, t } = tower('beam', 30, 'gunner', ['x:beam+gunner/bolt-storm']);
    expect(t.sheet.has['beam.focus'] && t.sheet.has['beam+gunner.bolts']).toBe(true);
    close(S(t, 'beam.focusMax'), plainCap * modOf('x:beam+gunner/bolt-storm', 'beam.focusMax', 'mul'), 0.001);
    const a = still(f, 12.6);
    const b = still(f, 12);
    const evs = collect(f, 60 * 10);
    expect(t.focus).toBe(1);
    const ticks = plain(evs, a.id);
    for (const x of ticks.slice(-10)) close(x.amount, tick(t) * (1 + S(t, 'gunner.windUp') / 100) * (1 + S(t, 'beam.focusMax') / 100));
    const late = evs.filter((x) => x.time > S(t, 'gunner.windTime') + 0.5);
    const bolts = hitsOn(late, b.id, (x) => x.cause === 'projectile');
    const nth = Math.max(1, Math.round(S(t, 'gunner.nth')));
    expect(nth).toBeLessThan(WEAPONS.gunner.secondary.stats.find((x) => x.id === 'gunner.nth')!.base!);
    const n = plain(late, a.id).length + hitsOn(late, a.id, (x) => x.type === 'crit' && x.cause === 'attack').length;
    expect(bolts.length).toBeGreaterThanOrEqual(Math.floor(n / nth) - 2);
    expect(bolts.length).toBeLessThanOrEqual(Math.ceil(n / nth) + 2);
    const dps = ticks[ticks.length - 1].amount * S(t, 'rate');
    expect(bolts[bolts.length - 1].amount).toBeCloseTo(dps * S(t, 'beam+gunner.boltShare') / 100, -1);
  });
});

describe('beam+cannon: Explosive Beam', () => {
  test('rupture: contact fills strain in ruptureTime x fuse; an explosion of cannon.payload of the beam per second within cannon.radius', () => {
    const { f, t } = tower('beam', 8, 'cannon', []);
    const a = still(f, 12.3);
    const b = still(f, 12);
    const evs = collect(f, 60 * 9);
    const fill = S(t, 'beam+cannon.ruptureTime') * S(t, 'cannon.fuse') / 100;
    const blasts = evs.filter((x) => x.type === 'explosion' && x.name === 'beam+cannon.rupture');
    expect(blasts.length).toBe(Math.floor(9 / fill));
    close(blasts[0].time, fill, 0.04);
    expect(blasts[0].r).toBeCloseTo(units(S(t, 'cannon.radius')), 6);
    const before = plain(evs.filter((x) => x.time <= blasts[0].time), a.id).slice(-1)[0];
    expect(blasts[0].amount).toBeCloseTo(before.amount * S(t, 'rate') * S(t, 'cannon.payload') / 100, 0);
    expect(hitsOn(evs, b.id, (x) => x.cause === 'explosion').length).toBe(blasts.length);
    expect(a.charge).toBeGreaterThan(0);  // pressure shown as charge
  });

  test('the lane: explodes sooner (beam+cannon.ruptureTime)', () => {
    const { f, t } = tower('beam', 30, 'cannon', [full('x:beam+cannon/lane')]);
    still(f, 12);
    const evs = collect(f, 60 * 5);
    const fill = S(t, 'beam+cannon.ruptureTime') * S(t, 'cannon.fuse') / 100;
    expect(fill).toBeLessThan(afterGateway('beam+cannon', 'beam+cannon.ruptureTime') * S(t, 'cannon.fuse') / 100 - 0.5);
    close(evs.filter((x) => x.type === 'explosion')[0].time, fill, 0.04);
  });

  test('Critical Strain (synergy): keeps residual strain, each explosion grows by ruptureGrowth up to growthSteps times', () => {
    const { f, t } = tower('beam', 30, 'cannon', ['x:beam+cannon/critical-pressure']);
    const a = still(f, 12);
    const evs = collect(f, 60 * 30);
    const blasts = evs.filter((x) => x.type === 'explosion' && x.name === 'beam+cannon.rupture');
    const fill = S(t, 'beam+cannon.ruptureTime') * S(t, 'cannon.fuse') / 100;
    const gap = fill * (1 - S(t, 'beam+cannon.residualPressure') / 100);
    expect(blasts[1].time - blasts[0].time).toBeCloseTo(gap, 1);
    const dpsAt = (time: number) => plain(evs.filter((x) => x.time <= time), a.id).slice(-1)[0].amount * S(t, 'rate');
    const g = S(t, 'beam+cannon.ruptureGrowth') / 100;
    const steps = S(t, 'beam+cannon.growthSteps');
    for (let k = 0; k < Math.min(blasts.length, 9); k++) {
      const want = dpsAt(blasts[k].time) * S(t, 'cannon.payload') / 100 * (1 + g * Math.min(k, steps));
      expect(blasts[k].amount).toBeCloseTo(want, 0);
    }
  });

  test('Strain Cascade (synergy): explosions set off more explosions, each enemy at most once every 0.5 s', () => {
    const { f, t } = tower('beam', 30, 'cannon', ['x:beam+cannon/pressure-cascade'], { seed: 4 });
    expect(t.sheet.has['beam+cannon.chainRupture']).toBe(true);
    still(f, 12.4);
    const pack = [12.2, 12.0, 11.8, 11.6].map((d) => still(f, d));
    const evs = collect(f, 60 * 20);
    const blasts = evs.filter((x) => x.type === 'explosion' && x.name === 'beam+cannon.rupture');
    // the pack gets no beam contact: its explosions come from the cascade
    expect(blasts.length).toBeGreaterThan(Math.floor(20 / (S(t, 'beam+cannon.ruptureTime') * S(t, 'cannon.fuse') / 100)));
    for (const e of pack) {
      const at = blasts.filter((x) => Math.hypot(x.x - e.x, x.y - e.y) < 1e-6).map((x) => x.time);
      for (let k = 1; k < at.length; k++) expect(at[k] - at[k - 1]).toBeGreaterThanOrEqual(0.5 - 1e-9);
    }
  });
});

describe('beam+missile: Homing Beam', () => {
  /** A walker leaves the tower's range: the beam keeps it while it is within range + missile.seekReach. */
  const holds = ({ f, t }: Setup) => {
    const e = f.spawn('brute', { d: 10, hp: 1e12, armor: 0, speed: 1.2 });
    const R = units(S(t, 'range')), reach = units(S(t, 'missile.seekReach'));
    let beyond = 0, focusAt = 0, last = 0, dropped = false;
    for (let k = 0; k < 60 * 40; k++) {
      f.step(); f.drainEvents();
      if (!e.alive) break;
      if (t.target === e.id) { if (t.focus < last - 1e-9) dropped = true; last = t.focus; }
      const dist = Math.hypot(e.x - t.x, e.y - t.y) - e.r;
      if (dist > R + 0.3 && dist < R + reach - 0.3) { expect(t.target).toBe(e.id); beyond = Math.max(beyond, dist - R); focusAt = Math.max(focusAt, t.focus); }
      if (dist > R + reach + 0.3) { expect(t.target).not.toBe(e.id); break; }
      if (dist >= R + reach - 0.3) break;  // the lane may bend back: once out of reach the prey is free
    }
    expect(dropped).toBe(false);           // heat intact while chasing
    return { beyond, focusAt };
  };

  test('pursuit: the beam holds its target up to missile.seekReach beyond range, focus intact', () => {
    const r = holds(tower('beam', 8, 'missile', [], { d: 10 }));
    expect(r.beyond).toBeGreaterThan(1);
    expect(r.focusAt).toBeGreaterThan(0.5);
  });

  test('Tireless Chase (synergy): the prey is held further, and a kill keeps beam+missile.chaseFocus of the focus, even on a Focused Laser', () => {
    const plainReach = units(tower('beam', 30, 'missile', ['x:beam+missile/seeker-swarm']).t.sheet.stats['missile.seekReach']);
    const s1 = tower('beam', 30, 'missile', ['x:beam+missile/tireless-chase'], { d: 10 });
    expect(units(S(s1.t, 'missile.seekReach'))).toBeCloseTo(plainReach + units(modOf('x:beam+missile/tireless-chase', 'missile.seekReach')), 6);
    const r = holds(s1);
    expect(r.beyond).toBeGreaterThan(plainReach);
    const { f, t } = tower('beam', 40, 'missile', [FOCUSED, 'x:beam+missile/tireless-chase', full(SPEED)]);
    expect(t.sheet.has['beam.focusedLaser'] && t.sheet.has['beam+missile.chase']).toBe(true);
    const prey = still(f, 12.6);
    still(f, 12.3);
    f.run(60 * Math.ceil(S(t, 'beam.focusMax') / S(t, 'beam.focusRate') + 1));
    expect(t.focus).toBe(1);
    (prey as { hp: number }).hp = 1;
    f.run(3);
    expect(t.target).not.toBe(prey.id);
    const keep = S(t, 'beam+missile.chaseFocus') / 100;
    expect(t.focus).toBeGreaterThan(keep - 0.01);
    expect(t.focus).toBeLessThan(keep + 0.03);
  });

  test('Seeker Swarm (synergy): beam+missile.shedRate seekers a second at other enemies, each beam+missile.shedShare of the beam', () => {
    const { f, t } = tower('beam', 30, 'missile', ['x:beam+missile/seeker-swarm']);
    const a = still(f, 12.6);
    const b = still(f, 12);
    const evs = collect(f, 60 * 10);
    const seek = hitsOn(evs, b.id, (x) => x.cause === 'projectile');
    expect(seek.length).toBeGreaterThanOrEqual(S(t, 'beam+missile.shedRate') * 10 - 2);
    const dps = plain(evs.filter((x) => x.time <= seek[seek.length - 1].time), a.id).slice(-1)[0].amount * S(t, 'rate');
    expect(seek[seek.length - 1].amount).toBeCloseTo(dps * S(t, 'beam+missile.shedShare') / 100, -1);
  });
});

describe('beam+railgun: Piercing Beam', () => {
  /** A straight lane down column 2 ending above the tower: every enemy on it is on one line from the tower. */
  const LINE: [number, number][] = [[2, 0], [2, 10]];
  const onLine = (f: FightTest, ds: number[]) => ds.map((d) => still(f, d));

  test('pierce: the next railgun.passes enemies behind the target each take the beam less railgun.passLoss', () => {
    const { f, t } = tower('beam', 8, 'railgun', [], { at: [2, 11], waypoints: LINE });
    expect(S(t, 'railgun.passes')).toBe(afterGateway('beam+railgun', 'railgun.passes'));
    const [a, b, c, d] = onLine(f, [9.2, 8.8, 8.4, 8.0]);
    const evs = collect(f, 60);
    const main = plain(evs, a.id);
    expect(main.length).toBeGreaterThan(5);
    expect(plain(evs, b.id).length).toBe(main.length);
    expect(plain(evs, c.id).length).toBe(main.length);
    expect(plain(evs, d.id).length).toBe(0);
    const k = main.length - 1;
    const f0 = main[k].amount / tick(t);         // the heat bonus of that tick stays with the target
    const loss = 1 - S(t, 'railgun.passLoss') / 100;
    close(plain(evs, b.id)[k].amount, main[k].amount / f0 * loss);
    close(plain(evs, c.id)[k].amount, main[k].amount / f0 * loss);
  });

  test('Endless Line (synergy): pierces railgun.passes enemies down the line; the focus cap is halved, focus still builds', () => {
    const plainCap = tower('beam', 30, 'railgun', ['x:beam+railgun/core-drill']).t.sheet.stats['beam.focusMax'];
    const { f, t } = tower('beam', 30, 'railgun', ['x:beam+railgun/endless-line', full(REACH)], { at: [2, 11], waypoints: LINE });
    expect(t.sheet.has['beam.focus']).toBe(true);
    close(S(t, 'beam.focusMax'), plainCap * modOf('x:beam+railgun/endless-line', 'beam.focusMax', 'mul'), 0.001);
    const passes = S(t, 'railgun.passes');
    expect(passes).toBe(afterGateway('beam+railgun', 'railgun.passes') + modOf('x:beam+railgun/endless-line', 'railgun.passes'));
    const es = onLine(f, [9.6, 9.35, 9.1, 8.85, 8.6, 8.35, 8.1, 7.85].slice(0, Math.min(8, passes + 1)));
    const evs = collect(f, 60 * 10);
    expect(t.focus).toBe(1);
    for (const e of es) expect(plain(evs, e.id).length).toBeGreaterThan(50);
    for (const x of plain(evs, es[0].id).slice(-5)) close(x.amount, tick(t) * (1 + S(t, 'beam.focusMax') / 100));
  });

  test('Core Drill (synergy): each second at full focus the target takes +beam+railgun.breachPerSec from every source, up to the cap', () => {
    const { f, t } = tower('beam', 30, 'railgun', ['x:beam+railgun/core-drill']);
    const e = still(f, 12);
    const [c, r] = tileNear(f, 13);
    // another tower that hits often (a Railgun fires once in two seconds since 12 December: too slow to sample)
    const o = f.place('gunner', c, r);
    if (!o.ok) throw new Error(o.reason);
    collect(f, 60 * Math.ceil(S(t, 'beam.focusMax') / S(t, 'beam.focusRate')) + 10);
    const max = S(t, 'beam+railgun.breachMax');
    const secs = max / S(t, 'beam+railgun.breachPerSec');
    collect(f, Math.round(60 * secs * 0.5));
    const half = plain(collect(f, 40), e.id).filter((x) => x.tower === o.tower.id)[0];
    collect(f, Math.round(60 * secs));
    const top = plain(collect(f, 40), e.id).filter((x) => x.tower === o.tower.id)[0];
    const dmg = o.tower.sheet.stats.damage;
    expect(half.amount).toBeGreaterThan(dmg * 1.1);
    expect(half.amount).toBeLessThan(dmg * (1 + max / 100));
    close(top.amount, dmg * (1 + max / 100), 0.01);
  });
});

const arcHits = (evs: FightEvent[], name: string) => evs.filter((x) => (x.type === 'hit' || x.type === 'crit') && x.cause === 'chain' && x.name === name);

describe('beam+arc: Charged Beam', () => {
  test('arcs: each tick the target arcs arc.jumps times within arc.jumpRange, each jump arc.jumpShare of the tick', () => {
    const { f, t } = tower('beam', 8, 'arc', []);
    expect(S(t, 'arc.jumps')).toBe(afterGateway('beam+arc', 'arc.jumps'));
    const a = still(f, 12.6);
    const b = still(f, 12.3), c = still(f, 12.0), d = still(f, 10.5);
    const evs = collect(f, 60);
    const main = plain(evs, a.id);
    const ion = arcHits(evs, 'beam+arc.ion');
    expect(ion.filter((x) => x.enemy === b.id).length).toBe(main.length);
    expect(ion.filter((x) => x.enemy === c.id).length).toBe(main.length);
    expect(ion.filter((x) => x.enemy === d.id).length).toBe(0);
    close(ion[0].amount, tick(t) * S(t, 'arc.jumpShare') / 100);
    close(ion[ion.length - 1].amount, tick(t) * S(t, 'arc.jumpShare') / 100);   // without the heat bonus
  });

  test('with the Arc mastery\'s charge: beam ticks charge the target and it discharges', () => {
    const { f, t } = tower('beam', 8, 'arc', [], { extra: ALL_MECHANICS.filter((m) => m.id.startsWith('arc.')) });
    expect(t.sheet.has['arc.charge']).toBe(true);
    const a = still(f, 12.6);
    still(f, 12.3);
    const secs = S(t, 'arc.chargeMax') / (S(t, 'arc.chargePerHit') * S(t, 'rate'));
    const evs = collect(f, Math.round(60 * (secs + 1)));
    expect(hitsOn(evs, a.id, (x) => x.cause === 'discharge' && x.name === 'arc.charge').length).toBe(1);
    expect(arcHits(evs, 'beam+arc.ion').length).toBeGreaterThan(10);
  });

  test('Boosted Discharge (synergy): when focus fills the target takes arc.discharge (focus included) and arc.jumps jumps carry arc.jumpShare of it; focus falls to beam+arc.dischargeFocus; no steady arcs', () => {
    const { f, t } = tower('beam', 30, 'arc', ['x:beam+arc/overload-discharge']);
    expect(t.sheet.has['beam+arc.ion']).toBeFalsy();
    still(f, 13.4);
    const pack = [13.1, 12.8, 12.5, 12.2, 11.9, 11.6, 11.3].map((d) => still(f, d));
    const toFull = S(t, 'beam.focusMax') / S(t, 'beam.focusRate');
    const evs = collect(f, Math.round(60 * (toFull + 0.5)));
    const dis = arcHits(evs, 'beam+arc.discharge');
    expect(arcHits(evs, 'beam+arc.ion').length).toBe(0);
    expect(dis.length).toBe(1 + Math.min(pack.length, S(t, 'arc.jumps')));      // the target, then the jumps
    const discharge = tick(t) * S(t, 'rate') * (1 + S(t, 'beam.focusMax') / 100) * S(t, 'arc.discharge') / 100;
    close(dis[0].amount, discharge);
    for (const x of dis.slice(1)) close(x.amount, discharge * S(t, 'arc.jumpShare') / 100);
    const left = S(t, 'beam+arc.dischargeFocus') / 100;
    expect(t.focus).toBeGreaterThan(left - 0.01);
    expect(t.focus).toBeLessThan(left + 0.6 * S(t, 'beam.focusRate') / S(t, 'beam.focusMax'));
    const again = arcHits(collect(f, Math.round(60 * (toFull * (1 - left) + 0.5))), 'beam+arc.discharge');
    expect(again.length).toBeGreaterThan(0);
  });

  test('Ion Web (synergy): every enemy the beam touches (spread included) starts its own arcs; jump damage x the synergy\'s factor', () => {
    const { f, t } = tower('beam', 30, 'arc', [SPREAD, 'x:beam+arc/ion-web'], { seed: 6 });
    expect(t.sheet.has['beam+arc.web'] && t.sheet.has['beam.spill'] && t.sheet.has['beam+arc.ion']).toBe(true);
    const a = still(f, 12.6);
    const sp = still(f, 12.45);
    still(f, 11.2); still(f, 10.9);
    const evs = collect(f, 60);
    const main = hitsOn(evs, a.id, (x) => x.cause === 'attack');
    expect(hitsOn(evs, sp.id, (x) => x.name === 'beam.spill').length).toBe(main.length);
    expect(evs.filter((x) => x.type === 'chain' && x.name === 'beam+arc.web').length).toBeGreaterThan(0);
    close(arcHits(evs, 'beam+arc.ion')[0].amount, tick(t) * S(t, 'arc.jumpShare') / 100);
    const plainShare = tower('beam', 30, 'arc', [SPREAD, 'x:beam+arc/overload-discharge'], { seed: 6 }).t.sheet.stats['arc.jumpShare'];
    close(S(t, 'arc.jumpShare'), plainShare * modOf('x:beam+arc/ion-web', 'arc.jumpShare', 'mul'), 0.001);
  });

  test('the CAP: an enemy is hit by at most one arc per tick (Ion Web and the target\'s arcs together)', () => {
    const { f } = tower('beam', 30, 'arc', [full(SPREAD), 'x:beam+arc/ion-web']);
    still(f, 12.6); still(f, 12.45); still(f, 12.3); still(f, 12.0);
    const evs = collect(f, 60 * 3);
    const seen = new Set<string>();
    for (const x of evs) {
      if ((x.type !== 'hit' && x.type !== 'crit') || x.cause !== 'chain' || x.amount <= 0) continue;
      const k = `${x.time}:${x.enemy}`;
      expect(seen.has(k)).toBe(false);
      seen.add(k);
    }
  });
});

/* ---------------------------------------------------------------- coverage */

describe('coverage', () => {
  test('the mechanics\' tick rate is the data\'s: BASE_TICKS is the Beam\'s base fire rate', () => {
    expect(BASE_TICKS).toBe(WEAPONS.beam.base.rate);
  });

  test('every pairing has its two synergies, one bar each', () => {
    for (const w of ['gunner', 'cannon', 'missile', 'railgun', 'arc']) {
      const p = pairOf(`beam+${w}`);
      expect(syn(p.id).length).toBe(2);
      expect(p.nodes.length).toBe(5);
    }
  });

  test('every beam.* and beam+* mechanic of the data is implemented; every Beam stat is read', () => {
    // the sources of every folder: a stat the Beam's pairings use through another mastery's helper (cannon.fuse
    // in the Cannon's fused()) is read there
    const root = join(import.meta.dir, '../src/rpg/sim/mechanics');
    const src: string[] = [];
    for (const d of readdirSync(root)) {
      if (d.endsWith('.ts')) continue;
      for (const n of readdirSync(join(root, d))) if (n.endsWith('.ts')) src.push(readFileSync(join(root, d, n), 'utf8'));
    }
    const cov = coverage(BEAM, src);
    const w = WEAPONS.beam;
    const beamPairs = Object.values(PAIRS).filter((p): p is PairDef => !!p && p.primary === 'beam');
    const inData = [...w.mechanics, ...w.secondary.mechanics, ...beamPairs.flatMap((p) => p.mechanics)].map((m) => m.id);
    const mine = cov.mechanics.filter((m) => m.id.startsWith('beam.') || m.id.startsWith('beam+'));
    expect(mine.map((m) => m.id).sort()).toEqual([...inData].sort());
    expect(mine.filter((m) => !m.implemented).map((m) => m.id)).toEqual([]);
    expect(cov.unknown).toEqual([]);
    expect(BEAM.map((m) => m.id).filter((id) => !inData.includes(id))).toEqual([]);   // no implementation without data
    const own = new Set<string>();
    for (const st of [...w.stats, ...w.secondary.stats]) own.add(st.id);
    for (const p of beamPairs) { for (const st of p.stats) own.add(st.id); for (const m of p.mechanics) for (const st of m.stats) own.add(st); }
    for (const m of [...w.mechanics, ...w.secondary.mechanics]) for (const st of m.stats) own.add(st);
    expect(cov.unreadStats.filter((x) => own.has(x))).toEqual([]);
  });
});

describe('with every implementer\'s mechanics (the real registry)', () => {
  test('Beam towers with each second weapon, and each weapon with the Beam mastery, fight a few waves without errors', () => {
    const f = createTestFight({ seed: 21, startGold: 1e6 });
    const spots: [number, number][] = [];
    for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) if (f.buildable(c, r)) spots.push([c, r]);
    spots.sort((a, b) => Math.abs(a[1] - 6.5) - Math.abs(b[1] - 6.5));
    let i = 0;
    const others = ['gunner', 'cannon', 'missile', 'railgun', 'arc'] as const;
    const forms = [SWEEPING, PULSED, FOCUSED, SWEEPING, PULSED];
    others.forEach((w, k) => {
      const a = f.place('beam', ...spots[i++]);
      const b = f.place(w, ...spots[i++]);
      if (!a.ok || !b.ok) throw new Error('place');
      f.setLevel(a.tower.id, 40); f.setLevel(b.tower.id, 40);
      const s = syn(`beam+${w}`)[k % 2];
      expect(f.setBuild(a.tower.id, plan('beam', 40, w, [forms[k], [POWER, 6], [SPREAD, 6], [`x:beam+${w}/lane`, 3], s.id])).ok).toBe(true);
      expect(f.pickSecondary(b.tower.id, 'beam').ok).toBe(true);
    });
    f.callWave();
    for (let k = 0; k < 60 * 60; k++) { f.step(); f.drainEvents(); }
    expect(f.stats.kills).toBeGreaterThan(20);
    expect(f.towers.filter((t) => t.weapon !== 'beam').every((t) => t.sheet.has['beam.lock'])).toBe(true);
  });
});

/* ---------------------------------------------------------------- beam+plasma: Plasma Beam */
// Plasma's lent fields are laid by this pairing (mechanics/beam/plasma.ts) with lendField and paid by plasma.lend
// (the Plasma folder's, mechanics/plasma): the fights here register both.

describe('beam+plasma: Plasma Beam', () => {
  const pl = [...PLASMA_MECHS];
  const DRIP = 'beam+plasma.drip', TRAIL = 'beam+plasma.trail';
  const zoneHits = (evs: FightEvent[], id: number, name: string) => hitsOn(evs, id, (x) => x.type === 'hit' && x.cause === 'zone' && x.name === name);
  const looks = (f: FightTest, look: string) => f.fields.filter((z) => z.look === look);
  const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));

  test('the gateway: a lent field of radius plasma.lendRadius rides on the beam\'s target, plasma.lendShare of the beam\'s damage a second (without focus) to the enemies beside it', () => {
    const { f, t } = tower('beam', 8, 'plasma', [], { extra: pl });
    expect(t.sheet.has[DRIP]).toBe(true);
    expect(t.sheet.has['plasma.lend']).toBe(true);
    expect(S(t, 'plasma.lendShare')).toBe(afterGateway('beam+plasma', 'plasma.lendShare'));
    const a = f.spawn('brute', { d: 12, hp: 1e12, speed: 0.3, armor: 0 });
    const escort = f.spawn('mite', { d: 11.8, hp: 1e12, speed: 0.3, armor: 0 });
    const evs = collect(f, 60 * 2);
    expect(t.target).toBe(a.id);
    const ride = looks(f, DRIP);
    expect(ride.length).toBe(1);
    expect(near(ride[0].x, a.x) && near(ride[0].y, a.y)).toBe(true);     // it travels with the target
    expect(near(ride[0].r, units(S(t, 'plasma.lendRadius')))).toBe(true);
    const hs = zoneHits(evs, escort.id, DRIP);
    expect(hs.length).toBeGreaterThan(4);
    for (const h of hs) close(h.amount, S(t, 'damage') * S(t, 'plasma.lendShare') / 100 * FIELD_TICK, 1e-6);
    expect(hs.every((h) => h.source === 'secondary')).toBe(true);
  });

  test('the gateway: where the target dies its field lies plasma.lendTime; the next target gets its own', () => {
    const { f, t } = tower('beam', 8, 'plasma', [], { extra: pl });
    const a = still(f, 12.4, { hp: S(t, 'damage') * 0.6 });
    const b = still(f, 12);
    for (let k = 0; k < 60 * 3 && f.enemy(a.id); k++) collect(f, 1);
    collect(f, 3);
    expect(f.enemy(a.id)).toBe(null);
    expect(t.target).toBe(b.id);
    const z = looks(f, DRIP);
    expect(z.length).toBe(2);
    const left = z.find((x) => !near(x.x, b.x) || !near(x.y, b.y))!;
    expect(near(left.until - left.born, S(t, 'plasma.lendTime'))).toBe(true);
    collect(f, Math.ceil(60 * S(t, 'plasma.lendTime')) + 30);
    expect(looks(f, DRIP).length).toBe(1);                   // only the one on b
  });

  test('the lane: riding field +plasma.lendShare', () => {
    const t = tower('beam', 13, 'plasma', [full('x:beam+plasma/lane')]).t;
    expect(S(t, 'plasma.lendShare')).toBe(afterGateway('beam+plasma', 'plasma.lendShare') + modOf('x:beam+plasma/lane', 'plasma.lendShare'));
  });

  test('Plasma Trail (synergy): the target drops a field every beam+plasma.trailEvery, each lying beam+plasma.trailTime; focus cap x0.75; its bar lengthens them', () => {
    const plainCap = tower('beam', 30, 'plasma', ['x:beam+plasma/disruptor-beam']).t.sheet.stats['beam.focusMax'];
    const { f, t } = tower('beam', 30, 'plasma', ['x:beam+plasma/plasma-trail', full('x:beam+plasma/long-trail')], { extra: pl });
    close(S(t, 'beam.focusMax'), plainCap * modOf('x:beam+plasma/plasma-trail', 'beam.focusMax', 'mul'), 0.001);
    expect(S(t, 'beam+plasma.trailTime')).toBe(2 + modOf('x:beam+plasma/long-trail', 'beam+plasma.trailTime'));
    const a = f.spawn('brute', { d: 11, hp: 1e12, speed: 0.3, armor: 0 });
    const born = new Map<number, { born: number; until: number }>();
    for (let k = 0; k < 60 * 3; k++) { collect(f, 1); for (const z of looks(f, TRAIL)) if (!born.has(z.id)) born.set(z.id, { born: z.born, until: z.until }); }
    expect(t.target).toBe(a.id);
    const list = [...born.values()].sort((p, q) => p.born - q.born);
    expect(list.length).toBeGreaterThanOrEqual(Math.floor(3 / S(t, 'beam+plasma.trailEvery')) - 2);
    for (let k = 1; k < list.length; k++) close(list[k].born - list[k - 1].born, S(t, 'beam+plasma.trailEvery'), 0.05);
    for (const z of list) close(z.until - z.born, S(t, 'beam+plasma.trailTime'), 1e-6);
  });

  test('Disruptor Beam (synergy): at full focus the target is Disrupted while the beam holds it, and beam+plasma.disrupt after; range x0.85; its bar adds to it', () => {
    const base = tower('beam', 30, 'plasma', ['x:beam+plasma/plasma-trail']).t;
    const { f, t } = tower('beam', 30, 'plasma', ['x:beam+plasma/disruptor-beam', full('x:beam+plasma/lingering-disruption')], { extra: pl });
    close(S(t, 'range'), S(base, 'range') * modOf('x:beam+plasma/disruptor-beam', 'range', 'mul'), 1e-6);
    expect(S(t, 'beam+plasma.disrupt')).toBe(modOf('x:beam+plasma/lingering-disruption', 'beam+plasma.disrupt'));
    const a = f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0, shield: 1e12 });
    collect(f, 60);
    expect(t.focus).toBeLessThan(1);
    expect(f.enemy(a.id)!.disrupted ?? 0).toBe(0);
    collect(f, Math.ceil(60 * S(t, 'beam.focusMax') / S(t, 'beam.focusRate')) + 10);
    expect(t.focus).toBe(1);
    const d = f.enemy(a.id)!.disrupted ?? 0;
    expect(d).toBeGreaterThan(S(t, 'beam+plasma.disrupt') - 0.05);
    expect(d).toBeLessThanOrEqual(S(t, 'beam+plasma.disrupt') + 1e-9);
    // without the bar: Disrupted only while the beam holds it
    const g = tower('beam', 30, 'plasma', ['x:beam+plasma/disruptor-beam'], { extra: pl });
    const e = g.f.spawn('brute', { d: 12, hp: 1e12, speed: 0, armor: 0, shield: 1e12 });
    collect(g.f, Math.ceil(60 * S(g.t, 'beam.focusMax') / S(g.t, 'beam.focusRate')) + 10);
    expect(g.f.enemy(e.id)!.disrupted ?? 0).toBeGreaterThan(0);
    expect(g.f.enemy(e.id)!.disrupted ?? 0).toBeLessThan(0.1);
  });

  test('without Plasma as its second weapon the Beam is the same gun: same sheet, same fight, whether Plasma\'s mechanics are registered or not', () => {
    for (const secondary of [null, 'cannon'] as (WeaponId | null)[]) {
      const a = tower('beam', 20, secondary, []);
      const b = tower('beam', 20, secondary, [], { extra: pl });
      expect(b.t.sheet.stats).toEqual(a.t.sheet.stats);
      expect(Object.keys(b.t.sheet.has).some((k) => k.startsWith('plasma') || k.startsWith('beam+plasma'))).toBe(false);
      const run = (x: Setup) => { still(x.f, 12, { hp: 3e4 }); still(x.f, 11.7); x.f.spawn('mite', { d: 11.4, hp: 1e9, speed: 0, armor: 0, shield: 600 }); return collect(x.f, 60 * 4); };
      const ea = run(a), eb = run(b);
      expect(eb).toEqual(ea);
      expect(b.f.fields.length).toBe(0);
      expect(b.f.stateHash?.()).toBe(a.f.stateHash?.());
    }
  });
});
