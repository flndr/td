// SUPPORT (concept/docs/balance/SUPPORT.md): what a tower adds beyond its own damage. The counterfactual pair on the
// game as it is (a slow adds time under fire), the mute (a muted tower fires and costs the same), the interaction of
// two copies of nothing (exactly zero), the verdict's direction for figures where fewer is better, the read-only
// observer of the control check, and reproducibility (same seeds, same result hash).
import { describe, expect, test } from 'bun:test';
import { runScenario } from '../src/rpg/balance/run/run';
import type { BatchJob } from '../src/rpg/balance/run/batch';
import type { RunResult } from '../src/rpg/balance/run/types';
import { parseScenario } from '../src/rpg/balance/scenario/validate';
import type { BenchCell } from '../src/rpg/balance/bench/types';
import {
  createStallObserver, FIGURES, OBSERVE_TICKS, oriented, planCounterfactual, planSynergy, SUPPORT_CASES, WATCHED_PAIRS, COMPOSITIONS, padsOf,
  type Composition, type SupportCase,
} from '../src/rpg/balance/bench/support';

const run = (jobs: readonly BatchJob[]): RunResult[] => jobs.map((j) => runScenario(j.scenario, { seed: j.seed, config: j.config, detail: 'full' }));
const settings = { seeds: [1, 2, 3], config: null, lane: 'straight' as const, time: 40, command: 'test' };

/** Runners that cannot die, walking past: only time in range can change. */
const walkers: Composition = { id: 'test-walkers', label: 'four Runners that cannot die', wave: 30, groups: [{ enemy: 'runner', count: 4, every: 1, hp: 1e9 }] };
/** Grunts that stand still in range and cannot die: the tower fires the whole time. */
const posts: Composition = { id: 'test-posts', label: 'three Grunts standing still', wave: 30, groups: [{ enemy: 'grunt', count: 3, every: 0.1, hp: 1e9, speed: 0, d: 8, noAbilities: true }] };

const frostAlone = (comp: Composition): SupportCase => ({
  id: 'test-frost', label: 'a Frost Gatling alone', element: 'frost', support: { build: 'gunner/spec/rapid/el:frost', level: 20 }, mute: ['element'], partners: [], compositions: [comp],
});
const cell = (v: unknown) => v as BenchCell;

describe('support.counterfactual', () => {
  test('a tower with a slow adds measurable time under fire in the game as it is', () => {
    const plan = planCounterfactual({ ...settings, cases: [frostAlone(walkers)], id: 'test' });
    expect(plan.jobs.length).toBe(6);
    const results = run(plan.jobs);
    const b = plan.finish(results);
    const frost = b.tables.find((t) => t.id === 'element-frost')!;
    const inRange = cell(frost.rows[0].cells.d_inRange);
    // the telemetry samples time in range every 0.1 s: at least one step more per enemy
    expect(inRange.value as number).toBeGreaterThanOrEqual(0.1);
    expect(inRange.verdict).toBe('clearly-higher');
    expect(cell(frost.rows[0].cells.d_alive).value as number).toBeGreaterThan(0.3);
    expect(cell(frost.rows[0].cells.d_alive).verdict).toBe('clearly-higher');
    expect(cell(frost.rows[0].cells.d_movementLost).value as number).toBeGreaterThan(1);
    // every run's scenario is a valid stored scenario (simulate <file>#<id> runs it again)
    for (const s of Object.values(b.scenarios!)) expect(() => parseScenario(JSON.parse(JSON.stringify(s)))).not.toThrow();
    expect(b.repro.length).toBe(6);
  });

  test('a muted tower still fires and costs the same', () => {
    const plan = planCounterfactual({ ...settings, seeds: [1], time: 8, cases: [frostAlone(posts)], id: 'test-mute' });
    const [whole, muted] = run(plan.jobs);
    const tw = whole.telemetry!.towers[0], tm = muted.telemetry!.towers[0];
    expect(tm.attacks.performed).toBe(tw.attacks.performed);
    expect(tm.attacks.performed).toBeGreaterThan(50);
    expect(muted.towers[0].investment).toEqual(whole.towers[0].investment);
    expect(muted.towers[0].sheetDps).toBe(whole.towers[0].sheetDps);
    expect(whole.telemetry!.elements.frost?.applications ?? 0).toBeGreaterThan(0);
    expect(muted.telemetry!.elements.frost).toBeUndefined();
    expect(FIGURES.subjectDamage.read(muted, 0, 'frost')).toBeGreaterThan(0);
  });

  test('the same seeds give the same result hash; the observer changes nothing', () => {
    const plan = () => planCounterfactual({ ...settings, seeds: [4, 5, 6], cases: [frostAlone(walkers)], id: 'test-repro' });
    const p1 = plan(), p2 = plan();
    const r1 = run(p1.jobs);
    const b1 = p1.finish(r1), b2 = p2.finish(run(p2.jobs));
    expect(b2.hash).toBe(b1.hash);
    expect(b1.hash).toMatch(/^[0-9a-f]{16}$/);
    const ob = createStallObserver();
    const seen = runScenario(p1.jobs[0].scenario, { seed: p1.jobs[0].seed, detail: 'full', observe: ob.observe, everyTicks: OBSERVE_TICKS });
    expect(seen.hash).toBe(r1[0].hash);
    const st = ob.summary();
    expect(st.enemies).toBe(4);
    expect(st.stuckAtEnd).toBe(0);
  });
});

describe('support.synergy', () => {
  test('the interaction of two copies of nothing is zero', () => {
    const plan = planSynergy({
      ...settings, time: 20, id: 'test-nothing',
      pairs: [{ id: 'nothing', label: 'nothing and nothing', base: [{ build: 'gunner/spec/rapid', level: 14 }], a: { kind: 'none' }, c: { kind: 'none' }, compositions: [walkers] }],
    });
    // the four arms are one scenario: no addition, nothing to run twice
    expect(plan.jobs.length).toBe(3);
    const b = plan.finish(run(plan.jobs));
    const it = cell(b.tables[0].rows[0].cells.interaction);
    expect(it.value).toBe(0);
    expect(it.verdict).toBe('no-clear-interaction');
    for (const v of Object.values(b.tables[1].rows[0].cells)) expect(cell(v).value).toBe(0);
  });

  test('for a figure where fewer is better, synergy still means better together', () => {
    const escaped = { base: [10, 11, 12, 10], withA: [8, 9, 10, 8], withC: [8, 9, 9, 8], withBoth: [3, 4, 4, 2] };
    const e = oriented('escaped', escaped);
    expect(e.value).toBeLessThan(0);
    expect(e.verdict).toBe('synergy');
    const t = oriented('threat', escaped);
    expect(t.verdict).toBe('interference');
  });

  test('the stored cases and pairs are well formed', () => {
    for (const c of SUPPORT_CASES) expect(c.partners.length + 1).toBeLessThanOrEqual(padsOf('straight').length);
    for (const p of WATCHED_PAIRS) {
      expect(p.base.length + 2).toBeLessThanOrEqual(padsOf('straight').length);
      for (const comp of p.compositions) expect(COMPOSITIONS.some((c) => c.id === comp)).toBe(true);
    }
  });
});
