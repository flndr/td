// The engine's telemetry (ENGINE; concept/docs/balance/TELEMETRY.md): no outcome changes with a recorder, the
// counts add up, the threat accounting holds over campaign waves with spawners, the state hash, muting, and the
// collector's output. Run: bun test tests/balance_telemetry.test.ts
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { createTestFight, type FightTest, type TowerView } from '../src/rpg/sim';
import { createTelemetry, DAMAGE_FIELDS, NF, TM_CAUSES, type RawTelemetry, type TelemetryRecorder } from '../src/rpg/sim/telemetry';
import { collectTelemetry, finishTelemetry } from '../src/rpg/balance/telemetry';
import { parseBuild } from '../scripts/rpg-balance';
import { buildWish, spendWish } from '../scripts/rpg-bots';
import type { WeaponId } from '../src/rpg/contract';

/** A mixed board: one tower of each weapon, each with a form and an element, spread along the lane. */
const BOARD = ['cannon/spec/heavy/el:poison', 'gunner/spec/gatling/el:frost', 'arc/spec/chain/el:electricity',
  'railgun/spec/mass/el:corrosion', 'missile/spec/swarm/el:fire', 'beam/spec/focus/el:void'];

function board(f: FightTest, level: number, keys: readonly string[] = BOARD): TowerView[] {
  f.addGold(1e7);
  const out: TowerView[] = [];
  keys.forEach((key, i) => {
    const L = f.lane, at = Math.floor((0.1 + 0.14 * i) * (L.px.length - 1));
    let best: [number, number] = [0, 0], bd = Infinity;
    for (let c = 0; c < f.cols; c++) for (let r = 0; r < f.rows; r++) {
      if (!f.buildable(c, r) || f.towerAt(c, r)) continue;
      const d = Math.hypot(c + 0.5 - L.px[at], r + 0.5 - L.py[at]);
      if (d < bd) { bd = d; best = [c, r]; }
    }
    const p = f.place(key.split('/')[0] as WeaponId, best[0], best[1]);
    if (!p.ok) throw new Error(p.reason);
    const t = p.tower;
    f.setLevel(t.id, level);
    spendWish(t, buildWish(parseBuild(key)), (id) => f.buy(t.id, id).ok, (w) => f.pickSecondary(t.id, w).ok, () => f.respec(t.id).ok, (e) => f.pickElement!(t.id, e).ok);
    out.push(t);
  });
  return out;
}

/** Campaign waves from..to: the next is called as soon as the lane is nearly empty; stops when `to` is cleared. */
function waves(f: FightTest, from: number, to: number): void {
  f.setWave!(from);
  f.callWave();
  for (let k = 0; k < 60 * 60 * 20 && !f.over; k++) {
    f.step();
    if (f.wave < to && f.canCall && f.enemies.length < 30) f.callWave();
    if (f.wave >= to && !f.waveRunning) break;
    if (k % 60 === 0) f.drainEvents();
  }
}

interface Run { f: FightTest; tm: TelemetryRecorder | null; ms: number }
function campaign(detail: 'off' | 'totals' | 'full', from: number, to: number, level: number, difficulty: number, seed = 7): Run {
  const tm = createTelemetry(detail);
  const f = createTestFight({ seed, defaultTargeting: true, difficulty, telemetry: tm });
  board(f, level);
  const t0 = performance.now();
  waves(f, from, to);
  return { f, tm, ms: performance.now() - t0 };
}

const row = (a: readonly number[], o: number, k: (typeof DAMAGE_FIELDS)[number]) => a[o + DAMAGE_FIELDS.indexOf(k)];
/** raw + critExtra + vulnExtra - protected - (shieldRaw + armour + health + overkill), relative to raw. */
function residue(a: readonly number[], o = 0): number {
  const lhs = row(a, o, 'raw') + row(a, o, 'critExtra') + row(a, o, 'vulnExtra') - row(a, o, 'protected');
  const rhs = row(a, o, 'shieldRaw') + row(a, o, 'armour') + row(a, o, 'health') + row(a, o, 'overkill');
  return Math.abs(lhs - rhs) / Math.max(1, row(a, o, 'raw'));
}
const sumCauses = (a: readonly number[], k: (typeof DAMAGE_FIELDS)[number]) => TM_CAUSES.reduce((s, _, i) => s + row(a, i * NF, k), 0);

describe('telemetry changes no outcome', () => {
  // waves 28 to 31 at double health: carriers (their debut), splitters, swarms, the Harvester (wave 30, it escapes)
  const runs = { off: campaign('off', 28, 31, 16, 2), totals: campaign('totals', 28, 31, 16, 2), full: campaign('full', 28, 31, 16, 2) };

  test('the same state hash with and without a recorder, at both detail levels', () => {
    const h = runs.off.f.stateHash!();
    expect(h).toMatch(/^[0-9a-f]{16}$/);
    expect(runs.totals.f.stateHash!()).toBe(h);
    expect(runs.full.f.stateHash!()).toBe(h);
    for (const r of [runs.totals, runs.full]) {
      expect(r.f.tick).toBe(runs.off.f.tick);
      expect(r.f.stats.dealt).toBe(runs.off.f.stats.dealt);
      expect(r.f.gate).toBe(runs.off.f.gate);
    }
    expect(runs.off.f.wave).toBeGreaterThanOrEqual(31);
    expect(runs.off.f.stats.kills).toBeGreaterThan(500);
  });

  test('timing: off, totals, full', () => {
    // a fresh run of each, the same work: ms a tick (a figure for the guide, not a pass mark beyond a loose bound)
    const t: Record<string, number> = {};
    for (const d of ['off', 'totals', 'full', 'off'] as const) { const r = campaign(d, 28, 29, 16, 2); t[d] = r.ms / r.f.tick; }
    console.log(`telemetry timing (ms a tick, waves 28-29, 6 towers): off ${t.off.toFixed(4)}, totals ${t.totals.toFixed(4)}, full ${t.full.toFixed(4)}`);
    expect(t.full).toBeLessThan(t.off * 4 + 0.05);
  });

  test('every tower fought and every element of the board acted', () => {
    const T = collectTelemetry(runs.full.tm!.close(runs.full.f));
    for (const tw of T.towers) expect(tw.damage.effective).toBeGreaterThan(0);
    for (const el of ['poison', 'frost', 'electricity', 'corrosion', 'fire', 'void']) expect(T.elements[el]?.applications ?? 0).toBeGreaterThan(0);
    expect(T.enemies.carrier.released).toBeGreaterThan(0);
    expect(T.enemies.drone.spawned).toBe(T.enemies.carrier.released);
  });
});

describe('the counts add up', () => {
  const r = campaign('full', 28, 31, 16, 2);
  const raw = r.tm!.close(r.f);
  const T = collectTelemetry(raw);

  test('damage: the pipeline identity holds for the fight, every tower, every enemy kind, every element', () => {
    for (let i = 0; i < TM_CAUSES.length; i++) expect(residue(raw.damage, i * NF)).toBeLessThan(1e-9);
    for (const t of raw.towers) for (let i = 0; i < TM_CAUSES.length; i++) expect(residue(t.damage, i * NF)).toBeLessThan(1e-9);
    for (const k of raw.enemies) expect(residue(k.damage)).toBeLessThan(1e-9);
    for (const e of raw.elements) for (let i = 0; i < 6; i++) expect(residue(e.damage, i * NF)).toBeLessThan(1e-9);
  });

  test("effective damage is the fight's own dealt, by tower and in all; kills likewise", () => {
    const eff = sumCauses(raw.damage, 'shield') + sumCauses(raw.damage, 'health');
    expect(Math.abs(eff - r.f.stats.dealt) / r.f.stats.dealt).toBeLessThan(1e-9);
    for (const t of raw.towers) {
      const v = r.f.tower(t.id)!;
      expect(Math.abs(sumCauses(t.damage, 'shield') + sumCauses(t.damage, 'health') - v.dealt)).toBeLessThan(1e-6 * Math.max(1, v.dealt));
      expect(t.kills).toBe(v.kills);
    }
    expect(sumCauses(raw.damage, 'kills')).toBe(r.f.stats.kills);
    expect(raw.enemies.reduce((s, k) => s + k.killed, 0)).toBe(r.f.stats.kills);
    expect(raw.enemies.reduce((s, k) => s + k.leaked, 0)).toBe(r.f.stats.leaked);
    // the element source of the meter is the element rows
    const elEff = raw.elements.reduce((s, e) => s + [0, 1, 2, 3, 4, 5].reduce((q, k) => q + row(e.damage, k * NF, 'shield') + row(e.damage, k * NF, 'health'), 0), 0);
    expect(Math.abs(elEff - T.damage.byCause.element.effective)).toBeLessThan(1e-3);
  });

  test('attacks, time and economy', () => {
    for (const t of T.towers) expect(t.attacks.successful).toBeLessThanOrEqual(t.attacks.performed);
    for (const t of raw.towers) expect(t.ticksFiring + t.ticksCharging + t.ticksNoTarget + t.ticksPaused).toBe(r.f.tick);
    expect(T.economy.initial).toBe(250);
    expect(T.economy.earned.test).toBe(1e7);
    expect(Math.abs(T.economy.initial + T.economy.earned.total - T.economy.spent.total - T.economy.remaining)).toBeLessThan(1e-3);
    expect(T.performance.ticks).toBe(r.f.tick);
    expect(T.performance.peakEnemies).toBeGreaterThan(0);
  });
});

describe('threat accounting', () => {
  test('introduced = eliminated + escaped + remaining, over campaign waves with every spawner', () => {
    // waves 37 to 41: Medics, the Broodmother's debut (she lays; killed early, her young are unborn), the Aegis (40)
    for (const [from, to, level, diff] of [[37, 41, 18, 1.5], [22, 24, 10, 3]] as const) {
      const r = campaign('totals', from, to, level, diff, 3);
      const T = r.tm!.close(r.f).threat;
      const sum = T.killed + T.unborn + T.dropped + T.escaped + T.remaining;
      expect(Math.abs(T.introduced - sum)).toBeLessThan(1e-6 * T.introduced);
      expect(T.introduced).toBeGreaterThan(0);
      expect(T.extraOffspring).toBe(0);
      if (from === 37) expect(T.unborn).toBeGreaterThan(0);
    }
  });

  test('offspring carry their parent\'s share, never twice; a fight stopped mid-wave keeps the rest as remaining', () => {
    const tm = createTelemetry('totals');
    const f = createTestFight({ seed: 2, telemetry: tm });
    const c = f.spawn('carrier', { speed: 0, d: 12, threat: 5 });
    const g = f.spawn('grunt', { speed: 0, d: 14 });
    f.strike!(c, 1e9);
    f.step();
    const kids = f.enemies.filter((e) => e.alive && e.arch === 'drone');
    expect(kids.length).toBe(10);
    let T = tm.close(f).threat;
    // the Carrier's body was killed; its drones' part (offspringPart) is alive in its 10 drones; the Grunt alive
    expect(T.introduced).toBeCloseTo(5 + 1, 9);
    expect(T.killed + T.remaining).toBeCloseTo(T.introduced, 9);
    expect(T.remaining).toBeGreaterThan(1);
    void g;
    // a second fight: kill everything; nothing remains
    const tm2 = createTelemetry('totals');
    const f2 = createTestFight({ seed: 2, telemetry: tm2 });
    const c2 = f2.spawn('carrier', { speed: 0, d: 12, threat: 5 });
    f2.strike!(c2, 1e9);
    f2.step();
    for (const e of f2.enemies) if (e.alive) f2.strike!(e, 1e9);
    f2.step();
    T = tm2.close(f2).threat;
    expect(T.killed).toBeCloseTo(5, 9);
    expect(T.remaining).toBeCloseTo(0, 9);
  });
});

describe('the state hash', () => {
  const play = (seed: number, ticks: number) => {
    const f = createTestFight({ seed, defaultTargeting: true });
    board(f, 14, BOARD.slice(0, 3));
    f.setWave!(12);
    f.callWave();
    f.run(ticks);
    return f;
  };
  test('stable across runs, different for a different state', () => {
    const a = play(5, 900), b = play(5, 900);
    expect(a.stateHash!()).toBe(b.stateHash!());
    expect(a.stateHash!()).toBe(a.stateHash!());   // reads only
    const c = play(6, 900);
    expect(c.stateHash!()).not.toBe(a.stateHash!());
    b.step();
    expect(b.stateHash!()).not.toBe(a.stateHash!());
    // a single enemy's health by one unit
    const d = play(5, 900);
    const e = d.enemies.find((x) => x.alive)!;
    (e as { hp: number }).hp += 1;
    expect(d.stateHash!()).not.toBe(a.stateHash!());
  });
  test('cheap', () => {
    // a crowded lane: wave 30 against one level-5 tower
    const f = createTestFight({ seed: 5, defaultTargeting: true });
    board(f, 5, BOARD.slice(1, 2));
    f.setWave!(30);
    f.callWave();
    f.run(1500);
    const t0 = performance.now();
    for (let i = 0; i < 50; i++) f.stateHash!();
    const ms = (performance.now() - t0) / 50;
    console.log(`stateHash: ${ms.toFixed(3)} ms with ${f.enemies.length} enemies and ${f.towers.length} towers`);
    expect(ms).toBeLessThan(20);
  });
});

describe('investment and the per-tower area figures', () => {
  test("points agree with the sheet's own pointsSpent and element.pointsSpent (free roots, the gateway's price)", () => {
    const keys = [...BOARD, 'gunner/hyb/arc/thunderstorm', 'cannon/spec/heavy/el:poison:root'];
    for (const level of [12, 20, 40]) {
      const tm = createTelemetry('totals');
      const f = createTestFight({ seed: 1, telemetry: tm });
      const towers = board(f, level, keys);
      const T = finishTelemetry(tm!, f);
      T.towers.forEach((t, i) => {
        expect(t.investment.points.weapon).toBe(towers[i].sheet.pointsSpent);
        expect(t.investment.points.element).toBe(towers[i].sheet.element?.pointsSpent ?? 0);
      });
    }
  });
  test('blasts, enemies per blast, fields, pushes and range coverage per tower', () => {
    const r = campaign('full', 28, 29, 16, 2);
    const T = finishTelemetry(r.tm!, r.f);
    const cannon = T.towers.find((t) => t.weapon === 'cannon')!;
    expect(cannon.blasts.count).toBeGreaterThan(0);
    expect(cannon.blasts.perBlast).toBe(Math.round((cannon.blasts.enemies / cannon.blasts.count) * 1e6) / 1e6);
    for (const t of T.towers) {
      expect(t.coverage).not.toBeNull();
      expect(t.coverage!.seconds).toBeLessThanOrEqual(t.seconds + 1e-6);
      expect(t.coverage!.enemySeconds).toBeGreaterThanOrEqual(t.coverage!.seconds);
      expect(t.coverage!.seconds).toBeGreaterThan(0);
    }
    const pushes = T.towers.reduce((s, t) => s + t.pushTiles, 0), pushed = T.towers.reduce((s, t) => s + t.statuses.push, 0);
    expect(pushes > 0).toBe(pushed > 0);
    expect(T.towers.every((t) => t.fields.count >= 0 && t.fields.enemyTicks >= 0)).toBe(true);
  });
});

describe('scenario options (FightOptions.lastWave, noDefeat)', () => {
  test('lastWave: no wave goes out by itself after it; noDefeat: the gate never ends the run', () => {
    // no towers: waves 30 and 31 walk through and break the gate
    const f = createTestFight({ seed: 1, lastWave: 31, noDefeat: true });
    f.setWave!(30);
    f.callWave();
    f.run(60 * 240);
    expect(f.wave).toBe(31);
    expect(f.over).toBe(false);
    expect(f.gate).toBe(0);
    expect(f.stats.leaked).toBeGreaterThan(100);
    expect(f.callWave().ok).toBe(true);   // a call still sends one
    expect(f.wave).toBe(32);
    // defaults: the gate ends the run
    const g = createTestFight({ seed: 1 });
    g.setWave!(30);
    g.callWave();
    g.run(60 * 240);
    expect(g.over).toBe(true);
  });
  test('the frame accumulator is not state: frame() and step() reach the same hash', () => {
    const a = createTestFight({ seed: 3 }), b = createTestFight({ seed: 3 });
    a.callWave(); b.callWave();
    let n = 0;
    for (let k = 0; k < 200; k++) n += a.frame(0.021);
    b.run(n);
    expect(a.stateHash!()).toBe(b.stateHash!());
  });
});

describe('muting (FightTest.mute)', () => {
  /** One tower against a target that never dies or moves: what it does in 10 s. */
  const fire = (key: string, mute: string[] | null) => {
    const tm = createTelemetry('full');
    const f = createTestFight({ seed: 4, telemetry: tm });
    const [t] = board(f, 30, [key]);
    const sheet = JSON.stringify(t.sheet), build = JSON.stringify(t.build), spent = t.spent;
    if (mute) expect(f.mute!(t.id, mute).ok).toBe(true);
    expect(JSON.stringify(t.sheet)).toBe(sheet);
    expect(JSON.stringify(t.build)).toBe(build);
    expect(t.spent).toBe(spent);
    // the enemies stand where the tower reaches them: 2.6 to 3.4 tiles from it (beyond Heavy Artillery's dead zone)
    const L = f.lane;
    let k = 0;
    while (k < L.px.length && !(Math.hypot(L.px[k] - t.x, L.py[k] - t.y) >= 2.6 && Math.hypot(L.px[k] - t.x, L.py[k] - t.y) <= 3.4)) k++;
    const d = (k * L.len) / (L.px.length - 1);
    f.spawn('juggernaut', { speed: 0, d, hp: 1e12, noAbilities: true });
    f.spawn('grunt', { speed: 0, d: d + 0.4, hp: 1e12, noAbilities: true });
    f.run(600);
    const T = finishTelemetry(tm!, f);
    return { t: T.towers[0], f, el: T.elements };
  };
  test("muting the element: no element effect, the same build, sheet, cost and plain attacks", () => {
    const on = fire('cannon/spec/heavy/el:poison', null), off = fire('cannon/spec/heavy/el:poison', ['element']);
    expect(on.t.bySource.element.effective).toBeGreaterThan(0);
    expect(off.t.bySource.element.effective).toBe(0);
    expect(off.el.poison).toBeUndefined();
    expect(off.t.attacks.byCause.attack!.shots).toBe(on.t.attacks.byCause.attack!.shots);
    expect(off.t.byMechanic!.direct.raw).toBeCloseTo(on.t.byMechanic!.direct.raw, 6);
  });
  test('muting a mechanic by id, and back', () => {
    const on = fire('cannon/spec/heavy/el:poison', null), off = fire('cannon/spec/heavy/el:poison', ['cannon.blast']);
    expect(on.t.byMechanic!['cannon.blast']?.effective ?? 0).toBeGreaterThan(0);
    expect(off.t.byMechanic!['cannon.blast']).toBeUndefined();
    expect(off.t.attacks.byCause.attack!.shots).toBe(on.t.attacks.byCause.attack!.shots);
    const f = off.f, id = f.towers[0].id;
    expect(f.mute!(id, ['no.such.mechanic']).ok).toBe(false);
    expect(f.mute!(id, []).ok).toBe(true);
    const before = f.towers[0].dealtBy?.['cannon.blast'] ?? 0;
    f.run(300);
    expect(f.towers[0].dealtBy?.['cannon.blast'] ?? 0).toBeGreaterThan(before);
  });
});

describe('the collector', () => {
  const r = campaign('full', 12, 13, 12, 1);
  const raw: RawTelemetry = r.tm!.close(r.f);
  test('plain JSON, stable: equal inputs give equal strings, every section there', () => {
    const a = JSON.stringify(collectTelemetry(raw)), b = JSON.stringify(collectTelemetry(JSON.parse(JSON.stringify(raw))));
    expect(a).toBe(b);
    const T = JSON.parse(a);
    expect(Object.keys(T)).toEqual(['schema', 'version', 'detail', 'span', 'damage', 'towers', 'enemies', 'elements', 'threat', 'economy', 'performance', 'waves', 'grouping', 'fight']);
    expect(T.threat.imbalance).toBe(0);
    expect(T.waves.length).toBeGreaterThan(0);
  });
  test('the telemetry folder is browser-safe (no node: or Bun imports)', () => {
    const dir = new URL('../src/rpg/balance/telemetry/', import.meta.url).pathname;
    for (const f of readdirSync(dir)) {
      const src = readFileSync(dir + f, 'utf8');
      expect(src).not.toMatch(/from ['"]node:|from ['"]bun['"]|\bBun\./);
    }
    const sim = readFileSync(new URL('../src/rpg/sim/telemetry.ts', import.meta.url).pathname, 'utf8');
    expect(sim).not.toMatch(/from ['"]node:|from ['"]bun['"]|\bBun\./);
  });
  test("detail 'off' is no recorder", () => {
    expect(createTelemetry('off')).toBeNull();
  });
});
