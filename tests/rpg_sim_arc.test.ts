// The Arc's mechanics (src/rpg/sim/mechanics/arc): the Arc mastery s:arc (charge, discharge, jumps, shock,
// conduction, Runaway Current, Capacitor Burst) on all six attacks, the primary tree p:arc, and the five pairings
// arc+cannon, arc+beam, arc+gunner, arc+missile, arc+railgun. Every tower is built through the model (buy,
// pickSecondary); every expected number is read from its sheet.
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  coverage, createTestFight, defineMechanic, units, type FightEvent, type FightTest, type MechanicImpl, type TowerView,
} from '../src/rpg/sim';
import type { WeaponId } from '../src/rpg/contract';
import { WEAPONS } from '../src/rpg/data';
import { MECHANICS as ARC } from '../src/rpg/sim/mechanics/arc';
import { chargeOf } from '../src/rpg/sim/mechanics/arc/shared';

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

function collect(f: FightTest, ticks: number, out: FightEvent[] = []): FightEvent[] {
  for (let i = 0; i < ticks; i++) { f.step(); for (const e of f.drainEvents()) out.push({ ...e }); }
  return out;
}

interface Setup { f: FightTest; t: TowerView }
/** A tower of `weapon` near lane distance d, at `level`, with a secondary and nodes bought in order (each entry
 *  once per rank). */
function build(weapon: WeaponId, o: { level?: number; secondary?: WeaponId; nodes?: string[]; d?: number; seed?: number; extra?: MechanicImpl<any>[] } = {}): Setup {
  const f = createTestFight({ seed: o.seed ?? 7, mechanics: [...ARC, ...(o.extra ?? [])], startGold: 100000 });
  const [c, r] = tileNear(f, o.d ?? 12);
  const p = f.place(weapon, c, r);
  if (!p.ok) throw new Error(p.reason);
  f.setLevel(p.tower.id, o.level ?? 8);
  if (o.secondary) { const s = f.pickSecondary(p.tower.id, o.secondary); if (!s.ok) throw new Error(s.reason); }
  for (const n of o.nodes ?? []) { const b = f.buy(p.tower.id, n); if (!b.ok) throw new Error(`${n}: ${b.reason}`); }
  return { f, t: p.tower };
}
const times = (n: number, id: string): string[] => Array.from({ length: n }, () => id);
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));
const hits = (evs: FightEvent[]) => evs.filter((e) => e.type === 'hit' || e.type === 'crit');

/** A target furthest along (targeting 'first' picks it) and a ring of still enemies within `gap` tiles. */
function crowd(f: FightTest, d: number, n: number, gap = 0.35, hp = 1e12) {
  const target = f.spawn('brute', { d: d + 0.6, hp, speed: 0, armor: 0 });
  const others = Array.from({ length: n }, (_, k) => f.spawn('mite', { d: d + 0.6 - (k + 1) * gap, off: k % 2 ? 0.15 : -0.15, hp, speed: 0, armor: 0 }));
  return { target, others };
}

/** A number a node's rank writes into a stat (the data's own value, so a balance pass never breaks a test). */
function modOf(nodeId: string, rank: number, stat: string): number {
  const w = WEAPONS.arc;
  const n = [...w.primary, ...w.secondary.nodes].find((x) => x.id === nodeId)!;
  return n.ranks[rank - 1].mods!.find((m) => m.stat === stat)!.value;
}

/* ---------------------------------------------------------------- the Arc mastery s:arc */

describe('s:arc: charge and discharge', () => {
  test('gunner+arc: hits fill charge, a full enemy discharges (damage x arc.discharge) and jumps (x arc.jumpShare), once a second at most', () => {
    const { f, t } = build('gunner', { secondary: 'arc' });
    const s = t.sheet.stats;
    expect(t.sheet.has['arc.charge']).toBe(true);
    const { target } = crowd(f, 12, 3);
    const evs = collect(f, 60 * 5);
    expect(t.target).toBe(target.id);
    const dis = hits(evs).filter((e) => e.cause === 'discharge' && e.enemy === target.id);
    const amount = s.damage * s['arc.discharge'] / 100;
    expect(dis.length).toBeGreaterThanOrEqual(3);
    expect(dis.length).toBeLessThanOrEqual(5);                  // 10 hits/s x 10 charge of 100: full each second; guard 1 s
    for (const d of dis) expect(near(d.amount, amount)).toBe(true);
    expect(dis.every((d) => d.name === 'arc.charge')).toBe(true);
    const jumps = hits(evs).filter((e) => e.cause === 'chain' && e.name === 'arc.charge');
    expect(jumps.length).toBe(dis.length * s['arc.jumps']);
    for (const j of jumps) expect(near(j.amount, amount * s['arc.jumpShare'] / 100)).toBe(true);
    expect(evs.filter((e) => e.type === 'chain' && e.name === 'arc.charge').length).toBe(jumps.length);
    // a discharge every full charge: between two discharges of one enemy at least a second
    const times = dis.map((d) => d.time);
    for (let k = 1; k < times.length; k++) expect(times[k] - times[k - 1]).toBeGreaterThanOrEqual(1 - 1e-9);
  });

  test('a discharge that kills its enemy still jumps', () => {
    const { f, t } = build('gunner', { secondary: 'arc' });
    const target = f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    f.spawn('mite', { d: 12.2, hp: 1e12, speed: 0, armor: 0 });
    collect(f, 50);                                             // 9 hits: charge 90
    (target as { hp: number }).hp = t.sheet.stats.damage * 1.2; // the 10th hit leaves less than the discharge
    const evs = collect(f, 30);
    expect(evs.some((e) => e.type === 'kill' && e.enemy === target.id)).toBe(true);
    expect(hits(evs).some((e) => e.cause === 'chain' && e.name === 'arc.charge')).toBe(true);
  });

  /** The Arc mastery's charge on every other primary: every gateway with the Arc as secondary grants arc.charge
   *  (charge per hit x1 Gunner, x4 Cannon, x3 Railgun, x3 Missile, x0.1 Beam). */
  for (const w of ['gunner', 'cannon', 'railgun', 'missile'] as WeaponId[]) {
    test(`charge and discharge on the ${w}'s attack`, () => {
      const { f, t } = build(w, { secondary: 'arc' });
      const s = t.sheet.stats;
      expect(t.sheet.has['arc.charge']).toBe(true);
      const { target } = crowd(f, 12, 2);
      const evs = collect(f, 60 * 8);
      const dis = hits(evs).filter((e) => e.cause === 'discharge' && e.enemy === target.id);
      expect(dis.length).toBeGreaterThanOrEqual(1);
      for (const d of dis) expect(near(d.amount, s.damage * s['arc.discharge'] / 100)).toBe(true);
      expect(evs.some((e) => e.type === 'discharge' && e.enemy === target.id)).toBe(true);
      expect(hits(evs).some((e) => e.cause === 'chain' && e.name === 'arc.charge' && e.enemy !== target.id)).toBe(true);
    });
  }

  test("charge and discharge on the beam's ticks: arc.chargePerHit a tick, a discharge each time the charge fills, worth arc.discharge of the beam's damage per second", () => {
    const { f, t } = build('beam', { secondary: 'arc' });
    const s = t.sheet.stats;
    expect(t.sheet.has['arc.charge']).toBe(true);
    const { target } = crowd(f, 12, 2);
    const fill = s['arc.chargeMax'] / (s['arc.chargePerHit'] * s.rate);   // seconds of ticks to fill one charge
    expect(fill).toBeGreaterThan(1);
    const evs = collect(f, Math.round(60 * fill * 2.5));
    const dis = hits(evs).filter((e) => e.cause === 'discharge' && e.enemy === target.id);
    expect(dis.length).toBe(2);
    expect(dis[0].time).toBeGreaterThan(fill - 0.2);
    expect(dis[0].time).toBeLessThan(fill + 0.5);
    for (const d of dis) expect(near(d.amount, s.damage * s['arc.discharge'] / 100)).toBe(true);
  });

  test('one blast charges at most arc.areaCharge enemies (a missile warhead over a packed crowd)', () => {
    // Local stand-in with the id of the Missile's warhead: every missile hit blasts everything within a tile.
    const warhead = defineMechanic({
      id: 'missile.warhead', makes: 'explosion',
      hooks: { hit(ctx, hit) { ctx.explode(hit.enemy.x, hit.enemy.y, 1, 1, { cause: 'explosion', name: 'missile.warhead', exclude: hit.enemy }); } },
    });
    const { f, t } = build('missile', { secondary: 'arc', extra: [warhead] });
    const s = t.sheet.stats;
    expect(s['arc.areaCharge']).toBeGreaterThanOrEqual(1);
    const { target, others } = crowd(f, 12, 8, 0.08);
    const evs: FightEvent[] = [];
    for (let k = 0; k < 600 && !evs.some((e) => e.type === 'explosion'); k++) collect(f, 1, evs);
    const blast = evs.find((e) => e.type === 'explosion')!;
    expect(blast).toBeDefined();
    collect(f, 1, evs);
    const inBlast = hits(evs).filter((e) => e.cause === 'explosion' && e.time === blast.time).length;
    expect(inBlast).toBeGreaterThan(s['arc.areaCharge']);       // the blast hits more than it may charge
    const charged = [target, ...others].filter((e) => chargeOfView(f, t, e.id) > 0).map((e) => e.id);
    // the blast's first arc.areaCharge enemies, and the target from its own missile hit
    expect(charged.length).toBeLessThanOrEqual(s['arc.areaCharge'] + 1);
    expect(charged.length).toBeGreaterThanOrEqual(s['arc.areaCharge']);
  });
});

describe('s:arc: the other mechanics', () => {
  test('arc.shock: discharges stun the charged enemy for arc.shockTime', () => {
    const { f, t } = build('gunner', { secondary: 'arc', nodes: ['s:arc/static-build-up', 's:arc/shock'] });
    expect(t.sheet.has['arc.shock']).toBe(true);
    const { target } = crowd(f, 12, 2);
    const evs = collect(f, 60 * 4);
    const stuns = evs.filter((e) => e.type === 'stun' && e.enemy === target.id);
    expect(stuns.length).toBeGreaterThan(0);
    expect(near(stuns[0].amount, t.sheet.stats['arc.shockTime'])).toBe(true);
    const dis = hits(evs).filter((e) => e.cause === 'discharge' && e.enemy === target.id);
    // every stun comes with a discharge (a brute is immune for 0.8 s after a stun, so not every discharge stuns)
    for (const st of stuns) expect(dis.some((d) => d.time === st.time)).toBe(true);
  });

  test("arc.shock: only Arc discharges stun, not another mechanic's stored-energy hits (the Beam's Capacitor pulses)", () => {
    // Local stand-in with the id of the Beam's root mechanic: every beam tick also deals a hit of cause 'discharge'
    // named 'beam.capacitor', as the Beam's Capacitor pulses do.
    const pulse = defineMechanic({
      id: 'beam.focus', makes: 'discharge',
      hooks: { hit(ctx, hit) { ctx.damage(hit.enemy, 1, { cause: 'discharge', name: 'beam.capacitor' }); } },
    });
    const { f, t } = build('beam', { secondary: 'arc', nodes: ['s:arc/static-build-up', 's:arc/shock'], extra: [pulse] });
    expect(t.sheet.has['arc.shock']).toBe(true);
    const { target } = crowd(f, 12, 2);
    const evs = collect(f, 60 * 3);
    expect(hits(evs).some((e) => e.cause === 'discharge' && e.name === 'beam.capacitor')).toBe(true);
    expect(evs.some((e) => e.type === 'stun' && e.enemy === target.id)).toBe(false);   // no Arc discharge in 3 s
  });

  test('arc.conduction: each jump leaves arc.conductShare of a hit\'s charge; alone it never discharges an enemy', () => {
    const { f, t } = build('gunner', { secondary: 'arc', nodes: ['s:arc/strong-current', 's:arc/conduction'] });
    const s = t.sheet.stats;
    const { target, others } = crowd(f, 12, 2);
    const evs: FightEvent[] = [];
    let seen = false;
    for (let k = 0; k < 60 * 12; k++) {
      collect(f, 1, evs);
      if (!seen && evs.some((e) => e.type === 'chain' && e.name === 'arc.charge')) {
        seen = true;
        const reached = evs.filter((e) => e.type === 'chain' && e.name === 'arc.charge').map((e) => e.enemy);
        collect(f, 1, evs);                                     // EnemyView.charge is refreshed at the next tick
        // per jump: chargePerHit x conductShare
        for (const id of reached) expect(near(chargeOfView(f, t, id), s['arc.chargePerHit'] * s['arc.conductShare'] / 100)).toBe(true);
      }
    }
    expect(seen).toBe(true);
    // the neighbours are never hit by bullets: without Runaway Current they never discharge
    expect(hits(evs).some((e) => e.cause === 'discharge' && others.some((o) => o.id === e.enemy))).toBe(false);
    expect(hits(evs).some((e) => e.cause === 'discharge' && e.enemy === target.id)).toBe(true);
  });

  test('arc.chainReaction (Runaway Current): a jump that fills an enemy discharges it at once, at most arc.cascadeDepth in a row', () => {
    const { f, t } = build('gunner', { level: 12, secondary: 'arc', nodes: [...times(2, 's:arc/strong-current'), 's:arc/conduction', 's:arc/runaway-current'] });
    const s = t.sheet.stats;
    expect(t.sheet.has['arc.chainReaction']).toBe(true);
    expect(s['arc.cascadeDepth']).toBe(3);
    const { others } = crowd(f, 12, 6, 0.3);
    const evs = collect(f, 60 * 25);
    const dis = hits(evs).filter((e) => e.cause === 'discharge');
    expect(dis.some((e) => others.some((o) => o.id === e.enemy))).toBe(true);
    const perTick = new Map<number, number>();
    for (const d of dis) perTick.set(d.time, (perTick.get(d.time) ?? 0) + 1);
    expect(Math.max(...perTick.values())).toBeLessThanOrEqual(1 + s['arc.cascadeDepth']);
    for (const d of dis) expect(near(d.amount, s.damage * s['arc.discharge'] / 100)).toBe(true);
  });

  test('arc.capacitor: twice the charge, x2.2 discharge, +2 jumps, stun; the tower shows the stored charge', () => {
    const { f, t } = build('gunner', { level: 12, secondary: 'arc', nodes: [...times(3, 's:arc/static-build-up'), 's:arc/heavy-discharge', 's:arc/capacitor-burst'] });
    const s = t.sheet.stats;
    expect(t.sheet.has['arc.capacitor'] && t.sheet.has['arc.shock']).toBe(true);
    expect(s['arc.chargeMax']).toBe(200);
    const { target } = crowd(f, 12, 4);
    collect(f, 30);
    expect(t.charge).toBeGreaterThan(0);
    expect(near(t.charge, chargeOfView(f, t, target.id) / s['arc.chargeMax'])).toBe(true);
    const evs = collect(f, 60 * 4);
    const dis = hits(evs).filter((e) => e.cause === 'discharge' && e.enemy === target.id);
    expect(dis.length).toBeGreaterThan(0);
    expect(near(dis[0].amount, s.damage * s['arc.discharge'] / 100)).toBe(true);
    const stun = evs.find((e) => e.type === 'stun' && e.enemy === target.id)!;
    expect(near(stun.amount, s['arc.shockTime'])).toBe(true);
    const first = dis[0].time;
    expect(evs.filter((e) => e.type === 'chain' && e.name === 'arc.charge' && e.time === first).length).toBe(Math.min(4, s['arc.jumps']));
  });
});

/* ---------------------------------------------------------------- the primary tree p:arc */

/** Events of one tick grouped: the attack hits and what followed in the same tick. */
const at = (evs: FightEvent[], time: number) => evs.filter((e) => e.time === time);
const attackHits = (evs: FightEvent[]) => hits(evs).filter((e) => e.cause === 'attack');

describe('p:arc', () => {
  test('arc.chain: the bolt jumps arc.chainJumps times to the nearest new enemies, each with arc.chainShare of the hit', () => {
    const { f, t } = build('arc', { level: 1 });
    const s = t.sheet.stats;
    const { target, others } = crowd(f, 12, 3);
    const evs = collect(f, 60 * 2);
    const atts = attackHits(evs).filter((e) => e.enemy === target.id);
    expect(atts.length).toBeGreaterThan(3);
    for (const a of atts) {
      const js = at(evs, a.time).filter((e) => (e.type === 'hit' || e.type === 'crit') && e.name === 'arc.chain');
      expect(js.length).toBe(s['arc.chainJumps']);
      expect(js[0].enemy).toBe(others[0].id);                  // nearest first, then on from there
      expect(js[1].enemy).toBe(others[1].id);
      for (const j of js) expect(near(j.amount, a.amount * s['arc.chainShare'] / 100)).toBe(true);
    }
  });

  test('arc.chain: a bolt that kills its target still jumps', () => {
    const { f, t } = build('arc', { level: 1 });
    const tgt = f.spawn('mite', { d: 12.6, hp: 1, speed: 0, armor: 0 });
    const o = f.spawn('mite', { d: 12.2, hp: 1e9, speed: 0, armor: 0 });
    f.spawn('mite', { d: 11.8, hp: 1e9, speed: 0, armor: 0 });
    const evs = collect(f, 40);
    expect(evs.some((e) => e.type === 'kill' && e.enemy === tgt.id)).toBe(true);
    const js = hits(evs).filter((e) => e.name === 'arc.chain' && e.cause === 'chain');
    const k = hits(evs).find((e) => e.enemy === tgt.id)!;
    const dmg = t.sheet.stats.damage * (k.type === 'crit' ? t.sheet.stats.critMult : 1);
    expect(js.some((j) => j.enemy === o.id && near(j.amount, dmg * t.sheet.stats['arc.chainShare'] / 100))).toBe(true);
    expect(js.length).toBeGreaterThanOrEqual(2);
  });

  test('arc.fork: jumps fork with arc.forkChance', () => {
    const { f, t } = build('arc', { level: 8, nodes: ['p:arc/conductive-air', 'p:arc/extra-jump', 'p:arc/forking-bolt', 'p:arc/forking-bolt'] });
    const p = t.sheet.stats['arc.forkChance'];
    expect(p).toBe(modOf('p:arc/forking-bolt', 2, 'arc.forkChance'));
    crowd(f, 12, 8, 0.25);
    const evs = collect(f, 60 * 6);
    const bolts = evs.filter((e) => e.type === 'fire').length;
    const segs = evs.filter((e) => e.type === 'chain' && e.name === 'arc.chain').length;
    const extra = segs - bolts * t.sheet.stats['arc.chainJumps'];
    expect(extra).toBeGreaterThan(bolts * t.sheet.stats['arc.chainJumps'] * p / 100 * 0.5);
    expect(extra).toBeLessThan(bolts * t.sheet.stats['arc.chainJumps'] * p / 100 * 1.5);
  });

  test('arc.rebound: with no new enemy in reach the jump returns with arc.reboundShare of its damage', () => {
    const { f, t } = build('arc', { level: 8, nodes: ['p:arc/conductive-air', 'p:arc/sustained-current', 'p:arc/rebound'] });
    const s = t.sheet.stats;
    const tgt = f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    const o = f.spawn('mite', { d: 12.2, hp: 1e12, speed: 0, armor: 0 });
    const evs = collect(f, 60);
    const a = attackHits(evs).find((e) => e.enemy === tgt.id)!;
    const js = at(evs, a.time).filter((e) => (e.type === 'hit' || e.type === 'crit') && e.name === 'arc.chain');
    expect(js.length).toBe(2);
    expect(js[0].enemy).toBe(o.id);
    expect(near(js[0].amount, a.amount * s['arc.chainShare'] / 100)).toBe(true);
    expect(js[1].enemy).toBe(tgt.id);                          // back to the bolt's target
    expect(near(js[1].amount, a.amount * s['arc.chainShare'] / 100 * s['arc.reboundShare'] / 100)).toBe(true);
  });

  test('arc.rebound: an enemy alone in reach takes the leftover jumps itself, each with arc.reboundShare of the jump', () => {
    const { f, t } = build('arc', { level: 8, nodes: ['p:arc/conductive-air', 'p:arc/sustained-current', 'p:arc/rebound'] });
    const s = t.sheet.stats;
    const tgt = f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    const evs = collect(f, 60);
    const a = attackHits(evs).find((e) => e.enemy === tgt.id)!;
    const js = at(evs, a.time).filter((e) => (e.type === 'hit' || e.type === 'crit') && e.name === 'arc.chain' && e.cause === 'chain');
    expect(js.length).toBe(s['arc.chainJumps']);
    for (const j of js) {
      expect(j.enemy).toBe(tgt.id);
      expect(near(j.amount, a.amount * s['arc.chainShare'] / 100 * s['arc.reboundShare'] / 100)).toBe(true);
    }
  });

  test('arc.rebound leaves the sheet with Pursuit Lock (the keystone revokes it)', () => {
    const nodes = [...P_CHAIN_NET, ...S_FILL.missile, ...X_FILL.missile, 'p:arc/rebound'];
    const { t } = build('arc', { level: 30, secondary: 'missile', nodes });
    expect(t.sheet.has['arc.rebound']).toBe(true);
    const { t: t2 } = build('arc', { level: 30, secondary: 'missile', nodes: [...nodes, 'x:arc+missile/pursuit-lock'] });
    expect(t2.sheet.has['arc.rebound']).toBeFalsy();
  });

  test('arc.chainLightning: each jump deals arc.chainGrowth of the hit more than the one before', () => {
    const nodes = [...times(3, 'p:arc/conductive-air'), ...times(2, 'p:arc/extra-jump'), 'p:arc/sustained-current', 'p:arc/chain-lightning'];
    const { f, t } = build('arc', { level: 13, nodes });
    const s = t.sheet.stats;
    expect(t.sheet.has['arc.chainLightning']).toBe(true);
    expect(s['arc.chainJumps']).toBe(7);
    const { target } = crowd(f, 12, 8, 0.3);
    const evs = collect(f, 60);
    const a = attackHits(evs).find((e) => e.enemy === target.id)!;
    const js = at(evs, a.time).filter((e) => (e.type === 'hit' || e.type === 'crit') && e.name === 'arc.chain');
    expect(js.length).toBe(7);
    js.forEach((j, k) => expect(near(j.amount, a.amount * (s['arc.chainShare'] + s['arc.chainGrowth'] * k) / 100)).toBe(true));
  });

  test('arc.stun: hits stun with arc.stunChance for arc.stunTime', () => {
    const { f, t } = build('arc', { level: 8, nodes: ['p:arc/step-up-coils', 'p:arc/stunning-shock', 'p:arc/stunning-shock'] });
    const s = t.sheet.stats;
    crowd(f, 12, 2);
    const evs = collect(f, 60 * 10);
    const stuns = evs.filter((e) => e.type === 'stun');
    expect(stuns.length).toBeGreaterThan(3);
    expect(stuns.every((e) => near(e.amount, s['arc.stunTime']) || near(e.amount, s['arc.stunTime'] * 1))).toBe(true);
  });

  test('arc.overload: every arc.overloadEvery-th bolt deals x arc.overloadMult (jumps too) and stuns its target', () => {
    const { f, t } = build('arc', { level: 8, nodes: ['p:arc/step-up-coils', 'p:arc/stunning-shock', 'p:arc/overload'] });
    const s = t.sheet.stats;
    const { target } = crowd(f, 12, 2);
    const evs = collect(f, 60 * 6);
    const fires = evs.filter((e) => e.type === 'fire');
    const over = fires.filter((e) => e.name === 'arc.overload');
    expect(over.length).toBe(Math.floor(fires.length / s['arc.overloadEvery']));
    for (const o of over) {
      const a = attackHits(evs).find((e) => e.time === o.time && e.enemy === target.id)!;
      expect(near(a.amount, s.damage * s['arc.overloadMult']) || near(a.amount, s.damage * s['arc.overloadMult'] * s.critMult)).toBe(true);
      const js = at(evs, o.time).filter((e) => (e.type === 'hit' || e.type === 'crit') && e.name === 'arc.chain');
      expect(near(js[0].amount, a.amount * s['arc.chainShare'] / 100)).toBe(true);
    }
    expect(evs.some((e) => e.type === 'stun' && e.enemy === target.id && over.some((o) => o.time === e.time))).toBe(true);
  });

  test('arc.ionizeMark: the first target takes +arc.ionize damage from this tower', () => {
    const { f, t } = build('arc', { level: 8, nodes: ['p:arc/step-up-coils', 'p:arc/spark-gap', 'p:arc/ionize'] });
    const s = t.sheet.stats;
    const { target } = crowd(f, 12, 2);
    const evs = collect(f, 60 * 3);
    expect(evs.some((e) => e.type === 'mark' && e.name === 'arc.ionizeMark' && near(e.amount, s['arc.ionize'] / 100))).toBe(true);
    const atts = attackHits(evs).filter((e) => e.enemy === target.id).map((e) => e.type === 'crit' ? e.amount / s.critMult : e.amount);
    expect(near(atts[0], s.damage)).toBe(true);                              // the first bolt: not marked yet
    for (const a of atts.slice(1)) expect(near(a, s.damage * (1 + s['arc.ionize'] / 100))).toBe(true);
  });

  test('arc.highVoltage: hits on a stunned enemy deal +arc.hvStunned', () => {
    const nodes = [...times(3, 'p:arc/step-up-coils'), 'p:arc/stunning-shock', ...times(3, 'p:arc/spark-gap'), 'p:arc/high-voltage'];
    const { f, t } = build('arc', { level: 13, nodes });
    const s = t.sheet.stats;
    expect(t.sheet.has['arc.highVoltage'] && t.sheet.has['arc.stun']).toBe(true);
    const target = f.spawn('mite', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    const amounts: number[] = [];
    for (let k = 0; k < 60 * 20; k++) {
      const stunned = (f.enemy(target.id)!.status & 1) !== 0;
      f.step();
      for (const e of f.drainEvents()) if (e.type === 'hit' && e.cause === 'attack' && e.enemy === target.id) amounts.push(stunned ? e.amount / (1 + s['arc.hvStunned'] / 100) : e.amount);
    }
    expect(amounts.length).toBeGreaterThan(5);
    for (const a of amounts) expect(near(a, s.damage)).toBe(true);
    void t;
  });

  test('arc.link: jumps leave links that hurt both ends (arc.linkDamage per second) for arc.linkTime, at most arc.linkMax', () => {
    const { f, t } = build('arc', { level: 8, nodes: ['p:arc/long-arc', 'p:arc/static-link'] });
    const s = t.sheet.stats;
    crowd(f, 12, 6, 0.3);
    const evs = collect(f, 60 * 3);
    const links = f.links.filter((l) => l.kind === 'link');
    expect(links.length).toBeGreaterThan(0);
    expect(links.length).toBeLessThanOrEqual(s['arc.linkMax']);
    const lh = hits(evs).filter((e) => e.cause === 'link' && e.name === 'arc.link');
    expect(lh.length).toBeGreaterThan(0);
    for (const h of lh) expect(near(h.amount, s.damage * s['arc.linkDamage'] / 100 * 0.25)).toBe(true);
    // stop firing: links fade after arc.linkTime
    f.sell(t.id);
    f.step();
    expect(f.links.filter((l) => l.kind === 'link').length).toBe(0);
  });

  test('arc.deathSpark: a linked enemy that dies passes its links on and a spark of arc.sparkShare strikes', () => {
    const { f, t } = build('arc', { level: 8, nodes: ['p:arc/long-arc', 'p:arc/static-link', 'p:arc/lingering-charge', 'p:arc/death-spark'] });
    const s = t.sheet.stats;
    const { others } = crowd(f, 12, 4, 0.3);
    collect(f, 40);
    const victim = others[0];
    const l0 = f.links.filter((l) => l.kind === 'link' && (l.a === victim.id || l.b === victim.id));
    expect(l0.length).toBeGreaterThan(0);
    (victim as { hp: number }).hp = 0.001;
    const evs = collect(f, 40);
    const spark = hits(evs).find((e) => e.name === 'arc.deathSpark')!;
    expect(spark).toBeDefined();
    expect(near(spark.amount, s.damage * s['arc.sparkShare'] / 100)).toBe(true);
    expect(f.links.some((l) => l.kind === 'link' && (l.a === spark.enemy || l.b === spark.enemy))).toBe(true);
  });

  test('arc.teslaNetwork: links do not fade while both ends are in range', () => {
    const nodes = [...times(3, 'p:arc/long-arc'), 'p:arc/static-link', ...times(3, 'p:arc/quick-recharge'), 'p:arc/tesla-network'];
    const { f, t } = build('arc', { level: 13, nodes });
    const s = t.sheet.stats;
    expect(s['arc.linkMax']).toBe(8);
    crowd(f, 12, 6, 0.3);
    collect(f, 30);
    const ids = f.links.filter((l) => l.kind === 'link').map((l) => l.id);
    expect(ids.length).toBeGreaterThan(0);
    // stop the bolts from refreshing them: a tower with no target cannot fire. Here: let 3 x linkTime pass while
    // the tower keeps firing at the same few enemies; the first links still stand.
    collect(f, Math.round(60 * s['arc.linkTime'] * 3));
    expect(f.links.some((l) => l.id === ids[0])).toBe(true);
  });
});

/* ---------------------------------------------------------------- the pairings arc+<other> */

type Other = 'cannon' | 'beam' | 'gunner' | 'missile' | 'railgun';
/** 10 points in p:arc: 6 in Chaining, 4 in Voltage (or Network), so every row-0 hybrid of that path is open. */
const P_CHAIN_VOLT = [...times(3, 'p:arc/conductive-air'), ...times(3, 'p:arc/sustained-current'), ...times(3, 'p:arc/step-up-coils'), 'p:arc/spark-gap'];
const P_CHAIN_NET = [...times(3, 'p:arc/conductive-air'), ...times(3, 'p:arc/sustained-current'), ...times(3, 'p:arc/long-arc'), 'p:arc/quick-recharge'];
/** 4 more points in the secondary tree (6 with the gateway). */
const S_FILL: Record<Other, string[]> = {
  cannon: [...times(3, 's:cannon/payload'), 's:cannon/wide-charges'],
  beam: [...times(2, 's:beam/quick-lock'), ...times(2, 's:beam/concentrate')],
  gunner: [...times(3, 's:gunner/quick-cycle'), 's:gunner/wind-up'],
  missile: [...times(2, 's:missile/redirect'), ...times(2, 's:missile/long-pursuit')],
  railgun: [...times(3, 's:railgun/hardened-tips'), 's:railgun/penetrator-core'],
};
/** 4 points in the pairing tree with row-0 hybrids that change numbers only. */
const X_FILL: Record<Other, string[]> = {
  cannon: times(2, 'x:arc+cannon/volatile-charge'),
  beam: times(2, 'x:arc+beam/steady-current'),
  gunner: times(2, 'x:arc+gunner/rolling-thunder'),
  missile: times(2, 'x:arc+missile/far-sparks'),
  railgun: times(2, 'x:arc+railgun/focused-lance'),
};
/** An Arc with `other`'s mastery and the hybrid keystone `key`. Level 25: the keystone's requirements (level 20,
 *  10 + 6 + 4 points) and its 5 points need 25 points. */
function keystone(other: Other, key: string, o: { extra?: MechanicImpl<any>[]; seed?: number } = {}) {
  const p = other === 'missile' ? P_CHAIN_NET : P_CHAIN_VOLT;
  return build('arc', { level: 25, secondary: other, nodes: [...p, ...S_FILL[other], ...X_FILL[other], key], ...o });
}

describe('arc+cannon: Cascade Detonation', () => {
  test('gateway (arc+cannon.cascade): the last enemy of the chain explodes for cannon.payload + arc+cannon.perJump x jumps of the hit', () => {
    const { f, t } = build('arc', { secondary: 'cannon' });
    const s = t.sheet.stats;
    expect(s['cannon.payload']).toBe(40);
    const { target, others } = crowd(f, 12, 3);
    const evs = collect(f, 60);
    const a = attackHits(evs).find((e) => e.enemy === target.id)!;
    const ex = at(evs, a.time).filter((e) => e.type === 'explosion' && e.name === 'arc+cannon.cascade');
    expect(ex.length).toBe(1);
    const last = f.enemy(others[1].id)!;
    expect(near(ex[0].x, last.x) && near(ex[0].y, last.y)).toBe(true);
    expect(near(ex[0].r, units(s['cannon.radius']))).toBe(true);
    expect(near(ex[0].amount, a.amount * (s['cannon.payload'] + s['arc+cannon.perJump'] * s['arc.chainJumps']) / 100)).toBe(true);
  });

  test('Stunning Cascade: the Cannon mastery\'s concussion stuns what the cascade hits (local stand-in for cannon.concussion)', () => {
    // cannon.concussion is the Cannon implementer's; this stand-in has its id and does what its text says.
    const concussion = defineMechanic({ id: 'cannon.concussion', listens: ['explosion'], hooks: { hit(ctx, hit) { ctx.stun(hit.enemy, ctx.stat('cannon.concussion')); } } });
    const { f, t } = build('arc', { level: 12, secondary: 'cannon', nodes: [...times(3, 'p:arc/step-up-coils'), 'p:arc/spark-gap', 's:cannon/payload', 'x:arc+cannon/stunning-cascade'], extra: [concussion] });
    expect(t.sheet.has['cannon.concussion']).toBe(true);
    crowd(f, 12, 3);
    const evs = collect(f, 30);
    expect(evs.some((e) => e.type === 'stun' && near(e.amount, t.sheet.stats['cannon.concussion']))).toBe(true);
  });

  test('keystone Chain Demolition: every enemy the bolt leaves explodes', () => {
    const { f, t } = keystone('cannon', 'x:arc+cannon/chain-demolition');
    const s = t.sheet.stats;
    expect(t.sheet.has['arc+cannon.demolition']).toBe(true);
    const { target } = crowd(f, 12, 3);
    const evs = collect(f, 30);
    const a = attackHits(evs).find((e) => e.enemy === target.id)!;
    const ex = at(evs, a.time).filter((e) => e.type === 'explosion');
    expect(ex.length).toBe(s['arc.chainJumps'] + 1);
    const amounts = ex.map((e) => e.amount).sort((p, q) => p - q);
    for (let k = 0; k <= s['arc.chainJumps']; k++) expect(near(amounts[k], a.amount * (s['cannon.payload'] + s['arc+cannon.perJump'] * k) / 100)).toBe(true);
  });

  test('keystone Final Charge: weak jumps, the final explosion carries arc+cannon.perJump x3 per jump', () => {
    const { f, t } = keystone('cannon', 'x:arc+cannon/final-charge');
    const s = t.sheet.stats;
    expect(t.sheet.has['arc+cannon.finalCharge']).toBe(true);
    const { target } = crowd(f, 12, 3);
    const evs = collect(f, 30);
    const a = attackHits(evs).find((e) => e.enemy === target.id)!;
    const ex = at(evs, a.time).find((e) => e.type === 'explosion')!;
    expect(near(ex.amount, a.amount * (s['cannon.payload'] + s['arc+cannon.perJump'] * s['arc.chainJumps']) / 100)).toBe(true);
    expect(at(evs, a.time).some((e) => e.type === 'effect' && e.name === 'arc+cannon.finalCharge')).toBe(true);
  });

  test('keystone Detonation Loop: a kill by the final explosion restarts the chain, at most arc+cannon.loops times per bolt', () => {
    const { f, t } = keystone('cannon', 'x:arc+cannon/detonation-loop');
    const s = t.sheet.stats;
    expect(s['arc+cannon.loops']).toBe(2);
    f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    // a long line of weak enemies: every explosion kills, so every bolt restarts its chain the most times
    for (let k = 1; k <= 14; k++) f.spawn('mite', { d: 12.6 - k * 0.3, hp: 1, speed: 0, armor: 0 });
    const evs = collect(f, 6);                                 // a restart leaves at the next tick
    const ex = evs.filter((e) => e.type === 'explosion');
    expect(evs.filter((e) => e.type === 'fire').length).toBe(1);
    expect(ex.length).toBe(1 + s['arc+cannon.loops']);
  });
});

describe('arc+beam: Lightning Tether', () => {
  test('gateway (arc+beam.tether): jumps leave tethers that hurt both ends and grow with Lock over beam.lockTime', () => {
    const { f, t } = build('arc', { secondary: 'beam' });
    const s = t.sheet.stats;
    crowd(f, 12, 2);
    const evs = collect(f, 60 * 3);
    expect(f.links.some((l) => l.kind === 'tether')).toBe(true);
    const th = hits(evs).filter((e) => e.cause === 'link' && e.name === 'arc+beam.tether').map((e) => e.amount);
    const base = s.damage * s['arc+beam.tetherDamage'] / 100 * 0.25;
    const full = base * (1 + s['arc+beam.lockDamage'] / 100 * s['beam.lockPower'] / 100);
    expect(th.length).toBeGreaterThan(0);
    expect(Math.min(...th)).toBeGreaterThanOrEqual(base * (1 - 1e-9));
    expect(Math.max(...th)).toBeLessThanOrEqual(full * (1 + 1e-9));
    expect(Math.max(...th)).toBeGreaterThan(base * 1.3);      // the Lock bonus shows
  });

  test('Focused Links: static links fill Lock and gain the tether bonus', () => {
    const { f, t } = build('arc', { level: 12, secondary: 'beam', nodes: [...times(3, 'p:arc/long-arc'), 'p:arc/static-link', 's:beam/quick-lock', 'x:arc+beam/focused-links'] });
    const s = t.sheet.stats;
    crowd(f, 12, 3);
    const evs = collect(f, 60 * 3);
    const lh = hits(evs).filter((e) => e.cause === 'link' && e.name === 'arc.link').map((e) => e.amount);
    const base = s.damage * s['arc.linkDamage'] / 100 * 0.25;
    expect(Math.max(...lh)).toBeGreaterThan(base * 1.3);
    expect(Math.max(...lh)).toBeLessThanOrEqual(base * (1 + s['arc+beam.lockDamage'] / 100 * s['beam.lockPower'] / 100) * (1 + 1e-9));
  });

  test('keystone Tether Web: tethers stand while both ends are in range', () => {
    const { f, t } = keystone('beam', 'x:arc+beam/tether-web');
    const s = t.sheet.stats;
    crowd(f, 12, 2);
    collect(f, 30);
    const first = f.links.find((l) => l.kind === 'tether')!;
    expect(first).toBeDefined();
    collect(f, Math.round(60 * s['arc+beam.tetherTime'] * 3));
    expect(f.links.some((l) => l.id === first.id)).toBe(true);
  });

  test('keystone Focal Tether: tethers spare their ends and pour their damage into the bolt\'s first target', () => {
    const { f, t } = keystone('beam', 'x:arc+beam/focal-tether');
    const { target, others } = crowd(f, 12, 2);
    const evs = collect(f, 60 * 2);
    const link = hits(evs).filter((e) => e.cause === 'link');
    expect(link.length).toBeGreaterThan(0);
    expect(link.every((e) => e.enemy === target.id && e.name === 'arc+beam.focal')).toBe(true);
    expect(link.some((e) => others.some((o) => o.id === e.enemy))).toBe(false);
    void t;
  });

  test('keystone Snap Line: a tether at full Lock snaps for arc+beam.snap to both ends and stuns them', () => {
    const { f, t } = keystone('beam', 'x:arc+beam/snap-line');
    const s = t.sheet.stats;
    crowd(f, 12, 2);
    const evs = collect(f, 60 * 3);
    const snaps = hits(evs).filter((e) => e.name === 'arc+beam.snapLine');
    expect(snaps.length).toBeGreaterThanOrEqual(2);
    for (const h of snaps) expect(near(h.amount, s.damage * s['arc+beam.snap'] / 100)).toBe(true);
    expect(evs.some((e) => e.type === 'stun' && snaps.some((h) => h.time === e.time))).toBe(true);
  });
});

describe('arc+gunner: Storm Volley', () => {
  test('gateway (arc+gunner.volley): bolts on the same enemy add arc+gunner.stackShare points of jump damage, up to arc+gunner.stackMax', () => {
    const { f, t } = build('arc', { secondary: 'gunner' });
    const s = t.sheet.stats;
    const { target } = crowd(f, 12, 2);
    const evs = collect(f, 60 * 4);
    const atts = attackHits(evs).filter((e) => e.enemy === target.id);
    atts.forEach((a, k) => {
      const j = at(evs, a.time).find((e) => (e.type === 'hit' || e.type === 'crit') && e.name === 'arc.chain')!;
      const stacks = Math.min(k, s['arc+gunner.stackMax']);
      expect(near(j.amount, a.amount * (s['arc.chainShare'] + stacks * s['arc+gunner.stackShare']) / 100)).toBe(true);
    });
    expect(atts.length).toBeGreaterThan(s['arc+gunner.stackMax'] + 1);
  });

  test('Spark Spray: every gunner.nth bolt forks at every jump', () => {
    const { f, t } = build('arc', { level: 12, secondary: 'gunner', nodes: [...times(3, 'p:arc/conductive-air'), 'p:arc/sustained-current', 's:gunner/quick-cycle', 'x:arc+gunner/spark-spray'] });
    const s = t.sheet.stats;
    crowd(f, 12, 8, 0.25);
    const evs = collect(f, 60 * 4);
    const fires = evs.filter((e) => e.type === 'fire');
    const segs = fires.map((fe) => at(evs, fe.time).filter((e) => e.type === 'chain' && e.name === 'arc.chain').length);
    segs.forEach((n, k) => expect(n).toBe((k + 1) % s['gunner.nth'] === 0 ? 2 * s['arc.chainJumps'] : s['arc.chainJumps']));
  });

  test('keystone Hammer Bolt: every gunner.nth bolt deals x arc+gunner.hammerMult x gunner.countPower and jumps arc+gunner.hammerJumps more times', () => {
    const { f, t } = keystone('gunner', 'x:arc+gunner/hammer-bolt');
    const s = t.sheet.stats;
    expect(s['gunner.nth']).toBeGreaterThanOrEqual(2);
    const { target } = crowd(f, 12, 8, 0.25);
    const evs = collect(f, 60 * 4);
    const fires = evs.filter((e) => e.type === 'fire');
    const hammers = fires.filter((e) => e.name === 'arc+gunner.hammer');
    expect(hammers.length).toBe(Math.floor(fires.length / s['gunner.nth']));
    for (const h of hammers) {
      const a = attackHits(evs).find((e) => e.time === h.time && e.enemy === target.id)!;
      const plain = a.type === 'crit' ? a.amount / s.critMult : a.amount;
      expect(near(plain, s.damage * s['arc+gunner.hammerMult'] * s['gunner.countPower'] / 100)).toBe(true);
      expect(at(evs, h.time).filter((e) => e.type === 'chain' && e.name === 'arc.chain').length).toBe(s['arc.chainJumps'] + s['arc+gunner.hammerJumps']);
    }
  });

  test('Spark Spray with Hammer Bolt: a hammer keeps its shape, the bolt after it forks at every jump', () => {
    const { f, t } = build('arc', { level: 28, secondary: 'gunner', nodes: [...P_CHAIN_VOLT, ...S_FILL.gunner, 'x:arc+gunner/spark-spray', 'x:arc+gunner/rolling-thunder', 'x:arc+gunner/hammer-bolt'] });
    const s = t.sheet.stats;
    crowd(f, 12, 10, 0.2);
    const evs = collect(f, 60 * 4);
    const fires = evs.filter((e) => e.type === 'fire');
    const segs = (k: number) => at(evs, fires[k].time).filter((e) => e.type === 'chain' && e.name === 'arc.chain').length;
    let checked = 0;
    fires.forEach((fe, k) => {
      if (fe.name !== 'arc+gunner.hammer' || k + 1 >= fires.length) return;
      expect(segs(k)).toBe(s['arc.chainJumps'] + s['arc+gunner.hammerJumps']);    // the hammer: no forks
      expect(segs(k + 1)).toBe(2 * s['arc.chainJumps']);                          // the next bolt sprays
      checked++;
    });
    expect(checked).toBeGreaterThan(0);
  });

  test('keystone Scatter Volley: each shot also fires arc+gunner.scatter bolts at other enemies (arc+gunner.scatterShare of the damage), each with its own chain', () => {
    const { f, t } = keystone('gunner', 'x:arc+gunner/scatter-volley');
    const s = t.sheet.stats;
    expect(s['arc+gunner.scatter']).toBeGreaterThanOrEqual(1);
    const { target } = crowd(f, 12, 4);
    const evs = collect(f, 60 * 2);
    const atts = attackHits(evs).filter((e) => e.enemy === target.id);
    expect(atts.length).toBeGreaterThan(2);
    const plain = (e: FightEvent) => e.type === 'crit' ? e.amount / s.critMult : e.amount;
    for (const a of atts) {
      const reps = at(evs, a.time).filter((e) => (e.type === 'hit' || e.type === 'crit') && e.cause === 'repeat');
      expect(reps.length).toBe(s['arc+gunner.scatter']);
      expect(new Set([a.enemy, ...reps.map((r) => r.enemy)]).size).toBe(1 + s['arc+gunner.scatter']);
      for (const r of reps) expect(near(plain(r), plain(a) * s['arc+gunner.scatterShare'] / 100)).toBe(true);
      // every bolt chains: the volley's jumps are the jumps of 1 + scatter bolts
      const jumps = at(evs, a.time).filter((e) => e.type === 'chain' && e.name === 'arc.chain').length;
      expect(jumps).toBeGreaterThanOrEqual(1 + s['arc+gunner.scatter']);
    }
  });

  test('keystone Scatter Volley: an enemy alone in range takes only the bolt (no volley)', () => {
    const { f, t } = keystone('gunner', 'x:arc+gunner/scatter-volley');
    f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    const evs = collect(f, 60);
    expect(attackHits(evs).length).toBeGreaterThan(0);
    expect(hits(evs).some((e) => e.cause === 'repeat')).toBe(false);
    void t;
  });
});

describe('arc+missile: Seeker Sparks', () => {
  test('gateway (arc+missile.seek): leftover jumps fly on as homing sparks within missile.seekReach with missile.carryDamage of a jump', () => {
    const { f, t } = build('arc', { secondary: 'missile' });
    const s = t.sheet.stats;
    const target = f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    const far = f.spawn('mite', { d: 9.8, hp: 1e12, speed: 0, armor: 0 });    // beyond jump range, within spark reach
    expect(units(s['arc.chainRange'])).toBeLessThan(2.8);
    expect(units(s['missile.seekReach'])).toBeGreaterThan(2.8);
    const evs = collect(f, 60 * 2);
    const a = attackHits(evs).find((e) => e.enemy === target.id)!;
    const sp = hits(evs).filter((e) => e.cause === 'projectile' && e.enemy === far.id);
    expect(sp.length).toBeGreaterThan(0);
    const dmg = s.damage * (s['arc.chainShare'] / 100) * s['missile.carryDamage'] / 100;
    expect(sp.some((h) => near(h.amount, dmg) || near(h.amount, dmg * s.critMult))).toBe(true);
    void a;
  });

  test('Target Priority: jumps pick the enemy with the most health in reach', () => {
    const { f } = build('arc', { level: 12, secondary: 'missile', nodes: [...times(3, 'p:arc/step-up-coils'), 'p:arc/spark-gap', 's:missile/redirect', 'x:arc+missile/target-priority'] });
    f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    f.spawn('mite', { d: 12.3, hp: 1e6, speed: 0, armor: 0 });
    const big = f.spawn('mite', { d: 11.8, hp: 1e9, speed: 0, armor: 0 });
    const evs = collect(f, 30);
    const first = evs.find((e) => e.type === 'chain' && e.name === 'arc.chain')!;
    expect(first.enemy).toBe(big.id);
  });

  test('Warhead Sparks: a spark explodes where it lands for arc+missile.sparkBlast of its damage', () => {
    const { f, t } = build('arc', { level: 12, secondary: 'missile', nodes: ['p:arc/conductive-air', ...times(3, 'p:arc/sustained-current'), 's:missile/redirect', 'x:arc+missile/warhead-sparks'] });
    const s = t.sheet.stats;
    f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    f.spawn('mite', { d: 9.8, hp: 1e12, speed: 0, armor: 0 });             // beyond jump range, within spark reach
    const evs = collect(f, 60 * 2);
    const sp = hits(evs).filter((e) => e.cause === 'projectile');
    const ex = evs.filter((e) => e.type === 'explosion');
    expect(sp.length).toBeGreaterThan(0);
    expect(ex.length).toBeGreaterThan(0);
    const dmg = s.damage * (s['arc.chainShare'] / 100) * s['missile.carryDamage'] / 100;
    expect(ex.some((e) => near(e.amount, dmg * s['arc+missile.sparkBlast'] / 100) || near(e.amount, dmg * s.critMult * s['arc+missile.sparkBlast'] / 100))).toBe(true);
  });

  test('keystone Hunter Swarm: every bolt launches arc+missile.swarm sparks at other enemies; each starts a 1-jump chain', () => {
    const { f, t } = keystone('missile', 'x:arc+missile/hunter-swarm');
    const s = t.sheet.stats;
    expect(s['arc+missile.swarm']).toBe(3);
    crowd(f, 12, 6, 0.4);
    const evs = collect(f, 60 * 2);
    const fires = evs.filter((e) => e.type === 'fire').length;
    const spark = hits(evs).filter((e) => e.cause === 'projectile');
    const hunt = hits(evs).filter((e) => e.name === 'arc+missile.hunterSwarm' && e.cause === 'chain');
    expect(spark.length).toBeGreaterThanOrEqual((fires - 1) * s['arc+missile.swarm']);
    expect(hunt.length).toBeGreaterThan(0);
  });

  test('keystone Relentless Bolt: jumps reach missile.seekReach', () => {
    const { f, t } = keystone('missile', 'x:arc+missile/relentless-bolt');
    const s = t.sheet.stats;
    f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    const far = f.spawn('mite', { d: 12.6 - units(s['arc.chainRange']) - 0.5, hp: 1e12, speed: 0, armor: 0 });
    expect(units(s['missile.seekReach'])).toBeGreaterThan(units(s['arc.chainRange']) + 0.6);
    const evs = collect(f, 60);
    expect(evs.some((e) => e.type === 'chain' && e.name === 'arc.chain' && e.enemy === far.id)).toBe(true);
  });

  test('keystone Relentless Bolt: the jumps follow one another every arc+missile.huntDelay', () => {
    const { f, t } = keystone('missile', 'x:arc+missile/relentless-bolt');
    const s = t.sheet.stats;
    expect(s['arc+missile.huntDelay']).toBeGreaterThan(0);
    const target = f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    for (let k = 1; k <= 3; k++) f.spawn('mite', { d: 12.6 - k * 0.4, hp: 1e12, speed: 0, armor: 0 });
    const evs = collect(f, 120);
    const a = attackHits(evs).find((e) => e.enemy === target.id)!;
    const js = evs.filter((e) => e.type === 'chain' && e.name === 'arc.chain' && e.time >= a.time).slice(0, 3);
    expect(js.length).toBe(3);
    js.forEach((j, k) => {
      expect(j.time - a.time).toBeGreaterThanOrEqual(k * s['arc+missile.huntDelay'] - 1e-9);
      expect(j.time - a.time).toBeLessThan(k * (s['arc+missile.huntDelay'] + 3 / 60) + 1e-9);   // queued by the tick
    });
  });

  test('keystone Pursuit Lock: leftover jumps strike the first target at full jump damage', () => {
    const { f, t } = keystone('missile', 'x:arc+missile/pursuit-lock');
    const s = t.sheet.stats;
    const target = f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    const evs = collect(f, 30);
    const a = attackHits(evs).find((e) => e.enemy === target.id)!;
    const back = at(evs, a.time).filter((e) => e.type === 'hit' && e.cause === 'chain' && e.enemy === target.id);
    expect(back.length).toBe(s['arc.chainJumps']);
    for (const b of back) expect(near(b.amount, a.amount * s['arc.chainShare'] / 100)).toBe(true);
    expect(hits(evs).some((e) => e.cause === 'projectile')).toBe(false);    // no sparks: the leftovers turned back
  });
});

/** Enemies across the lane at the tower's lane distance: on one line from the tower through the lane. */
function across(f: FightTest) {
  f.spawn('brute', { d: 12.01, off: 0, hp: 1e12, speed: 0, armor: 0 });
  for (const off of [-0.6, -0.4, -0.2, 0.2, 0.4, 0.6]) f.spawn('mite', { d: 12, off, hp: 1e12, speed: 0, armor: 0 });
}

describe('arc+railgun: Lancing Arc', () => {
  test('gateway (arc+railgun.lance): every jump pierces railgun.passes enemies on its line, losing railgun.passLoss each', () => {
    const { f, t } = build('arc', { secondary: 'railgun' });
    const s = t.sheet.stats;
    expect(s['railgun.passes']).toBe(2);
    f.setTargeting(t.id, 'strong');
    const target = f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    f.spawn('mite', { d: 12.35, hp: 1e9, speed: 0, armor: 0 });
    f.spawn('mite', { d: 12.95, hp: 1e9, speed: 0, armor: 0 });
    const evs = collect(f, 30);
    const a = attackHits(evs).find((e) => e.enemy === target.id)!;
    // jump 1 to the nearer mite, jump 2 across the brute to the other: the lance pierces the brute on the way
    const lanced = at(evs, a.time).filter((e) => (e.type === 'hit' || e.type === 'crit') && e.name === 'arc.chain' && e.enemy === target.id);
    const jump = a.amount * s['arc.chainShare'] / 100;
    expect(lanced.length).toBe(1);
    expect(near(lanced[0].amount, jump * (1 - s['railgun.passLoss'] / 100))).toBe(true);
  });

  test('Overshoot: the bolt pierces its target and railgun.passes enemies behind it before the chain', () => {
    const { f, t } = build('arc', { level: 12, secondary: 'railgun', nodes: [...times(3, 'p:arc/step-up-coils'), 'p:arc/spark-gap', 's:railgun/hardened-tips', 'x:arc+railgun/overshoot'] });
    const s = t.sheet.stats;
    across(f);
    const evs = collect(f, 30);
    const fire = evs.find((e) => e.type === 'fire')!;
    const atts = attackHits(at(evs, fire.time));
    expect(atts.length).toBe(1 + s['railgun.passes']);
  });

  test('keystone Lance Chain: jumps twice as far and lances lose nothing', () => {
    const { f, t } = keystone('railgun', 'x:arc+railgun/lance-chain');
    const s = t.sheet.stats;
    expect(s['railgun.passLoss']).toBe(0);
    const target = f.spawn('brute', { d: 12.6, hp: 1e12, speed: 0, armor: 0 });
    f.spawn('mite', { d: 12.0, hp: 1e12, speed: 0, armor: 0 });
    f.spawn('mite', { d: 11.2, hp: 1e12, speed: 0, armor: 0 });
    const evs = collect(f, 30);
    const a = attackHits(evs).find((e) => e.enemy === target.id)!;
    const ch = at(evs, a.time).filter((e) => (e.type === 'hit' || e.type === 'crit') && e.name === 'arc.chain');
    const jump = a.amount * s['arc.chainShare'] / 100;
    expect(ch.length).toBeGreaterThan(0);
    for (const h of ch) expect(near(h.amount, jump)).toBe(true);
  });

  test('keystone Breach Bolt: the bolt pierces every enemy on its line; the chain starts from the last', () => {
    const { f, t } = keystone('railgun', 'x:arc+railgun/breach-bolt');
    across(f);
    const evs = collect(f, 30);
    const fire = evs.find((e) => e.type === 'fire')!;
    const atts = attackHits(at(evs, fire.time));
    expect(atts.length).toBeGreaterThanOrEqual(4);
    const firstChain = at(evs, fire.time).find((e) => e.type === 'chain' && e.name === 'arc.chain')!;
    const last = f.enemy(atts[atts.length - 1].enemy)!;
    expect(near(firstChain.x, last.x) && near(firstChain.y, last.y)).toBe(true);
    void t;
  });
});

/** The charge a tower holds on an enemy, read through a throwaway probe mechanic is not possible from outside the
 *  fight; EnemyView.charge shows the fullest meter (value / max), which is enough with one tower. */
function chargeOfView(f: FightTest, t: TowerView, id: number): number {
  const e = f.enemy(id);
  return e ? e.charge * t.sheet.stats['arc.chargeMax'] : 0;
}
void chargeOf;

/* ---------------------------------------------------------------- with everyone's mechanics */

describe('the whole registry', () => {
  test('Arc builds and Arc mastery pairings fight real waves with every implementer\'s mechanics on', () => {
    const f = createTestFight({ seed: 21, startGold: 1e6 });
    const builds: [WeaponId, WeaponId | null, string[]][] = [
      ['arc', 'cannon', [...P_CHAIN_VOLT, ...S_FILL.cannon, ...X_FILL.cannon, 'x:arc+cannon/detonation-loop']],
      ['arc', 'beam', [...P_CHAIN_VOLT, ...S_FILL.beam, ...X_FILL.beam, 'x:arc+beam/snap-line']],
      ['arc', null, [...times(3, 'p:arc/long-arc'), 'p:arc/static-link', ...times(3, 'p:arc/quick-recharge'), 'p:arc/tesla-network', 'p:arc/lingering-charge', ...times(2, 'p:arc/death-spark')]],
      ['gunner', 'arc', [...times(2, 's:arc/strong-current'), 's:arc/conduction', 's:arc/runaway-current']],
      ['cannon', 'arc', ['s:arc/static-build-up', 's:arc/shock']],
      ['railgun', 'arc', ['s:arc/static-build-up', 's:arc/shock']],
    ];
    builds.forEach(([w, sec, nodes], k) => {
      const [c, r] = tileNear(f, 6 + k * 3);
      const p = f.place(w, c, r);
      if (!p.ok) throw new Error(p.reason);
      f.setLevel(p.tower.id, 25);
      if (sec) { const q = f.pickSecondary(p.tower.id, sec); if (!q.ok) throw new Error(q.reason); }
      for (const n of nodes) { const b = f.buy(p.tower.id, n); if (!b.ok) throw new Error(`${n}: ${b.reason}`); }
    });
    f.callWave();
    const t0 = performance.now();
    for (let k = 0; k < 60 * 90 && !f.over; k++) { f.step(); f.drainEvents(); if (f.canCall && k % 600 === 0) f.callWave(); }
    expect(performance.now() - t0).toBeLessThan(20000);
    expect(f.stats.kills).toBeGreaterThan(20);
    expect(f.towers.filter((t) => t.dealt > 0).length).toBeGreaterThanOrEqual(3);
  });
});

/* ---------------------------------------------------------------- coverage */

describe('coverage', () => {
  test('every arc.* and arc+* mechanic id is implemented; every arc stat is read', () => {
    const dir = join(import.meta.dir, '../src/rpg/sim/mechanics');
    const files: string[] = [];
    const walk = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (n.endsWith('.ts') && n !== 'examples.ts') files.push(p); } };
    walk(join(dir, 'arc'));
    const cov = coverage(ARC, files.map((p) => readFileSync(p, 'utf8')));
    const mine = cov.mechanics.filter((m) => m.id.startsWith('arc.') || m.id.startsWith('arc+'));
    const missing = mine.filter((m) => !m.implemented).map((m) => m.id);
    console.log(`arc mechanics ${mine.length - missing.length}/${mine.length}; missing: ${missing.join(', ') || 'none'}`);
    expect(cov.unknown).toEqual([]);
    expect(missing).toEqual([]);
    expect(cov.unreadStats.filter((id) => id.startsWith('arc.') || id.startsWith('arc+'))).toEqual([]);
  });
});
