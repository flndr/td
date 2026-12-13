// The benchmarks the Balance Lab can run in a browser (owner: LAB). Each entry calls the benchmark's own pure
// function (MATRIX, INVEST, SUPPORT, PROGRESS) with the QUICK setting its command uses, and hands it a runner that
// runs every job through RUNNER's runScenario in the page's worker. The options mirror the command's `--quick`
// defaults (the command line is written into the result, so a person can run the same thing at the shell); the lab
// adds no measurement and no arithmetic. Browser-safe.
import type { BenchmarkResult } from '../../bench/types';
import {
  assembleElementEnemy, assembleFormation, assembleTowerEnemy, planElementEnemy, planFormation, planTowerEnemy, sampleOf,
  type AssembleOptions, type MatrixPlan, type RunSample,
} from '../../bench/matrix';
import { investEqual, investForms, investKeystones, investMarginal } from '../../bench/invest';
import { SUPPORT_CASES, WATCHED_PAIRS, planCounterfactual, planOpportunity, planSynergy, type SupportSettings } from '../../bench/support';
import type { BalanceConfig } from '../../config/types';
import {
  PORTFOLIO, THREAT_QUICK, VARIANTS, progressEconomy, progressGame, progressThreat, progressWaves, threatKinds,
  type GamePlayer, type ProgressCommon,
} from '../../progress';
import type { BatchJob } from '../../run/batch';
import type { RunResult, TelemetryDetail } from '../../run/types';

/** What a benchmark is given to run with. */
export interface BenchContext {
  /** null: production. */
  config: BalanceConfig | null;
  /** The configuration's id and hash (configHash) for the result. */
  configRef: { id: string; hash: string; version?: number };
  engine: string;
  /** Runs jobs in order (runScenario, one after the other, in the worker). */
  run: (jobs: readonly BatchJob[], detail: TelemetryDetail) => Promise<RunResult[]>;
  /** Plays a policy's recorded game (PROGRESS playRecorded), kept for the session. */
  games: GamePlayer;
}

export interface LabBench {
  id: string;
  kind: string;
  title: string;
  /** One or two plain sentences: what it measures. */
  about: string;
  /** About how many runs the quick setting has, and a hint of the time it takes in a browser. */
  size: string;
  /** The equivalent command line (quick setting). */
  command(configId: string): string;
  run(ctx: BenchContext): Promise<BenchmarkResult>;
}

const cfgFlag = (id: string) => (id === 'production' ? '' : ` --config=${id}`);

/** A matrix: the plan, every run in the worker, MATRIX's own extract and assembly (as `balance matrix` does). */
async function matrix<C>(plan: MatrixPlan<C>, assemble: (s: RunSample[], o: AssembleOptions) => BenchmarkResult, ctx: BenchContext): Promise<BenchmarkResult> {
  const jobs = plan.runs.map((r) => ({ scenario: r.scenario, seed: r.seed, config: ctx.config }));
  const results = await ctx.run(jobs, plan.detail);
  return assemble(results.map(sampleOf), { engine: ctx.engine, configHash: ctx.configRef.hash, ...(ctx.config ? { configVersion: ctx.config.version } : {}) });
}

/** SUPPORT's quick settings (support commands: four seeds, the straight lane, 120 s, each case's home enemies). */
function supportSettings(ctx: BenchContext, name: string): SupportSettings {
  return { seeds: [1, 2, 3, 4], config: ctx.config, lane: 'straight', time: 120, command: `bun scripts/balance.ts ${name} --quick${cfgFlag(ctx.configRef.id)}` };
}

/** PROGRESS's common options for the quick setting (one seed). */
function progressCommon(ctx: BenchContext, name: string): ProgressCommon {
  return { seeds: [1], config: ctx.config, configRef: ctx.configRef, engine: ctx.engine, command: `bun scripts/balance.ts ${name} --quick${cfgFlag(ctx.configRef.id)}`, quick: true };
}
const QUICK_POLICIES = ['generalist', 'heavy'];

export const LAB_BENCHES: readonly LabBench[] = [
  {
    id: 'support-counterfactual', kind: 'support.counterfactual', title: 'Support: what a support tower adds',
    about: 'Each stored support case with and without its element (or mechanics) muted, same seeds: what the support adds beyond its own damage (section 11).',
    size: '32 runs, under a minute',
    command: (c) => `bun scripts/balance.ts support-counterfactual --quick${cfgFlag(c)}`,
    async run(ctx) {
      const cases = SUPPORT_CASES.map((c) => ({ ...c, compositions: c.compositions.slice(0, 1) }));
      const plan = planCounterfactual({ ...supportSettings(ctx, 'support-counterfactual'), cases, id: ctx.config ? undefined : 'quick' });
      return plan.finish(await ctx.run(plan.jobs, 'full'));
    },
  },
  {
    id: 'support-opportunity', kind: 'support.opportunity', title: 'Support: the same pad given to another tower',
    about: 'Each support case against the same pad and level given to a direct damage tower instead (section 11, A against C).',
    size: '64 runs, about a minute',
    command: (c) => `bun scripts/balance.ts support-opportunity --quick${cfgFlag(c)}`,
    async run(ctx) {
      const cases = SUPPORT_CASES.map((c) => ({ ...c, compositions: c.compositions.slice(0, 1) }));
      const plan = planOpportunity({ ...supportSettings(ctx, 'support-opportunity'), cases, id: ctx.config ? undefined : 'quick' });
      return plan.finish(await ctx.run(plan.jobs, 'full'));
    },
  },
  {
    id: 'synergy', kind: 'support.synergy', title: 'Synergy: interaction value of watched pairs',
    about: 'For each watched pair over a baseline defence: B, B+A, B+C and B+A+C on the same seeds, and the interaction value of section 11.5 with its interval.',
    size: '144 runs, one to two minutes',
    command: (c) => `bun scripts/balance.ts synergy --quick${cfgFlag(c)}`,
    async run(ctx) {
      const pairs = WATCHED_PAIRS.map((p) => ({ ...p, compositions: p.compositions.slice(0, 1) }));
      const plan = planSynergy({ ...supportSettings(ctx, 'synergy'), pairs, metric: 'threat', id: ctx.config ? undefined : 'quick' });
      return plan.finish(await ctx.run(plan.jobs, 'full'));
    },
  },
  {
    id: 'invest-keystones', kind: 'invest.keystones', title: 'Element keystones at equal element points',
    about: 'The 24 element keystones on the Gatling in their intended situation and in unrelated ones, compared at equal element points (section 8.3).',
    size: 'a few hundred runs, a few minutes',
    command: (c) => `bun scripts/balance.ts invest keystones --quick${cfgFlag(c)}`,
    run: (ctx) => investKeystones({ quick: true, config: ctx.config, command: `bun scripts/balance.ts invest keystones --quick${cfgFlag(ctx.configRef.id)}` }, ctx.run),
  },
  {
    id: 'invest-forms', kind: 'invest.forms', title: 'The 18 forms at equal level',
    about: 'Every gun plain and in each of its three forms at the same level in five situations, beside a sample of synergies (sections 3.2, 16).',
    size: 'a few hundred runs, a few minutes',
    command: (c) => `bun scripts/balance.ts invest forms --quick${cfgFlag(c)}`,
    run: (ctx) => investForms({ quick: true, config: ctx.config, command: `bun scripts/balance.ts invest forms --quick${cfgFlag(ctx.configRef.id)}` }, ctx.run),
  },
  {
    id: 'invest-equal', kind: 'invest.equal', title: 'Equal investment: many cheap towers or few trained ones',
    about: 'Alternative defences bought with the same gold, experience or lanes, compared amount by amount (sections 3.2, 6.2).',
    size: 'a few hundred runs, a few minutes',
    command: (c) => `bun scripts/balance.ts invest equal --quick${cfgFlag(c)}`,
    run: (ctx) => investEqual({ quick: true, config: ctx.config, command: `bun scripts/balance.ts invest equal --quick${cfgFlag(ctx.configRef.id)}` }, ctx.run),
  },
  {
    id: 'invest-marginal', kind: 'invest.marginal', title: 'Marginal value of each upgrade step',
    about: 'What each lane step, upgrade and element step adds for what it costs (sections 10.5, 16.2).',
    size: 'a few hundred runs, a few minutes',
    command: (c) => `bun scripts/balance.ts invest marginal --quick${cfgFlag(c)}`,
    run: (ctx) => investMarginal({ quick: true, config: ctx.config, command: `bun scripts/balance.ts invest marginal --quick${cfgFlag(ctx.configRef.id)}` }, ctx.run),
  },
  {
    id: 'matrix-formation', kind: 'matrix.formation', title: 'Forms against formations',
    about: 'The 18 forms at level 20 against the 17 formations on the straight lane at two densities: targeting, density, overkill (sections 6.2, 8.1).',
    size: '612 runs, a few minutes',
    command: (c) => `bun scripts/balance.ts matrix formation --quick${cfgFlag(c)}`,
    run(ctx) {
      const plan = planFormation({ quick: true, config: ctx.configRef.id, command: this.command(ctx.configRef.id) });
      return matrix(plan, (s, o) => assembleFormation(plan, s, o), ctx);
    },
  },
  {
    id: 'matrix-element-enemy', kind: 'matrix.element-enemy', title: 'Elements against enemies',
    about: 'The eight elements, root and each branch to its keystone, on two carrier guns against nine archetypes: what the element adds (section 8.2).',
    size: '594 runs, a few minutes',
    command: (c) => `bun scripts/balance.ts matrix element-enemy --quick${cfgFlag(c)}`,
    run(ctx) {
      const plan = planElementEnemy({ quick: true, config: ctx.configRef.id, command: this.command(ctx.configRef.id) });
      return matrix(plan, (s, o) => assembleElementEnemy(plan, s, o), ctx);
    },
  },
  {
    id: 'matrix-tower-enemy', kind: 'matrix.tower-enemy', title: 'Guns against enemies',
    about: 'Every gun, plain and each form, at levels 1 and 20 against the 13 archetypes, graded beside the owner\'s table of guns against enemies (section 8.1, 13).',
    size: '2340 runs, several minutes',
    command: (c) => `bun scripts/balance.ts matrix tower-enemy --quick${cfgFlag(c)}`,
    run(ctx) {
      const plan = planTowerEnemy({ quick: true, config: ctx.configRef.id, command: this.command(ctx.configRef.id) });
      return matrix(plan, (s, o) => assembleTowerEnemy(plan, s, o), ctx);
    },
  },
  {
    id: 'progress-threat', kind: 'progress.threat', title: 'Threat calibration',
    about: 'How much of each enemy kind two defences hold at wave 100, beside the game\'s own threat cost (section 12).',
    size: 'several hundred runs, several minutes',
    command: (c) => `bun scripts/balance.ts progress-threat --quick${cfgFlag(c)}`,
    run(ctx) {
      const groups: Record<string, string> = { archetypes: 'archetype', modifiers: 'modifier', tiers: 'tier' };
      const pick = ['archetypes', 'modifiers', 'tiers', 'formation.convoy', 'formation.phalanx'];
      const kinds = threatKinds().filter((k) => pick.some((p) => groups[p] === k.group || p === k.id));
      const defences = PORTFOLIO.filter((d) => ['general', 'single'].includes(d.id));
      return progressThreat({ ...progressCommon(ctx, 'progress-threat'), kinds, defences, setting: THREAT_QUICK, offspring: true }, (jobs) => ctx.run(jobs, 'totals'));
    },
  },
  {
    id: 'progress-game', kind: 'progress.game', title: 'Full games by policy',
    about: 'The generalist and heavy policies each play waves 1 to 100 from the starting gold under the game\'s rules: how far they get, what they built (section 17).',
    size: '2 full games, a few minutes',
    command: (c) => `bun scripts/balance.ts progress-game --quick${cfgFlag(c)}`,
    run: (ctx) => progressGame({ ...progressCommon(ctx, 'progress-game'), policies: QUICK_POLICIES, toWave: 100 }, ctx.games),
  },
  {
    id: 'progress-waves', kind: 'progress.waves', title: 'Wave difficulty',
    about: 'Eight campaign waves against the boards the two quick policies built, and how sensitive each wave is to placement, targeting and element (section 15.3). Plays the two games first unless they are already played.',
    size: '2 full games and a few hundred wave runs, several minutes',
    command: (c) => `bun scripts/balance.ts progress-waves --quick${cfgFlag(c)}`,
    run(ctx) {
      const waves = [5, 9, 12, 19, 25, 31, 35, 40];
      return progressWaves({ ...progressCommon(ctx, 'progress-waves'), waves, policies: QUICK_POLICIES, variants: [...VARIANTS], sensitivityWaves: waves, toWave: 100 }, ctx.games, (jobs) => ctx.run(jobs, 'totals'));
    },
  },
  {
    id: 'progress-economy', kind: 'progress.economy', title: 'Economy: gold, experience and unlocks',
    about: 'Gold and experience over the waves of the two quick games, when each unlock is reachable, and buying a tower against training at waves 20 and 40 (section 16).',
    size: '2 full games and a few dozen runs, a few minutes',
    command: (c) => `bun scripts/balance.ts progress-economy --quick${cfgFlag(c)}`,
    run: (ctx) => progressEconomy({ ...progressCommon(ctx, 'progress-economy'), policies: QUICK_POLICIES, toWave: 100, buyWaves: [20, 40] }, ctx.games, (jobs) => ctx.run(jobs, 'totals')),
  },
];

export const labBench = (id: string): LabBench | undefined => LAB_BENCHES.find((b) => b.id === id);
